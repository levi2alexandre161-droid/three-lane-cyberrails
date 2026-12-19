import { createFileRoute } from "@tanstack/react-router";
import { Game } from "@/game/Game";

export const Route = createFileRoute("/")({
  ssr: false,
  head: () => ({
    meta: [
      { title: "CYBER RAILS — Runner 3D nos trilhos" },
      {
        name: "description",
        content:
          "Corra em 3 pistas, desvie de trens em movimento e não pegue nenhuma moeda. Quanto mais tempo sobreviver, maior a recompensa.",
      },
      { property: "og:title", content: "CYBER RAILS — Runner 3D nos trilhos" },
      {
        property: "og:description",
        content: "Desvie de trens em movimento e não pegue moedas. Jogue no celular ou no PC.",
      },
      { property: "og:type", content: "website" },
      { name: "twitter:card", content: "summary_large_image" },
    ],
  }),
  component: Game,
});
