import { fields, requireThat, store, unpack, type Tx } from "./storage.ts";

const cooldownMs = 24 * 60 * 60 * 1000;

export async function changePlayerName(tx: Tx, uid: string, input: Record<string, unknown>) {
  const name = typeof input.name === "string" ? input.name.normalize("NFKC").trim().replace(/ +/g, " ") : "";
  requireThat([...name].length >= 3 && [...name].length <= 20 &&
    /^[\p{L}\p{N}][\p{L}\p{M}\p{N} _-]*$/u.test(name), 400,
  "Use de 3 a 20 caracteres, com letras, números, espaços, hífen ou sublinhado.");
  requireThat(!/^(?:admin|moderador|equipe|criador|dono|cyber[ _-]*rails)(?:$|[ _-])/i.test(name), 400,
    "Escolha um apelido que não pareça um cargo oficial.");

  const { lock, profile } = store(tx);
  const row = await profile(uid);
  if (row.display_name === name) return { name };
  const previousChange = Date.parse(unpack(row.original_fields).nickname_changed_at ?? "");
  requireThat(!Number.isFinite(previousChange) || Date.now() - previousChange >= cooldownMs, 409,
    "Você pode mudar seu apelido uma vez a cada 24 horas.");
  await lock("nickname:" + name.toLowerCase());
  const conflict = await tx`select uid from cyberrails_game.profiles
    where uid <> ${uid} and lower(display_name) = lower(${name}::text) limit 1`;
  requireThat(!conflict.length, 409, "Esse apelido já está em uso.");
  const patch = { display_name: name };
  await tx`update cyberrails_game.profiles set display_name=${name},
    original_fields=original_fields || ${tx.json(fields({ ...patch, nickname_changed_at: new Date() }))}
    where uid=${uid}`;
  await tx`update cyberrails_game.ranking set display_name=${name},
    original_fields=original_fields || ${tx.json(fields(patch))} where uid=${uid}`;
  await tx`update cyberrails_game.social_profiles
    set original_fields=original_fields || ${tx.json(fields({ name }))} where id=${uid}`;
  await tx`delete from cyberrails_game.ranking_cache where id='hybrid_global' or id like 'run-archive:%'`;
  return { name };
}
