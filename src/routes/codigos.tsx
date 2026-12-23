import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute } from "@tanstack/react-router";
import { Gift } from "lucide-react";
import { useState, type FormEvent } from "react";
import { toast } from "sonner";
import { SignInPrompt, SiteShell } from "@/components/SiteShell";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { attempt, redeemCode } from "@/lib/api";
import { useMe } from "@/lib/data";

export const Route = createFileRoute("/codigos")({
  head: () => ({
    meta: [
      { title: "Códigos — CYBER RAILS" },
      {
        name: "description",
        content: "Resgate códigos de moedas, personagens e mapas no CYBER RAILS.",
      },
      { property: "og:title", content: "Códigos — CYBER RAILS" },
      { property: "og:description", content: "Resgate códigos de moedas, personagens e mapas." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: Codes,
});

function Codes() {
  const { user, ready } = useMe();
  const queryClient = useQueryClient();
  const [code, setCode] = useState("");
  const [busy, setBusy] = useState(false);
  const [rewards, setRewards] = useState<string[] | null>(null);

  const redeem = async (e: FormEvent) => {
    e.preventDefault();
    if (!user) return;
    setBusy(true);
    setRewards(null);
    const { data, error } = await attempt(() => redeemCode(user.id, code));
    setBusy(false);
    if (error) {
      toast.error(error.message);
      return;
    }
    const list: string[] = [];
    if (data) {
      if (data.coins > 0) list.push(`${data.coins} moedas`);
      if (data.tokens > 0) list.push(`${data.tokens} Tokens de Natal`);
      if (data.skin) list.push(`Personagem ${data.skin}`);
      if (data.map) list.push(`Mapa ${data.map}`);
      list.push(...data.items);
    }
    setRewards(list);
    setCode("");
    toast.success("Código resgatado!");
    await queryClient.invalidateQueries({ queryKey: ["me"] });
  };

  return (
    <SiteShell
      title="Códigos"
      subtitle="Resgate moedas, personagens, capas, trilhas e mapas. Cada código vale uma vez por jogador."
    >
      {!ready ? null : !user ? (
        <SignInPrompt text="Entre na sua conta para resgatar códigos." />
      ) : (
        <div className="panel p-5">
          <form
            onSubmit={(e) => void redeem(e)}
            className="grid gap-3 sm:grid-cols-[minmax(0,1fr)_auto]"
          >
            <Input
              aria-label="Código"
              placeholder="Digite o código"
              value={code}
              onChange={(e) => setCode(e.target.value.toUpperCase())}
              className="h-12 font-display text-lg uppercase tracking-widest"
              maxLength={40}
              required
            />
            <Button
              type="submit"
              variant="hero"
              className="h-12"
              disabled={busy || code.trim() === ""}
            >
              <Gift /> Resgatar
            </Button>
          </form>
          {rewards && (
            <div className="rise-in mt-4 rounded-xl border border-gold/40 bg-gold/10 p-4">
              <p className="text-sm font-semibold text-gold">Você recebeu:</p>
              <ul className="mt-1 list-inside list-disc text-sm">
                {rewards.length > 0 ? (
                  rewards.map((r) => <li key={r}>{r}</li>)
                ) : (
                  <li>Código resgatado.</li>
                )}
              </ul>
            </div>
          )}
        </div>
      )}
    </SiteShell>
  );
}
