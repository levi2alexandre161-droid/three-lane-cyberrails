// A run, its reward and the inventory must always share a single ledger.
export function selectBackend(flags: (string | undefined)[]) {
  if (flags.every((v) => v === "true")) return true;
  if (flags.every((v) => v === "false" || v === undefined)) return false;
  throw new Error("Configuração inconsistente do banco do jogo.");
}
export const hybridEnabled = selectBackend([
  import.meta.env["VITE_ENABLE_HYBRID_ACCOUNT"],
  import.meta.env["VITE_ENABLE_HYBRID_RUNS"],
  import.meta.env["VITE_ENABLE_HYBRID_INVENTORY"],
]);
