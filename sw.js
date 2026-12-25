/* Planner: Standalone Executive & Personal PWA for Planning, Tasks, Delegation, 100% Score & Shia Prayer Times (Service Worker v46.1.4) */
const CACHE_NAME = 'bhf-planner-v46.1.4';
const NAV_CACHE = 'theo-cmd-nav-handoff-v1';
const RETIRED_URL = './__planner_delivery_retired.json';
const DELIVERIES_URL = './__planner_delivery_receipts.json';
const PENDING_NAV_URL = './__theo_cmd_pending_nav.json';
const UNREAD_NOTIFS_URL = './__theo_cmd_unread_notifs.json';
const APP_SHELL = [
  './',
  './index.html',
  './css/command.css?v=46.1.4',
  './css/ledger.css?v=46.1.4',
  './js/endpoints.js?v=46.1.4',
  './js/planner_engine.js?v=46.1.4',
  './js/planning/snapshot.js?v=46.1.4',
  './js/planning/proposal.js?v=46.1.4',
  './js/planning/focus.js?v=46.1.4',
  './js/planning/automation.js?v=46.1.4',
  './js/planning/recovery.js?v=46.1.4',
  './js/planning/assistant.js?v=46.1.4',
  './js/app.js?v=46.1.4',
  './manifest.json?v=46.1.4',
  './icon.svg?v=46.1.4',
  './icon-180.png?v=46.1.4',
  './icon-192.png?v=46.1.4',
  './icon-512.png?v=46.1.4',
  './icon-512-maskable.png?v=46.1.4'
];
// Lettering is cached for offline use but never decides whether a release installs: a missing font falls back to
// the system one, while a missing entry above stops the install.
const FONT_FILES = ['./assets/fonts/archivo-latin.woff2', './assets/fonts/plus-jakarta-sans-latin.woff2'];

self.addEventListener('install', (event) => {
  event.waitUntil(
    caches
      .open(CACHE_NAME)
      .then((cache) =>
        cache
          .addAll(APP_SHELL.map((u) => new Request(u, { cache: 'reload' })))
          .then(() => Promise.allSettled(FONT_FILES.map((u) => cache.add(new Request(u, { cache: 'reload' })))))
      )
      .then(() => self.skipWaiting())
  );
});

self.addEventListener('activate', (event) => {
  event.waitUntil(
    caches
      .keys()
      .then((keys) =>
        Promise.all(
          keys.filter((k) => /^bhf-planner-v\d+(?:\.\d+)*$/.test(k) && k !== CACHE_NAME).map((k) => caches.delete(k))
        )
      )
      .then(() => self.clients.claim())
  );
});

function normalizeCmdTab(rawTab) {
  const t = String(rawTab || '').trim().toLowerCase();
  if (t === 'radar' || t === 'board' || t === 'planning') return 'planning';
  if (t === 'timers' || t === 'tasks' || t === 'discipline') return 'tasks';
  if (t === 'delegated' || t === 'delegation') return 'delegated';
  if (t === 'score') return 'score';
  if (t === 'prayers' || t === 'prayer') return 'prayers';
  return '';
}

function buildCmdDeepLink(d) {
  // Rebuild a local destination from the supported fields. A payload cannot open
  // a third-party site, a staff session or an arbitrary share/auth URL.
  let params = new URLSearchParams();
  try {
    const u = new URL(d.url || './', self.registration.scope);
    if (u.origin === self.location.origin) params = u.searchParams;
  } catch {}
  const tab = normalizeCmdTab(d.tab || params.get('tab'));
  const openPrayer = Boolean(d.openPrayer || tab === 'prayers' || params.get('prayer') === '1' ||
    (d.tag && String(d.tag).includes('prayer')));
  const openEveningClose = !openPrayer && Boolean(d.openEveningClose || params.get('close') === '1' ||
    (d.tag && String(d.tag).startsWith('cmd-evening-')));
  const taskId = openPrayer || openEveningClose ? '' :
    String(d.taskId || d.reminderId || params.get('taskId') || params.get('rem') || '').trim().slice(0, 160);
  const normalizedTab = openPrayer ? 'prayers' : openEveningClose ? 'score' : tab || (taskId ? 'tasks' : 'planning');
  const dest = new URLSearchParams({ tab: normalizedTab });
  if (openEveningClose) dest.set('close', '1');
  if (taskId) dest.set('taskId', taskId);
  return {
    url: './?' + dest,
    tab: normalizedTab,
    taskId,
    openPrayer,
    openEveningClose,
    ts: Date.now()
  };
}

function buildNotifOptions(d, isRepeat = false) {
  const nav = buildCmdDeepLink(d);
  return {
    body: d.body || 'Tap to open Planner.',
    icon: './icon-192.png?v=46.1.4',
    badge: './icon-192.png?v=46.1.4',
    tag: d.tag || 'theo-cmd-notif',
    renotify: !isRepeat,
    silent: Boolean(isRepeat),
    requireInteraction: Boolean(d.requireInteraction) && !isRepeat,
    ...(isRepeat ? {} : { vibrate: [180, 80, 180, 80, 260] }),
    data: nav
  };
}

async function readUnreadNotifsFromCache() {
  try {
    const cache = await caches.open(NAV_CACHE);
    const res = await cache.match(UNREAD_NOTIFS_URL);
    if (!res) return [];
    const parsed = await res.json();
    const list = Array.isArray(parsed) ? parsed : Array.isArray(parsed?.items) ? parsed.items : [];
    return list.filter((x) => x && typeof x === 'object');
  } catch {
    return [];
  }
}

async function writeUnreadNotifsToCache(items) {
  const clean = Array.isArray(items) ? items.slice(0, 60) : [];
  try {
    const cache = await caches.open(NAV_CACHE);
    await cache.put(
      UNREAD_NOTIFS_URL,
      new Response(JSON.stringify({ updatedAt: Date.now(), items: clean }), {
        headers: {
          'Content-Type': 'application/json',
          'Cache-Control': 'no-store'
        }
      })
    );
  } catch {}
  return clean;
}

async function applySwAppBadge(count) {
  const n = Math.max(0, Math.floor(Number(count || 0)));
  try {
    if (self.navigator) {
      if (n > 0 && typeof self.navigator.setAppBadge === 'function') {
        await self.navigator.setAppBadge(n);
      } else if (n === 0 && typeof self.navigator.clearAppBadge === 'function') {
        await self.navigator.clearAppBadge();
      } else if (n === 0 && typeof self.navigator.setAppBadge === 'function') {
        await self.navigator.setAppBadge(0);
      }
    }
  } catch {}
}

async function upsertSwUnreadNotif(d, nav) {
  const tag = String(d.tag || `theo-cmd-notif-${Date.now()}`);
  const id = String(d.id || tag);
  const item = {
    id,
    tag,
    title: String(d.title || 'Planner'),
    body: String(d.body || 'Tap to open Planner.'),
    tab: nav.tab || 'planning',
    taskId: nav.taskId || '',
    openPrayer: Boolean(nav.openPrayer),
    openEveningClose: Boolean(nav.openEveningClose || d.openEveningClose),
    url: nav.url || './',
    ts: Number(d.ts || Date.now()),
    checked: false
  };
  const existing = await readUnreadNotifsFromCache();
  const filtered = existing.filter((x) => x && x.id !== id && x.tag !== tag);
  const next = [item, ...filtered].slice(0, 60);
  await writeUnreadNotifsToCache(next);
  let unreadCount = next.filter((x) => !x.checked).length;
  if (Number(d.badgeCount || d.badge || 0) > unreadCount) {
    unreadCount = Number(d.badgeCount || d.badge || 0);
  }
  await applySwAppBadge(Math.max(1, unreadCount));
  return { item, items: next, unreadCount: Math.max(1, unreadCount) };
}

function isCommandClientUrl(rawUrl) {
  try {
    const u = new URL(rawUrl);
    if (u.origin !== self.location.origin || (u.searchParams.has('task') && u.searchParams.has('token'))) return false;
    return (
      u.hostname === 'planner.husseinbdeir.workers.dev' ||
      u.pathname.includes('/planner') ||
      u.pathname.includes('/command') ||
      u.pathname === '/' ||
      u.pathname === '/index.html'
    );
  } catch {
    return false;
  }
}

// Serialize local and remote delivery. Inbox entries can be written before
// the banner arrives, so only a successful display counts as a receipt.
// Distinct alarms with the same title must remain independent.
const seen = new Map();
let pushHandlingChain = Promise.resolve();
function serializeAlert(action) {
  pushHandlingChain = pushHandlingChain.then(action, action);
  return pushHandlingChain;
}

let retired = false;
async function resetDelivery(retire) {
  seen.clear();
  if (retire) retired = true;
  const cache = await caches.open(NAV_CACHE);
  if (retire) await cache.put(RETIRED_URL, new Response('true'));
  await cache.delete(DELIVERIES_URL);
  await cache.delete(PENDING_NAV_URL);
  await cache.delete(UNREAD_NOTIFS_URL);
  await applySwAppBadge(0);
}

async function retiredPush() {
  // An offline sign-out can leave a previous endpoint registered. Keep
  // WebKit's required push acknowledgement free of former owner data.
  const tag = 'planner-retired';
  await self.registration.showNotification('Planner', {
    body: 'Alerts are off for this sign-in.', silent: true, tag, renotify: false
  });
  try {
    for (const n of await self.registration.getNotifications({ tag })) {
      if (n.tag === tag) n.close();
    }
  } catch {}
}

async function deliver(d, remote, skipUnread) {
  const now = Date.now();
  const title = d.title || 'Planner';
  const tag = String(d.tag || d.id || (d.taskId ? 'cmd-timer-' + d.taskId : 'theo-cmd-notif-' + now));
  const key = String(d.alertKey || d.operationId || tag).slice(0, 360);
  const maxAge = d.alertKey || d.operationId ? 86400000 : 600000;
  let cache;
  try {
    cache = await caches.open(NAV_CACHE);
    if (remote && (retired || await cache.match(RETIRED_URL))) return retiredPush();
    const receipt = await cache.match(DELIVERIES_URL);
    if (receipt) {
      for (const [k, ts] of await receipt.json()) {
        if (typeof k === 'string' && Number.isFinite(ts) && ts > (seen.get(k) || 0)) seen.set(k, ts);
      }
    }
  } catch {
    if (remote) return retiredPush();
  }
  for (const [k, ts] of seen) if (now - ts >= 86400000) seen.delete(k);
  const repeat = seen.has(key) && now - seen.get(key) < maxAge;
  if (repeat && !remote) return;
  const opts = buildNotifOptions({ ...d, tag }, repeat);
  // WebKit requires a visible notification for each push. Reuse its tag
  // silently on redelivery without reviving a checked inbox entry.
  await self.registration.showNotification(title, opts);
  if (repeat) return;
  seen.delete(key);
  seen.set(key, now);
  while (seen.size > 160) seen.delete(seen.keys().next().value);
  try {
    if (cache) await cache.put(DELIVERIES_URL, new Response(JSON.stringify([...seen])));
  } catch {}
  if (skipUnread) return;
  const { item, unreadCount } = await upsertSwUnreadNotif({ ...d, tag }, opts.data);
  if (remote) {
    const windows = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
    for (const client of windows.filter((c) => isCommandClientUrl(c.url))) {
      try { client.postMessage({ type: 'theo-command-push', payload: d, item, unreadCount }); } catch {}
    }
  }
}

self.addEventListener('push', (event) => {
  let d = {};
  if (event.data) {
    try {
      d = event.data.json();
    } catch {
      try {
        d = { title: 'Planner', body: event.data.text() };
      } catch {}
    }
  }
  event.waitUntil(serializeAlert(() => deliver(d || {}, true, false)));
});

self.addEventListener('message', (event) => {
  const m = event.data;
  if (!m) return;
  if (m.type === 'planner-reset-delivery') {
    event.waitUntil(serializeAlert(() => resetDelivery(m.retire === true)));
    return;
  }
  if (m.type === 'planner-enable-delivery') {
    event.waitUntil(serializeAlert(async () => {
      const cache = await caches.open(NAV_CACHE);
      await cache.delete(RETIRED_URL);
      retired = false;
    }));
    return;
  }
  if (m.type === 'SKIP_WAITING') {
    self.skipWaiting();
    return;
  }
  if (m.type === 'sync-unread-notifs') {
    event.waitUntil(
      (async () => {
        const items = Array.isArray(m.items) ? m.items : await readUnreadNotifsFromCache();
        await writeUnreadNotifsToCache(items);
        const unreadCount =
          typeof m.unreadCount === 'number'
            ? Math.max(0, Math.floor(m.unreadCount))
            : items.filter((x) => x && !x.checked).length;
        await applySwAppBadge(unreadCount);
        if (m.closeOsNotifications && self.registration && typeof self.registration.getNotifications === 'function') {
          try {
            const activeNotifs = await self.registration.getNotifications();
            const checkedTags = Array.isArray(m.checkedTags) ? new Set(m.checkedTags) : null;
            for (const n of activeNotifs) {
              if (!checkedTags || unreadCount === 0 || checkedTags.has(n.tag)) {
                n.close();
              }
            }
          } catch {}
        }
      })()
    );
    return;
  }
  if (m.type === 'show-notification') {
    event.waitUntil(serializeAlert(() => deliver(m.payload || {}, false, m.skipUnread)));
  }
});

self.addEventListener('notificationclick', (event) => {
  const clickedTag = String(event.notification?.tag || '');
  event.notification.close();
  const data = buildCmdDeepLink(event.notification.data || {});
  data.checkedTag = clickedTag;
  event.waitUntil(
    (async () => {
      let unreadCount = 0;
      try {
        const items = await readUnreadNotifsFromCache();
        for (const it of items) {
          if (!it) continue;
          if (
            (clickedTag && (it.tag === clickedTag || it.id === clickedTag)) ||
            (data.taskId && it.taskId === data.taskId) ||
            (data.openPrayer && it.openPrayer) ||
            (data.openEveningClose && it.openEveningClose)
          ) {
            it.checked = true;
          }
        }
        await writeUnreadNotifsToCache(items);
        unreadCount = items.filter((x) => x && !x.checked).length;
        await applySwAppBadge(unreadCount);
      } catch {}
      try {
        const cache = await caches.open(NAV_CACHE);
        await cache.put(
          PENDING_NAV_URL,
          new Response(JSON.stringify(data), { headers: { 'Content-Type': 'application/json' } })
        );
      } catch {}
      const clientList = await self.clients.matchAll({ type: 'window', includeUncontrolled: true });
      for (const client of clientList.filter((c) => isCommandClientUrl(c.url))) {
        try {
          const target = typeof client.focus === 'function' ? (await client.focus()) || client : client;
          target.postMessage({ type: 'theo-command-nav', data, checkedTag: clickedTag, unreadCount });
          return;
        } catch {}
      }
      if (self.clients.openWindow) {
        return self.clients.openWindow(data.url || './');
      }
    })()
  );
});

// Cache only the release bundle. Never put a URL containing a private
// draft, staff token or authentication code into the app shell.
const shellByPath = new Map([...APP_SHELL, ...FONT_FILES].map((file) => [new URL(file, self.registration.scope).pathname, file]));
const sharePath = new URL('./share-target', self.registration.scope).pathname;
async function openSharedDraft(request) {
  let draft = '';
  try {
    const form = await request.formData();
    const parts = ['share_title', 'ingest', 'share_url']
      .map((k) => form.get(k)).filter((v) => typeof v === 'string' && v.trim()).map((v) => v.trim());
    draft = [...new Set(parts)].join(' ').slice(0, 1500);
  } catch {}
  const dest = new URL('./?tab=planning&capture=1', self.registration.scope);
  // URLSearchParams normalizes any unpaired surrogate at the size limit.
  if (draft) dest.hash = 'planner-share=' + encodeURIComponent(new URLSearchParams({ draft }).get('draft'));
  return Response.redirect(dest.href, 303);
}

self.addEventListener('fetch', (event) => {
  const req = event.request;
  const url = new URL(req.url);
  if (url.origin !== self.location.origin) return;
  if (req.method === 'POST' && url.pathname === sharePath) {
    event.respondWith(openSharedDraft(req));
    return;
  }
  if (req.method !== 'GET') return;
  const file = shellByPath.get(url.pathname);
  if (!file) return;
  // A navigation uses the shell for this active worker, including offline
  // shortcut launches. New builds install completely before taking control.
  event.respondWith((async () => {
    try {
      const cache = await caches.open(CACHE_NAME);
      const saved = await cache.match(file);
      if (saved) return saved;
    } catch {}
    return fetch(new URL(file, self.registration.scope), { cache: 'no-store' });
  })());
});
