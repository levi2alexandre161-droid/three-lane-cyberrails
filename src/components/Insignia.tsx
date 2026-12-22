import { useQuery } from "@tanstack/react-query";
import { CREATOR_UID } from "@/game/creator";
import { ownerInsignia, publicInsignia, type Insignia } from "@/lib/insignias";

export function InsigniaIcon({ item }: { item: Insignia }) {
  return <span
    title={item.name}
    aria-label={item.name}
    className={item.id === "dono" ? "rounded-full bg-amber-400/15 px-1 font-bold" : "font-bold"}
    style={{ color: item.color, textShadow: item.glow ? `0 0 8px ${item.color}` : undefined }}
  >{item.icon}</span>;
}

export function PlayerInsignia({ uid }: { uid: string }) {
  const { data } = useQuery({
    queryKey: ["insignia", uid],
    queryFn: async () => (await publicInsignia(uid)) ?? null,
    enabled: uid !== CREATOR_UID,
    staleTime: 30000,
  });
  const item = uid === CREATOR_UID ? ownerInsignia : data;
  return item ? <InsigniaIcon item={item} /> : null;
}
