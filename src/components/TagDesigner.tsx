export type TagSymbol = "escudo" | "estrela" | "raio" | "coroa" | "fogo" | "diamante";
export type TagModel = "selo" | "faixa" | "contorno";
export type TagDraft = {
  name: string;
  color: string;
  symbol: TagSymbol;
  model: TagModel;
};
export const paths: Record<TagSymbol, string> = {
  escudo: "M12 2 21 6v6c0 5-4 8-9 10C7 20 3 17 3 12V6z",
  estrela: "m12 2 3 6 7 1-5 5 1 7-6-3-6 3 1-7-5-5 7-1z",
  raio: "M13 2 4 14h7l-1 8 10-13h-7z",
  coroa: "m2 7 5 5 5-9 5 9 5-5-2 13H4z",
  fogo: "M13 2c2 7 8 9 7 15-1 4-5 6-9 5-8-1-10-9-4-15 0 5 3 6 3 6 3-4 3-7 3-11z",
  diamante: "M7 3h10l6 7-11 12L1 10z",
};
export function TagPreview({ tag }: { tag: TagDraft }) {
  return (
    <span
      style={{
        maxWidth: "100%",
        overflowWrap: "anywhere",
        display: "inline-flex",
        alignItems: "center",
        gap: 6,
        padding: "4px 9px",
        borderRadius: tag.model === "selo" ? 16 : 4,
        border: "1px solid " + tag.color,
        color: tag.color,
        background: tag.model === "faixa" ? tag.color + "26" : "transparent",
      }}
    >
      <svg
        width="18"
        height="18"
        viewBox="0 0 24 24"
        aria-hidden="true"
        fill={tag.model === "contorno" ? "none" : tag.color}
        stroke={tag.color}
        strokeWidth="1.5"
      >
        <path d={paths[tag.symbol]} />
      </svg>
      {tag.name || "Prévia"}
    </span>
  );
}

export function TagDesigner({
  draft,
  onChange,
}: {
  draft: Partial<TagDraft>;
  onChange: (d: Partial<TagDraft> | null) => void;
}) {
  return (
    <div className="flex flex-wrap gap-2">
      <select
        className="rounded-lg bg-background p-2"
        aria-label="Símbolo"
        value={draft.symbol ?? ""}
        onChange={(e) =>
          onChange(
            e.target.value
              ? { symbol: e.target.value as TagSymbol, model: draft.model ?? "selo" }
              : null,
          )
        }
      >
        <option value="">Ícone livre</option>
        {Object.keys(paths).map((k) => (
          <option key={k}>{k}</option>
        ))}
      </select>
      {draft.symbol && (
        <select
          className="rounded-lg bg-background p-2"
          aria-label="Modelo"
          value={draft.model}
          onChange={(e) => onChange({ model: e.target.value as TagModel })}
        >
          {["selo", "faixa", "contorno"].map((k) => (
            <option key={k}>{k}</option>
          ))}
        </select>
      )}
    </div>
  );
}
