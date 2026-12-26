import { hybridEnabled, hybridRequest, watchHybrid } from "@/lib/hybrid-backend";

import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDocs, limit, onSnapshot, orderBy,
  query, runTransaction, serverTimestamp, setDoc, writeBatch } from "firebase/firestore";
import { useEffect, useState } from "react";
import { SKIN_CATALOG } from "@/game/catalog";
import { CHRISTMAS_CAPES, CHRISTMAS_SKINS } from "@/game/christmas";
import { PREMIUM_TRAILS } from "@/game/season";
import { GameError } from "./api";
import { db } from "./firebase";

export const promoterSkins = SKIN_CATALOG.filter(skin =>
  skin.purchasable || CHRISTMAS_SKINS.some(item => item.id === skin.id && item.tokens > 0));

export function usePromoter(uid?: string) {
  const [role, setRole] = useState<{ uid: string; active: boolean }>();
  useEffect(() => {
    if (!uid) return;
    if (hybridEnabled) return watchHybrid<boolean>("promoter.mine", active => setRole({ uid, active }), () => setRole({ uid, active: false }), uid, 30000);
    return onSnapshot(doc(db(), "promoters", uid), snap => setRole({ uid, active: snap.data()?.["isAdmin"] === true }),
      () => setRole({ uid, active: false }));
  }, [uid]);
  return role?.uid === uid && role?.active === true;
}

export async function setPromoter(uid: string, enabled: boolean, badge: boolean) {
  if (hybridEnabled) return hybridRequest<void>("owner.promoter", { uid, enabled, badge });
  const batch = writeBatch(db());
  batch.set(doc(db(), "promoters", uid), { isAdmin: enabled });
  batch.set(doc(db(), "player_badges", uid), { badges: enabled && badge ? arrayUnion("divulgador") : arrayRemove("divulgador") }, { merge: true });
  if (!enabled) batch.delete(doc(db(), "promoter_live", uid));
  await batch.commit();
}

export type PackKind = "skin" | "cape" | "trail";
export const packItems = [
  ...promoterSkins.map(item => ({ ...item, kind: "skin" as const })),
  ...CHRISTMAS_CAPES.map(item => ({ ...item, kind: "cape" as const })),
  ...PREMIUM_TRAILS.map(item => ({ ...item, kind: "trail" as const })),
];

export async function createPromoterCode(uid: string, raw: string, items: string[], maxUses: number) {
  const code = raw.trim().toUpperCase();
  if (!/^[A-Z0-9_-]{3,40}$/.test(code)) throw new GameError("Use de 3 a 40 letras, números, hífens ou sublinhados.");
  if (!Number.isInteger(maxUses) || maxUses < 1 || maxUses > 50) throw new GameError("O limite deve estar entre 1 e 50 resgates.");
  const matches = packItems.filter(item => items.includes(`${item.kind}:${item.id}`));
  if (matches.length !== items.length || items.length < 1 || items.length > 3) throw new GameError("Selecione de 1 a 3 itens válidos.");
  const ids = (kind: PackKind) => matches.filter(item => item.kind === kind).map(item => item.id);
  if (hybridEnabled) return hybridRequest<void>("promoter.code", { code, items, maxUses }, uid);
  const day = Math.floor((Date.now() - 3 * 3600000) / 86400000);
  const codeRef = doc(db(), "codes", code);
  const quotaRef = doc(db(), "promoter_code_quotas", uid);
  await runTransaction(db(), async tx => {
    if ((await tx.get(codeRef)).exists()) throw new GameError("Já existe um código com esse nome.");
    const quota = (await tx.get(quotaRef)).data();
    const count = quota?.["day"] === day ? Number(quota["count"]) + 1 : 1;
    if (count > 10) throw new GameError("Você já criou 10 códigos hoje. Seu limite será renovado à meia-noite, no horário de Brasília.");
    tx.set(quotaRef, { day, count, code, at: serverTimestamp() });
    tx.set(codeRef, { created_by: uid, created_at: serverTimestamp(), reward_coins: 0,
      reward_skin: null, reward_map: null, reward_skins: ids("skin"), reward_capes: ids("cape"),
      reward_trails: ids("trail"), uses: 0, active: true, max_uses: maxUses, expires_at: null });
    tx.set(doc(db(), "promoter_code_audit", code), { uid, at: serverTimestamp() });
  });
}

export async function promoterCodeLog() {
  if (hybridEnabled) return hybridRequest<{code:string;uid:string;at:string}[]>("owner.audit").then(rows => rows.map(row => ({ ...row, at: new Date(row.at) })));
  const snap = await getDocs(query(collection(db(), "promoter_code_audit"), orderBy("at", "desc"), limit(50)));
  return snap.docs.map(row => ({ code: row.id, uid: String(row.data()["uid"]), at: row.data()["at"]?.toDate?.() as Date | undefined }));
}

export function publishPromoterLive(uid: string, name: string, message: string) {
  const text = message.trim();
  if (!text || text.length > 100) throw new GameError("Informe um aviso de até 100 caracteres.");
  if (hybridEnabled) return hybridRequest<void>("promoter.live", { message: text }, uid);
  return setDoc(doc(db(), "promoter_live", uid), { name, message: text, at: serverTimestamp() });
}
export const clearPromoterLive = (uid: string) => hybridEnabled ? hybridRequest<void>("promoter.clear", {}, uid) : deleteDoc(doc(db(), "promoter_live", uid));
