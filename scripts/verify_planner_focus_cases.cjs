'use strict';
// Wave 4. Independent schedules and checkpoints recorded before reading E.
const TODAY = '2026-12-19', TOMORROW = '2026-12-20', MONDAY = '2026-12-21';
const MIN = 60000;
const NOW = Date.parse(TODAY + 'T10:00:00+02:00');
const clock = {
  start: NOW, duplicateStart: NOW + 2 * MIN, pause: NOW + 8 * MIN,
  reload: NOW + 38 * MIN, resume: NOW + 38 * MIN, finish: NOW + 75 * MIN,
  elapsedPaused: 8, elapsedFinished: 45, estimate: 20, overrun: 25,
  completedBeforeDone: 0, completedAfterDoubleDone: 1, completedAfterReopen: 0
};
const steps = [
  { id: 'read', text: 'Read the quote', done: false },
  { id: 'price', text: 'Compare prices', done: false }
];
function plan(id, estMin, extra = {}) {
  return {
    id, title: id, category: 'work', buId: 'holding', planDate: TODAY, horizon: 'today',
    daySlot: 'morning', estMin, estSource: 'user', priority: 'p3', kind: 'task',
    completed: false, hasAlarm: false, dueAt: 0, matureAt: 0, isFocusOutcome: false,
    notes: '', recur: 'none', createdAt: NOW - 7 * 1440 * MIN, updatedAt: NOW - 1440 * MIN, ...extra
  };
}
const work = () => plan('quote', 20, { title: 'Review supplier quote', checklist: steps.map(s => ({ ...s })) });
const fixed = () => plan('call', 50, {
  title: 'Supplier appointment', hasAlarm: true, dueAt: NOW + 180 * MIN, daySlot: 'afternoon'
});
const tomorrow = minutes => plan('booked', minutes, {
  title: 'Site visit', priority: 'p2', planDate: TOMORROW, horizon: 'tomorrow'
});
const interruption = () => [work(), plan('second', 10, { title: 'Check delivery' }), fixed()];
// 230 minutes planned. Working 45 instead of 20 makes 255, so move 15
// once, never the 10 and 5 together or a high priority, pinned or timed item.
const fullDay = () => [
  work(), plan('ten', 10), plan('five', 5), plan('outline', 15, { title: 'Outline Monday call' }),
  plan('high', 100, { priority: 'p2' }), plan('pin', 30, { isFocusOutcome: true }), fixed(), tomorrow(225)
];
// Same totals with real time-of-day constraints. At 11:15 the morning is
// nearly over, so the 100-minute high priority plan belongs in the evening.
function slottedDay() {
  const slots = { high: 'evening', pin: 'afternoon', ten: 'afternoon', five: 'afternoon' };
  return fullDay().map(r => ({ ...r, daySlot: slots[r.id] || r.daySlot }));
}
const schedule = {
  budget: 240, original: 230, projected: 255, excess: 15, moved: ['outline'],
  fixed: ['high', 'pin', 'call', 'booked'], destination: TOMORROW, available: 15,
  afterRepair: [240, 240], afterDirectMove: [215, 240], afterUndo: [230, 225], maxActions: 3
};

// Flexible rows are listed in agenda order. Minutes are indivisible.
// A later row may win on cardinality. Preserve order among equal choices.
const conflicts = [
  { name: 'no excess', excess: 0, rows: [['a', 15]], room: 15, moved: [] },
  { name: 'one instead of two', excess: 25, rows: [['a', 10], ['b', 15], ['c', 25]], room: 25, moved: ['c'] },
  { name: 'ordered pair', excess: 25, rows: [['z', 10], ['a', 15]], room: 25, moved: ['z', 'a'] },
  { name: 'only pair fits destination', excess: 25, rows: [['big', 40], ['ten', 10], ['quarter', 15]], room: 25, moved: ['ten', 'quarter'] },
  { name: 'tie', excess: 15, rows: [['z', 15], ['a', 15]], room: 15, count: 1, stable: true },
  { name: 'no destination fits', excess: 25, rows: [['long', 25]], room: 20, feasible: false },
  { name: 'all protected', excess: 15, rows: [], room: 30, feasible: false }
];
const protectedFields = {
  critical: { priority: 'p1' }, high: { priority: 'p2' }, pinned: { isFocusOutcome: true },
  alarm: { hasAlarm: true, dueAt: NOW + 180 * MIN }, timed: { dueAt: NOW + 180 * MIN },
  hold: { kind: 'wait', matureAt: NOW - MIN }, assigned: { isDelegated: true, assigneeName: 'Ali' },
  verified: { delegationStatus: 'verified' }, done: { completed: true }, blocked: { blocked: true },
  snoozed: { snoozedUntil: NOW + 60 * MIN }, future: { planDate: MONDAY, horizon: 'week' }
};

module.exports = { TODAY, TOMORROW, MONDAY, NOW, MIN, clock, plan, interruption, fullDay, slottedDay, schedule, conflicts, protectedFields };
