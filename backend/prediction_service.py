"""Prediction-only production service with no database configuration."""

from fastapi import FastAPI

from .predictions import router

app = FastAPI(title="FinSight model inference", docs_url=None, redoc_url=None, openapi_url=None)
app.include_router(router)
