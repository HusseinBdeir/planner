'use strict';
// Planner layout baseline (redesign Wave 1, worker C). Renders all eight views (Day, Week, Domains,
// Done, Tasks, Delegation, Score, Prayers) in both themes at desktop and phone size from synthetic
// fixtures, then saves screenshots, bounds checks and an inventory of actions, shortcuts, routes and
// counts. Same isolation as verify_planner_architect.cjs: fresh headless profile, fixed clock, mocked
// relay, every other outside request blocked. Nothing is written to the repo or to production.
// Run:    node scripts/verify_planner_layout.cjs [--smoke] [--strict] [--fonts] [--out <dir>]
// Output: %TEMP%/planner46d-baseline/{inventory.json,shots/*.png}
//   --smoke   one isolated fixture (22 plans, phone, light, Day) to confirm the harness works here
//   --strict  redesign targets (first action within 320 px, no clipped controls...) fail the run
//   --fonts   let the two Google Fonts hosts through (default: blocked, system fallback fonts)
const assert = require('assert');
const { spawn, execFileSync } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const REPO_ROOT = path.resolve(__dirname, '..');
const ARGV = process.argv.slice(2);
const SMOKE = ARGV.includes('--smoke');
const STRICT = ARGV.includes('--strict');
const FONTS = ARGV.includes('--fonts');
const OUT_BASE = path.resolve(
  ARGV.includes('--out') ? ARGV[ARGV.indexOf('--out') + 1] : process.env.PLANNER_LAYOUT_OUT || path.join(os.tmpdir(), 'planner46d-baseline')
);
const OUT = SMOKE ? path.join(OUT_BASE, 'smoke') : OUT_BASE;
assert.ok(path.relative(REPO_ROOT, OUT).startsWith('..') || path.parse(OUT).root !== path.parse(REPO_ROOT).root, `output must stay outside the repo (got ${OUT})`);

const RELAY_HOST = 'theo-edge-relay.husseinbdeir.workers.dev';
const FONT_HOSTS = ['fonts.googleapis.com', 'fonts.gstatic.com'];
const STORE_KEY = crypto.createHash('sha256').update('layout-baseline-test-key', 'utf8').digest('hex');
const MIME = { '.html': 'text/html; charset=utf-8', '.css': 'text/css; charset=utf-8', '.js': 'application/javascript; charset=utf-8', '.json': 'application/json; charset=utf-8', '.png': 'image/png', '.svg': 'image/svg+xml' };

// Fixed clock: Saturday 19 Dec 2026, 10:00 in Beirut (the day in the plan's screenshot).
const TIMEZONE = 'Asia/Beirut';
const NOW = Date.parse('2026-12-19T10:00:00+02:00');
const day = (offset) => new Date(Date.UTC(2026, 11, 19 + offset)).toISOString().slice(0, 10);
const TODAY = day(0);
const TUESDAY = day(3);
const HOUR = 3600e3;

const VIEWPORTS = { desktop: { width: 1440, height: 786, mobile: false }, phone: { width: 390, height: 844, mobile: true } };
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

// ---------------------------------------------------------------- synthetic fixtures
const plan = (id, title, planDate, extra = {}) => ({ id, title, category: 'work', buId: 'holding', planDate, daySlot: 'morning', estMin: 20, priority: 'p2', createdAt: NOW - 50 * 24 * HOUR, updatedAt: NOW - 24 * HOUR, ...extra });
const ROSTER = [
  { id: 'tm_1', name: 'Karim', role: 'Plant Manager', bu: 'manufacturing', phone: '' },
  { id: 'tm_2', name: 'Jad', role: 'Sales Lead', bu: 'trading', phone: '' }
];
const BUS = ['manufacturing', 'hospitality', 'trading', 'realestate_ins', 'holding', 'tech'];
const EARLIER_TITLES = [
  'Review WTC filter press quote', 'Confirm Blanca cold room service', 'Check Korri customs file', 'Renew 4235 lease annex',
  'Sign Holding audit letter', 'Update ISABI release notes', 'Order WTC mixer belts', 'Approve La Una menu costing',
  'Follow up Shacman parts order', 'Inspect 4235 roof repair', 'File Holding VAT return', 'Review THEO backlog',
  'Call WTC quarry supplier', 'Plan Palms winter rota', 'Reconcile Korri receivables', 'Book tenant walkthrough',
  'Prepare board summary', 'Rotate ISABI demo data', 'Schedule plant maintenance', 'مراجعة عقد المورد Supplier contract review'
];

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
  // B. A populated day (after the plan's second sketch): scheduled work, ready checks, earlier
  // plans, future dates, holds, every delegation stage, an idea, completed history and scores.
  const done = (id, title, agoHours, extra = {}) => plan(id, title, day(-Math.ceil(agoHours / 24)), { completed: true, completedAt: NOW - agoHours * HOUR, ...extra });
  const delegated = (name, status) => ({ category: 'people', isDelegated: true, assigneeName: name, delegationStatus: status });
  const populated = [
    plan('p_today_1', 'Review WTC production sheet', TODAY, { buId: 'manufacturing', estMin: 30, priority: 'p1', isFocusOutcome: true, horizon: 'today' }),
    plan('p_today_2', 'Call auditor for VAT file', TODAY, { category: 'people', daySlot: 'afternoon', horizon: 'today' }),
    plan('p_ready_hold', 'Verify Whish transfer', day(-2), { category: 'verify', kind: 'wait', hasAlarm: true, dueAt: NOW - HOUR, matureAt: NOW - HOUR, estMin: 15, amount: 250 }),
    plan('p_del_done', 'Confirm cement delivery', day(-1), { buId: 'manufacturing', ...delegated('Karim', 'done') }),
    plan('p_old_1', 'Renew 4235 lease annex', day(-9), { buId: 'realestate_ins' }),
    plan('p_old_2', 'مراجعة عقد المورد Supplier contract review with a long title that has to wrap on a phone', day(-19), { buId: 'trading', priority: 'p3' }),
    plan('p_del_working', 'Check mixer 4 bearings', day(1), { buId: 'manufacturing', ...delegated('Karim', 'working') }),
    plan('p_del_sent', 'Send Shacman VIN list', day(2), { buId: 'trading', ...delegated('Jad', 'sent') }),
    plan('p_del_assigned', 'Collect Korri customs papers', TUESDAY, { buId: 'trading', ...delegated('Jad', 'assigned') }),
    plan('p_tue', 'Site visit with contractor', TUESDAY, { buId: 'realestate_ins', estMin: 45 }),
    plan('p_week', 'Draft Blanca winter menu brief', '', { buId: 'hospitality', horizon: 'week' }),
    plan('p_idea', 'Idea: shared maintenance calendar', '', { category: 'ideas', buId: 'tech', horizon: 'backlog' }),
    plan('p_ship', 'Track filter press shipment', '', { category: 'shipping', kind: 'wait', buId: 'manufacturing', hasAlarm: true, dueAt: NOW + 50 * HOUR, matureAt: NOW + 50 * HOUR }),
    plan('p_pay', 'Hold supplier wire', '', { category: 'payments', kind: 'payment', buId: 'holding', hasAlarm: true, dueAt: NOW + 120 * HOUR, matureAt: NOW + 120 * HOUR, amount: 6000 }),
    plan('p_recur', 'Weekly plant walk', day(4), { buId: 'manufacturing', recur: 'weekly' }),
    done('p_done_1', 'Approve payroll run', 2),
    done('p_done_2', 'Sign NSSF clearance', 26),
    done('p_done_3', 'Reply to tenant notice', 70, { buId: 'realestate_ins' }),
    done('p_done_4', 'Close October books', 190)
  ];
  const state = (reminders, dailyScores = {}) => ({ reminders, deletedIds: [], dailyScores, teamRoster: ROSTER, updatedAt: NOW });
  const fixtures = {
    backlog22: { state: state(backlog), expect: { day: 0, earlier: 20, tuesday: 2, active: 22, done: 0, delegated: 3 } },
    populated: {
      state: state(populated, {
        [day(-1)]: { date: day(-1), dos: { wake: 'full' }, donts: { series: 'slip' }, updatedAt: NOW - 20 * HOUR },
        [day(-2)]: { date: day(-2), dos: { wake: 'half' }, donts: {}, updatedAt: NOW - 44 * HOUR }
      }),
      // Day = two scheduled + the matured hold + the delegation reported done. Earlier = the two old plans.
      expect: { day: 4, earlier: 2, tuesday: 2, active: 15, done: 4, delegated: 5 }
    }
  };
  // The 22-plan fixture has to be exact before it is rendered.
  const dates = backlog.map((r) => r.planDate);
  assert.deepStrictEqual(
    { total: backlog.length, earlier: dates.filter((d) => d < TODAY).length, today: dates.filter((d) => d === TODAY).length, tuesday: dates.filter((d) => d === TUESDAY).length, later: dates.filter((d) => d > TODAY).length, ids: new Set(backlog.map((r) => r.id)).size },
    { total: 22, earlier: 20, today: 0, tuesday: 2, later: 2, ids: 22 },
    'backlog22 fixture must be 22 plans: 20 earlier, 0 today, 2 on Tuesday'
  );
  assert.strictEqual(new Date(`${TUESDAY}T12:00:00Z`).getUTCDay(), 2, 'the two future plans must fall on a Tuesday');
  return fixtures;
}

const seedScript = (fixtureState, theme) => `(() => {
  const RealDate = Date;
  class FixedDate extends RealDate {
    constructor(...a) { super(...(a.length ? a : [${NOW}])); }
    static now() { return ${NOW}; }
  }
  window.Date = FixedDate;
  window.__PLANNER_HEADLESS_TEST = true;
  window.__PLANNER_ALLOW_PAIR_MOCK_FETCH = true;
  if (localStorage.getItem('theo_command_state_v1')) return;
  localStorage.setItem('theo_cmd_store_key_v1', '${STORE_KEY}');
  localStorage.setItem('theo_cmd_theme_v2', '${theme}');
  localStorage.setItem('theo_command_state_v1', ${JSON.stringify(JSON.stringify(fixtureState))});
})()`;

// ---------------------------------------------------------------- harness (as verify_planner_architect.cjs)
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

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

// One fresh browser context per page: seeded storage, fixed clock and time zone, network fenced in.
async function openPage(cdp, base, { viewport, theme, fixtureState, url = '' }) {
  const { browserContextId } = await cdp.send('Target.createBrowserContext');
  const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
  const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
  const S = (m, p) => cdp.send(m, p, sessionId);
  const log = { errors: [], relayOps: [], blockedHosts: new Set() };
  cdp.handlers.push((msg) => {
    if (msg.sessionId !== sessionId) return;
    if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
      log.errors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
    } else if (msg.method === 'Runtime.exceptionThrown') {
      log.errors.push(`uncaught: ${msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text}`);
    } else if (msg.method === 'Fetch.requestPaused') {
      const { requestId, request } = msg.params;
      const host = new URL(request.url).hostname;
      if (FONTS && FONT_HOSTS.includes(host) && request.method === 'GET') {
        S('Fetch.continueRequest', { requestId }).catch(() => {});
      } else if (host === RELAY_HOST) {
        let op = '';
        try { op = JSON.parse(request.postData || 'null')?.op || ''; } catch {}
        log.relayOps.push(op || new URL(request.url).pathname);
        S('Fetch.fulfillRequest', {
          requestId,
          responseCode: 200,
          responseHeaders: [
            { name: 'Content-Type', value: 'application/json' },
            { name: 'Access-Control-Allow-Origin', value: request.headers.Origin || request.headers.origin || base },
            { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
            { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' }
          ],
          body: Buffer.from(JSON.stringify({ ok: true, serverTime: new Date(NOW).toISOString(), docs: {} })).toString('base64')
        }).catch(() => {});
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
  await S('Emulation.setTimezoneOverride', { timezoneId: TIMEZONE });
  const setViewport = (height = viewport.height) =>
    S('Emulation.setDeviceMetricsOverride', { width: viewport.width, height, deviceScaleFactor: viewport.mobile ? 2 : 1, mobile: viewport.mobile });
  await setViewport();
  await S('Page.addScriptToEvaluateOnNewDocument', { source: seedScript(fixtureState, theme) });

  const ev = async (expression) => {
    const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
    if (r.exceptionDetails) throw new Error(`eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
    return r.result.value;
  };
  const waitFor = async (expression, label, timeoutMs = 10000) => {
    const t0 = Date.now();
    while (Date.now() - t0 < timeoutMs) {
      try {
        if (await ev(expression)) return;
      } catch {}
      await sleep(100);
    }
    throw new Error(`timed out waiting for ${label}${log.errors.length ? `\n  page errors: ${log.errors.slice(-3).join('\n  ')}` : ''}`);
  };
  const go = async (relUrl) => {
    await S('Page.navigate', { url: `${base}/${relUrl}` });
    await waitFor('document.readyState === "complete" && !!document.querySelector(".cmd-view:not([hidden])")?.children.length', `boot ${relUrl || '/'}`);
    await sleep(500);
  };
  const shoot = async (file) => {
    const buf = Buffer.from((await S('Page.captureScreenshot', { format: 'png' })).data, 'base64');
    fs.writeFileSync(file, buf);
    return { bytes: buf.length, width: buf.readUInt32BE(16), height: buf.readUInt32BE(20) };
  };
  const key = async (k, code) => {
    await S('Input.dispatchKeyEvent', { type: 'keyDown', key: k, code, ...(k.length === 1 ? { text: k } : {}) });
    await S('Input.dispatchKeyEvent', { type: 'keyUp', key: k, code });
  };
  await go(url);
  return { S, ev, waitFor, go, shoot, key, setViewport, log, close: () => cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {}) };
}

// ---------------------------------------------------------------- in-page probe (runs in the browser)
function probe() {
  const vw = innerWidth;
  const vh = innerHeight;
  const txt = (el) => (el ? el.innerText || el.textContent || '' : '').replace(/\s+/g, ' ').trim();
  const num = (s) => (/(\d+)/.exec(s || '') ? Number(/(\d+)/.exec(s)[1]) : null);
  const shown = (el) => {
    if (!el || el.closest('[hidden]')) return false;
    const r = el.getBoundingClientRect();
    return r.width > 0 && r.height > 0 && getComputedStyle(el).visibility !== 'hidden';
  };
  const box = (el) => {
    if (!shown(el)) return null;
    const r = el.getBoundingClientRect();
    return { x: Math.round(r.left), y: Math.round(r.top), w: Math.round(r.width), h: Math.round(r.height) };
  };
  const view = document.querySelector('.cmd-view:not([hidden])');
  const stage = document.getElementById('cmd-stage');
  const q = (sel) => (view ? [...view.querySelectorAll(sel)].filter(shown) : []);
  // Stable name for a control: its action, else its first data attribute, else its id.
  const keyOf = (el) => {
    if (el.dataset.act) return `act:${el.dataset.act}`;
    for (const a of el.attributes) {
      if (a.name.startsWith('data-') && a.name !== 'data-id') return a.name + (/^[a-z][a-z_-]{0,23}$/i.test(a.value) ? `=${a.value}` : '');
    }
    return el.id ? `#${el.id}` : el.tagName.toLowerCase() + (el.classList[0] ? `.${el.classList[0]}` : '');
  };
  const toasts = [...document.querySelectorAll('#toast-stack > *')].filter(shown).map((t) => t.getBoundingClientRect());
  const actions = { chrome: {}, view: {} };
  const labels = {};
  const offscreen = new Set();
  const dataAttrs = new Set();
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
    if (r.right > vw + 1 || r.left < -1) offscreen.add(k);
    if (Math.min(r.width, r.height) < 44) smallTargets += 1;
    if (toasts.some((t) => r.left < t.right && r.right > t.left && r.top < t.bottom && r.bottom > t.top)) underToast += 1;
  }
  const wide = vw >= 1120;
  const dock = document.getElementById('cmd-bottom-dock');
  const nav = document.getElementById(wide ? 'hud-desktop-nav' : 'cmd-bottom-dock');
  const usableBottom = shown(dock) ? dock.getBoundingClientRect().top : vh;
  const fits = (b) => Boolean(b && b.y >= 0 && b.y + b.h <= usableBottom);
  const ready = q('.day-outcomes-card').find((c) => /ready to verify/i.test(txt(c.querySelector('.day-outcomes-head'))));
  const review = view ? view.querySelector('.carried-triage-card') : null;
  const first = box(ready || review);
  const rowIds = q('[data-row-id], [data-del-card-id]').map((e) => e.dataset.rowId || e.dataset.delCardId);
  const bg = getComputedStyle(document.body).backgroundColor.match(/[\d.]+/g) || [];
  return {
    theme: document.documentElement.getAttribute('data-theme'),
    bgLuma: bg.length >= 3 ? Math.round(0.2126 * bg[0] + 0.7152 * bg[1] + 0.0722 * bg[2]) : null,
    font: getComputedStyle(document.body).fontFamily.split(',')[0].replace(/["']/g, '').trim(),
    webFontLoaded: [...document.fonts].some((f) => f.status === 'loaded'),
    gateHidden: !shown(document.getElementById('planner-auth-gate')),
    sheetOpen: shown(document.getElementById('sheet-backdrop')),
    activeView: view ? view.dataset.view : '',
    activeMode: txt(document.querySelector('.planning-mode-btn.active')) ? document.querySelector('.planning-mode-btn.active').dataset.planningMode : '',
    search: location.search,
    counts: {
      modes: Object.fromEntries(q('.planning-mode-btn').map((b) => [b.dataset.planningMode, num(txt(b))])),
      strip: Object.fromEntries(q('.horizon-day-cell').map((c) => [c.dataset.planDate, Number(txt(c.querySelector('.horizon-day-count')))])),
      stripActive: q('.horizon-day-cell.active').map((c) => c.dataset.planDate).join(','),
      carried: review ? num(txt(review.querySelector('.carried-triage-title'))) : 0,
      ready: ready ? num(txt(ready.querySelector('.day-outcomes-head'))) : 0,
      summary: txt(view && view.querySelector('.day-summary-heading')),
      weekColumns: q('.horizon-col').map((c) => `${txt(c.querySelector('.horizon-col-title'))}: ${txt(c.querySelector('.bento-count'))}`),
      domainCards: q('.bu-plan-card').length,
      filters: q('.filter-pill').map(txt),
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
      together: { dateAndLoad: fits(box(view && view.querySelector('.day-architect-summary'))), nextAction: fits(box(ready || q('.arch-task-row')[0] || review)), backlog: fits(box(review)) },
      controls,
      offscreen: [...offscreen].sort(),
      smallTargets,
      toasts: toasts.length,
      underToast,
      banners: ['planner-push-banner', 'planner-pair-banner', 'planner-migrate-banner'].filter((id) => shown(document.getElementById(id)))
    },
    actions,
    labels,
    dataAttrs: [...dataAttrs]
  };
}

// ---------------------------------------------------------------- static inventory (from source)
function staticInventory() {
  const read = (rel) => fs.readFileSync(path.join(REPO_ROOT, rel), 'utf8');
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
    iosShortcutFiles: fs.readdirSync(path.join(REPO_ROOT, 'assets')).filter((f) => f.endsWith('.shortcut')).sort()
  };
}

// ---------------------------------------------------------------- run
async function main() {
  const fixtures = buildFixtures();
  const swVer = (fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8').match(/CACHE_NAME\s*=\s*'bhf-planner-v([\d.]+)'/) || [])[1] || '';
  let commit = '';
  try { commit = execFileSync('git', ['rev-parse', '--short', 'HEAD'], { cwd: REPO_ROOT, encoding: 'utf8' }).trim(); } catch {}
  const shotsDir = path.join(OUT, 'shots');
  fs.rmSync(shotsDir, { recursive: true, force: true });
  fs.mkdirSync(shotsDir, { recursive: true });

  const matrix = [];
  for (const fixture of SMOKE ? ['backlog22'] : Object.keys(fixtures)) {
    for (const vp of SMOKE ? ['phone'] : Object.keys(VIEWPORTS)) {
      for (const theme of SMOKE ? ['light'] : THEMES) matrix.push({ fixture, vp, theme });
    }
  }
  const views = SMOKE ? VIEWS.slice(0, 1) : VIEWS;
  const runs = [];
  const findings = []; // redesign targets the current layout misses (expected at baseline)
  const defects = []; // things that are broken in the app today (fail the run after the baseline is saved)
  const labels = {};
  const seenAttrs = new Set();
  const relayOps = new Set();
  const blockedHosts = new Set();
  let routes = [];
  let keyboard = [];
  let fontNote = '';

  let seat = null;
  let userDataDir = '';
  let srv = null;
  let proc = null;
  let cdp = null;
  try {
    seat = await acquireSharedLightSeat('planner-layout');
    const cdpPort = await freePort();
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-layout-verify-'));
    let port;
    ({ srv, port } = await startStatic(REPO_ROOT));
    const base = `http://127.0.0.1:${port}`;
    proc = spawn(findBrowser(), ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--hide-scrollbars', 'about:blank'], { stdio: 'ignore', windowsHide: true });
    let version = null;
    for (let i = 0; i < 60 && !version; i++) {
      await sleep(250);
      try { version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {}
    }
    assert.ok(version, 'browser CDP endpoint did not start');
    cdp = new Cdp(version.webSocketDebuggerUrl);
    await cdp.ready;

    // Checks the page stayed read-only and returns its console errors and uncaught exceptions.
    const finish = (t, name) => {
      const writes = t.log.relayOps.filter((op) => op !== 'get_control');
      assert.deepStrictEqual(writes, [], `${name}: the page must not send anything but reads to the (mocked) relay`);
      t.log.relayOps.forEach((op) => relayOps.add(op));
      t.log.blockedHosts.forEach((h) => blockedHosts.add(h));
      return [...new Set(t.log.errors.filter((e) => !/Failed to load resource|net::ERR_|favicon/i.test(e)).map((e) => e.split('\n')[0]))];
    };

    for (const { fixture, vp, theme } of matrix) {
      const viewport = VIEWPORTS[vp];
      const { state, expect } = fixtures[fixture];
      const t = await openPage(cdp, base, { viewport, theme, fixtureState: state });
      const group = `${fixture}-${vp}-${theme}`;
      try {
        for (const [i, v] of views.entries()) {
          const id = `${group}-${i + 1}-${v.name}`;
          await t.ev(`document.querySelector('[data-tab="${v.tab}"]').click()`);
          if (v.mode) await t.ev(`document.querySelector('.planning-mode-btn[data-planning-mode="${v.mode}"]').click()`);
          await t.waitFor(
            `(() => { const el = document.querySelector('.cmd-view:not([hidden])'); return !!el && el.dataset.view === '${v.tab}' && el.children.length > 0 && ${v.mode ? `document.querySelector('.planning-mode-btn.active')?.dataset.planningMode === '${v.mode}'` : 'true'}; })()`,
            id
          );
          await t.ev(`void (document.getElementById('cmd-stage').scrollTop = 0)`);
          await sleep(350);
          const p = await t.ev(`(${probe})()`);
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

          // Hard checks: the baseline itself must be sound.
          const scale = viewport.mobile ? 2 : 1;
          assert.ok(p.gateHidden, `${id}: sign-in gate must stay hidden for the seeded device`);
          assert.strictEqual(p.activeView, v.tab, `${id}: active view`);
          assert.strictEqual(p.theme, theme, `${id}: theme attribute`);
          assert.ok(theme === 'light' ? p.bgLuma > 170 : p.bgLuma < 80, `${id}: ${theme} background luma ${p.bgLuma}`);
          assert.deepStrictEqual([shot.width, shot.height], [viewport.width * scale, viewport.height * scale], `${id}: screenshot size`);
          assert.ok(shot.bytes > 8000, `${id}: screenshot looks blank (${shot.bytes} bytes)`);
          assert.ok(p.bounds.pageOverflowX <= 0, `${id}: page scrolls sideways by ${p.bounds.pageOverflowX}px`);
          assert.strictEqual(p.bounds.navButtons, 5, `${id}: five destinations must sit inside the viewport`);
          assert.ok(p.bounds.controls > 0 && Object.keys(p.actions.view).length > 0, `${id}: view has no controls`);
          if (v.tab === 'planning') {
            const c = p.counts;
            assert.deepStrictEqual(
              { day: c.modes.day, active: c.modes.domains, done: c.modes.completed, all: c.strip.all, today: c.strip[TODAY], tuesday: c.strip[TUESDAY], badge: c.badges.planning },
              { day: expect.day, active: expect.active, done: expect.done, all: expect.active, today: expect.day, tuesday: expect.tuesday, badge: String(expect.active) },
              `${id}: plan counts`
            );
            assert.strictEqual(c.badges.delegated, String(expect.delegated), `${id}: delegation badge`);
            if (v.mode === 'day') assert.strictEqual(c.carried, expect.earlier, `${id}: earlier plans`);
          }

          // Redesign targets: recorded for the baseline, enforced with --strict.
          const miss = (rule, value, target) => findings.push({ run: id, rule, value, target });
          if (v.name === 'day' && vp === 'phone') {
            const fa = p.bounds.firstAction;
            if (!fa || fa.top > FIRST_ACTION_MAX_TOP || !fa.fits) miss('phone first action starts within 320px and fits above the dock', fa ? `top ${fa.top}, bottom ${fa.bottom}, usable to ${p.bounds.usableBottom}` : 'none', `top <= ${FIRST_ACTION_MAX_TOP}`);
          }
          if (v.name === 'day' && vp === 'desktop') {
            const tg = p.bounds.together;
            if (!tg.dateAndLoad || !tg.nextAction || !tg.backlog) miss('desktop date, load, next action and backlog visible together', JSON.stringify(tg), 'all true');
          }
          if (p.bounds.offscreen.length) miss('controls beyond the viewport edge', p.bounds.offscreen.join(', '), 'none');
          if (p.bounds.underToast) miss('controls covered by a floating notice', p.bounds.underToast, 0);
          if (vp === 'phone' && p.bounds.smallTargets) miss(`phone touch targets under ${MIN_TOUCH}px`, `${p.bounds.smallTargets} of ${p.bounds.controls}`, 0);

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

    if (!SMOKE) {
      // Routes and keyboard shortcuts, checked once on the populated desktop fixture (read-only).
      const t = await openPage(cdp, base, { viewport: VIEWPORTS.desktop, theme: 'light', fixtureState: fixtures.populated.state });
      try {
        const manifest = JSON.parse(fs.readFileSync(path.join(REPO_ROOT, 'manifest.json'), 'utf8'));
        const wanted = [
          ...manifest.shortcuts.map((s) => [s.url.replace(/^\.\//, ''), new URL(s.url, 'http://x/').searchParams.get('tab'), false]),
          ['?prayer=1', 'prayers', false],
          ['?tab=score&close=1', 'score', true],
          ['?taskId=p_today_1', 'tasks', false]
        ];
        for (const [url, tab, sheet] of wanted) {
          await t.go(url);
          const opened = !sheet || (await t.waitFor(`!document.getElementById('sheet-backdrop').hidden`, `${url} sheet`, 4000).then(() => true, () => false));
          const p = await t.ev(`(${probe})()`);
          assert.strictEqual(p.activeView, tab, `route ${url} opens ${tab}`);
          assert.strictEqual(p.search, '', `route ${url} is cleared from the address after it is handled`);
          routes.push({ url, opens: p.activeView, sheetOpen: p.sheetOpen, sheetExpected: sheet });
          if (!opened) defects.push({ where: `route ${url}`, problem: 'the sheet this link should open did not open' });
          if (p.sheetOpen) await t.ev(`document.getElementById('sheet-close-btn').click()`);
        }
        await t.go('?tab=planning');
        await t.ev(`document.activeElement && document.activeElement.blur()`);
        await t.key('n', 'KeyN');
        await t.waitFor(`!document.getElementById('sheet-backdrop').hidden`, 'n opens New Plan');
        keyboard.push({ key: 'n', where: 'Planning or Tasks, not typing', result: `sheet: ${await t.ev(`document.getElementById('sheet-title-wrap').innerText.replace(/\\s+/g, ' ').trim().slice(0, 60)`)}` });
        await t.key('Escape', 'Escape');
        await t.waitFor(`document.getElementById('sheet-backdrop').hidden`, 'Escape closes the sheet');
        keyboard.push({ key: 'Escape', where: 'open sheet', result: 'sheet closed' });
        assert.strictEqual(await t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.length`), fixtures.populated.state.reminders.length, 'route and keyboard checks must not add or remove plans');
        for (const error of finish(t, 'routes')) defects.push({ where: 'routes and keyboard pass', problem: error });
        console.log(`[${defects.length ? 'FAIL' : 'PASS'}] routes (${routes.length}) and keyboard (${keyboard.length})`);
      } finally {
        await t.close();
      }
    }
  } finally {
    try { cdp?.ws.close(); } catch {}
    try { proc?.kill(); } catch {}
    try { srv?.close(); } catch {}
    await sleep(300);
    if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    try { seat?.leaveSync(); } catch {}
  }

  const src = staticInventory();
  const rendered = new Set(runs.flatMap((r) => [...Object.keys(r.actions.view), ...Object.keys(r.actions.chrome)]).filter((k) => k.startsWith('act:')).map((k) => k.slice(4)));
  const inventory = {
    generatedAt: new Date().toISOString(),
    build: swVer,
    commit,
    mode: SMOKE ? 'smoke' : 'full',
    clock: { now: new Date(NOW).toISOString(), today: TODAY, tuesday: TUESDAY, timeZone: TIMEZONE },
    isolation: { browser: 'headless, fresh temporary profile', relay: `mocked; ops seen: ${[...relayOps].join(', ') || 'none'}`, blockedHosts: [...blockedHosts].sort(), fonts: fontNote },
    viewports: VIEWPORTS,
    themes: THEMES,
    views: VIEWS,
    fixtures: Object.fromEntries(Object.entries(fixtures).map(([k, f]) => [k, { reminders: f.state.reminders.length, expect: f.expect }])),
    // "Not rendered" = only reachable through a sheet, an expanded row or another state; check those by hand.
    source: { ...src, actionsRenderedAtBaseline: [...rendered].sort(), actionsNotRenderedAtBaseline: src.actions.filter((a) => !rendered.has(a)), dataAttributesNotOnAVisibleControl: src.dataAttributes.filter((a) => !seenAttrs.has(a)) },
    routes,
    keyboard,
    labels: Object.fromEntries(Object.entries(labels).sort()),
    defects,
    findings,
    runs
  };
  const file = path.join(OUT, 'inventory.json');
  fs.writeFileSync(file, JSON.stringify(inventory, null, 1));

  const byRule = {};
  for (const f of findings) byRule[f.rule] = (byRule[f.rule] || 0) + 1;
  for (const r of runs.filter((x) => x.view === 'day')) {
    const fa = r.bounds.firstAction;
    console.log(`  ${r.id}: day ${r.counts.modes.day}, earlier ${r.counts.carried}, active ${r.counts.modes.domains}, done ${r.counts.modes.completed}, first action ${fa ? `${fa.kind} at ${fa.top}px` : 'none'}, strip highlight '${r.counts.stripActive}'`);
  }
  console.log(`Redesign targets missed at baseline: ${findings.length}${Object.entries(byRule).map(([k, n]) => `\n  ${n} x ${k}`).join('')}`);
  console.log(`Screenshots: ${fs.readdirSync(shotsDir).length} in ${shotsDir}\nInventory:   ${file}`);
  if (defects.length) throw new Error(`baseline saved, but the app has ${defects.length} defect(s):\n${defects.map((d) => `  ${d.where}: ${d.problem}`).join('\n')}`);
  if (STRICT && findings.length) throw new Error(`--strict: ${findings.length} redesign target(s) missed`);
  console.log(`verify_planner_layout: ${SMOKE ? 'SMOKE FIXTURE PASSED' : `ALL ${runs.length} VIEW BASELINES PASSED`}`);
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
