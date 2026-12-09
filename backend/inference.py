"""Load the trained models once (cached) and expose prediction helpers."""
from __future__ import annotations

import json
import os
import sys
from functools import lru_cache

import joblib

sys.path.insert(0, os.path.dirname(os.path.dirname(os.path.abspath(__file__))))

from ml import customer_features  # noqa: E402
from ml import features  # noqa: E402

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
MODELS_DIR = os.path.join(ROOT, "ml", "models")
DATA_DIR = os.path.join(ROOT, "ml", "data")

FRAUD_MODEL = os.path.join(MODELS_DIR, "fraud_rf_v1.joblib")
FRAUD_META = os.path.join(MODELS_DIR, "fraud_rf_meta_v1.json")
PROFILE_MODEL = os.path.join(MODELS_DIR, "customer_profile_rf_v1.joblib")
PROFILE_META = os.path.join(MODELS_DIR, "customer_profile_meta_v1.json")
CLUSTER_LABELS = os.path.join(DATA_DIR, "cluster_labels.json")


@lru_cache(maxsize=1)
def _fraud_model():
    if not os.path.exists(FRAUD_MODEL):
        raise RuntimeError(
            f"Fraud model not found ({FRAUD_MODEL}). Run `python ml/train_fraud.py train` first."
        )
    return joblib.load(FRAUD_MODEL)


@lru_cache(maxsize=1)
def _profile_model():
    if not os.path.exists(PROFILE_MODEL):
        raise RuntimeError(
            f"Profile model not found ({PROFILE_MODEL}). Run `python ml/train_customer_profiles.py train` first."
        )
    return joblib.load(PROFILE_MODEL)


def load_json(path: str) -> dict:
    try:
        with open(path, encoding="utf-8") as f:
            return json.load(f)
    except Exception:
        return {}


def _cluster_meta(cluster: int) -> dict:
    """Return {'name', 'description'} for a cluster from cluster_labels.json."""
    labels = load_json(CLUSTER_LABELS)
    if not isinstance(labels, dict):
        return {}
    entry = labels.get(str(cluster), labels.get(cluster))
    if isinstance(entry, str):  # legacy flat format {"0": "name"}
        return {"name": entry, "description": ""}
    if isinstance(entry, dict):  # current format {"0": {"name", "description"}}
        return {
            "name": entry.get("name") or f"cluster_{cluster}",
            "description": entry.get("description") or "",
        }
    return {}


def _cluster_name(cluster: int) -> str:
    return _cluster_meta(cluster).get("name") or f"cluster_{cluster}"


def predict_fraud(data: dict, threshold: float | None = None) -> dict:
    return predict_fraud_batch([data], threshold)[0]


def predict_fraud_batch(rows: list[dict], threshold: float | None = None) -> list[dict]:
    if not rows:
        return []
    meta = load_json(FRAUD_META)
    thr = threshold if threshold is not None else float(meta.get("threshold", 0.5))
    vectors = [features.build_vector(row, features.FRAUD_FEATURE_COLS) for row in rows]
    return [
        {
            "fraud_probability": round(float(probability), 4),
            "threshold": round(thr, 4),
            "verdict": "fraud" if probability >= thr else "not_fraud",
        }
        for probability in _fraud_model().predict_proba(vectors)[:, 1]
    ]


def predict_profile(data: dict) -> dict:
    return predict_profile_batch([data])[0]


def predict_profile_batch(rows: list[dict]) -> list[dict]:
    if not rows:
        return []
    vectors = [customer_features.build_vector(row, customer_features.CUSTOMER_FEATURE_COLS) for row in rows]
    model = _profile_model()
    probabilities = model.predict_proba(vectors)
    clusters = model.classes_[probabilities.argmax(axis=1)]
    results = []
    metadata = {int(cluster): _cluster_meta(int(cluster)) for cluster in set(clusters)}
    for cluster, confidence in zip(clusters, probabilities.max(axis=1), strict=True):
        cluster = int(cluster)
        meta = metadata[cluster]
        results.append({
            "cluster_id": cluster,
            "cluster_name": meta.get("name") or f"cluster_{cluster}",
            "cluster_description": meta.get("description", ""),
            "confidence": round(float(confidence), 4),
        })
    return results
