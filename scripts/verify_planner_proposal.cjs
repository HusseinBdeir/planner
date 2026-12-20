'use strict';
// node scripts/verify_planner_proposal.cjs [--app ../planner-c69-alt-E]
// No DOM or external services. Use the actual proposal, receipt and revision
// checks. This harness supplies only plModel-shaped input and patch storage.
const assert = require('node:assert/strict');
const path = require('node:path');
const { NOW, TODAY, TUE, MIN, plan, sunday, sundayExpected: S, protectedCases, windows, selection } =
  require('./verify_planner_proposal_cases.cjs');
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 2 && args[0] === '--app'), 'Expected [--app PATH]');
process.env.TZ = 'Asia/Beirut';
const P = require(path.resolve(args[1] || path.join(__dirname, '..'), 'js/planning/proposal.js'));
const ids = rows => rows.map(r => r.id);
const reload = value => JSON.parse(JSON.stringify(value));
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}

function model(rows, now = NOW, tIso = TODAY) {
  const active = rows.filter(r => !r.deleted && !r.completed);
  const completed = rows.filter(r => !r.deleted && r.completed);
  const buckets = { today: [], earlier: [], upcoming: [], waiting: [], someday: [] };
  const ready = [];
  for (const r of active) {
    if (r.delegationStatus === 'done' || (r.matureAt && r.matureAt <= now)) {
      ready.push(r);
      buckets.today.push(r);
    } else if (r.matureAt > now) buckets.waiting.push(r);
    else if (r.kind === 'parked' || !r.planDate) buckets.someday.push(r);
    else if (r.planDate < tIso) buckets.earlier.push(r);
    else if (r.planDate === tIso) buckets.today.push(r);
    else buckets.upcoming.push(r);
  }
  // Include the 20-minute display fallback in plModel's total.
  const plannedToday = buckets.today.reduce((n, r) => n + (r.estMin || 20), 0);
  return freeze({ now, tIso, active, buckets, completed, ready, plannedToday, total: active.length });
}

function picks(p, expected, used, slack) {
  assert.equal(p.ok, true, JSON.stringify(p.conflicts));
  assert.deepEqual(ids(p.items), expected);
  assert.deepEqual(ids(p.changes), expected);
  assert.equal(p.used, used);
  assert.equal(p.slack, slack);
  let cursor = p.now;
  for (const item of p.items) {
    assert.ok(item.reason && item.start >= cursor && item.end - item.start === item.estMin * MIN, item.id);
    cursor = item.end;
  }
}

function rejected(result, id) {
  assert.equal(result.ok, false);
  assert.deepEqual(result.changes, []);
  assert.ok(result.conflicts.some(c => c.reason && (!id || id === c.id)), JSON.stringify(result.conflicts));
}

// Mimic committing a set of patches together, then reading a new JSON snapshot.
function commit(rows, changes) {
  const next = reload(rows);
  for (const { id, before, after } of changes) {
    const r = next.find(row => row.id === id);
    for (const [key, value] of Object.entries(before)) assert.equal(r[key] ?? null, value, id + '.' + key);
    for (const [key, value] of Object.entries(after)) {
      if (value === null) delete r[key];
      else r[key] = value;
    }
  }
  return reload(next);
}

function checkDay(rows, moved, counts) {
  const { today, earlier, upcoming } = model(rows).buckets;
  assert.deepEqual([today.length, earlier.length, upcoming.length], counts);
  assert.deepEqual(ids(today).sort(), [...moved].sort());
  assert.deepEqual(ids(upcoming), S.tuesday);
  assert.ok(upcoming.every(r => r.planDate === TUE));
  assert.deepEqual(ids(rows), ids(sunday()));
}

let passed = 0, failed = 0;
const start = performance.now();
function test(name, run) {
  try {
    run();
    passed++;
  } catch (error) {
    failed++;
    console.error('FAIL', name, error);
  } finally {
    process.env.TZ = 'Asia/Beirut';
  }
}

const original = sunday();
const options = freeze({ model: model(original), allowance: S.allowance, slotAt: () => 'evening' });
const preview = freeze(P.propose(options));
test('Sunday before review and after one 30 minute choice', () => {
  checkDay(original, [], S.before);
  assert.equal(options.model.buckets.earlier.reduce((n, r) => n + r.estMin, 0), S.earlierMinutes);
  picks(preview, S.picks, S.used, S.slack);
  assert.equal(preview.estimated, true);
  assert.deepEqual(preview.urgent, []);
  assert.ok(preview.alternatives.some(a => a.id === 'notes' && a.replaces.includes(S.swapOut)));
  for (const id of S.tuesday) assert.ok(preview.exclusions.some(e => e.id === id && e.reason));
  assert.equal(P.validate(preview, options).ok, true);
  assert.deepEqual(original, sunday());
});

test('swap preserves the other choice and forbids a future replacement', () => {
  const swapped = P.swap(preview, S.swapOut, options);
  picks(swapped, S.swapped, S.used, S.slack);
  assert.deepEqual(swapped.items[0], preview.items[0]);
  const applied = P.apply(swapped, options);
  assert.equal(applied.ok, true);
  checkDay(commit(original, applied.changes), S.swapped, S.applied);
  const invalid = P.swap(preview, S.swapOut, options, 'tue_call');
  assert.equal(invalid.ok, false);
  rejected(P.apply(invalid, options));
  picks(preview, S.picks, S.used, S.slack);
});

test('a short review in the same gap keeps the selected pair valid', () => {
  const fresh = { ...options, model: model(reload(original), NOW + MIN) };
  const applied = P.apply(reload(preview), fresh);
  assert.equal(applied.ok, true);
  assert.deepEqual(ids(applied.changes), S.picks);
});

test('Apply once, double Apply, reload receipt, Undo, reload records', () => {
  const applied = P.apply(preview, options);
  assert.equal(applied.ok, true);
  assert.deepEqual(ids(applied.changes), S.picks);
  const saved = commit(original, applied.changes);
  checkDay(saved, S.picks, S.applied);
  const after = model(saved, NOW + MIN);
  const replay = P.apply(reload(preview), { ...options, model: after });
  rejected(replay, 'quote');
  checkDay(commit(saved, replay.changes), S.picks, S.replay);
  const undo = P.undo(reload(applied.receipt), after);
  assert.equal(undo.ok, true);
  assert.deepEqual(undo.conflicts, []);
  assert.deepEqual(ids(undo.changes).sort(), [...S.picks].sort());
  const restored = commit(saved, undo.changes);
  checkDay(restored, [], S.restored);
  for (const [i, row] of original.entries()) {
    if (S.picks.includes(row.id)) {
      assert.ok(saved[i].updatedAt > row.updatedAt && restored[i].updatedAt > saved[i].updatedAt);
      assert.deepEqual(saved[i], { ...row, planDate: TODAY, horizon: 'today', updatedAt: saved[i].updatedAt });
      assert.deepEqual(restored[i], { ...row, updatedAt: restored[i].updatedAt });
    } else {
      assert.deepEqual(saved[i], row);
      assert.deepEqual(restored[i], row);
    }
  }
});

test('partial Undo preserves a later edit and identifies the conflict', () => {
  const applied = P.apply(preview, options);
  const saved = commit(original, applied.changes);
  Object.assign(saved.find(r => r.id === S.edit.id), S.edit, { updatedAt: NOW + MIN });
  const undo = P.undo(reload(applied.receipt), model(saved, NOW + 2 * MIN));
  assert.deepEqual(ids(undo.conflicts), S.partialUndo.conflicts);
  assert.deepEqual(ids(undo.changes), ['outline']);
  const restored = commit(saved, undo.changes);
  checkDay(restored, S.partialUndo.today, S.partialUndo.counts);
  assert.deepEqual(restored.find(r => r.id === S.edit.id), saved.find(r => r.id === S.edit.id));
  assert.equal(restored.find(r => r.id === 'outline').planDate, '2026-12-18');
});

// A sync can change a field within the very same updatedAt tick.
const edited = sunday();
Object.assign(edited.find(r => r.id === S.edit.id), S.edit);
const revised = sunday();
revised.find(r => r.id === S.edit.id).updatedAt = NOW;
const alarm = sunday();
Object.assign(alarm.find(r => r.id === 'audit'), { hasAlarm: true, dueAt: NOW - MIN });
const stale = {
  edited: [{ model: model(edited) }, 'quote'],
  deleted: [{ model: model(original.filter(r => r.id !== 'outline')) }, 'outline'],
  'new alarm': [{ model: model(alarm) }, 'audit'],
  'day changed': [{ model: model(original, NOW + 4 * 60 * MIN, '2026-12-21') }],
  'elapsed window': [{ model: model(original, NOW + 220 * MIN) }],
  'already applied': [{ model: model(commit(original, preview.changes)) }, 'quote'],
  'revision only': [{ model: model(revised) }, 'quote'],
  'budget cut': [{ remainingMin: 20 }],
  'new commitment': [{ fixed: [[NOW, NOW + 10 * MIN]] }]
};
for (const name of S.reject) assert.ok(stale[name], 'Missing stale preview fixture: ' + name);
for (const [name, [fresh, id]] of Object.entries(stale)) test('stale preview: ' + name, () => {
  const updated = { ...options, ...fresh };
  rejected(P.validate(preview, updated), id);
  rejected(P.apply(preview, updated), id);
  assert.equal(P.swap(preview, S.swapOut, updated).ok, false);
});

const protectedRows = Object.entries(protectedCases).map(([id, extra]) => plan(id, 5, extra));
for (const row of protectedRows) test('protected: ' + row.id, () => {
  const input = { model: model([row]), allowance: 30, chosenId: row.id };
  const p = P.propose(input);
  picks(p, [], 0, 30);
  assert.deepEqual(p.alternatives, []);
  assert.ok(p.exclusions.some(e => e.id === row.id && e.reason));
  rejected(P.apply(p, input));
});
test('urgent exceptions stay visible and locked in a mixed selection', () => {
  const rows = [...protectedRows, plan('missed', 5, { deadlineAt: NOW - MIN }), plan('safe', 10)];
  const input = { model: model(rows), allowance: 30 };
  const p = P.propose(input);
  picks(p, ['safe'], 10, 20);
  assert.deepEqual(ids(p.urgent).sort(), ['alarm', 'matured', 'missed', 'reported']);
  assert.deepEqual(p.alternatives, []);
  const applied = P.apply(p, input);
  assert.equal(applied.ok, true);
  assert.deepEqual(commit(rows, applied.changes).slice(0, -1), rows.slice(0, -1));
});

for (const c of windows) test(c.name, () => {
  process.env.TZ = c.zone || 'Asia/Beirut';
  const now = c.now ? Date.parse(c.now) : NOW;
  const day = c.now ? c.now.slice(0, 10) : TODAY;
  const at = hhmm => Date.parse(day + 'T' + hhmm + ':00');
  if (c.now) assert.equal(at(c.now.slice(11, 16)), now, 'local clock');
  const task = plan('whole', c.duration, { planDate: '2026-01-01', createdAt: now - 1440 * MIN, updatedAt: now - MIN });
  const input = { model: model([task], now, day), allowance: c.allowance, remainingMin: c.remaining,
    workingHours: c.hours && [c.hours.map(at)], fixed: c.busy?.map(pair => pair.map(at)),
    prayerBuffers: c.prayers?.map(pair => pair.map(at)) };
  const p = P.propose(freeze(input));
  assert.equal(p.capacity, c.free);
  assert.equal(p.estimated, !c.hours);
  if (c.gaps) assert.deepEqual(p.windows.map(([a, b]) => (b - a) / MIN), c.gaps);
  picks(p, c.used ? ['whole'] : [], c.used, c.free - c.used);
  if (c.start) assert.equal(p.items[0].start, at(c.start));
  if (!c.used) {
    assert.deepEqual(p.alternatives, []);
    rejected(P.apply(p, input));
  }
});

test('no implicit allowance or duration, label inferred minutes', () => {
  rejected(P.propose({ model: options.model }));
  const unknown = P.propose({ model: model([plan('none', 0), plan('default', 20, { estSource: 'unknown' })]), allowance: 30 });
  assert.equal(unknown.changes.length, selection.missingEstimate.unconfirmedMoves);
  assert.deepEqual(ids(unknown.exclusions).sort(), ['default', 'none']);
  const inferred = P.propose({ model: model([plan('guess', 15, { estSource: 'inferred' })]), allowance: 30 });
  assert.equal(inferred.items[0].inferred, true);
});
test('existing workload consumes the daily budget before any optional moves', () => {
  const rows = [plan('today', 230, { planDate: TODAY }), plan('large', 15), plan('small', 10)];
  const input = { model: model(rows), allowance: 30, budgetMin: 240 };
  picks(P.propose(input), ['small'], 10, 0);
  picks(P.propose({ ...input, budgetMin: 230 }), [], 0, 0);
});
test('the same occupied minutes in a timed plan and a fixed interval count once', () => {
  const fixed = plan('call', 20, { planDate: TODAY, dueAt: NOW + 10 * MIN });
  const input = { model: model([fixed, plan('whole', 25)]), allowance: 60,
    workingHours: [[NOW, NOW + 60 * MIN]], fixed: [[NOW + 10 * MIN, NOW + 25 * MIN]],
    prayerBuffers: [{ epochMs: NOW + 30 * MIN, beforeMin: 5, afterMin: 5 }] };
  const p = P.propose(input);
  picks(p, ['whole'], 25, 10);
  assert.equal(p.items[0].start, NOW + 35 * MIN);
});
test('repeat identity, independent equal titles and swap', () => {
  const { title, instances, independent, count, used } = selection.series;
  const rows = [...instances.map(id => plan(id, 10, { title, seriesId: 'weekly', recur: 'weekly' })),
    ...independent.map(id => plan(id, 10, { title }))];
  const input = { model: model(rows), allowance: 60 };
  const p = P.propose(input);
  assert.equal(p.items.length, count);
  assert.equal(p.used, used);
  const picked = ids(p.items);
  assert.deepEqual(picked.filter(id => !instances.includes(id)).sort(), independent);
  const other = instances.find(id => !picked.includes(id));
  assert.equal(P.swap(p, independent[0], input, other).ok, false);
});
test('three maximum, oldest first and stable ID regardless of input order', () => {
  const { input, picks: expected } = selection.ties;
  const rows = input.map(id => plan(id, 5, id === 'old' ? { createdAt: NOW - 20 * 1440 * MIN } : {}));
  for (const order of [rows, [...rows].reverse()]) picks(P.propose({ model: model(order), allowance: 30 }), expected, 15, 15);
});
test('deadline then dependency before ordinary work', () => {
  const { input, picks: expected } = selection.ranked;
  const fields = { deadline: { deadlineAt: NOW + 60 * MIN }, unlock: { unlocks: ['dependent'] } };
  const rows = input.map(id => plan(id, 10, fields[id]));
  picks(P.propose({ model: model(rows), allowance: 20 }), expected, 20, 0);
});

// R's Wave 3 regressions. Keep the clock, IDs, occupied minutes and review
// reasons independent of the proposal implementation.
const at = hhmm => Date.parse(TODAY + 'T' + hhmm + '+02:00');
const morning = (rows, options = {}) => ({
  model: model(rows, at('08:00')), workingHours: [[at('08:00'), at('12:00')]],
  allowance: 240, ...options
});
const unknown = { estMin: 20, estSource: 'unknown' }; // normalized display fallback
const needsLength = p => ids(p.exclusions.filter(e => e.reason === 'needs-estimate'));
const urgentReasons = p => p.urgent.map(e => e.id + '/' + e.reason).sort();

for (const [name, deadlineAt, reason] of [
  ['missed', at('07:59'), 'missed-deadline'],
  ['unmeetable', at('08:14'), 'deadline']
]) test(name + ' protected deadlines require review but never a move', () => {
  const locked = ['critical', 'high', 'assigned', 'pinned'];
  const rows = locked.map(id => plan(id, 15, { ...protectedCases[id], deadlineAt }));
  rows.push(plan('safe', 10), plan('possible', 15, { priority: 'p1', deadlineAt: at('08:15') }));
  const p = P.propose(morning(rows, { allowance: 10 }));
  picks(p, ['safe'], 10, 0);
  assert.deepEqual(p.alternatives, []);
  const expected = locked.map(id => id + '/' + reason).sort();
  assert.deepEqual(urgentReasons(p), expected);
  assert.deepEqual(urgentReasons(P.propose(morning(rows, { allowance: 0, remainingMin: 0 }))), expected);
});

test('a timed commitment uses its own reserved interval when checking its deadline', () => {
  const rows = [plan('on-time', 30, { dueAt: at('08:00'), deadlineAt: at('08:30') }),
    plan('too-late', 30, { dueAt: at('09:00'), deadlineAt: at('09:29') })];
  const p = P.propose(morning(rows));
  assert.deepEqual(urgentReasons(p), ['too-late/deadline']);
  picks(p, [], 0, 180);
});

test('parked, verified and completed records cannot create phantom deadline reviews', () => {
  const rows = [{ kind: 'parked' }, protectedCases.verified, protectedCases.completed]
    .flatMap((fields, i) => ['07:59', '08:05'].map(time => plan(i + '-' + time, 15, { ...fields, deadlineAt: at(time) })));
  const p = P.propose(morning(rows));
  picks(p, [], 0, 240);
  assert.deepEqual(p.urgent, []);
  assert.deepEqual(needsLength(p), []);
});

test('the reviewed item itself becomes impossible before its deadline', () => {
  const rows = [plan('due', 15, { deadlineAt: at('10:15') }), plan('other', 15)];
  const input = time => ({ model: model(rows, at(time)), allowance: 30 });
  const preview = freeze(P.propose(input('09:58')));
  picks(preview, ['due', 'other'], 30, 0);
  const fresh = input('10:01');
  const next = P.propose(fresh);
  picks(next, ['other'], 15, 15);
  assert.deepEqual(urgentReasons(next), ['due/deadline']);
  const refused = P.apply(preview, fresh);
  rejected(refused, 'due');
  assert.equal(refused.conflicts.find(c => c.id === 'due').reason, 'deadline');
});

// A review spanning 09:58 to 10:01 still has room for both picks. Only the
// new urgent item invalidates it. Repeated Apply must keep rejecting it.
for (const [reason, fields] of [
  ['overdue', { hasAlarm: true, dueAt: at('10:00') }],
  ['verify', { kind: 'wait', matureAt: at('10:00') }],
  ['missed-deadline', { priority: 'p1', deadlineAt: at('10:00'), ...unknown }],
  ['deadline', { priority: 'p2', deadlineAt: at('10:15') }]
]) test('review clock crosses ' + reason, () => {
  const rows = [plan('event', 15, fields), plan('a', 15), plan('b', 15)];
  const input = time => ({ model: model(rows, at(time)), allowance: 30, remainingMin: 240 });
  const preview = freeze(P.propose(input('09:58')));
  picks(preview, ['a', 'b'], 30, 0);
  assert.deepEqual(preview.urgent, []);
  const fresh = input('10:01');
  assert.deepEqual(urgentReasons(P.propose(fresh)), ['event/' + reason]);
  for (let i = 0; i < 2; i++) {
    const result = P.apply(preview, fresh);
    rejected(result, 'event');
    assert.ok(result.conflicts.some(c => c.id === 'event' && c.reason === reason));
  }
});

test('ask only flexible Earlier plans for a length', () => {
  const cases = {
    earlier: {}, today: { planDate: TODAY }, tuesday: { planDate: TUE },
    someday: { planDate: '' }, parked: { kind: 'parked' }, high: protectedCases.high,
    assigned: protectedCases.assigned, blocked: protectedCases.blocked
  };
  const rows = Object.entries(cases).map(([id, fields]) => plan(id, 20, { ...unknown, ...fields }));
  const p = P.propose(morning(rows));
  assert.deepEqual(needsLength(p), ['earlier']);
  assert.deepEqual(p.changes, []);
  assert.deepEqual(p.alternatives, []);
});

// The 09:00 notification is a point in time. It cannot take the whole
// 09:00–12:00 window out of personal availability.
for (const [name, fields] of Object.entries({
  delegated: { ...unknown, assigneeName: 'Karim' },
  waiting: { ...unknown, kind: 'wait', matureAt: at('09:00') },
  timer: { ...unknown, kind: 'timer', hasAlarm: true },
  reminder: { ...unknown, kind: 'reminder', hasAlarm: true },
  alarm: { ...unknown, kind: 'alarm', hasAlarm: true },
  parked: { kind: 'parked' },
  snoozed: { snoozedUntil: at('11:00') }
})) test(name + ' does not reserve the rest of the morning', () => {
  const rows = [plan(name, 20, { dueAt: at('09:00'), ...fields }), plan('work', 120)];
  const p = P.propose(morning(rows, { remainingMin: 240 }));
  assert.equal(p.capacity, 240);
  picks(p, ['work'], 120, 120);
  assert.deepEqual(needsLength(p), []);
});

// For a personal timed task with no known end, identify the exact cutoff.
test('a personal fixed start without a length exposes the limiting record', () => {
  const task = plan('personal', 20, { ...unknown, hasAlarm: true, dueAt: at('09:00') });
  const p = P.propose(morning([task, plan('long', 120), plan('short', 30)]));
  assert.deepEqual(p.unknownFixed, [{ id: 'personal', start: at('09:00') }]);
  assert.equal(p.capacity, 60);
  picks(p, ['short'], 30, 30);
  assert.deepEqual(needsLength(p), []);
});

test('explicit meeting end still blocks time without an estimate', () => {
  const meeting = plan('meeting', 20, { ...unknown, dueAt: at('09:00'), endAt: at('10:00') });
  const p = P.propose(morning([meeting, plan('work', 120)]));
  assert.equal(p.capacity, 180);
  picks(p, ['work'], 120, 60);
  assert.equal(p.items[0].start, at('10:00'));
});
test('a backwards reminder end cannot invalidate all other windows', () => {
  const bad = plan('bad', 20, { dueAt: at('09:00'), endAt: at('08:30') });
  const p = P.propose(morning([bad, plan('work', 30)], {
    fixed: [[at('08:00'), at('08:15')]]
  }));
  // Still reserve the known 20 minutes at 09:00.
  assert.equal(p.capacity, 205);
  picks(p, ['work'], 30, 175);
  assert.equal(p.items[0].start, at('08:15'));
});
for (const [key, bad] of [
  ['workingHours', [at('12:00'), at('08:00')]],
  ['fixed', [at('09:00'), NaN]],
  ['prayerBuffers', [at('09:00')]]
]) test('malformed caller interval fails closed: ' + key, () => {
  const p = P.propose(morning([plan('work', 30)], { [key]: [bad] }));
  rejected(p);
  assert.equal(p.capacity, 0);
  assert.ok(p.conflicts.some(c => c.reason === 'invalid-window'));
});
test('unknown Today work and a ready hold do not consume fallback minutes', () => {
  const rows = [plan('booked', 210, { planDate: TODAY }), plan('unknown', 20, { ...unknown, planDate: TODAY }),
    plan('ready', 20, { ...unknown, kind: 'wait', matureAt: at('07:45') }), plan('work', 30)];
  const p = P.propose(morning(rows));
  assert.equal(p.remaining, 30);
  assert.equal(p.capacity, 30);
  picks(p, ['work'], 30, 0);
});
test('23:40:01 has only 19 complete minutes left, including the proposed 15', () => {
  const p = P.propose({ model: model([plan('work', 15)], at('23:40:01')), allowance: 30 });
  assert.equal(p.capacity, 19);
  picks(p, ['work'], 15, 4);
});

test('one-slot swaps visit every eligible candidate before repeating', () => {
  const input = morning(['d', 'c', 'b', 'a'].map(id => plan(id, 15)), { allowance: 15 });
  let p = P.propose(input);
  picks(p, ['a'], 15, 0);
  for (const next of ['b', 'c', 'd', 'a']) {
    p = P.swap(freeze(reload(p)), p.items[0].id, input);
    picks(p, [next], 15, 0);
    assert.equal(P.validate(p, input).ok, true);
  }
});
test('explicit swap keeps the other pick and rejects a newly locked alternative', () => {
  const rows = ['a', 'b', 'c', 'd'].map(id => plan(id, 15));
  const input = morning(rows, { allowance: 30 });
  const p = freeze(P.propose(input));
  picks(P.swap(p, 'b', input, 'd'), ['a', 'd'], 30, 0);
  const updated = morning(rows.map(r => r.id === 'd' ? { ...r, priority: 'p1' } : r), { allowance: 30 });
  const invalid = P.swap(p, 'b', updated, 'd');
  assert.equal(invalid.ok, false);
  rejected(P.apply(invalid, updated));
});

const elapsed = Math.round(performance.now() - start);
if (failed) throw new Error('Planner proposal: ' + failed + ' failed, ' + passed + ' passed (' + elapsed + ' ms)');
console.log('PASS planner proposal (' + passed + ' cases, ' + elapsed + ' ms)');
