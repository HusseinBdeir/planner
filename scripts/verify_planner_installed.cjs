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
const { cases, ledger, now, share, perf, task, previous } = require('./verify_planner_installed_cases.cjs');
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
    assert.match(file, /^(?:index\.html|manifest\.json|js\/[\w/]+\.js|css\/[\w-]+\.css|icon[-\w]*\.(?:png|svg))$/);
    assert.equal(hash, crypto.createHash('sha256').update(asset(file)).digest('hex'), 'stale cached bytes for ' + file);
    found.add(file);
  }
  const linked = [...String(asset('index.html')).matchAll(/(?:src|href)=["'](?:\.\/)?((?:js|css)\/[^"'?]+\.(?:css|js))/g)];
  for (const file of ['index.html', 'js/app.js', 'manifest.json', ...linked.map(m => m[1])]) assert.ok(found.has(file), 'offline shell missing ' + file);
}

ui.upgrade = async t => {
  await online(t);
  assert.match(await t.ev('navigator.serviceWorker.controller.scriptURL'), /sw\.js\?v=45\.7\.0$/);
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
    const old = await caches.open('bhf-planner-v45.7.0');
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
  assert.ok(!await t.ev('caches.has("bhf-planner-v45.7.0")'), 'retire previous cache at release');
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
  await t.click('[data-act="sheet-close"]');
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
  const stale = { endpoint: 'https://push.invalid/sub', keys: { auth: 'fake', p256dh: 'fake' } };
  await t.ev(`localStorage.setItem('theo_command_push_v1', ${J(J(stale))})`);
  const pref = await t.ev(`JSON.stringify(JSON.parse(localStorage.${STORE}).notifPrefs)`);
  await t.ev(`fixture.permission = 'denied'; fixture.offset = 120000; fixture.resume()`);
  await t.click('#btn-push-toggle');
  await t.wait(`/blocked|denied/i.test(fixture.text('#notif-device-status'))`, 'revoked permission on resume');
  assert.doesNotMatch(await t.ev(`fixture.text('#notif-device-status')`), /receives Planner alerts|refresh this device/i);
  assert.equal(await t.ev('fixture.asks'), 0);
  assert.deepEqual(await t.ev('fixture.notices'), []);
  const alarm = (await t.rows()).find(r => r.id === 'fixed');
  assert.ok(alarm.hasAlarm && alarm.dueAt === now + 60000);
  assert.equal(await t.ev(`JSON.stringify(JSON.parse(localStorage.${STORE}).notifPrefs)`), pref);
  assert.ok(!t.relay.calls.some(c => /schedule_timer|send_push/.test(c.op)));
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
  await t.S('Emulation.setSafeAreaInsetsOverride', { insets: { top: 44, bottom: 34 } });
  await t.go('?tab=planning&capture=1');
  assert.ok(await t.ev('document.documentElement.classList.contains("ios-standalone")'));
  const bounds = await t.ev(`(() => {
    const dock = [...document.querySelectorAll('#cmd-bottom-dock button span:first-of-type')];
    return [fixture.find('#btn-push-toggle').getBoundingClientRect().top, ...dock.map(e => e.getBoundingClientRect().bottom)];
  })()`);
  assert.ok(bounds.length === 6 && bounds[0] >= 44 && bounds.slice(1).every(y => y > 0 && y <= 810), 'controls outside safe area ' + J(bounds));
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
  const alarmFixture = enabled => ({ permission: 'granted', initial: { ...ledger,
    notifPrefs: { enabled: true, tasks: enabled, prayers: false, score: false, chime: false, updatedAt: now - 5000 },
    reminders: [...ledger.reminders, task('fixed', 'Check alarm', { hasAlarm: true, dueAt: now + 60000 })]
  } });
  const options = {
    upgrade: { prior: true },
    auth: { audit: true },
    signout: { audit: true },
    insets: { standalone: true },
    standalone: { standalone: true },
    permission: alarmFixture(true), delivery: alarmFixture(true), muted: alarmFixture(false)
  };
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
