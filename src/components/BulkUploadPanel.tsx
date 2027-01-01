import { useMemo, useRef, useState } from 'react';
import {
  AlertCircle,
  CheckCircle2,
  ClipboardPaste,
  Download,
  FileUp,
  X,
} from 'lucide-react';
import {
  buildTemplateCsv,
  guessColumnMapping,
  parseDelimitedText,
  triggerFileDownload,
  type ColumnMapping,
  type ParsedSheet,
} from '../lib/csv';
import {
  getFriendlyErrorMessage,
  makeContactDuplicateKey,
  validateOemInput,
  type OemContact,
  type OemContactInput,
} from '../lib/validation';

interface BulkUploadPanelProps {
  existingContacts: OemContact[];
  onBulkUpload: (
    rows: OemContactInput[],
    onProgress: (completed: number, total: number) => void,
  ) => Promise<{ inserted: number; skippedInvalid: number }>;
  onUploadComplete: () => void;
}

type InputSourceMode = 'file' | 'paste';

interface AnalyzedRow {
  rowNumber: number;
  raw: OemContactInput;
  sanitized: Required<OemContactInput>;
  valid: boolean;
  errorText: string | null;
  isDuplicate: boolean;
}

export function BulkUploadPanel({
  existingContacts,
  onBulkUpload,
  onUploadComplete,
}: BulkUploadPanelProps) {
  const [sourceMode, setSourceMode] = useState<InputSourceMode>('file');
  const [isDragging, setIsDragging] = useState(false);
  const [fileName, setFileName] = useState<string | null>(null);
  const [pasteText, setPasteText] = useState('');
  const [sheet, setSheet] = useState<ParsedSheet | null>(null);
  const [mapping, setMapping] = useState<ColumnMapping>({
    name: 0,
    phone: 1,
    company: 2,
    product: 3,
    notes: -1,
  });
  const [skipDuplicates, setSkipDuplicates] = useState(true);
  const [parseError, setParseError] = useState<string | null>(null);
  const [uploading, setUploading] = useState(false);
  const [progress, setProgress] = useState<{ completed: number; total: number } | null>(null);
  const [uploadResult, setUploadResult] = useState<{
    inserted: number;
    skippedDuplicates: number;
    skippedInvalid: number;
  } | null>(null);

  const fileInputRef = useRef<HTMLInputElement | null>(null);

  const existingKeys = useMemo(() => {
    const phones = new Set<string>();
    const identities = new Set<string>();
    for (const c of existingContacts) {
      const { phoneKey, identityKey } = makeContactDuplicateKey(
        c.name,
        c.company,
        c.phone,
        c.product,
      );
      if (phoneKey) phones.add(phoneKey);
      identities.add(identityKey);
    }
    return { phones, identities };
  }, [existingContacts]);

  const loadRawText = (text: string, label: string | null) => {
    setParseError(null);
    setUploadResult(null);
    if (!text.trim()) {
      setSheet(null);
      setFileName(null);
      return;
    }

    const parsed = parseDelimitedText(text);
    if (parsed.headers.length === 0 || parsed.rows.length === 0) {
      setParseError('No contact rows were found. Include at least one row with a company name.');
      setSheet(null);
      return;
    }

    setSheet(parsed);
    setMapping(guessColumnMapping(parsed.headers));
    setFileName(label);
  };

  const handleFileSelected = async (file: File | undefined) => {
    if (!file) return;
    if (file.size > 5 * 1024 * 1024) {
      setParseError('File is larger than 5 MB. Split it into smaller CSV files before uploading.');
      return;
    }

    try {
      const text = await file.text();
      loadRawText(text, file.name);
    } catch {
      setParseError('Could not read the selected file. Please try a UTF-8 CSV or TSV file.');
    }
  };

  const analyzedRows: AnalyzedRow[] = useMemo(() => {
    if (!sheet) return [];

    const seenPhones = new Set(existingKeys.phones);
    const seenIdentities = new Set(existingKeys.identities);

    return sheet.rows.map((cells, idx) => {
      const raw: OemContactInput = {
        name: mapping.name >= 0 ? (cells[mapping.name] ?? '') : '',
        phone: mapping.phone >= 0 ? (cells[mapping.phone] ?? '') : '',
        company: mapping.company >= 0 ? (cells[mapping.company] ?? '') : '',
        product: mapping.product >= 0 ? (cells[mapping.product] ?? '') : '',
        notes: mapping.notes >= 0 ? (cells[mapping.notes] ?? '') : '',
      };

      const check = validateOemInput(raw);
      const errorList = Object.values(check.errors).filter(Boolean);
      const { phoneKey, identityKey } = makeContactDuplicateKey(
        check.sanitized.name,
        check.sanitized.company,
        check.sanitized.phone,
        check.sanitized.product,
      );

      const isDuplicate =
        check.valid &&
        ((phoneKey.length > 0 && seenPhones.has(phoneKey)) ||
          seenIdentities.has(identityKey));

      if (check.valid && !isDuplicate) {
        if (phoneKey.length > 0) seenPhones.add(phoneKey);
        seenIdentities.add(identityKey);
      }

      return {
        rowNumber: idx + 1,
        raw,
        sanitized: check.sanitized,
        valid: check.valid,
        errorText: errorList.length > 0 ? errorList[0] ?? null : null,
        isDuplicate,
      };
    });
  }, [sheet, mapping, existingKeys]);

  const counts = useMemo(() => {
    let valid = 0;
    let invalid = 0;
    let duplicates = 0;
    for (const r of analyzedRows) {
      if (!r.valid) invalid++;
      else if (r.isDuplicate) duplicates++;
      else valid++;
    }
    const readyToUpload = skipDuplicates ? valid : valid + duplicates;
    return { total: analyzedRows.length, valid, invalid, duplicates, readyToUpload };
  }, [analyzedRows, skipDuplicates]);

  const handleImport = async () => {
    if (!sheet) return;
    const toInsert = analyzedRows
      .filter((r) => r.valid && (!skipDuplicates || !r.isDuplicate))
      .map((r) => r.sanitized);

    if (toInsert.length === 0) {
      setParseError('There are no valid rows ready to upload.');
      return;
    }

    setUploading(true);
    setParseError(null);
    setUploadResult(null);
    setProgress({ completed: 0, total: toInsert.length });

    try {
      const result = await onBulkUpload(toInsert, (completed, total) => {
        setProgress({ completed, total });
      });
      setUploadResult({
        inserted: result.inserted,
        skippedDuplicates: skipDuplicates ? counts.duplicates : 0,
        skippedInvalid: counts.invalid + result.skippedInvalid,
      });
      setSheet(null);
      setFileName(null);
      setPasteText('');
    } catch (err) {
      setParseError(getFriendlyErrorMessage(err));
    } finally {
      setUploading(false);
      setProgress(null);
    }
  };

  const handleReset = () => {
    setSheet(null);
    setFileName(null);
    setPasteText('');
    setParseError(null);
    setUploadResult(null);
    if (fileInputRef.current) fileInputRef.current.value = '';
  };

  const mappingFields: { key: keyof ColumnMapping; label: string; required: boolean }[] = [
    { key: 'name', label: 'OEM Name (optional)', required: false },
    { key: 'phone', label: 'Phone Number (optional)', required: false },
    { key: 'company', label: 'Company Name', required: true },
    { key: 'product', label: 'Product (optional)', required: false },
    { key: 'notes', label: 'Notes (optional)', required: false },
  ];

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3">
        <div className="inline-flex items-center gap-1 p-1 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-lg self-start">
          <button
            type="button"
            onClick={() => {
              setSourceMode('file');
              setParseError(null);
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === 'file'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <FileUp className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>CSV / TSV file</span>
          </button>
          <button
            type="button"
            onClick={() => {
              setSourceMode('paste');
              setParseError(null);
            }}
            className={`inline-flex items-center gap-2 px-3 py-1.5 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              sourceMode === 'paste'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <ClipboardPaste className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Paste rows</span>
          </button>
        </div>

        <button
          type="button"
          onClick={() => triggerFileDownload(buildTemplateCsv(), 'oembook-template.csv')}
          className="inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium text-[#334155] dark:text-[#E2E8F0] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155]/70 rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
        >
          <Download className="w-4 h-4 shrink-0" aria-hidden="true" />
          <span>Download CSV template</span>
        </button>
      </div>

      {uploadResult && (
        <div
          role="status"
          className="p-4 bg-[#F0FDF4] dark:bg-[#052E16]/70 border border-[#BBF7D0] dark:border-[#166534] rounded-xl flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 animate-fade-up"
        >
          <div className="flex items-start gap-3">
            <CheckCircle2 className="w-5 h-5 text-[#15803D] dark:text-[#4ADE80] shrink-0 mt-0.5" aria-hidden="true" />
            <div className="text-sm text-[#14532D] dark:text-[#BBF7D0]">
              <p className="font-semibold">
                Uploaded <span className="font-mono tabular-nums">{uploadResult.inserted}</span> OEM{' '}
                {uploadResult.inserted === 1 ? 'contact' : 'contacts'}.
              </p>
              {(uploadResult.skippedDuplicates > 0 || uploadResult.skippedInvalid > 0) && (
                <p className="mt-0.5 text-[#166534] dark:text-[#86EFAC]">
                  Skipped <span className="font-mono tabular-nums">{uploadResult.skippedDuplicates}</span>{' '}
                  duplicates and <span className="font-mono tabular-nums">{uploadResult.skippedInvalid}</span>{' '}
                  invalid rows.
                </p>
              )}
            </div>
          </div>
          <button
            type="button"
            onClick={onUploadComplete}
            className="px-4 py-2 text-sm font-medium text-white bg-[#15803D] hover:bg-[#166534] rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
          >
            View directory
          </button>
        </div>
      )}

      {!sheet && sourceMode === 'file' && (
        <div
          onDragOver={(e) => {
            e.preventDefault();
            setIsDragging(true);
          }}
          onDragLeave={() => setIsDragging(false)}
          onDrop={(e) => {
            e.preventDefault();
            setIsDragging(false);
            const dropped = e.dataTransfer.files?.[0];
            void handleFileSelected(dropped);
          }}
          className={`border border-dashed rounded-xl px-6 py-12 text-center transition-all duration-150 bg-arch-grid ${
            isDragging
              ? 'border-[#1E3A5F] dark:border-[#60A5FA] bg-[#EEF2F7] dark:bg-[#1E3A5F]/25 scale-[1.005]'
              : 'border-[#CBD5E1] dark:border-[#334155] bg-[#F8FAFC] dark:bg-[#0F172A]/60 hover:border-[#94A3B8] dark:hover:border-[#475569]'
          }`}
        >
          <input
            ref={fileInputRef}
            type="file"
            accept=".csv,.tsv,.txt,text/csv,text/tab-separated-values,text/plain"
            onChange={(e) => void handleFileSelected(e.target.files?.[0])}
            className="hidden"
            id="bulk-csv-input"
          />
          <FileUp className="w-8 h-8 mx-auto text-[#1E3A5F] dark:text-[#60A5FA]" aria-hidden="true" />
          <p className="mt-4 font-display text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            Drop your CSV or TSV file here
          </p>
          <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8] max-w-md mx-auto">
            Expected columns: Name, Phone Number, Company Name, and Product. You can adjust column
            mapping before saving.
          </p>
          <div className="mt-6">
            <label
              htmlFor="bulk-csv-input"
              className="inline-flex items-center px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] rounded-lg transition-all duration-150 active:scale-[0.98] cursor-pointer whitespace-nowrap shrink-0"
            >
              Choose file
            </label>
          </div>
          <p className="mt-3 text-xs text-[#64748B] dark:text-[#94A3B8]">UTF-8 CSV, TSV, or TXT · Max 5 MB</p>
        </div>
      )}

      {!sheet && sourceMode === 'paste' && (
        <div className="space-y-4">
          <div>
            <label htmlFor="bulk-paste-area" className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]">
              Paste rows from Excel, Google Sheets, or CSV text
            </label>
            <textarea
              id="bulk-paste-area"
              rows={7}
              value={pasteText}
              onChange={(e) => {
                setPasteText(e.target.value);
                if (parseError) setParseError(null);
              }}
              placeholder={
                'Name,Phone Number,Company Name,Product\nElena Rostova,+1 415 555 0148,Nordic Drive Systems,Industrial Gearboxes\nKenji Takahashi,+81 3 5550 0192,Kuroda Precision Metals,CNC Stamped Brackets'
              }
              className="mt-2 w-full px-3.5 py-3 text-sm font-mono text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#60A5FA]/30 focus:border-[#1E3A5F] dark:focus:border-[#60A5FA] placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] transition-colors"
            />
          </div>
          <div className="flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={() => loadRawText(pasteText, 'Pasted rows')}
              disabled={!pasteText.trim()}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              Preview rows
            </button>
          </div>
        </div>
      )}

      {parseError && (
        <div
          role="alert"
          className="px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg flex items-start gap-2.5 animate-fade-in"
        >
          <AlertCircle className="w-4 h-4 shrink-0 mt-0.5" aria-hidden="true" />
          <span>{parseError}</span>
        </div>
      )}

      {sheet && (
        <div className="space-y-6 animate-fade-up">
          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-3 pb-4 border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <div>
              <p className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
                {fileName ?? 'Imported data'}
              </p>
              <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
                <span className="font-mono tabular-nums">{counts.total}</span> rows detected ·{' '}
                <span className="font-mono tabular-nums text-[#15803D] dark:text-[#4ADE80]">{counts.valid}</span> new valid ·{' '}
                <span className="font-mono tabular-nums text-[#B45309] dark:text-[#FBBF24]">{counts.duplicates}</span> duplicate ·{' '}
                <span className="font-mono tabular-nums text-[#B91C1C] dark:text-[#F87171]">{counts.invalid}</span> invalid
              </p>
            </div>
            <button
              type="button"
              onClick={handleReset}
              disabled={uploading}
              className="inline-flex items-center gap-1.5 px-3 py-1.5 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
            >
              <X className="w-4 h-4 shrink-0" aria-hidden="true" />
              <span>Clear file</span>
            </button>
          </div>

          <div>
            <h3 className="text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">Match columns</h3>
            <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
              Confirm which column in your file maps to each OEM field.
            </p>
            <div className="mt-3 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-5 gap-3">
              {mappingFields.map((field) => (
                <div key={field.key}>
                  <label
                    htmlFor={`map-${field.key}`}
                    className="block text-xs font-medium text-[#334155] dark:text-[#CBD5E1]"
                  >
                    {field.label}
                  </label>
                  <select
                    id={`map-${field.key}`}
                    value={mapping[field.key]}
                    disabled={uploading}
                    onChange={(e) =>
                      setMapping((prev) => ({
                        ...prev,
                        [field.key]: Number(e.target.value),
                      }))
                    }
                    className="mt-1 w-full px-2.5 py-2 text-sm text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#0F172A] border border-[#CBD5E1] dark:border-[#334155] rounded-lg focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#60A5FA]/30 focus:border-[#1E3A5F] dark:focus:border-[#60A5FA] transition-colors"
                  >
                    <option value={-1}>{field.required ? 'Select column...' : 'None'}</option>
                    {sheet.headers.map((header, idx) => (
                      <option key={`${header}-${idx}`} value={idx}>
                        {header}
                      </option>
                    ))}
                  </select>
                </div>
              ))}
            </div>
          </div>

          <div className="border border-[#E2E8F0] dark:border-[#1E293B] rounded-lg overflow-hidden bg-white dark:bg-[#111827]">
            <div className="overflow-x-auto max-h-[340px]">
              <table className="w-full text-left border-collapse">
                <thead className="sticky top-0 bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B]">
                  <tr className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
                    <th className="py-2.5 px-3 w-12">#</th>
                    <th className="py-2.5 px-3">OEM Name</th>
                    <th className="py-2.5 px-3">Phone Number</th>
                    <th className="py-2.5 px-3">Company</th>
                    <th className="py-2.5 px-3">Product</th>
                    <th className="py-2.5 px-3">Check</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] text-sm">
                  {analyzedRows.slice(0, 100).map((r) => (
                    <tr
                      key={r.rowNumber}
                      className={
                        !r.valid
                          ? 'bg-[#FEF2F2]/60 dark:bg-[#450A0A]/35'
                          : r.isDuplicate
                            ? 'bg-[#FFFBEB]/60 dark:bg-[#451A03]/35'
                            : 'hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60'
                      }
                    >
                      <td className="py-2.5 px-3 text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
                        {r.rowNumber}
                      </td>
                      <td className="py-2.5 px-3 font-medium text-[#0F172A] dark:text-[#F8FAFC] max-w-[180px] truncate">
                        {r.sanitized.name || '—'}
                      </td>
                      <td className="py-2.5 px-3 font-mono tabular-nums text-[#334155] dark:text-[#CBD5E1] whitespace-nowrap">
                        {r.sanitized.phone || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#334155] dark:text-[#CBD5E1] max-w-[200px] truncate">
                        {r.sanitized.company || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-[#334155] dark:text-[#CBD5E1] max-w-[200px] truncate">
                        {r.sanitized.product || '—'}
                      </td>
                      <td className="py-2.5 px-3 text-xs whitespace-nowrap">
                        {!r.valid ? (
                          <span className="text-[#B91C1C] dark:text-[#F87171] font-medium">
                            {r.errorText ?? 'Invalid'}
                          </span>
                        ) : r.isDuplicate ? (
                          <span className="text-[#B45309] dark:text-[#FBBF24] font-medium">
                            {skipDuplicates ? 'Duplicate (will skip)' : 'Duplicate (will add)'}
                          </span>
                        ) : (
                          <span className="text-[#15803D] dark:text-[#4ADE80] font-medium">Ready</span>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
            {analyzedRows.length > 100 && (
              <div className="px-3 py-2 bg-[#F8FAFC] dark:bg-[#0F172A] border-t border-[#E2E8F0] dark:border-[#1E293B] text-xs text-[#64748B] dark:text-[#94A3B8]">
                Showing first 100 of <span className="font-mono tabular-nums">{analyzedRows.length}</span>{' '}
                rows. All ready rows will be uploaded.
              </div>
            )}
          </div>

          <div className="flex flex-col sm:flex-row sm:items-center sm:justify-between gap-4 pt-2">
            <label className="inline-flex items-center gap-2.5 text-sm text-[#334155] dark:text-[#CBD5E1] cursor-pointer">
              <input
                type="checkbox"
                checked={skipDuplicates}
                onChange={(e) => setSkipDuplicates(e.target.checked)}
                disabled={uploading}
                className="w-4 h-4 rounded border-[#CBD5E1] dark:border-[#475569] text-[#1E3A5F] dark:text-[#3B82F6] focus:ring-[#1E3A5F] dark:focus:ring-[#60A5FA]"
              />
              <span>Skip duplicates matching same name, company, phone, and product</span>
            </label>

            <button
              type="button"
              onClick={handleImport}
              disabled={uploading || counts.readyToUpload === 0}
              className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-50 rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
            >
              {uploading && progress
                ? `Uploading ${progress.completed}/${progress.total}...`
                : `Upload ${counts.readyToUpload} ${counts.readyToUpload === 1 ? 'contact' : 'contacts'}`}
            </button>
          </div>

          {uploading && progress && (
            <div className="w-full h-1.5 bg-[#E2E8F0] dark:bg-[#1E293B] rounded-full overflow-hidden" aria-live="polite">
              <div
                className="h-full bg-[#1E3A5F] dark:bg-[#3B82F6] transition-all duration-150"
                style={{
                  width: `${Math.max(5, Math.round((progress.completed / Math.max(1, progress.total)) * 100))}%`,
                }}
              />
            </div>
          )}
        </div>
      )}
    </div>
  );
}
