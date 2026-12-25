# Planner Executive PWA

Standalone 5-pillar planning, delegation, prayer schedule, and daily scorecard PWA (`THEO` companion).

- **Live URL:** https://planner.husseinbdeir.workers.dev/
- **Stack:** Vanilla JS PWA, Cloudflare Edge Relay Store sync, Web Push timers, Cloudflare Worker
- **Verify:** `node scripts/verify_planner_architect.cjs` and `node scripts/verify_pairing.cjs`
- **Deploy:** `node scripts/deploy_cf.mjs`

## Look

Planner belongs to the iSabi family. `css/ledger.css` owns colour, type and the frame of every screen, in light and dark. Its first comment holds the rules. `css/command.css` sits in the lower layer `planner-base` and keeps layout and state mechanics, so change a colour, size or radius in `css/ledger.css` only.

- On Prayers, the highlighted row is next today. Open the row for its time window and adjustment. The bell changes the reminder preference. Saved means the device still needs setup, On means the device is ready, and Muted means the reminder is off.
- One gold action per screen. Green means kept or verified, brick means lost or late. A choice nobody made stays unfilled.
- The header and sign-in pair the split P from the app icon with Planner in Plus Jakarta Sans Bold. The double gold rule marks a closed day and the horizon in Prayers.
- From 1120 px wide the navigation is a rail on the left and all five screens start on the same left edge.
- Fonts ship in `assets/fonts` (Archivo and Plus Jakarta Sans, both SIL OFL), so the installed app keeps its lettering offline.
- New iPhone and iPad installs use the system status bar. Older Home Screen icons can keep an overlay. Match the clock area to the page and keep the espresso fallback for older iOS versions with white icons. A zero top inset means the system has already made room for the clock or the phone is sideways. Keep the dock above the home gesture and reserve extra scroll space only while a notice is visible.
- Run `node scripts/verify_planner_installed.cjs --only insets,clock,legacyClock` for both themes, the old overlay and current layouts. The simulator checks the app's colours and spacing. Only iOS can show the final status icons and fade.
- `icon.svg` is the transparent mark for browser tabs. The PNG icons are the solid tile for phones and launchers.

## Sync identity

A plan's ID identifies it during sync. Two plans can share a title even when they fall on the same day. Explicit deletions still take precedence for their IDs. This change prevents new title-based deletions and does not restore previously deleted records.

## Today and capture

The Planning badge counts overdue alarms across dates. Open the badge to review those exact reminders. Dismiss or move an alarm independently of its plan date. Ready holds and staff reports still require explicit verification. The four-hour figure is a planning budget. Resume opens an unfinished checklist.

Enter saves plain text. Check editable date, duration and owner details for interpreted requests. Planner schedules new plans automatically and understands phrases like "after Dohor". To change the prayer window, edit the saved plan. Resolve ambiguous people before assigning work.

Run `node scripts/verify_planner_layout.cjs --strict` and `node scripts/verify_planner_daily.cjs --strict` with unique external `--out` folders. For just the Today tests use `--only flow:today-` on the layout suite. Also run `node scripts/verify_planner_migration.cjs` and the pairing and Architect checks above. The archived baseline script records the earlier interface on d768254. Use its matching version from f0336b1 to reproduce the historical results.

## Fit earlier work into Today

Pick 15, 30 or a custom number of minutes. Review the proposed changes, swap a row or leave the day clear. Only Apply moves work. Undo in Today is device-local for the current day and skips records edited since the move. A four-hour budget caps proposals. Set working hours and optional prayer buffers for this device, otherwise the available window is an estimate through local midnight. No calendar connection is assumed. Deferring urgency for planning leaves alarms unchanged.

Run `node scripts/verify_planner_proposal.cjs` for scheduling and revision checks and `node scripts/verify_planner_fit.cjs` for the phone Apply, Swap and Undo paths.

## Focus, Week and inventory

Start from the next action or plan detail. Pause before switching tasks. The active focus checkpoint and saved Tasks views live on this device. Time spent never marks a task done. Extend an estimate to review any moves needed. If planning would take too long, use the manual move list. An edit after the preview requires another review.

Use Move with keyboard or touch, or drag in Week on desktop. Check suggested slots and the resulting load. Active groups all open plans across dates and shows the next action and waiting count per group. Plans without a matching group appear under Uncategorized.

Run `node scripts/verify_planner_focus.cjs` and `node scripts/verify_planner_focus_ui.cjs` alongside the fit and release checks.

## Delegation, reminders and daily review

Open Delegation and choose Follow-ups to review a staff report. Check a transfer from Today or Tasks. Check the recipient and edit a follow-up before sharing. Only "I sent it" records contact. A staff report still needs a decision. Reopen changed evidence before verifying.

Prayer reminder preferences are separate from delivery on this device. Check setup in Prayers. The next prayer stays off the Score screen. Score history shows seven consecutive dates. Each day shows the weekday, date and percentage. A dash means no entry. Swipe or scroll the strip, tap a date, or use the arrow keys to choose a day. Today returns to the current date. The average covers that date and the six preceding calendar days. Only saved or closed days count, including 0% and saved 50% scores. Browsing leaves untouched days empty. Habit changes save immediately on the selected date. Score and Daily review list habits to avoid in this order, starting with 18+ things, then Social media, Music, Series and Video games. Open How to score for point values.

Review today opens Daily review. Continue review shows the date and saved choices for an interrupted review, including yesterday’s. Before Fajr, the Score menu also offers the previous day. A reminder opens yesterday’s review before Fajr and today’s from Fajr onward. Yesterday’s choices and today’s can be saved separately. Review again reopens a closed day. Only Close the day applies the selected plan moves and priorities.

The strict layout and daily checks cover the people, evidence, prayer and overnight paths with synthetic data.

## Installed app and recovery

Use Today or Capture from the installed shortcuts where available. Sharing text or a URL into Planner opens an editable local draft. Check the draft and save once. Older ?ingest= links also require review. The app caches only its release files for offline launch. Private drafts, focus progress and pending work use device storage. Keep that storage intact while changes are pending.

Routines start off. Test the example, set quiet hours and enable a routine to prepare a draft after Fajr, review promises at close or revisit a repeatedly deferred series. Routines run in Planner on open, resume or close. They never approve work or send messages.

Check sync status before changing devices. Retry a failed sync and review competing edits. Local operation IDs protect against stale acknowledgements. The relay still uses its existing merge protocol. Work changed remotely between the read and write may require reconciliation.

Run `node scripts/verify_planner_installed.cjs` for the isolated offline, upgrade, recovery and performance checks.

Recovery is scoped to a sign-in on this device. Signing out separates that work and retires local alerts. Enable alerts again after signing back in. A rotated trust key cannot prove the same identity with this relay. Earlier pending changes remain stored separately and are not silently imported. A paired device syncs with the relay. The workstation bridge is only used without a relay sign-in.

## Language assistance and personalization

Use Assistant on Today or Plan tools to describe a constrained window in English or Arabic, such as keeping a call fixed before Maghrib while starting a larger report. The local proposal engine checks feasibility, asks when two plans match, and prepares an editable first step without splitting commitments silently.

In Delegation, open Roster and register to draft a follow-up from selected assignments only or inspect unresolved promises with direct links to each source and visibly flagged missing updates. Inspect and forget learned routing tokens, pause learning from edits, or hide a suggestion for today or permanently. External AI breakdown starts off, previews the redacted fields before opt-in, validates proposals against known active IDs, and falls back to local controls offline or on error.

Run `node scripts/verify_planner_ai.cjs` for the 60 paired evaluation cases and `node scripts/verify_planner_ai_ui.cjs` for the isolated browser flows.
