import { Maximize, Minimize } from "lucide-react";
import { useEffect, useState } from "react";
import { Button } from "@/components/ui/button";

type WebKitDocument = Document & {
  webkitFullscreenElement?: Element;
  webkitExitFullscreen?: () => void;
};
type Root = HTMLElement & { webkitRequestFullscreen?: () => void };

function isFullscreen() {
  return Boolean(document.fullscreenElement || (document as WebKitDocument).webkitFullscreenElement);
}

export async function setFullscreen(enable: boolean) {
  try {
    const doc = document as WebKitDocument;
    const root = doc.documentElement as Root;
    if (enable === isFullscreen()) return;
    if (enable) await (root.requestFullscreen ?? root.webkitRequestFullscreen)?.call(root);
    else await (doc.exitFullscreen ?? doc.webkitExitFullscreen)?.call(doc);
  } catch {
    // O navegador pode bloquear o pedido. A partida continua normalmente.
  }
}

export function FullscreenButton() {
  const [active, setActive] = useState<boolean | null>(null);
  useEffect(() => {
    const root = document.documentElement as Root;
    if (!root.requestFullscreen && !root.webkitRequestFullscreen) return;
    const sync = () => setActive(isFullscreen());
    sync();
    document.addEventListener("fullscreenchange", sync);
    document.addEventListener("webkitfullscreenchange", sync);
    return () => {
      document.removeEventListener("fullscreenchange", sync);
      document.removeEventListener("webkitfullscreenchange", sync);
    };
  }, []);
  if (active === null) return null;
  const label = active ? "Sair da tela cheia" : "Tela cheia";
  return (
    <Button variant="secondary" className="size-11 p-0 active:scale-95"
      title={label} aria-label={label} onClick={() => void setFullscreen(!active)}>
      {active ? <Minimize /> : <Maximize />}
    </Button>
  );
}
