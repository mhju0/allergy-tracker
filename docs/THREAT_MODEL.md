# Threat model

Read this before you change trial or reaction logic, stored records, export, notifications or the emergency card. Allergy Tracker is a Korean iOS app in which parents record baby food trials. It has no server, accounts or sync, so the main risk is a wrong or missing record, not a break-in. If this page disagrees with the code or [DECISIONS.md](DECISIONS.md), they win.

Checked against the code on 2026-12-26 at b8951a9. The rows for D-62 and D-63 came later.

## What is exposed

- Records stay on the phone in the SQLite file `allergy-tracker.db`: the baby's optional name and birthdate, trials, reactions with notes, and observations.
- They leave the phone when the parent shares the PDF report or the JSON backup, and they may be in an iCloud or computer backup.
- Reminders are local notifications that name the food being tried.
- The pages in `site/` are public on GitHub Pages and are published by hand ([APP_STORE.md](APP_STORE.md)).
- The repository is public. CI uses a read-only token and no secrets.

## What matters most

1. A status the parent can trust. Time passing is not evidence that a food was safe.
2. The emergency card. The reaction form must show the 119 card for the signs in [DECISIONS.md](DECISIONS.md), D-47.
3. The record itself. The live database is only on the phone, and the app cannot restore its JSON backup.
4. Privacy. The published policy says that baby information stays on the phone unless the parent exports it, apart from device backups.

## What can go wrong, and what stops it

| What could happen | What stops it today | Where |
| --- | --- | --- |
| A food that nobody watched shows 안전 | When the next trial starts, an elapsed trial with no observation closes as cancelled. Nothing can be marked safe early, and marking an unwatched food safe by hand asks first | `src/domain/status.ts`, `src/trialLifecycle/index.ts`, `src/ui/MarkSafeButton.tsx` |
| A food that caused a reaction looks safe or is restarted by accident | A logged reaction marks the latest trial as reacted, or the latest cancelled one when there is no other (D-62). Restarting a food that shows 반응 asks first | `src/domain/status.ts`, `src/trialLifecycle/index.ts`, `src/data/useStartTrialFlow.ts` |
| A severe reaction gets no 119 card | Severity and red-flag rules, with tests | `src/domain/emergency.ts`, `app/log-reaction.tsx` |
| A record is lost because iOS is slow to answer about notifications | Every record is written at once, and only reminder work waits. A start that finishes late does not close a reaction form opened since (D-63) | `src/trialLifecycle/index.ts`, `src/data/useStartTrialFlow.ts` |
| A double tap records something nobody meant | For one to two seconds, a check-in does nothing after its Trial has started, and a start does nothing after a Trial of that food has ended. The reaction form takes no second tap after a save (D-63) | `src/ui/secondTap.ts`, `app/log-reaction.tsx` |
| Replacing a trial loses the old one halfway | Cancel and start share one transaction | `src/trialLifecycle/index.ts` |
| An old notification writes to the wrong trial or day | The tap carries its trial and day, and is ignored if that trial is no longer active | `src/services/notify.ts`, `src/observation/index.ts` |
| A catalogue update drops history | Only removed foods without a trial are deleted | `src/db/seed.ts` |
| A schema change breaks installed apps | Only rules: migrations are generated, never edited by hand, and need the owner's approval. The tests apply them only to an empty database, so no test upgrades an installed app | [AGENTS.md](../AGENTS.md), `tests/sqlite.ts` |
| A note or name puts markup into the PDF | Report values are HTML-escaped, with tests | `src/services/export.ts` |
| Demo history appears in a real install | It loads only with `EXPO_PUBLIC_DEMO=1`, and only before a profile exists | `app/_layout.tsx`, `src/db/demoSeed.ts` |
| A patched dependency slips back to a vulnerable version | npm overrides. CI checks the `glob`, `minimatch` and `terser` versions and runs the code that uses the others | `package.json`, `scripts/verify-dependencies.cjs` |

## Already decided

Do not report these as new findings or fix them in passing.

- There is no server, account or cloud sync ([design-spec.md](design-spec.md) §11).
- One active trial at a time is enforced in code, not by a database index ([DECISIONS.md](DECISIONS.md), D-13).
- Editing or deleting records, and restoring from JSON, are deferred ([DECISIONS.md](DECISIONS.md) Part III, [ROADMAP.md](ROADMAP.md)).
- Face or lip swelling alone shows the 119 card, a deliberate step beyond the ASCIA guidance. Vomiting with hives or a rash also shows it, which only approximates the medical rule (D-47).
- One observed day is enough for an elapsed trial to close as safe, and the app shows how many days were watched (D-35).
- A later safe trial takes precedence over the same food's earlier reaction (D-58).
- The `is_custom` column stays, because an old install can still hold a food that a parent typed in (D-36). The dependency overrides stay too (D-59 to D-61).

## How much care a change needs

Ordinary care is enough for the demo data in `src/db/demoData.ts` and for the layout of the pages in `site/`, as long as what they say about privacy stays true.

Ask the owner first about:

- the schema, migrations, trial and status logic, deletion and UX decisions ([AGENTS.md](../AGENTS.md));
- the rule that closes an elapsed trial when the next one starts ([ROADMAP.md](ROADMAP.md));
- anything that sends data off the phone, or that [DECISIONS.md](DECISIONS.md) Part III prohibits.
