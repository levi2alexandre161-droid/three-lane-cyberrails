import { Settings, Volume2, Monitor } from "lucide-react";
import { useState } from "react";
import { ThemeToggle } from "@/components/ThemeToggle";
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
  swipeThreshold?: number;
  particles?: number;
  hideCosmetics?: boolean;
  adaptiveGraphics?: boolean;
  batterySaver?: boolean;
  obstacleMarkers?: boolean;
  dangerAudio?: boolean;
  hudSize?: "normal" | "large";
  hudSide?: "right" | "left";
  hudOffset?: number;
  hudFullscreenSide?: "right" | "left";
  cameraShake?: boolean;
  clockPhoto?: string;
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
      return {
        ...defaults, quality: data.quality, visuals: levels.includes(data.visuals) ? data.visuals : defaults.visuals,
        limit: data.limit, showFps: data.showFps, music: data.music, effects: data.effects,
        swipeThreshold: Number.isInteger(data.swipeThreshold) && data.swipeThreshold >= 14 && data.swipeThreshold <= 48 ? data.swipeThreshold : 26,
        particles: Number.isInteger(data.particles) && data.particles >= 0 && data.particles <= 100 ? data.particles : 100,
        hideCosmetics: data.hideCosmetics === true,
        adaptiveGraphics: data.adaptiveGraphics === true,
        batterySaver: data.batterySaver === true,
        obstacleMarkers: data.obstacleMarkers === true,
        dangerAudio: data.dangerAudio === true,
        hudSize: data.hudSize === "large" ? "large" : "normal",
        hudSide: data.hudSide === "left" ? "left" : "right",
        hudOffset: Number.isInteger(data.hudOffset) && data.hudOffset >= 0 && data.hudOffset <= 80 ? data.hudOffset : 0,
        hudFullscreenSide: data.hudFullscreenSide === "left" ? "left" : "right",
        cameraShake: data.cameraShake === true,
        ...(typeof data.clockPhoto === "string" && data.clockPhoto.length <= 100_000 &&
          /^data:image\/jpeg;base64,[A-Za-z0-9+/=]+$/.test(data.clockPhoto) ? { clockPhoto: data.clockPhoto } : {}),
      };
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
  const [photoError, setPhotoError] = useState("");
  function update(change: Partial<Preferences>) {
    const next = { ...value, ...change };
    onChange(next);
    try {
      localStorage.setItem(key, JSON.stringify(next));
    } catch {
      /* Keep session settings. */
    }
  }
  async function savePhoto(file: File) {
    setPhotoError("");
    try {
      if (file.size > 8_000_000 || !["image/jpeg", "image/png", "image/webp"].includes(file.type))
        throw new Error("Escolha uma imagem JPEG, PNG ou WebP de até 8 MB.");
      const image = await createImageBitmap(file);
      try {
        const canvas = document.createElement("canvas");
        canvas.width = canvas.height = 128;
        const context = canvas.getContext("2d");
        if (!context) throw new Error("Não foi possível preparar a foto.");
        const size = Math.min(image.width, image.height);
        context.drawImage(image, (image.width - size) / 2, (image.height - size) / 2, size, size, 0, 0, 128, 128);
        update({ clockPhoto: canvas.toDataURL("image/jpeg", 0.82) });
      } finally { image.close(); }
    } catch (error) { setPhotoError(error instanceof Error ? error.message : "Não foi possível carregar a foto."); }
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
        <ThemeToggle />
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
        <fieldset className="grid gap-3 border-t pt-4">
          <legend className="text-sm font-semibold">Acessibilidade e desempenho</legend>
          {([
            ["hideCosmetics", "Ocultar efeitos cosméticos durante a corrida"],
            ["adaptiveGraphics", "Ajustar gráficos automaticamente"],
            ["batterySaver", "Economizar bateria durante a corrida"],
            ["obstacleMarkers", "Identificar obstáculos por formas"],
            ["dangerAudio", "Alerta sonoro de obstáculo próximo"],
            ["cameraShake", "Tremor curto da câmera em impactos"],
          ] as const).map(([key, label]) => <label key={key} className="flex items-center justify-between gap-3 text-sm">
            {label}
            <input type="checkbox" className="size-5 shrink-0 accent-brand"
              checked={value[key] ?? false} onChange={event => update({ [key]: event.currentTarget.checked })} />
          </label>)}
          <label className="grid gap-1 text-sm">
            <span>Intensidade das partículas · {value.particles ?? 100}%</span>
            <input type="range" min={0} max={100} step={5} value={value.particles ?? 100}
              onChange={event => update({ particles: event.currentTarget.valueAsNumber })} />
          </label>
          <label className="grid gap-1 text-sm">
            Altura do HUD Solo · {value.hudOffset ?? 0} px
            <input type="range" min={0} max={80} step={4} value={value.hudOffset ?? 0}
              onChange={event => update({ hudOffset: event.currentTarget.valueAsNumber })} />
          </label>
          <label className="grid gap-1 text-sm">
            Lado do botão de tela cheia na corrida
            <select className="rounded border bg-background p-2" value={value.hudFullscreenSide ?? "right"}
              onChange={event => update({ hudFullscreenSide: event.currentTarget.value === "left" ? "left" : "right" })}>
              <option value="right">Direita</option><option value="left">Esquerda</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Foto do cronômetro Solo
            <input type="file" accept="image/jpeg,image/png,image/webp"
              onChange={event => { const file = event.currentTarget.files?.[0]; if (file) void savePhoto(file); }} />
          </label>
          {value.clockPhoto && <Button type="button" size="sm" variant="secondary" onClick={() => update({ clockPhoto: "" })}>Remover foto</Button>}
          {photoError && <p role="alert" className="text-xs text-destructive">{photoError}</p>}
          <label className="grid gap-1 text-sm">
            Tamanho do HUD Solo
            <select className="rounded border bg-background p-2" value={value.hudSize ?? "normal"}
              onChange={event => update({ hudSize: event.currentTarget.value === "large" ? "large" : "normal" })}>
              <option value="normal">Normal</option><option value="large">Grande</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            Lado do botão de pausa no Solo
            <select className="rounded border bg-background p-2" value={value.hudSide ?? "right"}
              onChange={event => update({ hudSide: event.currentTarget.value === "left" ? "left" : "right" })}>
              <option value="right">Direita</option><option value="left">Esquerda</option>
            </select>
          </label>
          <label className="grid gap-1 text-sm">
            <span>Distância do deslize para reconhecer o gesto · {value.swipeThreshold ?? 26} px</span>
            <input type="range" min={14} max={48} value={value.swipeThreshold ?? 26}
              onChange={event => update({ swipeThreshold: event.currentTarget.valueAsNumber })} />
          </label>
        </fieldset>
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
