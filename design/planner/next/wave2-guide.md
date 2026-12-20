# Planner Wave 2 Annotated Design Guide (Today & Immediate Capture)

## 1. Responsive Architecture (Chosen Hybrid: B Desktop Context + A Phone Urgency)
- **Desktop (`>= 1024px`, max `1112px` workspace, `24px` pad):** Two-zone grid `minmax(0, 720px) minmax(0, 320px)` with `32px` gap **only when context is useful** (`Earlier > 0`, `Upcoming > 0`, count-member list, or selected task detail). Collapse to a single `720px` column when right context is empty; never render a permanent stack of summary tiles.
- **Tablet & 200% Zoom (`720px..1023px`):** Single column (`minmax(0, 1fr)`, max `720px`), `0px` horizontal scroll, side panels open as dismissible sheets.
- **Phone (`<= 719px`, verified at `360px` and `390px`, `12px..14px` gutter):** Compact A-style vertical priority stack:
  1. Masthead (`44px`) + Date & Prayer/Time context (`<= 54px`, e.g. `Today · Sun 20 Dec` + `Next: Fajr 05:20`).
  2. Single Urgency / Next-Action block starting **`<= 240 CSS px`** (strictly inside the `320 CSS px` Wave 2 gate).
  3. Scheduled Today agenda rows (with inline row pin, replacing the floating star link) and compact `Earlier` / `Upcoming` count rows.
  4. Visible thumb-zone Capture bar docked above the `64px` bottom nav (`padding-bottom` clears dock, safe area, and `visualViewport` keyboard).

## 2. Themes, Tokens & Shell Guards (WCAG AA `>= 4.5:1`)
| Role | Light Token | Dark Token | Rule |
| --- | --- | --- | --- |
| Masthead / Status Bar | `#0B1730` (`#F8F6F0` text) | `#060E1E` (`#F3F6FB` text) | Opaque hex on `.hud-ribbon`, `.pwa-status-bar-surface`, `theme-color`; `backdrop-filter: none` |
| Canvas / Paper / Tray | `#F6F3EC` / `#FCFBF8` / `#EFECE4` | `#091222` / `#0F1C33` / `#0B1527` | Hairline `1px` rules (`rgba(15,27,45,.11)` light, `rgba(197,209,227,.14)` dark); `12px` card radius |
| Primary Ink / Muted | `#0F1B2D` / `#53637A` (`5.4:1`) | `#F3F6FB` / `#93A7C5` (`5.4:1`) | Sentence case; reserve `700` weight for Date title and the single next decision |
| Accents & Semantic | Brass `#C48F2B` (`#7D530B` text), Green `#0B7A56`, Urgent `#B42318`, Hold `#8F4E05` | Brass `#E5B85C` (`#081120` on-fill), Green `#34D399`, Urgent `#F87171`, Hold `#FBBF24` | Brass marks current time/prayer & row pin; Green marks confirmed outcomes; pair every color with words |

- **PWA CSS guards:** `* { box-sizing: border-box; touch-action: manipulation }`, `html, body { overscroll-behavior: none }`, `[hidden] { display: none !important }`, gated `100dvh` vs `html.ios-standalone { height: 100vh !important }`.

## 3. Typography, Density, Icons & Motion
- **Type:** `'Instrument Sans', 'IBM Plex Sans Arabic', 'Noto Sans Arabic', system-ui, sans-serif`. Date `26px` phone / `30px` desktop; task titles and **all `<input>`/`<select>`/`<textarea>` `16px`** (zero iOS zoom); supporting meta/chips `13px..13.5px`; eyebrows `12px` (`600`).
- **Alignment & Bilingual:** `font-variant-numeric: tabular-nums` + `dir="ltr"` on aligned right-edge times/estimates (`15 min`, `05:20`); `unicode-bidi: plaintext` on titles/notes.
- **Density (8px rhythm):** Phone card pad `11px 12px` (`8px` vertical stack gap), desktop `14px 16px` (`14px` stack gap); `1px` row dividers; **one filled primary button per decision** (secondary actions outlined/ghost).
- **Icons & Motion:** `18x18` (`20x20` dock) `1.75px`-stroke outline SVGs, zero emoji, zero `[title]`. Animate moved rows to destination in `160..180ms cubic-bezier(.22,1,.36,1)`; under `prefers-reduced-motion: reduce`, skip animation and emit immediate `aria-live="polite"` text feedback.

## 4. Direct Capture, Muted Empty Add & Parse Chips
- **One-step visible text entry:** Keep `<input>` (`16px`, `min-height: 44px`) directly visible on Today (top of desktop `720px` column; thumb-zone above phone dock). Plain text + `Enter` saves in 1 step (`hasAlarm: false`).
- **Mute empty Add:** While input is empty/whitespace, render `Add` muted (`aria-disabled="true"`, low-emphasis border/ink, never a filled primary button); activate primary fill only once non-empty text exists.
- **Expand on intent & draft safety:** Keep camera/scan, mic, shortcuts, and full details tucked into compact `44x44px` intent triggers that expand on focus/tap. If mic/camera permission is denied, keep typed/transcribed draft intact in place with an inline status note.
- **Editable pre-commit chips:** Render individually editable `>= 44px` chips (`Date`, `Time/Prayer`, `Estimate`, `Owner`) before consequential actions. Flag ambiguous people inline (`"Call Sam tomorrow after Dohor"`: `Sam is uncertain: Keep unassigned | @Sami | @Samer`) and never assign silently.

## 5. Wave 2 States, Single-Source Urgency, Non-Destructive Review & Safe Undo
- **Time chooser hidden in Wave 2:** Omit the `15 / 30 min / Choose` allowance bar until Wave 3 lands constraint scheduling.
- **Next-action order (single lead card, zero duplicate urgency):**
  1. *Immediate deadline / overdue timed alarm / matured hold verification:* Show overdue timed items separately from flexible Earlier plans. Each record ID renders **once** (never echoed in both an urgent banner and an overdue/earlier card, and holds stay out of the alarm badge).
  2. *Resumed work:* Active/paused task with saved checklist state.
  3. *Scheduled Today work:* Prayer-window agenda rows with inline pin toggle, aligned time/estimate, and tie reason while preserving explicit user order/selection.
  4. *Optional planning / Empty first-run:* Non-overlapping `Earlier` decision prompt (or 1-tap editable draft example when `total === 0`).
- **Named count sets & non-destructive review:** Every count (`Overdue`, `Today`, `Earlier`, `Upcoming`) names its exact set on hover/focus and opens those exact IDs on tap. **No destructive `Clear all`:** resolve overdue reminders individually (`Done`, `Move date`, or `Drop alarm, keep plan`).
- **Mobile-safe Undo & Accessibility:** Float Undo bar `12px` above `.cmd-bottom-dock` (and `visualViewport` keyboard), `min-height: 48px`, `>= 44x44px` `Undo` button, plus `68px` extra bottom list scroll pad so Undo never blocks row controls. All touch targets `>= 44x44px`; visible `2px` `:focus-visible` ring; `Escape` and `Back` close drawers/sheets and restore focus to the trigger.
