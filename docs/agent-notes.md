# Agent notes

Detail moved out of `AGENTS.md` verbatim.

## Memory

- At session start, read `.memory/README.md` (private, git-ignored).
- Before ending a session that changed something or left work unfinished,
  update `.memory/handoff.md`.
- Product and engineering decisions go in `docs/DECISIONS.md` (roadmap changes
  in `docs/ROADMAP.md`); the owner's preferences about agent work go in
  `.memory/decisions.md`.

## Trial rules

- The product is Korean-only and on-device: no backend, accounts, or sync.
  UI copy uses i18next; dates use `ko-KR`.
- Food status is derived in `src/domain/status.ts`, never persisted. Trial
  transitions go through `src/trialLifecycle`; Observation rules and writes
  go through `src/observation`. The `checkin` table stores Observations;
  a check-in is the interaction that records one.
- Only one Trial may be active. Elapsed time alone does not end it. Starting
  the next Trial auto-closes an elapsed Trial as safe only when at least one
  eligible day has an Observation, otherwise cancelled. Cancelled Trials are
  skipped when deriving status, preserving any earlier status. A reaction on a
  food whose Trials were all cancelled marks the latest of them as reacted
  (D-62). Explicit safe
  confirmation requires an elapsed window. The UI defaults to three days; honor persisted
  `windowDays` when interpreting records.

## Removed rule

The previous AGENTS.md said "Do not migrate Claude configuration without an
explicit request." The agent-config reset was explicitly requested.
