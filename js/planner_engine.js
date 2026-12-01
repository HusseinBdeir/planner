/* ============================================================================
   PLANNER ENGINE — Shared Deterministic Intent, Temporal, Prayer-Anchor,
   Capacity Scheduling & Self-Learning Intuition Engine (Browser + Node + Edge)
   ============================================================================ */
(function (root, factory) {
  const api = factory();
  if (typeof module === 'object' && module.exports) {
    module.exports = api;
  }
  if (root) {
    root.PlannerEngine = api;
  }
})(typeof globalThis !== 'undefined' ? globalThis : this, function () {
  'use strict';

  const DEFAULT_KNOWN_STAFF = ['Karim', 'Jad', 'Ali'];

  const ARABIC_STAFF_ALIASES = {
    'كريم': 'Karim',
    'جاد': 'Jad',
    'علي': 'Ali'
  };

  function normalizeSpeechTranscript(raw) {
    return String(raw || '')
      .replace(/[\u0660-\u0669]/g, (ch) => String(ch.charCodeAt(0) - 0x0660))
      .replace(/[\u06F0-\u06F9]/g, (ch) => String(ch.charCodeAt(0) - 0x06F0))
      .replace(/(\d)\u066C(\d{3})\b/g, '$1,$2')
      .replace(/\u066C/g, ',')
      .replace(/\u060C/g, ',')
      .replace(/\u061B/g, ';');
  }

  const ACRONYM_MAP = {
    wtc: 'WTC',
    bbc: 'BBC',
    bbconstruction: 'BBConstruction',
    soa: 'SOA',
    vat: 'VAT',
    nssf: 'NSSF',
    mof: 'MoF',
    omt: 'OMT',
    isabi: 'ISABI',
    theo: 'THEO',
    pos: 'POS',
    vin: 'VIN',
    kyc: 'KYC',
    ipt: 'IPT',
    ey: 'EY',
    api: 'API',
    pwa: 'PWA',
    apk: 'APK',
    adb: 'ADB',
    oem: 'OEM',
    usd: 'USD',
    lbp: 'LBP',
    sla: 'SLA',
    gps: 'GPS',
    hr: 'HR',
    qc: 'QC',
    re: 'RE',
    bu: 'BU',
    bus: 'BUs',
    aeg: 'AEG',
    swift: 'SWIFT'
  };

  const BU_ENTITY_RULES = [
    {
      id: 'manufacturing',
      tag: 'WTC · Mfg',
      rx: /\b(wtc|bbc|bbconstruction|lions|concrete|ready[\s-]?mix|batch|cement|clinker|quarry|crusher|sand|gravel|aggregate|filter\s*press|filter\s*cloth|sintered|tile\s*plant|mixer|pump|ipt|diesel|mazraa|haj\s*ibrahim|araco|tonnage|m3|plant)\b|(?:^|[\s,.;:!؟?!])(?:مزرعة|الحاج\s*[اإ]براهيم|باطون|ترابة|كسارة|مجبل|فلتر|خلاط)(?=$|[\s,.;:!؟?!])/i
    },
    {
      id: 'hospitality',
      tag: 'Resorts',
      rx: /\b(blanca|la\s*una|launa|palms|voile|platinum|resort|resorts|hospitality|beach|cabana|bungalow|chalet|pool|kitchen|waiter|lifeguard|cashier|till|rawbt|rehire)\b|(?:^|[\s,.;:!؟?!])(?:بلانكا|لا\s*[أا]ونا|بالمز|فوال|بلاتينوم|منتجع|شاليه|مسبح)(?=$|[\s,.;:!؟?!])/i
    },
    {
      id: 'trading',
      tag: 'Korri · Trading',
      rx: /\b(korri|shacman|truck|trucks|tractor|trailer|vin|customs|clearance|spare\s*parts?|brake\s*pads?|workshop|mechanic|aftersales|oem|freight|forwarder|yaxin|trading)\b|(?:^|[\s,.;:!؟?!])(?:كوري|شكمان|شاحنة|شاحنات|جمرك|قطع\s*غيار)(?=$|[\s,.;:!؟?!])/i
    },
    {
      id: 'realestate_ins',
      tag: 'RE · Ins',
      rx: /\b(4235|real\s*estate|property|properties|tenant|lease|rent|landlord|apartment|building|deed|insurance|policy|policies|brokerage|bordereau|bordereaux|underwrit\w*|claim|claims)\b|(?:^|[\s,.;:!؟?!])(?:عقار|عقارات|[إا]يجار|مستأجر|تأمين|بوليصة)(?=$|[\s,.;:!؟?!])/i
    },
    {
      id: 'holding',
      tag: 'Holding',
      rx: /\b(bdeir\s*holding|holding|intercompany|group\s*transfer|vat|mof|nssf|audit|coa|journal|soa|payroll|salary|salaries|bank|kyc|tax|ey|lawyer|notary|accountant|treasury)\b|(?:^|[\s,.;:!؟?!])(?:القابضة|ضريبة|قيمة\s*مضافة|رواتب|معاشات|محاسب|مصرف|بنك)(?=$|[\s,.;:!؟?!])/i
    },
    {
      id: 'tech',
      tag: 'Tech',
      rx: /\b(isabi|theo|pwa|cloudflare|worker|workers|d1|r2|wrangler|github|vscode|claude|antigravity|kiosk|apk|adb|face\s*id|smart\s*scan|swift|boxmind|aeg|script|gate|deploy|bug)\b|(?:^|[\s,.;:!؟?!])(?:[إا]يسابي|ثيو|تطبيق)(?=$|[\s,.;:!؟?!])/i
    }
  ];

  const APP_RULES = [
    { label: 'Whish', rx: /\b(whish|wish\s*money)\b/i },
    { label: 'OMT', rx: /\b(omt)\b/i },
    { label: 'Bank', rx: /\b(bank|audi|blom|byblos|fransabank|neo|statement|wire)\b/i },
    { label: 'Stripe/Wise', rx: /\b(stripe|paypal|wise|revolut)\b/i },
    { label: 'App Sync', rx: /\b(on the app|certain app|in the app|show up|didn'?t show|not showing)\b/i }
  ];

  const DELEGATE_STOP_NAMES = new Set([
    'me', 'us', 'him', 'her', 'them', 'you', 'the', 'and', 'for', 'about', 'that', 'this',
    'today', 'tomorrow', 'tonight', 'tmrw', 'tmr', 'bokra', 'bukra', 'work', 'app', 'bank',
    'mom', 'dad', 'mother', 'father', 'parents', 'wife', 'family', 'kids', 'brother', 'sister',
    'theo', 'isabi', 'wtc', 'bbc', 'korri', 'shacman', 'blanca', 'palms', 'voile', 'whish', 'omt',
    'someone', 'anyone', 'everyone', 'team', 'staff', 'accountant', 'lawyer', 'driver', 'check'
  ]);

  const FAMILY_WORDS_RX = /\b(family|mom|mother|dad|father|parents|wife|kids|brother|sister|uncle|aunt|cousin|home|house|groceries|dinner|lunch with|birthday|doctor|dentist|school|pharmacy|gift)\b/i;

  const ACTION_VERB_HEAD_RX = /^(?:pay|send|wire|transfer|settle|check|verify|confirm|inspect|audit|review|call|text|whatsapp|ping|message|email|reply|follow\s*up|ask|tell|have|delegate|assign|order|buy|book|schedule|prepare|fix|build|deploy|ship|update|renew|collect|deliver|pick\s*up|drop\s*off|meet|visit|dinner|lunch|grab|clean|test|sign|submit|upload|print|draft|write|read|track|hold|wait|park|remind|@[A-Za-z])/i;

  const ARABIC_ACTION_HEAD_RX = /^(?:ادفع|دفع|حول|حوّل|تحويل|اس[أا]ل|قول|قل|خلي|خلّي|خبر|خبّر|اطلب|ابعث|ابعت|ت[أا]كد|تحقق|شيك|شيّك|فحص|افحص|راجع|اتصل|كلم|كلّم|احكي|راسل|اشتري|اطبع|جهز|جهّز|حضّر|حضر|صلح|صلّح|تابع|سدد|سدّد|استلم|سلّم|سلم|[أا]رسل|ذكرني|ذكّرني)(?=$|[\s,.;:!؟?!])/;

  const STEP_VERB_HEAD_RX = /^(?:check|call|send|verify|confirm|pay|buy|get|bring|pull|gather|download|export|email|text|whatsapp|review|audit|print|prepare|update|fix|open|close|sign|submit|upload|ask|tell|book|order|pick|pack|clean|test|deploy|read|write|follow|measure|inspect|compare|collect|wire|transfer|draft|approve|file|notify|reconcile|schedule|run|count)\b/i;

  const LEARN_STOPWORDS = new Set([
    'the', 'and', 'for', 'with', 'from', 'into', 'that', 'this', 'have', 'need', 'want',
    'plan', 'task', 'item', 'today', 'tomorrow', 'tonight', 'tmrw', 'week', 'next', 'after',
    'before', 'morning', 'afternoon', 'evening', 'fajr', 'dohor', 'dhuhr', 'maghrib', 'about',
    'check', 'make', 'sure', 'please', 'remind', 'tell', 'ask', 'send', 'call', 'pay', 'wait',
    'hold', 'days', 'hours', 'mins', 'monday', 'tuesday', 'wednesday', 'thursday', 'friday',
    'saturday', 'sunday', 'mon', 'tue', 'wed', 'thu', 'fri', 'sat', 'sun', 'bokra', 'bukra'
  ]);

  const WEEKDAY_TOKENS = {
    sun: 0, sunday: 0,
    mon: 1, monday: 1,
    tue: 2, tues: 2, tuesday: 2,
    wed: 3, wednesday: 3,
    thu: 4, thur: 4, thurs: 4, thursday: 4,
    fri: 5, friday: 5,
    sat: 6, saturday: 6
  };

  const MONTH_TOKENS = {
    jan: 1, january: 1,
    feb: 2, february: 2,
    mar: 3, march: 3,
    apr: 4, april: 4,
    may: 5,
    jun: 6, june: 6,
    jul: 7, july: 7,
    aug: 8, august: 8,
    sep: 9, sept: 9, september: 9,
    oct: 10, october: 10,
    nov: 11, november: 11,
    dec: 12, december: 12
  };

  function clamp(n, min, max) {
    return Math.max(min, Math.min(max, n));
  }

  function pad2(n) {
    return String(n).padStart(2, '0');
  }

  function getLocalParts(nowMs, timeZone) {
    const dt = new Date(Number.isFinite(nowMs) && nowMs > 0 ? nowMs : Date.now());
    const tz = String(timeZone || '').trim() || 'Asia/Beirut';
    try {
      const fmt = new Intl.DateTimeFormat('en-US', {
        timeZone: tz,
        year: 'numeric',
        month: '2-digit',
        day: '2-digit',
        hour: '2-digit',
        minute: '2-digit',
        second: '2-digit',
        hourCycle: 'h23',
        weekday: 'short'
      });
      const parts = {};
      for (const p of fmt.formatToParts(dt)) {
        parts[p.type] = p.value;
      }
      const wdMap = { Sun: 0, Mon: 1, Tue: 2, Wed: 3, Thu: 4, Fri: 5, Sat: 6 };
      return {
        year: Number(parts.year),
        month: Number(parts.month),
        day: Number(parts.day),
        hour: Number(parts.hour) % 24,
        minute: Number(parts.minute),
        weekday: wdMap[parts.weekday] ?? dt.getUTCDay(),
        iso: `${parts.year}-${parts.month}-${parts.day}`
      };
    } catch {
      return {
        year: dt.getFullYear(),
        month: dt.getMonth() + 1,
        day: dt.getDate(),
        hour: dt.getHours(),
        minute: dt.getMinutes(),
        weekday: dt.getDay(),
        iso: `${dt.getFullYear()}-${pad2(dt.getMonth() + 1)}-${pad2(dt.getDate())}`
      };
    }
  }

  function defaultShiftIso(iso, deltaDays) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return '';
    const d = new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]) + Number(deltaDays || 0)));
    return `${d.getUTCFullYear()}-${pad2(d.getUTCMonth() + 1)}-${pad2(d.getUTCDate())}`;
  }

  function epochToIsoTz(ms, timeZone) {
    return getLocalParts(ms, timeZone).iso;
  }

  function computeLocalTargetMs(isoDate, hr, mn, timeZone, refNowMs) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(isoDate || ''));
    if (!m) return 0;
    const yy = Number(m[1]);
    const mm = Number(m[2]);
    const dd = Number(m[3]);
    // Approximate UTC, then measure offset in target timezone via Intl
    let guess = Date.UTC(yy, mm - 1, dd, hr, mn, 0, 0);
    const localAtGuess = getLocalParts(guess, timeZone);
    const guessLocalDayUtc = Date.UTC(localAtGuess.year, localAtGuess.month - 1, localAtGuess.day, localAtGuess.hour, localAtGuess.minute, 0, 0);
    const desiredLocalUtc = Date.UTC(yy, mm - 1, dd, hr, mn, 0, 0);
    const diff = desiredLocalUtc - guessLocalDayUtc;
    const adjusted = guess + diff;
    if (Number.isFinite(adjusted) && adjusted > 0) return adjusted;
    return Number(refNowMs || Date.now());
  }

  function weekdayOfIso(iso) {
    const m = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(iso || ''));
    if (!m) return 0;
    return new Date(Date.UTC(Number(m[1]), Number(m[2]) - 1, Number(m[3]))).getUTCDay();
  }

  function daysBetweenIso(fromIso, toIso) {
    const m1 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(fromIso || ''));
    const m2 = /^(\d{4})-(\d{2})-(\d{2})$/.exec(String(toIso || ''));
    if (!m1 || !m2) return 0;
    const t1 = Date.UTC(Number(m1[1]), Number(m1[2]) - 1, Number(m1[3]));
    const t2 = Date.UTC(Number(m2[1]), Number(m2[2]) - 1, Number(m2[3]));
    return Math.round((t2 - t1) / 86400000);
  }

  function horizonFromIsoDate(iso, todayIso) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return 'backlog';
    const diff = daysBetweenIso(todayIso, iso);
    if (diff <= 0) return 'today';
    if (diff === 1) return 'tomorrow';
    return 'week';
  }

  function splitBySafeCommas(line) {
    // Protect commas inside numbers ($3,200), calendar dates (Dec 5, 2026), decimals, abbreviations, and domains
    const protectedText = normalizeSpeechTranscript(line)
      .replace(/(\d),(\d{3})\b/g, '$1__NUMCOMMA__$2')
      .replace(/\b((?:jan|feb|mar|apr|may|jun|jul|aug|sep|sept|oct|nov|dec)[a-z]*\s+\d{1,2}),(\s*\d{4})\b/gi, '$1__DATECOMMA__$2')
      .replace(/(\d)\.(\d)/g, '$1__NUMDOT__$2')
      .replace(/\b(S\.A\.L|e\.g|i\.e|Mr|Mrs|Ms|Dr|vs)\./gi, '$1__ABBRDOT__')
      .replace(/\b([a-z0-9-]+)\.(com|dev|io|org|net|lb)\b/gi, '$1__DOMDOT__$2');

    // Split on explicit multi-plan connectors first
    const connectorSplit = protectedText
      .split(/\s*(?:;\s*|\.\s+(?:also|then|plus)\s+|,\s+(?:and\s+also|also|plus|and\s+then|وكمان|وبعدين)\s+|\bthen\s+(?=tomorrow|tmrw|on\s+(?:mon|tue|wed|thu|fri|sat|sun)|after\s+(?:fajr|dohor|dhuhr|maghrib)))/i)
      .map((s) => s.trim())
      .filter(Boolean);

    const cleanLeadingAnd = (p) =>
      String(p || '')
        .replace(/^(?:and|then|plus|also|ok|okay|second|third|next|وكمان|كمان|وبعدين|ثم)\s+/i, '')
        .replace(/^و(?=(?:ادفع|دفع|حول|حوّل|اس[أا]ل|قول|قل|خلي|خلّي|خبر|خبّر|اطلب|ابعث|ابعت|ت[أا]كد|تحقق|شيك|شيّك|فحص|افحص|راجع|اتصل|كلم|كلّم|احكي|راسل|اشتري|جهز|جهّز|تابع|سدد|سدّد|استلم|سلّم|سلم|[أا]رسل|ذكرني|ذكّرني)(?=$|[\s,.;:!؟?!]))/, '')
        .trim();

    const isIndependentClauseHead = (clause) => {
      const p = cleanLeadingAnd(clause);
      if (!p || p.length < 4) return false;
      const hasActionHead = ACTION_VERB_HEAD_RX.test(p) || ARABIC_ACTION_HEAD_RX.test(p);
      const hasTemporal =
        /\b(?:today|tmrw|tmr|tomorrow|bokra|bukra|tonight|morning|afternoon|evening|after\s+(?:fajr|dohor|dhuhr|maghrib)|before\s+(?:dohor|dhuhr|maghrib)|mon(?:day)?|tue(?:sday)?|wed(?:nesday)?|thu(?:rsday)?|fri(?:day)?|sat(?:urday)?|sun(?:day)?|in\s+\d+\s*[mhd]|at\s+\d)\b/i.test(p) ||
        /(?:^|[\s,.;:!؟?!])(?:بكرة|بكرا|غد[ااً]?|اليوم|هلق|الليلة|المسا|المساء|الصبح|بعد\s+(?:الفجر|الصبح|الظهر|الضهر|المغرب)|قبل\s+(?:الظهر|الضهر|المغرب))(?=$|[\s,.;:!؟?!])/.test(p);
      const hasPerson =
        /^@[A-Za-z]|\b(?:tell|ask|delegate to|call|text|whatsapp|with parents|with mom|with dad)\b/i.test(p) ||
        /^(?:قول|قل|خلي|خلّي|خبر|خبّر|اطلب\s+من|ابعث|ابعت|اتصل|كلم|كلّم)(?=$|[\s,.;:!؟?!])/.test(p);
      return { p, hasActionHead, hasTemporal, hasPerson };
    };

    // Split Whisper sentence-ending punctuation when the next sentence opens an independent plan/delegation
    const sentenceSplit = [];
    for (const chunk of connectorSplit) {
      const parts = chunk.split(/\s*[.!?؟]+\s+/).map((s) => s.trim()).filter(Boolean);
      if (parts.length <= 1) {
        sentenceSplit.push(chunk);
        continue;
      }
      let buf = parts[0];
      for (let i = 1; i < parts.length; i++) {
        const nextMeta = isIndependentClauseHead(parts[i]);
        if (buf.length >= 6 && nextMeta && (nextMeta.hasActionHead || nextMeta.hasPerson)) {
          sentenceSplit.push(buf);
          buf = nextMeta.p;
        } else {
          buf = `${buf}. ${parts[i]}`;
        }
      }
      if (buf) sentenceSplit.push(buf);
    }

    const out = [];
    for (const chunk of sentenceSplit) {
      const rawCommaParts = chunk.split(',').map((s) => s.trim()).filter(Boolean);
      if (rawCommaParts.length <= 1) {
        out.push(chunk);
        continue;
      }
      // Only split comma-separated parts if EVERY part looks like an independent action/delegation/timed clause
      // (prevents splitting noun lists like "check Blanca, La Una, and Palms reports")
      const allIndependent = rawCommaParts.every((part, idx) => {
        const meta = isIndependentClauseHead(part);
        if (!meta) return false;
        if (idx === 0) return meta.hasActionHead || meta.hasPerson || meta.hasTemporal;
        return meta.hasActionHead || meta.hasPerson;
      });
      if (allIndependent) {
        for (const part of rawCommaParts) {
          const cleaned = cleanLeadingAnd(part);
          if (cleaned) out.push(cleaned);
        }
      } else {
        out.push(chunk);
      }
    }

    return out
      .map((s) =>
        s
          .replace(/__NUMCOMMA__/g, ',')
          .replace(/__DATECOMMA__/g, ',')
          .replace(/__NUMDOT__/g, '.')
          .replace(/__ABBRDOT__/g, '.')
          .replace(/__DOMDOT__/g, '.')
          .replace(/[.!?؟]+$/, '')
          .trim()
      )
      .filter(Boolean);
  }

  function splitBrainDump(rawText) {
    const raw = normalizeSpeechTranscript(rawText).replace(/\r\n?/g, '\n').trim();
    if (!raw) return [];

    const lines = raw.split('\n').map((l) => l.trim()).filter(Boolean);
    if (lines.length === 0) return [];

    // 1. Multi-line parent header ending in ':' followed by bulleted/numbered steps
    if (lines.length >= 2 && /:\s*$/.test(lines[0])) {
      const bulletSteps = lines.slice(1).map((l) => l.replace(/^[-*•☐✓]\s+|^\d+[.)]\s+/, '').trim()).filter(Boolean);
      const allBullets = lines.slice(1).every((l) => /^(?:[-*•☐✓]\s+|\d+[.)]\s+)/.test(l));
      if (allBullets && bulletSteps.length > 0) {
        return [
          {
            raw: lines[0].replace(/:\s*$/, '').trim(),
            checklist: bulletSteps.slice(0, 12).map((text, idx) => ({
              id: `st_${idx}`,
              text,
              done: false
            }))
          }
        ];
      }
    }

    // 2. Single-line parent with steps: "Header: step 1 | step 2" or "Header: verb1, verb2"
    if (lines.length === 1 && /^[^:]{4,90}:\s+.+/.test(lines[0])) {
      const colonIdx = lines[0].indexOf(':');
      const head = lines[0].slice(0, colonIdx).trim();
      const tail = lines[0].slice(colonIdx + 1).trim();
      if (!/^(?:https?|mailto)$/i.test(head) && !/^\d+$/.test(head) && head.split(/\s+/).length >= 2) {
        const pipeParts = tail.includes('|')
          ? tail.split('|').map((s) => s.trim()).filter(Boolean)
          : tail.includes(';')
            ? tail.split(';').map((s) => s.trim()).filter(Boolean)
            : tail.split(',').map((s) => s.trim()).filter(Boolean);
        const looksLikeSteps =
          tail.includes('|') ||
          tail.includes(';') ||
          (pipeParts.length >= 2 && pipeParts.every((p) => STEP_VERB_HEAD_RX.test(p)));
        if (looksLikeSteps && pipeParts.length >= 2) {
          return [
            {
              raw: head,
              checklist: pipeParts.slice(0, 12).map((text, idx) => ({
                id: `st_${idx}`,
                text,
                done: false
              }))
            }
          ];
        }
      }
    }

    // 3. Multi-line or multi-clause brain dump
    const segments = [];
    for (const ln of lines) {
      const stripped = ln.replace(/^[-*•☐✓]\s+|^\d+[.)]\s+/, '').trim();
      if (!stripped) continue;
      for (const piece of splitBySafeCommas(stripped)) {
        if (piece) segments.push({ raw: piece, checklist: [] });
        if (segments.length >= 12) break;
      }
      if (segments.length >= 12) break;
    }
    return segments.slice(0, 12);
  }

  function extractPrayerTimesForIso(iso, prayerTimesByIso) {
    if (!prayerTimesByIso || typeof prayerTimesByIso !== 'object') return null;
    if (typeof prayerTimesByIso === 'function') {
      try {
        return prayerTimesByIso(iso) || null;
      } catch {
        return null;
      }
    }
    return prayerTimesByIso[iso] || null;
  }

  function getPrayerEpochMs(sched, prayerId, fallbackHr, fallbackMn, iso, timeZone, nowMs) {
    if (sched && Array.isArray(sched.prayers)) {
      const found = sched.prayers.find((p) => p && p.id === prayerId);
      if (found && Number.isFinite(Number(found.epochMs)) && Number(found.epochMs) > 0) {
        return Number(found.epochMs);
      }
    }
    if (sched && typeof sched[prayerId + 'Ms'] === 'number' && sched[prayerId + 'Ms'] > 0) {
      return sched[prayerId + 'Ms'];
    }
    return computeLocalTargetMs(iso, fallbackHr, fallbackMn, timeZone, nowMs);
  }

  function inferSlotFromHour(hr, mn, sched, iso, timeZone, nowMs) {
    const targetMs = computeLocalTargetMs(iso, hr, mn, timeZone, nowMs);
    const dhuhrMs = getPrayerEpochMs(sched, 'dhuhr', 12, 0, iso, timeZone, nowMs);
    const maghribMs = getPrayerEpochMs(sched, 'maghrib', 17, 15, iso, timeZone, nowMs);
    if (targetMs < dhuhrMs) return 'morning';
    if (targetMs < maghribMs) return 'afternoon';
    return 'evening';
  }

  function parseExplicitClock(text) {
    const s = String(text || '').toLowerCase();
    const ampm = s.match(/\b(?:at\s+|@\s*)?(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    if (ampm) {
      let hr = Number(ampm[1]);
      const mn = Number(ampm[2] || 0);
      if (ampm[3] === 'pm' && hr < 12) hr += 12;
      if (ampm[3] === 'am' && hr === 12) hr = 0;
      if (hr >= 0 && hr <= 23 && mn >= 0 && mn <= 59) {
        return { hr, mn, matched: ampm[0] };
      }
    }
    const at24 = s.match(/\b(?:at|@)\s*(\d{1,2}):(\d{2})\b/);
    if (at24) {
      const hr = Number(at24[1]);
      const mn = Number(at24[2]);
      if (hr >= 0 && hr <= 23 && mn >= 0 && mn <= 59) {
        return { hr, mn, matched: at24[0] };
      }
    }
    return null;
  }

  function parseTemporalSignals(segment, opts = {}) {
    const text = normalizeSpeechTranscript(segment).trim();
    const s = text.toLowerCase();
    const nowMs = Number(opts.nowMs || Date.now());
    const timeZone = String(opts.timeZone || 'Asia/Beirut');
    const shiftIso = typeof opts.shiftIsoFn === 'function' ? opts.shiftIsoFn : defaultShiftIso;
    const localNow = getLocalParts(nowMs, timeZone);
    const todayIso = localNow.iso;
    const tomIso = shiftIso(todayIso, 1);
    const matchedPhrases = [];

    const wantsAlarmWord = /\b(remind\s*me|alarm|alert\s*me|ping\s*me|notify\s*me)\b/i.test(s);
    const explicitClock = parseExplicitClock(text);
    if (explicitClock) matchedPhrases.push(explicitClock.matched);

    // 1. Recurrence
    let recur = 'none';
    const recDailyM = s.match(/\b(?:every\s+day|daily)\b/i);
    const recWeeklyM = s.match(/\b(?:every\s+week|weekly)\b/i);
    if (recDailyM) {
      recur = 'daily';
      matchedPhrases.push(recDailyM[0]);
    } else if (recWeeklyM) {
      recur = 'weekly';
      matchedPhrases.push(recWeeklyM[0]);
    }

    // 2. Relative countdowns / Wait holds ("in 30m", "in 3h", "hold 4d", "for 5 days")
    const minM = s.match(/\b(?:in|wait|for|after)\s+(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b/i);
    if (minM) {
      const mins = clamp(Number(minM[1]), 1, 720);
      const targetAt = nowMs + mins * 60000;
      const pIso = epochToIsoTz(targetAt, timeZone);
      const lp = getLocalParts(targetAt, timeZone);
      const sched = extractPrayerTimesForIso(pIso, opts.prayerTimesByIso);
      matchedPhrases.push(minM[0]);
      return {
        planDate: pIso,
        horizon: horizonFromIsoDate(pIso, todayIso),
        daySlot: inferSlotFromHour(lp.hour, lp.minute, sched, pIso, timeZone, nowMs),
        hasAlarm: true,
        dueAt: targetAt,
        matureAt: targetAt,
        isHold: true,
        recur,
        explicitDate: true,
        label: `In ${mins}m`,
        matchedPhrases
      };
    }

    const hrM = s.match(/\b(?:in|wait|for|after)\s+(\d{1,3})\s*(?:h|hr|hrs|hour|hours)\b/i);
    if (hrM) {
      const hrs = clamp(Number(hrM[1]), 1, 168);
      const targetAt = nowMs + hrs * 3600000;
      const pIso = epochToIsoTz(targetAt, timeZone);
      const lp = getLocalParts(targetAt, timeZone);
      const sched = extractPrayerTimesForIso(pIso, opts.prayerTimesByIso);
      matchedPhrases.push(hrM[0]);
      return {
        planDate: pIso,
        horizon: horizonFromIsoDate(pIso, todayIso),
        daySlot: inferSlotFromHour(lp.hour, lp.minute, sched, pIso, timeZone, nowMs),
        hasAlarm: true,
        dueAt: targetAt,
        matureAt: targetAt,
        isHold: true,
        recur,
        explicitDate: true,
        label: `In ${hrs}h`,
        matchedPhrases
      };
    }

    const dayM = s.match(/\b(?:in|wait|hold|for|after|shipping|delivery|takes?)\s+(\d{1,3})\s*(?:d|day|days)\b/i);
    if (dayM) {
      const days = clamp(Number(dayM[1]), 1, 90);
      const isExplicitHoldWord = /\b(?:wait|hold|shipping|delivery|takes?)\b/i.test(dayM[0]);
      const pIso = shiftIso(todayIso, days);
      let targetAt = nowMs + days * 86400000;
      let daySlot = 'morning';
      if (explicitClock && !isExplicitHoldWord) {
        targetAt = computeLocalTargetMs(pIso, explicitClock.hr, explicitClock.mn, timeZone, nowMs);
        const sched = extractPrayerTimesForIso(pIso, opts.prayerTimesByIso);
        daySlot = inferSlotFromHour(explicitClock.hr, explicitClock.mn, sched, pIso, timeZone, nowMs);
      }
      matchedPhrases.push(dayM[0]);
      return {
        planDate: pIso,
        horizon: horizonFromIsoDate(pIso, todayIso),
        daySlot,
        hasAlarm: true,
        dueAt: targetAt,
        matureAt: isExplicitHoldWord || !explicitClock ? targetAt : 0,
        isHold: isExplicitHoldWord || !explicitClock,
        recur,
        explicitDate: true,
        label: explicitClock && !isExplicitHoldWord ? `${pIso} ${pad2(explicitClock.hr)}:${pad2(explicitClock.mn)}` : `${days}d Hold`,
        matchedPhrases
      };
    }

    const wkCountM = s.match(/\bin\s+(\d{1,2})\s*(?:w|wk|wks|week|weeks)\b/i);
    if (wkCountM) {
      const days = clamp(Number(wkCountM[1]), 1, 24) * 7;
      const pIso = shiftIso(todayIso, days);
      matchedPhrases.push(wkCountM[0]);
      return {
        planDate: pIso,
        horizon: 'week',
        daySlot: 'morning',
        hasAlarm: Boolean(explicitClock || wantsAlarmWord),
        dueAt: explicitClock ? computeLocalTargetMs(pIso, explicitClock.hr, explicitClock.mn, timeZone, nowMs) : 0,
        matureAt: 0,
        isHold: false,
        recur,
        explicitDate: true,
        label: `In ${wkCountM[1]}w`,
        matchedPhrases
      };
    }

    // 3. Explicit backlog / someday
    const parkM = s.match(/\b(?:someday|backlog|park\s+it|for\s+later)\b/i);
    if (parkM && !explicitClock) {
      matchedPhrases.push(parkM[0]);
      return {
        planDate: '',
        horizon: 'backlog',
        daySlot: 'morning',
        hasAlarm: false,
        dueAt: 0,
        matureAt: 0,
        isHold: false,
        recur: 'none',
        explicitDate: true,
        label: 'Someday',
        matchedPhrases
      };
    }

    // 4. Determine target date (ISO)
    let planDate = '';
    let explicitDate = false;
    let dateLabel = '';

    // 4a. ISO YYYY-MM-DD
    const isoM = s.match(/\b(20\d{2}-\d{2}-\d{2})\b/);
    if (isoM) {
      planDate = isoM[1];
      explicitDate = true;
      dateLabel = planDate;
      matchedPhrases.push(isoM[0]);
    }

    // 4b. Day/Month or Month Day ("dec 14", "14 dec", "14/12")
    if (!planDate) {
      const monNameRx = /\b(?:on\s+)?(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)\s+(\d{1,2})(?:st|nd|rd|th)?(?:,?\s*(20\d{2}))?\b/i;
      const dayMonRx = /\b(?:on\s+)?(\d{1,2})(?:st|nd|rd|th)?\s+(jan(?:uary)?|feb(?:ruary)?|mar(?:ch)?|apr(?:il)?|may|jun(?:e)?|jul(?:y)?|aug(?:ust)?|sep(?:t|tember)?|oct(?:ober)?|nov(?:ember)?|dec(?:ember)?)(?:\s+(20\d{2}))?\b/i;
      const slashRx = /\b(?:on\s+)?(\d{1,2})[/-](\d{1,2})(?:[/-](20\d{2}|\d{2}))?\b/;

      const m1 = s.match(monNameRx);
      const m2 = !m1 ? s.match(dayMonRx) : null;
      const m3 = !m1 && !m2 ? s.match(slashRx) : null;

      let mm = 0;
      let dd = 0;
      let yy = localNow.year;
      let rawDateMatch = '';
      if (m1) {
        mm = MONTH_TOKENS[m1[1].toLowerCase()] || 0;
        dd = Number(m1[2]);
        if (m1[3]) yy = Number(m1[3]);
        rawDateMatch = m1[0];
      } else if (m2) {
        dd = Number(m2[1]);
        mm = MONTH_TOKENS[m2[2].toLowerCase()] || 0;
        if (m2[3]) yy = Number(m2[3]);
        rawDateMatch = m2[0];
      } else if (m3) {
        const a = Number(m3[1]);
        const b = Number(m3[2]);
        if (a >= 1 && a <= 31 && b >= 1 && b <= 12) {
          dd = a;
          mm = b;
          if (m3[3]) {
            yy = m3[3].length === 2 ? 2000 + Number(m3[3]) : Number(m3[3]);
          }
          rawDateMatch = m3[0];
        }
      }
      if (mm >= 1 && mm <= 12 && dd >= 1 && dd <= 31) {
        let cand = `${yy}-${pad2(mm)}-${pad2(dd)}`;
        if (!((m1 && m1[3]) || (m2 && m2[3]) || (m3 && m3[3])) && daysBetweenIso(todayIso, cand) < -2) {
          cand = `${yy + 1}-${pad2(mm)}-${pad2(dd)}`;
        }
        planDate = cand;
        explicitDate = true;
        dateLabel = cand;
        if (rawDateMatch) matchedPhrases.push(rawDateMatch);
      }
    }

    // 4c. Relative named days (EN + Franco-Arabic + Arabic + FR)
    if (!planDate) {
      const baadM =
        s.match(/\b(?:day\s+after\s+tomorrow|baad\s+bokra|baad\s+bukra|apres[\s-]demain)\b/i) ||
        text.match(/(?:^|[\s,.;:!؟?!])(بعد\s+(?:بكرة|بكرا|غد))(?=$|[\s,.;:!؟?!])/);
      const tmrwM = !baadM
        ? s.match(/\b(?:tomorrow|tmrw|tmr|bokra|bukra|demain)\b/i) ||
          text.match(/(?:^|[\s,.;:!؟?!])(بكرة|بكرا|غد[ااً])(?=$|[\s,.;:!؟?!])/)
        : null;
      const tonightM = !baadM && !tmrwM
        ? s.match(/\b(?:tonight|this\s+evening|el\s+layle|layle|ce\s+soir)\b/i) ||
          text.match(/(?:^|[\s,.;:!؟?!])(الليلة|المساء|المسا)(?=$|[\s,.;:!؟?!])/)
        : null;
      const todayM = !baadM && !tmrwM && !tonightM
        ? s.match(/\b(?:today|elyom|lyom|aujourd'?hui)\b/i) ||
          text.match(/(?:^|[\s,.;:!؟?!])(اليوم|هلق)(?=$|[\s,.;:!؟?!])/)
        : null;
      const eowM = !baadM && !tmrwM && !tonightM && !todayM ? s.match(/\b(?:end\s+of\s+week|eow)\b/i) : null;
      const eomM = !eowM ? s.match(/\b(?:end\s+of\s+month|eom)\b/i) : null;
      const weekendM = s.match(/\b(?:this\s+weekend|weekend)\b/i);

      if (baadM) {
        planDate = shiftIso(todayIso, 2);
        explicitDate = true;
        matchedPhrases.push((baadM[1] || baadM[0]).trim());
      } else if (tmrwM) {
        planDate = tomIso;
        explicitDate = true;
        dateLabel = 'Tomorrow';
        matchedPhrases.push((tmrwM[1] || tmrwM[0]).trim());
      } else if (tonightM) {
        planDate = todayIso;
        explicitDate = true;
        dateLabel = 'Tonight';
        matchedPhrases.push((tonightM[1] || tonightM[0]).trim());
      } else if (todayM) {
        planDate = todayIso;
        explicitDate = true;
        dateLabel = 'Today';
        matchedPhrases.push((todayM[1] || todayM[0]).trim());
      } else if (eowM) {
        const wd = localNow.weekday;
        const delta = (5 - wd + 7) % 7; // upcoming Friday
        planDate = shiftIso(todayIso, delta);
        explicitDate = true;
        matchedPhrases.push(eowM[0]);
      } else if (eomM) {
        const lastDay = new Date(Date.UTC(localNow.year, localNow.month, 0)).getUTCDate();
        planDate = `${localNow.year}-${pad2(localNow.month)}-${pad2(lastDay)}`;
        explicitDate = true;
        matchedPhrases.push(eomM[0]);
      } else if (weekendM) {
        const wd = localNow.weekday;
        let delta = (6 - wd + 7) % 7;
        if (delta === 0) delta = 0;
        planDate = shiftIso(todayIso, delta);
        explicitDate = true;
        matchedPhrases.push(weekendM[0]);
      }
    }

    // 4d. Weekday names ("on thursday", "next mon", "every friday")
    if (!planDate) {
      const wdRx = /\b(?:(this|next|on|every)\s+)?(monday|mon|tuesday|tues|tue|wednesday|wed|thursday|thurs|thur|thu|friday|fri|saturday|sat|sunday|sun)\b/i;
      const wm = s.match(wdRx);
      if (wm) {
        const mod = (wm[1] || '').toLowerCase();
        const targetWd = WEEKDAY_TOKENS[wm[2].toLowerCase()];
        if (targetWd !== undefined) {
          const curWd = localNow.weekday;
          let delta = (targetWd - curWd + 7) % 7;
          if (mod === 'next' && delta === 0) delta = 7;
          else if (mod === 'next' && delta <= 2) delta += 7;
          else if (delta === 0 && !mod) delta = 7;
          planDate = shiftIso(todayIso, delta);
          explicitDate = true;
          if (mod === 'every') recur = 'weekly';
          matchedPhrases.push(wm[0]);
        }
      }
    }

    // 4e. "next week" / "this week"
    if (!planDate) {
      const nwM = s.match(/\bnext\s+week\b/i);
      const twM = !nwM ? s.match(/\bthis\s+week\b/i) : null;
      if (nwM) {
        const delta = ((1 - localNow.weekday + 7) % 7) || 7;
        planDate = shiftIso(todayIso, delta);
        explicitDate = true;
        matchedPhrases.push(nwM[0]);
      } else if (twM) {
        planDate = shiftIso(todayIso, 2);
        explicitDate = true;
        matchedPhrases.push(twM[0]);
      }
    }

    const effectiveDate = planDate || todayIso;
    const sched = extractPrayerTimesForIso(effectiveDate, opts.prayerTimesByIso);

    // 5. Prayer-relative window or day-part slot
    let daySlot = '';
    let prayerAnchor = '';
    let prayerTargetMs = 0;
    const prayerM = s.match(/\b(after|before|baad(?:\s+el)?)\s+(fajr|dohor|dhuhr|maghrib|maghreb)\b/i);
    const arPrayerM = !prayerM
      ? text.match(/(?:^|[\s,.;:!؟?!])((بعد|قبل)\s*(?:صلاة\s*)?(الفجر|الظهر|الضهر|المغرب)|(?:بعد)\s*(?:صلاة\s*)?(الصبح))(?=$|[\s,.;:!؟?!])/)
      : null;
    if (prayerM || arPrayerM) {
      let prep = '';
      let pId = 'dhuhr';
      if (prayerM) {
        prep = prayerM[1].toLowerCase();
        const pRaw = prayerM[2].toLowerCase();
        pId = pRaw === 'fajr' ? 'fajr' : pRaw.startsWith('maghr') ? 'maghrib' : 'dhuhr';
        matchedPhrases.push(prayerM[0]);
      } else {
        const arPrep = arPrayerM[2] || 'بعد';
        const arP = arPrayerM[3] || arPrayerM[4] || '';
        prep = arPrep === 'قبل' ? 'before' : 'after';
        pId = arP === 'الفجر' || arP === 'الصبح' ? 'fajr' : arP === 'المغرب' ? 'maghrib' : 'dhuhr';
        matchedPhrases.push(arPrayerM[1].trim());
      }
      const isBefore = prep === 'before';
      if (pId === 'fajr') {
        daySlot = 'morning';
        prayerAnchor = 'After Fajr';
        prayerTargetMs = getPrayerEpochMs(sched, 'fajr', 5, 0, effectiveDate, timeZone, nowMs) + 25 * 60000;
      } else if (pId === 'dhuhr' && isBefore) {
        daySlot = 'morning';
        prayerAnchor = 'Before Dohor';
        prayerTargetMs = getPrayerEpochMs(sched, 'dhuhr', 12, 0, effectiveDate, timeZone, nowMs) - 30 * 60000;
      } else if (pId === 'dhuhr') {
        daySlot = 'afternoon';
        prayerAnchor = 'After Dohor';
        prayerTargetMs = getPrayerEpochMs(sched, 'dhuhr', 12, 0, effectiveDate, timeZone, nowMs) + 25 * 60000;
      } else if (pId === 'maghrib' && isBefore) {
        daySlot = 'afternoon';
        prayerAnchor = 'Before Maghrib';
        prayerTargetMs = getPrayerEpochMs(sched, 'maghrib', 17, 15, effectiveDate, timeZone, nowMs) - 25 * 60000;
      } else {
        daySlot = 'evening';
        prayerAnchor = 'After Maghrib';
        prayerTargetMs = getPrayerEpochMs(sched, 'maghrib', 17, 15, effectiveDate, timeZone, nowMs) + 25 * 60000;
      }
    }

    if (!daySlot) {
      const mornM =
        s.match(/\b(?:this\s+)?(?:morning|soboh|matin|am)\b/i) ||
        text.match(/(?:^|[\s,.;:!؟?!])(الصبح|صباح[ااً])(?=$|[\s,.;:!؟?!])/);
      const aftM = !mornM
        ? s.match(/\b(?:this\s+)?(?:afternoon|midday|noon)\b/i) ||
          text.match(/(?:^|[\s,.;:!؟?!])(الظهر|الضهر|بعد\s+الظهر|بعد\s+الضهر)(?=$|[\s,.;:!؟?!])/)
        : null;
      const eveM = !mornM && !aftM
        ? s.match(/\b(?:tonight|this\s+evening|evening|night|el\s+layle|ce\s+soir)\b/i) ||
          text.match(/(?:^|[\s,.;:!؟?!])(المسا|المساء|الليلة|بالليل)(?=$|[\s,.;:!؟?!])/)
        : null;
      if (mornM) {
        daySlot = 'morning';
        const mTxt = (mornM[1] || mornM[0]).trim();
        if (!/^am$/i.test(mTxt)) matchedPhrases.push(mTxt);
      } else if (aftM) {
        daySlot = 'afternoon';
        matchedPhrases.push((aftM[1] || aftM[0]).trim());
      } else if (eveM) {
        daySlot = 'evening';
        matchedPhrases.push((eveM[1] || eveM[0]).trim());
      }
    }

    // 6. Explicit clock time overrides target timestamp + alarm
    let dueAt = 0;
    let hasAlarm = false;
    if (explicitClock) {
      let targetIso = effectiveDate;
      let targetMs = computeLocalTargetMs(targetIso, explicitClock.hr, explicitClock.mn, timeZone, nowMs);
      if (!explicitDate && targetMs <= nowMs) {
        targetIso = tomIso;
        targetMs = computeLocalTargetMs(targetIso, explicitClock.hr, explicitClock.mn, timeZone, nowMs);
        planDate = targetIso;
        explicitDate = true;
      }
      dueAt = targetMs;
      hasAlarm = true;
      if (!daySlot) {
        const clockSched = extractPrayerTimesForIso(targetIso, opts.prayerTimesByIso);
        daySlot = inferSlotFromHour(explicitClock.hr, explicitClock.mn, clockSched, targetIso, timeZone, nowMs);
      }
    } else if (prayerTargetMs > 0 && wantsAlarmWord) {
      dueAt = prayerTargetMs;
      hasAlarm = true;
    }

    const finalDate = planDate || todayIso;
    const explicitDaySlot = Boolean(daySlot);
    if (!daySlot) {
      if (finalDate === todayIso && localNow.hour >= 17) daySlot = 'evening';
      else if (finalDate === todayIso && localNow.hour >= 12) daySlot = 'afternoon';
      else daySlot = 'morning';
    }

    const horizon = horizonFromIsoDate(finalDate, todayIso);
    if (!dateLabel) {
      dateLabel = finalDate === todayIso ? 'Today' : finalDate === tomIso ? 'Tomorrow' : finalDate;
    }
    const slotTitle = daySlot === 'morning' ? 'Morning' : daySlot === 'afternoon' ? 'Afternoon' : 'Evening';

    return {
      planDate: finalDate,
      horizon,
      daySlot,
      explicitDaySlot,
      prayerAnchor,
      hasAlarm,
      dueAt,
      matureAt: 0,
      isHold: false,
      recur,
      explicitDate,
      label: prayerAnchor ? `${dateLabel} · ${prayerAnchor}` : `${dateLabel} · ${slotTitle}`,
      matchedPhrases
    };
  }

  function extractTokensForLearning(title) {
    return String(title || '')
      .toLowerCase()
      .replace(/[^a-z0-9\s]/g, ' ')
      .split(/\s+/)
      .filter((t) => t.length >= 3 && t.length <= 32 && !LEARN_STOPWORDS.has(t) && !/^\d+$/.test(t))
      .slice(0, 6);
  }

  function routeDomainAndPerson(segment, opts = {}) {
    const text = normalizeSpeechTranscript(segment).trim();
    const s = text.toLowerCase();
    const roster = Array.isArray(opts.teamRoster) ? opts.teamRoster : [];
    const learned = opts.learnedRouting && typeof opts.learnedRouting === 'object' ? opts.learnedRouting : null;

    // 1. Person / delegation detection (case-insensitive + Arabic staff aliases)
    let assigneeName = '';
    let assigneeId = '';
    let assigneeBu = '';
    let isDelegated = false;

    const mapAliasName = (rawCand) => {
      const clean = String(rawCand || '').trim();
      if (!clean) return '';
      if (ARABIC_STAFF_ALIASES[clean]) return ARABIC_STAFF_ALIASES[clean];
      return clean.charAt(0).toUpperCase() + clean.slice(1);
    };

    const atMatch = text.match(/@([A-Za-z][A-Za-z0-9_]{1,18})/);
    if (atMatch && atMatch[1]) {
      assigneeName = mapAliasName(atMatch[1]);
      isDelegated = true;
    } else {
      const delMatch = text.match(
        /\b(?:delegate\s+to|assign\s+to|tell|have|ask)\s+([A-Za-z]{3,18})(?=\s+(?:to|about|for|on|re|check|prepare|send|fix|inspect|verify|handle|complete|update|review|clean|call|pay)\b|\s|$)/i
      );
      const arDelMatch = !delMatch
        ? text.match(/(?:^|[\s,.;:!؟?!])(?:قول|قل|خلي|خلّي|خبر|خبّر|اطلب\s+من|اس[أا]ل|ابعث|ابعت)\s*(?:لـ?\s*|ل)?(كريم|جاد|علي|[A-Za-z]{3,18})(?=$|[\s,.;:!؟?!])/)
        : null;
      if (delMatch && delMatch[1]) {
        const lowerCand = delMatch[1].toLowerCase();
        if (!DELEGATE_STOP_NAMES.has(lowerCand)) {
          assigneeName = mapAliasName(lowerCand);
          isDelegated = true;
        }
      } else if (arDelMatch && arDelMatch[1]) {
        const lowerCand = arDelMatch[1].toLowerCase();
        if (!DELEGATE_STOP_NAMES.has(lowerCand)) {
          assigneeName = mapAliasName(arDelMatch[1]);
          isDelegated = true;
        }
      }
    }

    // Check against roster + known BHFIRMS staff if not matched yet
    const knownPeople = [...roster];
    for (const nm of DEFAULT_KNOWN_STAFF) {
      if (!knownPeople.some((m) => String(m?.name || '').toLowerCase() === nm.toLowerCase())) {
        knownPeople.push({ id: '', name: nm, bu: '' });
      }
    }
    const hasActionCueForPerson =
      /\b(check|prepare|send|fix|inspect|verify|handle|complete|follow\s*up|update|review|deliver)\b/i.test(s) ||
      /(?:^|[\s,.;:!؟?!])(?:يفحص|فحص|يشيك|شيك|شيّك|يتابع|تابع|يدفع|ادفع|يحضر|حضّر|حضر|يصلح|صلح)(?=$|[\s,.;:!؟?!])/.test(text);
    if (!assigneeName) {
      for (const m of knownPeople) {
        if (!m || !m.name) continue;
        const rx = new RegExp(`\\b${String(m.name).replace(/[.*+?^${}()|[\]\\]/g, '\\$&')}\\b`, 'i');
        if (rx.test(text)) {
          assigneeName = m.name;
          assigneeId = m.id || '';
          assigneeBu = m.bu || '';
          if (hasActionCueForPerson) {
            isDelegated = true;
          }
          break;
        }
      }
      if (!assigneeName) {
        for (const [arName, enName] of Object.entries(ARABIC_STAFF_ALIASES)) {
          const rxAr = new RegExp(`(?:^|[\\s,.;:!؟?!])(?:ل)?${arName}(?=$|[\\s,.;:!؟?!])`);
          if (rxAr.test(text)) {
            const matchedRoster = knownPeople.find((m) => String(m?.name || '').toLowerCase() === enName.toLowerCase());
            assigneeName = matchedRoster ? matchedRoster.name : enName;
            assigneeId = matchedRoster?.id || '';
            assigneeBu = matchedRoster?.bu || '';
            if (hasActionCueForPerson) {
              isDelegated = true;
            }
            break;
          }
        }
      }
    } else {
      const matchedRoster = knownPeople.find(
        (m) => String(m?.name || '').toLowerCase() === assigneeName.toLowerCase()
      );
      if (matchedRoster) {
        assigneeId = matchedRoster.id || '';
        assigneeName = matchedRoster.name;
        assigneeBu = matchedRoster.bu || '';
      }
    }

    // Social / personal check ("call mom", "dinner with parents") never becomes staff delegation
    if (!atMatch && FAMILY_WORDS_RX.test(s) && /\b(dinner|lunch|coffee|call|visit|meet|with\s+(?:mom|dad|parents|family|wife|kids))\b/i.test(s)) {
      isDelegated = false;
      assigneeName = '';
      assigneeId = '';
    }

    // 2. Business Unit entity matching
    let buId = assigneeBu || '';
    let buTag = '';
    for (const r of BU_ENTITY_RULES) {
      if (r.rx.test(text)) {
        buId = r.id;
        buTag = r.tag;
        break;
      }
    }
    if (!buTag && buId) {
      const foundBu = BU_ENTITY_RULES.find((b) => b.id === buId);
      if (foundBu) buTag = foundBu.tag;
    }

    // 3. App / Bank tag & Amount
    let appTag = '';
    for (const a of APP_RULES) {
      if (a.rx.test(text)) {
        appTag = a.label;
        break;
      }
    }
    let amount = 0;
    const amtK = text.match(/\$\s*([0-9]+(?:\.[0-9]+)?)\s*k\b/i);
    const amtPlainK =
      !amtK && /\b(pay|wire|hold|transfer|settle|whish|omt)\b/i.test(s)
        ? text.match(/\b([0-9]+(?:\.[0-9]+)?)\s*k\b/i)
        : null;
    const amtMatch =
      !amtK && !amtPlainK
        ? text.match(/\$\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/) ||
          text.match(/\b([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*(?:usd|dollars?|\$)\b/i) ||
          text.match(/([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)\s*(?:دولار|دولارات)/)
        : null;
    if (amtK && amtK[1]) {
      amount = Math.round((Number(amtK[1]) || 0) * 1000);
    } else if (amtPlainK && amtPlainK[1]) {
      amount = Math.round((Number(amtPlainK[1]) || 0) * 1000);
    } else if (amtMatch && amtMatch[1]) {
      amount = Number(amtMatch[1].replace(/,/g, '')) || 0;
    }

    // 4. Priority
    let priority = 'p3';
    if (/\b(p1|urgent|critical|asap|immediately|emergency)\b/i.test(s)) {
      priority = 'p1';
    } else if (/\b(p2|important|high\s+priority|must\s+do|priority)\b/i.test(s)) {
      priority = 'p2';
    }

    // 5. Learned Routing lookup (user-corrected memory)
    let learnedMatch = null;
    let learnedCat = '';
    if (learned && learned.tokens && typeof learned.tokens === 'object') {
      const toks = extractTokensForLearning(text);
      const catScores = {};
      const buScores = {};
      let bestWeight = 0;
      for (const tok of toks) {
        const rec = learned.tokens[tok];
        if (!rec || typeof rec !== 'object') continue;
        const w = Number(rec.weight || 1);
        const cw = Number(rec.catWeight !== undefined ? rec.catWeight : 0);
        if (rec.category && cw >= 2) {
          catScores[rec.category] = (catScores[rec.category] || 0) + cw;
        }
        if (rec.buId) buScores[rec.buId] = (buScores[rec.buId] || 0) + w;
        if (w > bestWeight) {
          bestWeight = w;
          learnedMatch = rec;
        }
      }
      if (Object.keys(catScores).length) {
        learnedCat = Object.entries(catScores).sort((a, b) => b[1] - a[1])[0][0];
      }
      if (!buId && Object.keys(buScores).length) {
        buId = Object.entries(buScores).sort((a, b) => b[1] - a[1])[0][0];
        const foundBu = BU_ENTITY_RULES.find((b) => b.id === buId);
        if (foundBu) buTag = foundBu.tag;
      }
      if (!assigneeName && learnedMatch && learnedMatch.assigneeName && Number(learnedMatch.weight || 0) >= 2) {
        assigneeName = learnedMatch.assigneeName;
        isDelegated = true;
      }
    }

    // 6. Category classification (explicit domain/money/intent signals first; learned category before weak work fallback)
    let category = '';
    if (
      !atMatch &&
      /\b(idea|concept|maybe build|brainstorm|feature idea|automation idea|side project|someday|what if|prototype|experiment|for later)\b/i.test(s)
    ) {
      category = 'ideas';
    } else if (
      !buId &&
      !atMatch &&
      /\b(want to|wanna|bucket list|try out|visit|travel|trip|watch|read|buy for myself|weekend|hobby|learn|explore|plan to do|things to do|padel)\b/i.test(s)
    ) {
      category = 'want_to_do';
    } else if (
      isDelegated ||
      /\b(talk to|call|text|message|follow\s*up|reach out|check in with|speak with|speak to|meet with|remind|reply to|contact)\b/i.test(s) ||
      /(?:^|[\s,.;:!؟?!])(?:اتصل|كلم|كلّم|احكي|راسل)(?=$|[\s,.;:!؟?!])/.test(text)
    ) {
      if (FAMILY_WORDS_RX.test(s) && !isDelegated) {
        category = 'family';
      } else {
        category = 'people';
      }
    } else if (
      /\b(didn'?t show|did not show|not showing|show up|showed up|on the app|in the app|certain app|pending transaction|verify|reconcile|cleared|reflected|refund)\b/i.test(s) ||
      (/\b(paid|sent|transferred)\b/i.test(s) && /\b(app|account|show|check|pending|yet|still|whish|omt)\b/i.test(s)) ||
      (/(?:^|[\s,.;:!؟?!])(?:ت[أا]كد|تحقق|شيك|شيّك)(?=$|[\s,.;:!؟?!])/.test(text) &&
        (/\b(app|whish|omt|bank)\b/i.test(s) || /(?:تطبيق|حساب|وصل)/.test(text)))
    ) {
      category = 'verify';
    } else if (
      /\b(ship|shipping|shipment|delivery|deliver|package|parcel|courier|tracking|dhl|aramex|fedex|cargo|container|arrival|arrive|ordered|order status|freight|transit)\b/i.test(s)
    ) {
      category = 'shipping';
    } else if (FAMILY_WORDS_RX.test(s)) {
      category = 'family';
    } else if (
      /\b(pay|payment|invoice|supplier|vendor|installment|transfer|settle|wire|deposit|cheque|hold payment|wait to pay)\b/i.test(s) ||
      /(?:^|[\s,.;:!؟?!])(?:ادفع|دفع|حول|حوّل|تحويل|سدد|سدّد|فاتورة|مورد|دفعة)(?=$|[\s,.;:!؟?!])/.test(text) ||
      amount > 0
    ) {
      category = 'payments';
    } else if (!atMatch && learnedCat) {
      category = learnedCat;
    } else if (buId) {
      category = 'work';
    } else {
      category = 'work';
    }

    const isTheoCandidate =
      buId === 'tech' &&
      /\b(fix|build|deploy|patch|debug|refactor|ship|gate|test|update|upgrade|add|create|implement|automate|check)\b/i.test(s);

    const learnedDaySlot =
      learnedMatch && Number(learnedMatch.weight || 0) >= 2 && ['morning', 'afternoon', 'evening'].includes(learnedMatch.daySlot)
        ? learnedMatch.daySlot
        : '';

    return {
      category,
      buId,
      buTag,
      appTag,
      amount,
      priority,
      isDelegated,
      assigneeId,
      assigneeName,
      isTheoCandidate,
      learnedDaySlot
    };
  }

  function formatAcronyms(title) {
    return String(title || '').replace(/\b([A-Za-z0-9]+)\b/g, (word) => {
      const mapped = ACRONYM_MAP[word.toLowerCase()];
      return mapped || word;
    });
  }

  function cleanPlanTitle(segment, extracted = {}) {
    let t = normalizeSpeechTranscript(segment).trim();
    if (!t) return '';

    // Strip leading @assignee or delegation verb (EN + Arabic)
    t = t.replace(/^@[A-Za-z0-9_]+\s*[:,-]?\s*/i, '');
    if (extracted.isDelegated && extracted.assigneeName) {
      const escName = extracted.assigneeName.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const arAliasEntry = Object.entries(ARABIC_STAFF_ALIASES).find(
        ([, en]) => en.toLowerCase() === extracted.assigneeName.toLowerCase()
      );
      const namePattern = arAliasEntry ? `(?:${escName}|${arAliasEntry[0]})` : escName;
      const delPrefixRx = new RegExp(
        `^(?:please\\s+)?(?:delegate\\s+to|assign\\s+to|tell|ask|have)\\s+${escName}\\s*(?:to|about|for|on|re)?\\s*`,
        'i'
      );
      const arDelPrefixRx = new RegExp(
        `^(?:قول|قل|خلي|خلّي|خبر|خبّر|اطلب\\s+من|اس[أا]ل|ابعث|ابعت)\\s*(?:لـ?\\s*|ل)?${namePattern}\\s*`
      );
      const strippedDel = t.replace(delPrefixRx, '').replace(arDelPrefixRx, '').trim();
      if (strippedDel.length >= 3) t = strippedDel;
    }

    // Strip conversational filler prefixes
    const fillerRx = /^(?:please\s+|remember\s+to\s+|don'?t\s+forget\s+to\s+|remind\s+me\s+to\s+|i\s+need\s+to\s+|we\s+need\s+to\s+|plan\s+to\s+|need\s+to\s+|gotta\s+|must\s+|ذكرني\s+|ذكّرني\s+)/i;
    const afterFiller = t.replace(fillerRx, '').trim();
    if (afterFiller.length >= 3) t = afterFiller;

    // Strip matched temporal / prayer phrases carefully if >= 4 chars remain
    const phrases = Array.isArray(extracted.matchedPhrases) ? extracted.matchedPhrases : [];
    for (const ph of phrases) {
      if (!ph || ph.length < 2) continue;
      const escPh = ph.replace(/[.*+?^${}()|[\]\\]/g, '\\$&');
      const cand = t
        .replace(new RegExp(`(?:^|\\s)${escPh}(?=\\s|$|[.,!?;؟])`, 'ig'), ' ')
        .replace(/\s{2,}/g, ' ')
        .replace(/^(?:on|at|by|for|in|to)\s+/i, '')
        .replace(/\s+(?:on|at|by|for|in|this|next)$/i, '')
        .trim();
      if (cand.length >= 4) t = cand;
    }

    t = t.replace(/\s{2,}/g, ' ').replace(/^[\s,.:;؟-]+|[\s,.:;؟-]+$/g, '').trim();
    if (!t) t = normalizeSpeechTranscript(segment).trim();
    t = formatAcronyms(t);
    return t.charAt(0).toUpperCase() + t.slice(1);
  }

  function estimateMinutes(title, checklist = [], isHold = false) {
    if (Array.isArray(checklist) && checklist.length >= 3) return 45;
    if (Array.isArray(checklist) && checklist.length > 0) return 30;
    const s = String(title || '').toLowerCase();
    if (isHold) return 5;
    if (/\b(call|text|whatsapp|ping|reply|confirm|verify|pay|wire|approve|sign)\b/.test(s)) return 10;
    if (/\b(audit|reconcile|prepare|review|build|deploy|inspect|soa|budget|plan)\b/.test(s)) return 45;
    return 20;
  }

  function assignSmartSchedule(item, context = {}) {
    const nowMs = Number(context.nowMs || Date.now());
    const timeZone = String(context.timeZone || 'Asia/Beirut');
    const shiftIso = typeof context.shiftIsoFn === 'function' ? context.shiftIsoFn : defaultShiftIso;
    const localNow = getLocalParts(nowMs, timeZone);
    const todayIso = localNow.iso;
    const tomIso = shiftIso(todayIso, 1);

    const out = { ...item };

    // Category default smart holds (only when user did NOT specify an explicit date/time)
    if (!out.explicitDate && !out.isHold && !out.hasAlarm) {
      if (out.category === 'verify') {
        out.matureAt = nowMs + 24 * 3600000;
        out.dueAt = out.matureAt;
        out.planDate = tomIso;
        out.horizon = 'tomorrow';
        out.hasAlarm = true;
        out.isHold = true;
        out.timingLabel = '24h Verify Wait';
      } else if (out.category === 'shipping') {
        out.matureAt = nowMs + 5 * 86400000;
        out.dueAt = out.matureAt;
        out.planDate = shiftIso(todayIso, 5);
        out.horizon = 'week';
        out.hasAlarm = true;
        out.isHold = true;
        out.timingLabel = '5d Shipping';
      } else if (
        out.category === 'payments' &&
        (Number(out.amount || 0) > 0 || /\bhold\b/i.test(String(out.raw || out.title || '')))
      ) {
        const amt = Number(out.amount || 0);
        const days = amt >= 15000 ? 10 : amt >= 5000 ? 7 : amt >= 1000 ? 4 : 2;
        out.matureAt = nowMs + days * 86400000;
        out.dueAt = out.matureAt;
        out.planDate = shiftIso(todayIso, days);
        out.horizon = 'week';
        out.hasAlarm = true;
        out.isHold = true;
        out.timingLabel = `${days}d Payment Hold`;
      }
    }

    const selDate =
      context.selectedPlanDate && /^\d{4}-\d{2}-\d{2}$/.test(String(context.selectedPlanDate))
        ? String(context.selectedPlanDate)
        : '';
    if (
      selDate &&
      selDate !== todayIso &&
      !out.explicitDate &&
      !out.isHold &&
      !out.hasAlarm &&
      out.category !== 'ideas' &&
      out.category !== 'want_to_do'
    ) {
      out.planDate = selDate;
      out.horizon = selDate <= todayIso ? 'today' : selDate === tomIso ? 'tomorrow' : 'week';
      out.explicitDate = true;
      out.timingLabel = `${selDate} · ${out.daySlot || 'morning'}`;
    }

    out.estMin = Number(out.estMin || estimateMinutes(out.title, out.checklist, out.isHold));

    const existing = Array.isArray(context.existingReminders) ? context.existingReminders : [];
    const todayActive = existing.filter(
      (r) => r && !r.completed && !r.deleted && (r.planDate === todayIso || (!r.planDate && r.horizon === 'today'))
    );
    const todayLoadMin = todayActive.reduce((sum, r) => sum + Number(r.estMin || 20), 0);

    // Only auto-defer when user did NOT specify an explicit date/time/wait and priority is normal
    let autoDeferredReason = '';
    if (
      !out.explicitDate &&
      !out.isHold &&
      !out.hasAlarm &&
      out.horizon === 'today' &&
      out.priority === 'p3' &&
      out.category !== 'ideas' &&
      out.category !== 'want_to_do'
    ) {
      if (localNow.hour >= 20) {
        out.planDate = tomIso;
        out.horizon = 'tomorrow';
        out.daySlot = 'morning';
        autoDeferredReason = 'After 20:00 · Tomorrow Morning';
      } else if (todayActive.length >= 5 || todayLoadMin >= 180) {
        out.planDate = tomIso;
        out.horizon = 'tomorrow';
        out.daySlot = 'morning';
        autoDeferredReason = `Today full (${todayActive.length} plans) · Tomorrow`;
      }
    }

    if (out.category === 'ideas' || out.category === 'want_to_do') {
      if (!out.explicitDate && !out.isHold) {
        out.planDate = '';
        out.horizon = 'backlog';
      }
    }

    out.autoDeferredReason = autoDeferredReason;
    return out;
  }

  function buildPlaybookSteps(item) {
    const cat = String(item?.category || 'work');
    const title = String(item?.title || 'Task').trim();
    let texts = [];
    if (cat === 'payments' || item?.amount > 0) {
      texts = [
        `Verify invoice / statement & amount${item?.amount ? ` ($${Number(item.amount).toLocaleString('en-US')})` : ''}`,
        'Confirm approval & beneficiary bank / Whish details',
        'Execute transfer and file receipt'
      ];
    } else if (cat === 'shipping') {
      texts = [
        'Confirm dispatch reference / waybill number',
        'Check customs / clearance status before arrival',
        'Verify physical delivery & condition on site'
      ];
    } else if (cat === 'verify') {
      texts = [
        'Check balance / transaction status on target app',
        'Capture confirmation reference or screenshot',
        'Reconcile entry or escalate support ticket if missing'
      ];
    } else if (item?.buId === 'manufacturing' || item?.buId === 'hospitality' || item?.buId === 'trading') {
      texts = [
        `Pull latest figures / site status for ${title.slice(0, 40)}`,
        'Resolve exceptions or assign site owner',
        'Verify closure and update ledger'
      ];
    } else if (cat === 'family') {
      texts = [
        'Confirm time & participants',
        'Handle logistics / prep',
        'Follow through on time'
      ];
    } else {
      texts = [
        `Clarify scope & key owner for ${title.slice(0, 40)}`,
        'Complete core execution step',
        'Verify result & close out'
      ];
    }
    return texts.map((text, idx) => ({
      id: `st_pb_${idx}`,
      text,
      done: false
    }));
  }

  function parseAndPlanText(rawText, context = {}) {
    const cleanRaw = String(rawText || '').trim();
    if (!cleanRaw) {
      return { items: [], summary: '', needsAiRefinement: false };
    }
    const segments = splitBrainDump(cleanRaw);
    const items = [];
    for (const seg of segments) {
      const route = routeDomainAndPerson(seg.raw, context);
      const timing = parseTemporalSignals(seg.raw, context);
      const title = cleanPlanTitle(seg.raw, {
        ...route,
        matchedPhrases: timing.matchedPhrases
      });
      const base = {
        raw: seg.raw,
        title: title || seg.raw,
        category: route.category,
        buId: route.buId,
        buTag: route.buTag,
        appTag: route.appTag,
        amount: route.amount,
        priority: route.priority,
        isDelegated: route.isDelegated,
        assigneeId: route.assigneeId,
        assigneeName: route.assigneeName,
        isTheoCandidate: route.isTheoCandidate,
        planDate: timing.planDate,
        horizon: timing.horizon,
        daySlot: timing.explicitDaySlot ? timing.daySlot : route.learnedDaySlot || timing.daySlot,
        prayerAnchor: timing.prayerAnchor || '',
        hasAlarm: timing.hasAlarm,
        dueAt: timing.dueAt,
        matureAt: timing.matureAt,
        isHold: timing.isHold,
        recur: timing.recur,
        explicitDate: timing.explicitDate,
        timingLabel: timing.label,
        checklist: Array.isArray(seg.checklist) ? seg.checklist : []
      };
      items.push(assignSmartSchedule(base, context));
    }

    // Determine whether fuzzy edge AI refinement is helpful (multi-clause goal with no steps yet)
    const words = cleanRaw.split(/\s+/).filter(Boolean).length;
    const isComplexGoal =
      items.length === 1 &&
      items[0].checklist.length === 0 &&
      words >= 9 &&
      /\b(set\s*up|launch|organize|prepare|plan|audit|roll\s*out|migrate|across|multiple|winter|q[1-4]|strategy|system)\b/i.test(cleanRaw);

    const summary =
      items.length === 1
        ? `${items[0].title} (${items[0].buTag || items[0].category} · ${items[0].timingLabel})`
        : `${items.length} plans ready: ${items.map((it) => it.title).slice(0, 3).join('; ')}`;

    return {
      items,
      summary,
      needsAiRefinement: Boolean(isComplexGoal)
    };
  }

  function learnFromUserCorrection(prevLearned, beforeItem, afterItem, nowMs = Date.now()) {
    const base =
      prevLearned && typeof prevLearned === 'object' && prevLearned.tokens
        ? { tokens: { ...prevLearned.tokens }, updatedAt: Number(prevLearned.updatedAt || 0) }
        : { tokens: {}, updatedAt: 0 };
    if (!afterItem || !afterItem.title) return base;

    const changedCat = !beforeItem || beforeItem.category !== afterItem.category;
    const changedBu = !beforeItem || (beforeItem.buId || '') !== (afterItem.buId || '');
    const changedPerson = !beforeItem || (beforeItem.assigneeName || '') !== (afterItem.assigneeName || '');
    const changedSlot = !beforeItem || (beforeItem.daySlot || '') !== (afterItem.daySlot || '');
    if (!changedCat && !changedBu && !changedPerson && !changedSlot) return base;

    const toks = extractTokensForLearning(afterItem.title);
    for (const tok of toks) {
      const prev = base.tokens[tok];
      const sameTarget =
        prev &&
        (!changedCat || prev.category === afterItem.category) &&
        (prev.buId || '') === (afterItem.buId || '') &&
        (prev.assigneeName || '') === (afterItem.assigneeName || '');
      const prevCatWeight = Number(prev?.catWeight || 0);
      const nextCat = changedCat ? (afterItem.category || 'work') : (prev?.category || '');
      const nextCatWeight = changedCat
        ? (prev && prev.category === afterItem.category ? Math.min(10, Math.max(1, prevCatWeight) + 1) : 2)
        : prevCatWeight;
      base.tokens[tok] = {
        category: nextCat,
        catWeight: nextCatWeight,
        buId: afterItem.buId || '',
        assigneeName: afterItem.assigneeName || '',
        daySlot: afterItem.daySlot || 'morning',
        weight: sameTarget ? Math.min(10, Number(prev.weight || 1) + 1) : 2,
        updatedAt: nowMs
      };
    }

    const keys = Object.keys(base.tokens);
    if (keys.length > 250) {
      keys.sort((a, b) => Number(base.tokens[b]?.updatedAt || 0) - Number(base.tokens[a]?.updatedAt || 0));
      for (const drop of keys.slice(250)) {
        delete base.tokens[drop];
      }
    }
    base.updatedAt = nowMs;
    return base;
  }

  function mergeLearnedRouting(prev, incoming, nowMs = Date.now()) {
    const pObj = prev && typeof prev === 'object' && !Array.isArray(prev) ? prev : {};
    const iObj = incoming && typeof incoming === 'object' && !Array.isArray(incoming) ? incoming : {};
    const pToks = pObj.tokens && typeof pObj.tokens === 'object' && !Array.isArray(pObj.tokens) ? pObj.tokens : {};
    const iToks = iObj.tokens && typeof iObj.tokens === 'object' && !Array.isArray(iObj.tokens) ? iObj.tokens : {};
    const merged = {};
    for (const src of [pToks, iToks]) {
      for (const [k, v] of Object.entries(src)) {
        const cleanK = String(k || '').trim().toLowerCase();
        if (!cleanK || cleanK.length > 40 || !v || typeof v !== 'object') continue;
        const cur = merged[cleanK];
        if (!cur || Number(v.updatedAt || 0) >= Number(cur.updatedAt || 0)) {
          merged[cleanK] = {
            category: String(v.category || '').slice(0, 32),
            catWeight: clamp(Number(v.catWeight !== undefined ? v.catWeight : 0) || 0, 0, 10),
            buId: String(v.buId || '').slice(0, 32),
            assigneeName: String(v.assigneeName || '').slice(0, 48),
            daySlot: ['morning', 'afternoon', 'evening'].includes(v.daySlot) ? v.daySlot : 'morning',
            weight: clamp(Number(v.weight || 1) || 1, 1, 10),
            updatedAt: Number(v.updatedAt || nowMs)
          };
        }
      }
    }
    const keys = Object.keys(merged);
    if (keys.length > 250) {
      keys.sort((a, b) => Number(merged[b].updatedAt || 0) - Number(merged[a].updatedAt || 0));
      for (const drop of keys.slice(250)) {
        delete merged[drop];
      }
    }
    return {
      tokens: merged,
      updatedAt: Math.max(Number(pObj.updatedAt || 0), Number(iObj.updatedAt || 0), nowMs)
    };
  }

  return {
    splitBrainDump,
    parseTemporalSignals,
    routeDomainAndPerson,
    cleanPlanTitle,
    assignSmartSchedule,
    parseAndPlanText,
    learnFromUserCorrection,
    mergeLearnedRouting,
    buildPlaybookSteps,
    getLocalParts,
    defaultShiftIso,
    horizonFromIsoDate,
    estimateMinutes,
    extractTokensForLearning
  };
});
