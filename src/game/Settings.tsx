import { Settings, Volume2, Monitor } from "lucide-react";
import { Button } from "@/components/ui/button";
import { Dialog, DialogContent, DialogTitle, DialogTrigger } from "@/components/ui/dialog";

const qualities = ["Baixa", "Média", "Alta"] as const;
const levels = ["Baixo", "Médio", "Alto"] as const;
const limits = [30, 60, 120] as const;
export interface Preferences {
  visuals: (typeof levels)[number];
  quality: (typeof qualities)[number];
  limit: (typeof limits)[number];
  showFps: boolean;
  music: number;
  effects: number;
}
const key = "cyberrails.settings.v1";
const defaults: Preferences = {
  quality: "Alta",
  visuals: "Alto",
  limit: 60,
  showFps: false,
  music: 30,
  effects: 65,
};

export function readPreferences(): Preferences {
  try {
    const data = JSON.parse(localStorage.getItem(key) ?? "null");
    if (
      data &&
      qualities.includes(data.quality) &&
      limits.includes(data.limit) &&
      typeof data.showFps === "boolean" &&
      [data.music, data.effects].every((v) => Number.isFinite(v) && v >= 0 && v <= 100)
    )
      return { ...data, visuals: levels.includes(data.visuals) ? data.visuals : defaults.visuals };
  } catch {
    /* Storage may be unavailable in private browsing. */
  }
  return defaults;
}

export function GameSettings({
  value,
  onChange,
}: {
  value: Preferences;
  onChange: (next: Preferences) => void;
}) {
  function update(change: Partial<Preferences>) {
    const next = { ...value, ...change };
    onChange(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Keep session settings. */
    }
  }
  return (
    <Dialog>
      <DialogTrigger asChild>
        <Button variant="secondary" className="h-11 w-full">
          <Settings />
          Configurações
        </Button>
      </DialogTrigger>
      <DialogContent
        aria-describedby={undefined}
        className="clean-game clear-panel max-h-[90dvh] w-[92vw] max-w-sm gap-5 overflow-y-auto rounded-2xl p-5"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogTitle className="flex items-center gap-2 text-2xl">
          <Settings className="text-azure" />
          Configurações
        </DialogTitle>
        <fieldset>
          <legend className="mb-2 flex items-center gap-2 text-sm font-semibold">
            <Monitor size={16} />
            Qualidade gráfica
          </legend>
          <div className="grid grid-cols-3 gap-1">
            {qualities.map((quality) => (
              <Button
                key={quality}
                aria-pressed={quality === value.quality}
                variant={quality === value.quality ? "hero" : "secondary"}
                onClick={() => update({ quality })}
              >
                {quality}
              </Button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Efeitos Visuais e Animações</legend>
          <div className="grid grid-cols-3 gap-1">
            {levels.map((visuals) => (
              <Button
                key={visuals}
                aria-pressed={visuals === value.visuals}
                variant={visuals === value.visuals ? "hero" : "secondary"}
                onClick={() => update({ visuals })}
              >
                {visuals}
              </Button>
            ))}
          </div>
        </fieldset>
        <fieldset>
          <legend className="mb-2 text-sm font-semibold">Limite de FPS</legend>
          <div className="grid grid-cols-3 gap-1">
            {limits.map((limit) => (
              <Button
                key={limit}
                aria-pressed={limit === value.limit}
                variant={limit === value.limit ? "hero" : "secondary"}
                onClick={() => update({ limit })}
              >
                {limit}
              </Button>
            ))}
          </div>
          {value.limit === 120 && (
            <p className="mt-2 text-xs text-muted-foreground">
              120 FPS depende da tela e do desempenho do aparelho.
            </p>
          )}
        </fieldset>
        <label className="flex items-center justify-between text-sm font-semibold">
          Mostrar FPS
          <input
            type="checkbox"
            className="size-5 accent-brand"
            checked={value.showFps}
            onChange={(e) => update({ showFps: e.target.checked })}
          />
        </label>
        <div className="grid gap-3 border-t pt-4">
          {(["music", "effects"] as const).map((channel) => (
            <label key={channel} className="grid gap-1 text-sm font-semibold">
              <span className="flex items-center gap-2">
                <Volume2 size={16} />
                {channel === "music" ? "Música" : "Efeitos sonoros"}
                <span className="ml-auto tabular-nums text-azure">{value[channel]}%</span>
              </span>
              <input
                className="h-6 w-full accent-brand"
                type="range"
                min="0"
                max="100"
                value={value[channel]}
                onChange={(e) => update({ [channel]: e.target.valueAsNumber })}
              />
            </label>
          ))}
        </div>
      </DialogContent>
    </Dialog>
  );
}
