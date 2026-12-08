"""Live openNPL bridge — query the PostgreSQL `npl` schema directly.

When ``OPENNPL_DATABASE_URL`` is set and reachable, the compliance endpoints return
LIVE data from the ``npl`` schema instead of the committed static report. This only
works when the backend and the openNPL PostgreSQL run on the same machine (demo
scenario 2); in production the static report is used.

The SQL mirrors ``etl_scripts/npl_report.py`` so live and static numbers match.
"""
from __future__ import annotations

import csv
import io
import json
import os
from datetime import datetime
from urllib.parse import urlparse

try:
    import psycopg2
    import psycopg2.extras
    _HAS_PSYCOPG2 = True
except ImportError:  # pragma: no cover - bridge is optional
    _HAS_PSYCOPG2 = False

KPI_SQL = """
SELECT count(*) AS total_loans,
       count(*) FILTER (WHERE loan_status = 'non_performing') AS npl_count,
       coalesce(sum(principal_balance), 0) AS total_exposure,
       coalesce(sum(principal_balance) FILTER (WHERE loan_status = 'non_performing'), 0) AS npl_exposure
FROM npl.loan;
"""

SEVERITY_SQL = """
SELECT coalesce(severity, 'performing') AS severity,
       count(*) AS count,
       coalesce(sum(principal_balance), 0) AS exposure
FROM npl.loan
GROUP BY 1
ORDER BY 1;
"""

FLAGGED_SQL = """
SELECT l.loan_identifier,
       c.name_of_counterparty,
       l.loan_status,
       l.severity,
       l.nonperforming_reason,
       l.days_in_pastdue,
       l.principal_balance,
       l.current_interest_rate,
       l.date_of_origination,
       l.original_maturity_date,
       l.date_of_default,
       l.product_type,
       l.loan_currency,
       e.enforcement_description
FROM npl.loan l
JOIN npl.counterparty c ON c.counterparty_identifier = l.counterparty_identifier
LEFT JOIN npl.enforcement e ON e.counterparty_identifier = l.counterparty_identifier
WHERE l.loan_status = 'non_performing'
ORDER BY l.principal_balance DESC;
"""


def dsn() -> str | None:
    return os.environ.get("OPENNPL_DATABASE_URL") or None


def _connect():
    if not _HAS_PSYCOPG2:
        return None
    url = dsn()
    if not url:
        return None
    u = urlparse(url)
    return psycopg2.connect(
        host=u.hostname or "localhost",
        port=u.port or 5432,
        user=u.username or "postgres",
        password=u.password or "",
        dbname=(u.path or "").lstrip("/") or "postgres",
    )


def is_available() -> bool:
    conn = _connect()
    if conn is None:
        return False
    try:
        conn.close()
    except Exception:
        pass
    return True


def live_summary() -> dict:
    conn = _connect()
    if conn is None:
        raise RuntimeError("openNPL bridge not configured (set OPENNPL_DATABASE_URL)")
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(KPI_SQL)
            kpi = cur.fetchone()
            cur.execute(SEVERITY_SQL)
            severity = [
                {"severity": r["severity"], "count": int(r["count"]), "exposure": float(r["exposure"])}
                for r in cur.fetchall()
            ]
    finally:
        conn.close()

    total = int(kpi["total_loans"])
    npl_count = int(kpi["npl_count"])
    return {
        "report": "NPL compliance report",
        "source": "live",
        "total_loans": total,
        "npl_count": npl_count,
        "npl_ratio_pct": round(100.0 * npl_count / total, 2) if total else 0.0,
        "total_exposure": float(kpi["total_exposure"]),
        "npl_exposure": float(kpi["npl_exposure"]),
        "by_severity": severity,
        "flagged_loans_file": "npl_flagged_loans.csv",
    }


def live_flagged(limit: int = 100) -> list[dict]:
    conn = _connect()
    if conn is None:
        raise RuntimeError("openNPL bridge not configured (set OPENNPL_DATABASE_URL)")
    try:
        with conn.cursor(cursor_factory=psycopg2.extras.RealDictCursor) as cur:
            cur.execute(FLAGGED_SQL)
            rows = cur.fetchmany(min(limit, 10000))
    finally:
        conn.close()
    return rows


# ---------------------------------------------------------------------------
# CSV ingest (demo scenario 2) — validate + insert + regenerate the reports
# ---------------------------------------------------------------------------
OUT_DIR = os.path.join(os.path.dirname(os.path.dirname(os.path.abspath(__file__))), "npl_outputs")
NPL_SUMMARY_FILE = os.path.join(OUT_DIR, "npl_summary.json")
NPL_FLAGGED_FILE = os.path.join(OUT_DIR, "npl_flagged_loans.csv")

VALID_LOAN_STATUS = {"performing", "non_performing"}
VALID_SEVERITY = {"watch", "substandard", "doubtful", "loss"}
REQUIRED_COLUMNS = ("loan_identifier", "counterparty_identifier")

INSERT_COUNTERPARTY_SQL = """
INSERT INTO npl.counterparty (counterparty_identifier, name_of_counterparty, legal_type_of_counterparty)
VALUES (%s, %s, %s) ON CONFLICT (counterparty_identifier) DO NOTHING;
"""

INSERT_LOAN_SQL = """
INSERT INTO npl.loan
    (loan_identifier, counterparty_identifier, date_of_origination, loan_currency,
     principal_balance, origination_amount, current_interest_rate, original_maturity_date,
     days_in_pastdue, date_of_default, loan_status, nonperforming_reason, severity,
     product_type, asset_class, total_pastdue_amount, forbearance_measure)
VALUES (%(loan_identifier)s, %(counterparty_identifier)s, %(date_of_origination)s, %(loan_currency)s,
        %(principal_balance)s, %(origination_amount)s, %(current_interest_rate)s, %(original_maturity_date)s,
        %(days_in_pastdue)s, %(date_of_default)s, %(loan_status)s, %(nonperforming_reason)s, %(severity)s,
        %(product_type)s, %(asset_class)s, %(total_pastdue_amount)s, %(forbearance_measure)s);
"""


def _parse_date(value, name: str, row_num: int):
    if value is None or str(value).strip() == "":
        return None
    try:
        return datetime.strptime(str(value).strip()[:10], "%Y-%m-%d").date()
    except ValueError:
        raise ValueError(f"row {row_num}: {name} must be a YYYY-MM-DD date (got {value!r})") from None


def _parse_float(value, name: str, row_num: int, minimum=None, maximum=None):
    if value is None or str(value).strip() == "":
        return None
    try:
        v = float(value)
    except (TypeError, ValueError):
        raise ValueError(f"row {row_num}: {name} must be a number (got {value!r})") from None
    if minimum is not None and v < minimum:
        raise ValueError(f"row {row_num}: {name} must be >= {minimum} (got {v})")
    if maximum is not None and v > maximum:
        raise ValueError(f"row {row_num}: {name} must be <= {maximum} (got {v})")
    return v


def _parse_int(value, name: str, row_num: int, minimum=0):
    if value is None or str(value).strip() == "":
        return 0
    try:
        v = int(float(value))
    except (TypeError, ValueError):
        raise ValueError(f"row {row_num}: {name} must be an integer (got {value!r})") from None
    if v < minimum:
        raise ValueError(f"row {row_num}: {name} must be >= {minimum} (got {v})")
    return v


def _parse_bool(value, name: str, row_num: int):
    if value is None or str(value).strip() == "":
        return False
    s = str(value).strip().lower()
    if s in ("1", "true", "t", "yes", "y"):
        return True
    if s in ("0", "false", "f", "no", "n"):
        return False
    raise ValueError(f"row {row_num}: {name} must be a boolean (got {value!r})")


def _derive_status_severity(dpd: int) -> tuple[str, str | None]:
    """Derive (loan_status, severity) from days past due using the EBA >90 DPD rule."""
    if dpd <= 90:
        return "performing", None
    if dpd <= 180:
        return "non_performing", "substandard"
    if dpd <= 360:
        return "non_performing", "doubtful"
    return "non_performing", "loss"


def validate_row(row: dict, row_num: int) -> dict:
    """Validate + normalize one CSV row. Raises ValueError with a row-scoped message."""
    loan_id = (row.get("loan_identifier") or "").strip()
    cp_id = (row.get("counterparty_identifier") or "").strip()
    if not loan_id:
        raise ValueError(f"row {row_num}: loan_identifier is required")
    if not cp_id:
        raise ValueError(f"row {row_num}: counterparty_identifier is required")

    dpd = _parse_int(row.get("days_in_pastdue"), "days_in_pastdue", row_num, minimum=0)
    principal = _parse_float(row.get("principal_balance"), "principal_balance", row_num, minimum=0)
    origination = _parse_float(row.get("origination_amount"), "origination_amount", row_num, minimum=0)
    total_pastdue = _parse_float(row.get("total_pastdue_amount"), "total_pastdue_amount", row_num, minimum=0)
    rate = _parse_float(row.get("current_interest_rate"), "current_interest_rate", row_num, minimum=0, maximum=1)

    loan_status = (row.get("loan_status") or "").strip() or None
    if loan_status and loan_status not in VALID_LOAN_STATUS:
        raise ValueError(
            f"row {row_num}: loan_status must be one of {sorted(VALID_LOAN_STATUS)} (got {loan_status!r})"
        )
    severity = (row.get("severity") or "").strip() or None
    if severity and severity not in VALID_SEVERITY:
        raise ValueError(
            f"row {row_num}: severity must be one of {sorted(VALID_SEVERITY)} (got {severity!r})"
        )

    if loan_status is None:
        loan_status, derived_severity = _derive_status_severity(dpd)
        if severity is None:
            severity = derived_severity

    return {
        "loan_identifier": loan_id,
        "counterparty_identifier": cp_id,
        "date_of_origination": _parse_date(row.get("date_of_origination"), "date_of_origination", row_num),
        "loan_currency": (row.get("loan_currency") or "USD").strip() or "USD",
        "principal_balance": principal if principal is not None else 0.0,
        "origination_amount": origination,
        "current_interest_rate": rate,
        "original_maturity_date": _parse_date(row.get("original_maturity_date"), "original_maturity_date", row_num),
        "days_in_pastdue": dpd,
        "date_of_default": _parse_date(row.get("date_of_default"), "date_of_default", row_num),
        "loan_status": loan_status,
        "nonperforming_reason": (row.get("nonperforming_reason") or "").strip() or None,
        "severity": severity,
        "product_type": (row.get("product_type") or "").strip() or None,
        "asset_class": (row.get("asset_class") or "").strip() or None,
        "total_pastdue_amount": total_pastdue,
        "forbearance_measure": _parse_bool(row.get("forbearance_measure"), "forbearance_measure", row_num),
    }


def regenerate_static_report() -> dict:
    """Rewrite npl_outputs/npl_summary.json (+ flagged CSV) from the live schema."""
    summary = live_summary()
    summary.pop("source", None)
    summary["report"] = "NPL compliance report"

    os.makedirs(OUT_DIR, exist_ok=True)
    with open(NPL_SUMMARY_FILE, "w", encoding="utf-8") as f:
        json.dump(summary, f, indent=2)

    flagged = live_flagged(10000)
    if flagged:
        columns = list(flagged[0].keys())
        with open(NPL_FLAGGED_FILE, "w", newline="", encoding="utf-8") as f:
            writer = csv.writer(f)
            writer.writerow(columns)
            for row in flagged:
                writer.writerow(["" if row[c] is None else row[c] for c in columns])
    return summary


def ingest_csv(content: str) -> dict:
    """Validate a CSV of loans, insert it atomically, and refresh both reports."""
    conn = _connect()
    if conn is None:
        raise RuntimeError("openNPL bridge not configured (set OPENNPL_DATABASE_URL)")

    reader = csv.DictReader(io.StringIO(content))
    if not reader.fieldnames:
        raise ValueError("CSV has no header row")
    missing = [c for c in REQUIRED_COLUMNS if c not in reader.fieldnames]
    if missing:
        raise ValueError(f"CSV is missing required column(s): {missing}")

    parsed: list[dict] = []
    seen: set[str] = set()
    for idx, row in enumerate(reader, start=2):  # header is row 1
        rec = validate_row(row, idx)
        if rec["loan_identifier"] in seen:
            raise ValueError(f"row {idx}: duplicate loan_identifier {rec['loan_identifier']!r}")
        seen.add(rec["loan_identifier"])
        parsed.append(rec)
    if not parsed:
        raise ValueError("CSV contains no data rows")

    try:
        with conn.cursor() as cur:
            for rec in parsed:
                cur.execute("SELECT 1 FROM npl.loan WHERE loan_identifier = %s", (rec["loan_identifier"],))
                if cur.fetchone():
                    raise ValueError(f"loan_identifier {rec['loan_identifier']!r} already exists in the schema")
            for rec in parsed:
                cur.execute(
                    INSERT_COUNTERPARTY_SQL,
                    (rec["counterparty_identifier"], "Borrower " + rec["counterparty_identifier"], "Private Individual"),
                )
                cur.execute(INSERT_LOAN_SQL, rec)
        conn.commit()
    except Exception:
        conn.rollback()
        raise
    finally:
        conn.close()

    report = regenerate_static_report()
    return {"inserted": len(parsed), "report": report}
