"""
STAGE 4 — DASHBOARD / APP backend
FastAPI service the PowerPulse frontend talks to.

Auth:
  POST /api/auth/register   { name, phone, meter_no, supplier, password } -> { token, user }
  POST /api/auth/login      { phone, password }                          -> { token, user }
  GET  /api/auth/me         (Bearer token)                               -> user
  POST /api/auth/logout     (Bearer token)                               -> { ok }

Notifications:
  GET  /api/notifications        (Bearer token) -> [ { id, title, body, kind, read, ts } ]
  POST /api/notifications/read   (Bearer token) -> mark all read

Data (public):
  GET  /api/realtime  /api/history  /api/appliances
  POST /api/ingest  /api/pay  /api/outage   GET /api/outage/status  /api/model
"""
from pathlib import Path
import sys
import asyncio
import math
import random
from datetime import datetime, timedelta

import pandas as pd
from fastapi import FastAPI, Header, HTTPException, Depends
from fastapi.middleware.cors import CORSMiddleware
from pydantic import BaseModel

ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT))
from app.database import (
    SessionLocal, Reading, Payment, Outage, User, AuthToken, Notification,
    seed_from_dataset, seed_notifications,
)
from app.auth import hash_password, verify_password, new_token
from app.predictor import predictor

app = FastAPI(title="PowerPulse API")
app.add_middleware(CORSMiddleware, allow_origins=["*"], allow_methods=["*"], allow_headers=["*"])

RATE = 7.5  # INR per kWh — keep in sync with the frontend


# ----------------------------- live meter sim -----------------------------
def simulated_watts(now: datetime) -> float:
    h = now.hour + now.minute / 60
    base = 180
    base += 1300 if 13 <= h < 17 else 0
    base += 1900 if (6 <= h < 9 or 19 <= h < 22) and random.random() < 0.25 else 0
    base += 350 if h >= 18 or h < 7 else 0
    base += 120 * math.sin(now.timestamp() / 240)
    return max(60, base + random.gauss(0, 60))


async def meter_loop():
    while True:
        ingest_reading(simulated_watts(datetime.now()))
        await asyncio.sleep(5)


def ingest_reading(watts: float):
    db = SessionLocal()
    try:
        db.add(Reading(ts=datetime.now(), watts=float(watts)))
        db.commit()
    finally:
        db.close()


@app.on_event("startup")
async def startup():
    seed_from_dataset()
    asyncio.create_task(meter_loop())


# ------------------------------ auth plumbing -----------------------------
def get_current_user(authorization: str = Header(None)) -> User:
    """Resolve the Bearer token to a User, or 401."""
    if not authorization or not authorization.lower().startswith("bearer "):
        raise HTTPException(status_code=401, detail="Missing token")
    token = authorization.split(" ", 1)[1].strip()
    db = SessionLocal()
    try:
        row = db.query(AuthToken).filter(AuthToken.token == token).first()
        if not row:
            raise HTTPException(status_code=401, detail="Invalid or expired token")
        user = db.query(User).get(row.user_id)
        if not user:
            raise HTTPException(status_code=401, detail="User not found")
        db.expunge(user)
        return user
    finally:
        db.close()


class RegisterIn(BaseModel):
    name: str
    phone: str
    meter_no: str
    supplier: str
    password: str


class LoginIn(BaseModel):
    phone: str
    password: str


@app.post("/api/auth/register")
def register(body: RegisterIn):
    db = SessionLocal()
    try:
        if db.query(User).filter(User.phone == body.phone).first():
            raise HTTPException(status_code=409, detail="An account with this phone already exists")
        if len(body.password) < 6:
            raise HTTPException(status_code=400, detail="Password must be at least 6 characters")
        user = User(name=body.name.strip(), phone=body.phone.strip(),
                    meter_no=body.meter_no.strip(), supplier=body.supplier.strip(),
                    password_hash=hash_password(body.password))
        db.add(user); db.commit(); db.refresh(user)
        seed_notifications(db, user.id)
        tok = new_token()
        db.add(AuthToken(token=tok, user_id=user.id)); db.commit()
        return {"token": tok, "user": user.public()}
    finally:
        db.close()


@app.post("/api/auth/login")
def login(body: LoginIn):
    db = SessionLocal()
    try:
        user = db.query(User).filter(User.phone == body.phone.strip()).first()
        if not user or not verify_password(body.password, user.password_hash):
            raise HTTPException(status_code=401, detail="Wrong phone number or password")
        tok = new_token()
        db.add(AuthToken(token=tok, user_id=user.id)); db.commit()
        return {"token": tok, "user": user.public()}
    finally:
        db.close()


@app.get("/api/auth/me")
def me(user: User = Depends(get_current_user)):
    return user.public()


@app.post("/api/auth/logout")
def logout(authorization: str = Header(None)):
    if authorization and authorization.lower().startswith("bearer "):
        token = authorization.split(" ", 1)[1].strip()
        db = SessionLocal()
        try:
            db.query(AuthToken).filter(AuthToken.token == token).delete()
            db.commit()
        finally:
            db.close()
    return {"ok": True}


# ------------------------------ notifications -----------------------------
@app.get("/api/notifications")
def list_notifications(user: User = Depends(get_current_user)):
    db = SessionLocal()
    try:
        rows = (db.query(Notification).filter(Notification.user_id == user.id)
                .order_by(Notification.ts.desc()).all())
        return [{"id": n.id, "title": n.title, "body": n.body, "kind": n.kind,
                 "read": n.read, "ts": n.ts.isoformat()} for n in rows]
    finally:
        db.close()


@app.post("/api/notifications/read")
def mark_read(user: User = Depends(get_current_user)):
    db = SessionLocal()
    try:
        db.query(Notification).filter(Notification.user_id == user.id).update({"read": True})
        db.commit()
        return {"ok": True}
    finally:
        db.close()


# -------------------------------- helpers ---------------------------------
def latest_watts(db):
    r = db.query(Reading).order_by(Reading.ts.desc()).first()
    return r.watts if r else 0.0


def today_kwh(db):
    start = datetime.now().replace(hour=0, minute=0, second=0, microsecond=0)
    rows = db.query(Reading).filter(Reading.ts >= start).all()
    if not rows:
        return 0.0
    avg_w = sum(r.watts for r in rows) / len(rows)
    hours = (datetime.now() - start).total_seconds() / 3600
    return round(avg_w / 1000 * hours, 2)


# ------------------------------ data endpoints ----------------------------
@app.get("/health")
def health():
    return {"ok": True}


@app.get("/api/model")
def model_info():
    return {"metrics": predictor.metrics, "appliances": predictor.app_ids}


@app.get("/api/realtime")
def realtime():
    db = SessionLocal()
    try:
        return {"watts": round(latest_watts(db)), "todayKwh": today_kwh(db)}
    finally:
        db.close()


@app.get("/api/appliances")
def appliances():
    db = SessionLocal()
    try:
        w = latest_watts(db)
    finally:
        db.close()
    return predictor.predict(w, datetime.now())


@app.get("/api/history")
def history(period: str = "day"):
    db = SessionLocal()
    try:
        now = datetime.now()
        if period == "day":
            since, fmt, freq = now - timedelta(hours=24), "%H", "h"
        elif period == "week":
            since, fmt, freq = now - timedelta(days=7), "%a", "D"
        else:
            since, fmt, freq = now - timedelta(days=30), "%d", "D"
        rows = db.query(Reading).filter(Reading.ts >= since).all()
    finally:
        db.close()
    if not rows:
        return []
    df = pd.DataFrame([{"ts": r.ts, "w": r.watts} for r in rows]).set_index("ts")
    bucket_h = 1 if freq == "h" else 24
    g = df["w"].resample(freq).mean().dropna()
    return [{"label": idx.strftime(fmt), "kwh": round(v / 1000 * bucket_h, 2)} for idx, v in g.items()]


# ------------------------------- actions ----------------------------------
class PayIn(BaseModel):
    amount: float
    method: str = "upi"


@app.post("/api/pay")
def pay(body: PayIn):
    db = SessionLocal()
    try:
        p = Payment(amount=body.amount, method=body.method, status="success")
        db.add(p); db.commit(); db.refresh(p)
        return {"id": p.id, "status": p.status, "amount": p.amount, "ts": p.ts.isoformat()}
    finally:
        db.close()


class OutageIn(BaseModel):
    note: str = ""
    area: str = "Sector 22, Dwarka"


@app.post("/api/outage")
def report_outage(body: OutageIn):
    db = SessionLocal()
    try:
        o = Outage(area=body.area, note=body.note, status="reported")
        db.add(o); db.commit(); db.refresh(o)
        eta = (datetime.utcnow() + timedelta(minutes=45)).isoformat()
        return {"id": o.id, "status": o.status, "area": o.area, "eta": eta}
    finally:
        db.close()


@app.get("/api/outage/status")
def outage_status():
    db = SessionLocal()
    try:
        o = db.query(Outage).order_by(Outage.ts.desc()).first()
        if not o or (datetime.utcnow() - o.ts) > timedelta(hours=2):
            return {"active": False, "message": "No outages in your area"}
        return {"active": True, "status": o.status, "area": o.area,
                "message": "Crew dispatched - estimated restore 45 min"}
    finally:
        db.close()


class IngestIn(BaseModel):
    watts: float


@app.post("/api/ingest")
def ingest(body: IngestIn):
    ingest_reading(body.watts)
    return {"stored": True, "watts": body.watts}
