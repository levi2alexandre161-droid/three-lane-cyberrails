import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";

const key = "cyberrails.theme";
const change = "cyberrails:theme";
type Theme = "light" | "dark";

function current(): Theme {
  return document.documentElement.dataset["theme"] === "dark" ? "dark" : "light";
}

function subscribe(callback: () => void) {
  window.addEventListener(change, callback);
  return () => window.removeEventListener(change, callback);
}

// Read before the first paint so a saved dark theme does not flash white.
export const themeBootstrap = `try{const t=localStorage.getItem(${JSON.stringify(key)});if(t==="dark")document.documentElement.dataset.theme=t}catch{}`;

function choose(theme: Theme) {
  document.documentElement.dataset["theme"] = theme;
  try { localStorage.setItem(key, theme); } catch { /* The choice still applies to this tab. */ }
  window.dispatchEvent(new Event(change));
}

export function ThemeToggle({ iconOnly = false }: { iconOnly?: boolean }) {
  const dark = useSyncExternalStore(subscribe, current, () => "light") === "dark";
  const label = dark ? "Usar tema claro" : "Usar tema escuro";
  return <Button type="button" variant="secondary" size={iconOnly ? "icon" : "default"}
    aria-label={label} title={label} onClick={() => choose(dark ? "light" : "dark")}>
    {dark ? <Sun /> : <Moon />}{!iconOnly && label}
  </Button>;
}
