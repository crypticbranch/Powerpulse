"""
STAGE 1 — DATASET
-----------------
Generates a labeled smart-meter dataset, one row per minute.

  ts        : timestamp
  agg_w     : total household power (what a single meter actually measures)
  <app_id>  : ground-truth power of each appliance (the labels we train on)

This simulates what you'd otherwise collect from per-appliance smart plugs or
a public NILM dataset (UK-DALE / REDD / iAWE). To train on real data instead,
produce a CSV with these same columns and skip this script.

The model never sees the per-appliance columns at inference time — it only gets
`agg_w` and learns to pull the appliances back out (energy disaggregation).
"""
import numpy as np
import pandas as pd
from pathlib import Path
import sys

sys.path.append(str(Path(__file__).resolve().parents[1]))
from ml.appliances import APPLIANCES, APP_IDS

OUT = Path(__file__).resolve().parent / "dataset.csv"
DAYS = 21
SEED = 42


def _hour_active(hour, on_hours):
    return any(lo <= hour < hi for lo, hi in on_hours)


def simulate(days=DAYS, seed=SEED):
    rng = np.random.default_rng(seed)
    minutes = days * 24 * 60
    ts = pd.date_range("2025-05-01", periods=minutes, freq="min")
    hours = ts.hour.values + ts.minute.values / 60.0
    cols = {a: np.zeros(minutes) for a in APP_IDS}

    for app in APPLIANCES:
        aid, peak, duty = app["id"], app["peak_w"], app["duty"]
        if app["sessions"] == (1, 1) and app["dur"][0] >= 1440:
            # always-on appliance (fridge, router): runs every minute, cycles via duty
            base = peak * (0.9 + rng.normal(0, 0.04, minutes))
            if duty < 1.0:
                # compressor cycling: ~on for a stretch, off for a stretch
                cycle = (np.sin(np.arange(minutes) / 22.0) > (1 - 2 * duty)).astype(float)
                cols[aid] = base * np.where(cycle > 0, 1.0, 0.05)
            else:
                cols[aid] = base
            continue

        # session-based appliances
        for d in range(days):
            n = rng.integers(app["sessions"][0], app["sessions"][1] + 1)
            for _ in range(n):
                # pick a start hour weighted toward this appliance's active windows
                start_h = rng.uniform(0, 24)
                if not _hour_active(int(start_h) % 24, app["on_hours"]):
                    if rng.random() > 0.15:  # mostly stick to active hours
                        cand = [lo + rng.random() * (hi - lo) for lo, hi in app["on_hours"]]
                        start_h = float(rng.choice(cand))
                dur = int(rng.integers(app["dur"][0], app["dur"][1] + 1))
                start = d * 1440 + int(start_h * 60)
                end = min(start + dur, minutes)
                if start >= minutes:
                    continue
                length = end - start
                # ramp + duty cycling within the session
                cyc = (rng.random(length) < duty).astype(float)
                ramp = np.clip(np.minimum(np.arange(length) / 3.0, 1.0), 0, 1)
                cols[aid][start:end] = peak * ramp * cyc * (0.9 + rng.normal(0, 0.05, length))

    df = pd.DataFrame({"ts": ts})
    for a in APP_IDS:
        df[a] = np.clip(cols[a], 0, None).round(1)

    # aggregate = sum of appliances + small standby base + meter noise
    standby = 18
    noise = rng.normal(0, 12, minutes)
    df["agg_w"] = (df[APP_IDS].sum(axis=1) + standby + noise).clip(lower=0).round(1)
    return df[["ts", "agg_w"] + APP_IDS]


if __name__ == "__main__":
    df = simulate()
    df.to_csv(OUT, index=False)
    on = (df[APP_IDS] > 25).mean().round(2).to_dict()
    print(f"Wrote {len(df):,} rows -> {OUT}")
    print(f"Aggregate watts: mean={df.agg_w.mean():.0f}  max={df.agg_w.max():.0f}")
    print(f"Fraction of time each appliance is ON: {on}")
