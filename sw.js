'use strict';

// 每个站点和版本使用独立缓存。部署时把版本号替换为本次构建的哈希值。
const BUILD_ID = '018febade276ff37';
const ROOT = self.registration.scope;
const PREFIX = 'winterlight:' + ROOT + ':static:';
const NAME = PREFIX + BUILD_ID;
const ASSETS = [
  'index.html',
  'manifest.webmanifest',
  'icon-192.png',
  'icon-512.png',
  'apple-touch-icon.png'
].map(file => new URL(file, ROOT).href);

async function isReady() {
  try {
    if (!(await caches.has(NAME))) return false;
    const stored = await (await caches.open(NAME)).keys();
    return ASSETS.every(url => stored.some(request => request.url === url));
  } catch {
    return false;
  }
}

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    // addAll 原子提交。若有任一文件下载失败，浏览器仍保留此前的可用版本。
    const cache = await caches.open(NAME);
    const requests = ASSETS.map(url => new Request(url, {
      cache: 'reload', mode: 'same-origin', credentials: 'omit', redirect: 'error'
    }));
    await cache.addAll(requests);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    if (await isReady()) {
      try {
        const names = await caches.keys();
        const old = names.filter(name => name.startsWith(PREFIX) && name !== NAME);
        await Promise.allSettled(old.map(name => caches.delete(name)));
      } catch { /* 清理失败不影响首次打开。 */ }
    }
    await self.clients.claim();
  })());
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET' || request.headers.has('range')) return;
  const url = new URL(request.url);
  url.search = '';
  url.hash = '';
  const canonical = url.href === ROOT ? ASSETS[0] : url.href;

  // 只读取预缓存的五项静态资源。其他地址、照片和运行时数据不经过缓存。
  if (!ASSETS.includes(canonical)) return;
  event.respondWith((async () => {
    try {
      const cached = await caches.match(canonical, { cacheName: NAME });
      if (cached) return cached;
    } catch { /* 禁止缓存时继续使用网络。 */ }
    return fetch(request);
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type !== 'WINTERLIGHT_STATUS') return;
  const recipient = event.ports[0] || event.source;
  event.waitUntil((async () => {
    recipient?.postMessage({ type: 'WINTERLIGHT_STATUS', ready: await isReady(), version: BUILD_ID });
  })());
});
