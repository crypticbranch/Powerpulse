import React, { useState, useEffect, useMemo, useCallback } from "react";
import {
  AreaChart, Area, XAxis, YAxis, Tooltip, ResponsiveContainer, CartesianGrid,
} from "recharts";
import {
  Zap, Activity, Power, Leaf, IndianRupee, Wind, Refrigerator, Flame,
  WashingMachine, Lightbulb, Tv, Wifi, Home, BarChart3, CreditCard, Plug,
  AlertTriangle, Fingerprint, ChevronRight, Bell, Shield, FileText,
  TrendingUp, TrendingDown, CheckCircle2, Wallet, MapPin, Clock, ScanFace,
  ArrowLeft, Phone, Building2, Gauge, User, Lock, LogOut, X, Loader2,
} from "lucide-react";

/* ============================================================================
   POWERPULSE — Smart Power Management (with auth + notifications)
   ----------------------------------------------------------------------------
   API_BASE: "" works with the Vite dev proxy (/api -> :8000). For a separately
   hosted backend, set it to e.g. "https://your-api.onrender.com".
   ========================================================================== */
const API_BASE = "";
const RATE = 7.5, BUDGET = 3500;
const SUPPLIERS = ["BSES Rajdhani Power", "BSES Yamuna Power", "Tata Power-DDL", "Other"];

/* ----------------------------- API + fallback ----------------------------- */
async function apiFetch(path, opts = {}) {
  const res = await fetch(API_BASE + path, {
    headers: { "Content-Type": "application/json", ...(opts.headers || {}) }, ...opts,
  });
  if (!res.ok) {
    let msg = "Something went wrong";
    try { msg = (await res.json()).detail || msg; } catch { }
    const e = new Error(msg); e.status = res.status; throw e;
  }
  return res.json();
}

/* In-preview fallback so sign-in works even without the backend running.
   (When your Vite app reaches the real backend, these are never used.) */
const _local = {
  users: [{
    id: 1, name: "Amit Sharma", phone: "9999900000", meter_no: "DL-4471",
    supplier: "BSES Rajdhani Power", password: "demo123"
  }],
  sessions: {},
  notifs: [
    { id: 1, title: "Welcome to PowerPulse", body: "Your account is set up. Live monitoring is active.", kind: "info", read: false, ts: new Date().toISOString() },
    { id: 2, title: "Usage running high", body: "Today's usage is 12% above your weekly average.", kind: "usage", read: false, ts: new Date(Date.now() - 3 * 3600e3).toISOString() },
    { id: 3, title: "Bill due soon", body: "Your estimated bill is due on 28 Jun.", kind: "bill", read: false, ts: new Date(Date.now() - 864e5).toISOString() },
  ],
};
const pub = (u) => ({ id: u.id, name: u.name, phone: u.phone, meter_no: u.meter_no, supplier: u.supplier });

const auth = {
  async register(p) {
    try {
      return await apiFetch("/api/auth/register", { method: "POST", body: JSON.stringify(p) });
    } catch (e) {
      if (e.status) throw e;                     // real backend error -> surface it
      if (_local.users.some((u) => u.phone === p.phone)) throw new Error("An account with this phone already exists");
      if ((p.password || "").length < 6) throw new Error("Password must be at least 6 characters");
      const u = { id: Date.now(), ...p };
      _local.users.push(u);
      const t = "local-" + u.id; _local.sessions[t] = u.id;
      return { token: t, user: pub(u) };
    }
  },
  async login(phone, password) {
    try {
      return await apiFetch("/api/auth/login", { method: "POST", body: JSON.stringify({ phone, password }) });
    } catch (e) {
      if (e.status) throw e;
      const u = _local.users.find((x) => x.phone === phone && x.password === password);
      if (!u) throw new Error("Wrong phone number or password");
      const t = "local-" + u.id; _local.sessions[t] = u.id;
      return { token: t, user: pub(u) };
    }
  },
  async logout(token) {
    try { await apiFetch("/api/auth/logout", { method: "POST", headers: { Authorization: `Bearer ${token}` } }); }
    catch { delete _local.sessions[token]; }
  },
};

const notif = {
  async list(token) {
    try { return await apiFetch("/api/notifications", { headers: { Authorization: `Bearer ${token}` } }); }
    catch (e) { if (e.status) throw e; return _local.notifs.map((n) => ({ ...n })); }
  },
  async markRead(token) {
    try { await apiFetch("/api/notifications/read", { method: "POST", headers: { Authorization: `Bearer ${token}` } }); }
    catch { _local.notifs.forEach((n) => (n.read = true)); }
  },
};

/* data endpoints (unchanged, public) */
const dataApi = {
  async realtime() { try { return await apiFetch("/api/realtime"); } catch { return mock.realtime(); } },
  async history(p) { try { return await apiFetch(`/api/history?period=${p}`); } catch { return mock.history(p); } },
  async appliances() { try { return await apiFetch("/api/appliances"); } catch { return mock.appliances(); } },
};

const mock = {
  realtime() {
    const b = 1850 + Math.sin(Date.now() / 4000) * 350 + (Math.random() - 0.5) * 180;
    return { watts: Math.max(120, Math.round(b)), todayKwh: 9.4 + (Date.now() % 86400000) / 86400000 * 6 };
  },
  history(p) {
    if (p === "day") return Array.from({ length: 24 }, (_, h) => ({ label: String(h).padStart(2, "0"), kwh: +(0.4 + Math.abs(Math.sin(h / 3.4)) * 1.8 + (h > 18 || h < 7 ? 0.6 : 0)).toFixed(2) }));
    if (p === "week") return ["Mon", "Tue", "Wed", "Thu", "Fri", "Sat", "Sun"].map((d, i) => ({ label: d, kwh: +(14 + Math.sin(i) * 4 + Math.random() * 3).toFixed(1) }));
    return Array.from({ length: 30 }, (_, i) => ({ label: `${i + 1}`, kwh: +(13 + Math.sin(i / 2) * 5 + Math.random() * 3).toFixed(1) }));
  },
  appliances() {
    const d = [
      { id: "ac", name: "Air Conditioner", icon: "ac", peak: 1400 }, { id: "fridge", name: "Refrigerator", icon: "fridge", peak: 180 },
      { id: "geyser", name: "Water Heater", icon: "geyser", peak: 2000 }, { id: "washer", name: "Washing Machine", icon: "washer", peak: 500 },
      { id: "lights", name: "Lights", icon: "lights", peak: 220 }, { id: "tv", name: "TV & Media", icon: "tv", peak: 160 },
      { id: "router", name: "Router & Devices", icon: "router", peak: 40 },
    ];
    return d.map((x) => { const on = Math.random() > (x.id === "fridge" || x.id === "router" ? 0.05 : 0.45); return { ...x, on, watts: on ? Math.round(x.peak * (0.55 + Math.random() * 0.45)) : 0 }; });
  },
};

const C = {
  bg: "#0B1020", bg2: "#0F1628", card: "#141C31", border: "#222C49",
  ink: "#EAF0FB", muted: "#8A97B5", amber: "#FFB020", amberSoft: "#FFCD6B",
  cyan: "#38D9F0", green: "#3DDC97", coral: "#FF6B81", violet: "#9B8CF5",
};
const applianceIcon = { ac: Wind, fridge: Refrigerator, geyser: Flame, washer: WashingMachine, lights: Lightbulb, tv: Tv, router: Wifi };
const notifIcon = { info: Bell, usage: Activity, bill: IndianRupee, outage: AlertTriangle };
const inr = (n) => n.toLocaleString("en-IN");
const initials = (name) => name.split(" ").map((w) => w[0]).slice(0, 2).join("").toUpperCase();
const ago = (iso) => {
  const s = (Date.now() - new Date(iso).getTime()) / 1000;
  if (s < 90) return "just now";
  if (s < 3600) return `${Math.round(s / 60)}m ago`;
  if (s < 86400) return `${Math.round(s / 3600)}h ago`;
  return `${Math.round(s / 86400)}d ago`;
};

const TABS = [
  { id: "home", label: "Home", icon: Home }, { id: "usage", label: "Usage", icon: BarChart3 },
  { id: "pay", label: "Pay", icon: CreditCard }, { id: "devices", label: "Devices", icon: Plug },
  { id: "outage", label: "Outage", icon: AlertTriangle },
];
const TITLES = { home: "Overview", usage: "Usage & Insights", pay: "Billing", devices: "Appliances", outage: "Outages", account: "Account" };

/* ================================ root ==================================== */
export default function App() {
  // NOTE: token is kept in memory. To stay signed in across refreshes in your
  // deployed app, persist `token` to localStorage and restore it on load.
  const [token, setToken] = useState(null);
  const [user, setUser] = useState(null);

  if (!user) return <AuthScreen onAuthed={(t, u) => { setToken(t); setUser(u); }} />;
  return <Main token={token} user={user}
    onLogout={async () => { await auth.logout(token); setToken(null); setUser(null); }} />;
}

/* ============================== auth screen =============================== */
function AuthScreen({ onAuthed }) {
  const [mode, setMode] = useState("signin");
  const [f, setF] = useState({ name: "", phone: "", meter_no: "", supplier: SUPPLIERS[0], password: "" });
  const [err, setErr] = useState("");
  const [busy, setBusy] = useState(false);
  const set = (k) => (e) => setF((s) => ({ ...s, [k]: e.target.value }));

  const submit = async () => {
    setErr(""); setBusy(true);
    try {
      const r = mode === "signin"
        ? await auth.login(f.phone.trim(), f.password)
        : await auth.register({ name: f.name.trim(), phone: f.phone.trim(), meter_no: f.meter_no.trim(), supplier: f.supplier, password: f.password });
      onAuthed(r.token, r.user);
    } catch (e) { setErr(e.message || "Could not sign in"); }
    finally { setBusy(false); }
  };
  const canSubmit = mode === "signin"
    ? f.phone && f.password
    : f.name && f.phone && f.meter_no && f.password;

  return (
    <div style={S.stage}>
      <style>{CSS}</style>
      <div style={{ ...S.phone, justifyContent: "center", padding: "0 22px" }}>
        <div style={{ textAlign: "center", marginBottom: 26 }}>
          <div style={{ ...S.logo, width: 52, height: 52, borderRadius: 16, margin: "0 auto 14px" }}>
            <Zap size={26} color={C.bg} fill={C.bg} />
          </div>
          <div style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 26 }}>PowerPulse</div>
          <div style={{ color: C.muted, fontSize: 13, marginTop: 4 }}>Smart power, simpler bills.</div>
        </div>

        <div style={S.segment}>
          {["signin", "signup"].map((m) => (
            <button key={m} onClick={() => { setMode(m); setErr(""); }}
              style={{ ...S.segBtn, ...(mode === m ? S.segOn : {}) }}>
              {m === "signin" ? "Sign in" : "Create account"}
            </button>
          ))}
        </div>

        <div style={{ display: "flex", flexDirection: "column", gap: 11, marginTop: 18 }}>
          {mode === "signup" && <Field icon={User} placeholder="Full name" value={f.name} onChange={set("name")} />}
          <Field icon={Phone} placeholder="Phone number" value={f.phone} onChange={set("phone")} inputMode="tel" />
          {mode === "signup" && <>
            <Field icon={Gauge} placeholder="Meter number" value={f.meter_no} onChange={set("meter_no")} />
            <div style={S.field}>
              <Building2 size={17} color={C.muted} />
              <select value={f.supplier} onChange={set("supplier")} style={S.select}>
                {SUPPLIERS.map((s) => <option key={s} value={s} style={{ color: "#000" }}>{s}</option>)}
              </select>
            </div>
          </>}
          <Field icon={Lock} placeholder="Password" type="password" value={f.password} onChange={set("password")} />
        </div>

        {err && <div style={S.errBox}>{err}</div>}

        <button style={{ ...S.payBtn, marginTop: 16, opacity: canSubmit && !busy ? 1 : 0.55 }}
          disabled={!canSubmit || busy} onClick={submit}>
          {busy ? <Loader2 size={17} color={C.bg} className="pp-spin" /> : <Zap size={17} color={C.bg} />}
          {mode === "signin" ? "Sign in" : "Create account"}
        </button>

        <div style={{ textAlign: "center", color: C.muted, fontSize: 12, marginTop: 14 }}>
          {mode === "signin"
            ? <>New here? <button style={S.linkBtn} onClick={() => setMode("signup")}>Create an account</button></>
            : <>Already registered? <button style={S.linkBtn} onClick={() => setMode("signin")}>Sign in</button></>}
        </div>
      </div>
    </div>
  );
}

const Field = ({ icon: Icon, ...p }) => (
  <div style={S.field}>
    <Icon size={17} color={C.muted} />
    <input {...p} style={S.input} />
  </div>
);

/* ============================== main app ================================== */
function Main({ token, user, onLogout }) {
  const [tab, setTab] = useState("home");
  const [rt, setRt] = useState({ watts: 0, todayKwh: 0 });
  const [appliances, setAppliances] = useState([]);
  const [notifs, setNotifs] = useState([]);
  const [showNotifs, setShowNotifs] = useState(false);

  useEffect(() => {
    let alive = true;
    const a = setInterval(async () => { const d = await dataApi.realtime(); if (alive) setRt(d); }, 2000);
    const b = setInterval(async () => { const d = await dataApi.appliances(); if (alive) setAppliances(d); }, 4000);
    dataApi.realtime().then((d) => alive && setRt(d));
    dataApi.appliances().then((d) => alive && setAppliances(d));
    return () => { alive = false; clearInterval(a); clearInterval(b); };
  }, []);

  const loadNotifs = useCallback(async () => { setNotifs(await notif.list(token)); }, [token]);
  useEffect(() => { loadNotifs(); }, [loadNotifs]);

  const unread = notifs.filter((n) => !n.read).length;
  const openNotifs = async () => {
    setShowNotifs(true);
    await notif.markRead(token);
    setNotifs((ns) => ns.map((n) => ({ ...n, read: true })));
  };

  return (
    <div style={S.stage}>
      <style>{CSS}</style>
      <div style={S.phone}>
        <header style={S.header}>
          {tab === "account" ? (
            <button style={S.iconBtn} onClick={() => setTab("home")} aria-label="Back"><ArrowLeft size={19} color={C.ink} /></button>
          ) : (
            <div style={{ display: "flex", alignItems: "center", gap: 10 }}>
              <div style={S.logo}><Zap size={16} color={C.bg} fill={C.bg} /></div>
              <span style={S.headTitle}>{TITLES[tab]}</span>
            </div>
          )}
          {tab === "account" ? <span style={S.headTitle}>Account</span> : (
            <div style={{ display: "flex", alignItems: "center", gap: 6 }}>
              <button style={S.bellBtn} onClick={openNotifs} aria-label="Notifications">
                <Bell size={19} color={C.ink} />
                {unread > 0 && <span style={S.bellBadge}>{unread}</span>}
              </button>
              <button style={S.avatar} onClick={() => setTab("account")} aria-label="Account">{initials(user.name)}</button>
            </div>
          )}
        </header>

        <main style={S.scroll} key={tab} className="pp-page">
          {tab === "home" && <HomePage rt={rt} appliances={appliances} />}
          {tab === "usage" && <UsagePage />}
          {tab === "pay" && <PayPage todayKwh={rt.todayKwh} />}
          {tab === "devices" && <DevicesPage appliances={appliances} />}
          {tab === "outage" && <OutagePage />}
          {tab === "account" && <AccountPage user={user} onLogout={onLogout} />}
        </main>

        {showNotifs && <NotificationsPanel notifs={notifs} onClose={() => setShowNotifs(false)} />}

        <nav style={S.nav}>
          {TABS.map((t) => {
            const A = t.icon, on = tab === t.id;
            return (
              <button key={t.id} onClick={() => setTab(t.id)} style={S.navBtn} aria-label={t.label}>
                <A size={21} color={on ? C.amber : C.muted} strokeWidth={on ? 2.4 : 2} />
                <span style={{ ...S.navLabel, color: on ? C.amber : C.muted, fontWeight: on ? 700 : 500 }}>{t.label}</span>
                {on && <span style={S.navDot} />}
              </button>
            );
          })}
        </nav>
      </div>
    </div>
  );
}

/* ========================== notifications panel ========================== */
function NotificationsPanel({ notifs, onClose }) {
  return (
    <div style={S.notifBackdrop} onClick={onClose}>
      <div style={S.notifPanel} onClick={(e) => e.stopPropagation()} className="pp-drop">
        <div style={S.notifHead}>
          <span style={{ fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 15 }}>Notifications</span>
          <button style={S.iconBtn} onClick={onClose} aria-label="Close"><X size={18} color={C.muted} /></button>
        </div>
        <div style={{ maxHeight: 360, overflowY: "auto" }}>
          {notifs.length === 0 && <div style={{ color: C.muted, fontSize: 13, padding: "24px 16px", textAlign: "center" }}>You're all caught up.</div>}
          {notifs.map((n) => {
            const I = notifIcon[n.kind] || Bell;
            return (
              <div key={n.id} style={S.notifRow}>
                <div style={{ ...S.notifIcon, background: n.kind === "outage" ? "rgba(255,107,129,.12)" : n.kind === "bill" ? "rgba(255,176,32,.12)" : "rgba(56,217,240,.1)" }}>
                  <I size={16} color={n.kind === "outage" ? C.coral : n.kind === "bill" ? C.amber : C.cyan} />
                </div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={{ fontSize: 13, fontWeight: 600 }}>{n.title}</div>
                  <div style={{ fontSize: 12, color: C.muted, marginTop: 2, lineHeight: 1.4 }}>{n.body}</div>
                  <div style={{ fontSize: 11, color: C.muted, marginTop: 4 }}>{ago(n.ts)}</div>
                </div>
              </div>
            );
          })}
        </div>
      </div>
    </div>
  );
}

/* ============================== HOME (live) =============================== */
function HomePage({ rt, appliances }) {
  const active = appliances.filter((a) => a.on).length;
  return (
    <>
      <p style={S.lead}>Real-time consumption across your home, updated every few seconds.</p>
      <section style={{ ...S.card, paddingTop: 26, paddingBottom: 22 }}>
        <div style={S.kicker}>CURRENT DRAW</div>
        <LiveMeter watts={rt.watts} />
        <div style={S.meterFoot}>
          <Mini icon={<Activity size={15} color={C.cyan} />} label="Today" value={`${rt.todayKwh.toFixed(1)} kWh`} />
          <div style={S.vline} />
          <Mini icon={<Power size={15} color={C.green} />} label="Active" value={`${active}`} />
          <div style={S.vline} />
          <Mini icon={<IndianRupee size={15} color={C.amber} />} label="So far" value={`₹${Math.round(rt.todayKwh * RATE)}`} />
        </div>
      </section>
      <div style={S.twoCol}>
        <StatTile color={C.cyan} label="Avg power" value={`${(rt.watts / 1000).toFixed(2)} kW`} hint="last hour" />
        <StatTile color={C.green} label="vs yesterday" value="−8%" hint="lower so far" />
      </div>
    </>
  );
}

/* ====================== USAGE (graphs + comparisons) ===================== */
function UsagePage() {
  const [period, setPeriod] = useState("day");
  const [history, setHistory] = useState([]);
  useEffect(() => { dataApi.history(period).then(setHistory); }, [period]);
  const months = [{ m: "Jan", kwh: 392 }, { m: "Feb", kwh: 358 }, { m: "Mar", kwh: 410 }, { m: "Apr", kwh: 446 }, { m: "May", kwh: 502 }, { m: "Jun", kwh: 421 }];
  const maxM = Math.max(...months.map((x) => x.kwh));
  const thisM = months[months.length - 1].kwh, lastM = months[months.length - 2].kwh;
  const delta = Math.round(((thisM - lastM) / lastM) * 100);
  return (
    <>
      <p style={S.lead}>See how much energy you use, and how this month compares to the last.</p>
      <section style={S.card}>
        <div style={S.cardHead}>
          <span style={S.cardTitle}>Energy usage</span>
          <div style={S.toggle}>
            {["day", "week", "month"].map((p) => (
              <button key={p} onClick={() => setPeriod(p)} style={{ ...S.tgBtn, ...(period === p ? S.tgOn : {}) }}>{p[0].toUpperCase() + p.slice(1)}</button>
            ))}
          </div>
        </div>
        <div style={{ width: "100%", height: 210 }}>
          <ResponsiveContainer>
            <AreaChart data={history} margin={{ top: 8, right: 4, left: -20, bottom: 0 }}>
              <defs><linearGradient id="g" x1="0" y1="0" x2="0" y2="1"><stop offset="0%" stopColor={C.amber} stopOpacity={0.45} /><stop offset="100%" stopColor={C.amber} stopOpacity={0} /></linearGradient></defs>
              <CartesianGrid stroke={C.border} strokeDasharray="3 4" vertical={false} />
              <XAxis dataKey="label" tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} interval={period === "month" ? 4 : period === "day" ? 3 : 0} />
              <YAxis tick={{ fill: C.muted, fontSize: 10 }} axisLine={false} tickLine={false} width={40} />
              <Tooltip contentStyle={{ background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 12, color: C.ink }} labelStyle={{ color: C.muted }} formatter={(v) => [`${v} kWh`, "Usage"]} />
              <Area type="monotone" dataKey="kwh" stroke={C.amber} strokeWidth={2.5} fill="url(#g)" />
            </AreaChart>
          </ResponsiveContainer>
        </div>
      </section>
      <section style={S.card}>
        <div style={S.cardHead}>
          <span style={S.cardTitle}>Smart comparison</span>
          <span style={{ ...S.deltaPill, color: delta > 0 ? C.coral : C.green, background: delta > 0 ? "rgba(255,107,129,.1)" : "rgba(61,220,151,.1)" }}>
            {delta > 0 ? <TrendingUp size={13} /> : <TrendingDown size={13} />} {Math.abs(delta)}% vs last month
          </span>
        </div>
        <div style={S.barsRow}>
          {months.map((x, i) => {
            const last = i === months.length - 1;
            return (
              <div key={x.m} style={S.barCol}>
                <div style={S.barWrap}><div style={{ height: `${(x.kwh / maxM) * 100}%`, width: "100%", borderRadius: 6, background: last ? `linear-gradient(180deg,${C.amber},${C.amberSoft})` : C.border, transition: "height .5s ease" }} /></div>
                <span style={{ ...S.barLbl, color: last ? C.amber : C.muted, fontWeight: last ? 700 : 500 }}>{x.m}</span>
              </div>
            );
          })}
        </div>
        <div style={S.cmpFoot}>
          <Mini icon={<span style={{ color: C.amber, fontWeight: 700 }}>●</span>} label="This month" value={`${thisM} kWh`} />
          <div style={S.vline} />
          <Mini icon={<span style={{ color: C.muted, fontWeight: 700 }}>●</span>} label="Last month" value={`${lastM} kWh`} />
        </div>
        <div style={{ ...S.tip, marginTop: 16 }}><Leaf size={15} color={C.green} /><span>You're using 12% less than similar homes nearby. Keep it up.</span></div>
      </section>
    </>
  );
}

/* =========================== PAY (easy payments) ========================= */
function PayPage({ todayKwh }) {
  const [paid, setPaid] = useState(false);
  const bill = useMemo(() => {
    const dom = new Date().getDate();
    const dim = new Date(new Date().getFullYear(), new Date().getMonth() + 1, 0).getDate();
    const units = 268 + todayKwh, projected = (units / dom) * dim;
    return { units: Math.round(units), due: Math.round(units * RATE), projected: Math.round(projected * RATE), pct: Math.min(100, Math.round((projected * RATE) / BUDGET * 100)) };
  }, [todayKwh]);
  const statements = [{ m: "May 2026", amt: 3186 }, { m: "Apr 2026", amt: 3344 }, { m: "Mar 2026", amt: 2975 }];
  return (
    <>
      <p style={S.lead}>View your balance and statements, and pay your bill in a tap.</p>
      <section style={{ ...S.card, background: `linear-gradient(135deg, #1A2340, ${C.card})` }}>
        <div style={S.dueLabel}>AMOUNT DUE</div>
        <div style={S.dueAmt}><span style={{ fontSize: 22, color: C.muted, fontWeight: 600 }}>₹</span><span className="pp-mono">{inr(bill.due)}</span></div>
        <div style={S.dueMeta}><Clock size={13} color={C.muted} /> Due 28 Jun · {bill.units} units</div>
        {paid ? <div style={S.paidBox}><CheckCircle2 size={18} color={C.green} /> Payment successful</div>
          : <button style={S.payBtn} onClick={() => setPaid(true)}><Wallet size={17} color={C.bg} /> Pay now</button>}
      </section>
      <section style={S.card}>
        <div style={S.cardHead}><span style={S.cardTitle}>Projected bill</span><span style={S.badge}>This month</span></div>
        <div style={S.billRow}><span style={{ fontSize: 26, fontWeight: 700 }} className="pp-mono">₹{inr(bill.projected)}</span><span style={{ color: bill.pct > 90 ? C.coral : C.green, fontWeight: 700, fontSize: 13 }}>{bill.pct}% of budget</span></div>
        <div style={S.barTrack}><div style={{ ...S.barFill, width: `${bill.pct}%`, background: bill.pct > 90 ? C.coral : bill.pct > 70 ? C.amber : C.green }} /></div>
        <div style={{ color: C.muted, fontSize: 11.5, marginTop: 8 }}>Budget ₹{inr(BUDGET)}</div>
      </section>
      <section style={S.card}>
        <span style={S.cardTitle}>Statements</span>
        <div style={{ marginTop: 12, display: "flex", flexDirection: "column" }}>
          {statements.map((s, i) => (
            <div key={s.m} style={{ ...S.listRow, borderBottom: i < statements.length - 1 ? `1px solid ${C.border}` : "none" }}>
              <div style={S.listIcon}><FileText size={16} color={C.cyan} /></div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13.5, fontWeight: 600 }}>{s.m}</div><div style={{ fontSize: 11.5, color: C.green }}>Paid</div></div>
              <span style={{ fontSize: 14, fontWeight: 700 }}>₹{inr(s.amt)}</span>
              <ChevronRight size={17} color={C.muted} style={{ marginLeft: 8 }} />
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* ====================== DEVICES (appliance prediction) =================== */
function DevicesPage({ appliances }) {
  const total = appliances.reduce((s, x) => s + x.watts, 0) || 1;
  return (
    <>
      <p style={S.lead}>Our model predicts which appliances are running from your live power signal.</p>
      <section style={S.card}>
        <div style={S.cardHead}><span style={S.cardTitle}>Detected appliances</span><span style={{ ...S.badge, color: C.cyan, borderColor: "rgba(56,217,240,.3)" }}>AI detected</span></div>
        <div style={{ display: "flex", flexDirection: "column", gap: 13, marginTop: 4 }}>
          {appliances.map((a) => {
            const Icon = applianceIcon[a.icon] || Power;
            const share = Math.round((a.watts / total) * 100);
            return (
              <div key={a.id} style={S.applRow}>
                <div style={{ ...S.applIcon, opacity: a.on ? 1 : 0.4 }}><Icon size={18} color={a.on ? C.amber : C.muted} /></div>
                <div style={{ flex: 1, minWidth: 0 }}>
                  <div style={S.applName}>{a.name}{a.on ? <span style={S.onPill}>ON</span> : <span style={S.offPill}>off</span>}</div>
                  <div style={S.applTrack}><div style={{ ...S.applBar, width: `${a.on ? Math.max(4, share) : 0}%` }} /></div>
                </div>
                <div style={S.applWatts} className="pp-mono">{a.on ? a.watts : "—"}<span style={S.wUnit}>{a.on ? "W" : ""}</span></div>
              </div>
            );
          })}
        </div>
      </section>
      <div style={S.tip}><Leaf size={15} color={C.green} /><span>Water Heater drove your last peak. Run it off-peak to save ~₹240/mo.</span></div>
    </>
  );
}

/* =========================== OUTAGE (report) ============================= */
function OutagePage() {
  const [reported, setReported] = useState(false);
  const history = [{ d: "12 Jun, 2:14 PM", dur: "47 min", area: "Sector 22 feeder" }, { d: "28 May, 9:02 PM", dur: "1 hr 12 min", area: "Local transformer" }];
  return (
    <>
      <p style={S.lead}>Report a power cut and track its status — no phone calls needed.</p>
      <section style={{ ...S.card, textAlign: "center", paddingTop: 26, paddingBottom: 26 }}>
        <div style={{ ...S.statusRing, borderColor: reported ? C.amber : C.green }}>{reported ? <AlertTriangle size={30} color={C.amber} /> : <CheckCircle2 size={30} color={C.green} />}</div>
        <div style={{ fontSize: 16, fontWeight: 700, marginTop: 14 }}>{reported ? "Outage reported" : "Power is on"}</div>
        <div style={{ color: C.muted, fontSize: 12.5, marginTop: 4 }}>{reported ? "Crew dispatched · estimated restore 45 min" : "No outages in your area"}</div>
        <div style={{ display: "flex", alignItems: "center", justifyContent: "center", gap: 6, marginTop: 8, color: C.muted, fontSize: 12 }}><MapPin size={13} /> Sector 22, Dwarka · Meter #DL-4471</div>
        {!reported ? <button style={{ ...S.payBtn, background: C.coral, marginTop: 18 }} onClick={() => setReported(true)}><AlertTriangle size={17} color={C.bg} /> Report an outage</button>
          : <button style={{ ...S.outlineBtn, marginTop: 18 }} onClick={() => setReported(false)}>Check status</button>}
      </section>
      <section style={S.card}>
        <span style={S.cardTitle}>Recent outages</span>
        <div style={{ marginTop: 12 }}>
          {history.map((h, i) => (
            <div key={i} style={{ ...S.listRow, borderBottom: i < history.length - 1 ? `1px solid ${C.border}` : "none" }}>
              <div style={S.listIcon}><Clock size={16} color={C.amber} /></div>
              <div style={{ flex: 1 }}><div style={{ fontSize: 13, fontWeight: 600 }}>{h.d}</div><div style={{ fontSize: 11.5, color: C.muted }}>{h.area}</div></div>
              <span style={{ fontSize: 12.5, color: C.muted }}>{h.dur}</span>
            </div>
          ))}
        </div>
      </section>
    </>
  );
}

/* =========================== ACCOUNT / PROFILE =========================== */
function AccountPage({ user, onLogout }) {
  const [bio, setBio] = useState(true);
  const [face, setFace] = useState(false);
  const details = [
    { icon: User, label: "Name", value: user.name },
    { icon: Phone, label: "Registered phone", value: user.phone },
    { icon: Gauge, label: "Meter number", value: user.meter_no },
    { icon: Building2, label: "Power supplier", value: user.supplier },
  ];
  return (
    <>
      <section style={{ ...S.card, display: "flex", alignItems: "center", gap: 14 }}>
        <div style={S.bigAvatar}>{initials(user.name)}</div>
        <div><div style={{ fontSize: 17, fontWeight: 700 }}>{user.name}</div>
          <div style={{ color: C.muted, fontSize: 12.5 }}>{user.supplier}</div></div>
      </section>

      <div style={S.sectionLabel}>ACCOUNT DETAILS</div>
      <section style={S.card}>
        {details.map((d, i) => {
          const I = d.icon;
          return (
            <div key={d.label} style={{ ...S.listRow, borderBottom: i < details.length - 1 ? `1px solid ${C.border}` : "none" }}>
              <div style={S.listIcon}><I size={16} color={C.cyan} /></div>
              <div style={{ flex: 1 }}>
                <div style={{ fontSize: 11.5, color: C.muted }}>{d.label}</div>
                <div style={{ fontSize: 14, fontWeight: 600, marginTop: 2 }}>{d.value}</div>
              </div>
            </div>
          );
        })}
      </section>

      <div style={S.sectionLabel}>SECURE</div>
      <section style={S.card}>
        <Toggle icon={<Fingerprint size={18} color={C.amber} />} title="Biometric sign-in" sub="Use your fingerprint to sign in faster" on={bio} set={setBio} />
        <div style={{ height: 1, background: C.border, margin: "4px 0" }} />
        <Toggle icon={<ScanFace size={18} color={C.amber} />} title="Face unlock" sub="Add an extra layer of protection" on={face} set={setFace} />
      </section>

      <button style={{ ...S.outlineBtn, color: C.coral, borderColor: "rgba(255,107,129,.35)", marginTop: 4, display: "flex", alignItems: "center", justifyContent: "center", gap: 8 }} onClick={onLogout}>
        <LogOut size={16} color={C.coral} /> Sign out
      </button>
    </>
  );
}

/* ------------------------------ components -------------------------------- */
function LiveMeter({ watts }) {
  const max = 4000, pct = Math.min(1, watts / max), R = 86, CIRC = 2 * Math.PI * R;
  return (
    <div style={{ position: "relative", width: 214, height: 214, margin: "6px auto 0" }}>
      <svg width="214" height="214" viewBox="0 0 214 214">
        <circle cx="107" cy="107" r={R} fill="none" stroke={C.border} strokeWidth="13" />
        <circle cx="107" cy="107" r={R} fill="none" stroke={C.amber} strokeWidth="13" strokeLinecap="round" strokeDasharray={CIRC} strokeDashoffset={CIRC * (1 - pct)} transform="rotate(-90 107 107)" style={{ transition: "stroke-dashoffset .6s cubic-bezier(.3,.8,.3,1)", filter: `drop-shadow(0 0 8px ${C.amber}88)` }} />
      </svg>
      <span className="pp-pulse-ring" />
      <div style={{ position: "absolute", inset: 0, display: "flex", flexDirection: "column", alignItems: "center", justifyContent: "center" }}>
        <div className="pp-mono" style={{ fontSize: 44, fontWeight: 700, lineHeight: 1, letterSpacing: "-.02em" }}>{inr(watts)}</div>
        <div style={{ color: C.amber, fontSize: 11, fontWeight: 700, letterSpacing: ".22em", marginTop: 6 }}>WATTS</div>
      </div>
    </div>
  );
}
const Mini = ({ icon, label, value }) => (
  <div style={{ display: "flex", flexDirection: "column", alignItems: "center", gap: 3 }}>
    <div style={{ display: "flex", alignItems: "center", gap: 5 }}>{icon}<span style={{ color: C.muted, fontSize: 10.5 }}>{label}</span></div>
    <span style={{ fontWeight: 700, fontSize: 14 }}>{value}</span>
  </div>
);
const StatTile = ({ color, label, value, hint }) => (
  <div style={{ ...S.card, flex: 1, padding: 16 }}>
    <div style={{ color: C.muted, fontSize: 11.5 }}>{label}</div>
    <div style={{ fontSize: 22, fontWeight: 700, color, marginTop: 4 }}>{value}</div>
    <div style={{ color: C.muted, fontSize: 11, marginTop: 2 }}>{hint}</div>
  </div>
);
const Toggle = ({ icon, title, sub, on, set }) => (
  <div style={{ display: "flex", alignItems: "center", gap: 12, padding: "8px 0" }}>
    <div style={S.listIcon}>{icon}</div>
    <div style={{ flex: 1 }}><div style={{ fontSize: 13.5, fontWeight: 600 }}>{title}</div><div style={{ fontSize: 11.5, color: C.muted }}>{sub}</div></div>
    <button onClick={() => set(!on)} style={{ ...S.switch, background: on ? C.green : C.border }} aria-pressed={on}><span style={{ ...S.knob, transform: on ? "translateX(18px)" : "translateX(0)" }} /></button>
  </div>
);

/* -------------------------------- styles ---------------------------------- */
const S = {
  stage: { minHeight: "100vh", background: "#070A14", display: "flex", justifyContent: "center", fontFamily: "Inter, system-ui, sans-serif", color: C.ink },
  phone: { width: "min(440px, 100%)", minHeight: "100vh", background: `radial-gradient(700px 380px at 80% -8%, #16203c 0%, ${C.bg} 55%)`, position: "relative", display: "flex", flexDirection: "column", borderLeft: `1px solid ${C.border}`, borderRight: `1px solid ${C.border}` },

  header: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "16px 18px 12px", position: "sticky", top: 0, zIndex: 5, background: "rgba(11,16,32,.82)", backdropFilter: "blur(10px)", borderBottom: `1px solid ${C.border}` },
  logo: { width: 30, height: 30, borderRadius: 9, background: `linear-gradient(135deg,${C.amber},${C.amberSoft})`, display: "grid", placeItems: "center", boxShadow: `0 4px 14px ${C.amber}44` },
  headTitle: { fontFamily: "'Space Grotesk',sans-serif", fontWeight: 700, fontSize: 17 },
  avatar: { width: 34, height: 34, borderRadius: 999, background: C.violet, color: "#fff", border: "none", fontWeight: 700, fontSize: 12.5, cursor: "pointer", fontFamily: "inherit" },
  iconBtn: { background: "transparent", border: "none", cursor: "pointer", padding: 4 },
  bellBtn: { position: "relative", width: 34, height: 34, borderRadius: 999, background: C.bg2, border: `1px solid ${C.border}`, display: "grid", placeItems: "center", cursor: "pointer" },
  bellBadge: { position: "absolute", top: -3, right: -3, minWidth: 16, height: 16, padding: "0 4px", borderRadius: 999, background: C.coral, color: "#fff", fontSize: 9.5, fontWeight: 800, display: "grid", placeItems: "center", border: `2px solid ${C.bg}` },

  scroll: { flex: 1, overflowY: "auto", padding: "16px 16px 96px" },
  lead: { color: C.muted, fontSize: 13, lineHeight: 1.5, margin: "0 2px 14px" },
  card: { background: C.card, border: `1px solid ${C.border}`, borderRadius: 18, padding: 18, marginBottom: 14 },
  kicker: { color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: ".14em", textAlign: "center" },
  meterFoot: { display: "flex", alignItems: "center", justifyContent: "space-between", marginTop: 16 },
  vline: { width: 1, height: 28, background: C.border },
  twoCol: { display: "flex", gap: 12 },

  cardHead: { display: "flex", justifyContent: "space-between", alignItems: "center", marginBottom: 12 },
  cardTitle: { fontFamily: "'Space Grotesk',sans-serif", fontWeight: 600, fontSize: 14.5 },
  badge: { fontSize: 10.5, color: C.muted, border: `1px solid ${C.border}`, borderRadius: 999, padding: "3px 9px" },
  toggle: { display: "flex", gap: 3, background: C.bg2, padding: 3, borderRadius: 10, border: `1px solid ${C.border}` },
  tgBtn: { border: "none", background: "transparent", color: C.muted, fontSize: 11.5, fontWeight: 600, padding: "5px 11px", borderRadius: 7, cursor: "pointer", fontFamily: "inherit" },
  tgOn: { background: C.amber, color: C.bg },

  deltaPill: { display: "flex", alignItems: "center", gap: 4, fontSize: 11, fontWeight: 700, padding: "4px 9px", borderRadius: 999 },
  barsRow: { display: "flex", alignItems: "flex-end", gap: 8, height: 130, padding: "0 2px" },
  barCol: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 8, height: "100%" },
  barWrap: { flex: 1, width: "100%", display: "flex", alignItems: "flex-end" },
  barLbl: { fontSize: 11 },
  cmpFoot: { display: "flex", alignItems: "center", justifyContent: "center", gap: 22, marginTop: 14 },

  dueLabel: { color: C.muted, fontSize: 11, fontWeight: 700, letterSpacing: ".14em" },
  dueAmt: { display: "flex", alignItems: "baseline", gap: 4, fontSize: 40, fontWeight: 700, marginTop: 6, letterSpacing: "-.02em" },
  dueMeta: { display: "flex", alignItems: "center", gap: 6, color: C.muted, fontSize: 12, marginTop: 6 },
  payBtn: { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, width: "100%", marginTop: 18, background: `linear-gradient(135deg,${C.amber},${C.amberSoft})`, color: C.bg, border: "none", borderRadius: 13, padding: "13px", fontSize: 14.5, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" },
  outlineBtn: { width: "100%", background: "transparent", color: C.ink, border: `1px solid ${C.border}`, borderRadius: 13, padding: "12px", fontSize: 14, fontWeight: 700, cursor: "pointer", fontFamily: "inherit" },
  paidBox: { display: "flex", alignItems: "center", justifyContent: "center", gap: 8, marginTop: 18, padding: 13, background: "rgba(61,220,151,.1)", border: `1px solid rgba(61,220,151,.3)`, borderRadius: 13, color: C.green, fontWeight: 700, fontSize: 14 },
  billRow: { display: "flex", justifyContent: "space-between", alignItems: "baseline" },
  barTrack: { height: 9, borderRadius: 999, background: C.bg2, marginTop: 12, overflow: "hidden", border: `1px solid ${C.border}` },
  barFill: { height: "100%", borderRadius: 999, transition: "width .6s ease" },

  listRow: { display: "flex", alignItems: "center", gap: 12, padding: "11px 0" },
  listIcon: { width: 34, height: 34, borderRadius: 10, background: C.bg2, border: `1px solid ${C.border}`, display: "grid", placeItems: "center", flexShrink: 0 },

  applRow: { display: "flex", alignItems: "center", gap: 12 },
  applIcon: { width: 36, height: 36, borderRadius: 10, background: C.bg2, border: `1px solid ${C.border}`, display: "grid", placeItems: "center", flexShrink: 0 },
  applName: { fontSize: 13, fontWeight: 600, display: "flex", alignItems: "center", gap: 8 },
  onPill: { fontSize: 9, fontWeight: 800, color: C.green, background: "rgba(61,220,151,.12)", padding: "1px 6px", borderRadius: 5 },
  offPill: { fontSize: 9, fontWeight: 700, color: C.muted, padding: "1px 6px" },
  applTrack: { height: 6, borderRadius: 999, background: C.bg2, marginTop: 6, overflow: "hidden" },
  applBar: { height: "100%", borderRadius: 999, background: `linear-gradient(90deg,${C.amber},${C.amberSoft})`, transition: "width .5s ease" },
  applWatts: { fontSize: 14, fontWeight: 700, minWidth: 46, textAlign: "right" },
  wUnit: { color: C.muted, fontSize: 10.5, marginLeft: 2 },

  tip: { display: "flex", gap: 10, alignItems: "flex-start", padding: "12px 14px", background: "rgba(61,220,151,.06)", border: `1px solid rgba(61,220,151,.18)`, borderRadius: 13, fontSize: 12.5, lineHeight: 1.45 },
  statusRing: { width: 72, height: 72, borderRadius: 999, border: `2.5px solid`, display: "grid", placeItems: "center", margin: "0 auto" },

  sectionLabel: { color: C.muted, fontSize: 10.5, fontWeight: 700, letterSpacing: ".14em", margin: "6px 4px 8px" },
  bigAvatar: { width: 52, height: 52, borderRadius: 999, background: C.violet, color: "#fff", display: "grid", placeItems: "center", fontWeight: 700, fontSize: 17 },
  switch: { width: 42, height: 24, borderRadius: 999, border: "none", padding: 3, cursor: "pointer", transition: "background .2s", display: "flex" },
  knob: { width: 18, height: 18, borderRadius: 999, background: "#fff", transition: "transform .2s", display: "block" },

  /* auth */
  segment: { display: "flex", gap: 4, background: C.bg2, padding: 4, borderRadius: 12, border: `1px solid ${C.border}` },
  segBtn: { flex: 1, border: "none", background: "transparent", color: C.muted, fontSize: 13, fontWeight: 600, padding: "9px", borderRadius: 9, cursor: "pointer", fontFamily: "inherit" },
  segOn: { background: C.card, color: C.ink, boxShadow: "0 1px 6px rgba(0,0,0,.3)" },
  field: { display: "flex", alignItems: "center", gap: 10, background: C.bg2, border: `1px solid ${C.border}`, borderRadius: 12, padding: "0 13px", height: 48 },
  input: { flex: 1, background: "transparent", border: "none", outline: "none", color: C.ink, fontSize: 14, fontFamily: "inherit" },
  select: { flex: 1, background: "transparent", border: "none", outline: "none", color: C.ink, fontSize: 14, fontFamily: "inherit", appearance: "none" },
  errBox: { marginTop: 12, padding: "10px 13px", background: "rgba(255,107,129,.1)", border: `1px solid rgba(255,107,129,.3)`, borderRadius: 11, color: C.coral, fontSize: 12.5 },
  linkBtn: { background: "none", border: "none", color: C.amber, fontWeight: 700, cursor: "pointer", fontSize: 12, fontFamily: "inherit", padding: 0 },

  /* notifications */
  notifBackdrop: { position: "fixed", inset: 0, background: "rgba(5,8,16,.5)", zIndex: 20, display: "flex", justifyContent: "center" },
  notifPanel: { width: "min(440px,100%)", marginTop: 64, alignSelf: "flex-start", background: C.card, border: `1px solid ${C.border}`, borderRadius: 18, margin: "64px 14px 0", height: "fit-content", overflow: "hidden", boxShadow: "0 16px 40px rgba(0,0,0,.5)" },
  notifHead: { display: "flex", alignItems: "center", justifyContent: "space-between", padding: "14px 16px", borderBottom: `1px solid ${C.border}` },
  notifRow: { display: "flex", gap: 12, padding: "13px 16px", borderBottom: `1px solid ${C.border}`, alignItems: "flex-start" },
  notifIcon: { width: 34, height: 34, borderRadius: 10, display: "grid", placeItems: "center", flexShrink: 0 },

  nav: { position: "fixed", bottom: 0, left: "50%", transform: "translateX(-50%)", width: "min(440px,100%)", display: "flex", background: "rgba(11,16,32,.92)", backdropFilter: "blur(14px)", borderTop: `1px solid ${C.border}`, padding: "9px 6px calc(9px + env(safe-area-inset-bottom))", zIndex: 10 },
  navBtn: { flex: 1, display: "flex", flexDirection: "column", alignItems: "center", gap: 4, background: "transparent", border: "none", cursor: "pointer", position: "relative", padding: "2px 0", fontFamily: "inherit" },
  navLabel: { fontSize: 10.5 },
  navDot: { position: "absolute", top: -9, width: 4, height: 4, borderRadius: 999, background: C.amber },
};

const CSS = `
@import url('https://fonts.googleapis.com/css2?family=Inter:wght@400;500;600;700&family=Space+Grotesk:wght@500;600;700&family=JetBrains+Mono:wght@700&display=swap');
.pp-mono { font-family: 'JetBrains Mono', monospace; }
.pp-page { animation: ppfade .28s ease; }
.pp-drop { animation: ppdrop .22s ease; }
.pp-spin { animation: ppspin .8s linear infinite; }
.pp-pulse-ring { position:absolute; inset:18px; border-radius:999px; border:2px solid ${C.amber}; opacity:0; animation: pppulse 2.6s ease-out infinite; pointer-events:none; }
@keyframes ppfade { from{opacity:0; transform:translateY(6px)} to{opacity:1; transform:none} }
@keyframes ppdrop { from{opacity:0; transform:translateY(-10px)} to{opacity:1; transform:none} }
@keyframes ppspin { to{ transform:rotate(360deg) } }
@keyframes pppulse { 0%{transform:scale(.92);opacity:.5} 70%{opacity:0} 100%{transform:scale(1.12);opacity:0} }
input::placeholder { color: ${C.muted}; }
button:focus-visible, input:focus-visible, select:focus-visible { outline: 2px solid ${C.cyan}; outline-offset: 2px; border-radius: 8px; }
::-webkit-scrollbar { width: 0; }
@media (prefers-reduced-motion: reduce){ .pp-page,.pp-pulse-ring,.pp-drop,.pp-spin{ animation:none } }
`;