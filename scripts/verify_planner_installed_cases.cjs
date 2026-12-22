'use strict';

// Wave 6/7 acceptance examples fixed against the last accepted install (previous, below).
// No values here are derived from the candidate, its queue or its rule engine.
// The upgrade starts from the build that is live before this one: 46.0.0.
const previous = '1daa511e80d23106f03e64f7fa032783a71ebcd5';
const now = Date.parse('2026-12-19T10:00:00+02:00');
const today = '2026-12-19';
const task = (id, title, extra = {}) => ({
  id, title, category: 'work', buId: 'manufacturing', planDate: today, daySlot: 'morning',
  priority: 'p3', estMin: 15, createdAt: now - 7200000, updatedAt: now - 3600000, ...extra
});
const ledger = {
  reminders: [
    task('private-a', 'Cobalt lathe'),
    task('target', 'Check second lathe'),
    task('resolved', 'Collect slip', { completed: true, completedAt: now - 1800000 }),
    task('earlier', 'Measure fixtures', { planDate: '2026-12-17' }),
    task('promise', 'Packing list', { category: 'people', isDelegated: true, assigneeName: 'Jad', delegationStatus: 'assigned', planDate: '2026-12-18' })
  ],
  deletedIds: [], teamRoster: [], dailyScores: {}, updatedAt: now - 3600000
};
const share = {
  share_title: 'Indigo intake',
  ingest: 'check blanca cabana maintenance tomorrow morning',
  share_url: 'https://example.invalid/card?ref=Q%2B6&note=blue#brief'
};
const manifest = {
  shortcuts: { Today: './?tab=planning', Capture: './?tab=planning&capture=1' },
  share_target: { action: './share-target', method: 'POST', params: { title: 'share_title', text: 'ingest', url: 'share_url' } }
};
const perf = { repeats: 30, rank: 29, todayMs: 1000, inputMs: 100 };
const rules = {
  morning: { before: '04:59', fajr: '05:00', after: '07:15', minutes: 45, quiet: ['22:00', '07:00'] },
  close: { unresolved: ['promise'], excluded: ['resolved'] },
  series: { id: 'series-a', deferrals: [0, 1, 2], prompts: [0, 0, 1] }
};
const cases = {
  manifest: 'Today and Capture shortcuts, POST share fields, standalone launch',
  worker: 'Duplicate local and remote alerts across a worker restart, exact safe click route, private POST redirect',
  recovery: 'Durable operation IDs, lost and delayed acknowledgements, owner scope, same-plan conflict and remote deletion',
  upgrade: 'Activate the new shell over the previous live build, preserve NAV and unsynced work, retire stale code, open offline',
  cache: 'Only static shell files and designated NAV entries survive. No private query, API, shared text or staff token',
  fonts: 'A font that cannot be fetched never stops a release from installing or opening offline',
  post: 'A controlled POST redirects locally to the encoded private fragment. Edit and explicitly save once',
  legacy: 'Legacy query becomes a scrubbed editable draft. No upload or write before confirmation',
  offline: 'Save here once, kill the renderer, cold open offline with freshness and draft, reconnect and converge',
  lost: 'Relay stores the first patch but loses its reply. Explain failure, retry the same operation, one task',
  delayed: 'A delayed first acknowledgement cannot clear a later capture. Remain pending until both are durable',
  conflict: 'A second device edits the same plan while offline. Surface both versions, lock direct mutations, keep open details edits and require explicit resolution',
  auth: 'Revoke A with pending work. B sees and uploads none of A. Reauthenticate A and recover the pending work',
  signout: 'Retire push delivery on sign-out, reject signed-out shared text visibly, clear filters and routines across owners',
  'quota-stash': 'A failed vault write on revocation preserves the pending edit and blocks B until storage recovers',
  'quota-revoke-marker': 'If the sign-out marker fails, signing back in as A must recover the vault before another revocation',
  'quota-restore': 'A failed journal restore rolls back partial live writes without losing the pending edit',
  'quota-marker': 'A failed owner marker after restore must not strand the only copy under a different owner',
  'quota-journal': 'A failed journal write cannot turn an unacknowledged ledger edit into Synced on restart',
  'quota-memory': 'If the ledger, mirror and journal are full, an edit in memory must be shown as unsaved',
  permission: 'Withdraw permission on resume. No automatic prompt or delivery, keep explicit alarms and preferences',
  delivery: 'One explicit alarm, one mocked alert across repeated resumes and a restart',
  muted: 'No delivery without alert opt-in, even with permission granted',
  notification: 'Repeated delivery yields one alert. Open the exact item, give a useful fallback for resolved or missing items',
  fallback: 'Resolved and missing notification routes explain why and provide a usable task list',
  insets: 'Standalone controls clear the simulated top and bottom safe areas',
  legacyClock: 'Older iOS installs keep a dark background behind white status icons',
  clock: 'The clock area matches the installed header and stays clear across pages, sheets, sign-in and staff in both themes',
  standalone: 'Standalone Capture shortcut, keyboard and back navigation preserve the draft',
  browser: 'Browser fallback supports keyboard capture and persists one record',
  routines: 'Off by default, preview and test before enabling, show trigger, scope, example, quiet hours and last run, pause and delete',
  'park-flow': 'Two UI deferrals of a recurring task trigger park routine, and Review parks the series and resets deferrals',
  multitab: 'Concurrent same-origin tabs preserve needs-review conflicts and durable operation IDs across storage updates',
  'cold-notif': 'Cold-start notification tap for a relay-only plan waits for initial sync without false missing notice or double navigation',
  'migrate-isolation': 'Hash migration onto an unpaired device isolates unpaired live data in its vault and preserves any existing owner vault',
  rules: 'First open after Fajr prepares only a draft. Respect quiet hours, dismissal, unresolved promises, two deferrals and opt-in',
  performance: '30 warm local Today renders and visible input paints. Nearest-rank p95 must be strictly below both limits'
};
module.exports = { previous, now, today, task, ledger, share, manifest, perf, rules, cases };
