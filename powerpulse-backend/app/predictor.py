"""
STAGE 3 — PREDICTION
--------------------
Loads model.pkl and turns a single live aggregate reading into the per-appliance
list the app renders. Keeps a short rolling buffer so the same dynamic features
used in training are available at inference time.
"""
from pathlib import Path
import sys
from collections import deque
import joblib
import numpy as np

ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT))
from ml.appliances import APP_BY_ID
from ml.features import build_features_point, WINDOW

MODEL_PATH = ROOT / "ml" / "model.pkl"


class AppliancePredictor:
    def __init__(self):
        if not MODEL_PATH.exists():
            raise FileNotFoundError("model.pkl missing — run ml/train.py first")
        b = joblib.load(MODEL_PATH)
        self.model = b["model"]
        self.app_ids = b["app_ids"]
        self.threshold = b["on_threshold"]
        self.metrics = b.get("metrics", {})
        self._buf = deque(maxlen=WINDOW)

    def predict(self, agg_watts, ts):
        """agg_watts: float, ts: datetime -> list of appliance dicts for the UI."""
        self._buf.append(float(agg_watts))
        X = build_features_point(self._buf, ts)
        watts = np.clip(self.model.predict(X)[0], 0, None)

        out = []
        for aid, w in zip(self.app_ids, watts):
            meta = APP_BY_ID[aid]
            on = bool(w > self.threshold)
            out.append({
                "id": aid,
                "name": meta["name"],
                "icon": meta["icon"],
                "watts": int(round(w)) if on else 0,
                "on": on,
            })
        return out


# module-level singleton (loaded once)
predictor = AppliancePredictor()

if __name__ == "__main__":
    from datetime import datetime
    for w in (60, 1500, 2200):
        res = predictor.predict(w, datetime(2025, 6, 1, 20, 0))
        active = [f"{a['name']} {a['watts']}W" for a in res if a["on"]]
        print(f"agg={w}W -> ON: {active}")
