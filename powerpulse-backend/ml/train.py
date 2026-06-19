"""
STAGE 2 — ML MODEL
------------------
Trains the appliance-prediction model.

Problem framing: ENERGY DISAGGREGATION (NILM).
  input  : features from the aggregate meter signal only
  output : estimated watts for EACH appliance simultaneously

We use a MultiOutputRegressor wrapping a RandomForest: one model predicts the
power of every appliance at once. On/off status in the app is then simply
"predicted watts > ON_THRESHOLD_W". The trained bundle is saved to model.pkl.
"""
from pathlib import Path
import sys
import numpy as np
import pandas as pd
import joblib
from sklearn.ensemble import RandomForestRegressor
from sklearn.multioutput import MultiOutputRegressor
from sklearn.model_selection import train_test_split
from sklearn.metrics import mean_absolute_error

ROOT = Path(__file__).resolve().parents[1]
sys.path.append(str(ROOT))
from ml.appliances import APP_IDS, APPLIANCES, ON_THRESHOLD_W
from ml.features import build_features_frame, FEATURE_COLS

DATA = ROOT / "data" / "dataset.csv"
MODEL_OUT = ROOT / "ml" / "model.pkl"


def main():
    if not DATA.exists():
        raise SystemExit("dataset.csv not found — run data/generate_dataset.py first")
    df = pd.read_csv(DATA, parse_dates=["ts"])

    X = build_features_frame(df)
    Y = df[APP_IDS]
    Xtr, Xte, Ytr, Yte = train_test_split(X, Y, test_size=0.2, random_state=0, shuffle=True)

    model = MultiOutputRegressor(
        RandomForestRegressor(n_estimators=120, max_depth=16, n_jobs=-1, random_state=0)
    )
    model.fit(Xtr, Ytr)

    # ---- evaluation -------------------------------------------------------
    pred = np.clip(model.predict(Xte), 0, None)
    print(f"{'appliance':<18}{'MAE (W)':>10}{'on/off acc':>12}")
    print("-" * 40)
    accs = []
    for i, aid in enumerate(APP_IDS):
        mae = mean_absolute_error(Yte.iloc[:, i], pred[:, i])
        true_on = (Yte.iloc[:, i].values > ON_THRESHOLD_W)
        pred_on = (pred[:, i] > ON_THRESHOLD_W)
        acc = (true_on == pred_on).mean()
        accs.append(acc)
        name = next(a["name"] for a in APPLIANCES if a["id"] == aid)
        print(f"{name:<18}{mae:>10.1f}{acc:>11.0%}")
    print("-" * 40)
    print(f"{'mean on/off accuracy':<28}{np.mean(accs):>11.0%}")
    overall_mae = mean_absolute_error(Yte, pred)
    print(f"{'overall power MAE (W)':<28}{overall_mae:>11.1f}")

    bundle = {
        "model": model,
        "feature_cols": FEATURE_COLS,
        "app_ids": APP_IDS,
        "on_threshold": ON_THRESHOLD_W,
        "metrics": {"mean_onoff_acc": float(np.mean(accs)), "overall_mae": float(overall_mae)},
    }
    joblib.dump(bundle, MODEL_OUT)
    print(f"\nSaved model -> {MODEL_OUT}")


if __name__ == "__main__":
    main()
