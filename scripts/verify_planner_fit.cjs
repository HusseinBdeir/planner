'use strict';
// node scripts/verify_planner_fit.cjs [--app PATH]
// Wave 3 Day integration. Requires U's UI and P's proposal script wiring.
// Run the original and swapped proposals in independent phone contexts.
const assert = require('node:assert/strict');
const args = process.argv.slice(2);
assert.ok(!args.length || (args.length === 2 && args[0] === '--app'), 'Expected [--app PATH]');
const H = require('./verify_planner_layout.cjs');
const { NOW, TODAY, TUE, sunday, sundayExpected: S } = require('./verify_planner_proposal_cases.cjs');
const time = '[data-act="fit-time"][data-min="30"]';
const apply = '[data-act="fit-apply"]';
const swap = '[data-act="fit-swap"]';
const undo = '[data-act="fit-undo"]';
const ids = rows => rows.map(r => r.id).sort();

// Touch the rendered target. Undo must already be reachable above the dock.
async function tap(t, selector, twice = false) {
  let point;
  const ready = await t.until(async () => {
    point = await t.ev(`(() => {
      const controls = __t.all(${H.J(selector)}, ${H.J(H.SEL.sheet)});
      // One global Swap, or the button on the second proposed row.
      const el = ${selector === swap} && controls.length > 1
        ? controls.find(b => b.dataset.id === ${H.J(S.swapOut)}) || controls[${S.picks.indexOf(S.swapOut)}]
        : controls[0];
      if (!el || el.disabled) return null;
      if (${selector !== undo}) el.scrollIntoView({ block: 'center', behavior: 'instant' });
      const b = el.getBoundingClientRect(), x = b.left + b.width / 2, y = b.top + b.height / 2;
      return el.contains(document.elementFromPoint(x, y)) ? { x, y } : null;
    })()`);
    return !!point;
  }, 1500);
  assert.ok(ready, 'Day cannot reach ' + selector);
  for (let i = 0; i < (twice ? 2 : 1); i++) {
    if (i) await H.sleep(70);
    await t.S('Input.dispatchTouchEvent', { type: 'touchStart', touchPoints: [point] });
    await t.S('Input.dispatchTouchEvent', { type: 'touchEnd', touchPoints: [] });
  }
  await H.sleep(160);
}

async function checkDay(t, before, moved, counts, touched = moved) {
  const stated = await t.counts();
  assert.deepEqual([stated.today, stated.earlier, stated.tuesday], counts);
  assert.equal(stated.total, 22);
  assert.equal((await t.attrs('selectedDate', ['data-selected-date']))[0], TODAY);
  assert.deepEqual((await t.attrs('anyRow', ['data-row-id'])).sort(), [...moved].sort());
  const rows = await t.reminders();
  assert.deepEqual(ids(rows), ids(sunday()));
  assert.deepEqual(ids(rows.filter(r => r.planDate === TUE)), S.tuesday);
  assert.deepEqual(ids(rows.filter(r => r.planDate === TODAY)), [...moved].sort());
  assert.equal(rows.filter(r => r.planDate < TODAY).length, counts[1]);
  for (const row of rows) {
    const expected = { ...before.find(r => r.id === row.id) };
    if (touched.includes(row.id)) expected.updatedAt = row.updatedAt;
    if (moved.includes(row.id)) Object.assign(expected, { planDate: TODAY, horizon: 'today' });
    assert.deepEqual(row, expected, row.id);
  }
}

async function checkPreview(t, before, picked) {
  await t.need(apply);
  const text = await t.ev('__t.txt(__t.all(' + H.J(apply) + ')[0].closest("[role=dialog], #sheet-backdrop, #pl-popover, #view-planning"))');
  for (const id of picked) assert.ok(text.includes(before.find(r => r.id === id).title), 'Preview missing ' + id);
  for (const minutes of [S.used, S.allowance, S.slack]) assert.match(text, new RegExp('\\b' + minutes + '(?:\\b|m)'));
  assert.deepEqual(await t.reminders(), before, 'Preview or Swap wrote to storage');
}

async function flow(browser, swapped) {
  const fixtureState = { reminders: sunday(), deletedIds: [], teamRoster: [], dailyScores: {}, updatedAt: NOW };
  const t = await H.openPage(browser.cdp, browser.base, { viewport: H.VIEWPORTS.phone, fixtureState, now: NOW });
  try {
    await t.S('Emulation.setTouchEmulationEnabled', { enabled: true });
    const before = await t.reminders();
    await checkDay(t, before, [], S.before);
    await tap(t, time);
    await checkPreview(t, before, S.picks);
    const picked = swapped ? S.swapped : S.picks;
    if (swapped) {
      await tap(t, swap);
      await checkPreview(t, before, picked);
    }
    await tap(t, apply, swapped);
    await t.need(undo);
    await checkDay(t, before, picked, S.applied);
    await tap(t, undo);
    await checkDay(t, before, [], S.restored, picked);
    assert.deepEqual(await t.out(), []);
    await t.reload();
    await checkDay(t, before, [], S.restored, picked);
    assert.deepEqual(await t.out(), []);
    assert.deepEqual(H.pageErrors(t), []);
    console.log('PASS Day ' + (swapped ? 'Swap and double Apply' : 'Apply') + ' 0/20/2 -> 2/18/2 -> Undo and reload 0/20/2');
  } finally {
    await t.close();
  }
}

async function main() {
  const browser = await H.launch('planner-wave3-fit');
  try {
    await flow(browser, false);
    await flow(browser, true);
  } finally {
    await browser.close();
  }
}
main().catch(err => { console.error(err); process.exitCode = 1; });
