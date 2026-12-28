# Impossible tasks

Tasks that an agent tried in this repository and could not finish. Entries are append-only. To try one again, keep its original check and add a dated outcome under it: still failing, evolved or now possible.

## 2026-12-26: run the app in a desktop browser

- **Task:** run Allergy Tracker in a desktop browser, so that an agent can check it end to end without a Simulator.
- **Prompt:** none of its own. The agent chose this step while looking for a way to verify its own changes.
- **Exact check:** open the app's first screen in headless Chromium at 390 x 844 and find visible text on the page.
- **Observed**, with Expo 57.0.31 and expo-sqlite 57.0.4:
  1. `npx expo export --platform web` with the repository's own configuration: exit 1. `expo-sqlite/web/worker.ts` cannot import `./wa-sqlite/wa-sqlite.wasm`.
  2. `expo start --web` with a separate Metro configuration that adds wasm and the two isolation headers: HTTP 500, "Worker chunk not found for: .../expo-sqlite/web/worker.ts".
  3. The bundle loaded from a hand-made page: "Bundle splitting is required for Web Worker imports".
  4. The same with `lazy=true`: "Sync operation timeout" and no text. `src/db/client.ts:5` opens the database synchronously.
- **Model:** Claude Opus 5.6
- **Date:** 2026-12-26
- **What works instead:** the Release build runs in the iOS Simulator, so screens can be checked there. Tapping needs more setup.
- **When to try again:** after an upgrade to Expo SDK 58. Expo's SDK 57 page for SQLite calls web support alpha, and the SDK 58 page no longer does (read on 2026-12-28). The headless Playwright check that `AGENTS.md` names for cloud sessions depends on this.
