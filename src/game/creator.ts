export const CREATOR_UID = "ZA1beawdjWWozW9QTCtb8raS5YI2";
export const CREATOR_EMAIL = "levi2alexandre161@gmail.com";
export type CreatorOptions = { immortal: boolean; collect: boolean; noRank: boolean; cleanHud: boolean };
const key = "cyberrails.creator.options";
const defaults: CreatorOptions = { immortal: false, collect: false, noRank: false, cleanHud: false };
export function isCreator(user: { id: string; email: string | null; emailVerified?: boolean } | null | undefined) {
  return user?.id === CREATOR_UID && user.emailVerified === true && user.email?.toLowerCase() === CREATOR_EMAIL;
}
export function creatorOptions(): CreatorOptions {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "{}");
    return { immortal: data.immortal === true, collect: data.collect === true, noRank: data.noRank === true, cleanHud: data.cleanHud === true };
  } catch { return { ...defaults }; }
}
export function saveCreatorOptions(options: CreatorOptions) { localStorage.setItem(key, JSON.stringify(options)); }
