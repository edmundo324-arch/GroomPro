// OFFLINE APPLICATION SHELL STARTS HERE
const cacheName = 'groompro-app-shell-v1';
const shellKey = '/__groompro_offline_shell';
const staticAsset = url => url.origin === self.location.origin &&
  (url.pathname.startsWith('/_next/static/') || url.pathname.startsWith('/icons/') || url.pathname === '/manifest.webmanifest' || url.pathname === '/favicon.ico');

async function appDocument(response) {
  return response.ok && !response.redirected && response.headers.get('content-type')?.includes('text/html') &&
    (await response.clone().text()).includes('id="groompro-install-capture"');
}

self.addEventListener('install', () => self.skipWaiting());
self.addEventListener('activate', event => event.waitUntil(self.clients.claim()));

async function saveAssets(addresses) {
  const cache = await caches.open(cacheName);
  await Promise.allSettled(addresses.map(async address => {
    const url = new URL(address, self.location.origin);
    if (!staticAsset(url)) return;
    const response = await fetch(url);
    if (response.ok) await cache.put(url, response);
  }));
}

self.addEventListener('message', event => {
  if (event.data?.type !== 'prepare-shell') return;
  event.waitUntil((async () => {
    await saveAssets(event.data.assets || []);
    const url = new URL(event.source.url);
    if (url.pathname !== '/' && url.pathname !== '/customer-forms') return;
    const response = await fetch(url, { cache: 'no-store' });
    if (await appDocument(response)) {
      const cache = await caches.open(cacheName);
      await cache.put(url.pathname === '/' ? shellKey : '/customer-forms', response);
      event.source.postMessage({ type: 'shell-ready' });
    }
  })().catch(() => {}));
});

self.addEventListener('fetch', event => {
  const { request } = event;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  const navigation = url.origin === self.location.origin && ['/', '/customer-forms'].includes(url.pathname) && request.mode === 'navigate';
  if (!navigation && !staticAsset(url)) return;
  event.respondWith((async () => {
    const cache = await caches.open(cacheName);
    const key = navigation ? (url.pathname === '/' ? shellKey : '/customer-forms') : request;
    try {
      const response = await fetch(request);
      if (response.status >= 500 || response.status === 408) {
        if (response.headers.get('content-type')?.includes('application/json')) {
          const problem = await response.clone().json().catch(() => null);
          if (problem?.code === 'BUSINESS_HOST_ROUTING') return response;
        }
        return await cache.match(key) || response;
      }
      if (navigation && response.ok && !response.redirected && !await appDocument(response)) {
        const html = await response.clone().text();
        if (/<(?:title|h1)[^>]*>[^<]*(?:bad gateway|service unavailable|gateway time.?out|temporarily unavailable|internal server error)/i.test(html))
          return await cache.match(key) || response;
        return response;
      }
      if (response.ok && !response.redirected && (navigation || !response.headers.get('content-type')?.includes('text/html'))) await cache.put(key, response.clone());
      return response;
    } catch {
      return await cache.match(key) || Response.error();
    }
  })());
});
// OFFLINE APPLICATION SHELL ENDS HERE
