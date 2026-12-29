export const BOARDS = {
  classic: { name:"Cyber CR", rarity:"Comum", shell:"#d45b30", glow:"#55dacf", deck:"#0c2439", width:1, length:1, insignia:"CR" },
  tide: { name:"Maré de Vidro", rarity:"Rara", shell:"#26629a", glow:"#5eeeff", deck:"#102557", width:1.13, length:1.07, insignia:"MV" },
  ember: { name:"Brasa Carmesim", rarity:"Épica", shell:"#e52b58", glow:"#ffc76d", deck:"#561334", width:0.91, length:1.16, insignia:"BC" },
} as const;

export const ENTRIES = { graffiti:"Grafite", salute:"Saudação", ready:"Preparar" } as const;
export const VICTORIES = { triumph:"Triunfo", salute:"Saudação", bow:"Reverência" } as const;
export const SOUND_STYLES = { arcade:"Arcade", crystal:"Cristal", engine:"Motor" } as const;

export type BoardId = keyof typeof BOARDS;
export type Pose = Exclude<keyof typeof ENTRIES | keyof typeof VICTORIES,"graffiti">;
export type SoundStyle = keyof typeof SOUND_STYLES;
export type RunnerStyle = {
  board: BoardId;
  entry: keyof typeof ENTRIES;
  victory: keyof typeof VICTORIES;
  coin: SoundStyle;
  landing: SoundStyle;
};
const defaults: RunnerStyle = {board:"classic",entry:"graffiti",victory:"triumph",coin:"arcade",landing:"arcade"};
const key = (uid?: string) => "cyberrails.runner-style.v1:" + (uid ?? "guest");
function choice<T extends string>(value: unknown, catalogue: Record<T,unknown>, fallback:T):T {
  return typeof value==="string" && Object.hasOwn(catalogue,value) ? value as T : fallback;
}

export function readRunnerStyle(uid?:string):RunnerStyle {
  try {
    const value=JSON.parse(localStorage.getItem(key(uid)) ?? "{}");
    return {
      board: choice(value.board,BOARDS,defaults.board),
      entry: choice(value.entry,ENTRIES,defaults.entry),
      victory: choice(value.victory,VICTORIES,defaults.victory),
      coin: choice(value.coin,SOUND_STYLES,defaults.coin),
      landing: choice(value.landing,SOUND_STYLES,defaults.landing),
    };
  } catch {
    return {...defaults};
  }
}

export function writeRunnerStyle(value:RunnerStyle,uid?:string) {
  localStorage.setItem(key(uid),JSON.stringify(value));
}
