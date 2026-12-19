import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/reset-password")({
  head: () => ({
    meta: [
      { title: "Nova senha — Neon Rails" },
      { name: "description", content: "Defina uma nova senha para a sua conta do Neon Rails." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha — Neon Rails" },
      { property: "og:description", content: "Defina uma nova senha para a sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

function ResetPassword() {
  const { user, ready } = useAuth();
  const navigate = useNavigate();
  const [recovery, setRecovery] = useState(false);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);

  useEffect(() => {
    if (window.location.hash.includes("type=recovery")) setRecovery(true);
  }, []);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    setBusy(true);
    const { error } = await supabase.auth.updateUser({ password });
    setBusy(false);
    if (error) {
      toast.error("Não foi possível salvar a nova senha. Peça um novo link.");
      return;
    }
    toast.success("Senha atualizada!");
    await navigate({ to: "/", replace: true });
  };

  const canReset = ready && !!user && recovery;
  return (
    <div className="grid min-h-screen place-items-center px-4 py-8">
      <div className="rise-in panel w-full max-w-sm p-6">
        <Link to="/" aria-label="Voltar ao jogo">
          <Logo />
        </Link>
        <h1 className="mt-5 text-2xl font-bold">Nova senha</h1>
        {canReset ? (
          <form onSubmit={(e) => void submit(e)} className="mt-5 grid gap-3">
            <div className="grid gap-1.5">
              <Label htmlFor="new-password">Nova senha</Label>
              <Input
                id="new-password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete="new-password"
              />
            </div>
            <Button type="submit" variant="hero" size="lg" disabled={busy}>
              Salvar senha
            </Button>
          </form>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            {ready
              ? "Abra esta página pelo link enviado ao seu e-mail. Se o link expirou, peça outro na tela de entrada."
              : "Carregando..."}
          </p>
        )}
      </div>
    </div>
  );
}
