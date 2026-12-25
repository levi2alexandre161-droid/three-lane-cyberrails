import { auth } from "./firebase";

const endpoint = "https://almobnenbknzdioyhkpm.supabase.co/functions/v1/cyberrails-api";

export class BackendError extends Error {
  constructor(public readonly status: number, message: string) {
    super(message);
    this.name = "BackendError";
  }
}

/** Transport for the hybrid backend. Existing Firestore callers remain unchanged until tested. */
export async function hybridRequest<T>(action: string, input: Record<string, unknown> = {}): Promise<T> {
  const user = auth().currentUser;
  if (!user) throw new BackendError(401, "Entre na sua conta.");
  const token = await user.getIdToken();
  const response = await fetch(endpoint, {
    method: "POST",
    headers: { Authorization: "Bearer " + token, "Content-Type": "application/json" },
    body: JSON.stringify({ action, input }),
    cache: "no-store",
    credentials: "omit",
    redirect: "error",
  });
  if (!response.ok) throw new BackendError(response.status,
    response.status === 401 || response.status === 403 ? "Acesso negado." : "Não foi possível concluir. Tente de novo.");
  return await response.json() as T;
}
