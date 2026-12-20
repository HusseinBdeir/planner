'use strict';
// Headless isolated verification for Wave 1 anonymous Planner variants:
//   design/planner/next/variant-a.html
//   design/planner/next/variant-b.html
// Zero live endpoints, fresh temp browser profile, all non-local requests blocked via CDP Fetch.
// Run: node design/planner/next/verify_variants.cjs

const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const vm = require('vm');

const DIR = __dirname;
const REPO = path.resolve(DIR, '..', '..', '..');
const REAL_USER_HOME = fs.existsSync('C:\\Users\\hbdei\\.theo') ? 'C:\\Users\\hbdei' : os.homedir();
const FILES = {
  a: fs.readFileSync(path.join(DIR, 'variant-a.html'), 'utf8'),
  b: fs.readFileSync(path.join(DIR, 'variant-b.html'), 'utf8')
};
const STATES_MD = fs.readFileSync(path.join(DIR, 'states.md'), 'utf8');
const SHOTS_DIR = path.join(REAL_USER_HOME, '.theo', 'task-previews', 'planner-c69-D');

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
function ok(cond, msg) {
  assert.ok(cond, msg);
  passed++;
}

function staticChecks() {
  ok(!/[—→]/.test(STATES_MD), 'states.md has zero em-dashes or arrows');
  const appSrc = fs.readFileSync(path.join(REPO, 'js', 'app.js'), 'utf8');
  const aIdx = appSrc.indexOf('const deg2rad');
  const bIdx = appSrc.indexOf('const prayers = [', aIdx);
  const ctx = {
    SHIA_METHODS: [{ id: 'jafari_leva', fajrAngle: 16, maghribAngle: 4, dhuhrMin: 1 }],
    normalizePrayerConfig: (c) => c,
    todayIso: () => '2026-12-20',
    state: {},
    Intl, Date, Math, Number, String
  };
  vm.createContext(ctx);
  vm.runInContext(
    appSrc.slice(aIdx, bIdx) + ' return [fajrT.time24, dhuhrT.time24, maghribT.time24].join(" "); } this.compute = computeShiaPrayerTimesForDate;',
    ctx
  );
  const cfg = { method: 'jafari_leva', lat: 33.8938, lng: 35.5018, timeZone: 'Asia/Beirut', fajrOffsetMin: 0, dhuhrOffsetMin: 0, maghribOffsetMin: 0 };

  for (const key of ['a', 'b']) {
    const html = FILES[key];
    const label = `variant-${key}.html`;
    ok(!/\p{Extended_Pictographic}/u.test(html), `${label}: zero emoji`);
    ok(!/[—→]/.test(html), `${label}: zero em-dash or arrow`);
    ok(!/https?:\/\//i.test(html), `${label}: zero external URLs`);
    ok(!/\b(fetch\(|XMLHttpRequest|WebSocket|sendBeacon|serviceWorker|EventSource|localStorage|sessionStorage|indexedDB|getUserMedia|Notification)/.test(html), `${label}: zero network/storage/permission APIs`);
    ok(/connect-src 'none'/.test(html), `${label}: strict CSP connect-src 'none'`);
    const m = html.match(/var ANCHORS = (\{[\s\S]*?\});/);
    ok(m, `${label}: ANCHORS table found`);
    const anchors = vm.runInNewContext('(' + m[1] + ')');
    for (const iso of Object.keys(anchors)) {
      const expected = ctx.compute(iso, cfg);
      ok(anchors[iso] === expected, `${label}: prayer anchor ${iso} (${anchors[iso]} === ${expected})`);
    }
  }
}

function findBrowsers() {
  const candidates = [
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe'
  ];
  const found = candidates.filter((p) => fs.existsSync(p));
  if (!found.length) throw new Error('Headless Chrome/Edge binary not found');
  return found;
}

async function acquireSharedLightSeat(label) {
  try {
    const { pathToFileURL } = require('node:url');
    const candidates = [
      process.env.ISABI_APP_SRC ? path.join(process.env.ISABI_APP_SRC, 'build', '_browser_slot.mjs') : '',
      path.resolve(REPO, '..', '..', 'isabi-app', 'build', '_browser_slot.mjs'),
      path.join(REAL_USER_HOME, 'bhfirms', 'isabi-app', 'build', '_browser_slot.mjs')
    ].filter(Boolean);
    const slotPath = candidates.find((p) => fs.existsSync(p));
    if (!slotPath) return { entered: false, leaveSync() {} };
    const mod = await import(pathToFileURL(slotPath).href);
    return typeof mod.enterLightSuiteSync === 'function'
      ? mod.enterLightSuiteSync({ label, priority: false })
      : { entered: false, leaveSync() {} };
  } catch {
    return { entered: false, leaveSync() {} };
  }
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const port = s.address().port;
      s.close(() => resolve(port));
    });
    s.on('error', reject);
  });
}

function servePrototypes() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const pathname = decodeURIComponent(req.url.split('?')[0]);
      if (pathname === '/variant-a.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(FILES.a);
        return;
      }
      if (pathname === '/variant-b.html') {
        res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
        res.end(FILES.b);
        return;
      }
      res.writeHead(404);
      res.end();
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function launchHeadlessCdp() {
  const errors = [];
  for (const exe of findBrowsers()) {
    const cdpPort = await freePort();
    const profileDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-next-w1-'));
    let stderrBuf = '';
    const proc = spawn(
      exe,
      [
        '--headless=new',
        '--no-sandbox',
        '--disable-gpu',
        '--mute-audio',
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-background-networking',
        '--remote-debugging-address=127.0.0.1',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${profileDir}`,
        'about:blank'
      ],
      { stdio: ['ignore', 'ignore', 'pipe'], windowsHide: true }
    );
    proc.stderr.on('data', (d) => { if (stderrBuf.length < 2000) stderrBuf += d.toString(); });
    let ver = null;
    for (let i = 0; i < 50 && !ver; i++) {
      if (proc.exitCode !== null) break;
      await sleep(200);
      try { ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {}
    }
    if (ver && ver.webSocketDebuggerUrl) {
      return { proc, ver, profileDir };
    }
    errors.push(`${path.basename(exe)} (exit=${proc.exitCode}): ${stderrBuf.trim().slice(0, 240)}`);
    try { proc.kill(); } catch {}
    await sleep(200);
    try { fs.rmSync(profileDir, { recursive: true, force: true }); } catch {}
  }
  throw new Error('CDP failed to start across browsers: ' + errors.join(' | '));
}

async function main() {
  staticChecks();
  fs.mkdirSync(SHOTS_DIR, { recursive: true });
  const lightSeat = await acquireSharedLightSeat('planner-next-w1');
  const { srv, port } = await servePrototypes();
  const baseUrl = `http://127.0.0.1:${port}`;
  let proc = null;
  let profileDir = '';
  let ws;
  const externalRequests = [];
  const savedShots = [];

  try {
    const launched = await launchHeadlessCdp();
    proc = launched.proc;
    profileDir = launched.profileDir;
    const ver = launched.ver;

    ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });

    let msgId = 0;
    const pending = new Map();
    const listeners = new Set();
    ws.addEventListener('message', (ev) => {
      const m = JSON.parse(ev.data);
      if (m.id && pending.has(m.id)) {
        const p = pending.get(m.id);
        pending.delete(m.id);
        m.error ? p.j(new Error(m.error.message)) : p.r(m.result);
        return;
      }
      listeners.forEach((fn) => fn(m));
    });
    const send = (method, params = {}, sessionId) => new Promise((r, j) => {
      const id = ++msgId;
      pending.set(id, { r, j });
      ws.send(JSON.stringify({ id, method, params, sessionId }));
    });

    async function withPage(label, { variant, w, h, mobile, query = '' }, fn) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => send(m, p, sessionId);
      const errors = [];
      const onEvent = (m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Fetch.requestPaused') {
          const u = m.params.request.url;
          if (u.startsWith(baseUrl)) S('Fetch.continueRequest', { requestId: m.params.requestId }).catch(() => {});
          else {
            externalRequests.push(u);
            S('Fetch.failRequest', { requestId: m.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
          }
        }
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
      };
      listeners.add(onEvent);
      await S('Runtime.enable');
      await S('Page.enable');
      await S('Log.enable');
      await S('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile: !!mobile });
      if (mobile) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });

      const ev = async (expr) => {
        const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(`${label}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n${expr}`);
        return r.result.value;
      };
      const waitFor = async (expr, desc) => {
        for (let i = 0; i < 60; i++) {
          try { if (await ev(expr)) return; } catch {}
          await sleep(40);
        }
        throw new Error(`${label}: timeout waiting for ${desc}`);
      };
      const click = (sel) => ev(`(() => {
        const all = [...document.querySelectorAll(${JSON.stringify(sel)})];
        const el = all.find((n) => { const r = n.getBoundingClientRect(); return r.width > 0 && r.height > 0 && getComputedStyle(n).visibility !== 'hidden'; }) || all[0];
        if (!el) throw new Error('Selector not found: ' + ${JSON.stringify(sel)});
        el.click();
        return true;
      })()`);
      const shot = async (name) => {
        const { data } = await S('Page.captureScreenshot', { format: 'png' });
        const out = path.join(SHOTS_DIR, `${name}.png`);
        fs.writeFileSync(out, Buffer.from(data, 'base64'));
        savedShots.push(out);
      };

      const url = `${baseUrl}/variant-${variant}.html${query ? ('?' + query) : ''}`;
      await S('Page.navigate', { url });
      await waitFor('!!window.__plannerNext && document.readyState === "complete"', 'boot');
      await sleep(50);
      try {
        await fn({ ev, waitFor, click, shot });
        ok(errors.length === 0, `${label}: console/runtime errors: ${JSON.stringify(errors)}`);
      } finally {
        listeners.delete(onEvent);
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      }
    }

    const layoutAuditExpr = `(() => {
      const vw = innerWidth, vh = innerHeight;
      const dock = document.getElementById('dock');
      const dockVis = dock && getComputedStyle(dock).display !== 'none';
      const dockTop = dockVis ? dock.getBoundingClientRect().top : vh;
      const smallTargets = [];
      document.querySelectorAll('button, input, select, [role="checkbox"]').forEach((el) => {
        const r = el.getBoundingClientRect();
        const cs = getComputedStyle(el);
        if (!r.width || !r.height || cs.display === 'none' || cs.visibility === 'hidden') return;
        if (el.closest('.toast:not(.on)') || el.closest('.phone-sheet:not(.on)')) return;
        if (vw < 1024 && (r.height < 43.5 || r.width < 43.5)) {
          smallTargets.push((el.getAttribute('data-act') || el.id || el.textContent.trim()).slice(0, 28) + ':' + Math.round(r.width) + 'x' + Math.round(r.height));
        }
      });
      const capInput = document.getElementById('captureInput');
      const inputPx = capInput ? parseFloat(getComputedStyle(capInput).fontSize) : 16;
      const bodyText = document.body.innerText;
      const leak = /\\b(variant\\s*[ab]|prototype|mock|fixture|sample data|carbon|blind test)\\b/i.test(bodyText);
      return {
        hScroll: document.documentElement.scrollWidth > vw + 1,
        sw: document.documentElement.scrollWidth,
        vw, vh, dockTop, smallTargets, inputPx, leak
      };
    })()`;

    const VIEWPORTS = {
      desktop: { w: 1440, h: 820, mobile: false },
      phone: { w: 390, h: 844, mobile: true },
      phone360: { w: 360, h: 780, mobile: true },
      zoom200: { w: 720, h: 786, mobile: false }
    };

    const EXPECTED_FIXTURES = {
      sunday: { today: 0, earlier: 20, earlierMin: 400, upcoming: 2, upcomingMin: 40, overdue: 10, holds: 1, uniqueOpenIds: 24 },
      clear: { today: 0, earlier: 20, earlierMin: 400, upcoming: 2, upcomingMin: 40, overdue: 0, holds: 0, uniqueOpenIds: 22 },
      '22': { today: 0, earlier: 20, earlierMin: 400, upcoming: 2, upcomingMin: 40, overdue: 2, holds: 0, uniqueOpenIds: 23 },
      zero: { today: 0, earlier: 0, earlierMin: 0, upcoming: 0, upcomingMin: 0, overdue: 0, holds: 0, uniqueOpenIds: 0 },
      '100': { today: 4, earlier: 84, upcoming: 12, overdue: 10, holds: 1, uniqueOpenIds: 102 },
      stale: { today: 0, earlier: 20, earlierMin: 400, upcoming: 2, upcomingMin: 40, overdue: 8, rawBadge: 10, holds: 1, uniqueOpenIds: 24 }
    };

    // 1. Matrix check across variants, fixtures, themes, and viewports
    for (const v of ['a', 'b']) {
      for (const fx of Object.keys(EXPECTED_FIXTURES)) {
        for (const th of ['light', 'dark']) {
          const vpKeys = fx === 'sunday' || fx === 'clear' ? ['desktop', 'phone', 'phone360', 'zoom200'] : ['desktop', 'phone'];
          for (const vpKey of vpKeys) {
            const label = `var-${v} ${fx} ${th} ${vpKey}`;
            await withPage(label, { variant: v, ...VIEWPORTS[vpKey], query: `fixture=${fx}&theme=${th}` }, async ({ ev, shot }) => {
              const c = await ev('window.__plannerNext.counts()');
              const exp = EXPECTED_FIXTURES[fx];
              for (const k of Object.keys(exp)) {
                ok(c[k] === exp[k], `${label}: count ${k}=${c[k]} expected ${exp[k]}`);
              }
              const rec = await ev('window.__plannerNext.reconcile()');
              if (fx === 'sunday' || fx === '100') {
                ok(rec.alarmIds.withinEarlier.length === 9 && rec.alarmIds.outsideEarlier.length === 1, `${label}: 9 alarms in Earlier + 1 outside`);
                ok(!rec.alarmIds.all.includes('h01'), `${label}: hold excluded from overdue alarm badge`);
              }
              if (fx === '22') {
                ok(rec.planIds.today.length + rec.planIds.earlier.length + rec.planIds.upcoming.length === 22, `${label}: 22 plans reconcile`);
                ok(rec.alarmIds.withinEarlier.length === 1 && rec.alarmIds.outsideEarlier.length === 1, `${label}: 1 late alarm within Earlier and 1 outside`);
              }
              const audit = await ev(layoutAuditExpr);
              ok(!audit.hScroll, `${label}: horizontal overflow ${audit.sw} > ${audit.vw}`);
              ok(!audit.leak, `${label}: anonymous blind-test text clean`);
              ok(audit.inputPx >= 16, `${label}: input font-size ${audit.inputPx}px >= 16px`);
              ok(audit.smallTargets.length === 0, `${label}: small touch targets ${JSON.stringify(audit.smallTargets)}`);

              const firstSel = fx === 'sunday' || fx === '100' || fx === 'stale'
                ? '[data-act="hold-inspect"]'
                : (fx === 'zero' ? '[data-act="fill-example"]' : (fx === '22' ? '[data-act="overdue-review"]' : '[data-act="pick-time"][data-min="30"]'));
              const firstRect = await ev(`(() => { const r = document.querySelector(${JSON.stringify(firstSel)}).getBoundingClientRect(); return { top: r.top, bottom: r.bottom, w: r.width }; })()`);
              ok(firstRect.w > 0, `${label}: first action visible`);
              if (vpKey === 'phone' || vpKey === 'phone360') {
                ok(firstRect.top <= 320, `${label}: phone first action top ${Math.round(firstRect.top)}px <= 320px`);
                ok(firstRect.bottom <= audit.dockTop, `${label}: phone first action above dock`);
              }
              if (vpKey === 'desktop' && fx === 'sunday') {
                const isTwoCol = await ev(`(() => {
                  const ctx = document.getElementById('contextCol');
                  if (!ctx) return false;
                  const p = document.getElementById('primaryCol').getBoundingClientRect();
                  const c = ctx.getBoundingClientRect();
                  return c.left >= p.right - 2 && c.width >= 280;
                })()`);
                ok(v === 'b' ? isTwoCol : !isTwoCol, `${label}: structural layout matches variant ${v}`);
              }
              if (fx === 'sunday' && th === 'light' && (vpKey === 'desktop' || vpKey === 'phone')) {
                await shot(`variant-${v}-sunday-${vpKey}`);
              }
            });
          }
        }
      }
    }

    // 2. Full End-to-End Sunday Journey: Urgent Hold -> Overdue -> 1-tap 30m Proposal -> Swap -> Apply -> Start -> Interrupt -> Complete -> Undo
    for (const v of ['a', 'b']) {
      for (const vpKey of ['desktop', 'phone']) {
        const label = `journey var-${v} ${vpKey}`;
        await withPage(label, { variant: v, ...VIEWPORTS[vpKey], query: 'fixture=sunday&theme=light' }, async ({ ev, click, shot }) => {
          // Explain badge count
          await click('[data-act="badge-explain"]');
          const explainTxt = await ev(`document.getElementById('badgeExplain').innerText`);
          ok(/excludes 1 hold/i.test(explainTxt) && /24/.test(explainTxt), `${label}: badge explains exact membership`);
          await click('[data-act="close-panel"]');

          // Attempting 30 min while urgent open keeps urgent visible and does not silently open proposal
          await click('[data-act="pick-time"][data-min="30"]');
          ok(await ev(`!document.getElementById('proposalCard') && !!document.getElementById('urgentGuardNotice')`), `${label}: urgent items never hidden`);

          // Inspect urgent hold -> verify -> undo -> defer
          await click('[data-act="hold-inspect"]');
          ok(await ev(`document.getElementById('holdPanel').innerText.includes('$1,450.00')`), `${label}: hold evidence shown`);
          await click('[data-act="hold-verify"]');
          ok((await ev('window.__plannerNext.counts()')).holds === 0, `${label}: hold verified`);
          await click('[data-act="undo"]');
          ok((await ev('window.__plannerNext.counts()')).holds === 1, `${label}: hold undo restored`);
          await click('[data-act="hold-defer"]');
          ok((await ev('window.__plannerNext.counts()')).holds === 0, `${label}: hold deferred`);

          // Urgent overdue alarm + review exact 10/9 set
          await click('[data-act="urgent-alarm-done"]');
          ok((await ev('window.__plannerNext.counts()')).urgentOpen === 0, `${label}: urgent cleared`);
          ok((await ev(`document.getElementById('app').getAttribute('data-urgent-cleared')`)) === 'true', `${label}: data-urgent-cleared true`);

          await click('[data-act="overdue-review"]');
          ok((await ev(`document.querySelectorAll('[data-overdue-id]').length`)) === 9, `${label}: remaining 9 overdue IDs shown`);
          await click('[data-act="overdue-clear-all"]');
          let c = await ev('window.__plannerNext.counts()');
          ok(c.overdue === 0 && c.earlier === 20, `${label}: clearing alarms keeps 20 earlier plans intact`);

          // 1 tap for 30-min proposal once urgent cleared
          await click('[data-act="pick-time"][data-min="30"]');
          ok(await ev(`!!document.getElementById('proposalCard')`), `${label}: 1-tap 30 min proposal`);
          const propText = await ev(`document.getElementById('proposalCard').innerText`);
          ok(/25 \/ 30 min/.test(propText) && /Review supplier quote/.test(propText) && /Outline Tuesday call/.test(propText), `${label}: proposal shows 25 / 30 min`);
          if (vpKey === 'desktop') await shot(`variant-${v}-proposal-desktop`);

          // Swap preserves first item and swaps second item
          await click('[data-act="swap-proposal"]');
          const swappedIds = await ev(`window.__plannerNext.state.proposal.ids`);
          ok(swappedIds[0] === 'e01' && swappedIds[1] === 'e03', `${label}: swap preserved e01 and swapped e02 -> e03`);
          ok(/30 \/ 30 min/.test(await ev(`document.getElementById('proposalCard').innerText`)), `${label}: swapped total 30 / 30 min`);

          // 2nd tap acceptance (Apply)
          await click('[data-act="apply-proposal"]');
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 2 && c.earlier === 18 && c.upcoming === 2, `${label}: applied 2 today, 18 earlier, 2 Tuesday unchanged`);
          ok(await ev(`!!document.querySelector('[data-act="start-task"]')`), `${label}: top row shows Start`);

          // Undo returns both to Earlier (0 / 20 / 2), then re-apply in strict 2 taps!
          await click('[data-act="undo"]');
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 0 && c.earlier === 20 && c.upcoming === 2, `${label}: undo restored 0/20/2`);
          await click('[data-act="pick-time"][data-min="30"]'); // Tap 1
          await click('[data-act="apply-proposal"]');          // Tap 2
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 2 && c.earlier === 18 && c.upcoming === 2, `${label}: strict 2-tap proposal -> acceptance`);

          // Start -> checkpoint -> Pause -> Resume -> Interrupt (+25 min overrun) -> Move affected -> Undo -> Complete reveals next
          await click('[data-act="start-task"]');
          ok(await ev(`!!document.getElementById('focusCard')`), `${label}: focus card opened`);
          await click('[data-step-idx="0"]');
          await click('[data-act="pause-task"]');
          ok(await ev(`!document.getElementById('focusCard') && /Resume/.test(document.querySelector('[data-act="start-task"]').innerText)`), `${label}: paused shows Resume`);
          await click('[data-act="start-task"]');
          ok(await ev(`document.querySelector('[data-step-idx="0"]').getAttribute('aria-checked') === 'true'`), `${label}: step checkpoint survived pause`);

          await click('[data-act="interrupt-task"]');
          ok(await ev(`!!document.getElementById('overrunCard') && /1 flexible task affected/.test(document.getElementById('overrunCard').innerText)`), `${label}: overrun conflict preview`);
          if (vpKey === 'phone') await shot(`variant-${v}-focus-overrun-phone`);
          await click('[data-act="overrun-move"]');
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 1 && c.upcoming === 3, `${label}: overrun moved 1 affected flexible task to Tomorrow`);
          await click('[data-act="undo"]');
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 2 && c.upcoming === 2, `${label}: undo restored overrun move`);

          // Complete active reveals the second task immediately with Start
          await click('[data-act="complete-active"]');
          c = await ev('window.__plannerNext.counts()');
          ok(c.today === 1 && c.done >= 2, `${label}: completing first leaves next task ready`);
          ok(await ev(`/Outline Tuesday call/.test(document.getElementById('todayAgenda').innerText) && !!document.querySelector('[data-act="start-task"]')`), `${label}: next task immediately ready with Start`);
        });
      }
    }

    // 3. "I'm done", Capture (1 Enter + Sam ambiguity + Voice), Series grouping, Stale reconciliation, 5-min no-silent-split, and Locked commitment protection
    for (const v of ['a', 'b']) {
      // Stale badge + "I'm done" zero-rollover close
      await withPage(`stale+close var-${v}`, { variant: v, ...VIEWPORTS.phone, query: 'fixture=stale&theme=dark' }, async ({ ev, click }) => {
        ok((await ev('window.__plannerNext.counts()')).rawBadge === 10, `var-${v}: boots with stale 10 badge`);
        await click('[data-act="overdue-review"]');
        await click('[data-act="reconcile-overdue"]');
        ok((await ev('window.__plannerNext.counts()')).rawBadge === 8, `var-${v}: reconciled stale badge to 8`);
        await click('[data-act="close-panel"]');

        await click('[data-act="im-done"]');
        ok(await ev(`!!document.getElementById('closePanel') && /50% starting value/.test(document.getElementById('closePanel').innerText)`), `var-${v}: close panel shows 50% starting value`);
        await click('[data-act="close-finish-zero"]');
        const c = await ev('window.__plannerNext.counts()');
        ok(c.earlier === 20 && c.upcoming === 2 && (await ev(`document.getElementById('app').getAttribute('data-view-state') === 'closed'`)), `var-${v}: I'm done closes with 0 automatic rollover`);
        await click('[data-act="undo"]');
        ok(await ev(`document.getElementById('app').getAttribute('data-view-state') !== 'closed'`), `var-${v}: undo reopens closed evening`);
      });

      // Capture (plain Enter, "Call Sam tomorrow after Dohor 20 min" ambiguity, Voice bilingual, 5-min nothing-fits, Series grouping)
      await withPage(`capture+edge var-${v}`, { variant: v, ...VIEWPORTS.desktop, query: 'fixture=clear&theme=light' }, async ({ ev, click }) => {
        const setInput = (txt) => ev(`(() => {
          const i = document.getElementById('captureInput');
          i.value = ${JSON.stringify(txt)};
          i.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);

        // Plain 1-Enter capture
        await setInput('Check kiln pressure');
        ok((await ev(`document.getElementById('captureChips').children.length`)) === 0, `var-${v}: plain text shows 0 chips`);
        await ev(`document.getElementById('captureForm').requestSubmit()`);
        ok((await ev('window.__plannerNext.counts()')).today === 1, `var-${v}: 1-Enter saved to Today`);
        await click('[data-act="undo"]');
        ok((await ev('window.__plannerNext.counts()')).today === 0, `var-${v}: undo plain capture`);

        // Ambiguous Sam capture
        await setInput('Call Sam tomorrow after Dohor 20 min');
        const chipInfo = await ev(`(() => ({
          ambig: !!document.querySelector('.pchip.ambig'),
          txt: document.getElementById('captureChips').innerText
        }))()`);
        ok(chipInfo.ambig && /Sam is ambiguous/.test(chipInfo.txt) && /After Dohor/.test(chipInfo.txt), `var-${v}: identifies Sam uncertainty before assignment`);
        await ev(`document.getElementById('captureForm').requestSubmit()`);
        ok((await ev('window.__plannerNext.counts()')).upcoming === 3, `var-${v}: saved tomorrow plan unassigned until chosen`);

        // Bilingual voice draft
        await click('[data-act="capture-voice"]');
        ok(await ev(`/مراجعة فاتورة الاسمنت/.test(document.getElementById('captureInput').value)`), `var-${v}: voice draft populates editable input without auto-committing`);
        await setInput('');

        // 5-min nothing fits -> explicit smaller step approval
        await click('[data-act="choose-custom-time"]');
        await click('[data-act="pick-time"][data-min="5"]');
        ok(await ev(`/never split silently/i.test(document.getElementById('proposalCard').innerText)`), `var-${v}: 5-min does not silently split`);
        await click('[data-act="draft-first-step"]');
        ok((await ev('window.__plannerNext.counts()')).today === 1 && (await ev('window.__plannerNext.counts()')).earlier === 20, `var-${v}: approved 5-min first step keeps 20 earlier commitments intact`);

        // Grouped "Blind-spot review" series inspection
        await click('[data-act="see-earlier"]');
        ok(await ev(`/Blind-spot review \\(3/.test(document.getElementById('earlierPanel').innerText)`), `var-${v}: groups repeated Blind-spot review series`);
        await click('[data-act="toggle-series"]');
        ok(await ev(`/29 Nov/.test(document.getElementById('earlierPanel').innerText)`), `var-${v}: expands all series dates`);
      });

      // Locked commitment protection during overrun on 100-item fixture
      await withPage(`locked-100 var-${v}`, { variant: v, ...VIEWPORTS.desktop, query: 'fixture=100&theme=light' }, async ({ ev, click }) => {
        await click('[data-act="start-task"]');
        await click('[data-act="interrupt-task"]');
        await click('[data-act="overrun-move"]');
        const lockedStillToday = await ev(`window.__plannerNext.state.items.find((x) => x.id === 't04').date === '2026-12-20'`);
        ok(lockedStillToday, `var-${v}: locked 20:00 commitment kept in place during overrun`);
      });
    }

    ok(externalRequests.length === 0, `Zero external requests allowed, got: ${externalRequests.join(', ')}`);
    console.log(JSON.stringify({
      ok: true,
      assertions: passed,
      externalRequests: externalRequests.length,
      screenshots: savedShots
    }, null, 2));
  } finally {
    try { ws && ws.close(); } catch {}
    try { proc && proc.kill(); } catch {}
    srv.close();
    await sleep(300);
    try { if (profileDir) fs.rmSync(profileDir, { recursive: true, force: true, maxRetries: 6, retryDelay: 200 }); } catch {}
    try { lightSeat && lightSeat.leaveSync(); } catch {}
  }
}

main().catch((err) => {
  console.error('[FAIL]', err && err.stack ? err.stack : err);
  process.exit(1);
});
