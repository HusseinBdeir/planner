# Planner Wave 1 Annotated States and Replay Selectors

## Files Under Test (Anonymous A/B)

- `design/planner/next/variant-a.html` (Variant A)
- `design/planner/next/variant-b.html` (Variant B)
- `design/planner/next/verify_variants.cjs` (Isolated headless verification script)

Both HTML files are self-contained (`connect-src 'none'`, inline SVG icons, zero external network requests, zero browser storage writes, zero microphone/camera/push permission prompts). Both expose the same query parameters, state attributes, `window.__plannerNext` inspection hook, and interaction selectors so automated or blind human sessions replay identically on A and B.

## Query Parameters

| Parameter | Accepted Values | Default | Behavior |
| --- | --- | --- | --- |
| `fixture` | `sunday`, `clear`, `22`, `zero`, `100`, `stale` | `sunday` | Selects deterministic synthetic dataset anchored on `Sun 20 Dec 2026` |
| `theme` | `light`, `dark` | `light` | Sets initial color theme (`[data-act="toggle-theme"]` switches live) |
| `now` | `HH:MM` | `19:15` | Sets local Beirut clock for next Ja'fari prayer boundary calculation |

## Fixture Matrix and Unique-ID Reconciliation

Anchor date: **Sunday, 20 December 2026 (`2026-12-20`, Beirut Ja'fari 16/4: Fajr `05:19`, Dohor `11:37`, Maghrib `16:50`; Monday `2026-12-21` Fajr `05:20`)**.

| Fixture | Today Plans | Earlier Plans | Upcoming Plans | Urgent Hold | Overdue Alarms (Within / Outside Earlier) | Unique Open IDs |
| --- | ---: | ---: | ---: | ---: | --- | ---: |
| `sunday` | `0` (`0 min`) | `20` (`6h 40` / `400 min`) | `2` (`Tue 22 · 40 min`) | `1` (`h01`, `17:00`) | `10` (`9` on `e01..e09` / `1` on `a01` `16:00`) | `24` |
| `clear` | `0` (`0 min`) | `20` (`6h 40` / `400 min`) | `2` (`Tue 22 · 40 min`) | `0` | `0` (`0` / `0`) | `22` |
| `22` | `0` (`0 min`) | `20` (`6h 40` / `400 min`) | `2` (`Tue 22 · 40 min`) | `0` | `2` (`1` on `e01` / `1` on `a01`) | `23` (`22` plans + `1` today alarm) |
| `zero` | `0` (`0 min`) | `0` (`0 min`) | `0` (`0 min`) | `0` | `0` (`0` / `0`) | `0` |
| `100` | `4` (`85 min`, `1` locked `20:00`) | `84` (bilingual + series) | `12` (`Tue..Fri`) | `1` (`h01`) | `10` (`9` in Earlier / `1` on `a01`) | `102` (`100` plans + `h01` + `a01`) |
| `stale` | `0` (`0 min`) | `20` (`6h 40` / `400 min`) | `2` (`Tue 22 · 40 min`) | `1` (`h01`) | `8` live (`10` stale badge until reconciled) | `24` |

Count membership rules:
- Overdue alarm badge counts overdue timed reminders excluding holds (`h01` is never mixed into the alarm badge).
- Overdue alarms attached to `Earlier` items (`e01..e09`) share IDs with `Earlier 20` and are never added to `20` as separate plan records.
- Repeated `"Blind-spot review"` entries (`e10`, `e11`, `e12`) keep distinct IDs in counts, collapse to one grouped series row in `Earlier` inspection (`Inspect all 3`), and contribute at most one suggestion to proposals.

---

## Annotated States (Wave 1)

### State 1: Cold Sunday Open, Urgent Hold, and Overdue Reminders
- **Trigger:** Open `variant-a.html` or `variant-b.html` (`?fixture=sunday`, default).
- **Visible data:**
  - Header `#dateTitle`: `Today · Sun 20 Dec`
  - Boundary `#dayContext`: `Nothing scheduled` and `Fajr 05:20 tomorrow`
  - Urgent hold `#urgentHoldCard`: `Verify supplier bank transfer ($1,450)` (`17:00 today`, `Check transfer` / `Defer to tomorrow`)
  - Overdue block `#overdueCard`: urgent today alarm `Confirm cold-chain dispatch · تأكيد شحنة التبريد` (`Today · 16:00`, `Mark done` / `Defer tomorrow`) plus `10 overdue reminders` (`9 in Earlier, 1 from today`, `Review`)
  - Ledger rows: `Earlier 20 · 6h 40` and `Tue 22 · 2 plans · 40 min`
- **Mutations:**
  - `[data-act="badge-explain"]` opens `#badgeExplain` (`[UI-ONLY]`, names exact IDs behind `10`, `1`, `0`, `20`, `2`).
  - `[data-act="hold-inspect"]` opens `#holdPanel` (`[UI-ONLY]`, shows `$1,450.00`, `Levant Cement Co.`, `WH-20489`). `[data-act="hold-verify"]` marks `h01` verified (`[MUTATION]`, pushes Undo). `[data-act="hold-defer"]` defers `h01` to `Mon 21 Dec` (`[MUTATION]`, pushes Undo).
  - `[data-act="overdue-review"]` opens `#overduePanel` on the exact alarm set (`[UI-ONLY]`). On `?fixture=stale`, `[data-act="reconcile-overdue"]` reconciles stale badge `10` down to `8` (`[MUTATION]`). `[data-act="overdue-clear-all"]` clears overdue alarms while preserving all `20` Earlier plans (`[MUTATION]`, pushes Undo).

### State 2: Time Allowance Chooser
- **Trigger:** Urgent items cleared (`#app[data-urgent-cleared="true"]`, or cold open with `?fixture=clear`).
- **Visible data:** `#timeChooser` asks `How much time do you want to use?` with `[15 min]`, `[30 min]`, `[Choose]`, and `[I'm done]`.
- **Guard behavior:** If tapped while `data-urgent-cleared="false"`, `#urgentGuardNotice` keeps urgent items visible first and offers an explicit `[data-act="defer-all-urgent-and-propose"]` choice rather than hiding urgent work.

### State 3: In-Place Proposal and Swap
- **Trigger:** 1 tap on `[data-act="pick-time"][data-min="30"]` once urgent items are cleared.
- **Visible data (`#proposalCard`, `#app[data-view-state="proposal"]`):**
  - Header: `Tonight · 25 / 30 min`
  - Row 1 (`e01`): `Review supplier quote` (`15 min`, `Due tomorrow · documents ready`)
  - Row 2 (`e02`): `Outline Tuesday call` (`10 min`, `Needed before the call`)
  - Footer: `5 min left`, `Swap`, `Edit time`, primary `[Use these 2]`, `Keep day clear`, and `18 stay earlier · Tuesday (2 plans · 40 min) unchanged`
- **Transitions:**
  - `[data-act="swap-proposal"]` or `[data-act="swap-item"][data-id="e02"]` swaps `e02` to the next fitting candidate (`e03`, `15 min`, `30 / 30 min`, `0 min left`) while preserving `e01` (`[UI-ONLY]`).
  - `[data-act="pick-time"][data-min="12"]` (via `Choose`) returns 1 fitting `10 min` item (`2 min left`).
  - `[data-act="pick-time"][data-min="5"]` (via `Choose`) reports that nothing fits `5 min` intact and offers `[data-act="draft-first-step"]` for explicit approval without silent splitting.
  - `[data-act="cancel-proposal"]` closes the proposal with zero record mutations (`[UI-ONLY]`).

### State 4: Applied Today Agenda and Undo
- **Trigger:** 2nd tap on `[data-act="apply-proposal"]` (`Use these 2`).
- **Visible data (`#todayAgenda`, `#app[data-view-state="agenda"]`):**
  - `Today` count becomes `2` (`25 min`), `Earlier` becomes `18` (`6h 15`), `Tuesday` remains `2` (`40 min`).
  - First row (`e01`) becomes the active next decision with filled `[Start]` (`[data-act="start-task"]`).
- **Undo:** `[data-act="undo"]` (in toast or header `#undoBtn`) restores `0` Today, `20` Earlier (`6h 40`), and `2` Tuesday (`40 min`).

### State 5: Focus Execution (`Start`, Checkpoints, `Pause`, `Done`)
- **Trigger:** Click `[data-act="start-task"]`.
- **Visible data (`#focusCard`, `#app[data-view-state="focus"]`):**
  - Shows active task title, unit, duration, next boundary (`Fajr 05:20 tomorrow`, or `20:00` fixed dinner on `fixture=100`), interactive checklist steps (`[data-step-idx="0"]`), `Done`, `Pause`, and `Took longer (+25 min)`.
- **Transitions:**
  - Toggling `[data-step-idx="0"]` then `[data-act="pause-task"]` preserves step progress and marks the row `Resume`.
  - `[data-act="complete-active"]` completes the first task (`[MUTATION]`, pushes Undo) and immediately promotes the second Today task (`Outline Tuesday call`) with `[Start]` in place.

### State 6: Interruption and Overrun Conflict Resolution
- **Trigger:** While in Focus, click `[data-act="interrupt-task"]` (`Took longer (+25 min)`).
- **Visible data (`#overrunCard`, `#app[data-view-state="overrun"]`):**
  - Extends active task (`15 min` to `40 min`, or `20 min` to `45 min` on `t01` in `fixture=100`).
  - Displays exact overrun (`20 min over · 1 flexible task affected`), names the single affected flexible task, and confirms locked/fixed and Tuesday commitments remain untouched.
- **Transitions (scroll position `window.scrollY` preserved):**
  - `[data-act="overrun-move"]` moves only the affected flexible task to `Tomorrow (Mon 21 Dec)` (`[MUTATION]`, pushes Undo).
  - `[data-act="overrun-shorten"]` trims extension to `+5 min` so all tasks still fit (`[MUTATION]`, pushes Undo).
  - `[data-act="overrun-keep"]` keeps all items on Today and expands tonight's allowance without repeated prompts (`[MUTATION]`, pushes Undo).

### State 7: `"I'm done"` Evening Close
- **Trigger:** Click `[data-act="im-done"]` from `#timeChooser`, `#todayAgenda`, or `Score`.
- **Visible data (`#closePanel` opens `#closedReceipt`):**
  - Summarizes completed items today, waiting delegation (`@Karim · Mixer spare parts vendor quote`), unfinished count with `50% starting value` score note (zero invented penalty), tomorrow's fixed commitments (`Fajr 05:20 · 09:30 Site safety walk`), and an optional 1-priority toggle (`Zero additions` selected by default).
  - `[data-act="close-finish"]` or `[data-act="close-finish-zero"]` closes Sunday with zero automatic rollovers (`#app[data-view-state="closed"]`, reversible via `[data-act="reopen-evening"]` or `[data-act="undo"]`).

### State 8: Fast Capture and Bilingual Parsing
- **Trigger:** Type into `#captureInput` inside `#captureForm` (or click `[data-act="capture-voice"]` / `[data-act="fill-example"]`).
- **Transitions:**
  - Plain text (`Check kiln pressure`) + `Enter` (`#captureForm` submit or `[data-act="capture-submit"]`) saves immediately in 1 step to Today (`20 min`, no alarm, pushes Undo).
  - Structured/bilingual text (`Call Sam tomorrow after Dohor 20 min` or `متابعة فاتورة الاسمنت غدا بعد الظهر 15 د`) renders editable chips in `#captureChips` (`[data-chip="date"]`, `[data-chip="slot"]`, `[data-chip="min"]`, `[data-chip="person"]`) before saving.
  - Ambiguous `"Sam"` renders `.pchip.ambig` (`Sam is ambiguous: Keep unassigned note | @Sami Haddad | @Samer Nassar`) via `[data-chip-select="person"]` so no uncertain recipient is assigned silently.

---

## Parent Replay Selector Reference

| Flow / Assertion | Selector / Hook |
| --- | --- |
| Live counts & ID audit | `window.__plannerNext.counts()`, `window.__plannerNext.reconcile()` |
| Root state attributes | `#app[data-view-state]`, `#app[data-urgent-cleared]`, `#app[data-count-today\|earlier\|upcoming\|overdue\|holds\|urgent\|done]` |
| Explain badge counts | `[data-act="badge-explain"]` opens `#badgeExplain` |
| Urgent hold inspect / verify / defer | `#urgentHoldCard`, `[data-act="hold-inspect"]` opens `#holdPanel`, `[data-act="hold-verify"]`, `[data-act="hold-defer"]` |
| Urgent alarm & overdue review | `#overdueCard`, `[data-act="urgent-alarm-done"]`, `[data-act="urgent-alarm-defer"]`, `[data-act="overdue-review"]` opens `#overduePanel`, `[data-act="overdue-clear-all"]`, `[data-act="reconcile-overdue"]` |
| Time allowance selection | `#timeChooser`, `[data-act="pick-time"][data-min="30"]`, `[data-act="pick-time"][data-min="15"]`, `[data-act="choose-custom-time"]`, `[data-input="custom-min"]`, `[data-act="apply-custom-min"]` |
| Proposal swap / apply / cancel | `#proposalCard`, `[data-proposal-id="<id>"]`, `[data-act="swap-proposal"]`, `[data-act="swap-item"][data-id="<id>"]`, `[data-act="apply-proposal"]`, `[data-act="cancel-proposal"]`, `[data-act="draft-first-step"]` |
| Start / focus / pause / complete | `#todayAgenda`, `[data-act="start-task"]` opens `#focusCard`, `[data-step-idx="0"]`, `[data-act="pause-task"]`, `[data-act="complete-active"]`, `[data-act="complete-row"][data-id="<id>"]` |
| Interrupt / overrun conflict | `[data-act="interrupt-task"]` opens `#overrunCard`, `[data-act="overrun-move"]`, `[data-act="overrun-shorten"]`, `[data-act="overrun-keep"]` |
| `"I'm done"` evening close | `[data-act="im-done"]` opens `#closePanel`, `[data-close-pin="none\|<id>"]`, `[data-act="close-finish"]`, `[data-act="close-finish-zero"]` opens `#closedReceipt`, `[data-act="reopen-evening"]` |
| Earlier / series / Tuesday | `#earlierSummary[data-act="see-earlier"]` opens `#earlierPanel`, `[data-act="toggle-series"]`, `#upcomingSummary[data-act="see-upcoming"]` opens `#upcomingPanel` |
| Capture / chips / voice | `#captureForm`, `#captureInput`, `[data-act="capture-submit"]`, `[data-act="capture-voice"]`, `#captureChips`, `[data-chip-select="date\|min\|person"]` |
| Undo | `[data-act="undo"]` (present on `#undoBtn` and `#toast`) |
