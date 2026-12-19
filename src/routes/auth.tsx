import { createFileRoute, Link, useNavigate } from "@tanstack/react-router";
import { useEffect, useState, type FormEvent } from "react";
import { toast } from "sonner";
import { GoogleButton } from "@/components/GoogleButton";
import { Logo } from "@/components/Logo";
import { Button } from "@/components/ui/button";
import { Input } from "@/components/ui/input";
import { Label } from "@/components/ui/label";
import { supabase } from "@/integrations/supabase/client";
import { useAuth } from "@/lib/auth";

export const Route = createFileRoute("/auth")({
  head: () => ({
    meta: [
      { title: "Entrar — Neon Rails" },
      {
        name: "description",
        content:
          "Entre ou crie sua conta no Neon Rails para guardar moedas, personagens e recordes.",
      },
      { property: "og:title", content: "Entrar — Neon Rails" },
      {
        property: "og:description",
        content: "Crie sua conta para guardar moedas, personagens e recordes.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary" },
    ],
  }),
  component: AuthPage,
});

type Mode = "signin" | "signup" | "forgot";

function AuthPage() {
  const { user } = useAuth();
  const navigate = useNavigate();
  const [mode, setMode] = useState<Mode>("signin");
  const [name, setName] = useState("");
  const [email, setEmail] = useState("");
  const [password, setPassword] = useState("");
  const [busy, setBusy] = useState(false);
  const [notice, setNotice] = useState<string | null>(null);

  useEffect(() => {
    if (user) void navigate({ to: "/", replace: true });
  }, [user, navigate]);

  const submit = async (e: FormEvent) => {
    e.preventDefault();
    setBusy(true);
    setNotice(null);
    try {
      if (mode === "signin") {
        const { error } = await supabase.auth.signInWithPassword({ email: email.trim(), password });
        if (error)
          throw new Error(
            error.message === "Email not confirmed"
              ? "Confirme seu e-mail antes de entrar."
              : "E-mail ou senha incorretos.",
          );
      } else if (mode === "signup") {
        if (name.trim().length < 3) throw new Error("O nome precisa ter pelo menos 3 caracteres.");
        if (password.length < 8) throw new Error("A senha precisa ter pelo menos 8 caracteres.");
        const { data, error } = await supabase.auth.signUp({
          email: email.trim(),
          password,
          options: { emailRedirectTo: window.location.origin, data: { display_name: name.trim() } },
        });
        if (error)
          throw new Error("Não foi possível criar a conta. Verifique os dados e tente de novo.");
        if (!data.session)
          setNotice(
            "Conta criada! Abra o link que enviamos para o seu e-mail para confirmar e depois entre.",
          );
      } else {
        const { error } = await supabase.auth.resetPasswordForEmail(email.trim(), {
          redirectTo: `${window.location.origin}/reset-password`,
        });
        if (error) throw new Error("Não foi possível enviar o e-mail. Tente de novo em instantes.");
        setNotice("Se este e-mail tiver uma conta, enviamos um link para criar uma nova senha.");
      }
    } catch (err) {
      toast.error(err instanceof Error ? err.message : "Algo deu errado.");
    } finally {
      setBusy(false);
    }
  };

  return (
    <div className="grid min-h-screen place-items-center px-4 py-8">
      <div className="rise-in panel w-full max-w-sm p-6">
        <Link to="/" aria-label="Voltar ao jogo">
          <Logo />
        </Link>
        <h1 className="mt-5 text-2xl font-bold">
          {mode === "signin" ? "Entrar" : mode === "signup" ? "Criar conta" : "Recuperar senha"}
        </h1>
        <p className="mt-1 text-sm text-muted-foreground">
          {mode === "forgot"
            ? "Enviaremos um link para você criar uma nova senha."
            : "Guarde suas moedas, personagens e recordes."}
        </p>

        <form onSubmit={(e) => void submit(e)} className="mt-5 grid gap-3">
          {mode === "signup" && (
            <div className="grid gap-1.5">
              <Label htmlFor="name">Nome de jogador</Label>
              <Input
                id="name"
                value={name}
                onChange={(e) => setName(e.target.value)}
                maxLength={24}
                required
                autoComplete="nickname"
              />
            </div>
          )}
          <div className="grid gap-1.5">
            <Label htmlFor="email">E-mail</Label>
            <Input
              id="email"
              type="email"
              value={email}
              onChange={(e) => setEmail(e.target.value)}
              required
              autoComplete="email"
            />
          </div>
          {mode !== "forgot" && (
            <div className="grid gap-1.5">
              <Label htmlFor="password">Senha</Label>
              <Input
                id="password"
                type="password"
                value={password}
                onChange={(e) => setPassword(e.target.value)}
                required
                autoComplete={mode === "signin" ? "current-password" : "new-password"}
              />
            </div>
          )}
          {notice && <p className="rounded-lg bg-accent p-3 text-sm">{notice}</p>}
          <Button type="submit" variant="hero" size="lg" disabled={busy}>
            {mode === "signin" ? "Entrar" : mode === "signup" ? "Criar conta" : "Enviar link"}
          </Button>
        </form>

        {mode !== "forgot" && (
          <>
            <div className="my-4 flex items-center gap-3 text-xs text-muted-foreground">
              <span className="h-px flex-1 bg-border" /> ou{" "}
              <span className="h-px flex-1 bg-border" />
            </div>
            <GoogleButton />
          </>
        )}

        <div className="mt-5 grid gap-1 text-center text-sm">
          {mode === "signin" && (
            <>
              <button
                type="button"
                className="cursor-pointer text-azure hover:underline"
                onClick={() => setMode("signup")}
              >
                Não tem conta? Criar conta
              </button>
              <button
                type="button"
                className="cursor-pointer text-muted-foreground hover:underline"
                onClick={() => setMode("forgot")}
              >
                Esqueci minha senha
              </button>
            </>
          )}
          {mode !== "signin" && (
            <button
              type="button"
              className="cursor-pointer text-azure hover:underline"
              onClick={() => setMode("signin")}
            >
              Já tenho conta — entrar
            </button>
          )}
        </div>
      </div>
    </div>
  );
}
