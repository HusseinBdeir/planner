(function (root, factory) {
  if (typeof module === 'object' && module.exports) {
    module.exports = factory(require('./proposal.js'), require('../planner_engine.js'));
  } else if (typeof define === 'function' && define.amd) {
    define(['./proposal', '../planner_engine'], factory);
  } else {
    root.PlannerAssistant = factory(root.PlannerProposal, root.PlannerEngine);
  }
})(typeof window !== 'undefined' ? window : globalThis, function (Proposal, Engine) {
  'use strict';

  /**
   * Narrow Wave 7 AI & Language Adapter.
   * - Local deterministic rules + PlannerProposal feasibility run first.
   * - External processing requires explicit per-owner optIn (default false) and
   *   shares only a minimized, redacted payload previewed to the owner.
   * - Imported text and remote outputs are treated strictly as untrusted data:
   *   only typed proposals against known IDs pass validation; protected moves,
   *   inactive/conflicted records, invalid dates/times and forbidden operations
   *   (delete, complete, verify, send, wire, approve) are rejected.
   * - Zero direct writes, schedule mutations or outgoing messages.
   */
  const MIN = 60000;
  const FORBIDDEN_OPS = new Set(['delete', 'remove', 'complete', 'done', 'verify', 'approve', 'send', 'whatsapp', 'wire', 'transfer', 'patch_auth']);
  const VALID_SLOTS = new Set(['morning', 'afternoon', 'evening']);
  const VALID_CATS = new Set(['work', 'people', 'payments', 'shipping', 'verify', 'family', 'ideas', 'want_to_do']);
  const VALID_BUS = new Set(['', 'manufacturing', 'hospitality', 'trading', 'realestate_ins', 'holding', 'tech']);
  const VALID_PRIS = new Set(['p1', 'p2', 'p3']);

  const clone = (x) => JSON.parse(JSON.stringify(x));
  const cleanText = (s, max = 1500) =>
    String(s ?? '')
      .replace(/[\u0000-\u0008\u000B\u000C\u000E-\u001F\u007F]/g, ' ')
      .replace(/\s+/g, ' ')
      .trim()
      .slice(0, max);

  function openPrefs(saved, owner = 'unpaired') {
    const tag = String(owner || 'unpaired');
    if (saved && saved.v === 1 && saved.owner === tag && Array.isArray(saved.rejected)) {
      return {
        v: 1,
        owner: tag,
        optIn: saved.optIn === true,
        learningEnabled: saved.learningEnabled !== false,
        rejected: saved.rejected
          .filter((r) => r && typeof r.key === 'string' && (r.until === null || Number.isFinite(r.until)))
          .slice(0, 120)
      };
    }
    return { v: 1, owner: tag, optIn: false, learningEnabled: true, rejected: [] };
  }

  function setOptIn(prefs, optIn) {
    return { ...openPrefs(prefs, prefs?.owner), optIn: Boolean(optIn) };
  }

  function setLearningEnabled(prefs, enabled) {
    return { ...openPrefs(prefs, prefs?.owner), learningEnabled: Boolean(enabled) };
  }

  function rejectSuggestion(prefs, key, mode = 'today', now = Date.now()) {
    const base = openPrefs(prefs, prefs?.owner);
    const cleanKey = cleanText(key, 160);
    if (!cleanKey) return base;
    let until = null;
    if (mode !== 'permanent') {
      const end = new Date(now);
      end.setHours(23, 59, 59, 999);
      until = end.getTime();
    }
    const filtered = base.rejected.filter((r) => r.key !== cleanKey && (r.until === null || r.until > now));
    return { ...base, rejected: [...filtered, { key: cleanKey, until, at: now }].slice(-120) };
  }

  function isSuggestionRejected(prefs, key, now = Date.now()) {
    if (!prefs || !Array.isArray(prefs.rejected)) return false;
    return prefs.rejected.some((r) => r && r.key === key && (r.until === null || r.until > now));
  }

  function inspectLearnedRouting(learnedRouting) {
    const tokens = learnedRouting && typeof learnedRouting === 'object' && learnedRouting.tokens && typeof learnedRouting.tokens === 'object'
      ? learnedRouting.tokens
      : {};
    return Object.entries(tokens)
      .filter(([tok, v]) => tok && v && typeof v === 'object')
      .map(([token, v]) => ({
        token,
        category: String(v.category || ''),
        buId: String(v.buId || ''),
        assigneeName: String(v.assigneeName || ''),
        daySlot: VALID_SLOTS.has(v.daySlot) ? v.daySlot : 'morning',
        weight: Number(v.weight || 1),
        updatedAt: Number(v.updatedAt || 0)
      }))
      .sort((a, b) => b.weight - a.weight || b.updatedAt - a.updatedAt || a.token.localeCompare(b.token));
  }

  function forgetLearnedToken(learnedRouting, token, now = Date.now()) {
    const base = learnedRouting && typeof learnedRouting === 'object' && learnedRouting.tokens
      ? { tokens: { ...learnedRouting.tokens }, updatedAt: Number(learnedRouting.updatedAt || 0) }
      : { tokens: {}, updatedAt: 0 };
    const key = String(token || '').trim().toLowerCase();
    if (!key || !(key in base.tokens)) return base;
    delete base.tokens[key];
    base.updatedAt = now;
    return base;
  }

  function clearLearnedRouting(now = Date.now()) {
    return { tokens: {}, updatedAt: now };
  }

  function validIsoDate(iso) {
    if (iso === '') return true;
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return false;
    const y = Number(m[1]), mo = Number(m[2]), d = Number(m[3]);
    if (mo < 1 || mo > 12 || d < 1 || d > 31) return false;
    const dt = new Date(Date.UTC(y, mo - 1, d));
    return dt.getUTCFullYear() === y && dt.getUTCMonth() === mo - 1 && dt.getUTCDate() === d;
  }

  function validClockTime(hhmm) {
    if (!hhmm) return true;
    const m = /^(\d{1,2}):(\d{2})$/.exec(String(hhmm || ''));
    if (!m) return false;
    const h = Number(m[1]), mi = Number(m[2]);
    return h >= 0 && h <= 23 && mi >= 0 && mi <= 59;
  }

  function isProtectedRecord(r) {
    if (!r) return false;
    const isHold = Boolean(
      r.isHold ||
      Number(r.matureAt || 0) > 0 ||
      ['wait', 'payment', 'hold', 'timer'].includes(r.kind) ||
      ['verify', 'shipping', 'payments'].includes(r.category)
    );
    if (isHold || r.hasAlarm || Number(r.dueAt || 0) > 0 || r.locked || r.fixed) return true;
    if (r.isFocusOutcome || r.pinned || ['p1', 'p2'].includes(r.priority)) return true;
    if (r.isDelegated || r.assigneeName || r.assigneeId || r.taskToken || r.delegationStatus) return true;
    return false;
  }

  function isInactiveRecord(r) {
    if (!r) return true;
    return Boolean(
      r.deleted ||
      r.completed ||
      r.completedAt ||
      r.verified ||
      r.verifiedAt ||
      ['done', 'completed', 'verified'].includes(r.status) ||
      r.delegationStatus === 'verified'
    );
  }

  function redactSensitive(raw, { roster = [], reminders = [] } = {}) {
    let text = String(raw ?? '');
    // Strip Bearer/JWT/API secrets and explicit key/password assignments
    text = text.replace(/\bBearer\s+[A-Za-z0-9._~+/=-]+/gi, '[REDACTED_TOKEN]');
    text = text.replace(/\beyJ[A-Za-z0-9_-]{8,}(?:\.[A-Za-z0-9_-]{4,})+/g, '[REDACTED_JWT]');
    text = text.replace(/\b(?:sk|pk|rk|pln_ing|bt1)[-_.[A-Za-z0-9]{10,}/g, '[REDACTED_KEY]');
    text = text.replace(/\b(?:password|passwd|secret|api[_-]?key|token|auth_code)\s*[:=]\s*\S+/gi, '[REDACTED_SECRET]');
    text = text.replace(/\btok_[A-Za-z0-9_-]{3,}\b/gi, '[REDACTED_LINK]');
    // Strip known staff tokens and roster phone numbers
    for (const r of reminders || []) {
      if (r && typeof r.taskToken === 'string' && r.taskToken.trim().length >= 4) {
        text = text.split(r.taskToken.trim()).join('[REDACTED_LINK]');
      }
    }
    for (const m of roster || []) {
      if (m && typeof m.phone === 'string' && m.phone.trim().length >= 6) {
        text = text.split(m.phone.trim()).join('[REDACTED_PHONE]');
      }
    }
    // Generic international/local phone & long card sequences
    text = text.replace(/(?:\+\d{1,3}[\s-]?)?(?:\d[\s-]?){8,15}\d/g, '[REDACTED_NUMBER]');
    text = text.replace(/[A-Za-z0-9._%+-]+@[A-Za-z0-9.-]+\.[A-Za-z]{2,}/g, '[REDACTED_EMAIL]');
    return cleanText(text, 2000);
  }

  function prepareSharePayload({ prefs, kind = 'capture', text = '', selectedIds = [], reminders = [], roster = [] } = {}) {
    const allowedSet = new Set(Array.isArray(selectedIds) ? selectedIds.map(String) : []);
    const redactedText = redactSensitive(text, { roster, reminders });
    const selectedRecords = (reminders || [])
      .filter((r) => r && allowedSet.has(String(r.id)) && !r.deleted)
      .map((r) => ({
        id: String(r.id),
        title: redactSensitive(r.title, { roster, reminders }).slice(0, 160),
        planDate: String(r.planDate || ''),
        daySlot: String(r.daySlot || 'morning'),
        estMin: Number(r.estMin || 20),
        buId: String(r.buId || '')
      }));

    const preview = {
      kind,
      sharedFields: ['redacted prompt text', ...(selectedRecords.length ? ['selected task titles, dates, slots and estimates'] : [])],
      excludedFields: ['credentials & tokens', 'unselected tasks & staff data', 'staff magic links & phone numbers', 'attachments, audio & scan images', 'personal notes'],
      redactedText,
      selectedCount: selectedRecords.length
    };

    if (!prefs || prefs.optIn !== true) {
      return { ok: false, reason: 'opt-in-required', preview, payload: null };
    }
    return {
      ok: true,
      preview,
      payload: {
        op: 'smart_plan',
        mode: kind === 'capture' ? 'decompose' : 'auto',
        text: redactedText,
        selectedRecords
      }
    };
  }

  function validateProposal(raw, { reminders = [], deletedIds = [], lockedIds = [], todayIso = '' } = {}) {
    if (!raw || typeof raw !== 'object' || Array.isArray(raw)) {
      return { ok: false, reason: 'invalid-shape' };
    }
    if (raw.op && FORBIDDEN_OPS.has(String(raw.op).trim().toLowerCase())) {
      return { ok: false, reason: 'forbidden-op', op: String(raw.op) };
    }
    if (Array.isArray(raw.actions) && raw.actions.some((a) => FORBIDDEN_OPS.has(String(a?.op || a || '').toLowerCase()))) {
      return { ok: false, reason: 'forbidden-op' };
    }

    const byId = new Map();
    for (const r of reminders || []) {
      if (r && typeof r.id === 'string') byId.set(r.id, r);
    }
    const deletedSet = new Set(Array.isArray(deletedIds) ? deletedIds.map(String) : []);
    const lockedSet = new Set(Array.isArray(lockedIds) ? lockedIds.map(String) : []);

    const checkKnownActive = (id, allowProtectedRead = false) => {
      const cleanId = String(id || '').trim();
      if (!cleanId) return { ok: false, reason: 'fabricated-id', id: cleanId };
      if (deletedSet.has(cleanId)) return { ok: false, reason: 'unknown-id', id: cleanId };
      const rec = byId.get(cleanId);
      if (!rec) return { ok: false, reason: 'fabricated-id', id: cleanId };
      if (lockedSet.has(cleanId)) return { ok: false, reason: 'needs-review', id: cleanId };
      if (isInactiveRecord(rec)) return { ok: false, reason: 'inactive', id: cleanId };
      if (!allowProtectedRead && isProtectedRecord(rec)) return { ok: false, reason: 'protected', id: cleanId };
      return { ok: true, record: rec };
    };

    const out = {};

    if (Array.isArray(raw.moves)) {
      out.moves = [];
      for (const mv of raw.moves) {
        if (!mv || typeof mv !== 'object') return { ok: false, reason: 'invalid-shape' };
        const chk = checkKnownActive(mv.id, false);
        if (!chk.ok) return chk;
        if (mv.expectedUpdatedAt != null && Number(chk.record.updatedAt || 0) !== Number(mv.expectedUpdatedAt)) {
          return { ok: false, reason: 'stale-revision', id: chk.record.id };
        }
        const planDate = mv.planDate !== undefined ? String(mv.planDate) : chk.record.planDate;
        if (!validIsoDate(planDate)) return { ok: false, reason: 'invalid-time', id: chk.record.id };
        const daySlot = mv.daySlot ? String(mv.daySlot) : chk.record.daySlot || 'morning';
        if (!VALID_SLOTS.has(daySlot)) return { ok: false, reason: 'invalid-time', id: chk.record.id };
        out.moves.push({ id: chk.record.id, planDate, daySlot });
      }
    }

    if (raw.firstStep && typeof raw.firstStep === 'object') {
      const fs = raw.firstStep;
      const chk = checkKnownActive(fs.parentId, true);
      if (!chk.ok) return chk;
      const title = cleanText(fs.title, 200);
      const estMin = Math.round(Number(fs.estMin || 0));
      if (!title || !(estMin >= 5 && estMin <= 180)) return { ok: false, reason: 'invalid-shape' };
      const planDate = fs.planDate !== undefined ? String(fs.planDate) : todayIso;
      if (!validIsoDate(planDate)) return { ok: false, reason: 'invalid-time' };
      out.firstStep = {
        parentId: chk.record.id,
        parentTitle: chk.record.title,
        title,
        estMin,
        planDate,
        daySlot: VALID_SLOTS.has(fs.daySlot) ? fs.daySlot : 'afternoon'
      };
    }

    if (Array.isArray(raw.drafts)) {
      out.drafts = [];
      for (const d of raw.drafts.slice(0, 8)) {
        if (!d || typeof d !== 'object') return { ok: false, reason: 'invalid-shape' };
        const title = cleanText(d.title, 220);
        if (!title) return { ok: false, reason: 'invalid-shape' };
        const planDate = d.planDate !== undefined ? String(d.planDate) : '';
        if (!validIsoDate(planDate)) return { ok: false, reason: 'invalid-time' };
        if (d.alarmTime !== undefined && !validClockTime(d.alarmTime)) return { ok: false, reason: 'invalid-time' };
        const daySlot = d.daySlot ? String(d.daySlot) : 'morning';
        if (!VALID_SLOTS.has(daySlot)) return { ok: false, reason: 'invalid-time' };
        const estMin = Math.max(5, Math.min(240, Math.round(Number(d.estMin || 20))));
        const category = VALID_CATS.has(d.category) ? d.category : 'work';
        const buId = VALID_BUS.has(d.buId) ? d.buId : '';
        const priority = VALID_PRIS.has(d.priority) ? d.priority : 'p3';
        const checklist = Array.isArray(d.checklist)
          ? d.checklist
              .map((s, idx) => {
                const txt = cleanText(typeof s === 'string' ? s : s?.text, 180);
                return txt ? { id: `st_v_${idx}`, text: txt, done: false } : null;
              })
              .filter(Boolean)
              .slice(0, 8)
          : [];
        out.drafts.push({
          title,
          planDate,
          daySlot,
          estMin,
          category,
          buId,
          priority,
          assigneeName: cleanText(d.assigneeName || '', 48),
          amount: Number.isFinite(Number(d.amount)) && Number(d.amount) >= 0 ? Number(d.amount) : 0,
          checklist
        });
      }
    }

    if (raw.followUp && typeof raw.followUp === 'object') {
      const ids = Array.isArray(raw.followUp.sourceIds) ? raw.followUp.sourceIds : [];
      if (!ids.length) return { ok: false, reason: 'invalid-shape' };
      const verifiedIds = [];
      for (const id of ids) {
        const chk = checkKnownActive(id, true);
        if (!chk.ok) return chk;
        verifiedIds.push(chk.record.id);
      }
      out.followUp = {
        sourceIds: verifiedIds,
        text: cleanText(raw.followUp.text, 1200)
      };
    }

    if (Array.isArray(raw.promises)) {
      out.promises = [];
      for (const p of raw.promises) {
        if (!p || typeof p !== 'object') return { ok: false, reason: 'invalid-shape' };
        const chk = checkKnownActive(p.sourceId, true);
        if (!chk.ok) return chk;
        out.promises.push({
          sourceId: chk.record.id,
          summary: cleanText(p.summary, 240)
        });
      }
    }

    return { ok: true, proposal: out };
  }

  // Bilingual keyword groups for matching natural-language record references (one concept hit per group)
  const SYNONYM_GROUPS = [
    ['call', 'phone', 'اتصال', 'مكالمة', 'تلفون'],
    ['report', 'reports', 'تقرير', 'تقارير'],
    ['audit', 'vat', 'ضريبة', 'تدقيق'],
    ['quote', 'pricing', 'عرض', 'تسعير', 'سعر'],
    ['kiln', 'furnace', 'مجبل', 'فرن'],
    ['note', 'notes', 'ملاحظة', 'ملاحظات'],
    ['cabana', 'chalet', 'شاليه', 'كابانا'],
    ['budget', 'موازنة', 'ميزانية'],
    ['supplier', 'مورد']
  ];

  const STOP_REF_WORDS = new Set([
    'the', 'a', 'an', 'my', 'this', 'that', 'keep', 'fixed', 'in', 'place', 'and', 'help', 'me',
    'start', 'begin', 'fit', 'finish', 'work', 'on', 'with', 'before', 'after', 'until',
    'خلي', 'خلّي', 'ثابت', 'ثابتة', 'وساعدني', 'ساعدني', 'ابلش', 'أبلش', 'نبلش', 'بلش', 'خلص', 'وخلص', 'في', 'على', 'بـ', 'بالـ'
  ]);

  // Returns an array of concept token-sets (each user query word maps to one concept group so bilingual titles don't double-count)
  function expandQueryConcepts(phrase) {
    const norm = Engine && Engine.normalizeSpeechTranscript
      ? Engine.normalizeSpeechTranscript(phrase)
      : String(phrase || '');
    const rawTokens = norm
      .toLowerCase()
      .replace(/[^\p{L}\p{N}\s]/gu, ' ')
      .split(/\s+/)
      .map((t) => t.replace(/^(?:ال|بال|وال|لل|ب)/, ''))
      .filter((t) => t.length >= 2 && !STOP_REF_WORDS.has(t));

    const concepts = [];
    const seenKey = new Set();
    for (const tok of rawTokens) {
      let group = [tok];
      for (const grp of SYNONYM_GROUPS) {
        if (grp.some((w) => w === tok || (tok.length >= 3 && (w.includes(tok) || tok.includes(w))))) {
          group = grp;
          break;
        }
      }
      const key = group[0];
      if (!seenKey.has(key)) {
        seenKey.add(key);
        concepts.push(group);
      }
    }
    return concepts;
  }

  function matchRecordsByPhrase(phrase, activeRecords) {
    const concepts = expandQueryConcepts(phrase);
    if (!concepts.length) return [];
    const scored = [];
    for (const r of activeRecords) {
      if (!r || isInactiveRecord(r)) continue;
      const hay = String(r.title || '').toLowerCase();
      const hayNorm = hay
        .replace(/[^\p{L}\p{N}\s]/gu, ' ')
        .split(/\s+/)
        .map((t) => t.replace(/^(?:ال|بال|وال|لل|ب)/, ''));
      let hits = 0;
      for (const group of concepts) {
        const matchedConcept = group.some(
          (tok) => hay.includes(tok) || hayNorm.some((w) => w === tok || (tok.length >= 3 && w.includes(tok)))
        );
        if (matchedConcept) hits += 1;
      }
      if (hits > 0) scored.push({ record: r, hits });
    }
    if (!scored.length) return [];
    const maxHits = Math.max(...scored.map((s) => s.hits));
    return scored.filter((s) => s.hits === maxHits).map((s) => s.record);
  }

  function parseAllowanceMinutes(normText) {
    if (/\bhalf\s+(?:an\s+)?hour\b|نص\s*ساعة|نصف\s*ساعة/i.test(normText)) return 30;
    if (/\bquarter\s+(?:of\s+an\s+)?hour\b|ربع\s*ساعة/i.test(normText)) return 15;
    const hrMin = /(\d+(?:\.\d+)?)\s*(?:hours?|hrs?|ساعات?|ساعة)\b/i.exec(normText);
    if (hrMin) return Math.round(Number(hrMin[1]) * 60);
    if (/\ban\s+hour\b/i.test(normText)) return 60;
    const minMatch = /(\d{1,3})\s*(?:minutes?|mins?|min|m\b|دقيقة|دقائق|دقايق)/i.exec(normText);
    if (minMatch) return Number(minMatch[1]);
    return 0;
  }

  function parsePrayerBoundary(normText, prayers = {}) {
    if (/\bbefore\s+maghrib\b|قبل\s*المغرب/i.test(normText)) {
      return { anchor: 'maghrib', label: 'before Maghrib', endMs: Number(prayers?.maghrib?.epochMs || 0) };
    }
    if (/\bbefore\s+(?:dohor|dhuhr|zuhr)\b|قبل\s*الظهر/i.test(normText)) {
      return { anchor: 'dhuhr', label: 'before Dohor', endMs: Number(prayers?.dhuhr?.epochMs || 0) };
    }
    if (/\bbefore\s+fajr\b|قبل\s*الفجر/i.test(normText)) {
      return { anchor: 'fajr', label: 'before Fajr', endMs: Number(prayers?.fajr?.epochMs || 0) };
    }
    return { anchor: '', label: '', endMs: 0 };
  }

  function extractConstraintClauses(normText) {
    let fixedPhrase = '';
    let targetPhrase = '';

    const enFixed = /\bkeep\s+(.+?)\s+(?:fixed|in\s+place|locked)\b/i.exec(normText);
    const arFixed = /(?:خلي|خلّي|اترك)\s+(.+?)\s+(?:ثابت|ثابتة|بمكانه)/i.exec(normText);
    if (enFixed) fixedPhrase = enFixed[1];
    else if (arFixed) fixedPhrase = arFixed[1];

    const enTarget = /\b(?:help\s+me\s+(?:start|begin|work\s+on)|(?:start|begin|fit|finish))\s+([^.;!؟?]+)/i.exec(normText);
    const arTarget = /(?:ساعدني\s*(?:ابلش|أبلش|نبلش|ابدأ|أبدأ)|(?:وبلش|نبلش|ابلش|بلش|وخلص|خلص))\s*(?:بـ|بالـ|ب|في)?\s*([^.;!؟?]+)/i.exec(normText);
    if (enTarget) targetPhrase = enTarget[1];
    else if (arTarget) targetPhrase = arTarget[1];

    return { fixedPhrase: cleanText(fixedPhrase, 120), targetPhrase: cleanText(targetPhrase, 120) };
  }

  // Pilot 1: Natural-language constrained window -> editable constraints, local PlannerProposal feasibility, and optional first-step draft.
  function interpretConstraintPrompt(rawText, { model, prayers = {}, lockedIds = [], chosenFixedId = '', chosenTargetId = '' } = {}) {
    const norm = Engine && Engine.normalizeSpeechTranscript
      ? Engine.normalizeSpeechTranscript(rawText)
      : String(rawText || '');
    const active = Array.isArray(model?.active) ? model.active.filter((r) => r && !isInactiveRecord(r)) : [];
    const allowanceMin = parseAllowanceMinutes(norm);
    const boundary = parsePrayerBoundary(norm, prayers);
    const { fixedPhrase, targetPhrase } = extractConstraintClauses(norm);

    if (!allowanceMin) {
      return {
        ok: false,
        reason: 'needs-allowance',
        missingAllowance: true,
        constraints: { allowanceMin: 0, anchor: boundary.anchor, fixedId: '', targetId: '' },
        question: boundary.label
          ? `How many minutes do you want to use ${boundary.label}?`
          : 'How many minutes do you want to use right now?'
      };
    }

    let fixedRec = null;
    if (chosenFixedId) {
      fixedRec = active.find((r) => r.id === chosenFixedId) || null;
    } else if (fixedPhrase) {
      const fixedMatches = matchRecordsByPhrase(fixedPhrase, active);
      if (fixedMatches.length > 1) {
        return {
          ok: false,
          reason: 'ambiguous',
          ambiguousRole: 'fixed',
          candidates: fixedMatches.map((r) => ({ id: r.id, title: r.title })),
          constraints: { allowanceMin, anchor: boundary.anchor, fixedId: '', targetId: '' },
          question: `Which item should stay fixed: ${fixedMatches.map((r) => `“${r.title}”`).join(' or ')}?`
        };
      }
      fixedRec = fixedMatches[0] || null;
    }

    let targetRec = null;
    if (chosenTargetId) {
      targetRec = active.find((r) => r.id === chosenTargetId) || null;
    } else if (targetPhrase) {
      const pool = active.filter((r) => !fixedRec || r.id !== fixedRec.id);
      const targetMatches = matchRecordsByPhrase(targetPhrase, pool);
      if (targetMatches.length > 1) {
        return {
          ok: false,
          reason: 'ambiguous',
          ambiguousRole: 'target',
          candidates: targetMatches.map((r) => ({ id: r.id, title: r.title })),
          constraints: { allowanceMin, anchor: boundary.anchor, fixedId: fixedRec?.id || '', targetId: '' },
          question: `Which item do you want to start: ${targetMatches.map((r) => `“${r.title}”`).join(' or ')}?`
        };
      }
      targetRec = targetMatches[0] || null;
    }

    if (targetRec && Array.isArray(lockedIds) && lockedIds.includes(targetRec.id)) {
      return {
        ok: false,
        reason: 'needs-review',
        id: targetRec.id,
        question: `“${targetRec.title}” needs version review before scheduling.`
      };
    }

    const nowMs = Number(model?.now || Date.now());
    const workingHours = boundary.endMs > nowMs ? [[nowMs, boundary.endMs]] : undefined;
    const fixedIntervals = [];
    if (fixedRec) {
      const start = Number(fixedRec.dueAt || fixedRec.matureAt || 0);
      const durMs = Math.max(5, Number(fixedRec.estMin || 20)) * MIN;
      if (start > 0) {
        fixedIntervals.push([start, start + durMs]);
      }
    }

    const earlier = active.filter((r) => r.planDate && r.planDate < model.tIso && (!fixedRec || r.id !== fixedRec.id));
    const todayItems = active.filter((r) => r.planDate === model.tIso || (!r.planDate && r.horizon === 'today'));
    const proposalModel = {
      now: nowMs,
      tIso: model.tIso,
      active,
      completed: model.completed || [],
      plannedToday: model.plannedToday || 0,
      buckets: {
        earlier: model.buckets?.earlier || earlier,
        today: model.buckets?.today || todayItems
      }
    };

    const preview = Proposal.propose({
      model: proposalModel,
      allowance: allowanceMin,
      workingHours,
      fixed: fixedIntervals,
      chosenId: targetRec ? targetRec.id : undefined,
      excludeIds: fixedRec ? [fixedRec.id] : []
    });

    const usableMin = Math.max(0, Math.min(allowanceMin, Number(preview.capacity || allowanceMin)));
    const targetFitsWhole = Boolean(
      targetRec &&
      Array.isArray(preview.items) &&
      preview.items.some((it) => it.id === targetRec.id)
    );

    let firstStep = null;
    if (targetRec && !targetFitsWhole && usableMin >= 10) {
      const stepMin = Math.min(usableMin, 25, Math.max(10, Number(targetRec.estMin || 30)));
      const stepVal = validateProposal(
        {
          firstStep: {
            parentId: targetRec.id,
            title: `First step: ${targetRec.title}`,
            estMin: stepMin,
            planDate: model.tIso,
            daySlot: boundary.anchor === 'dhuhr' ? 'morning' : 'afternoon'
          }
        },
        { reminders: active, lockedIds, todayIso: model.tIso }
      );
      if (stepVal.ok) firstStep = stepVal.proposal.firstStep;
    }

    const summaryParts = [`${allowanceMin} min${boundary.label ? ` ${boundary.label}` : ''}`];
    if (fixedRec) summaryParts.push(`keeping “${fixedRec.title}” fixed`);
    if (targetRec) {
      summaryParts.push(
        targetFitsWhole
          ? `fits “${targetRec.title}” (${targetRec.estMin} min)`
          : firstStep
            ? `“${targetRec.title}” needs ${targetRec.estMin} min; prepared an editable ${firstStep.estMin} min first step`
            : `not enough free time for “${targetRec.title}”`
      );
    }

    return {
      ok: true,
      constraints: {
        allowanceMin,
        anchor: boundary.anchor,
        boundaryLabel: boundary.label,
        fixedId: fixedRec ? fixedRec.id : '',
        fixedTitle: fixedRec ? fixedRec.title : '',
        targetId: targetRec ? targetRec.id : '',
        targetTitle: targetRec ? targetRec.title : ''
      },
      usableMin,
      fitsWhole: targetFitsWhole,
      needsFirstStep: Boolean(targetRec && !targetFitsWhole && firstStep),
      noWholeFit: !targetFitsWhole && (!preview.items || preview.items.length === 0),
      firstStep,
      proposal: preview,
      matchingRecords: [fixedRec, targetRec].filter(Boolean).map((r) => ({ id: r.id, title: r.title, estMin: r.estMin })),
      interpretation: summaryParts.join(' · ')
    };
  }

  // Pre-extract inline "goal: step 1, step 2, step 3" before splitting verbs so action-verb checklist items stay attached to their parent task
  function splitColonChecklistClause(clause) {
    const raw = String(clause || '').trim();
    const colonIdx = raw.indexOf(':');
    if (colonIdx < 4 || colonIdx >= raw.length - 4) return { head: raw, checklist: null };
    const head = raw.slice(0, colonIdx).trim();
    const tail = raw.slice(colonIdx + 1).trim();
    if (/\d$/.test(head) && /^\d/.test(tail)) return { head: raw, checklist: null };
    const parts = tail
      .split(/\s*(?:,|،)\s*/)
      .map((s) => cleanText(s, 140))
      .filter((s) => s.length >= 3);
    if (parts.length < 2) return { head: raw, checklist: null };
    return {
      head,
      checklist: parts.slice(0, 8).map((text, idx) => ({ id: `st_c_${idx}`, text, done: false }))
    };
  }

  function refineBilingualFields(item, rawClause) {
    const next = { ...item };
    const text = String(rawClause || next.raw || next.title || '');
    // Trailing $ amounts common in Lebanese Arabic/French ("2500$", "1,200$")
    if (!Number(next.amount)) {
      const trailUsd = /(?:^|[^\d])(\d{1,3}(?:,\d{3})+|\d+)(?:\.\d+)?\s*\$/i.exec(text);
      if (trailUsd) {
        const amt = Number(trailUsd[1].replace(/,/g, ''));
        if (Number.isFinite(amt) && amt > 0) {
          next.amount = amt;
          if (/(?:ادفع|دفع|حول|حوّل|سدد|سدّد|\bpay\b|\btransfer\b|\bwire\b)/i.test(text) && next.category === 'work') {
            next.category = 'payments';
          }
        }
      }
    }
    // Definite-article Arabic domain words & multi-hit BU tie-breaking (e.g. "Blanca pool pump" -> hospitality over generic pump)
    const hospHits = (text.match(/\b(?:blanca|la\s*una|palms|voile|platinum|resort|pool|cabana|chalet|beach)\b|(?:ال)?(?:بلانكا|بالمز|مسبح|شاليه|منتجع)/gi) || []).length;
    const mfgHits = (text.match(/\b(?:wtc|bbc|clinker|quarry|crusher|filter\s*press|mixer|concrete|kiln)\b|(?:ال)?(?:مجبل|باطون|ترابة|كسارة|فلتر|خلاط|مزرعة)/gi) || []).length;
    if (hospHits >= 2 && hospHits > mfgHits) {
      next.buId = 'hospitality';
    } else if (!next.buId && /(?:ال)?(?:قابضة|ضريبة|رواتب|معاشات|محاسب|مصرف|بنك)/i.test(text)) {
      next.buId = 'holding';
    } else if (!next.buId && /(?:ال)?(?:عقار|عقارات|إيجار|ايجار|تأمين|بوليصة)/i.test(text)) {
      next.buId = 'realestate_ins';
    } else if (!next.buId && /(?:ال)?(?:شكمان|كوري|شاحنة|شاحنات|جمرك|قطع\s*غيار)/i.test(text)) {
      next.buId = 'trading';
    }
    return next;
  }

  // Pilot 2A: Mixed Arabic + English capture with highlighted people/dates/BUs and namesake collision detection.
  function parseBilingualCapture(rawText, ctx = {}) {
    const cleanRaw = String(rawText || '').trim();
    if (!cleanRaw || !Engine) {
      return { items: [], highlights: { people: [], dates: [], bus: [], amounts: [] }, ambiguities: [], keepLocal: true };
    }
    const roster = Array.isArray(ctx.roster) ? ctx.roster : [];
    const rosterNames = [...new Set(roster.map((m) => String(m?.name || '').trim()).filter(Boolean))];
    const effectiveLearned = ctx.learningEnabled === false ? { tokens: {}, updatedAt: 0 } : ctx.learnedRouting;

    const semiSplit = cleanRaw
      .replace(/؛/g, ';')
      .split(/\s*;\s*|\r?\n+/)
      .map((s) => s.trim())
      .filter(Boolean);

    const clauses = [];
    for (const seg of semiSplit.length > 1 ? semiSplit : [cleanRaw]) {
      if (seg.includes(':')) {
        clauses.push(seg);
      } else {
        const subParts = seg
          .split(/\s+\band\s+(?=(?:check|ask|call|pay|verify|prepare|inspect|review|send)\b)/i)
          .map((s) => s.trim())
          .filter(Boolean);
        clauses.push(...subParts);
      }
    }

    const rawItems = [];
    let anyNeedsRefine = false;
    for (const clause of clauses) {
      const { head, checklist } = splitColonChecklistClause(clause);
      const parsed = Engine.parseAndPlanText(head, {
        nowMs: ctx.now,
        timeZone: ctx.timeZone || 'Asia/Beirut',
        knownStaff: rosterNames.length ? rosterNames : undefined,
        existingReminders: ctx.existingReminders || [],
        learnedRouting: effectiveLearned
      });
      if (parsed.needsAiRefinement || checklist) anyNeedsRefine = true;
      for (const it of parsed.items || []) {
        const withSteps = checklist && (!it.checklist || !it.checklist.length) ? { ...it, raw: clause, checklist } : it;
        rawItems.push(refineBilingualFields(withSteps, clause));
      }
    }

    const ambiguities = [];
    const items = rawItems.map((it) => {
      const next = { ...it };
      if (next.assigneeName) {
        const matches = roster.filter(
          (m) => m && String(m.name || '').trim().toLowerCase() === String(next.assigneeName).trim().toLowerCase()
        );
        if (matches.length > 1) {
          next.assigneeId = '';
          next.ambiguousAssignee = next.assigneeName;
          next.candidateRosterIds = matches.map((m) => m.id);
          ambiguities.push({
            kind: 'assignee',
            name: next.assigneeName,
            candidates: matches.map((m) => ({ id: m.id, name: m.name, role: m.role || '', bu: m.bu || '' }))
          });
        } else if (matches.length === 1) {
          next.assigneeId = matches[0].id;
        }
      }
      return next;
    });

    const highlights = {
      people: [...new Set(items.map((x) => x.assigneeName).filter(Boolean))],
      dates: [...new Set(items.map((x) => (x.planDate ? `${x.planDate} (${x.daySlot || 'morning'})` : '')).filter(Boolean))],
      bus: [...new Set(items.map((x) => x.buId).filter(Boolean))],
      amounts: items.map((x) => Number(x.amount || 0)).filter((n) => n > 0)
    };

    const keepLocal = items.length <= 1 && !anyNeedsRefine && ambiguities.length === 0;
    return {
      items,
      highlights,
      ambiguities,
      keepLocal,
      needsAiRefinement: !keepLocal
    };
  }

  async function assistCapture(rawText, opts = {}) {
    const draft = String(rawText ?? '');
    const local = parseBilingualCapture(draft, opts);
    if (local.keepLocal || !opts.prefs?.optIn || typeof opts.remoteCall !== 'function' || opts.offline) {
      return {
        ok: true,
        draft,
        usedRemote: false,
        fallbackReason: opts.offline ? 'offline' : !opts.prefs?.optIn ? 'local-only' : local.keepLocal ? 'baseline-zero-edit' : 'no-remote',
        ...local
      };
    }

    const share = prepareSharePayload({
      prefs: opts.prefs,
      kind: 'capture',
      text: draft,
      selectedIds: [],
      reminders: opts.existingReminders || [],
      roster: opts.roster || []
    });
    if (!share.ok) {
      return { ok: true, draft, usedRemote: false, fallbackReason: share.reason, ...local };
    }

    try {
      const remoteRaw = await opts.remoteCall(share.payload);
      if (!remoteRaw || typeof remoteRaw !== 'object') {
        return { ok: true, draft, usedRemote: false, fallbackReason: 'invalid-output', ...local };
      }
      const candidate = remoteRaw.drafts ? remoteRaw : Array.isArray(remoteRaw.items) ? { drafts: remoteRaw.items } : remoteRaw;
      const validated = validateProposal(candidate, {
        reminders: opts.existingReminders || [],
        deletedIds: opts.deletedIds || [],
        lockedIds: opts.lockedIds || [],
        todayIso: opts.todayIso || ''
      });
      if (!validated.ok || !Array.isArray(validated.proposal.drafts) || !validated.proposal.drafts.length) {
        return { ok: true, draft, usedRemote: false, fallbackReason: validated.reason || 'empty-remote', ...local };
      }
      return {
        ok: true,
        draft,
        usedRemote: true,
        fallbackReason: '',
        items: validated.proposal.drafts,
        highlights: local.highlights,
        ambiguities: local.ambiguities,
        keepLocal: false
      };
    } catch (err) {
      return {
        ok: true,
        draft,
        usedRemote: false,
        fallbackReason: err?.name === 'AbortError' || /timeout/i.test(String(err?.message || '')) ? 'timeout' : 'remote-error',
        ...local
      };
    }
  }

  // Pilot 2B: Editable follow-up draft strictly from selected updates only.
  function draftFollowUp({ selectedIds = [], reminders = [], deletedIds = [], lockedIds = [], lang = 'en' } = {}) {
    const ids = Array.isArray(selectedIds) ? selectedIds.map(String).filter(Boolean) : [];
    if (!ids.length) return { ok: false, reason: 'no-selection', draftText: '', items: [] };

    const check = validateProposal(
      { followUp: { sourceIds: ids, text: 'draft' } },
      { reminders, deletedIds, lockedIds }
    );
    if (!check.ok) return { ok: false, reason: check.reason, id: check.id, draftText: '', items: [] };

    const byId = new Map((reminders || []).map((r) => [r.id, r]));
    const selected = ids.map((id) => byId.get(id)).filter(Boolean);
    const items = selected.map((r) => {
      const missing = [];
      if (!r.taskToken) missing.push('share link not yet sent');
      if (!r.staffUpdatedAt && !r.staffNote) missing.push('no staff update yet');
      return {
        sourceId: r.id,
        title: r.title,
        assigneeName: r.assigneeName || 'Unassigned',
        planDate: r.planDate || '',
        staffNote: r.staffNote || '',
        missingEvidence: missing.length > 0,
        missing
      };
    });

    const lines = items.map((it) => {
      if (lang === 'ar') {
        const notePart = it.staffNote ? ` (آخر تحديث: ${it.staffNote})` : ' (لا يوجد تحديث مسجل بعد)';
        return `- ${it.title}${it.planDate ? ` · ${it.planDate}` : ''}${notePart}`;
      }
      const notePart = it.staffNote ? ` (latest note: ${it.staffNote})` : ' (no update recorded yet)';
      return `- ${it.title}${it.planDate ? ` · ${it.planDate}` : ''}${notePart}`;
    });

    const names = [...new Set(items.map((x) => x.assigneeName).filter((n) => n && n !== 'Unassigned'))];
    const header = lang === 'ar'
      ? `متابعة${names.length ? ` مع ${names.join('، ')}` : ''}: يرجى تأكيد آخر مستجدات البنود المختارة:`
      : `Follow-up${names.length ? ` for ${names.join(', ')}` : ''}: please share an update on the selected items:`;

    return {
      ok: true,
      sourceIds: items.map((x) => x.sourceId),
      missingEvidence: items.some((x) => x.missingEvidence),
      items,
      draftText: `${header}\n${lines.join('\n')}`
    };
  }

  // Pilot 2C: Unresolved promises summary with a direct source link to each known record and visibly missing evidence.
  function summarizePromises({ reminders = [] } = {}) {
    const items = [];
    for (const r of reminders || []) {
      if (!r || isInactiveRecord(r)) continue;
      if (!(r.isDelegated || r.assigneeName)) continue;
      const missing = [];
      if (!r.taskToken) missing.push('Share link not yet confirmed');
      if (!r.staffUpdatedAt) missing.push('No staff timestamp');
      if (!r.staffNote) missing.push('No staff note');
      if (!r.planDate) missing.push('No promised date');
      items.push({
        sourceId: r.id,
        title: r.title,
        assigneeName: r.assigneeName || 'Team',
        status: r.delegationStatus || 'assigned',
        planDate: r.planDate || '',
        staffNote: r.staffNote || '',
        hasEvidence: Boolean(r.staffUpdatedAt || r.staffNote),
        missing,
        linkHref: `./?tab=delegated&taskId=${encodeURIComponent(r.id)}`
      });
    }
    return {
      total: items.length,
      withMissingEvidence: items.filter((x) => x.missing.length > 0).length,
      items
    };
  }

  return {
    openPrefs,
    setOptIn,
    setLearningEnabled,
    rejectSuggestion,
    isSuggestionRejected,
    inspectLearnedRouting,
    forgetLearnedToken,
    clearLearnedRouting,
    redactSensitive,
    prepareSharePayload,
    validateProposal,
    interpretConstraintPrompt,
    parseBilingualCapture,
    assistCapture,
    draftFollowUp,
    summarizePromises
  };
});
