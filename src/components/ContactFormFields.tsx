import { OEM_CONSTRAINTS, type FieldErrors, type OemContactInput } from '../lib/validation';

interface ContactFormFieldsProps {
  values: OemContactInput;
  errors: FieldErrors;
  onChange: (field: keyof OemContactInput, value: string) => void;
  companySuggestions?: string[];
  productSuggestions?: string[];
  idPrefix: string;
  disabled?: boolean;
}

const inputBase =
  'mt-1.5 w-full px-3.5 py-2.5 text-sm text-[#0F172A] dark:text-[#F1F5F9] bg-white dark:bg-[#0B1120] border rounded-lg transition-colors placeholder:text-[#94A3B8] dark:placeholder:text-[#64748B] focus:outline-none focus:ring-2 focus:ring-[#1E3A5F]/20 dark:focus:ring-[#3B82F6]/30 focus:border-[#1E3A5F] dark:focus:border-[#3B82F6] disabled:bg-[#F8FAFC] dark:disabled:bg-[#1E293B] disabled:text-[#64748B]';

export function ContactFormFields({
  values,
  errors,
  onChange,
  companySuggestions = [],
  productSuggestions = [],
  idPrefix,
  disabled = false,
}: ContactFormFieldsProps) {
  const companyListId = `${idPrefix}-companies`;
  const productListId = `${idPrefix}-products`;

  return (
    <div className="space-y-4">
      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-name`}
            className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]"
          >
            OEM Name
          </label>
          <input
            id={`${idPrefix}-name`}
            type="text"
            value={values.name}
            onChange={(e) => onChange('name', e.target.value)}
            maxLength={OEM_CONSTRAINTS.name.maxLength}
            placeholder="e.g. Elena Rostova"
            disabled={disabled}
            autoComplete="name"
            className={`${inputBase} ${errors.name ? 'border-[#DC2626] dark:border-[#F87171]' : 'border-[#CBD5E1] dark:border-[#334155]'}`}
          />
          {errors.name && (
            <p className="mt-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
              {errors.name}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-phone`}
            className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]"
          >
            Phone Number
          </label>
          <input
            id={`${idPrefix}-phone`}
            type="tel"
            value={values.phone}
            onChange={(e) => onChange('phone', e.target.value)}
            maxLength={OEM_CONSTRAINTS.phone.maxLength}
            placeholder="e.g. +1 415 555 0148"
            disabled={disabled}
            autoComplete="tel"
            className={`${inputBase} font-mono tabular-nums ${
              errors.phone ? 'border-[#DC2626] dark:border-[#F87171]' : 'border-[#CBD5E1] dark:border-[#334155]'
            }`}
          />
          {errors.phone && (
            <p className="mt-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
              {errors.phone}
            </p>
          )}
        </div>
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-4">
        <div>
          <label
            htmlFor={`${idPrefix}-company`}
            className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]"
          >
            Company Name <span className="text-[#B91C1C] dark:text-[#F87171]">*</span>
          </label>
          <input
            id={`${idPrefix}-company`}
            type="text"
            list={companySuggestions.length > 0 ? companyListId : undefined}
            value={values.company}
            onChange={(e) => onChange('company', e.target.value)}
            maxLength={OEM_CONSTRAINTS.company.maxLength}
            placeholder="e.g. Nordic Drive Systems"
            disabled={disabled}
            autoComplete="organization"
            className={`${inputBase} ${errors.company ? 'border-[#DC2626] dark:border-[#F87171]' : 'border-[#CBD5E1] dark:border-[#334155]'}`}
          />
          {companySuggestions.length > 0 && (
            <datalist id={companyListId}>
              {companySuggestions.slice(0, 60).map((company) => (
                <option key={company} value={company} />
              ))}
            </datalist>
          )}
          {errors.company && (
            <p className="mt-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
              {errors.company}
            </p>
          )}
        </div>

        <div>
          <label
            htmlFor={`${idPrefix}-product`}
            className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]"
          >
            Product Selling
          </label>
          <input
            id={`${idPrefix}-product`}
            type="text"
            list={productSuggestions.length > 0 ? productListId : undefined}
            value={values.product ?? ''}
            onChange={(e) => onChange('product', e.target.value)}
            maxLength={OEM_CONSTRAINTS.product.maxLength}
            placeholder="e.g. Hydraulic Valves, CNC Brackets"
            disabled={disabled}
            className={`${inputBase} ${errors.product ? 'border-[#DC2626] dark:border-[#F87171]' : 'border-[#CBD5E1] dark:border-[#334155]'}`}
          />
          {productSuggestions.length > 0 && (
            <datalist id={productListId}>
              {productSuggestions.slice(0, 60).map((product) => (
                <option key={product} value={product} />
              ))}
            </datalist>
          )}
          {errors.product && (
            <p className="mt-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
              {errors.product}
            </p>
          )}
        </div>
      </div>

      <div>
        <div className="flex items-baseline justify-between">
          <label
            htmlFor={`${idPrefix}-notes`}
            className="block text-sm font-medium text-[#1E293B] dark:text-[#E2E8F0]"
          >
            Notes <span className="font-normal text-[#64748B] dark:text-[#94A3B8]">(optional)</span>
          </label>
          <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8]">
            {(values.notes ?? '').length}/{OEM_CONSTRAINTS.notes.maxLength}
          </span>
        </div>
        <textarea
          id={`${idPrefix}-notes`}
          rows={3}
          value={values.notes ?? ''}
          onChange={(e) => onChange('notes', e.target.value)}
          maxLength={OEM_CONSTRAINTS.notes.maxLength}
          placeholder="Region, product line, shift hours, or secondary contact details"
          disabled={disabled}
          className={`${inputBase} resize-none ${errors.notes ? 'border-[#DC2626] dark:border-[#F87171]' : 'border-[#CBD5E1] dark:border-[#334155]'}`}
        />
        {errors.notes && (
          <p className="mt-1 text-xs text-[#B91C1C] dark:text-[#FCA5A5]" role="alert">
            {errors.notes}
          </p>
        )}
      </div>
    </div>
  );
}
