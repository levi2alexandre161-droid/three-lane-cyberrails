import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import {
  Outlet,
  Link,
  createRootRouteWithContext,
  useRouter,
  useRouterState,
  HeadContent,
  Scripts,
  type ErrorComponentProps,
} from "@tanstack/react-router";
import { useEffect, useState, type ReactNode } from "react";

import appCss from "../styles.css?url";
import { reportLovableError } from "../lib/lovable-error-reporting";
import { offlineMessage, useOnline } from "../lib/offline";
import { AuthProvider } from "../lib/auth";
import { Toaster } from "../components/ui/sonner";

function NotFoundComponent() {
  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-7xl font-bold text-foreground">404</h1>
        <h2 className="mt-4 text-xl font-semibold text-foreground">Página não encontrada</h2>
        <p className="mt-2 text-sm text-muted-foreground">Esta página não existe ou foi movida.</p>
        <div className="mt-6">
          <Link
            to="/"
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Voltar ao início
          </Link>
        </div>
      </div>
    </div>
  );
}

function ErrorComponent({ error, reset }: ErrorComponentProps) {
  console.error(error);
  const router = useRouter();
  useEffect(() => {
    reportLovableError(error, { boundary: "tanstack_root_error_component" });
  }, [error]);

  return (
    <div className="flex min-h-screen items-center justify-center bg-background px-4">
      <div className="max-w-md text-center">
        <h1 className="text-xl font-semibold tracking-tight text-foreground">
          Esta página não carregou
        </h1>
        <p className="mt-2 text-sm text-muted-foreground">
          Algo deu errado. Tente de novo ou volte ao início.
        </p>
        <div className="mt-6 flex flex-wrap justify-center gap-2">
          <button
            onClick={() => {
              router.invalidate();
              reset();
            }}
            className="inline-flex items-center justify-center rounded-md bg-primary px-4 py-2 text-sm font-medium text-primary-foreground transition-colors hover:bg-primary/90"
          >
            Tentar de novo
          </button>
          <a
            href="/"
            className="inline-flex items-center justify-center rounded-md border border-input bg-background px-4 py-2 text-sm font-medium text-foreground transition-colors hover:bg-accent"
          >
            Voltar ao início
          </a>
        </div>
      </div>
    </div>
  );
}

export const Route = createRootRouteWithContext<{ queryClient: QueryClient }>()({
  head: () => ({
    // Replace these placeholders with the app's name and description when first building the app.
    // Each content route, / included, must still set its own head(). Never add og:image or
    // twitter:image here: every page without its own would inherit the root's preview image.
    meta: [
      { charSet: "utf-8" },
      { name: "viewport", content: "width=device-width, initial-scale=1" },
      { title: "CYBER RAILS" },
      {
        name: "description",
        content: "CYBER RAILS: jogo runner 3D com trens em movimento, personagens e ranking.",
      },
      { name: "theme-color", content: "#0b0920" },
      { property: "og:title", content: "CYBER RAILS" },
      {
        property: "og:description",
        content: "Jogo runner 3D com trens em movimento, personagens e ranking.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
    links: [
      {
        rel: "stylesheet",
        href: appCss,
      },
      { rel: "icon", href: "/favicon.svg", type: "image/svg+xml" },
      { rel: "manifest", href: "/manifest.json" },
      { rel: "apple-touch-icon", href: "/icon-192.png" },
    ],
  }),
  shellComponent: RootShell,
  component: RootComponent,
  notFoundComponent: NotFoundComponent,
  errorComponent: ErrorComponent,
});

function RootShell({ children }: { children: ReactNode }) {
  return (
    <html lang="pt-BR">
      <head>
        <HeadContent />
      </head>
      <body>
        {children}
        <Scripts />
      </body>
    </html>
  );
}

// Temporary maintenance: 25/12/2026 00:00 Brasilia. Remove only after approval.
const MAINTENANCE_START = Date.parse("2026-12-25T03:00:00Z");

function MaintenanceScreen() {
  return (
    <main className="grid min-h-dvh place-items-center bg-[#0b0920] p-6 text-center text-white">
      <section className="max-w-md space-y-5">
        <h1 className="text-4xl font-black tracking-widest text-cyan-300">CYBER RAILS</h1>
        <h2 className="text-2xl font-bold">Em manutenção</h2>
        <p>Estamos atualizando nossos servidores para melhorar a estabilidade do jogo.</p>
        <p className="text-sm text-cyan-200">Previsão de retorno: 25/12, durante a tarde.</p>
        <p className="text-sm text-gray-300">Eu, Levi, criador do jogo, peço desculpas pelo transtorno. Estamos trabalhando para que, após a manutenção, esse problema não volte a ocorrer. Obrigado pela paciência!</p>
      </section>
    </main>
  );
}

function RootComponent() {
  const [maintenance, setMaintenance] = useState(false);
  useEffect(() => {
    const check = () => setMaintenance(Date.now() >= MAINTENANCE_START);
    check();
    const timer = window.setInterval(check, 1000);
    window.addEventListener("focus", check);
    document.addEventListener("visibilitychange", check);
    return () => {
      window.clearInterval(timer);
      window.removeEventListener("focus", check);
      document.removeEventListener("visibilitychange", check);
    };
  }, []);
  return maintenance ? <MaintenanceScreen /> : <ActiveGameRoot />;
}

function ActiveGameRoot() {
  const { queryClient } = Route.useRouteContext();
  const online = useOnline();
  const path = useRouterState({ select: state => state.location.pathname });
  useEffect(() => {
    if (import.meta.env.PROD && "serviceWorker" in navigator) {
      void navigator.serviceWorker.register("/sw.js").catch(console.error);
    }
  }, []);

  return (
    <QueryClientProvider client={queryClient}>
      {/* Required: nested routes render here. Removing <Outlet /> breaks all child routes. */}
      <AuthProvider>
        {!online && path !== "/" ? (
          <main className="grid min-h-dvh place-content-center gap-5 p-6 text-center">
            <p>{offlineMessage}</p>
            <Link className="text-cyan-300" to="/">Voltar ao jogo</Link>
          </main>
        ) : <Outlet />}
      </AuthProvider>
      <Toaster theme="dark" position="top-center" richColors />
    </QueryClientProvider>
  );
}
