import {TagPreview} from "./TagDesigner";
import { useQuery } from "@tanstack/react-query";
import { publicInsignia, type Insignia } from "@/lib/insignias";

export function InsigniaIcon({ item }: { item: Insignia }) {
  if(item.symbol&&item.model)return <TagPreview tag={{...item,symbol:item.symbol,model:item.model}}/>;
  return <span
    title={item.name}
    aria-label={item.name}
    className={item.id === "dono" ? "rounded-full bg-amber-400/15 px-1 font-bold" : "font-bold"}
    style={{ color: item.color, textShadow: item.glow ? `0 0 8px ${item.color}` : undefined }}
  >{item.icon}</span>;
}

export function usePlayerInsignia(uid: string | undefined) {
  return useQuery({
    queryKey: ["insignia", uid],
    queryFn: async () => uid ? (await publicInsignia(uid)) ?? null : null,
    enabled: !!uid,
    staleTime: 30000,
  });
}

export function PlayerInsignia({ uid, showName = false }: { uid: string; showName?: boolean }) {
  const { data: item } = usePlayerInsignia(uid);
  return item ? <span className="inline-flex min-w-0 items-center gap-1 text-[10px] font-semibold" style={{ color: item.color }}>
    <InsigniaIcon item={item} />{showName && !item.symbol && <span className="truncate">{item.name}</span>}
  </span> : null;
}
