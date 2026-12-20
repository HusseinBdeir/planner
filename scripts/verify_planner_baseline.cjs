'use strict';
// Wave 1, build 45.3.0. Run node scripts/verify_planner_baseline.cjs [--only sunday-phone].
// Scripted paths only. The layout harness supplies the clock, local server, fresh
// headless contexts, mocked relay, blocked outside services and outbound spies.
const assert = require('node:assert/strict');
const fs = require('node:fs');
const os = require('node:os');
const path = require('node:path');
const H = require('./verify_planner_layout.cjs');
const { VIEWPORTS, plan, HOUR, SEL, q, J } = H;
const TODAY = '2026-12-20';
const TOMORROW = '2026-12-21';
const TUE = '2026-12-22';
const NOW = Date.parse(TODAY + 'T20:00:00+02:00');
const MIXED = 'راجع عقد المورد Supplier contract review';
const BADGE = '#dock-badge-planning, #top-badge-planning';
const TUESDAY = ['tue_call', 'tue_visit'];
const SWAPPED = ['quote', 'notes'];
const ids = rows => rows.map(r => r.id).sort();

// Independent expected sets. The Sunday prep reminder rings before its Tuesday
// plan. Stress also covers an ordinary overdue plan dated today and a mature
// hold. The hold belongs to Ready, never to the overdue badge.
function fixture(name) {
  const earlier = [], today = [], tuesday = [], alarms = [];
  if (name !== 'zero') {
    const tasks = [
      ['blind_1', 'Blind-spot review · 4 Nov'], ['blind_2', 'Blind-spot review · 11 Nov'], ['blind_3', 'Blind-spot review · 18 Nov'],
      ['quote', 'Review supplier quote', 15], ['outline', 'Outline Tuesday call', 10],
      ['notes', 'راجع الملاحظات Review notes', 10], ['audit', 'File audit documents', 45]
    ];
    // Control for data loss on cold open. Only the three titles change.
    if (name === 'identical') for (const task of tasks.slice(0, 3)) task[1] = 'Blind-spot review';
    const count = name === 'stress' ? 96 : 20;
    for (let i = 0; i < count; i++) {
      const [id, title, estMin = 20] = tasks[i] || ['file_' + (i + 1), 'Check file ' + (i + 1)];
      const date = i < 3 ? ['2026-11-04', '2026-11-11', '2026-11-18'][i] : '2026-12-19';
      const late = (name === 'sunday' && i >= 11) || (name === 'stress' && i === 11);
      if (late) alarms.push(id);
      earlier.push(plan(id, title, date, {
        priority: i < 3 ? 'p2' : 'p3', daySlot: 'evening', estMin,
        createdAt: NOW - (110 - i) * 24 * HOUR, hasAlarm: late, dueAt: late ? NOW - 25 * HOUR : 0
      }));
    }
    const prep = name === 'sunday';
    if (prep) alarms.push('tue_call');
    tuesday.push(plan('tue_call', 'Tuesday supplier call', TUE, { hasAlarm: prep, dueAt: prep ? NOW - 2 * HOUR : 0 }),
      plan('tue_visit', 'Tuesday site visit', TUE));
    if (name === 'stress') {
      alarms.push('late_today');
      today.push(plan('late_today', 'Check dispatch', TODAY, { hasAlarm: true, dueAt: NOW - HOUR, daySlot: 'evening' }),
        plan('hold', 'تحقق من التحويل Check transfer', TODAY, {
          kind: 'wait', hasAlarm: true, dueAt: NOW - HOUR, matureAt: NOW - HOUR, category: 'verify', amount: 250
        }));
    }
  }
  const reminders = [...earlier, ...today, ...tuesday];
  const total = { zero: 0, sunday: 22, cleared: 22, stress: 100, identical: 22 }[name];
  assert.equal(reminders.length, total);
  assert.equal(new Set(ids(reminders)).size, total);
  if (total === 22) assert.equal(earlier.reduce((n, r) => n + r.estMin, 0), 400);
  return {
    state: { reminders, deletedIds: [], dailyScores: {}, teamRoster: [], updatedAt: NOW },
    earlier: ids(earlier), today: ids(today), tuesday: ids(tuesday), alarms: alarms.sort()
  };
}

// Use actual hit-tested CDP pointer clicks at both widths. Scroll is automatic.
// Wait through sheet transitions rather than clicking a hidden or covered control.
async function tap(t, key, vars) {
  const selector = q(key, vars);
  let point;
  const ready = await t.until(async () => {
    point = await t.ev(`(() => {
      const sel = ${J(selector)}, sheet = ${J(SEL.sheet)};
      const el = __t.all(sel, sheet)[0];
      if (!el || el.disabled) return null;
      const p = __t.point(sel, '', '', sheet);
      const hit = document.elementFromPoint(p.x, p.y);
      return (el.closest('button') || el).contains(hit) ? p : null;
    })()`);
    return !!point;
  });
  assert.ok(ready, 'Cannot reach ' + selector);
  for (const type of ['mousePressed', 'mouseReleased']) {
    await t.S('Input.dispatchMouseEvent', { type, ...point, button: 'left', clickCount: 1 });
  }
  return selector;
}

async function checkDay(t, fx, moved = []) {
  const counts = await t.counts();
  const today = fx.today.concat(moved).sort();
  assert.equal((await t.attrs('selectedDate', ['data-selected-date']))[0], TODAY);
  assert.equal(counts.total, fx.state.reminders.length);
  assert.equal(counts.today, today.length);
  assert.equal(counts.earlier, fx.earlier.length - moved.length);
  assert.equal(counts.tuesday || 0, fx.tuesday.length);
  assert.deepEqual((await t.attrs('anyRow', ['data-row-id'])).sort(), today);
  assert.equal(Number(await t.text(BADGE)), fx.alarms.length);
  return counts;
}

// Report the existing defect separately. Losing records is never a passing
// reconciliation, and a build that preserves all three IDs can run this too.
async function identicalTitles(t, fx, dir) {
  const seeded = ids(fx.state.reminders);
  const kept = ids(await t.reminders());
  const missing = seeded.filter(id => !kept.includes(id));
  const tombstones = await t.ev('JSON.parse(localStorage.theo_command_state_v1).deletedIds');
  const deleted = seeded.filter(id => tombstones.includes(id));
  const counts = await t.counts();
  assert.deepEqual([...missing, ...kept].sort(), seeded);
  assert.ok(missing.every(id => id.startsWith('blind_')) && missing.length <= 2);
  assert.equal(counts.total, kept.length);
  await t.shoot(path.join(dir, 'identical-phone-day.png'));
  return { id: 'identical-phone', seeded, kept, missing, deleted, counts };
}

async function run(t, fx, name, runId, dir) {
  const initial = await t.proj();
  const first = name === 'zero' ? '[data-example-text]' : name === 'stress' ? q('verify', { id: 'hold' }) : 'reviewEarlier';
  const result = {
    id: runId, counts: await checkDay(t, fx), first: { label: await t.text(first), top: (await t.rect(first)).y },
    load: await t.text('dayLoad'), prayer: await t.text('nextPrayer'), badge: Number(await t.text(BADGE)),
    alarmIds: fx.alarms, insideEarlier: fx.alarms.filter(id => fx.earlier.includes(id)),
    outsideEarlier: fx.alarms.filter(id => !fx.earlier.includes(id)), steps: [], gaps: []
  };
  const shot = label => t.shoot(path.join(dir, runId + '-' + label + '.png'));
  const actions = [];
  const click = async (key, vars) => actions.push(await tap(t, key, vars));
  const unchanged = async () => assert.equal(await t.proj(), initial, 'Reminder fields changed');
  const step = async (task, action) => {
    const start = performance.now(), before = actions.length;
    const detail = await action();
    const ms = Math.round(performance.now() - start);
    result.steps.push({ task, taps: actions.length - before, actions: actions.slice(before), ms, ...detail });
  };
  assert.deepEqual(ids(await t.reminders()), ids(fx.state.reminders));
  assert.match(result.prayer, /Fajr.*05:20 tomorrow/i);
  if (fx.earlier.length === 20) {
    assert.match(await t.text('earlierCard'), /6h 40/);
    assert.match(await t.text('upcoming', { date: TUE }), /2 plans.*40 min/);
    result.peek = await t.texts('.pl-peek-title');
    assert.deepEqual(result.peek, fx.state.reminders.slice(0, 3).map(r => r.title));
  }
  await shot('day');

  if (name === 'stress') {
    await step('Inspect urgent hold and leave pending', async () => {
      await click('verify', { id: 'hold' });
      assert.ok(await t.has('[data-act="verify-complete"][data-id="hold"]'));
      assert.match(await t.text('sheet'), /Hold matured.*250|250.*Hold matured/);
      await click('[data-act="sheet-cancel"]');
      await unchanged();
      return { id: 'hold', completed: false };
    });
  }

  if (fx.alarms.length) {
    await step('Tap Planning badge', async () => {
      await click(BADGE);
      assert.equal(await t.has('sheet'), false);
      await checkDay(t, fx);
      await unchanged();
      return { wrongTurn: 'Returns to Day without a list of the overdue IDs' };
    });
    result.gaps.push('No direct overdue list from badge');
    await step('Reconcile via All dates', async () => {
      await click('allDates');
      const groups = await t.ev(`Object.fromEntries(__t.all('[data-all-group]').map(g =>
        [g.dataset.allGroup, [...g.querySelectorAll('[data-row-id]')].map(r => r.dataset.rowId).sort()]))`);
      assert.deepEqual(groups, { ...(fx.today.length ? { today: fx.today } : {}), earlier: fx.earlier, [TUE]: TUESDAY });
      const due = await t.ev(`__t.all('[data-all-group] .pl-meta-time.is-due').map(e => e.closest('[data-row-id]').dataset.rowId).sort()`);
      assert.deepEqual(due, fx.alarms);
      await unchanged();
      return { groups, due };
    });
    await shot('all-dates');
    return result;
  }

  assert.equal(await t.sees('', /^30 min/i), false);
  await step('Try Smart balance', async () => {
    await click('planTools');
    await click('smartBalance');
    assert.match(await t.text('sheet'), /nothing to balance/i);
    assert.equal(await t.has('balanceApply'), false);
    return { wrongTurn: 'Nothing to balance' };
  });
  await step('Dismiss', async () => { await click('#sheet-close-btn'); await unchanged(); });
  result.gaps.push('No 30-minute proposal');

  if (name === 'cleared') {
    await step('Try top three for 30 minutes', async () => {
      await click('reviewEarlier');
      await click('pullTop3');
      const selected = await t.attrs('[data-pick-input]:checked', ['data-pick-input']);
      assert.deepEqual(selected, ['blind_1', 'blind_2', 'blind_3']);
      const summary = await t.text('reviewSummary');
      assert.match(summary, /3 selected.*1h/);
      return { selected, summary, wrongTurn: 'Three November reviews exceed 30 minutes' };
    });
    await step('Cancel selection', async () => { await click('#sheet-close-btn'); await unchanged(); });
    await step('Review and select two manually', async () => {
      await click('reviewEarlier');
      const list = await t.attrs('reviewRow', ['data-pick-id']);
      assert.deepEqual([...list].sort(), fx.earlier);
      assert.deepEqual(list.slice(0, 3), ['blind_1', 'blind_2', 'blind_3']);
      const selected = ['quote', 'outline'];
      for (const id of selected) await click('[data-pick-input="{id}"]', { id });
      assert.deepEqual(await t.attrs('[data-pick-input]:checked', ['data-pick-input']), selected);
      assert.equal(await t.sees('', /^Swap/i), false);
      const summary = await t.text('reviewSummary');
      assert.match(summary, /2 selected.*25 min/);
      await unchanged();
      return { list, selected, summary };
    });
    await step('Replace outline manually', async () => {
      for (const id of ['outline', 'notes']) await click('[data-pick-input="{id}"]', { id });
      const selected = await t.attrs('[data-pick-input]:checked', ['data-pick-input']);
      assert.deepEqual(selected, SWAPPED);
      assert.match(await t.text('reviewSummary'), /2 selected.*25 min/);
      await unchanged();
      return { selected };
    });
    await shot('selection');
    const beforeApply = await t.reminders();
    await step('Bring two to Today', async () => {
      await click('reviewApply');
      const counts = await checkDay(t, fx, SWAPPED);
      const rows = await t.reminders();
      assert.deepEqual(ids(rows), ids(fx.state.reminders));
      const changes = [];
      for (const r of rows) {
        const original = beforeApply.find(it => it.id === r.id);
        if (!SWAPPED.includes(r.id)) assert.deepEqual(r, original);
        if (r.planDate !== original.planDate) changes.push({ id: r.id, from: original.planDate, to: r.planDate });
      }
      assert.deepEqual(ids(changes), [...SWAPPED].sort());
      assert.ok(changes.every(r => r.to === TODAY));
      assert.equal(await t.text('rowTitle', { id: 'notes' }), 'راجع الملاحظات Review notes');
      return { counts, changes };
    });
    await shot('applied');
    await step('Look for Start in row actions', async () => {
      assert.equal(await t.sees('', /^(Start|Pause|Resume)\b/i), false);
      await click('rowMenu', { id: 'quote' });
      assert.equal(await t.sees('', /^(Start|Pause|Resume)\b/i), false);
      const menu = await t.texts('[role="menuitem"]');
      await t.key('Escape');
      return { menu, keys: ['Escape'], wrongTurn: 'No Start in Day or the row menu' };
    });
    result.gaps.push('No automatic Swap', 'No Start, interruption, Pause or Resume path');
    await step('Undo', async () => {
      await click('undo');
      await unchanged();
      return { counts: await checkDay(t, fx) };
    });
    await step('Reload and compare every ID', async () => {
      assert.deepEqual(await t.out(), []);
      await t.reload();
      await unchanged();
      return { counts: await checkDay(t, fx) };
    });
    await shot('restored');
    await step('Evening close with zero additions', async () => {
      assert.equal(await t.sees('', /^I['’]m done/i), false);
      await click('planTools');
      await click('[data-open-evening-close]');
      await click('[data-ec-complete]');
      const closedAt = await t.ev(`JSON.parse(localStorage.theo_command_state_v1).dailyScores['${TODAY}'].closedAt`);
      assert.ok(closedAt >= NOW);
      await unchanged();
      return { closed: true, moved: [] };
    });
  }

  let created;
  await step('Capture', async () => {
    const title = name === 'zero' ? MIXED : 'Check cement stock';
    await click('captureInput');
    await t.type('captureInput', title);
    await t.key('Enter');
    await t.waitFor(`__t.reminders().length > ${fx.state.reminders.length}`, 'capture', 2500);
    const rows = await t.reminders();
    const original = ids(fx.state.reminders);
    created = rows.find(r => !original.includes(r.id));
    assert.ok(created, 'Enter must add a new ID');
    assert.equal(rows.length, fx.state.reminders.length + 1);
    assert.deepEqual(ids(rows.filter(r => r.id !== created.id)), original);
    // Normal undated capture at 20:00 auto-defers to the following morning.
    assert.deepEqual([created.title, created.planDate, created.daySlot, !!created.hasAlarm], [title, TOMORROW, 'morning', false]);
    assert.equal(await t.value('captureInput'), '');
    return { keys: ['Enter'], id: created.id, title, date: created.planDate };
  });
  await shot('captured');
  await step('Inspect saved row Tomorrow', async () => {
    await click('upcoming', { date: TOMORROW });
    assert.equal(await t.count('row', created), 1);
    assert.equal(await t.text('rowTitle', created), created.title);
    assert.ok(await t.ev('document.documentElement.scrollWidth <= innerWidth'));
    return { id: created.id };
  });
  return result;
}

async function main() {
  assert.ok(!H.flag('--fonts'), 'External fonts are disabled for this baseline');
  const start = performance.now();
  const dir = fs.mkdtempSync(path.join(os.tmpdir(), 'planner-wave1-'));
  console.log('Evidence', dir);
  const browser = await H.launch('planner-wave1');
  const runs = [];
  try {
    for (const name of ['zero', 'sunday', 'cleared', 'stress', 'identical']) {
      const fx = fixture(name);
      for (const vp of name === 'identical' ? ['phone'] : ['phone', 'desktop']) {
        const id = name + '-' + vp;
        if (!H.wanted(id)) continue;
        const t = await H.openPage(browser.cdp, browser.base, { viewport: VIEWPORTS[vp], fixtureState: fx.state, now: NOW });
        try {
          const r = name === 'identical' ? await identicalTitles(t, fx, dir) : await run(t, fx, name, id, dir);
          assert.deepEqual(H.pageErrors(t), []);
          assert.deepEqual(await t.out(), []);
          runs.push(r);
          if (name === 'identical') console.log('OBSERVED', id, { missing: r.missing, deleted: r.deleted, counts: r.counts });
          else console.log('PASS', id, r.first, r.steps.map(s => s.task + ' ' + s.taps + ' taps/' + s.ms + 'ms').join(', '));
        } catch (err) {
          console.error('FAIL', id, await t.text('sheet'), H.pageErrors(t));
          await t.shoot(path.join(dir, id + '-failure.png'));
          throw err;
        } finally {
          await t.close();
        }
      }
    }
    assert.ok(runs.length, 'No case matched --only');
    const { product } = await browser.cdp.send('Browser.getVersion');
    fs.writeFileSync(path.join(dir, 'trace.json'), JSON.stringify({
      product, clock: new Date(NOW).toISOString(), zone: H.TIMEZONE, viewports: VIEWPORTS, humanEvidence: 'unverified', runs
    }, null, 2));
  } finally {
    await browser.close();
  }
  console.log('Elapsed', Math.round(performance.now() - start), 'ms');
}

main().catch(err => { console.error(err); process.exitCode = 1; });
