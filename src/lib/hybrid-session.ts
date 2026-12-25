import { hybridRequest } from "./hybrid-backend";

/** Used by migration preview only; does not change the current authentication provider. */
export async function verifyHybridSession(expectedUid: string): Promise<void> {
  const result = await hybridRequest<{ uid: string }>("session.check");
  if (result.uid !== expectedUid) throw new Error("Identidade divergente no novo servidor.");
}
