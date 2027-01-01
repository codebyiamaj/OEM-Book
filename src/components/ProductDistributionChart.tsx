import type { ProductGroup } from '../lib/products';

interface ProductDistributionChartProps {
  groups: ProductGroup[];
  onSelectProduct: (productName: string) => void;
  onBrowseAll: () => void;
}

const BAR_GRADIENTS = [
  'bg-gradient-to-r from-[#1E3A5F] to-[#3B6998] dark:from-[#3B82F6] dark:to-[#60A5FA]',
  'bg-gradient-to-r from-[#244773] to-[#4A7CAE] dark:from-[#2563EB] dark:to-[#38BDF8]',
  'bg-gradient-to-r from-[#1D4E5F] to-[#3A7D8F] dark:from-[#0284C7] dark:to-[#38BDF8]',
  'bg-gradient-to-r from-[#2A4365] to-[#527196] dark:from-[#4F46E5] dark:to-[#818CF8]',
];

export function ProductDistributionChart({
  groups,
  onSelectProduct,
  onBrowseAll,
}: ProductDistributionChartProps) {
  const topGroups = [...groups]
    .sort((a, b) => b.contacts.length - a.contacts.length || a.name.localeCompare(b.name))
    .slice(0, 8);

  if (topGroups.length === 0) return null;
  const maxCount = Math.max(1, ...topGroups.map((g) => g.contacts.length));

  return (
    <div className="bg-white dark:bg-[#111827] border border-[#E2E8F0] dark:border-[#1E293B] rounded-xl p-5 sm:p-6 animate-fade-up">
      <div className="flex items-center justify-between gap-4">
        <div>
          <h2 className="font-display text-sm font-semibold text-[#0F172A] dark:text-[#F8FAFC]">
            OEM coverage by product
          </h2>
          <p className="mt-0.5 text-xs text-[#64748B] dark:text-[#94A3B8]">
            Select any bar to view matching OEM contacts immediately.
          </p>
        </div>
        <button
          type="button"
          onClick={onBrowseAll}
          className="text-xs font-medium text-[#1E3A5F] dark:text-[#60A5FA] hover:underline whitespace-nowrap shrink-0 cursor-pointer"
        >
          View all {groups.length}
        </button>
      </div>

      <div className="mt-5 space-y-3">
        {topGroups.map((group, idx) => {
          const pct = Math.max(8, Math.round((group.contacts.length / maxCount) * 100));
          const gradient = BAR_GRADIENTS[idx % BAR_GRADIENTS.length];
          return (
            <button
              key={group.name}
              type="button"
              onClick={() => onSelectProduct(group.name)}
              className="group w-full grid grid-cols-12 items-center gap-3 text-left cursor-pointer transition-transform duration-150 hover:translate-x-0.5 active:scale-[0.995]"
            >
              <span className="col-span-4 sm:col-span-3 text-xs font-medium text-[#334155] dark:text-[#CBD5E1] group-hover:text-[#1E3A5F] dark:group-hover:text-[#60A5FA] truncate transition-colors">
                {group.name}
              </span>
              <div className="col-span-6 sm:col-span-8 h-6 bg-[#F1F5F9] dark:bg-[#1E293B] rounded-md overflow-hidden p-0.5">
                <div
                  className={`h-full rounded-sm ${gradient} animate-bar-grow group-hover:brightness-110 transition-all duration-150`}
                  style={{
                    width: `${pct}%`,
                    animationDelay: `${idx * 50}ms`,
                  }}
                />
              </div>
              <span className="col-span-2 sm:col-span-1 text-right text-xs font-mono tabular-nums font-medium text-[#0F172A] dark:text-[#F1F5F9] group-hover:text-[#1E3A5F] dark:group-hover:text-[#60A5FA] transition-colors">
                {group.contacts.length}
              </span>
            </button>
          );
        })}
      </div>
    </div>
  );
}
