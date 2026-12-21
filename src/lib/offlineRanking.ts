import { useEffect } from "react";
import { useQueryClient } from "@tanstack/react-query";
import { doc, runTransaction } from "firebase/firestore";
import { toast } from "sonner";
import { auth, db } from "./firebase";
import { pendingBest, markPublished, useOnline } from "./offline";

export function useOfflineRanking(uid?: string) {
  const online = useOnline();
  const client = useQueryClient();
  useEffect(() => {
    if (!online || !uid) return;
    let stopped = false,
      running = false;
    let retry: number | undefined;
    async function sync() {
      if (stopped || running || !uid || !navigator.onLine || auth().currentUser?.uid !== uid)
        return;
      const best = pendingBest(uid);
      if (!best) return;
      running = true;
      window.clearTimeout(retry);
      try {
        const target = doc(db(), "offlineRanking", uid);
        const published = await runTransaction(db(), async (tx) => {
          const current = await tx.get(target);
          if (Number(current.data()?.["best_time_ms"] ?? 0) >= best) return false;
          const profile = await tx.get(doc(db(), "profiles", target.id));
          if (!profile.exists()) throw new Error("Perfil indisponível");
          tx.set(target, { display_name: profile.get("display_name"), best_time_ms: best });
          return true;
        });
        markPublished(uid, best);
        if (!stopped) {
          void client.invalidateQueries({ queryKey: ["offlineRanking"] });
          if (published) toast.success("Recorde sincronizado com o Ranking Offline!");
          if (pendingBest(uid)) retry = window.setTimeout(sync, 100);
        }
      } catch {
        if (!stopped) retry = window.setTimeout(sync, 60000);
      } finally {
        running = false;
      }
    }
    void sync();
    window.addEventListener("offline-best", sync);
    window.addEventListener("focus", sync);
    return () => {
      stopped = true;
      window.clearTimeout(retry);
      window.removeEventListener("offline-best", sync);
      window.removeEventListener("focus", sync);
    };
  }, [client, online, uid]);
}
