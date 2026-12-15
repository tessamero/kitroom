function quote(value: unknown): string {
  if (value === null || value === undefined) return '';
  const text = String(value);
  return /[",\n\r]/.test(text) ? `"${text.replace(/"/g, '""')}"` : text;
}

export function toCsv(rows: Record<string, unknown>[], columns?: string[]): string {
  const header = columns ?? (rows.length ? Object.keys(rows[0]) : []);
  const lines = [header.map(quote).join(',')];
  for (const row of rows) {
    lines.push(header.map((column) => quote(row[column])).join(','));
  }
  return lines.join('\n') + '\n';
}

export function parseCsv(text: string): Record<string, string>[] {
  const records: string[][] = [];
  let field = '';
  let record: string[] = [];
  let quoted = false;
  for (let i = 0; i < text.length; i += 1) {
    const ch = text[i];
    if (quoted) {
      if (ch === '"' && text[i + 1] === '"') {
        field += '"';
        i += 1;
      } else if (ch === '"') {
        quoted = false;
      } else {
        field += ch;
      }
    } else if (ch === '"') {
      quoted = true;
    } else if (ch === ',') {
      record.push(field);
      field = '';
    } else if (ch === '\n' || ch === '\r') {
      if (ch === '\r' && text[i + 1] === '\n') i += 1;
      record.push(field);
      field = '';
      if (record.some((value) => value !== '')) records.push(record);
      record = [];
    } else {
      field += ch;
    }
  }
  record.push(field);
  if (record.some((value) => value !== '')) records.push(record);
  if (!records.length) return [];
  const [header, ...rest] = records;
  return rest.map((values) => {
    const row: Record<string, string> = {};
    header.forEach((name, index) => {
      row[name.trim()] = values[index] ?? '';
    });
    return row;
  });
}
