(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory();
  else if (typeof define === 'function' && define.amd) define([], factory);
  else root.PlannerProposal = factory();
})(typeof window !== 'undefined' ? window : globalThis, function () {
  'use strict';

  /**
   * propose({model: plModel(), allowance, budgetMin=240, remainingMin?, chosenId?,
   *   excludeIds?, workingHours?, fixed?, prayerBuffers?, slotAt?(ms)}) -> preview.
   * Minutes for amounts, epoch ms for times. Pass lists of [start,end) pairs.
   * Omitted hours estimate until local midnight, [] means closed. Buffers can
   * also be {epochMs,beforeMin,afterMin}. remainingMin overrides budget minus load.
   * slotAt(start) may supply the app's daySlot. Otherwise only date/horizon move.
   * Only flexible Earlier records move. Optional fields: deadlineAt (dueAt is fixed), unlocks, seriesId,
   * blocked, snoozedUntil, estSource ('inferred' or 'unknown'). No default length.
   * items have id/title/estMin/reason/inferred/start/end. slack = capacity - used.
   * alternatives[].replaces lists swappable IDs. exclusions and urgent give id/reason.
   * Review urgent before Apply. allowance:0 also returns urgent (independent of budget).
   * unknownFixed lists {id,start} for personal cutoffs without a known end,
   * earliest first. A personal timed task stays fixed even if it has an alarm.
   * Only otherwise eligible Earlier records can have reason 'needs-estimate'.
   *
   * swap(preview, outId, freshOptions, inId?) -> preview. Check ok and conflicts.
   * Pass back the whole preview (including swapTrail) to cycle the same slot.
   * validate(preview, freshOptions) and apply(preview, freshOptions) return
   * {ok, changes:[{id,before,after}], conflicts:[{id,reason}]}. Only apply
   * supplies a JSON receipt. Commit all returned after patches synchronously.
   * undo(receipt, freshModel) returns only safe patches, even on partial success.
   * A null patch field restores absence. All functions are pure.
   */
  const MIN = 60000;
  const compare = (a, b) => a < b ? -1 : a > b ? 1 : 0;
  const minutes = n => Number.isFinite(n) && n > 0 ? Math.floor(n) : 0;
  const duration = r => r.estSource === 'unknown' || !Number.isFinite(r.estMin) ? 0 : Math.max(0, Math.ceil(r.estMin));
  const sum = rows => rows.reduce((n, r) => n + r.estMin, 0);
  const conflict = (reason, id = null) => ({ id, reason });
  const failed = conflicts => ({ ok: false, changes: [], conflicts });
  // Also detect edits within the same updatedAt tick. Ignore key order after reload.
  const revision = r => JSON.stringify(r, (_, v) => v && typeof v === 'object' && !Array.isArray(v)
    ? Object.fromEntries(Object.keys(v).sort().map(k => [k, v[k]])) : v);

  function interval(pair) {
    if (Array.isArray(pair)) return pair;
    if (pair?.epochMs != null) return [pair.epochMs - minutes(pair.beforeMin) * MIN,
      pair.epochMs + minutes(pair.afterMin) * MIN];
    return [pair?.start, pair?.end];
  }

  function inactiveReason(r) {
    if (r.deleted || r.completed || r.completedAt || ['done', 'completed'].includes(r.status)) return 'completed';
    if (r.verified || r.verifiedAt || r.status === 'verified' || r.delegationStatus === 'verified') return 'verified';
    return r.kind === 'parked' ? 'parked' : '';
  }

  const hold = r => r.isHold || r.matureAt || ['wait', 'payment', 'hold', 'timer'].includes(r.kind) ||
    ['verify', 'shipping', 'payments'].includes(r.category);
  const assigned = r => r.isDelegated || r.assigneeId || r.assigneeName || r.delegationStatus || r.taskToken;
  const snoozed = (r, now) => r.snoozedUntil > now || r.snoozeUntil > now || r.status === 'snoozed';
  const personal = (r, now) => !inactiveReason(r) && !assigned(r) && !snoozed(r, now);

  function availability({ model, workingHours, fixed = [], prayerBuffers = [] }) {
    const { now, active } = model;
    const midnight = new Date(now).setHours(24, 0, 0, 0);
    const hours = (workingHours ?? [[now, midnight]]).map(interval);
    const busy = [...fixed, ...prayerBuffers].map(interval);
    const ends = new Map(), unknown = [];
    for (const r of active) {
      const start = Number(r.matureAt || r.dueAt);
      if (!(start > 0 && start < midnight) || !personal(r, now)) continue;
      const estimate = duration(r);
      let end = Number(r.endAt);
      if (!Number.isFinite(end) || end < start) end = estimate ? start + estimate * MIN : 0;
      if (end > now) {
        ends.set(r.id, end);
        busy.push([start, end]);
      } else if (!end && start >= now && !hold(r) && !['reminder', 'alarm'].includes(r.kind)) {
        unknown.push({ id: r.id, start });
      }
    }
    if ([...hours, ...busy].some(([a, b]) => !Number.isFinite(a) || !Number.isFinite(b) || b < a)) return null;
    // Union working hours first, then remove each occupied interval only where still free.
    let free = [];
    for (const [a, b] of hours.sort((x, y) => x[0] - y[0])) {
      const start = Math.max(now, a), end = Math.min(midnight, b);
      if (end <= start) continue;
      const prev = free[free.length - 1];
      if (prev && start <= prev[1]) prev[1] = Math.max(prev[1], end);
      else free.push([start, end]);
    }
    for (const [a, b] of busy) {
      if (a === b) continue;
      free = free.flatMap(([s, e]) => e <= a || s >= b ? [[s, e]]
        : [...(s < a ? [[s, a]] : []), ...(b < e ? [[b, e]] : [])]);
    }
    // Report only cutoffs that actually remove time after known commitments.
    const unknownFixed = unknown.filter(r => free.some(([, e]) => e > r.start))
      .sort((a, b) => a.start - b.start || compare(a.id, b.id));
    if (unknownFixed.length) {
      const limit = unknownFixed[0].start;
      free = free.filter(([s]) => s < limit).map(([s, e]) => [s, Math.min(limit, e)]);
    }
    return { windows: free, unknownFixed, midnight, ends };
  }

  function deadlineReason(r, now, free) {
    const deadline = Number(r.deadlineAt);
    if (!(deadline > 0)) return '';
    if (deadline <= now) return 'missed-deadline';
    if (!free || deadline > free.midnight) return '';
    // A fixed commitment already occupies its own slot. Never require a second one.
    const end = free.ends.get(r.id);
    if (end > now) return end > deadline ? 'deadline' : '';
    const ms = duration(r) * MIN;
    return ms && !free.windows.some(([s, e]) => s + ms <= Math.min(e, deadline)) ? 'deadline' : '';
  }

  function protectedReason(r, now) {
    if (hold(r)) return 'hold';
    if (r.hasAlarm) return 'alarm';
    if (r.dueAt || r.locked || r.fixed) return 'timed';
    if (r.isFocusOutcome || r.pinned) return 'pinned';
    if (['p1', 'p2'].includes(r.priority)) return 'high-priority';
    if (r.blocked || r.blockedBy?.length || r.status === 'blocked' || r.delegationStatus === 'blocked') return 'blocked';
    if (snoozed(r, now)) return 'snoozed';
    if (assigned(r)) return 'assigned';
    return '';
  }

  // At most three whole tasks. Trying all six orders avoids stranding a long
  // task when the first small one could instead occupy a later, shorter gap.
  function arrange(rows, windows, capacity) {
    if (sum(rows) > capacity) return null;
    const series = rows.map(r => r.seriesId).filter(Boolean);
    if (new Set(series).size !== series.length) return null;
    function place(left, cursor) {
      if (!left.length) return [];
      for (const row of left) {
        const duration = row.estMin * MIN;
        const gap = windows.find(([s, e]) => Math.max(cursor, s) + duration <= Math.min(e, row.deadlineAt || Infinity));
        if (!gap) continue;
        const start = Math.max(cursor, gap[0]), end = start + duration;
        const rest = place(left.filter(r => r !== row), end);
        if (rest) return [{ ...row, start, end }, ...rest];
      }
      return null;
    }
    return place(rows, -Infinity);
  }

  function indexRecords(model) {
    const records = new Map();
    for (const r of [...model.active, ...(model.completed || [])]) {
      records.set(r.id, records.has(r.id) ? null : r);
    }
    return records;
  }

  function change(r, patch, now) {
    const before = { updatedAt: r.updatedAt ?? null };
    for (const k of Object.keys(patch)) before[k] = r[k] ?? null;
    const after = { ...patch, updatedAt: Math.max(now, Number(r.updatedAt || 0) + 1) };
    return { id: r.id, before, after, revision: revision(r) };
  }

  function build(options, wanted) {
    const { model, allowance, budgetMin = 240, remainingMin, chosenId, excludeIds, slotAt } = options;
    const { now, tIso, buckets } = model;
    const day = new Date(now);
    const local = [day.getFullYear(), String(day.getMonth() + 1).padStart(2, '0'), String(day.getDate()).padStart(2, '0')].join('-');
    const free = availability(options);
    const issue = local !== tIso ? 'day-changed' : !free ? 'invalid-window'
      : !Number.isFinite(allowance) || allowance < 0 ? 'needs-allowance' : '';
    const { windows = [], unknownFixed = [] } = free || {};
    const available = windows.reduce((n, [s, e]) => n + Math.floor((e - s) / MIN), 0);
    // plModel includes fallback lengths and other people's tasks in its display total.
    const load = buckets.today?.length
      ? buckets.today.reduce((n, r) => n + (personal(r, now) ? duration(r) : 0), 0)
      : model.plannedToday || 0;
    const remaining = minutes(remainingMin ?? (budgetMin - load));
    const capacity = issue ? 0 : Math.min(minutes(allowance), remaining, available);
    const records = indexRecords(model);
    const earlier = new Set(buckets.earlier.map(r => r.id));
    const excluded = new Set(excludeIds);
    const urgent = [], exclusions = [], candidates = [];
    for (const [id, r] of records) {
      if (!id || !r) {
        exclusions.push(conflict('invalid-id', id));
        continue;
      }
      const inactive = inactiveReason(r);
      if (inactive) {
        exclusions.push(conflict(inactive, id));
        continue;
      }
      const keep = protectedReason(r, now);
      const late = deadlineReason(r, now, free);
      const timed = r.matureAt || r.dueAt;
      if (r.delegationStatus === 'done' || (keep === 'hold' && timed > 0 && timed <= now)) urgent.push(conflict('verify', id));
      else if (keep === 'alarm' && timed > 0 && timed <= now) urgent.push(conflict('overdue', id));
      else if (late) urgent.push(conflict(late, id));
      const why = keep || late || (excluded.has(id) ? 'excluded' : r.planDate > tIso ? 'future'
        : !earlier.has(id) || !r.planDate || r.planDate >= tIso ? 'not-earlier' : !duration(r) ? 'needs-estimate' : '');
      if (why) {
        exclusions.push(conflict(why, id));
        continue;
      }
      const chosen = chosenId === id;
      const unlocks = !!(r.unlocks === true || r.unlocks?.length);
      const reason = chosen ? 'Your choice' : r.deadlineAt ? 'Explicit deadline'
        : unlocks ? 'Unlocks other work' : 'Fits your time';
      const row = { id, title: r.title, estMin: duration(r), inferred: r.estSource === 'inferred' || !!r.estInferred,
        deadlineAt: Number(r.deadlineAt || 0), seriesId: String(r.seriesId ?? '').trim(), reason, chosen, unlocks };
      if (!arrange([row], windows, capacity)) exclusions.push(conflict('no-fit', id));
      else candidates.push(row);
    }
    // Among equally important feasible options, prefer an exact fit, then age and ID.
    const exact = r => r.estMin === capacity || windows.some(([s, e]) => e - s === r.estMin * MIN);
    candidates.sort((a, b) => b.chosen - a.chosen || compare(a.deadlineAt || Infinity, b.deadlineAt || Infinity)
      || b.unlocks - a.unlocks || compare(records.get(a.id).priority || 'p3', records.get(b.id).priority || 'p3')
      || exact(b) - exact(a) || (records.get(a.id).createdAt || 0) - (records.get(b.id).createdAt || 0) || compare(a.id, b.id));

    let items = [];
    if (wanted) {
      if (issue) return failed([conflict(issue)]);
      const conflicts = exclusions.filter(r => wanted.includes(r.id));
      if (conflicts.length) return failed(conflicts);
      const rows = wanted.map(id => candidates.find(r => r.id === id));
      items = arrange(rows, windows, capacity);
      if (!items) return failed([conflict('no-fit')]);
    } else {
      for (const row of candidates) {
        items = arrange([...items, row], windows, capacity) || items;
        if (items.length === 3) break;
      }
    }
    const alternatives = [];
    for (const row of candidates) {
      if (items.some(r => r.id === row.id)) continue;
      const replaces = items.filter(out => arrange(items.map(r => r === out ? row : r), windows, capacity)).map(r => r.id);
      if (replaces.length) alternatives.push({ ...row, replaces });
      const repeated = row.seriesId && items.some(r => r.seriesId === row.seriesId);
      exclusions.push(conflict(repeated ? 'series' : replaces.length ? 'alternative' : 'no-fit', row.id));
    }
    const changes = items.map(row => {
      const patch = { planDate: tIso, horizon: 'today' };
      if (slotAt) patch.daySlot = slotAt(row.start);
      return change(records.get(row.id), patch, now);
    });
    const used = sum(items);
    return { ok: !issue, conflicts: issue ? [conflict(issue)] : [], tIso, now, chosenId, allowance, remaining, capacity,
      estimated: options.workingHours == null, windows, unknownFixed, items, used, slack: capacity - used,
      alternatives, exclusions, urgent, changes };
  }

  function propose(options) {
    return build(options);
  }

  function check(preview, options) {
    if (!preview.ok) return failed(preview.conflicts);
    const ids = preview.items.map(r => r.id);
    if (!ids.length || ids.length > 3 || new Set(ids).size !== ids.length || ids.length !== preview.changes.length)
      return failed([conflict('invalid-selection')]);
    if (preview.tIso !== options.model.tIso) return failed([conflict('day-changed')]);
    const records = indexRecords(options.model);
    const conflicts = [];
    ids.forEach((id, i) => {
      const r = records.get(id), c = preview.changes[i];
      if (!r) conflicts.push(conflict('missing', id));
      else if (c.id !== id || c.revision !== revision(r)) conflicts.push(conflict('changed', id));
    });
    if (conflicts.length) return failed(conflicts);
    const fresh = build(options, ids);
    if (!fresh.ok) return failed(fresh.conflicts);
    if (preview.chosenId !== fresh.chosenId) return failed([conflict('choice-changed')]);
    if (preview.allowance !== fresh.allowance || preview.remaining !== fresh.remaining ||
        preview.estimated !== fresh.estimated) return failed([conflict('capacity-changed')]);
    const newUrgent = fresh.urgent.filter(u => !preview.urgent.some(p => p.id === u.id && p.reason === u.reason));
    if (newUrgent.length) return failed(newUrgent);
    // Allow time spent reviewing within the same gap, never silently move past a boundary.
    const windows = preview.windows.filter(([, e]) => e > fresh.now).map(([s, e]) => [Math.max(s, fresh.now), e]);
    if (fresh.now < preview.now || JSON.stringify(windows) !== JSON.stringify(fresh.windows))
      return failed([conflict('windows-changed')]);
    fresh.changes.forEach((c, i) => {
      const old = preview.changes[i];
      const sameGap = preview.windows.some(([s, e]) => s <= preview.items[i].start && fresh.items[i].end <= e);
      if (!sameGap || c.id !== ids[i] || revision(c.before) !== revision(old.before) ||
          revision(c.after) !== revision({ ...old.after, updatedAt: c.after.updatedAt }))
        conflicts.push(conflict('schedule-changed', ids[i]));
    });
    if (conflicts.length) return failed(conflicts);
    return fresh;
  }

  function swap(preview, outId, options, inId) {
    const fresh = check(preview, options);
    if (!fresh.ok) return { ...preview, ...failed(fresh.conflicts) };
    // Unseen replacements in ranked order first, then least recently shown.
    const previous = preview.swapTrail || [];
    const trail = previous[previous.length - 1] === outId ? previous : [outId];
    const rank = new Map(trail.map((id, i) => [id, i + 1]));
    const choices = fresh.alternatives.filter(r => r.replaces.includes(outId) && (inId == null || r.id === inId));
    const next = choices.sort((a, b) => (rank.get(a.id) || 0) - (rank.get(b.id) || 0))[0];
    if (!next) return { ...preview, ok: false, conflicts: [conflict('no-replacement', outId)] };
    const swapped = build(options, fresh.items.map(r => r.id === outId ? next.id : r.id));
    swapped.swapTrail = [...trail.filter(id => id !== next.id), next.id];
    return swapped;
  }

  function validate(preview, options) {
    const { ok, changes, conflicts } = check(preview, options);
    return { ok, changes, conflicts };
  }

  function apply(preview, options) {
    const result = validate(preview, options);
    if (!result.ok) return result;
    const records = indexRecords(options.model);
    const receipt = result.changes.map(({ id, before, after }) =>
      ({ id, before, revision: revision({ ...records.get(id), ...after }) }));
    return { ...result, receipt };
  }

  function undo(receipt, model) {
    const records = indexRecords(model);
    const changes = [], conflicts = [];
    for (const { id, before, revision: expected } of receipt) {
      const r = records.get(id);
      if (!r || revision(r) !== expected) conflicts.push(conflict(r ? 'changed' : 'missing', id));
      else {
        const patch = { planDate: before.planDate, horizon: before.horizon };
        if ('daySlot' in before) patch.daySlot = before.daySlot;
        changes.push(change(r, patch, model.now));
        records.delete(id);
      }
    }
    return { ok: changes.length > 0, changes, conflicts };
  }

  return { propose, swap, validate, apply, undo };
});
