# Planner Day prototype (Wave 1, session A)

One self-contained file: `index.html`. Plain script, inline SVG, no network, no storage (CSP `connect-src 'none'`). Not production code.
Open it from any static server (or `file://`). Checks: `node design/planner/day/verify_prototype.cjs`.

## Query

| Param | Values | Default |
|---|---|---|
| `variant` | `1` side column on desktop, `2` single column | `1` |
| `fixture` | `backlog`, `ready`, `empty`, `overload` | `backlog` |
| `theme` | `light`, `dark` | system preference |
| `now` | `HH:MM` | `10:10` |

Nothing on screen names the variant or fixture. Phones (< 720 px) are single column in both variants. Ordering differs: v1 puts the earlier strip after a busy agenda, v2 keeps it under Ready.

## Fixtures (today is fixed: Sat 19 Dec 2026, Beirut)

| Fixture | Today | Earlier | Coming up | Total | Planned / free |
|---|---|---|---|---|---|
| backlog | 0 | 20 | 2 (Tue 22 Dec) | 22 | 0 / 4h |
| ready | 3 (incl. 1 ready-to-verify hold dated 18 Dec) | 2 | 2 | 7 | 1h 05 / 2h 55 |
| empty | 0 | 0 | 0 | 0 | 0 / 4h |
| overload | 8 (1 pinned, 1 fixed at 19:30) | 4 | 2 | 14 | 5h 10 / over by 1h 10 |

All fixtures also have 3 done plans from 17 and 18 Dec, which are not counted in the totals. Budget 4h and Evening close at Maghrib + 30 match production defaults. Fajr, Dohor and Maghrib for 19 Dec to 1 Jan come from the production `computeShiaPrayerTimesForDate` (Ja'fari 16/4, Beirut): 19 Dec is 05:19, 11:36, 16:49. The check script recomputes them from `js/app.js`.
Ids: backlog `p1` to `p20` follow the fixture's own list order (`p1` Approve cement order, 30 min). The review sheet sorts by priority, then oldest first, so `Review winter staffing plan` is listed first.

## Selectors and hooks

- Counts: `window.__planner.counts()` and `#app[data-count-today|earlier|upcoming|parked|total|done|planned|free|over]`.
- Header: `#dateTitle`, `[data-act=date-picker]`, `#load`, `[data-act=plan-tools]` (menu holds Smart balance, Review, Pull top 3, Park older than 7 days, All dates), `[data-act=undo]`, `[data-act=go-today]`.
- Tabs `[data-mode=day|week|domains|done]`. Sections `[data-dest=planning|tasks|delegation|score|prayers]` (masthead on desktop, `#dock` on phone).
- Capture: `#composer`, `#composerInput`, parse chips `#chips [data-ov=date|slot|min]`, `[data-act=voice|scan]` open editable previews (`#capText`, `[data-act=cap-add]`).
- Earlier: `#earlierCard`, `[data-act=review-earlier]`, `[data-act=leave-earlier]`. Review sheet `#sheet[data-sheet=review]`, rows `[data-review-id=<id>] input`, `[data-act=rv-top3]`, `#rvDest`, `#rvSlot`, `#rvSummary`, `#rvApply`.
- Rows: `#row-<id>`, `[data-fk=toggle-<id>]` (checkbox), `[data-fk=open-<id>]` (detail), `[data-fk=move-<id>]`, `[data-fk=more-<id>]`. Ready rows: `#readySec`, `.verify-btn`, `[data-act=verify-ok]`.
- Sheets: `#sheet.on[data-sheet=review|detail|move|verify|balance|park|date|capture|close|menu|alerts]`, close `[data-act=close-sheet]` or Escape (focus returns to the opener). Detail: `#dTitle`, `#stepForm`, `#stepInput`, `[data-act=d-complete|d-delete]`. Move: `.opt[data-date=YYYY-MM-DD]`, `#mvApply`.
- Toast: `#toast.on`, `#toast [data-act=undo]`.

## Evidence (verify_prototype.cjs)

1,007 assertions passed with 0 external requests and 0 console errors. Matrix: 4 fixtures, 2 variants, 2 themes, and 3 viewports (1440x786, 390x844, 320x640). It checks counts reconcile, title, load text, prayer anchors, no horizontal scroll, no clipped labels, touch targets of at least 44 px on phone, and no on-screen variant hints. On phone the first action starts at 295 to 301 px, inside the 320 px limit, and clears the dock. On desktop the date, load, next action and earlier plans are all visible together. Flows: review 20, select one, bring forward, undo, Leave for later; plain and parsed capture; task detail with a step and Escape focus restore; Move in 3 actions; complete and undo; date picker to Tuesday; Week, Domains and Done; Smart balance preview, apply and undo; verify (Not yet keeps the item, Mark verified completes it).

Not covered: real devices, screen readers, RTL layout, the existing production app. The Tasks, Delegation, Score and Prayers sections are shells. Voice and scan return canned text and use no microphone or camera.
