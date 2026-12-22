'use strict';

// Use the layout suite's light browser slot and throwaway profile. Each scenario
// gets a fresh storage partition. Only the local server can answer network calls.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const http = require('node:http');
const path = require('node:path');
const { execFileSync } = require('node:child_process');
const { APP_ROOT, launch, sleep, TIMEZONE, MIME, J } = require('./verify_planner_layout.cjs');
const { now, previous, ledger } = require('./verify_planner_installed_cases.cjs');
const A = 'a'.repeat(64), B = 'b'.repeat(64);
const STORE = 'theo_command_state_v1', KEY = 'theo_cmd_store_key_v1';
const old = new Map();
function asset(file, prior = false) {
  if (!prior) return fs.readFileSync(path.join(APP_ROOT, file));
  if (!old.has(file)) old.set(file, execFileSync('git', ['show', previous + ':' + file],
    { cwd: __dirname, windowsHide: true, maxBuffer: 8 * 1024 * 1024 }));
  return old.get(file);
}

async function until(fn, why, ms = 4500) {
  const start = Date.now();
  do {
    const v = await fn();
    if (v) return v;
    await sleep(35);
  } while (Date.now() - start < ms);
  throw Error('Timed out: ' + why);
}

// Merge partial patches by ID as the relay does. Record each request separately.
// Hold a response *after* committing its snapshot, or lose it altogether.
class Relay {
  constructor(initial) {
    this.calls = [];
    this.accounts = new Map([[A, structuredClone(initial)], [B, { reminders: [], deletedIds: [], updatedAt: now }]]);
    this.pair = A;
    this.revoked = false;
    this.hold = false;
    this.lose = false;
    this.pending = [];
  }
  get writes() { return this.calls.filter(c => c.patch?.personal_ledger); }
  get rows() { return this.accounts.get(A).reminders; }
  release() { this.pending.shift()?.(); }
  async answer(req, res, route) {
    const chunks = [];
    for await (const chunk of req) chunks.push(chunk);
    const body = JSON.parse(Buffer.concat(chunks).toString() || '{}');
    this.calls.push(body);
    const send = (obj, status = 200) => {
      res.writeHead(status, { 'Content-Type': 'application/json', 'Cache-Control': 'no-store' });
      res.end(J(obj));
    };
    if (route === '/pair/totp-claim' && body.code === '123456') return send({ ok: true, storeKey: this.pair });
    if (route !== '/store' || !this.accounts.has(body.key) || this.revoked)
      return send({ ok: false, code: 'browser_trust_revoked' }, 401);
    if (body.op === 'get_control') return send({ ok: true, serverTime: new Date(now).toISOString(),
      docs: { personal_ledger: this.accounts.get(body.key) } });
    if (body.op !== 'patch') return send({ ok: false, error: 'unexpected mock operation' }, 400);
    if (body.patch?.personal_ledger) {
      const patch = body.patch.personal_ledger, before = this.accounts.get(body.key);
      const next = { ...before, ...patch, dailyScores: { ...before.dailyScores, ...patch.dailyScores },
        deletedIds: [...new Set([...before.deletedIds, ...(patch.deletedIds || [])])] };
      for (const field of ['reminders', 'teamRoster']) {
        const rows = new Map((before[field] || []).map(r => [r.id, r]));
        for (const row of patch[field] || []) {
          if ((row.updatedAt || 0) >= (rows.get(row.id)?.updatedAt || 0)) rows.set(row.id, row);
        }
        for (const id of next.deletedIds) rows.delete(id);
        next[field] = [...rows.values()];
      }
      this.accounts.set(body.key, structuredClone(next));
      if (this.lose) return res.destroy();
      if (this.hold) await new Promise(resolve => this.pending.push(resolve));
    }
    send({ ok: true });
  }
}

async function server(env) {
  const srv = http.createServer((req, res) => {
    // A pending browser request can arrive after the listener has closed.
    const address = srv.address();
    if (!address || !req.url.startsWith('/') || req.headers.host !== '127.0.0.1:' + address.port || env.offline) return res.destroy();
    const url = new URL(req.url, 'http://' + req.headers.host);
    env.requests.push(req.method + ' ' + req.url);
    if (url.pathname.startsWith('/api/mock/')) {
      env.relay.answer(req, res, url.pathname.slice('/api/mock'.length)).catch(e => { env.errors.push(e.message); res.destroy(); });
      return;
    }
    const file = url.pathname.slice(1) || 'index.html';
    res.setHeader('Cache-Control', 'no-store');
    res.setHeader('Content-Security-Policy', "connect-src 'self'; font-src 'self' data:; form-action 'self'");
    if (file === 'fixture.html') {
      res.setHeader('Content-Type', 'text/html');
      return res.end('<!doctype html><title>Isolated setup</title>');
    }
    if (file === 'private.json' || file === 'api/probe') return res.end('fixture');
    if (req.method !== 'GET' || !/^(?:(?:js|css|assets)\/[\w/-]+|[\w-]+)\.(?:js|html|css|json|svg|png|woff2)$/.test(file) || (env.noFonts && file.endsWith('.woff2'))) {
      res.writeHead(404); return res.end();
    }
    try {
      let bytes = asset(file, env.prior);
      // Chromium skips the iPhone-only rules. Turn their guard on so their cascade can be measured here.
      if (env.iphone && file.endsWith('.css')) bytes = String(bytes)
        .replaceAll('(-webkit-touch-callout: none)', '(display: block)')
        .replaceAll('@media (display-mode: standalone)', '@media all')
        .replaceAll('(color: contrast-color(black))', env.iphone === 'legacy' ? '(display: invalid)' : '(display: block)');
      res.setHeader('Content-Type', MIME[path.extname(file)] || 'application/octet-stream');
      res.end(bytes);
    } catch {
      res.writeHead(404); res.end();
    }
  });
  srv.on('connect', (_, socket) => socket.destroy());
  await new Promise(resolve => srv.listen(0, '127.0.0.1', resolve));
  return { srv, port: srv.address().port };
}

// Installed-device simulation. All fetches have to go to our one loopback
// origin even when running the ordinary foreground sync path. Do not seed on
// restart, and never consult a real clipboard, push manager or permission.
function device(o) {
  if (location.origin !== o.base) return;
  const nativeFetch = window.fetch.bind(window);
  const outbound = [];
  window.fetch = (target, init) => {
    const u = new URL(target.url || target, location.href);
    if (u.origin === 'https://theo-edge-relay.husseinbdeir.workers.dev') {
      return nativeFetch('/api/mock' + u.pathname, init);
    }
    if (u.origin === location.origin) return nativeFetch(target, init);
    outbound.push('external fetch ' + u.origin);
    return Promise.reject(new TypeError('external request blocked'));
  };
  const mock = window.fixture = {
    outbound, permission: o.permission, asks: 0, notices: [], initial: location.href,
    visible: e => !!e && !!e.getClientRects().length && getComputedStyle(e).visibility !== 'hidden',
    find: s => Array.from(document.querySelectorAll(s)).find(mock.visible),
    text: s => mock.find(s)?.innerText || '',
    rows: () => JSON.parse(localStorage.getItem(o.store) || '{}').reminders || [],
    resume() { document.dispatchEvent(new Event('visibilitychange')); }
  };
  if (o.audit) {
    // Watch each painted frame during the account handoff, including a
    // transient disclosure before the first remote read completes.
    function inspect() {
      const paired = localStorage.getItem(o.key);
      if (paired === o.other && document.body &&
          /azure|Cobalt/i.test([document.body.innerText, mock.find('#capture-input')?.value].join(' '))) {
        outbound.push('account A exposed to B');
        return;
      }
      requestAnimationFrame(inspect);
    }
    requestAnimationFrame(inspect);
  }
  const def = (x, k, v) => Object.defineProperty(x, k, { configurable: true, value: v });
  window.open = () => { outbound.push('open'); return null; };
  def(navigator, 'share', async () => { outbound.push('share'); });
  def(navigator, 'clipboard', { async writeText() { outbound.push('copy'); }, async readText() { return ''; } });
  def(navigator, 'geolocation', { getCurrentPosition() { outbound.push('gps'); }, watchPosition() { return 0; } });
  if (window.PushManager) {
    def(PushManager.prototype, 'subscribe', async () => { outbound.push('subscribe'); throw Error('mock only'); });
    def(PushManager.prototype, 'getSubscription', async () => null);
  }
  window.Notification = class {
    static get permission() { return mock.permission; }
    static async requestPermission() { mock.asks++; return mock.permission; }
    constructor(title) { mock.notices.push(title); }
  };
  if (window.ServiceWorkerRegistration) def(ServiceWorkerRegistration.prototype, 'showNotification', async title => mock.notices.push(title));
  if (window.ServiceWorker) {
    const post = ServiceWorker.prototype.postMessage;
    def(ServiceWorker.prototype, 'postMessage', function (data, ...rest) {
      if (data?.type === 'show-notification') { mock.notices.push(data.payload?.title); return; }
      return post.call(this, data, ...rest);
    });
  }
  if (o.standalone) def(navigator, 'standalone', true);
  const NativeDate = Date, t0 = NativeDate.now();
  mock.offset = 0;
  window.Date = class extends NativeDate {
    static now() { return o.now + mock.offset + NativeDate.now() - t0; }
    constructor(...args) { super(...(args.length ? args : [window.Date.now()])); }
  };
}

async function start() {
  const env = { requests: [], errors: [] };
  const { cdp, base, close } = await launch('planner-installed', { serve: () => server(env), localOnly: true });
  async function scenario(run, options = {}) {
    const { browserContextId } = await cdp.send('Target.createBrowserContext');
    const initial = options.initial || ledger;
    const relay = new Relay(initial);
    Object.assign(env, { prior: !!options.prior, noFonts: !!options.noFonts, iphone: options.iphone, offline: false, errors: [], requests: [], relay });
    let session, target, handler, crashed;
    const S = (m, params = {}) => cdp.send(m, params, session);
    const ev = async expression => {
      const r = await S('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
      if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
      return r.result.value;
    };
    const wait = (exp, why, ms) => until(async () => {
      try { return await ev(exp); }
      catch (e) { if (!/context was destroyed|Cannot find context|fixture is not defined/.test(e.message)) throw e; }
    }, why || exp, ms);
    const check = async () => {
      assert.deepEqual(await ev('window.fixture?.outbound || []'), [], 'outbound action attempted');
      assert.deepEqual(env.errors, [], 'uncaught errors');
    };
    const viewport = (height = 844) => S('Emulation.setDeviceMetricsOverride', { width: 390, height, deviceScaleFactor: 2, mobile: true });
    const network = async offline => {
      env.offline = offline;
      await S('Network.overrideNetworkState', { offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
    };
    async function attach() {
      target = (await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId })).targetId;
      session = (await cdp.send('Target.attachToTarget', { targetId: target, flatten: true })).sessionId;
      handler = m => {
        if (m.sessionId !== session) return;
        if (m.method === 'Runtime.exceptionThrown') env.errors.push(m.params.exceptionDetails.exception?.description || m.params.exceptionDetails.text);
        if (m.method === 'Network.responseReceived' && m.params.type === 'Document') env.fromWorker = !!m.params.response.fromServiceWorker;
        if (m.method === 'Inspector.targetCrashed') crashed = true;
        if (m.method === 'Page.javascriptDialogOpening') S('Page.handleJavaScriptDialog', { accept: false }).catch(() => {});
      };
      cdp.handlers.push(handler);
      for (const domain of ['Page', 'Runtime', 'Network', 'Inspector']) await S(domain + '.enable');
      await S('Network.setBlockedURLs', { urls: ['https://*', 'ws://*', 'wss://*'] });
      await S('Emulation.setTimezoneOverride', { timezoneId: TIMEZONE });
      await S('Emulation.setFocusEmulationEnabled', { enabled: true });
      await viewport();
      await network(env.offline);
      const o = { base, store: STORE, now, permission: options.permission || 'denied', standalone: !!options.standalone,
        audit: !!options.audit, key: KEY, other: B };
      await S('Page.addScriptToEvaluateOnNewDocument', { source: '(' + device + ')(' + J(o) + ')' });
    }
    const detach = () => { cdp.handlers = cdp.handlers.filter(h => h !== handler); };
    const boot = async () => {
      await wait('document.readyState === "complete" && window.fixture && !!fixture.find(".cmd-view")?.children.length', 'local view rendered', 8000);
      await wait('!!navigator.serviceWorker.controller', 'controlled by installed worker', 9000);
    };
    const go = async (rel = '', app = true) => {
      env.fromWorker = false;
      const r = await S('Page.navigate', { url: base + '/' + rel });
      assert.ok(!r.errorText, 'navigation failed ' + r.errorText);
      if (app) await boot();
      else await wait('location.pathname === "/fixture.html" && document.readyState === "complete"', 'fixture page');
    };
    const restart = async (rel = '') => {
      await check();
      crashed = false;
      S('Page.crash').catch(() => {});
      await until(() => crashed, 'forced renderer crash');
      detach();
      await cdp.send('Target.closeTarget', { targetId: target }).catch(() => {});
      await attach();
      await go(rel);
    };
    const click = async selector => {
      await wait('!!fixture.find(' + J(selector) + ')', 'visible ' + selector);
      assert.ok(await ev('(() => { const b=fixture.find(' + J(selector) + '); if (!b || b.disabled) return false; b.click(); return true })()'), 'enabled ' + selector);
    };
    const input = async (text, selector = '#capture-input') => {
      await wait('!!fixture.find(' + J(selector) + ')', 'editable ' + selector);
      await ev('(() => { const el=fixture.find(' + J(selector) + '); el.focus(); el.select(); })()');
      await S('Input.insertText', { text });
      assert.equal(await ev('fixture.find(' + J(selector) + ').value'), text);
    };
    const rows = () => ev('fixture.rows()');
    const capture = async text => {
      const before = await rows();
      await input(text);
      await click('#capture-submit-btn');
      await wait('fixture.rows().length > ' + before.length, 'save ' + text);
      const after = await rows();
      assert.equal(after.length, before.length + 1);
      const added = after.filter(r => !before.some(b => b.id === r.id));
      assert.equal(added.length, 1);
      return added[0];
    };
    const openTab = async (rel = '') => {
      const t2 = (await cdp.send('Target.createTarget', { url: 'about:blank', browserContextId })).targetId;
      const s2 = (await cdp.send('Target.attachToTarget', { targetId: t2, flatten: true })).sessionId;
      const S2 = (m, params = {}) => cdp.send(m, params, s2);
      for (const domain of ['Page', 'Runtime', 'Network']) await S2(domain + '.enable');
      await S2('Network.setBlockedURLs', { urls: ['https://*', 'ws://*', 'wss://*'] });
      await S2('Emulation.setTimezoneOverride', { timezoneId: TIMEZONE });
      await S2('Emulation.setDeviceMetricsOverride', { width: 390, height: 844, deviceScaleFactor: 2, mobile: true });
      await S2('Network.overrideNetworkState', { offline: env.offline, latency: 0, downloadThroughput: -1, uploadThroughput: -1 });
      const o = { base, store: STORE, now, permission: options.permission || 'denied', standalone: !!options.standalone,
        audit: !!options.audit, key: KEY, other: B };
      await S2('Page.addScriptToEvaluateOnNewDocument', { source: '(' + device + ')(' + J(o) + ')' });
      await S2('Page.navigate', { url: base + '/' + rel });
      const ev2 = async expression => {
        const r = await S2('Runtime.evaluate', { expression, awaitPromise: true, returnByValue: true });
        if (r.exceptionDetails) throw Error(r.exceptionDetails.exception?.description || r.exceptionDetails.text);
        return r.result.value;
      };
      await until(async () => {
        try { return await ev2('document.readyState === "complete" && !!window.fixture && !!fixture.find(".cmd-view")?.children.length'); }
        catch { return false; }
      }, 'second tab booted', 8000);
      return {
        ev: ev2,
        network: offline2 => S2('Network.overrideNetworkState', { offline: offline2, latency: 0, downloadThroughput: -1, uploadThroughput: -1 }),
        close: () => cdp.send('Target.closeTarget', { targetId: t2 }).catch(() => {})
      };
    };
    try {
      await attach();
      // Exactly one seed. Even a complete storage wipe on sign-out must
      // never make the next navigation sign back in or recreate test data.
      await go('fixture.html', false);
      await ev(`localStorage.setItem('${KEY}', '${A}');
        localStorage.setItem('${STORE}', ${J(J(initial))});
        localStorage.setItem('theo_cmd_theme_v2', 'light')`);
      await run({ env, relay, ev, S, base, boot, go, wait, check, click, rows, input, capture, network, viewport, restart, openTab });
      await check();
    } finally {
      while (relay.pending.length) relay.release();
      detach();
      await cdp.send('Target.disposeBrowserContext', { browserContextId }).catch(() => {});
    }
  }
  return { scenario, close, version: (await cdp.send('Browser.getVersion')).product };
}
module.exports = { A, B, KEY, STORE, asset, until, start };
