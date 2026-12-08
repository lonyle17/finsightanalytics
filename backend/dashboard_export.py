"""Row-level, date-filtered exports for the analysis dashboard.

The export layer is intentionally separate from the aggregate dashboard queries:
the browser needs a stable allowlist of columns and a small JSON row payload so
it can build the CSV client-side with the same labels used on screen.
"""
from __future__ import annotations

from datetime import date, datetime
from decimal import Decimal

from fastapi import APIRouter, HTTPException

from . import database

router = APIRouter()

MAX_EXPORT_ROWS = 50_000
MAX_AVAILABLE_DATES = 5_000

LOANS_COLUMNS = [
    {"key": "loan_id", "label": "Loan ID", "sql": "lo.loan_id", "type": "number"},
    {"key": "borrower_id", "label": "Borrower ID", "sql": "lo.borrower_id", "type": "number"},
    {
        "key": "status",
        "label": "Loan Status",
        "sql": "COALESCE(ls.name, 'unknown')",
        "type": "text",
        "format": "loan_status",
    },
    {
        "key": "is_npl",
        "label": "NPL Flag (1/0)",
        "sql": "COALESCE(ls.is_npl, 0)",
        "type": "boolean",
    },
    {"key": "grade", "label": "Grade", "sql": "lo.grade", "type": "text"},
    {
        "key": "purpose",
        "label": "Loan Purpose",
        "sql": "lo.purpose",
        "type": "text",
        "format": "purpose",
    },
    {"key": "loan_amount", "label": "Loan Amount (USD)", "sql": "lo.loan_amount", "type": "money"},
    {"key": "funded_amount", "label": "Funded Amount (USD)", "sql": "lo.funded_amount", "type": "money"},
    {
        "key": "interest_rate",
        "label": "Interest Rate (%)",
        "sql": "ROUND(lo.interest_rate * 100, 4)",
        "type": "percent",
    },
    {"key": "term_months", "label": "Term (months)", "sql": "lo.term_months", "type": "number"},
    {"key": "issue_date", "label": "Issue Date", "sql": "lo.issue_date", "type": "date"},
    {
        "key": "annual_income",
        "label": "Annual Income (USD)",
        "sql": "lo.annual_income",
        "type": "money",
    },
    {"key": "dti", "label": "DTI (%)", "sql": "lo.dti", "type": "number"},
    {"key": "home_ownership", "label": "Home Ownership", "sql": "lo.home_ownership", "type": "text", "format": "home_ownership"},
    {
        "key": "overdue_amount",
        "label": "Overdue Amount (USD)",
        "sql": "COALESCE(ov.overdue_amount, 0)",
        "type": "money",
    },
    {
        "key": "days_past_due",
        "label": "Days Past Due",
        "sql": "COALESCE(ov.days_past_due, 0)",
        "type": "number",
    },
]

TRANSACTION_COLUMNS = [
    {"key": "transaction_id", "label": "Transaction ID", "sql": "ct.transaction_id", "type": "number"},
    {"key": "occurred_at", "label": "Occurred At", "sql": "ct.occurred_at", "type": "datetime"},
    {"key": "amount", "label": "Amount (USD)", "sql": "ct.amount", "type": "money"},
    {
        "key": "is_fraud",
        "label": "Fraud Flag (1/0)",
        "sql": "COALESCE(fc.is_fraud, 0)",
        "type": "boolean",
    },
    {
        "key": "risk_score",
        "label": "Risk Score (%)",
        "sql": "ROUND(fc.risk_score * 100, 4)",
        "type": "percent",
    },
    {
        "key": "status",
        "label": "Case Status",
        "sql": "COALESCE(fc.status, 'unknown')",
        "type": "text",
        "format": "fraud_status",
    },
    {
        "key": "rule_triggered",
        "label": "Rule Triggered",
        "sql": "COALESCE(fc.rule_triggered, 'none')",
        "type": "text",
        "format": "fraud_rule",
    },
]

OVERDUE_COLUMNS = [
    {"key": "loan_id", "label": "Loan ID", "sql": "lp.loan_id", "type": "number"},
    {"key": "borrower_id", "label": "Borrower ID", "sql": "lo.borrower_id", "type": "number"},
    {
        "key": "status",
        "label": "Loan Status",
        "sql": "COALESCE(ls.name, 'unknown')",
        "type": "text",
        "format": "loan_status",
    },
    {"key": "installment_no", "label": "Installment #", "sql": "lp.installment_no", "type": "number"},
    {"key": "due_date", "label": "Due Date", "sql": "lp.due_date", "type": "date"},
    {"key": "amount_due", "label": "Amount Due (USD)", "sql": "lp.amount_due", "type": "money"},
    {"key": "amount_paid", "label": "Amount Paid (USD)", "sql": "lp.amount_paid", "type": "money"},
    {
        "key": "outstanding",
        "label": "Outstanding (USD)",
        "sql": "ROUND(lp.amount_due - lp.amount_paid, 2)",
        "type": "money",
    },
    {
        "key": "days_past_due",
        "label": "Days Past Due",
        "sql": (
            "DATEDIFF(("
            "SELECT COALESCE(MAX(lp2.due_date), CURDATE()) FROM loan_payment lp2 "
            "WHERE lp2.amount_paid < lp2.amount_due AND lp2.due_date IS NOT NULL"
            "), lp.due_date)"
        ),
        "type": "number",
    },
]

LOANS_FROM = """
loan_origination lo
LEFT JOIN ref_loan_status ls ON ls.loan_status_id = lo.loan_status_id
LEFT JOIN (
    SELECT lp.loan_id,
           SUM(lp.amount_due - lp.amount_paid) AS overdue_amount,
           MAX(DATEDIFF((
               SELECT COALESCE(MAX(lp2.due_date), CURDATE())
               FROM loan_payment lp2
               WHERE lp2.amount_paid < lp2.amount_due AND lp2.due_date IS NOT NULL
           ), lp.due_date)) AS days_past_due
    FROM loan_payment lp
    WHERE lp.amount_paid < lp.amount_due AND lp.due_date IS NOT NULL
    GROUP BY lp.loan_id
) ov ON ov.loan_id = lo.loan_id
"""

OVERDUE_FROM = """
loan_payment lp
JOIN loan_origination lo ON lo.loan_id = lp.loan_id
LEFT JOIN ref_loan_status ls ON ls.loan_status_id = lo.loan_status_id
"""

OVERDUE_WHERE = "lp.amount_paid < lp.amount_due AND lp.due_date IS NOT NULL"

DATASETS = {
    "loans": {
        "label": "Loan portfolio",
        "date_field": "issue_date",
        "date_label": "Issue date",
        "date_sql": "lo.issue_date",
        "from_sql": LOANS_FROM,
        "base_where": "1 = 1",
        "order_by": "lo.issue_date DESC, lo.loan_id DESC",
        "count_sql": "SELECT COUNT(*) AS n FROM loan_origination",
        "dates_sql": (
            "SELECT DISTINCT lo.issue_date AS d FROM loan_origination lo "
            "WHERE lo.issue_date IS NOT NULL ORDER BY d"
        ),
        "columns": LOANS_COLUMNS,
    },
    "transactions": {
        "label": "Card transactions",
        "date_field": "occurred_at",
        "date_label": "Transaction date",
        "date_sql": "DATE(ct.occurred_at)",
        "from_sql": "card_transaction ct LEFT JOIN fraud_case fc ON fc.transaction_id = ct.transaction_id",
        "base_where": "1 = 1",
        "order_by": "ct.occurred_at DESC, ct.transaction_id DESC",
        "count_sql": "SELECT COUNT(*) AS n FROM card_transaction",
        "dates_sql": (
            "SELECT DISTINCT DATE(ct.occurred_at) AS d FROM card_transaction ct "
            "WHERE ct.occurred_at IS NOT NULL ORDER BY d"
        ),
        "columns": TRANSACTION_COLUMNS,
    },
    "overdue_installments": {
        "label": "Overdue installments",
        "date_field": "due_date",
        "date_label": "Due date",
        "date_sql": "lp.due_date",
        "from_sql": OVERDUE_FROM,
        "base_where": OVERDUE_WHERE,
        "order_by": "lp.due_date DESC, lp.loan_id DESC, lp.installment_no DESC",
        "count_sql": f"SELECT COUNT(*) AS n FROM loan_payment lp WHERE {OVERDUE_WHERE}",
        "dates_sql": (
            "SELECT DISTINCT lp.due_date AS d FROM loan_payment lp "
            f"WHERE {OVERDUE_WHERE} ORDER BY d"
        ),
        "columns": OVERDUE_COLUMNS,
    },
}


def _get_dataset(dataset: str) -> dict:
    config = DATASETS.get(dataset)
    if config is None:
        raise HTTPException(status_code=404, detail=f"Unknown export dataset: {dataset}")
    return config


def _column_lookup(config: dict) -> dict:
    return {column["key"]: column for column in config["columns"]}


def _public_column(column: dict) -> dict:
    return {
        key: column[key]
        for key in ("key", "label", "type", "format")
        if key in column
    }


def _selected_columns(config: dict, raw_columns: str | None) -> list[dict]:
    lookup = _column_lookup(config)
    if raw_columns is None:
        return list(config["columns"])

    keys = [key.strip() for key in raw_columns.split(",") if key.strip()]
    if not keys:
        raise HTTPException(status_code=400, detail="Select at least one column.")
    unknown = [key for key in keys if key not in lookup]
    if unknown:
        raise HTTPException(
            status_code=400,
            detail=f"Unknown column(s): {', '.join(unknown)}",
        )
    # Preserve the canonical registry order and remove duplicates.
    selected = set(keys)
    return [column for column in config["columns"] if column["key"] in selected]


def _date_range(config: dict, start: str | None, end: str | None) -> tuple[date, date] | None:
    start = start.strip() if start else None
    end = end.strip() if end else None
    if bool(start) != bool(end):
        raise HTTPException(status_code=400, detail="Provide both start and end dates.")
    if not start:
        return None
    if not config.get("date_sql"):
        raise HTTPException(status_code=400, detail="This dataset does not have a date field.")
    try:
        start_date = date.fromisoformat(start)
        end_date = date.fromisoformat(end)
    except ValueError:
        raise HTTPException(
            status_code=400,
            detail="Dates must use YYYY-MM-DD format.",
        ) from None
    if start_date > end_date:
        raise HTTPException(status_code=400, detail="Start date must be on or before end date.")
    return start_date, end_date


def _json_value(value, column: dict):
    if value is None:
        return None
    if isinstance(value, datetime):
        return value.isoformat()
    if isinstance(value, date):
        return value.isoformat()
    if isinstance(value, Decimal):
        return float(value)
    if column.get("type") in {"number", "money", "percent", "boolean"}:
        return value
    return str(value)


def _date_string(value) -> str:
    if isinstance(value, datetime):
        return value.date().isoformat()
    if isinstance(value, date):
        return value.isoformat()
    return str(value)


@router.get("/api/dashboard/export/options")
def export_options(dataset: str):
    config = _get_dataset(dataset)
    date_rows = database.query(f"{config['dates_sql']} LIMIT {MAX_AVAILABLE_DATES + 1}")
    available = [_date_string(row["d"]) for row in date_rows]
    dates_truncated = len(available) > MAX_AVAILABLE_DATES
    available = available[:MAX_AVAILABLE_DATES]

    count_rows = database.query(config["count_sql"])
    row_count = int(count_rows[0]["n"]) if count_rows else 0

    return {
        "dataset": dataset,
        "label": config["label"],
        "date_field": config.get("date_field"),
        "date_label": config.get("date_label"),
        "available_dates": available,
        "dates_truncated": dates_truncated,
        "min_date": available[0] if available else None,
        "max_date": available[-1] if available else None,
        "row_count": row_count,
        "max_rows": MAX_EXPORT_ROWS,
        "columns": [_public_column(column) for column in config["columns"]],
    }


@router.get("/api/dashboard/export/data")
def export_data(
    dataset: str,
    start: str | None = None,
    end: str | None = None,
    columns: str | None = None,
):
    config = _get_dataset(dataset)
    selected = _selected_columns(config, columns)
    date_range = _date_range(config, start, end)

    select_sql = ", ".join(f"{column['sql']} AS `{column['key']}`" for column in selected)
    sql = f"SELECT {select_sql} FROM {config['from_sql']} WHERE {config['base_where']}"
    params = []
    if date_range is not None:
        sql += f" AND {config['date_sql']} >= %s AND {config['date_sql']} <= %s"
        params.extend(date_range)
    sql += f" ORDER BY {config['order_by']} LIMIT {MAX_EXPORT_ROWS + 1}"

    rows = database.query(sql, tuple(params) if params else None)
    truncated = len(rows) > MAX_EXPORT_ROWS
    rows = rows[:MAX_EXPORT_ROWS]

    return {
        "dataset": dataset,
        "columns": [_public_column(column) for column in selected],
        "rows": [
            {
                column["key"]: _json_value(row[column["key"]], column)
                for column in selected
            }
            for row in rows
        ],
        "row_count": len(rows),
        "truncated": truncated,
    }
