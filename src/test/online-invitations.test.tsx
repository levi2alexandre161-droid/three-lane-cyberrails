import { fireEvent, render, screen, waitFor } from "@testing-library/react";
import { beforeEach, expect, it, vi } from "vitest";
import { OnlineInvitations } from "@/game/online/OnlineInvitations";
import type { OnlineInvite } from "@/game/online/OnlinePresence";

const { request, update, state } = vi.hoisted(() => ({
  request: vi.fn(),
  update: vi.fn(),
  state: { invites: [] as OnlineInvite[] },
}));

vi.mock("@/lib/hybrid-backend", () => ({ hybridEnabled: true, hybridRequest: request }));
vi.mock("@/game/online/OnlinePresence", () => ({
  useOnlinePresence: () => ({ summary: { invites: state.invites }, error: "", update }),
}));
vi.mock("@tanstack/react-router", () => ({ Link: () => <a href="/ranqueado">Abrir disputa</a> }));

beforeEach(() => {
  state.invites = [];
  request.mockReset();
  request.mockImplementation(async (action: string) => {
    if (action === "online.answer") return { ok: true, room: "4130", match: null };
    return { ok: true };
  });
});

function renderInvitations() {
  const create = vi.fn(async () => "4130");
  const openHosted = vi.fn();
  const enter = vi.fn(async () => {});
  const startRanked = vi.fn(async () => {});
  render(<OnlineInvitations uid="me" {...{ create, openHosted, enter, startRanked }} />);
  return { create, openHosted, enter };
}

it("keeps the lobby clear when there are no active invites", () => {
  renderInvitations();
  expect(screen.queryByRole("button", { name: /Convites de jogo|Jogadores online/ })).not.toBeInTheDocument();
  expect(request).not.toHaveBeenCalled();
});

it("opens a host's new room directly after accepting the casual invitation", async () => {
  state.invites = [{ id: "invite", name: "Jogador B", from: "rival", to: "me", state: "pending",
    kind: "duel", room: null, match: null }];
  const { create, openHosted, enter } = renderInvitations();
  fireEvent.click(screen.getByRole("button", { name: /Convites de jogo/ }));
  fireEvent.click(screen.getByRole("button", { name: "Aceitar" }));
  await waitFor(() => expect(openHosted).toHaveBeenCalledWith("4130"));
  expect(create).toHaveBeenCalledOnce();
  expect(enter).not.toHaveBeenCalled();
  expect(request).toHaveBeenCalledWith("online.answer", { other: "rival", id: "invite", accept: true, room: "4130" }, "me");
});
