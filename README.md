# Planner Executive PWA

Standalone 5-pillar planning, delegation, prayer schedule, and daily scorecard PWA (`THEO` companion).

- **Live URL:** https://planner.husseinbdeir.workers.dev/
- **Stack:** Vanilla JS PWA, Cloudflare Edge Relay Store sync, Web Push timers, Cloudflare Worker
- **Verify:** `node scripts/verify_planner_architect.cjs` and `node scripts/verify_pairing.cjs`
- **Deploy:** `node scripts/deploy_cf.mjs`

## Sync identity

A plan's ID identifies it during sync. Two plans can share a title even when they fall on the same day. Explicit deletions still take precedence for their IDs. This change prevents new title-based deletions and does not restore previously deleted records.
