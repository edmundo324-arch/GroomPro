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
  // The page and its resource timing entries often name the same scripts.
  // Save missing assets at low priority without filling the connection pool.
  const urls = [...new Set(addresses.map(address=>new URL(address,self.location.origin).href))];
  async function save(address) {
    const url=new URL(address);
    if (!staticAsset(url)) return;
    if (url.pathname.startsWith('/_next/static/') && /[a-f0-9]{8,}/.test(url.pathname) && await cache.match(url)) return;
    const response = await fetch(url,{priority:'low'});
    if (response.ok && !response.redirected && !response.headers.get('content-type')?.includes('text/html')) await cache.put(url, response);
  }
  for(let i=0;i<urls.length;i+=2)await Promise.allSettled(urls.slice(i,i+2).map(save));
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
