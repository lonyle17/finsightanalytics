import {
  formatFraudRule,
  formatFraudStatus,
  formatHomeOwnership,
  formatLoanStatus,
  formatPurpose,
} from "./labels.js";

const LABEL_FORMATTERS = {
  purpose: formatPurpose,
  loan_status: formatLoanStatus,
  fraud_status: formatFraudStatus,
  fraud_rule: formatFraudRule,
  home_ownership: formatHomeOwnership,
};

function textValue(value, column) {
  const formatter = LABEL_FORMATTERS[column.format] || LABEL_FORMATTERS[column.key];
  const text = formatter ? formatter(value) : String(value ?? "");
  // Spreadsheet applications can execute cells that begin with these characters.
  return /^[=+\-@\t\r]/.test(text) ? `'${text}` : text;
}

export function formatCsvValue(value, column) {
  if (value === null || value === undefined || value === "") return "";

  switch (column.type) {
    case "date":
      return String(value).slice(0, 10);
    case "datetime":
      return String(value).replace("T", " ").slice(0, 19);
    case "percent":
      return Number(value).toFixed(2);
    case "number":
    case "money":
      return String(Number(value));
    case "boolean":
      return Number(value) ? "1" : "0";
    default:
      return textValue(value, column);
  }
}

function escapeCsvCell(value) {
  const text = String(value ?? "");
  if (/[",\r\n]/.test(text)) {
    return `"${text.replace(/"/g, '""')}"`;
  }
  return text;
}

export function buildCsv(columns, rows) {
  const header = columns.map((column) => escapeCsvCell(column.label)).join(",");
  const body = rows.map((row) =>
    columns.map((column) => escapeCsvCell(formatCsvValue(row[column.key], column))).join(","),
  );
  return `\uFEFF${[header, ...body].join("\r\n")}\r\n`;
}

export function slugify(value) {
  return String(value || "dashboard")
    .toLowerCase()
    .replace(/[^a-z0-9]+/g, "-")
    .replace(/^-+|-+$/g, "");
}

export function csvFilename(viewLabel, start, end) {
  const range = start && end ? `${start}_${end}` : "all-dates";
  return `finsight-${slugify(viewLabel)}-${range}.csv`;
}

export function downloadBlob(filename, content, type = "text/csv;charset=utf-8") {
  const blob = new Blob([content], { type });
  const url = URL.createObjectURL(blob);
  const link = document.createElement("a");
  link.href = url;
  link.download = filename;
  document.body.appendChild(link);
  link.click();
  document.body.removeChild(link);
  URL.revokeObjectURL(url);
}

export function exportErrorMessage(error) {
  const message = error?.message || "The export could not be generated.";
  if (/<html|<!doctype/i.test(message)) {
    return "The export service is unavailable. Try again in a moment.";
  }
  const jsonStart = message.indexOf("{");
  if (jsonStart >= 0) {
    try {
      const body = JSON.parse(message.slice(jsonStart));
      if (typeof body.detail === "string") return body.detail;
    } catch {
      // Fall through to the cleaned message.
    }
  }
  const cleaned = message.replace(/^\d{3} [^:]+:\s*/, "");
  return cleaned.length > 240 ? `${cleaned.slice(0, 240)}…` : cleaned;
}
