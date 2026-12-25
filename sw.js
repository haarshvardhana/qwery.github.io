const CACHE = 'qwery-shell-v42-v42';
const CORE_ASSETS = [
  "./",
  "./index.html",
  "./style.css","./theme.css?v=2","./atelier.css?v=33","./launch.css?v=1","./product.css?v=2","./qwery.css?v=39",
  "./app.js","./diagnostics.js?v=2",
  "./manifest.webmanifest",
  "./icon.svg",
  "./data/questions.json",
  "./data/init_db.sql",
  "./data/concepts.json",
  "./data/pandas_questions.json",
  "./data/pandas_concepts.json",
  "./data/pandas_sales.json",
  "./pandas.js?v=18",
  "./pandas.css",
  "./monaco-bridge.js?v=7",
  "./intellisense.css?v=23",
  "./vendor/pyodide/pyodide.js",
  "./vendor/pyodide/pyodide.mjs",
  "./vendor/pyodide/pyodide.asm.js",
  "./vendor/pyodide/pyodide.asm.wasm",
  "./vendor/pyodide/python_stdlib.zip",
  "./vendor/pyodide/pyodide-lock.json",
  "./favicon.png",
  "./icon-512.png",
  "./brand/icon-192.png",
  "./brand/icon-512.png",
  "./brand/favicon-32.png",
  "./brand/favicon-64.png",
  "./vendor/pglite/chunk-5PTOP5DE.js",
  "./vendor/pglite/chunk-7O2IVZZB.js",
  "./vendor/pglite/chunk-AU4IILKL.js",
  "./vendor/pglite/chunk-HBCPSGEM.js",
  "./vendor/pglite/chunk-NCFQC66Q.js",
  "./vendor/pglite/chunk-OANWZUZO.js",
  "./vendor/pglite/chunk-PURHYGXJ.js",
  "./vendor/pglite/chunk-PWZJGQNL.js",
  "./vendor/pglite/chunk-TJQEADO5.js",
  "./vendor/pglite/contrib/amcheck.js",
  "./vendor/pglite/contrib/auto_explain.js",
  "./vendor/pglite/contrib/bloom.js",
  "./vendor/pglite/contrib/btree_gin.js",
  "./vendor/pglite/contrib/btree_gist.js",
  "./vendor/pglite/contrib/citext.js",
  "./vendor/pglite/contrib/cube.js",
  "./vendor/pglite/contrib/dict_int.js",
  "./vendor/pglite/contrib/dict_xsyn.js",
  "./vendor/pglite/contrib/earthdistance.js",
  "./vendor/pglite/contrib/file_fdw.js",
  "./vendor/pglite/contrib/fuzzystrmatch.js",
  "./vendor/pglite/contrib/hstore.js",
  "./vendor/pglite/contrib/intarray.js",
  "./vendor/pglite/contrib/isn.js",
  "./vendor/pglite/contrib/lo.js",
  "./vendor/pglite/contrib/ltree.js",
  "./vendor/pglite/contrib/moddatetime.js",
  "./vendor/pglite/contrib/pageinspect.js",
  "./vendor/pglite/contrib/pg_buffercache.js-v43-v44-v45-v46",
  "./vendor/pglite/contrib/pg_freespacemap.js",
  "./vendor/pglite/contrib/pg_stat_statements.js",
  "./vendor/pglite/contrib/pg_surgery.js",
  "./vendor/pglite/contrib/pg_trgm.js",
  "./vendor/pglite/contrib/pg_visibility.js",
  "./vendor/pglite/contrib/pg_walinspect.js",
  "./vendor/pglite/contrib/pgcrypto.js",
  "./vendor/pglite/contrib/seg.js",
  "./vendor/pglite/contrib/tablefunc.js",
  "./vendor/pglite/contrib/tcn.js",
  "./vendor/pglite/contrib/tsm_system_rows.js",
  "./vendor/pglite/contrib/tsm_system_time.js",
  "./vendor/pglite/contrib/unaccent.js",
  "./vendor/pglite/contrib/uuid_ossp.js",
  "./vendor/pglite/fs/base.js",
  "./vendor/pglite/fs/memfs-frontend.js",
  "./vendor/pglite/fs/memfs2opfs.js",
  "./vendor/pglite/fs/nodefs.js",
  "./vendor/pglite/fs/opfs-ahp.js",
  "./vendor/pglite/index.js",
  "./vendor/pglite/initdb.js",
  "./vendor/pglite/initdb.wasm",
  "./vendor/pglite/live/index.js",
  "./vendor/pglite/node-postgres/index.js",
  "./vendor/pglite/pglite.data",
  "./vendor/pglite/pglite.js",
  "./vendor/pglite/pglite.wasm",
  "./vendor/pglite/templating.js",
  "./vendor/pglite/worker/index.js"
];

self.addEventListener('install', event => {
  event.waitUntil((async () => {
    const cache = await caches.open(CACHE);
    // Install only completes when every local app/runtime file is available.
    await cache.addAll(CORE_ASSETS);
    await self.skipWaiting();
  })());
});

self.addEventListener('activate', event => {
  event.waitUntil((async () => {
    for (const key of await caches.keys()) {
      if ((key.startsWith('querylab-') || key.startsWith('reharsh-shell-')) && key !== CACHE) await caches.delete(key);
    }
    await self.clients.claim();
  })());
});

self.addEventListener('message', event => {
  if (event.data?.type === 'CACHE_STATUS') {
    event.waitUntil((async () => {
      const cache = await caches.open(CACHE);
      const keys = await cache.keys();
      event.ports[0]?.postMessage({
        cacheVersion: CACHE,
        files: keys.map(request => request.url)
      });
    })());
  }
});

self.addEventListener('fetch', event => {
  const request = event.request;
  if (request.method !== 'GET') return;
  const url = new URL(request.url);
  event.respondWith((async () => {
    const cache = await caches.open(CACHE);
    const cached = await cache.match(request);
    if (cached) return cached;
    try {
      const response = await fetch(request);
      // Cache successful same-origin assets and CORS-enabled runtime files such as Pyodide.
      if (response.ok && (url.origin === self.location.origin || response.type === 'cors' || response.type === 'basic')) {
        try { await cache.put(request, response.clone()); } catch (e) { console.warn('Cache write skipped', url.href, e); }
      }
      return response;
    } catch (error) {
      if (request.mode === 'navigate') return (await cache.match('./index.html')) || Response.error();
      return Response.error();
    }
  })());
});

self.addEventListener('fetch', event => {
  const url = new URL(event.request.url);
  if (url.origin !== self.location.origin && url.hostname === 'cdn.jsdelivr.net' && url.pathname.includes('/monaco-editor/')) {
    event.respondWith((async () => {
      const cache = await caches.open(CACHE);
      const cached = await cache.match(event.request);
      if (cached) return cached;
      try { const response = await fetch(event.request); if (response.ok) cache.put(event.request, response.clone()); return response; }
      catch (error) { return cached || new Response('Monaco asset unavailable offline. Open Qwery once online to cache the editor.', {status: 503}); }
    })());
  }
});
