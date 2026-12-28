import { Link } from "@tanstack/react-router";
import { Gamepad2, ShoppingBag, Ticket, Trophy, Shield } from "lucide-react";
import type { ReactNode } from "react";
import { useMe } from "@/lib/data";
import { CoinIcon, PlayerName } from "./Badges";
import { Logo } from "./Logo";
import { ThemeToggle } from "./ThemeToggle";

const linkClass =
  "inline-flex items-center gap-1.5 rounded-lg px-3 py-2 text-sm font-medium text-muted-foreground transition-colors hover:bg-accent hover:text-foreground";
const active = { className: "bg-accent text-foreground" };

export function SiteShell({
  title,
  subtitle,
  children,
  wide = false,
  clean = false,
}: {
  title: string;
  subtitle?: string;
  children: ReactNode;
  wide?: boolean;
  clean?: boolean;
}) {
  const { me } = useMe();
  return (
    <div className={clean ? "site-shell clean-game min-h-screen" : "site-shell min-h-screen"}>
      <header
        className={`sticky top-0 z-20 border-b border-border ${clean ? "bg-background/90" : "bg-background/80 backdrop-blur-md"}`}
      >
        <div className="mx-auto grid max-w-5xl grid-cols-[minmax(0,1fr)_auto] items-center gap-3 px-4 py-3">
          <Link to="/" aria-label="CYBER RAILS — início">
            <Logo />
          </Link>
          <div className="flex items-center gap-2">
          {me ? (
            <div className="flex min-w-0 items-center gap-3">
              <PlayerName
                name={me.profile.display_name}
                badges={me.badges}
                rank={me.rank}
                showTitle={false}
                className="hidden max-w-40 text-sm sm:inline-flex"
              />
              <span
                className="flex shrink-0 items-center gap-1 font-display text-lg font-bold text-gold"
                data-testid="coins"
              >
                <CoinIcon /> {me.profile.coins}
              </span>
            </div>
          ) : (
            <Link to="/auth" className={linkClass}>
              Entrar
            </Link>
          )}
          <ThemeToggle iconOnly />
          </div>
        </div>
        <nav className="mx-auto flex max-w-5xl gap-1 overflow-x-auto px-3 pb-2">
          <Link to="/" className={linkClass}>
            <Gamepad2 className="size-4" /> Jogar
          </Link>
          <Link to="/loja" className={linkClass} activeProps={active}>
            <ShoppingBag className="size-4" /> Loja
          </Link>
          <Link to="/codigos" className={linkClass} activeProps={active}>
            <Ticket className="size-4" /> Códigos
          </Link>
          <Link to="/ranking" className={linkClass} activeProps={active}>
            <Trophy className="size-4" /> Ranking
          </Link>
          {me?.isAdmin && (
            <Link to="/admin" className={linkClass} activeProps={active}>
              <Shield className="size-4" /> Admin
            </Link>
          )}
        </nav>
      </header>
      <main className={`mx-auto px-4 py-6 ${wide ? "max-w-5xl" : "max-w-3xl"}`}>
        <h1 className="text-3xl font-bold">{title}</h1>
        {subtitle ? <p className="mt-1 text-sm text-muted-foreground">{subtitle}</p> : null}
        <div className="mt-6">{children}</div>
      </main>
    </div>
  );
}

export function SignInPrompt({ text }: { text: string }) {
  return (
    <div className="panel p-6 text-center">
      <p className="text-muted-foreground">{text}</p>
      <Link
        to="/auth"
        className="mt-4 inline-flex h-11 items-center rounded-lg bg-brand px-6 font-semibold text-primary-foreground shadow-glow"
      >
        Entrar ou criar conta
      </Link>
    </div>
  );
}
