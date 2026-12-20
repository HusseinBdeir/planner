'use strict';
// node scripts/verify_planner_focus_ui.cjs [--app PATH] [--only week|interruption|overrun]
// Isolated Day, Week and Tasks. Use the layout suite's clock, storage, CDP input and network mocks.
const assert = require('node:assert/strict');
const H = require('./verify_planner_layout.cjs');
const { NOW, MIN, TODAY, TOMORROW, clock, interruption, fullDay, slottedDay, schedule } = require('./verify_planner_focus_cases.cjs');
const { J, SEL, q } = H;
const args = process.argv.slice(2);
for (let i = 0; i < args.length; i += 2) {
  assert.ok(['--app', '--only'].includes(args[i]) && args[i + 1] && !args[i + 1].startsWith('--'), 'Expected [--app PATH] [--only FLOW]');
}

// Hooks for U. Existing date picker, undo and row selectors come from SEL.
Object.assign(SEL, {
  startQuote: '[data-act="focus-start"][data-id="quote"]',
  pauseQuote: '[data-act="focus-pause"]',
  resumeQuote: '[data-act="focus-resume"][data-id="quote"]',
  finishQuote: '[data-act="focus-done"]',
  firstStep: '[data-step-id="read"]',
  focusClock: '[data-focus-id="quote"][data-focus-state="{state}"][data-elapsed-ms]',
  reviewMove: '[data-act="focus-review"]',
  proposedMove: '[data-focus-move-id]',
  applyMove: '[data-act="focus-apply"]',
  weekDate: '.pl-week-day[data-plan-date="{date}"]'
});
const ids = rows => rows.map(r => r.id).sort();
const byId = (rows, id) => rows.find(r => r.id === id);
const quote = { id: 'quote' };
const jump = (t, ms) => t.ev('void __t.jumpTo(' + ms + ')');
const loads = rows => [TODAY, TOMORROW].map(date => rows.filter(r => r.planDate === date && !r.completed)
  .reduce((n, r) => n + r.estMin, 0));

async function unchangedExcept(t, before, allowed) {
  const rows = await t.reminders();
  assert.deepEqual(ids(rows), ids(before));
  for (const row of rows) if (!allowed.includes(row.id)) assert.deepEqual(row, byId(before, row.id), row.id);
  return rows;
}

async function checkOpenViews(t, row) {
  await t.tab('planning');
  for (const mode of ['day', 'week']) {
    await t.lens(mode);
    if (mode === 'week') await t.click('weekDate', { date: TODAY });
    assert.equal(await t.count('openRow', row), 1, row.id + ' must appear once in ' + mode);
  }
  await t.tab('tasks');
  await t.type('taskSearch', byId(await t.reminders(), row.id).title);
  assert.equal(await t.count('openRow', row), 1, row.id + ' must appear once in Tasks');
}

// Reach each action via actual Tab traversal. Never call focus() or click()
// on the picker. Count activations from the Week row, including confirmation.
async function activate(t, key, vars) {
  await t.need(key, vars);
  const selector = J(q(key, vars));
  const focused = '__t.all(' + selector + ').includes(document.activeElement)';
  for (let i = 0; i < 80 && !await t.ev(focused); i++) {
    for (const type of ['keyDown', 'keyUp']) {
      await t.S('Input.dispatchKeyEvent', { type, key: 'Tab', code: 'Tab', windowsVirtualKeyCode: 9 });
    }
  }
  assert.ok(await t.ev(focused), 'Tab could not reach ' + selector);
  await t.key('Enter');
  t.actions++;
}

async function week(t, before) {
  await t.lens('week');
  const row = { id: 'outline' };
  const dest = { date: TOMORROW };
  const original = await t.proj();
  assert.deepEqual(loads(before), schedule.afterUndo);
  t.actions = 0;
  await activate(t, 'rowMove', row);
  await t.need('moveOption', dest);
  const label = await t.text('moveOption', dest);
  assert.match(label, /15\s*m|4h\s+of\s+4h|0\s*m(in)?\s+(left|free)/i, 'destination capacity');
  assert.equal(await t.proj(), original);
  await activate(t, 'moveOption', dest);
  if (await t.has('moveApply')) {
    assert.equal(await t.proj(), original, 'picker wrote before confirmation');
    await activate(t, 'moveApply');
  }
  assert.ok(t.actions <= schedule.maxActions);
  const moved = await unchangedExcept(t, before, schedule.moved);
  assert.deepEqual(loads(moved), schedule.afterDirectMove);
  assert.equal(byId(moved, row.id).planDate, TOMORROW);
  assert.match(await t.feedback(), /tomorrow|20 dec|sun/i);
  await t.click('weekDate', dest);
  assert.equal(await t.count('openRow', row), 1, 'destination must contain the moved ID');
  await t.click('undo');
  assert.equal(await t.proj(), original, 'Undo must restore the original date and slot');
  await t.reload();
  assert.equal(await t.proj(), original);
  await checkOpenViews(t, row);
  assert.deepEqual(loads(await unchangedExcept(t, before, schedule.moved)), schedule.afterUndo);
}

async function elapsed(t, state, minutes) {
  const vars = { state };
  const read = async () => Number((await t.attrs('focusClock', ['data-elapsed-ms'], vars))[0]);
  assert.ok(await t.until(async () => Math.abs(await read() - minutes * MIN) < 5000, 3500),
    state + ' expected ' + minutes + ' active minutes, saw ' + await read() + ' ms');
  assert.equal(await t.count('focusClock', vars), 1);
  assert.equal(await t.count('[data-focus-state="running"]'), state === 'running' ? 1 : 0);
  return read();
}

async function start(t) {
  if (!await t.has('startQuote')) await t.click('rowOpen', quote);
  await t.click('startQuote');
  await t.need('pauseQuote');
  await elapsed(t, 'running', 0);
}

async function pauseReload(t, before) {
  await start(t);
  await t.click('firstStep');
  await jump(t, clock.pause);
  await t.click('pauseQuote');
  const frozen = await elapsed(t, 'paused', clock.elapsedPaused);
  await jump(t, clock.reload);
  await t.reload();
  assert.equal(await elapsed(t, 'paused', clock.elapsedPaused), frozen, 'paused clock advanced on reload');
  const paused = byId(await unchangedExcept(t, before, ['quote']), 'quote');
  assert.deepEqual(paused.checklist.map(s => [s.id, s.done]), [['read', true], ['price', false]]);
  assert.equal(paused.completed, false);
  await t.click('resumeQuote');
  await t.need('pauseQuote');
  await jump(t, clock.finish);
  await elapsed(t, 'running', clock.elapsedFinished);
  const rows = await unchangedExcept(t, before, ['quote']);
  assert.equal(rows.filter(r => r.completed).length, clock.completedBeforeDone, 'elapsed time completed a plan');
}

async function interrupt(t, before) {
  await pauseReload(t, before);
  // Record distinct completion writes as well as the final state. A rapid
  // second tap must neither reopen the plan nor stamp a second completion.
  await t.ev(`(() => {
    const save = Storage.prototype.setItem;
    window.__doneWrites = [];
    Storage.prototype.setItem = function (key, value) {
      const result = save.call(this, key, value);
      if (this === localStorage && key === 'theo_command_state_v1') {
        const r = JSON.parse(value).reminders.find(r => r.id === 'quote');
        const stamp = r?.completed ? r.completedAt : 0;
        if (stamp !== (__doneWrites.at(-1) || 0)) __doneWrites.push(stamp);
      }
      return result;
    };
  })()`);
  await t.need('finishQuote');
  await t.doubleTap('finishQuote');
  const rows = await unchangedExcept(t, before, ['quote']);
  assert.equal(rows.filter(r => r.completed).length, clock.completedAfterDoubleDone);
  const completed = byId(rows, 'quote');
  assert.ok(completed.completed && completed.completedAt > 0);
  assert.deepEqual(await t.ev('__doneWrites'), [completed.completedAt]);
  assert.deepEqual(await t.out(), []);
  await t.reload();
  assert.equal(await t.count('[data-focus-state="running"]'), 0);
  assert.equal(byId(await t.reminders(), 'quote').completedAt, completed.completedAt);
  await t.lens('completed');
  assert.deepEqual(await t.attrs('anyRow', ['data-row-id']), ['quote']);
  await t.click('reopen', quote);
  await t.reload();
  await checkOpenViews(t, quote);
  const reopened = await unchangedExcept(t, before, ['quote']);
  assert.equal(reopened.filter(r => r.completed).length, clock.completedAfterReopen);
  assert.equal(byId(reopened, 'quote').planDate, TODAY);
  assert.equal(byId(reopened, 'quote').checklist[0].done, true);
}

async function overrun(t, before) {
  await pauseReload(t, before);
  if (await t.has('reviewMove')) await t.click('reviewMove');
  await t.need('applyMove');
  assert.deepEqual(await t.attrs('proposedMove', ['data-focus-move-id']), schedule.moved);
  assert.ok((await t.text('proposedMove')).includes(byId(before, 'outline').title));
  const preview = await t.ev(`__t.txt(__t.all(${J(SEL.applyMove)})[0].closest('[role="dialog"], #sheet-backdrop, #view-planning'))`);
  assert.match(preview, /15\s*m/i);
  assert.match(preview, /tomorrow|20 dec|sun/i);
  await unchangedExcept(t, before, ['quote']);
  await t.click('applyMove');
  const moved = await unchangedExcept(t, before, ['quote', ...schedule.moved]);
  assert.equal(byId(moved, 'outline').planDate, schedule.destination);
  assert.equal(byId(moved, 'quote').planDate, TODAY);
  assert.ok(!moved.some(r => r.completed));
  await t.click('undo');
  const restored = await unchangedExcept(t, before, ['quote', ...schedule.moved]);
  assert.equal(byId(restored, 'outline').planDate, TODAY);
  assert.equal(byId(restored, 'outline').daySlot, byId(before, 'outline').daySlot);
  assert.equal(byId(restored, 'quote').checklist[0].done, true);
}

const flows = { week: [week, fullDay, 'desktop'], interruption: [interrupt, interruption, 'phone'], overrun: [overrun, slottedDay, 'phone'] };
async function main() {
  const selected = H.ONLY.length ? H.ONLY : Object.keys(flows);
  for (const name of selected) assert.ok(Object.hasOwn(flows, name), 'Unknown flow ' + name);
  const browser = await H.launch('planner-wave4-focus');
  try {
    for (const name of selected) {
      const [run, reminders, vp] = flows[name];
      const fixtureState = { reminders: reminders(), deletedIds: [], dailyScores: {}, teamRoster: [], updatedAt: NOW };
      const t = await H.openPage(browser.cdp, browser.base, { viewport: H.VIEWPORTS[vp], fixtureState, now: NOW });
      try {
        t.check = assert.ok;
        const before = await t.reminders();
        assert.deepEqual(ids(before), ids(fixtureState.reminders));
        await run(t, before);
        assert.deepEqual(H.pageErrors(t), []);
        assert.deepEqual(await t.out(), []);
        assert.deepEqual(t.log.relayOps.filter(op => op !== 'get_control'), []);
        console.log('PASS', name, vp);
      } catch (error) {
        console.error('FAIL', name, H.pageErrors(t));
        throw error;
      } finally {
        await t.close();
      }
    }
  } finally {
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
