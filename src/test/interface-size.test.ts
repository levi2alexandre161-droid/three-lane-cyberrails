import { afterEach, expect, it } from "vitest";
import { applyInterfaceSize, INTERFACE_SCALE, interfaceSize, readInterfaceSize, PREFERENCES_KEY } from "@/game/interface-size";
import { readPreferences } from "@/game/Settings";

afterEach(() => {
  localStorage.removeItem(PREFERENCES_KEY);
  delete document.documentElement.dataset["interfaceSize"];
});

it("restaura o tamanho Médio por padrão e em valores inválidos", () => {
  expect(readPreferences().interfaceSize).toBe("medium");
  expect(readInterfaceSize()).toBe("medium");
  expect(interfaceSize("invalid")).toBe("medium");
});

it("lê os três tamanhos do armazenamento e aplica cada um imediatamente", () => {
  const sizes = ["small", "medium", "large"] as const;
  for (const size of sizes) {
    localStorage.setItem(PREFERENCES_KEY, JSON.stringify({ ...readPreferences(), interfaceSize: size }));
    expect(readPreferences().interfaceSize).toBe(size);
    expect(readInterfaceSize()).toBe(size);
    applyInterfaceSize(size);
    expect(document.documentElement.dataset["interfaceSize"]).toBe(size);
  }
  expect(INTERFACE_SCALE.small).toBeLessThan(INTERFACE_SCALE.medium);
  expect(INTERFACE_SCALE.large).toBeGreaterThan(INTERFACE_SCALE.medium);
});
