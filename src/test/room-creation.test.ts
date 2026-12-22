import { beforeEach, describe, expect, it, vi } from "vitest";
import { createRoom, joinRoom } from "@/game/online/rooms";
import { DEFAULT_MAP } from "@/lib/data";

const mocks = vi.hoisted(() => ({
  token: vi.fn(),
  get: vi.fn(),
  transaction: vi.fn(),
  update: vi.fn(),
  user: { uid: "alice", getIdTokenResult: vi.fn() },
}));
vi.mock("@/lib/firebase", () => ({
  auth: () => ({ currentUser: mocks.user }),
  realtime: () => ({}),
  db: () => ({}),
}));
vi.mock("firebase/database", () => ({
  ref: (_db: unknown, path: string) => path,
  get: mocks.get,
  runTransaction: mocks.transaction,
  update: mocks.update,
  serverTimestamp: () => ({ ".sv": "timestamp" }),
  onDisconnect: vi.fn(),
}));
const player = { name: "Alice", skin: "volt", ready: false, connected: true };
const snap = (value: unknown) => ({ exists: () => value != null, val: () => value });
beforeEach(() => {
  vi.clearAllMocks();
  mocks.user.uid = "alice";
  mocks.user.getIdTokenResult.mockResolvedValue({ claims: { email_verified: true } });
  mocks.get.mockResolvedValue(snap(null));
  mocks.transaction.mockResolvedValue({ committed: true });
});

describe("salas 1v1", () => {
  it("atualiza o token e cria uma sala com o mapa e jogador", async () => {
    const code = await createRoom("alice", player, DEFAULT_MAP);
    expect(mocks.user.getIdTokenResult).toHaveBeenCalledWith(true);
    expect(code).toMatch(/^\d{4}$/);
    const make = mocks.transaction.mock.calls[0]![1];
    expect(make(null)).toMatchObject({
      host: "alice",
      map: DEFAULT_MAP,
      players: { alice: player },
    });
    expect(make({ host: "bob" })).toBeUndefined();
  });
  it("pede verificação quando o token não tem e-mail confirmado", async () => {
    mocks.user.getIdTokenResult.mockResolvedValue({ claims: { email_verified: false } });
    await expect(createRoom("alice", player, DEFAULT_MAP)).rejects.toThrow("Confirme seu e-mail");
    expect(mocks.transaction).not.toHaveBeenCalled();
  });
  it("distingue recusa das regras de falha de sessão", async () => {
    mocks.get.mockRejectedValue(
      Object.assign(new Error("Permission denied"), { code: "PERMISSION_DENIED" }),
    );
    await expect(createRoom("alice", player, DEFAULT_MAP)).rejects.toThrow(
      "Realtime Database recusou o acesso",
    );
    mocks.user.uid = "outro";
    await expect(createRoom("alice", player, DEFAULT_MAP)).rejects.toThrow("sessão expirou");
  });
  it("tenta outro código quando a sala já existe ou é ocupada durante a gravação", async () => {
    mocks.get
      .mockResolvedValueOnce(snap({ host: "bob" }))
      .mockResolvedValueOnce(snap(null))
      .mockResolvedValueOnce(snap({ host: "bob" }))
      .mockResolvedValue(snap(null));
    mocks.transaction
      .mockRejectedValueOnce(
        Object.assign(new Error("Permission denied"), { code: "PERMISSION_DENIED" }),
      )
      .mockResolvedValueOnce({ committed: true });
    await expect(createRoom("alice", player, DEFAULT_MAP)).resolves.toMatch(/^\d{4}$/);
    expect(mocks.transaction).toHaveBeenCalledTimes(2);
  });
  it("permite entrar após atualizar o token", async () => {
    mocks.get.mockResolvedValue(snap({ host: "bob" }));
    await joinRoom("alice", player, "1234");
    expect(mocks.update).toHaveBeenCalledWith("duels/1234/players/alice", player);
  });
});
