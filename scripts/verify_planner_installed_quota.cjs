'use strict';
// Run with verify_planner_installed.cjs --only quota (or any one quota-* name).
// Real app sign-in, storage, edit, resume and relay paths. Only the selected
// localStorage writes throw. In particular, reads and cleanup still work.
const assert = require('node:assert/strict');
const { createHash } = require('node:crypto');
const { J, sleep } = require('./verify_planner_layout.cjs');
const { A, B, KEY, STORE, until } = require('./verify_planner_installed_harness.cjs');
const owner = createHash('sha256').update('planner-fit-owner:' + A).digest('hex').slice(0, 16);
const live = 'theo_cmd_live_owner_v1', vault = 'theo_cmd_vault_v1:' + owner;
const journal = 'theo_cmd_recovery_v1', mirror = 'theo_personal_ledger_v1';
const edit = { id: 'private-a', title: 'Private azure spindle' };
const changed = row => row.id === edit.id && row.title === edit.title;
const gated = `!localStorage.getItem('${KEY}') && !!fixture.find('#planner-auth-gate')`;

function inject(keys, match) {
  const real = Storage.prototype.setItem;
  fixture.faults = [];
  Storage.prototype.setItem = function (key, value) {
    if (this === localStorage && keys.includes(key) && String(value).includes(match)) {
      fixture.faults.push(key);
      throw new DOMException('Synthetic full storage', 'QuotaExceededError');
    }
    return real.call(this, key, value);
  };
  fixture.freeSpace = () => { Storage.prototype.setItem = real; };
}
const block = (t, keys, match = edit.title) => t.ev(`(${inject})(${J(keys)}, ${J(match)})`);

async function editOffline(t, keys) {
  if (keys) await block(t, keys);
  await t.click('[data-act="open-workbench"][data-id="private-a"]');
  await t.input(edit.title, '#wb-title');
  await t.click('[data-wb-submit="save"]');
  await t.wait(`!fixture.find('#wb-title') && fixture.text('#view-planning').includes(${J(edit.title)})`, 'edit visible in the running app');
  assert.ok(!t.relay.rows.some(changed), 'offline edit already present remotely');
}

async function pair(t, key, blockedKey) {
  t.relay.revoked = false;
  t.relay.pair = key;
  const start = t.relay.calls.length;
  if (blockedKey) await t.ev('fixture.faults.length = 0');
  await t.ev("location.hash = 'auth_code=123456'");
  await until(() => t.relay.calls.slice(start).some(c => c.key === key && c.op === 'patch'), 'pairing probe reached mock');
  if (blockedKey) {
    await t.wait(`fixture.faults.includes('${blockedKey}')`, 'quota fault exercised during pairing: ' + blockedKey);
    await t.wait(`${gated} && /storage|space|full/i.test(fixture.text('#planner-auth-gate'))`, 'unsafe owner change refused visibly');
    assert.ok(!t.relay.calls.slice(start).some(c => c.op === 'get_control'), 'started syncing after failed owner change');
    assert.doesNotMatch(await t.ev('document.body.innerText'), /azure|Cobalt/i);
  } else {
    await t.wait(`localStorage.getItem('${KEY}') === '${key}' && !fixture.find('#planner-auth-gate')`, 'successful re-pair');
    await until(() => t.relay.calls.slice(start).some(c => c.key === key && c.op === 'get_control'), 'new owner sync');
  }
}

async function verifyPending(t, opId, pairedAgain = false) {
  if (pairedAgain && t.relay.rows.some(changed)) return;
  // A legacy mirror alone is insufficient: the exact operation must still
  // belong to A, in either A's live journal or A's saved vault.
  const records = await t.ev(`(() => {
    const v = JSON.parse(localStorage.getItem('${vault}'));
    const copies = [];
    if (localStorage.getItem('${live}') === '${owner}') copies.push(localStorage.getItem('${journal}'));
    if (v?.owner === '${owner}') copies.push(v.items['${journal}']);
    return copies.filter(Boolean).map(s => JSON.parse(s));
  })()`);
  assert.ok(records.some(r => r.owner === owner && r.opId === opId && r.pending?.reminders?.some(changed)),
    'lost the last owner-scoped copy of A’s pending operation');
  assert.ok(!t.relay.rows.some(changed), 'unpaired change escaped to relay');
}

module.exports = ({ online, offline, reconnect, synced, syncedOnce }) => {
  async function prepare(t) {
    // An already paired installation. Never re-seed on restart.
    await t.ev(`localStorage.setItem('${live}', '${owner}')`);
    await online(t);
    await synced(t);
    await t.wait(`JSON.parse(localStorage.getItem('${journal}'))?.owner === '${owner}'`, 'initial owner journal');
    await offline(t);
  }

  async function revoke(t) {
    t.relay.revoked = true;
    await reconnect(t);
    await t.wait(gated, 'mock 401 locked the app');
    assert.doesNotMatch(await t.ev('document.body.innerText'), /azure|Cobalt/i);
  }

  async function handoff(t, key, revokeMarker = false) {
    await prepare(t);
    await editOffline(t);
    const opId = await t.ev(`JSON.parse(localStorage.getItem('${journal}')).opId`);
    assert.ok(opId, 'offline edit has a durable operation ID');
    await verifyPending(t, opId);
    if (key === vault) await block(t, [vault]);
    if (revokeMarker) await block(t, [live], 'unpaired');
    await revoke(t);
    if (key === vault || revokeMarker) assert.ok(await t.ev(`fixture.faults.includes('${key}')`), 'revocation fault not exercised');
    await verifyPending(t, opId);
    if (revokeMarker) {
      // A stale marker can make A skip its vault. The next sign-out then
      // overwrites that vault with the older copy from the relay.
      await t.ev('fixture.freeSpace()');
      await pair(t, A);
      await sleep(300);
      await offline(t);
      await revoke(t);
      await verifyPending(t, opId, true);
    } else {
      if (key !== vault) await block(t, [key], key === live ? owner : edit.title);
      // A failed stash blocks a switch to B. A failed restore blocks A itself.
      await pair(t, key === vault ? B : A, key);
      await verifyPending(t, opId);
      await t.ev('fixture.freeSpace()');
    }
    await pair(t, B);
    for (let n = 0; n < 2; n++) {
      if (n) await t.restart();
      await synced(t);
      assert.equal(await t.ev(`localStorage.getItem('${KEY}')`), B);
      assert.doesNotMatch(await t.ev(`[document.body.innerText, fixture.find('#capture-input')?.value,
        ...${J([STORE, mirror, journal])}.map(k => localStorage.getItem(k))].join(' ')`), /azure|Cobalt|private-a/i, 'A exposed to B');
      assert.doesNotMatch(J(t.relay.calls.filter(c => c.key === B)), /azure|Cobalt|private-a/i, 'A sent to B');
      await verifyPending(t, opId, revokeMarker);
    }
    await offline(t);
    await revoke(t);
    await verifyPending(t, opId, revokeMarker);
    await pair(t, A);
    await syncedOnce(t, edit);
  }

  async function unsaved(t, keys) {
    await prepare(t);
    await editOffline(t, keys);
    assert.deepEqual([...new Set(await t.ev('fixture.faults'))].sort(), [...keys].sort(), 'expected quota faults');
    for (const key of keys) assert.ok(!await t.ev(`localStorage.getItem('${key}')?.includes(${J(edit.title)})`), 'write unexpectedly persisted');
    const status = "fixture.find('#btn-sync-now')";
    await t.wait(`${status}?.dataset.syncState === 'not-saved'`, 'failed write visibly marked Not saved');
    assert.match(await t.ev('fixture.text("#btn-sync-now")'), /not saved/i);
    assert.match(await t.ev(`${status}.getAttribute('aria-label')`), /storage|space|full/i);
    if (keys.includes(STORE)) {
      await t.ev('fixture.resume()');
      await sleep(300);
      assert.match(await t.ev('fixture.text("#btn-sync-now")'), /not saved/i);
      assert.ok((await t.ev('fixture.text("#view-planning")')).includes(edit.title));
    } else {
      assert.ok((await t.rows()).some(changed));
      await t.restart('?tab=planning');
      await t.wait(`!navigator.onLine && !!${status}`, 'offline status after restart');
      assert.ok((await t.rows()).some(changed), 'offline restart discarded the ledger edit');
    }
    const claimed = /\bsynced\b/i.test(await t.ev('fixture.text("#btn-sync-now")'));
    assert.ok(!t.relay.rows.some(changed));
    if (keys.includes(STORE)) return assert.ok(!claimed, 'claimed Synced for an edit only in memory');

    // Observe both symptoms. A stale journal can report Synced on restart,
    // then overwrite the surviving ledger edit on the first successful read.
    await reconnect(t);
    await until(async () => t.relay.rows.some(changed) || !(await t.rows()).some(changed), 'recover ledger edit after reconnect');
    const issues = [];
    if (claimed) issues.push('claimed Synced before acknowledgement');
    if (!(await t.rows()).some(changed)) issues.push('reconnect discarded the surviving ledger edit');
    assert.ok(!issues.length, issues.join(', '));
    await syncedOnce(t, edit);
  }

  return {
    'quota-stash': t => handoff(t, vault),
    'quota-revoke-marker': t => handoff(t, live, true),
    'quota-restore': t => handoff(t, journal),
    'quota-marker': t => handoff(t, live),
    'quota-journal': t => unsaved(t, [journal]),
    'quota-memory': t => unsaved(t, [STORE, mirror, journal])
  };
};
