import { useQueryClient } from "@tanstack/react-query";
import { ListChecks } from "lucide-react";
import { useEffect, useState } from "react";
import { toast } from "sonner";
import { Button } from "@/components/ui/button";
import {
  Dialog,
  DialogContent,
  DialogDescription,
  DialogTitle,
  DialogTrigger,
} from "@/components/ui/dialog";
import type { dailyTracker } from "./daily";
import { missions, type MissionId } from "./sim/missions";

type Props = { daily: ReturnType<typeof dailyTracker>; uid: string | undefined };

export function Missions({ daily, uid }: Props) {
  const query = useQueryClient();
  const [progress, setProgress] = useState(daily.read);
  const [pending, setPending] = useState<MissionId | null>(null);

  useEffect(() => {
    function refresh() {
      setProgress(daily.read());
    }
    refresh();
    daily.listeners.add(refresh);
    const midnight = Date.parse(daily.read().day + "T00:00:00-03:00") + 86400000;
    const timer = window.setTimeout(refresh, Math.max(0, midnight - Date.now()) + 50);
    window.addEventListener("focus", refresh);
    window.addEventListener("storage", refresh);
    return () => {
      daily.listeners.delete(refresh);
      window.clearTimeout(timer);
      window.removeEventListener("focus", refresh);
      window.removeEventListener("storage", refresh);
    };
  }, [daily, progress.day]);

  async function claim(mission: (typeof missions)[number]) {
    const current = daily.read();
    const { id, goal } = mission;
    if (!uid || pending || current[id] < goal || current.claimed.includes(id)) return;
    setPending(id);
    try {
      const { getFunctions, httpsCallable } = await import("firebase/functions");
      const claimReward = httpsCallable<unknown, { coins: number }>(
        getFunctions(),
        "claimDailyMission",
      );
      const {
        data: { coins },
      } = await claimReward({
        id,
        day: current.day,
        room: current.room,
        runs: current.runs.map((run) => run.id),
      });
      const latest = daily.read();
      if (latest.day === current.day) {
        daily.save({ ...latest, claimed: [...latest.claimed, id] });
      }
      void query.invalidateQueries({ queryKey: ["me", uid] });
      toast.success(coins ? `+${coins} moedas!` : "Missão já resgatada.");
    } catch {
      toast.error("Não foi possível resgatar agora. Tente novamente.");
    } finally {
      setPending(null);
    }
  }

  return (
    <Dialog onOpenChange={() => setProgress(daily.read())}>
      <DialogTrigger asChild>
        <Button variant="secondary" className="h-11 flex-1">
          <ListChecks /> Missões
          {uid &&
            missions.some(
              ({ id, goal }) => progress[id] >= goal && !progress.claimed.includes(id),
            ) && <span className="size-2 rounded-full bg-gold" aria-label="Prêmio disponível" />}
        </Button>
      </DialogTrigger>
      <DialogContent
        className="clean-game clear-panel max-h-[90dvh] w-[92vw] max-w-sm overflow-y-auto rounded-2xl p-5"
        onKeyDown={(e) => e.stopPropagation()}
      >
        <DialogTitle className="flex items-center gap-2 text-xl">
          <ListChecks className="text-azure" /> Missões diárias
        </DialogTitle>
        <DialogDescription>
          Contam corridas salvas e duelos validados. Reinício à meia-noite de Brasília.{" "}
          {!uid && "Entre antes de jogar para ganhar prêmios na sua conta."}
        </DialogDescription>
        {missions.map((mission) => {
          const { id, name, goal, unit, reward } = mission;
          const value = Math.floor(progress[id]);
          return (
            <section key={id} className="rounded-xl bg-muted/60 p-3">
              <div className="flex items-center justify-between gap-2">
                <h3 className="font-semibold">{name}</h3>
                <span className="text-sm font-bold text-gold">+{reward} moedas</span>
              </div>
              <p className="my-2 text-sm text-muted-foreground">
                {value}/{goal} {unit}
              </p>
              <div className="h-1.5 overflow-hidden rounded-full bg-background">
                <div className="h-full bg-azure" style={{ width: `${(100 * value) / goal}%` }} />
              </div>
              {progress.claimed.includes(id) ? (
                <p className="mt-2 text-sm text-azure">Resgatada</p>
              ) : (
                value >= goal &&
                uid && (
                  <Button
                    variant="gold"
                    size="sm"
                    className="mt-3 w-full"
                    disabled={!!pending}
                    onClick={() => void claim(mission)}
                  >
                    {pending === id ? "Resgatando…" : "Resgatar"}
                  </Button>
                )
              )}
            </section>
          );
        })}
      </DialogContent>
    </Dialog>
  );
}
