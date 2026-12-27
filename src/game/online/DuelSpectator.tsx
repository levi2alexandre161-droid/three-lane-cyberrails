import { useEffect, useState } from "react";
import { get, onValue, ref } from "firebase/database";
import { Button } from "@/components/ui/button";
import { realtime } from "@/lib/firebase";
import { formatTime } from "../sim/reward";
import { validRoomCode } from "./rules";

type Frame = { at: number; score: number; lane: number; mode: "run" | "air" | "slide" | "dead" };
const sides = ["host", "guest"] as const;

export function DuelSpectator({ enabled }: { enabled: boolean }) {
  const [draft, setDraft] = useState("");
  const [code, setCode] = useState("");
  const [frames, setFrames] = useState<[Frame | null, Frame | null]>([null, null]);
  useEffect(() => {
    if (!enabled || !code) return;
    const db = realtime();
    let offset = 0;
    let active = true;
    let timer: ReturnType<typeof setTimeout>;
    const detach = onValue(ref(db, ".info/serverTimeOffset"), value => { offset = Number(value.val()) || 0; });
    async function poll() {
      const now = Date.now() + offset;
      if (!document.hidden) {
        const slot = Math.floor((now - 12_000) / 2000) % 32;
        const result = await Promise.all(sides.map(side =>
          get(ref(db, `duelSpectators/${code}/${slot}/${side}`)).then(snap => snap.val() as Frame | null, () => null)));
        if (active) setFrames(current => [
          result[0] && now - result[0].at < 20_000 ? result[0] : current[0],
          result[1] && now - result[1].at < 20_000 ? result[1] : current[1],
        ]);
      }
      if (active) timer = setTimeout(() => void poll(), 1900);
    }
    const start = setTimeout(() => void poll(), 400);
    return () => { active = false; detach(); clearTimeout(start); clearTimeout(timer); };
  }, [code, enabled]);
  return <section className="grid gap-2 rounded-xl border p-3">
    <h3 className="font-semibold">Assistir duelo</h3>
    <form className="flex flex-wrap gap-2" onSubmit={event => {
      event.preventDefault();
      if (validRoomCode(draft)) { setFrames([null, null]); setCode(draft); }
    }}>
      <input className="w-28 rounded border bg-background p-2" aria-label="Código para assistir" inputMode="numeric" maxLength={4}
        value={draft} onChange={event => setDraft(event.currentTarget.value.replace(/\D/g, ""))} />
      <Button type="submit" size="sm" disabled={!validRoomCode(draft)}>Assistir</Button>
      {code && <Button type="button" size="sm" variant="secondary" onClick={() => setCode("")}>Parar</Button>}
    </form>
    {code && <>
      <p className="text-xs text-muted-foreground">Sala {code} · atraso de pelo menos 10 s.</p>
      {!frames.some(Boolean) && <p className="text-sm" role="status">Aguardando transmissão autorizada pelos dois jogadores.</p>}
      {frames.map((frame, index) => frame && <div key={index} className="grid gap-1">
        <p className="text-sm">{index === 0 ? "Anfitrião" : "Convidado"} · {formatTime(frame.score)}{frame.mode === "dead" ? " · encerrou" : ""}</p>
        <div className="grid grid-cols-3 gap-1" aria-label={`Faixa ${frame.lane + 1}`}>
          {[0, 1, 2].map(lane => <span key={lane} className={`h-2 rounded ${lane === frame.lane ? "bg-cyan-300" : "bg-muted"}`} />)}
        </div>
      </div>)}
    </>}
  </section>;
}
