import { useRef, useState } from "react";
import { ArrowDownToLine, ArrowUpFromLine, MoveLeft, MoveRight } from "lucide-react";
import { Button } from "@/components/ui/button";
import type { Action } from "./sim/sim";
import { useSwipeActions } from "./useSwipeActions";

const tasks = [
  { action: "left", prompt: "Deslize para a esquerda ou pressione A.", key: "a", arrow: "arrowleft", icon: MoveLeft },
  { action: "right", prompt: "Deslize para a direita ou pressione D.", key: "d", arrow: "arrowright", icon: MoveRight },
  { action: "jump", prompt: "Deslize para cima ou pressione W para pular.", key: "w", arrow: "arrowup", icon: ArrowUpFromLine },
  { action: "slide", prompt: "Deslize para baixo ou pressione S para rolar.", key: "s", arrow: "arrowdown", icon: ArrowDownToLine },
] as const;

export function MovementTutorial({ threshold }: { threshold: number }) {
  const [index, setIndex] = useState(0);
  const [lane, setLane] = useState(1);
  const [pose, setPose] = useState<Action | null>(null);
  const phase = useRef("running");
  const queue = useRef<Action[]>([]);
  const area = useRef<HTMLDivElement>(null);
  const swipe = useSwipeActions(phase, queue, undefined, threshold);
  const task = tasks[index];

  function accept(action: Action) {
    if (action === "left") setLane(value => Math.max(0, value - 1));
    else if (action === "right") setLane(value => Math.min(2, value + 1));
    setPose(action);
    setIndex(value => tasks[value]?.action === action ? value + 1 : value);
  }
  function consume() {
    for (const action of queue.current.splice(0)) accept(action);
  }
  return <section className="grid gap-2 rounded-xl border p-3" aria-label="Tutorial de movimentos">
    <p className="text-sm font-semibold" aria-live="polite">{task?.prompt ?? "Treino concluído. Você já sabe os quatro movimentos!"}</p>
    <div ref={area} tabIndex={0} aria-label="Pista de treino para gestos e teclado"
      className="relative grid h-24 touch-none grid-cols-3 items-end overflow-hidden rounded-lg border bg-slate-950 p-2 focus-visible:outline-2 focus-visible:outline-primary"
      {...swipe}
      onPointerMove={event => { swipe.onPointerMove(event); consume(); }}
      onPointerUp={event => { swipe.onPointerUp(event); consume(); }}
      onKeyDown={event => {
        const input = event.key.toLowerCase();
        const item = tasks.find(move => move.key === input || move.arrow === input);
        if (!item) return;
        event.preventDefault();
        event.stopPropagation();
        if (!event.repeat) accept(item.action);
      }}>
      {[0, 1, 2].map(i => <div key={i} className="grid h-full place-items-end justify-center border-x border-slate-500/50 pb-1">
        {lane === i && <span aria-hidden className={`block size-7 rounded bg-cyan-300 transition-transform ${pose === "jump" ? "-translate-y-8" : pose === "slide" ? "rotate-45 scale-75" : ""}`} />}
      </div>)}
    </div>
    {task ? <Button type="button" size="sm" variant="secondary" onClick={() => { accept(task.action); area.current?.focus(); }}>
      <task.icon /> Praticar {["esquerda", "direita", "pulo", "rolamento"][index]}
    </Button> : <Button type="button" size="sm" variant="secondary" onClick={() => { setIndex(0); setLane(1); setPose(null); area.current?.focus(); }}>
      Repetir treino
    </Button>}
  </section>;
}
