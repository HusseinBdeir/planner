'use strict';
// Planner layout and interaction verifier (redesign Waves 1 and 2, worker C).
//   Layout: all eight views (Day, Week, Active, Done, Tasks, Delegation, Score, Prayers) in both
//           themes at desktop and phone size, with screenshots, bounds checks and an inventory of
//           actions, shortcuts, routes and counts.
//   Flows:  the Wave 2 requirements (open on Today, 22-plan reconciliation, earlier-plan review,
//           previews that can be cancelled, hold protection, move and undo, capture, permissions,
//           offline drafts, keyboard) driven through the selector contract in SEL below.
// Same isolation as verify_planner_architect.cjs: fresh headless profile, fixed clock, synthetic
// fixtures, mocked relay, every other outside request blocked, window.open / share / push / location
// stubbed and recorded. Nothing is written to the repo or to production.
//
// Run:  node scripts/verify_planner_layout.cjs [options]
//   Today and capture regressions: --strict --only flow:today-,flow:day-
//   People and evidence: --strict --only flow:assignment-journey,flow:delegation-,flow:hold-elapsed,flow:day-order,flow:tasks-waiting,flow:repeated-taps
//   Wave 5 corrections: --strict --only flow:w5- (also run daily --strict --only report-,close-midnight)
//   Dock and notice stacking: --strict --only stress100-phone-light,flow:notice-stacking,flow:alerts-blocked
//   --app <dir>     app to test (default: this checkout), e.g. --app ../planner-46d-A
//   --out <dir>     output folder, outside the repo (default: %TEMP%/planner46d-wave2)
//   --strict        candidate gate: missed layout targets, failed flows and pending flows fail the run
//   --strict-views <list>  with --strict, only layout targets in these views fail the run, e.g.
//                   day,week,domains,done for Wave 2 (other views are still reported)
//   --only <text>   run only ids containing one of these comma-separated texts (layout ids look like
//                   populated-phone-light, flow ids like flow:row-move@phone, plus "routes")
//   --views <list>  render only these views in the layout matrix, e.g. tasks,delegation
//   --sel <file>    JSON object of selector overrides, merged over SEL
//   --list          print the selector contract and the flow list, then exit
//   --smoke         one isolated fixture (22 plans, phone, light, Day) to confirm the harness works
//   --fonts         let the two Google Fonts hosts through (default: blocked, system fallback fonts)
//   --overwrite     allow replacing an inventory written by another suite version or for another app
// Flow results: PASS, FAIL (behaviour is wrong) or PENDING (a selector the flow needs is missing).
const assert = require('assert');
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const SUITE = 'wave2';
const REPO_ROOT = path.resolve(__dirname, '..');
const ARGV = process.argv.slice(2);
const flag = (name) => ARGV.includes(name);
const arg = (name) => (ARGV.includes(name) ? ARGV[ARGV.indexOf(name) + 1] : '');
const SMOKE = flag('--smoke');
const STRICT = flag('--strict');
const FONTS = flag('--fonts');
const STRICT_VIEWS = arg('--strict-views').split(',').map((s) => s.trim()).filter(Boolean);
const VIEW_FILTER = arg('--views').split(',').map((s) => s.trim()).filter(Boolean);
const APP_ROOT = path.resolve(arg('--app') || REPO_ROOT);
const ONLY = arg('--only').split(',').map((s) => s.trim()).filter(Boolean);
const wanted = (id) => !ONLY.length || ONLY.some((o) => id.includes(o));
const OUT_BASE = path.resolve(arg('--out') || process.env.PLANNER_LAYOUT_OUT || path.join(os.tmpdir(), 'planner46d-wave2'));
const OUT = SMOKE ? path.join(OUT_BASE, 'smoke') : OUT_BASE;
const inside = (root, p) => !path.relative(root, p).startsWith('..') && path.parse(p).root === path.parse(root).root;
assert.ok(fs.existsSync(path.join(APP_ROOT, 'index.html')), `--app has no index.html: ${APP_ROOT}`);
assert.ok(!inside(REPO_ROOT, OUT) && !inside(APP_ROOT, OUT), `output must stay outside the repo and the app under test (got ${OUT})`);

const RELAY_HOST = 'theo-edge-relay.husseinbdeir.workers.dev';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const STORE_KEY = crypto.createHash('sha256').update('layout-baseline-test-key', 'utf8').digest('hex');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml', '.woff2': 'font/woff2' };

// Test clock: every page starts at Saturday 19 Dec 2026, 10:00 in Beirut (the day in the plan's
// screenshot) and runs in real time from there, so a whole run stays within a few minutes of 10:00.
const TIMEZONE = 'Asia/Beirut';
const NOW = Date.parse('2026-12-19T10:00:00+02:00');
const day = (offset) => new Date(Date.UTC(2026, 11, 19 + offset)).toISOString().slice(0, 10);
const TODAY = day(0);
const TOMORROW = day(1);
const TUESDAY = day(3);
const HOUR = 3600e3;
const BUDGET_MIN = 240;

const VIEWPORTS = { desktop: { width: 1440, height: 786, mobile: false }, phone: { width: 390, height: 844, mobile: true } };
// 200% desktop zoom halves the CSS viewport and doubles the pixel scale.
// Keep these additional widths out of the legacy screenshot matrix.
const FLOW_VIEWPORTS = {
  ...VIEWPORTS,
  narrow: { width: 360, height: 800, mobile: true },
  laptop: { width: 1180, height: 820, mobile: false },
  zoom: { width: 720, height: 393, deviceScaleFactor: 2, mobile: false }
};
const THEMES = ['light', 'dark'];
const VIEWS = [
  { name: 'day', tab: 'planning', mode: 'day' },
  { name: 'week', tab: 'planning', mode: 'week' },
  { name: 'domains', tab: 'planning', mode: 'domains' },
  { name: 'done', tab: 'planning', mode: 'completed' },
  { name: 'tasks', tab: 'tasks' },
  { name: 'delegation', tab: 'delegated' },
  { name: 'score', tab: 'score' },
  { name: 'prayers', tab: 'prayers' }
];
const FIRST_ACTION_MAX_TOP = 320; // plan: phone first ready action or earlier-plans review starts within 320 CSS px
const MIN_TOUCH = 44;
const SINGLE_COLUMN_MAX = 820; // one readable agenda column when Day has no useful context

// ---------------------------------------------------------------- selector contract
// One entry per thing the checks touch. Each value is a selector list: the Wave 2 markup (read from
// A's work in progress in ../planner-46d-A on 19 Dec) first, then what build 45.0.6 has, so the same
// checks run before and after. {id}, {date}, {mode}, {tab}, {bu} are filled in per use. Controls that
// belong to one plan carry data-id="<plan id>". P: if A renames a hook, change it here or pass --sel.
const SEL = {
  // shell and capture (ids that exist in 45.0.6 and are kept by the redesign)
  view: '.cmd-view:not([hidden])',
  tab: '[data-tab="{tab}"]',
  lens: '[data-planning-mode="{mode}"]',
  lensOn: '[data-planning-mode="{mode}"].active, [data-planning-mode="{mode}"][aria-selected="true"]',
  captureInput: '#capture-input',
  capturePreview: '#live-advisor-drawer',
  previewRow: '.adv-multi-row',
  previewStep: '.adv-step-pill',
  previewCancel: '[data-clear-scan-draft], [data-clear-capture-draft]',
  previewRetry: '[data-retry-decompose]',
  chipDate: '[data-cycle-draft-when]', // editable parse chips in the capture preview
  chipSlot: '[data-cycle-draft-slot]',
  chipPerson: '[data-pick-draft-person]',
  mic: '#btn-voice-capture',
  micOn: '#btn-voice-capture.is-recording',
  micCancel: '#btn-voice-cancel',
  scan: '#btn-image-capture',
  scanFile: '#capture-image-file',
  scanBanner: '#scan-review-banner',
  breakDown: '#btn-ai-decompose',
  sheet: '#sheet-backdrop, #pl-popover', // the open sheet, dialog or floating menu
  sheetClose: '[data-act="sheet-cancel"], #sheet-close-btn',
  menu: '[role="menu"]',
  feedback: '[role="status"], [role="alert"], #toast-stack > *',
  undo: '[data-act="undo-bulk-triage"], [data-act="undo"]',
  bell: '#btn-push-toggle',
  alertsEnable: '#btn-notif-enable-device, [data-adv-enable-push]',
  setupBanner: '#planner-push-banner',
  syncPill: '#btn-sync-now',
  newPlanTitle: '#np-title',
  dock: '#cmd-bottom-dock',
  // Day header and dates
  dayMain: '#pl-body, #view-planning',
  dayTitle: '#plan-date-title, .day-summary-heading',
  dayLoad: '#plan-load, .day-architect-summary',
  selectedDate: '#view-planning[data-selected-date], [data-plan-date][aria-selected="true"]',
  datePicker: '[data-act="open-date-picker"]',
  dateOption: '[data-plan-date="{date}"]',
  allDates: '[data-plan-date="all"]',
  allDateRow: '[data-all-group]', // one group per date in the All dates overview
  goToday: '[data-act="go-today"], .active-date-btn[data-plan-date="all"]',
  upcoming: '#pl-coming [data-plan-date="{date}"], .horizon-day-cell[data-plan-date="{date}"]',
  nextPrayer: '.pl-prayer-link, .pl-prayer-line, #btn-prayer-hud', // on a laptop Planning shows the next prayer in the rail
  planTools: '[data-act="open-plan-tools"]',
  // Day body
  readyCard: '#pl-ready, .day-outcomes-card:has([data-goto-tasks-filter="ready"])',
  verify: '.pl-verify-btn[data-act="open-verify"][data-id="{id}"]',
  verifyConfirm: '[data-act="verify-complete"]',
  earlierCard: '#pl-earlier, .carried-triage-card',
  reviewEarlier: '#pl-earlier [data-act="open-earlier-review"], [data-act="open-earlier-review"], [data-act="toggle-carried-list"]',
  leaveEarlier: '[data-act="defer-earlier"]',
  reviewRow: '[data-pick-id], .carried-item-row[data-row-id]',
  reviewSummary: '#pl-review-summary',
  pullTop3: '[data-act="review-select-top3"], [data-act="preview-pull-top3"], [data-act="triage-pull-top3"]',
  reviewApply: '[data-act="apply-earlier-review"]',
  parkStale: '[data-act="preview-park-stale"], [data-act="triage-park-stale"]',
  parkApply: '[data-act="apply-bulk-preview"]',
  smartBalance: '[data-act="preview-smart-balance"], #btn-auto-plan-today',
  balanceApply: '[data-act="apply-bulk-preview"]',
  period: '[data-period], .day-window-card',
  anyRow: '.cmd-view:not([hidden]) [data-row-id]',
  row: '.cmd-view:not([hidden]) [data-row-id="{id}"]',
  rowTitle: '[data-row-id="{id}"] .pl-row-title, [data-row-id="{id}"] .arch-task-title',
  rowControls: '[data-row-id="{id}"] button, [data-row-id="{id}"] a[href]',
  rowToggle: '[data-act="toggle-done"][data-id="{id}"]',
  rowOpen: '[data-act="open-workbench"][data-id="{id}"]',
  rowMove: '[data-act="open-move"][data-id="{id}"]',
  rowMenu: '[data-act="open-row-menu"][data-id="{id}"]',
  menuMove: '[role="menu"] [data-act="open-move"]',
  moveOption: '[data-move-date="{date}"]',
  moveApply: '[data-act="apply-move"]',
  moveWarning: '#sheet-backdrop .pl-warn',
  legacyTomorrow: '[data-act="set-horizon"][data-horizon="tomorrow"][data-id="{id}"]',
  detailTitle: '#wb-title',
  detailSave: '[data-wb-submit="save"]',
  detailCancel: '[data-wb-cancel]',
  // other lenses
  reopen: '[data-act="toggle-done"][data-id="{id}"]',
  doneSearch: '#pl-done-search',
  doneGroup: '[data-done-date]',
  weekDay: '.pl-week-day[data-plan-date], .horizon-day-cell[data-plan-date]:not([data-plan-date="all"])',
  drawer: '[data-drawer]',
  domainCard: '[data-domain], .bu-plan-card',
  domainOpen: '[data-domain="{bu}"] > summary',
  domainAdd: '[data-inline-bu-form="{bu}"] input',
  // Wave 3, Tasks and Delegation (read from A's work in progress on 20 Dec, then 45.1.0). A key that
  // is missing here is found by its visible label instead (see t.tap / t.fill).
  openRow: '.cmd-view:not([hidden]) [data-row-id="{id}"]:not(.is-done)',
  taskSearch: '#tk-search',
  taskFilters: '[data-act="tk-open-filters"]',
  filterClear: '[data-act="tk-clear-filters"]',
  taskDone: '[data-act="tk-open-done"], [data-task-filter="done"]',
  detailPanel: '#sheet-dialog',
  delRow: '.cmd-view:not([hidden]) [data-row-id="{id}"], [data-del-card-id="{id}"]',
  delRowControls: '.cmd-view:not([hidden]) [data-row-id="{id}"] button, [data-del-card-id="{id}"] button',
  delMenu: '[data-act="open-dl-menu"][data-id="{id}"]',
  delBu: '[data-del-bu="{bu}"]', // 45.1.0 pills; A uses the #dl-bu-filter select, chosen by option label
  delPeople: '[data-del-view-mode="people"]',
  delPipeline: '[data-del-view-mode="pipeline"]',
  delTools: '#btn-manage-roster',
  delRegister: '[data-act="dl-open-register"]',
  delBack: '[data-act="dl-back-followups"]',
  delHistory: '[data-del-view-mode="completed"]',
  digest: '[data-act="person-digest"][data-person-key="id:{member}"]',
  digestText: '#dl-digest-edit',
  digestEdit: '[data-act="digest-edit"]',
  roster: '[data-act="dl-team-roster"]',
  assignOpen: '[data-act="dl-assign"]',
  assignPerson: '#del-studio-person',
  assignTitle: '#del-studio-title',
  assignSummary: '#dl-assign-summary',
  assignSubmit: '[data-studio-submit="assign"]',
  shareOpen: '[data-act="dl-share"][data-id="{id}"], [data-act="dl-nudge"][data-id="{id}"], [data-act="whatsapp"][data-id="{id}"]',
  shareConfirm: '[data-act="share-confirm"], [data-act="digest-confirm"]',
  shareSent: '[data-act="share-sent"]', // "I sent it": the only thing that marks a share as sent
  digestSent: '[data-act="digest-sent"]',
  delVerify: '.dl-next[data-act="open-verify"][data-id="{id}"]'
};
// Also read when present: data-count-today, data-count-earlier, data-count-total and data-count-done
// (A sets them on #view-planning), with the visible counts of 45.0.6 as the fallback.
if (arg('--sel')) Object.assign(SEL, JSON.parse(fs.readFileSync(path.resolve(arg('--sel')), 'utf8')));
const q = (key, vars = {}) => (SEL[key] || key).replace(/\{(\w+)\}/g, (_, k) => vars[k]);
// Where to look when a control is not on screen yet: open one of these first.
const REACH = { pullTop3: ['reviewEarlier', 'planTools'], parkStale: ['planTools', 'reviewEarlier'], smartBalance: ['planTools'], dateOption: ['datePicker'], allDates: ['datePicker'], goToday: ['datePicker'] };

// ---------------------------------------------------------------- synthetic fixtures (stored shape, already normalised)
const plan = (id, title, planDate, extra = {}) => ({
  id, title, category: 'work', buId: 'holding', planDate, horizon: '', daySlot: 'morning', estMin: 20, priority: 'p2', kind: 'task',
  completed: false, hasAlarm: false, dueAt: 0, matureAt: 0, isFocusOutcome: false, notes: '', recur: 'none',
  createdAt: NOW - 50 * 24 * HOUR, updatedAt: NOW - 24 * HOUR, ...extra
});
const hold = (hours, extra = {}) => ({ kind: 'wait', hasAlarm: true, dueAt: NOW + hours * HOUR, matureAt: NOW + hours * HOUR, ...extra });
const ROSTER = [
  { id: 'tm_1', name: 'Karim', role: 'Plant Manager', bu: 'manufacturing', phone: '' },
  { id: 'tm_2', name: 'Jad', role: 'Sales Lead', bu: 'trading', phone: '' }
];
const BUS = ['manufacturing', 'hospitality', 'trading', 'realestate_ins', 'holding', 'tech'];
const LONG_NAME = 'Abdel-Rahman Al-Khatib-Mansour';
const LONG_TITLE = 'Coordinate the quarterly reconciliation of intercompany balances between Holding and the three operating companies before the auditors arrive';
const EARLIER_TITLES = [
  'Review WTC filter press quote', 'Confirm Blanca cold room service', 'Check Korri customs file', 'Renew 4235 lease annex',
  'Sign Holding audit letter', 'Update ISABI release notes', 'Order WTC mixer belts', 'Approve La Una menu costing',
  'Follow up Shacman parts order', 'Inspect 4235 roof repair', 'File Holding VAT return', 'Review THEO backlog',
  'Call WTC quarry supplier', 'Plan Palms winter rota', 'Reconcile Korri receivables', 'Book tenant walkthrough',
  'Prepare board summary', 'Rotate ISABI demo data', 'Schedule plant maintenance', 'مراجعة عقد المورد Supplier contract review'
];

// Independent oracle for where a plan belongs (mirrors the rules in design/planner/direction).
const isHold = (r) => Number(r.matureAt) > 0 || r.kind === 'wait' || r.kind === 'payment' || ['verify', 'shipping', 'payments'].includes(r.category);
function bucket(r) {
  if (r.deleted) return 'deleted';
  if (r.completed) return 'done';
  const t = Number(r.matureAt || r.dueAt || 0);
  if (r.delegationStatus === 'done' || (isHold(r) && t > 0 && NOW >= t)) return 'today'; // ready to verify
  if (r.kind === 'parked' || r.category === 'ideas' || r.category === 'want_to_do') return 'parked';
  if (isHold(r) && t > NOW) return 'waiting';
  if (!r.planDate) return 'undated';
  return r.planDate < TODAY ? 'earlier' : r.planDate === TODAY ? 'today' : 'upcoming';
}
function tally(reminders) {
  const out = { today: 0, earlier: 0, upcoming: 0, waiting: 0, parked: 0, undated: 0, done: 0, deleted: 0 };
  for (const r of reminders) out[bucket(r)] += 1;
  out.total = reminders.length - out.done - out.deleted;
  out.tuesday = reminders.filter((r) => bucket(r) === 'upcoming' && r.planDate === TUESDAY).length;
  out.todayMin = reminders.filter((r) => bucket(r) === 'today').reduce((s, r) => s + Number(r.estMin || 20), 0);
  return out;
}
const PRI = { p1: 0, p2: 1, p3: 2 };
const byUrgencyThenAge = (a, b) => PRI[a.priority] - PRI[b.priority] || a.planDate.localeCompare(b.planDate);

function buildFixtures() {
  // A. The screenshot case: exactly 22 plans, none today, 20 on earlier dates, 2 on Tuesday.
  const backlog = EARLIER_TITLES.map((title, i) =>
    plan(`b_old_${i + 1}`, title, day(-1 - Math.floor(i * 2.4)), {
      buId: BUS[i % BUS.length],
      daySlot: ['morning', 'afternoon', 'evening'][i % 3],
      estMin: 15 + (i % 4) * 10,
      priority: ['p1', 'p2', 'p3'][i % 3],
      ...(i % 7 === 3 ? { category: 'people', isDelegated: true, assigneeName: ROSTER[i % 2].name, delegationStatus: i % 2 ? 'sent' : 'assigned' } : {})
    })
  );
  backlog.push(
    plan('b_tue_1', 'Site visit with contractor', TUESDAY, { buId: 'realestate_ins', estMin: 45 }),
    plan('b_tue_2', 'Review Shacman price list', TUESDAY, { buId: 'trading', daySlot: 'afternoon', estMin: 30 })
  );
  // A2. The same 22 plus three holds that must never be counted as earlier, parked or rescheduled:
  // a matured hold dated two days ago (ready), a waiting hold, and a waiting hold with an old date.
  const holds = [
    plan('h_ready', 'Verify Whish transfer', day(-2), { category: 'verify', estMin: 15, amount: 250, ...hold(-1) }),
    plan('h_wait', 'Track filter press shipment', day(2), { category: 'shipping', buId: 'manufacturing', ...hold(50) }),
    plan('h_wait_old', 'Hold supplier wire', day(-10), { category: 'payments', amount: 6000, ...hold(30, { kind: 'payment' }) })
  ];
  // B. A populated day (after the plan's second sketch): scheduled work, ready checks, earlier
  // plans, future dates, holds, every delegation stage, an idea, completed history and scores.
  const done = (id, title, agoHours, extra = {}) => plan(id, title, day(-Math.ceil(agoHours / 24)), { completed: true, completedAt: NOW - agoHours * HOUR, ...extra });
  const delegated = (name, status) => ({ category: 'people', isDelegated: true, assigneeName: name, delegationStatus: status });
  const populated = [
    plan('p_today_1', 'Review WTC production sheet', TODAY, { buId: 'manufacturing', estMin: 30, priority: 'p1', isFocusOutcome: true, horizon: 'today' }),
    plan('p_today_2', 'Call auditor for VAT file', TODAY, { category: 'people', daySlot: 'afternoon', horizon: 'today' }),
    plan('p_ready_hold', 'Verify Whish transfer', day(-2), { category: 'verify', estMin: 15, amount: 250, ...hold(-1) }),
    plan('p_del_done', 'Confirm cement delivery', day(-1), {
      buId: 'manufacturing', ...delegated('Karim', 'done'), staffNote: 'Received five pallets',
      staffUpdatedAt: new Date(NOW - 4 * 24 * HOUR).toISOString(), ownerStatusAt: NOW - HOUR
    }),
    plan('p_old_1', 'Renew 4235 lease annex', day(-9), { buId: 'realestate_ins' }),
    plan('p_old_2', 'مراجعة عقد المورد Supplier contract review with a long title that has to wrap on a phone', day(-19), { buId: 'trading', priority: 'p3' }),
    plan('p_del_working', 'Check mixer 4 bearings', TOMORROW, { buId: 'manufacturing', ...delegated('Karim', 'working') }),
    plan('p_del_sent', 'Send Shacman VIN list', day(2), { buId: 'trading', ...delegated('Jad', 'sent') }),
    plan('p_del_assigned', 'Collect Korri customs papers', TUESDAY, { buId: 'trading', ...delegated('Jad', 'assigned') }),
    plan('p_tue', 'Site visit with contractor', TUESDAY, { buId: 'realestate_ins', estMin: 45 }),
    plan('p_week', 'Draft Blanca winter menu brief', '', { buId: 'hospitality', horizon: 'week' }),
    plan('p_idea', 'Idea: shared maintenance calendar', '', { category: 'ideas', buId: 'tech', horizon: 'backlog', kind: 'parked' }),
    plan('p_ship', 'Track filter press shipment', '', { category: 'shipping', buId: 'manufacturing', ...hold(50) }),
    plan('p_pay', 'Hold supplier wire', '', { category: 'payments', amount: 6000, ...hold(120, { kind: 'payment' }) }),
    plan('p_recur', 'Weekly plant walk', day(4), { buId: 'manufacturing', recur: 'weekly' }),
    done('p_done_1', 'Approve payroll run', 2),
    done('p_done_2', 'Sign NSSF clearance', 26),
    done('p_done_3', 'Reply to tenant notice', 70, { buId: 'realestate_ins' }),
    done('p_done_4', 'Close October books', 190)
  ];
  // C. An overloaded day: 6h planned against a 4h budget. Protected: the P1 and the P2 (the app
  // labels P2 "High"), the pinned outcome, the fixed 19:30 alarm, the matured hold and the waiting
  // hold. Five unpinned P3 plans may move; moving four of them brings the day under budget.
  const overload = [
    plan('o_p1', 'Sign bank facility letter', TODAY, { priority: 'p1', estMin: 60 }),
    plan('o_high', 'Approve supplier contract', TODAY, { priority: 'p2', estMin: 35, daySlot: 'afternoon' }),
    plan('o_focus', 'Prepare board summary', TODAY, { isFocusOutcome: true, estMin: 45 }),
    plan('o_alarm', 'Dinner with partners', TODAY, { daySlot: 'evening', hasAlarm: true, dueAt: Date.parse('2026-12-19T19:30:00+02:00'), estMin: 30 }),
    plan('o_ready', 'Verify Whish transfer', day(-1), { category: 'verify', estMin: 15, amount: 250, ...hold(-1) }),
    plan('o_wait', 'Track filter press shipment', day(2), { category: 'shipping', buId: 'manufacturing', ...hold(50) }),
    ...['Reply to tenant notice', 'Update price list', 'Review rota draft', 'Call quarry supplier', 'Tidy demo data'].map((title, i) =>
      plan(`o_free_${i + 1}`, title, TODAY, { priority: 'p3', estMin: 35, daySlot: ['morning', 'afternoon', 'evening'][i % 3], buId: BUS[i % BUS.length] })
    ),
    ...[3, 8, 12, 20].map((ago, i) => plan(`o_old_${i + 1}`, EARLIER_TITLES[i], day(-ago), { buId: BUS[i] })),
    plan('o_tue_1', 'Site visit with contractor', TUESDAY, { buId: 'realestate_ins', estMin: 45 }),
    plan('o_tue_2', 'Review Shacman price list', TUESDAY, { buId: 'trading', estMin: 30 })
  ];
  // D. A team (Wave 3): every delegation stage, a follow-up that is overdue, one blocked, one staff
  // reported done, one with nobody assigned, a long name, plus own work, a waiting and a matured hold.
  // Karim has a (made-up) phone number; Jad and the long-named colleague have none.
  const teamRoster = [{ ...ROSTER[0], phone: '+961 70 000 001' }, ROSTER[1], { id: 'tm_3', name: LONG_NAME, role: 'Regional Operations Coordinator', bu: 'hospitality', phone: '' }];
  const team = [
    plan('d_done', 'Confirm cement delivery', day(-1), { buId: 'manufacturing', staffNote: 'Delivered, invoice attached', staffUpdatedAt: new Date(NOW - HOUR).toISOString(), ...delegated('Karim', 'done') }),
    plan('d_blocked', 'Collect Korri customs papers', TODAY, { buId: 'trading', staffNote: 'Waiting for the broker', ...delegated('Jad', 'blocked') }),
    plan('d_overdue', 'Send Shacman VIN list', day(-3), { buId: 'trading', hasAlarm: true, dueAt: NOW - 30 * HOUR, ownerStatusAt: NOW - HOUR, ...delegated('Jad', 'sent') }),
    plan('d_assigned', 'Check mixer 4 bearings', TOMORROW, { buId: 'manufacturing', ...delegated('Karim', 'assigned') }),
    plan('d_working', 'Prepare Blanca winter rota', day(2), { buId: 'hospitality', staffUpdatedAt: new Date(NOW - HOUR).toISOString(), ...delegated('Karim', 'working') }),
    plan('d_seen', 'Update Shacman price list', day(2), { buId: 'trading', staffUpdatedAt: new Date(NOW - 48 * HOUR).toISOString(), ...delegated('Jad', 'seen') }),
    plan('d_unassigned', 'Call auditor for VAT file', TODAY, { category: 'people' }),
    plan('d_long', LONG_TITLE, day(4), { buId: 'hospitality', ...delegated(LONG_NAME, 'assigned') }),
    done('d_verified', 'Approve payroll run', 26, delegated('Karim', 'verified')),
    plan('t_own', 'Review WTC production sheet', TODAY, { buId: 'manufacturing', priority: 'p1', estMin: 30 }),
    plan('t_wait', 'Track filter press shipment', day(2), { category: 'shipping', buId: 'manufacturing', ...hold(50) }),
    plan('t_ready', 'Verify Whish transfer', day(-2), { category: 'verify', estMin: 15, amount: 250, ...hold(-1) })
  ];
  // Same display name, independent members. A legacy assignment without an ID belongs to neither digest.
  const twins = [
    { id: 'tm_a', name: 'Rana', role: 'Engineer', bu: 'manufacturing', phone: '+961 70 000 011' },
    { id: 'tm_b', name: 'Rana', role: 'Buyer', bu: 'trading', phone: '+961 70 000 022' }
  ];
  const sameName = [
    plan('a_1', 'Inspect press', TODAY, { ...delegated('Rana', 'assigned'), assigneeId: 'tm_a', buId: 'manufacturing' }),
    plan('b_1', 'Order steel', TODAY, { ...delegated('Rana', 'assigned'), assigneeId: 'tm_b', buId: 'trading' }),
    plan('b_2', 'Check quote', TODAY, { ...delegated('Rana', 'assigned'), assigneeId: 'tm_b', buId: 'trading' }),
    plan('ambiguous', 'Audit payroll', TODAY, delegated('Rana', 'assigned'))
  ];
  const expiring = [
    plan('transfer', 'Whish receipt', TODAY, { category: 'verify', amount: 250, ...hold(5 / 60) }),
    plan('waiting', 'Second receipt', TODAY, { category: 'verify', amount: 350, ...hold(2) })
  ];
  const karims = [
    { ...teamRoster[0], role: 'Plant' },
    { ...teamRoster[1], name: 'Karim', role: 'Sales', phone: '+961 70 000 002' }
  ];
  const singleShare = [plan('single', 'Inspect batch', TODAY, {
    ...delegated('Karim', 'assigned'), assigneeId: 'tm_1', buId: 'manufacturing'
  })];
  const ownerRows = [
    plan('linked', 'Inspect batch', TODAY, {
      ...delegated('Karim', 'working'), assigneeId: 'tm_1', buId: 'manufacturing', taskToken: 'old-plant-link',
      staffNote: 'Plant only', staffUpdatedAt: new Date(NOW - HOUR).toISOString(), ownerStatusAt: NOW - 2 * HOUR
    })
  ];
  // Pre-fix Wait moved only matureAt. Details must not resurrect yesterday's alarm.
  const drift = [plan('legacy', 'Receipt check', day(-1), {
    category: 'verify', amount: 200, ...hold(26, { dueAt: NOW - 25 * HOUR })
  })];
  // E. One hundred active plans: long and mixed-script titles, ten expired holds, ten waiting holds,
  // ten assigned (some to a long name), ten follow-ups with nobody assigned, four ideas.
  const stress = Array.from({ length: 100 }, (_, i) => {
    const base = { buId: BUS[i % BUS.length], priority: ['p1', 'p2', 'p3'][i % 3], estMin: 10 + (i % 5) * 10, daySlot: ['morning', 'afternoon', 'evening'][i % 3] };
    const title = i % 5 === 0 ? `${LONG_TITLE} (${i + 1})` : i % 11 === 0 ? `متابعة المورد Supplier follow-up ${i + 1}` : `${EARLIER_TITLES[i % 19]} ${i + 1}`;
    const id = `s_${String(i).padStart(2, '0')}`;
    if (i % 10 === 1) return plan(id, title, day(-1 - (i % 4)), { ...base, category: 'verify', ...hold(-2 - i) });
    if (i % 10 === 2) return plan(id, title, day(1 + (i % 5)), { ...base, category: i % 20 === 2 ? 'shipping' : 'payments', ...hold(20 + i, i % 20 === 2 ? {} : { kind: 'payment' }) });
    if (i % 10 === 3) return plan(id, title, day((i % 7) - 3), { ...base, ...delegated(i % 20 === 3 ? LONG_NAME : ROSTER[i % 2].name, ['assigned', 'sent', 'seen', 'working', 'done'][Math.floor(i / 10) % 5]) });
    if (i % 10 === 4) return plan(id, title, day((i % 7) - 3), { ...base, category: 'people' });
    if (i % 25 === 5) return plan(id, title, '', { ...base, category: 'ideas', kind: 'parked', horizon: 'backlog' });
    return plan(id, title, day((i % 9) - 3), base);
  });
  const expectOf = (list) => { const c = tally(list); return { day: c.today, earlier: c.earlier, tuesday: c.tuesday, active: c.total, done: c.done }; };
  const state = (reminders, dailyScores = {}, roster = ROSTER) => ({ reminders, deletedIds: [], dailyScores, teamRoster: roster, updatedAt: NOW });
  const unmatched = [
    plan('no_group', 'Review the agenda', day(1), { buId: '', category: 'other' }),
    plan('old_unit', 'Collect documents', day(2), { buId: 'retired' }),
    done('closed', 'Closed plan', 2, { buId: 'retired' }),
    plan('removed', 'Removed plan', TODAY, { buId: 'retired', deleted: true })
  ];
  const fixtures = {
    unmatched: { state: state(unmatched), holds: [], expect: expectOf(unmatched) },
    ...TODAY_FIXTURES,
    twins: { state: state(sameName, {}, twins), holds: [], expect: expectOf(sameName) },
    karims: { state: state(ownerRows, {}, karims), holds: [], expect: expectOf(ownerRows) },
    singleShare: { state: state(singleShare, {}, karims.map(m => ({ ...m, phone: '' }))), holds: [], expect: expectOf(singleShare) },
    drift: { state: state(drift), holds: ['legacy'], expect: expectOf(drift) },
    expiring: { state: state(expiring), holds: ['transfer', 'waiting'], expect: expectOf(expiring) },
    team: { state: state(team, {}, teamRoster), holds: ['t_wait', 't_ready'], expect: { day: 5, earlier: 1, tuesday: 0, active: 11, done: 1 } },
    stress100: { state: state(stress, {}, teamRoster), holds: [], expect: expectOf(stress), expired: stress.filter((r) => r.category === 'verify').map((r) => r.id) },
    backlog22: { state: state(backlog), holds: [], expect: { day: 0, earlier: 20, tuesday: 2, active: 22, done: 0, delegated: 3 } },
    holds22: { state: state([...backlog, ...holds]), holds: holds.map((h) => h.id), expect: { day: 1, earlier: 20, tuesday: 2, active: 25, done: 0 } },
    scoreWeek: {
      holds: [], expect: expectOf([]),
      state: state([], {
        [TODAY]: { date: TODAY, dos: { wake: 'full', work: 'full', fitness: 'full', skills: 'full', socializing: 'full' }, donts: {}, updatedAt: NOW },
        [day(-2)]: { date: day(-2), dos: {}, donts: {}, updatedAt: NOW - 48 * HOUR }
      })
    },
    populated: {
      state: state(populated, {
        [TODAY]: { date: TODAY, dos: { wake: 'full', work: 'full', fitness: 'full', socializing: 'half' }, donts: {}, updatedAt: NOW - HOUR },
        [day(-1)]: { date: day(-1), dos: { wake: 'full' }, donts: { series: 'slip' }, updatedAt: NOW - 20 * HOUR },
        [day(-2)]: { date: day(-2), dos: { wake: 'half' }, donts: {}, updatedAt: NOW - 44 * HOUR }
      }),
      holds: ['p_ready_hold', 'p_ship', 'p_pay'],
      // Day = two scheduled + the matured hold + the delegation reported done. Earlier = the two old plans.
      expect: { day: 4, earlier: 2, tuesday: 2, active: 15, done: 4, delegated: 5 }
    },
    overload: { state: state(overload), holds: ['o_ready', 'o_wait'], protected: ['o_p1', 'o_high', 'o_focus', 'o_alarm', 'o_ready', 'o_wait'], expect: { day: 10, earlier: 4, tuesday: 2, active: 17, done: 0 } }
  };
  // Every fixture has to match its own expectations before it is rendered; the 22 must be exact.
  for (const [name, f] of Object.entries(fixtures)) {
    const c = tally(f.state.reminders);
    assert.deepStrictEqual({ day: c.today, earlier: c.earlier, tuesday: c.tuesday, active: c.total, done: c.done }, { day: f.expect.day, earlier: f.expect.earlier, tuesday: f.expect.tuesday, active: f.expect.active, done: f.expect.done }, `fixture ${name}`);
    assert.strictEqual(new Set(f.state.reminders.map((r) => r.id)).size, f.state.reminders.length, `fixture ${name}: ids are unique`);
  }
  const dates = backlog.map((r) => r.planDate);
  assert.deepStrictEqual(
    { total: backlog.length, earlier: dates.filter((d) => d < TODAY).length, today: dates.filter((d) => d === TODAY).length, tuesday: dates.filter((d) => d === TUESDAY).length, later: dates.filter((d) => d > TODAY).length },
    { total: 22, earlier: 20, today: 0, tuesday: 2, later: 2 },
    'backlog22 fixture must be 22 plans: 20 earlier, 0 today, 2 on Tuesday'
  );
  assert.strictEqual(new Date(`${TUESDAY}T12:00:00Z`).getUTCDay(), 2, 'the two future plans must fall on a Tuesday');
  assert.ok(tally(overload).todayMin > BUDGET_MIN, 'overload fixture must exceed the 4h budget');
  assert.strictEqual(fixtures.stress100.expect.active, 100, 'stress fixture must have 100 active plans');
  assert.strictEqual(fixtures.stress100.expired.length, 10, 'stress fixture must have 10 expired holds');
  return fixtures;
}

// ---------------------------------------------------------------- in-page helpers (run before the app on every load)
// Fixed clock, seeded storage, recorded stand-ins for everything that would leave the page, and
// window.__t, the small query library the checks use.
function pageSetup(o) {
  // The clock starts at the fixed instant and then runs in real time (also across reloads), so
  // two edits are never stamped with the same time and time-based tap guards behave as they do live.
  const RealDate = Date;
  let t0 = Number(sessionStorage.getItem('__planner_test_t0'));
  let start = Number(sessionStorage.getItem('__planner_test_start')) || o.now;
  if (!t0) {
    t0 = RealDate.now();
    sessionStorage.setItem('__planner_test_t0', String(t0));
  }
  const testNow = () => start + (RealDate.now() - t0);
  // Moves the clock to another instant (kept across reloads), e.g. to cross midnight.
  const jumpTo = (ms) => {
    start = ms;
    t0 = RealDate.now();
    sessionStorage.setItem('__planner_test_start', String(start));
    sessionStorage.setItem('__planner_test_t0', String(t0));
  };
  class FixedDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [testNow()])); }
    static now() { return testNow(); }
  }
  window.Date = FixedDate;
  window.__PLANNER_HEADLESS_TEST = true;
  window.__PLANNER_ALLOW_PAIR_MOCK_FETCH = true;
  if (!localStorage.getItem('theo_command_state_v1')) {
    localStorage.setItem('theo_cmd_store_key_v1', o.storeKey);
    localStorage.setItem('theo_cmd_theme_v2', o.theme);
    localStorage.setItem('theo_command_state_v1', o.state);
  }
  // Outbound actions: never performed, only recorded.
  const out = [];
  const perm = { state: o.permission, result: o.permissionResult, asks: 0 };
  const def = (obj, name, value) => { try { Object.defineProperty(obj, name, { configurable: true, value }); } catch {} };
  window.open = (u) => { out.push(`open ${u}`); return null; };
  def(navigator, 'share', async (d) => { out.push(`share ${(d && (d.url || d.text)) || ''}`); });
  def(navigator, 'geolocation', { getCurrentPosition: (ok, err) => { out.push('geolocation'); if (err) err({ code: 1, message: 'denied in test' }); }, watchPosition: () => 0, clearWatch() {} });
  class FakeNotification {
    constructor(title) { out.push(`notification ${title}`); }
    static get permission() { return perm.state; }
    static requestPermission(cb) { perm.asks += 1; perm.state = perm.result; if (cb) cb(perm.state); return Promise.resolve(perm.state); }
  }
  window.Notification = FakeNotification;
  if (window.PushManager) PushManager.prototype.subscribe = async () => { out.push('push-subscribe'); throw new DOMException('blocked in test', 'NotAllowedError'); };

  const txt = (el) => (el ? el.innerText || el.textContent || '' : '').replace(/\s+/g, ' ').trim();
  // Rendered and not inside [hidden], a closed <details> or a visibility:hidden parent.
  const shown = (el) => {
    if (!el || el.closest('[hidden]')) return false;
    if (el.checkVisibility && !el.checkVisibility({ visibilityProperty: true })) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  // Visible matches in document order; when a sheet is open, matches inside it win.
  const all = (sel, sheetSel) => {
    let found = [];
    try { found = [...document.querySelectorAll(sel)].filter(shown); } catch { return []; }
    const sheet = sheetSel ? [...document.querySelectorAll(sheetSel)].filter(shown).pop() : null;
    const inSheet = sheet ? found.filter((el) => sheet.contains(el)) : [];
    return inSheet.length ? inSheet : found;
  };
  const num = (s) => { const m = /-?\d+/.exec(s == null ? '' : String(s)); return m ? Number(m[0]) : null; };
  const rect = (el) => { const r = el.getBoundingClientRect(); return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) }; };
  const reminders = () => (JSON.parse(localStorage.getItem('theo_command_state_v1') || '{}').reminders || []);
  const label = (el) => txt(el) || el.getAttribute('aria-label') || el.getAttribute('placeholder') || '';
  // Lookups by visible label, for controls that have no agreed hook yet. They search the open sheet
  // if there is one, otherwise the active view and then the rest of the app shell.
  const scopes = (sheetSel) => {
    const sheet = [...document.querySelectorAll(sheetSel)].filter(shown).pop();
    return sheet ? [sheet] : [document.querySelector('.cmd-view:not([hidden])'), document.body].filter(Boolean);
  };
  const CLICKABLE = 'button, a[href], [role="button"], [role="tab"], [role="menuitem"], [role="option"], [role="checkbox"], [role="radio"], summary, label';
  const byText = (re, sheetSel) => {
    for (const root of scopes(sheetSel)) {
      const el = [...root.querySelectorAll(CLICKABLE)].filter(shown).find((c) => re.test(txt(c)) || re.test(c.getAttribute('aria-label') || ''));
      if (el) return { el };
      for (const select of [...root.querySelectorAll('select')].filter(shown)) {
        const option = [...select.options].find((o) => re.test(o.textContent));
        if (option) return { select, option };
      }
    }
    return null;
  };
  const fieldBy = (re, sheetSel) => {
    for (const root of scopes(sheetSel)) {
      const el = [...root.querySelectorAll('input:not([type="hidden"]):not([type="checkbox"]):not([type="radio"]):not([type="file"]), textarea')]
        .filter(shown)
        .find((f) => re.test([f.getAttribute('placeholder'), f.getAttribute('aria-label'), [...(f.labels || [])].map(txt).join(' '), f.name, f.id, f.type].join(' ')));
      if (el) return el;
    }
    return null;
  };
  const clear = (el) => {
    el.focus();
    if ('value' in el) {
      Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, '');
      el.dispatchEvent(new Event('input', { bubbles: true }));
    }
  };
  window.__t = {
    out, perm, txt, shown, all, num, rect, reminders, jumpTo,
    text: (sel, sheetSel) => { const el = all(sel, sheetSel)[0]; return el ? label(el) : null; },
    texts: (sel) => all(sel).map(label),
    attrs: (sel, names) => all(sel).map((el) => names.map((n) => el.getAttribute(n)).find((v) => v !== null) || ''),
    rects: (sel) => all(sel).map(rect),
    click: (sel, sheetSel) => { const el = all(sel, sheetSel)[0]; if (el) el.click(); return Boolean(el); },
    focus: (sel, sheetSel, clear) => {
      const el = all(sel, sheetSel)[0];
      if (!el) return false;
      el.focus();
      if (clear && 'value' in el) {
        Object.getOwnPropertyDescriptor(Object.getPrototypeOf(el), 'value').set.call(el, '');
        el.dispatchEvent(new Event('input', { bubbles: true }));
      }
      return true;
    },
    value: (sel, sheetSel) => { const el = all(sel, sheetSel)[0]; return el ? el.value : null; },
    hasText: (source, flags, sheetSel) => Boolean(byText(new RegExp(source, flags), sheetSel)),
    tapText: (source, flags, sheetSel) => {
      const hit = byText(new RegExp(source, flags), sheetSel);
      if (!hit) return false;
      if (hit.el) hit.el.click();
      else {
        hit.select.value = hit.option.value;
        hit.select.dispatchEvent(new Event('change', { bubbles: true }));
      }
      return true;
    },
    // The same, limited to one row (or any other container).
    tapTextIn: (sel, source, flags) => {
      const re = new RegExp(source, flags);
      const el = all(sel).flatMap((root) => [...root.querySelectorAll(CLICKABLE)]).filter(shown).find((c) => re.test(txt(c)) || re.test(c.getAttribute('aria-label') || ''));
      if (el) el.click();
      return Boolean(el);
    },
    // Centre of a control (scrolled into view) for real pointer taps.
    point: (sel, source, flags, sheetSel) => {
      const hit = sel ? { el: all(sel, sheetSel)[0] } : byText(new RegExp(source, flags), sheetSel);
      if (!hit || !hit.el) return null;
      hit.el.scrollIntoView({ block: 'center', inline: 'center' });
      const r = hit.el.getBoundingClientRect();
      return { x: r.left + r.width / 2, y: r.top + r.height / 2 };
    },
    field: (source, flags, sheetSel) => { const el = fieldBy(new RegExp(source, flags), sheetSel); if (el) clear(el); return Boolean(el); },
    fieldValue: (source, flags, sheetSel) => { const el = fieldBy(new RegExp(source, flags), sheetSel); return el ? el.value : null; },
    // What matters about each plan, as one comparable string per plan.
    proj: () => JSON.stringify(reminders().map((r) => [r.id, r.title, r.planDate || '', r.horizon || '', r.daySlot || '', r.kind || 'task', r.category || '', r.priority || 'p3', Boolean(r.completed), Boolean(r.deleted), Boolean(r.hasAlarm), Number(r.dueAt) || 0, Number(r.matureAt) || 0, Boolean(r.isFocusOutcome), r.assigneeName || '', r.delegationStatus || '', r.notes || '', Number(r.estMin) || 20, r.buId || ''].join('\u241f')).sort()),
    // Counts as the screen states them; null when a count is not shown.
    counts: (s) => {
      const data = (name) => { const el = document.querySelector(`[data-count-${name}]`); return el ? num(el.getAttribute(`data-count-${name}`)) : null; };
      const plans = (el) => {
        if (!el) return null;
        if (el.hasAttribute('data-count')) return num(el.getAttribute('data-count'));
        const m = /(\d+)\s+(?:earlier|carried|plans?\b)/i.exec(txt(el));
        return m ? Number(m[1]) : num(txt(el.querySelector('.horizon-day-count')));
      };
      const pick = (...v) => { const hit = v.find((x) => x !== null && x !== undefined); return hit === undefined ? null : hit; };
      return {
        today: pick(data('today'), num(txt(all(s.lensDay)[0]))),
        earlier: pick(data('earlier'), plans(all(s.earlierCard)[0])),
        total: pick(data('total'), num(txt(all(`${s.allDates} .horizon-day-count`)[0]))),
        done: pick(data('done'), num(txt(all(s.lensDone)[0]))),
        tuesday: plans(all(s.tuesday)[0])
      };
    },
    focusInfo: (sheetSel) => {
      const el = document.activeElement;
      if (!el || el === document.body) return null;
      // A focus ring may be drawn on the control or on a wrapper (:focus-within), up to three levels up.
      const ringed = (n) => { const cs = getComputedStyle(n); return (cs.outlineStyle !== 'none' && parseFloat(cs.outlineWidth) > 0) || (cs.boxShadow !== 'none' && cs.boxShadow !== ''); };
      const sheet = [...document.querySelectorAll(sheetSel)].filter(shown).pop();
      return {
        key: el.id ? `#${el.id}` : el.getAttribute('data-act') ? `act:${el.getAttribute('data-act')}` : `${el.tagName.toLowerCase()}${el.classList[0] ? `.${el.classList[0]}` : ''}`,
        id: el.getAttribute('data-id') || '',
        name: label(el).slice(0, 40),
        shown: shown(el),
        ring: [el, el.parentElement, el.parentElement && el.parentElement.parentElement].filter(Boolean).some(ringed),
        inSheet: sheet ? sheet.contains(el) : null,
        editable: /^(INPUT|TEXTAREA|SELECT)$/.test(el.tagName)
      };
    }
  };
}

// ---------------------------------------------------------------- harness (as verify_planner_architect.cjs)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const J = JSON.stringify;
class Pending extends Error {}

function findBrowser() {
  const found = ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'].find((p) => fs.existsSync(p));
  if (!found) throw new Error('msedge.exe / chrome.exe not found');
  return found;
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const { port } = s.address();
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

function startStatic(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(root, rel);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) {
        res.writeHead(404);
        res.end('not found');
        return;
      }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

class Cdp {
  constructor(wsUrl) {
    this.ws = new WebSocket(wsUrl);
    this.id = 0;
    this.pending = new Map();
    this.handlers = [];
    this.ready = new Promise((resolve, reject) => {
      this.ws.addEventListener('open', resolve);
      this.ws.addEventListener('error', reject);
    });
    this.ws.addEventListener('message', (ev) => {
      const msg = JSON.parse(ev.data);
      if (msg.id && this.pending.has(msg.id)) {
        const { resolve, reject } = this.pending.get(msg.id);
        this.pending.delete(msg.id);
        if (msg.error) reject(new Error(msg.error.message));
        else resolve(msg.result);
      } else if (msg.method) {
        for (const h of this.handlers) h(msg);
      }
    });
  }
  send(method, params = {}, sessionId) {
    const id = ++this.id;
    return new Promise((resolve, reject) => {
      this.pending.set(id, { resolve, reject });
      this.ws.send(JSON.stringify({ id, method, params, ...(sessionId ? { sessionId } : {}) }));
    });
  }
}

async function acquireSharedLightSeat(label) {
  try {
    const slotPath = [
      process.env.ISABI_APP_SRC ? path.join(process.env.ISABI_APP_SRC, 'build', '_browser_slot.mjs') : '',
      path.join(os.homedir(), 'bhfirms', 'isabi-app', 'build', '_browser_slot.mjs')
    ].find((p) => p && fs.existsSync(p));
    const mod = slotPath ? await import(pathToFileURL(slotPath).href) : null;
    return typeof mod?.enterLightSuiteSync === 'function' ? mod.enterLightSuiteSync({ label, priority: false }) : null;
  } catch {
    return null;
  }
}

// Static server for the app under test plus one headless browser with a throwaway profile.
// Returns the CDP connection, the base URL and a close() that removes everything again.
async function launch(label, { serve = startStatic, localOnly = false } = {}) {
  const seat = await acquireSharedLightSeat(label);
  const userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-layout-verify-'));
  let srv = null;
  let proc = null;
  let cdp = null;
  const close = async () => {
    try {
      if (proc?.pid && proc.exitCode === null && proc.signalCode === null) {
        // Let Chromium flush its databases. The CDP socket can disappear before the reply.
        const exited = new Promise((resolve) => proc.once('exit', () => resolve(true)));
        const waitForExit = (ms) => Promise.race([exited, new Promise((resolve) => setTimeout(resolve, ms, false).unref())]);
        if (cdp?.ws.readyState === WebSocket.OPEN) {
          cdp.send('Browser.close').catch(() => {});
          await waitForExit(10000);
        }
        if (proc.exitCode === null && proc.signalCode === null) {
          proc.kill();
          assert.ok(await waitForExit(15000), `isolated browser ${proc.pid} did not exit, kept ${userDataDir}`);
        }
      }
      // Windows may keep the Affiliation Database locked briefly even after exit.
      for (let attempt = 0; ; attempt++) {
        try {
          await fs.promises.rm(userDataDir, { recursive: true, force: true });
          break;
        } catch (err) {
          if (attempt >= 10 || !['EBUSY', 'EPERM', 'EACCES', 'ENOTEMPTY'].includes(err.code)) throw err;
          await sleep(200 * (attempt + 1));
        }
      }
    } finally {
      try { cdp?.ws.close(); } catch {}
      try { srv?.close(); } catch {}
      try { seat?.leaveSync(); } catch {}
    }
  };
  try {
    const cdpPort = await freePort();
    let port;
    ({ srv, port } = await serve(APP_ROOT));
    // Installed tests run a real worker. Fence worker traffic too, including
    // loopback probes outside the mock origin. Its server rejects proxy requests.
    const fence = localOnly ? [
      `--proxy-server=http://127.0.0.1:${port}`, `--proxy-bypass-list=<-loopback>;127.0.0.1:${port}`,
      '--host-resolver-rules=MAP * ~NOTFOUND, EXCLUDE 127.0.0.1', '--disable-background-networking', '--disable-quic'
    ] : [];
    proc = spawn(findBrowser(), ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${userDataDir}`, ...fence, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
    let version = null;
    for (let i = 0; i < 60 && !version; i++) {
      await sleep(250);
      try { version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {}
    }
    assert.ok(version, 'browser CDP endpoint did not start');
    cdp = new Cdp(version.webSocketDebuggerUrl);
    await cdp.ready;
    return { cdp, base: `http://127.0.0.1:${port}`, close };
  } catch (err) {
    await close();
    throw err;
  }
}

const VK = { Enter: 13, Escape: 27, Tab: 9, ' ': 32, PageUp: 33, PageDown: 34, End: 35, Home: 36, ArrowLeft: 37, ArrowRight: 39 };

// One fresh browser context per page: seeded storage, fixed clock and time zone, network fenced in.
async function openPage(cdp, base, { viewport, theme = 'light', fixtureState, url = '', permission = 'default', permissionResult = 'denied', now = NOW }) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext');
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const log = { errors: [], relayOps: [], blockedHosts: new Set(), fileChoosers: 0, dialogs: [] };
  const t = { S, log, actions: 0, relay: null };
  cdp.handlers.push((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      log.errors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      log.errors.push(`uncaught: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
    } else if (msg.method === 'Page.fileChooserOpened') {
      log.fileChoosers += 1;
    } else if (msg.method === 'Page.javascriptDialogOpening') {
      // Native confirm / alert: recorded and answered (dismissed unless the flow set t.acceptDialogs).
      log.dialogs.push(`${msg.params.type}: ${msg.params.message}`);
      S('Page.handleJavaScriptDialog', { accept: Boolean(t.acceptDialogs) }).catch(() => {});
    } else if (msg.method === 'Fetch.requestPaused') {
      const { requestId, request } = msg.params;
      const host = new URL(request.url).hostname;
      if (FONTS && FONT_HOSTS.includes(host) && request.method === 'GET') {
        S('Fetch.continueRequest', { requestId }).catch(() => {});
      } else if (host === RELAY_HOST) {
        // The relay is never reached: every call is answered here.
        let body = null;
        try { body = JSON.parse(request.postData || 'null'); } catch {}
        const op = body?.op || new URL(request.url).pathname;
        log.relayOps.push(op);
        Promise.resolve(t.relay ? t.relay(op, body) : null).then((payload) =>
          S('Fetch.fulfillRequest', {
            requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Access-Control-Allow-Origin', value: request.headers.Origin || request.headers.origin || base },
              { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
              { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' }
            ],
            body: Buffer.from(J(payload || { ok: true, serverTime: new Date(NOW).toISOString(), docs: {} })).toString('base64')
          })
        ).catch(() => {});
      } else {
        log.blockedHosts.add(host);
        S('Fetch.failRequest', { requestId, errorReason: 'BlockedByClient' }).catch(() => {});
      }
    }
  });
  await S('Runtime.enable');
  await S('Page.enable');
  await S('Network.enable');
  await S('Network.setBlockedURLs', { urls: ['ws://*', 'wss://*'] });
  await S('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
  await S('Page.setInterceptFileChooserDialog', { enabled: true }).catch(() => {});
  await S('Emulation.setFocusEmulationEnabled', { enabled: true }).catch(() => {});
  await S('Emulation.setTimezoneOverride', { timezoneId: TIMEZONE });
  t.setViewport = (height = viewport.height) =>
    S('Emulation.setDeviceMetricsOverride', { width: viewport.width, height, deviceScaleFactor: viewport.deviceScaleFactor || (viewport.mobile ? 2 : 1), mobile: viewport.mobile });
  await t.setViewport();
  await S('Page.addScriptToEvaluateOnNewDocument', {
    source: `(${pageSetup})(${J({ now, storeKey: STORE_KEY, theme, state: J(fixtureState), permission, permissionResult })})`
  });

  const ev = async (expression) => {
    const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const poll = async (expression, ms) => {
    const t0 = Date.now();
    do {
      try { if (await ev(expression)) return true; } catch {}
      await sleep(80);
    } while (Date.now() - t0 < ms);
    return false;
  };
  const SHEET = J(SEL.sheet);
  Object.assign(t, {
    ev,
    waitFor: async (expression, label, ms = 10000) => {
      if (!(await poll(expression, ms))) throw new Error(`timed out waiting for ${label}${log.errors.length ? `\n  page errors: ${log.errors.slice(-3).join('\n  ')}` : ''}`);
    },
    go: async (relUrl) => {
      await S('Page.navigate', { url: `${base}/${relUrl}` });
      await t.waitFor(`document.readyState === "complete" && !!document.querySelector(${J(SEL.view)})?.children.length`, `boot ${relUrl || '/'}`);
      await sleep(500);
    },
    reload: () => t.go(''),
    shoot: async (file) => {
      const buf = Buffer.from((await S('Page.captureScreenshot', { format: 'png' })).data, 'base64');
      fs.writeFileSync(file, buf);
      return { bytes: buf.length, width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
    },
    key: async (k, modifiers = 0) => {
      const base2 = { key: k, code: k === ' ' ? 'Space' : k.length === 1 ? `Key${k.toUpperCase()}` : k, windowsVirtualKeyCode: VK[k] || k.toUpperCase().charCodeAt(0), modifiers };
      await S('Input.dispatchKeyEvent', { type: 'keyDown', ...base2, ...(k === 'Enter' ? { text: '\r' } : k.length === 1 ? { text: k } : {}) });
      await S('Input.dispatchKeyEvent', { type: 'keyUp', ...base2 });
      await sleep(120);
    },
    // Selector-contract helpers. A missing control raises Pending with the contract key.
    has: (key, vars) => ev(`__t.all(${J(q(key, vars))}, ${SHEET}).length > 0`),
    count: (key, vars) => ev(`__t.all(${J(q(key, vars))}).length`),
    text: (key, vars) => ev(`__t.text(${J(q(key, vars))}, ${SHEET})`),
    texts: (key, vars) => ev(`__t.texts(${J(q(key, vars))})`),
    attrs: (key, names, vars) => ev(`__t.attrs(${J(q(key, vars))}, ${J(names)})`),
    rect: async (key, vars) => (await ev(`__t.rects(${J(q(key, vars))})`))[0] || null,
    rects: (key, vars) => ev(`__t.rects(${J(q(key, vars))})`),
    value: (key, vars) => ev(`__t.value(${J(q(key, vars))}, ${SHEET})`),
    appear: (key, vars, ms = 1500) => poll(`__t.all(${J(q(key, vars))}, ${SHEET}).length > 0`, ms),
    // Waits for an async condition instead of sleeping a fixed time. Resolves to whether it held.
    until: async (fn, ms = 2500) => {
      const t0 = Date.now();
      do {
        if (await fn().catch(() => false)) return true;
        await sleep(80);
      } while (Date.now() - t0 < ms);
      return false;
    },
    gone: (key, vars, ms = 1500) => poll(`__t.all(${J(q(key, vars))}).length === 0`, ms),
    need: async (key, vars, ms) => { if (!(await t.appear(key, vars, ms))) throw new Pending(key); },
    click: async (key, vars) => {
      await t.need(key, vars);
      t.actions += 1;
      await ev(`__t.click(${J(q(key, vars))}, ${SHEET})`);
      await sleep(160);
    },
    reach: async (key, vars) => {
      if (await t.appear(key, vars, 300)) return;
      for (const opener of REACH[key] || []) {
        if (!(await t.has(opener))) continue;
        await t.click(opener);
        if (await t.appear(key, vars, 800)) return;
      }
      throw new Pending(key);
    },
    type: async (key, text, vars) => {
      await t.need(key, vars);
      await ev(`__t.focus(${J(q(key, vars))}, ${SHEET}, true)`);
      if (text) await S('Input.insertText', { text });
      await sleep(300);
    },
    // Label-based versions: use the contract selector when it is on screen, else a control or field
    // whose visible label matches. Pending names both so P can see what to add to SEL.
    sees: async (key, text, vars) => (SEL[key] && (await t.has(key, vars))) || ev(`__t.hasText(${J(text.source)}, ${J(text.flags)}, ${SHEET})`),
    tap: async (key, text, vars) => {
      if (SEL[key] && (await t.appear(key, vars, 250))) return t.click(key, vars);
      if (!(await t.until(() => ev(`__t.tapText(${J(text.source)}, ${J(text.flags)}, ${SHEET})`), 1200))) throw new Pending(`${key} (or a control labelled ${text})`);
      t.actions += 1;
      await sleep(160);
    },
    // Two real pointer taps 70 ms apart on the same spot, as an impatient thumb would do.
    doubleTap: async (key, text, vars) => {
      const useSel = SEL[key] && (await t.appear(key, vars, 250));
      const at = () => ev(`__t.point(${useSel ? J(q(key, vars)) : 'null'}, ${J(text ? text.source : '')}, ${J(text ? text.flags : '')}, ${SHEET})`);
      let p = null;
      await t.until(async () => (p = await at()) !== null, 1200);
      if (!p) throw new Pending(`${key}${text ? ` (or a control labelled ${text})` : ''}`);
      // Wait until the control stops moving (scroll, sheet sliding in) before tapping it.
      await t.until(async () => {
        await sleep(100);
        const next = await at();
        const still = Boolean(next) && Math.abs(next.x - p.x) < 1 && Math.abs(next.y - p.y) < 1;
        p = next || p;
        return still;
      }, 1500);
      // A control hidden under something else (a toast, say) cannot be tapped by a person either:
      // record it, then wait for the cover to go so the rest of the flow can still be judged.
      const cover = () =>
        useSel
          ? ev(`(() => { const el = __t.all(${J(q(key, vars))}, ${SHEET})[0]; const hit = document.elementFromPoint(${p.x}, ${p.y}); if (!el || !hit || el === hit || el.contains(hit)) return ''; return __t.txt(hit.closest('[role="status"], [role="alert"], #toast-stack > *') || hit).slice(0, 60) || hit.tagName; })()`)
          : '';
      const over = await cover();
      if (over) {
        if (t.check) t.check(false, `${key} was covered by "${over}" when it was tapped`);
        await t.until(async () => !(await cover()), 6000);
      }
      for (const clickCount of [1, 2]) {
        await S('Input.dispatchMouseEvent', { type: 'mousePressed', x: p.x, y: p.y, button: 'left', clickCount });
        await S('Input.dispatchMouseEvent', { type: 'mouseReleased', x: p.x, y: p.y, button: 'left', clickCount });
        await sleep(70);
      }
      t.actions += 2;
      await sleep(200);
    },
    fill: async (key, text, value, vars) => {
      if (SEL[key] && (await t.appear(key, vars, 250))) return t.type(key, value, vars);
      if (!(await t.until(() => ev(`__t.field(${J(text.source)}, ${J(text.flags)}, ${SHEET})`), 1200))) throw new Pending(`${key} (or a field labelled ${text})`);
      if (value) await S('Input.insertText', { text: value });
      await sleep(300);
    },
    closeSheet: async () => {
      if (await t.has('sheetClose')) await ev(`__t.click(${J(SEL.sheetClose)}, ${SHEET})`);
      else await t.key('Escape');
      await sleep(250);
    },
    lens: async (mode) => {
      await t.click('lens', { mode });
      await t.appear('lensOn', { mode }, 2000);
      await sleep(200);
    },
    tab: async (tab) => {
      await ev(`document.querySelector(${J(q('tab', { tab }))}).click()`);
      await poll(`document.querySelector(${J(SEL.view)})?.dataset.view === ${J(tab)}`, 3000);
      await sleep(200);
    },
    reminders: () => ev('__t.reminders()'),
    proj: () => ev('__t.proj()'),
    out: () => ev('__t.out.slice()'),
    feedback: async () => (await ev(`__t.texts(${J(SEL.feedback)})`)).join(' | '),
    counts: () => ev(`__t.counts(${J({ lensDay: q('lens', { mode: 'day' }), lensDone: q('lens', { mode: 'completed' }), earlierCard: SEL.earlierCard, allDates: SEL.allDates, tuesday: q('upcoming', { date: TUESDAY }) })})`),
    offline: (off) => S('Network.emulateNetworkConditions', { offline: off, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
    close: () => cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {})
  });
  await t.go(url);
  return t;
}
const pageErrors = (t) => [...new Set(t.log.errors.filter((e) => !/Failed to load resource|net::ERR_|favicon/i.test(e)).map((e) => e.split('\n')[0]))];

// ---------------------------------------------------------------- layout probe (runs in the browser)
function probe(s) {
  const { all, txt, shown, rect } = window.__t;
  const vw = innerWidth;
  const vh = innerHeight;
  const box = (el) => (shown(el) ? rect(el) : null);
  const view = document.querySelector(s.view);
  const stage = document.getElementById('cmd-stage') || document.scrollingElement;
  const inView = (sel) => all(sel).filter((el) => view && view.contains(el));
  // Stable name for a control: its action, else its first data attribute, else its id.
  const keyOf = (el) => {
    if (el.dataset.act) return `act:${el.dataset.act}`;
    for (const a of el.attributes) {
      if (a.name.startsWith('data-') && a.name !== 'data-id') return a.name + (/^[a-z][a-z_-]{0,23}$/i.test(a.value) ? `=${a.value}` : '');
    }
    return el.id ? `#${el.id}` : el.tagName.toLowerCase() + (el.classList[0] ? `.${el.classList[0]}` : '');
  };
  // An in-flow status can extend behind the dock or be clipped by the stage.
  // Require both elements in the same hit stack, with the notice in front.
  const notices = all(s.feedback).map((el) => ({ el, box: el.getBoundingClientRect() }));
  const covers = (el, r) => notices.some(({ el: notice, box }) => {
    if (notice.contains(el)) return false; // e.g. the toast's own Dismiss button
    const left = Math.max(0, r.left, box.left), right = Math.min(vw, r.right, box.right);
    const top = Math.max(0, r.top, box.top), bottom = Math.min(vh, r.bottom, box.bottom);
    if (right <= left || bottom <= top) return false;
    const inFront = (x, y) => {
      const stack = document.elementsFromPoint(x, y);
      const front = stack.findIndex(node => notice.contains(node));
      return front >= 0 && stack.findIndex(node => el.contains(node) && !notice.contains(node)) > front;
    };
    // Click-through toasts still obscure text. Make both boxes hit-testable
    // only during this synchronous read, preserving inline !important rules.
    const restore = [];
    try {
      for (const node of [notice, el]) {
        if (getComputedStyle(node).pointerEvents !== 'none') continue;
        restore.push([node, node.getAttribute('style')]);
        node.style.setProperty('pointer-events', 'auto', 'important');
      }
      if (inFront((left + right) / 2, (top + bottom) / 2)) return true;
      // A clipped edge can still obscure a control even if the centre is clear.
      const dx = (right - left) / Math.ceil(right - left);
      const dy = (bottom - top) / Math.ceil(bottom - top);
      for (let y = top + dy / 2; y < bottom; y += dy) {
        for (let x = left + dx / 2; x < right; x += dx) if (inFront(x, y)) return true;
      }
      return false;
    } finally {
      for (const [node, style] of restore) {
        if (style === null) node.removeAttribute('style');
        else node.setAttribute('style', style);
      }
    }
  });
  const covered = new Set();
  const actions = { chrome: {}, view: {} };
  const labels = {};
  const offscreen = new Set();
  const dataAttrs = new Set();
  const small = new Set();
  // A control drawn smaller than 44px still passes when its tappable area reaches 22px from its
  // centre in all four directions (padding added with a pseudo-element, for example).
  const padded = (el, r) => {
    const cx = r.left + r.width / 2;
    const cy = r.top + r.height / 2;
    return [[cx - 21, cy], [cx + 21, cy], [cx, cy - 21], [cx, cy + 21]].every(([x, y]) => {
      const hit = x >= 0 && y >= 0 && x < vw && y < vh ? document.elementFromPoint(x, y) : null;
      return Boolean(hit && (hit === el || el.contains(hit)));
    });
  };
  let smallTargets = 0;
  let underToast = 0;
  let controls = 0;
  for (const el of document.querySelectorAll('button, a[href], input:not([type="hidden"]), select, textarea, [role="button"], [data-act]')) {
    if (!shown(el)) continue;
    const k = keyOf(el);
    const r = el.getBoundingClientRect();
    const bucket = view && view.contains(el) ? actions.view : actions.chrome;
    bucket[k] = (bucket[k] || 0) + 1;
    controls += 1;
    for (const a of el.attributes) if (a.name.startsWith('data-')) dataAttrs.add(a.name);
    if (!labels[k]) labels[k] = (el.getAttribute('aria-label') || txt(el) || el.getAttribute('placeholder') || '').slice(0, 60);
    // History buffers dates outside the visible strip. Only exempt unselected cells
    // whose entire width is reachable by scrolling an in-bounds native scroller.
    const strip = el.matches('.sc-day[data-score-date][aria-pressed="false"]') && el.closest('#view-score .sc-week');
    const track = strip && strip.getBoundingClientRect();
    const reachable = strip && /^(auto|scroll)$/.test(getComputedStyle(strip).overflowX) &&
      track.left >= -1 && track.right <= vw + 1 && r.width <= strip.clientWidth &&
      r.left + strip.scrollLeft >= track.left - 1 && r.right + strip.scrollLeft <= track.left + strip.scrollWidth + 1;
    if ((r.right > vw + 1 || r.left < -1) && !reachable) offscreen.add(k);
    if (Math.min(r.width, r.height) < 44 && !padded(el, r)) {
      smallTargets += 1;
      small.add(k);
    }
    if (covers(el, r)) {
      underToast += 1;
      covered.add(k);
    }
  }
  const wide = vw >= 1120;
  const dock = document.querySelector(s.dock);
  const nav = wide ? document.getElementById('hud-desktop-nav') : dock;
  const usableBottom = shown(dock) ? dock.getBoundingClientRect().top : vh;
  const fits = (b) => Boolean(b && b.y >= 0 && b.y + b.h <= usableBottom);
  const ready = inView(s.readyCard)[0];
  const review = inView(s.earlierCard)[0];
  const first = box(ready || review);
  const rowIds = inView('[data-row-id], [data-del-card-id]').map((e) => e.dataset.rowId || e.dataset.delCardId);
  const bg = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [];
  const lensOn = all(s.lensOnAny)[0];
  return {
    theme: document.documentElement.getAttribute('data-theme'),
    bgLuma: bg.length >= 3 ? Math.round(0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) : null,
    font: getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '').trim(),
    webFontLoaded: [...document.fonts].some((f) => f.status === 'loaded'),
    gateHidden: !shown(document.getElementById('planner-auth-gate')),
    sheetOpen: all(s.sheet).length > 0,
    activeView: view ? view.dataset.view : '',
    activeMode: lensOn ? lensOn.dataset.planningMode : '',
    search: location.search,
    counts: {
      ...window.__t.counts(s.counts),
      strip: Object.fromEntries(inView('.horizon-day-cell').map((c) => [c.dataset.planDate, Number(txt(c.querySelector('.horizon-day-count')))])),
      selectedDate: all(s.selectedDate).map((c) => c.getAttribute('data-selected-date') || c.dataset.planDate).join(','),
      title: txt(all(s.dayTitle)[0]),
      weekColumns: inView('.horizon-col').map((c) => `${txt(c.querySelector('.horizon-col-title'))}: ${txt(c.querySelector('.bento-count'))}`),
      domainCards: inView(s.domainCard).length,
      filters: inView('.filter-pill').map(txt),
      rows: rowIds.length,
      distinctRows: new Set(rowIds).size,
      badges: Object.fromEntries(['planning', 'tasks', 'delegated', 'score', 'prayers'].map((t) => {
        const el = document.getElementById(`${wide ? 'top' : 'dock'}-badge-${t}`);
        return [t, shown(el) ? txt(el) : null];
      }))
    },
    bounds: {
      viewport: `${vw}x${vh}`,
      pageOverflowX: document.documentElement.scrollWidth - vw,
      stageScroll: stage.scrollHeight - stage.clientHeight,
      stageTop: box(stage) ? box(stage).y : null,
      usableBottom: Math.round(usableBottom),
      nav: box(nav),
      navButtons: nav ? [...nav.querySelectorAll('[data-tab]')].map(box).filter((b) => b && b.x >= 0 && b.x + b.w <= vw && b.y >= 0 && b.y + b.h <= vh).length : 0,
      firstAction: first ? { kind: ready ? 'ready' : 'review', top: first.y, bottom: first.y + first.h, fits: fits(first) } : null,
      // Desktop acceptance: date and load, the next action and the backlog are visible together.
      together: { dateAndLoad: fits(box(all(s.dayLoad)[0])), nextAction: fits(box(ready || inView('[data-row-id]')[0] || review)), backlog: fits(box(review)) },
      controls,
      offscreen: [...offscreen].sort(),
      smallTargets,
      small: [...small].sort().slice(0, 20),
      toasts: notices.length,
      underToast,
      underToastKeys: [...covered].sort(),
      banners: ['planner-push-banner', 'planner-pair-banner', 'planner-migrate-banner'].filter((id) => shown(document.getElementById(id)))
    },
    actions,
    labels,
    dataAttrs: [...dataAttrs]
  };
}
const PROBE_SEL = {
  view: SEL.view, dock: SEL.dock, feedback: SEL.feedback, sheet: SEL.sheet, readyCard: SEL.readyCard, earlierCard: SEL.earlierCard, dayLoad: SEL.dayLoad,
  dayTitle: SEL.dayTitle, selectedDate: SEL.selectedDate, domainCard: SEL.domainCard,
  lensOnAny: '[data-planning-mode].active, [data-planning-mode][aria-selected="true"]',
  counts: { lensDay: q('lens', { mode: 'day' }), lensDone: q('lens', { mode: 'completed' }), earlierCard: SEL.earlierCard, allDates: SEL.allDates, tuesday: q('upcoming', { date: TUESDAY }) }
};

// ---------------------------------------------------------------- static inventory (from source)
function staticInventory() {
  const read = (rel) => fs.readFileSync(path.join(APP_ROOT, rel), 'utf8');
  const app = read('js/app.js');
  const html = read('index.html');
  const manifest = JSON.parse(read('manifest.json'));
  const uniq = (re, src) => [...new Set([...src.matchAll(re)].map((m) => m[1]))].sort();
  return {
    actions: uniq(/data-act="([a-z0-9-]+)"/g, app + html),
    dataAttributes: uniq(/\b(data-[a-z][a-z0-9-]*)=/g, app + html),
    shellControlIds: uniq(/<(?:button|input|textarea|select|form)\b[^>]*\bid="([^"]+)"/g, html),
    keyboardKeys: uniq(/\.key === '([^']+)'/g, app),
    urlParams: uniq(/\b(?:params|sp)\.get\('([^']+)'\)/g, app + html),
    hashRoutes: uniq(/#([a-z_]+)=/g, app + html).map((h) => `#${h}=`),
    tabAliases: uniq(/t === '([a-z]+)'/g, app.slice(app.indexOf('function normalizeCommandTab'), app.indexOf('function normalizeCommandTab') + 600)),
    manifestShortcuts: manifest.shortcuts.map((s) => ({ name: s.short_name, url: s.url })),
    shareTarget: manifest.share_target.params,
    iosShortcutFiles: fs.readdirSync(path.join(APP_ROOT, 'assets')).filter((f) => f.endsWith('.shortcut')).sort()
  };
}

// ---------------------------------------------------------------- Wave 2 flows
// Each flow gets its own fresh page. t.check records a failure and carries on, t.need / t.click stop
// the flow as PENDING when a contract selector is missing, t.soft notes a missing optional hook.
const FLOWS = [];
const flow = (id, req, fixture, run, opts = {}) => FLOWS.push({ id, req, fixture, run, vps: ['phone', 'desktop'], ...opts });
const lines = (proj) => new Map(JSON.parse(proj).map((l) => [l.split('\u241f')[0], l]));
const changed = (a, b) => { const A = lines(a); const B = lines(b); return [...new Set([...A.keys(), ...B.keys()])].filter((id) => A.get(id) !== B.get(id)).sort(); };
// Which fields differ between two projections, as "id field: old > new".
const PROJ_FIELDS = ['id', 'title', 'planDate', 'horizon', 'daySlot', 'kind', 'category', 'priority', 'completed', 'deleted', 'hasAlarm', 'dueAt', 'matureAt', 'isFocusOutcome', 'assigneeName', 'delegationStatus', 'notes', 'estMin', 'buId'];
const differences = (a, b) => {
  const A = lines(a);
  const B = lines(b);
  return changed(a, b).map((id) => {
    const sep = String.fromCharCode(0x241f); // the field separator used by __t.proj()
    const [x, y] = [(A.get(id) || '').split(sep), (B.get(id) || '').split(sep)];
    return `${id} ${PROJ_FIELDS.map((f, i) => (x[i] === y[i] ? '' : `${f}: ${x[i]} > ${y[i]}`)).filter(Boolean).join(', ')}`;
  }).join('; ');
};
const timers = (r) => J([r.kind || 'task', Boolean(r.hasAlarm), Number(r.dueAt) || 0, Number(r.matureAt) || 0, Boolean(r.completed), Boolean(r.deleted)]);
const byId = (list) => new Map(list.map((r) => [r.id, r]));
const sameSet = (a, b) => J([...a].sort()) === J([...b].sort());
const newOnes = (before, after) => { const had = new Set(before.map((r) => r.id)); return after.filter((r) => !had.has(r.id)); };
const realDate = (iso) => {
  if (iso === '') return true;
  const d = new Date(`${iso}T12:00:00Z`);
  return /^\d{4}-\d{2}-\d{2}$/.test(iso) && !Number.isNaN(d.getTime()) && d.toISOString().slice(0, 10) === iso;
};

// Holds keep their timers whatever a bulk action does; waiting holds also keep their date.
async function holdsIntact(t, fx, before, what) {
  const now = byId(await t.reminders());
  const was = byId(before);
  for (const id of fx.holds) {
    t.check(timers(now.get(id)) === timers(was.get(id)), `${what}: hold ${id} lost or changed its timer`);
    if (bucket(was.get(id)) === 'waiting') t.check(now.get(id).planDate === was.get(id).planDate, `${what}: waiting hold ${id} was rescheduled`);
  }
}

// A bulk action must show a preview that changes nothing and can be cancelled, then apply.
// Returns the preview text ('' when the build applied at once, which is recorded as a failure).
async function previewThenApply(t, openKey, applyKey, name) {
  const before = await t.proj();
  await t.reach(openKey);
  await t.click(openKey);
  if (!(await t.appear(applyKey, {}, 1200))) {
    if ((await t.proj()) === before) throw new Pending(applyKey);
    t.check(false, `${name} changed plans at once, with no preview to check or cancel`);
    return '';
  }
  t.check((await t.proj()) === before, `${name}: opening the preview must not change any plan`);
  // The text of the sheet that holds the Apply button (not of a menu that may still be closing).
  const text = await t.ev(`(() => { const b = __t.all(${J(q(applyKey))}, ${J(SEL.sheet)})[0]; return b ? __t.txt(b.closest(${J(SEL.sheet)}) || b.parentElement) : ''; })()`);
  await t.closeSheet();
  t.check(await t.gone(applyKey), `${name}: Cancel must close the preview`);
  t.check((await t.proj()) === before, `${name}: cancelling the preview must leave every plan unchanged`);
  await t.reach(openKey);
  await t.click(openKey);
  await t.need(applyKey);
  await t.until(() => t.ev(`!__t.all(${J(q(applyKey))}, ${J(SEL.sheet)})[0]?.disabled`)); // enabled once something is selected
  await t.click(applyKey);
  t.check(await t.until(async () => (await t.proj()) !== before), `${name}: Apply changed nothing`);
  return text;
}

async function undoRestores(t, before, what) {
  if (!(await t.appear('undo', {}, 1500))) return t.check(false, `${what}: no Undo is offered`);
  await t.click('undo');
  return t.check(await t.until(async () => (await t.proj()) === before), `${what}: Undo did not restore every plan`);
}

// Enter in the capture box, then the plans it created.
async function capture(t, text, { submits = 1 } = {}) {
  const before = await t.reminders();
  await t.type('captureInput', text);
  for (let i = 0; i < submits; i++) await t.key('Enter');
  await t.waitFor(`__t.reminders().length > ${before.length}`, `"${text}" to be saved`, 4000).catch(() => {});
  await sleep(500);
  return newOnes(before, await t.reminders());
}

flow('open-today', 'Day opens on Today; counts on screen are 0 today, 20 earlier, 2 on Tuesday', 'backlog22', async (t) => {
  await t.need('dayTitle');
  const title = await t.text('dayTitle');
  t.check(/today|sat/i.test(title) && /19/.test(title), `the Day title reads "${title}", expected today, Sat 19 Dec`);
  await t.need('selectedDate');
  const selected = (await t.attrs('selectedDate', ['data-selected-date', 'data-plan-date']))[0];
  t.check(selected === TODAY, `the selected date on a cold open is "${selected}", expected ${TODAY} (never All dates)`);
  await t.shows({ today: 0, earlier: 20, tuesday: 2 }, 'cold open');
});

flow('pick-date', 'Choosing a date keeps title, rows and counts consistent; Tuesday stays out of Today', 'backlog22', async (t) => {
  await t.reach('dateOption', { date: TUESDAY });
  await t.click('dateOption', { date: TUESDAY });
  const title = await t.text('dayTitle');
  t.check(/tue/i.test(title || '') && /22/.test(title || ''), `after choosing Tuesday the title reads "${title}"`);
  const rows = await t.attrs('anyRow', ['data-row-id']);
  t.check(J(rows.slice().sort()) === J(['b_tue_1', 'b_tue_2']), `Tuesday shows rows [${rows}] instead of its two plans, once each`);
  const selected = (await t.attrs('selectedDate', ['data-selected-date', 'data-plan-date']))[0];
  t.check(selected === TUESDAY, `selected date is "${selected}" after choosing Tuesday`);
  await t.reach('goToday');
  await t.click('goToday');
  const back = (await t.attrs('selectedDate', ['data-selected-date', 'data-plan-date']))[0];
  t.check(back === TODAY, `Back to Today selects "${back}"`);
  await t.shows({ today: 0, earlier: 20 }, 'back on Today');
});

flow('all-dates', 'All dates is a separate overview with totals by date that add up to all 22 plans', 'backlog22', async (t) => {
  await t.reach('allDates');
  await t.click('allDates');
  await t.need('allDateRow');
  // Each group states its own total; the totals and the rows under them must both add up to 22.
  const rows = await t.ev(`__t.all(${J(SEL.allDateRow)}).map((el) => [el.getAttribute('data-all-group'), __t.num(el.getAttribute('data-count') || __t.txt(el.querySelector('.pl-sec-count'))), el.querySelectorAll('[data-row-id]').length])`);
  const sum = rows.reduce((s, r) => s + r[1], 0);
  t.check(sum === 22, `All dates totals add up to ${sum}, expected 22`);
  t.check(rows.every((r) => r[1] === r[2]), `a group total differs from the rows listed under it: ${J(rows)}`);
  t.check(rows.some((r) => r[0] === TUESDAY && r[1] === 2), 'All dates must list Tue 22 Dec with 2 plans');
  const listed = await t.attrs('anyRow', ['data-row-id']);
  t.check(new Set(listed).size === 22 && listed.length === 22, `All dates lists ${listed.length} rows for ${new Set(listed).size} plans, expected each of the 22 once`);
  t.check(!/today/i.test((await t.text('dayTitle')) || ''), 'the overview must not be titled Today');
  await t.shows({ total: 22 }, 'All dates');
});

// Compact Review names the set in its accessible label. The empty-day lead
// keeps the full visible label. Require the count on the card as well.
async function checkEarlierAction(t, n) {
  await t.need('reviewEarlier');
  const label = await t.ev(`(() => { const el = __t.all(${J(SEL.reviewEarlier)})[0]; return [__t.txt(el), el.getAttribute('aria-label') || ''].join(' / '); })()`);
  const count = new RegExp('\\b' + n + '\\b');
  t.check(new RegExp('review ' + n + '( earlier)? plans', 'i').test(label),
    `the review action must name the ${n} earlier plans, got "${label}"`);
  const text = await t.text('earlierCard');
  t.check(count.test(text) && /earlier/i.test(text), `Earlier must show its count ${n}, got "${text}"`);
}

flow('day-order', 'Ready leads the agenda. Earlier is contextual and separately labelled from Verify', 'populated', async (t, fx, vp) => {
  await t.need('readyCard');
  await t.need('earlierCard');
  await t.need('period');
  const [ready, earlier, period] = [await t.rect('readyCard'), await t.rect('earlierCard'), await t.rect('period')];
  t.check(ready.y < period.y, 'ready decisions must precede ordinary scheduled work');
  if (vp === 'phone') t.check(ready.y < earlier.y && earlier.y < period.y, 'phone keeps Ready first and compact Earlier before periods');
  else t.check(earlier.x >= ready.x + ready.w && earlier.x >= period.x + period.w, 'on desktop Earlier belongs to the right of Ready and the agenda');
  await checkEarlierAction(t, 2);
  await checkEvidenceAction(t, 'p_ready_hold', /check transfer/i);
  await checkEvidenceAction(t, 'p_del_done', /review report/i);
});

flow('day-once', 'Every plan due today appears exactly once in Day', 'populated', async (t, fx) => {
  const rows = await t.attrs('anyRow', ['data-row-id']);
  for (const r of fx.state.reminders.filter((x) => bucket(x) === 'today')) {
    const n = rows.filter((id) => id === r.id).length;
    t.check(n === 1, `"${r.title}" appears ${n} times in Day`);
  }
});

flow('day-rows', 'Rows carry limited controls and a menu for contextual actions', 'populated', async (t) => {
  const v = { id: 'p_today_2' };
  await t.need('row', v);
  const controls = await t.count('rowControls', v);
  t.check(controls <= 4, `a row shows ${controls} controls; expected a checkbox, at most two actions and a menu`);
  await t.need('rowMenu', v);
  const before = await t.proj();
  await t.click('rowMenu', v);
  await t.need('menu');
  const menu = await t.text('menu');
  t.check(/move/i.test(menu) && /delete/i.test(menu), `the row menu reads "${menu}", expected Move and Delete among its actions`);
  await t.key('Escape');
  t.check(await t.gone('menu'), 'Escape must close the row menu');
  t.check((await t.proj()) === before, 'opening and closing the row menu must not change any plan');
});

flow('day-empty-review', 'An empty day offers review of all 20 earlier plans. Leave for later changes nothing', 'backlog22', async (t, fx, vp) => {
  await t.need('earlierCard');
  await checkEarlierAction(t, 20);
  t.check(/review 20 plans/i.test(await t.text('reviewEarlier')), 'the lead action must visibly name all 20 plans');
  const card = await t.rect('earlierCard');
  const btn = await t.rect('reviewEarlier');
  const dock = await t.rect('dock');
  if (vp === 'phone') {
    t.check(card.y <= FIRST_ACTION_MAX_TOP, `the review card starts at ${card.y}px, limit ${FIRST_ACTION_MAX_TOP}px`);
    t.check(btn && btn.y + btn.h <= (dock ? dock.y : VIEWPORTS.phone.height), 'the Review button must be fully usable without scrolling');
  }
  const tall = (await t.rects('period')).filter((r) => r.h > 64).length;
  t.check(tall === 0, `${tall} empty periods still take a full card each; they should collapse to an add line`);
  const before = await t.proj();
  await t.click('leaveEarlier');
  t.check((await t.proj()) === before, 'Leave for later must not park or reschedule anything');
  t.check(await t.has('reviewEarlier'), 'after Leave for later the review must stay reachable');
  await t.shows({ today: 0, earlier: 20, tuesday: 2 }, 'after Leave for later');
});

flow('day-no-context', 'With no Earlier or upcoming work, Day keeps one readable column on the shared left edge and an editable example', 'blank', async (t, fx, vp) => {
  if (vp === 'desktop') {
    const main = await t.rect('#pl-body');
    // Every page starts on the same left edge beside the rail, so a quiet day must not shift or stretch.
    const title = await t.rect('dayTitle');
    t.check(main.w <= SINGLE_COLUMN_MAX && title && Math.abs(main.x - title.x) <= 2, `the Day column is ${main.w}px wide at x=${main.x} under a title at x=${title && title.x}; expected one column of at most ${SINGLE_COLUMN_MAX}px on the title's edge`);
  }
  await t.need('[data-example-text]');
  const example = (await t.attrs('[data-example-text]', ['data-example-text']))[0];
  await t.click('[data-example-text]');
  t.check(example && await t.value('captureInput') === example && await t.ev("document.activeElement.id === 'capture-input'"),
    'the example must open as editable text in one tap');
  t.check((await t.reminders()).length === 0, 'the example must stay unsaved');
});

flow('day-context', 'Day shows the next prayer and an upcoming link alongside Earlier', 'backlog22', async (t, fx, vp) => {
  await t.need('upcoming', { date: TUESDAY });
  if (vp === 'desktop') {
    const earlier = await t.rect('earlierCard');
    const upcoming = await t.rect('upcoming', { date: TUESDAY });
    // With no other decision, Earlier is the lead. Populated Day and
    // today-responsive check that both contextual sets move right when useful.
    const context = await t.rect('#pl-context');
    t.check(earlier && context && earlier.x + earlier.w <= context.x && earlier.w <= SINGLE_COLUMN_MAX &&
      upcoming.x >= context.x && upcoming.x + upcoming.w <= context.x + context.w + 1,
      'empty desktop Day must lead with a readable Earlier column and keep Tuesday on the right');
  }
  await t.shows({ tuesday: 2 }, 'upcoming');
  if (await t.soft('nextPrayer')) {
    const prayer = await t.text('nextPrayer');
    t.check(/dohor|الظهر/i.test(prayer) && /11:36/.test(prayer), `next prayer reads "${prayer}", expected Dohor 11:36`);
  }
  await t.click('upcoming', { date: TUESDAY });
  const title = (await t.text('dayTitle')) || '';
  t.check(/tue/i.test(title) && /22/.test(title), `the upcoming link opened "${title}", expected Tue 22 Dec`);
  t.check(sameSet(new Set(await t.attrs('anyRow', ['data-row-id'])), ['b_tue_1', 'b_tue_2']), 'Tuesday must list its two plans and nothing else');
});

// The 22-plan scenario: review, preview, cancel, bring three forward, undo, reload.
async function earlierFlow(t, fx) {
  const start = tally(fx.state.reminders);
  const before = await t.proj();
  const beforeList = await t.reminders();
  const order = fx.state.reminders.filter((r) => bucket(r) === 'earlier').sort(byUrgencyThenAge).map((r) => r.id);
  await t.shows({ today: start.today, earlier: start.earlier, tuesday: start.tuesday }, 'at the start');
  await t.click('reviewEarlier');
  await t.need('reviewRow');
  const listed = await t.attrs('reviewRow', ['data-pick-id', 'data-row-id']);
  t.check(sameSet(listed, order), `the review lists ${listed.length} plans, expected exactly the ${order.length} earlier ones (holds, ideas and done excluded)`);
  t.check(J(listed) === J(order), 'the review list must be ordered by urgency, then oldest first');
  if (await t.soft('reviewSummary')) {
    const summary = await t.text('reviewSummary');
    t.check(/\d+\s*(m|min|h)\b/i.test(summary), `the review summary reads "${summary}", expected the destination and remaining minutes`);
  }
  const apply = async () => {
    const text = await previewThenApply(t, 'pullTop3', 'reviewApply', 'Pull top 3');
    if (text) t.check(/today/i.test(text), 'the Pull top 3 preview must name Today as the destination');
  };
  await apply();
  const after = await t.proj();
  const moved = changed(before, after);
  t.check(sameSet(moved, order.slice(0, 3)), `brought forward [${moved}], expected the three most urgent and oldest [${order.slice(0, 3)}]`);
  const now = tally(await t.reminders());
  t.check(now.today === start.today + 3 && now.earlier === start.earlier - 3 && now.tuesday === start.tuesday && now.total === start.total, `after bringing 3 forward: ${now.today} today, ${now.earlier} earlier, ${now.tuesday} Tuesday, ${now.total} in all`);
  await holdsIntact(t, fx, beforeList, 'Pull top 3');
  await t.shows({ today: start.today + 3, earlier: start.earlier - 3, tuesday: start.tuesday }, 'after bringing 3 forward');
  await undoRestores(t, before, 'Pull top 3');
  await t.reload();
  if ((await t.proj()) === before) {
    await t.shows({ today: start.today, earlier: start.earlier, tuesday: start.tuesday }, 'after undo and reload');
    await apply();
  }
  await t.reload();
  const kept = tally(await t.reminders());
  t.check(kept.today === start.today + 3 && kept.earlier === start.earlier - 3 && kept.total === start.total, `after reload: ${kept.today} today, ${kept.earlier} earlier, ${kept.total} in all`);
  await t.shows({ today: start.today + 3, earlier: start.earlier - 3, tuesday: start.tuesday }, 'after reload');
}
flow('earlier-22', 'The 22 plans reconcile before and after review, preview cancel, move, undo and reload', 'backlog22', earlierFlow);
flow('earlier-holds', 'Holds are never listed as earlier and keep their timers through review, move and undo', 'holds22', earlierFlow, { vps: ['phone'] });

flow('park-stale', 'Park stale previews its list, can be cancelled, leaves holds alone and can be undone', 'holds22', async (t, fx) => {
  const before = await t.proj();
  const beforeList = await t.reminders();
  const stale = fx.state.reminders.filter((r) => bucket(r) === 'earlier' && r.planDate <= day(-7)).map((r) => r.id);
  const text = await previewThenApply(t, 'parkStale', 'parkApply', 'Park stale');
  const parked = changed(before, await t.proj());
  const title = (id) => fx.state.reminders.find((r) => r.id === id).title;
  t.check(parked.length > 0 && parked.every((id) => stale.includes(id)), `parked [${parked}]; only earlier plans older than 7 days may be parked`);
  if (text) {
    t.check(text.includes(String(parked.length)), `the Park stale preview must state how many plans it parks (${parked.length})`);
    t.check(parked.every((id) => text.includes(title(id))), 'the Park stale preview must name every plan it parks');
  }
  // Older plans left alone on purpose (high priority, assigned, timed) must all be accounted for in
  // the preview: named, or covered by a stated "and N more". None may be skipped silently.
  const skipped = stale.filter((id) => !parked.includes(id));
  const named = skipped.filter((id) => text.includes(title(id))).length;
  const more = Number((/(\d+)\s+more\b/i.exec(text) || [])[1] || 0);
  t.check(named + more === skipped.length, `${skipped.length} older plans were left alone but the preview accounts for ${named + more} (${named} named${more ? `, and ${more} more` : ''})`);
  const now = tally(await t.reminders());
  t.check(now.total === tally(beforeList).total && now.done === 0 && now.deleted === 0, 'parking must not complete, delete or lose a plan');
  await holdsIntact(t, fx, beforeList, 'Park stale');
  await undoRestores(t, before, 'Park stale');
}, { vps: ['phone'] });

flow('smart-balance', 'Smart Balance previews, can be cancelled, and never moves high priority, pinned, timed or held plans', 'overload', async (t, fx) => {
  const before = await t.proj();
  const beforeList = await t.reminders();
  const was = byId(beforeList);
  const text = await previewThenApply(t, 'smartBalance', 'balanceApply', 'Smart Balance');
  const now = byId(await t.reminders());
  const moved = changed(before, await t.proj());
  for (const id of fx.protected) {
    const keepsDate = id === 'o_ready' || now.get(id).planDate === was.get(id).planDate; // a matured hold may be shown under Today
    t.check(keepsDate && timers(now.get(id)) === timers(was.get(id)) && now.get(id).daySlot === was.get(id).daySlot, `Smart Balance moved or changed protected plan ${id} (${was.get(id).title})`);
  }
  const movedAway = moved.filter((id) => !fx.protected.includes(id) && now.get(id).planDate !== was.get(id).planDate);
  t.check(movedAway.length > 0 && movedAway.every((id) => id.startsWith('o_free_')), `Smart Balance rescheduled [${movedAway}], expected only unpinned P2/P3 plans from today`);
  const after = tally([...now.values()]);
  t.check(after.total === tally(beforeList).total, 'Smart Balance must not lose a plan');
  t.check(after.todayMin <= BUDGET_MIN, `today still carries ${after.todayMin} min after Smart Balance (budget ${BUDGET_MIN})`);
  if (text) {
    t.check(movedAway.every((id) => text.includes(was.get(id).title)), 'the Smart Balance preview must name every plan it moves');
    t.check(/sign bank facility letter|protected|kept|excluded/i.test(text), 'the Smart Balance preview must list what it leaves alone');
  }
  await undoRestores(t, before, 'Smart Balance');
});

// Opens Move for one row. Returns false when the build moved the plan directly (old Tmrw chip).
async function openMove(t, v) {
  if (await t.has('rowMove', v)) await t.click('rowMove', v);
  else if (await t.has('rowMenu', v)) {
    await t.click('rowMenu', v);
    await t.click('menuMove');
  } else if (await t.has('legacyTomorrow', v)) {
    await t.click('legacyTomorrow', v);
    return false;
  } else throw new Pending('rowMove');
  return true;
}

flow('sheet-actions-fit', 'Every action at the foot of New plan and Plan details stays inside the sheet at a full touch size', 'populated', async (t) => {
  const outside = async (name) => {
    const bad = await t.ev(`(() => {
      const box = document.querySelector('#sheet-dialog').getBoundingClientRect();
      const all = [...document.querySelectorAll('#sheet-dialog .np-footer button')].filter((b) => b.getClientRects().length);
      if (all.length < 3) return ['only ' + all.length + ' actions'];
      return all.filter((b) => { const r = b.getBoundingClientRect(); return r.left < box.left || r.right > Math.min(box.right, innerWidth) + 0.5 || r.bottom > innerHeight + 0.5 || r.height < 43.5 || b.scrollWidth > b.clientWidth + 1; })
        .map((b) => b.textContent.trim() + ' ' + Math.round(b.getBoundingClientRect().right) + ' of ' + Math.round(box.right));
    })()`);
    t.check(bad.length === 0, `${name}: ${bad.join(', ')} outside the sheet or cut`);
  };
  await t.click('rowOpen', { id: 'p_today_2' });
  await t.need('detailSave');
  await t.need('#wb-day-slot');
  await outside('Plan details');
  await t.closeSheet();
  await t.ev("(() => { const i = document.getElementById('capture-input'); i.focus(); i.value = 'Call Karim tomorrow'; i.dispatchEvent(new Event('input', { bubbles: true })); })()");
  await sleep(300);
  await t.ev("document.getElementById('btn-draft-details').click()");
  await t.need('newPlanTitle');
  await t.need('#np-plan-date');
  t.check(!(await t.has('#np-day-slot')), 'New plan should omit the prayer window');
  await outside('New plan');
  await t.closeSheet();
}, { vps: ['phone', 'desktop', 'narrow'] });

flow('look-states', 'Each state keeps a look of its own: done steps, moved rows, impossible dates, recording, a full day, a checked plan', 'populated', async (t) => {
  // css/ledger.css outranks the whole lower layer, so a state that is not repeated there silently disappears.
  const states = `(() => {
    const host = document.createElement('div');
    document.getElementById('cmd-stage').append(host);
    const make = (html, pick) => { const d = document.createElement('div'); d.innerHTML = html; host.append(d); return d.querySelector(pick); };
    const look = (e, props) => props.map((p) => getComputedStyle(e)[p]).join(' | ');
    const cases = [
      ['done step', (on) => ['<div class="checklist-step-row ' + (on ? 'done' : '') + '"><b class="checklist-step-check"></b></div>', 'b'], ['backgroundColor']],
      ['moved row', (on) => ['<div class="pl-row ' + (on ? 'is-flash' : '') + '"></div>', '.pl-row'], ['backgroundColor']],
      ['impossible date', (on) => ['<div class="capture-input-shell"><textarea class="capture-input" ' + (on ? 'aria-invalid="true"' : '') + '></textarea></div>', '.capture-input-shell'], ['boxShadow']],
      ['recording', (on) => ['<button class="capture-mic-btn ' + (on ? 'is-recording' : '') + '"></button>', 'button'], ['color']],
      ['day over 4h', (on) => ['<div class="pl-week-day ' + (on ? 'is-over' : '') + '"><span class="pl-wd-bar"><i></i></span></div>', 'i'], ['backgroundColor']],
      ['day a plan is dragged onto', (on) => ['<div class="pl-week-day ' + (on ? 'is-drop' : '') + '" aria-selected="true"></div>', '.pl-week-day'], ['backgroundColor', 'boxShadow']],
      ['full day a plan is dragged onto', (on) => ['<div class="pl-week-day ' + (on ? 'is-drop-over' : 'is-drop') + '" aria-selected="true"></div>', '.pl-week-day'], ['backgroundColor', 'boxShadow']],
      ['over tag', (on) => ['<span class="pl-tag ' + (on ? 'warn' : '') + '"></span>', '.pl-tag'], ['backgroundColor']],
      ['checked plan', (on) => ['<button class="pl-check" aria-checked="' + on + '"><span class="pl-check-ring"></span></button>', '.pl-check-ring'], ['backgroundColor', 'boxShadow']],
      ['chosen habit', (on) => ['<div class="sc-seg"><button class="sc-seg-btn is-gain-full ' + (on ? 'is-on' : '') + '"></button></div>', 'button'], ['backgroundColor']]
    ];
    const lost = cases.filter(([, html, props]) => look(make(...html(true)), props) === look(make(...html(false)), props)).map(([name]) => name);
    const tick = getComputedStyle(make('<div class="checklist-step-row done"><b class="checklist-step-check"></b></div>', 'b'));
    if (tick.color === tick.backgroundColor) lost.push('tick on a done step');
    host.remove();
    return lost;
  })()`;
  for (const theme of ['light', 'dark']) {
    await t.ev(`document.documentElement.setAttribute('data-theme', '${theme}')`);
    const same = await t.ev(states);
    t.check(same.length === 0, `${theme}: these states look the same as their resting state: ${same.join(', ')}`);
  }
}, { vps: ['phone', 'desktop'] });

flow('week-phone-height', 'On the phone each day of Week is one line', 'populated', async (t) => {
  await t.click('lens', { mode: 'week' });
  await t.need('weekDay');
  const tall = await t.ev("[...document.querySelectorAll('.pl-week-day')].map((e) => Math.round(e.getBoundingClientRect().height))");
  t.check(tall.length === 7 && Math.max(...tall) <= 60, `day rows are ${tall.join(', ')}px tall, expected at most 60`);
}, { vps: ['phone'] });

flow('tasks-title-stays', 'Choosing what shows as next from Tasks keeps the Tasks title and Done history on screen', 'populated', async (t) => {
  await t.tab('tasks');
  await t.click('rowMenu', { id: 'p_today_2' });
  await t.click('[role="menu"] [data-act="pick-next"]');
  await sleep(200);
  const title = await t.ev("(() => { const h = document.querySelector('.tk-title'); return h && h.getClientRects().length ? h.textContent.trim() : ''; })()");
  t.check(title === 'Tasks' && await t.has('taskDone'), `after the choice the title reads "${title}"`);
}, { vps: ['phone', 'desktop'] });

flow('score-check-in', 'Score hides prayer times, explains choices and follows the selected day', 'populated', async (t, fx, vp) => {
  const prayerVisible = () => t.ev("document.getElementById('btn-prayer-hud').getClientRects().length > 0");
  await t.tab('score');
  t.check(!(await prayerVisible()), 'prayer countdown on Score');
  t.check(await t.ev(`(() => {
    const rows = __t.all('#view-score .sc-habit');
    const icons = rows.map(row => row.querySelector('svg'));
    return rows.length === 10 && rows.every(row => __t.shown(row.querySelector('.sc-habit-name'))) &&
      icons.every(icon => __t.shown(icon) && icon.getBBox().width > 0 && icon.getBBox().height > 0) &&
      new Set(icons.map(icon => icon.innerHTML)).size === 10;
  })()`), 'expected ten visible habit labels with distinct inline icons');
  t.check(await t.ev("['top-badge-prayers', 'dock-badge-prayers'].every(id => document.getElementById(id).hidden)"), 'prayer time badge on Score');
  await t.click('#sc-guide-toggle');
  t.check(await t.ev("document.querySelector('.sc-guide p').getClientRects().length > 0"), 'guide did not open');
  await t.click('#sc-guide-toggle');
  const ring = () => t.ev("document.querySelector('.sc-fig').style.getPropertyValue('--score')");
  t.check(await ring() === '85%', 'today ring');
  await t.click(`[data-score-date="${day(-1)}"]`);
  t.check(await ring() === '50%', 'previous ring');
  await t.click('#btn-score-today');
  t.check(await ring() === '85%', 'back to today');
  await t.tab('planning');
  if (vp === 'desktop') t.check(await prayerVisible(), 'Planning lost its countdown');
}, { vps: ['desktop', 'phone', 'narrow', 'zoom'] });

// Beirut Dohor is 11:36 in the Dec 19 reference. Exercise the live 20-minute badge window.
flow('score-imminent', 'Imminent prayer badges disappear only on Score and return on Planning', 'populated', async (t, fx, vp) => {
  const badge = vp === 'desktop' ? '#top-badge-prayers' : '#dock-badge-prayers';
  const imminent = () => t.ev(`__t.shown(document.querySelector(${J(badge)})) && __t.txt(document.querySelector(${J(badge)})).includes('11:36')`);
  t.check(await imminent(), 'Planning must first show 11:36 on ' + badge);
  await t.tab('score');
  t.check(!await t.has('#btn-prayer-hud, #dock-badge-prayers, #top-badge-prayers'), 'imminent prayer time visible on Score');
  t.check(await t.ev("['top-badge-prayers','dock-badge-prayers'].every(id => document.getElementById(id).hidden)"), 'both Score badges must be hidden');
  await t.tab('planning');
  t.check(await imminent(), '11:36 was not restored on ' + badge);
  if (vp === 'desktop') t.check(await t.has('#btn-prayer-hud.imminent'), 'Planning lost the imminent countdown');
}, { page: { now: NOW + 86 * 60000 } });

// Observe the actual writes as well as the resulting ledger. A transient write
// followed by a rollback must also fail. Each flow owns a fresh browser context.
async function watchScoreStorage(t) {
  await t.ev(`(() => {
    const original = localStorage.getItem('theo_command_state_v1');
    const writes = [];
    for (const op of ['setItem', 'removeItem', 'clear']) {
      const run = Storage.prototype[op];
      Storage.prototype[op] = function (...args) {
        if (this === localStorage && (op === 'clear' || /theo_command_state_v1|score|close_draft/.test(args[0]))) writes.push(op + ' ' + args[0]);
        return run.apply(this, args);
      };
    }
    window.__scoreWrites = () => ({ writes, unchanged: localStorage.getItem('theo_command_state_v1') === original });
  })()`);
  return async () => {
    const { writes, unchanged } = await t.ev('__scoreWrites()');
    t.check(unchanged && !writes.length, 'browsing changed the ledger or wrote to storage: ' + J(writes));
  };
}

const selectedScore = '.sc-week .sc-day[aria-pressed="true"]';
const scoreDate = async (t) => (await t.attrs(selectedScore, ['data-score-date']))[0];
async function checkScoreFocus(t, date) {
  const info = await t.ev(`(() => {
    const cells = __t.all('${selectedScore}');
    const b = cells[0], r = b?.getBoundingClientRect(), s = b?.closest('.sc-week').getBoundingClientRect();
    return { dates: cells.map(el => el.dataset.scoreDate), focused: document.activeElement === b,
      visible: !!b && r.left >= s.left - 1 && r.right <= s.right + 1 && s.left >= -1 && s.right <= innerWidth + 1 };
  })()`);
  t.check(info.visible && info.focused && J(info.dates) === J([date]), `expected focus on visible ${date}, got ${J(info)}`);
}

flow('score-history', 'The day strip extends past its first seven days, including gaps, and stops at today', 'populated', async (t) => {
  await t.tab('score');
  const strip = '.sc-week .sc-day[data-score-date]';
  const prev = 'button[data-score-step="-1"]';
  const next = 'button[data-score-step="1"]';
  const dates = () => t.attrs(strip, ['data-score-date']);
  const selected = () => t.attrs(strip + ':is([aria-pressed="true"],[aria-selected="true"],.is-on)', ['data-score-date']);
  const disabled = () => t.has(next + ':is(:disabled,[aria-disabled="true"])');
  const checkStorage = await watchScoreStorage(t);
  t.check(await disabled(), 'next day must be present and disabled at today');
  t.check(!(await dates()).some((iso) => iso > TODAY), 'strip offers a future day');
  await t.click(`[data-score-date="${day(-6)}"]`);
  const span = await dates();
  if (!t.check(await t.has(prev), `cannot step back to ${day(-7)} from ${await selected()}: no previous button, strip has ${span.length} dates (${span[0]} to ${span.at(-1)})`)) return;
  await t.click(prev);
  const older = day(-7);
  await t.until(async () => J(await selected()) === J([older]));
  t.check(J(await selected()) === J([older]), `stepping past the original week selected ${await selected()}, expected ${older}`);
  await checkScoreFocus(t, older);
  const cell = `${strip}[data-score-date="${older}"]`;
  const text = await t.text(cell) || '';
  t.check(/\bSat/i.test(text) && /\b12\b/.test(text) && !/\d\s*%/.test(text), `unrecorded Saturday Dec 12 reads "${text}"`);
  t.check(await t.has(next) && !(await disabled()), 'next day unavailable in history');
  await t.click(next);
  t.check(J(await selected()) === J([day(-6)]), 'next must move exactly one calendar day across a gap');
  await t.click('#btn-score-today');
  t.check(J(await selected()) === J([TODAY]) && await disabled(), 'Today must return to the end of the strip');
  await checkStorage();
}, { vps: ['narrow', 'laptop'] });

async function touchScore(t, x, y, dx = 0, dy = 0) {
  const touch = (type, n) => t.S('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: x + dx * n / 6, y: y + dy * n / 6 }]
  });
  await touch('touchStart', 0);
  if (dx || dy) {
    for (let i = 1; i <= 6; i++) {
      await touch('touchMove', i);
      await sleep(35);
    }
    await sleep(100);
  }
  await touch('touchEnd');
}

async function checkVisibleWeek(t, end) {
  const info = await t.ev(`(() => {
    const strip = document.querySelector('.sc-week'), box = strip.getBoundingClientRect();
    const visible = [...strip.children].filter(b => {
      const r = b.getBoundingClientRect();
      return r.right > box.left + 1 && r.left < box.right - 1;
    });
    const bad = visible.filter(b => {
      const r = b.getBoundingClientRect();
      return r.left < box.left - 1 || r.right > box.right + 1 || r.height < 44 ||
        (innerWidth >= 360 && innerWidth < 744 && r.width < 43.9) ||
        [...b.children].some(c => {
          const x = c.getBoundingClientRect();
          return x.left < r.left - 1 || x.right > r.right + 1 || x.bottom > r.bottom + 1;
        });
    });
    return { width: innerWidth, cell: visible[0]?.getBoundingClientRect().width,
      dates: visible.map(b => b.dataset.scoreDate), clipped: bad.length,
      overflow: document.documentElement.scrollWidth > innerWidth };
  })()`);
  const first = end == null ? Date.parse(info.dates[0]) : Date.parse(end) - 6 * 86400000;
  const expected = Array.from({ length: 7 }, (_, i) => new Date(first + i * 86400000).toISOString().slice(0, 10));
  t.check(!info.clipped && !info.overflow && J(info.dates) === J(expected), 'expected seven complete dates ' + J(info));
}

flow('score-week', 'Seven full dates fit at rest across sizes and themes', 'scoreWeek', async (t) => {
  await t.tab('score');
  const checkStorage = await watchScoreStorage(t);
  t.check(await t.text(selectedScore + ' .sc-day-val') === '100%' && !await t.has('.sc-day-bar'), 'expected text scores without bars');
  for (const width of [390, 320, 360, 375, 430, 744, 820, 1024, 1440]) {
    await t.S('Emulation.setDeviceMetricsOverride', { width, height: 844, deviceScaleFactor: 1, mobile: width < 981 });
    for (const theme of THEMES) {
      await t.ev(`document.documentElement.setAttribute('data-theme', '${theme}')`);
      for (const scale of ['100%', '120%']) {
        await t.ev(`document.documentElement.style.fontSize = '${scale}'`);
        await sleep(150);
        await checkVisibleWeek(t, TODAY);
      }
    }
  }
  await t.ev("document.querySelector('.sc-day.is-on').focus({preventScroll:true})");
  for (const key of ['PageUp', 'PageUp', 'PageUp']) await t.key(key);
  await checkVisibleWeek(t);
  await checkScoreFocus(t, day(-21));
  t.check(await t.ev("getComputedStyle(document.activeElement).outlineStyle !== 'none'"), 'missing keyboard outline');
  await checkStorage();
}, { vps: ['phone'] });

flow('score-resize', 'Rotation and resizing keep the selected date visible without changing history', 'populated', async (t) => {
  await t.tab('score');
  const scores = () => t.ev("JSON.parse(localStorage.getItem('theo_command_state_v1')).dailyScores || {}");
  await t.ev(`document.querySelector('${selectedScore}').focus({preventScroll:true})`);
  const resize = (width, height) => t.S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 2, mobile: true });
  for (const offset of [0, -20]) {
    const checkStorage = await watchScoreStorage(t);
    if (offset) for (const key of ['PageUp', 'PageUp', 'PageUp', 'ArrowRight']) await t.key(key);
    for (const [width, height] of [[844, 390], [390, 844], [844, 390], [1440, 900]]) {
      await resize(width, height);
      await sleep(350);
      await checkScoreFocus(t, day(offset));
    }
    for (let width = 1427; width >= 1180; width -= 13) {
      await resize(width, 900);
      await sleep(25);
    }
    await sleep(600);
    await checkScoreFocus(t, day(offset));
    await checkStorage();
    // The existing sync handler re-saves the current and legacy ledgers.
    // Check the actual scores across that event separately from browsing.
    const preSync = await scores();
    await t.ev("window.dispatchEvent(new StorageEvent('storage', { key: 'theo_command_state_v1', storageArea: localStorage }))");
    await sleep(350);
    await checkScoreFocus(t, day(offset));
    t.check(!await t.has('.sc-week[aria-busy]'), 'history still busy after resize');
    t.check(J(await scores()) === J(preSync), 'a sync refresh after resize changed saved scores');
  }
  const before = await scores();
  await t.click('[data-set-habit="do:wake:full"]');
  const after = await scores();
  t.check(after[day(-20)]?.dos?.wake === 'full', 'post-resize edit missed the selected day');
  delete before[day(-20)];
  delete after[day(-20)];
  t.check(J(before) === J(after), 'post-resize edit changed a different day');
}, { vps: ['narrow'] });

flow('score-keys', 'Keyboard navigation keeps focus, stops at today and survives leaving Score and coming back', 'populated', async (t) => {
  await t.tab('score');
  const checkStorage = await watchScoreStorage(t);
  await t.ev(`document.querySelector('${selectedScore}').focus({preventScroll:true})`);
  for (const [key, offset] of [['ArrowRight', 0], ['ArrowLeft', -1], ['PageUp', -8], ['ArrowRight', -7], ['PageDown', 0]]) {
    await t.key(key);
    await checkScoreFocus(t, day(offset));
  }
  // A burst across the original buffer must neither lose steps nor grow the DOM indefinitely.
  for (let i = 0; i < 5; i++) {
    for (const type of ['keyDown', 'keyUp']) await t.S('Input.dispatchKeyEvent', { type, key: 'PageUp', code: 'PageUp', windowsVirtualKeyCode: VK.PageUp });
  }
  await sleep(350);
  await checkScoreFocus(t, day(-35));
  const buffered = await t.count('.sc-week .sc-day');
  await t.key('PageUp');
  await checkScoreFocus(t, day(-42));
  t.check(await t.count('.sc-week .sc-day') <= buffered, 'strip keeps growing as older history loads');
  await t.tab('tasks');
  await t.tab('score');
  t.check(await scoreDate(t) === day(-42), 'switching tabs changed the day being inspected');
  await t.ev(`document.querySelector('${selectedScore}').focus({preventScroll:true})`);
  await t.key('End');
  await checkScoreFocus(t, TODAY);
  await checkStorage();
}, { vps: ['laptop'] });

flow('score-gesture', 'A tap keeps its position, horizontal gestures settle once without stale edits, and vertical scroll stays free', 'populated', async (t, fx, vp) => {
  const phone = vp === 'narrow';
  if (phone) await t.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  else await t.S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
  await t.tab('score');
  const checkStorage = await watchScoreStorage(t);
  const stageY = () => t.ev("document.getElementById('cmd-stage').scrollTop");
  const startY = await stageY();
  const prev = `.sc-day[data-score-date="${day(-1)}"]`;
  const r = await t.rect(prev);
  const x = r.x + r.w / 2, y = r.y + r.h / 2;
  if (phone) await touchScore(t, x, y);
  else for (const type of ['mousePressed', 'mouseReleased']) await t.S('Input.dispatchMouseEvent', { type, x, y, button: 'left', clickCount: 1 });
  await t.until(async () => await scoreDate(t) === day(-1));
  await checkScoreFocus(t, day(-1));
  t.check(Math.abs((await t.rect(prev)).x - r.x) <= 2, 'tapped date jumped horizontally');
  const box = await t.rect('.sc-week');
  const left = box.x + box.w * 0.24, mid = box.y + box.h / 2;
  const distance = Math.round(box.w * 0.48);
  // Hit the habit while the old day is still displayed. Track the calendar cell
  // under the selected slot before the strip is redrawn for the settled day.
  await t.ev(`(() => {
    const strip = document.querySelector('.sc-week');
    const b = strip.querySelector('[aria-pressed="true"]').getBoundingClientRect();
    window.__scoreGesture = { attempted: false };
    strip.addEventListener('scroll', () => {
      const cell = document.elementFromPoint(b.left + b.width / 2, b.top + b.height / 2)?.closest('[data-score-date]');
      if (cell) __scoreGesture.target = cell.dataset.scoreDate;
      if (!__scoreGesture.attempted) {
        __scoreGesture.attempted = true;
        document.querySelector('[data-set-habit="do:skills:full"]').click();
      }
    });
  })()`);
  if (phone) await touchScore(t, left, mid, distance);
  else await t.S('Input.dispatchMouseEvent', { type: 'mouseWheel', x: left, y: mid, deltaX: -distance, deltaY: 0 });
  await t.until(async () => (await scoreDate(t)) < day(-1) && !await t.has('.sc-week[aria-busy="true"]'), 4000);
  const settled = await scoreDate(t);
  const gesture = await t.ev('__scoreGesture');
  t.check(gesture.attempted && settled < day(-1) && settled === gesture.target, `gesture landed on ${settled}, expected earlier date under pointer: ${J(gesture)}`);
  await sleep(400);
  await checkScoreFocus(t, settled);
  await checkVisibleWeek(t);
  t.check(Math.abs(await stageY() - startY) <= 2, 'horizontal navigation moved the page vertically');
  if (phone) {
    for (const dir of [1, 1, 1, -1, -1, -1, -1, -1]) {
      const before = await scoreDate(t);
      if (dir < 0 && before === day(-1)) break;
      await touchScore(t, dir > 0 ? left : left + distance, mid, dir * distance);
      await t.until(async () => await scoreDate(t) !== before && !await t.has('.sc-week[aria-busy]'), 2500);
      await checkVisibleWeek(t);
      if (dir > 0) t.check(await scoreDate(t) < before, 'swipe back did not move to an earlier week');
    }
    await checkVisibleWeek(t, TODAY);
    for (const date of [day(-6), TODAY]) {
      const edge = await t.rect('[data-score-date="' + date + '"]');
      await touchScore(t, edge.x + edge.w / 2, mid);
      t.check(await t.until(async () => await scoreDate(t) === date), 'edge tap missed ' + date);
    }
    await touchScore(t, left, mid, 0, -100);
    t.check(await t.until(async () => await stageY() > startY + 10), 'a vertical swipe over history did not scroll the page');
    t.check(await scoreDate(t) === TODAY, 'vertical scrolling changed the selected date');
  }
  await checkStorage();
}, { vps: ['narrow', 'laptop'] });

flow('score-gesture-refresh', 'Storage refresh during a swipe and after lift preserves the scrolling strip until settlement and refreshes the selected score', 'populated', async (t) => {
  await t.S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 1 });
  await t.tab('score');
  const box = await t.rect('.sc-week');
  // Run the second refresh on the page clock, independent of CDP round-trip time.
  function installRefresh() {
    const strip = document.querySelector('.sc-week');
    const selected = strip.querySelector('[aria-pressed="true"]');
    const slot = selected.getBoundingClientRect();
    const key = 'theo_command_state_v1';
    const dates = [...strip.querySelectorAll('[data-score-date]')].map(b => b.dataset.scoreDate).slice(-13, -1);
    const probe = window.__refreshProbe = { events: [], target: null, stale: false };
    const read = () => JSON.parse(localStorage.getItem(key)).dailyScores;
    const original = read()[selected.dataset.scoreDate].updatedAt;
    function checkEdits() {
      const days = read();
      if (days[selected.dataset.scoreDate]?.updatedAt !== original || Object.values(days).some(d => d.dos?.skills === 'full')) probe.stale = true;
    }
    function refresh(phase) {
      const oldValue = localStorage.getItem(key);
      const ledger = JSON.parse(oldValue);
      ledger.updatedAt = Date.now();
      // Each possible landing day scores 60 on move, 65 after lift and 70 at rest.
      const dos = { wake: 'full', work: phase === 'move' ? 'none' : phase === 'lift' ? 'half' : 'full' };
      for (const date of dates) ledger.dailyScores[date] = { date, dos, donts: {}, updatedAt: ledger.updatedAt };
      const newValue = JSON.stringify(ledger);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
      if (phase === 'rest') return;
      probe.events.push({ phase, same: strip === document.querySelector('.sc-week'), busy: strip.hasAttribute('aria-busy') });
      document.querySelector('[data-set-habit="do:skills:full"]').click();
      checkEdits();
    }
    strip.addEventListener('scroll', () => {
      const hit = document.elementFromPoint(slot.left + slot.width / 2, slot.top + slot.height / 2);
      const cell = hit?.closest('[data-score-date]');
      if (cell && strip.contains(cell)) probe.target = cell.dataset.scoreDate;
    });
    strip.addEventListener('touchend', () => setTimeout(() => refresh('lift'), 40), { once: true, passive: true });
    window.__refreshScore = refresh;
    window.__checkScoreEdits = checkEdits;
  }
  await t.ev(`(${installRefresh})()`);
  const touch = (type, i) => t.S('Input.dispatchTouchEvent', {
    type, touchPoints: type === 'touchEnd' ? [] : [{ x: box.x + box.w * (0.24 + i * 0.08), y: box.y + box.h / 2 }]
  });
  await touch('touchStart', 0);
  for (let i = 1; i <= 6; i++) {
    await touch('touchMove', i);
    await sleep(35);
    if (i === 3) await t.ev("__refreshScore('move')");
  }
  await sleep(100);
  await touch('touchEnd');
  await t.until(async () => (await scoreDate(t)) < TODAY && !await t.has('.sc-week[aria-busy="true"]'), 4000);
  await sleep(300);
  const probe = await t.ev('(__checkScoreEdits(), __refreshProbe)');
  t.check(probe.events.map(e => e.phase).join() === 'move,lift' && probe.events.every(e => e.same && e.busy),
    'refresh interrupted the original scrolling node before settlement: ' + J(probe.events));
  t.check(!probe.stale, 'a habit was saved on a stale day during refresh');
  const settled = await scoreDate(t);
  t.check(settled < TODAY && settled === probe.target, `expected earlier day under the selected slot ${probe.target}, got ${settled}`);
  await checkScoreFocus(t, settled);
  t.check(/\b65\s*%/.test(await t.text('.sc-hero .sc-total')) && /\b65\s*%/.test(await t.text('.sc-weekbox .pl-sec-meta')),
    'the settled score and average did not include the post-lift refresh');
  const left = () => t.ev("document.querySelector('.sc-week').scrollLeft");
  const before = await left();
  await t.ev("__refreshScore('rest')");
  t.check(await t.until(async () => /\b70\s*%/.test(await t.text('.sc-hero .sc-total'))), 'resting refresh did not update the score');
  await sleep(300);
  t.check(await scoreDate(t) === settled && Math.abs(await left() - before) <= 1, 'refresh at rest changed the day or scrollLeft');
  // A cancelled drag can return to exactly its origin with a refresh pending.
  await t.ev(`(() => {
    const strip = document.querySelector('.sc-week');
    strip.dispatchEvent(new TouchEvent('touchstart', { touches: [new Touch({ identifier: 1, target: strip })] }));
    const origin = strip.scrollLeft;
    strip.scrollLeft -= 90;
    __refreshScore('move');
    strip.scrollLeft = origin;
    strip.dispatchEvent(new TouchEvent('touchcancel'));
  })()`);
  await sleep(600);
  t.check(await scoreDate(t) === settled && /\b60\s*%/.test(await t.text('.sc-hero .sc-total')) && !await t.has('.sc-week[aria-busy]'),
    'a cancelled drag lost a pending refresh or changed the date');
}, { vps: ['narrow'] });

flow('prayer-sun-zone', 'The sun on the Prayers curve follows the chosen city, not this device', 'populated', async (t) => {
  await t.tab('prayers');
  await t.ev("document.querySelector('[data-prayer-preset=\"london\"]').click()");
  await sleep(300);
  const [sun, page] = await t.ev("[document.querySelector('.pr-sky').dataset.now, document.querySelector('.pr-head .tk-sub .tabular').textContent.trim()]");
  t.check(sun === page && /^08:/.test(sun), `with London chosen at 10:00 in Beirut the sun is drawn at ${sun} and the page says ${page}`);
}, { vps: ['phone'] });

flow('row-move', 'Moving a plan takes at most three actions from its row, says where it went and can be undone', 'populated', async (t) => {
  const v = { id: 'p_today_2' };
  const before = await t.proj();
  await t.need('row', v);
  t.actions = 0;
  if (await openMove(t, v)) {
    await t.click('moveOption', { date: TOMORROW });
    if (await t.appear('moveApply', {}, 500)) await t.click('moveApply');
  }
  t.check(t.actions <= 3, `the move took ${t.actions} actions, limit 3`);
  const note = await t.feedback();
  const now = byId(await t.reminders());
  t.check(now.get(v.id).planDate === TOMORROW, `the plan is dated "${now.get(v.id).planDate}", expected ${TOMORROW}`);
  t.check(J(changed(before, await t.proj())) === J([v.id]), 'only the moved plan may change');
  t.check(/tomorrow|sun|20 dec/i.test(note), `feedback after the move reads "${note}", expected the destination`);
  t.check((await t.count('row', v)) === 0, 'the moved plan must leave Today');
  await t.shows({ today: 3 }, 'after the move');
  await undoRestores(t, before, 'Move');
});

flow('move-overbook', 'Move previews the new load and warns before overbooking a day', 'overload', async (t) => {
  const before = await t.proj();
  await t.reach('dateOption', { date: TUESDAY });
  await t.click('dateOption', { date: TUESDAY });
  const v = { id: 'o_tue_1' };
  await t.need('row', v);
  if (!(await openMove(t, v))) throw new Pending('rowMove');
  await t.click('moveOption', { date: TODAY });
  await t.need('moveWarning');
  const warning = await t.text('moveWarning');
  t.check(/over|4h|budget|full/i.test(warning), `the overbooking warning reads "${warning}"`);
  t.check((await t.proj()) === before, 'choosing a destination must not move the plan before it is confirmed');
  await t.closeSheet();
  t.check((await t.proj()) === before, 'closing Move must leave the plan where it was');
}, { vps: ['phone'] });

flow('capture-enter', 'A plain title saves with one Enter, for today, with no alarm, and appears once', 'backlog22', async (t, fx, vp) => {
  const before = await t.reminders();
  await t.type('captureInput', 'Check cement stock');
  await t.need('chipDate');
  t.check(!(await t.has('chipSlot')), 'A plain title should omit the prayer window');
  await t.shoot(path.join(OUT, 'new-plan-' + vp + '.png'));
  await t.key('Enter');
  await t.waitFor(`__t.reminders().length > ${before.length}`, 'plain title to save', 4000);
  await sleep(500);
  const made = newOnes(before, await t.reminders());
  t.check(made.length === 1, `one Enter created ${made.length} plans, expected 1`);
  const r = made[0];
  if (!r) return;
  t.check(r.title === 'Check cement stock' && r.planDate === TODAY, `saved as "${r.title}" on ${r.planDate}, expected today`);
  t.check(!r.hasAlarm && !Number(r.dueAt) && !Number(r.matureAt) && (r.kind || 'task') === 'task', 'a plain plan must not get an alarm, timer or hold');
  t.check((await t.count('row', { id: r.id })) === 1, 'the new plan must appear exactly once in Day');
  t.check((await t.value('captureInput')) === '', 'the capture box must clear after saving');
  await t.shows({ today: 1, earlier: 20, tuesday: 2 }, 'after capture');
});

flow('capture-parsed', '"Call Karim tomorrow after Dohor" keeps the time anchor without a separate window control; nothing is sent', 'populated', async (t) => {
  const before = await t.proj();
  const beforeList = await t.reminders();
  await t.type('captureInput', 'Call Karim tomorrow after Dohor');
  await t.need('capturePreview');
  const parsed = await t.until(async () => { const p = (await t.text('capturePreview')) || ''; return /karim/i.test(p) && /tomorrow|sun|20 dec/i.test(p) && /afternoon|dohor/i.test(p); }, 3000);
  t.check(parsed, `the preview reads "${await t.text('capturePreview')}", expected Karim, tomorrow and after Dohor`);
  t.check((await t.proj()) === before, 'parsing must not save anything');
  t.check(!(await t.has('chipSlot')), 'Capture should omit the prayer window');
  for (const chip of ['chipDate', 'chipPerson']) await t.soft(chip); // each must be an editable control
  await t.key('Enter');
  await sleep(700);
  const made = newOnes(beforeList, await t.reminders());
  t.check(made.length === 1, `saving created ${made.length} plans, expected 1`);
  const r = made[0];
  if (r) {
    t.check(r.planDate === TOMORROW && r.daySlot === 'afternoon' && r.assigneeName === 'Karim', `saved for ${r.planDate}, ${r.daySlot}, ${r.assigneeName || 'no one'}; expected tomorrow afternoon for Karim`);
    t.check(!r.hasAlarm && !Number(r.dueAt), 'a reminder must be explicit, never added by the parse');
    t.check(!['sent', 'seen', 'working', 'done'].includes(r.delegationStatus || ''), `the plan is marked "${r.delegationStatus}" though nothing was sent`);
  }
});

flow('capture-sheet', 'New plans use the final title, current time or chosen reminder without a window field', 'backlog22', async (t, fx, vp) => {
  const save = async (title, slot, { another, preset, weekly } = {}) => {
    const before = await t.reminders();
    await t.type('newPlanTitle', title);
    if (preset) await t.click('[data-np-preset-time="' + preset + '"]');
    if (weekly) await t.ev("document.querySelector('#np-recur').value = 'weekly'");
    await t.click(another ? '#btn-np-add-another' : '#btn-np-submit-save');
    await t.waitFor(`__t.reminders().length > ${before.length}`, 'new plan saved');
    const rows = newOnes(before, await t.reminders());
    t.check(rows.length === 1 && rows[0].daySlot === slot, title + ' expected ' + slot + ', got ' + rows.map(r => r.daySlot));
    if (preset || weekly) t.check(rows[0]?.hasAlarm, title + ' must keep its alarm');
    if (weekly) t.check(rows[0]?.recur === 'weekly', 'Weekly must keep its recurrence');
    if (!another) t.check(await t.gone('newPlanTitle'), 'Save must close New plan');
  };
  const openBlank = async () => {
    await t.ev('document.activeElement.blur()');
    await t.key('n');
    await t.need('newPlanTitle');
  };
  await openBlank();
  await t.need('#np-plan-date');
  await t.shoot(path.join(OUT, 'details-' + vp + '.png'));
  await save('Check cement stock', 'afternoon');
  await openBlank();
  await save('Call Karim after Maghrib', 'evening');
  await openBlank();
  await save('Inspect the site', 'evening', { preset: '18:00' });
  await openBlank();
  await save('Pay supplier invoice', 'evening', { preset: '18:00' });
  await openBlank();
  await t.click('[data-np-when="tomorrow"]');
  await save('Track container shipment', 'morning', { preset: '09:00' });
  await openBlank();
  await save('Pay rent', 'morning', { weekly: true });
  await t.type('captureInput', 'Review drawings after Dohor');
  await t.click('#btn-draft-details');
  await save('Review drawings after Dohor', 'afternoon', { another: true });
  await save('Review reports after Maghrib', 'evening');
}, { vps: ['phone'], page: { now: NOW + 5 * HOUR } });

for (const late of [false, true]) {
  flow(late ? 'capture-late' : 'capture-full', 'Choosing Today discards the suggested tomorrow morning slot', late ? 'backlog22' : 'overload', async t => {
    const saveToday = async (title, slot, repeat = false) => {
      const before = await t.reminders();
      await t.ev('document.activeElement.blur()');
      await t.key('n');
      await t.type('newPlanTitle', title);
      if (repeat) await t.ev("document.querySelector('#np-recur').value = 'daily'");
      await t.click('#btn-np-submit-save');
      await t.waitFor(`__t.reminders().length > ${before.length}`, 'Today plan saved');
      const [r] = newOnes(before, await t.reminders());
      t.check(r?.planDate === TODAY && r.daySlot === slot, title + ' expected today ' + slot + ', got ' + r?.planDate + ' ' + r?.daySlot);
      if (repeat) t.check(r?.hasAlarm && r.recur === 'daily', 'Daily must keep its default morning alarm');
      await t.gone('newPlanTitle');
    };
    await saveToday('Check cement stock', late ? 'evening' : 'afternoon');
    if (late) return;
    await saveToday('Call Karim after Maghrib', 'evening');
    await saveToday('Inspect the site', 'morning', true);
    const before = await t.reminders();
    await t.type('captureInput', 'Review drawings after Maghrib');
    await t.click('[data-keep-today]');
    await t.click('#capture-submit-btn');
    await t.waitFor(`__t.reminders().length > ${before.length}`, 'Keep today saved');
    const [r] = newOnes(before, await t.reminders());
    t.check(r?.planDate === TODAY && r.daySlot === 'evening', 'Keep today must preserve after Maghrib');
  }, { vps: ['phone'], page: { now: NOW + (late ? 10.5 : 5) * HOUR } });
}

flow('capture-multi-today', 'Moving a deferred draft back to Today restores its typed timing', 'overload', async t => {
  const before = await t.reminders();
  await t.type('captureInput', 'Call Karim after Maghrib, then check cement stock');
  await t.click('[data-act="ai-edit-multi"][data-idx="0"]');
  await t.need('#ai-md-date');
  t.check(await t.value('#ai-md-date') === TOMORROW, 'A full day should suggest tomorrow');
  await t.ev(`document.querySelector('#ai-md-date').value = '${TODAY}'`);
  await t.click('[data-act="ai-save-multi"]');
  await t.click('#capture-submit-btn');
  await t.waitFor(`__t.reminders().length >= ${before.length + 2}`, 'Both plans saved');
  const rows = newOnes(before, await t.reminders());
  t.check(rows.some(r => r.planDate === TODAY && r.daySlot === 'evening'), 'Moved draft must preserve after Maghrib');
  t.check(rows.some(r => r.planDate === TOMORROW && r.daySlot === 'morning'), 'The other draft should stay deferred');
}, { vps: ['phone'], page: { now: NOW + 5 * HOUR } });

flow('capture-multi-edit', 'Editing one draft keeps the parsed slots without a window field', 'backlog22', async (t, fx, vp) => {
  const before = await t.reminders();
  await t.type('captureInput', 'Call Karim tomorrow after Dohor, then dinner with family tonight, then check cement stock tomorrow morning');
  await t.click('[data-act="ai-edit-multi"][data-idx="0"]');
  await t.need('#ai-md-date');
  t.check(!(await t.has('#ai-md-slot')), 'Multi-plan draft should omit the prayer window');
  await t.type('#ai-md-title', 'Review drawings');
  await t.shoot(path.join(OUT, 'multi-' + vp + '.png'));
  await t.click('[data-act="ai-save-multi"]');
  await t.need('previewRow');
  t.check((await t.reminders()).length === before.length, 'Editing should not save');
  await t.click('#capture-submit-btn');
  await t.waitFor(`__t.reminders().length >= ${before.length + 3}`, 'three plans saved');
  const rows = newOnes(before, await t.reminders());
  for (const [title, slot] of [['review drawings', 'afternoon'], ['dinner', 'evening'], ['cement', 'morning']]) {
    t.check(rows.some(r => r.title.toLowerCase().includes(title) && r.daySlot === slot), title + ' expected ' + slot + ', got ' + rows.map(r => r.title + '/' + r.daySlot));
  }
}, { vps: ['phone'] });

flow('capture-multi', 'A multi-item capture previews every item, can be cancelled, and a double submit saves once', 'backlog22', async (t) => {
  const text = 'pay wtc cement $1,800 tomorrow morning, tell karim check mixer 4 today afternoon, dinner with family tonight';
  const before = await t.proj();
  await t.type('captureInput', text);
  await t.need('previewRow');
  t.check((await t.count('previewRow')) === 3, `the preview lists ${await t.count('previewRow')} items, expected 3`);
  t.check((await t.proj()) === before, 'the preview must not save anything');
  if (await t.has('previewCancel')) await t.click('previewCancel');
  else await t.type('captureInput', '');
  t.check(await t.gone('previewRow'), 'cancelling must clear the preview');
  t.check((await t.proj()) === before, 'cancelling the preview must leave every plan unchanged');
  const made = await capture(t, text, { submits: 2 });
  t.check(made.length === 3, `a double submit saved ${made.length} plans, expected 3`);
  t.check(new Set(made.map((r) => r.title)).size === made.length, 'a double submit must not duplicate plans');
}, { vps: ['phone'] });

const FAKE_MIC = `(() => {
  const track = { stop() {}, addEventListener() {} };
  Object.defineProperty(navigator, 'mediaDevices', { configurable: true, value: { getUserMedia: async () => { if (window.__micDenied) throw new DOMException('Permission denied', 'NotAllowedError'); return { getTracks: () => [track] }; } } });
  window.MediaRecorder = class {
    constructor(stream, opts = {}) { this.mimeType = opts.mimeType || 'audio/mp4'; this.state = 'inactive'; this.l = {}; }
    static isTypeSupported() { return true; }
    addEventListener(name, fn) { (this.l[name] = this.l[name] || []).push(fn); }
    start() { this.state = 'recording'; }
    stop() {
      this.state = 'inactive';
      const blob = new Blob([new Uint8Array(512).fill(66)], { type: this.mimeType });
      for (const fn of this.l.dataavailable || []) fn({ data: blob });
      for (const fn of this.l.stop || []) fn();
    }
  };
})()`;

flow('voice-denied', 'A denied microphone is explained, saves nothing and can be retried', 'backlog22', async (t) => {
  const before = await t.proj();
  await t.ev(FAKE_MIC);
  await t.ev('void (window.__micDenied = true)');
  await t.click('mic');
  await sleep(500);
  const note = await t.feedback();
  t.check(!(await t.has('micOn')), 'the microphone must not look like it is recording after a denial');
  t.check(/micro|permission|allow/i.test(note), `after a denied microphone the app says "${note}", expected an explanation`);
  t.check((await t.proj()) === before && (await t.value('captureInput')) === '', 'a denied microphone must not create or draft anything');
  t.check(!t.log.relayOps.includes('transcribe_voice'), 'nothing may be sent for transcription after a denial');
  await t.ev('void (window.__micDenied = false)');
  await t.click('mic');
  t.check(await t.appear('micOn', {}, 2000), 'after access is allowed the microphone must work on the next try');
  await t.click('micCancel');
  t.check((await t.gone('micOn')) && (await t.value('captureInput')) === '', 'cancelling a recording must leave the capture box empty');
  t.check((await t.proj()) === before, 'cancelling a recording must not save anything');
}, { vps: ['phone'] });

flow('voice-preview', 'A voice note opens an editable preview that can be cancelled without saving', 'backlog22', async (t) => {
  const before = await t.proj();
  t.relay = (op) => (op === 'transcribe_voice' ? { ok: true, transcript: 'Tell Karim check WTC filter press tomorrow after dohor, hold $2,400 supplier wire', wordCount: 13 } : null);
  await t.ev(FAKE_MIC);
  await t.click('mic');
  await t.need('micOn', {}, 2000);
  await t.click('mic');
  t.check(await t.appear('previewRow', {}, 4000), 'the transcript must open a preview');
  t.check(/filter press/i.test((await t.value('captureInput')) || ''), 'the transcript must be editable in the capture box');
  t.check((await t.proj()) === before, 'a transcript must not save anything by itself');
  if (await t.has('previewCancel')) await t.click('previewCancel');
  else await t.type('captureInput', '');
  t.check((await t.gone('previewRow')) && (await t.proj()) === before, 'cancelling the voice preview must leave every plan unchanged');
}, { vps: ['phone'], allow: ['transcribe_voice'] });

const FAKE_SCAN = (sel) => `(async () => {
  const c = document.createElement('canvas');
  c.width = 200; c.height = 80;
  const ctx = c.getContext('2d');
  ctx.fillStyle = '#fff'; ctx.fillRect(0, 0, 200, 80);
  ctx.fillStyle = '#111'; ctx.font = 'bold 16px sans-serif'; ctx.fillText('WHISH $250 KARIM', 12, 46);
  const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
  const dt = new DataTransfer();
  dt.items.add(new File([blob], 'receipt.jpg', { type: 'image/jpeg' }));
  const inp = document.querySelector(${J(sel)});
  Object.defineProperty(inp, 'files', { value: dt.files, configurable: true });
  inp.dispatchEvent(new Event('change', { bubbles: true }));
})()`;

flow('scan-empty', 'An empty scan is explained and saves nothing; a good scan waits for confirmation and can be cancelled', 'backlog22', async (t) => {
  const before = await t.proj();
  await t.need('scan');
  t.check((await t.ev(`!!document.querySelector(${J(SEL.scanFile)})`)) === true, 'the scan file input is missing');
  let reply = { ok: true, planText: '', notes: '', extracted: {} };
  t.relay = (op) => (op === 'scan_image' ? reply : null);
  await t.ev(FAKE_SCAN(SEL.scanFile));
  await sleep(1200);
  const note = await t.feedback();
  t.check(/could not|couldn't|nothing|no plan|no text|try again|empty/i.test(note), `after an empty scan the app says "${note}", expected an explanation`);
  t.check(!(await t.has('scanBanner')) && (await t.value('captureInput')) === '', 'an empty scan must not fill a draft');
  t.check((await t.proj()) === before, 'an empty scan must not save anything');
  reply = { ok: true, planText: 'Verify $250 Whish transfer to Karim tomorrow morning', notes: 'Scan: Whish receipt #WH-8841', extracted: { kind: 'receipt', amount: '$250', counterparty: 'Karim', dateHint: 'tomorrow morning', confidence: 'high' } };
  await t.ev(FAKE_SCAN(SEL.scanFile));
  t.check(await t.appear('scanBanner', {}, 4000), 'a readable scan must open its review');
  t.check(/\$250/.test((await t.text('scanBanner')) || ''), 'the scan review must show the amount it read');
  t.check((await t.proj()) === before, 'a scan must never save before it is confirmed');
  if (await t.has('previewCancel')) await t.click('previewCancel');
  else await t.type('captureInput', '');
  t.check((await t.gone('scanBanner')) && (await t.proj()) === before, 'cancelling the scan review must leave every plan unchanged');
}, { vps: ['phone'], allow: ['scan_image'] });

flow('break-down', 'Break Down asks once however often it is tapped, previews steps, and cancels without saving', 'backlog22', async (t) => {
  const before = await t.proj();
  t.relay = async (op, body) => {
    if (op !== 'smart_plan') return null;
    await sleep(500);
    return { ok: true, usedAi: true, summary: 'Steps', items: [{ title: String(body.text || 'Goal').slice(0, 80), category: 'work', buId: 'hospitality', daySlot: 'morning', estMin: 35, priority: 'p2', planDate: TODAY, horizon: 'today', checklist: [{ id: 'a1', text: 'Audit inventory', done: false }, { id: 'a2', text: 'Schedule walk-through', done: false }] }] };
  };
  await t.type('captureInput', 'Prepare Blanca winter seasonal readiness across kitchens');
  await t.need('breakDown', {}, 2500);
  await t.ev(`(() => { const b = document.querySelector(${J(SEL.breakDown)}); b.click(); b.click(); })()`);
  t.check(await t.appear('previewStep', {}, 4000), 'Break Down must preview its steps');
  const calls = t.log.relayOps.filter((op) => op === 'smart_plan').length;
  t.check(calls === 1, `two quick taps sent ${calls} requests, expected 1`);
  t.check((await t.proj()) === before, 'Break Down must not save anything before it is confirmed');
  await t.soft('previewRetry');
  if (await t.has('previewCancel')) await t.click('previewCancel');
  else await t.type('captureInput', '');
  t.check((await t.gone('previewStep')) && (await t.proj()) === before, 'cancelling Break Down must leave every plan unchanged');
}, { vps: ['phone'], allow: ['smart_plan'] });

flow('arabic-english', 'Mixed Arabic and English titles save unchanged, read in the right direction and stay inside the screen', 'backlog22', async (t, fx, vp) => {
  await t.type('captureInput', 'اتصل بكريم بكرة بعد الظهر about WTC mixer');
  await t.need('capturePreview');
  // The preview refreshes a moment after typing stops, so wait for it rather than read it once.
  const parsed = await t.until(async () => { const p = (await t.text('capturePreview')) || ''; return /tomorrow|sun|20 dec/i.test(p) && /afternoon|dohor/i.test(p); }, 3000);
  t.check(parsed, `the Arabic date words were read as "${await t.text('capturePreview')}", expected tomorrow afternoon`);
  const title = 'راجع عقد المورد Supplier contract review';
  const made = await capture(t, title);
  t.check(made.length === 1 && made[0].title === title, `saved as "${made[0] && made[0].title}", expected the title unchanged`);
  if (!made[0]) return;
  const v = { id: made[0].id };
  await t.need('rowTitle', v);
  t.check((await t.text('rowTitle', v)) === title, 'the row must show the title as typed');
  const bidi = await t.ev(`(() => { const el = __t.all(${J(q('rowTitle', v))})[0]; return Boolean(el.closest('[dir="auto"]')) || getComputedStyle(el).unicodeBidi === 'plaintext'; })()`);
  t.check(bidi, 'user-written titles need dir="auto" or unicode-bidi: plaintext so mixed text reads naturally');
  const row = await t.rect('row', v);
  t.check(row.x >= 0 && row.x + row.w <= VIEWPORTS[vp].width, 'the row must stay inside the screen');
  t.check((await t.ev('document.documentElement.scrollWidth - innerWidth')) <= 0, 'the page must not scroll sideways');
});

flow('invalid-dates', 'Impossible dates never reach storage or the screen', 'backlog22', async (t) => {
  // Either the plan is saved with a real date (or none), or it is not saved and the app says why.
  for (const text of ['pay supplier 31/02', 'review on 2026-13-45', 'call bank 30/02/2027']) {
    const made = await capture(t, text);
    const said = `${await t.feedback()} ${(await t.text('capturePreview')) || ''}`.trim();
    t.check(made.length <= 1, `"${text}" created ${made.length} plans`);
    for (const r of made) t.check(realDate(r.planDate || ''), `"${text}" was saved with the impossible date ${r.planDate}`);
    if (!made.length) t.check(/date/i.test(said) && /valid|exist|real|check|not a|unknown/i.test(said), `"${text}" was not saved and the app only said "${said.slice(0, 140)}"; an impossible date must be dropped or explained`);
    await t.type('captureInput', '');
  }
  const page = await t.ev(`__t.txt(document.querySelector(${J(SEL.view)}))`);
  const odd = /.{0,30}(invalid date|\bNaN\b|\bundefined\b).{0,30}/i.exec(page);
  t.check(!odd, `the screen shows "${odd && odd[0]}"`);
}, { vps: ['phone'] });

flow('offline-drafts', 'Drafts survive going offline and background refreshes; an offline save is kept once and labelled honestly', 'backlog22', async (t) => {
  const before = await t.reminders();
  await t.type('captureInput', 'Order mixer belts');
  await t.offline(true);
  await sleep(400);
  await t.ev(`(() => { window.dispatchEvent(new Event('focus')); window.dispatchEvent(new Event('resize')); window.dispatchEvent(new StorageEvent('storage', { key: 'theo_command_state_v1' })); })()`);
  await sleep(500);
  t.check((await t.value('captureInput')) === 'Order mixer belts', `the draft became "${await t.value('captureInput')}" after going offline and a background refresh`);
  t.check((await t.ev('navigator.onLine')) === false, 'the page did not go offline');
  // Not checked here: the wording of the sync status. The app hides #btn-sync-now whenever it runs
  // under test (isHeadlessQuarantine in runSingleSync), so "Saved locally" cannot be observed headless.
  await t.ev(`__t.focus(${J(SEL.captureInput)})`);
  await t.key('Enter');
  await sleep(700);
  let made = newOnes(before, await t.reminders());
  t.check(made.length === 1 && made[0].title === 'Order mixer belts', `saving offline kept ${made.length} plans, expected 1`);
  if (made[0]) t.check((await t.count('row', { id: made[0].id })) === 1, 'the plan saved offline must appear in Day');
  await t.offline(false);
  await sleep(900);
  made = newOnes(before, await t.reminders());
  t.check(made.length === 1, `after reconnecting there are ${made.length} copies of the plan, expected 1`);
  t.check(!/offline/i.test((await t.text('syncPill')) || ''), 'back online the sync status must stop saying Offline');
  // A draft left in the New Plan sheet is never saved by closing the sheet.
  await t.ev('document.activeElement && document.activeElement.blur()');
  await t.key('n');
  if (await t.appear('newPlanTitle', {}, 1200)) {
    await t.type('newPlanTitle', 'Half written plan');
    await t.key('Escape');
    await t.gone('newPlanTitle');
    t.check(newOnes(before, await t.reminders()).length === 1, 'closing a sheet with a draft must not save it');
  }
}, { vps: ['phone'] });

for (const theme of ['light', 'dark']) {
  flow('planning-hover-' + theme, 'Count hints have room for text and leave the selected underline intact', 'backlog22', async (t) => {
    for (const mode of ['day', 'domains', 'completed', 'week']) {
      await t.S('Input.dispatchMouseEvent', { type: 'mouseMoved', x: 0, y: 0 });
      await t.lens(mode);
      const tab = 'document.getElementById(' + J('pl-tab-' + mode) + ')';
      const restingColor = await t.ev(`getComputedStyle(${tab}).color`);
      const point = await t.ev(`(() => {
        const r = ${tab}.getBoundingClientRect();
        return {x: r.left + r.width / 2, y: r.top + r.height / 2};
      })()`);
      await t.S('Input.dispatchMouseEvent', { type: 'mouseMoved', ...point });
      await sleep(200);
      const state = await t.ev(`(() => {
        const button = ${tab}, hint = getComputedStyle(button, '::before');
        const line = getComputedStyle(button, '::after');
        return { hovered: button.matches(':hover'), tip: button.dataset.tip, content: hint.content,
          height: parseFloat(hint.height), lineHeight: parseFloat(hint.lineHeight),
          underline: line.height, countColor: button.firstElementChild && getComputedStyle(button.firstElementChild).color,
          color: getComputedStyle(button).color };
      })()`);
      t.check(state.hovered && state.underline === '3px', mode + ' preserves selection on hover');
      t.check(state.color !== restingColor, mode + ' hover changes the label color');
      if (mode !== 'week') {
        t.check(state.color === state.countColor, mode + ' count matches label');
        t.check(state.tip && state.content.includes(state.tip) && state.height >= state.lineHeight, mode + ' hint fits the count description');
      }
      if (mode === 'domains') await t.shoot(path.join(OUT, 'domains-hover-' + theme + '.png'));
    }
  }, { vps: ['desktop'], page: { theme } });
}

flow('keyboard', 'n, Enter, Escape, Tab and Space work; focus is visible, stays inside an open sheet and returns to its opener', 'populated', async (t) => {
  const blur = () => t.ev('document.activeElement && document.activeElement.blur()');
  // Tab order: every stop is visible, named and shows a focus ring.
  await blur();
  const bad = [];
  let stops = 0;
  for (let i = 0; i < 14; i++) {
    await t.key('Tab');
    const f = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
    if (!f) continue;
    stops += 1;
    if (!f.shown) bad.push(`${f.key} is focused but not visible`);
    else if (!f.name) bad.push(`${f.key} has no name`);
    else if (!f.ring) bad.push(`${f.key} shows no focus ring`);
  }
  t.check(stops >= 10, `Tab reached ${stops} controls in 14 presses`);
  t.check(bad.length === 0, `keyboard focus problems: ${[...new Set(bad)].join('; ')}`);
  // n opens a new plan (or focuses capture); Tab stays inside the sheet; Escape closes it.
  await blur();
  await t.key('n');
  const sheet = await t.appear('sheet', {}, 1200);
  const focus = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
  t.check(sheet || (focus && focus.key === SEL.captureInput), 'n must open New Plan or focus the capture box');
  if (sheet) {
    const escaped = [];
    for (let i = 0; i < 10; i++) {
      await t.key('Tab');
      const f = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
      if (f && f.inSheet === false) escaped.push(f.key);
    }
    t.check(escaped.length === 0, `Tab left the open sheet and reached [${[...new Set(escaped)]}] behind it`);
    await t.key('Escape');
    t.check(await t.gone('sheet'), 'Escape must close the sheet');
  }
  // Lens tabs by keyboard.
  await t.ev(`__t.all(${J(q('lens', { mode: 'week' }))})[0].focus()`);
  await t.key('Enter');
  t.check(await t.appear('lensOn', { mode: 'week' }, 1500), 'Enter on the Week tab must open Week');
  await t.lens('day');
  // Detail opened from the keyboard returns focus to its opener.
  const v = { id: 'p_today_1' };
  await t.need('rowOpen', v);
  await t.ev(`__t.all(${J(q('rowOpen', v))})[0].focus()`);
  await t.key('Enter');
  t.check(await t.appear('sheet', {}, 1500), 'Enter on a row must open its detail');
  await t.key('Escape');
  await t.gone('sheet');
  const back = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
  t.check(back && back.id === v.id, `after Escape focus is on ${back ? back.key : 'nothing'}, expected the row that opened the detail`);
  // Space completes an ordinary plan.
  const w = { id: 'p_today_2' };
  await t.ev(`__t.all(${J(q('rowToggle', w))})[0].focus()`);
  await t.key(' ');
  t.check(await t.waitFor(`__t.reminders().find((r) => r.id === 'p_today_2').completed === true`, 'completion', 4000).then(() => true, () => false), 'Space on a row checkbox must complete the plan');
}, { vps: ['desktop'] });

flow('alerts-permission', 'No alert setup banner and no permission prompt until alerts are chosen under the bell; a refusal is explained', 'populated', async (t) => {
  for (const tab of ['tasks', 'prayers', 'score', 'planning']) await t.tab(tab);
  t.check((await t.ev('__t.perm.asks')) === 0, 'the page asked for notification permission before the user chose alerts');
  t.check(!(await t.has('setupBanner')), 'the standing "Enable alerts" banner must go; alert setup lives under the bell');
  await t.click('bell');
  await t.need('sheet');
  t.check((await t.ev('__t.perm.asks')) === 0, 'opening the bell must not ask for permission by itself');
  await t.click('alertsEnable');
  await sleep(500);
  t.check((await t.ev('__t.perm.asks')) === 1, `choosing alerts asked for permission ${await t.ev('__t.perm.asks')} times, expected once`);
  const said = `${(await t.text('sheet')) || ''} ${await t.feedback()}`;
  t.check(/blocked|denied|not allowed|turned off|settings/i.test(said), 'a refused permission must be explained with how to retry');
  t.check(await t.has('alertsEnable'), 'after a refusal the user must be able to try again');
  t.check(!(await t.out()).includes('push-subscribe'), 'a refused permission must not try to subscribe this device');
}, { vps: ['phone'] });

flow('notice-stacking', 'Detect normal and click-through notices above the dock and exclude notices behind it', 'stress100', async (t) => {
  const exercise = (inspect, s) => {
    const added = [];
    const place = (tab, z) => {
      const r = document.querySelector(s.dock + ' [data-tab="' + tab + '"]').getBoundingClientRect();
      const note = document.createElement('div');
      note.setAttribute('role', 'status');
      Object.assign(note.style, { position: 'fixed', zIndex: z, background: 'black',
        left: r.left + 6 + 'px', top: r.top + 6 + 'px', width: '36px', height: '32px' });
      document.body.appendChild(note);
      added.push(note);
      return note;
    };
    try {
      const normal = place('planning', 10000);
      normal.innerHTML = '<button type="button" style="width:100%;height:100%"><span>OK</span></button>';
      const passive = place('tasks', 10000);
      passive.style.setProperty('pointer-events', 'none', 'important');
      passive.style.clipPath = 'inset(0 75% 0 0)'; // Only the left edge obscures the button.
      const original = passive.getAttribute('style');
      place('score', -1);
      const { underToast, underToastKeys } = inspect(s).bounds;
      return { underToast, underToastKeys, restored: passive.getAttribute('style') === original };
    } finally {
      for (const note of added) note.remove();
    }
  };
  const result = await t.ev(`(${exercise})(${probe}, ${J(PROBE_SEL)})`);
  t.check(result.underToast === 2 && sameSet(result.underToastKeys, ['data-tab=planning', 'data-tab=tasks']),
    'only Planning and Tasks should be covered: ' + J(result));
  t.check(result.restored, 'the probe changed the click-through notice style');
}, { vps: ['phone'] });

flow('alerts-blocked', 'With notifications already blocked, the bell explains it and how to retry; due items stay visible in the list', 'populated', async (t) => {
  t.check((await t.count('row', { id: 'p_ready_hold' })) >= 1, 'a due item must stay visible inline in Day');
  const { underToast, underToastKeys } = await t.ev(`(${probe})(${J(PROBE_SEL)}).bounds`);
  t.check(underToast === 0, `${underToast} controls sit under a notice: ${underToastKeys.join(', ')}`);
  await t.click('bell');
  await t.need('sheet');
  const said = (await t.text('sheet')) || '';
  t.check(/blocked|denied|not allowed|turned off|settings/i.test(said), 'with notifications blocked the bell must say so and how to change it');
  t.check(/this device|this browser|home screen/i.test(said), 'the bell must say whether this device is set up for alerts');
  t.check((await t.ev('__t.perm.asks')) === 0, 'a blocked permission must not be requested again automatically');
}, { vps: ['phone'], page: { permission: 'denied' } });

flow('w5-revoked', 'A cached subscription cannot override revoked notification permission in the bell or Prayers', 'populated', async (t) => {
  const sub = { endpoint: 'https://push.invalid/fixture', keys: { auth: 'fixture', p256dh: 'fixture' } };
  await t.ev(`localStorage.setItem('theo_command_push_v1', ${J(J(sub))})`);
  await t.reload();
  await t.click('bell');
  const bell = await t.text('#notif-device-status') || '';
  t.check(/blocked|denied/i.test(bell) && /settings/i.test(bell) && !/receives Planner alerts|Refresh this device|devices receiving alerts:\s*1/i.test(bell),
    'revoked permission must override cached delivery in the bell: ' + bell);
  await t.closeSheet();
  await t.tab('prayers');
  const hero = await t.text('.pr-hero') || '';
  t.check(/saved.*blocked/i.test(hero) && !/alert on/i.test(hero), 'revoked device still appears armed in Prayers: ' + hero);
  if (await t.has('[data-act="pr-device"]')) await t.click('[data-act="pr-device"]');
  else await t.click('[data-w4-drawer="pr-alerts"] > summary');
  const device = await t.text('#pr-device') || '';
  t.check(/blocked/i.test(device) && !/refresh this device|receives alerts|1 device set up/i.test(device), 'stale subscription shown in device details: ' + device);
  t.check(!await t.ev('__t.perm.asks') && !(await t.out()).length, 'viewing revoked status must not request permission or subscribe');
}, { vps: ['phone'], page: { permission: 'denied' } });

for (const surface of ['bell', 'prayers']) {
  flow('w5-subscribe-' + surface, 'Subscribe rejection leaves alerts off, explains the failure and allows a retry', 'blank', async (t) => {
    // The browser never contacts a push service. Reject after permission succeeds.
    await t.ev(`Object.defineProperty(navigator, 'serviceWorker', { configurable: true, value: { ready: Promise.resolve({
      async showNotification() { __t.out.push('notification'); },
      pushManager: {
        async getSubscription() { return null; },
        async subscribe() { __t.out.push('push-subscribe'); throw new DOMException('mock offline', 'AbortError'); }
      }
    }) } }); void 0`);
    const bell = surface === 'bell';
    if (bell) await t.click('bell');
    else {
      await t.tab('prayers');
      await t.click('[data-act="pr-device"]');
    }
    const action = bell ? 'alertsEnable' : '#btn-prayer-sub-device';
    const status = async () => await t.text(bell ? '#notif-device-status' : '#pr-device') || '';
    const before = await t.feedback();
    const previousStatus = await status();
    await t.click(action);
    const error = /could not|failed|unable|try again|couldn.t|offline|not enabled/i;
    const explained = await t.until(async () => {
      const feedback = await t.feedback();
      const current = await status();
      return (feedback !== before && error.test(feedback)) || (current !== previousStatus && error.test(current));
    }, 1200);
    t.check(explained, surface + ' silently swallowed a subscription error');
    t.check(J(await t.out()) === J(['push-subscribe']) && !await t.ev("localStorage.getItem('theo_command_push_v1')"),
      'expected exactly one rejected subscription and no saved registration');
    t.check(/enable|retry|try again/i.test(await t.text(action)) && await t.ev(`__t.all(${J(q(action))}).some(b => !b.disabled && b.getAttribute('aria-disabled') !== 'true')`) &&
      !/receives (?:Planner )?alerts|refresh this device/i.test(await status()),
      'failed setup must leave a usable retry and no delivery claim');
  }, { vps: ['phone'], page: { permission: 'default', permissionResult: 'granted' }, out: ['push-subscribe'] });
}

flow('verify-vs-complete', 'Verify opens a review and completes nothing by itself; a checkbox completes an ordinary plan and can be undone', 'populated', async (t) => {
  const before = await t.proj();
  const ready = { id: 'p_ready_hold' };
  await t.need('verify', ready);
  t.check((await t.count('rowToggle', ready)) === 0, 'a ready-to-verify row must not offer the plain checkbox');
  await t.click('verify', ready);
  t.check(await t.appear('sheet', {}, 1500), 'Verify must open the review step');
  t.check((await t.proj()) === before, 'opening the review must not complete the item');
  await t.closeSheet();
  t.check((await t.proj()) === before, 'leaving the review must not complete the item');
  const row = { id: 'p_today_2' };
  t.actions = 0;
  await t.click('rowToggle', row);
  const done = await t.waitFor(`__t.reminders().find((r) => r.id === 'p_today_2').completed === true`, 'completion', 4000).then(() => true, () => false);
  t.check(done && t.actions === 1, 'one tap on the checkbox must complete an ordinary plan');
  await undoRestores(t, before, 'Complete');
});

flow('detail-cancel', 'Edits in task detail can be cancelled without saving', 'populated', async (t) => {
  const v = { id: 'p_today_1' };
  const before = await t.proj();
  await t.click('rowOpen', v);
  await t.need('detailTitle');
  await t.type('detailTitle', 'Changed title that must not be saved');
  if (await t.has('detailCancel')) await t.click('detailCancel');
  else await t.key('Escape');
  t.check(await t.gone('detailTitle'), 'cancelling must close the detail');
  t.check((await t.proj()) === before, 'cancelling the detail must leave the plan unchanged');
  await t.click('rowOpen', v);
  await t.need('detailTitle');
  t.check((await t.value('detailTitle')) === 'Review WTC production sheet', 'reopening the detail must show the saved title');
});

flow('done-reopen', 'Done is searchable and grouped by date; Reopen puts every plan in the same, stated, visible place', 'populated', async (t, fx) => {
  await t.lens('completed');
  const doneIds = fx.state.reminders.filter((r) => r.completed).map((r) => r.id);
  await t.need('reopen', { id: 'p_done_2' });
  if (await t.soft('doneSearch')) {
    await t.type('doneSearch', 'payroll');
    const left = [];
    for (const id of doneIds) if (await t.has('reopen', { id })) left.push(id);
    t.check(J(left) === J(['p_done_1']), `searching "payroll" leaves [${left}], expected only the payroll plan`);
    await t.type('doneSearch', '');
  }
  if (await t.soft('doneGroup')) t.check((await t.count('doneGroup')) >= 2, 'Done must be grouped by completion date');
  const was = byId(fx.state.reminders);
  const start = tally(fx.state.reminders);
  const rules = [];
  for (const id of ['p_done_2', 'p_done_4']) {
    await t.click('reopen', { id });
    const open = await t.waitFor(`__t.reminders().find((r) => r.id === ${J(id)}).completed === false`, 'reopen', 4000).then(() => true, () => false);
    t.check(open, `Reopen did not reopen ${id}`);
    const note = await t.feedback();
    const r = byId(await t.reminders()).get(id);
    rules.push(r.planDate === TODAY ? 'today' : r.planDate === was.get(id).planDate ? 'original date' : `other (${r.planDate})`);
    t.check(/today|dec|nov|earlier/i.test(note), `after Reopen the app says "${note}", expected where the plan went`);
  }
  t.check(new Set(rules).size === 1 && !rules[0].startsWith('other'), `reopened plans landed on [${rules}]; every reopen must follow one rule`);
  const now = tally(await t.reminders());
  t.check(now.total === start.total + 2 && now.done === start.done - 2, 'reopening two plans must move exactly two from Done to active');
  await t.lens('day');
  if (rules[0] === 'today') for (const id of ['p_done_2', 'p_done_4']) t.check((await t.count('row', { id })) === 1, `${id} was reopened into Today but is not shown there`);
  else await t.shows({ earlier: start.earlier + 2 }, 'after reopening into earlier dates');
});

flow('week', 'Week shows seven dated loads, the agenda for the chosen date and labelled drawers', 'populated', async (t) => {
  await t.lens('week');
  const dates = await t.attrs('weekDay', ['data-week-date', 'data-plan-date']);
  t.check(J(dates) === J([0, 1, 2, 3, 4, 5, 6].map(day)), `Week lists [${dates}], expected seven days from today`);
  const loads = await t.texts('weekDay');
  t.check(/\d+\s*(m|min|h)\b/i.test(loads[3] || ''), `Tuesday reads "${loads[3]}", expected its load in minutes`);
  await t.ev(`__t.all(${J(SEL.weekDay)})[3].click()`);
  await sleep(300);
  const rows = await t.attrs('anyRow', ['data-row-id']);
  t.check(['p_del_assigned', 'p_tue'].every((id) => rows.includes(id)), `choosing Tuesday in Week shows [${rows}], expected its two plans`);
  if (await t.soft('drawer')) {
    const names = (await t.texts('drawer')).join(' | ');
    t.check(/hold/i.test(names) && /idea/i.test(names) && /unscheduled|no date|undated|someday/i.test(names), `drawers read "${names}", expected holds, unscheduled work and ideas`);
  }
  t.check(await t.has('lensOn', { mode: 'week' }), 'choosing a day must keep the Week view open');
});

flow('domains-unmatched', 'Active shows both unmatched plans and excludes completed and deleted plans', 'unmatched', async (t) => {
  await t.lens('domains');
  t.check(await t.ev(`/^Active\\s*2$/.test(document.querySelector('#pl-tab-domains').textContent.trim())`), 'Active tab must show two plans');
  const rows = await t.ev(`[...document.querySelectorAll('.pl-domain[open] [data-row-id]')].map(r => r.dataset.rowId).sort()`);
  t.check(rows.join() === 'no_group,old_unit', 'Expected exactly the two unmatched plans, got ' + rows);
  t.check(await t.ev(`!document.querySelector('.pl-domain [data-inline-bu-form], #pl-body .pl-empty')`), 'No synthetic unit or empty state');
  await t.shoot(path.join(OUT, 'active-' + (await t.ev('innerWidth')) + '.png'));
});

flow('domains-empty', 'Active shows zero only when no plans are open', 'scoreWeek', async (t) => {
  await t.lens('domains');
  t.check(await t.ev(`document.querySelector('#pl-tab-domains .pl-tab-n').textContent === '0' && document.querySelector('#pl-body .pl-empty h2')?.textContent === 'No active plans'`), 'Expected empty Active tab');
});

flow('domains', 'Active shows workload by unit and adds a plan with that unit preselected', 'populated', async (t) => {
  await t.lens('domains');
  t.check((await t.count('domainCard')) >= 3, `Active shows ${await t.count('domainCard')} units`);
  const before = await t.reminders();
  const ids = await t.ev(`[...document.querySelectorAll('.pl-domain [data-row-id]')].map(r => r.dataset.rowId).sort()`);
  t.check(ids.join() === before.filter(r => !r.completed && !r.deleted).map(r => r.id).sort().join(), 'Every active plan appears exactly once');
  const v = { bu: 'manufacturing' };
  if (!(await t.has('domainAdd', v)) && (await t.has('domainOpen', v))) await t.click('domainOpen', v);
  await t.need('domainAdd', v);
  const isInput = await t.ev(`/^(INPUT|TEXTAREA)$/.test(__t.all(${J(q('domainAdd', v))})[0].tagName)`);
  if (isInput) await t.ev(`__t.all(${J(q('domainAdd', v))})[0].focus()`);
  else await t.click('domainAdd', v);
  await sleep(300);
  const f = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
  if (!f || !f.editable) throw new Pending('domainAdd (no text field received focus)');
  await t.S('Input.insertText', { text: 'Inspect kiln lining' });
  await t.key('Enter');
  await sleep(700);
  const made = newOnes(before, await t.reminders());
  t.check(made.length === 1 && made[0].buId === 'manufacturing', `adding from the Manufacturing unit saved ${made.length} plans with unit "${made[0] && made[0].buId}"`);
}, { vps: ['phone'] });

// ---------------------------------------------------------------- Wave 3 flows: Tasks and Delegation
const FOCUS = `__t.focusInfo(${J(SEL.sheet)})`;
const STAFF_DONE = /reported done|marked done|says done|staff done|needs (your )?verif|awaiting (your )?verif|to verify/i;
const SHARE = /^(share|nudge|follow up)\b/i;
const OPEN_WHATSAPP = /^open whatsapp/i;
const VERIFY_CONFIRM = /verify (and|&) complete|mark verified/i;

// Top edge of each row; a missing row is recorded as a failure.
async function tops(t, key, ids) {
  const out = {};
  for (const id of ids) {
    const r = await t.rect(key, { id });
    out[id] = r ? r.y : null;
    t.check(r, `${id} is not listed`);
  }
  return out;
}
const above = (y, first, then) => Math.max(...first.map((id) => (y[id] === null ? Infinity : y[id]))) < Math.min(...then.map((id) => (y[id] === null ? -Infinity : y[id])));
const shownIds = async (t) => [...new Set(await t.attrs('anyRow', ['data-row-id']))].sort();
const sends = async (t) => (await t.out()).filter((o) => o.startsWith('open '));

async function checkEvidenceAction(t, id, expected, key = 'verify') {
  await t.need(key, { id });
  const names = await t.attrs(key, ['aria-label'], { id });
  const visible = await t.text(key, { id });
  t.check(names.length === 1 && expected.test(visible) && expected.test(names[0] || visible),
    id + ' needs one visible and accessible ' + expected + ' action, found ' + J([visible, names]));
  t.check(!await t.count('rowToggle', { id }), id + ' must not offer ordinary completion');
}

// Model a staff report arriving via the local ledger while the owner has the app open.
async function staffReport(t, id, note) {
  await t.ev(`(() => {
    const key = 'theo_command_state_v1';
    const oldValue = localStorage.getItem(key);
    const s = JSON.parse(oldValue);
    const stamp = Date.now();
    Object.assign(s.reminders.find(r => r.id === ${J(id)}), {
      delegationStatus: 'done', staffNote: ${J(note)}, staffUpdatedAt: new Date(stamp).toISOString(), updatedAt: stamp
    });
    s.updatedAt = stamp;
    const newValue = JSON.stringify(s);
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));
  })()`);
}

// A control that belongs to one row: the contract selector on the row, else its label inside the
// row, else the same control in the row's menu.
async function rowAction(t, key, text, v, rowKey = 'delRow') {
  if (SEL[key] && (await t.appear(key, v, 250))) return t.click(key, v);
  if (await t.ev(`__t.tapTextIn(${J(q(rowKey, v))}, ${J(text.source)}, ${J(text.flags)})`)) {
    t.actions += 1;
    return sleep(160);
  }
  const menu = (await t.has('delMenu', v)) ? 'delMenu' : (await t.has('rowMenu', v)) ? 'rowMenu' : '';
  if (!menu) throw new Pending(`${key} (or a control labelled ${text} in the row)`);
  await t.click(menu, v);
  if (SEL[key] && (await t.appear(key, v, 600))) return t.click(key, v);
  return t.tap(key, text);
}

flow('tasks-order', 'Tasks leads with Ready to verify, then active work, with waiting holds after or beside it, each plan once', 'populated', async (t, fx, vp) => {
  await t.tab('tasks');
  const y = await tops(t, 'row', ['p_ready_hold', 'p_del_done', 'p_today_1', 'p_old_1', 'p_ship', 'p_pay']);
  t.check(above(y, ['p_ready_hold', 'p_del_done'], ['p_today_1', 'p_old_1']), 'ready-to-verify items must lead Tasks');
  if (vp === 'desktop') {
    // On a laptop waiting holds sit in their own column to the right, and still follow active work in reading order.
    const active = await t.rect('row', { id: 'p_today_1' });
    const waiting = await t.rect('row', { id: 'p_ship' });
    const order = await t.attrs('anyRow', ['data-row-id']);
    t.check(waiting.x >= active.x + active.w && Math.max(order.indexOf('p_today_1'), order.indexOf('p_old_1')) < Math.min(order.indexOf('p_ship'), order.indexOf('p_pay')),
      'waiting holds must sit beside active work and come after it in reading order');
  } else {
    t.check(above(y, ['p_today_1', 'p_old_1'], ['p_ship', 'p_pay']), 'active work must come before waiting holds');
  }
  const rows = await t.attrs('anyRow', ['data-row-id']);
  t.check(new Set(rows).size === rows.length, `Tasks lists ${rows.length} rows for ${new Set(rows).size} plans`);
});

flow('tasks-waiting', 'A waiting hold says why it waits and when it unlocks; an expired hold is Ready with an explicit review step', 'populated', async (t) => {
  await t.tab('tasks');
  await t.need('row', { id: 'p_ship' });
  const wait = await t.text('row', { id: 'p_ship' });
  t.check(/ship|hold|timer|wait/i.test(wait), `the waiting hold reads "${wait}", expected why it is waiting`);
  t.check(/unlock|actionable|ready (on|at|by)|until|available|opens/i.test(wait) && /mon|21 dec/i.test(wait) && /12:00/.test(wait), `the waiting hold reads "${wait}", expected when it unlocks (Mon 21 Dec, 12:00)`);
  const before = await t.proj();
  const ready = { id: 'p_ready_hold' };
  await t.need('verify', ready);
  t.check((await t.count('rowToggle', ready)) === 0, 'an expired hold must offer Verify, not the plain checkbox');
  await t.click('verify', ready);
  t.check(await t.appear('verifyConfirm', {}, 1500), 'Verify must open an explicit review step');
  t.check((await t.proj()) === before, 'opening the review must not complete the hold');
  await t.closeSheet();
  t.check((await t.proj()) === before, 'leaving the review must not complete the hold');
});

flow('hold-elapsed', 'An elapsed hold opens its own evidence in Day and Tasks and only explicit verification completes it', 'expiring', async (t) => {
  const v = { id: 'transfer' };
  const before = await t.proj();
  t.check(!await t.has('verify', v), 'a pending timer opened verification in Day');
  await t.tab('tasks');
  await t.need('row', v);
  t.check(!await t.has('verify', v) && !await t.has('rowToggle', v), 'a waiting transfer offered completion');
  await t.ev(`__t.jumpTo(${NOW + 6 * 60000})`);
  await t.reload();
  await checkEvidenceAction(t, v.id, /check transfer/i);
  t.check(!await t.has('verify', { id: 'waiting' }), 'the second transfer matured early');
  await t.click('verify', v);
  await t.need('verifyConfirm');
  const evidence = await t.text('sheet');
  t.check(/check transfer/i.test(evidence) && /whish receipt/i.test(evidence) && /250/.test(evidence) && !/350|second receipt/i.test(evidence),
    'wrong evidence for the elapsed transfer: ' + evidence);
  t.check(/wait|defer/i.test(evidence) && (await t.attrs('verifyConfirm', ['data-id']))[0] === v.id,
    'transfer evidence needs a wait option and confirmation for the same plan');
  await t.closeSheet();
  t.check(await t.proj() === before, 'elapsed time or dismissing evidence changed a transfer');
  await t.tab('tasks');
  await checkEvidenceAction(t, v.id, /check transfer/i);
  await t.click('verify', v);
  await t.doubleTap('verifyConfirm', VERIFY_CONFIRM);
  const verified = byId(await t.reminders()).get(v.id);
  t.check(verified.completed && verified.completedAt >= NOW + 6 * 60000, 'verification must complete the elapsed transfer');
  await t.reload();
  t.check(J(changed(before, await t.proj())) === J([v.id]) && !await t.has('verify', v),
    'after reload only the verified transfer must leave Ready');
  await t.lens('completed');
  t.check(await t.count('row', v) === 1, 'the transfer should occur exactly once in Done');
}, { vps: ['phone'] });

async function saveWaitingHold(t, v, date, time, target) {
  await t.tab('tasks');
  await t.click('rowOpen', v);
  const shown = [await t.value('#wb-plan-date'), await t.value('#wb-plan-time')];
  t.check(J(shown) === J([date, time]), 'Plan details must use the maturity date/time, got ' + shown);
  await t.click('detailSave');
  await t.reload();
  const row = byId(await t.reminders()).get(v.id);
  t.check(!row.completed && row.hasAlarm && row.planDate === date && row.dueAt === row.matureAt &&
    Math.floor(row.matureAt / 60000) === Math.floor(target / 60000), 'Save changed the hold deadline: ' + timers(row));
  t.check(!await t.has('verify', v), 'saving Plan details returned a waiting hold to Ready');
  await t.tab('tasks');
  t.check(await t.has('row', v) && !await t.has('verify', v) && !await t.has('rowToggle', v),
    'after reload Tasks must still show the hold as waiting');
}

flow('w5-wait-legacy', 'A legacy mismatched hold uses matureAt on opening and saving Plan details', 'drift', async t => {
  await saveWaitingHold(t, { id: 'legacy' }, TOMORROW, '12:00', NOW + 26 * HOUR);
}, { vps: ['phone'] });

for (const days of [1, 3]) {
  flow('w5-wait-' + days, 'Wait updates both clocks and the plan date, survives Save and can be undone', 'populated', async t => {
    const v = { id: 'p_ready_hold' };
    const before = await t.proj();
    const wait = async () => {
      await t.click('verify', v);
      await t.click(`#sheet-dialog [data-act="snooze-${days}d"][data-id="${v.id}"]`);
    };
    const start = await t.ev('Date.now()');
    await wait();
    const end = await t.ev('Date.now()');
    const row = byId(await t.reminders()).get(v.id);
    const delta = days * 24 * HOUR;
    t.check(row.matureAt >= start + delta && row.matureAt <= end + delta && row.dueAt === row.matureAt &&
      row.planDate === day(days) && row.horizon === (days === 1 ? 'tomorrow' : 'week') && row.hasAlarm && !row.completed,
      'Wait must schedule one matching deadline: ' + J([row.planDate, row.horizon, row.dueAt, row.matureAt]));
    t.check(J(changed(before, await t.proj())) === J([v.id]) && !await t.has('verify', v), 'only the chosen hold must leave Ready');
    if (await undoRestores(t, before, 'Wait')) {
      await t.need('verify', v);
      await wait();
    }
    await t.reload();
    await saveWaitingHold(t, v, day(days), '10:00', NOW + delta);
  }, { vps: ['phone'] });
}

flow('tasks-find', 'Tasks has search and one Filters sheet (category, unit, priority, recurrence, date) with applied filters and Clear all; nothing is clipped on a phone', 'populated', async (t, fx, vp) => {
  await t.tab('tasks');
  const all = await shownIds(t);
  await t.fill('taskSearch', /search/i, 'auditor');
  t.check(J(await shownIds(t)) === J(['p_today_2']), `searching "auditor" lists [${await shownIds(t)}]`);
  await t.fill('taskSearch', /search/i, '');
  t.check(J(await shownIds(t)) === J(all), 'clearing the search must bring every task back');
  await t.tap('taskFilters', /^filters?\b/i);
  await t.need('sheet');
  const sheet = (await t.text('sheet')) || '';
  for (const [name, re] of [['category', /categor|type/i], ['unit', /unit|business/i], ['priority', /priorit/i], ['recurrence', /recurr|repeat/i], ['date', /date|when/i]]) t.check(re.test(sheet), `the Filters sheet has no ${name} filter`);
  for (const [name, re] of [['Verify', /verify/i], ['Shipping', /shipping/i], ['Payment holds', /payment/i], ['Recurring', /recurr|repeat/i], ['Ideas', /idea/i]]) t.check(re.test(sheet), `${name} can no longer be reached from Tasks`);
  await t.tap('filterShipping', /^shipping/i);
  if (await t.sees('filterApply', /^(apply|show|done)\b/i)) await t.tap('filterApply', /^(apply|show|done)\b/i);
  if (await t.has('sheet')) await t.closeSheet();
  t.check(J(await shownIds(t)) === J(['p_ship']), `filtering by Shipping lists [${await shownIds(t)}], expected the one shipping hold`);
  t.check(/shipping/i.test(await t.ev(`__t.txt(document.querySelector(${J(SEL.view)}))`)), 'the applied filter must be shown with the list');
  await t.tap('filterClear', /clear all/i);
  t.check(J(await shownIds(t)) === J(all), 'Clear all must bring every task back');
  if (vp === 'phone') {
    const off = await t.ev(`__t.all(${J(`${SEL.view} button, ${SEL.view} input, ${SEL.view} select`)}).filter((el) => { const r = el.getBoundingClientRect(); return r.right > innerWidth + 1 || r.left < -1; }).length`);
    t.check(off === 0, `${off} Tasks controls run past the phone edge`);
  }
});

flow('tasks-detail', 'Task detail labels its fields, sits beside the list on desktop, and closing it returns focus and scroll', 'populated', async (t, fx, vp) => {
  await t.tab('tasks');
  const v = { id: 'p_today_1' };
  await t.need('rowOpen', v);
  const scroll = () => t.ev(`(document.getElementById('cmd-stage') || document.scrollingElement).scrollTop`);
  const y0 = await scroll();
  await t.ev(`__t.all(${J(q('rowOpen', v))})[0].focus()`);
  await t.key('Enter');
  await t.need('detailTitle');
  const text = (await t.text('sheet')) || '';
  for (const [name, re] of [['notes', /notes/i], ['checklist progress', /checklist|steps/i], ['priority', /priorit/i], ['date or time', /date|window|time/i], ['recurrence', /recurr|repeat/i], ['alarm', /reminder|alarm|alert/i]]) t.check(re.test(text), `task detail has no ${name} label`);
  if (vp === 'desktop') {
    // Beside the list: docked to one edge, at most half the width, and clear of the row titles.
    const vw = VIEWPORTS.desktop.width;
    const panel = await t.rect('detailPanel');
    const title = await t.rect('rowTitle', { id: 'p_today_2' });
    const docked = panel && panel.w <= vw / 2 && (panel.x + panel.w >= vw - 2 || panel.x <= 2);
    const clear = panel && title && (title.x + Math.min(title.w, 200) <= panel.x || title.x >= panel.x + panel.w);
    t.check(docked && clear, `on desktop the detail must open beside the list and leave the row titles visible (panel ${J(panel)}, a row title ${J(title)})`);
  }
  await t.key('Escape');
  t.check(await t.gone('detailTitle'), 'Escape must close the detail');
  const f = await t.ev(FOCUS);
  t.check(f && f.id === v.id, `after closing, focus is on ${f ? f.key : 'nothing'}, expected the row that opened the detail`);
  t.check((await scroll()) === y0, 'closing the detail must leave the list where it was');
});

flow('tasks-complete-reopen', 'A task completes in one tap and reopens from Tasks; Planning and Tasks agree before and after reload', 'populated', async (t) => {
  const v = { id: 'p_today_1' };
  const is = (want) => t.until(async () => byId(await t.reminders()).get(v.id).completed === want, 4000);
  await t.tab('tasks');
  t.actions = 0;
  await t.click('rowToggle', v);
  t.check((await is(true)) && t.actions === 1, 'one tap on the checkbox must complete the task');
  await t.tab('planning');
  t.check((await t.count('openRow', v)) === 0, 'a task completed in Tasks must not stay open in Day');
  await t.shows({ today: 3, done: 5 }, 'Planning after completing in Tasks');
  const saved = await t.proj();
  await t.reload();
  t.check((await t.proj()) === saved, 'reload must keep the completion');
  await t.shows({ today: 3, done: 5 }, 'Planning after reload');
  // Reopen from the history that Tasks links to (its own list, or Planning's Done view).
  await t.tab('tasks');
  t.check(!(await t.has('openRow', v)), 'after reload a completed task must not be listed as open in Tasks');
  await t.tap('taskDone', /^(✓ ?)?(completed|done|history)\b/i);
  await t.click('reopen', v);
  t.check(await is(false), 'Reopen from the Tasks history must reopen the task');
  await t.tab('planning');
  await t.lens('day');
  t.check((await t.count('openRow', v)) === 1, 'a reopened task must be back in Day, once');
  await t.shows({ today: 4, done: 4 }, 'Planning after reopening');
  const reopened = await t.proj();
  await t.reload();
  t.check((await t.proj()) === reopened, `a reload after reopening changed ${differences(reopened, await t.proj())}`);
  await t.tab('tasks');
  t.check(await t.has('rowToggle', v), 'after reload the reopened task must be listed in Tasks');
  await t.click('rowToggle', v);
  await is(true);
  await undoRestores(t, reopened, 'Complete in Tasks');
});

flow('delegation-first', 'Delegation opens on follow-ups due, then the pipeline; work with no owner is clearly separate', 'team', async (t, fx, vp) => {
  await t.tab('delegated');
  const due = ['d_done', 'd_blocked', 'd_overdue', 'd_seen'];
  const y = await tops(t, 'delRow', [...due, 'd_assigned', 'd_working']);
  t.check(above(y, due, ['d_assigned', 'd_working']), 'reports, blockers, overdue and stale updates must come before routine work');
  const decisions = await t.attrs('[data-dl-section="decide"] [data-row-id]', ['data-row-id']);
  t.check(sameSet(decisions, due), 'the decision list should contain just the four items needing review: ' + decisions);
  const jad = await t.text('section[data-person-key="id:tm_2"]') || '';
  t.check(/last contact\s+1h ago/i.test(jad) && /staff update\s+(?:Thu )?17 dec/i.test(jad),
    'Jad should show the recent contact and older staff response separately: ' + jad.slice(0, 90));
  const first = await t.rect('delRow', { id: 'd_done' });
  const dock = await t.rect('dock');
  t.check(first && first.y + first.h <= (dock ? dock.y : VIEWPORTS[vp].height), 'the first follow-up must be fully visible without scrolling');
  await t.need('delRow', { id: 'd_unassigned' });
  const lone = await t.text('delRow', { id: 'd_unassigned' });
  t.check(/unassigned|no owner|nobody|no one/i.test(lone), `work with no owner reads "${lone}", expected it to say so`);
  t.check(await t.ev(`__t.all(${J(q('delRowControls', { id: 'd_unassigned' }))}).some((b) => /pick|assign|owner|choose/i.test(__t.txt(b) + ' ' + (b.getAttribute('aria-label') || '')))`), 'work with no owner must offer to pick one');
});

flow('delegation-rows', 'Each row shows owner, promised date, last update and one next action; staff done is not the same as verified', 'team', async (t) => {
  await t.tab('delegated');
  await t.need('delRow', { id: 'd_overdue' });
  const late = await t.text('delRow', { id: 'd_overdue' });
  const stale = await t.text('delRow', { id: 'd_seen' });
  const passed = /promised date passed|past (?:the )?(?:promised )?date|overdue/i;
  const quiet = /no recent update|no update|update overdue/i;
  t.check(passed.test(late) && !quiet.test(late), 'recent contact with an expired promise needs a date warning: ' + late);
  t.check(quiet.test(stale) && !passed.test(stale), 'a stale update with a future promise must be distinguished from late work: ' + stale);
  t.check(/jad/i.test(late) && /16 dec|wed|overdue|late|due/i.test(late), `the overdue follow-up reads "${late}", expected its owner and promised date`);
  const done = await t.text('delRow', { id: 'd_done' });
  await checkEvidenceAction(t, 'd_done', /review report/i, 'delVerify');
  t.check(/karim/i.test(done) && /delivered, invoice attached/i.test(done), `the finished assignment reads "${done}", expected its owner and the staff note`);
  t.check(STAFF_DONE.test(done) && !/\bverified\b/i.test(done), `the finished assignment reads "${done}", expected "staff reported done", not "verified"`);
  for (const [id, stage] of [['d_assigned', /assigned|not sent/i], ['d_seen', /\bseen\b/i], ['d_working', /working/i], ['d_blocked', /blocked/i]]) {
    const row = (await t.text('delRow', { id })) || '';
    t.check(stage.test(row), `${id} reads "${row}", expected its stage in words`);
    const n = await t.count('delRowControls', { id });
    t.check(n <= 3, `${id} shows ${n} controls; expected the row, one next action and a menu`);
  }
});

flow('delegation-stale-warning', 'A report predating the owner update needs dated evidence and a clarification preview without approval', 'populated', async (t) => {
  const v = { id: 'p_del_done' };
  const before = await t.proj();
  await t.click('verify', v);
  await t.need('verifyConfirm');
  const report = await t.text('sheet');
  t.check(/review report/i.test(report) && /karim/i.test(report) && /received five pallets/i.test(report) &&
    /15 dec/i.test(report) && /before your last update|stale|out of date/i.test(report),
    'the older report needs a warning with the date, person and evidence: ' + report);
  t.check((await t.attrs('verifyConfirm', ['data-id']))[0] === v.id, 'approval must target the report under review');
  await t.tap('', /clarif/i);
  await t.need('shareConfirm');
  const preview = await t.text('sheet');
  t.check(/karim/i.test(preview) && /last contact.*1h ago/i.test(preview) && /task=p_del_done\b/.test(preview),
    'clarification preview must identify the person, last contact and same task');
  await t.closeSheet();
  t.check(!(await sends(t)).length && await t.proj() === before, 'cancelling clarification sent or approved the report');
}, { vps: ['phone'] });

flow('delegation-stale', 'An open review cannot approve a replacement report the owner has not seen', 'team', async (t) => {
  const v = { id: 'd_done' };
  await t.tab('delegated');
  await rowAction(t, 'delVerify', /review report/i, v);
  await t.need('verifyConfirm');
  t.check(/delivered, invoice attached/i.test(await t.text('sheet')), 'review must show the original staff evidence');
  const note = 'Recount needed before release';
  await staffReport(t, v.id, note);
  await t.until(async () => !(await t.has('verifyConfirm')) || (await t.text('sheet') || '').includes(note), 900);
  if (await t.has('verifyConfirm') && !(await t.text('sheet') || '').includes(note)) await t.click('verifyConfirm');
  const current = byId(await t.reminders()).get(v.id);
  t.check(!current.completed && current.delegationStatus === 'done' && current.staffNote === note,
    'the stale confirmation approved unseen evidence or overwrote it');
  const update = [await t.feedback(), await t.text('sheet'), await t.text('delRow', v)].join(' ');
  t.check(update.includes(note) || /changed|updated|review again/i.test(update), 'the owner needs the new report or notice to review again');
  await t.reload();
  await t.tab('delegated');
  t.check((await t.text('delRow', v) || '').includes(note), 'the replacement report must still await review after reload');
}, { vps: ['phone'] });

flow('delegation-duplicate-entry', 'Assigning from the second of two same-name People cards binds the chosen member ID', 'twins', async (t) => {
  await t.tab('delegated');
  await t.click('delPeople');
  const before = await t.reminders();
  const card = 'section[data-person-key="id:tm_b"]';
  const name = (await t.attrs(card, ['aria-label']))[0];
  t.check(/rana/i.test(name) && /buyer/i.test(name), 'the second person must be distinguishable by role');
  await t.type(card + ' [data-inline-person-form] input', 'Confirm supplier rebate');
  await t.key('Enter');
  await t.until(async () => (await t.reminders()).length > before.length);
  const added = newOnes(before, await t.reminders());
  t.check(added.length === 1 && added[0].title === 'Confirm supplier rebate' && added[0].assigneeId === 'tm_b' &&
    added[0].delegationStatus === 'assigned', 'second card assigned to ' + J(added.map(r => [r.assigneeId, r.delegationStatus])));
  t.check(!(await sends(t)).length, 'an inline assignment must not send anything');
}, { vps: ['phone'] });

flow('delegation-duplicate', 'Identical names keep separate phone numbers, links and editable digests. A missing ID cannot pick a recipient.', 'twins', async (t) => {
  await t.tab('delegated');
  const before = await t.proj();
  const v = { id: 'b_1' };
  await rowAction(t, 'shareOpen', SHARE, v);
  await t.need('shareConfirm');
  const preview = await t.text('sheet');
  t.check(preview.replace(/\D/g, '').includes('96170000022') && /Order steel/.test(preview) && /task=b_1\b/.test(preview),
    'a share must resolve the second Rana by member ID and show her tracking link');
  await t.closeSheet();
  const unknown = { id: 'ambiguous' };
  await t.need('delRow', unknown);
  if (await t.has('shareOpen', unknown)) await t.click('shareOpen', unknown);
  const hint = [await t.text('delRow', unknown), await t.text('sheet'), await t.feedback()].join(' ');
  t.check(/choose|pick|same name|which|two team|ambiguous|confirm owner/i.test(hint) && !await t.has('shareConfirm'),
    'an ambiguous name needs an owner choice before sharing: ' + hint);
  if (await t.has('sheet')) await t.closeSheet();
  t.check(!(await sends(t)).length && await t.proj() === before, 'cancelled or ambiguous shares modified a plan or opened a handoff');
  await t.tap('delPeople', /people|by person/i);
  for (const id of ['a_1', 'b_1', 'b_2']) t.check(await t.count('delRow', { id }) === 1, id + ' must belong to exactly one person');
  await openDigest(t, 'tm_b');
  const message = await t.text('sheet');
  t.check(/buyer/i.test(message) && message.replace(/\D/g, '').includes('96170000022') && /last contact/i.test(message),
    'digest preview needs the correct role, phone number and contact history');
  await t.tap('digestEdit', /edit message/i);
  const draft = await t.value('digestText');
  t.check(draft && /Order steel/.test(draft) && /Check quote/.test(draft) && !/Inspect press|Audit payroll|task=a_1|task=ambiguous/.test(draft),
    'the second digest must contain both and only her assignments');
  const edited = 'Please confirm quantities.\n' + draft;
  await t.type('digestText', edited);
  await t.tap('shareConfirm', OPEN_WHATSAPP);
  const opened = await sends(t);
  t.check(opened.length === 1 && opened[0].startsWith('open https://wa.me/96170000022?') &&
    new URL(opened[0].slice(5)).searchParams.get('text') === edited, 'the mocked handoff must use the edited digest for the second Rana only');
  t.check((await t.reminders()).every(r => r.delegationStatus === 'assigned'), 'opening a digest implied delivery');
  await t.tap('digestSent', /^i sent it/i);
  await t.reload();
  const rows = await t.reminders();
  t.check(rows.length === 4 && sameSet(rows.filter(r => r.delegationStatus === 'sent').map(r => r.id), ['b_1', 'b_2']) &&
    rows.filter(r => !r.id.startsWith('b_')).every(r => r.delegationStatus === 'assigned' && !r.taskToken),
    'confirming the digest must only provision and mark sent the two assignments for the selected member');
}, { vps: ['phone'], out: ['open https://wa.me/96170000022?'] });

async function openDigest(t, member) {
  const opened = (await sends(t)).length;
  t.check(await t.count('digest', { member }) === 1, 'one digest action expected for ' + member);
  await t.click('digest', { member });
  t.check((await sends(t)).length === opened, 'the digest must show a preview before a handoff');
  await t.need('shareConfirm');
}

// Both forms expose the same two names. Choose Sales by its unit, then
// independently check the visible label, selection and stored member ID.
async function pickSales(t, form) {
  const selector = `[data-${form}-pick-person]`;
  const labels = await t.texts(selector);
  t.check(labels.some(label => /karim/i.test(label) && /plant/i.test(label)) &&
    labels.some(label => /karim/i.test(label) && /sales/i.test(label)), form + ' must distinguish both Karims: ' + J(labels));
  await t.click(selector + `[data-${form}-pick-bu="trading"]`);
  const pressed = await t.attrs(selector + '[aria-pressed="true"]', [`data-${form}-pick-id`]);
  const active = await t.attrs(selector + '.active', [`data-${form}-pick-bu`]);
  t.check(J(pressed) === J(['tm_2']) && J(active) === J(['trading']),
    form + ' needs Sales alone selected and highlighted, got ' + J([pressed, active]));
}

flow('w5-assign', 'Assign binds the selected Karim, shows only that recipient and never sends on save', 'karims', async t => {
  await t.tab('delegated');
  await t.click('assignOpen');
  await pickSales(t, 'studio');
  await t.type('assignTitle', 'Send quote');
  await t.click('assignSubmit');
  t.check(!await t.has('sheet') && !(await sends(t)).length, 'Assign and track must save without sharing');
  await t.reload();
  const rows = (await t.reminders()).filter(r => r.id !== 'linked');
  const added = rows[0];
  t.check(rows.length === 1 && added.assigneeId === 'tm_2' && added.assigneeName === 'Karim' &&
    added.delegationStatus === 'assigned' && !added.taskToken, 'wrong saved owner or link: ' + J(added?.assigneeId));
  if (!added) return;
  await t.tab('delegated');
  await rowAction(t, 'shareOpen', SHARE, { id: added.id });
  const preview = (await t.text('sheet') || '').replace(/\D/g, '');
  t.check(preview.includes('96170000002') && !preview.includes('96170000001'), 'preview must target Sales alone');
}, { vps: ['phone'] });

flow('w5-owner', 'Plan details confirms a namesake change before retiring the previous staff link and evidence', 'karims', async t => {
  const v = { id: 'linked' };
  const current = async () => byId(await t.reminders()).get(v.id);
  await t.tab('delegated');
  const before = await current();
  await t.click('rowOpen', v);
  await pickSales(t, 'wb');
  await t.click('detailSave'); // Native dialog dismissed by the harness.
  const prompt = t.log.dialogs[0] || '';
  t.check(/confirm:.*karim/i.test(prompt) && /sales/i.test(prompt) && /link/i.test(prompt) && /note|progress/i.test(prompt),
    'missing owner, link or evidence warning: ' + prompt);
  t.check(J(await current()) === J(before), 'cancelling a namesake change modified the record');
  if (await t.has('detailSave')) {
    t.acceptDialogs = true;
    try { await t.click('detailSave'); } finally { t.acceptDialogs = false; }
  }
  t.check(t.log.dialogs.length === 2 && !await t.has('detailSave'), 'accept must confirm the same pending choice');
  await t.reload();
  const after = await current();
  t.check(after.assigneeId === 'tm_2' && after.assigneeName === 'Karim' && after.delegationStatus === 'assigned' &&
    !after.taskToken && !after.staffNote && !after.staffUpdatedAt, 'owner change kept the old link, owner or evidence');
  await t.tab('delegated');
  await rowAction(t, 'shareOpen', SHARE, v);
  const preview = await t.text('sheet') || '';
  t.check(preview.replace(/\D/g, '').includes('96170000002') && /task=linked&token=/.test(preview) && !/old-plant-link|Plant only/.test(preview),
    'a new share must preview a different link and no previous evidence');
  await t.closeSheet();
  t.check(!(await current()).taskToken && !(await sends(t)).length, 'preview alone must not provision the new link or send');
}, { vps: ['phone'] });

flow('w5-ambiguous', 'People never offers a digest for an unbound shared name', 'twins', async t => {
  await t.tab('delegated');
  await t.click('delPeople');
  const keys = await t.attrs('[data-act="person-digest"]', ['data-person-key']);
  t.check(sameSet(keys, ['id:tm_a', 'id:tm_b']), 'only known recipients can have digests: ' + J(keys));
  t.check(!await t.has('section:has([data-row-id="ambiguous"]) > .dl-person-head [data-act="person-digest"]'),
    'the unresolved assignment has a digest action');
}, { vps: ['phone'] });

// Both Karims hand off to the same numberless WhatsApp URL. Exercise the
// real owner switch (which clears the link) and each identity field alone.
for (const via of ['open', 'copy']) {
  for (const [change, patch, phone = ''] of [
    ['unchanged', {}],
    ['namesake', { assigneeId: 'tm_2', taskToken: '' }],
    ['member', { assigneeId: 'tm_2' }],
    ['name', { assigneeName: 'Kamal' }],
    ['phone', {}, '+961 70 000 011'],
    ['rotated', { taskToken: 'rotated-token' }],
    ['revoked', { taskToken: '' }]
  ]) {
    const stale = change !== 'unchanged';
    flow('w5-share-' + via + '-' + change, 'Single share via ' + via + ' with ' + change + ' details requires the original recipient and link', 'singleShare', async t => {
      assert.ok(await t.ev(`(() => {
        __t.copies = [];
        const mock = { async writeText(url) { __t.copies.push(url); } };
        Object.defineProperty(navigator, 'clipboard', { value: mock });
        return navigator.clipboard === mock;
      })()`), 'mock clipboard unavailable');
      await t.tab('delegated');
      await rowAction(t, 'shareOpen', SHARE, { id: 'single' });
      t.check(/Karim.*Plant/i.test(await t.text('sheet')), 'preview must identify Karim Plant');
      await t.click(via === 'open' ? 'shareConfirm' : '[data-act="copy-link"][data-id="single"]');
      await t.need('shareSent');
      const [opened] = await t.reminders();
      const handoff = await sends(t), copies = await t.ev('__t.copies');
      const payload = via === 'open' ? decodeURIComponent(handoff[0] || '') : copies[0] || '';
      t.check(via === 'open' ? handoff.length === 1 && handoff[0].startsWith('open https://wa.me/?') && !copies.length
        : !handoff.length && copies.length === 1, 'expected exactly one mocked ' + via);
      t.check(opened.taskToken && payload.includes('?task=single&token=' + opened.taskToken), 'handoff must include the saved staff link');
      t.check(opened.delegationStatus === 'assigned' && !opened.ownerStatusAt, 'handoff alone marked the task sent');

      if (stale) {
        await t.ev(`(() => {
          const key = 'theo_command_state_v1', oldValue = localStorage.getItem(key), s = JSON.parse(oldValue);
          Object.assign(s.reminders.find(r => r.id === 'single'), ${J(patch)});
          s.teamRoster.find(m => m.id === 'tm_1').phone = ${J(phone)};
          s.updatedAt = Date.now();
          const newValue = JSON.stringify(s);
          localStorage.setItem(key, newValue);
          window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));
        })()`);
        await sleep(250);
      }
      if (!stale || await t.has('shareSent')) await t.click('shareSent');
      if (stale) t.check(!await t.has('shareSent') && /changed|updated|check again|review/i.test([await t.feedback(), await t.text('sheet')].join(' ')),
        'stale share needs a warning or a refreshed preview');
      t.check(J(await sends(t)) === J(handoff) && J(await t.ev('__t.copies')) === J(copies), 'confirmation repeated the handoff');
      await t.reload();
      const stored = await t.ev("JSON.parse(localStorage.getItem('theo_command_state_v1'))");
      const saved = byId(stored.reminders).get('single'), expected = { ...opened, ...patch };
      t.check(stored.reminders.length === 1 && ['assigneeId', 'assigneeName', 'taskToken'].every(k => saved[k] === expected[k])
        && byId(stored.teamRoster).get('tm_1').phone === phone, 'confirmation overwrote the recipient or link');
      t.check(stale ? saved.delegationStatus === 'assigned' && !saved.ownerStatusAt : saved.delegationStatus === 'sent' && saved.ownerStatusAt > 0,
        stale ? 'stale confirmation marked the task sent' : 'valid confirmation did not persist');
    }, { vps: ['phone'], out: via === 'open' ? ['open https://wa.me/?'] : [] });
  }
}

// A cleared token is distinct from a replacement. The preview's temporary
// token must not stand in for a staff link revoked after the handoff.
for (const [change, collection, id, field, value] of [
  ['recipient', 'teamRoster', 'tm_b', 'phone', '+961 70 000 033'],
  ['token', 'reminders', 'b_1', 'taskToken', 'rotated-token'],
  ['revoked', 'reminders', 'b_1', 'taskToken', '']
]) {
  flow('w5-digest-' + change, 'A change to ' + field + ' invalidates the open digest even if its item IDs match', 'twins', async t => {
    await t.tab('delegated');
    await t.click('delPeople');
    await openDigest(t, 'tm_b');
    await t.click('shareConfirm');
    await t.need('digestSent');
    const handoff = await sends(t);
    const opened = byId(await t.reminders()).get('b_1');
    t.check(handoff.length === 1 && opened.taskToken && decodeURIComponent(handoff[0]).includes(opened.taskToken),
      'missing mocked handoff or original token');
    // A second owner tab changes one field while the first is away.
    await t.ev(`(() => {
      const key = 'theo_command_state_v1', oldValue = localStorage.getItem(key), s = JSON.parse(oldValue);
      s[${J(collection)}].find(r => r.id === ${J(id)})[${J(field)}] = ${J(value)};
      s.updatedAt = Date.now();
      const newValue = JSON.stringify(s);
      localStorage.setItem(key, newValue);
      window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue }));
    })()`);
    await sleep(250);
    if (await t.has('digestSent')) await t.click('digestSent');
    t.check(!await t.has('digestSent') && /changed|updated|check again|review/i.test([await t.feedback(), await t.text('sheet')].join(' ')),
      'stale digest needs a warning or a refreshed preview');
    t.check(J(await sends(t)) === J(handoff), 'confirmation opened another handoff');
    await t.reload();
    const stored = await t.ev("JSON.parse(localStorage.getItem('theo_command_state_v1'))");
    t.check(stored.reminders.length === 4 && stored.reminders.every(r => r.delegationStatus === 'assigned' && !r.ownerStatusAt),
      'a stale confirmation marked one or more tasks sent');
    t.check(byId(stored[collection]).get(id)[field] === value, 'stale confirmation overwrote the new ' + field);
  }, { vps: ['phone'], out: ['open https://wa.me/96170000022?'] });
}

flow('assignment-journey', 'An assignment from creation to verification: one record; a share that is previewed, cancelled or abandoned stays assigned; only "I sent it" marks it sent; staff done; owner review', 'team', async (t) => {
  await t.tab('delegated');
  const start = await t.reminders();
  const stage = async (id) => byId(await t.reminders()).get(id).delegationStatus || 'assigned';
  // 1. Create with the short form. Internal only; tapped twice.
  if (!(await t.has('assignTitle'))) await t.tap('assignOpen', /^(\+ ?)?assign\b/i);
  await t.fill('assignPerson', /person|who|assign to|name/i, 'Karim');
  await t.fill('assignTitle', /deliver|what|task|title/i, 'Revised price list for Korri');
  const form = (await t.text('assignSummary')) || (await t.text('sheet')) || (await t.ev(`__t.txt(document.querySelector(${J(SEL.view)}))`));
  t.check(/today|tomorrow|\b\d{1,2}:\d{2}\b/i.test(form), `the assign form must show a deadline summary (it reads "${String(form).slice(0, 80)}")`);
  await t.doubleTap('assignSubmit', /assign (&|and) track|^assign$|^save$/i);
  await t.until(async () => (await t.reminders()).length > start.length);
  await sleep(500);
  const made = newOnes(start, await t.reminders());
  t.check(made.length === 1, `tapping Assign twice created ${made.length} assignments, expected 1`);
  if (!made[0]) return;
  const v = { id: made[0].id };
  const count = async () => (await t.reminders()).length - start.length;
  t.check(made[0].assigneeName === 'Karim' && (await stage(v.id)) === 'assigned', `saved for ${made[0].assigneeName} as "${await stage(v.id)}", expected Karim, assigned`);
  t.check((await sends(t)).length === 0, 'assigning must not send anything');
  if (await t.has('sheet')) await t.closeSheet();
  // 2. Share: a preview of recipient, text and link. Cancelled: nothing opened, nothing claimed.
  const saved = await t.proj();
  await rowAction(t, 'shareOpen', SHARE, v);
  if (!(await t.until(() => t.sees('shareConfirm', OPEN_WHATSAPP), 1500))) {
    if (!(await sends(t)).length) throw new Pending(`shareConfirm (or a control labelled ${OPEN_WHATSAPP})`);
    return t.check(false, 'the message was sent at once, with no preview of recipient, text and link');
  }
  const preview = (await t.text('sheet')) || '';
  t.check(/karim/i.test(preview) && preview.replace(/\D/g, '').includes('96170000001'), 'the share preview must show the recipient and number');
  t.check(/revised price list for korri/i.test(preview) && /task=/.test(preview), 'the share preview must show the message and the tracking link');
  await t.closeSheet();
  t.check((await sends(t)).length === 0 && (await t.proj()) === saved, 'cancelling the share must open nothing and leave the assignment as assigned');
  // 3. Open WhatsApp, tapped twice: one handoff, and the assignment is still not marked sent.
  await rowAction(t, 'shareOpen', SHARE, v);
  await t.doubleTap('shareConfirm', OPEN_WHATSAPP);
  await t.until(async () => (await sends(t)).length > 0);
  await sleep(500);
  const first = await sends(t);
  const handed = byId(await t.reminders()).get(v.id);
  t.check(handed.taskToken && decodeURIComponent(first[0] || '').includes('task=' + encodeURIComponent(v.id) + '&token=' + handed.taskToken),
    'the handoff must contain the tracking link for the one stored assignment');
  t.check(first.length === 1 && first[0].startsWith('open https://wa.me/96170000001') && decodeURIComponent(first[0]).includes('Revised price list for Korri'), `tapping Open WhatsApp twice opened it ${first.length} times (${(first[0] || '').slice(0, 50)}), expected once, to Karim`);
  t.check((await stage(v.id)) === 'assigned', `after tapping Open WhatsApp twice the assignment is "${await stage(v.id)}"; it must stay assigned until the owner confirms it was sent`);
  t.check(!/delivered|was seen|read by/i.test(`${(await t.text('sheet')) || ''} ${await t.feedback()}`), 'the app must not claim the message was delivered or read');
  // 4. Abandoned: leave without confirming. Still assigned, still one record.
  if (await t.has('sheet')) await t.closeSheet();
  t.check((await stage(v.id)) === 'assigned' && (await count()) === 1, `after an abandoned handoff the assignment is "${await stage(v.id)}" with ${await count()} new records, expected assigned and 1`);
  await t.reload();
  await t.tab('delegated');
  t.check((await stage(v.id)) === 'assigned', 'an abandoned handoff must still be assigned after a reload');
  const abandoned = byId(await t.reminders()).get(v.id);
  t.check((await count()) === 1 && !await t.has('shareSent') && (abandoned.ownerStatusAt || 0) === (made[0].ownerStatusAt || 0),
    'abandoning the preview must not duplicate the assignment or record a contact');
  // 5. Retry, then the owner confirms "I sent it": now sent, still one assignment.
  await rowAction(t, 'shareOpen', SHARE, v);
  await t.tap('shareConfirm', OPEN_WHATSAPP);
  await t.until(async () => (await sends(t)).length > 0);
  await sleep(1800); // the owner comes back from WhatsApp before confirming
  t.check(/^i sent it\b/i.test(await t.text('shareSent')), 'the handoff needs explicit "I sent it" confirmation');
  await t.doubleTap('shareSent', /^i sent it/i);
  t.check(await t.until(async () => (await stage(v.id)) === 'sent'), `after "I sent it" the assignment is "${await stage(v.id)}", expected sent`);
  t.check((await sends(t)).length === 1 && (await count()) === 1, `the retry opened WhatsApp ${(await sends(t)).length} times and left ${await count()} new records, expected 1 and 1`);
  if (await t.has('sheet')) await t.closeSheet();
  const contact = byId(await t.reminders()).get(v.id).ownerStatusAt;
  await t.reload();
  await t.tab('delegated');
  t.check(await stage(v.id) === 'sent' && contact >= NOW && byId(await t.reminders()).get(v.id).ownerStatusAt === contact && await count() === 1,
    'one explicitly confirmed contact must survive reload on the original assignment');
  // 6. Staff reports done (what the staff link does): awaiting verification, not complete.
  await staffReport(t, v.id, 'Sent to the client');
  t.check(await t.until(async () => STAFF_DONE.test((await t.text('delRow', v)) || '')), `after the staff update the row reads "${await t.text('delRow', v)}", expected staff reported done`);
  t.check(byId(await t.reminders()).get(v.id).completed !== true, 'a staff update must not complete the assignment');
  // 7. Owner review, then verified.
  await rowAction(t, 'delVerify', /verify|review/i, v);
  t.check(await t.until(() => t.sees('verifyConfirm', VERIFY_CONFIRM), 1500), 'verifying must open a review step first');
  t.check(byId(await t.reminders()).get(v.id).completed !== true, 'opening the review must not complete the assignment');
  t.check(/Sent to the client/.test(await t.text('sheet')), 'verification must show the staff evidence before approval');
  await t.doubleTap('verifyConfirm', VERIFY_CONFIRM);
  t.check(await t.until(async () => byId(await t.reminders()).get(v.id).completed === true), 'confirming the review must complete the assignment');
  const verified = byId(await t.reminders()).get(v.id);
  t.check(verified.delegationStatus === 'verified' && verified.completedAt >= contact &&
    J(changed(saved, await t.proj())) === J([v.id]) && !(await sends(t)).length,
    'only the reviewed assignment may be verified and this must not reopen a handoff');
  await t.reload();
  const kept = newOnes(start, await t.reminders());
  t.check(kept.length === 1 && kept[0].id === v.id && kept[0].completed && kept[0].delegationStatus === 'verified' &&
    kept[0].completedAt === verified.completedAt && kept[0].staffNote === 'Sent to the client', 'the verified ID and evidence must survive reload once');
  await t.lens('completed');
  t.check(await t.count('row', v) === 1, 'Done must contain the verified assignment exactly once');
  await t.tab('delegated');
  // 8. Someone with no phone number: the preview says so and offers another way; cancelling opens nothing.
  const opened = (await sends(t)).length;
  await rowAction(t, 'shareOpen', SHARE, { id: 'd_seen' });
  if (t.check(await t.until(() => t.sees('shareConfirm', OPEN_WHATSAPP), 1500), 'a missing phone number still needs a preview')) {
    const none = (await t.text('sheet')) || '';
    t.check(/no (phone|number)|none saved|missing|add .{0,30}number/i.test(none) && /copy (the )?link/i.test(none), 'with no phone number the preview must say so and offer the link instead');
    await t.closeSheet();
  }
  t.check((await sends(t)).length === opened && (await stage('d_seen')) === 'seen', 'a cancelled share to someone with no number must open nothing and change nothing');
}, { out: ['open https://wa.me/96170000001?'] });

flow('delegation-kept', 'Person digests, register, roster, business filter and history stay reachable; a digest is previewed, and only "I sent it" marks its items sent', 'team', async (t) => {
  await t.tab('delegated');
  const stage = async (id) => byId(await t.reminders()).get(id).delegationStatus || 'assigned';
  for (const [key, re] of [['delPeople', /people/i], ['delPipeline', /pipeline/i], ['delHistory', /completed|history|verified/i], ['delTools', /roster.*register/i]]) {
    t.check(re.test(await t.text(key)), key + ' must be labelled and one tap away');
  }
  await t.click('delPipeline');
  await t.need('delRow', { id: 'd_working' });
  await t.click('delHistory');
  await t.need('delRow', { id: 'd_verified' });
  t.check(!await t.has('delRow', { id: 'd_done' }), 'an unverified staff report must stay out of Verified');
  await t.click('delTools');
  t.check(/roster/i.test(await t.text('roster')) && /register/i.test(await t.text('delRegister')), 'menu must label both roster and register');
  await t.click('delRegister');
  await t.need('delRow', { id: 'd_assigned' });
  await t.click('delBack');
  await t.tap('delBu', /^(trading|korri)/i, { bu: 'trading' });
  t.check(await t.until(async () => (await t.has('delRow', { id: 'd_blocked' })) && !(await t.has('delRow', { id: 'd_done' }))), 'the Trading filter must list Trading work only');
  await t.tap('delBuAll', /^all\b/i, { bu: 'all' });
  t.check(await t.until(() => t.has('delRow', { id: 'd_done' })), 'clearing the business filter must bring the other units back');
  // Karim's digest: preview, cancel, open (not yet sent), then "I sent it".
  await t.tap('delPeople', /people|by person/i);
  const before = await t.proj();
  await openDigest(t, 'tm_1');
  const preview = (await t.text('sheet')) || '';
  t.check(/karim/i.test(preview) && /check mixer 4 bearings/i.test(preview), 'the digest preview must show the recipient and the assignments it lists');
  t.check(!/confirm cement delivery|approve payroll run/i.test(preview), 'reports and verified work must stay out of nudges');
  await t.closeSheet();
  t.check((await sends(t)).length === 0 && (await t.proj()) === before, 'cancelling a digest must open nothing and change nothing');
  await openDigest(t, 'tm_1');
  await t.doubleTap('shareConfirm', OPEN_WHATSAPP);
  await t.until(async () => (await sends(t)).length > 0);
  await sleep(500);
  t.check((await sends(t)).length === 1, `tapping Open WhatsApp twice on a digest opened it ${(await sends(t)).length} times, expected once`);
  t.check((await stage('d_assigned')) === 'assigned', `after tapping Open WhatsApp twice on a digest its items are "${await stage('d_assigned')}"; they must stay as they were until the owner confirms it was sent`);
  if ((await stage('d_assigned')) === 'assigned') {
    await sleep(1800); // the owner comes back from WhatsApp before confirming
    await t.tap('digestSent', /^i sent it|mark (as )?(sent|shared)/i);
    t.check(await t.until(async () => (await stage('d_assigned')) === 'sent'), 'after "I sent it" the unsent items in the digest must be marked sent');
  }
  t.check((await stage('d_working')) === 'working' && (await stage('d_done')) === 'done', 'a digest must not move items that are already further along');
  if (await t.has('sheet')) await t.closeSheet();
  await t.click('delTools');
  await t.click('roster');
  await t.need('sheet');
  const roster = (await t.text('sheet')) || '';
  t.check(/karim/i.test(roster) && /jad/i.test(roster), 'the roster must list the team');
  await t.closeSheet();
}, { vps: ['phone'], out: ['open https://wa.me/96170000001?'] });

flow('repeated-taps', 'Tapping twice completes or verifies once and touches no other plan', 'populated', async (t) => {
  await t.tab('tasks');
  const before = await t.proj();
  const v = { id: 'p_today_1' };
  await t.need('rowToggle', v);
  await t.doubleTap('rowToggle', null, v);
  await sleep(2600); // past any undo grace period
  t.check(byId(await t.reminders()).get(v.id).completed === true, 'a double tap on the checkbox must leave the task completed, not toggle it back');
  t.check(J(changed(before, await t.proj())) === J([v.id]), `a double tap changed [${changed(before, await t.proj())}], expected only the tapped task`);
  const mid = await t.proj();
  const ready = { id: 'p_ready_hold' };
  await t.click('verify', ready);
  await t.doubleTap('verifyConfirm', VERIFY_CONFIRM);
  t.check(await t.until(async () => byId(await t.reminders()).get(ready.id).completed === true), 'a double tap on Verify and complete must complete the item');
  await sleep(600);
  t.check(J(changed(mid, await t.proj())) === J([ready.id]), `a double tap on Verify changed [${changed(mid, await t.proj())}], expected only that item`);
}, { vps: ['phone'] });
flow('stress-lists', 'With 100 active plans, Tasks and Delegation stay inside the screen, keep long names inside their rows, label missing owners and keep expired holds under Ready', 'stress100', async (t, fx) => {
  for (const tab of ['tasks', 'delegated']) {
    const t0 = Date.now();
    await t.tab(tab);
    const ms = Date.now() - t0;
    const m = await t.ev(`(() => {
      const vw = innerWidth;
      const rows = __t.all(${J(`${SEL.view} [data-row-id], ${SEL.view} [data-del-card-id]`)});
      const past = (b, edge) => b.right > edge + 1;
      return {
        overflow: document.documentElement.scrollWidth - vw,
        rows: rows.length,
        wide: rows.filter((r) => past(r.getBoundingClientRect(), vw) || r.getBoundingClientRect().left < -1).length,
        spill: rows.filter((r) => [...r.querySelectorAll('*')].some((c) => !c.children.length && __t.shown(c) && past(c.getBoundingClientRect(), r.getBoundingClientRect().right))).length
      };
    })()`);
    t.check(ms < 2500, `${tab} took ${ms} ms to open with 100 plans`);
    t.check(m.rows > 0 && m.overflow <= 0, `${tab} shows ${m.rows} rows and scrolls sideways by ${m.overflow}px`);
    t.check(m.wide === 0, `${tab}: ${m.wide} rows run past the screen edge`);
    t.check(m.spill === 0, `${tab}: ${m.spill} rows have text or controls spilling outside the row`);
  }
  await t.need('delRow', { id: 's_04' });
  const lone = await t.text('delRow', { id: 's_04' });
  t.check(/unassigned|no owner|nobody|no one/i.test(lone), `a follow-up with no owner reads "${lone.slice(0, 80)}"`);
  await t.tab('tasks');
  let verify = 0;
  for (const id of fx.expired) if (await t.has('verify', { id })) verify += 1;
  t.check(verify === fx.expired.length, `${verify} of ${fx.expired.length} expired holds offer Verify in Tasks`);
});

const TODAY_FIXTURES = require('./verify_planner_today.cjs')({
  flow, plan, hold, day, NOW, HOUR, TODAY, TUESDAY, ROSTER, FAKE_MIC, q, J, sleep, sameSet, changed
});

// ---------------------------------------------------------------- run
function list() {
  console.log('Selector contract (key: selector list, Wave 2 markup first, build 45.0.6 fallback after):');
  for (const [k, v] of Object.entries(SEL)) console.log(`  ${k.padEnd(15)} ${v}`);
  console.log('  Also read: data-count-today, data-count-earlier, data-count-total, data-count-done and data-selected-date on #view-planning; data-id on every control that belongs to one plan.');
  console.log(`\nFlows (${FLOWS.length}):`);
  for (const f of FLOWS) console.log(`  ${f.id.padEnd(19)} [${f.fixture}, ${f.vps.join('+')}] ${f.req}`);
}

async function main() {
  if (flag('--list')) return list();
  const fixtures = buildFixtures();
  const swVer = (fs.readFileSync(path.join(APP_ROOT, 'sw.js'), 'utf8').match(/CACHE_NAME\s*=\s*'bhf-planner-v([\d.]+)'/) || [])[1] || '';
  let commit = '';
  try {
    commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: APP_ROOT, encoding: 'utf8' }).trim();
    if (execFileSync('git', ['status', '--porcelain', '--', 'index.html', 'js', 'css', 'sw.js', 'manifest.json'], { cwd: APP_ROOT, encoding: 'utf8' }).trim()) commit += '+uncommitted';
  } catch {}
  const file = path.join(OUT, 'inventory.json');
  if (fs.existsSync(file) && !flag('--overwrite')) {
    const old = JSON.parse(fs.readFileSync(file, 'utf8'));
    assert.ok(old.suite === SUITE && old.app === APP_ROOT, `${file} was written by another suite version or for another app. Keep it: choose a different --out (or pass --overwrite).`);
  }
  const shotsDir = path.join(OUT, 'shots');
  if (!ONLY.length) fs.rmSync(shotsDir, { recursive: true, force: true });
  fs.mkdirSync(shotsDir, { recursive: true });

  // Every view for the two main fixtures in both themes; the 100-plan fixture for the busy lists only.
  const plans = SMOKE
    ? [{ fixture: 'backlog22', vps: ['phone'], themes: ['light'], views: ['day'] }]
    : [{ fixture: 'backlog22' }, { fixture: 'populated' }, { fixture: 'stress100', themes: ['light'], views: ['day', 'tasks', 'delegation'] }];
  const matrix = [];
  for (const m of plans) {
    const views = VIEWS.filter((v) => (!m.views || m.views.includes(v.name)) && (!VIEW_FILTER.length || VIEW_FILTER.includes(v.name)));
    for (const vp of m.vps || Object.keys(VIEWPORTS)) {
      for (const theme of m.themes || THEMES) if (views.length && wanted(`${m.fixture}-${vp}-${theme}`)) matrix.push({ fixture: m.fixture, vp, theme, views });
    }
  }
  const runs = [];
  const flows = [];
  const findings = []; // redesign targets the layout misses (expected before the redesign lands)
  const defects = []; // things that are broken in the app (fail the run after the results are saved)
  const labels = {};
  const seenAttrs = new Set();
  const relayOps = new Set();
  const blockedHosts = new Set();
  const routes = [];
  const keyboard = [];
  let fontNote = '';

  const browser = await launch('planner-layout');
  try {
    const { cdp, base } = browser;

    // Checks the page only read from the (mocked) relay, apart from the calls a flow declares.
    const finish = (t, name, allow = []) => {
      const writes = t.log.relayOps.filter((op) => op !== 'get_control' && !allow.includes(op));
      t.log.relayOps.forEach((op) => relayOps.add(op));
      t.log.blockedHosts.forEach((h) => blockedHosts.add(h));
      assert.deepStrictEqual(writes, [], `${name}: unexpected calls to the (mocked) relay`);
      return pageErrors(t);
    };

    // ---- layout matrix
    for (const { fixture, vp, theme, views } of matrix) {
      const viewport = VIEWPORTS[vp];
      const { state, expect } = fixtures[fixture];
      const t = await openPage(cdp, base, { viewport, theme, fixtureState: state });
      const group = `${fixture}-${vp}-${theme}`;
      try {
        for (const v of views) {
          const id = `${group}-${VIEWS.indexOf(v) + 1}-${v.name}`;
          await t.tab(v.tab);
          if (v.mode) await t.lens(v.mode);
          await t.waitFor(`(() => { const el = document.querySelector(${J(SEL.view)}); return !!el && el.dataset.view === '${v.tab}' && el.children.length > 0; })()`, id);
          await t.ev(`void ((document.getElementById('cmd-stage') || document.scrollingElement).scrollTop = 0)`);
          await sleep(350);
          const p = await t.ev(`(${probe})(${J(PROBE_SEL)})`);
          const shot = await t.shoot(path.join(shotsDir, `${id}.png`));
          let full = null;
          if (p.bounds.stageScroll > 0) {
            // Second capture with the viewport grown to the content height, to show what sits below the fold.
            await t.setViewport(viewport.height + Math.min(p.bounds.stageScroll, 8000));
            await sleep(300);
            full = await t.shoot(path.join(shotsDir, `${id}-full.png`));
            await t.setViewport();
            await sleep(200);
          }

          // Hard checks: the render itself must be sound.
          const scale = viewport.mobile ? 2 : 1;
          assert.ok(p.gateHidden, `${id}: sign-in gate must stay hidden for the seeded device`);
          assert.strictEqual(p.activeView, v.tab, `${id}: active view`);
          if (v.mode) assert.strictEqual(p.activeMode, v.mode, `${id}: active lens`);
          assert.strictEqual(p.theme, theme, `${id}: theme attribute`);
          assert.ok(theme === 'light' ? p.bgLuma > 170 : p.bgLuma < 80, `${id}: ${theme} background luma ${p.bgLuma}`);
          assert.deepStrictEqual([shot.width, shot.height], [viewport.width * scale, viewport.height * scale], `${id}: screenshot size`);
          assert.ok(shot.bytes > 8000, `${id}: screenshot looks blank (${shot.bytes} bytes)`);
          assert.ok(p.bounds.pageOverflowX <= 0, `${id}: page scrolls sideways by ${p.bounds.pageOverflowX}px`);
          assert.strictEqual(p.bounds.navButtons, 5, `${id}: five destinations must sit inside the viewport`);
          assert.ok(p.bounds.controls > 0 && Object.keys(p.actions.view).length > 0, `${id}: view has no controls`);
          const miss = (rule, value, target) => findings.push({ run: id, view: v.name, rule, value, target });
          if (v.tab === 'planning') {
            // Any count the screen states must be right; a count it no longer states is a finding.
            const c = p.counts;
            const want = { today: expect.day, total: expect.active, done: expect.done, tuesday: expect.tuesday, ...(v.mode === 'day' ? { earlier: expect.earlier } : {}) };
            for (const [k, n] of Object.entries(want)) if (c[k] !== null) assert.strictEqual(c[k], n, `${id}: ${k} count on screen`);
            if (v.mode === 'day') {
              for (const k of ['today', 'earlier']) if (c[k] === null) miss(`Day states the ${k} count`, 'not found', 'shown or data-count-' + k);
              if (c.rows !== c.distinctRows) miss('each plan appears once in Day', `${c.rows} rows for ${c.distinctRows} plans`, 'equal');
              if (c.selectedDate && c.selectedDate !== TODAY) miss('Day opens on Today', `selected "${c.selectedDate}"`, TODAY);
            }
          }

          // Redesign targets: recorded for the baseline, enforced with --strict.
          if (v.name === 'day' && vp === 'phone') {
            const fa = p.bounds.firstAction;
            if (!fa || fa.top > FIRST_ACTION_MAX_TOP || !fa.fits) miss('phone first action starts within 320px and fits above the dock', fa ? `top ${fa.top}, bottom ${fa.bottom}, usable to ${p.bounds.usableBottom}` : 'none', `top <= ${FIRST_ACTION_MAX_TOP}`);
          }
          if (v.name === 'day' && vp === 'desktop') {
            const tg = p.bounds.together;
            if (!tg.dateAndLoad || !tg.nextAction || !tg.backlog) miss('desktop date, load, next action and backlog visible together', J(tg), 'all true');
          }
          if (p.bounds.offscreen.length) miss('controls beyond the viewport edge', p.bounds.offscreen.join(', '), 'none');
          if (p.bounds.underToast) miss('controls covered by a floating notice', `${p.bounds.underToast}: ${p.bounds.underToastKeys.join(', ')}`, 0);
          if (p.bounds.banners.length) miss('no standing setup banners', p.bounds.banners.join(', '), 'none');
          if (vp === 'phone' && p.bounds.smallTargets) miss(`phone touch targets under ${MIN_TOUCH}px`, `${p.bounds.smallTargets} of ${p.bounds.controls}: ${p.bounds.small.join(', ')}`, 0);

          Object.assign(labels, { ...p.labels, ...labels });
          p.dataAttrs.forEach((a) => seenAttrs.add(a));
          fontNote = `${p.font}${p.webFontLoaded ? '' : ' (fallback; web fonts blocked)'}`;
          runs.push({ id, fixture, viewport: vp, theme, view: v.name, shot: `shots/${id}.png`, full: full ? `shots/${id}-full.png` : null, counts: p.counts, bounds: p.bounds, actions: p.actions });
        }
        assert.deepStrictEqual(finish(t, group), [], `${group}: console errors or uncaught exceptions`);
        console.log(`[PASS] ${group}: ${views.map((v) => v.name).join(', ')}`);
      } finally {
        await t.close();
      }
    }

    // ---- routes and keyboard shortcuts, once on the populated desktop fixture (read-only)
    if (!SMOKE && wanted('routes')) {
      const t = await openPage(cdp, base, { viewport: VIEWPORTS.desktop, fixtureState: fixtures.populated.state });
      try {
        const manifest = JSON.parse(fs.readFileSync(path.join(APP_ROOT, 'manifest.json'), 'utf8'));
        const wantedRoutes = [
          ...manifest.shortcuts.map((s) => [s.url.replace(/^\.\//, ''), new URL(s.url, 'http://x/').searchParams.get('tab'), false]),
          ['?prayer=1', 'prayers', false],
          ['?tab=score&close=1', 'score', true],
          ['?taskId=p_today_1', 'tasks', false]
        ];
        for (const [url, tab, sheet] of wantedRoutes) {
          await t.go(url);
          const opened = !sheet || (await t.appear('sheet', {}, 4000));
          const p = await t.ev(`(${probe})(${J(PROBE_SEL)})`);
          assert.strictEqual(p.activeView, tab, `route ${url} opens ${tab}`);
          assert.strictEqual(p.search, '', `route ${url} is cleared from the address after it is handled`);
          routes.push({ url, opens: p.activeView, sheetOpen: p.sheetOpen, sheetExpected: sheet });
          if (!opened) defects.push({ where: `route ${url}`, problem: 'the sheet this link should open did not open' });
          if (p.sheetOpen) await t.closeSheet();
        }
        await t.go('?tab=planning');
        await t.ev(`document.activeElement && document.activeElement.blur()`);
        await t.key('n');
        const sheet = await t.appear('sheet', {}, 1500);
        const focus = await t.ev(`__t.focusInfo(${J(SEL.sheet)})`);
        assert.ok(sheet || (focus && focus.key === SEL.captureInput), 'n opens New Plan or focuses the capture box');
        keyboard.push({ key: 'n', where: 'Planning or Tasks, not typing', result: sheet ? 'sheet opened' : 'capture box focused' });
        await t.key('Escape');
        assert.ok(await t.gone('sheet'), 'Escape closes the sheet');
        keyboard.push({ key: 'Escape', where: 'open sheet', result: 'sheet closed' });
        assert.strictEqual((await t.reminders()).length, fixtures.populated.state.reminders.length, 'route and keyboard checks must not add or remove plans');
        for (const error of finish(t, 'routes')) defects.push({ where: 'routes and keyboard pass', problem: error });
        console.log(`[${defects.length ? 'FAIL' : 'PASS'}] routes (${routes.length}) and keyboard (${keyboard.length})`);
      } finally {
        await t.close();
      }
    }

    // ---- Wave 2 flows
    for (const f of SMOKE ? [] : FLOWS) {
      for (const vp of f.vps) {
        const id = `flow:${f.id}@${vp}`;
        if (!wanted(id)) continue;
        const fx = fixtures[f.fixture];
        const run = { id, flow: f.id, viewport: vp, fixture: f.fixture, requirement: f.req, status: 'PASS', fails: [], pending: [] };
        const t = await openPage(cdp, base, { viewport: FLOW_VIEWPORTS[vp], fixtureState: fx.state, ...(f.page || {}) });
        t.check = (ok, msg) => { if (!ok) run.fails.push(msg); return Boolean(ok); };
        t.soft = async (key, vars) => { const ok = await t.appear(key, vars, 600); if (!ok) run.pending.push(key); return ok; };
        t.shows = async (want, when) => {
          const c = await t.counts();
          for (const [k, n] of Object.entries(want)) {
            if (c[k] === null) run.pending.push(`count:${k}`);
            else t.check(c[k] === n, `${when}: the screen says ${c[k]} ${k}, expected ${n}`);
          }
        };
        try {
          try {
            await f.run(t, fx, vp);
          } catch (e) {
            if (e instanceof Pending) run.pending.push(e.message);
            else run.fails.push(`stopped: ${String(e.message).split('\n')[0]}`);
          }
          await t.offline(false).catch(() => {});
          for (const e of finish(t, id, f.allow)) run.fails.push(`page error: ${e}`);
          const left = (await t.out().catch(() => [])).filter((o) => /^(open|share|push-subscribe)/.test(o) && !(f.out || []).some((p) => o.startsWith(p)));
          if (left.length) run.fails.push(`tried to leave the page: ${left.join(', ')}`);
          run.fails = [...new Set(run.fails)];
          run.pending = [...new Set(run.pending)];
          run.status = run.fails.length ? 'FAIL' : run.pending.length ? 'PENDING' : 'PASS';
          if (run.status !== 'PASS') {
            run.shot = `shots/${id.replace(/[:@]/g, '-')}.png`;
            await t.shoot(path.join(OUT, run.shot)).catch(() => {});
          }
        } finally {
          await t.close();
        }
        flows.push(run);
        console.log(`[${run.status}] ${id}${run.fails.map((m) => `\n         - ${m}`).join('')}${run.pending.length ? `\n         - needs: ${run.pending.join(', ')}` : ''}`);
      }
    }
  } finally {
    await browser.close().catch((err) => defects.push({ where: 'isolated browser cleanup', problem: err.message }));
  }

  const src = staticInventory();
  const rendered = new Set(runs.flatMap((r) => [...Object.keys(r.actions.view), ...Object.keys(r.actions.chrome)]).filter((k) => k.startsWith('act:')).map((k) => k.slice(4)));
  const count = (status) => flows.filter((f) => f.status === status).length;
  const inventory = {
    suite: SUITE,
    app: APP_ROOT,
    generatedAt: new Date().toISOString(),
    build: swVer,
    commit,
    mode: SMOKE ? 'smoke' : ONLY.length ? `only ${ONLY.join(',')}` : 'full',
    clock: { now: new Date(NOW).toISOString(), today: TODAY, tuesday: TUESDAY, timeZone: TIMEZONE },
    isolation: { browser: 'headless, fresh temporary profile', relay: `mocked; ops seen: ${[...relayOps].join(', ') || 'none'}`, blockedHosts: [...blockedHosts].sort(), outbound: 'window.open, share, push subscribe, geolocation and notifications are stand-ins', fonts: fontNote },
    viewports: FLOW_VIEWPORTS,
    themes: THEMES,
    views: VIEWS,
    fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, f]) => [k, { reminders: f.state.reminders.length, expect: f.expect, holds: f.holds }])),
    selectors: SEL,
    // "Not rendered" = only reachable through a sheet, an expanded row or another state; check those by hand.
    source: { ...src, actionsRenderedAtBaseline: [...rendered].sort(), actionsNotRenderedAtBaseline: src.actions.filter((a) => !rendered.has(a)), dataAttributesNotOnAVisibleControl: src.dataAttributes.filter((a) => !seenAttrs.has(a)) },
    routes,
    keyboard,
    labels: Object.fromEntries(Object.entries(labels).sort()),
    defects,
    flowSummary: { pass: count('PASS'), fail: count('FAIL'), pending: count('PENDING') },
    flows,
    findings,
    runs
  };
  fs.writeFileSync(file, JSON.stringify(inventory, null, 1));

  const byRule = {};
  for (const f of findings) byRule[f.rule] = (byRule[f.rule] || 0) + 1;
  for (const r of runs.filter((x) => x.view === 'day')) {
    const fa = r.bounds.firstAction;
    console.log(`  ${r.id}: today ${r.counts.today}, earlier ${r.counts.earlier}, all ${r.counts.total}, done ${r.counts.done}, first action ${fa ? `${fa.kind} at ${fa.top}px` : 'none'}, selected '${r.counts.selectedDate}'`);
  }
  const gated = findings.filter((f) => !STRICT_VIEWS.length || STRICT_VIEWS.includes(f.view));
  const byView = {};
  for (const f of findings) byView[f.view] = (byView[f.view] || 0) + 1;
  if (runs.length) console.log(`Layout targets missed: ${findings.length} (${Object.entries(byView).map(([k, n]) => `${k} ${n}`).join(', ') || 'none'})${Object.entries(byRule).map(([k, n]) => `\n  ${n} x ${k}`).join('')}`);
  if (flows.length) console.log(`Flows: ${count('PASS')} pass, ${count('FAIL')} fail, ${count('PENDING')} pending`);
  console.log(`App:         ${APP_ROOT} (build ${swVer}, ${commit})\nScreenshots: ${fs.readdirSync(shotsDir).length} in ${shotsDir}\nInventory:   ${file}`);
  if (defects.length) throw new Error(`results saved, but the run has ${defects.length} defect(s):\n${defects.map((d) => `  ${d.where}: ${d.problem}`).join('\n')}`);
  if (STRICT && (gated.length || count('FAIL') || count('PENDING'))) throw new Error(`--strict: ${gated.length} layout target(s) missed${STRICT_VIEWS.length ? ` in ${STRICT_VIEWS.join(', ')}` : ''}, ${count('FAIL')} flow(s) failed, ${count('PENDING')} pending`);
  console.log(`verify_planner_layout: ${SMOKE ? 'SMOKE FIXTURE PASSED' : `DONE (${runs.length} views, ${flows.length} flow runs${STRICT ? ', strict' : ''})`}`);
}

// Run as a script: the layout and flow suite. Required from another verifier (verify_planner_daily.cjs):
// only the harness is exported and nothing runs.
if (require.main === module) {
  main().catch((err) => {
    console.error(err);
    process.exit(1);
  });
} else {
  module.exports = { APP_ROOT, STRICT, ONLY, wanted, flag, arg, NOW, TIMEZONE, HOUR, TODAY, TOMORROW, day, VIEWPORTS, SEL, q, ROSTER, plan, hold, launch, openPage, pageErrors, sleep, J, Pending, MIME };
}
