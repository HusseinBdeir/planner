'use strict';
const assert = require('node:assert/strict');
const path = require('node:path');
const vm = require('node:vm');
const { APP_ROOT, J } = require('./verify_planner_layout.cjs');
const { asset } = require('./verify_planner_installed_harness.cjs');
const { now, today, task, ledger, manifest: expected, share, rules: sample } = require('./verify_planner_installed_cases.cjs');
const reload = x => JSON.parse(J(x));
const moduleFor = name => require(path.join(APP_ROOT, 'js', 'planning', name + '.js'));

function manifest() {
  const m = JSON.parse(asset('manifest.json'));
  assert.equal(m.display, 'standalone');
  for (const [name, url] of Object.entries(expected.shortcuts)) {
    assert.equal(m.shortcuts.filter(s => s.name === name && s.url === url).length, 1, name + ' shortcut');
  }
  for (const [k, v] of Object.entries(expected.share_target)) assert.deepEqual(m.share_target[k], v, 'share_target.' + k);
  assert.ok(['application/x-www-form-urlencoded', 'multipart/form-data'].includes(m.share_target.enctype));
}

// Run the actual SW event listeners with a fully in-memory OS and CacheStorage.
// Recreate the worker global between deliveries while keeping the cache.
async function worker() {
  const base = 'https://planner.invalid/', cache = new Map(), displays = [], closed = [], windows = [], badges = [];
  function load() {
    const handlers = {};
    const self = {
      location: new URL(base), addEventListener(type, fn) { handlers[type] = fn; },
      navigator: { async setAppBadge(n) { badges.push(n); }, async clearAppBadge() { badges.push(0); } },
      registration: {
        scope: base,
        async showNotification(title, opts) { displays.push({ title, ...opts }); },
        async getNotifications({ tag } = {}) {
          return displays.filter(d => !tag || d.tag === tag).map(d => ({ tag: d.tag, close() { closed.push(d.tag); } }));
        }
      },
      clients: { async matchAll() { return []; }, async openWindow(url) { windows.push(url); } }
    };
    const caches = { async open(name) { return {
      async match(k) { return cache.get(name + new URL(k, base))?.clone(); },
      async put(k, resp) { cache.set(name + new URL(k, base), resp.clone()); },
      async delete(k) { return cache.delete(name + new URL(k, base)); }
    }; } };
    vm.runInNewContext(String(asset('sw.js')), { self, caches, URL, URLSearchParams, Request, Response, console });
    return async (type, event) => {
      const jobs = [];
      handlers[type]({ ...event, waitUntil(p) { jobs.push(p); }, respondWith(p) { jobs.push(p); } });
      assert.ok(jobs.length, 'worker ignored ' + type);
      return (await Promise.all(jobs))[0];
    };
  }
  const dispatch = load();
  const alert = { title: 'Packing list', taskId: 'target', tag: 'cmd-timer-target', alertKey: 'due-1', tab: 'tasks' };
  const push = { data: { json: () => alert } };
  const local = { data: { type: 'show-notification', payload: alert } };
  await Promise.all([dispatch('push', push), dispatch('message', local)]);
  const again = load();
  await again('push', push);
  await again('message', local);
  // A platform may require a silent replacement on push. It must reuse
  // the original tag, with no second interruption or separate inbox entry.
  assert.equal(displays[0]?.tag, alert.tag);
  assert.ok(!displays[0].silent);
  assert.ok(displays.slice(1).every(n => n.silent && !n.renotify && n.tag === alert.tag));
  const inbox = [...cache.entries()].find(([k]) => k.endsWith('__theo_cmd_unread_notifs.json'));
  assert.equal((await inbox[1].clone().json()).items.length, 1);
  await again('message', { data: { type: 'show-notification', payload: {
    ...alert, alertKey: 'due-2', taskId: 'another', tag: 'cmd-timer-another'
  } } });
  assert.deepEqual(displays.filter(n => !n.silent).map(n => n.tag), [alert.tag, 'cmd-timer-another']);
  const click = data => again('notificationclick', { notification: { close() {}, tag: alert.tag, data } });
  await click(displays[0].data);
  await click({ url: 'https://outside.invalid/?task=private&token=unsafe' });
  assert.deepEqual(windows, ['./?tab=tasks&taskId=target', './?tab=planning']);
  const response = await again('fetch', { request: new Request(base + 'share-target', {
    method: 'POST', body: new URLSearchParams(share)
  }) });
  assert.equal(response.status, 303);
  assert.equal(response.headers.get('location'), base + '?tab=planning&capture=1#planner-share=' + encodeURIComponent(Object.values(share).join(' ')));
  const malformedShare = await again('fetch', { request: { url: base + 'share-target', method: 'POST', async formData() { throw new TypeError('Malformed multipart body'); } } });
  assert.equal(malformedShare.status, 303);
  assert.equal(malformedShare.headers.get('location'), base + '?tab=planning&capture=1');

  // Sign-out delivery retirement: clear receipts, unread inbox and pending nav,
  // silence retired remote push endpoints across worker restarts without leaking
  // former-owner data, then restore delivery only on explicit re-enable.
  await again('message', { data: { type: 'planner-reset-delivery', retire: true } });
  assert.ok(![...cache.keys()].some(k => /__(?:planner_delivery_receipts|theo_cmd_(?:pending_nav|unread_notifs))\.json$/.test(k)), 'sign-out cleared receipts and inbox');
  assert.ok([...cache.keys()].some(k => k.endsWith('__planner_delivery_retired.json')), 'retired marker persisted');
  assert.equal(badges[badges.length - 1], 0, 'badge cleared on sign-out');
  const beforeRetiredCount = displays.length;
  const secretPush = { data: { json: () => ({ title: 'Secret cobalt ledger', body: 'Confidential wire', taskId: 'private-a', tag: 'cmd-secret', alertKey: 'due-secret', tab: 'tasks' }) } };
  await again('push', secretPush);
  const restarted = load();
  await restarted('push', secretPush);
  const retiredNotices = displays.slice(beforeRetiredCount);
  assert.equal(retiredNotices.length, 2, 'WebKit push ack maintained while retired');
  for (const n of retiredNotices) {
    assert.equal(n.tag, 'planner-retired');
    assert.equal(n.silent, true);
    assert.doesNotMatch(J(n), /Secret|cobalt|Confidential|private-a/i, 'retired push leaked former-owner payload');
  }
  assert.ok(closed.filter(t => t === 'planner-retired').length >= 2, 'retired push closed immediately');
  assert.ok(![...cache.keys()].some(k => k.endsWith('__theo_cmd_unread_notifs.json')), 'retired push wrote no unread inbox');
  await restarted('message', { data: { type: 'planner-enable-delivery' } });
  assert.ok(![...cache.keys()].some(k => k.endsWith('__planner_delivery_retired.json')), 'enable cleared retired marker');
  await restarted('push', { data: { json: () => ({ title: 'Fresh owner alert', taskId: 'target', tag: 'cmd-fresh', alertKey: 'due-fresh', tab: 'tasks' }) } });
  assert.equal(displays[displays.length - 1].tag, 'cmd-fresh');
  assert.equal(displays[displays.length - 1].silent, false);
}

function recovery() {
  const R = moduleFor('recovery');
  const owner = { owner: 'account-a', deviceId: 'phone', base: ledger };
  const initial = R.open(null, owner);
  const r = task('kiln', 'Blue kiln', { updatedAt: now, hasAlarm: true, dueAt: now + 600000 });
  const save = R.record(initial, { reminders: [r] }, now);
  assert.equal(R.status(save), 'saved-here');
  const first = R.begin(save, now);
  assert.ok(first.opId && first.ticket);
  assert.deepEqual(first.ledger.reminders, [r]);
  assert.equal(R.status(first.journal), 'syncing');
  assert.ok(!R.begin(first.journal, now).ledger);
  const fork = R.open(reload(first.journal), owner);
  const retry = R.begin(R.incoming(fork, ledger, now + 1), now + 2);
  assert.equal(retry.opId, first.opId);
  assert.notEqual(retry.ticket, first.ticket);
  assert.deepEqual(retry.ledger.reminders, [r]);
  assert.deepEqual(R.ack(retry.journal, first.ticket, now + 3), retry.journal);
  const lost = R.fail(retry.journal, retry.ticket, 'network');
  assert.equal(R.status(lost), 'saved-here');
  const echo = R.incoming(R.open(reload(lost), owner), retry.ledger, now + 4);
  assert.equal(R.status(echo), 'synced');
  assert.ok(!R.begin(echo, now + 5).ledger, 'confirmed echo must not create a new write');
  assert.deepEqual(R.current(echo).reminders.filter(x => x.id === r.id), [r]);

  const edited = { ...r, title: 'Green kiln', updatedAt: now + 10 };
  const newer = R.record(first.journal, { reminders: [edited] }, now + 10);
  for (const state of [R.ack(newer, first.ticket, now + 11), R.incoming(R.open(reload(newer), owner), first.ledger, now + 11)]) {
    assert.equal(R.status(state), 'saved-here');
    const next = R.begin(state, now + 12);
    assert.notEqual(next.opId, first.opId);
    assert.deepEqual(next.ledger.reminders, [edited]);
    const done = R.ack(next.journal, next.ticket, now + 13);
    assert.deepEqual(R.ack(done, next.ticket, now + 14), done);
    assert.equal(R.status(done), 'synced');
    assert.deepEqual(R.current(done).reminders.filter(x => x.id === r.id), [edited]);
  }
  const revoked = R.fail(first.journal, first.ticket, 'auth');
  const other = R.open(reload(revoked), { ...owner, owner: 'account-b' });
  assert.deepEqual(R.current(other).reminders, []);
  assert.deepEqual(R.incoming(other, first.ledger, now + 1, owner.owner), other, 'late A read changed B');
  assert.deepEqual(R.ack(other, first.ticket, now + 1), other, 'late A acknowledgement changed B');
  assert.deepEqual(R.fail(other, first.ticket, 'auth'), other, 'late A failure changed B');
  assert.equal(R.begin(R.open(reload(revoked), owner), now + 1).opId, first.opId);

  const laptop = R.open(null, { ...owner, deviceId: 'laptop' });
  const local = { ...ledger.reminders[0], title: 'Blue lathe', updatedAt: now };
  const remote = { ...local, title: 'Green lathe' }; // concurrent edits with equal timestamps
  const theirs = R.begin(R.record(laptop, { reminders: [remote] }, now), now);
  assert.notEqual(theirs.opId, first.opId);
  const mine = R.record(initial, { reminders: [local] }, now);
  const conflict = R.open(reload(R.incoming(mine, theirs.ledger, now)), owner);
  assert.equal(R.status(conflict), 'needs-review');
  assert.equal(conflict.review.length, 1);
  const [issue] = conflict.review;
  assert.deepEqual([issue.local, issue.remote], [local, remote]);
  assert.ok(!R.begin(conflict, now).ledger);
  assert.equal(R.current(R.resolve(conflict, issue.key, 'remote', now)).reminders.find(x => x.id === local.id).title, remote.title);
  const accept = R.begin(R.resolve(conflict, issue.key, 'local', now), now + 1);
  assert.equal(accept.ledger.reminders[0].title, local.title);
  assert.ok(accept.ledger.reminders[0].updatedAt > remote.updatedAt);
  const deleted = R.incoming(mine, { deletedIds: [local.id] }, now);
  assert.equal(R.status(deleted), 'needs-review');
  assert.ok(!R.current(deleted).reminders.some(x => x.id === local.id));
  assert.equal(R.status(R.resolve(deleted, deleted.review[0].key, 'local', now)), 'needs-review', 'local choice invalid when remote deleted');
  assert.ok(!R.begin(R.resolve(deleted, deleted.review[0].key, 'local', now), now).ledger);
  const acceptDel = R.resolve(deleted, deleted.review[0].key, 'remote', now + 1);
  assert.equal(R.status(acceptDel), 'synced');
  const copied = R.resolve(deleted, deleted.review[0].key, 'copy', now + 2, 'copied-lathe');
  assert.equal(R.status(copied), 'saved-here');
  const copiedTx = R.begin(copied, now + 3);
  assert.equal(copiedTx.ledger.reminders.find(x => x.id === 'copied-lathe')?.kind, 'parked');
  assert.equal(R.status(R.ack(copiedTx.journal, copiedTx.ticket, now + 4)), 'synced');

  // Team roster remote-deleted copy resolution + local-deleted conflict resolution
  const member = { id: 'tm-1', name: 'Karim', role: 'Ops', updatedAt: now };
  const rosterBase = R.open(null, { ...owner, base: { ...ledger, teamRoster: [member] } });
  const rosterEdit = R.record(rosterBase, { ...ledger, teamRoster: [{ ...member, role: 'Lead Ops', updatedAt: now + 5 }] }, now + 5);
  const rosterDel = R.incoming(rosterEdit, { ...ledger, teamRoster: [], deletedIds: ['tm-1'] }, now + 6);
  assert.equal(R.status(rosterDel), 'needs-review');
  const rosterCopy = R.resolve(rosterDel, rosterDel.review[0].key, 'copy', now + 7, 'tm-1-copy');
  assert.equal(R.current(rosterCopy).teamRoster.find(m => m.id === 'tm-1-copy')?.role, 'Lead Ops');

  const localDel = R.record(initial, { reminders: ledger.reminders.filter(x => x.id !== local.id), deletedIds: [local.id] }, now + 10);
  const remoteEditOnLocalDel = R.incoming(localDel, { reminders: [{ ...local, title: 'Remote kept lathe', updatedAt: now + 11 }] }, now + 12);
  assert.equal(R.status(remoteEditOnLocalDel), 'needs-review');
  assert.equal(remoteEditOnLocalDel.review[0].reason, 'local-deleted');
  const keepDeletedTx = R.begin(R.resolve(remoteEditOnLocalDel, remoteEditOnLocalDel.review[0].key, 'local', now + 13), now + 14);
  assert.ok(keepDeletedTx.ledger.deletedIds.includes(local.id));
  assert.equal(R.status(R.ack(keepDeletedTx.journal, keepDeletedTx.ticket, now + 15)), 'synced');
  const keepRemoteOnLocalDel = R.resolve(remoteEditOnLocalDel, remoteEditOnLocalDel.review[0].key, 'remote', now + 13);
  assert.equal(R.status(keepRemoteOnLocalDel), 'synced');
  assert.equal(R.current(keepRemoteOnLocalDel).reminders.find(x => x.id === local.id)?.title, 'Remote kept lathe');

  assert.deepEqual(ledger, R.current(initial));
}

function rules() {
  const A = moduleFor('automation'), { morning, close, series } = sample;
  const clock = hhmm => Date.parse(today + 'T' + hhmm + ':00+02:00');
  const earlier = { ...ledger.reminders[3], seriesId: series.id, recur: 'weekly' };
  const promise = { ...ledger.reminders[4], delegationStatus: 'sent' };
  const alarm = task('fixed', 'Scheduled visit', { hasAlarm: true, dueAt: clock('11:30') });
  const ctx = (time, event = 'open') => ({
    event, fajrAt: clock(morning.fajr),
    model: { now: clock(time), tIso: today, active: [earlier, promise, alarm], completed: [ledger.reminders[2]],
      buckets: { earlier: [earlier, promise], today: [alarm], waiting: [], upcoming: [], someday: [] }, ready: [], plannedToday: 15 }
  });
  const day = ctx(morning.after), before = reload(day);
  const off = A.open(null, 'A');
  assert.deepEqual(A.evaluate(off, day).suggestions, []);
  for (const id of ['fajr', 'promises', 'park']) {
    const preview = A.preview(id, id === 'promises' ? ctx('18:00', 'close') : day, off);
    for (const k of ['trigger', 'scope', 'example']) assert.ok(preview[k]?.trim());
    assert.equal(preview.lastRun, null);
    if (id === 'fajr') assert.deepEqual(preview.suggestions[0].ids, [earlier.id]);
    assert.deepEqual(off, A.open(null, 'A'), 'sample changed opt-in');
  }
  let s = A.configure(off, 'fajr', { enabled: true }, clock('04:00'));
  assert.deepEqual(A.evaluate(s, ctx(morning.before)).suggestions, []);
  s = A.configure(s, 'fajr', { quiet: morning.quiet }, clock('04:05'));
  for (const time of ['06:59', '22:00', '23:59']) assert.deepEqual(A.evaluate(s, ctx(time)).suggestions, []);
  s = A.configure(s, 'promises', { enabled: true }, clock('07:00'));
  const first = A.evaluate(s, day);
  assert.equal(first.suggestions.length, 1);
  const [offer] = first.suggestions;
  assert.equal(offer.allowance, morning.minutes);
  assert.deepEqual(offer.ids, [earlier.id]);
  assert.ok(offer.fresh && offer.proposal.used <= morning.minutes);
  assert.equal(first.state.rules.fajr.lastRun, day.model.now);
  const persisted = A.open(reload(first.state), 'A');
  assert.ok(!A.evaluate(persisted, ctx('07:20', 'resume')).suggestions.some(x => x.fresh));
  const snooze = A.suppress(persisted, offer.key, clock('09:00'), clock('07:30'));
  assert.deepEqual(A.evaluate(A.open(reload(snooze), 'A'), ctx('08:59', 'resume')).suggestions, []);
  assert.equal(A.evaluate(snooze, ctx('09:00', 'resume')).suggestions.length, 1);
  assert.deepEqual(A.evaluate(A.open(reload(snooze), 'B'), day).suggestions, []);
  const paused = A.configure(persisted, 'fajr', { paused: true }, now);
  assert.deepEqual(A.evaluate(paused, day).suggestions, []);
  const recalc = ctx('10:00', 'resume');
  const extra = task('extra', 'Newly flexible', { planDate: '2026-12-18' });
  recalc.model.buckets.earlier.push(extra);
  recalc.model.active.push(extra);
  const [updated] = A.evaluate(persisted, recalc).suggestions;
  assert.deepEqual([...updated.ids].sort(), [earlier.id, extra.id].sort(), 'recompute fit on resume');
  assert.equal(updated.fresh, false, 'recalculation announced a second routine');
  const outstanding = A.evaluate(paused, ctx('18:00', 'close')).suggestions;
  assert.deepEqual(outstanding.map(x => x.ids), [close.unresolved]);
  const removed = A.remove(paused, 'fajr', now);
  assert.ok(!removed.rules.fajr);
  s = A.configure(removed, 'park', { enabled: true }, now);
  for (const n of series.deferrals) {
    if (n) {
      s = A.defer(s, earlier, 'action-' + n, now + n);
      s = A.defer(s, earlier, 'action-' + n, now + n);
    }
    const prompts = A.evaluate(A.open(reload(s), 'A'), ctx('10:01', 'resume')).suggestions;
    assert.equal(prompts.length, series.prompts[n]);
    if (n === 2) assert.deepEqual(prompts[0].ids, [earlier.id]);
  }
  assert.deepEqual(day, before, 'sample or evaluation mutated a plan or explicit alarm');
}
module.exports = { manifest, worker, recovery, rules };
