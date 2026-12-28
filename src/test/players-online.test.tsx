import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { PlayersOnline } from "@/game/online/PlayersOnline";
import type { OnlineInvite } from "@/game/online/OnlinePresence";

const { request, update, state } = vi.hoisted(() => ({
  request: vi.fn(),
  update: vi.fn(),
  state: { invites: [] as OnlineInvite[] },
}));

vi.mock("@/lib/hybrid-backend", () => ({ hybridEnabled: true, hybridRequest: request }));
vi.mock("@/game/online/OnlinePresence", () => ({
  useOnlinePresence: () => ({ summary: { total: 2, invites: state.invites }, error: "", update }),
}));
vi.mock("@tanstack/react-router", () => ({ Link: () => <a href="/ranqueado">Abrir disputa</a> }));

beforeEach(() => {
  state.invites = [];
  request.mockReset();
  request.mockImplementation(async (action: string) => {
    if (action === "online.directory") return {
      players: [{ uid: "rival", name: "Jogador B", points: 1400, status: "lobby" }],
      more: false, blocked: [],
    };
    if (action === "profile.visibility.get") return { profile: "public", ghost: "private" };
    if (action === "online.answer") return { ok: true, room: "4130", match: null };
    return { ok: true };
  });
});

function renderDirectory() {
  const create = vi.fn(async () => "4130");
  const openHosted = vi.fn();
  const enter = vi.fn(async () => {});
  const startRanked = vi.fn(async () => {});
  render(<QueryClientProvider client={new QueryClient()}>
    <PlayersOnline uid="me" {...{ create, openHosted, enter, startRanked }} />
  </QueryClientProvider>);
  fireEvent.click(screen.getByRole("button", { name: /Jogadores online · 2/ }));
  return { create, openHosted, enter };
}

it("shows the player's rank and sends a ranked invite from the directory", async () => {
  renderDirectory();
  expect(await screen.findByText("Jogador B")).toBeInTheDocument();
  expect(screen.getByRole("img", { name: "Emblema Prata" })).toBeInTheDocument();
  fireEvent.click(screen.getByRole("button", { name: "Convidar ranqueado" }));
  await waitFor(() => expect(request).toHaveBeenCalledWith("online.invite", { other: "rival", kind: "ranked" }, "me"));
});

it("opens a host's new room directly after accepting the casual invitation", async () => {
  state.invites = [{ id: "invite", name: "Jogador B", from: "rival", to: "me", state: "pending",
    kind: "duel", room: null, match: null }];
  const { create, openHosted, enter } = renderDirectory();
  fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
  await waitFor(() => expect(openHosted).toHaveBeenCalledWith("4130"));
  expect(create).toHaveBeenCalledOnce();
  expect(enter).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledWith("online.answer", { other: "rival", id: "invite", accept: true, room: "4130" }, "me");
});
