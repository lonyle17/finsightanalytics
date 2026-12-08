"""Production entry point: read-only dashboard, demo exports, and predictions.

Only aggregate dashboard reads, row-level demo exports, and model-inference
routes are mounted. Auth and the generic view browser remain in
``backend.main`` so they are not exposed by the production service. Exports are
read-only and currently operate on synthetic/demo data.
"""
from __future__ import annotations

import csv
import json
import os
from urllib.parse import urlparse

import pymysql
from fastapi import FastAPI, Request
from fastapi.responses import JSONResponse

from . import dashboard, dashboard_export, database, predictions

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NPL_SUMMARY = os.path.join(_ROOT, "npl_outputs", "npl_summary.json")
NPL_FLAGGED = os.path.join(_ROOT, "npl_outputs", "npl_flagged_loans.csv")

SCHEMA = "2026_3dsa_1_finsightanalytics"
dsn = urlparse(os.environ.get("DATABASE_URL", ""))
if dsn.path != f"/{SCHEMA}" or not dsn.hostname or not os.environ.get("MYSQL_SSL_CA"):
    raise RuntimeError("FinSight requires its named MySQL schema and a trusted CA")

app = FastAPI(title="FinSight Analytics Dashboard", docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(dashboard.router)
app.include_router(dashboard_export.router)
app.include_router(predictions.router)


@app.exception_handler(pymysql.MySQLError)
async def unavailable(_request: Request, _error: pymysql.MySQLError):
    return JSONResponse({"detail": "FinSight database is temporarily unavailable."}, status_code=503)


@app.get("/health")
def health():
    database.query("SELECT loan_status_id FROM loan_origination LIMIT 0")
    database.query("SELECT txn_count FROM monthly_transaction_summary LIMIT 0")
    database.query("SELECT fraud_count FROM v_fraud_dashboard LIMIT 0")
    return {"status": "ok"}


@app.get("/api/views/v_fraud_dashboard")
def fraud_dashboard():
    rows = database.query("SELECT * FROM v_fraud_dashboard ORDER BY month DESC LIMIT 120")
    return {"view": "v_fraud_dashboard", "count": len(rows), "rows": rows}


@app.get("/api/compliance/npl")
def compliance_npl():
    # Production serves the committed static report (no local openNPL PostgreSQL here).
    try:
        with open(NPL_SUMMARY, encoding="utf-8") as f:
            summary = json.load(f)
        summary["source"] = "static"
        return summary
    except FileNotFoundError:
        return JSONResponse({"detail": "Compliance report unavailable."}, status_code=404)


@app.get("/api/compliance/npl-flagged")
def compliance_flagged(limit: int = 100):
    try:
        with open(NPL_FLAGGED, encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            return {"source": "static", "rows": [row for _, row in zip(range(min(limit, 10000)), reader)]}
    except FileNotFoundError:
        return JSONResponse({"detail": "Flagged loans unavailable."}, status_code=404)
