'use strict';
// Wave 3 independent examples, recorded before reading the implementation.
// All times are local to the named zone. Busy intervals are half-open.
const NOW = Date.parse('2026-12-20T20:00:00+02:00');
const TODAY = '2026-12-20', TUE = '2026-12-22';
const MIN = 60000;

function plan(id, estMin, extra = {}) {
  return {
    id, title: id, estMin, planDate: '2026-12-19', category: 'work', buId: 'holding',
    horizon: '', daySlot: 'evening', kind: 'task', priority: 'p3', completed: false,
    hasAlarm: false, dueAt: 0, matureAt: 0, isFocusOutcome: false, notes: '', recur: 'none',
    createdAt: NOW - 7 * 1440 * MIN, updatedAt: NOW - 1440 * MIN, ...extra
  };
}

// Sunday after reminder review. Two eligible short actions and one substitute.
// The remaining 17 add 365 minutes. Tuesday must keep both its own IDs.
function sunday() {
  return [
    plan('quote', 15, { title: 'Review supplier quote', planDate: '2026-12-17', createdAt: NOW - 12 * 1440 * MIN }),
    plan('outline', 10, { title: 'Outline Tuesday call', planDate: '2026-12-18', createdAt: NOW - 11 * 1440 * MIN }),
    plan('notes', 10, { title: 'راجع الملاحظات Review notes', createdAt: NOW - 10 * 1440 * MIN }),
    plan('audit', 45, { title: 'File audit documents' }),
    ...Array.from({ length: 16 }, (_, i) => plan('file_' + i, 20, {
      title: 'Check file ' + i, priority: i < 3 ? 'p2' : 'p3', isFocusOutcome: i === 3
    })),
    plan('tue_call', 20, { title: 'Tuesday supplier call', planDate: TUE }),
    plan('tue_visit', 20, { title: 'Tuesday site visit', planDate: TUE })
  ];
}
const sundayExpected = {
  before: [0, 20, 2], applied: [2, 18, 2], replay: [2, 18, 2], restored: [0, 20, 2],
  earlierMinutes: 400, tuesday: ['tue_call', 'tue_visit'], allowance: 30,
  picks: ['quote', 'outline'], used: 25, slack: 5, swapOut: 'outline', swapped: ['quote', 'notes'],
  // Before Apply, any conflict aborts BOTH moves. After Apply, keep the
  // concurrently edited quote and restore only outline on Undo.
  edit: { id: 'quote', title: 'Supplier changed the scope' },
  reject: ['edited', 'deleted', 'new alarm', 'day changed', 'elapsed window', 'already applied'],
  partialUndo: { today: ['quote'], counts: [1, 19, 2], conflicts: ['quote'] }
};

// Each is the only short action in its own run. None may be picked or offered
// on swap, even with ample room. Also check a mixed set with one safe action.
const protectedCases = {
  alarm: { hasAlarm: true, dueAt: NOW - MIN },
  armed: { hasAlarm: true, dueAt: NOW + 60 * MIN },
  timed: { hasAlarm: false, dueAt: NOW + 15 * MIN },
  pinned: { isFocusOutcome: true }, critical: { priority: 'p1' }, high: { priority: 'p2' },
  hold: { kind: 'wait' }, payment: { kind: 'payment' }, verification: { category: 'verify' },
  waiting: { kind: 'wait', matureAt: NOW + 60 * MIN },
  matured: { matureAt: NOW - 60 * MIN },
  assigned: { isDelegated: true, assigneeName: 'Ali', delegationStatus: 'assigned' },
  reported: { isDelegated: true, delegationStatus: 'done' },
  verified: { delegationStatus: 'verified' }, completed: { completed: true },
  blocked: { blocked: true }, snoozed: { snoozeUntil: NOW + 60 * MIN },
  future: { planDate: TUE }
};

// The first two busy intervals overlap each other and the prayer buffer.
// Only 25 minutes are occupied. The old prayer must cost zero.
const windows = [
  { name: 'overlap', now: '2026-12-20T20:00:00+02:00', hours: ['19:00', '21:00'],
    busy: [['20:10', '20:25'], ['20:20', '20:30']], prayers: [['20:25', '20:35'], ['18:00', '18:15']],
    allowance: 60, free: 35, gaps: [10, 25], duration: 25, used: 25, start: '20:35' },
  { name: 'fragmented', now: '2026-12-20T08:00:00+02:00', hours: ['08:00', '09:00'],
    busy: [['08:15', '08:45']], allowance: 60, free: 30, gaps: [15, 15], duration: 25, used: 0 },
  { name: 'missed prayer', now: '2026-12-20T20:00:00+02:00', hours: ['19:00', '20:30'],
    prayers: [['19:45', '20:00']], allowance: 45, free: 30, gaps: [30], duration: 30, used: 30 },
  { name: 'local midnight', now: '2026-12-20T23:45:00+02:00',
    allowance: 60, free: 15, duration: 20, used: 0 },
  { name: 'new local day', now: '2026-12-21T00:05:00+02:00', hours: ['00:00', '00:20'],
    allowance: 45, free: 15, gaps: [15], duration: 15, used: 15 },
  { name: 'spring gap', zone: 'America/New_York', now: '2026-03-08T01:45:00-05:00',
    hours: ['01:00', '03:15'], allowance: 120, free: 30, gaps: [30], duration: 45, used: 0 },
  { name: 'autumn fold', zone: 'America/New_York', now: '2026-11-01T00:45:00-04:00',
    hours: ['00:00', '02:15'], allowance: 180, free: 150, gaps: [150], duration: 120, used: 120 },
  { name: 'zero allowance', allowance: 0, free: 0, duration: 5, used: 0 },
  { name: 'remaining budget', allowance: 30, remaining: 10, free: 10, duration: 15, used: 0 },
  { name: 'no fit', allowance: 15, free: 15, duration: 20, used: 0 }
];

const selection = {
  // Two occurrences, plus two independent records with the same title.
  series: { title: 'Blind-spot review', instances: ['first', 'second'], independent: ['solo-a', 'solo-b'],
    count: 3, used: 30 },
  // Reverse input, preserve output. Four equal durations, one older, then stable ID.
  ties: { input: ['c', 'b', 'a', 'old'], picks: ['old', 'a', 'b'] },
  ranked: { input: ['ordinary', 'unlock', 'deadline'], picks: ['deadline', 'unlock'] },
  missingEstimate: { unconfirmedMoves: 0 }
};

module.exports = { NOW, TODAY, TUE, MIN, plan, sunday, sundayExpected, protectedCases, windows, selection };
