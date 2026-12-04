-- 04. Run after all three scripts, or after 01 and 03 if you skipped the demo seed.
-- This script only reads data and metadata.
SELECT DATABASE() AS selected_database, VERSION() AS server_version;

-- Expected: 27 BASE TABLE rows and 7 VIEW rows.
SELECT TABLE_TYPE, COUNT(*) AS object_count
FROM information_schema.TABLES
WHERE TABLE_SCHEMA = DATABASE()
  AND ((TABLE_TYPE = 'BASE TABLE' AND TABLE_NAME IN ('ref_contract_type', 'ref_income_type', 'ref_education_type', 'ref_family_status', 'ref_housing_type', 'ref_occupation_type', 'ref_organization_type', 'ref_credit_status', 'ref_loan_status', 'ref_portfolio', 'ref_channel', 'ref_payment_type', 'borrower', 'loan_application', 'previous_application', 'bureau_record', 'bureau_balance', 'credit_card_balance', 'installment_payment', 'pos_cash_balance', 'card_transaction', 'fraud_case', 'loan_origination', 'loan_payment', 'loan_rejection', 'dim_date', 'monthly_transaction_summary'))
    OR (TABLE_TYPE = 'VIEW' AND TABLE_NAME IN ('v_application_overview', 'v_default_features', 'v_loan_portfolio', 'v_fraud_overview', 'v_overdue_installments', 'v_npl_export', 'v_fraud_dashboard')))
GROUP BY TABLE_TYPE;

-- Expected: all 7 view rows report SECURITY_TYPE = INVOKER.
SELECT TABLE_NAME, SECURITY_TYPE
FROM information_schema.VIEWS
WHERE TABLE_SCHEMA = DATABASE()
  AND TABLE_NAME IN ('v_application_overview', 'v_default_features', 'v_loan_portfolio', 'v_fraud_overview', 'v_overdue_installments', 'v_npl_export', 'v_fraud_dashboard')
ORDER BY TABLE_NAME;

-- Compare row counts on a fresh install before application or ETL writes.
-- Columns show the expected count without and with the optional demo seed.
SELECT 'ref_contract_type' AS table_name, COUNT(*) AS actual_rows, 14 AS base_rows, 14 AS demo_rows FROM ref_contract_type
UNION ALL
SELECT 'ref_income_type' AS table_name, COUNT(*) AS actual_rows, 9 AS base_rows, 9 AS demo_rows FROM ref_income_type
UNION ALL
SELECT 'ref_education_type' AS table_name, COUNT(*) AS actual_rows, 6 AS base_rows, 6 AS demo_rows FROM ref_education_type
UNION ALL
SELECT 'ref_family_status' AS table_name, COUNT(*) AS actual_rows, 6 AS base_rows, 6 AS demo_rows FROM ref_family_status
UNION ALL
SELECT 'ref_housing_type' AS table_name, COUNT(*) AS actual_rows, 7 AS base_rows, 7 AS demo_rows FROM ref_housing_type
UNION ALL
SELECT 'ref_occupation_type' AS table_name, COUNT(*) AS actual_rows, 19 AS base_rows, 19 AS demo_rows FROM ref_occupation_type
UNION ALL
SELECT 'ref_organization_type' AS table_name, COUNT(*) AS actual_rows, 15 AS base_rows, 15 AS demo_rows FROM ref_organization_type
UNION ALL
SELECT 'ref_credit_status' AS table_name, COUNT(*) AS actual_rows, 5 AS base_rows, 5 AS demo_rows FROM ref_credit_status
UNION ALL
SELECT 'ref_loan_status' AS table_name, COUNT(*) AS actual_rows, 10 AS base_rows, 10 AS demo_rows FROM ref_loan_status
UNION ALL
SELECT 'ref_portfolio' AS table_name, COUNT(*) AS actual_rows, 6 AS base_rows, 6 AS demo_rows FROM ref_portfolio
UNION ALL
SELECT 'ref_channel' AS table_name, COUNT(*) AS actual_rows, 9 AS base_rows, 9 AS demo_rows FROM ref_channel
UNION ALL
SELECT 'ref_payment_type' AS table_name, COUNT(*) AS actual_rows, 4 AS base_rows, 4 AS demo_rows FROM ref_payment_type
UNION ALL
SELECT 'borrower' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM borrower
UNION ALL
SELECT 'loan_application' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM loan_application
UNION ALL
SELECT 'previous_application' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM previous_application
UNION ALL
SELECT 'bureau_record' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM bureau_record
UNION ALL
SELECT 'bureau_balance' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 13 AS demo_rows FROM bureau_balance
UNION ALL
SELECT 'credit_card_balance' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 4 AS demo_rows FROM credit_card_balance
UNION ALL
SELECT 'installment_payment' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 7 AS demo_rows FROM installment_payment
UNION ALL
SELECT 'pos_cash_balance' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM pos_cash_balance
UNION ALL
SELECT 'card_transaction' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM card_transaction
UNION ALL
SELECT 'fraud_case' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM fraud_case
UNION ALL
SELECT 'loan_origination' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM loan_origination
UNION ALL
SELECT 'loan_payment' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 8 AS demo_rows FROM loan_payment
UNION ALL
SELECT 'loan_rejection' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 3 AS demo_rows FROM loan_rejection
UNION ALL
SELECT 'dim_date' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 1826 AS demo_rows FROM dim_date
UNION ALL
SELECT 'monthly_transaction_summary' AS table_name, COUNT(*) AS actual_rows, 0 AS base_rows, 5 AS demo_rows FROM monthly_transaction_summary;

-- With the seed: 1826 calendar rows from 2019-01-01 through 2023-12-31.
SELECT COUNT(*) AS date_rows, MIN(full_date) AS first_date, MAX(full_date) AS last_date FROM dim_date;

-- With the seed: 5 monthly view rows and 1 fraudulent transaction.
SELECT COUNT(*) AS fraud_months, COALESCE(SUM(fraud_count), 0) AS fraud_transactions
FROM v_fraud_dashboard;

-- With the seed: zero summary rows should differ from the fraud view.
SELECT COUNT(*) AS summary_mismatches
FROM v_fraud_dashboard dashboard
LEFT JOIN monthly_transaction_summary summary ON summary.month = dashboard.month
WHERE summary.month IS NULL
   OR summary.txn_count <> dashboard.txn_count
   OR summary.total_amount <> dashboard.total_amount
   OR summary.fraud_count <> dashboard.fraud_count;
