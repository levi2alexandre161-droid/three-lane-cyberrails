import { arrayRemove, arrayUnion, collection, deleteDoc, doc, getDoc, getDocs, setDoc } from "firebase/firestore";
import { CREATOR_UID } from "@/game/creator";
import { CHRISTMAS_BADGES } from "@/game/christmas";
import { db } from "./firebase";

export interface Insignia {
  id: string;
  name: string;
  icon: string;
  color: string;
  glow: boolean;
}

export const ownerInsignia = { id: "dono", name: "CRIADOR / DONO", icon: "👑", color: "#ffda76", glow: true };
export const legacyInsignias: Insignia[] = [
  { id: "verified", name: "Verificado", icon: "✓", color: "#75d9ff", glow: false },
  { id: "creator", name: "Criador", icon: "◆", color: "#ffd36a", glow: true },
  { id: "admin", name: "Admin", icon: "✦", color: "#ff6b8e", glow: false },
  { id: "divulgador", name: "DIVULGADOR", icon: "🎥", color: "#9dd9ff", glow: true },
];

const grants = (uid: string) => doc(db(), "player_badges", uid);
const definitions = () => collection(db(), "badge_definitions");

export async function insigniaCatalog(): Promise<Insignia[]> {
  const snap = await getDocs(definitions());
  return [...CHRISTMAS_BADGES, ...legacyInsignias, ...snap.docs.map(d => ({ ...d.data(), id: d.id }) as Insignia)];
}

export async function insigniaGrants(uid: string): Promise<string[]> {
  const value = (await getDoc(grants(uid))).data()?.["badges"];
  return Array.isArray(value) ? value.filter((item): item is string => typeof item === "string") : [];
}

export async function publicInsignia(uid: string): Promise<Insignia | undefined> {
  const display = (await getDoc(doc(db(), "badge_display", uid))).data();
  const id = display?.["equipped"];
  if (uid === CREATOR_UID && !display) return ownerInsignia;
  if (uid === CREATOR_UID && id === "dono") return ownerInsignia;
  if (typeof id !== "string") return undefined;
  const holiday = CHRISTMAS_BADGES.find(item => item.id === id);
  if (holiday && display?.["purchased"] === true) return holiday;
  if (!(await insigniaGrants(uid)).includes(id)) return undefined;
  if (holiday) return holiday;
  const legacy = legacyInsignias.find(item => item.id === id);
  if (legacy) return legacy;
  const custom = (await getDoc(doc(definitions(), id))).data();
  return custom ? { ...custom, id } as Insignia : undefined;
}

export function saveInsignia({ id, name, icon, color, glow }: Insignia) {
  return setDoc(doc(definitions(), id), { name: name.trim(), icon: icon.trim(), color, glow });
}

export function deleteInsignia(id: string) { return deleteDoc(doc(definitions(), id)); }

export function grantInsignia(uid: string, id: string, grant: boolean) {
  return setDoc(grants(uid), { badges: grant ? arrayUnion(id) : arrayRemove(id) }, { merge: true });
}
