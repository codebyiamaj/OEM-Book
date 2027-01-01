interface BrandMarkProps {
  size?: 'sm' | 'md' | 'lg';
  animated?: boolean;
  className?: string;
}

const SIZE_MAP = {
  sm: 24,
  md: 28,
  lg: 44,
} as const;

export function BrandMark({ size = 'md', animated = false, className = '' }: BrandMarkProps) {
  const px = SIZE_MAP[size];

  return (
    <svg
      width={px}
      height={px}
      viewBox="0 0 40 40"
      fill="none"
      aria-hidden="true"
      className={`shrink-0 brand-mark ${animated ? 'animate-logo-float' : ''} ${className}`}
    >
      <defs>
        <linearGradient id="oembook-tile-light" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#1E3A5F" />
          <stop offset="100%" stopColor="#2F5D8C" />
        </linearGradient>
        <linearGradient id="oembook-tile-dark" x1="0" y1="0" x2="40" y2="40" gradientUnits="userSpaceOnUse">
          <stop offset="0%" stopColor="#2563EB" />
          <stop offset="100%" stopColor="#0EA5E9" />
        </linearGradient>
      </defs>

      {/* Outer tile */}
      <rect
        x="2"
        y="2"
        width="36"
        height="36"
        rx="10"
        className="fill-[url(#oembook-tile-light)] dark:fill-[url(#oembook-tile-dark)]"
      />

      {/* Inner subtle contact book frame */}
      <rect
        x="8"
        y="8"
        width="24"
        height="24"
        rx="4"
        className="stroke-white/25"
        strokeWidth="1.25"
      />

      {/* Book spine / tab marks */}
      <line x1="13" y1="8.5" x2="13" y2="31.5" className="stroke-white/40" strokeWidth="1.5" />
      <rect x="6.5" y="13" width="3" height="2.6" rx="1.3" className="fill-white/85" />
      <rect x="6.5" y="18.7" width="3" height="2.6" rx="1.3" className="fill-white/85" />
      <rect x="6.5" y="24.4" width="3" height="2.6" rx="1.3" className="fill-white/85" />

      {/* Contact emblem (head + shoulders) */}
      <circle cx="22.5" cy="16.2" r="3.1" className="fill-white brand-mark-node" />
      <path
        d="M17.4 24.4C17.4 21.8 19.7 20.1 22.5 20.1C25.3 20.1 27.6 21.8 27.6 24.4"
        stroke="white"
        strokeWidth="2.3"
        strokeLinecap="round"
        className="brand-mark-arc"
      />

      {/* Directory index line underneath */}
      <rect
        x="17.5"
        y="27"
        width="10"
        height="1.9"
        rx="0.95"
        className="fill-white/65 brand-mark-line"
      />
    </svg>
  );
}
