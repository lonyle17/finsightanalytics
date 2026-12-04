"""Aggregate dashboard routes shared by the full and read-only APIs."""
from __future__ import annotations

import os

from fastapi import APIRouter

from . import database

router = APIRouter()

@router.get("/api/dashboard/kpis")
def dashboard_kpis():
    loans = database.query(
        """
        SELECT COUNT(*) AS total_loans,
               COALESCE(SUM(loan_amount), 0) AS total_exposure,
               COALESCE(SUM(CASE WHEN loan_status_id IN (5, 6, 7, 8) THEN 1 ELSE 0 END), 0) AS npl_count,
               COALESCE(AVG(interest_rate), 0) AS avg_interest_rate
        FROM loan_origination
        """
    )[0]
    fraud = database.query(
        "SELECT COUNT(*) AS total_transactions, COALESCE(SUM(is_fraud), 0) AS fraud_count "
        "FROM fraud_case"
    )[0]

    total_loans = int(loans["total_loans"] or 0)
    total_exposure = float(loans["total_exposure"] or 0)
    npl_count = int(loans["npl_count"] or 0)
    total_tx = int(fraud["total_transactions"] or 0)
    fraud_count = int(fraud["fraud_count"] or 0)

    return {
        "total_loans": total_loans,
        "total_exposure": round(total_exposure, 2),
        "npl_count": npl_count,
        "npl_rate": round(npl_count / total_loans, 4) if total_loans else 0,
        "avg_interest_rate": round(float(loans["avg_interest_rate"] or 0), 4),
        "total_transactions": total_tx,
        "fraud_count": fraud_count,
        "fraud_rate": round(fraud_count / total_tx, 4) if total_tx else 0,
        "data_mode": os.getenv("FINSIGHT_DATA_MODE", "database"),
    }


@router.get("/api/dashboard/purpose-breakdown")
def purpose_breakdown():
    rows = database.query(
        """
        SELECT purpose, COUNT(*) AS loans, COALESCE(SUM(loan_amount), 0) AS principal
        FROM loan_origination
        WHERE purpose IS NOT NULL
        GROUP BY purpose
        ORDER BY principal DESC
        """
    )
    return {"rows": rows}


@router.get("/api/dashboard/monthly-transactions")
def monthly_transactions():
    rows = database.query(
        "SELECT month, txn_count, total_amount, fraud_count "
        "FROM monthly_transaction_summary ORDER BY month"
    )
    return {"rows": rows}
