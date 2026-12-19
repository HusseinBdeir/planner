# Planner PWA Design Direction (Wave 1 Primary Specification)

**Author:** Session D (`gemini-4-carbon-high`)  
**Scope:** Cross-section visual direction, desktop and phone layout geometry, four Day states (`22-plan baseline`, `populated`, `empty`, `overload`), light/dark tokens, component rules, reachability inventory, and five-section workflow map with explicit state-mutation and external-action labels.  
**Target Repository:** `bhfirms/command` (`https://planner.husseinbdeir.workers.dev/`)

---

## 1. Sample Confirmation: Daily Workload vs. Earlier Items (22-Plan Baseline)

Verified against `js/app.js` (`isCarriedOverItem`, `isReadyNowItem`, `matchesPlanDateFilter`, `renderPlanningView`) and `js/planner_engine.js` using a synthetic 22-plan fixture anchored at **Saturday, 19 December 2026 (`2026-12-19`, `09:00 Asia/Beirut`)**:

| Bucket | Count | Criteria in Ledger (`theo_command_state_v1`) | Where It Belongs in Wave 1 UI |
| --- | ---: | --- | --- |
| **Scheduled Today** | **0** | `planDate === '2026-12-19'` or matured `Ready` hold (`matureAt <= now`) or `delegationStatus === 'done'` | **Today Agenda** (`0m planned of 4h` / `240 min` daily focus budget) |
| **Earlier Plans** | **20** | Active `planDate < '2026-12-19'`, excluding matured holds, active future holds (`matureAt > now`), `ideas`/`want_to_do`/`parked`, and staff-completed items | **Earlier Plans Decision Card** (`20 earlier plans · Choose what belongs today` -> `[ Review 20 plans ]` + `Leave for later`) |
| **Upcoming (Tue 22 Dec)** | **2** | Active `planDate === '2026-12-22'` (`horizon: 'week'`) | **Coming Up Summary** (`Tue 22 Dec · 2 plans · 55m ›`), excluded from Today's count and load |
| **Total Active Plans** | **22** | `0 + 20 + 2 = 22` (`reconciled: true`, `0` hidden, `0` duplicated) | **`All dates (22)`** overview inside Date Picker / Week / Domains, never highlighted when viewing Today |

### Four Root Causes Fixed by This Direction

1. **Contradictory cold-boot selection:** In `v45.0.6`, `state.selectedPlanDate` boots as `''`, causing `.horizon-week-strip` to highlight **`All Plans (22)`** while `.day-architect-summary` titles the page **`Today, Dec 19 (0 plans · 0m)`** and top/dock badges report `22` beside `Day (0)`. **Rule:** Cold open defaults explicitly to `Today` (`todayIso()`). `All dates (22)` is a distinct overview mode that shows dated totals grouped by day.
2. **Phone fold burial (`~540 CSS px` -> `<= 264 CSS px`):** Stacking the masthead, 2-row capture deck, alert setup banner, 8-cell date strip, mode/action toolbar, and triage card pushes the first actionable card to `~540 px` on `390 x 844`. **Rule:** Consolidate top chrome so the first ready action or earlier-plans review card begins at **`216 CSS px` (`<= 264 px` with subline, strictly inside the `320 CSS px` Wave 1 gate)** and its primary button is usable without scrolling.
3. **Duplicate / triplicate row rendering in Day:** `v45.0.6` renders `dayReadyItems`, `outcomeCandidates` (`isFocusOutcome || p1 || p2`), and `windowsHtml` from the same `dayItems` array without deduplication. **Rule:** Each active item renders **once** in Day: matured verifications appear in `Ready to verify`; scheduled tasks appear in their real prayer time slot (`Morning`, `Afternoon`, `Evening`) with an inline brass `★ Outcome` marker and a compact jump strip when pinned.
4. **Competing empty chrome:** When Today has `0` scheduled plans and `20` earlier plans, rendering three empty prayer window boxes, a `Clean slate` card, and `Previously Completed Tasks` dilutes the decision. **Rule:** Suppress empty prayer periods and completed archives on an empty Today; lead with the Earlier Plans decision card (or a single tap-to-draft example when `earlier === 0`).

---

## 2. Visual Direction: Midnight Masthead & Warm Ivory Agenda

**Design Thesis:** A quiet, authoritative paper desk agenda bound under a **Midnight-Blue Masthead** (`#0B1730`) over a **Warm Ivory Canvas** (`#F6F3EC` ground, `#FCFBF8` agenda sheet) divided by **1px Hairline Ink Rules** and anchored by **one 2px Aged-Brass Rule** marking the active day or current prayer boundary. The schedule itself carries the visual weight.

### Brand & iOS Standalone Contract Preservation (`Admin/test_pwa_ios_contract.py`)

- Keep `.hud-ribbon` as the top-edge masthead selector and keep `icon.svg` as the Planner mark.
- Paint `.hud-ribbon`, `.pwa-status-bar-surface`, and `<meta name="theme-color" id="meta-theme-color">` with the same **opaque 6-digit hex token** (`#0B1730` in light mode, `#060E1E` in dark mode) and `backdrop-filter: none !important`.
- Preserve `html, body { overscroll-behavior: none; }`, `* { touch-action: manipulation; }`, gated `100dvh` vs. `html.ios-standalone { height: 100vh !important; }`, `--ios-pwa-top-clear`, and `#planner-auth-gate` (`3x4` `dir="ltr"` numeric keypad with coarse-pointer OS-keyboard suppression).

### Light & Dark Palettes (All Text Pairs WCAG AA `>= 4.5:1`)

| Token | Light Mode | Contrast (Light) | Dark Mode | Contrast (Dark) | Usage Rule |
| --- | --- | --- | --- | --- | --- |
| `--bg-masthead` | `#0B1730` | `16.4:1` vs `#F8F6F0` | `#060E1E` | `17.5:1` vs `#F3F6FB` | Opaque `.hud-ribbon`, `.pwa-status-bar-surface`, `meta[name="theme-color"]` |
| `--text-masthead` | `#F8F6F0` | `16.4:1` on masthead | `#F3F6FB` | `17.5:1` on masthead | Masthead brand, active desktop tab label, header icons |
| `--text-masthead-muted` | `#B8C4DB` | `9.1:1` on masthead | `#9FB0CC` | `8.4:1` on masthead | Inactive desktop nav labels, quiet header metadata |
| `--bg-canvas` | `#F6F3EC` | Base ground | `#091222` | Base ground | App viewport canvas behind agenda sheet and right rail |
| `--bg-paper` | `#FCFBF8` | Primary surface | `#0F1C33` | Primary surface | Main agenda surface, task rows, score & prayer schedules |
| `--bg-tray` | `#EFECE4` | Recessed surface | `#0B1628` | Recessed surface | Right rail trays, collapsed empty slot bar, filter wells |
| `--bg-sheet` | `#FFFFFF` | Elevated overlay | `#152644` | Elevated overlay | Bottom/side sheets, date popover, floating overflow menu |
| `--text-primary` | `#0F1B2D` | `15.8:1` on paper | `#F3F6FB` | `14.7:1` on paper | Date heading, task titles, form values, primary figures |
| `--text-secondary` | `#3B4A62` | `8.5:1` on paper | `#C5D1E3` | `9.6:1` on paper | Prayer window hours, notes preview, secondary controls |
| `--text-muted` | `#5B6B82` | `5.1:1` on paper | `#8DA0BE` | `5.3:1` on paper | Supporting metadata, timestamps, hints (strictly `>= 4.5:1`) |
| `--rule-ink` | `rgba(15, 27, 45, 0.10)` | Hairline divider | `rgba(197, 209, 227, 0.14)` | Hairline divider | `1px` row dividers and major surface borders |
| `--rule-strong` | `rgba(15, 27, 45, 0.18)` | Input / control edge | `rgba(197, 209, 227, 0.24)` | Input / control edge | Inputs, resting secondary buttons, checkbox rings |
| `--accent-brass-line` | `#C48F2B` | `2px` active marker | `#E5B85C` | `2px` active marker | **Single active indicator:** active tab underline, current time/window rule, `★` pin |
| `--accent-brass-text` | `#8A5D10` | `5.4:1` on paper | `#E5B85C` | `8.6:1` on paper | Text companion for brass badges and pinned outcome labels |
| `--action-primary-bg` | `#0B1730` | `16.4:1` vs `#FFFFFF` | `#E5B85C` | `11.2:1` vs `#081120` | **One filled primary button per area** (`Review 20 plans`, `Save`, `Verify`) |
| `--status-ready` / `--status-ready-bg` | `#0B7A56` / `#E8F6F0` | `5.2:1` | `#34D399` / `rgba(16, 185, 129, 0.14)` | `8.1:1` | Matured holds, `Ready to verify`, verified/kept score (`+ word + check/review icon`) |
| `--status-urgent` / `--status-urgent-bg` | `#B91C1C` / `#FCECEC` | `6.3:1` | `#F87171` / `rgba(239, 68, 68, 0.15)` | `5.8:1` | Overloaded budget, overdue SLA, P1 critical, score slip (`+ word + alert icon`) |
| `--status-hold` / `--status-hold-bg` | `#9A5804` / `#FDF3E3` | `5.3:1` | `#FBBF24` / `rgba(245, 158, 11, 0.14)` | `9.2:1` | Waiting timer, cooling-off hold, `Sent` awaiting seen (`+ word + clock icon`) |
| `--status-del` / `--status-del-bg` | `#1D56B8` / `#EBF2FD` | `6.8:1` | `#7AB3FF` / `rgba(96, 165, 250, 0.15)` | `7.1:1` | Delegated `@Person`, `Seen / Working` stage (`+ @Name + person icon`) |

### Typography, Iconography & Spatial Grid

- **Font stack:** `'Instrument Sans', 'IBM Plex Sans Arabic', 'Noto Sans Arabic', -apple-system, BlinkMacSystemFont, sans-serif` across all UI, Latin digits, and Arabic text. Keep `font-variant-numeric: tabular-nums` on every time, duration, count, percentage, dollar amount, and countdown (`04:57`, `1h 05m`, `$3,200`, `75%`). Avoid monospace in user-facing labels and never use monospace on `#planner-auth-gate`.
- **Hierarchy & case:** Sentence case everywhere (except established acronyms `WTC`, `VAT`, `NSSF`, `SOA`, `SLA`, `GPS`, `P1`, `P2`). Reserve `font-weight: 700` for the page date/title and **the single next decision**.
  - **Date / Section Title:** `28px` phone / `30px` desktop (`line-height: 1.15`, `font-weight: 700`, `letter-spacing: -0.02em`).
  - **Hero Metric (Score `%` / Next Prayer `11:41`):** `24px` (`line-height: 1.15`, `font-weight: 700`, `tabular-nums`).
  - **Task Title & All Form Controls:** `16px` (`line-height: 1.38`, `font-weight: 500` default, `600` pinned/ready; `font-size: 16px !important` on `<input>`, `<select>`, `<textarea>` at `<= 768px` so iOS Safari never auto-zooms).
  - **Supporting Metadata & Pills:** `13px–13.5px` (`line-height: 1.35`, `font-weight: 500`).
  - **Section Subheaders / Table Headers:** `12px` (`line-height: 1.3`, `font-weight: 600`, sentence case).
- **Bilingual `EN | عربي` alignment:** Apply `unicode-bidi: plaintext` on user-authored titles/notes so mixed Arabic/English plans read naturally; wrap clock times and numeric offsets in `<span dir="ltr" class="tabular">` beside Arabic prayer names (`الفجر`, `الظهر`, `المغرب`).
- **Icons:** Replace all decorative OS emoji (`☀️💼🧠💪🤝🎮📺🎧📱🔞🕌⏳📋💬📲`) with consistent `18x18` (`20x20` dock) `stroke="currentColor"` `stroke-width="1.65"` outline SVGs paired with visible text labels. Zero native `[title]` attributes.
- **8px rhythm & elevation:** `8px` spacing unit (`4px` inline tag gap, `8px` control gap, `12px` mobile outer gutter `12px..378px`, `16px` surface padding, `24px` section gap, `32px` desktop column gap). `12px` radius on major surfaces/sheets, `8px` on buttons/inputs. Group rows with whitespace and `1px` `--rule-ink` dividers; reserve shadows (`0 14px 36px rgba(11, 23, 48, 0.16)`) strictly for sheets and floating menus.

---

## 3. Annotated Layouts: Four Day States (Desktop `1440 x 786` & Phone `390 x 844`)

### Viewport Frame & Responsive Breakpoints

- **Desktop (`>= 1120px`, tested at `1440 x 786`):** `48px` Midnight Masthead with 5 labeled destinations (`Planning`, `Delegation`, `Tasks`, `Score`, `Prayers`), theme toggle, and Notification Bell. Centered workspace constrained to **`max-width: 1180px`** (`24px` horizontal padding). Inside `Planning -> Day`: **2-column asymmetric split** with **`764px` (`~66%`) Main Agenda Sheet** and **`360px` (`~34%`) Quiet Context Rail** (`32px` gutter).
- **Compact Desktop / Tablet (`768px..1119px`):** Collapse the right rail cleanly into inline top/bottom summary strips (`single-column <= 760px` centered sheet) so task titles never cramp; switch navigation to the 5-item labeled bottom dock.
- **Phone (`390 x 844`, plus `320px` narrow & `844 x 390` landscape):**
  - `y = 0..48px` (`48px`): Midnight Masthead (`Planner` mark + wordmark left; Theme + Bell with unread badge right).
  - `y = 48..112px` (`64px`): Date & Load Header (`Today, Sat 19 Dec [ ▾ ]` `28px` + `13.5px` load subtitle / thin `3px` capacity bar).
  - `y = 112..164px` (`52px`): Single-row Capture Bar (`[ Add a plan...   Mic  Scan  + ]`, `44px` control height, `16px` input text).
  - `y = 164..204px` (`40px`): 4-lens underline bar (`Day  Week  Domains  Done`, `2px` brass active underline on `Day`, zero bloated count pills on inactive tabs).
  - **`y = 216px` (`< 320 CSS px` Wave 1 acceptance gate):** **First Ready Action or Empty-Day Review Card begins here**, with its primary action button completing by **`y = 308px`**, leaving `462px` of clean viewport above the `74px` (`y = 770..844px`) 5-tab bottom dock!

---

### State 3A. The 22-Plan Baseline (`0 Today · 20 Earlier · 2 Tue 22 Dec`)

**Desktop (`1440 x 786`, `1180px` workspace): Date, load, primary decision, and upcoming Tuesday visible together above the fold:**

```text
+------------------------------------------------------------------------------------------------------------------+
| [II] Planner            Planning*    Delegation    Tasks    Score    Prayers                      [Moon] [Bell]  | 48px Midnight Masthead (#0B1730)
+------------------------------------------------------------------------------------------------------------------+
  |<----------------------------------------- 1180px Centered Workspace ---------------------------------------->|

  Today, Sat 19 Dec [v]                                         Capacity                           0m of 4h (0%)
  Nothing scheduled today · 4h focus budget available           [--------------------------------------] 4h free

  +----------------------------------------------------------+  Earlier plans                                 20
  | Add a plan, @person, or prayer time...   [Mic][Scan][+]  |  From 1 Dec onward · Kept out of Today
  +----------------------------------------------------------+  [ Review 20 plans ]

  Day*        Week        Domains        Done                   Coming up
  ====--------------------------------------------------------  Tue 22 Dec                       2 plans · 55m >
                                                                All dates overview                    22 plans >
  +----------------------------------------------------------+
  | 20 earlier plans                                         |  Next prayer · Beirut
  | Choose what belongs today. Nothing moves automatically.  |  Dohor (الظهر)                            11:41
  |                                                          |  In 2h 41m · Evening Close after Maghrib (17:24)
  | [ Review 20 plans ]     Leave for later                  |
  +----------------------------------------------------------+
```

**Phone (`390 x 844`): First primary decision starts at `y = 216px` (`< 320px` gate), fully usable without scrolling:**

```text
+--------------------------------------+ y=0
| [II] Planner           [Moon] [Bell] | 48px  Midnight Masthead (#0B1730)
+--------------------------------------+ y=48
| Today, Sat 19 Dec              [ v ] | 64px  28px bold date + picker trigger
| Nothing scheduled · 4h available     |       13.5px calm load line
+--------------------------------------+ y=112
| [ Add a plan...       [Mic][Scan][+] | 52px  44px input shell (16px font)
+--------------------------------------+ y=164
| Day*      Week      Domains     Done | 40px  2px brass rule under Day
+======================================+ y=204 (12px gap -> card at y=216)
| +----------------------------------+ | y=216 <-- STARTS <= 264px (< 320px GATE)
| | 20 earlier plans                 | |
| | Choose what belongs today.       | |
| | [ Review 20 plans ]  Leave later | | y=308 <-- 44px button fully above fold
| +----------------------------------+ |
|                                      |
| Coming up                            | y=332
| Tue 22 Dec            2 plans · 55m >| y=384 (Tapping opens Tue 22 Dec in Day)
|                                      |
|                                      | (Empty periods & completed archive
|                                      |  suppressed while Today = 0 plans)
+--------------------------------------+ y=770
|  Plan*   Deleg   Tasks  Score  Pray  | 74px  5 labeled dock items (safe-area)
+--------------------------------------+ y=844
```

- **Behavioral rules on 22-plan state:**
  - `"Leave for later"` (`Leave later` at `320px` width) collapses the prompt into a quiet single-line link (`20 earlier plans · Review`) for **this session visit only** (`[UI-ONLY]` in memory, **never parks, reschedules, or mutates records**).
  - Tapping `Tue 22 Dec · 2 plans ›` switches the Day header to **`Tue, 22 Dec [ ▾ ]`** (`55m planned of 4h`) with an inline `Back to Today` action, keeping Tuesday strictly out of Today's count.

---

### State 3B. Populated Day (`Ready to Verify` + Single-Appearance Prayer Agenda + Earlier Remainder)

Sample: `1` matured hold (`Verify Whish transfer`, `15m`), `2` scheduled Today tasks (`Review WTC production sheet` `30m` `P1 ★`, `Call auditor` `20m`), `0` Evening tasks, `2` remaining earlier plans (`total Today load = 1h 05m of 4h`).

**Desktop (`1440 x 786`, `1180px` workspace):**

```text
+------------------------------------------------------------------------------------------------------------------+
| [II] Planner            Planning*    Delegation    Tasks(1)    Score    Prayers                   [Moon] [Bell]  |
+------------------------------------------------------------------------------------------------------------------+
  Today, Sat 19 Dec [v]                                         Capacity                        1h 05m of 4h (27%)
  1h 05m planned of 4h · Outcomes: ★ Review WTC sheet (1/3)     [==========----------------------------] 2h 55m free

  +----------------------------------------------------------+  Earlier plans                                  2
  | Add a plan, @person, or prayer time...   [Mic][Scan][+]  |  2 items from earlier dates          [ Review 2 ]
  +----------------------------------------------------------+
  Day*        Week        Domains        Done                   Coming up
  ====--------------------------------------------------------  Tue 22 Dec                       2 plans · 55m >
                                                                Thu 24 Dec                        1 plan · 30m >
  +----------------------------------------------------------+
  | READY TO VERIFY · 1                                      |  Next prayer · Beirut
  | [!] Verify Whish transfer ($250)             [ Review ]  |  Dohor (الظهر)                            11:41
  |     Holding · 24h wait matured · 15m                [...] |  In 2h 41m · [ Evening Close ]
  +----------------------------------------------------------+
  Morning · Fajr 05:09 - Dohor 11:41                  30 min
  ------------------------------------------------------------
  ( ) ★ Review WTC production sheet                     [...]   <-- Appears ONCE (inline ★, jump link above)
        WTC · Mfg · P1 High · 30m
  ║ 09:00 Current time (2px brass rule) ──────────────────────
  Afternoon · Dohor 11:41 - Maghrib 16:54             20 min
  ------------------------------------------------------------
  ( )   Call auditor for VAT file                       [...]
        Holding · @Auditor · 20m

  Evening · After Maghrib 16:54                        + Add    <-- Empty period collapsed to 1-line insertion bar
```

**Phone (`390 x 844`):**

```text
+--------------------------------------+ y=0
| [II] Planner           [Moon] [Bell] | 48px
+--------------------------------------+ y=48
| Today, Sat 19 Dec              [ v ] | 64px
| 1h 05m planned of 4h      ====------ |
+--------------------------------------+ y=112
| [ Add a plan...       [Mic][Scan][+] | 52px
+--------------------------------------+ y=164
| Day*      Week      Domains     Done | 40px
+======================================+ y=204
| +----------------------------------+ | y=216 <-- Ready action starts at 216px (< 320px)
| | Ready to verify                1 | |
| | Verify Whish transfer  [Review]  | | y=286 <-- Distinct [Review] button, NOT checkbox
| +----------------------------------+ |
| Morning · 05:09 - 11:41       30 min | y=304
| ------------------------------------ |
| ( ) ★ Review WTC production    [...] | y=332 (44px touch check left, 44px [...] right)
|       WTC · Mfg · P1 · 30m           |
| Afternoon · 11:41 - 16:54     20 min | y=396
| ------------------------------------ |
| ( )   Call auditor             [...] | y=424
|       Holding · 20m                  |
| Evening · After 16:54          + Add | y=484 (Collapsed single-line affordance)
| ------------------------------------ |
| 2 earlier plans           [ Review ] | y=528
+--------------------------------------+ y=770
|  Plan*   Deleg  Tasks(1) Score Pray  | 74px
+--------------------------------------+ y=844
```

- **Distinct verification vs. completion:** `[ Review ]` on a `Ready to verify` item opens its evidence/notes verification sheet (`[ Verify & Complete ]` or `[ +24h Hold ]`); `( )` on an ordinary task completes immediately in 1 tap with a `2.2s` in-place grace window and `Undo` toast.
- **Row actions (`[...]`):** Tapping the row title opens **Task Detail** (desktop right drawer / phone bottom sheet). Tapping `[...]` opens a compact floating action menu (`Move to Afternoon/Evening/Tomorrow/Date`, `Pin ★ Outcome`, `Delegate`, `Hand to THEO` when `buId === 'tech'`, `Delete`), keeping every move within `2` taps without stranding 6 tiny chips across a wide card.

---

### State 3C. Truly Empty Workspace (`0 Today · 0 Earlier · 0 Upcoming`)

**Desktop (`1440 x 786`) & Phone (`390 x 844`):**

```text
Desktop Main Column (764px)                                   Phone (390 x 844)
------------------------------------------------------------  +--------------------------------------+ y=0
Today, Sat 19 Dec [v]                                         | [II] Planner           [Moon] [Bell] | 48px
Nothing scheduled · 4h available                              +--------------------------------------+ y=48
[ Add a plan, @person, or prayer time...   [Mic][Scan][+] ]   | Today, Sat 19 Dec              [ v ] | 64px
Day*        Week        Domains        Done                   | Nothing scheduled · 4h available     |
====--------------------------------------------------------  +--------------------------------------+ y=112
+----------------------------------------------------------+  | [ Add a plan...       [Mic][Scan][+] | 52px
| Start today's agenda                                     |  +--------------------------------------+ y=164
| Type a plan above, dictate by voice, or try an example:  |  | Day*      Week      Domains     Done | 40px
|                                                          |  +======================================+ y=204
| [ "Review WTC report after Dohor" -> Populate draft ]    |  | +----------------------------------+ | y=216 (< 320px)
+----------------------------------------------------------+  | | Start today's agenda             | |
Morning · 05:09 - 11:41                              + Add    | | Tap an example to fill a draft:  | |
Afternoon · 11:41 - 16:54                            + Add    | | [ "Call Karim after Dohor" ]     | | y=296
Evening · After 16:54                                + Add    | +----------------------------------+ |
                                                              +--------------------------------------+ y=770
```

- Tapping the example populates `#capture-input` and opens the editable `#live-advisor-drawer` preview (`Date: Today`, `Window: Afternoon (after Dohor)`, `Recipient: @Karim`) **without saving a record** (`[UI-ONLY]`) until the user presses `Enter` or `Save`.

---

### State 3D. Overloaded Day (`5h 20m Planned of 4h` · `+1h 20m Over Budget`)

**Desktop (`1440 x 786`) & Phone (`390 x 844`):**

```text
Phone Header + Overload Relief Banner (390 x 844)             Desktop Right Rail + Relief Preview
+--------------------------------------+ y=48                 --------------------------------------------------
| Today, Sat 19 Dec              [ v ] | 64px                 Capacity                   5h 20m of 4h (+1h 20m)
| [!] 5h 20m of 4h · 1h 20m over ===!! | (Crimson overflow)   [============================|!!!!!!!!!] Over 4h
+--------------------------------------+ y=112                Pinned ★ Outcomes (3)                  1h 45m
| [ Add a plan...       [Mic][Scan][+] | 52px                 Unpinned P2 / P3 plans (7)             3h 35m
+--------------------------------------+ y=164                [ Preview Smart Balance ]
| Day*      Week      Domains     Done | 40px
+======================================+ y=204                Composer Auto-Defer Preview (when typing new plan):
| +----------------------------------+ | y=216 (< 320px)      +------------------------------------------------+
| | [!] Over 4h budget by 1h 20m     | |                      | Draft: "Prepare Q4 tax memo" (30m)             |
| | 3 unpinned plans can move to     | |                      | Today is full -> Scheduled Sun 20 Dec (Morn)   |
| | Tomorrow while keeping ★ & holds.| |                      | [ Keep Today ]  [ Change Date ]   [ Save ]     |
| | [ Preview Balance ]   Keep as-is | | y=310                +------------------------------------------------+
| +----------------------------------+ |
```

- **`[ Preview Balance ]` (`Smart Balance`):** Never mutates silently. Opens a deterministic preview sheet showing exact item names proposed to shift across prayer windows or to `Tomorrow`, new daily minute totals (`5h 20m -> 3h 50m`), and protected exclusions (`★ Top Outcomes`, active timers/holds, fixed-time alarms) before `[ Apply changes ]`, followed by a 1-tap `[ Undo ]` banner.

---

## 4. Component Rules & Action Reachability Guide

### 4.1 Shell, Navigation & Exception-Only Badges

- **Five primary destinations (identical order and `data-tab` keys on desktop & phone):**
  1. `Planning` (`data-tab="planning"`): Scheduling across `Day`, `Week`, `Domains`, `Done`.
  2. `Delegation` (`data-tab="delegated"`): Follow-ups due, 4-stage pipeline, team workload & WhatsApp handoff.
  3. `Tasks` (`data-tab="tasks"`): Execution list with `Ready`, active action tasks, waiting holds/timers, filters & task detail.
  4. `Score` (`data-tab="score"`): Daily 100-point discipline ledger (`50%` base + 5 Do's - 5 Don'ts) & `Evening Close`.
  5. `Prayers` (`data-tab="prayers"`): Next Shia Ja'fari prayer, countdown, daily & 7-day schedules, alert settings.
- **Exception-only badges (eliminating permanent `22` badge noise):**
  - `Planning`: hidden during normal operation; shows count only when **today has overdue time-specific reminders**.
  - `Delegation`: count of **actionable exceptions** (`Staff Done · Verify`, `Blocked`, or overdue follow-up SLA).
  - `Tasks`: count of **`Ready to verify`** items (`matureAt <= now`).
  - `Score`: quiet dot only after Maghrib when today's score is still unclosed (`closedAt === 0`).
  - `Prayers`: countdown pill only when the next prayer is **`<= 15 min`** away; full `--:--` pill lives in the desktop right rail and `Prayers` tab.
  - **Bell (`#btn-push-toggle`):** carries the red unread inbox badge (`#push-count-badge`, mirrored to `navigator.setAppBadge`) and consolidates all push permission setup, device subscription status, and 5-channel toggles (removing permanent inline setup banners from the agenda).

### 4.2 Unified Capture Bar & Editable Pre-Commit Previews

- **One capture entry per context:** Top composer in `Planning` and `Tasks` (plus global `n` shortcut when no input is focused, and `+ Assign` in `Delegation`).
- **Plain `Enter` fast path:** Typing `"Check cement stock"` and pressing `Enter` saves immediately in 1 step for the active date (`Today` by default) with `hasAlarm: false` and **zero alarm/timer badge**.
- **Inferred timing, prayer anchors & recipients:** Typing `"Call Karim tomorrow after Dohor"` renders an inline editable chip bar (`#live-advisor-drawer`) **before** or during commit showing:
  - `Date: Sun 20 Dec [v]` · `Window: Afternoon (after Dohor 11:41) [v]` · `Delegate: @Karim [x]` · `Unit: WTC · Mfg [v]` · `Duration: 20m [v]` · `+ Reminder time` (never mounting an empty `<input type="time">` by default on iOS).
- **Mandatory preview before commit on AI / Voice / Scan / Multi-item:**
  - **Voice (`#btn-voice-capture` / audio import):** Shows live `0:00` recording pill + `✕ Cancel` (cancelling leaves draft empty). On stop, Worker Whisper populates editable text + multi-item preview rows (with per-row `[x]` exclude toggle) and preserves `Voice:` transcript in notes upon user submit.
  - **Screenshot / Receipt Scan (`#btn-image-capture` / paste / drop):** Downscales `<= 1280px` `<canvas>`, runs Worker Vision, and opens `#scan-review-banner` showing extracted `$amount`, counterparty, and date hint. **Never commits a `$` hold or task before explicit user submit.**
  - **`Break Down` (`#btn-ai-decompose`):** Calls `op: "smart_plan"`, renders editable checklist steps in preview with `Retry` and `Cancel`, and guards against duplicate submit while in flight.

### 4.3 Sheets, Touch Targets, Focus & Honest Sync Feedback

- **Touch & pointer ergonomics:** Every interactive control (`checkbox`, `[...]`, `[ v ]` date picker, Mic, Scan, `+`, filter button, sheet `✕ Close`, segmented score buttons, prayer offset `-1m / +1m`) enforces a **`>= 44 x 44 CSS px`** hit target (`touch-action: manipulation`, `450ms` in-flight submit lock on mutating submits).
- **Sheets & drawers:** Desktop `Task Detail` opens in a `400px` side drawer beside the list so list context stays visible; phone `Task Detail`, `Earlier Plans Review`, `Filters`, `Assign / WhatsApp Preview`, `Evening Close`, `Notifications`, and `Shortcuts Setup` open in a bottom sheet (`max-height: calc(100vh - var(--ios-pwa-top-clear) - 12px)` on iOS standalone, `overflow-x: hidden`, visible top-right `✕ Close`, `Escape` and hardware `Back` support, focus trap while open, and exact focus + scroll restoration on close).
- **Motion & state transitions:** `160ms cubic-bezier(0.22, 1, 0.36, 1)` height/opacity slide showing where a completed, moved, or triaged row went; disabled under `@media (prefers-reduced-motion: reduce)`. Retain scroll position, active filter chips, and unsent drafts across background sync ticks (`isFormControlFocused()` guard).
- **Honest sync pill (`#btn-sync-now`):** Hidden when synced. Displays `Saving...` only while a local write/relay `fetch` is in flight, `Saved locally · Offline` when `!navigator.onLine` with `rev` pending, and `Sync failed · Retry` only on an actual HTTP/timeout failure.

### 4.4 Complete Capability & Route Preservation Matrix (Parent P Check)

Every existing `v45.0.6` action, shortcut, and route remains reachable:

| Existing Feature / Route / Action | Redesigned Location & Trigger |
| --- | --- |
| Cold Authenticator gate (`#planner-auth-gate`, `#auth_code=`, `#migrate=`) | Unchanged pre-shell gate (`3x4` `dir="ltr"` keypad + `Approve on phone` + `#migrate=` import) |
| Staff magic link (`?task=<id>&token=<tok>`) | Unchanged isolated `#staff-portal-root` (`Seen`, `Working`, `Blocked`, `Done` + checklist + note) |
| URL ingest & deep links (`?ingest=`, `?tab=`, `?taskId=`, `?prayer=1`, `?tab=score&close=1`, `/reset.html`) | All query routes preserved verbatim; `/reset.html` remains uncached emergency SW reset |
| Global `n`, `Enter`, `Escape` shortcuts | `n` focuses capture / opens New Plan; `Enter` submits plain capture; `Escape` cancels mic or closes sheet |
| Date selection + `All Plans` (`data-plan-date`) | `Today, Sat 19 Dec [ v ]` popover + 7-day strip in `Week` + explicit `All dates (22)` overview mode |
| Carried-over triage (`Review`, `Pull Top 3`, `Park Stale >7d`, `Undo`) | Primary card on Day (`Review N plans` sheet with previews for `Pull Top 3` / `Park Stale` + `Undo`) |
| `Smart Balance` (`#btn-auto-plan-today`) | Overload relief banner CTA + Day header `⋯` / right-rail capacity action, upgraded with pre-apply preview |
| Pin Top Outcomes (`★`, max 3 in Morning Brief & Evening Close) | Inline `★` in row/detail + jump link in Day capacity line + `Evening Close` Step 2 |
| Prayer windows (`Morning`, `Afternoon`, `Evening`) & inline slot add | Primary Day groupings (`Fajr-Dohor`, `Dohor-Maghrib`, `After Maghrib`) + collapsed `+ Add` on empty slots |
| `Week`, `Domains`, `Done` lenses | 4-tab bar under Capture (`Day | Week | Domains | Done`) |
| Voice Mic, Audio upload, Screenshot Scan, `Break Down`, Siri `.shortcut` tokens | Capture bar `[Mic]`, `[Scan]`, `[+]` (`Break Down`, `Full Details`, `Siri & Shortcuts` external-origin links) |
| Hold actions (`Ready Now`, `+24h`, `+3d`, `Verify`) | `Ready to verify` `[ Review ]` sheet + Waiting Hold detail sheet / `[...]` menu |
| `Hand to THEO` (`data-act="hand-to-theo"`) | Capture preview chip + row `[...]` / Task Detail action on `tech` / THEO-candidate plans |
| Delegation 4-stage stepper, WhatsApp send/nudge, Copy Link, Person Digest, Roster | `Delegation` tab (`Follow-ups due` + `Pipeline` + `By Person & Digest` + `Register` + `Completed` + `Roster`) |
| 100% Score (5 Do's, 5 Don'ts, 7-day strip, Evening Close, Reset to 50%) | `Score` tab (`Evening Close` primary CTA; `Reset to 50%` moved into `⋯` menu with confirmation) |
| Shia Ja'fari Prayers (3 methods, offsets `-20..+20m`, pre-remind `0..20m`, 10 presets, GPS, custom lat/lng, 7-day table, chime, test push) | `Prayers` tab (Hero + Daily Schedule + 7-Day Table; methods/GPS/lat-lng/chime/diagnostics in `Settings & Diagnostics`) |

---

## 5. Five-Section Workflow Map (With Explicit Mutation & External Labels)

### Action Classification Legend

- **`[UI-ONLY]`**: Pure client view/session state (lens/tab switch, filter, typing, deterministic NLP parse, `Leave for later`, opening/cancelling a preview or sheet). **Zero record writes, zero outbound requests.**
- **`[MUTATION]`**: Writes to `theo_command_state_v1` (`rev` / `updatedAt` bumped, write-ahead `localStorage`) and queues authenticated `/store` sync (arming/cancelling Durable Object push timers when alarm/hold/prayer/brief fields change).
- **`[EXTERNAL]`**: Invokes an external boundary outside ledger storage:
  - `[EXTERNAL: AI-PREVIEW]`: Stateless Cloudflare Workers AI call (`smart_plan`, `transcribe_voice`, `scan_image`); returns draft preview only, **never mutates records**.
  - `[EXTERNAL: WHATSAPP]`: Opens `wa.me` / `whatsapp://` with prefilled recipient, message, and `?task=&token=` URL after explicit user preview; **never auto-claims delivery**.
  - `[EXTERNAL: STAFF-PORTAL]`: Unpaired staff member opens `?task=&token=` and posts `delegate_update` (`Seen` / `Working` / `Blocked` / `Done` + note), triggering owner Web Push; **never marks task `completed: true` without owner verification**.
  - `[EXTERNAL: THEO]`: Dispatches engineering brief to THEO Remote PWA / `:4318` workbench (`handTaskToTheo`).
  - `[EXTERNAL: DEVICE/OS]`: Browser Push permission/subscription, Test Push, OS Geolocation (`GPS`), token mint/revoke (`pln_ing_*`), or external-origin Safari `.shortcut` installer.

### End-to-End Lifecycle Diagram

```mermaid
flowchart TD
  Cap["Capture Input (Text / Paste / ?ingest=)<br/>[UI-ONLY] Deterministic NLP Parse"]
  AiPrev["Voice / Scan / Break Down<br/>[EXTERNAL: AI-PREVIEW] Whisper / Vision / Llama"]
  Draft["Editable Preview Strip / Sheet<br/>Date, Prayer Window, BU, @Person, Alarm<br/>[UI-ONLY] Cancel = 0 writes"]
  SavePlan["Commit Plan / Assign<br/>[MUTATION] Save reminder + sync /store"]
  Triage["Earlier Plans / Week / Smart Balance<br/>[UI-ONLY] Preview -> [MUTATION] Apply + Undo"]
  DayExec["Day & Tasks Execution<br/>Ordinary Row vs. Waiting Hold vs. Ready Check"]
  Complete["Complete Ordinary Task<br/>[MUTATION] completed=true (2.2s Undo)"]
  DelPreview["WhatsApp Handoff Preview<br/>[UI-ONLY] Check recipient, text & link"]
  WaOpen["Open WhatsApp Share<br/>[EXTERNAL: WHATSAPP] Stage -> Sent [MUTATION]"]
  StaffAct["Staff Portal (?task & token)<br/>[EXTERNAL: STAFF-PORTAL] Seen / Working / Done"]
  VerifySheet["Owner Verification Review<br/>[UI-ONLY] Inspect evidence / staff note"]
  Verified["Verify & Sign Off<br/>[MUTATION] completed=true, status=verified"]
  EveClose["Evening Close & Score<br/>[UI-ONLY] Preview Tomorrow -> [MUTATION] Log Score + Pin <=3 + Receipt"]

  Cap --> Draft
  Cap --> AiPrev --> Draft
  Draft -->|Submit| SavePlan
  SavePlan --> Triage --> DayExec
  SavePlan --> DayExec
  DayExec -->|Ordinary Check| Complete
  SavePlan -->|Has @Assignee| DelPreview
  DelPreview -->|Confirm Share| WaOpen --> StaffAct --> VerifySheet
  DayExec -->|Hold Matured| VerifySheet
  VerifySheet -->|Approve| Verified
  Complete --> EveClose
  Verified --> EveClose
```

---

### Section-by-Section Architecture & Labeled Transitions

#### Section 1: Planning (`Day · Week · Domains · Done`)

- **Layout across sub-lenses:**
  - **Day:** Today-first header + capacity meter (`4h`) + Earlier Plans decision card + `Ready to verify` + single-appearance prayer slots (`Morning`, `Afternoon`, `Evening`, empty slots collapsed) + quiet desktop right rail (`Capacity`, `Earlier`, `Coming up`, `Next Prayer`).
  - **Week:** Seven dated day headers (`Sat 19` .. `Fri 25`) each showing `planned min / 4h` fit bar so *"Can I fit this on Tuesday?"* is answered at a glance, paired with the selected date's agenda below. `Active Holds`, `Unscheduled`, and `Ideas` sit in three quiet collapsible drawers below the week strip rather than competing with dated columns. Desktop drag-and-drop and universal `Move` sheet preview destination load and warn before exceeding `4h`.
  - **Domains:** Frequency-ranked BHFIRMS units (`Manufacturing`, `Hospitality`, `Trading`, `Real Estate & Insurance`, `Holding`, `Platform & Tech`, `People`, `Family & Personal`). Expanding a unit reveals its active rows and an inline `+ Add plan` preselected to that unit.
  - **Done:** Single searchable history grouped by completion date (`Today`, `Yesterday`, `Earlier`), showing original BU/assignee and a `Reopen` action that restores into a visible destination (`Today` or original date, announced via toast with jump link). Shared with `Tasks -> Completed`.
- **Transitions & labels:**
  - Switch `Day / Week / Domains / Done`, pick a date, open `All dates (22)`, or tap `Leave for later` on Earlier Plans -> **`[UI-ONLY]`**.
  - Record voice (`transcribe_voice`), scan image (`scan_image`), or click `Break Down` (`smart_plan`) -> **`[EXTERNAL: AI-PREVIEW]`** (populates editable preview; cancelling or editing makes **zero** ledger writes).
  - Press `Enter` / `Save` on composer or full `New Plan` sheet -> **`[MUTATION]`** (creates `reminder`, `hasAlarm: false` unless explicit time/hold chosen; arms DO timer only if `hasAlarm || isHold`).
  - Open `Review 20 plans`, `Pull Top 3`, `Park Stale (>7d)`, or `Smart Balance` preview -> **`[UI-ONLY]`**; click `Apply` -> **`[MUTATION]`** (updates `planDate`/`horizon`/`daySlot`, preserves locked holds/timers, stores snapshot for 1-tap `Undo` **`[MUTATION]`**).
  - Drag or `Move` a row (`<= 3` actions from row) -> **`[MUTATION]`** (updates `planDate`/`daySlot` + feeds `learnedRouting`).
  - Click `Hand to THEO` on a `tech` plan -> **`[EXTERNAL: THEO]`**.

#### Section 2: Tasks (`What Can I Finish?` & Task Detail)

- **Layout:**
  - Leads with **`Ready to verify`** (`matureAt <= now` or `delegationStatus === 'done'`), followed by **`Active tasks`**, **`Waiting timers & holds`**, and **`Recurring / Ideas`**.
  - Top bar pairs a **Search** field (`16px` font) with a labeled **`Filters`** button (opening a clean filter sheet for `Category`, `Business Unit`, `Priority`, `Recurrence`, `Date` so zero pills clip off the `390px` phone edge). Applied filters render as dismissible chips below search alongside `Clear all`.
  - Every **Waiting hold** row states *why* it is waiting and *when* it unlocks in plain words (`"Whish verification hold · Unlocks Sun 20 Dec at 09:15 (14h left)"` or `"Payment cooling-off ($6,000) · Unlocks Wed 23 Dec"`).
  - **Task Detail** opens in a `400px` right split-pane on desktop (`>= 1120px`) or a phone bottom sheet, with explicit labeled sections for Title, Notes, Checklist progress (`done/total` + inline step add/toggle), Priority, Date & Prayer Window, Duration, Recurrence, explicit Reminder Time (`+ Reminder` / `✕ No time`), and Assignee, restoring list scroll and focus on close.
- **Transitions & labels:**
  - Search, open/apply `Filters` sheet, `Clear all`, or open/close `Task Detail` -> **`[UI-ONLY]`**.
  - Tap `( )` complete on an ordinary task -> **`[MUTATION]`** (`completed: true`, or rolls `dueAt` forward `+24h/+7d` on recurring tasks; cancels cloud timer; offers `Undo` **`[MUTATION]`**).
  - Tap `[ Review ]` on a `Ready` item -> **`[UI-ONLY]`** (opens verification detail); click `[ Verify & Complete ]` -> **`[MUTATION]`** (`completed: true`, `delegationStatus: 'verified'`); click `[ +24h ]` / `[ +3d ]` / `[ Ready Now ]` -> **`[MUTATION]`** (reschedules/releases `matureAt` and updates DO timer).
  - Edit fields or checklist steps in `Task Detail` -> **`[MUTATION]`**.

#### Section 3: Delegation (`Follow-Ups Due · Pipeline · People · Assign`)

- **Layout:**
  - Opens directly on **actionable assignments** above the fold, replacing the tall desktop form with a compact header bar (`Delegation` title, `BU` filter selector, view switcher `Pipeline | People & Digest | Register | Completed`, `Roster (N)` button, and one filled **`+ Assign`** primary button).
  - **Top exception band (`Follow-ups due & To verify`):** Surfaces `Staff Done · Verify`, `Blocked`, and overdue/unseen nudges first, with **Owner**, **Promised SLA/Date**, **Last update / staff note**, and **one clear next action** (`[ Review & Verify ]` or `[ Nudge ]`) per row. `Unassigned` people-category follow-ups sit in a clearly labeled `Unassigned` strip with `[ Pick Owner ]`.
  - **4-Stage Pipeline:** `1. Assigned (Internal)` -> `2. Sent (Awaiting Seen)` -> `3. Seen & Working` -> `4. Staff Done · Verify`. Visually separates **Staff reported Done** (amber/emerald outline badge `Staff marked Done · Needs your verification`) from **Owner Verified** (completed & moved to `Completed` history).
  - **`+ Assign` Sheet / Inline Drawer:** Short 2-field entry (`Person` picker + `Deliverable`) with a visible deadline summary (`Today 18:00 · P2 · WTC`), expanding `Checklist steps`, `Priority`, and `SLA` on demand.
  - **WhatsApp Handoff Preview:** Strict two-step separation between internal tracking and external messaging. Clicking `Share on WhatsApp` (or `Send Digest`) opens a preview showing **Recipient & Phone** (with inline `+ Add phone number` or `Copy link instead` if phone is missing), **Message preview**, and **`?task=&token=` tracking URL**, with `Cancel` and `Open WhatsApp`.
- **Transitions & labels:**
  - Filter by BU/stage, switch `Pipeline / People / Register / Completed`, or open `+ Assign` / `WhatsApp Preview` -> **`[UI-ONLY]`**.
  - Click **`Assign & Track`** -> **`[MUTATION]`** (creates delegated task at stage `assigned`, mints `taskToken`, zero external send).
  - Cancel or abandon `WhatsApp Preview` -> **`[UI-ONLY]`** (**zero second assignment created, stage stays `assigned`, never claims `Sent`**).
  - Confirm **`Open WhatsApp`** (single task, nudge, or consolidated `Person Digest`) -> **`[EXTERNAL: WHATSAPP]`** + explicit **`[MUTATION]`** updating stage `assigned -> sent` (`ownerStatusAt` stamped, reversible if share was abandoned).
  - Copy private magic link (`Copy Link`) -> **`[MUTATION]`** (ensures `taskToken` exists) + clipboard write (`[UI-ONLY]`).
  - Manage `Team Roster` (`+ Add Person`, `Edit`, `Remove`) -> **`[MUTATION]`**.
  - Staff opens `?task=&token=` and taps `Seen` / `Working` / `Blocked` / `Done` or adds `staffNote` -> **`[EXTERNAL: STAFF-PORTAL]`** (writes `delegated_tasks` on Edge Store + sends Web Push to owner; owner ledger merges `delegationStatus` & `staffNote` on sync while keeping `completed: false`).
  - Owner reviews `Staff Done` card and clicks **`Verify & Complete`** -> **`[MUTATION]`** (`completed: true`, `delegationStatus: 'verified'`).

#### Section 4: Score & Evening Close (`100-Point Discipline Ledger`)

- **Layout:**
  - **Score Hero:** Leads with Today's percentage (`75%`), net change from the `50%` baseline (`+25%` · `Do's +35% · Don'ts -10%`), a **7-day trend strip**, and one primary **`Evening Close`** button.
  - **Recorded vs. Unrecorded days:** Days in `dailyScores` with `updatedAt > 0` (or `closedAt > 0`) render their recorded percentage (`75%`) and solid bar; unrecorded past days render **`No entry`** with a hollow bar (where data permits: `updatedAt === 0 && closedAt === 0` and all habits at default), never disguising an unlogged day as an active `50%` score.
  - **Expandable arithmetic key:** Quiet disclosure (`"How the score works"`) explaining `50% starting baseline + up to 50% from 5 Daily Do's (+5% half / +10% full) - up to 50% from 5 Daily Don'ts (-5% half / -10% slip)`.
  - **Habit rows:** Clean vector outline icons + text labels + keyboard-selectable (`role="radiogroup"`) 3-segment buttons (`0% | +5% | +10%` and `Kept | -5% | -10%`) using high-contrast fill + check indicator on the active choice. Exact weights and storage keys (`social`/`socializing`, `videogames`/`games`, `adult18`/`nsfw`) stay untouched.
  - **Safe `Reset` placement:** `Reset day to 50%` moves out of the primary header into a `⋯` overflow menu with an explicit confirmation prompt (`Cancel` / `Reset score`).
  - **`Evening Close` Sheet (`60s` workflow):**
    1. *Today wrap-up:* Completed count + quick 10-habit score check.
    2. *Remaining open plans & Tomorrow preview:* Lists open Today items with three explicit per-item choices (`Tomorrow` with `★ Pin Outcome` up to `3/3`, `Week`, or `Leave undecided` so items stay as-is without forced bulk dumps or double-moves) while updating a live **`Tomorrow load preview: 1h 40m of 4h`** bar.
    3. *Close & Receipt:* Commits close (`closedAt` stamped) and renders a concise **Receipt of changes** (`Score logged: 75% · 2 moved to Tomorrow · 1 left on Sat 19 Dec`) with `Undo` and `Done`.
- **Transitions & labels:**
  - Select a date on the 7-day strip, expand `"How the score works"`, open `Evening Close`, preview Tomorrow's load, or cancel `Reset` -> **`[UI-ONLY]`**.
  - Toggle any Do/Don't segment -> **`[MUTATION]`** (updates `dailyScores[scoreDate]` + syncs `/store`).
  - Confirm `Reset day to 50%` in confirmation dialog -> **`[MUTATION]`**.
  - Adjust Evening Close trigger (`Maghrib + 30m` vs. `Fixed 17:00..23:00`) -> **`[MUTATION]`** (updates `notifPrefs` + re-arms DO `theo_brief_e_*` timer).
  - Click **`Complete Evening Close`** -> **`[MUTATION]`** (applies selected Tomorrow/Week moves once with idempotency guard against double-move, pins `<= 3` Tomorrow Top Outcomes, re-arms `08:00` `theo_brief_m_*` Morning Brief signature, stamps `closedAt`, shows receipt).

#### Section 5: Prayers (`Shia Ja'fari Schedule & Alert Settings`)

- **Layout:**
  - **Next Prayer Hero:** Leads calmly with **Next Prayer** (`Dohor · الظهر` at `11:41`, `<span dir="ltr" class="tabular">`), countdown (`in 2h 41m`), active city & local date (`Beirut · Sat 19 Dec 2026`).
  - **Daily Schedule:** Clean 3-row primary schedule (`Fajr · الفجر`, `Dohor · الظهر`, `Maghrib · المغرب`) with quiet inline reference anchors (`Sunrise 06:37`, `Sunset 16:37`, `Midnight 23:07`). Each prayer row aligns English + Arabic names, `tabular-nums` 24h time, alert status pill (`On` / `Muted`), and a tap-to-expand drawer for its canonical window (`Window until 16:37`) and `-20m..+20m` minute offset stepper.
  - **7-Day Timetable:** Compact horizontal-safe table below the daily schedule (`Day`, `Fajr`, `Sunrise`, `Dohor`, `Sunset`, `Maghrib` with `tabular-nums`, active day highlighted by a `2px` left brass rule).
  - **Settings & Diagnostics Drawer (below schedule, out of the hero):** Houses **Device Delivery Status** vs. **Alert Preferences** side by side:
    - *Preference state:* `Prayer alerts: On`, `Pre-reminder: Exact / 5m / 10m / 15m / 20m`, `Sound chime: On`.
    - *Device capability state:* Explicitly distinguishes `This device: Push active (2 devices armed)` from `This device: Not subscribed` or `Browser permission blocked (how to re-enable)`, plus `Enable on this device` and `Send test push`.
    - *Calculation & Location:* Shia angle method (`Ja'fari 16°/4°`, `Lebanon Shia 18°/4°`, `Tehran 17.7°/4.5°`), city presets, `Auto-detect GPS`, custom `Lat / Lng / Timezone`, and solar diagnostics (`Day #353/365`, `Declination δ`, `Equation of Time`). Zero changes to astronomical formulas, notification ownership, or storage schema.
- **Transitions & labels:**
  - Expand a prayer row's window detail or open `Settings & Diagnostics` -> **`[UI-ONLY]`**.
  - Toggle Master Alerts, per-prayer `On/Muted`, Sound Chime, Pre-reminder (`0..20m`), `-1m/+1m` offset, Shia angle method, City Preset, or Custom Lat/Lng form -> **`[MUTATION]`** (updates `prayerConfig` + syncs `/store`, where `TheoStoreRoom._ensureStorePrayersArmed` re-arms 7-day `prayer_d*` Web Push timers).
  - Tap **`Auto-detect GPS`** -> **`[EXTERNAL: DEVICE/OS]`** (`navigator.geolocation.getCurrentPosition`) -> on user grant, **`[MUTATION]`** updates `prayerConfig` coordinates/timezone.
  - Tap **`Enable on this device`** -> **`[EXTERNAL: DEVICE/OS]`** (`Notification.requestPermission` + Web Push VAPID `pushManager.subscribe`) -> **`[MUTATION]`** registers `app: 'planner'` subscription in `push_registry`.
  - Tap **`Send test push`** -> **`[EXTERNAL: DEVICE/OS]`** (dispatches encrypted Web Push test frame to subscribed Planner devices).

---

## 6. Wave 1 Prototype & Verification Targets (Handoff Contract for A, C, B, and P)

1. **Above-the-fold phone invariant (`390 x 844`):** Masthead (`48px`) + Date/Load (`64px`) + Capture (`52px`) + Lens Tabs (`40px`) + `12px` gap = **`216 CSS px` start** for the first Ready card or Empty-Day Earlier-Plans card (`< 320 CSS px` mandatory ceiling), with its primary CTA button bottom `<= 312 CSS px` and `documentElement.scrollWidth <= 390` across all 8 views (`Planning: Day/Week/Domains/Done`, `Delegation`, `Tasks`, `Score`, `Prayers`) and both themes.
2. **Desktop single-screen comprehension (`1440 x 786`):** Within `y = 0..520 CSS px` of the `1180px` workspace, display **Today's Date**, **Daily Load (`0m of 4h`)**, **Capture**, **Next Decision (`Review 20 plans` or `Ready to verify`)**, and **Upcoming (`Tue 22 Dec · 2 plans`)** simultaneously. In Wave 1, A prototypes both this **2-column (`764px + 360px`)** layout and a **single-column (`760px`)** variant on identical fixtures for Neon's blind comparison.
3. **22-plan reconciliation invariant:** `Today (0) + Earlier (20) + Tue 22 Dec (2) = 22` before and after `Leave for later` (remains `0 / 20 / 2`), after pulling 3 items to Today (`3 / 17 / 2`), after `Undo` (`0 / 20 / 2`), and across reload.
4. **Accessibility & non-color clarity:** `>= 44 x 44 px` touch targets on primary/row controls, `>= 4.5:1` normal-text contrast in light and dark palettes, visible `:focus-visible` `2px` brass/ink ring, non-color labels/icons on every status state, and full keyboard `Tab` / `Enter` / `Escape` traversal with focus restoration.
