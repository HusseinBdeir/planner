/* ============================================================================
   PLANNER — ZERO-SCROLL EXECUTIVE RADAR, TASKS, DELEGATION, 100% SCORE & PRAYERS PWA
   ============================================================================ */
(() => {
  'use strict';

  const STORAGE_KEY = 'theo_command_state_v1';
  const LEGACY_LEDGER_KEY = 'theo_personal_ledger_v1';
  const PUSH_REG_KEY = 'theo_command_push_v1';
  const CLOUD_PUSH_DEVS_KEY = 'theo_cmd_cloud_push_devs_v1';
  const PRAYER_SCHED_KEY = 'theo_cmd_scheduled_prayers_v1';
  const PRAYER_ALERTED_KEY = 'theo_cmd_alerted_prayers_v1';
  const TASK_SCHED_KEY = 'theo_cmd_scheduled_tasks_v1';
  const TASK_ALERTED_KEY = 'theo_cmd_alerted_tasks_v1';
  const NOTIF_PREFS_KEY = 'theo_cmd_notif_prefs_v1';
  const NOTIF_INBOX_KEY = 'theo_cmd_notif_inbox_v1';
  const NOTIF_CHECKED_KEY = 'theo_cmd_notif_checked_v1';
  const PUSH_BANNER_DISMISSED_KEY = 'theo_cmd_push_banner_dismissed_v1';

  function isHeadlessQuarantine() {
    return Boolean(
      (typeof navigator !== 'undefined' && navigator.webdriver) ||
        (typeof window !== 'undefined' && window.__PLANNER_HEADLESS_TEST)
    );
  }

  const DEFAULT_NOTIF_PREFS = {
    enabled: true,
    prayers: true,
    tasks: true,
    timers: true,
    delegations: true,
    score: true,
    morningHour: 8,
    eveningMode: 'maghrib',
    eveningMaghribOffsetMin: 30,
    eveningHour: 21,
    chime: true,
    updatedAt: 0
  };

  const SHIA_METHODS = [
    {
      id: 'jafari_leva',
      label: "Ja'fari Standard (Qum / Najaf — Fajr 16°, Maghrib 4°)",
      short: "Ja'fari (16° / 4°)",
      fajrAngle: 16,
      maghribAngle: 4,
      dhuhrMin: 1
    },
    {
      id: 'jafari_lebanon',
      label: "Ja'fari Lebanon (High Shia Council — Fajr 18°, Maghrib 4°)",
      short: 'Lebanon Shia (18° / 4°)',
      fajrAngle: 18,
      maghribAngle: 4,
      dhuhrMin: 1
    },
    {
      id: 'jafari_tehran',
      label: 'Tehran Geophysics (Fajr 17.7°, Maghrib 4.5°)',
      short: 'Tehran (17.7° / 4.5°)',
      fajrAngle: 17.7,
      maghribAngle: 4.5,
      dhuhrMin: 1
    }
  ];

  const PRAYER_LOCATION_PRESETS = [
    { id: 'beirut', label: 'Beirut, Lebanon', short: '🇱🇧 Beirut', lat: 33.8938, lng: 35.5018, timeZone: 'Asia/Beirut' },
    { id: 'tyre', label: 'South Lebanon (Tyre)', short: '🇱🇧 South (Tyre)', lat: 33.2705, lng: 35.2038, timeZone: 'Asia/Beirut' },
    { id: 'nabatieh', label: 'Nabatieh, Lebanon', short: '🇱🇧 Nabatieh', lat: 33.3779, lng: 35.4836, timeZone: 'Asia/Beirut' },
    { id: 'najaf', label: 'Najaf, Iraq', short: '🇮🇶 Najaf', lat: 31.9959, lng: 44.3146, timeZone: 'Asia/Baghdad' },
    { id: 'karbala', label: 'Karbala, Iraq', short: '🇮🇶 Karbala', lat: 32.616, lng: 44.0249, timeZone: 'Asia/Baghdad' },
    { id: 'london', label: 'London, UK', short: '🇬🇧 London', lat: 51.5074, lng: -0.1278, timeZone: 'Europe/London' },
    { id: 'paris', label: 'Paris, France', short: '🇫🇷 Paris', lat: 48.8566, lng: 2.3522, timeZone: 'Europe/Paris' },
    { id: 'dubai', label: 'Dubai, UAE', short: '🇦🇪 Dubai', lat: 25.2048, lng: 55.2708, timeZone: 'Asia/Dubai' },
    { id: 'riyadh', label: 'Riyadh, Saudi Arabia', short: '🇸🇦 Riyadh', lat: 24.7136, lng: 46.6753, timeZone: 'Asia/Riyadh' },
    { id: 'antigua', label: "St. John's, Antigua", short: '🇦🇬 Antigua', lat: 17.1274, lng: -61.8468, timeZone: 'America/Antigua' }
  ];

  const DEFAULT_PRAYER_CONFIG = {
    enabled: true,
    method: 'jafari_leva',
    locationName: 'Beirut, Lebanon',
    lat: 33.8938,
    lng: 35.5018,
    timeZone: 'Asia/Beirut',
    autoGps: true,
    notifyFajr: true,
    notifyDhuhr: true,
    notifyMaghrib: true,
    preRemindMin: 0,
    fajrOffsetMin: 0,
    dhuhrOffsetMin: 0,
    maghribOffsetMin: 0,
    chime: true,
    updatedAt: 0
  };

  const VAPID_PUBLIC_B64 =
    'BKAC6gWORFSoi6Yf7XuS3voZnBgflXmG1GzW0K1pt4hcNoY7FNYPK-Jn-gAghKvphbSM_-ieA6U8w0E9yEgKB68';
  const VAPID_PRIVATE_JWK = {
    kty: 'EC',
    crv: 'P-256',
    x: 'oALqBY5EVKiLph_te5Le-hmcGB-VeYbUbNbQrWm3iFw',
    y: 'NoY7FNYPK-Jn-gAghKvphbSM_-ieA6U8w0E9yEgKB68',
    d: 'MS5ta1KAESpycusDW8d1NMaj3fxc_oNO_F0V23oh5aA',
    ext: true
  };

  const DAILY_DOS = [
    { id: 'wake', label: 'Waking up early', short: 'Wake', icon: '☀️', sub: 'Up on time & morning routine' },
    { id: 'work', label: 'Work', short: 'Work', icon: '💼', sub: 'Focused executive & ops output' },
    { id: 'skills', label: 'Skills', short: 'Skills', icon: '🧠', sub: 'Deliberate learning & craft' },
    { id: 'fitness', label: 'Fitness', short: 'Fit', icon: '💪', sub: 'Gym, calisthenics, football or padel' },
    { id: 'socializing', label: 'Socializing', short: 'Social', icon: '🤝', sub: 'Meaningful connection & presence' }
  ];

  const DAILY_DONTS = [
    { id: 'videogames', label: 'Video games', short: 'Games', icon: '🎮', sub: '10% held intact when avoided' },
    { id: 'series', label: 'Series', short: 'Series', icon: '📺', sub: '10% held intact when avoided' },
    { id: 'music', label: 'Music', short: 'Music', icon: '🎧', sub: '10% held intact when avoided' },
    { id: 'socialmedia', label: 'Social media', short: 'Social', icon: '📱', sub: '10% held intact when avoided' },
    { id: 'adult18', label: '18+ things', short: '18+', icon: '🔞', sub: '10% held intact when avoided' }
  ];

  const CLUSTER_SVGS = {
    people: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="6.5" cy="5.8" r="2.5"/><path d="M2 14.8c0-2.4 2-4.2 4.5-4.2s4.5 1.8 4.5 4.2"/><circle cx="12.8" cy="6.4" r="2"/><path d="M12.2 10.6c2 .3 3.6 1.7 3.6 3.8"/></svg>`,
    verify: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><circle cx="8" cy="8" r="5.2"/><path d="M12 12l3.8 3.8"/><path d="M5.8 8.1l1.5 1.5 3-3.1"/></svg>`,
    shipping: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M9 2.2L15.2 5.6v6.8L9 15.8 2.8 12.4V5.6L9 2.2z"/><path d="M2.8 5.6L9 9l6.2-3.4M9 9v6.8"/></svg>`,
    work: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2.2" y="5" width="13.6" height="10.2" rx="1.8"/><path d="M6.2 5V3.6A1.4 1.4 0 0 1 7.6 2.2h2.8a1.4 1.4 0 0 1 1.4 1.4V5M2.2 9.4h13.6"/></svg>`,
    payments: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><rect x="2" y="4" width="14" height="10" rx="1.8"/><path d="M2 7.6h14M5.5 11.2h2.5"/></svg>`,
    family: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M2.5 8.2L9 2.8l6.5 5.4"/><path d="M4.2 6.8v8.2h9.6V6.8"/><path d="M7.4 15v-4.2h3.2V15"/></svg>`,
    want_to_do: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><polygon points="9 2.2 11.1 6.5 15.8 7.2 12.4 10.5 13.2 15.2 9 13 4.8 15.2 5.6 10.5 2.2 7.2 6.9 6.5 9 2.2"/></svg>`,
    ideas: `<svg viewBox="0 0 18 18" fill="none" stroke="currentColor" stroke-width="1.65" stroke-linecap="round" stroke-linejoin="round"><path d="M6.5 13.2h5M7.2 15.5h3.6"/><path d="M5.6 10.6A5 5 0 1 1 12.4 10.6c-.6.6-1 1.3-1.1 2.1H6.7c-.1-.8-.5-1.5-1.1-2.1z"/></svg>`
  };

  const CLUSTERS = [
    {
      id: 'people',
      label: 'People & Follow-Ups',
      shortLabel: 'People',
      icon: '🗣️',
      svg: CLUSTER_SVGS.people,
      sub: 'Calls, check-ins & delegated follow-ups',
      templates: ['@Ali Follow up on site status tomorrow', 'Call accountant re monthly closing']
    },
    {
      id: 'verify',
      label: 'Verify / App Sync',
      shortLabel: 'Verify / App',
      icon: '🔍',
      svg: CLUSTER_SVGS.verify,
      sub: 'Paid & waiting to show up on app / bank',
      templates: ['Verify Whish / bank transfer cleared in 24h', 'Check Meta Ads balance reflected']
    },
    {
      id: 'shipping',
      label: 'Shipping & Orders',
      shortLabel: 'Shipping',
      icon: '📦',
      svg: CLUSTER_SVGS.shipping,
      sub: 'Packages, spare parts & arrival timers',
      templates: ['Track Shacman spare parts shipment in 5 days', 'Confirm WTC plant part delivery']
    },
    {
      id: 'work',
      label: 'Work & BUs',
      shortLabel: 'Work',
      icon: '💼',
      svg: CLUSTER_SVGS.work,
      sub: 'Resorts, WTC, Korri, Real Estate, Ins, Holding',
      templates: ['Review WTC daily batch & tonnage report', 'Audit Resort SOA journal entries']
    },
    {
      id: 'payments',
      label: 'Payments & Holds',
      shortLabel: 'Payments',
      icon: '💸',
      svg: CLUSTER_SVGS.payments,
      sub: 'Wait-to-pay cooling-off holds & wires',
      templates: ['Hold supplier wire $2,500 for 4d cooling-off', 'Schedule monthly rent / lease settlement']
    },
    {
      id: 'family',
      label: 'Family & Home',
      shortLabel: 'Family',
      icon: '👨‍👩‍👧',
      svg: CLUSTER_SVGS.family,
      sub: 'Family plans, parents & home errands',
      templates: ['Dinner with parents tonight 20:00', 'Check home maintenance & utilities']
    },
    {
      id: 'want_to_do',
      label: 'Want To Do',
      shortLabel: 'Want to Do',
      icon: '🌟',
      svg: CLUSTER_SVGS.want_to_do,
      sub: 'Personal plans, places & weekend list',
      templates: ['Book padel court for weekend', 'Plan weekend coastal drive']
    },
    {
      id: 'ideas',
      label: 'Ideas for Later',
      shortLabel: 'Ideas',
      icon: '💡',
      svg: CLUSTER_SVGS.ideas,
      sub: 'Product concepts & future automations',
      templates: ['Automation concept: WhatsApp daily plant brief', 'New ISABI dashboard module idea']
    }
  ];

  const BHFIRMS_BUS = [
    { id: 'hospitality', label: 'Hospitality (Resorts)', short: 'Resorts', sub: 'Blanca · La Una · Palms · Voile · Platinum' },
    { id: 'manufacturing', label: 'Manufacturing (WTC / BBC / Lions)', short: 'WTC · Mfg', sub: 'Concrete · Quarry · Transport' },
    { id: 'trading', label: 'Trading (Korri / Shacman)', short: 'Korri · Trading', sub: 'Heavy Trucks · Parts · Workshop' },
    { id: 'realestate_ins', label: 'Real Estate & Insurance', short: 'RE · Ins', sub: 'Properties · Brokerage · Policies' },
    { id: 'holding', label: 'Holding & Finance', short: 'Holding', sub: 'Bdeir Holding · SOA · Tax & Audit' },
    { id: 'tech', label: 'Platform & Tech (THEO)', short: 'Tech', sub: 'ISABI Systems · PWAs · Automations' }
  ];

  const PRIORITY_LEVELS = [
    { id: 'p1', label: 'P1 · Critical' },
    { id: 'p2', label: 'P2 · High' },
    { id: 'p3', label: 'P3 · Normal' }
  ];

  const DEFAULT_TEAM_ROSTER = [];

  const PURGED_DEMO_IDS = [
    'tm_rami',
    'tm_nadine',
    'tm_jad',
    'tm_karim',
    'tm_maya',
    'rem_1792434196959_1u79',
    'rem_1792434196958_ar52',
    'rem_1792434196957_72fe',
    'rem_1792434196957_ynbs',
    'rem_1792434196955_f5yu',
    'rem_1792434196955_0h5v',
    'rem_1792434196954_908z',
    'rem_1792434196947_4xuc',
    'rem_1792434196946_xlrd',
    'rem_1792434196946_1scv'
  ];

  const PURGED_DEMO_TITLES = new Set([
    'idea for later: automated whatsapp daily briefing',
    'want to play padel in batroun this weekend',
    'family dinner with mom tonight',
    'hold wtc supplier wire $6,500',
    'review q4 bhfirms insurance renewal schedule',
    'shipping time for shacman brake pads order in 5 days',
    "paid $120 on whish for electricity and it didn't show up on the app",
    'check korri shacman customs clearance documents',
    'reconcile blanca resort october soa journal',
    'inspect wtc filter press cloths and send pressure reading tomorrow'
  ]);

  const cfg = window.THEO_CLOUD_CFG || {};
  const BRIDGE_PORT = cfg.port || 4318;

  /* ============================================================================
     EDGE STORE & DEVICE PAIRING (v32)
     The store lives on the THEO Edge relay Worker. No key ships in this public page: each owner device is paired
     once (6-digit code from THEO on the PC, or automatically when THEO Remote is already paired in this browser)
     and keeps a store key derived from the edge access key. Staff task links never need a key.
     ============================================================================ */
  const PAIR_STORE_KEY = 'theo_cmd_store_key_v1';
  const THEO_REMOTE_PREFS_KEY = 'theo_remote_prefs_v1';
  const CF_PLANNER_MIGRATE_URL = 'https://planner.husseinbdeir.workers.dev/';
  const PLANNER_MIGRATE_META_KEY = 'theo_cmd_migrated_from_v1';
  const PLANNER_THEME_KEY = 'theo_cmd_theme_v2';
  const PLANNER_MIGRATE_ALLOWLIST = new Set([
    PAIR_STORE_KEY,
    STORAGE_KEY,
    NOTIF_PREFS_KEY,
    NOTIF_INBOX_KEY,
    NOTIF_CHECKED_KEY,
    PLANNER_THEME_KEY,
    PUSH_BANNER_DISMISSED_KEY
  ]);

  function sha256HexSync(text) {
    const K = [
      0x428a2f98, 0x71374491, 0xb5c0fbcf, 0xe9b5dba5, 0x3956c25b, 0x59f111f1, 0x923f82a4, 0xab1c5ed5,
      0xd807aa98, 0x12835b01, 0x243185be, 0x550c7dc3, 0x72be5d74, 0x80deb1fe, 0x9bdc06a7, 0xc19bf174,
      0xe49b69c1, 0xefbe4786, 0x0fc19dc6, 0x240ca1cc, 0x2de92c6f, 0x4a7484aa, 0x5cb0a9dc, 0x76f988da,
      0x983e5152, 0xa831c66d, 0xb00327c8, 0xbf597fc7, 0xc6e00bf3, 0xd5a79147, 0x06ca6351, 0x14292967,
      0x27b70a85, 0x2e1b2138, 0x4d2c6dfc, 0x53380d13, 0x650a7354, 0x766a0abb, 0x81c2c92e, 0x92722c85,
      0xa2bfe8a1, 0xa81a664b, 0xc24b8b70, 0xc76c51a3, 0xd192e819, 0xd6990624, 0xf40e3585, 0x106aa070,
      0x19a4c116, 0x1e376c08, 0x2748774c, 0x34b0bcb5, 0x391c0cb3, 0x4ed8aa4a, 0x5b9cca4f, 0x682e6ff3,
      0x748f82ee, 0x78a5636f, 0x84c87814, 0x8cc70208, 0x90befffa, 0xa4506ceb, 0xbef9a3f7, 0xc67178f2
    ];
    const H = [
      0x6a09e667, 0xbb67ae85, 0x3c6ef372, 0xa54ff53a, 0x510e527f, 0x9b05688c, 0x1f83d9ab, 0x5be0cd19
    ];
    const rotr = (x, n) => (x >>> n) | (x << (32 - n));
    const bytes = new TextEncoder().encode(String(text));
    const len = bytes.length;
    const padded = new Uint8Array(((len + 9 + 63) >> 6) << 6);
    padded.set(bytes);
    padded[len] = 0x80;
    const view = new DataView(padded.buffer);
    view.setUint32(padded.length - 8, Math.floor((len * 8) / 0x100000000), false);
    view.setUint32(padded.length - 4, (len * 8) >>> 0, false);
    const w = new Uint32Array(64);
    for (let off = 0; off < padded.length; off += 64) {
      for (let i = 0; i < 16; i++) w[i] = view.getUint32(off + i * 4, false);
      for (let i = 16; i < 64; i++) {
        const s0 = rotr(w[i - 15], 7) ^ rotr(w[i - 15], 18) ^ (w[i - 15] >>> 3);
        const s1 = rotr(w[i - 2], 17) ^ rotr(w[i - 2], 19) ^ (w[i - 2] >>> 10);
        w[i] = (w[i - 16] + s0 + w[i - 7] + s1) >>> 0;
      }
      let [a, b, c, d, e, f, g, h] = H;
      for (let i = 0; i < 64; i++) {
        const t1 = (h + (rotr(e, 6) ^ rotr(e, 11) ^ rotr(e, 25)) + ((e & f) ^ (~e & g)) + K[i] + w[i]) >>> 0;
        const t2 = ((rotr(a, 2) ^ rotr(a, 13) ^ rotr(a, 22)) + ((a & b) ^ (a & c) ^ (b & c))) >>> 0;
        h = g;
        g = f;
        f = e;
        e = (d + t1) >>> 0;
        d = c;
        c = b;
        b = a;
        a = (t1 + t2) >>> 0;
      }
      H[0] = (H[0] + a) >>> 0;
      H[1] = (H[1] + b) >>> 0;
      H[2] = (H[2] + c) >>> 0;
      H[3] = (H[3] + d) >>> 0;
      H[4] = (H[4] + e) >>> 0;
      H[5] = (H[5] + f) >>> 0;
      H[6] = (H[6] + g) >>> 0;
      H[7] = (H[7] + h) >>> 0;
    }
    return H.map((x) => x.toString(16).padStart(8, '0')).join('');
  }

  function normalizeEdgeHttpBase(rawUrl) {
    const base = String(rawUrl || '')
      .trim()
      .replace(/^wss:\/\//i, 'https://')
      .replace(/^ws:\/\//i, 'http://')
      .replace(/[?#].*$/, '')
      .replace(/\/+$/, '')
      .replace(/\/ws$/i, '')
      .replace(/\/+$/, '');
    return /^https:\/\/[^\s]+$/i.test(base) ? base : '';
  }

  const EDGE_HTTP_BASE =
    normalizeEdgeHttpBase(cfg.edgeRelayUrl) || 'https://theo-edge-relay.husseinbdeir.workers.dev';
  const CLOUD_URL = `${EDGE_HTTP_BASE}/store`;

  function isStoreKeyShape(v) {
    return (
      typeof v === 'string' &&
      (/^[a-f0-9]{64}$/.test(v) || /^bt1\.(?:planner|theo)\.\d+\.\d+\.\d+\.[a-f0-9]{64}$/i.test(v))
    );
  }

  function deriveStoreKeyFromEdgeKey(edgeKey) {
    const clean = String(edgeKey || '').trim();
    if (/^bt1\.(?:planner|theo)\.\d+\.\d+\.\d+\.[a-f0-9]{64}$/i.test(clean)) return clean;
    return clean.length >= 32 ? sha256HexSync(`theo-edge-v1:${clean}`) : '';
  }

  let lastPlannerRevokeToastAt = 0;
  function handlePlannerAuthRevoked(reason = '') {
    const hadKey = isStoreKeyShape(CLOUD_KEY);
    try {
      localStorage.removeItem(PAIR_STORE_KEY);
    } catch {}
    CLOUD_KEY = '';
    // The signed-out owner's storage (ledger, drafts, close choices, focus timer, apply receipt, journal) moves
    // into that owner's vault and returns only when the same owner signs in again. If it cannot be moved safely
    // it stays where it is, nothing is shown or saved, and a different sign-in is refused until it can.
    if (plEnsureLiveOwner('unpaired').ok) plResetOwnerMemory();
    else plBlockOwner();
    state.ecDraft = null;
    plRetireDeviceDelivery().catch(() => {});
    updatePairBannerState();
    if (typeof renderAll === 'function') renderAll();
    const now = Date.now();
    if (hadKey || now - lastPlannerRevokeToastAt > 3000) {
      lastPlannerRevokeToastAt = now;
      if (typeof showToast === 'function') {
        showToast(reason || 'Browser session revoked — verify with Authenticator to reconnect.');
      }
    }
  }

  async function maybeHandlePlannerHttp401(res) {
    if (!res || res.status !== 401) return false;
    const d = await res.clone().json().catch(() => ({}));
    if (d?.code === 'browser_trust_revoked' || String(CLOUD_KEY || '').startsWith('bt1.')) {
      handlePlannerAuthRevoked('Browser session revoked — verify with Authenticator to reconnect.');
      return true;
    }
    return false;
  }

  function loadPairedStoreKey() {
    try {
      const saved = localStorage.getItem(PAIR_STORE_KEY) || '';
      if (isStoreKeyShape(saved)) return saved;
    } catch {}
    return '';
  }

  let CLOUD_KEY = loadPairedStoreKey();

  function hasPairedStoreKey() {
    if (!isStoreKeyShape(CLOUD_KEY) && !plOwnerBlocked) {
      const refreshed = loadPairedStoreKey();
      if (isStoreKeyShape(refreshed)) {
        // Signed in elsewhere (another tab): live storage moves to that owner first, or the key is not used.
        const switched = plEnsureLiveOwner(plOwnerTagFor(refreshed));
        if (!switched.ok) return false;
        CLOUD_KEY = refreshed;
        if (switched.switched) setTimeout(plReloadOwner, 0);
        updatePairBannerState();
      }
    }
    return isStoreKeyShape(CLOUD_KEY);
  }

  function decodePairBundleEdgeKey(bundle) {
    try {
      const b64 = String(bundle || '').replace(/-/g, '+').replace(/_/g, '/');
      const pad = b64.length % 4 === 0 ? '' : '===='.slice(b64.length % 4);
      const obj = JSON.parse(atob(b64 + pad));
      return String(obj?.e || obj?.edgeAccessKey || '').trim();
    } catch {
      return '';
    }
  }

  function setPlannerGateError(msg = '') {
    const errEl = document.getElementById('planner-gate-error');
    if (!errEl) return;
    if (msg) {
      errEl.textContent = msg;
      errEl.hidden = false;
    } else {
      errEl.textContent = '';
      errEl.hidden = true;
    }
  }

  function consumePlannerAuthLaunchCode(triggerClaim = false) {
    try {
      const hash = String(location.hash || '');
      const m = hash.match(/(?:^#|&)auth_code=(\d{6})(?:&|$)/i);
      if (!m) return '';
      const stripped = hash
        .replace(/^#/, '')
        .split('&')
        .filter((part) => part && !/^auth_code=/i.test(part) && !/^auth_email=/i.test(part))
        .join('&');
      history.replaceState(null, '', location.pathname + (location.search || '') + (stripped ? `#${stripped}` : ''));
      const code = m[1];
      if (triggerClaim && !isStoreKeyShape(CLOUD_KEY)) {
        const inp = document.getElementById('planner-gate-code-input');
        if (inp) inp.value = code;
        claimPlannerPairCode(code).then((ok) => {
          if (!ok) return;
          updatePairBannerState();
          showToast('✓ Device paired');
          syncAll().catch(() => {});
          renderAll();
        }).catch(() => {});
      }
      return code;
    } catch {
      return '';
    }
  }

  let pairClaimInFlight = false;
  async function claimPlannerPairCode(rawCode) {
    if (pairClaimInFlight) return false;
    const digits = String(rawCode || '').replace(/\D+/g, '');
    if (digits.length !== 6) {
      const msg = 'Enter your 6-digit Authenticator code for Planner.';
      setPlannerGateError(msg);
      showToast(msg);
      return false;
    }
    if (isHeadlessQuarantine() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) return false;
    pairClaimInFlight = true;
    setPlannerGateError('');
    let timer = null;
    try {
      const ctrl = new AbortController();
      timer = setTimeout(() => ctrl.abort(), 15000);
      const res = await fetch(`${EDGE_HTTP_BASE}/pair/totp-claim`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app: 'planner', code: digits, strictTotp: true }),
        signal: ctrl.signal
      });
      const data = await res.json().catch(() => ({}));
      if (!res.ok || !data?.ok || (!data?.storeKey && !data?.bundle)) {
        const msg = data?.error || 'Invalid or expired 6-digit code';
        setPlannerGateError(msg);
        showToast(msg);
        return false;
      }
      const ok = await finishPlannerPairPayload(data, ctrl.signal);
      if (ok) setPlannerGateError('');
      return ok;
    } catch {
      const msg = 'Could not reach the THEO relay. Check your connection.';
      setPlannerGateError(msg);
      showToast(msg);
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      pairClaimInFlight = false;
    }
  }

  async function finishPlannerPairPayload(data, signal = undefined) {
    const derived = isStoreKeyShape(data?.storeKey)
      ? String(data.storeKey).trim()
      : deriveStoreKeyFromEdgeKey(decodePairBundleEdgeKey(data?.bundle));
    if (!isStoreKeyShape(derived)) {
      const msg = 'That code carried no Planner key. Re-enroll Authenticator in THEO.';
      setPlannerGateError(msg);
      showToast(msg);
      return false;
    }
    const probe = await fetch(CLOUD_URL, {
      method: 'POST',
      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
      body: JSON.stringify({ key: derived, op: 'patch', ackOnly: true, patch: {} }),
      signal
    });
    if (!probe.ok) {
      const msg = 'The store did not accept this pairing. Generate a new code.';
      setPlannerGateError(msg);
      showToast(msg);
      return false;
    }
    // One transaction: the sign-in key is saved first (full storage refuses before anything moves), then live
    // storage moves to this owner (another owner's data goes to its vault). If that move is not safe, the key is
    // taken back, so no owner's data is ever left live while signed out or under the wrong sign-in.
    const fullMsg = 'Storage on this device is full or unavailable, so Planner cannot keep the previous sign-in separate. Free up space and try again.';
    let prevKey = '';
    try {
      prevKey = localStorage.getItem(PAIR_STORE_KEY) || '';
      localStorage.setItem(PAIR_STORE_KEY, derived);
    } catch {
      setPlannerGateError(fullMsg);
      showToast(fullMsg);
      return false;
    }
    const switched = plEnsureLiveOwner(plOwnerTagFor(derived));
    if (!switched.ok) {
      try {
        if (isStoreKeyShape(prevKey)) localStorage.setItem(PAIR_STORE_KEY, prevKey);
        else localStorage.removeItem(PAIR_STORE_KEY);
      } catch {
        try {
          localStorage.removeItem(PAIR_STORE_KEY);
        } catch {}
      }
      setPlannerGateError(fullMsg);
      showToast(fullMsg);
      return false;
    }
    stopPlannerPushPair();
    CLOUD_KEY = derived;
    plReloadOwner();
    updatePairBannerState();
    return true;
  }

  let activePlannerPushPair = null;

  function renderPlannerPushPairBox() {
    for (const boxId of ['planner-pair-push-box', 'planner-gate-push-box']) {
      const box = document.getElementById(boxId);
      if (!box) continue;
      if (!activePlannerPushPair) {
        box.hidden = true;
        box.innerHTML = '';
        continue;
      }
      const remSec = Math.max(0, Math.ceil((activePlannerPushPair.expiresAt - Date.now()) / 1000));
      box.hidden = false;
      box.innerHTML = `
        <span class="planner-pair-push-num tabular">${esc(activePlannerPushPair.matchNumber)}</span>
        <span class="planner-pair-push-meta">Tap <strong>${esc(activePlannerPushPair.matchNumber)}</strong> in Authenticator · ${remSec}s</span>
        <button type="button" class="planner-pair-paste-btn" data-planner-push-cancel="1">Cancel</button>
      `;
      box.querySelector('[data-planner-push-cancel]')?.addEventListener('click', () => stopPlannerPushPair());
    }
  }

  function stopPlannerPushPair() {
    if (activePlannerPushPair) {
      if (activePlannerPushPair.pollTimer) clearTimeout(activePlannerPushPair.pollTimer);
      if (activePlannerPushPair.tickTimer) clearInterval(activePlannerPushPair.tickTimer);
    }
    activePlannerPushPair = null;
    renderPlannerPushPairBox();
  }

  async function startPlannerPushPair() {
    if (isHeadlessQuarantine() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) return false;
    stopPlannerPushPair();
    setPlannerGateError('');
    const btns = ['btn-pair-push', 'planner-gate-push-btn']
      .map((id) => document.getElementById(id))
      .filter(Boolean);
    for (const b of btns) b.disabled = true;
    try {
      const res = await fetch(`${EDGE_HTTP_BASE}/pair/push-start`, {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({ app: 'planner' })
      });
      const data = await res.json().catch(() => ({}));
      if (res.status === 404 || data?.noPushDevice) {
        for (const b of btns) b.hidden = true;
        const msg = data?.error || 'Enable Push in Authenticator Settings or enter a 6-digit code.';
        setPlannerGateError(msg);
        showToast(msg);
        return false;
      }
      if (!res.ok || !data?.ok || !data?.challengeId) {
        const msg = data?.error || 'Could not start phone approval';
        setPlannerGateError(msg);
        showToast(msg);
        return false;
      }
      const sess = {
        challengeId: String(data.challengeId),
        claimSecret: String(data.claimSecret || ''),
        matchNumber: String(data.matchNumber || ''),
        expiresAt: Number(data.expiresAt || Date.now() + 60000),
        pollTimer: null,
        tickTimer: null
      };
      activePlannerPushPair = sess;
      renderPlannerPushPairBox();
      sess.tickTimer = setInterval(() => {
        if (activePlannerPushPair !== sess) return;
        renderPlannerPushPairBox();
        if (Date.now() >= sess.expiresAt) {
          stopPlannerPushPair();
          setPlannerGateError('Phone approval timed out.');
          showToast('Phone approval timed out');
        }
      }, 1000);
      const pollOnce = async () => {
        if (activePlannerPushPair !== sess) return;
        try {
          const pr = await fetch(`${EDGE_HTTP_BASE}/pair/push-poll`, {
            method: 'POST',
            headers: { 'Content-Type': 'application/json' },
            body: JSON.stringify({ app: 'planner', challengeId: sess.challengeId, claimSecret: sess.claimSecret })
          });
          const pj = await pr.json().catch(() => ({}));
          if (activePlannerPushPair !== sess) return;
          if (pj?.status === 'approved' && (pj?.storeKey || pj?.bundle)) {
            stopPlannerPushPair();
            const paired = await finishPlannerPairPayload(pj);
            if (paired) {
              updatePairBannerState();
              showToast('Device paired');
              setTimeout(() => location.reload(), 700);
            }
            return;
          }
          if (pj?.status === 'denied' || pj?.status === 'expired' || pj?.status === 'claimed') {
            stopPlannerPushPair();
            const msg = pj.status === 'denied' ? 'Approval denied on phone.' : 'Phone approval expired.';
            setPlannerGateError(msg);
            showToast(msg);
            return;
          }
        } catch {}
        if (activePlannerPushPair === sess && Date.now() < sess.expiresAt) {
          sess.pollTimer = setTimeout(pollOnce, 1500);
        }
      };
      sess.pollTimer = setTimeout(pollOnce, 1500);
      return true;
    } catch {
      const msg = 'Could not reach the THEO relay.';
      setPlannerGateError(msg);
      showToast(msg);
      return false;
    } finally {
      for (const b of btns) b.disabled = false;
    }
  }

  function applyPlannerGateTouchMode(gate) {
    const inp = gate?.querySelector?.('#planner-gate-code-input');
    if (!inp) return;
    const isAuto = isHeadlessQuarantine();
    const isTouch = !isAuto && (
      window.matchMedia?.('(pointer: coarse)')?.matches ||
      (Number(navigator.maxTouchPoints || 0) > 0 && window.innerWidth <= 1024)
    );
    if (isTouch) {
      inp.inputMode = 'none';
      inp.setAttribute('inputmode', 'none');
      inp.readOnly = true;
    } else {
      inp.inputMode = 'numeric';
      inp.setAttribute('inputmode', 'numeric');
      inp.readOnly = false;
    }
  }

  function syncPlannerAuthViewport() {
    const root = document.documentElement;
    const gate = document.getElementById('planner-auth-gate');
    const gateOpen = Boolean(gate && !gate.hidden && root.classList.contains('auth-unpaired-boot'));
    const vv = window.visualViewport;
    if (!gateOpen || !vv) {
      root.classList.remove('auth-kb-open');
      root.style.removeProperty('--auth-vv-h');
      root.style.removeProperty('--auth-vv-top');
      return;
    }
    const kbOpen = (window.innerHeight - vv.height) > 100;
    root.classList.toggle('auth-kb-open', kbOpen);
    if (kbOpen) {
      root.style.setProperty('--auth-vv-h', `${Math.max(240, Math.round(vv.height))}px`);
      root.style.setProperty('--auth-vv-top', `${Math.max(0, Math.round(vv.offsetTop || 0))}px`);
    } else {
      root.style.removeProperty('--auth-vv-h');
      root.style.removeProperty('--auth-vv-top');
    }
  }

  function updatePairBannerState() {
    const sp = new URLSearchParams(location.search || '');
    const isStaff = Boolean(sp.get('task') && sp.get('token'));
    const paired = isStoreKeyShape(CLOUD_KEY);
    const gate = document.getElementById('planner-auth-gate');
    const banner = document.getElementById('planner-pair-banner');
    document.documentElement.classList.toggle('auth-unpaired-boot', !isStaff && !paired);
    if (gate) {
      gate.hidden = isStaff || paired;
      applyPlannerGateTouchMode(gate);
    }
    syncPlannerAuthViewport();
    if (banner) banner.hidden = paired;
  }

  function isPlannerOldGithubOrigin() {
    try {
      return typeof location !== 'undefined' && location.hostname === 'husseinbdeir.github.io';
    } catch {
      return false;
    }
  }

  function getPlannerMigrationMeta() {
    try {
      const parsed = JSON.parse(localStorage.getItem(PLANNER_MIGRATE_META_KEY) || 'null');
      return parsed && typeof parsed === 'object' && !Array.isArray(parsed) ? parsed : null;
    } catch {
      return null;
    }
  }

  function savePlannerMigrationMeta(meta) {
    try {
      if (!meta) localStorage.removeItem(PLANNER_MIGRATE_META_KEY);
      else localStorage.setItem(PLANNER_MIGRATE_META_KEY, JSON.stringify(meta));
    } catch {}
  }

  function parsePlannerHashMigrationSync() {
    if (typeof window === 'undefined' || typeof location === 'undefined') return null;
    const h = String(location.hash || '');
    if (!h.startsWith('#migrate=')) return null;
    const rawToken = h.slice(9);
    try {
      if (window.history && window.history.replaceState) {
        window.history.replaceState(null, '', location.pathname + location.search);
      } else {
        location.hash = '';
      }
    } catch {}
    if (isPlannerOldGithubOrigin()) return null;
    if (!rawToken || rawToken.length > 262144) return { ok: false, reason: 'size' };
    let parsed = null;
    try {
      const bytes = b64UrlToU8(rawToken);
      parsed = JSON.parse(new TextDecoder().decode(bytes));
    } catch {
      return { ok: false, reason: 'parse' };
    }
    if (
      !parsed ||
      typeof parsed !== 'object' ||
      Array.isArray(parsed) ||
      parsed.v !== 1 ||
      parsed.app !== 'planner' ||
      !parsed.kv ||
      typeof parsed.kv !== 'object' ||
      Array.isArray(parsed.kv)
    ) {
      return { ok: false, reason: 'schema' };
    }
    return { ok: true, payload: parsed };
  }

  function applyPlannerHashMigration(migRes) {
    if (!migRes || !migRes.ok || !migRes.payload) return { ok: false, reason: migRes?.reason || 'invalid' };
    const kv = migRes.payload.kv;
    let existingPairKey = '';
    try {
      existingPairKey = localStorage.getItem(PAIR_STORE_KEY) || '';
    } catch {}
    if (isStoreKeyShape(existingPairKey) && kv[PAIR_STORE_KEY] !== existingPairKey) {
      return { ok: false, reason: 'key-mismatch' };
    }
    const importedKeys = [];
    for (const [k, v] of Object.entries(kv)) {
      if (
        typeof k !== 'string' ||
        k === '__proto__' ||
        k === 'constructor' ||
        k === 'prototype' ||
        !PLANNER_MIGRATE_ALLOWLIST.has(k)
      ) {
        continue;
      }
      if (v === undefined || v === null) continue;
      if (k === PAIR_STORE_KEY) {
        if (typeof v === 'string' && isStoreKeyShape(v) && !isStoreKeyShape(existingPairKey)) {
          try {
            localStorage.setItem(PAIR_STORE_KEY, v);
          } catch {}
          CLOUD_KEY = v;
          existingPairKey = v;
          importedKeys.push(k);
        }
      } else if (k === PLANNER_THEME_KEY) {
        if (v === 'light' || v === 'dark') {
          try {
            localStorage.setItem(PLANNER_THEME_KEY, v);
          } catch {}
          state.theme = v;
          importedKeys.push(k);
        }
      } else if (k === PUSH_BANNER_DISMISSED_KEY) {
        if (v === '1') {
          try {
            localStorage.setItem(PUSH_BANNER_DISMISSED_KEY, '1');
          } catch {}
          state.pushBannerDismissed = true;
          importedKeys.push(k);
        }
      } else if (k === NOTIF_PREFS_KEY) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          state.notifPrefs = normalizeNotifPrefs(v);
          try {
            localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(state.notifPrefs));
          } catch {}
          importedKeys.push(k);
        }
      } else if (k === NOTIF_CHECKED_KEY) {
        if (Array.isArray(v)) {
          const merged = new Set([
            ...(state.checkedNotifKeys || []),
            ...v.filter((x) => typeof x === 'string' && x.length > 0 && x.length <= 160)
          ]);
          state.checkedNotifKeys = Array.from(merged).slice(-250);
          saveNotificationInboxState();
          importedKeys.push(k);
        }
      } else if (k === NOTIF_INBOX_KEY) {
        if (Array.isArray(v)) {
          const safeItems = v
            .filter((x) => x && typeof x === 'object' && !Array.isArray(x) && (x.id || x.tag))
            .slice(0, 60)
            .map((x) => ({
              id: String(x.id || x.tag).slice(0, 160),
              tag: String(x.tag || x.id).slice(0, 160),
              title: String(x.title || 'Planner').slice(0, 200),
              body: String(x.body || '').slice(0, 500),
              tab: String(x.tab || 'planning').slice(0, 32),
              taskId: String(x.taskId || '').slice(0, 80),
              openPrayer: Boolean(x.openPrayer),
              url: './',
              ts: Number(x.ts || Date.now()),
              checked: Boolean(x.checked)
            }));
          const existingMap = new Map((state.notifications || []).map((x) => [x.id || x.tag, x]));
          for (const item of safeItems) {
            if (!existingMap.has(item.id)) existingMap.set(item.id, item);
          }
          state.notifications = Array.from(existingMap.values()).slice(0, 60);
          saveNotificationInboxState();
          importedKeys.push(k);
        }
      } else if (k === STORAGE_KEY) {
        if (v && typeof v === 'object' && !Array.isArray(v)) {
          mergeIncomingLedger(v, false);
          saveLocalState();
          importedKeys.push(k);
        }
      }
    }
    const oldPushDeviceId =
      typeof migRes.payload.oldPushDeviceId === 'string'
        ? migRes.payload.oldPushDeviceId.replace(/[^a-zA-Z0-9_-]/g, '').slice(0, 80)
        : '';
    savePlannerMigrationMeta({
      oldPushDeviceId,
      pushRetired: !oldPushDeviceId,
      needsPushPrompt: true,
      importedCount: importedKeys.length,
      migratedAt: Date.now()
    });
    return { ok: true, oldPushDeviceId, importedKeys };
  }

  async function buildPlannerMigrationUrl() {
    saveLocalState();
    try {
      await Promise.race([
        syncAll().catch(() => {}),
        new Promise((r) => setTimeout(r, 2500))
      ]);
    } catch {}
    const kv = {};
    try {
      const pairKey = localStorage.getItem(PAIR_STORE_KEY) || '';
      if (isStoreKeyShape(pairKey)) kv[PAIR_STORE_KEY] = pairKey;
    } catch {}
    try {
      const themeVal = localStorage.getItem(PLANNER_THEME_KEY);
      if (themeVal === 'light' || themeVal === 'dark') kv[PLANNER_THEME_KEY] = themeVal;
    } catch {}
    try {
      if (localStorage.getItem(PUSH_BANNER_DISMISSED_KEY) === '1') {
        kv[PUSH_BANNER_DISMISSED_KEY] = '1';
      }
    } catch {}
    for (const [k, fallbackObj] of [
      [NOTIF_PREFS_KEY, null],
      [NOTIF_CHECKED_KEY, null],
      [NOTIF_INBOX_KEY, null],
      [STORAGE_KEY, null]
    ]) {
      try {
        const raw = localStorage.getItem(k);
        if (raw) {
          const val = JSON.parse(raw);
          if (val !== null && val !== undefined) kv[k] = val;
        } else if (fallbackObj) {
          kv[k] = fallbackObj;
        }
      } catch {}
    }
    const oldSub = normalizePushSubEntry(getSavedPushSub());
    const oldPushDeviceId = oldSub ? computeCmdDeviceId(oldSub.endpoint) : '';
    const encodeObj = (obj) =>
      u8ToB64Url(new TextEncoder().encode(JSON.stringify(obj)));
    const payload = { v: 1, app: 'planner', oldPushDeviceId, ts: Date.now(), kv };
    let encoded = encodeObj(payload);
    if (encoded.length > 180000) {
      delete kv[NOTIF_INBOX_KEY];
      encoded = encodeObj(payload);
    }
    if (encoded.length > 180000) {
      delete kv[NOTIF_CHECKED_KEY];
      encoded = encodeObj(payload);
    }
    if (encoded.length > 240000 && kv[PAIR_STORE_KEY]) {
      delete kv[STORAGE_KEY];
      encoded = encodeObj(payload);
    }
    return `${CF_PLANNER_MIGRATE_URL}#migrate=${encoded}`;
  }

  function updateMigrationBannerState() {
    const banner = document.getElementById('planner-migrate-banner');
    const copy = document.getElementById('planner-migrate-copy');
    const btn = document.getElementById('btn-planner-migrate');
    const dismissBtn = document.getElementById('btn-planner-migrate-dismiss');
    if (!banner || !copy || !btn) return;
    if (isPlannerOldGithubOrigin()) {
      banner.hidden = false;
      copy.innerHTML = '<strong>Planner moved</strong> to planner.husseinbdeir.workers.dev';
      btn.textContent = 'Move Now';
      if (dismissBtn) dismissBtn.hidden = true;
      return;
    }
    const meta = getPlannerMigrationMeta();
    const pushOn = isThisDevicePushEnabled();
    if (meta && meta.needsPushPrompt) {
      banner.hidden = false;
      copy.innerHTML = pushOn
        ? '<strong>Moved to Cloudflare</strong> — old GitHub push slot retired'
        : '<strong>Moved to Cloudflare</strong> — tap to re-enable Push alerts here';
      btn.textContent = pushOn ? 'Done' : 'Enable Push';
      if (dismissBtn) dismissBtn.hidden = false;
      return;
    }
    banner.hidden = true;
  }

  function todayIso() {
    const d = new Date();
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function randomToken(len = 16) {
    const arr = new Uint8Array(len);
    crypto.getRandomValues(arr);
    return Array.from(arr, (b) => b.toString(16).padStart(2, '0')).join('');
  }

  function esc(s) {
    return String(s ?? '')
      .replace(/&/g, '&amp;')
      .replace(/</g, '&lt;')
      .replace(/>/g, '&gt;')
      .replace(/"/g, '&quot;');
  }

  function fmtInt(n) {
    const v = Number(n || 0);
    return Number.isFinite(v) ? v.toLocaleString('en-US', { maximumFractionDigits: 0 }) : '0';
  }

  function fmtDurationShort(mins) {
    const m = Math.max(0, Math.round(Number(mins || 0)));
    if (!m) return '0m';
    if (m < 60) return `${m}m`;
    const h = Math.floor(m / 60);
    const rem = m % 60;
    return rem > 0 ? `${h}h ${rem}m` : `${h}h`;
  }

  function normalizePlanningMode(mode) {
    const m = String(mode || '').trim().toLowerCase();
    if (!m || m === 'radar' || m === 'day') return 'day';
    if (m === 'horizon' || m === 'week') return 'week';
    if (m === 'bus' || m === 'clusters' || m === 'subtopics' || m === 'domains') return 'domains';
    if (m === 'completed') return 'completed';
    return 'day';
  }

  function createEmptyDraft() {
    return {
      text: '',
      waitChoice: 'auto',
      whenSelect: 'auto',
      whenOverride: '',
      horizon: 'auto',
      priority: '',
      clusterOverride: '',
      buOverride: '',
      daySlotOverride: '',
      estMinOverride: 0,
      keepTodayOverride: false,
      customGroup: '',
      assigneeId: '',
      assigneeName: '',
      assigneeBu: '',
      notes: '',
      checklistRaw: '',
      recur: 'none',
      voiceTranscript: '',
      scanNotes: '',
      scanMeta: null,
      excludedMultiIdx: {},
      decomposedItems: null,
      decomposedForText: '',
      personPick: null // { key, choice } for an uncertain owner: 'unassigned', a member id or '__new__'
    };
  }

  const state = {
    theme: localStorage.getItem('theo_cmd_theme_v2') === 'dark' ? 'dark' : 'light',
    activeTab: 'planning', // 'planning' | 'tasks' | 'delegated' | 'score' | 'prayers'
    planningMode: 'day', // 'day' | 'week' | 'domains' | 'completed'
    selectedPlanDate: '', // '' or 'YYYY-MM-DD'
    scoreDate: todayIso(),
    boardFilter: 'all',
    boardGroupBy: 'cluster',
    taskFilter: 'all',
    timerFilter: 'all',
    delegatedViewMode: 'followups', // 'followups' | 'pipeline' | 'people' | 'list' | 'completed'
    tkFilters: { cat: '', unit: '', pri: '', recur: '', date: '' },
    tkQuery: '',
    dlShare: null,
    dlDigest: null,
    delegatedBuFilter: 'all',
    delegatedStatusFilter: 'all',
    showInlineNewPerson: false,
    fastDelPersonId: '',
    expandedRowId: '',
    clusterPickerRowId: '',
    activeInlineClusterId: '',
    activeInlineSlotId: '',
    lastBulkTriageUndo: null,
    earlierDeferredVisit: false, // session only: "Leave for later" never changes a record
    plReview: null,
    plPreview: null,
    plMove: null,
    plWeekOffset: 0,
    plOpenDrawer: '',
    plDoneQuery: '',
    plOpenDomains: {},
    plLiveNotice: null,
    wbDraft: null,
    openClusterSheetId: '',
    openTaskWorkbenchId: '',
    openSheetKind: '', // '' | 'cluster' | 'roster' | 'notifications' | 'workbench' | 'new_plan' | 'text_setup'
    newPlanForm: null,
    ingestTokens: [],
    mintedIngestToken: '',
    ingestBusy: false,
    textShortcutDrawerOpen: false,
    aiDecomposeBusy: false,
    voiceRecording: false,
    voiceTranscribing: false,
    voiceStartedAt: 0,
    sheetOpenedWithUnreadIds: [],
    recentlyCompletedUntil: {},
    completedSectionOpen: false,
    pushBannerDismissed: localStorage.getItem(PUSH_BANNER_DISMISSED_KEY) === '1',
    rosterSheetOpts: {
      pickForDraft: false,
      existingTaskId: '',
      showAddForm: false,
      manageMode: false,
      editMemberId: '',
      submitAction: 'assign'
    },
    bridgeOrigin: '',
    syncMode: 'cloud',
    reminders: [],
    deletedIds: [],
    dailyScores: {},
    teamRoster: [...DEFAULT_TEAM_ROSTER],
    prayerConfig: { ...DEFAULT_PRAYER_CONFIG },
    notifPrefs: { ...DEFAULT_NOTIF_PREFS },
    learnedRouting: { tokens: {}, updatedAt: 0 },
    notifications: [],
    checkedNotifKeys: [],
    cloudPushDevices: [],
    delegatedCloudMap: {},
    updatedAt: 0,
    draft: createEmptyDraft()
  };

  /* ============================================================================
     LOCAL PERSISTENCE & LEGACY MIGRATION
     ============================================================================ */
  function normalizeDayScoreRecord(rec, iso = '') {
    if (!rec || typeof rec !== 'object') {
      return { date: iso, dos: {}, donts: {}, updatedAt: 0 };
    }
    const rawDos = rec.dos && typeof rec.dos === 'object' ? rec.dos : {};
    const rawDonts = rec.donts && typeof rec.donts === 'object' ? rec.donts : {};

    const normDo = (v) => (v === 'full' || v === 'half' ? v : 'none');
    const normDontCmd = (v) => {
      if (v === 'slip' || v === 'broken') return 'slip';
      if (v === 'half') return 'half';
      return 'intact';
    };
    const toTheoDont = (cmdVal) =>
      cmdVal === 'slip' ? 'broken' : cmdVal === 'half' ? 'half' : 'clean';

    const socialVal = normDo(
      rawDos.socializing && rawDos.socializing !== 'none' ? rawDos.socializing : rawDos.social
    );
    const dos = {
      ...rawDos,
      wake: normDo(rawDos.wake),
      work: normDo(rawDos.work),
      skills: normDo(rawDos.skills),
      fitness: normDo(rawDos.fitness),
      social: socialVal,
      socializing: socialVal
    };

    const gamesCmd = normDontCmd(
      rawDonts.videogames && rawDonts.videogames !== 'intact' && rawDonts.videogames !== 'clean'
        ? rawDonts.videogames
        : rawDonts.games || rawDonts.videogames
    );
    const seriesCmd = normDontCmd(rawDonts.series);
    const musicCmd = normDontCmd(rawDonts.music);
    const socialmediaCmd = normDontCmd(rawDonts.socialmedia);
    const adultCmd = normDontCmd(
      rawDonts.adult18 && rawDonts.adult18 !== 'intact' && rawDonts.adult18 !== 'clean'
        ? rawDonts.adult18
        : rawDonts.nsfw || rawDonts.adult18
    );

    const donts = {
      ...rawDonts,
      videogames: gamesCmd,
      games: toTheoDont(gamesCmd),
      series: seriesCmd,
      music: musicCmd,
      socialmedia: socialmediaCmd,
      adult18: adultCmd,
      nsfw: toTheoDont(adultCmd)
    };

    return {
      ...rec,
      date: rec.date || iso,
      dos,
      donts,
      closedAt: Number(rec.closedAt || 0),
      updatedAt: Number(rec.updatedAt || 0)
    };
  }

  function normalizeChecklistArray(rawList) {
    if (!Array.isArray(rawList)) return [];
    return rawList
      .map((st, idx) => {
        if (!st) return null;
        if (typeof st === 'string') {
          const txt = st.trim();
          return txt ? { id: `st_${idx}_${txt.slice(0, 8).replace(/\W/g, '')}`, text: txt, done: false } : null;
        }
        const txt = String(st.text || st.title || '').trim();
        if (!txt) return null;
        return {
          id: String(st.id || `st_${idx}`),
          text: txt,
          done: Boolean(st.done || st.completed)
        };
      })
      .filter(Boolean);
  }

  function parseChecklistStepsFromText(rawStr) {
    if (!rawStr || typeof rawStr !== 'string') return [];
    return rawStr
      .split(/[\n|;]+/)
      .map((s) => s.replace(/^[-*•☐✓\d.)\s]+/, '').trim())
      .filter(Boolean)
      .map((text, idx) => ({
        id: `st_${Date.now().toString(36)}_${idx}`,
        text,
        done: false
      }));
  }

  function normalizeReminderItem(rem) {
    if (!rem || typeof rem !== 'object') return rem;
    const completed = Boolean(rem.completed || rem.status === 'done');
    const subTag =
      rem.subTag ||
      rem.subGroup ||
      rem.customGroup ||
      (rem.assigneeName ? `@${rem.assigneeName}` : '');
    const planDate =
      typeof rem.planDate === 'string' && /^\d{4}-\d{2}-\d{2}$/.test(rem.planDate)
        ? rem.planDate
        : '';
    const hasAlarm = Boolean(rem.hasAlarm);
    const isParkedIdea =
      (rem.category === 'ideas' || rem.category === 'want_to_do') &&
      !planDate &&
      !hasAlarm &&
      !rem.matureAt &&
      rem.kind !== 'wait' &&
      rem.horizon !== 'today' &&
      rem.horizon !== 'tomorrow';
    const rawPri = String(rem.priority || '').toLowerCase();
    const priority = rawPri === 'p1' || rawPri === 'p2' || rawPri === 'p3' ? rawPri : 'p3';
    const rawHor = String(rem.horizon || '').toLowerCase();
    const horizon = ['today', 'tomorrow', 'week', 'backlog'].includes(rawHor) ? rawHor : '';
    const checklist = normalizeChecklistArray(rem.checklist);
    let daySlot = ['morning', 'afternoon', 'evening'].includes(rem.daySlot) ? rem.daySlot : '';
    if (!daySlot && Number(rem.dueAt || 0) > 0) {
      const hr = new Date(Number(rem.dueAt)).getHours();
      daySlot = hr < 12 ? 'morning' : hr < 18 ? 'afternoon' : 'evening';
    }
    if (!daySlot) {
      daySlot = rem.category === 'family' || rem.category === 'want_to_do' ? 'evening' : 'morning';
    }
    const rawEst = Number(rem.estMin || 0);
    const hasEst = Number.isFinite(rawEst) && rawEst > 0;
    const estMin = hasEst ? Math.max(5, Math.min(240, Math.round(rawEst))) : 20;
    // A defaulted 20 is marked unknown so planning asks for a length instead of relying on it.
    const estSource = rem.estSource || (hasEst ? undefined : 'unknown');
    return {
      ...rem,
      ...(estSource ? { estSource } : {}),
      completed,
      status: completed ? 'done' : 'open',
      priority,
      horizon,
      planDate,
      daySlot,
      estMin,
      isFocusOutcome: Boolean(rem.isFocusOutcome),
      hasAlarm,
      notes: String(rem.notes || '').trim(),
      checklist,
      subTag,
      subGroup: rem.subGroup || subTag,
      kind: isParkedIdea ? 'parked' : rem.kind || 'task',
      dueAt: isParkedIdea ? 0 : Number(rem.dueAt || 0),
      matureAt: Number(rem.matureAt || 0),
      recur: isParkedIdea ? 'none' : rem.recur || 'none'
    };
  }

  function normalizePrayerConfig(raw) {
    const base = { ...DEFAULT_PRAYER_CONFIG };
    if (!raw || typeof raw !== 'object') return base;
    const lat = Number(raw.lat);
    const lng = Number(raw.lng);
    return {
      enabled: raw.enabled !== false,
      method: SHIA_METHODS.some((m) => m.id === raw.method) ? raw.method : 'jafari_leva',
      locationName: String(raw.locationName || base.locationName).trim() || base.locationName,
      lat: Number.isFinite(lat) && lat >= -66 && lat <= 66 ? lat : base.lat,
      lng: Number.isFinite(lng) && lng >= -180 && lng <= 180 ? lng : base.lng,
      timeZone: String(raw.timeZone || base.timeZone).trim() || base.timeZone,
      autoGps: raw.autoGps !== false,
      notifyFajr: raw.notifyFajr !== false,
      notifyDhuhr: raw.notifyDhuhr !== false,
      notifyMaghrib: raw.notifyMaghrib !== false,
      preRemindMin: [0, 5, 10, 15, 20].includes(Number(raw.preRemindMin))
        ? Number(raw.preRemindMin)
        : 0,
      fajrOffsetMin: Math.max(-20, Math.min(20, Math.round(Number(raw.fajrOffsetMin || 0)))),
      dhuhrOffsetMin: Math.max(-20, Math.min(20, Math.round(Number(raw.dhuhrOffsetMin || 0)))),
      maghribOffsetMin: Math.max(-20, Math.min(20, Math.round(Number(raw.maghribOffsetMin || 0)))),
      chime: raw.chime !== false,
      updatedAt: Number(raw.updatedAt || 0)
    };
  }

  function normalizeNotifPrefs(raw) {
    const base = { ...DEFAULT_NOTIF_PREFS };
    if (!raw || typeof raw !== 'object') return base;
    return {
      enabled: raw.enabled !== false,
      prayers: raw.prayers !== false,
      tasks: raw.tasks !== false,
      timers: raw.timers !== false,
      delegations: raw.delegations !== false,
      score: raw.score !== false,
      morningHour: Number.isFinite(Number(raw.morningHour))
        ? Math.max(5, Math.min(12, Math.round(Number(raw.morningHour))))
        : 8,
      eveningMode: raw.eveningMode === 'fixed' ? 'fixed' : 'maghrib',
      eveningMaghribOffsetMin: Number.isFinite(Number(raw.eveningMaghribOffsetMin))
        ? Math.max(0, Math.min(120, Math.round(Number(raw.eveningMaghribOffsetMin))))
        : 30,
      eveningHour: Number.isFinite(Number(raw.eveningHour))
        ? Math.max(17, Math.min(23, Math.round(Number(raw.eveningHour))))
        : 21,
      chime: raw.chime !== false,
      updatedAt: Number(raw.updatedAt || 0)
    };
  }

  function loadLocalState(skipSave = false) {
    // Blocked sign-in change: live storage still holds the previous owner's data and is never read into view.
    if (plOwnerBlocked) return;
    try {
      const savedPrefs = JSON.parse(localStorage.getItem(NOTIF_PREFS_KEY) || 'null');
      if (savedPrefs && typeof savedPrefs === 'object') {
        state.notifPrefs = normalizeNotifPrefs(savedPrefs);
      }
    } catch {}
    try {
      const savedDevs = JSON.parse(localStorage.getItem(CLOUD_PUSH_DEVS_KEY) || 'null');
      if (Array.isArray(savedDevs)) {
        state.cloudPushDevices = savedDevs;
      }
    } catch {}
    try {
      const savedChecked = JSON.parse(localStorage.getItem(NOTIF_CHECKED_KEY) || 'null');
      if (Array.isArray(savedChecked)) {
        state.checkedNotifKeys = savedChecked.filter(Boolean).slice(-250);
      }
    } catch {}
    try {
      const savedInbox = JSON.parse(localStorage.getItem(NOTIF_INBOX_KEY) || 'null');
      if (Array.isArray(savedInbox)) {
        const checkedSet = new Set(state.checkedNotifKeys);
        state.notifications = savedInbox
          .filter((x) => x && typeof x === 'object' && (x.id || x.tag))
          .map((x) => ({
            ...x,
            checked: Boolean(x.checked || checkedSet.has(x.id) || (x.tag && checkedSet.has(x.tag)))
          }))
          .slice(0, 60);
      }
    } catch {}
    try {
      const prevMerging = syncMergingIncoming;
      syncMergingIncoming = true;
      try {
        const raw = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
        if (raw && typeof raw === 'object') {
          mergeIncomingLedger(raw, false, skipSave);
        }
        // Also merge any items saved in theo_personal_ledger_v1 on same origin (removed on quota error in saveLocalState)
        const legacy = JSON.parse(localStorage.getItem(LEGACY_LEDGER_KEY) || 'null');
        if (legacy && typeof legacy === 'object') {
          mergeIncomingLedger(legacy, false, skipSave);
        }
      } finally {
        syncMergingIncoming = prevMerging;
      }
    } catch {}
  }

  // Sync pill truth: a local write marks unsynced changes until a sync round trip succeeds.
  var syncWriteGen = 0;
  var syncAckGen = 0;
  var syncMergingIncoming = false;

  // The pill reflects the sync journal (Saved here, Syncing, Synced, Needs review); see plRenderSyncStatus.
  function setSyncPill() {
    plRenderSyncStatus();
  }

  function saveLocalState() {
    // While a sign-in change is blocked, live storage still holds the previous owner's data: never write over it.
    if (plOwnerBlocked) return;
    if (!syncMergingIncoming) syncWriteGen += 1;
    state.updatedAt = Date.now();
    for (const [iso, rec] of Object.entries(state.dailyScores)) {
      state.dailyScores[iso] = normalizeDayScoreRecord(rec, iso);
    }
    state.prayerConfig = normalizePrayerConfig(state.prayerConfig);
    state.notifPrefs = normalizeNotifPrefs(state.notifPrefs);
    try {
      localStorage.setItem(NOTIF_PREFS_KEY, JSON.stringify(state.notifPrefs));
    } catch {}
    const payload = JSON.stringify({
      reminders: state.reminders,
      deletedIds: state.deletedIds.slice(-400),
      dailyScores: state.dailyScores,
      teamRoster: state.teamRoster,
      prayerConfig: state.prayerConfig,
      notifPrefs: state.notifPrefs,
      learnedRouting: state.learnedRouting || { tokens: {}, updatedAt: 0 },
      updatedAt: state.updatedAt
    });
    try {
      localStorage.setItem(STORAGE_KEY, payload);
      plStorageError = false;
    } catch {
      plStorageError = true; // shown as Not saved; never as Saved here or Synced
    }
    try {
      localStorage.setItem(LEGACY_LEDGER_KEY, payload);
    } catch {
      try {
        localStorage.removeItem(LEGACY_LEDGER_KEY);
      } catch {}
    }
    // A local change is recorded against the last confirmed base; merges from the relay are not local changes.
    if (!syncMergingIncoming) plJournalRecord();
    else plRenderSyncStatus();
  }

  function mergeIncomingLedger(incoming, renderAfter = true, skipSave = false) {
    if (!incoming || typeof incoming !== 'object') return false;
    let changed = false;

    const delSet = new Set([...(state.deletedIds || []), ...PURGED_DEMO_IDS]);
    if (Array.isArray(incoming.deletedIds)) {
      for (const dId of incoming.deletedIds) {
        if (dId && !delSet.has(dId)) {
          delSet.add(dId);
          changed = true;
        }
      }
    }

    const isDemoRem = (r) => {
      if (!r || !r.id) return false;
      if (delSet.has(r.id)) return true;
      const t = String(r.title || '').trim().toLowerCase();
      return PURGED_DEMO_TITLES.has(t);
    };

    for (const r of state.reminders) {
      if (r && r.id && (r.deleted || isDemoRem(r)) && !delSet.has(r.id)) {
        delSet.add(r.id);
        changed = true;
      }
    }
    if (Array.isArray(incoming.reminders)) {
      for (const r of incoming.reminders) {
        if (r && r.id && (r.deleted || isDemoRem(r)) && !delSet.has(r.id)) {
          delSet.add(r.id);
          changed = true;
        }
      }
    }

    const beforeCount = state.reminders.length;
    state.reminders = state.reminders
      .filter((r) => r && r.id && !r.deleted && !delSet.has(r.id) && !isDemoRem(r))
      .map((r) => normalizeReminderItem(r));
    if (state.reminders.length !== beforeCount) changed = true;

    if (Array.isArray(incoming.reminders)) {
      const map = new Map();
      for (const r of state.reminders) {
        if (r && r.id && !delSet.has(r.id) && !isDemoRem(r)) map.set(r.id, r);
      }
      for (const rawRem of incoming.reminders) {
        if (!rawRem || !rawRem.id || rawRem.deleted || delSet.has(rawRem.id) || isDemoRem(rawRem)) continue;
        const rem = normalizeReminderItem(rawRem);
        const cur = map.get(rem.id);
        if (!cur || Number(rem.updatedAt || 0) >= Number(cur.updatedAt || 0)) {
          map.set(rem.id, rem);
          changed = true;
        }
      }
      // Records are identified by ID only. Separate IDs with the same title
      // (a repeated series, two calls to the same person) must survive a merge;
      // tombstones above and the capture double-submit guard prevent duplicates.
      state.reminders = Array.from(map.values()).sort(
        (a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0)
      );
    }

    state.deletedIds = Array.from(delSet).slice(-400);

    for (const [iso, curRec] of Object.entries(state.dailyScores)) {
      state.dailyScores[iso] = normalizeDayScoreRecord(curRec, iso);
    }

    if (incoming.dailyScores && typeof incoming.dailyScores === 'object' && !Array.isArray(incoming.dailyScores)) {
      for (const [iso, rec] of Object.entries(incoming.dailyScores)) {
        if (!/^\d{4}-\d{2}-\d{2}$/.test(iso)) continue;
        if (!rec || typeof rec !== 'object' || Array.isArray(rec)) continue;
        const normInc = normalizeDayScoreRecord(rec, iso);
        const cur = state.dailyScores[iso];
        if (!cur || Number(normInc.updatedAt || 0) >= Number(cur.updatedAt || 0)) {
          state.dailyScores[iso] = normInc;
          changed = true;
        }
      }
    }

    const beforeRosterLen = state.teamRoster.length;
    state.teamRoster = state.teamRoster.filter((m) => m && m.id && !delSet.has(m.id));
    if (state.teamRoster.length !== beforeRosterLen) changed = true;

    if (Array.isArray(incoming.teamRoster)) {
      const rMap = new Map();
      for (const m of state.teamRoster) {
        if (m && m.id && !delSet.has(m.id)) rMap.set(m.id, m);
      }
      for (const m of incoming.teamRoster) {
        if (m && m.id && !delSet.has(m.id)) {
          const prev = rMap.get(m.id);
          if (!prev || JSON.stringify(prev) !== JSON.stringify(m)) {
            rMap.set(m.id, m);
            changed = true;
          }
        }
      }
      state.teamRoster = Array.from(rMap.values());
    }

    if (incoming.prayerConfig && typeof incoming.prayerConfig === 'object') {
      const incP = normalizePrayerConfig(incoming.prayerConfig);
      const curP = normalizePrayerConfig(state.prayerConfig);
      if (incP.updatedAt >= curP.updatedAt && (incP.updatedAt > 0 || curP.updatedAt === 0)) {
        const sigBefore = JSON.stringify(curP);
        const sigAfter = JSON.stringify(incP);
        if (sigBefore !== sigAfter) {
          state.prayerConfig = incP;
          changed = true;
        }
      }
    }

    if (incoming.notifPrefs && typeof incoming.notifPrefs === 'object') {
      const incN = normalizeNotifPrefs(incoming.notifPrefs);
      const curN = normalizeNotifPrefs(state.notifPrefs);
      if (incN.updatedAt >= curN.updatedAt && (incN.updatedAt > 0 || curN.updatedAt === 0)) {
        if (JSON.stringify(curN) !== JSON.stringify(incN)) {
          state.notifPrefs = incN;
          changed = true;
        }
      }
    }

    if (
      incoming.learnedRouting &&
      typeof incoming.learnedRouting === 'object' &&
      !Array.isArray(incoming.learnedRouting) &&
      window.PlannerEngine?.mergeLearnedRouting
    ) {
      const nextLR = window.PlannerEngine.mergeLearnedRouting(
        state.learnedRouting,
        incoming.learnedRouting,
        Date.now()
      );
      if (JSON.stringify(nextLR) !== JSON.stringify(state.learnedRouting)) {
        state.learnedRouting = nextLR;
        changed = true;
      }
    }

    if (changed) {
      if (!skipSave) saveLocalState();
      if (renderAfter) requestBackgroundRender();
    }
    return changed;
  }

  function getAlertedTasksSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(TASK_ALERTED_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveAlertedTasksSet(set) {
    try {
      localStorage.setItem(TASK_ALERTED_KEY, JSON.stringify(Array.from(set).slice(-160)));
    } catch {}
  }

  function mergeDelegatedCloudStatus(delegatedMap) {
    if (!delegatedMap || typeof delegatedMap !== 'object') return;
    state.delegatedCloudMap = delegatedMap;
    let changed = false;
    const alerted = getAlertedTasksSet();
    let alertedChanged = false;
    const pendingDelAlerts = [];

    for (const rem of state.reminders) {
      if (!rem || !rem.id) continue;
      const dTask = delegatedMap[rem.id];
      if (!dTask) continue;
      // Ignore entries for a link this plan no longer uses (owner changed or link never handed off).
      if (!rem.taskToken || (dTask.token && dTask.token !== rem.taskToken)) continue;
      if (dTask.assigneeName && rem.assigneeName && dTask.assigneeName.toLowerCase() !== String(rem.assigneeName).toLowerCase()) continue;
      const staffTs = dTask.staffUpdatedAt ? new Date(dTask.staffUpdatedAt).getTime() || 0 : 0;
      // Evidence only moves forward: a verified (completed) assignment takes no report, and a report from before
      // the owner's last update or no newer than the evidence already held (a replay or a late older delivery)
      // never replaces it. A reopened assignment takes a newer report again.
      if (rem.completed) continue;
      const ownerTs = Number(rem.ownerStatusAt || 0);
      const heldTs = Number(rem.staffUpdatedAt) || Date.parse(rem.staffUpdatedAt || '') || 0;
      if (staffTs ? staffTs < ownerTs || staffTs <= heldTs : ownerTs > 0 || heldTs > 0) continue;
      const prevStatus = rem.delegationStatus || 'assigned';
      const prevNote = rem.staffNote || '';
      const nextStatus = dTask.delegationStatus || prevStatus;
      const nextNote = dTask.staffNote || prevNote;
      const statusChanged = Boolean(dTask.delegationStatus) && nextStatus !== prevStatus;
      const noteChanged = Boolean(dTask.staffNote) && nextNote !== prevNote;

      if (statusChanged || noteChanged) {
        rem.delegationStatus = nextStatus;
        rem.staffNote = nextNote;
        rem.staffUpdatedAt = dTask.staffUpdatedAt || rem.staffUpdatedAt || '';
        if (Array.isArray(dTask.checklist) && dTask.checklist.length > 0) {
          rem.checklist = normalizeChecklistArray(dTask.checklist);
        }
        rem.updatedAt = Math.max(Number(rem.updatedAt || 0), staffTs || Date.now());
        changed = true;

        if (
          state.notifPrefs.enabled !== false &&
          state.notifPrefs.delegations !== false &&
          (nextStatus === 'seen' ||
            nextStatus === 'working' ||
            nextStatus === 'blocked' ||
            nextStatus === 'done' ||
            noteChanged) &&
          staffTs > 0 &&
          Date.now() - staffTs < 12 * 3600 * 1000
        ) {
          const alertKey = `del_${rem.id}_${nextStatus}_${staffTs || nextNote.slice(0, 16)}`;
          const checkedSet = new Set(state.checkedNotifKeys || []);
          const liveTag = `cmd-del-live-${rem.id}-${nextStatus}`;
          const legacyTag = `cmd-del-${rem.id}-${nextStatus}`;
          if (!alerted.has(alertKey) && !checkedSet.has(alertKey) && !checkedSet.has(liveTag) && !checkedSet.has(legacyTag)) {
            alerted.add(alertKey);
            alertedChanged = true;
            const who = rem.assigneeName || dTask.assigneeName || 'Team';
            const stTitles = {
              seen: `👀 ${who} saw task`,
              working: `⚙️ ${who} is working on task`,
              blocked: `⚠️ ${who} flagged task blocked`,
              done: `✅ ${who} completed task`
            };
            const title = stTitles[nextStatus] || `👤 ${who} updated task`;
            const body = `${rem.title}${nextNote ? ` · 💬 "${nextNote}"` : ''}`;
            pendingDelAlerts.push({
              id: alertKey,
              alertKey,
              title,
              body,
              tag: liveTag,
              tab: 'delegated',
              taskId: rem.id,
              url: `./?tab=delegated&taskId=${encodeURIComponent(rem.id)}`,
              requireInteraction: nextStatus === 'done' || nextStatus === 'blocked',
              inlineTitle: `${title}: ${rem.title.slice(0, 60)}`
            });
          }
        }
      }
    }
    if (pendingDelAlerts.length && !plInRoutineQuietHours(Date.now())) {
      playTaskChime();
      if (pendingDelAlerts.length === 1) {
        const a = pendingDelAlerts[0];
        showInlineNotice(a.inlineTitle, { itemId: a.taskId });
        showLocalSwNotification(a);
      } else {
        for (const a of pendingDelAlerts) recordNotificationItem(a, { checked: false });
        const summary = `${pendingDelAlerts.length} delegation updates ready`;
        showInlineNotice(summary, { itemId: pendingDelAlerts[0].taskId });
        showLocalSwNotification({
          title: summary,
          body: pendingDelAlerts.map((a) => a.inlineTitle).slice(0, 3).join(' · '),
          tag: 'cmd-del-group',
          tab: 'delegated',
          url: './?tab=delegated'
        }, { skipInbox: true });
      }
    } else if (pendingDelAlerts.length) {
      for (const a of pendingDelAlerts) recordNotificationItem(a, { checked: false });
    }
    if (alertedChanged) {
      saveAlertedTasksSet(alerted);
    }
    if (changed) {
      saveLocalState();
      requestBackgroundRender();
    }
  }

  /* ============================================================================
     DAILY 100-POINT PERSONAL DISCIPLINE ENGINE (50% BASELINE + 5 DO'S - 5 DON'TS)
     ============================================================================ */
  function getDayRecord(iso = state.scoreDate, createIfMissing = false) {
    if (state.dailyScores[iso]) {
      return normalizeDayScoreRecord(state.dailyScores[iso], iso);
    }
    const empty = normalizeDayScoreRecord({ date: iso, dos: {}, donts: {}, updatedAt: 0 }, iso);
    if (createIfMissing) {
      state.dailyScores[iso] = empty;
    }
    return empty;
  }

  function computeDayScore(iso = state.scoreDate) {
    const rec = getDayRecord(iso, false);
    let doEarned = 0;
    let dontLost = 0;
    for (const d of DAILY_DOS) {
      const v = rec.dos?.[d.id] || 'none';
      if (v === 'full') doEarned += 10;
      else if (v === 'half') doEarned += 5;
    }
    for (const dn of DAILY_DONTS) {
      const v = rec.donts?.[dn.id] || 'intact';
      if (v === 'slip' || v === 'broken') dontLost += 10;
      else if (v === 'half') dontLost += 5;
    }
    const total = Math.max(0, Math.min(100, 50 + doEarned - dontLost));
    return {
      baseline: 50,
      doEarned,
      dontLost,
      dontKept: 50 - dontLost,
      total,
      netDelta: doEarned - dontLost
    };
  }

  function cycleHabitQuick(group, habitId, iso = todayIso()) {
    const rec = getDayRecord(iso, true);
    if (group === 'do') {
      const cur = rec.dos[habitId] || 'none';
      const next = cur === 'none' ? 'half' : cur === 'half' ? 'full' : 'none';
      rec.dos[habitId] = next;
      if (habitId === 'socializing' || habitId === 'social') {
        rec.dos.socializing = next;
        rec.dos.social = next;
      }
    } else {
      const cur = rec.donts[habitId] || 'intact';
      const next = cur === 'intact' || cur === 'clean' ? 'half' : cur === 'half' ? 'slip' : 'intact';
      rec.donts[habitId] = next;
      if (habitId === 'videogames' || habitId === 'games') {
        rec.donts.videogames = next;
        rec.donts.games = next === 'slip' ? 'broken' : next === 'half' ? 'half' : 'clean';
      } else if (habitId === 'adult18' || habitId === 'nsfw') {
        rec.donts.adult18 = next;
        rec.donts.nsfw = next === 'slip' ? 'broken' : next === 'half' ? 'half' : 'clean';
      }
    }
    rec.updatedAt = Date.now();
    state.dailyScores[iso] = normalizeDayScoreRecord(rec, iso);
    saveLocalState();
    renderAll();
    syncAll().catch(() => {});
  }

  function setHabitState(group, habitId, val, iso = state.scoreDate) {
    const rec = getDayRecord(iso, true);
    if (group === 'do') {
      rec.dos[habitId] = val;
      if (habitId === 'socializing' || habitId === 'social') {
        rec.dos.socializing = val;
        rec.dos.social = val;
      }
    } else {
      rec.donts[habitId] = val;
      if (habitId === 'videogames' || habitId === 'games') {
        rec.donts.videogames = val;
        rec.donts.games = val === 'slip' ? 'broken' : val === 'half' ? 'half' : 'clean';
      } else if (habitId === 'adult18' || habitId === 'nsfw') {
        rec.donts.adult18 = val;
        rec.donts.nsfw = val === 'slip' ? 'broken' : val === 'half' ? 'half' : 'clean';
      }
    }
    rec.updatedAt = Date.now();
    state.dailyScores[iso] = normalizeDayScoreRecord(rec, iso);
    saveLocalState();
    renderAll();
    syncAll().catch(() => {});
  }

  /* ============================================================================
     NATURAL-LANGUAGE SMART CLASSIFIER, CONTEXT TAGS & @PERSON DELEGATION PARSER
     ============================================================================ */
  function extractSmartContext(rawText = '') {
    const text = String(rawText || '').trim();
    const s = text.toLowerCase();

    // 1. Check explicit @Person or "delegate to / tell / ask / talk to [Name]"
    let assigneeName = '';
    let assigneeId = '';
    let assigneeBu = '';
    let isDelegation = false;

    const atMatch = text.match(/@([A-Za-z][A-Za-z0-9_]{1,18})/);
    if (atMatch && atMatch[1]) {
      assigneeName = atMatch[1].charAt(0).toUpperCase() + atMatch[1].slice(1);
      isDelegation = true;
    } else {
      const delMatch = text.match(
        /\b(?:delegate to|assign to|tell|have|ask)\s+([A-Z][a-z]{2,15})\s+(?:to\b|about\b)/
      );
      if (delMatch && delMatch[1]) {
        assigneeName = delMatch[1];
        isDelegation = true;
      } else {
        const talkMatch = text.match(
          /\b(?:talk to|call|text|whatsapp|message|ping|check with|follow up with|remind)\s+([A-Z][a-z]{2,15})\b/
        );
        const STOP = new Set(['The', 'And', 'For', 'About', 'Tomorrow', 'Today', 'Tonight', 'Work', 'App', 'Bank', 'Mom', 'Dad']);
        if (talkMatch && talkMatch[1] && !STOP.has(talkMatch[1])) {
          assigneeName = talkMatch[1];
        }
      }
    }

    // Match against BHFIRMS Team Roster. A name shared by two members keeps no ID, so the owner confirms who.
    if (!assigneeName) {
      for (const m of state.teamRoster) {
        const rx = new RegExp(`\\b${m.name}\\b`, 'i');
        if (rx.test(text)) {
          const unique = rosterUniqueByName(m.name);
          assigneeName = m.name;
          assigneeId = unique ? unique.id : '';
          assigneeBu = unique ? unique.bu : '';
          if (/\b(check|prepare|send|fix|inspect|verify|handle|complete|follow up|update|review)\b/i.test(s)) {
            isDelegation = true;
          }
          break;
        }
      }
    } else {
      const found = rosterUniqueByName(assigneeName);
      if (found) {
        assigneeId = found.id;
        assigneeName = found.name;
        assigneeBu = found.bu;
      }
    }

    // 2. Detect Business Unit (BU)
    let buId = assigneeBu || '';
    let buTag = '';
    const buRules = [
      { id: 'hospitality', tag: 'Resorts', rx: /\b(blanca|la\s*una|palms|voile|platinum|resort|hospitality|beach|cabana|kitchen|pos)\b/i },
      { id: 'manufacturing', tag: 'WTC · Mfg', rx: /\b(wtc|bbc|bbconstruction|lions|concrete|batch|cement|quarry|filter\s*press|mixer|manufacturing|plant)\b/i },
      { id: 'trading', tag: 'Korri · Trading', rx: /\b(korri|shacman|truck|vin|customs|spare\s*part|workshop|trading)\b/i },
      { id: 'realestate_ins', tag: 'RE · Ins', rx: /\b(real\s*estate|tenant|lease|rent|unit|insurance|policy|brokerage|claim|underwrit)\b/i },
      { id: 'holding', tag: 'Holding', rx: /\b(holding|vat|tax|audit|coa|payroll|accounting|journal|soa)\b/i },
      { id: 'tech', tag: 'Tech', rx: /\b(theo|claude|antigravity|pwa|flow|power\s*automate|script|github|vscode)\b/i }
    ];
    for (const r of buRules) {
      if (r.rx.test(text)) {
        buId = r.id;
        buTag = r.tag;
        break;
      }
    }
    if (!buTag && buId) {
      const bMeta = BHFIRMS_BUS.find((b) => b.id === buId);
      if (bMeta) buTag = bMeta.short;
    }

    // 3. Detect App / Bank Tag
    let appTag = '';
    const appRules = [
      { label: 'Whish', rx: /\b(whish|wish money)\b/i },
      { label: 'OMT', rx: /\b(omt)\b/i },
      { label: 'Bank', rx: /\b(bank|audi|blom|byblos|fransabank|neo|statement|wire)\b/i },
      { label: 'Stripe/Wise', rx: /\b(stripe|paypal|wise|revolut)\b/i },
      { label: 'App Sync', rx: /\b(on the app|certain app|in the app|show up|didn'?t show|not showing)\b/i }
    ];
    for (const a of appRules) {
      if (a.rx.test(text)) {
        appTag = a.label;
        break;
      }
    }

    // 4. Extract Dollar Amount
    let amount = 0;
    const amtMatch =
      text.match(/\$\s*([0-9]+(?:,[0-9]{3})*(?:\.[0-9]+)?)/) ||
      text.match(/\b([0-9]+(?:,[0-9]{3})*)\s*(?:usd|dollars|\$)\b/i);
    if (amtMatch && amtMatch[1]) {
      amount = Number(amtMatch[1].replace(/,/g, '')) || 0;
    }

    // 5. Detect Priority
    let priority = 'p3';
    if (/\b(p1|urgent|critical|asap|immediately|emergency)\b/i.test(text)) {
      priority = 'p1';
    } else if (/\b(p2|important|high priority|must do)\b/i.test(text)) {
      priority = 'p2';
    }

    return {
      assigneeId,
      assigneeName,
      buId,
      buTag,
      appTag,
      amount,
      priority,
      isDelegation
    };
  }

  const DEFAULT_CLUSTER_PRIORITY_ORDER = [
    'work',
    'payments',
    'family',
    'people',
    'verify',
    'shipping',
    'want_to_do',
    'ideas'
  ];

  function getClustersByFrequency() {
    const counts = new Map();
    const activeCounts = new Map();
    const latestTs = new Map();
    for (const c of CLUSTERS) {
      counts.set(c.id, 0);
      activeCounts.set(c.id, 0);
      latestTs.set(c.id, 0);
    }
    for (const r of state.reminders) {
      if (!r || r.deleted) continue;
      const cid = CLUSTERS.some((c) => c.id === r.category) ? r.category : 'work';
      counts.set(cid, (counts.get(cid) || 0) + 1);
      if (!r.completed) {
        activeCounts.set(cid, (activeCounts.get(cid) || 0) + 1);
      }
      const ts = Number(r.updatedAt || r.createdAt || 0);
      if (ts > (latestTs.get(cid) || 0)) {
        latestTs.set(cid, ts);
      }
    }
    return [...CLUSTERS].sort((a, b) => {
      const totDiff = (counts.get(b.id) || 0) - (counts.get(a.id) || 0);
      if (totDiff !== 0) return totDiff;
      const actDiff = (activeCounts.get(b.id) || 0) - (activeCounts.get(a.id) || 0);
      if (actDiff !== 0) return actDiff;
      const tsDiff = (latestTs.get(b.id) || 0) - (latestTs.get(a.id) || 0);
      if (tsDiff !== 0) return tsDiff;
      const rankA = DEFAULT_CLUSTER_PRIORITY_ORDER.indexOf(a.id);
      const rankB = DEFAULT_CLUSTER_PRIORITY_ORDER.indexOf(b.id);
      return (rankA === -1 ? 99 : rankA) - (rankB === -1 ? 99 : rankB);
    });
  }

  function getBusByFrequency() {
    const counts = new Map();
    const activeCounts = new Map();
    const latestTs = new Map();
    for (const b of BHFIRMS_BUS) {
      counts.set(b.id, 0);
      activeCounts.set(b.id, 0);
      latestTs.set(b.id, 0);
    }
    for (const r of state.reminders) {
      if (!r || r.deleted || !r.buId) continue;
      if (!counts.has(r.buId)) continue;
      counts.set(r.buId, (counts.get(r.buId) || 0) + 1);
      if (!r.completed) {
        activeCounts.set(r.buId, (activeCounts.get(r.buId) || 0) + 1);
      }
      const ts = Number(r.updatedAt || r.createdAt || 0);
      if (ts > (latestTs.get(r.buId) || 0)) {
        latestTs.set(r.buId, ts);
      }
    }
    return [...BHFIRMS_BUS].sort((a, b) => {
      const totDiff = (counts.get(b.id) || 0) - (counts.get(a.id) || 0);
      if (totDiff !== 0) return totDiff;
      const actDiff = (activeCounts.get(b.id) || 0) - (activeCounts.get(a.id) || 0);
      if (actDiff !== 0) return actDiff;
      const tsDiff = (latestTs.get(b.id) || 0) - (latestTs.get(a.id) || 0);
      if (tsDiff !== 0) return tsDiff;
      return BHFIRMS_BUS.findIndex((x) => x.id === a.id) - BHFIRMS_BUS.findIndex((x) => x.id === b.id);
    });
  }

  function detectCluster(text = '', override = '') {
    const freqClusters = getClustersByFrequency();
    const topCluster = freqClusters[0] || CLUSTERS.find((c) => c.id === 'work') || CLUSTERS[0];
    if (override) {
      return CLUSTERS.find((c) => c.id === override) || topCluster;
    }
    const trimmed = String(text || '').trim();
    if (!trimmed) {
      return topCluster;
    }
    const s = trimmed.toLowerCase();
    const hasBu = Boolean(extractSmartContext(text).buId);
    // 1. Ideas for later & Want to do (unless explicitly @Person delegated or BHFIRMS BU matched)
    if (
      !/^@[A-Za-z]/.test(text) &&
      /\b(idea|concept|maybe build|brainstorm|feature idea|automation idea|side project|someday|what if|prototype|experiment|for later)\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'ideas');
    }
    if (
      !hasBu &&
      !/^@[A-Za-z]/.test(text) &&
      /\b(want to|wanna|bucket list|try out|visit|travel|trip|watch|read|buy for myself|weekend|hobby|learn|explore|plan to do|things to do|padel)\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'want_to_do');
    }
    // 2. Explicit @Person delegation or talking to someone
    if (
      /@[A-Za-z]/.test(text) ||
      /\b(talk to|call|text|message|follow up|reach out|check in with|speak with|speak to|ask |meet with|remind |reply to|contact |delegate to|tell )\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'people');
    }
    // 3. App Sync / Verification ("paid and didn't show up on app")
    if (
      /\b(didn'?t show|did not show|not showing|show up|showed up|on the app|in the app|certain app|pending transaction|verify|reconcile|cleared|reflected|refund)\b/i.test(s) ||
      (/\b(paid|sent|transferred)\b/i.test(s) && /\b(app|account|show|check|pending|yet|still|whish|omt)\b/i.test(s))
    ) {
      return CLUSTERS.find((c) => c.id === 'verify');
    }
    // 4. Shipping & Orders
    if (
      /\b(ship|shipping|shipment|delivery|deliver|package|parcel|courier|tracking|dhl|aramex|fedex|cargo|container|arrival|arrive|ordered|order status|freight|transit)\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'shipping');
    }
    // 5. Family & Home
    if (
      /\b(family|mom|mother|dad|father|parents|wife|kids|brother|sister|uncle|aunt|cousin|home|house|groceries|dinner|lunch with|birthday|doctor|dentist|school|pharmacy|gift)\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'family');
    }
    // 6. Payments & Wait Holds
    if (
      /\b(pay|payment|invoice|supplier|vendor|installment|transfer|settle|wire|deposit|cheque|hold payment|wait to pay)\b/i.test(s)
    ) {
      return CLUSTERS.find((c) => c.id === 'payments');
    }
    if (hasBu) {
      return CLUSTERS.find((c) => c.id === 'work') || topCluster;
    }
    return topCluster;
  }

  function epochToIsoLocal(ms) {
    const t = Number(ms || 0);
    if (!t) return '';
    const d = new Date(t);
    const y = d.getFullYear();
    const m = String(d.getMonth() + 1).padStart(2, '0');
    const day = String(d.getDate()).padStart(2, '0');
    return `${y}-${m}-${day}`;
  }

  function formatIsoFriendly(iso, includeWeekday = true) {
    if (!iso || !/^\d{4}-\d{2}-\d{2}$/.test(iso)) return '';
    const tIso = todayIso();
    const tomIso = shiftIsoDate(tIso, 1);
    const [yy, mm, dd] = iso.split('-').map(Number);
    const dObj = new Date(yy, (mm || 1) - 1, dd || 1, 12, 0, 0);
    const shortMd = dObj.toLocaleDateString('en-US', { month: 'short', day: 'numeric' });
    if (iso === tIso) return `Today, ${shortMd}`;
    if (iso === tomIso) return `Tomorrow, ${shortMd}`;
    if (!includeWeekday) return shortMd;
    const wk = dObj.toLocaleDateString('en-US', { weekday: 'short' });
    return `${wk}, ${shortMd}`;
  }

  function horizonFromIso(iso) {
    if (!iso) return 'backlog';
    const tIso = todayIso();
    const tomIso = shiftIsoDate(tIso, 1);
    if (iso <= tIso) return 'today';
    if (iso === tomIso) return 'tomorrow';
    return 'week';
  }

  function isHoldOrTimerCategory(cat) {
    return cat === 'verify' || cat === 'shipping' || cat === 'payments';
  }

  function isHoldOrTimerRecord(r) {
    if (!r) return false;
    return Boolean(
      Number(r.matureAt || 0) > 0 ||
        r.kind === 'wait' ||
        r.kind === 'payment' ||
        isHoldOrTimerCategory(r.category)
    );
  }

  function parseExplicitClockTime(text = '') {
    const s = String(text || '').toLowerCase();
    const ampm = s.match(/\b(\d{1,2})(?::(\d{2}))?\s*(am|pm)\b/);
    if (ampm) {
      let hr = Number(ampm[1]);
      const mn = Number(ampm[2] || 0);
      if (ampm[3] === 'pm' && hr < 12) hr += 12;
      if (ampm[3] === 'am' && hr === 12) hr = 0;
      if (hr >= 0 && hr <= 23 && mn >= 0 && mn <= 59) return { hr, mn };
    }
    const at24 = s.match(/\b(?:at|@)\s*(\d{1,2}):(\d{2})\b/);
    if (at24) {
      const hr = Number(at24[1]);
      const mn = Number(at24[2]);
      if (hr >= 0 && hr <= 23 && mn >= 0 && mn <= 59) return { hr, mn };
    }
    return null;
  }

  function parseNaturalTiming(text = '', clusterId = 'work', amount = 0, horizonOverride = '') {
    const s = String(text || '').toLowerCase();
    const now = Date.now();
    const tIso = todayIso();
    const tomIso = shiftIsoDate(tIso, 1);
    const explicitClock = parseExplicitClockTime(text);

    // 1. Explicit relative countdowns ("in 30m", "in 3h", "in 5 days")
    const minM = s.match(/\b(?:in|wait|for|after)\s+(\d{1,3})\s*(?:m|min|mins|minute|minutes)\b/);
    if (minM) {
      const m = Number(minM[1]);
      const targetAt = now + m * 60000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: `In ${m}m`, isHold: true, recur: 'none', horizon: 'today' };
    }
    const hrM = s.match(/\b(?:in|wait|for|after)\s+(\d{1,3})\s*(?:h|hr|hrs|hour|hours)\b/);
    if (hrM) {
      const h = Number(hrM[1]);
      const targetAt = now + h * 3600000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: `In ${h}h`, isHold: true, recur: 'none', horizon: h <= 12 ? 'today' : 'tomorrow' };
    }
    const dayM = s.match(/\b(?:in|wait|for|after|shipping|delivery|takes?)\s+(\d{1,3})\s*(?:d|day|days)\b/);
    if (dayM) {
      const d = Number(dayM[1]);
      const targetAt = now + d * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: `${d}d Timer`, isHold: true, recur: 'none', horizon: d <= 1 ? 'tomorrow' : 'week' };
    }

    // 2. Recurring keywords
    if (/\b(every day|daily)\b/.test(s)) {
      const targetAt = now + 86400000;
      return { targetAt, planDate: tIso, hasAlarm: true, label: 'Daily', isHold: false, recur: 'daily', horizon: 'today' };
    }
    if (/\b(every week|weekly)\b/.test(s)) {
      const targetAt = now + 7 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: 'Weekly', isHold: false, recur: 'weekly', horizon: 'week' };
    }

    // 3. Explicit horizon overrides from UI controls
    if (horizonOverride === 'backlog') {
      return { targetAt: 0, planDate: '', hasAlarm: false, label: 'Someday', isHold: false, recur: 'none', horizon: 'backlog' };
    }
    if (horizonOverride === 'today' || horizonOverride === 'tomorrow' || horizonOverride === 'week') {
      const baseDate =
        horizonOverride === 'today'
          ? tIso
          : horizonOverride === 'tomorrow'
            ? tomIso
            : shiftIsoDate(tIso, 3);
      if (explicitClock) {
        const [yy, mm, dd] = baseDate.split('-').map(Number);
        const dt = new Date(yy, mm - 1, dd, explicitClock.hr, explicitClock.mn, 0, 0);
        return {
          targetAt: dt.getTime(),
          planDate: baseDate,
          hasAlarm: true,
          label: `${horizonOverride === 'today' ? 'Today' : horizonOverride === 'tomorrow' ? 'Tomorrow' : formatIsoFriendly(baseDate, false)} ${String(explicitClock.hr).padStart(2, '0')}:${String(explicitClock.mn).padStart(2, '0')}`,
          isHold: false,
          recur: 'none',
          horizon: horizonOverride
        };
      }
      if (isHoldOrTimerCategory(clusterId)) {
        if (clusterId === 'verify') {
          const targetAt = now + 24 * 3600000;
          return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '24h Verify Wait', isHold: true, recur: 'none', horizon: horizonOverride };
        }
        if (clusterId === 'shipping') {
          const targetAt = now + 5 * 86400000;
          return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '5d Shipping Timer', isHold: true, recur: 'none', horizon: 'week' };
        }
        if (clusterId === 'payments') {
          const days = amount >= 15000 ? 10 : amount >= 5000 ? 7 : amount >= 1000 ? 4 : 2;
          const targetAt = now + days * 86400000;
          return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: `${days}d Payment Hold`, isHold: true, recur: 'none', horizon: 'week' };
        }
      }
      return {
        targetAt: 0,
        planDate: baseDate,
        hasAlarm: false,
        label: horizonOverride === 'today' ? 'Today' : horizonOverride === 'tomorrow' ? 'Tomorrow' : 'This Week',
        isHold: false,
        recur: 'none',
        horizon: horizonOverride
      };
    }

    // 4. Natural timing words in text
    if (/\b(tonight|this evening)\b/.test(s)) {
      const t = new Date();
      t.setHours(explicitClock ? explicitClock.hr : 20, explicitClock ? explicitClock.mn : 0, 0, 0);
      if (t.getTime() <= now) t.setTime(now + 2 * 3600000);
      return { targetAt: t.getTime(), planDate: epochToIsoLocal(t.getTime()), hasAlarm: true, label: 'Tonight 20:00', isHold: false, recur: 'none', horizon: 'today' };
    }
    if (/\b(tomorrow)\b/.test(s)) {
      if (explicitClock) {
        const [yy, mm, dd] = tomIso.split('-').map(Number);
        const dt = new Date(yy, mm - 1, dd, explicitClock.hr, explicitClock.mn, 0, 0);
        return { targetAt: dt.getTime(), planDate: tomIso, hasAlarm: true, label: `Tomorrow ${String(explicitClock.hr).padStart(2, '0')}:${String(explicitClock.mn).padStart(2, '0')}`, isHold: false, recur: 'none', horizon: 'tomorrow' };
      }
      return { targetAt: 0, planDate: tomIso, hasAlarm: false, label: 'Tomorrow', isHold: false, recur: 'none', horizon: 'tomorrow' };
    }
    if (/\b(next week|this week)\b/.test(s)) {
      const wkIso = shiftIsoDate(tIso, 3);
      return { targetAt: 0, planDate: wkIso, hasAlarm: false, label: 'This Week', isHold: false, recur: 'none', horizon: 'week' };
    }
    if (explicitClock) {
      const [yy, mm, dd] = tIso.split('-').map(Number);
      const dt = new Date(yy, mm - 1, dd, explicitClock.hr, explicitClock.mn, 0, 0);
      if (dt.getTime() <= now) dt.setDate(dt.getDate() + 1);
      const pIso = epochToIsoLocal(dt.getTime());
      return { targetAt: dt.getTime(), planDate: pIso, hasAlarm: true, label: `${pIso === tIso ? 'Today' : 'Tomorrow'} ${String(explicitClock.hr).padStart(2, '0')}:${String(explicitClock.mn).padStart(2, '0')}`, isHold: false, recur: 'none', horizon: horizonFromIso(pIso) };
    }

    // 5. Category defaults
    if (clusterId === 'ideas' || clusterId === 'want_to_do') {
      return { targetAt: 0, planDate: '', hasAlarm: false, label: 'Someday', isHold: false, recur: 'none', horizon: 'backlog' };
    }
    if (clusterId === 'verify') {
      const targetAt = now + 24 * 3600000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '24h Verify Wait', isHold: true, recur: 'none', horizon: 'tomorrow' };
    }
    if (clusterId === 'shipping') {
      const targetAt = now + 5 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '5d Shipping Timer', isHold: true, recur: 'none', horizon: 'week' };
    }
    if (clusterId === 'payments') {
      const days = amount >= 15000 ? 10 : amount >= 5000 ? 7 : amount >= 1000 ? 4 : 2;
      const targetAt = now + days * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: `${days}d Payment Hold`, isHold: true, recur: 'none', horizon: 'week' };
    }

    // Default ordinary plan: scheduled cleanly for Today (or active date) with zero fake overdue timer
    const activeFilterIso = captureDefaultIso() || tIso;
    return {
      targetAt: 0,
      planDate: activeFilterIso,
      hasAlarm: false,
      label: activeFilterIso === tIso ? 'Today' : formatIsoFriendly(activeFilterIso, false),
      isHold: false,
      recur: 'none',
      horizon: horizonFromIso(activeFilterIso)
    };
  }

  function resolveTimingFromChoice(choice, text, clusterId, amount, horizonOverride = '') {
    const now = Date.now();
    const tIso = todayIso();
    const tomIso = shiftIsoDate(tIso, 1);
    if (choice === 'park' || choice === 'backlog') {
      return { targetAt: 0, planDate: '', hasAlarm: false, label: 'Someday', isHold: false, horizon: 'backlog' };
    }
    if (choice === 'plan_today') {
      return { targetAt: 0, planDate: tIso, hasAlarm: false, label: 'Today', isHold: false, horizon: 'today' };
    }
    if (choice === 'plan_tomorrow') {
      return { targetAt: 0, planDate: tomIso, hasAlarm: false, label: 'Tomorrow', isHold: false, horizon: 'tomorrow' };
    }
    if (choice === 'plan_week') {
      const wkIso = shiftIsoDate(tIso, 3);
      return { targetAt: 0, planDate: wkIso, hasAlarm: false, label: 'This Week', isHold: false, horizon: 'week' };
    }
    if (choice && /^\d{4}-\d{2}-\d{2}$/.test(choice)) {
      return {
        targetAt: 0,
        planDate: choice,
        hasAlarm: false,
        label: formatIsoFriendly(choice, false),
        isHold: false,
        horizon: horizonFromIso(choice)
      };
    }
    if (choice === 'today') {
      const t = new Date(now);
      t.setHours(18, 0, 0, 0);
      if (t.getTime() <= now) t.setTime(now + 2 * 3600000);
      return { targetAt: t.getTime(), planDate: epochToIsoLocal(t.getTime()), hasAlarm: true, label: 'Today 18:00', isHold: false, horizon: 'today' };
    }
    if (choice === '3h') {
      const targetAt = now + 3 * 3600000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: 'In 3h', isHold: true, horizon: 'today' };
    }
    if (choice === 'tonight') {
      const t = new Date();
      t.setHours(20, 30, 0, 0);
      if (t.getTime() <= now) t.setTime(now + 3 * 3600000);
      return { targetAt: t.getTime(), planDate: epochToIsoLocal(t.getTime()), hasAlarm: true, label: 'Tonight 20:30', isHold: false, horizon: 'today' };
    }
    if (choice === 'tomorrow') {
      const t = new Date(now + 86400000);
      t.setHours(10, 0, 0, 0);
      return { targetAt: t.getTime(), planDate: tomIso, hasAlarm: true, label: 'Tomorrow 10:00', isHold: false, horizon: 'tomorrow' };
    }
    if (choice === '1d') {
      const targetAt = now + 24 * 3600000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '+24h Wait', isHold: true, horizon: 'tomorrow' };
    }
    if (choice === '2d') {
      const targetAt = now + 2 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '2d Wait', isHold: true, horizon: 'week' };
    }
    if (choice === '4d') {
      const targetAt = now + 4 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '4d Wait', isHold: true, horizon: 'week' };
    }
    if (choice === '5d') {
      const targetAt = now + 5 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '5d Shipping', isHold: true, horizon: 'week' };
    }
    if (choice === '7d') {
      const targetAt = now + 7 * 86400000;
      return { targetAt, planDate: epochToIsoLocal(targetAt), hasAlarm: true, label: '7d Wait', isHold: true, horizon: 'week' };
    }
    return parseNaturalTiming(text, clusterId, amount, horizonOverride);
  }

  function itemIsoDate(item) {
    if (item?.planDate && /^\d{4}-\d{2}-\d{2}$/.test(item.planDate)) {
      return item.planDate;
    }
    const t = Number(item?.matureAt || item?.dueAt || 0);
    if (!t) return '';
    return epochToIsoLocal(t);
  }

  function buildAppPrayerTimesMap(daysAhead = 8) {
    const map = {};
    const baseIso = todayIso();
    for (let i = -1; i <= daysAhead; i++) {
      const iso = shiftIsoDate(baseIso, i);
      if (!iso) continue;
      map[iso] = computeShiaPrayerTimesForDate(iso);
    }
    return map;
  }

  function recordRoutingCorrection(beforeSnapshot, afterItem) {
    if (!window.PlannerEngine?.learnFromUserCorrection || !afterItem || !afterItem.title) return;
    if (typeof plAiPrefs === 'function' && plAiPrefs().learningEnabled === false) return;
    state.learnedRouting = window.PlannerEngine.learnFromUserCorrection(
      state.learnedRouting,
      beforeSnapshot,
      afterItem,
      Date.now()
    );
  }

  // A date chosen in Day or Week is the default for new plans; other tabs and lenses always default to today.
  function captureDefaultIso() {
    const s = state.selectedPlanDate;
    if (!s || s === 'all' || !/^\d{4}-\d{2}-\d{2}$/.test(s)) return '';
    if (state.activeTab !== 'planning') return '';
    const mode = normalizePlanningMode(state.planningMode);
    return mode === 'day' || mode === 'week' ? s : '';
  }

  function planDraftWithEngine(rawText, overrides = {}) {
    const cleanText = String(rawText || '').trim();
    if (!cleanText) {
      return { items: [], summary: '', needsAiRefinement: false };
    }
    const selIso = captureDefaultIso();
    const applyMultiEdits = (list) => {
      if (
        !Array.isArray(list) ||
        list.length <= 1 ||
        state.draft.multiEditsForText !== cleanText ||
        !state.draft.multiEdits
      ) {
        return list;
      }
      return list.map((it, idx) => {
        const patch = state.draft.multiEdits[idx];
        return patch ? { ...it, ...patch } : it;
      });
    };

    if (
      state.draft.decomposedItems &&
      Array.isArray(state.draft.decomposedItems) &&
      state.draft.decomposedItems.length > 0 &&
      state.draft.decomposedForText === cleanText
    ) {
      const cloned = applyMultiEdits(state.draft.decomposedItems.map((it) => ({ ...it })));
      if (cloned.length === 1) {
        applySingleDraftOverrides(cloned[0], overrides);
      }
      return {
        items: cloned,
        summary: `${cloned.length} smart plan${cloned.length === 1 ? '' : 's'}`,
        needsAiRefinement: false,
        usedAi: true
      };
    }

    const aiPrefs = typeof plAiPrefs === 'function' ? plAiPrefs() : null;
    const effectiveLearned =
      aiPrefs && aiPrefs.learningEnabled === false
        ? { tokens: {}, updatedAt: 0 }
        : state.learnedRouting;

    if (window.PlannerAssistant?.parseBilingualCapture && (!aiPrefs || aiPrefs.pilot2Enabled !== false)) {
      const bi = window.PlannerAssistant.parseBilingualCapture(cleanText, {
        now: Date.now(),
        timeZone: state.prayerConfig?.timeZone || 'Asia/Beirut',
        prayerTimesByIso: buildAppPrayerTimesMap(8),
        roster: state.teamRoster,
        existingReminders: state.reminders,
        learnedRouting: effectiveLearned,
        learningEnabled: !aiPrefs || aiPrefs.learningEnabled !== false,
        selectedPlanDate: selIso,
        prefs: aiPrefs,
        overrides
      });
      if (Array.isArray(bi.items) && bi.items.length > 0) {
        if (bi.items.length === 1) applySingleDraftOverrides(bi.items[0], overrides);
        const edited = applyMultiEdits(bi.items);
        return {
          items: edited,
          summary: bi.summary || `${edited.length} plan${edited.length === 1 ? '' : 's'}`,
          needsAiRefinement: Boolean(bi.needsAiRefinement),
          highlights: bi.highlights,
          ambiguities: bi.ambiguities,
          keepLocal: bi.keepLocal
        };
      }
    }

    const res = window.PlannerEngine
      ? window.PlannerEngine.parseAndPlanText(cleanText, {
          nowMs: Date.now(),
          timeZone: state.prayerConfig?.timeZone || 'Asia/Beirut',
          prayerTimesByIso: buildAppPrayerTimesMap(8),
          teamRoster: state.teamRoster,
          learnedRouting: effectiveLearned,
          existingReminders: state.reminders,
          selectedPlanDate: selIso,
          ...overrides
        })
      : { items: [], summary: '', needsAiRefinement: false };

    if (res.items.length === 1) {
      applySingleDraftOverrides(res.items[0], overrides);
    } else if (res.items.length > 1) {
      res.items = applyMultiEdits(res.items);
    }
    return res;
  }

  // Owner certainty for a parsed plan. A person is assigned on Enter only when the name matches exactly one
  // team member and no other member's name is close. Otherwise the plan saves unassigned with a note until
  // the owner picks someone, so "Call Sam tomorrow after Dohor" never lands on Sami or Samer silently.
  const DRAFT_PERSON_STOP = new Set([
    'the', 'a', 'an', 'my', 'our', 'me', 'him', 'her', 'them', 'us', 'back', 'about', 'for', 'to', 'on', 'in', 'at',
    'bank', 'team', 'supplier', 'client', 'office', 'home', 'family', 'everyone', 'all', 'it', 'this', 'that', 'someone'
  ]);
  function draftPersonCheck(p) {
    if (!p || state.draft.assigneeName) return null; // a person picked explicitly is never second-guessed
    const roster = (state.teamRoster || []).filter((m) => m && m.name);
    const norm = (s) => String(s || '').trim().toLowerCase();
    const first = (m) => norm(m.name).split(/\s+/)[0];
    const match = (name) => {
      const n = norm(name);
      const exact = roster.filter((m) => norm(m.name) === n || first(m) === n);
      const near =
        n.length >= 3
          ? roster.filter((m) => !exact.includes(m) && first(m).length >= 3 && (first(m).startsWith(n) || n.startsWith(first(m))))
          : [];
      return { exact, near };
    };
    let name = String(p.assigneeName || '').trim();
    let assigned = Boolean(name);
    if (!name) {
      const m = /(?:^|\s)(?:call|ask|tell|remind|email|message|text|ping|meet|phone|whatsapp|with)\s+@?([A-Za-z][A-Za-z'-]{1,30})/i.exec(String(p.title || ''));
      if (!m || DRAFT_PERSON_STOP.has(norm(m[1]))) return null;
      name = m[1];
    }
    const { exact, near } = match(name);
    if (exact.length === 1 && !near.length) return null;
    if (!assigned && !exact.length && !near.length) return null; // just a name in the title, nobody to confuse it with
    const options = [...exact, ...near];
    return {
      key: norm(name),
      name: name.charAt(0).toUpperCase() + name.slice(1),
      options,
      assigned,
      reason: options.length ? `could be ${options.map((o) => o.name).join(' or ')}` : 'is not in your team'
    };
  }

  // Applies the owner's choice (default: keep unassigned) to a parsed plan. Returns the adjusted copy.
  function draftPersonDecision(p) {
    const check = draftPersonCheck(p);
    if (!check) return { check: null, choice: '', p };
    const pick = state.draft.personPick && state.draft.personPick.key === check.key ? state.draft.personPick.choice : 'unassigned';
    const q = { ...p };
    const member = check.options.find((o) => o.id === pick);
    if (member) {
      q.assigneeName = member.name;
      q.assigneeId = member.id;
      q.personNote = '';
    } else if (pick === '__new__' && check.assigned) {
      q.personNote = '';
    } else {
      q.assigneeName = '';
      q.assigneeId = '';
      q.isDelegated = false;
      q.personNote = `Person to confirm: ${check.name}${check.options.length ? ` (${check.options.map((o) => o.name).join(' or ')})` : ''}`;
    }
    return { check, choice: member ? member.id : pick === '__new__' && check.assigned ? '__new__' : 'unassigned', p: q };
  }

  function applySingleDraftOverrides(item, overrides = {}) {
    if (!item) return item;
    const baseIso = todayIso();
    const tomIso = shiftIsoDate(baseIso, 1);

    const catOv = overrides.clusterOverride ?? state.draft.clusterOverride;
    if (catOv) {
      item.category = catOv;
    }
    const buOv = overrides.buOverride !== undefined ? overrides.buOverride : state.draft.buOverride;
    if (buOv !== undefined && buOv !== '') {
      item.buId = buOv === '__personal__' ? '' : buOv;
      const bMeta = BHFIRMS_BUS.find((b) => b.id === item.buId);
      item.buTag = bMeta ? bMeta.short : '';
    }
    const asgName = overrides.assigneeName ?? state.draft.assigneeName;
    if (asgName) {
      item.assigneeName = asgName;
      item.assigneeId = overrides.assigneeId ?? state.draft.assigneeId ?? '';
      item.isDelegated = true;
      if (!catOv) item.category = 'people';
    }
    const priOv = overrides.priority ?? state.draft.priority;
    if (priOv) {
      item.priority = priOv;
    }
    const slotOv = overrides.daySlotOverride ?? state.draft.daySlotOverride;
    if (slotOv && ['morning', 'afternoon', 'evening'].includes(slotOv)) {
      item.daySlot = slotOv;
    }
    const estOv = overrides.estMinOverride ?? state.draft.estMinOverride;
    if (estOv && Number(estOv) > 0) {
      item.estMin = Number(estOv);
      item.estSource = 'user';
    }

    const whenOv = overrides.whenOverride ?? state.draft.whenOverride ?? '';
    if (whenOv === 'today') {
      item.planDate = baseIso;
      item.horizon = 'today';
      item.timingLabel = 'Today';
      item.autoDeferredReason = '';
    } else if (whenOv === 'tomorrow') {
      item.planDate = tomIso;
      item.horizon = 'tomorrow';
      item.timingLabel = 'Tomorrow';
      item.autoDeferredReason = '';
    } else if (whenOv === 'week') {
      item.planDate = shiftIsoDate(baseIso, 3);
      item.horizon = 'week';
      item.timingLabel = formatIsoFriendly(item.planDate, false);
      item.autoDeferredReason = '';
    } else if (whenOv === 'backlog') {
      item.planDate = '';
      item.horizon = 'backlog';
      item.hasAlarm = false;
      item.dueAt = 0;
      item.matureAt = 0;
      item.isHold = false;
      item.timingLabel = 'Someday';
      item.autoDeferredReason = '';
    } else if (state.draft.keepTodayOverride && item.autoDeferredReason) {
      item.planDate = baseIso;
      item.horizon = 'today';
      item.timingLabel = 'Today';
      item.autoDeferredReason = '';
    }
    return item;
  }

  function isCarriedOverItem(r, now = Date.now()) {
    if (!r || r.completed || r.deleted) return false;
    if (r.kind === 'parked' || r.category === 'ideas' || r.category === 'want_to_do') return false;
    if (r.delegationStatus === 'done') return false;
    if (isReadyNowItem(r, now)) return false;
    const t = Number(r.matureAt || r.dueAt || 0);
    if (isHoldOrTimerRecord(r) && t > now) return false;
    const rIso = itemIsoDate(r);
    return Boolean(rIso && rIso < todayIso());
  }

  function getEffectiveHorizon(item, now = Date.now()) {
    if (!item) return 'backlog';
    const t = Number(item.matureAt || item.dueAt || 0);
    if (item.delegationStatus === 'done') return 'today';
    if (isHoldOrTimerRecord(item) && t > 0 && now >= t) return 'today';
    if (item.planDate && /^\d{4}-\d{2}-\d{2}$/.test(item.planDate)) {
      return horizonFromIso(item.planDate);
    }
    if (item.horizon === 'today' || item.horizon === 'tomorrow' || item.horizon === 'week' || item.horizon === 'backlog') {
      return item.horizon;
    }
    if (item.priority === 'p1') return 'today';
    if (t > 0) {
      return horizonFromIso(epochToIsoLocal(t));
    }
    if (item.category === 'ideas' || item.category === 'want_to_do' || item.kind === 'parked') {
      return 'backlog';
    }
    return 'today';
  }

  function matchesPlanDateFilter(r, targetIso, now = Date.now()) {
    if (!targetIso || targetIso === 'all') return true;
    const baseIso = todayIso();
    const tomorrowIso = shiftIsoDate(baseIso, 1);
    const rIso = itemIsoDate(r);
    if (rIso === targetIso) return true;
    if (targetIso === baseIso) {
      if (isCarriedOverItem(r, now)) return false;
      if (isHoldOrTimerRecord(r) && Number(r.matureAt || r.dueAt || 0) > 0 && now >= Number(r.matureAt || r.dueAt || 0)) {
        return true;
      }
      if (r.delegationStatus === 'done') return true;
      if (!rIso && getEffectiveHorizon(r, now) === 'today') return true;
    }
    if (targetIso === tomorrowIso && !rIso && getEffectiveHorizon(r, now) === 'tomorrow') {
      return true;
    }
    return false;
  }

  function formatCountdown(targetAt, now = Date.now()) {
    if (!targetAt) return 'Parked';
    const diff = targetAt - now;
    if (diff <= 0) return 'Ready Now';
    const mins = Math.ceil(diff / 60000);
    if (mins < 60) return `${mins}m`;
    const hrs = Math.floor(diff / 3600000);
    if (hrs < 48) {
      const remM = Math.floor((diff % 3600000) / 60000);
      return remM > 0 ? `${hrs}h ${remM}m` : `${hrs}h`;
    }
    const days = Math.floor(diff / 86400000);
    const remH = Math.floor((diff % 86400000) / 3600000);
    return remH > 0 ? `${days}d ${remH}h` : `${days}d`;
  }

  /* ============================================================================
     RFC 8291 (aes128gcm) + RFC 8292 (VAPID) WEB PUSH ENGINE
     ============================================================================ */
  function b64UrlToU8(b64u) {
    const pad = '='.repeat((4 - (b64u.length % 4)) % 4);
    const b64 = (b64u + pad).replace(/-/g, '+').replace(/_/g, '/');
    const raw = atob(b64);
    const out = new Uint8Array(raw.length);
    for (let i = 0; i < raw.length; i++) out[i] = raw.charCodeAt(i);
    return out;
  }

  function u8ToB64Url(u8) {
    let bin = '';
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '');
  }

  function u8ToB64(u8) {
    let bin = '';
    for (let i = 0; i < u8.length; i++) bin += String.fromCharCode(u8[i]);
    return btoa(bin);
  }

  function concatU8(...arrays) {
    const total = arrays.reduce((acc, a) => acc + a.length, 0);
    const res = new Uint8Array(total);
    let off = 0;
    for (const a of arrays) {
      res.set(a, off);
      off += a.length;
    }
    return res;
  }

  async function signVapid(endpoint, customExpSec = 0) {
    const u = new URL(endpoint);
    const aud = `${u.protocol}//${u.host}`;
    const exp = customExpSec > 0 ? Math.floor(customExpSec) : Math.floor(Date.now() / 1000) + 12 * 3600;
    const enc = new TextEncoder();
    const hdr = u8ToB64Url(enc.encode(JSON.stringify({ typ: 'JWT', alg: 'ES256' })));
    const pay = u8ToB64Url(
      enc.encode(JSON.stringify({ aud, exp, sub: 'mailto:hussein@bhfirms.com' }))
    );
    const unsigned = `${hdr}.${pay}`;
    const key = await crypto.subtle.importKey(
      'jwk',
      VAPID_PRIVATE_JWK,
      { name: 'ECDSA', namedCurve: 'P-256' },
      false,
      ['sign']
    );
    const sig = new Uint8Array(
      await crypto.subtle.sign(
        { name: 'ECDSA', hash: 'SHA-256' },
        key,
        enc.encode(unsigned)
      )
    );
    return `vapid t=${unsigned}.${u8ToB64Url(sig)}, k=${VAPID_PUBLIC_B64}`;
  }

  async function hkdfExtractAndExpand(salt, ikm, info, len) {
    const keyHmac = await crypto.subtle.importKey(
      'raw',
      salt,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const prk = new Uint8Array(await crypto.subtle.sign('HMAC', keyHmac, ikm));
    const prkKey = await crypto.subtle.importKey(
      'raw',
      prk,
      { name: 'HMAC', hash: 'SHA-256' },
      false,
      ['sign']
    );
    const out = new Uint8Array(
      await crypto.subtle.sign('HMAC', prkKey, concatU8(info, new Uint8Array([1])))
    );
    return out.slice(0, len);
  }

  async function encryptWebPush(subKeys, payloadObj) {
    const enc = new TextEncoder();
    const uaPub = b64UrlToU8(subKeys.p256dh);
    const authSecret = b64UrlToU8(subKeys.auth);
    const salt = crypto.getRandomValues(new Uint8Array(16));
    const asKeyPair = await crypto.subtle.generateKey(
      { name: 'ECDH', namedCurve: 'P-256' },
      true,
      ['deriveBits']
    );
    const asPubRaw = new Uint8Array(await crypto.subtle.exportKey('raw', asKeyPair.publicKey));
    const uaPubKey = await crypto.subtle.importKey(
      'raw',
      uaPub,
      { name: 'ECDH', namedCurve: 'P-256' },
      false,
      []
    );
    const sharedSecret = new Uint8Array(
      await crypto.subtle.deriveBits({ name: 'ECDH', public: uaPubKey }, asKeyPair.privateKey, 256)
    );
    const keyInfo = concatU8(enc.encode('WebPush: info\0'), uaPub, asPubRaw);
    const ikm = await hkdfExtractAndExpand(authSecret, sharedSecret, keyInfo, 32);
    const cek = await hkdfExtractAndExpand(
      salt,
      ikm,
      enc.encode('Content-Encoding: aes128gcm\0'),
      16
    );
    const nonce = await hkdfExtractAndExpand(
      salt,
      ikm,
      enc.encode('Content-Encoding: nonce\0'),
      12
    );
    const aesKey = await crypto.subtle.importKey('raw', cek, { name: 'AES-GCM' }, false, [
      'encrypt'
    ]);
    const plain = concatU8(enc.encode(JSON.stringify(payloadObj)), new Uint8Array([2]));
    const cipher = new Uint8Array(
      await crypto.subtle.encrypt({ name: 'AES-GCM', iv: nonce }, aesKey, plain)
    );
    const rs = new Uint8Array(4);
    new DataView(rs.buffer).setUint32(0, 4096, false);
    const idlen = new Uint8Array([asPubRaw.length]);
    return u8ToB64(concatU8(salt, rs, idlen, asPubRaw, cipher));
  }

  function getSavedPushSub() {
    try {
      return JSON.parse(localStorage.getItem(PUSH_REG_KEY) || 'null');
    } catch {
      return null;
    }
  }

  function computeCmdDeviceId(endpoint) {
    const ep = String(endpoint || '').trim();
    if (!ep) return 'cmd_dev';
    const h = Math.abs(
      Array.from(ep).reduce((acc, c) => ((acc << 5) - acc + c.charCodeAt(0)) | 0, 0)
    ).toString(36);
    return `cmd_dev_${h}`;
  }

  function getDevicePlatformClass(ua) {
    const s = String(ua || '').toLowerCase();
    if (!s) return '';
    if (s.includes('iphone')) return 'iphone';
    if (s.includes('ipad')) return 'ipad';
    if (s.includes('android')) return 'android';
    if (s.includes('macintosh') || s.includes('mac os')) return 'mac';
    if (s.includes('windows')) return 'windows';
    if (s.includes('linux')) return 'linux';
    return s.slice(0, 32);
  }

  function normalizePushSubEntry(raw) {
    if (!raw || typeof raw !== 'object') return null;
    const endpoint = String(raw.endpoint || raw.subscription?.endpoint || '').trim();
    const p256dh = String(raw.keys?.p256dh || raw.p256dh || raw.subscription?.keys?.p256dh || '').trim();
    const auth = String(raw.keys?.auth || raw.auth || raw.subscription?.keys?.auth || '').trim();
    if (!endpoint || !p256dh || !auth) return null;
    const app = String(raw.app || '').trim();
    const rawId = String(raw.id || '').replace(/[^a-zA-Z0-9_-]/g, '');
    const isCmd =
      !app ||
      app === 'command' ||
      app === 'planner' ||
      rawId.startsWith('cmd_') ||
      rawId.startsWith('pln_');
    const id = isCmd
      ? rawId.startsWith('cmd_') || rawId.startsWith('pln_')
        ? rawId
        : computeCmdDeviceId(endpoint)
      : rawId || computeCmdDeviceId(endpoint);
    return {
      id: id || 'cmd_dev',
      app: app || undefined,
      endpoint,
      p256dh,
      auth,
      keys: { p256dh, auth },
      ua: String(raw.ua || '').slice(0, 140),
      updatedAt: String(raw.updatedAt || '')
    };
  }

  function isPlannerSubDevice(raw) {
    if (!raw || typeof raw !== 'object') return false;
    const app = String(raw.app || '').trim().toLowerCase();
    const id = String(raw.id || '').trim().toLowerCase();
    return app === 'command' || app === 'planner' || id.startsWith('cmd_') || id.startsWith('pln_');
  }

  function isThisDevicePushEnabled() {
    return Boolean(normalizePushSubEntry(getSavedPushSub()));
  }

  // What the screen may call ready: a saved subscription counts only while this browser still allows
  // notifications. One left behind after permission was revoked, reset or blocked is shown as needing setup.
  function plDeviceAlertsReady() {
    return isThisDevicePushEnabled() && getPushPermissionState() === 'granted';
  }

  // A saved subscription this browser can no longer use (permission revoked or reset since it was made).
  function plDeviceSubStale() {
    return isThisDevicePushEnabled() && getPushPermissionState() !== 'granted';
  }

  // The last attempt to set up this device failed (within the last 30 minutes) and nothing was saved.
  function plPushSetupFailed() {
    const e = state.pushSetupError;
    return Boolean(e && Date.now() - Number(e.at || 0) < 30 * 60000);
  }

  // Devices shown as receiving alerts: this browser's own entry is left out while it cannot receive.
  function plShownDeviceCount() {
    const subs = getAllActivePushSubscriptions();
    if (!plDeviceSubStale()) return subs.length;
    const local = normalizePushSubEntry(getSavedPushSub());
    return subs.filter((s) => !local || s.endpoint !== local.endpoint).length;
  }

  function getAllActivePushSubscriptions() {
    const byEndpoint = new Map();
    const rawSaved = normalizePushSubEntry(getSavedPushSub());
    const localReady = Boolean(rawSaved && plPushSubIsMine(rawSaved.endpoint) && getPushPermissionState() === 'granted');
    const localSub = localReady ? rawSaved : null;
    const localPlatform = getDevicePlatformClass(navigator.userAgent || '');
    const staleEndpoint = rawSaved && !localReady ? rawSaved.endpoint : '';
    if (localSub) {
      localSub.app = 'command';
      localSub.ua = String(navigator.userAgent || '').slice(0, 140);
      localSub.updatedAt = new Date().toISOString();
      byEndpoint.set(localSub.endpoint, localSub);
    }
    const cloudList = Array.isArray(state.cloudPushDevices) ? state.cloudPushDevices : [];
    // Strictly filter to Planner ('command' / 'planner') subscriptions — NEVER fall back to THEO workbench devices
    const cmdCloud = cloudList.filter((d) => isPlannerSubDevice(d) && d.prefs?.enabled !== false);
    for (const d of cmdCloud) {
      const norm = normalizePushSubEntry(d);
      if (norm && norm.endpoint !== staleEndpoint && !byEndpoint.has(norm.endpoint)) {
        norm.app = 'command';
        byEndpoint.set(norm.endpoint, norm);
      }
    }
    // Deduplicate by platform class (e.g. one active iPhone subscription) so rotated endpoints don't double-push
    const byPlatform = new Map();
    const unclassed = [];
    for (const sub of byEndpoint.values()) {
      const plat = getDevicePlatformClass(sub.ua);
      if (!plat) {
        if (localSub && localPlatform && sub.endpoint !== localSub.endpoint) continue;
        unclassed.push(sub);
        continue;
      }
      if (localSub && plat === localPlatform && sub.endpoint !== localSub.endpoint) {
        continue;
      }
      const prev = byPlatform.get(plat);
      if (!prev) {
        byPlatform.set(plat, sub);
      } else {
        const prevTs = Date.parse(prev.updatedAt || '') || 0;
        const curTs = Date.parse(sub.updatedAt || '') || 0;
        if (curTs >= prevTs) {
          byPlatform.set(plat, sub);
        }
      }
    }
    return [...byPlatform.values(), ...unclassed];
  }

  const CMD_UNREAD_NOTIFS_URL = './__theo_cmd_unread_notifs.json';

  function formatRelativeNotifTime(ts) {
    const ms = Number(ts || 0);
    if (!ms) return '';
    const diffSec = Math.max(0, Math.floor((Date.now() - ms) / 1000));
    if (diffSec < 45) return 'Just now';
    if (diffSec < 3600) return `${Math.floor(diffSec / 60)}m ago`;
    if (diffSec < 86400) return `${Math.floor(diffSec / 3600)}h ago`;
    return `${Math.floor(diffSec / 86400)}d ago`;
  }

  function saveNotificationInboxState() {
    try {
      localStorage.setItem(
        NOTIF_INBOX_KEY,
        JSON.stringify((state.notifications || []).slice(0, 60))
      );
      localStorage.setItem(
        NOTIF_CHECKED_KEY,
        JSON.stringify((state.checkedNotifKeys || []).slice(-250))
      );
    } catch {}
  }

  function getUncheckedNotifications() {
    return (state.notifications || []).filter((n) => n && !n.checked);
  }

  function syncUnreadCacheToSw(closeOsNotifications = false, checkedTags = []) {
    const items = (state.notifications || []).slice(0, 60);
    const unreadCount = items.filter((n) => n && !n.checked).length;
    try {
      if ('caches' in window) {
        caches
          .open('theo-cmd-nav-handoff-v1')
          .then((cache) =>
            cache.put(
              CMD_UNREAD_NOTIFS_URL,
              new Response(JSON.stringify({ updatedAt: Date.now(), items }), {
                headers: {
                  'Content-Type': 'application/json',
                  'Cache-Control': 'no-store'
                }
              })
            )
          )
          .catch(() => {});
      }
    } catch {}
    try {
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'sync-unread-notifs',
          items,
          unreadCount,
          closeOsNotifications: Boolean(closeOsNotifications),
          checkedTags: Array.isArray(checkedTags) ? checkedTags : []
        });
      }
    } catch {}
  }

  function updateAppBadgeCount(closeOsNotifications = false, checkedTags = []) {
    const unchecked = getUncheckedNotifications();
    const count = unchecked.length;

    const badgeEl = document.getElementById('push-count-badge');
    const pushBtn = document.getElementById('btn-push-toggle');
    const pDot = document.getElementById('push-dot');
    const thisArmed = plDeviceAlertsReady();
    const totalArmed = plShownDeviceCount();

    if (badgeEl) {
      if (count > 0) {
        badgeEl.hidden = false;
        badgeEl.textContent = count > 99 ? '99+' : String(count);
      } else {
        badgeEl.hidden = true;
        badgeEl.textContent = '0';
      }
    }
    if (pushBtn) {
      pushBtn.classList.toggle('has-unread-notifs', count > 0);
      pushBtn.title =
        count > 0
          ? `🔴 ${count} Unchecked Notification${count === 1 ? '' : 's'} — Tap to view & clear`
          : thisArmed
            ? `🔔 Planner Push Active on this device (${totalArmed} Planner device${totalArmed === 1 ? '' : 's'} armed) — Tap for Notification Center`
            : '🔕 Tap to enable Planner Lock-Screen Push Notifications on this device';
      pushBtn.setAttribute(
        'aria-label',
        `Alerts${count > 0 ? `, ${count} unread` : ''}${thisArmed ? '' : ', not set up on this device'}`
      );
    }
    if (pDot) {
      pDot.hidden = count > 0 || totalArmed === 0;
      pDot.style.background = thisArmed ? 'var(--emerald)' : 'var(--brass)';
    }

    document.title = 'Planner';

    // Native iOS Home Screen / Android / Desktop App Icon Red Badge (W3C Badging API)
    try {
      if (typeof navigator !== 'undefined') {
        if (count > 0 && typeof navigator.setAppBadge === 'function') {
          navigator.setAppBadge(count).catch(() => {});
        } else if (count === 0 && typeof navigator.clearAppBadge === 'function') {
          navigator.clearAppBadge().catch(() => {});
        } else if (count === 0 && typeof navigator.setAppBadge === 'function') {
          navigator.setAppBadge(0).catch(() => {});
        }
      }
    } catch {}

    syncUnreadCacheToSw(closeOsNotifications, checkedTags);
  }

  function recordNotificationItem(rawPayload, opts = {}) {
    if (!rawPayload || typeof rawPayload !== 'object') return null;
    const tag = String(rawPayload.tag || rawPayload.id || `theo-cmd-notif-${Date.now()}`).trim();
    const id = String(rawPayload.id || tag).trim();
    const isPrayer = Boolean(
      rawPayload.openPrayer ||
        rawPayload.tab === 'prayers' ||
        rawPayload.tab === 'prayer' ||
        tag.includes('prayer')
    );
    const taskId = String(rawPayload.taskId || rawPayload.reminderId || '').trim();
    const tab = isPrayer
      ? 'prayers'
      : normalizeCommandTab(rawPayload.tab || (taskId ? 'tasks' : 'planning'));
    const url =
      rawPayload.url && rawPayload.url !== './'
        ? String(rawPayload.url)
        : isPrayer
          ? './?tab=prayers'
          : taskId
            ? `./?tab=${encodeURIComponent(tab)}&taskId=${encodeURIComponent(taskId)}`
            : `./?tab=${encodeURIComponent(tab)}`;

    const checked = Boolean(opts.checked);
    const item = {
      id,
      tag,
      alertKey: String(rawPayload.alertKey || id),
      title: String(rawPayload.title || 'Planner'),
      body: String(rawPayload.body || 'Tap to open in Planner.'),
      tab,
      taskId,
      openPrayer: isPrayer,
      url,
      ts: Number(rawPayload.ts || Date.now()),
      checked
    };

    if (!checked && Array.isArray(state.checkedNotifKeys)) {
      // If a brand-new notification fires with this id/tag, un-suppress it
      state.checkedNotifKeys = state.checkedNotifKeys.filter(
        (k) => k !== item.id && k !== item.tag && k !== item.alertKey
      );
    }

    const filtered = (state.notifications || []).filter(
      (x) => x && x.id !== item.id && x.tag !== item.tag
    );
    state.notifications = [item, ...filtered].slice(0, 60);
    saveNotificationInboxState();
    updateAppBadgeCount(false);
    return item;
  }

  function markNotificationsChecked(predicate, closeOs = true) {
    if (typeof predicate !== 'function') return 0;
    const checkedSet = new Set(state.checkedNotifKeys || []);
    const checkedTags = [];
    let markedCount = 0;

    for (const n of state.notifications || []) {
      if (!n) continue;
      if (predicate(n)) {
        if (!n.checked) {
          n.checked = true;
          markedCount++;
        }
        if (n.id) checkedSet.add(n.id);
        if (n.tag) {
          checkedSet.add(n.tag);
          checkedTags.push(n.tag);
        }
        if (n.alertKey) checkedSet.add(n.alertKey);
      }
    }

    state.checkedNotifKeys = Array.from(checkedSet).slice(-250);
    saveNotificationInboxState();
    const remainingUnread = getUncheckedNotifications().length;
    updateAppBadgeCount(closeOs || remainingUnread === 0, checkedTags);
    return markedCount;
  }

  function markAllNotificationsChecked() {
    const checkedSet = new Set(state.checkedNotifKeys || []);
    const checkedTags = [];
    for (const n of state.notifications || []) {
      if (!n) continue;
      n.checked = true;
      if (n.id) checkedSet.add(n.id);
      if (n.tag) {
        checkedSet.add(n.tag);
        checkedTags.push(n.tag);
      }
      if (n.alertKey) checkedSet.add(n.alertKey);
    }
    state.checkedNotifKeys = Array.from(checkedSet).slice(-250);
    state.sheetOpenedWithUnreadIds = [];
    saveNotificationInboxState();
    updateAppBadgeCount(true, checkedTags);
  }

  function clearNotificationHistory() {
    const checkedSet = new Set(state.checkedNotifKeys || []);
    for (const n of state.notifications || []) {
      if (!n) continue;
      if (n.id) checkedSet.add(n.id);
      if (n.tag) checkedSet.add(n.tag);
      if (n.alertKey) checkedSet.add(n.alertKey);
    }
    state.checkedNotifKeys = Array.from(checkedSet).slice(-250);
    state.notifications = [];
    state.sheetOpenedWithUnreadIds = [];
    saveNotificationInboxState();
    updateAppBadgeCount(true);
  }

  function isAutoSeededDefaultNotif(n) {
    if (!n || typeof n !== 'object') return false;
    const id = String(n.id || '');
    const tag = String(n.tag || '');
    const alertKey = String(n.alertKey || '');
    if (tag.includes('-test-')) return false;
    return (
      id.startsWith('prayer_') ||
      alertKey.startsWith('prayer_') ||
      tag.startsWith('prayer-') ||
      tag.startsWith('cmd-morning-') ||
      tag.startsWith('cmd-evening-')
    );
  }

  function pruneUnarmedDefaultNotifications() {
    if (hasPairedStoreKey() || isThisDevicePushEnabled()) return false;
    const prev = Array.isArray(state.notifications) ? state.notifications : [];
    const next = prev.filter((n) => !isAutoSeededDefaultNotif(n));
    if (next.length === prev.length) return false;
    state.notifications = next;
    saveNotificationInboxState();
    updateAppBadgeCount(true);
    return true;
  }

  function seedUncheckedDueNotifications() {
    pruneUnarmedDefaultNotifications();
    if (!hasPairedStoreKey() && !isThisDevicePushEnabled()) return;
    const nowMs = Date.now();
    const checkedSet = new Set(state.checkedNotifKeys || []);
    const existingIds = new Set(
      (state.notifications || [])
        .flatMap((n) => (n ? [n.id, n.tag, n.alertKey] : []))
        .filter(Boolean)
    );
    let added = false;

    for (const item of state.reminders || []) {
      if (!item || !item.id || item.completed || item.deleted) continue;

      // 1. Matured / Due Wait Timers & Explicit Alarms within the last 48h
      const targetAt = Number(item.matureAt || item.dueAt || 0);
      const isActionableDue = isHoldOrTimerRecord(item) || Boolean(item.hasAlarm);
      if (isActionableDue && targetAt > 0 && nowMs >= targetAt && nowMs - targetAt < 48 * 3600 * 1000) {
        const alertKey = `due_${item.id}_${targetAt}`;
        const tag = `cmd-timer-${item.id}`;
        if (!checkedSet.has(alertKey) && !checkedSet.has(tag) && !existingIds.has(alertKey) && !existingIds.has(tag)) {
          const payload = buildTaskNotificationPayload(item);
          state.notifications.unshift({
            id: alertKey,
            tag: payload.tag || tag,
            alertKey,
            title: payload.title,
            body: payload.body,
            tab: payload.tab || 'tasks',
            taskId: item.id,
            openPrayer: false,
            url: payload.url || `./?tab=tasks&taskId=${encodeURIComponent(item.id)}`,
            ts: targetAt,
            checked: false
          });
          existingIds.add(alertKey);
          existingIds.add(tag);
          added = true;
        }
      }

      // 2. Staff Delegation Updates (Seen / Working / Done) within the last 48h
      const st = item.delegationStatus || '';
      const staffTs = item.staffUpdatedAt ? new Date(item.staffUpdatedAt).getTime() : 0;
      if (
        (st === 'seen' || st === 'working' || st === 'done') &&
        staffTs > 0 &&
        nowMs - staffTs < 48 * 3600 * 1000
      ) {
        const alertKey = `del_${item.id}_${st}_${staffTs}`;
        const tag = `cmd-del-live-${item.id}-${st}`;
        const legacyTag = `cmd-del-${item.id}-${st}`;
        if (
          !checkedSet.has(alertKey) &&
          !checkedSet.has(tag) &&
          !checkedSet.has(legacyTag) &&
          !existingIds.has(alertKey) &&
          !existingIds.has(tag) &&
          !existingIds.has(legacyTag)
        ) {
          const who = item.assigneeName || 'Team';
          const stTitles = {
            seen: `👀 ${who} saw task`,
            working: `⚙️ ${who} is working on task`,
            done: `✅ ${who} completed task`
          };
          state.notifications.unshift({
            id: alertKey,
            tag,
            alertKey,
            title: stTitles[st] || `👤 ${who} updated task`,
            body: `${item.title}${item.staffNote ? ` · 💬 "${item.staffNote}"` : ''}`,
            tab: 'delegated',
            taskId: item.id,
            openPrayer: false,
            url: `./?tab=delegated&taskId=${encodeURIComponent(item.id)}`,
            ts: staffTs,
            checked: false
          });
          existingIds.add(alertKey);
          existingIds.add(tag);
          added = true;
        }
      }
    }

    // 3. Today's Shia Prayer Times that entered within the last 6h while offline/suspended
    const pCfg = normalizePrayerConfig(state.prayerConfig);
    if (pCfg.enabled && state.notifPrefs.enabled !== false && state.notifPrefs.prayers !== false) {
      const todayStr = todayIso();
      const sched = computeShiaPrayerTimesForDate(todayStr, pCfg);
      for (const p of sched.prayers || []) {
        if (!p.enabled) continue;
        if (nowMs >= p.epochMs && nowMs - p.epochMs < 6 * 3600 * 1000) {
          const tag = `prayer-${todayStr}-${p.id}`;
          const alertKey = `prayer_${todayStr}_${p.id}`;
          if (!checkedSet.has(alertKey) && !checkedSet.has(tag) && !existingIds.has(alertKey) && !existingIds.has(tag)) {
            state.notifications.unshift({
              id: alertKey,
              tag,
              alertKey,
              title: `🕌 ${p.label} Prayer Time · ${p.time24} (${p.arabic})`,
              body: `${p.label} entered at ${p.time24} in ${pCfg.locationName}. ${p.windowNote}.`,
              tab: 'prayers',
              taskId: '',
              openPrayer: true,
              url: './?tab=prayers',
              ts: p.epochMs,
              checked: false
            });
            existingIds.add(alertKey);
            existingIds.add(tag);
            added = true;
          }
        }
      }
    }

    if (added) {
      state.notifications = state.notifications
        .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0))
        .slice(0, 60);
      saveNotificationInboxState();
      updateAppBadgeCount(false);
    }
  }

  async function syncNotificationsWithSwCache() {
    const ownerEp = plOwnerEpoch;
    const allowAutoSeeded = hasPairedStoreKey() || isThisDevicePushEnabled();
    const checkedSet = new Set(state.checkedNotifKeys || []);
    const byKey = new Map();
    let changed = false;
    for (const n of state.notifications || []) {
      if (!n || !(n.id || n.tag)) continue;
      if (!allowAutoSeeded && isAutoSeededDefaultNotif(n)) {
        changed = true;
        continue;
      }
      byKey.set(n.tag || n.id, n);
    }

    try {
      if ('caches' in window) {
        const cache = await caches.open('theo-cmd-nav-handoff-v1');
        const res = await cache.match(CMD_UNREAD_NOTIFS_URL);
        if (res) {
          const parsed = await res.json().catch(() => null);
          const list = Array.isArray(parsed)
            ? parsed
            : Array.isArray(parsed?.items)
              ? parsed.items
              : [];
          for (const raw of list) {
            if (!raw || typeof raw !== 'object') continue;
            const k = String(raw.tag || raw.id || '').trim();
            if (!k) continue;
            if (!allowAutoSeeded && isAutoSeededDefaultNotif(raw)) {
              changed = true;
              continue;
            }
            const existing = byKey.get(k);
            const isChecked = Boolean(
              raw.checked ||
                checkedSet.has(raw.id) ||
                checkedSet.has(raw.tag) ||
                (raw.alertKey && checkedSet.has(raw.alertKey))
            );
            if (!existing) {
              byKey.set(k, {
                id: String(raw.id || k),
                tag: String(raw.tag || k),
                alertKey: String(raw.alertKey || raw.id || k),
                title: String(raw.title || 'Planner'),
                body: String(raw.body || 'Tap to open in Planner.'),
                tab: normalizeCommandTab(raw.tab || (raw.openPrayer ? 'prayers' : 'planning')),
                taskId: String(raw.taskId || ''),
                openPrayer: Boolean(raw.openPrayer),
                url: String(raw.url || './'),
                ts: Number(raw.ts || Date.now()),
                checked: isChecked
              });
              changed = true;
            } else if (Number(raw.ts || 0) > Number(existing.ts || 0) && !isChecked) {
              existing.ts = Number(raw.ts);
              existing.title = String(raw.title || existing.title);
              existing.body = String(raw.body || existing.body);
              existing.checked = false;
              changed = true;
            }
          }
        }
      }
    } catch {}

    // Also inspect any active OS notifications currently shown by the Service Worker
    try {
      if ('serviceWorker' in navigator && navigator.serviceWorker.controller) {
        const reg = await navigator.serviceWorker.ready;
        if (reg && typeof reg.getNotifications === 'function') {
          const activeOs = await reg.getNotifications();
          for (const osNotif of activeOs) {
            const k = String(osNotif.tag || '').trim();
            if (!k) continue;
            if (!allowAutoSeeded && isAutoSeededDefaultNotif({ tag: k })) {
              try {
                osNotif.close();
              } catch {}
              changed = true;
              continue;
            }
            if (byKey.has(k) || checkedSet.has(k)) continue;
            const d = osNotif.data || {};
            byKey.set(k, {
              id: k,
              tag: k,
              alertKey: k,
              title: String(osNotif.title || 'Planner'),
              body: String(osNotif.body || 'Tap to open in Planner.'),
              tab: normalizeCommandTab(d.tab || (d.openPrayer ? 'prayers' : 'planning')),
              taskId: String(d.taskId || ''),
              openPrayer: Boolean(d.openPrayer),
              url: String(d.url || './'),
              ts: Number(d.ts || Date.now()),
              checked: false
            });
            changed = true;
          }
        }
      }
    } catch {}

    // Read for one sign-in: after a sign-out or another sign-in it is dropped, never merged into the next owner.
    if (ownerEp !== plOwnerEpoch || plOwnerBlocked) return;
    if (changed) {
      state.notifications = Array.from(byKey.values())
        .sort((a, b) => Number(b.ts || 0) - Number(a.ts || 0))
        .slice(0, 60);
      saveNotificationInboxState();
    }
    updateAppBadgeCount(!allowAutoSeeded);
  }

  // Alert setup lives behind the bell; there is no standing setup banner in the agenda.
  function updatePushHudState() {
    const bell = document.getElementById('btn-push-toggle');
    if (bell) bell.classList.toggle('needs-setup', !plDeviceAlertsReady());
    updateAppBadgeCount(false);
  }

  function getPushPermissionState() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) return 'unsupported';
    return Notification.permission || 'default';
  }

  function buildTaskNotificationPayload(item) {
    const isDel = Boolean(item.isDelegated || item.assigneeName || item.category === 'people');
    const cat = String(item.category || 'work');
    const isHold = Boolean(
      item.matureAt > 0 ||
        item.kind === 'wait' ||
        cat === 'verify' ||
        cat === 'shipping' ||
        cat === 'payments'
    );
    let prefix = '⏰ Task Due';
    if (cat === 'verify') prefix = '🔍 Verify on App';
    else if (cat === 'shipping') prefix = '📦 Shipping Timer Ready';
    else if (cat === 'payments') prefix = '💸 Payment Hold Matured';
    else if (isDel) prefix = `👤 Follow-Up Due (${item.assigneeName || 'Team'})`;
    else if (isHold) prefix = '⏳ Wait Timer Ready';
    else if (item.recur && item.recur !== 'none') {
      prefix = `🔁 ${item.recur === 'weekly' ? 'Weekly' : 'Daily'} Task Due`;
    }

    const targetTab = isDel ? 'delegated' : 'tasks';
    const amtStr = Number(item.amount || 0) > 0 ? `$${fmtInt(item.amount)} · ` : '';
    const subStr = item.subTag ? `${item.subTag} · ` : '';
    return {
      title: `${prefix} — ${String(item.title || 'Task').slice(0, 44)}`,
      body: `${amtStr}${subStr}Tap to open in Planner.`,
      tag: `cmd-timer-${item.id}`,
      tab: targetTab,
      taskId: item.id,
      url: `./?tab=${targetTab}&taskId=${encodeURIComponent(item.id)}`,
      requireInteraction: true
    };
  }

  async function buildOwnerPushTargets(customExpSec = 0) {
    const subs = getAllActivePushSubscriptions();
    if (!subs.length) return [];
    const expSec = customExpSec > 0 ? customExpSec : Math.floor(Date.now() / 1000) + 23 * 3600;
    const out = [];
    for (const sub of subs) {
      if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) continue;
      try {
        const vapid = await signVapid(sub.endpoint, expSec);
        out.push({
          id: sub.id || 'cmd',
          endpoint: sub.endpoint,
          keys: sub.keys,
          vapid,
          expSec
        });
      } catch {}
    }
    return out;
  }

  async function buildPreSignedOwnerPush(title, body, tab = 'delegated', taskId = '', customExpSec = 0) {
    const subs = getAllActivePushSubscriptions();
    const sub = subs[0];
    if (!sub || !sub.endpoint || !sub.keys?.p256dh || !sub.keys?.auth) return null;
    try {
      const expSec = customExpSec > 0 ? customExpSec : Math.floor(Date.now() / 1000) + 23 * 3600;
      const vapid = await signVapid(sub.endpoint, expSec);
      const bodyB64 = await encryptWebPush(sub.keys, {
        title,
        body,
        tag: `cmd-del-${taskId || Date.now()}`,
        tab,
        taskId,
        url: `./?tab=${encodeURIComponent(tab)}${taskId ? `&taskId=${encodeURIComponent(taskId)}` : ''}`,
        requireInteraction: true
      });
      return {
        endpoint: sub.endpoint,
        vapid,
        bodyB64,
        expSec
      };
    } catch {
      return null;
    }
  }

  function loadLocalTaskSchedMap() {
    try {
      return JSON.parse(localStorage.getItem(TASK_SCHED_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function loadLocalPrayerSchedMap() {
    try {
      return JSON.parse(localStorage.getItem(PRAYER_SCHED_KEY) || '{}') || {};
    } catch {
      return {};
    }
  }

  function saveLocalTaskSchedMap(map) {
    try {
      const entries = Object.entries(map || {}).slice(-180);
      localStorage.setItem(TASK_SCHED_KEY, JSON.stringify(Object.fromEntries(entries)));
    } catch {}
  }

  function hasValidArmedTimerExp(storedDoc, targetMs = 0) {
    if (!targetMs) return true;
    if (!storedDoc || typeof storedDoc !== 'object') return false;
    const expSec = Number(storedDoc.expSec || 0);
    const baseSec = Math.floor(Number(targetMs) / 1000);
    if (!baseSec || !expSec) return false;
    return expSec >= baseSec + 600 && expSec <= baseSec + 23 * 3600 + 1800;
  }

  function matchesArmedTimerSpec(storedIdOrDoc, specPrefix, targetMs = 0) {
    const isDoc = storedIdOrDoc && typeof storedIdOrDoc === 'object';
    const storedId = isDoc ? String(storedIdOrDoc.id || '') : String(storedIdOrDoc || '');
    if (!storedId || !specPrefix) return false;
    if (storedId === 'cancelled' || storedId.startsWith('fired_') || storedId.startsWith('failed_')) return false;
    if (storedId.startsWith(`sending_${specPrefix}`)) return true;
    const idOk = storedId === specPrefix || storedId.startsWith(`${specPrefix}__`);
    if (!idOk) return false;
    if (isDoc && targetMs > 0) {
      return hasValidArmedTimerExp(storedIdOrDoc, targetMs);
    }
    return true;
  }

  async function fetchCloudDocsSnapshot() {
    if (isHeadlessQuarantine() || !CLOUD_URL || !CLOUD_KEY) return null;
    try {
      const r = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ key: CLOUD_KEY, op: 'get_control' })
      });
      if (!r.ok) {
        if (r.status === 401) await maybeHandlePlannerHttp401(r);
        return null;
      }
      const store = await r.json();
      return store?.docs || store || null;
    } catch {
      return null;
    }
  }

  const inFlightItemTimers = new Set();
  async function scheduleCloudTimerPush(item, cloudDocs = null, forceReschedule = false) {
    if (isHeadlessQuarantine()) return false;
    if (!item || !item.id || item.completed || item.deleted) return false;
    if (inFlightItemTimers.has(item.id)) return false;
    if (state.notifPrefs.enabled === false) return false;
    const isHold = Boolean(
      item.matureAt > 0 ||
        item.kind === 'wait' ||
        item.category === 'verify' ||
        item.category === 'shipping' ||
        item.category === 'payments'
    );
    if (!isHold && !item.hasAlarm) return false;
    const isDel = Boolean(item.isDelegated || item.assigneeName);
    if (isHold && state.notifPrefs.timers === false) return false;
    if (!isHold && isDel && state.notifPrefs.delegations === false) return false;
    if (!isHold && !isDel && state.notifPrefs.tasks === false) return false;

    const subs = getAllActivePushSubscriptions();
    if (!subs.length || !CLOUD_URL || !CLOUD_KEY) return false;
    const targetAt = Number(item.matureAt || item.dueAt || 0);
    if (!targetAt) return false;
    const delaySec = Math.round((targetAt - Date.now()) / 1000);
    if (delaySec < 5 || delaySec > 25 * 86400) return false;

    inFlightItemTimers.add(item.id);
    // Started for one sign-in: after a sign-out or another sign-in it neither sends nor writes anything.
    const ownerEp = plOwnerEpoch;
    const keyAt = CLOUD_KEY;
    try {
      if (!cloudDocs) {
        cloudDocs = await fetchCloudDocsSnapshot();
      }
      if (ownerEp !== plOwnerEpoch) return false;

      const expSec = Math.floor(targetAt / 1000) + 12 * 3600;
      const payload = buildTaskNotificationPayload(item);
      const localMap = loadLocalTaskSchedMap();
      let armedAny = false;

      // Cancel legacy bare timer_${item.id} key if present so it never double-fires alongside canonical timer_${item.id}_${devShort}
      const legacyBareKey = `timer_${item.id}`;
      if (localMap[legacyBareKey] || (cloudDocs && cloudDocs[legacyBareKey] && cloudDocs[legacyBareKey].id !== 'cancelled')) {
        delete localMap[legacyBareKey];
        fetch(CLOUD_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify({
            key: keyAt,
            op: 'patch',
            patch: { [legacyBareKey]: { id: 'cancelled', updatedAt: new Date().toISOString() } }
          })
        }).catch(() => {});
      }

      for (let i = 0; i < subs.length; i++) {
        if (ownerEp !== plOwnerEpoch) return false;
        const sub = subs[i];
        const devShort = String(sub.id || computeCmdDeviceId(sub.endpoint))
          .replace(/[^a-zA-Z0-9]/g, '')
          .slice(-10);
        const timerKey = `timer_${item.id}_${devShort}`;
        const specPrefix = `${item.id}_${targetAt}_${devShort}`;
        const cloudDoc = cloudDocs?.[timerKey];
        const cloudId = cloudDoc?.id;
        const localId = localMap[timerKey];
        const alreadyInCloud = !forceReschedule && matchesArmedTimerSpec(cloudDoc, specPrefix, targetAt);
        const alreadyInLocal = !forceReschedule && !cloudDocs && matchesArmedTimerSpec(localId, specPrefix);
        if (alreadyInCloud || alreadyInLocal) {
          localMap[timerKey] = cloudId || localId || specPrefix;
          armedAny = true;
          continue;
        }
        const timerId = `${specPrefix}__${randomToken(6)}`;
        try {
          const vapid = await signVapid(sub.endpoint, expSec);
          const bodyB64 = await encryptWebPush(sub.keys, payload);
          if (ownerEp !== plOwnerEpoch) return false;
          const r = await fetch(CLOUD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: JSON.stringify({
              key: keyAt,
              op: 'push_delay',
              timerKey,
              timerId,
              expSec,
              delaySec,
              endpoint: sub.endpoint,
              vapid,
              bodyB64
            })
          });
          if (r.ok) {
            localMap[timerKey] = timerId;
            if (cloudDocs) cloudDocs[timerKey] = { id: timerId, expSec };
            armedAny = true;
          }
        } catch {}
      }
      if (ownerEp !== plOwnerEpoch) return false;
      saveLocalTaskSchedMap(localMap);
      return armedAny;
    } finally {
      inFlightItemTimers.delete(item.id);
    }
  }

  async function cancelCloudTimerPush(itemId) {
    if (isHeadlessQuarantine() || !itemId) return;
    const localMap = loadLocalTaskSchedMap();
    const keysToCancel = [`timer_${itemId}`];
    for (const k of Object.keys(localMap)) {
      if (k === `timer_${itemId}` || k.startsWith(`timer_${itemId}_`)) {
        if (!keysToCancel.includes(k)) keysToCancel.push(k);
        delete localMap[k];
      }
    }
    saveLocalTaskSchedMap(localMap);
    if (!CLOUD_URL || !CLOUD_KEY) return;
    const patch = {};
    for (const k of keysToCancel) {
      patch[k] = { id: 'cancelled', updatedAt: new Date().toISOString() };
    }
    try {
      await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          key: CLOUD_KEY,
          op: 'patch',
          patch
        })
      });
    } catch {}
  }

  let taskScheduleInFlight = false;
  async function scheduleAllActiveTaskCloudPushes(cloudDocs = null, forceReschedule = false) {
    if (isHeadlessQuarantine()) return 0;
    if (taskScheduleInFlight) return 0;
    if (state.notifPrefs.enabled === false || !CLOUD_URL || !CLOUD_KEY) return 0;
    const subs = getAllActivePushSubscriptions();
    if (!subs.length) return 0;
    taskScheduleInFlight = true;
    let count = 0;
    try {
      if (!cloudDocs) {
        cloudDocs = await fetchCloudDocsSnapshot();
      }
      const now = Date.now();
      const candidates = state.reminders.filter((r) => {
        if (!r || !r.id || r.completed || r.deleted) return false;
        const t = Number(r.matureAt || r.dueAt || 0);
        return t > now + 5000 && t - now <= 25 * 86400 * 1000;
      });
      for (const item of candidates.slice(0, 35)) {
        const ok = await scheduleCloudTimerPush(item, cloudDocs, forceReschedule);
        if (ok) count++;
      }
    } catch {} finally {
      taskScheduleInFlight = false;
    }
    return count;
  }

  async function buildPlannerPushSlots() {
    // Planner Morning Radar & Maghrib+30m / Fixed Evening Close briefs are self-armed directly inside
    // TheoStoreRoom._ensureStoreScoreBriefsArmed with live counts so static pre-baked slots are retired.
    return {};
  }

  /* ============================================================================
     SHIA MUSLIM (JA'FARI) ASTRONOMICAL PRAYER TIMES & NOTIFICATION ENGINE
     Computes Fajr (الصبح), Dohor (الظهرين), and Maghrib (المغربين) based on:
     1) Location (Latitude φ, Longitude λ, IANA Timezone Z)
     2) Day of the Year (Julian Date, Solar Declination δ, Equation of Time EoT)
     ============================================================================ */
  const deg2rad = (d) => (d * Math.PI) / 180;
  const rad2deg = (r) => (r * 180) / Math.PI;

  function shiftIsoDate(iso, deltaDays) {
    const [y, m, d] = String(iso || todayIso())
      .split('-')
      .map(Number);
    const dt = new Date(y, (m || 1) - 1, (d || 1) + Number(deltaDays || 0));
    const yy = dt.getFullYear();
    const mm = String(dt.getMonth() + 1).padStart(2, '0');
    const dd = String(dt.getDate()).padStart(2, '0');
    return `${yy}-${mm}-${dd}`;
  }

  function getTimezoneOffsetHoursForDate(year, month, day, timeZone) {
    const utcNoon = new Date(Date.UTC(year, month - 1, day, 12, 0, 0));
    if (timeZone) {
      try {
        const parts = new Intl.DateTimeFormat('en-US', {
          timeZone,
          year: 'numeric',
          month: '2-digit',
          day: '2-digit',
          hour: '2-digit',
          minute: '2-digit',
          second: '2-digit',
          hour12: false
        }).formatToParts(utcNoon);
        const map = {};
        for (const p of parts) map[p.type] = p.value;
        const hr = Number(map.hour === '24' ? 0 : map.hour);
        const asUtc = Date.UTC(
          Number(map.year),
          Number(map.month) - 1,
          Number(map.day),
          hr,
          Number(map.minute),
          Number(map.second)
        );
        return (asUtc - utcNoon.getTime()) / 3600000;
      } catch {}
    }
    const localNoon = new Date(year, month - 1, day, 12, 0, 0);
    return -localNoon.getTimezoneOffset() / 60;
  }

  function computeShiaPrayerTimesForDate(isoDate = todayIso(), customCfg = null) {
    const cfg = normalizePrayerConfig(customCfg || state.prayerConfig);
    const [year, month, day] = String(isoDate || todayIso())
      .split('-')
      .map(Number);
    const lat = Number(cfg.lat);
    const lng = Number(cfg.lng);
    const methodMeta =
      SHIA_METHODS.find((m) => m.id === cfg.method) || SHIA_METHODS[0];
    const tzOffsetHours = getTimezoneOffsetHoursForDate(year, month, day, cfg.timeZone);

    // Day of the year (1..365/366)
    const startOfYearUtc = Date.UTC(year, 0, 0);
    const curDateUtc = Date.UTC(year, month - 1, day);
    const dayOfYear = Math.floor((curDateUtc - startOfYearUtc) / 86400000);
    const isLeapYear = (year % 4 === 0 && year % 100 !== 0) || year % 400 === 0;
    const daysInYear = isLeapYear ? 366 : 365;

    // Julian Date at 00:00 UTC on (year, month, day)
    let Y = year;
    let M = month;
    const D = day;
    if (M <= 2) {
      Y -= 1;
      M += 12;
    }
    const A = Math.floor(Y / 100);
    const B = 2 - A + Math.floor(A / 4);
    const JD =
      Math.floor(365.25 * (Y + 4716)) +
      Math.floor(30.6001 * (M + 1)) +
      D +
      B -
      1524.5;

    const sunPositionAtJd = (jd) => {
      const n = jd - 2451545.0;
      const g = deg2rad((357.529 + 0.98560028 * n) % 360);
      const q = (280.459 + 0.98564736 * n) % 360;
      const L = deg2rad((q + 1.915 * Math.sin(g) + 0.02 * Math.sin(2 * g)) % 360);
      const e = deg2rad(23.439 - 0.00000036 * n);
      const ra = rad2deg(Math.atan2(Math.cos(e) * Math.sin(L), Math.cos(L))) / 15;
      const decl = rad2deg(Math.asin(Math.sin(e) * Math.sin(L)));
      let eqt = q / 15 - ((ra + 24) % 24);
      if (eqt > 12) eqt -= 24;
      if (eqt < -12) eqt += 24;
      return { decl, eqt };
    };

    const baseJd = JD - lng / 360;
    const spNoon = sunPositionAtJd(baseJd + 0.5);
    const noonUtc = 12 - spNoon.eqt - lng / 15;

    const calcHourAngle = (angleDeg, declDeg, fallbackNightHours = 10) => {
      const num =
        -Math.sin(deg2rad(angleDeg)) -
        Math.sin(deg2rad(lat)) * Math.sin(deg2rad(declDeg));
      const den = Math.cos(deg2rad(lat)) * Math.cos(deg2rad(declDeg));
      if (!den || Math.abs(num / den) > 1) {
        // High-latitude angle-based portion fallback
        return (angleDeg / 60) * fallbackNightHours;
      }
      return rad2deg(Math.acos(num / den)) / 15;
    };

    // Sunrise & Sunset first (0.833° horizon depression for refraction + solar radius)
    const spRise = sunPositionAtJd(
      baseJd + (noonUtc - calcHourAngle(0.833, spNoon.decl)) / 24
    );
    const sunriseUtc =
      12 - spRise.eqt - lng / 15 - calcHourAngle(0.833, spRise.decl);

    const spSet = sunPositionAtJd(
      baseJd + (noonUtc + calcHourAngle(0.833, spNoon.decl)) / 24
    );
    const sunsetUtc =
      12 - spSet.eqt - lng / 15 + calcHourAngle(0.833, spSet.decl);

    const nightDurationHrs = Math.max(4, Math.min(20, 24 - (sunsetUtc - sunriseUtc)));

    // 1. Fajr (True Dawn — Subh Sadiq at methodMeta.fajrAngle, e.g. 16° Ja'fari)
    const spFajr = sunPositionAtJd(
      baseJd +
        (noonUtc - calcHourAngle(methodMeta.fajrAngle, spNoon.decl, nightDurationHrs)) /
          24
    );
    const fajrUtc =
      12 -
      spFajr.eqt -
      lng / 15 -
      calcHourAngle(methodMeta.fajrAngle, spFajr.decl, nightDurationHrs) +
      cfg.fajrOffsetMin / 60;

    // 2. Dohor / Dhuhr (Solar Noon / Zawal + precaution minute + user offset)
    const dhuhrUtc =
      noonUtc + (methodMeta.dhuhrMin + cfg.dhuhrOffsetMin) / 60;

    // 3. Maghrib (Shia Ja'fari — Eastern Redness passing overhead at methodMeta.maghribAngle, e.g. 4°)
    const spMag = sunPositionAtJd(
      baseJd +
        (noonUtc +
          calcHourAngle(methodMeta.maghribAngle, spNoon.decl, nightDurationHrs)) /
          24
    );
    const maghribUtc =
      12 -
      spMag.eqt -
      lng / 15 +
      calcHourAngle(methodMeta.maghribAngle, spMag.decl, nightDurationHrs) +
      cfg.maghribOffsetMin / 60;

    // Shia Islamic Midnight (Muntasaf al-Layl = midpoint between Astronomical Sunset and Fajr)
    const midnightUtc = sunsetUtc + 0.5 * (fajrUtc + 24 - sunsetUtc);

    const buildSlotTime = (utcHours, allowNextDay = false) => {
      const rawLocalMin = Math.round((utcHours + tzOffsetHours) * 60);
      const dayShift = allowNextDay && rawLocalMin >= 1440 ? 1 : 0;
      const wrappedMin = ((rawLocalMin % 1440) + 1440) % 1440;
      const hh24 = Math.floor(wrappedMin / 60);
      const mm = wrappedMin % 60;
      const time24 = `${String(hh24).padStart(2, '0')}:${String(mm).padStart(2, '0')}`;
      const period = hh24 >= 12 ? 'PM' : 'AM';
      const hh12 = hh24 % 12 || 12;
      const time12 = `${hh12}:${String(mm).padStart(2, '0')} ${period}`;
      const epochMs =
        Date.UTC(year, month - 1, day + dayShift, 0, 0, 0) +
        Math.round((wrappedMin - tzOffsetHours * 60) * 60000);
      return { time24, time12, epochMs, totalLocalMin: wrappedMin };
    };

    const fajrT = buildSlotTime(fajrUtc, false);
    const sunriseT = buildSlotTime(sunriseUtc, false);
    const dhuhrT = buildSlotTime(dhuhrUtc, false);
    const sunsetT = buildSlotTime(sunsetUtc, false);
    const maghribT = buildSlotTime(maghribUtc, false);
    const midnightT = buildSlotTime(midnightUtc, true);

    const prayers = [
      {
        id: 'fajr',
        label: 'Fajr',
        arabic: 'صلاة الصبح',
        icon: '🌅',
        time24: fajrT.time24,
        time12: fajrT.time12,
        epochMs: fajrT.epochMs,
        windowEnd24: sunriseT.time24,
        windowEndMs: sunriseT.epochMs,
        windowNote: `True Dawn (${methodMeta.fajrAngle}°) · Sunrise (الشروق) at ${sunriseT.time24}`,
        enabled: Boolean(cfg.notifyFajr),
        offsetMin: cfg.fajrOffsetMin
      },
      {
        id: 'dhuhr',
        label: 'Dohor',
        arabic: 'صلاة الظهرين',
        icon: '☀️',
        time24: dhuhrT.time24,
        time12: dhuhrT.time12,
        epochMs: dhuhrT.epochMs,
        windowEnd24: sunsetT.time24,
        windowEndMs: sunsetT.epochMs,
        windowNote: `Solar Noon (Zawal · Dhuhr & Asr) · Sunset at ${sunsetT.time24}`,
        enabled: Boolean(cfg.notifyDhuhr),
        offsetMin: cfg.dhuhrOffsetMin
      },
      {
        id: 'maghrib',
        label: 'Maghrib',
        arabic: 'صلاة المغربين',
        icon: '🌙',
        time24: maghribT.time24,
        time12: maghribT.time12,
        epochMs: maghribT.epochMs,
        windowEnd24: midnightT.time24,
        windowEndMs: midnightT.epochMs,
        windowNote: `Eastern Redness (${methodMeta.maghribAngle}° after Sunset ${sunsetT.time24}) · Midnight ${midnightT.time24}`,
        enabled: Boolean(cfg.notifyMaghrib),
        offsetMin: cfg.maghribOffsetMin
      }
    ];

    return {
      isoDate,
      dayOfYear,
      daysInYear,
      tzOffsetHours,
      declinationDeg: Number(spNoon.decl.toFixed(2)),
      eqtMinutes: Number((spNoon.eqt * 60).toFixed(1)),
      method: methodMeta,
      locationName: cfg.locationName,
      lat,
      lng,
      timeZone: cfg.timeZone,
      fajr: prayers[0],
      sunrise: sunriseT,
      dhuhr: prayers[1],
      sunset: sunsetT,
      maghrib: prayers[2],
      midnight: midnightT,
      prayers
    };
  }

  function getNextShiaPrayerStatus(nowMs = Date.now()) {
    const todayStr = todayIso();
    const tomorrowStr = shiftIsoDate(todayStr, 1);
    const todaySched = computeShiaPrayerTimesForDate(todayStr);
    const tomorrowSched = computeShiaPrayerTimesForDate(tomorrowStr);

    let justEntered = null;
    let currentWindow = null;
    for (const p of todaySched.prayers) {
      if (nowMs >= p.epochMs && nowMs - p.epochMs <= 25 * 60000) {
        justEntered = { ...p, isoDate: todayStr };
      }
      if (nowMs >= p.epochMs && nowMs < p.windowEndMs) {
        currentWindow = { ...p, isoDate: todayStr };
      }
    }

    let nextPrayer = todaySched.prayers.find((p) => p.epochMs > nowMs);
    let nextIsTomorrow = false;
    if (!nextPrayer) {
      nextPrayer = { ...tomorrowSched.fajr, isoDate: tomorrowStr, isTomorrow: true };
      nextIsTomorrow = true;
    } else {
      nextPrayer = { ...nextPrayer, isoDate: todayStr, isTomorrow: false };
    }

    return {
      todaySched,
      tomorrowSched,
      justEntered,
      currentWindow,
      nextPrayer,
      nextIsTomorrow
    };
  }

  // Shared Web Audio Context (unlocked on user tap per PWA.md §4.4)
  let sharedAudioCtx = null;
  function ensureAudioUnlocked() {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return null;
    try {
      const Ctx = window.AudioContext || window.webkitAudioContext;
      if (!Ctx) return null;
      if (!sharedAudioCtx) sharedAudioCtx = new Ctx();
      if (sharedAudioCtx.state === 'suspended') {
        sharedAudioCtx.resume().catch(() => {});
      }
      return sharedAudioCtx;
    } catch {
      return null;
    }
  }

  function playPrayerChime() {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;
    if (state.prayerConfig && state.prayerConfig.chime === false) return;
    if (state.notifPrefs && state.notifPrefs.chime === false) return;
    try {
      const ctx = ensureAudioUnlocked();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Gentle, resonantHijaz/spiritual chord progression (D4 - F#4 - A4 - D5)
      const notes = [293.66, 369.99, 440.0, 587.33];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'sine';
        osc.frequency.setValueAtTime(freq, now + i * 0.14);
        gain.gain.setValueAtTime(0.08, now + i * 0.14);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.14 + 0.55);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.14);
        osc.stop(now + i * 0.14 + 0.58);
      });
    } catch {}
  }

  function playTaskChime() {
    if (typeof navigator !== 'undefined' && navigator.webdriver) return;
    if (state.notifPrefs && state.notifPrefs.chime === false) return;
    try {
      const ctx = ensureAudioUnlocked();
      if (!ctx) return;
      const now = ctx.currentTime;
      // Crisp executive 2-tone chime (C5 -> G5)
      const notes = [523.25, 783.99];
      notes.forEach((freq, i) => {
        const osc = ctx.createOscillator();
        const gain = ctx.createGain();
        osc.type = 'triangle';
        osc.frequency.setValueAtTime(freq, now + i * 0.11);
        gain.gain.setValueAtTime(0.08, now + i * 0.11);
        gain.gain.exponentialRampToValueAtTime(0.0001, now + i * 0.11 + 0.35);
        osc.connect(gain);
        gain.connect(ctx.destination);
        osc.start(now + i * 0.11);
        osc.stop(now + i * 0.11 + 0.38);
      });
    } catch {}
  }

  function showLocalSwNotification(payload, opts = {}) {
    try {
      if (!opts.skipInbox) recordNotificationItem(payload, { checked: false });
      // When Web Push is active on this device, OS banners arrive via the Service Worker push event.
      // Never fire a second local SW OS notification on top of Web Push unless explicitly forced.
      if (isThisDevicePushEnabled() && !opts.forceLocal) return;
      if (!('Notification' in window) || Notification.permission !== 'granted') return;
      if (navigator.serviceWorker && navigator.serviceWorker.controller) {
        navigator.serviceWorker.controller.postMessage({
          type: 'show-notification',
          payload,
          skipUnread: true
        });
      } else if (navigator.serviceWorker) {
        navigator.serviceWorker.ready
          .then((reg) => {
            const isPrayer = Boolean(payload.openPrayer || payload.tab === 'prayers');
            const isEveningClose = Boolean(payload.openEveningClose);
            reg.showNotification(payload.title || 'Planner', {
              body: payload.body || '',
              icon: './icon-192.png?v=46.1.3',
              badge: './icon-192.png?v=46.1.3',
              tag: payload.tag || 'theo-cmd-notif',
              renotify: false,
              requireInteraction: Boolean(payload.requireInteraction),
              data: {
                url: payload.url || (isPrayer ? './?tab=prayers' : isEveningClose ? './?tab=score&close=1' : './'),
                tab: payload.tab || (isPrayer ? 'prayers' : isEveningClose ? 'score' : 'planning'),
                taskId: payload.taskId || '',
                openPrayer: isPrayer,
                openEveningClose: isEveningClose
              }
            });
          })
          .catch(() => {});
      }
    } catch {}
  }

  function getAlertedPrayersSet() {
    try {
      const arr = JSON.parse(localStorage.getItem(PRAYER_ALERTED_KEY) || '[]');
      return new Set(Array.isArray(arr) ? arr : []);
    } catch {
      return new Set();
    }
  }

  function saveAlertedPrayersSet(set) {
    try {
      localStorage.setItem(PRAYER_ALERTED_KEY, JSON.stringify(Array.from(set).slice(-80)));
    } catch {}
  }

  function checkLivePrayerNotificationsTick() {
    const cfg = normalizePrayerConfig(state.prayerConfig);
    renderPrayerHudPill();
    if (!hasPairedStoreKey() && !isThisDevicePushEnabled()) return;
    if (!cfg.enabled || state.notifPrefs.enabled === false || state.notifPrefs.prayers === false) return;

    const nowMs = Date.now();
    const todayStr = todayIso();
    const sched = computeShiaPrayerTimesForDate(todayStr, cfg);
    const alerted = getAlertedPrayersSet();
    let changed = false;

    for (const p of sched.prayers) {
      if (!p.enabled) continue;

      // 1. Optional pre-prayer reminder
      if (cfg.preRemindMin > 0) {
        const preMs = p.epochMs - cfg.preRemindMin * 60000;
        const preKey = `pre_${todayStr}_${p.id}_${cfg.preRemindMin}`;
        if (nowMs >= preMs && nowMs < p.epochMs && nowMs - preMs < 10 * 60000 && !alerted.has(preKey)) {
          alerted.add(preKey);
          changed = true;
          const title = `${p.icon} ${p.label} in ${cfg.preRemindMin} min · ${p.time24}`;
          const body = `${p.arabic} at ${p.time24} in ${cfg.locationName}. ${p.windowNote}`;
          playPrayerChime();
          showInlineNotice(`${title} (${cfg.locationName})`);
          showLocalSwNotification({
            title,
            body,
            tag: `prayer-${todayStr}-${p.id}-pre`,
            tab: 'prayers',
            openPrayer: true,
            url: './?tab=prayers'
          });
        }
      }

      // 2. Exact prayer entry notification
      const mainKey = `main_${todayStr}_${p.id}_${p.time24}`;
      if (nowMs >= p.epochMs && nowMs - p.epochMs < 20 * 60000 && !alerted.has(mainKey)) {
        alerted.add(mainKey);
        changed = true;
        const title = `🕌 ${p.label} Prayer Time · ${p.time24} (${p.arabic})`;
        const body = `${p.label} has entered in ${cfg.locationName}. ${p.windowNote}. Hayya 'ala Khayr al-'Amal.`;
        playPrayerChime();
        showToast(`🕌 ${p.label} Prayer Time (${p.time24}) — ${cfg.locationName}`);
        showLocalSwNotification({
          title,
          body,
          tag: `prayer-${todayStr}-${p.id}`,
          tab: 'prayers',
          openPrayer: true,
          url: './?tab=prayers',
          requireInteraction: true
        });
      }
    }

    if (changed) {
      saveAlertedPrayersSet(alerted);
      requestBackgroundRender();
    }
  }

  function truncateMorningOutcomeTitle(str, maxChars = 42) {
    const clean = String(str || '').replace(/\s+/g, ' ').trim();
    if (!clean) return 'Outcome';
    const cps = Array.from(clean);
    if (cps.length <= maxChars) return clean;
    return `${cps.slice(0, Math.max(1, maxChars - 1)).join('').trimEnd()}…`;
  }

  function buildLocalMorningBriefBody(iso, refMs = Date.now(), pSched = null) {
    const activeAll = state.reminders.filter((r) => r && !r.completed && !r.deleted);
    const activeTasks = activeAll.filter(
      (r) => r.kind !== 'parked' && r.category !== 'ideas' && r.category !== 'want_to_do'
    );
    const delCount = activeTasks.filter((r) => r.isDelegated || r.assigneeName).length;
    const readyCount = activeAll.filter((r) => isReadyNowItem(r, refMs)).length;
    const matchesIso = (r) => {
      if (isCarriedOverItem(r, refMs)) return false;
      const rIso = itemIsoDate(r);
      if (rIso) return rIso === iso;
      return r.horizon !== 'tomorrow' && r.horizon !== 'week' && r.horizon !== 'backlog';
    };
    const pinnedOutcomes = activeTasks
      .filter((r) => Boolean(r.isFocusOutcome) && matchesIso(r))
      .sort((a, b) => {
        const po = { p1: 0, p2: 1, p3: 2 };
        const pa = po[a.priority || 'p3'] ?? 2;
        const pb = po[b.priority || 'p3'] ?? 2;
        if (pa !== pb) return pa - pb;
        return Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0);
      })
      .slice(0, 3);

    const fajrT = pSched?.fajr?.time24 || '--:--';
    const dhuhrT = pSched?.dhuhr?.time24 || '--:--';
    const maghribT = pSched?.maghrib?.time24 || '--:--';
    const readyPart = readyCount > 0 ? ` · ${readyCount} Ready` : '';
    const prayerPart =
      fajrT && fajrT !== '--:--' ? ` · Fajr ${fajrT} · Dohor ${dhuhrT} · Maghrib ${maghribT}` : '';

    if (pinnedOutcomes.length > 0) {
      const topStr = pinnedOutcomes.map((r) => `★ ${truncateMorningOutcomeTitle(r.title || 'Outcome', 42)}`).join(' · ');
      return `Top ${pinnedOutcomes.length}: ${topStr}${readyPart}${prayerPart}`;
    }
    const dayPlannedCount = activeTasks.filter((r) => matchesIso(r)).length;
    if (dayPlannedCount > 0 || readyCount > 0) {
      return `${dayPlannedCount} planned${readyPart}${delCount > 0 ? ` (${delCount} delegated)` : ''}${prayerPart}`;
    }
    return `${activeTasks.length} active tasks (${delCount} delegated)${prayerPart}`;
  }

  function plInRoutineQuietHours(nowMs = Date.now()) {
    try {
      const A = window.PlannerAutomation;
      const s = typeof plRoutinesState === 'function' ? plRoutinesState() : null;
      if (A && typeof A.inQuietHours === 'function' && s) return Boolean(A.inQuietHours(s, nowMs));
    } catch {}
    return false;
  }

  function checkLiveTaskNotificationsTick() {
    if (state.notifPrefs.enabled === false) return;
    const nowMs = Date.now();
    const quietNow = plInRoutineQuietHours(nowMs);
    const alerted = getAlertedTasksSet();
    let changed = false;
    const routineAlerts = [];

    for (const item of state.reminders) {
      if (!item || !item.id || item.completed || item.deleted) continue;
      const targetAt = Number(item.matureAt || item.dueAt || 0);
      if (!targetAt || nowMs < targetAt) continue;
      if (nowMs - targetAt > 12 * 3600 * 1000) continue;

      const isHold = Boolean(
        item.matureAt > 0 ||
          item.kind === 'wait' ||
          item.category === 'verify' ||
          item.category === 'shipping' ||
          item.category === 'payments'
      );
      if (!isHold && !item.hasAlarm) continue;
      const isDel = Boolean(item.isDelegated || item.assigneeName);
      if (isHold && state.notifPrefs.timers === false) continue;
      if (!isHold && isDel && state.notifPrefs.delegations === false) continue;
      if (!isHold && !isDel && state.notifPrefs.tasks === false) continue;

      const alertKey = `due_${item.id}_${targetAt}`;
      if (alerted.has(alertKey)) continue;
      alerted.add(alertKey);
      changed = true;

      const notif = buildTaskNotificationPayload(item);
      // Explicit personal alarms deliver immediately even during routine quiet hours.
      if (item.hasAlarm && !isHold) {
        playTaskChime();
        showInlineNotice(notif.title, { itemId: item.id });
        showLocalSwNotification(notif);
      } else {
        routineAlerts.push({ notif, itemId: item.id });
      }
    }

    // Also check daily Morning Radar & Evening Close while app is open (only when browser push is NOT armed)
    if (
      (hasPairedStoreKey() || isThisDevicePushEnabled()) &&
      !isThisDevicePushEnabled() &&
      state.notifPrefs.score !== false
    ) {
      const nowLocal = new Date(nowMs);
      const iso = todayIso();
      const hr = nowLocal.getHours();
      const mn = nowLocal.getMinutes();
      const pSchedToday = computeShiaPrayerTimesForDate(iso);
      const mHr = Math.max(5, Math.min(12, Math.round(Number(state.notifPrefs.morningHour || 8))));
      const eveningMode = state.notifPrefs.eveningMode === 'fixed' ? 'fixed' : 'maghrib';
      const offsetMin = Math.max(0, Math.min(120, Math.round(Number(state.notifPrefs.eveningMaghribOffsetMin ?? 30))));
      const eHr = Math.max(17, Math.min(23, Math.round(Number(state.notifPrefs.eveningHour || 21))));
      const eveningTargetMs =
        eveningMode === 'maghrib' && Number(pSchedToday?.maghrib?.epochMs || 0) > 0
          ? Number(pSchedToday.maghrib.epochMs) + offsetMin * 60000
          : new Date(nowLocal.getFullYear(), nowLocal.getMonth(), nowLocal.getDate(), eHr, 0, 0, 0).getTime();

      if (hr === mHr && mn < 20) {
        const mKey = `score_morning_${iso}`;
        const alreadyInInbox = (state.notifications || []).some((n) => n && n.tag === `cmd-morning-${iso}`);
        if (!alerted.has(mKey) && !alreadyInInbox) {
          alerted.add(mKey);
          changed = true;
          routineAlerts.push({
            notif: {
              title: '☀️ Morning Executive & Prayer Brief — Planner',
              body: buildLocalMorningBriefBody(iso, nowMs, pSchedToday),
              tag: `cmd-morning-${iso}`,
              tab: 'planning',
              url: './?tab=planning'
            },
            itemId: ''
          });
        }
      } else if (eveningTargetMs > 0 && nowMs >= eveningTargetMs && nowMs < eveningTargetMs + 20 * 60000) {
        const eKey = `score_evening_${iso}`;
        const alreadyInInbox = (state.notifications || []).some((n) => n && n.tag === `cmd-evening-${iso}`);
        if (!alerted.has(eKey) && !alreadyInInbox) {
          alerted.add(eKey);
          changed = true;
          const sc = computeDayScore(iso);
          routineAlerts.push({
            notif: {
              title: `${eveningMode === 'maghrib' ? '🌙' : '🛡️'} Daily review (${sc.total}%)`,
              body: "Review your score, unfinished plans and tomorrow's priorities.",
              tag: `cmd-evening-${iso}`,
              tab: 'score',
              openEveningClose: true,
              url: './?tab=score&close=1'
            },
            itemId: ''
          });
        }
      }
    }

    if (routineAlerts.length) {
      if (quietNow) {
        for (const entry of routineAlerts) recordNotificationItem(entry.notif, { checked: false });
      } else if (routineAlerts.length === 1) {
        playTaskChime();
        if (routineAlerts[0].itemId) showInlineNotice(routineAlerts[0].notif.title, { itemId: routineAlerts[0].itemId });
        showLocalSwNotification(routineAlerts[0].notif);
      } else {
        playTaskChime();
        for (const entry of routineAlerts) recordNotificationItem(entry.notif, { checked: false });
        const summary = `${routineAlerts.length} Planner routine reminders ready`;
        showInlineNotice(summary, { itemId: routineAlerts[0].itemId || '' });
        showLocalSwNotification({
          title: summary,
          body: routineAlerts.map((e) => e.notif.title).slice(0, 3).join(' · '),
          tag: 'cmd-routine-group',
          tab: routineAlerts[0].notif.tab || 'planning',
          url: routineAlerts[0].notif.url || './?tab=planning'
        }, { skipInbox: true });
      }
    }

    if (changed) {
      saveAlertedTasksSet(alerted);
      requestBackgroundRender();
    }
  }

  let prayerScheduleInFlight = false;
  async function scheduleUpcomingPrayerCloudPushes(cloudDocs = null, forceReschedule = false) {
    if (isHeadlessQuarantine() || prayerScheduleInFlight) return 0;
    const cfg = normalizePrayerConfig(state.prayerConfig);
    if (!cfg.enabled || state.notifPrefs.enabled === false || state.notifPrefs.prayers === false || !CLOUD_URL || !CLOUD_KEY) return 0;
    const subs = getAllActivePushSubscriptions();
    if (!subs.length) return 0;

    prayerScheduleInFlight = true;
    let scheduledCount = 0;
    const ownerEp = plOwnerEpoch; // a sign-in change stops this run from sending or writing anything more
    try {
      if (!cloudDocs) {
        cloudDocs = await fetchCloudDocsSnapshot();
      }
      if (ownerEp !== plOwnerEpoch) return 0;
      let prevLocalMap = {};
      if (!forceReschedule) {
        try {
          prevLocalMap = JSON.parse(localStorage.getItem(PRAYER_SCHED_KEY) || '{}') || {};
        } catch {
          prevLocalMap = {};
        }
      }
      const nextLocalMap = {};

      const nowMs = Date.now();
      const baseIso = todayIso();

      // Schedule upcoming Fajr, Dohor, and Maghrib over today + next 3 full days (4 distinct dow slots)
      for (let d = 0; d < 4; d++) {
        const iso = shiftIsoDate(baseIso, d);
        const [yy, mm, dd] = iso.split('-').map(Number);
        const dow = new Date(Date.UTC(yy, mm - 1, dd)).getUTCDay(); // 0..6
        const sched = computeShiaPrayerTimesForDate(iso, cfg);

        for (const p of sched.prayers) {
          for (const sub of subs) {
            if (ownerEp !== plOwnerEpoch) return scheduledCount;
            const devShort = String(sub.id || sub.endpoint.slice(-12))
              .replace(/[^a-zA-Z0-9]/g, '')
              .slice(-12);

            const preTimerKey = `prayer_d${dow}_pre_${p.id}_${devShort}`;
            const timerKey = `prayer_d${dow}_${p.id}_${devShort}`;

            if (!p.enabled) {
              const cancelPatch = {};
              if (cloudDocs?.[preTimerKey]?.id && cloudDocs[preTimerKey].id !== 'cancelled') {
                cancelPatch[preTimerKey] = { id: 'cancelled', updatedAt: new Date().toISOString() };
              }
              if (cloudDocs?.[timerKey]?.id && cloudDocs[timerKey].id !== 'cancelled') {
                cancelPatch[timerKey] = { id: 'cancelled', updatedAt: new Date().toISOString() };
              }
              if (Object.keys(cancelPatch).length > 0) {
                fetch(CLOUD_URL, {
                  method: 'POST',
                  headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                  body: JSON.stringify({ key: CLOUD_KEY, op: 'patch', ackOnly: true, patch: cancelPatch })
                }).catch(() => {});
              }
              continue;
            }

            // A) Optional Pre-Prayer Reminder
            if (cfg.preRemindMin > 0 && p.enabled) {
              const preTargetMs = p.epochMs - cfg.preRemindMin * 60000;
              const preDelaySec = Math.round((preTargetMs - nowMs) / 1000);
              const preSpecPrefix = `${iso}_pre_${p.id}_${preTargetMs}`;
              const cloudPreDoc = cloudDocs?.[preTimerKey];
              const cloudPreId = cloudPreDoc?.id;
              const localPreId = prevLocalMap[preTimerKey];
              if (preDelaySec >= 10 && preDelaySec <= 4 * 86400) {
                const alreadyInCloud = !forceReschedule && matchesArmedTimerSpec(cloudPreDoc, preSpecPrefix, preTargetMs);
                const alreadyInLocal = !forceReschedule && !cloudDocs && matchesArmedTimerSpec(localPreId, preSpecPrefix);
                if (!alreadyInCloud && !alreadyInLocal) {
                  const preTimerId = `${preSpecPrefix}__${randomToken(6)}`;
                  const expSec = Math.floor(preTargetMs / 1000) + 12 * 3600;
                  const vapid = await signVapid(sub.endpoint, expSec);
                  const bodyB64 = await encryptWebPush(sub.keys, {
                    title: `${p.icon} ${p.label} in ${cfg.preRemindMin} min · ${p.time24}`,
                    body: `${p.arabic} at ${p.time24} in ${cfg.locationName}. ${p.windowNote}`,
                    tag: `prayer-${iso}-${p.id}-pre`,
                    tab: 'prayers',
                    openPrayer: true,
                    url: './?tab=prayers'
                  });
                  const r = await fetch(CLOUD_URL, {
                    method: 'POST',
                    headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                    body: JSON.stringify({
                      key: CLOUD_KEY,
                      op: 'push_delay',
                      timerKey: preTimerKey,
                      timerId: preTimerId,
                      expSec,
                      delaySec: preDelaySec,
                      endpoint: sub.endpoint,
                      vapid,
                      bodyB64
                    })
                  });
                  if (r.ok) {
                    nextLocalMap[preTimerKey] = preTimerId;
                    if (cloudDocs) cloudDocs[preTimerKey] = { id: preTimerId, expSec };
                    scheduledCount++;
                    try {
                      if (ownerEp === plOwnerEpoch) localStorage.setItem(PRAYER_SCHED_KEY, JSON.stringify(nextLocalMap));
                    } catch {}
                    await new Promise((res) => setTimeout(res, 250));
                  }
                } else {
                  nextLocalMap[preTimerKey] = cloudPreId || localPreId || preSpecPrefix;
                  scheduledCount++;
                }
              } else if (cloudPreId && String(cloudPreId).startsWith(`fired_${preSpecPrefix}`)) {
                nextLocalMap[preTimerKey] = cloudPreId;
              }
            }

            // B) Exact Prayer Time Notification
            const delaySec = Math.round((p.epochMs - nowMs) / 1000);
            const specPrefix = `${iso}_${p.id}_${p.epochMs}`;
            const cloudDoc = cloudDocs?.[timerKey];
            const cloudId = cloudDoc?.id;
            const localId = prevLocalMap[timerKey];
            if (delaySec >= 5 && delaySec <= 4 * 86400 && p.enabled) {
              const alreadyInCloud = !forceReschedule && matchesArmedTimerSpec(cloudDoc, specPrefix, p.epochMs);
              const alreadyInLocal = !forceReschedule && !cloudDocs && matchesArmedTimerSpec(localId, specPrefix);

              if (!alreadyInCloud && !alreadyInLocal) {
                const timerId = `${specPrefix}__${randomToken(6)}`;
                const expSec = Math.floor(p.epochMs / 1000) + 12 * 3600;
                const vapid = await signVapid(sub.endpoint, expSec);
                const bodyB64 = await encryptWebPush(sub.keys, {
                  title: `🕌 ${p.label} Prayer Time · ${p.time24} (${p.arabic})`,
                  body: `${p.label} has entered in ${cfg.locationName}. ${p.windowNote}. Hayya 'ala Khayr al-'Amal.`,
                  tag: `prayer-${iso}-${p.id}`,
                  tab: 'prayers',
                  openPrayer: true,
                  url: './?tab=prayers'
                });
                const r = await fetch(CLOUD_URL, {
                  method: 'POST',
                  headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                  body: JSON.stringify({
                    key: CLOUD_KEY,
                    op: 'push_delay',
                    timerKey,
                    timerId,
                    expSec,
                    delaySec,
                    endpoint: sub.endpoint,
                    vapid,
                    bodyB64
                  })
                });
                if (r.ok) {
                  nextLocalMap[timerKey] = timerId;
                  if (cloudDocs) cloudDocs[timerKey] = { id: timerId, expSec };
                  scheduledCount++;
                  try {
                    if (ownerEp === plOwnerEpoch) localStorage.setItem(PRAYER_SCHED_KEY, JSON.stringify(nextLocalMap));
                  } catch {}
                  await new Promise((res) => setTimeout(res, 250));
                }
              } else {
                nextLocalMap[timerKey] = cloudId || localId || specPrefix;
                scheduledCount++;
              }
            } else if (cloudId && String(cloudId).startsWith(`fired_${specPrefix}`)) {
              nextLocalMap[timerKey] = cloudId;
            }
          }
        }
      }

      try {
        if (ownerEp === plOwnerEpoch) localStorage.setItem(PRAYER_SCHED_KEY, JSON.stringify(nextLocalMap));
      } catch {}
    } catch {} finally {
      prayerScheduleInFlight = false;
    }
    return scheduledCount;
  }

  async function sendChannelTestPush(channel = 'prayers') {
    ensureAudioUnlocked();
    if (channel === 'prayers') {
      playPrayerChime();
    } else {
      playTaskChime();
    }

    const status = getNextShiaPrayerStatus();
    const s = status.todaySched;
    const nxt = status.nextPrayer;
    const cd = formatCountdown(nxt.epochMs, Date.now());
    const sc = computeDayScore(todayIso());

    const msgByChannel = {
      prayers: {
        title: `🕌 Shia Prayer Alerts Active · ${s.locationName}`,
        body: `Day ${s.dayOfYear}: Fajr ${s.fajr.time24} · Dohor ${s.dhuhr.time24} · Maghrib ${s.maghrib.time24}. Next: ${nxt.label} (${nxt.time24}) in ${cd}.`,
        tag: `theo-prayer-test-${Date.now()}`,
        tab: 'prayers',
        openPrayer: true,
        url: './?tab=prayers'
      },
      tasks: {
        title: `⏰ Task & Reminder Alerts Active — Planner`,
        body: `All due tasks, recurring items & follow-ups notify directly on Planner.`,
        tag: `cmd-test-tasks-${Date.now()}`,
        tab: 'tasks',
        url: './?tab=tasks'
      },
      timers: {
        title: `⏳ Smart Wait Timers Active — Planner`,
        body: `Verify on App (24h), Shipping countdowns (5d) & Payment holds are armed.`,
        tag: `cmd-test-timers-${Date.now()}`,
        tab: 'tasks',
        url: './?tab=tasks'
      },
      delegations: {
        title: `✅ BHFIRMS Delegation Alerts Active — Planner`,
        body: `Instant lock-screen push when @Team marks a task 👀 Seen, ⚙️ Working, or ✅ Completed.`,
        tag: `cmd-test-del-${Date.now()}`,
        tab: 'delegated',
        url: './?tab=delegated'
      },
      score: {
        title: `🛡️ 100% Discipline Scorecard (${sc.total}% Today)`,
        body: `Start 50% · Do's +${sc.doEarned}% · Don'ts -${sc.dontLost}%. Morning (08:00) & Evening (21:00) briefs armed.`,
        tag: `cmd-test-score-${Date.now()}`,
        tab: 'score',
        url: './?tab=score'
      }
    };

    const msg = msgByChannel[channel] || msgByChannel.prayers;
    showLocalSwNotification(msg);

    const subs = getAllActivePushSubscriptions();
    if (!subs.length || !CLOUD_URL || !CLOUD_KEY) {
      showToast('🔔 Local notification shown! Tap "Enable Push on This Device" for lock-screen push.');
      return;
    }

    showToast('Sending lock-screen Web Push via Planner…');
    let sentOk = 0;
    for (const sub of subs) {
      try {
        const vapid = await signVapid(sub.endpoint);
        const bodyB64 = await encryptWebPush(sub.keys, msg);
        const r = await fetch(CLOUD_URL, {
          method: 'POST',
          headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
          body: JSON.stringify({
            key: CLOUD_KEY,
            op: 'push',
            endpoint: sub.endpoint,
            vapid,
            bodyB64,
            ttl: '3600'
          })
        });
        if (r.ok) sentOk++;
      } catch {}
    }
    if (channel === 'prayers') {
      await scheduleUpcomingPrayerCloudPushes(null, true);
    } else {
      await scheduleAllActiveTaskCloudPushes(null, true);
    }
    showToast(
      sentOk > 0
        ? `🔔 Planner Web Push delivered (${sentOk} device${sentOk === 1 ? '' : 's'}) & cloud timers armed!`
        : '🔔 Local notification displayed & schedule updated.'
    );
  }

  async function sendTestPrayerPush() {
    return sendChannelTestPush('prayers');
  }

  function findNearestPresetCity(lat, lng) {
    let best = null;
    let bestDistKm = Infinity;
    for (const p of PRAYER_LOCATION_PRESETS) {
      const dLat = deg2rad(p.lat - lat);
      const dLng = deg2rad(p.lng - lng);
      const a =
        Math.sin(dLat / 2) ** 2 +
        Math.cos(deg2rad(lat)) * Math.cos(deg2rad(p.lat)) * Math.sin(dLng / 2) ** 2;
      const distKm = 6371 * 2 * Math.atan2(Math.sqrt(a), Math.sqrt(1 - a));
      if (distKm < bestDistKm) {
        bestDistKm = distKm;
        best = p;
      }
    }
    return bestDistKm <= 42 ? best : null;
  }

  function detectPrayerLocationGps(silent = false) {
    if (!('geolocation' in navigator)) {
      if (!silent) showToast('Geolocation is not available in this browser');
      return;
    }
    if (!silent) showToast('📍 Detecting your GPS coordinates for prayer times…');
    navigator.geolocation.getCurrentPosition(
      async (pos) => {
        const lat = Number(pos.coords.latitude.toFixed(4));
        const lng = Number(pos.coords.longitude.toFixed(4));
        const browserTz =
          Intl.DateTimeFormat().resolvedOptions().timeZone || state.prayerConfig.timeZone || 'Asia/Beirut';
        const nearest = findNearestPresetCity(lat, lng);
        let locationName = nearest
          ? `${nearest.label} (GPS)`
          : `GPS (${lat.toFixed(2)}°, ${lng.toFixed(2)}°)`;
        const timeZone = nearest ? nearest.timeZone : browserTz;

        // Optional lightweight reverse-geocode if not near a preset city
        if (!nearest) {
          try {
            const ctrl = new AbortController();
            const t = setTimeout(() => ctrl.abort(), 2500);
            const r = await fetch(
              `https://nominatim.openstreetmap.org/reverse?format=json&lat=${lat}&lon=${lng}&zoom=10`,
              { signal: ctrl.signal }
            );
            clearTimeout(t);
            if (r.ok) {
              const j = await r.json();
              const city =
                j?.address?.city ||
                j?.address?.town ||
                j?.address?.municipality ||
                j?.address?.state ||
                '';
              const country = j?.address?.country || '';
              if (city) {
                locationName = country ? `${city}, ${country} (GPS)` : `${city} (GPS)`;
              }
            }
          } catch {}
        }

        updatePrayerConfig({
          lat,
          lng,
          timeZone,
          locationName,
          autoGps: true
        });
        if (!silent) {
          showToast(`📍 Prayer location updated: ${locationName}`);
        }
      },
      () => {
        if (!silent) {
          showToast('Could not read GPS location — select a city preset or enter coordinates below.');
        }
      },
      { enableHighAccuracy: false, timeout: 7000, maximumAge: 600000 }
    );
  }

  function buildPrayerScheduleSignature(cfg) {
    const c = normalizePrayerConfig(cfg);
    const s = computeShiaPrayerTimesForDate(todayIso(), c);
    return [
      c.enabled ? '1' : '0',
      c.method,
      c.timeZone,
      c.preRemindMin,
      c.notifyFajr ? '1' : '0',
      c.notifyDhuhr ? '1' : '0',
      c.notifyMaghrib ? '1' : '0',
      s.fajr?.time24 || '',
      s.dhuhr?.time24 || '',
      s.maghrib?.time24 || ''
    ].join('|');
  }

  function updatePrayerConfig(patch) {
    const prevSig = buildPrayerScheduleSignature(state.prayerConfig);
    const nextCfg = normalizePrayerConfig({
      ...state.prayerConfig,
      ...patch,
      updatedAt: Date.now()
    });
    const nextSig = buildPrayerScheduleSignature(nextCfg);
    state.prayerConfig = nextCfg;
    saveLocalState();
    renderAll();
    if (prevSig !== nextSig) {
      scheduleUpcomingPrayerCloudPushes(null, false).catch(() => {});
    }
    syncAll().catch(() => {});
  }

  /* ============================================================================
     ADD / UPDATE / DELEGATE TASK ACTIONS
     ============================================================================ */
  function handTaskToTheo(titleText, extraNotes = '') {
    const brief = `[Planner Handoff] ${String(titleText || '').trim()}${extraNotes ? `\nContext: ${extraNotes}` : ''}`;
    try {
      navigator.clipboard?.writeText(brief)?.catch?.(() => {});
    } catch {}
    showToast('Copied brief for THEO');
    try {
      window.open('https://theo.husseinbdeir.workers.dev/?new=claude', '_blank', 'noopener');
    } catch {}
  }

  const MAX_VOICE_RECORD_MS = 45000;
  const MAX_VOICE_BYTES = 1800 * 1024;
  let voiceMediaStream = null;
  let voiceMediaRecorder = null;
  let voiceChunks = [];
  let voiceTickTimer = null;
  let voiceAutoStopTimer = null;
  let voiceShouldDiscard = false;
  let voiceStarting = false;
  let voiceStartAborted = false;

  function formatVoiceElapsed(ms) {
    const secs = Math.max(0, Math.floor(Number(ms || 0) / 1000));
    const m = Math.floor(secs / 60);
    const s = secs % 60;
    return `${m}:${String(s).padStart(2, '0')}`;
  }

  function updateVoiceControlsUi() {
    const btn = document.getElementById('btn-voice-capture');
    const lbl = document.getElementById('mic-rec-label');
    const cancelBtn = document.getElementById('btn-voice-cancel');
    const scanBtn = document.getElementById('btn-image-capture');
    if (scanBtn) {
      scanBtn.hidden = Boolean(state.voiceRecording);
    }
    if (!btn) return;
    btn.classList.toggle('is-recording', Boolean(state.voiceRecording));
    btn.classList.toggle('is-transcribing', Boolean(state.voiceTranscribing));
    btn.disabled = Boolean(state.voiceTranscribing || state.imageScanning);
    if (state.voiceRecording) {
      btn.setAttribute('aria-label', 'Stop recording and transcribe voice note');
      if (lbl) {
        lbl.hidden = false;
        lbl.textContent = formatVoiceElapsed(Date.now() - state.voiceStartedAt);
      }
      if (cancelBtn) cancelBtn.hidden = false;
    } else if (state.voiceTranscribing) {
      btn.setAttribute('aria-label', 'Transcribing voice note');
      if (lbl) {
        lbl.hidden = false;
        lbl.textContent = 'Transcribing…';
      }
      if (cancelBtn) cancelBtn.hidden = true;
    } else {
      btn.setAttribute('aria-label', 'Record voice note to plan');
      if (lbl) {
        lbl.hidden = true;
        lbl.textContent = '0:00';
      }
      if (cancelBtn) cancelBtn.hidden = true;
    }
  }

  function cleanupVoiceStream() {
    if (voiceTickTimer) {
      clearInterval(voiceTickTimer);
      voiceTickTimer = null;
    }
    if (voiceAutoStopTimer) {
      clearTimeout(voiceAutoStopTimer);
      voiceAutoStopTimer = null;
    }
    if (voiceMediaStream) {
      try {
        for (const tr of voiceMediaStream.getTracks()) tr.stop();
      } catch {}
      voiceMediaStream = null;
    }
    voiceMediaRecorder = null;
    state.voiceRecording = false;
    state.voiceStartedAt = 0;
    updateVoiceControlsUi();
  }

  async function blobToBase64(blob) {
    const buf = await blob.arrayBuffer();
    const u8 = new Uint8Array(buf);
    const parts = [];
    const CHUNK = 0x8000;
    for (let i = 0; i < u8.length; i += CHUNK) {
      parts.push(String.fromCharCode(...u8.subarray(i, i + CHUNK)));
    }
    return btoa(parts.join(''));
  }

  function pickVoiceRecorderMime() {
    if (typeof MediaRecorder === 'undefined') return '';
    if (typeof MediaRecorder.isTypeSupported !== 'function') return '';
    for (const c of ['audio/webm;codecs=opus', 'audio/webm', 'audio/mp4', 'audio/ogg;codecs=opus']) {
      try {
        if (MediaRecorder.isTypeSupported(c)) return c;
      } catch {}
    }
    return '';
  }

  function isImageUploadFile(file) {
    if (!file) return false;
    const t = String(file.type || '').toLowerCase();
    if (t.startsWith('image/')) return true;
    return /\.(jpe?g|png|webp|heic|heif)$/i.test(String(file.name || ''));
  }

  function updateScanControlsUi() {
    const btn = document.getElementById('btn-image-capture');
    const lbl = document.getElementById('scan-btn-label');
    const micBtn = document.getElementById('btn-voice-capture');
    if (btn) {
      btn.classList.toggle('is-scanning', Boolean(state.imageScanning));
      btn.disabled = Boolean(state.imageScanning || state.voiceRecording || state.voiceTranscribing);
      btn.setAttribute(
        'aria-label',
        state.imageScanning ? 'Scanning screenshot or receipt' : 'Scan receipt or WhatsApp screenshot to plan'
      );
    }
    if (lbl) {
      lbl.hidden = !state.imageScanning;
    }
    if (micBtn) {
      micBtn.disabled = Boolean(state.voiceTranscribing || state.imageScanning);
    }
  }

  async function downscaleImageForScan(blob) {
    if (typeof createImageBitmap === 'undefined' && typeof Image === 'undefined') {
      const fallbackB64 = await blobToBase64(blob);
      return {
        mime: String(blob.type || 'image/jpeg').split(';')[0] || 'image/jpeg',
        imageB64: fallbackB64,
        thumbDataUrl: ''
      };
    }
    let objUrl = '';
    try {
      let bmp = null;
      let width = 0;
      let height = 0;
      if (typeof createImageBitmap === 'function') {
        try {
          bmp = await createImageBitmap(blob);
          width = bmp.width;
          height = bmp.height;
        } catch {
          bmp = null;
        }
      }
      let imgEl = null;
      if (!bmp) {
        objUrl = URL.createObjectURL(blob);
        imgEl = await new Promise((resolve, reject) => {
          const img = new Image();
          img.onload = () => resolve(img);
          img.onerror = () => reject(new Error('Image decode failed'));
          img.src = objUrl;
        });
        width = imgEl.naturalWidth || imgEl.width || 0;
        height = imgEl.naturalHeight || imgEl.height || 0;
      }
      if (!width || !height) {
        if (bmp && typeof bmp.close === 'function') try { bmp.close(); } catch {}
        const fallbackB64 = await blobToBase64(blob);
        return {
          mime: String(blob.type || 'image/jpeg').split(';')[0] || 'image/jpeg',
          imageB64: fallbackB64,
          thumbDataUrl: ''
        };
      }
      const scale = Math.min(1, 1280 / Math.max(width, height));
      const dstW = Math.max(1, Math.round(width * scale));
      const dstH = Math.max(1, Math.round(height * scale));
      const canvas = document.createElement('canvas');
      canvas.width = dstW;
      canvas.height = dstH;
      const ctx = canvas.getContext('2d');
      ctx.fillStyle = '#FFFFFF';
      ctx.fillRect(0, 0, dstW, dstH);
      ctx.drawImage(bmp || imgEl, 0, 0, dstW, dstH);

      const tScale = Math.min(1, 96 / Math.max(width, height));
      const tW = Math.max(1, Math.round(width * tScale));
      const tH = Math.max(1, Math.round(height * tScale));
      const tCanvas = document.createElement('canvas');
      tCanvas.width = tW;
      tCanvas.height = tH;
      const tCtx = tCanvas.getContext('2d');
      tCtx.fillStyle = '#FFFFFF';
      tCtx.fillRect(0, 0, tW, tH);
      tCtx.drawImage(bmp || imgEl, 0, 0, tW, tH);
      if (bmp && typeof bmp.close === 'function') try { bmp.close(); } catch {}

      const dataUrl = canvas.toDataURL('image/jpeg', 0.84);
      const thumbDataUrl = tCanvas.toDataURL('image/jpeg', 0.72);
      const imageB64 = dataUrl.replace(/^data:[^;]+;base64,/, '');
      return { mime: 'image/jpeg', imageB64, thumbDataUrl };
    } finally {
      if (objUrl) {
        try { URL.revokeObjectURL(objUrl); } catch {}
      }
    }
  }

  function clearScannedDraft(clearInput = false) {
    state.draft.scanNotes = '';
    state.draft.scanMeta = null;
    if (clearInput) {
      state.draft.text = '';
      const capInp = document.getElementById('capture-input');
      if (capInp) {
        capInp.value = '';
        capInp.style.height = 'auto';
      }
    }
    renderLiveAdvisorDrawer();
  }

  async function scanImageBlob(blob) {
    if (!blob) return false;
    if (state.imageScanning) {
      showToast('Already scanning an image — please wait');
      return false;
    }
    if (state.voiceRecording || state.voiceTranscribing) {
      showToast('Finish voice capture before scanning an image');
      return false;
    }
    if (!hasPairedStoreKey() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) {
      showToast('Pair this device first (6-digit code) to scan screenshots');
      return false;
    }
    if (isHeadlessQuarantine() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) {
      showToast('Image scanning disabled in headless mode');
      return false;
    }
    if (blob.size < 100) {
      showToast('Image file is too small');
      return false;
    }
    if (navigator.onLine === false) {
      showToast('Scanning needs a connection. Type the plan instead; it saves on this device.');
      return false;
    }

    state.imageScanning = true;
    updateScanControlsUi();
    let ctrl = null;
    let timer = null;
    const ownerEp = plOwnerEpoch; // a result for an earlier sign-in never lands in the next owner's draft
    const keyAt = CLOUD_KEY;
    try {
      const scaled = await downscaleImageForScan(blob);
      if (ownerEp !== plOwnerEpoch) return false;
      const capInp = document.getElementById('capture-input');
      const hint = String((capInp ? capInp.value : state.draft.text) || '').trim().slice(0, 240);
      ctrl = new AbortController();
      timer = setTimeout(() => ctrl.abort(), 25000);
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          key: keyAt,
          op: 'scan_image',
          mime: scaled.mime,
          imageB64: scaled.imageB64,
          hint
        }),
        signal: ctrl.signal
      });
      const data = await res.json().catch(() => null);
      if (ownerEp !== plOwnerEpoch) return false;
      if (!res.ok || !data?.ok || !data?.planText) {
        showToast(data?.error || data?.summary || 'Could not extract a plan from this image');
        return false;
      }
      const nextText = String(data.planText || '').trim();
      state.draft.text = nextText;
      state.draft.scanNotes = String(data.notes || `Scan: ${nextText}`).trim().slice(0, 1000);
      state.draft.scanMeta = {
        kind: data.extracted?.kind || 'verify',
        amount: data.extracted?.amount || '',
        counterparty: data.extracted?.counterparty || '',
        dateHint: data.extracted?.dateHint || '',
        confidence: data.extracted?.confidence || 'medium',
        thumbDataUrl: scaled.thumbDataUrl || ''
      };
      state.draft.decomposedItems = null;
      state.draft.decomposedForText = '';
      if (capInp) {
        capInp.value = nextText;
        capInp.style.height = 'auto';
        capInp.style.height = `${Math.min(116, Math.max(24, capInp.scrollHeight))}px`;
      }
      renderLiveAdvisorDrawer();
      showToast('Scanned — confirm $ amount & date, then tap Plan');
      return true;
    } catch {
      showToast('Could not reach Vision service — check connection');
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      state.imageScanning = false;
      updateScanControlsUi();
    }
  }

  function isAudioUploadFile(file) {
    if (!file) return false;
    const t = String(file.type || '').toLowerCase();
    if (t.startsWith('audio/')) return true;
    return /\.(m4a|mp3|wav|ogg|webm|aac|caf)$/i.test(String(file.name || ''));
  }

  async function transcribeAudioBlob(blob, mimeHint = '') {
    if (!blob) return false;
    if (state.voiceTranscribing) {
      showToast('Already transcribing — please wait');
      return false;
    }
    if (!hasPairedStoreKey() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) {
      showToast('Pair this device first (6-digit code) to transcribe voice notes');
      return false;
    }
    if (isHeadlessQuarantine() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) {
      showToast('Voice transcription disabled in headless mode');
      return false;
    }
    if (blob.size < 200) {
      showToast('Voice clip too short');
      return false;
    }
    if (blob.size > MAX_VOICE_BYTES) {
      showToast('Audio clip exceeds 1.8 MB (~45s) limit');
      return false;
    }

    state.voiceTranscribing = true;
    updateVoiceControlsUi();

    let ctrl = null;
    let timer = null;
    const ownerEp = plOwnerEpoch;
    const keyAt = CLOUD_KEY;
    try {
      const audioB64 = await blobToBase64(blob);
      const cleanMime = String(mimeHint || blob.type || 'audio/mp4').split(';')[0].trim() || 'audio/mp4';
      ctrl = new AbortController();
      timer = setTimeout(() => ctrl.abort(), 20000);
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          key: keyAt,
          op: 'transcribe_voice',
          mime: cleanMime,
          audioB64
        }),
        signal: ctrl.signal
      });
      const data = await res.json().catch(() => null);
      if (ownerEp !== plOwnerEpoch) return false; // the transcript belongs to an earlier sign-in
      if (!res.ok || !data?.ok || !data?.transcript) {
        showToast(data?.error || data?.summary || 'No clear speech detected');
        return false;
      }
      const transcript = String(data.transcript || '').trim();
      const capInp = document.getElementById('capture-input');
      const prevVal = String((capInp ? capInp.value : state.draft.text) || '').trim();
      const nextVal = prevVal ? `${prevVal}. ${transcript}` : transcript;
      state.draft.text = nextVal;
      state.draft.voiceTranscript = state.draft.voiceTranscript
        ? `${state.draft.voiceTranscript}. ${transcript}`
        : transcript;
      if (state.draft.decomposedForText && state.draft.decomposedForText !== nextVal.trim()) {
        state.draft.decomposedItems = null;
        state.draft.decomposedForText = '';
      }
      if (capInp) {
        capInp.value = nextVal;
        capInp.style.height = 'auto';
        capInp.style.height = `${Math.min(116, Math.max(24, capInp.scrollHeight))}px`;
      }
      renderLiveAdvisorDrawer();
      showToast('Transcribed — review pills or tap Plan');
      return true;
    } catch {
      showToast('Could not reach Whisper service — check connection');
      return false;
    } finally {
      if (timer) clearTimeout(timer);
      state.voiceTranscribing = false;
      updateVoiceControlsUi();
    }
  }

  function stopVoiceCapture(cancel = false) {
    if (voiceStarting) {
      if (cancel) voiceStartAborted = true;
      return;
    }
    if (!state.voiceRecording) return;
    voiceShouldDiscard = Boolean(cancel);
    const rec = voiceMediaRecorder;
    if (voiceTickTimer) {
      clearInterval(voiceTickTimer);
      voiceTickTimer = null;
    }
    if (voiceAutoStopTimer) {
      clearTimeout(voiceAutoStopTimer);
      voiceAutoStopTimer = null;
    }
    if (rec && rec.state !== 'inactive') {
      try {
        rec.stop();
        return;
      } catch {}
    }
    cleanupVoiceStream();
  }

  async function startVoiceCapture() {
    if (voiceStarting || state.voiceRecording || state.voiceTranscribing) return;
    if (!hasPairedStoreKey() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) {
      showToast('Pair this device first (6-digit code) to transcribe voice notes');
      return;
    }
    if (navigator.onLine === false) {
      showToast('Voice notes need a connection. Type the plan instead; it saves on this device.');
      return;
    }
    if (!navigator.mediaDevices?.getUserMedia || typeof MediaRecorder === 'undefined') {
      document.getElementById('capture-audio-file')?.click();
      return;
    }
    voiceStarting = true;
    voiceStartAborted = false;
    try {
      const stream = await navigator.mediaDevices.getUserMedia({ audio: true });
      if (voiceStartAborted) {
        try {
          for (const tr of stream.getTracks()) tr.stop();
        } catch {}
        return;
      }
      const mimeType = pickVoiceRecorderMime();
      const rec = mimeType ? new MediaRecorder(stream, { mimeType }) : new MediaRecorder(stream);
      voiceMediaStream = stream;
      voiceMediaRecorder = rec;
      voiceChunks = [];
      voiceShouldDiscard = false;
      state.voiceRecording = true;
      state.voiceStartedAt = Date.now();
      updateVoiceControlsUi();

      for (const tr of stream.getTracks()) {
        tr.addEventListener('ended', () => {
          if (!state.voiceRecording) return;
          const elapsed = Date.now() - state.voiceStartedAt;
          stopVoiceCapture(elapsed < 800);
        });
      }

      rec.addEventListener('error', () => {
        voiceChunks = [];
        cleanupVoiceStream();
        showToast('Voice recording failed');
      });
      rec.addEventListener('dataavailable', (ev) => {
        if (ev.data && ev.data.size > 0) voiceChunks.push(ev.data);
      });
      rec.addEventListener('stop', async () => {
        const discard = voiceShouldDiscard;
        const recMime = rec.mimeType || mimeType || 'audio/mp4';
        const chunks = voiceChunks.slice();
        voiceChunks = [];
        cleanupVoiceStream();
        if (discard || chunks.length === 0) {
          if (discard) showToast('Voice recording cancelled');
          return;
        }
        const blob = new Blob(chunks, { type: recMime });
        await transcribeAudioBlob(blob, recMime);
      });

      rec.start(250);
      voiceTickTimer = setInterval(updateVoiceControlsUi, 250);
      voiceAutoStopTimer = setTimeout(() => {
        if (state.voiceRecording) stopVoiceCapture(false);
      }, MAX_VOICE_RECORD_MS);
    } catch {
      cleanupVoiceStream();
      showToast('Microphone unavailable — pick an audio file instead');
      document.getElementById('capture-audio-file')?.click();
    } finally {
      voiceStarting = false;
    }
  }

  function toggleVoiceCapture() {
    if (state.voiceTranscribing) return;
    if (state.voiceRecording) stopVoiceCapture(false);
    else startVoiceCapture();
  }

  async function triggerDraftDecomposition() {
    if (state.aiDecomposeBusy) return;
    const rawText = String(
      document.getElementById('capture-input')?.value || state.draft.text || ''
    ).trim();
    if (!rawText) {
      showToast('Type a goal first to break it down');
      return;
    }
    state.draft.text = rawText;
    state.aiDecomposeBusy = true;
    renderLiveAdvisorDrawer();

    let nextItems = null;
    let usedAi = false;
    const ownerEp = plOwnerEpoch;
    const A7 = window.PlannerAssistant;
    const aiPrefs = typeof plAiPrefs === 'function' ? plAiPrefs() : { optIn: false, learningEnabled: true, pilot2Enabled: true };
    const allowRemote = Boolean(aiPrefs.optIn || window.__PLANNER_ALLOW_PAIR_MOCK_FETCH);
    try {
      if (A7?.assistCapture) {
        const assisted = await A7.assistCapture(rawText, {
          prefs: allowRemote ? { ...aiPrefs, optIn: true } : aiPrefs,
          offline: !navigator.onLine,
          now: Date.now(),
          timeZone: state.prayerConfig?.timeZone || 'Asia/Beirut',
          prayerTimesByIso: buildAppPrayerTimesMap(8),
          roster: state.teamRoster,
          existingReminders: state.reminders,
          deletedIds: state.deletedIds,
          lockedIds: [...plReviewLockedIds()],
          learnedRouting: aiPrefs.learningEnabled === false ? { tokens: {}, updatedAt: 0 } : state.learnedRouting,
          learningEnabled: aiPrefs.learningEnabled !== false,
          selectedPlanDate: captureDefaultIso(),
          todayIso: todayIso(),
          remoteCall:
            allowRemote && CLOUD_URL && CLOUD_KEY && (!isHeadlessQuarantine() || window.__PLANNER_ALLOW_PAIR_MOCK_FETCH)
              ? async (payload) => {
                  const ctrl = new AbortController();
                  const t = setTimeout(() => ctrl.abort(), 5000);
                  try {
                    const res = await fetch(CLOUD_URL, {
                      method: 'POST',
                      headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                      body: JSON.stringify({
                        key: CLOUD_KEY,
                        op: 'smart_plan',
                        mode: payload.mode || 'decompose',
                        text: payload.text
                      }),
                      signal: ctrl.signal
                    });
                    if (!res.ok) return null;
                    return await res.json().catch(() => null);
                  } finally {
                    clearTimeout(t);
                  }
                }
              : null
        });
        if (assisted?.usedRemote && Array.isArray(assisted.items) && assisted.items.length > 0) {
          nextItems = assisted.items.map((d) => ({
            ...d,
            horizon: d.planDate ? horizonFromIso(d.planDate) : 'today',
            checklist:
              Array.isArray(d.checklist) && d.checklist.length > 0
                ? d.checklist
                : window.PlannerEngine
                  ? window.PlannerEngine.buildPlaybookSteps(d)
                  : []
          }));
          usedAi = true;
        }
      }
    } catch {}
    const liveDraftText = String(document.getElementById('capture-input')?.value ?? state.draft.text ?? '').trim();
    if (ownerEp !== plOwnerEpoch || liveDraftText !== rawText) {
      state.aiDecomposeBusy = false;
      if (ownerEp === plOwnerEpoch) renderLiveAdvisorDrawer();
      return; // signed out, switched, cancelled, or edited while it ran: never overwrite current draft
    }

    if (!nextItems) {
      const localPlan = planDraftWithEngine(rawText);
      nextItems = (localPlan.items || []).map((it) => ({
        ...it,
        checklist:
          Array.isArray(it.checklist) && it.checklist.length > 0
            ? it.checklist
            : window.PlannerEngine
              ? window.PlannerEngine.buildPlaybookSteps(it)
              : []
      }));
    }

    state.draft.decomposedItems = nextItems;
    state.draft.decomposedForText = rawText;
    state.draft.excludedMultiIdx = {};
    state.draft.multiEdits = null;
    state.draft.multiEditsForText = '';
    state.aiDecomposeBusy = false;
    renderLiveAdvisorDrawer();

    const stepTotal = nextItems.reduce(
      (sum, it) => sum + (Array.isArray(it.checklist) ? it.checklist.length : 0),
      0
    );
    showToast(
      nextItems.length > 1
        ? `Split into ${nextItems.length} sequenced plans${usedAi ? ' (AI)' : ''}`
        : `Generated ${stepTotal} checklist steps${usedAi ? ' (AI)' : ''}`
    );
  }

  function materializePlannedItem(planned, opts = {}) {
    const buId = planned.buId || '';
    const buMeta = BHFIRMS_BUS.find((b) => b.id === buId);
    let assigneeName = planned.assigneeName || '';
    let assigneeId = planned.assigneeId || '';
    // An ID that belongs to a member with another name is not this person's.
    const idMember = assigneeId ? state.teamRoster.find((x) => x.id === assigneeId) : null;
    if (idMember && assigneeName && !rosterSameName(idMember.name, assigneeName)) assigneeId = '';
    if (assigneeId && !assigneeName) {
      const m = state.teamRoster.find((x) => x.id === assigneeId);
      if (m) assigneeName = m.name;
    } else if (assigneeName && !assigneeId) {
      // Shared, Shortcut and relay captures bind a member only when the name is unique; otherwise Confirm owner.
      const m = rosterUniqueByName(assigneeName);
      if (m) assigneeId = m.id;
    }

    const subTag =
      opts.customGroup ||
      (assigneeName ? `${assigneeName}` : '') ||
      planned.appTag ||
      planned.buTag ||
      (buMeta ? buMeta.short : '');

    const id = `rem_${Date.now()}_${Math.random().toString(36).slice(2, 6)}`;
    const isDelegated = Boolean(assigneeName) || Boolean(opts.forceDelegated);
    // No public staff link until the owner explicitly shares or copies it.
    const taskToken = '';
    const category =
      isDelegated && !opts.keepCategory && !planned.categoryOverride
        ? 'people'
        : planned.category || 'work';
    const planDate = planned.planDate || '';
    const dueAt = Number(planned.dueAt || 0);
    const matureAt = Number(planned.matureAt || (planned.isHold ? dueAt : 0));
    const effectiveHorizon =
      planned.horizon ||
      (planDate ? horizonFromIso(planDate) : category === 'ideas' || category === 'want_to_do' ? 'backlog' : 'today');
    const checklist = Array.isArray(planned.checklist)
      ? normalizeChecklistArray(planned.checklist)
      : [];
    const notes = String(opts.notes || planned.notes || '').trim();
    const isParked = effectiveHorizon === 'backlog' && !planDate && !dueAt && !matureAt;
    const daySlot = ['morning', 'afternoon', 'evening'].includes(planned.daySlot)
      ? planned.daySlot
      : category === 'family' || category === 'want_to_do'
        ? 'evening'
        : 'morning';
    const estMin = Math.max(5, Math.min(240, Math.round(Number(planned.estMin || 20))));
    const priority = planned.priority || 'p3';

    const newItem = {
      id,
      title: String(planned.title || '').trim(),
      category,
      customGroup: opts.customGroup || '',
      subTag,
      buId,
      amount: Number(planned.amount || 0),
      priority,
      horizon: effectiveHorizon,
      planDate,
      daySlot,
      estMin,
      estSource: planned.estSource === 'user' ? 'user' : 'inferred', // parsed or default lengths are labelled estimates
      isFocusOutcome: priority === 'p1',
      hasAlarm: Boolean(planned.hasAlarm),
      notes,
      checklist,
      kind: isParked ? 'parked' : planned.isHold ? 'wait' : 'task',
      recur: planned.recur || 'none',
      createdAt: Date.now(),
      updatedAt: Date.now(),
      dueAt,
      matureAt,
      completed: false,
      isDelegated,
      assigneeId,
      assigneeName,
      delegationStatus: isDelegated ? 'assigned' : '',
      taskToken,
      staffNote: '',
      staffUpdatedAt: ''
    };

    if (assigneeName && !state.teamRoster.some((m) => m.name.toLowerCase() === assigneeName.toLowerCase())) {
      state.teamRoster.push({
        id: assigneeId || `tm_${Date.now().toString(36)}`,
        name: assigneeName,
        role: opts.assigneeRole || 'Team Member',
        bu: buId || 'holding',
        phone: opts.assigneePhone || ''
      });
    }
    return newItem;
  }

  var captureSubmitGuard = { sig: '', at: 0 };

  // Dates that cannot exist (31/02, 2026-13-45) are caught before saving instead of being rolled into odd dates.
  function isRealCalendarDate(y, m, d) {
    if (!(m >= 1 && m <= 12 && d >= 1)) return false;
    return d <= new Date(y, m, 0).getDate();
  }

  function findImpossibleDate(text) {
    const s = String(text || '');
    let m;
    const iso = /\b(\d{4})-(\d{1,2})-(\d{1,2})\b/g;
    while ((m = iso.exec(s))) {
      if (!isRealCalendarDate(Number(m[1]), Number(m[2]), Number(m[3]))) return m[0];
    }
    const dm = /(^|[^\d$.,/])(\d{1,2})\/(\d{1,2})(?:\/(\d{2,4}))?(?![\d/])/g;
    while ((m = dm.exec(s))) {
      const d = Number(m[2]);
      const mo = Number(m[3]);
      if (mo < 1 || mo > 12 || d < 1 || d > 31) continue; // ratios such as 10/20 are not dates
      let y = m[4] ? Number(m[4]) : 2028; // without a year, 29/02 is allowed
      if (y < 100) y += 2000;
      if (!isRealCalendarDate(y, mo, d)) return m[0].slice(m[1].length);
    }
    return '';
  }
  const CAPTURE_DRAFT_KEY = 'theo_cmd_capture_draft_v1';

  function persistCaptureDraft(text) {
    if (plOwnerBlocked) return;
    try {
      const v = String(text || '');
      if (v.trim()) localStorage.setItem(CAPTURE_DRAFT_KEY, v.slice(0, 1500));
      else {
        localStorage.removeItem(CAPTURE_DRAFT_KEY);
        plRenderShareNote(false); // the shared draft was added or cleared
      }
    } catch {}
  }

  function restoreCaptureDraft() {
    try {
      const saved = localStorage.getItem(CAPTURE_DRAFT_KEY) || '';
      const inp = document.getElementById('capture-input');
      if (!saved.trim() || !inp || inp.value.trim()) return;
      inp.value = saved;
      state.draft.text = saved;
      inp.dispatchEvent(new Event('input', { bubbles: true }));
    } catch {}
  }

  function clearCaptureDraft() {
    state.draft = createEmptyDraft();
    const inp = document.getElementById('capture-input');
    if (inp) {
      inp.value = '';
      inp.style.height = 'auto';
    }
    persistCaptureDraft('');
    renderLiveAdvisorDrawer();
  }

  // Picking a person from capture only fills the draft; saving and any WhatsApp handoff stay explicit.
  function selectDraftAssignee(mem) {
    if (!mem) return;
    state.draft.assigneeId = mem.id;
    state.draft.assigneeName = mem.name;
    state.draft.assigneeBu = mem.bu;
    closeActiveSheet({ restoreFocus: false });
    renderLiveAdvisorDrawer();
    document.getElementById('capture-input')?.focus({ preventScroll: true });
    showToast(`${mem.name} added to this draft. Nothing is saved or sent until you add it.`);
  }

  async function addTaskFromDraft(sendWhatsAppImmediately = false, keepFocus = false) {
    const capDomVal = document.getElementById('capture-input')?.value || '';
    if (capDomVal && !state.draft.text) {
      state.draft.text = capDomVal;
    }
    const rawText = state.draft.text.trim();
    const badDate = findImpossibleDate(rawText);
    if (badDate) {
      renderLiveAdvisorDrawer();
      showToast(`"${badDate}" is not a valid date. Check the date and try again.`);
      document.getElementById('capture-input')?.focus({ preventScroll: true });
      return;
    }
    if (!rawText) {
      // A repeated Enter or tap right after a save is ignored instead of opening the full form.
      if (Date.now() - captureSubmitGuard.at < 2000) return;
      openNewPlanSheet();
      return;
    }
    // Duplicate-submit guard: a double Enter, double tap or repeated submit of the same text saves once.
    const submitNow = Date.now();
    const submitSig = rawText.toLowerCase();
    if (captureSubmitGuard.sig === submitSig && submitNow - captureSubmitGuard.at < 2000) return;
    captureSubmitGuard = { sig: submitSig, at: submitNow };

    const planned = planDraftWithEngine(rawText);
    const itemsToCreate = (planned.items || []).filter(
      (_, idx) => !state.draft.excludedMultiIdx?.[idx]
    );
    if (itemsToCreate.length === 0) {
      showToast('All preview items were excluded');
      return;
    }

    const rawVoiceTranscript = String(state.draft.voiceTranscript || '').trim();
    const rawScanNotes = String(state.draft.scanNotes || '').trim();
    const extraSteps = parseChecklistStepsFromText(state.draft.checklistRaw || '');
    const createdItems = [];
    const unconfirmed = [];
    for (let i = 0; i < itemsToCreate.length; i++) {
      const dec = draftPersonDecision(itemsToCreate[i]);
      const p = dec.p;
      if (p.personNote && dec.check) unconfirmed.push(dec.check.name);
      const mergedChecklist =
        Array.isArray(p.checklist) && p.checklist.length > 0
          ? p.checklist
          : i === 0
            ? extraSteps
            : [];
      const draftNotes = itemsToCreate.length === 1 ? state.draft.notes || '' : '';
      const autoVoiceNote =
        !draftNotes &&
        rawVoiceTranscript &&
        (itemsToCreate.length > 1 ||
          String(p.title || '').trim().toLowerCase() !== rawVoiceTranscript.toLowerCase())
          ? `Voice: ${rawVoiceTranscript}`.slice(0, 1000)
          : '';
      const effectiveNotes = [draftNotes, rawScanNotes, autoVoiceNote, p.personNote || ''].filter(Boolean).join('\n').slice(0, 1000);
      const item = materializePlannedItem(
        {
          ...p,
          categoryOverride: itemsToCreate.length === 1 && Boolean(state.draft.clusterOverride),
          checklist: mergedChecklist
        },
        {
          customGroup: itemsToCreate.length === 1 ? state.draft.customGroup || '' : '',
          notes: effectiveNotes,
          keepCategory: itemsToCreate.length === 1 && Boolean(state.draft.clusterOverride)
        }
      );
      if (rawScanNotes) item.source = 'image_ingest';
      else if (rawVoiceTranscript) item.source = 'voice_ingest';
      item.createdAt = Date.now() + i;
      item.updatedAt = Date.now() + i;
      state.reminders.unshift(item);
      createdItems.push(item);
    }

    state.draft = createEmptyDraft();
    const inp = document.getElementById('capture-input');
    if (inp) {
      inp.value = '';
      inp.style.height = 'auto';
    }
    try {
      if ((localStorage.getItem(CAPTURE_DRAFT_KEY) || '').trim() === rawText) persistCaptureDraft('');
    } catch {}

    saveLocalState();
    renderAll();

    if (keepFocus && inp) {
      inp.focus({ preventScroll: true });
    }

    for (const it of createdItems) {
      if (it.matureAt || it.dueAt) {
        scheduleCloudTimerPush(it).catch(() => {});
      }
    }
    const firstDelegated = createdItems.find((it) => it.isDelegated) || createdItems[0];
    syncAll(firstDelegated).catch(() => {});

    if (sendWhatsAppImmediately && createdItems[0]?.isDelegated) {
      dispatchWhatsAppDelegation(createdItems[0].id);
    } else if (createdItems.length > 1) {
      showToast(`Added ${createdItems.length} plans`);
    } else {
      const first = createdItems[0];
      const where =
        isHoldOrTimerRecord(first) && Number(first.matureAt || 0) > Date.now()
          ? `a wait timer until ${plUnlockText(first.matureAt)}`
          : first.planDate
            ? `${plDayWord(first.planDate)}, ${plSlotOf(first)}`
            : 'Someday';
      showToast(
        first.isDelegated
          ? `Assigned to ${first.assigneeName} for ${where}. Not sent yet.`
          : unconfirmed.length
            ? `Added to ${where}. ${unconfirmed[0]} not assigned until you choose.`
            : `Added to ${where}`
      );
    }
  }

  async function addQuickInlineTask(opts = {}) {
    const rawText = String(opts.title || '').trim();
    if (!rawText) {
      showToast('Enter a plan title first');
      return null;
    }

    const badDate = findImpossibleDate(rawText);
    if (badDate) {
      showToast(`"${badDate}" is not a valid date. Check the date and try again.`);
      return null;
    }
    const activeSelIso = captureDefaultIso();
    // The day this form adds to: its own date, or the date a horizon form stands for.
    const formIso =
      opts.planDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.planDate)
        ? opts.planDate
        : opts.horizon === 'tomorrow'
          ? shiftIsoDate(todayIso(), 1)
          : opts.horizon === 'week'
            ? shiftIsoDate(todayIso(), 3)
            : opts.horizon === 'today'
              ? todayIso()
              : '';
    const parsed = window.PlannerEngine
      ? window.PlannerEngine.parseAndPlanText(rawText, {
          nowMs: Date.now(),
          timeZone: state.prayerConfig?.timeZone || 'Asia/Beirut',
          prayerTimesByIso: buildAppPrayerTimesMap(8),
          teamRoster: state.teamRoster,
          learnedRouting:
            typeof plAiPrefs === 'function' && plAiPrefs().learningEnabled === false
              ? { tokens: {}, updatedAt: 0 }
              : state.learnedRouting,
          existingReminders: state.reminders,
          selectedPlanDate: formIso || activeSelIso || ''
        })
      : null;
    const basePlan = parsed?.items?.[0] || {};
    const parsedIso = basePlan.planDate || '';
    const parsedAlarmAt = Number(basePlan.dueAt || 0);
    const textDated = Boolean(parsedIso) && !basePlan.autoDeferredReason;
    if (!opts.explicitTiming && !basePlan.isHold && opts.planDate && textDated && parsedIso !== formIso) {
      showToast(
        `This plan says ${plDayWord(parsedIso)} but you are adding to ${plDayWord(formIso)}. Edit the text or use the main box.`
      );
      return null;
    }
    if (!opts.explicitTiming && !basePlan.isHold && basePlan.hasAlarm && parsedAlarmAt > 0 && parsedAlarmAt < Date.now()) {
      showToast(`${plClock(parsedAlarmAt)} has already passed. Pick a later time or another day.`);
      return null;
    }

    let timing;
    if (opts.explicitTiming) {
      timing = opts.explicitTiming;
    } else if (basePlan.isHold) {
      // Holds keep their own wait timing; the form only chooses unit, category and window.
      timing = {
        targetAt: basePlan.dueAt || 0,
        matureAt: basePlan.matureAt || 0,
        planDate: parsedIso,
        hasAlarm: Boolean(basePlan.hasAlarm),
        isHold: true,
        recur: basePlan.recur || 'none',
        horizon: basePlan.horizon || horizonFromIso(parsedIso)
      };
    } else if (opts.horizon && formIso && textDated && parsedIso !== formIso) {
      // A date written in the text wins over a lens default such as Active's "today".
      timing = {
        targetAt: basePlan.dueAt || 0,
        matureAt: basePlan.matureAt || 0,
        planDate: parsedIso,
        hasAlarm: Boolean(basePlan.hasAlarm),
        isHold: false,
        recur: basePlan.recur || 'none',
        horizon: horizonFromIso(parsedIso)
      };
    } else if (opts.planDate && /^\d{4}-\d{2}-\d{2}$/.test(opts.planDate)) {
      timing = {
        targetAt: basePlan.dueAt || 0,
        matureAt: basePlan.matureAt || 0,
        planDate: opts.planDate,
        hasAlarm: Boolean(basePlan.hasAlarm),
        isHold: Boolean(basePlan.isHold),
        recur: basePlan.recur || 'none',
        horizon: horizonFromIso(opts.planDate)
      };
    } else if (opts.horizon) {
      const targetDate =
        opts.horizon === 'backlog'
          ? ''
          : opts.horizon === 'tomorrow'
            ? shiftIsoDate(todayIso(), 1)
            : opts.horizon === 'week'
              ? shiftIsoDate(todayIso(), 3)
              : todayIso();
      timing = {
        targetAt: basePlan.dueAt || 0,
        matureAt: basePlan.matureAt || 0,
        planDate: targetDate,
        hasAlarm: Boolean(basePlan.hasAlarm),
        isHold: Boolean(basePlan.isHold),
        recur: basePlan.recur || 'none',
        horizon: opts.horizon
      };
    } else if (opts.waitChoice && opts.waitChoice !== 'auto') {
      const rt = resolveTimingFromChoice(
        opts.waitChoice,
        rawText,
        opts.clusterId || basePlan.category || 'work',
        basePlan.amount || 0,
        opts.horizon || ''
      );
      timing = rt;
    } else {
      timing = {
        targetAt: basePlan.dueAt || 0,
        matureAt: basePlan.matureAt || 0,
        planDate: basePlan.planDate || '',
        hasAlarm: Boolean(basePlan.hasAlarm),
        isHold: Boolean(basePlan.isHold),
        recur: basePlan.recur || 'none',
        horizon: basePlan.horizon || 'today'
      };
    }

    const newItem = materializePlannedItem(
      {
        ...basePlan,
        title: opts.keepRawTitle ? rawText : basePlan.title || rawText,
        category: opts.clusterId || basePlan.category || 'work',
        categoryOverride: Boolean(opts.clusterId),
        buId: opts.buId !== undefined ? opts.buId : basePlan.buId || '',
        priority: opts.priority || basePlan.priority || 'p3',
        assigneeName: opts.assigneeName || basePlan.assigneeName || '',
        // A person chosen in a form keeps only the ID chosen with it; a name found in the text binds a member
        // only when that name is unique, so a namesake is never picked silently.
        assigneeId: opts.assigneeName
          ? opts.assigneeId || ''
          : rosterUniqueByName(basePlan.assigneeName)?.id || '',
        planDate: timing.planDate || '',
        horizon: timing.planDate ? horizonFromIso(timing.planDate) : opts.horizon || timing.horizon || 'today',
        daySlot: opts.daySlot || basePlan.daySlot || 'morning',
        estMin: opts.estMin || basePlan.estMin || 20,
        hasAlarm: Boolean(timing.hasAlarm),
        dueAt: Number(timing.targetAt || 0),
        matureAt: Number(timing.matureAt || (timing.isHold ? timing.targetAt || 0 : 0)),
        isHold: Boolean(timing.isHold),
        recur: timing.recur || 'none',
        checklist: Array.isArray(opts.checklist)
          ? normalizeChecklistArray(opts.checklist)
          : opts.checklistRaw
            ? parseChecklistStepsFromText(opts.checklistRaw)
            : basePlan.checklist || []
      },
      {
        notes: opts.notes || '',
        forceDelegated: Boolean(opts.forceDelegated),
        keepCategory: Boolean(opts.clusterId),
        assigneeRole: opts.assigneeRole || 'Team Member',
        assigneePhone: opts.assigneePhone || ''
      }
    );

    state.reminders.unshift(newItem);
    saveLocalState();
    if (!opts.skipRender) {
      renderAll();
    }

    if (newItem.matureAt || newItem.dueAt) {
      scheduleCloudTimerPush(newItem).catch(() => {});
    }
    syncAll(newItem).catch(() => {});

    if (opts.sendWhatsApp && newItem.isDelegated) {
      dispatchWhatsAppDelegation(newItem.id);
    } else if (!opts.silentToast) {
      const where = newItem.planDate ? `${plDayWord(newItem.planDate)}, ${plSlotOf(newItem)}` : 'Someday';
      showToast(
        newItem.isDelegated
          ? `Assigned to ${newItem.assigneeName} for ${where}. Not sent yet.`
          : `Added to ${where}`
      );
    }
    return newItem;
  }

  function getDelegationMagicUrl(item) {
    const base = 'https://planner.husseinbdeir.workers.dev/';
    return `${base}?task=${encodeURIComponent(item.id)}&token=${encodeURIComponent(item.taskToken || '')}`;
  }

  // Stable person identity: the saved member ID wins; a name alone resolves only when exactly one team
  // member has it. Two people with the same name are never merged or guessed between.
  // The one team member with this name, or undefined when nobody or several members share it.
  function rosterUniqueByName(name) {
    const n = String(name || '').trim().toLowerCase();
    if (!n) return undefined;
    const same = (state.teamRoster || []).filter((m) => m && String(m.name || '').trim().toLowerCase() === n);
    return same.length === 1 ? same[0] : undefined;
  }

  function rosterNameCount(name) {
    const n = String(name || '').trim().toLowerCase();
    return n ? (state.teamRoster || []).filter((m) => m && String(m.name || '').trim().toLowerCase() === n).length : 0;
  }

  function rosterSameName(a, b) {
    return String(a || '').trim().toLowerCase() === String(b || '').trim().toLowerCase();
  }

  // A member's name as shown on chips and pickers: two people who share a name are told apart by role, then
  // unit, then the end of their number, so choosing one never looks like choosing both.
  function rosterLabel(m) {
    if (!m) return '';
    const n = String(m.name || '').trim();
    if (rosterNameCount(n) < 2) return n;
    const role = m.role && m.role !== 'Team Member' ? m.role : '';
    const bu = BHFIRMS_BUS.find((b) => b.id === m.bu)?.short || '';
    const tail = String(m.phone || '').replace(/\D/g, '').slice(-3);
    return `${n} · ${role || bu || (tail ? `…${tail}` : String(m.id || ''))}`;
  }

  function findRosterMemberFor(item) {
    if (!item) return undefined;
    if (item.assigneeId) {
      const byId = state.teamRoster.find((m) => m.id === item.assigneeId);
      if (byId) return byId;
    }
    return rosterUniqueByName(item.assigneeName);
  }

  // How sure Planner is about an assignment's owner: 'known' (one member), 'ambiguous' (several members share
  // the name) or 'unknown' (not on the team). Only a known owner can receive a share or a digest.
  function dlOwnerState(item) {
    if (!item || !item.assigneeName) return 'none';
    if (findRosterMemberFor(item)) return 'known';
    const name = String(item.assigneeName).trim().toLowerCase();
    return state.teamRoster.some((m) => String(m.name || '').trim().toLowerCase() === name) ? 'ambiguous' : 'unknown';
  }

  // Grouping key for one person: their member ID when known, otherwise the name (never across two IDs).
  function dlPersonKey(item) {
    const m = findRosterMemberFor(item);
    return m ? `id:${m.id}` : `name:${String(item.assigneeName || '').trim().toLowerCase()}`;
  }

  // Honest target line: a real alert time when there is one, otherwise the planned day without a time.
  function delegationTargetText(item) {
    const t = Number(item.dueAt || item.matureAt || 0);
    if (t) {
      return new Date(t).toLocaleString([], { weekday: 'short', month: 'short', day: 'numeric', hour: '2-digit', minute: '2-digit' });
    }
    const iso = itemIsoDate(item);
    if (iso) {
      const [y, m, d] = iso.split('-').map(Number);
      return `${new Date(y, m - 1, d, 12).toLocaleDateString([], { weekday: 'short', month: 'short', day: 'numeric' })} (no set time)`;
    }
    return 'As soon as possible (no set date)';
  }

  // Pure: builds the WhatsApp text and link for one assignment with the given token. Mutates and sends nothing.
  function buildDelegationShare(item, isNudge = false, token = '') {
    const member = findRosterMemberFor(item);
    const phone = (member?.phone || '').replace(/[^0-9]/g, '');
    const buMeta = BHFIRMS_BUS.find((b) => b.id === (item.buId || member?.bu));
    const priMeta = PRIORITY_LEVELS.find((p) => p.id === item.priority);
    const stepsBlock =
      Array.isArray(item.checklist) && item.checklist.length > 0
        ? `\n\n*Deliverable Steps:*\n${item.checklist
            .map((s, i) => `${s.done ? '☑' : '☐'} ${i + 1}. ${s.text}`)
            .join('\n')}`
        : '';
    const notesBlock = item.notes ? `\n• *Instructions:* ${item.notes}` : '';
    const priBlock =
      item.priority === 'p1' || item.priority === 'p2'
        ? `\n• *Priority:* ${priMeta ? priMeta.label : item.priority.toUpperCase()}`
        : '';
    const link = getDelegationMagicUrl({ ...item, taskToken: item.taskToken || token });
    const msg = isNudge
      ? `🔔 *Follow-Up — Hussein Bdeir (BHFIRMS)*\nHi ${item.assigneeName || 'team'}, please update the live status on:\n• *${item.title}*${stepsBlock}\n\n👇 *Tap to mark Seen / Working / Done:*\n${link}`
      : `📋 *Task Assignment — Hussein Bdeir (BHFIRMS)*\n• *Task:* ${item.title}${buMeta ? `\n• *Unit:* ${buMeta.short}` : ''}${priBlock}\n• *Target:* ${delegationTargetText(item)}${notesBlock}${stepsBlock}\n\n👇 *Tap to update live status (Seen / Working / Done):*\n${link}`;
    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    return { member, phone, msg, link, waUrl };
  }

  // Pure: digest text for one person. Items without a token use the matching entry in `tokens`.
  // One recipient per digest, resolved by stable member ID. A name shared by two team members is refused
  // instead of guessed, and plans of one person never join another person's digest. Staff-reported items
  // wait for the owner's review, so they are not nudged again.
  function buildDigestShare(personRef, tokens = {}) {
    const ref = String(personRef || '').trim();
    if (!ref) return null;
    const lower = (s) => String(s || '').trim().toLowerCase();
    let member = state.teamRoster.find((m) => m.id === ref || `id:${m.id}` === ref);
    const nameRef = member ? '' : lower(ref.replace(/^name:/, ''));
    if (!member && nameRef) {
      const same = state.teamRoster.filter((m) => lower(m.name) === nameRef);
      if (same.length > 1) return { targetName: same[0].name, member: null, items: [], phone: '', msg: '', waUrl: '', ambiguous: true };
      member = same[0];
    }
    const targetName = member ? member.name : ref.replace(/^name:/, '');
    const key = member ? `id:${member.id}` : `name:${lower(targetName)}`;
    const items = state.reminders.filter(
      (r) => !r.completed && !r.deleted && isDelegatedItem(r) && r.assigneeName && r.delegationStatus !== 'done' && dlPersonKey(r) === key
    );
    const phone = (member?.phone || '').replace(/[^0-9]/g, '');
    if (!items.length) return { targetName, member, items, phone, msg: '', waUrl: '', key };
    const lines = items.map((it, idx) => {
      const link = getDelegationMagicUrl({ ...it, taskToken: it.taskToken || tokens[it.id] || '' });
      const stLabel =
        it.delegationStatus === 'done'
          ? '✅ Done (Pending Verify)'
          : it.delegationStatus === 'working'
            ? '⚙️ Working'
            : it.delegationStatus === 'seen'
              ? '👀 Seen'
              : '📨 Open';
      const priTag = it.priority === 'p1' ? ' [P1 URGENT]' : it.priority === 'p2' ? ' [High]' : '';
      return `*${idx + 1}. ${it.title}*${priTag} (${stLabel})\n   ↳ Status Link: ${link}`;
    });
    const msg =
      `📋 *BHFIRMS Active Task Digest — ${targetName}*\n` +
      `Hi ${targetName}, here are your *${items.length}* active item${items.length === 1 ? '' : 's'} with Hussein Bdeir:\n\n` +
      lines.join('\n\n') +
      `\n\n👇 *Tap each link as you start (Working) or finish (Completed).*`;
    const waUrl = phone
      ? `https://wa.me/${phone}?text=${encodeURIComponent(msg)}`
      : `https://wa.me/?text=${encodeURIComponent(msg)}`;
    return { targetName, member, items, phone, msg, waUrl, key };
  }

  // Saves a staff status token only when the user explicitly opens WhatsApp or copies the link.
  function provisionTaskToken(item, token) {
    if (!item || item.taskToken) return false;
    item.taskToken = token || randomToken(12);
    item.updatedAt = Date.now();
    return true;
  }

  // Every WhatsApp handoff goes through a preview first. These names stay for existing callers.
  function dispatchWhatsAppDelegation(remId, isNudge = false) {
    dlOpenSharePreview(remId, isNudge);
  }

  function dispatchPersonDigestWhatsApp(personName) {
    dlOpenDigestPreview(personName);
  }

  /* ============================================================================
     CLOUD RELAY & WORKSTATION BRIDGE SYNC
     ============================================================================ */
  async function probeBridge() {
    if (isHeadlessQuarantine()) {
      state.bridgeOrigin = '';
      state.syncMode = 'cloud';
      return '';
    }
    const isMobileDevice =
      /iPhone|iPad|iPod|Android/i.test(navigator.userAgent || '') ||
      (typeof window !== 'undefined' && window.innerWidth <= 820 && location.port !== String(BRIDGE_PORT));
    if (isMobileDevice) {
      state.bridgeOrigin = '';
      state.syncMode = 'cloud';
      return '';
    }
    const origins = [];
    if (location.port === String(BRIDGE_PORT)) {
      origins.push(location.origin);
    } else {
      origins.push(`http://127.0.0.1:${BRIDGE_PORT}`);
    }
    for (const orig of origins) {
      try {
        const ctrl = new AbortController();
        const t = setTimeout(() => ctrl.abort(), 500);
        const r = await fetch(`${orig}/api/ping`, { signal: ctrl.signal });
        clearTimeout(t);
        if (r.ok) {
          state.bridgeOrigin = orig;
          state.syncMode = 'bridge';
          return orig;
        }
      } catch {}
    }
    state.bridgeOrigin = '';
    state.syncMode = 'cloud';
    return '';
  }

  /* ============================================================================
     WAVE 6: ONE OWNER PER DEVICE STORAGE, DURABLE SYNC JOURNAL AND SYNC STATUS
     Everything private (ledger, legacy copy, drafts, inbox, schedules, journal, routines) belongs to the
     signed-in owner: a hash of the store key. The relay gives no stable account ID, so a rotated trust key is a
     different, unproven owner. Signing out moves that owner's storage into an isolated vault on this device; a
     sign-in restores only its own vault. Nothing from one owner is shown, merged or uploaded under another.
     Sync goes through PlannerRecovery: each local change is recorded against the last confirmed base, the relay
     is read before every write, one durable operation is sent (and retried) until it is confirmed, and an edit
     made here and elsewhere waits for an explicit choice.
     ============================================================================ */
  const LIVE_OWNER_KEY = 'theo_cmd_live_owner_v1';
  const VAULT_PREFIX = 'theo_cmd_vault_v1:';
  const RECOVERY_KEY = 'theo_cmd_recovery_v1';
  const DEVICE_ID_KEY = 'theo_cmd_device_id_v1';
  const ROUTINES_KEY = 'theo_cmd_routines_v1';
  const ACTIVITY_KEY = 'theo_cmd_activity_v1';
  const CAPTURE_PREV_KEY = 'theo_cmd_capture_prev_v1';
  const AI_PREFS_KEY = 'theo_cmd_ai_prefs_v1';

  // Every key that holds one owner's data or unfinished work (drafts, close choices, focus timer, apply receipt, AI prefs).
  function plOwnerScopedKeys() {
    return [
      STORAGE_KEY, LEGACY_LEDGER_KEY, CAPTURE_DRAFT_KEY, CAPTURE_PREV_KEY, NOTIF_INBOX_KEY, NOTIF_CHECKED_KEY,
      NOTIF_PREFS_KEY, CLOUD_PUSH_DEVS_KEY, TASK_SCHED_KEY, TASK_ALERTED_KEY, PRAYER_SCHED_KEY, PRAYER_ALERTED_KEY,
      FIT_DEFER_KEY, FIT_RECEIPT_KEY, PLAN_PREFS_KEY, TK_VIEWS_KEY, FOCUS_KEY, EC_DRAFT_KEY, RECOVERY_KEY,
      ROUTINES_KEY, ACTIVITY_KEY, PLANNER_MIGRATE_META_KEY, AI_PREFS_KEY
    ];
  }

  // Raised on every sign-in change. Work started for one owner checks it after each await and stops, so a late
  // reply or timer never reads, writes or sends anything for the next owner.
  let plOwnerEpoch = 0;
  // A sign-in change that cannot move the previous owner's data safely (storage full or unavailable) is blocked:
  // that data stays where it is, nothing is shown, saved or synced, and only the same owner can sign back in.
  let plOwnerBlocked = false;
  // The last local write failed: the app never claims Synced or Saved here until a write succeeds again.
  let plStorageError = false;
  // A new app version is waiting to take over while something was open; it reloads once the app is hidden.
  let plDeferredReload = false;

  function plOwnerTagFor(key) {
    return isStoreKeyShape(key) ? sha256HexSync(`planner-fit-owner:${key}`).slice(0, 16) : 'unpaired';
  }

  function plVaultRead(tag) {
    try {
      const v = JSON.parse(localStorage.getItem(VAULT_PREFIX + tag) || 'null');
      return v && v.v === 1 && v.owner === tag && v.items && typeof v.items === 'object' ? v : null;
    } catch {
      return null;
    }
  }

  function plVaultTags() {
    const out = [];
    try {
      for (let i = 0; i < localStorage.length; i++) {
        const k = localStorage.key(i) || '';
        if (k.startsWith(VAULT_PREFIX)) out.push(k.slice(VAULT_PREFIX.length));
      }
    } catch {}
    return out;
  }

  // Moves the live owner's storage into that owner's vault. Fails closed: the live copy is removed only after the
  // vault copy is written and read back intact, so the last copy of anything is never discarded. Every owner key
  // is kept, whatever it holds (drafts, scores, roster, routines, close choices). Returns false when blocked.
  function plVaultStash(tag) {
    const keys = plOwnerScopedKeys();
    const items = {};
    try {
      for (const k of keys) {
        const v = localStorage.getItem(k);
        if (v !== null) items[k] = v;
      }
    } catch {
      return false;
    }
    if (!Object.keys(items).length) return true;
    const prior = plVaultRead(tag);
    const merged = { ...(prior ? prior.items : {}), ...items };
    // The legacy mirror repeats the ledger exactly and is rebuilt from it, so only the ledger needs vault space.
    const mirrorOnly = merged[LEGACY_LEDGER_KEY] !== undefined && merged[LEGACY_LEDGER_KEY] === merged[STORAGE_KEY];
    if (mirrorOnly) delete merged[LEGACY_LEDGER_KEY];
    const payload = JSON.stringify({ v: 1, owner: tag, savedAt: Date.now(), items: merged });
    try {
      if (mirrorOnly) localStorage.removeItem(LEGACY_LEDGER_KEY); // a duplicate: the ledger itself stays put
      localStorage.setItem(VAULT_PREFIX + tag, payload);
      if (localStorage.getItem(VAULT_PREFIX + tag) !== payload) return false;
    } catch {
      return false;
    }
    for (const k of keys) {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
    return true;
  }

  function plRemoveKeys(keys) {
    for (const k of keys) {
      try {
        localStorage.removeItem(k);
      } catch {}
    }
  }

  // Writes an owner's vault values into live storage. All or nothing: returns the keys written ([] without a
  // vault), or null when a write failed, after taking back what it wrote. The vault itself is never removed
  // here: only once the owner marker is saved too (see plEnsureLiveOwner). `onlyMissing` keeps live values.
  function plVaultRestoreItems(tag, onlyMissing = false) {
    const v = plVaultRead(tag);
    if (!v) return { written: [], complete: true };
    const allowed = new Set(plOwnerScopedKeys());
    const written = [];
    let complete = true;
    for (const [k, val] of Object.entries(v.items)) {
      if (!allowed.has(k) || typeof val !== 'string') continue;
      try {
        if (onlyMissing && localStorage.getItem(k) !== null) {
          complete = false;
          continue;
        }
        localStorage.setItem(k, val);
        written.push(k);
      } catch {
        plRemoveKeys(written);
        return null;
      }
    }
    return { written, complete };
  }

  // Makes live storage belong to the owner `tag` (default: the current sign-in). Runs before anything reads the
  // ledger: at start, before a sign-in is committed, after a sign-out and when another tab changes the sign-in.
  // An install from before owner tags belongs to the sign-in it is used with. Work saved while signed out is
  // never adopted by a new sign-in. The data and the owner marker move together: a vault is removed only after
  // its data and the marker are both saved; a failed marker takes the restored data back out of live storage.
  // Returns { ok:false } when the move is not safe; the last copy of anything always remains.
  function plEnsureLiveOwner(tag = plFitOwnerTag()) {
    let live = '';
    try {
      live = localStorage.getItem(LIVE_OWNER_KEY) || '';
    } catch {
      return { ok: false };
    }
    if (!live) {
      try {
        localStorage.setItem(LIVE_OWNER_KEY, tag);
      } catch {}
      return { ok: true, switched: false };
    }
    if (live === tag) {
      // A sign-out whose marker could not be saved leaves this owner's data in its vault while the marker still
      // names them. It comes back before anything is read or written, so the next sign-out cannot replace it.
      if (tag !== 'unpaired' && plVaultRead(tag)) {
        const res = plVaultRestoreItems(tag, true);
        if (!res) return { ok: false };
        if (res.complete) {
          try {
            localStorage.removeItem(VAULT_PREFIX + tag);
          } catch {}
        }
        return { ok: true, switched: res.written.length > 0 };
      }
      return { ok: true, switched: false };
    }
    if (!plVaultStash(live)) return { ok: false };
    // Live storage is empty now; the previous owner's data is in its vault and the marker still names them.
    if (tag === 'unpaired') {
      try {
        localStorage.setItem(LIVE_OWNER_KEY, 'unpaired');
      } catch {
        return { ok: false };
      }
      return { ok: true, switched: true };
    }
    const res = plVaultRestoreItems(tag, false);
    if (!res) return { ok: false };
    try {
      localStorage.setItem(LIVE_OWNER_KEY, tag);
    } catch {
      plRemoveKeys(res.written); // still in the vault: nothing is lost, and nothing is left under the wrong owner
      return { ok: false };
    }
    try {
      localStorage.removeItem(VAULT_PREFIX + tag);
    } catch {}
    return { ok: true, switched: true };
  }

  // Blocked: nothing private is shown, saved or synced until the same owner signs in or storage frees up.
  function plBlockOwner() {
    plOwnerBlocked = true;
    plResetOwnerMemory();
    CLOUD_KEY = '';
    updatePairBannerState();
    setPlannerGateError(
      'Planner cannot keep the previous sign-in separate because storage on this device is full or unavailable. Its work is kept as it is. Free up space and reopen Planner, or sign in with the same account.'
    );
  }

  // Clears every private value held in memory and on screen, so the next owner starts from storage alone.
  function plResetOwnerMemory() {
    plOwnerEpoch += 1;
    state.reminders = [];
    state.deletedIds = [];
    state.dailyScores = {};
    state.teamRoster = [...DEFAULT_TEAM_ROSTER];
    state.prayerConfig = { ...DEFAULT_PRAYER_CONFIG };
    state.notifPrefs = { ...DEFAULT_NOTIF_PREFS };
    state.learnedRouting = { tokens: {}, updatedAt: 0 };
    state.notifications = [];
    state.checkedNotifKeys = [];
    state.cloudPushDevices = [];
    state.delegatedCloudMap = {};
    state.lastBulkTriageUndo = null;
    state.plFit = null;
    state.plNextPick = '';
    state.plLiveNotice = null;
    state.navNotice = null;
    state.rtSuggestions = [];
    state.capturePrev = '';
    state.updatedAt = 0;
    state.draft = createEmptyDraft();
    // Everything else one owner may have seen, typed or unlocked: tokens, routine tests and samples, searches,
    // open previews, focus and verification steps, drafts in sheets and per-session deferrals.
    state.mintedIngestToken = '';
    state.ingestTokens = [];
    state.ingestBusy = false;
    state.rtTested = {};
    state.rtSample = {};
    state.tkQuery = '';
    state.tkFilters = { cat: '', unit: '', pri: '', recur: '', date: '' };
    state.plDoneQuery = '';
    state.plFocusReview = null;
    state.plFocusSwitch = null;
    state.plFocusJump = null;
    state.plVerify = null;
    state.plMove = null;
    state.plReview = null;
    state.plPreview = null;
    state.plFitCustom = false;
    state.plFitCustomVal = undefined;
    state.plFitDefer = null;
    state.plReadyExpanded = false;
    state.plSeriesOpen = null;
    state.plOpenDomains = {};
    state.plOpenDrawer = '';
    state.selectedPlanDate = '';
    state.plWeekOffset = 0;
    state.expandedRowId = '';
    state.clusterPickerRowId = '';
    state.activeInlineClusterId = '';
    state.activeInlineSlotId = '';
    state.dlShare = null;
    state.dlDigest = null;
    state.dlAssignGuard = null;
    state.studioAssigneeName = '';
    state.studioAssigneeBu = '';
    state.delegatedBuFilter = 'all';
    state.delegatedStatusFilter = 'all';
    state.wbDraft = null;
    state.wbOpenSig = '';
    state.ecDraft = null;
    state.newPlanForm = null;
    state.recentlyCompletedUntil = {};
    state.sheetOpenedWithUnreadIds = [];
    state.earlierDeferredVisit = false;
    state.pushSetupError = null;
    state.scoreDate = todayIso();
    state.aiDecomposeBusy = false;
    state.imageScanning = false;
    state.voiceTranscribing = false;
    if (state.voiceRecording) {
      try {
        stopVoiceCapture(true); // discard: a recording never carries over to another owner
      } catch {}
    }
    try {
      sessionStorage.removeItem(FIT_DEFER_KEY);
    } catch {}
    plActivity = [];
    plFocusRows = new Map();
    plLastNav = { sig: '', at: 0 };
    plJournal = null;
    plRoutines = null;
    plAiPrefsCache = null;
    state.aiAssist = null;
    state.aiFollowUp = null;
    for (const id of ['capture-input', 'tk-search', 'pl-done-search']) {
      const el = document.getElementById(id);
      if (el) el.value = '';
    }
    plRenderShareNote(false);
    const inp = document.getElementById('capture-input');
    if (inp) inp.value = '';
    if (document.getElementById('sheet-backdrop') && !document.getElementById('sheet-backdrop').hidden) {
      try {
        closeActiveSheet({ restoreFocus: false });
      } catch {}
    }
  }

  // Device alert ownership. The push subscription belongs to the owner who explicitly enabled it on this device
  // (recorded with its endpoint). A subscription left by an earlier sign-in, or one whose unsubscribe failed, is
  // never adopted or re-armed for another owner.
  const PUSH_OWNER_KEY = 'theo_cmd_push_owner_v1';
  const DELIVERY_RECEIPTS_URL = './__planner_delivery_receipts.json';
  const DELIVERY_RETIRED_URL = './__planner_delivery_retired.json';

  function plPushOwnerRecord() {
    try {
      const r = JSON.parse(localStorage.getItem(PUSH_OWNER_KEY) || 'null');
      return r && typeof r.tag === 'string' && typeof r.endpoint === 'string' ? r : null;
    } catch {
      return null;
    }
  }

  // The saved subscription is this owner's: recorded for them, or (an install from before the record) still
  // saved here, which a sign-out always removes.
  function plPushSubIsMine(endpoint = '') {
    if (!isStoreKeyShape(CLOUD_KEY) || plOwnerBlocked) return false;
    const saved = normalizePushSubEntry(getSavedPushSub());
    const ep = endpoint || saved?.endpoint || '';
    if (!ep) return false;
    const rec = plPushOwnerRecord();
    if (rec) return rec.tag === plFitOwnerTag() && rec.endpoint === ep;
    return Boolean(saved && saved.endpoint === ep);
  }

  function plPostToWorker(msg) {
    try {
      const c = navigator.serviceWorker?.controller;
      if (c) {
        c.postMessage(msg);
        return true;
      }
    } catch {}
    return false;
  }

  // Delivery receipts belong to the sign-in that received them. Retiring also tells the worker to refuse this
  // device's remote pushes until a new subscription is explicitly enabled, and persists a non-private marker
  // synchronously in NAV_CACHE so teardown or a prior worker version cannot lose the retirement state.
  async function plResetDelivery(retire) {
    try {
      if ('caches' in window) {
        const cache = await caches.open(CMD_NAV_CACHE);
        await cache.delete(DELIVERY_RECEIPTS_URL);
        if (retire) {
          await cache.put(DELIVERY_RETIRED_URL, new Response('true', { headers: { 'Content-Type': 'application/json' } }));
        }
      }
    } catch {}
    plPostToWorker(retire ? { type: 'planner-reset-delivery', retire: true } : { type: 'planner-reset-delivery' });
  }

  // After an explicit, new and valid subscription only: the worker may deliver again.
  async function plEnableDelivery() {
    try {
      if ('caches' in window) {
        const cache = await caches.open(CMD_NAV_CACHE);
        await cache.delete(DELIVERY_RETIRED_URL);
      }
    } catch {}
    plPostToWorker({ type: 'planner-enable-delivery' });
  }

  // The device stops showing alerts for an owner who signed out: the worker is told at once, the push
  // subscription is retired (the relay can no longer reach it), alerts on screen are closed and the worker's
  // unread list, pending route and delivery receipts are emptied.
  async function plRetireDeviceDelivery() {
    const retiring = plResetDelivery(true);
    try {
      localStorage.removeItem(PUSH_REG_KEY);
      localStorage.removeItem(PUSH_OWNER_KEY);
    } catch {}
    try {
      const reg = await navigator.serviceWorker?.getRegistration?.();
      // Alerts already on screen for that owner are closed, so the next owner never reads their titles.
      try {
        for (const n of (await reg?.getNotifications?.()) || []) n.close();
      } catch {}
      const sub = await reg?.pushManager?.getSubscription?.();
      if (sub) await sub.unsubscribe();
    } catch {}
    await plClearWorkerInbox();
    await retiring;
    try {
      navigator.clearAppBadge?.();
    } catch {}
  }

  async function plClearWorkerInbox() {
    try {
      if (!('caches' in window)) return;
      const cache = await caches.open(CMD_NAV_CACHE);
      await cache.put(
        CMD_UNREAD_NOTIFS_URL,
        new Response(JSON.stringify({ items: [], updatedAt: new Date().toISOString() }), { headers: { 'Content-Type': 'application/json' } })
      );
      await cache.delete(CMD_PENDING_NAV_URL);
      await cache.delete(DELIVERY_RECEIPTS_URL);
    } catch {}
  }

  // After the sign-in changed (live storage already moved by plEnsureLiveOwner): everything is read again.
  function plReloadOwner() {
    plResetOwnerMemory();
    plOwnerBlocked = false;
    loadLocalState();
    plJournalLoad();
    plActivityLoad();
    restoreCaptureDraft();
    // A new sign-in starts with empty delivery receipts (the worker resets its memory too).
    plResetDelivery(false)
      .then(() => plClearWorkerInbox())
      .then(() => syncNotificationsWithSwCache())
      .catch(() => {});
    renderAll();
  }

  function plDeviceId() {
    try {
      let id = localStorage.getItem(DEVICE_ID_KEY) || '';
      if (!/^dev_[a-z0-9]{6,}$/i.test(id)) {
        id = `dev_${randomToken(12)}`;
        localStorage.setItem(DEVICE_ID_KEY, id);
      }
      return id;
    } catch {
      return 'local';
    }
  }

  let plJournal = null; // this owner's PlannerRecovery journal, or null before the first confirmed read
  let plSyncLastError = '';

  function plJournalLoad() {
    plJournal = null;
    if (!window.PlannerRecovery || !isStoreKeyShape(CLOUD_KEY)) return null;
    try {
      const saved = JSON.parse(localStorage.getItem(RECOVERY_KEY) || 'null');
      if (saved && saved.v === 1 && saved.owner === plFitOwnerTag()) {
        plJournal = window.PlannerRecovery.open(saved, { owner: saved.owner, deviceId: saved.deviceId });
      }
    } catch {}
    if (plJournal) plJournalReconcile();
    return plJournal;
  }

  // On start the stored ledger and the journal can disagree when one of the two writes failed. The newer copy of
  // each plan wins in view, then every local difference is recorded as pending against the confirmed base, so a
  // change saved offline is uploaded on reconnect (never replaced by the older relay copy) and nothing reads as
  // Synced until the relay confirms it.
  function plJournalReconcile() {
    const R = window.PlannerRecovery;
    if (!plJournal || !R) return;
    try {
      const view = R.current(plJournal);
      const deleted = new Set([...(state.deletedIds || []), ...(Array.isArray(view.deletedIds) ? view.deletedIds.filter(Boolean) : [])]);
      const byId = new Map();
      let changed = deleted.size !== new Set(state.deletedIds || []).size;
      for (const r of state.reminders) {
        if (!r || !r.id || r.deleted || deleted.has(r.id)) {
          changed = true;
          continue;
        }
        byId.set(r.id, r);
      }
      for (const r of Array.isArray(view.reminders) ? view.reminders : []) {
        if (!r || !r.id || r.deleted || deleted.has(r.id)) continue;
        const mine = byId.get(r.id);
        if (!mine || Number(r.updatedAt || 0) > Number(mine.updatedAt || 0)) {
          byId.set(r.id, normalizeReminderItem(r));
          changed = true;
        }
      }
      if (changed) {
        state.deletedIds = [...deleted].slice(-400);
        state.reminders = [...byId.values()].sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
        syncMergingIncoming = true;
        try {
          saveLocalState();
        } finally {
          syncMergingIncoming = false;
        }
      }
      plJournal = R.record(plJournal, plLedgerSnapshot(), Date.now());
      plJournalSave();
    } catch {}
  }

  // Reloads state from localStorage after another same-origin tab updated storage, without recording stale in-memory
  // state over RECOVERY_KEY, discarding an unsaved in-memory edit when storage is full, or dropping an active in-flight PATCH ticket.
  function plSyncTabFromStorage() {
    if (plOwnerBlocked || plStorageError || (syncInFlight && plJournal?.active)) return;
    const readOnlySync = !isHeadlessQuarantine() && isStoreKeyShape(CLOUD_KEY);
    loadLocalState(readOnlySync);
    plActivityLoad();
    plRoutines = null;
    plAiPrefsCache = null;
    if (window.PlannerRecovery && isStoreKeyShape(CLOUD_KEY)) {
      try {
        const saved = JSON.parse(localStorage.getItem(RECOVERY_KEY) || 'null');
        if (saved && saved.v === 1 && saved.owner === plFitOwnerTag()) {
          plJournal = window.PlannerRecovery.open(saved, { owner: saved.owner, deviceId: saved.deviceId });
          plLockCache = { j: null, ids: new Set() };
          plAdoptJournalView(true);
        } else {
          plJournal = null;
          plLockCache = { j: null, ids: new Set() };
        }
      } catch {}
    }
    plRenderSyncStatus();
  }

  function plJournalSave() {
    if (!plJournal || plOwnerBlocked) return;
    try {
      localStorage.setItem(RECOVERY_KEY, JSON.stringify(plJournal));
    } catch {
      plStorageError = true; // pending work would not survive a restart: never claim Saved here or Synced
    }
  }

  // What the journal records: plans in their normalized stored form, so a plan sent and echoed back by the relay
  // compares equal and a lost reply is recognised as delivered.
  function plLedgerSnapshot() {
    return {
      reminders: state.reminders.map((r) => (r && !r.deleted ? normalizeReminderItem(r) : r)),
      deletedIds: state.deletedIds.slice(-400),
      dailyScores: state.dailyScores,
      teamRoster: state.teamRoster,
      prayerConfig: state.prayerConfig,
      notifPrefs: state.notifPrefs,
      learnedRouting: state.learnedRouting || { tokens: {}, updatedAt: 0 },
      updatedAt: state.updatedAt
    };
  }

  // The relay copy is read through the same normalizers as local storage, so the journal compares like with like.
  function plNormalizeLedger(raw) {
    const L = raw && typeof raw === 'object' && !Array.isArray(raw) ? raw : {};
    const out = { ...L };
    if (Array.isArray(L.reminders)) {
      out.reminders = L.reminders
        .filter((r) => r && r.id && !PURGED_DEMO_IDS.includes(r.id) && !PURGED_DEMO_TITLES.has(String(r.title || '').trim().toLowerCase()))
        .map((r) => (r.deleted ? r : normalizeReminderItem(r)));
    }
    if (L.dailyScores && typeof L.dailyScores === 'object' && !Array.isArray(L.dailyScores)) {
      out.dailyScores = Object.fromEntries(
        Object.entries(L.dailyScores)
          .filter(([iso, rec]) => /^\d{4}-\d{2}-\d{2}$/.test(iso) && rec && typeof rec === 'object' && !Array.isArray(rec))
          .map(([iso, rec]) => [iso, normalizeDayScoreRecord(rec, iso)])
      );
    }
    if (L.prayerConfig && typeof L.prayerConfig === 'object') out.prayerConfig = normalizePrayerConfig(L.prayerConfig);
    if (L.notifPrefs && typeof L.notifPrefs === 'object') out.notifPrefs = normalizeNotifPrefs(L.notifPrefs);
    return out;
  }

  // Records a local change against the confirmed base. Called from every local save.
  function plJournalRecord() {
    if (!plJournal || !window.PlannerRecovery) return;
    try {
      const snap = plLedgerSnapshot();
      if (plKeepLockedEdits(snap)) plJournalSave();
      const next = window.PlannerRecovery.record(plJournal, snap, Date.now());
      if (next !== plJournal) {
        plJournal = next;
        plJournalSave();
      }
    } catch {}
    plRenderSyncStatus();
  }

  // The local view becomes the journal's view: confirmed base, remote changes and this device's pending edits.
  function plAdoptJournalView(skipSave = false) {
    if (!plJournal || !window.PlannerRecovery) return;
    const cur = window.PlannerRecovery.current(plJournal);
    const del = new Set([...(Array.isArray(cur.deletedIds) ? cur.deletedIds : []), ...PURGED_DEMO_IDS]);
    const before = JSON.stringify(plLedgerSnapshot());
    syncMergingIncoming = true;
    try {
      state.reminders = (Array.isArray(cur.reminders) ? cur.reminders : [])
        .filter((r) => r && r.id && !r.deleted && !del.has(r.id))
        .map((r) => normalizeReminderItem(r))
        .sort((a, b) => Number(b.createdAt || 0) - Number(a.createdAt || 0));
      state.deletedIds = [...new Set([...(Array.isArray(cur.deletedIds) ? cur.deletedIds : []), ...state.deletedIds.filter((id) => PURGED_DEMO_IDS.includes(id))])].slice(-400);
      if (Array.isArray(cur.teamRoster)) state.teamRoster = cur.teamRoster.filter((m) => m && m.id && !del.has(m.id));
      if (cur.dailyScores && typeof cur.dailyScores === 'object') state.dailyScores = cur.dailyScores;
      if (cur.prayerConfig) state.prayerConfig = normalizePrayerConfig(cur.prayerConfig);
      if (cur.notifPrefs) state.notifPrefs = normalizeNotifPrefs(cur.notifPrefs);
      if (cur.learnedRouting && typeof cur.learnedRouting === 'object') state.learnedRouting = cur.learnedRouting;
      // Stored only when the view actually changed: a confirmed echo leaves storage exactly as it was.
      if (!skipSave && JSON.stringify(plLedgerSnapshot()) !== before) saveLocalState();
    } finally {
      syncMergingIncoming = false;
    }
    requestBackgroundRender();
  }

  function plJournalFail(ticket, reason) {
    plSyncLastError = reason;
    if (plJournal && window.PlannerRecovery) {
      plJournal = window.PlannerRecovery.fail(plJournal, ticket, reason);
      plJournalSave();
    }
  }

  // Sync activity on this device, newest first. Titles stay with the owner (owner-scoped storage).
  let plActivity = [];
  function plActivityLoad() {
    try {
      const a = JSON.parse(localStorage.getItem(ACTIVITY_KEY) || '[]');
      plActivity = Array.isArray(a) ? a.filter((e) => e && e.at && e.text).slice(0, 30) : [];
    } catch {
      plActivity = [];
    }
  }
  function plActivityLog(text) {
    const last = plActivity[0];
    if (last && last.text === text && Date.now() - last.at < 60000) return;
    plActivity = [{ at: Date.now(), text }, ...plActivity].slice(0, 30);
    try {
      localStorage.setItem(ACTIVITY_KEY, JSON.stringify(plActivity));
    } catch {}
  }

  function plFreshness(ts, now = Date.now()) {
    if (!ts) return '';
    const s = Math.max(0, Math.round((now - ts) / 1000));
    if (s < 60) return 'just now';
    if (s < 3600) return `${Math.round(s / 60)} min ago`;
    const iso = epochToIsoLocal(ts);
    return iso === todayIso() ? `at ${plClock(ts)}` : `${plShortDate(iso)} ${plClock(ts)}`;
  }

  // One status for the whole app: Saved here, Syncing, Synced or Needs review, with freshness and the reason.
  function plSyncStatus() {
    if (isHeadlessQuarantine() || !isStoreKeyShape(CLOUD_KEY)) return { kind: 'none' };
    const R = window.PlannerRecovery;
    const offline = navigator.onLine === false;
    if (plStorageError) return { kind: 'not-saved', offline, syncedAt: Number(plJournal?.syncedAt || 0), error: 'storage', review: 0, pending: true };
    if (!plJournal || !R) return { kind: syncInFlight ? 'syncing' : 'saved-here', offline, syncedAt: 0, error: plSyncLastError, review: 0, pending: true };
    const rawKind = R.status(plJournal);
    const kind = syncInFlight && rawKind !== 'needs-review' && !offline ? 'syncing' : rawKind;
    return {
      kind,
      offline,
      syncedAt: Number(plJournal.syncedAt || 0),
      error: plJournal.error || '',
      review: plJournal.review.length,
      pending: Boolean(plJournal.pending || plJournal.sent)
    };
  }

  function plSyncDetail(s) {
    const last = s.syncedAt ? `Last sync ${plFreshness(s.syncedAt)}` : 'Not uploaded yet';
    if (s.kind === 'not-saved') return `The latest change could not be saved on this device (storage is full or unavailable). Keep Planner open, free up space, then make the change again. ${last}.`;
    if (s.kind === 'needs-review') return `${s.review} change${s.review === 1 ? '' : 's'} made here and on another device. Choose which version to keep. ${last}.`;
    if (s.kind === 'syncing') return `Sending your changes. ${last}.`;
    if (s.kind === 'synced') return `Everything here is on the relay. ${last}.`;
    const why = s.offline
      ? 'You are offline. Changes stay on this device and upload when you reconnect.'
      : s.error === 'auth'
        ? 'Sign in again to upload changes saved on this device.'
        : s.error
          ? "The last upload failed or was not confirmed. Changes are kept here. Tap Retry."
          : 'Changes are kept on this device until the relay confirms them.';
    return `${why} ${last}.`;
  }

  function plRenderSyncStatus() {
    const s = plSyncStatus();
    const btn = document.getElementById('btn-sync-now');
    const lbl = document.getElementById('sync-label');
    const dot = document.getElementById('sync-dot');
    if (btn) {
      if (s.kind === 'none') {
        btn.hidden = true;
        btn.removeAttribute('data-sync-state');
      } else {
        const text = { 'not-saved': 'Not saved', 'needs-review': 'Needs review', syncing: 'Syncing', synced: 'Synced', 'saved-here': 'Saved here' }[s.kind] || 'Saved here';
        const tone = { 'not-saved': 'fail', 'needs-review': 'fail', syncing: 'saving', synced: 'ok', 'saved-here': 'warn' }[s.kind];
        btn.hidden = false;
        btn.setAttribute('data-sync-state', s.kind);
        btn.setAttribute(
          'aria-label',
          `${text}. ${plSyncDetail(s)} ${s.kind === 'needs-review' ? 'Tap to compare versions.' : 'Tap to sync now.'}`
        );
        btn.title = plSyncDetail(s);
        if (lbl) lbl.textContent = text;
        if (dot) dot.className = `sync-dot ${tone}`;
      }
    }
    const line = document.getElementById('pl-sync-status');
    if (line) {
      const html = plSyncLineHtml(s);
      if (!html) line.hidden = true;
      else {
        line.hidden = false;
        line.innerHTML = html;
        line.setAttribute('data-sync-status', s.kind);
      }
    }
  }

  // The Planning line appears when something needs attention or when offline so snapshot freshness stays visible.
  function plSyncLineHtml(s) {
    if (!s || s.kind === 'none' || s.kind === 'syncing') return '';
    if (s.kind === 'synced' && !s.offline) return '';
    if (s.kind === 'synced' && s.offline) {
      const fresh = s.syncedAt ? `Last sync ${plFreshness(s.syncedAt)}` : 'Local snapshot';
      return `<span class="pl-sync-k">Offline</span><span class="pl-sync-why">${esc(`Showing your last saved snapshot (${fresh}).`)}</span>`;
    }
    const btn =
      s.kind === 'needs-review'
        ? '<button type="button" class="pl-link-btn" data-act="recovery-open">Compare versions</button>'
        : s.offline
          ? ''
          : '<button type="button" class="pl-link-btn" data-act="sync-retry">Retry</button>';
    const k = s.kind === 'needs-review' ? 'Needs review' : s.kind === 'not-saved' ? 'Not saved' : 'Saved here';
    return `<span class="pl-sync-k">${k}</span><span class="pl-sync-why">${esc(plSyncDetail(s))}</span>${s.kind === 'not-saved' ? '' : btn}`;
  }

  function plReviewValueHtml(kind, value) {
    if (value === null || value === undefined) return '<p class="pl-quiet">Deleted</p>';
    if (kind === 'reminders') {
      const when = itemIsoDate(value);
      return `
        <p class="rv-title">${esc(value.title || 'Untitled plan')}</p>
        <p class="rv-meta tabular">${esc([when ? plDayWord(when) : 'Someday', value.completed ? 'Done' : '', value.assigneeName ? `@${value.assigneeName}` : ''].filter(Boolean).join(' · '))}</p>
        ${value.notes ? `<p class="rv-notes">${esc(String(value.notes).slice(0, 160))}</p>` : ''}
        <p class="rv-meta tabular">Changed ${esc(plFreshness(Number(value.updatedAt || 0)) || 'earlier')}</p>
      `;
    }
    if (kind === 'teamRoster') return `<p class="rv-title">${esc(value.name || 'Team member')}</p><p class="rv-meta">${esc(value.role || '')}</p>`;
    return `<p class="rv-meta">${esc(kind === 'dailyScores' ? 'Score choices' : kind === 'prayerConfig' ? 'Prayer settings' : kind === 'notifPrefs' ? 'Alert preferences' : 'Settings')} changed ${esc(plFreshness(Number(value.updatedAt || 0)) || 'earlier')}</p>`;
  }

  // Sync details: what needs review (both versions side by side, an explicit choice each), freshness, the
  // reason for a failure with a targeted retry, isolated work from an earlier sign-in, and recent activity.
  function plOpenRecoverySheet(focusId = '') {
    const s = plSyncStatus();
    const review = plJournal ? plJournal.review : [];
    const reasonText = { 'both-edited': 'Changed here and on another device', 'remote-deleted': 'Deleted on another device, changed here', 'local-deleted': 'Deleted here, changed on another device' };
    const items = review
      .map(
        (r) => `
        <section class="rv-item" data-review-key="${esc(r.key)}">
          <h3 class="rv-h">${esc(reasonText[r.reason] || 'Changed in two places')}</h3>
          <div class="rv-grid">
            <div class="rv-side"><h4>This device</h4>${plReviewValueHtml(r.kind, r.local)}</div>
            <div class="rv-side"><h4>Other device</h4>${plReviewValueHtml(r.kind, r.remote)}</div>
          </div>
          <div class="rv-acts" role="group" aria-label="Choose a version">
            ${r.local !== null && r.remote !== null ? `<button type="button" class="pl-btn primary" data-act="recovery-resolve" data-key="${esc(r.key)}" data-choice="local">Keep this device's version</button>` : ''}
            ${r.local === null ? `<button type="button" class="pl-btn secondary" data-act="recovery-resolve" data-key="${esc(r.key)}" data-choice="local">Keep it deleted</button>` : ''}
            <button type="button" class="pl-btn secondary" data-act="recovery-resolve" data-key="${esc(r.key)}" data-choice="remote">${r.remote === null ? 'Accept the deletion' : 'Keep the other version'}</button>
            ${r.remote === null && (r.kind === 'reminders' || r.kind === 'teamRoster') && r.local ? `<button type="button" class="pl-btn secondary" data-act="recovery-resolve" data-key="${esc(r.key)}" data-choice="copy">${r.kind === 'teamRoster' ? 'Keep a copy as a new member' : 'Keep a copy as a new plan'}</button>` : ''}
          </div>
        </section>`
      )
      .join('');
    const others = plVaultTags().filter((t) => t !== plFitOwnerTag() && t !== 'unpaired').length;
    const body = `
      <p class="pl-sheet-p" role="status">${esc(plSyncDetail(s))}</p>
      ${items || ''}
      ${
        s.kind === 'saved-here' && !s.offline
          ? '<div class="pl-foot-row"><button type="button" class="pl-btn primary" data-act="sync-retry">Retry now</button></div>'
          : ''
      }
      ${
        others
          ? '<p class="pl-quiet">Work saved on this device under an earlier sign-in is kept separately. It is not shown or uploaded, and it returns when that sign-in is restored.</p>'
          : ''
      }
      ${plActivityHtml()}
    `;
    const focusKey = focusId ? review.find((r) => r.kind === 'reminders' && r.id === focusId)?.key : '';
    plOpenSheet('recovery', review.length ? 'Review changes' : 'Sync', body, {
      sub: esc(s.syncedAt ? `Last sync ${plFreshness(s.syncedAt)}` : 'Not uploaded yet'),
      focus: focusKey ? `[data-review-key="${CSS.escape(focusKey)}"] [data-act="recovery-resolve"]` : '[data-act="recovery-resolve"], [data-act="sync-retry"]'
    });
  }

  function plActivityHtml() {
    const routine = (plRoutinesState()?.activity || []).map((e) => ({ at: e.at, text: plRoutineActivityText(e) }));
    const all = [...plActivity, ...routine].sort((a, b) => b.at - a.at).slice(0, 12);
    if (!all.length) return '<section class="pl-sec rt-activity"><h3 class="rt-h">Activity</h3><p class="pl-quiet">Nothing yet.</p></section>';
    return `
      <section class="pl-sec rt-activity" aria-labelledby="rt-act-h">
        <h3 class="rt-h" id="rt-act-h">Activity</h3>
        <ul class="rt-act-list">${all.map((e) => `<li><span class="tabular">${esc(plFreshness(e.at))}</span> ${esc(e.text)}</li>`).join('')}</ul>
      </section>`;
  }

  // Plans waiting for an explicit choice between two versions. A change to one is sent to that choice first,
  // before anything is changed, so an edit is never shown as saved and then replaced by the other version.
  let plLockCache = { j: null, ids: new Set() };
  function plReviewLockedIds() {
    if (!plJournal || !plJournal.review || !plJournal.review.length) return new Set();
    if (plLockCache.j !== plJournal) {
      plLockCache = { j: plJournal, ids: new Set(plJournal.review.filter((r) => r.kind === 'reminders').map((r) => r.id)) };
    }
    return plLockCache.ids;
  }

  function plIsReviewLocked(id) {
    return Boolean(id) && plReviewLockedIds().has(String(id));
  }

  // Returns true (and opens Compare versions) when any of `ids` waits for review. Nothing has changed then.
  function plGuardReview(ids) {
    const locked = plReviewLockedIds();
    if (!locked.size) return false;
    const hit = (Array.isArray(ids) ? ids : [ids]).map((x) => String(x || '')).filter((x) => x && locked.has(x));
    if (!hit.length) return false;
    const r = state.reminders.find((x) => x.id === hit[0]);
    const more = hit.length > 1 ? ` and ${hit.length - 1} more` : '';
    showToast(`“${r ? r.title : 'This plan'}”${more} changed here and on another device. Choose which version to keep first. Nothing was changed.`);
    plOpenRecoverySheet(hit[0]);
    return true;
  }

  // Plan details saved on a plan that now needs review: every typed field and checklist step becomes this
  // device's version in the review (nothing is lost), then the two versions are compared.
  function plKeepTypedDetails(id) {
    const item = plJournal?.review?.find((r) => r.kind === 'reminders' && r.id === id);
    if (item && item.local) {
      const next = { ...item.local };
      const title = document.getElementById('wb-title')?.value?.trim();
      if (title) next.title = title;
      const horizonEl = document.getElementById('wb-horizon');
      if (horizonEl) next.horizon = horizonEl.value || next.horizon || 'today';
      const slotEl = document.getElementById('wb-day-slot');
      if (slotEl) next.daySlot = slotEl.value || next.daySlot || 'morning';
      const estEl = document.getElementById('wb-est-min');
      if (estEl && Number(estEl.value) > 0) {
        if (Number(estEl.value) !== Number(next.estMin)) next.estSource = 'user';
        next.estMin = Number(estEl.value);
      }
      const priEl = document.getElementById('wb-priority');
      if (priEl && priEl.value) next.priority = priEl.value;
      const clEl = document.getElementById('wb-cluster');
      if (clEl && clEl.value) next.category = clEl.value;
      const buEl = document.getElementById('wb-bu');
      if (buEl) next.buId = buEl.value || '';
      const notesEl = document.getElementById('wb-notes');
      if (notesEl) next.notes = notesEl.value.trim();
      const recurEl = document.getElementById('wb-recur');
      if (recurEl && recurEl.value) next.recur = recurEl.value;
      const assEl = document.getElementById('wb-assignee');
      if (assEl) {
        const who = assEl.value.trim();
        next.assigneeName = who;
        next.isDelegated = Boolean(who);
        if (!who) next.assigneeId = '';
      }
      const dateEl = document.getElementById('wb-plan-date');
      const timeEl = document.getElementById('wb-plan-time');
      if (dateEl) {
        const wbPlanDate = dateEl.value.trim();
        const wbPlanTime = timeEl ? timeEl.value.trim() : '';
        if (wbPlanDate && /^\d{4}-\d{2}-\d{2}$/.test(wbPlanDate)) {
          next.planDate = wbPlanDate;
          next.horizon = horizonFromIso(wbPlanDate);
          if (wbPlanTime && /^\d{1,2}:\d{2}$/.test(wbPlanTime)) {
            const [yy, mm, dd] = wbPlanDate.split('-').map(Number);
            const [hh, mi] = wbPlanTime.split(':').map(Number);
            const parsedMs = new Date(yy, mm - 1, dd, hh, mi, 0, 0).getTime();
            if (Number.isFinite(parsedMs) && parsedMs > 0) {
              next.dueAt = parsedMs;
              next.hasAlarm = true;
            }
          } else {
            next.hasAlarm = false;
            next.dueAt = 0;
          }
        } else {
          next.planDate = '';
          next.hasAlarm = false;
          next.dueAt = 0;
        }
      }
      const staged = state.wbDraft && state.wbDraft.id === id && Array.isArray(state.wbDraft.checklist)
        ? state.wbDraft.checklist.map((s) => ({ ...s }))
        : Array.isArray(next.checklist)
          ? next.checklist.map((s) => ({ ...s }))
          : [];
      const pendingStepTxt = document.getElementById('wb-step-input')?.value?.trim() || '';
      if (pendingStepTxt) {
        staged.push({ id: `st_${Date.now().toString(36)}_${staged.length}`, text: pendingStepTxt, done: false });
      }
      next.checklist = staged;
      const canon = (x) => JSON.stringify({ ...x, updatedAt: 0 });
      if (canon(next) !== canon(item.local)) {
        next.updatedAt = Date.now();
        item.local = normalizeReminderItem(next);
        plLockCache = { j: null, ids: new Set() };
        plJournalSave();
        plActivityLog(`Edit to “${item.local.title}” kept as this device's version to choose`);
      }
    }
    plOpenRecoverySheet(id);
  }

  // Safety net: a change to any record in review (plan, roster member, daily score, prayer/alert setting)
  // that reached storage is kept as this device's version in the review, never silently dropped.
  function plKeepLockedEdits(snapshot) {
    if (!plJournal || !plJournal.review || !plJournal.review.length || !window.PlannerRecovery) return false;
    const view = window.PlannerRecovery.current(plJournal);
    const viewRemById = new Map((view.reminders || []).map((r) => [r.id, r]));
    const snapRemById = new Map((snapshot.reminders || []).map((r) => [r.id, r]));
    const viewRosterById = new Map((view.teamRoster || []).map((m) => [m.id, m]));
    const snapRosterById = new Map((snapshot.teamRoster || []).map((m) => [m.id, m]));
    const deleted = new Set(snapshot.deletedIds || []);
    const canon = (x) => JSON.stringify(x, (k, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((kk) => [kk, v[kk]])) : v));
    const readCell = (src, r, byRem, byRoster) => {
      if (r.kind === 'reminders') return deleted.has(r.id) ? null : byRem.get(r.id) || null;
      if (r.kind === 'teamRoster') return deleted.has(r.id) ? null : byRoster.get(r.id) || null;
      if (r.kind === 'dailyScores') return src.dailyScores?.[r.id] || null;
      if (r.kind === 'learnedRouting') return src.learnedRouting?.tokens?.[r.id] || null;
      if (r.kind === 'prayerConfig') return src.prayerConfig || null;
      if (r.kind === 'notifPrefs') return src.notifPrefs || null;
      return null;
    };
    let touched = '';
    for (const r of plJournal.review) {
      const mine = readCell(snapshot, r, snapRemById, snapRosterById);
      const shown = readCell(view, r, viewRemById, viewRosterById);
      if (canon(mine) === canon(shown) || canon(mine) === canon(r.local)) continue;
      r.local = mine === null ? null : JSON.parse(JSON.stringify(mine));
      const label =
        r.kind === 'reminders'
          ? mine?.title || r.remote?.title || 'A plan'
          : r.kind === 'teamRoster'
            ? mine?.name || r.remote?.name || 'Team member'
            : r.kind === 'dailyScores'
              ? `Score (${r.id})`
              : r.kind === 'prayerConfig'
                ? 'Prayer settings'
                : r.kind === 'notifPrefs'
                  ? 'Alert preferences'
                  : 'Settings';
      touched = touched || label;
    }
    if (!touched) return false;
    plLockCache = { j: null, ids: new Set() };
    plActivityLog(`“${touched}” changed while it needs review: kept as this device's version to choose`);
    showToast(`“${touched}” needs review first. Your change is kept as this device's version; choose which to keep.`);
    return true;
  }

  function plResolveReview(key, choice) {
    if (!plJournal || !window.PlannerRecovery) return;
    const item = plJournal.review.find((r) => r.key === key);
    if (!item) return;
    const prefix = item.kind === 'teamRoster' ? 'tm' : 'rem';
    const newId = choice === 'copy' ? `${prefix}_${Date.now()}_${Math.random().toString(36).slice(2, 6)}` : undefined;
    const next = window.PlannerRecovery.resolve(plJournal, key, choice, Date.now(), newId);
    if (next === plJournal) {
      showToast('Wait for the current upload to finish, then choose again.');
      return;
    }
    plJournal = next;
    plJournalSave();
    plAdoptJournalView();
    const title = item.local?.title || item.remote?.title || 'a plan';
    plActivityLog(choice === 'local' ? `Kept this device's version of “${title}”` : choice === 'copy' ? `Kept a copy of “${title}”` : `Kept the other version of “${title}”`);
    plRenderSyncStatus();
    if (plJournal.review.length) plOpenRecoverySheet();
    else {
      closeActiveSheet({ restoreFocus: false });
      showToast('Choice saved. Uploading now.');
    }
    syncAll().catch(() => {});
  }

  let syncInFlight = false;
  let syncPending = false;
  let pendingDelegatedItem = null;

  async function syncAll(newlyDelegatedItem = null) {
    if (newlyDelegatedItem) pendingDelegatedItem = newlyDelegatedItem;
    if (syncInFlight) {
      syncPending = true;
      return;
    }
    syncInFlight = true;
    plRenderSyncStatus();
    try {
      do {
        syncPending = false;
        const delItem = pendingDelegatedItem;
        pendingDelegatedItem = null;
        await runSingleSync(delItem);
      } while (syncPending);
    } finally {
      syncInFlight = false;
      plRenderSyncStatus();
    }
  }

  async function runSingleSync(newlyDelegatedItem = null) {
    const syncBtn = document.getElementById('btn-sync-now');
    if (isHeadlessQuarantine()) {
      if (syncBtn) syncBtn.hidden = true;
      return;
    }
    if (navigator.onLine === false) {
      plRenderSyncStatus();
      return;
    }
    const genAtStart = syncWriteGen;
    let syncedOk = false;

    // 1. The local PC bridge is used only when this device is not signed in to the relay. Signed in, the relay
    //    is the owner-scoped record, and a bridge (with no owner of its own) never receives or merges this ledger.
    if (!state.bridgeOrigin && !isStoreKeyShape(CLOUD_KEY)) {
      await probeBridge();
    }
    if (state.bridgeOrigin && !isStoreKeyShape(CLOUD_KEY)) {
      try {
        const res = await fetch(`${state.bridgeOrigin}/api/personal-ledger`, {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({
            personalLedger: {
              reminders: state.reminders,
              deletedIds: state.deletedIds.slice(-300),
              dailyScores: state.dailyScores,
              teamRoster: state.teamRoster,
              prayerConfig: state.prayerConfig,
              notifPrefs: state.notifPrefs,
              learnedRouting: state.learnedRouting || { tokens: {}, updatedAt: 0 },
              updatedAt: state.updatedAt
            }
          })
        });
        if (res.ok) {
          const data = await res.json();
          if (data?.personalLedger) {
            syncMergingIncoming = true;
            try {
              mergeIncomingLedger(data.personalLedger, true);
            } finally {
              syncMergingIncoming = false;
            }
          }
          syncedOk = true;
          syncAckGen = Math.max(syncAckGen, genAtStart);
          setSyncPill('ok');
        }
      } catch {
        state.bridgeOrigin = '';
      }
    }

    // 2. Sync with the Edge relay store (including delegated_tasks, push_registry & prayer timers!)
    if (!CLOUD_URL || !CLOUD_KEY) {
      if (syncBtn) syncBtn.hidden = true;
      return;
    }
    const R = window.PlannerRecovery;
    // A reply that arrives after the sign-in changed belongs to the earlier owner and is never applied.
    if (plOwnerBlocked) return;
    const keyAtStart = CLOUD_KEY;
    const ownerAtStart = plFitOwnerTag();
    const epochAtStart = plOwnerEpoch;
    const stale = () => CLOUD_KEY !== keyAtStart || plOwnerEpoch !== epochAtStart || plFitOwnerTag() !== ownerAtStart;
    let tx = null;
    try {
      plRenderSyncStatus();
      const getRes = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ key: keyAtStart, op: 'get_control' })
      });
      if (stale()) return;
      if (!getRes.ok && getRes.status === 401) {
        plJournalFail(null, 'auth');
        await maybeHandlePlannerHttp401(getRes);
        return;
      }
      if (!getRes.ok) plJournalFail(null, 'network');
      if (getRes.ok) {
        const store = await getRes.json();
        if (stale()) return;
        const docs = store?.docs || store || {};
        // Read before write: the relay's ledger is compared with the last confirmed base and this device's
        // pending changes. The first confirmed read on this device takes the relay copy as the base; anything
        // only here, or newer here, becomes pending and uploads once.
        if (R) {
          const remote = plNormalizeLedger(docs.personal_ledger || {});
          if (!plJournal) {
            // First confirmed read on this device: count plans whose newer relay version replaces the copy here,
            // so Activity says what the first sync did (anything only here, or newer here, uploads once).
            const localById = new Map(state.reminders.map((r) => [r.id, r]));
            const body = (x) => JSON.stringify({ ...x, updatedAt: 0 });
            let fromRelay = 0;
            for (const r of Array.isArray(remote.reminders) ? remote.reminders : []) {
              const mine = localById.get(r.id);
              if (mine && Number(r.updatedAt || 0) >= Number(mine.updatedAt || 0) && body(normalizeReminderItem(mine)) !== body(r)) fromRelay += 1;
            }
            if (fromRelay) plActivityLog(`First sync on this device: ${fromRelay} plan${fromRelay === 1 ? '' : 's'} took the newer version from the relay`);
            plJournal = R.open(null, { owner: ownerAtStart, deviceId: plDeviceId(), base: remote });
            syncMergingIncoming = true;
            try {
              mergeIncomingLedger(remote, false);
            } finally {
              syncMergingIncoming = false;
            }
            plJournal = R.record(plJournal, plLedgerSnapshot(), Date.now());
            plJournalSave();
          } else {
            const reviewBefore = plJournal.review.length;
            plJournal = R.incoming(plJournal, remote, Date.now(), ownerAtStart);
            if (plJournal.review.length > reviewBefore) {
              plActivityLog(`${plJournal.review.length - reviewBefore} change${plJournal.review.length - reviewBefore === 1 ? '' : 's'} need review: edited here and on another device`);
            }
            // Persist RECOVERY_KEY before plAdoptJournalView writes STORAGE_KEY so cross-tab storage listeners always see the updated journal.
            plJournalSave();
            plAdoptJournalView();
          }
          plSyncLastError = '';
        } else if (docs.personal_ledger) {
          syncMergingIncoming = true;
          try {
            mergeIncomingLedger(docs.personal_ledger, false);
          } finally {
            syncMergingIncoming = false;
          }
        }
        // Staff reports are local changes to this owner's plans: recorded, so the ledger carries them.
        if (docs.delegated_tasks && typeof docs.delegated_tasks === 'object') {
          mergeDelegatedCloudStatus(docs.delegated_tasks);
        }
        const migMetaAtStart = getPlannerMigrationMeta();
        const oldDevToRetire =
          migMetaAtStart && !migMetaAtStart.pushRetired && migMetaAtStart.oldPushDeviceId
            ? migMetaAtStart.oldPushDeviceId
            : '';
        if (docs.push_registry && Array.isArray(docs.push_registry.items)) {
          if (oldDevToRetire) {
            docs.push_registry = {
              ...docs.push_registry,
              items: docs.push_registry.items.filter((d) => d && d.id !== oldDevToRetire)
            };
          }
          state.cloudPushDevices = docs.push_registry.items.filter(
            (d) => normalizePushSubEntry(d) !== null && (!oldDevToRetire || d.id !== oldDevToRetire)
          );
          try {
            localStorage.setItem(CLOUD_PUSH_DEVS_KEY, JSON.stringify(state.cloudPushDevices));
          } catch {}
        }

        // Arm exact-second serverless Web Push notifications FIRST so armedPrayers/armedTimers in push_registry are fresh & pruned
        await scheduleUpcomingPrayerCloudPushes(docs).catch(() => {});
        if (stale()) return;
        await scheduleAllActiveTaskCloudPushes(docs).catch(() => {});
        if (stale()) return;
        seedUncheckedDueNotifications();

        // Ensure local browser Web Push subscription is registered AND retire any old origin device id from push_registry.
        // Only a subscription this owner enabled with active browser permission is registered for them.
        const localSub = plPushSubIsMine() && getPushPermissionState() === 'granted' ? normalizePushSubEntry(getSavedPushSub()) : null;
        let nextPushRegistry = docs.push_registry;
        let retiredOldDeviceNow = false;
        if (localSub && localSub.endpoint) {
          const rawExisting = Array.isArray(docs.push_registry?.items)
            ? [...docs.push_registry.items]
            : [];
          const curUa = String(navigator.userAgent || '').slice(0, 140);
          const curPlat = getDevicePlatformClass(curUa);
          const prevEntry =
            rawExisting.find(
              (d) => (d?.endpoint || d?.subscription?.endpoint) === localSub.endpoint
            ) ||
            rawExisting.find(
              (d) => isPlannerSubDevice(d) && curPlat && getDevicePlatformClass(d?.ua) === curPlat
            ) ||
            {};
          // Keep all non-Planner entries + Planner entries from other platforms; replace stale Planner entry for this platform/endpoint and remove migrated oldDevToRetire
          const filteredItems = rawExisting.filter((d) => {
            if (!d) return false;
            if (oldDevToRetire && d.id === oldDevToRetire) return false;
            const ep = d.endpoint || d.subscription?.endpoint || '';
            if (ep === localSub.endpoint) return false;
            if (isPlannerSubDevice(d) && curPlat && getDevicePlatformClass(d.ua) === curPlat) {
              return false;
            }
            return true;
          });
          const slots = await buildPlannerPushSlots(localSub, 5);
          if (stale()) return;
          const devEntry = {
            ...prevEntry,
            id: computeCmdDeviceId(localSub.endpoint),
            app: 'command',
            endpoint: localSub.endpoint,
            p256dh: localSub.p256dh,
            auth: localSub.auth,
            keys: localSub.keys,
            prefs: normalizeNotifPrefs(state.notifPrefs),
            slots,
            armedPrayers: loadLocalPrayerSchedMap(),
            armedTimers: loadLocalTaskSchedMap(),
            ua: curUa,
            updatedAt: new Date().toISOString()
          };
          filteredItems.push(devEntry);
          state.cloudPushDevices = filteredItems;
          try {
            localStorage.setItem(CLOUD_PUSH_DEVS_KEY, JSON.stringify(state.cloudPushDevices));
          } catch {}
          nextPushRegistry = {
            items: filteredItems,
            updatedAt: new Date().toISOString()
          };
          if (oldDevToRetire) retiredOldDeviceNow = true;
        } else if (oldDevToRetire) {
          retiredOldDeviceNow = true;
        }

        updatePushHudState();

        // Build updated delegated_tasks map so staff links work 100% serverlessly with 7-day instant push targets
        const nextDelMap = { ...(docs.delegated_tasks || {}) };
        const nowSec = Math.floor(Date.now() / 1000);
        const ownerPushTargets = await buildOwnerPushTargets(nowSec + 7 * 86400);
        if (stale()) return;
        // Only links the owner actually handed off are published. A plan that was unassigned, reassigned
        // (its old token cleared) or deleted drops its previous link; valid existing links are kept.
        for (const delId of state.deletedIds || []) delete nextDelMap[delId];
        for (const rem of state.reminders) {
          if (!rem || !rem.id) continue;
          if (!rem.assigneeName || !rem.taskToken) {
            delete nextDelMap[rem.id];
            continue;
          }
          rem.isDelegated = true;
          const prior = nextDelMap[rem.id] || {};
          // Never carry the previous owner's stage or note onto a new link.
          const existing = prior.token === rem.taskToken ? prior : {};
          nextDelMap[rem.id] = {
            id: rem.id,
            token: rem.taskToken,
            title: rem.title,
            assigneeName: rem.assigneeName || '',
            assigneeBu: rem.buId || '',
            subTag: rem.subTag || '',
            priority: rem.priority || 'p3',
            horizon: rem.horizon || 'today',
            notes: rem.notes || '',
            checklist: Array.isArray(rem.checklist) ? rem.checklist : [],
            dueAt: rem.dueAt || rem.matureAt || 0,
            delegationStatus: rem.delegationStatus || existing.delegationStatus || 'assigned',
            // Evidence is published from the plan only. Reports worth keeping were merged above; a report the
            // merge refused (older than the owner's last update, a replay, or one from before a reopen or a
            // repeat) is not written back for the staff link to show again.
            staffNote: rem.staffNote || '',
            staffUpdatedAt: rem.staffUpdatedAt || '',
            ownerPushTargets,
            pushOnDone: null
          };
        }

        if (stale()) return;
        // One durable operation: persisted before it is sent, carrying only what changed against the base.
        // An unconfirmed earlier attempt is retried under the same operation ID after the next read.
        const patchPayload = { delegated_tasks: nextDelMap };
        if (R && plJournal) {
          tx = R.begin(plJournal, Date.now());
          plJournal = tx.journal;
          plJournalSave();
          if (tx.ledger) {
            patchPayload.personal_ledger = tx.ledger;
            plAdoptJournalView(); // begin can move a stamp forward so the relay accepts the newer edit
          }
        } else {
          patchPayload.personal_ledger = plLedgerSnapshot();
        }
        if (nextPushRegistry) {
          patchPayload.push_registry = nextPushRegistry;
        }
        plRenderSyncStatus();

        let patchRes;
        try {
          patchRes = await fetch(CLOUD_URL, {
            method: 'POST',
            headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
            body: JSON.stringify({
              key: keyAtStart,
              op: 'patch',
              ackOnly: true,
              patch: patchPayload
            })
          });
        } catch (err) {
          // The relay may have stored it and lost the reply: kept as unconfirmed and settled by the next read.
          if (!stale() && tx && tx.ticket) {
            plJournalFail(tx.ticket, navigator.onLine === false ? 'offline' : 'network');
            plActivityLog(`Upload not confirmed (${navigator.onLine === false ? 'offline' : 'connection lost'}). Kept on this device.`);
          }
          throw err;
        }
        if (stale()) return;
        if (patchRes && patchRes.status === 401) {
          if (tx && tx.ticket) plJournalFail(tx.ticket, 'auth');
          await maybeHandlePlannerHttp401(patchRes);
          return;
        }
        if (patchRes && patchRes.ok) {
          if (retiredOldDeviceNow) {
            const latestMeta = getPlannerMigrationMeta();
            if (latestMeta) {
              savePlannerMigrationMeta({ ...latestMeta, pushRetired: true });
              updateMigrationBannerState();
            }
          }
          if (R && plJournal && tx && tx.ticket) {
            const sent = (tx.ledger?.reminders || []).length + (tx.ledger?.deletedIds || []).length;
            plJournal = R.ack(plJournal, tx.ticket, Date.now());
            plJournalSave();
            plAdoptJournalView();
            if (sent) plActivityLog(`Synced ${sent} change${sent === 1 ? '' : 's'}`);
          }
          plSyncLastError = '';
          syncedOk = true;
          syncAckGen = Math.max(syncAckGen, genAtStart);
          plRefreshPlanningAfterSync();
          requestBackgroundRender();
        } else if (tx && tx.ticket) {
          plJournalFail(tx.ticket, 'network');
          plActivityLog('Upload failed. Kept on this device.');
        }
      }
    } catch {
      if (!stale()) {
        const reason = navigator.onLine === false ? 'offline' : 'network';
        if (plJournal && !plJournal.active) plJournalFail(null, plJournal.error || reason);
        else if (!plSyncLastError) plSyncLastError = reason;
      }
    }
    if (syncedOk) plSyncLastError = '';
    plRenderSyncStatus();
  }

  /* ============================================================================
     RENDERING: TOP HUD RIBBON + LIVE ADVISOR + 5 ARCHITECTURAL VIEWS
     ============================================================================ */
  function renderPrayerHudPill() {
    const btn = document.getElementById('btn-prayer-hud');
    const nameEl = document.getElementById('prayer-hud-name');
    const timeEl = document.getElementById('prayer-hud-time');
    const cdEl = document.getElementById('prayer-hud-cd');
    const dockPrayerBadge = document.getElementById('dock-badge-prayers');
    const topPrayerBadge = document.getElementById('top-badge-prayers');
    if (!btn || !nameEl || !timeEl) return;

    const now = Date.now();
    const status = getNextShiaPrayerStatus(now);
    const nxt = status.nextPrayer;
    const today = status.todaySched;
    if (nxt) {
      const cd = formatCountdown(nxt.epochMs, now);
      const isImminent = Boolean(status.justEntered) || (nxt.epochMs - now <= 20 * 60000 && nxt.epochMs >= now);
      nameEl.textContent = nxt.label;
      timeEl.textContent = nxt.time24;
      if (cdEl) cdEl.textContent = `in ${cd}`;
      // Prayer badges are an exception signal: shown only when a prayer is imminent or just entered.
      if (dockPrayerBadge) {
        dockPrayerBadge.hidden = state.activeTab === 'score' || !isImminent;
        dockPrayerBadge.textContent = nxt.time24;
        dockPrayerBadge.className = 'dock-pill emerald tabular';
      }
      if (topPrayerBadge) {
        topPrayerBadge.hidden = state.activeTab === 'score' || !isImminent;
        topPrayerBadge.textContent = `${nxt.label} ${nxt.time24}`;
        topPrayerBadge.className = 'hud-nav-badge emerald tabular';
      }
      btn.classList.toggle('imminent', isImminent);
      btn.title = `Shia Prayer Times (${today.locationName} · Day #${today.dayOfYear})\nFajr: ${today.fajr.time24}  |  Dohor: ${today.dhuhr.time24}  |  Maghrib: ${today.maghrib.time24}\nNext: ${nxt.label} (${nxt.arabic}) at ${nxt.time24} (in ${cd})\nClick to open Prayer Times tab`;
    }
  }

  function renderHudRibbon() {
    renderPrayerHudPill();
    const todaySc = computeDayScore(todayIso());
    const scoreValEl = document.getElementById('hud-score-val');
    const scoreDeltaEl = document.getElementById('hud-score-delta');
    const dockScoreEl = document.getElementById('dock-badge-score');
    const topScoreEl = document.getElementById('top-badge-score');

    if (scoreValEl) {
      scoreValEl.textContent = `${todaySc.total}%`;
      scoreValEl.style.color =
        todaySc.total >= 75
          ? 'var(--emerald)'
          : todaySc.total >= 50
            ? 'var(--brass-bright)'
            : 'var(--crimson)';
    }
    // An untouched day shows its 50% as a starting value, not as a recorded score. Arithmetic is unchanged.
    const recordedToday = scDayRecorded(todayIso());
    if (scoreDeltaEl) {
      const sign = todaySc.netDelta >= 0 ? `+${todaySc.netDelta}%` : `${todaySc.netDelta}%`;
      scoreDeltaEl.textContent = recordedToday ? `50% ${sign}` : 'starting value';
    }
    // Score badge is a quiet dot only after Maghrib while today's close is still open.
    const tIso = todayIso();
    const closeDue =
      Date.now() >= computeShiaPrayerTimesForDate(tIso).maghrib.epochMs &&
      !(Number(getDayRecord(tIso, false)?.closedAt || 0) > 0);
    for (const el of [dockScoreEl, topScoreEl]) {
      if (!el) continue;
      el.hidden = !closeDue;
      el.textContent = '';
      el.classList.add('is-dot');
      el.setAttribute('aria-label', closeDue ? 'Daily review is open' : '');
    }
  }

  // Capture preview: every inferred field is a labelled, editable chip. Nothing saves or sends until Add.
  function renderLiveAdvisorDrawer() {
    const drawer = document.getElementById('live-advisor-drawer');
    const submitBtn = document.getElementById('capture-submit-btn');
    const decBtn = document.getElementById('btn-ai-decompose');
    const form = document.getElementById('capture-form');

    const text = String(state.draft.text || '').trim();
    form?.classList.toggle('has-draft', Boolean(text));
    const wordCount = text ? text.split(/\s+/).filter(Boolean).length : 0;
    if (decBtn) {
      decBtn.hidden = wordCount < 3;
      const lbl = decBtn.querySelector('span');
      if (lbl) lbl.textContent = state.aiDecomposeBusy ? 'Breaking down' : 'Break down';
      decBtn.disabled = Boolean(state.aiDecomposeBusy);
      decBtn.classList.toggle('is-busy', Boolean(state.aiDecomposeBusy));
    }

    const capInput = document.getElementById('capture-input');
    // An empty box keeps Add quiet: it opens the full form instead of saving, so it is never the filled action.
    if (submitBtn) {
      submitBtn.classList.toggle('is-muted', !text);
      if (text) submitBtn.removeAttribute('aria-label');
      else submitBtn.setAttribute('aria-label', 'Add: open the full plan form');
    }
    if (!text) {
      capInput?.removeAttribute('aria-invalid');
      if (submitBtn) submitBtn.textContent = 'Add';
      if (drawer) {
        drawer.hidden = true;
        drawer.innerHTML = '';
      }
      return;
    }

    const badDate = findImpossibleDate(text);
    if (badDate) {
      capInput?.setAttribute('aria-invalid', 'true');
      capInput?.setAttribute('aria-describedby', 'capture-date-error');
      if (submitBtn) submitBtn.textContent = 'Plan';
      if (drawer) {
        drawer.hidden = false;
        drawer.innerHTML = `
          <div class="adv-preview-col">
            <div class="adv-error" id="capture-date-error" role="alert">
              ${plIcon('alert')}
              <div><strong>Check the date: "${esc(badDate)}" is not a real date.</strong><span>Edit it above or remove it. Nothing is saved until the date is valid.</span></div>
            </div>
            <div class="adv-head-tools"><button type="button" class="adv-tool-btn" data-clear-capture-draft="1">Cancel draft</button></div>
          </div>
        `;
      }
      return;
    }
    capInput?.removeAttribute('aria-invalid');
    capInput?.removeAttribute('aria-describedby');

    const planned = planDraftWithEngine(text);
    const items = Array.isArray(planned.items) ? planned.items : [];
    if (!items.length) {
      if (submitBtn) submitBtn.textContent = 'Plan';
      if (drawer) {
        drawer.hidden = true;
        drawer.innerHTML = '';
      }
      return;
    }

    const isDecomposed = Boolean(
      state.draft.decomposedItems && state.draft.decomposedForText === text
    );
    const isWindowPrompt =
      typeof plLooksLikeWindowConstraint === 'function' &&
      (typeof plAiPrefs !== 'function' || plAiPrefs().pilot1Enabled !== false) &&
      plLooksLikeWindowConstraint(text);
    const headTools = `
      <div class="adv-head-tools">
        ${isWindowPrompt ? '<button type="button" class="adv-tool-btn" data-act="ai-from-capture">Plan window</button>' : ''}
        ${
          isDecomposed
            ? `<button type="button" class="adv-tool-btn" data-retry-decompose="1"${state.aiDecomposeBusy ? ' disabled' : ''}>Retry</button>
               <button type="button" class="adv-tool-btn" data-undo-decompose="1">Undo breakdown</button>`
            : ''
        }
        <button type="button" class="adv-tool-btn" id="btn-advisor-open-details">Details</button>
        <button type="button" class="adv-tool-btn" data-clear-capture-draft="1" aria-label="Cancel this draft">Cancel</button>
      </div>
    `;

    const scanMeta = state.draft.scanMeta;
    const scanBannerHtml = scanMeta
      ? `
      <div class="capture-scan-strip" id="scan-review-banner">
        <div class="capture-scan-strip-main">
          ${scanMeta.thumbDataUrl ? `<img class="capture-scan-thumb" src="${esc(scanMeta.thumbDataUrl)}" alt="Scanned image preview">` : ''}
          <div class="capture-scan-copy">
            <strong>Scanned draft. Check the amount and date before adding.</strong>
            <div class="adv-chip-row">
              ${scanMeta.amount ? `<span class="adv-fact tabular">${esc(scanMeta.amount)}</span>` : ''}
              ${scanMeta.counterparty ? `<span class="adv-fact">${esc(scanMeta.counterparty)}</span>` : ''}
              ${scanMeta.dateHint ? `<span class="adv-fact">${esc(scanMeta.dateHint)}</span>` : ''}
              <span class="adv-fact">${esc(scanMeta.confidence || 'medium')} confidence</span>
            </div>
          </div>
        </div>
        <button type="button" class="adv-tool-btn" data-clear-scan-draft="1" aria-label="Clear scanned draft">Clear scan</button>
      </div>
    `
      : '';

    if (items.length > 1) {
      const excluded = state.draft.excludedMultiIdx || {};
      const visibleEntries = items
        .map((it, idx) => ({ it, idx }))
        .filter((e) => !excluded[e.idx]);
      const excludedCount = items.length - visibleEntries.length;
      if (submitBtn) {
        submitBtn.textContent = visibleEntries.length > 1 ? `Plan All ${visibleEntries.length}` : 'Add Plan';
      }
      if (!drawer) return;
      const hl = planned.highlights || {};
      const hlChips = [
        ...(hl.people || []).map((p) => `@${p}`),
        ...(hl.bus || []).map((b) => plUnitLabel({ buId: b })),
        ...(hl.amounts || []).map((a) => `$${fmtInt(a)}`),
        ...(hl.dates || []).slice(0, 2)
      ].filter(Boolean);
      drawer.hidden = false;
      drawer.innerHTML = `
        <div class="adv-preview-col">
          ${scanBannerHtml}
          <div class="adv-preview-head">
            <span class="adv-preview-title">${visibleEntries.length} plan${visibleEntries.length === 1 ? '' : 's'} found. Check them before adding.</span>
            ${headTools}
          </div>
          ${hlChips.length ? `<div class="ai-chips" aria-label="Detected entities">${hlChips.map((c) => `<span class="ai-chip">${esc(c)}</span>`).join('')}</div>` : ''}
          ${
            excludedCount > 0
              ? `<button type="button" class="adv-tool-btn" data-reset-excluded="1">Restore ${excludedCount} removed</button>`
              : ''
          }
          <div class="adv-multi-list">
            ${visibleEntries
              .map(({ it: rawIt, idx }) => {
                const dec = draftPersonDecision(rawIt);
                const it = dec.p;
                const wStr = it.planDate ? plDayLabel(it.planDate) : 'Someday';
                const sStr = it.horizon === 'backlog' ? '' : PL_SLOT_NAMES[plSlotOf(it)] || '';
                const stepsLen = Array.isArray(it.checklist) ? it.checklist.length : 0;
                return `
                  <div class="adv-multi-row">
                    <div class="adv-multi-row-main">
                      <strong class="adv-multi-title" dir="auto">${esc(it.title)}</strong>
                      <span class="adv-multi-meta">
                        <span>${esc(plUnitLabel(it))}</span>
                        ${it.assigneeName ? `<span>@${esc(it.assigneeName)}, not sent</span>` : dec.check ? `<span class="adv-person-flag">${esc(dec.check.name)} ${esc(dec.check.reason)}, not assigned</span>` : ''}
                        ${it.amount > 0 ? `<span class="tabular">$${fmtInt(it.amount)}</span>` : ''}
                        <span class="tabular">${esc(wStr)}${sStr ? `, ${esc(sStr.toLowerCase())}` : ''}</span>
                        <span class="tabular">${esc(plDur(it.estMin || 20))}</span>
                        ${stepsLen > 0 ? `<span class="tabular">${stepsLen} steps</span>` : ''}
                      </span>
                    </div>
                    <span class="adv-multi-acts">
                      <button type="button" class="adv-tool-btn" data-act="ai-edit-multi" data-idx="${idx}" aria-label="Edit ${esc(it.title)}">Edit</button>
                      <button type="button" class="adv-x-btn" data-exclude-multi="${idx}" aria-label="Remove ${esc(it.title)} from this batch">${plIcon('x')}</button>
                    </span>
                  </div>
                `;
              })
              .join('')}
          </div>
        </div>
      `;
      return;
    }

    const personDec = draftPersonDecision(items[0]);
    const it = personDec.p;
    const pc = personDec.check;
    const personHtml = pc
      ? `
        <div class="adv-person-check" role="group" aria-labelledby="adv-person-q">
          <span class="adv-person-q" id="adv-person-q">${plIcon('alert', 'sm')}<span><strong>${esc(pc.name)}</strong> ${esc(pc.reason)}. Choose before assigning.</span></span>
          <div class="adv-chip-row">
            <button type="button" class="adv-chip-btn" data-person-choice="unassigned" data-person-key="${esc(pc.key)}" aria-pressed="${personDec.choice === 'unassigned'}">Keep unassigned</button>
            ${pc.options
              .map(
                (m) => `<button type="button" class="adv-chip-btn" data-person-choice="${esc(m.id)}" data-person-key="${esc(pc.key)}" aria-pressed="${personDec.choice === m.id}">@${esc(m.name)}${m.role ? `<span class="adv-note">${esc(m.role)}</span>` : ''}</button>`
              )
              .join('')}
            ${pc.assigned && !pc.options.length ? `<button type="button" class="adv-chip-btn" data-person-choice="__new__" data-person-key="${esc(pc.key)}" aria-pressed="${personDec.choice === '__new__'}">Add ${esc(pc.name)} to the team</button>` : ''}
            <button type="button" class="adv-chip-btn" data-pick-draft-person="1"><span class="adv-k">Person</span><span class="adv-v">Someone else</span></button>
          </div>
        </div>
      `
      : '';
    const clusterMeta = CLUSTERS.find((c) => c.id === it.category) || CLUSTERS[3];
    const buMeta = BHFIRMS_BUS.find((b) => b.id === it.buId);
    const pSched = computeShiaPrayerTimesForDate(it.planDate || todayIso());
    const slot = plSlotOf(it);
    const slotText = {
      morning: `Morning, after Fajr ${pSched.fajr.time24}`,
      afternoon: `Afternoon, after Dohor ${pSched.dhuhr.time24}`,
      evening: `Evening, after Maghrib ${pSched.maghrib.time24}`
    }[slot];
    const steps = Array.isArray(it.checklist) ? it.checklist : [];
    const alarmAt = Number(it.dueAt || it.matureAt || 0);
    const pushOn = plDeviceAlertsReady();

    if (submitBtn) {
      submitBtn.textContent = it.isDelegated ? 'Assign Plan' : 'Add Plan';
    }
    if (!drawer) return;

    const chip = (attr, key, value, active, label) =>
      `<button type="button" class="adv-chip-btn${active ? ' active' : ''}" ${attr} aria-label="${esc(label)}: ${esc(value)}. Change"><span class="adv-k">${esc(key)}</span><span class="adv-v">${value}</span></button>`;

    drawer.hidden = false;
    drawer.innerHTML = `
      <div class="adv-preview-col">
        ${scanBannerHtml}
        <div class="adv-preview-head">
          <span class="adv-preview-title">${esc(it.title)}</span>
          ${headTools}
        </div>
        <div class="adv-chip-row">
          ${chip('data-cycle-draft-when="1"', 'Date', esc(it.timingLabel || (it.planDate ? plDayLabel(it.planDate) : 'Someday')), Boolean(state.draft.whenOverride), 'Date')}
          ${it.horizon !== 'backlog' ? chip('data-cycle-draft-slot="1"', 'Window', `<span class="tabular">${esc(slotText)}</span>`, Boolean(state.draft.daySlotOverride), 'Prayer window') : ''}
          ${chip('data-cycle-draft-est="1"', 'Length', `<span class="tabular">${esc(plDur(it.estMin || 20))}</span>`, Boolean(state.draft.estMinOverride), 'Length')}
          ${chip('data-cycle-draft-bu="1"', 'Unit', esc(buMeta ? buMeta.short : 'Personal'), Boolean(state.draft.buOverride), 'Business unit')}
          ${chip('data-cycle-draft-cluster="1"', 'Type', esc(clusterMeta.shortLabel), Boolean(state.draft.clusterOverride), 'Type')}
          ${
            pc && !it.assigneeName
              ? ''
              : it.assigneeName
              ? `<button type="button" class="adv-chip-btn active" data-pick-draft-person="1" aria-label="Person: ${esc(it.assigneeName)}, not notified. Change"><span class="adv-k">Person</span><span class="adv-v">@${esc(it.assigneeName)}</span><span class="adv-note">not notified</span></button>`
              : `<button type="button" class="adv-chip-btn" data-pick-draft-person="1"><span class="adv-k">Person</span><span class="adv-v">Add</span></button>`
          }
          ${it.amount > 0 ? `<span class="adv-fact tabular">$${fmtInt(it.amount)}</span>` : ''}
          ${
            it.hasAlarm && alarmAt > 0
              ? `<span class="adv-fact"><span class="adv-k">${it.isHold ? 'Wait until' : 'Alert'}</span><span class="tabular">${esc(plDayWord(epochToIsoLocal(alarmAt)))} ${esc(plClock(alarmAt))}</span></span>${
                  pushOn
                    ? ''
                    : `<button type="button" class="adv-chip-btn is-setup" data-adv-enable-push="1">Turn on alerts for this device</button>`
                }`
              : ''
          }
          ${
            it.autoDeferredReason && !state.draft.keepTodayOverride
              ? `<button type="button" class="adv-chip-btn" data-keep-today="1"><span class="adv-k">${esc(it.autoDeferredReason)}</span><span class="adv-v">Keep today</span></button>`
              : ''
          }
        </div>
        ${personHtml}
        ${
          it.assigneeName || it.isTheoCandidate
            ? `<div class="adv-chip-row adv-external-row">
                ${
                  it.assigneeName
                    ? `<button type="button" class="adv-tool-btn is-external" id="btn-add-and-whatsapp">Assign and open WhatsApp${plIcon('external', 'sm')}</button>`
                    : ''
                }
                ${
                  it.isTheoCandidate
                    ? `<button type="button" class="adv-tool-btn is-external" data-hand-to-theo="1">Hand to THEO${plIcon('external', 'sm')}</button>`
                    : ''
                }
              </div>`
            : ''
        }
        ${
          steps.length > 0
            ? `<div class="adv-steps-preview">${steps
                .slice(0, 6)
                .map((st, sIdx) => `<span class="adv-step-pill"><span class="tabular">${sIdx + 1}</span> ${esc(st.text)}</span>`)
                .join('')}</div>`
            : ''
        }
      </div>
    `;
  }

  /* ============================================================================
     EXECUTIVE TICKER ROW RENDERER (WITH CHECKLIST, PRIORITY & DELEGATION OVERRIDE)
     ============================================================================ */
  function renderTickerRowHtml(item, now = Date.now()) {
    const cluster = CLUSTERS.find((c) => c.id === item.category) || CLUSTERS[3];
    const targetAt = Number(item.matureAt || item.dueAt || 0);
    const isHold = isHoldOrTimerRecord(item);
    const isMatured = !item.completed && targetAt > 0 && now >= targetAt && isHold;
    const isOverdue = !item.completed && Boolean(item.hasAlarm) && targetAt > 0 && now >= targetAt && !isHold;
    const isHolding = !item.completed && targetAt > now && isHold;
    const isExpanded = state.expandedRowId === item.id;
    const pri = item.priority || 'p3';

    const rowCls = [
      'ticker-row-card',
      item.completed
        ? 'completed'
        : isMatured
          ? 'matured'
          : isOverdue
            ? 'overdue'
            : isHolding
              ? 'holding'
              : '',
      !item.completed && pri === 'p1' ? 'priority-p1' : !item.completed && pri === 'p2' ? 'priority-p2' : '',
      isExpanded ? 'expanded' : ''
    ]
      .filter(Boolean)
      .join(' ');

    const countdown = formatCountdown(targetAt, now);
    let progressPct = 0;
    if (isHold && !item.completed && item.createdAt && targetAt > item.createdAt) {
      progressPct = Math.max(
        4,
        Math.min(100, Math.round(((now - item.createdAt) / (targetAt - item.createdAt)) * 100))
      );
    }

    const steps = Array.isArray(item.checklist) ? item.checklist : [];
    const doneSteps = steps.filter((s) => s.done).length;
    const stepsBadge =
      steps.length > 0
        ? `<span class="t-pill steps tabular" aria-label="Deliverable steps">${doneSteps}/${steps.length} steps</span>`
        : '';

    const priBadge =
      pri === 'p1'
        ? `<span class="t-pill p1">P1</span>`
        : pri === 'p2'
          ? `<span class="t-pill p2">P2</span>`
          : '';

    const buMeta = BHFIRMS_BUS.find((b) => b.id === item.buId);
    const buBadge = buMeta ? `<span class="t-pill">${esc(buMeta.short)}</span>` : '';

    let delBadge = '';
    if (item.isDelegated) {
      const st = item.delegationStatus || 'assigned';
      const stMap = {
        assigned: { lbl: `${item.assigneeName || 'Team'} · Assigned`, cls: 'person' },
        sent: { lbl: `${item.assigneeName} · Dispatched`, cls: 'person' },
        seen: { lbl: `${item.assigneeName} · Seen`, cls: 'person' },
        working: { lbl: `${item.assigneeName} · Working`, cls: 'timer' },
        blocked: { lbl: `${item.assigneeName} · Blocked`, cls: 'p1' },
        done: { lbl: `${item.assigneeName} · Verify`, cls: 'matured' },
        verified: { lbl: `${item.assigneeName} · Verified`, cls: 'matured' }
      };
      const meta = stMap[st] || stMap.assigned;
      delBadge = `<span class="t-pill ${meta.cls}">${esc(meta.lbl)}</span>`;
    } else if (item.subTag) {
      const normSub = String(item.subTag).replace(/[\s·•-]+/g, '').toLowerCase();
      const normBu = buMeta ? String(buMeta.short).replace(/[\s·•-]+/g, '').toLowerCase() : '';
      if (!normBu || normSub !== normBu) {
        delBadge = `<span class="t-pill">${esc(item.subTag)}</span>`;
      }
    }

    const doneVerb =
      item.delegationStatus === 'done'
        ? '✓ Verify & Close'
        : cluster.id === 'verify'
          ? '✓ Verified'
          : cluster.id === 'shipping'
            ? '✓ Received'
            : cluster.id === 'people'
              ? '✓ Completed'
              : cluster.id === 'payments'
                ? '✓ Paid'
                : '✓ Done';

    const checklistDrawerHtml = `
      <div class="checklist-drawer-box">
        <div style="display:flex;align-items:center;justify-content:space-between;font-size:10.5px;font-weight:800;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.05em">
          <span>Deliverable Checklist (${doneSteps}/${steps.length})</span>
          <button type="button" class="mini-chip" data-act="open-workbench" data-id="${esc(item.id)}">✎ Full Task Workbench</button>
        </div>
        ${steps
          .map(
            (st) => `
          <div class="checklist-step-row ${st.done ? 'done' : ''}" data-act="toggle-step" data-id="${esc(item.id)}" data-step-id="${esc(st.id)}" style="cursor:pointer">
            <button type="button" class="checklist-step-check" data-act="toggle-step" data-id="${esc(item.id)}" data-step-id="${esc(st.id)}">${st.done ? '✓' : ''}</button>
            <span style="flex:1">${esc(st.text)}</span>
            <button type="button" class="mini-chip" data-act="delete-step" data-id="${esc(item.id)}" data-step-id="${esc(st.id)}" style="padding:1px 5px;font-size:10px" aria-label="Remove step">✕</button>
          </div>
        `
          )
          .join('')}
        <div style="display:flex;gap:5px;margin-top:3px">
          <input
            type="text"
            class="bento-inline-input"
            enterkeyhint="done"
            data-step-input-for="${esc(item.id)}"
            placeholder="+ Add deliverable step or checkpoint…"
          >
          <button type="button" class="bento-inline-btn" data-act="add-step" data-id="${esc(item.id)}">+ Step</button>
        </div>
      </div>
    `;

    const completedTimeBadge =
      item.completed
        ? `<span class="t-pill matured">✓ Completed${
            item.completedAt || item.updatedAt
              ? ` · ${esc(
                  new Date(Number(item.completedAt || item.updatedAt)).toLocaleDateString('en-US', {
                    month: 'short',
                    day: 'numeric'
                  })
                )}`
              : ''
          }</span>
          <button type="button" class="mini-chip" data-act="toggle-done" data-id="${esc(item.id)}" style="padding:2px 7px;font-size:10px" aria-label="Reopen task">↺ Reopen</button>`
        : '';

    const delegationStageOverrideHtml = item.isDelegated
      ? `
        <div style="display:flex;align-items:center;justify-content:space-between;gap:6px;flex-wrap:wrap;padding:6px 8px;border-radius:6px;background:var(--bg-elevated);border:1px solid var(--border-subtle)">
          <span style="font-size:10.5px;font-weight:800;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.05em">
            Stage (${esc(item.assigneeName || 'Staff')}):
          </span>
          <div class="del-stage-stepper">
            ${['assigned', 'sent', 'seen', 'working', 'done']
              .map(
                (stKey) => `
              <button
                type="button"
                class="del-stage-pill ${(item.delegationStatus || 'assigned') === stKey ? `active-${stKey}` : ''}"
                data-act="set-del-stage"
                data-id="${esc(item.id)}"
                data-stage="${stKey}"
              >${stKey === 'assigned' ? 'Assigned' : stKey === 'sent' ? 'Sent' : stKey === 'seen' ? 'Seen' : stKey === 'working' ? 'Working' : 'Done'}</button>
            `
              )
              .join('')}
          </div>
        </div>
      `
      : '';

    const pillsInnerHtml = [
      completedTimeBadge,
      priBadge,
      stepsBadge,
      buBadge,
      delBadge,
      item.amount > 0 ? `<span class="t-pill amt">$${fmtInt(item.amount)}</span>` : '',
      !item.completed && targetAt > 0 && (targetAt > now || isMatured || isOverdue)
        ? `<span class="t-pill ${
            isMatured || item.delegationStatus === 'done'
              ? 'matured'
              : isOverdue
                ? 'p1'
                : 'timer'
          } tabular">${isMatured ? 'Ready' : isOverdue ? 'Due' : esc(countdown)}</span>`
        : !item.completed && item.planDate
          ? `<span class="t-pill tabular">${esc(formatIsoFriendly(item.planDate, false))}</span>`
          : ''
    ]
      .filter(Boolean)
      .join('');

    return `
      <div class="${rowCls}" data-row-id="${esc(item.id)}">
        <div class="ticker-main-line" data-row-toggle="${esc(item.id)}">
          <button
            type="button"
            class="ticker-check-btn"
            data-act="toggle-done"
            data-id="${esc(item.id)}"
            aria-label="${esc(doneVerb)}"
          >✓</button>
          <span class="ticker-title">${esc(item.title)}</span>
          <div class="ticker-pills">${pillsInnerHtml}</div>
        </div>

        ${
          item.notes && !isExpanded
            ? `<div style="padding:0 12px 5px 38px;font-size:11px;color:var(--text-secondary);white-space:nowrap;overflow:hidden;text-overflow:ellipsis">📋 ${esc(
                item.notes
              )}</div>`
            : ''
        }

        ${
          item.staffNote
            ? `<div style="padding:0 12px 6px 38px;font-size:11.5px;color:var(--emerald)">💬 <strong>${esc(
                item.assigneeName || 'Staff'
              )}:</strong> ${esc(item.staffNote)}</div>`
            : ''
        }

        <div class="ticker-action-drawer" ${isExpanded ? '' : 'hidden'}>
          ${
            item.notes
              ? `<div style="padding:7px 9px;border-radius:6px;background:var(--bg-card);border:1px solid var(--border-subtle);font-size:11.5px;color:var(--text-secondary)"><strong>Instructions / Notes:</strong> ${esc(
                  item.notes
                )}</div>`
              : ''
          }
          ${delegationStageOverrideHtml}
          ${checklistDrawerHtml}
          <div class="ticker-act-btns">
            ${
              !item.completed
                ? `
              <button type="button" class="t-act-btn primary" data-act="toggle-done" data-id="${esc(item.id)}">${esc(doneVerb)}</button>
              <button type="button" class="t-act-btn" data-act="open-workbench" data-id="${esc(item.id)}">✎ Edit / Plan</button>
              <button type="button" class="t-act-btn wa" data-act="whatsapp" data-id="${esc(item.id)}">
                📲 ${item.isDelegated ? `WhatsApp ${esc(item.assigneeName)}` : 'Delegate / WhatsApp'}
              </button>
              ${
                item.isDelegated
                  ? `<button type="button" class="t-act-btn" data-act="copy-link" data-id="${esc(item.id)}">🔗 Copy Link</button>`
                  : ''
              }
              <button type="button" class="t-act-btn" data-act="set-horizon" data-id="${esc(item.id)}" data-horizon="today">Today</button>
              <button type="button" class="t-act-btn" data-act="set-horizon" data-id="${esc(item.id)}" data-horizon="tomorrow">Tomorrow</button>
              <button type="button" class="t-act-btn" data-act="snooze-1d" data-id="${esc(item.id)}">+24h</button>
              <button type="button" class="t-act-btn" data-act="snooze-3d" data-id="${esc(item.id)}">+3d</button>
              ${
                isHolding
                  ? `<button type="button" class="t-act-btn" data-act="release-now" data-id="${esc(item.id)}">Ready Now</button>`
                  : ''
              }
              <button type="button" class="t-act-btn ${state.clusterPickerRowId === item.id ? 'primary' : ''}" data-act="move-cluster" data-id="${esc(item.id)}">Group: ${esc(cluster.shortLabel)} ▾</button>
            `
                : `
              <button type="button" class="t-act-btn" data-act="toggle-done" data-id="${esc(item.id)}">↺ Reopen</button>
            `
            }
            <button type="button" class="t-act-btn danger" data-act="delete" data-id="${esc(item.id)}">✕</button>
          </div>
          ${
            !item.completed && state.clusterPickerRowId === item.id
              ? `
            <div class="ticker-cluster-picker">
              <span class="ticker-cluster-picker-lbl">Group:</span>
              ${getClustersByFrequency()
                .map(
                  (c) => `
                <button
                  type="button"
                  class="mini-chip ${(item.category || 'work') === c.id ? 'active' : ''}"
                  data-act="set-cluster"
                  data-id="${esc(item.id)}"
                  data-cluster="${c.id}"
                >${esc(c.shortLabel)}</button>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        </div>

        ${
          isHold && !item.completed && targetAt > 0
            ? `<div class="ticker-progress-bar"><div class="ticker-progress-fill" style="width:${progressPct}%;background:${
                isMatured ? 'var(--emerald)' : 'var(--brass)'
              }"></div></div>`
            : ''
        }
      </div>
    `;
  }

  /* ============================================================================
     TAB 1: PLANNING: TODAY-FIRST DAY, SEVEN DATED LOADS, DOMAINS, DONE HISTORY,
     EARLIER-PLAN REVIEW, PREVIEWED BULK ACTIONS, MOVE SHEET, UNDO & ROW MENUS
     ============================================================================ */
  const PL_BUDGET_MIN = 240;
  const PL_SLOTS = ['morning', 'afternoon', 'evening'];
  const PL_SLOT_NAMES = { morning: 'Morning', afternoon: 'Afternoon', evening: 'Evening' };
  const PL_DOW = ['Sun', 'Mon', 'Tue', 'Wed', 'Thu', 'Fri', 'Sat'];
  const PL_DOW_LONG = ['Sunday', 'Monday', 'Tuesday', 'Wednesday', 'Thursday', 'Friday', 'Saturday'];
  const PL_MON = ['Jan', 'Feb', 'Mar', 'Apr', 'May', 'Jun', 'Jul', 'Aug', 'Sep', 'Oct', 'Nov', 'Dec'];
  const PL_UNDO_FIELDS = [
    'status',
    'planDate',
    'horizon',
    'kind',
    'hasAlarm',
    'dueAt',
    'matureAt',
    'daySlot',
    'isFocusOutcome',
    'completed',
    'completedAt',
    'delegationStatus',
    'ownerStatusAt', // a reopened or repeating assignment starts a new round; Undo restores the old one
    'staffNote',
    'staffUpdatedAt',
    'estMin', // an overrun repair can lengthen the active plan; Undo restores it with the moves
    'estSource'
  ];
  const PL_ICON_PATHS = {
    chevron: '<path d="M6 9l6 6 6-6"/>',
    left: '<path d="M15 6l-6 6 6 6"/>',
    right: '<path d="M9 6l6 6-6 6"/>',
    more: '<circle cx="5" cy="12" r="1.4"/><circle cx="12" cy="12" r="1.4"/><circle cx="19" cy="12" r="1.4"/>',
    check: '<path d="M5 12.5l4.5 4.5L19 7.5"/>',
    plus: '<path d="M12 5v14M5 12h14"/>',
    undo: '<path d="M9 14L4 9l5-5"/><path d="M4 9h10.5a5.5 5.5 0 0 1 0 11H11"/>',
    tools: '<path d="M4 7h10M18 7h2M4 17h4M12 17h8"/><circle cx="16" cy="7" r="2"/><circle cx="10" cy="17" r="2"/>',
    star: '<path d="M12 3.5l2.6 5.3 5.9.9-4.3 4.1 1 5.8L12 16.9l-5.2 2.7 1-5.8L3.5 9.7l5.9-.9z"/>',
    move: '<rect x="3.5" y="5" width="13" height="15" rx="2"/><path d="M3.5 10h13M14 15h7M18 12l3 3-3 3"/>',
    calendar: '<rect x="3.5" y="5" width="17" height="15" rx="2.5"/><path d="M3.5 10h17M8 3v4M16 3v4"/>',
    balance: '<path d="M12 4v16M6 20h12M5 8h14M5 8l-2.5 6a2.5 2.5 0 0 0 5 0zM19 8l-2.5 6a2.5 2.5 0 0 0 5 0z"/>',
    park: '<rect x="4" y="4" width="16" height="5" rx="1.5"/><path d="M5.5 9v9a2 2 0 0 0 2 2h9a2 2 0 0 0 2-2V9M10 13h4"/>',
    top: '<path d="M12 19V8M6.5 13.5L12 8l5.5 5.5M5 4h14"/>',
    list: '<path d="M9 6h11M9 12h11M9 18h11"/><path d="M4.5 6h.01M4.5 12h.01M4.5 18h.01"/>',
    people: '<circle cx="9" cy="8" r="3.5"/><path d="M2.5 20a6.5 6.5 0 0 1 13 0M16 4.5a3.5 3.5 0 0 1 0 7M18 14.5a6.5 6.5 0 0 1 3.5 5.5"/>',
    edit: '<path d="M4 20h4L19 9l-4-4L4 16z"/><path d="M14 6l4 4"/>',
    trash: '<path d="M4 7h16M10 11v6M14 11v6M6 7l1 13h10l1-13M9 7V4h6v3"/>',
    external: '<path d="M14 4h6v6M20 4l-9 9"/><path d="M18 14v5a1 1 0 0 1-1 1H5a1 1 0 0 1-1-1V7a1 1 0 0 1 1-1h5"/>',
    clock: '<circle cx="12" cy="12" r="8.5"/><path d="M12 7.5V12l3 2"/>',
    moon: '<path d="M20 14.5A8 8 0 0 1 9.5 4a8 8 0 1 0 10.5 10.5z"/>',
    search: '<circle cx="11" cy="11" r="6.5"/><path d="M16 16l4 4"/>',
    form: '<path d="M4 6h16M4 12h10M4 18h13"/>',
    link: '<path d="M10 14a4 4 0 0 0 5.66 0l3-3a4 4 0 0 0-5.66-5.66l-1 1"/><path d="M14 10a4 4 0 0 0-5.66 0l-3 3a4 4 0 0 0 5.66 5.66l1-1"/>',
    x: '<path d="M6 6l12 12M18 6L6 18"/>',
    alert: '<path d="M12 4l9 16H3z"/><path d="M12 10v4M12 17h.01"/>',
    verify: '<path d="M12 3l7 3v5c0 4.5-3 7.8-7 9-4-1.2-7-4.5-7-9V6z"/><path d="M8.5 12l2.5 2.5 4.5-5"/>',
    mic: '<rect x="9" y="3" width="6" height="11" rx="3"/><path d="M5 11a7 7 0 0 0 14 0M12 18v3"/>',
    sunrise: '<path d="M2 18h20M5 21h14M6 15a6 6 0 0 1 12 0M12 7V2m-3 3 3-3 3 3M3 9l2 2m16-2-2 2"/>',
    sun: '<circle cx="12" cy="12" r="4"/><path d="M12 2v2M12 20v2M4.9 4.9l1.4 1.4M17.7 17.7l1.4 1.4M2 12h2M20 12h2M4.9 19.1l1.4-1.4M17.7 6.3l1.4-1.4"/>',
    bell: '<path d="M12 3.5a5.5 5.5 0 0 0-5.5 5.5v3.2L4.8 15a.7.7 0 0 0 .6 1.1h13.2a.7.7 0 0 0 .6-1.1l-1.7-2.8V9A5.5 5.5 0 0 0 12 3.5z"/><path d="M10 19a2 2 0 0 0 4 0"/>',
    'bell-off': '<path d="M8.2 4.9A5.5 5.5 0 0 1 17.5 9v3.2l1.2 2M6.5 9v3.2L4.8 15a.7.7 0 0 0 .6 1.1H16"/><path d="M10 19a2 2 0 0 0 4 0M3.5 3.5l17 17"/>',
    pin: '<path d="M12 21s6.5-5.6 6.5-11a6.5 6.5 0 0 0-13 0c0 5.4 6.5 11 6.5 11z"/><circle cx="12" cy="10" r="2.4"/>',
    device: '<rect x="7" y="3" width="10" height="18" rx="2.5"/><path d="M11 17.5h2"/>',
    'h-wake': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M5 16a7 7 0 0 1 14 0zM2 18h20v2H2z"/><path d="M11 2h2v5h-2zM3 6l1.5-1.5L8 8 6.5 9.5zM16 8l3.5-3.5L21 6l-3.5 3.5zM1 12h3v2H1zM20 12h3v2h-3z"/></g>',
    'h-work': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M2 13l8 2v2h4v-2l8-2v6q0 2-2 2H4q-2 0-2-2z"/><path d="M2 11V8q0-2 2-2h4V3h8v3h4q2 0 2 2v3l-10 2.5zM10 6h4V5h-4z"/></g>',
    'h-skills': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M2 4Q8 4 11 7v14Q8 18 2 18z"/><path d="M13 7q3-3 9-3v14q-6 0-9 3z"/></g>',
    'h-fitness': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M4 5h4v14H4zM16 5h4v14h-4zM9 10h6v4H9z"/><path d="M1 8h2v8H1zM21 8h2v8h-2z"/></g>',
    'h-socializing': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M1 20a7 7 0 0 1 14 0zM4 7a4 4 0 1 0 8 0 4 4 0 1 0-8 0"/><path d="M14 14q8-3 9 6h-6q0-3-3-6M14 8a3.5 3.5 0 1 0 7 0 3.5 3.5 0 1 0-7 0"/></g>',
    'h-videogames': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M7 6h10q4 0 5 6l1 5q0 6-7-1H8q-7 7-7 1l1-5q1-6 5-6M6 8v2H4v2h2v2h2v-2h2v-2H8V8zM14 11h2.4v2.4H14zM17 8h2.4v2.4H17z"/></g>',
    'h-series': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M2 4h20v14H2zM10 7v8l6-4z"/><path d="M6 20h12v2H6z"/></g>',
    'h-music': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M7 7h2v10a4 3.5 0 1 1-2-3zM18 5h2v10a4 3.5 0 1 1-2-3z"/><path d="M7 5l13-3v5L7 10z"/></g>',
    'h-socialmedia': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M2 3h16v12H9l-5 4v-4H2zM5 8v2h2V8zM9 8v2h2V8zM13 8v2h2V8z"/><path d="M20 9h2v10h-2v3l-4-3h-6v-2h10z"/></g>',
    'h-adult18': '<g fill="currentColor" fill-rule="evenodd" stroke="none"><path d="M12 1a11 11 0 1 0 0 22 11 11 0 1 0 0-22M4 9l4-2v10H6v-7l-2 1zM10 7h6v10h-6zM12 9v2h2V9zM12 13v2h2v-2zM17 11h1.5V9H20v2h1.5v1.5H20v2h-1.5v-2H17z"/></g>'
  };

  function plIcon(name, cls = '') {
    return `<svg class="pl-i${cls ? ` ${cls}` : ''}" viewBox="0 0 24 24" aria-hidden="true" focusable="false">${PL_ICON_PATHS[name] || ''}</svg>`;
  }

  function plDur(mins) {
    const m = Math.max(0, Math.round(Number(mins || 0)));
    if (m < 60) return `${m} min`;
    const h = Math.floor(m / 60);
    const r = m % 60;
    return r ? `${h}h ${String(r).padStart(2, '0')}` : `${h}h`;
  }

  function plIsoDateObj(iso) {
    const [y, m, d] = String(iso || '').split('-').map(Number);
    return new Date(y || 1970, (m || 1) - 1, d || 1, 12, 0, 0);
  }

  function plShortDate(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
    const d = plIsoDateObj(iso);
    return `${PL_DOW[d.getDay()]} ${d.getDate()} ${PL_MON[d.getMonth()]}`;
  }

  function plDayMonth(iso) {
    if (!/^\d{4}-\d{2}-\d{2}$/.test(String(iso || ''))) return '';
    const d = plIsoDateObj(iso);
    return `${d.getDate()} ${PL_MON[d.getMonth()]}`;
  }

  function plDayLabel(iso) {
    const t = todayIso();
    if (iso === t) return 'Today';
    if (iso === shiftIsoDate(t, 1)) return 'Tomorrow';
    return plShortDate(iso);
  }

  function plDayWord(iso) {
    const t = todayIso();
    if (iso === t) return 'today';
    if (iso === shiftIsoDate(t, 1)) return 'tomorrow';
    return plShortDate(iso);
  }

  function plTitleFor(iso) {
    const t = todayIso();
    if (iso === t) return `Today, ${plShortDate(iso)}`;
    if (iso === shiftIsoDate(t, 1)) return `Tomorrow, ${plShortDate(iso)}`;
    const d = plIsoDateObj(iso);
    return `${PL_DOW_LONG[d.getDay()]} ${plDayMonth(iso)}`;
  }

  function plDiffDays(a, b) {
    return Math.round((plIsoDateObj(a).getTime() - plIsoDateObj(b).getTime()) / 86400000);
  }

  function plAgo(iso) {
    const n = plDiffDays(todayIso(), iso);
    if (n <= 0) return '';
    return n === 1 ? 'yesterday' : `${n} days ago`;
  }

  function plClock(ms) {
    const d = new Date(Number(ms || 0));
    return `${String(d.getHours()).padStart(2, '0')}:${String(d.getMinutes()).padStart(2, '0')}`;
  }

  function plSlotOf(r) {
    if (PL_SLOTS.includes(r?.daySlot)) return r.daySlot;
    return r?.category === 'family' || r?.category === 'want_to_do' ? 'evening' : 'morning';
  }

  function plSelectedIso() {
    const s = state.selectedPlanDate;
    return s && s !== 'all' && /^\d{4}-\d{2}-\d{2}$/.test(s) ? s : todayIso();
  }

  function plBucket(r, now, tIso) {
    if (matchesPlanDateFilter(r, tIso, now)) return 'today';
    if (isCarriedOverItem(r, now)) return 'earlier';
    const t = Number(r.matureAt || r.dueAt || 0);
    if (isHoldOrTimerRecord(r) && t > now) return 'waiting';
    const iso = itemIsoDate(r);
    if (iso && iso > tIso && r.kind !== 'parked') return 'upcoming';
    return 'someday';
  }

  // One partition of every active plan: today + earlier + upcoming + waiting + someday = total.
  function plModel(now = Date.now()) {
    const tIso = todayIso();
    const active = state.reminders.filter((r) => r && !r.completed && !r.deleted);
    const buckets = { today: [], earlier: [], upcoming: [], waiting: [], someday: [] };
    for (const r of active) buckets[plBucket(r, now, tIso)].push(r);
    const completed = state.reminders.filter((r) => r && r.completed && !r.deleted);
    const ready = buckets.today.filter((r) => isReadyNowItem(r, now));
    const plannedToday = buckets.today.reduce((s, r) => s + Number(r.estMin || 20), 0);
    return { now, tIso, active, buckets, completed, ready, plannedToday, total: active.length };
  }

  // Work in progress to resume: an open plan dated today or earlier with some, not all, checklist steps done.
  // The most recently touched one wins. Holds and delegated work are excluded by the snapshot itself.
  function plResumeId(model) {
    let best = null;
    for (const r of [...model.buckets.today, ...model.buckets.earlier]) {
      const steps = Array.isArray(r.checklist) ? r.checklist : [];
      const done = steps.filter((s) => s && s.done).length;
      if (!steps.length || !done || done === steps.length) continue;
      if (!best || Number(r.updatedAt || 0) > Number(best.updatedAt || 0)) best = r;
    }
    return best ? best.id : '';
  }

  // One ordered snapshot (js/planning/snapshot.js) feeds the badge, the named counts and the next action,
  // so every number on screen is the size of a set that can be opened. Null only if the module is missing.
  function plSnapshot(model = plModel()) {
    if (!window.PlannerSnapshot || typeof window.PlannerSnapshot.build !== 'function') return null;
    try {
      const pick = state.plNextPick && model.active.some((r) => r.id === state.plNextPick) ? state.plNextPick : '';
      if (!pick) state.plNextPick = '';
      return window.PlannerSnapshot.build(model, {
        isHold: isHoldOrTimerRecord,
        isReady: isReadyNowItem,
        focusId: plResumeId(model),
        selectedId: pick
      });
    } catch {
      return null;
    }
  }

  // The overdue reminder set behind the Planning badge: timed reminders whose time has passed, holds excluded.
  function plOverdueSet(model, snap) {
    if (snap && Array.isArray(snap.overdue)) return snap.overdue;
    return model.active.filter(
      (r) => r.hasAlarm && Number(r.dueAt || 0) > 0 && model.now >= Number(r.dueAt) && !isHoldOrTimerRecord(r)
    );
  }

  // Where each overdue reminder's plan lives, so the count explains itself: "9 earlier · 1 on Tue 22 Dec".
  function plOverdueParts(list, model) {
    const today = new Set(model.buckets.today);
    const earlier = new Set(model.buckets.earlier);
    let nEarlier = 0;
    let nToday = 0;
    const byDate = {};
    let other = 0;
    for (const r of list) {
      if (earlier.has(r)) nEarlier += 1;
      else if (today.has(r)) nToday += 1;
      else {
        const iso = itemIsoDate(r);
        if (iso && iso > model.tIso) byDate[iso] = (byDate[iso] || 0) + 1;
        else other += 1;
      }
    }
    const parts = [];
    if (nEarlier) parts.push(`${nEarlier} earlier`);
    if (nToday) parts.push(`${nToday} today`);
    for (const iso of Object.keys(byDate).sort()) parts.push(`${byDate[iso]} on ${plShortDate(iso)}`);
    if (other) parts.push(`${other} undated`);
    return parts;
  }

  function plOverdueLabel(n) {
    return `${n} overdue reminder${n === 1 ? '' : 's'}`;
  }

  // Plain words for where a plan sits relative to today, used wherever a reminder and its plan date differ.
  function plPlanWhere(item, model) {
    const iso = itemIsoDate(item);
    if (!iso) return 'No date';
    if (iso === model.tIso) return 'Planned today';
    if (iso < model.tIso) return `Earlier plan · ${plShortDate(iso)}`;
    return `Plan stays ${plShortDate(iso)}`;
  }

  // The same clock time tomorrow (or the next future day at that time), for "remind me tomorrow".
  function plTomorrowSameTime(dueAt, now = Date.now()) {
    const d = new Date(Number(dueAt || now));
    const t = new Date(now);
    const next = new Date(t.getFullYear(), t.getMonth(), t.getDate() + 1, d.getHours(), d.getMinutes(), 0, 0);
    return next.getTime() > now ? next.getTime() : next.getTime() + 86400000;
  }

  function plItemsOn(iso, model) {
    if (iso === model.tIso) return model.buckets.today;
    // Future dates list only dated plans; holds stay in their own drawer so nothing shows twice.
    return model.active.filter(
      (r) => matchesPlanDateFilter(r, iso, model.now) && plBucket(r, model.now, model.tIso) === 'upcoming'
    );
  }

  function plLoadOn(iso, model) {
    return plItemsOn(iso, model).reduce((s, r) => s + Number(r.estMin || 20), 0);
  }

  function plPriRank(r) {
    return { p1: 0, p2: 1, p3: 2 }[r?.priority || 'p3'] ?? 2;
  }

  function plEarlierSorted(list) {
    // Overdue timed reminders lead Earlier, ahead of flexible work of any priority.
    const now = Date.now();
    const late = (r) => (r.hasAlarm && Number(r.dueAt || 0) > 0 && now >= Number(r.dueAt) && !isHoldOrTimerRecord(r) ? 0 : 1);
    return [...list].sort(
      (a, b) =>
        late(a) - late(b) ||
        plPriRank(a) - plPriRank(b) ||
        String(itemIsoDate(a) || '9999').localeCompare(String(itemIsoDate(b) || '9999')) ||
        Number(a.createdAt || 0) - Number(b.createdAt || 0)
    );
  }

  function plNextPrayer(now = Date.now()) {
    const tIso = todayIso();
    const s = computeShiaPrayerTimesForDate(tIso);
    const list = [
      ['Fajr', s.fajr],
      ['Dohor', s.dhuhr],
      ['Maghrib', s.maghrib]
    ];
    for (const [label, p] of list) {
      if (p && p.epochMs > now) {
        // cd uses the HUD's own countdown so both always read the same.
        return { label, time24: p.time24, inMin: Math.max(1, Math.round((p.epochMs - now) / 60000)), cd: formatCountdown(p.epochMs, now), tomorrow: false };
      }
    }
    const t = computeShiaPrayerTimesForDate(shiftIsoDate(tIso, 1));
    return {
      label: 'Fajr',
      time24: t.fajr.time24,
      inMin: Math.max(1, Math.round((t.fajr.epochMs - now) / 60000)),
      cd: formatCountdown(t.fajr.epochMs, now),
      tomorrow: true
    };
  }

  function plCurrentSlot(now, iso) {
    const s = computeShiaPrayerTimesForDate(iso);
    if (now < s.dhuhr.epochMs) return 'morning';
    if (now < s.maghrib.epochMs) return 'afternoon';
    return 'evening';
  }

  function plEveningCloseTime(iso) {
    const prefs = normalizeNotifPrefs(state.notifPrefs);
    if (prefs.eveningMode === 'fixed') return `${String(prefs.eveningHour).padStart(2, '0')}:00`;
    const s = computeShiaPrayerTimesForDate(iso);
    return plClock(s.maghrib.epochMs + Number(prefs.eveningMaghribOffsetMin || 0) * 60000);
  }

  function plUnlockText(t) {
    return `${plDayWord(epochToIsoLocal(t))} ${plClock(t)}`;
  }

  function plUnitLabel(r) {
    const bu = BHFIRMS_BUS.find((b) => b.id === r.buId);
    if (bu) return bu.short;
    const cl = CLUSTERS.find((c) => c.id === r.category) || CLUSTERS[3];
    return cl.shortLabel;
  }

  function plMetaHtml(item, now, opts = {}) {
    const bits = [];
    if (opts.why) bits.push(`<span class="pl-meta-why">${esc(opts.why)}</span>`);
    if (opts.whyNext) bits.push(`<span class="pl-meta-hold tabular">${esc(opts.whyNext)}</span>`);
    const t = Number(item.matureAt || item.dueAt || 0);
    const hold = isHoldOrTimerRecord(item);
    if (item.hasAlarm && t > 0 && !hold && !item.completed) {
      const due = now >= t;
      bits.push(`<span class="pl-meta-time${due ? ' is-due' : ''} tabular">${due ? 'Due ' : ''}${esc(plClock(t))}</span>`);
    }
    bits.push(`<span>${esc(plUnitLabel(item))}</span>`);
    if (item.priority === 'p1') bits.push('<span class="pl-meta-pri is-p1">Critical</span>');
    else if (item.priority === 'p2') bits.push('<span class="pl-meta-pri">High</span>');
    if (item.assigneeName) bits.push(`<span class="pl-meta-person">@${esc(item.assigneeName)}</span>`);
    if (Number(item.amount) > 0) bits.push(`<span class="tabular">$${fmtInt(item.amount)}</span>`);
    const steps = Array.isArray(item.checklist) ? item.checklist : [];
    if (steps.length) bits.push(`<span class="tabular">${steps.filter((s) => s.done).length}/${steps.length} steps</span>`);
    if (hold && t > now && !item.completed && !opts.whyNext) {
      bits.push(`<span class="pl-meta-hold">${plIcon('clock', 'sm')}Unlocks ${esc(plUnlockText(t))}</span>`);
    }
    if (opts.showDate) {
      const iso = itemIsoDate(item);
      if (iso) bits.push(`<span class="tabular">${esc(plShortDate(iso))}${plAgo(iso) ? `, ${esc(plAgo(iso))}` : ''}</span>`);
    }
    if (opts.done) {
      bits.push(`<span class="tabular">Done ${esc(plClock(item.completedAt || item.updatedAt || now))}</span>`);
    }
    const fr = plFocusRows.get(item.id);
    if (fr && !item.completed) bits.push(`<span class="pl-meta-focus tabular">${fr.running ? 'In focus' : `Paused · ${esc(plFocusClock(fr.ms))}`}</span>`);
    // A length nobody set is labelled; budgets still count it as 20 min so free time is never overstated.
    bits.push(item.estSource === 'unknown' ? '<span class="pl-meta-noest">Length not set</span>' : `<span class="tabular">${esc(plDur(item.estMin || 20))}</span>`);
    return `<span class="pl-row-meta">${bits.join('')}</span>`;
  }

  function plRowHtml(item, now, opts = {}) {
    const id = esc(item.id);
    const title = esc(item.title);
    const star = item.isFocusOutcome
      ? `<span class="pl-star" role="img" aria-label="Pinned">${plIcon('pin')}</span>`
      : '';
    // Changed here and on another device: no checkbox, drag or move until a version is chosen.
    if (plIsReviewLocked(item.id)) return plReviewRowHtml(item, star);
    if (!item.completed && isReadyNowItem(item, now)) {
      const why =
        item.delegationStatus === 'done'
          ? `${esc(item.assigneeName || 'Staff')} reported done`
          : `Hold matured ${esc(plClock(item.matureAt || item.dueAt || now))}`;
      return `
        <div class="pl-row is-ready" data-row-id="${id}">
          <span class="pl-ready-tag">${plIcon('verify')}<span>Ready</span></span>
          <button type="button" class="pl-row-main" data-act="open-verify" data-id="${id}">
            <span class="pl-row-title">${star}${title}</span>
            <span class="pl-row-meta"><span>${why}</span><span>${esc(plUnitLabel(item))}</span>${Number(item.amount) > 0 ? `<span class="tabular">$${fmtInt(item.amount)}</span>` : ''}<span class="tabular">${esc(plDur(item.estMin || 20))}</span></span>
          </button>
          <button type="button" class="pl-verify-btn" data-act="open-verify" data-id="${id}" aria-label="${esc(plEvidenceLabel(item))}: ${title}">${esc(plEvidenceLabel(item))}</button>
        </div>
      `;
    }
    const done = Boolean(item.completed);
    const futureHold = isHoldOrTimerRecord(item) && Number(item.matureAt || item.dueAt || 0) > now;
    // Delegated work and pending holds never complete in one tap: they show the owner's next action instead,
    // and completing them goes through the Review and verify step.
    const delegatedOpen = !done && isDelegatedItem(item) && Boolean(item.assigneeName);
    const locked = !done && (futureHold || delegatedOpen);
    const drag = opts.draggable && !done && !futureHold ? ` draggable="true" data-drag-id="${id}"` : '';
    const dlNext = delegatedOpen ? dlStage(item, now).next : null;
    const rowAction = done
      ? `<button type="button" class="pl-row-btn" data-act="toggle-done" data-id="${id}" aria-label="Reopen ${title}">Reopen</button>`
      : dlNext
        ? `<button type="button" class="pl-row-btn dl-next${dlNext.act === 'open-verify' ? ' is-verify' : ''}" data-act="${dlNext.act}" data-id="${id}" aria-label="${esc(dlNext.label)}: ${title}">${esc(dlNext.label)}</button>`
        : futureHold
          ? ''
          : `<button type="button" class="pl-row-btn is-move" data-act="open-move" data-id="${id}" aria-label="Move ${title}"><span>Move</span>${plIcon('move')}</button>`;
    const lead = locked
      ? `<span class="pl-check is-locked" role="img" aria-label="${futureHold ? 'Waiting' : `With ${esc(item.assigneeName)}`}">${plIcon(futureHold ? 'clock' : 'people')}</span>`
      : `<button type="button" class="pl-check" role="checkbox" aria-checked="${done}" data-act="toggle-done" data-id="${id}" aria-label="${done ? 'Reopen' : 'Complete'} ${title}"><span class="pl-check-ring">${plIcon('check')}</span></button>`;
    return `
      <div class="pl-row${done ? ' is-done' : ''}${futureHold ? ' is-holding' : ''}${delegatedOpen ? ' is-delegated' : ''}" data-row-id="${id}"${drag}>
        ${lead}
        <button type="button" class="pl-row-main" data-act="open-workbench" data-id="${id}">
          <span class="pl-row-title">${star}${title}</span>
          ${plMetaHtml(item, now, opts)}
        </button>
        ${rowAction}
        <button type="button" class="pl-row-more" data-act="open-row-menu" data-id="${id}" aria-haspopup="menu" aria-label="More actions for ${title}">${plIcon('more')}</button>
      </div>
    `;
  }

  function plReviewRowHtml(item, star = '') {
    const id = esc(item.id);
    const title = esc(item.title);
    return `
      <div class="pl-row is-review" data-row-id="${id}">
        <span class="pl-check is-locked is-review" role="img" aria-label="Needs review">${plIcon('alert')}</span>
        <button type="button" class="pl-row-main" data-act="recovery-open" data-id="${id}">
          <span class="pl-row-title">${star}${title}</span>
          <span class="pl-row-meta"><span class="pl-review-tag">Needs review · changed here and on another device</span></span>
        </button>
        <button type="button" class="pl-row-btn is-review" data-act="recovery-open" data-id="${id}" aria-label="Compare versions: ${title}">Compare</button>
      </div>
    `;
  }

  function plRowsHtml(list, now, opts = {}) {
    return list.length ? `<div class="pl-rows">${list.map((r) => plRowHtml(r, now, opts)).join('')}</div>` : '';
  }

  function plSortForDay(list) {
    return [...list].sort(
      (a, b) =>
        Number(Boolean(a.completed)) - Number(Boolean(b.completed)) ||
        plPriRank(a) - plPriRank(b) ||
        Number(a.dueAt || a.createdAt || 0) - Number(b.dueAt || b.createdAt || 0)
    );
  }

  function plReadySectionHtml(model) {
    const n = model.ready.length;
    if (!n) return '';
    // More than two ready plans: show two and keep the rest one tap away, so later sections stay visible.
    // Once expanded it stays expanded for this session while the owner works through them.
    const collapse = n > 2 && !state.plReadyExpanded;
    const rows = collapse ? model.ready.slice(0, 2) : model.ready;
    const toggle =
      n > 2
        ? collapse
          ? `<button type="button" class="pl-btn secondary block pl-ready-more" data-act="ready-expand" aria-expanded="false" aria-controls="pl-ready">Show ${n - 2} more ready</button>`
          : `<button type="button" class="pl-btn ghost block pl-ready-more" data-act="ready-collapse" aria-expanded="true" aria-controls="pl-ready">Show fewer</button>`
        : '';
    return `
      <section class="pl-sec pl-ready" id="pl-ready" aria-labelledby="pl-ready-h">
        <div class="pl-sec-head"><h2 id="pl-ready-h">Ready to verify</h2><span class="pl-sec-count tabular">${n}</span></div>
        ${plRowsHtml(rows, model.now)}
        ${toggle}
      </section>
    `;
  }

  // Repeated occurrences with an explicit seriesId show once, with their count. Equal titles alone never group.
  function plGroupSeries(list) {
    const groups = new Map();
    const out = [];
    for (const r of list) {
      const key = String(r.seriesId || '').trim();
      if (key && groups.has(key)) {
        groups.get(key).items.push(r);
        continue;
      }
      const g = { r, items: [r], key };
      if (key) groups.set(key, g);
      out.push(g);
    }
    return out;
  }

  function plEarlierCardHtml(model, variant, snap = null) {
    const list = model.buckets.earlier;
    const n = list.length;
    if (!n) return '';
    const label = `${n} earlier plan${n === 1 ? '' : 's'}`;
    const oldest = list.map((r) => itemIsoDate(r)).filter(Boolean).sort()[0] || model.tIso;
    if (state.earlierDeferredVisit) {
      return `
        <div class="pl-earlier is-quiet" id="pl-earlier">
          <span class="tabular">${label}</span>
          <button type="button" class="pl-link-btn" data-act="open-earlier-review">Review</button>
        </div>
      `;
    }
    // The allowance chooser draws from Earlier, so it lives here. One filled action: 30 min when it shows.
    const chooser = plFitChooserHtml(model, snap);
    const choosing = chooser.includes('data-act="fit-time"') || Boolean(state.plFit);
    if (variant === 'compact') {
      return `
        <div class="pl-earlier is-compact" id="pl-earlier">
          <div class="pl-earlier-copy"><strong class="tabular">${label}</strong><span>since ${esc(plDayMonth(oldest))}</span></div>
          <div class="pl-earlier-acts">
            <button type="button" class="pl-btn ghost sm" data-act="defer-earlier">Leave for later</button>
            <button type="button" class="pl-btn ${choosing ? 'secondary' : 'primary'} sm" data-act="open-earlier-review" aria-label="Review ${label}">Review ${n}</button>
          </div>
          ${chooser}
        </div>
      `;
    }
    const mins = list.reduce((s, r) => s + Number(r.estMin || 20), 0);
    const peek = plGroupSeries(plEarlierSorted(list)).slice(0, 3);
    return `
      <section class="pl-earlier is-rich" id="pl-earlier" aria-labelledby="pl-earlier-h">
        <h2 class="pl-earlier-title tabular" id="pl-earlier-h">${label}</h2>
        <div class="pl-earlier-acts">
          <button type="button" class="pl-btn ${choosing ? 'secondary' : 'primary'}" data-act="open-earlier-review">Review ${n} plan${n === 1 ? '' : 's'}</button>
          <button type="button" class="pl-btn ghost" data-act="defer-earlier">Leave for later</button>
        </div>
        ${chooser}
        <p class="pl-earlier-note">Choose what belongs today. Nothing moves until you confirm.</p>
        <ul class="pl-earlier-peek" aria-label="Most urgent earlier plans">
          ${peek
            .map(
              ({ r, items }) =>
                `<li><span class="pl-peek-title">${esc(r.title)}${items.length > 1 ? ` <span class="pl-peek-n tabular">· ${items.length} occurrences</span>` : ''}</span><span class="pl-peek-meta tabular">${esc(plUnitLabel(r))} · ${esc(plShortDate(itemIsoDate(r)))}</span></li>`
            )
            .join('')}
        </ul>
        <p class="pl-earlier-foot tabular">From ${esc(plDayMonth(oldest))} · ${esc(plDur(mins))} in total</p>
      </section>
    `;
  }

  function plComingUpHtml(model) {
    const by = {};
    for (const r of model.buckets.upcoming) {
      const iso = itemIsoDate(r);
      if (!iso) continue;
      if (!by[iso]) by[iso] = { n: 0, m: 0 };
      by[iso].n += 1;
      by[iso].m += Number(r.estMin || 20);
    }
    const dates = Object.keys(by).sort().slice(0, 5);
    const lines = dates.map(
      (iso) => `
        <button type="button" class="pl-line" data-plan-date="${iso}">
          <span class="pl-line-l">${esc(plDayLabel(iso))}</span>
          <span class="pl-line-r tabular">${by[iso].n} plan${by[iso].n === 1 ? '' : 's'} · ${esc(plDur(by[iso].m))}${plIcon('right', 'sm')}</span>
        </button>
      `
    );
    if (!dates.length) {
      lines.push('<div class="pl-line is-static"><span class="pl-line-l">Nothing dated in the coming days</span></div>');
    }
    if (model.buckets.waiting.length) {
      lines.push(`
        <button type="button" class="pl-line" data-act="open-week-drawer" data-drawer="holds">
          <span class="pl-line-l">Holds and timers</span>
          <span class="pl-line-r tabular">${model.buckets.waiting.length} waiting${plIcon('right', 'sm')}</span>
        </button>
      `);
    }
    if (model.buckets.someday.length) {
      lines.push(`
        <button type="button" class="pl-line" data-act="open-week-drawer" data-drawer="someday">
          <span class="pl-line-l">Someday and ideas</span>
          <span class="pl-line-r tabular">${model.buckets.someday.length}${plIcon('right', 'sm')}</span>
        </button>
      `);
    }
    const np = plNextPrayer(model.now);
    lines.push(`
      <button type="button" class="pl-line pl-prayer-line" data-open-prayer="1">
        <span class="pl-line-l">Next prayer · ${esc(np.label)}</span>
        <span class="pl-line-r tabular">${esc(np.time24)}${np.tomorrow ? ' tomorrow' : ''} · in ${esc(np.cd)}${plIcon('right', 'sm')}</span>
      </button>
    `);
    lines.push(`
      <button type="button" class="pl-line" data-plan-date="all">
        <span class="pl-line-l">All dates</span>
        <span class="pl-line-r tabular">${model.total} plan${model.total === 1 ? '' : 's'}${plIcon('right', 'sm')}</span>
      </button>
    `);
    return `
      <section class="pl-sec pl-coming" id="pl-coming" aria-labelledby="pl-coming-h">
        <div class="pl-sec-head"><h2 id="pl-coming-h">Coming up</h2></div>
        <div class="pl-lines">${lines.join('')}</div>
      </section>
    `;
  }

  function plSlotFormHtml(slot, iso) {
    const name = PL_SLOT_NAMES[slot];
    return `
      <form class="pl-inline-form" data-inline-slot-form="${slot}" data-slot-date="${esc(iso)}">
        <label class="sr-only" for="pl-slot-input-${slot}">New plan for ${name.toLowerCase()}</label>
        <input type="text" class="pl-inline-input" id="pl-slot-input-${slot}" data-slot-inline-input="${slot}" enterkeyhint="done" placeholder="Plan for ${name.toLowerCase()}, ${esc(plDayWord(iso))}" required>
        <button type="submit" class="pl-btn primary sm">Add</button>
        <button type="button" class="pl-btn ghost sm" data-toggle-slot-add="${slot}">Cancel</button>
      </form>
    `;
  }

  function plPeriodsHtml(iso, model, opts = {}) {
    const isToday = iso === model.tIso;
    const p = computeShiaPrayerTimesForDate(iso);
    const wins = {
      morning: `Fajr ${p.fajr.time24} to Dohor ${p.dhuhr.time24}`,
      afternoon: `Dohor ${p.dhuhr.time24} to Maghrib ${p.maghrib.time24}`,
      evening: `After Maghrib ${p.maghrib.time24}`
    };
    const cur = isToday ? plCurrentSlot(model.now, iso) : '';
    const items = plItemsOn(iso, model).filter((r) => !isReadyNowItem(r, model.now));
    const graceDone = isToday
      ? model.completed.filter((r) => isRecentlyCompleted(r, model.now) && (itemIsoDate(r) === iso || !itemIsoDate(r)))
      : [];
    let html = '';
    for (const s of PL_SLOTS) {
      const list = plSortForDay([...items, ...graceDone].filter((r) => plSlotOf(r) === s));
      const mins = list.filter((r) => !r.completed).reduce((t, r) => t + Number(r.estMin || 20), 0);
      const past = isToday && PL_SLOTS.indexOf(s) < PL_SLOTS.indexOf(cur);
      const composerOpen = state.activeInlineSlotId === s;
      if (!list.length && past && !composerOpen) continue;
      const name = PL_SLOT_NAMES[s];
      html += `
        <section class="pl-period${list.length ? '' : ' is-empty'}${s === cur ? ' is-now' : ''}" data-period="${s}" aria-labelledby="pl-p-${s}">
          <div class="pl-period-head">
            <h3 id="pl-p-${s}"><span class="pl-period-name">${name}</span><span class="pl-period-window tabular">${esc(wins[s])}</span></h3>
            ${mins ? `<span class="pl-period-load tabular">${esc(plDur(mins))}</span>` : ''}
            ${list.length && !composerOpen ? `<button type="button" class="pl-period-add" data-toggle-slot-add="${s}" aria-label="Add a plan to ${name.toLowerCase()}">${plIcon('plus')}</button>` : ''}
          </div>
          ${s === cur ? `<div class="pl-now"><span class="tabular">Now ${esc(plClock(model.now))}</span></div>` : ''}
          ${plRowsHtml(opts.skipIds ? list.filter((r) => !opts.skipIds.has(r.id)) : list, model.now, { draggable: opts.draggable })}
          ${
            composerOpen
              ? plSlotFormHtml(s, iso)
              : list.length
                ? ''
                : `<button type="button" class="pl-insert" data-toggle-slot-add="${s}">${plIcon('plus')}<span>Add to ${name.toLowerCase()}</span></button>`
          }
          ${
            s === 'evening' && isToday
              ? `<div class="pl-close-row">${ecCloseButtonHtml('pl-btn secondary', `from ${plEveningCloseTime(iso)}`)}</div>`
              : ''
          }
        </section>
      `;
    }
    return html;
  }

  function plDoneTodayHtml(model) {
    const list = model.completed
      .filter((r) => epochToIsoLocal(r.completedAt || r.updatedAt || 0) === model.tIso && !isRecentlyCompleted(r, model.now))
      .sort((a, b) => Number(b.completedAt || 0) - Number(a.completedAt || 0));
    if (!list.length) return '';
    return `
      <details class="pl-drawer" data-drawer="done-today">
        <summary><span>Done today</span><span class="pl-drawer-n tabular">${list.length}</span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
        ${plRowsHtml(list, model.now, { done: true })}
      </details>
    `;
  }

  function plOverloadHtml(model) {
    const over = model.plannedToday - PL_BUDGET_MIN;
    if (over <= 0) return '';
    return `
      <div class="pl-over" role="status">
        ${plIcon('alert')}
        <div class="pl-over-copy"><strong class="tabular">Over 4h by ${esc(plDur(over))}</strong><span>Smart balance previews what can move while high priority, pinned, timed and held plans stay.</span></div>
        <button type="button" class="pl-btn secondary sm" data-act="preview-smart-balance">Preview balance</button>
      </div>
    `;
  }

  function plEmptyDayHtml(iso, model) {
    if (iso === model.tIso) {
      return `
        <section class="pl-empty" id="pl-empty" aria-labelledby="pl-empty-h">
          <h2 id="pl-empty-h">Nothing planned yet</h2>
          <button type="button" class="pl-example" data-example-text="Call Karim tomorrow after Dohor">Call Karim tomorrow after Dohor</button>
          <p>Write plans the way you say them. Date, prayer window and person appear for you to check before anything saves.</p>
        </section>
      `;
    }
    return `
      <div class="pl-empty is-day" id="pl-empty">
        <h2>Nothing on ${esc(plShortDate(iso))}</h2>
        <p class="tabular">4h budget.</p>
      </div>
    `;
  }

  // Overdue reminders lead as one card: the count names its set, Review opens exactly those IDs, and the
  // first one in snapshot order shows its title, time and a safe action. Plans keep their dates.
  function plOverdueCardHtml(model, snap, opts = {}) {
    const list = plOverdueSet(model, snap);
    const n = list.length;
    if (!n) return '';
    const parts = plOverdueParts(list, model);
    const label = plOverdueLabel(n);
    const first = list[0];
    if (plIsReviewLocked(first.id)) return `<section class="pl-urgent is-review" aria-label="Needs review">${plReviewRowHtml(first)}</section>`;
    const fid = esc(first.id);
    const ftitle = esc(first.title);
    const due = Number(first.dueAt || 0);
    const dueIso = epochToIsoLocal(due);
    const when = `${dueIso === model.tIso ? 'today' : plShortDate(dueIso)} ${plClock(due)}`;
    const future = (itemIsoDate(first) || '') > model.tIso;
    const delegated = isDelegatedItem(first) && Boolean(first.assigneeName);
    const tomorrow = plClock(plTomorrowSameTime(due, model.now));
    const primary = delegated
      ? ''
      : future
        ? `<button type="button" class="pl-btn primary sm" data-act="alarm-drop" data-id="${fid}" aria-label="Dismiss the reminder and keep ${ftitle} on ${esc(plShortDate(itemIsoDate(first)))}">Dismiss reminder</button>`
        : `<button type="button" class="pl-btn primary sm" data-act="alarm-done" data-id="${fid}" aria-label="Done: ${ftitle}">Done</button>`;
    return `
      <section class="pl-urgent" id="pl-overdue" aria-labelledby="pl-overdue-h" data-overdue-count="${n}">
        <div class="pl-urgent-head">
          <div class="pl-urgent-copy">
            <h2 class="pl-urgent-h" id="pl-overdue-h"><span class="tabular">${esc(label)}</span></h2>
            <span class="pl-urgent-sub tabular">${esc(parts.join(' · '))}</span>
          </div>
          <button type="button" class="pl-btn secondary sm" data-act="open-alarm-review" aria-haspopup="dialog" aria-label="Review ${esc(label)}: ${esc(parts.join(', '))}">Review${plIcon('right', 'sm')}</button>
        </div>
        <div class="pl-urgent-item" data-next-id="${fid}"${opts.asRow ? ` data-row-id="${fid}"` : ''}>
          <span class="pl-urgent-when tabular">${plIcon('bell', 'sm')}Reminder was due ${esc(when)}</span>
          <span class="pl-urgent-name">${ftitle}</span>
          <span class="pl-urgent-meta">${esc(plPlanWhere(first, model))}${delegated ? ` · with @${esc(first.assigneeName)}` : ''}</span>
          <div class="pl-urgent-acts">
            ${primary}
            <button type="button" class="pl-btn ${primary ? 'secondary' : 'primary'} sm" data-act="alarm-snooze" data-id="${fid}" aria-label="Remind me tomorrow at ${esc(tomorrow)}: ${ftitle}">Tomorrow <span class="tabular">${esc(tomorrow)}</span></button>
          </div>
        </div>
      </section>
    `;
  }

  // The next decision for a scheduled or resumed plan. Ready holds and overdue reminders lead from their own
  // cards and earlier plans from the review card, so each record leads from one place only.
  function plNextCardHtml(model, snap, opts = {}) {
    const next = snap && snap.next;
    if (!next || !['today', 'resume'].includes(next.kind)) return '';
    const it = next.item;
    // The lead plan changed here and on another device: it offers only the comparison until a version is chosen.
    if (plIsReviewLocked(it.id)) return `<section class="pl-next is-review" id="pl-next" aria-label="Needs review" data-next-id="${esc(it.id)}">${plReviewRowHtml(it)}</section>`;
    const id = esc(it.id);
    const title = esc(it.title);
    const steps = Array.isArray(it.checklist) ? it.checklist : [];
    const doneSteps = steps.filter((s) => s && s.done).length;
    // Partly done work resumes in its detail and checklist; only untouched or finished-step plans offer Done.
    const partial = steps.length > 0 && doneSteps > 0 && doneSteps < steps.length;
    const progress = steps.length ? `${doneSteps} of ${steps.length} steps done` : '';
    const meta = [];
    const iso = itemIsoDate(it);
    if (iso && iso !== model.tIso) meta.push(plShortDate(iso));
    meta.push(PL_SLOT_NAMES[plSlotOf(it)]);
    if (steps.length && !partial) meta.push(progress);
    meta.push(plUnitLabel(it));
    const picked = next.reason.startsWith('Your selection');
    const why = partial ? (picked ? `Your selection · ${progress}` : progress) : next.reason;
    const heading = partial ? 'In progress' : 'Next';
    const action = partial
      ? `<button type="button" class="pl-btn primary sm" data-act="open-workbench" data-id="${id}" aria-label="Resume: ${title}">Resume</button>`
      : window.PlannerFocus && plFocusEligible(it)
        ? `<button type="button" class="pl-btn primary sm" data-act="focus-start" data-id="${id}" aria-label="Start: ${title}">Start</button><button type="button" class="pl-btn ghost sm" data-act="toggle-done" data-id="${id}" aria-label="Done: ${title}">Done</button>`
        : `<button type="button" class="pl-btn primary sm" data-act="toggle-done" data-id="${id}" aria-label="Done: ${title}">${plIcon('check', 'sm')}<span>Done</span></button>`;
    const titleHtml = `<span class="pl-next-title">${it.isFocusOutcome ? `<span class="pl-star" role="img" aria-label="Pinned">${plIcon('pin')}</span>` : ''}${title}</span><span class="pl-next-meta tabular">${esc(meta.join(' · '))}</span>`;
    return `
      <section class="pl-next" id="pl-next" aria-labelledby="pl-next-h" data-next-kind="${esc(next.kind)}" data-next-id="${id}"${opts.asRow ? ` data-row-id="${id}"` : ''}>
        <div class="pl-next-top">
          <h2 class="pl-next-h" id="pl-next-h">${heading}</h2>
          <span class="pl-next-why tabular">${esc(why)}</span>
        </div>
        <div class="pl-next-body">
          ${partial ? `<div class="pl-next-main">${titleHtml}</div>` : `<button type="button" class="pl-next-main" data-act="open-workbench" data-id="${id}">${titleHtml}</button>`}
          <span class="pl-next-est tabular">${it.estSource === 'unknown' ? 'Length not set' : esc(plDur(it.estMin || 20))}</span>
          ${action}
          ${opts.asRow ? `<button type="button" class="pl-row-more" data-act="open-row-menu" data-id="${id}" aria-haspopup="menu" aria-label="More actions for ${title}">${plIcon('more')}</button>` : ''}
        </div>
      </section>
    `;
  }

  /* ---------- Wave 3: fit earlier work into a chosen allowance (js/planning/proposal.js) ---------- */
  // Deterministic and local: no model calls. Only flexible Earlier plans move, as one reviewed change set.
  const FIT_RECEIPT_KEY = 'theo_cmd_fit_receipt_v1'; // this device only, tagged to the paired owner, never synced
  const PLAN_PREFS_KEY = 'theo_cmd_plan_prefs_v1'; // working hours and prayer buffers, this device only
  const FIT_DEFER_KEY = 'theo_cmd_fit_defer_v1'; // session only: urgent work deferred for this planning
  const FIT_BUFFERS = [0, 5, 10, 15, 20, 30];
  const FIT_LENGTHS = [10, 15, 20, 30, 45, 60];
  let fitOwnerCache = { key: null, tag: '' };

  function plFitOwnerTag() {
    const key = String(CLOUD_KEY || '');
    if (fitOwnerCache.key !== key) fitOwnerCache = { key, tag: key ? sha256HexSync(`planner-fit-owner:${key}`).slice(0, 16) : 'unpaired' };
    return fitOwnerCache.tag;
  }

  const FIT_RECEIPT_MAX_AGE = 18 * 3600000;
  function plFitReceipt() {
    try {
      const rec = JSON.parse(localStorage.getItem(FIT_RECEIPT_KEY) || 'null');
      if (!rec || rec.v !== 1 || !Array.isArray(rec.receipt)) return null;
      // Another owner's receipt is never offered and is removed on sight. Crossing midnight keeps Undo;
      // revision checks still protect every later edit. Very old receipts expire.
      if (rec.owner !== plFitOwnerTag() || !(Date.now() - Number(rec.at || 0) < FIT_RECEIPT_MAX_AGE)) {
        localStorage.removeItem(FIT_RECEIPT_KEY);
        return null;
      }
      return rec;
    } catch {
      return null;
    }
  }

  function plFitClearReceipt() {
    try {
      localStorage.removeItem(FIT_RECEIPT_KEY);
    } catch {}
  }

  function plPlanPrefs() {
    let raw = {};
    try {
      raw = JSON.parse(localStorage.getItem(PLAN_PREFS_KEY) || '{}') || {};
    } catch {}
    const hhmm = (v) => (/^([01]\d|2[0-3]):[0-5]\d$/.test(String(v || '')) ? String(v) : '');
    const buf = (v) => (FIT_BUFFERS.includes(Number(v)) ? Number(v) : 0);
    const workStart = hhmm(raw.workStart);
    const workEnd = hhmm(raw.workEnd);
    return { workStart: workStart && workEnd ? workStart : '', workEnd: workStart && workEnd ? workEnd : '', bufBefore: buf(raw.bufBefore), bufAfter: buf(raw.bufAfter) };
  }

  function plFitDeferValid(model, urgentIds) {
    let d = state.plFitDefer;
    if (d === undefined) {
      try {
        d = JSON.parse(sessionStorage.getItem(FIT_DEFER_KEY) || 'null');
      } catch {
        d = null;
      }
      state.plFitDefer = d;
    }
    // New urgent work or another owner cancels a deferral; deferring never edits a record.
    return Boolean(d && d.owner === plFitOwnerTag() && d.tIso === model.tIso && urgentIds.every((id) => d.ids.includes(id)));
  }

  function plFitSetDefer(value) {
    state.plFitDefer = value;
    try {
      if (value) sessionStorage.setItem(FIT_DEFER_KEY, JSON.stringify(value));
      else sessionStorage.removeItem(FIT_DEFER_KEY);
    } catch {}
  }

  // Urgent decisions that come before optional planning are exactly the proposal engine's urgent set
  // (verify, overdue, missed or unmeetable deadlines), so the gate, the cards and Apply always agree.
  const fitUrgentCache = new WeakMap();
  function plFitUrgent(model) {
    if (!window.PlannerProposal || !model) return [];
    if (fitUrgentCache.has(model)) return fitUrgentCache.get(model);
    let list = [];
    try {
      const p = window.PlannerProposal.propose(plFitOptions(0, {}, model));
      const seen = new Set();
      list = (p.urgent || []).filter((u) => u && u.id && !seen.has(u.id) && seen.add(u.id));
    } catch {
      list = [];
    }
    fitUrgentCache.set(model, list);
    return list;
  }

  function plFitUrgentIds(model) {
    return plFitUrgent(model).map((u) => u.id).sort();
  }

  function plFitOptions(allowance, fit = {}, givenModel = null) {
    const model = givenModel || plModel();
    const tIso = model.tIso;
    const prefs = plPlanPrefs();
    const at = (hhmm) => {
      const [h, m] = hhmm.split(':').map(Number);
      const d = plIsoDateObj(tIso);
      d.setHours(h, m, 0, 0);
      return d.getTime();
    };
    let workingHours;
    if (prefs.workStart && prefs.workEnd) {
      const s = at(prefs.workStart);
      let e = at(prefs.workEnd);
      if (e <= s) e = new Date(s).setHours(24, 0, 0, 0);
      workingHours = [[s, e]];
    }
    if (fit.anchorEndMs && Number(fit.anchorEndMs) > 0) {
      const endMs = Number(fit.anchorEndMs);
      if (endMs <= model.now) {
        workingHours = [];
      } else if (workingHours && workingHours.length) {
        workingHours = workingHours
          .map(([s, e]) => [s, Math.min(e, endMs)])
          .filter(([s, e]) => e > s);
      } else {
        workingHours = [[0, endMs]];
      }
    }
    const p = computeShiaPrayerTimesForDate(tIso);
    const prayerBuffers =
      prefs.bufBefore || prefs.bufAfter
        ? [p.fajr, p.dhuhr, p.maghrib].map((x) => ({ epochMs: x.epochMs, beforeMin: prefs.bufBefore, afterMin: prefs.bufAfter }))
        : [];
    const earlier = new Set(model.buckets.earlier.map((r) => r.id));
    const chosenId =
      fit.chosenId && earlier.has(fit.chosenId)
        ? fit.chosenId
        : state.plNextPick && earlier.has(state.plNextPick)
          ? state.plNextPick
          : undefined;
    return {
      model,
      allowance,
      budgetMin: PL_BUDGET_MIN,
      // The budget left is the same number the header shows: every Today plan counts, and one without a
      // length counts as 20 min. A proposal can never claim more of the 4h budget than the screen does.
      remainingMin: Math.max(0, PL_BUDGET_MIN - Number(model.plannedToday || 0)),
      workingHours,
      fixed: Array.isArray(fit.fixed) && fit.fixed.length ? fit.fixed : undefined,
      prayerBuffers,
      chosenId,
      excludeIds: fit.excludeIds || [],
      slotAt: (ms) => plCurrentSlot(ms, tIso)
    };
  }

  function plFitPropose(allowance, extra = {}) {
    if (!window.PlannerProposal) {
      showToast('Planning tools are still loading. Try again in a moment.');
      return;
    }
    const prev = state.plFit || {};
    const fit = {
      allowance,
      owner: plFitOwnerTag(),
      excludeIds: extra.excludeIds || prev.excludeIds || [],
      chosenId: extra.chosenId !== undefined ? extra.chosenId : prev.chosenId || '',
      anchorEndMs: extra.anchorEndMs !== undefined ? Number(extra.anchorEndMs || 0) : Number(prev.anchorEndMs || 0),
      fixed: extra.fixed !== undefined ? extra.fixed : prev.fixed || [],
      note: extra.note || '',
      estFor: '',
      editTime: false
    };
    fit.preview = window.PlannerProposal.propose(plFitOptions(allowance, fit));
    state.plFit = fit;
    state.plFitCustom = false;
    state.planningMode = 'day';
    state.selectedPlanDate = '';
  }

  function plFitConflictText(conflicts) {
    const title = (id) => state.reminders.find((r) => r.id === id)?.title || 'A plan';
    const words = {
      changed: (id) => `${title(id)} changed`,
      missing: (id) => `${title(id)} was removed`,
      overdue: (id) => `${title(id)} now has an overdue reminder`,
      verify: (id) => `${title(id)} is ready to verify`,
      'day-changed': () => 'the day changed',
      'windows-changed': () => 'the free time changed',
      'capacity-changed': () => 'the time or budget changed',
      'schedule-changed': (id) => `${title(id)} no longer fits the same gap`,
      'choice-changed': () => 'your choice changed',
      'no-fit': () => 'it no longer fits',
      'not-earlier': (id) => `${title(id)} is no longer earlier`,
      'missed-deadline': (id) => `${title(id)} missed its deadline`,
      deadline: (id) => `${title(id)} can no longer meet its deadline today`,
      'invalid-window': () => 'the free time could not be read',
      'needs-allowance': () => 'no time was chosen',
      'invalid-selection': () => 'the selection was not valid',
      'no-replacement': (id) => `nothing else fits in place of ${title(id)}`
    };
    const parts = [...new Set((conflicts || []).map((c) => (words[c.reason] ? words[c.reason](c.id) : `${c.id ? title(c.id) : 'The plan'} changed`)))];
    return parts.slice(0, 3).join(', ');
  }

  // Every urgent item that holds planning back is visible on Day. Ready and overdue items have their own
  // cards; missed or unmeetable deadlines (and anything else urgent) are listed here. Nothing moves by itself.
  function plDeadlinesCardHtml(model, snap) {
    const shown = new Set([...(snap ? snap.ready : model.ready), ...plOverdueSet(model, snap)].map((r) => r.id));
    const byId = new Map(model.active.map((r) => [r.id, r]));
    const rows = plFitUrgent(model).filter((u) => !shown.has(u.id) && byId.has(u.id));
    if (!rows.length) return '';
    const when = (ms) => {
      const iso = epochToIsoLocal(ms);
      return `${iso === model.tIso ? 'today' : plShortDate(iso)} ${plClock(ms)}`;
    };
    const why = (u, r) => {
      const at = Number(r.deadlineAt || 0);
      if (u.reason === 'missed-deadline') return at ? `Deadline passed ${when(at)}` : 'Deadline passed';
      if (u.reason === 'deadline') return at ? `Deadline ${when(at)} can no longer be met today` : 'Deadline can no longer be met today';
      return u.reason === 'overdue' ? 'Reminder overdue' : 'Needs your review';
    };
    const n = rows.length;
    const list = rows.slice(0, 5);
    return `
      <section class="pl-urgent pl-deadlines" id="pl-deadlines" aria-labelledby="pl-deadlines-h" data-deadline-count="${n}">
        <div class="pl-urgent-head">
          <div class="pl-urgent-copy">
            <h2 class="pl-urgent-h tabular" id="pl-deadlines-h">${n} deadline${n === 1 ? '' : 's'} need${n === 1 ? 's' : ''} a decision</h2>
            <span class="pl-urgent-sub">Open or move each one. Nothing changes by itself.</span>
          </div>
        </div>
        <ul class="pl-dl-list">
          ${list
            .map((u) => {
              const r = byId.get(u.id);
              const id = esc(u.id);
              return `
                <li class="pl-urgent-item" data-deadline-id="${id}">
                  <span class="pl-urgent-when tabular">${plIcon('alert', 'sm')}${esc(why(u, r))}</span>
                  <span class="pl-urgent-name">${esc(r.title)}</span>
                  <span class="pl-urgent-meta">${esc(plPlanWhere(r, model))}</span>
                  <div class="pl-urgent-acts">
                    <button type="button" class="pl-btn secondary sm" data-act="open-workbench" data-id="${id}" aria-label="Open ${esc(r.title)}">Open</button>
                    <button type="button" class="pl-btn ghost sm" data-act="open-move" data-id="${id}" aria-label="Move ${esc(r.title)} to another date">Move</button>
                  </div>
                </li>
              `;
            })
            .join('')}
        </ul>
        ${n > list.length ? `<button type="button" class="pl-link-btn" data-plan-date="all">${n - list.length} more in All dates</button>` : ''}
      </section>
    `;
  }

  function plFitWindowName(ms, tIso) {
    return { morning: 'This morning', afternoon: 'This afternoon', evening: 'Tonight' }[plCurrentSlot(ms, tIso)];
  }

  function plFitChooserHtml(model, snap) {
    if (!window.PlannerProposal || state.plFit) return '';
    const urgent = plFitUrgentIds(model, snap);
    if (urgent.length && !plFitDeferValid(model, urgent)) {
      return `
        <div class="pl-fit-choose is-held" id="pl-fit-choose">
          <p class="pl-fit-q">Planning time comes after the urgent item${urgent.length === 1 ? '' : 's'} above.</p>
          <button type="button" class="pl-btn ghost sm" data-act="fit-defer">Defer for this planning</button>
        </div>
      `;
    }
    const custom = state.plFitCustom
      ? `
        <div class="pl-fit-custom">
          <label for="pl-fit-custom-min">Minutes</label>
          <input type="number" id="pl-fit-custom-min" class="pl-input" inputmode="numeric" min="1" max="240" step="1" value="${esc(String(state.plFitCustomVal || 45))}">
          <button type="button" class="pl-btn primary sm" data-act="fit-custom-go">Fit</button>
        </div>
      `
      : '';
    return `
      <div class="pl-fit-choose" id="pl-fit-choose" role="group" aria-labelledby="pl-fit-q">
        <p class="pl-fit-q" id="pl-fit-q">How much time do you want to use?</p>
        <div class="pl-fit-pills">
          <button type="button" class="pl-fit-pill" data-act="fit-time" data-min="15">15 min</button>
          <button type="button" class="pl-fit-pill is-rec" data-act="fit-time" data-min="30">30 min</button>
          <button type="button" class="pl-fit-pill" data-act="fit-choose" aria-expanded="${Boolean(state.plFitCustom)}">Choose</button>
          <button type="button" class="pl-btn ghost sm" data-open-evening-close="1">${esc(ecAction().label)} ${esc(ecAction().hint || '')}</button>
        </div>
        ${custom}
      </div>
    `;
  }

  function plFitCardHtml(model, snap) {
    const fit = state.plFit;
    if (!fit || !fit.preview) return '';
    const p = fit.preview;
    // A proposal belongs to the owner and day it was made for; another owner or a new day drops it unapplied.
    if ((p.tIso && p.tIso !== model.tIso) || fit.owner !== plFitOwnerTag()) {
      state.plFit = null;
      return '';
    }
    const byId = new Map(model.active.map((r) => [r.id, r]));
    const urgent = plFitUrgentIds(model, snap);
    const held = urgent.length > 0 && !plFitDeferValid(model, urgent);
    const swappable = new Set((p.alternatives || []).flatMap((a) => a.replaces || []));
    const estLabel = (row) => {
      const rec = byId.get(row.id);
      const set = rec && rec.estSource === 'user';
      return `${plDur(row.estMin)}${set ? '' : ' est.'}`;
    };
    const rows = (p.items || [])
      .map((row) => {
        const id = esc(row.id);
        const rec = byId.get(row.id);
        const from = rec ? itemIsoDate(rec) : '';
        const why = [row.reason, row.inferred ? 'length inferred' : '', from ? `from ${plDayMonth(from)}` : ''].filter(Boolean).join(' · ');
        const editing = fit.estFor === row.id;
        return `
          <li class="pl-fit-row" data-fit-id="${id}">
            <div class="pl-fit-copy">
              <span class="pl-fit-title">${esc(row.title)}</span>
              <span class="pl-fit-why tabular">${esc(why)} · <span dir="ltr">${esc(plClock(row.start))}</span></span>
            </div>
            <button type="button" class="pl-fit-est tabular" data-act="fit-est" data-id="${id}" aria-expanded="${editing}" aria-label="Length ${esc(estLabel(row))}. Change length of ${esc(row.title)}">${esc(estLabel(row))}</button>
            ${swappable.has(row.id) ? `<button type="button" class="pl-btn ghost sm" data-act="fit-swap" data-id="${id}" aria-label="Swap ${esc(row.title)} for another plan">Swap</button>` : ''}
            ${editing ? plFitLengthChipsHtml(row.id, row.estMin) : ''}
          </li>
        `;
      })
      .join('');
    // Only eligible Earlier plans are asked for a length; Today, upcoming and Someday plans never appear here.
    const earlierIds = new Set(model.buckets.earlier.map((r) => r.id));
    const needs = (p.exclusions || []).filter((e) => e.reason === 'needs-estimate' && earlierIds.has(e.id) && byId.get(e.id));
    const needsHtml = needs.length
      ? `
        <div class="pl-fit-needs">
          <p class="pl-fit-q">${needs.length} plan${needs.length === 1 ? ' needs' : 's need'} a length before it can be suggested</p>
          ${needs
            .slice(0, 3)
            .map((e) => `<div class="pl-fit-need" data-fit-need="${esc(e.id)}"><span class="pl-fit-title">${esc(byId.get(e.id).title)}</span>${plFitLengthChipsHtml(e.id, 0)}</div>`)
            .join('')}
        </div>
      `
      : '';
    const earlierN = model.buckets.earlier.length;
    const n = (p.items || []).length;
    const stay = [`${Math.max(0, earlierN - n)} stay earlier`];
    const nextUp = model.buckets.upcoming.map((r) => itemIsoDate(r)).filter(Boolean).sort()[0];
    if (nextUp) stay.push(`${plShortDate(nextUp)} unchanged`);
    const fixedCount = model.active.filter((r) => {
      const t = Number(r.matureAt || r.dueAt || 0);
      return t > model.now && epochToIsoLocal(t) === model.tIso;
    }).length;
    if (fixedCount) stay.push(`${fixedCount} timed plan${fixedCount === 1 ? '' : 's'} kept in place`);
    const budgetLeft = Math.max(0, PL_BUDGET_MIN - model.plannedToday);
    const empty = !n
      ? `<p class="pl-fit-empty">${
          p.capacity <= 0
            ? budgetLeft <= 0
              ? 'Today already uses the 4h budget. Nothing more is suggested.'
              : 'No free time is left in this window.'
            : `Nothing in Earlier fits ${esc(plDur(p.capacity))} whole. Plans are never split.`
        }</p>`
      : '';
    const prefs = plPlanPrefs();
    const basis = p.estimated
      ? `Estimate until midnight · working hours not set`
      : `Within working hours ${prefs.workStart} to ${prefs.workEnd}`;
    // Say why less time is available than chosen, so the header, the cap and "left" always add up.
    const freeMin = (p.windows || []).reduce((s, [a, b]) => s + Math.floor((b - a) / 60000), 0);
    const cap = Number(p.capacity || 0);
    // A timed plan with no length ends the usable time at its start (E's unknownFixed): name it and offer a length.
    const cutoff = (p.unknownFixed || []).map((u) => ({ ...u, r: byId.get(u.id) })).find((u) => u.r);
    const capNote =
      cap < fit.allowance
        ? `Only ${cap} of your ${fit.allowance} min fit: ${
            Number(p.remaining) <= cap && Number(p.remaining) < freeMin
              ? `the 4h budget has ${Number(p.remaining)} min left today`
              : cutoff
                ? `free time stops at ${plClock(cutoff.start)} because ${cutoff.r.title} has no length`
                : p.estimated
                  ? `${freeMin} min remain before midnight`
                  : `${freeMin} min remain in working hours`
          }.`
        : '';
    const cutoffHtml = cutoff
      ? `<div class="pl-fit-need" data-fit-cutoff="${esc(cutoff.id)}"><span class="pl-fit-why">Set a length for ${esc(cutoff.r.title)} at <span dir="ltr">${esc(plClock(cutoff.start))}</span> to plan after it</span>${plFitLengthChipsHtml(cutoff.id, 0)}</div>`
      : '';
    const unknownToday = model.buckets.today.filter((r) => r.estSource === 'unknown').length;
    const unknownNote = unknownToday
      ? ` · ${unknownToday} plan${unknownToday === 1 ? '' : 's'} on Today without a length counted as 20 min`
      : '';
    const editTime = fit.editTime
      ? `<div class="pl-fit-pills">${[15, 30, 45, 60]
          .map((m) => `<button type="button" class="pl-fit-pill${m === fit.allowance ? ' is-on' : ''}" data-act="fit-time" data-min="${m}" aria-pressed="${m === fit.allowance}">${m} min</button>`)
          .join('')}</div>`
      : '';
    return `
      <section class="pl-fit" id="pl-fit" aria-labelledby="pl-fit-h" data-fit-allowance="${esc(String(fit.allowance))}">
        <div class="pl-fit-top">
          <h2 class="pl-fit-h" id="pl-fit-h">${esc(plFitWindowName(model.now, model.tIso))}</h2>
          <span class="pl-fit-used tabular">${p.used} / ${fit.allowance} min</span>
        </div>
        <p class="pl-fit-basis">${esc(basis)} · <span class="tabular">${esc(plDur(Number(p.remaining) || 0))}</span> of the 4h budget left${prefs.bufBefore || prefs.bufAfter ? ` · prayer buffers ${prefs.bufBefore}/${prefs.bufAfter} min` : ''}${esc(unknownNote)} · <button type="button" class="pl-link-btn" data-act="fit-prefs">Hours and buffers</button></p>
        ${capNote ? `<p class="pl-fit-cap tabular">${esc(capNote)}</p>` : ''}
        ${cutoffHtml}
        ${fit.note && !held ? `<p class="pl-fit-note">${esc(fit.note)}</p>` : ''}
        ${held ? `<div class="pl-fit-held" role="status"><span>${esc(fit.note || 'Urgent items come first.')}</span><button type="button" class="pl-btn ghost sm" data-act="fit-defer">Defer for this planning</button></div>` : ''}
        ${n ? `<ul class="pl-fit-list" aria-label="Proposed plans">${rows}</ul>` : empty}
        <div class="pl-fit-slack">
          <span class="tabular">${Math.max(0, p.slack)} min left</span>
          <button type="button" class="pl-link-btn" data-act="fit-edit-time" aria-expanded="${Boolean(fit.editTime)}">Edit time</button>
        </div>
        ${editTime}
        ${needsHtml}
        <div class="pl-fit-acts">
          ${n ? `<button type="button" class="pl-btn primary" data-act="fit-apply"${held ? ' disabled' : ''}>Use ${n === 1 ? 'this 1' : `these ${n}`}</button>` : ''}
          <button type="button" class="pl-btn ${n ? 'ghost' : 'secondary'}" data-act="fit-cancel">Keep day clear</button>
        </div>
        <p class="pl-fit-stay tabular">${esc(stay.join(' · '))}</p>
      </section>
    `;
  }

  // Compact allowance pills for Week (today selected) and an empty Smart balance. They open the same proposal on Day.
  function plFitPillsHtml(model, where) {
    if (!window.PlannerProposal || !model.buckets.earlier.length) return '';
    if (state.plFit) {
      return where === 'week'
        ? '<div class="pl-fit-mini"><span>A proposal for today is open.</span><button type="button" class="pl-btn ghost sm" data-act="fit-open">Open in Day</button></div>'
        : '';
    }
    const urgent = plFitUrgentIds(model, plSnapshot(model));
    if (urgent.length && !plFitDeferValid(model, urgent)) {
      return `<div class="pl-fit-mini"><span>Planning time comes after urgent items on Today.</span><button type="button" class="pl-btn ghost sm" data-act="fit-defer">Defer for this planning</button></div>`;
    }
    return `
      <div class="pl-fit-mini" role="group" aria-label="Fit earlier work into today">
        <span>${where === 'week' ? 'Fit earlier work into today' : 'Build today from earlier work'}</span>
        <div class="pl-fit-pills">
          ${[15, 30, 45].map((m) => `<button type="button" class="pl-fit-pill${m === 30 ? ' is-rec' : ''}" data-act="fit-time" data-min="${m}">${m} min</button>`).join('')}
        </div>
      </div>
    `;
  }

  function plFitLengthChipsHtml(id, current) {
    return `<div class="pl-fit-lengths" role="group" aria-label="Choose a length">${FIT_LENGTHS.map(
      (m) => `<button type="button" class="pl-fit-pill${m === current ? ' is-on' : ''}" data-act="fit-set-est" data-id="${esc(id)}" data-min="${m}" aria-pressed="${m === current}">${m} min</button>`
    ).join('')}</div>`;
  }

  // The applied set stays undoable from Today, also after a reload, until it is undone or the day ends.
  function plFitDoneHtml() {
    const rec = plFitReceipt();
    if (!rec) return '';
    const n = rec.receipt.length;
    const where = rec.tIso === todayIso() ? 'today' : plShortDate(rec.tIso);
    return `
      <div class="pl-fit-done" id="pl-fit-done">
        <span class="pl-fit-done-copy tabular">Moved ${n} earlier plan${n === 1 ? '' : 's'} to ${esc(where)} · ${esc(plDur(rec.used || 0))}</span>
        <button type="button" class="pl-btn secondary sm" data-act="fit-undo" aria-label="Undo: move ${n} plan${n === 1 ? '' : 's'} back to their earlier dates">${plIcon('undo', 'sm')}<span>Undo</span></button>
      </div>
    `;
  }

  function plFitCommit(changes) {
    for (const c of changes) {
      const r = state.reminders.find((x) => x.id === c.id);
      if (!r) continue;
      for (const [k, v] of Object.entries(c.after)) {
        if (v === null) delete r[k];
        else r[k] = v;
      }
    }
  }

  function plFitApply() {
    const fit = state.plFit;
    if (!fit || !fit.preview || fit.applying || !window.PlannerProposal) return;
    if (fit.owner !== plFitOwnerTag()) {
      state.plFit = null;
      renderPlanningView();
      showToast('Not applied: the signed-in owner changed. Nothing moved.');
      return;
    }
    if (plGuardReview((fit.preview.items || []).map((x) => x.id || x))) return;
    const opts = plFitOptions(fit.allowance, fit);
    const urgent = plFitUrgentIds(opts.model);
    if (urgent.length && !plFitDeferValid(opts.model, urgent)) {
      // Urgent work appeared after the preview: never a dead button. Show it, hold Apply and say why.
      const why = plFitConflictText(plFitUrgent(opts.model).slice(0, 3));
      fit.note = `Not applied yet: ${why || 'urgent work needs review'}. Review it above or defer it for this planning.`;
      renderPlanningView(); // the held banner (role=status) speaks this once
      document.querySelector('#pl-fit [data-act="fit-defer"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
      return;
    }
    fit.applying = true;
    const res = window.PlannerProposal.apply(fit.preview, opts);
    if (!res.ok) {
      // Stale preview: refuse, show what changed and offer the refreshed proposal instead.
      const why = plFitConflictText(res.conflicts);
      plFitPropose(fit.allowance, { note: `Not applied: ${why || 'the plans changed'}. Here is an updated proposal.` });
      renderPlanningView();
      document.querySelector('#pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
      plAnnounce(`Not applied. ${why}.`);
      return;
    }
    // Undo must exist before anything moves: write and read back the receipt first. If this device cannot
    // keep it (storage full or blocked), apply nothing and promise no Undo.
    const used = (fit.preview.items || []).reduce((s, r) => s + Number(r.estMin || 0), 0);
    const receiptJson = JSON.stringify({ v: 1, owner: plFitOwnerTag(), tIso: opts.model.tIso, at: Date.now(), used, receipt: res.receipt });
    let kept = false;
    try {
      localStorage.setItem(FIT_RECEIPT_KEY, receiptJson);
      kept = localStorage.getItem(FIT_RECEIPT_KEY) === receiptJson;
    } catch {
      kept = false;
    }
    if (!kept) {
      fit.applying = false;
      fit.note = 'Not applied: this device could not save Undo for it. Free some space and try again. Nothing moved.';
      renderPlanningView();
      document.querySelector('#pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
      plAnnounce(fit.note);
      return;
    }
    plFitCommit(res.changes);
    state.plFit = null;
    plFitSetDefer(null);
    saveLocalState();
    renderAll();
    syncAll().catch(() => {});
    const n = res.changes.length;
    const msg = `Moved ${n} plan${n === 1 ? '' : 's'} to today. Undo is at the top of Today.`;
    showToast(msg); // the toast stack is a polite live region, so this is spoken once
    plFlashRows(res.changes.map((c) => c.id));
    const stage = document.getElementById('cmd-stage');
    if (stage) stage.scrollTop = 0;
    document.querySelector('#pl-next button, #pl-fit-done [data-act="fit-undo"]')?.focus({ preventScroll: true });
  }

  function plFitUndo() {
    const rec = window.PlannerProposal ? plFitReceipt() : null;
    if (!rec) {
      // Never a silent dead button: the receipt expired, belongs to another owner or was already used.
      renderPlanningView();
      const msg = 'Undo is no longer available for that change. Nothing moved.';
      showToast(msg); // the toast stack is a polite live region, so this is spoken once
      document.querySelector('#pl-earlier [data-act="open-earlier-review"], #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
      return;
    }
    if (Array.isArray(rec.receipt) && plGuardReview(rec.receipt.map((x) => x && x.id).filter(Boolean))) return;
    const res = window.PlannerProposal.undo(rec.receipt, plModel());
    plFitCommit(res.changes);
    plFitClearReceipt();
    if (res.changes.length) saveLocalState();
    renderAll();
    if (res.changes.length) syncAll().catch(() => {});
    const kept = (res.conflicts || []).map((c) => state.reminders.find((r) => r.id === c.id)?.title).filter(Boolean);
    const msg = !res.changes.length
      ? 'Nothing moved back: those plans changed since'
      : kept.length
        ? `Moved ${res.changes.length} back. ${kept.join(', ')} changed since and stay${kept.length === 1 ? 's' : ''} as ${kept.length === 1 ? 'it is' : 'they are'}.`
        : `Moved ${res.changes.length} plan${res.changes.length === 1 ? '' : 's'} back to ${res.changes.length === 1 ? 'its' : 'their'} earlier date${res.changes.length === 1 ? '' : 's'}`;
    showToast(msg); // the toast stack is a polite live region, so this is spoken once
    document.querySelector('#pl-earlier [data-act="fit-time"], #pl-earlier [data-act="open-earlier-review"], #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
  }

  // An explicit length from the owner. The plan's other fields, date and alarm stay as they are.
  function plFitSetEstimate(id, minutes) {
    const r = state.reminders.find((x) => x.id === id && !x.deleted);
    const m = Number(minutes);
    if (!r || !FIT_LENGTHS.includes(m)) return;
    r.estMin = m;
    r.estSource = 'user';
    r.updatedAt = Math.max(Date.now(), Number(r.updatedAt || 0) + 1);
    saveLocalState();
    syncAll().catch(() => {});
    if (state.plFit) plFitPropose(state.plFit.allowance, { note: `${r.title} set to ${m} min.` });
    renderPlanningView();
    plAnnounce(`${r.title} set to ${m} min. The proposal was updated.`);
    document.querySelector(`#pl-fit [data-fit-id="${CSS.escape(id)}"] [data-act="fit-est"], #pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]`)?.focus({ preventScroll: true });
  }

  function plOpenPlanPrefs() {
    const p = plPlanPrefs();
    const opt = (v) => FIT_BUFFERS.map((m) => `<option value="${m}"${m === v ? ' selected' : ''}>${m ? `${m} min` : 'None'}</option>`).join('');
    plOpenSheet(
      'plan_prefs',
      'Planning hours and buffers',
      `
        <p class="pl-sheet-p">Used only to fit earlier work into a time you choose. Saved on this device. Prayer times are not changed.</p>
        <div class="pl-foot-row">
          <div class="pl-field"><label for="pl-pref-start">Working from</label><input type="time" id="pl-pref-start" class="pl-input" value="${esc(p.workStart)}"></div>
          <div class="pl-field"><label for="pl-pref-end">Until</label><input type="time" id="pl-pref-end" class="pl-input" value="${esc(p.workEnd)}"></div>
        </div>
        <div class="pl-foot-row">
          <div class="pl-field"><label for="pl-pref-before">Before each prayer</label><select id="pl-pref-before" class="pl-input">${opt(p.bufBefore)}</select></div>
          <div class="pl-field"><label for="pl-pref-after">After each prayer</label><select id="pl-pref-after" class="pl-input">${opt(p.bufAfter)}</select></div>
        </div>
        <p class="pl-sheet-p">Without working hours, a proposal is an estimate until midnight.</p>
        <div class="pl-sheet-foot">
          <div class="pl-foot-row">
            <button type="button" class="pl-btn secondary" data-act="fit-prefs-clear">Clear hours</button>
            <button type="button" class="pl-btn primary" data-act="fit-prefs-save">Save</button>
          </div>
        </div>
      `,
      { focus: '#pl-pref-start' }
    );
  }

  function plSavePlanPrefs(clearHours) {
    const val = (id) => document.getElementById(id)?.value || '';
    const next = {
      workStart: clearHours ? '' : val('pl-pref-start'),
      workEnd: clearHours ? '' : val('pl-pref-end'),
      bufBefore: Number(val('pl-pref-before') || 0),
      bufAfter: Number(val('pl-pref-after') || 0),
      updatedAt: Date.now()
    };
    if (!clearHours && Boolean(next.workStart) !== Boolean(next.workEnd)) {
      showToast('Set both a start and an end time, or clear hours.');
      return;
    }
    try {
      localStorage.setItem(PLAN_PREFS_KEY, JSON.stringify(next));
    } catch {}
    closeActiveSheet();
    if (state.plFit) plFitPropose(state.plFit.allowance, { note: 'Updated for your hours and buffers.' });
    renderPlanningView();
    showToast(clearHours ? 'Working hours cleared. Proposals are estimates until midnight.' : 'Planning hours and buffers saved on this device');
  }

  /* ---------- Wave 4: focus sessions, overrun repair and slot capacity (js/planning/focus.js) ---------- */
  // Timers live on this device only, tied to the paired owner, never synced. Records keep the checklist and
  // completion; no clock transition ever writes either. Only an explicit Done completes a plan.
  const FOCUS_KEY = 'theo_cmd_focus_v1';
  let plFocusRows = new Map();

  function plFocusState() {
    try {
      const raw = JSON.parse(localStorage.getItem(FOCUS_KEY) || 'null');
      if (!raw || raw.v !== 1 || !raw.state) return null;
      if (raw.owner !== plFitOwnerTag()) {
        localStorage.removeItem(FOCUS_KEY);
        return null;
      }
      return raw.state;
    } catch {
      return null;
    }
  }

  function plFocusSave(st) {
    try {
      if (!st) localStorage.removeItem(FOCUS_KEY);
      else localStorage.setItem(FOCUS_KEY, JSON.stringify({ v: 1, owner: plFitOwnerTag(), state: st }));
      return true;
    } catch {
      showToast('This device could not keep the timer. Your plan is unchanged.');
      return false;
    }
  }

  function plFocusEligible(item) {
    return Boolean(item && !item.completed && !item.deleted && !isHoldOrTimerRecord(item) && !(isDelegatedItem(item) && item.assigneeName));
  }

  // The session shown on Today: the running timer, else the last paused one. Timers of plans that were
  // completed or removed elsewhere are forgotten; the plans themselves are never touched.
  function plFocusCurrent(model) {
    if (!window.PlannerFocus) return null;
    let st = plFocusState();
    for (let guard = 0; st && guard < 20; guard++) {
      const item = model.active.find((r) => r.id === st.id);
      if (item && plFocusEligible(item)) {
        return { st, item, running: st.startedAt != null, ms: window.PlannerFocus.elapsed(st, model.now, st.id) };
      }
      st = window.PlannerFocus.clear(window.PlannerFocus.pause(st, model.now), st.id);
      plFocusSave(st);
    }
    return null;
  }

  function plFocusRefreshRows(model) {
    plFocusRows = new Map();
    const st = window.PlannerFocus ? plFocusState() : null;
    if (!st) return;
    for (const e of st.entries || []) {
      const running = st.id === e.id && st.startedAt != null;
      plFocusRows.set(e.id, { running, ms: window.PlannerFocus.elapsed(st, model.now, e.id) });
    }
  }

  function plFocusClock(ms) {
    const total = Math.max(0, Math.floor(ms / 1000));
    const h = Math.floor(total / 3600);
    const m = Math.floor((total % 3600) / 60);
    const s = total % 60;
    return h ? `${h}:${String(m).padStart(2, '0')}:${String(s).padStart(2, '0')}` : `${m}:${String(s).padStart(2, '0')}`;
  }

  function plFocusBoundary(model) {
    const np = plNextPrayer(model.now);
    const prayerAt = model.now + np.inMin * 60000;
    const fixed = model.active
      .filter((r) => Number(r.dueAt || 0) > model.now && epochToIsoLocal(r.dueAt) === model.tIso)
      .sort((a, b) => a.dueAt - b.dueAt)[0];
    if (fixed && fixed.dueAt < prayerAt) return `Next: ${plClock(fixed.dueAt)} ${fixed.title}`;
    return `Next: ${np.label} ${np.time24}${np.tomorrow ? ' tomorrow' : ''}`;
  }

  // Constraints for one day, shared by overrun repair and slot capacity (same hours, buffers and 4h budget
  // as the fit proposal; the budget left is the conservative number Day shows).
  function plDayConstraints(iso, model) {
    const prefs = plPlanPrefs();
    const at = (hhmm) => {
      const [h, m] = hhmm.split(':').map(Number);
      const d = plIsoDateObj(iso);
      d.setHours(h, m, 0, 0);
      return d.getTime();
    };
    let workingHours;
    if (prefs.workStart && prefs.workEnd) {
      const s = at(prefs.workStart);
      let e = at(prefs.workEnd);
      if (e <= s) e = new Date(s).setHours(24, 0, 0, 0);
      workingHours = [[s, e]];
    }
    const p = computeShiaPrayerTimesForDate(iso);
    const prayerBuffers =
      prefs.bufBefore || prefs.bufAfter
        ? [p.fajr, p.dhuhr, p.maghrib].map((x) => ({ epochMs: x.epochMs, beforeMin: prefs.bufBefore, afterMin: prefs.bufAfter }))
        : [];
    return {
      date: iso,
      workingHours,
      prayerBuffers,
      budgetMin: PL_BUDGET_MIN,
      remainingMin: Math.max(0, PL_BUDGET_MIN - plLoadOn(iso, model)),
      slotAt: (ms) => plCurrentSlot(ms, iso)
    };
  }

  function plWeekConstraints(model) {
    return Array.from({ length: 7 }, (_, i) => plDayConstraints(shiftIsoDate(model.tIso, i), model));
  }

  // One feasibility source for the Move picker, keyboard and Week drag: feasible windows for the next 7 days.
  function plMoveFit(item, model) {
    if (!window.PlannerFocus || !item || isHoldOrTimerRecord(item)) return null;
    try {
      const days = plWeekConstraints(model);
      return window.PlannerFocus.slots({ model, id: item.id, ...days[0], days });
    } catch {
      return null;
    }
  }

  // Stable revision of a record (key order ignored), to notice any edit between a preview and its apply.
  function plRecRev(r) {
    return r ? JSON.stringify(r, (_, v) => (v && typeof v === 'object' && !Array.isArray(v) ? Object.fromEntries(Object.keys(v).sort().map((k) => [k, v[k]])) : v)) : '';
  }

  function plFocusRevs(item, res) {
    const ids = [item.id, ...((res && res.moves) || []).map((m) => m.id)];
    return Object.fromEntries(ids.map((id) => [id, plRecRev(state.reminders.find((r) => r.id === id))]));
  }

  function plFocusRevsSame(revs) {
    return Boolean(revs) && Object.entries(revs).every(([id, rev]) => plRecRev(state.reminders.find((r) => r.id === id)) === rev);
  }

  let focusOverrunCache = { key: '', res: null };
  function plFocusOverrun(model, cur, totalMin, fresh = false) {
    const sig = state.reminders.reduce((n, r) => Math.max(n, Number(r.updatedAt || 0)), 0);
    const key = `${cur.item.id}|${totalMin || ''}|${Math.floor(cur.ms / 60000)}|${sig}|${state.reminders.length}`;
    if (!fresh && focusOverrunCache.key === key) return focusOverrunCache.res;
    const days = plWeekConstraints(model);
    const res = window.PlannerFocus.overrun({ model, id: cur.item.id, state: cur.st, ...(totalMin ? { totalMin } : {}), ...days[0], days: days.slice(1) });
    focusOverrunCache = { key, res };
    return res;
  }

  function plFocusMoveRowsHtml(model, res) {
    return res.moves
      .map((m) => {
        const r = model.active.find((x) => x.id === m.id);
        if (!r) return '';
        const est = Number(r.estMin || 20);
        const to = m.after.planDate;
        const loadBefore = plLoadOn(to, model);
        const loadAfter = loadBefore + (to === model.tIso ? 0 : est);
        return `
          <li class="pl-focus-move" data-focus-move-id="${esc(m.id)}">
            <span class="pl-fit-title">${esc(r.title)}</span>
            <span class="pl-fit-why tabular">${esc(plDur(est))} · ${esc(plDayLabel(m.before.planDate || model.tIso))} to ${esc(plDayLabel(to))}, ${esc((PL_SLOT_NAMES[m.after.daySlot] || '').toLowerCase())} · ${esc(plDayLabel(to))}: ${esc(plDur(loadBefore))} to ${esc(plDur(loadAfter))} of 4h · ${esc(plDur(Math.max(0, PL_BUDGET_MIN - loadAfter)))} free</span>
          </li>
        `;
      })
      .join('');
  }

  // Overrun summary and, once opened, the before/after review. Fixed work is never part of a repair.
  function plFocusOverrunHtml(model, cur) {
    const est = Number(cur.item.estMin || 20);
    const rv = state.plFocusReview && state.plFocusReview.id === cur.item.id ? state.plFocusReview : null;
    const entry = (cur.st.entries || []).find((e) => e.id === cur.item.id);
    const overNow = cur.running && cur.ms > est * 60000;
    if (!rv && !overNow) return '';
    const extra = Math.max(0, Math.ceil(cur.ms / 60000) - est);
    if (!rv && entry && entry.quiet) {
      return `<p class="pl-focus-note tabular">Running ${extra} min over · kept as planned</p>`;
    }
    const res = rv ? rv.result : plFocusOverrun(model, cur);
    if (!res) return '';
    const fixedToday = model.buckets.today.filter((r) => r.id !== cur.item.id && (Number(r.dueAt || 0) > 0 || isHoldOrTimerRecord(r)));
    const keep = `<button type="button" class="pl-btn ghost sm" data-act="focus-keep" data-id="${esc(cur.item.id)}">Keep as planned</button>`;
    if (res.manual) {
      const flex = model.buckets.today.filter((r) => r.id !== cur.item.id && !Number(r.dueAt || 0) && !isHoldOrTimerRecord(r) && plFocusEligible(r));
      return `
        <div class="pl-focus-review" role="group" aria-label="Choose what to move">
          <p class="pl-focus-q">Too many combinations to check here. Choose what to move yourself.</p>
          <ul class="pl-fit-list">${flex
            .slice(0, 6)
            .map((r) => `<li class="pl-fit-row"><span class="pl-fit-title">${esc(r.title)}</span><span class="pl-fit-why tabular">${esc(plDur(r.estMin || 20))}</span><button type="button" class="pl-btn ghost sm" data-act="open-move" data-id="${esc(r.id)}" aria-label="Move ${esc(r.title)}">Move</button></li>`)
            .join('')}</ul>
          <div class="pl-fit-acts">${keep}</div>
        </div>
      `;
    }
    if (!res.ok && res.reason !== 'unsolvable') {
      return `<div class="pl-focus-review"><p class="pl-focus-q tabular">Running ${extra} min over. This plan keeps its fixed place; nothing else moves.</p><div class="pl-fit-acts">${keep}</div></div>`;
    }
    const affected = res.moves.length;
    const summary = `${res.overMin ? `${res.overMin} min over` : `${res.extraMin} min longer`} · ${affected} task${affected === 1 ? '' : 's'} affected`;
    if (!rv) {
      if (!affected && !res.overMin) return `<p class="pl-focus-note tabular">Running ${extra} min over estimate · nothing else is affected</p>`;
      return `
        <div class="pl-focus-over" role="status">
          <span class="tabular">${esc(summary)}</span>
          <button type="button" class="pl-btn secondary sm" data-act="focus-review" data-id="${esc(cur.item.id)}">Review</button>
        </div>
      `;
    }
    const shorten =
      res.shortenTo != null && res.shortenTo < res.totalMin
        ? `<button type="button" class="pl-btn secondary sm" data-act="focus-shorten" data-id="${esc(cur.item.id)}">Shorten to <span class="tabular">${res.shortenTo}</span> min</button>`
        : '';
    return `
      <div class="pl-focus-review" role="group" aria-labelledby="pl-focus-rv-h">
        <p class="pl-focus-q tabular" id="pl-focus-rv-h">${esc(summary)} · ${esc(cur.item.title)} becomes ${res.totalMin} min</p>
        ${rv.note ? `<p class="pl-fit-note">${esc(rv.note)}</p>` : ''}
        ${affected ? `<ul class="pl-fit-list" aria-label="Plans that move">${plFocusMoveRowsHtml(model, res)}</ul>` : '<p class="pl-fit-empty">Nothing can move to make room.</p>'}
        ${fixedToday.length ? `<p class="pl-fit-stay">Fixed · unchanged: ${esc(fixedToday.slice(0, 3).map((r) => r.title).join(', '))}</p>` : ''}
        <div class="pl-fit-acts">
          ${affected ? `<button type="button" class="pl-btn primary" data-act="focus-apply" data-id="${esc(cur.item.id)}">Move ${affected === 1 ? 'it' : `these ${affected}`}</button>` : ''}
          ${shorten}
          ${keep}
        </div>
      </div>
    `;
  }

  function plFocusCardHtml(model) {
    const cur = plFocusCurrent(model);
    if (!cur) return '';
    const { item, running, ms } = cur;
    if (plIsReviewLocked(item.id)) return `<section class="pl-focus is-review" id="pl-focus" aria-label="Needs review">${plReviewRowHtml(item)}</section>`;
    const id = esc(item.id);
    const title = esc(item.title);
    const est = Number(item.estMin || 20);
    const steps = Array.isArray(item.checklist) ? item.checklist : [];
    const sw = state.plFocusSwitch && state.plFocusSwitch.from === item.id ? model.active.find((r) => r.id === state.plFocusSwitch.to) : null;
    const stepsHtml = steps.length
      ? `<ul class="pl-focus-steps" aria-label="Checklist">${steps
          .map(
            (s) => `<li><button type="button" class="pl-focus-step" role="checkbox" aria-checked="${s.done ? 'true' : 'false'}" data-act="toggle-step" data-id="${id}" data-step-id="${esc(s.id)}"><span class="pl-check-ring">${plIcon('check')}</span><span class="pl-focus-step-t">${esc(s.text)}</span></button></li>`
          )
          .join('')}</ul>`
      : '';
    const guard = sw
      ? `
        <div class="pl-focus-guard" role="alertdialog" aria-labelledby="pl-focus-guard-q">
          <p class="pl-focus-q" id="pl-focus-guard-q">Pause ${title} and start ${esc(sw.title)}?</p>
          <div class="pl-fit-acts">
            <button type="button" class="pl-btn primary sm" data-act="focus-switch" data-id="${esc(sw.id)}">Pause current and start</button>
            <button type="button" class="pl-btn ghost sm" data-act="focus-switch-cancel">Cancel</button>
          </div>
        </div>
      `
      : '';
    const acts = running
      ? `
        <button type="button" class="pl-btn pl-btn-done" data-act="focus-done" data-id="${id}">${plIcon('check', 'sm')}<span>Done</span></button>
        <button type="button" class="pl-btn secondary sm" data-act="focus-pause" data-id="${id}">Pause</button>
        ${[15, 25].map((m) => `<button type="button" class="pl-btn ghost sm" data-act="focus-extend" data-id="${id}" data-min="${m}" aria-label="Extend ${title} by ${m} minutes">+${m} min</button>`).join('')}
      `
      : `
        <button type="button" class="pl-btn primary sm" data-act="focus-resume" data-id="${id}">Resume</button>
        <button type="button" class="pl-btn pl-btn-done-quiet sm" data-act="focus-done" data-id="${id}">${plIcon('check', 'sm')}<span>Done</span></button>
      `;
    return `
      <section class="pl-focus" id="pl-focus" aria-labelledby="pl-focus-h" data-focus-id="${id}" data-focus-state="${running ? 'running' : 'paused'}" data-elapsed-ms="${Math.round(ms)}" data-est-min="${est}" data-over="${running && ms > est * 60000}">
        <div class="pl-focus-top">
          <h2 class="pl-focus-h" id="pl-focus-h">${running ? 'In focus' : 'Paused'}</h2>
          <span class="pl-focus-clock tabular" dir="ltr"><span class="pl-focus-clock-v">${plFocusClock(ms)}</span> / ${est} min</span>
        </div>
        <p class="pl-focus-title">${title}</p>
        <p class="pl-focus-meta tabular">${esc(plFocusBoundary(model))} · ${esc(plUnitLabel(item))}</p>
        ${stepsHtml}
        ${plFocusOverrunHtml(model, cur)}
        ${state.plFocusJump ? `<p class="pl-focus-note">Room made on ${esc(plDayWord(state.plFocusJump))}. <button type="button" class="pl-link-btn" data-act="focus-jump" data-date="${esc(state.plFocusJump)}">Show ${esc(plDayLabel(state.plFocusJump))}</button></p>` : ''}
        ${guard}
        <div class="pl-focus-acts">${acts}</div>
      </section>
    `;
  }

  // Signature of the detail sheet's fields and staged checklist, to notice unsaved edits.
  function wbFormSig() {
    const form = document.getElementById('workbench-save-form');
    if (!form) return '';
    const vals = [...form.querySelectorAll('input, select, textarea')].map((el) => `${el.id}=${el.type === 'checkbox' ? el.checked : el.value}`);
    return JSON.stringify([vals, state.wbDraft ? state.wbDraft.checklist : null]);
  }

  function plFocusStartHtml(item) {
    if (!window.PlannerFocus || !plFocusEligible(item)) return '';
    const st = plFocusState();
    const entry = st && (st.entries || []).find((e) => e.id === item.id);
    const running = st && st.id === item.id && st.startedAt != null;
    if (running) return `<p class="wb-status tone-ready" role="status">In focus now. Pause or finish it from Today.</p>`;
    const ms = entry ? window.PlannerFocus.elapsed(st, Date.now(), item.id) : 0;
    return `
      <div class="wb-focus">
        <span class="tabular">${entry ? `Paused at ${esc(plFocusClock(ms))}` : 'Work on it now with a timer and its checklist'}</span>
        <button type="button" class="pl-btn primary sm" data-act="${entry ? 'focus-resume' : 'focus-start'}" data-id="${esc(item.id)}">${entry ? 'Resume' : 'Start'}</button>
      </div>
    `;
  }

  function plFocusStart(id) {
    const item = state.reminders.find((r) => r.id === id);
    if (!window.PlannerFocus || !plFocusEligible(item)) return;
    // Starting from the detail sheet would drop unsaved edits; ask for Save or Cancel first.
    if (state.openSheetKind === 'workbench' && state.wbOpenSig && wbFormSig() !== state.wbOpenSig) {
      showToast('Save or cancel your changes first, then start.');
      return;
    }
    const now = Date.now();
    const st = plFocusState();
    if (!document.getElementById('sheet-backdrop')?.hidden) closeActiveSheet({ restoreFocus: false });
    state.planningMode = 'day';
    state.selectedPlanDate = '';
    if (st && st.startedAt != null && st.id !== id) {
      // Another plan is running: a guard asks before anything changes.
      state.plFocusSwitch = { from: st.id, to: id };
      state.activeTab = 'planning';
      renderAll();
      document.querySelector('#pl-focus [data-act="focus-switch"]')?.focus({ preventScroll: true });
      return;
    }
    if (!plFocusSave(window.PlannerFocus.start(st, id, now))) return;
    state.plFocusSwitch = null;
    state.plFocusReview = null;
    state.activeTab = 'planning';
    renderAll();
    const stage = document.getElementById('cmd-stage');
    document.getElementById('pl-focus')?.scrollIntoView({ block: 'nearest' });
    if (stage && !document.getElementById('pl-focus')) stage.scrollTop = 0;
    document.querySelector('#pl-focus [data-act="focus-pause"]')?.focus({ preventScroll: true });
    plAnnounce(`Started ${item.title}. Timer running.`);
  }

  function plFocusDone(id) {
    const item = state.reminders.find((r) => r.id === id);
    if (!item || item.completed || !plFocusEligible(item)) return;
    const now = Date.now();
    const st = plFocusState();
    if (st) plFocusSave(window.PlannerFocus.clear(window.PlannerFocus.pause(st, now), id));
    state.plFocusReview = null;
    state.plFocusSwitch = null;
    plToggleDone(item); // explicit completion, toast with Undo
    document.querySelector('#pl-next [data-act="focus-start"], #pl-next button, #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
  }

  // Extend by a few minutes: with nothing affected the estimate updates quietly; otherwise review the effect.
  function plFocusExtend(id, minutes) {
    if (plGuardReview([id])) return;
    const model = plModel();
    const cur = plFocusCurrent(model);
    if (!cur || cur.item.id !== id) return;
    const totalMin = Number(cur.item.estMin || 20) + Number(minutes || 0);
    const res = plFocusOverrun(model, cur, totalMin, true);
    const quiet = (res.ok && !res.moves.length && !res.overMin) || (!res.ok && !res.manual && res.reason !== 'unsolvable');
    if (quiet) {
      plRecordUndo([cur.item], 'Extend');
      cur.item.estMin = totalMin;
      cur.item.estSource = 'user';
      cur.item.updatedAt = Date.now();
      plStampUndo([cur.item]);
      saveLocalState();
      renderAll();
      syncAll().catch(() => {});
      showToast(`${cur.item.title} now ${totalMin} min. Nothing else is affected.`, { undo: true });
      document.querySelector('#pl-focus [data-act="focus-pause"]')?.focus({ preventScroll: true });
      return;
    }
    state.plFocusReview = { id, totalMin, result: res, revs: plFocusRevs(cur.item, res) };
    renderPlanningView();
    document.querySelector('#pl-focus [data-act="focus-apply"], #pl-focus [data-act="focus-keep"]')?.focus({ preventScroll: true });
  }

  // A preview applies only to the records it showed. Any edit to the focused plan or a plan it would move
  // (title, length, date, steps, sync) asks for a fresh review instead.
  function plFocusRefreshReview(model, cur, rv) {
    const res = plFocusOverrun(model, cur, rv.totalMin, true);
    state.plFocusReview = { ...rv, result: res, revs: plFocusRevs(cur.item, res), note: 'The plan changed since this preview. Review the update before applying.' };
    renderPlanningView();
    document.querySelector('#pl-focus [data-act="focus-apply"], #pl-focus [data-act="focus-shorten"], #pl-focus [data-act="focus-keep"]')?.focus({ preventScroll: true });
  }

  function plFocusApply(id) {
    const model = plModel();
    const cur = plFocusCurrent(model);
    const rv = state.plFocusReview;
    if (!cur || !rv || rv.id !== id || cur.item.id !== id) return;
    // Recompute before committing; a changed plan or a changed set of moves is never applied from an old preview.
    const fresh = plFocusOverrun(model, cur, rv.totalMin, true);
    const sig = (r) => JSON.stringify((r.moves || []).map((m) => [m.id, m.after]));
    if (!plFocusRevsSame(rv.revs) || !fresh.ok || !fresh.moves.length || sig(fresh) !== sig(rv.result)) {
      plFocusRefreshReview(model, cur, rv);
      return;
    }
    if (plGuardReview([id, ...fresh.moves.map((m) => m.id)])) return;
    const moved = fresh.moves.map((m) => state.reminders.find((r) => r.id === m.id)).filter(Boolean);
    plRecordUndo([cur.item, ...moved], 'Make room');
    for (const m of fresh.moves) plMoveItem(state.reminders.find((r) => r.id === m.id), m.after.planDate, m.after.daySlot);
    cur.item.estMin = fresh.totalMin;
    cur.item.estSource = 'user';
    cur.item.updatedAt = Date.now();
    plFocusSave(window.PlannerFocus.acknowledge(cur.st, true)); // this overrun is decided; no repeat prompt
    state.plFocusReview = null;
    const dest = fresh.moves[0].after.planDate;
    state.plFocusJump = dest;
    const where = fresh.moves.map((m) => `${state.reminders.find((r) => r.id === m.id)?.title || 'a plan'} to ${plDayWord(m.after.planDate)}`);
    plAfterMoves([cur.item, ...moved], `Moved ${where.join(', ')} to make room`, '');
    document.querySelector('#pl-focus [data-act="focus-jump"], #pl-focus [data-act="focus-pause"]')?.focus({ preventScroll: true });
  }

  function plFocusShorten(id) {
    const model = plModel();
    const cur = plFocusCurrent(model);
    const rv = state.plFocusReview;
    const to = rv && rv.id === id ? rv.result.shortenTo : null;
    if (!cur || cur.item.id !== id || !(to > 0)) return;
    if (!plFocusRevsSame(rv.revs)) {
      plFocusRefreshReview(model, cur, rv);
      return;
    }
    plRecordUndo([cur.item], 'Shorten estimate');
    cur.item.estMin = to;
    cur.item.estSource = 'user';
    cur.item.updatedAt = Date.now();
    plStampUndo([cur.item]);
    plFocusSave(window.PlannerFocus.acknowledge(cur.st, true));
    state.plFocusReview = null;
    saveLocalState();
    renderAll();
    syncAll().catch(() => {});
    showToast(`${cur.item.title} set to ${to} min so today fits in place`, { undo: true });
  }

  // Desktop context only. Phone keeps one column in the established order.
  function plWideLayout() {
    return Boolean(window.matchMedia && window.matchMedia('(min-width: 1024px)').matches);
  }

  function plDayBodyHtml(model, snap = plSnapshot(model)) {
    const iso = plSelectedIso();
    if (iso !== model.tIso) {
      const items = plItemsOn(iso, model);
      return `${items.length ? '' : plEmptyDayHtml(iso, model)}${plPeriodsHtml(iso, model)}${plComingUpHtml(model)}`;
    }
    const todayEmpty =
      model.buckets.today.length === 0 && !model.completed.some((r) => isRecentlyCompleted(r, model.now));
    const earlierN = model.buckets.earlier.length;
    const kind = snap && snap.next ? snap.next.kind : '';
    // Each record renders once: a Today plan that leads from the overdue or next card leaves the agenda,
    // and that card carries its row ID instead.
    const todaySet = new Set(model.buckets.today);
    const overdueLead = plOverdueSet(model, snap)[0];
    const skipIds = new Set();
    if (overdueLead && todaySet.has(overdueLead) && !isReadyNowItem(overdueLead, model.now)) skipIds.add(overdueLead.id);
    // A focus session (running or paused) is the lead decision; the next card waits until it is done.
    const focusCard = plFocusCardHtml(model);
    const nextItem = !focusCard && ['today', 'resume'].includes(kind) ? snap.next.item : null;
    if (nextItem && todaySet.has(nextItem)) skipIds.add(nextItem.id);
    const ready = plReadySectionHtml(model);
    const overdue = plOverdueCardHtml(model, snap, { asRow: Boolean(overdueLead && skipIds.has(overdueLead.id)) });
    // Whichever urgent set holds the snapshot's next decision leads; the other follows directly.
    // An applied fit stays undoable at the top; an open proposal is the decision right after urgent work.
    let main = plFitDoneHtml() + (kind === 'overdue' ? overdue + ready : ready + overdue) + plDeadlinesCardHtml(model, snap);
    main += focusCard;
    main += plFitCardHtml(model, snap);
    main += plRoutineCardsHtml(); // prepared by an opted-in routine; nothing moves until reviewed and applied
    if (!focusCard) main += plNextCardHtml(model, snap, { asRow: Boolean(nextItem && skipIds.has(nextItem.id)) });
    const b = model.buckets;
    const earlierLeads = todayEmpty || kind === 'earlier';
    const contextUseful = (earlierN > 0 && !earlierLeads) || b.upcoming.length > 0 || b.waiting.length > 0 || b.someday.length > 0;
    const aside = plWideLayout() && contextUseful;
    const earlierCard = plEarlierCardHtml(model, todayEmpty ? 'rich' : 'compact', snap);
    if (!aside || earlierLeads) main += earlierCard;
    main += plLiveNoticeHtml(model.now);
    main += plOverloadHtml(model);
    if (todayEmpty && earlierN === 0) main += plEmptyDayHtml(iso, model) + plPeriodsHtml(iso, model, { skipIds });
    else if (!todayEmpty) main += plPeriodsHtml(iso, model, { skipIds });
    main += plDoneTodayHtml(model);
    main += plRoutinesEntryHtml();
    if (!aside) return main + plComingUpHtml(model);
    return `
      <div class="pl-day-main">${main}</div>
      <aside class="pl-aside" id="pl-context" aria-labelledby="pl-context-h">
        <h2 class="pl-aside-h" id="pl-context-h">Beyond today</h2>
        ${earlierLeads ? '' : earlierCard}
        ${plComingUpHtml(model)}
      </aside>
    `;
  }

  function plAllDatesHtml(model) {
    const b = model.buckets;
    const groups = [];
    groups.push({ key: 'today', title: 'Today', list: plSortForDay(b.today) });
    groups.push({ key: 'earlier', title: 'Earlier', list: plEarlierSorted(b.earlier), showDate: true });
    const byDate = {};
    for (const r of b.upcoming) {
      const iso = itemIsoDate(r);
      (byDate[iso] = byDate[iso] || []).push(r);
    }
    for (const iso of Object.keys(byDate).sort()) {
      groups.push({ key: iso, title: plDayLabel(iso), list: plSortForDay(byDate[iso]), iso });
    }
    groups.push({ key: 'waiting', title: 'Holds and timers', list: b.waiting });
    groups.push({ key: 'someday', title: 'Someday and ideas', list: b.someday });
    const parts = [
      `${b.today.length} today`,
      `${b.earlier.length} earlier`,
      `${b.upcoming.length} coming up`,
      b.waiting.length ? `${b.waiting.length} waiting` : '',
      b.someday.length ? `${b.someday.length} someday` : ''
    ].filter(Boolean);
    const sections = groups
      .filter((g) => g.list.length)
      .map((g) => {
        const mins = g.list.reduce((s, r) => s + Number(r.estMin || 20), 0);
        return `
          <section class="pl-sec pl-all-group" data-all-group="${esc(g.key)}">
            <div class="pl-sec-head"><h2>${esc(g.title)} <span class="pl-sec-count tabular">${g.list.length}</span></h2><span class="pl-sec-meta tabular">${esc(plDur(mins))}</span></div>
            ${plRowsHtml(g.list, model.now, { showDate: g.showDate })}
          </section>
        `;
      })
      .join('');
    return `
      <div class="pl-reconcile tabular" id="pl-reconcile"><strong>${model.total} plan${model.total === 1 ? '' : 's'}</strong><span>${parts.join(' + ')}</span></div>
      ${sections || '<div class="pl-empty"><h2>No active plans</h2><p>Add one above.</p></div>'}
    `;
  }

  function plWeekHtml(model) {
    const offset = Math.max(0, Number(state.plWeekOffset || 0));
    const start = shiftIsoDate(model.tIso, offset * 7);
    const end = shiftIsoDate(start, 6);
    const days = Array.from({ length: 7 }, (_, i) => shiftIsoDate(start, i));
    const sel = days.includes(plSelectedIso()) ? plSelectedIso() : days[0];
    const cells = days
      .map((iso) => {
        const items = plItemsOn(iso, model);
        const load = items.reduce((s, r) => s + Number(r.estMin || 20), 0);
        const over = load > PL_BUDGET_MIN;
        const pct = Math.min(100, Math.round((load / 360) * 100));
        const d = plIsoDateObj(iso);
        return `
          <button type="button" role="tab" class="pl-week-day${over ? ' is-over' : ''}${iso === model.tIso ? ' is-today' : ''}" data-plan-date="${iso}" data-drop-date="${iso}" aria-selected="${iso === sel}" tabindex="${iso === sel ? 0 : -1}" aria-label="${esc(plTitleFor(iso))}, ${esc(load ? `${plDur(load)} planned` : 'nothing planned')}${over ? ', over 4h' : ''}">
            <span class="pl-wd-name">${iso === model.tIso ? 'Today' : PL_DOW[d.getDay()]}</span>
            <span class="pl-wd-date tabular">${esc(plDayMonth(iso))}</span>
            <span class="pl-wd-bar" aria-hidden="true"><i style="width:${pct}%"></i><b></b></span>
            <span class="pl-wd-load tabular">${load ? esc(plDur(load)) : 'Free'}${items.length ? ` · ${items.length}` : ''}</span>
            ${over ? '<span class="pl-tag warn">Over</span>' : ''}
          </button>
        `;
      })
      .join('');
    const selLoad = plLoadOn(sel, model);
    const selItems = plItemsOn(sel, model);
    const drawers = [
      { id: 'holds', title: 'Holds and timers', list: model.buckets.waiting, hint: 'Each unlocks on its own; Ready items move to Today.' },
      {
        id: 'someday',
        title: 'Someday and ideas',
        list: model.buckets.someday,
        hint: 'Parked, undated and idea plans. Move one to give it a date.'
      }
    ];
    return `
      <div class="pl-week-nav">
        <button type="button" class="pl-icon-btn" data-act="week-shift" data-delta="-1" aria-label="Previous week" ${offset <= 0 ? 'disabled' : ''}>${plIcon('left')}</button>
        <span class="pl-week-range tabular">${esc(plDayMonth(start))} to ${esc(plDayMonth(end))}</span>
        <button type="button" class="pl-icon-btn" data-act="week-shift" data-delta="1" aria-label="Next week">${plIcon('right')}</button>
        ${offset ? '<button type="button" class="pl-btn ghost sm" data-act="week-shift" data-delta="0">This week</button>' : ''}
      </div>
      <div class="pl-week" role="tablist" aria-label="Days of the week">${cells}</div>
      <section class="pl-week-agenda" aria-labelledby="pl-week-sel-h">
        <div class="pl-sec-head"><h2 id="pl-week-sel-h">${esc(plTitleFor(sel))}</h2><span class="pl-sec-meta tabular">${selLoad ? `${esc(plDur(selLoad))} of 4h` : '4h free'}</span></div>
        ${sel === model.tIso ? plFitPillsHtml(model, 'week') : ''}
        ${sel === model.tIso ? plReadySectionHtml(model) : ''}
        ${selItems.length ? '' : '<p class="pl-quiet">Nothing planned. Add to a prayer window below or move a plan here.</p>'}
        ${plPeriodsHtml(sel, model, { draggable: true })}
      </section>
      ${drawers
        .map(
          (dr) => `
        <details class="pl-drawer" data-drawer="${dr.id}"${state.plOpenDrawer === dr.id ? ' open' : ''}>
          <summary><span>${esc(dr.title)}</span><span class="pl-drawer-n tabular">${dr.list.length}</span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
          <p class="pl-drawer-hint">${esc(dr.hint)}</p>
          ${dr.list.length ? plRowsHtml(dr.list, model.now, { draggable: true, showDate: dr.id === 'someday' }) : '<p class="pl-quiet">Nothing here.</p>'}
        </details>
      `
        )
        .join('')}
    `;
  }

  const PL_DOMAINS = [
    { id: 'manufacturing', title: 'Manufacturing & Construction', short: 'WTC · Mfg', match: (r) => r.buId === 'manufacturing' },
    { id: 'hospitality', title: 'Hospitality & Resorts', short: 'Resorts', match: (r) => r.buId === 'hospitality' },
    { id: 'trading', title: 'Trading', short: 'Korri · Trading', match: (r) => r.buId === 'trading' },
    { id: 'realestate_ins', title: 'Real Estate & Insurance', short: 'RE · Ins', match: (r) => r.buId === 'realestate_ins' },
    {
      id: 'holding',
      title: 'Holding & Finance',
      short: 'Holding',
      match: (r) => r.buId === 'holding' || (!r.buId && (r.category === 'work' || r.category === 'payments'))
    },
    { id: 'tech', title: 'Platform & Tech', short: 'Tech', match: (r) => r.buId === 'tech' },
    { id: 'people', title: 'People & Follow-ups', short: 'People', match: (r) => !r.buId && r.category === 'people' },
    {
      id: 'personal',
      title: 'Family, Personal & Ideas',
      short: 'Personal',
      match: (r) =>
        !r.buId &&
        ['family', 'ideas', 'want_to_do', 'verify', 'shipping'].includes(r.category)
    }
  ];

  function plDomainsHtml(model) {
    const allNonDeleted = state.reminders.filter((r) => r && !r.deleted);
    // Keep the fallback display-only. An unknown unit or category must never hide an open plan.
    const other = { id: 'uncategorized', title: 'Uncategorized', match: (r) => !PL_DOMAINS.some((d) => d.match(r)) };
    const entries = [...PL_DOMAINS, other].map((dom) => ({
      dom,
      items: model.active.filter(dom.match),
      freq: allNonDeleted.filter(dom.match).length
    }))
      .filter((e) => e.items.length > 0)
      .sort((a, b) => b.items.length - a.items.length || b.freq - a.freq);
    if (!entries.length) {
      return '<div class="pl-empty"><h2>No active plans</h2><p>Open plans from all dates appear here.</p></div>';
    }
    const open = state.plOpenDomains || {};
    // Per area: the next unblocked action in the shared snapshot order, and how many plans wait on someone or something.
    const snap = plSnapshot(model);
    const order = snap ? snap.active : model.active;
    const waits = (r) =>
      (isHoldOrTimerRecord(r) && Number(r.matureAt || r.dueAt || 0) > model.now) ||
      Boolean(r.blocked) ||
      r.delegationStatus === 'blocked' ||
      (Boolean(r.assigneeName) && ['sent', 'seen', 'working'].includes(r.delegationStatus));
    const actionable = (r) => !waits(r) && r.kind !== 'parked' && plBucket(r, model.now, model.tIso) !== 'someday';
    return entries
      .map(({ dom, items }) => {
        const mins = items.reduce((s, r) => s + Number(r.estMin || 20), 0);
        const earlierN = items.filter((r) => isCarriedOverItem(r, model.now)).length;
        const todayN = items.filter((r) => matchesPlanDateFilter(r, model.tIso, model.now)).length;
        const waitingN = items.filter(waits).length;
        const nextUp = order.find((r) => dom.match(r) && actionable(r));
        const sorted = [...items].sort(
          (a, b) =>
            ['today', 'earlier', 'upcoming', 'waiting', 'someday'].indexOf(plBucket(a, model.now, model.tIso)) -
              ['today', 'earlier', 'upcoming', 'waiting', 'someday'].indexOf(plBucket(b, model.now, model.tIso)) ||
            plPriRank(a) - plPriRank(b)
        );
        return `
          <details class="bu-plan-card pl-domain" data-domain="${dom.id}"${(open[dom.id] ?? (dom === other)) ? ' open' : ''}>
            <summary>
              <span class="pl-domain-title">${esc(dom.title)}</span>
              <span class="pl-domain-meta tabular">${items.length} plan${items.length === 1 ? '' : 's'} · ${esc(plDur(mins))}${todayN ? ` · ${todayN} today` : ''}${earlierN ? ` · ${earlierN} earlier` : ''}${waitingN ? ` · ${waitingN} waiting` : ''}</span>
              ${plIcon('chevron', 'pl-drawer-chev')}
              <span class="pl-domain-next">${nextUp ? `Next: <span class="pl-domain-next-t">${esc(nextUp.title)}</span>` : 'Nothing to act on now'}</span>
            </summary>
            ${plRowsHtml(sorted, model.now, { showDate: true })}
            ${dom === other ? '' : `<form class="pl-inline-form" data-inline-bu-form="${dom.id}">
              <label class="sr-only" for="pl-bu-input-${dom.id}">New plan for ${esc(dom.title)}</label>
              <input type="text" class="pl-inline-input" id="pl-bu-input-${dom.id}" enterkeyhint="done" placeholder="Add a plan to ${esc(dom.short)}" required>
              <button type="submit" class="pl-btn primary sm">Add</button>
            </form>`}
          </details>
        `;
      })
      .join('');
  }

  function plDoneHtml(model) {
    const q = String(state.plDoneQuery || '').trim().toLowerCase();
    const list = model.completed
      .filter(
        (r) =>
          !q ||
          [r.title, r.notes, r.assigneeName, plUnitLabel(r)].some((v) => String(v || '').toLowerCase().includes(q))
      )
      .sort(
        (a, b) =>
          Number(b.completedAt || b.updatedAt || 0) - Number(a.completedAt || a.updatedAt || 0)
      );
    const groups = {};
    for (const r of list) {
      const iso = epochToIsoLocal(r.completedAt || r.updatedAt || 0) || 'unknown';
      (groups[iso] = groups[iso] || []).push(r);
    }
    const yIso = shiftIsoDate(model.tIso, -1);
    const sections = Object.keys(groups)
      .sort()
      .reverse()
      .map(
        (iso) => `
        <section class="pl-sec pl-done-group" data-done-date="${esc(iso)}">
          <div class="pl-sec-head"><h2>${esc(iso === model.tIso ? 'Today' : iso === yIso ? 'Yesterday' : iso === 'unknown' ? 'Earlier' : plShortDate(iso))}</h2><span class="pl-sec-count tabular">${groups[iso].length}</span></div>
          ${plRowsHtml(groups[iso], model.now, { done: true })}
        </section>
      `
      )
      .join('');
    return `
      <div class="pl-search">
        ${plIcon('search')}
        <label class="sr-only" for="pl-done-search">Search done plans</label>
        <input type="search" id="pl-done-search" value="${esc(state.plDoneQuery || '')}" placeholder="Search done plans" autocomplete="off" enterkeyhint="search">
      </div>
      ${
        sections ||
        `<div class="pl-empty"><h2>${q ? 'No matches' : 'Nothing done yet'}</h2><p>${
          q ? 'Try another word.' : 'Completed plans appear here grouped by day. Reopen returns a plan to a visible date.'
        }</p></div>`
      }
    `;
  }

  function plRenderHead(model) {
    const head = document.getElementById('planning-head');
    if (!head) return;
    if (state.activeTab !== 'planning') return;
    head.hidden = false;
    head.setAttribute('aria-label', 'Selected date');
    const isAll = state.selectedPlanDate === 'all' && state.planningMode === 'day';
    const iso = plSelectedIso();
    const isToday = !isAll && iso === model.tIso;
    let title;
    let load;
    if (isAll) {
      title = 'All dates';
      load = `<span class="tabular">${model.total} plans across all dates</span>`;
    } else {
      title = plTitleFor(iso);
      const planned = plLoadOn(iso, model);
      const over = planned - PL_BUDGET_MIN;
      // 4h is a planning budget, not a claim about free time: Planner cannot see the rest of the day.
      if (!planned) {
        load = '<span>Nothing scheduled · <span class="tabular">4h</span> budget</span>';
      } else {
        const pct = Math.min(100, Math.round((planned / PL_BUDGET_MIN) * 100));
        load = `
          <span class="pl-load-bar${over > 0 ? ' is-over' : ''}" role="img" aria-label="${esc(plDur(planned))} of 4h budget"><i style="width:${pct}%"></i></span>
          <span><strong class="tabular">${esc(plDur(planned))}</strong> of <span class="tabular">4h</span> budget${
            over > 0 ? ` · <span class="pl-over-word tabular">Over by ${esc(plDur(over))}</span>` : ''
          }${(() => {
            const u = plItemsOn(iso, model).filter((r) => r.estSource === 'unknown').length;
            return u ? ` · <span class="tabular">${u}</span> without a length, counted as 20 min` : '';
          })()}</span>
        `;
      }
      if (isToday) {
        // Time context sits with the date. Pinned plans carry their pin on the agenda row instead of a header link.
        const np = plNextPrayer(model.now);
        load += `<button type="button" class="pl-prayer-link" data-open-prayer="1">${esc(np.label)} <span class="tabular">${esc(np.time24)}</span>${np.tomorrow ? ' tomorrow' : ''} · in <span class="tabular">${esc(np.cd)}</span></button>`;
      }
    }
    const undo = state.lastBulkTriageUndo
      ? `<button type="button" class="pl-btn secondary sm pl-undo-chip" data-act="undo-bulk-triage" aria-label="Undo ${esc(state.lastBulkTriageUndo.label || 'last change')}">${plIcon('undo')}<span class="pl-lbl">Undo</span></button>`
      : '';
    const back =
      !isToday && (state.planningMode === 'day' || state.planningMode === 'week')
        ? `<button type="button" class="pl-btn ghost sm" data-act="go-today">${plIcon('left')}<span>Today</span></button>`
        : '';
    head.innerHTML = `
      <div class="pl-head-in">
        <div class="pl-head-main">
          <h1 class="pl-date-title" id="plan-date-title">
            <button type="button" class="pl-date-btn" data-act="open-date-picker" aria-haspopup="dialog"><span class="pl-date-text">${esc(title)}</span><span class="pl-date-chev" aria-hidden="true">${plIcon('chevron')}</span><span class="sr-only">, choose a date</span></button>
          </h1>
          <div class="pl-load" id="plan-load">${load}</div>
          ${(() => {
            const line = plSyncLineHtml(plSyncStatus());
            return `<p class="pl-sync-status" id="pl-sync-status" data-sync-status="${esc(plSyncStatus().kind)}"${line ? '' : ' hidden'}>${line}</p>`;
          })()}
        </div>
        <div class="pl-head-actions">
          ${back}${undo}
          <button type="button" class="pl-btn secondary pl-tools-btn" id="btn-plan-tools" data-act="open-plan-tools" aria-haspopup="menu" aria-expanded="false" aria-label="Plan tools">${plIcon('tools')}<span class="pl-lbl">Plan tools</span></button>
        </div>
      </div>
    `;
  }

  // Live alerts while the app is open appear as an inline status line, never as a notice floating over controls.
  function plPlainText(text) {
    return String(text || '')
      .replace(/\p{Extended_Pictographic}️?/gu, '')
      .replace(/\s+[—–]\s+/g, ': ')
      .replace(/\s{2,}/g, ' ')
      .trim();
  }

  function showInlineNotice(text, opts = {}) {
    const clean = plPlainText(text);
    if (!clean) return;
    state.plLiveNotice = { text: clean, at: Date.now(), itemId: opts.itemId || '' };
    if (state.activeTab === 'planning' && !isFormControlFocused()) renderPlanningView();
  }

  function plLiveNoticeHtml(now) {
    const n = state.plLiveNotice;
    if (!n || now - n.at > 10 * 60000) return '';
    // The plan is already shown in Ready to verify; repeating it as a status line adds nothing.
    if (n.itemId) {
      const it = state.reminders.find((r) => r.id === n.itemId);
      if (it && !it.completed && isReadyNowItem(it, now)) return '';
    }
    return `
      <div class="pl-live" id="pl-live">
        ${plIcon('clock')}
        <span class="pl-live-text" role="status">${esc(n.text)}</span>
        <span class="pl-live-time tabular">${esc(plClock(n.at))}</span>
        <button type="button" class="pl-icon-btn" data-act="dismiss-live" aria-label="Dismiss this alert">${plIcon('x')}</button>
      </div>
    `;
  }

  function renderPlanningView() {
    const root = document.getElementById('view-planning');
    if (!root) return;
    const model = plModel();
    plFocusRefreshRows(model);
    const mode = normalizePlanningMode(state.planningMode);
    state.planningMode = mode;
    if (
      state.selectedPlanDate &&
      state.selectedPlanDate !== 'all' &&
      (!/^\d{4}-\d{2}-\d{2}$/.test(state.selectedPlanDate) || state.selectedPlanDate === model.tIso)
    ) {
      state.selectedPlanDate = '';
    }
    if (state.selectedPlanDate === 'all' && mode !== 'day') state.selectedPlanDate = '';
    // Active and Done are not tied to a date: drop a leftover selection so the header and new plans mean Today.
    if (mode === 'domains' || mode === 'completed') state.selectedPlanDate = '';
    plRenderHead(model);

    const b = model.buckets;
    const snap = plSnapshot(model);
    const counts = {
      today: b.today.length,
      earlier: b.earlier.length,
      upcoming: b.upcoming.length,
      waiting: b.waiting.length,
      someday: b.someday.length,
      total: model.total,
      done: model.completed.length,
      ready: model.ready.length,
      overdue: plOverdueSet(model, snap).length,
      planned: model.plannedToday
    };
    for (const [k, v] of Object.entries(counts)) root.setAttribute(`data-count-${k}`, String(v));
    root.setAttribute('data-plan-mode', mode);
    root.setAttribute('data-selected-date', state.selectedPlanDate === 'all' ? 'all' : plSelectedIso());
    root.setAttribute('data-next-kind', snap && snap.next ? snap.next.kind : '');
    root.setAttribute('data-next-id', snap && snap.next ? snap.next.item.id : '');

    // Each lens count names its exact set for screen readers and on hover.
    const tabs = [
      ['day', 'Day', counts.today, `${counts.today} plan${counts.today === 1 ? '' : 's'} today, ready checks included`],
      ['week', 'Week', null, ''],
      ['domains', 'Active', counts.total, `${counts.total} open plan${counts.total === 1 ? '' : 's'} across all dates`],
      ['completed', 'Done', counts.done, `${counts.done} completed plan${counts.done === 1 ? '' : 's'}`]
    ];
    const tabsHtml = `
      <div class="pl-tabs" role="tablist" aria-label="Planning views">
        ${tabs
          .map(
            ([id, label, n, named]) => `
          <button type="button" role="tab" class="planning-mode-btn${mode === id ? ' active' : ''}" id="pl-tab-${id}" data-planning-mode="${id}" aria-selected="${mode === id}" aria-controls="pl-body" tabindex="${mode === id ? 0 : -1}"${named ? ` aria-label="${esc(`${label}, ${named}`)}" data-tip="${esc(named)}"` : ''}>${label}${n !== null ? `<span class="pl-tab-n tabular">${n}</span>` : ''}</button>
        `
          )
          .join('')}
      </div>
    `;
    let body;
    if (mode === 'week') body = plWeekHtml(model);
    else if (mode === 'domains') body = plDomainsHtml(model);
    else if (mode === 'completed') body = plDoneHtml(model);
    else if (state.selectedPlanDate === 'all') body = plAllDatesHtml(model);
    else body = plDayBodyHtml(model, snap);
    const hasContext = body.includes('id="pl-context"');
    document.documentElement.classList.toggle('pl-ctx', hasContext);
    root.innerHTML = `${tabsHtml}<div class="pl-body${hasContext ? ' has-context' : ''}" id="pl-body" role="tabpanel" aria-labelledby="pl-tab-${mode}" data-mode="${mode}">${mode === 'day' && state.selectedPlanDate !== 'all' && plSelectedIso() === model.tIso ? '' : plLiveNoticeHtml(model.now)}${body}</div>`;
  }

  /* ---------- Undo, moves & toggles ---------- */
  function plRecordUndo(items, label) {
    state.lastBulkTriageUndo = {
      label,
      at: Date.now(),
      items: items.filter(Boolean).map((r) => {
        const snap = { id: r.id, updatedAt: Number(r.updatedAt || 0) };
        for (const f of PL_UNDO_FIELDS) snap[f] = r[f] === undefined ? null : r[f];
        return snap;
      })
    };
  }

  // Record each plan's updatedAt right after an action so Undo never overwrites a later edit.
  function plStampUndo(items) {
    const undo = state.lastBulkTriageUndo;
    if (!undo) return;
    undo.after = {};
    for (const it of items) if (it) undo.after[it.id] = Number(it.updatedAt || 0);
  }

  function plRearmTimer(item) {
    cancelCloudTimerPush(item.id)
      .catch(() => {})
      .then(() => {
        if (!item.completed && !item.deleted && (item.dueAt || item.matureAt)) {
          return scheduleCloudTimerPush(item, null, true);
        }
        return null;
      })
      .catch(() => {});
  }

  function plRestoreUndo() {
    const undo = state.lastBulkTriageUndo;
    if (!undo || !Array.isArray(undo.items)) return false;
    if (plGuardReview(undo.items.map((x) => x && x.id).filter(Boolean))) return false;
    const nowTs = Date.now();
    let restored = 0;
    let skipped = 0;
    for (const snap of undo.items) {
      const target = state.reminders.find((r) => r.id === snap.id);
      if (!target) {
        skipped += 1;
        continue;
      }
      if (undo.after && undo.after[snap.id] !== undefined && Number(target.updatedAt || 0) !== undo.after[snap.id]) {
        skipped += 1;
        continue;
      }
      restored += 1;
      for (const f of Object.keys(snap)) {
        if (f === 'id' || f === 'updatedAt') continue;
        if (snap[f] === null) delete target[f];
        else target[f] = snap[f];
      }
      // Snapshots taken before `status` was recorded still restore a consistent pair.
      setCompletedState(target, Boolean(target.completed));
      target.updatedAt = Math.max(nowTs, Number(snap.updatedAt || 0) + 1);
      if (state.recentlyCompletedUntil) delete state.recentlyCompletedUntil[target.id];
      plRearmTimer(target);
    }
    // Undoing an Evening close also restores the earlier close time, only if no later close replaced it.
    if (undo.close && state.dailyScores[undo.close.day]) {
      const rec = getDayRecord(undo.close.day, true);
      if (Number(rec.closedAt || 0) === undo.close.stamp) {
        rec.closedAt = undo.close.prev || 0;
        rec.updatedAt = Math.max(nowTs, Number(rec.updatedAt || 0) + 1);
        state.dailyScores[undo.close.day] = normalizeDayScoreRecord(rec, undo.close.day);
      } else {
        skipped += 1;
      }
    }
    state.lastBulkTriageUndo = null;
    saveLocalState();
    renderAll();
    syncAll().catch(() => {});
    showToast(
      skipped && !restored
        ? 'Nothing undone: the plan changed after that action'
        : skipped
          ? `Undone for ${restored}; ${skipped} changed since and stay as they are`
          : `Undone: ${undo.label || 'last change'}`
    );
    return true;
  }

  // iso: 'YYYY-MM-DD' moves the date, '' parks with no date, null keeps the date.
  function plMoveItem(item, iso, slot) {
    if (!item) return;
    const beforeDue = Number(item.dueAt || 0);
    if (iso === '') {
      item.planDate = '';
      item.horizon = 'backlog';
      item.kind = 'parked';
      item.hasAlarm = false;
      item.dueAt = 0;
      item.matureAt = 0;
    } else if (iso) {
      item.planDate = iso;
      item.horizon = horizonFromIso(iso);
      if (item.kind === 'parked') item.kind = 'task';
      if (item.hasAlarm && beforeDue > 0 && !isHoldOrTimerRecord(item)) {
        const d = new Date(beforeDue);
        const [yy, mm, dd] = iso.split('-').map(Number);
        item.dueAt = new Date(yy, mm - 1, dd, d.getHours(), d.getMinutes(), 0, 0).getTime();
      }
    }
    if (slot && PL_SLOTS.includes(slot)) item.daySlot = slot;
    item.updatedAt = Date.now();
  }

  // Wait longer on a hold or timer. The new time counts from now (or from a later unlock); the unlock, the
  // alarm time and the plan date move together, so Plan details, Day and Tasks all read the same new time and
  // a later Save cannot bring back the expired one. Undo restores all three.
  function plWaitLonger(item, days) {
    if (!item || item.completed) return;
    if (plGuardReview([item.id])) return;
    const nowTs = Date.now();
    const hold = Number(item.matureAt || 0) > 0 || isHoldOrTimerRecord(item);
    const cur = hold ? Number(item.matureAt || item.dueAt || 0) : Number(item.dueAt || item.matureAt || 0);
    const next = Math.max(nowTs, cur) + days * 86400000;
    plRecordUndo([item], days === 1 ? 'Wait 24 hours' : 'Wait 3 days');
    if (hold) item.matureAt = next;
    if (!hold || Number(item.dueAt || 0) > 0) item.dueAt = next;
    if (item.planDate) {
      item.planDate = epochToIsoLocal(next);
      item.horizon = horizonFromIso(item.planDate);
    }
    item.updatedAt = nowTs;
    plStampUndo([item]);
    if (state.plVerify && state.plVerify.id === item.id) {
      state.plVerify = null;
      closeActiveSheet({ restoreFocus: false });
    }
    saveLocalState();
    renderAll();
    plRearmTimer(item);
    syncAll().catch(() => {});
    showToast(`Waiting until ${plDayWord(epochToIsoLocal(next))} ${plClock(next)}`, { undo: true });
  }

  function plAfterMoves(items, toastMsg, focusId = '') {
    plStampUndo(items);
    plRunRoutines('resume');
    saveLocalState();
    renderAll();
    for (const it of items) plRearmTimer(it);
    syncAll().catch(() => {});
    showToast(toastMsg, { undo: true });
    plFlashRows(items.map((it) => it.id));
    const target =
      (focusId && document.querySelector(`#view-planning [data-act="open-workbench"][data-id="${CSS.escape(focusId)}"]`)) ||
      document.querySelector('#view-planning [data-act="open-earlier-review"]') ||
      document.querySelector('#planning-head [data-act="open-date-picker"]');
    if (target) {
      target.focus({ preventScroll: true });
      if (focusId && target.closest('.pl-row')) {
        target.scrollIntoView({ block: 'center', behavior: plReducedMotion() ? 'auto' : 'smooth' });
      }
    }
  }

  function plReducedMotion() {
    return Boolean(window.matchMedia && window.matchMedia('(prefers-reduced-motion: reduce)').matches);
  }

  function plFlashRows(ids) {
    for (const id of ids) {
      const row = document.querySelector(`#view-planning .pl-row[data-row-id="${CSS.escape(id)}"]`);
      if (!row) continue;
      row.classList.add('is-flash');
      setTimeout(() => row.classList.remove('is-flash'), 900);
    }
  }

  // After completing or reopening, focus moves to a neighbouring plan instead of being lost in the re-render.
  function plNeighbourIds(id) {
    const row = document.querySelector(`#view-planning .pl-row[data-row-id="${CSS.escape(id)}"]`);
    if (!row) return [];
    const all = Array.from(document.querySelectorAll('#view-planning .pl-row[data-row-id]'));
    const i = all.indexOf(row);
    return [all[i + 1], all[i - 1]].filter(Boolean).map((r) => r.getAttribute('data-row-id'));
  }

  function plFocusAfterToggle(item, neighbours) {
    for (const nid of neighbours) {
      const el = document.querySelector(`#view-planning [data-act="toggle-done"][data-id="${CSS.escape(nid)}"], #view-planning [data-act="open-verify"][data-id="${CSS.escape(nid)}"]`);
      if (el) {
        el.focus({ preventScroll: true });
        return;
      }
    }
    const undo = document.querySelector('#toast-stack [data-act="undo-bulk-triage"]');
    if (undo) {
      undo.focus({ preventScroll: true });
      return;
    }
    document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
  }

  // Saved plans carry both `completed` and the legacy `status` ('done' | 'open'); loading treats status 'done'
  // as completed, so every completion, reopen and undo keeps the two in step.
  function setCompletedState(item, done) {
    item.completed = Boolean(done);
    item.status = item.completed ? 'done' : 'open';
  }

  // A reopened or repeating assignment starts a new round on the same staff link: it waits for a new report.
  // The owner time moves forward, so the report already reviewed (or a replay of it) can never mark the new
  // round done, while a newer report from the same link still arrives. The old report is not kept as evidence.
  function plRestartDelegation(item, nowTs) {
    if (!item || !(item.isDelegated || item.assigneeName)) return;
    const prev = item.delegationStatus || 'assigned';
    item.delegationStatus = prev === 'assigned' ? 'assigned' : 'sent';
    item.ownerStatusAt = nowTs;
    item.staffNote = '';
    item.staffUpdatedAt = '';
  }

  function plToggleDone(item) {
    if (plGuardReview([item.id])) return;
    const neighbours = plNeighbourIds(item.id);
    plRecordUndo([item], item.completed ? 'Reopen' : 'Complete');
    if (!item.completed && (item.recur === 'daily' || item.recur === 'weekly')) {
      const deltaDays = item.recur === 'weekly' ? 7 : 1;
      const deltaMs = deltaDays * 86400000;
      const hadTimedAlert = Boolean(item.hasAlarm || Number(item.dueAt || 0) > 0 || Number(item.matureAt || 0) > 0);
      let nextIso;
      if (hadTimedAlert) {
        const base = Math.max(Date.now(), Number(item.dueAt || item.matureAt || Date.now()));
        if (item.hasAlarm || Number(item.dueAt || 0) > 0) item.dueAt = base + deltaMs;
        if (item.matureAt) item.matureAt = base + deltaMs;
        nextIso = epochToIsoLocal(Number(item.dueAt || item.matureAt));
      } else {
        const curIso = itemIsoDate(item);
        const baseIso = curIso && curIso >= todayIso() ? curIso : todayIso();
        nextIso = shiftIsoDate(baseIso, deltaDays);
        item.dueAt = 0;
      }
      // The next round's date follows its new time or day, so Day, Week and Plan details agree on when it is.
      if (item.planDate || !hadTimedAlert) item.planDate = nextIso;
      item.horizon = horizonFromIso(nextIso);
      if (item.kind === 'parked') item.kind = 'task';
      setCompletedState(item, false);
      // Verifying one round of a repeating assignment never leaves its report waiting in Ready.
      plRestartDelegation(item, Date.now());
      item.updatedAt = Date.now();
      plStampUndo([item]);
      saveLocalState();
      renderAll();
      plRearmTimer(item);
      syncAll().catch(() => {});
      showToast(`Done for now. Repeats ${item.recur === 'weekly' ? 'in 7 days' : 'tomorrow'}`, { undo: true });
      plFocusAfterToggle(item, neighbours);
      return;
    }
    const nowTs = Date.now();
    setCompletedState(item, !item.completed);
    let msg;
    if (item.completed) {
      item.completedAt = nowTs;
      if (item.isDelegated) item.delegationStatus = 'verified';
      // Keep the checked row in place for 2.2s so neighbouring rows never shift under a thumb.
      if (!state.recentlyCompletedUntil) state.recentlyCompletedUntil = {};
      const graceUntil = nowTs + 2200;
      for (const k of Object.keys(state.recentlyCompletedUntil)) {
        if (Number(state.recentlyCompletedUntil[k] || 0) > nowTs) state.recentlyCompletedUntil[k] = graceUntil;
        else delete state.recentlyCompletedUntil[k];
      }
      state.recentlyCompletedUntil[item.id] = graceUntil;
      if (recentlyCompletedTimer) clearTimeout(recentlyCompletedTimer);
      recentlyCompletedTimer = setTimeout(() => {
        const tNow = Date.now();
        for (const k of Object.keys(state.recentlyCompletedUntil || {})) {
          if (Number(state.recentlyCompletedUntil[k] || 0) <= tNow) delete state.recentlyCompletedUntil[k];
        }
        requestBackgroundRender();
      }, 2260);
      msg = item.delegationStatus === 'verified' ? `Verified: ${item.title}` : `Completed: ${item.title}`;
    } else {
      item.completedAt = 0;
      // A reopened assignment is no longer verified: it shows its next action and accepts a newer report.
      plRestartDelegation(item, nowTs);
      if (state.recentlyCompletedUntil) delete state.recentlyCompletedUntil[item.id];
      // Reopen lands somewhere visible: plans dated before today come back to Today.
      const iso = itemIsoDate(item);
      const tIso = todayIso();
      if (iso && iso < tIso && !isHoldOrTimerRecord(item)) {
        item.planDate = tIso;
        item.horizon = 'today';
        if (item.kind === 'parked') item.kind = 'task';
      }
      const where = itemIsoDate(item);
      msg = where ? `Reopened on ${plDayWord(where)}` : 'Reopened under Someday';
    }
    item.updatedAt = nowTs;
    plStampUndo([item]);
    saveLocalState();
    renderAll();
    plRearmTimer(item);
    syncAll().catch(() => {});
    showToast(msg, { undo: true });
    plFocusAfterToggle(item, neighbours);
  }

  /* ---------- Sheets, menus & previews ---------- */
  function plOpenSheet(kind, titleHtml, bodyHtml, opts = {}) {
    plCloseMenu(false);
    const backdrop = document.getElementById('sheet-backdrop');
    const dialog = document.getElementById('sheet-dialog');
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!backdrop || !dialog || !titleWrap || !body) return;
    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = '';
    state.openSheetKind = `pl_${kind}`;
    dialog.classList.remove('is-composer-sheet');
    dialog.setAttribute('data-sheet-kind', kind);
    titleWrap.innerHTML = `
      <div class="pl-sheet-title">
        <h2 class="pl-sheet-h" id="sheet-heading">${titleHtml}</h2>
        ${opts.sub ? `<p class="pl-sheet-sub">${opts.sub}</p>` : ''}
      </div>
    `;
    body.innerHTML = bodyHtml;
    backdrop.hidden = false;
    body.scrollTop = 0;
    if (opts.focus) {
      setTimeout(() => {
        const el = body.querySelector(opts.focus);
        if (el) el.focus({ preventScroll: true });
      }, 40);
    }
  }

  let plMenuOpener = null;
  function plOpenMenu(anchor, title, itemsHtml) {
    if (window.innerWidth < 744) {
      plOpenSheet('menu', esc(title), `<div class="pl-menu-list" role="menu" aria-label="${esc(title)}">${itemsHtml}</div>`, {
        focus: '[role="menuitem"]:not([disabled])'
      });
      return;
    }
    const pop = document.getElementById('pl-popover');
    if (!pop) return;
    plCloseMenu(false);
    pop.innerHTML = `<div class="pl-menu-list" role="menu" aria-label="${esc(title)}">${itemsHtml}</div>`;
    pop.hidden = false;
    const r = anchor.getBoundingClientRect();
    const w = pop.offsetWidth;
    const h = pop.offsetHeight;
    const left = Math.min(window.innerWidth - w - 8, Math.max(8, r.right - w));
    let top = r.bottom + 6;
    if (top + h > window.innerHeight - 8) top = Math.max(8, r.top - h - 6);
    pop.style.left = `${left}px`;
    pop.style.top = `${top}px`;
    plMenuOpener = anchor;
    anchor.setAttribute('aria-expanded', 'true');
    pop.querySelector('[role="menuitem"]:not([disabled])')?.focus({ preventScroll: true });
  }

  function plCloseMenu(restoreFocus) {
    const pop = document.getElementById('pl-popover');
    if (!pop || pop.hidden) return false;
    pop.hidden = true;
    pop.innerHTML = '';
    const opener = plMenuOpener;
    plMenuOpener = null;
    if (opener) {
      opener.setAttribute('aria-expanded', 'false');
      if (restoreFocus && opener.isConnected) opener.focus({ preventScroll: true });
    }
    return true;
  }

  function plMenuItem(o) {
    const attrs = Object.entries(o.attrs || {})
      .map(([k, v]) => ` ${k}="${esc(v)}"`)
      .join('');
    return `
      <button type="button" role="menuitem" class="pl-menu-item${o.danger ? ' is-danger' : ''}${o.current ? ' is-current' : ''}"${attrs}${o.disabled ? ' disabled' : ''}>
        ${plIcon(o.icon || 'right')}
        <span class="pl-menu-label">${esc(o.label)}</span>
        ${o.hint ? `<span class="pl-menu-hint tabular">${esc(o.hint)}</span>` : ''}
        ${o.external ? `<span class="pl-menu-ext" aria-label="Opens outside Planner">${plIcon('external', 'sm')}</span>` : ''}
      </button>
    `;
  }

  function plToolsMenuHtml() {
    const model = plModel();
    const n = model.buckets.earlier.length;
    return [
      plMenuItem({ icon: 'balance', label: 'Smart balance', hint: 'Preview', attrs: { id: 'btn-auto-plan-today', 'data-act': 'preview-smart-balance' } }),
      plMenuItem({ icon: 'list', label: 'Review earlier plans', hint: String(n), attrs: { 'data-act': 'open-earlier-review' }, disabled: !n }),
      plMenuItem({ icon: 'top', label: 'Pull top 3 earlier', hint: 'Preview', attrs: { 'data-act': 'preview-pull-top3' }, disabled: !n }),
      plMenuItem({ icon: 'park', label: 'Park earlier older than 7 days', hint: 'Preview', attrs: { 'data-act': 'preview-park-stale' }, disabled: !n }),
      plMenuItem({ icon: 'clock', label: 'Plan a constrained window', hint: 'Assistant', attrs: { 'data-act': 'ai-assist' } }),
      '<div class="pl-menu-sep" role="separator"></div>',
      plMenuItem({ icon: 'calendar', label: 'All dates', hint: String(model.total), attrs: { 'data-plan-date': 'all' } }),
      plMenuItem({ icon: 'check', ...ecAction(), attrs: { 'data-open-evening-close': '1' } }),
      plMenuItem({ icon: 'clock', label: 'Planning hours and buffers', attrs: { 'data-act': 'fit-prefs' } }),
      plMenuItem({ icon: 'people', label: 'Delegate a task', attrs: { id: 'btn-goto-delegation-studio' } }),
      plMenuItem({ icon: 'form', label: 'Full plan form', attrs: { 'data-open-new-plan': '1' } }),
      plMenuItem({ icon: 'mic', label: 'Voice, scan and shortcuts', attrs: { 'data-act': 'open-text-setup' } })
    ].join('');
  }

  function plRowMenuHtml(item) {
    const now = Date.now();
    const id = item.id;
    const slot = plSlotOf(item);
    const futureHold = isHoldOrTimerRecord(item) && Number(item.matureAt || item.dueAt || 0) > now;
    const isTheo =
      item.buId === 'tech' ||
      (window.PlannerEngine?.routeDomainAndPerson?.(item.title || '')?.isTheoCandidate ?? false);
    const parts = [];
    if (item.completed) {
      parts.push(plMenuItem({ icon: 'undo', label: 'Reopen', attrs: { 'data-act': 'toggle-done', 'data-id': id } }));
    } else if (futureHold) {
      parts.push(plMenuItem({ icon: 'clock', label: 'Wait 24 hours more', attrs: { 'data-act': 'snooze-1d', 'data-id': id } }));
      parts.push(plMenuItem({ icon: 'clock', label: 'Wait 3 days more', attrs: { 'data-act': 'snooze-3d', 'data-id': id } }));
      parts.push(plMenuItem({ icon: 'verify', label: 'Ready now', attrs: { 'data-act': 'release-now', 'data-id': id } }));
    } else {
      parts.push(plMenuItem({ icon: 'move', label: 'Move', hint: 'Date and window', attrs: { 'data-act': 'open-move', 'data-id': id } }));
      for (const s of PL_SLOTS) {
        parts.push(
          plMenuItem({
            icon: s === 'evening' ? 'moon' : 'sun',
            label: s === slot ? `${PL_SLOT_NAMES[s]} (current)` : `Move to ${PL_SLOT_NAMES[s].toLowerCase()}`,
            attrs: { 'data-act': 'set-day-slot', 'data-id': id, 'data-slot': s },
            disabled: s === slot,
            current: s === slot
          })
        );
      }
      if (itemIsoDate(item) !== shiftIsoDate(todayIso(), 1)) {
        parts.push(plMenuItem({ icon: 'calendar', label: 'Move to tomorrow', attrs: { 'data-act': 'set-horizon', 'data-id': id, 'data-horizon': 'tomorrow' } }));
      }
      parts.push(
        plMenuItem({
          icon: 'star',
          label: item.isFocusOutcome ? 'Unpin focus' : 'Pin as focus',
          attrs: { 'data-act': 'toggle-focus-outcome', 'data-id': id }
        })
      );
      // An explicit choice of what comes next outranks the usual order until it is cleared or finished.
      const iso = itemIsoDate(item);
      if (!(isDelegatedItem(item) && item.assigneeName) && iso && iso <= todayIso()) {
        const picked = state.plNextPick === id;
        parts.push(plMenuItem({ icon: 'top', label: picked ? 'Stop showing as next' : 'Show as next', attrs: { 'data-act': picked ? 'clear-next' : 'pick-next', 'data-id': id } }));
      }
    }
    if (!item.completed && !futureHold && item.hasAlarm && Number(item.dueAt) > 0) {
      parts.push(plMenuItem({ icon: 'clock', label: 'Remind me 24 hours later', attrs: { 'data-act': 'snooze-1d', 'data-id': id } }));
    }
    parts.push(plMenuItem({ icon: 'edit', label: 'Edit details', attrs: { 'data-act': 'open-workbench', 'data-id': id } }));
    if (!item.completed && item.assigneeName) {
      parts.push(plMenuItem({ icon: 'people', label: `Share with ${item.assigneeName} on WhatsApp`, hint: 'Preview', attrs: { 'data-act': 'whatsapp', 'data-id': id }, external: true }));
      parts.push(plMenuItem({ icon: 'link', label: 'Copy staff status link', attrs: { 'data-act': 'copy-link', 'data-id': id } }));
    } else if (!item.completed) {
      parts.push(plMenuItem({ icon: 'people', label: 'Delegate to someone', attrs: { 'data-act': 'whatsapp', 'data-id': id } }));
    }
    if (!item.completed && isTheo) {
      parts.push(plMenuItem({ icon: 'link', label: 'Hand to THEO', attrs: { 'data-act': 'hand-to-theo', 'data-id': id }, external: true }));
    }
    parts.push('<div class="pl-menu-sep" role="separator"></div>');
    parts.push(plMenuItem({ icon: 'trash', label: 'Delete', danger: true, attrs: { 'data-act': 'delete', 'data-id': id } }));
    return parts.join('');
  }

  function plOpenDatePicker() {
    const model = plModel();
    const sel = state.selectedPlanDate === 'all' ? 'all' : plSelectedIso();
    const opts = [];
    for (let i = 0; i < 14; i++) {
      const iso = shiftIsoDate(model.tIso, i);
      const items = plItemsOn(iso, model);
      const load = items.reduce((s, r) => s + Number(r.estMin || 20), 0);
      opts.push(`
        <button type="button" class="pl-day-opt" data-plan-date="${iso}" aria-pressed="${sel === iso}">
          <span class="pl-opt-l"><strong>${esc(plDayLabel(iso))}</strong>${i < 2 ? `<span>${esc(plShortDate(iso))}</span>` : ''}</span>
          <span class="pl-opt-r tabular">${items.length ? `${items.length} plan${items.length === 1 ? '' : 's'} · ${esc(plDur(load))}` : 'Free'}${load > PL_BUDGET_MIN ? ' <span class="pl-tag warn">Over</span>' : ''}</span>
        </button>
      `);
    }
    const earlierN = model.buckets.earlier.length;
    const body = `
      <div class="pl-opt-list">
        <button type="button" class="pl-day-opt" data-plan-date="all" aria-pressed="${sel === 'all'}">
          <span class="pl-opt-l"><strong>All dates</strong><span>Overview</span></span>
          <span class="pl-opt-r tabular">${model.total} plan${model.total === 1 ? '' : 's'}</span>
        </button>
        ${
          earlierN
            ? `<button type="button" class="pl-day-opt" data-act="open-earlier-review"><span class="pl-opt-l"><strong>Earlier plans</strong><span>Before today</span></span><span class="pl-opt-r tabular">${earlierN} to review</span></button>`
            : ''
        }
        ${opts.join('')}
      </div>
      <div class="pl-field">
        <label for="pl-date-other">Another date</label>
        <input type="date" id="pl-date-other" class="pl-input" min="${model.tIso}">
      </div>
    `;
    plOpenSheet('date_picker', 'Choose a date', body, { focus: '.pl-day-opt[aria-pressed="true"]' });
  }

  function plOpenEarlierReview(preset = '') {
    const model = plModel();
    const list = plEarlierSorted(model.buckets.earlier);
    if (!list.length) {
      showToast('No earlier plans to review');
      return;
    }
    state.plReview = { sel: {}, dest: model.tIso, slot: 'keep' };
    if (preset === 'top3') list.slice(0, 3).forEach((r) => (state.plReview.sel[r.id] = true));
    const dates = list.map((r) => itemIsoDate(r)).filter(Boolean).sort();
    const destOpts = [];
    for (let i = 0; i < 7; i++) {
      const iso = shiftIsoDate(model.tIso, i);
      destOpts.push(`<option value="${iso}">${esc(plDayLabel(iso))}${i < 2 ? `, ${esc(plShortDate(iso))}` : ''}</option>`);
    }
    destOpts.push('<option value="someday">Someday, no date</option>');
    const body = `
      <div class="pl-quick">
        <button type="button" class="pl-chip" data-act="review-select-top3">${plIcon('top', 'sm')}Select top 3</button>
        <button type="button" class="pl-chip" data-act="review-clear">Clear</button>
        <button type="button" class="pl-chip" data-act="preview-park-stale">${plIcon('park', 'sm')}Park older than 7 days</button>
      </div>
      <div class="pl-pick-list" role="group" aria-label="Earlier plans, most urgent first">
        ${plGroupSeries(list)
          .map((g) => {
            const pick = (r) => `
          <label class="pl-pick" data-pick-id="${esc(r.id)}">
            <input type="checkbox" data-pick-input="${esc(r.id)}"${state.plReview.sel[r.id] ? ' checked' : ''}>
            <span class="pl-pick-body"><span class="pl-row-title">${esc(r.title)}</span>${plMetaHtml(r, model.now, { showDate: true })}</span>
          </label>
        `;
            if (g.items.length < 2) return pick(g.r);
            // One current occurrence leads; every occurrence keeps its own ID, date and checkbox.
            const latest = [...g.items].sort((a, b) => String(itemIsoDate(b) || '').localeCompare(String(itemIsoDate(a) || '')))[0];
            const others = g.items.filter((x) => x !== latest);
            const open = Boolean(state.plSeriesOpen && state.plSeriesOpen[g.key]);
            const dates = g.items.map((x) => plDayMonth(itemIsoDate(x))).filter(Boolean).join(', ');
            return `
          <div class="pl-series" data-series="${esc(g.key)}">
            <div class="pl-series-head"><span class="tabular">${g.items.length} occurrences · ${esc(dates)}</span><button type="button" class="pl-link-btn" data-act="series-toggle" data-series="${esc(g.key)}" aria-expanded="${open}">${open ? 'Show one' : `Show all ${g.items.length}`}</button></div>
            ${pick(latest)}
            <div class="pl-series-more"${open ? '' : ' hidden'}>${others.map(pick).join('')}</div>
          </div>
        `;
          })
          .join('')}
      </div>
      <div class="pl-sheet-foot">
        <p class="pl-summary" id="pl-review-summary" aria-live="polite"></p>
        <div class="pl-foot-row">
          <label class="sr-only" for="pl-review-dest">Move selected plans to</label>
          <select id="pl-review-dest" class="pl-input">${destOpts.join('')}</select>
          <label class="sr-only" for="pl-review-slot">Prayer window</label>
          <select id="pl-review-slot" class="pl-input">
            <option value="keep">Keep their window</option>
            <option value="morning">Morning</option>
            <option value="afternoon">Afternoon</option>
            <option value="evening">Evening</option>
          </select>
        </div>
        <button type="button" class="pl-btn primary block" id="pl-review-apply" data-act="apply-earlier-review" disabled>Bring forward</button>
      </div>
    `;
    plOpenSheet('earlier_review', `<span class="tabular">${list.length}</span> earlier plan${list.length === 1 ? '' : 's'}`, body, {
      sub: `From ${esc(plDayMonth(dates[0]))} to ${esc(plDayMonth(dates[dates.length - 1]))}. Most urgent first. Nothing moves until you apply.`,
      focus: preset === 'top3' ? '#pl-review-apply' : '[data-pick-input]'
    });
    plUpdateReviewSummary();
  }

  function plUpdateReviewSummary() {
    const r = state.plReview;
    const sumEl = document.getElementById('pl-review-summary');
    const btn = document.getElementById('pl-review-apply');
    if (!r || !sumEl || !btn) return;
    const model = plModel();
    const items = Object.keys(r.sel)
      .filter((k) => r.sel[k])
      .map((id) => state.reminders.find((x) => x.id === id))
      .filter(Boolean);
    const n = items.length;
    const mins = items.reduce((s, it) => s + Number(it.estMin || 20), 0);
    const alarms = items.filter((it) => it.hasAlarm && Number(it.dueAt) > 0).length;
    if (!n) {
      const free = r.dest === 'someday' ? 0 : Math.max(0, PL_BUDGET_MIN - plLoadOn(r.dest, model));
      sumEl.innerHTML =
        r.dest === 'someday'
          ? 'Select plans to move to Someday.'
          : `Select plans to bring forward. ${esc(plDayLabel(r.dest))} has <strong class="tabular">${esc(plDur(free))}</strong> free.`;
      btn.disabled = true;
      btn.textContent = 'Bring forward';
      return;
    }
    if (r.dest === 'someday') {
      sumEl.innerHTML = `<strong class="tabular">${n} selected · ${esc(plDur(mins))}.</strong> They move to Someday with no date.${alarms ? ` ${alarms} lose their alert time.` : ''}`;
      btn.textContent = `Move ${n} to Someday`;
    } else {
      const after = plLoadOn(r.dest, model) + mins;
      const over = after - PL_BUDGET_MIN;
      sumEl.innerHTML = `<strong class="tabular">${n} selected · ${esc(plDur(mins))}.</strong> ${esc(plDayLabel(r.dest))} becomes <span class="tabular">${esc(plDur(after))}</span> of 4h, ${
        over > 0 ? `<span class="pl-warn tabular">over by ${esc(plDur(over))}</span>` : `<span class="tabular">${esc(plDur(PL_BUDGET_MIN - after))}</span> free`
      }.${alarms ? ` ${alarms} keep their alert time on the new date.` : ''}`;
      btn.textContent = `Bring ${n} to ${plDayWord(r.dest)}`;
    }
    btn.disabled = false;
  }

  function plApplyEarlierReview() {
    const r = state.plReview;
    if (!r) return;
    const items = Object.keys(r.sel)
      .filter((k) => r.sel[k])
      .map((id) => state.reminders.find((x) => x.id === id))
      .filter(Boolean);
    if (!items.length) return;
    if (plGuardReview(items.map((x) => x.id))) return;
    const dest = r.dest === 'someday' ? '' : r.dest;
    plRecordUndo(items, `Move ${items.length} plan${items.length === 1 ? '' : 's'}`);
    for (const it of items) {
      const fromIso = itemIsoDate(it);
      plMoveItem(it, dest, r.slot === 'keep' ? '' : r.slot);
      if (dest) plRoutineDeferred(it, fromIso, dest);
    }
    closeActiveSheet({ restoreFocus: false });
    state.planningMode = 'day';
    const where = dest ? plDayWord(dest) : 'Someday';
    plAfterMoves(items, `Moved ${items.length} plan${items.length === 1 ? '' : 's'} to ${where}`, dest === todayIso() ? items[0].id : '');
  }

  function plOpenParkStalePreview() {
    const model = plModel();
    const cutoff = shiftIsoDate(model.tIso, -7);
    const stale = plEarlierSorted(model.buckets.earlier).filter((r) => {
      const iso = itemIsoDate(r);
      return iso && iso <= cutoff;
    });
    const changes = [];
    const kept = [];
    for (const r of stale) {
      if (r.hasAlarm && Number(r.dueAt) > 0) kept.push({ r, reason: `has a ${plClock(r.dueAt)} alert` });
      else if (isHoldOrTimerRecord(r)) kept.push({ r, reason: 'hold or timer' });
      else if (r.priority === 'p1') kept.push({ r, reason: 'critical priority' });
      else if (r.priority === 'p2') kept.push({ r, reason: 'high priority' });
      else if (r.isFocusOutcome) kept.push({ r, reason: 'pinned focus' });
      else if (r.isDelegated) kept.push({ r, reason: `assigned to ${r.assigneeName || 'staff'}` });
      else changes.push({ id: r.id, title: r.title, from: plShortDate(itemIsoDate(r)), to: 'Someday', date: '', slot: '' });
    }
    if (!changes.length) {
      showToast(stale.length ? 'Older plans have alerts, holds or owners; nothing to park' : 'No earlier plans older than 7 days');
      return;
    }
    state.plPreview = { kind: 'park', label: `Park ${changes.length}`, done: `Parked ${changes.length} plan${changes.length === 1 ? '' : 's'} under Someday`, changes };
    plOpenBulkPreview(
      `Park ${changes.length} older plan${changes.length === 1 ? '' : 's'}`,
      `Plans dated ${esc(plDayMonth(cutoff))} or earlier move to Someday with no date. Details stay; open Week to find them.`,
      kept,
      `Park ${changes.length}`
    );
  }

  function plSmartBalancePlan(model) {
    const tIso = model.tIso;
    const now = model.now;
    const keepReason = (r) => {
      if (isReadyNowItem(r, now)) return 'ready to verify';
      if (isHoldOrTimerRecord(r)) return 'hold or timer';
      if (r.priority === 'p1') return 'critical priority';
      if (r.priority === 'p2') return 'high priority';
      if (r.isFocusOutcome) return 'pinned focus';
      if (r.hasAlarm && Number(r.dueAt) > 0) return `fixed time ${plClock(r.dueAt)}`;
      if (r.isDelegated) return `assigned to ${r.assigneeName || 'staff'}`;
      return '';
    };
    const kept = [];
    const movable = [];
    for (const r of model.buckets.today) {
      const why = keepReason(r);
      if (why) kept.push({ r, reason: why });
      else movable.push(r);
    }
    const changes = new Map();
    let total = model.plannedToday;
    const dayLoads = {};
    const loadOf = (iso) => (dayLoads[iso] === undefined ? (dayLoads[iso] = plLoadOn(iso, model)) : dayLoads[iso]);
    const order = [...movable].sort(
      (a, b) => Number(b.estMin || 20) - Number(a.estMin || 20) || Number(b.createdAt || 0) - Number(a.createdAt || 0)
    );
    for (const r of order) {
      if (total <= PL_BUDGET_MIN) break;
      const est = Number(r.estMin || 20);
      let target = '';
      for (let i = 1; i <= 6 && !target; i++) {
        const iso = shiftIsoDate(tIso, i);
        if (loadOf(iso) + est <= PL_BUDGET_MIN) target = iso;
      }
      if (!target) target = shiftIsoDate(tIso, 1);
      dayLoads[target] = loadOf(target) + est;
      total -= est;
      changes.set(r.id, { id: r.id, title: r.title, from: 'Today', to: plDayLabel(target), date: target, slot: '' });
    }
    const p = computeShiaPrayerTimesForDate(tIso);
    const cur = plCurrentSlot(now, tIso);
    const remain = {
      morning: Math.max(0, Math.round((p.dhuhr.epochMs - Math.max(now, p.fajr.epochMs)) / 60000)),
      afternoon: Math.max(0, Math.round((p.maghrib.epochMs - Math.max(now, p.dhuhr.epochMs)) / 60000)),
      evening: Infinity
    };
    const stay = movable.filter((r) => !changes.has(r.id));
    const slotOf = (r) => changes.get(r.id)?.slot || plSlotOf(r);
    for (const r of stay) {
      const s = plSlotOf(r);
      if (PL_SLOTS.indexOf(s) < PL_SLOTS.indexOf(cur)) {
        changes.set(r.id, { id: r.id, title: r.title, from: PL_SLOT_NAMES[s], to: PL_SLOT_NAMES[cur], date: null, slot: cur });
      } else if (!PL_SLOTS.includes(r.daySlot)) {
        changes.set(r.id, { id: r.id, title: r.title, from: 'No window', to: PL_SLOT_NAMES[s], date: null, slot: s });
      }
    }
    const stayingToday = model.buckets.today.filter((r) => !(changes.get(r.id)?.date));
    for (let i = PL_SLOTS.indexOf(cur); i < 2; i++) {
      const s = PL_SLOTS[i];
      const next = PL_SLOTS[i + 1];
      let load = stayingToday.filter((r) => slotOf(r) === s).reduce((t, r) => t + Number(r.estMin || 20), 0);
      if (load <= remain[s]) continue;
      const cands = stay
        .filter((r) => slotOf(r) === s && !(changes.get(r.id)?.date))
        .sort((a, b) => Number(b.estMin || 20) - Number(a.estMin || 20));
      for (const r of cands) {
        if (load <= remain[s]) break;
        const prev = changes.get(r.id);
        changes.set(r.id, { id: r.id, title: r.title, from: prev ? prev.from : PL_SLOT_NAMES[s], to: PL_SLOT_NAMES[next], date: null, slot: next });
        load -= Number(r.estMin || 20);
      }
    }
    return { changes: [...changes.values()].filter((c) => c.from !== c.to), kept, before: model.plannedToday, after: total, dayLoads };
  }

  function plOpenSmartBalancePreview() {
    const model = plModel();
    if (!model.buckets.today.length) {
      plOpenSheet(
        'bulk_preview',
        'Smart balance',
        `<p class="pl-sheet-p">Nothing is planned today, so there is nothing to balance.</p>${plFitPillsHtml(model, 'balance')}${
          model.buckets.earlier.length
            ? '<div class="pl-sheet-foot"><button type="button" class="pl-btn secondary block" data-act="open-earlier-review">Review earlier plans</button></div>'
            : ''
        }`,
        { sub: 'Spreads today across the Fajr, Dohor and Maghrib windows and moves overflow to the next day with room.' }
      );
      return;
    }
    const plan = plSmartBalancePlan(model);
    if (!plan.changes.length) {
      plOpenSheet('bulk_preview', 'Smart balance', '<p class="pl-sheet-p">Today fits your 4h budget and its prayer windows. Nothing needs to change.</p>', {
        sub: `${plDur(model.plannedToday)} planned of 4h.`
      });
      return;
    }
    const days = Object.entries(plan.dayLoads)
      .filter(([iso]) => plan.changes.some((c) => c.date === iso))
      .map(([iso, m]) => `${plDayLabel(iso)} becomes ${plDur(m)}${m > PL_BUDGET_MIN ? ' (over 4h)' : ''}`);
    state.plPreview = {
      kind: 'balance',
      label: 'Smart balance',
      done: `Balanced today: ${plan.changes.length} change${plan.changes.length === 1 ? '' : 's'}`,
      changes: plan.changes,
      totals: `Today ${plDur(plan.before)} to ${plDur(plan.after)} of 4h.${days.length ? ` ${days.join('. ')}.` : ''}`
    };
    plOpenBulkPreview(
      'Smart balance',
      'Only unprotected plans move. High priority, pinned, timed, held and assigned plans stay where they are.',
      plan.kept,
      `Apply ${plan.changes.length} change${plan.changes.length === 1 ? '' : 's'}`
    );
  }

  function plOpenBulkPreview(title, sub, kept, applyLabel) {
    const pv = state.plPreview;
    if (!pv) return;
    const keptHtml = kept.length
      ? `
        <div class="pl-kept">
          <h3>Stays as is <span class="tabular">${kept.length}</span></h3>
          <ul>${kept
            .map((k) => `<li data-kept-id="${esc(k.r.id)}"><span>${esc(k.r.title)}</span><span class="pl-kept-why">${esc(k.reason)}</span></li>`)
            .join('')}</ul>
        </div>
      `
      : '';
    const body = `
      <div class="pl-change-list" role="list">
        ${pv.changes
          .map(
            (c) => `
          <div class="pl-change" role="listitem" data-change-id="${esc(c.id)}">
            <span class="pl-change-title">${esc(c.title)}</span>
            <span class="pl-change-to tabular">${esc(c.from)} <span class="pl-change-sep">to</span> ${esc(c.to)}</span>
          </div>
        `
          )
          .join('')}
      </div>
      ${keptHtml}
      <div class="pl-sheet-foot">
        ${pv.totals ? `<p class="pl-summary" id="pl-preview-summary">${esc(pv.totals)}</p>` : '<p class="pl-summary" id="pl-preview-summary">You can undo this right after applying.</p>'}
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button>
          <button type="button" class="pl-btn primary" data-act="apply-bulk-preview">${esc(applyLabel)}</button>
        </div>
      </div>
    `;
    plOpenSheet('bulk_preview', esc(title), body, { sub: esc(sub), focus: '[data-act="apply-bulk-preview"]' });
  }

  function plApplyBulkPreview() {
    const pv = state.plPreview;
    if (!pv || !pv.changes.length) return;
    const items = pv.changes.map((c) => state.reminders.find((r) => r.id === c.id)).filter(Boolean);
    if (plGuardReview(items.map((x) => x.id))) return;
    plRecordUndo(items, pv.label);
    for (const c of pv.changes) {
      const it = state.reminders.find((r) => r.id === c.id);
      if (it) plMoveItem(it, c.date === null ? null : c.date, c.slot || '');
    }
    if (pv.kind === 'routine-park' && pv.ruleKey && window.PlannerAutomation) {
      const s = plRoutinesState();
      if (s && typeof window.PlannerAutomation.clearDeferrals === 'function') {
        plRoutinesSave(window.PlannerAutomation.clearDeferrals(s, pv.ruleKey, Date.now()));
      }
      state.rtSuggestions = (state.rtSuggestions || []).filter((x) => x.key !== pv.ruleKey);
    }
    closeActiveSheet({ restoreFocus: false });
    plAfterMoves(items, pv.done);
  }

  function plOpenMoveSheet(id) {
    const item = state.reminders.find((r) => r.id === id);
    if (!item) return;
    const model = plModel();
    const cur = itemIsoDate(item);
    state.plMove = { id, date: cur && cur >= model.tIso ? cur : model.tIso, slot: plSlotOf(item) };
    const est = Number(item.estMin || 20);
    // Where can this go? Feasible prayer windows per day with the minutes left after it (js/planning/focus.js).
    // When the search is too large the picker still works; it just says the check was not complete.
    const fit = plMoveFit(item, model);
    state.plMove.fit = fit && Array.isArray(fit.slots) ? fit.slots : [];
    const fitNote = fit && fit.manual
      ? '<p class="pl-sheet-p pl-move-manual" role="status">Free time could not be checked for every window here. Choose the day and window yourself; the 4h load below still applies.</p>'
      : '';
    const opts = [];
    for (let i = 0; i < 7; i++) {
      const iso = shiftIsoDate(model.tIso, i);
      const onDay = plItemsOn(iso, model).some((r) => r.id === item.id);
      const after = plLoadOn(iso, model) + (onDay ? 0 : est);
      const over = after - PL_BUDGET_MIN;
      const daySlots = state.plMove.fit.filter((s) => s.date === iso);
      const best = daySlots.sort((a, b) => b.remainingMin - a.remainingMin)[0];
      const room = !fit || fit.manual || !Array.isArray(fit.slots)
        ? ''
        : best
          ? ` · <span class="pl-move-fits">${esc(PL_SLOT_NAMES[best.slot] || 'Free')} ${esc(plDur(best.remainingMin))} free</span>`
          : fit.reason === 'no-fit' || fit.ok
            ? ' · <span class="pl-warn">No window fits</span>'
            : '';
      opts.push(`
        <button type="button" class="pl-day-opt${best ? ' is-fit' : ''}" data-act="move-pick-date" data-move-date="${iso}" aria-pressed="${state.plMove.date === iso}">
          <span class="pl-opt-l"><strong>${esc(plDayLabel(iso))}</strong>${i < 2 ? `<span>${esc(plShortDate(iso))}</span>` : ''}</span>
          <span class="pl-opt-r tabular">${over > 0 ? `<span class="pl-warn">Over by ${esc(plDur(over))}</span>` : `${esc(plDur(after))} of 4h`}${room}</span>
        </button>
      `);
    }
    opts.push(`
      <button type="button" class="pl-day-opt" data-act="move-pick-date" data-move-date="someday" aria-pressed="false">
        <span class="pl-opt-l"><strong>Someday</strong><span>No date</span></span>
        <span class="pl-opt-r">Park</span>
      </button>
    `);
    const body = `
      ${fitNote}
      <div class="pl-opt-list" role="group" aria-label="Date">${opts.join('')}</div>
      <div class="pl-field">
        <label for="pl-move-other">Another date</label>
        <input type="date" id="pl-move-other" class="pl-input" min="${model.tIso}">
      </div>
      <div class="pl-field">
        <span class="pl-field-label" id="pl-move-slot-l">Prayer window</span>
        <div class="pl-seg" role="group" aria-labelledby="pl-move-slot-l">
          ${PL_SLOTS.map(
            (s) => `<button type="button" data-act="move-pick-slot" data-move-slot="${s}" aria-pressed="${state.plMove.slot === s}">${PL_SLOT_NAMES[s]}</button>`
          ).join('')}
        </div>
      </div>
      <div class="pl-sheet-foot">
        <p class="pl-summary" id="pl-move-summary" aria-live="polite"></p>
        <button type="button" class="pl-btn primary block" id="pl-move-apply" data-act="apply-move">Move</button>
      </div>
    `;
    plOpenSheet('move', 'Move plan', body, {
      sub: `${esc(item.title)} · <span class="tabular">${esc(plDur(est))}</span>`,
      focus: '.pl-day-opt[aria-pressed="true"]'
    });
    plUpdateMoveSummary();
  }

  function plUpdateMoveSummary() {
    const mv = state.plMove;
    const sumEl = document.getElementById('pl-move-summary');
    const btn = document.getElementById('pl-move-apply');
    if (!mv || !sumEl || !btn) return;
    const item = state.reminders.find((r) => r.id === mv.id);
    if (!item) return;
    document.querySelectorAll('#sheet-body [data-move-date]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-move-date') === mv.date));
    });
    document.querySelectorAll('#sheet-body [data-move-slot]').forEach((b) => {
      b.setAttribute('aria-pressed', String(b.getAttribute('data-move-slot') === mv.slot));
      b.disabled = mv.date === 'someday';
    });
    if (mv.date === 'someday') {
      sumEl.innerHTML = `Parks with no date under Someday.${item.hasAlarm && Number(item.dueAt) > 0 ? ` Its ${esc(plClock(item.dueAt))} alert is removed.` : ''}`;
      btn.textContent = 'Move to Someday';
      return;
    }
    const model = plModel();
    const onDay = plItemsOn(mv.date, model).some((r) => r.id === item.id);
    const after = plLoadOn(mv.date, model) + (onDay ? 0 : Number(item.estMin || 20));
    const over = after - PL_BUDGET_MIN;
    const slotFree = (mv.fit || []).filter((s) => s.date === mv.date);
    const here = slotFree.find((s) => s.slot === mv.slot);
    const windows = slotFree.length
      ? ` Free after it: ${slotFree.map((s) => `${PL_SLOT_NAMES[s.slot] || 'Day'} ${plDur(s.remainingMin)}`).join(', ')}.${here ? '' : ` ${PL_SLOT_NAMES[mv.slot]} has no room for it.`}`
      : '';
    sumEl.innerHTML = `${esc(plDayLabel(mv.date))}, ${esc(PL_SLOT_NAMES[mv.slot].toLowerCase())}. ${esc(plDayLabel(mv.date))} becomes <span class="tabular">${esc(plDur(after))}</span> of 4h${
      over > 0 ? `, <span class="pl-warn tabular">over by ${esc(plDur(over))}</span>` : ''
    }.${esc(windows)}${item.hasAlarm && Number(item.dueAt) > 0 ? ` Its ${esc(plClock(item.dueAt))} alert moves with it.` : ''}`;
    btn.textContent = over > 0 ? 'Move anyway' : 'Move';
  }

  function plApplyMove() {
    const mv = state.plMove;
    if (!mv) return;
    const item = state.reminders.find((r) => r.id === mv.id);
    if (!item) return;
    if (plGuardReview([item.id])) return;
    plRecordUndo([item], 'Move');
    const beforeSnap = { title: item.title, category: item.category, buId: item.buId, assigneeName: item.assigneeName, daySlot: item.daySlot };
    const fromIso = itemIsoDate(item);
    plMoveItem(item, mv.date === 'someday' ? '' : mv.date, mv.date === 'someday' ? '' : mv.slot);
    recordRoutingCorrection(beforeSnap, item);
    if (mv.date !== 'someday') plRoutineDeferred(item, fromIso, mv.date); // an explicit deferral for the park routine
    closeActiveSheet({ restoreFocus: false });
    const where = mv.date === 'someday' ? 'Someday' : `${plDayWord(mv.date)}, ${PL_SLOT_NAMES[mv.slot].toLowerCase()}`;
    plAfterMoves([item], `Moved to ${where}`, item.id);
  }

  // What a ready item needs from the owner, in words: a staff report, a money transfer or another hold.
  function plEvidenceLabel(item) {
    if (item && item.delegationStatus === 'done') return 'Review report';
    if (item && (Number(item.amount) > 0 || item.kind === 'payment' || item.category === 'payments')) return 'Check transfer';
    return 'Check hold';
  }

  function plOpenVerifySheet(id, opts = {}) {
    const item = state.reminders.find((r) => r.id === id);
    if (!item) return;
    const now = Date.now();
    const rows = [];
    rows.push(['Unit', plUnitLabel(item)]);
    if (Number(item.amount) > 0) rows.push(['Amount', `$${fmtInt(item.amount)}`]);
    const t = Number(item.matureAt || item.dueAt || 0);
    if (t) rows.push([item.delegationStatus === 'done' ? 'Due' : 'Hold matured', `${plDayLabel(epochToIsoLocal(t))} ${plClock(t)}`]);
    if (item.assigneeName) rows.push(['Owner', `@${item.assigneeName}`]);
    if (item.delegationStatus === 'done') rows.push(['Staff status', 'Reported done, waiting for your verification']);
    const steps = Array.isArray(item.checklist) ? item.checklist : [];
    if (steps.length) rows.push(['Checklist', `${steps.filter((s) => s.done).length} of ${steps.length} done`]);
    // A staff report and a matured transfer are different checks; neither is ever approved by a timer or a report.
    const isReport = item.delegationStatus === 'done';
    const isTransfer = plEvidenceLabel(item) === 'Check transfer';
    // The exact evidence on screen is what Verify approves: a later report or edit needs a fresh look.
    state.plVerify = { id: item.id, rev: plRecRev(item) };
    const reportAt = Number(item.staffUpdatedAt) || Date.parse(item.staffUpdatedAt || '') || 0;
    // Stale: the report predates the owner's last change to this assignment, or is several days old.
    const stale = isReport && reportAt > 0 && (Number(item.ownerStatusAt || 0) > reportAt || now - reportAt > 3 * 86400000);
    if (isReport && reportAt) rows.push(['Reported', `${dlRelTime(reportAt, now)}${item.assigneeName ? ` by ${item.assigneeName}` : ''}`]);
    const kindTitle = isReport ? 'Review report' : isTransfer ? 'Check transfer' : 'Check hold';
    const body = `
      ${opts.changed ? '<p class="pl-fit-note pl-verify-changed" role="status">This changed while it was open and was not verified. Review the updated evidence below, then verify again.</p>' : ''}
      <dl class="pl-evidence">
        ${rows.map(([k, v]) => `<div><dt>${esc(k)}</dt><dd class="tabular">${esc(v)}</dd></div>`).join('')}
      </dl>
      ${stale ? `<p class="pl-warn pl-verify-stale" role="status">This report is from ${esc(plShortDate(epochToIsoLocal(reportAt)))}${Number(item.ownerStatusAt || 0) > reportAt ? `, before your last update on ${esc(plShortDate(epochToIsoLocal(item.ownerStatusAt)))}` : ''}. Check it still covers what you asked before verifying.</p>` : ''}
      ${item.staffNote ? `<div class="pl-note"><span class="pl-field-label">Staff note</span><p>${esc(item.staffNote)}</p></div>` : isReport ? '<p class="pl-quiet">No note came with this report.</p>' : ''}
      ${item.notes ? `<div class="pl-note"><span class="pl-field-label">Notes</span><p>${esc(item.notes)}</p></div>` : ''}
      <p class="pl-sheet-p">${isTransfer ? 'Check the amount and the receipt in your bank or app first. ' : isReport ? 'Check the work itself, not only the report. ' : ''}Verifying records this as complete by you. Nothing is sent to anyone.</p>
      <div class="pl-sheet-foot">
        <button type="button" class="pl-btn primary block" data-act="verify-complete" data-id="${esc(item.id)}">${plIcon('check')}<span>Verify and complete</span></button>
        <div class="pl-foot-row">
          ${
            isReport
              ? item.assigneeName
                ? `<button type="button" class="pl-btn secondary" data-act="dl-nudge" data-id="${esc(item.id)}">Ask ${esc(item.assigneeName)} to clarify</button>`
                : ''
              : `<button type="button" class="pl-btn secondary" data-act="snooze-1d" data-id="${esc(item.id)}">Wait 24h</button><button type="button" class="pl-btn secondary" data-act="snooze-3d" data-id="${esc(item.id)}">Wait 3 days</button>`
          }
          <button type="button" class="pl-btn ghost" data-act="open-workbench" data-id="${esc(item.id)}">Details</button>
          <button type="button" class="pl-btn ghost" data-act="sheet-cancel">Not yet</button>
        </div>
      </div>
    `;
    plOpenSheet('verify', `<span class="pl-verify-kind">${kindTitle}</span> ${esc(item.title)}`, body, {
      sub: isReadyNowItem(item, now)
        ? `Ready to verify · ${esc(isHoldOrTimerRecord(item) && item.delegationStatus !== 'done' ? `waited until ${plClock(t || now)}` : `${item.assigneeName || 'Staff'} reported done`)}`
        : isDelegatedItem(item) && item.assigneeName
          ? `Not reported done yet · ${esc(dlStage(item, now).label)}. Verify only if you checked it yourself.`
          : `Still waiting until ${esc(plUnlockText(t || now))}. Verify only if you checked it yourself.`,
      focus: '[data-act="verify-complete"]'
    });
  }

  /* ---------- Overdue reminder review (the exact set behind the Planning badge) ---------- */
  // Each reminder is resolved on its own: Done, remind tomorrow at the same time, dismiss the reminder and keep
  // the plan, or Move. Nothing here clears the whole set, and no plan date changes unless Move is chosen.
  function plAlarmReviewBodyHtml(model, snap) {
    const list = plOverdueSet(model, snap);
    const undo = state.lastBulkTriageUndo && state.lastBulkTriageUndo.alarmReview
      ? `<div class="pl-alarm-status" role="status"><span>${esc(state.lastBulkTriageUndo.done || 'Changed')}</span><button type="button" class="pl-btn secondary sm" data-act="undo-bulk-triage">${plIcon('undo', 'sm')}<span>Undo</span></button></div>`
      : '';
    if (!list.length) {
      return `
        ${undo}
        <p class="pl-sheet-p">No reminders are overdue. Plans kept their dates.</p>
        <div class="pl-sheet-foot"><button type="button" class="pl-btn secondary block" data-act="sheet-cancel">Close</button></div>
      `;
    }
    const rows = list
      .map((r) => {
        const id = esc(r.id);
        const title = esc(r.title);
        const due = Number(r.dueAt || 0);
        const dueIso = epochToIsoLocal(due);
        const delegated = isDelegatedItem(r) && Boolean(r.assigneeName);
        const iso = itemIsoDate(r) || '';
        const tomorrow = plClock(plTomorrowSameTime(due, model.now));
        return `
          <li class="pl-alarm" data-alarm-id="${id}">
            <div class="pl-alarm-copy">
              <span class="pl-alarm-title">${title}</span>
              <span class="pl-alarm-meta tabular"><span class="pl-meta-time is-due">Due ${esc(dueIso === model.tIso ? 'today' : plShortDate(dueIso))} ${esc(plClock(due))}</span><span>${esc(plPlanWhere(r, model))}</span>${delegated ? `<span class="pl-meta-person">@${esc(r.assigneeName)}</span>` : ''}</span>
            </div>
            <div class="pl-alarm-acts">
              ${delegated || iso > model.tIso ? '' : `<button type="button" class="pl-btn secondary sm" data-act="alarm-done" data-id="${id}" aria-label="Done: ${title}">Done</button>`}
              <button type="button" class="pl-btn secondary sm" data-act="alarm-snooze" data-id="${id}" aria-label="Remind me tomorrow at ${esc(tomorrow)}: ${title}">Tomorrow <span class="tabular">${esc(tomorrow)}</span></button>
              <button type="button" class="pl-btn ghost sm" data-act="alarm-drop" data-id="${id}" aria-label="Dismiss the reminder and keep the plan: ${title}">Dismiss reminder</button>
              <button type="button" class="pl-btn ghost sm" data-act="open-move" data-id="${id}" aria-label="Move ${title} to another date">Move</button>
            </div>
          </li>
        `;
      })
      .join('');
    return `
      ${undo}
      <p class="pl-sheet-p">Each reminder's time has passed. Plans keep their dates unless you move one.</p>
      <ul class="pl-alarm-list" aria-label="${esc(plOverdueLabel(list.length))}">${rows}</ul>
      <div class="pl-sheet-foot"><button type="button" class="pl-btn secondary block" data-act="sheet-cancel">Close</button></div>
    `;
  }

  function plRenderAlarmReview(focusAfterId = '') {
    const model = plModel();
    const snap = plSnapshot(model);
    const list = plOverdueSet(model, snap);
    const parts = plOverdueParts(list, model);
    const heading = document.getElementById('sheet-heading');
    if (heading) heading.textContent = list.length ? plOverdueLabel(list.length) : 'Overdue reminders';
    const sub = document.querySelector('#sheet-title-wrap .pl-sheet-sub');
    if (sub) sub.textContent = parts.join(' · ') || 'All resolved';
    const body = document.getElementById('sheet-body');
    if (!body) return;
    body.innerHTML = plAlarmReviewBodyHtml(model, snap);
    // Keep the keyboard on the list: the reminder after the one just handled, else Undo, else Close.
    const ids = list.map((r) => r.id);
    let target = null;
    if (focusAfterId) {
      const nextId = ids.find((x) => x === focusAfterId) || ids[0];
      if (nextId) target = body.querySelector(`[data-alarm-id="${CSS.escape(nextId)}"] button`);
    }
    target = target || body.querySelector('.pl-alarm-status [data-act="undo-bulk-triage"]') || body.querySelector('[data-act="sheet-cancel"]');
    target?.focus({ preventScroll: true });
  }

  function plOpenAlarmReview() {
    const model = plModel();
    const snap = plSnapshot(model);
    const list = plOverdueSet(model, snap);
    updateDockBadges(); // the badge always matches the set being opened
    plOpenSheet('alarms', esc(list.length ? plOverdueLabel(list.length) : 'Overdue reminders'), plAlarmReviewBodyHtml(model, snap), {
      sub: esc(plOverdueParts(list, model).join(' · ') || 'All resolved'),
      focus: '.pl-alarm button, [data-act="sheet-cancel"]'
    });
  }

  function plAlarmAct(act, id) {
    if (plGuardReview([id])) return;
    const inSheet = state.openSheetKind === 'pl_alarms';
    const now = Date.now();
    const model = plModel(now);
    const ids = plOverdueSet(model, plSnapshot(model)).map((r) => r.id);
    const item = state.reminders.find((r) => r.id === id && !r.deleted);
    // Stale guard: act only on a reminder that is still in the live overdue set (another device, an earlier
    // tap or the clock may have resolved it). Otherwise refresh the list and change nothing.
    if (!item || item.completed || !ids.includes(id)) {
      if (inSheet) plRenderAlarmReview(ids[0] || '');
      else renderPlanningView();
      updateDockBadges();
      plAnnounce('That reminder was already resolved. Nothing changed.');
      return;
    }
    const after = ids[ids.indexOf(id) + 1] || ids[ids.indexOf(id) - 1] || '';
    markNotificationsChecked((n) => n && n.taskId === id);
    let label;
    if (act === 'alarm-done') {
      // Holds, staff reports and delegated work complete only through Verify, never from a reminder.
      if (isHoldOrTimerRecord(item) || isReadyNowItem(item, now) || item.delegationStatus === 'done' || (isDelegatedItem(item) && item.assigneeName)) return;
      plToggleDone(item);
      label = `Done: ${item.title}`;
    } else {
      plRecordUndo([item], act === 'alarm-snooze' ? 'Remind tomorrow' : 'Dismiss reminder');
      // Legacy alarm-only plans take their date from the reminder time. Pin that date first so changing or
      // removing the reminder never moves the plan. Undo restores planDate, hasAlarm and dueAt together.
      if (!/^\d{4}-\d{2}-\d{2}$/.test(String(item.planDate || ''))) {
        const keep = itemIsoDate(item);
        if (keep) item.planDate = keep;
      }
      if (act === 'alarm-snooze') {
        item.dueAt = plTomorrowSameTime(item.dueAt, Date.now());
        label = `Reminder moved to tomorrow ${plClock(item.dueAt)}. ${item.title} keeps its date.`;
      } else {
        item.hasAlarm = false;
        item.dueAt = 0;
        label = `Reminder dismissed. ${item.title} keeps its date.`;
      }
      item.updatedAt = Date.now();
      plStampUndo([item]);
      saveLocalState();
      renderAll();
      plRearmTimer(item);
      syncAll().catch(() => {});
      if (!inSheet) showToast(label, { undo: true });
    }
    if (state.lastBulkTriageUndo) {
      state.lastBulkTriageUndo.alarmReview = true;
      state.lastBulkTriageUndo.done = label;
    }
    if (inSheet) plRenderAlarmReview(after);
    else document.querySelector('#view-planning [data-act="open-alarm-review"], #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
    // Spoken once: by the review's status line (role=status) or by the toast stack (aria-live).
  }

  // Spoken confirmation for changes whose visual feedback may be skipped (reduced motion, a sheet on top).
  function plAnnounce(text) {
    let live = document.getElementById('pl-live-announce');
    if (!live) {
      live = document.createElement('div');
      live.id = 'pl-live-announce';
      live.className = 'sr-only';
      live.setAttribute('aria-live', 'polite');
      document.body.appendChild(live);
    }
    live.textContent = '';
    setTimeout(() => { live.textContent = String(text || ''); }, 30);
  }

  // Planning-specific actions. Returns true when handled.
  function plHandleAct(act, btn) {
    const id = btn.getAttribute('data-id') || '';
    switch (act) {
      case 'ready-expand':
      case 'ready-collapse': {
        state.plReadyExpanded = act === 'ready-expand';
        renderPlanningView();
        const sec = document.getElementById('pl-ready');
        const rowsEl = sec ? sec.querySelectorAll('.pl-row-main') : [];
        const target = act === 'ready-expand' ? rowsEl[2] : sec?.querySelector('.pl-ready-more');
        (target || sec?.querySelector('.pl-ready-more'))?.focus({ preventScroll: act !== 'ready-expand' });
        return true;
      }
      case 'open-date-picker':
        plOpenDatePicker();
        return true;
      case 'go-today':
        state.selectedPlanDate = '';
        state.plWeekOffset = 0;
        if (state.planningMode !== 'week') state.planningMode = 'day';
        renderLiveAdvisorDrawer();
        renderPlanningView();
        document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        return true;
      case 'open-plan-tools':
        if (plMenuOpener === btn) plCloseMenu(true);
        else plOpenMenu(btn, 'Plan tools', plToolsMenuHtml());
        return true;
      case 'open-row-menu': {
        const item = state.reminders.find((r) => r.id === id);
        if (!item) return true;
        if (plMenuOpener === btn) plCloseMenu(true);
        else plOpenMenu(btn, item.title, plRowMenuHtml(item));
        return true;
      }
      case 'open-earlier-review':
        closeActiveSheet({ restoreFocus: false, keepOpener: true });
        plOpenEarlierReview();
        return true;
      case 'preview-pull-top3':
        plOpenEarlierReview('top3');
        return true;
      case 'defer-earlier':
        state.earlierDeferredVisit = true;
        renderPlanningView();
        document.querySelector('#pl-earlier [data-act="open-earlier-review"]')?.focus({ preventScroll: true });
        return true;
      case 'review-select-top3':
      case 'review-clear': {
        if (!state.plReview) return true;
        const top = act === 'review-select-top3' ? plEarlierSorted(plModel().buckets.earlier).slice(0, 3).map((r) => r.id) : [];
        state.plReview.sel = {};
        for (const k of top) state.plReview.sel[k] = true;
        document.querySelectorAll('#sheet-body [data-pick-input]').forEach((inp) => {
          inp.checked = Boolean(state.plReview.sel[inp.getAttribute('data-pick-input')]);
        });
        plUpdateReviewSummary();
        return true;
      }
      case 'apply-earlier-review':
        plApplyEarlierReview();
        return true;
      case 'preview-park-stale':
        closeActiveSheet({ restoreFocus: false, keepOpener: true });
        plOpenParkStalePreview();
        return true;
      case 'preview-smart-balance':
        plOpenSmartBalancePreview();
        return true;
      case 'apply-bulk-preview':
        plApplyBulkPreview();
        return true;
      case 'open-move':
        plOpenMoveSheet(id);
        return true;
      case 'move-pick-date':
        if (state.plMove) {
          state.plMove.date = btn.getAttribute('data-move-date') || todayIso();
          plUpdateMoveSummary();
        }
        return true;
      case 'move-pick-slot':
        if (state.plMove) {
          state.plMove.slot = btn.getAttribute('data-move-slot') || 'morning';
          plUpdateMoveSummary();
        }
        return true;
      case 'apply-move':
        plApplyMove();
        return true;
      case 'open-verify':
        plOpenVerifySheet(id);
        return true;
      case 'verify-complete': {
        const item = state.reminders.find((r) => r.id === id);
        if (!item) return true;
        // Approve only the evidence that was shown. A report, note or edit that arrived after the sheet opened
        // re-renders the review and needs a new, explicit confirmation.
        if (!state.plVerify || state.plVerify.id !== id || state.plVerify.rev !== plRecRev(item)) {
          plOpenVerifySheet(id, { changed: true });
          plAnnounce('This changed while it was open. Review the update, then verify again.');
          return true;
        }
        state.plVerify = null;
        closeActiveSheet({ restoreFocus: false });
        if (!item.completed) plToggleDone(item);
        document.querySelector('#view-planning [data-act="open-verify"], #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'jump-focus': {
        const el = document.querySelector(`#view-planning [data-act="open-workbench"][data-id="${CSS.escape(id)}"]`);
        if (el) {
          el.scrollIntoView({ block: 'center', behavior: plReducedMotion() ? 'auto' : 'smooth' });
          el.focus({ preventScroll: true });
          plFlashRows([id]);
        }
        return true;
      }
      case 'week-shift': {
        const delta = Number(btn.getAttribute('data-delta') || 0);
        state.plWeekOffset = delta === 0 ? 0 : Math.max(0, Number(state.plWeekOffset || 0) + delta);
        const start = shiftIsoDate(todayIso(), state.plWeekOffset * 7);
        state.selectedPlanDate = state.plWeekOffset ? start : '';
        renderPlanningView();
        document.querySelector('#view-planning .pl-week-day[aria-selected="true"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'open-week-drawer':
        state.planningMode = 'week';
        state.plWeekOffset = 0;
        state.selectedPlanDate = '';
        state.plOpenDrawer = btn.getAttribute('data-drawer') || '';
        renderPlanningView();
        setTimeout(() => {
          const dr = document.querySelector(`#view-planning .pl-drawer[data-drawer="${CSS.escape(state.plOpenDrawer)}"]`);
          dr?.scrollIntoView({ block: 'start', behavior: plReducedMotion() ? 'auto' : 'smooth' });
          dr?.querySelector('summary')?.focus({ preventScroll: true });
        }, 30);
        return true;
      case 'open-text-setup':
        openTextAutomationSheet();
        return true;
      case 'sheet-cancel':
        closeActiveSheet();
        return true;
      case 'dismiss-live':
        state.plLiveNotice = null;
        renderPlanningView();
        document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        return true;
      case 'undo-bulk-triage': {
        const fromAlarms = state.openSheetKind === 'pl_alarms';
        const undoneId = state.lastBulkTriageUndo?.items?.[0]?.id || '';
        plRestoreUndo();
        if (fromAlarms) {
          plRenderAlarmReview(undoneId);
          return true;
        }
        document.querySelector('#view-planning [data-act="open-earlier-review"], #planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'open-alarm-review':
        plOpenAlarmReview();
        return true;
      case 'tk-save-view': {
        const views = tkSavedViews();
        const name = btn.getAttribute('data-name') || 'Saved view';
        if (views.length >= 6) {
          showToast('Six saved views is the limit. Remove one first.');
          return true;
        }
        if (tkStoreViews([...views, { name, f: { ...tkFilters() }, q: String(state.tkQuery || '').trim() }])) showToast(`Saved view: ${name}`);
        renderTasksView();
        document.querySelector('#view-tasks [data-act="tk-apply-view"]:last-of-type, #tk-search')?.focus({ preventScroll: true });
        return true;
      }
      case 'tk-apply-view': {
        const v = tkSavedViews()[Number(btn.getAttribute('data-idx'))];
        if (!v) return true;
        state.tkFilters = { cat: '', unit: '', pri: '', recur: '', date: '', ...v.f };
        state.taskFilter = 'all';
        state.tkQuery = v.q || '';
        renderTasksView();
        document.querySelector(`#view-tasks [data-act="tk-apply-view"][data-idx="${CSS.escape(btn.getAttribute('data-idx') || '')}"]`)?.focus({ preventScroll: true });
        plAnnounce(`Showing ${v.name}`);
        return true;
      }
      case 'tk-del-view': {
        const views = tkSavedViews();
        const i = Number(btn.getAttribute('data-idx'));
        if (!views[i]) return true;
        const [gone] = views.splice(i, 1);
        tkStoreViews(views);
        renderTasksView();
        document.getElementById('tk-search')?.focus({ preventScroll: true });
        plAnnounce(`Removed saved view ${gone.name}`);
        return true;
      }
      case 'focus-start':
      case 'focus-resume':
        plFocusStart(id);
        return true;
      case 'focus-pause': {
        const st = plFocusState();
        if (!st || st.startedAt == null || !window.PlannerFocus) return true;
        plFocusSave(window.PlannerFocus.pause(st, Date.now()));
        renderAll();
        document.querySelector('#pl-focus [data-act="focus-resume"]')?.focus({ preventScroll: true });
        plAnnounce('Paused. Progress is kept.');
        return true;
      }
      case 'focus-switch': {
        const st = plFocusState();
        if (!window.PlannerFocus || !state.plFocusSwitch || state.plFocusSwitch.to !== id) return true;
        plFocusSave(window.PlannerFocus.switchTo(st, id, Date.now()));
        state.plFocusSwitch = null;
        state.plFocusReview = null;
        renderAll();
        document.querySelector('#pl-focus [data-act="focus-pause"]')?.focus({ preventScroll: true });
        plAnnounce(`Paused the previous plan and started ${state.reminders.find((r) => r.id === id)?.title || 'the new one'}.`);
        return true;
      }
      case 'focus-switch-cancel':
        state.plFocusSwitch = null;
        renderPlanningView();
        document.querySelector('#pl-focus [data-act="focus-pause"], #pl-focus [data-act="focus-resume"]')?.focus({ preventScroll: true });
        return true;
      case 'focus-done':
        plFocusDone(id);
        return true;
      case 'focus-extend':
        plFocusExtend(id, btn.getAttribute('data-min'));
        return true;
      case 'focus-review': {
        const model = plModel();
        const cur = plFocusCurrent(model);
        if (!cur || cur.item.id !== id) return true;
        const res = plFocusOverrun(model, cur, 0, true);
        // The reviewed total is frozen so Apply checks the same request, not one that grew while reading.
        state.plFocusReview = { id, totalMin: res.totalMin || 0, result: res, revs: plFocusRevs(cur.item, res) };
        renderPlanningView();
        document.querySelector('#pl-focus [data-act="focus-apply"], #pl-focus [data-act="focus-shorten"], #pl-focus [data-act="focus-keep"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'focus-apply':
        plFocusApply(id);
        return true;
      case 'focus-shorten':
        plFocusShorten(id);
        return true;
      case 'focus-keep': {
        const st = plFocusState();
        if (st && window.PlannerFocus) plFocusSave(window.PlannerFocus.acknowledge(st, true));
        state.plFocusReview = null;
        renderPlanningView();
        document.querySelector('#pl-focus [data-act="focus-done"]')?.focus({ preventScroll: true });
        plAnnounce('Kept as planned. Planner will not ask again for this overrun.');
        return true;
      }
      case 'focus-jump': {
        const date = btn.getAttribute('data-date') || '';
        state.plFocusJump = '';
        if (/^\d{4}-\d{2}-\d{2}$/.test(date)) {
          state.planningMode = 'day';
          state.selectedPlanDate = date;
          renderPlanningView();
          document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        }
        return true;
      }
      case 'fit-time':
      case 'fit-custom-go': {
        let min = Number(btn.getAttribute('data-min') || 0);
        if (act === 'fit-custom-go') {
          // Exactly the whole minutes typed (12 stays 12); nothing is rounded.
          const raw = String(document.getElementById('pl-fit-custom-min')?.value || '').trim();
          min = /^\d+$/.test(raw) ? Number(raw) : NaN;
          if (!(Number.isInteger(min) && min >= 1 && min <= 240)) {
            showToast('Enter whole minutes from 1 to 240');
            document.getElementById('pl-fit-custom-min')?.focus({ preventScroll: true });
            return true;
          }
          state.plFitCustomVal = min;
        }
        if (!(min > 0)) return true;
        if (btn.closest('#sheet-dialog')) closeActiveSheet({ restoreFocus: false });
        plFitPropose(min);
        renderPlanningView();
        const card = document.getElementById('pl-fit');
        card?.scrollIntoView({ block: 'nearest', behavior: plReducedMotion() ? 'auto' : 'smooth' });
        card?.querySelector('[data-act="fit-apply"], [data-act="fit-cancel"]')?.focus({ preventScroll: true });
        const p = state.plFit?.preview;
        plAnnounce(p && p.items.length ? `Proposal: ${p.items.length} plan${p.items.length === 1 ? '' : 's'}, ${p.used} of ${min} minutes. Nothing moves until you apply.` : `Nothing fits ${min} minutes.`);
        return true;
      }
      case 'fit-choose':
        state.plFitCustom = !state.plFitCustom;
        renderPlanningView();
        document.querySelector(state.plFitCustom ? '#pl-fit-custom-min' : '[data-act="fit-choose"]')?.focus({ preventScroll: true });
        return true;
      case 'fit-swap': {
        const fit = state.plFit;
        if (!fit || !window.PlannerProposal) return true;
        const outTitle = state.reminders.find((r) => r.id === id)?.title || 'that plan';
        // The whole preview goes back (with its swapTrail) so repeated Swaps cycle every replacement for this slot.
        const next = window.PlannerProposal.swap(fit.preview, id, plFitOptions(fit.allowance, fit));
        if (!next.ok) {
          if ((next.conflicts || []).some((c) => c.reason === 'no-replacement')) fit.note = `No other plan fits in place of ${outTitle}.`;
          else plFitPropose(fit.allowance, { note: `Could not swap: ${plFitConflictText(next.conflicts) || 'the plans changed'}. Here is an updated proposal.` });
        } else {
          const kept = new Set(fit.preview.items.map((r) => r.id));
          const added = next.items.find((r) => !kept.has(r.id));
          fit.preview = next;
          fit.note = added ? `Swapped ${outTitle} for ${added.title}.` : '';
        }
        renderPlanningView();
        document.querySelector('#pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
        if (state.plFit?.note) plAnnounce(state.plFit.note);
        return true;
      }
      case 'fit-apply':
        plFitApply();
        return true;
      case 'fit-cancel':
        state.plFit = null;
        plFitSetDefer(null);
        renderPlanningView();
        document.querySelector('#pl-earlier [data-act="fit-time"][data-min="30"], #pl-earlier [data-act="open-earlier-review"]')?.focus({ preventScroll: true });
        plAnnounce('Kept the day clear. Nothing changed.');
        return true;
      case 'fit-undo':
        plFitUndo();
        return true;
      case 'fit-defer': {
        const model = plModel();
        plFitSetDefer({ owner: plFitOwnerTag(), tIso: model.tIso, ids: plFitUrgentIds(model), at: Date.now() });
        // An open proposal is rebuilt so it already includes the deferred items and the next Apply works.
        if (state.plFit) plFitPropose(state.plFit.allowance, { note: 'Urgent items deferred for this planning. Their dates and alerts are unchanged.' });
        renderPlanningView();
        document.querySelector('#pl-fit [data-act="fit-apply"], [data-act="fit-time"][data-min="30"]')?.focus({ preventScroll: true });
        plAnnounce('Urgent items are deferred for this planning only. Their dates and alerts are unchanged.');
        return true;
      }
      case 'fit-est':
        if (state.plFit) {
          state.plFit.estFor = state.plFit.estFor === id ? '' : id;
          renderPlanningView();
          document.querySelector(`#pl-fit [data-fit-id="${CSS.escape(id)}"] ${state.plFit.estFor ? '[data-act="fit-set-est"]' : '[data-act="fit-est"]'}`)?.focus({ preventScroll: true });
        }
        return true;
      case 'fit-set-est':
        plFitSetEstimate(id, btn.getAttribute('data-min'));
        return true;
      case 'fit-edit-time':
        if (state.plFit) {
          state.plFit.editTime = !state.plFit.editTime;
          renderPlanningView();
          document.querySelector(state.plFit.editTime ? '#pl-fit .pl-fit-pill.is-on, #pl-fit [data-act="fit-time"]' : '#pl-fit [data-act="fit-edit-time"]')?.focus({ preventScroll: true });
        }
        return true;
      case 'fit-prefs':
        plOpenPlanPrefs();
        return true;
      case 'fit-prefs-save':
      case 'fit-prefs-clear':
        plSavePlanPrefs(act === 'fit-prefs-clear');
        return true;
      case 'fit-open':
        state.planningMode = 'day';
        state.selectedPlanDate = '';
        renderPlanningView();
        document.querySelector('#pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
        return true;
      case 'series-toggle': {
        const key = btn.getAttribute('data-series') || '';
        const wrap = btn.closest('.pl-series');
        const more = wrap?.querySelector('.pl-series-more');
        if (!more) return true;
        more.hidden = !more.hidden;
        btn.setAttribute('aria-expanded', String(!more.hidden));
        btn.textContent = more.hidden ? `Show all ${wrap.querySelectorAll('[data-pick-id]').length}` : 'Show one';
        if (!state.plSeriesOpen) state.plSeriesOpen = {};
        state.plSeriesOpen[key] = !more.hidden;
        return true;
      }
      case 'alarm-done':
      case 'alarm-snooze':
      case 'alarm-drop':
        plAlarmAct(act, id);
        return true;
      case 'pick-next':
        state.plNextPick = id;
        renderPlanningView();
        document.querySelector('#pl-next button')?.focus({ preventScroll: true });
        plAnnounce('Shown as your next plan');
        return true;
      case 'clear-next':
        state.plNextPick = '';
        renderPlanningView();
        plAnnounce('Next plan follows the usual order again');
        return true;
      default:
        return w3HandleAct(act, btn);
    }
  }

  // Desktop drag between days in Week. A move that would pass 4h opens the Move sheet to confirm.
  function plBindWeekDrag(stage) {
    if (!stage) return;
    let dragId = '';
    let dragFit = null; // the same feasibility result the Move picker and keyboard use
    const clearDrop = () => stage.querySelectorAll('.pl-week-day.is-drop').forEach((el) => el.classList.remove('is-drop', 'is-drop-over'));
    // Feasible windows on a date for the dragged plan: null when unknown (manual), [] when nothing fits.
    const fitOn = (iso) => (!dragFit || dragFit.manual || !Array.isArray(dragFit.slots) ? null : dragFit.slots.filter((s) => s.date === iso));
    stage.addEventListener('dragstart', (e) => {
      const row = e.target.closest?.('[data-drag-id]');
      if (!row) return;
      dragId = row.getAttribute('data-drag-id') || '';
      dragFit = plMoveFit(state.reminders.find((r) => r.id === dragId), plModel());
      try {
        e.dataTransfer.effectAllowed = 'move';
        e.dataTransfer.setData('text/plain', dragId);
      } catch {}
      row.classList.add('is-dragging');
    });
    stage.addEventListener('dragend', (e) => {
      e.target.closest?.('[data-drag-id]')?.classList.remove('is-dragging');
      clearDrop();
      dragId = '';
      dragFit = null;
    });
    stage.addEventListener('dragover', (e) => {
      const day = e.target.closest?.('[data-drop-date]');
      if (!day || !dragId) return;
      e.preventDefault();
      const item = state.reminders.find((r) => r.id === dragId);
      if (!item) return;
      const iso = day.getAttribute('data-drop-date');
      const model = plModel();
      const onDay = plItemsOn(iso, model).some((r) => r.id === item.id);
      const after = plLoadOn(iso, model) + (onDay ? 0 : Number(item.estMin || 20));
      const slots = fitOn(iso);
      const best = slots && [...slots].sort((a, b) => b.remainingMin - a.remainingMin)[0];
      clearDrop();
      day.classList.add('is-drop');
      day.classList.toggle('is-drop-over', after > PL_BUDGET_MIN || (slots !== null && !best));
      day.setAttribute('data-drop-load', `${plDur(after)} of 4h${best ? ` · ${PL_SLOT_NAMES[best.slot] || 'Free'} ${plDur(best.remainingMin)} free` : slots ? ' · no window fits' : ''}`);
    });
    stage.addEventListener('drop', (e) => {
      const day = e.target.closest?.('[data-drop-date]');
      if (!day || !dragId) return;
      e.preventDefault();
      const iso = day.getAttribute('data-drop-date');
      const item = state.reminders.find((r) => r.id === dragId);
      clearDrop();
      dragId = '';
      if (!item) return;
      if (plGuardReview([item.id])) return; // changed elsewhere since the drag began
      const model = plModel();
      // Recheck at drop time with the same source as the picker; the plan may have changed during the drag.
      dragFit = plMoveFit(item, model);
      const onDay = plItemsOn(iso, model).some((r) => r.id === item.id);
      const after = plLoadOn(iso, model) + (onDay ? 0 : Number(item.estMin || 20));
      const slots = fitOn(iso);
      const keepSlot = slots && slots.find((s) => s.slot === plSlotOf(item));
      const target = keepSlot || (slots && [...slots].sort((a, b) => b.remainingMin - a.remainingMin)[0]);
      dragFit = null;
      // Over budget, no feasible window, or an incomplete check: confirm in the Move picker, preselected,
      // exactly as the keyboard path would. Otherwise move into a feasible window with Undo.
      if (after > PL_BUDGET_MIN || !target) {
        plOpenMoveSheet(item.id);
        if (state.plMove) {
          state.plMove.date = iso;
          if (target) state.plMove.slot = target.slot;
          plUpdateMoveSummary();
        }
        return;
      }
      plRecordUndo([item], 'Move');
      const fromIso = itemIsoDate(item);
      plMoveItem(item, iso, target.slot);
      plRoutineDeferred(item, fromIso, iso);
      state.selectedPlanDate = iso === todayIso() ? '' : iso;
      plAfterMoves([item], `Moved to ${plDayWord(iso)}, ${(PL_SLOT_NAMES[target.slot] || '').toLowerCase()}`, item.id);
    });
  }

  function isRecentlyCompleted(r, now = Date.now()) {
    return Boolean(
      r &&
        r.completed &&
        state.recentlyCompletedUntil &&
        Number(state.recentlyCompletedUntil[r.id] || 0) > now
    );
  }

  function buildCompletedArchiveSectionHtml(completedItems, now = Date.now()) {
    const sorted = [...(completedItems || [])].sort(
      (a, b) =>
        Number(b.completedAt || b.updatedAt || b.createdAt || 0) -
        Number(a.completedAt || a.updatedAt || a.createdAt || 0)
    );
    const isOpen = Boolean(state.completedSectionOpen);
    return `
      <div class="completed-archive-card" id="completed-archive-card">
        <div class="completed-archive-head" data-act="toggle-completed-archive">
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <span style="display:inline-flex;align-items:center;justify-content:center;width:22px;height:22px;border-radius:6px;background:var(--emerald-soft);color:var(--emerald);font-weight:900;font-size:12px">✓</span>
            <div>
              <div style="font-size:12.5px;font-weight:800;color:var(--text-primary)">
                Previously Completed Tasks (${sorted.length})
              </div>
              <div style="font-size:11px;color:var(--text-muted)">
                ${
                  sorted.length > 0
                    ? 'Tap to view completed history or ↺ reopen any task'
                    : 'Tasks you check off are saved here so you can review or reopen them anytime'
                }
              </div>
            </div>
          </div>
          <button type="button" class="mini-chip ${isOpen ? 'active' : ''}" data-act="toggle-completed-archive">
            ${isOpen ? '▲ Hide Completed' : `▼ Show Completed (${sorted.length})`}
          </button>
        </div>
        ${
          isOpen
            ? `
          <div class="completed-archive-body">
            ${
              sorted.length > 0
                ? sorted.map((it) => renderTickerRowHtml(it, now)).join('')
                : `<div style="padding:18px;text-align:center;color:var(--text-muted);font-size:12px">No completed tasks yet. Check off any task and it will appear here.</div>`
            }
          </div>
        `
            : ''
        }
      </div>
    `;
  }


  /* ============================================================================
     TAB 2: TASKS & WAIT TIMERS (READY NOW, ACTION TASKS, VERIFY, SHIPPING, HOLDS)
     ============================================================================ */
  function isTimerItem(r) {
    if (!r || r.completed || r.deleted) return false;
    if (r.category === 'ideas' || r.category === 'want_to_do') return Boolean(r.matureAt > 0);
    return Boolean(
      r.matureAt > 0 ||
        r.kind === 'wait' ||
        r.kind === 'payment' ||
        r.category === 'verify' ||
        r.category === 'shipping' ||
        r.category === 'payments'
    );
  }

  function isDelegatedItem(r) {
    if (!r || r.completed || r.deleted) return false;
    if (r.category === 'ideas' || r.category === 'want_to_do') return Boolean(r.isDelegated || r.assigneeName);
    return Boolean(r.isDelegated || r.assigneeName || r.category === 'people');
  }

  function isReadyNowItem(r, now = Date.now()) {
    if (!r || r.completed || r.deleted) return false;
    if (r.delegationStatus === 'done') return true;
    if (!isHoldOrTimerRecord(r)) return false;
    const t = Number(r.matureAt || r.dueAt || 0);
    return t > 0 && now >= t;
  }

  function isActionTaskItem(r) {
    if (!r || r.completed || r.deleted) return false;
    if (r.category === 'ideas' || r.category === 'want_to_do') return false;
    return !isTimerItem(r);
  }

  /* ============================================================================
     TAB 2: TASKS: WHAT CAN I FINISH? READY, ACTIVE, WAITING, SEARCH & FILTERS
     ============================================================================ */
  const TK_CATEGORIES = [
    ['ready', 'Ready to verify'],
    ['action', 'Action tasks'],
    ['timers', 'Wait timers and holds'],
    ['verify', 'Verify on app'],
    ['shipping', 'Shipping'],
    ['payments', 'Payment holds'],
    ['recurring', 'Recurring'],
    ['ideas', 'Ideas and parked'],
    ['delegated', 'Delegated']
  ];
  const TK_FILTER_LABELS = {
    cat: 'Category',
    unit: 'Unit',
    pri: 'Priority',
    recur: 'Repeats',
    date: 'Date'
  };

  function tkFilters() {
    if (!state.tkFilters) state.tkFilters = { cat: '', unit: '', pri: '', recur: '', date: '' };
    // Older deep links and buttons still set state.taskFilter; honour them once.
    if (state.taskFilter && state.taskFilter !== 'all') {
      if (state.taskFilter === 'done') {
        state.tkFilters.cat = '';
      } else if (TK_CATEGORIES.some(([id]) => id === state.taskFilter)) {
        state.tkFilters.cat = state.taskFilter;
      }
      state.taskFilter = 'all';
    }
    return state.tkFilters;
  }

  function tkMatchesCategory(r, cat, now) {
    switch (cat) {
      case 'ready':
        return isReadyNowItem(r, now);
      case 'action':
        return isActionTaskItem(r) && !isReadyNowItem(r, now) && !isDelegatedItem(r);
      case 'timers':
        return isTimerItem(r);
      case 'verify':
      case 'shipping':
      case 'payments':
        return r.category === cat;
      case 'recurring':
        return Boolean(r.recur && r.recur !== 'none');
      case 'ideas':
        return r.category === 'ideas' || r.category === 'want_to_do' || r.kind === 'parked';
      case 'delegated':
        return isDelegatedItem(r);
      default:
        return true;
    }
  }

  function tkMatches(r, f, q, model) {
    const now = model.now;
    if (f.cat && !tkMatchesCategory(r, f.cat, now)) return false;
    if (f.unit && (f.unit === '__personal__' ? Boolean(r.buId) : r.buId !== f.unit)) return false;
    if (f.pri && (f.pri === 'p3' ? r.priority === 'p1' || r.priority === 'p2' : r.priority !== f.pri)) return false;
    if (f.recur === 'recurring' && !(r.recur && r.recur !== 'none')) return false;
    if (f.recur === 'once' && r.recur && r.recur !== 'none') return false;
    if (f.date) {
      const b = plBucket(r, now, model.tIso);
      const iso = itemIsoDate(r);
      if (f.date === 'today' && b !== 'today') return false;
      if (f.date === 'earlier' && b !== 'earlier') return false;
      if (f.date === 'week' && !(b === 'today' || (iso && iso > model.tIso && iso <= shiftIsoDate(model.tIso, 7)))) return false;
      if (f.date === 'none' && iso) return false;
    }
    if (q) {
      const hay = [r.title, r.notes, r.assigneeName, plUnitLabel(r), r.staffNote].map((v) => String(v || '').toLowerCase()).join(' ');
      if (!hay.includes(q)) return false;
    }
    return true;
  }

  function tkWaitWhy(r, now) {
    if (isDelegatedItem(r) && r.assigneeName) return `Waiting on @${r.assigneeName}: ${dlStage(r, now).label.toLowerCase()}`;
    if (r.category === 'verify') return 'Waiting for the bank or app to confirm';
    if (r.category === 'shipping') return 'Shipping countdown';
    if (r.category === 'payments') return 'Payment cooling-off';
    if (r.kind === 'wait') return 'Wait timer';
    return 'Waiting';
  }

  function tkIsWaiting(r, now) {
    if (isReadyNowItem(r, now)) return false;
    const t = Number(r.matureAt || r.dueAt || 0);
    if (isHoldOrTimerRecord(r) && t > now) return true;
    // Not yet shared and blocked items need the owner, so they sit in Active rather than Waiting.
    const st = r.delegationStatus || 'assigned';
    return isDelegatedItem(r) && Boolean(r.assigneeName) && ['sent', 'seen', 'working'].includes(st);
  }

  function tkWaitRowHtml(r, now) {
    const t = Number(r.matureAt || r.dueAt || 0);
    const unlock =
      isHoldOrTimerRecord(r) && t > now
        ? `Becomes actionable ${plUnlockText(t)} (in ${plDur(Math.round((t - now) / 60000))})`
        : isDelegatedItem(r)
          ? `Last update ${dlRelTime(dlLastUpdateAt(r), now)}`
          : '';
    return plRowHtml(r, now, { why: tkWaitWhy(r, now), whyNext: unlock });
  }

  function tkSortActive(list, model) {
    const rank = (r) => {
      const t = Number(r.dueAt || 0);
      if (r.hasAlarm && t > 0 && t <= model.now) return 0;
      const b = plBucket(r, model.now, model.tIso);
      return { today: 1, earlier: 2, upcoming: 3, someday: 4, waiting: 5 }[b] ?? 6;
    };
    return [...list].sort(
      (a, b) =>
        rank(a) - rank(b) ||
        plPriRank(a) - plPriRank(b) ||
        String(itemIsoDate(a) || '9999').localeCompare(String(itemIsoDate(b) || '9999'))
    );
  }

  function renderTasksView() {
    const root = document.getElementById('view-tasks');
    if (!root) return;
    const model = plModel();
    plFocusRefreshRows(model);
    const now = model.now;
    const f = tkFilters();
    const q = String(state.tkQuery || '').trim().toLowerCase();
    const active = model.active;
    const filtered = active.filter((r) => tkMatches(r, f, q, model));
    const ready = filtered.filter((r) => isReadyNowItem(r, now));
    const waiting = filtered
      .filter((r) => tkIsWaiting(r, now))
      .sort((a, b) => Number(a.matureAt || a.dueAt || 9e15) - Number(b.matureAt || b.dueAt || 9e15));
    const someday = filtered.filter(
      (r) => !isReadyNowItem(r, now) && !tkIsWaiting(r, now) && (r.category === 'ideas' || r.category === 'want_to_do' || r.kind === 'parked')
    );
    const work = tkSortActive(
      filtered.filter((r) => !isReadyNowItem(r, now) && !tkIsWaiting(r, now) && !someday.includes(r)),
      model
    );
    const applied = Object.entries(f).filter(([, v]) => v);
    const catLabel = (id) => (TK_CATEGORIES.find(([c]) => c === id) || [id, id])[1];
    const valueLabel = (k, v) => {
      if (k === 'cat') return catLabel(v);
      if (k === 'unit') return v === '__personal__' ? 'Personal' : (BHFIRMS_BUS.find((b) => b.id === v)?.short || v);
      if (k === 'pri') return { p1: 'Critical', p2: 'High', p3: 'Normal' }[v] || v;
      if (k === 'recur') return v === 'recurring' ? 'Repeats' : 'One-off';
      if (k === 'date') return { today: 'Today', earlier: 'Earlier', week: 'Next 7 days', none: 'No date' }[v] || v;
      return v;
    };
    const section = (id, title, rows, hint = '') =>
      rows
        ? `<section class="pl-sec tk-sec" data-tk-section="${id}" aria-labelledby="tk-h-${id}">
            <div class="pl-sec-head"><h2 id="tk-h-${id}">${esc(title)}</h2><span class="pl-sec-count tabular">${rows.count}</span></div>
            ${hint ? `<p class="pl-quiet">${esc(hint)}</p>` : ''}
            ${rows.html}
          </section>`
        : '';
    const rowsOf = (list, fn) => (list.length ? { count: list.length, html: `<div class="pl-rows">${list.map(fn).join('')}</div>` } : null);
    const doable = [
      section('ready', 'Ready to verify', rowsOf(ready, (r) => plRowHtml(r, now))),
      section('active', 'Active', rowsOf(work, (r) => plRowHtml(r, now, { showDate: true })))
    ].join('');
    const parked = [
      section('waiting', 'Waiting', rowsOf(waiting, (r) => tkWaitRowHtml(r, now)), 'Each item says why it waits and when it can be acted on.'),
      someday.length
        ? `<details class="pl-drawer" data-tk-section="someday"${f.cat === 'ideas' ? ' open' : ''}>
            <summary><span>Ideas and parked</span><span class="pl-drawer-n tabular">${someday.length}</span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
            ${plRowsHtml(someday, now, { showDate: true })}
          </details>`
        : ''
    ].join('');
    const aside = plWideLayout() && Boolean(doable) && Boolean(parked);
    const body = aside ? `<div class="tk-main">${doable}</div><div class="tk-aside">${parked}</div>` : doable + parked;
    const empty = `
      <div class="pl-empty" id="tk-empty">
        <h2>${applied.length || q ? 'Nothing matches' : 'Nothing to finish right now'}</h2>
        <p>${applied.length || q ? 'Change the search or clear the filters.' : 'New plans you add above appear here when they are actionable.'}</p>
        ${applied.length || q ? '<button type="button" class="pl-btn secondary sm" data-act="tk-clear-filters">Clear search and filters</button>' : ''}
      </div>
    `;
    const head = document.getElementById('planning-head');
    if (head) {
      head.hidden = false;
      head.setAttribute('aria-label', 'Tasks');
      head.innerHTML = `
        <div class="pl-head-in">
          <div class="pl-head-main">
            <h1 class="pl-date-title tk-title">Tasks</h1>
            <p class="tk-sub tabular">${ready.length} ready · ${work.length} active · ${waiting.length} waiting</p>
          </div>
          <div class="pl-head-actions">
            <button type="button" class="pl-btn ghost sm tk-history" data-act="tk-open-done">Done history${plIcon('right', 'sm')}</button>
          </div>
        </div>
      `;
    }
    root.innerHTML = `
      ${plNavNoticeHtml()}
      <div class="tk-tools">
        <div class="pl-search">
          ${plIcon('search')}
          <label class="sr-only" for="tk-search">Search tasks</label>
          <input type="search" id="tk-search" value="${esc(state.tkQuery || '')}" placeholder="Search tasks" autocomplete="off" enterkeyhint="search">
        </div>
        <button type="button" class="pl-btn secondary tk-filter-btn" data-act="tk-open-filters" aria-haspopup="dialog">${plIcon('tools')}<span>Filters</span>${applied.length ? `<span class="tk-filter-n tabular">${applied.length}</span>` : ''}</button>
      </div>
      ${
        applied.length
          ? `<div class="tk-chips" aria-label="Applied filters">
              ${applied
                .map(
                  ([k, v]) =>
                    `<button type="button" class="pl-chip tk-chip" data-act="tk-clear-filter" data-key="${k}" aria-label="Remove filter ${esc(TK_FILTER_LABELS[k])}: ${esc(valueLabel(k, v))}"><span class="adv-k">${esc(TK_FILTER_LABELS[k])}</span>${esc(valueLabel(k, v))}${plIcon('x', 'sm')}</button>`
                )
                .join('')}
              <button type="button" class="pl-link-btn" data-act="tk-clear-filters">Clear all</button>
            </div>`
          : ''
      }
      ${tkSavedViewsHtml(applied.length > 0 || Boolean(q), applied.map(([k, v]) => valueLabel(k, v)))}
      <div class="tk-body${aside ? ' has-aside' : ''}" id="tk-body">${body || empty}</div>
    `;
    root.setAttribute('data-count-ready', String(ready.length));
    root.setAttribute('data-count-active', String(work.length));
    root.setAttribute('data-count-waiting', String(waiting.length));
    // A notification or ?taskId= deep link brings that plan into view and focus.
    if (state.expandedRowId) {
      const rid = state.expandedRowId;
      state.expandedRowId = '';
      setTimeout(() => {
        const row = root.querySelector(`.pl-row[data-row-id="${CSS.escape(rid)}"]`);
        if (!row) return;
        row.scrollIntoView({ block: 'center', behavior: plReducedMotion() ? 'auto' : 'smooth' });
        row.classList.add('is-flash');
        setTimeout(() => row.classList.remove('is-flash'), 1600);
        row.querySelector('.pl-row-main')?.focus({ preventScroll: true });
      }, 40);
    }
  }

  // Saved views: the current search and filters, kept on this device for the paired owner (up to 6).
  const TK_VIEWS_KEY = 'theo_cmd_task_views_v1';
  function tkSavedViews() {
    try {
      const raw = JSON.parse(localStorage.getItem(TK_VIEWS_KEY) || 'null');
      return raw && raw.owner === plFitOwnerTag() && Array.isArray(raw.views) ? raw.views.slice(0, 6) : [];
    } catch {
      return [];
    }
  }
  function tkStoreViews(views) {
    try {
      localStorage.setItem(TK_VIEWS_KEY, JSON.stringify({ owner: plFitOwnerTag(), views: views.slice(0, 6) }));
      return true;
    } catch {
      return false;
    }
  }
  function tkSavedViewsHtml(canSave, labels) {
    const views = tkSavedViews();
    if (!views.length && !canSave) return '';
    const q = String(state.tkQuery || '').trim();
    const cur = JSON.stringify([tkFilters(), q]);
    return `
      <div class="tk-views" role="group" aria-label="Saved views">
        ${views
          .map(
            (v, i) => `<span class="tk-view${JSON.stringify([v.f, v.q]) === cur ? ' is-on' : ''}"><button type="button" class="pl-chip" data-act="tk-apply-view" data-idx="${i}" aria-label="Show saved view ${esc(v.name)}">${esc(v.name)}</button><button type="button" class="pl-icon-btn" data-act="tk-del-view" data-idx="${i}" aria-label="Remove saved view ${esc(v.name)}">${plIcon('x', 'sm')}</button></span>`
          )
          .join('')}
        ${canSave && !views.some((v) => JSON.stringify([v.f, v.q]) === cur) ? `<button type="button" class="pl-link-btn" data-act="tk-save-view" data-name="${esc([...labels, q ? `"${q}"` : ''].filter(Boolean).join(' · ').slice(0, 40))}">Save this view</button>` : ''}
      </div>
    `;
  }

  function tkOpenFilterSheet() {
    const f = tkFilters();
    const model = plModel();
    const opt = (v, label, cur) => `<option value="${esc(v)}"${cur === v ? ' selected' : ''}>${esc(label)}</option>`;
    const catCounts = (id) => model.active.filter((r) => tkMatchesCategory(r, id, model.now)).length;
    const body = `
      <form id="tk-filter-form" class="tk-filter-form" autocomplete="off">
        <div class="pl-field"><label for="tk-f-cat">Category</label>
          <select id="tk-f-cat" class="pl-input">${opt('', 'All categories', f.cat)}${TK_CATEGORIES.map(([id, label]) => opt(id, `${label} (${catCounts(id)})`, f.cat)).join('')}</select></div>
        <div class="pl-field"><label for="tk-f-unit">Business unit</label>
          <select id="tk-f-unit" class="pl-input">${opt('', 'All units', f.unit)}${getBusByFrequency().map((b) => opt(b.id, b.short, f.unit)).join('')}${opt('__personal__', 'Personal and general', f.unit)}</select></div>
        <div class="pl-field"><label for="tk-f-pri">Priority</label>
          <select id="tk-f-pri" class="pl-input">${opt('', 'Any priority', f.pri)}${opt('p1', 'Critical', f.pri)}${opt('p2', 'High', f.pri)}${opt('p3', 'Normal', f.pri)}</select></div>
        <div class="pl-field"><label for="tk-f-recur">Repeats</label>
          <select id="tk-f-recur" class="pl-input">${opt('', 'Any', f.recur)}${opt('recurring', 'Repeating only', f.recur)}${opt('once', 'One-off only', f.recur)}</select></div>
        <div class="pl-field"><label for="tk-f-date">Date</label>
          <select id="tk-f-date" class="pl-input">${opt('', 'Any date', f.date)}${opt('today', 'Today', f.date)}${opt('earlier', 'Earlier, not done', f.date)}${opt('week', 'Next 7 days', f.date)}${opt('none', 'No date', f.date)}</select></div>
        <div class="pl-sheet-foot">
          <div class="pl-foot-row">
            <button type="button" class="pl-btn secondary" data-act="tk-clear-filters">Clear all</button>
            <button type="submit" class="pl-btn primary">Show tasks</button>
          </div>
        </div>
      </form>
    `;
    plOpenSheet('task_filters', 'Filter tasks', body, { focus: '#tk-f-cat' });
  }

  /* ============================================================================
     TAB 3: DELEGATION: FOLLOW-UPS FIRST, PIPELINE, PEOPLE, REGISTER, HISTORY,
     ASSIGN SHEET AND PREVIEWED WHATSAPP HANDOFF
     ============================================================================ */
  function dlLastUpdateAt(it) {
    const staff = Number(it.staffUpdatedAt) || Date.parse(it.staffUpdatedAt || '') || 0;
    return Math.max(staff, Number(it.ownerStatusAt || 0), 0) || Number(it.createdAt || 0);
  }

  function dlRelTime(ms, now = Date.now()) {
    if (!ms) return 'not yet';
    const m = Math.round((now - ms) / 60000);
    if (m < 1) return 'just now';
    if (m < 60) return `${m} min ago`;
    const h = Math.round(m / 60);
    if (h < 24) return `${h}h ago`;
    const iso = epochToIsoLocal(ms);
    return iso === shiftIsoDate(todayIso(), -1) ? 'yesterday' : plShortDate(iso);
  }

  function dlPromised(it) {
    const t = Number(it.dueAt || it.matureAt || 0);
    if (t) return `${plDayWord(epochToIsoLocal(t))} ${plClock(t)}`;
    const iso = itemIsoDate(it);
    return iso ? plDayWord(iso) : 'no date';
  }

  // Stage, wording and the one next action for an assignment. Staff "done" and owner "verified" never share a label.
  function dlStage(it, now = Date.now()) {
    if (it.completed) return { key: 'verified', label: 'Verified by you', tone: 'ready', next: null };
    if (!it.assigneeName) return { key: 'unassigned', label: 'Unassigned', tone: 'hold', next: { act: 'whatsapp', label: 'Pick owner' } };
    // "verified" on an open plan is left by an older reopen: it waits for a new report on the same link.
    const st = it.delegationStatus === 'verified' ? 'sent' : it.delegationStatus || 'assigned';
    // A name that is not one known team member (shared by two, or not on the team, e.g. from a shortcut or
    // shared text) is never shared to silently: the next action is to confirm who it is.
    if (st === 'assigned' && dlOwnerState(it) !== 'known') {
      return { key: 'assigned', label: `Not sent yet · owner to confirm`, tone: 'hold', next: { act: 'dl-pick-owner', label: 'Confirm owner' } };
    }
    const map = {
      assigned: { label: 'Not sent yet', tone: 'muted', next: { act: 'dl-share', label: 'Share' } },
      sent: { label: 'Shared, not seen', tone: 'hold', next: { act: 'dl-nudge', label: 'Nudge' } },
      seen: { label: 'Seen', tone: 'del', next: { act: 'dl-nudge', label: 'Nudge' } },
      working: { label: 'Working', tone: 'del', next: { act: 'dl-nudge', label: 'Nudge' } },
      blocked: { label: 'Blocked', tone: 'urgent', next: { act: 'dl-nudge', label: 'Follow up' } },
      done: { label: 'Staff reported done', tone: 'ready', next: { act: 'open-verify', label: 'Review report' } },
      verified: { label: 'Verified by you', tone: 'ready', next: null }
    };
    return { key: st, ...(map[st] || map.assigned) };
  }

  function dlNeedsFollowUp(it, now) {
    return Boolean(dlFollowReason(it, now));
  }

  // Why a follow-up is due, in words: a passed promise and silence are different problems.
  function dlFollowReason(it, now) {
    const st = it.delegationStatus === 'verified' && !it.completed ? 'sent' : it.delegationStatus || 'assigned';
    if (!['sent', 'seen', 'working'].includes(st) || !it.assigneeName) return '';
    const due = Number(it.dueAt || it.matureAt || 0);
    if (due > 0 && now > due) return 'Promised date passed';
    const quiet = now - dlLastUpdateAt(it);
    if (quiet > 24 * 3600000) {
      const days = Math.floor(quiet / 86400000);
      return `No update for ${days} day${days === 1 ? '' : 's'}`;
    }
    return '';
  }

  function dlRowHtml(it, now) {
    if (plIsReviewLocked(it.id)) return plReviewRowHtml(it);
    const id = esc(it.id);
    const stage = dlStage(it, now);
    const due = Number(it.dueAt || it.matureAt || 0);
    const overdue = !it.completed && due > 0 && now > due && stage.key !== 'done';
    const steps = Array.isArray(it.checklist) ? it.checklist : [];
    const next = stage.next;
    return `
      <div class="pl-row dl-row tone-${stage.tone}" data-row-id="${id}" data-stage="${esc(stage.key)}">
        <button type="button" class="pl-row-main" data-act="open-workbench" data-id="${id}">
          <span class="pl-row-title">${esc(it.title)}</span>
          <span class="pl-row-meta">
            <span class="dl-stage tone-${stage.tone}">${esc(stage.label)}</span>
            ${(() => {
              const why = !it.completed ? dlFollowReason(it, now) : '';
              return why ? `<span class="dl-why${why.startsWith('Promised') ? ' is-late' : ''}">${esc(why)}</span>` : '';
            })()}
            <span class="pl-meta-person">${it.assigneeName ? `@${esc(it.assigneeName)}` : 'No owner'}</span>
            <span class="tabular${overdue ? ' pl-warn' : ''}">${overdue ? 'Overdue, promised ' : 'Promised '}${esc(dlPromised(it))}</span>
            <span class="tabular">Updated ${esc(dlRelTime(dlLastUpdateAt(it), now))}</span>
            ${steps.length ? `<span class="tabular">${steps.filter((s) => s.done).length}/${steps.length} steps</span>` : ''}
            <span>${esc(plUnitLabel(it))}</span>
          </span>
          ${it.staffNote ? `<span class="dl-note"><span class="adv-k">${esc(it.assigneeName || 'Staff')} wrote</span> ${esc(it.staffNote)}</span>` : ''}
        </button>
        ${
          it.completed
            ? `<button type="button" class="pl-row-btn" data-act="toggle-done" data-id="${id}" aria-label="Reopen ${esc(it.title)}">Reopen</button>`
            : next
              ? `<button type="button" class="pl-row-btn dl-next${next.act === 'open-verify' ? ' is-verify' : ''}" data-act="${next.act}" data-id="${id}" aria-label="${esc(next.label)}: ${esc(it.title)}">${esc(next.label)}</button>`
              : ''
        }
        <button type="button" class="pl-row-more" data-act="open-dl-menu" data-id="${id}" aria-haspopup="menu" aria-label="More actions for ${esc(it.title)}">${plIcon('more')}</button>
      </div>
    `;
  }

  function dlRowMenuHtml(it) {
    const id = it.id;
    const st = it.delegationStatus || 'assigned';
    const parts = [];
    if (it.completed) {
      parts.push(plMenuItem({ icon: 'undo', label: 'Reopen', attrs: { 'data-act': 'toggle-done', 'data-id': id } }));
    } else {
      if (it.assigneeName) {
        parts.push(plMenuItem({ icon: 'people', label: st === 'assigned' ? 'Share on WhatsApp' : 'Nudge on WhatsApp', hint: 'Preview', attrs: { 'data-act': st === 'assigned' ? 'dl-share' : 'dl-nudge', 'data-id': id }, external: true }));
        parts.push(plMenuItem({ icon: 'link', label: 'Copy staff status link', attrs: { 'data-act': 'copy-link', 'data-id': id } }));
      } else {
        parts.push(plMenuItem({ icon: 'people', label: 'Pick an owner', attrs: { 'data-act': 'whatsapp', 'data-id': id } }));
      }
      parts.push('<div class="pl-menu-sep" role="separator"></div>');
      const stages = [
        ['assigned', 'Mark as not sent'],
        ['sent', 'Mark as shared'],
        ['seen', 'Mark as seen'],
        ['working', 'Mark as working'],
        ['blocked', 'Mark as blocked'],
        ['done', 'Mark as staff reported done']
      ];
      for (const [k, label] of stages) {
        parts.push(plMenuItem({ icon: 'right', label, attrs: { 'data-act': 'set-del-stage', 'data-id': id, 'data-stage': k }, disabled: st === k, current: st === k }));
      }
      parts.push('<div class="pl-menu-sep" role="separator"></div>');
      parts.push(plMenuItem({ icon: 'verify', label: 'Review and verify', attrs: { 'data-act': 'open-verify', 'data-id': id } }));
      parts.push(plMenuItem({ icon: 'move', label: 'Move', attrs: { 'data-act': 'open-move', 'data-id': id } }));
    }
    parts.push(plMenuItem({ icon: 'edit', label: 'Edit details', attrs: { 'data-act': 'open-workbench', 'data-id': id } }));
    parts.push(plMenuItem({ icon: 'trash', label: 'Delete', danger: true, attrs: { 'data-act': 'delete', 'data-id': id } }));
    return parts.join('');
  }

  function dlTeamMenuHtml() {
    const names = (n) => state.teamRoster.filter((m) => String(m.name).trim().toLowerCase() === String(n).trim().toLowerCase()).length;
    const people = state.teamRoster.map((m) =>
      plMenuItem({
        icon: 'people',
        label: `${m.name}${names(m.name) > 1 || m.role ? ` · ${m.role || BHFIRMS_BUS.find((b) => b.id === m.bu)?.short || 'team'}` : ''}`,
        hint: m.phone ? 'WhatsApp saved' : 'No number',
        attrs: { 'data-act': 'dl-team-person', 'data-member-id': m.id }
      })
    );
    return [
      ...people,
      people.length ? '<div class="pl-menu-sep" role="separator"></div>' : '',
      plMenuItem({ icon: 'edit', label: 'Manage roster', hint: String(state.teamRoster.length), attrs: { 'data-act': 'dl-team-roster' } }),
      plMenuItem({ icon: 'plus', label: 'Add a person', attrs: { 'data-act': 'dl-team-add' } }),
      plMenuItem({ icon: 'list', label: 'Register: every assignment by person', attrs: { 'data-act': 'dl-open-register' } }),
      '<div class="pl-menu-sep" role="separator"></div>',
      plMenuItem({ icon: 'edit', label: 'Draft selected follow-up', attrs: { 'data-act': 'ai-followup-sheet' } }),
      plMenuItem({ icon: 'verify', label: 'Unresolved promises summary', attrs: { 'data-act': 'ai-promises-sheet' } })
    ].join('');
  }

  // Team members plus one card for each name that is not exactly one member (not on the team, or shared
  // by two members), so no assignment disappears and none is shown under the wrong person.
  function dlRosterPeople(delegated) {
    const people = [...state.teamRoster];
    for (const r of delegated) {
      const nm = String(r.assigneeName || '').trim();
      if (!nm || findRosterMemberFor(r)) continue;
      const id = `inferred_${nm.toLowerCase()}`;
      if (!people.some((m) => m.id === id)) {
        const shared = dlOwnerState(r) === 'ambiguous';
        people.push({ id, name: nm, role: shared ? 'Owner to confirm: two people share this name' : 'Not on the team yet', bu: r.buId || '', phone: '' });
      }
    }
    return people;
  }

  function renderDelegatedView() {
    const root = document.getElementById('view-delegated');
    if (!root) return;
    const now = Date.now();
    const delegated = state.reminders.filter(isDelegatedItem);
    const completedDelegated = state.reminders
      .filter((r) => r && r.completed && !r.deleted && (r.isDelegated || r.assigneeName || r.category === 'people'))
      .sort((a, b) => Number(b.completedAt || b.updatedAt || 0) - Number(a.completedAt || a.updatedAt || 0));
    const valid = ['followups', 'pipeline', 'people', 'list', 'completed'];
    const viewMode = valid.includes(state.delegatedViewMode) ? state.delegatedViewMode : 'followups';
    state.delegatedViewMode = viewMode;
    const buF = state.delegatedBuFilter || 'all';
    const filtered = delegated.filter((r) => buF === 'all' || r.buId === buF);
    const people = dlRosterPeople(delegated);

    const toVerify = filtered.filter((r) => r.delegationStatus === 'done');
    const blocked = filtered.filter((r) => r.delegationStatus === 'blocked');
    const followUp = filtered.filter((r) => dlNeedsFollowUp(r, now));
    const notSent = filtered.filter((r) => r.assigneeName && (!r.delegationStatus || r.delegationStatus === 'assigned'));
    const unassigned = filtered.filter((r) => !r.assigneeName);
    const placed = new Set([...toVerify, ...blocked, ...followUp, ...notSent, ...unassigned].map((r) => r.id));
    const onTrack = filtered.filter((r) => !placed.has(r.id));
    const needYou = toVerify.length + blocked.length + followUp.length;

    const sec = (id, title, list, hint) =>
      list.length
        ? `<section class="pl-sec dl-sec" data-dl-section="${id}" aria-labelledby="dl-h-${id}">
            <div class="pl-sec-head"><h2 id="dl-h-${id}">${esc(title)}</h2><span class="pl-sec-count tabular">${list.length}</span></div>
            ${hint ? `<p class="pl-quiet">${esc(hint)}</p>` : ''}
            <div class="pl-rows">${list.map((r) => dlRowHtml(r, now)).join('')}</div>
          </section>`
        : '';

    // Register lives in the Roster and register menu; People and Pipeline stay one tap away.
    const tabs = [
      ['followups', 'Follow-ups', needYou],
      ['pipeline', 'Pipeline', filtered.length],
      ['people', 'People', people.length],
      ['completed', 'Verified', completedDelegated.length]
    ];
    const buOpts = getBusByFrequency()
      .map((b) => {
        const cnt = delegated.filter((r) => r.buId === b.id).length;
        return cnt || buF === b.id ? `<option value="${b.id}"${buF === b.id ? ' selected' : ''}>${esc(b.short)} (${cnt})</option>` : '';
      })
      .join('');

    const head = `
      <div class="tk-head">
        <div class="tk-head-copy">
          <h1 class="pl-date-title tk-title">Delegation</h1>
          <p class="tk-sub tabular">${needYou} need you · ${filtered.length - needYou} in progress</p>
        </div>
        <button type="button" class="pl-btn primary" data-act="dl-assign">${plIcon('plus')}<span>Assign</span></button>
      </div>
      <div class="dl-tools">
        <label class="sr-only" for="dl-bu-filter">Business unit</label>
        <select id="dl-bu-filter" class="pl-input dl-bu-select"><option value="all"${buF === 'all' ? ' selected' : ''}>All units (${delegated.length})</option>${buOpts}</select>
        <button type="button" class="pl-btn secondary sm" id="btn-manage-roster" aria-haspopup="menu" aria-expanded="false">${plIcon('people')}<span>Roster and register</span><span class="tabular">${state.teamRoster.length}</span></button>
      </div>
      <div class="pl-tabs dl-tabs" role="tablist" aria-label="Delegation views">
        ${tabs
          .map(
            ([id, label, n]) =>
              `<button type="button" role="tab" class="planning-mode-btn${viewMode === id ? ' active' : ''}" id="dl-tab-${id}" data-del-view-mode="${id}" aria-selected="${viewMode === id}" tabindex="${viewMode === id ? 0 : -1}">${label}${n !== null ? `<span class="pl-tab-n tabular">${n}</span>` : ''}</button>`
          )
          .join('')}
      </div>
    `;

    let body = '';
    if (viewMode === 'followups') {
      // Opens on the people who need a decision: one card per person (stable member ID), their reports to
      // verify, blockers and follow-ups, the last contact, and one digest for that person only.
      const decide = [...toVerify, ...blocked, ...followUp.filter((r) => !blocked.includes(r) && !toVerify.includes(r))];
      const groups = new Map();
      for (const r of decide) {
        const key = dlPersonKey(r);
        if (!groups.has(key)) groups.set(key, { key, items: [], member: findRosterMemberFor(r), name: r.assigneeName });
        groups.get(key).items.push(r);
      }
      const nameCount = (n) => state.teamRoster.filter((m) => String(m.name).trim().toLowerCase() === String(n).trim().toLowerCase()).length;
      const personCards = [...groups.values()]
        .map((g) => {
          const last = Math.max(0, ...g.items.map((r) => Number(r.ownerStatusAt || 0)));
          const staffLast = Math.max(0, ...g.items.map((r) => Number(r.staffUpdatedAt) || Date.parse(r.staffUpdatedAt || '') || 0));
          const who = g.member ? g.member.name : g.name;
          const sameName = nameCount(who) > 1;
          const detail = [sameName && g.member ? g.member.role || g.member.bu : '', !g.member ? (sameName ? 'two people share this name' : 'not on the team') : ''].filter(Boolean).join(' · ');
          const canDigest = Boolean(g.member) && g.items.some((r) => r.delegationStatus !== 'done');
          return `
            <section class="dl-decide" data-person-key="${esc(g.key)}" aria-label="${esc(who)}${detail ? `, ${esc(detail)}` : ''}">
              <div class="dl-person-head">
                <span class="dl-avatar" aria-hidden="true">${esc(String(who || '?').trim().charAt(0).toUpperCase())}</span>
                <div class="dl-person-copy">
                  <strong>${esc(who)}${detail ? ` <span class="dl-person-detail">· ${esc(detail)}</span>` : ''}</strong>
                  <span class="tabular">Last contact ${esc(last ? dlRelTime(last, now) : 'not yet')} · staff update ${esc(staffLast ? dlRelTime(staffLast, now) : 'none')}</span>
                </div>
                ${canDigest ? `<button type="button" class="pl-btn secondary sm" data-act="person-digest" data-person="${esc(who)}" data-person-key="${esc(g.key)}" aria-label="Preview one digest for ${esc(who)}">Digest</button>` : ''}
              </div>
              <div class="pl-rows">${g.items.map((r) => dlRowHtml(r, now)).join('')}</div>
            </section>
          `;
        })
        .join('');
      const decideHtml = personCards
        ? `<section class="pl-sec dl-sec" data-dl-section="decide" aria-labelledby="dl-h-decide">
            <div class="pl-sec-head"><h2 id="dl-h-decide">People who need a decision</h2><span class="pl-sec-count tabular">${decide.length}</span></div>
            <p class="pl-quiet">Reports wait for your review; nothing is verified or sent by itself.</p>
            ${personCards}
          </section>`
        : '';
      body =
        decideHtml +
        sec('notsent', 'Not sent yet', notSent, 'Tracked here only. Share opens a preview before WhatsApp.') +
        sec('unassigned', 'Unassigned', unassigned, 'Pick an owner to start tracking.') +
        sec('ontrack', 'On track', onTrack, '');
      if (!body) body = '<div class="pl-empty"><h2>No assignments</h2><p>Use Assign to hand a deliverable to someone and track it here.</p></div>';
    } else if (viewMode === 'pipeline') {
      const stages = [
        ['notsent', 'Not sent', filtered.filter((r) => !r.delegationStatus || r.delegationStatus === 'assigned')],
        // An open plan still marked verified (left by an older reopen) waits on its link like a shared one.
        ['sent', 'Shared, awaiting seen', filtered.filter((r) => r.delegationStatus === 'sent' || (r.delegationStatus === 'verified' && !r.completed))],
        ['working', 'Seen and working', filtered.filter((r) => ['seen', 'working', 'blocked'].includes(r.delegationStatus))],
        ['done', 'Staff reported done', filtered.filter((r) => r.delegationStatus === 'done')]
      ];
      body = `<div class="dl-pipeline">${stages
        .map(
          ([id, title, list]) => `
          <section class="pl-sec dl-stage-col" data-dl-section="${id}" aria-labelledby="dl-p-${id}">
            <div class="pl-sec-head"><h2 id="dl-p-${id}">${esc(title)}</h2><span class="pl-sec-count tabular">${list.length}</span></div>
            ${list.length ? `<div class="pl-rows">${list.map((r) => dlRowHtml(r, now)).join('')}</div>` : '<p class="pl-quiet">Nothing here.</p>'}
          </section>`
        )
        .join('')}</div>`;
    } else if (viewMode === 'people') {
      body = people.length
        ? people
            .map((m) => {
              // Items belong to this person by member ID, or by name only for people inferred from a name.
              const key = String(m.id || '').startsWith('inferred_') ? `name:${String(m.name).trim().toLowerCase()}` : `id:${m.id}`;
              const items = filtered.filter((r) => r.assigneeName && dlPersonKey(r) === key);
              const verifyN = items.filter((r) => r.delegationStatus === 'done').length;
              const bu = BHFIRMS_BUS.find((b) => b.id === m.bu);
              // An unconfirmed name shared by two members has no digest: it could reach the wrong person.
              const inferred = String(m.id || '').startsWith('inferred_');
              const ambiguous = inferred && rosterNameCount(m.name) > 1;
              const digestN = ambiguous ? 0 : items.filter((r) => r.delegationStatus !== 'done').length;
              return `
                <section class="dl-person" data-person="${esc(m.name)}" data-person-key="${esc(key)}" aria-label="${esc(m.name)}${m.role ? `, ${esc(m.role)}` : ''}">
                  <div class="dl-person-head">
                    <span class="dl-avatar" aria-hidden="true">${esc(String(m.name || '?').trim().charAt(0).toUpperCase())}</span>
                    <div class="dl-person-copy">
                      <strong>${esc(inferred ? m.name : rosterLabel(m))}</strong>
                      <span>${esc([bu ? bu.short : '', m.role || '', m.phone ? m.phone : 'No WhatsApp number'].filter(Boolean).join(' · '))}</span>
                      <span class="tabular">${items.length} active${verifyN ? ` · ${verifyN} to verify` : ''}</span>
                    </div>
                    ${digestN ? `<button type="button" class="pl-btn secondary sm" data-act="person-digest" data-person="${esc(m.name)}" data-person-key="${esc(key)}">Digest<span class="tabular">${digestN}</span></button>` : ''}
                  </div>
                  ${items.length ? `<div class="pl-rows">${items.map((r) => dlRowHtml(r, now)).join('')}</div>` : ''}
                  ${
                    ambiguous
                      ? `<p class="pl-quiet dl-person-hint">Two people are called ${esc(m.name)}. Confirm the owner on each plan, or assign from that person's own card.</p>`
                      : `<form class="pl-inline-form" data-inline-person-form="${esc(m.name)}" data-inline-person-id="${inferred ? '' : esc(m.id)}" data-inline-person-bu="${esc(m.bu || '')}">
                    <label class="sr-only" for="dl-assign-${esc(m.id)}">New assignment for ${esc(inferred ? m.name : rosterLabel(m))}</label>
                    <input type="text" class="pl-inline-input" id="dl-assign-${esc(m.id)}" placeholder="Assign something to ${esc(inferred ? m.name : rosterLabel(m))}" required>
                    <button type="submit" class="pl-btn primary sm">Assign</button>
                  </form>`
                  }
                </section>
              `;
            })
            .join('')
        : '<div class="pl-empty"><h2>No people yet</h2><p>Add someone with Person, or assign to a new name.</p></div>';
    } else if (viewMode === 'list') {
      // Register: every assignment by person (stable key), reached from the Roster and register menu.
      const byPerson = new Map();
      for (const r of filtered) {
        const key = r.assigneeName ? dlPersonKey(r) : 'none';
        if (!byPerson.has(key)) byPerson.set(key, { who: r.assigneeName || 'Unassigned', member: findRosterMemberFor(r), items: [] });
        byPerson.get(key).items.push(r);
      }
      const back = '<div class="dl-register-head"><h2 class="pl-sec-title">Register</h2><button type="button" class="pl-btn ghost sm" data-act="dl-back-followups">Back to follow-ups</button></div>';
      body =
        back +
        (byPerson.size
          ? Array.from(byPerson.entries())
              .map(
                ([key, g]) => `
            <section class="pl-sec" data-dl-section="register" aria-label="${esc(g.who)}">
              <div class="pl-sec-head"><h2>${esc(g.who)}${g.member && g.member.role ? ` <span class="dl-person-detail">· ${esc(g.member.role)}</span>` : ''} <span class="pl-sec-count tabular">${g.items.length}</span></h2>
                ${key !== 'none' && g.member && g.items.some((r) => r.delegationStatus !== 'done') ? `<button type="button" class="pl-btn ghost sm" data-act="person-digest" data-person="${esc(g.who)}" data-person-key="${esc(key)}">Digest</button>` : ''}</div>
              <div class="pl-rows">${g.items.map((r) => dlRowHtml(r, now)).join('')}</div>
            </section>`
              )
              .join('')
          : '<div class="pl-empty"><h2>No assignments in this unit</h2><p>Choose All units or assign something new.</p></div>');
    } else {
      body = completedDelegated.length
        ? `<section class="pl-sec" data-dl-section="verified"><div class="pl-rows">${completedDelegated.map((r) => dlRowHtml(r, now)).join('')}</div></section>`
        : '<div class="pl-empty"><h2>Nothing verified yet</h2><p>Assignments you verify move here.</p></div>';
    }

    root.innerHTML = `${head}<div class="dl-body" id="dl-body" role="tabpanel" aria-labelledby="dl-tab-${viewMode}">${body}</div>`;
    root.setAttribute('data-count-verify', String(toVerify.length));
    root.setAttribute('data-count-followup', String(followUp.length + blocked.length));
    root.setAttribute('data-count-notsent', String(notSent.length));
    root.setAttribute('data-count-unassigned', String(unassigned.length));
  }

  // The picked member stays with the form only while the typed name is still theirs; chips show exactly one
  // choice. Returns the chosen member, or null.
  function dlSyncOwnerChips(nameInputId, idInputId, chipAttr, idAttr) {
    const name = document.getElementById(nameInputId)?.value?.trim() || '';
    const idInp = document.getElementById(idInputId);
    let member = idInp && idInp.value ? state.teamRoster.find((m) => m.id === idInp.value) : null;
    if (member && !rosterSameName(member.name, name)) member = null;
    if (!member) member = rosterUniqueByName(name) || null;
    if (idInp) idInp.value = member ? member.id : '';
    document.querySelectorAll(`[${chipAttr}]`).forEach((b) => {
      const bid = b.getAttribute(idAttr) || '';
      const on = member ? bid === member.id : !bid && name !== '' && rosterSameName(b.getAttribute(chipAttr), name);
      b.classList.toggle('active', on);
      b.setAttribute('aria-pressed', String(on));
    });
    return member;
  }

  function dlAssignSummary() {
    const member = dlSyncOwnerChips('del-studio-person', 'del-studio-person-id', 'data-studio-pick-person', 'data-studio-pick-id');
    const typed = document.getElementById('del-studio-person')?.value?.trim() || '';
    const person = member ? rosterLabel(member) : rosterNameCount(typed) > 1 ? `${typed}: pick which one` : typed;
    const pri = document.getElementById('del-studio-priority')?.value || 'p2';
    const wait = document.getElementById('del-studio-wait')?.value || 'today';
    const bu = document.getElementById('del-studio-bu')?.value || '';
    const due = { today: 'Due today 18:00', '1d': 'Due in 24 hours', tonight: 'Due tonight 20:30', '2d': 'Due in 48 hours', '7d': 'Due in 7 days', park: 'No due time' }[wait] || '';
    const priL = { p1: 'Critical', p2: 'High', p3: 'Normal' }[pri] || '';
    const buL = BHFIRMS_BUS.find((b) => b.id === bu)?.short || '';
    const el = document.getElementById('dl-assign-summary');
    if (el) el.textContent = [person ? `For ${person}` : 'Pick a person', due, `${priL} priority`, buL].filter(Boolean).join(' · ');
  }

  function dlOpenAssignSheet(prefill = {}) {
    const people = dlRosterPeople(state.reminders.filter(isDelegatedItem));
    // A chip is one person: team members carry their ID; an unconfirmed name shared by two members has no chip.
    const chips = people.filter((m) => !String(m.id || '').startsWith('inferred_') || rosterNameCount(m.name) < 2);
    const freqBus = getBusByFrequency();
    const body = `
      <form id="del-studio-form" class="dl-assign-form" autocomplete="off">
        <div class="pl-field">
          <label for="del-studio-person">Person</label>
          <input type="text" id="del-studio-person" class="pl-input" list="dl-people-list" value="${esc(prefill.person || '')}" placeholder="Name" required>
          <input type="hidden" id="del-studio-person-id" value="${esc(prefill.memberId || '')}">
          <datalist id="dl-people-list">${[...new Set(people.map((m) => m.name))].map((n) => `<option value="${esc(n)}"></option>`).join('')}</datalist>
          ${
            chips.length
              ? `<div class="pl-quick" role="group" aria-label="Team">${[
                  ...chips.slice(0, 8),
                  // Past the first eight, namesakes still get a chip: a shared name can only be bound by choosing.
                  ...chips.slice(8).filter((m) => rosterNameCount(m.name) > 1)
                ]
                  .map((m) => {
                    const mid = String(m.id || '').startsWith('inferred_') ? '' : m.id;
                    return `<button type="button" class="pl-chip" data-studio-pick-person="${esc(m.name)}" data-studio-pick-id="${esc(mid)}" data-studio-pick-bu="${esc(m.bu || '')}" aria-pressed="false">${esc(mid ? rosterLabel(m) : m.name)}</button>`;
                  })
                  .join('')}</div>`
              : ''
          }
        </div>
        <div class="pl-field">
          <label for="del-studio-title">Deliverable</label>
          <input type="text" id="del-studio-title" class="pl-input" value="${esc(prefill.title || '')}" placeholder="What needs to be delivered?" required>
        </div>
        <p class="pl-summary" id="dl-assign-summary" aria-live="polite"></p>
        <details class="dl-more">
          <summary>More options: due time, priority, unit and steps</summary>
          <div class="dl-more-grid">
            <div class="pl-field"><label for="del-studio-wait">Due</label>
              <select id="del-studio-wait" class="pl-input">
                <option value="today">Today 18:00</option><option value="1d">In 24 hours</option><option value="tonight">Tonight 20:30</option>
                <option value="2d">In 48 hours</option><option value="7d">In 7 days</option><option value="park">No due time</option>
              </select></div>
            <div class="pl-field"><label for="del-studio-priority">Priority</label>
              <select id="del-studio-priority" class="pl-input"><option value="p2">High</option><option value="p1">Critical</option><option value="p3">Normal</option></select></div>
            <div class="pl-field"><label for="del-studio-bu">Unit</label>
              <select id="del-studio-bu" class="pl-input"><option value="">Automatic</option>${freqBus.map((b) => `<option value="${b.id}"${prefill.bu === b.id ? ' selected' : ''}>${esc(b.short)}</option>`).join('')}</select></div>
            <div class="pl-field"><label for="del-studio-steps">Steps</label>
              <input type="text" id="del-studio-steps" class="pl-input" placeholder="Separate steps with |"></div>
          </div>
        </details>
        <div class="pl-sheet-foot">
          <p class="pl-summary">Assigning only tracks it here. WhatsApp opens after you check a preview.</p>
          <div class="pl-foot-row">
            <button type="submit" class="pl-btn secondary" data-studio-submit="assign">Assign and track</button>
            <button type="submit" class="pl-btn primary" data-studio-submit="whatsapp">Assign, then preview WhatsApp</button>
          </div>
        </div>
      </form>
    `;
    plOpenSheet('assign', 'Assign', body, { focus: prefill.person ? '#del-studio-title' : '#del-studio-person' });
    dlAssignSummary();
  }

  // Preview is read-only: a missing token lives only in this preview until WhatsApp is opened or the link copied.
  function dlOpenSharePreview(remId, isNudge = false) {
    const item = state.reminders.find((r) => r.id === remId);
    if (!item) return;
    if (!item.assigneeName) {
      openTeamRosterSheet({ pickForDraft: false, existingTaskId: item.id, showAddForm: state.teamRoster.length === 0 });
      return;
    }
    // Two team members share this name: never guess the recipient. The owner picks the person first.
    if (dlOwnerState(item) === 'ambiguous') {
      const same = state.teamRoster.filter((m) => String(m.name || '').trim().toLowerCase() === String(item.assigneeName).trim().toLowerCase());
      plOpenSheet(
        'share',
        'Choose who gets this',
        `
          <p class="pl-sheet-p">${same.length} team members are named <strong>${esc(item.assigneeName)}</strong>${same.some((m) => m.role) ? ` (${esc(same.map((m) => m.role || m.bu || 'no role').join(', '))})` : ''}. Choose the right person before anything is shared. Nothing was sent.</p>
          <div class="pl-sheet-foot"><div class="pl-foot-row">
            <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button>
            <button type="button" class="pl-btn primary" data-act="dl-pick-owner" data-id="${esc(item.id)}">Choose the person</button>
          </div></div>
        `,
        { sub: esc(item.title), focus: '[data-act="dl-pick-owner"]' }
      );
      state.dlShare = null;
      return;
    }
    const token = item.taskToken || randomToken(12);
    const share = buildDelegationShare(item, isNudge, token);
    // A nudge shows the last contact first, so the owner sees whether one is due at all.
    const lastShared = Number(item.ownerStatusAt || 0);
    const lastStaff = Number(item.staffUpdatedAt) || Date.parse(item.staffUpdatedAt || '') || 0;
    const body = `
      <dl class="pl-evidence">
        <div><dt>To</dt><dd>@${esc(item.assigneeName)}${share.member && share.member.role ? ` · ${esc(share.member.role)}` : ''}</dd></div>
        <div><dt>WhatsApp number</dt><dd class="tabular">${share.phone ? esc(share.member?.phone || share.phone) : 'None saved'}</dd></div>
        ${isNudge ? `<div><dt>Last contact</dt><dd class="tabular">${esc(lastShared ? `You shared ${dlRelTime(lastShared)}` : 'Not shared yet')} · ${esc(lastStaff ? `staff update ${dlRelTime(lastStaff)}` : 'no staff update yet')}</dd></div>` : ''}
        ${isNudge ? `<div><dt>Why now</dt><dd>${esc(dlFollowReason(item, Date.now()) || 'Your choice')}</dd></div>` : ''}
      </dl>
      ${
        share.phone
          ? ''
          : `<div class="pl-field dl-phone-field">
              <label for="dl-share-phone">Add ${esc(item.assigneeName)}'s WhatsApp number</label>
              <div class="pl-foot-row"><input type="tel" id="dl-share-phone" class="pl-input" placeholder="+961 3 123 456" inputmode="tel"><button type="button" class="pl-btn secondary" data-act="share-save-phone" data-id="${esc(item.id)}">Save number</button></div>
              <p class="pl-quiet">Without a number, WhatsApp asks you to choose the contact.</p>
            </div>`
      }
      <div class="pl-field"><span class="pl-field-label">Message</span><pre class="dl-msg" id="dl-share-msg">${esc(share.msg)}</pre></div>
      <div class="pl-field"><span class="pl-field-label">Staff status link</span><code class="dl-link" id="dl-share-link" tabindex="0">${esc(share.link)}</code>${item.taskToken ? '' : '<p class="pl-quiet">This new link works only after you open WhatsApp or copy it here.</p>'}</div>${navigator.onLine === false ? '<p class="pl-quiet">You are offline. The link starts working for staff after Planner syncs.</p>' : ''}
      <div class="pl-sheet-foot" id="dl-share-foot">
        <p class="pl-summary">Nothing is marked as sent until you confirm after WhatsApp opens.</p>
        <button type="button" class="pl-btn primary block" data-act="share-confirm" data-id="${esc(item.id)}">${share.phone ? 'Open WhatsApp' : 'Open WhatsApp and choose the contact'}</button>
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button>
          <button type="button" class="pl-btn secondary" data-act="copy-link" data-id="${esc(item.id)}">Copy link instead</button>
        </div>
      </div>
    `;
    plOpenSheet('share', isNudge ? 'Nudge on WhatsApp' : 'Share on WhatsApp', body, {
      sub: esc(item.title),
      focus: share.phone ? '[data-act="share-confirm"]' : '#dl-share-phone'
    });
    state.dlShare = { id: item.id, nudge: Boolean(isNudge), token, who: dlShareIdentity(item), msg: share.msg, waUrl: share.waUrl, opened: false, openedAt: 0, done: false };
  }

  // Who and which link a share is for: the stable member, the name, the number and the saved token. Two people
  // with the same name and no number produce the same message, so the text alone cannot tell them apart.
  function dlShareIdentity(item) {
    const member = findRosterMemberFor(item);
    return {
      memberId: member ? member.id : String(item.assigneeId || ''),
      name: String(item.assigneeName || '').trim().toLowerCase(),
      phone: (member?.phone || '').replace(/[^0-9]/g, ''),
      token: String(item.taskToken || '')
    };
  }

  // Re-checks the preview against current details; returns null and refreshes the preview if anything changed.
  function dlShareCheck(id, afterOpen = false) {
    const s = state.dlShare;
    if (!s || s.id !== id) return null;
    const item = state.reminders.find((r) => r.id === id);
    if (!item || item.completed || item.deleted || !item.assigneeName) {
      closeActiveSheet({ restoreFocus: false });
      showToast('This assignment changed. Nothing was sent.');
      return null;
    }
    // The same person and the same link on every path (Open, Open again, Copy, I sent it). Once WhatsApp opened
    // or the link was copied, the saved token must be the one handed off: an owner change, a rotated or a
    // revoked link means "I sent it" would describe another record, so nothing is marked and a fresh preview opens.
    const who = dlShareIdentity(item);
    const sameWho = Boolean(s.who) && who.memberId === s.who.memberId && who.name === s.who.name && who.phone === s.who.phone;
    const sameLink = s.opened ? who.token === s.token : who.token === s.who?.token || who.token === s.token;
    if (!sameWho || !sameLink) {
      const wasOpened = s.opened;
      dlOpenSharePreview(id, s.nudge);
      showToast(
        wasOpened
          ? 'The recipient or link changed after WhatsApp opened. Nothing was marked sent. Check the new preview.'
          : 'Details changed. Check the updated preview before opening WhatsApp.'
      );
      return null;
    }
    const share = buildDelegationShare(item, s.nudge, s.token);
    // Before opening, the text must match exactly. After opening, only the recipient must still match.
    if (afterOpen ? share.waUrl.split('?')[0] !== s.waUrl.split('?')[0] : share.msg !== s.msg || share.waUrl !== s.waUrl) {
      dlOpenSharePreview(id, s.nudge);
      showToast('Details changed. Check the updated preview before opening WhatsApp.');
      return null;
    }
    return { s, item };
  }

  function dlShareOpen(id) {
    const s = state.dlShare;
    if (!s || s.id !== id || Date.now() - s.openedAt < 1500) return; // double tap opens once
    const ok = dlShareCheck(id);
    if (!ok) return;
    if (provisionTaskToken(ok.item, s.token)) {
      saveLocalState();
      syncAll(ok.item).catch(() => {});
    }
    s.opened = true;
    s.openedAt = Date.now();
    window.open(s.waUrl, '_blank', 'noopener');
    const foot = document.getElementById('dl-share-foot');
    if (foot) {
      foot.innerHTML = `
        <p class="pl-summary" role="status">Did you send it in WhatsApp? Nothing is marked as sent until you confirm.</p>
        <button type="button" class="pl-btn primary block" data-act="share-sent" data-id="${esc(id)}">I sent it</button>
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-act="share-confirm" data-id="${esc(id)}">Open WhatsApp again</button>
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Not sent</button>
        </div>
      `;
      foot.querySelector('[data-act="share-sent"]')?.focus({ preventScroll: true });
    }
  }

  // "Copy link": copies the preview link (temporary token). The token is saved and synced only after the
  // clipboard accepts it and the assignment still matches the preview; a failed copy saves and claims nothing.
  function dlShareCopy(id) {
    const s = state.dlShare;
    if (!s || s.id !== id || s.copying) return;
    const ok = dlShareCheck(id);
    if (!ok) return;
    const url = getDelegationMagicUrl({ ...ok.item, taskToken: ok.item.taskToken || s.token });
    s.copying = true;
    const copyPromise = navigator.clipboard?.writeText
      ? navigator.clipboard.writeText(url).then(() => true, () => false)
      : Promise.resolve(false);
    copyPromise.then((copied) => {
      s.copying = false;
      if (state.dlShare !== s) return;
      dlShareAfterCopy(id, copied);
    });
  }

  function dlShareAfterCopy(id, copied) {
    const s = state.dlShare;
    if (!s || s.id !== id) return;
    const foot = document.getElementById('dl-share-foot');
    if (!copied) {
      if (foot) {
        foot.innerHTML = `
          <p class="pl-summary" role="alert">Could not copy the link on this device. Nothing was saved or marked as sent.</p>
          <button type="button" class="pl-btn primary block" data-act="share-confirm" data-id="${esc(id)}">Open WhatsApp instead</button>
          <div class="pl-foot-row">
            <button type="button" class="pl-btn secondary" data-act="copy-link" data-id="${esc(id)}">Try copying again</button>
            <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button>
          </div>
        `;
        foot.querySelector('[data-act="share-confirm"]')?.focus({ preventScroll: true });
      }
      return;
    }
    // The owner or details may have changed while the clipboard was working: re-check before saving the link.
    const ok = dlShareCheck(id);
    if (!ok) return;
    if (ok.item.taskToken && ok.item.taskToken !== s.token) {
      dlOpenSharePreview(id, s.nudge);
      showToast('This link changed. Check the updated preview and copy again.');
      return;
    }
    if (provisionTaskToken(ok.item, s.token)) {
      saveLocalState();
      syncAll(ok.item).catch(() => {});
    }
    s.opened = true;
    s.openedAt = Date.now();
    s.via = 'link';
    if (foot) {
      foot.innerHTML = `
        <p class="pl-summary" role="status">Link copied. Did you send it? Nothing is marked as sent until you confirm.</p>
        <button type="button" class="pl-btn primary block" data-act="share-sent" data-id="${esc(id)}">I sent it</button>
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-act="share-confirm" data-id="${esc(id)}">Open WhatsApp instead</button>
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Not sent</button>
        </div>
      `;
      foot.querySelector('[data-act="share-sent"]')?.focus({ preventScroll: true });
    }
  }

  function dlShareSent(id) {
    const s = state.dlShare;
    if (!s || s.id !== id || !s.opened || s.done) return;
    const ok = dlShareCheck(id, true);
    if (!ok) return;
    if (plGuardReview([id])) return;
    s.done = true;
    const item = ok.item;
    plRecordUndo([item], s.nudge ? 'Nudge' : 'Share');
    item.isDelegated = true;
    // Only an unsent assignment moves to "shared"; newer staff progress (seen, working, done) is kept.
    if (!item.delegationStatus || item.delegationStatus === 'assigned') item.delegationStatus = 'sent';
    item.ownerStatusAt = Date.now();
    item.updatedAt = Date.now();
    plStampUndo([item]);
    saveLocalState();
    closeActiveSheet({ restoreFocus: false });
    renderAll();
    syncAll(item).catch(() => {});
    showToast(s.nudge ? `Nudge to ${item.assigneeName} recorded` : `Marked as shared with ${item.assigneeName}`, { undo: true });
    document.querySelector(`[data-act="open-workbench"][data-id="${CSS.escape(id)}"]`)?.focus({ preventScroll: true });
  }

  function dlOpenDigestPreview(personRef) {
    const first = buildDigestShare(personRef, {});
    if (!first) return;
    if (first.ambiguous) {
      showToast(`Two team members are named ${first.targetName}. Open a person from People to send their digest.`);
      return;
    }
    if (!first.items.length) {
      showToast(`Nothing to follow up with ${first.targetName}`);
      return;
    }
    const tokens = {};
    for (const it of first.items) if (!it.taskToken) tokens[it.id] = randomToken(12);
    const d = buildDigestShare(first.key || personRef, tokens);
    const lastContact = Math.max(0, ...d.items.map((it) => Number(it.ownerStatusAt || 0)));
    const lastUpdate = Math.max(0, ...d.items.map((it) => Number(it.staffUpdatedAt) || Date.parse(it.staffUpdatedAt || '') || 0));
    const body = `
      <dl class="pl-evidence">
        <div><dt>To</dt><dd>@${esc(d.targetName)}${d.member && d.member.role ? ` · ${esc(d.member.role)}` : ''}</dd></div>
        <div><dt>WhatsApp number</dt><dd class="tabular">${d.phone ? esc(d.member?.phone || d.phone) : 'None saved; WhatsApp asks for the contact'}</dd></div>
        <div><dt>Last contact</dt><dd class="tabular">${esc(lastContact ? `You shared ${dlRelTime(lastContact)}` : 'Not shared yet')} · ${esc(lastUpdate ? `staff update ${dlRelTime(lastUpdate)}` : 'no staff update')}</dd></div>
        <div><dt>Assignments</dt><dd class="tabular">${d.items.length}</dd></div>
      </dl>
      <div class="pl-field">
        <span class="pl-field-label">Message</span>
        <pre class="dl-msg" id="dl-digest-msg">${esc(d.msg)}</pre>
        <button type="button" class="pl-link-btn" data-act="digest-edit">Edit message</button>
      </div>
      <div class="pl-sheet-foot" id="dl-digest-foot">
        <p class="pl-summary">Nothing is marked as sent until you confirm after WhatsApp opens.</p>
        <button type="button" class="pl-btn primary block" data-act="digest-confirm">Open WhatsApp</button>
        <div class="pl-foot-row"><button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button></div>
      </div>
    `;
    plOpenSheet('share', `Digest for ${esc(d.targetName)}`, body, { focus: '[data-act="digest-confirm"]' });
    state.dlDigest = { person: d.key || personRef, name: d.targetName, phone: d.phone, tokens, ids: d.items.map((i) => i.id).join(','), msg: d.msg, waUrl: d.waUrl, opened: false, openedAt: 0, done: false };
  }

  // The digest text can be edited before WhatsApp opens; the recipient and the listed assignments cannot.
  function dlDigestEdit() {
    const g = state.dlDigest;
    const pre = document.getElementById('dl-digest-msg');
    if (!g || !pre || document.getElementById('dl-digest-edit')) return;
    const ta = document.createElement('textarea');
    ta.id = 'dl-digest-edit';
    ta.className = 'pl-input dl-msg-edit';
    ta.rows = 8;
    ta.setAttribute('aria-label', `Digest message for ${g.name}`);
    ta.value = g.edited || g.msg;
    pre.replaceWith(ta);
    document.querySelector('#sheet-body [data-act="digest-edit"]')?.remove();
    ta.focus();
  }

  function dlDigestCheck(afterOpen = false) {
    const g = state.dlDigest;
    if (!g) return null;
    const d = buildDigestShare(g.person, g.tokens);
    if (!d || !d.items.length) {
      closeActiveSheet({ restoreFocus: false });
      showToast('No active assignments left. Nothing was sent.');
      return null;
    }
    const sameItems = d.items.map((i) => i.id).join(',') === g.ids;
    // After WhatsApp opened, "I sent it" records only what was opened: the same person, number and links.
    const sentTo = g.sentTo;
    const sameRecipient =
      !afterOpen ||
      (sentTo &&
        d.key === sentTo.key &&
        d.phone === sentTo.phone &&
        (d.member?.id || '') === sentTo.memberId &&
        String(d.targetName || '').trim().toLowerCase() === sentTo.name);
    const sameLinks = !afterOpen || (sentTo && d.items.every((it) => it.taskToken && it.taskToken === sentTo.tokens[it.id]));
    if (afterOpen && sameItems && (!sameRecipient || !sameLinks)) {
      dlOpenDigestPreview(g.person);
      showToast('The recipient or links changed after WhatsApp opened. Nothing was marked sent. Check the digest again.');
      return null;
    }
    if (afterOpen ? !sameItems : !sameItems || d.msg !== g.msg || d.waUrl !== g.waUrl || d.phone !== g.phone) {
      dlOpenDigestPreview(g.person);
      showToast('Assignments changed. Check the updated digest before opening WhatsApp.');
      return null;
    }
    return { g, d };
  }

  function dlDigestOpen() {
    const g = state.dlDigest;
    if (!g || Date.now() - g.openedAt < 1500) return;
    const ok = dlDigestCheck();
    if (!ok) return;
    let minted = false;
    for (const it of ok.d.items) if (provisionTaskToken(it, g.tokens[it.id])) minted = true;
    if (minted) {
      saveLocalState();
      syncAll(ok.d.items[0]).catch(() => {});
    }
    g.opened = true;
    g.openedAt = Date.now();
    g.sentTo = {
      key: ok.d.key,
      name: String(ok.d.targetName || '').trim().toLowerCase(),
      phone: ok.d.phone,
      memberId: ok.d.member?.id || '',
      tokens: Object.fromEntries(ok.d.items.map((it) => [it.id, it.taskToken]))
    };
    // An edited message goes to the same recipient; only the text differs from the preview.
    const edited = document.getElementById('dl-digest-edit')?.value;
    if (typeof edited === 'string' && edited.trim()) g.edited = edited;
    const url = g.edited && g.edited !== g.msg ? `${g.waUrl.split('?')[0]}?text=${encodeURIComponent(g.edited)}` : g.waUrl;
    window.open(url, '_blank', 'noopener');
    const foot = document.getElementById('dl-digest-foot');
    if (foot) {
      foot.innerHTML = `
        <p class="pl-summary" role="status">Did you send the digest in WhatsApp? Nothing is marked as sent until you confirm.</p>
        <button type="button" class="pl-btn primary block" data-act="digest-sent">I sent it</button>
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-act="digest-confirm">Open WhatsApp again</button>
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Not sent</button>
        </div>
      `;
      foot.querySelector('[data-act="digest-sent"]')?.focus({ preventScroll: true });
    }
  }

  function dlDigestSent() {
    const g = state.dlDigest;
    if (!g || !g.opened || g.done) return;
    const ok = dlDigestCheck(true);
    if (!ok) return;
    if (plGuardReview(ok.d.items.map((it) => it.id))) return;
    g.done = true;
    const items = ok.d.items;
    plRecordUndo(items, 'Digest');
    const now = Date.now();
    for (const it of items) {
      if (!it.delegationStatus || it.delegationStatus === 'assigned') it.delegationStatus = 'sent';
      it.ownerStatusAt = now;
      it.updatedAt = now;
    }
    plStampUndo(items);
    saveLocalState();
    closeActiveSheet({ restoreFocus: false });
    renderAll();
    syncAll(items[0]).catch(() => {});
    showToast(`Digest to ${g.name || g.person} recorded`, { undo: true });
  }

  // Wave 3 actions (Tasks, Delegation, sharing). Returns true when handled.
  /* ============================================================================
     WAVE 6: OPT-IN ROUTINES, PRIVATE SHARED DRAFTS, EXACT NOTIFICATION ROUTES AND INSTALL OFFER
     Routines are off until tested and turned on. They run only while Planner is open (on open, on return and
     at the evening close), prepare a suggestion inside Planner and never move, send, complete, verify or delete
     anything, and never notify. Shared text and old ?ingest links open a private draft that is saved only when
     the owner adds it.
     ============================================================================ */
  const RT_IDS = ['fajr', 'promises', 'park'];
  const RT_COPY = {
    fajr: {
      name: 'Morning draft after Fajr',
      example: 'Review a 45 min draft. Fixed plans stay put.'
    },
    promises: {
      name: 'Unresolved promises at close',
      example: 'At daily review, lists shared assignments still waiting, including reports that need your review.'
    },
    park: {
      name: 'Park a series after two deferrals',
      example: 'After you put off the same repeating plan two times, asks whether to park the series. Dates stay as they are.'
    }
  };
  const RT_QUIET = [null, ['22:00', '07:00'], ['21:00', '06:00']];
  let plRoutines = null;

  function plRoutinesState() {
    const A = window.PlannerAutomation;
    if (!A) return null;
    const owner = plFitOwnerTag();
    if (!plRoutines || plRoutines.owner !== owner) {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(ROUTINES_KEY) || 'null');
      } catch {}
      plRoutines = A.open(saved, owner);
    }
    return plRoutines;
  }

  function plRoutinesSave(next) {
    if (!next || plOwnerBlocked) return;
    plRoutines = next;
    try {
      localStorage.setItem(ROUTINES_KEY, JSON.stringify(next));
    } catch {
      plStorageError = true;
    }
  }

  function plRoutineCtx(event) {
    const model = plModel(Date.now());
    let fajrAt = NaN;
    try {
      fajrAt = computeShiaPrayerTimesForDate(model.tIso).fajr.epochMs;
    } catch {}
    return { event, model, fajrAt, fit: plFitOptions(45, {}, model) };
  }

  function plRoutineActivityText(e) {
    const name = RT_COPY[e.rule]?.name || 'Routine';
    const n = Number(e.count || 0);
    const words = {
      enabled: 'turned on',
      disabled: 'turned off',
      paused: 'paused',
      resumed: 'resumed',
      updated: 'settings changed',
      deleted: 'deleted',
      suppressed: 'hidden until later',
      prepared: `prepared a suggestion (${n} plan${n === 1 ? '' : 's'})`,
      deferred: `counted a deferral (${n} of 2)`,
      parked: 'parked the series'
    };
    return `${name}: ${words[e.action] || e.action}`;
  }

  function plRefreshPlanningAfterSync() {
    plRunRoutines('resume');
    if (state.plFit && window.PlannerProposal && Number.isFinite(state.plFit.allowance)) {
      try {
        state.plFit.preview = window.PlannerProposal.propose(plFitOptions(state.plFit.allowance, state.plFit));
      } catch {}
    }
  }

  // Evaluates enabled routines for this owner. Suggestions are shown in Planner only; fresh ones are announced once.
  function plRunRoutines(event) {
    const A = window.PlannerAutomation;
    if (!A || plOwnerBlocked || !isStoreKeyShape(CLOUD_KEY)) return [];
    const s = plRoutinesState();
    if (!s || !Object.values(s.rules || {}).some((r) => r && r.enabled)) {
      state.rtSuggestions = [];
      return [];
    }
    let res;
    try {
      res = A.evaluate(s, plRoutineCtx(event));
    } catch {
      return [];
    }
    if (res.state !== s) plRoutinesSave(res.state);
    const evaluated = event === 'close' ? ['promises'] : ['fajr', 'park'];
    // A suggestion with nothing in it (no plan fits) is not shown or announced.
    const useful = res.suggestions.filter((x) => Array.isArray(x.ids) && x.ids.length);
    state.rtSuggestions = [...(state.rtSuggestions || []).filter((x) => !evaluated.includes(x.rule)), ...useful];
    const fresh = useful.filter((x) => x.fresh);
    if (fresh.length) plAnnounce(`Routine suggestion: ${fresh.map(plRoutineSuggestionText).join(' ')}`);
    return useful;
  }

  function plRoutineSuggestionText(x) {
    const n = x.ids.length;
    if (x.rule === 'fajr') return `A ${x.allowance || 45} min draft is ready from ${n} earlier plan${n === 1 ? '' : 's'}. Nothing moves until you apply it.`;
    if (x.rule === 'promises') return `${n} shared assignment${n === 1 ? '' : 's'} still open.`;
    const first = state.reminders.find((r) => r.id === x.ids[0]);
    return `“${first ? first.title : 'A repeating plan'}” was put off twice. Park the series?`;
  }

  // Day cards for prepared suggestions. Review opens the usual preview; Not today hides it for the rest of the day.
  function plRoutineCardsHtml() {
    const list = (state.rtSuggestions || []).filter((x) => x.rule !== 'promises' && !(x.rule === 'fajr' && state.plFit));
    return list
      .map(
        (x) => `
        <section class="rt-suggest" data-rule="${esc(x.rule)}" aria-label="${esc(RT_COPY[x.rule]?.name || 'Routine')}">
          <p class="rt-suggest-k">Routine · ${esc(RT_COPY[x.rule]?.name || '')}</p>
          <p class="rt-suggest-t">${esc(plRoutineSuggestionText(x))}</p>
          <div class="rt-suggest-acts">
            <button type="button" class="pl-btn primary sm" data-act="routine-review" data-key="${esc(x.key)}">${x.rule === 'fajr' ? 'Review draft' : 'Review'}</button>
            <button type="button" class="pl-btn ghost sm" data-act="routine-dismiss" data-key="${esc(x.key)}" data-period="2h">Later (2h)</button>
            <button type="button" class="pl-btn ghost sm" data-act="routine-dismiss" data-key="${esc(x.key)}">Not today</button>
            <button type="button" class="pl-btn ghost sm" data-act="routine-dismiss" data-key="${esc(x.key)}" data-period="7d">7 days</button>
          </div>
        </section>`
      )
      .join('');
  }

  // The visible, restrained entry: one quiet row at the end of Today.
  function plRoutinesEntryHtml() {
    const s = plRoutinesState();
    if (!s) return '';
    const rules = s.rules || {};
    const on = RT_IDS.filter((id) => rules[id]?.enabled && !rules[id].paused).length;
    const paused = RT_IDS.filter((id) => rules[id]?.enabled && rules[id].paused).length;
    const sum = on ? `${on} on` : paused ? `${paused} paused` : 'Off';
    const aiSum = typeof plAiPrefs === 'function' && plAiPrefs().optIn ? 'Opted in' : 'Local';
    return `
      <div class="pl-routines-row">
        <button type="button" class="pl-link-btn pl-routines-btn" data-act="routines" aria-haspopup="dialog">${plIcon('clock', 'sm')}<span>Routines</span><span class="pl-routines-sum">${esc(sum)}</span></button>
        <button type="button" class="pl-link-btn pl-routines-btn" data-act="ai-assist" aria-haspopup="dialog">${plIcon('tools', 'sm')}<span>Assistant</span><span class="pl-routines-sum">${esc(aiSum)}</span></button>
        ${plInstallOfferHtml()}
      </div>`;
  }

  function plRoutineCardHtml(id, s) {
    const A = window.PlannerAutomation;
    const p = A.preview(id, null, s) || {};
    const rule = s.rules[id];
    const enabled = Boolean(rule?.enabled);
    const paused = Boolean(rule?.paused);
    const status = !enabled ? 'Off' : paused ? 'Paused' : 'On';
    const quiet = rule?.quiet;
    const tested = Boolean(state.rtTested && state.rtTested[id]);
    const sample = state.rtSample && state.rtSample[id];
    let when = p.trigger || '';
    if (id === 'fajr') {
      try {
        when += ` (Fajr ${computeShiaPrayerTimesForDate(todayIso()).fajr.time24} today)`;
      } catch {}
    }
    const qIdx = RT_QUIET.findIndex((q) => JSON.stringify(q) === JSON.stringify(quiet || null));
    return `
      <section class="rt-card" data-rule="${id}" aria-labelledby="rt-h-${id}">
        <div class="rt-head"><h3 class="rt-name" id="rt-h-${id}">${esc(RT_COPY[id].name)}</h3><span class="rt-status is-${status.toLowerCase()}">${status}</span></div>
        <dl class="pl-evidence rt-facts">
          <div><dt>When</dt><dd>${esc(when)}</dd></div>
          <div><dt>Looks at</dt><dd>${esc(p.scope || '')}</dd></div>
          <div><dt>Example</dt><dd>${esc(RT_COPY[id].example)}</dd></div>
          <div><dt>Quiet hours</dt><dd class="tabular">${quiet ? `${esc(quiet[0])}–${esc(quiet[1])}` : 'None'}</dd></div>
          <div><dt>Last run</dt><dd>${p.lastRun ? esc(plFreshness(p.lastRun)) : 'Never run'}</dd></div>
        </dl>
        ${sample ? `<p class="rt-sample" role="status">${esc(sample)}</p>` : ''}
        <div class="rt-acts">
          <button type="button" class="pl-btn secondary sm" data-act="routine-test" data-rule="${id}">Test on today's plans</button>
          ${
            !enabled
              ? `<button type="button" class="pl-btn primary sm" data-act="routine-enable" data-rule="${id}"${tested ? '' : ` disabled aria-describedby="rt-need-test-${id}"`}>Turn on</button>${tested ? '' : `<span class="rt-hint" id="rt-need-test-${id}">Test it first</span>`}`
              : paused
                ? `<button type="button" class="pl-btn primary sm" data-act="routine-resume" data-rule="${id}">Resume</button>`
                : `<button type="button" class="pl-btn secondary sm" data-act="routine-pause" data-rule="${id}">Pause</button>`
          }
          <button type="button" class="pl-btn ghost sm" data-act="routine-quiet" data-rule="${id}" aria-label="Quiet hours for ${esc(RT_COPY[id].name)}: ${quiet ? `${esc(quiet[0])} to ${esc(quiet[1])}` : 'none'}. Change">Quiet hours: ${qIdx > 0 ? `${esc(quiet[0])}–${esc(quiet[1])}` : 'none'}</button>
          ${rule ? `<button type="button" class="pl-btn ghost sm" data-act="routine-delete" data-rule="${id}">Delete</button>` : ''}
        </div>
      </section>`;
  }

  function plOpenRoutinesSheet(focusSel = '') {
    const s = plRoutinesState();
    if (!s) {
      showToast('Routines are not available in this version.');
      return;
    }
    const body = `
      <p class="pl-sheet-p">Routines suggest changes while Planner is open on this device. You choose what to apply.</p>
      ${RT_IDS.map((id) => plRoutineCardHtml(id, s)).join('')}
      ${plActivityHtml()}
    `;
    plOpenSheet('routines', 'Routines', body, { sub: 'Test each one on today’s plans before turning it on', focus: focusSel || '[data-act="routine-test"]' });
  }

  function plTestRoutine(id) {
    const A = window.PlannerAutomation;
    const s = plRoutinesState();
    if (!A || !s) return;
    const ctx = plRoutineCtx(id === 'promises' ? 'close' : 'open');
    // A test shows what the routine would prepare today, as if it ran after Fajr. It saves nothing.
    if (id === 'fajr') ctx.fajrAt = Math.min(Number.isFinite(ctx.fajrAt) ? ctx.fajrAt : ctx.model.now, ctx.model.now);
    let sug = null;
    try {
      sug = (A.preview(id, ctx, s)?.suggestions || []).find((x) => x.ids && x.ids.length) || null;
    } catch {}
    const titles = (ids) => ids.map((x) => state.reminders.find((r) => r.id === x)?.title).filter(Boolean).slice(0, 3).join(', ');
    let text;
    if (id === 'fajr') {
      text = sug
        ? `Sample preview on today's plans: a ${sug.allowance || 45} min draft with ${sug.ids.length} plan${sug.ids.length === 1 ? '' : 's'}: ${titles(sug.ids)}. Nothing changed.`
        : "Sample preview on today's plans: no flexible earlier plan fits a 45 min draft today, so no draft would be prepared. Nothing changed.";
    } else if (id === 'promises') {
      text = sug
        ? `Sample preview at today's close: ${sug.ids.length} promise${sug.ids.length === 1 ? '' : 's'} still open: ${titles(sug.ids)}. Nothing changed.`
        : "Sample preview at today's close: no shared assignment is waiting. Nothing changed.";
    } else {
      text = sug
        ? `Sample preview: would ask whether to park “${titles(sug.ids)}”. Nothing changed.`
        : 'Sample preview: no repeating plan has been put off twice yet, so nothing would be asked today. Nothing changed.';
    }
    state.rtTested = { ...(state.rtTested || {}), [id]: true };
    state.rtSample = { ...(state.rtSample || {}), [id]: text };
    plOpenRoutinesSheet(`[data-act="routine-enable"][data-rule="${id}"], [data-act="routine-pause"][data-rule="${id}"], [data-act="routine-resume"][data-rule="${id}"]`);
    plAnnounce(text);
  }

  function plConfigureRoutine(id, change, focusAct) {
    const A = window.PlannerAutomation;
    const s = plRoutinesState();
    if (!A || !s || plOwnerBlocked) return;
    plRoutinesSave(A.configure(s, id, change, Date.now()));
    plRunRoutines('resume');
    plOpenRoutinesSheet(focusAct ? `[data-act="${focusAct}"][data-rule="${id}"]` : '');
    renderPlanningView();
  }

  // A deferral the owner made explicitly (a move to a later day) counts towards the park routine.
  function plRoutineDeferred(item, fromIso, toIso) {
    const A = window.PlannerAutomation;
    const s = plRoutinesState();
    if (!A || !s || !item || !fromIso || !toIso || toIso <= fromIso) return;
    const next = A.defer(s, item, `move:${item.id}:${fromIso}:${toIso}:${Date.now()}`, Date.now());
    if (next !== s) plRoutinesSave(next);
  }

  /* ---------- Private shared drafts ---------- */
  function plReadShareFragment() {
    const m = String(location.hash || '').match(/(?:^#|&)planner-share=([^&]*)/);
    if (!m) return '';
    try {
      return decodeURIComponent(m[1]).slice(0, 1500);
    } catch {
      return '';
    }
  }

  // Shared text becomes the capture draft on this device only: not saved as a plan, not synced, not uploaded.
  // An earlier unsaved draft is kept and can be brought back. Focus stays in the draft for editing.
  function plOpenSharedDraft(text) {
    const inp = document.getElementById('capture-input');
    const clean = String(text || '').slice(0, 1500);
    if (!inp || !clean.trim()) return;
    let prior = '';
    try {
      prior = (inp.value || localStorage.getItem(CAPTURE_DRAFT_KEY) || '').trim();
    } catch {}
    if (prior && prior !== clean.trim()) {
      state.capturePrev = prior;
      try {
        localStorage.setItem(CAPTURE_PREV_KEY, prior.slice(0, 1500));
      } catch {}
    }
    inp.value = clean;
    state.draft.text = clean;
    persistCaptureDraft(clean);
    inp.dispatchEvent(new Event('input', { bubbles: true }));
    plRenderShareNote(true);
    setTimeout(() => {
      try {
        inp.focus({ preventScroll: true });
        inp.setSelectionRange(inp.value.length, inp.value.length);
      } catch {}
    }, 0);
  }

  function plRenderShareNote(show) {
    let note = document.getElementById('capture-share-note');
    if (!show) {
      note?.remove();
      return;
    }
    if (!note) {
      const anchor = document.getElementById('capture-input-shell')?.closest('form') || document.getElementById('capture-input-shell');
      if (!anchor) return;
      note = document.createElement('p');
      note.id = 'capture-share-note';
      note.className = 'capture-share-note';
      anchor.insertAdjacentElement('afterend', note);
    }
    let prev = state.capturePrev || '';
    if (!prev) {
      try {
        prev = localStorage.getItem(CAPTURE_PREV_KEY) || '';
      } catch {}
    }
    note.innerHTML = `<span>Shared text is a private draft on this device. Nothing is saved or sent until you add it.</span>${prev ? '<button type="button" class="pl-link-btn" data-act="capture-prev-restore">Use your earlier draft instead</button>' : ''}`;
  }

  /* ---------- Notification routes ---------- */
  let plLastNav = { sig: '', at: 0 };
  // Lands on the exact plan (its details open), or explains why it cannot and shows a usable task list.
  function plNavToTask(taskId) {
    const id = String(taskId || '');
    if (!id) return 'none';
    const r = state.reminders.find((x) => x.id === id);
    state.activeTab = 'tasks';
    if (!r || r.deleted) {
      state.navNotice = { kind: 'missing', at: Date.now() };
      renderAll();
      plAnnounce('That plan was not found on this device.');
      return 'missing';
    }
    if (r.completed) {
      state.navNotice = { kind: 'done', title: r.title, doneAt: Number(r.completedAt || r.updatedAt || 0), at: Date.now() };
      renderAll();
      plAnnounce(`${r.title} is already done.`);
      return 'done';
    }
    state.navNotice = null;
    renderAll();
    openTaskWorkbenchSheet(id);
    return 'open';
  }

  function plNavNoticeHtml() {
    const n = state.navNotice;
    if (!n || Date.now() - Number(n.at || 0) > 10 * 60000) return '';
    const text =
      n.kind === 'done'
        ? `“${n.title}” is already done${n.doneAt ? ` (finished ${plFreshness(n.doneAt)})` : ''}. Your open plans are below, and it is listed under Done.`
        : 'That plan was not found on this device. It may have been deleted or belong to another sign-in. Your open plans are below.';
    return `
      <div class="pl-live tk-nav-notice" id="tk-nav-notice" role="status">
        ${plIcon('alert')}
        <span class="pl-live-text">${esc(text)}</span>
        <button type="button" class="pl-icon-btn" data-act="nav-notice-dismiss" aria-label="Dismiss">${plIcon('x')}</button>
      </div>`;
  }

  // One tap can arrive both as a message and as a stored route: the same route within a few seconds opens once.
  function plNavOnce(sig) {
    const now = Date.now();
    if (plLastNav.sig === sig && now - plLastNav.at < 5000) return false;
    plLastNav = { sig, at: now };
    return true;
  }

  /* ---------- Install offer ---------- */
  const OPEN_DAYS_KEY = 'theo_cmd_open_days_v1';
  const INSTALL_DISMISS_KEY = 'theo_cmd_install_dismissed_v1';
  function plNoteOpenDay() {
    try {
      const days = JSON.parse(localStorage.getItem(OPEN_DAYS_KEY) || '[]');
      const list = Array.isArray(days) ? days.filter((d) => /^\d{4}-\d{2}-\d{2}$/.test(d)) : [];
      if (!list.includes(todayIso())) localStorage.setItem(OPEN_DAYS_KEY, JSON.stringify([...list, todayIso()].slice(-5)));
    } catch {}
  }

  // Offered after use on three different days, only where installing is possible: the browser's own prompt,
  // or Safari on iPhone and iPad (Add to Home Screen). Never inside the installed app.
  function plInstallOfferKind() {
    if (isStandalone()) return '';
    try {
      const days = JSON.parse(localStorage.getItem(OPEN_DAYS_KEY) || '[]');
      if (!Array.isArray(days) || days.length < 3) return '';
      if (Number(localStorage.getItem(INSTALL_DISMISS_KEY) || 0) > Date.now()) return '';
    } catch {
      return '';
    }
    if (window.plannerInstallPrompt) return 'prompt';
    const ua = navigator.userAgent || '';
    if (/iPhone|iPad|iPod/.test(ua) && /Safari/.test(ua) && !/CriOS|FxiOS|EdgiOS/.test(ua)) return 'ios';
    return '';
  }

  function plInstallOfferHtml() {
    if (!plInstallOfferKind()) return '';
    return `<span class="pl-install"><button type="button" class="pl-link-btn" data-act="install-app">Install Planner</button><button type="button" class="pl-icon-btn" data-act="install-dismiss" aria-label="Not now">${plIcon('x')}</button></span>`;
  }

  async function plInstallApp() {
    const p = window.plannerInstallPrompt;
    if (p && typeof p.prompt === 'function') {
      try {
        await p.prompt();
        const choice = await p.userChoice;
        if (choice && choice.outcome === 'accepted') window.plannerInstallPrompt = null;
      } catch {}
      renderPlanningView();
      return;
    }
    plOpenSheet(
      'install',
      'Install Planner',
      '<p class="pl-sheet-p">In Safari, tap Share, then Add to Home Screen. Planner then opens on its own, keeps working offline and can show alerts once you enable them.</p><div class="pl-foot-row"><button type="button" class="pl-btn secondary" data-act="sheet-cancel">Close</button></div>'
    );
  }

  function w6HandleAct(act, btn) {
    const rule = btn.getAttribute('data-rule') || '';
    const key = btn.getAttribute('data-key') || '';
    switch (act) {
      case 'sync-retry':
        syncAll().catch(() => {});
        return true;
      case 'recovery-open':
        plOpenRecoverySheet(btn.getAttribute('data-id') || '');
        return true;
      case 'recovery-resolve':
        plResolveReview(key, btn.getAttribute('data-choice') || '');
        return true;
      case 'routines':
        plOpenRoutinesSheet();
        return true;
      case 'routine-test':
        if (RT_IDS.includes(rule)) plTestRoutine(rule);
        return true;
      case 'routine-enable':
        if (!RT_IDS.includes(rule)) return true;
        if (!(state.rtTested && state.rtTested[rule])) {
          showToast('Test it on today’s plans first.');
          return true;
        }
        plConfigureRoutine(rule, { enabled: true, paused: false }, 'routine-pause');
        return true;
      case 'routine-pause':
        if (RT_IDS.includes(rule)) plConfigureRoutine(rule, { paused: true }, 'routine-resume');
        return true;
      case 'routine-resume':
        if (RT_IDS.includes(rule)) plConfigureRoutine(rule, { paused: false }, 'routine-pause');
        return true;
      case 'routine-quiet': {
        if (!RT_IDS.includes(rule)) return true;
        const cur = plRoutinesState()?.rules?.[rule]?.quiet || null;
        const i = RT_QUIET.findIndex((q) => JSON.stringify(q) === JSON.stringify(cur));
        plConfigureRoutine(rule, { quiet: RT_QUIET[(i + 1) % RT_QUIET.length] }, 'routine-quiet');
        return true;
      }
      case 'routine-delete': {
        const A = window.PlannerAutomation;
        const s = plRoutinesState();
        if (!A || !s || !RT_IDS.includes(rule)) return true;
        plRoutinesSave(A.remove(s, rule, Date.now()));
        state.rtSuggestions = (state.rtSuggestions || []).filter((x) => x.rule !== rule);
        if (state.rtTested) delete state.rtTested[rule];
        plOpenRoutinesSheet();
        renderPlanningView();
        showToast(`${RT_COPY[rule].name} deleted. It is off until you set it up again.`);
        return true;
      }
      case 'routine-review': {
        const x = (state.rtSuggestions || []).find((s2) => s2.key === key);
        if (!x) return true;
        if (x.rule === 'fajr') {
          plFitPropose(x.allowance || 45);
          renderPlanningView();
          const card = document.getElementById('pl-fit');
          card?.scrollIntoView({ block: 'nearest', behavior: plReducedMotion() ? 'auto' : 'smooth' });
          card?.querySelector('[data-act="fit-apply"], [data-act="fit-cancel"]')?.focus({ preventScroll: true });
        } else if (x.rule === 'park') {
          const members = (x.ids || [])
            .map((id2) => state.reminders.find((r) => r.id === id2 && !r.deleted && !r.completed && r.kind !== 'parked'))
            .filter(Boolean);
          if (!members.length) {
            state.rtSuggestions = (state.rtSuggestions || []).filter((s2) => s2.key !== key);
            renderPlanningView();
            return true;
          }
          const changes = members.map((r) => ({
            id: r.id,
            title: r.title,
            from: itemIsoDate(r) ? plShortDate(itemIsoDate(r)) : 'Active',
            to: 'Someday',
            date: '',
            slot: ''
          }));
          state.plPreview = {
            kind: 'routine-park',
            ruleKey: x.key,
            label: `Park ${changes.length}`,
            done: `Parked ${changes.length} plan${changes.length === 1 ? '' : 's'} under Someday`,
            changes
          };
          plOpenBulkPreview(
            `Park ${changes.length === 1 ? `“${members[0].title}”` : `${changes.length} plans in this series`}?`,
            'Moves this repeating series to Someday with no date. Nothing changes until you confirm.',
            [],
            `Park ${changes.length === 1 ? 'series' : `all ${changes.length}`}`
          );
        } else if (x.ids[0]) {
          openTaskWorkbenchSheet(x.ids[0]);
        }
        return true;
      }
      case 'routine-dismiss': {
        const A = window.PlannerAutomation;
        const s = plRoutinesState();
        if (!A || !s) return true;
        const period = btn.getAttribute('data-period') || 'today';
        const nowTs = Date.now();
        let untilTs;
        if (period === '2h') {
          untilTs = nowTs + 2 * 3600000;
        } else if (period === '7d') {
          untilTs = nowTs + 7 * 86400000;
        } else {
          const end = new Date(nowTs);
          end.setHours(23, 59, 59, 999);
          untilTs = end.getTime();
        }
        plRoutinesSave(A.suppress(s, key, untilTs, nowTs));
        state.rtSuggestions = (state.rtSuggestions || []).filter((s2) => s2.key !== key);
        renderPlanningView();
        document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'nav-notice-dismiss':
        state.navNotice = null;
        renderTasksView();
        return true;
      case 'capture-prev-restore': {
        let prev = state.capturePrev || '';
        try {
          prev = prev || localStorage.getItem(CAPTURE_PREV_KEY) || '';
          localStorage.removeItem(CAPTURE_PREV_KEY);
        } catch {}
        state.capturePrev = '';
        const inp = document.getElementById('capture-input');
        if (inp && prev) {
          inp.value = prev;
          state.draft.text = prev;
          persistCaptureDraft(prev);
          inp.dispatchEvent(new Event('input', { bubbles: true }));
          inp.focus({ preventScroll: true });
        }
        plRenderShareNote(false);
        return true;
      }
      case 'install-app':
        plInstallApp();
        return true;
      case 'install-dismiss':
        try {
          localStorage.setItem(INSTALL_DISMISS_KEY, String(Date.now() + 30 * 86400000));
        } catch {}
        renderPlanningView();
        return true;
      default:
        return w7HandleAct(act, btn);
    }
  }

  /* ============================================================================
     WAVE 7: LANGUAGE ASSISTANCE, SELECTED FOLLOW-UPS, PROMISES & PERSONALIZATION
     ============================================================================ */
  let plAiPrefsCache = null;

  function plAiPrefs() {
    const A = window.PlannerAssistant;
    if (!A) return { v: 1, owner: 'unpaired', optIn: false, learningEnabled: true, rejected: [] };
    const owner = plFitOwnerTag();
    if (!plAiPrefsCache || plAiPrefsCache.owner !== owner) {
      let saved = null;
      try {
        saved = JSON.parse(localStorage.getItem(AI_PREFS_KEY) || 'null');
      } catch {}
      plAiPrefsCache = A.openPrefs(saved, owner);
    }
    return plAiPrefsCache;
  }

  function plAiPrefsSave(next) {
    if (!next || plOwnerBlocked) return;
    plAiPrefsCache = next;
    try {
      localStorage.setItem(AI_PREFS_KEY, JSON.stringify(next));
    } catch {
      plStorageError = true;
    }
  }

  function plLooksLikeWindowConstraint(text) {
    const raw = window.PlannerAssistant?.normalizeText
      ? window.PlannerAssistant.normalizeText(text)
      : String(text || '');
    if (raw.length < 12) return false;
    const hasWindow = /\b(?:i\s+have|half\s+(?:an\s+)?hour|quarter\s+hour|\d+\s*(?:minutes?|mins?|min))\b|(?:عندي|معي)\s*(?:نص\s*ساعة|ربع\s*ساعة|\d+\s*(?:دقيقة|دقائق|دقايق|min))/i.test(raw);
    const hasConstraint = /\b(?:keep\s+.+\s+fixed|help\s+me\s+start|before\s+(?:maghrib|dohor|dhuhr|fajr))\b|(?:خلي|خلّي).+(?:ثابت|ثابتة)|قبل\s*(?:المغرب|الظهر|الفجر)|ساعدني\s*(?:ابلش|أبلش|نبلش)/i.test(raw);
    return hasWindow && hasConstraint;
  }

  function plRunWindowConstraint(promptText, extra = {}) {
    const A = window.PlannerAssistant;
    if (!A) return null;
    const model = plModel(Date.now());
    let prayers = {};
    try {
      prayers = computeShiaPrayerTimesForDate(model.tIso);
    } catch {}
    return A.interpretConstraintPrompt(promptText, {
      model,
      prayers,
      lockedIds: [...plReviewLockedIds()],
      chosenFixedId: extra.chosenFixedId || '',
      chosenTargetId: extra.chosenTargetId || '',
      overrideAllowanceMin: Number(extra.overrideAllowanceMin || 0),
      overrideAnchor: extra.overrideAnchor || '',
      prefs: plAiPrefs()
    });
  }

  function plOpenMultiDraftEditSheet(idx) {
    const text = String(state.draft.text || '').trim();
    const planned = planDraftWithEngine(text);
    const item = planned.items?.[idx];
    if (!item) return;
    const body = `
      <section class="ai-sec">
        <div class="pl-field">
          <label for="ai-md-title">Plan title</label>
          <input type="text" id="ai-md-title" class="pl-input" dir="auto" value="${esc(item.title || '')}">
        </div>
        <div class="ai-grid">
          <div class="pl-field">
            <label for="ai-md-bu">Business unit</label>
            <select id="ai-md-bu" class="pl-input">
              <option value=""${!item.buId ? ' selected' : ''}>General</option>
              <option value="manufacturing"${item.buId === 'manufacturing' ? ' selected' : ''}>Manufacturing</option>
              <option value="hospitality"${item.buId === 'hospitality' ? ' selected' : ''}>Hospitality</option>
              <option value="trading"${item.buId === 'trading' ? ' selected' : ''}>Trading</option>
              <option value="realestate_ins"${item.buId === 'realestate_ins' ? ' selected' : ''}>Real Estate &amp; Ins.</option>
              <option value="holding"${item.buId === 'holding' ? ' selected' : ''}>Holding</option>
              <option value="tech"${item.buId === 'tech' ? ' selected' : ''}>Tech</option>
            </select>
          </div>
          <div class="pl-field">
            <label for="ai-md-date">Date</label>
            <input type="date" id="ai-md-date" class="pl-input tabular" value="${esc(item.planDate || '')}">
          </div>
          <div class="pl-field">
            <label for="ai-md-slot">Window</label>
            <select id="ai-md-slot" class="pl-input">
              <option value="morning"${item.daySlot === 'morning' ? ' selected' : ''}>Morning</option>
              <option value="afternoon"${item.daySlot === 'afternoon' ? ' selected' : ''}>Afternoon</option>
              <option value="evening"${item.daySlot === 'evening' ? ' selected' : ''}>Evening</option>
            </select>
          </div>
          <div class="pl-field">
            <label for="ai-md-est">Minutes</label>
            <input type="number" id="ai-md-est" class="pl-input tabular" min="5" max="240" value="${esc(String(item.estMin || 20))}">
          </div>
        </div>
        <div class="ai-row">
          <button type="button" class="pl-btn primary sm" data-act="ai-save-multi" data-idx="${idx}">Apply to draft</button>
          <button type="button" class="pl-btn ghost sm" data-act="sheet-cancel">Cancel</button>
        </div>
      </section>
    `;
    plOpenSheet('ai_multi_edit', 'Edit draft item', body, {
      sub: `Item ${idx + 1} of ${planned.items.length} · nothing saved until you click Plan All`,
      focus: '#ai-md-title'
    });
  }

  function plOpenAiAssistSheet(initialPrompt = '') {
    const A = window.PlannerAssistant;
    if (!A) {
      showToast('Assistant tools are still loading.');
      return;
    }
    const prev = state.aiAssist || {};
    const prompt = initialPrompt !== '' ? initialPrompt : prev.prompt || '';
    const result = prompt.trim() || prev.overrideAllowanceMin ? plRunWindowConstraint(prompt, prev) : null;
    state.aiAssist = {
      prompt,
      chosenFixedId: prev.chosenFixedId || '',
      chosenTargetId: prev.chosenTargetId || '',
      overrideAllowanceMin: Number(prev.overrideAllowanceMin || 0),
      overrideAnchor: prev.overrideAnchor || '',
      result
    };

    const prefs = plAiPrefs();
    const learned = A.inspectLearnedRouting(state.learnedRouting);
    const sharePreview = A.prepareSharePayload({
      prefs,
      kind: 'capture',
      text: prompt || state.draft?.text || 'Sample request',
      selectedIds: [],
      reminders: state.reminders,
      roster: state.teamRoster
    }).preview;
    const activeItems = state.reminders.filter((r) => r && !r.completed && !r.deleted);

    let resultHtml = '';
    if (result) {
      if (!result.ok) {
        const cands = Array.isArray(result.candidates) ? result.candidates : [];
        resultHtml = `
          <div class="ai-card" id="ai-window-result" role="status" dir="auto">
            <strong>${esc(result.question || 'More detail needed')}</strong>
            ${
              cands.length
                ? `<div class="ai-row">${cands
                    .map(
                      (c) =>
                        `<button type="button" class="pl-btn secondary sm" data-act="${result.ambiguousRole === 'fixed' ? 'ai-pick-fixed' : 'ai-pick-target'}" data-id="${esc(c.id)}">${esc(c.title)}</button>`
                    )
                    .join('')}</div>`
                : ''
            }
          </div>`;
      } else {
        const c = result.constraints;
        const sugKey = `step:${c.targetId || 'window'}`;
        const rejected = A.isSuggestionRejected(prefs, sugKey, Date.now());
        const matched = Array.isArray(result.matchingRecords) ? result.matchingRecords : [];
        const optIds = new Set(activeItems.slice(0, 30).map((r) => r.id));
        const optionPool = [
          ...activeItems.slice(0, 30),
          ...activeItems.filter((r) => !optIds.has(r.id) && (r.id === c.fixedId || r.id === c.targetId))
        ];
        resultHtml = `
          <div class="ai-card" id="ai-window-result" role="status">
            <strong dir="auto">${esc(result.interpretation)}</strong>
            <div class="ai-grid">
              <div class="pl-field">
                <label for="ai-con-min">Allowance (min)</label>
                <input type="number" id="ai-con-min" class="pl-input tabular" min="5" max="240" value="${esc(String(c.allowanceMin))}">
              </div>
              <div class="pl-field">
                <label for="ai-con-anchor">Prayer cutoff</label>
                <select id="ai-con-anchor" class="pl-input">
                  <option value="none"${!c.anchor ? ' selected' : ''}>Any time today</option>
                  <option value="fajr"${c.anchor === 'fajr' ? ' selected' : ''}>Before Fajr</option>
                  <option value="dhuhr"${c.anchor === 'dhuhr' ? ' selected' : ''}>Before Dohor</option>
                  <option value="maghrib"${c.anchor === 'maghrib' ? ' selected' : ''}>Before Maghrib</option>
                </select>
              </div>
              <div class="pl-field">
                <label for="ai-con-fixed">Keep fixed</label>
                <select id="ai-con-fixed" class="pl-input">
                  <option value="__none__"${!c.fixedId ? ' selected' : ''}>None</option>
                  ${optionPool.map((r) => `<option value="${esc(r.id)}"${c.fixedId === r.id ? ' selected' : ''}>${esc(r.title)}</option>`).join('')}
                </select>
              </div>
              <div class="pl-field">
                <label for="ai-con-target">Target plan</label>
                <select id="ai-con-target" class="pl-input">
                  <option value="__none__"${!c.targetId ? ' selected' : ''}>Auto-select best fit</option>
                  ${optionPool.map((r) => `<option value="${esc(r.id)}"${c.targetId === r.id ? ' selected' : ''}>${esc(r.title)} (${esc(String(r.estMin || 20))}m)</option>`).join('')}
                </select>
              </div>
            </div>
            <div class="ai-row">
              <button type="button" class="pl-btn secondary sm" data-act="ai-update-constraints">Update constraints</button>
            </div>
            ${
              matched.length
                ? `<ul class="ai-match-list" aria-label="Matched records">${matched
                    .map(
                      (m) =>
                        `<li><strong>${m.role === 'fixed' ? 'Fixed' : 'Target'}:</strong> <span dir="auto">${esc(m.title)}</span> (${esc(String(m.estMin))}m${m.planDate ? ` · ${esc(m.planDate)}` : ''})</li>`
                    )
                    .join('')}</ul>`
                : ''
            }
            ${
              result.fitsWhole
                ? `<div class="ai-row"><button type="button" class="pl-btn primary sm" data-act="ai-apply-whole">Review in Today proposal</button></div>`
                : result.needsFirstStep && result.firstStep && !rejected
                  ? `
                  <div class="pl-field">
                    <label for="ai-step-title">Suggested editable first step (parent stays intact)</label>
                    <input type="text" id="ai-step-title" class="pl-input" dir="auto" value="${esc(result.firstStep.title)}">
                  </div>
                  <div class="pl-field">
                    <label for="ai-step-min">Minutes</label>
                    <input type="number" id="ai-step-min" class="pl-input tabular" min="5" max="180" value="${esc(String(result.firstStep.estMin))}">
                  </div>
                  <div class="ai-row">
                    <button type="button" class="pl-btn primary sm" data-act="ai-save-first-step">Add first step draft</button>
                    <button type="button" class="pl-btn ghost sm" data-act="ai-reject-sug" data-key="${esc(sugKey)}" data-mode="today">Not today</button>
                    <button type="button" class="pl-btn ghost sm" data-act="ai-reject-sug" data-key="${esc(sugKey)}" data-mode="permanent">Never suggest</button>
                  </div>`
                  : rejected
                    ? `<p class="pl-quiet">Suggestion hidden per your preference.</p>`
                    : `<p class="pl-quiet">${c.boundaryElapsed ? 'That prayer cutoff has already passed today. Choose another window or keep the day clear.' : 'Nothing fits whole in this window. Edit the constraints above or keep the day clear.'}</p>`
            }
          </div>`;
      }
    }

    const body = `
      <section class="ai-sec" aria-labelledby="ai-win-h">
        <h3 id="ai-win-h">Fit a constrained window</h3>
        <p class="ai-note">Describe your window in English or Arabic (for example: “I have half an hour before Maghrib. Keep the call fixed and help me start the report.”). Feasibility runs locally.</p>
        <label class="sr-only" for="ai-window-prompt">Describe your available window and constraints</label>
        <textarea id="ai-window-prompt" class="ai-textarea" rows="3" dir="auto" placeholder="I have 30 min before Maghrib. Keep the call fixed and help me start the report.">${esc(prompt)}</textarea>
        <div class="ai-row">
          <button type="button" class="pl-btn primary sm" data-act="ai-run-window">Check feasibility</button>
          <button type="button" class="pl-btn secondary sm" data-act="ai-followup-sheet">Draft follow-up</button>
          <button type="button" class="pl-btn secondary sm" data-act="ai-promises-sheet">Unresolved promises</button>
        </div>
        ${resultHtml}
      </section>

      <section class="ai-sec" aria-labelledby="ai-pers-h">
        <h3 id="ai-pers-h">Personalization &amp; learned routing</h3>
        <p class="ai-note">Choose whether edits teach default business units and windows, or turn individual assistance pilots off independently. Learned tokens never infer availability or staff performance.</p>
        <div class="ai-row">
          <button type="button" class="pl-btn secondary sm" data-act="ai-toggle-learning" aria-pressed="${prefs.learningEnabled !== false}">
            Learn from my edits: ${prefs.learningEnabled !== false ? 'On' : 'Off'}
          </button>
          <button type="button" class="pl-btn ghost sm" data-act="ai-toggle-pilot" data-pilot="pilot1" aria-pressed="${prefs.pilot1Enabled !== false}">
            Window fit: ${prefs.pilot1Enabled !== false ? 'On' : 'Off'}
          </button>
          <button type="button" class="pl-btn ghost sm" data-act="ai-toggle-pilot" data-pilot="pilot2" aria-pressed="${prefs.pilot2Enabled !== false}">
            Bilingual capture: ${prefs.pilot2Enabled !== false ? 'On' : 'Off'}
          </button>
          ${learned.length ? `<button type="button" class="pl-btn ghost sm" data-act="ai-clear-learned">Forget all (${learned.length})</button>` : ''}
        </div>
        ${
          learned.length
            ? `<ul class="ai-token-list">${learned
                .slice(0, 15)
                .map(
                  (t) =>
                    `<li class="ai-token-row"><span><strong>${esc(t.token)}</strong> · ${esc([t.buId, t.category, t.daySlot, t.assigneeName ? `@${t.assigneeName}` : ''].filter(Boolean).join(' · '))}</span><button type="button" class="pl-btn ghost sm" data-act="ai-forget-token" data-token="${esc(t.token)}">Forget</button></li>`
                )
                .join('')}</ul>`
            : '<p class="pl-quiet">No learned routing tokens saved.</p>'
        }
      </section>

      <section class="ai-sec" aria-labelledby="ai-priv-h">
        <h3 id="ai-priv-h">External AI boundary</h3>
        <p class="ai-note">Off by default. When enabled, Break down shares only: ${esc(sharePreview.sharedFields.join(', '))}. Excluded: ${esc(sharePreview.excludedFields.join(', '))}.</p>
        <div class="ai-preview-box" dir="auto"><strong>Redacted payload preview:</strong> ${esc(sharePreview.redactedText || 'Empty')}</div>
        <div class="ai-row">
          <button type="button" class="pl-btn ${prefs.optIn ? 'secondary' : 'primary'} sm" data-act="ai-toggle-optin" aria-pressed="${Boolean(prefs.optIn)}">
            ${prefs.optIn ? 'Turn off external AI sharing' : 'Opt in to external AI breakdown'}
          </button>
        </div>
      </section>
    `;

    plOpenSheet('ai_assist', 'Planning assistant', body, {
      sub: 'Local feasibility first · explicit human approval for every change',
      focus: '#ai-window-prompt'
    });
  }

  function plOpenAiFollowUpSheet(langOverride = '') {
    const A = window.PlannerAssistant;
    if (!A) return;
    const activeDel = state.reminders.filter((r) => r && !r.completed && !r.deleted && (r.isDelegated || r.assigneeName));
    const prev = state.aiFollowUp || { selected: {}, lang: 'en', draftText: '', missingEvidence: false };
    const lang = langOverride || prev.lang || 'en';
    state.aiFollowUp = { ...prev, lang };

    const listHtml = activeDel.length
      ? `<div class="ai-check-list">${activeDel
          .map((r) => {
            const checked = Boolean(state.aiFollowUp.selected[r.id]);
            const miss = !r.staffUpdatedAt && !r.staffNote ? ' · No staff update yet' : '';
            return `<label class="ai-check-row"><input type="checkbox" data-ai-fu-id="${esc(r.id)}"${checked ? ' checked' : ''}><span><strong>${esc(r.title)}</strong><br><span class="pl-quiet">@${esc(r.assigneeName || 'Unassigned')}${r.planDate ? ` · ${esc(r.planDate)}` : ''}${esc(miss)}</span></span></label>`;
          })
          .join('')}</div>`
      : '<p class="pl-quiet">No open delegated assignments.</p>';

    const body = `
      <section class="ai-sec">
        <h3>Select updates to include</h3>
        <p class="ai-note">Only checked assignments are included in the draft. Unselected staff items remain excluded, and nothing is sent automatically.</p>
        ${listHtml}
        <div class="ai-row">
          <button type="button" class="pl-btn primary sm" data-act="ai-build-followup"${activeDel.length ? '' : ' disabled'}>Draft from selected</button>
          <button type="button" class="pl-btn ghost sm" data-act="ai-followup-lang" data-lang="${lang === 'ar' ? 'en' : 'ar'}">${lang === 'ar' ? 'Switch to English' : 'عربي'}</button>
        </div>
        ${
          state.aiFollowUp.draftText
            ? `<div class="ai-card" id="ai-followup-result">
                ${state.aiFollowUp.missingEvidence ? '<span class="ai-missing">Missing evidence flagged on one or more selected items.</span>' : ''}
                <label for="ai-followup-text">Editable follow-up draft</label>
                <textarea id="ai-followup-text" class="ai-textarea" rows="4" dir="${lang === 'ar' ? 'rtl' : 'ltr'}">${esc(state.aiFollowUp.draftText)}</textarea>
                <div class="ai-row"><button type="button" class="pl-btn secondary sm" data-act="ai-copy-followup">Copy draft</button></div>
              </div>`
            : ''
        }
      </section>
    `;
    plOpenSheet('ai_followup', 'Draft follow-up', body, {
      sub: 'Selected items only · review and edit before sharing',
      focus: '[data-ai-fu-id], [data-act="ai-build-followup"]'
    });
  }

  function plOpenAiPromisesSheet() {
    const A = window.PlannerAssistant;
    if (!A) return;
    const summary = A.summarizePromises({ reminders: state.reminders });
    const rowsHtml = summary.items.length
      ? `<ul class="ai-promise-list">${summary.items
          .map(
            (p) => `
            <li class="ai-promise-row" data-promise-id="${esc(p.sourceId)}">
              <div>
                <strong>${esc(p.title)}</strong>
                <div class="pl-quiet">@${esc(p.assigneeName)} · ${esc(p.status)}${p.planDate ? ` · ${esc(p.planDate)}` : ''}</div>
                ${p.staffNote ? `<div class="pl-quiet">Latest note: “${esc(p.staffNote)}”</div>` : ''}
                ${p.missing.length ? `<div class="ai-missing">Missing: ${esc(p.missing.join(' · '))}</div>` : ''}
              </div>
              <button type="button" class="pl-btn secondary sm" data-act="ai-open-source" data-id="${esc(p.sourceId)}">Open source</button>
            </li>`
          )
          .join('')}</ul>`
      : '<p class="pl-quiet">No unresolved delegated promises.</p>';

    const body = `
      <section class="ai-sec">
        <h3>Unresolved promises (${summary.total})</h3>
        <p class="ai-note">Every entry links directly to its source assignment. Missing updates or unconfirmed share links stay visibly marked.</p>
        ${rowsHtml}
      </section>
    `;
    plOpenSheet('ai_promises', 'Unresolved promises', body, {
      sub: summary.withMissingEvidence ? `${summary.withMissingEvidence} with missing evidence` : 'All active delegated commitments',
      focus: '[data-act="ai-open-source"], #sheet-close-btn'
    });
  }

  function w7HandleAct(act, btn) {
    const A = window.PlannerAssistant;
    switch (act) {
      case 'ai-assist':
        plOpenAiAssistSheet();
        return true;
      case 'ai-from-capture': {
        const txt = document.getElementById('capture-input')?.value?.trim() || state.draft?.text || '';
        state.aiAssist = { prompt: txt, chosenFixedId: '', chosenTargetId: '', overrideAllowanceMin: 0, overrideAnchor: '', result: null };
        plOpenAiAssistSheet(txt);
        return true;
      }
      case 'ai-run-window': {
        const txt = document.getElementById('ai-window-prompt')?.value?.trim() || '';
        state.aiAssist = { prompt: txt, chosenFixedId: '', chosenTargetId: '', overrideAllowanceMin: 0, overrideAnchor: '', result: null };
        plOpenAiAssistSheet(txt);
        return true;
      }
      case 'ai-update-constraints': {
        const cur = state.aiAssist || { prompt: '' };
        const txt = document.getElementById('ai-window-prompt')?.value?.trim() || cur.prompt || '';
        const rawMin = Number(document.getElementById('ai-con-min')?.value);
        if (!Number.isFinite(rawMin) || rawMin < 5 || rawMin > 240) {
          showToast('Enter an allowance between 5 and 240 minutes.');
          return true;
        }
        const anchor = document.getElementById('ai-con-anchor')?.value || 'none';
        const fixedId = document.getElementById('ai-con-fixed')?.value || '__none__';
        const targetId = document.getElementById('ai-con-target')?.value || '__none__';
        state.aiAssist = {
          ...cur,
          prompt: txt,
          overrideAllowanceMin: Math.round(rawMin),
          overrideAnchor: anchor,
          chosenFixedId: fixedId,
          chosenTargetId: targetId
        };
        plOpenAiAssistSheet(txt);
        return true;
      }
      case 'ai-pick-fixed': {
        const cur = state.aiAssist || { prompt: '' };
        const txt = document.getElementById('ai-window-prompt')?.value?.trim() || cur.prompt || '';
        state.aiAssist = { ...cur, prompt: txt, chosenFixedId: btn.getAttribute('data-id') || '' };
        plOpenAiAssistSheet(txt);
        return true;
      }
      case 'ai-pick-target': {
        const cur = state.aiAssist || { prompt: '' };
        const txt = document.getElementById('ai-window-prompt')?.value?.trim() || cur.prompt || '';
        state.aiAssist = { ...cur, prompt: txt, chosenTargetId: btn.getAttribute('data-id') || '' };
        plOpenAiAssistSheet(txt);
        return true;
      }
      case 'ai-apply-whole': {
        const res = state.aiAssist?.result;
        if (!res || !res.ok || !res.constraints) return true;
        closeActiveSheet({ restoreFocus: false });
        plFitPropose(res.constraints.allowanceMin, {
          chosenId: res.constraints.targetId || '',
          anchorEndMs: Number(res.constraints.anchorEndMs || 0),
          fixed: Array.isArray(res.constraints.fixedIntervals) ? res.constraints.fixedIntervals : [],
          excludeIds: res.constraints.fixedId ? [res.constraints.fixedId] : []
        });
        renderPlanningView();
        document.querySelector('#pl-fit [data-act="fit-apply"], #pl-fit [data-act="fit-cancel"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'ai-save-first-step': {
        const res = state.aiAssist?.result;
        if (!A || !res || !res.ok || !res.firstStep) return true;
        const title = document.getElementById('ai-step-title')?.value?.trim() || res.firstStep.title;
        const rawMinVal = document.getElementById('ai-step-min')?.value;
        const parsedMin = rawMinVal === '' || rawMinVal == null ? Number(res.firstStep.estMin) : Number(rawMinVal);
        if (!Number.isFinite(parsedMin) || parsedMin < 5 || parsedMin > 180) {
          showToast('Enter a valid duration between 5 and 180 minutes.');
          return true;
        }
        const estMin = Math.round(parsedMin);
        const checked = A.validateProposal(
          { firstStep: { ...res.firstStep, title, estMin } },
          { reminders: state.reminders, deletedIds: state.deletedIds, lockedIds: [...plReviewLockedIds()], todayIso: todayIso() }
        );
        if (!checked.ok) {
          showToast('That parent plan changed or is no longer active. Review it first.');
          return true;
        }
        const parent = state.reminders.find((r) => r.id === checked.proposal.firstStep.parentId);
        const safeCat = ['payments', 'verify', 'shipping', 'people'].includes(parent?.category)
          ? 'work'
          : parent?.category || 'work';
        const created = materializePlannedItem({
          title: checked.proposal.firstStep.title,
          category: safeCat,
          buId: parent?.buId || '',
          planDate: checked.proposal.firstStep.planDate || todayIso(),
          horizon: 'today',
          daySlot: checked.proposal.firstStep.daySlot || 'afternoon',
          estMin: checked.proposal.firstStep.estMin,
          priority: 'p3',
          checklist: []
        });
        state.reminders.unshift(created);
        saveLocalState();
        closeActiveSheet({ restoreFocus: false });
        renderAll();
        syncAll().catch(() => {});
        showToast(`Added first step (${created.estMin}m). “${parent?.title || 'Parent plan'}” stays intact.`);
        return true;
      }
      case 'ai-edit-multi': {
        const idx = Number(btn.getAttribute('data-idx'));
        if (Number.isInteger(idx) && idx >= 0) plOpenMultiDraftEditSheet(idx);
        return true;
      }
      case 'ai-save-multi': {
        const idx = Number(btn.getAttribute('data-idx'));
        const curText = String(state.draft.text || '').trim();
        if (!Number.isInteger(idx) || idx < 0 || !curText) return true;
        const title = document.getElementById('ai-md-title')?.value?.trim() || '';
        const buId = document.getElementById('ai-md-bu')?.value || '';
        const planDate = document.getElementById('ai-md-date')?.value || '';
        const daySlot = document.getElementById('ai-md-slot')?.value || 'morning';
        const rawEst = Number(document.getElementById('ai-md-est')?.value || 20);
        if (!title) {
          showToast('Enter a plan title.');
          return true;
        }
        if (state.draft.multiEditsForText !== curText) {
          state.draft.multiEditsForText = curText;
          state.draft.multiEdits = {};
        }
        state.draft.multiEdits ||= {};
        state.draft.multiEdits[idx] = {
          title,
          buId,
          planDate,
          horizon: planDate ? horizonFromIso(planDate) : 'backlog',
          daySlot: ['morning', 'afternoon', 'evening'].includes(daySlot) ? daySlot : 'morning',
          estMin: Number.isFinite(rawEst) ? Math.max(5, Math.min(240, Math.round(rawEst))) : 20,
          ...(planDate ? {} : { hasAlarm: false, dueAt: 0, matureAt: 0, isHold: false })
        };
        closeActiveSheet({ restoreFocus: false });
        renderLiveAdvisorDrawer();
        return true;
      }
      case 'ai-toggle-pilot': {
        if (!A?.setPilotEnabled) return true;
        const pKey = btn.getAttribute('data-pilot') || '';
        const curPrefs = plAiPrefs();
        const curEnabled = pKey === 'pilot1' ? curPrefs.pilot1Enabled !== false : curPrefs.pilot2Enabled !== false;
        plAiPrefsSave(A.setPilotEnabled(curPrefs, pKey, !curEnabled));
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        renderLiveAdvisorDrawer();
        return true;
      }
      case 'ai-reject-sug': {
        if (!A) return true;
        const sKey = btn.getAttribute('data-key') || '';
        const mode = btn.getAttribute('data-mode') === 'permanent' ? 'permanent' : 'today';
        plAiPrefsSave(A.rejectSuggestion(plAiPrefs(), sKey, mode, Date.now()));
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        showToast(mode === 'permanent' ? 'Suggestion permanently hidden.' : 'Hidden for today.');
        return true;
      }
      case 'ai-toggle-learning': {
        if (!A) return true;
        const nextVal = plAiPrefs().learningEnabled === false;
        plAiPrefsSave(A.setLearningEnabled(plAiPrefs(), nextVal));
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        renderLiveAdvisorDrawer();
        return true;
      }
      case 'ai-forget-token': {
        if (!A) return true;
        const tok = btn.getAttribute('data-token') || '';
        state.learnedRouting = A.forgetLearnedToken(state.learnedRouting, tok, Date.now());
        saveLocalState();
        syncAll().catch(() => {});
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        showToast(`Forgot learned routing for “${tok}”.`);
        return true;
      }
      case 'ai-clear-learned': {
        if (!A) return true;
        state.learnedRouting = A.clearLearnedRouting(state.learnedRouting, Date.now());
        saveLocalState();
        syncAll().catch(() => {});
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        showToast('Cleared all learned routing tokens.');
        return true;
      }
      case 'ai-toggle-optin': {
        if (!A) return true;
        const nextOpt = !plAiPrefs().optIn;
        plAiPrefsSave(A.setOptIn(plAiPrefs(), nextOpt));
        plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        renderPlanningView();
        showToast(nextOpt ? 'External AI breakdown enabled (minimized & redacted).' : 'External AI sharing turned off.');
        return true;
      }
      case 'ai-followup-sheet':
        plOpenAiFollowUpSheet();
        return true;
      case 'ai-followup-lang': {
        const nextLang = btn.getAttribute('data-lang') || 'en';
        const sel = {};
        const selectedIds = [];
        document.querySelectorAll('#sheet-body [data-ai-fu-id]').forEach((cb) => {
          const rid = cb.getAttribute('data-ai-fu-id');
          if (cb.checked && rid) {
            sel[rid] = true;
            selectedIds.push(rid);
          }
        });
        let draftText = '';
        let missingEvidence = false;
        if (A && state.aiFollowUp?.draftText && selectedIds.length > 0) {
          const res = A.draftFollowUp({
            selectedIds,
            reminders: state.reminders,
            deletedIds: state.deletedIds,
            lockedIds: [...plReviewLockedIds()],
            lang: nextLang
          });
          if (res.ok) {
            draftText = res.draftText;
            missingEvidence = res.missingEvidence;
          }
        }
        state.aiFollowUp = { ...(state.aiFollowUp || {}), selected: sel, lang: nextLang, draftText, missingEvidence };
        plOpenAiFollowUpSheet(nextLang);
        return true;
      }
      case 'ai-build-followup': {
        if (!A) return true;
        const sel = {};
        const selectedIds = [];
        document.querySelectorAll('#sheet-body [data-ai-fu-id]').forEach((cb) => {
          const rid = cb.getAttribute('data-ai-fu-id');
          if (cb.checked && rid) {
            sel[rid] = true;
            selectedIds.push(rid);
          }
        });
        const lang = state.aiFollowUp?.lang || 'en';
        const res = A.draftFollowUp({
          selectedIds,
          reminders: state.reminders,
          deletedIds: state.deletedIds,
          lockedIds: [...plReviewLockedIds()],
          lang
        });
        if (!res.ok) {
          showToast(res.reason === 'no-selection' ? 'Select at least one assignment first.' : 'Selected assignment changed; review it first.');
          return true;
        }
        state.aiFollowUp = { selected: sel, lang, draftText: res.draftText, missingEvidence: res.missingEvidence };
        plOpenAiFollowUpSheet(lang);
        return true;
      }
      case 'ai-copy-followup': {
        const txt = document.getElementById('ai-followup-text')?.value?.trim() || '';
        if (!txt) return true;
        navigator.clipboard?.writeText?.(txt).then(
          () => showToast('Follow-up draft copied. Review recipient before sending.'),
          () => showToast('Select and copy the text directly.')
        );
        return true;
      }
      case 'ai-promises-sheet':
        plOpenAiPromisesSheet();
        return true;
      case 'ai-open-source': {
        const sid = btn.getAttribute('data-id') || '';
        closeActiveSheet({ restoreFocus: false });
        state.activeTab = 'delegated';
        renderAll();
        openTaskWorkbenchSheet(sid);
        return true;
      }
      default:
        return false;
    }
  }

  function w3HandleAct(act, btn) {
    const id = btn.getAttribute('data-id') || '';
    if (w6HandleAct(act, btn)) return true;
    switch (act) {
      case 'tk-open-filters':
        tkOpenFilterSheet();
        return true;
      case 'tk-clear-filter': {
        const k = btn.getAttribute('data-key');
        if (k && state.tkFilters) state.tkFilters[k] = '';
        renderTasksView();
        document.querySelector('#view-tasks [data-act="tk-open-filters"]')?.focus({ preventScroll: true });
        return true;
      }
      case 'tk-clear-filters':
        state.tkFilters = { cat: '', unit: '', pri: '', recur: '', date: '' };
        state.tkQuery = '';
        closeActiveSheet({ restoreFocus: false });
        renderTasksView();
        document.querySelector('#view-tasks [data-act="tk-open-filters"]')?.focus({ preventScroll: true });
        return true;
      case 'tk-open-done':
        state.activeTab = 'planning';
        state.planningMode = 'completed';
        state.plDoneQuery = state.tkQuery || '';
        renderAll();
        document.getElementById('pl-tab-completed')?.focus({ preventScroll: true });
        return true;
      case 'dl-assign':
        dlOpenAssignSheet();
        return true;
      case 'dl-share':
        dlOpenSharePreview(id, false);
        return true;
      case 'dl-nudge':
        dlOpenSharePreview(id, true);
        return true;
      case 'share-confirm':
      case 'share-retry':
        dlShareOpen(id);
        return true;
      case 'share-sent':
        dlShareSent(id);
        return true;
      case 'share-save-phone': {
        const it = state.reminders.find((r) => r.id === id);
        const raw = document.getElementById('dl-share-phone')?.value?.trim() || '';
        if (!it || raw.replace(/[^0-9]/g, '').length < 7) {
          showToast('Enter a WhatsApp number with country code');
          document.getElementById('dl-share-phone')?.focus({ preventScroll: true });
          return true;
        }
        let mem = findRosterMemberFor(it);
        if (!mem && dlOwnerState(it) === 'ambiguous') {
          showToast(`Choose which ${it.assigneeName} first. Nothing was saved.`);
          return true;
        }
        if (!mem) {
          mem = { id: `tm_${Date.now().toString(36)}`, name: it.assigneeName, role: 'Team Member', bu: it.buId || 'holding', phone: '' };
          state.teamRoster.push(mem);
        }
        mem.phone = raw;
        saveLocalState();
        syncAll().catch(() => {});
        dlOpenSharePreview(it.id, Boolean(state.dlShare?.nudge));
        showToast(`Saved ${it.assigneeName}'s number`);
        return true;
      }
      case 'digest-confirm':
      case 'digest-retry':
        dlDigestOpen();
        return true;
      case 'digest-edit':
        dlDigestEdit();
        return true;
      case 'pr-device': {
        // Reveals this device's status and setup. Asking for permission stays a separate, explicit tap.
        const dr = document.querySelector('#view-prayers details[data-w4-drawer="pr-alerts"]');
        if (dr) {
          dr.open = true;
          state.w4Open = state.w4Open || {};
          state.w4Open['pr-alerts'] = true;
          btn.setAttribute('aria-expanded', 'true');
          document.getElementById('pr-device')?.scrollIntoView({ block: 'center', behavior: plReducedMotion() ? 'auto' : 'smooth' });
          document.getElementById('btn-prayer-sub-device')?.focus({ preventScroll: true });
        }
        return true;
      }
      case 'dl-pick-owner':
        closeActiveSheet({ restoreFocus: false });
        openTeamRosterSheet({ pickForDraft: false, existingTaskId: id, showAddForm: false });
        return true;
      case 'dl-team-roster':
        openTeamRosterSheet({ manageMode: true, showAddForm: false });
        return true;
      case 'dl-team-add':
        openTeamRosterSheet({ showAddForm: true, manageMode: false });
        return true;
      case 'dl-team-person':
        openTeamRosterSheet({ manageMode: true, editMemberId: btn.getAttribute('data-member-id') || '' });
        return true;
      case 'dl-open-register':
        state.delegatedViewMode = 'list';
        renderDelegatedView();
        document.querySelector('#view-delegated [data-act="dl-back-followups"], #dl-body')?.focus({ preventScroll: true });
        return true;
      case 'dl-back-followups':
        state.delegatedViewMode = 'followups';
        renderDelegatedView();
        document.getElementById('dl-tab-followups')?.focus({ preventScroll: true });
        return true;
      case 'digest-sent':
        dlDigestSent();
        return true;
      case 'open-dl-menu': {
        const it = state.reminders.find((r) => r.id === id);
        if (!it) return true;
        if (plMenuOpener === btn) plCloseMenu(true);
        else plOpenMenu(btn, it.title, dlRowMenuHtml(it));
        return true;
      }
      case 'wb-complete': {
        const it = state.reminders.find((r) => r.id === id);
        if (!it) return true;
        closeActiveSheet({ restoreFocus: false });
        plToggleDone(it);
        return true;
      }
      default:
        return w4HandleAct(act, btn);
    }
  }

  /* ============================================================================
     WAVE 4 SHARED HELPERS (SCORE, PRAYERS, EVENING CLOSE)
     ============================================================================ */
  // Views re-render on every tick; these keep keyboard focus on the same control afterwards.
  const W4_FOCUS_ATTRS = [
    'data-set-habit',
    'data-ec-habit',
    'data-score-date',
    'data-score-step',
    'data-ec-pin-tmrw',
    'data-ec-defer-week',
    'data-ec-mode',
    'data-prayer-row',
    'data-prayer-toggle',
    'data-prayer-adj',
    'data-prayer-pre',
    'data-prayer-method',
    'data-prayer-preset',
    'data-act'
  ];

  function w4FocusKey(root) {
    const el = document.activeElement;
    if (!root || !el || el === root || !root.contains(el)) return null;
    if (el.tagName === 'SUMMARY' && el.parentElement?.hasAttribute('data-w4-drawer')) {
      return `[data-w4-drawer="${CSS.escape(el.parentElement.getAttribute('data-w4-drawer'))}"] > summary`;
    }
    if (el.id) return `#${CSS.escape(el.id)}`;
    for (const a of W4_FOCUS_ATTRS) {
      if (el.hasAttribute(a)) return `[${a}="${CSS.escape(el.getAttribute(a))}"]`;
    }
    return null;
  }

  function w4Refocus(root, key) {
    if (!root || !key) return;
    const el = root.querySelector(key);
    if (el && document.activeElement !== el) el.focus({ preventScroll: true });
  }

  function w4IsOpen(key) {
    return Boolean(state.w4Open && state.w4Open[key]);
  }

  function w4Signed(n) {
    return n > 0 ? `+${n}` : n < 0 ? `-${Math.abs(n)}` : '0';
  }

  // `tone` colours a choice only when it changed the day. The resting choice (0, Kept) stays quiet.
  const SC_DO_OPTS = [
    { v: 'none', label: '0', aria: 'Not done, 0%', tone: 'is-zero' },
    { v: 'half', label: '+5', aria: 'Half, plus 5%', tone: 'is-gain-half' },
    { v: 'full', label: '+10', aria: 'Full, plus 10%', tone: 'is-gain-full' }
  ];
  const SC_DONT_OPTS = [
    { v: 'intact', label: 'Kept', aria: 'Kept, no change', tone: 'is-zero' },
    { v: 'half', label: '\u22125', aria: 'Half slip, minus 5%', tone: 'is-loss-half' },
    { v: 'slip', label: '\u221210', aria: 'Slipped, minus 10%', tone: 'is-loss-full' }
  ];

  // One habit with three labelled, keyboard-selectable choices. `attr` keeps the existing handlers:
  // data-set-habit on the Score tab, data-ec-habit inside Evening Close.
  function scHabitRowHtml(group, h, val, attr, prefix, showSub = true) {
    const opts = group === 'do' ? SC_DO_OPTS : SC_DONT_OPTS;
    const nameId = `${prefix}-${group}-${h.id}`;
    const choices = group === 'do' ? { none: 'Skip', half: 'Partial', full: 'Done' } : { intact: 'Kept', half: 'Minor', slip: 'Full' };
    const set = val !== (group === 'do' ? 'none' : 'intact');
    return `
      <div class="sc-habit${set ? ' is-set' : ''}">
        ${plIcon(`h-${h.id}`)}
        <div class="sc-habit-copy">
          <span class="sc-habit-name" id="${nameId}">${esc(h.label)}</span>
          ${showSub ? `<span class="sc-habit-sub">${esc(h.sub)}</span>` : ''}
        </div>
        <div class="sc-seg" role="radiogroup" aria-labelledby="${nameId}">
          ${opts
            .map((o) => {
              const on = val === o.v;
              const action = attr === 'data-set-habit' ? choices[o.v] : '';
              const points = action && o.v === 'intact' ? '0' : o.label;
              return `<button type="button" class="sc-seg-btn ${o.tone}${on ? ' is-on' : ''}" role="radio" aria-checked="${on}" tabindex="${on ? 0 : -1}" ${attr}="${group}:${h.id}:${o.v}" aria-label="${esc(action ? `${action}, ${o.aria}` : o.aria)}">${action ? `<span class="sc-choice">${action}</span>` : ''}<span class="tabular">${esc(points)}</span></button>`;
            })
            .join('')}
        </div>
      </div>
    `;
  }

  function scHabitListsHtml(rec, attr, prefix, sc, showSub = true, hTag = 'h2') {
    return `
      <div class="sc-ledgers">
        <section class="pl-sec sc-group${sc.doEarned ? ' is-up' : ''}" aria-labelledby="${prefix}-dos-h">
          <div class="pl-sec-head"><${hTag} id="${prefix}-dos-h">${prefix === 'sc' ? 'Habits to build' : "Daily do's"}</${hTag}><span class="pl-sec-count tabular" aria-label="Plus ${sc.doEarned}% earned">+${sc.doEarned}</span></div>
          <div class="pl-rows sc-habits">
            ${DAILY_DOS.map((d) => scHabitRowHtml('do', d, rec.dos?.[d.id] || 'none', attr, prefix, showSub)).join('')}
          </div>
        </section>
        <section class="pl-sec sc-group${sc.dontLost ? ' is-down' : ''}" aria-labelledby="${prefix}-donts-h">
          <div class="pl-sec-head"><${hTag} id="${prefix}-donts-h">${prefix === 'sc' ? 'Habits to avoid' : "Daily don'ts"}</${hTag}><span class="pl-sec-count tabular" aria-label="${sc.dontLost ? `Minus ${sc.dontLost}% lost` : 'Nothing lost'}">${sc.dontLost ? `\u2212${sc.dontLost}` : 'All kept'}</span></div>
          <div class="pl-rows sc-habits">
            ${DAILY_DONTS.slice().reverse().map((dn) => scHabitRowHtml('dont', dn, rec.donts?.[dn.id] || 'intact', attr, prefix, false)).join('')}
          </div>
        </section>
      </div>
    `;
  }

  // A day counts as recorded once any choice was saved or the day was closed. Untouched days show "No entry".
  function scDayRecorded(iso) {
    const rec = getDayRecord(iso, false);
    return Number(rec.updatedAt || 0) > 0 || Number(rec.closedAt || 0) > 0;
  }

  function scTone(total) {
    return total >= 75 ? 'good' : total >= 50 ? 'mid' : 'low';
  }

  /* ============================================================================
     TAB 4: SCORE (DAILY 100-POINT PERSONAL DISCIPLINE LEDGER)
     ============================================================================ */
  function scRange(first, last) {
    const a = plIsoDateObj(first);
    const b = plIsoDateObj(last);
    const crossYear = a.getFullYear() !== b.getFullYear();
    const start = PL_MON[a.getMonth()] + ' ' + a.getDate() + (crossYear ? ', ' + a.getFullYear() : '');
    const end = (a.getMonth() !== b.getMonth() ? PL_MON[b.getMonth()] + ' ' : '') + b.getDate();
    return start + '–' + end + (crossYear || b.getFullYear() !== plIsoDateObj(todayIso()).getFullYear() ? ', ' + b.getFullYear() : '');
  }

  function scSelect(iso) {
    if (iso > todayIso() || iso < '1000-01-07') return;
    state.scoreDate = iso;
    state.scoreTodaySeen = todayIso();
    renderScoreView(true);
  }

  let scStrip;

  // Anchor navigation to a visible slot. Rebuild the bounded buffer only after a gesture settles.
  function scBindStrip(root, anchor, focus) {
    const strip = root.querySelector('.sc-week');
    const selected = strip.querySelector('.is-on');
    const offset = () => selected.getBoundingClientRect().left - strip.getBoundingClientRect().left;
    let origin, slot, width, cell, timer, touch;
    let pending = false;
    const moving = () => strip.hasAttribute('aria-busy') || Math.abs(strip.scrollLeft - origin) >= 1;
    function align(x) {
      width = strip.clientWidth;
      cell = selected.offsetWidth;
      const max = width - cell;
      strip.scrollLeft += offset() - Math.max(0, Math.min(x ?? max, max));
      origin = strip.scrollLeft;
      slot = Math.max(0, Math.min(1, offset() / Math.max(1, max)));
    }
    // Browsers re-snap after rotation or zoom. Rebase the scroll position
    // against the same date before interpreting movement as navigation.
    function realign() {
      if (!strip.clientWidth || (width === strip.clientWidth && cell === selected.offsetWidth)) return;
      clearTimeout(timer);
      strip.removeAttribute('aria-busy');
      touch = null;
      align(slot * (strip.clientWidth - selected.offsetWidth));
      if (pending) timer = setTimeout(settle, 150);
    }
    align(anchor);
    if (focus) selected.focus({ preventScroll: true });
    function settle() {
      if (!strip.isConnected || touch || !strip.clientWidth || state.activeTab !== 'score') return;
      realign();
      const step = strip.children[1].getBoundingClientRect().left - strip.children[0].getBoundingClientRect().left;
      const delta = Math.round((strip.scrollLeft - origin) / step);
      strip.removeAttribute('aria-busy');
      if (!delta) {
        origin = strip.scrollLeft;
        if (pending) renderScoreView();
        return;
      }
      const target = shiftIsoDate(selected.dataset.scoreDate, delta);
      scSelect(target > todayIso() ? todayIso() : target);
    }
    function schedule() {
      realign();
      if (!moving() && !pending) return;
      if (moving()) strip.setAttribute('aria-busy', 'true');
      clearTimeout(timer);
      timer = setTimeout(settle, 150);
    }
    strip.addEventListener('scroll', schedule, { passive: true });
    strip.addEventListener('touchstart', (e) => {
      touch = e.touches.length === 1 ? e.touches[0] : null;
    }, { passive: true });
    function finishTouch(e) {
      const start = touch;
      touch = null;
      const end = e.changedTouches[0];
      // If a tap selected an earlier date with today already visible, the strip
      // has no room left to scroll forward. A left swipe can still advance.
      if (start && end && e.type === 'touchend' && selected.nextElementSibling &&
          origin >= strip.scrollWidth - strip.clientWidth - 1 && strip.scrollLeft >= origin - 1 &&
          start.clientX - end.clientX > Math.max(32, Math.abs(start.clientY - end.clientY) * 1.5)) {
        scSelect(selected.nextElementSibling.dataset.scoreDate);
        return;
      }
      schedule();
    }
    strip.addEventListener('touchend', finishTouch, { passive: true });
    strip.addEventListener('touchcancel', finishTouch, { passive: true });
    // A tap released during a fling must not toggle a habit on the previous date.
    const guard = (e) => {
      if ((touch || moving()) && e.target.closest('[data-set-habit], .sc-more, .sc-close-btn')) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    };
    root.addEventListener('click', guard, true);
    strip.addEventListener('click', (e) => {
      if (strip.hasAttribute('aria-busy')) {
        e.stopImmediatePropagation();
        e.preventDefault();
      }
    }, true);
    strip.onkeydown = (e) => {
      if (e.altKey || e.metaKey || e.ctrlKey) return;
      const delta = { ArrowLeft: -1, ArrowRight: 1, PageUp: -7, PageDown: 7 }[e.key];
      if (!delta && e.key !== 'End' && e.key !== 'Home') return;
      e.preventDefault();
      const target = delta ? shiftIsoDate(state.scoreDate, delta) : e.key === 'End' ? todayIso() : strip.firstElementChild.dataset.scoreDate;
      scSelect(target > todayIso() ? todayIso() : target);
    };
    const resize = new ResizeObserver(() => {
      if (!strip.isConnected) return resize.disconnect();
      realign();
    });
    resize.observe(strip);
    return {
      // A tick or storage refresh may update state mid-swipe. Preserve the live
      // scroll node, then paint the latest state even if it snaps back in place.
      deferRefresh() {
        if (!touch && !moving()) return false;
        pending = true;
        schedule();
        return true;
      },
      dispose() {
        root.removeEventListener('click', guard, true);
        resize.disconnect();
        clearTimeout(timer);
      }
    };
  }

  function renderScoreView(navigate = false) {
    const root = document.getElementById('view-score');
    if (!root || (!navigate && scStrip?.deferRefresh())) return;
    const focusKey = w4FocusKey(root);

    const today = todayIso();
    if (state.scoreDate > today || !/^\d{4}-\d{2}-\d{2}$/.test(String(state.scoreDate || ''))) state.scoreDate = today;
    // After midnight the screen follows the new day, unless another day was chosen on purpose.
    if (state.scoreTodaySeen && state.scoreTodaySeen !== today && state.scoreDate === state.scoreTodaySeen) state.scoreDate = today;
    state.scoreTodaySeen = today;
    const iso = state.scoreDate;
    const isToday = iso === today;
    const sc = computeDayScore(iso);
    const rec = getDayRecord(iso);
    const recorded = scDayRecorded(iso);
    const tone = scTone(sc.total);
    const guideOpen = root.querySelector('.sc-guide')?.open;

    const previous = root.querySelector('.sc-week');
    const cell = previous?.querySelector('[data-score-date="' + iso + '"]');
    const anchor = cell && cell.getBoundingClientRect().left - previous.getBoundingClientRect().left;
    scStrip?.dispose();
    const first = shiftIsoDate(iso, -6);
    const days = [];
    for (let i = -28; i <= 14; i++) {
      const d = shiftIsoDate(iso, i);
      if (d > today) break;
      days.push({ iso: d, total: computeDayScore(d).total, recorded: scDayRecorded(d) });
    }
    const recDays = days.filter(d => d.iso >= first && d.iso <= iso && d.recorded);
    const avg = recDays.length ? Math.round(recDays.reduce((s, d) => s + d.total, 0) / recDays.length) : null;

    const prevIso = shiftIsoDate(iso, -1);
    const vsPrev = scDayRecorded(prevIso) ? sc.total - computeDayScore(prevIso).total : null;
    const prevWord = prevIso === shiftIsoDate(today, -1) ? 'yesterday' : plShortDate(prevIso);
    const dayTitle = isToday ? `Today, ${plShortDate(iso)}` : plShortDate(iso) + (iso.slice(0, 4) === today.slice(0, 4) ? '' : ' ' + iso.slice(0, 4));
    const closedTxt = rec.closedAt
      ? `Closed at ${plClock(rec.closedAt)}`
      : isToday
        ? 'Not closed yet'
        : recorded
          ? 'Not closed'
          : 'No entry';
    root.innerHTML = `
      <div class="tk-head sc-head">
        <div class="tk-head-copy">
          <h1 class="pl-date-title tk-title">Score</h1>
          <p class="tk-sub">${esc(dayTitle)} · ${esc(closedTxt)}</p>
        </div>
        <div class="sc-head-acts">
          <button type="button" class="pl-row-more sc-more" data-act="sc-menu" aria-haspopup="menu" aria-expanded="false" aria-label="More score actions">${plIcon('more')}</button>
        </div>
      </div>

      <details class="sc-guide"${guideOpen ? ' open' : ''}>
        <summary id="sc-guide-toggle">How to score</summary>
        <p>Each day starts at 50%. Choose Partial or Done to earn 5 or 10 points. A minor slip costs 5 points and a full slip costs 10. Choose Skip or Kept to undo a change. Edits save automatically for the selected day.</p>
      </details>

      <section class="sc-hero tone-${tone}${recorded ? '' : ' is-empty'}${rec.closedAt ? ' is-closed' : ''}" aria-labelledby="sc-hero-k">
        <div class="sc-hero-main">
          <div class="sc-hero-figs">
            <div class="sc-fig" style="--score:${sc.total}%">
              <p class="sr-only" id="sc-hero-k">${isToday ? "Today's score" : `Score for ${esc(plShortDate(iso))}`}</p>
              <p class="sc-total tabular"><span>${sc.total}<span class="sc-pct">%</span></span>${recorded ? '' : ' <span class="sc-start">starting value</span>'}</p>
            </div>
            <dl class="sc-sum">
              <div><dt>Start</dt><dd>50%</dd></div>
              <div${sc.doEarned ? ' class="is-up"' : ''}><dt>Earned</dt><dd>${w4Signed(sc.doEarned)}</dd></div>
              <div${sc.dontLost ? ' class="is-down"' : ''}><dt>Lost</dt><dd>${sc.dontLost ? `\u2212${sc.dontLost}` : 0}</dd></div>
            </dl>
            ${vsPrev === null || !recorded ? '' : `<p class="sc-change tabular">${vsPrev === 0 ? `Level with ${esc(prevWord)}` : `${Math.abs(vsPrev)} ${vsPrev > 0 ? 'above' : 'below'} ${esc(prevWord)}`}</p>`}
          </div>
          ${
            isToday
              ? ecCloseButtonHtml(`pl-btn ${rec.closedAt ? 'secondary' : 'primary'} sc-close-btn`)
              : ''
          }
        </div>
        <div class="sc-weekbox">
          <div class="sc-tools">
            <h2 id="sc-week-h">Score history</h2>
            <button type="button" data-score-step="-1" aria-label="Previous day">${plIcon('left')}</button>
            <button type="button" id="btn-score-today"${isToday ? ' disabled' : ''}>Today</button>
            <button type="button" data-score-step="1" aria-label="Next day"${isToday ? ' disabled' : ''}>${plIcon('right')}</button>
          </div>
          <p class="pl-sec-meta tabular" role="status">${scRange(first, iso)} · ${avg === null ? 'No scores recorded' : `${avg}% average · ${recDays.length} recorded day${recDays.length === 1 ? '' : 's'}`}</p>
          <div class="sc-week" role="group" aria-label="Choose a day to view or edit">
            ${days.map((d) => {
              const on = d.iso === iso;
              const date = plIsoDateObj(d.iso);
              return `
                <button type="button" class="sc-day${on ? ' is-on' : ''}${d.recorded ? '' : ' is-empty'}" data-score-date="${d.iso}" tabindex="${on ? 0 : -1}" aria-pressed="${on}" aria-label="${esc(plShortDate(d.iso))} ${date.getFullYear()}${d.iso === today ? ', today' : ''}, ${d.recorded ? `${d.total}%` : 'no entry'}">
                  <span class="sc-day-name">${PL_DOW[date.getDay()]}</span>
                  <span class="sc-day-number tabular">${date.getDate()}</span>
                  <span class="sc-day-val tabular">${d.recorded ? `${d.total}%` : '–'}</span>
                </button>`;
            }).join('')}
          </div>
        </div>
      </section>

      ${scHabitListsHtml(rec, 'data-set-habit', 'sc', sc, true)}
    `;
    scStrip = scBindStrip(root, anchor, navigate);
    if (!navigate) w4Refocus(root, focusKey);
  }

  function scMenuHtml() {
    const today = todayIso();
    const iso = state.scoreDate || today;
    const parts = [];
    if (iso === today) {
      const primary = ecPrimaryDay();
      const yesterday = shiftIsoDate(today, -1);
      parts.push(plMenuItem({ icon: 'check', ...ecAction(primary), attrs: { 'data-open-evening-close': '1', 'data-review-day': primary } }));
      // Both dates remain reachable while finishing last night or keeping two drafts.
      if (primary === yesterday || plCloseDay() === yesterday || ecLoadDraft(yesterday)) {
        const other = primary === yesterday ? today : yesterday;
        parts.push(plMenuItem({ icon: 'calendar', ...ecAction(other), attrs: { 'data-open-evening-close': '1', 'data-review-day': other } }));
      }
    } else {
      parts.push(plMenuItem({ icon: 'calendar', label: 'Back to today', attrs: { 'data-act': 'sc-today' } }));
    }
    parts.push('<div class="pl-menu-sep" role="separator"></div>');
    parts.push(
      plMenuItem({
        icon: 'undo',
        label: `Reset ${iso === today ? 'today' : plShortDate(iso)} to 50%`,
        hint: 'Asks first',
        attrs: { 'data-act': 'sc-reset-ask', 'data-date': iso },
        danger: true
      })
    );
    return parts.join('');
  }

  function scOpenResetConfirm(iso) {
    const sc = computeDayScore(iso);
    const label = iso === todayIso() ? 'today' : plShortDate(iso);
    plOpenSheet(
      'confirm',
      `Reset ${esc(label)} to 50%?`,
      `
        <dl class="pl-evidence">
          <div><dt>Score now</dt><dd class="tabular">${sc.total}%</dd></div>
          <div><dt>After reset</dt><dd class="tabular">50%</dd></div>
        </dl>
        <p class="pl-summary">This clears the 10 choices for ${esc(label)}. Other days keep their history.</p>
        <div class="pl-sheet-foot">
          <div class="pl-foot-row">
            <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Cancel</button>
            <button type="button" class="pl-btn danger" data-act="sc-reset-confirm" data-date="${esc(iso)}">Reset score</button>
          </div>
        </div>
      `,
      { focus: '[data-act="sheet-cancel"]' }
    );
  }

  // Wave 4 actions (Score, Prayers). Returns true when handled.
  function w4HandleAct(act, btn) {
    switch (act) {
      case 'sc-menu':
        if (plMenuOpener === btn) plCloseMenu(true);
        else plOpenMenu(btn, 'Score actions', scMenuHtml());
        return true;
      case 'sc-today':
        state.scoreDate = todayIso();
        renderScoreView();
        document.querySelector('#view-score [data-act="sc-menu"]')?.focus({ preventScroll: true });
        return true;
      case 'sc-reset-ask':
        scOpenResetConfirm(btn.getAttribute('data-date') || state.scoreDate || todayIso());
        return true;
      case 'sc-reset-confirm': {
        const iso = btn.getAttribute('data-date') || state.scoreDate || todayIso();
        // Same record shape the previous Reset button wrote.
        state.dailyScores[iso] = { date: iso, dos: {}, donts: {}, updatedAt: Date.now() };
        saveLocalState();
        closeActiveSheet();
        renderAll();
        syncAll().catch(() => {});
        showToast(`Reset ${iso === todayIso() ? 'today' : plShortDate(iso)} to the 50% start`);
        return true;
      }
      case 'pr-row': {
        const pid = btn.getAttribute('data-prayer-row') || '';
        state.w4Open = state.w4Open || {};
        state.w4Open[`pr-row-${pid}`] = !state.w4Open[`pr-row-${pid}`];
        renderPrayersView();
        return true;
      }
      default:
        return false;
    }
  }

  /* ============================================================================
     TAB 5: PRAYING TIMES (SHIA JA'FARI: FAJR, DOHOR, MAGHRIB + GPS & 7-DAY TABLE)
     ============================================================================ */
  const PR_ANCHOR_AR = { sunrise: 'الشروق', sunset: 'الغروب', midnight: 'منتصف الليل' };

  // Arabic words and numbers each get their own element so mixed notes read correctly in both directions.
  function prBidiHtml(text) {
    return String(text || '')
      .split(/([؀-ۿ](?:[؀-ۿ\s]*[؀-ۿ])?|\d[\d:.°]*)/)
      .map((part) => {
        if (!part) return '';
        if (/^[؀-ۿ]/.test(part)) return `<span class="pr-ar" lang="ar" dir="rtl">${esc(part)}</span>`;
        if (/^\d/.test(part)) return `<span class="tabular" dir="ltr">${esc(part)}</span>`;
        return esc(part);
      })
      .join('');
  }

  function prDeviceState() {
    const perm = typeof Notification === 'undefined' ? 'unsupported' : Notification.permission;
    // Ready only with permission granted: a subscription saved before permission was revoked is not ready.
    const armed = plDeviceAlertsReady();
    const stale = plDeviceSubStale();
    if (perm === 'denied') {
      return {
        tone: 'urgent',
        armed,
        text: 'Blocked in browser settings',
        help: 'Allow notifications for Planner in the browser or system settings, then enable this device again.'
      };
    }
    if (armed) return { tone: 'ready', armed, text: 'This device receives alerts', help: '' };
    if (perm === 'unsupported') return { tone: 'hold', armed, text: 'This browser cannot receive alerts', help: 'Open Planner from the Home Screen app to receive alerts.' };
    if (plPushSetupFailed()) return { tone: 'urgent', armed, text: 'This device could not be set up', help: 'Nothing changed and alerts stay off here. Check the connection, then try again.' };
    if (stale) return { tone: 'hold', armed, text: 'Not set up on this device', help: 'Notifications were turned off for this browser since it was set up. Enable this device again to receive alerts.' };
    return { tone: 'hold', armed, text: 'Not set up on this device', help: 'Your alert choices are saved, but this device will not ring until it is enabled.' };
  }

  // The sun's height through the day. The curve crosses the horizon at sunrise and sunset, so Fajr and Maghrib
  // sit just below it and Dohor at the top. Times come from the schedule; the drawing never computes one.
  // After Maghrib the next prayer is tomorrow's, so the drawing is tomorrow's day too, with no sun on it yet.
  function prSkyHtml(today, nxt, now, timeZone) {
    const clock = (t) => {
      const [h, m] = String(t || '').split(':').map(Number);
      return Number.isFinite(h) && Number.isFinite(m) ? h * 60 + m : NaN;
    };
    const rise = clock(today.sunrise?.time24);
    const set = clock(today.sunset?.time24);
    const at = { fajr: clock(today.fajr?.time24), dhuhr: clock(today.dhuhr?.time24), maghrib: clock(today.maghrib?.time24) };
    if (![rise, set, ...Object.values(at)].every(Number.isFinite) || set <= rise) return '';
    const W = 760;
    const HZ = 200; // horizon
    const from = Math.max(0, at.fajr - 90);
    const to = Math.min(1440, at.maghrib + 90);
    const x = (m) => 24 + ((m - from) / (to - from)) * (W - 48);
    const noon = (rise + set) / 2;
    const base = Math.cos(((rise - noon) / 1440) * 2 * Math.PI);
    const y = (m) => {
      const h = (Math.cos(((m - noon) / 1440) * 2 * Math.PI) - base) / (1 - base);
      return HZ - h * (h > 0 ? 132 : 44);
    };
    const line = (a, b) => {
      const pts = [];
      for (let i = 0; i <= 40; i++) {
        const m = a + ((b - a) * i) / 40;
        pts.push(`${x(m).toFixed(1)} ${y(m).toFixed(1)}`);
      }
      return `M${pts.join('L')}`;
    };
    // The sun follows the clock of the place the times are for, which is not always this device's.
    let localNow = plClock(now);
    try {
      localNow = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone }).format(now);
    } catch {}
    const t = clock(localNow);
    const sunIn = !(nxt && nxt.isTomorrow) && t >= from && t <= to;
    const marks = [
      ['fajr', 'Fajr', today.fajr.time24],
      ['dhuhr', 'Dohor', today.dhuhr.time24],
      ['maghrib', 'Maghrib', today.maghrib.time24]
    ];
    return `
      <svg class="pr-sky" data-now="${esc(localNow)}" viewBox="0 0 ${W} 300" role="img" aria-label="${nxt && nxt.isTomorrow ? 'Tomorrow: ' : ''}Fajr ${esc(today.fajr.time24)}, sunrise ${esc(today.sunrise.time24)}, Dohor ${esc(today.dhuhr.time24)}, sunset ${esc(today.sunset.time24)}, Maghrib ${esc(today.maghrib.time24)}">
        <g class="pr-sky-city" aria-hidden="true">
          <path d="M0 200v-10l42-6 25 4 47-12 25 4 71-17 38 9 51-5 65 12 43-9 43 9 58-16 32 4 40-14 40 16 46-3 57 18 37-4v20Z"/>
          <path d="M193 200v-9h27v-8h15v8h21v-15h10v-6h9v18h28v-4h17v-16h9v-5q0-9 14-15 14 6 14 15v5h6v-10q0-17 24-26l3-9 3 9q24 9 24 26v10h6v-5q0-9 14-15 14 6 14 15v5h9v16h17v5h18v-17h16v13h14v6h31v9Z"/>
          <path id="pr-minaret" d="M307 198v-51l-3-6h3v-13l-2-4h3l3-19 3 19h3l-2 4v13h3l-3 6v51Z"/>
          <use href="#pr-minaret" x="158"/>
        </g>
        <rect class="pr-sky-h" x="0" y="${HZ - 1}" width="${W}" height="1.5"/><rect class="pr-sky-h" x="0" y="${HZ + 4}" width="${W}" height="1.5"/>
        <path class="pr-sky-path" d="${line(from, rise)}"/><path class="pr-sky-path" d="${line(set, to)}"/>
        <path class="pr-sky-day" d="${line(rise, set)}"/>
        ${sunIn ? `<circle class="pr-sky-halo" cx="${x(t).toFixed(1)}" cy="${y(t).toFixed(1)}" r="19"/><circle class="pr-sky-sun" cx="${x(t).toFixed(1)}" cy="${y(t).toFixed(1)}" r="10"/>` : ''}
        ${marks
          .map(([id, name, time]) => {
            const cx = x(at[id]);
            const cy = y(at[id]);
            const next = nxt && nxt.id === id;
            const up = id === 'dhuhr'; // Dohor is labelled above the curve, the others below the horizon
            return `<circle class="pr-sky-tick${next ? ' is-next' : ''}" cx="${cx.toFixed(1)}" cy="${cy.toFixed(1)}" r="5.5"/><text class="pr-sky-t" x="${cx.toFixed(1)}" y="${(up ? cy - 14 : cy + 12).toFixed(1)}"><tspan x="${cx.toFixed(1)}" dy="${up ? '-1.25em' : '1em'}">${esc(time)}</tspan><tspan class="pr-sky-n" x="${cx.toFixed(1)}" dy="1.25em">${name}</tspan></text>`;
          })
          .join('')}
      </svg>
    `;
  }

  function buildPrayerDashboardHtml(now = Date.now()) {
    const cfg = normalizePrayerConfig(state.prayerConfig);
    const status = getNextShiaPrayerStatus(now);
    const today = status.todaySched;
    const nxt = status.nextPrayer;
    const cd = nxt ? formatCountdown(nxt.epochMs, now) : '';
    const activeSubsCount = plShownDeviceCount();
    const dev = prDeviceState();
    const preOptions = [0, 5, 10, 15, 20];
    const preTxt = (m) => (m > 0 ? `${m} min before` : 'At prayer time');
    let localTime = plClock(now);
    try {
      localTime = new Intl.DateTimeFormat('en-GB', { hour: '2-digit', minute: '2-digit', hourCycle: 'h23', timeZone: cfg.timeZone }).format(now);
    } catch {}

    const slots = today.prayers;
    const nextSlot = nxt ? slots.find((p) => p.id === nxt.id) : null;
    const nextOn = Boolean(nxt) && cfg.enabled && (nextSlot ? nextSlot.enabled !== false : true);
    // A saved preference is not a delivery: "Alert on" only when this device can actually ring.
    const heroAlert = !cfg.enabled
      ? { tone: 'hold', icon: 'bell-off', text: 'Prayer alerts paused' }
      : !nextOn
        ? { tone: 'hold', icon: 'bell-off', text: `${nxt ? nxt.label : 'This prayer'} alert muted` }
        : dev.armed
          ? { tone: 'ready', icon: 'bell', text: `Alert on, ${preTxt(cfg.preRemindMin).toLowerCase()}` }
          : dev.tone === 'urgent'
            ? { tone: 'urgent', icon: 'bell-off', setup: true }
            : { tone: 'hold', icon: 'bell', setup: true };

    const rowsHtml = slots
      .map((p) => {
        const isNext = nxt && nxt.id === p.id && !nxt.isTomorrow;
        const on = cfg.enabled && p.enabled;
        const alertLabel = !on ? 'Muted' : dev.armed ? 'On' : 'Saved';
        const open = w4IsOpen(`pr-row-${p.id}`);
        const adj = Number(p.offsetMin || 0);
        const adjTxt = adj === 0 ? 'No adjustment' : `${adj > 0 ? '+' : '-'}${Math.abs(adj)} min`;
        return `
          <div class="pr-row${isNext ? ' is-next' : ''}${open ? ' is-open' : ''}" data-prayer-id="${esc(p.id)}">
            <div class="pr-line">
              <button type="button" class="pr-main" data-act="pr-row" data-prayer-row="${esc(p.id)}" aria-expanded="${open}" aria-controls="pr-detail-${esc(p.id)}">
                <span class="pr-name">${plIcon(p.id === 'fajr' ? 'sunrise' : p.id === 'dhuhr' ? 'sun' : 'moon')}${esc(p.label)}${isNext ? '<span class="pr-tag">Next</span>' : ''}</span>
                <span class="pr-ar" lang="ar" dir="rtl">${esc(p.arabic)}</span>
                <span class="pr-time tabular" dir="ltr">${esc(p.time24)}</span>
                ${plIcon('chevron', 'pr-chev')}
              </button>
              <button type="button" class="pr-alert${on ? ' is-on' : ''}" data-prayer-toggle="${esc(p.id)}" aria-pressed="${on}" aria-label="${esc(p.label)} alert preference, ${alertLabel}">${plIcon(on ? 'bell' : 'bell-off')}<span>${alertLabel}</span></button>
            </div>
            <div class="pr-detail" id="pr-detail-${esc(p.id)}"${open ? '' : ' hidden'}>
              <dl class="pl-evidence">
                <div><dt>Time</dt><dd class="tabular" dir="ltr">${esc(p.time24)} · ${esc(p.time12)}</dd></div>
                <div><dt>Window</dt><dd class="tabular">Until <span dir="ltr">${esc(p.windowEnd24)}</span></dd></div>
              </dl>
              ${p.windowNote ? `<p class="pl-quiet">${prBidiHtml(p.windowNote)}</p>` : ''}
              <div class="pr-offset" role="group" aria-label="${esc(p.label)} time adjustment">
                <span class="pr-offset-k">Adjust time</span>
                <button type="button" class="pl-btn secondary sm" data-prayer-adj="${esc(p.id)}:-1" aria-label="${esc(p.label)} 1 minute earlier">-1 min</button>
                <output class="pr-offset-v tabular" aria-live="polite">${esc(adjTxt)}</output>
                <button type="button" class="pl-btn secondary sm" data-prayer-adj="${esc(p.id)}:1" aria-label="${esc(p.label)} 1 minute later">+1 min</button>
              </div>
            </div>
          </div>
        `;
      })
      .join('');

    const weekRows = [];
    const baseIso = todayIso();
    for (let i = 0; i < 7; i++) {
      const iso = shiftIsoDate(baseIso, i);
      const sch = computeShiaPrayerTimesForDate(iso, cfg);
      weekRows.push({
        dayLabel: i === 0 ? 'Today' : i === 1 ? 'Tomorrow' : plShortDate(iso),
        dayOfYear: sch.dayOfYear,
        decl: sch.declinationDeg,
        fajr: sch.fajr.time24,
        sunrise: sch.sunrise.time24,
        dohor: sch.dhuhr.time24,
        sunset: sch.sunset.time24,
        maghrib: sch.maghrib.time24,
        isToday: i === 0
      });
    }
    const th = (en, ar, cls = '') => `<th scope="col"${cls ? ` class="${cls}"` : ''}><span class="pr-th-en">${en}</span>${ar ? `<span class="pr-th-ar" lang="ar" dir="rtl">${ar}</span>` : ''}</th>`;
    const method = SHIA_METHODS.find((m) => m.id === cfg.method) || SHIA_METHODS[0];

    return `
      <div class="tk-head pr-head">
        <div class="tk-head-copy">
          <h1 class="pl-date-title tk-title">Prayers</h1>
          <p class="tk-sub">${esc(today.locationName)} · ${esc(plShortDate(today.isoDate))} · <span class="tabular" dir="ltr">${esc(localTime)}</span> local</p>
        </div>
      </div>

      <section class="pr-hero" aria-labelledby="pr-next-k">
        <div class="pr-hero-copy">
        <p class="sc-k" id="pr-next-k">Next prayer${nxt && nxt.isTomorrow ? ', tomorrow' : ''}</p>
        ${
          nxt
            ? `<p class="pr-next">
                <span class="pr-next-name">${esc(nxt.label)}</span>
                <span class="pr-ar pr-next-ar" lang="ar" dir="rtl">${esc(nxt.arabic)}</span>
              </p>
              <p class="pr-when">
                <span class="pr-next-time tabular" dir="ltr">${esc(nxt.time24)}</span>
                <span class="pr-cd tabular">${plIcon('clock', 'sm')}In ${esc(cd)}</span>
              </p>`
            : '<p class="pr-next"><span class="pr-next-name">Calculating</span></p>'
        }
        <div class="pr-states">
          ${
            heroAlert.setup
              ? `<button type="button" class="pr-state pr-state-btn tone-${heroAlert.tone}" data-act="pr-device" aria-expanded="${w4IsOpen('pr-alerts')}" aria-controls="pr-device">${plIcon(heroAlert.icon, 'sm')}<span><span>Reminder saved</span> <strong>${heroAlert.tone === 'urgent' ? 'Blocked on this device' : 'Enable on this device'}</strong></span>${plIcon('chevron', 'sm')}</button>`
              : `<span class="pr-state tone-${heroAlert.tone}">${plIcon(heroAlert.icon, 'sm')}<span>${esc(heroAlert.text)}</span></span>
          <span class="pr-state tone-${dev.tone}">${plIcon('device', 'sm')}<span>${esc(dev.text)}</span></span>`
          }
        </div>
        </div>
        ${prSkyHtml(nxt && nxt.isTomorrow ? computeShiaPrayerTimesForDate(shiftIsoDate(todayIso(), 1), cfg) : today, nxt, now, cfg.timeZone)}
      </section>

      <div class="pr-lower">
      <section class="pl-sec pr-today" aria-labelledby="pr-today-h">
        <div class="pl-sec-head"><h2 id="pr-today-h">Today</h2><span class="pl-sec-meta">Select a prayer to view or adjust its time</span></div>
        <div class="pl-rows pr-rows">${rowsHtml}</div>
        <p class="pr-anchors">
          <span>Sunrise <span class="pr-ar" lang="ar" dir="rtl">${PR_ANCHOR_AR.sunrise}</span> <span class="tabular" dir="ltr">${esc(today.sunrise.time24)}</span></span>
          <span>Sunset <span class="pr-ar" lang="ar" dir="rtl">${PR_ANCHOR_AR.sunset}</span> <span class="tabular" dir="ltr">${esc(today.sunset.time24)}</span></span>
          <span>Midnight <span class="pr-ar" lang="ar" dir="rtl">${PR_ANCHOR_AR.midnight}</span> <span class="tabular" dir="ltr">${esc(today.midnight.time24)}</span></span>
        </p>
      </section>

      <section class="pl-sec pr-week" aria-labelledby="pr-week-h">
        <div class="pl-sec-head"><h2 id="pr-week-h">Next 7 days</h2><span class="pl-sec-meta">${esc(method.short)}</span></div>
        <div class="pr-table-wrap" role="region" aria-labelledby="pr-week-h" tabindex="0">
          <table class="pr-table">
            <thead>
              <tr>
                ${th('Day', '')}
                ${th('Day #', '', 'pr-doy')}
                ${th('Fajr', 'الفجر')}
                ${th('Sunrise', 'الشروق', 'is-anchor')}
                ${th('Dohor', 'الظهر')}
                ${th('Sunset', 'الغروب', 'is-anchor')}
                ${th('Maghrib', 'المغرب')}
              </tr>
            </thead>
            <tbody>
              ${weekRows
                .map(
                  (r) => `
                <tr class="${r.isToday ? 'is-today' : ''}">
                  <th scope="row">${esc(r.dayLabel)}</th>
                  <td class="tabular pr-doy">${r.dayOfYear} <span class="pr-decl">(${r.decl >= 0 ? '+' : ''}${r.decl}°)</span></td>
                  <td class="tabular" dir="ltr">${esc(r.fajr)}</td>
                  <td class="tabular is-anchor" dir="ltr">${esc(r.sunrise)}</td>
                  <td class="tabular" dir="ltr">${esc(r.dohor)}</td>
                  <td class="tabular is-anchor" dir="ltr">${esc(r.sunset)}</td>
                  <td class="tabular" dir="ltr">${esc(r.maghrib)}</td>
                </tr>
              `
                )
                .join('')}
            </tbody>
          </table>
        </div>
      </section>
      </div>

      <details class="pl-drawer pr-drawer" data-w4-drawer="pr-alerts"${w4IsOpen('pr-alerts') ? ' open' : ''}>
        <summary><span class="pr-sum"><span>Alert settings</span><span class="pr-sum-meta">${cfg.enabled ? esc(preTxt(cfg.preRemindMin)) : 'Paused'} · ${esc(dev.armed ? 'This device ready' : 'This device not set up')}</span></span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
        <div class="pr-set">
          <p class="pr-set-note">Preferences apply to all your devices. A device rings only once it is enabled below.</p>
          <div class="pr-set-row">
            <div class="pr-set-copy"><span class="pr-set-name" id="pr-master-k">Prayer alerts</span><span class="pr-set-sub">Fajr, Dohor and Maghrib, using each prayer's own setting</span></div>
            <button type="button" class="pr-switch${cfg.enabled ? ' is-on' : ''}" id="btn-prayer-master-toggle" role="switch" aria-checked="${cfg.enabled}" aria-labelledby="pr-master-k"><span class="pr-switch-track" aria-hidden="true"><i></i></span><span class="pr-switch-txt">${cfg.enabled ? 'On' : 'Off'}</span></button>
          </div>
          <div class="pr-set-row">
            <div class="pr-set-copy"><span class="pr-set-name" id="pr-chime-k">Chime</span><span class="pr-set-sub">Plays in Planner while it is open</span></div>
            <button type="button" class="pr-switch${cfg.chime ? ' is-on' : ''}" id="btn-prayer-sound-toggle" role="switch" aria-checked="${Boolean(cfg.chime)}" aria-labelledby="pr-chime-k"><span class="pr-switch-track" aria-hidden="true"><i></i></span><span class="pr-switch-txt">${cfg.chime ? 'On' : 'Off'}</span></button>
          </div>
          <div class="pr-set-block">
            <span class="pr-set-name" id="pr-pre-k">Remind me</span>
            <div class="pr-chips" role="group" aria-labelledby="pr-pre-k">
              ${preOptions
                .map((m) => {
                  const on = cfg.preRemindMin === m;
                  return `<button type="button" class="pl-chip pr-chip${on ? ' is-on' : ''}" data-prayer-pre="${m}" aria-pressed="${on}">${on ? plIcon('check', 'sm') : ''}${esc(preTxt(m))}</button>`;
                })
                .join('')}
            </div>
          </div>
          <div class="pr-device tone-${dev.tone}" id="pr-device">
            <span class="pr-set-name">This device</span>
            <p class="pr-device-state">${plIcon('device', 'sm')}<span>${esc(dev.text)}</span></p>
            ${dev.help ? `<p class="pr-set-sub">${esc(dev.help)}</p>` : ''}
            <p class="pr-set-sub tabular">${activeSubsCount} device${activeSubsCount === 1 ? '' : 's'} set up for alerts in total</p>
            <div class="pr-acts">
              <button type="button" class="pl-btn ${dev.armed ? 'secondary' : 'primary'} sm" id="btn-prayer-sub-device">${dev.armed ? 'Refresh this device' : 'Enable on this device'}</button>
              <button type="button" class="pl-btn secondary sm" id="btn-prayer-test-push">Send test alert</button>
            </div>
          </div>
        </div>
      </details>

      <details class="pl-drawer pr-drawer" data-w4-drawer="pr-location"${w4IsOpen('pr-location') ? ' open' : ''}>
        <summary><span class="pr-sum"><span>Location and calculation</span><span class="pr-sum-meta">${esc(cfg.locationName)} · ${esc(method.short)}</span></span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
        <div class="pr-set">
          <div class="pr-set-block">
            <span class="pr-set-name">Location</span>
            <p class="pr-set-sub"><strong>${esc(cfg.locationName)}</strong> · <span class="tabular" dir="ltr">${cfg.lat.toFixed(4)}°, ${cfg.lng.toFixed(4)}°</span> · ${esc(cfg.timeZone)}</p>
            <div class="pr-acts"><button type="button" class="pl-btn secondary sm" id="btn-prayer-gps">${plIcon('pin', 'sm')}<span>Use my location</span></button></div>
          </div>
          <div class="pr-set-block">
            <span class="pr-set-name" id="pr-city-k">Cities</span>
            <div class="pr-chips" role="group" aria-labelledby="pr-city-k">
              ${PRAYER_LOCATION_PRESETS.map((p) => {
                const on = Math.abs(p.lat - cfg.lat) < 0.03 && Math.abs(p.lng - cfg.lng) < 0.03;
                return `<button type="button" class="pl-chip pr-chip${on ? ' is-on' : ''}" data-prayer-preset="${p.id}" aria-pressed="${on}">${on ? plIcon('check', 'sm') : ''}${esc(p.label)}</button>`;
              }).join('')}
            </div>
          </div>
          <form id="prayer-custom-loc-form" class="pr-loc-form" aria-labelledby="pr-custom-k">
            <span class="pr-set-name" id="pr-custom-k">Custom location</span>
            <div class="pr-loc-grid">
              <label class="pl-field"><span class="pl-field-label">Name</span><input type="text" id="prayer-loc-label" class="pl-input" value="${esc(cfg.locationName)}" placeholder="City or label"></label>
              <label class="pl-field"><span class="pl-field-label">Latitude</span><input type="number" step="0.0001" id="prayer-loc-lat" class="pl-input tabular" value="${cfg.lat}" required inputmode="decimal" dir="ltr"></label>
              <label class="pl-field"><span class="pl-field-label">Longitude</span><input type="number" step="0.0001" id="prayer-loc-lng" class="pl-input tabular" value="${cfg.lng}" required inputmode="decimal" dir="ltr"></label>
              <label class="pl-field"><span class="pl-field-label">Time zone</span><input type="text" id="prayer-loc-tz" class="pl-input" value="${esc(cfg.timeZone)}" placeholder="Asia/Beirut" required dir="ltr"></label>
            </div>
            <div class="pr-acts"><button type="submit" class="pl-btn primary sm">Save location</button></div>
          </form>
          <div class="pr-set-block">
            <span class="pr-set-name" id="pr-method-k">Calculation method</span>
            <div class="pr-chips" role="group" aria-labelledby="pr-method-k">
              ${SHIA_METHODS.map((m) => {
                const on = cfg.method === m.id;
                return `<button type="button" class="pl-chip pr-chip${on ? ' is-on' : ''}" data-prayer-method="${m.id}" aria-pressed="${on}">${on ? plIcon('check', 'sm') : ''}${esc(m.short)}</button>`;
              }).join('')}
            </div>
            <p class="pr-set-sub">${esc(method.label.replace(/\s+—\s+/g, ', '))}</p>
          </div>
          <div class="pr-set-block">
            <span class="pr-set-name">Diagnostics</span>
            <dl class="pl-evidence">
              <div><dt>Date</dt><dd class="tabular" dir="ltr">${esc(today.isoDate)}</dd></div>
              <div><dt>Day of year</dt><dd class="tabular">${today.dayOfYear} of ${today.daysInYear}</dd></div>
              <div><dt>Solar declination</dt><dd class="tabular" dir="ltr">${today.declinationDeg >= 0 ? '+' : ''}${today.declinationDeg}°</dd></div>
              <div><dt>Equation of time</dt><dd class="tabular" dir="ltr">${today.eqtMinutes >= 0 ? '+' : ''}${today.eqtMinutes} min</dd></div>
              <div><dt>Devices set up</dt><dd class="tabular">${activeSubsCount}</dd></div>
            </dl>
          </div>
        </div>
      </details>
    `;
  }

  function renderPrayersView() {
    const root = document.getElementById('view-prayers');
    if (!root) return;
    const focusKey = w4FocusKey(root);
    root.innerHTML = buildPrayerDashboardHtml(Date.now());
    w4Refocus(root, focusKey);
  }

  function openPrayerSheet() {
    state.openClusterSheetId = '';
    const backdrop = document.getElementById('sheet-backdrop');
    if (backdrop) backdrop.hidden = true;
    state.activeTab = 'prayers';
    renderAll();
  }

  /* ============================================================================
     SLIDE-UP SHEETS: CLUSTER DRILLDOWN & BHFIRMS TEAM ROSTER MANAGER
     ============================================================================ */
  function openClusterSheet(clusterId) {
    state.openClusterSheetId = clusterId;
    state.openSheetKind = 'cluster';
    document.getElementById('sheet-dialog')?.classList.remove('is-composer-sheet');
    const cluster = CLUSTERS.find((c) => c.id === clusterId) || CLUSTERS[0];
    const backdrop = document.getElementById('sheet-backdrop');
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!backdrop || !titleWrap || !body) return;

    const now = Date.now();
    const items = state.reminders.filter(
      (r) => !r.completed && !r.deleted && (r.category || 'work') === clusterId
    );
    const completedInCluster = state.reminders
      .filter((r) => r.completed && !r.deleted && (r.category || 'work') === clusterId)
      .sort(
        (a, b) =>
          Number(b.completedAt || b.updatedAt || b.createdAt || 0) -
          Number(a.completedAt || a.updatedAt || a.createdAt || 0)
      );
    const svgIcon = CLUSTER_SVGS[cluster.id] || cluster.icon;

    titleWrap.innerHTML = `
      <div style="display:flex;align-items:center;gap:10px">
        <span class="bento-icon">${svgIcon}</span>
        <div>
          <strong style="font-size:15px">${esc(cluster.label)} (${items.length} active${completedInCluster.length ? ` · ${completedInCluster.length} done` : ''})</strong>
          <div style="font-size:11px;color:var(--text-muted)">${esc(cluster.sub)}</div>
        </div>
      </div>
    `;

    body.innerHTML = `
      <div style="display:flex;gap:6px;flex-wrap:wrap">
        <input
          type="text"
          id="sheet-quick-input"
          enterkeyhint="done"
          class="capture-input"
          style="flex:1;min-width:180px;padding:8px 10px;border-radius:9px;background:var(--bg-card);border:1px solid var(--border-strong)"
          placeholder="Add plan to ${esc(cluster.shortLabel)}… (Enter to save)"
        >
        <button type="button" class="capture-submit-btn" id="sheet-quick-add" data-cluster="${cluster.id}">Add</button>
        <button type="button" class="capture-details-btn" data-open-new-plan-cluster="${cluster.id}">+ Details</button>
      </div>
      <div class="ticker-list" style="max-height:62vh">
        ${
          items.length
            ? items.map((it) => renderTickerRowHtml(it, now)).join('')
            : `<div style="padding:20px;text-align:center;color:var(--text-muted)">No active items in ${esc(cluster.label)}.</div>`
        }
        ${
          completedInCluster.length
            ? `
          <div class="ticker-group-header" style="margin-top:8px">
            <span>✓ Previously Completed in ${esc(cluster.shortLabel)}</span>
            <span>${completedInCluster.length}</span>
          </div>
          ${completedInCluster.map((it) => renderTickerRowHtml(it, now)).join('')}
        `
            : ''
        }
      </div>
    `;
    backdrop.hidden = false;
  }

  // Changing or clearing the owner resets everything tied to the previous person: their link (a new one is
  // made only on the next explicit handoff), their note, stage and id. Returns whether an old link was dropped.
  function applyOwnerChange(item, newName, newId = '') {
    const before = String(item.assigneeName || '').trim().toLowerCase();
    const after = String(newName || '').trim().toLowerCase();
    // Same name and same (or no previous) member ID: only the identity is filled in. A different member who
    // happens to share the name is a real owner change: the old person's link and progress never carry over.
    if (before === after && (!newId || !item.assigneeId || item.assigneeId === newId)) {
      if (newId) item.assigneeId = newId;
      return false;
    }
    const hadLink = Boolean(item.taskToken);
    // Steps ticked through the previous person's link are their evidence, not the new owner's.
    const staffProgress =
      Boolean(item.staffUpdatedAt) || ['seen', 'working', 'blocked', 'done'].includes(String(item.delegationStatus || ''));
    if (staffProgress && Array.isArray(item.checklist)) item.checklist = item.checklist.map((s) => ({ ...s, done: false }));
    item.taskToken = '';
    item.staffNote = '';
    item.staffUpdatedAt = '';
    item.ownerStatusAt = 0;
    item.assigneeId = newId || '';
    if (after) {
      item.assigneeName = String(newName).trim();
      item.isDelegated = true;
      item.delegationStatus = 'assigned';
    } else {
      item.assigneeName = '';
      item.isDelegated = false;
      item.delegationStatus = '';
    }
    // Labels that still name the previous owner are cleared; callers set new ones for a new owner.
    // Drop a leading icon or symbol only; letters in any script (Arabic included) and digits are kept.
    const strip = (v) => String(v || '').replace(/^[^\p{L}\p{N}]+/u, '').trim().toLowerCase();
    if (before && strip(item.subTag) === before) item.subTag = '';
    if (before && strip(item.subGroup) === before) item.subGroup = '';
    return hadLink;
  }

  // Before an owner is changed or removed, warn when the current owner has a note, progress or a staff link.
  // Returns true to go ahead. Nothing is changed before this returns, so Cancel leaves every field as it was.
  function confirmOwnerChange(item, newName, newId = '') {
    const oldName = String(item?.assigneeName || '').trim();
    const nextName = String(newName || '').trim();
    const otherPerson = Boolean(newId && item?.assigneeId && item.assigneeId !== newId);
    if (!oldName || (oldName.toLowerCase() === nextName.toLowerCase() && !otherPerson)) return true;
    const stage = String(item.delegationStatus || '');
    const progress = ['seen', 'working', 'blocked', 'done'].includes(stage);
    const hasNote = Boolean(String(item.staffNote || '').trim());
    const hasLink = Boolean(item.taskToken);
    if (!hasNote && !progress && !hasLink) return true;
    const stageWord = { seen: 'seen', working: 'working on it', blocked: 'blocked', done: 'reported done' }[stage] || '';
    const otherRole = otherPerson ? state.teamRoster.find((m) => m.id === newId)?.role || '' : '';
    const lines = [
      !nextName
        ? `Remove ${oldName} as owner?`
        : otherPerson && oldName.toLowerCase() === nextName.toLowerCase()
          ? `Give this to the other ${nextName}${otherRole ? ` (${otherRole})` : ''}? They are a different person.`
          : `Change the owner from ${oldName} to ${nextName}?`,
      ''
    ];
    if (hasNote || progress) {
      const what = [hasNote ? `${oldName}'s note` : '', progress ? `their progress (${stageWord})` : ''].filter(Boolean).join(' and ');
      lines.push(`${what.charAt(0).toUpperCase()}${what.slice(1)} will be cleared and not shown to anyone else.`);
    }
    if (hasLink) {
      lines.push(
        `${oldName}'s staff link stops working after Planner syncs.${navigator.onLine === false ? ' You are offline now.' : ''}`
      );
    }
    lines.push(nextName ? `${nextName} gets a new link only when you share it.` : 'The plan becomes yours again.');
    try {
      return window.confirm(lines.join('\n'));
    } catch {
      return false;
    }
  }

  function ownerChangeNote(droppedLink) {
    if (!droppedLink) return '';
    // The relay may be slow or fail, so the old link is only promised to stop after a sync.
    return navigator.onLine === false
      ? ' The previous staff link stops working after Planner syncs. You are offline now.'
      : ' The previous staff link stops working after Planner syncs.';
  }

  function assignExistingTaskToMember(taskId, mem, sendWhatsApp = false) {
    const item = state.reminders.find((r) => r.id === taskId);
    if (!item || !mem) return false;
    if (plGuardReview([item.id])) return false;
    if (!confirmOwnerChange(item, mem.name, mem.id || '')) return false;
    const beforeSnap = {
      title: item.title,
      category: item.category,
      buId: item.buId,
      assigneeName: item.assigneeName,
      daySlot: item.daySlot
    };
    const dropped = applyOwnerChange(item, mem.name, mem.id || '');
    item.buId = mem.bu || item.buId || '';
    item.subTag = `👤 ${mem.name}`;
    item.subGroup = item.subTag;
    item.isDelegated = true;
    if (!item.delegationStatus) item.delegationStatus = 'assigned';
    item.updatedAt = Date.now();
    recordRoutingCorrection(beforeSnap, item);
    saveLocalState();
    renderAll();
    syncAll(item).catch(() => {});
    const backdrop = document.getElementById('sheet-backdrop');
    if (backdrop) backdrop.hidden = true;
    if (sendWhatsApp) {
      dispatchWhatsAppDelegation(item.id);
    } else {
      showToast(`Assigned to ${mem.name}. Not sent yet.${ownerChangeNote(dropped)}`);
    }
    return true;
  }

  function openTeamRosterSheet(rawOpts = false) {
    const backdrop = document.getElementById('sheet-backdrop');
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!backdrop || !titleWrap || !body) return;

    const opts =
      typeof rawOpts === 'boolean'
        ? {
            pickForDraft: rawOpts,
            existingTaskId: '',
            showAddForm: state.teamRoster.length === 0,
            manageMode: false,
            editMemberId: '',
            submitAction: 'assign'
          }
        : {
            pickForDraft: Boolean(rawOpts.pickForDraft),
            existingTaskId: String(rawOpts.existingTaskId || ''),
            showAddForm:
              rawOpts.showAddForm !== undefined
                ? Boolean(rawOpts.showAddForm)
                : state.teamRoster.length === 0 || Boolean(rawOpts.editMemberId),
            manageMode: Boolean(rawOpts.manageMode),
            editMemberId: String(rawOpts.editMemberId || ''),
            submitAction: String(rawOpts.submitAction || 'assign')
          };

    state.rosterSheetOpts = opts;
    state.openClusterSheetId = '';
    state.openSheetKind = 'roster';
    document.getElementById('sheet-dialog')?.classList.remove('is-composer-sheet');

    const existingTask = opts.existingTaskId
      ? state.reminders.find((r) => r.id === opts.existingTaskId)
      : null;
    const isDelegatingFlow = opts.pickForDraft || Boolean(existingTask);
    const hasRoster = state.teamRoster.length > 0;
    const editingMember = opts.editMemberId
      ? state.teamRoster.find((m) => m.id === opts.editMemberId)
      : null;
    const showForm = !hasRoster || opts.showAddForm || Boolean(editingMember);

    titleWrap.innerHTML = `
      <div>
        <strong class="pl-sheet-h">${
          existingTask
            ? 'Delegate task'
            : opts.pickForDraft
              ? 'Delegate task'
              : 'Team roster'
        }</strong>
        <div class="pl-sheet-sub">${
          existingTask
            ? 'Pick who handles this task or send a 1-tap WhatsApp tracking link'
            : hasRoster
              ? 'Tap any team member to assign in 1 tap, or send directly on WhatsApp'
              : 'Add a person below to delegate tasks & send live WhatsApp status links'
        }</div>
      </div>
    `;

    const timeChips = [
      { k: 'auto', lbl: 'Auto (24h)' },
      { k: 'tonight', lbl: 'Tonight' },
      { k: '1d', lbl: 'Tomorrow' },
      { k: '2d', lbl: 'In 2 days' },
      { k: '7d', lbl: 'In 7 days' },
      { k: 'park', lbl: 'No timer' }
    ];

    const taskCardHtml = existingTask
      ? `
        <div class="delegate-sheet-task-card">
          <div style="font-size:11px;font-weight:800;text-transform:uppercase;letter-spacing:0.05em;color:var(--brass)">Task to Delegate</div>
          <div style="font-size:14px;font-weight:700;color:var(--text-primary)">${esc(existingTask.title)}</div>
        </div>
      `
      : opts.pickForDraft
        ? `
        <div class="delegate-sheet-task-card">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
            <label for="delegate-sheet-task-input" style="font-size:11.5px;font-weight:800;color:var(--brass-bright)">
              What needs to be done?
            </label>
            ${
              state.draft.assigneeName
                ? `<span class="t-pill person">Selected: ${esc(state.draft.assigneeName)}</span>`
                : `<span style="font-size:11px;color:var(--text-muted)">Step 1: Task · Step 2: Tap Person</span>`
            }
          </div>
          <input
            type="text"
            id="delegate-sheet-task-input"
            class="delegate-sheet-input"
            value="${esc(state.draft.text)}"
            placeholder="Type task here (or leave empty to just select @Person)…"
          >
          <div class="horiz-pill-strip" style="flex-wrap:wrap">
            ${timeChips
              .map(
                (c) => `
              <button type="button" class="mini-chip ${state.draft.waitChoice === c.k ? 'active' : ''}" data-sheet-wait-chip="${c.k}">
                ${esc(c.lbl)}
              </button>
            `
              )
              .join('')}
          </div>
        </div>
      `
        : '';

    const sectionBarHtml = hasRoster
      ? `
        <div class="delegate-section-bar">
          <span class="delegate-section-title">Your Team (${state.teamRoster.length})</span>
          <div style="display:flex;align-items:center;gap:6px">
            <button type="button" class="mini-chip ${showForm && !editingMember ? 'active' : ''}" id="btn-toggle-roster-add">
              ${showForm && !editingMember ? 'Hide form' : 'Add person'}
            </button>
            <button type="button" class="mini-chip ${opts.manageMode ? 'active' : ''}" id="btn-toggle-roster-manage">
              ${opts.manageMode ? 'Done' : 'Edit list'}
            </button>
          </div>
        </div>
      `
      : '';

    const formCardHtml = showForm
      ? `
        <form id="roster-add-form" class="roster-form-card" autocomplete="off">
          <div style="display:flex;align-items:center;justify-content:space-between;gap:8px">
            <strong style="font-size:13px;color:var(--text-primary)">
              ${editingMember ? `Edit ${esc(editingMember.name)}` : 'Add a person'}
            </strong>
            ${
              hasRoster
                ? `<button type="button" class="mini-chip" id="btn-cancel-roster-form">Cancel</button>`
                : `<span style="font-size:11px;color:var(--text-muted)">Saved for 1-tap future delegation</span>`
            }
          </div>

          <input
            type="text"
            id="roster-name"
            class="roster-field"
            placeholder="Person's name (required, e.g. Ali)"
            value="${esc(editingMember ? editingMember.name : '')}"
            required
          >

          <input
            type="tel"
            id="roster-phone"
            class="roster-field"
            placeholder="WhatsApp number (optional, e.g. +961 3 123 456)"
            value="${esc(editingMember ? editingMember.phone || '' : '')}"
          >

          <div class="roster-form-grid-2">
            <select id="roster-bu" class="roster-field">
              ${getBusByFrequency().map(
                (b) =>
                  `<option value="${b.id}" ${(editingMember?.bu || 'holding') === b.id ? 'selected' : ''}>${esc(
                    b.short
                  )} — ${esc(b.label.replace(/^[^\s]+\s*/, ''))}</option>`
              ).join('')}
            </select>
            <input
              type="text"
              id="roster-role"
              class="roster-field"
              placeholder="Role / Title (optional)"
              value="${esc(editingMember ? editingMember.role || '' : '')}"
            >
          </div>

          <div class="roster-form-actions">
            ${
              editingMember
                ? `<button type="submit" class="delegate-btn-assign primary" data-roster-submit="save">Save changes</button>`
                : isDelegatingFlow
                  ? `
                    <button type="submit" class="delegate-btn-assign primary" data-roster-submit="assign">
                      Save and assign
                    </button>
                    <button type="submit" class="delegate-btn-wa" data-roster-submit="whatsapp">
                      Save and WhatsApp
                    </button>
                  `
                  : `<button type="submit" class="delegate-btn-assign primary" data-roster-submit="save">+ Add to Team</button>`
            }
          </div>
        </form>
      `
      : '';

    const memberRowsHtml = hasRoster
      ? `
        <div class="delegate-member-list">
          ${state.teamRoster
            .map((m) => {
              const buMeta = BHFIRMS_BUS.find((b) => b.id === m.bu);
              const initial = String(m.name || '?')
                .trim()
                .charAt(0)
                .toUpperCase();
              const isSelected =
                state.draft.assigneeId === m.id ||
                (state.draft.assigneeName &&
                  state.draft.assigneeName.toLowerCase() === String(m.name || '').toLowerCase());
              const hasDraftText = Boolean(state.draft.text.trim()) || Boolean(existingTask);

              return `
                <div class="delegate-member-card ${isSelected ? 'is-selected' : ''}">
                  <div class="delegate-member-main" data-pick-member="${esc(m.id)}" title="Tap to assign to ${esc(m.name)}">
                    <div class="delegate-member-avatar">${esc(initial)}</div>
                    <div class="delegate-member-info">
                      <div class="delegate-member-name-row">
                        <span>${esc(m.name)}</span>
                        <span class="t-pill">${esc(buMeta ? buMeta.short : m.bu)}</span>
                      </div>
                      <div class="delegate-member-sub">
                        ${m.role ? `${esc(m.role)} · ` : ''}${
                          m.phone
                            ? `${esc(m.phone)}`
                            : 'No WhatsApp number set'
                        }
                      </div>
                    </div>
                  </div>
                  <div class="delegate-member-actions">
                    ${
                      opts.manageMode
                        ? `
                          <button type="button" class="t-act-btn" data-edit-member="${esc(m.id)}">Edit</button>
                          <button type="button" class="t-act-btn danger" data-del-member="${esc(m.id)}">Remove</button>
                        `
                        : `
                          <button type="button" class="delegate-btn-assign ${hasDraftText ? 'primary' : ''}" data-pick-member="${esc(m.id)}">
                            ${hasDraftText ? 'Assign' : 'Select'}
                          </button>
                          <button type="button" class="delegate-btn-wa" data-wa-member="${esc(m.id)}" title="Assign &amp; send via WhatsApp">
                            WhatsApp
                          </button>
                        `
                    }
                  </div>
                </div>
              `;
            })
            .join('')}
        </div>
      `
      : '';

    body.innerHTML = `
      ${taskCardHtml}
      ${sectionBarHtml}
      ${formCardHtml}
      ${memberRowsHtml}
    `;
    backdrop.hidden = false;

    const sheetTaskInp = document.getElementById('delegate-sheet-task-input');
    if (sheetTaskInp) {
      sheetTaskInp.addEventListener('input', () => {
        state.draft.text = sheetTaskInp.value;
        const mainInp = document.getElementById('capture-input');
        if (mainInp) mainInp.value = sheetTaskInp.value;
        renderLiveAdvisorDrawer();
        const hasTxt = Boolean(state.draft.text.trim());
        body.querySelectorAll('.delegate-btn-assign[data-pick-member]').forEach((btn) => {
          btn.textContent = hasTxt ? 'Assign' : 'Select';
          btn.classList.toggle('primary', hasTxt);
        });
      });
    }
  }

  // Focus returns to whatever opened a sheet unless the caller moves focus itself.
  let sheetFocusOpener = null;
  let sheetFocusSuppressRestore = false;
  let sheetFocusKeepOpener = false;

  function describeFocusTarget(el) {
    if (!el || el === document.body) return null;
    return {
      el,
      id: el.id || '',
      act: el.getAttribute?.('data-act') || '',
      dataId: el.getAttribute?.('data-id') || '',
      planDate: el.getAttribute?.('data-plan-date') || ''
    };
  }

  function restoreSheetOpenerFocus() {
    const o = sheetFocusOpener;
    sheetFocusOpener = null;
    if (!o) return;
    let el = o.el && o.el.isConnected ? o.el : null;
    if (!el && o.id) el = document.getElementById(o.id);
    if (!el && o.act && o.dataId) {
      el =
        document.querySelector(`[data-act="${CSS.escape(o.act)}"][data-id="${CSS.escape(o.dataId)}"]`) ||
        document.querySelector(`[data-act="open-workbench"][data-id="${CSS.escape(o.dataId)}"]`) ||
        document.querySelector(`[data-act="recovery-open"][data-id="${CSS.escape(o.dataId)}"]`);
    }
    if (!el && o.act) el = document.querySelector(`[data-act="${CSS.escape(o.act)}"]`);
    if (!el) el = document.querySelector('#planning-head [data-act="open-date-picker"]');
    if (el && el.offsetParent !== null) el.focus({ preventScroll: true });
  }

  function closeActiveSheet(opts = {}) {
    const leavingReview = state.openSheetKind === 'evening_close' && state.ecDraft != null;
    const backdrop = document.getElementById('sheet-backdrop');
    const wasOpen = Boolean(backdrop && !backdrop.hidden);
    if (wasOpen) {
      sheetFocusSuppressRestore = opts.restoreFocus === false;
      sheetFocusKeepOpener = Boolean(opts.keepOpener);
    }
    state.plReview = null;
    state.plPreview = null;
    state.plMove = null;
    state.wbDraft = null;
    state.dlShare = null; // closing a preview (Cancel, Escape, Back, backdrop) records nothing
    state.dlDigest = null;
    state.ecDraft = null; // leaving Evening Close moves nothing; its saved choices resume on the next open
    state.aiAssist = null;
    state.aiFollowUp = null;
    document.getElementById('sheet-dialog')?.removeAttribute('data-sheet-kind');
    if (
      state.openSheetKind === 'notifications' &&
      Array.isArray(state.sheetOpenedWithUnreadIds) &&
      state.sheetOpenedWithUnreadIds.length > 0
    ) {
      const viewedIds = new Set(state.sheetOpenedWithUnreadIds);
      state.sheetOpenedWithUnreadIds = [];
      markNotificationsChecked((n) => n && viewedIds.has(n.id), true);
    }
    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = '';
    state.openSheetKind = '';
    state.newPlanForm = null;
    document.getElementById('sheet-dialog')?.classList.remove('is-composer-sheet');
    if (backdrop) backdrop.hidden = true;
    // The saved choices change the entry button even when no habit was edited.
    if (leavingReview || (pendingBackgroundRender && !isFormControlFocused())) {
      pendingBackgroundRender = false;
      renderAll();
    }
  }

  function syncNewPlanDomFieldsToState() {
    const f = state.newPlanForm;
    if (!f) return;
    const tEl = document.getElementById('np-title');
    if (tEl) f.title = tEl.value;
    const dEl = document.getElementById('np-plan-date');
    if (dEl) f.planDate = dEl.value;
    const tmEl = document.getElementById('np-plan-time');
    if (tmEl) f.planTime = tmEl.value;
    const recEl = document.getElementById('np-recur');
    if (recEl) f.recur = recEl.value;
    const slotEl = document.getElementById('np-day-slot');
    if (slotEl) f.daySlot = slotEl.value;
    const estEl = document.getElementById('np-est-min');
    if (estEl) f.estMin = Number(estEl.value || 20);
    const priEl = document.getElementById('np-priority');
    if (priEl) f.priority = priEl.value;
    const buEl = document.getElementById('np-bu');
    if (buEl) f.buId = buEl.value;
    const asgEl = document.getElementById('np-assignee');
    if (asgEl) f.assigneeName = asgEl.value;
    const ntEl = document.getElementById('np-notes');
    if (ntEl) f.notes = ntEl.value;
    const stEl = document.getElementById('np-step-input');
    if (stEl) f.pendingStep = stEl.value;
  }

  function renderNewPlanSheetBody(focusSelector = '') {
    const f = state.newPlanForm;
    const body = document.getElementById('sheet-body');
    const titleWrap = document.getElementById('sheet-title-wrap');
    if (!f || !body || !titleWrap) return;

    titleWrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-width:0">
        <div style="min-width:0">
          <strong class="pl-sheet-h">New plan</strong>
          <div class="pl-sheet-sub">Add another keeps the form open for the next one.</div>
        </div>
      </div>
    `;

    const baseIso = todayIso();
    const tomIso = shiftIsoDate(baseIso, 1);
    const whenPills = [
      { k: 'today', lbl: 'Today' },
      { k: 'tomorrow', lbl: 'Tomorrow' },
      { k: 'week', lbl: 'This Week' },
      { k: 'date', lbl: 'Pick Date' },
      { k: 'timer', lbl: 'Wait Timer' },
      { k: 'backlog', lbl: 'Someday' }
    ];

    const holdPills = [
      { k: '3h', lbl: '+3h' },
      { k: '1d', lbl: '+24h' },
      { k: '2d', lbl: '+2 Days' },
      { k: '5d', lbl: '+5d Ship' },
      { k: '7d', lbl: '+7 Days' }
    ];

    let scheduleDetailHtml = '';
    if (f.whenMode === 'timer') {
      scheduleDetailHtml = `
        <div class="np-when-pills" style="margin-top:4px">
          ${holdPills
            .map(
              (hp) => `
            <button type="button" class="mini-chip ${f.holdChoice === hp.k ? 'active' : ''}" data-np-hold="${hp.k}">
              ${esc(hp.lbl)}
            </button>
          `
            )
            .join('')}
        </div>
      `;
    } else if (f.whenMode === 'backlog') {
      scheduleDetailHtml = `
        <div style="font-size:11.5px;color:var(--text-muted);padding:3px 2px">
          Saved to Someday / Ideas with no date or alarm until you schedule it.
        </div>
      `;
    } else {
      const effectiveIso =
        f.planDate ||
        (f.whenMode === 'tomorrow' ? tomIso : f.whenMode === 'week' ? shiftIsoDate(baseIso, 3) : baseIso);
      const hasTime = Boolean(f.showTimePicker || f.planTime);
      const timeRowHtml = hasTime
        ? `
          <div class="np-time-active-row">
            <input type="time" id="np-plan-time" class="np-input" value="${esc(f.planTime || '09:00')}">
            <button type="button" class="np-btn-secondary" data-np-clear-time="1" >No time</button>
          </div>
        `
        : `
          <div class="np-time-toggle-row">
            <button type="button" class="np-time-chip" data-np-open-time="1">+ Reminder Time</button>
            <button type="button" class="np-time-chip preset" data-np-preset-time="09:00">09:00</button>
            <button type="button" class="np-time-chip preset" data-np-preset-time="13:00">13:00</button>
            <button type="button" class="np-time-chip preset" data-np-preset-time="18:00">18:00</button>
          </div>
        `;

      scheduleDetailHtml = `
        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="np-plan-date">Date</label>
            <input type="date" id="np-plan-date" class="np-input" value="${esc(effectiveIso)}">
          </div>
          <div class="np-field-wrap">
            <label class="np-sublabel" for="np-day-slot">Prayer Window</label>
            <select id="np-day-slot" class="np-input">
              <option value="morning" ${(!f.daySlot || f.daySlot === 'morning') ? 'selected' : ''}>Morning (Fajr - Dohor)</option>
              <option value="afternoon" ${f.daySlot === 'afternoon' ? 'selected' : ''}>Afternoon (Dohor - Maghrib)</option>
              <option value="evening" ${f.daySlot === 'evening' ? 'selected' : ''}>Evening (After Maghrib)</option>
            </select>
          </div>
        </div>
        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="np-est-min">Effort</label>
            <select id="np-est-min" class="np-input">
              ${[10, 15, 20, 30, 45, 60, 90]
                .map((m) => `<option value="${m}" ${Number(f.estMin || 20) === m ? 'selected' : ''}>${m} min</option>`)
                .join('')}
            </select>
          </div>
          <div class="np-field-wrap">
            <label class="np-sublabel" for="np-recur">Repeat</label>
            <select id="np-recur" class="np-input">
              <option value="none" ${(!f.recur || f.recur === 'none') ? 'selected' : ''}>One-time</option>
              <option value="daily" ${f.recur === 'daily' ? 'selected' : ''}>Daily</option>
              <option value="weekly" ${f.recur === 'weekly' ? 'selected' : ''}>Weekly</option>
            </select>
          </div>
        </div>
        ${timeRowHtml}
      `;
    }

    const activeClusterId = f.clusterId || detectCluster(f.title || '', '').id;
    const steps = Array.isArray(f.checklist) ? f.checklist : [];
    const hasAssignee = Boolean(String(f.assigneeName || '').trim());
    const buMeta = BHFIRMS_BUS.find((b) => b.id === f.buId);
    const moreSummaryParts = [];
    if (f.priority === 'p1') moreSummaryParts.push('P1 Critical');
    else if (f.priority === 'p2') moreSummaryParts.push('P2 High');
    if (buMeta) moreSummaryParts.push(buMeta.short);
    if (hasAssignee) moreSummaryParts.push(`@${String(f.assigneeName).trim()}`);
    if (f.notes) moreSummaryParts.push('Notes');
    const moreSummaryTxt = moreSummaryParts.length ? moreSummaryParts.join(' · ') : 'Optional';

    body.innerHTML = `
      <form id="new-plan-form" class="np-form" autocomplete="off">
        <div class="np-section">
          <label class="np-label" for="np-title">
            <span>What are you planning?</span>
          </label>
          <input
            type="text"
            id="np-title"
            class="np-title-input"
            value="${esc(f.title || '')}"
            placeholder="e.g. Review Q4 maintenance, Order spare parts…"
            required
          >
        </div>

        <div class="np-section">
          <div class="np-label">
            <span>When</span>
            <span id="np-when-summary" style="text-transform:none;letter-spacing:0;font-weight:600;color:var(--text-secondary)">
              ${
                f.whenMode === 'backlog'
                  ? 'Someday (unscheduled)'
                  : f.whenMode === 'timer'
                    ? 'Active countdown timer'
                    : `${esc(formatIsoFriendly(f.planDate || baseIso, true))}${f.planTime ? ` · ${esc(f.planTime)}` : ''}`
              }
            </span>
          </div>
          <div class="np-when-pills">
            ${whenPills
              .map(
                (wp) => `
              <button type="button" class="np-pill-btn ${f.whenMode === wp.k ? 'active' : ''}" data-np-when="${wp.k}">
                ${esc(wp.lbl)}
              </button>
            `
              )
              .join('')}
          </div>
          ${scheduleDetailHtml}
        </div>

        <div class="np-section">
          <div class="np-label">
            <span>Category</span>
            <span id="np-cat-hint" style="text-transform:none;letter-spacing:0;font-weight:500">${
              f.manualCluster ? 'Selected' : 'Auto-detected'
            }</span>
          </div>
          <div class="np-cat-grid">
            ${getClustersByFrequency().map((c) => {
              const svg = CLUSTER_SVGS[c.id] || '';
              return `
                <button
                  type="button"
                  class="np-cat-btn ${activeClusterId === c.id ? 'active' : ''}"
                  data-np-cat="${c.id}"
                >
                  ${svg}
                  <span>${esc(c.shortLabel)}</span>
                </button>
              `;
            }).join('')}
          </div>
        </div>

        <div class="np-section">
          <div class="np-label">
            <span>Checklist Steps</span>
            <span style="text-transform:none;letter-spacing:0;font-weight:500">${steps.length} step${steps.length === 1 ? '' : 's'}</span>
          </div>
          <div class="checklist-drawer-box" style="background:var(--bg-subtle)">
            ${steps
              .map(
                (st, idx) => `
              <div class="checklist-step-row">
                <span class="checklist-step-check" style="font-size:9px;color:var(--text-muted)">${idx + 1}</span>
                <span style="flex:1">${esc(st.text)}</span>
                <button type="button" class="mini-chip" data-np-del-step="${idx}" style="padding:1px 6px;font-size:10px" title="Remove step">✕</button>
              </div>
            `
              )
              .join('')}
            <div style="display:flex;gap:6px">
              <input
                type="text"
                id="np-step-input"
                class="bento-inline-input"
                enterkeyhint="done"
                value="${esc(f.pendingStep || '')}"
                placeholder="+ Add step & press Enter…"
              >
              <button type="button" class="bento-inline-btn ghost" id="btn-np-add-step">+ Add</button>
            </div>
          </div>
        </div>

        <div class="np-section">
          <button type="button" class="np-more-toggle" data-np-toggle-more="1">
            <span>${f.showMoreDetails ? 'Fewer details' : 'Priority, business unit, person and notes'}</span>
            <span style="font-size:11px;color:var(--text-muted);flex-shrink:0">${esc(moreSummaryTxt)}</span>
          </button>

          <div style="display:${f.showMoreDetails ? 'flex' : 'none'};flex-direction:column;gap:8px;padding-top:2px">
            <div class="np-meta-grid-3">
              <div class="np-field-wrap">
                <label class="np-sublabel" for="np-priority">Priority</label>
                <select id="np-priority" class="np-input">
                  <option value="p3" ${(!f.priority || f.priority === 'p3') ? 'selected' : ''}>Normal</option>
                  <option value="p2" ${f.priority === 'p2' ? 'selected' : ''}>P2 · High</option>
                  <option value="p1" ${f.priority === 'p1' ? 'selected' : ''}>P1 · Critical</option>
                </select>
              </div>
              <div class="np-field-wrap">
                <label class="np-sublabel" for="np-bu">Business Unit</label>
                <select id="np-bu" class="np-input">
                  <option value="">Personal / General</option>
                  ${getBusByFrequency().map(
                    (b) => `<option value="${b.id}" ${f.buId === b.id ? 'selected' : ''}>${esc(b.short)}</option>`
                  ).join('')}
                </select>
              </div>
              <div class="np-field-wrap">
                <label class="np-sublabel" for="np-assignee">Delegate To (@Staff)</label>
                <input
                  type="text"
                  id="np-assignee"
                  class="np-input"
                  value="${esc(f.assigneeName || '')}"
                  placeholder="Just me (or type name)"
                >
              </div>
            </div>
            ${
              state.teamRoster.length > 0
                ? `
              <div class="horiz-pill-strip" style="padding-top:2px">
                <span style="font-size:10.5px;color:var(--text-muted);flex-shrink:0">Team:</span>
                ${state.teamRoster
                  .map(
                    (m) => `
                  <button type="button" class="mini-chip ${(f.assigneeName || '').toLowerCase() === m.name.toLowerCase() ? 'active' : ''}" data-np-pick-person="${esc(m.name)}" data-np-pick-bu="${esc(m.bu || '')}">
                    ${esc(m.name)}
                  </button>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }
            <textarea
              id="np-notes"
              class="np-input"
              rows="2"
              placeholder="Optional notes, links, amounts, or context…"
              style="margin-top:2px"
            >${esc(f.notes || '')}</textarea>
          </div>
        </div>

        <div class="np-footer">
          <button type="button" class="np-btn-secondary" data-np-cancel="1">Cancel</button>
          <div class="np-footer-right">
            <button
              type="submit"
              id="btn-np-add-another"
              class="np-btn-secondary"
              data-np-submit="another"
              title="Save this plan and immediately add another one"
              style="${hasAssignee ? 'display:none' : ''}"
            >
              + Add Another
            </button>
            <button
              type="submit"
              id="btn-np-submit-wa"
              class="delegate-btn-wa"
              data-np-submit="whatsapp"
              style="${hasAssignee ? '' : 'display:none'}"
            >
              WhatsApp
            </button>
            <button type="submit" id="btn-np-submit-save" class="np-btn-primary" data-np-submit="save">
              ${hasAssignee ? 'Assign' : 'Add Plan'}
            </button>
          </div>
        </div>
      </form>
    `;

    body.scrollLeft = 0;

    if (focusSelector) {
      setTimeout(() => {
        const el = document.querySelector(focusSelector);
        if (el && typeof el.focus === 'function') {
          try {
            el.focus({ preventScroll: true });
          } catch {
            el.focus();
          }
          body.scrollLeft = 0;
          if (focusSelector === '#np-plan-date' && typeof el.showPicker === 'function') {
            try { el.showPicker(); } catch {}
          }
        }
      }, 25);
    }
  }

  function openNewPlanSheet(prefillOpts = {}) {
    const backdrop = document.getElementById('sheet-backdrop');
    const dialog = document.getElementById('sheet-dialog');
    const body = document.getElementById('sheet-body');
    if (!backdrop) return;

    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = '';
    state.openSheetKind = 'new_plan';
    dialog?.classList.add('is-composer-sheet');

    const baseIso = todayIso();
    const tomIso = shiftIsoDate(baseIso, 1);
    const selIso =
      state.selectedPlanDate && state.selectedPlanDate !== 'all' ? state.selectedPlanDate : '';

    const capVal = document.getElementById('capture-input')?.value?.trim() || '';
    const initTitle =
      prefillOpts.title !== undefined
        ? String(prefillOpts.title)
        : prefillOpts.fromDraft || capVal
          ? capVal || state.draft.text || ''
          : '';

    const enginePreview = initTitle ? planDraftWithEngine(initTitle)?.items?.[0] : null;
    const draftCatSel = state.draft.clusterOverride || '';
    const manualCluster = Boolean(prefillOpts.manualCluster || prefillOpts.clusterId || draftCatSel);
    const clusterId =
      prefillOpts.clusterId ||
      draftCatSel ||
      enginePreview?.category ||
      detectCluster(initTitle, '').id;

    let whenMode = prefillOpts.whenMode || '';
    let planDate = prefillOpts.planDate || '';
    let holdChoice = '1d';

    if (!whenMode) {
      if (state.draft.whenOverride === 'tomorrow' || enginePreview?.horizon === 'tomorrow') {
        whenMode = 'tomorrow';
        planDate = enginePreview?.planDate || tomIso;
      } else if (state.draft.whenOverride === 'week' || enginePreview?.horizon === 'week') {
        whenMode = 'week';
        planDate = enginePreview?.planDate || shiftIsoDate(baseIso, 3);
      } else if (state.draft.whenOverride === 'backlog' || enginePreview?.horizon === 'backlog') {
        whenMode = 'backlog';
        planDate = '';
      } else if (selIso) {
        whenMode = selIso === baseIso ? 'today' : selIso === tomIso ? 'tomorrow' : 'date';
        planDate = selIso;
      } else if (clusterId === 'ideas' || clusterId === 'want_to_do') {
        whenMode = 'backlog';
        planDate = '';
      } else {
        whenMode = 'today';
        planDate = enginePreview?.planDate || baseIso;
      }
    } else if (!planDate && whenMode !== 'backlog' && whenMode !== 'timer') {
      planDate =
        whenMode === 'tomorrow'
          ? tomIso
          : whenMode === 'week'
            ? shiftIsoDate(baseIso, 3)
            : baseIso;
    }

    const initPriority = prefillOpts.priority || state.draft.priority || enginePreview?.priority || 'p3';
    const initBuId = prefillOpts.buId || (state.draft.buOverride === '__personal__' ? '' : state.draft.buOverride) || state.draft.assigneeBu || enginePreview?.buId || '';
    const initAssignee = prefillOpts.assigneeName || state.draft.assigneeName || enginePreview?.assigneeName || '';
    const initNotes = prefillOpts.notes || state.draft.notes || '';
    const initPlanTime = prefillOpts.planTime || '';
    const initDaySlot = prefillOpts.daySlot || state.draft.daySlotOverride || enginePreview?.daySlot || 'morning';
    const initEstMin = Number(prefillOpts.estMin || state.draft.estMinOverride || enginePreview?.estMin || 20);

    state.newPlanForm = {
      title: initTitle,
      whenMode,
      planDate,
      planTime: initPlanTime,
      daySlot: initDaySlot,
      estMin: initEstMin,
      showTimePicker: Boolean(initPlanTime),
      holdChoice,
      recur: prefillOpts.recur || state.draft.recur || 'none',
      clusterId,
      manualCluster,
      priority: initPriority,
      buId: initBuId,
      assigneeName: initAssignee,
      notes: initNotes,
      showMoreDetails: Boolean(
        initPriority !== 'p3' || initBuId || initAssignee || initNotes
      ),
      checklist: Array.isArray(prefillOpts.checklist)
        ? [...prefillOpts.checklist]
        : Array.isArray(enginePreview?.checklist) && enginePreview.checklist.length > 0
          ? [...enginePreview.checklist]
          : parseChecklistStepsFromText(state.draft.checklistRaw || ''),
      pendingStep: ''
    };

    backdrop.hidden = false;
    if (body) {
      body.scrollTop = 0;
      body.scrollLeft = 0;
    }

    const isTouchViewport =
      typeof window !== 'undefined' &&
      (window.innerWidth <= 820 || Boolean(window.matchMedia?.('(pointer: coarse)')?.matches));
    const initialFocus = prefillOpts.focusDate
      ? '#np-plan-date'
      : prefillOpts.forceFocus || !isTouchViewport
        ? '#np-title'
        : '';
    renderNewPlanSheetBody(initialFocus);
  }

  async function submitNewPlanForm(submitMode = 'save') {
    syncNewPlanDomFieldsToState();
    const f = state.newPlanForm;
    if (!f) return;
    const rawTitle = String(f.title || '').trim();
    if (!rawTitle) {
      showToast('Enter what you are planning first');
      document.getElementById('np-title')?.focus();
      return;
    }

    const steps = Array.isArray(f.checklist) ? [...f.checklist] : [];
    const pending = String(f.pendingStep || '').trim();
    if (pending) {
      steps.push({
        id: `st_${Date.now().toString(36)}_${steps.length}`,
        text: pending,
        done: false
      });
    }

    const baseIso = todayIso();
    const tomIso = shiftIsoDate(baseIso, 1);
    const chosenCluster = f.manualCluster
      ? f.clusterId || 'work'
      : detectCluster(rawTitle, '').id;

    let explicitTiming = null;
    let horizon = 'today';

    if (f.whenMode === 'backlog') {
      explicitTiming = {
        targetAt: 0,
        planDate: '',
        hasAlarm: false,
        label: 'Someday',
        isHold: false,
        horizon: 'backlog',
        recur: 'none'
      };
      horizon = 'backlog';
    } else if (f.whenMode === 'timer') {
      const ctx = extractSmartContext(rawTitle);
      explicitTiming = resolveTimingFromChoice(
        f.holdChoice || '1d',
        rawTitle,
        chosenCluster,
        ctx.amount,
        ''
      );
      horizon = explicitTiming.horizon || 'tomorrow';
    } else {
      const targetIso =
        f.planDate && /^\d{4}-\d{2}-\d{2}$/.test(f.planDate)
          ? f.planDate
          : f.whenMode === 'tomorrow'
            ? tomIso
            : f.whenMode === 'week'
              ? shiftIsoDate(baseIso, 3)
              : baseIso;
      horizon = horizonFromIso(targetIso);
      let targetAt = 0;
      let hasAlarm = false;
      if (f.planTime && /^\d{1,2}:\d{2}$/.test(f.planTime)) {
        const [yy, mm, dd] = targetIso.split('-').map(Number);
        const [hh, mi] = f.planTime.split(':').map(Number);
        targetAt = new Date(yy, mm - 1, dd, hh, mi, 0, 0).getTime();
        hasAlarm = true;
      } else if (f.recur === 'daily' || f.recur === 'weekly') {
        const [yy, mm, dd] = targetIso.split('-').map(Number);
        targetAt = new Date(yy, mm - 1, dd, 9, 0, 0, 0).getTime();
        hasAlarm = true;
      }
      explicitTiming = {
        targetAt,
        planDate: targetIso,
        hasAlarm,
        label: formatIsoFriendly(targetIso, false),
        isHold: isHoldOrTimerCategory(chosenCluster) && targetAt > 0,
        horizon,
        recur: f.recur || 'none'
      };
    }

    // Clear top draft if it was prefilled into the modal
    state.draft = createEmptyDraft();
    const capInp = document.getElementById('capture-input');
    if (capInp) {
      capInp.value = '';
      capInp.style.height = 'auto';
    }

    await addQuickInlineTask({
      title: rawTitle,
      keepRawTitle: true,
      clusterId: chosenCluster,
      horizon,
      daySlot: f.daySlot || 'morning',
      estMin: Number(f.estMin || 20),
      explicitTiming,
      priority: f.priority || 'p3',
      buId: f.buId || '',
      assigneeName: String(f.assigneeName || '').trim(),
      notes: f.notes || '',
      checklist: steps,
      sendWhatsApp: submitMode === 'whatsapp',
      silentToast: submitMode === 'another'
    });

    if (submitMode === 'another') {
      state.newPlanForm = {
        ...f,
        title: '',
        planTime: '',
        showTimePicker: false,
        notes: '',
        checklist: [],
        pendingStep: ''
      };
      renderNewPlanSheetBody('#np-title');
      showToast('✓ Saved! Add your next plan');
      return;
    }

    closeActiveSheet();
    renderAll();
  }

  // Plain status at the top of plan details: why it waits, when it unlocks, or that it needs review.
  function wbStatusHtml(item) {
    const now = Date.now();
    if (item.completed) return `<p class="wb-status tone-ready" role="status">Done ${esc(plDayWord(epochToIsoLocal(item.completedAt || item.updatedAt || now)))}${item.delegationStatus === 'verified' ? ', verified by you' : ''}.</p>`;
    if (isReadyNowItem(item, now)) {
      return `<p class="wb-status tone-ready" role="status">${item.delegationStatus === 'done' ? `${esc(item.assigneeName || 'Staff')} reported this done. It completes only when you review and verify it.` : 'Ready to verify: the wait is over. Review the evidence, then verify.'}</p>`;
    }
    const t = Number(item.matureAt || item.dueAt || 0);
    if (isHoldOrTimerRecord(item) && t > now) {
      return `<p class="wb-status tone-hold" role="status">${esc(tkWaitWhy(item, now))}. Becomes actionable ${esc(plUnlockText(t))}.</p>`;
    }
    if (isDelegatedItem(item) && item.assigneeName) {
      const st = dlStage(item, now);
      return `<p class="wb-status tone-${st.tone}" role="status">@${esc(item.assigneeName)}: ${esc(st.label)}. Updated ${esc(dlRelTime(dlLastUpdateAt(item), now))}.</p>`;
    }
    return '';
  }

  function renderWorkbenchStepsHtml() {
    const steps = state.wbDraft?.checklist || [];
    const done = steps.filter((s) => s.done).length;
    return `
      <div class="wb-steps-head"><span>Checklist</span><span class="tabular">${done} of ${steps.length} done</span></div>
      ${steps
        .map(
          (st) => `
        <div class="checklist-step-row ${st.done ? 'done' : ''}">
          <button type="button" class="checklist-step-check" role="checkbox" aria-checked="${st.done ? 'true' : 'false'}" data-wb-step-toggle="${esc(st.id)}" aria-label="${esc(st.text)}">${st.done ? plIcon('check', 'sm') : ''}</button>
          <span class="wb-step-text">${esc(st.text)}</span>
          <button type="button" class="adv-x-btn" data-wb-step-del="${esc(st.id)}" aria-label="Remove step ${esc(st.text)}">${plIcon('x', 'sm')}</button>
        </div>
      `
        )
        .join('')}
      <div class="wb-step-add">
        <label class="sr-only" for="wb-step-input">Add a step</label>
        <input type="text" class="bento-inline-input" id="wb-step-input" data-wb-step-input="1" enterkeyhint="done" placeholder="Add a step">
        <button type="button" class="bento-inline-btn ghost" data-wb-step-add="1">Add step</button>
      </div>
    `;
  }

  function refreshWorkbenchSteps(focusSel = '') {
    const box = document.getElementById('wb-steps-box');
    if (!box) return;
    box.innerHTML = renderWorkbenchStepsHtml();
    if (focusSel) box.querySelector(focusSel)?.focus({ preventScroll: true });
  }

  function addWorkbenchStep() {
    const inp = document.getElementById('wb-step-input');
    const txt = inp?.value?.trim() || '';
    if (!txt || !state.wbDraft) return;
    state.wbDraft.checklist.push({
      id: `st_${Date.now().toString(36)}_${state.wbDraft.checklist.length}`,
      text: txt,
      done: false
    });
    refreshWorkbenchSteps('#wb-step-input');
  }

  function openTaskWorkbenchSheet(taskId) {
    const item = state.reminders.find((r) => r.id === taskId);
    if (!item) return;
    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = taskId;
    state.openSheetKind = 'workbench';
    document.getElementById('sheet-dialog')?.classList.add('is-composer-sheet');
    document.getElementById('sheet-dialog')?.setAttribute('data-sheet-kind', 'detail');

    const backdrop = document.getElementById('sheet-backdrop');
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!backdrop || !titleWrap || !body) return;

    const cluster = CLUSTERS.find((c) => c.id === item.category) || CLUSTERS[3];
    // Checklist edits stay staged in this draft until Save; Cancel or Close discards them.
    state.wbDraft = {
      id: item.id,
      checklist: (Array.isArray(item.checklist) ? item.checklist : []).map((s) => ({ ...s }))
    };
    // A hold's own unlock time wins over an older alarm time, so Save keeps a hold that was told to wait longer.
    const holdLike = isHoldOrTimerRecord(item);
    const targetAt = holdLike ? Number(item.matureAt || item.dueAt || 0) : Number(item.dueAt || item.matureAt || 0);
    // A hold's date is its unlock day, even where an older plan date was left behind.
    const planDateVal = holdLike && targetAt > 0 ? epochToIsoLocal(targetAt) : itemIsoDate(item);
    let planTimeVal = '';
    if (targetAt > 0 && (item.hasAlarm || isHoldOrTimerRecord(item))) {
      const d = new Date(targetAt);
      const pad = (n) => String(n).padStart(2, '0');
      planTimeVal = `${pad(d.getHours())}:${pad(d.getMinutes())}`;
    }

    const hasWbTime = Boolean(planTimeVal);

    titleWrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%;min-width:0">
        <div style="min-width:0">
          <strong class="pl-sheet-h">Plan details</strong>
          <div class="pl-sheet-sub">${esc(cluster.label)} · Changes save when you tap Save</div>
        </div>
      </div>
    `;

    body.innerHTML = `
      <form id="workbench-save-form" class="np-form" autocomplete="off">
        <input type="hidden" id="wb-task-id" value="${esc(item.id)}">
        ${wbStatusHtml(item)}
        ${plFocusStartHtml(item)}

        <div class="np-section">
          <label class="np-label" for="wb-title">Title</label>
          <input type="text" id="wb-title" class="np-title-input" value="${esc(item.title)}" required>
        </div>

        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-plan-date">Date</label>
            <input type="date" id="wb-plan-date" class="np-input" value="${esc(planDateVal)}">
          </div>

          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-horizon">When</label>
            <select id="wb-horizon" class="np-input">
              <option value="today" ${(item.horizon || 'today') === 'today' ? 'selected' : ''}>Today</option>
              <option value="tomorrow" ${item.horizon === 'tomorrow' ? 'selected' : ''}>Tomorrow</option>
              <option value="week" ${item.horizon === 'week' ? 'selected' : ''}>This week</option>
              <option value="backlog" ${item.horizon === 'backlog' ? 'selected' : ''}>Someday</option>
            </select>
          </div>
        </div>

        <span class="np-sublabel" id="wb-time-label">Alert time ${hasWbTime ? '' : '<span class="wb-off">(none: no alert will ring)</span>'}</span>
        <div id="wb-time-container" role="group" aria-labelledby="wb-time-label">
          ${
            hasWbTime
              ? `
            <div class="np-time-active-row">
              <input type="time" id="wb-plan-time" class="np-input" value="${esc(planTimeVal)}">
              <button type="button" class="np-btn-secondary" data-wb-clear-time="1">No alert</button>
            </div>
          `
              : `
            <div class="np-time-toggle-row">
              <button type="button" class="np-time-chip" data-wb-open-time="1">Add alert time</button>
              <button type="button" class="np-time-chip preset" data-wb-preset-time="09:00">09:00</button>
              <button type="button" class="np-time-chip preset" data-wb-preset-time="13:00">13:00</button>
              <button type="button" class="np-time-chip preset" data-wb-preset-time="18:00">18:00</button>
            </div>
          `
          }
        </div>

        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-day-slot">Prayer window</label>
            <select id="wb-day-slot" class="np-input">
              <option value="morning" ${(!item.daySlot || item.daySlot === 'morning') ? 'selected' : ''}>Morning (Fajr - Dohor)</option>
              <option value="afternoon" ${item.daySlot === 'afternoon' ? 'selected' : ''}>Afternoon (Dohor - Maghrib)</option>
              <option value="evening" ${item.daySlot === 'evening' ? 'selected' : ''}>Evening (After Maghrib)</option>
            </select>
          </div>

          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-est-min">Length</label>
            <select id="wb-est-min" class="np-input">
              ${[10, 15, 20, 30, 45, 60, 90, 120]
                .map((m) => `<option value="${m}" ${Number(item.estMin || 20) === m ? 'selected' : ''}>${m} min</option>`)
                .join('')}
            </select>
          </div>
        </div>

        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-cluster">Category</label>
            <select id="wb-cluster" class="np-input">
              ${getClustersByFrequency().map(
                (c) => `<option value="${c.id}" ${item.category === c.id ? 'selected' : ''}>${esc(c.label)}</option>`
              ).join('')}
            </select>
          </div>

          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-priority">Priority</label>
            <select id="wb-priority" class="np-input">
              <option value="p3" ${(!item.priority || item.priority === 'p3') ? 'selected' : ''}>Normal</option>
              <option value="p2" ${item.priority === 'p2' ? 'selected' : ''}>High</option>
              <option value="p1" ${item.priority === 'p1' ? 'selected' : ''}>Critical</option>
            </select>
          </div>
        </div>

        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-recur">Repeats</label>
            <select id="wb-recur" class="np-input">
              <option value="none" ${!item.recur || item.recur === 'none' ? 'selected' : ''}>Does not repeat</option>
              <option value="daily" ${item.recur === 'daily' ? 'selected' : ''}>Every day</option>
              <option value="weekly" ${item.recur === 'weekly' ? 'selected' : ''}>Every week</option>
            </select>
          </div>
          <div class="np-field-wrap">
            <span class="np-sublabel">Checklist</span>
            <span class="wb-progress tabular">${(() => {
              const st = Array.isArray(item.checklist) ? item.checklist : [];
              return st.length ? `${st.filter((s) => s.done).length} of ${st.length} steps done` : 'No steps yet';
            })()}</span>
          </div>
        </div>

        <div class="np-datetime-2col">
          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-bu">Business unit</label>
            <select id="wb-bu" class="np-input">
              <option value="">Personal / General</option>
              ${getBusByFrequency().map(
                (b) => `<option value="${b.id}" ${item.buId === b.id ? 'selected' : ''}>${esc(b.short)}</option>`
              ).join('')}
            </select>
          </div>

          <div class="np-field-wrap">
            <label class="np-sublabel" for="wb-assignee">Assigned to</label>
            <input type="text" id="wb-assignee" class="np-input" value="${esc(item.assigneeName || '')}" placeholder="Just me (or name)">
            <input type="hidden" id="wb-assignee-id" value="${esc(findRosterMemberFor(item)?.id || '')}">
          </div>
        </div>

        ${
          state.teamRoster.length > 0
            ? `
          <div class="horiz-pill-strip" role="group" aria-label="Team">
            <span style="font-size:10.5px;color:var(--text-muted);flex-shrink:0">Team:</span>
            ${state.teamRoster
              .map((m) => {
                const on = findRosterMemberFor(item)?.id === m.id;
                return `
              <button type="button" class="mini-chip${on ? ' active' : ''}" data-wb-pick-person="${esc(m.name)}" data-wb-pick-id="${esc(m.id)}" data-wb-pick-bu="${esc(m.bu || '')}" aria-pressed="${on}">
                ${esc(rosterLabel(m))}
              </button>
            `;
              })
              .join('')}
          </div>
        `
            : ''
        }

        <div class="np-field-wrap">
          <label class="np-sublabel" for="wb-notes">Notes</label>
          <textarea id="wb-notes" class="np-input" rows="2" placeholder="Add context, links, amounts, or instructions…">${esc(item.notes || '')}</textarea>
        </div>

        <div class="checklist-drawer-box wb-steps-box" id="wb-steps-box">
          ${renderWorkbenchStepsHtml()}
        </div>

        <div class="np-footer">
          <button type="button" class="t-act-btn danger" data-act="delete" data-id="${esc(item.id)}">Delete</button>
          <div class="np-footer-right">
            ${
              item.buId === 'tech' || (window.PlannerEngine?.routeDomainAndPerson?.(item.title || '')?.isTheoCandidate ?? false)
                ? `<button type="button" class="np-btn-secondary" data-act="hand-to-theo" data-id="${esc(item.id)}">Hand to THEO</button>`
                : ''
            }
            <button type="button" class="np-btn-secondary" data-wb-cancel="1">Cancel</button>
            ${
              !item.completed &&
              (isReadyNowItem(item, Date.now()) ||
                (isDelegatedItem(item) && item.assigneeName) ||
                (isHoldOrTimerRecord(item) && Number(item.matureAt || item.dueAt || 0) > Date.now()))
                ? `<button type="button" class="np-btn-secondary wb-verify" data-act="open-verify" data-id="${esc(item.id)}">Review and verify</button>`
                : `<button type="button" class="np-btn-secondary" data-act="wb-complete" data-id="${esc(item.id)}">${item.completed ? 'Reopen' : 'Complete'}</button>`
            }
            <button type="submit" class="np-btn-secondary" data-wb-submit="whatsapp" aria-label="Save and open WhatsApp">Save and WhatsApp</button>
            <button type="submit" class="np-btn-primary" data-wb-submit="save">Save</button>
          </div>
        </div>
      </form>
    `;

    backdrop.hidden = false;
    body.scrollTop = 0;
    body.scrollLeft = 0;
    state.wbOpenSig = wbFormSig();
  }

  async function refreshIngestTokensFromStore() {
    if (!hasPairedStoreKey() || !CLOUD_URL || !CLOUD_KEY) return;
    if (isHeadlessQuarantine() && !window.__PLANNER_ALLOW_PAIR_MOCK_FETCH) return;
    // A reply for an earlier sign-in is dropped: tokens are only ever listed for the owner who asked.
    const ownerEp = plOwnerEpoch;
    const keyAt = CLOUD_KEY;
    state.ingestBusy = true;
    try {
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ key: keyAt, op: 'list_ingest_tokens' })
      });
      if (res.ok) {
        const data = await res.json().catch(() => null);
        if (ownerEp === plOwnerEpoch && data?.ok && Array.isArray(data.items)) {
          state.ingestTokens = data.items;
        }
      }
    } catch {} finally {
      state.ingestBusy = false;
      if (state.openSheetKind === 'text_setup' && !document.getElementById('sheet-backdrop')?.hidden) {
        renderTextAutomationSheetBody();
      }
    }
  }

  async function mintNewIngestToken() {
    if (!hasPairedStoreKey() || !CLOUD_URL || !CLOUD_KEY) {
      showToast('Pair this device first to mint a scoped Text-to-Plan token');
      return;
    }
    const ownerEp = plOwnerEpoch;
    const keyAt = CLOUD_KEY;
    state.ingestBusy = true;
    renderTextAutomationSheetBody();
    try {
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          key: keyAt,
          op: 'mint_ingest_token',
          label: 'iPhone Text to Plan'
        })
      });
      const data = await res.json().catch(() => null);
      if (ownerEp !== plOwnerEpoch) return; // signed out or switched meanwhile: the token is never shown here
      if (res.ok && data?.ok && data.token) {
        state.mintedIngestToken = data.token;
        try {
          navigator.clipboard?.writeText(data.token)?.catch?.(() => {});
        } catch {}
        showToast('Token generated & copied! Paste into Text to Plan shortcut');
        await refreshIngestTokensFromStore();
      } else {
        showToast(data?.error || 'Could not mint Text-to-Plan token');
      }
    } catch {
      showToast('Relay unreachable while minting token');
    } finally {
      state.ingestBusy = false;
      if (state.openSheetKind === 'text_setup' && !document.getElementById('sheet-backdrop')?.hidden) {
        renderTextAutomationSheetBody();
      }
    }
  }

  async function revokeIngestTokenById(tokenId) {
    if (!tokenId || !hasPairedStoreKey() || !CLOUD_URL || !CLOUD_KEY) return;
    const ownerEp = plOwnerEpoch;
    const keyAt = CLOUD_KEY;
    try {
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({
          key: keyAt,
          op: 'revoke_ingest_token',
          id: tokenId
        })
      });
      if (ownerEp !== plOwnerEpoch) return;
      if (res.ok) {
        state.ingestTokens = (state.ingestTokens || []).filter((t) => t.id !== tokenId);
        renderTextAutomationSheetBody();
        showToast('Revoked Text-to-Plan token');
      }
    } catch {}
  }

  function renderTextAutomationSheetBody() {
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!titleWrap || !body) return;

    const paired = hasPairedStoreKey();
    const tokens = Array.isArray(state.ingestTokens) ? state.ingestTokens : [];
    const minted = state.mintedIngestToken || '';
    const externalVoiceShortcutUrl =
      'https://theo.husseinbdeir.workers.dev/assets/Voice-to-Plan.shortcut';
    const externalShortcutUrl =
      'https://theo.husseinbdeir.workers.dev/assets/Text-to-Plan.shortcut';
    const externalScreenshotShortcutUrl =
      'https://theo.husseinbdeir.workers.dev/assets/Screenshot-to-Plan.shortcut';

    titleWrap.innerHTML = `
      <div>
        <strong style="font-size:15px">Voice, Scan, Text &amp; Siri Automation</strong>
        <div style="font-size:11px;color:var(--text-muted)">Speak a voice note, scan a Whish/WhatsApp screenshot, or trigger the iPhone Action Button directly into Planner</div>
      </div>
    `;

    body.innerHTML = `
      <div class="text-setup-card">
        <div style="font-size:12.5px;font-weight:700;color:var(--text-primary)">1. Scoped Write-Only Capture Token</div>
        <div style="font-size:11.5px;color:var(--text-secondary)">
          Powers <strong>Voice to Plan</strong> (Workers AI Whisper, EN + Lebanese Arabic), <strong>Screenshot to Plan</strong> (Workers AI Vision with 1-tap confirm), <strong>Text to Plan</strong>, <strong>Siri</strong>, and the <strong>Action Button</strong>. Tokens can only file plans and can be revoked anytime.
        </div>
        ${
          !paired
            ? `<div style="font-size:12px;color:var(--amber);font-weight:600">Pair this device first using the 6-digit code banner above to generate a token.</div>`
            : `
          <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
            <button type="button" class="np-btn-primary" id="btn-mint-ingest-token" data-text-act="mint-token" ${state.ingestBusy ? 'disabled' : ''}>
              ${state.ingestBusy ? 'Working…' : minted ? 'Generate Another Token' : 'Generate Scoped Token'}
            </button>
          </div>
          ${
            minted
              ? `
            <div class="text-token-box">${esc(minted)}</div>
            <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
              <button type="button" class="mini-chip active" data-text-act="copy-token">Copy Token</button>
              <span style="font-size:11px;color:var(--text-muted)">Shown once — paste it when importing Voice to Plan or Text to Plan</span>
            </div>
          `
              : ''
          }
          ${
            tokens.length > 0
              ? `
            <div style="display:flex;flex-direction:column;gap:4px;margin-top:4px">
              <div style="font-size:11px;font-weight:700;color:var(--text-muted);text-transform:uppercase">Active Tokens (${tokens.length})</div>
              ${tokens
                .map(
                  (t) => `
                <div class="adv-multi-row">
                  <div class="adv-multi-row-main">
                    <span class="t-pill tabular">${esc(t.prefix || 'pln_ing_')}</span>
                    <span style="font-size:12px;font-weight:600">${esc(t.label || 'iPhone Shortcut')}</span>
                    <span style="font-size:10.5px;color:var(--text-muted)">${t.lastUsedAt ? `Used ${esc(formatRelativeNotifTime(t.lastUsedAt))}` : 'Unused'}</span>
                  </div>
                  <button type="button" class="mini-chip" data-text-act="revoke-token" data-token-id="${esc(t.id)}">Revoke</button>
                </div>
              `
                )
                .join('')}
            </div>
          `
              : ''
          }
        `
        }
      </div>

      <div class="text-setup-card">
        <div style="font-size:12.5px;font-weight:700;color:var(--text-primary)">2. Voice, Receipt Scan &amp; Apple Shortcuts</div>
        <div style="font-size:11.5px;color:var(--text-secondary)">
          Tap the <strong>Camera</strong> or <strong>Mic</strong> inside the composer bar, paste any screenshot or voice note, or launch an iPhone Share Sheet Shortcut.
        </div>
        <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
          <button type="button" class="np-btn-secondary" id="btn-import-image-scan" data-text-act="import-image-file">
            Scan Receipt / Screenshot
          </button>
          <button type="button" class="np-btn-secondary" id="btn-import-audio-note" data-text-act="import-audio-file">
            Import Audio Note (.m4a / .ogg)
          </button>
          <a class="np-btn-primary" href="shortcuts://run-shortcut?name=Screenshot%20to%20Plan" style="text-decoration:none;display:inline-flex;align-items:center">
            Run "Screenshot to Plan"
          </a>
          <a class="np-btn-secondary" href="shortcuts://run-shortcut?name=Voice%20to%20Plan" style="text-decoration:none;display:inline-flex;align-items:center">
            Run "Voice to Plan"
          </a>
          <a class="np-btn-secondary" href="shortcuts://run-shortcut?name=Text%20to%20Plan" style="text-decoration:none;display:inline-flex;align-items:center">
            Run "Text to Plan"
          </a>
          <button type="button" class="np-btn-secondary" data-text-act="toggle-shortcut-drawer">
            ${state.textShortcutDrawerOpen ? 'Hide Installers' : 'Install / Re-Download Shortcuts'}
          </button>
        </div>
        ${
          state.textShortcutDrawerOpen
            ? `
          <div style="padding:10px;border-radius:8px;background:var(--bg-card);border:1px solid var(--border-subtle);display:flex;flex-direction:column;gap:7px">
            <div style="font-size:11.5px;color:var(--text-secondary)">
              Opens in Safari so iOS Shortcuts imports cleanly without disrupting the Home Screen app. Paste your token when prompted.
            </div>
            <div style="display:flex;align-items:center;gap:8px;flex-wrap:wrap">
              <a
                class="mini-chip active"
                id="lnk-download-screenshot-shortcut"
                href="${externalScreenshotShortcutUrl}"
                target="_blank"
                rel="noopener external"
                style="text-decoration:none"
              >Install Screenshot to Plan (Safari)</a>
              <a
                class="mini-chip active"
                id="lnk-download-voice-shortcut"
                href="${externalVoiceShortcutUrl}"
                target="_blank"
                rel="noopener external"
                style="text-decoration:none"
              >Install Voice to Plan (Safari)</a>
              <a
                class="mini-chip active"
                id="lnk-download-text-shortcut"
                href="${externalShortcutUrl}"
                target="_blank"
                rel="noopener external"
                style="text-decoration:none"
              >Install Text to Plan (Safari)</a>
              <button type="button" class="mini-chip" data-text-act="close-shortcut-drawer">Cancel</button>
            </div>
          </div>
        `
            : ''
        }
      </div>
    `;
  }

  // A plan's own date wins over a stored "tomorrow" horizon, which goes stale at midnight: yesterday's pin for
  // today never takes one of tomorrow's three places.
  function ecForTomorrow(r, tomorrowIso) {
    return r.planDate ? r.planDate === tomorrowIso : r.horizon === 'tomorrow';
  }

  function getTomorrowPinnedOutcomes(tomorrowIso) {
    return state.reminders.filter((r) => !r.deleted && !r.completed && r.isFocusOutcome && ecForTomorrow(r, tomorrowIso));
  }

  // Evening Close choices are a draft. Nothing moves until "Close the day". Leaving or reloading keeps the
  // draft on this device (see ecSaveDraft), and the next open of the same day's close resumes it.
  // Reminder links refer to the previous evening until Fajr. Review today is always the calendar day.
  function plCloseDay(now = Date.now()) {
    const t = todayIso();
    try {
      if (now < computeShiaPrayerTimesForDate(t).fajr.epochMs) return shiftIsoDate(t, -1);
    } catch {}
    return t;
  }

  // The day this close is for: its draft's day once started, so a close begun at 23:58 still owns its score
  // and choices after midnight.
  function ecDay() {
    return state.ecDraft && state.ecDraft.day ? state.ecDraft.day : plCloseDay();
  }

  function ecDraft(today = ecDay()) {
    if (!state.ecDraft || state.ecDraft.day !== today) state.ecDraft = { day: today, choices: {}, seen: {}, committing: false };
    return state.ecDraft;
  }

  // An interrupted close (Escape, Back, reload, midnight) keeps its choices on this device for the same owner
  // and day. Nothing moves until Close the day; the stored draft is removed when the close is recorded.
  const EC_DRAFT_KEY = 'theo_cmd_close_draft_v1';
  function ecSaveDraft(d) {
    // Retain the existing v1 record and key. A second day is optional so a new
    // reminder cannot replace an interrupted review from the same owner.
    try {
      const today = todayIso();
      const days = [today, shiftIsoDate(today, -1)];
      const drafts = [];
      for (const day of days) {
        const entry = day === d.day ? d : ecLoadDraft(day);
        if (entry && Object.keys(entry.choices).length) drafts.push({ day, choices: entry.choices, seen: entry.seen });
      }
      if (!drafts.length) localStorage.removeItem(EC_DRAFT_KEY);
      else localStorage.setItem(EC_DRAFT_KEY, JSON.stringify({ v: 1, owner: plFitOwnerTag(), ...drafts[0], previous: drafts[1] }));
    } catch {}
  }
  function ecLoadDraft(day) {
    try {
      const raw = JSON.parse(localStorage.getItem(EC_DRAFT_KEY) || 'null');
      if (!raw || raw.v !== 1 || raw.owner !== plFitOwnerTag()) return null;
      const entry = raw.day === day ? raw : raw.previous;
      if (!entry || entry.day !== day || !entry.choices || typeof entry.choices !== 'object') return null;
      const choices = {};
      for (const [id, c] of Object.entries(entry.choices)) if (['tomorrow', 'week', 'unpin'].includes(c)) choices[id] = c;
      return Object.keys(choices).length ? { choices, seen: { ...(entry.seen || {}) } } : null;
    } catch {
      return null;
    }
  }
  // A choice belongs to its original calendar day, including after midnight.
  // Inspecting the entry point must not mutate local storage.
  function ecPrimaryDay() {
    const today = todayIso();
    const yesterday = shiftIsoDate(today, -1);
    return !ecLoadDraft(today) && ecLoadDraft(yesterday) ? yesterday : today;
  }

  function ecAction(day = ecPrimaryDay()) {
    const draft = ecLoadDraft(day);
    if (draft) {
      const count = Object.keys(draft.choices).length;
      return { label: 'Continue review', hint: `${plShortDate(day)} · ${count} saved choice${count === 1 ? '' : 's'}` };
    }
    const closed = getDayRecord(day).closedAt;
    if (day !== todayIso()) return { label: closed ? 'Review again' : 'Review yesterday', hint: plShortDate(day) };
    return { label: closed ? 'Review again' : 'Review today' };
  }

  function ecCloseButtonHtml(cls, timing = '') {
    const day = ecPrimaryDay();
    const { label, hint } = ecAction(day);
    const detail = hint || timing;
    return `<button type="button" id="btn-${cls.includes('sc-close-btn') ? 'score' : 'planning'}-review" class="${cls}${hint ? ' is-resume' : ''}" data-open-evening-close="1" data-review-day="${day}">${plIcon('check')}<span>${label}</span>${detail ? `<span class="pl-btn-hint tabular">${esc(detail)}</span>` : ''}</button>`;
  }

  // A real hold or timer (a wait, a payment, or anything with a maturity time, matured or not) keeps its
  // own schedule and is never offered or moved by Evening Close. An ordinary plan in the verify category is
  // not a hold.
  // Older holds carry only a hold category and a dueAt, and staff-reported work waits for verification;
  // both stay where they are too.
  function ecIsRealHold(r) {
    return Boolean(
      r &&
        (Number(r.matureAt || 0) > 0 ||
          r.kind === 'wait' ||
          r.kind === 'payment' ||
          (isHoldOrTimerCategory(r.category) && Number(r.dueAt || 0) > 0) ||
          r.delegationStatus === 'done')
    );
  }

  // Moves a plan to a date; plMoveItem keeps a regular timed plan's local alarm time.
  function ecMoveKeepTime(r, iso) {
    plMoveItem(r, iso);
  }

  function ecStoredPinned(r, tomorrow) {
    return Boolean(r && !r.deleted && !r.completed && r.isFocusOutcome && ecForTomorrow(r, tomorrow));
  }

  // What the plan will be after the close, given the draft.
  function ecIsPinned(r, tomorrow, d) {
    const c = d.choices[r.id];
    if (c === 'tomorrow') return true;
    if (c === 'week' || c === 'unpin') return false;
    return ecStoredPinned(r, tomorrow);
  }

  function ecPinnedCount(tomorrow, d) {
    return state.reminders.filter((r) => r && !r.deleted && !r.completed && ecIsPinned(r, tomorrow, d)).length;
  }

  // Tomorrow's planned minutes as they will be after the close.
  function ecTomorrowLoad(model, tomorrow, d) {
    const onTomorrow = new Set(plItemsOn(tomorrow, model).map((r) => r.id));
    let mins = plLoadOn(tomorrow, model);
    for (const [id, c] of Object.entries(d.choices)) {
      const r = state.reminders.find((x) => x.id === id);
      if (!r) continue;
      const est = Number(r.estMin || 20);
      if (c === 'tomorrow' && !onTomorrow.has(id)) mins += est;
      if (c === 'week' && onTomorrow.has(id)) mins -= est;
    }
    return Math.max(0, mins);
  }

  function ecCandidates(now, today, tomorrow, d) {
    const pinnedIds = new Set(getTomorrowPinnedOutcomes(tomorrow).map((r) => r.id));
    return state.reminders
      .filter((r) => {
        if (r.deleted || r.completed || ecIsRealHold(r)) return false;
        const h = r.horizon || '';
        return (
          r.planDate === tomorrow ||
          h === 'tomorrow' ||
          r.planDate === today ||
          h === 'today' ||
          isCarriedOverItem(r, now) ||
          pinnedIds.has(r.id) ||
          Boolean(d.choices[r.id])
        );
      })
      .sort((a, b) => {
        const aPin = pinnedIds.has(a.id) ? 1 : 0;
        const bPin = pinnedIds.has(b.id) ? 1 : 0;
        if (aPin !== bPin) return bPin - aPin;
        const aTmrw = ecForTomorrow(a, tomorrow) ? 1 : 0;
        const bTmrw = ecForTomorrow(b, tomorrow) ? 1 : 0;
        if (aTmrw !== bTmrw) return bTmrw - aTmrw;
        const aFocus = a.isFocusOutcome ? 1 : 0;
        const bFocus = b.isFocusOutcome ? 1 : 0;
        if (aFocus !== bFocus) return bFocus - aFocus;
        return Number(b.updatedAt || b.createdAt || 0) - Number(a.updatedAt || a.createdAt || 0);
      })
      .slice(0, 10);
  }

  function ecDestination(day) {
    return day === todayIso() ? 'tomorrow' : plShortDate(shiftIsoDate(day, 1));
  }

  function ecDraftSummary(d) {
    const counts = { tomorrow: 0, week: 0, unpin: 0 };
    for (const c of Object.values(d.choices)) if (counts[c] !== undefined) counts[c] += 1;
    const parts = [];
    if (counts.tomorrow) parts.push(`${counts.tomorrow} to ${ecDestination(d.day)}`);
    if (counts.week) parts.push(`${counts.week} to the week`);
    if (counts.unpin) parts.push(`${counts.unpin} unpinned`);
    return parts;
  }

  function ecRemember(d, r) {
    if (!(r.id in d.seen)) d.seen[r.id] = Number(r.updatedAt || 0);
  }

  function ecTogglePin(id) {
    const today = ecDay();
    const tomorrow = shiftIsoDate(today, 1);
    const d = ecDraft(today);
    const r = state.reminders.find((x) => x.id === id);
    if (!r) return;
    ecRemember(d, r);
    if (ecIsPinned(r, tomorrow, d)) {
      if (ecStoredPinned(r, tomorrow)) d.choices[id] = 'unpin';
      else delete d.choices[id];
    } else {
      if (ecPinnedCount(tomorrow, d) >= 3) {
        renderEveningCloseSheetBody();
        showToast(`${plShortDate(tomorrow)} already has 3 top outcomes. Unpin one first, or send this plan to the week.`);
        return;
      }
      if (ecStoredPinned(r, tomorrow)) delete d.choices[id];
      else d.choices[id] = 'tomorrow';
    }
    ecSaveDraft(d);
    renderEveningCloseSheetBody();
  }

  function ecToggleWeek(id) {
    const d = ecDraft();
    const r = state.reminders.find((x) => x.id === id);
    if (!r) return;
    ecRemember(d, r);
    if (d.choices[id] === 'week') delete d.choices[id];
    else d.choices[id] = 'week';
    ecSaveDraft(d);
    renderEveningCloseSheetBody();
  }

  // Applies the draft once, then records the close. A plan edited elsewhere after it was chosen is left
  // alone, so the close never overwrites a newer change. The top-three rule is checked again here.
  function ecCommit() {
    if (state.openSheetKind !== 'evening_close') return;
    const today = ecDay(); // the day this close was opened for, even after midnight
    const tomorrow = shiftIsoDate(today, 1);
    const d = state.ecDraft && state.ecDraft.day === today ? state.ecDraft : { choices: {}, seen: {}, committing: false };
    if (d.committing) return;
    if (plGuardReview(Object.keys(d.choices))) return; // the close waits; its choices stay in the draft
    d.committing = true;

    const picked = [];
    let skipped = 0;
    for (const [id, c] of Object.entries(d.choices)) {
      const r = state.reminders.find((x) => x.id === id);
      if (!r || r.deleted || r.completed || ecIsRealHold(r) || (id in d.seen && Number(r.updatedAt || 0) !== d.seen[id])) {
        skipped += 1;
        continue;
      }
      picked.push([r, c]);
    }
    // Unpin and week moves first, so tomorrow pins see the freed places.
    picked.sort((a, b) => Number(a[1] === 'tomorrow') - Number(b[1] === 'tomorrow'));
    if (picked.length) plRecordUndo(picked.map(([r]) => r), 'Daily review');
    const nowTs = Date.now();
    const applied = [];
    const done = { tomorrow: 0, week: 0, unpin: 0 };
    for (const [r, c] of picked) {
      if (c === 'tomorrow') {
        if (getTomorrowPinnedOutcomes(tomorrow).filter((x) => x.id !== r.id).length >= 3) {
          skipped += 1;
          continue;
        }
        const fromIso = itemIsoDate(r);
        if (r.planDate !== tomorrow) {
          ecMoveKeepTime(r, tomorrow);
          plRoutineDeferred(r, fromIso, tomorrow);
        }
        // Horizons follow the real clock: closing 19 Dec after midnight pins 20 Dec, which is already today.
        r.horizon = horizonFromIso(tomorrow);
        r.isFocusOutcome = true;
      } else if (c === 'week') {
        const fromIso = itemIsoDate(r);
        const targetWeek = shiftIsoDate(today, 3);
        ecMoveKeepTime(r, targetWeek);
        plRoutineDeferred(r, fromIso, targetWeek);
        r.horizon = horizonFromIso(r.planDate);
        r.isFocusOutcome = false;
      } else if (c === 'unpin') {
        r.isFocusOutcome = false;
      } else {
        continue;
      }
      r.updatedAt = nowTs;
      applied.push(r);
      done[c] += 1;
    }
    if (applied.length) {
      plStampUndo(applied);
      plRunRoutines('resume');
    }
    for (const r of applied) if (r.dueAt) plRearmTimer(r);

    const rec = getDayRecord(today, true);
    const prevClosedAt = Number(rec.closedAt || 0);
    rec.closedAt = nowTs;
    rec.updatedAt = nowTs;
    state.dailyScores[today] = normalizeDayScoreRecord(rec, today);
    // Undo puts back the moved plans (unless edited since) and the earlier close time; score choices stay.
    if (!picked.length) state.lastBulkTriageUndo = { label: 'Daily review', at: nowTs, items: [], after: {} };
    else state.lastBulkTriageUndo.label = 'Daily review';
    state.lastBulkTriageUndo.close = { day: today, prev: prevClosedAt, stamp: nowTs };
    const sc = computeDayScore(today);
    const pinnedCount = getTomorrowPinnedOutcomes(tomorrow).length;
    markNotificationsChecked((n) => n && (n.openEveningClose || String(n.tag || '').startsWith('cmd-evening-')));
    state.ecDraft = null;
    ecSaveDraft({ day: today, choices: {} });
    saveLocalState();
    closeActiveSheet();
    renderAll();
    syncAll().catch(() => {});

    const parts = [];
    if (done.tomorrow) parts.push(`${done.tomorrow} moved to ${ecDestination(today)}`);
    if (done.week) parts.push(`${done.week} moved to the week`);
    if (done.unpin) parts.push(`${done.unpin} unpinned`);
    if (skipped) parts.push(`${skipped} skipped because ${skipped === 1 ? 'it' : 'they'} changed or the limit was reached`);
    showToast(
      `Day closed at ${sc.total}%. ${parts.length ? `${parts.join(', ')}.` : 'No plans moved.'} ${pinnedCount} of 3 top outcomes set for ${ecDestination(today)}.`,
      { undo: true }
    );
  }

  function renderEveningCloseSheetBody() {
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!titleWrap || !body) return;
    const focusKey = w4FocusKey(body);
    const keepScroll = body.scrollTop;

    const now = Date.now();
    const today = ecDay(); // keep the date of a resumed review
    const afterMidnight = today !== todayIso();
    const destination = ecDestination(today);
    const tomorrow = shiftIsoDate(today, 1);
    const weekIso = shiftIsoDate(today, 3);
    const prefs = normalizeNotifPrefs(state.notifPrefs);
    const pCfg = normalizePrayerConfig(state.prayerConfig);
    const pToday = computeShiaPrayerTimesForDate(today, pCfg);
    const maghribOffset = Number(prefs.eveningMaghribOffsetMin || 30);
    const maghribTriggerTs = Number(pToday?.maghrib?.epochMs || 0)
      ? Number(pToday.maghrib.epochMs) + maghribOffset * 60000
      : 0;
    const maghribTargetTime = maghribTriggerTs
      ? new Date(maghribTriggerTs).toTimeString().slice(0, 5)
      : `${String(prefs.eveningHour).padStart(2, '0')}:00`;

    const rec = getDayRecord(today, false);
    const sc = computeDayScore(today);
    const closedTimeStr = rec.closedAt ? plClock(rec.closedAt) : '';

    const completedTodayCount = state.reminders.filter((r) => {
      if (r.deleted || !r.completed) return false;
      const doneIso = epochToIsoLocal(r.completedAt || r.updatedAt || 0);
      return doneIso === today || r.planDate === today;
    }).length;
    const model = plModel(now);
    const openTodayCount = afterMidnight
      ? state.reminders.filter((r) => !r.deleted && !r.completed && !ecIsRealHold(r) && r.planDate === today).length
      : model.buckets.today.length;

    const d = ecDraft(today);
    const candidates = ecCandidates(now, today, tomorrow, d);
    const pinnedAfter = ecPinnedCount(tomorrow, d);
    const tmLoad = ecTomorrowLoad(model, tomorrow, d);
    const tmPct = Math.min(100, Math.round((tmLoad / 240) * 100));
    const draftParts = ecDraftSummary(d);
    const scheduleHours = [17, 18, 19, 20, 21, 22, 23];

    // The short summary: what happened, who you are waiting on, what needs you, and tomorrow's fixed points.
    const open = state.reminders.filter((r) => r && !r.deleted && !r.completed);
    const waitingOn = open.filter((r) => isDelegatedItem(r) && r.assigneeName && !['done', 'verified', 'blocked'].includes(r.delegationStatus));
    waitingOn.sort((a, b) => Number(a.dueAt || a.matureAt || Infinity) - Number(b.dueAt || b.matureAt || Infinity));
    const decideIds = new Set(
      open
        .filter((r) => isReadyNowItem(r, now) || (isDelegatedItem(r) && (r.delegationStatus === 'blocked' || dlNeedsFollowUp(r, now))))
        .map((r) => r.id)
    );
    const fajrTmrw = computeShiaPrayerTimesForDate(tomorrow, pCfg)?.fajr?.time24 || '';
    const fixedTmrw = open
      .filter((r) => r.hasAlarm && Number(r.dueAt || 0) > 0 && epochToIsoLocal(r.dueAt) === tomorrow && !ecIsRealHold(r))
      .sort((a, b) => Number(a.dueAt) - Number(b.dueAt));
    const fixedParts = [
      ...(fajrTmrw ? [`Fajr <span class="tabular">${esc(fajrTmrw)}</span>`] : []),
      ...fixedTmrw.slice(0, 2).map((r) => `${esc(r.title)} <span class="tabular">${esc(plClock(r.dueAt))}</span>`)
    ];
    if (fixedTmrw.length > 2) fixedParts.push(`${fixedTmrw.length - 2} more`);
    const focusNow = plFocusCurrent(model);
    const recorded = scDayRecorded(today);
    // A do that is not half or full is not marked yet (the stored record has no separate "chosen 0%").
    const missingDos = DAILY_DOS.filter((x) => !['half', 'full'].includes(rec.dos && rec.dos[x.id])).length;

    titleWrap.innerHTML = `
      <div class="pl-sheet-title">
        <h2 class="pl-sheet-h" id="sheet-heading">Daily review</h2>
        <p class="pl-sheet-sub">${esc(plShortDate(today))} · ${closedTimeStr ? `Closed at <span class="tabular">${esc(closedTimeStr)}</span>` : afterMidnight ? 'Previous day' : 'About a minute'}</p>
      </div>
    `;

    const rowsHtml = candidates
      .map((r) => {
        const c = d.choices[r.id] || '';
        const isPinned = ecIsPinned(r, tomorrow, d);
        const inWeek = c === 'week';
        const where =
          c === 'tomorrow'
            ? `Moves to ${destination} as a top outcome`
            : c === 'week'
              ? `Moves to ${plShortDate(weekIso)}`
              : c === 'unpin'
                ? 'Unpinned when you close'
                : isPinned
                  ? `Top outcome for ${destination}`
                  : ecForTomorrow(r, tomorrow)
                    ? plDayLabel(tomorrow)
                    : isCarriedOverItem(r, now)
                      ? `Earlier, ${plShortDate(itemIsoDate(r)) || 'no date'}`
                      : 'Today';
        return `
          <div class="ec-row${isPinned ? ' is-pinned' : ''}${inWeek ? ' is-week' : ''}${c ? ' is-changed' : ''}">
            <div class="ec-row-copy">
              <span class="ec-row-title">${esc(r.title)}</span>
              <span class="ec-row-meta tabular">${esc(where)} · ${esc(plDur(r.estMin || 20))}</span>
            </div>
            <div class="ec-row-acts" role="group" aria-label="${esc(r.title)}">
              <button type="button" class="ec-choice ec-pin-btn${isPinned ? ' active' : ''}" data-ec-pin-tmrw="${esc(r.id)}" aria-pressed="${isPinned}">${plIcon('star', 'sm')}<span>${esc(plDayLabel(tomorrow))}</span></button>
              <button type="button" class="ec-choice ec-pin-btn${inWeek ? ' active' : ''}" data-ec-defer-week="${esc(r.id)}" aria-pressed="${inWeek}">${plIcon('calendar', 'sm')}<span>Week</span></button>
            </div>
          </div>
        `;
      })
      .join('');

    const dayWord = afterMidnight ? plShortDate(today) : 'today';
    body.innerHTML = `
      ${
        d.resumed && Object.keys(d.choices).length
          ? `<p class="ec-resumed">${plIcon('undo', 'sm')}<span>Picked up where you left off: ${Object.keys(d.choices).length} choice${Object.keys(d.choices).length === 1 ? '' : 's'} kept. Nothing has moved yet.</span></p>`
          : ''
      }
      <dl class="pl-evidence ec-summary">
        <div><dt>Finished ${esc(dayWord)}</dt><dd class="tabular">${completedTodayCount}</dd></div>
        <div><dt>Still open</dt><dd class="tabular">${openTodayCount}</dd></div>
        <div><dt>Waiting on others</dt><dd class="tabular">${waitingOn.length}${waitingOn.length ? ` <span class="ec-sum-who">first @${esc(waitingOn[0].assigneeName)}</span>` : ''}</dd></div>
        <div><dt>Needs a decision</dt><dd class="tabular">${decideIds.size}</dd></div>
      </dl>
      <p class="ec-fixed">${plIcon('calendar', 'sm')}<span><strong>${esc(plDayLabel(tomorrow))}, fixed:</strong> ${fixedParts.length ? fixedParts.join(' · ') : 'nothing fixed yet'}</span></p>
      ${
        focusNow
          ? `<p class="ec-focus">${plIcon('clock', 'sm')}<span>${focusNow.running ? 'In focus' : 'Paused'}: ${esc(focusNow.item.title)}, ${esc(plDur(Math.round(focusNow.ms / 60000)))} so far. Closing the day does not complete it.</span></p>`
          : ''
      }
      ${(() => {
        // Opted-in "unresolved promises" routine: a list only, each one still decided by the owner.
        const x = (state.rtSuggestions || []).find((s2) => s2.rule === 'promises');
        const rows = x ? x.ids.map((id) => state.reminders.find((r) => r.id === id)).filter(Boolean) : [];
        return rows.length
          ? `<section class="ec-promises" aria-label="Promises still open"><p class="rt-suggest-k">Routine · Unresolved promises</p><ul>${rows
              .slice(0, 6)
              .map((r) => `<li><button type="button" class="pl-link-btn" data-act="open-workbench" data-id="${esc(r.id)}">${esc(r.title)}</button> <span class="tabular">@${esc(r.assigneeName || '')} · ${esc(dlStage(r).label)}</span></li>`)
              .join('')}</ul></section>`
          : '';
      })()}

      <section class="ec-sec ec-score" aria-labelledby="ec-score-h">
        <div class="pl-sec-head"><h3 id="ec-score-h">Score</h3><span class="pl-sec-count tabular">${sc.total}%${recorded ? '' : ' <span class="sc-start">starting value</span>'}</span></div>
        <p class="ec-score-line">${
          missingDos
            ? `${missingDos} of ${DAILY_DOS.length} do's not marked yet. Don'ts you leave count as kept.`
            : "Every do is marked."
        } Saves as you tap.</p>
        <details class="ec-score-more" data-w4-drawer="ec-score"${w4IsOpen('ec-score') ? ' open' : ''}>
          <summary><span>Score details</span>${plIcon('chevron', 'pl-drawer-chev')}</summary>
          <p class="ec-score-line tabular">50% start, +${sc.doEarned}% from do's, ${sc.dontLost ? `-${sc.dontLost}%` : '0%'} from don'ts.</p>
          ${scHabitListsHtml(rec, 'data-ec-habit', 'ec', sc, false, 'h4')}
        </details>
      </section>

      <section class="ec-sec" aria-labelledby="ec-plans-h">
        <div class="pl-sec-head"><h3 id="ec-plans-h">${esc(plDayLabel(tomorrow))}’s top outcomes <span class="ec-optional">optional</span></h3><span class="pl-sec-count tabular" id="ec-pin-count">${pinnedAfter} of 3</span></div>
        <div class="ec-load">
          <div class="ec-load-top"><span>${esc(plDayLabel(tomorrow))}, ${esc(plShortDate(tomorrow))}${draftParts.length ? ' after closing' : ''}</span><span class="tabular">${esc(plDur(tmLoad))} of 4h</span></div>
          <div class="pl-load-bar${tmLoad > 240 ? ' is-over' : ''}" aria-hidden="true"><i style="width:${tmPct}%"></i></div>
        </div>
        <p class="pl-quiet">Choose up to 3 top outcomes for ${esc(destination)}, or send a plan to the week. Nothing moves until you close the day. Plans you skip stay where they are, and holds keep their own times.</p>
        ${candidates.length ? `<div class="pl-rows ec-rows">${rowsHtml}</div>` : '<p class="pl-quiet">No open plans for these dates.</p>'}
      </section>

      <section class="ec-sec" aria-labelledby="ec-time-h">
        <div class="pl-sec-head"><h3 id="ec-time-h">Evening reminder</h3><span class="pl-sec-meta">Saves as you tap</span></div>
        <div class="ec-schedule-bar">
          <p class="pl-quiet">${
            prefs.eveningMode === 'fixed'
              ? `Reminds you at <span class="tabular">${String(prefs.eveningHour).padStart(2, '0')}:00</span> local time.`
              : `Reminds you ${maghribOffset} min after Maghrib (<span class="tabular">${esc(pToday?.maghrib?.time24 || 'sunset')}</span>), at <span class="tabular">${esc(maghribTargetTime)}</span>.`
          }</p>
          <div class="pr-chips" role="group" aria-labelledby="ec-time-h">
            <button type="button" class="pl-chip pr-chip${prefs.eveningMode !== 'fixed' ? ' is-on' : ''}" data-ec-mode="maghrib" aria-pressed="${prefs.eveningMode !== 'fixed'}">${prefs.eveningMode !== 'fixed' ? plIcon('check', 'sm') : ''}After Maghrib</button>
            <button type="button" class="pl-chip pr-chip${prefs.eveningMode === 'fixed' ? ' is-on' : ''}" data-ec-mode="fixed" aria-pressed="${prefs.eveningMode === 'fixed'}">${prefs.eveningMode === 'fixed' ? plIcon('check', 'sm') : ''}Fixed time</button>
            ${
              prefs.eveningMode === 'fixed'
                ? `<label class="sr-only" for="ec-evening-hour-sel">Reminder time</label>
                  <select id="ec-evening-hour-sel" class="pl-input ec-schedule-select tabular">
                    ${scheduleHours
                      .map((hr) => `<option value="${hr}" ${Number(prefs.eveningHour) === hr ? 'selected' : ''}>${String(hr).padStart(2, '0')}:00</option>`)
                      .join('')}
                  </select>`
                : ''
            }
          </div>
        </div>
      </section>

      <div class="pl-sheet-foot ec-foot">
        <p class="pl-summary tabular">Logs <strong>${sc.total}%</strong> for ${esc(plShortDate(today))}. ${draftParts.length ? `On close: ${esc(draftParts.join(', '))}.` : 'No plans move.'}</p>
        <button type="button" class="pl-btn primary block" data-ec-complete="1">${rec.closedAt ? 'Close the day again' : 'Close the day'}</button>
        <div class="pl-foot-row">
          <button type="button" class="pl-btn secondary" data-ec-open-score="1">Open score</button>
          <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Not now</button>
        </div>
      </div>
    `;
    body.scrollTop = keepScroll;
    w4Refocus(body, focusKey);
  }

  function openEveningCloseSheet(requestedDay = plCloseDay()) {
    if (requestedDay !== todayIso() && requestedDay !== shiftIsoDate(todayIso(), -1)) {
      renderAll();
      return;
    }
    plCloseMenu(false);
    plRunRoutines('close');
    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = '';
    state.openSheetKind = 'evening_close';
    // Resume an interrupted close for the same owner and evening; otherwise start from the saved plans.
    const day = requestedDay;
    const saved = ecLoadDraft(day);
    state.ecDraft = { day, choices: saved ? saved.choices : {}, seen: saved ? saved.seen : {}, committing: false, resumed: Boolean(saved && Object.keys(saved.choices).length) };
    const dialog = document.getElementById('sheet-dialog');
    dialog?.classList.remove('is-composer-sheet');
    dialog?.setAttribute('data-sheet-kind', 'evening');
    const backdrop = document.getElementById('sheet-backdrop');
    if (!backdrop) return;
    renderEveningCloseSheetBody();
    const body = document.getElementById('sheet-body');
    if (body) body.scrollTop = 0;
    backdrop.hidden = false;
  }

  function openTextAutomationSheet() {
    state.openClusterSheetId = '';
    state.openTaskWorkbenchId = '';
    state.openSheetKind = 'text_setup';
    document.getElementById('sheet-dialog')?.classList.remove('is-composer-sheet');
    const backdrop = document.getElementById('sheet-backdrop');
    if (!backdrop) return;
    renderTextAutomationSheetBody();
    backdrop.hidden = false;
    refreshIngestTokensFromStore().catch(() => {});
  }

  function openNotificationCenterSheet(preserveViewedSnapshot = false) {
    state.openClusterSheetId = '';
    state.openSheetKind = 'notifications';
    document.getElementById('sheet-dialog')?.classList.remove('is-composer-sheet');
    const backdrop = document.getElementById('sheet-backdrop');
    const titleWrap = document.getElementById('sheet-title-wrap');
    const body = document.getElementById('sheet-body');
    if (!backdrop || !titleWrap || !body) return;

    seedUncheckedDueNotifications();
    const unchecked = getUncheckedNotifications();
    if (!preserveViewedSnapshot) {
      state.sheetOpenedWithUnreadIds = unchecked.map((n) => n.id);
    }

    const prefs = normalizeNotifPrefs(state.notifPrefs);
    const pCfg = normalizePrayerConfig(state.prayerConfig);
    // Ready means permission granted as well as a saved subscription (a revoked one needs setup again).
    const thisArmed = plDeviceAlertsReady();
    const staleSub = plDeviceSubStale();
    const setupFailed = !thisArmed && plPushSetupFailed();
    const shownDevices = plShownDeviceCount();
    const activeTasksWithTimers = state.reminders.filter(
      (r) => !r.completed && !r.deleted && Number(r.matureAt || r.dueAt || 0) > Date.now()
    ).length;
    const delegatedCount = state.reminders.filter(isDelegatedItem).length;

    titleWrap.innerHTML = `
      <div style="display:flex;align-items:center;justify-content:space-between;gap:8px;width:100%">
        <div>
          <span class="pl-sheet-h">Notifications</span>
          <span class="pl-sheet-sub">New alerts show a count on the bell and the Home Screen icon.</span>
        </div>
      </div>
    `;

    const allNotifs = (state.notifications || []).slice(0, 18);
    const inboxHtml = `
      <div class="notif-inbox-box ${unchecked.length > 0 ? 'has-unread' : ''}" id="notif-inbox-box">
        <div class="notif-inbox-head">
          <div style="display:flex;align-items:center;gap:7px">
            ${
              unchecked.length > 0
                ? `<span class="notif-inbox-badge-red tabular">${unchecked.length}</span>
                   <strong class="notif-h">Not checked yet</strong>`
                : `<strong class="notif-h">All checked</strong>`
            }
          </div>
          <div style="display:flex;align-items:center;gap:6px;flex-wrap:wrap">
            ${
              unchecked.length > 0
                ? `<button type="button" class="t-act-btn primary" id="btn-notif-mark-all-read">Check all</button>`
                : ''
            }
            ${
              allNotifs.length > 0
                ? `<button type="button" class="mini-chip" id="btn-notif-clear-history">Clear</button>`
                : ''
            }
          </div>
        </div>

        ${
          allNotifs.length > 0
            ? `
          <div class="notif-inbox-list">
            ${allNotifs
              .map(
                (n) => `
              <div class="notif-inbox-item ${!n.checked ? 'is-unchecked' : 'is-checked'}" data-notif-open="${esc(n.id)}">
                ${
                  !n.checked
                    ? `<span class="notif-unread-dot" title="Unchecked notification"></span>`
                    : `<span class="notif-checked-mark" title="Checked">${plIcon('check', 'sm')}</span>`
                }
                <div style="min-width:0;flex:1">
                  <div style="display:flex;align-items:center;justify-content:space-between;gap:6px">
                    <strong class="notif-t">${esc(plPlainText(n.title))}</strong>
                    <span class="tabular notif-when">${esc(
                      formatRelativeNotifTime(n.ts)
                    )}</span>
                  </div>
                  <div class="notif-b">${esc(plPlainText(n.body))}</div>
                </div>
                <div style="display:flex;align-items:center;gap:5px;flex-shrink:0">
                  ${
                    !n.checked
                      ? `<button type="button" class="mini-chip active" data-notif-check-one="${esc(n.id)}" title="Mark as checked" aria-label="Mark as checked">${plIcon('check', 'sm')}</button>`
                      : ''
                  }
                  <button type="button" class="mini-chip" data-notif-open="${esc(n.id)}">Open</button>
                </div>
              </div>
            `
              )
              .join('')}
          </div>
        `
            : `<div style="font-size:11.5px;color:var(--text-muted);padding:4px 0">No unread notifications right now. When a Prayer time, Task, Wait Timer, or Delegation update fires, a red number badge appears on the top-right bell and on your Home Screen Planner icon until you check it.</div>`
        }
      </div>
    `;

    const channels = [
      {
        id: 'prayers',
        icon: 'sun',
        title: `Shia Prayer Times (${pCfg.locationName})`,
        sub: `Fajr, Dohor & Maghrib${pCfg.preRemindMin > 0 ? ` + ${pCfg.preRemindMin}m pre-reminder` : ''} · 3-day exact-second cloud schedule`,
        enabled: prefs.enabled && prefs.prayers && pCfg.enabled
      },
      {
        id: 'tasks',
        icon: 'bell',
        title: `Tasks & Due Reminders (${activeTasksWithTimers} scheduled)`,
        sub: `Work/BU tasks, Family, People follow-ups & Daily/Weekly recurring tasks`,
        enabled: prefs.enabled && prefs.tasks
      },
      {
        id: 'timers',
        icon: 'clock',
        title: `Smart Wait Timers & Cooling-Off Holds`,
        sub: `Verify on App (24h), Shipping countdowns (5d) & Payment cooling-off timers`,
        enabled: prefs.enabled && prefs.timers
      },
      {
        id: 'delegations',
        icon: 'people',
        title: `BHFIRMS Team Delegations (${delegatedCount} active)`,
        sub: `Instant push when @Staff marks a task Seen, Working or Completed, with their note`,
        enabled: prefs.enabled && prefs.delegations
      },
      {
        id: 'score',
        icon: 'verify',
        title: `Daily 100% Discipline Scorecard & Briefs`,
        sub: `${String(prefs.morningHour).padStart(2, '0')}:00 Morning Brief + ${
          prefs.eveningMode === 'fixed'
            ? `${String(prefs.eveningHour).padStart(2, '0')}:00 daily review`
            : `Maghrib + ${prefs.eveningMaghribOffsetMin}m daily review`
        }`,
        enabled: prefs.enabled && prefs.score
      }
    ];

    body.innerHTML = `
      ${inboxHtml}
      <div class="pl-device-status ${thisArmed ? 'is-on' : 'is-off'}" id="notif-device-status" data-permission="${esc(getPushPermissionState())}">
        <div class="pl-device-copy">
          <strong>${
            thisArmed
              ? 'This device receives Planner alerts'
              : setupFailed
                ? 'This device could not be set up for alerts'
                : getPushPermissionState() === 'denied'
                ? 'Notifications are blocked on this device'
                : getPushPermissionState() === 'unsupported'
                  ? 'This browser cannot receive alerts'
                  : 'This device is not receiving alerts yet'
          }</strong>
          <span>${
            thisArmed
              ? 'Prayer, task and staff alerts arrive here.'
              : setupFailed
                ? 'Nothing changed and alerts stay off here. Check the connection, then tap Try again.'
                : getPushPermissionState() === 'denied'
                ? 'Allow notifications for Planner in your browser or iPhone Settings, then tap Try again.'
                : getPushPermissionState() === 'unsupported'
                  ? 'On iPhone, add Planner to the Home Screen first, then open it from there.'
                  : staleSub
                    ? 'Notifications were turned off for this browser since it was set up. Enable this device again to receive alerts.'
                    : 'Your alert choices are saved. Enable this device to receive them here.'
          }</span>
          <span class="tabular">Devices receiving alerts: ${shownDevices} · Chime ${prefs.chime ? 'on' : 'muted'}</span>
        </div>
        <div style="display:flex;gap:6px;flex-wrap:wrap">
            <button type="button" class="t-act-btn primary" id="btn-notif-enable-device">
              ${thisArmed ? 'Refresh this device' : getPushPermissionState() === 'denied' || setupFailed ? 'Try again' : 'Enable on this device'}
            </button>
            <button type="button" class="t-act-btn" id="btn-notif-rearm-all">Re-arm timers</button>
            <button type="button" class="t-act-btn" data-notif-toggle="chime" aria-pressed="${prefs.chime ? 'true' : 'false'}">
              ${prefs.chime ? 'Chime on' : 'Chime muted'}
            </button>
        </div>
      </div>

      <div class="ticker-list">
        ${channels
          .map(
            (ch) => `
          <div class="notif-channel-card">
            <div style="min-width:0;flex:1">
              <div class="notif-ch-t">${plIcon(ch.icon)}<span>${esc(ch.title)}</span></div>
              <div class="notif-ch-s">${esc(ch.sub)}</div>
            </div>
            <div style="display:flex;align-items:center;gap:6px;flex-shrink:0;flex-wrap:wrap">
              ${
                ch.id === 'score'
                  ? `<button type="button" class="mini-chip active" data-open-evening-close="1">${esc(ecAction().label)} ${esc(ecAction().hint || '')}</button>`
                  : ''
              }
              <button type="button" class="mini-chip ${ch.enabled ? 'active' : ''}" data-notif-toggle="${ch.id}" aria-pressed="${ch.enabled ? 'true' : 'false'}">
                ${ch.enabled ? 'On' : 'Off'}
              </button>
              <button type="button" class="t-act-btn wa" data-notif-test="${ch.id}">Send test</button>
            </div>
          </div>
        `
          )
          .join('')}
      </div>
    `;

    backdrop.hidden = false;
  }

  function updateDockBadges() {
    const active = state.reminders.filter((r) => !r.completed && !r.deleted);
    const delNow = Date.now();
    const delCnt = state.reminders.filter(
      (r) =>
        isDelegatedItem(r) &&
        (r.delegationStatus === 'done' || r.delegationStatus === 'blocked' || dlNeedsFollowUp(r, delNow))
    ).length;

    const setBadge = (id, count) => {
      const el = document.getElementById(id);
      if (!el) return;
      if (count > 0) {
        el.hidden = false;
        el.textContent = String(count);
      } else {
        el.hidden = true;
      }
    };
    // Badges flag exceptions only: overdue timed plans on Planning, Ready to verify on Tasks.
    // Planning's number is the snapshot's overdue set, the same IDs its Review opens.
    const now = Date.now();
    const model = plModel(now);
    const overdueSet = plOverdueSet(model, plSnapshot(model));
    const overdueCnt = overdueSet.length;
    const readyCnt = active.filter((r) => isReadyNowItem(r, now)).length;
    setBadge('dock-badge-planning', overdueCnt);
    setBadge('dock-badge-tasks', readyCnt);
    setBadge('dock-badge-delegated', delCnt);
    setBadge('top-badge-planning', overdueCnt);
    setBadge('top-badge-tasks', readyCnt);
    setBadge('top-badge-delegated', delCnt);
    // Name each number's set for screen readers and hover. No native [title] tooltips.
    const named = {
      planning: overdueCnt ? `${plOverdueLabel(overdueCnt)}: ${plOverdueParts(overdueSet, model).join(', ')}` : '',
      tasks: readyCnt ? `${readyCnt} ready to verify` : '',
      delegated: delCnt ? `${delCnt} delegation${delCnt === 1 ? '' : 's'} need${delCnt === 1 ? 's' : ''} you` : ''
    };
    const labels = { planning: 'Planning', tasks: 'Tasks', delegated: 'Delegation' };
    for (const [tab, text] of Object.entries(named)) {
      for (const pre of ['dock', 'top']) {
        const el = document.getElementById(`${pre}-badge-${tab}`);
        if (!el) continue;
        if (text) el.setAttribute('data-tip', tab === 'planning' ? `${text}. Select the number to review them` : text);
        else el.removeAttribute('data-tip');
        const btn = el.closest('[data-tab]');
        if (btn) {
          if (text) btn.setAttribute('aria-label', `${labels[tab]}, ${text}`);
          else btn.removeAttribute('aria-label');
        }
      }
    }
  }

  function normalizeCommandTab(rawTab) {
    const t = String(rawTab || '').trim().toLowerCase();
    if (t === 'radar' || t === 'board' || t === 'planning') return 'planning';
    if (t === 'timers' || t === 'tasks' || t === 'discipline') return 'tasks';
    if (t === 'delegated' || t === 'delegation') return 'delegated';
    if (t === 'score') return 'score';
    if (t === 'prayers' || t === 'prayer') return 'prayers';
    return 'planning';
  }

  let pendingBackgroundRender = false;
  let recentlyCompletedTimer = null;

  function captureScrollPositions() {
    const snap = {
      windowY: typeof window !== 'undefined' ? window.scrollY || 0 : 0,
      stageTop: document.getElementById('cmd-stage')?.scrollTop || 0,
      sheetTop: document.getElementById('sheet-body')?.scrollTop || 0,
      clusters: {}
    };
    document.querySelectorAll('.bento-tile[data-cluster-id]').forEach((tile) => {
      const cid = tile.getAttribute('data-cluster-id');
      const itemsBox = tile.querySelector('.bento-items');
      if (cid && itemsBox) {
        snap.clusters[cid] = itemsBox.scrollTop || 0;
      }
    });
    return snap;
  }

  function restoreScrollPositions(snap) {
    if (!snap) return;
    const stage = document.getElementById('cmd-stage');
    if (stage && snap.stageTop > 0) stage.scrollTop = snap.stageTop;
    const sheet = document.getElementById('sheet-body');
    if (sheet && snap.sheetTop > 0) sheet.scrollTop = snap.sheetTop;
    if (snap.clusters) {
      for (const [cid, top] of Object.entries(snap.clusters)) {
        if (top > 0) {
          const box = document.querySelector(`.bento-tile[data-cluster-id="${cid}"] .bento-items`);
          if (box) box.scrollTop = top;
        }
      }
    }
  }

  function captureActiveInputState() {
    const el = document.activeElement;
    if (!el) return null;
    const tag = (el.tagName || '').toUpperCase();
    if (tag !== 'INPUT' && tag !== 'TEXTAREA' && tag !== 'SELECT') return null;
    let selector = '';
    if (el.id) {
      selector = `#${CSS.escape(el.id)}`;
    } else if (el.getAttribute('data-card-inline-input')) {
      selector = `[data-card-inline-input="${CSS.escape(el.getAttribute('data-card-inline-input'))}"]`;
    } else if (el.getAttribute('data-step-input-for')) {
      selector = `[data-step-input-for="${CSS.escape(el.getAttribute('data-step-input-for'))}"]`;
    } else if (el.getAttribute('data-slot-inline-input')) {
      selector = `[data-slot-inline-input="${CSS.escape(el.getAttribute('data-slot-inline-input'))}"]`;
    } else if (el.closest('[data-inline-slot-form]')) {
      const sId = el.closest('[data-inline-slot-form]').getAttribute('data-inline-slot-form');
      selector = `[data-inline-slot-form="${CSS.escape(sId)}"] input`;
    } else if (el.closest('[data-inline-cluster-form]')) {
      const cId = el.closest('[data-inline-cluster-form]').getAttribute('data-inline-cluster-form');
      selector = `[data-inline-cluster-form="${CSS.escape(cId)}"] input`;
    } else if (el.closest('[data-inline-horizon-form]')) {
      const hId = el.closest('[data-inline-horizon-form]').getAttribute('data-inline-horizon-form');
      selector = `[data-inline-horizon-form="${CSS.escape(hId)}"] input`;
    } else if (el.closest('[data-inline-bu-form]')) {
      const bId = el.closest('[data-inline-bu-form]').getAttribute('data-inline-bu-form');
      selector = `[data-inline-bu-form="${CSS.escape(bId)}"] input`;
    } else if (el.closest('[data-inline-person-form]')) {
      const pName = el.closest('[data-inline-person-form]').getAttribute('data-inline-person-form');
      selector = `[data-inline-person-form="${CSS.escape(pName)}"] input`;
    }
    if (!selector) return null;
    let selStart = null;
    let selEnd = null;
    try {
      selStart = el.selectionStart;
      selEnd = el.selectionEnd;
    } catch {}
    return {
      selector,
      value: el.value,
      selStart,
      selEnd
    };
  }

  function restoreActiveInputState(snap) {
    if (!snap || !snap.selector) return;
    try {
      const nextEl = document.querySelector(snap.selector);
      if (!nextEl) return;
      if (typeof snap.value === 'string' && nextEl.value !== snap.value && snap.value !== '') {
        nextEl.value = snap.value;
      }
      if (document.activeElement !== nextEl) {
        nextEl.focus({ preventScroll: true });
      }
      if (typeof snap.selStart === 'number' && typeof nextEl.setSelectionRange === 'function') {
        const len = (nextEl.value || '').length;
        nextEl.setSelectionRange(Math.min(snap.selStart, len), Math.min(snap.selEnd ?? snap.selStart, len));
      }
    } catch {}
  }

  function requestBackgroundRender() {
    if (isFormControlFocused()) {
      pendingBackgroundRender = true;
      renderHudRibbon();
      updateDockBadges();
      updatePushHudState();
      return;
    }
    pendingBackgroundRender = false;
    renderAll();
  }

  function renderAll() {
    const scrollSnap = captureScrollPositions();
    const inputSnap = captureActiveInputState();

    state.activeTab = normalizeCommandTab(state.activeTab);
    document.documentElement.setAttribute('data-theme', state.theme);
    const metaTheme = document.getElementById('meta-theme-color');
    if (metaTheme) {
      // Status bar, masthead and theme-color share one opaque page colour per theme (--pl-canvas in css/ledger.css).
      metaTheme.setAttribute('content', state.theme === 'light' ? '#FAF7F0' : '#1B140F');
    }
    const planHead = document.getElementById('planning-head');
    if (planHead) planHead.hidden = state.activeTab !== 'planning' && state.activeTab !== 'tasks';
    if (state.activeTab !== 'planning') {
      plCloseMenu(false);
      document.documentElement.classList.remove('pl-ctx');
    }
    renderHudRibbon();
    renderLiveAdvisorDrawer();
    updateDockBadges();
    updatePushHudState();

    const prayerHud = document.getElementById('btn-prayer-hud');
    if (prayerHud) prayerHud.hidden = state.activeTab === 'score';
    const capWrap = document.getElementById('capture-bar-wrap');
    if (capWrap) {
      capWrap.hidden = state.activeTab !== 'planning' && state.activeTab !== 'tasks';
    }

    for (const v of document.querySelectorAll('.cmd-view')) {
      const isMatch = v.getAttribute('data-view') === state.activeTab;
      v.hidden = !isMatch;
      v.classList.toggle('active', isMatch);
    }
    for (const b of document.querySelectorAll('.cmd-dock-btn, .hud-nav-btn')) {
      b.classList.toggle('active', b.getAttribute('data-tab') === state.activeTab);
    }

    if (state.activeTab !== 'score' && scStrip) {
      scStrip.dispose();
      scStrip = null;
    }
    if (state.activeTab === 'planning') renderPlanningView();
    else if (state.activeTab === 'tasks') renderTasksView();
    else if (state.activeTab === 'delegated') renderDelegatedView();
    else if (state.activeTab === 'score') renderScoreView();
    else if (state.activeTab === 'prayers') renderPrayersView();

    // The plan detail sheet is never rebuilt underneath the user: edits stay staged until Save or Cancel.
    if (state.openClusterSheetId && !document.getElementById('sheet-backdrop')?.hidden) {
      openClusterSheet(state.openClusterSheetId);
    }

    restoreScrollPositions(scrollSnap);
    restoreActiveInputState(inputSnap);
  }

  let toastClearTimer = null;
  function showToast(msg, opts = {}) {
    const stack = document.getElementById('toast-stack');
    if (!stack) return;
    if (toastClearTimer) clearTimeout(toastClearTimer);
    stack.innerHTML = '';
    // While a sheet is open a floating toast could cover its buttons, so the notice goes inside the sheet.
    const sheetBody = document.getElementById('sheet-body');
    if (document.getElementById('sheet-backdrop')?.hidden === false && sheetBody) {
      let note = document.getElementById('sheet-inline-status');
      if (!note) {
        note = document.createElement('p');
        note.id = 'sheet-inline-status';
        note.className = 'pl-sheet-status';
        note.setAttribute('role', 'status');
        sheetBody.prepend(note);
      }
      note.textContent = msg;
      return;
    }
    const el = document.createElement('div');
    const withUndo = Boolean(opts.undo && state.lastBulkTriageUndo);
    el.className = `toast-item${withUndo ? ' has-action' : ''}`;
    const txt = document.createElement('span');
    txt.className = 'toast-text';
    txt.textContent = msg;
    el.appendChild(txt);
    if (withUndo) {
      const btn = document.createElement('button');
      btn.type = 'button';
      btn.className = 'toast-action';
      btn.setAttribute('data-act', 'undo-bulk-triage');
      btn.textContent = 'Undo';
      el.appendChild(btn);
    }
    stack.appendChild(el);
    toastClearTimer = setTimeout(() => {
      el.remove();
      toastClearTimer = null;
    }, withUndo ? 7000 : 2400);
  }

  /* ============================================================================
     ISOLATED STAFF DELEGATION PORTAL (?task=<id>&token=<tok>)
     ============================================================================ */
  async function bootStaffPortalMode(taskId, token) {
    const staffRoot = document.getElementById('staff-portal-root');
    const ownerShell = document.getElementById('owner-app-shell');
    const bottomDock = document.getElementById('cmd-bottom-dock');
    if (ownerShell) ownerShell.hidden = true;
    if (bottomDock) bottomDock.style.display = 'none';
    if (!staffRoot) return;
    staffRoot.hidden = false;

    staffRoot.innerHTML = `
      <div class="staff-card">
        <div style="display:flex;align-items:center;gap:10px">
          <img src="icon-192.png" alt="" style="width:34px;height:34px;border-radius:8px">
          <div>
            <div style="font-size:11px;font-weight:800;letter-spacing:0.06em;color:var(--brass);text-transform:uppercase">BHFIRMS Executive Task Portal</div>
            <div style="font-size:13px;color:var(--text-secondary)">Loading assigned task…</div>
          </div>
        </div>
      </div>
    `;

    try {
      const res = await fetch(CLOUD_URL, {
        method: 'POST',
        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
        body: JSON.stringify({ op: 'delegate_get', taskId, token })
      });
      const data = await res.json();
      let taskObj = res.ok && data?.ok && data?.task ? data.task : null;
      if (!taskObj) {
        try {
          const loc = JSON.parse(localStorage.getItem(STORAGE_KEY) || 'null');
          const found = (loc?.reminders || []).find((r) => r.id === taskId && r.taskToken === token);
          if (found) {
            taskObj = {
              id: found.id,
              token: found.taskToken,
              title: found.title,
              assigneeName: found.assigneeName || 'Team',
              assigneeBu: found.buId || '',
              subTag: found.subTag || '',
              priority: found.priority || 'p3',
              notes: found.notes || '',
              checklist: Array.isArray(found.checklist) ? found.checklist : [],
              dueAt: found.dueAt || found.matureAt || 0,
              delegationStatus: found.delegationStatus || 'sent',
              staffNote: found.staffNote || ''
            };
          }
        } catch {}
      }
      if (!taskObj) {
        staffRoot.innerHTML = `
          <div class="staff-card">
            <strong style="font-size:16px;color:var(--crimson)">Task Link Expired or Invalid</strong>
            <p style="font-size:13px;color:var(--text-secondary)">Please ask Hussein Bdeir for an updated task link.</p>
          </div>
        `;
        return;
      }

      const renderStaffTask = (t) => {
        const st = t.delegationStatus || 'sent';
        const targetStr = t.dueAt
          ? new Date(Number(t.dueAt)).toLocaleString([], {
              weekday: 'short',
              month: 'short',
              day: 'numeric',
              hour: '2-digit',
              minute: '2-digit'
            })
          : 'Today / As soon as possible';
        const steps = Array.isArray(t.checklist) ? t.checklist : [];

        staffRoot.innerHTML = `
          <div class="staff-card">
            <div style="display:flex;align-items:center;justify-content:space-between;gap:10px">
              <div style="display:flex;align-items:center;gap:10px">
                <img src="icon-192.png" alt="" style="width:34px;height:34px;border-radius:8px">
                <div>
                  <div style="font-size:10.5px;font-weight:800;letter-spacing:0.06em;color:var(--brass);text-transform:uppercase">BHFIRMS · Assigned by Hussein Bdeir</div>
                  <div style="font-size:13px;font-weight:700">For ${esc(t.assigneeName || 'Team')}</div>
                </div>
              </div>
              <div style="display:flex;gap:4px">
                ${t.priority === 'p1' ? `<span class="t-pill p1">Critical</span>` : t.priority === 'p2' ? `<span class="t-pill p2">High</span>` : ''}
                ${t.subTag ? `<span class="t-pill">${esc(t.subTag)}</span>` : ''}
              </div>
            </div>

            <div style="padding:14px;border-radius:10px;background:var(--bg-ink);border:1px solid var(--border-subtle)">
              <div style="font-size:16px;font-weight:800;line-height:1.4">${esc(t.title)}</div>
              <div style="margin-top:8px;font-size:12px;color:var(--text-secondary)">Target: <strong>${esc(targetStr)}</strong></div>
              ${
                t.notes
                  ? `<div style="margin-top:8px;padding-top:8px;border-top:1px solid var(--border-subtle);font-size:12.5px;color:var(--text-secondary)"><strong>Instructions:</strong> ${esc(
                      t.notes
                    )}</div>`
                  : ''
              }
            </div>

            ${
              steps.length > 0
                ? `
              <div class="checklist-drawer-box">
                <div style="font-size:11px;font-weight:800;color:var(--text-secondary);text-transform:uppercase;letter-spacing:0.05em">
                  Deliverable Steps (Tap to check off)
                </div>
                ${steps
                  .map(
                    (s, idx) => `
                  <label class="checklist-step-row ${s.done ? 'done' : ''}" style="cursor:pointer">
                    <input type="checkbox" data-staff-step-idx="${idx}" ${s.done ? 'checked' : ''} style="accent-color:var(--emerald)">
                    <span>${esc(s.text)}</span>
                  </label>
                `
                  )
                  .join('')}
              </div>
            `
                : ''
            }

            <div style="display:flex;flex-direction:column;gap:6px">
              <label style="font-size:11.5px;font-weight:700;color:var(--text-secondary)">Update Note / Completion Details:</label>
              <textarea
                id="staff-note-input"
                rows="2"
                placeholder="Add a quick note (e.g. Done, pressure checked at 14 bar)…"
                style="padding:9px 11px;border-radius:8px;background:var(--bg-ink);border:1px solid var(--border-subtle);font-size:13px"
              >${esc(t.staffNote || '')}</textarea>
            </div>

            <div class="staff-status-grid">
              <button type="button" class="staff-status-btn ${st === 'seen' ? 'active-seen' : ''}" data-staff-status="seen">
                <span>Seen</span>
                <span>${st === 'seen' ? 'Current' : 'Tap'}</span>
              </button>
              <button type="button" class="staff-status-btn ${st === 'working' ? 'active-working' : ''}" data-staff-status="working">
                <span>Working on it</span>
                <span>${st === 'working' ? 'Current' : 'Tap'}</span>
              </button>
              <button type="button" class="staff-status-btn ${st === 'blocked' ? 'active-seen' : ''}" data-staff-status="blocked">
                <span>Blocked, I need input</span>
                <span>${st === 'blocked' ? 'Current' : 'Tap'}</span>
              </button>
              <button type="button" class="staff-status-btn ${st === 'done' ? 'active-done' : ''}" data-staff-status="done">
                <span>Report done</span>
                <span>${st === 'done' ? 'Reported. Waiting for Hussein to verify' : 'Tap when finished'}</span>
              </button>
            </div>

            <div id="staff-feedback-msg" role="status" style="font-size:12px;text-align:center;color:var(--emerald)"></div>
          </div>
        `;

        staffRoot.querySelectorAll('[data-staff-step-idx]').forEach((cb) => {
          cb.addEventListener('change', () => {
            const idx = Number(cb.getAttribute('data-staff-step-idx'));
            if (Array.isArray(taskObj.checklist) && taskObj.checklist[idx]) {
              taskObj.checklist[idx].done = cb.checked;
            }
          });
        });

        staffRoot.querySelectorAll('[data-staff-status]').forEach((btn) => {
          btn.addEventListener('click', async () => {
            const newStatus = btn.getAttribute('data-staff-status');
            let noteVal = document.getElementById('staff-note-input')?.value?.trim() || '';
            if (Array.isArray(taskObj.checklist) && taskObj.checklist.length > 0) {
              const doneCnt = taskObj.checklist.filter((s) => s.done).length;
              const prefix = `[${doneCnt}/${taskObj.checklist.length} steps]`;
              noteVal = noteVal.replace(/^\[\d+\/\d+\s+steps\]\s*/i, '').trim();
              noteVal = noteVal ? `${prefix} ${noteVal}` : prefix;
            }
            const fb = document.getElementById('staff-feedback-msg');
            if (fb) fb.textContent = 'Saving status update…';
            try {
              const uRes = await fetch(CLOUD_URL, {
                method: 'POST',
                headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                body: JSON.stringify({
                  op: 'delegate_update',
                  taskId,
                  token,
                  status: newStatus,
                  staffNote: noteVal
                })
              });
              const uData = await uRes.json();
              if (uData?.ok && uData?.task) {
                taskObj = { ...taskObj, ...uData.task };
                renderStaffTask(taskObj);
                const fb2 = document.getElementById('staff-feedback-msg');
                if (fb2) fb2.textContent = newStatus === 'done' ? 'Reported done. Hussein will verify it in Planner.' : 'Saved. Hussein can see this update in Planner.';

                const targets = Array.isArray(taskObj.ownerPushTargets) ? taskObj.ownerPushTargets : [];
                if (targets.length > 0 && !(newStatus === 'done' && taskObj.pushOnDone && !noteVal)) {
                  const who = taskObj.assigneeName || 'Team';
                  const stMap = {
                    seen: `👀 ${who} saw task — Planner`,
                    working: `⚙️ ${who} is working on task — Planner`,
                    blocked: `⚠️ ${who} needs input on task — Planner`,
                    done: `✅ ${who} completed task — Planner`
                  };
                  const pushPayload = {
                    title: stMap[newStatus] || `👤 ${who} updated task — Planner`,
                    body: `${taskObj.title}${noteVal ? ` · 💬 "${noteVal}"` : ''}`,
                    tag: `cmd-del-${taskId}-${newStatus}`,
                    tab: 'delegated',
                    taskId,
                    url: `./?tab=delegated&taskId=${encodeURIComponent(taskId)}`,
                    requireInteraction: newStatus === 'done' || newStatus === 'blocked'
                  };
                  for (const tgt of targets) {
                    if (!tgt || !tgt.endpoint || !tgt.keys) continue;
                    try {
                      const freshVapid = await signVapid(tgt.endpoint).catch(() => tgt.vapid);
                      if (!freshVapid) continue;
                      const bodyB64 = await encryptWebPush(tgt.keys, pushPayload);
                      await fetch(CLOUD_URL, {
                        method: 'POST',
                        headers: { 'Content-Type': 'text/plain;charset=UTF-8' },
                        body: JSON.stringify({
                          // Staff devices hold no store key: the task token authorises a push to this task's owner only.
                          taskId,
                          token,
                          op: 'push',
                          endpoint: tgt.endpoint,
                          vapid: freshVapid,
                          bodyB64,
                          ttl: '14400'
                        })
                      });
                    } catch {}
                  }
                }
              } else {
                staffUpdateFailed();
              }
            } catch {
              staffUpdateFailed();
            }
          });
        });
      };
      // A failed update stays visible; the staff member can tap the same status again.
      const staffUpdateFailed = () => {
        const fb = document.getElementById('staff-feedback-msg');
        if (!fb) return;
        fb.setAttribute('role', 'alert');
        fb.style.color = 'var(--rose, #e5484d)';
        fb.textContent = navigator.onLine === false
          ? 'Not saved. You are offline. Connect and tap the status again.'
          : 'Not saved. The update did not reach Planner. Tap the status again.';
      };

      renderStaffTask(taskObj);
    } catch {
      staffRoot.innerHTML = `<div class="staff-card">Could not reach BHFIRMS Cloud Relay. Check your connection.</div>`;
    }
  }

  async function subscribeCurrentBrowserPush() {
    if (!('Notification' in window) || !('serviceWorker' in navigator)) {
      showToast('Add Planner to your Home Screen first to enable iOS Web Push');
      return false;
    }
    let perm = 'default';
    try {
      perm = await Notification.requestPermission();
    } catch {
      perm = Notification.permission || 'default';
    }
    if (perm !== 'granted') {
      updatePushHudState();
      requestBackgroundRender();
      showToast(
        perm === 'denied'
          ? 'Notifications are blocked for Planner. Allow them in Settings, then try again.'
          : 'Alerts stay off on this device. You can enable them from the bell.'
      );
      return false;
    }
    // A failed subscription saves nothing and never reports this device as ready.
    let sub = null;
    const ownerEp = plOwnerEpoch;
    try {
      const reg = await navigator.serviceWorker.ready;
      // A subscription still on this device from an earlier sign-in (its unsubscribe may have failed) is retired
      // first, so the new owner gets a new endpoint the earlier owner's relay cannot reach.
      const prior = await reg.pushManager.getSubscription?.();
      if (prior && !plPushSubIsMine(prior.endpoint)) {
        const gone = await prior.unsubscribe().catch(() => false);
        if (!gone) throw Object.assign(new Error('An earlier sign-in still holds this device'), { name: 'PreviousEndpoint' });
      }
      sub = await reg.pushManager.subscribe({
        userVisibleOnly: true,
        applicationServerKey: b64UrlToU8(VAPID_PUBLIC_B64)
      });
      if (!normalizePushSubEntry(sub && typeof sub.toJSON === 'function' ? sub.toJSON() : null)) throw new Error('empty subscription');
      if (prior && !plPushSubIsMine(prior.endpoint) && sub.endpoint === prior.endpoint) {
        throw Object.assign(new Error('Previous endpoint returned'), { name: 'PreviousEndpoint' });
      }
      if (ownerEp !== plOwnerEpoch) throw new Error('signed out meanwhile');
    } catch (err) {
      // Shown in the device status too, since a toast can sit behind an open sheet.
      state.pushSetupError = { at: Date.now(), blocked: Boolean(err && err.name === 'NotAllowedError') };
      updatePushHudState();
      requestBackgroundRender();
      showToast(
        err && err.name === 'PreviousEndpoint'
          ? 'This device could not be set up for alerts: an earlier sign-in still holds its alert subscription. Nothing changed. Try again from the bell.'
          : `This device could not be set up for alerts${state.pushSetupError.blocked ? ': notifications are not allowed' : ''}. Nothing changed. Try again from the bell.`
      );
      return false;
    }
    state.pushSetupError = null;
    localStorage.setItem(PUSH_REG_KEY, JSON.stringify(sub.toJSON()));
    try {
      localStorage.setItem(PUSH_OWNER_KEY, JSON.stringify({ tag: plFitOwnerTag(), endpoint: sub.endpoint }));
    } catch {}
    plEnableDelivery().catch(() => {}); // an explicit, new and valid subscription: the worker may deliver again
    seedUncheckedDueNotifications();
    const migMeta = getPlannerMigrationMeta();
    if (migMeta && migMeta.needsPushPrompt) {
      savePlannerMigrationMeta({ ...migMeta, needsPushPrompt: false });
      updateMigrationBannerState();
    }
    updatePushHudState();
    showToast('🔔 Planner Lock-Screen Web Push Active! Arming Prayers, Tasks & Timers…');
    await syncAll().catch(() => {});
    scheduleUpcomingPrayerCloudPushes(null, true).catch(() => {});
    scheduleAllActiveTaskCloudPushes(null, true).catch(() => {});
    return true;
  }

  /* ============================================================================
     EVENT BINDINGS & INITIALIZATION
     ============================================================================ */
  // Ghost-tap guard: after a pointer tap on an action that changes a plan or opens a review or share step,
  // a second tap at the same spot within 600 ms is ignored, so the row or button that slid under the finger
  // is never changed. Keyboard activation (detail 0) and taps elsewhere are never blocked.
  const TAP_GUARDED_ACTS = new Set([
    'toggle-done', 'verify-complete', 'open-verify', 'share-confirm', 'share-sent', 'digest-confirm', 'digest-sent',
    'confirm-delete', 'delete', 'apply-earlier-review', 'apply-bulk-preview', 'apply-move', 'wb-complete', 'set-del-stage',
    'snooze-1d', 'snooze-3d', 'release-now', 'set-day-slot', 'set-horizon', 'toggle-focus-outcome', 'undo-bulk-triage',
    'dl-share', 'dl-nudge', 'person-digest', 'whatsapp', 'alarm-done', 'alarm-snooze', 'alarm-drop',
    'fit-time', 'fit-custom-go', 'fit-apply', 'fit-swap', 'fit-undo', 'fit-set-est', 'fit-cancel',
    'focus-start', 'focus-resume', 'focus-pause', 'focus-done', 'focus-apply', 'focus-shorten', 'focus-keep', 'focus-switch', 'focus-extend',
    'recovery-resolve', 'routine-enable', 'routine-delete', 'routine-review', 'sync-retry'
  ]);
  let lastGuardedTap = null;
  function installTapGuard() {
    window.addEventListener(
      'click',
      (e) => {
        if (!e.detail) return;
        const now = performance.now();
        const last = lastGuardedTap;
        if (last && now - last.t < 600 && Math.abs(e.clientX - last.x) < 24 && Math.abs(e.clientY - last.y) < 24) {
          e.preventDefault();
          e.stopImmediatePropagation();
          return;
        }
        const el = e.target.closest?.('[data-act], [data-studio-submit], [data-wb-submit], [data-roster-submit]');
        if (!el) return;
        const act = el.getAttribute('data-act');
        if (!act || TAP_GUARDED_ACTS.has(act)) lastGuardedTap = { t: now, x: e.clientX, y: e.clientY };
      },
      true
    );
  }

  // Opening a plan to look at it is fine; any control that would change a plan waiting for review (rows, menus,
  // details, sheets, Evening close choices) goes to Compare versions first, before its own handler runs.
  const PL_REVIEW_SAFE_ACTS = new Set([
    'open-workbench', 'open-row-menu', 'recovery-open', 'recovery-resolve', 'sheet-cancel', 'jump-focus',
    'pick-next', 'clear-next', 'nav-notice-dismiss', 'digest-edit', 'sync-retry', 'routine-review', 'routine-dismiss',
    'ai-open-source'
  ]);
  function installReviewGuard() {
    document.addEventListener(
      'click',
      (e) => {
        if (!plReviewLockedIds().size) return;
        const el = e.target.closest?.('[data-act], [data-wb-submit], [data-ec-pin-tmrw], [data-ec-defer-week]');
        if (!el) return;
        const act = el.getAttribute('data-act') || '';
        if (act && PL_REVIEW_SAFE_ACTS.has(act)) return;
        const id =
          el.getAttribute('data-id') ||
          el.getAttribute('data-ec-pin-tmrw') ||
          el.getAttribute('data-ec-defer-week') ||
          (el.hasAttribute('data-wb-submit') ? document.getElementById('wb-task-id')?.value : '') ||
          el.closest('[data-row-id]')?.getAttribute('data-row-id') ||
          '';
        if (!id || !plIsReviewLocked(id)) return;
        e.preventDefault();
        e.stopImmediatePropagation();
        if (el.hasAttribute('data-wb-submit')) {
          // Saving Plan details: what was typed becomes this device's version in the review, then compare.
          showToast('This plan changed here and on another device. Your typed details are kept as this device’s version; choose which to keep.');
          plKeepTypedDetails(id);
          return;
        }
        plGuardReview([id]);
      },
      true
    );
  }

  function bindOwnerEvents() {
    installTapGuard();
    installReviewGuard();
    // Permission revoked or granted in browser settings while Planner is open: the bell and Prayers follow.
    try {
      navigator.permissions
        ?.query({ name: 'notifications' })
        .then((st) => {
          st.onchange = () => {
            updatePushHudState();
            requestBackgroundRender();
          };
        })
        .catch(() => {});
    } catch {}
    // Top HUD Score button -> switch to 100% Score tab
    document.getElementById('hud-score-btn')?.addEventListener('click', () => {
      state.activeTab = 'score';
      markNotificationsChecked((n) => n && n.tab === 'score');
      renderAll();
    });

    // Top HUD Shia Prayer Pill -> switch to Prayers tab
    document.getElementById('btn-prayer-hud')?.addEventListener('click', () => {
      state.activeTab = 'prayers';
      markNotificationsChecked((n) => n && (n.openPrayer || n.tab === 'prayers'));
      renderAll();
    });

    // Sync, Push, Theme buttons
    // The status pill: a targeted retry, or the review of changes that need an explicit choice.
    document.getElementById('btn-sync-now')?.addEventListener('click', () => {
      if (plSyncStatus().kind === 'needs-review') {
        plOpenRecoverySheet();
        return;
      }
      syncAll().catch(() => {});
    });

    document.getElementById('btn-theme-toggle')?.addEventListener('click', () => {
      state.theme = state.theme === 'dark' ? 'light' : 'dark';
      localStorage.setItem('theo_cmd_theme_v2', state.theme);
      renderAll();
    });

    // The bell opens alerts first; permission is only requested when the user chooses to enable this device.
    document.getElementById('btn-push-toggle')?.addEventListener('click', () => {
      openNotificationCenterSheet();
    });

    let migrateInFlight = false;
    document.getElementById('btn-planner-migrate')?.addEventListener('click', async () => {
      if (migrateInFlight) return;
      migrateInFlight = true;
      const btn = document.getElementById('btn-planner-migrate');
      if (btn) btn.disabled = true;
      try {
        if (isPlannerOldGithubOrigin()) {
          const target = await buildPlannerMigrationUrl();
          window.location.href = target;
          return;
        }
        if (!isThisDevicePushEnabled()) {
          await subscribeCurrentBrowserPush();
        } else {
          const meta = getPlannerMigrationMeta();
          if (meta) savePlannerMigrationMeta({ ...meta, needsPushPrompt: false });
          updateMigrationBannerState();
        }
        renderAll();
      } finally {
        migrateInFlight = false;
        if (btn) btn.disabled = false;
      }
    });

    document.getElementById('btn-planner-migrate-dismiss')?.addEventListener('click', () => {
      const meta = getPlannerMigrationMeta();
      if (meta) savePlannerMigrationMeta({ ...meta, needsPushPrompt: false });
      updateMigrationBannerState();
    });

    document.getElementById('planner-pair-code')?.addEventListener('input', (ev) => {
      const val = String(ev.target.value || '').trim();
      const digits = val.replace(/\D+/g, '');
      if (digits.length === 6 && /^[\d\s-]+$/.test(val)) {
        document.getElementById('planner-pair-form')?.requestSubmit();
      }
    });

    document.getElementById('btn-pair-paste')?.addEventListener('click', async () => {
      let clipText = '';
      try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          clipText = String((await navigator.clipboard.readText()) || '').trim();
        }
      } catch {}
      const input = document.getElementById('planner-pair-code');
      const digits = clipText.replace(/\D+/g, '');
      if (digits.length === 6 && /^[\d\s-]+$/.test(clipText)) {
        if (input) input.value = digits;
        document.getElementById('planner-pair-form')?.requestSubmit();
      } else {
        input?.focus();
        showToast(clipText ? 'Clipboard does not contain a 6-digit code' : 'Paste your 6-digit Authenticator code');
      }
    });

    document.getElementById('btn-pair-push')?.addEventListener('click', () => {
      startPlannerPushPair().catch(() => {});
    });

    document.getElementById('planner-pair-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const input = document.getElementById('planner-pair-code');
      const btn = document.getElementById('btn-pair-device');
      if (btn) btn.disabled = true;
      const paired = await claimPlannerPairCode(input ? input.value : '');
      if (btn) btn.disabled = false;
      if (!paired) return;
      if (input) input.value = '';
      updatePairBannerState();
      showToast('✓ Device paired');
      // A clean start arms sync, prayer and task timers with the new key.
      setTimeout(() => location.reload(), 700);
    });

    const formatGateDisplay = (raw) => {
      const d = String(raw || '').replace(/\D+/g, '').slice(0, 6);
      return d.length > 3 ? `${d.slice(0, 3)} ${d.slice(3)}` : d;
    };
    const mutatePlannerGateDigits = (mutateFn) => {
      const input = document.getElementById('planner-gate-code-input');
      if (!input) return;
      const cur = String(input.value || '').replace(/\D+/g, '').slice(0, 6);
      const next = mutateFn(cur);
      input.value = formatGateDisplay(next);
      input.dispatchEvent(new Event('input', { bubbles: true }));
    };
    const gateNumpad = document.getElementById('planner-gate-numpad');
    gateNumpad?.addEventListener('pointerdown', (ev) => {
      if (ev.target?.closest?.('button')) ev.preventDefault();
    });
    gateNumpad?.addEventListener('click', (ev) => {
      const dBtn = ev.target?.closest?.('[data-numpad-digit]');
      if (dBtn) {
        const d = String(dBtn.getAttribute('data-numpad-digit') || '').replace(/\D+/g, '');
        if (d) mutatePlannerGateDigits((cur) => (cur.length >= 6 ? cur : `${cur}${d}`).slice(0, 6));
        return;
      }
      if (ev.target?.closest?.('[data-numpad-back]')) {
        mutatePlannerGateDigits((cur) => cur.slice(0, -1));
      }
    });
    document.addEventListener('keydown', (ev) => {
      const gate = document.getElementById('planner-auth-gate');
      if (!gate || gate.hidden) return;
      const input = document.getElementById('planner-gate-code-input');
      if (!input || !input.readOnly) return;
      const ae = document.activeElement;
      if (ae && ae !== input && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
      if (/^\d$/.test(ev.key) && !ev.ctrlKey && !ev.metaKey && !ev.altKey) {
        ev.preventDefault();
        mutatePlannerGateDigits((cur) => (cur.length >= 6 ? cur : `${cur}${ev.key}`).slice(0, 6));
      } else if (ev.key === 'Backspace') {
        ev.preventDefault();
        mutatePlannerGateDigits((cur) => cur.slice(0, -1));
      } else if (ev.key === 'Enter') {
        ev.preventDefault();
        document.getElementById('planner-gate-form')?.requestSubmit();
      }
    });
    document.addEventListener('paste', (ev) => {
      const gate = document.getElementById('planner-auth-gate');
      if (!gate || gate.hidden) return;
      const input = document.getElementById('planner-gate-code-input');
      const ae = document.activeElement;
      if (ae && ae !== input && (/^(INPUT|TEXTAREA|SELECT)$/.test(ae.tagName) || ae.isContentEditable)) return;
      const txt = ev.clipboardData?.getData('text') || '';
      const digits = txt.replace(/\D+/g, '');
      if (digits.length === 6 && /^[\d\s-]+$/.test(txt.trim())) {
        ev.preventDefault();
        mutatePlannerGateDigits(() => digits);
      }
    });
    if (window.visualViewport) {
      window.visualViewport.addEventListener('resize', syncPlannerAuthViewport);
      window.visualViewport.addEventListener('scroll', syncPlannerAuthViewport);
    }
    window.addEventListener('resize', syncPlannerAuthViewport);

    document.getElementById('planner-gate-code-input')?.addEventListener('input', (ev) => {
      const val = String(ev.target.value || '').trim();
      const digits = val.replace(/\D+/g, '');
      if (digits.length === 6 && /^[\d\s-]+$/.test(val)) {
        document.getElementById('planner-gate-form')?.requestSubmit();
      }
    });

    document.getElementById('planner-gate-paste-btn')?.addEventListener('click', async () => {
      let clipText = '';
      try {
        if (navigator.clipboard && typeof navigator.clipboard.readText === 'function') {
          clipText = String((await navigator.clipboard.readText()) || '').trim();
        }
      } catch {}
      const input = document.getElementById('planner-gate-code-input');
      const digits = clipText.replace(/\D+/g, '');
      if (digits.length === 6 && /^[\d\s-]+$/.test(clipText)) {
        if (input) input.value = formatGateDisplay(digits);
        document.getElementById('planner-gate-form')?.requestSubmit();
      } else {
        if (input && !input.readOnly) input.focus({ preventScroll: true });
        setPlannerGateError(clipText ? 'Clipboard does not contain a 6-digit code.' : 'Paste your 6-digit Authenticator code.');
      }
    });

    document.getElementById('planner-gate-push-btn')?.addEventListener('click', () => {
      startPlannerPushPair().catch(() => {});
    });

    document.getElementById('planner-gate-form')?.addEventListener('submit', async (ev) => {
      ev.preventDefault();
      const input = document.getElementById('planner-gate-code-input');
      const btn = document.getElementById('planner-gate-submit-btn');
      if (btn) btn.disabled = true;
      const paired = await claimPlannerPairCode(input ? input.value : '');
      if (btn) btn.disabled = false;
      if (!paired) return;
      if (input) input.value = '';
      updatePairBannerState();
      showToast('✓ Device paired');
      setTimeout(() => location.reload(), 700);
    });

    document.getElementById('btn-open-text-setup')?.addEventListener('click', () => {
      openTextAutomationSheet();
    });

    document.getElementById('btn-ai-decompose')?.addEventListener('click', () => {
      triggerDraftDecomposition();
    });

    document.getElementById('btn-draft-details')?.addEventListener('click', () => {
      openNewPlanSheet({ fromDraft: true });
    });

    document.getElementById('btn-voice-capture')?.addEventListener('click', () => {
      toggleVoiceCapture();
    });

    document.getElementById('btn-voice-cancel')?.addEventListener('click', () => {
      stopVoiceCapture(true);
    });

    document.getElementById('capture-audio-file')?.addEventListener('change', async (e) => {
      const inp = e.target;
      const file = inp?.files?.[0];
      if (file) {
        await transcribeAudioBlob(file, file.type);
      }
      if (inp) inp.value = '';
    });

    document.getElementById('btn-image-capture')?.addEventListener('click', () => {
      if (state.imageScanning) return;
      document.getElementById('capture-image-file')?.click();
    });

    document.getElementById('capture-image-file')?.addEventListener('change', async (e) => {
      const inp = e.target;
      const file = inp?.files?.[0];
      if (file) {
        await scanImageBlob(file, file.type);
      }
      if (inp) inp.value = '';
    });

    // Capture Bar input & submit
    const capInp = document.getElementById('capture-input');
    const capShell = document.getElementById('capture-input-shell');
    const syncCapHeight = () => {
      if (!capInp) return;
      capInp.style.height = 'auto';
      capInp.style.height = `${Math.min(116, Math.max(24, capInp.scrollHeight))}px`;
    };

    // Global Escape & keyboard shortcut ('n' opens New Plan when not typing)
    document.addEventListener('keydown', (e) => {
      const sheetOpen = document.getElementById('sheet-backdrop')?.hidden === false;
      // Keep Tab inside an open sheet.
      if (e.key === 'Tab' && sheetOpen) {
        const dialog = document.getElementById('sheet-dialog');
        const focusables = Array.from(
          dialog?.querySelectorAll('button:not([disabled]), input:not([type="hidden"]):not([disabled]), select:not([disabled]), textarea:not([disabled]), summary, [href], [tabindex]:not([tabindex="-1"])') || []
        ).filter((el) => el.offsetParent !== null);
        if (focusables.length) {
          const first = focusables[0];
          const last = focusables[focusables.length - 1];
          if (!dialog.contains(document.activeElement)) {
            e.preventDefault();
            first.focus();
          } else if (e.shiftKey && document.activeElement === first) {
            e.preventDefault();
            last.focus();
          } else if (!e.shiftKey && document.activeElement === last) {
            e.preventDefault();
            first.focus();
          }
        }
        return;
      }
      // Arrow keys move between tabs (Planning views, Week days) and menu items.
      const tab = e.target?.closest?.('[role="tab"]');
      if (tab && ['ArrowLeft', 'ArrowRight', 'Home', 'End'].includes(e.key)) {
        const list = Array.from(tab.closest('[role="tablist"]')?.querySelectorAll('[role="tab"]') || []);
        const idx = list.indexOf(tab);
        if (idx >= 0) {
          e.preventDefault();
          const next =
            e.key === 'Home'
              ? list[0]
              : e.key === 'End'
                ? list[list.length - 1]
                : list[(idx + (e.key === 'ArrowRight' ? 1 : -1) + list.length) % list.length];
          const nextSel = next.id
            ? `#${CSS.escape(next.id)}`
            : next.getAttribute('data-plan-date')
              ? `[role="tab"][data-plan-date="${CSS.escape(next.getAttribute('data-plan-date'))}"]`
              : '';
          next.focus();
          next.click();
          if (nextSel) document.querySelector(nextSel)?.focus({ preventScroll: true });
        }
        return;
      }
      const menuItem = e.target?.closest?.('[role="menuitem"]');
      if (menuItem && ['ArrowDown', 'ArrowUp', 'Home', 'End'].includes(e.key)) {
        const items = Array.from(menuItem.closest('[role="menu"]')?.querySelectorAll('[role="menuitem"]:not([disabled])') || []);
        const idx = items.indexOf(menuItem);
        e.preventDefault();
        const next =
          e.key === 'Home'
            ? items[0]
            : e.key === 'End'
              ? items[items.length - 1]
              : items[(idx + (e.key === 'ArrowDown' ? 1 : -1) + items.length) % items.length];
        next?.focus();
        return;
      }
      if (e.key === 'Escape') {
        if (state.voiceRecording) {
          e.preventDefault();
          stopVoiceCapture(true);
          return;
        }
        if (plCloseMenu(true)) {
          e.preventDefault();
          return;
        }
        const bd = document.getElementById('sheet-backdrop');
        if (bd && !bd.hidden) {
          e.preventDefault();
          closeActiveSheet();
          return;
        }
        if (state.activeInlineClusterId || state.activeInlineSlotId) {
          e.preventDefault();
          const slotWas = state.activeInlineSlotId;
          state.activeInlineClusterId = '';
          state.activeInlineSlotId = '';
          renderPlanningView();
          if (slotWas) document.querySelector(`#view-planning [data-toggle-slot-add="${CSS.escape(slotWas)}"]`)?.focus({ preventScroll: true });
        }
        return;
      }
      if (
        e.key === 'n' &&
        !e.metaKey &&
        !e.ctrlKey &&
        !e.altKey &&
        !isFormControlFocused() &&
        document.getElementById('sheet-backdrop')?.hidden !== false &&
        (state.activeTab === 'planning' || state.activeTab === 'tasks')
      ) {
        e.preventDefault();
        openNewPlanSheet();
      }
    });

    // Flush any deferred background render once user finishes typing in any input
    document.addEventListener('focusout', () => {
      setTimeout(() => {
        if (pendingBackgroundRender && !isFormControlFocused()) {
          pendingBackgroundRender = false;
          renderAll();
        }
      }, 150);
    });

    capShell?.addEventListener('click', (e) => {
      if (!e.target.closest('button') && !e.target.closest('input') && !e.target.closest('textarea')) {
        capInp?.focus();
      }
    });

    capShell?.addEventListener('paste', (e) => {
      const files = Array.from(e.clipboardData?.files || []);
      const imgFile = files.find(isImageUploadFile);
      if (imgFile) {
        e.preventDefault();
        scanImageBlob(imgFile, imgFile.type);
        return;
      }
      const audioFile = files.find(isAudioUploadFile);
      if (audioFile) {
        e.preventDefault();
        transcribeAudioBlob(audioFile, audioFile.type);
      }
    });

    capShell?.addEventListener('dragover', (e) => {
      if (e.dataTransfer && Array.from(e.dataTransfer.types || []).includes('Files')) {
        e.preventDefault();
      }
    });

    capShell?.addEventListener('drop', (e) => {
      const files = Array.from(e.dataTransfer?.files || []);
      const imgFile = files.find(isImageUploadFile);
      if (imgFile) {
        e.preventDefault();
        scanImageBlob(imgFile, imgFile.type);
        return;
      }
      const audioFile = files.find(isAudioUploadFile);
      if (audioFile) {
        e.preventDefault();
        transcribeAudioBlob(audioFile, audioFile.type);
      }
    });

    capInp?.addEventListener('input', () => {
      state.draft.text = capInp.value;
      persistCaptureDraft(capInp.value);
      document.getElementById('capture-form')?.classList.toggle('has-draft', Boolean(capInp.value.trim()));
      if (state.draft.decomposedForText && state.draft.decomposedForText !== capInp.value.trim()) {
        state.draft.decomposedItems = null;
        state.draft.decomposedForText = '';
      }
      if (!capInp.value.trim()) {
        state.draft.excludedMultiIdx = {};
        state.draft.personPick = null;
        state.draft.keepTodayOverride = false;
        state.draft.voiceTranscript = '';
        state.draft.scanNotes = '';
        state.draft.scanMeta = null;
      }
      syncCapHeight();
      renderLiveAdvisorDrawer();
    });

    capInp?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.shiftKey && !e.isComposing) {
        e.preventDefault();
        state.draft.text = capInp.value;
        addTaskFromDraft(false, true);
      }
    });

    document.getElementById('capture-form')?.addEventListener('submit', (e) => {
      e.preventDefault();
      if (capInp) state.draft.text = capInp.value;
      addTaskFromDraft(false);
    });

    // Live Advisor Drawer clicks & inputs
    const advDrawer = document.getElementById('live-advisor-drawer');
    advDrawer?.addEventListener('click', (e) => {
      if (e.target.closest('[data-clear-capture-draft]')) {
        clearCaptureDraft();
        document.getElementById('capture-input')?.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest('[data-undo-decompose]')) {
        state.draft.decomposedItems = null;
        state.draft.decomposedForText = '';
        state.draft.excludedMultiIdx = {};
        state.draft.multiEdits = null;
        state.draft.multiEditsForText = '';
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-act="ai-from-capture"]')) {
        plHandleAct('ai-from-capture', e.target.closest('[data-act="ai-from-capture"]'));
        return;
      }
      if (e.target.closest('[data-act="ai-edit-multi"]')) {
        plHandleAct('ai-edit-multi', e.target.closest('[data-act="ai-edit-multi"]'));
        return;
      }
      if (e.target.closest('[data-retry-decompose]')) {
        if (!state.aiDecomposeBusy) triggerDraftDecomposition();
        return;
      }
      if (e.target.closest('[data-adv-enable-push]')) {
        subscribeCurrentBrowserPush()
          .then(() => renderLiveAdvisorDrawer())
          .catch(() => {});
        return;
      }
      if (e.target.closest('[data-cycle-draft-cluster]')) {
        const order = getClustersByFrequency().map((c) => c.id);
        const curPlan = planDraftWithEngine(state.draft.text)?.items?.[0];
        const cur = state.draft.clusterOverride || curPlan?.category || 'work';
        state.draft.clusterOverride = order[(order.indexOf(cur) + 1) % order.length];
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-cycle-draft-bu]')) {
        const order = [...getBusByFrequency().map((b) => b.id), '__personal__'];
        const curPlan = planDraftWithEngine(state.draft.text)?.items?.[0];
        const cur = state.draft.buOverride || curPlan?.buId || '__personal__';
        state.draft.buOverride = order[(order.indexOf(cur) + 1) % order.length];
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-cycle-draft-when]')) {
        const order = ['', 'today', 'tomorrow', 'week', 'backlog'];
        const cur = state.draft.whenOverride || '';
        state.draft.whenOverride = order[(order.indexOf(cur) + 1) % order.length];
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-cycle-draft-slot]')) {
        const order = ['morning', 'afternoon', 'evening'];
        const curPlan = planDraftWithEngine(state.draft.text)?.items?.[0];
        const cur = state.draft.daySlotOverride || curPlan?.daySlot || 'morning';
        state.draft.daySlotOverride = order[(order.indexOf(cur) + 1) % order.length];
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-cycle-draft-est]')) {
        const order = [10, 20, 30, 45, 60];
        const curPlan = planDraftWithEngine(state.draft.text)?.items?.[0];
        const cur = Number(state.draft.estMinOverride || curPlan?.estMin || 20);
        const idx = order.indexOf(cur);
        state.draft.estMinOverride = order[(idx + 1) % order.length];
        renderLiveAdvisorDrawer();
        return;
      }
      const personChoice = e.target.closest('[data-person-choice]');
      if (personChoice) {
        state.draft.personPick = { key: personChoice.getAttribute('data-person-key') || '', choice: personChoice.getAttribute('data-person-choice') || 'unassigned' };
        renderLiveAdvisorDrawer();
        advDrawer.querySelector(`[data-person-choice="${CSS.escape(state.draft.personPick.choice)}"]`)?.focus({ preventScroll: true });
        return;
      }
      if (e.target.closest('[data-pick-draft-person]')) {
        openTeamRosterSheet({ pickForDraft: true });
        return;
      }
      if (e.target.closest('[data-keep-today]')) {
        state.draft.keepTodayOverride = true;
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-clear-scan-draft]')) {
        clearScannedDraft();
        return;
      }
      if (e.target.closest('[data-hand-to-theo]')) {
        const curPlan = planDraftWithEngine(state.draft.text)?.items?.[0];
        handTaskToTheo(curPlan?.title || state.draft.text, state.draft.notes || '');
        return;
      }
      const exBtn = e.target.closest('[data-exclude-multi]');
      if (exBtn) {
        const idx = Number(exBtn.getAttribute('data-exclude-multi'));
        if (!state.draft.excludedMultiIdx) state.draft.excludedMultiIdx = {};
        state.draft.excludedMultiIdx[idx] = true;
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('[data-reset-excluded]')) {
        state.draft.excludedMultiIdx = {};
        renderLiveAdvisorDrawer();
        return;
      }
      if (e.target.closest('#btn-advisor-open-details')) {
        openNewPlanSheet({ fromDraft: true });
        return;
      }
      if (e.target.closest('#btn-add-and-whatsapp')) {
        addTaskFromDraft(true);
      }
    });

    // Shared Tab Switcher (Desktop Header Nav + Mobile Bottom Dock)
    const handleTabNavClick = (e) => {
      const btn = e.target.closest('[data-tab]');
      if (!btn) return;
      // The Planning badge opens the exact overdue reminders it counts, on Today, without moving any plan.
      const badge = e.target.closest('#dock-badge-planning, #top-badge-planning');
      if (badge && !badge.hidden) {
        state.activeTab = 'planning';
        state.planningMode = 'day';
        state.selectedPlanDate = '';
        renderAll();
        plOpenAlarmReview();
        return;
      }
      const nextTab = normalizeCommandTab(btn.getAttribute('data-tab'));
      if (nextTab === 'planning' && state.activeTab === 'planning' && state.selectedPlanDate) {
        state.selectedPlanDate = '';
      }
      state.activeTab = nextTab;
      if (state.activeTab === 'prayers') {
        markNotificationsChecked((n) => n && (n.openPrayer || n.tab === 'prayers'));
      } else if (state.activeTab === 'score') {
        markNotificationsChecked((n) => n && n.tab === 'score');
      }
      renderAll();
    };
    document.getElementById('cmd-bottom-dock')?.addEventListener('click', handleTabNavClick);
    document.getElementById('hud-desktop-nav')?.addEventListener('click', handleTabNavClick);

    // Shared Prayer Controls handler (synchronous so task/sheet clicks never yield a microtask before handling)
    const handlePrayerControlClick = (e) => {
      if (e.target.closest('#btn-prayer-master-toggle')) {
        const nextEnabled = !state.prayerConfig.enabled;
        updatePrayerConfig({ enabled: nextEnabled });
        showToast(nextEnabled ? '🕌 Shia Prayer Notifications Enabled' : '🔕 Shia Prayer Notifications Paused');
        return true;
      }
      if (e.target.closest('#btn-prayer-sound-toggle')) {
        const nextSound = !state.prayerConfig.chime;
        if (nextSound) playPrayerChime();
        updatePrayerConfig({ chime: nextSound });
        showToast(nextSound ? '🔊 Spiritual Prayer Chime On' : '🔇 Prayer Chime Muted');
        return true;
      }
      if (e.target.closest('#btn-prayer-gps')) {
        detectPrayerLocationGps(false);
        return true;
      }
      if (e.target.closest('#btn-prayer-test-push')) {
        sendTestPrayerPush().catch(() => {});
        return true;
      }
      if (e.target.closest('#btn-prayer-sub-device')) {
        subscribeCurrentBrowserPush()
          .then(() => renderAll())
          .catch(() => {});
        return true;
      }
      const pToggle = e.target.closest('[data-prayer-toggle]');
      if (pToggle) {
        const pId = pToggle.getAttribute('data-prayer-toggle');
        const keyMap = { fajr: 'notifyFajr', dhuhr: 'notifyDhuhr', maghrib: 'notifyMaghrib' };
        const cfgKey = keyMap[pId] || 'notifyFajr';
        const cur = state.prayerConfig[cfgKey] !== false;
        updatePrayerConfig({
          enabled: true,
          [cfgKey]: !cur
        });
        showToast(`${!cur ? '🔔 Enabled' : '🔕 Muted'} ${pId.toUpperCase()} prayer alert`);
        return true;
      }
      const pAdj = e.target.closest('[data-prayer-adj]');
      if (pAdj) {
        const [pId, deltaStr] = pAdj.getAttribute('data-prayer-adj').split(':');
        const delta = Number(deltaStr) || 0;
        const offMap = { fajr: 'fajrOffsetMin', dhuhr: 'dhuhrOffsetMin', maghrib: 'maghribOffsetMin' };
        const offKey = offMap[pId] || 'fajrOffsetMin';
        const cur = Number(state.prayerConfig[offKey] || 0);
        const nextVal = Math.max(-20, Math.min(20, cur + delta));
        updatePrayerConfig({
          [offKey]: nextVal
        });
        return true;
      }
      const pPreset = e.target.closest('[data-prayer-preset]');
      if (pPreset) {
        const prId = pPreset.getAttribute('data-prayer-preset');
        const found = PRAYER_LOCATION_PRESETS.find((p) => p.id === prId);
        if (found) {
          updatePrayerConfig({
            lat: found.lat,
            lng: found.lng,
            locationName: found.label,
            timeZone: found.timeZone,
            autoGps: false
          });
          showToast(`📍 Prayer location set to ${found.label}`);
        }
        return true;
      }
      const pMethod = e.target.closest('[data-prayer-method]');
      if (pMethod) {
        const mId = pMethod.getAttribute('data-prayer-method');
        const foundM = SHIA_METHODS.find((m) => m.id === mId);
        if (foundM) {
          updatePrayerConfig({ method: foundM.id });
          showToast(`🕌 Calculation set to ${foundM.short}`);
        }
        return true;
      }
      const pPre = e.target.closest('[data-prayer-pre]');
      if (pPre) {
        const mins = Number(pPre.getAttribute('data-prayer-pre')) || 0;
        updatePrayerConfig({ preRemindMin: mins });
        showToast(mins > 0 ? `⏳ Pre-reminder set to ${mins}m before prayer` : '🕌 Exact prayer time alerts only');
        return true;
      }
      return false;
    };

    const handleStageFormSubmit = async (e) => {
      if (e.target.id === 'prayer-custom-loc-form') {
        e.preventDefault();
        const label = document.getElementById('prayer-loc-label')?.value?.trim() || 'Custom Location';
        const lat = Number(document.getElementById('prayer-loc-lat')?.value);
        const lng = Number(document.getElementById('prayer-loc-lng')?.value);
        const tz = document.getElementById('prayer-loc-tz')?.value?.trim() || 'Asia/Beirut';
        if (!Number.isFinite(lat) || !Number.isFinite(lng)) {
          showToast('Please enter valid Latitude and Longitude coordinates');
          return true;
        }
        updatePrayerConfig({
          locationName: label,
          lat: Number(lat.toFixed(4)),
          lng: Number(lng.toFixed(4)),
          timeZone: tz,
          autoGps: false
        });
        showToast(`📍 Saved custom location: ${label} (${lat.toFixed(3)}°, ${lng.toFixed(3)}°)`);
        return true;
      }

      const inlineSlotForm = e.target.closest('[data-inline-slot-form]');
      if (inlineSlotForm) {
        e.preventDefault();
        const sId = inlineSlotForm.getAttribute('data-inline-slot-form') || 'morning';
        const sDate = inlineSlotForm.getAttribute('data-slot-date') || todayIso();
        const inp = inlineSlotForm.querySelector('input');
        const val = inp?.value?.trim() || '';
        if (val) {
          const made = await addQuickInlineTask({
            title: val,
            planDate: sDate,
            daySlot: sId,
            skipRender: true
          });
          if (!made) {
            // Keep the form open with the text so the user can correct it.
            inp?.setAttribute('aria-invalid', 'true');
            inp?.focus({ preventScroll: true });
            return true;
          }
          if (inp) inp.value = '';
          state.activeInlineSlotId = '';
          renderAll();
          document.querySelector(`#view-planning [data-act="open-workbench"][data-id="${CSS.escape(made.id)}"]`)?.focus({ preventScroll: true });
        }
        return true;
      }

      const inlineClusterForm = e.target.closest('[data-inline-cluster-form]');
      if (inlineClusterForm) {
        e.preventDefault();
        const cId = inlineClusterForm.getAttribute('data-inline-cluster-form') || 'work';
        const inp = inlineClusterForm.querySelector('input');
        const val = inp?.value?.trim() || '';
        if (val) {
          if (inp) inp.value = '';
          state.activeInlineClusterId = cId;
          await addQuickInlineTask({
            title: val,
            clusterId: cId,
            horizon:
              state.selectedPlanDate && state.selectedPlanDate !== 'all'
                ? ''
                : cId === 'ideas' || cId === 'want_to_do'
                  ? 'backlog'
                  : 'today'
          });
          const nextInp = document.querySelector(`[data-card-inline-input="${CSS.escape(cId)}"]`);
          if (nextInp) nextInp.focus({ preventScroll: true });
        }
        return true;
      }

      const inlineHorizonForm = e.target.closest('[data-inline-horizon-form]');
      if (inlineHorizonForm) {
        e.preventDefault();
        const hId = inlineHorizonForm.getAttribute('data-inline-horizon-form') || 'today';
        const inp = inlineHorizonForm.querySelector('input');
        const val = inp?.value?.trim() || '';
        if (val) {
          if (inp) inp.value = '';
          await addQuickInlineTask({
            title: val,
            horizon: hId
          });
        }
        return true;
      }

      const inlineBuForm = e.target.closest('[data-inline-bu-form]');
      if (inlineBuForm) {
        e.preventDefault();
        const bId = inlineBuForm.getAttribute('data-inline-bu-form') || '';
        const inp = inlineBuForm.querySelector('input');
        const val = inp?.value?.trim() || '';
        if (val) {
          const mappedBu = bId === 'personal' || bId === 'people' ? '' : bId;
          const mappedCluster = bId === 'personal' ? 'family' : bId === 'people' ? 'people' : 'work';
          const made = await addQuickInlineTask({
            title: val,
            buId: mappedBu,
            clusterId: mappedCluster,
            horizon: 'today'
          });
          if (!made) {
            const again = document.querySelector(`[data-inline-bu-form="${CSS.escape(bId)}"] input`);
            if (again) {
              again.value = val;
              again.setAttribute('aria-invalid', 'true');
              again.focus({ preventScroll: true });
            }
            return true;
          }
          const fresh = document.querySelector(`[data-inline-bu-form="${CSS.escape(bId)}"] input`);
          if (fresh) {
            fresh.value = '';
            fresh.focus({ preventScroll: true });
          }
        }
        return true;
      }

      const inlinePersonForm = e.target.closest('[data-inline-person-form]');
      if (inlinePersonForm) {
        e.preventDefault();
        const personName = inlinePersonForm.getAttribute('data-inline-person-form') || '';
        const personId = inlinePersonForm.getAttribute('data-inline-person-id') || '';
        const personBu = inlinePersonForm.getAttribute('data-inline-person-bu') || '';
        const inp = inlinePersonForm.querySelector('input');
        const val = inp?.value?.trim() || '';
        if (val && personName) {
          if (inp) inp.value = '';
          await addQuickInlineTask({
            title: val,
            assigneeName: personName,
            assigneeId: personId, // the card's own member, even when another member shares the name
            buId: personBu,
            clusterId: 'people',
            forceDelegated: true,
            horizon: 'today'
          });
        }
        return true;
      }

      if (e.target.id === 'del-studio-form') {
        e.preventDefault();
        const person = document.getElementById('del-studio-person')?.value?.trim() || '';
        const title = document.getElementById('del-studio-title')?.value?.trim() || '';
        const buId = document.getElementById('del-studio-bu')?.value || '';
        const priority = document.getElementById('del-studio-priority')?.value || 'p2';
        const waitChoice = document.getElementById('del-studio-wait')?.value || 'today';
        const stepsRaw = document.getElementById('del-studio-steps')?.value?.trim() || '';
        const subAct = e.submitter?.getAttribute?.('data-studio-submit') || 'assign';
        if (!person || !title) {
          showToast('Enter a person and what needs to be delivered');
          document.getElementById(person ? 'del-studio-title' : 'del-studio-person')?.focus({ preventScroll: true });
          return true;
        }
        // Two people with this name: the owner picks one; a name alone is never bound to either.
        const owner = dlSyncOwnerChips('del-studio-person', 'del-studio-person-id', 'data-studio-pick-person', 'data-studio-pick-id');
        if (!owner && rosterNameCount(person) > 1) {
          const who = state.teamRoster.filter((m) => rosterSameName(m.name, person)).map(rosterLabel).join(' or ');
          showToast(`Two people are called ${person}. Pick one: ${who}.`);
          document.querySelector(`#del-studio-form [data-studio-pick-person][data-studio-pick-id]:not([data-studio-pick-id=""])`)?.focus({ preventScroll: true });
          return true;
        }
        // One assignment per submit: a double tap or repeated submit within 2 s never creates a second one.
        const sig = `${owner ? owner.id : person}|${title}`.toLowerCase();
        if (state.dlAssignGuard && state.dlAssignGuard.sig === sig && Date.now() - state.dlAssignGuard.at < 2000) return true;
        state.dlAssignGuard = { sig, at: Date.now() };
        e.target.querySelectorAll('button[type="submit"]').forEach((b) => (b.disabled = true));
        state.studioAssigneeName = person;
        state.studioAssigneeBu = buId;
        const made = await addQuickInlineTask({
          title,
          assigneeName: owner ? owner.name : person,
          assigneeId: owner ? owner.id : '',
          buId,
          priority,
          waitChoice,
          checklistRaw: stepsRaw,
          clusterId: 'people',
          forceDelegated: true,
          keepRawTitle: true,
          silentToast: true
        });
        if (!made) {
          e.target.querySelectorAll('button[type="submit"]').forEach((b) => (b.disabled = false));
          return true;
        }
        if (subAct === 'whatsapp') {
          dlOpenSharePreview(made.id, false);
        } else {
          closeActiveSheet({ restoreFocus: false });
          showToast(`Assigned to ${owner ? rosterLabel(owner) : person}. Tracked here, not sent yet.`);
          document.querySelector(`#view-delegated [data-act="open-workbench"][data-id="${CSS.escape(made.id)}"]`)?.focus({ preventScroll: true });
        }
        return true;
      }

      if (e.target.id === 'workbench-save-form') {
        e.preventDefault();
        const taskId = document.getElementById('wb-task-id')?.value || '';
        const item = state.reminders.find((r) => r.id === taskId);
        if (!item) return true;
        // Changed here and on another device since this sheet opened: choose a version first. The typed details
        // stay in the sheet underneath; nothing is saved over either version.
        if (plIsReviewLocked(item.id)) {
          const r = state.reminders.find((x) => x.id === item.id);
          showToast(`“${r ? r.title : 'This plan'}” changed here and on another device. Choose which version to keep first. Nothing was saved.`);
          plKeepTypedDetails(item.id);
          return true;
        }

        const newTitle = document.getElementById('wb-title')?.value?.trim() || item.title;
        const newHorizon = document.getElementById('wb-horizon')?.value || 'today';
        const newDaySlot = document.getElementById('wb-day-slot')?.value || item.daySlot || 'morning';
        const newEstMin = Number(document.getElementById('wb-est-min')?.value || item.estMin || 20);
        const newPriority = document.getElementById('wb-priority')?.value || 'p3';
        const newCluster = document.getElementById('wb-cluster')?.value || item.category;
        const newBu = document.getElementById('wb-bu')?.value || '';
        const newAssignee = document.getElementById('wb-assignee')?.value?.trim() || '';
        const wbPlanDate = document.getElementById('wb-plan-date')?.value?.trim() || '';
        const wbPlanTime = document.getElementById('wb-plan-time')?.value?.trim() || '';
        const newNotes = document.getElementById('wb-notes')?.value?.trim() || '';
        const newRecur = document.getElementById('wb-recur')?.value || item.recur || 'none';
        const pendingStepTxt = document.getElementById('wb-step-input')?.value?.trim() || '';
        const stagedSteps = state.wbDraft && state.wbDraft.id === item.id ? state.wbDraft.checklist : null;
        const subAct = e.submitter?.getAttribute?.('data-wb-submit') || 'save';
        // The owner is the member picked (by ID) or the plan's current member while the name is unchanged, else
        // the one member with the typed name. A shared name with no pick is refused unless it is the plan's
        // unchanged, still unconfirmed owner.
        let wbOwner = null;
        if (newAssignee) {
          const pickedId = document.getElementById('wb-assignee-id')?.value || '';
          const picked = pickedId ? state.teamRoster.find((m) => m.id === pickedId) : null;
          const current = findRosterMemberFor(item);
          wbOwner =
            (picked && rosterSameName(picked.name, newAssignee) && picked) ||
            (current && rosterSameName(current.name, newAssignee) && current) ||
            rosterUniqueByName(newAssignee) ||
            null;
          const unchangedUnconfirmed = !item.assigneeId && rosterSameName(item.assigneeName, newAssignee);
          if (!wbOwner && rosterNameCount(newAssignee) > 1 && !unchangedUnconfirmed) {
            const who = state.teamRoster.filter((m) => rosterSameName(m.name, newAssignee)).map(rosterLabel).join(' or ');
            showToast(`Two people are called ${newAssignee}. Tap the one you mean: ${who}.`);
            document.querySelector('#sheet-body [data-wb-pick-person]')?.focus({ preventScroll: true });
            return true;
          }
        }
        // Warn before anything is saved; Cancel keeps the sheet and every field exactly as typed.
        if (!confirmOwnerChange(item, newAssignee, wbOwner ? wbOwner.id : '')) {
          document.getElementById('wb-assignee')?.focus({ preventScroll: true });
          return true;
        }

        const prevPlanIso = itemIsoDate(item);
        const beforeSnap = {
          title: item.title,
          category: item.category,
          buId: item.buId,
          assigneeName: item.assigneeName,
          daySlot: item.daySlot
        };

        item.title = newTitle;
        item.horizon = newHorizon;
        item.daySlot = newDaySlot;
        if (Number(newEstMin) !== Number(item.estMin)) item.estSource = 'user';
        item.estMin = newEstMin;
        item.priority = newPriority;
        item.category = newCluster;
        item.buId = newBu;
        item.notes = newNotes;
        item.recur = newRecur;
        if (stagedSteps) item.checklist = stagedSteps.map((s) => ({ ...s }));

        if (pendingStepTxt) {
          if (!Array.isArray(item.checklist)) item.checklist = [];
          item.checklist.push({
            id: `st_${Date.now().toString(36)}_${item.checklist.length}`,
            text: pendingStepTxt,
            done: false
          });
        }

        if (wbPlanDate && /^\d{4}-\d{2}-\d{2}$/.test(wbPlanDate)) {
          item.planDate = wbPlanDate;
          if (wbPlanTime && /^\d{1,2}:\d{2}$/.test(wbPlanTime)) {
            const [yy, mm, dd] = wbPlanDate.split('-').map(Number);
            const [hh, mi] = wbPlanTime.split(':').map(Number);
            const parsedMs = new Date(yy, mm - 1, dd, hh, mi, 0, 0).getTime();
            if (Number.isFinite(parsedMs) && parsedMs > 0) {
              item.dueAt = parsedMs;
              item.hasAlarm = true;
              if (item.matureAt || isHoldOrTimerCategory(newCluster)) item.matureAt = parsedMs;
            }
          } else {
            item.hasAlarm = false;
            item.dueAt = 0;
            item.matureAt = 0;
          }
          item.horizon = horizonFromIso(wbPlanDate);
          if (item.kind === 'parked') item.kind = 'task';
        } else {
          item.planDate = '';
          item.hasAlarm = false;
          item.dueAt = 0;
          item.matureAt = 0;
          if (newHorizon === 'backlog') item.kind = 'parked';
        }

        let ownerDropped = false;
        if (newAssignee) {
          // The member resolved above: a chosen namesake is a real owner change (old link and evidence retired).
          ownerDropped = applyOwnerChange(item, wbOwner ? wbOwner.name : newAssignee, wbOwner ? wbOwner.id : '');
          item.isDelegated = true;
          item.subTag = newAssignee;
          item.subGroup = newAssignee;
          if (!item.delegationStatus) item.delegationStatus = 'assigned';
          if (!state.teamRoster.some((m) => m.name.toLowerCase() === newAssignee.toLowerCase())) {
            state.teamRoster.push({
              id: `tm_${Date.now().toString(36)}`,
              name: newAssignee,
              role: 'Team Member',
              bu: newBu || 'holding',
              phone: ''
            });
          }
        } else {
          ownerDropped = applyOwnerChange(item, '', '');
        }

        item.updatedAt = Date.now();
        recordRoutingCorrection(beforeSnap, item);
        const nextPlanIso = itemIsoDate(item);
        if (prevPlanIso && nextPlanIso && nextPlanIso > prevPlanIso) {
          plRoutineDeferred(item, prevPlanIso, nextPlanIso);
          plRunRoutines('resume');
        }
        saveLocalState();
        closeActiveSheet();
        renderAll();
        if (item.matureAt || item.dueAt) {
          scheduleCloudTimerPush(item, null, true).catch(() => {});
        } else {
          cancelCloudTimerPush(item.id).catch(() => {});
        }
        syncAll(item).catch(() => {});

        if (subAct === 'whatsapp' && item.isDelegated) {
          dispatchWhatsAppDelegation(item.id);
        } else {
          showToast(`Saved.${ownerChangeNote(ownerDropped)}`);
        }
        return true;
      }

      return false;
    };

    // Delegated clicks inside Main Stage & Slide-Up Sheet
    const handleTaskInteraction = (e) => {
      if (handlePrayerControlClick(e)) return;

      if (e.target.closest('[data-open-evening-close]')) {
        openEveningCloseSheet(e.target.closest('[data-review-day]')?.dataset.reviewDay || ecPrimaryDay());
        return;
      }

      const openPrayerTrigger = e.target.closest('[data-open-prayer]');
      if (openPrayerTrigger) {
        state.activeTab = 'prayers';
        renderAll();
        return;
      }

      const openNewPlanDateBtn = e.target.closest('[data-open-new-plan-date]');
      if (openNewPlanDateBtn) {
        const dIso = openNewPlanDateBtn.getAttribute('data-open-new-plan-date') || '';
        const baseIso = todayIso();
        const tomIso = shiftIsoDate(baseIso, 1);
        const wm = dIso === baseIso ? 'today' : dIso === tomIso ? 'tomorrow' : 'date';
        openNewPlanSheet({ whenMode: wm, planDate: dIso });
        return;
      }

      const openNewPlanClusterBtn = e.target.closest('[data-open-new-plan-cluster]');
      if (openNewPlanClusterBtn) {
        const cId = openNewPlanClusterBtn.getAttribute('data-open-new-plan-cluster') || 'work';
        const qVal = document.getElementById('sheet-quick-input')?.value?.trim() || '';
        openNewPlanSheet({ title: qVal, clusterId: cId, manualCluster: true });
        return;
      }

      if (e.target.closest('[data-open-new-plan]')) {
        openNewPlanSheet();
        return;
      }

      const toggleCardAddBtn = e.target.closest('[data-toggle-card-add]');
      if (toggleCardAddBtn) {
        e.stopPropagation();
        const cId = toggleCardAddBtn.getAttribute('data-toggle-card-add') || '';
        state.activeInlineClusterId = state.activeInlineClusterId === cId ? '' : cId;
        renderPlanningView();
        if (state.activeInlineClusterId) {
          setTimeout(() => {
            const inp = document.querySelector(`[data-card-inline-input="${CSS.escape(cId)}"]`);
            if (inp) inp.focus({ preventScroll: true });
          }, 15);
        }
        return;
      }

      const closeCardAddBtn = e.target.closest('[data-close-card-add]');
      if (closeCardAddBtn) {
        e.stopPropagation();
        state.activeInlineClusterId = '';
        renderPlanningView();
        return;
      }

      const cardDetailsBtn = e.target.closest('[data-card-open-details]');
      if (cardDetailsBtn) {
        e.stopPropagation();
        const cId = cardDetailsBtn.getAttribute('data-card-open-details') || 'work';
        const inp = document.querySelector(`[data-card-inline-input="${CSS.escape(cId)}"]`);
        const curVal = inp?.value?.trim() || '';
        state.activeInlineClusterId = '';
        renderPlanningView();
        openNewPlanSheet({ title: curVal, clusterId: cId, manualCluster: true });
        return;
      }

      const toggleSlotAddBtn = e.target.closest('[data-toggle-slot-add]');
      if (toggleSlotAddBtn) {
        e.stopPropagation();
        const sId = toggleSlotAddBtn.getAttribute('data-toggle-slot-add') || '';
        state.activeInlineSlotId = state.activeInlineSlotId === sId ? '' : sId;
        renderPlanningView();
        if (state.activeInlineSlotId) {
          setTimeout(() => {
            const inp = document.querySelector(`[data-slot-inline-input="${CSS.escape(sId)}"]`);
            if (inp) inp.focus({ preventScroll: true });
          }, 15);
        } else {
          document.querySelector(`#view-planning [data-toggle-slot-add="${CSS.escape(sId)}"]`)?.focus({ preventScroll: true });
        }
        return;
      }

      const planDateCell = e.target.closest('[data-plan-date]');
      if (planDateCell) {
        const dIso = planDateCell.getAttribute('data-plan-date') || '';
        const fromSheet = Boolean(planDateCell.closest('#sheet-dialog'));
        const fromMenu = Boolean(planDateCell.closest('#pl-popover'));
        const fromWeek = Boolean(planDateCell.closest('.pl-week'));
        if (dIso === 'all') {
          state.selectedPlanDate = 'all';
          state.planningMode = 'day';
        } else if (/^\d{4}-\d{2}-\d{2}$/.test(dIso)) {
          state.selectedPlanDate = dIso === todayIso() ? '' : dIso;
          if (!fromWeek) state.planningMode = 'day';
        }
        if (fromSheet) closeActiveSheet({ restoreFocus: false });
        if (fromMenu) plCloseMenu(false);
        renderLiveAdvisorDrawer();
        renderPlanningView();
        const focusEl = fromWeek
          ? document.querySelector(`#view-planning .pl-week-day[data-plan-date="${CSS.escape(dIso)}"]`)
          : document.querySelector('#planning-head [data-act="open-date-picker"]');
        focusEl?.focus({ preventScroll: true });
        return;
      }

      if (e.target.closest('#btn-auto-plan-today')) {
        plCloseMenu(false);
        plOpenSmartBalancePreview();
        return;
      }

      const exampleBtn = e.target.closest('[data-example-text]');
      if (exampleBtn) {
        const txt = exampleBtn.getAttribute('data-example-text') || '';
        const cap = document.getElementById('capture-input');
        state.draft = createEmptyDraft();
        state.draft.text = txt;
        if (cap) {
          cap.value = txt;
          cap.dispatchEvent(new Event('input', { bubbles: true }));
          cap.focus({ preventScroll: true });
        }
        return;
      }

      if (e.target.closest('#btn-goto-delegation-studio')) {
        closeActiveSheet({ restoreFocus: false });
        state.activeTab = 'delegated';
        renderAll();
        setTimeout(() => document.getElementById('del-studio-title')?.focus(), 40);
        return;
      }

      const planModeBtn = e.target.closest('[data-planning-mode]');
      if (planModeBtn) {
        const nextMode = normalizePlanningMode(planModeBtn.getAttribute('data-planning-mode') || 'day');
        if (nextMode === 'day' && state.planningMode === 'day' && state.selectedPlanDate) {
          state.selectedPlanDate = '';
          renderLiveAdvisorDrawer();
        }
        state.planningMode = nextMode;
        renderPlanningView();
        if (planModeBtn.closest('.pl-tabs')) document.getElementById(`pl-tab-${nextMode}`)?.focus({ preventScroll: true });
        return;
      }

      const delViewModeBtn = e.target.closest('[data-del-view-mode]');
      if (delViewModeBtn) {
        state.delegatedViewMode = delViewModeBtn.getAttribute('data-del-view-mode') || 'followups';
        renderDelegatedView();
        document.getElementById(`dl-tab-${state.delegatedViewMode}`)?.focus({ preventScroll: true });
        return;
      }

      if (e.target.closest('[data-toggle-del-studio-more]')) {
        state.delStudioMoreOpen = !state.delStudioMoreOpen;
        renderDelegatedView();
        return;
      }

      const studioPickPerson = e.target.closest('[data-studio-pick-person]');
      if (studioPickPerson) {
        const pName = studioPickPerson.getAttribute('data-studio-pick-person') || '';
        const pBu = studioPickPerson.getAttribute('data-studio-pick-bu') || '';
        state.studioAssigneeName = pName;
        if (pBu) state.studioAssigneeBu = pBu;
        const pInp = document.getElementById('del-studio-person');
        const idInp = document.getElementById('del-studio-person-id');
        const bSel = document.getElementById('del-studio-bu');
        if (pInp) pInp.value = pName;
        if (idInp) idInp.value = studioPickPerson.getAttribute('data-studio-pick-id') || '';
        if (bSel && pBu) bSel.value = pBu;
        dlAssignSummary(); // marks only the chosen chip, by member ID
        document.getElementById('del-studio-title')?.focus();
        return;
      }

      if (e.target.closest('#btn-quick-add-person')) {
        openTeamRosterSheet({ showAddForm: true, manageMode: false });
        return;
      }

      const wbPickPerson = e.target.closest('[data-wb-pick-person]');
      if (wbPickPerson) {
        const pName = wbPickPerson.getAttribute('data-wb-pick-person') || '';
        const pBu = wbPickPerson.getAttribute('data-wb-pick-bu') || '';
        const aInp = document.getElementById('wb-assignee');
        const idInp = document.getElementById('wb-assignee-id');
        const bSel = document.getElementById('wb-bu');
        if (aInp) aInp.value = pName;
        if (idInp) idInp.value = wbPickPerson.getAttribute('data-wb-pick-id') || '';
        if (bSel && pBu) bSel.value = pBu;
        dlSyncOwnerChips('wb-assignee', 'wb-assignee-id', 'data-wb-pick-person', 'data-wb-pick-id');
        return;
      }

      const tplChip = e.target.closest('[data-template-cluster]');
      if (tplChip) {
        e.stopPropagation();
        const cId = tplChip.getAttribute('data-template-cluster') || 'work';
        const tplText = tplChip.getAttribute('data-template-text') || '';
        const cardForm = document.querySelector(`[data-inline-cluster-form="${cId}"] input`);
        if (cardForm) {
          cardForm.value = tplText;
          cardForm.focus();
        } else {
          state.draft.text = tplText;
          state.draft.clusterOverride = cId;
          const cap = document.getElementById('capture-input');
          if (cap) {
            cap.value = tplText;
            cap.focus();
          }
          renderLiveAdvisorDrawer();
        }
        return;
      }

      const gotoTasksBtn = e.target.closest('[data-goto-tasks-filter]');
      if (gotoTasksBtn) {
        state.taskFilter = gotoTasksBtn.getAttribute('data-goto-tasks-filter') || 'all';
        state.activeTab = 'tasks';
        renderAll();
        return;
      }

      const taskFilterBtn = e.target.closest('[data-task-filter]');
      if (taskFilterBtn) {
        state.taskFilter = taskFilterBtn.getAttribute('data-task-filter') || 'all';
        renderTasksView();
        return;
      }

      const actBtn = e.target.closest('[data-act]');
      if (actBtn) {
        e.stopPropagation();
        const act = actBtn.getAttribute('data-act');
        if (act === 'toggle-completed-archive') {
          state.completedSectionOpen = !state.completedSectionOpen;
          renderAll();
          if (state.completedSectionOpen) {
            setTimeout(() => {
              document
                .getElementById('completed-archive-card')
                ?.scrollIntoView({ behavior: 'smooth', block: 'nearest' });
            }, 40);
          }
          return;
        }
        if (act === 'person-digest') {
          // The stable person key wins over the visible name, so two people named alike never share a digest.
          const person = actBtn.getAttribute('data-person-key') || actBtn.getAttribute('data-person') || '';
          dispatchPersonDigestWhatsApp(person);
          return;
        }
        // Actions chosen in a phone menu sheet or the Verify sheet close it first so a second tap cannot repeat them.
        const plSheetKind = actBtn.closest('#sheet-dialog')?.getAttribute('data-sheet-kind') || '';
        if (plSheetKind === 'menu' || plSheetKind === 'verify') {
          if (['open-move', 'open-workbench', 'open-verify', 'dl-share', 'dl-nudge', 'delete', 'whatsapp', 'person-digest', 'sc-reset-ask', 'ai-assist', 'ai-followup-sheet', 'ai-promises-sheet'].includes(act)) closeActiveSheet({ restoreFocus: false, keepOpener: true });
          else if (!['sheet-cancel', 'verify-complete'].includes(act)) closeActiveSheet();
        }
        if (plHandleAct(act, actBtn)) return;

        const id = actBtn.getAttribute('data-id');
        if (id) {
          markNotificationsChecked((n) => n && n.taskId === id);
        }
        const item = state.reminders.find((r) => r.id === id);
        if (!item) return;

        if (act === 'open-workbench') {
          openTaskWorkbenchSheet(item.id);
          return;
        }
        // Every change below (pin, slot, horizon, done, share, wait, release, cluster, delete) waits for review.
        if (plGuardReview([item.id])) return;
        if (act === 'hand-to-theo') {
          handTaskToTheo(item.title, item.notes || '');
          return;
        }
        if (act === 'toggle-focus-outcome') {
          plRecordUndo([item], item.isFocusOutcome ? 'Unpin focus' : 'Pin focus');
          item.isFocusOutcome = !item.isFocusOutcome;
          item.updatedAt = Date.now();
          plStampUndo([item]);
          saveLocalState();
          renderAll();
          syncAll().catch(() => {});
          showToast(item.isFocusOutcome ? 'Pinned as focus' : 'Focus pin removed', { undo: true });
          return;
        }
        if (act === 'set-day-slot') {
          const nextSlot = actBtn.getAttribute('data-slot') || 'morning';
          if (['morning', 'afternoon', 'evening'].includes(nextSlot)) {
            const beforeSnap = {
              title: item.title,
              category: item.category,
              buId: item.buId,
              assigneeName: item.assigneeName,
              daySlot: item.daySlot
            };
            plRecordUndo([item], 'Move');
            item.daySlot = nextSlot;
            item.updatedAt = Date.now();
            recordRoutingCorrection(beforeSnap, item);
            plAfterMoves([item], `Moved to ${nextSlot}`, item.id);
          }
          return;
        }
        if (act === 'set-horizon') {
          const hVal = actBtn.getAttribute('data-horizon') || 'today';
          const baseIso = todayIso();
          const target =
            hVal === 'today'
              ? baseIso
              : hVal === 'tomorrow'
                ? shiftIsoDate(baseIso, 1)
                : hVal === 'week'
                  ? shiftIsoDate(baseIso, 3)
                  : '';
          const fromIso = itemIsoDate(item);
          plRecordUndo([item], 'Move');
          plMoveItem(item, target, '');
          if (target) plRoutineDeferred(item, fromIso, target);
          plAfterMoves([item], `Moved to ${target ? plDayWord(target) : 'Someday'}`, item.id);
          return;
        }
        if (act === 'set-del-stage') {
          const stKey = actBtn.getAttribute('data-stage') || 'assigned';
          item.delegationStatus = stKey;
          item.isDelegated = true;
          item.ownerStatusAt = Date.now();
          item.updatedAt = Date.now();
          saveLocalState();
          renderAll();
          syncAll(item).catch(() => {});
          showToast(`Stage for ${item.assigneeName || 'this plan'}: ${dlStage(item).label}`);
          return;
        }
        if (act === 'toggle-step') {
          const stepId = actBtn.getAttribute('data-step-id');
          if (Array.isArray(item.checklist)) {
            const st = item.checklist.find((s) => s.id === stepId);
            if (st) {
              st.done = !st.done;
              item.updatedAt = Date.now();
              saveLocalState();
              renderAll();
              syncAll(item).catch(() => {});
            }
          }
          return;
        }
        if (act === 'delete-step') {
          const stepId = actBtn.getAttribute('data-step-id');
          if (Array.isArray(item.checklist)) {
            item.checklist = item.checklist.filter((s) => s.id !== stepId);
            item.updatedAt = Date.now();
            saveLocalState();
            renderAll();
            syncAll(item).catch(() => {});
          }
          return;
        }
        if (act === 'add-step') {
          const container = actBtn.parentElement;
          const inp = container?.querySelector(`[data-step-input-for="${item.id}"]`);
          const txt = inp?.value?.trim() || '';
          if (txt) {
            if (!Array.isArray(item.checklist)) item.checklist = [];
            item.checklist.push({
              id: `st_${Date.now().toString(36)}_${item.checklist.length}`,
              text: txt,
              done: false
            });
            if (inp) inp.value = '';
            item.updatedAt = Date.now();
            saveLocalState();
            renderAll();
            syncAll(item).catch(() => {});
          }
          return;
        }
        if (act === 'toggle-done') {
          plToggleDone(item);
          return;
        }
        if (act === 'whatsapp') {
          if (!item.assigneeName) {
            openTeamRosterSheet({
              pickForDraft: false,
              existingTaskId: item.id,
              showAddForm: state.teamRoster.length === 0
            });
            return;
          }
          dispatchWhatsAppDelegation(item.id);
          return;
        }
        if (act === 'copy-link') {
          // Every copy goes through the share preview; a new link is saved only after the copy succeeds.
          if (!(state.dlShare && state.dlShare.id === item.id)) {
            dlOpenSharePreview(item.id);
            if (!(state.dlShare && state.dlShare.id === item.id)) return;
          }
          dlShareCopy(item.id);
          return;
        }
        if (act === 'snooze-1d' || act === 'snooze-3d') {
          plWaitLonger(item, act === 'snooze-1d' ? 1 : 3);
          return;
        }
        if (act === 'release-now') {
          item.matureAt = Date.now() - 1000;
          item.dueAt = Date.now() - 1000;
          item.horizon = 'today';
          item.updatedAt = Date.now();
          saveLocalState();
          renderAll();
          cancelCloudTimerPush(item.id).catch(() => {});
          syncAll().catch(() => {});
          showToast('Marked Ready Now');
          return;
        }
        if (act === 'move-cluster') {
          state.clusterPickerRowId = state.clusterPickerRowId === item.id ? '' : item.id;
          renderAll();
          return;
        }
        if (act === 'set-cluster') {
          const targetClusterId = actBtn.getAttribute('data-cluster') || 'work';
          const chosen = CLUSTERS.find((c) => c.id === targetClusterId) || CLUSTERS[0];
          const beforeSnap = {
            title: item.title,
            category: item.category,
            buId: item.buId,
            assigneeName: item.assigneeName,
            daySlot: item.daySlot
          };
          item.category = chosen.id;
          state.clusterPickerRowId = '';
          item.updatedAt = Date.now();
          recordRoutingCorrection(beforeSnap, item);
          saveLocalState();
          renderAll();
          syncAll().catch(() => {});
          showToast(`Moved to ${chosen.shortLabel}`);
          return;
        }
        if (act === 'delete') {
          // Deleting removes the plan from every device and cannot be undone, so it always asks first.
          plOpenSheet(
            'confirm_delete',
            'Delete this plan?',
            `
              <p class="pl-sheet-p"><strong>${esc(item.title)}</strong></p>
              <p class="pl-sheet-p">It is removed from every device and any alert for it is cancelled. This cannot be undone.</p>
              <div class="pl-sheet-foot">
                <div class="pl-foot-row">
                  <button type="button" class="pl-btn secondary" data-act="sheet-cancel">Keep plan</button>
                  <button type="button" class="pl-btn danger" data-act="confirm-delete" data-id="${esc(item.id)}">Delete plan</button>
                </div>
              </div>
            `,
            { focus: '[data-act="sheet-cancel"]' }
          );
          return;
        }
        if (act === 'confirm-delete') {
          if (!state.deletedIds.includes(id)) {
            state.deletedIds.push(id);
          }
          state.reminders = state.reminders.filter((r) => r.id !== id);
          if (state.lastBulkTriageUndo?.items?.some((s) => s.id === id)) state.lastBulkTriageUndo = null;
          closeActiveSheet({ restoreFocus: false });
          saveLocalState();
          renderAll();
          cancelCloudTimerPush(id).catch(() => {});
          syncAll().catch(() => {});
          showToast(`Deleted: ${item.title}`);
          document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
          return;
        }
      }

      // Open Task Workbench from micro-row or horizon card click (if tap was near left checkbox edge on mobile, toggle complete instead)
      const openWbRow = e.target.closest('[data-open-workbench]');
      if (openWbRow && !e.target.closest('button') && !e.target.closest('input')) {
        if (openWbRow.classList.contains('bento-micro-row') && typeof e.clientX === 'number' && e.clientX > 0) {
          const rect = openWbRow.getBoundingClientRect();
          if (e.clientX - rect.left <= 44) {
            const checkBtn = openWbRow.querySelector('[data-act="toggle-done"]');
            if (checkBtn) {
              checkBtn.click();
              return;
            }
          }
        }
        const wId = openWbRow.getAttribute('data-open-workbench');
        if (wId) {
          openTaskWorkbenchSheet(wId);
          return;
        }
      }

      // Expand / collapse ticker row
      const rowToggle = e.target.closest('[data-row-toggle]');
      if (rowToggle) {
        const rId = rowToggle.getAttribute('data-row-toggle');
        if (rId) {
          markNotificationsChecked((n) => n && n.taskId === rId);
        }
        state.expandedRowId = state.expandedRowId === rId ? '' : rId;
        if (!state.expandedRowId) {
          state.clusterPickerRowId = '';
        }
        renderAll();
        return;
      }

      // Open Bento Cluster Sheet (or on mobile when empty, toggle inline quick-add right in place)
      const tile = e.target.closest('[data-open-cluster]');
      if (tile) {
        const cId = tile.getAttribute('data-open-cluster') || '';
        const parentTile = tile.closest('.bento-tile');
        if (
          typeof window !== 'undefined' &&
          window.innerWidth <= 720 &&
          parentTile &&
          parentTile.classList.contains('is-empty-mobile')
        ) {
          state.activeInlineClusterId = state.activeInlineClusterId === cId ? '' : cId;
          renderPlanningView();
          if (state.activeInlineClusterId) {
            setTimeout(() => {
              const inp = document.querySelector(`[data-card-inline-input="${CSS.escape(cId)}"]`);
              if (inp) inp.focus({ preventScroll: true });
            }, 15);
          }
          return;
        }
        openClusterSheet(cId);
        return;
      }

      // Filter pills
      const dbu = e.target.closest('[data-del-bu]');
      if (dbu) {
        state.delegatedBuFilter = dbu.getAttribute('data-del-bu');
        renderDelegatedView();
        return;
      }
      const dst = e.target.closest('[data-del-status]');
      if (dst) {
        state.delegatedStatusFilter = dst.getAttribute('data-del-status');
        renderDelegatedView();
        return;
      }
      const bf = e.target.closest('[data-board-filter]');
      if (bf) {
        state.boardFilter = bf.getAttribute('data-board-filter');
        renderPlanningView();
        return;
      }
      const rosterBtn = e.target.closest('#btn-manage-roster');
      if (rosterBtn) {
        // One labelled menu holds roster administration and the register: the team, edit, add, register.
        if (plMenuOpener === rosterBtn) plCloseMenu(true);
        else plOpenMenu(rosterBtn, 'Roster and register', dlTeamMenuHtml());
        return;
      }

      // 100% Score tab controls
      const sh = e.target.closest('[data-set-habit]');
      if (sh) {
        const [grp, hId, val] = sh.getAttribute('data-set-habit').split(':');
        setHabitState(grp, hId, val);
        return;
      }
      const sd = e.target.closest('[data-score-date]');
      const step = e.target.closest('[data-score-step]');
      if (sd || step || e.target.closest('#btn-score-today')) {
        scSelect(sd ? sd.dataset.scoreDate : step ? shiftIsoDate(state.scoreDate, Number(step.dataset.scoreStep)) : todayIso());
        return;
      }
      if (e.target.closest('#btn-score-reset')) {
        state.dailyScores[state.scoreDate] = {
          date: state.scoreDate,
          dos: {},
          donts: {},
          updatedAt: Date.now()
        };
        saveLocalState();
        renderAll();
        syncAll().catch(() => {});
        showToast('Reset day to 50% baseline');
      }
    };

    document.getElementById('cmd-stage')?.addEventListener('click', handleTaskInteraction);
    document.getElementById('planning-head')?.addEventListener('click', handleTaskInteraction);
    document.getElementById('toast-stack')?.addEventListener('click', (e) => {
      if (!e.target.closest('[data-act]')) return;
      document.getElementById('toast-stack').innerHTML = '';
      handleTaskInteraction(e);
    });
    // Menu choices close the menu and return focus to its button before acting.
    document.getElementById('pl-popover')?.addEventListener('click', (e) => {
      const choice = e.target.closest('[role="menuitem"]');
      if (!choice || choice.disabled) return;
      plCloseMenu(true);
      handleTaskInteraction(e);
    });
    document.addEventListener('pointerdown', (e) => {
      const pop = document.getElementById('pl-popover');
      if (!pop || pop.hidden) return;
      if (pop.contains(e.target) || e.target.closest?.('[data-act="open-plan-tools"], [data-act="open-row-menu"], [data-act="sc-menu"], [data-act="open-dl-menu"], #btn-manage-roster')) return;
      plCloseMenu(false);
    });
    window.addEventListener('resize', () => plCloseMenu(false));
    // Crossing the desktop width adds or removes the context column, so Day re-renders (deferred while typing).
    window.matchMedia?.('(min-width: 1024px)')?.addEventListener?.('change', () => {
      if (state.activeTab === 'planning' || state.activeTab === 'tasks') requestBackgroundRender();
    });
    // Focus clock: one ticker updates the visible card without re-rendering; crossing the estimate re-renders
    // once so the overrun decision appears. Elapsed time never writes a record.
    setInterval(() => {
      const card = document.getElementById('pl-focus');
      if (!card || card.dataset.focusState !== 'running' || !window.PlannerFocus) return;
      const st = plFocusState();
      if (!st || st.startedAt == null) {
        requestBackgroundRender();
        return;
      }
      const ms = window.PlannerFocus.elapsed(st, Date.now(), st.id);
      card.setAttribute('data-elapsed-ms', String(Math.round(ms)));
      const v = card.querySelector('.pl-focus-clock-v');
      if (v) v.textContent = plFocusClock(ms);
      const over = ms > Number(card.dataset.estMin || 0) * 60000;
      if (String(over) !== card.dataset.over) requestBackgroundRender();
    }, 1000);
    document.addEventListener('keydown', (e) => {
      if (e.isComposing || e.ctrlKey || e.metaKey || e.altKey) return;
      const sheetOpen = document.getElementById('sheet-backdrop')?.hidden === false;
      // Escape cancels the "start another plan" guard and leaves the running plan untouched.
      if (e.key === 'Escape' && state.plFocusSwitch && !sheetOpen) {
        e.preventDefault();
        state.plFocusSwitch = null;
        renderPlanningView();
        document.querySelector('#pl-focus [data-act="focus-pause"], #pl-focus [data-act="focus-resume"]')?.focus({ preventScroll: true });
        return;
      }
      // m opens the Move picker for the focused plan row, the same picker as its Move button.
      if ((e.key === 'm' || e.key === 'M') && !sheetOpen && !isFormControlFocused()) {
        const holder = document.activeElement?.closest?.('[data-row-id]');
        const id = holder?.getAttribute('data-row-id') || '';
        const item = id && state.reminders.find((r) => r.id === id && !r.completed && !r.deleted);
        if (item && !(isHoldOrTimerRecord(item) && Number(item.matureAt || item.dueAt || 0) > Date.now())) {
          e.preventDefault();
          plOpenMoveSheet(id);
        }
        return;
      }
      // Arrow keys walk the Move picker's dates; the summary (aria-live) speaks the resulting load.
      if (['ArrowDown', 'ArrowUp'].includes(e.key) && sheetOpen && e.target?.matches?.('#sheet-dialog[data-sheet-kind="move"] [data-move-date]')) {
        const opts = [...document.querySelectorAll('#sheet-body [data-move-date]')];
        const i = opts.indexOf(e.target);
        const next = opts[(i + (e.key === 'ArrowDown' ? 1 : -1) + opts.length) % opts.length];
        if (next) {
          e.preventDefault();
          next.focus({ preventScroll: false });
          next.click();
        }
      }
    });
    // Enter in the custom minutes box fits that allowance, like its Fit button.
    document.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.isComposing || e.target?.id !== 'pl-fit-custom-min') return;
      e.preventDefault();
      document.querySelector('[data-act="fit-custom-go"]')?.click();
    });
    // Score choices are radio groups: arrow keys, Home and End move the choice like native radios.
    document.addEventListener('keydown', (e) => {
      const radio = e.target?.closest?.('.sc-seg [role="radio"]');
      if (!radio || !['ArrowLeft', 'ArrowRight', 'ArrowUp', 'ArrowDown', 'Home', 'End'].includes(e.key)) return;
      const radios = [...radio.closest('[role="radiogroup"]').querySelectorAll('[role="radio"]')];
      let i = radios.indexOf(radio);
      if (e.key === 'Home') i = 0;
      else if (e.key === 'End') i = radios.length - 1;
      else i = (i + (e.key === 'ArrowLeft' || e.key === 'ArrowUp' ? -1 : 1) + radios.length) % radios.length;
      e.preventDefault();
      radios[i].focus({ preventScroll: true });
      radios[i].click();
    });
    // Score and Prayers drawers stay open or closed across the periodic re-render.
    document.addEventListener(
      'toggle',
      (e) => {
        const d = e.target;
        if (!d || d.tagName !== 'DETAILS' || !d.hasAttribute('data-w4-drawer')) return;
        state.w4Open = state.w4Open || {};
        state.w4Open[d.getAttribute('data-w4-drawer')] = d.open;
      },
      true
    );
    document.getElementById('cmd-stage')?.addEventListener('scroll', () => plCloseMenu(false), { passive: true });
    plBindWeekDrag(document.getElementById('cmd-stage'));
    // Remember which domain cards are open so a re-render keeps the user's place.
    document.getElementById('cmd-stage')?.addEventListener(
      'toggle',
      (e) => {
        const card = e.target.closest?.('.pl-domain[data-domain]');
        if (card) {
          if (!state.plOpenDomains) state.plOpenDomains = {};
          state.plOpenDomains[card.getAttribute('data-domain')] = card.open;
          return;
        }
        const drawer = e.target.closest?.('.pl-drawer[data-drawer]');
        if (drawer && (drawer.getAttribute('data-drawer') === 'holds' || drawer.getAttribute('data-drawer') === 'someday')) {
          state.plOpenDrawer = drawer.open ? drawer.getAttribute('data-drawer') : state.plOpenDrawer === drawer.getAttribute('data-drawer') ? '' : state.plOpenDrawer;
        }
      },
      true
    );
    document.getElementById('cmd-stage')?.addEventListener('input', (e) => {
      if (e.target.id === 'pl-done-search') {
        state.plDoneQuery = e.target.value;
        renderAll();
      } else if (e.target.id === 'tk-search') {
        state.tkQuery = e.target.value;
        renderAll();
      }
    });
    document.getElementById('cmd-stage')?.addEventListener('change', (e) => {
      if (e.target.id === 'dl-bu-filter') {
        state.delegatedBuFilter = e.target.value || 'all';
        renderDelegatedView();
        document.getElementById('dl-bu-filter')?.focus({ preventScroll: true });
      }
    });
    // Task filter sheet and assign sheet live updates.
    document.getElementById('sheet-body')?.addEventListener('submit', (e) => {
      if (e.target.id !== 'tk-filter-form') return;
      e.preventDefault();
      const val = (idName) => document.getElementById(idName)?.value || '';
      state.tkFilters = { cat: val('tk-f-cat'), unit: val('tk-f-unit'), pri: val('tk-f-pri'), recur: val('tk-f-recur'), date: val('tk-f-date') };
      closeActiveSheet({ restoreFocus: false });
      renderTasksView();
      document.querySelector('#view-tasks [data-act="tk-open-filters"]')?.focus({ preventScroll: true });
    });
    document.getElementById('sheet-body')?.addEventListener('input', (e) => {
      if (e.target.closest?.('#del-studio-form')) dlAssignSummary();
      // Typing another name in Plan details lets go of the picked member and its chip.
      if (e.target.id === 'wb-assignee') dlSyncOwnerChips('wb-assignee', 'wb-assignee-id', 'data-wb-pick-person', 'data-wb-pick-id');
    });

    // Focus moves into a sheet when it opens and returns to the control that opened it.
    const sheetBackdropEl = document.getElementById('sheet-backdrop');
    let lastActivator = null;
    let lastActivatorAt = 0;
    document.addEventListener(
      'click',
      (e) => {
        const b = e.target.closest?.('button, [role="menuitem"], summary, a');
        if (b) {
          lastActivator = b;
          lastActivatorAt = Date.now();
        }
      },
      true
    );
    if (sheetBackdropEl && typeof MutationObserver === 'function') {
      // One temporary history entry per open sheet lets phone Back dismiss it.
      // Use the same URL and never put draft text or task details into history.
      let returningFromSheet = false;
      const enterSheet = () => {
        if (returningFromSheet || history.state?.plannerSheet || location.search || location.hash) return;
        try {
          history.pushState({ plannerSheet: true }, '');
        } catch {
          // Embedded browsers may restrict history. The close button and Escape still work.
        }
      };
      window.addEventListener('popstate', () => {
        if (returningFromSheet) {
          returningFromSheet = false;
          // The next sheet may have opened while the browser was traversing history.
          if (!sheetBackdropEl.hidden) enterSheet();
        } else if (!sheetBackdropEl.hidden && !history.state?.plannerSheet) {
          closeActiveSheet();
        }
      });
      new MutationObserver(() => {
        if (!sheetBackdropEl.hidden) {
          enterSheet();
          // A toast from the previous action must not sit over the sheet's buttons; Undo stays in the header chip.
          const stack = document.getElementById('toast-stack');
          if (stack) stack.innerHTML = '';
          if (!sheetFocusOpener) {
            const recent =
              lastActivator &&
              Date.now() - lastActivatorAt < 1500 &&
              !lastActivator.closest('#pl-popover, #sheet-dialog') &&
              !(lastActivator.isConnected === false && !lastActivator.getAttribute('data-act'))
                ? lastActivator
                : null;
            sheetFocusOpener = describeFocusTarget(recent || document.activeElement);
          }
          const dialog = document.getElementById('sheet-dialog');
          setTimeout(() => {
            if (sheetBackdropEl.hidden || !dialog || dialog.contains(document.activeElement)) return;
            const target =
              dialog.querySelector('#sheet-body [autofocus]') ||
              dialog.querySelector('#sheet-body input:not([type="hidden"]), #sheet-body button, #sheet-body select') ||
              document.getElementById('sheet-close-btn');
            target?.focus({ preventScroll: true });
          }, 60);
        } else {
          if (history.state?.plannerSheet && !returningFromSheet) {
            returningFromSheet = true;
            try {
              history.back();
            } catch {
              returningFromSheet = false;
            }
          }
          const suppress = sheetFocusSuppressRestore;
          const keep = sheetFocusKeepOpener;
          sheetFocusSuppressRestore = false;
          sheetFocusKeepOpener = false;
          if (keep) return;
          if (suppress) {
            sheetFocusOpener = null;
            return;
          }
          restoreSheetOpenerFocus();
        }
      }).observe(sheetBackdropEl, { attributes: true, attributeFilter: ['hidden'] });
    }
    document.getElementById('sheet-dialog')?.setAttribute('role', 'dialog');
    document.getElementById('sheet-dialog')?.setAttribute('aria-modal', 'true');
    document.getElementById('sheet-dialog')?.setAttribute('aria-labelledby', 'sheet-title-wrap');

    // Sheet-level change events for planning sheets (review, move, date picker, follow-up selection).
    document.getElementById('sheet-body')?.addEventListener('change', (e) => {
      const t = e.target;
      if (t.hasAttribute?.('data-ai-fu-id')) {
        const rid = t.getAttribute('data-ai-fu-id');
        if (rid) {
          state.aiFollowUp ||= { selected: {}, lang: 'en', draftText: '', missingEvidence: false };
          state.aiFollowUp.selected ||= {};
          if (t.checked) state.aiFollowUp.selected[rid] = true;
          else delete state.aiFollowUp.selected[rid];
          if (state.aiFollowUp.draftText) {
            state.aiFollowUp.draftText = '';
            state.aiFollowUp.missingEvidence = false;
            document.getElementById('ai-followup-result')?.remove();
          }
        }
        return;
      }
      if (t.closest?.('#del-studio-form')) dlAssignSummary();
      if (t.hasAttribute?.('data-pick-input') && state.plReview) {
        state.plReview.sel[t.getAttribute('data-pick-input')] = t.checked;
        plUpdateReviewSummary();
        return;
      }
      if (t.id === 'pl-review-dest' && state.plReview) {
        state.plReview.dest = t.value;
        plUpdateReviewSummary();
        return;
      }
      if (t.id === 'pl-review-slot' && state.plReview) {
        state.plReview.slot = t.value;
        return;
      }
      if (t.id === 'pl-move-other' && state.plMove && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) {
        state.plMove.date = t.value < todayIso() ? todayIso() : t.value;
        plUpdateMoveSummary();
        return;
      }
      if (t.id === 'pl-date-other' && /^\d{4}-\d{2}-\d{2}$/.test(t.value)) {
        state.selectedPlanDate = t.value === todayIso() ? '' : t.value;
        state.planningMode = 'day';
        closeActiveSheet({ restoreFocus: false });
        renderAll();
        document.querySelector('#planning-head [data-act="open-date-picker"]')?.focus({ preventScroll: true });
      }
    });

    // Plan detail: staged checklist edits, Enter adds a step, Cancel discards.
    document.getElementById('sheet-body')?.addEventListener('keydown', (e) => {
      if (e.key === 'Enter' && !e.isComposing && e.target.hasAttribute?.('data-wb-step-input')) {
        e.preventDefault();
        e.stopPropagation();
        addWorkbenchStep();
      }
    });
    document.getElementById('cmd-stage')?.addEventListener('submit', handleStageFormSubmit);
    document.getElementById('cmd-stage')?.addEventListener('keydown', (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const target = e.target;
      if (!target || (target.tagName || '').toUpperCase() !== 'INPUT') return;
      const stepTaskId = target.getAttribute('data-step-input-for');
      if (stepTaskId) {
        e.preventDefault();
        e.stopPropagation();
        const addBtn = target.parentElement?.querySelector(`[data-act="add-step"][data-id="${stepTaskId}"]`);
        if (addBtn) addBtn.click();
        return;
      }
      const form = target.closest('form');
      if (form) {
        e.preventDefault();
        if (typeof form.requestSubmit === 'function') {
          form.requestSubmit();
        } else {
          form.dispatchEvent(new Event('submit', { bubbles: true, cancelable: true }));
        }
      }
    });

    // Sheet interactions
    const backdrop = document.getElementById('sheet-backdrop');
    document.getElementById('sheet-close-btn')?.addEventListener('click', () => {
      closeActiveSheet();
    });
    backdrop?.addEventListener('click', (e) => {
      if (e.target === backdrop) {
        closeActiveSheet();
      }
    });

    document.getElementById('sheet-body')?.addEventListener('click', async (e) => {
      if (handlePrayerControlClick(e)) return;

      if (e.target.closest('[data-wb-cancel]')) {
        closeActiveSheet();
        return;
      }
      const wbToggle = e.target.closest('[data-wb-step-toggle]');
      if (wbToggle && state.wbDraft) {
        const sid = wbToggle.getAttribute('data-wb-step-toggle');
        const st = state.wbDraft.checklist.find((s) => s.id === sid);
        if (st) st.done = !st.done;
        refreshWorkbenchSteps(`[data-wb-step-toggle="${CSS.escape(sid)}"]`);
        return;
      }
      const wbDel = e.target.closest('[data-wb-step-del]');
      if (wbDel && state.wbDraft) {
        const sid = wbDel.getAttribute('data-wb-step-del');
        state.wbDraft.checklist = state.wbDraft.checklist.filter((s) => s.id !== sid);
        refreshWorkbenchSteps('#wb-step-input');
        return;
      }
      if (e.target.closest('[data-wb-step-add]')) {
        addWorkbenchStep();
        return;
      }

      if (e.target.closest('#btn-notif-mark-all-read')) {
        markAllNotificationsChecked();
        openNotificationCenterSheet(true);
        showToast('✓ All notifications marked as checked');
        return;
      }
      if (e.target.closest('#btn-notif-clear-history')) {
        clearNotificationHistory();
        openNotificationCenterSheet(true);
        showToast('Cleared notification history');
        return;
      }
      const checkOneBtn = e.target.closest('[data-notif-check-one]');
      if (checkOneBtn) {
        e.stopPropagation();
        const nId = checkOneBtn.getAttribute('data-notif-check-one');
        if (nId) {
          markNotificationsChecked((n) => n && (n.id === nId || n.tag === nId));
          openNotificationCenterSheet(true);
        }
        return;
      }
      const openNotifEl = e.target.closest('[data-notif-open]');
      if (openNotifEl) {
        const nId = openNotifEl.getAttribute('data-notif-open');
        const found = (state.notifications || []).find((n) => n && (n.id === nId || n.tag === nId));
        if (found) {
          markNotificationsChecked((n) => n && (n.id === found.id || n.tag === found.tag));
          state.sheetOpenedWithUnreadIds = [];
          closeActiveSheet();
          applyCommandNotificationNav(found);
        }
        return;
      }

      if (e.target.closest('#btn-notif-enable-device')) {
        await subscribeCurrentBrowserPush();
        openNotificationCenterSheet(true);
        return;
      }
      if (e.target.closest('#btn-notif-rearm-all')) {
        showToast('⚡ Re-arming all Prayer, Task & Timer cloud pushes…');
        await syncAll();
        const pCnt = await scheduleUpcomingPrayerCloudPushes(null, true);
        const tCnt = await scheduleAllActiveTaskCloudPushes(null, true);
        showToast(`✅ Armed ${pCnt} prayer slots & ${tCnt} task/timer alarms in Cloud Relay!`);
        openNotificationCenterSheet(true);
        return;
      }
      if (e.target.closest('[data-open-evening-close]')) {
        openEveningCloseSheet(e.target.closest('[data-review-day]')?.dataset.reviewDay || ecPrimaryDay());
        return;
      }
      const ecModeBtn = e.target.closest('[data-ec-mode]');
      if (ecModeBtn) {
        const mode = ecModeBtn.getAttribute('data-ec-mode') === 'fixed' ? 'fixed' : 'maghrib';
        state.notifPrefs = normalizeNotifPrefs({
          ...state.notifPrefs,
          eveningMode: mode,
          updatedAt: Date.now()
        });
        saveLocalState();
        renderEveningCloseSheetBody();
        syncAll().catch(() => {});
        return;
      }
      const ecHabitBtn = e.target.closest('[data-ec-habit]');
      if (ecHabitBtn) {
        const parts = String(ecHabitBtn.getAttribute('data-ec-habit') || '').split(':');
        if (parts.length === 3) {
          // Saved on the day this close is for: after midnight a resumed close still scores the evening before.
          setHabitState(parts[0], parts[1], parts[2], state.openSheetKind === 'evening_close' ? ecDay() : todayIso());
          if (state.openSheetKind === 'evening_close') {
            renderEveningCloseSheetBody();
          }
        }
        return;
      }
      const ecPinBtn = e.target.closest('[data-ec-pin-tmrw]');
      if (ecPinBtn) {
        ecTogglePin(ecPinBtn.getAttribute('data-ec-pin-tmrw') || '');
        return;
      }
      const ecWeekBtn = e.target.closest('[data-ec-defer-week]');
      if (ecWeekBtn) {
        ecToggleWeek(ecWeekBtn.getAttribute('data-ec-defer-week') || '');
        return;
      }
      if (e.target.closest('[data-ec-complete]')) {
        ecCommit();
        return;
      }
      if (e.target.closest('[data-ec-open-score]')) {
        const reviewedDay = ecDay();
        closeActiveSheet();
        state.activeTab = 'score';
        state.scoreDate = reviewedDay;
        renderAll();
        return;
      }

      const nToggle = e.target.closest('[data-notif-toggle]');
      if (nToggle) {
        const ch = nToggle.getAttribute('data-notif-toggle');
        if (ch === 'prayers') {
          const nextP = !(state.notifPrefs.prayers !== false && state.prayerConfig.enabled !== false);
          state.notifPrefs.prayers = nextP;
          state.notifPrefs.updatedAt = Date.now();
          updatePrayerConfig({ enabled: nextP });
        } else if (ch && ch in state.notifPrefs) {
          state.notifPrefs[ch] = !state.notifPrefs[ch];
          state.notifPrefs.updatedAt = Date.now();
          if (ch === 'chime') {
            state.prayerConfig.chime = state.notifPrefs.chime;
            if (state.notifPrefs.chime) playTaskChime();
          }
          saveLocalState();
          syncAll().catch(() => {});
        }
        openNotificationCenterSheet(true);
        return;
      }
      const nTest = e.target.closest('[data-notif-test]');
      if (nTest) {
        const ch = nTest.getAttribute('data-notif-test') || 'prayers';
        await sendChannelTestPush(ch);
        if (state.openSheetKind === 'notifications' && !backdrop?.hidden) {
          openNotificationCenterSheet(true);
        }
        return;
      }

      const textActBtn = e.target.closest('[data-text-act]');
      if (textActBtn) {
        const tAct = textActBtn.getAttribute('data-text-act') || '';
        if (tAct === 'mint-token') {
          await mintNewIngestToken();
          return;
        }
        if (tAct === 'copy-token' && state.mintedIngestToken) {
          try {
            navigator.clipboard?.writeText(state.mintedIngestToken)?.catch?.(() => {});
          } catch {}
          showToast('Copied scoped Text-to-Plan token');
          return;
        }
        if (tAct === 'revoke-token') {
          const tokId = textActBtn.getAttribute('data-token-id') || '';
          await revokeIngestTokenById(tokId);
          return;
        }
        if (tAct === 'import-audio-file') {
          closeActiveSheet();
          document.getElementById('capture-audio-file')?.click();
          return;
        }
        if (tAct === 'import-image-file') {
          closeActiveSheet();
          document.getElementById('capture-image-file')?.click();
          return;
        }
        if (tAct === 'toggle-shortcut-drawer') {
          state.textShortcutDrawerOpen = !state.textShortcutDrawerOpen;
          renderTextAutomationSheetBody();
          return;
        }
        if (tAct === 'close-shortcut-drawer') {
          state.textShortcutDrawerOpen = false;
          renderTextAutomationSheetBody();
          return;
        }
      }

      const quickAdd = e.target.closest('#sheet-quick-add');
      if (quickAdd) {
        const cId = quickAdd.getAttribute('data-cluster');
        const qInp = document.getElementById('sheet-quick-input');
        if (qInp && qInp.value.trim()) {
          state.draft.text = qInp.value.trim();
          state.draft.clusterOverride = cId;
          qInp.value = '';
          await addTaskFromDraft(false);
        }
        return;
      }
      const sheetWaitChip = e.target.closest('[data-sheet-wait-chip]');
      if (sheetWaitChip) {
        state.draft.waitChoice = sheetWaitChip.getAttribute('data-sheet-wait-chip') || 'auto';
        renderLiveAdvisorDrawer();
        openTeamRosterSheet(state.rosterSheetOpts);
        return;
      }

      if (e.target.closest('#btn-toggle-roster-add')) {
        const cur = state.rosterSheetOpts || {};
        openTeamRosterSheet({
          ...cur,
          showAddForm: !cur.showAddForm,
          editMemberId: ''
        });
        return;
      }

      if (e.target.closest('#btn-cancel-roster-form')) {
        const cur = state.rosterSheetOpts || {};
        openTeamRosterSheet({
          ...cur,
          showAddForm: false,
          editMemberId: ''
        });
        return;
      }

      if (e.target.closest('#btn-toggle-roster-manage')) {
        const cur = state.rosterSheetOpts || {};
        openTeamRosterSheet({
          ...cur,
          manageMode: !cur.manageMode,
          editMemberId: ''
        });
        return;
      }

      const rosterSubmitBtn = e.target.closest('[data-roster-submit]');
      if (rosterSubmitBtn) {
        state.rosterSheetOpts.submitAction =
          rosterSubmitBtn.getAttribute('data-roster-submit') || 'assign';
      }

      const editM = e.target.closest('[data-edit-member]');
      if (editM) {
        const mId = editM.getAttribute('data-edit-member');
        openTeamRosterSheet({
          ...(state.rosterSheetOpts || {}),
          showAddForm: true,
          editMemberId: mId
        });
        return;
      }

      const waM = e.target.closest('[data-wa-member]');
      if (waM) {
        const mId = waM.getAttribute('data-wa-member');
        const mem = state.teamRoster.find((m) => m.id === mId);
        if (mem) {
          const exId = state.rosterSheetOpts?.existingTaskId;
          if (exId) {
            assignExistingTaskToMember(exId, mem, true);
            return;
          }
          selectDraftAssignee(mem);
        }
        return;
      }

      const pickM = e.target.closest('[data-pick-member]');
      if (pickM) {
        const mId = pickM.getAttribute('data-pick-member');
        const mem = state.teamRoster.find((m) => m.id === mId);
        if (mem) {
          const exId = state.rosterSheetOpts?.existingTaskId;
          if (exId) {
            assignExistingTaskToMember(exId, mem, false);
            return;
          }
          selectDraftAssignee(mem);
        }
        return;
      }
      const delM = e.target.closest('[data-del-member]');
      if (delM) {
        const mId = delM.getAttribute('data-del-member');
        if (mId && !state.deletedIds.includes(mId)) {
          state.deletedIds.push(mId);
        }
        state.teamRoster = state.teamRoster.filter((m) => m.id !== mId);
        saveLocalState();
        openTeamRosterSheet({
          ...(state.rosterSheetOpts || {}),
          editMemberId: ''
        });
        syncAll().catch(() => {});
        showToast('Removed from team roster');
        return;
      }
      if (
        e.target.closest('[data-wb-open-time]') ||
        e.target.closest('[data-wb-preset-time]') ||
        e.target.closest('[data-wb-clear-time]')
      ) {
        const box = document.getElementById('wb-time-container');
        if (box) {
          if (e.target.closest('[data-wb-clear-time]')) {
            box.innerHTML = `
              <div class="np-time-toggle-row">
                <button type="button" class="np-time-chip" data-wb-open-time="1">Add alert time</button>
                <button type="button" class="np-time-chip preset" data-wb-preset-time="09:00">09:00</button>
                <button type="button" class="np-time-chip preset" data-wb-preset-time="13:00">13:00</button>
                <button type="button" class="np-time-chip preset" data-wb-preset-time="18:00">18:00</button>
              </div>
            `;
          } else {
            const presetVal = e.target.closest('[data-wb-preset-time]')?.getAttribute('data-wb-preset-time') || '09:00';
            box.innerHTML = `
              <div class="np-time-active-row">
                <input type="time" id="wb-plan-time" class="np-input" value="${esc(presetVal)}">
                <button type="button" class="np-btn-secondary" data-wb-clear-time="1">No alert</button>
              </div>
            `;
          }
        }
        return;
      }

      handleTaskInteraction(e);
    });

    document.getElementById('sheet-body')?.addEventListener('change', (e) => {
      const sel = e.target?.closest?.('#ec-evening-hour-sel');
      if (!sel) return;
      const hr = Math.max(17, Math.min(23, Math.round(Number(sel.value || 21))));
      state.notifPrefs = normalizeNotifPrefs({
        ...state.notifPrefs,
        eveningMode: 'fixed',
        eveningHour: hr,
        updatedAt: Date.now()
      });
      saveLocalState();
      renderEveningCloseSheetBody();
      syncAll().catch(() => {});
    });

    // Dedicated New Plan Composer interactions inside #sheet-body
    document.getElementById('sheet-body')?.addEventListener('click', (e) => {
      if (state.openSheetKind !== 'new_plan' || !state.newPlanForm) return;
      if (e.target.closest('[data-np-cancel]')) {
        closeActiveSheet();
        return;
      }
      if (e.target.closest('[data-np-open-time]')) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.showTimePicker = true;
        if (!state.newPlanForm.planTime) state.newPlanForm.planTime = '09:00';
        renderNewPlanSheetBody('#np-plan-time');
        return;
      }
      const presetTimeBtn = e.target.closest('[data-np-preset-time]');
      if (presetTimeBtn) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.planTime = presetTimeBtn.getAttribute('data-np-preset-time') || '09:00';
        state.newPlanForm.showTimePicker = true;
        renderNewPlanSheetBody();
        return;
      }
      if (e.target.closest('[data-np-clear-time]')) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.planTime = '';
        state.newPlanForm.showTimePicker = false;
        renderNewPlanSheetBody();
        return;
      }
      if (e.target.closest('[data-np-toggle-more]')) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.showMoreDetails = !state.newPlanForm.showMoreDetails;
        renderNewPlanSheetBody();
        return;
      }
      const whenBtn = e.target.closest('[data-np-when]');
      if (whenBtn) {
        syncNewPlanDomFieldsToState();
        const wm = whenBtn.getAttribute('data-np-when') || 'today';
        const baseIso = todayIso();
        state.newPlanForm.whenMode = wm;
        if (wm === 'today') state.newPlanForm.planDate = baseIso;
        else if (wm === 'tomorrow') state.newPlanForm.planDate = shiftIsoDate(baseIso, 1);
        else if (wm === 'week') state.newPlanForm.planDate = shiftIsoDate(baseIso, 3);
        else if (wm === 'date' && !state.newPlanForm.planDate) state.newPlanForm.planDate = baseIso;
        else if (wm === 'backlog') state.newPlanForm.planDate = '';
        renderNewPlanSheetBody(wm === 'date' ? '#np-plan-date' : '');
        return;
      }
      const holdBtn = e.target.closest('[data-np-hold]');
      if (holdBtn) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.holdChoice = holdBtn.getAttribute('data-np-hold') || '1d';
        renderNewPlanSheetBody();
        return;
      }
      const catBtn = e.target.closest('[data-np-cat]');
      if (catBtn) {
        syncNewPlanDomFieldsToState();
        state.newPlanForm.clusterId = catBtn.getAttribute('data-np-cat') || 'work';
        state.newPlanForm.manualCluster = true;
        document.querySelectorAll('[data-np-cat]').forEach((b) => {
          b.classList.toggle('active', b.getAttribute('data-np-cat') === state.newPlanForm.clusterId);
        });
        const hintEl = document.getElementById('np-cat-hint');
        if (hintEl) hintEl.textContent = 'Selected';
        return;
      }
      const pickPersonBtn = e.target.closest('[data-np-pick-person]');
      if (pickPersonBtn) {
        syncNewPlanDomFieldsToState();
        const pName = pickPersonBtn.getAttribute('data-np-pick-person') || '';
        const pBu = pickPersonBtn.getAttribute('data-np-pick-bu') || '';
        state.newPlanForm.assigneeName = state.newPlanForm.assigneeName === pName ? '' : pName;
        if (state.newPlanForm.assigneeName && pBu) state.newPlanForm.buId = pBu;
        if (state.newPlanForm.assigneeName && !state.newPlanForm.manualCluster) {
          state.newPlanForm.clusterId = 'people';
        }
        renderNewPlanSheetBody();
        return;
      }
      if (e.target.closest('#btn-np-add-step')) {
        syncNewPlanDomFieldsToState();
        const stepTxt = String(state.newPlanForm.pendingStep || '').trim();
        if (stepTxt) {
          state.newPlanForm.checklist.push({
            id: `st_${Date.now().toString(36)}_${state.newPlanForm.checklist.length}`,
            text: stepTxt,
            done: false
          });
          state.newPlanForm.pendingStep = '';
          renderNewPlanSheetBody('#np-step-input');
        } else {
          document.getElementById('np-step-input')?.focus();
        }
        return;
      }
      const delStepBtn = e.target.closest('[data-np-del-step]');
      if (delStepBtn) {
        syncNewPlanDomFieldsToState();
        const idx = Number(delStepBtn.getAttribute('data-np-del-step'));
        if (Number.isInteger(idx) && idx >= 0) {
          state.newPlanForm.checklist.splice(idx, 1);
          renderNewPlanSheetBody('#np-step-input');
        }
      }
    });

    document.getElementById('sheet-body')?.addEventListener('submit', async (e) => {
      if (e.target.id === 'new-plan-form') {
        e.preventDefault();
        const subMode = e.submitter?.getAttribute?.('data-np-submit') || 'save';
        await submitNewPlanForm(subMode);
        return;
      }
      // Prevent native submission before any await so the page never navigates.
      if (e.target.id === 'roster-add-form') e.preventDefault();
      if (await handleStageFormSubmit(e)) return;
      if (e.target.id === 'roster-add-form') {
        e.preventDefault();
        const name = document.getElementById('roster-name')?.value?.trim();
        const role = document.getElementById('roster-role')?.value?.trim() || '';
        const bu = document.getElementById('roster-bu')?.value || 'holding';
        const phone = document.getElementById('roster-phone')?.value?.trim() || '';
        if (!name) return;

        const opts = state.rosterSheetOpts || {};
        const subAct = e.submitter?.getAttribute?.('data-roster-submit') || opts.submitAction || 'assign';
        let savedMember = null;

        if (opts.editMemberId) {
          const idx = state.teamRoster.findIndex((m) => m.id === opts.editMemberId);
          if (idx >= 0) {
            state.teamRoster[idx] = {
              ...state.teamRoster[idx],
              name,
              role,
              bu,
              phone
            };
            savedMember = state.teamRoster[idx];
          }
        }
        if (!savedMember) {
          savedMember = {
            id: `tm_${Date.now().toString(36)}`,
            name,
            role,
            bu,
            phone
          };
          state.teamRoster.push(savedMember);
        }

        saveLocalState();
        renderAll();
        syncAll().catch(() => {});

        if (opts.existingTaskId && (subAct === 'assign' || subAct === 'whatsapp')) {
          assignExistingTaskToMember(opts.existingTaskId, savedMember, subAct === 'whatsapp');
          return;
        }

        if (opts.pickForDraft && (subAct === 'assign' || subAct === 'whatsapp')) {
          selectDraftAssignee(savedMember);
          return;
        }

        openTeamRosterSheet({
          ...opts,
          showAddForm: false,
          editMemberId: ''
        });
        showToast(opts.editMemberId ? `Updated 👤 ${name}` : `Added 👤 ${name} to Team Roster`);
      }
    });

    document.getElementById('sheet-body')?.addEventListener('input', (e) => {
      if (e.target.id === 'delegate-sheet-task-input') {
        state.draft.text = e.target.value;
        return;
      }
      if (state.openSheetKind === 'new_plan' && state.newPlanForm) {
        if (e.target.id === 'np-title') {
          state.newPlanForm.title = e.target.value;
          if (!state.newPlanForm.manualCluster) {
            const autoC = detectCluster(state.newPlanForm.title, '').id;
            state.newPlanForm.clusterId = autoC;
            document.querySelectorAll('[data-np-cat]').forEach((b) => {
              b.classList.toggle('active', b.getAttribute('data-np-cat') === autoC);
            });
          }
          const ctx = extractSmartContext(state.newPlanForm.title);
          if (ctx.assigneeName) {
            const asgEl = document.getElementById('np-assignee');
            if (asgEl && !asgEl.value) {
              asgEl.value = ctx.assigneeName;
              state.newPlanForm.assigneeName = ctx.assigneeName;
              const waBtn = document.getElementById('btn-np-submit-wa');
              const addAnotherBtn = document.getElementById('btn-np-add-another');
              const saveBtn = document.getElementById('btn-np-submit-save');
              if (waBtn) waBtn.style.display = '';
              if (addAnotherBtn) addAnotherBtn.style.display = 'none';
              if (saveBtn) saveBtn.textContent = 'Assign';
            }
          }
          return;
        }
        if (e.target.id === 'np-assignee') {
          state.newPlanForm.assigneeName = e.target.value;
          const hasAsg = Boolean(e.target.value.trim());
          const waBtn = document.getElementById('btn-np-submit-wa');
          const addAnotherBtn = document.getElementById('btn-np-add-another');
          const saveBtn = document.getElementById('btn-np-submit-save');
          if (waBtn) waBtn.style.display = hasAsg ? '' : 'none';
          if (addAnotherBtn) addAnotherBtn.style.display = hasAsg ? 'none' : '';
          if (saveBtn) saveBtn.textContent = hasAsg ? 'Assign' : 'Add Plan';
          return;
        }
        if (e.target.id === 'np-plan-date') {
          const val = e.target.value;
          state.newPlanForm.planDate = val;
          const baseIso = todayIso();
          const tomIso = shiftIsoDate(baseIso, 1);
          const nextMode = val === baseIso ? 'today' : val === tomIso ? 'tomorrow' : 'date';
          state.newPlanForm.whenMode = nextMode;
          document.querySelectorAll('[data-np-when]').forEach((b) => {
            b.classList.toggle('active', b.getAttribute('data-np-when') === nextMode);
          });
          const sumEl = document.getElementById('np-when-summary');
          if (sumEl && val) sumEl.textContent = formatIsoFriendly(val, true);
          return;
        }
        syncNewPlanDomFieldsToState();
      }
    });

    document.getElementById('sheet-body')?.addEventListener('keydown', async (e) => {
      if (e.key !== 'Enter' || e.shiftKey || e.isComposing) return;
      const target = e.target;
      if (!target || (target.tagName || '').toUpperCase() !== 'INPUT') return;

      if (target.id === 'np-step-input') {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('btn-np-add-step')?.click();
        return;
      }

      if (target.id === 'sheet-quick-input') {
        e.preventDefault();
        e.stopPropagation();
        document.getElementById('sheet-quick-add')?.click();
        return;
      }

      if (target.id === 'delegate-sheet-task-input') {
        e.preventDefault();
        e.stopPropagation();
        state.draft.text = target.value;
        if (state.draft.text.trim() && state.draft.assigneeName) {
          if (backdrop) backdrop.hidden = true;
          await addTaskFromDraft(false);
        } else if (state.draft.text.trim() && state.teamRoster.length === 1) {
          const mem = state.teamRoster[0];
          state.draft.assigneeId = mem.id;
          state.draft.assigneeName = mem.name;
          state.draft.assigneeBu = mem.bu;
          if (backdrop) backdrop.hidden = true;
          await addTaskFromDraft(false);
        } else {
          showToast('Tap a team member below to assign this task');
        }
        return;
      }

      const stepTaskId = target.getAttribute('data-step-input-for');
      if (stepTaskId) {
        e.preventDefault();
        e.stopPropagation();
        const addBtn = target.parentElement?.querySelector(`[data-act="add-step"][data-id="${stepTaskId}"]`);
        if (addBtn) addBtn.click();
      }
    });
  }

  function isStandalone() {
    return Boolean(
      (window.navigator && window.navigator.standalone) ||
        (window.matchMedia && window.matchMedia('(display-mode: standalone)').matches)
    );
  }

  function isFormControlFocused() {
    const el = document.activeElement;
    if (!el) return false;
    const tag = (el.tagName || '').toUpperCase();
    return tag === 'INPUT' || tag === 'TEXTAREA' || tag === 'SELECT';
  }

  const CMD_NAV_CACHE = 'theo-cmd-nav-handoff-v1';
  const CMD_PENDING_NAV_URL = './__theo_cmd_pending_nav.json';

  let initialSyncComplete = false;
  function applyCommandNotificationNav(raw) {
    const data = raw && typeof raw.data === 'object' ? raw.data : raw;
    if (!data || typeof data !== 'object') return false;
    if (plOwnerBlocked || !isStoreKeyShape(CLOUD_KEY)) return false;
    const checkedTag = String(raw?.checkedTag || data.checkedTag || data.tag || data.id || '').trim();
    const taskSig = String(data.taskId || '');
    // The worker both posts the route and stores it for a cold start: one tap opens once.
    if (taskSig && !plNavOnce(`task|${taskSig}`)) return true;
    if (!taskSig && !plNavOnce(`${data.tab || ''}|${taskSig}|${checkedTag}|${data.openPrayer ? 1 : 0}|${data.openEveningClose ? 1 : 0}`)) return true;
    const shouldOpenEveningClose = Boolean(
      data.openEveningClose || checkedTag.startsWith('cmd-evening-')
    );
    if (shouldOpenEveningClose) {
      state.activeTab = 'score';
      state.scoreDate = todayIso();
      markNotificationsChecked(
        (n) => n && (n.openEveningClose || String(n.tag || '').startsWith('cmd-evening-') || (checkedTag && (n.tag === checkedTag || n.id === checkedTag)))
      );
    } else if (data.openPrayer || data.tab === 'prayers' || data.tab === 'prayer') {
      state.activeTab = 'prayers';
      markNotificationsChecked((n) => n && (n.openPrayer || n.tab === 'prayers' || (checkedTag && (n.tag === checkedTag || n.id === checkedTag))));
    } else if (data.tab) {
      state.activeTab = normalizeCommandTab(data.tab);
    } else if (data.taskId) {
      state.activeTab = 'tasks';
    }
    if (data.taskId) {
      state.expandedRowId = String(data.taskId);
      markNotificationsChecked((n) => n && (n.taskId === String(data.taskId) || (checkedTag && (n.tag === checkedTag || n.id === checkedTag))));
    } else if (checkedTag) {
      markNotificationsChecked((n) => n && (n.tag === checkedTag || n.id === checkedTag));
    }
    let pendingRemoteTaskId = '';
    if (data.taskId && !shouldOpenEveningClose) {
      // The exact plan opens, or if still awaiting initial sync, waits for the relay read before declaring missing.
      if (!document.getElementById('sheet-backdrop')?.hidden) closeActiveSheet({ restoreFocus: false });
      const tid = String(data.taskId);
      if (!initialSyncComplete && navigator.onLine !== false && hasPairedStoreKey() && !state.reminders.some((x) => x.id === tid)) {
        pendingRemoteTaskId = tid;
        state.activeTab = 'tasks';
        renderAll();
      } else {
        plNavToTask(tid);
      }
    } else {
      renderAll();
    }
    if (shouldOpenEveningClose) {
      openEveningCloseSheet();
    }
    syncAll()
      .then(() => {
        if (pendingRemoteTaskId) plNavToTask(pendingRemoteTaskId);
      })
      .catch(() => {
        if (pendingRemoteTaskId) plNavToTask(pendingRemoteTaskId);
      });
    return true;
  }

  // One reader at a time: concurrent wake-ups (start, focus, return) never apply the same stored route twice.
  let pendingNavRead = null;
  function consumePendingCommandNav() {
    if (pendingNavRead) return pendingNavRead;
    const ownerEp = plOwnerEpoch;
    pendingNavRead = (async () => {
      try {
        if ('caches' in window) {
          const cache = await caches.open(CMD_NAV_CACHE);
          const res = await cache.match(CMD_PENDING_NAV_URL);
          if (res) {
            await cache.delete(CMD_PENDING_NAV_URL);
            const pending = await res.json().catch(() => null);
            if (ownerEp !== plOwnerEpoch) return false;
            if (pending && Date.now() - Number(pending.ts || 0) < 10 * 60 * 1000) {
              return applyCommandNotificationNav(pending);
            }
          }
        }
      } catch {}
      return false;
    })().finally(() => {
      pendingNavRead = null;
    });
    return pendingNavRead;
  }

  async function init() {
    const migRes = parsePlannerHashMigrationSync();
    if (isStandalone()) {
      document.documentElement.classList.add('ios-standalone');
    }

    if ('serviceWorker' in navigator && location.protocol.startsWith('http')) {
      let refreshingSw = false;
      const hadController = Boolean(navigator.serviceWorker.controller);
      // A new app version takes over once. The reload waits while something is open or being typed (a sheet,
      // a form field), so no unsaved detail edit is lost; it happens when the app is hidden or idle again.
      // In-memory work a reload would lose: an open proposal, a focus review, a breakdown or scan preview, a
      // recording or transcription in progress, or a review of changes.
      const busyInMemory = () =>
        Boolean(
          state.plFit ||
            state.plFocusReview ||
            state.voiceRecording ||
            state.voiceTranscribing ||
            state.imageScanning ||
            state.aiDecomposeBusy ||
            (state.draft && ((state.draft.decomposedItems && state.draft.decomposedItems.length) || state.draft.scanMeta))
        );
      const reloadForNewVersion = () => {
        if (refreshingSw) return;
        if (
          isFormControlFocused() ||
          busyInMemory() ||
          (state.openSheetKind && !document.getElementById('sheet-backdrop')?.hidden)
        ) {
          plDeferredReload = true;
          return;
        }
        refreshingSw = true;
        location.reload();
      };
      navigator.serviceWorker.addEventListener('controllerchange', () => {
        if (!hadController) return;
        reloadForNewVersion();
      });
      document.addEventListener('visibilitychange', () => {
        if (plDeferredReload && document.visibilityState === 'hidden') reloadForNewVersion();
      });
      navigator.serviceWorker.addEventListener('message', (e) => {
        if (!e.data) return;
        if (e.data.type === 'theo-command-nav') {
          applyCommandNotificationNav(e.data);
        } else if (e.data.type === 'theo-command-push') {
          const item = e.data.item || e.data.payload;
          if (item) {
            recordNotificationItem(item, { checked: false });
            if (
              state.openSheetKind === 'notifications' &&
              !document.getElementById('sheet-backdrop')?.hidden
            ) {
              openNotificationCenterSheet(true);
            }
          }
        }
      });
      navigator.serviceWorker
        .register('./sw.js?v=46.1.3', { updateViaCache: 'none' })
        .then(async (reg) => {
          reg.update().catch(() => {});
          if (reg.waiting) reg.waiting.postMessage({ type: 'SKIP_WAITING' });
          reg.addEventListener('updatefound', () => {
            const nw = reg.installing;
            if (!nw) return;
            nw.addEventListener('statechange', () => {
              if (nw.state === 'installed' && navigator.serviceWorker.controller) {
                nw.postMessage({ type: 'SKIP_WAITING' });
              }
            });
          });
          try {
            // Only this owner's own subscription is adopted. One left by an earlier sign-in (or whose unsubscribe
            // failed) is never re-armed: it is retired instead, and alerts need a fresh, explicit enable.
            const existingSub = await reg.pushManager.getSubscription();
            if (existingSub && !plOwnerBlocked) {
              const json = existingSub.toJSON();
              if (plPushSubIsMine(json.endpoint)) {
                localStorage.setItem(PUSH_REG_KEY, JSON.stringify(json));
                if (!plPushOwnerRecord()) {
                  localStorage.setItem(PUSH_OWNER_KEY, JSON.stringify({ tag: plFitOwnerTag(), endpoint: json.endpoint }));
                }
              } else {
                const saved = normalizePushSubEntry(getSavedPushSub());
                if (saved && saved.endpoint === json.endpoint) localStorage.removeItem(PUSH_REG_KEY);
                existingSub.unsubscribe().catch(() => {});
                plResetDelivery(true).catch(() => {});
              }
              updatePushHudState();
            }
          } catch {}
          await syncNotificationsWithSwCache();
          consumePendingCommandNav();
        })
        .catch(() => {});
    }

    const params = new URLSearchParams(window.location.search);
    const taskId = params.get('task');
    const token = params.get('token');
    if (taskId && token) {
      updatePairBannerState();
      await bootStaffPortalMode(taskId, token);
      return;
    }

    const launchAuthCode = consumePlannerAuthLaunchCode(false);
    // If #migrate= brings an owner key onto an unpaired device, stash any unpaired live storage and restore that
    // owner's vault BEFORE reading or merging, so unpaired data never leaks into the migrated account.
    let preSwitchedForMigrate = false;
    if (migRes && migRes.ok && migRes.payload && migRes.payload.kv) {
      let existingPairKey = '';
      try {
        existingPairKey = localStorage.getItem(PAIR_STORE_KEY) || '';
      } catch {}
      const incomingMigKey = migRes.payload.kv[PAIR_STORE_KEY];
      if (!isStoreKeyShape(existingPairKey) && typeof incomingMigKey === 'string' && isStoreKeyShape(incomingMigKey)) {
        let keySaved = false;
        try {
          localStorage.setItem(PAIR_STORE_KEY, incomingMigKey);
          keySaved = true;
        } catch {}
        if (!keySaved || !plEnsureLiveOwner(plOwnerTagFor(incomingMigKey)).ok) {
          if (keySaved) {
            try {
              localStorage.removeItem(PAIR_STORE_KEY);
            } catch {}
          }
          plBlockOwner();
        } else {
          CLOUD_KEY = incomingMigKey;
          plResetOwnerMemory();
          plOwnerBlocked = false;
          preSwitchedForMigrate = true;
        }
      }
    }
    // Live storage belongs to this sign-in before anything is read. If it cannot be made so safely, nothing
    // private is read, shown, saved or synced (the previous owner's data stays as it is).
    if (!plOwnerBlocked && (preSwitchedForMigrate || plEnsureLiveOwner().ok)) {
      loadLocalState();
      plJournalLoad();
      plActivityLoad();
    } else if (!plOwnerBlocked) {
      plBlockOwner();
    }
    plNoteOpenDay();
    if (migRes && !plOwnerBlocked) {
      const applyRes = migRes.ok ? applyPlannerHashMigration(migRes) : migRes;
      if (applyRes.ok) {
        if (preSwitchedForMigrate && !applyRes.importedKeys?.includes(PAIR_STORE_KEY)) {
          const meta = getPlannerMigrationMeta();
          if (meta) savePlannerMigrationMeta({ ...meta, importedCount: Number(meta.importedCount || 0) + 1 });
        }
        if (plJournal) plJournalRecord();
      } else {
        showToast(
          applyRes.reason === 'key-mismatch'
            ? 'Migration skipped: this device is already paired with another key.'
            : `Migration link could not be imported (${applyRes.reason}). Re-open Planner on GitHub Pages and tap Move Now.`
        );
      }
    }
    updatePairBannerState();
    if (launchAuthCode && !isStoreKeyShape(CLOUD_KEY)) {
      const gateInp = document.getElementById('planner-gate-code-input');
      if (gateInp) gateInp.value = launchAuthCode;
      const paired = await claimPlannerPairCode(launchAuthCode);
      if (paired) {
        if (gateInp) gateInp.value = '';
        updatePairBannerState();
      }
    }
    window.addEventListener('hashchange', () => {
      consumePlannerAuthLaunchCode(true);
    });
    seedUncheckedDueNotifications();

    const initTab = params.get('tab');
    const closeParam = params.get('close');
    const navTaskId = params.get('taskId') || params.get('rem');
    const prayerParam = params.get('prayer');
    const ingestParam = params.get('ingest') || params.get('text') || '';
    const shareTitle = params.get('share_title') || '';
    const shareUrl = params.get('share_url') || '';
    const pendingIngestText = [shareTitle, ingestParam, shareUrl]
      .map((x) => String(x || '').trim())
      .filter(Boolean)
      .join(' ')
      .slice(0, 1500);
    // Shared text (the share target's private fragment) and old ?ingest/?text/?share_* links open a private,
    // editable draft. Nothing is saved, synced or uploaded until the owner adds it.
    const captureParam = params.get('capture') === '1';
    const sharedFragment = plReadShareFragment();
    const sharedText = plOwnerBlocked || !isStoreKeyShape(CLOUD_KEY) ? '' : sharedFragment || pendingIngestText;
    // Signed out (or a blocked sign-in change): the shared text is not kept anywhere, since no owner can be
    // proven for it. Say so instead of dropping it silently.
    const sharedDropped = !sharedText && Boolean(sharedFragment || pendingIngestText);

    if (prayerParam === '1') {
      state.activeTab = 'prayers';
      markNotificationsChecked((n) => n && (n.openPrayer || n.tab === 'prayers'));
    } else if (closeParam === '1') {
      state.activeTab = 'score';
      state.scoreDate = todayIso();
      markNotificationsChecked(
        (n) => n && (n.openEveningClose || String(n.tag || '').startsWith('cmd-evening-'))
      );
    } else if (sharedText || pendingIngestText || captureParam) {
      state.activeTab = 'planning';
    } else if (initTab) {
      state.activeTab = normalizeCommandTab(initTab);
    } else if (navTaskId) {
      state.activeTab = 'tasks';
    }
    if (navTaskId) {
      state.expandedRowId = navTaskId;
      markNotificationsChecked((n) => n && n.taskId === navTaskId);
    }
    // The address bar keeps no shared text, route or shortcut flag once read.
    if (initTab || closeParam || navTaskId || prayerParam || ingestParam || shareTitle || shareUrl || captureParam || sharedFragment) {
      try {
        const keepHash = String(window.location.hash || '')
          .replace(/^#/, '')
          .split('&')
          .filter((part) => part && !/^planner-share=/.test(part))
          .join('&');
        history.replaceState(null, '', window.location.pathname + (keepHash ? `#${keepHash}` : ''));
      } catch {}
    }

    window.addEventListener('resize', () => {
      if (!isFormControlFocused()) {
        renderLiveAdvisorDrawer();
        if (state.activeTab === 'planning') renderPlanningView();
        else if (state.activeTab === 'delegated') renderDelegatedView();
      }
    });
    window.addEventListener('storage', (e) => {
      // Signed in or out in another tab: start again from storage, so this tab never shows or syncs the
      // previous owner's data under the new sign-in.
      if (e.key === PAIR_STORE_KEY || e.key === LIVE_OWNER_KEY) {
        location.reload();
        return;
      }
      if (e.key === AI_PREFS_KEY) {
        plAiPrefsCache = null;
        if (state.openSheetKind === 'pl_ai_assist' && !document.getElementById('sheet-backdrop')?.hidden) {
          plOpenAiAssistSheet(state.aiAssist?.prompt || '');
        }
        requestBackgroundRender();
        return;
      }
      if (
        e.key === STORAGE_KEY ||
        e.key === LEGACY_LEDGER_KEY ||
        e.key === RECOVERY_KEY ||
        e.key === ROUTINES_KEY ||
        e.key === ACTIVITY_KEY ||
        e.key === NOTIF_INBOX_KEY
      ) {
        plSyncTabFromStorage();
        requestBackgroundRender();
      }
    });
    window.addEventListener('focus', () => {
      if (!isFormControlFocused()) plSyncTabFromStorage();
      plRefreshPlanningAfterSync();
      syncNotificationsWithSwCache().finally(() => {
        consumePendingCommandNav().finally(() => {
          seedUncheckedDueNotifications();
          requestBackgroundRender();
          checkLivePrayerNotificationsTick();
          checkLiveTaskNotificationsTick();
          syncAll().catch(() => {});
        });
      });
    });
    document.addEventListener('visibilitychange', () => {
      if (document.visibilityState === 'hidden' && state.voiceRecording) {
        stopVoiceCapture(Date.now() - state.voiceStartedAt < 800);
        return;
      }
      if (document.visibilityState === 'visible') {
        if (!isFormControlFocused()) plSyncTabFromStorage();
        // Returning to the app recomputes opted-in routines (a prior dismissal still holds).
        plRefreshPlanningAfterSync();
        plRenderSyncStatus();
        syncNotificationsWithSwCache().finally(() => {
          consumePendingCommandNav().finally(() => {
            seedUncheckedDueNotifications();
            requestBackgroundRender();
            checkLivePrayerNotificationsTick();
            checkLiveTaskNotificationsTick();
            syncAll().catch(() => {});
          });
        });
      }
    });
    window.addEventListener('offline', () => {
      setSyncPill('offline');
    });
    window.addEventListener('online', () => {
      syncAll().catch(() => {});
    });
    updatePushHudState();
    updatePairBannerState();
    updateMigrationBannerState();
    bindOwnerEvents();
    if (!sharedText) restoreCaptureDraft();
    plRunRoutines('open');
    renderAll();
    plRenderSyncStatus();
    if (sharedDropped) {
      const msg = 'The shared text was not kept because Planner is not signed in on this device. Sign in, then share it again.';
      if (!plOwnerBlocked) setPlannerGateError(msg);
      showToast(msg);
    }
    if (sharedText) {
      plOpenSharedDraft(sharedText);
    } else if (captureParam) {
      // The Capture shortcut lands in the text field, keeping any unsaved draft.
      setTimeout(() => document.getElementById('capture-input')?.focus({ preventScroll: true }), 0);
    }
    let deferredColdNavTaskId = '';
    if (closeParam === '1') {
      openEveningCloseSheet();
    } else if (navTaskId && !sharedText) {
      plNavOnce(`task|${navTaskId}`);
      try {
        if ('caches' in window) {
          caches.open(CMD_NAV_CACHE).then((c) => c.delete(CMD_PENDING_NAV_URL)).catch(() => {});
        }
      } catch {}
      if (navigator.onLine !== false && hasPairedStoreKey() && !state.reminders.some((x) => x.id === navTaskId)) {
        deferredColdNavTaskId = navTaskId;
      } else {
        plNavToTask(navTaskId);
      }
    }

    await syncNotificationsWithSwCache();
    await consumePendingCommandNav();

    // Silent GPS refresh if geolocation permission is already granted
    if (navigator.permissions && navigator.permissions.query) {
      navigator.permissions
        .query({ name: 'geolocation' })
        .then((res) => {
          if (res.state === 'granted' && state.prayerConfig.autoGps !== false) {
            try {
              detectPrayerLocationGps(true);
            } catch {}
          }
        })
        .catch(() => {});
    }

    checkLivePrayerNotificationsTick();
    checkLiveTaskNotificationsTick();
    await syncAll();
    initialSyncComplete = true;
    if (deferredColdNavTaskId) {
      plNavToTask(deferredColdNavTaskId);
    }
    seedUncheckedDueNotifications();
    setInterval(() => {
      checkLivePrayerNotificationsTick();
      checkLiveTaskNotificationsTick();
      seedUncheckedDueNotifications();
      if (!isFormControlFocused()) renderAll();
    }, 15000);
    setInterval(() => {
      if (!isFormControlFocused()) syncAll().catch(() => {});
    }, 18000);
  }

  init();
})();
