export function LogoMark({ className = "size-9" }: { className?: string }) {
  return (
    <svg viewBox="0 0 64 64" className={className} aria-hidden="true">
      <defs>
        <linearGradient id="nr-g" x1="0" y1="0" x2="1" y2="1">
          <stop offset="0" stopColor="#8b5cf6" />
          <stop offset="1" stopColor="#3b82f6" />
        </linearGradient>
      </defs>
      <rect width="64" height="64" rx="15" fill="#0b0920" />
      <path
        d="M22 54 28 10M42 54 36 10"
        stroke="url(#nr-g)"
        strokeWidth="5"
        strokeLinecap="round"
      />
      <path
        d="M23 44h18M25 31h14M27 19h10"
        stroke="#fbbf24"
        strokeWidth="4"
        strokeLinecap="round"
      />
    </svg>
  );
}

export function Logo() {
  return (
    <span className="inline-flex items-center gap-2">
      <LogoMark />
      <span className="font-display text-xl font-bold tracking-wide">
        CYBER <span className="text-brand">RAILS</span>
      </span>
    </span>
  );
}
