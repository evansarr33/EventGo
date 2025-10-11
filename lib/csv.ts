export function recordsToCsv<T extends Record<string, unknown>>(rows: T[]): string {
  const headers = Object.keys(rows[0] ?? {});
  const lines = [headers.join(",")];
  for (const row of rows) {
    const values = headers.map((header) => {
      const value = row[header];
      if (value == null) return "";
      const stringValue = Array.isArray(value) ? value.join("|") : String(value);
      if (stringValue.includes(",") || stringValue.includes("\"")) {
        return `"${stringValue.replace(/"/g, '""')}"`;
      }
      return stringValue;
    });
    lines.push(values.join(","));
  }
  return lines.join("\n");
}
