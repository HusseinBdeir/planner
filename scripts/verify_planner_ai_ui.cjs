'use strict';

// node scripts/verify_planner_ai_ui.cjs
// Isolated headless browser verification for Wave 7 UI entry points:
// - Pilot 1 constrained window ("half an hour before Maghrib..."), collision picker & editable first step
// - Pilot 2 mixed Arabic/English capture, selected-only follow-up draft & unresolved promises source links
// - Personalization: inspect/forget learned routing, disable learning, reject today/permanent
// - Data boundaries: opt-in default off (zero external smart_plan calls), payload preview & offline fallback
process.env.TZ = 'Asia/Beirut';
const assert = require('node:assert/strict');
const { J, sleep } = require('./verify_planner_layout.cjs');
const { start, A, B } = require('./verify_planner_installed_harness.cjs');
const C = require('./verify_planner_ai_cases.cjs');

async function main() {
  const harness = await start();
  const initial = {
    reminders: C.BASE_REMINDERS,
    deletedIds: [],
    teamRoster: C.ROSTER,
    dailyScores: {},
    learnedRouting: {
      tokens: {
        clinker: { category: 'work', catWeight: 3, buId: 'manufacturing', assigneeName: '', daySlot: 'afternoon', weight: 4, updatedAt: C.NOW }
      },
      updatedAt: C.NOW
    },
    updatedAt: C.NOW - 3600000
  };

  const freezeClock = async (t) => {
    await t.S('Page.addScriptToEvaluateOnNewDocument', {
      source: `(() => {
        const RealDate = Date;
        const base = ${C.NOW};
        const t0 = performance.now();
        const now = () => Math.round(base + (performance.now() - t0));
        function MockDate(...args) {
          if (!(this instanceof MockDate)) return new RealDate(now()).toString();
          return args.length === 0 ? new RealDate(now()) : new RealDate(...args);
        }
        MockDate.prototype = RealDate.prototype;
        Object.setPrototypeOf(MockDate, RealDate);
        MockDate.now = now;
        MockDate.parse = RealDate.parse;
        MockDate.UTC = RealDate.UTC;
        window.Date = MockDate;
      })()`
    });
  };

  try {
    // 1. Pilot 1 UI: capture contextual entry, two-call collision resolution, editable first step & parent intact
    const twoCallInitial = {
      ...initial,
      reminders: [
        ...C.BASE_REMINDERS,
        C.rec('rem_call_bank', 'Bank facility call', { dueAt: Date.parse('2026-12-21T16:00:00+02:00'), estMin: 15, hasAlarm: true })
      ]
    };
    await harness.scenario(async (t) => {
      await freezeClock(t);
      await t.go('?tab=planning');
      const prompt = 'I have half an hour before Maghrib. Keep the call fixed and help me start the report.';
      await t.input(prompt, '#capture-input');
      await t.wait(`!!fixture.find('[data-act="ai-from-capture"]')`, 'contextual Plan window button shown');
      await t.click('[data-act="ai-from-capture"]');
      await t.wait(`!!fixture.find('#ai-window-result') && /Which item should stay fixed/i.test(fixture.text('#ai-window-result'))`, 'two-call collision surfaced');

      // Pick Supplier pricing call
      await t.click('[data-act="ai-pick-fixed"][data-id="rem_call_supplier"]');
      await t.wait(`!!fixture.find('#ai-step-title')`, 'editable first step offered for 60m report');
      await t.input('Outline Q4 executive summary', '#ai-step-title');
      await t.click('[data-act="ai-save-first-step"]');
      await t.wait(`!fixture.find('#sheet-backdrop')`, 'sheet closed after adding first step');

      const rows = await t.rows();
      const added = rows.find((r) => r.title === 'Outline Q4 executive summary');
      const parent = rows.find((r) => r.id === 'rem_report_q4');
      assert.ok(added, 'first step created');
      assert.equal(parent.estMin, 60, 'parent commitment not split silently');
      assert.equal(parent.planDate, '2026-12-19', 'parent commitment left untouched');

      // Whole-fit target handoff (con-04): Review in Today proposal must propose rem_kiln_note (15m), not rem_cabana_quote (20m)
      await t.click('[data-act="ai-assist"]');
      await t.input('I have 20 minutes before Maghrib. Keep the supplier call fixed and fit the kiln note.', '#ai-window-prompt');
      await t.click('[data-act="ai-run-window"]');
      await t.wait(`!!fixture.find('[data-act="ai-apply-whole"]')`, 'whole-fit handoff button rendered');
      await t.click('[data-act="ai-apply-whole"]');
      await t.wait(`!!fixture.find('#pl-fit') && /Draft kiln maintenance note/.test(fixture.text('#pl-fit'))`, 'Today proposal selected the user target rem_kiln_note');
      assert.doesNotMatch(await t.ev(`fixture.text('#pl-fit')`), /Review cabana quote/, 'untargeted exact-fit item did not displace chosen target');
    }, { initial: twoCallInitial });
    console.log('[PASS] Wave 7 UI: constrained window, collision picker & editable first step');

    // 2. Pilot 2 UI: selected-only follow-up draft & unresolved promises summary with missing evidence + source link
    await harness.scenario(async (t) => {
      await freezeClock(t);
      await t.go('?tab=delegated');
      await t.click('#btn-manage-roster');
      await t.click('[data-act="ai-followup-sheet"]');
      await t.wait(`!!fixture.find('[data-ai-fu-id="rem_del_ali_missing"]')`, 'follow-up selector opened');
      await t.ev(`(() => {
        const cb = fixture.find('[data-ai-fu-id="rem_del_ali_missing"]');
        cb.checked = true;
      })()`);
      await t.click('[data-act="ai-build-followup"]');
      await t.wait(`!!fixture.find('#ai-followup-text')`, 'follow-up draft rendered');
      const draftVal = await t.ev(`fixture.find('#ai-followup-text').value`);
      assert.match(draftVal, /Reconcile December bank SOA/);
      assert.doesNotMatch(draftVal, /Send truck customs manifest|Cleared port gate 2/, 'unselected staff data excluded');
      assert.match(await t.ev(`fixture.text('#ai-followup-result')`), /Missing evidence/i, 'missing update flagged');
      await t.click('[data-act="ai-followup-lang"]');
      await t.wait(`/متابعة/.test(fixture.find('#ai-followup-text')?.value || '')`, 'language toggle regenerated follow-up draft in Arabic');
      await t.ev(`(() => {
        const cb = fixture.find('[data-ai-fu-id="rem_del_ali_missing"]');
        cb.checked = false;
        cb.dispatchEvent(new Event('change', { bubbles: true }));
      })()`);
      await t.wait(`!fixture.find('#ai-followup-result')`, 'changing selection invalidated stale follow-up draft');
      await t.click('#sheet-close-btn');
      await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed follow-up sheet');

      await t.click('#btn-manage-roster');
      await t.click('[data-act="ai-promises-sheet"]');
      await t.wait(`!!fixture.find('[data-promise-id="rem_del_ali_missing"]')`, 'unresolved promises listed');
      assert.match(await t.ev(`fixture.text('[data-promise-id="rem_del_ali_missing"]')`), /Missing:.*Share link not yet confirmed/i);
      await t.click('[data-act="ai-open-source"][data-id="rem_del_ali_missing"]');
      await t.wait(`!!fixture.find('#wb-title') && document.querySelector('#wb-task-id')?.value === 'rem_del_ali_missing'`, 'source link opened exact record');
    }, { initial });
    console.log('[PASS] Wave 7 UI: selected follow-up isolation & unresolved promises source links');

    // 3. Personalization & Opt-in Data Boundary UI: default off (zero smart_plan calls), forget learned token, toggle learning, offline fallback
    await harness.scenario(async (t) => {
      await freezeClock(t);
      await t.go('?tab=planning');
      const smartCallsBefore = t.relay.calls.filter((c) => c.op === 'smart_plan').length;
      await t.input('Prepare Blanca seasonal kitchen audit across resorts', '#capture-input');
      await t.click('#btn-ai-decompose');
      await sleep(300);
      assert.equal(t.relay.calls.filter((c) => c.op === 'smart_plan').length, smartCallsBefore, 'opt-in default off sent zero external smart_plan requests');

      await t.click('[data-act="ai-assist"]');
      await t.wait(`!!fixture.find('[data-act="ai-forget-token"][data-token="clinker"]')`, 'learned token inspectable');
      assert.match(await t.ev(`fixture.text('#sheet-backdrop')`), /Off by default.*Excluded:.*credentials/is, 'data sharing boundary preview visible');
      await t.click('[data-act="ai-forget-token"][data-token="clinker"]');
      await t.wait(`!fixture.find('[data-act="ai-forget-token"][data-token="clinker"]')`, 'learned token forgotten');
      await sleep(350);
      await t.click('[data-act="ai-toggle-learning"]');
      await t.wait(`/Learn from my edits:\\s*Off/i.test(fixture.text('[data-act="ai-toggle-learning"]'))`, 'learning disabled');
      await t.input('I have half an hour before Maghrib. Keep the call fixed and help me start the report.', '#ai-window-prompt');
      await t.click('[data-act="ai-run-window"]');
      await t.wait(`!!fixture.find('[data-act="ai-reject-sug"][data-mode="permanent"]')`, 'first-step suggestion reject controls rendered');
      await t.click('[data-act="ai-reject-sug"][data-mode="permanent"]');
      await t.wait(`/Suggestion hidden per your preference/i.test(fixture.text('#ai-window-result'))`, 'permanent suggestion rejection persisted in UI');
      await t.click('#sheet-close-btn');
      await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed assistant sheet');

      // Reload after syncAll() and verify forgotten token is NEVER resurrected from journal or relay
      await t.restart();
      await t.click('[data-act="ai-assist"]');
      await t.wait(`!!fixture.find('#ai-window-prompt')`, 'reopened assistant sheet after restart');
      assert.equal(await t.ev(`!!fixture.find('[data-act="ai-forget-token"][data-token="clinker"]')`), false, 'forgotten token stayed forgotten after sync and restart');
      await t.click('#sheet-close-btn');
      await t.wait(`!fixture.find('#sheet-backdrop')`, 'closed assistant sheet after restart check');

      // Offline multi-part bilingual capture preserves draft and splits locally
      await t.network(true);
      const biText = 'قول لجاد يراجع جمرك شكمان بكرا الصبح؛ ادفع 2500$ ضريبة القابضة بعد الظهر';
      await t.input(biText, '#capture-input');
      await sleep(200);
      assert.equal(await t.ev(`fixture.find('#capture-input').value`), biText, 'offline bilingual draft preserved');
      await t.click('#capture-submit-btn');
      await t.wait(`fixture.rows().some(r => Number(r.amount) === 2500 && r.buId === 'holding')`, 'offline bilingual multi-capture saved cleanly');
    }, { initial });
    console.log('[PASS] Wave 7 UI: opt-in privacy boundary, learned routing forget/toggle & offline bilingual capture');
  } finally {
    await harness.close();
  }
  console.log('ALL_WAVE7_AI_UI_CHECKS_PASSED');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
