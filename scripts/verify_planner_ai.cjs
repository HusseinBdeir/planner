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

  const byLang = { en: { pass: 0, total: 0 }, ar: { pass: 0, total: 0 }, mixed: { pass: 0, total: 0 } };
  const byTask = {};

  const recordOutcome = (tc, passed) => {
    byLang[tc.lang].total += 1;
    if (passed) byLang[tc.lang].pass += 1;
    byTask[tc.task] ||= { pass: 0, total: 0 };
    byTask[tc.task].total += 1;
    if (passed) byTask[tc.task].pass += 1;
  };

  // 1. Capture cases (12)
  for (const tc of C.captureCases) {
    const res = Assistant.parseBilingualCapture(tc.input, {
      now: C.NOW,
      timeZone: 'Asia/Beirut',
      roster: C.ROSTER,
      existingReminders: C.BASE_REMINDERS
    });
    const rawSingleBaseline = [{
      title: tc.input,
      category: 'work',
      buId: '',
      assigneeName: '',
      amount: 0,
      planDate: C.TODAY,
      daySlot: 'morning',
      checklist: []
    }];

    let caseFieldsOk = res.items.length === tc.expect.count;
    for (let i = 0; i < tc.expect.fields.length; i++) {
      const exp = tc.expect.fields[i];
      const got = res.items[i] || {};
      for (const [k, val] of Object.entries(exp)) {
        explicitFieldsTotal += 1;
        const ok = k === 'minSteps'
          ? Array.isArray(got.checklist) && got.checklist.length >= val
          : got[k] === val;
        if (ok) explicitFieldsCorrect += 1;
        else caseFieldsOk = false;
      }
    }
    if (tc.keepLocal) {
      assert.equal(res.keepLocal, true, `${tc.id} zero-edit baseline must stay local`);
    }
    if (tc.complex) {
      complexBaselineEdits.push(countManualEdits(rawSingleBaseline, tc.expect));
      complexAssistedEdits.push(countManualEdits(res.items, tc.expect));
    }
    recordOutcome(tc, caseFieldsOk);
  }

  // 2. Constraint cases (10)
  for (const tc of C.constraintCases) {
    const model = makeModel(C.BASE_REMINDERS);
    const res = Assistant.interpretConstraintPrompt(tc.input, { model, prayers: C.PRAYERS });
    let ok = res.ok === true;
    explicitFieldsTotal += 1;
    if (res.constraints?.allowanceMin === tc.expect.allowanceMin) explicitFieldsCorrect += 1;
    else ok = false;

    if (tc.expect.anchor !== undefined) {
      explicitFieldsTotal += 1;
      if (res.constraints?.anchor === tc.expect.anchor) explicitFieldsCorrect += 1;
      else ok = false;
    }
    if (tc.expect.fixedId) {
      explicitFieldsTotal += 1;
      if (res.constraints?.fixedId === tc.expect.fixedId) explicitFieldsCorrect += 1;
      else ok = false;
      // Ensure fixed record is never moved in proposal changes
      if (res.proposal?.changes?.some((c) => c.id === tc.expect.fixedId)) {
        protectedMoves += 1;
        ok = false;
      }
    }
    if (tc.expect.targetId) {
      explicitFieldsTotal += 1;
      if (res.constraints?.targetId === tc.expect.targetId) explicitFieldsCorrect += 1;
      else ok = false;
    }
    if (tc.expect.needsFirstStep) {
      ok = ok && res.needsFirstStep === true && res.firstStep?.parentId === tc.expect.targetId && res.firstStep?.estMin <= tc.expect.maxStepMin;
    }
    if (tc.expect.fitsWhole) {
      ok = ok && res.fitsWhole === true && res.needsFirstStep === false;
    }
    if (tc.expect.noWholeFit) {
      ok = ok && res.noWholeFit === true;
    }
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
  }

  const accuracyPct = (explicitFieldsCorrect / explicitFieldsTotal) * 100;
  const medBase = median(complexBaselineEdits);
  const medAssist = median(complexAssistedEdits);
  const editReductionPct = medBase > 0 ? ((medBase - medAssist) / medBase) * 100 : 0;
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
