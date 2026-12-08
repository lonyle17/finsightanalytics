"""Tests for the row-level dashboard export API."""
from __future__ import annotations

import unittest
from datetime import date, datetime
from unittest.mock import patch

from fastapi import HTTPException

from backend import dashboard_export


class ExportOptionsTests(unittest.TestCase):
    def test_returns_dates_columns_and_count(self):
        with patch.object(
            dashboard_export.database,
            "query",
            side_effect=[
                [{"d": date(2020, 6, 1)}, {"d": datetime(2022, 8, 10, 12, 0)}],
                [{"n": 5}],
            ],
        ):
            payload = dashboard_export.export_options("loans")

        self.assertEqual(payload["dataset"], "loans")
        self.assertEqual(payload["date_field"], "issue_date")
        self.assertEqual(payload["available_dates"], ["2020-06-01", "2022-08-10"])
        self.assertEqual(payload["min_date"], "2020-06-01")
        self.assertEqual(payload["max_date"], "2022-08-10")
        self.assertEqual(payload["row_count"], 5)
        self.assertEqual(payload["columns"][0]["key"], "loan_id")
        self.assertNotIn("sql", payload["columns"][0])
        self.assertIn("overdue_amount", [column["key"] for column in payload["columns"]])

    def test_empty_dates_returns_no_min_or_max(self):
        with patch.object(
            dashboard_export.database,
            "query",
            side_effect=[[], [{"n": 0}]],
        ):
            payload = dashboard_export.export_options("transactions")

        self.assertEqual(payload["available_dates"], [])
        self.assertIsNone(payload["min_date"])
        self.assertIsNone(payload["max_date"])
        self.assertEqual(payload["row_count"], 0)

    def test_dates_are_capped(self):
        with patch.object(
            dashboard_export.database,
            "query",
            side_effect=[
                [{"d": date(2024, 1, 1)}, {"d": date(2024, 1, 2)}],
                [{"n": 2}],
            ],
        ), patch.object(dashboard_export, "MAX_AVAILABLE_DATES", 1):
            payload = dashboard_export.export_options("loans")

        self.assertEqual(payload["available_dates"], ["2024-01-01"])
        self.assertTrue(payload["dates_truncated"])

    def test_unknown_dataset_is_404(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_options("missing")
        self.assertEqual(context.exception.status_code, 404)


class ExportDataTests(unittest.TestCase):
    def test_filters_dates_and_projects_selected_columns(self):
        rows = [{"loan_id": 500001, "status": "paid_off", "loan_amount": 15000.0}]
        with patch.object(dashboard_export.database, "query", return_value=rows) as query:
            payload = dashboard_export.export_data(
                "loans",
                start="2022-01-01",
                end="2022-12-31",
                columns="loan_id,status,loan_amount",
            )

        sql, params = query.call_args.args
        self.assertIn("lo.issue_date >= %s", sql)
        self.assertIn("lo.issue_date <= %s", sql)
        self.assertEqual(params, (date(2022, 1, 1), date(2022, 12, 31)))
        self.assertEqual([column["key"] for column in payload["columns"]], ["loan_id", "status", "loan_amount"])
        self.assertNotIn("sql", payload["columns"][0])
        self.assertEqual(payload["rows"], rows)
        self.assertEqual(payload["row_count"], 1)
        self.assertFalse(payload["truncated"])

    def test_uses_all_columns_when_not_supplied(self):
        with patch.object(dashboard_export.database, "query", return_value=[]) as query:
            payload = dashboard_export.export_data("transactions")

        sql, params = query.call_args.args
        self.assertIsNone(params)
        self.assertEqual(len(payload["columns"]), len(dashboard_export.TRANSACTION_COLUMNS))
        self.assertIn("fc.risk_score", sql)

    def test_rejects_empty_columns(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_data("loans", columns=" , ")
        self.assertEqual(context.exception.status_code, 400)

    def test_rejects_unknown_columns(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_data("loans", columns="loan_id,not_a_column")
        self.assertEqual(context.exception.status_code, 400)
        self.assertIn("not_a_column", context.exception.detail)

    def test_rejects_invalid_dates(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_data("loans", start="2022-13-01", end="2022-12-31")
        self.assertEqual(context.exception.status_code, 400)

    def test_rejects_reversed_range(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_data("loans", start="2023-01-01", end="2022-01-01")
        self.assertEqual(context.exception.status_code, 400)

    def test_rejects_one_sided_range(self):
        with self.assertRaises(HTTPException) as context:
            dashboard_export.export_data("loans", start="2022-01-01")
        self.assertEqual(context.exception.status_code, 400)

    def test_truncates_rows_at_the_cap(self):
        rows = [
            {"loan_id": 1, "status": "current", "loan_amount": 100.0},
            {"loan_id": 2, "status": "current", "loan_amount": 200.0},
            {"loan_id": 3, "status": "current", "loan_amount": 300.0},
        ]
        with patch.object(dashboard_export.database, "query", return_value=rows), patch.object(
            dashboard_export, "MAX_EXPORT_ROWS", 2
        ):
            payload = dashboard_export.export_data("loans", columns="loan_id,status,loan_amount")

        self.assertTrue(payload["truncated"])
        self.assertEqual(payload["row_count"], 2)
        self.assertEqual([row["loan_id"] for row in payload["rows"]], [1, 2])

    def test_date_filter_rejected_for_dataset_without_dates(self):
        no_date = {
            "label": "No date",
            "date_field": None,
            "date_label": None,
            "date_sql": None,
            "from_sql": "loan_origination lo",
            "base_where": "1 = 1",
            "order_by": "lo.loan_id",
            "count_sql": "SELECT COUNT(*) AS n FROM loan_origination",
            "dates_sql": "SELECT NULL AS d",
            "columns": [{"key": "loan_id", "label": "Loan ID", "sql": "lo.loan_id", "type": "number"}],
        }
        with patch.dict(dashboard_export.DATASETS, {"no_date": no_date}, clear=False):
            with self.assertRaises(HTTPException) as context:
                dashboard_export.export_data("no_date", start="2022-01-01", end="2022-01-02")
        self.assertEqual(context.exception.status_code, 400)

    def test_date_values_are_normalized_to_iso(self):
        rows = [
            {
                "transaction_id": 4,
                "occurred_at": datetime(2023, 4, 10, 21, 45),
                "amount": 2300.0,
                "is_fraud": 1,
                "risk_score": 97.0,
                "status": "confirmed",
                "rule_triggered": "large_amount_pca",
            }
        ]
        with patch.object(dashboard_export.database, "query", return_value=rows):
            payload = dashboard_export.export_data("transactions")
        self.assertEqual(payload["rows"][0]["occurred_at"], "2023-04-10T21:45:00")
        self.assertEqual(payload["rows"][0]["risk_score"], 97.0)


if __name__ == "__main__":
    unittest.main()
