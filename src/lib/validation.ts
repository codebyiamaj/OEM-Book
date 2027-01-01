import type { Timestamp } from 'firebase/firestore';

export const OEM_CONSTRAINTS = {
  ownerId: {
    minLength: 1,
    maxLength: 128,
    pattern: /^[a-zA-Z0-9_\-]+$/,
  },
  name: {
    minLength: 0,
    maxLength: 120,
  },
  phone: {
    minLength: 0,
    maxLength: 40,
    pattern: /^[0-9+()\-\s.xX]*$/,
  },
  company: {
    minLength: 1,
    maxLength: 140,
  },
  position: {
    minLength: 0,
    maxLength: 120,
  },
  product: {
    minLength: 0,
    maxLength: 160,
  },
  notes: {
    minLength: 0,
    maxLength: 500,
  },
} as const;

export interface OemContactInput {
  name: string;
  phone: string;
  company: string;
  product?: string;
  notes?: string;
}

export interface OemContact extends OemContactInput {
  id: string;
  ownerId: string;
  product: string;
  notes: string;
  createdAt: Timestamp | null;
  updatedAt: Timestamp | null;
}

export interface FieldErrors {
  name?: string;
  phone?: string;
  company?: string;
  product?: string;
  notes?: string;
}

const NA_PATTERN = /^(na|n\/a|none|null|-+|—)$/i;

export function cleanOptionalText(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/\s+/g, ' ');
  return NA_PATTERN.test(trimmed) ? '' : trimmed;
}

export function cleanPhoneValue(value: string | undefined): string {
  const trimmed = (value ?? '').trim().replace(/\s+/g, ' ');
  if (!trimmed || NA_PATTERN.test(trimmed)) return '';
  // Remove Excel decimal suffixes like "9667550043.00"
  return trimmed.replace(/\.0+$/, '');
}

export function sanitizeOemInput(raw: OemContactInput): Required<OemContactInput> {
  return {
    name: cleanOptionalText(raw.name),
    phone: cleanPhoneValue(raw.phone),
    company: (raw.company ?? '').trim().replace(/\s+/g, ' '),
    product: (raw.product ?? '').trim().replace(/\s+/g, ' '),
    notes: (raw.notes ?? '').trim(),
  };
}

export function validateOemInput(raw: OemContactInput): {
  valid: boolean;
  sanitized: Required<OemContactInput>;
  errors: FieldErrors;
} {
  const sanitized = sanitizeOemInput(raw);
  const errors: FieldErrors = {};

  if (sanitized.name.length > OEM_CONSTRAINTS.name.maxLength) {
    errors.name = `Name must be ${OEM_CONSTRAINTS.name.maxLength} characters or fewer.`;
  }

  if (sanitized.phone.length > OEM_CONSTRAINTS.phone.maxLength) {
    errors.phone = `Phone number must be ${OEM_CONSTRAINTS.phone.maxLength} characters or fewer.`;
  } else if (sanitized.phone.length > 0 && !OEM_CONSTRAINTS.phone.pattern.test(sanitized.phone)) {
    errors.phone = 'Use digits and standard separators (+, -, (), spaces, ext x).';
  }

  if (sanitized.company.length < OEM_CONSTRAINTS.company.minLength) {
    errors.company = 'Company name is required.';
  } else if (sanitized.company.length > OEM_CONSTRAINTS.company.maxLength) {
    errors.company = `Company name must be ${OEM_CONSTRAINTS.company.maxLength} characters or fewer.`;
  }

  if (sanitized.product.length > OEM_CONSTRAINTS.product.maxLength) {
    errors.product = `Product must be ${OEM_CONSTRAINTS.product.maxLength} characters or fewer.`;
  }

  if (sanitized.notes.length > OEM_CONSTRAINTS.notes.maxLength) {
    errors.notes = `Notes must be ${OEM_CONSTRAINTS.notes.maxLength} characters or fewer.`;
  }

  return {
    valid: Object.keys(errors).length === 0,
    sanitized,
    errors,
  };
}

export function normalizePhoneKey(phone: string): string {
  return phone.replace(/[^0-9]/g, '');
}

/**
 * Duplicate identity includes product so the same rep selling two distinct product
 * categories (e.g. UPS and AC) is kept as separate searchable entries.
 */
export function makeContactDuplicateKey(
  name: string,
  company: string,
  phone: string,
  product = '',
): {
  phoneKey: string;
  identityKey: string;
} {
  const normProduct = product.trim().toLowerCase();
  const normPhone = normalizePhoneKey(phone);
  return {
    phoneKey: normPhone ? `${normPhone}::${normProduct}` : '',
    identityKey: `${name.trim().toLowerCase()}::${company.trim().toLowerCase()}::${normProduct}`,
  };
}

export function formatFriendlyDate(ts: Timestamp | null): string {
  if (!ts) return 'Just now';
  try {
    return ts.toDate().toLocaleDateString(undefined, {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
    });
  } catch {
    return '—';
  }
}

export function getFriendlyErrorMessage(error: unknown): string {
  if (error instanceof Error) {
    try {
      const parsed = JSON.parse(error.message) as { error?: string };
      if (parsed.error) {
        if (parsed.error.includes('Quota exceeded')) {
          return 'Daily storage quota exceeded. Please try again tomorrow after midnight Pacific.';
        }
        if (parsed.error.includes('Missing or insufficient permissions')) {
          return 'Permission denied. Please sign in with a verified Google account.';
        }
        return parsed.error;
      }
    } catch {
      // Plain error message
    }
    return error.message;
  }
  return 'Something went wrong while saving your request.';
}
