import { auth } from "./firebase";

const endpoint = "https://almobnenbknzdioyhkpm.supabase.co/functions/v1/cyberrails-api";

export { hybridEnabled, selectBackend } from "./backend-mode";

export class BackendError extends Error {
  constructor(
    public readonly status: number,
    message: string,
    public readonly code?: string,
  ) {
    super(message);
    this.name = "BackendError";
  }
}

const publicReads = new Set([
  "maps.list",
  "announcements.list",
  "live.get",
  "ranking.top",
  "ranking.archive",
  "ranking.yescoin",
  "badges.public",
  "profile.public",
]);
export async function hybridRequest<T>(
  action: string,
  input: Record<string, unknown> = {},
  expectedUid?: string,
  keepalive = false,
): Promise<T> {
  const user = auth().currentUser;
  if ((!user && !publicReads.has(action)) || (expectedUid && user?.uid !== expectedUid))
    throw new BackendError(401, "Entre na sua conta.");
  const token = await user?.getIdToken();
  const check = () => {
    if (auth().currentUser?.uid !== user?.uid) throw new BackendError(401, "Sessão alterada.");
  };
  check();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: {
      ...(token ? { Authorization: "Bearer " + token } : {}),
      "Content-Type": "application/json",
    },
    body: JSON.stringify({ action, input }),
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
    ...(keepalive ? { keepalive: true } : {}),
    ...(typeof AbortSignal.timeout === "function" ? { signal: AbortSignal.timeout(20000) } : {}),
  });
  const result = await response.json().catch(() => undefined);
  check();
  if (!response.ok || result === undefined || result?.error) {
    const message = result?.error;
    throw new BackendError(
      response.status,
      response.status === 401 || response.status === 403
        ? "Acesso negado."
        : response.status === 503 && message === "RUN_ADMISSION_PAUSED"
          ? "A manutenção pausou novas corridas online. Tente novamente em instantes."
          : [400, 409].includes(response.status) &&
            typeof message === "string" &&
            message.includes(" ") &&
            message.length <= 150
          ? message
          : "Não foi possível concluir. Tente de novo.",
      typeof message === "string" ? message : undefined,
    );
  }
  return result as T;
}

// One in-flight query per subscription. Never retry writes or fall back to another database.
export function watchHybrid<T>(
  action: string,
  receive: (value: T) => void,
  error: (e: Error) => void,
  uid?: string,
  delay = 10000,
) {
  let active = true,
    previous: string | undefined,
    timer: number | undefined;
  async function tick() {
    if (!active) return;
    try {
      if (navigator.onLine && !document.hidden) {
        const value = await hybridRequest<T>(action, {}, uid);
        const key = JSON.stringify(value);
        if (active && key !== previous) {
          receive(value);
          previous = key;
        }
      }
    } catch (e) {
      previous = undefined;
      if (active) error(e instanceof Error ? e : new Error("Conexão indisponível."));
    }
    if (active) timer = window.setTimeout(tick, delay);
  }
  void tick();
  return () => {
    active = false;
    window.clearTimeout(timer);
  };
}
