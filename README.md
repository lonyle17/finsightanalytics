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

## Local openNPL (compliance) — optional

The compliance module is a **mirror of the openNPL EBA NPL template** stored in PostgreSQL, plus an
optional **live bridge** and a validated **CSV ingest** for local demos.

### Prerequisites

- **PostgreSQL** (local) — holds the `credit` source schema and the `npl` mirror schema.
- `psycopg2-binary` (already in `requirements.txt`).

> `etl_scripts/npl_export.py` runs entirely inside PostgreSQL. Its SQL reads
> `credit.loan_origination` and `credit.ref_loan_status` from the PostgreSQL database, **not** from
> MySQL. A PostgreSQL database with only a MySQL connection configured will fail at this step.

### 0. Load the PostgreSQL `credit` schema (fresh database only)

If the target PostgreSQL database does not already have `credit.loan_origination` and
`credit.ref_loan_status`, load the PostgreSQL schema and sample seed first:

```powershell
$psql = 'C:\Program Files\PostgreSQL\19\bin\psql.exe'
& $psql -U postgres -h localhost -d postgres -c "CREATE DATABASE finsight;"
& $psql -U postgres -h localhost -d finsight -v ON_ERROR_STOP=1 -f sql_schema\credit_risk_schema.sql
& $psql -U postgres -h localhost -d finsight -v ON_ERROR_STOP=1 -f sql_schema\seed_synthetic.sql
```

> **Warning:** `sql_schema/credit_risk_schema.sql` starts with `DROP SCHEMA IF EXISTS credit CASCADE;`.
> Run it only against a dedicated/demo database, never a database whose `credit` schema you need to keep.

Verify:

```powershell
& $psql -U postgres -h localhost -d finsight -c "SELECT count(*) FROM credit.loan_origination;"
```

### 1. Create the `npl` schema and load data

```bash
python etl_scripts/npl_export.py --db "postgresql://user:pass@localhost:5432/finsight"
```

Creates the `npl` schema (from `sql_schema/npl_schema.sql`) and maps the PostgreSQL
`credit.loan_origination` data into it (counterparty, loan, enforcement).

> Use a literal `@` in the DSN, not `\@`. If the password contains `@`, `:`, `/`, `#`, or `%`, URL
> parsing can break; set `PGPASSWORD` and omit the password from the URL instead:
>
> ```powershell
> $env:PGPASSWORD = 'your-password'
> python etl_scripts/npl_export.py --db "postgresql://postgres@localhost:5432/finsight"
> ```

### 2. Generate the static compliance report

```bash
python etl_scripts/npl_report.py --db "postgresql://user:pass@localhost:5432/finsight"
```

Writes `npl_outputs/npl_summary.json` and `npl_outputs/npl_flagged_loans.csv`.

### 3. Enable the live bridge

Add to `backend/.env`:

```
OPENNPL_DATABASE_URL=postgresql://user:pass@localhost:5432/finsight
```

Restart the backend. The **Compliance** tab now queries the `npl` schema live (shows a **Live** badge).
Leave `OPENNPL_DATABASE_URL` unset to use the committed static report instead.

### 4. Ingest new loans (live bridge only)

With the live bridge enabled, the Compliance tab shows an **"Ingest new loans (CSV)"** upload. The CSV
needs at least `loan_identifier,counterparty_identifier` (optional: `days_in_pastdue`,
`principal_balance`, `current_interest_rate`, `loan_status`, `severity`, dates, …). Every row is
validated against the schema; if any row is invalid, nothing is inserted and an error is returned.
A successful ingest updates both the live and static summaries.

Sample: `test_inputs/npl_ingest_sample.csv`.

### Expand the demo data

To append at least 100 rows to every dashboard source and rebuild the openNPL mirror:

```powershell
python etl_scripts/generate_demo_data.py --count 150
```

The generator:

- appends synthetic borrowers, loans, installments, card transactions, and fraud cases to the
  MySQL and PostgreSQL `credit` schemas;
- refreshes `credit.monthly_transaction_summary` and the PostgreSQL materialized monthly view;
- rebuilds the PostgreSQL `npl` schema from `credit.loan_origination`;
- regenerates `npl_outputs/npl_summary.json` and `npl_flagged_loans.csv`.

It requires both `DATABASE_URL` and `OPENNPL_DATABASE_URL` in `backend/.env`. It appends to existing
data rather than deleting it, except that the PostgreSQL `npl` mirror is intentionally rebuilt.

---

## Notes

- **Trained models** are committed in `ml/models/*.joblib`, so prediction works
  without retraining.
- **To retrain**, you first need data in MySQL, then:
  ```bash
  python ml/train_fraud.py extract && python ml/train_fraud.py train
  python ml/train_customer_profiles.py extract --db "mysql://…" && python ml/train_customer_profiles.py cluster && python ml/train_customer_profiles.py train
  ```
- **NPL compliance** is a separate PostgreSQL stack:
  - **Static report (production):** `npl_outputs/npl_summary.json` is committed; the
    Compliance tab reads it via `/api/compliance/npl`.
  - **Live bridge (local demo, scenario 2):** set `OPENNPL_DATABASE_URL` in `backend/.env`
    to the PostgreSQL `npl` schema and the tab queries it live (shows a "Live" badge);
    leave it unset to use the static report.
  - **Refresh the static report on the live site** (regenerate, then commit + push):
    ```bash
    python etl_scripts/npl_export.py --db "postgresql://…"   # PostgreSQL credit -> PostgreSQL npl
    python etl_scripts/npl_report.py --db "postgresql://…"   # npl -> npl_outputs/*
    git add npl_outputs/npl_summary.json && git commit -m "refresh NPL report" && git push
    ```
- **CSV files** are git-ignored except `test_inputs/*.csv`.
- `docs/` and `data/raw/` are excluded from the repo.
