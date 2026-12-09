"""Inference-only prediction routes.

Shared by the development API (``backend.main``) and the production service
(``backend.public_dashboard``). These endpoints only read the trained artifacts
in ``ml/models``; they never touch MySQL, so they are safe to expose on the
read-only production service.
"""
from __future__ import annotations

import csv
import io
from itertools import islice

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from . import schemas

router = APIRouter(prefix="/api/predict", tags=["predictions"])

_BATCH_MODELS = ("fraud", "customer-profile")
_MAX_CSV_BYTES = 2 * 1024 * 1024
_MAX_CSV_ROWS = 5000


def _inference():
    """Import the model layer lazily so missing ML deps cannot break the dashboard."""
    from . import inference

    return inference


@router.post("/fraud", response_model=schemas.FraudPrediction)
def predict_fraud(body: schemas.FraudInput):
    return _inference().predict_fraud(body.model_dump())


@router.post("/customer-profile", response_model=schemas.ProfilePrediction)
def predict_profile(body: schemas.CustomerProfileInput):
    return _inference().predict_profile(body.model_dump())


@router.post("/batch")
def predict_batch(model: str = Form(...), file: UploadFile = File(...)):
    if model not in _BATCH_MODELS:
        raise HTTPException(status_code=400, detail="model must be 'fraud' or 'customer-profile'")

    raw = file.file.read(_MAX_CSV_BYTES + 1)
    if len(raw) > _MAX_CSV_BYTES:
        raise HTTPException(status_code=413, detail="CSV must be 2 MiB or smaller")
    try:
        content = raw.decode("utf-8-sig")  # tolerate a UTF-8 BOM from spreadsheet exports
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8 encoded") from None

    reader = csv.DictReader(io.StringIO(content))
    rows = list(islice(reader, _MAX_CSV_ROWS + 1))
    if len(rows) > _MAX_CSV_ROWS:
        raise HTTPException(status_code=413, detail="CSV must contain at most 5000 rows")
    inference = _inference()
    fn = inference.predict_fraud_batch if model == "fraud" else inference.predict_profile_batch
    try:
        results = fn(rows)
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid CSV row: {exc}") from None
    return {"model": model, "count": len(results), "predictions": results}
