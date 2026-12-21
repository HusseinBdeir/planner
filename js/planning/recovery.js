(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.PlannerRecovery = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /**
   * Local JSON journal. Persist each returned journal under its account tag.
   * owner = stable opaque tag, deviceId = unique installation ID, never auth keys.
   * Supply deviceId on first open for cross-device uniqueness (default 'local').
   * let j = R.open(saved, {owner, deviceId, base}); // base = last confirmed ledger
   * j = R.record(j, localLedger, now); // also imports unsynced legacy data
   * j = R.incoming(j, docs.personal_ledger || {}, now, owner); // GET before PATCH
   * Pass the owner captured before the fetch. Normalize all reads consistently.
   * Omitted owner means unpaired only. Import a trusted legacy ledger with
   * record, never by adopting another owner's journal as the base.
   * Adopt R.current(j) locally, including remote deletions. j.review contains
   * {key,kind,id,base,local,remote,reason}; null means deleted.
   * const tx = R.begin(j, now); j = tx.journal; // persist BEFORE sending
   * If tx.ledger, send that as patch.personal_ledger. No journal IDs on the wire.
   * Use current(tx.journal) for the full UI/delegation view, not the delta.
   * j = R.ack(j, tx.ticket, now) or R.fail(j, tx.ticket, 'offline'|'auth'|'network').
   * Use the latest j in callbacks. Restart/retry with GET, incoming, begin.
   * For a failed GET use R.fail(j, null, reason) after checking the owner.
   * R.resolve(j, key, 'remote'|'local'|'copy', now, newId?) after review.
   * 'copy' saves a new personal draft from a deleted reminder, without alarms
   * or delegated access. R.status(j), j.error and j.syncedAt drive the pill.
   */
  const clone = x => JSON.parse(JSON.stringify(x));
  const object = x => x && typeof x === 'object' && !Array.isArray(x);
  const validId = x => typeof x === 'string' && x.trim() && x.trim().length <= 160;
  const canonical = x => JSON.stringify(x, (_, v) => object(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);
  const same = (a, b) => a === b || canonical(a) === canonical(b);
  const stamp = x => Number(x?.updatedAt) || 0;
  const sameBody = (a, b) => a && b && a.kind === b.kind &&
    same({ ...a.value, updatedAt: 0 }, { ...b.value, updatedAt: 0 });
  const collections = ['reminders', 'teamRoster'];
  const keysFor = id => collections.map(kind => kind + ':' + id);

  // Match relay merge units. A tombstone dominates either ID-bearing collection.
  // Top-level timestamps and array order are transport details, not user edits.
  function cells(ledger) {
    const map = new Map(), deleted = new Set();
    for (const kind of collections) {
      for (const row of Array.isArray(ledger[kind]) ? ledger[kind] : []) {
        if (!validId(row?.id)) continue;
        const key = kind + ':' + row.id.trim();
        const prev = map.get(key);
        if (kind === 'reminders' && row.deleted) deleted.add(row.id.trim());
        else if (!prev || stamp(row) >= stamp(prev.value)) map.set(key, { kind, value: row });
      }
    }
    for (const id of Array.isArray(ledger.deletedIds) ? ledger.deletedIds : []) {
      if (validId(id)) deleted.add(id.trim());
    }
    for (const id of deleted) for (const key of keysFor(id)) map.set(key, null);
    for (const kind of ['dailyScores', 'learnedRouting']) {
      const rows = kind === 'dailyScores' ? ledger[kind] : ledger[kind]?.tokens;
      if (object(rows)) for (const [id, value] of Object.entries(rows)) {
        if (object(value)) map.set(kind + ':' + id, { kind, value });
      }
    }
    for (const kind of ['prayerConfig', 'notifPrefs']) {
      if (object(ledger[kind])) map.set(kind, { kind, value: ledger[kind] });
    }
    return map;
  }

  const idOf = key => key.slice(key.indexOf(':') + 1);
  function ledger(map, updatedAt) {
    const out = { reminders: [], deletedIds: [], teamRoster: [], updatedAt };
    const scores = [], tokens = [];
    for (const [key, cell] of map) {
      const id = idOf(key);
      if (cell === null) {
        if (key.startsWith('reminders:')) out.deletedIds.push(id);
      } else if (cell.kind === 'dailyScores') scores.push([id, cell.value]);
      else if (cell.kind === 'learnedRouting') tokens.push([id, cell.value]);
      else if (Array.isArray(out[cell.kind])) out[cell.kind].push(cell.value);
      else out[cell.kind] = cell.value;
    }
    out.dailyScores = Object.fromEntries(scores);
    if (tokens.length) out.learnedRouting = { tokens: Object.fromEntries(tokens), updatedAt };
    return clone(out);
  }

  const view = j => j.pending || j.base;
  const current = j => clone(view(j));
  const status = j => j.review.length ? 'needs-review' : j.active ? 'syncing'
    : j.pending || j.error || j.syncedAt == null ? 'saved-here' : 'synced';
  const diff = (base, local) => new Map([...local].filter(([k, v]) => !same(v, base.get(k))));

  function open(saved, { owner, deviceId, base = {} } = {}) {
    owner = owner || 'unpaired';
    deviceId = deviceId || (saved?.owner === owner && saved.deviceId) || 'local';
    if (saved?.v === 1 && saved.owner === owner && saved.deviceId === deviceId &&
        object(saved.base) && Array.isArray(saved.review)) {
      // A restart retires the callback but preserves evidence of an uncertain write.
      return { ...clone(saved), active: null };
    }
    const initial = saved && saved.owner !== owner ? {} : base || {};
    return { v: 1, owner, deviceId, seq: 0, attempt: 0, opId: null, active: null,
      base: ledger(cells(initial), stamp(initial)), pending: null, sent: null,
      review: [], error: null, syncedAt: null };
  }

  function pending(j, base, local, now, changed) {
    // Keep a revert made in flight even if it happens to match the old base.
    if (!j.sent && ![...local].some(([k, v]) => !same(v, base.get(k)))) return { ...j, pending: null, opId: null };
    const seq = changed || !j.opId ? j.seq + 1 : j.seq;
    const opId = JSON.stringify([j.owner, j.deviceId, seq]);
    return { ...j, seq, opId, pending: ledger(local, now) };
  }

  function record(j, snapshot, now) {
    const local = cells(view(j)), locked = new Set(j.review.map(r => r.key));
    let changed = false;
    for (const [key, value] of cells(snapshot)) {
      if (value === null && keysFor(idOf(key)).some(k => locked.has(k))) continue;
      if (locked.has(key) || local.get(key) === null || same(value, local.get(key))) continue;
      if (value && stamp(value.value) < stamp(local.get(key)?.value) && sameBody(value, local.get(key))) continue;
      local.set(key, value);
      changed = true;
    }
    return changed ? pending(j, cells(j.base), local, now, true) : j;
  }

  function begin(j, now) {
    if (j.active || !j.pending) return { journal: j, ledger: null };
    const base = cells(j.base), local = cells(j.pending), prior = cells(j.sent || {});
    const patch = diff(base, local);
    // A previous write with an uncertain outcome may still land after a
    // read of the old base. Send an explicit revert even if it matches base.
    for (const [key, sent] of prior) if (!same(sent, local.get(key))) patch.set(key, local.get(key));
    if (!patch.size) return { journal: j, ledger: null };
    for (const [key, cell] of patch) {
      if (!cell) continue;
      const last = Math.max(stamp(base.get(key)?.value), stamp(prior.get(key)?.value));
      const supersedes = prior.has(key) && !same(prior.get(key), cell);
      if (stamp(cell.value) < last || (supersedes && stamp(cell.value) === last)) {
        const next = { ...cell, value: { ...cell.value, updatedAt: Math.max(now, last + 1) } };
        patch.set(key, next);
        local.set(key, next);
      }
    }
    const attempt = j.attempt + 1, ticket = j.opId + '/' + attempt;
    const sent = ledger(patch, j.pending.updatedAt ?? now);
    return { journal: { ...j, sent, attempt, pending: ledger(local, sent.updatedAt), active: ticket, error: null },
      ledger: clone(sent), ticket, opId: j.opId };
  }

  function ack(j, ticket, now) {
    if (!ticket || ticket !== j.active) return j;
    const base = new Map([...cells(j.base), ...cells(j.sent)]);
    return pending({ ...j, base: ledger(base, now), syncedAt: now, error: null, active: null, sent: null },
      base, cells(view(j)), view(j).updatedAt, false);
  }

  function fail(j, ticket, reason = 'network') {
    if (ticket !== j.active) return j; // null ticket for GET failure before begin
    return { ...j, active: null, error: reason };
  }

  function incoming(j, remote, now, owner = j.owner) {
    if (owner !== j.owner) return j;
    if (!object(remote)) return fail(j, null, 'invalid-ledger');
    const base = cells(j.base), local = cells(view(j)), sent = cells(j.sent || {});
    const review = new Map(j.review.map(r => [r.key, r]));
    for (const [key, value] of cells(remote)) {
      const before = base.get(key), mine = local.get(key);
      if (before === null || same(before, value)) continue;
      const prior = review.get(key);
      // Only matching submitted content proves a lost response. Keep a later
      // local edit queued against that exact new base, even at equal timestamps.
      const echo = sent.has(key) && same(sent.get(key), value);
      const dirty = !same(mine, before) || (sent.has(key) && !same(mine, sent.get(key)));
      // A timestamp refresh of the old body doesn't supersede a real edit
      // or prove delivery. Never downgrade a confirmed row on a stale read.
      if (!dirty && value && stamp(value.value) < stamp(before?.value)) continue;
      if (dirty && !echo && !same(mine, value) && sameBody(before, value)) {
        if (stamp(value.value) > stamp(before.value)) {
          base.set(key, value);
          // The relay ignores older replacements. An ACK for one can no
          // longer settle this key, so retain its local edit for retry.
          if (sent.get(key) && stamp(sent.get(key).value) < stamp(value.value)) sent.delete(key);
        }
        continue;
      }
      sent.delete(key);
      base.set(key, value);
      if (echo && dirty && !same(mine, value)) continue;
      if (prior && same(prior.local, value?.value ?? null)) review.delete(key);
      else if (prior || (dirty && !same(mine, value))) {
        review.set(key, { key, kind: prior?.kind || mine?.kind || value?.kind || before?.kind,
          id: idOf(key), reason: value === null ? 'remote-deleted' : mine === null ? 'local-deleted' : 'both-edited',
          base: prior ? prior.base : before?.value, local: prior ? prior.local : mine?.value ?? null,
          remote: value?.value ?? null });
      }
      local.set(key, value);
    }
    // Withhold the entire tombstone if either namespace has a concurrent
    // edit. The other live record must also survive until explicit review.
    for (const r of review.values()) if (r.local === null) {
      for (const key of keysFor(r.id)) {
        sent.delete(key);
        if (base.has(key)) local.set(key, base.get(key));
        else local.delete(key);
      }
    }
    return pending({ ...j, base: ledger(base, now), review: clone([...review.values()]),
      syncedAt: now, active: sent.size ? j.active : null,
      sent: sent.size ? ledger(sent, j.sent.updatedAt) : null, error: null }, base, local, view(j).updatedAt, false);
  }

  function resolve(j, key, choice, now, newId) {
    const item = j.review.find(r => r.key === key);
    if (!item || j.active) return j;
    const next = { ...j, review: j.review.filter(r => r.key !== key &&
      !(item.local === null && r.local === null && r.id === item.id)) };
    if (choice === 'remote') return next;
    const local = cells(view(j));
    if (choice === 'copy' && (item.kind === 'reminders' || item.kind === 'teamRoster') && item.local && validId(newId) &&
        !keysFor(newId.trim()).some(k => local.has(k))) {
      const r = item.local;
      if (item.kind === 'teamRoster') {
        local.set('teamRoster:' + newId.trim(), { kind: 'teamRoster', value: { ...clone(r), id: newId.trim(), updatedAt: now } });
      } else {
        const checklist = Array.isArray(r.checklist) ? r.checklist.map(step => object(step)
          ? { id: step.id, text: step.text ?? step.title, done: !!(step.done || step.completed) } : step) : [];
        local.set('reminders:' + newId.trim(), { kind: 'reminders', value: { id: newId.trim(),
          title: r.title, notes: r.notes || '', checklist, priority: r.priority, buId: r.buId,
          daySlot: r.daySlot, estMin: r.estMin, estSource: r.estSource, amount: r.amount,
          category: ['people', 'payments', 'shipping', 'verify'].includes(r.category) ? 'work' : r.category,
          kind: 'parked', horizon: 'backlog', planDate: '', completed: false, hasAlarm: false,
          dueAt: 0, matureAt: 0, recur: 'none', createdAt: now, updatedAt: now } });
      }
    } else if (choice === 'local' && item.remote !== null) {
      const updatedAt = Math.max(now, stamp(item.local) + 1, stamp(item.remote) + 1);
      if (item.local === null) for (const k of keysFor(item.id)) local.set(k, null);
      else local.set(key, { kind: item.kind, value: { ...item.local, updatedAt } });
    } else return j;
    return pending(next, cells(j.base), local, now, true);
  }

  return { open, current, status, record, incoming, begin, ack, fail, resolve };
});
