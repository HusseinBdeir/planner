'use strict';
// Wave 1 D: read-only reconciliation of the screenshot sample (0 today + 20 earlier + 2 Tuesday = 22)
// against the CURRENT Planner classifiers, in both themes, plus a contrast check of the proposed palettes.
// Isolated: headless Edge/Chrome, fresh temp profile, local static server, synthetic fixture,
// every non-local request blocked. No production writes, no accounts, no sends.
// Run: node design/planner/direction/reconcile_sample.cjs
const assert = require('assert');
const { spawn } = require('child_process');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const crypto = require('crypto');

const ROOT = path.resolve(__dirname, '..', '..', '..');
const STORE_KEY = crypto.createHash('sha256').update('direction-sample-key', 'utf8').digest('hex');
const MIME = { '.html': 'text/html', '.css': 'text/css', '.js': 'application/javascript', '.json': 'application/json', '.png': 'image/png', '.svg': 'image/svg+xml' };
const sleep = (ms) => new Promise((r) => setTimeout(r, ms));

// ---- Proposed palettes (must match README.md tokens) ----
const PALETTES = {
  light: { canvas: '#FAF7F0', surface: '#FFFFFF', ink: '#1C2230', muted: '#5A6170', masthead: '#14213D', onMasthead: '#F5F1E6', primary: '#1F3A68', onPrimary: '#FFFFFF', success: '#1E6B45', warn: '#8A4B0F', danger: '#A3281E', waiting: '#4B5B8A', brass: '#9A7425' },
  dark: { canvas: '#0F1420', surface: '#171E2D', ink: '#ECE7DC', muted: '#A5ACBA', masthead: '#0A0F1A', onMasthead: '#F5F1E6', primary: '#9DB6E8', onPrimary: '#0F1420', success: '#6FCF9A', warn: '#E3A35C', danger: '#F08A80', waiting: '#A9B5E0', brass: '#D2A852' }
};
function lum(hex) {
  const c = [1, 3, 5].map((i) => parseInt(hex.slice(i, i + 2), 16) / 255).map((v) => (v <= 0.03928 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4));
  return 0.2126 * c[0] + 0.7152 * c[1] + 0.0722 * c[2];
}
function ratio(a, b) {
  const [x, y] = [lum(a), lum(b)].sort((p, q) => q - p);
  return (x + 0.05) / (y + 0.05);
}
function contrastReport() {
  const out = {};
  for (const [name, p] of Object.entries(PALETTES)) {
    const pairs = {
      'ink/canvas': [p.ink, p.canvas], 'ink/surface': [p.ink, p.surface], 'muted/canvas': [p.muted, p.canvas], 'muted/surface': [p.muted, p.surface],
      'onMasthead/masthead': [p.onMasthead, p.masthead], 'onPrimary/primary': [p.onPrimary, p.primary],
      'success/surface': [p.success, p.surface], 'warn/surface': [p.warn, p.surface], 'danger/surface': [p.danger, p.surface], 'waiting/surface': [p.waiting, p.surface],
      'brass/surface (3:1 non-text)': [p.brass, p.surface]
    };
    out[name] = {};
    for (const [k, [f, b]] of Object.entries(pairs)) {
      const r = ratio(f, b);
      const min = k.includes('non-text') ? 3 : 4.5;
      assert.ok(r >= min, `${name} ${k} contrast ${r.toFixed(2)} < ${min}`);
      out[name][k] = Number(r.toFixed(2));
    }
  }
  return out;
}

function findBrowser() {
  for (const p of ['C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe', 'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe']) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('msedge.exe / chrome.exe not found');
}
function freePort() {
  return new Promise((res, rej) => { const s = net.createServer(); s.listen(0, '127.0.0.1', () => { const p = s.address().port; s.close(() => res(p)); }); s.on('error', rej); });
}
function startStatic(root) {
  return new Promise((resolve) => {
    const srv = http.createServer((req, res) => {
      let rel = decodeURIComponent(req.url.split('?')[0]);
      if (rel.endsWith('/')) rel += 'index.html';
      const file = path.join(root, rel);
      if (!file.startsWith(root) || !fs.existsSync(file) || fs.statSync(file).isDirectory()) { res.writeHead(404); res.end(); return; }
      res.writeHead(200, { 'Content-Type': MIME[path.extname(file)] || 'application/octet-stream', 'Cache-Control': 'no-store' });
      fs.createReadStream(file).pipe(res);
    });
    srv.listen(0, '127.0.0.1', () => resolve({ srv, port: srv.address().port }));
  });
}

// 20 ordinary earlier plans (1 to 39 days old, no holds, no ideas) + 2 on the coming Tuesday, nothing today.
const SEED = `(() => {
  if (localStorage.getItem('theo_command_state_v1')) return;
  localStorage.setItem('theo_cmd_store_key_v1', '${STORE_KEY}');
  const iso = (d) => d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
  const shift = (n) => { const d = new Date(); d.setHours(12, 0, 0, 0); d.setDate(d.getDate() + n); return iso(d); };
  const toTue = ((2 - new Date().getDay() + 7) % 7) || 7;
  const bus = ['manufacturing', 'holding', 'hospitality', 'trading', 'real_estate'];
  const reminders = [];
  for (let i = 0; i < 20; i++) reminders.push({ id: 'early_' + i, title: 'Earlier plan ' + (i + 1), category: 'work', buId: bus[i % 5], planDate: shift(-(1 + i * 2)), daySlot: i % 2 ? 'afternoon' : 'morning', estMin: 20, priority: i < 3 ? 'p1' : 'p2', createdAt: i + 1, updatedAt: i + 1 });
  for (let i = 0; i < 2; i++) reminders.push({ id: 'tue_' + i, title: 'Tuesday plan ' + (i + 1), category: 'work', buId: 'holding', planDate: shift(toTue), daySlot: 'morning', estMin: 30, priority: 'p2', createdAt: 30 + i, updatedAt: 30 + i });
  localStorage.setItem('theo_command_state_v1', JSON.stringify({ reminders, deletedIds: [], dailyScores: {}, teamRoster: [], updatedAt: Date.now() }));
  window.__DIRECTION_TUE_ISO = shift(toTue);
})()`;

const READ = `(() => {
  const txt = (s) => document.querySelector(s)?.textContent?.replace(/\\s+/g, ' ').trim() || '';
  const cells = [...document.querySelectorAll('.horizon-week-strip .horizon-day-cell')].map((b) => ({ date: b.getAttribute('data-plan-date'), name: b.querySelector('.horizon-day-name')?.textContent.trim(), count: Number(b.querySelector('.horizon-day-count')?.textContent.trim()), active: b.classList.contains('active') }));
  return {
    theme: document.documentElement.getAttribute('data-theme'),
    day: txt('[data-planning-mode="day"]'), domains: txt('[data-planning-mode="domains"]'), done: txt('[data-planning-mode="completed"]'),
    carried: txt('.carried-triage-title'), tueIso: window.__DIRECTION_TUE_ISO, cells,
    stored: JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.length
  };
})()`;

async function main() {
  const contrast = contrastReport();
  const exe = findBrowser();
  const cdpPort = await freePort();
  const profile = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-direction-'));
  const { srv, port } = await startStatic(ROOT);
  const proc = spawn(exe, ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${profile}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', 'about:blank'], { stdio: 'ignore', windowsHide: true });
  let ws;
  try {
    let ver = null;
    for (let i = 0; i < 60 && !ver; i++) { await sleep(250); try { ver = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {} }
    assert.ok(ver, 'CDP did not start');
    ws = new WebSocket(ver.webSocketDebuggerUrl);
    await new Promise((r, j) => { ws.addEventListener('open', r); ws.addEventListener('error', j); });
    let id = 0; const pending = new Map(); let sid = null;
    ws.addEventListener('message', async (e) => {
      const m = JSON.parse(e.data);
      if (m.id && pending.has(m.id)) { const p = pending.get(m.id); pending.delete(m.id); m.error ? p.j(new Error(m.error.message)) : p.r(m.result); return; }
      if (m.method === 'Fetch.requestPaused') send('Fetch.failRequest', { requestId: m.params.requestId, errorReason: 'BlockedByClient' }, sid).catch(() => {});
    });
    const send = (method, params = {}, sessionId) => new Promise((r, j) => { const i = ++id; pending.set(i, { r, j }); ws.send(JSON.stringify({ id: i, method, params, sessionId })); });
    const { targetId } = await send('Target.createTarget', { url: 'about:blank' });
    ({ sessionId: sid } = await send('Target.attachToTarget', { targetId, flatten: true }));
    const S = (m, p) => send(m, p, sid);
    const ev = async (expr) => { const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true }); if (r.exceptionDetails) throw new Error(r.exceptionDetails.text); return r.result.value; };
    const waitFor = async (expr, label) => { for (let t = 0; t < 100; t++) { try { if (await ev(expr)) return; } catch {} await sleep(100); } throw new Error('timeout: ' + label); };
    await S('Runtime.enable'); await S('Page.enable');
    await S('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }, { urlPattern: 'wss://*' }] });
    await S('Emulation.setDeviceMetricsOverride', { width: 1440, height: 786, deviceScaleFactor: 1, mobile: false });
    await S('Page.addScriptToEvaluateOnNewDocument', { source: `window.__PLANNER_HEADLESS_TEST = true; ${SEED}` });
    await S('Page.navigate', { url: `http://127.0.0.1:${port}/` });
    await waitFor('document.readyState === "complete" && !!document.querySelector(".horizon-week-strip")', 'planning boot');
    await sleep(400);

    const results = [];
    for (let pass = 0; pass < 2; pass++) {
      const r = await ev(READ);
      const today = r.cells.find((c) => c.name === 'Today');
      const tue = r.cells.find((c) => c.date === r.tueIso);
      const all = r.cells.find((c) => c.date === 'all');
      const others = r.cells.filter((c) => c.date !== 'all' && c.date !== r.tueIso).reduce((s, c) => s + c.count, 0);
      const earlier = Number((r.carried.match(/(\d+) carried over/) || [])[1]);
      assert.strictEqual(r.stored, 22, 'fixture must hold 22 plans');
      assert.ok(/Day \(0\)/.test(r.day), `Day count must be 0, got "${r.day}"`);
      assert.strictEqual(today.count, 0, 'Today cell must be 0');
      assert.strictEqual(earlier, 20, `earlier must be 20, got "${r.carried}"`);
      assert.strictEqual(tue.count, 2, 'Tuesday cell must be 2');
      assert.strictEqual(others, 0, 'no other dated cell may hold plans');
      assert.strictEqual(all.count, 22, 'All Plans must be 22');
      assert.ok(/Domains \(22\)/.test(r.domains), `Domains must be 22, got "${r.domains}"`);
      assert.strictEqual(today.count + earlier + tue.count, all.count, 'reconcile: today + earlier + Tuesday = all');
      results.push({ theme: r.theme, today: today.count, earlier, tuesday: tue.count, tuesdayIso: r.tueIso, all: all.count, domains: r.domains, defaultSelection: r.cells.find((c) => c.active)?.name });
      if (pass === 0) {
        await ev(`document.getElementById('btn-theme-toggle').click()`);
        await waitFor(`document.documentElement.getAttribute('data-theme') !== ${JSON.stringify(r.theme)}`, 'theme toggle');
        await sleep(300);
      }
    }
    assert.notStrictEqual(results[0].theme, results[1].theme, 'both themes must be exercised');
    console.log(JSON.stringify({ ok: true, reconciliation: results, contrast }, null, 2));
  } finally {
    try { ws && ws.close(); } catch {}
    try { proc.kill(); } catch {}
    srv.close();
    await sleep(500);
    try { fs.rmSync(profile, { recursive: true, force: true }); } catch {}
  }
}
main().catch((e) => { console.error('[FAIL]', e.message); process.exit(1); });
