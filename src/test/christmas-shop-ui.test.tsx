import { QueryClient, QueryClientProvider } from "@tanstack/react-query";
import { fireEvent, render, screen, waitFor, within } from "@testing-library/react";
import { afterEach, expect, it, vi } from "vitest";
import type { ReactNode } from "react";
import { CHRISTMAS_END } from "@/game/christmas";
import { Route } from "@/routes/loja";

const { equipSkin, equipCape, equipBadge, shopApi } = vi.hoisted(() => ({
  equipSkin: vi.fn(async (..._args: string[]) => {}),
  equipCape: vi.fn(async (..._args: string[]) => {}),
  equipBadge: vi.fn(async (..._args: string[]) => {}),
  shopApi: vi.fn(),
}));

vi.mock("@tanstack/react-router", () => ({
  createFileRoute: () => (options: object) => ({ options }),
  Link: ({ children }: { children: ReactNode }) => <a href="#">{children}</a>,
}));
vi.mock("@/lib/data", () => ({
  useMe: () => ({ user: { id: "player" }, me: { profile: {
    coins: 123, christmas_tokens: 200, owned_skins: ["frosty"], equipped_skin: "corredor",
    owned_capes: ["rena"], owned_trails: [], owned_holiday_badges: ["floco"],
  } } }),
  skinsQuery: {
    queryKey: ["skin-list"],
    queryFn: () => [
      { id: "corredor", name: "Corredor", price: 0, purchasable: true },
      { id: "frosty", name: "Frosty", price: 0, purchasable: false },
      { id: "elfo", name: "Elfo", price: 0, purchasable: false },
    ],
  },
}));
vi.mock("@/components/SiteShell", () => ({
  SiteShell: ({ title, children }: { title: string; children: ReactNode }) => <main><h1>{title}</h1>{children}</main>,
}));
vi.mock("@/components/SkinPreview", () => ({
  default: () => <div />,
  previewKey: () => "gear",
}));
vi.mock("@/components/ShopThumbnails", () => ({ thumbnailCache: new Map(), ShopThumbnails: () => null }));
vi.mock("@/lib/hybrid-backend", () => ({ hybridEnabled: true, hybridRequest: vi.fn() }));
vi.mock("@/lib/insignias", () => ({
  insigniaCatalog: async () => [], insigniaGrants: async () => [], ownerInsignia: { id: "dono" },
}));
vi.mock("@/components/Insignia", () => ({ usePlayerInsignia: () => ({ data: null }), InsigniaIcon: () => null }));
vi.mock("@/lib/api", () => ({
  attempt: async (action: () => Promise<void>) => { await action(); return {}; },
  buyHolidayItem: shopApi, purchaseExtra: shopApi, buySkin: shopApi,
  equipSkin, equipBadge, equipCape, equipTrail: vi.fn(),
}));

function openShop(now: number) {
  vi.spyOn(Date, "now").mockReturnValue(now);
  const Shop = Route.options.component!;
  render(<QueryClientProvider client={new QueryClient()}><Shop /></QueryClientProvider>);
  return within(screen.getByRole("navigation", { name: "Categorias da loja" }));
}

afterEach(() => {
  vi.restoreAllMocks();
  vi.clearAllMocks();
});

it("moves unowned Christmas offers into the seasonal store while sales are open", async () => {
  const nav = openShop(CHRISTMAS_END - 60_000);
  await screen.findByRole("button", { name: "Frosty" });
  expect(screen.queryByRole("button", { name: "Elfo" })).toBeNull();
  fireEvent.click(nav.getByRole("button", { name: "Capas" }));
  expect(screen.queryByRole("button", { name: "Capa Glacial" })).toBeNull();
  fireEvent.click(nav.getByRole("button", { name: "Loja de Natal" }));
  expect(screen.getByRole("heading", { name: "Loja de Natal" })).toBeInTheDocument();
  for (const offer of ["Elfo", "Capa Glacial", "Estrela de Natal"])
    expect(screen.getByRole("button", { name: offer })).toBeInTheDocument();
});

it("hides expired offers at midnight and still equips purchased skins, capes and badges", async () => {
  const nav = openShop(CHRISTMAS_END);
  await screen.findByRole("button", { name: "Frosty" });
  fireEvent.click(nav.getByRole("button", { name: "Loja de Natal" }));
  expect(screen.getByText("Vendas de Natal encerradas")).toBeInTheDocument();
  for (const offer of ["Elfo", "Capa Glacial", "Estrela de Natal"])
    expect(screen.queryByRole("button", { name: offer })).toBeNull();
  for (const [name, equip, id] of [["Frosty", equipSkin, "frosty"], ["Manto da Rena", equipCape, "rena"], ["Floco de Gelo", equipBadge, "floco"]] as const) {
    fireEvent.click(screen.getByRole("button", { name }));
    fireEvent.click(screen.getByRole("button", { name: "Equipar" }));
    await waitFor(() => expect(equip).toHaveBeenCalledWith("player", id));
  }
  expect(shopApi).not.toHaveBeenCalled();
});
