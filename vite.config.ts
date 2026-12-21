// @lovable.dev/vite-tanstack-config already includes the following — do NOT add them manually
// or the app will break with duplicate plugins:
//   - TanStack devtools (dev-only, first), tanstackStart, viteReact, tailwindcss, tsConfigPaths,
//     nitro (build-only using cloudflare as a default target), VITE_* env injection, @ path alias,
//     React/TanStack dedupe, error logger plugins, and sandbox detection (port/host/strictPort).
// Never set ssr.external or resolve.external: the Worker has no runtime module resolution, so
// the build fails. Never add compression (compressPublicAssets, vite-plugin-compression):
// hosting already compresses at the edge.
// You can pass additional config via defineConfig({ vite: { ... }, etc... }) if needed.
import { createHash } from "node:crypto";
import { readFileSync } from "node:fs";
import { defineConfig } from "@lovable.dev/vite-tanstack-config";

export default defineConfig({
  vite: {
    plugins: [
      {
        name: "cyber-rails-offline",
        apply: "build",
        generateBundle(_, bundle) {
          if (this.environment.name !== "client") return;
          const extra = ["/manifest.json", "/favicon.svg", "/icon-192.png", "/icon-512.png"];
          const files = Object.keys(bundle)
            .filter((f) => f.startsWith("assets/") && !f.endsWith(".map"))
            .map((f) => "/" + f);
          const worker = readFileSync("src/sw.js", "utf8");
          const hash = createHash("sha256").update(worker).update(files.join("\n"));
          for (const path of extra) hash.update(readFileSync("public" + path));
          this.emitFile({
            type: "asset",
            fileName: "sw.js",
            source: worker
              .replace("__VERSION__", JSON.stringify(hash.digest("hex").slice(0, 16)))
              .replace("__FILES__", JSON.stringify([...files, ...extra])),
          });
        },
      },
    ],
  },
  tanstackStart: {
    // Redirect TanStack Start's bundled server entry to src/server.ts (our SSR error wrapper).
    // nitro/vite builds from this
    server: { entry: "server" },
  },
});
