import { useState } from 'react';
import { CheckCircle2, FileSpreadsheet, UserPlus } from 'lucide-react';
import {
  getFriendlyErrorMessage,
  validateOemInput,
  type FieldErrors,
  type OemContact,
  type OemContactInput,
} from '../lib/validation';
import { BulkUploadPanel } from './BulkUploadPanel';
import { ContactFormFields } from './ContactFormFields';

interface UploadViewProps {
  existingContacts: OemContact[];
  companySuggestions: string[];
  productSuggestions: string[];
  initialTab: 'single' | 'bulk';
  onCreateSingle: (input: OemContactInput) => Promise<void>;
  onBulkUpload: (
    rows: OemContactInput[],
    onProgress: (completed: number, total: number) => void,
  ) => Promise<{ inserted: number; skippedInvalid: number }>;
  onGoToDirectory: () => void;
}

const EMPTY_FORM: OemContactInput = {
  name: '',
  phone: '',
  company: '',
  product: '',
  notes: '',
};

export function UploadView({
  existingContacts,
  companySuggestions,
  productSuggestions,
  initialTab,
  onCreateSingle,
  onBulkUpload,
  onGoToDirectory,
}: UploadViewProps) {
  const [tab, setTab] = useState<'single' | 'bulk'>(initialTab);
  const [values, setValues] = useState<OemContactInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [saving, setSaving] = useState(false);
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [savedName, setSavedName] = useState<string | null>(null);

  const handleFieldChange = (field: keyof OemContactInput, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) setErrors((prev) => ({ ...prev, [field]: undefined }));
    if (submitError) setSubmitError(null);
    if (savedName) setSavedName(null);
  };

  const handleSingleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const check = validateOemInput(values);
    if (!check.valid) {
      setErrors(check.errors);
      return;
    }

    setSaving(true);
    setSubmitError(null);
    setSavedName(null);
    try {
      await onCreateSingle(check.sanitized);
      setSavedName(check.sanitized.name || check.sanitized.company);
      setValues(EMPTY_FORM);
      setErrors({});
    } catch (err) {
      setSubmitError(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div className="space-y-6 animate-fade-up">
      <div className="flex flex-col sm:flex-row sm:items-end sm:justify-between gap-4">
        <div>
          <h1 className="font-display text-2xl font-bold tracking-tight text-[#0F172A] dark:text-[#F8FAFC]">
            Upload OEM Contacts
          </h1>
          <p className="mt-1 text-sm text-[#64748B] dark:text-[#94A3B8]">
            Add a single contact or batch-import a CSV or spreadsheet with name, phone number,
            company name, and product sold.
          </p>
        </div>

        <div className="inline-flex items-center gap-1 p-1 bg-[#E2E8F0]/70 dark:bg-[#1E293B] rounded-lg self-start sm:self-auto">
          <button
            type="button"
            onClick={() => setTab('single')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'single'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <UserPlus className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Single entry</span>
          </button>
          <button
            type="button"
            onClick={() => setTab('bulk')}
            className={`inline-flex items-center gap-2 px-3.5 py-2 text-sm font-medium rounded-md transition-all duration-150 whitespace-nowrap shrink-0 cursor-pointer ${
              tab === 'bulk'
                ? 'bg-white dark:bg-[#0F172A] text-[#0F172A] dark:text-[#F8FAFC] shadow-xs'
                : 'text-[#475569] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F1F5F9]'
            }`}
          >
            <FileSpreadsheet className="w-4 h-4 shrink-0" aria-hidden="true" />
            <span>Bulk CSV upload</span>
          </button>
        </div>
      </div>

      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-6 md:p-8 transition-colors duration-200">
        {tab === 'single' ? (
          <form onSubmit={handleSingleSubmit} className="max-w-2xl space-y-6">
            {savedName && (
              <div
                role="status"
                className="px-4 py-3 bg-[#F0FDF4] dark:bg-[#052E16]/70 border border-[#BBF7D0] dark:border-[#166534] rounded-lg flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 animate-fade-up"
              >
                <div className="flex items-center gap-2.5 text-sm text-[#14532D] dark:text-[#BBF7D0]">
                  <CheckCircle2 className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80] shrink-0" aria-hidden="true" />
                  <span>
                    Saved <strong>{savedName}</strong> to your OEM directory.
                  </span>
                </div>
                <button
                  type="button"
                  onClick={onGoToDirectory}
                  className="text-sm font-medium text-[#15803D] dark:text-[#4ADE80] hover:underline whitespace-nowrap shrink-0 self-start sm:self-auto cursor-pointer"
                >
                  View directory
                </button>
              </div>
            )}

            <ContactFormFields
              values={values}
              errors={errors}
              onChange={handleFieldChange}
              companySuggestions={companySuggestions}
              productSuggestions={productSuggestions}
              idPrefix="upload"
              disabled={saving}
            />

            {submitError && (
              <div
                role="alert"
                className="px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/50 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg"
              >
                {submitError}
              </div>
            )}

            <div className="pt-2 flex items-center gap-3">
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2.5 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] disabled:opacity-60 rounded-lg transition-all duration-150 active:scale-[0.98] whitespace-nowrap shrink-0 cursor-pointer"
              >
                {saving ? 'Saving contact...' : 'Save OEM contact'}
              </button>
              <button
                type="button"
                disabled={saving}
                onClick={() => {
                  setValues(EMPTY_FORM);
                  setErrors({});
                  setSubmitError(null);
                  setSavedName(null);
                }}
                className="px-4 py-2.5 text-sm font-medium text-[#475569] dark:text-[#CBD5E1] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
              >
                Clear form
              </button>
            </div>
          </form>
        ) : (
          <BulkUploadPanel
            existingContacts={existingContacts}
            onBulkUpload={onBulkUpload}
            onUploadComplete={onGoToDirectory}
          />
        )}
      </div>
    </div>
  );
}
