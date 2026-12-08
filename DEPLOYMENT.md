# Deployment — FinSight Analytics

## What's already live

- Production frontend: https://finsightanalytics.space / https://www.finsightanalytics.space
- Pushes to `main` install deps (Node 24), lint, build with Vite, and deploy to EC2
  (see `.github/workflows/paid-site.yml`).

## Production dashboard

The shared UST EC2 serves the frontend and proxies the dashboard, export, and prediction endpoints to the loopback-only FinSight FastAPI service. That service runs `backend.public_dashboard:app` with a TLS-verified, read-only MySQL account for `2026_3dsa_1_finsightanalytics`. It mounts the aggregate dashboard routes, read-only demo export routes, and the inference-only `/api/predict/*` routes, which load `ml/models/*.joblib` locally and never query MySQL. Its production environment is managed on EC2. The frontend uses same-origin API URLs by default for production builds.

The SQL in `mysql/production/` is a separately reviewed one-time bootstrap for an existing, verified empty schema. Take a private schema backup before applying the numbered scripts. Run 01, the optional synthetic sample data in 02, and 03 in order using a session already scoped to the intended schema. Run 04 to verify the resulting objects and row counts. The normal frontend workflow does not apply these scripts. Stop and inspect the schema after any partial failure.

The full API instructions below are for development or a separate reviewed rollout. The public production service exposes aggregate queries, synthetic demo exports, and model inference only — no auth or generic table browser.

## Why some tabs show “unavailable”

The React app uses same-origin API URLs in production builds. `/api/dashboard/*` is proxied to the
FinSight FastAPI service and works. `/api/predict/*` and `/api/compliance/*` need their service
routes and nginx locations; until those are deployed, the ML Sandbox and Compliance tabs show a
designed unavailable state instead of a raw `NetworkError`.

---

## 1. Deploy the FastAPI backend on the EC2 host

1. Make sure these ship with the repo (they do): `backend/`, `ml/`, `db.py`, `requirements.txt`, `npl_outputs/`.
2. Install Python deps:
   ```bash
   pip install -r requirements.txt -r backend/requirements.txt
   ```
3. Create `backend/.env`:
   ```
   DATABASE_URL=mysql://USER:PASSWORD@HOST:PORT/credit
   JWT_SECRET=<random-string>
   CORS_ORIGINS=https://finsightanalytics.space,https://www.finsightanalytics.space
   ```
   > Write the MySQL password **raw** (no quotes, no `%xx`-encoding).
4. Run the backend as a service (systemd or pm2), bound to localhost:
   ```bash
   python -m uvicorn backend.main:app --host 127.0.0.1 --port 8000
   # or: gunicorn -k uvicorn.workers.UvicornWorker backend.main:app -b 127.0.0.1:8000
   ```

## 2. Proxy `/api` to the backend (nginx)

In the `server` block that serves the frontend, add:

```nginx
location /api/        { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; }
location /health      { proxy_pass http://127.0.0.1:8000/health; }
location /docs        { proxy_pass http://127.0.0.1:8000/docs; }
location /openapi.json{ proxy_pass http://127.0.0.1:8000/openapi.json; }
```

If the host runs the restricted production entry point (`backend.public_dashboard:app`)
instead, proxy only the routes it mounts and keep the prediction block — without
`/api/predict/`, nginx returns its own 404 page for prediction requests and the ML
Sandbox never reaches the model service:

```nginx
location /api/dashboard/ { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; }
location /api/predict/   { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; client_max_body_size 10m; }
location = /api/views/v_fraud_dashboard { proxy_pass http://127.0.0.1:8000; proxy_set_header Host $host; proxy_set_header X-Forwarded-For $proxy_add_x_forwarded_for; }
location /health         { proxy_pass http://127.0.0.1:8000/health; }
```

`client_max_body_size` bounds the fraud CSV upload.

Then `nginx -t && systemctl reload nginx`.

## 3. Point the frontend at the backend

Because nginx proxies `/api` on the same domain, build the frontend with an **empty** base:

```
VITE_API_URL=""
```

Set this in the GitHub Actions build environment (or add a `.env.production` with `VITE_API_URL=`).
`src/api.js` already treats an empty `VITE_API_URL` as "same origin".

> Alternative (separate API host): deploy the backend at `https://api.finsightanalytics.space`,
> set `VITE_API_URL=https://api.finsightanalytics.space`, and add that origin to `CORS_ORIGINS`.

## 4. Database + data

- The backend reads the MySQL **`credit`** schema. Point `DATABASE_URL` at the same MySQL used in dev.
- If the database is empty, create the schema/seed/views:
  ```bash
  mysql -u <user> -p < mysql/credit_risk_schema.sql
  mysql -u <user> -p credit < mysql/seed_synthetic.sql
  mysql -u <user> -p credit < mysql/fraud_dashboard_view.sql
  ```
- To load real data, put the raw CSVs in `data/raw/` and run:
  ```bash
  python etl_scripts/load_sample_data.py --db "mysql://…"
  ```

## 5. ML models

The trained models (`ml/models/*.joblib`) ship with the repo and load automatically on first
prediction. No extra step. The host service needs the model artifacts plus `scikit-learn` and
`joblib` from the repo-root `requirements.txt`.

## 6. ML sandbox — new-data pipeline

- **Customer profile** (real-time): the form POSTs `18` feature values to `/api/predict/customer-profile`.
- **Fraud batch** (file): uploads a CSV with columns `amount,v1..v28` to `/api/predict/batch`.

Both are served by `backend/predictions.py`, which the dev API (`backend.main:app`) and the
production service (`backend.public_dashboard:app`) mount identically. They work once the
service is running with `ml/models/` present and nginx proxies `/api/predict/` (steps 1–3).
Prediction routes are inference-only and never query MySQL.

The static-site workflow ships only `deploy/site/`. Deploy the updated `backend/` and
`ml/models/` to the host and restart the FastAPI service separately.

## 7. Dashboard views

The Analyst Dashboard exposes four views through `backend/dashboard.py`:

| View | Endpoint | Basis |
|---|---|---|
| Portfolio | `/api/dashboard/kpis`, `/purpose-breakdown`, `/monthly-transactions` | Existing aggregates |
| NPL & Delinquency | `/api/dashboard/risk` | `loan_origination`, `loan_payment`, `ref_loan_status` |
| Fraud | `/api/dashboard/fraud` | `card_transaction`, `fraud_case` |
| Collections | `/api/dashboard/collections` | `loan_payment` |

All routes are read-only, use existing tables (no migration), and live under `/api/dashboard/`,
which the restricted nginx block already proxies. Deploy the updated `backend/` and restart
`backend.public_dashboard:app`; no nginx or schema change is required.

## 8. Analyst exports

The Dashboard tab has CSV and PDF export controls:

- **CSV** uses `backend/dashboard_export.py`:
  - `GET /api/dashboard/export/options?dataset=loans|transactions|overdue_installments`
  - `GET /api/dashboard/export/data?dataset=...&start=YYYY-MM-DD&end=YYYY-MM-DD&columns=...`
  - CSV is generated in the browser so it can reuse the dashboard’s friendly labels.
- **PDF** is generated in the browser from the current dashboard view with `html2canvas-pro` and
  `jspdf`, with browser print-to-PDF as a fallback.

Both endpoints are read-only, use existing tables, and live under `/api/dashboard/`, already
covered by the restricted nginx proxy. Deploy the updated `backend/` and restart the service;
no nginx or schema change is required. Exports are capped at 50,000 rows and 5,000 distinct dates.

> The exports expose row-level data and currently operate on synthetic demo data. Before loading
> real borrower or transaction data, put the export endpoints behind authentication/authorization.

## 9. openNPL

- **Static report (production):** the Compliance tab reads the committed `npl_outputs/npl_summary.json`
  via `/api/compliance/npl`. The production service (`backend.public_dashboard:app`) now mounts this
  endpoint, so the tab shows the static report ("Static" badge) instead of "unavailable".
- **Live bridge (local demo, scenario 2):** the dev API (`backend.main:app`) additionally tries the
  local openNPL PostgreSQL first when `OPENNPL_DATABASE_URL` is set in `backend/.env`; the tab then
  shows live numbers with a "Live" badge and falls back to the static report otherwise. This only
  works when the backend and the openNPL PostgreSQL run on the same machine.
- **Refresh the static report on the live site** — run the ETL + report locally, then commit + push:
  ```bash
  python etl_scripts/npl_export.py --db "postgresql://…"   # MySQL credit -> Postgres npl
  python etl_scripts/npl_report.py --db "postgresql://…"   # npl -> npl_outputs/*
  git add npl_outputs/npl_summary.json && git commit -m "refresh NPL report" && git push
  ```
  The CI redeploys the frontend and the updated JSON is served by the compliance endpoint.
- **Per-loan detail** (`npl_outputs/npl_flagged_loans.csv`) is not committed (CSV git-ignored);
  in production the flagged-loans table shows the designed "not included" note. The full openNPL
  module (Django + PostgreSQL) remains a separate, locally-demoed stack.

## Verify

```bash
curl https://www.finsightanalytics.space/health              # -> {"status":"ok"}
curl https://www.finsightanalytics.space/api/dashboard/kpis  # -> JSON of KPIs
curl https://www.finsightanalytics.space/api/dashboard/risk
curl https://www.finsightanalytics.space/api/dashboard/fraud
curl https://www.finsightanalytics.space/api/dashboard/collections
curl 'https://www.finsightanalytics.space/api/dashboard/export/options?dataset=loans'
curl 'https://www.finsightanalytics.space/api/dashboard/export/data?dataset=loans&columns=loan_id,status,loan_amount'
curl -s -X POST https://www.finsightanalytics.space/api/predict/batch \
  -F model=fraud -F file=@test_inputs/fraud_5rows.csv        # -> {"model":"fraud","count":5,...}
```
