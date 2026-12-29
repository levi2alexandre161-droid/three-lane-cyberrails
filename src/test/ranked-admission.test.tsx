import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { BackendError } from "@/lib/hybrid-backend";
import { Route } from "@/routes/ranqueado";
import type { Action, SimState } from "@/game/sim/sim";
import { RANKED_HZ } from "../../supabase/functions/_shared/runner/competitive";

type TrackProps = {
  actions: { current: Action[] };
  sim: { current: SimState };
  rankedStep: (delta: number, actions: Action[]) => void;
};

const { request, input } = vi.hoisted(() => ({
  request: vi.fn(),
  input: { track: null as TrackProps | null },
}));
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
vi.mock("@/game/scene/GameCanvas", () => ({
  default: (props: TrackProps) => {
    input.track = props;
    return <div data-testid="pista">Corrida aberta</div>;
  },
}));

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

it.each([
  { label: "Fácil", mode: "easy", botVersion: 2 },
  { label: "Difícil", mode: "hard", botVersion: 5 },
  { label: "Impossível", mode: "impossible", botVersion: 5 },
])("mostra a abertura e monta a corrida contra a IA $label", async ({ label, mode, botVersion }) => {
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
  fireEvent.click(await screen.findByRole("button", { name: new RegExp("IA " + label) }));
  expect(screen.getByRole("status")).toHaveTextContent(new RegExp("Abrindo partida.*" + label));
  expect(request).toHaveBeenCalledWith("ranked.start", { mode, botVersion, courseVersion: 2 }, "player");
  allowStart({
    queued: false,
    match: {
      id: "match",
      mode,
      botVersion,
      courseVersion: 2,
      seed: 42,
      starts: 6000,
      serverTime: 1000,
      submitted: false,
      result: null,
    },
  });
  expect(await screen.findByText("Corrida aberta")).toBeInTheDocument();
  expect(screen.getByText(new RegExp("IA " + label))).toBeInTheDocument();
});

it.each([
  { label: "Difícil", mode: "hard", duration: 210, clock: "Até 3 min 30 s", reward: "+200" },
  { label: "Impossível", mode: "impossible", duration: 360, clock: "Até 6 min", reward: "+300" },
] as const)("mantém a corrida contra $label jogável até o limite do servidor", async ({ label, mode, duration, clock, reward }) => {
  const limit = duration * RANKED_HZ;
  request.mockImplementation((action: string) => action === "ranked.profile"
    ? Promise.resolve({ points: 0, online: stats, ai: stats })
    : Promise.resolve({
      queued: false,
      match: {
        id: "endurance", mode, seed: 1, botVersion: 5, courseVersion: 2,
        starts: 1000, serverTime: 1000, limitTicks: limit, submitted: false, result: null,
      },
    }));
  showRanked();
  const button = await screen.findByRole("button", { name: new RegExp("IA " + label) });
  expect(button).toHaveTextContent(clock);
  expect(button).toHaveTextContent(reward);
  fireEvent.click(button);
  await screen.findByTestId("pista");
  const { sim, rankedStep } = input.track!;
  sim.current.nextSpawnAt = Infinity;
  for (let tick = 1; tick < limit; tick++) rankedStep(1 / RANKED_HZ, []);
  expect(sim.current.dead).toBe(false);
  rankedStep(1 / RANKED_HZ, []);
  expect(sim.current.dead).toBe(true);
  expect(sim.current.time).toBeCloseTo(duration);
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

it("aceita o deslize no toque após soltar o dedo e pisca apenas a tecla WASD utilizada", async () => {
  request.mockImplementation((action: string) => {
    if (action === "ranked.profile")
      return Promise.resolve({ points: 32, online: stats, ai: stats });
    if (action === "ranked.start")
      return Promise.resolve({
        queued: false,
        match: {
          id: "match",
          mode: "medium",
          seed: 42,
          starts: 1000,
          serverTime: 1000,
          submitted: false,
          result: null,
        },
      });
    return Promise.resolve({ match: null, queued: false });
  });
  showRanked();
  fireEvent.click(await screen.findByRole("button", { name: /IA Médio/ }));
  const track = await screen.findByTestId("pista");
  expect(screen.queryByRole("button", { name: "Pular" })).not.toBeInTheDocument();

  fireEvent.keyDown(window, { code: "ArrowUp" });
  expect(input.track?.actions.current).toEqual([]);
  fireEvent.keyDown(window, { code: "KeyW" });
  expect(input.track?.actions.current).toEqual(["jump"]);
  expect(screen.getByText("W")).toHaveClass("motion-safe:animate-[wasd-tap_260ms_ease-out]");

  function finger(type: string, x: number, y: number) {
    const event = new MouseEvent(type, { bubbles: true, clientX: x, clientY: y, button: 0 });
    Object.defineProperties(event, { pointerType: { value: "touch" }, pointerId: { value: 7 } });
    fireEvent(track, event);
  }
  finger("pointerdown", 30, 55);
  finger("pointermove", 90, 55);
  finger("pointermove", 103, 55);
  finger("pointermove", 99, 55);
  expect(input.track?.actions.current).toEqual(["jump", "right"]);
  finger("pointermove", 89, 55);
  expect(input.track?.actions.current).toEqual(["jump", "right", "left"]);
  finger("pointermove", 76, 55);
  finger("pointermove", 90, 55);
  expect(input.track?.actions.current).toEqual(["jump", "right", "left", "right"]);
  finger("pointerup", 140, 55);
  expect(input.track?.actions.current).toEqual(["jump", "right", "left", "right"]);
  expect(screen.queryByText("W")).not.toBeInTheDocument();
  finger("pointerdown", 30, 55);
  finger("pointerup", 30, 100);
  expect(input.track?.actions.current).toEqual(["jump", "right", "left", "right", "slide"]);
});
