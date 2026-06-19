# PowerPulse — Backend & ML Pipeline

Appliance prediction + live usage + billing API for the PowerPulse app.

The whole system follows one flow:

```
Dataset  ->  ML Model  ->  Prediction  ->  Dashboard / App
(stage 1)    (stage 2)     (stage 3)       (stage 4)
```

The "appliance prediction" is a real trained model that performs **energy
disaggregation (NILM)**: it takes the single aggregate meter reading and
estimates how many watts each appliance is drawing right now.

---

## Project layout

```
backend/
  data/
    generate_dataset.py   # STAGE 1  builds a labeled dataset -> dataset.csv
    dataset.csv           #          (generated)
  ml/
    appliances.py         #          shared appliance definitions (match the frontend)
    features.py           #          feature engineering (shared train + serve)
    train.py              # STAGE 2  trains the disaggregation model -> model.pkl
    model.pkl             #          (generated)
  app/
    predictor.py          # STAGE 3  loads model.pkl, predicts per-appliance watts
    database.py           #          SQLite tables + seeding
    main.py               # STAGE 4  FastAPI endpoints the app calls
  requirements.txt
```

---

## Run it (3 commands)

```bash
pip install -r requirements.txt

python data/generate_dataset.py     # stage 1 -> data/dataset.csv
python ml/train.py                  # stage 2 -> ml/model.pkl  (prints accuracy)

uvicorn app.main:app --reload       # stage 3+4 -> http://localhost:8000
```

Open http://localhost:8000/docs for interactive API docs.

Current model performance (printed by `train.py`):
- mean on/off accuracy across appliances: **~98%**
- overall per-appliance power error (MAE): **~4 W**

> These numbers are high partly because the demo dataset is synthetic and clean.
> On real data (UK-DALE / REDD / your own smart plugs) expect lower, more honest
> accuracy — overlapping appliances at similar wattage are genuinely hard to tell
> apart from a single meter. The pipeline doesn't change; only `dataset.csv` does.

---

## API endpoints (consumed by the frontend)

| Method | Path                      | Returns / does                                  |
|--------|---------------------------|-------------------------------------------------|
| GET    | `/api/realtime`           | `{ watts, todayKwh }`                            |
| GET    | `/api/history?period=day` | `[{ label, kwh }]` — also `week`, `month`       |
| GET    | `/api/appliances`         | `[{ id, name, icon, watts, on }]` — **ML output** |
| POST   | `/api/pay`                | record a payment `{ amount }`                    |
| POST   | `/api/outage`             | report an outage `{ note }`                      |
| GET    | `/api/outage/status`      | current outage status                           |
| POST   | `/api/ingest`             | push a real meter reading `{ watts }`           |
| GET    | `/api/model`              | model metrics (transparency)                    |

---

## Connecting the frontend

The React app (`PowerPulse.jsx`) already calls these exact paths. For local dev,
either:

1. set a base URL — change `fetch("/api/...")` to `fetch(API_BASE + "/api/...")`
   with `const API_BASE = "http://localhost:8000"`, **or**
2. add a dev proxy so `/api` forwards to `:8000`. In `vite.config.js`:

```js
export default { server: { proxy: { "/api": "http://localhost:8000" } } }
```

CORS is already open on the backend (`allow_origins=["*"]`) — tighten it to your
real domain before going live.

## Connecting a real meter / ESP32 (replacing demo mode)

`main.py` runs a background simulator so the app is alive immediately. To use real
data, stop relying on the simulator and have your device POST readings:

```bash
curl -X POST http://localhost:8000/api/ingest \
     -H "Content-Type: application/json" -d '{"watts": 2350}'
```

Each pushed reading is stored, flows into `/api/realtime` and `/api/history`, and
is disaggregated by the model on the next `/api/appliances` call. (To fully
disable the simulator, remove the `meter_loop()` task in `main.py`.)

---

## Hosting

- **Backend**: Render or Railway. Start command: `uvicorn app.main:app --host 0.0.0.0 --port $PORT`.
  Commit `dataset.csv` and `model.pkl` so the service has them, or run the two
  build scripts in your deploy step. SQLite is fine to start; switch the
  SQLAlchemy URL to Postgres (TimescaleDB) when you outgrow it.
- **Frontend**: Vercel or Netlify, pointing `API_BASE` at the backend URL.

## Retraining

Re-run stage 1 + 2 whenever appliances change or you bring in new data:

```bash
python data/generate_dataset.py && python ml/train.py
```

`appliances.py` is the single source of truth — add an appliance there and it
propagates through the dataset, model, and API automatically (just keep the `id`
and `icon` in sync with the frontend).
