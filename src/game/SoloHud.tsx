import { useEffect, useRef, useState, type CSSProperties, type PointerEvent, type RefObject } from "react";
import {
  clamp, clockColors, clockReading, clockWidthFactor, defaultLayout, hudBox, hudParts, hudRect, saveHudLayout,
  type HudLayout, type HudPart, type HudSelection, type Rect,
} from "./solo-hud-layout";
import { exportClockImage, importClockPhoto } from "./solo-hud-photo";

export const wasdCodes = ["KeyW", "KeyA", "KeyS", "KeyD"] as const;
export type WasdCode = typeof wasdCodes[number];
type Point = { x: number; y: number };
type Operation = "move" | "resize" | "width" | "height";
type Gesture = { parts: readonly HudPart[]; rects: Record<HudPart, Rect>; center: Point; span: number; operation: Operation };

function pointerGeometry(points: Map<number, Point>) {
  const [a, b] = points.values();
  if (!a) return null;
  if (!b) return { center: a, span: 0 };
  return {
    center: { x: (a.x + b.x) / 2, y: (a.y + b.y) / 2 },
    span: Math.max(1, Math.hypot(a.x - b.x, a.y - b.y)),
  };
}

export function SoloHud({ layout, onSave, selection, onSelect, showKeys, pressed, clock, reading, offset, large, paused, interfaceScale = 1 }: {
  layout: HudLayout;
  onSave: (layout: HudLayout) => void;
  selection: HudSelection | null;
  onSelect: (selection: HudSelection | null) => void;
  showKeys: boolean;
  pressed: ReadonlySet<WasdCode>;
  clock: RefObject<HTMLSpanElement | null>;
  reading: RefObject<ReturnType<typeof clockReading>>;
  offset: number;
  large: boolean;
  paused: boolean;
  interfaceScale?: number;
}) {
  const stage = useRef<HTMLDivElement>(null);
  const [viewport, setViewport] = useState({ width: 0, height: 0 });
  const [draft, setDraft] = useState<HudLayout | null>(null);
  const [mode, setMode] = useState<"move" | "resize">("move");
  const [error, setError] = useState("");
  const [importing, setImporting] = useState(false);
  const [showPhoto, setShowPhoto] = useState(false);
  const hold = useRef<{ id: number; point: Point; timer: number } | null>(null);
  const points = useRef(new Map<number, Point>());
  const gesture = useRef<Gesture | null>(null);
  const active = draft ?? layout;
  const base = {
    clock: { width: (large ? 152 : 132) * interfaceScale, height: (large ? 50 : 42) * interfaceScale },
    keys: { width: 132 * interfaceScale, height: 85 * interfaceScale },
  };
  const defaultY = Math.min(84 + offset, Math.round(viewport.height * 0.2));
  const keysRect = hudRect(active.keys, base.keys, viewport, defaultY);
  const rects = {
    keys: keysRect,
    clock: hudRect(active.clock, base.clock, viewport, defaultY + (showKeys ? keysRect.height + 5 : 0)),
  };

  useEffect(() => {
    const element = stage.current;
    if (!element) return;
    const update = () => setViewport({ width: element.clientWidth, height: element.clientHeight });
    update();
    const observer = new ResizeObserver(update);
    observer.observe(element);
    return () => {
      observer.disconnect();
      if (hold.current) window.clearTimeout(hold.current.timer);
    };
  }, []);

  function clearHold() {
    if (hold.current) window.clearTimeout(hold.current.timer);
    hold.current = null;
  }

  function startHold(event: PointerEvent<HTMLDivElement>, part: HudPart) {
    if (event.button !== 0 || hold.current) return;
    const id = event.pointerId;
    const point = { x: event.clientX, y: event.clientY };
    event.currentTarget.setPointerCapture?.(id);
    hold.current = { id, point, timer: window.setTimeout(() => {
      hold.current = null;
      onSelect(part);
    }, 480) };
  }

  function startGesture(event: PointerEvent<HTMLDivElement>) {
    if (event.button !== 0 || points.current.size === 2) return;
    const target = event.target as HTMLElement;
    const part = target.closest<HTMLElement>("[data-part]")?.dataset["part"] as HudPart | undefined;
    if (!part && points.current.size === 0) return;
    event.currentTarget.setPointerCapture?.(event.pointerId);
    if (points.current.size === 0 && selection !== "both" && part) onSelect(part);
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const geometry = pointerGeometry(points.current)!;
    const operation = (target.dataset["handle"] as Operation | undefined) ?? mode;
    const parts = gesture.current?.parts ?? (selection === "both" ? hudParts : [part ?? selection ?? "clock"]);
    gesture.current = { ...geometry, rects, operation, parts };
  }

  function moveGesture(event: PointerEvent<HTMLDivElement>) {
    const start = gesture.current;
    if (!start || !points.current.has(event.pointerId)) return;
    points.current.set(event.pointerId, { x: event.clientX, y: event.clientY });
    const current = pointerGeometry(points.current)!;
    let dx = current.center.x - start.center.x;
    let dy = current.center.y - start.center.y;
    const selected = start.parts;
    if (current.span === 0 && start.operation === "move") {
      const selectedRects = selected.map(part => start.rects[part]);
      dx = clamp(dx, -Math.min(...selectedRects.map(rect => rect.x)),
        viewport.width - Math.max(...selectedRects.map(rect => rect.x + rect.width)));
      dy = clamp(dy, -Math.min(...selectedRects.map(rect => rect.y)),
        viewport.height - Math.max(...selectedRects.map(rect => rect.y + rect.height)));
    }
    let scale = 1;
    if (start.span > 0 && current.span > 0) {
      const min = Math.max(...selected.flatMap(part => [
        base[part].width * 0.6 / start.rects[part].width, base[part].height * 0.6 / start.rects[part].height,
      ]));
      const max = Math.min(...selected.flatMap(part => [
        Math.min(base[part].width * 2.5, viewport.width) / start.rects[part].width,
        Math.min(base[part].height * 2.5, viewport.height) / start.rects[part].height,
      ]));
      scale = clamp(current.span / start.span, Math.min(min, max), max);
    }
    setDraft(previous => {
      const next = { ...(previous ?? layout) };
      for (const part of selected) {
        const rect = start.rects[part];
        if (current.span > 0) {
          next[part] = hudBox({
            x: current.center.x - (start.center.x - rect.x) * scale,
            y: current.center.y - (start.center.y - rect.y) * scale,
            width: rect.width * scale, height: rect.height * scale,
          }, base[part], viewport);
        } else if (start.operation === "move") {
          next[part] = hudBox({ ...rect, x: rect.x + dx, y: rect.y + dy }, base[part], viewport);
        } else {
          next[part] = hudBox({ ...rect,
            width: rect.width + (start.operation === "height" ? 0 : dx),
            height: rect.height + (start.operation === "width" ? 0 : dy),
          }, base[part], viewport);
        }
      }
      return next;
    });
  }

  function endGesture(event: PointerEvent<HTMLDivElement>) {
    if (!points.current.delete(event.pointerId)) return;
    const geometry = pointerGeometry(points.current);
    gesture.current = geometry && gesture.current ? { ...gesture.current, ...geometry, rects, operation: mode } : null;
  }

  function update(change: Partial<HudLayout>) {
    setDraft(previous => ({ ...(previous ?? layout), ...change }));
  }

  function finish(confirm: boolean) {
    if (confirm) {
      try { saveHudLayout(active); }
      catch {
        setError("O navegador não conseguiu salvar a personalização.");
        return;
      }
      onSave(active);
    }
    points.current.clear();
    gesture.current = null;
    setDraft(null);
    setError("");
    setMode("move");
    setShowPhoto(false);
    onSelect(null);
  }

  async function importPhoto(file: File) {
    setError("");
    setImporting(true);
    try {
      update({ photo: await importClockPhoto(file), photoX: 50, photoY: 50, photoZoom: 1 });
      setShowPhoto(true);
    } catch (failure) {
      setError(failure instanceof Error ? failure.message : "Não foi possível abrir a foto.");
    } finally {
      setImporting(false);
    }
  }

  const tint = { "--clock-ink": clockColors.ready, "--clock-opacity": active.opacity } as CSSProperties;
  const selectedRect = rects[selection === "keys" ? "keys" : "clock"];
  const menuAtTop = selectedRect.y + selectedRect.height > viewport.height / 2;

  return (
    <div ref={stage} className="solo-editable-hud" data-editing={selection ? "true" : undefined}
      data-paused={paused ? "true" : undefined} onContextMenu={event => event.preventDefault()}>
      {selection && <div className="solo-hud-shield" data-hud-control />}
      <div className="solo-hud-gestures" data-hud-control
        onPointerDown={selection ? startGesture : undefined} onPointerMove={selection ? moveGesture : undefined}
        onPointerUp={endGesture} onPointerCancel={endGesture} onLostPointerCapture={endGesture}>
        {hudParts.filter(part => part === "clock" || showKeys).map(part => {
          const rect = rects[part];
          const selected = selection === part || selection === "both";
          return <div key={part} data-part={part} data-selected={selected ? "true" : undefined}
            className={part === "clock" ? "solo-time-panel" : "solo-wasd"}
            aria-label={part === "clock" ? "Cronômetro Solo" : "Indicador do teclado WASD"}
            style={{ ...tint, left: rect.x, top: rect.y, width: rect.width, height: rect.height }}
            onPointerDown={selection ? undefined : event => startHold(event, part)}
            onPointerMove={selection ? undefined : event => {
              const pending = hold.current;
              if (pending && event.pointerId === pending.id && Math.hypot(event.clientX - pending.point.x, event.clientY - pending.point.y) > 10) clearHold();
            }}
            onPointerUp={clearHold} onPointerCancel={clearHold} onLostPointerCapture={clearHold}>
            {part === "clock" ? <>
              {active.photo && <div className="solo-time-image" aria-hidden="true">
                <img alt="" draggable={false} src={active.photo} style={{
                  opacity: active.photoOpacity, objectPosition: `${active.photoX}% ${active.photoY}%`,
                  transformOrigin: `${active.photoX}% ${active.photoY}%`, transform: `scale(${active.photoZoom})`,
                }} />
              </div>}
              <span ref={clock} data-testid="hud-time" data-state={reading.current.state}
                style={{ "--clock-width": `${rect.width}px`, "--clock-height": `${rect.height}px`,
                  "--clock-width-factor": clockWidthFactor(reading.current.whole) } as CSSProperties}
                className="solo-time-value"><span>{reading.current.whole}</span><small>{reading.current.decimal}</small></span>
            </> : wasdCodes.map(code => <kbd key={code} data-pressed={pressed.has(code) ? "true" : undefined}
              style={{ fontSize: Math.min(rect.height * 0.18, rect.width * 0.12) }}>{code.at(-1)}</kbd>)}
            {selected && mode === "resize" && <>
              <span className="solo-hud-handle" data-handle="width" aria-hidden="true" />
              <span className="solo-hud-handle" data-handle="height" aria-hidden="true" />
            </>}
          </div>;
        })}
      </div>
      {selection && <section aria-label="Editar HUD da corrida" role="dialog" data-hud-control
        className="solo-hud-editor" data-top={menuAtTop ? "true" : undefined}>
        <label className="solo-hud-editor-target">Editar
          <select value={selection} onChange={event => onSelect(event.target.value as HudSelection)}>
            <option value="clock">Cronômetro</option>
            {showKeys && <><option value="keys">WASD</option><option value="both">Cronômetro e WASD</option></>}
          </select>
        </label>
        <div className="solo-hud-editor-actions">
          <button type="button" aria-pressed={mode === "move"} onClick={() => setMode("move")}>Mover</button>
          <button type="button" aria-pressed={mode === "resize"} onClick={() => setMode("resize")}>Redimensionar</button>
        </div>
        {mode === "resize" && <div className="solo-hud-editor-actions">
          {[-0.12, 0.12].map(delta => <button key={delta} type="button" onClick={() => {
            const sizing: Partial<HudLayout> = {};
            for (const part of selection === "both" ? hudParts : [selection]) {
              const box = active[part];
              sizing[part] = { ...box, sx: clamp(box.sx + delta, 0.6, 2.5), sy: clamp(box.sy + delta, 0.6, 2.5) };
            }
            update(sizing);
          }}>{delta < 0 ? "Diminuir" : "Aumentar"}</button>)}
        </div>}
        {selection !== "keys" && <>
          <label>Transparência do fundo<input type="range" min={0} max={45} value={Math.round((1 - active.opacity) * 100)}
            onChange={event => update({ opacity: 1 - event.currentTarget.valueAsNumber / 100 })} /></label>
          <div className="solo-hud-editor-actions">
            <label className="solo-hud-file">Importar foto
              <input type="file" aria-label="Importar foto" accept="image/jpeg,image/png,image/webp" disabled={importing}
                onChange={event => {
                  const file = event.currentTarget.files?.[0];
                  event.currentTarget.value = "";
                  if (file) void importPhoto(file);
                }} />
            </label>
            <button type="button" disabled={importing} onClick={() => void exportClockImage(active, rects.clock, reading.current)
              .catch(() => setError("Não foi possível exportar a imagem."))}>Exportar PNG</button>
          </div>
          {active.photo && <>
            <div className="solo-hud-editor-actions">
              <button type="button" aria-expanded={showPhoto} onClick={() => setShowPhoto(!showPhoto)}>Enquadrar foto</button>
              <button type="button" onClick={() => update({ photo: undefined })}>Remover foto</button>
            </div>
            {showPhoto && ([
              ["photoX", "Posição horizontal da foto", 0, 100, 1],
              ["photoY", "Posição vertical da foto", 0, 100, 1],
              ["photoZoom", "Zoom da foto", 1, 3, 0.05],
              ["photoOpacity", "Visibilidade da foto", 0, 0.52, 0.01],
            ] as const).map(([key, label, min, max, step]) => <label key={key}>{label}
              <input type="range" {...{ min, max, step }} value={active[key]}
                onChange={event => update({ [key]: event.currentTarget.valueAsNumber })} />
            </label>)}
          </>}
        </>}
        {error && <p role="alert">{error}</p>}
        <div className="solo-hud-editor-actions">
          <button type="button" disabled={importing} onClick={() => update(selection === "keys" ? { keys: defaultLayout.keys }
            : selection === "both" ? { ...defaultLayout, photo: undefined }
              : { ...defaultLayout, keys: active.keys, photo: undefined })}>Restaurar padrão</button>
          <button type="button" disabled={importing} onClick={() => finish(false)}>Cancelar</button>
          <button type="button" disabled={importing} onClick={() => finish(true)}>Concluir edição</button>
        </div>
      </section>}
    </div>
  );
}
