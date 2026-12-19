# Planner design direction (Wave 1, step D)

Owner: session A (Opus 5.5 High, fallback for D after Carbon failed identity). Status: **for P approval. No prototype is built yet.**
Base: `9109fe6` (Planner v2.0.2, build 45.0.6). Plan: `theo/docs/planner-experience.md`.

## 0. Gate evidence

`node design/planner/direction/reconcile_sample.cjs` (headless, temp profile, synthetic fixture, every non-local request blocked) seeds 20 earlier plans, 2 on the coming Tuesday and none today, then reads the current Planner in light, toggles the theme and reads it again.

| Theme | Today | Earlier | Tue 22 Dec | All | Domains | Default selection |
|---|---|---|---|---|---|---|
| light | 0 | 20 | 2 | 22 | 22 | **All Plans** |
| dark | 0 | 20 | 2 | 22 | 22 | **All Plans** |

0 + 20 + 2 = 22 in both themes. The run also confirms the screenshot defect: on load the selection is All Plans while the page describes Today. Fix: Day opens on Today (section 4). The same script checks section 2's palette contrast (all text pairs 4.5:1 or better, brass rule 3:1 or better).

Rules that keep 22 reconciled in every layout:
- **Today count** = the `matchesPlanDateFilter(today)` set: dated today, plus matured holds, plus staff-reported done awaiting verification. It never includes earlier or future items.
- **Earlier** = the `isCarriedOverItem` set. Matured holds go to Ready, never Earlier. Ideas, parked and want-to-do items are never Earlier.
- **Coming up** shows dated counts for the next 6 days. **All dates** is a separate overview whose total equals Today + Earlier + Coming up + later + undated.
- "Leave for later" hides the Earlier prompt for this visit only. It changes no record and the count stays in the header.

## 1. Type and spacing

- One sans family (system UI stack), Arabic companion (Noto Sans Arabic / system), `font-variant-numeric: tabular-nums` for times, counts and minutes. Sentence case everywhere.
- Sizes: date title 30 px desktop / 28 px phone; section heading 13 px caps-free semibold muted; row title and inputs 16 px (17 px phone, no iOS zoom); meta 13 to 14 px. Weight 600 only for the next decision and the date.
- 8 px rhythm: 8 / 16 / 24 / 32. Row min height 48 px, touch targets 44 px. 12 px radius on cards, sheets and inputs; 8 px on chips.
- Rows group by space and a 1 px rule. Elevation only on sheets, menus and the dock. One filled primary button per area.
- Icons: one outline set at 20 px with a text label or accessible name. Drop decorative emoji.

## 2. Palettes (tokens; both themes ship together)

| Token | Light | Dark | Use |
|---|---|---|---|
| `--canvas` | `#FAF7F0` ivory | `#0F1420` ink | page |
| `--surface` | `#FFFFFF` | `#171E2D` | cards, sheets |
| `--ink` | `#1C2230` | `#ECE7DC` | text |
| `--muted` | `#5A6170` | `#A5ACBA` | meta text |
| `--rule` | `#E4DED2` | `#2A3346` | dividers |
| `--masthead` / `--on-masthead` | `#14213D` / `#F5F1E6` | `#0A0F1A` / `#F5F1E6` | header band |
| `--primary` / `--on-primary` | `#1F3A68` / `#FFFFFF` | `#9DB6E8` / `#0F1420` | the one filled action |
| `--brass` | `#9A7425` | `#D2A852` | 2 px active-day and now line only, never text |
| `--success` | `#1E6B45` | `#6FCF9A` | done, verified (always with a word or check) |
| `--waiting` | `#4B5B8A` | `#A9B5E0` | holds, waiting on someone |
| `--warn` | `#8A4B0F` | `#E3A35C` | overbooked, earlier |
| `--danger` | `#A3281E` | `#F08A80` | delete, failed sync |

Status always pairs color with a word or icon (Ready, Waiting until 14:00, Sent, Verified, Overbooked).

## 3. Layouts

### Desktop (1440 x 786, workspace max 1180 px)

```text
+--------------------------------------------------------------------------------------+
| [Planner mark]  Planning  Tasks  Delegation  Score  Prayers        (bell) (sync) (theme) |  A
+--------------------------------------------------------------------------------------+
|  Today, Sat 19 Dec  [date v]          Day  Week  Domains  Done                       |  B
|  1h 05 planned of 4h  ====------                                                     |
|  [ Add a plan...                                         (mic) (scan) [ Add ] ]      |  C
+-------------------------------------------------------+------------------------------+
|  Ready to verify                                   1  |  Capacity                    |  E
|  Verify transfer        Holding   [ Review ]          |  4h free  1h 05 planned       |
|  ---------------------------------------------------  |  ----------------------------|
|  Morning  (until Dohor 11:58)                  30 min |  20 earlier plans            |  F
|  (o) Review production sheet  WTC  High   [Move] [...]|  Choose what belongs today.  |
|  Afternoon                                     20 min |  [ Review 20 ]  Leave for later|
|  (o) Call auditor            Holding      [Move] [...]|  ----------------------------|
|  Evening   + Add to evening                           |  Coming up                   |  G
|  ---------------------------------------------------  |  Tue 22 Dec        2 plans > |
|  [ Evening close ]   (after Maghrib)                  |  Next prayer  Asr 14:41  in 2h|  H
+-------------------------------------------------------+------------------------------+
```

- **A** Masthead (midnight band). Five labeled destinations, badges only for actionable exceptions (Ready count on Tasks, follow-ups due on Delegation). Bell holds alerts and notification history. Sync shows saved locally / syncing / failed + Retry, only when that state is true.
- **B** Date is the title. Date picker replaces the 8-cell strip; "All dates" lives inside the picker as an overview, never the default. Load bar uses tabular minutes; the brass line marks today.
- **C** Single capture entry for this context. Enter saves a plain title. Parsed date, slot or person shows as editable chips under the input before commit.
- **D (left, about 2/3)** Agenda. Ready to verify first, visually distinct (outline badge + Review button, no checkbox). Periods follow prayer windows; an empty period collapses to "+ Add to ...". A focus outcome is pinned in its real slot with a star, not duplicated above. Row actions sit next to the title: checkbox, Move, overflow menu.
- **E-H (right, about 1/3, quiet)** Capacity, Earlier decision, Coming up, next prayer. Collapses under the agenda below 1120 px.
- Empty day: agenda shows "Nothing scheduled. 4h available." plus one tappable example that fills a draft. The capture stays in place.

### Phone (390 x 844)

```text
 Planner                      (bell)      0  status bar + 52 px masthead
 Today, Sat 19 Dec          [date v]     64
 Nothing scheduled  4h available         100
 [ Add a plan...          (mic)  [+] ]   124  input 48 px
 Day   Week   Domains   Done             188  segmented, 44 px
 --------------------------------------  236
 20 earlier plans                        248  first action block starts < 320 px
 Choose what belongs today.
 [ Review 20 plans ]   Leave for later   300  primary button 44 px, fully visible
 Coming up
 Tue 22 Dec                 2 plans  >
 ...
 [Planning] [Tasks] [Delegation] [Score] [Prayers]   dock 64 px + safe area
```

- Busy day: Ready card, then Morning / Afternoon / Evening rows; Ready begins at about 248 px. Earlier becomes a one-line row "2 earlier plans [Review]" after the agenda.
- Overflow actions open a bottom sheet with a visible Close and a title. Sheets reserve keyboard, dock and safe-area space; nothing floats over the list (the verification notice moves into the Ready card).
- Filters: one labeled "Filters" button opens a sheet. No horizontal chip strips that run past the edge.

### Other sections (same shell, same row and sheet components)

- **Tasks**: Ready, Active, Waiting (with "unlocks at" text). Search + Filters sheet (category, unit, priority, recurrence, date) with applied chips and Clear all. Task detail opens beside the list on desktop, as a sheet on phone; closing restores list and focus.
- **Delegation**: Follow-ups due, then pipeline by stage. Row = person, deliverable, promised date, last update, one next action. Unassigned is its own group. "Staff reported done" and "Verified by you" are separate labeled stages. Assign is a short form; sharing is a separate step with a preview.
- **Score**: today's result, change, 7-day trend; expandable arithmetic (start 50%, gains, deductions). Reset lives in a menu with confirmation.
- **Prayers**: next prayer, time, countdown first; bilingual schedule; method, offsets, chime, master alerts and device diagnostics in labeled settings. "Alerts on" is separate from "this device can receive alerts".

## 4. Component rules

| Component | Rule |
|---|---|
| Task row | Checkbox (ordinary) or Review button (verify) on the left, never both. Title 16 px, one meta line (unit, priority word, minutes). Max 2 inline actions + overflow. Focus outline 2 px `--primary`. |
| Ready card | Outline + "Ready" word, opens evidence and the existing verify flow. Sits above the agenda in Day and leads Tasks. |
| Period block | Heading with prayer boundary and minutes. Empty period = single insertion line. Evening holds Evening close. |
| Earlier prompt | Count, one sentence, Review (primary) + Leave for later (text). Review opens a selectable list sorted urgency then age, showing destination and remaining minutes before Apply. |
| Bulk preview | Pull top 3, Park stale, Smart balance always preview names, from and to dates, conflicts and exclusions, then Apply. Undo toast 8 s plus persistent Undo chip until next bulk action. Holds and timers are excluded and listed as such. |
| Move | Date picker + slot, shows new load and warns before overbooking. Max 3 actions from row to done. Week drag is desktop-only sugar for the same action. |
| Sheet | Title, Close, Escape and Back close it, focus returns to the opener, drafts persist. |
| Capture preview | Editable chips for date, time anchor, person, reminder. Voice, scan, multi-item and Break down always preview with Retry and Cancel; submit disables while pending; nothing dispatches from a parse. |
| Feedback | 150 to 200 ms move transition (none under reduced motion). Toasts above the dock, never over the list. Saved / Saved locally / Failed + Retry match real state. |
| RTL | Mirror layout under `dir=rtl`; times and counts stay LTR tabular. |

## 5. Workflow map and action inventory

Markers: **[R]** changes a record (local save, then sync). **[X]** leaves the device or reaches another person or service; always needs preview or explicit confirm. **[V]** view state only.

```text
Capture --(Enter)--> Today agenda --(Move / Smart balance)--> another date
   |  (parse chips, voice, scan, break down: preview first)          |
   v                                                                 v
Earlier prompt --Review--> select + preview --Apply [R]--> Today / Week / Parked --Undo [R]
Today row --checkbox [R]--> Done history --Reopen [R]--> visible destination
Hold / timer --matures--> Ready --Review--> verify flow [R] --> Done
Assign (Delegation) [R] --Share preview--> WhatsApp / link [X] --> staff reports done --> you verify [R]
Evening close --> review done + remaining --> preview tomorrow --> apply [R] --> receipt --> Score [R]
```

Every existing control has a home (24 `data-act` handlers plus named buttons, from the current code):

| Existing action | New home | Mark |
|---|---|---|
| `toggle-done` | Row checkbox; Done > Reopen | R |
| `open-workbench` | Row tap opens task detail (side panel / sheet) | V |
| `set-horizon`, `snooze-1d`, `snooze-3d` | Row Move (date picker with Tomorrow, +3 days, Week presets) | R |
| `set-day-slot` | Move > slot; desktop drag between periods | R |
| `toggle-focus-outcome` | Row overflow > Pin as focus (star in its slot) | R |
| `move-cluster`, `set-cluster` | Row overflow > Change category | R |
| `add-step`, `toggle-step`, `delete-step` | Task detail checklist | R |
| `delete` | Row overflow > Delete, with undo | R |
| `release-now` | Waiting row > Release now (confirm) | R |
| `hand-to-theo` | Row overflow > Hand to THEO | X |
| `toggle-carried-list` | Earlier prompt > Review / Leave for later | V |
| `triage-pull-top3`, `triage-park-stale` | Earlier review > preview > Apply | R |
| `undo-bulk-triage` | Undo toast + chip | R |
| `btn-auto-plan-today` (Smart balance) | Day header overflow > preview > Apply | R |
| `toggle-completed-archive` | Done tab | V |
| `set-del-stage` | Delegation row next action / stage menu | R |
| `whatsapp`, `person-digest`, `btn-add-and-whatsapp`, `btn-np-submit-wa` | Share step with recipient, text and link preview | X |
| `copy-link` | Delegation row overflow > Copy staff link (creates token) | R X |
| `btn-goto-delegation-studio`, `btn-open-new-plan`, `btn-np-*`, roster buttons, `btn-pick-assignee`, `btn-quick-add-person` | Delegation > Assign form and People | R |
| `capture-submit-btn`, `sheet-quick-add`, `btn-draft-details`, key `n` | Capture input; `n` stays global | R |
| `btn-voice-capture`, `btn-import-audio-note`, `btn-image-capture`, `btn-import-image-scan`, `btn-ai-decompose` | Capture input icons > preview | X then R |
| `btn-open-text-setup`, `btn-mint-ingest-token` | Settings > Text to Plan | X |
| `btn-banner-*`, `btn-push-toggle`, `btn-notif-*` | Bell > alerts and device setup (permission asked in context) | X |
| `btn-prayer-*`, `data-prayer-*` | Prayers > settings sheet; test push | R / X |
| `btn-score-today`, `hud-score-btn`, `data-score-date`, `data-ec-*` | Score and Evening close | R |
| `btn-score-reset` | Score menu > Reset with confirm | R |
| `btn-sync-now`, `btn-pair-*`, `planner-gate-*`, `btn-planner-migrate*` | Masthead sync / Settings; sign-in gate unchanged | X |
| `btn-theme-toggle` | Masthead | V |
| Enter, Escape | Submit capture; close sheet and restore focus | V |

## 6. Open questions for P

1. Approve replacing the 8-cell date strip with a date picker plus "Coming up" list, or keep a compact 7-day strip on desktop only.
2. Approve Smart balance moving from the toolbar into the Day header overflow (still one tap away, always previewed).
3. Confirm A builds the single-column variant with the same tokens for Neon's comparison.
