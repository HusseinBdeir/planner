'use strict';
// Registered by verify_planner_layout.cjs. Run from the checkout:
// node scripts/verify_planner_layout.cjs --strict --only flow:today-,flow:day-
// Reuse its isolated contexts, mocked network, page errors, screenshots and strict gate.
module.exports = function registerToday({ flow, plan, hold, day, NOW, HOUR, TODAY, TUESDAY, ROSTER, FAKE_MIC, q, J, sleep, sameSet, changed }) {
  const fixture = (reminders, [today, earlier, tuesday, active, done], teamRoster = ROSTER) => ({
    state: { reminders, deletedIds: [], dailyScores: {}, teamRoster, updatedAt: NOW },
    expect: { day: today, earlier, tuesday, active, done },
    holds: reminders.filter(r => r.kind === 'wait').map(r => r.id)
  });
  const repeat = (n, extra) => plan('blind_' + n, 'Blind-spot review', day(-10 * n), { notes: 'Occurrence ' + n, ...extra });
  const late = hours => ({ hasAlarm: true, dueAt: NOW - hours * HOUR });
  const long = 'مراجعة عقد المورد Supplier contract review ' + 'AB1234567890'.repeat(7);
  // Sunday 20 Dec, 20:00 Beirut. A reminder for preparation can ring on
  // Sunday for a Tuesday appointment. Nine other alarms overlap Earlier.
  const sunday = NOW + 34 * HOUR;
  const overdueEarlier = Array.from({ length: 9 }, (_, i) => 'old_' + (i + 1));
  const fixtures = {
    identical: fixture([repeat(1), repeat(2, late(480)), repeat(3)], [0, 3, 0, 3, 0]),
    decisions: fixture([
      plan('scheduled', long, TODAY, { isFocusOutcome: true }),
      plan('flex', 'Order spare parts', day(-3), { priority: 'p1' }),
      plan('late_old', 'Review invoice', day(-1), late(24)),
      plan('late_now', 'تأكيد الشحنة Confirm dispatch', TODAY, { ...late(1), priority: 'p1' }),
      plan('hold', 'Check transfer', day(-2), { ...hold(-2), category: 'verify' }),
      plan('wait', 'Wait for delivery', day(5), hold(120)),
      plan('tue', 'Tuesday walkthrough', TUESDAY, late(-72)),
      plan('done', 'Completed call', day(-1), { ...late(26), completed: true, completedAt: NOW - 22 * HOUR })
    ], [3, 2, 1, 7, 1]),
    sunday22: fixture([
      ...Array.from({ length: 20 }, (_, i) => plan('old_' + (i + 1), 'Supplier file ' + (i + 1), day(-1), {
        hasAlarm: i < 9, dueAt: i < 9 ? NOW - (33 - i) * HOUR : 0
      })),
      plan('tue_call', 'Prepare for Tuesday call', TUESDAY, { hasAlarm: true, dueAt: sunday - HOUR, priority: 'p1' }),
      plan('tue_visit', 'Tuesday site visit', TUESDAY)
    ], [0, 20, 2, 22, 0]),
    progress: fixture([
      plan('new', 'Sign approval', TODAY, { priority: 'p1', isFocusOutcome: true }),
      plan('resume', 'Review inventory', TODAY, { priority: 'p3', checklist: [
        { id: 's1', text: 'Count boxes', done: true }, { id: 's2', text: 'Check totals', done: false }
      ] })
    ], [2, 0, 0, 2, 0]),
    blank: fixture([], [0, 0, 0, 0, 0]),
    ambiguous: fixture([], [0, 0, 0, 0, 0], ['Sami', 'Samer'].map((name, i) => ({ ...ROSTER[i], name })))
  };

  flow('today-identical', 'Independent IDs with identical titles survive cold open, incoming sync, replay and reload', 'identical', async (t, fx) => {
    const check = async (expected, when) => {
      const rows = await t.reminders();
      const deleted = await t.ev('JSON.parse(localStorage.theo_command_state_v1).deletedIds');
      const fields = r => [r.title, r.planDate, r.notes, r.hasAlarm, r.dueAt, r.completed];
      t.check(sameSet(rows.map(r => r.id), expected.map(r => r.id)), when + ': saved IDs ' + rows.map(r => r.id));
      for (const r of expected) {
        const actual = rows.find(a => a.id === r.id);
        t.check(!deleted.includes(r.id), when + ': tombstoned ' + r.id);
        t.check(actual && J(fields(actual)) === J(fields(r)), when + ': lost or changed ' + r.id);
      }
      await t.shows({ total: expected.length, earlier: expected.length, today: 0 }, when);
    };
    const initial = fx.state.reminders;
    await check(initial, 'cold open');
    // A peer writes a partial ledger to the shared origin. This enters the same
    // mergeIncomingLedger as cloud sync while headless quarantine stays enabled.
    // An older revision must not undo a newer one, even on replay.
    const revision = repeat(1, { notes: 'Updated by peer', updatedAt: NOW - 1000 });
    const extra = repeat(4, { planDate: initial[0].planDate });
    const expected = [revision, initial[1], initial[2], extra];
    for (const reminders of [[extra, revision], [initial[0], extra]]) {
      await t.ev(`(() => {
        const key = 'theo_command_state_v1', oldValue = localStorage.getItem(key);
        const newValue = JSON.stringify({ reminders: ${J(reminders)}, updatedAt: Date.now() });
        localStorage.setItem(key, newValue);
        dispatchEvent(new StorageEvent('storage', { key, oldValue, newValue, storageArea: localStorage }));
      })()`);
      await t.until(async () => (await t.counts()).total === expected.length, 1200);
      await check(expected, reminders[0] === extra ? 'incoming sync' : 'stale replay');
    }
    await t.reload();
    await check(expected, 'reload');
    await t.click('reviewEarlier');
    const listed = await t.attrs('reviewRow', ['data-pick-id']);
    t.check(sameSet(listed, expected.map(r => r.id)), 'Earlier review must list all four independent IDs once: ' + listed);
  }, { vps: ['phone'] });

  flow('today-order', 'Immediate, resumed, scheduled and optional work have deterministic precedence, including explicit selection', 'decisions', async (t, fx) => {
    // Fixed examples, intentionally independent of the implementation's sort.
    // Reverse the source to catch a tie resolved by accidental insertion order.
    const order = await t.ev(`(() => {
      const items = ${J(fx.state.reminders)};
      const byId = Object.fromEntries(items.map(r => [r.id, r]));
      byId.twin = { ...byId.scheduled, id: 'twin' };
      const choose = (ids, opts = {}) => {
        const active = ids.map(id => byId[id]);
        const pick = set => active.filter(r => set.includes(r.id));
        const snapshot = PlannerSnapshot.build({
          now: ${NOW}, active, completed: [], buckets: {
            today: pick(['hold','scheduled','late_now','twin']), earlier: pick(['flex','late_old']),
            upcoming: pick(['tue']), waiting: pick(['wait']), someday: []
          }
        }, { isHold: r => r.kind === 'wait', isReady: r => r.id === 'hold', ...opts });
        return [snapshot.next?.item.id || null, snapshot.next?.kind || null, snapshot.overdue.map(r => r.id)];
      };
      const all = ['scheduled','wait','flex','hold','late_old','late_now','tue'];
      return [
        choose(all, { focusId: 'flex' }), choose([...all].reverse()),
        choose(all, { selectedId: 'scheduled' }), choose(all, { selectedId: 'tue' }),
        choose(['flex','scheduled','late_old','hold'], { focusId: 'scheduled' }),
        choose(['scheduled','flex'], { focusId: 'flex' }),
        choose(['flex','twin','scheduled']), choose(['scheduled','twin','flex']),
        choose(['wait','tue','flex']), choose(['wait','tue'])
      ];
    })()`);
    const due = ['late_now', 'late_old'];
    const urgent = ['late_now', 'overdue', due], scheduled = ['scheduled', 'today', []];
    const expected = [urgent, urgent, ['scheduled', 'today', due], urgent, ['hold', 'ready', ['late_old']],
      ['flex', 'resume', []], scheduled, scheduled, ['flex', 'earlier', []], [null, null, []]];
    t.check(J(order) === J(expected), 'decision order ' + J(order) + ', expected ' + J(expected));
  }, { vps: ['desktop'] });

  const phones = ['narrow', 'phone'];
  const mobile = vp => phones.includes(vp);
  // Exercise real coordinate delivery. Never .click() through a toast, sticky
  // footer or disabled button. A visible child of the button can take the hit.
  async function press(t, vp, key, vars, scroll = false) {
    const selector = q(key, vars);
    let point;
    if (mobile(vp)) await t.S('Emulation.setTouchEmulationEnabled', { enabled: true });
    const hit = await t.until(async () => {
      point = await t.ev(`(() => {
        const el = __t.all(${J(selector)}, ${J(q('sheet'))})[0];
        if (!el || el.disabled) return null;
        if (${scroll}) el.scrollIntoView({ block: 'center', behavior: 'instant' });
        const b = el.getBoundingClientRect(), x = b.left + b.width/2, y = b.top + b.height/2;
        return (el.closest('button') || el).contains(document.elementFromPoint(x, y)) ? { x, y } : null;
      })()`);
      return !!point;
    }, 1000);
    if (!hit) throw new Error('Cannot hit ' + selector);
    if (mobile(vp)) {
      await t.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
      await t.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
    } else {
      for (const type of ['mousePressed', 'mouseReleased']) {
        await t.S('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
      }
    }
    await sleep(120);
  }

  const submit = '#capture-submit-btn';
  const muted = t => t.ev(`(() => {
    const b = __t.all('${submit}')[0];
    if (!b) return null;
    const s = getComputedStyle(b);
    return {
      disabled: b.disabled || b.getAttribute('aria-disabled') === 'true',
      opensForm: /open.*form/i.test(b.getAttribute('aria-label') || ''),
      quiet: b.classList.contains('is-muted'), style: [s.backgroundColor, s.color, s.opacity]
    };
  })()`);
  flow('today-keyboard', 'Visible capture accepts keyboard only, mutes empty Add and saves once on Enter', 'blank', async (t, fx, vp) => {
    const input = await t.rect('captureInput');
    const dock = await t.rect('dock');
    const font = await t.ev("parseFloat(getComputedStyle(document.getElementById('capture-input')).fontSize)");
    t.check(input && input.h >= 44 && font >= 16 && input.y >= 0 && input.y + input.h <= (dock?.y || await t.ev('innerHeight')),
      'input must be visible, at least 44px high with 16px text and clear of the dock: ' + J(input) + ', font ' + font);
    const empty = await muted(t);
    // An empty Add can still open the full form. Its accessible label must
    // describe that distinct action, and the control must actually look muted.
    t.check(empty?.quiet && empty.opensForm && !empty.disabled, 'empty Add must quietly advertise the full form');
    // Tab from page start instead of t.type(), which focuses the field for us.
    for (let n = 0; n < 25 && !await t.ev("document.activeElement.id === 'capture-input'"); n++) await t.key('Tab');
    const focus = await t.ev(`__t.focusInfo(${J(q('sheet'))})`);
    t.check(focus?.key === '#capture-input' && focus.ring && focus.name, 'Tab must reach a named input with visible focus: ' + J(focus));
    await t.key(' ');
    t.check(J(await muted(t)) === J(empty), 'whitespace must keep Add muted');
    await t.key('Enter');
    await t.need('newPlanTitle');
    t.check((await t.reminders()).length === 0 && !(await t.value('newPlanTitle')).trim(), 'blank Enter must only open an unsaved empty form');
    await t.key('Escape');
    t.check(await t.gone('sheet') && await t.ev("document.activeElement.id === 'capture-input'"), 'Escape must return to text entry');
    await t.S('Input.insertText', { text: 'Check cement stock' });
    await sleep(300);
    const filled = await muted(t);
    t.check(filled && !filled.disabled && !filled.opensForm && !filled.quiet && J(filled.style) !== J(empty?.style),
      'text enables and visually distinguishes Add');
    await t.key('Enter');
    await t.until(async () => (await t.reminders()).length > 0);
    const rows = await t.reminders(), r = rows[0];
    t.check(rows.length === 1 && r.title === 'Check cement stock' && r.planDate === TODAY && !r.hasAlarm && !r.dueAt && !r.matureAt,
      'expected one ordinary plan today, got ' + J(rows.map(x => [x.id, x.title, x.planDate])));
    t.check(r && await t.count('row', r) === 1, 'saved ID must appear exactly once');
    t.check(await t.value('captureInput') === '' && J(await muted(t)) === J(empty), 'Enter must reset the input and mute Add again');
  }, { vps: ['desktop', 'narrow'] });

  flow('today-draft', 'Mic refusal and a background refresh preserve mixed text and allow one intentional save', 'backlog22', async (t, fx, vp) => {
    const before = await t.proj();
    const draft = 'راجع عقد المورد Supplier contract review';
    await t.ev(FAKE_MIC);
    await t.ev(`(() => {
      window.__asks = 0;
      navigator.mediaDevices.getUserMedia = async () => { __asks++; throw new DOMException('Permission denied', 'NotAllowedError'); };
    })()`);
    await press(t, vp, 'captureInput');
    await t.S('Input.insertText', { text: draft });
    await sleep(300);
    await press(t, vp, 'mic');
    t.check(await t.ev('__asks') === 1, 'must exercise a real denial from the mock');
    t.check(await t.until(async () => /mic|permission|allow/i.test(await t.feedback())), 'denial needs an explanation');
    t.check(!await t.has('micOn') && !t.log.relayOps.includes('transcribe_voice'), 'denied mic recorded or tried to transcribe');
    t.check(await t.value('captureInput') === draft, 'denial erased the draft');
    await t.ev("dispatchEvent(new StorageEvent('storage', { key: 'theo_command_state_v1' })); dispatchEvent(new Event('resize'))");
    await sleep(200);
    t.check(await t.proj() === before && await t.value('captureInput') === draft, 'refresh saved, lost or changed a draft');
    t.check((await t.out()).length === 0, 'a mic refusal must not launch an external action');
    await t.reload();
    t.check(await t.proj() === before && await t.value('captureInput') === draft, 'denied mic draft must survive reload unsaved');
    await press(t, vp, 'captureInput');
    await t.key('Enter');
    const rows = await t.reminders();
    const added = rows.filter(r => r.title === draft);
    t.check(added.length === 1 && added[0].planDate === TODAY && sameSet(changed(before, await t.proj()), [added[0].id]),
      'recovered draft must save once with its original text and no other changes');
    await t.reload();
    t.check(await t.value('captureInput') === '' && sameSet(changed(before, await t.proj()), added.map(r => r.id)),
      'saved draft must not reappear or duplicate on reload');
  }, { vps: phones });

  flow('today-ambiguous', 'Uncertain Sam is flagged before assignment and date, length and owner can be edited', 'ambiguous', async t => {
    const draft = 'Call Sam tomorrow after Dohor';
    await t.type('captureInput', draft);
    await t.need('capturePreview');
    const preview = await t.text('capturePreview');
    t.check(/tomorrow|20 dec/i.test(preview) && /dohor|afternoon/i.test(preview), 'parsed timing missing: ' + preview);
    t.check(/\bSam\b/i.test(preview) && /uncertain|which|choose|unassigned|not sure|ambiguous|confirm|multiple/i.test(preview),
      'show uncertainty for Sam before assigning: ' + preview);
    t.check(!(await t.has('chipSlot')), 'Ambiguous plans should omit the prayer window');
    for (const key of ['[data-cycle-draft-est]', 'chipDate']) {
      const label = await t.text(key);
      await t.click(key);
      t.check(label && await t.text(key) !== label, key + ' must change its value');
    }
    await t.click('chipPerson');
    await t.need('sheet');
    const roster = await t.text('sheet');
    t.check(/Sami/.test(roster) && /Samer/.test(roster), 'let the user distinguish both people');
    await t.key('Escape');
    t.check((await t.reminders()).length === 0, 'chip edits must never auto-save or assign');
    await t.click('previewCancel');
    t.check((await t.reminders()).length === 0 && await t.value('captureInput') === '', 'cancel must leave zero records');
    await t.type('captureInput', draft);
    await t.key('Enter');
    const saved = await t.reminders();
    t.check(saved.length <= 1 && saved.every(r => !r.assigneeName && !r.assigneeId && !r.isDelegated && !r.taskToken),
      'Enter must never choose one of two possible people');
    t.check(saved.length === 1 || await t.value('captureInput') === draft || await t.has('sheet'), 'unresolved draft was lost');
  }, { vps: ['phone'] });

  flow('today-undo', 'A reachable mobile Undo announces the change and restores only that ID under reduced motion', 'populated', async (t, fx, vp) => {
    await t.S('Emulation.setEmulatedMedia', { features: [{ name: 'prefers-reduced-motion', value: 'reduce' }] });
    const before = await t.proj();
    const id = 'p_today_2';
    await press(t, vp, 'rowToggle', { id }, true);
    const undo = '#toast-stack [data-act="undo-bulk-triage"]';
    await t.need(undo);
    const button = await t.rect(undo), dock = await t.rect('dock'), toast = await t.rect('#toast-stack .toast-item');
    t.check(toast && dock && toast.y >= 0 && toast.y + toast.h <= dock.y && button.w >= 44 && button.h >= 44,
      'Undo must fit above dock with a 44px target: ' + J({ button, dock, toast }));
    t.check(await t.ev(`!!__t.all('${undo}')[0].closest('[aria-live="polite"],[role="status"]')`) && /done|complete/i.test(await t.feedback()),
      'completion needs a spoken status');
    t.check(sameSet(changed(before, await t.proj()), [id]), 'completing one plan must only change ' + id);
    await press(t, vp, undo);
    t.check(await t.until(async () => await t.proj() === before), 'touch Undo must restore the original records');
  }, { vps: phones, page: { theme: 'dark' } });

  // Read accessible names in tree order, including aria-label overrides.
  async function accessibleNames(t) {
    const { nodes } = await t.S('Accessibility.getFullAXTree');
    const byId = new Map(nodes.map(n => [n.nodeId, n]));
    const names = [];
    function visit(node) {
      if (!node) return;
      if (!node.ignored && node.name?.value) names.push(node.name.value);
      for (const id of node.childIds || []) visit(byId.get(id));
    }
    visit(nodes[0]);
    return names;
  }

  const badge = '#dock-badge-planning, #top-badge-planning';
  const review = '#pl-overdue [data-act="open-alarm-review"]';
  const alarmIds = t => t.attrs('#sheet-body [data-alarm-id]', ['data-alarm-id']);
  const noClearAll = async t => t.check(!await t.sees('', /\b(clear|dismiss|delete|complete|resolve|drop|remove|mark) all\b/i), 'no destructive clear-all');
  flow('today-sunday', 'Ten alarms span 22 plans. Dismissing one reminder leaves both Tuesday plans in place', 'sunday22', async (t, fx, vp) => {
    const before = await t.proj();
    await t.shows({ today: 0, earlier: 20, tuesday: 2, total: 22 }, 'Sunday');
    const card = await t.text('#pl-overdue');
    t.check(/10 overdue/i.test(card) && /9 earlier/i.test(card) && /1 on Tue/i.test(card), 'explain the Sunday overlap: ' + card);
    t.check(await t.text(badge) === '10', 'all ten reminders must count');
    await press(t, vp, badge);
    await t.waitFor("__t.all('#sheet-dialog[data-sheet-kind=alarms]').length === 1", 'Sunday Planning badge to open overdue review', 1600);
    const ids = await alarmIds(t);
    t.check(J(ids) === J(['tue_call', ...overdueEarlier]), 'unexpected alarm IDs: ' + ids);
    await noClearAll(t);
    await t.key('Escape');
    await t.gone('sheet');
    t.check(await t.proj() === before, 'review must leave all 22 records intact');
    const lead = '#pl-overdue [data-id="tue_call"]';
    t.check(!await t.has(lead + '[data-act="alarm-done"]'), 'never complete a Tuesday plan just to clear its Sunday reminder');
    await press(t, vp, lead + '[data-act="alarm-drop"]', {}, true);
    const after = await t.reminders();
    const call = after.find(r => r.id === 'tue_call');
    t.check(call && !call.hasAlarm && !call.dueAt && !call.completed && call.planDate === TUESDAY, 'dismiss reminder must keep the call on Tuesday');
    t.check(sameSet(changed(before, await t.proj()), ['tue_call']), 'only tue_call may change');
    t.check(await t.text(badge) === '9', 'badge must update immediately');
    await t.shows({ today: 0, earlier: 20, tuesday: 2, total: 22 }, 'after dismiss');
    await t.reload();
    await press(t, vp, badge);
    await t.need('sheet');
    t.check(J(await alarmIds(t)) === J(overdueEarlier), 'stale alarm list after reload');
  }, { vps: ['phone'], page: { now: sunday, theme: 'dark' } });

  flow('today-resume', 'Partial work leads over a pinned scheduled plan and explains the remaining steps', 'progress', async t => {
    const before = await t.proj();
    const next = '#pl-next[data-next-kind="resume"][data-next-id="resume"]';
    await t.need(next);
    const text = await t.text(next);
    t.check(/Review inventory/.test(text) && /\b1 of 2 steps done\b/i.test(text), 'resume should explain partial progress: ' + text);
    const resume = next + ' [data-act="open-workbench"][data-id="resume"]';
    t.check(await t.text(resume) === 'Resume' && !await t.has(next + ' [data-act="toggle-done"]'), 'the next action must resume the unfinished checklist');
    await t.click(resume);
    t.check(await t.value('detailTitle') === 'Review inventory', 'resume must open the matching plan');
    await t.key('Escape');
    t.check(await t.proj() === before, 'inspection changed a plan');
    const item = (await t.reminders()).find(r => r.id === 'resume');
    t.check(J(item.checklist.map(s => s.done)) === J([true, false]), 'checklist state changed while inspecting');
    await t.click('rowMenu', { id: 'new' });
    await t.click('[data-act="pick-next"][data-id="new"]');
    await t.ev("dispatchEvent(new Event('resize'))");
    t.check(/Your selection/i.test(await t.text('#pl-next[data-next-id="new"]')), 'explicit selection must survive rerender with an explanation');
    await t.click('rowMenu', { id: 'new' });
    await t.click('[data-act="clear-next"][data-id="new"]');
    t.check(await t.has(next) && await t.proj() === before, 'clearing the choice must resume the previous order without editing either plan');
  }, { vps: ['desktop'] });

  flow('today-badge', 'Planning badge opens its ordered alarm IDs, excluding holds, completed and future alarms. Back and Escape restore focus', 'decisions', async (t, fx, vp) => {
    const before = await t.proj();
    const history = await t.S('Page.getNavigationHistory');
    t.check(await t.text(badge) === '2', 'Planning should count late_now and late_old only');
    const expected = ['late_now', 'late_old'];
    const verifyList = async () => {
      await t.waitFor("__t.all('#sheet-dialog[data-sheet-kind=alarms]').length === 1", 'overdue review after activation', 1600);
      const ids = await alarmIds(t);
      t.check(J(ids) === J(expected), 'wrong members or order in overdue review: ' + ids);
      t.check(/overdue/i.test(await t.text('sheet')), 'name the set under review');
      await noClearAll(t);
      t.check(await t.proj() === before, 'opening overdue review changed records');
    };
    await press(t, vp, badge);
    await verifyList();
    t.check((await t.S('Page.getNavigationHistory')).currentIndex === history.currentIndex + 1, 'one temporary history entry for review');
    await t.S('Page.navigateToHistoryEntry', { entryId: history.entries[history.currentIndex].id });
    t.check(await t.gone('sheet') && await t.until(() => t.ev("document.activeElement?.closest('[data-tab]')?.dataset.tab === 'planning'")),
      'Back must return to the Planning trigger');
    await press(t, vp, review);
    await verifyList();
    await t.key('Escape');
    t.check(await t.gone('sheet') && await t.until(() => t.ev(`document.activeElement.matches(${J(review)})`)),
      'Escape must restore the overdue review trigger');
    t.check(await t.proj() === before, 'inspection, Back or Escape changed a record');
    await press(t, vp, review);
    await press(t, vp, '[data-alarm-id="late_old"] [data-act="alarm-snooze"]', {}, true);
    const movedAlarm = (await t.reminders()).find(r => r.id === 'late_old');
    t.check(movedAlarm.planDate === day(-1) && movedAlarm.dueAt === NOW + 24 * HOUR && !movedAlarm.completed,
      'snoozing the reminder should keep the earlier plan and move only its alarm to tomorrow at 10:00');
    t.check(sameSet(changed(before, await t.proj()), ['late_old']) && await t.text(badge) === '1' &&
      J(await alarmIds(t)) === J(['late_now']), 'review and badge must agree after resolving just one alarm');
    await press(t, vp, '#sheet-body [data-act="undo-bulk-triage"]', {}, true);
    await verifyList();
    t.check(await t.text(badge) === '2', 'Undo must restore the badge too');
  }, { vps: ['narrow', 'desktop'] });

  flow('today-members', 'Every date count opens matching IDs. One alarm overlaps Earlier and the other is on Today', 'decisions', async t => {
    const before = await t.proj();
    await t.shows({ today: 3, earlier: 2, tuesday: 1, total: 7, done: 1 }, 'Day');
    for (const [mode, name] of [['day', /3 plans today/i], ['domains', /7 open plans/i], ['completed', /1 completed plan/i]]) {
      const button = q('lens', { mode });
      const [label] = await t.attrs(button, ['aria-label']);
      const [tip] = await t.attrs(button, ['data-tip']);
      t.check(name.test(label) && name.test(tip), mode + ' must name the counted set on focus and hover');
    }
    const alarmText = await t.text('#pl-overdue');
    t.check(/2 overdue/i.test(alarmText) && /1 earlier/i.test(alarmText) && /1 today/i.test(alarmText),
      'explain alarm overlap on Day: ' + alarmText);
    await t.lens('day');
    const today = ['scheduled', 'late_now', 'hold'];
    const earlier = ['late_old', 'flex'];
    const rows = await t.attrs('#pl-body [data-row-id], #pl-body [data-next-id]', ['data-row-id', 'data-next-id']);
    t.check(sameSet(rows, today), 'Day must contain the three Today IDs once: ' + rows);
    await t.click('reviewEarlier');
    const listed = await t.attrs('reviewRow', ['data-pick-id']);
    t.check(J(listed) === J(earlier), 'Earlier must disclose its exact membership with the overdue alarm first: ' + listed);
    await t.key('Escape');
    await t.click('upcoming', { date: TUESDAY });
    t.check(sameSet(await t.attrs('anyRow', ['data-row-id']), ['tue']), 'Tuesday should open only tue');
    await t.click('goToday');
    await t.click('allDates');
    await t.need('allDateRow');
    for (const [group, expected] of Object.entries({ today, earlier, [TUESDAY]: ['tue'], waiting: ['wait'] })) {
      const found = await t.attrs(`[data-all-group="${group}"] [data-row-id]`, ['data-row-id']);
      t.check(sameSet(found, expected), 'All dates ' + group + ' had ' + found + ', expected ' + expected);
    }
    t.check(await t.count('anyRow') === 7, 'each of seven active records must appear exactly once');
    await t.lens('completed');
    t.check(sameSet(await t.attrs('anyRow', ['data-row-id']), ['done']), 'Done must only contain the completed alarm');
    t.check(await t.proj() === before, 'count inspection changed the ledger');
  }, { vps: ['phone'] });

  flow('today-responsive', 'One urgent decision before the agenda, no hidden long title or sideways navigation at 360, 390, desktop and 200%', 'decisions', async (t, fx, vp) => {
    const size = await t.ev('[innerWidth, innerHeight, devicePixelRatio]');
    if (vp === 'zoom') t.check(J(size) === J([720, 393, 2]), 'wrong reflow viewport ' + size);
    const names = await accessibleNames(t);
    t.check(await t.has('#view-planning[data-next-kind="overdue"][data-next-id="late_now"] #pl-overdue [data-next-id="late_now"]'),
      'the critical timed reminder must lead over a lower priority hold');
    const urgency = names.findIndex(n => /Confirm dispatch/i.test(n));
    const scheduled = names.findIndex(n => /Supplier contract review/i.test(n));
    t.check(urgency >= 0 && scheduled > urgency, 'accessibility tree must put the urgent title before scheduled work');
    t.check(names.some(n => /planning/i.test(n) && /overdue/i.test(n) && /\b2\b/.test(n)), 'Planning must expose the named overdue count to assistive technology');
    const dayText = await t.text('view');
    t.check((dayText.match(/Confirm dispatch/g) || []).length === 1, 'the lead alarm must be visible exactly once');
    t.check((dayText.match(/Check transfer/g) || []).length === 1, 'a mature hold must appear exactly once');
    t.check(!await t.sees('', /^(15 min|30 min|Choose time|I['’]m done)$/i), 'time chooser is premature');
    t.check(!await t.has('.pl-focus-link'), 'focus belongs on the row');
    const longRow = { id: 'scheduled' };
    t.check((await t.text('rowTitle', longRow) || '').includes(long), 'preserve the entire mixed title');
    const overflow = await t.ev(`(() => {
      const title = __t.all(${J(q('rowTitle', longRow))})[0];
      const bad = __t.all('#cmd-stage,#view-planning,#pl-body,.pl-row,.pl-row-title,#capture-form,#capture-input')
        .filter(el => el.scrollWidth > el.clientWidth + 1 || el.getBoundingClientRect().right > innerWidth + 1 || el.getBoundingClientRect().left < -1);
      return [document.documentElement.scrollWidth - innerWidth, bad.map(el => el.id || el.className), title && title.scrollHeight - title.clientHeight];
    })()`);
    t.check(overflow[0] <= 0 && !overflow[1].length && overflow[2] <= 1, 'horizontal overflow or clipped title: ' + J(overflow));
    const action = await t.rect(review);
    const ready = await t.rect('readyCard');
    t.check(action && ready && action.y < ready.y, 'highest priority overdue reminder should lead on screen');
    const date = await t.rect('dayTitle'), load = await t.rect('dayLoad'), dock = await t.rect('dock');
    const fits = r => r && r.y >= 0 && r.y + r.h <= (dock?.y || size[1]);
    if (mobile(vp)) {
      t.check(fits(action) && action.y <= 320 && action.h >= 44 && action.w >= 44, 'phone first review action ' + J(action));
    } else if (vp === 'desktop') {
      t.check(fits(date) && fits(load) && fits(action), 'date, urgency and review must fit together');
      const earlier = await t.rect('earlierCard'), upcoming = await t.rect('upcoming', { date: TUESDAY });
      const main = await t.rect('period');
      t.check(main && earlier && upcoming && earlier.x >= main.x + main.w && upcoming.x >= main.x + main.w,
        'wide Day needs Earlier and upcoming alongside the agenda: ' + J({ main, earlier, upcoming }));
    }
    await press(t, vp, review, {}, vp === 'zoom');
    await t.need('sheet');
    t.check(await t.ev("__t.all('#sheet-dialog,#sheet-body,#sheet-body button').every(e => e.scrollWidth <= e.clientWidth + 1 && e.getBoundingClientRect().right <= innerWidth + 1)"),
      'overdue review requires horizontal scrolling');
  }, { vps: ['narrow', 'phone', 'desktop', 'zoom'] });

  return fixtures;
};
