import { rankColor } from "@/game/rank";
import type { Database } from "@/integrations/supabase/types";

export type BadgeKind = Database["public"]["Enums"]["badge_kind"];

export const BADGE_INFO: Record<BadgeKind, { label: string; title: string }> = {
  verified: { label: "Verificado", title: "Jogador Verificado" },
  creator: { label: "Content Creator", title: "Criador de Conteúdo" },
  admin: { label: "Admin", title: "Administrador" },
};
export const BADGE_ORDER: BadgeKind[] = ["admin", "creator", "verified"];

export function BadgeIcon({ kind, className = "size-5" }: { kind: BadgeKind; className?: string }) {
  const label = BADGE_INFO[kind].label;
  if (kind === "verified") {
    // blue seal with a check
    return (
      <svg viewBox="0 0 24 24" className={className} role="img" aria-label={label}>
        <path
          fill="#3b82f6"
          d="M12 1.5l2.3 1.9 3-.2 1 2.8 2.6 1.5-.7 2.9 1.3 2.7-2.1 2.1-.2 3-2.9.7-1.9 2.3-2.4-1.7-2.4 1.7-1.9-2.3-2.9-.7-.2-3L2.5 13l1.3-2.7-.7-2.9L5.7 6l1-2.8 3 .2z"
        />
        <path
          d="M7.8 12.3l2.8 2.8 5.6-6"
          fill="none"
          stroke="#fff"
          strokeWidth="2.2"
          strokeLinecap="round"
          strokeLinejoin="round"
        />
      </svg>
    );
  }
  if (kind === "creator") {
    // gold medal with a star
    return (
      <svg viewBox="0 0 24 24" className={className} role="img" aria-label={label}>
        <path d="M7 1.5h4l1.5 6h-4zM17 1.5h-4l-1.5 6h4z" fill="#7c3aed" />
        <circle cx="12" cy="14.5" r="8" fill="#f59e0b" />
        <circle cx="12" cy="14.5" r="6.3" fill="#fcd34d" />
        <path
          d="M12 10l1.4 2.9 3.1.4-2.3 2.2.6 3.1-2.8-1.5-2.8 1.5.6-3.1-2.3-2.2 3.1-.4z"
          fill="#b45309"
        />
      </svg>
    );
  }
  // ruby coin with a red diamond
  return (
    <svg viewBox="0 0 24 24" className={className} role="img" aria-label={label}>
      <circle cx="12" cy="12" r="10.5" fill="#7f1d1d" />
      <circle cx="12" cy="12" r="9" fill="#e11d48" />
      <circle cx="12" cy="12" r="9" fill="none" stroke="#fda4af" strokeWidth="0.8" />
      <path d="M8.5 7.5h7L18 11l-6 7-6-7z" fill="#fff1f2" />
      <path d="M8.5 7.5h7L18 11H6z" fill="#fecdd3" />
      <path d="M6 11h12l-6 7z" fill="#dc2626" />
      <path d="M10 11l2 7 2-7z" fill="#f87171" />
    </svg>
  );
}

// TOP 1..TOP 10 tag: outlined, glowing pill in the colour of the position. Nothing outside the top 10.
export function RankTag({ rank, className = "" }: { rank?: number | null; className?: string }) {
  const color = rankColor(rank);
  if (!color) return null;
  return (
    <span
      data-testid="rank-tag"
      className={`shrink-0 rounded-full border-2 px-2 py-0.5 font-display text-[11px] font-bold uppercase leading-none tracking-wider ${rank === 1 ? "animate-pulse" : ""} ${className}`}
      style={{
        borderColor: color,
        color,
        background: "rgba(10, 8, 24, 0.85)",
        textShadow: `0 0 6px ${color}`,
        boxShadow:
          rank === 1 ? `0 0 18px ${color}, inset 0 0 8px ${color}66` : `0 0 9px ${color}99`,
      }}
    >
      TOP {rank}
    </span>
  );
}

export function PlayerName({
  name,
  badges,
  rank,
  showTitle = true,
  className = "",
}: {
  name: string;
  badges: BadgeKind[];
  /** Ranking position; a tag is shown for the top 10. */
  rank?: number | null;
  showTitle?: boolean;
  className?: string;
}) {
  const sorted = BADGE_ORDER.filter((b) => badges.includes(b));
  const top = sorted[0];
  return (
    <span className={`inline-flex min-w-0 flex-wrap items-center gap-x-1.5 gap-y-0.5 ${className}`}>
      <span className="truncate font-semibold">{name}</span>
      <RankTag rank={rank ?? null} />
      {sorted.map((b) => (
        <span key={b} title={BADGE_INFO[b].label} className="shrink-0">
          <BadgeIcon kind={b} />
        </span>
      ))}
      {showTitle && top ? (
        <span
          className={`shrink-0 rounded-full border px-2 py-0.5 text-[10px] font-semibold uppercase tracking-wider ${
            top === "admin"
              ? "border-ruby/60 text-ruby"
              : top === "creator"
                ? "border-gold/60 text-gold"
                : "border-azure/60 text-azure"
          }`}
        >
          {BADGE_INFO[top].title}
        </span>
      ) : null}
    </span>
  );
}

export function CoinIcon({ className = "size-5" }: { className?: string }) {
  return (
    <svg viewBox="0 0 24 24" className={className} aria-hidden="true">
      <circle cx="12" cy="12" r="10.5" fill="#b45309" />
      <circle cx="12" cy="12" r="8.8" fill="#fbbf24" />
      <path
        d="M12 6.5l1.6 3.4 3.7.5-2.7 2.6.7 3.7-3.3-1.8-3.3 1.8.7-3.7-2.7-2.6 3.7-.5z"
        fill="#fef3c7"
      />
    </svg>
  );
}
