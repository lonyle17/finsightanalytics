"""Read-only dashboard endpoint tests with a mocked database."""
from __future__ import annotations

import unittest
from datetime import date, datetime
from unittest.mock import patch

from backend import dashboard


def _query_sequence(*results):
    """Patch database.query to return the given results in call order."""

    class _Sequence:
        def __init__(self):
            self.index = 0

        def __call__(self, _sql, _params=None):
            if self.index >= len(results):
                raise AssertionError("unexpected extra database.query call")
            value = results[self.index]
            self.index += 1
            return value

    return _Sequence()


class RiskDashboardTests(unittest.TestCase):
    def test_populated_payload(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"total_loans": 5, "npl_count": 2, "npl_exposure": 35000.0, "early_delinquency_count": 0}],
                [
                    {"status": "default", "is_npl": 1, "loans": 1, "principal": 30000.0},
                    {"status": "current", "is_npl": 0, "loans": 1, "principal": 20000.0},
                ],
                [
                    {"grade": "B", "loans": 1, "principal": 15000.0, "npl_loans": 0, "npl_principal": 0.0},
                ],
                [{"as_of": date(2022, 9, 10)}],
                [{"bucket": "1-30", "installments": 1, "outstanding": 1000.0}],
                [{"loan_id": 500002, "borrower_id": 100002, "status": "default", "outstanding": 476.4, "days_past_due": 238}],
            ),
        ):
            payload = dashboard.dashboard_risk()

        self.assertEqual(payload["as_of"], "2022-09-10")
        self.assertEqual(payload["kpis"]["npl_rate"], 0.4)
        self.assertEqual(payload["kpis"]["npl_exposure"], 35000.0)
        self.assertEqual(payload["kpis"]["overdue_amount"], 1000.0)
        self.assertEqual(len(payload["by_status"]), 2)
        self.assertEqual(payload["aging"][0]["bucket"], "1-30")
        self.assertEqual(payload["aging"][1]["installments"], 0)
        self.assertEqual(payload["top_overdue"][0]["days_past_due"], 238)

    def test_empty_payload_uses_zeroes(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"total_loans": 0, "npl_count": 0, "npl_exposure": 0, "early_delinquency_count": 0}],
                [],
                [],
                [{"as_of": date(2026, 12, 6)}],
                [],
                [],
            ),
        ):
            payload = dashboard.dashboard_risk()

        self.assertEqual(payload["kpis"]["npl_rate"], 0)
        self.assertEqual(payload["kpis"]["overdue_amount"], 0)
        self.assertEqual([row["bucket"] for row in payload["aging"]], list(dashboard.AGING_BUCKETS))
        self.assertTrue(all(row["installments"] == 0 for row in payload["aging"]))
        self.assertEqual(payload["top_overdue"], [])

    def test_aging_sql_placeholders_match_parameters(self):
        with patch.object(dashboard.database, "query", return_value=[]) as query:
            rows = dashboard._aging(date(2022, 9, 10), account_level=False)

        sql, params = query.call_args.args
        self.assertEqual(sql.count("%s"), len(params))
        self.assertEqual(len(rows), len(dashboard.AGING_BUCKETS))


class FraudDashboardTests(unittest.TestCase):
    def test_populated_payload(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"total_transactions": 5, "fraud_count": 1, "fraud_amount": 2300.0}],
                [
                    {
                        "month": "2023-04-01",
                        "txn_count": 1,
                        "fraud_count": 1,
                        "total_amount": 2300.0,
                        "fraud_amount": 2300.0,
                    }
                ],
                [{"status": "confirmed", "cases": 1, "amount": 2300.0}],
                [{"rule": "large_amount_pca", "cases": 1}],
                [
                    {
                        "transaction_id": 4,
                        "occurred_at": datetime(2023, 4, 10, 21, 45),
                        "amount": 2300.0,
                        "risk_score": 0.97,
                        "is_fraud": 1,
                        "status": "confirmed",
                    }
                ],
            ),
        ):
            payload = dashboard.dashboard_fraud()

        self.assertEqual(payload["kpis"]["fraud_rate"], 0.2)
        self.assertEqual(payload["kpis"]["fraud_amount"], 2300.0)
        self.assertEqual(payload["monthly"][0]["fraud_rate"], 1.0)
        self.assertEqual(payload["recent"][0]["occurred_at"], "2023-04-10T21:45:00")
        self.assertTrue(payload["recent"][0]["is_fraud"])

    def test_empty_payload_avoids_division_by_zero(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"total_transactions": 0, "fraud_count": 0, "fraud_amount": 0}],
                [],
                [],
                [],
                [],
            ),
        ):
            payload = dashboard.dashboard_fraud()

        self.assertEqual(payload["kpis"]["fraud_rate"], 0)
        self.assertEqual(payload["monthly"], [])
        self.assertEqual(payload["recent"], [])


class CollectionsDashboardTests(unittest.TestCase):
    def test_populated_payload(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"as_of": date(2022, 9, 10)}],
                [
                    {
                        "overdue_accounts": 3,
                        "outstanding_amount": 5000.0,
                        "avg_days_past_due": 120.5,
                        "collected_amount": 1000.0,
                        "due_amount": 6000.0,
                    }
                ],
                [{"bucket": "90+", "accounts": 2, "outstanding": 4000.0}],
                [],
            ),
        ):
            payload = dashboard.dashboard_collections()

        self.assertEqual(payload["as_of"], "2022-09-10")
        self.assertEqual(payload["kpis"]["overdue_accounts"], 3)
        self.assertAlmostEqual(payload["kpis"]["collection_rate"], 0.1667)
        self.assertEqual(payload["aging"][3]["bucket"], "90+")
        self.assertEqual(payload["aging"][3]["accounts"], 2)

    def test_empty_payload_uses_zeroes(self):
        with patch.object(
            dashboard.database,
            "query",
            side_effect=_query_sequence(
                [{"as_of": date(2026, 12, 6)}],
                [{"overdue_accounts": 0, "outstanding_amount": 0, "avg_days_past_due": 0, "collected_amount": 0, "due_amount": 0}],
                [],
                [],
            ),
        ):
            payload = dashboard.dashboard_collections()

        self.assertEqual(payload["kpis"]["collection_rate"], 0)
        self.assertEqual(payload["kpis"]["outstanding_amount"], 0)


if __name__ == "__main__":
    unittest.main()
