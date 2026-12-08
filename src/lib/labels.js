export const PURPOSE_LABELS = {
  debt_consolidation: "Debt Consolidation",
  credit_card: "Credit Card Loan",
  home_improvement: "Home Improvement",
  major_purchase: "Major Purchase",
  small_business: "Small Business",
  renewable_energy: "Renewable Energy",
  medical: "Medical",
  moving: "Moving",
  car: "Car",
  vacation: "Vacation",
  house: "House",
  other: "Other",
};

export const LOAN_STATUS_LABELS = {
  current: "Current",
  performing: "Performing",
  in_grace_period: "In Grace Period",
  late_16_30: "Late 16–30 Days",
  late_31_120: "Late 31–120 Days",
  delinquent: "Delinquent",
  default: "Default",
  charged_off: "Charged Off",
  paid_off: "Paid Off",
  canceled: "Canceled",
  unknown: "Unknown",
};

export const FRAUD_STATUS_LABELS = {
  confirmed: "Confirmed",
  dismissed: "Dismissed",
  pending: "Pending Review",
  unknown: "Unknown",
};

export const FRAUD_RULE_LABELS = {
  large_amount_pca: "Large Amount (PCA)",
  none: "No rule triggered",
};

export const SEVERITY_LABELS = {
  loss: "Loss",
  performing: "Performing",
  substandard: "Substandard",
  watch: "Watch",
};

export const HOME_OWNERSHIP_LABELS = {
  MORTGAGE: "Mortgage",
  RENT: "Rent",
  OWN: "Own",
  OTHER: "Other",
};

export const VERDICT_LABELS = {
  fraud: "Fraud",
  not_fraud: "Not fraud",
};

export const NPL_COLUMN_LABELS = {
  loan_id: "Loan ID",
  borrower_id: "Borrower ID",
  gross_exposure: "Gross Exposure",
  exposure: "Exposure",
  dpd: "Days Past Due",
  days_past_due: "Days Past Due",
  severity: "Severity",
  status: "Status",
  provision: "Provision",
  required_provision: "Required Provision",
  outstanding: "Outstanding",
  amount: "Amount",
  count: "Count",
};

export function humanizeKey(value) {
  if (value === null || value === undefined || value === "") return "Unknown";
  return String(value)
    .replace(/[_-]+/g, " ")
    .replace(/\b\w/g, (character) => character.toUpperCase());
}

function labelFor(map, value, fallback = humanizeKey) {
  if (value === null || value === undefined || value === "") return fallback("unknown");
  return map[value] || fallback(value);
}

export function formatPurpose(value) {
  return labelFor(PURPOSE_LABELS, value);
}

export function formatLoanStatus(value) {
  return labelFor(LOAN_STATUS_LABELS, value);
}

export function formatFraudStatus(value) {
  return labelFor(FRAUD_STATUS_LABELS, value);
}

export function formatFraudRule(value) {
  return labelFor(FRAUD_RULE_LABELS, value);
}

export function formatSeverity(value) {
  return labelFor(SEVERITY_LABELS, value);
}

export function formatHomeOwnership(value) {
  return labelFor(HOME_OWNERSHIP_LABELS, value);
}

export function formatVerdict(value) {
  return labelFor(VERDICT_LABELS, value);
}

export function formatColumnLabel(value) {
  return NPL_COLUMN_LABELS[value] || humanizeKey(value);
}
