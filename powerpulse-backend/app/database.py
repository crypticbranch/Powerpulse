"""
Database layer (SQLite via SQLAlchemy).

Tables:
  users        — registered accounts (name, phone, meter no, supplier, password hash)
  auth_tokens  — active login sessions (token -> user); deleted on logout
  notifications— per-user notifications shown in the bell panel
  readings     — time series of aggregate meter watts (/realtime + /history)
  payments     — bill payments made from the app
  outages      — outage reports raised from the app
"""
from pathlib import Path
import sys
from datetime import datetime, timedelta
import pandas as pd
from sqlalchemy import create_engine, Column, Integer, Float, String, DateTime, Boolean, ForeignKey
from sqlalchemy.orm import declarative_base, sessionmaker

ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT))

DB_PATH = ROOT / "app" / "powerpulse.db"
engine = create_engine(f"sqlite:///{DB_PATH}", connect_args={"check_same_thread": False})
SessionLocal = sessionmaker(bind=engine, autoflush=False)
Base = declarative_base()


class User(Base):
    __tablename__ = "users"
    id = Column(Integer, primary_key=True)
    name = Column(String, nullable=False)
    phone = Column(String, unique=True, index=True, nullable=False)
    meter_no = Column(String, nullable=False)
    supplier = Column(String, nullable=False)
    password_hash = Column(String, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)

    def public(self):
        return {"id": self.id, "name": self.name, "phone": self.phone,
                "meter_no": self.meter_no, "supplier": self.supplier}


class AuthToken(Base):
    __tablename__ = "auth_tokens"
    token = Column(String, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    created_at = Column(DateTime, default=datetime.utcnow)


class Notification(Base):
    __tablename__ = "notifications"
    id = Column(Integer, primary_key=True)
    user_id = Column(Integer, ForeignKey("users.id"), index=True, nullable=False)
    title = Column(String, nullable=False)
    body = Column(String, default="")
    kind = Column(String, default="info")   # info | bill | usage | outage
    read = Column(Boolean, default=False)
    ts = Column(DateTime, default=datetime.utcnow)


class Reading(Base):
    __tablename__ = "readings"
    id = Column(Integer, primary_key=True)
    ts = Column(DateTime, index=True, nullable=False)
    watts = Column(Float, nullable=False)


class Payment(Base):
    __tablename__ = "payments"
    id = Column(Integer, primary_key=True)
    ts = Column(DateTime, default=datetime.utcnow)
    amount = Column(Float, nullable=False)
    method = Column(String, default="upi")
    status = Column(String, default="success")


class Outage(Base):
    __tablename__ = "outages"
    id = Column(Integer, primary_key=True)
    ts = Column(DateTime, default=datetime.utcnow)
    area = Column(String, default="Sector 22, Dwarka")
    note = Column(String, default="")
    status = Column(String, default="reported")


def init_db():
    Base.metadata.create_all(engine)


def seed_notifications(db, user_id):
    """Give a freshly registered user a few starter notifications."""
    now = datetime.utcnow()
    items = [
        Notification(user_id=user_id, title="Welcome to PowerPulse",
                     body="Your account is set up. Live monitoring is active.",
                     kind="info", ts=now),
        Notification(user_id=user_id, title="Usage running high",
                     body="Today's usage is 12% above your weekly average.",
                     kind="usage", ts=now - timedelta(hours=3)),
        Notification(user_id=user_id, title="Bill due soon",
                     body="Your estimated bill is due on 28 Jun.",
                     kind="bill", ts=now - timedelta(days=1)),
    ]
    db.bulk_save_objects(items)
    db.commit()


def seed_from_dataset():
    """Load the last 30 days of aggregate readings from the dataset, once."""
    init_db()
    db = SessionLocal()
    try:
        if db.query(Reading).count() > 0:
            return
        csv = ROOT / "data" / "dataset.csv"
        if not csv.exists():
            return
        df = pd.read_csv(csv, parse_dates=["ts"])[["ts", "agg_w"]]
        df = df.iloc[::5].copy()
        shift = datetime.now() - df["ts"].max().to_pydatetime()
        df["ts"] = df["ts"] + shift
        db.bulk_save_objects([Reading(ts=r.ts.to_pydatetime(), watts=float(r.agg_w)) for r in df.itertuples()])
        db.commit()
    finally:
        db.close()
