import {
  applyActionCode,
  confirmPasswordReset,
  getAuth,
  verifyPasswordResetCode,
} from "firebase/auth";
import { useQueryClient } from "@tanstack/react-query";
import { createFileRoute, Link, useNavigate, useSearch } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { auth } from "@/lib/firebase";

export const Route = createFileRoute("/reset-password")({
  validateSearch: (s: Record<string, unknown>) => ({
    mode: typeof s["mode"] === "string" ? s["mode"] : null,
    oobCode: typeof s["oobCode"] === "string" ? s["oobCode"] : null,
  }),
  head: () => ({
    meta: [
      { title: "Nova senha — CYBER RAILS" },
      { name: "description", content: "Defina uma nova senha para a sua conta do CYBER RAILS." },
      { name: "robots", content: "noindex" },
      { property: "og:title", content: "Nova senha — CYBER RAILS" },
      { property: "og:description", content: "Defina uma nova senha para a sua conta." },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: ResetPassword,
});

// The e-mail link lands here with ?mode=resetPassword&oobCode=...; the code is
// exchanged for the new password. Other modes (verify e-mail) are confirmed and dismissed.
function ResetPassword() {
  const { oobCode, mode } = useSearch({ from: "/reset-password" });
  const navigate = useNavigate();
  const queryClient = useQueryClient();
  const [email, setEmail] = useState<string | null>(null);
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [done, setDone] = useState(false);

  const isReset = mode === "resetPassword" && !!oobCode;
  const isVerify = mode === "verifyEmail" && !!oobCode;

  useEffect(() => {
    if (!oobCode) return;
    if (mode === "verifyEmail") {
      void applyActionCode(auth(), oobCode)
        .then(() => {
          toast.success("E-mail confirmado! Agora é só entrar.");
          void navigate({ to: "/auth", replace: true });
        })
        .catch(() => toast.error("Link inválido ou expirado. Peça outro na tela de entrada."));
    }
    if (isReset) {
      void verifyPasswordResetCode(auth(), oobCode)
        .then(setEmail)
        .catch(() => toast.error("Link inválido ou expirado. Peça outro na tela de entrada."));
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [oobCode, mode]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    if (password.length < 8) {
      toast.error("A senha precisa ter pelo menos 8 caracteres.");
      return;
    }
    setBusy(true);
    try {
      await confirmPasswordReset(auth(), oobCode!, password);
      setDone(true);
      toast.success("Senha atualizada! Entre com a nova senha.");
      await navigate({ to: "/auth", replace: true });
    } catch {
      toast.error("Não foi possível salvar a nova senha. Peça um novo link.");
    } finally {
      setBusy(false);
    }
  };

  if (isVerify) {
    return (
      <div className="grid min-h-screen place-items-center px-4 py-8">
        <div className="rise-in panel w-full max-w-sm p-6 text-center">
          <Logo />
          <p className="mt-4 text-sm text-muted-foreground">Confirmando o seu e-mail...</p>
        </div>
      </div>
    );
  }

  return (
    <div className="grid min-h-screen place-items-center px-4 py-8">
      <div className="rise-in panel w-full max-w-sm p-6">
        <Link to="/" aria-label="Voltar ao jogo">
          <Logo />
        </Link>
        <h1 className="mt-5 text-2xl font-bold">Nova senha</h1>
        {email ? (
          <>
            <p className="mt-1 text-sm text-muted-foreground">Redefinindo a senha de {email}.</p>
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
              <Button type="submit" variant="hero" size="lg" disabled={busy || done}>
                Salvar senha
              </Button>
            </form>
          </>
        ) : (
          <p className="mt-3 text-sm text-muted-foreground">
            Abra esta página pelo link enviado ao seu e-mail. Se o link expirou, peça outro na tela
            de entrada.
          </p>
        )}
      </div>
    </div>
  );
}
