"""
Shared feature engineering.

The model only ever sees the AGGREGATE signal, so features must be derivable from
the meter alone (current power, its recent dynamics, and the time of day). The exact
same transform runs at training time (over the full dataframe) and at prediction time
(over a short rolling buffer) — keeping them in one place prevents train/serve skew.
"""
import numpy as np
import pandas as pd

WINDOW = 5  # minutes of context for rolling features

FEATURE_COLS = [
    "power", "roll_mean", "roll_std", "delta", "roll_max", "hour_sin", "hour_cos",
]


def _time_feats(ts):
    h = ts.hour + ts.minute / 60.0
    return np.sin(2 * np.pi * h / 24), np.cos(2 * np.pi * h / 24)


def build_features_frame(df):
    """Vectorized features for the whole training dataframe. df has ts, agg_w."""
    p = df["agg_w"].astype(float)
    out = pd.DataFrame(index=df.index)
    out["power"] = p
    out["roll_mean"] = p.rolling(WINDOW, min_periods=1).mean()
    out["roll_std"] = p.rolling(WINDOW, min_periods=1).std().fillna(0)
    out["delta"] = p.diff().fillna(0)
    out["roll_max"] = p.rolling(WINDOW, min_periods=1).max()
    hs, hc = _time_feats(df["ts"].dt)
    out["hour_sin"], out["hour_cos"] = hs, hc
    return out[FEATURE_COLS]


def build_features_point(buffer, ts):
    """
    Features for a single live reading.
    `buffer` is an iterable of the last WINDOW aggregate-watt values (oldest..newest).
    `ts` is a pandas/py datetime for the newest reading.
    """
    arr = np.asarray(list(buffer)[-WINDOW:], dtype=float)
    power = arr[-1]
    roll_mean = arr.mean()
    roll_std = arr.std() if len(arr) > 1 else 0.0
    delta = arr[-1] - arr[-2] if len(arr) > 1 else 0.0
    roll_max = arr.max()
    h = ts.hour + ts.minute / 60.0
    hs, hc = np.sin(2 * np.pi * h / 24), np.cos(2 * np.pi * h / 24)
    row = [power, roll_mean, roll_std, delta, roll_max, hs, hc]
    return pd.DataFrame([row], columns=FEATURE_COLS)
