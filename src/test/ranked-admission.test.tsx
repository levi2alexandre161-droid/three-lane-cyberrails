import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BackendError } from "@/lib/hybrid-backend";
import { Route } from "@/routes/ranqueado";

const { request } = vi.hoisted(() => ({ request: vi.fn() }));
vi.mock("@/lib/hybrid-backend", () => ({
  BackendError: class extends Error {
    constructor(
      public status: number,
      message: string,
    ) {
      super(message);
    }
  },
  hybridEnabled: true,
  hybridRequest: request,
  watchHybrid: () => () => {},
}));
vi.mock("@/lib/data", () => ({
  DEFAULT_MAP: {},
  useMe: () => ({
    user: { id: "player" },
    ready: true,
    loading: false,
    me: { profile: { equipped_skin: "corredor" } },
  }),
}));
vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: () => <a href="/">Lobby</a>,
}));
vi.mock("@/game/scene/GameCanvas", () => ({ default: () => <div>Corrida aberta</div> }));

const RankedPage = Route.options.component!;
const stats = { wins: 0, losses: 0, draws: 0 };
function showRanked() {
  return render(
    <QueryClientProvider client={new QueryClient()}>
      <RankedPage />
    </QueryClientProvider>,
  );
}

beforeEach(() => request.mockReset());

it("mostra a abertura da partida e monta a corrida ao escolher IA", async () => {
  let allowStart!: (reply: unknown) => void;
  const admission = new Promise((resolve) => {
    allowStart = resolve;
  });
  request.mockImplementation((action: string) =>
    action === "ranked.profile"
      ? Promise.resolve({ points: 0, online: stats, ai: stats })
      : action === "ranked.start"
        ? admission
        : Promise.resolve({ match: null, queued: false }),
  );
  showRanked();
  fireEvent.click(await screen.findByRole("button", { name: /IA Fácil/ }));
  expect(screen.getByRole("status")).toHaveTextContent(/Abrindo partida.*Fácil/);
  expect(request).toHaveBeenCalledWith("ranked.start", { mode: "easy" }, "player");
  allowStart({
    queued: false,
    match: {
      id: "match",
      mode: "easy",
      seed: 42,
      starts: 6000,
      serverTime: 1000,
      submitted: false,
      result: null,
    },
  });
  expect(await screen.findByText("Corrida aberta")).toBeInTheDocument();
});

it("explica a API antiga e permite recarregar a classificação", async () => {
  request.mockImplementation((action: string) =>
    action === "ranked.profile"
      ? Promise.reject(new BackendError(404, "Não foi possível concluir."))
      : Promise.resolve({ match: null, queued: false }),
  );
  showRanked();
  expect(await screen.findByRole("alert")).toHaveTextContent(/servidor.*ainda não tem/);
  request.mockResolvedValueOnce({ points: 0, online: stats, ai: stats });
  fireEvent.click(screen.getByRole("button", { name: "Tentar novamente" }));
  await waitFor(() => expect(screen.getByRole("button", { name: /IA Médio/ })).toBeEnabled());
});
