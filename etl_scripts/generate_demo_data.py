#!/usr/bin/env python3
"""Generate and load synthetic demo data for the MySQL/PostgreSQL credit stacks.

The generator appends new rows (it does not delete existing MySQL/PostgreSQL
credit data), then:
  * refreshes MySQL monthly_transaction_summary and PostgreSQL
    mv_monthly_transaction_summary;
  * rebuilds the PostgreSQL npl schema from credit.loan_origination;
  * regenerates npl_outputs/npl_summary.json and npl_flagged_loans.csv.

Requirements:
  * DATABASE_URL in backend/.env points at the MySQL credit schema.
  * OPENNPL_DATABASE_URL in backend/.env points at a PostgreSQL database that
    already contains the credit schema (sql_schema/credit_risk_schema.sql).

Usage:
  python etl_scripts/generate_demo_data.py --count 150
"""
from __future__ import annotations

import argparse
import os
import random
import sys
from datetime import date, datetime, timedelta

ROOT = os.path.dirname(os.path.dirname(os.path.abspath(__file__)))
sys.path.insert(0, ROOT)

import psycopg2  # noqa: E402

from backend import database as mysql_database  # noqa: E402


BORROWER_COLUMNS = [
    "borrower_id",
    "gender",
    "birth_date",
    "family_status_id",
    "cnt_children",
    "cnt_fam_members",
    "income_type_id",
    "education_type_id",
    "occupation_type_id",
    "organization_type_id",
    "housing_type_id",
    "own_car",
    "own_realty",
    "own_car_age",
    "days_employed",
    "amt_income_total",
    "region_population_relative",
    "region_rating_client",
    "ext_source_1",
    "ext_source_2",
    "ext_source_3",
    "cnt_obs_30_social_circle",
    "cnt_def_30_social_circle",
    "flag_work_phone",
    "flag_phone",
    "flag_email",
]

LOAN_COLUMNS = [
    "loan_id",
    "borrower_id",
    "loan_status_id",
    "loan_amount",
    "funded_amount",
    "term_months",
    "interest_rate",
    "installment",
    "grade",
    "sub_grade",
    "purpose",
    "home_ownership",
    "annual_income",
    "verification_status",
    "issue_date",
    "dti",
    "delinq_2yrs",
    "open_acc",
    "total_acc",
    "revol_balance",
    "revol_util",
    "earliest_cr_line",
]

PAYMENT_COLUMNS = [
    "loan_id",
    "installment_no",
    "due_date",
    "payment_date",
    "amount_due",
    "amount_paid",
]

TRANSACTION_COLUMNS = ["occurred_at", "amount"] + [f"v{i}" for i in range(1, 29)]
FRAUD_COLUMNS = ["transaction_id", "is_fraud", "risk_score", "rule_triggered", "status"]

PURPOSES = [
    "debt_consolidation",
    "credit_card",
    "home_improvement",
    "major_purchase",
    "small_business",
    "medical",
    "moving",
    "car",
    "vacation",
    "house",
    "renewable_energy",
    "other",
]
HOME_OWNERSHIP = ["MORTGAGE", "RENT", "OWN"]
VERIFICATION = ["Verified", "Source Verified", "Not Verified"]
FRAUD_RULES = ["large_amount_pca", "velocity", "geo_mismatch"]


def _weighted_status(rng: random.Random) -> int:
    return rng.choices(
        [1, 2, 3, 4, 5, 6, 7, 8, 9, 10],
        weights=[16, 13, 5, 8, 10, 8, 7, 5, 23, 5],
        k=1,
    )[0]


def _grade(rng: random.Random) -> str:
    return rng.choices(["A", "B", "C", "D", "E"], weights=[24, 30, 23, 15, 8], k=1)[0]


def _rate_for_grade(rng: random.Random, grade: str) -> float:
    ranges = {
        "A": (0.055, 0.11),
        "B": (0.095, 0.16),
        "C": (0.14, 0.20),
        "D": (0.18, 0.25),
        "E": (0.22, 0.29),
    }
    low, high = ranges[grade]
    return round(rng.uniform(low, high), 6)


def _installment(amount: float, annual_rate: float, term: int) -> float:
    monthly = annual_rate / 12
    if monthly <= 0:
        return round(amount / term, 2)
    return round(amount * monthly / (1 - (1 + monthly) ** -term), 2)


def _insert_sql(table: str, columns: list[str], placeholder: str = "%s") -> str:
    return (
        f"INSERT INTO credit.{table} ({', '.join(columns)}) "
        f"VALUES ({', '.join([placeholder] * len(columns))})"
    )


def _make_borrowers(start: int, count: int, rng: random.Random) -> list[tuple]:
    rows = []
    for offset in range(count):
        income = round(rng.uniform(24_000, 220_000), 2)
        own_car = rng.random() < 0.42
        rows.append(
            (
                start + offset,
                rng.choice(["M", "F"]),
                date(1960, 1, 1) + timedelta(days=rng.randrange(0, 16_000)),
                rng.randint(1, 6),
                rng.randint(0, 4),
                round(rng.uniform(1, 6), 1),
                rng.randint(1, 8),
                rng.randint(1, 6),
                rng.randint(1, 18),
                rng.randint(1, 15),
                rng.randint(1, 6),
                own_car,
                rng.random() < 0.58,
                round(rng.uniform(0, 15), 1) if own_car else None,
                rng.randint(-11_000, -60),
                income,
                round(rng.uniform(0.004, 0.05), 4),
                rng.randint(1, 3),
                round(rng.uniform(0.1, 0.95), 6),
                round(rng.uniform(0.1, 0.95), 6),
                round(rng.uniform(0.1, 0.95), 6),
                rng.randint(0, 15),
                rng.randint(0, 3),
                rng.random() < 0.55,
                rng.random() < 0.8,
                rng.random() < 0.35,
            )
        )
    return rows


def _make_loans(
    borrowers: list[tuple],
    start: int,
    rng: random.Random,
) -> list[tuple]:
    rows = []
    for offset, borrower in enumerate(borrowers):
        grade = _grade(rng)
        status_id = _weighted_status(rng)
        amount = round(rng.uniform(5_000, 95_000), 2)
        rate = _rate_for_grade(rng, grade)
        term = rng.choice([36, 60])
        issue = date(2020, 1, 1) + timedelta(days=rng.randrange(0, 2_180))
        rows.append(
            (
                start + offset,
                borrower[0],
                status_id,
                amount,
                round(amount * rng.uniform(0.95, 1.0), 2),
                term,
                rate,
                _installment(amount, rate, term),
                grade,
                f"{grade}{rng.randint(1, 5)}",
                rng.choice(PURPOSES),
                rng.choice(HOME_OWNERSHIP),
                borrower[15],
                rng.choice(VERIFICATION),
                issue,
                round(rng.uniform(8, 46), 2),
                rng.randint(0, 4),
                rng.randint(2, 20),
                rng.randint(3, 30),
                round(rng.uniform(0, 45_000), 2),
                round(rng.uniform(0, 95), 2),
                issue - timedelta(days=rng.randrange(1_800, 7_300)),
            )
        )
    return rows


def _make_payments(loans: list[tuple], rng: random.Random) -> list[tuple]:
    rows = []
    for loan in loans:
        loan_id = loan[0]
        status_id = loan[2]
        installment = loan[7]
        issue = loan[14]
        problematic = status_id in (4, 5, 6, 7, 8)
        for number in range(1, 5):
            due = issue + timedelta(days=30 * number)
            if problematic:
                if number == 1:
                    paid = installment
                    paid_on = due
                elif number == 2:
                    paid = round(installment * rng.choice([0.0, 0.5]), 2)
                    paid_on = None
                else:
                    paid = 0.0
                    paid_on = None
            else:
                paid = installment
                paid_on = due + timedelta(days=rng.randint(0, 2))
            rows.append((loan_id, number, due, paid_on, installment, paid))
    return rows


def _make_transactions(count: int, rng: random.Random) -> list[tuple]:
    months = []
    year, month = 2024, 1
    for _ in range(36):
        months.append(date(year, month, 1))
        month += 1
        if month > 12:
            year += 1
            month = 1

    rows = []
    for index in range(count):
        month_start = months[index % len(months)]
        occurred = datetime(
            month_start.year,
            month_start.month,
            rng.randint(1, 27),
            rng.randint(0, 23),
            rng.randint(0, 59),
            rng.randint(0, 59),
        )
        amount = round(rng.uniform(5, 4_000), 2)
        is_fraud = rng.random() < 0.12
        if is_fraud:
            amount = round(amount * rng.uniform(2.5, 6), 2)
        values = [round(rng.gauss(0, 2), 6) for _ in range(28)]
        if is_fraud:
            values[13] = round(values[13] - rng.uniform(4, 10), 6)
            values[9] = round(values[9] + rng.uniform(2, 8), 6)
        risk = round(rng.uniform(0.68, 0.99) if is_fraud else rng.uniform(0.01, 0.35), 3)
        if is_fraud:
            status = rng.choice(["confirmed", "confirmed", "reviewing"])
            rule = rng.choice(FRAUD_RULES)
        else:
            status = rng.choices(["dismissed", "open", "reviewing"], weights=[8, 1, 1], k=1)[0]
            rule = None
        rows.append(
            {
                "occurred_at": occurred,
                "amount": amount,
                "values": values,
                "is_fraud": is_fraud,
                "risk_score": risk,
                "status": status,
                "rule_triggered": rule,
            }
        )
    return rows


def _insert_mysql(conn, borrowers, loans, payments, transactions):
    with conn.cursor() as cur:
        cur.executemany(_insert_sql("borrower", BORROWER_COLUMNS), borrowers)
        cur.executemany(_insert_sql("loan_origination", LOAN_COLUMNS), loans)
        cur.executemany(_insert_sql("loan_payment", PAYMENT_COLUMNS), payments)

        tx_sql = _insert_sql("card_transaction", TRANSACTION_COLUMNS)
        case_sql = _insert_sql("fraud_case", FRAUD_COLUMNS)
        for tx in transactions:
            cur.execute(
                tx_sql,
                [tx["occurred_at"], tx["amount"], *tx["values"]],
            )
            transaction_id = cur.lastrowid
            cur.execute(
                case_sql,
                [
                    transaction_id,
                    bool(tx["is_fraud"]),
                    tx["risk_score"],
                    tx["rule_triggered"],
                    tx["status"],
                ],
            )

        cur.execute("DELETE FROM credit.monthly_transaction_summary")
        cur.execute(
            """
            INSERT INTO credit.monthly_transaction_summary
                (month, txn_count, total_amount, fraud_count)
            SELECT DATE_FORMAT(ct.occurred_at, '%Y-%m-01') AS month,
                   COUNT(*) AS txn_count,
                   COALESCE(SUM(ct.amount), 0) AS total_amount,
                   COALESCE(SUM(CASE WHEN fc.is_fraud THEN 1 ELSE 0 END), 0) AS fraud_count
            FROM credit.card_transaction ct
            LEFT JOIN credit.fraud_case fc ON fc.transaction_id = ct.transaction_id
            GROUP BY month
            """
        )
    conn.commit()


def _insert_postgres(conn, borrowers, loans, payments, transactions):
    with conn.cursor() as cur:
        cur.executemany(_insert_sql("borrower", BORROWER_COLUMNS), borrowers)
        cur.executemany(_insert_sql("loan_origination", LOAN_COLUMNS), loans)
        cur.executemany(_insert_sql("loan_payment", PAYMENT_COLUMNS), payments)

        tx_sql = (
            _insert_sql("card_transaction", TRANSACTION_COLUMNS)
            + " RETURNING transaction_id"
        )
        case_sql = _insert_sql("fraud_case", FRAUD_COLUMNS)
        for tx in transactions:
            cur.execute(tx_sql, [tx["occurred_at"], tx["amount"], *tx["values"]])
            transaction_id = cur.fetchone()[0]
            cur.execute(
                case_sql,
                [
                    transaction_id,
                    bool(tx["is_fraud"]),
                    tx["risk_score"],
                    tx["rule_triggered"],
                    tx["status"],
                ],
            )
        cur.execute("REFRESH MATERIALIZED VIEW credit.mv_monthly_transaction_summary")
    conn.commit()


def _max_ids(mysql_cur, pg_cur) -> tuple[int, int]:
    mysql_cur.execute("SELECT COALESCE(MAX(borrower_id), 0) AS max_id FROM credit.borrower")
    mysql_borrower = mysql_cur.fetchone()["max_id"]
    mysql_cur.execute("SELECT COALESCE(MAX(loan_id), 0) AS max_id FROM credit.loan_origination")
    mysql_loan = mysql_cur.fetchone()["max_id"]
    pg_cur.execute("SELECT COALESCE(MAX(borrower_id), 0) FROM credit.borrower")
    pg_borrower = pg_cur.fetchone()[0]
    pg_cur.execute("SELECT COALESCE(MAX(loan_id), 0) FROM credit.loan_origination")
    pg_loan = pg_cur.fetchone()[0]
    return max(mysql_borrower, pg_borrower) + 1, max(mysql_loan, pg_loan) + 1


def _counts_mysql(cur) -> dict:
    cur.execute(
        """
        SELECT (SELECT COUNT(*) FROM credit.borrower) AS borrowers,
               (SELECT COUNT(*) FROM credit.loan_origination) AS loans,
               (SELECT COUNT(*) FROM credit.loan_payment) AS payments,
               (SELECT COUNT(*) FROM credit.card_transaction) AS transactions,
               (SELECT COUNT(*) FROM credit.fraud_case) AS fraud_cases,
               (SELECT COUNT(*) FROM credit.monthly_transaction_summary) AS months
        """
    )
    row = cur.fetchone()
    return {key: row[key] for key in row}


def _counts_postgres(cur) -> dict:
    cur.execute(
        """
        SELECT (SELECT COUNT(*) FROM credit.borrower),
               (SELECT COUNT(*) FROM credit.loan_origination),
               (SELECT COUNT(*) FROM credit.loan_payment),
               (SELECT COUNT(*) FROM credit.card_transaction),
               (SELECT COUNT(*) FROM credit.fraud_case)
        """
    )
    keys = ("borrowers", "loans", "payments", "transactions", "fraud_cases")
    return dict(zip(keys, cur.fetchone()))


def main():
    parser = argparse.ArgumentParser(description="Generate demo data for MySQL credit and PostgreSQL npl.")
    parser.add_argument("--count", type=int, default=150, help="Number of loans/borrowers/transactions (default: 150)")
    parser.add_argument("--seed", type=int, default=20261210, help="Deterministic random seed")
    args = parser.parse_args()

    if args.count < 100:
        raise SystemExit("Use --count 100 or more so every dashboard has at least 100 rows.")

    mysql_database._load_dotenv()
    mysql_url = os.environ.get("DATABASE_URL")
    pg_url = os.environ.get("OPENNPL_DATABASE_URL")
    if not mysql_url:
        raise SystemExit("DATABASE_URL is not configured in backend/.env.")
    if not pg_url:
        raise SystemExit(
            "OPENNPL_DATABASE_URL is not configured in backend/.env. "
            "Set it to the PostgreSQL database containing the credit schema."
        )

    rng = random.Random(args.seed)
    mysql_conn = mysql_database.get_conn()
    try:
        pg_conn = psycopg2.connect(pg_url)
    except psycopg2.OperationalError as exc:
        mysql_conn.close()
        raise SystemExit(f"Could not connect to PostgreSQL: {exc}") from exc

    try:
        with mysql_conn.cursor() as mysql_cur, pg_conn.cursor() as pg_cur:
            borrower_start, loan_start = _max_ids(mysql_cur, pg_cur)

        borrowers = _make_borrowers(borrower_start, args.count, rng)
        loans = _make_loans(borrowers, loan_start, rng)
        payments = _make_payments(loans, rng)
        transactions = _make_transactions(args.count, rng)

        _insert_mysql(mysql_conn, borrowers, loans, payments, transactions)
        _insert_postgres(pg_conn, borrowers, loans, payments, transactions)

        # Rebuild the openNPL mirror from the PostgreSQL credit source.
        try:
            from etl_scripts import npl_export, npl_report
        except ImportError:
            import npl_export  # type: ignore
            import npl_report  # type: ignore

        npl_export.check_source_schema(pg_conn)
        npl_export.create_schema(pg_conn)
        with pg_conn.cursor() as cur:
            cur.execute(npl_export.COUNTERPARTY_SQL)
            print(f"[npl counterparty] {cur.rowcount} rows")
            cur.execute(npl_export.LOAN_SQL)
            print(f"[npl loan] {cur.rowcount} rows")
            cur.execute(npl_export.ENFORCEMENT_SQL)
            print(f"[npl enforcement] {cur.rowcount} rows")
        pg_conn.commit()

        with mysql_conn.cursor() as cur:
            print("MySQL credit:", _counts_mysql(cur))
        with pg_conn.cursor() as cur:
            print("PostgreSQL credit:", _counts_postgres(cur))
            cur.execute("SELECT COUNT(*) FROM npl.loan")
            print("PostgreSQL npl.loan:", cur.fetchone()[0])
    finally:
        mysql_conn.close()
        pg_conn.close()

    # Regenerate the static compliance report against the same PostgreSQL DB.
    old_argv = sys.argv
    sys.argv = ["npl_report.py", "--db", pg_url]
    try:
        npl_report.main()
    finally:
        sys.argv = old_argv


if __name__ == "__main__":
    main()
