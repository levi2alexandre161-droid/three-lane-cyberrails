import { beforeEach, describe, expect, it } from "vitest";
import {
  forgetProfile,
  readProfile,
  readStats,
  rememberProfile,
  saveLocalRun,
} from "../lib/offline";
import { DEFAULT_MAP } from "../lib/data";
import { rewardFor } from "../game/sim/reward";

describe("corrida offline", () => {
  beforeEach(() => localStorage.clear());

  it("mantém recorde máximo e acumula só as moedas do jogador local", () => {
    expect(saveLocalRun("uid:a", 21000)?.newRecord).toBe(true);
    expect(saveLocalRun("uid:a", 8500)?.newRecord).toBe(false);
    expect(readStats("uid:a")).toEqual({ best: 21000, coins: rewardFor(21000) + rewardFor(8500) });
    expect(readStats("uid:b")).toEqual({ best: 0, coins: 0 });
    expect(readStats("guest")).toEqual({ best: 0, coins: 0 });
  });

  it("recupera equipamento e limpa o perfil ao sair, sem apagar a pontuação local", () => {
    const gear = { skin: "volt", trail: "gold", map: DEFAULT_MAP };
    rememberProfile("a", gear);
    expect(readProfile()).toEqual({ uid: "a", ...gear });
    saveLocalRun("uid:a", 4000);
    forgetProfile();
    expect(readProfile()).toBeNull();
    expect(readStats("uid:a").best).toBe(4000);
  });

  it("soma dez moedas por estrela ao saldo local sem alterar o recorde", () => {
    expect(saveLocalRun("guest", 12000, 3)?.coins).toBe(rewardFor(12000) + 30);
    expect(readStats("guest").best).toBe(12000);
  });

  it("ignora dados locais inválidos", () => {
    localStorage.setItem("cyberrails.offlineProfile", "{}");
    localStorage.setItem("offline_stats", "{");
    expect(readProfile()).toBeNull();
    expect(saveLocalRun("guest", 3100)?.coins).toBe(3);
  });
});

it("does not create an offline record for a private creator run", () => {
  localStorage.clear();
  const result = saveLocalRun("uid:creator", 90000, 2, true, 3);
  expect(result?.best).toBe(0);
  expect(result?.newRecord).toBe(false);
  expect(result?.coins).toBe(rewardFor(90000) + 50);
});
