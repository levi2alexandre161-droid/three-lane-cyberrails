<!-- LOVABLE:BEGIN -->
> [!IMPORTANT]
> This project is connected to [Lovable](https://lovable.dev). Avoid rewriting
> published git history — force pushing, or rebasing/amending/squashing commits
> that are already pushed — as it rewrites history on Lovable's side and the
> user will likely lose their project history.
>
> Commits you push to the connected branch sync back to Lovable and show up in
> the editor, so keep the branch in a working state.

## What Lovable manages

Rules outside this block are the project's own. Change the pieces below in
Lovable, not by hand. With the [Lovable MCP](https://mcp.lovable.dev)
connected, `send_message` asks Lovable to do it; otherwise ask the user to
use the editor.

- **Database.** Do not add or edit `supabase/migrations/` or `drizzle/`.
  Ask Lovable to change the schema.
- **Generated files.** Do not edit a file whose header says it is automatically
  generated.
- **AI gateway.** Keep model calls on Lovable's gateway, and keep
  `LOVABLE_API_KEY` out of browser code.
- **Connectors.** Lovable provides native connectors. `list_connectors` shows
  which are enabled; `get_connector_setup_url` only returns the dashboard link. When a
  connector is enabled, calls go through the connector gateway and need
  `LOVABLE_API_KEY`. When Lovable does not provide one, users can bring their
  own key and store it in Secrets.
- **Secrets.** Lovable manages them. Do not put secret values in the repo.
<!-- LOVABLE:END -->

## Project rules
- Game rules live in `src/game/sim/` as pure TypeScript (no React/three imports); `src/game/scene/` only draws sim state. Why: rules stay unit-testable (`src/test/sim.test.ts`).
- The reward formula exists twice and must change together: `src/game/sim/reward.ts` and the SQL function `finish_run`. Why: the server recomputes the reward so the client cannot set it.
- Every write to coins, skins, maps owned, records or codes goes through a `SECURITY DEFINER` SQL function or an admin-only RLS policy using `has_role`; players have no direct write grants. Why: prevents cheating and protects admin actions.
- Admin role is granted only by the `auth.users` triggers to the owner's confirmed e-mail; never grant it from client code.
- One `onAuthStateChange` listener, in `src/lib/auth.tsx`. Signed-in data is read client-side with `useMe()` (`src/lib/data.ts`).
- Routes that render a `<Canvas>` use `ssr: false`.
- Block-bodied characters (`blocky`, `street` styles) share one torso/head/limb rig in `src/game/scene/Character.tsx`; a new block character adds a style and its own clothes, not a new rig. Why: keeps animations identical and the model light.

- The game is built on three.js with the `3d-game` skill. Before any change to the game, its rendering or its performance, small fixes included, read that skill when it is in your skill list. Why: rendering and performance problems require scene-specific checks.
- Social/duel code lives in `src/game/online/`; Firestore sidecars preserve existing profile rules, RTDB owns transient rooms, and live client scores never grant bonus coins. Why: isolate networking and avoid client-awarded currency.
