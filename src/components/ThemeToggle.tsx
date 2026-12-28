import { useSyncExternalStore } from "react";
import { Moon, Sun } from "lucide-react";
import { Button } from "./ui/button";

const key = "cyberrails.theme.v2";
const change = "cyberrails:theme";
type Theme = "light" | "dark";

function current(): Theme {
  return document.documentElement.dataset["theme"] === "light" ? "light" : "dark";
}

function subscribe(callback: () => void) {
  window.addEventListener(change, callback);
  return () => window.removeEventListener(change, callback);
}

// Apply an explicitly selected light theme before the first paint.
export const themeBootstrap = `try{if(localStorage.getItem(${JSON.stringify(key)})==="light")document.documentElement.dataset.theme="light"}catch{}`;

function choose(theme: Theme) {
  document.documentElement.dataset["theme"] = theme;
  try { localStorage.setItem(key, theme); } catch { /* The choice still applies to this tab. */ }
  window.dispatchEvent(new Event(change));
}

export function ThemeToggle({ iconOnly = false }: { iconOnly?: boolean }) {
  const dark = useSyncExternalStore(subscribe, current, () => "dark") === "dark";
  const label = dark ? "Usar tema claro" : "Usar tema escuro";
  return <Button type="button" variant="secondary" size={iconOnly ? "icon" : "default"}
    aria-label={label} title={label} onClick={() => choose(dark ? "light" : "dark")}>
    {dark ? <Sun /> : <Moon />}{!iconOnly && label}
  </Button>;
}
