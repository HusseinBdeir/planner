(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./proposal.js'));
  else if (typeof define === 'function' && define.amd) define(['./proposal'], factory);
  else root.PlannerFocus = factory(root.PlannerProposal);
})(typeof window !== 'undefined' ? window : globalThis, function (Proposal) {
  'use strict';

  /**
   * Persist the returned JSON state (initially null). Times are epoch ms.
   * start(state,id,now) starts/resumes. If another ID is running it returns
   * state unchanged. Cancel keeps it, switchTo(state,id,now) confirms Pause.
   * checkpoint(state,now), pause(state,now), elapsed(state,now,id?) in ms.
   * state.startedAt != null means running. acknowledge(state,quiet=true)
   * silences repeat prompts. clear(state,id?) forgets one timer on explicit Done.
   * The reminder owns checklist and completion. No clock transition writes either.
   *
   * overrun({model:plModel(), id, state?, totalMin?, ...day, days?}) previews
   * a new TOTAL focus estimate (defaults to at least elapsed time). Without
   * state, assume the task is continuing now. Returns
   * extraMin, overMin (capacity deficit), shortenTo, prompt, nextBoundary,
   * moves with before/after date and slot, or {ok:false,reason:'unsolvable',
   * moves:[]}. Only Today rows may move, in buckets.today order on ties.
   * slots({model,id,days?,...day}) -> {ok,slots:[{date,slot,start,end,
   * remainingMin,estimated}]}. Week excludes the selected row from its load.
   * days = [{date:'YYYY-MM-DD', ...day}] for supplied destinations only.
   * Top-level day is Today. Each day takes proposal workingHours, fixed,
   * prayerBuffers, budgetMin, remainingMin and slotAt(epochMs) (optional,
   * chronological morning/afternoon/evening, otherwise one all-day window).
   * allowance caps total planned minutes for that day. remainingMin is spare
   * budget BEFORE edits. All previews are pure. Recompute before committing.
   * Both searches share one 30,000-unit limit per call. On exhaustion:
   * {ok:false,manual:true,reason:'search-limit'} and empty moves or slots.
   */
  const MIN = 60000;
  const limit = Symbol('search-limit');
  function bounded(search, field) {
    return options => {
      let left = 30000;
      const spend = (cost = 1) => { if ((left -= cost) < 0) throw limit; };
      try {
        return search(options, spend);
      } catch (error) {
        if (error !== limit) throw error;
        return { ok: false, manual: true, reason: 'search-limit', [field]: [] };
      }
    };
  }
  const unfinished = Symbol('unfinished');
  const duration = r => r[unfinished] ?? (r.estSource !== 'unknown' && Number.isFinite(r.estMin) ? Math.max(0, Math.ceil(r.estMin)) : 0);
  const sum = (rows, value) => rows.reduce((n, r) => n + value(r), 0);
  const entry = (state, id) => state?.entries.find(e => e.id === id);

  function elapsed(state, now, id = state?.id) {
    const running = id === state?.id && state?.startedAt != null;
    return (entry(state, id)?.ms || 0) + (running ? Math.max(0, now - state.startedAt) : 0);
  }

  function checkpoint(state, now) {
    if (state?.startedAt == null || !(now > state.startedAt)) return state;
    const ms = elapsed(state, now);
    return { ...state, startedAt: now, entries: state.entries.map(e => e.id === state.id ? { ...e, ms } : e) };
  }

  function start(state, id, now) {
    if (!id || !Number.isFinite(now) || state?.startedAt != null) return state;
    const entries = state?.entries || [];
    return { id, startedAt: now, entries: entry(state, id) ? entries : [...entries, { id, ms: 0 }] };
  }

  function pause(state, now) {
    return state?.startedAt == null ? state : { ...checkpoint(state, now), startedAt: null };
  }

  function switchTo(state, id, now) {
    if (!id || !Number.isFinite(now)) return state;
    return start(state?.id === id ? state : pause(state, now), id, now);
  }

  function acknowledge(state, quiet = true) {
    return state && { ...state, entries: state.entries.map(e => e.id === state.id ? { ...e, quiet } : e) };
  }

  function clear(state, id = state?.id) {
    if (!state) return null;
    const entries = state.entries.filter(e => e.id !== id);
    if (!entries.length) return null;
    return state.id === id ? { id: entries[entries.length - 1].id, startedAt: null, entries } : { ...state, entries };
  }

  // Split at the app's actual local slot transitions, including offset changes.
  function periods(windows, slotAt) {
    const groups = [];
    for (const [a, end] of windows) {
      let start = a;
      while (start < end) {
        const slot = slotAt ? slotAt(start) : '';
        let lo = start, hi = end;
        if (slotAt && slotAt(end - 1) !== slot) {
          while (hi - lo > 1) {
            const mid = Math.floor((hi + lo) / 2);
            if (slotAt(mid) === slot) lo = mid;
            else hi = mid;
          }
        }
        let group = groups.find(g => g.slot === slot);
        if (!group) groups.push(group = { slot, gaps: [], rows: [] });
        group.gaps.push([start, hi]);
        start = hi;
      }
    }
    return groups;
  }

  const flexible = reason => ['not-earlier', 'future', 'deadline'].includes(reason);
  const slotOf = r => r.daySlot || (['family', 'want_to_do'].includes(r.category) ? 'evening' : 'morning');
  const home = (day, r) => day.groups.find(g => !g.slot || g.slot === slotOf(r));

  function calendar(options, spend) {
    const { model, days = [], id, budgetMin = 240 } = options;
    const dates = new Map([[model.tIso, options]]);
    for (const d of days) if (d.date >= model.tIso) dates.set(d.date, d.date === model.tIso ? { ...options, ...d } : d);
    const result = [];
    for (const date of [...dates.keys()].sort()) {
      const d = dates.get(date), today = date === model.tIso;
      const now = today ? model.now : new Date(date + 'T00:00:00').getTime();
      const rows = today ? model.buckets.today : model.active.filter(r => r.planDate === date);
      // Zero allowance keeps all rows in exclusions. Empty Earlier makes the
      // proposal's protection reasons independent of automatic date selection.
      const preview = Proposal.propose({ ...d, allowance: 0, excludeIds: options.excludeIds,
        model: { ...model, now, tIso: date, buckets: { today: rows, earlier: [] } } });
      const reasons = new Map(preview.exclusions.map(e => [e.id, e.reason]));
      const groups = periods(preview.windows, d.slotAt);
      const day = { date, groups, reasons, estimated: preview.estimated, load: 0, valid: preview.ok };
      for (const row of rows) {
        const why = reasons.get(row.id);
        if (['completed', 'verified', 'parked', 'assigned', 'snoozed'].includes(why) ||
            row.isDelegated || row.assigneeId || row.assigneeName || row.delegationStatus || row.taskToken ||
            row.snoozedUntil > now || row.snoozeUntil > now || row.status === 'snoozed') continue;
        day.load += duration(row);
        // Fixed intervals have already been subtracted from every gap.
        if (row.id === id || row.dueAt || row.matureAt || why === 'hold') continue;
        const group = home(day, row);
        if (!group) day.groups.push({ slot: slotOf(row), gaps: [], rows: [row] });
        else group.rows.push(row);
      }
      day.limit = Math.min(d.budgetMin ?? budgetMin, d.allowance ?? Infinity, day.load + (d.remainingMin ?? Infinity));
      for (const group of groups) group.spend = spend;
      const selected = rows.find(r => r.id === id);
      if (selected) day.load -= duration(selected);
      result.push(day);
    }
    return result;
  }

  // Whole jobs in each gap can always run earliest-deadline first. Search
  // only their gap assignments, backtracking if a later job would be stranded.
  function pack(group) {
    group.spend(1 + group.rows.length + group.gaps.length);
    const rows = [...group.rows].sort((a, b) => (a.deadlineAt || Infinity) - (b.deadlineAt || Infinity));
    const cursor = group.gaps.map(g => g[0]), times = new Map();
    if (sum(rows, duration) * MIN > sum(group.gaps, ([s, e]) => e - s)) return null;
    function fit(i) {
      group.spend();
      if (i === rows.length) return true;
      const r = rows[i], ms = duration(r) * MIN;
      if (!ms) return false;
      for (let j = 0; j < cursor.length; j++) {
        group.spend();
        const start = cursor[j], end = start + ms;
        if (end > group.gaps[j][1] || end > (r.deadlineAt || Infinity)) continue;
        cursor[j] = end;
        times.set(r.id, { start, end });
        if (fit(i + 1)) return true;
        cursor[j] = start;
      }
      return false;
    }
    return fit(0) ? { times, left:
      cursor.reduce((n, t, j) => n + Math.floor((group.gaps[j][1] - t) / MIN), 0) } : null;
  }

  function destination(day, group, row) {
    const packed = pack(group);
    return { date: day.date, slot: group.slot || slotOf(row), ...packed.times.get(row.id),
      remainingMin: Math.min(day.limit - day.load, packed.left), estimated: day.estimated };
  }

  function slots(options, spend) {
    const { model, id, days } = options;
    const row = model.active.find(r => r.id === id);
    const calendarDays = calendar(options, spend), reason = calendarDays[0].reasons.get(id);
    if (!row || !flexible(reason) || !duration(row))
      return { ok: false, reason: !row ? 'missing' : !flexible(reason) ? reason : 'needs-estimate', slots: [] };
    const slots = [];
    for (const day of calendarDays) {
      if (days && !days.some(d => d.date === day.date)) continue;
      day.load += duration(row);
      if (!day.valid || day.load > day.limit || !day.groups.every(pack)) continue;
      for (const group of day.groups) {
        group.rows.push(row);
        if (pack(group)) slots.push(destination(day, group, row));
        group.rows.pop();
      }
    }
    return { ok: !!slots.length, slots, reason: slots.length ? '' : 'no-fit' };
  }

  const feasible = day => day.valid && day.load <= day.limit && day.groups.every(pack);
  const order = ['morning', 'afternoon', 'evening'];

  // Try fixing the smallest number of IDs first. Decide which rows stay
  // before assigning destinations, so an early destination can't break a tie.
  function repair(days, rows, spend) {
    const today = days[0];
    if (feasible(today)) return [];
    const future = days.slice(1).filter(feasible);
    const spare = d => Math.min(d.limit - d.load, sum(d.groups, g => pack(g).left));
    if (today.load - today.limit > sum(future, spare)) return null;
    const targets = [today, ...future]
      .flatMap(day => day.groups.filter(g => g.gaps.length).map(group => ({ day, group })));
    const choices = rows.map(row => ({ row, source: home(today, row),
      targets: targets.filter(({ day, group }) => day !== today || order.indexOf(group.slot) > order.indexOf(slotOf(row))) }))
      .filter(c => c.targets.length && c.source?.rows.includes(c.row));
    if (!choices.length) return null;

    const moved = [], placed = [];
    function assign(i) {
      spend();
      if (i === moved.length) return placed.map(({ row, day, group }) => {
        const dest = destination(day, group, row);
        return { id: row.id, before: { planDate: row.planDate, daySlot: row.daySlot },
          after: { planDate: dest.date, daySlot: dest.slot }, ...dest };
      });
      const { row, targets } = moved[i];
      for (const { day, group } of targets) {
        spend();
        if (day.load + duration(row) > day.limit) continue;
        day.load += duration(row);
        group.rows.push(row);
        placed.push({ row, day, group });
        const result = pack(group) && assign(i + 1);
        placed.pop();
        group.rows.pop();
        day.load -= duration(row);
        if (result) return result;
      }
      return null;
    }

    // Maximum minutes removable with k choices from each suffix.
    spend(choices.length * (choices.length + 1) / 2);
    const bounds = Array.from({ length: choices.length + 1 }, () => [0]);
    for (let i = choices.length - 1; i >= 0; i--) {
      for (let k = 1; k <= choices.length - i; k++) bounds[i][k] = Math.max(bounds[i + 1][k] || 0,
        duration(choices[i].row) + bounds[i + 1][k - 1]);
    }
    function choose(i, left) {
      spend();
      if (!left) return feasible(today) ? assign(0) : null;
      if (choices.length - i < left || today.load - today.limit > bounds[i][left]) return null;
      const kept = choose(i + 1, left);
      if (kept) return kept;
      const c = choices[i], index = c.source.rows.indexOf(c.row);
      c.source.rows.splice(index, 1);
      today.load -= duration(c.row);
      moved.push(c);
      const result = choose(i + 1, left - 1);
      moved.pop();
      today.load += duration(c.row);
      c.source.rows.splice(index, 0, c.row);
      return result;
    }
    for (let count = 1; count <= choices.length; count++) {
      const result = choose(0, count);
      if (result) return result;
    }
    return null;
  }

  function overrun(options, spend) {
    const { model, state, id = state?.id } = options;
    const row = model.active.find(r => r.id === id);
    const days = calendar({ ...options, id }, spend), today = days[0];
    const reason = today.reasons.get(id);
    const fail = reason => ({ ok: false, reason, moves: [] });
    if (!row) return fail('missing');
    if (!flexible(reason) && !['pinned', 'high-priority'].includes(reason)) return fail(reason);
    if (!duration(row)) return fail('needs-estimate');
    if (!today.valid) return fail('invalid-window');
    const spent = elapsed(state, model.now, id);
    const requested = options.totalMin ?? duration(row);
    if (!Number.isFinite(requested) || requested <= 0) return fail('invalid-estimate');
    const totalMin = Math.ceil(Math.max(requested, spent / MIN));
    const extraMin = Math.max(0, totalMin - duration(row));
    const gaps = today.groups.flatMap(g => g.gaps);
    const nextBoundary = gaps.length ? (gaps[0][0] > model.now ? gaps[0][0] : gaps[0][1]) : null;
    const work = sum(today.groups, g => sum(g.rows, duration));
    const available = sum(gaps, ([s, e]) => (e - s) / MIN);
    const overMin = Math.ceil(Math.max(0, today.load + totalMin - today.limit,
      work + Math.max(0, requested - spent / MIN) - available));
    const movable = model.buckets.today.filter(r => r.id !== id && r.id !== options.chosenId &&
      flexible(today.reasons.get(r.id)) && duration(r));

    // Time already spent consumes budget but never consumes a second future
    // window. A running task must continue now, a paused one can resume later.
    function tryTotal(total, allowMoves) {
      const remaining = Math.max(0, total * MIN - spent);
      const running = !state || (state.id === id && state.startedAt != null);
      const possible = !remaining ? [null] : running ? gaps.filter(([a, b]) => a === model.now &&
        a + remaining <= Math.min(b, row.deadlineAt || Infinity)) : today.groups.filter(g => g.gaps.length);
      let best = null;
      today.load += Math.ceil(Math.max(total, spent / MIN));
      for (const slot of possible) {
        // A paused task may follow an earlier deadline within the same gap.
        if (slot && running) slot[0] += remaining;
        else if (slot) slot.rows.push({ id, deadlineAt: row.deadlineAt, [unfinished]: remaining / MIN });
        const result = allowMoves ? repair(days, movable, spend) : feasible(today) ? [] : null;
        if (slot && running) slot[0] -= remaining;
        else if (slot) slot.rows.pop();
        if (result && (!best || result.length < best.length)) best = result;
        if (best?.length === 0) break;
      }
      today.load -= Math.ceil(Math.max(total, spent / MIN));
      return best;
    }
    const moves = tryTotal(requested, true);
    let shortenTo = null;
    if (moves?.length !== 0) {
      let lo = Math.max(1, Math.ceil(spent / MIN)), hi = totalMin - 1;
      while (lo <= hi) {
        const mid = Math.floor((lo + hi) / 2);
        if (tryTotal(mid, false)) { shortenTo = mid; lo = mid + 1; }
        else hi = mid - 1;
      }
    }
    return { ok: !!moves, reason: moves ? '' : 'unsolvable', moves: moves || [], totalMin, extraMin, overMin,
      shortenTo, nextBoundary, prompt: extraMin > 0 && !entry(state, id)?.quiet };
  }

  return { start, pause, switchTo, checkpoint, elapsed, acknowledge, clear,
    slots: bounded(slots, 'slots'), overrun: bounded(overrun, 'moves') };
});
