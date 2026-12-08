# FinSight Analytics — Loan Portfolio Risk & BI Platform

> **UST 3DSA-1 | DSA4157: Business Intelligence**
> Demo domain: `finsightanalytics.space`

FinSight Analytics is a fintech business intelligence dashboard built on an analytical banking schema, delivering:

- **Multi-view Portfolio Analytics** — exposure, NPL/delinquency, fraud, and collections dashboards.
- **Analyst Exports** — date-filtered, column-selectable CSV downloads and current-view PDF reports.
- **Predictive ML Scoring Sandbox** — real-time customer profiling and fraud batch scoring from trained models.
- **OpenNPL Compliance Bridge** — automated mapping to EBA non-performing-loan standards (>90 DPD).

## Team (3DSA-1)

- ADA, Adrian — Project Architect
- LOMINOQUE, Marga — UI/UX Designer
- VILLENA, Jerel — Business Strategist
- MATA, Bienn — Web Developer
- COPIA, Naijel — Data Analyst

## Tech stack

| Layer | Tech |
|---|---|
| Frontend | React (Vite), Tailwind CSS, Recharts, Lucide |
| Backend | FastAPI (Python) |
| Database | MySQL 8 (`credit` schema) — main platform |
| ML | scikit-learn (fraud RF, customer-profile RF, loan-default) |
| Compliance | openNPL (separate PostgreSQL stack) |

## Repository layout

```
├── src/                # Vite React frontend
├── backend/            # FastAPI (endpoints + auth + model inference)
├── ml/                 # training scripts + trained models
├── mysql/              # MySQL schema + seed + views
├── sql_schema/         # PostgreSQL schemas (openNPL module)
├── etl_scripts/        # data loaders + NPL ETL/report
├── test_inputs/        # sample prediction inputs
├── npl_outputs/        # NPL compliance report (JSON)
├── db.py               # shared MySQL connection helper
├── requirements.txt    # Python deps
└── package.json        # Node deps (frontend)
```

---

## How to run locally

### Prerequisites

- **Python 3.10+** (verified on 3.15)
- **Node.js 18+** (frontend)
- **MySQL 8.0.19+** (8.0.16+ for `CHECK`, 8.0.19+ for the `dim_date` seed)

### 1. Install dependencies

```bash
pip install -r requirements.txt -r backend/requirements.txt
npm install
```

### 2. Create the database schema + seed

Run in MySQL Workbench or the `mysql` CLI (in this order):

```bash
mysql -u <user> -p < mysql/credit_risk_schema.sql
mysql -u <user> -p credit < mysql/seed_synthetic.sql
mysql -u <user> -p credit < mysql/fraud_dashboard_view.sql
```

### 3. Configure the backend database connection

```bash
cp backend/.env.example backend/.env
```

Edit `backend/.env`:

```
DATABASE_URL=mysql://USER:PASSWORD@HOST:PORT/credit
```

> Write the password **raw** after `USER:` (no quotes, no `%xx`-encoding).

### 4. (Optional) Load the real data

The raw CSVs are **not** in this repo. Download them into `data/raw/`
(see the docstring in `etl_scripts/load_sample_data.py` for the exact file list), then:

```bash
python etl_scripts/load_sample_data.py --db "mysql://USER:PASSWORD@HOST:PORT/credit"
python etl_scripts/load_sample_data.py --only home-credit --n-borrowers 2000 --db "mysql://USER:PASSWORD@HOST:PORT/credit"
```

If you skip this, the committed seed has 5 synthetic rows and the committed models
still work for prediction.

### 5. Run the backend

```bash
python -m uvicorn backend.main:app --reload
# -> http://localhost:8000/docs  (interactive API docs)
```

### 6. Run the frontend (second terminal)

```bash
npm run dev
# -> http://localhost:5173
```

The frontend talks to the backend at `http://localhost:8000` by default.
Override with a Vite env var if needed: `VITE_API_URL=http://your-host:8000`.

### 7. Test

- **Dashboard** → four views (Portfolio, NPL & Delinquency, Fraud, Collections) backed by MySQL.
  - **Export CSV** → choose available dates, select at least one column, and download row-level data.
  - **Export PDF** → download the currently viewed dashboard with charts and tables.
- **ML Sandbox** → customer-profile form (18 fields) + fraud CSV upload
  (use `test_inputs/fraud_5rows.csv`).
- **Compliance** → compliance summary + severity + flagged loans.

---

## Notes

- **Trained models** are committed in `ml/models/*.joblib`, so prediction works
  without retraining.
- **To retrain**, you first need data in MySQL, then:
  ```bash
  python ml/train_fraud.py extract && python ml/train_fraud.py train
  python ml/train_customer_profiles.py extract --db "mysql://…" && python ml/train_customer_profiles.py cluster && python ml/train_customer_profiles.py train
  ```
- **NPL compliance** is a separate PostgreSQL stack. `npl_outputs/npl_summary.json`
  is committed (so `/api/compliance/npl` works), but `npl_outputs/npl_flagged_loans.csv`
  is not (CSV files are git-ignored). Regenerate it with
  `python etl_scripts/npl_report.py` once the openNPL Postgres schema is up.
- **CSV files** are git-ignored except `test_inputs/*.csv`.
- `docs/` and `data/raw/` are excluded from the repo.
