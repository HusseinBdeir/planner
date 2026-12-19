'use strict';
const assert = require('node:assert/strict');
const { spawn } = require('node:child_process');
const crypto = require('node:crypto');
const fs = require('node:fs');
const http = require('node:http');
const net = require('node:net');
const os = require('node:os');
const path = require('node:path');
const { pathToFileURL } = require('node:url');

const ROOT = path.resolve(__dirname, '..');
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml',
};

function findBrowser() {
  for (const p of [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe',
  ]) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('msedge.exe / chrome.exe not found');
}

function freePort() {
  return new Promise((resolve, reject) => {
    const s = net.createServer();
    s.listen(0, '127.0.0.1', () => {
      const p = s.address().port;
      s.close(() => resolve(p));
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
  on(fn) {
    this.handlers.push(fn);
  }
}

const sleep = (ms) => new Promise((r) => setTimeout(r, ms));
const b64u = (objOrStr) =>
  Buffer.from(typeof objOrStr === 'string' ? objOrStr : JSON.stringify(objOrStr), 'utf8').toString('base64url');

async function main() {
  // 1. Static checks
  const sw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
  const html = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
  const manifest = JSON.parse(fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8'));
  const appJs = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');

  assert.equal(manifest.id, './', 'manifest.id must be ./');
  assert.equal(manifest.name, 'Planner', 'manifest.name must be Planner');
  const verMatch = sw.match(/CACHE_NAME\s*=\s*'bhf-planner-v(\d+(?:\.\d+)*)'/);
  assert.ok(verMatch && Number(verMatch[1].split('.')[0]) >= 36, 'sw.js must be v36+');
  const ver = verMatch[1];
  assert.match(ver, /^\d+\.\d+\.\d+$/, `sw.js version ${ver} must be MAJOR.MINOR.PATCH (bump with memory/Admin/pwa-version.py)`);
  // iOS double-tap zoom guard (PWA.md § 3.14): on every element, so quick repeated keypad taps never zoom.
  assert.match(fs.readFileSync(path.join(ROOT, 'css', 'command.css'), 'utf8'), /^\*(?:\s*,\s*\*::(?:before|after))*\s*\{[^}]*\btouch-action:\s*manipulation\s*;/m, 'css/command.css must carry the iOS double-tap zoom guard');
  assert.match(fs.readFileSync(path.join(ROOT, 'css', 'command.css'), 'utf8'), /html,\s*body\s*\{[^}]*\boverscroll-behavior:\s*none\s*;/s, 'css/command.css must set overscroll-behavior: none on html, body');
  assert.ok(html.includes('<title>Planner</title>'), 'index.html title must be Planner');
  assert.ok(!html.includes('<title>Planner —'), 'index.html title must not have subtitle');
  const scoreShortcut = (manifest.shortcuts || []).find((s) => s && s.url === './?tab=score');
  assert.ok(scoreShortcut && scoreShortcut.short_name === 'Score', 'manifest.json score shortcut short_name must be Score');
  assert.ok(sw.includes("u.hostname === 'planner.husseinbdeir.workers.dev'"), 'isCommandClientUrl must match Cloudflare root host');
  assert.ok(!appJs.includes('https://husseinbdeir.github.io/planner/'), 'delegation URL must point to planner.husseinbdeir.workers.dev');
  assert.ok(!appJs.includes('raw.githubusercontent.com'), 'Planner app.js must have zero raw.githubusercontent.com URLs');
  assert.ok(appJs.includes("const base = 'https://planner.husseinbdeir.workers.dev/';"), 'getDelegationMagicUrl must use Cloudflare URL');
  assert.ok(html.includes('id="planner-migrate-banner"'), 'index.html must include #planner-migrate-banner');

  // 2. Worker asset + quarantine tests (including percent-encoded traversal & malformed encoding)
  const workerMod = await import(pathToFileURL(path.join(ROOT, 'cloudflare', 'worker.js')).href);
  const env = {
    ASSETS: {
      async fetch(req) {
        const u = new URL(req.url);
        return new Response(`asset:${u.pathname}`, { status: 200 });
      },
    },
  };
  const rRoot = await workerMod.default.fetch(new Request('https://planner.husseinbdeir.workers.dev/'), env);
  assert.equal(rRoot.status, 200);
  assert.equal(await rRoot.text(), 'asset:/index.html');
  assert.equal(rRoot.headers.get('cache-control'), 'no-cache');

  const rReset = await workerMod.default.fetch(new Request('https://planner.husseinbdeir.workers.dev/reset.html'), env);
  assert.equal(rReset.status, 200);
  assert.equal(rReset.headers.get('cache-control'), 'no-cache');

  const rShortcut = await workerMod.default.fetch(new Request('https://planner.husseinbdeir.workers.dev/assets/Text-to-Plan.shortcut'), env);
  assert.equal(rShortcut.status, 200);
  assert.equal(rShortcut.headers.get('cache-control'), 'no-cache');
  assert.equal(rShortcut.headers.get('content-type'), 'application/octet-stream');
  assert.equal(rShortcut.headers.get('content-disposition'), 'attachment; filename="Text-to-Plan.shortcut"');

  for (const blocked of ['/scripts/verify_pairing.cjs', '/scripts/deploy_cf.mjs', '/cloudflare/worker.js', '/wrangler.toml', '/.git/HEAD', '/css/../wrangler.toml', '/css/%2e%2e/wrangler.toml']) {
    const rb = await workerMod.default.fetch(new Request(`https://planner.husseinbdeir.workers.dev${blocked}`), env);
    assert.equal(rb.status, 404, `expected 404 for ${blocked}`);
  }
  const rBadPct = await workerMod.default.fetch(new Request('https://planner.husseinbdeir.workers.dev/%E0%A4%A'), env);
  assert.equal(rBadPct.status, 400);
  const rPost = await workerMod.default.fetch(new Request('https://planner.husseinbdeir.workers.dev/', { method: 'POST' }), env);
  assert.equal(rPost.status, 405);
  console.log('[PASS] Planner static & Cloudflare worker quarantine');

  let lightSeat = null;
  let userDataDir = '';
  let srv = null;
  let proc = null;
  let cdp = null;
  const KEY_A = crypto.createHash('sha256').update('a'.repeat(32)).digest('hex');
  const KEY_B = crypto.createHash('sha256').update('b'.repeat(32)).digest('hex');

  try {
    lightSeat = await (async () => {
      try {
        const { pathToFileURL } = require('node:url');
        const candidates = [
          process.env.ISABI_APP_SRC ? path.join(process.env.ISABI_APP_SRC, 'build', '_browser_slot.mjs') : '',
          path.join(__dirname, '..', '..', 'isabi-app', 'build', '_browser_slot.mjs'),
          path.join(os.homedir(), 'bhfirms', 'isabi-app', 'build', '_browser_slot.mjs')
        ].filter(Boolean);
        const slotPath = candidates.find((p) => fs.existsSync(p));
        if (!slotPath) return { entered: false, leaveSync() {} };
        const mod = await import(pathToFileURL(slotPath).href);
        return typeof mod.enterLightSuiteSync === 'function'
          ? mod.enterLightSuiteSync({ label: 'planner-migration', priority: false })
          : { entered: false, leaveSync() {} };
      } catch {
        return { entered: false, leaveSync() {} };
      }
    })();
    const browserExe = findBrowser();
    const cdpPort = await freePort();
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-mig-verify-'));
    let port;
    ({ srv, port } = await startStatic(ROOT));
    const base = `http://127.0.0.1:${port}`;
    proc = spawn(
      browserExe,
      ['--headless=new', `--remote-debugging-port=${cdpPort}`, `--user-data-dir=${userDataDir}`, '--no-first-run', '--no-default-browser-check', '--disable-gpu', '--mute-audio', 'about:blank'],
      { stdio: 'ignore', windowsHide: true }
    );
    let version = null;
    for (let i = 0; i < 60 && !version; i++) {
      await sleep(250);
      try { version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json(); } catch {}
    }
    assert.ok(version, 'CDP did not come up');
    cdp = new Cdp(version.webSocketDebuggerUrl);
    await cdp.ready;

    async function runCdpScenario(name, { url = '', preScript = '', getStatus = 200, patchStatus = 200, mobile = false }, fn) {
      const { browserContextId } = await cdp.send('Target.createBrowserContext');
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => cdp.send(m, p, sessionId);
      const relayCalls = [];
      cdp.on(async (msg) => {
        if (msg.sessionId !== sessionId || msg.method !== 'Fetch.requestPaused') return;
        const req = msg.params.request;
        const u = new URL(req.url);
        if (u.hostname !== 'theo-edge-relay.husseinbdeir.workers.dev') {
          await S('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
          return;
        }
        const body = (() => { try { return JSON.parse(req.postData || 'null'); } catch { return null; } })();
        relayCalls.push({ path: u.pathname, op: body?.op, body });
        let status = 200;
        let resp = { ok: true, docs: {} };
        if (body?.op === 'get_control') {
          status = getStatus;
          resp = getStatus >= 400
            ? { ok: false }
            : {
                ok: true,
                docs: {
                  push_registry: {
                    items: [
                      { id: 'cmd_dev_old_gh', app: 'command', endpoint: 'https://push/old', ua: 'iPhone', p256dh: 'k1', auth: 'a1' },
                      { id: 'cmd_dev_keep_other', app: 'command', endpoint: 'https://push/other', ua: 'Windows', p256dh: 'k2', auth: 'a2' },
                    ],
                  },
                },
              };
        } else if (body?.op === 'patch') {
          status = patchStatus;
          resp = patchStatus >= 400 ? { ok: false } : { ok: true };
        }
        await S('Fetch.fulfillRequest', {
          requestId: msg.params.requestId,
          responseCode: status,
          responseHeaders: [
            { name: 'Content-Type', value: 'application/json' },
            { name: 'Access-Control-Allow-Origin', value: req.headers.Origin || req.headers.origin || base },
          ],
          body: Buffer.from(JSON.stringify(resp)).toString('base64'),
        }).catch(() => {});
      });
      await S('Runtime.enable');
      await S('Page.enable');
      await S('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
      if (mobile) {
        await S('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      }
      if (preScript) {
        await S('Page.addScriptToEvaluateOnNewDocument', { source: preScript });
      }
      await S('Page.navigate', { url: `${base}/${url}` });
      const ev = async (expr) => {
        const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw new Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      const waitFor = async (expr) => {
        const t0 = Date.now();
        while (Date.now() - t0 < 10000) {
          try { if (await ev(expr)) return; } catch {}
          await sleep(100);
        }
        throw new Error(`${name}: timeout`);
      };
      await waitFor('document.readyState === "complete"');
      await sleep(1100);
      try {
        await fn({ ev, waitFor, relayCalls, S });
        console.log(`[PASS] ${name}`);
      } finally {
        await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      }
    }

    // Scenario A: Happy-path mobile 390x844 migration strips hash, imports key & reminder, banner fits 390px, retires oldPushDeviceId from push_registry & push targets
    const tokenA = b64u({
      v: 1,
      app: 'planner',
      oldPushDeviceId: 'cmd_dev_old_gh',
      ts: Date.now(),
      kv: {
        theo_cmd_store_key_v1: KEY_A,
        theo_cmd_theme_v2: 'dark',
        theo_cmd_notif_checked_v1: ['n1'],
        evil_foreign_key: 'must_not_land',
        theo_command_state_v1: {
          reminders: [
            { id: 'rem_mig_1', title: 'Shared before migration', assigneeName: 'Ali', isDelegated: true, taskToken: 'synthetic-migration-link', delegationStatus: 'sent', horizon: 'today', updatedAt: Date.now() },
            { id: 'rem_mig_2', title: 'Tracked internally', assigneeName: 'Ali', isDelegated: true, delegationStatus: 'assigned', horizon: 'today', updatedAt: Date.now() }
          ],
          deletedIds: [],
          dailyScores: {},
          teamRoster: [],
        },
      },
    });
    await runCdpScenario('Planner CDP #migrate=: strips hash, sets key, fits 390px, retires oldPushDeviceId before push targets', { url: `#migrate=${tokenA}`, mobile: true }, async ({ ev, waitFor, relayCalls }) => {
      assert.equal(await ev('location.hash'), '', 'hash must be stripped immediately');
      assert.equal(await ev(`localStorage.getItem('theo_cmd_store_key_v1')`), KEY_A);
      assert.equal(await ev(`localStorage.getItem('evil_foreign_key')`), null, 'unallowlisted key rejected');
      assert.ok(JSON.parse(await ev(`localStorage.getItem('theo_cmd_notif_checked_v1')`)).includes('n1'));
      const geom = await ev(`(() => { const b = document.getElementById('planner-migrate-banner'); const r = b.getBoundingClientRect(); return { hidden: b.hidden, right: r.right, scrollW: document.documentElement.scrollWidth }; })()`);
      assert.equal(geom.hidden, false, 'post-move banner visible');
      assert.ok(geom.right <= 390.5 && geom.scrollW <= 390, `banner overflow on 390px: ${JSON.stringify(geom)}`);
      // Retirement is asynchronous. Wait for the actual acknowledgement before inspecting the mock request.
      await waitFor("JSON.parse(localStorage.getItem('theo_cmd_migrated_from_v1'))?.pushRetired === true");
      const patch = relayCalls.find((c) => c.op === 'patch' && c.body?.patch?.push_registry);
      assert.ok(patch, 'push_registry patch sent');
      assert.equal(patch.body.patch.delegated_tasks?.rem_mig_1?.token, 'synthetic-migration-link', 'migration must preserve existing staff links');
      assert.ok(!patch.body.patch.delegated_tasks?.rem_mig_2, 'migration must not publish an internal assignment');
      assert.ok(!patch.body.patch.push_registry.items.map((x) => x.id).includes('cmd_dev_old_gh'), 'oldPushDeviceId removed');
      const ownerTargets = patch.body.patch.delegated_tasks?.rem_mig_1?.ownerPushTargets || [];
      assert.ok(!ownerTargets.some((t) => t.id === 'cmd_dev_old_gh'), 'oldPushDeviceId must not receive new ownerPushTargets');
      const delayCalls = relayCalls.filter((c) => c.op === 'push_delay');
      assert.ok(!delayCalls.some((c) => c.body?.endpoint === 'https://push/old'), 'oldPushDeviceId must not get new push_delay');
      assert.equal(JSON.parse(await ev(`localStorage.getItem('theo_cmd_migrated_from_v1')`)).pushRetired, true);
    });

    // Scenario B1: Key mismatch on already-paired KEY_B refuses ENTIRE migration (ledger, prefs, theme, meta untouched)
    const tokenMismatch = b64u({
      v: 1,
      app: 'planner',
      oldPushDeviceId: 'cmd_dev_victim',
      ts: Date.now(),
      kv: {
        theo_cmd_store_key_v1: KEY_A,
        theo_cmd_theme_v2: 'dark',
        theo_command_state_v1: {
          reminders: [{ id: 'rem_injected', title: 'Evil', horizon: 'today', updatedAt: 9e12 }],
          deletedIds: ['legit_task'],
          dailyScores: {},
          teamRoster: [],
        },
      },
    });
    await runCdpScenario(
      'Planner CDP #migrate=: mismatched key refuses foreign ledger/prefs/eviction on already-paired device',
      {
        url: `#migrate=${tokenMismatch}`,
        preScript: `try { if (!localStorage.getItem('theo_cmd_store_key_v1')) localStorage.setItem('theo_cmd_store_key_v1', '${KEY_B}'); } catch {}`,
      },
      async ({ ev }) => {
        assert.equal(await ev(`localStorage.getItem('theo_cmd_store_key_v1')`), KEY_B);
        assert.equal(await ev(`localStorage.getItem('theo_cmd_theme_v2')`), null, 'theme must not change on key mismatch');
        assert.equal(await ev(`localStorage.getItem('theo_cmd_migrated_from_v1')`), null, 'meta must not be overwritten on key mismatch');
        assert.equal(await ev(`localStorage.getItem('theo_command_state_v1')`), null, 'foreign ledger must not merge on key mismatch');
      }
    );

    // Scenario B2: Same-key (KEY_B) migration with failed patch (500) preserves pushRetired=false
    const tokenSameKey = b64u({
      v: 1,
      app: 'planner',
      oldPushDeviceId: 'cmd_dev_old_gh',
      ts: Date.now(),
      kv: { theo_cmd_store_key_v1: KEY_B },
    });
    await runCdpScenario(
      'Planner CDP #migrate=: same-key failed patch preserves pushRetired=false',
      {
        url: `#migrate=${tokenSameKey}`,
        preScript: `try { if (!localStorage.getItem('theo_cmd_store_key_v1')) localStorage.setItem('theo_cmd_store_key_v1', '${KEY_B}'); } catch {}`,
        patchStatus: 500,
      },
      async ({ ev }) => {
        const meta = JSON.parse(await ev(`localStorage.getItem('theo_cmd_migrated_from_v1')`));
        assert.equal(meta.pushRetired, false);
      }
    );

    // Scenario C: Failed get_control (500) does not write patch and keeps pushRetired=false
    await runCdpScenario(
      'Planner CDP #migrate=: failed get_control (500) preserves pushRetired=false',
      { url: `#migrate=${tokenA}`, getStatus: 500 },
      async ({ ev, relayCalls }) => {
        assert.equal(relayCalls.filter((c) => c.op === 'patch').length, 0);
        assert.equal(JSON.parse(await ev(`localStorage.getItem('theo_cmd_migrated_from_v1')`)).pushRetired, false);
      }
    );

    // Scenario D: Oversized (>262144), prototype pollution, wrong schema, and staff portal mode
    const oversized = 'A'.repeat(262145);
    await runCdpScenario('Planner CDP #migrate=: oversized token stripped & rejected', { url: `#migrate=${oversized}` }, async ({ ev }) => {
      assert.equal(await ev('location.hash'), '');
      assert.equal(await ev(`localStorage.getItem('theo_cmd_store_key_v1')`), null);
    });

    const protoRaw = b64u('{"v":1,"app":"planner","kv":{"__proto__":{"polluted":1},"theo_command_state_v1":{"reminders":[],"deletedIds":[],"dailyScores":{"__proto__":{"x":1}}}}}');
    await runCdpScenario('Planner CDP #migrate=: prototype keys & bad dailyScores keys rejected', { url: `#migrate=${protoRaw}` }, async ({ ev }) => {
      assert.equal(await ev('({}).polluted'), undefined);
      const ledger = JSON.parse(await ev(`localStorage.getItem('theo_command_state_v1')`));
      assert.equal(Object.keys(ledger.dailyScores).length, 0);
    });

    await runCdpScenario('Planner CDP #migrate=: staff portal ignores owner migration payload & strips hash', { url: `?task=rem_1&token=tok1234567890ab#migrate=${tokenA}` }, async ({ ev }) => {
      assert.equal(await ev('location.hash'), '');
      assert.equal(await ev(`localStorage.getItem('theo_cmd_store_key_v1')`), null);
    });

    const badSchema = b64u({ v: 1, app: 'fitness', kv: { theo_cmd_store_key_v1: KEY_A } });
    await runCdpScenario('Planner CDP #migrate=: wrong app schema rejected & hash stripped', { url: `#migrate=${badSchema}` }, async ({ ev }) => {
      assert.equal(await ev('location.hash'), '');
      assert.equal(await ev(`localStorage.getItem('theo_cmd_store_key_v1')`), null);
      const surfCount = await ev(`document.querySelectorAll('.pwa-status-bar-surface').length`);
      const surfDisp = await ev(`getComputedStyle(document.querySelector('.pwa-status-bar-surface')).display`);
      assert.equal(surfCount, 1, 'Planner must render .pwa-status-bar-surface once');
      assert.equal(surfDisp, 'none', '.pwa-status-bar-surface must stay hidden on non-iOS browsers');
      const desktopTasksLbl = await ev(`document.querySelector('#hud-desktop-nav [data-tab="tasks"] span')?.textContent?.trim()`);
      const desktopScoreLbl = await ev(`document.querySelector('#hud-desktop-nav [data-tab="score"] span')?.textContent?.trim()`);
      const dockTasksLbl = await ev(`document.querySelector('#cmd-bottom-dock [data-tab="tasks"] span')?.textContent?.trim()`);
      const dockScoreLbl = await ev(`document.querySelector('#cmd-bottom-dock [data-tab="score"] span')?.textContent?.trim()`);
      const hudScoreAria = await ev(`document.getElementById('hud-score-btn')?.getAttribute('aria-label')`);
      assert.equal(desktopTasksLbl, 'Tasks', 'Desktop nav tasks tab must read Tasks');
      assert.equal(desktopScoreLbl, 'Score', 'Desktop nav score tab must read Score');
      assert.equal(dockTasksLbl, 'Tasks', 'Mobile dock tasks tab must read Tasks');
      assert.equal(dockScoreLbl, 'Score', 'Mobile dock score tab must read Score');
      assert.equal(hudScoreAria, 'Open Score', '#hud-score-btn aria-label must read Open Score');
      assert.equal(await ev('document.title'), 'Planner', 'document.title must be Planner');
    });

    await runCdpScenario('Planner CDP: unpaired unarmed browser prunes stale prayer inbox & cache items and keeps title Planner', { url: '' }, async ({ ev, waitFor, S }) => {
      await ev(`(async () => {
        const now = Date.now();
        const stale = [{ id: 'prayer_2026-12-01_maghrib', tag: 'prayer-2026-12-01-maghrib', alertKey: 'prayer_2026-12-01_maghrib', title: 'Maghrib', body: 'Entered', tab: 'prayers', openPrayer: true, ts: now - 60000, checked: false }];
        localStorage.setItem('theo_cmd_notif_inbox_v1', JSON.stringify(stale));
        const cache = await caches.open('theo-cmd-nav-handoff-v1');
        await cache.put('./__theo_cmd_unread_notifs.json', new Response(JSON.stringify({ updatedAt: now, items: stale }), { headers: { 'Content-Type': 'application/json' } }));
      })()`);
      await S('Page.reload', { ignoreCache: true });
      await waitFor('document.readyState === "complete"');
      await sleep(1100);
      const res = await ev(`(async () => {
        const b = document.getElementById('push-count-badge');
        const inbox = JSON.parse(localStorage.getItem('theo_cmd_notif_inbox_v1') || '[]');
        let cacheItems = [];
        try {
          const c = await caches.open('theo-cmd-nav-handoff-v1');
          const r = await c.match('./__theo_cmd_unread_notifs.json');
          if (r) cacheItems = (await r.json()).items || [];
        } catch {}
        return { title: document.title, badgeHidden: b?.hidden, badgeText: b?.textContent, inboxLen: inbox.length, cacheLen: cacheItems.length };
      })()`);
      assert.equal(res.title, 'Planner');
      assert.equal(res.badgeHidden, true, 'unpaired phantom bell badge must stay hidden');
      assert.equal(res.badgeText, '0');
      assert.equal(res.inboxLen, 0, 'stale auto-seeded prayer must be pruned from inbox');
      assert.equal(res.cacheLen, 0, 'stale auto-seeded prayer must be pruned from SW handoff cache');
    });

    await runCdpScenario(
      'Planner CDP: paired browser with overdue alarm shows bell count while document.title remains Planner',
      {
        url: '',
        preScript: `try {
          if (!localStorage.getItem('theo_cmd_store_key_v1')) {
            localStorage.setItem('theo_cmd_store_key_v1', '${KEY_A}');
            localStorage.setItem('theo_command_state_v1', JSON.stringify({
              reminders: [{ id: 'rem_alarm_1', title: 'Check valve', horizon: 'today', hasAlarm: true, dueAt: Date.now() - 60000, updatedAt: Date.now() }],
              deletedIds: [],
              dailyScores: {},
              teamRoster: []
            }));
          }
        } catch {}`
      },
      async ({ ev }) => {
        const res = await ev(`(() => {
          const b = document.getElementById('push-count-badge');
          return { title: document.title, badgeHidden: b?.hidden, badgeNum: Number(b?.textContent || 0) };
        })()`);
        assert.equal(res.title, 'Planner', 'document.title must never include (N) prefix');
        assert.equal(res.badgeHidden, false, 'paired overdue alarm must show bell badge');
        assert.ok(res.badgeNum >= 1, `expected bell badge >= 1, got ${res.badgeNum}`);
      }
    );

    const cmdIdx = fs.readFileSync(path.join(ROOT, 'index.html'), 'utf8');
    const cmdCss = fs.readFileSync(path.join(ROOT, 'css', 'command.css'), 'utf8');
    const cmdSw = fs.readFileSync(path.join(ROOT, 'sw.js'), 'utf8');
    const cmdMan = fs.readFileSync(path.join(ROOT, 'manifest.json'), 'utf8');
    const cmdApp = fs.readFileSync(path.join(ROOT, 'js', 'app.js'), 'utf8');
    const verM = cmdSw.match(/const CACHE_NAME = 'bhf-planner-v(\d+(?:\.\d+)*)';/);
    assert.ok(verM && Number(verM[1].split('.')[0]) >= 36, 'sw.js must be bumped to bhf-planner-v36+');
    const cmdVer = verM[1];
    assert.ok(cmdIdx.includes(`manifest.json?v=${cmdVer}`) && cmdIdx.includes(`css/command.css?v=${cmdVer}`) && cmdIdx.includes('class="pwa-status-bar-surface"'), `index.html v${cmdVer} & status-bar surface mismatch`);
    assert.ok(cmdApp.includes(`sw.js?v=${cmdVer}'`), `js/app.js must register sw.js?v=${cmdVer}`);
    assert.ok(cmdMan.includes(`icon-192.png?v=${cmdVer}`), `manifest.json must reference ?v=${cmdVer} icons`);
    assert.ok(cmdCss.includes('--ios-pwa-top-clear') && cmdCss.includes('@supports (-webkit-touch-callout: none)'), 'command.css must guard --ios-pwa-top-clear under @supports');

    console.log('verify_planner_migration: ALL CDP & WORKER CHECKS PASS');
  } finally {
    try { cdp?.ws.close(); } catch {}
    try { proc?.kill(); } catch {}
    try { srv?.close(); } catch {}
    await sleep(400);
    if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 5, retryDelay: 200 });
    try { lightSeat?.leaveSync(); } catch {}
  }
}

main().catch((e) => {
  console.error(e);
  process.exit(1);
});
