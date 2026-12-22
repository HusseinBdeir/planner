'use strict';
// node scripts/verify_planner_installed.cjs [--app ../planner-c69-P] [--only manifest,worker,cache] [--out <temp-dir>]
// Storage failures only: node scripts/verify_planner_installed.cjs --only quota
// Every selected case is mandatory. --list prints the contract. No installed
// browser profile, personal data, real notification, clipboard or relay access.
process.env.TZ = 'Asia/Beirut';
const assert = require('node:assert/strict');
const os = require('node:os');
const path = require('node:path');
const fs = require('node:fs');
const crypto = require('node:crypto');
const { execFileSync } = require('node:child_process');
const { APP_ROOT, arg, flag, ONLY, sleep, J } = require('./verify_planner_layout.cjs');
const { cases, ledger, now, today, share, perf, task, previous } = require('./verify_planner_installed_cases.cjs');
const { start, until, asset, A, B, KEY, STORE } = require('./verify_planner_installed_harness.cjs');
const logic = require('./verify_planner_installed_logic.cjs');
const ui = {};
const nav = 'theo-cmd-nav-handoff-v1';
const version = String(asset('sw.js')).match(/CACHE_NAME\s*=\s*['"]bhf-planner-v([\d.]+)/)?.[1];
const report = { version, previous, tests: {}, platform: 'Headless simulation only. Physical Android and iOS unverified.' };
const draft = `fixture.find('#capture-input')?.value`;
const body = 'document.body.innerText';
const ids = rows => rows.map(r => r.id).sort();
const unique = (rows, row) => {
  assert.equal(rows.filter(x => x.id === row.id).length, 1, 'one record by ID');
  assert.deepEqual(rows.filter(x => x.title === row.title).map(x => x.id), [row.id], 'one record by title');
};
const online = async t => {
  await t.go();
  await until(() => t.relay.calls.some(c => c.op === 'get_control'), 'real sync path reached mock');
  await sleep(300);
  assert.equal(await t.ev('navigator.onLine'), true);
};
const offline = async t => {
  await t.network(true);
  await t.wait('!navigator.onLine');
};
const reconnect = async t => {
  const n = t.relay.calls.length;
  await t.network(false);
  await until(() => t.relay.calls.slice(n).some(c => c.op === 'get_control'), 'reconnect fetched the remote ledger');
};
const checkStatus = async (t, pattern, label) => {
  // Observe visible UI, never infer success from a request completing.
  await t.wait(`${pattern}.test(Array.from(document.querySelectorAll('#btn-sync-now,[data-sync-status],#sync-status,#pl-sync-status')).filter(fixture.visible).map(e => e.innerText).join(' '))`, label);
};
const synced = t => checkStatus(t, /\bsynced\b/i, 'Synced');
const saved = t => checkStatus(t, /saved (here|on this device)/i, 'Saved here');
const syncing = t => checkStatus(t, /\bsyncing\b/i, 'Syncing');
async function syncedOnce(t, row) {
  await until(() => t.relay.rows.some(r => r.id === row.id), 'remote saved ' + row.title);
  await synced(t);
  await t.ev('fixture.resume()');
  await sleep(250);
  unique(await t.rows(), row);
  unique(t.relay.rows, row);
  assert.ok(t.relay.writes.every(w => w.patch.personal_ledger.reminders.filter(r => r.id === row.id).length <= 1));
  assert.deepEqual(await t.ev('fixture.notices'), [], 'capture must not deliver an unsolicited alert');
}

async function staticOnly(t) {
  const entries = await t.ev(`(async () => {
    const entries = [];
    for (const name of await caches.keys()) {
      const cache = await caches.open(name);
      for (const req of await cache.keys()) {
        const res = await cache.match(req);
        const bytes = await res.arrayBuffer();
        const hash = Array.from(new Uint8Array(await crypto.subtle.digest('SHA-256', bytes)), b => b.toString(16).padStart(2,'0')).join('');
        entries.push([name, req.url, hash]);
      }
    }
    return entries;
  })()`);
  const found = new Set();
  for (const [name, url, hash] of entries) {
    const u = new URL(url);
    assert.equal(u.origin, t.base);
    if (name === nav) {
      assert.match(u.pathname + u.search, /^\/(?:__theo_cmd_(?:pending_nav|unread_notifs)|__planner_delivery_(?:receipts|retired))\.json$/);
      if (u.pathname === '/__planner_delivery_retired.json') {
        assert.equal(hash, crypto.createHash('sha256').update('true').digest('hex'), 'retired marker must contain no private data');
      }
      continue;
    }
    assert.equal(name, 'bhf-planner-v' + version);
    assert.ok(!u.search || u.search === '?v=' + version, 'private or stale query in cache ' + u.pathname);
    const file = u.pathname.slice(1) || 'index.html';
    assert.match(file, /^(?:index\.html|manifest\.json|js\/[\w/]+\.js|css\/[\w-]+\.css|icon[-\w]*\.(?:png|svg)|assets\/fonts\/[\w-]+\.woff2)$/);
    assert.equal(hash, crypto.createHash('sha256').update(asset(file)).digest('hex'), 'stale cached bytes for ' + file);
    found.add(file);
  }
  const linked = [...String(asset('index.html')).matchAll(/(?:src|href)=["'](?:\.\/)?((?:js|css)\/[^"'?]+\.(?:css|js))/g)];
  for (const file of ['index.html', 'js/app.js', 'manifest.json', ...linked.map(m => m[1])]) assert.ok(found.has(file), 'offline shell missing ' + file);
  const fonts = [...String(asset('css/ledger.css')).matchAll(/url\('\.\.\/(assets\/fonts\/[\w-]+\.woff2)'\)/g)].map(m => m[1]);
  assert.equal(fonts.length, 2, 'the look uses two font files');
  for (const file of fonts) assert.equal(found.has(file), !t.env.noFonts, 'offline lettering ' + file);
}

// A font that cannot be fetched must not stop the release from installing or from opening offline.
ui.fonts = async t => {
  await online(t);
  await staticOnly(t);
  await offline(t);
  await t.restart();
  assert.ok(t.env.fromWorker, 'offline launch without the fonts missed the shell');
};

ui.upgrade = async t => {
  await online(t);
  assert.match(await t.ev('navigator.serviceWorker.controller.scriptURL'), /sw\.js\?v=46\.0\.0$/);
  await offline(t);
  const item = await t.capture('Legacy spindle');
  await t.input('Unfinished old draft');
  await sleep(250);
  // Leave the old app before activating so it cannot consume the pending
  // notification until the new shell has had its first offline launch.
  t.env.offline = false;
  await t.go('fixture.html', false);
  await t.ev(`(async () => {
    const cache = await caches.open('${nav}');
    await cache.put('./__theo_cmd_pending_nav.json', new Response(JSON.stringify({tab:'tasks',taskId:'target',ts:Date.now()})));
    const old = await caches.open('bhf-planner-v46.0.0');
    await old.put('./obsolete.js', new Response('old private URL'));
    navigator.serviceWorker.addEventListener('controllerchange', () => window.upgraded = true);
  })()`);
  t.env.prior = false;
  await t.ev('navigator.serviceWorker.getRegistration().then(r => r.update()).then(() => true)');
  // Chromium can emit controllerchange while activate.waitUntil is still
  // cleaning the previous caches. Require completion before killing the page.
  await t.wait('window.upgraded && navigator.serviceWorker.controller?.state === "activated"', 'new worker activated', 10000);
  assert.ok(await t.ev(`caches.open('${nav}').then(c=>c.match('./__theo_cmd_pending_nav.json')).then(r=>r.json()).then(d=>d.taskId==='target')`));
  await offline(t);
  await t.restart();
  assert.ok(t.env.fromWorker, 'offline launch missed the upgraded shell');
  unique(await t.rows(), item);
  await t.wait('!!fixture.find("#view-tasks")', 'preserved NAV handoff');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  await t.wait(draft + ' === "Unfinished old draft"', 'previous draft');
  assert.ok(!await t.ev('caches.has("bhf-planner-v46.0.0")'), 'retire previous cache at release');
  await staticOnly(t);
  await reconnect(t);
  await syncedOnce(t, item);
};

ui.cache = async t => {
  await online(t);
  await t.ev(`Promise.all(['/api/probe?token=private','/private.json','/js/app.js?token=private','/?ingest=Indigo','/?task=id&token=private']
    .map(async path => {const r=await fetch(path); if (!r.ok) throw Error(path); await r.arrayBuffer();}))`);
  await sleep(150);
  await staticOnly(t);
};

async function privateShare(t, post) {
  await online(t);
  const before = ids(await t.rows()), calls = t.relay.calls.length, req = t.env.requests.length;
  const joined = Object.values(share).join(' ');
  if (post) {
    await t.ev(`(() => {
      const f = document.createElement('form'); f.method='POST'; f.action='./share-target';
      for(const [name,value] of Object.entries(${J(share)})) {
        const e=document.createElement('input'); e.name=name; e.value=value; f.append(e);
      }
      document.body.append(f); f.submit();
    })()`);
    const url = t.base + '/?tab=planning&capture=1#planner-share=' + encodeURIComponent(joined);
    await t.wait('window.fixture?.initial === ' + J(url), 'private fragment redirect');
    await t.boot();
    assert.ok(t.env.fromWorker);
    assert.ok(!t.env.requests.slice(req).some(r => /share-target|indigo|cabana|example\.invalid/i.test(r)), 'POST reached server');
  } else await t.go('?' + new URLSearchParams(share));
  await sleep(250);
  assert.deepEqual(ids(await t.rows()), before, 'share auto-committed');
  assert.equal(await t.ev('location.search + location.hash'), '', 'remove shared content from address bar');
  assert.equal(await t.ev(draft), joined, 'preserve text and encoded URL exactly');
  const edited = 'check blanca cabana roof maintenance tomorrow morning';
  await t.input(edited);
  await sleep(250);
  assert.deepEqual(ids(await t.rows()), before);
  assert.doesNotMatch(J(t.relay.calls.slice(calls)), /cabana|indigo|example\.invalid/i, 'unconfirmed text uploaded');
  await staticOnly(t);
  await t.click('#capture-submit-btn');
  await t.wait('fixture.rows().length === ' + (before.length + 1), 'one explicit save');
  const [row] = (await t.rows()).filter(r => !before.includes(r.id));
  assert.match(row.title, /cabana.*roof/i);
  assert.deepEqual([row.buId, row.daySlot, row.planDate], ['hospitality', 'morning', '2026-12-20']);
  await t.restart();
  unique(await t.rows(), row);
  assert.equal(await t.ev(draft), '');
}
ui.post = t => privateShare(t, true);
ui.legacy = t => privateShare(t, false);

ui.offline = async t => {
  await online(t);
  await offline(t);
  const item = await t.capture('Inspect blue kiln');
  await t.input('Unfinished ceramic draft');
  await saved(t);
  assert.ok(!t.relay.rows.some(r => r.id === item.id));
  await t.restart('?tab=planning');
  assert.ok(t.env.fromWorker && !await t.ev('navigator.onLine'));
  unique(await t.rows(), item);
  assert.equal(await t.ev(draft), 'Unfinished ceramic draft');
  await saved(t);
  const snapshot = await t.ev(body);
  await reconnect(t);
  await until(() => t.relay.rows.some(r => r.id === item.id), 'pending capture uploaded on reconnect');
  unique(t.relay.rows, item);
  assert.match(snapshot, /last (?:sync|saved|updated)|as of|just now|\d+\s*(?:s|m|minutes?|hours?) ago|\bsynced (?:at|\d)/i, 'offline freshness');
  await syncedOnce(t, item);
  assert.equal(await t.ev(draft), 'Unfinished ceramic draft');
};

ui.lost = async t => {
  await online(t);
  t.relay.lose = true;
  const item = await t.capture('Inspect copper gauge');
  await until(() => t.relay.rows.some(r => r.id === item.id), 'mock accepted write before losing response');
  await saved(t);
  assert.match(await t.ev(body), /failed|couldn.t|retry|try again|not (?:sent|synced)|unconfirmed/i, 'failure explained');
  t.relay.lose = false;
  const count = t.relay.calls.length;
  await t.click('#btn-sync-now');
  await until(() => t.relay.calls.slice(count).some(c => c.op === 'get_control'), 'targeted retry reads the accepted patch');
  await syncedOnce(t, item);
};

ui.delayed = async t => {
  await online(t);
  t.relay.hold = true;
  const a = await t.capture('Check copper seal');
  await until(() => t.relay.pending.length, 'first write held');
  const b = await t.capture('Check bronze seal');
  unique(t.relay.rows, a);
  assert.ok(!t.relay.rows.some(r => r.id === b.id));
  t.relay.release();
  await until(() => t.relay.pending.length && t.relay.rows.some(r => r.id === b.id), 'second write held');
  await syncing(t);
  unique(await t.rows(), b);
  t.relay.hold = false;
  t.relay.release();
  await syncedOnce(t, b);
  unique(await t.rows(), a);
  unique(t.relay.rows, a);
};

ui.conflict = async t => {
  await online(t);
  await offline(t);
  await t.click('[data-act="open-workbench"][data-id="private-a"]');
  await t.input('Local lathe', '#wb-title');
  await t.click('[data-wb-submit="save"]');
  await t.wait('fixture.rows().some(r=>r.id==="private-a" && r.title==="Local lathe")', 'local edit saved');
  // Re-open workbench before reconnect to verify an in-flight edit submitted after conflict detection is kept as this device's version.
  await t.click('[data-act="open-workbench"][data-id="private-a"]');
  await t.input('Updated local lathe', '#wb-title');
  const peer = t.relay.rows.find(r => r.id === 'private-a');
  Object.assign(peer, { title: 'Remote lathe', updatedAt: now + 60000 });
  t.relay.accounts.get(A).updatedAt = peer.updatedAt;
  await reconnect(t);
  await checkStatus(t, /needs review/i, 'conflicting versions flagged');
  assert.equal(t.relay.rows.find(r => r.id === peer.id).title, 'Remote lathe');
  await t.click('[data-wb-submit="save"]');
  await t.wait(`/Updated local lathe/.test(${body}) && /Remote lathe/.test(${body})`, 'in-flight edit kept as local version in comparison');
  await t.click('#sheet-close-btn');
  await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed comparison sheet');
  assert.ok(await t.ev(`!!fixture.find('[data-row-id="private-a"].is-review') && !fixture.find('[data-act="toggle-done"][data-id="private-a"]') && !fixture.find('[data-act="open-move"][data-id="private-a"]')`), 'conflicted row locks direct mutations');
  await t.click('[data-row-id="private-a"] [data-act="recovery-open"]');
  await t.wait(`/Updated local lathe/.test(${body}) && /Remote lathe/.test(${body})`, 'Compare opens both versions');
  await t.click('[data-act="recovery-resolve"][data-choice="local"]');
  await until(() => t.relay.rows.some(r => r.id === peer.id && r.title === 'Updated local lathe'), 'explicit resolution');
  await syncedOnce(t, { id: peer.id, title: 'Updated local lathe' });
};

const quota = require('./verify_planner_installed_quota.cjs')({ online, offline, reconnect, synced, syncedOnce });
Object.assign(ui, quota);

ui.auth = async t => {
  await online(t);
  await offline(t);
  const item = await t.capture('Private azure spindle');
  await t.input('Private azure sketch');
  const revoke = async () => {
    t.relay.revoked = true;
    await reconnect(t);
    await t.wait(`!localStorage.getItem('${KEY}') && !!fixture.find('#planner-auth-gate')`, 'revocation gated private views');
    assert.doesNotMatch(await t.ev(body), /azure|Cobalt/i);
  };
  const pair = async key => {
    t.relay.pair = key;
    t.relay.revoked = false;
    await t.ev(`location.hash = 'auth_code=123456'`);
    await t.wait(`localStorage.getItem('${KEY}') === '${key}' && !fixture.find('#planner-auth-gate')`, 'mock re-pair');
    await sleep(300);
  };
  await revoke();
  await pair(B);
  for (let n = 0; n < 2; n++) {
    if (n) await t.restart();
    assert.doesNotMatch(await t.ev(`[${body}, ${draft}, JSON.stringify(fixture.rows())].join(' ')`), /azure|Cobalt/i, 'A content visible under B');
    assert.doesNotMatch(J(t.relay.calls.filter(c => c.key === B)), /azure|Cobalt|private-a/i, 'A data sent to B');
  }
  assert.ok(t.relay.calls.some(c => c.key === B && c.op === 'get_control'));
  await offline(t);
  await revoke();
  await pair(A);
  await syncedOnce(t, item);
  assert.equal(await t.ev(draft), 'Private azure sketch');
};

ui.signout = async t => {
  await online(t);
  // Seed A-specific UI state: Tasks search, routine sample unlock, saved push record and unread cache item.
  await t.click('#cmd-bottom-dock [data-tab="tasks"]');
  await t.input('Cobalt', '#tk-search');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  await t.click('[data-act="routines"]');
  await t.click('[data-act="routine-test"][data-rule="fajr"]');
  await t.wait(`/sample|preview/i.test(fixture.text('#sheet-backdrop'))`, 'A unlocked routine sample');
  await t.ev(`(async () => {
    localStorage.setItem('theo_command_push_v1', JSON.stringify({ endpoint: 'https://push.invalid/owner-a', keys: { auth: 'a', p256dh: 'a' } }));
    const c = await caches.open('${nav}');
    await c.put('./__planner_delivery_receipts.json', new Response('[["due-a",1]]'));
    await c.put('./__theo_cmd_unread_notifs.json', new Response(JSON.stringify({ items: [{ id: 'n1', title: 'Cobalt private' }] })));
  })()`);
  t.relay.revoked = true;
  await offline(t);
  await reconnect(t);
  await t.wait(`!localStorage.getItem('${KEY}') && !!fixture.find('#planner-auth-gate')`, 'revocation gated private views');
  await t.wait(`caches.open('${nav}').then(async c => (await (await c.match('./__planner_delivery_retired.json'))?.text()) === 'true' && !(await c.match('./__planner_delivery_receipts.json')))`, 'sign-out retired delivery cache');
  assert.ok(!await t.ev(`localStorage.getItem('theo_command_push_v1')`), 'sign-out cleared push registration');
  // Shared text received while signed out must be explained visibly and never stored.
  await t.S('Page.navigate', { url: t.base + '/?ingest=SignedOutSecretShare' });
  await t.wait(`document.readyState === 'complete' && !!fixture.find('#planner-auth-gate') && /not kept|not signed in/i.test(fixture.text('#planner-auth-gate'))`, 'signed-out share explained visibly');
  assert.doesNotMatch(await t.ev(`JSON.stringify(localStorage)`), /SignedOutSecretShare/i, 'signed-out share leaked to storage');
  t.relay.pair = B;
  t.relay.revoked = false;
  await t.ev(`location.hash = 'auth_code=123456'`);
  await t.wait(`localStorage.getItem('${KEY}') === '${B}' && !fixture.find('#planner-auth-gate')`, 'paired owner B');
  await synced(t);
  await t.click('#cmd-bottom-dock [data-tab="tasks"]');
  assert.equal(await t.ev(`fixture.find('#tk-search')?.value || ''`), '', 'Tasks search cleared across sign-in');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  await t.click('[data-act="routines"]');
  assert.doesNotMatch(await t.ev(`fixture.text('#sheet-backdrop')`), /Cobalt|SignedOutSecretShare/i, 'routine sheet clean under B');
  await staticOnly(t);
};

ui.permission = async t => {
  await online(t);
  const ecdh = crypto.createECDH('prime256v1');
  ecdh.generateKeys();
  const stale = {
    endpoint: 'https://push.invalid/revoked-local-sub',
    keys: {
      p256dh: ecdh.getPublicKey().toString('base64url'),
      auth: crypto.randomBytes(16).toString('base64url')
    }
  };
  await t.ev(`localStorage.setItem('theo_command_push_v1', ${J(J(stale))});
    localStorage.setItem('theo_cmd_push_owner_v1', JSON.stringify({ tag: ${J(crypto.createHash('sha256').update('planner-fit-owner:' + A).digest('hex').slice(0, 16))}, endpoint: ${J(stale.endpoint)} }))`);
  const pref = await t.ev(`JSON.stringify(JSON.parse(localStorage.${STORE}).notifPrefs)`);
  // Exercise granted-permission rendering and sync with active local push subscription first.
  const grantedStart = t.relay.calls.length;
  await t.ev('fixture.resume()');
  await until(() => t.relay.calls.slice(grantedStart).some(c => c.op === 'patch'), 'granted sync completed without error');
  await t.click('#btn-push-toggle');
  await t.wait(`/receives Planner alerts/i.test(fixture.text('#notif-device-status'))`, 'active subscription recognized while permission granted');
  await t.click('#sheet-close-btn');
  await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed notification center');

  const callsBefore = t.relay.calls.length;
  await t.ev(`fixture.permission = 'denied'; fixture.offset = 120000; fixture.resume()`);
  await until(() => t.relay.calls.slice(callsBefore).some(c => c.op === 'get_control'), 'resume triggered sync check');
  await sleep(250);
  await t.click('#btn-push-toggle');
  await t.wait(`/blocked|denied/i.test(fixture.text('#notif-device-status'))`, 'revoked permission on resume');
  assert.doesNotMatch(await t.ev(`fixture.text('#notif-device-status')`), /receives Planner alerts|refresh this device/i);
  assert.equal(await t.ev('fixture.asks'), 0);
  assert.deepEqual(await t.ev('fixture.notices'), []);
  const alarm = (await t.rows()).find(r => r.id === 'fixed');
  const futureAlarm = (await t.rows()).find(r => r.id === 'future-alarm');
  assert.ok(alarm.hasAlarm && alarm.dueAt === now + 60000);
  assert.ok(futureAlarm.hasAlarm && futureAlarm.dueAt === now + 600000);
  assert.equal(await t.ev(`JSON.stringify(JSON.parse(localStorage.${STORE}).notifPrefs)`), pref);
  const sinceDeny = t.relay.calls.slice(callsBefore);
  assert.ok(!sinceDeny.some(c => c.op === 'push_delay' || c.patch?.push_registry?.items?.some(i => i.endpoint === stale.endpoint)),
    'revoked browser permission must not upload push_registry or arm push_delay');
};

async function alarm(t, count) {
  await online(t);
  await t.ev('fixture.offset = 120000; fixture.resume(); fixture.resume()');
  await sleep(300);
  const notices = await t.ev('fixture.notices');
  assert.equal(notices.length, count, 'duplicate, muted or missing alarm');
  if (count) assert.match(notices[0], /check alarm/i);
  await t.restart();
  await t.ev('fixture.offset = 120000; fixture.resume()');
  await sleep(250);
  assert.deepEqual(await t.ev('fixture.notices'), [], 'restart replayed the alarm');
  assert.equal(await t.ev('fixture.asks'), 0);
}
ui.delivery = t => alarm(t, 1);
ui.muted = t => alarm(t, 0);
const notify = (t, id) => t.ev(`navigator.serviceWorker.dispatchEvent(new MessageEvent('message',{
  data:{type:'theo-command-nav',data:{tab:'tasks',taskId:${J(id)}}}}))`);

ui.notification = async t => {
  await t.go('?tab=tasks&taskId=target');
  const exact = `document.activeElement?.closest('[data-row-id]')?.dataset.rowId === 'target' ||
    (fixture.find('#wb-title') && document.querySelector('#wb-task-id')?.value === 'target')`;
  await sleep(350);
  await t.wait(exact, 'notification selected the exact plan after initial sync');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  await notify(t, 'target');
  await sleep(350);
  await t.wait(exact, 'warm notification selected the exact plan');
};
ui.fallback = async t => {
  await online(t);
  const fallback = `/already (?:done|completed|resolved)|finished|no longer|not found|couldn.t find|unavailable/i.test(${body}) && !!fixture.find('#view-tasks')`;
  await notify(t, 'resolved');
  await t.wait(fallback, 'resolved notification needs an explanation and a usable task list');
  await t.go('?tab=tasks&taskId=missing');
  await t.wait(fallback, 'missing target needs an explanation and a usable task list');
  assert.deepEqual(ids(await t.rows()), ids(ledger.reminders));
};

ui.insets = async t => {
  for (const [width, height, top, bottom] of [[390, 844, 47, 34], [430, 932, 59, 34], [375, 667, 20, 0],
    [390, 797, 0, 34], [844, 390, 0, 21], [820, 1180, 24, 20]]) {
    await t.S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await t.S('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom } });
    await t.go('?tab=planning&capture=1');
    assert.ok(await t.ev('document.documentElement.classList.contains("ios-standalone")'));
    assert.equal(await t.ev('document.querySelector("meta[name=apple-mobile-web-app-status-bar-style]").content'), 'default');
    assert.equal(await t.ev("document.documentElement.style.getPropertyValue('--pl-screen')"), top ? '' : height + 'px');
    for (const tab of ['planning', 'delegated', 'tasks', 'score', 'prayers']) {
      if (tab !== 'planning') await t.click('#cmd-bottom-dock [data-tab="' + tab + '"]');
      const box = await t.ev(`(async () => {
        await document.fonts.ready;
        const rect = q => fixture.find(q).getBoundingClientRect();
        const dock = rect('#cmd-bottom-dock'), header = rect('.hud-ribbon');
        const buttons = [...document.querySelectorAll('#cmd-bottom-dock button')].map(e => e.getBoundingClientRect());
        return { tab: document.querySelector('.cmd-dock-btn.active').dataset.tab,
          start: rect('#btn-push-toggle').top, header: header.height, dock: dock.height, end: dock.bottom,
          height: Math.min(...buttons.map(b => b.height)), last: Math.max(...buttons.map(b => b.bottom)),
          padding: parseFloat(getComputedStyle(fixture.find('#cmd-stage')).paddingBottom),
          toast: !!document.querySelector('#toast-stack .toast-item'),
          surface: getComputedStyle(document.querySelector('.pwa-status-bar-surface')).position };
      })()`);
      const why = [width, height, tab, J(box)].join(' ');
      assert.equal(box.tab, tab, why);
      assert.equal(box.surface, 'fixed', why);
      assert.ok(box.start >= top && box.header <= top + (top ? 67 : 57), why);
      assert.ok(box.end === height && box.height >= 44 && box.last <= height - bottom && box.dock <= bottom + 56, why);
      if (!box.toast) assert.ok(box.padding <= 32, why);
      if (!box.toast && (tab === 'score' || tab === 'tasks')) {
        const endGap = await t.ev(`(() => {
          const stage = document.querySelector('#cmd-stage');
          const section = document.querySelector('${tab === 'tasks' ? '#tk-body > .tk-sec:last-child' : '#view-score .sc-group:last-child'}');
          if (!section || stage.scrollHeight <= stage.clientHeight) return null;
          const row = section.querySelector('.pl-rows > :last-child');
          stage.scrollTo({ top: stage.scrollHeight, behavior: 'instant' });
          const gap = document.querySelector('#cmd-bottom-dock').getBoundingClientRect().top - row.getBoundingClientRect().bottom;
          stage.scrollTo({ top: 0, behavior: 'instant' });
          return gap;
        })()`);
        if (width === 390 || endGap !== null) assert.ok(endGap >= 15 && endGap <= 25, 'end gap ' + endGap + ' ' + why);
      }
      if (tab === 'score') {
        const gap = await t.ev(`(() => {
          const notice = document.createElement('div');
          notice.className = 'toast-item';
          notice.textContent = 'Saved';
          document.querySelector('#toast-stack').append(notice);
          const gap = document.querySelector('#cmd-bottom-dock').getBoundingClientRect().top - notice.getBoundingClientRect().bottom;
          notice.remove();
          return gap;
        })()`);
        assert.ok(gap >= 8 && gap <= 16, 'notice gap ' + gap + ' ' + why);
      }
    }
  }
};

// The simulator paints the page, not iOS's own overlay. Check the whole band
// for contrast with dark icons on light pages and white icons on dark pages.
ui.legacyClock = t => ui.clock(t, true);
ui.clock = async (t, legacy = false) => {
  const contrast = `const lin = v => (v /= 255) <= 0.04045 ? v / 12.92 : ((v + 0.055) / 1.055) ** 2.4;
    const lum = c => 0.2126 * lin(c[0]) + 0.7152 * lin(c[1]) + 0.0722 * lin(c[2]);
    const ratio = (a, b) => { const [x, y] = [lum(a), lum(b)].sort((m, n) => n - m); return (x + 0.05) / (y + 0.05); };`;
  const behind = async (width, height, ink) => {
    const { data } = await t.S('Page.captureScreenshot', { format: 'png', clip: { x: 0, y: 0, width, height, scale: 1 } });
    return t.ev(`(async () => { ${contrast}
      const img = new Image(); img.src = 'data:image/png;base64,${data}'; await img.decode();
      const c = document.createElement('canvas'); c.width = img.width; c.height = img.height;
      const g = c.getContext('2d'); g.drawImage(img, 0, 0);
      const p = g.getImageData(0, 0, c.width, c.height).data;
      let worst = 21;
      for (let i = 0; i < p.length; i += 4) worst = Math.min(worst, ratio([${ink}, ${ink}, ${ink}], [p[i], p[i + 1], p[i + 2]]));
      return worst;
    })()`);
  };
  const header = () => t.ev(`(() => { ${contrast}
    const rgba = v => { const n = v.match(/[\\d.]+/g).map(Number); return n.length < 4 ? [...n, 1] : n; };
    const under = e => { const c = rgba(getComputedStyle(e).backgroundColor);
      if (c[3] === 1 || !e.parentElement) return c;
      const b = under(e.parentElement); return [0, 1, 2].map(i => c[i] * c[3] + b[i] * (1 - c[3])).concat(1); };
    return [...document.querySelectorAll('#hud-ribbon *')].filter(e => fixture.visible(e) && !e.closest('.sr-only') &&
      (e.matches('svg') || [...e.childNodes].some(n => n.nodeType === 3 && n.data.trim())))
      .map(e => ({ at: e.id || e.getAttribute('class') || e.tagName, need: e.matches('svg') ? 3 : 4.5, got: ratio(rgba(getComputedStyle(e).color), under(e)) }))
      .concat(['ok', 'saving', 'warn', 'fail'].map(state => {
        const dot = document.getElementById('sync-dot'), pill = document.getElementById('btn-sync-now'), was = [dot.className, pill.hidden];
        dot.className = 'sync-dot ' + state; pill.hidden = false;
        const got = ratio(rgba(getComputedStyle(dot).backgroundColor), under(pill));
        [dot.className, pill.hidden] = was;
        return { at: 'sync dot ' + state, need: 3, got };
      }))
      .filter(x => x.got < x.need).map(x => x.at + ' ' + x.got.toFixed(2));
  })()`);
  const score = day => t.ev(`(() => { const s = JSON.parse(localStorage.getItem('${STORE}'));
    s.dailyScores = { '${today}': { date: '${today}', updatedAt: ${now}, ...${J(day)} } }; localStorage.setItem('${STORE}', JSON.stringify(s)); })()`);
  const low = [];
  for (const [device, width, height, top] of [['iPhone', 390, 844, 59], ['iPad upright', 820, 1180, 24], ['iPad sideways', 1180, 820, 24]]) {
    await t.S('Emulation.setDeviceMetricsOverride', { width, height, deviceScaleFactor: 1, mobile: true });
    await t.S('Emulation.setSafeAreaInsetsOverride', { insets: { top, bottom: 20 } });
    if (legacy && width !== 390) continue;
    for (const theme of legacy ? ['light'] : ['light', 'dark']) {
      await t.ev(`localStorage.setItem('theo_cmd_theme_v2', '${theme}')`);
      const look = async screen => {
        await sleep(350);
        assert.equal(await t.ev('document.documentElement.dataset.theme'), theme);
        const got = await behind(width, top, legacy || theme === 'dark' ? 255 : 0);
        if (got < 7) low.push([device, theme, screen, got.toFixed(2)].join(' '));
      };
      for (const tab of ['planning', 'delegated', 'tasks', 'prayers', 'score']) {
        await t.go('?tab=' + tab);
        await look(tab);
        if (width < 1120) assert.ok(await t.ev(`(() => {
          const color = q => getComputedStyle(document.querySelector(q)).backgroundColor;
          const edge = getComputedStyle(document.body, '::before').backgroundColor;
          return edge === color('.hud-ribbon') && edge === color('.pwa-status-bar-surface');
        })()`), device + ' ' + theme + ' ' + tab + ' mismatched status and header colours');
      }
      // The figure in the header changes colour with the day: 40, 50 and 90.
      for (const [want, day] of [['40%', { dos: {}, donts: { videogames: 'slip' } }], ['50%', { dos: {}, donts: {} }],
        ['90%', { dos: { wake: 'full', work: 'full', skills: 'full', fitness: 'full' }, donts: {} }]]) {
        await t.go('fixture.html', false); // the open app would save its own copy over this one on leaving
        await score(day);
        await t.go('?tab=score');
        assert.equal(await t.ev('document.getElementById("hud-score-val").textContent'), want);
        for (const weak of await header()) low.push([device, theme, 'header at', want, weak].join(' '));
      }
      await t.click('#btn-push-toggle');
      await t.wait('!!fixture.find("#sheet-dialog")', 'sheet opened');
      await look('sheet');
      await t.go('?tab=tasks');
      await t.click('#view-tasks [data-act="open-workbench"]');
      await t.wait('!!fixture.find("#sheet-dialog[data-sheet-kind=detail] .pl-sheet-h")', 'plan details opened');
      await look('details');
      const title = await t.ev('fixture.find("#sheet-dialog .pl-sheet-h").getBoundingClientRect().top');
      if (title < top) low.push([device, theme, 'details title starts at', title.toFixed(0), 'under the clock'].join(' '));
      await t.S('Page.navigate', { url: t.base + '/?task=long-press&token=tok&at=' + theme + width });
      await t.wait(`location.search.includes('long-press') && document.querySelectorAll('.staff-card').length === 1 && document.body.innerText.includes('Step 12')`, 'staff page shown');
      await look('staff page');
      const card = await t.ev(`(() => { document.getElementById('staff-portal-root').scrollTop = 0; return document.querySelector('.staff-card').getBoundingClientRect().top; })()`);
      if (card < top) low.push([device, theme, 'long staff page starts at', card.toFixed(0), 'and cannot be scrolled to'].join(' '));
      await t.ev(`document.getElementById('staff-portal-root').scrollTop = 300`);
      await look('staff page scrolled');
      await t.ev(`localStorage.removeItem('${KEY}')`);
      await t.S('Page.navigate', { url: t.base + '/?signin=' + theme + width });
      await t.wait(`location.search.includes('signin') && document.readyState === 'complete' && !!fixture.find('#planner-auth-gate')`, 'sign-in shown');
      await look('sign-in');
      // Signed out, the app may look for this PC's own bridge. The fixture blocks it. Nothing else is allowed.
      assert.ok((await t.ev('fixture.outbound')).every(x => x === 'external fetch http://127.0.0.1:4318'), 'sign-in reached out');
      await t.ev(`localStorage.setItem('${KEY}', '${A}')`);
      await t.go('?tab=planning');
    }
  }
  assert.deepEqual(low, [], 'status or header contrast too low');
};

ui.standalone = async t => {
  await t.go('?tab=planning&capture=1');
  assert.ok(await t.ev('document.documentElement.classList.contains("ios-standalone")'));
  await sleep(350);
  const shortcutFocused = await t.ev('document.activeElement.id === "capture-input"');
  await t.input('Keep this ceramic sketch');
  await t.viewport(474);
  await sleep(200);
  assert.ok(await t.ev(`['#capture-input','#capture-submit-btn'].every(sel => {
    const el=fixture.find(sel), r=el.getBoundingClientRect();
    return r.top >= 0 && r.bottom <= innerHeight && el.contains(document.elementFromPoint(r.x+r.width/2,r.y+r.height/2));
  })`), 'keyboard obscures draft or Add');
  await t.viewport();
  const history = await t.S('Page.getNavigationHistory');
  await t.go('?tab=tasks');
  await t.S('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex].id });
  await t.wait(`!!fixture.find('#view-planning') && ${draft} === 'Keep this ceramic sketch'`, 'Back restores draft');
  assert.deepEqual(ids(await t.rows()), ids(ledger.reminders));
  assert.ok(shortcutFocused, 'Capture shortcut should focus text entry');
};

ui.browser = async t => {
  await t.go('?tab=planning');
  assert.ok(!await t.ev('document.documentElement.classList.contains("ios-standalone")'));
  await t.input('Fallback kiln test');
  for (const type of ['keyDown', 'keyUp']) await t.S('Input.dispatchKeyEvent', { type, key: 'Enter', code: 'Enter', windowsVirtualKeyCode: 13 });
  await t.wait('fixture.rows().some(r => r.title.includes("Fallback kiln"))', 'browser keyboard save');
  await t.restart('?tab=planning');
  assert.equal((await t.rows()).filter(r => r.title.includes('Fallback kiln')).length, 1);
};

// The UI session can wire these actions without changing the expectations.
ui.routines = async t => {
  await online(t);
  const before = await t.rows();
  const open = '[data-act="routines"]';
  const action = name => '[data-act="routine-' + name + '"][data-rule="fajr"]';
  await t.click(open);
  const sheet = `fixture.text('#sheet-backdrop')`;
  for (const re of [/fajr/i, /45 min/i, /earlier|flexible/i, /quiet/i, /last run|never run/i, /promise/i, /park/i, /two|2 deferral/i]) {
    assert.match(await t.ev(sheet), re);
  }
  assert.ok(!await t.ev(`!!fixture.find('[data-act="routine-pause"]')`), 'routines must start disabled');
  await t.click(action('test'));
  await t.wait(`/sample|preview/i.test(${sheet}) && /draft/i.test(${sheet})`, 'sample before enabling');
  assert.deepEqual(await t.rows(), before);
  await t.click(action('enable'));
  await t.ev('fixture.resume()');
  await t.wait(`!!fixture.find('${action('pause')}')`, 'pause available after enabling');
  await t.click(action('pause'));
  await t.restart();
  await t.click(open);
  assert.match(await t.ev(sheet), /paused/i);
  await t.click(action('delete'));
  await t.restart();
  await t.click(open);
  assert.ok(await t.ev(`!!fixture.find('${action('enable')}') && !fixture.find('${action('pause')}')`));
  assert.deepEqual(await t.rows(), before, 'routine changed plans without confirmation');
  assert.deepEqual(await t.ev('fixture.notices'), []);
  assert.equal(await t.ev('fixture.asks'), 0);
};

ui['park-flow'] = async t => {
  await online(t);
  // Configure a once-completed weekly recurring task with dueAt > 0 on today so deferring moves it forward twice.
  await t.click('[data-act="open-workbench"][data-id="private-a"]');
  await t.ev(`(() => { const el = fixture.find('#wb-recur'); el.value = 'weekly'; el.dispatchEvent(new Event('change', { bubbles: true })); })()`);
  await t.click('[data-wb-submit="save"]');
  await t.wait(`fixture.rows().find(r => r.id === 'private-a')?.recur === 'weekly'`, 'weekly recurrence saved');
  await t.click('[data-act="routines"]');
  await t.click('[data-act="routine-test"][data-rule="park"]');
  await t.wait(`!fixture.find('[data-act="routine-enable"][data-rule="park"]')?.disabled`, 'park routine tested');
  await t.click('[data-act="routine-enable"][data-rule="park"]');
  await t.wait(`!!fixture.find('[data-act="routine-pause"][data-rule="park"]')`, 'park routine enabled');
  await t.click('#sheet-close-btn');
  await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed routines sheet');

  // 1st explicit deferral via Tasks Move sheet: today -> tomorrow (2026-12-20)
  await t.click('#cmd-bottom-dock [data-tab="tasks"]');
  await t.click('[data-act="open-move"][data-id="private-a"]');
  await t.click('[data-act="move-pick-date"][data-move-date="2026-12-20"]');
  await t.click('#pl-move-apply');
  await t.wait(`fixture.rows().find(r => r.id === 'private-a')?.planDate === '2026-12-20'`, 'first deferral applied');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  assert.ok(!await t.ev(`!!fixture.find('.rt-suggest[data-rule="park"]')`), 'no park prompt after 1 deferral');

  // 2nd explicit deferral via Plan Details date change (also with alarm time set): 2026-12-20 -> 2026-12-22
  await t.click('#cmd-bottom-dock [data-tab="tasks"]');
  await t.click('[data-act="open-workbench"][data-id="private-a"]');
  await t.ev(`(() => {
    const d = fixture.find('#wb-plan-date'), tm = fixture.find('#wb-plan-time');
    d.value = '2026-12-22'; d.dispatchEvent(new Event('change', { bubbles: true }));
    if (tm) { tm.value = '10:30'; tm.dispatchEvent(new Event('change', { bubbles: true })); }
  })()`);
  await t.click('[data-wb-submit="save"]');
  await t.wait(`fixture.rows().find(r => r.id === 'private-a')?.planDate === '2026-12-22'`, 'second deferral applied');
  await t.click('#cmd-bottom-dock [data-tab="planning"]');
  await t.wait(`!!fixture.find('.rt-suggest[data-rule="park"]')`, 'park routine prompted after 2nd deferral');
  await t.click('.rt-suggest[data-rule="park"] [data-act="routine-review"]');
  await t.wait(`!!fixture.find('[data-act="apply-bulk-preview"]') && /Someday/i.test(fixture.text('#sheet-backdrop'))`, 'Review opened park confirmation');
  await t.click('[data-act="apply-bulk-preview"]');
  await t.wait(`fixture.rows().find(r => r.id === 'private-a')?.kind === 'parked' && !fixture.find('.rt-suggest[data-rule="park"]')`, 'series parked and prompt cleared');
  assert.deepEqual(await t.ev(`JSON.parse(localStorage.getItem('theo_cmd_routines_v1')).deferrals`), [], 'deferral counter reset after parking');
};

ui.multitab = async t => {
  await online(t);
  await synced(t);
  const tab2 = await t.openTab('?tab=planning');
  try {
    await offline(t);
    await tab2.network(true);
    await t.click('[data-act="open-workbench"][data-id="private-a"]');
    await t.input('Tab1 offline lathe', '#wb-title');
    await t.click('[data-wb-submit="save"]');
    await t.wait(`fixture.rows().some(r => r.id === 'private-a' && r.title === 'Tab1 offline lathe')`, 'Tab 1 saved offline edit');

    const peer = t.relay.rows.find(r => r.id === 'private-a');
    Object.assign(peer, { title: 'Remote conflicting lathe', updatedAt: now + 60000 });
    t.relay.accounts.get(A).updatedAt = peer.updatedAt;

    await tab2.network(false);
    await reconnect(t);
    await checkStatus(t, /needs review/i, 'Tab 1 detected conflict');

    // Focus/resume Tab 2 after storage events fired and verify Tab 2 preserves needs-review without overwriting RECOVERY_KEY.
    await tab2.ev('window.dispatchEvent(new Event("focus")); document.dispatchEvent(new Event("visibilitychange")); true');
    await sleep(400);
    const journalAfterTab2 = await t.ev(`JSON.parse(localStorage.getItem('theo_cmd_recovery_v1'))`);
    assert.equal(journalAfterTab2.review.length, 1, 'Tab 2 must not wipe needs-review conflict from RECOVERY_KEY');
    const tab2SyncState = await tab2.ev('document.querySelector("#btn-sync-now")?.dataset.syncState');
    assert.equal(tab2SyncState, 'needs-review', 'Tab 2 reflects needs-review status');
  } finally {
    await tab2.close();
  }
};

ui['cold-notif'] = async t => {
  // Add a task ONLY on the remote relay, absent from local storage before cold boot, plus SW pending_nav entry.
  t.relay.rows.push(task('remote-only', 'Remote push task'));
  await t.ev(`caches.open('${nav}').then(c => c.put('./__theo_cmd_pending_nav.json', new Response(JSON.stringify({ tab: 'tasks', taskId: 'remote-only', ts: Date.now() }))))`);
  await t.go('?tab=tasks&taskId=remote-only');
  await until(() => t.relay.calls.some(c => c.op === 'get_control'), 'cold start synced with relay');
  await t.wait(`!!fixture.find('#wb-title') && document.querySelector('#wb-task-id')?.value === 'remote-only'`, 'opened remote-only task after initial sync');
  await sleep(300);
  assert.ok(await t.ev(`!!fixture.find('#wb-title') && !fixture.find('#tk-nav-notice')`), 'sheet stayed open with no false missing-plan banner');
};

ui['migrate-isolation'] = async t => {
  // Start unpaired with private unpaired work AND a pre-existing stashed vault for Owner B.
  const ownerBTag = crypto.createHash('sha256').update('planner-fit-owner:' + B).digest('hex').slice(0, 16);
  const unpairedLedger = { ...ledger, reminders: [task('unpaired-secret', 'Unpaired secret kiln')] };
  const vaultBLedger = { reminders: [task('vault-b-task', 'Vault B pending')], deletedIds: [], teamRoster: [], dailyScores: {}, updatedAt: now - 1000 };
  const vaultBJournal = { v: 1, owner: ownerBTag, deviceId: 'dev_testb1', seq: 1, attempt: 0, opId: JSON.stringify([ownerBTag, 'dev_testb1', 1]), active: null, base: { reminders: [], deletedIds: [], teamRoster: [], dailyScores: {}, updatedAt: 0 }, pending: vaultBLedger, sent: null, review: [], error: null, syncedAt: null };
  await t.ev(`(() => {
    localStorage.removeItem('${KEY}');
    localStorage.setItem('theo_cmd_live_owner_v1', 'unpaired');
    localStorage.setItem('${STORE}', ${J(J(unpairedLedger))});
    localStorage.setItem('theo_cmd_capture_draft_v1', 'Unpaired secret draft');
    localStorage.setItem('theo_cmd_vault_v1:${ownerBTag}', JSON.stringify({
      v: 1, owner: '${ownerBTag}', savedAt: ${now},
      items: { '${STORE}': ${J(J(vaultBLedger))}, 'theo_cmd_recovery_v1': ${J(J(vaultBJournal))} }
    }));
  })()`);
  const migPayload = {
    v: 1, app: 'planner', oldPushDeviceId: '', ts: now,
    kv: {
      [KEY]: B,
      [STORE]: { reminders: [task('migrated-b', 'Migrated B task')], deletedIds: [], teamRoster: [], dailyScores: {}, updatedAt: now }
    }
  };
  const encoded = Buffer.from(J(migPayload), 'utf8').toString('base64url');
  await t.go('#migrate=' + encoded);
  await until(() => t.relay.calls.some(c => c.key === B && c.op === 'get_control'), 'Owner B synced after migration');
  await synced(t);
  const bTitles = (await t.rows()).map(r => r.title);
  assert.ok(bTitles.includes('Migrated B task') && bTitles.includes('Vault B pending'), 'migrated and existing vault B tasks both preserved');
  assert.doesNotMatch(await t.ev(`[${body}, ${draft}, JSON.stringify(fixture.rows())].join(' ')`), /Unpaired secret/i, 'unpaired data leaked into Owner B');
  assert.doesNotMatch(J(t.relay.calls.filter(c => c.key === B)), /Unpaired secret|unpaired-secret/i, 'unpaired data uploaded to Owner B relay');
  const stashedUnpaired = await t.ev(`localStorage.getItem('theo_cmd_vault_v1:unpaired') || ''`);
  assert.match(stashedUnpaired, /Unpaired secret kiln/, 'unpaired live data preserved in unpaired vault');
};

// Record from navigation start, not from DOMContentLoaded. A second animation
// frame allows a paint of the populated Today view or the trusted edit.
function trace() {
  const painted = cb => requestAnimationFrame(() => requestAnimationFrame(cb));
  fixture.timing = {};
  function today() {
    const el = fixture.find('#view-planning');
    if (!el?.innerText.includes('Cobalt lathe') || !fixture.find('#capture-input')) return requestAnimationFrame(today);
    requestAnimationFrame(() => {
      if (!fixture.visible(el) || !el.innerText.includes('Cobalt lathe')) return requestAnimationFrame(today);
      fixture.timing.today = performance.now();
    });
  }
  requestAnimationFrame(today);
  document.addEventListener('beforeinput', e => {
    if (!e.isTrusted || e.target.id !== 'capture-input' || e.data !== 'K') return;
    painted(() => {
      const r = e.target.getBoundingClientRect();
      if (e.target.value === 'K' && document.activeElement === e.target && r.bottom <= innerHeight && r.top >= 0 &&
          document.elementFromPoint(r.x + r.width / 2, r.y + r.height / 2) === e.target) {
        fixture.timing.input = performance.now() - e.timeStamp;
      }
    });
  }, true);
}
ui.performance = async t => {
  await online(t);
  await offline(t);
  await t.S('Page.addScriptToEvaluateOnNewDocument', { source: '(' + trace + ')()' });
  const samples = [];
  for (let i = 0; i < perf.repeats; i++) {
    await t.go('?tab=planning');
    assert.ok(t.env.fromWorker && !await t.ev('navigator.onLine'), 'each sample must be a warm local shell');
    await t.wait('fixture.timing?.today > 0', 'visible Today after reload');
    await t.input('K');
    await t.wait('fixture.timing.input > 0', 'visible trusted input');
    samples.push(await t.ev('fixture.timing'));
    await t.ev(`(() => { const el=fixture.find('#capture-input'); el.value=''; el.dispatchEvent(new Event('input',{bubbles:true})); })()`);
  }
  const p95 = k => samples.map(x => x[k]).sort((a,b) => a-b)[perf.rank-1];
  const today = p95('today'), input = p95('input');
  report.performance = { ...perf, samples, today, input, reference: {
    cpu: os.cpus()[0].model.trim(), threads: os.cpus().length, ramGiB: Math.round(os.totalmem()/2**30),
    os: [os.platform(), os.release(), os.arch()].join(' '), node: process.version, browser: report.browser,
    viewport: '390x844 DPR 2, headless, GPU off', fixture: '5 plans, offline, controller warm, fresh navigation',
    measurement: 'navigation start and trusted beforeinput event timestamp through the frame after visible content'
  } };
  console.log(J(report.performance.reference));
  console.log('30 warm samples, p95 Today ' + today.toFixed(1) + ' ms, input ' + input.toFixed(1) + ' ms');
  assert.equal(samples.length, 30);
  assert.ok(today < perf.todayMs && input < perf.inputMs, 'missed p95 threshold');
};

async function main() {
  assert.deepEqual(Object.keys({ ...logic, ...ui }).sort(), Object.keys(cases).sort(), 'all cases wired');
  const names = ONLY.length ? [...new Set(ONLY.flatMap(n => n === 'quota' ? Object.keys(quota) : [n]))] : Object.keys(cases);
  for (const name of names) assert.ok(Object.hasOwn(cases, name), 'unknown case ' + name);
  if (flag('--list')) return names.forEach(n => console.log(n + '  ' + cases[n]));
  const out = path.resolve(arg('--out') || path.join(os.tmpdir(), 'planner-installed-' + Date.now()));
  for (const root of [APP_ROOT, path.resolve(__dirname, '..')]) assert.ok(path.relative(root, out).startsWith('..'), 'use a temporary output directory');
  fs.mkdirSync(out, { recursive: true });
  const output = path.join(out, 'installed.json');
  report.app = APP_ROOT;
  report.revision = execFileSync('git', ['rev-parse','HEAD'], { cwd: APP_ROOT, encoding: 'utf8', windowsHide: true }).trim();
  report.dirty = !!execFileSync('git', ['status','--porcelain','--','js','css','sw.js','manifest.json','index.html'], { cwd: APP_ROOT, windowsHide: true }).length;
  const alarmFixture = (enabled, includeFuture = false) => ({ permission: 'granted', initial: { ...ledger,
    notifPrefs: { enabled: true, tasks: enabled, prayers: false, score: false, chime: false, updatedAt: now - 5000 },
    reminders: [
      ...ledger.reminders,
      task('fixed', 'Check alarm', { hasAlarm: true, dueAt: now + 60000 }),
      ...(includeFuture ? [task('future-alarm', 'Future check alarm', { hasAlarm: true, dueAt: now + 600000 })] : [])
    ]
  } });
  const options = {
    upgrade: { prior: true }, fonts: { noFonts: true },
    auth: { audit: true },
    signout: { audit: true },
    insets: { standalone: true, iphone: true, initial: { ...ledger,
      reminders: Array.from({ length: 24 }, (_, i) => task('spacing-' + i, 'Review item ' + i)) } },
    clock: { standalone: true, iphone: true, initial: { ...ledger, reminders: [...ledger.reminders, task('long-press', 'Inspect the long press line',
      { taskToken: 'tok', notes: 'Bring the gauge. '.repeat(20), checklist: Array.from({ length: 12 }, (_, i) => ({ id: 's' + i, text: 'Step ' + (i + 1), done: false })) })] } },
    standalone: { standalone: true },
    permission: alarmFixture(true, true), delivery: alarmFixture(true), muted: alarmFixture(false)
  };
  options.legacyClock = { ...options.clock, iphone: 'legacy' };
  let harness;
  try {
    for (const name of names) {
      try {
        if (logic[name]) await logic[name]();
        else {
          harness ||= await start();
          report.browser = harness.version;
          await harness.scenario(ui[name], Object.hasOwn(quota, name) ? { audit: true } : options[name]);
        }
        report.tests[name] = { pass: true };
        console.log('[PASS] ' + name);
      } catch (e) {
        report.tests[name] = { pass: false, error: e.message };
        console.error('[FAIL] ' + name + ' ' + e.stack.split('\n').slice(0, 5).join('\n'));
        process.exitCode = 1;
      }
      fs.writeFileSync(output, JSON.stringify(report, null, 2));
    }
  } finally { await harness?.close(); }
  console.log(Object.values(report.tests).filter(t => t.pass).length + '/' + names.length + ' passed. ' + output);
}
main().catch(e => { console.error(e); process.exitCode = 1; });
