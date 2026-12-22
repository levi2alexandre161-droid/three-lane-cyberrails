import { useEffect, useState } from "react";
import { CHRISTMAS_END, CHRISTMAS_START } from "./christmas";

export function ChristmasCountdown() {
  const [now, setNow] = useState(Date.now);
  useEffect(() => {
    const timer = window.setInterval(() => setNow(Date.now()), 1000);
    return () => window.clearInterval(timer);
  }, []);
  if (now < CHRISTMAS_START) return <span>🎄 Evento de Natal começa em 22/12/2026.</span>;
  if (now >= CHRISTMAS_END) return <span>🎄 Evento de Natal encerrado.</span>;
  const seconds = Math.ceil((CHRISTMAS_END - now) / 1000);
  const pad = (n: number) => String(n).padStart(2, "0");
  return <span className="tabular-nums">🎄 EVENTO DE NATAL TERMINA EM{" "}
    {pad(Math.floor(seconds / 86400))}d {pad(Math.floor(seconds / 3600) % 24)}h{" "}
    {pad(Math.floor(seconds / 60) % 60)}m {pad(seconds % 60)}s
  </span>;
}
