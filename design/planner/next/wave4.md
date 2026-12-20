# Planner Wave 4 Interaction Spec (Focus, Overrun, Week Move & Keyboard Parity)

## 1. Focus Execution (`Start`, Checkpoints, `Pause`, Switch & `Done`)
- **Single active session:** At most one active task timer exists across `Day`, `Week`, and `Tasks` (persisted via absolute timestamps so tab switches and full reloads restore exact elapsed state with zero duplicate timers).
- **In-place Focus card (`<= 720px` main column, `3px` brass edge):** Shows task title (`unicode-bidi: plaintext`), interactive checklist steps (`>= 44x44px` hitboxes), `elapsed / estimate` (`tabular-nums`, `dir="ltr"`), unobtrusive next boundary (next prayer or next fixed event), secondary `Pause` and `Extend` buttons, and **one filled green `Done` primary CTA** (`#0B7A56` light / `#34D399` dark).
- **Checkpoints & no phantom completion:** Checklist toggles save immediately and survive leaving the view, `Pause`, and reload. Elapsed time passing the estimate **never** auto-completes a task; only explicit `Done` completes it (immediately revealing the next open Today task with `Start` plus mobile-safe `Undo`).
- **Jumping to another task:** Triggering `Start` on task B while task A is active opens an inline guard (`Pause current & start` [filled primary] vs `Cancel`), keeping task A untouched on `Cancel` or `Escape`.

## 2. Overrun & In-Place Conflict Resolution (e.g., `20 min` Extended to `45 min`)
- **Focused conflict summary:** Extending an active task (`+15m`, `+25m`, or custom minutes) evaluates only resulting conflicts and shows e.g. `15 min over · 1 task affected` (`0 affected` updates the estimate quietly with no prompt).
- **Fixed work stays locked:** Fixed-time events, holds, alarms, and future anchors never move (`Fixed · unchanged`).
- **Before / After preview:** Names the fewest flexible tasks E proposes to shift (preserving existing order on ties) and shows destination capacity before and after (`e.g., Tomorrow: 20m to 40m of 4h · 3h 20m free`).
- **Three resolution actions (preserving `window.scrollY` and focus):**
  1. `Move` (**filled primary** when a conflict exists): applies the minimal flexible move set and shows `Undo` + `Jump to destination`.
  2. `Shorten estimate`: trims active/remaining flexible minutes so the schedule fits in place.
  3. `Keep as planned`: records an explicit acknowledgement key (`taskId + estMin + scheduleRev`) so Planner **never re-prompts** for the same overrun decision.

## 3. Week View (`"Where Can This Go?"`) & 3-Action Gesture-Free Move
- **Feasible-slot highlighting:** Selecting a task in `Week` (or activating `Move` on any open flexible row) highlights every feasible day and prayer slot across the 7-day grid with **remaining minutes** (`tabular-nums`, e.g., `Tue Morning · 1h 45m free`), visually flagging over-budget or fixed-collision slots while keeping fixed events non-draggable/non-movable.
- **At most 3 actions:** Every direct move completes in `<= 3` steps (`1. Move` on row, `2. Select highlighted day/slot` [or 2-step direct pick], `3. Confirm` if over-capacity override is needed), immediately updating `Day`, `Week`, and `Tasks` identically with `Undo` and `Jump to destination`.
- **No gesture dependency:** Desktop drag-and-drop onto highlighted slots is strictly optional sugar over the always-visible `Move` control (`>= 44x44px` touch target, bottom sheet/strip on phone clearing dock + `68px` Undo safe zone).

## 4. Keyboard Parity, Accessibility & Cross-View Continuity
- **100% keyboard parity with pointer/touch:**
  - *Focus & overrun:* `Enter`/`Space` activates `Start`, checklist checkboxes, `Pause`, `Extend`, `Move`/`Shorten`/`Keep`, and `Done` with a visible `2px` brass `:focus-visible` ring.
  - *Move picker:* From any focused task row, pressing `Enter`/`Space` on `Move` (or `m` when no form field is focused) opens the feasible-slot picker; `Arrow` keys traverse days/slots (`aria-selected="true"` + spoken remaining capacity), `Enter` commits the identical mutation as drag/touch, and `Escape` cancels cleanly, restoring exact row focus and selection.
  - *Motion & live announcements:* `160..180ms` settle transition when visible; `prefers-reduced-motion: reduce` skips animation and announces destination + remaining capacity via `aria-live="polite"`.
- **Shared detail & stable IDs across views:** One detail drawer/sheet (`400px` desktop right column / phone bottom sheet, `Escape` & `Back` restore trigger focus) serves `Day`, `Week`, `Domains` (next unblocked action + waiting count per area), `Tasks` (searchable inventory + saved filters), and `Done` (searchable history with `Reopen` to origin/Today + `Undo`).
