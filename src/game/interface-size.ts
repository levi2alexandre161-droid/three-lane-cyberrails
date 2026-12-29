export const INTERFACE_SIZES = { small: "Pequeno", medium: "Médio", large: "Grande" } as const;
export type InterfaceSize = keyof typeof INTERFACE_SIZES;
export const INTERFACE_SCALE: Record<InterfaceSize, number> = { small: 0.87, medium: 1, large: 1.125 };
export const PREFERENCES_KEY = "cyberrails.settings.v1";

export function interfaceSize(value: unknown): InterfaceSize {
  return value === "small" || value === "large" ? value : "medium";
}

export function applyInterfaceSize(value: InterfaceSize) {
  document.documentElement.dataset["interfaceSize"] = value;
}

export function readInterfaceSize(): InterfaceSize {
  try {
    return interfaceSize(JSON.parse(localStorage.getItem(PREFERENCES_KEY) ?? "null")?.interfaceSize);
  } catch {
    return "medium";
  }
}
