# Allergy Tracker
Expo/React Native iOS app: baby food-allergy tracker, one food at a time, traffic-light statuses.
Korean-only and on-device: no backend, accounts, or sync.

Execution: CLOUD-OK
UI checks in the cloud: headless Playwright against a dev server inside the VM, or the PR preview URL; never the owner's Chrome.

## Layout
- `app/`: expo-router screens. `src/`: `domain` (status), `trialLifecycle`, `observation`, `db` (drizzle schema), `foodCatalogue`, `i18n`, `services`, `ui`.
- `plugins/`: Expo config plugins (signing, scene lifecycle). `drizzle/`: generated migrations. `tests/`: jest.
- `ios/` and `android/` are generated and gitignored. Durable native changes go in `app.json` or `plugins/`.

## Commands (CI uses Node 22)
- `npm ci`; `npm start` (Metro); `npm run ios` (needs Xcode and CocoaPods); no lint script.
- `npm run verify` (typecheck, dependency fixtures, tests); `npm run verify:bundle` (iOS/Android JS bundles, no native compile).
- Schema: edit `src/db/schema.ts`, run `npx drizzle-kit generate`, commit `drizzle/`. Never hand-edit migration SQL.

## Verify
- `scripts/check.sh` (full) and `scripts/check.sh --fast` (no bundle export); ends with `GATE: PASS`. CI runs `--part check`.
- Done means GATE: PASS; paste the last lines.
- Xcode builds/tests and simulator boots via `~/.agents/bin/heavy xcode -- <cmd>`; one simulator at a time; never the user's own simulators.

## Gotchas
- Food status is derived in `src/domain/status.ts`, never persisted. Trials go through `src/trialLifecycle`, Observations through `src/observation` (`checkin` table).
- Only one Trial may be active; elapsed time alone does not end it. Full rules in `docs/agent-notes.md`.
- Preserve catalogue IDs, historical `foodName.*` translations, and legacy `is_custom` rows. Device history depends on them.
- Preserve the local Postgres `mammacare_db` as retained historical data.
- Use `src/ui/useFreshNow` for time-aware state and `src/foodCatalogue` for filtering/grouping.
- Text through `src/ui/Text`, alerts through `showAlert` in `src/ui/alert` (Korean word wrapping). UI copy uses i18next; dates use `ko-KR`.
- Colors only from `src/ui/tokens.ts`; a status color always comes with its icon and label.
- Add a dependency only with a stated reason in the PR.
- Escalate to the owner before deciding: schema or migrations, Trial and status logic, deletion paths, UX decisions.
- v1 (MammaCare: Capacitor + FastAPI + Postgres) is dead, tagged `archive/v1-capacitor`. Don't resurrect it (`docs/design-spec.md` §11).
- `.superpowers/` is local-only history. Never commit it.

## Docs
- Evidence order: source/tests, Git history, `docs/DECISIONS.md`, `docs/ROADMAP.md`, `.memory/`.
- `.memory/README.md` (private, git-ignored): read at session start; update `.memory/handoff.md` before ending. More in `docs/agent-notes.md`.
- Read `docs/THREAT_MODEL.md` before you change trial or reaction logic, stored records, export, notifications or the emergency card.
- Also: `CONTEXT.md` (domain glossary), `docs/design-spec.md`, `README.md`.
