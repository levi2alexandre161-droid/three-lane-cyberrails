import { ownsCape } from "../_shared/capes.ts";
import { fields, requireThat, store, unpack, type Tx } from "./storage.ts";

type Gear = {
  skin: string;
  cape: string | null;
  trail: string | null;
  star: string | null;
};
type Preset = { id: number; name: string; gear: Gear };

export async function appearancePresets(tx: Tx, uid: string, action: string, input: Record<string, unknown>) {
  requireThat(uid, 403);
  const { profile } = store(tx);
  const row = await profile(uid);
  const values = unpack(row.original_fields);
  const saved: Preset[] = Array.isArray(values.appearance_presets) ? values.appearance_presets : [];
  if (action === "appearance.list") return saved;
  const slot = input.slot;
  requireThat(typeof slot === "number" && Number.isInteger(slot) && slot >= 1 && slot <= 3);
  if (action === "appearance.apply") {
    const item = saved.find(entry => entry.id === slot);
    requireThat(item, 404);
    const { skin, cape, trail, star } = item.gear;
    requireThat(
      (skin === "corredor" || row.owned_skins?.includes(skin)) &&
      (cape === null || ownsCape(row.owned_capes ?? [], cape)) &&
      (trail === null || ["money", "natal", "alvinegra"].includes(trail) || row.owned_trails?.includes(trail)) &&
      (star === null || values.owned_stars?.includes(star)),
      409, "Algum item desta combinação deixou de estar disponível.",
    );
    const patch = { equipped_skin: skin, equipped_cape: cape, equipped_trail: trail };
    await tx`update cyberrails_game.profiles
      set ${tx({ ...patch, original_fields: tx.json({ ...row.original_fields, ...fields({ ...patch, equipped_star: star }) }) })}
      where uid=${uid}`;
    await tx`update cyberrails_game.ranking set equipped_skin=${skin},
      original_fields=original_fields || ${tx.json(fields({ equipped_skin: skin }))} where uid=${uid}`;
    return { ok: true };
  }

  requireThat(action === "appearance.save" || action === "appearance.delete", 404);
  const next = saved.filter(item => item.id !== slot);
  if (action === "appearance.save") {
    const name = typeof input.name === "string" ? input.name.trim().normalize("NFC") : "";
    requireThat(name.length >= 1 && name.length <= 24 && !/[\p{C}]/u.test(name), 400, "Use um nome com 1 a 24 caracteres.");
    next.push({
      id: slot, name,
      gear: {
        skin: row.equipped_skin || "corredor",
        cape: row.equipped_cape ?? null,
        trail: row.equipped_trail ?? null,
        star: values.equipped_star ?? null,
      },
    });
  }
  next.sort((a, b) => a.id - b.id);
  await tx`update cyberrails_game.profiles
    set original_fields=original_fields || ${tx.json(fields({ appearance_presets: next }))} where uid=${uid}`;
  return next;
}
