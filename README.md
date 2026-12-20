# Planner Executive PWA

Standalone 5-pillar planning, delegation, prayer schedule, and daily scorecard PWA (`THEO` companion).

- **Live URL:** https://planner.husseinbdeir.workers.dev/
- **Stack:** Vanilla JS PWA, Cloudflare Edge Relay Store sync, Web Push timers, Cloudflare Worker
- **Verify:** `node scripts/verify_planner_architect.cjs` and `node scripts/verify_pairing.cjs`
- **Deploy:** `node scripts/deploy_cf.mjs`

## Sync identity

A plan's ID identifies it during sync. Two plans can share a title even when they fall on the same day. Explicit deletions still take precedence for their IDs. This change prevents new title-based deletions and does not restore previously deleted records.

## Today and capture

The Planning badge counts overdue alarms across dates. Open the badge to review those exact reminders. Dismiss or move an alarm independently of its plan date. Ready holds and staff reports still require explicit verification. The four-hour figure is a planning budget. Resume opens an unfinished checklist.

Enter saves plain text. Check editable date, duration and owner details for interpreted requests. Resolve ambiguous people before assigning work.

Run `node scripts/verify_planner_layout.cjs --strict` and `node scripts/verify_planner_daily.cjs --strict` with unique external `--out` folders. For just the Today tests use `--only flow:today-` on the layout suite. Also run `node scripts/verify_planner_migration.cjs` and the pairing and Architect checks above. The archived baseline script records the earlier interface on d768254. Use its matching version from f0336b1 to reproduce the historical results.

## Fit earlier work into Today

Pick 15, 30 or a custom number of minutes. Review the proposed changes, swap a row or leave the day clear. Only Apply moves work. Undo in Today is device-local for the current day and skips records edited since the move. A four-hour budget caps proposals. Set working hours and optional prayer buffers for this device, otherwise the available window is an estimate through local midnight. No calendar connection is assumed. Deferring urgency for planning leaves alarms unchanged.

Run `node scripts/verify_planner_proposal.cjs` for scheduling and revision checks and `node scripts/verify_planner_fit.cjs` for the phone Apply, Swap and Undo paths.
