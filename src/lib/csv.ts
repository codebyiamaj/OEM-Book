import type { OemContact } from './validation';

export interface ParsedSheet {
  headers: string[];
  rows: string[][];
  delimiter: ',' | '\t' | ';';
}

export interface ColumnMapping {
  name: number;
  phone: number;
  company: number;
  product: number; // -1 means unmapped
  notes: number; // -1 means unmapped
}

function detectDelimiter(text: string): ',' | '\t' | ';' {
  const firstLine = text.split(/\r?\n/).find((line) => line.trim().length > 0) ?? '';
  const tabCount = (firstLine.match(/\t/g) ?? []).length;
  const semiCount = (firstLine.match(/;/g) ?? []).length;
  const commaCount = (firstLine.match(/,/g) ?? []).length;

  if (tabCount > commaCount && tabCount >= semiCount) return '\t';
  if (semiCount > commaCount && semiCount > tabCount) return ';';
  return ',';
}

/**
 * RFC-4180 aware delimiter parser supporting quoted fields, escaped quotes,
 * and embedded newlines.
 */
export function parseDelimitedText(rawText: string): ParsedSheet {
  const text = rawText.replace(/^\uFEFF/, '');
  const delimiter = detectDelimiter(text);
  const allRows: string[][] = [];
  let row: string[] = [];
  let field = '';
  let inQuotes = false;

  for (let i = 0; i < text.length; i++) {
    const ch = text[i];
    const next = text[i + 1];

    if (inQuotes) {
      if (ch === '"' && next === '"') {
        field += '"';
        i++;
      } else if (ch === '"') {
        inQuotes = false;
      } else {
        field += ch;
      }
      continue;
    }

    if (ch === '"') {
      inQuotes = true;
    } else if (ch === delimiter) {
      row.push(field.trim());
      field = '';
    } else if (ch === '\r' && next === '\n') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) allRows.push(row);
      row = [];
      field = '';
      i++;
    } else if (ch === '\n' || ch === '\r') {
      row.push(field.trim());
      if (row.some((c) => c.length > 0)) allRows.push(row);
      row = [];
      field = '';
    } else {
      field += ch;
    }
  }

  row.push(field.trim());
  if (row.some((c) => c.length > 0)) {
    allRows.push(row);
  }

  if (allRows.length === 0) {
    return { headers: [], rows: [], delimiter };
  }

  const maxCols = Math.max(...allRows.map((r) => r.length));
  const normalizeRow = (r: string[]) =>
    Array.from({ length: maxCols }, (_, idx) => r[idx] ?? '');

  const firstRow = normalizeRow(allRows[0]);
  const looksLikeHeader = firstRow.some((cell) => {
    const lower = cell.toLowerCase();
    return (
      lower.includes('name') ||
      lower.includes('phone') ||
      lower.includes('number') ||
      lower.includes('mobile') ||
      lower.includes('tel') ||
      lower.includes('company') ||
      lower.includes('org') ||
      lower.includes('oem') ||
      lower.includes('product') ||
      lower.includes('selling') ||
      lower.includes('item') ||
      lower.includes('note')
    );
  });

  if (looksLikeHeader) {
    return {
      headers: firstRow.map((h, i) => h || `Column ${i + 1}`),
      rows: allRows.slice(1).map(normalizeRow),
      delimiter,
    };
  }

  return {
    headers: firstRow.map((_, i) => `Column ${i + 1}`),
    rows: allRows.map(normalizeRow),
    delimiter,
  };
}

export function guessColumnMapping(headers: string[]): ColumnMapping {
  const used = new Set<number>();

  const findMatch = (patterns: RegExp[]): number => {
    for (const pattern of patterns) {
      const idx = headers.findIndex(
        (h, i) => !used.has(i) && pattern.test(h.trim().toLowerCase()),
      );
      if (idx !== -1) {
        used.add(idx);
        return idx;
      }
    }
    return -1;
  };

  // Match company before generic name so "Company Name" maps to company instead of name.
  let company = findMatch([/\bcompany\b/, /\borganization\b/, /\borg\b/, /\bfirm\b/, /\bvendor\b/, /\bsupplier\b/, /\boem company\b/]);
  let name = findMatch([/\boem name\b/, /\bfull name\b/, /\bcontact name\b/, /\bperson\b/, /\bcontact\b/, /\bname\b/]);
  let phone = findMatch([/\bphone\b/, /\bmobile\b/, /\bnumber\b/, /\btel\b/, /\btelephone\b/, /\bcell\b/, /\bwhatsapp\b/]);
  let product = findMatch([/\bproducts?\b/, /\bselling\b/, /\bcategory\b/, /\bgoods\b/, /\bcatalog\b/, /\bitem\b/, /\bparts?\b/, /\bsupply\b/]);
  const notes = findMatch([/\bnotes?\b/, /\bcomment\b/, /\bremark\b/, /\bregion\b/]);

  const fallbackNext = (): number => {
    const idx = headers.findIndex((_, i) => !used.has(i));
    if (idx !== -1) used.add(idx);
    return idx;
  };

  if (name === -1) name = fallbackNext();
  if (phone === -1) phone = fallbackNext();
  if (company === -1) company = fallbackNext();
  if (product === -1) product = fallbackNext();

  return { name, phone, company, product, notes };
}

function escapeCsvCell(value: string): string {
  const str = value ?? '';
  if (/[",\r\n]/.test(str)) {
    return `"${str.replace(/"/g, '""')}"`;
  }
  return str;
}

export function buildContactsCsv(contacts: OemContact[]): string {
  const header = ['Name', 'Phone Number', 'Company Name', 'Product', 'Notes'];
  const lines = [
    header.join(','),
    ...contacts.map((c) =>
      [c.name, c.phone, c.company, c.product, c.notes]
        .map(escapeCsvCell)
        .join(','),
    ),
  ];
  return lines.join('\r\n');
}

export function buildTemplateCsv(): string {
  return [
    'Name,Phone Number,Company Name,Product,Notes',
    'Elena Rostova,+1 415 555 0148,Nordic Drive Systems,Industrial Gearboxes,Primary powertrain contact',
    'Kenji Takahashi,+81 3 5550 0192,Kuroda Precision Metals,CNC Stamped Brackets,Tokyo plant',
    'Marcus Weber,+49 89 5550 1834,Bavaria Hydraulics GmbH,Hydraulic Valve Assemblies,European hub',
  ].join('\r\n');
}

export function triggerFileDownload(content: string, filename: string, mime = 'text/csv;charset=utf-8;'): void {
  const blob = new Blob([content], { type: mime });
  const url = URL.createObjectURL(blob);
  const anchor = document.createElement('a');
  anchor.href = url;
  anchor.download = filename;
  document.body.appendChild(anchor);
  anchor.click();
  document.body.removeChild(anchor);
  URL.revokeObjectURL(url);
}
