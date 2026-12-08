"""FastAPI backend for FinSight Analytics.

Run from the repo root::

    uvicorn backend.main:app --reload

Then open http://localhost:8000/docs for the interactive OpenAPI UI.

Dependencies: ``pip install fastapi 'uvicorn[standard]' pymysql python-multipart``
(plus the ML deps in the repo-root ``requirements.txt``).
"""
from __future__ import annotations

import csv
import io
import json
import os
from contextlib import asynccontextmanager

from fastapi import Depends, FastAPI, File, HTTPException, UploadFile
from fastapi.middleware.cors import CORSMiddleware
from fastapi.responses import RedirectResponse, Response

from . import auth, dashboard, dashboard_export, database, open_npl, predictions, schemas

# Views/tables that may be read verbatim through the generic viewer/export.
VIEW_WHITELIST = {
    "v_application_overview",
    "v_default_features",
    "v_loan_portfolio",
    "v_fraud_overview",
    "v_overdue_installments",
    "v_npl_export",
    "v_fraud_dashboard",
    "monthly_transaction_summary",
}

_ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
NPL_SUMMARY = os.path.join(_ROOT, "npl_outputs", "npl_summary.json")
NPL_FLAGGED = os.path.join(_ROOT, "npl_outputs", "npl_flagged_loans.csv")


@asynccontextmanager
async def lifespan(app: FastAPI):
    auth.ensure_users_table()
    auth.seed_default_admin()
    yield


app = FastAPI(title="FinSight Analytics API", version="0.1.0", lifespan=lifespan)

app.add_middleware(
    CORSMiddleware,
    allow_origins=["http://localhost:5173", "http://127.0.0.1:5173"],
    allow_credentials=True,
    allow_methods=["*"],
    allow_headers=["*"],
)


# --------------------------------------------------------------------------
# health
# --------------------------------------------------------------------------
@app.get("/", include_in_schema=False)
def root():
    return RedirectResponse(url="/docs")


@app.get("/health")
def health():
    return {"status": "ok"}


# --------------------------------------------------------------------------
# auth
# --------------------------------------------------------------------------
@app.post("/api/auth/login", response_model=schemas.TokenResponse)
def login(body: schemas.LoginRequest):
    row = auth.authenticate(body.username, body.password)
    if row is None:
        raise HTTPException(status_code=401, detail="Invalid username or password")
    return {"access_token": auth.create_token(row["username"], row["role"]), "token_type": "bearer"}


@app.post("/api/auth/register")
def register(body: schemas.LoginRequest, user: dict = Depends(auth.get_current_user)):
    if user.get("role") != "admin":
        raise HTTPException(status_code=403, detail="Only admins may register users")
    existing = database.query(
        "SELECT 1 FROM credit.users WHERE username = %s", (body.username,)
    )
    if existing:
        raise HTTPException(status_code=409, detail="Username already exists")
    database.execute(
        "INSERT INTO credit.users (username, password_hash, role) VALUES (%s, %s, %s)",
        (body.username, auth.hash_password(body.password), "analyst"),
    )
    return {"status": "created", "username": body.username}


@app.get("/api/me")
def me(user: dict = Depends(auth.get_current_user)):
    return {"username": user.get("sub"), "role": user.get("role")}


# --------------------------------------------------------------------------
# dashboard
# --------------------------------------------------------------------------
app.include_router(dashboard.router)
app.include_router(dashboard_export.router)


@app.get("/api/views/{name}")
def get_view(name: str, limit: int = 1000):
    if name not in VIEW_WHITELIST:
        raise HTTPException(status_code=404, detail=f"Unknown view: {name}")
    limit = min(max(int(limit), 1), 10000)
    rows = database.query(f"SELECT * FROM credit.{name} LIMIT {limit}")
    return {"view": name, "count": len(rows), "rows": rows}


# --------------------------------------------------------------------------
# export (CSV)
# --------------------------------------------------------------------------
def _csv_val(v):
    if v is None:
        return ""
    if hasattr(v, "isoformat"):
        return v.isoformat()
    return str(v)


@app.get("/api/export/{name}")
def export_view(name: str):
    if name not in VIEW_WHITELIST:
        raise HTTPException(status_code=404, detail=f"Unknown view: {name}")
    rows = database.query(f"SELECT * FROM credit.{name}")
    buf = io.StringIO()
    if rows:
        columns = list(rows[0].keys())
        writer = csv.DictWriter(buf, fieldnames=columns)
        writer.writeheader()
        for row in rows:
            writer.writerow({k: _csv_val(v) for k, v in row.items()})
    return Response(
        content=buf.getvalue(),
        media_type="text/csv",
        headers={"Content-Disposition": f'attachment; filename="{name}.csv"'},
    )


# --------------------------------------------------------------------------
# predictions (shared inference-only router; also mounted in production)
# --------------------------------------------------------------------------
app.include_router(predictions.router)


# --------------------------------------------------------------------------
# compliance (openNPL, separate PostgreSQL stack)
# --------------------------------------------------------------------------
@app.get("/api/compliance/npl")
def compliance_npl():
    # Live bridge (demo scenario 2): prefer the local openNPL Postgres when configured.
    if open_npl.dsn():
        try:
            return open_npl.live_summary()
        except Exception:
            pass  # fall through to the static report
    try:
        with open(NPL_SUMMARY, encoding="utf-8") as f:
            summary = json.load(f)
        summary["source"] = "static"
        return summary
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="NPL summary not found; run `python etl_scripts/npl_report.py` first",
        ) from None


@app.get("/api/compliance/npl-flagged")
def compliance_flagged(limit: int = 100):
    if open_npl.dsn():
        try:
            return {"source": "live", "rows": open_npl.live_flagged(limit)}
        except Exception:
            pass
    try:
        with open(NPL_FLAGGED, encoding="utf-8", newline="") as f:
            reader = csv.DictReader(f)
            return {"source": "static", "rows": [row for _, row in zip(range(min(limit, 10000)), reader)]}
    except FileNotFoundError:
        raise HTTPException(
            status_code=404,
            detail="NPL flagged loans not found; run `python etl_scripts/npl_report.py` first",
        ) from None


@app.post("/api/compliance/ingest")
async def compliance_ingest(file: UploadFile = File(...)):
    if not open_npl.dsn():
        raise HTTPException(
            status_code=400,
            detail="openNPL live bridge not configured (set OPENNPL_DATABASE_URL)",
        )
    content = (await file.read()).decode("utf-8")
    try:
        result = open_npl.ingest_csv(content)
    except ValueError as exc:
        raise HTTPException(status_code=422, detail=str(exc)) from None
    except RuntimeError as exc:
        raise HTTPException(status_code=503, detail=str(exc)) from None
    return result
