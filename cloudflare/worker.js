const PUBLIC_EXACT = new Set([
  '/index.html',
  '/reset.html',
  '/sw.js',
  '/manifest.json',
  '/icon.svg',
  '/icon-180.png',
  '/icon-192.png',
  '/icon-512.png',
  '/icon-512-maskable.png',
]);

const PUBLIC_PREFIXES = ['/css/', '/js/', '/assets/'];

function isAllowedPath(pathname) {
  if (PUBLIC_EXACT.has(pathname)) return true;
  if (pathname.includes('..') || pathname.includes('//')) return false;
  return PUBLIC_PREFIXES.some((p) => pathname.startsWith(p));
}

function applySecurityHeaders(headers, pathname) {
  headers.set('X-Content-Type-Options', 'nosniff');
  headers.set('Referrer-Policy', 'no-referrer');
  headers.set('X-Frame-Options', 'DENY');
  if (
    pathname === '/index.html' ||
    pathname === '/reset.html' ||
    pathname === '/sw.js' ||
    pathname === '/manifest.json' ||
    pathname.endsWith('.shortcut')
  ) {
    headers.set('Cache-Control', 'no-cache');
  }
  if (pathname.startsWith('/assets/') && pathname.endsWith('.shortcut')) {
    const fname = pathname.slice('/assets/'.length);
    headers.set('Content-Type', 'application/octet-stream');
    headers.set('Content-Disposition', `attachment; filename="${fname}"`);
  }
}

export default {
  async fetch(request, env) {
    const url = new URL(request.url);
    let rawPath;
    try {
      rawPath = decodeURIComponent(url.pathname);
    } catch {
      return new Response('Bad Request', { status: 400, headers: { 'X-Content-Type-Options': 'nosniff' } });
    }
    if (request.method === 'POST' && rawPath === '/share-target') {
      let draft = '';
      try {
        const form = await request.formData();
        const parts = ['share_title', 'ingest', 'share_url']
          .map((k) => form.get(k))
          .filter((v) => typeof v === 'string' && v.trim())
          .map((v) => v.trim());
        draft = [...new Set(parts)].join(' ').slice(0, 1500);
      } catch {}
      const dest = new URL('/?tab=planning&capture=1', url.origin);
      if (draft) dest.hash = 'planner-share=' + encodeURIComponent(new URLSearchParams({ draft }).get('draft'));
      return new Response(null, {
        status: 303,
        headers: {
          Location: dest.href,
          'Cache-Control': 'no-store',
          'X-Content-Type-Options': 'nosniff',
          'Referrer-Policy': 'no-referrer',
        },
      });
    }
    if (request.method !== 'GET' && request.method !== 'HEAD') {
      return new Response('Method Not Allowed', { status: 405 });
    }
    const pathname = rawPath === '/' ? '/index.html' : rawPath;
    if (!isAllowedPath(pathname)) {
      return new Response('Not Found', {
        status: 404,
        headers: { 'X-Content-Type-Options': 'nosniff', 'Cache-Control': 'no-store' },
      });
    }
    const targetUrl = new URL(pathname, url.origin);
    const assetReq = new Request(targetUrl.toString(), {
      method: request.method,
      headers: request.headers,
    });
    const assetRes = await env.ASSETS.fetch(assetReq);
    if (!assetRes || assetRes.status === 404) {
      return new Response('Not Found', { status: 404 });
    }
    const headers = new Headers(assetRes.headers);
    applySecurityHeaders(headers, pathname);
    return new Response(assetRes.body, {
      status: assetRes.status,
      statusText: assetRes.statusText,
      headers,
    });
  },
};
