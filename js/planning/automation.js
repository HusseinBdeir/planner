(function (root, factory) {
  if (typeof module === 'object' && module.exports) module.exports = factory(require('./proposal.js'));
  else if (typeof define === 'function' && define.amd) define(['./proposal'], factory);
  else root.PlannerAutomation = factory(root.PlannerProposal);
})(typeof window !== 'undefined' ? window : globalThis, function (Proposal) {
  'use strict';

  /**
   * let s = A.open(saved, ownerTag); // local JSON, all rules initially off
   * const ctx = {event:'open', model:plModel(), fajrAt, fit:plFitOptions(45)};
   * A.preview('fajr', ctx, s) -> {trigger,scope,example,suggestions,...} dry run
   * s = A.configure(s,'fajr',{enabled:true, quiet:['22:00','06:00']},now);
   * s = A.configure(s,'fajr',{paused:true},now); A.remove(s,'fajr',now)
   * s = A.defer(s, reminder, uniqueActionId, now); // explicit deferrals only
   * const {state,suggestions} = A.evaluate(s,ctx); // open | resume | close
   * Persist only state. Render suggestions by key, announce only fresh ones.
   * Each has {rule,key,ids,fresh}; fajr includes allowance and proposal.
   * A.suppress(state,key,until,now) hides through an epoch ms (null = indefinitely).
   * Times in ms, quiet hours local. No automatic commits, sends or notifications.
   */
  const descriptions = {
    fajr: { trigger: 'First open or resume after Fajr', scope: 'Flexible earlier plans',
      example: 'Prepare a 45-minute draft for review. Keep fixed plans in place.' },
    promises: { trigger: 'When closing the day', scope: 'Shared assignments awaiting resolution',
      example: 'Show outstanding promises and reports still waiting for your review.' },
    park: { trigger: 'After two deferrals', scope: 'Earlier plans in the same recurring series',
      example: 'Ask whether to park this series. Leave all dates unchanged.' }
  };
  const ids = Object.keys(descriptions);
  const belongs = (key, rule) => key === rule || key.startsWith(rule + ':');
  const clock = /^([01]\d|2[0-3]):[0-5]\d$/;
  const time = t => Number(t.slice(0, 2)) * 60 + Number(t.slice(3));
  const quietValid = q => Array.isArray(q) && q.length === 2 && q.every(t => typeof t === 'string' && clock.test(t));
  function quiet(q, now) {
    if (!q) return false;
    if (!quietValid(q)) return true;
    const [start, end] = q.map(time), d = new Date(now);
    const minute = d.getHours() * 60 + d.getMinutes();
    return start <= end ? minute >= start && minute < end : minute >= start || minute < end;
  }

  function open(saved, owner) {
    owner = owner || 'unpaired';
    if (saved?.v === 1 && saved.owner === owner && saved.rules &&
        ['activity', 'deferrals', 'suppressed', 'runs'].every(k => Array.isArray(saved[k]))) {
      return JSON.parse(JSON.stringify(saved));
    }
    return { v: 1, owner, rules: {}, activity: [], deferrals: [], suppressed: [], runs: [] };
  }

  function log(s, rule, action, at, count) {
    const event = { rule, action, at };
    if (count != null) event.count = count;
    return { ...s, activity: [event, ...s.activity].slice(0, 40) };
  }

  function configure(s, id, change, now) {
    if (!ids.includes(id)) return s;
    const old = s.rules[id] || { enabled: false, paused: false, quiet: null, lastRun: null };
    const rule = { ...old };
    for (const k of ['enabled', 'paused']) if (typeof change[k] === 'boolean') rule[k] = change[k];
    if (change.quiet !== undefined) {
      if (change.quiet !== null && !quietValid(change.quiet)) return s;
      rule.quiet = change.quiet && [...change.quiet];
    }
    if (JSON.stringify(old) === JSON.stringify(rule)) return s;
    const action = !rule.enabled ? 'disabled' : rule.paused ? 'paused' : old.paused ? 'resumed' : old.enabled ? 'updated' : 'enabled';
    return log({ ...s, rules: { ...s.rules, [id]: rule } }, id, action, now);
  }

  function remove(s, id, now) {
    if (!ids.includes(id) || !s.rules[id]) return s;
    const rules = { ...s.rules };
    delete rules[id];
    const keep = r => !belongs(r.key, id);
    return log({ ...s, rules, suppressed: s.suppressed.filter(keep), runs: s.runs.filter(keep),
      deferrals: id === 'park' ? [] : s.deferrals }, id, 'deleted', now);
  }

  function suppress(s, key, until, now) {
    const rule = ids.find(id => belongs(key, id));
    if (!rule || !s.rules[rule] || !(until === null || (Number.isFinite(until) && until > now))) return s;
    const suppressed = [...s.suppressed.filter(e => e.key !== key), { key, until }];
    return log({ ...s, suppressed }, rule, 'suppressed', now);
  }

  // Repeating reminders may reuse a single ID. Never infer a series from a title.
  function seriesKey(r) {
    const series = typeof r.seriesId === 'string' && r.seriesId.trim();
    if (series) return 'park:series:' + series;
    return ['daily', 'weekly'].includes(r.recur) && r.id ? 'park:item:' + r.id : '';
  }

  function defer(s, reminder, actionId, now) {
    const rule = s.rules.park, key = seriesKey(reminder);
    if (!rule?.enabled || rule.paused || !key || !actionId || reminder.deleted || reminder.completed || reminder.kind === 'parked') return s;
    const events = s.deferrals.find(d => d.key === key)?.events || [];
    if (events.length >= 2 || events.includes(actionId)) return s;
    const deferrals = [...s.deferrals.filter(d => d.key !== key), { key, events: [...events, actionId] }];
    return log({ ...s, deferrals }, 'park', 'deferred', now, events.length + 1);
  }

  function clearDeferrals(s, key, now) {
    if (!belongs(key, 'park')) return s;
    const deferrals = s.deferrals.filter(d => d.key !== key);
    const runs = s.runs.filter(r => r.key !== key);
    if (deferrals.length === s.deferrals.length && runs.length === s.runs.length) return s;
    return log({ ...s, deferrals, runs }, 'park', 'parked', now);
  }

  function inQuietHours(s, now) {
    if (!s || !s.rules) return false;
    return ids.some(id => s.rules[id]?.enabled && !s.rules[id]?.paused && s.rules[id]?.quiet && quiet(s.rules[id].quiet, now));
  }

  const parkEligible = (r, now) => {
    if (!r || r.deleted || r.completed || r.completedAt || ['done', 'completed', 'verified'].includes(r.status)) return false;
    if (r.verified || r.verifiedAt || r.delegationStatus === 'verified' || r.kind === 'parked') return false;
    if (r.isHold || r.matureAt || ['wait', 'payment', 'hold', 'timer'].includes(r.kind) || ['verify', 'shipping', 'payments'].includes(r.category)) return false;
    if (r.isDelegated || r.assigneeId || r.assigneeName || r.delegationStatus || r.taskToken) return false;
    if (r.snoozedUntil > now || r.snoozeUntil > now || r.status === 'snoozed') return false;
    return true;
  };

  function evaluate(s, { model, event, fajrAt, fit = {} }) {
    const { now, tIso } = model;
    const suggestions = [];
    const visit = event === 'open' || event === 'resume';
    const suppressed = s.suppressed.filter(r => r.until === null || r.until > now);
    const runs = s.runs.filter(r => r.day === tIso);
    let state = suppressed.length === s.suppressed.length && runs.length === s.runs.length ? s : { ...s, suppressed, runs };
    const enabled = id => state.rules[id]?.enabled === true && !state.rules[id].paused && !quiet(state.rules[id].quiet, now);
    const hidden = key => suppressed.some(r => key === r.key || (r.key === 'park' && belongs(key, 'park')));
    function offer(rule, key, ids, details = {}) {
      if (hidden(key)) return;
      const fresh = !state.runs.some(r => r.key === key);
      suggestions.push({ rule, key, ids, fresh, ...details });
      if (!fresh) return;
      const rules = { ...state.rules, [rule]: { ...state.rules[rule], lastRun: now } };
      state = log({ ...state, rules, runs: [...state.runs, { key, day: tIso }] }, rule, 'prepared', now, ids.length);
    }

    const afterFajr = Number.isFinite(fajrAt) && fajrAt <= now && new Date(fajrAt).toDateString() === new Date(now).toDateString();
    let proposal;
    if (visit && enabled('fajr') && afterFajr && !hidden('fajr')) {
      proposal = Proposal.propose({ ...fit, model, allowance: 45 });
      if (proposal.ok) offer('fajr', 'fajr', proposal.items.map(r => r.id), { allowance: 45, proposal });
    }
    if (event === 'close' && enabled('promises')) {
      const outstanding = model.active.filter(r => r.assigneeName && !r.completed && !r.deleted &&
        ['sent', 'seen', 'working', 'blocked', 'done'].includes(r.delegationStatus));
      if (outstanding.length) offer('promises', 'promises', outstanding.map(r => r.id));
    }
    if (visit && enabled('park') && state.deferrals.some(d => d.events.length >= 2)) {
      const activePool = Array.isArray(model.active) ? model.active : (model.buckets?.earlier || []);
      for (const d of state.deferrals) {
        if (d.events.length < 2) continue;
        const members = activePool.filter(r => parkEligible(r, now) && seriesKey(r) === d.key);
        if (members.length) offer('park', d.key, members.map(r => r.id));
      }
    }
    return { state, suggestions };
  }

  function preview(id, ctx, s = open(null, 'sample')) {
    if (!ids.includes(id)) return null;
    const sample = { ...s, rules: { [id]: { ...s.rules[id], enabled: true, paused: false } } };
    return { id, ...descriptions[id], quiet: s.rules[id]?.quiet || null, lastRun: s.rules[id]?.lastRun ?? null,
      suggestions: ctx ? evaluate(sample, ctx).suggestions : [] };
  }

  return { open, configure, preview, evaluate, defer, clearDeferrals, inQuietHours, suppress, remove };
});
