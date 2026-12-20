(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.PlannerSnapshot = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  const rank = { ready: 0, overdue: 0, resume: 1, today: 2, earlier: 3, upcoming: 4, other: 5 };
  const compare = (a, b) => (a < b ? -1 : a > b ? 1 : 0);
  const priority = (r) => r.priority === 'p1' ? 1 : r.priority === 'p2' ? 2 : 3;
  const finished = (r) => Number(r.completedAt || r.updatedAt || 0);

  // Same local calendar day as itemIsoDate, even for legacy plans without planDate.
  function dayKey(item, time) {
    if (/^\d{4}-\d{2}-\d{2}$/.test(item.planDate)) return item.planDate;
    if (!time) return '9999';
    const d = new Date(time);
    const pad = (n) => String(n).padStart(2, '0');
    return `${d.getFullYear()}-${pad(d.getMonth() + 1)}-${pad(d.getDate())}`;
  }

  function byAge(a, b) {
    return Number(a.createdAt || 0) - Number(b.createdAt || 0) || compare(String(a.id), String(b.id));
  }

  // Immediate decisions share a tier. At equal priority verify first, then
  // earliest trigger. Otherwise prefer pinned work within a priority, then
  // date/time. Nonurgent upcoming dates stay chronological. Age and ID settle ties.
  function order(a, b) {
    if (a.rank !== b.rank) return a.rank - b.rank;
    const date = compare(a.day, b.day);
    if (a.rank === rank.upcoming && date) return date;
    const byPriority = priority(a.item) - priority(b.item);
    if (byPriority) return byPriority;
    if (a.ready || a.overdue) {
      if (a.ready !== b.ready) return a.ready ? -1 : 1;
    } else {
      const pinned = Number(!!b.item.isFocusOutcome) - Number(!!a.item.isFocusOutcome);
      if (pinned) return pinned;
      if (date) return date;
    }
    return compare(a.time || Infinity, b.time || Infinity) || byAge(a.item, b.item);
  }

  function seriesGroups(active) {
    const groups = new Map();
    for (const item of active) {
      const key = item.seriesId;
      if (typeof key !== 'string' || !key.trim()) continue;
      if (!groups.has(key)) groups.set(key, { seriesId: key, items: [] });
      groups.get(key).items.push(item);
    }
    return [...groups.values()].filter((group) => group.items.length > 1);
  }

  function decision(row, selected) {
    if (!row) return null;
    const { item, kind } = row;
    const reason = {
      ready: item.delegationStatus === 'done' ? 'Staff reported done' : 'Hold matured',
      overdue: 'Reminder due',
      resume: 'Resume work in progress',
      today: item.isFocusOutcome ? 'Pinned for today' : 'Scheduled today',
      earlier: 'Review an earlier plan'
    }[kind];
    return { item, kind, reason: selected ? `Your selection · ${reason}` : reason };
  }

  /**
   * build(plModel(), { isHold(record), isReady(record, now), focusId?, selectedId? })
   * Fresh arrays retain original records. Date buckets keep plModel membership.
   * Both badge sets span all active IDs and may overlap each other and dates.
   * groups contains { seriesId, items } for repeated explicit active series only.
   * next is null or { item, kind, reason }. An actionable selection overrides
   * the recommendation without reordering badges. Otherwise use ready/overdue,
   * resume (focusId), today, then earlier for optional review. No date moves.
   */
  function build(model, { isHold, isReady, focusId, selectedId }) {
    const { now, buckets } = model;
    const today = new Set(buckets.today);
    const earlier = new Set(buckets.earlier);
    const upcoming = new Set(buckets.upcoming);
    const rows = model.active.map((item) => {
      const hold = isHold(item);
      const due = Number(item.dueAt || 0);
      const time = Number(item.matureAt || due);
      const overdue = !!item.hasAlarm && due > 0 && now >= due && !hold;
      const ready = !!isReady(item, now);
      const waiting = hold || (item.assigneeName && ['sent', 'seen', 'working'].includes(item.delegationStatus));
      let kind = null;
      if (ready) kind = 'ready';
      else if (overdue) kind = 'overdue';
      else if (!waiting && (today.has(item) || earlier.has(item))) {
        if (item.id === focusId) kind = 'resume';
        else kind = today.has(item) ? 'today' : 'earlier';
      }
      const tier = kind || (upcoming.has(item) ? 'upcoming' : 'other');
      return { item, ready, overdue, kind, rank: rank[tier], time, day: dayKey(item, time) };
    }).sort(order);

    const selected = rows.find((r) => r.kind && r.item.id === selectedId);
    const active = rows.map((r) => r.item);
    return {
      overdue: rows.filter((r) => r.overdue).map((r) => r.item),
      ready: rows.filter((r) => r.ready).map((r) => r.item),
      earlier: active.filter((item) => earlier.has(item)),
      today: active.filter((item) => today.has(item)),
      upcoming: active.filter((item) => upcoming.has(item)),
      completed: [...model.completed].sort((a, b) => finished(b) - finished(a) || byAge(a, b)),
      active,
      groups: seriesGroups(active),
      next: decision(selected || rows.find((r) => r.kind), !!selected)
    };
  }

  return { build };
});
