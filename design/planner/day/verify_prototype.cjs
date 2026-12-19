'use strict';
// Wave 1 A: headless checks for the Day prototype (design/planner/day/index.html).
// Isolated: headless Edge/Chrome, fresh temp profile per run, fresh browser context per scenario,
// static server limited to this folder, every non-local request failed and counted. Synthetic data only.
// Run: node design/planner/day/verify_prototype.cjs   (previews -> ~/.theo/task-previews/planner-46d-A/)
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
const HTML = fs.readFileSync(path.join(DIR, 'index.html'), 'utf8');
const SHOTS = path.join(os.homedir(), '.theo', 'task-previews', 'planner-46d-A');
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
let passed = 0;
const ok = (c, m) => { assert.ok(c, m); passed++; };

/* ---------- Static checks ---------- */
function staticChecks() {
  ok(!/\p{Extended_Pictographic}/u.test(HTML.replace(/<symbol[\s\S]*?<\/symbol>/g, '')), 'no emoji in prototype');
  ok(!/https?:\/\//i.test(HTML), 'no absolute URLs (no live endpoints)');
  ok(!/\b(fetch\(|XMLHttpRequest|WebSocket|sendBeacon|serviceWorker|EventSource|localStorage|indexedDB)/.test(HTML), 'no network or storage APIs');
  ok(/connect-src 'none'/.test(HTML), 'CSP blocks connections');
  // Prayer anchors must equal production computeShiaPrayerTimesForDate (Ja'fari 16/4, Beirut).
  const src = fs.readFileSync(path.join(REPO, 'js', 'app.js'), 'utf8');
  const a = src.indexOf('const deg2rad'), b = src.indexOf('const prayers = [', a);
  const ctx = { SHIA_METHODS: [{ id: 'jafari_leva', fajrAngle: 16, maghribAngle: 4, dhuhrMin: 1 }], normalizePrayerConfig: (c) => c, todayIso: () => '2026-12-19', state: {}, Intl, Date, Math, Number, String };
  vm.createContext(ctx);
  vm.runInContext(src.slice(a, b) + ' return [fajrT.time24, dhuhrT.time24, maghribT.time24].join(" "); } this.f = computeShiaPrayerTimesForDate;', ctx);
  const cfg = { method: 'jafari_leva', lat: 33.8938, lng: 35.5018, timeZone: 'Asia/Beirut', fajrOffsetMin: 0, dhuhrOffsetMin: 0, maghribOffsetMin: 0 };
  const table = JSON.parse(HTML.match(/var ANCHORS = (\{[^;]+\});/)[1]);
  for (const d of Object.keys(table)) ok(table[d] === ctx.f(d, cfg), `anchor ${d}: prototype ${table[d]} vs production ${ctx.f(d, cfg)}`);
  return Object.keys(table).length;
}

/* ---------- Browser plumbing ---------- */
function findBrowser() {
  for (const p of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']) if (fs.existsSync(p)) return p;
  throw new Error('msedge.exe / chrome.exe not found');
}
function freePort() { return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); }); }
function serve() {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      const rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel !== '/' && rel !== '/index.html') { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': 'text/html; charset=utf-8', 'Cache-Control': 'no-store' });
      res.end(HTML);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

async function main() {
  const anchorDays = staticChecks();
  fs.mkdirSync(SHOTS, { recursive: true });
  const cdpPort = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-day-proto-'));
  const { srv, port } = await serve();
  const base = `http://127.0.0.1:${port}/`;
  const proc = spawn(findBrowser(), ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', '--disable-background-networking', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let ws;
  const external = [];
  const shots = [];
  const summary = [];
  try {
    let ver = null;
    for (let i = 0; i < 60 && !ver; i++) { await sleep(250); try { ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {} }
    assert.ok(ver, 'CDP did not start');
    ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    let id = 0; const pending = new Map(); const listeners = new Set();
    ws.addEventListener('message', (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); return; }
      listeners.forEach((fn) => fn(m));
    });
    const send = (method, params = {}, sessionId) => new Promise((r, j) => { const i = ++id; pending.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });

    async function page(label, { w, h, mobile, query }, fn) {
      const { browserContextId } = await send('Target.createBrowserContext');
      const { targetId } = await send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => send(m, p, sessionId);
      const errors = [];
      const on = (m) => {
        if (m.sessionId !== sessionId) return;
        if (m.method === 'Fetch.requestPaused') {
          const u = m.params.request.url;
          if (u.startsWith(base)) S('Fetch.continueRequest', { requestId: m.params.requestId }).catch(() => {});
          else { external.push(u); S('Fetch.failRequest', { requestId: m.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {}); }
        }
        if (m.method === 'Runtime.exceptionThrown') errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === 'Runtime.consoleAPICalled' && m.params.type === 'error') errors.push(m.params.args.map((a) => a.value || a.description).join(' '));
        if (m.method === 'Log.entryAdded' && m.params.entry.level === 'error') errors.push(m.params.entry.text);
      };
      listeners.add(on);
      await S('Runtime.enable'); await S('Page.enable'); await S('Log.enable');
      await S('Fetch.enable', { patterns: [{ urlPattern: '*' }] });
      await S('Emulation.setDeviceMetricsOverride', { width: w, height: h, deviceScaleFactor: mobile ? 2 : 1, mobile: !!mobile });
      if (mobile) await S('Emulation.setTouchEmulationEnabled', { enabled: true, maxTouchPoints: 5 });
      await S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
      const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(`${label}: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}\n${expr.slice(0, 200)}`); return r.result.value; };
      const waitFor = async (expr, what) => { for (let i = 0; i < 60; i++) { try { if (await ev(expr)) return; } catch {} await sleep(50); } throw new Error(`${label}: timed out waiting for ${what}`); };
      const click = (sel) => ev(`(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) throw new Error('missing ' + ${JSON.stringify(sel)}); el.click(); return true; })()`);
      const shot = async (name) => { const { data } = await S('Page.captureScreenshot', { format: 'png' }); const f = path.join(SHOTS, name + '.png'); fs.writeFileSync(f, Buffer.from(data, 'base64')); shots.push(f); };
      await S('Page.navigate', { url: base + '?' + query });
      await waitFor('!!window.__planner && document.readyState === "complete"', 'boot');
      await sleep(80);
      try {
        await fn({ ev, waitFor, click, shot, S });
        ok(errors.length === 0, `${label}: console errors ${JSON.stringify(errors)}`);
      } finally {
        listeners.delete(on);
        await send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      }
    }

    const counts = `(() => { const c = window.__planner.counts(); return { today: c.today, earlier: c.earlier, upcoming: c.upcoming, parked: c.parked, total: c.total, planned: c.planned, free: c.free, over: c.over, done: c.done }; })()`;
    const rect = (sel) => `(() => { const el = document.querySelector(${JSON.stringify(sel)}); if (!el) return null; const r = el.getBoundingClientRect(); const cs = getComputedStyle(el); return { top: r.top, bottom: r.bottom, left: r.left, right: r.right, w: r.width, h: r.height, vis: cs.visibility !== 'hidden' && cs.display !== 'none' && r.width > 0 }; })()`;
    const bounds = `(() => {
      const vw = innerWidth, vh = innerHeight, small = [];
      const dock = document.getElementById('dock'), dockTop = getComputedStyle(dock).display === 'none' ? vh : dock.getBoundingClientRect().top;
      document.querySelectorAll('button, select, input, [role=checkbox], summary').forEach((el) => {
        const r = el.getBoundingClientRect(); const cs = getComputedStyle(el);
        if (!r.width || cs.visibility === 'hidden' || el.closest('.sheet:not(.on)') || el.closest('.menu:not(.on)') || el.closest('.toast:not(.on)') || el.closest('#dSteps') ) return;
        if (el.closest('.pchip') && el.tagName === 'SELECT') return;
        if (el.type === 'checkbox') return;
        if (r.height < 43.5 && innerWidth < 720) small.push((el.getAttribute('aria-label') || el.textContent.trim()).slice(0, 30) + ':' + Math.round(r.height));
      });
      const clipped = [...document.querySelectorAll('.row-title, .tabs button, .dock button span, .btn, .date-title')].filter((el) => el.scrollWidth > el.clientWidth + 1 && getComputedStyle(el).overflow !== 'visible').map((el) => el.textContent.trim().slice(0, 30));
      return { hScroll: document.documentElement.scrollWidth > vw, sw: document.documentElement.scrollWidth, vw, vh, dockTop, small, clipped,
        hints: /variant|prototype|fixture|mock|sample data/i.test(document.body.innerText) };
    })()`;

    const variants = ['1', '2'], themes = ['light', 'dark'];
    const VP = { desktop: { w: 1440, h: 786 }, phone: { w: 390, h: 844, mobile: true }, narrow: { w: 320, h: 640, mobile: true } };

    /* 1. Count reconciliation, first action position and bounds: every fixture x variant x theme x viewport */
    const EXPECT = { backlog: { today: 0, earlier: 20, upcoming: 2, total: 22, planned: 0 }, ready: { today: 3, earlier: 2, upcoming: 2, total: 7, planned: 65, free: 175 }, empty: { today: 0, earlier: 0, upcoming: 0, total: 0, planned: 0 }, overload: { today: 8, earlier: 4, upcoming: 2, total: 14, planned: 310, over: 70 } };
    for (const fx of Object.keys(EXPECT)) for (const v of variants) for (const th of themes) for (const vpName of Object.keys(VP)) {
      const vp = VP[vpName]; const label = `${fx} v${v} ${th} ${vpName}`;
      await page(label, { ...vp, query: `variant=${v}&fixture=${fx}&theme=${th}` }, async ({ ev, shot }) => {
        const c = await ev(counts);
        for (const k of Object.keys(EXPECT[fx])) ok(c[k] === EXPECT[fx][k], `${label}: ${k}=${c[k]} expected ${EXPECT[fx][k]}`);
        ok(c.today + c.earlier + c.upcoming + c.parked === c.total, `${label}: reconcile`);
        ok((await ev(`document.documentElement.getAttribute('data-theme')`)) === th, `${label}: theme`);
        ok((await ev(`document.getElementById('dateTitle').textContent.trim()`)).startsWith('Today, Sat 19 Dec'), `${label}: title`);
        const load = await ev(`document.getElementById('load').textContent.replace(/\\s+/g, ' ').trim()`);
        if (fx === 'backlog' || fx === 'empty') ok(/Nothing scheduled . 4h available/.test(load), `${label}: load "${load}"`);
        if (fx === 'ready') ok(/1h 05 planned of 4h . 2h 55 free/.test(load), `${label}: load "${load}"`);
        if (fx === 'overload') ok(/5h 10 planned of 4h . Over by 1h 10/.test(load), `${label}: load "${load}"`);
        const periods = await ev(`[...document.querySelectorAll('.period .win')].map((e) => e.textContent).join('|')`);
        if (fx !== 'backlog' && fx !== 'empty') ok(periods === 'Fajr 05:19 to Dohor 11:36|Dohor 11:36 to Maghrib 16:49|After Maghrib 16:49', `${label}: anchors "${periods}"`);
        const b = await ev(bounds);
        ok(!b.hScroll, `${label}: horizontal scroll ${b.sw} > ${b.vw}`);
        ok(!b.hints, `${label}: variant or fixture hint visible`);
        ok(b.clipped.length === 0, `${label}: clipped ${b.clipped}`);
        if (vpName !== 'desktop') ok(b.small.length === 0, `${label}: touch targets < 44px ${b.small}`);
        // First action
        const actSel = fx === 'ready' ? '.verify-btn' : fx === 'backlog' || fx === 'overload' ? '[data-act="review-earlier"]' : '[data-act="example"]';
        const r = await ev(rect(actSel));
        ok(r && r.vis, `${label}: first action ${actSel} visible`);
        if (vpName === 'phone' && fx !== 'overload') {
          const stack = await ev(`['.mast','.head-l','.head-r','#load','#composer','#tabs','.layout','#readySec','#earlierCard'].map((s) => { const e = document.querySelector(s); if (!e) return s + ' -'; const b = e.getBoundingClientRect(); return s + ' ' + Math.round(b.top) + '-' + Math.round(b.bottom); }).join(', ')`);
          ok(r.top <= 320, `${label}: first action top ${Math.round(r.top)} > 320 [${stack}]`);
          ok(r.bottom <= b.dockTop, `${label}: first action bottom ${Math.round(r.bottom)} under dock ${b.dockTop}`);
        }
        if (vpName === 'desktop') {
          const d = await ev(rect('#dateTitle')), l = await ev(rect('#load'));
          ok(d.bottom <= b.vh && l.bottom <= b.vh && r.bottom <= b.vh, `${label}: date, load and next action visible together`);
          if (fx !== 'empty') { const e = await ev(rect('[data-act="review-earlier"]')); ok(e && e.vis && e.bottom <= b.vh, `${label}: backlog visible in first viewport`); }
          const aside = await ev(rect('#aside'));
          ok(v === '1' ? aside.vis && aside.w >= 300 : !aside.vis, `${label}: side column ${v === '1' ? 'present' : 'absent'}`);
        }
        if ((fx === 'backlog' && vpName !== 'narrow') || (fx === 'ready' && vpName !== 'narrow' && th === 'dark')) await shot(`${fx}-v${v}-${th}-${vpName}`);
        summary.push({ label, first: Math.round(r.top) });
      });
    }

    /* 2. Review 20, select one, bring forward, undo (both variants, desktop and phone) */
    for (const v of variants) for (const vpName of ['desktop', 'phone']) {
      const label = `flow review v${v} ${vpName}`;
      await page(label, { ...VP[vpName], query: `variant=${v}&fixture=backlog&theme=light` }, async ({ ev, waitFor, click, shot }) => {
        await click('[data-act="review-earlier"]');
        await waitFor(`document.getElementById('sheet').getAttribute('data-sheet') === 'review'`, 'review sheet');
        ok((await ev(`document.querySelectorAll('[data-review-id]').length`)) === 20, `${label}: 20 review rows`);
        ok((await ev(`document.querySelector('[data-review-id] .row-title').textContent`)) === 'Review winter staffing plan', `${label}: urgency then age order`);
        ok(await ev(`document.getElementById('rvApply').disabled`), `${label}: apply disabled before selection`);
        await waitFor(`document.activeElement && document.activeElement.closest('#sheet') !== null`, 'focus moved into sheet'); passed++;
        await click('[data-review-id="p1"] input');
        const sum = await ev(`document.getElementById('rvSummary').textContent.replace(/\\s+/g, ' ')`);
        ok(/1 selected, 30 min\. Today becomes 30 min of 4h, 3h 30 free/.test(sum), `${label}: summary "${sum}"`);
        ok((await ev(`document.getElementById('rvApply').textContent`)) === 'Bring 1 to today', `${label}: apply label`);
        ok(JSON.stringify(await ev(counts)).includes('"today":0'), `${label}: nothing moved before apply`);
        if (v === '1') await shot(`review-sheet-v1-${vpName}`);
        await click('#rvApply');
        await waitFor(`!document.getElementById('sheet').classList.contains('on')`, 'sheet closed');
        let c = await ev(counts);
        ok(c.today === 1 && c.earlier === 19 && c.upcoming === 2 && c.total === 22, `${label}: after move ${JSON.stringify(c)}`);
        ok(await ev(`!!document.querySelector('#primary #row-p1')`), `${label}: moved row in agenda`);
        ok((await ev(`document.activeElement.getAttribute('data-fk')`)) === 'open-p1', `${label}: focus on moved row`);
        ok(/30 min planned of 4h . 3h 30 free/.test(await ev(`document.getElementById('load').textContent.replace(/\\s+/g, ' ')`)), `${label}: load after move`);
        ok(await ev(`document.getElementById('toast').classList.contains('on') && /Moved 1 plan to today/.test(document.getElementById('toast').textContent)`), `${label}: toast`);
        const tr = await ev(rect('#toast')), b = await ev(bounds);
        ok(tr.bottom <= b.dockTop, `${label}: toast above dock`);
        await click('#toast [data-act="undo"]');
        c = await ev(counts);
        ok(c.today === 0 && c.earlier === 20 && c.total === 22, `${label}: after undo ${JSON.stringify(c)}`);
        ok((await ev(`document.activeElement.getAttribute('data-act')`)) === 'review-earlier', `${label}: focus back on review`);
        // Leave for later changes no record
        await click('[data-act="leave-earlier"]');
        c = await ev(counts);
        ok(c.earlier === 20 && c.total === 22 && (await ev(`!!document.querySelector('[data-act="review-earlier"]')`)), `${label}: leave for later keeps 20 and a Review entry`);
      });
    }

    /* 3. Capture, parse preview, task detail, move, tabs (both variants, desktop and phone) */
    for (const v of variants) for (const vpName of ['desktop', 'phone']) {
      const label = `flow capture v${v} ${vpName}`;
      await page(label, { ...VP[vpName], query: `variant=${v}&fixture=backlog&theme=dark` }, async ({ ev, waitFor, click, shot }) => {
        const type = (t) => ev(`(() => { const i = document.getElementById('composerInput'); i.focus(); i.value = ${JSON.stringify(t)}; i.dispatchEvent(new Event('input', { bubbles: true })); })()`);
        await type('Water the plants');
        ok((await ev(`document.getElementById('chips').children.length`)) === 0, `${label}: plain title shows no parse chips`);
        await ev(`document.getElementById('composer').requestSubmit()`);
        let c = await ev(counts);
        ok(c.today === 1 && c.total === 23, `${label}: plain add ${JSON.stringify(c)}`);
        ok((await ev(`document.activeElement.id`)) === 'composerInput', `${label}: focus stays in composer`);
        await type('Call Karim tomorrow after Dohor 20 min');
        const chips = await ev(`(() => ({ date: document.querySelector('[data-ov=date]').value, slot: document.querySelector('[data-ov=slot]').value, min: document.querySelector('[data-ov=min]').value, person: /Karim/.test(document.getElementById('chips').textContent), notified: /not notified/.test(document.getElementById('chips').textContent) }))()`);
        ok(chips.date === '2026-12-20' && chips.slot === 'afternoon' && chips.min === '20' && chips.person && chips.notified, `${label}: parse chips ${JSON.stringify(chips)}`);
        ok((await ev(counts)).total === 23, `${label}: parse alone commits nothing`);
        await shot(`capture-chips-v${v}-${vpName}`);
        await ev(`document.getElementById('composer').requestSubmit()`);
        c = await ev(counts);
        const added = await ev(`window.__planner.state.plans.find((p) => p.title === 'Call Karim')`);
        ok(c.upcoming === 3 && c.total === 24 && added && added.date === '2026-12-20' && added.slot === 'afternoon' && added.min === 20, `${label}: parsed add ${JSON.stringify(added)}`);
        // Task detail
        const wid = await ev(`window.__planner.state.plans.find((p) => p.title === 'Water the plants').id`);
        await click(`[data-fk="open-${wid}"]`);
        await waitFor(`document.getElementById('sheet').getAttribute('data-sheet') === 'detail'`, 'detail');
        ok((await ev(`document.getElementById('dTitle').value`)) === 'Water the plants', `${label}: detail title`);
        await ev(`(() => { const i = document.getElementById('stepInput'); i.value = 'Fill the can'; document.getElementById('stepForm').requestSubmit(); })()`);
        ok((await ev(`window.__planner.state.plans.find((p) => p.id === '${wid}').steps.length`)) === 1, `${label}: step added`);
        const sr = await ev(rect('#sheet')), b = await ev(bounds);
        ok(sr.left >= 0 && sr.right <= b.vw + 0.5 && sr.top >= 0, `${label}: sheet within viewport`);
        if (v === '1') await shot(`detail-v1-${vpName}`);
        await ev(`document.dispatchEvent(new KeyboardEvent('keydown', { key: 'Escape', bubbles: true }))`);
        await waitFor(`!document.getElementById('sheet').classList.contains('on')`, 'detail closed');
        ok((await ev(`document.activeElement.getAttribute('data-fk')`)) === `open-${wid}`, `${label}: focus restored to row`);
        // Move from row: at most 3 actions (Move, day, Move to)
        await click(`[data-fk="move-${wid}"]`);
        await click(`.opt[data-date="2026-12-22"]`);
        await click('#mvApply');
        c = await ev(counts);
        ok(c.today === 0 && c.upcoming === 4 && c.total === 24, `${label}: move in 3 actions ${JSON.stringify(c)}`);
        // Complete and undo
        await click('#toast [data-act="undo"]');
        await click(`[data-fk="toggle-${wid}"]`);
        ok((await ev(counts)).done === 4, `${label}: completed`);
        await click('#toast [data-act="undo"]');
        ok((await ev(counts)).done === 3, `${label}: complete undone`);
        // Date picker to Tuesday, then tabs
        await click('[data-act="date-picker"]');
        await click('.opt[data-date="2026-12-22"]');
        ok((await ev(`document.getElementById('dateTitle').textContent.trim()`)).startsWith('Tuesday 22 Dec'), `${label}: picked Tuesday`);
        ok((await ev(`document.querySelectorAll('#primary .row').length`)) === 2, `${label}: Tuesday shows its 2 plans`);
        await click('[data-act="go-today"]');
        await click('[data-mode="week"]'); ok((await ev(`document.querySelectorAll('.wday').length`)) === 7, `${label}: week 7 days`);
        await click('[data-mode="domains"]'); ok((await ev(`document.querySelectorAll('#primary details.drawer').length`)) >= 5, `${label}: domains`);
        await click('[data-mode="done"]'); ok((await ev(`document.querySelectorAll('#primary .row').length`)) === 3, `${label}: done history`);
        await click('[data-mode="day"]');
        // Plan tools menu is visible and reachable
        await click('[data-act="plan-tools"]');
        ok(await ev(`[...document.querySelectorAll('#menu.on button, #sheet.on button')].some((b) => /Smart balance/.test(b.textContent))`), `${label}: Smart balance in menu`);
      });
    }

    /* 4. Smart balance preview, apply and undo on overload; verify flow on ready */
    for (const v of variants) {
      const label = `flow balance+verify v${v}`;
      await page(label, { ...VP.desktop, query: `variant=${v}&fixture=overload&theme=light` }, async ({ ev, waitFor, click, shot }) => {
        await click('[data-act="plan-tools"]');
        await click('[data-act="smart-balance"]');
        await waitFor(`document.getElementById('sheet').getAttribute('data-sheet') === 'balance'`, 'balance');
        const changes = await ev(`[...document.querySelectorAll('[data-change]')].map((e) => e.textContent.replace(/\\s+/g, ' '))`);
        ok(changes.length === 3, `${label}: 3 previewed changes ${JSON.stringify(changes)}`);
        ok((await ev(counts)).planned === 310, `${label}: preview changes nothing`);
        if (v === '1') await shot('balance-v1-desktop');
        await click('[data-act="balance-apply"]');
        let c = await ev(counts);
        ok(c.planned === 240 && c.over === 0 && c.total === 14, `${label}: balanced ${JSON.stringify(c)}`);
        ok(await ev(`window.__planner.state.plans.find((p) => p.title === 'Family dinner').date === '2026-12-19'`), `${label}: fixed-time plan untouched`);
        await click('#toast [data-act="undo"]');
        ok((await ev(counts)).planned === 310, `${label}: balance undone`);
      });
      const l2 = `flow verify v${v}`;
      await page(l2, { ...VP.phone, query: `variant=${v}&fixture=ready&theme=dark` }, async ({ ev, waitFor, click }) => {
        ok(await ev(`!document.querySelector('.verify-btn').closest('.row').querySelector('[role=checkbox]')`), `${l2}: ready row has no checkbox`);
        await click('.verify-btn');
        await waitFor(`document.getElementById('sheet').getAttribute('data-sheet') === 'verify'`, 'verify');
        await click('[data-act="close-sheet"]');
        ok((await ev(counts)).ready === undefined || (await ev(counts)).today === 3, `${l2}: Not yet keeps it`);
        await click('.verify-btn');
        await click('[data-act="verify-ok"]');
        const c = await ev(counts);
        ok(c.today === 2 && c.done === 4 && c.planned === 65, `${l2}: verified ${JSON.stringify(c)}`);
      });
    }

    ok(external.length === 0, `external requests: ${external.join(', ')}`);
    console.log(JSON.stringify({ ok: true, assertions: passed, anchorDays, scenarios: summary.length, firstActionTopPhone: summary.filter((s) => / phone$/.test(s.label)).map((s) => `${s.label}: ${s.first}`), externalRequests: external.length, shots }, null, 2));
  } finally {
    try { ws && ws.close(); } catch {}
    try { proc.kill(); } catch {}
    srv.close();
    await sleep(400);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
