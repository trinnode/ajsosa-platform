export type EventRegistrationExportRow = {
  name: string;
  membershipNumber: string | null;
  graduationYear: number;
  status: string;
  registeredAt: Date | string;
};

function csvCell(value: string | number | null | undefined): string {
  let text = value == null ? "" : String(value);
  // Spreadsheet applications may execute cells beginning with formula markers.
  if (/^[\\s\\u0000-\\u001f]*[=+\\-@]/.test(text)) text = "'" + text;
  return '"' + text.replace(/"/g, '""') + '"';
}

export function buildEventRegistrationCsv(rows: EventRegistrationExportRow[]): string {
  const header = ["Name", "Membership number", "Graduating year", "Registration status", "Registered at"];
  const records = rows.map(row => [
    row.name,
    row.membershipNumber,
    row.graduationYear,
    row.status,
    row.registeredAt instanceof Date ? row.registeredAt.toISOString() : row.registeredAt,
  ]);
  return [header, ...records].map(record => record.map(csvCell).join(",")).join("\r\n") + "\r\n";
}
