import { useEffect, useState } from 'react';
import { X } from 'lucide-react';
import {
  getFriendlyErrorMessage,
  validateOemInput,
  type FieldErrors,
  type OemContact,
  type OemContactInput,
} from '../lib/validation';
import { ContactFormFields } from './ContactFormFields';

interface ContactDrawerProps {
  open: boolean;
  editingContact: OemContact | null;
  companySuggestions: string[];
  productSuggestions: string[];
  onClose: () => void;
  onSave: (input: OemContactInput, editing: OemContact | null) => Promise<void>;
}

const EMPTY_FORM: OemContactInput = {
  name: '',
  phone: '',
  company: '',
  product: '',
  notes: '',
};

export function ContactDrawer({
  open,
  editingContact,
  companySuggestions,
  productSuggestions,
  onClose,
  onSave,
}: ContactDrawerProps) {
  const [values, setValues] = useState<OemContactInput>(EMPTY_FORM);
  const [errors, setErrors] = useState<FieldErrors>({});
  const [submitError, setSubmitError] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);

  useEffect(() => {
    if (!open) return;
    if (editingContact) {
      setValues({
        name: editingContact.name,
        phone: editingContact.phone,
        company: editingContact.company,
        product: editingContact.product,
        notes: editingContact.notes,
      });
    } else {
      setValues(EMPTY_FORM);
    }
    setErrors({});
    setSubmitError(null);
  }, [open, editingContact]);

  useEffect(() => {
    if (!open) return;
    const handleKey = (e: KeyboardEvent) => {
      if (e.key === 'Escape' && !saving) onClose();
    };
    window.addEventListener('keydown', handleKey);
    return () => window.removeEventListener('keydown', handleKey);
  }, [open, saving, onClose]);

  if (!open) return null;

  const handleChange = (field: keyof OemContactInput, value: string) => {
    setValues((prev) => ({ ...prev, [field]: value }));
    if (errors[field]) {
      setErrors((prev) => ({ ...prev, [field]: undefined }));
    }
    if (submitError) setSubmitError(null);
  };

  const handleSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    const validation = validateOemInput(values);
    if (!validation.valid) {
      setErrors(validation.errors);
      return;
    }

    setSaving(true);
    setSubmitError(null);
    try {
      await onSave(validation.sanitized, editingContact);
      onClose();
    } catch (err) {
      setSubmitError(getFriendlyErrorMessage(err));
    } finally {
      setSaving(false);
    }
  };

  return (
    <div
      className="fixed inset-0 z-50 flex justify-end"
      role="dialog"
      aria-modal="true"
      aria-labelledby="contact-drawer-title"
    >
      <div
        className="fixed inset-0 bg-[#0F172A]/40 dark:bg-black/60 animate-fade-in"
        onClick={() => {
          if (!saving) onClose();
        }}
        aria-hidden="true"
      />
      <div className="relative z-10 w-full max-w-lg bg-white dark:bg-[#111827] border-l border-[#E2E8F0] dark:border-[#1E293B] h-full flex flex-col animate-drawer-in">
        <div className="px-6 py-5 border-b border-[#E2E8F0] dark:border-[#1E293B] flex items-center justify-between gap-4">
          <div>
            <h2
              id="contact-drawer-title"
              className="font-display text-lg font-semibold text-[#0F172A] dark:text-[#F8FAFC]"
            >
              {editingContact ? 'Edit OEM Contact' : 'Add OEM Contact'}
            </h2>
            <p className="mt-0.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
              {editingContact
                ? 'Update name, number, company, or product selling.'
                : 'Save a single OEM record to your directory.'}
            </p>
          </div>
          <button
            type="button"
            onClick={onClose}
            disabled={saving}
            aria-label="Close panel"
            className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg transition-colors cursor-pointer"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        <form onSubmit={handleSubmit} className="flex-1 flex flex-col overflow-hidden">
          <div className="flex-1 overflow-y-auto px-6 py-6">
            <ContactFormFields
              values={values}
              errors={errors}
              onChange={handleChange}
              companySuggestions={companySuggestions}
              productSuggestions={productSuggestions}
              idPrefix="drawer"
              disabled={saving}
            />

            {submitError && (
              <div
                role="alert"
                className="mt-5 px-4 py-3 text-sm text-[#991B1B] dark:text-[#FCA5A5] bg-[#FEF2F2] dark:bg-[#450A0A]/40 border border-[#FECACA] dark:border-[#7F1D1D] rounded-lg"
              >
                {submitError}
              </div>
            )}
          </div>

          <div className="px-6 py-4 border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8F9FA] dark:bg-[#0B1120] flex items-center justify-end gap-3">
            <button
              type="button"
              onClick={onClose}
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-[#334155] dark:text-[#CBD5E1] bg-white dark:bg-[#1E293B] border border-[#CBD5E1] dark:border-[#334155] hover:bg-[#F8FAFC] dark:hover:bg-[#334155] rounded-lg transition-colors whitespace-nowrap shrink-0 cursor-pointer"
            >
              Cancel
            </button>
            <button
              type="submit"
              disabled={saving}
              className="px-4 py-2 text-sm font-medium text-white bg-[#1E3A5F] hover:bg-[#162B47] dark:bg-[#2563EB] dark:hover:bg-[#1D4ED8] active:scale-[0.98] disabled:opacity-60 rounded-lg transition-all whitespace-nowrap shrink-0 cursor-pointer"
            >
              {saving
                ? 'Saving...'
                : editingContact
                  ? 'Save changes'
                  : 'Save contact'}
            </button>
          </div>
        </form>
      </div>
    </div>
  );
}
