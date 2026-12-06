"""Aggregate dashboard routes shared by the full and read-only APIs.

All queries are read-only. The production service mounts this router as-is, so
every new dashboard view must work against the same ``2026_3dsa_1_finsightanalytics``
MySQL schema without adding views or tables.
"""
from __future__ import annotations

import os
from datetime import date, datetime

from fastapi import APIRouter

from . import database

router = APIRouter()

# Keep the established `/kpis` definition: 31+ days past due is treated as NPL.
NPL_STATUS_IDS = (5, 6, 7, 8)
EARLY_DELINQUENCY_STATUS_ID = 4
AGING_BUCKETS = ("1-30", "31-60", "61-90", "90+")
RECENT_LIMIT = 10


def _num(value, default: float = 0.0) -> float:
    try:
        return float(value) if value is not None else default
    except (TypeError, ValueError):
        return default


def _int(value) -> int:
    return int(_num(value))


def _as_of() -> date:
    """Latest unpaid installment date, falling back to today when there is no data."""
    rows = database.query(
        "SELECT COALESCE(MAX(due_date), CURDATE()) AS as_of "
        "FROM loan_payment "
        "WHERE amount_paid < amount_due AND due_date IS NOT NULL"
    )
    value = rows[0].get("as_of") if rows else None
    if isinstance(value, datetime):
        return value.date()
    if isinstance(value, date):
        return value
    return date.today()


def _aging(as_of: date, account_level: bool) -> list[dict]:
    count_sql = "COUNT(DISTINCT lp.loan_id)" if account_level else "COUNT(*)"
    count_key = "accounts" if account_level else "installments"
    rows = database.query(
        f"""
        SELECT CASE
                 WHEN DATEDIFF(%s, lp.due_date) <= 30 THEN '1-30'
                 WHEN DATEDIFF(%s, lp.due_date) <= 60 THEN '31-60'
                 WHEN DATEDIFF(%s, lp.due_date) <= 90 THEN '61-90'
                 ELSE '90+'
               END AS bucket,
               {count_sql} AS {count_key},
               COALESCE(SUM(lp.amount_due - lp.amount_paid), 0) AS outstanding
        FROM loan_payment lp
        WHERE lp.amount_paid < lp.amount_due
          AND lp.due_date IS NOT NULL
        GROUP BY bucket
        """,
        (as_of, as_of, as_of),
    )
    by_bucket = {row["bucket"]: row for row in rows}
    return [
        {
            "bucket": bucket,
            count_key: _int(by_bucket.get(bucket, {}).get(count_key)),
            "outstanding": round(_num(by_bucket.get(bucket, {}).get("outstanding")), 2),
        }
        for bucket in AGING_BUCKETS
    ]


def _top_overdue(as_of: date) -> list[dict]:
    rows = database.query(
        """
        SELECT lp.loan_id,
               lo.borrower_id,
               COALESCE(ls.name, 'unknown') AS status,
               COALESCE(SUM(lp.amount_due - lp.amount_paid), 0) AS outstanding,
               MAX(DATEDIFF(%s, lp.due_date)) AS days_past_due
        FROM loan_payment lp
        JOIN loan_origination lo ON lo.loan_id = lp.loan_id
        LEFT JOIN ref_loan_status ls ON ls.loan_status_id = lo.loan_status_id
        WHERE lp.amount_paid < lp.amount_due
          AND lp.due_date IS NOT NULL
        GROUP BY lp.loan_id, lo.borrower_id, COALESCE(ls.name, 'unknown')
        ORDER BY days_past_due DESC, outstanding DESC
        LIMIT %s
        """,
        (as_of, RECENT_LIMIT),
    )
    return [
        {
            "loan_id": row["loan_id"],
            "borrower_id": row["borrower_id"],
            "status": row["status"],
            "outstanding": round(_num(row["outstanding"]), 2),
            "days_past_due": _int(row["days_past_due"]),
        }
        for row in rows
    ]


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
        "SELECT COUNT(*) AS total_transactions, "
        "       COALESCE(SUM(CASE WHEN fc.is_fraud = 1 THEN 1 ELSE 0 END), 0) AS fraud_count "
        "FROM card_transaction ct "
        "LEFT JOIN fraud_case fc ON fc.transaction_id = ct.transaction_id"
    )[0]

    total_loans = _int(loans["total_loans"])
    total_exposure = _num(loans["total_exposure"])
    npl_count = _int(loans["npl_count"])
    total_tx = _int(fraud["total_transactions"])
    fraud_count = _int(fraud["fraud_count"])

    return {
        "total_loans": total_loans,
        "total_exposure": round(total_exposure, 2),
        "npl_count": npl_count,
        "npl_rate": round(npl_count / total_loans, 4) if total_loans else 0,
        "avg_interest_rate": round(_num(loans["avg_interest_rate"]), 4),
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
    return {
        "rows": [
            {
                "purpose": row["purpose"],
                "loans": _int(row["loans"]),
                "principal": round(_num(row["principal"]), 2),
            }
            for row in rows
        ]
    }


@router.get("/api/dashboard/monthly-transactions")
def monthly_transactions():
    rows = database.query(
        "SELECT month, txn_count, total_amount, fraud_count "
        "FROM monthly_transaction_summary ORDER BY month"
    )
    return {"rows": rows}


@router.get("/api/dashboard/risk")
def dashboard_risk():
    loans = database.query(
        """
        SELECT COUNT(*) AS total_loans,
               COALESCE(SUM(CASE WHEN loan_status_id IN (5, 6, 7, 8) THEN 1 ELSE 0 END), 0) AS npl_count,
               COALESCE(SUM(CASE WHEN loan_status_id IN (5, 6, 7, 8) THEN loan_amount ELSE 0 END), 0) AS npl_exposure,
               COALESCE(SUM(CASE WHEN loan_status_id = 4 THEN 1 ELSE 0 END), 0) AS early_delinquency_count
        FROM loan_origination
        """
    )[0]
    by_status = database.query(
        """
        SELECT COALESCE(ls.name, 'unknown') AS status,
               COALESCE(ls.is_npl, 0) AS is_npl,
               COUNT(*) AS loans,
               COALESCE(SUM(lo.loan_amount), 0) AS principal
        FROM loan_origination lo
        LEFT JOIN ref_loan_status ls ON ls.loan_status_id = lo.loan_status_id
        GROUP BY COALESCE(ls.name, 'unknown'), COALESCE(ls.is_npl, 0)
        ORDER BY principal DESC
        """
    )
    by_grade = database.query(
        """
        SELECT COALESCE(lo.grade, 'Unknown') AS grade,
               COUNT(*) AS loans,
               COALESCE(SUM(lo.loan_amount), 0) AS principal,
               COALESCE(SUM(CASE WHEN lo.loan_status_id IN (5, 6, 7, 8) THEN 1 ELSE 0 END), 0) AS npl_loans,
               COALESCE(SUM(CASE WHEN lo.loan_status_id IN (5, 6, 7, 8) THEN lo.loan_amount ELSE 0 END), 0) AS npl_principal
        FROM loan_origination lo
        GROUP BY COALESCE(lo.grade, 'Unknown')
        ORDER BY grade
        """
    )

    as_of = _as_of()
    aging = _aging(as_of, account_level=False)
    top_overdue = _top_overdue(as_of)
    total_loans = _int(loans["total_loans"])
    npl_count = _int(loans["npl_count"])

    return {
        "as_of": as_of.isoformat(),
        "kpis": {
            "npl_rate": round(npl_count / total_loans, 4) if total_loans else 0,
            "npl_exposure": round(_num(loans["npl_exposure"]), 2),
            "early_delinquency_count": _int(loans["early_delinquency_count"]),
            "overdue_amount": round(sum(row["outstanding"] for row in aging), 2),
        },
        "by_status": [
            {
                "status": row["status"],
                "is_npl": bool(row["is_npl"]),
                "loans": _int(row["loans"]),
                "principal": round(_num(row["principal"]), 2),
            }
            for row in by_status
        ],
        "by_grade": [
            {
                "grade": row["grade"],
                "loans": _int(row["loans"]),
                "principal": round(_num(row["principal"]), 2),
                "npl_loans": _int(row["npl_loans"]),
                "npl_principal": round(_num(row["npl_principal"]), 2),
            }
            for row in by_grade
        ],
        "aging": aging,
        "top_overdue": top_overdue,
    }


@router.get("/api/dashboard/fraud")
def dashboard_fraud():
    kpis = database.query(
        """
        SELECT COUNT(*) AS total_transactions,
               COALESCE(SUM(CASE WHEN fc.is_fraud = 1 THEN 1 ELSE 0 END), 0) AS fraud_count,
               COALESCE(SUM(CASE WHEN fc.is_fraud = 1 THEN ct.amount ELSE 0 END), 0) AS fraud_amount
        FROM card_transaction ct
        LEFT JOIN fraud_case fc ON fc.transaction_id = ct.transaction_id
        """
    )[0]
    monthly = database.query(
        """
        SELECT CONCAT(YEAR(ct.occurred_at), '-', LPAD(MONTH(ct.occurred_at), 2, '0'), '-01') AS month,
               COUNT(*) AS txn_count,
               COALESCE(SUM(CASE WHEN fc.is_fraud = 1 THEN 1 ELSE 0 END), 0) AS fraud_count,
               COALESCE(SUM(ct.amount), 0) AS total_amount,
               COALESCE(SUM(CASE WHEN fc.is_fraud = 1 THEN ct.amount ELSE 0 END), 0) AS fraud_amount
        FROM card_transaction ct
        LEFT JOIN fraud_case fc ON fc.transaction_id = ct.transaction_id
        GROUP BY month
        ORDER BY month
        """
    )
    by_status = database.query(
        """
        SELECT COALESCE(fc.status, 'unknown') AS status,
               COUNT(*) AS cases,
               COALESCE(SUM(ct.amount), 0) AS amount
        FROM fraud_case fc
        JOIN card_transaction ct ON ct.transaction_id = fc.transaction_id
        GROUP BY COALESCE(fc.status, 'unknown')
        ORDER BY cases DESC
        """
    )
    by_rule = database.query(
        """
        SELECT COALESCE(fc.rule_triggered, 'none') AS rule,
               COUNT(*) AS cases
        FROM fraud_case fc
        WHERE fc.is_fraud = 1
        GROUP BY COALESCE(fc.rule_triggered, 'none')
        ORDER BY cases DESC
        """
    )
    recent = database.query(
        """
        SELECT ct.transaction_id,
               ct.occurred_at,
               ct.amount,
               fc.risk_score,
               fc.is_fraud,
               COALESCE(fc.status, 'unknown') AS status
        FROM fraud_case fc
        JOIN card_transaction ct ON ct.transaction_id = fc.transaction_id
        WHERE fc.risk_score >= 0.5
        ORDER BY ct.occurred_at DESC
        LIMIT %s
        """,
        (RECENT_LIMIT,),
    )

    total_tx = _int(kpis["total_transactions"])
    fraud_count = _int(kpis["fraud_count"])

    return {
        "kpis": {
            "total_transactions": total_tx,
            "fraud_count": fraud_count,
            "fraud_rate": round(fraud_count / total_tx, 4) if total_tx else 0,
            "fraud_amount": round(_num(kpis["fraud_amount"]), 2),
        },
        "monthly": [
            {
                "month": row["month"],
                "txn_count": _int(row["txn_count"]),
                "fraud_count": _int(row["fraud_count"]),
                "fraud_rate": round(_int(row["fraud_count"]) / _int(row["txn_count"]), 4)
                if _int(row["txn_count"])
                else 0,
                "total_amount": round(_num(row["total_amount"]), 2),
                "fraud_amount": round(_num(row["fraud_amount"]), 2),
            }
            for row in monthly
        ],
        "by_status": [
            {
                "status": row["status"],
                "cases": _int(row["cases"]),
                "amount": round(_num(row["amount"]), 2),
            }
            for row in by_status
        ],
        "by_rule": [
            {"rule": row["rule"], "cases": _int(row["cases"])}
            for row in by_rule
        ],
        "recent": [
            {
                "transaction_id": row["transaction_id"],
                "occurred_at": row["occurred_at"].isoformat()
                if hasattr(row["occurred_at"], "isoformat")
                else str(row["occurred_at"]),
                "amount": round(_num(row["amount"]), 2),
                "risk_score": round(_num(row["risk_score"]), 4),
                "is_fraud": bool(row["is_fraud"]),
                "status": row["status"],
            }
            for row in recent
        ],
    }


@router.get("/api/dashboard/collections")
def dashboard_collections():
    as_of = _as_of()
    totals = database.query(
        """
        SELECT COUNT(*) AS overdue_accounts,
               COALESCE(SUM(t.outstanding), 0) AS outstanding_amount,
               COALESCE(AVG(t.max_dpd), 0) AS avg_days_past_due,
               COALESCE(SUM(t.paid), 0) AS collected_amount,
               COALESCE(SUM(t.due), 0) AS due_amount
        FROM (
            SELECT lp.loan_id,
                   SUM(lp.amount_due - lp.amount_paid) AS outstanding,
                   MAX(DATEDIFF(%s, lp.due_date)) AS max_dpd,
                   SUM(lp.amount_paid) AS paid,
                   SUM(lp.amount_due) AS due
            FROM loan_payment lp
            WHERE lp.amount_paid < lp.amount_due
              AND lp.due_date IS NOT NULL
            GROUP BY lp.loan_id
        ) t
        """,
        (as_of,),
    )[0]
    aging = _aging(as_of, account_level=True)
    top_overdue = _top_overdue(as_of)

    due = _num(totals["due_amount"])
    collected = _num(totals["collected_amount"])

    return {
        "as_of": as_of.isoformat(),
        "kpis": {
            "overdue_accounts": _int(totals["overdue_accounts"]),
            "outstanding_amount": round(_num(totals["outstanding_amount"]), 2),
            "avg_days_past_due": round(_num(totals["avg_days_past_due"]), 1),
            "collection_rate": round(collected / due, 4) if due else 0,
        },
        "aging": aging,
        "top_overdue": top_overdue,
    }
