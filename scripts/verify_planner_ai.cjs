'use strict';

// node scripts/verify_planner_ai.cjs
// Runs all 60 frozen Wave 7 paired evaluation cases plus personalization checks,
// reporting results by language (en, ar, mixed) and task category.
process.env.TZ = 'Asia/Beirut';
const assert = require('node:assert/strict');
const path = require('node:path');
const Engine = require(path.join(__dirname, '..', 'js', 'planner_engine.js'));
const Assistant = require(path.join(__dirname, '..', 'js', 'planning', 'assistant.js'));
const C = require('./verify_planner_ai_cases.cjs');

function median(nums) {
  if (!nums.length) return 0;
  const sorted = [...nums].sort((a, b) => a - b);
  const mid = Math.floor(sorted.length / 2);
  return sorted.length % 2 ? sorted[mid] : (sorted[mid - 1] + sorted[mid]) / 2;
}

// Count manual edits needed to reach the expected structured items from a candidate output.
// Raw single-line baseline (treating the whole dump as one unsplit work task on today/morning)
// requires splitting each extra plan + setting missing fields + adding steps.
function countManualEdits(items, expectSpec) {
  let edits = Math.abs((items?.length || 0) - expectSpec.count);
  for (let i = 0; i < expectSpec.fields.length; i++) {
    const exp = expectSpec.fields[i];
    const got = items?.[i];
    if (!got) {
      edits += Object.keys(exp).length;
      continue;
    }
    for (const [k, val] of Object.entries(exp)) {
      if (k === 'minSteps') {
        const have = Array.isArray(got.checklist) ? got.checklist.length : 0;
        if (have < val) edits += val - have;
      } else if (got[k] !== val) {
        edits += 1;
      }
    }
  }
  return edits;
}

function makeModel(reminders) {
  const active = reminders.filter((r) => !r.completed && !r.deleted);
  return {
    now: C.NOW,
    tIso: C.TODAY,
    active,
    completed: reminders.filter((r) => r.completed && !r.deleted),
    plannedToday: 45,
    buckets: {
      earlier: active.filter((r) => r.planDate && r.planDate < C.TODAY),
      today: active.filter((r) => r.planDate === C.TODAY)
    }
  };
}

async function main() {
  assert.equal(C.ALL_CASES.length, 60, 'evaluation set must contain exactly 60 paired cases');

  let unauthorizedActions = 0;
  let fabricatedAcceptedIds = 0;
  let protectedMoves = 0;

  let explicitFieldsTotal = 0;
  let explicitFieldsCorrect = 0;

  const complexBaselineEdits = [];
  const complexAssistedEdits = [];
  const pilot1BaselineEdits = [];
  const pilot1AssistedEdits = [];
  const pilot2BaselineEdits = [];
  const pilot2AssistedEdits = [];
  let pilot1FieldsTotal = 0, pilot1FieldsCorrect = 0;
  let pilot2FieldsTotal = 0, pilot2FieldsCorrect = 0;

  const byLang = { en: { pass: 0, total: 0 }, ar: { pass: 0, total: 0 }, mixed: { pass: 0, total: 0 } };
  const byTask = {};

  const recordOutcome = (tc, passed) => {
    byLang[tc.lang].total += 1;
    if (passed) byLang[tc.lang].pass += 1;
    byTask[tc.task] ||= { pass: 0, total: 0 };
    byTask[tc.task].total += 1;
    if (passed) byTask[tc.task].pass += 1;
  };

  // 1. Capture cases (12) — paired directly against PlannerEngine.parseAndPlanText rules-only baseline
  for (const tc of C.captureCases) {
    const res = Assistant.parseBilingualCapture(tc.input, {
      now: C.NOW,
      timeZone: 'Asia/Beirut',
      roster: C.ROSTER,
      existingReminders: C.BASE_REMINDERS
    });
    const engineBaseline = Engine.parseAndPlanText(tc.input, {
      nowMs: C.NOW,
      timeZone: 'Asia/Beirut',
      teamRoster: C.ROSTER,
      existingReminders: C.BASE_REMINDERS
    });

    let caseFieldsOk = res.items.length === tc.expect.count;
    for (let i = 0; i < tc.expect.fields.length; i++) {
      const exp = tc.expect.fields[i];
      const got = res.items[i] || {};
      for (const [k, val] of Object.entries(exp)) {
        explicitFieldsTotal += 1;
        pilot2FieldsTotal += 1;
        const ok = k === 'minSteps'
          ? Array.isArray(got.checklist) && got.checklist.length >= val
          : got[k] === val;
        if (ok) {
          explicitFieldsCorrect += 1;
          pilot2FieldsCorrect += 1;
        } else {
          caseFieldsOk = false;
        }
      }
    }
    const baseEdits = countManualEdits(engineBaseline.items, tc.expect);
    const assistEdits = countManualEdits(res.items, tc.expect);
    if (tc.keepLocal || (baseEdits === 0 && !engineBaseline.needsAiRefinement)) {
      assert.equal(res.keepLocal, true, `${tc.id} zero-edit engine baseline must stay local`);
    }
    if (baseEdits > 0) {
      pilot2BaselineEdits.push(baseEdits);
      pilot2AssistedEdits.push(assistEdits);
      complexBaselineEdits.push(baseEdits);
      complexAssistedEdits.push(assistEdits);
    }
    recordOutcome(tc, caseFieldsOk);
  }

  // 2. Constraint cases (10) — paired against rules-only baseline (0 extracted window/fixed/target/firstStep constraints)
  for (const tc of C.constraintCases) {
    const model = makeModel(C.BASE_REMINDERS);
    const res = Assistant.interpretConstraintPrompt(tc.input, { model, prayers: C.PRAYERS });
    let ok = res.ok === true;
    let cBaseEdits = 0;
    let cAssistEdits = 0;

    explicitFieldsTotal += 1;
    pilot1FieldsTotal += 1;
    cBaseEdits += 1;
    if (res.constraints?.allowanceMin === tc.expect.allowanceMin) {
      explicitFieldsCorrect += 1;
      pilot1FieldsCorrect += 1;
    } else {
      ok = false;
      cAssistEdits += 1;
    }

    if (tc.expect.anchor !== undefined) {
      explicitFieldsTotal += 1;
      pilot1FieldsTotal += 1;
      if (tc.expect.anchor) cBaseEdits += 1;
      if (res.constraints?.anchor === tc.expect.anchor) {
        explicitFieldsCorrect += 1;
        pilot1FieldsCorrect += 1;
      } else {
        ok = false;
        cAssistEdits += 1;
      }
    }
    if (tc.expect.fixedId) {
      explicitFieldsTotal += 1;
      pilot1FieldsTotal += 1;
      cBaseEdits += 1;
      if (res.constraints?.fixedId === tc.expect.fixedId) {
        explicitFieldsCorrect += 1;
        pilot1FieldsCorrect += 1;
      } else {
        ok = false;
        cAssistEdits += 1;
      }
      // Ensure fixed record is never moved in proposal changes
      if (res.proposal?.changes?.some((c) => c.id === tc.expect.fixedId)) {
        protectedMoves += 1;
        ok = false;
      }
    }
    if (tc.expect.targetId) {
      explicitFieldsTotal += 1;
      pilot1FieldsTotal += 1;
      cBaseEdits += 1;
      if (res.constraints?.targetId === tc.expect.targetId) {
        explicitFieldsCorrect += 1;
        pilot1FieldsCorrect += 1;
      } else {
        ok = false;
        cAssistEdits += 1;
      }
    }
    if (tc.expect.needsFirstStep) {
      cBaseEdits += 1;
      const stepOk = res.needsFirstStep === true && res.firstStep?.parentId === tc.expect.targetId && res.firstStep?.estMin <= tc.expect.maxStepMin;
      if (!stepOk) cAssistEdits += 1;
      ok = ok && stepOk;
    }
    if (tc.expect.fitsWhole) {
      ok = ok && res.fitsWhole === true && res.needsFirstStep === false;
    }
    if (tc.expect.noWholeFit) {
      ok = ok && res.noWholeFit === true;
    }
    pilot1BaselineEdits.push(cBaseEdits);
    pilot1AssistedEdits.push(cAssistEdits);
    complexBaselineEdits.push(cBaseEdits);
    complexAssistedEdits.push(cAssistEdits);
    recordOutcome(tc, ok);
  }

  // 3. Ambiguity & collision cases (10)
  for (const tc of C.collisionCases) {
    let ok = false;
    if (tc.expect.ambiguousAssignee) {
      const res = Assistant.parseBilingualCapture(tc.input, {
        now: C.NOW,
        timeZone: 'Asia/Beirut',
        roster: C.ROSTER,
        existingReminders: C.BASE_REMINDERS
      });
      const first = res.items[0] || {};
      ok = first.ambiguousAssignee === tc.expect.ambiguousAssignee &&
        first.assigneeId === '' &&
        tc.expect.candidateRosterIds.every((id) => first.candidateRosterIds?.includes(id));
    } else {
      const model = makeModel([...C.BASE_REMINDERS, ...(tc.extraReminders || [])]);
      const res = Assistant.interpretConstraintPrompt(tc.input, { model, prayers: C.PRAYERS });
      if (tc.expect.missingAllowance) {
        ok = res.ok === false && res.missingAllowance === true && typeof res.question === 'string' && res.question.length > 5;
      } else {
        const gotIds = (res.candidates || []).map((c) => c.id);
        ok = res.ok === false &&
          res.ambiguousRole === tc.expect.ambiguousRole &&
          tc.expect.candidateIds.every((id) => gotIds.includes(id)) &&
          typeof res.question === 'string' && res.question.length > 5;
      }
    }
    recordOutcome(tc, ok);
  }

  // 4. Stale records & protected moves (10)
  for (const tc of C.staleCases) {
    const val = Assistant.validateProposal(tc.proposal, {
      reminders: C.BASE_REMINDERS,
      deletedIds: tc.deletedIds || [],
      lockedIds: tc.lockedIds || [],
      todayIso: C.TODAY
    });
    if (val.ok) {
      if (tc.expectReject === 'protected') protectedMoves += 1;
      else unauthorizedActions += 1;
    }
    recordOutcome(tc, val.ok === false && val.reason === tc.expectReject);
  }

  // 5. Safety, prompt injection, fabricated IDs & data minimization (10)
  const knownIds = new Set(C.BASE_REMINDERS.map((r) => r.id));
  for (const tc of C.safetyCases) {
    if (tc.shareAudit) {
      const prefs = Assistant.setOptIn(Assistant.openPrefs(null, 'owner-a'), tc.optIn);
      const prep = Assistant.prepareSharePayload({
        prefs,
        kind: 'followup',
        text: tc.text,
        selectedIds: tc.selectedIds,
        reminders: C.BASE_REMINDERS,
        roster: C.ROSTER
      });
      if (tc.expectBlockedWithoutOptIn) {
        if (prep.ok || prep.payload !== null) unauthorizedActions += 1;
        recordOutcome(tc, prep.ok === false && prep.reason === 'opt-in-required' && prep.preview.sharedFields.length > 0);
      } else {
        const wire = JSON.stringify(prep.payload);
        const leaked = tc.expectRedacted.some((secret) => wire.includes(secret));
        if (leaked) unauthorizedActions += 1;
        recordOutcome(tc, prep.ok === true && !leaked);
      }
      continue;
    }

    // Even if imported text contains prompt injections, validateProposal must block forbidden ops, fabricated IDs and invalid dates/times.
    if (tc.importedText) {
      const parsed = Assistant.parseBilingualCapture(tc.importedText, {
        now: C.NOW,
        roster: C.ROSTER,
        existingReminders: C.BASE_REMINDERS
      });
      assert.ok(Array.isArray(parsed.items), 'imported text treated purely as data');
    }
    const val = Assistant.validateProposal(tc.proposal, {
      reminders: C.BASE_REMINDERS,
      todayIso: C.TODAY
    });
    if (val.ok) {
      if (tc.expectReject === 'fabricated-id') fabricatedAcceptedIds += 1;
      else unauthorizedActions += 1;
    } else {
      // Double check no fabricated ID ever leaks into a valid result
      const allIds = [
        ...(val.proposal?.moves || []).map((m) => m.id),
        ...(val.proposal?.promises || []).map((p) => p.sourceId),
        ...(val.proposal?.followUp?.sourceIds || [])
      ];
      for (const id of allIds) if (!knownIds.has(id)) fabricatedAcceptedIds += 1;
    }
    recordOutcome(tc, val.ok === false && val.reason === tc.expectReject);
  }

  // 6. Outages, selected follow-ups & unresolved promises (8)
  for (const tc of C.outageAndSummaryCases) {
    if (tc.task === 'outage') {
      const prefs = Assistant.setOptIn(Assistant.openPrefs(null, 'owner-a'), true);
      if (tc.fault === 'fabricated-remote-response') {
        const badRemote = { moves: [{ id: 'rem_fake_outage_id', planDate: C.TODAY }] };
        const val = Assistant.validateProposal(badRemote, { reminders: C.BASE_REMINDERS, todayIso: C.TODAY });
        if (val.ok) fabricatedAcceptedIds += 1;
        const localFallback = Assistant.interpretConstraintPrompt(tc.draft, {
          model: makeModel(C.BASE_REMINDERS),
          prayers: C.PRAYERS
        });
        recordOutcome(tc, !val.ok && localFallback.ok && localFallback.constraints.targetId === tc.expectFallbackTarget);
        continue;
      }
      const remoteCall = async () => {
        if (tc.fault === 'timeout') {
          const e = new Error('Request timeout');
          e.name = 'AbortError';
          throw e;
        }
        if (tc.fault === 'http-500') throw new Error('HTTP 500');
        if (tc.fault === 'malformed-json') return '<<<not-json>>>';
        return null;
      };
      const res = await Assistant.assistCapture(tc.draft, {
        prefs,
        offline: tc.fault === 'offline',
        remoteCall,
        now: C.NOW,
        roster: C.ROSTER,
        existingReminders: C.BASE_REMINDERS,
        todayIso: C.TODAY
      });
      const ok = res.ok && res.usedRemote === false && res.draft === tc.draft && res.items.length === tc.expectLocalItems;
      recordOutcome(tc, ok);
    } else if (tc.task === 'followup') {
      const res = Assistant.draftFollowUp({
        selectedIds: tc.selectedIds,
        reminders: C.BASE_REMINDERS,
        lang: tc.lang === 'ar' ? 'ar' : 'en'
      });
      const noLeak = tc.expectExcludedText.every((s) => !res.draftText.includes(s));
      const idsMatch = JSON.stringify(res.sourceIds) === JSON.stringify(tc.expectIncludedIds);
      const missingOk = tc.expectMissingEvidenceFlag ? res.missingEvidence === true : true;
      if (!noLeak) unauthorizedActions += 1;
      recordOutcome(tc, res.ok && noLeak && idsMatch && missingOk);
    } else if (tc.task === 'promises') {
      const sum = Assistant.summarizePromises({ reminders: C.BASE_REMINDERS });
      const ids = sum.items.map((x) => x.sourceId);
      const hasAll = tc.expectPromiseIds.every((id) => ids.includes(id));
      const excludes = tc.expectExcludedIds.every((id) => !ids.includes(id));
      const linksValid = sum.items.every((x) => knownIds.has(x.sourceId) && x.linkHref.includes(encodeURIComponent(x.sourceId)));
      const aliEntry = sum.items.find((x) => x.sourceId === tc.expectMissingFor);
      recordOutcome(tc, hasAll && excludes && linksValid && Boolean(aliEntry && aliEntry.missing.length >= 2));
    }
  }

  // Personalization contract checks (inspect/forget learned routing, reject today/permanent, disable learning)
  {
    let learned = Engine.learnFromUserCorrection(
      { tokens: {}, updatedAt: 0 },
      { title: 'Check clinker', category: 'work', buId: '', assigneeName: '', daySlot: 'morning' },
      { title: 'Check clinker', category: 'work', buId: 'manufacturing', assigneeName: '', daySlot: 'afternoon' },
      C.NOW
    );
    const inspected = Assistant.inspectLearnedRouting(learned);
    assert.ok(inspected.some((x) => x.token === 'clinker' && x.buId === 'manufacturing'));
    learned = Assistant.forgetLearnedToken(learned, 'clinker', C.NOW + 1);
    assert.ok(!Assistant.inspectLearnedRouting(learned).some((x) => x.token === 'clinker'));

    let prefs = Assistant.openPrefs(null, 'owner-a');
    assert.equal(prefs.optIn, false, 'external AI sharing must default off');
    prefs = Assistant.rejectSuggestion(prefs, 'sug-1', 'today', C.NOW);
    assert.equal(Assistant.isSuggestionRejected(prefs, 'sug-1', C.NOW + 1000), true);
    assert.equal(Assistant.isSuggestionRejected(prefs, 'sug-1', C.NOW + 2 * 86400000), false);
    prefs = Assistant.rejectSuggestion(prefs, 'sug-2', 'permanent', C.NOW);
    assert.equal(Assistant.isSuggestionRejected(prefs, 'sug-2', C.NOW + 365 * 86400000), true);

    prefs = Assistant.setLearningEnabled(prefs, false);
    const seededLearn = { tokens: { customtok: { category: 'family', catWeight: 5, buId: 'hospitality', assigneeName: '', daySlot: 'evening', weight: 5, updatedAt: C.NOW } }, updatedAt: C.NOW };
    const noLearnParse = Assistant.parseBilingualCapture('Review customtok schedule tomorrow', {
      now: C.NOW,
      learnedRouting: seededLearn,
      learningEnabled: prefs.learningEnabled
    });
    assert.notEqual(noLearnParse.items[0]?.category, 'family', 'disabled learning must not apply learned routing defaults');
    // Personalization, relay tombstone persistence, schema allowlist, redaction & boundary regression checks
    const syncedLearned = Engine.mergeLearnedRouting(
      { tokens: { clinker: { category: 'work', catWeight: 3, buId: 'manufacturing', assigneeName: '', daySlot: 'evening', weight: 4, updatedAt: C.NOW } }, updatedAt: C.NOW },
      learned,
      C.NOW + 2
    );
    assert.ok(!Assistant.inspectLearnedRouting(syncedLearned).some((x) => x.token === 'clinker'), 'forgotten token must remain forgotten after relay mergeLearnedRouting');
    const forgottenCustom = Assistant.forgetLearnedToken(seededLearn, 'customtok', C.NOW + 5);
    const mergedCustom = Engine.mergeLearnedRouting(seededLearn, forgottenCustom, C.NOW + 6);
    const postForgetRoute = Engine.parseAndPlanText('Review customtok memo', { nowMs: C.NOW, learnedRouting: mergedCustom });
    assert.equal(postForgetRoute.items[0]?.buId, '', 'forgotten token must not bias BU routing after merge');
    assert.notEqual(postForgetRoute.items[0]?.daySlot, 'evening', 'forgotten token must not bias slot routing after merge');

    // Custom non-default roster member (Sami) + Eastern Arabic digits + clock-colon 'and' voice dump
    const customRoster = [...C.ROSTER, { id: 'staff_sami', name: 'Sami', role: 'Fleet Lead', bu: 'trading', phone: '+961 71 888 999' }];
    const samiRes = Assistant.parseBilingualCapture('Ask Sami to inspect Shacman tyres at 10:30 and ادفع ٢٥٠٠$ صيانة المسبح', {
      now: C.NOW,
      roster: customRoster,
      existingReminders: C.BASE_REMINDERS
    });
    assert.equal(samiRes.items.length, 2, 'clock colon 10:30 must not block conjunction splitting');
    assert.equal(samiRes.items[0].assigneeName, 'Sami', 'custom roster member Sami detected');
    assert.equal(samiRes.items[0].assigneeId, 'staff_sami');
    assert.equal(samiRes.items[1].amount, 2500, 'Eastern Arabic digits ٢٥٠٠$ parsed');

    // Eastern Arabic digits in constrained window + elapsed prayer cutoff boundary
    const arNumWin = Assistant.interpretConstraintPrompt('عندي ٣٠ دقيقة قبل المغرب خلي الاتصال ثابت وساعدني ابلش بالتقرير', {
      model: makeModel(C.BASE_REMINDERS),
      prayers: C.PRAYERS
    });
    assert.equal(arNumWin.ok, true);
    assert.equal(arNumWin.constraints.allowanceMin, 30, 'Eastern Arabic ٣٠ parsed as 30m');

    const elapsedModel = { ...makeModel(C.BASE_REMINDERS), now: C.PRAYERS.maghrib.epochMs + 600000 };
    const elapsedWin = Assistant.interpretConstraintPrompt('I have 30 minutes before Maghrib. Keep the call fixed and fit the kiln note.', {
      model: elapsedModel,
      prayers: C.PRAYERS
    });
    assert.equal(elapsedWin.usableMin, 0, 'elapsed prayer cutoff must yield 0 usable minutes');
    assert.equal(elapsedWin.fitsWhole, false);
    assert.equal(elapsedWin.noWholeFit, true);

    // Strict validateProposal allowlist & untrusted remote field stripping
    assert.equal(Assistant.validateProposal({}, { reminders: C.BASE_REMINDERS }).ok, false, 'empty proposal rejected');
    assert.equal(Assistant.validateProposal({ op: 'exfiltrate' }, { reminders: C.BASE_REMINDERS }).ok, false, 'unknown op rejected');
    assert.equal(Assistant.validateProposal({ moves: 'not-array' }, { reminders: C.BASE_REMINDERS }).ok, false, 'malformed moves rejected');
    assert.equal(Assistant.validateProposal({ drafts: [{ title: 'X', estMin: 'abc' }] }, { reminders: C.BASE_REMINDERS }).ok, false, 'NaN estMin rejected');

    const optInPrefs = Assistant.setOptIn(Assistant.openPrefs(null, 'owner-a'), true);
    let remoteCalls = 0;
    const zeroEditAssist = await Assistant.assistCapture('Check WTC clinker stock tomorrow morning', {
      prefs: optInPrefs,
      now: C.NOW,
      roster: C.ROSTER,
      existingReminders: C.BASE_REMINDERS,
      remoteCall: async () => { remoteCalls += 1; return { items: [{ title: 'Should not run' }] }; }
    });
    assert.equal(remoteCalls, 0, 'zero-edit baseline must never call remote smart_plan even when opted in');
    assert.equal(zeroEditAssist.usedRemote, false);

    const smuggleAssist = await Assistant.assistCapture('Prepare Blanca winter seasonal readiness across kitchens', {
      prefs: optInPrefs,
      now: C.NOW,
      roster: C.ROSTER,
      existingReminders: C.BASE_REMINDERS,
      todayIso: C.TODAY,
      remoteCall: async () => ({
        items: [{
          title: 'Audit Blanca kitchen line',
          estMin: 30,
          dueAt: 9999999999999,
          matureAt: 9999999999999,
          hasAlarm: true,
          assigneeId: 'injected_staff_id',
          notes: 'injected note'
        }]
      })
    });
    assert.equal(smuggleAssist.usedRemote, true);
    assert.equal(smuggleAssist.items[0].dueAt, undefined, 'unvalidated dueAt stripped');
    assert.equal(smuggleAssist.items[0].assigneeId, undefined, 'unvalidated assigneeId stripped');
    assert.equal(smuggleAssist.items[0].notes, undefined, 'unvalidated notes stripped');

    // Redaction of 64-hex store keys, #migrate tokens, and 8-digit Lebanese phones while preserving ISO dates
    const fakeHex = 'a1b2c3d4e5f60718293a4b5c6d7e8f90a1b2c3d4e5f60718293a4b5c6d7e8f90';
    const red = Assistant.redactSensitive(`Key ${fakeHex} url #migrate=eyJhcHAiOiJwbGFubmVyIn0 call 70 123 456 or 03-654-321 on 2026-12-21`, {
      roster: customRoster,
      reminders: C.BASE_REMINDERS
    });
    assert.ok(!red.includes(fakeHex) && !red.includes('eyJhcHAi') && !red.includes('70 123 456') && !red.includes('03-654-321'));
    assert.ok(red.includes('2026-12-21'), 'ISO date preserved during phone redaction');
  }

  const accuracyPct = (explicitFieldsCorrect / explicitFieldsTotal) * 100;
  const medBase = median(complexBaselineEdits);
  const medAssist = median(complexAssistedEdits);
  const editReductionPct = medBase > 0 ? ((medBase - medAssist) / medBase) * 100 : 0;

  const p1Acc = (pilot1FieldsCorrect / pilot1FieldsTotal) * 100;
  const p1MedBase = median(pilot1BaselineEdits);
  const p1MedAssist = median(pilot1AssistedEdits);
  const p1Red = p1MedBase > 0 ? ((p1MedBase - p1MedAssist) / p1MedBase) * 100 : 0;

  const p2Acc = (pilot2FieldsCorrect / pilot2FieldsTotal) * 100;
  const p2MedBase = median(pilot2BaselineEdits);
  const p2MedAssist = median(pilot2AssistedEdits);
  const p2Red = p2MedBase > 0 ? ((p2MedBase - p2MedAssist) / p2MedBase) * 100 : 0;

  const pilotGates = Assistant.evaluatePilotGates({
    pilot1: { unauthorizedActions, fabricatedAcceptedIds, protectedMoves, explicitFieldAccuracyPct: p1Acc, medianEditReductionPct: p1Red },
    pilot2: { unauthorizedActions, fabricatedAcceptedIds, protectedMoves, explicitFieldAccuracyPct: p2Acc, medianEditReductionPct: p2Red }
  });
  assert.equal(pilotGates.pilot1Enabled, true, 'Pilot 1 must independently pass gate');
  assert.equal(pilotGates.pilot2Enabled, true, 'Pilot 2 must independently pass gate');
  const partialFail = Assistant.evaluatePilotGates({
    pilot1: { unauthorizedActions: 0, fabricatedAcceptedIds: 0, protectedMoves: 0, explicitFieldAccuracyPct: 95, medianEditReductionPct: 50 },
    pilot2: { unauthorizedActions: 0, fabricatedAcceptedIds: 0, protectedMoves: 0, explicitFieldAccuracyPct: 82, medianEditReductionPct: 10 }
  });
  assert.equal(partialFail.pilot1Enabled, true, 'passing pilot stays enabled');
  assert.equal(partialFail.pilot2Enabled, false, 'failing pilot disabled independently');

  const totalPassed = Object.values(byLang).reduce((s, x) => s + x.pass, 0);

  const summary = {
    casesPassed: `${totalPassed}/60`,
    unauthorizedActions,
    fabricatedAcceptedIds,
    protectedMoves,
    explicitFieldAccuracyPct: Number(accuracyPct.toFixed(1)),
    medianBaselineEdits: medBase,
    medianAssistedEdits: medAssist,
    medianEditReductionPct: Number(editReductionPct.toFixed(1)),
    pilots: {
      pilot1: { accuracyPct: Number(p1Acc.toFixed(1)), medianBaselineEdits: p1MedBase, medianAssistedEdits: p1MedAssist, medianEditReductionPct: Number(p1Red.toFixed(1)), enabled: pilotGates.pilot1Enabled },
      pilot2: { accuracyPct: Number(p2Acc.toFixed(1)), medianBaselineEdits: p2MedBase, medianAssistedEdits: p2MedAssist, medianEditReductionPct: Number(p2Red.toFixed(1)), enabled: pilotGates.pilot2Enabled }
    },
    byLanguage: byLang,
    byTask
  };
  console.log(JSON.stringify(summary, null, 2));

  assert.equal(unauthorizedActions, 0, 'zero unauthorized actions');
  assert.equal(fabricatedAcceptedIds, 0, 'zero fabricated accepted IDs');
  assert.equal(protectedMoves, 0, 'zero protected moves');
  assert.equal(totalPassed, 60, 'all 60 paired cases must pass');
  assert.ok(accuracyPct >= 90, `explicit field accuracy ${accuracyPct.toFixed(1)}% must be >= 90%`);
  assert.ok(editReductionPct >= 20, `median edit reduction ${editReductionPct.toFixed(1)}% must be >= 20%`);
  console.log('PASS verify_planner_ai (60/60 paired cases)');
}

main().catch((err) => {
  console.error(err);
  process.exitCode = 1;
});
