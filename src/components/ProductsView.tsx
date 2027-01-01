import { useMemo, useState } from 'react';
import { ChevronRight, Pencil } from 'lucide-react';
import { buildProductGroups, type ProductGroup } from '../lib/products';
import {
  buildSearchIndex,
  searchIndexedContacts,
  type SearchScope,
} from '../lib/search';
import type { OemContact } from '../lib/validation';

interface ProductsViewProps {
  contacts: OemContact[];
  searchQuery: string;
  searchScope: SearchScope;
  onEdit: (contact: OemContact) => void;
  onFilterByProduct: (productName: string) => void;
}

export function ProductsView({
  contacts,
  searchQuery,
  searchScope,
  onEdit,
  onFilterByProduct,
}: ProductsViewProps) {
  const [expanded, setExpanded] = useState<Record<string, boolean>>({});
  const searchIndex = useMemo(() => buildSearchIndex(contacts), [contacts]);

  const groups: ProductGroup[] = useMemo(() => {
    const matchedContacts = searchQuery.trim()
      ? searchIndexedContacts(searchIndex, searchQuery, searchScope, '', '').map(
          (m) => m.contact,
        )
      : contacts;

    return buildProductGroups(matchedContacts);
  }, [contacts, searchIndex, searchQuery, searchScope]);

  if (groups.length === 0) {
    return (
      <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl px-6 py-12 text-center animate-fade-up">
        <p className="font-display text-base font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
          No matching products
        </p>
        <p className="mt-1.5 text-sm text-[#64748B] dark:text-[#94A3B8]">
          Try searching by a different product, company name, or OEM name.
        </p>
      </div>
    );
  }

  return (
    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl divide-y divide-[#E2E8F0] dark:divide-[#1E293B] overflow-hidden animate-view-in">
      {groups.map((group, idx) => {
        const isOpen = expanded[group.name] ?? groups.length <= 4;
        return (
          <div
            key={group.name}
            className="animate-row-in"
            style={{ animationDelay: `${Math.min(idx, 10) * 28}ms` }}
          >
            <div className="px-5 py-4 flex items-center justify-between gap-4 hover:bg-[#F8FAFC] dark:hover:bg-[#1E293B]/60 transition-colors">
              <button
                type="button"
                onClick={() =>
                  setExpanded((prev) => ({
                    ...prev,
                    [group.name]: !isOpen,
                  }))
                }
                className="flex-1 min-w-0 flex items-center gap-3 text-left cursor-pointer"
              >
                <ChevronRight
                  className={`w-4 h-4 text-[#64748B] dark:text-[#94A3B8] shrink-0 transition-transform duration-150 ${
                    isOpen ? 'rotate-90' : ''
                  }`}
                  aria-hidden="true"
                />
                <div className="min-w-0">
                  <p className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC] truncate">
                    {group.name}
                  </p>
                  <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8] truncate">
                    <span className="font-mono tabular-nums">{group.contacts.length}</span>{' '}
                    {group.contacts.length === 1 ? 'OEM' : 'OEMs'}
                    {group.companies.length > 0 && (
                      <>
                        <span className="mx-1.5 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                          ·
                        </span>
                        {group.companies.slice(0, 4).join(', ')}
                        {group.companies.length > 4 ? ` +${group.companies.length - 4} more` : ''}
                      </>
                    )}
                  </p>
                </div>
              </button>

              <button
                type="button"
                onClick={() => onFilterByProduct(group.name)}
                className="text-xs font-medium text-[#1E3A5F] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
              >
                Open in search
              </button>
            </div>

            {isOpen && (
              <div className="border-t border-[#E2E8F0] dark:border-[#1E293B] bg-[#F8FAFC]/70 dark:bg-[#0B1120]/60 divide-y divide-[#E2E8F0] dark:divide-[#1E293B] animate-fade-in">
                {group.contacts.map((contact) => (
                  <div
                    key={`${group.name}-${contact.id}`}
                    className="pl-12 pr-5 py-3 flex flex-col sm:flex-row sm:items-center sm:justify-between gap-2 text-sm"
                  >
                    <div className="min-w-0">
                      <span className="font-medium text-[#0F172A] dark:text-[#F1F5F9]">
                        {contact.company}
                      </span>
                      <span className="mx-2 text-[#CBD5E1] dark:text-[#334155]" aria-hidden="true">
                        ·
                      </span>
                      <span className={contact.name ? 'text-[#334155] dark:text-[#CBD5E1]' : 'text-[#94A3B8] dark:text-[#64748B]'}>
                        {contact.name || 'Not listed'}
                      </span>
                    </div>
                    <div className="flex items-center gap-4 shrink-0">
                      {contact.phone ? (
                        <a
                          href={`tel:${contact.phone.replace(/[^0-9+]/g, '')}`}
                          className="font-mono tabular-nums text-[#1E3A5F] dark:text-[#60A5FA] hover:underline"
                        >
                          {contact.phone}
                        </a>
                      ) : (
                        <span className="text-[#94A3B8] dark:text-[#64748B]">—</span>
                      )}
                      <button
                        type="button"
                        onClick={() => onEdit(contact)}
                        aria-label={`Edit ${contact.name || contact.company}`}
                        className="p-1.5 text-[#64748B] dark:text-[#94A3B8] hover:text-[#1E3A5F] dark:hover:text-[#60A5FA] hover:bg-white dark:hover:bg-[#1E293B] rounded-md transition-colors cursor-pointer"
                      >
                        <Pencil className="w-3.5 h-3.5" aria-hidden="true" />
                      </button>
                    </div>
                  </div>
                ))}
              </div>
            )}
          </div>
        );
      })}
    </div>
  );
}
