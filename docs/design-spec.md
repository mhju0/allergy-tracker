# Allergy Tracker — Ground-Up Rebuild Design

**Date:** 2026-07-16
**Status:** Approved by owner (brainstorming session)
**Naming:** product **Allergy Tracker** (formerly MammaCare); iOS home-screen
label **"Allergies"** (15-char names truncate under the icon); repo renamed
`mhju0/mammacare-ios` → **`mhju0/allergy-tracker`** (GitHub auto-redirects);
slug `allergy-tracker`.
**Supersedes:** the entire v1 app (React/Vite/Capacitor + FastAPI/Postgres), archived at tag `archive/v1-capacitor`.

> **As shipped (2026-07)** — this spec is the approved rebuild design, kept
> as the decision record. The shipped app deviates in a few owner-approved
> ways:
>
> - **Korean-only.** The EN-default i18n plan (and the settings language
>   picker) was dropped on 2026-07-17; the UI and dates are pinned to
>   `ko-KR`.
> - **A sixth surface: 캘린더** — a month-view history screen (tinted Trial
>   windows, reaction/Observation dots, per-day event list).
> - **Observations and check-ins.** A check-in is the interaction; the
>   `checkin` storage table persists its Observation (once per eligible day)
>   during a Trial. Observations contribute coverage and never change status.
> - **No setup screen.** First launch shows a one-time welcome card instead;
>   baby name/birthdate are optional, report-only fields in Settings.
> - **The watch window is fixed at 3 days** — the settings control described
>   in §3.5 was never shipped.
> - **Symptom list** gained 기침/쌕쌕거림; 얼굴 부종 triggers the emergency
>   advisory at any severity.
> - **Catalog** shipped as a TypeScript module (not a JSON asset), now 120
>   foods (43 high-risk) — the big-9 allergen groups plus Korean staples
>   (e.g. 메밀). Grown from 55 by importing the v1 ingredient list, then
>   audited down: duplicates that would split one food's record (동태/명태),
>   foods that mislead in a trial context (매실, 분유, 참치), and ones too
>   uncommon in Korea to earn a row were cut.
> - **No user-added foods.** The free-text "직접 추가" path in §2/§7 was
>   removed on 2026-08-07 (owner decision): the catalog is the whole list.
>   `food.isCustom` survives as a legacy column so an install from an older
>   build keeps rendering any row a parent typed — its `name` is literal
>   Korean, not an i18n key, so the seed reconcile must not sweep it up.
> - `deriveStatus(trials)` needs neither `now` nor the reactions list — an
>   active trial never has reactions attached, so trial history alone
>   determines status.
> - **Deep modules.** `src/observation` owns Observation eligibility,
>   idempotency, coverage, and day projection; `src/trialLifecycle` owns atomic
>   Trial transitions and post-commit notification reconciliation;
>   `src/foodCatalogue` owns the complete Foods-list projection. Time-aware
>   screens share `src/ui/useFreshNow` instead of taking render-time snapshots.

## 1. Purpose & positioning

A **baby food-allergy tracker** — that is the whole product. Parents introduce
new foods one at a time, watch for reactions over a ~3-day window, and the food
list becomes a traffic light they can trust.

- **Goal:** portfolio-first, but genuinely usable by real parents. When the two
  conflict, portfolio wins.
- **The one idea kept from v1:** allergy status as a traffic light. Everything
  else (community, admin console, hospital finder, recommendations, accounts,
  server) is gone and does not come back.

## 2. Decisions (all owner-confirmed)

| Fork | Decision |
|---|---|
| Stack | **Expo (managed) + React Native + TypeScript**, native iOS target. Android is a free byproduct, not a polish target. |
| Data | **On-device only.** No accounts, no login, no server, no sync. |
| Persistence | **expo-sqlite + Drizzle ORM** — real typed schema, migrations. |
| V1 scope extras | **Reminders** (local notifications) + **pediatrician export**. |
| Not in v1 | Multiple babies, reaction photos, cloud sync, import/restore, dark mode. |
| Food catalog | **Curated seed + free-text**: big-9 allergens + ~75 common first foods shipped in-app; parents can add any custom food. |
| Language | **i18n from day one** (i18next + expo-localization): English default, Korean locale. |
| Repo | **Same repo, wiped and renamed to `mhju0/allergy-tracker`.** v1 archived as a tag; v2 scaffolded at the root. Product name **Allergy Tracker**. Local working folder can be renamed at the owner's convenience (nothing depends on it). |

## 3. Screens — no tabs, Home is the hub

Stack navigation via Expo Router. Five surfaces, nothing else:

1. **Home** — the traffic light. Active-trial card front and center
   ("Egg — day 2 of 3"), status counts (safe / testing / reacted / untried),
   one CTA: "Try a new food." On first launch, Home shows a single inline
   setup card (baby name + birthdate) instead of the dashboard.
2. **Foods** — every food as a status-chip row (grey untried · amber testing ·
   green safe · red reacted), search, add from the catalog or free-text.
   Big-9 allergens carry a visible "high-risk" badge.
3. **Food detail** — one food's full story: trials, reactions, dates.
   Actions: start trial / log reaction / retest.
4. **Log reaction** (modal sheet) — symptom multi-select from a fixed list
   (hives, rash, vomiting, diarrhea, facial swelling, breathing difficulty,
   other), severity (mild / moderate / severe), when it happened, free note.
   If severity is severe or "breathing difficulty" is selected, show a static
   "seek emergency care now" advisory line.
5. **Settings** (sheet) — baby name/birthdate, default watch window (3 days),
   language (EN/KO), the two export buttons, medical disclaimer, app info.

### Visual direction
Minimal native-iOS feel: system font, generous whitespace, near-neutral
palette where **the traffic-light colors are the only loud thing**. Color is
never the sole carrier of meaning (icon + label always). No logo art, no
mascot, no photography. Light mode only in v1. Design tokens defined once at
build time; no one-off hardcoded colors.

## 4. Data model & domain logic

Drizzle schema on expo-sqlite:

- `baby` — id, name, birthdate. (Single row in v1; still a table so
  multi-baby is a migration, not a rewrite.)
- `food` — id, name (i18n key for catalog foods, raw text for custom),
  isCustom, allergenGroup (nullable; set for big-9).
- `trial` — id, foodId, startedAt, windowDays (default from settings),
  outcome (`safe` | `reacted` | `cancelled` | NULL = active), endedAt.
- `reaction` — id, trialId, symptoms (JSON array of fixed keys), severity
  (`mild` | `moderate` | `severe`), occurredAt, note.
- `checkin` — the legacy storage name for an Observation: id, trialId,
  occurredAt, backfilledAt, note.

### Rule 1 — status is derived, never stored
One pure function, the unit-tested heart of the app:

```
deriveStatus(trials, reactions, now) →
  untried   — food has no trials
  testing   — latest trial has no outcome (includes "window elapsed,
              awaiting confirmation" — UI shows it as ready-to-confirm)
  reacted   — latest trial's outcome is `reacted`
  safe      — latest trial's outcome is `safe`
```

- "Latest trial" always means latest **non-cancelled** trial.
- A trial ends **only** by explicit outcome — no timer auto-flips it.
- Logging a reaction sets its trial's outcome to `reacted` and ends the trial
  immediately. Logging a reaction on a food whose latest trial is already
  closed (e.g. a delayed reaction after it was marked safe) attaches to that
  latest trial and flips its outcome to `reacted`. If every trial of the food
  was cancelled, the reaction attaches to the latest of them and flips it too;
  that trial keeps its end (D-62).
- **Implicit confirmation:** starting a new trial while the previous trial's
  window has fully elapsed with zero reactions auto-closes that previous
  trial. (Moving on to the next food *is* the confirmation.) It closes as
  `safe` only if at least one day of the window was actually observed; with
  **zero** Observations it closes `cancelled` (미완료) and the food returns to
  untried, because elapsed time is not evidence of safety.
  If the previous trial's window has NOT elapsed, starting a new trial is
  blocked (see Rule 2). A reaction is always an explicit log.

### Rule 1b — observation coverage
`coverage(trial)` → how many of the window's calendar days carry an Observation.
Derived, never stored. Every surface that claims safety discloses it: the home
subline, the day ledger (an unrecorded day reads 기록 없음, never 이상 없음),
and the pediatrician report's status column. Marking a 0-coverage window safe
by hand is allowed but confirmed first — the parent's memory is evidence, the
passage of time is not.

Days are **calendar** days, so a Trial started at 23:30 touches four of them;
only the first `windowDays` count, and Observations outside that set are refused
(`isEligibleObservationDay`). A day filled in after the fact records `backfilledAt` and
is shown as a recollection, not as an observation made at the time.
- `cancelled` trials are ignored by status derivation (food reverts to its
  previous state's logic — derivation just skips them).

### Rule 2 — one active trial at a time
Only one non-elapsed active trial may exist across all foods (isolating the
variable is the medical point of a food trial). Enforced by the Trial lifecycle
command, which checks and writes in one synchronous transaction — not a DB
constraint. Retesting a safe or reacted food is always allowed and just creates
a new trial.

## 5. Reminders

`expo-notifications`, all local, no server:

- Starting a trial schedules one check-in per day of the window: day 1 on the
  evening of the feed itself (the day immediate reactions happen), the rest at
  09:00 ("Day 2 of egg — any symptoms?"). Check-in banners carry an 이상 없음
  action button so the day can be recorded without opening the app.
- The window-end prompt fires when the window actually closes, floored to
  09:00 so a 03:00 close is not a 03:00 notification, and never moved earlier
  — the 안전으로 표시 button does not exist until the window has elapsed. If it
  goes unanswered it repeats twice more (+1 day, +3 days) in a warmer register,
  then stops. Nothing nags past that.
- Logging an outcome (or cancelling the Trial) is saved first, and the
  lifecycle-owned notifications are then cleared without holding up the screen
  (D-63). Foreground reconciliation repairs a delivery failure or app
  termination that happened after the DB commit.
- Notification permission is requested at **first trial start** (in context),
  never at app launch. Denied permission degrades gracefully: the app works
  identically, just without nudges.

## 6. Export (and backup)

Two buttons in Settings, both handing off to the native share sheet:

1. **Pediatrician PDF** (`expo-print`): baby info, foods tried with dates and
   statuses, every reaction with symptoms/severity/date. The artifact a
   parent brings to an allergist.
2. **JSON backup** (`expo-file-system` + `expo-sharing`): the raw tables,
   versioned envelope. Since on-device-only means the phone is the single
   copy, this is the backup story. Import/restore is v2; v1 backup is "the
   file exists somewhere safe."

## 7. Seed catalog

Shipped as a JSON asset, inserted on first launch:

- **Big-9 allergens** (high-risk badge): egg, peanut, cow's milk, wheat, soy,
  fish, shellfish, tree nuts, sesame.
- **~75 common first foods**: rice, oat, banana, avocado, sweet potato,
  carrot, apple, pear, broccoli, etc. Curated during implementation; Korean
  weaning staples included (무, 청경채, 표고버섯, 우엉, 팥, 대추 …).
- Catalog food names are i18n keys (EN + KO translations); custom foods store
  whatever the parent typed.

## 8. Safety & trust details

- Medical disclaimer ("tracking aid, not medical advice") shown once in
  onboarding and permanently in Settings.
- Emergency advisory line on severe/breathing reactions (§3.4).
- Privacy line, honestly earned: "Your baby's data never leaves your phone."

## 9. Testing

- **Jest unit tests on `deriveStatus`** — every transition, the implicit-
  confirmation edge, cancelled-trial skipping, window boundary at exactly
  `startedAt + windowDays`.
- Unit tests on notification schedule computation and reconciliation, Trial
  lifecycle transactions and reminder order, Observation semantics, catalogue
  projection, and focus/foreground time refresh.
- No E2E suite in v1. Manual smoke on the iOS simulator before tagging.

## 10. Teardown & migration (completed)

v1 was archived at tag `archive/v1-capacitor` and every v1 file removed
from `main`; the Expo app was then scaffolded at the repo root with a
rewritten `README.md`. Only LICENSE, a rewritten `.gitignore`, and this
spec carried over.

## 11. Explicitly out of scope (do not resurrect)

AI features of any kind, community, admin console, hospital finder,
recommendations, inquiries/CS, accounts/auth/JWT, any server or cloud
component, Capacitor, FastAPI, Postgres, multi-baby (v1), photos (v1),
dark mode (v1), Android polish (v1).
