import { useState, type ReactNode } from 'react';
import {
  ArrowDown,
  ArrowUp,
  Check,
  Copy,
  Pencil,
  Phone,
  Trash2,
} from 'lucide-react';
import { formatFriendlyDate, type OemContact } from '../lib/validation';

export type SortField = 'relevance' | 'createdAt' | 'name' | 'company' | 'product';
export type SortDirection = 'asc' | 'desc';

interface DirectoryTableProps {
  contacts: OemContact[];
  highlightQuery?: string;
  sortField: SortField;
  sortDirection: SortDirection;
  onSort: (field: SortField) => void;
  onEdit: (contact: OemContact) => void;
  onDelete: (contact: OemContact) => Promise<void>;
  deletingId: string | null;
}

function escapeRegex(value: string): string {
  return value.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
}

function renderHighlighted(text: string, query: string): ReactNode {
  const cleaned = query.trim();
  if (!cleaned || !text) return text;

  const terms = Array.from(
    new Set(
      cleaned
        .split(/\s+/)
        .map((t) => t.trim())
        .filter((t) => t.length >= 2),
    ),
  );
  if (terms.length === 0) return text;

  const regex = new RegExp(`(${terms.map(escapeRegex).join('|')})`, 'gi');
  const parts = text.split(regex);
  if (parts.length <= 1) return text;

  return parts.map((part, idx) =>
    terms.some((t) => t.toLowerCase() === part.toLowerCase()) ? (
      <mark
        key={idx}
        className="bg-[#FEF08A]/80 dark:bg-[#FACC15]/30 text-[#0F172A] dark:text-[#FEF9C3] rounded-xs px-0.5"
      >
        {part}
      </mark>
    ) : (
      part
    ),
  );
}

export function DirectoryTable({
  contacts,
  highlightQuery = '',
  sortField,
  sortDirection,
  onSort,
  onEdit,
  onDelete,
  deletingId,
}: DirectoryTableProps) {
  const [copiedId, setCopiedId] = useState<string | null>(null);
  const [confirmDeleteId, setConfirmDeleteId] = useState<string | null>(null);

  const handleCopy = async (id: string, phone: string) => {
    try {
      await navigator.clipboard.writeText(phone);
      setCopiedId(id);
      window.setTimeout(() => {
        setCopiedId((curr) => (curr === id ? null : curr));
      }, 1800);
    } catch {
      // Clipboard API unavailable in restricted contexts
    }
  };

  const renderSortIcon = (field: SortField) => {
    if (sortField !== field) return null;
    return sortDirection === 'asc' ? (
      <ArrowUp className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
    ) : (
      <ArrowDown className="w-3.5 h-3.5 text-[#1E3A5F] dark:text-[#60A5FA] shrink-0" aria-hidden="true" />
    );
  };

  return (
    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl overflow-hidden animate-fade-up">
      {/* Desktop table */}
      <div className="hidden md:block overflow-x-auto">
        <table className="w-full text-left border-collapse">
          <thead className="bg-[#F8FAFC] dark:bg-[#0F172A] border-b border-[#E2E8F0] dark:border-[#1E293B]">
            <tr className="text-xs font-semibold text-[#475569] dark:text-[#94A3B8]">
              <th className="py-3 px-5">
                <button
                  type="button"
                  onClick={() => onSort('name')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>OEM Name</span>
                  {renderSortIcon('name')}
                </button>
              </th>
              <th className="py-3 px-5 whitespace-nowrap">Phone Number</th>
              <th className="py-3 px-5">
                <button
                  type="button"
                  onClick={() => onSort('company')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Company Name</span>
                  {renderSortIcon('company')}
                </button>
              </th>
              <th className="py-3 px-5">
                <button
                  type="button"
                  onClick={() => onSort('product')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Product</span>
                  {renderSortIcon('product')}
                </button>
              </th>
              <th className="py-3 px-5">
                <button
                  type="button"
                  onClick={() => onSort('createdAt')}
                  className="inline-flex items-center gap-1 hover:text-[#0F172A] dark:hover:text-[#F8FAFC] transition-colors cursor-pointer whitespace-nowrap"
                >
                  <span>Added</span>
                  {renderSortIcon('createdAt')}
                </button>
              </th>
              <th className="py-3 px-5 text-right whitespace-nowrap">Actions</th>
            </tr>
          </thead>
          <tbody className="divide-y divide-[#E2E8F0] dark:divide-[#1E293B] text-sm">
            {contacts.map((contact, idx) => {
              const isConfirming = confirmDeleteId === contact.id;
              const isDeleting = deletingId === contact.id;

              return (
                <tr
                  key={contact.id}
                  className="hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60 transition-colors animate-row-in"
                  style={{ animationDelay: `${Math.min(idx, 12) * 28}ms` }}
                >
                  <td className="py-3.5 px-5 align-middle">
                    <div className={contact.name ? 'font-medium text-[#0F172A] dark:text-[#F1F5F9]' : 'text-[#94A3B8] dark:text-[#64748B]'}>
                      {contact.name ? renderHighlighted(contact.name, highlightQuery) : 'Not listed'}
                    </div>
                    {contact.notes && (
                      <div className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate max-w-[240px]">
                        {renderHighlighted(contact.notes, highlightQuery)}
                      </div>
                    )}
                  </td>
                  <td className="py-3.5 px-5 align-middle whitespace-nowrap">
                    {contact.phone ? (
                      <div className="inline-flex items-center gap-2">
                        <a
                          href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                          className="font-mono tabular-nums text-[#1E3A5F] dark:text-[#60A5FA] hover:underline"
                        >
                          {contact.phone}
                        </a>
                        <button
                          type="button"
                          onClick={() => void handleCopy(contact.id, contact.phone)}
                          title="Copy phone number"
                          aria-label={`Copy phone number for ${contact.name || contact.company}`}
                          className="p-1 text-[#64748B] dark:text-[#94A3B8] hover:text-[#0F172A] dark:hover:text-[#F8FAFC] hover:bg-[#F1F5F9] dark:hover:bg-[#334155] rounded transition-colors cursor-pointer"
                        >
                          {copiedId === contact.id ? (
                            <Check className="w-3.5 h-3.5 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-3.5 h-3.5" aria-hidden="true" />
                          )}
                        </button>
                      </div>
                    ) : (
                      <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 align-middle text-[#334155] dark:text-[#CBD5E1]">
                    {renderHighlighted(contact.company, highlightQuery)}
                  </td>
                  <td className="py-3.5 px-5 align-middle text-[#334155] dark:text-[#CBD5E1]">
                    {contact.product ? (
                      <span className="line-clamp-2 max-w-[240px]">
                        {renderHighlighted(contact.product, highlightQuery)}
                      </span>
                    ) : (
                      <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                    )}
                  </td>
                  <td className="py-3.5 px-5 align-middle text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] whitespace-nowrap">
                    {formatFriendlyDate(contact.createdAt)}
                  </td>
                  <td className="py-3.5 px-5 align-middle text-right whitespace-nowrap">
                    {isConfirming ? (
                      <div className="inline-flex items-center gap-1.5">
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={async () => {
                            await onDelete(contact);
                            setConfirmDeleteId(null);
                          }}
                          className="px-2.5 py-1 text-xs font-medium text-white bg-[#DC2626] hover:bg-[#B91C1C] disabled:opacity-50 rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        >
                          {isDeleting ? 'Deleting...' : 'Confirm'}
                        </button>
                        <button
                          type="button"
                          disabled={isDeleting}
                          onClick={() => setConfirmDeleteId(null)}
                          className="px-2.5 py-1 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] hover:bg-[#F1F5F9] dark:hover:bg-[#334155] rounded-md transition-colors cursor-pointer whitespace-nowrap"
                        >
                          Cancel
                        </button>
                      </div>
                    ) : (
                      <div className="inline-flex items-center gap-1">
                        <button
                          type="button"
                          onClick={() => onEdit(contact)}
                          aria-label={`Edit ${contact.name || contact.company}`}
                          className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E3A5F] dark:hover:text-[#60A5FA] hover:bg-[#F1F5F9] dark:hover:bg-[#334155] rounded-lg transition-colors cursor-pointer"
                        >
                          <Pencil className="w-4 h-4" aria-hidden="true" />
                        </button>
                        <button
                          type="button"
                          onClick={() => setConfirmDeleteId(contact.id)}
                          aria-label={`Delete ${contact.name || contact.company}`}
                          className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] hover:bg-[#FEF2F2] dark:hover:bg-[#450A0A]/50 rounded-lg transition-colors cursor-pointer"
                        >
                          <Trash2 className="w-4 h-4" aria-hidden="true" />
                        </button>
                      </div>
                    )}
                  </td>
                </tr>
              );
            })}
          </tbody>
        </table>
      </div>

      {/* Mobile stacked list */}
      <ul className="md:hidden divide-y divide-[#E2E8F0] dark:divide-[#1E293B]">
        {contacts.map((contact, idx) => {
          const isConfirming = confirmDeleteId === contact.id;
          const isDeleting = deletingId === contact.id;

          return (
            <li
              key={contact.id}
              className="p-4 space-y-2.5 animate-row-in"
              style={{ animationDelay: `${Math.min(idx, 10) * 32}ms` }}
            >
              <div className="flex items-start justify-between gap-3">
                <div className="min-w-0">
                  <p className={contact.name ? 'font-medium text-[#0F172A] dark:text-[#F1F5F9] truncate' : 'text-[#94A3B8] dark:text-[#64748B] truncate'}>
                    {contact.name ? renderHighlighted(contact.name, highlightQuery) : 'Not listed'}
                  </p>
                  <p className="mt-0.5 text-sm text-[#475569] dark:text-[#94A3B8]">
                    {renderHighlighted(contact.company, highlightQuery)}
                  </p>
                  {contact.product && (
                    <p className="mt-1 text-xs text-[#334155] dark:text-[#CBD5E1]">
                      Selling: {renderHighlighted(contact.product, highlightQuery)}
                    </p>
                  )}
                </div>
                <span className="text-xs font-mono tabular-nums text-[#64748B] dark:text-[#94A3B8] shrink-0">
                  {formatFriendlyDate(contact.createdAt)}
                </span>
              </div>

              <div className="flex items-center justify-between gap-2 pt-1">
                {contact.phone ? (
                  <a
                    href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                    className="inline-flex items-center gap-1.5 text-sm font-mono tabular-nums text-[#1E3A5F] dark:text-[#60A5FA]"
                  >
                    <Phone className="w-3.5 h-3.5 shrink-0" aria-hidden="true" />
                    <span>{contact.phone}</span>
                  </a>
                ) : (
                  <span className="text-sm text-[#94A3B8] dark:text-[#64748B]">No phone listed</span>
                )}

                <div className="flex items-center gap-1">
                  {isConfirming ? (
                    <>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={async () => {
                          await onDelete(contact);
                          setConfirmDeleteId(null);
                        }}
                        className="px-2.5 py-1.5 text-xs font-medium text-white bg-[#DC2626] rounded-md whitespace-nowrap"
                      >
                        {isDeleting ? 'Deleting...' : 'Confirm'}
                      </button>
                      <button
                        type="button"
                        disabled={isDeleting}
                        onClick={() => setConfirmDeleteId(null)}
                        className="px-2.5 py-1.5 text-xs font-medium text-[#475569] dark:text-[#CBD5E1] bg-[#F1F5F9] dark:bg-[#1E293B] rounded-md whitespace-nowrap"
                      >
                        Cancel
                      </button>
                    </>
                  ) : (
                    <>
                      {contact.phone && (
                        <button
                          type="button"
                          onClick={() => void handleCopy(contact.id, contact.phone)}
                          aria-label={`Copy phone number for ${contact.name || contact.company}`}
                          className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg"
                        >
                          {copiedId === contact.id ? (
                            <Check className="w-4 h-4 text-[#15803D] dark:text-[#4ADE80]" aria-hidden="true" />
                          ) : (
                            <Copy className="w-4 h-4" aria-hidden="true" />
                          )}
                        </button>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(contact)}
                        aria-label={`Edit ${contact.name || contact.company}`}
                        className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:bg-[#F1F5F9] dark:hover:bg-[#1E293B] rounded-lg"
                      >
                        <Pencil className="w-4 h-4" aria-hidden="true" />
                      </button>
                      <button
                        type="button"
                        onClick={() => setConfirmDeleteId(contact.id)}
                        aria-label={`Delete ${contact.name || contact.company}`}
                        className="p-2 text-[#64748B] dark:text-[#94A3B8] hover:text-[#B91C1C] dark:hover:text-[#FCA5A5] rounded-lg"
                      >
                        <Trash2 className="w-4 h-4" aria-hidden="true" />
                      </button>
                    </>
                  )}
                </div>
              </div>

              {contact.notes && (
                <p className="text-xs text-[#64748B] dark:text-[#94A3B8] leading-relaxed">
                  {renderHighlighted(contact.notes, highlightQuery)}
                </p>
              )}
            </li>
          );
        })}
      </ul>
    </div>
  );
}
