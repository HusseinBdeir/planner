'use strict';
// node scripts/verify_planner_focus.cjs [--app ../planner-c69-alt-E]
const assert = require('node:assert/strict');
const path = require('node:path');
const { TODAY, TOMORROW, MONDAY, NOW, MIN, clock: C, plan, fullDay, slottedDay, schedule: S, conflicts, protectedFields } =
  require('./verify_planner_focus_cases.cjs');
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 2 && args[0] === '--app'), 'Expected [--app PATH]');
process.env.TZ = 'Asia/Beirut';
const F = require(path.resolve(args[1] || path.join(__dirname, '..'), 'js/planning/focus.js'));
const reload = value => JSON.parse(JSON.stringify(value));
const ids = rows => rows.map(r => r.id);
function freeze(value) {
  if (value && typeof value === 'object' && !Object.isFrozen(value)) {
    Object.values(value).forEach(freeze);
    Object.freeze(value);
  }
  return value;
}
function model(rows, now = NOW) {
  const active = rows.filter(r => !r.completed);
  const today = active.filter(r => r.planDate === TODAY);
  const upcoming = active.filter(r => r.planDate > TODAY);
  return freeze({ now, tIso: TODAY, active, completed: rows.filter(r => r.completed),
    buckets: { today, upcoming, waiting: [], earlier: [], someday: [] },
    plannedToday: today.reduce((n, r) => n + r.estMin, 0), total: active.length });
}

let count = 0;
function test(name, run) {
  try { run(); count++; }
  catch (error) { console.error('FAIL', name); throw error; }
}

function interrupted() {
  const running = freeze(F.start(null, 'quote', C.start));
  const paused = F.pause(running, C.pause);
  return F.start(reload(paused), 'quote', C.resume);
}
test('duplicate Start, checkpoint, paused reload and resumed active time', () => {
  const started = freeze(F.start(null, 'quote', C.start));
  assert.deepEqual(F.start(started, 'quote', C.duplicateStart), started);
  const saved = freeze(reload(F.checkpoint(started, C.duplicateStart)));
  assert.equal(F.elapsed(saved, C.pause), C.elapsedPaused * MIN);
  assert.deepEqual(F.checkpoint(saved, C.duplicateStart), saved);
  const paused = freeze(reload(F.pause(saved, C.pause)));
  assert.equal(paused.startedAt, null);
  assert.equal(paused.id, 'quote');
  assert.equal(F.elapsed(paused, C.reload), C.elapsedPaused * MIN);
  assert.deepEqual(F.pause(paused, C.reload), paused);
  const resumed = F.start(paused, 'quote', C.resume);
  assert.deepEqual(ids(resumed.entries), ['quote']);
  assert.equal(F.elapsed(resumed, C.finish), C.elapsedFinished * MIN);
  assert.equal(F.elapsed(interrupted(), C.finish), C.elapsedFinished * MIN);
});
test('Cancel preserves the first timer, confirmed switch pauses it, Done clears only the selected ID', () => {
  const first = freeze(F.start(null, 'quote', C.start));
  assert.deepEqual(F.start(first, 'second', C.pause), first);
  const second = freeze(reload(F.switchTo(first, 'second', C.pause)));
  assert.equal(second.id, 'second');
  assert.equal(F.elapsed(second, C.reload, 'quote'), 8 * MIN);
  assert.equal(F.elapsed(second, C.reload, 'second'), 30 * MIN);
  const back = freeze(F.switchTo(second, 'quote', C.resume));
  assert.equal(F.elapsed(back, C.finish, 'second'), 30 * MIN);
  assert.equal(F.elapsed(back, C.finish, 'quote'), 45 * MIN);
  const done = freeze(F.clear(back, 'quote'));
  assert.deepEqual(F.clear(done, 'quote'), done);
  assert.deepEqual(ids(done.entries), ['second']);
  assert.equal(done.startedAt, null);
  assert.equal(F.clear(done, 'second'), null);
});
test('checkpoint cannot subtract time or double count a restored running session', () => {
  const saved = freeze(reload(F.checkpoint(F.start(null, 'quote', NOW), NOW + 4 * MIN)));
  assert.equal(F.elapsed(saved, NOW - MIN), 4 * MIN);
  assert.equal(F.elapsed(F.checkpoint(saved, NOW + 6 * MIN), C.pause), 8 * MIN);
});

test('Week excludes the selected row from its own load and fills the final 15 minutes tomorrow', () => {
  const input = freeze({ model: model(fullDay()), id: 'outline',
    days: [{ date: TODAY }, { date: TOMORROW }, { date: MONDAY, budgetMin: 14 }] });
  const result = F.slots(input);
  assert.equal(result.ok, true);
  assert.deepEqual(result.slots.map(s => [s.date, s.remainingMin]), [[TODAY, 10], [TOMORROW, 0]]);
  for (const slot of result.slots) {
    assert.equal(slot.end - slot.start, S.available * MIN);
    assert.equal(slot.slot, 'morning');
  }
});
test('Week keeps a 15-minute plan out of two separated ten-minute gaps', () => {
  const at = hhmm => Date.parse(TOMORROW + 'T' + hhmm + ':00+02:00');
  const input = { model: model([plan('outline', 15)]), id: 'outline', days: [{
    date: TOMORROW, workingHours: [[at('09:00'), at('09:30')]], fixed: [[at('09:10'), at('09:20')]]
  }] };
  assert.deepEqual(F.slots(input).slots, []);
  input.days[0].fixed = [[at('09:15'), at('09:20')]];
  const [slot] = F.slots(input).slots;
  assert.deepEqual([slot.start, slot.end, slot.remainingMin], [at('09:00'), at('09:15'), 10]);
});

const review = (rows, changes = {}) => freeze({ model: model(rows, C.finish), state: interrupted(),
  id: 'quote', budgetMin: S.budget, days: [{ date: TOMORROW }], ...changes });
test('45 minutes of work, 25 extra, 15 to move, exactly one change', () => {
  const rows = fullDay();
  const input = review(rows);
  assert.equal(input.model.plannedToday, S.original);
  const result = F.overrun(input);
  assert.equal(result.ok, true);
  assert.equal(result.extraMin, C.overrun);
  assert.equal(result.extraMin + S.original, S.projected);
  assert.equal(result.overMin, S.excess);
  assert.equal(result.totalMin, C.elapsedFinished);
  assert.equal(result.shortenTo, null, 'cannot shorten past time already spent');
  assert.equal(result.nextBoundary, NOW + 180 * MIN);
  assert.equal(result.prompt, true);
  assert.deepEqual(ids(result.moves), S.moved);
  const [move] = result.moves;
  assert.deepEqual(move.before, { planDate: TODAY, daySlot: 'morning' });
  assert.deepEqual(move.after, { planDate: S.destination, daySlot: 'morning' });
  assert.equal(move.remainingMin, 0);
  const minutes = rows.find(r => r.id === move.id).estMin;
  assert.deepEqual([result.totalMin + S.original - C.estimate - minutes, S.afterUndo[1] + minutes], S.afterRepair);
  assert.ok(!result.moves.some(m => S.fixed.includes(m.id)));
  assert.deepEqual(rows, fullDay(), 'a preview must not mutate records or complete a checklist');
  const quiet = reload(F.acknowledge(input.state));
  assert.equal(F.overrun({ ...input, state: quiet }).prompt, false);
  assert.equal(F.elapsed(quiet, C.finish), 45 * MIN);
});

test('an explicit selection stays put even when it would be the cheapest move', () => {
  const result = F.overrun(review(fullDay(), { chosenId: 'outline' }));
  assert.equal(result.ok, true);
  assert.deepEqual(ids(result.moves), ['ten', 'five']);
  assert.ok(result.moves.every(m => m.after.planDate === TOMORROW && m.remainingMin === 0));
});

test('the same minimum repair fits morning, afternoon and evening slots', () => {
  const slotAt = ms => {
    const hour = new Date(ms).getHours();
    return hour < 12 ? 'morning' : hour < 17 ? 'afternoon' : 'evening';
  };
  const result = F.overrun(review(slottedDay(), { slotAt, days: [{ date: TOMORROW, slotAt }] }));
  assert.equal(result.ok, true);
  assert.deepEqual(ids(result.moves), S.moved);
  assert.deepEqual(result.moves[0].after, { planDate: TOMORROW, daySlot: 'morning' });
  assert.equal(result.moves[0].remainingMin, 0);
});

test('two destinations require moving a pair without splitting a larger task', () => {
  const rows = [plan('quote', 20), plan('ten', 10), plan('quarter', 15), plan('whole', 25)];
  // Spending the 15-minute window on the ten-minute plan would strand the other.
  const result = F.overrun(review(rows, { budgetMin: 70,
    days: [{ date: TOMORROW, budgetMin: 15 }, { date: MONDAY, budgetMin: 10 }] }));
  assert.equal(result.ok, true);
  assert.deepEqual(result.moves.map(m => [m.id, m.after.planDate, m.remainingMin]),
    [['ten', MONDAY, 0], ['quarter', TOMORROW, 0]]);
});

test('a stale timer cannot move other plans after the focused item is completed elsewhere', () => {
  const rows = fullDay();
  rows.find(r => r.id === 'quote').completed = true;
  const input = review(rows);
  const result = F.overrun(input);
  assert.equal(result.ok, false);
  assert.deepEqual(result.moves, []);
  assert.deepEqual(F.slots(input).slots, []);
});

test('a running extension stops at a fixed appointment and offers a feasible shorter estimate', () => {
  const rows = [plan('quote', 20), plan('meeting', 30, { hasAlarm: true, dueAt: NOW + 30 * MIN })];
  const result = F.overrun(review(rows, { model: model(rows), state: F.start(null, 'quote', NOW), totalMin: 45 }));
  assert.equal(result.ok, false);
  assert.equal(result.nextBoundary, NOW + 30 * MIN);
  assert.equal(result.shortenTo, 30);
  assert.deepEqual(result.moves, []);
});

for (const c of conflicts) test('minimum moves: ' + c.name, () => {
  const rows = [plan('quote', 20), ...c.rows.map(([id, minutes]) => plan(id, minutes))];
  const budgetMin = rows.reduce((n, r) => n + r.estMin, 0) + C.overrun - c.excess;
  const input = review(rows, { budgetMin, days: [{ date: TOMORROW, budgetMin: c.room }] });
  const result = F.overrun(input);
  assert.equal(result.overMin, c.excess);
  assert.equal(result.ok, c.feasible !== false);
  if (!result.ok) {
    assert.equal(result.reason, 'unsolvable');
    assert.deepEqual(result.moves, []);
    return;
  }
  if (c.stable) {
    assert.equal(result.moves.length, c.count);
    const [id] = ids(result.moves);
    assert.ok(c.rows.some(([candidate]) => id === candidate));
    assert.deepEqual(ids(F.overrun(reload(input)).moves), [id]);
    // Changing the agenda order must flip an otherwise identical decision.
    const flipped = review([rows[0], ...rows.slice(1).reverse()], { budgetMin, days: input.days });
    assert.deepEqual(ids(F.overrun(flipped).moves), c.rows.map(([key]) => key).filter(key => key !== id));
  } else assert.deepEqual(ids(result.moves), c.moved);
  for (const move of result.moves) assert.equal(move.after.planDate, TOMORROW);
});

for (const [id, fields] of Object.entries(protectedFields)) test('automatic adjustment preserves ' + id, () => {
  // Preview an extension at 10:00, before the 11:00 snooze expires.
  // The ten-minute row must move. A personal lock makes repair impossible.
  const rows = [plan('quote', 20), plan(id, 30, fields), plan('safe', 10)];
  const input = review(rows, { model: model(rows), state: F.start(null, 'quote', NOW),
    totalMin: 45, budgetMin: 45, days: [{ date: TOMORROW, budgetMin: 60 }] });
  const result = F.overrun(input);
  const fits = ['assigned', 'verified', 'done', 'snoozed', 'future'].includes(id);
  assert.equal(result.ok, fits);
  assert.deepEqual(ids(result.moves), fits ? ['safe'] : []);
});
test('snoozed work becomes eligible again after 11:00', () => {
  const rows = [plan('quote', 20), plan('snoozed', 30, protectedFields.snoozed), plan('safe', 10)];
  const result = F.overrun(review(rows, { budgetMin: 45, days: [{ date: TOMORROW, budgetMin: 60 }] }));
  assert.equal(result.ok, true);
  assert.deepEqual(ids(result.moves), ['snoozed', 'safe']);
});
console.log('PASS planner focus (' + count + ' cases)');
