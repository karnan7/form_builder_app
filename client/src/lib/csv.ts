/**
 * Quote a single cell. Commas, quotes and newlines all force quoting, and an
 * embedded quote is doubled — the rule every spreadsheet agrees on.
 */
function escapeCell(value: string) {
  return /[",\n\r]/.test(value) ? `"${value.replaceAll('"', '""')}"` : value;
}

/** Rows of already-stringified cells into one CSV document. */
export function toCsv(rows: string[][]) {
  // CRLF: Excel treats a bare LF as one giant row.
  return rows.map((row) => row.map(escapeCell).join(",")).join("\r\n");
}
