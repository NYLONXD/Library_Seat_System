// Lets the student app and the gate kiosk open without a connection. It never stores
// anything from the API, so what they show about seats is always live.
const CACHE = 'library-seats-v1';

// Every address has only one version here, so a Vary header must not hide a stored copy.
const ANY_VERSION = { ignoreVary: true };

// File names in /assets contain a hash of the content, so a stored copy is never out of date.
const isAsset = (url) => url.origin === location.origin && url.pathname.startsWith('/assets/');

// Every address of the app is the same page. An answer of the API, opened as a page, is not.
const isApp = (response) => response.headers.get('content-type')?.startsWith('text/html');

self.addEventListener('install', () => self.skipWaiting());

self.addEventListener('activate', (event) => {
  const removeOld = async () => {
    for (const name of await caches.keys()) if (name !== CACHE) await caches.delete(name);
    await self.clients.claim();
  };
  event.waitUntil(removeOld());
});

self.addEventListener('message', (event) => {
  const keep = async (urls) => {
    const cache = await caches.open(CACHE);
    await cache.addAll(['/', ...new Set(urls.filter((url) => isAsset(new URL(url))))]);
  };
  event.waitUntil(keep(event.data.keep));
});

self.addEventListener('fetch', (event) => {
  const { request } = event;
  const url = new URL(request.url);
  if (request.method !== 'GET') return;
  if (isAsset(url)) event.respondWith(storedFirst(request));
  else if (request.mode === 'navigate' && url.origin === location.origin) event.respondWith(newestFirst(request));
});

async function storedFirst(request) {
  const cache = await caches.open(CACHE);
  const stored = await cache.match(request, ANY_VERSION);
  if (stored) return stored;
  const response = await fetch(request);
  if (response.ok) await cache.put(request, response.clone());
  return response;
}

/** The newest page, or the last one seen if the server cannot be reached. */
async function newestFirst(request) {
  const cache = await caches.open(CACHE);
  const response = await fetch(request).catch(() => null);
  if (response?.ok) {
    if (isApp(response)) await cache.put('/', response.clone());
    return response;
  }
  return (await cache.match('/', ANY_VERSION)) ?? response ?? Response.error();
}
