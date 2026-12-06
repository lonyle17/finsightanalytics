"""Inference-only prediction routes.

Shared by the development API (``backend.main``) and the production service
(``backend.public_dashboard``). These endpoints only read the trained artifacts
in ``ml/models``; they never touch MySQL, so they are safe to expose on the
read-only production service.
"""
from __future__ import annotations

import csv
import io

from fastapi import APIRouter, File, Form, HTTPException, UploadFile

from . import schemas

router = APIRouter(prefix="/api/predict", tags=["predictions"])

_BATCH_MODELS = ("fraud", "customer-profile")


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
async def predict_batch(model: str = Form(...), file: UploadFile = File(...)):
    if model not in _BATCH_MODELS:
        raise HTTPException(status_code=400, detail="model must be 'fraud' or 'customer-profile'")

    raw = await file.read()
    try:
        content = raw.decode("utf-8-sig")  # tolerate a UTF-8 BOM from spreadsheet exports
    except UnicodeDecodeError:
        raise HTTPException(status_code=400, detail="CSV must be UTF-8 encoded") from None

    reader = csv.DictReader(io.StringIO(content))
    inference = _inference()
    fn = inference.predict_fraud if model == "fraud" else inference.predict_profile
    try:
        results = [fn(row) for row in reader]
    except (TypeError, ValueError) as exc:
        raise HTTPException(status_code=400, detail=f"Invalid CSV row: {exc}") from None
    return {"model": model, "count": len(results), "predictions": results}
