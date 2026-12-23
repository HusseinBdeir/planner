'use strict';
// Planner daily verifier: Score, Evening Close, Prayers and staff report replay.
//   Calculation: the app's own score and prayer-time functions are lifted out of js/app.js and run
//                here against reference values recorded from the pre-redesign build (9109fe6), so
//                any change to the arithmetic or the Ja'fari timings shows up to the minute.
//   Flows:       score totals and trend, toggling the right day, reset with a cancellable
//                confirmation, midnight rollover, Evening Close (nothing moves before it is
//                confirmed, interrupted, repeated, top-three rule), the prayer schedule with Arabic
//                names, next-day Fajr, offset edits, method and place, and the stored format.
// Isolation is the layout verifier's: fresh headless profile, a clock that starts where each flow
// says and then runs, a seeded local ledger, a mocked relay, every other outside request blocked,
// and recorded stand-ins for notifications, push, location and window.open.
//
// Run:  node scripts/verify_planner_daily.cjs [options]
//   --app <dir>    app to test (default: this checkout), e.g. --app ../planner-c69-U
//   --out <dir>    output folder outside the repo (default: %TEMP%/planner46d-daily)
//   --strict       candidate gate: any FAIL or PENDING fails the run
//   --only <text>  run only checks whose id contains one of these comma-separated texts
//   --list         print the checks and the selectors they use, then exit
//   --record       print reference values from the app under test (used once, on 9109fe6)
// Results: PASS, FAIL (behaviour is wrong) or PENDING (a control the check needs was not found).
const assert = require('assert');
const fs = require('fs');
const os = require('os');
const path = require('path');
const vm = require('vm');
const H = require('./verify_planner_layout.cjs');
const dailyViews = { ...H.VIEWPORTS, narrow: { width: 360, height: 800, mobile: true }, laptop: { width: 1180, height: 820, mobile: false } };

const { APP_ROOT, STRICT, wanted, flag, arg, NOW, HOUR, TODAY, TOMORROW, day, SEL, q, plan, hold, sleep, J, Pending } = H;
const OUT = path.resolve(arg('--out') || path.join(os.tmpdir(), 'planner46d-daily'));
const at = (iso, hhmm) => Date.parse(`${iso}T${hhmm}:00+02:00`); // Beirut is UTC+2 in December

// ---------------------------------------------------------------- daily selectors
Object.assign(SEL, {
  scoreDay: '[data-score-date="{date}"]',
  scoreHero: '.sc-hero',
  scoreTotal: '.sc-hero .sc-total',
  scoreAverage: '.sc-weekbox .pl-sec-meta',
  scoreDayOn: '[data-score-date].is-on, [data-score-date][aria-pressed="true"], [data-score-date].active, [data-score-date][aria-selected="true"]',
  habit: '[data-set-habit="{g}:{id}:{v}"]',
  scoreMenu: '[data-act="sc-menu"]',
  scoreReset: '[data-act="sc-reset-ask"], #btn-score-reset',
  resetConfirm: '[data-act="sc-reset-confirm"]',
  prayerRow: '[data-prayer-row="{id}"]',
  prayerToggle: '[data-prayer-toggle="{id}"]',
  prayerSetup: '[data-act="pr-device"]',
  prayerDevice: '#pr-device',
  closeOpen: '.sc-hero .sc-close-btn[data-open-evening-close]',
  closeMenu: '[role="menu"] [data-open-evening-close]',
  closeScoreSummary: '#sheet-dialog .ec-score',
  closeScoreDetails: '#sheet-dialog [data-w4-drawer="ec-score"] > summary',
  closeHabit: '[data-ec-habit="{g}:{id}:{v}"]',
  closeTomorrow: '[data-ec-pin-tmrw="{id}"]',
  closeWeek: '[data-ec-defer-week="{id}"]',
  closeComplete: '[data-ec-complete]',
  prayerAdj: '[data-prayer-adj="{id}:{delta}"]',
  prayerMethod: '[data-prayer-method="{id}"]',
  prayerPreset: '[data-prayer-preset="{id}"]',
  prayerBadge: '#dock-badge-prayers, #top-badge-prayers'
});

// ---------------------------------------------------------------- reference values (pre-redesign build 9109fe6)
// Prayer rows: date, method, place, [fajr, dhuhr, maghrib] offsets in minutes, then the local times
// "fajr sunrise dhuhr sunset maghrib midnight" and the fajr / dhuhr / maghrib instants in epoch minutes.
const PLACES = {
  beirut: { locationName: 'Beirut, Lebanon', lat: 33.8938, lng: 35.5018, timeZone: 'Asia/Beirut' },
  najaf: { locationName: 'Najaf, Iraq', lat: 31.9959, lng: 44.3146, timeZone: 'Asia/Baghdad' },
  london: { locationName: 'London, UK', lat: 51.5074, lng: -0.1278, timeZone: 'Europe/London' },
  antigua: { locationName: "St. John's, Antigua", lat: 17.1274, lng: -61.8468, timeZone: 'America/Antigua' }
};
const PRAYER_CASES = [
  ...[0, 1, 2, 3, 4, 5, 6].map((i) => [day(i), 'jafari_leva', 'beirut', [0, 0, 0]]),
  ...['2026-03-28', '2026-03-29', '2026-06-21', '2026-10-25'].flatMap((d) => ['jafari_leva', 'jafari_lebanon', 'jafari_tehran'].map((m) => [d, m, 'beirut', [0, 0, 0]])),
  ...['najaf', 'london', 'antigua'].flatMap((p) => [TODAY, '2026-06-21'].map((d) => [d, 'jafari_leva', p, [0, 0, 0]])),
  [TODAY, 'jafari_lebanon', 'beirut', [0, 0, 0]],
  [TODAY, 'jafari_leva', 'beirut', [3, 0, 0]],
  [TODAY, 'jafari_leva', 'beirut', [5, -3, 20]],
  [TODAY, 'jafari_leva', 'beirut', [-20, 2, -20]]
];
const PRAYER_REF = {
  '2026-12-19 jafari_leva beirut 0,0,0': '05:19 06:38 11:36 16:32 16:49 22:55 | 29960839 29961216 29961529',
  '2026-12-20 jafari_leva beirut 0,0,0': '05:19 06:38 11:37 16:32 16:50 22:56 | 29962279 29962657 29962970',
  '2026-12-21 jafari_leva beirut 0,0,0': '05:20 06:39 11:37 16:33 16:50 22:56 | 29963720 29964097 29964410',
  '2026-12-22 jafari_leva beirut 0,0,0': '05:20 06:40 11:38 16:33 16:51 22:57 | 29965160 29965538 29965851',
  '2026-12-23 jafari_leva beirut 0,0,0': '05:21 06:40 11:38 16:34 16:51 22:57 | 29966601 29966978 29967291',
  '2026-12-24 jafari_leva beirut 0,0,0': '05:21 06:40 11:38 16:34 16:52 22:58 | 29968041 29968418 29968732',
  '2026-12-25 jafari_leva beirut 0,0,0': '05:21 06:41 11:39 16:35 16:52 22:58 | 29969481 29969859 29970172',
  '2026-03-28 jafari_leva beirut 0,0,0': '04:17 05:31 11:44 17:55 18:11 23:06 | 29577737 29578184 29578571',
  '2026-03-28 jafari_lebanon beirut 0,0,0': '04:07 05:31 11:44 17:55 18:11 23:01 | 29577727 29578184 29578571',
  '2026-03-28 jafari_tehran beirut 0,0,0': '04:09 05:31 11:44 17:55 18:13 23:02 | 29577729 29578184 29578573',
  '2026-03-29 jafari_leva beirut 0,0,0': '05:16 06:30 12:44 18:56 19:12 00:06 | 29579176 29579624 29580012',
  '2026-03-29 jafari_lebanon beirut 0,0,0': '05:06 06:30 12:44 18:56 19:12 00:01 | 29579166 29579624 29580012',
  '2026-03-29 jafari_tehran beirut 0,0,0': '05:07 06:30 12:44 18:56 19:14 00:02 | 29579167 29579624 29580014',
  '2026-06-21 jafari_leva beirut 0,0,0': '03:57 05:27 12:41 19:52 20:10 23:54 | 29700057 29700581 29701030',
  '2026-06-21 jafari_lebanon beirut 0,0,0': '03:43 05:27 12:41 19:52 20:10 23:48 | 29700043 29700581 29701030',
  '2026-06-21 jafari_tehran beirut 0,0,0': '03:45 05:27 12:41 19:52 20:13 23:49 | 29700045 29700581 29701033',
  '2026-10-25 jafari_leva beirut 0,0,0': '04:37 05:51 11:23 16:53 17:08 22:45 | 29881597 29882003 29882348',
  '2026-10-25 jafari_lebanon beirut 0,0,0': '04:27 05:51 11:23 16:53 17:08 22:40 | 29881587 29882003 29882348',
  '2026-10-25 jafari_tehran beirut 0,0,0': '04:29 05:51 11:23 16:53 17:11 22:41 | 29881589 29882003 29882351',
  '2026-12-19 jafari_leva najaf 0,0,0': '05:40 06:58 12:01 17:01 17:18 23:21 | 29960800 29961181 29961498',
  '2026-06-21 jafari_leva najaf 0,0,0': '03:30 04:57 12:06 19:12 19:29 23:21 | 29700030 29700546 29700989',
  '2026-12-19 jafari_leva london 0,0,0': '06:12 08:03 11:59 15:53 16:18 23:02 | 29961012 29961359 29961618',
  '2026-06-21 jafari_leva london 0,0,0': '11:05 04:43 13:03 21:22 21:50 04:13 | 29700605 29700723 29701250',
  '2026-12-19 jafari_leva antigua 0,0,0': '05:23 06:31 12:06 17:38 17:52 23:30 | 29961203 29961606 29961952',
  '2026-06-21 jafari_leva antigua 0,0,0': '04:23 05:35 12:10 18:44 18:59 23:33 | 29700503 29700970 29701379',
  '2026-12-19 jafari_lebanon beirut 0,0,0': '05:08 06:38 11:36 16:32 16:49 22:50 | 29960828 29961216 29961529',
  '2026-12-19 jafari_leva beirut 3,0,0': '05:22 06:38 11:36 16:32 16:49 22:57 | 29960842 29961216 29961529',
  '2026-12-19 jafari_leva beirut 5,-3,20': '05:24 06:38 11:33 16:32 17:09 22:58 | 29960844 29961213 29961549',
  '2026-12-19 jafari_leva beirut -20,2,-20': '04:59 06:38 11:38 16:32 16:29 22:45 | 29960819 29961218 29961509'
};
// Score rows: a stored day record and the total the pre-redesign build gives it.
const SCORE_CASES = {
  untouched: [{}, 50],
  oneDoOneSlip: [{ dos: { wake: 'full' }, donts: { series: 'slip' } }, 50],
  halfDo: [{ dos: { wake: 'half' } }, 55],
  oldNames: [{ dos: { social: 'full' }, donts: { games: 'broken', nsfw: 'half' } }, 45],
  everything: [{ dos: { wake: 'full', work: 'full', skills: 'full', fitness: 'full', socializing: 'full' }, donts: {} }, 100],
  nothing: [{ dos: {}, donts: { videogames: 'slip', series: 'slip', music: 'slip', socialmedia: 'slip', adult18: 'slip' } }, 0],
  mixed: [{ dos: { work: 'full', fitness: 'half' }, donts: { music: 'half', socialmedia: 'slip' } }, 50],
  unknownValues: [{ dos: { wake: 'yes', work: 'full' }, donts: { series: 'maybe' } }, 60]
};
// Stored shape that must not change (plan: no changes to the storage format).
const FORMAT = {
  state: ['reminders', 'deletedIds', 'dailyScores', 'teamRoster', 'prayerConfig', 'notifPrefs', 'learnedRouting', 'updatedAt'],
  day: ['date', 'dos', 'donts', 'updatedAt', 'closedAt'],
  dos: ['wake', 'work', 'skills', 'fitness', 'social', 'socializing'],
  donts: ['videogames', 'games', 'series', 'music', 'socialmedia', 'adult18', 'nsfw'],
  prayerConfig: ['enabled', 'method', 'locationName', 'lat', 'lng', 'timeZone', 'autoGps', 'notifyFajr', 'notifyDhuhr', 'notifyMaghrib', 'preRemindMin', 'fajrOffsetMin', 'dhuhrOffsetMin', 'maghribOffsetMin', 'chime', 'updatedAt'],
  notifPrefs: ['enabled', 'prayers', 'tasks', 'timers', 'delegations', 'score', 'morningHour', 'eveningMode', 'eveningMaghribOffsetMin', 'eveningHour', 'chime', 'updatedAt']
};

// ---------------------------------------------------------------- the app's own calculation, run outside the browser
// Cuts one declaration out of the source: "function name(...) {...}" or "const name = ...".
function cut(src, name) {
  const skip = (i, open) => {
    // i is at an opening bracket; returns the index of its partner, stepping over strings and comments.
    const close = { '{': '}', '[': ']', '(': ')' }[open];
    for (let depth = 0; i < src.length; i++) {
      const c = src[i];
      if (c === '/' && src[i + 1] === '/') i = src.indexOf('\n', i);
      else if (c === '/' && src[i + 1] === '*') i = src.indexOf('*/', i) + 1;
      else if (c === "'" || c === '"') { for (i++; src[i] !== c; i++) if (src[i] === '\\') i++; }
      else if (c === '`') { for (i++; src[i] !== '`'; i++) { if (src[i] === '\\') i++; else if (src[i] === '$' && src[i + 1] === '{') i = skip(i + 1, '{'); } }
      else if (c === open) depth++;
      else if (c === close && --depth === 0) return i;
    }
    throw new Error(`unbalanced ${name}`);
  };
  let m = new RegExp(`\\n[ \\t]*function ${name}\\s*\\(`).exec(src);
  if (m) {
    const params = skip(src.indexOf('(', m.index), '(');
    return src.slice(m.index, skip(src.indexOf('{', params), '{') + 1);
  }
  m = new RegExp(`\\n[ \\t]*const ${name}\\s*=\\s*`).exec(src);
  if (!m) return null;
  const from = m.index + m[0].length;
  return '[{'.includes(src[from]) ? `${src.slice(m.index, skip(from, src[from]) + 1)};` : src.slice(m.index, src.indexOf('\n', from));
}
const CALC = ['SHIA_METHODS', 'DEFAULT_PRAYER_CONFIG', 'DAILY_DOS', 'DAILY_DONTS', 'deg2rad', 'rad2deg', 'todayIso', 'shiftIsoDate', 'getTimezoneOffsetHoursForDate', 'normalizePrayerConfig', 'computeShiaPrayerTimesForDate', 'normalizeDayScoreRecord', 'getDayRecord', 'computeDayScore'];
function loadCalc() {
  const src = fs.readFileSync(path.join(APP_ROOT, 'js', 'app.js'), 'utf8');
  const parts = CALC.map((name) => [name, cut(src, name)]);
  const missing = parts.filter(([, code]) => !code).map(([name]) => name);
  if (missing.length) throw new Pending(`calculation source (${missing.join(', ')} not found in js/app.js)`);
  return vm.runInNewContext(`'use strict';\nconst state = { prayerConfig: null, dailyScores: {}, scoreDate: '' };\n${parts.map(([, code]) => code).join('\n')}\n({ state, computeShiaPrayerTimesForDate, computeDayScore, DEFAULT_PRAYER_CONFIG });`);
}
const prayerKey = ([date, method, place, off]) => `${date} ${method} ${place} ${off.join(',')}`;
function prayerRow(calc, [date, method, place, off]) {
  const cfg = { ...calc.DEFAULT_PRAYER_CONFIG, ...PLACES[place], method, autoGps: false, fajrOffsetMin: off[0], dhuhrOffsetMin: off[1], maghribOffsetMin: off[2] };
  const s = calc.computeShiaPrayerTimesForDate(date, cfg);
  return `${[s.fajr, s.sunrise, s.dhuhr, s.sunset, s.maghrib, s.midnight].map((x) => x.time24).join(' ')} | ${[s.fajr, s.dhuhr, s.maghrib].map((x) => x.epochMs / 60000).join(' ')}`;
}
function scoreTotal(calc, rec) {
  calc.state.dailyScores = { [TODAY]: { date: TODAY, updatedAt: 1, ...rec } };
  return calc.computeDayScore(TODAY).total;
}
const refTimes = (c) => {
  const [fajr, sunrise, dhuhr, sunset, maghrib, midnight] = PRAYER_REF[prayerKey(c)].split(' | ')[0].split(' ');
  return { fajr, sunrise, dhuhr, sunset, maghrib, midnight };
};
const TODAY_REF = () => refTimes([TODAY, 'jafari_leva', 'beirut', [0, 0, 0]]);
const addMin = (hhmm, n) => { const m = Number(hhmm.slice(0, 2)) * 60 + Number(hhmm.slice(3)) + n; return `${String(Math.floor(m / 60)).padStart(2, '0')}:${String(m % 60).padStart(2, '0')}`; };

// ---------------------------------------------------------------- fixtures (a seeded local ledger)
// Five recorded days with known totals, one day with no record, a few plans.
const DAYS = { [day(-1)]: 'oneDoOneSlip', [day(-2)]: 'halfDo', [day(-3)]: 'oldNames', [day(-4)]: 'everything', [day(-5)]: 'nothing' };
const scores = (extra = {}) => ({ ...Object.fromEntries(Object.entries(DAYS).map(([iso, name]) => [iso, { date: iso, updatedAt: NOW - 20 * HOUR, ...SCORE_CASES[name][0] }])), ...extra });
const ledger = (reminders, dailyScores) => ({ reminders, deletedIds: [], dailyScores, teamRoster: H.ROSTER, updatedAt: NOW });
const historyNow = at('2026-12-23', '10:00');
const savedScore = (date, rec) => ({ date, updatedAt: at(date, '09:00'), ...rec });
const seventy = { dos: { wake: 'full', work: 'full' } };
const reported = {
  category: 'people', isDelegated: true, assigneeId: 'tm_1', assigneeName: 'Karim',
  staffUpdatedAt: new Date(NOW - HOUR).toISOString(), staffNote: 'Old delivery slip', ownerStatusAt: NOW - 2 * HOUR
};
const FIXTURES = {
  history: {
    ...ledger([], {
      '2026-12-17': savedScore('2026-12-17', seventy),
      '2026-12-22': savedScore('2026-12-22', { dos: { ...seventy.dos, skills: 'full', fitness: 'full' } }),
      '2026-12-23': savedScore('2026-12-23', SCORE_CASES.everything[0])
    }),
    updatedAt: historyNow
  },
  gaps: ledger([], {
    [day(-6)]: { date: day(-6), updatedAt: 0 },
    [day(-5)]: savedScore(day(-5), SCORE_CASES.nothing[0]),
    [day(-4)]: savedScore(day(-4), SCORE_CASES.oneDoOneSlip[0]),
    [day(-3)]: { date: day(-3), updatedAt: 0, closedAt: at(day(-3), '19:00') },
    [day(-2)]: savedScore(day(-2), seventy)
  }),
  reports: ledger([
    plan('verified', 'Confirm shipment', day(-1), { ...reported, taskToken: 'same-owner', delegationStatus: 'verified', completed: true, completedAt: NOW - 60000 }),
    plan('repeat', 'Check pallets', TODAY, { ...reported, taskToken: 'repeat-owner', delegationStatus: 'done', recur: 'daily', hasAlarm: true, dueAt: NOW - HOUR })
  ], {}),
  // Mid-morning: nothing recorded yet today.
  daily: ledger([plan('q_1', 'Review WTC production sheet', TODAY, { buId: 'manufacturing', estMin: 30 }), plan('q_2', 'Call auditor for VAT file', TOMORROW)], scores()),
  // Today already has entries (for reset and rollover).
  scored: ledger([plan('q_1', 'Review WTC production sheet', TODAY, { buId: 'manufacturing', estMin: 30 })], scores({ [TODAY]: { date: TODAY, dos: { wake: 'full', work: 'half' }, donts: { series: 'slip' }, updatedAt: NOW - HOUR } })),
  // After Maghrib: four open plans today, one matured hold, one plan already on tomorrow, one done today.
  evening: ledger(
    [
      plan('e_1', 'Sign bank facility letter', TODAY, { priority: 'p1', estMin: 30 }),
      plan('e_2', 'Update Shacman price list', TODAY, { buId: 'trading', estMin: 30 }),
      plan('e_3', 'Reply to tenant notice', TODAY, { buId: 'realestate_ins', daySlot: 'afternoon' }),
      plan('e_4', 'Review rota draft', TODAY, { buId: 'hospitality', daySlot: 'afternoon' }),
      plan('e_hold', 'Verify Whish transfer', day(-1), { category: 'verify', estMin: 15, amount: 250, ...hold(-10) }),
      plan('e_next', 'Site visit with contractor', TOMORROW, { buId: 'realestate_ins', estMin: 45 }),
      plan('e_done', 'Approve payroll run', TODAY, { completed: true, completedAt: NOW + 2 * HOUR })
    ],
    scores()
  )
};
const EVENING = at(TODAY, '18:30');

// ---------------------------------------------------------------- checks
const CHECKS = [];
const check = (id, req, run, opts = {}) => CHECKS.push({ id, req, run, vps: ['phone'], ...opts });
const stored = (t) => t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1'))`);
const viewText = (t) => t.ev(`__t.txt(document.querySelector(${J(SEL.view)}))`);
const total = (rec) => {
  const d = (rec && rec.dos) || {};
  const n = (rec && rec.donts) || {};
  const up = ['wake', 'work', 'skills', 'fitness'].map((k) => d[k]).concat(d.socializing && d.socializing !== 'none' ? d.socializing : d.social);
  const down = [n.videogames && !['intact', 'clean'].includes(n.videogames) ? n.videogames : n.games || n.videogames, n.series, n.music, n.socialmedia, n.adult18 && !['intact', 'clean'].includes(n.adult18) ? n.adult18 : n.nsfw || n.adult18];
  const gain = up.reduce((s, v) => s + (v === 'full' ? 10 : v === 'half' ? 5 : 0), 0);
  const loss = down.reduce((s, v) => s + (v === 'slip' || v === 'broken' ? 10 : v === 'half' ? 5 : 0), 0);
  return Math.max(0, Math.min(100, 50 + gain - loss));
};
// The stored shape has no fields the pre-redesign build did not have.
async function formatUnchanged(t) {
  const s = await stored(t);
  const extra = (obj, allowed) => Object.keys(obj || {}).filter((k) => !allowed.includes(k));
  const found = [
    ...extra(s, FORMAT.state).map((k) => `state.${k}`),
    ...extra(s.prayerConfig, FORMAT.prayerConfig).map((k) => `prayerConfig.${k}`),
    ...extra(s.notifPrefs, FORMAT.notifPrefs).map((k) => `notifPrefs.${k}`),
    ...Object.values(s.dailyScores || {}).flatMap((r) => [...extra(r, FORMAT.day).map((k) => `dailyScores[].${k}`), ...extra(r.dos, FORMAT.dos).map((k) => `dos.${k}`), ...extra(r.donts, FORMAT.donts).map((k) => `donts.${k}`)])
  ];
  t.check(found.length === 0, `the stored format gained fields: ${[...new Set(found)].join(', ')}`);
}
// Taps the control labelled `re` that sits closest to the text `title` (a row with no id hook).
const tapNear = (t, title, re) =>
  t.ev(`(() => {
    const re = new RegExp(${J(re.source)}, ${J(re.flags)});
    const hits = [...document.querySelectorAll('button, [role="button"], [role="radio"], label')].filter(__t.shown).filter((b) => re.test(__t.txt(b)) || re.test(b.getAttribute('aria-label') || ''));
    const depth = (b) => { let n = 0; for (let el = b.parentElement; el; el = el.parentElement, n++) if (__t.txt(el).includes(${J(title)})) return n; return Infinity; };
    const best = hits.map((b) => [depth(b), b]).sort((a, b) => a[0] - b[0])[0];
    if (!best || best[0] === Infinity) return false;
    best[1].click();
    return true;
  })()`);
// A per-plan choice in Evening Close: the 45.2.0 hook, else the labelled control beside the plan.
async function choose(t, key, re, plan1) {
  if (await t.appear(key, { id: plan1.id }, 300)) return t.click(key, { id: plan1.id });
  if (!(await tapNear(t, plan1.title, re))) throw new Pending(`${key} (or a control labelled ${re} beside "${plan1.title}")`);
  return sleep(200);
}
const TOMORROW_CHOICE = /tomorrow/i;
const WEEK_CHOICE = /week/i;
const COMPLETE_CLOSE = /complete (evening )?close|^close (the )?day|finish close/i;
const openClose = async (t) => {
  await t.go('?tab=score&close=1');
  if (!(await t.appear('sheet', {}, 4000))) throw new Pending('Daily review sheet (from ?tab=score&close=1)');
  await reviewSheet(t);
};
async function reviewSheet(t) {
  await t.need('closeComplete');
  t.check(await t.text('#sheet-heading') === 'Daily review', 'the sheet title must be Daily review');
  t.check(/^Close the day(?: again)?$/i.test(await t.text('closeComplete')), 'only Close the day should commit the review');
  t.check(/saves? as you tap/i.test(await t.text('closeScoreSummary')) && /nothing moves until you close the day/i.test(await t.text('sheet')),
    'explain immediate habit saves and deferred plan moves in the review');
}
async function reviewAction(t, label, count = 0, key = 'closeOpen') {
  const text = await t.text(key) || '';
  const name = (await t.attrs(key, ['aria-label']))[0] || text;
  for (const copy of new Set([text, name])) {
    t.check(copy.startsWith(label), `${key}: expected "${label}", got "${copy}"`);
    if (count) t.check(/\b(?:19 Dec|Dec 19)\b/i.test(copy) && copy.includes(`${count} saved choice${count === 1 ? '' : 's'}`),
      `${key}: expected Dec 19 and ${count} saved choices in "${copy}"`);
  }
}
const planOf = (fx, id) => fx.reminders.find((r) => r.id === id);
const closedAt = async (t, iso = TODAY) => Number(((await stored(t)).dailyScores[iso] || {}).closedAt || 0);

check('calc-prayers', 'Prayer times and instants equal the pre-redesign build for every date, method, place and offset on record', async (t) => {
  const calc = loadCalc();
  for (const c of PRAYER_CASES) {
    const got = prayerRow(calc, c);
    t.check(got === PRAYER_REF[prayerKey(c)], `${prayerKey(c)}: now ${got}, was ${PRAYER_REF[prayerKey(c)]}`);
  }
}, { node: true });

check('calc-score', 'Score totals equal the pre-redesign build, including the older field names and the 0 and 100 limits', async (t) => {
  const calc = loadCalc();
  for (const [name, [rec, want]] of Object.entries(SCORE_CASES)) {
    t.check(scoreTotal(calc, rec) === want, `${name}: the app now gives ${scoreTotal(calc, rec)}%, was ${want}%`);
    assert.strictEqual(total(rec), want, `this script's own score arithmetic disagrees with the reference for ${name}`);
  }
}, { node: true });

// Replay reports against a copy of the stored row using the app's merge
// function. Headless sync stays disabled and the VM has no network bindings.
function reportMerge(row) {
  const src = fs.readFileSync(path.join(APP_ROOT, 'js', 'app.js'), 'utf8');
  const state = { reminders: [structuredClone(row)], notifPrefs: { enabled: false, delegations: false }, saves: 0 };
  const merge = vm.runInNewContext([
    cut(src, 'normalizeChecklistArray'), cut(src, 'mergeDelegatedCloudStatus'), 'mergeDelegatedCloudStatus'
  ].join('\n'), {
    state, Date: class extends Date { static now() { return NOW; } },
    getAlertedTasksSet: () => new Set(), saveLocalState: () => { state.saves++; }, requestBackgroundRender() {}
  });
  return { state, merge };
}

check('report-replay', 'Older staff notes, stale links and replays cannot replace evidence or reverse verification', async (t) => {
  const { state, merge } = reportMerge(plan('report', 'Inspect shipment', TODAY, {
    taskToken: 'test-link', isDelegated: true, assigneeName: 'Karim', delegationStatus: 'sent',
    ownerStatusAt: NOW - HOUR, staffNote: '', checklist: [{ id: 'inspect', text: 'Inspect', done: false }]
  }));
  const report = (ageMin, changes = {}) => ({ report: {
    token: 'test-link', assigneeName: 'Karim', delegationStatus: 'done', staffNote: 'Seal intact',
    staffUpdatedAt: new Date(NOW - ageMin * 60000).toISOString(),
    checklist: [{ id: 'inspect', text: 'Inspect', done: true }], ...changes
  } });
  const ignore = (payload, why) => {
    const before = J(state.reminders), n = state.saves;
    merge(payload);
    t.check(J(state.reminders) === before && state.saves === n, why + ' changed the record or triggered a save');
    // A failed negative case must not contaminate the positive control or the next replay.
    state.reminders = JSON.parse(before);
    state.saves = n;
  };
  ignore(report(70), 'a different note predating owner confirmation');
  ignore(report(20, { staffUpdatedAt: '' }), 'undated evidence after owner confirmation');
  ignore(report(20, { token: 'retired' }), 'a retired task link');
  ignore(report(20, { assigneeName: 'Jad' }), 'a different owner');
  merge(report(10));
  const fresh = state.reminders[0];
  t.check(state.saves === 1 && fresh.delegationStatus === 'done' && fresh.staffNote === 'Seal intact' &&
    fresh.checklist[0].done && !fresh.completed, 'fresh evidence must be saved once for owner review');
  ignore(report(10), 'replaying the same report');
  ignore(report(10, { staffNote: 'Conflicting duplicate' }), 'conflicting evidence with the same timestamp');
  ignore(report(30, { delegationStatus: 'working', staffNote: 'Checking seal', checklist: [] }), 'a report older than the staff evidence');
  Object.assign(state.reminders[0], { completed: true, completedAt: NOW, ownerStatusAt: NOW, updatedAt: NOW, delegationStatus: 'verified' });
  ignore(report(5, { staffNote: 'Old replacement' }), 'late delivery after verification');
  ignore(report(-1, { delegationStatus: 'working', staffNote: 'Reopened by staff' }), 'a staff update written after verification');
}, { node: true });

for (const id of ['verified', 'repeat']) {
  check('report-' + id, 'Reopen or advance the same assignment, retire its old evidence and accept a fresh report', async (t, fx) => {
    const v = { id };
    const original = planOf(fx, id);
    const start = await t.ev('Date.now()');
    if (id === 'verified') {
      await t.lens('completed');
      await t.click('reopen', v);
    } else {
      await t.click('verify', v);
      t.check(/Old delivery slip/.test(await t.text('sheet')), 'recurring verification did not show the report');
      await t.click('verifyConfirm');
    }
    const end = await t.ev('Date.now()');
    await t.reload();
    const rows = await t.reminders();
    const row = rows.find(r => r.id === id);
    t.check(rows.length === fx.reminders.length && rows.filter(r => r.id === id).length === 1, 'expected one original assignment');
    t.check(!row.completed && !row.completedAt && row.status === 'open' && row.delegationStatus === 'sent' &&
      !row.staffNote && !row.staffUpdatedAt,
      'old completion or evidence survived: ' + J([row.delegationStatus, row.staffNote, row.staffUpdatedAt]));
    t.check(row.ownerStatusAt >= start && row.ownerStatusAt <= end, 'the owner action needs a new replay cutoff');
    t.check(row.assigneeId === original.assigneeId && row.taskToken === original.taskToken, 'same-owner staff link changed');
    t.check(!await t.has('verify', v), 'the old report is still in Ready after reload');
    if (id === 'repeat') {
      t.check(row.recur === 'daily' && row.dueAt >= start + 24 * HOUR && row.dueAt <= end + 24 * HOUR &&
        row.planDate === TOMORROW && row.horizon === 'tomorrow', 'expected tomorrow: ' + J([row.planDate, row.horizon, row.dueAt]));
    }
    await t.tab('delegated');
    t.check(await t.has('shareOpen', v) && !await t.has('delVerify', v), 'active delegation needs a share or follow-up action');
    const incoming = (stamp, note) => ({ [id]: {
      token: original.taskToken, assigneeName: original.assigneeName, delegationStatus: 'done',
      staffUpdatedAt: new Date(stamp).toISOString(), staffNote: note
    } });
    const stale = reportMerge(row);
    stale.merge(incoming(start - 1, 'Delayed report'));
    t.check(!stale.state.saves && J(stale.state.reminders[0]) === J(row), 'a stale report restored the previous completion');
    const fresh = reportMerge(row);
    fresh.merge(incoming(end + 1, 'New slip'));
    const current = fresh.state.reminders[0];
    t.check(fresh.state.saves === 1 && current.staffNote === 'New slip' && current.delegationStatus === 'done' && !current.completed,
      'the staff link must accept new evidence for owner review');
  }, { fixture: 'reports' });
}

// Independent December examples. Read only the summary, never a percentage from a nearby day.
async function expectWeek(t, first, last, avg, count) {
  const date = '2026-12-' + last;
  const selected = await t.attrs('scoreDayOn', ['data-score-date']);
  t.check(J(selected) === J([date]), `expected only ${date} selected, got ${J(selected)}`);
  const text = (await t.text('scoreAverage') || '').replace(/[–—−]/g, '-');
  const range = new RegExp(`\\b(?:Dec(?:ember)? ${first} *- *(?:Dec(?:ember)? )?${last}|${first}(?: Dec(?:ember)?)? *- *${last} Dec(?:ember)?)\\b`, 'i');
  t.check(range.test(text), `${date}: expected Dec ${first}-${last} in "${text}"`);
  if (!count) {
    t.check(/no scores recorded/i.test(text) && !text.includes('%'), `${date}: expected No scores recorded, got "${text}"`);
    return;
  }
  const pct = text.match(/(\d+(?:\.\d+)?)\s*%/);
  const sample = new RegExp(`\\b${count} recorded day${count === 1 ? '' : 's'}\\b`, 'i');
  t.check(pct && Number(pct[1]) === avg && /\b(?:avg|average)\b/i.test(text) && sample.test(text),
    `${date}: expected ${avg}% average over ${count} recorded day(s), got "${text}"`);
}

check('score-avoid-order', 'Both lists start with 18+ things and end with Video games, and edits follow the selected date', async (t) => {
  const checkOrder = async attr => {
    const ids = await t.attrs('[' + attr + '^="dont:"][' + attr + '$=":slip"]', [attr]);
    t.check(J(ids.map(x => x.split(':')[1])) === J(['adult18', 'socialmedia', 'music', 'series', 'videogames']),
      attr + ' order ' + J(ids));
  };
  await t.tab('score');
  await checkOrder('data-set-habit');
  await t.click('scoreDay', { date: day(-1) });
  await t.click('habit', { g: 'dont', id: 'adult18', v: 'half' });
  await t.click('habit', { g: 'dont', id: 'videogames', v: 'slip' });
  const past = (await stored(t)).dailyScores[day(-1)];
  t.check(past?.donts?.adult18 === 'half' && past?.donts?.videogames === 'slip', 'incorrect past deductions');
  await openClose(t);
  await t.click('closeScoreDetails');
  await checkOrder('data-ec-habit');
  await t.click('closeHabit', { g: 'dont', id: 'adult18', v: 'slip' });
  await t.click('closeHabit', { g: 'dont', id: 'videogames', v: 'half' });
  const days = (await stored(t)).dailyScores;
  t.check(days[TODAY]?.donts?.adult18 === 'slip' && days[TODAY]?.donts?.videogames === 'half' &&
    J(days[day(-1)]) === J(past), 'review edited the wrong habit or date');
}, { fixture: 'daily' });

check('score-history', 'Dec 17, 22 and 23 score 70, 90 and 100. Selecting Dec 22 changes 87% to 80%, then back to 87%', async (t) => {
  await t.tab('score');
  const before = (await stored(t)).dailyScores;
  await expectWeek(t, 17, 23, 87, 3);
  await t.click('scoreDay', { date: '2026-12-22' });
  t.check(/\b90\s*%/.test(await t.text('scoreTotal')), 'Dec 22 must show 90%');
  t.check(await t.ev("document.querySelector('.sc-fig').style.getPropertyValue('--score') === '90%'") &&
    /\+40\b/.test(await t.text('.sc-sum')) && !await t.has('.sc-change'), 'Dec 22 must show +40, a 90% ring and no comparison against the gap');
  await expectWeek(t, 16, 22, 80, 2);
  await t.click('#btn-score-today');
  await expectWeek(t, 17, 23, 87, 3);
  t.check(J((await stored(t)).dailyScores) === J(before), 'browsing the example changed stored scores');
}, { fixture: 'history', now: historyNow, vps: ['narrow', 'laptop'] });

check('score-gaps', 'Skip absent and untouched days, count zero, a saved 50% and a closed-only day, and round 42.5% up', async (t) => {
  await t.tab('score');
  const before = (await stored(t)).dailyScores;
  await expectWeek(t, 13, 19, 43, 4);
  for (const [offset, score] of [[-6, '\u2013'], [-5, '0%'], [-4, '50%']]) {
    const cell = '[data-score-date="' + day(offset) + '"]';
    t.check(await t.text(cell + ' .sc-day-val') === score, 'expected ' + score + ' on ' + day(offset));
    const label = (await t.attrs(cell, ['aria-label']))[0];
    t.check(label.includes('2026') && label.endsWith(offset === -6 ? 'no entry' : score), label);
  }
  for (const [end, avg, count] of [[16, 33, 3], [15, 25, 2], [14, 0, 1], [13, null, 0]]) {
    await t.click('scoreDay', { date: '2026-12-' + end });
    await expectWeek(t, end - 6, end, avg, count);
  }
  t.check(J((await stored(t)).dailyScores) === J(before), 'selecting gaps changed the ledger');
}, { fixture: 'gaps' });

check('score-history-edit', 'Editing Dec 22 changes only that day and refreshes both overlapping averages', async (t) => {
  await t.tab('score');
  const date = '2026-12-22';
  await t.click('scoreDay', { date });
  const before = (await stored(t)).dailyScores;
  await t.click('habit', { g: 'dont', id: 'series', v: 'slip' });
  const after = (await stored(t)).dailyScores;
  const changed = [...new Set([...Object.keys(before), ...Object.keys(after)])].filter((d) => J(before[d]) !== J(after[d]));
  t.check(J(changed) === J([date]) && after[date]?.donts?.series === 'slip' && total(after[date]) === 80,
    `expected only Dec 22 to change to 80%, changed ${J(changed)}, stored ${total(after[date])}%`);
  t.check(/\b80\s*%/.test(await t.text('scoreTotal')), 'edited Dec 22 must show 80%');
  await expectWeek(t, 16, 22, 75, 2);
  await t.click('#btn-score-today');
  await expectWeek(t, 17, 23, 83, 3);
  // Edit the adjacent gap immediately, then switch back to the first edited day.
  await t.click('scoreDay', { date: '2026-12-21' });
  await t.click('habit', { g: 'do', id: 'work', v: 'half' });
  const adjacent = (await stored(t)).dailyScores;
  const { '2026-12-21': inserted, ...others } = adjacent;
  t.check(inserted?.dos?.work === 'half' && total(inserted) === 55 && J(others) === J(after), 'second edit must create only Dec 21 at 55%');
  await expectWeek(t, 15, 21, 63, 2);
  await t.click('scoreDay', { date });
  await expectWeek(t, 16, 22, 68, 3);
  t.check(await t.has('[data-set-habit="dont:series:slip"]:is([aria-pressed="true"],[aria-checked="true"])'),
    'Dec 22 lost its deduction after editing Dec 21');
  t.check(/25 above/i.test(await t.text('.sc-change')), 'Dec 22 must now compare with Dec 21');
  t.check(/\+40\b/.test(await t.text('.sc-sum')) && /[-\u2212]10\b/.test(await t.text('.sc-sum')), 'Dec 22 must show both +40 and -10');
  await t.reload();
  await t.tab('score');
  await expectWeek(t, 17, 23, 76, 4);
  t.check(J((await stored(t)).dailyScores) === J(adjacent), 'reloading lost sequential edits');
  await formatUnchanged(t);
}, { fixture: 'history', now: historyNow });

check('score-history-refresh', 'A newer local ledger recomputes history without switching the selected day', async (t) => {
  await t.tab('score');
  await t.click('scoreDay', { date: '2026-12-22' });
  // Simulate another tab saving 60% for Dec 21 in the same isolated context.
  await t.ev(`(() => {
    const key = 'theo_command_state_v1', oldValue = localStorage.getItem(key);
    const ledger = JSON.parse(oldValue);
    const date = '2026-12-21';
    ledger.updatedAt = Date.now();
    ledger.dailyScores[date] = { date, dos: { wake: 'full' }, updatedAt: ledger.updatedAt };
    const newValue = JSON.stringify(ledger);
    localStorage.setItem(key, newValue);
    window.dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
  })()`);
  await t.until(async () => /73%/.test(await t.text('scoreAverage')));
  await expectWeek(t, 16, 22, 73, 3);
  t.check(/30 above/i.test(await t.text('.sc-change')), 'the comparison did not refresh with the average');
}, { fixture: 'history', now: historyNow });

// Explicit Beirut dates and instants. The two DST weekends have different UTC offsets at noon.
for (const [name, now, today, prior, range, back, offset] of [
  ['year', '2027-01-01T00:30:00+02:00', '2027-01-01', '2026-12-31', 'Dec 26, 2026–Jan 1, 2027', 'Dec 25–31, 2026', 0],
  ['spring', '2026-03-29T01:30:00+03:00', '2026-03-29', '2026-03-28', 'Mar 23–29', 'Mar 22–28', -60],
  ['fall', '2026-10-25T00:30:00+02:00', '2026-10-25', '2026-10-24', 'Oct 19–25', 'Oct 18–24', 60]
]) {
  const id = 'score-boundary-' + name;
  const instant = Date.parse(now);
  FIXTURES[id] = { ...ledger([], {
    [prior]: { date: prior, updatedAt: instant - 6 * HOUR, ...seventy },
    [today]: { date: today, updatedAt: instant - 60000, ...SCORE_CASES.everything[0] }
  }), updatedAt: instant };
  check(id, `Local day navigation across ${name} keeps consecutive dates and the correct seven-day range`, async (t) => {
    await t.tab('score');
    t.check(await t.ev(`new Date('${today}T12:00').getTimezoneOffset() - new Date('${prior}T12:00').getTimezoneOffset()`) === offset,
      'fixture did not cross the expected Beirut offset boundary');
    const before = (await stored(t)).dailyScores;
    for (const [step, iso, span, avg, count] of [[0, today, range, 85, 2], [-1, prior, back, 70, 1], [1, today, range, 85, 2]]) {
      if (step) await t.click(`[data-score-step="${step}"]`);
      const text = await t.text('scoreAverage') || '';
      t.check(J(await t.attrs('scoreDayOn', ['data-score-date'])) === J([iso]), 'expected only ' + iso + ' selected');
      t.check(text.includes(span) && text.includes(avg + '%') && text.includes(count + ' recorded day'), `${iso}: expected ${span}, ${avg}% over ${count}, got "${text}"`);
    }
    t.check(J((await stored(t)).dailyScores) === J(before), 'boundary navigation changed stored scores');
  }, { fixture: id, now: instant });
}

check('score-baseline', 'An untouched 50% is a starting value, then a real recorded 50% survives reload', async (t) => {
  const before = (await stored(t)).dailyScores;
  await t.tab('score');
  const initial = await t.text('scoreTotal');
  const baseline = /starting (?:value|point|score)|starts? at|baseline/i;
  t.check(/50\s*%/.test(initial) && baseline.test(initial), 'untouched score must label the 50% starting value: ' + initial);
  const today = { date: TODAY };
  const label = async () => (await t.attrs('scoreDay', ['aria-label'], today))[0] || '';
  t.check(/no entr|unrecorded|not recorded|no score|nothing recorded/i.test(await label()), 'today must have no recorded trend value');
  t.check(J((await stored(t)).dailyScores) === J(before), 'opening Score recorded an entry');
  await t.click('habit', { g: 'do', id: 'wake', v: 'full' });
  t.check(/60\s*%/.test(await t.text('scoreTotal')), 'first gain must show 60%');
  await t.click('habit', { g: 'dont', id: 'series', v: 'slip' });
  await t.reload();
  await t.tab('score');
  const days = (await stored(t)).dailyScores;
  t.check(days[TODAY]?.dos.wake === 'full' && days[TODAY]?.donts.series === 'slip' && total(days[TODAY]) === 50,
    'offsetting gain and slip must persist under the selected date');
  t.check(/50\s*%/.test(await label()) && !/no entr|not recorded/i.test(await label()), 'the recorded 50% must appear in the trend');
  const recorded = await t.text('scoreTotal');
  t.check(/50\s*%/.test(recorded) && !baseline.test(recorded) && !/no choices yet|nothing recorded/i.test(await t.text('scoreHero')),
    'a recorded 50% still looks untouched');
  for (const iso of Object.keys(DAYS)) t.check(J(days[iso]) === J(before[iso]), 'first entry changed ' + iso);
  await formatUnchanged(t);
}, { fixture: 'daily' });

check('score-totals', 'Score leads with today and a seven-day trend whose totals match the records; a day with no record is not shown as a score', async (t) => {
  await t.tab('score');
  const text = await viewText(t);
  t.check(/50\s*%/.test(text), 'today, with nothing recorded, must read 50%');
  for (const [iso, name] of Object.entries(DAYS)) {
    await t.need('scoreDay', { date: iso });
    const cell = await t.text('scoreDay', { date: iso });
    t.check(new RegExp(`(^|\\D)${SCORE_CASES[name][1]}\\s*%`).test(cell), `${iso} reads "${cell}", expected ${SCORE_CASES[name][1]}%`);
  }
  const empty = (await t.text('scoreDay', { date: day(-6) })) || '';
  t.check(!/\d+\s*%/.test(empty) || /no entry|not recorded|none/i.test(empty), `a day with no record reads "${empty}", as if 50% had been scored`);
  await t.click('scoreDay', { date: day(-3) });
  // The explanation may be folded away: open it before reading the arithmetic.
  await t.ev(`void [...document.querySelectorAll(${J(`${SEL.view} details:not([open]) > summary`)})].forEach((s) => s.click())`);
  await sleep(250);
  const picked = await viewText(t);
  t.check(/45\s*%/.test(picked) && /\+\s*10/.test(picked) && /[-\u2212]\s*15/.test(picked), 'choosing a past day must show its total (45%) with its gains (+10) and deductions (-15)');
  t.check(/50\s*%/.test(picked), 'the explanation must show the 50% starting point');
  await formatUnchanged(t);
}, { vps: ['phone', 'desktop'], fixture: 'daily' });

check('score-toggle', 'A choice updates the day on screen and nothing else, keeps the older field names in step, shows what is selected and works from the keyboard', async (t) => {
  await t.tab('score');
  const before = (await stored(t)).dailyScores;
  await t.click('habit', { g: 'do', id: 'wake', v: 'full' });
  await t.click('habit', { g: 'do', id: 'socializing', v: 'half' });
  await t.click('habit', { g: 'dont', id: 'videogames', v: 'slip' });
  await t.click('habit', { g: 'dont', id: 'adult18', v: 'half' });
  let now = (await stored(t)).dailyScores;
  const today = now[TODAY] || {};
  t.check(today.dos && today.dos.wake === 'full' && today.dos.socializing === 'half' && today.dos.social === 'half', `today's gains were stored as ${J(today.dos)}`);
  t.check(today.donts && today.donts.videogames === 'slip' && today.donts.games === 'broken' && today.donts.adult18 === 'half' && today.donts.nsfw === 'half', `today's deductions were stored as ${J(today.donts)}`);
  t.check(total(today) === 50 && /50\s*%/.test(await viewText(t)), `10 + 5 - 10 - 5 from 50 must read 50%, stored total ${total(today)}`);
  for (const iso of Object.keys(DAYS)) t.check(J(now[iso]) === J(before[iso]), `changing today also changed ${iso}`);
  const chosen = await t.ev(`__t.all(${J(q('habit', { g: 'do', id: 'wake', v: 'full' }))})[0].matches('[aria-checked="true"], [aria-pressed="true"], [class*="active"], [class*="selected"]') && !__t.all(${J(q('habit', { g: 'do', id: 'wake', v: 'half' }))})[0].matches('[aria-checked="true"], [aria-pressed="true"], [class*="active"], [class*="selected"]')`);
  t.check(chosen, 'the selected choice must be marked and the others not');
  // Keyboard: Space or Enter on a focused choice.
  await t.ev(`__t.all(${J(q('habit', { g: 'do', id: 'work', v: 'full' }))})[0].focus()`);
  await t.key(' ');
  if (((await stored(t)).dailyScores[TODAY].dos || {}).work !== 'full') await t.key('Enter');
  t.check(((await stored(t)).dailyScores[TODAY].dos || {}).work === 'full', 'a focused choice must be selectable with Space or Enter');
  // Yesterday: only yesterday changes.
  const mid = (await stored(t)).dailyScores;
  await t.click('scoreDay', { date: day(-1) });
  await t.click('habit', { g: 'dont', id: 'series', v: 'intact' });
  now = (await stored(t)).dailyScores;
  t.check(total(now[day(-1)]) === 60 && J(now[TODAY]) === J(mid[TODAY]), `editing yesterday gave it ${total(now[day(-1)])}% (expected 60%) and ${J(now[TODAY]) === J(mid[TODAY]) ? 'left today alone' : 'changed today as well'}`);
  await t.reload();
  t.check(J((await stored(t)).dailyScores) === J(now), 'a reload must keep every score as it was');
  await formatUnchanged(t);
}, { fixture: 'daily' });

check('score-reset', 'Reset asks first; cancelling keeps every day as it was; confirming clears only the day on screen', async (t) => {
  await t.tab('score');
  const before = J((await stored(t)).dailyScores);
  if (!(await t.sees('scoreReset', /^reset/i))) await t.tap('scoreMenu', /more|options|menu/i);
  await t.tap('scoreReset', /^reset/i);
  await sleep(300);
  if (J((await stored(t)).dailyScores) !== before) return t.check(false, 'Reset cleared the day at once, with no confirmation to cancel');
  const native = t.log.dialogs.length > 0; // a browser confirm(), already dismissed
  if (!native) {
    if (!(await t.has('sheet'))) throw new Pending('reset confirmation (nothing changed and no dialog opened)');
    await t.closeSheet();
  }
  t.check(J((await stored(t)).dailyScores) === before, 'cancelling the reset must keep every day as it was');
  // Now confirm it.
  t.acceptDialogs = true;
  if (!(await t.sees('scoreReset', /^reset/i))) await t.tap('scoreMenu', /more|options|menu/i);
  await t.tap('scoreReset', /^reset/i);
  if (!native) await t.tap('resetConfirm', /^reset\b/i);
  await t.until(async () => J((await stored(t)).dailyScores) !== before);
  const now = (await stored(t)).dailyScores;
  t.check(total(now[TODAY]) === 50, `after a confirmed reset today reads ${total(now[TODAY])}%, expected 50%`);
  await expectWeek(t, 13, 19, 50, 6);
  for (const iso of Object.keys(DAYS)) t.check(J(now[iso]) === J(JSON.parse(before)[iso]), `resetting today also changed ${iso}`);
  await formatUnchanged(t);
}, { fixture: 'scored' });

async function crossMidnight(t, next) {
  await t.ev(`(() => { __t.jumpTo(${at(next, '00:00') + 20000}); window.dispatchEvent(new Event('focus')); document.dispatchEvent(new Event('visibilitychange')); })()`);
  await t.until(async () => (await t.attrs('scoreDayOn', ['data-score-date']))[0] === next, 3000);
}

check('score-history-midnight', 'At Beirut midnight the 70% drops out and the untouched new day does not dilute the average', async (t) => {
  await t.tab('score');
  const before = (await stored(t)).dailyScores;
  await expectWeek(t, 17, 23, 87, 3);
  await crossMidnight(t, '2026-12-24');
  await expectWeek(t, 18, 24, 95, 2);
  t.check(J((await stored(t)).dailyScores) === J(before), 'midnight created or changed scores');
  await t.click('habit', { g: 'do', id: 'wake', v: 'full' });
  await expectWeek(t, 18, 24, 83, 3);
}, { fixture: 'history', now: at('2026-12-23', '23:58') });

check('score-rollover', 'After midnight Score shows the new day, and a choice is saved on the day the screen names', async (t) => {
  await t.tab('score');
  const selected = async () => (await t.attrs('scoreDayOn', ['data-score-date']))[0] || '';
  t.check((await selected()) === TODAY, `before midnight the selected day is "${await selected()}"`);
  const before = (await stored(t)).dailyScores;
  await crossMidnight(t, TOMORROW);
  const shown = await selected();
  t.check(shown === TOMORROW, `after midnight the selected day is still "${shown}", expected ${TOMORROW}`);
  await t.click('habit', { g: 'do', id: 'skills', v: 'full' });
  const now = (await stored(t)).dailyScores;
  const wrote = Object.keys(now).filter((iso) => J(now[iso]) !== J(before[iso]));
  t.check(J(wrote) === J([shown]), `the choice was saved on [${wrote}] while the screen named ${shown}`);
  t.check(J(now[TODAY]) === J(before[TODAY]) && total(now[TODAY]) === 55, `yesterday's score must stay as it was (55%), now ${total(now[TODAY])}%`);
  const cell = (await t.text('scoreDay', { date: TODAY })) || '';
  t.check(/55\s*%/.test(cell), `after midnight the trend shows 19 Dec as "${cell}", expected 55%`);
  await formatUnchanged(t);
}, { fixture: 'scored', now: at(TODAY, '23:59') + 30000 });

// Opens Evening Close, sends e_1 to tomorrow and e_2 to the week, leaves e_3 and e_4 undecided.
async function decide(t, fx) {
  await openClose(t);
  await choose(t, 'closeTomorrow', TOMORROW_CHOICE, planOf(fx, 'e_1'));
  await choose(t, 'closeWeek', WEEK_CHOICE, planOf(fx, 'e_2'));
}

check('close-entry', 'Score and its menu open the dated Daily review without closing or moving plans. Past dates offer no mismatched review', async (t, fx) => {
  const before = await t.proj();
  await t.tab('score');
  await t.click('scoreDay', { date: day(-1) });
  t.check(!await t.has('closeOpen'), 'a past score exposes today’s review');
  await t.click('scoreMenu');
  await t.need('menu');
  t.check(!await t.has('closeMenu'), 'the historical menu exposes today’s review');
  await t.key('Escape');
  await t.gone('menu');
  await t.click('#btn-score-today');
  await reviewAction(t, 'Review today');
  await t.click('closeOpen');
  await reviewSheet(t);
  t.check(!await closedAt(t) && await t.proj() === before, 'Review today closed or moved plans');
  await t.closeSheet();
  await t.click('scoreMenu');
  await reviewAction(t, 'Review today', 0, 'closeMenu');
  await t.click('closeMenu');
  await reviewSheet(t);
  t.check(/19 Dec|Dec 19/.test(await t.text('#sheet-title-wrap')), 'review must identify Dec 19');
  t.check(!await closedAt(t) && await t.proj() === before, 'opening from the menu closed or moved plans');
  await choose(t, 'closeTomorrow', TOMORROW_CHOICE, planOf(fx, 'e_1'));
  await t.closeSheet();
  await reviewAction(t, 'Continue review', 1);
  await t.click('scoreMenu');
  await reviewAction(t, 'Continue review', 1, 'closeMenu');
  await t.key('Escape');
  await t.gone('menu');
  await t.click('closeOpen');
  await reviewSheet(t);
  await closeScore(t, 'wake', 'full');
  t.check((await stored(t)).dailyScores[TODAY]?.dos?.wake === 'full', 'habit must save before closing');
  t.check(!await closedAt(t) && await t.proj() === before, 'resuming a draft closed or moved plans');
  await t.click('closeComplete');
  await t.need('undo');
  await reviewAction(t, 'Review again');
  await t.click('undo');
  t.check(await t.until(async () => !await closedAt(t) && await t.proj() === before), 'Undo did not restore the day and plans');
  t.check(total((await stored(t)).dailyScores[TODAY]) === 60, 'Undo must preserve the saved habit');
  await reviewAction(t, 'Review today');
  await expectWeek(t, 13, 19, 52, 6);
}, { fixture: 'evening', now: EVENING, vps: ['phone', 'laptop'] });
const moved = (list, id) => { const r = list.find((x) => x.id === id); return `${r.planDate}/${r.horizon || ''}`; };

check('close-preview', 'Evening Close previews tomorrow and moves nothing until it is confirmed; then each choice is applied once, undecided plans stay, and a receipt is shown', async (t, fx) => {
  const before = await t.proj();
  await decide(t, fx);
  const sheet = (await t.text('sheet')) || '';
  const summary = await t.text('closeScoreSummary') || '';
  t.check(/50\s*%.*starting value/i.test(summary) && /\b5\b/.test(summary) && !/all .*chosen/i.test(summary),
    'an untouched close needs the baseline and the five outstanding choices: ' + summary);
  t.check(await t.has('closeScoreDetails') && !(await t.has('closeHabit', { g: 'do', id: 'wake', v: 'full' })),
    'the initial close should offer scoring details on demand');
  t.check(/optional/i.test(sheet) && sheet.includes(refTimes([TOMORROW, 'jafari_leva', 'beirut', [0, 0, 0]]).fajr),
    'the close needs optional priorities and the reference Fajr time for tomorrow');
  t.check(/tomorrow/i.test(sheet) && /\d+\s*(m|min|h)\b/i.test(sheet), 'the close must preview tomorrow\'s load');
  t.check((await t.proj()) === before, `choices moved plans before the close was confirmed: ${(await t.reminders()).filter((r) => ['e_1', 'e_2'].includes(r.id)).map((r) => `${r.id} ${r.planDate}`).join(', ')}`);
  t.check((await closedAt(t)) === 0, 'the day must not be marked closed before the close is confirmed');
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => (await closedAt(t)) > 0), 'confirming must mark the day closed');
  const said = `${(await t.text('sheet')) || ''} ${await t.feedback()}`;
  t.check(/\d+\s*%/.test(said) && /tomorrow|moved|outcome/i.test(said), `after closing the app says "${said.slice(0, 120)}", expected a receipt with the score and what moved`);
  const now = await t.reminders();
  const byId = new Map(now.map((r) => [r.id, r]));
  t.check(byId.get('e_1').planDate === TOMORROW, `the plan sent to tomorrow is on ${byId.get('e_1').planDate}`);
  t.check(byId.get('e_2').planDate > TOMORROW || byId.get('e_2').horizon === 'week', `the plan sent to the week is on ${moved(now, 'e_2')}`);
  for (const id of ['e_3', 'e_4', 'e_next']) t.check(byId.get(id).planDate === planOf(fx, id).planDate, `${id} was left undecided but moved to ${byId.get(id).planDate}`);
  t.check(Number(byId.get('e_hold').matureAt) === Number(planOf(fx, 'e_hold').matureAt) && !byId.get('e_hold').completed, 'the close must leave holds alone');
  t.check(now.length === fx.reminders.length, 'the close must not add or remove plans');
  await formatUnchanged(t);
}, { fixture: 'evening', now: EVENING });

check('close-repeat', 'Closing again, or tapping Complete twice, moves nothing a second time', async (t, fx) => {
  await decide(t, fx);
  await t.doubleTap('closeComplete', COMPLETE_CLOSE);
  await t.until(async () => (await closedAt(t)) > 0);
  await sleep(600);
  const once = await t.proj();
  const list = await t.reminders();
  t.check(list.find((r) => r.id === 'e_1').planDate === TOMORROW, `after a double tap on Complete the plan sent to tomorrow is on ${moved(list, 'e_1')}`);
  if (await t.has('sheet')) await t.closeSheet();
  await t.tab('score');
  await reviewAction(t, 'Review again');
  await t.click('closeOpen');
  await reviewSheet(t);
  t.check(await t.proj() === once && await closedAt(t) > 0, 'Review again changed plans or reopened the closed day');
  await t.closeSheet();
  await openClose(t);
  await t.tap('closeComplete', COMPLETE_CLOSE);
  await sleep(600);
  t.check((await t.proj()) === once, `closing a second time moved plans again: e_1 ${moved(await t.reminders(), 'e_1')}, e_2 ${moved(await t.reminders(), 'e_2')}`);
  t.check((await closedAt(t)) > 0, 'the day must stay closed');
  await t.reload();
  t.check((await t.proj()) === once && (await closedAt(t)) > 0, 'a reload must keep the close exactly as it was');
  await formatUnchanged(t);
}, { fixture: 'evening', now: EVENING });

async function checkDraft(t) {
  for (const [key, id] of [['closeTomorrow', 'e_1'], ['closeWeek', 'e_2']]) {
    t.check((await t.attrs(key, ['aria-pressed'], { id }))[0] === 'true', id + ' lost its draft choice ' + key);
  }
}

async function resumeClose(t) {
  if (!await t.has('closeOpen')) await t.tab('score');
  await reviewAction(t, 'Continue review', 2);
  await t.click('closeOpen');
  await reviewSheet(t);
  await checkDraft(t);
}

async function closeScore(t, id, v) {
  const choice = { g: 'do', id, v };
  // Detailed scoring is optional. Reveal it via the same disclosure as the owner.
  if (!await t.has('closeHabit', choice)) await t.tap('closeScoreDetails', /score details|scoring|detailed score|score choices/i);
  await t.click('closeHabit', choice);
}

check('close-interrupted', 'A close that is left or reloaded half-way keeps its choices without moving anything until confirmation', async (t, fx) => {
  const before = await t.proj();
  await decide(t, fx);
  await t.key('Escape');
  t.check(await t.gone('sheet'), 'Escape must leave the close');
  t.check((await t.proj()) === before && (await closedAt(t)) === 0, `leaving the close half-way moved plans or closed the day: e_1 ${moved(await t.reminders(), 'e_1')}, e_2 ${moved(await t.reminders(), 'e_2')}, closed ${(await closedAt(t)) > 0}`);
  await t.tab('score');
  for (const theme of ['dark', 'light']) {
    t.check(await t.ev(`(() => {
      document.documentElement.setAttribute('data-theme', '${theme}');
      const card = document.querySelector('#view-score .sc-hero-main');
      const button = card.querySelector('.sc-close-btn.is-resume');
      const ring = card.querySelector('.sc-fig').getBoundingClientRect();
      const box = card.getBoundingClientRect();
      const btn = button.getBoundingClientRect();
      return btn.width > 0 && btn.left >= box.left && btn.right <= box.right && btn.top >= ring.bottom &&
        btn.bottom <= box.bottom && button.scrollWidth <= button.clientWidth + 1 &&
        [...button.children].every(child => {
          const r = child.getBoundingClientRect();
          return r.left >= btn.left && r.right <= btn.right && r.top >= btn.top && r.bottom <= btn.bottom;
        });
    })()`), theme + ' resume button and count should fit inside Score below the ring');
  }
  await resumeClose(t);
  await t.reload();
  t.check((await t.proj()) === before && (await closedAt(t)) === 0, `reloading during the close moved plans or closed the day: e_1 ${moved(await t.reminders(), 'e_1')}, e_2 ${moved(await t.reminders(), 'e_2')}`);
  await resumeClose(t);
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => (await closedAt(t)) > 0), 'after an interruption the close must still complete');
  const now = await t.reminders();
  t.check(now.find((r) => r.id === 'e_1').planDate === TOMORROW, `after an interrupted close was redone, the plan sent to tomorrow is on ${moved(now, 'e_1')}`);
  t.check(now.find(r => r.id === 'e_2').horizon === 'week' || now.find(r => r.id === 'e_2').planDate > TOMORROW, 'the saved Week choice was lost');
  await formatUnchanged(t);
}, { fixture: 'evening', now: EVENING, vps: ['phone', 'desktop', 'laptop', 'narrow'] });

check('close-midnight', 'Scores entered before and after midnight in a resumed December 19 close belong to December 19. Its priority belongs to December 20.', async (t, fx) => {
  const before = await t.proj();
  await decide(t, fx);
  await closeScore(t, 'wake', 'full');
  await t.closeSheet();
  await t.ev(`__t.jumpTo(${at(TOMORROW, '00:02')})`);
  await t.reload();
  t.check(await t.proj() === before && !await closedAt(t) && !await closedAt(t, TOMORROW),
    'an interrupted close moved plans or closed a day at rollover');
  await resumeClose(t);
  const sheet = await t.text('#sheet-title-wrap') || '';
  t.check(/19 Dec|Dec(?:ember)? 19|yesterday/i.test(sheet), 'resuming must identify the original day: ' + sheet.slice(0, 120));
  await closeScore(t, 'work', 'half');
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => await closedAt(t) > 0), 'resuming must close December 19');
  t.check(!await closedAt(t, TOMORROW), 'resuming closed December 20 prematurely');
  await t.reload();
  const first = (await stored(t)).dailyScores[TODAY];
  t.check(first?.dos?.wake === 'full' && first.dos.work === 'half' && total(first) === 65 && first.closedAt,
    'both choices in the resumed December 19 close should belong to December 19 at 65%');
  t.check(!(await stored(t)).dailyScores[TOMORROW]?.updatedAt, 'the resumed close leaked a score into December 20');
  const firstPlans = await t.reminders();
  const pin = firstPlans.find(r => r.id === 'e_1');
  const week = firstPlans.find(r => r.id === 'e_2');
  t.check(pin.planDate === TOMORROW && pin.isFocusOutcome && pin.horizon === 'today',
    'after midnight the December 20 pin must be Today, got ' + moved(firstPlans, 'e_1'));
  t.check(week.planDate > TOMORROW || week.horizon === 'week', 'resumed Week choice was lost');
  t.check(await t.has('row', { id: 'e_1' }), 'the chosen priority must appear in Day after reload');
  await formatUnchanged(t);
}, { fixture: 'evening', now: at(TODAY, '23:58') });

check('close-before-fajr', 'At 00:30 an empty draft leaves Review today on Dec 20 and the dated menu can still review Dec 19', async (t) => {
  const plans = await t.proj();
  await t.tab('score');
  await reviewAction(t, 'Review today');
  await t.click('scoreMenu');
  const yesterday = `[role="menu"] [data-review-day="${TODAY}"]`;
  const label = await t.text(yesterday) || '';
  if (!t.check(/Review yesterday/i.test(label) && /\b(?:19 Dec|Dec 19)\b/i.test(label), 'expected dated Review yesterday for Dec 19, got ' + label)) return;
  await t.click(yesterday);
  await reviewSheet(t);
  t.check(/\b(?:19 Dec|Dec 19)\b/i.test(await t.text('#sheet-title-wrap')), 'Review yesterday must open Dec 19');
  await t.closeSheet();
  await reviewAction(t, 'Review today');
  await t.click('closeOpen');
  await reviewSheet(t);
  t.check(/\b(?:20 Dec|Dec 20)\b/i.test(await t.text('#sheet-title-wrap')), 'Review today must open Dec 20 even before Fajr');
  t.check(await t.proj() === plans && !await closedAt(t) && !await closedAt(t, TOMORROW), 'opening either review moved plans or closed a day');
  await t.closeSheet();
  await openClose(t);
  t.check(/19 Dec|Dec 19/.test(await t.text('#sheet-title-wrap')), 'the reminder must open Dec 19 before Fajr');
  await t.click('closeComplete');
  t.check(await t.until(async () => await closedAt(t) > 0) && !await closedAt(t, TOMORROW), 'only yesterday should close');
  await t.click('scoreMenu');
  const again = await t.text(yesterday) || '';
  t.check(/Review again/i.test(again) && /19 Dec|Dec 19/.test(again), 'expected dated Review again for Dec 19, got ' + again);
}, { fixture: 'evening', now: at(TOMORROW, '00:30') });

check('close-reminder-drafts', 'After Fajr Continue review keeps Dec 19, while the evening reminder saves and closes only Dec 20', async (t, fx) => {
  await decide(t, fx);
  await closeScore(t, 'wake', 'full');
  await t.closeSheet();
  const yesterday = (await stored(t)).dailyScores[TODAY];
  await t.ev(`__t.jumpTo(${at(TOMORROW, '18:30')})`);
  await t.reload();
  const plans = await t.proj();
  await resumeClose(t); // also checks the dated two-choice action and both saved choices
  t.check(/\b(?:19 Dec|Dec 19)\b/i.test(await t.text('#sheet-title-wrap')), 'Continue review must resume Dec 19 after Fajr');
  await t.closeSheet();

  await openClose(t);
  const heading = await t.text('#sheet-title-wrap');
  if (!t.check(/\b(?:20 Dec|Dec 20)\b/i.test(heading), 'evening reminder opened the wrong day: ' + heading)) return;
  for (const [key, id] of [['closeTomorrow', 'e_1'], ['closeWeek', 'e_2']]) {
    t.check((await t.attrs(key, ['aria-pressed'], { id }))[0] !== 'true', 'Dec 20 inherited the Dec 19 choice for ' + id);
  }
  await closeScore(t, 'skills', 'half');
  await choose(t, 'closeTomorrow', TOMORROW_CHOICE, planOf(fx, 'e_next'));
  await t.closeSheet();
  await t.reload();
  await t.tab('score');
  await t.click('scoreMenu');
  const previous = `[role="menu"] [data-review-day="${TODAY}"]`;
  await reviewAction(t, 'Continue review', 2, previous);
  const tonight = await t.text(`[role="menu"] [data-review-day="${TOMORROW}"]`) || '';
  t.check(/Continue review/i.test(tonight) && /20 Dec|Dec 20/i.test(tonight) && /\b1 saved choice\b/.test(tonight),
    'expected a separate Dec 20 draft with one saved choice, got ' + tonight);
  await t.click(previous);
  await reviewSheet(t);
  await checkDraft(t);
  await t.closeSheet();
  await openClose(t);
  t.check(/\b(?:20 Dec|Dec 20)\b/i.test(await t.text('#sheet-title-wrap')) &&
    (await t.attrs('closeTomorrow', ['aria-pressed'], { id: 'e_next' }))[0] === 'true', 'reminder did not restore Dec 20’s own saved choice');
  t.check(await t.proj() === plans && !await closedAt(t) && !await closedAt(t, TOMORROW), 'saving the draft moved plans or closed a day');
  await t.click('closeComplete');
  t.check(await t.until(async () => await closedAt(t, TOMORROW) > 0), 'the reminder must close Dec 20');
  await t.reload();
  const days = (await stored(t)).dailyScores;
  t.check(J(days[TODAY]) === J(yesterday) && !days[TODAY]?.closedAt && total(days[TODAY]) === 60, 'Dec 20 changed yesterday’s score or closed it');
  t.check(days[TOMORROW]?.closedAt && days[TOMORROW].dos.skills === 'half' && total(days[TOMORROW]) === 55, 'Dec 20 must close at 55%');
  const list = await t.reminders();
  const pin = list.find(r => r.id === 'e_next');
  t.check(pin?.isFocusOutcome && pin.planDate === day(2), 'Dec 20 must pin its choice to Dec 21');
  for (const id of ['e_1', 'e_2']) t.check(list.find(r => r.id === id)?.planDate === TODAY, 'Dec 20 applied yesterday’s plan choice for ' + id);
  await resumeClose(t);
  t.check(/\b(?:19 Dec|Dec 19)\b/i.test(await t.text('#sheet-title-wrap')), 'closing Dec 20 lost the dated Dec 19 draft');
}, { fixture: 'evening', now: EVENING });

check('close-two-days', 'Consecutive evening closes keep scores, receipts and priorities separate', async (t, fx) => {
  await decide(t, fx);
  await closeScore(t, 'wake', 'full');
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => await closedAt(t) > 0), 'December 19 must close before midnight');
  const first = (await stored(t)).dailyScores[TODAY];
  t.check(first?.closedAt < at(TOMORROW, '00:00') && first.dos.wake === 'full' && total(first) === 60,
    'December 19 must be closed at 60%');
  await t.ev(`__t.jumpTo(${at(TOMORROW, '18:30')})`);
  await t.reload();
  const firstPlans = await t.reminders();
  const priority = firstPlans.find(r => r.id === 'e_1');
  t.check(priority.planDate === TOMORROW && priority.isFocusOutcome && await t.count('row', { id: priority.id }) === 1,
    'the first priority must be shown once on December 20');
  await openClose(t);
  const monday = refTimes([day(2), 'jafari_leva', 'beirut', [0, 0, 0]]).fajr;
  t.check((await t.text('sheet') || '').includes(monday), 'second close should preview Monday Fajr at ' + monday);
  await closeScore(t, 'skills', 'half');
  await choose(t, 'closeTomorrow', TOMORROW_CHOICE, planOf(fx, 'e_next'));
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => await closedAt(t, TOMORROW) > 0), 'December 20 needs an independent close');
  await t.reload();
  const days = (await stored(t)).dailyScores;
  t.check(J(days[TODAY]) === J(first), 'second close rewrote the first score or receipt');
  const second = days[TOMORROW];
  t.check(second?.closedAt >= at(TOMORROW, '18:30') && second.dos.skills === 'half' && total(second) === 55,
    'December 20 must be closed at 55% without carrying over the first score');
  const list = await t.reminders();
  const next = list.find(r => r.id === 'e_next');
  t.check(next.planDate === day(2) && next.isFocusOutcome, 'the second priority belongs to December 21');
  t.check(list.length === fx.reminders.length && list.every(r => r.id === next.id || J(r) === J(firstPlans.find(p => p.id === r.id))),
    'the second close must leave the first choices and all other records alone');
  await formatUnchanged(t);
}, { fixture: 'evening', now: EVENING });

check('close-top-three', 'The existing rule holds: at most three focus outcomes for tomorrow', async (t, fx) => {
  await openClose(t);
  const ids = ['e_1', 'e_2', 'e_3'];
  for (const id of ids) await choose(t, 'closeTomorrow', TOMORROW_CHOICE, planOf(fx, id));
  if (await t.has('closeTomorrow', { id: 'e_4' })) await t.click('closeTomorrow', { id: 'e_4' });
  await t.tap('closeComplete', COMPLETE_CLOSE);
  t.check(await t.until(async () => (await closedAt(t)) > 0), 'the close must finish with three choices');
  await t.reload();
  const pinned = (await t.reminders()).filter((r) => !r.completed && r.isFocusOutcome && (r.planDate === TOMORROW || r.horizon === 'tomorrow'));
  t.check(J(pinned.map(r => r.id).sort()) === J(ids), 'expected the three chosen priorities after reload, got ' + pinned.map(r => r.id));
}, { fixture: 'evening', now: EVENING });

// Text nodes that put Arabic letters and Latin digits together (the browser may reorder those).
const MIXED_NODES = `(() => { const out = []; const w = document.createTreeWalker(document.querySelector(${J(SEL.view)}), NodeFilter.SHOW_TEXT); for (let n = w.nextNode(); n; n = w.nextNode()) if (/[\\u0600-\\u06FF]/.test(n.nodeValue) && /\\d/.test(n.nodeValue) && __t.shown(n.parentElement)) out.push(n.nodeValue.trim().slice(0, 50)); return out; })()`;

check('prayers-schedule', 'Prayers leads with the next prayer and countdown; the schedule shows the recorded times with Arabic names that read correctly beside Latin digits', async (t, fx, vp) => {
  await t.tab('prayers');
  const ref = TODAY_REF();
  const text = await viewText(t);
  for (const [name, time] of [['Fajr', ref.fajr], ['Dohor', ref.dhuhr], ['Maghrib', ref.maghrib]]) t.check(text.includes(time) && new RegExp(name, 'i').test(text), `${name} must be listed at ${time}`);
  for (const i of [1, 2, 3, 4, 5, 6]) {
    const r = refTimes([day(i), 'jafari_leva', 'beirut', [0, 0, 0]]);
    t.check(text.includes(r.fajr) && text.includes(r.maghrib), `the week ahead must list ${day(i)} with Fajr ${r.fajr} and Maghrib ${r.maghrib}`);
  }
  // At 10:00 the next prayer is Dohor; the lead says so with its time and a countdown.
  const lead = text.slice(0, 260);
  t.check(/dohor/i.test(lead) && lead.includes(ref.dhuhr) && /1h\s*3\dm?|9\d\s*min/i.test(lead), `the view opens with "${lead.slice(0, 120)}", expected the next prayer (Dohor ${ref.dhuhr}) and its countdown`);
  t.check(/[\u0600-\u06FF]{3,}/.test(text), 'the schedule must keep the Arabic prayer names');
  const mixed = await t.ev(MIXED_NODES);
  t.check(mixed.length === 0, `Arabic text and digits share a run of text in: ${mixed.slice(0, 4).join(' | ')}; times need their own left-to-right element`);
  t.check((await t.ev('document.documentElement.scrollWidth - innerWidth')) <= 0, 'the Prayers view must not scroll sideways');
  const badge = (await t.text('prayerBadge')) || '';
  t.check(!badge || badge.includes(ref.dhuhr), `the navigation shows "${badge}" for the next prayer, expected ${ref.dhuhr}`);
  void vp;
  await formatUnchanged(t);
}, { vps: ['phone', 'desktop'], fixture: 'daily' });

check('prayers-next-fajr', 'After Maghrib the next prayer is tomorrow\'s Fajr, shown as tomorrow', async (t) => {
  await t.tab('prayers');
  const fajr = refTimes([TOMORROW, 'jafari_leva', 'beirut', [0, 0, 0]]).fajr;
  const lead = (await viewText(t)).slice(0, 260);
  t.check(/fajr/i.test(lead) && lead.includes(fajr), `after Maghrib the view opens with "${lead.slice(0, 120)}", expected Fajr at ${fajr}`);
  t.check(/tomorrow|sun\b|20 dec/i.test(lead), 'the next-day Fajr must be marked as tomorrow');
  t.check(/1[01]h/i.test(lead), `the countdown to Fajr must read about 11 hours ("${lead.slice(0, 120)}")`);
  await t.tab('planning');
  const day1 = await viewText(t);
  const head = (await t.text('nextPrayer')) || day1;
  t.check(head.includes(fajr), `Planning names the next prayer as "${head.slice(0, 80)}", expected Fajr ${fajr}`);
  // December 19 and 20 both have Fajr at 05:19. The following evening
  // distinguishes a genuine next-day lookup from relabelling today's time.
  const monday = refTimes([day(2), 'jafari_leva', 'beirut', [0, 0, 0]]).fajr;
  assert.notStrictEqual(monday, fajr);
  await t.ev(`__t.jumpTo(${at(TOMORROW, '18:05')})`);
  await t.reload();
  t.check((await t.text('nextPrayer') || '').includes(monday), 'Planning must advance Fajr to ' + monday + ' on Sunday evening');
  await t.tab('prayers');
  const next = await t.text('.pr-hero') || '';
  t.check(/tomorrow/i.test(next) && /fajr/i.test(next) && next.includes(monday) && !next.includes(fajr),
    'the next prayer must use Monday’s time: ' + next);
}, { fixture: 'daily', now: at(TODAY, '18:05') });

check('prayers-offsets', 'Offset edits move only that prayer, by the minute, within plus or minus 20, survive a reload and reach Planning', async (t) => {
  await t.tab('prayers');
  const ref = TODAY_REF();
  const cfg = async () => (await stored(t)).prayerConfig || {};
  // Offsets may sit behind a tap on the prayer's row.
  const adj = async (id, delta, times) => {
    for (let i = 0; i < times; i++) {
      if (!(await t.has('prayerAdj', { id, delta }))) await t.tap('prayerRow', new RegExp(id === 'dhuhr' ? 'dohor' : id, 'i'), { id });
      await t.click('prayerAdj', { id, delta });
    }
  };
  await adj('fajr', 1, 3);
  t.check(Number((await cfg()).fajrOffsetMin) === 3, `three taps of +1 stored a Fajr offset of ${(await cfg()).fajrOffsetMin}`);
  let text = await viewText(t);
  t.check(text.includes(addMin(ref.fajr, 3)) && text.includes(ref.dhuhr) && text.includes(ref.maghrib), `with Fajr +3 the schedule must read ${addMin(ref.fajr, 3)}, ${ref.dhuhr}, ${ref.maghrib}`);
  t.check(Number((await cfg()).dhuhrOffsetMin || 0) === 0 && Number((await cfg()).maghribOffsetMin || 0) === 0, 'a Fajr offset must not change the other prayers');
  await adj('dhuhr', 1, 2);
  await t.reload();
  t.check(Number((await cfg()).fajrOffsetMin) === 3 && Number((await cfg()).dhuhrOffsetMin) === 2, 'offsets must survive a reload');
  const head = (await t.text('nextPrayer')) || (await viewText(t));
  t.check(head.includes(addMin(ref.dhuhr, 2)), `Planning shows "${head.slice(0, 80)}" for the next prayer, expected Dohor ${addMin(ref.dhuhr, 2)}`);
  await t.tab('prayers');
  await adj('maghrib', -1, 22);
  t.check(Number((await cfg()).maghribOffsetMin) === -20, `22 taps of -1 stored a Maghrib offset of ${(await cfg()).maghribOffsetMin}, limit -20`);
  text = await viewText(t);
  t.check(text.includes(addMin(ref.maghrib, -20)), `with Maghrib -20 the schedule must read ${addMin(ref.maghrib, -20)}`);
  await formatUnchanged(t);
}, { fixture: 'daily' });

check('prayers-ready', 'A subscribed device with permission shows active reminder labels', async (t) => {
  const sub = { endpoint: 'https://push.invalid/fixture', keys: { auth: 'fixture', p256dh: 'fixture' } };
  await t.ev(`localStorage.setItem('theo_command_push_v1', ${J(J(sub))})`);
  await t.reload();
  await t.tab('prayers');
  t.check(await t.ev("Array.from(document.querySelectorAll('.pr-alert.is-on'), el => el.textContent.trim()).join(',') === 'On,On,On'"),
    'all three selected prayers should read On when the device is ready');
  t.check(/alert on/i.test(await t.text('.pr-hero')), 'next prayer should confirm delivery is enabled');
}, { fixture: 'daily', page: { permission: 'granted' } });

check('prayers-permission', 'Saved Fajr preference is distinct from device setup while permission remains unrequested', async (t) => {
  const fajr = { id: 'fajr' };
  const ref = TODAY_REF();
  await t.tab('prayers');
  await t.need('prayerToggle', fajr);
  const selected = async () => (await t.attrs('prayerToggle', ['aria-pressed'], fajr))[0];
  t.check(await selected() === 'true', 'the default Fajr preference should be on');
  const line = await t.text('prayerSetup');
  t.check((await t.text('prayerToggle', fajr)).trim() === 'Saved', 'an unarmed device must show Saved instead of On');
  t.check(/fajr/i.test((await viewText(t)).slice(0, 260)) && /reminder saved.*enable on this device/i.test(line) &&
    !/alert on|will ring|receiving alerts/i.test(await viewText(t)), 'next Fajr must describe the saved preference and setup action: ' + line);
  await t.click('prayerSetup');
  const status = await t.text('prayerDevice');
  t.check(/this device/i.test(status) && /not set up|not enabled|not receiving|not allowed|permission/i.test(status) &&
    /enable/i.test(await t.text('#btn-prayer-sub-device')), 'one tap must reveal device status and setup: ' + status);
  await t.click('prayerToggle', fajr);
  t.check((await t.text('prayerToggle', fajr)).trim() === 'Muted', 'a muted prayer must visibly say Muted');
  t.check(await selected() === 'false' && (await stored(t)).prayerConfig.notifyFajr === false &&
    /fajr.*muted/i.test((await viewText(t)).slice(0, 300)), 'mute must persist and update the next Fajr status');
  await t.click('prayerToggle', fajr);
  t.check(await selected() === 'true' && (await stored(t)).prayerConfig.notifyFajr === true, 'save must restore the preference');
  t.check(await t.ev('__t.perm.asks === 0 && Notification.permission === "default"'), 'preferences must not request permission');
  t.check((await t.out()).length === 0, 'saving preferences initiated a device action');
  await t.reload();
  await t.tab('prayers');
  const text = await viewText(t);
  t.check(await selected() === 'true' && /reminder saved.*enable on this device/i.test(await t.text('prayerSetup')) &&
    [ref.fajr, ref.dhuhr, ref.maghrib].every(v => text.includes(v)),
    'device setup or reload changed the schedule or the saved choice');
  await formatUnchanged(t);
}, { fixture: 'daily', now: at(TODAY, '18:05'), page: { permission: 'default' } });

check('prayers-settings', 'Method and place change the times exactly as before; alert preferences are told apart from what this device can receive', async (t) => {
  await t.tab('prayers');
  // Settings may sit in closed drawers: open every one in the view, then look again.
  const reach = async (key, vars, label) => {
    if (await t.has(key, vars)) return;
    await t.ev(`void [...document.querySelectorAll(${J(`${SEL.view} details:not([open]) > summary`)})].forEach((s) => s.click())`);
    if (!(await t.appear(key, vars, 800))) await t.tap('prayerSettings', /settings|calculation|method|location/i);
    if (!(await t.appear(key, vars, 800))) throw new Pending(`${key} (${label})`);
  };
  await reach('prayerMethod', { id: 'jafari_lebanon' }, 'method choice');
  await t.click('prayerMethod', { id: 'jafari_lebanon' });
  t.check((await stored(t)).prayerConfig.method === 'jafari_lebanon', 'choosing the Lebanon method must store it');
  const leb = refTimes([TODAY, 'jafari_lebanon', 'beirut', [0, 0, 0]]);
  t.check((await viewText(t)).includes(leb.fajr), `with the Lebanon method Fajr must read ${leb.fajr}`);
  await reach('prayerMethod', { id: 'jafari_leva' }, 'method choice');
  await t.click('prayerMethod', { id: 'jafari_leva' });
  await reach('prayerPreset', { id: 'najaf' }, 'place choice');
  await t.click('prayerPreset', { id: 'najaf' });
  const najaf = refTimes([TODAY, 'jafari_leva', 'najaf', [0, 0, 0]]);
  const cfg = (await stored(t)).prayerConfig;
  t.check(cfg.timeZone === 'Asia/Baghdad' && Math.abs(cfg.lat - PLACES.najaf.lat) < 1e-6, `choosing Najaf stored ${cfg.locationName}, ${cfg.timeZone}`);
  const text = await viewText(t);
  t.check(text.includes(najaf.fajr) && text.includes(najaf.dhuhr) && text.includes(najaf.maghrib), `for Najaf the schedule must read ${najaf.fajr}, ${najaf.dhuhr}, ${najaf.maghrib}`);
  // Notifications are blocked on this device (stand-in): the preference stays on, and the view says the device cannot receive.
  t.check(await t.ev("Array.from(document.querySelectorAll('.pr-alert.is-on'), el => el.textContent.trim()).join(',') === 'Saved,Saved,Saved'"),
    'blocked delivery must not look active on any prayer row');
  t.check(cfg.enabled !== false, 'blocking notifications on the device must not switch the alert preference off');
  t.check(/reminder saved.*blocked on this device/i.test(await t.text('prayerSetup')) && await t.ev('__t.perm.asks === 0'),
    'denied permission must be labelled as blocked without another permission request');
  const all = `${text} ${(await t.text('sheet')) || ''}`;
  t.check(/this device|this browser|blocked|not receiving|cannot receive|no device/i.test(all), 'the view must say that this device cannot receive alerts, separately from the alert preference');
  t.check(!(await t.out()).some((o) => /^push-subscribe/.test(o)), 'viewing Prayers must not try to subscribe this device');
  await formatUnchanged(t);
}, { fixture: 'daily', page: { permission: 'denied' } });

// ---------------------------------------------------------------- run
function record() {
  const calc = loadCalc();
  console.log('const PRAYER_REF = {');
  for (const c of PRAYER_CASES) console.log(`  '${prayerKey(c)}': '${prayerRow(calc, c)}',`);
  console.log('};');
  for (const [name, [rec]] of Object.entries(SCORE_CASES)) console.log(`// score ${name}: ${scoreTotal(calc, rec)}`);
}

async function main() {
  if (flag('--record')) return record();
  if (flag('--list')) {
    for (const c of CHECKS) console.log(`  ${c.id.padEnd(18)} [${c.node ? 'source' : `${c.fixture}, ${c.vps.join('+')}`}] ${c.req}`);
    return;
  }
  assert.ok(path.relative(path.resolve(__dirname, '..'), OUT).startsWith('..') || path.parse(OUT).root !== path.parse(__dirname).root, `output must stay outside the repo (got ${OUT})`);
  assert.strictEqual(Object.keys(PRAYER_REF).length, PRAYER_CASES.length, 'every prayer case needs a reference row');
  fs.mkdirSync(path.join(OUT, 'shots'), { recursive: true });
  const results = [];
  const todo = CHECKS.flatMap((c) => (c.node ? [[c, 'source']] : c.vps.map((vp) => [c, vp]))).filter(([c, vp]) => wanted(`daily:${c.id}@${vp}`));
  const report = (run) => {
    run.fails = [...new Set(run.fails)];
    run.pending = [...new Set(run.pending)];
    run.status = run.fails.length ? 'FAIL' : run.pending.length ? 'PENDING' : 'PASS';
    results.push(run);
    console.log(`[${run.status}] ${run.id}${run.fails.map((m) => `\n         - ${m}`).join('')}${run.pending.length ? `\n         - needs: ${run.pending.join(', ')}` : ''}`);
  };
  const guard = async (run, fn) => {
    try {
      await fn();
    } catch (e) {
      if (e instanceof Pending) run.pending.push(e.message);
      else run.fails.push(`stopped: ${String(e.message).split('\n')[0]}`);
    }
  };

  for (const [c] of todo.filter(([c1]) => c1.node)) {
    const run = { id: `daily:${c.id}@source`, requirement: c.req, fails: [], pending: [] };
    await guard(run, () => c.run({ check: (ok, msg) => { if (!ok) run.fails.push(msg); return Boolean(ok); } }));
    report(run);
  }

  const inBrowser = todo.filter(([c]) => !c.node);
  let cleanupError;
  if (inBrowser.length) {
    const browser = await H.launch('planner-daily');
    try {
      for (const [c, vp] of inBrowser) {
        const run = { id: `daily:${c.id}@${vp}`, requirement: c.req, fixture: c.fixture, fails: [], pending: [] };
        const fx = FIXTURES[c.fixture];
        const t = await H.openPage(browser.cdp, browser.base, { viewport: dailyViews[vp], fixtureState: fx, now: c.now || NOW, ...(c.page || {}) });
        t.check = (ok, msg) => { if (!ok) run.fails.push(msg); return Boolean(ok); };
        t.soft = async (key, vars) => { const ok = await t.appear(key, vars, 600); if (!ok) run.pending.push(key); return ok; };
        try {
          await guard(run, () => c.run(t, fx, vp));
          for (const e of H.pageErrors(t)) run.fails.push(`page error: ${e}`);
          const ops = t.log.relayOps.filter((op) => op !== 'get_control');
          if (ops.length) run.fails.push(`unexpected calls to the (mocked) relay: ${[...new Set(ops)].join(', ')}`);
          const left = (await t.out().catch(() => [])).filter((o) => /^(open|share|push-subscribe)/.test(o));
          if (left.length) run.fails.push(`tried to leave the page: ${left.join(', ')}`);
          if (run.fails.length || run.pending.length) {
            run.shot = `shots/${run.id.replace(/[:@]/g, '-')}.png`;
            await t.shoot(path.join(OUT, run.shot)).catch(() => {});
          }
        } finally {
          await t.close();
        }
        report(run);
      }
    } finally {
      await browser.close().catch((err) => { cleanupError = err; });
    }
  }

  const count = (s) => results.filter((r) => r.status === s).length;
  let commit = '';
  try {
    const git = (...args) => require('child_process').execFileSync('git', args, { cwd: APP_ROOT, encoding: 'utf8', stdio: ['ignore', 'pipe', 'ignore'] }).trim();
    commit = git('rev-parse', '--short', 'HEAD');
    if (git('status', '--porcelain', '--', 'index.html', 'js', 'css', 'sw.js', 'manifest.json')) commit += '+uncommitted';
  } catch {}
  const file = path.join(OUT, 'daily.json');
  fs.writeFileSync(file, JSON.stringify({ suite: 'daily', app: APP_ROOT, commit, generatedAt: new Date().toISOString(), reference: 'pre-redesign build 9109fe6', summary: { pass: count('PASS'), fail: count('FAIL'), pending: count('PENDING') }, results, cleanupError: cleanupError?.message }, null, 1));
  console.log(`Daily checks: ${count('PASS')} pass, ${count('FAIL')} fail, ${count('PENDING')} pending\nApp:     ${APP_ROOT} (${commit})\nResults: ${file}`);
  if (cleanupError) throw cleanupError;
  if (STRICT && (count('FAIL') || count('PENDING'))) throw new Error(`--strict: ${count('FAIL')} failed, ${count('PENDING')} pending`);
  console.log(`verify_planner_daily: DONE (${results.length} checks${STRICT ? ', strict' : ''})`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
