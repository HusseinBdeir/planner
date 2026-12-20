'use strict';
// Headless verification of Planner v36 Day Architect, NLP/Temporal Engine,
// Carried-Over Triage, Workers AI decomposition mock, Text/Siri setup, and URL ?ingest= capture.
// Run: node scripts/verify_planner_architect.cjs
const assert = require('assert');
const { spawn } = require('child_process');
const crypto = require('crypto');
const fs = require('fs');
const http = require('http');
const net = require('net');
const os = require('os');
const path = require('path');
const { pathToFileURL } = require('url');

const REPO_ROOT = path.resolve(__dirname, '..');
const SW_VER = (fs.readFileSync(path.join(REPO_ROOT, 'sw.js'), 'utf8').match(/CACHE_NAME\s*=\s*'bhf-planner-v(\d+(?:\.\d+)*)'/) || [])[1] || '';
assert.ok(/^\d+\.\d+\.\d+$/.test(SW_VER), `sw.js CACHE_NAME must be bhf-planner-v<MAJOR.MINOR.PATCH>, got '${SW_VER}'`);
const RELAY = 'https://theo-edge-relay.husseinbdeir.workers.dev';
const MIME = {
  '.html': 'text/html; charset=utf-8',
  '.css': 'text/css; charset=utf-8',
  '.js': 'application/javascript; charset=utf-8',
  '.json': 'application/json; charset=utf-8',
  '.png': 'image/png',
  '.svg': 'image/svg+xml'
};

const STORE_KEY = crypto.createHash('sha256').update('architect-test-key', 'utf8').digest('hex');

function findBrowser() {
  for (const p of [
    'C:\\Program Files (x86)\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Microsoft\\Edge\\Application\\msedge.exe',
    'C:\\Program Files\\Google\\Chrome\\Application\\chrome.exe'
  ]) {
    if (fs.existsSync(p)) return p;
  }
  throw new Error('msedge.exe / chrome.exe not found');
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
      res.writeHead(200, {
        'Content-Type': MIME[path.extname(file)] || 'application/octet-stream',
        'Cache-Control': 'no-store'
      });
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

async function runEngineUnitSuite() {
  const cjsEngine = require(path.join(REPO_ROOT, 'js', 'planner_engine.js'));
  // Isolated worktrees may not have a sibling Hub checkout.
  const relay = path.join('theo-hub', 'cloudflare-relay', 'src', 'planner_engine.js');
  const sibling = path.resolve(REPO_ROOT, '..', relay);
  const esmPath = fs.existsSync(sibling) ? sibling : path.join(os.homedir(), 'bhfirms', relay);
  const esmEngine = await import(pathToFileURL(esmPath).href);

  // Use a deterministic Monday morning at 09:00 Asia/Beirut (2026-11-30T07:00:00Z = 09:00 UTC+2)
  const fixedMorningMs = Date.parse('2026-11-30T07:00:00Z');
  const fixedEveningMs = Date.parse('2026-11-30T19:00:00Z'); // 21:00 Asia/Beirut
  const prayerTimesByIso = {
    '2026-11-30': { fajr: { time24: '04:55' }, dhuhr: { time24: '11:32' }, maghrib: { time24: '16:50' } },
    '2026-12-01': { fajr: { time24: '04:56' }, dhuhr: { time24: '11:32' }, maghrib: { time24: '16:50' } },
    '2026-12-02': { fajr: { time24: '04:57' }, dhuhr: { time24: '11:33' }, maghrib: { time24: '16:50' } },
    '2026-12-03': { fajr: { time24: '04:57' }, dhuhr: { time24: '11:33' }, maghrib: { time24: '16:50' } },
    '2026-12-04': { fajr: { time24: '04:58' }, dhuhr: { time24: '11:34' }, maghrib: { time24: '16:50' } }
  };
  const baseCtx = {
    nowMs: fixedMorningMs,
    timeZone: 'Asia/Beirut',
    prayerTimesByIso,
    teamRoster: [
      { id: 'tm_1', name: 'Karim', bu: 'manufacturing' },
      { id: 'tm_2', name: 'Jad', bu: 'trading' }
    ]
  };

  // 1. Parity between command CJS and theo-hub ESM engine
  const multiInput =
    'pay wtc filter press $3,200 thursday, tell karim check cement stock tmrw morning, dinner with parents friday after maghrib';
  const rCjs = cjsEngine.parseAndPlanText(multiInput, baseCtx);
  const rEsm = esmEngine.parseAndPlanText(multiInput, baseCtx);
  assert.deepStrictEqual(rCjs, rEsm, 'CJS and ESM planner_engine outputs must be identical');
  assert.strictEqual(rCjs.items.length, 3, 'multi-item dump must split into 3 plans');
  assert.strictEqual(rCjs.items[0].amount, 3200, 'comma dollar amount $3,200 preserved');
  assert.strictEqual(rCjs.items[0].category, 'payments');
  assert.strictEqual(rCjs.items[0].buId, 'manufacturing');
  assert.strictEqual(rCjs.items[0].planDate, '2026-12-03');
  assert.strictEqual(rCjs.items[1].assigneeName, 'Karim');
  assert.strictEqual(rCjs.items[1].isDelegated, true);
  assert.strictEqual(rCjs.items[1].planDate, '2026-12-01');
  assert.strictEqual(rCjs.items[1].daySlot, 'morning');
  assert.strictEqual(rCjs.items[2].category, 'family');
  assert.strictEqual(rCjs.items[2].isDelegated, false);
  assert.strictEqual(rCjs.items[2].planDate, '2026-12-04');
  assert.strictEqual(rCjs.items[2].daySlot, 'evening');

  // 2. Noun-list non-split
  const listRes = cjsEngine.parseAndPlanText('check Blanca, La Una, and Palms reports', baseCtx);
  assert.strictEqual(listRes.items.length, 1, 'comma noun list inside one BU must NOT split');
  assert.strictEqual(listRes.items[0].buId, 'hospitality');

  // 3. Lowercase delegation + Trading BU
  const jadRes = cjsEngine.parseAndPlanText('ask jad to inspect shacman vin list tomorrow', baseCtx);
  assert.strictEqual(jadRes.items[0].assigneeName, 'Jad');
  assert.strictEqual(jadRes.items[0].isDelegated, true);
  assert.strictEqual(jadRes.items[0].buId, 'trading');
  assert.strictEqual(jadRes.items[0].planDate, '2026-12-01');

  // 4. Prayer anchors
  assert.strictEqual(cjsEngine.parseAndPlanText('call supplier after dohor', baseCtx).items[0].daySlot, 'afternoon');
  assert.strictEqual(cjsEngine.parseAndPlanText('review site before dohor', baseCtx).items[0].daySlot, 'morning');
  assert.strictEqual(cjsEngine.parseAndPlanText('visit uncle after maghrib', baseCtx).items[0].daySlot, 'evening');

  // 5. Franco-Arabic bokra
  const bokraRes = cjsEngine.parseAndPlanText('call accountant bokra', baseCtx);
  assert.strictEqual(bokraRes.items[0].planDate, '2026-12-01');
  assert.strictEqual(bokraRes.items[0].category, 'people');

  // 6. Explicit DD/MM date + Real Estate
  const dateRes = cjsEngine.parseAndPlanText('settle 4235 lease 15/12', baseCtx);
  assert.strictEqual(dateRes.items[0].planDate, '2026-12-15');
  assert.strictEqual(dateRes.items[0].buId, 'realestate_ins');

  // 7. Colon checklist
  const ckRes = cjsEngine.parseAndPlanText(
    'prepare korri audit: pull vin list, check customs, verify vat',
    baseCtx
  );
  assert.strictEqual(ckRes.items.length, 1, 'colon list stays 1 plan with checklist');
  assert.strictEqual(ckRes.items[0].checklist.length, 3);
  assert.strictEqual(ckRes.items[0].buId, 'trading');

  // 8. Capacity auto-defer when Today load >= 240 min
  const heavyToday = Array.from({ length: 8 }, (_, idx) => ({
    id: `r_${idx}`,
    completed: false,
    deleted: false,
    planDate: '2026-11-30',
    estMin: 35
  }));
  const capRes = cjsEngine.parseAndPlanText('review monthly files', {
    ...baseCtx,
    existingReminders: heavyToday
  });
  assert.strictEqual(capRes.items[0].planDate, '2026-12-01', 'full Today capacity must auto-defer ordinary task to Tomorrow');
  assert.ok(capRes.items[0].autoDeferredReason, 'autoDeferredReason must explain deferral');

  // 9. Evening 21:00 auto-defer of unscheduled work item to Tomorrow
  const eveRes = cjsEngine.parseAndPlanText('prepare q4 tax memo', {
    ...baseCtx,
    nowMs: fixedEveningMs
  });
  assert.strictEqual(eveRes.items[0].planDate, '2026-12-01');

  // 10. Self-learning learnedRouting + mergeLearnedRouting
  const learned1 = cjsEngine.learnFromUserCorrection(
    { tokens: {}, updatedAt: 0 },
    { title: 'sintered line inspection', category: 'work', buId: '', assigneeName: '', daySlot: 'morning' },
    { title: 'sintered line inspection', category: 'people', buId: 'manufacturing', assigneeName: 'Karim', daySlot: 'afternoon' },
    fixedMorningMs
  );
  const learned2 = cjsEngine.learnFromUserCorrection(
    learned1,
    null,
    { title: 'sintered belt replacement', category: 'people', buId: 'manufacturing', assigneeName: 'Karim', daySlot: 'afternoon' },
    fixedMorningMs + 1000
  );
  const mergedLR = cjsEngine.mergeLearnedRouting(learned1, learned2, fixedMorningMs + 2000);
  const routedFromMemory = cjsEngine.parseAndPlanText('check sintered line pressure', {
    ...baseCtx,
    learnedRouting: mergedLR
  });
  assert.strictEqual(routedFromMemory.items[0].buId, 'manufacturing');
  assert.strictEqual(routedFromMemory.items[0].assigneeName, 'Karim');
  assert.strictEqual(routedFromMemory.items[0].daySlot, 'afternoon');

  // 11. THEO handoff detection & Verify/Payment holds
  const theoRes = cjsEngine.parseAndPlanText('fix sw cache bug in pos pwa', baseCtx);
  assert.strictEqual(theoRes.items[0].isTheoCandidate, true);
  assert.strictEqual(theoRes.items[0].buId, 'tech');

  const verifyRes = cjsEngine.parseAndPlanText("paid $150 on whish didn't show up on app", baseCtx);
  assert.strictEqual(verifyRes.items[0].category, 'verify');
  assert.strictEqual(verifyRes.items[0].isHold, true);
  assert.strictEqual(verifyRes.items[0].amount, 150);

  // 12. Slot-only learning must not override explicit $payments / ideas on shared BU tokens
  const slotOnlyLearned = cjsEngine.learnFromUserCorrection(
    { tokens: {}, updatedAt: 0 },
    { title: 'Review WTC daily report', category: 'work', buId: 'manufacturing', assigneeName: '', daySlot: 'morning' },
    { title: 'Review WTC daily report', category: 'work', buId: 'manufacturing', assigneeName: '', daySlot: 'evening' },
    fixedMorningMs
  );
  assert.strictEqual(slotOnlyLearned.tokens.wtc.catWeight, 0, 'slot-only move must keep catWeight at 0');
  const payAfterLearn = cjsEngine.parseAndPlanText('pay WTC $3,200', { ...baseCtx, learnedRouting: slotOnlyLearned });
  assert.strictEqual(payAfterLearn.items[0].category, 'payments', 'money signal must stay payments after slot learning');
  const ideaAfterLearn = cjsEngine.parseAndPlanText('idea: build WTC dashboard', { ...baseCtx, learnedRouting: slotOnlyLearned });
  assert.strictEqual(ideaAfterLearn.items[0].category, 'ideas', 'idea signal must stay ideas after slot learning');
  const selDateRes = cjsEngine.parseAndPlanText('review supplier terms', { ...baseCtx, selectedPlanDate: '2026-12-03' });
  assert.strictEqual(selDateRes.items[0].planDate, '2026-12-03', 'selectedPlanDate defaults undated task');

  const payRes = cjsEngine.parseAndPlanText('hold supplier wire $6,000', baseCtx);
  assert.strictEqual(payRes.items[0].category, 'payments');
  assert.strictEqual(payRes.items[0].isHold, true);
  assert.strictEqual(payRes.items[0].amount, 6000);

  // 13. Multi-sentence Whisper punctuation splitting + CJS/ESM parity
  const whisperMulti =
    'Pay WTC cement $1,800 tomorrow morning. Tell Karim to check mixer 4 this afternoon. Dinner with family after Maghrib.';
  const wCjs = cjsEngine.parseAndPlanText(whisperMulti, baseCtx);
  const wEsm = esmEngine.parseAndPlanText(whisperMulti, baseCtx);
  assert.deepStrictEqual(wCjs, wEsm, 'Whisper multi-sentence parity');
  assert.strictEqual(wCjs.items.length, 3, 'period-delimited Whisper sentences split into 3 plans');
  assert.strictEqual(wCjs.items[0].amount, 1800);
  assert.strictEqual(wCjs.items[0].buId, 'manufacturing');
  assert.strictEqual(wCjs.items[1].assigneeName, 'Karim');
  assert.strictEqual(wCjs.items[1].daySlot, 'afternoon');
  assert.strictEqual(wCjs.items[2].category, 'family');
  assert.strictEqual(wCjs.items[2].daySlot, 'evening');

  // 14. Spoken Arabic script + Eastern Arabic-Indic numerals + prayer anchor parity
  const arSpeech = 'قول لكريم يفحص خلاط WTC بكرة بعد الظهر، وادفع ٣٢٠٠ دولار بعد المغرب';
  const arCjs = cjsEngine.parseAndPlanText(arSpeech, baseCtx);
  const arEsm = esmEngine.parseAndPlanText(arSpeech, baseCtx);
  assert.deepStrictEqual(arCjs, arEsm, 'Arabic speech parity');
  assert.strictEqual(arCjs.items.length, 2, 'Arabic speech splits cleanly into 2 plans');
  assert.strictEqual(arCjs.items[0].assigneeName, 'Karim');
  assert.strictEqual(arCjs.items[0].buId, 'manufacturing');
  assert.strictEqual(arCjs.items[0].planDate, '2026-12-01');
  assert.strictEqual(arCjs.items[0].daySlot, 'afternoon');
  assert.strictEqual(arCjs.items[1].amount, 3200);
  assert.strictEqual(arCjs.items[1].category, 'payments');
  assert.strictEqual(arCjs.items[1].daySlot, 'evening');

  console.log('[PASS] Suite A: PlannerEngine parity + 14 NLP/Speech/Prayer/Capacity/Learning assertions passed');
}

async function acquireSharedLightSeat(label) {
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
      ? mod.enterLightSuiteSync({ label, priority: false })
      : { entered: false, leaveSync() {} };
  } catch {
    return { entered: false, leaveSync() {} };
  }
}

async function runCdpUiSuite() {
  let lightSeat = null;
  let userDataDir = '';
  let srv = null;
  let proc = null;
  let cdp = null;
  try {
    lightSeat = await acquireSharedLightSeat('planner-architect');
    const browserExe = findBrowser();
    const cdpPort = await freePort();
    userDataDir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-arch-verify-'));
    let port;
    ({ srv, port } = await startStatic(REPO_ROOT));
    const base = `http://127.0.0.1:${port}`;
    proc = spawn(
      browserExe,
      [
        '--headless=new',
        `--remote-debugging-port=${cdpPort}`,
        `--user-data-dir=${userDataDir}`,
        '--no-first-run',
        '--no-default-browser-check',
        '--disable-gpu',
        '--mute-audio',
        'about:blank'
      ],
      { stdio: 'ignore', windowsHide: true }
    );
    let version = null;
    for (let i = 0; i < 60 && !version; i++) {
      await sleep(250);
      try {
        version = await (await fetch(`http://127.0.0.1:${cdpPort}/json/version`)).json();
      } catch {}
    }
    assert.ok(version, 'browser CDP endpoint did not start');
    cdp = new Cdp(version.webSocketDebuggerUrl);
    await cdp.ready;

    async function scenario(name, { width, height, mobile, url = '', seedScript = '' }, fn) {
      const { browserContextId } = await cdp.send('Target.createBrowserContext');
      const { targetId } = await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId });
      const { sessionId } = await cdp.send('Target.attachToTarget', { targetId, flatten: true });
      const S = (m, p) => cdp.send(m, p, sessionId);
      const relayCalls = [];
      const consoleErrors = [];
      const exceptions = [];
      const tokensState = [];

      cdp.on(async (msg) => {
        if (msg.sessionId !== sessionId) return;
        if (msg.method === 'Runtime.consoleAPICalled' && msg.params.type === 'error') {
          consoleErrors.push(msg.params.args.map((a) => a.value || a.description || '').join(' '));
        } else if (msg.method === 'Runtime.exceptionThrown') {
          exceptions.push(msg.params.exceptionDetails.exception?.description || msg.params.exceptionDetails.text);
        } else if (msg.method === 'Fetch.requestPaused') {
          const req = msg.params.request;
          const u = new URL(req.url);
          if (u.hostname !== new URL(RELAY).hostname) {
            await S('Fetch.failRequest', { requestId: msg.params.requestId, errorReason: 'BlockedByClient' }).catch(() => {});
            return;
          }
          let bodyObj = null;
          try {
            bodyObj = JSON.parse(req.postData || 'null');
          } catch {}
          relayCalls.push({ path: u.pathname, op: bodyObj?.op || '', body: bodyObj });

          let payload = { ok: true };
          if (bodyObj?.op === 'get_control') {
            payload = { ok: true, serverTime: new Date().toISOString(), docs: {} };
          } else if (bodyObj?.op === 'smart_plan') {
            payload = {
              ok: true,
              usedAi: true,
              summary: 'Workers AI decomposed plan',
              items: [
                {
                  title: String(bodyObj.text || 'AI Goal').slice(0, 80),
                  category: 'work',
                  buId: 'hospitality',
                  daySlot: 'morning',
                  estMin: 35,
                  priority: 'p2',
                  planDate: new Date().toISOString().slice(0, 10),
                  horizon: 'today',
                  checklist: [
                    { id: 'ai_1', text: 'Audit Blanca pre-winter inventory', done: false },
                    { id: 'ai_2', text: 'Schedule maintenance lead walk-through', done: false }
                  ]
                }
              ]
            };
          } else if (bodyObj?.op === 'mint_ingest_token') {
            const tok = 'pln_ing_' + 'a1b2c3d4'.repeat(6);
            const entry = {
              id: 'ing_mock_1',
              prefix: 'pln_ing_a1b2',
              label: bodyObj.label || 'iPhone Text to Plan',
              createdAt: Date.now(),
              lastUsedAt: 0
            };
            tokensState.push(entry);
            payload = { ok: true, id: entry.id, prefix: entry.prefix, token: tok };
          } else if (bodyObj?.op === 'list_ingest_tokens') {
            payload = { ok: true, items: tokensState };
          } else if (bodyObj?.op === 'revoke_ingest_token') {
            payload = { ok: true };
          } else if (bodyObj?.op === 'transcribe_voice') {
            payload = {
              ok: true,
              transcript: 'Tell Karim check WTC filter press tomorrow after dohor, hold $2,400 supplier wire',
              wordCount: 13
            };
          } else if (bodyObj?.op === 'scan_image') {
            payload = {
              ok: true,
              planText: 'Verify $250 Whish transfer to Karim tomorrow morning',
              notes: 'Scan: Whish receipt #WH-8841 — $250.00 to Karim',
              extracted: {
                kind: 'receipt',
                amount: '$250',
                counterparty: 'Karim',
                dateHint: 'tomorrow morning',
                confidence: 'high'
              }
            };
          }
          const origin = req.headers.Origin || req.headers.origin || base;
          await S('Fetch.fulfillRequest', {
            requestId: msg.params.requestId,
            responseCode: 200,
            responseHeaders: [
              { name: 'Content-Type', value: 'application/json' },
              { name: 'Access-Control-Allow-Origin', value: origin },
              { name: 'Access-Control-Allow-Headers', value: 'Content-Type, Authorization' },
              { name: 'Access-Control-Allow-Methods', value: 'POST, OPTIONS' }
            ],
            body: Buffer.from(JSON.stringify(payload)).toString('base64')
          }).catch(() => {});
        }
      });

      await S('Runtime.enable');
      await S('Page.enable');
      await S('Fetch.enable', { patterns: [{ urlPattern: 'https://*' }] });
      await S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: mobile ? 2 : 1, mobile: Boolean(mobile) });
      await S('Page.addScriptToEvaluateOnNewDocument', {
        source: `window.__PLANNER_HEADLESS_TEST = true; window.__PLANNER_ALLOW_PAIR_MOCK_FETCH = true; ${seedScript}`
      });

      const ev = async (expr) => {
        const r = await S('Runtime.evaluate', { expression: expr, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) {
          throw new Error(`${name}: eval failed: ${r.exceptionDetails.exception?.description || r.exceptionDetails.text}`);
        }
        return r.result.value;
      };
      const waitFor = async (expr, label, timeoutMs = 10000) => {
        const t0 = Date.now();
        while (Date.now() - t0 < timeoutMs) {
          try {
            if (await ev(expr)) return;
          } catch {}
          await sleep(100);
        }
        throw new Error(`${name}: timed out waiting for ${label}`);
      };

      await S('Page.navigate', { url: `${base}/${url}` });
      await waitFor('document.readyState === "complete" && !!document.getElementById("view-planning")', 'page boot');
      await sleep(500);

      try {
        await fn({ S, ev, waitFor, relayCalls });
        const realErrors = consoleErrors.filter((e) => !/Failed to load resource|net::ERR_|favicon/i.test(e));
        assert.deepStrictEqual(realErrors, [], `${name}: unexpected console errors`);
        assert.deepStrictEqual(exceptions, [], `${name}: uncaught exceptions`);
        console.log(`[PASS] ${name}`);
      } finally {
        await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
      }
    }

    const seedLedger = `(() => {
      if (localStorage.getItem('theo_command_state_v1')) return;
      localStorage.setItem('theo_cmd_store_key_v1', '${STORE_KEY}');
      const d = new Date();
      const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      localStorage.setItem('theo_command_state_v1', JSON.stringify({
        reminders: [
          { id: 't_1', title: 'Review WTC production sheet', category: 'work', buId: 'manufacturing', planDate: today, daySlot: 'morning', estMin: 30, priority: 'p1', createdAt: 10, updatedAt: 10 },
          { id: 't_2', title: 'Call auditor for VAT file', category: 'people', buId: 'holding', planDate: today, daySlot: 'afternoon', estMin: 20, priority: 'p2', createdAt: 11, updatedAt: 11 },
          { id: 'old_ready_1', title: 'Verify mature Whish transfer', category: 'verify', kind: 'wait', buId: 'holding', planDate: '2026-10-28', daySlot: 'morning', hasAlarm: true, dueAt: Date.now() - 60000, matureAt: Date.now() - 60000, estMin: 15, createdAt: 7, updatedAt: 7 },
          { id: 'old_1', title: 'Old October check', category: 'work', planDate: '2026-10-28', daySlot: 'morning', estMin: 20, createdAt: 5, updatedAt: 5 },
          { id: 'old_2', title: 'Old November check', category: 'work', planDate: '2026-11-12', daySlot: 'morning', estMin: 20, createdAt: 6, updatedAt: 6 }
        ],
        deletedIds: [],
        dailyScores: {},
        teamRoster: [{ id: 'tm_1', name: 'Karim', role: 'Plant Manager', bu: 'manufacturing', phone: '' }],
        updatedAt: Date.now()
      }));
    })()`;

    // Scenario 1: Desktop 1280x800 Day Architect, Carried-Over Triage, Multi-Plan, Break Down AI & Text Setup
    await scenario('Desktop 1280x800: Day Architect, Carried-Over Triage, Multi-Plan & Text Setup', { width: 1280, height: 800, mobile: false, seedScript: seedLedger }, async (t) => {
      const initCheck = await t.ev(`(() => ({
        dayBtn: document.querySelector('[data-planning-mode="day"] .pl-tab-n')?.textContent?.trim(),
        carriedText: document.querySelector('#pl-earlier')?.textContent?.trim(),
        inReadyCard: !!Array.from(document.querySelectorAll('#pl-ready')).find(el => /ready to verify/i.test(el.textContent) && el.textContent.includes('Verify mature Whish transfer')),
        inCarriedCard: !!document.querySelector('#pl-earlier')?.textContent?.includes('Verify mature Whish transfer'),
        titlesInPlan: document.querySelectorAll('#view-planning [title], #capture-bar-wrap [title]').length,
        scrollW: document.documentElement.scrollWidth,
        vw: window.innerWidth
      }))()`);
      assert.ok(initCheck.dayBtn === '3', `Today + ready hold must show 3 items (got ${initCheck.dayBtn})`);
      assert.ok(/2 earlier plans/i.test(initCheck.carriedText), `Carried-over triage must exclude matured holds and show 2 items (got ${initCheck.carriedText})`);
      assert.ok(initCheck.inReadyCard && !initCheck.inCarriedCard, 'Matured prior-day hold must render in Ready to Verify, not Carried Over');
      assert.strictEqual(initCheck.titlesInPlan, 0, 'zero native [title] tooltips in capture bar and #view-planning');
      assert.ok(initCheck.scrollW <= initCheck.vw, `desktop scrollWidth ${initCheck.scrollW} > ${initCheck.vw}`);

      // Park Stale (>7d) then Undo Triage
      await t.ev(`document.querySelector('#pl-earlier [data-act="open-earlier-review"]').click()`);
      await t.ev(`document.querySelector('#sheet-body [data-act="preview-park-stale"]').click()`);
      assert.ok(await t.ev(`['Old October check', 'Old November check'].every(title => document.querySelector('#sheet-body').textContent.includes(title))`), 'preview names the stale items');
      assert.ok(await t.ev(`!!document.querySelector('#pl-earlier')`), 'preview must leave backlog intact');
      await t.ev(`document.querySelector('#sheet-body [data-act="apply-bulk-preview"]').click()`);
      await t.waitFor(`!document.querySelector('#pl-earlier') && !!document.querySelector('[data-act="undo-bulk-triage"]')`, 'park stale');
      await t.ev(`document.querySelector('[data-act="undo-bulk-triage"]').click()`);
      await t.waitFor(`!!document.querySelector('#pl-earlier')`, 'undo triage restore');

      // Multi-item natural capture
      await t.ev(`(() => {
        const ta = document.getElementById('capture-input');
        ta.value = 'pay wtc cement $1,800 tomorrow morning, tell karim check mixer 4 today afternoon, dinner with family tonight';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await t.waitFor(`document.querySelectorAll('.adv-multi-row').length === 3`, '3 multi-item preview rows');
      assert.strictEqual(await t.ev(`document.getElementById('capture-submit-btn').textContent.trim()`), 'Plan All 3');
      await t.ev(`document.getElementById('capture-form').requestSubmit()`);
      await t.waitFor(`document.getElementById('live-advisor-drawer').hidden === true`, 'multi-plan submit reset');

      const afterMulti = await t.ev(`(() => {
        const st = JSON.parse(localStorage.getItem('theo_command_state_v1'));
        return st.reminders.map(r => ({ title: r.title, buId: r.buId, daySlot: r.daySlot, assigneeName: r.assigneeName, amount: r.amount }));
      })()`);
      assert.ok(afterMulti.some((x) => x.amount === 1800 && x.buId === 'manufacturing'), 'cement payment stored with $1800 & manufacturing');
      assert.ok(afterMulti.some((x) => x.assigneeName === 'Karim' && x.daySlot === 'afternoon'), 'Karim delegation slotted in afternoon');
      assert.ok(afterMulti.some((x) => /dinner with family/i.test(x.title) && x.daySlot === 'evening'), 'dinner slotted in evening');

      // Single-item Break Down via mocked Workers AI
      await t.ev(`(() => {
        const ta = document.getElementById('capture-input');
        ta.value = 'Prepare Blanca winter seasonal readiness across kitchens';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await t.waitFor(`!document.getElementById('btn-ai-decompose').hidden`, 'Break Down button visible');
      await t.ev(`document.getElementById('btn-ai-decompose').click()`);
      await t.waitFor(`document.querySelectorAll('.adv-step-pill').length >= 2`, 'AI decomposed steps preview');
      assert.ok(t.relayCalls.some((c) => c.op === 'smart_plan'), 'Break Down invoked /store op: smart_plan');

      // Clear prior Break Down draft before Voice Mic test
      await t.ev(`(() => {
        const ta = document.getElementById('capture-input');
        ta.value = '';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await t.waitFor(`document.getElementById('live-advisor-drawer').hidden === true`, 'reset capture input before mic test');

      // Voice Mic (MediaRecorder start/cancel + start/stop) + Audio file upload transcription + Voice: notes preservation
      await t.ev(`(() => {
        window.__recStoppedCalls = 0;
        const fakeTrack = { stop() {}, addEventListener() {} };
        Object.defineProperty(navigator, 'mediaDevices', {
          configurable: true,
          value: { getUserMedia: async () => ({ getTracks: () => [fakeTrack] }) }
        });
        window.MediaRecorder = class FakeMediaRecorder {
          constructor(stream, opts = {}) {
            this.mimeType = opts.mimeType || 'audio/mp4';
            this.state = 'inactive';
            this._listeners = {};
          }
          static isTypeSupported() { return true; }
          addEventListener(ev, fn) { (this._listeners[ev] ||= []).push(fn); }
          start() { this.state = 'recording'; }
          stop() {
            this.state = 'inactive';
            window.__recStoppedCalls += 1;
            const blob = new Blob([new Uint8Array(512).fill(0x42)], { type: this.mimeType });
            for (const fn of (this._listeners.dataavailable || [])) fn({ data: blob });
            for (const fn of (this._listeners.stop || [])) fn();
          }
        };
      })()`);
      await t.ev(`document.getElementById('btn-voice-capture').click()`);
      await t.waitFor(`document.getElementById('btn-voice-capture').classList.contains('is-recording') && !document.getElementById('btn-voice-cancel').hidden`, 'mic recording active');
      await t.ev(`document.getElementById('btn-voice-cancel').click()`);
      await t.waitFor(`!document.getElementById('btn-voice-capture').classList.contains('is-recording') && document.getElementById('btn-voice-cancel').hidden`, 'mic recording cancelled');
      assert.strictEqual(await t.ev(`document.getElementById('capture-input').value`), '', 'cancelled mic recording must leave capture input empty');

      // Now test start -> stop -> transcribe_voice
      await t.ev(`document.getElementById('btn-voice-capture').click()`);
      await t.waitFor(`document.getElementById('btn-voice-capture').classList.contains('is-recording')`, 'mic recording active for stop');
      await t.ev(`document.getElementById('btn-voice-capture').click()`);
      await t.waitFor(`document.getElementById('capture-input').value.includes('filter press') && document.querySelectorAll('.adv-multi-row').length === 2`, 'mic stop transcription populated multi-item advisor');
      // Clear composer to verify clearing resets draft and then test audio file upload path too
      await t.ev(`(() => {
        const ta = document.getElementById('capture-input');
        ta.value = '';
        ta.dispatchEvent(new Event('input', { bubbles: true }));
      })()`);
      await t.waitFor(`document.getElementById('live-advisor-drawer').hidden === true`, 'cleared voice draft');

      await t.ev(`(() => {
        const inp = document.getElementById('capture-audio-file');
        const dt = new DataTransfer();
        const bytes = new Uint8Array(512).fill(0x41);
        dt.items.add(new File([bytes], 'note.m4a', { type: 'audio/mp4' }));
        inp.files = dt.files;
        inp.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await t.waitFor(`document.getElementById('capture-input').value.includes('filter press') && document.querySelectorAll('.adv-multi-row').length === 2`, 'audio file transcription populated multi-item advisor');
      assert.ok(t.relayCalls.some((c) => c.op === 'transcribe_voice'), 'audio upload invoked /store op: transcribe_voice');
      await t.ev(`document.getElementById('capture-form').requestSubmit()`);
      await t.waitFor(`document.getElementById('live-advisor-drawer').hidden === true`, 'voice plan submit reset');
      const voiceSaved = await t.ev(`(() => {
        const st = JSON.parse(localStorage.getItem('theo_command_state_v1'));
        return st.reminders.filter(r => r.notes && r.notes.includes('Voice: Tell Karim check WTC filter press'));
      })()`);
      assert.ok(voiceSaved.length >= 2, 'Voice transcript preserved in notes on multi-item voice submission');

      // Voice / Siri setup sheet + token minting + external-origin Voice & Text shortcut drawer
      await t.ev(`document.getElementById('btn-open-text-setup').click()`);
      await t.waitFor(`!document.getElementById('sheet-backdrop').hidden && !!document.getElementById('btn-mint-ingest-token') && !!document.getElementById('btn-import-audio-note')`, 'Voice/Siri setup opened');
      await t.ev(`document.getElementById('btn-mint-ingest-token').click()`);
      await t.waitFor(`document.querySelector('.text-token-box')?.textContent?.startsWith('pln_ing_')`, 'scoped token displayed');
      await t.ev(`document.querySelector('[data-text-act="toggle-shortcut-drawer"]').click()`);
      await t.waitFor(`!!document.getElementById('lnk-download-text-shortcut') && !!document.getElementById('lnk-download-voice-shortcut')`, 'external Voice & Text shortcut drawer open');
      const shortcutMeta = await t.ev(`(() => {
        const lnk = document.getElementById('lnk-download-text-shortcut');
        const vLnk = document.getElementById('lnk-download-voice-shortcut');
        const sameOrigLinks = Array.from(document.querySelectorAll('a[href$=".shortcut"]')).filter(a => !a.href.startsWith('https://theo.husseinbdeir.workers.dev/assets/'));
        return {
          href: lnk?.getAttribute('href'),
          vHref: vLnk?.getAttribute('href'),
          target: lnk?.getAttribute('target'),
          vTarget: vLnk?.getAttribute('target'),
          rel: lnk?.getAttribute('rel'),
          sameOrigCount: sameOrigLinks.length,
          hasMicBtn: !!document.getElementById('btn-voice-capture')
        };
      })()`);
      assert.ok(shortcutMeta.hasMicBtn, 'composer mic button present');
      assert.strictEqual(shortcutMeta.href, 'https://theo.husseinbdeir.workers.dev/assets/Text-to-Plan.shortcut', 'text installer link must point to Cloudflare external origin');
      assert.strictEqual(shortcutMeta.vHref, 'https://theo.husseinbdeir.workers.dev/assets/Voice-to-Plan.shortcut', 'voice installer link must point to Cloudflare external origin');
      assert.strictEqual(shortcutMeta.sameOrigCount, 0, 'zero foreground same-origin .shortcut links');
      await t.ev(`document.querySelector('[data-text-act="close-shortcut-drawer"]').click()`);
      await t.ev(`document.getElementById('sheet-close-btn').click()`);

      // Switch lenses Week -> Domains -> Day
      await t.ev(`document.querySelector('[data-planning-mode="week"]').click()`);
      await t.waitFor(`new Set([...document.querySelectorAll('.pl-week-day')].map(d => d.dataset.planDate)).size === 7 && document.querySelectorAll('.pl-week-day[aria-selected="true"]').length === 1`, 'Week shows seven unique days with one selected');
      await t.ev(`document.querySelector('[data-planning-mode="domains"]').click()`);
      await t.waitFor(`document.querySelectorAll('.bu-plan-card').length >= 1`, 'Domains cards');
      await t.ev(`document.querySelector('[data-planning-mode="day"]').click()`);
    });

    await scenario('Phone: person picker leaves a draft and inline capture rejects impossible dates',
      {width: 390, height: 844, mobile: true, seedScript: seedLedger}, async ({ ev, waitFor }) => {
        const ids = () => ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.map(r => r.id).sort()`);
        const before = await ids();
        await ev(`(() => {
          const input = document.getElementById('capture-input');
          input.value = 'Review report';
          input.dispatchEvent(new Event('input', { bubbles: true }));
        })()`);
        await waitFor(`!!document.querySelector('[data-pick-draft-person]')`, 'person picker');
        await ev(`document.querySelector('[data-pick-draft-person]').click()`);
        await waitFor(`!!document.querySelector('[data-pick-member]')`, 'roster');
        await ev(`document.querySelector('[data-pick-member]').click()`);
        await waitFor(`document.activeElement.id === 'capture-input' && document.getElementById('sheet-backdrop').hidden`, 'focus returned to draft');
        assert.equal(await ev(`document.getElementById('capture-input').value`), 'Review report');
        assert.deepStrictEqual(await ids(), before, 'choosing a person must not save or assign a task');
        await ev(`document.querySelector('[data-clear-capture-draft]').click()`);
        await ev(`document.querySelector('[data-toggle-slot-add=morning]').click()`);
        await ev(`(() => {
          const form = document.querySelector('[data-inline-slot-form=morning]');
          form.querySelector('input').value = 'pay supplier 31/02';
          form.requestSubmit();
        })()`);
        await sleep(350);
        assert.deepStrictEqual(await ids(), before, 'inline forms must reject impossible dates');
      });

    // Synthetic staff links only. Stub clipboard and external handoffs before the app boots.
    const seedHandoff = seedLedger + `;(() => {
      const key = 'theo_command_state_v1';
      const ledger = JSON.parse(localStorage.getItem(key));
      const r = ledger.reminders.find(r => r.id === 't_1');
      Object.assign(r, {
        isDelegated: true, assigneeName: 'Karim', assigneeId: 'tm_1',
        staffNote: 'Note for the first owner', delegationStatus: 'blocked', taskToken: 'previous-test-link'
      });
      ledger.teamRoster.push({id:'tm_2',name:'Rita',role:'Coordinator',bu:'holding',phone:''});
      localStorage.setItem(key,JSON.stringify(ledger));
      window.handoffs = [];
      window.ownerWarnings = [];
      window.confirm = msg => { window.ownerWarnings.push(msg); return Boolean(window.changeOwner); };
      window.open = () => { window.handoffs.push('opened'); return null; };
      Object.defineProperty(navigator, 'clipboard', {value: {writeText: async value => {
        if (!window.canCopy) throw new DOMException('Clipboard denied in test', 'NotAllowedError');
        window.handoffs.push(value);
      }}});
    })()`;

    await scenario('Reassigning a task resets the staff link and preserves explicit confirmation on copy',
      {width: 320, height: 680, mobile: true, seedScript: seedHandoff}, async ({ ev, waitFor }) => {
        const item = () => ev("JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.find(r=>r.id==='t_1')");
        const click = async (sel) => {
          const el = `[...document.querySelectorAll(${JSON.stringify(sel)})].find(n => n.offsetWidth && !n.disabled)`;
          await waitFor(`!!${el}`, sel, 2500);
          await ev(`${el}.click()`);
          await sleep(180);
        };
        const edit = async (person) => {
          await click('[data-tab=tasks]');
          await click('#view-tasks [data-act=open-workbench][data-id=t_1]');
          await ev(`document.querySelector('#wb-assignee').value = ${JSON.stringify(person)}`);
          await click('[data-wb-submit=save]');
        };
        const original = await item();
        await edit('Rita');
        assert.deepStrictEqual(await item(), original, 'cancelling a change of owner must preserve the complete task');
        const warning = await ev("window.ownerWarnings[0] || ''");
        for (const term of ['Karim', 'Rita', 'note', 'link']) assert.ok(warning.toLowerCase().includes(term.toLowerCase()), warning);
        await ev('window.changeOwner = true');
        if (await ev("document.getElementById('sheet-backdrop').hidden")) await edit('Rita');
        else await click('[data-wb-submit=save]');
        const fresh = await item();
        assert.equal(fresh.assigneeName, 'Rita');
        assert.notEqual(fresh.assigneeId, 'tm_1');
        assert.ok(!fresh.staffNote && fresh.delegationStatus === 'assigned');
        assert.ok(!fresh.taskToken, 'internal assignment should have no live staff link');
        await click('[data-tab=delegated]');
        await click('#view-delegated [data-act=dl-share][data-id=t_1]');
        await click('#sheet-body [data-act=copy-link]');
        assert.deepStrictEqual(await ev('window.handoffs'), []);
        assert.ok(!(await item()).taskToken, 'denied copy should not activate a staff link');
        const msg = await ev("document.getElementById('sheet-body').innerText");
        assert.match(msg, /unable|couldn.t|failed|denied|not copied|not copy|unavailable|blocked/i, 'report a failed clipboard attempt');
        await ev('window.canCopy = true');
        await click('#sheet-body [data-act=copy-link]');
        const links = await ev('window.handoffs');
        assert.equal(links.length, 1);
        const copy = await item();
        assert.equal(copy.delegationStatus, 'assigned', 'copying a link is not proof of sending');
        assert.ok(copy.taskToken && copy.taskToken !== 'previous-test-link');
        assert.equal(new URL(links[0]).searchParams.get('token'), copy.taskToken);
        await sleep(1600);
        await click('#sheet-body [data-act=share-sent]');
        assert.equal((await item()).delegationStatus, 'sent');
        await edit('');
        const cleared = await item();
        assert.ok(!cleared.assigneeName && !cleared.assigneeId && !cleared.isDelegated && !cleared.taskToken);
        assert.doesNotMatch([cleared.subTag, cleared.subGroup].join(' '), /Rita|Karim/);
        assert.equal(await ev('window.ownerWarnings.length'), 3, 'removing a shared assignment also requires confirmation');
        assert.equal(await ev('window.handoffs.length'), 1);
      });

    await scenario('Phone Back closes a task sheet without saving edits or losing focus',
      {width: 390, height: 844, mobile: true, seedScript: seedLedger}, async ({ ev, waitFor, S }) => {
        const before = await S('Page.getNavigationHistory');
        const launch = `document.querySelector('#view-planning [data-act="open-workbench"][data-id=t_1]')`;
        await ev(`${launch}.focus(); ${launch}.click()`);
        await waitFor("!!document.getElementById('wb-assignee') && !document.getElementById('sheet-backdrop').hidden", 'editor');
        await ev("document.getElementById('wb-assignee').value = 'Uncommitted draft'");
        const opened = await S('Page.getNavigationHistory');
        assert.equal(opened.currentIndex, before.currentIndex + 1);
        await S('Page.navigateToHistoryEntry', {entryId: before.entries[before.currentIndex].id});
        await waitFor(`document.getElementById('sheet-backdrop').hidden && document.activeElement === ${launch}`, 'Back returns focus to the task');
        assert.ok(!await ev("JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.find(r=>r.id==='t_1').assigneeName"));
        await ev(`${launch}.click()`);
        await waitFor("!document.getElementById('sheet-backdrop').hidden", 'reopened editor');
        await ev("document.getElementById('sheet-close-btn').click()");
        await waitFor("document.getElementById('sheet-backdrop').hidden && !history.state?.plannerSheet", 'close consumes only the sheet entry');
        assert.equal((await S('Page.getNavigationHistory')).currentIndex, before.currentIndex);
      });

    // Scenario 2: Mobile 390x844 + ?ingest= URL share capture
    await scenario(
      'Mobile 390x844: ?ingest= private draft, explicit save & responsive geometry',
      {
        width: 390,
        height: 844,
        mobile: true,
        url: '?ingest=' + encodeURIComponent('check blanca cabana maintenance tomorrow morning'),
        seedScript: seedLedger
      },
      async (t) => {
        await t.waitFor(`window.location.search === '' && window.location.hash === ''`, 'private share removed from URL');
        const original = 'check blanca cabana maintenance tomorrow morning';
        const edited = original.replace('maintenance', 'roof maintenance');
        const savedIds = () => t.ev(`JSON.parse(localStorage.theo_command_state_v1).reminders.map(r => r.id).sort()`);
        const initialIds = ['old_1', 'old_2', 'old_ready_1', 't_1', 't_2'];
        assert.deepStrictEqual(await savedIds(), initialIds, 'opening an ingest link must not create a plan');
        const draft = await t.ev(`(() => {
          const inp = document.getElementById('capture-input');
          const text = inp.value;
          if (inp.disabled || inp.readOnly || !inp.getClientRects().length) throw Error('shared draft is not editable');
          inp.focus();
          inp.value = ${JSON.stringify(edited)};
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          return text;
        })()`);
        assert.strictEqual(draft, original, 'exact shared text must open in the capture input');
        assert.deepStrictEqual(await savedIds(), initialIds, 'editing the draft must not save it');
        assert.ok(!t.relayCalls.some(c => /cabana/i.test(JSON.stringify(c.body))), 'private draft leaked to relay');
        await t.ev(`document.getElementById('capture-submit-btn').click()`);
        await t.waitFor(`JSON.parse(localStorage.theo_command_state_v1).reminders.length === 6`, 'explicit Add creates one plan');
        const ids = await savedIds();
        assert.deepStrictEqual(ids.filter(id => initialIds.includes(id)), initialIds, 'save preserved original plans');
        const mob = await t.ev(`(() => {
          const inp = document.getElementById('capture-input');
          const st = JSON.parse(localStorage.getItem('theo_command_state_v1'));
          return {
            scrollW: document.documentElement.scrollWidth,
            vw: window.innerWidth,
            capFont: parseFloat(getComputedStyle(inp).fontSize),
            titlesInPlan: document.querySelectorAll('#view-planning [title], #capture-bar-wrap [title]').length,
            hasCabana: st.reminders.some(r => /cabana/i.test(r.title) && /roof/i.test(r.title) && r.buId === 'hospitality' && r.daySlot === 'morning')
          };
        })()`);
        assert.ok(mob.hasCabana, 'explicit save uses the edited share with hospitality + morning');
        assert.ok(mob.scrollW <= mob.vw, `mobile scrollWidth ${mob.scrollW} > ${mob.vw}`);
        assert.ok(mob.capFont >= 16, `mobile capture textarea font must be >= 16px (got ${mob.capFont})`);
        assert.strictEqual(mob.titlesInPlan, 0, 'zero native [title] tooltips on mobile');

        // Verify mobile 390x844 geometry while composer mic recording pill + cancel button are active
        await t.ev(`(() => {
          const fakeTrack = { stop() {}, addEventListener() {} };
          Object.defineProperty(navigator, 'mediaDevices', {
            configurable: true,
            value: { getUserMedia: async () => ({ getTracks: () => [fakeTrack] }) }
          });
          window.MediaRecorder = class FakeMobRecorder {
            static isTypeSupported() { return true; }
            addEventListener() {}
            start() {}
            stop() {}
          };
          document.getElementById('btn-voice-capture').click();
        })()`);
        await t.waitFor(`document.getElementById('btn-voice-capture').classList.contains('is-recording') && !document.getElementById('btn-voice-cancel').hidden`, 'mobile recording active');
        const mobRec = await t.ev(`({ scrollW: document.documentElement.scrollWidth, vw: window.innerWidth })`);
        assert.ok(mobRec.scrollW <= mobRec.vw, `mobile recording scrollWidth ${mobRec.scrollW} > ${mobRec.vw}`);
      }
    );

    // Evening Close owns the previous date before Fajr. Set local evening
    // before seeding dates. verify_planner_daily covers the midnight rollover.
    const eveningClock = `(() => {
      const evening = new Date(2026, 11, 19, 20, 0, 0, 0).getTime();
      window.Date = class extends Date {
        constructor(...args) { super(...(args.length ? args : [evening])); }
        static now() { return evening; }
      };
    })();`;

    // Scenario 3: Landscape 844x390 geometry
    await scenario('Landscape phone 844x390: zero overflow', { width: 844, height: 390, mobile: true, seedScript: eveningClock + seedLedger }, async (t) => {
      const land = await t.ev(`({ scrollW: document.documentElement.scrollWidth, vw: window.innerWidth })`);
      assert.ok(land.scrollW <= land.vw, `landscape scrollWidth ${land.scrollW} > ${land.vw}`);
      const action = await t.ev(`(() => {
        const b = document.querySelector('#view-planning .pl-verify-btn').getBoundingClientRect();
        const dock = document.querySelector('#cmd-bottom-dock');
        return { top: b.top, bottom: b.bottom, limit: dock?.offsetHeight ? dock.getBoundingClientRect().top : innerHeight };
      })()`);
      assert.ok(action.top >= 0 && action.bottom <= action.limit, 'first Verify button must fit above the dock ' + JSON.stringify(action));

      await t.ev(`document.querySelector('[data-open-evening-close="1"]')?.click()`);
      await t.waitFor(`!document.getElementById('sheet-backdrop').hidden && !!document.querySelector('.ec-schedule-bar')`, 'landscape evening close open');
      const landEc = await t.ev(`({ scrollW: document.documentElement.scrollWidth, vw: window.innerWidth })`);
      assert.ok(landEc.scrollW <= landEc.vw, `landscape evening close scrollWidth ${landEc.scrollW} > ${landEc.vw}`);
    });

    // Scenario 4: Multimodal Receipt/Screenshot Scan (v39) & Shortcut Link on Desktop 1280x800
    await scenario(
      'Desktop 1280x800: v39 Screenshot Scan Review Banner & Shortcut Link',
      { width: 1280, height: 800, mobile: false, seedScript: seedLedger },
      async (t) => {
        const hasScanBtn = await t.ev(`Boolean(document.getElementById('btn-image-capture') && document.getElementById('capture-image-file'))`);
        assert.ok(hasScanBtn, '#btn-image-capture and #capture-image-file missing');

        const beforeCount = await t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.length`);

        await t.ev(`(async () => {
          const c = document.createElement('canvas');
          c.width = 200;
          c.height = 80;
          const ctx = c.getContext('2d');
          ctx.fillStyle = '#ffffff';
          ctx.fillRect(0, 0, 200, 80);
          ctx.fillStyle = '#111111';
          ctx.font = 'bold 16px sans-serif';
          ctx.fillText('WHISH $250 KARIM', 12, 46);
          const blob = await new Promise((res) => c.toBlob(res, 'image/jpeg', 0.9));
          const file = new File([blob], 'whish-receipt.jpg', { type: 'image/jpeg' });
          const dt = new DataTransfer();
          dt.items.add(file);
          const inp = document.getElementById('capture-image-file');
          Object.defineProperty(inp, 'files', { value: dt.files, configurable: true });
          inp.dispatchEvent(new Event('change', { bubbles: true }));
        })()`);

        await t.waitFor(`Boolean(document.getElementById('scan-review-banner')) && document.getElementById('capture-input').value.includes('$250')`, 'scan review banner populated');
        const scanBannerInfo = await t.ev(`({
          bannerText: document.getElementById('scan-review-banner')?.innerText || '',
          inputVal: document.getElementById('capture-input')?.value || '',
          count: JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.length,
          scrollW: document.documentElement.scrollWidth,
          vw: window.innerWidth
        })`);
        assert.ok(scanBannerInfo.bannerText.includes('$250') && scanBannerInfo.bannerText.includes('Karim'), 'scan banner missing $250 / Karim preview');
        assert.strictEqual(scanBannerInfo.count, beforeCount, 'scan_image must NOT auto-commit before human confirmation');
        assert.ok(scanBannerInfo.scrollW <= scanBannerInfo.vw, `desktop scan banner scrollWidth ${scanBannerInfo.scrollW} > ${scanBannerInfo.vw}`);

        await t.ev(`document.getElementById('capture-form').dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }))`);
        await t.waitFor(`JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.length > ${beforeCount}`, 'confirmed scan task saved');
        const savedScan = await t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders.find((r) => r.source === 'image_ingest')`);
        assert.ok(savedScan && String(savedScan.notes || '').includes('Scan: Whish receipt #WH-8841'), 'saved scan item missing source=image_ingest or Scan: notes');

        await t.ev(`document.getElementById('btn-open-text-setup')?.click()`);
        await t.waitFor(`!document.getElementById('sheet-backdrop').hidden && Boolean(document.getElementById('btn-import-image-scan'))`, 'voice & scan setup sheet open');
        await t.ev(`document.querySelector('[data-text-act="toggle-shortcut-drawer"]')?.click()`);
        await t.waitFor(`Boolean(document.getElementById('lnk-download-screenshot-shortcut'))`, 'shortcut installers drawer open');
        const shortcutInfo = await t.ev(`(() => {
          const links = Array.from(document.querySelectorAll('#sheet-body a[href*="Screenshot-to-Plan.shortcut"]'));
          return links.map((a) => ({ href: a.href, target: a.target, rel: a.rel }));
        })()`);
        assert.ok(
          shortcutInfo.some(
            (l) =>
              l.href === 'https://theo.husseinbdeir.workers.dev/assets/Screenshot-to-Plan.shortcut' &&
              l.target === '_blank' &&
              l.rel.includes('external')
          ),
          'Screenshot-to-Plan.shortcut external link missing or malformed'
        );
      }
    );

    const timedClose = eveningClock + seedLedger + `;(() => {
      const key = 'theo_command_state_v1';
      const st = JSON.parse(localStorage.getItem(key));
      st.reminders.forEach((r, i) => {
        if (i < 2) Object.assign(r, { hasAlarm: true, dueAt: new Date().setHours(13+i, 25, 0, 0) });
      });
      const matured = st.reminders.find(r => r.id === 'old_ready_1');
      matured.planDate = st.reminders[0].planDate;
      const future = Date.now()+3600000;
      st.reminders.push({...matured, id: 'future_hold', dueAt: future, matureAt: future});
      st.reminders.push({...matured, id: 'legacy_timer', kind: 'task', category: 'shipping', matureAt: 0});
      st.reminders.push({...st.reminders[0], id: 'awaiting_review', assigneeName: 'Karim', isDelegated: true, delegationStatus: 'done'});
      localStorage.setItem(key, JSON.stringify(st));
    })()`;
    await scenario('Evening close protects holds, reschedules alarms and supports Undo',
      {width: 390, height: 844, mobile: true, url: '?tab=score&close=1', seedScript: timedClose}, async ({ev, waitFor}) => {
        const read = () => ev("JSON.parse(localStorage.getItem('theo_command_state_v1'))");
        const record = (st, id) => st.reminders.find(r => r.id === id);
        const click = async selector => {
          const el = 'document.querySelector(' + JSON.stringify(selector) + ')';
          await waitFor(el + '?.offsetWidth > 0', selector);
          await ev(el + '.click()');
        };
        await waitFor("!!document.querySelector('[data-ec-complete]')", 'evening close ready');
        const before = await read();
        const today = record(before, 't_1').planDate;
        const protectedPlans = ['old_ready_1', 'future_hold', 'legacy_timer', 'awaiting_review'];
        for (const hold of protectedPlans) {
          const canMove = await ev(`!!document.querySelector('[data-ec-pin-tmrw="${hold}"]:enabled, [data-ec-defer-week="${hold}"]:enabled')`);
          assert.equal(canMove, false, hold + ' must stay protected');
        }
        await click('[data-ec-pin-tmrw=t_1]');
        await click('[data-ec-defer-week=t_2]');
        assert.deepStrictEqual((await read()).reminders, before.reminders);
        await click('[data-ec-complete]');
        const after = await read();
        assert.ok(after.dailyScores[today].closedAt > 0);
        for (const [id, offset] of [['t_1', 1], ['t_2', 3]]) {
          const oldTime = record(before, id).dueAt;
          const expected = await ev(`(() => {const d = new Date(${oldTime});return d.setDate(d.getDate()+${offset});})()`);
          assert.equal(record(after, id).dueAt, expected, 'keep local alarm time on the new date');
        }
        for (const hold of protectedPlans) assert.deepStrictEqual(record(after, hold), record(before, hold));
        await click('#toast-stack [data-act=undo-bulk-triage]');
        const undone = await read();
        assert.equal(undone.dailyScores[today]?.closedAt || 0, before.dailyScores[today]?.closedAt || 0);
        for (const id of ['t_1', 't_2']) {
          for (const field of ['dueAt', 'planDate', 'hasAlarm']) assert.equal(record(undone, id)[field], record(before, id)[field]);
        }
      });

    // Scenario 5: Unified 60s Evening Close Sheet & ?tab=score&close=1 Deep Link (Desktop 1280x800 + Mobile 390x844)
    const runEveningCloseChecks = async (t, viewportLabel) => {
      await t.waitFor(`!document.getElementById('sheet-backdrop').hidden && Boolean(document.querySelector('.ec-schedule-bar'))`, `${viewportLabel} evening close open`);

      const initialOverflow = await t.ev(`({ scrollW: document.documentElement.scrollWidth, vw: window.innerWidth })`);
      assert.ok(initialOverflow.scrollW <= initialOverflow.vw, `${viewportLabel} evening close scrollWidth ${initialOverflow.scrollW} > ${initialOverflow.vw}`);

      await t.ev(`document.querySelector('[data-ec-mode="fixed"]')?.click()`);
      await t.waitFor(`Boolean(document.getElementById('ec-evening-hour-sel'))`, `${viewportLabel} fixed hour select rendered`);
      await t.ev(`(() => {
        const sel = document.getElementById('ec-evening-hour-sel');
        sel.value = '22';
        sel.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      let prefs = await t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).notifPrefs`);
      assert.strictEqual(prefs.eveningMode, 'fixed');
      assert.strictEqual(prefs.eveningHour, 22);
      assert.ok(Number(prefs.updatedAt) > 0, 'notifPrefs.updatedAt not bumped');

      await t.ev(`document.querySelector('[data-ec-mode="maghrib"]')?.click()`);
      await t.waitFor(`!document.getElementById('ec-evening-hour-sel')`, `${viewportLabel} switched back to maghrib mode`);
      prefs = await t.ev(`JSON.parse(localStorage.getItem('theo_command_state_v1')).notifPrefs`);
      assert.strictEqual(prefs.eveningMode, 'maghrib');

      await t.ev(`document.querySelector('[data-ec-habit="do:wake:full"]')?.click()`);
      await t.ev(`document.querySelector('[data-ec-habit="dont:series:slip"]')?.click()`);
      const ecTextAfterHabit = await t.ev(`document.getElementById('sheet-body').innerText`);
      assert.ok(ecTextAfterHabit.includes('50%'), `${viewportLabel} live 50% score after +10% -10% not updated`);

      // The choices are a preview. Check the three-outcome cap here and again after saving.
      const reminders = () => t.ev("JSON.parse(localStorage.getItem('theo_command_state_v1')).reminders");
      const beforePreview = await reminders();
      const pinIds = await t.ev(`Array.from(document.querySelectorAll('[data-ec-pin-tmrw]')).map((b) => ({ id: b.getAttribute('data-ec-pin-tmrw'), active: b.classList.contains('active') }))`);
      assert.ok(pinIds.length >= 4, `${viewportLabel} expected >=4 candidate rows for Top-3 cap test`);
      for (const p of pinIds) {
        await t.ev(`document.querySelector('[data-ec-pin-tmrw="' + ${JSON.stringify(p.id)} + '"]')?.click()`);
      }
      const previewIds = () => t.ev(`[...document.querySelectorAll('[data-ec-pin-tmrw][aria-pressed="true"]')].map(b => b.dataset.ecPinTmrw).sort()`);
      assert.deepStrictEqual(await previewIds(), pinIds.slice(0, 3).map(p => p.id).sort(), 'fourth choice must not displace a pin');
      assert.deepStrictEqual(await reminders(), beforePreview, 'Tomorrow preview changed the saved schedule');
      const deferId = pinIds[0].id;
      await t.ev(`document.querySelector('[data-ec-defer-week="' + ${JSON.stringify(deferId)} + '"]')?.click()`);
      const expectedIds = pinIds.slice(1, 3).map(p => p.id).sort();
      assert.deepStrictEqual(await previewIds(), expectedIds, 'Week must release one previewed pin');
      assert.deepStrictEqual(await reminders(), beforePreview, 'Week preview changed the saved schedule');

      await t.ev(`document.querySelector('[data-ec-complete="1"]')?.click()`);
      await t.waitFor(`document.getElementById('sheet-backdrop').hidden`, `${viewportLabel} evening close sheet closed`);
      const saved = await reminders();
      const deferredItem = saved.find(r => r.id === deferId);
      assert.strictEqual(deferredItem.horizon, 'week');
      assert.strictEqual(deferredItem.isFocusOutcome, false);
      const tomorrow = beforePreview.find(r => r.id === 'ec_1').planDate;
      assert.deepStrictEqual(saved.filter(r => r.isFocusOutcome && r.planDate === tomorrow).map(r => r.id).sort(), expectedIds);
      const closedAt = await t.ev(`(() => {
        const st = JSON.parse(localStorage.getItem('theo_command_state_v1'));
        const d = new Date();
        const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
        return Number(st.dailyScores?.[today]?.closedAt || 0);
      })()`);
      assert.ok(closedAt > 0, `${viewportLabel} dailyScores[today].closedAt not stamped`);
    };

    const seedEveningLedger = eveningClock + `(() => {
      if (localStorage.getItem('theo_command_state_v1')) return;
      localStorage.setItem('theo_cmd_store_key_v1', '${STORE_KEY}');
      const d = new Date();
      const today = d.getFullYear() + '-' + String(d.getMonth() + 1).padStart(2, '0') + '-' + String(d.getDate()).padStart(2, '0');
      const d2 = new Date(d.getTime() + 86400000);
      const tmrw = d2.getFullYear() + '-' + String(d2.getMonth() + 1).padStart(2, '0') + '-' + String(d2.getDate()).padStart(2, '0');
      localStorage.setItem('theo_command_state_v1', JSON.stringify({
        reminders: [
          // Regression: the completed branch used to call a missing date formatter.
          { id: 'ec_done', title: 'Receipt filed', category: 'work', planDate: today, completed: true, completedAt: Date.now(), createdAt: 1, updatedAt: Date.now() },
          { id: 'ec_1', title: 'Review WTC batch output', category: 'work', buId: 'manufacturing', planDate: tmrw, horizon: 'tomorrow', daySlot: 'morning', estMin: 30, createdAt: 10, updatedAt: 10 },
          { id: 'ec_2', title: 'Confirm Blanca cold room service', category: 'work', buId: 'hospitality', planDate: today, horizon: 'today', daySlot: 'afternoon', estMin: 20, createdAt: 11, updatedAt: 11 },
          { id: 'ec_3', title: 'Call auditor for VAT file', category: 'people', buId: 'holding', planDate: today, horizon: 'today', daySlot: 'morning', estMin: 20, createdAt: 12, updatedAt: 12 },
          { id: 'ec_4', title: 'Approve Shacman parts PO', category: 'verify', buId: 'trading', planDate: '2026-11-20', daySlot: 'morning', estMin: 15, createdAt: 13, updatedAt: 13 }
        ],
        deletedIds: [],
        dailyScores: {},
        teamRoster: [],
        updatedAt: Date.now()
      }));
    })()`;

    await scenario(
      'Mobile 390x844: Deep-link ?tab=score&close=1 Evening Close & zero overflow',
      { width: 390, height: 844, mobile: true, url: '?tab=score&close=1', seedScript: seedEveningLedger },
      async (t) => {
        await runEveningCloseChecks(t, 'mobile');
      }
    );

    await scenario(
      'Desktop 1280x800: Evening Close trigger & Top-3 outcomes',
      { width: 1280, height: 800, mobile: false, seedScript: seedEveningLedger },
      async (t) => {
        await t.ev(`document.querySelector('[data-open-evening-close="1"]')?.click()`);
        await runEveningCloseChecks(t, 'desktop');
      }
    );

    // Scenario 6: v40 Morning Brief Top Outcomes Lock-Screen Text & SW v40 Shell Check (no ?morning=1 modal sheet)
    const seedMorningBriefLedger = `(() => {
      const _OrigD = Date;
      const _mockMs = new _OrigD(2026, 11, 3, 8, 5, 0, 0).getTime();
      class MockMorningDate extends _OrigD {
        constructor(...args) {
          super(...(args.length ? args : [_mockMs]));
        }
        static now() {
          return _mockMs;
        }
      }
      window.Date = MockMorningDate;
      if (localStorage.getItem('theo_command_state_v1')) return;
      localStorage.setItem('theo_cmd_store_key_v1', '${STORE_KEY}');
      const morningIso = '2026-12-03';
      localStorage.setItem('theo_command_state_v1', JSON.stringify({
        reminders: [
          { id: 'mb_1', title: 'Approve WTC quarry dispatch', category: 'work', buId: 'manufacturing', planDate: morningIso, horizon: 'today', priority: 'p1', isFocusOutcome: true, daySlot: 'morning', estMin: 30, createdAt: 10, updatedAt: 10 },
          { id: 'mb_2', title: 'Confirm Blanca cold room', category: 'work', buId: 'hospitality', planDate: morningIso, horizon: 'today', priority: 'p2', isFocusOutcome: true, daySlot: 'afternoon', estMin: 20, createdAt: 11, updatedAt: 11 },
          { id: 'mb_3', title: 'Sign NSSF clearance', category: 'work', buId: 'holding', planDate: morningIso, horizon: 'today', priority: 'p2', isFocusOutcome: true, daySlot: 'morning', estMin: 15, createdAt: 12, updatedAt: 12 },
          { id: 'mb_4', title: 'Fourth low priority item', category: 'work', buId: 'trading', planDate: morningIso, horizon: 'today', priority: 'p3', isFocusOutcome: true, daySlot: 'afternoon', estMin: 15, createdAt: 99, updatedAt: 99 },
          { id: 'mb_hold', title: 'Verify Whish transfer', category: 'verify', kind: 'wait', buId: 'holding', planDate: morningIso, hasAlarm: true, dueAt: _mockMs - 60000, matureAt: _mockMs - 60000, estMin: 15, createdAt: 13, updatedAt: 13 },
          { id: 'mb_stale', title: 'Stale November leftover', category: 'work', planDate: '2026-11-20', horizon: 'today', priority: 'p1', isFocusOutcome: true, estMin: 20, createdAt: 14, updatedAt: 14 }
        ],
        deletedIds: [],
        dailyScores: {},
        teamRoster: [],
        notifPrefs: { enabled: true, score: true, morningHour: 8, eveningMode: 'maghrib', eveningMaghribOffsetMin: 30, eveningHour: 21 },
        updatedAt: _mockMs
      }));
    })()`;

    await scenario(
      'Desktop 1280x800: v40 Morning Brief Top Outcomes & SW v40',
      { width: 1280, height: 800, mobile: false, seedScript: seedMorningBriefLedger },
      async (t) => {
        await t.waitFor(
          `(JSON.parse(localStorage.getItem('theo_cmd_notif_inbox_v1') || '[]') || []).some((n) => n && n.tag === 'cmd-morning-2026-12-03')`,
          'v40 morning brief notification recorded'
        );
        const mCheck = await t.ev(`(() => {
          const notifs = JSON.parse(localStorage.getItem('theo_cmd_notif_inbox_v1') || '[]');
          const m = notifs.find((n) => n && n.tag === 'cmd-morning-2026-12-03');
          return {
            hasV45Script: Boolean(document.querySelector('script[src*="js/app.js?v=${SW_VER}"]')),
            sheetHidden: Boolean(document.getElementById('sheet-backdrop')?.hidden),
            notif: m || null
          };
        })()`);
        assert.strictEqual(mCheck.hasV45Script, true, `index.html must reference js/app.js?v=${SW_VER}`);
        assert.strictEqual(mCheck.sheetHidden, true, 'Morning brief must NOT open a ?morning=1 modal sheet');
        assert.ok(mCheck.notif, 'Morning brief notification missing');
        assert.strictEqual(mCheck.notif.url, './?tab=planning', 'Morning brief must deep-link to ./?tab=planning');
        assert.ok(mCheck.notif.body.startsWith('Top 3: ★ '), `Expected Top 3: ★ ..., got: ${mCheck.notif.body}`);
        assert.ok(mCheck.notif.body.includes('Approve WTC quarry dispatch') && mCheck.notif.body.includes('Confirm Blanca cold room') && mCheck.notif.body.includes('Sign NSSF clearance'));
        assert.strictEqual(mCheck.notif.body.includes('Fourth low priority item'), false, '4th p3 outcome must be capped out');
        assert.ok(mCheck.notif.body.includes(' · 1 Ready · Fajr '), `Expected 1 Ready and prayer times, got: ${mCheck.notif.body}`);
        assert.strictEqual(mCheck.notif.body.includes('Stale November leftover'), false, 'Stale carried-over item must be excluded from morning brief');
      }
    );
  } finally {
    // Let the isolated browser release its profile before Windows removes it.
    try { await Promise.race([cdp?.send('Browser.close'), sleep(1500)]); } catch {}
    try { cdp?.ws.close(); } catch {}
    if (proc && proc.exitCode === null) {
      await Promise.race([new Promise(resolve => proc.once('exit', resolve)), sleep(1500)]);
      if (proc.exitCode === null) { try { proc.kill(); } catch {} }
    }
    try { srv?.close(); } catch {}
    await sleep(300);
    try {
      if (userDataDir) fs.rmSync(userDataDir, { recursive: true, force: true, maxRetries: 8, retryDelay: 250 });
    } finally {
      try { lightSeat?.leaveSync(); } catch {}
    }
  }
}

async function main() {
  await runEngineUnitSuite();
  await runCdpUiSuite();
  console.log('verify_planner_architect: ALL ENGINE & CDP CHECKS PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exit(1);
});
