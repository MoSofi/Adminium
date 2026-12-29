// SPDX-License-Identifier: MIT
/**
 * THE WORKER BEHIND A PAGE THAT OPENS WITHOUT A SIGNAL: one script, served at
 * two kinds of address (`plugins/surfaces.ts`), each reaching no further than
 * its own folder:
 *
 *   /add-ons/sw.js               the add-ons' own pages of the dashboard
 *   /apps/<app>/staff/sw.js      one install's staff side (and `/sw.js` on a
 *                                domain mapped to one)
 *
 * ── WHAT IT KEEPS ──────────────────────────────────────────────────────────
 * The files the server lists for the person signed in (`GET /api/v1/offline/
 * files`), each held to the SHA-256 the list names, and nothing else. No row,
 * no answer of any other door under `/api`, no file of a record. The list is
 * asked again each time a page opens with a signal, and every kept file is
 * hashed again then: a copy somebody planted is thrown away.
 *
 * ── WHEN IT ANSWERS ────────────────────────────────────────────────────────
 * Only for a listed file, and for the pages that say `offline`. The network
 * is asked first; the kept copy stands in when nothing is heard for three
 * seconds, and for half a minute after a line that hung, save to somebody who
 * loads the page again. Every other request of every page passes it by as if it were not
 * there.
 *
 * ── A NEW VERSION ──────────────────────────────────────────────────────────
 * The files of one version are one set: a new set is loaded beside the old
 * one and takes its place once it is whole. While the page still has saves to
 * send (`held`), the old set stays, because the page that made them does.
 *
 * ── A SIGN-OUT MEANWHILE ───────────────────────────────────────────────────
 * A sign-out throws the caches away from the page, whatever the worker is
 * doing. So nothing is read by opening a cache, which would make it anew, and
 * the list is written only into the cache that was there when the server was
 * asked: once that one is gone, so is what was fetched for it.
 *
 * ── LEAVING ────────────────────────────────────────────────────────────────
 * {@link OFFLINE_WORKER_LEAVING} is the script for an address with nothing to
 * keep: the switch is off, the app is gone, it has no such page any more. It
 * empties what the worker held, takes the kept rows with it, and unregisters.
 * It is answered to anybody, signed in or not, so that a bad release can be
 * called back from every phone. What waits to be sent is never touched.
 *
 * It is written as plain script text because that is what is served: no build
 * step, no import, nothing a page could hand it but "ask again" and "leave".
 */

/** The number of the way the worker lays out what it keeps: raised, an older layout is thrown away. */
export const OFFLINE_FORMAT = 1;
/** Every cache of the worker's starts so. */
export const OFFLINE_CACHE_PREFIX = 'adminium-offline:';
/** Asks for an app's page as it was built, without what the server adds for one person (`plugins/surface-index.ts`). */
export const OFFLINE_HEADER = 'x-adminium-offline';
/** The browser database the kept rows are in (`@adminium/app-kit/offline`). */
export const KEPT_DATABASE = 'adminium-kept';

const SHARED = `
var PREFIX = ${JSON.stringify(OFFLINE_CACHE_PREFIX)};
var SCOPE = new URL(self.registration.scope).pathname;
var OURS = PREFIX + '${String(OFFLINE_FORMAT)}:' + SCOPE + '|';
var NOW = OURS + 'now';
var LIST = '/adminium-offline-list';

/* Every cache of this folder's, of any layout. */
function mine(name) { return name.indexOf(PREFIX) === 0 && name.slice(PREFIX.length).replace(/^[^:]*:/, '').split('|')[0] === SCOPE; }
async function empty(except) {
  var names = await caches.keys();
  await Promise.all(names.filter(function (name) { return mine(name) && (except || []).indexOf(name) === -1; }).map(function (name) { return caches.delete(name); }));
}
/* The rows kept for this folder's pages: a database that is not there is not made. */
function forgetRows() {
  return new Promise(function (done) {
    var request;
    try { request = indexedDB.open(${JSON.stringify(KEPT_DATABASE)}); } catch (error) { done(); return; }
    request.onupgradeneeded = function () { request.transaction.abort(); };
    request.onerror = function () { done(); };
    request.onblocked = function () { done(); };
    request.onsuccess = function () {
      var base = request.result;
      try {
        var stores = ['rows', 'frames'].filter(function (name) { return base.objectStoreNames.contains(name); });
        if (stores.length === 0) { base.close(); done(); return; }
        var tx = base.transaction(stores, 'readwrite');
        stores.forEach(function (name) {
          var walk = tx.objectStore(name).openCursor();
          walk.onsuccess = function () {
            var at = walk.result;
            if (!at) return;
            if (at.value && at.value.scope === SCOPE) at.delete();
            at.continue();
          };
        });
        tx.oncomplete = tx.onabort = tx.onerror = function () { base.close(); done(); };
      } catch (error) { base.close(); done(); }
    };
  });
}
async function leave() {
  await empty();
  await forgetRows();
  await self.registration.unregister();
}
self.addEventListener('install', function () { self.skipWaiting(); });
`;

const LEAVING = `
self.addEventListener('activate', function (event) { event.waitUntil(leave()); });
self.addEventListener('message', function (event) {
  if (!event.data || event.data.type !== 'adminium-offline') return;
  var port = event.ports[0];
  event.waitUntil(leave().then(function () { if (port) port.postMessage({ state: 'left', why: 'off' }); }));
});
`;

const STAYING = `
var WAIT = 3000;
var QUIET = 30000;
var ASK = 15000;
/* undefined: not read yet. null: nothing is kept. */
var list;
/* What a wait ends with when its time is over. */
var HUNG = new Error('no answer');
/* Until when the network is taken for gone, after it did not answer. */
var goneUntil = 0;
/* The page the kept copy last stood in for: opened once more, somebody asks again. Not every browser says that a page is loaded again. */
var stoodFor = null;

var reading = readList();
async function readList() {
  try {
    var held = await caches.match(LIST, { cacheName: NOW });
    list = held ? await held.json() : null;
  } catch (error) { list = null; }
  return list;
}
function setOf(version) { return OURS + version; }

self.addEventListener('activate', function (event) {
  event.waitUntil((async function () {
    var names = await caches.keys();
    await Promise.all(names.filter(function (name) { return mine(name) && name.indexOf(OURS) !== 0; }).map(function (name) { return caches.delete(name); }));
    await self.clients.claim();
  })());
});

async function hashOf(bytes) {
  var sum = new Uint8Array(await crypto.subtle.digest('SHA-256', bytes));
  return Array.from(sum, function (one) { return one.toString(16).padStart(2, '0'); }).join('');
}
function within(ms, promise) {
  return new Promise(function (resolve, reject) {
    var timer = setTimeout(function () { reject(HUNG); }, ms);
    promise.then(function (value) { clearTimeout(timer); resolve(value); }, function (error) { clearTimeout(timer); reject(error); });
  });
}
/* A copy of an answer that may be kept: its bytes, and the headers a page is drawn under. */
function copyOf(answer, bytes) {
  var headers = new Headers();
  ['content-type', 'content-security-policy', 'x-content-type-options', 'referrer-policy', 'x-frame-options', 'cross-origin-opener-policy', 'cross-origin-resource-policy'].forEach(function (name) {
    var value = answer.headers.get(name);
    if (value !== null) headers.set(name, value);
  });
  /* A browser that remembers this copy itself would go on using it after a newer one is served at the same address. */
  headers.set('cache-control', 'no-cache');
  return new Response(bytes, { status: 200, headers: headers });
}
async function fetchOne(file, shell) {
  var answer = await within(60000, fetch(file.url, { credentials: 'same-origin', cache: 'no-cache', redirect: 'error', headers: file.url === shell ? { ${JSON.stringify(OFFLINE_HEADER)}: '1' } : {} }));
  if (!answer.ok) throw new Error('not served: ' + file.url);
  var bytes = await answer.arrayBuffer();
  if ((await hashOf(bytes)) !== file.sha256) throw new Error('not the listed file: ' + file.url);
  return copyOf(answer, bytes);
}
async function keep(cache, before, file, shell) {
  var held = await cache.match(file.url, { ignoreVary: true });
  if (held && (await hashOf(await held.clone().arrayBuffer())) === file.sha256) return;
  if (before) {
    held = await caches.match(file.url, { cacheName: before, ignoreVary: true });
    if (held) {
      var bytes = await held.clone().arrayBuffer();
      if ((await hashOf(bytes)) === file.sha256) { await cache.put(file.url, copyOf(held, bytes)); return; }
    }
  }
  await cache.put(file.url, await fetchOne(file, shell));
}

var running = null;
function renew(held) {
  if (running) return running.then(function () { return renew(held); });
  running = renewNow(held);
  var done = function () { running = null; };
  running.then(done, done);
  return running;
}
async function renewNow(held) {
  await reading;
  /* Opened before the server is asked: gone at the end, somebody signed out in between. */
  var mark = null;
  try {
    mark = await caches.open(NOW);
    var known = await mark.match(LIST);
    list = known ? list || await known.json() : null;
  } catch (error) { /* A browser that opens no cache now: the server's no is heard all the same. */ }
  try {
    return await look(held, mark);
  } finally {
    /* Nothing is kept: no empty cache stays behind either. */
    if (!list) await empty().catch(function () {});
  }
}
async function look(held, mark) {
  var data;
  try {
    var reply = await within(ASK, fetch('/api/v1/offline/files?for=' + encodeURIComponent(SCOPE), { credentials: 'same-origin', cache: 'no-store', redirect: 'error', headers: { accept: 'application/json' } }));
    /* Heard: the next page is asked for from the server again, at once. */
    goneUntil = 0;
    if (reply.status === 401 || reply.status === 403 || reply.status === 404) {
      /* Only Adminium's own no: a proxy says 404 while the server behind it restarts. */
      var no = await reply.json().catch(function () { return null; });
      var code = no && no.error && typeof no.error.code === 'string' && typeof no.error.requestId === 'string' ? no.error.code : '';
      if (code === '') return { state: 'unheard' };
      list = null;
      await empty();
      await forgetRows();
      return { state: 'refused', status: reply.status, code: code };
    }
    if (!reply.ok) return { state: 'unheard' };
    data = (await reply.json()).data;
  } catch (error) { return { state: 'unheard' }; }
  if (!data || !Array.isArray(data.files) || !Array.isArray(data.opens)) return { state: 'unheard' };
  if (data.opens.length === 0) {
    list = null;
    await leave();
    return { state: 'left', why: data.why || null };
  }
  var answer = { person: data.person, version: data.version, newest: data.version, left: data.left, rights: data.rights };
  var changed = !list || list.version !== data.version;
  if (changed && list && held) return Object.assign(answer, { state: 'held', version: list.version });
  if (!mark) return { state: 'failed', why: 'no cache' };
  var cache = await caches.open(setOf(data.version));
  var before = changed && list ? setOf(list.version) : null;
  try {
    var todo = data.files.slice();
    var hands = [];
    for (var i = 0; i < 6; i += 1) {
      hands.push((async function () { for (var file = todo.shift(); file; file = todo.shift()) await keep(cache, before, file, data.shell); })());
    }
    await Promise.all(hands);
  } catch (error) {
    if (changed) {
      await caches.delete(setOf(data.version));
      /* The set before is whole and still opens. */
      if (list) return { state: 'unheard', why: String(error && error.message) };
    } else {
      /* A set that can't be made whole again opens nothing. */
      list = null;
      await empty();
    }
    return { state: 'failed', why: String(error && error.message) };
  }
  /* What is in the set and not in the list was not put there by this worker. */
  var listed = new Set(data.files.map(function (file) { return new URL(file.url, self.location.origin).href; }));
  await Promise.all((await cache.keys()).filter(function (request) { return !listed.has(request.url); }).map(function (request) { return cache.delete(request); }));
  var next = { version: data.version, opens: data.opens, shell: data.shell, files: data.files.map(function (file) { return file.url; }), words: data.words || null };
  await mark.put(LIST, new Response(JSON.stringify(next), { headers: { 'content-type': 'application/json' } }));
  if (!(await caches.has(NOW))) {
    list = null;
    return { state: 'unheard', why: 'emptied' };
  }
  list = next;
  await empty([NOW, setOf(next.version)]);
  return Object.assign(answer, { state: 'kept', changed: changed });
}

self.addEventListener('message', function (event) {
  if (!event.data || event.data.type !== 'adminium-offline') return;
  var port = event.ports[0];
  var work = event.data.act === 'leave'
    ? reading.then(function () { list = null; return leave(); }).then(function () { return { state: 'left', why: 'asked' }; })
    : renew(event.data.held === true);
  event.waitUntil(work.then(function (answer) { if (port) port.postMessage(answer); }, function (error) { if (port) port.postMessage({ state: 'failed', why: String(error && error.message) }); }));
});

function opens(known, path) {
  return known.opens.some(function (one) { return path === one || path === one + '/' || path.indexOf(one + '/') === 0; });
}
/* What this request is to the worker: the address of the kept copy that may stand in, 'needs' for a page of the side that opens only with a signal, or null. */
function standIn(known, request, url) {
  if (!known) return null;
  if (request.mode === 'navigate') {
    if (opens(known, url.pathname)) return known.shell;
    return known.words && url.pathname.indexOf(SCOPE) === 0 ? 'needs' : null;
  }
  return known.files.indexOf(url.pathname + url.search) === -1 || url.pathname + url.search === known.shell ? null : url.pathname + url.search;
}
function escaped(text) {
  return String(text).replace(/[&<>"']/g, function (one) { return '&#' + one.charCodeAt(0) + ';'; });
}
function needs(known) {
  var words = known.words;
  var body = '<!doctype html><html lang="' + escaped(words.lang) + '" dir="' + (words.dir === 'rtl' ? 'rtl' : 'ltr') + '"><meta charset="utf-8"><meta name="viewport" content="width=device-width, initial-scale=1"><title>' + escaped(words.title) + '</title>'
    + '<style>:root{color-scheme:light dark}body{margin:0;min-height:100vh;display:flex;align-items:center;justify-content:center;font-family:system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans Arabic",sans-serif;line-height:1.5;padding:24px;box-sizing:border-box}main{max-width:26rem}h1{font-size:1.4rem;margin:0 0 .5rem}p{margin:0 0 1.25rem}a{display:block;padding:.9rem 1rem;border:1px solid;border-radius:.75rem;text-align:center;font-weight:700;color:inherit;text-decoration:none}</style>'
    + '<main><h1>' + escaped(words.title) + '</h1><p>' + escaped(words.body) + '</p><a href="' + escaped(known.opens[0]) + '">' + escaped(words.open) + '</a></main></html>';
  return new Response(body, { status: 503, headers: { 'content-type': 'text/html; charset=utf-8', 'cache-control': 'no-store', 'content-security-policy': "default-src 'none'; style-src 'unsafe-inline'; base-uri 'none'; form-action 'none'; frame-ancestors 'self'" } });
}
function kept(known, address) {
  return caches.match(address, { cacheName: setOf(known.version), ignoreVary: true });
}
/* The server's no to a page of its own, or its way to the sign-in: no code of the page runs to hear it, so the list is asked here. */
function toldNo(heard) { return heard.type === 'opaqueredirect' || heard.status === 401 || heard.status === 403 || heard.status === 404; }
async function answer(request, known, address, event) {
  if (address === 'needs') {
    try { return await fetch(request); } catch (error) { return needs(known); }
  }
  /* Somebody loads the page again: whatever hung a moment ago, the server is asked, or a page of the version before would only bring itself back. */
  var page = request.mode === 'navigate' ? request.url : null;
  if (page !== null && (page === stoodFor || request.isReloadNavigation === true || request.cache === 'no-cache' || request.cache === 'reload')) goneUntil = 0;
  if (Date.now() < goneUntil) {
    var at = await kept(known, address);
    if (at) {
      if (page !== null) stoodFor = page;
      return at;
    }
  }
  /* A page's own request is sent as it is; any other can be let go of, so that a line that never answers does not hold every connection. */
  var stop = request.mode === 'navigate' ? null : new AbortController();
  var asked = stop ? fetch(request, { signal: stop.signal }) : fetch(request);
  try {
    var heard = await within(WAIT, asked);
    goneUntil = 0;
    stoodFor = null;
    if (request.mode === 'navigate' && toldNo(heard)) event.waitUntil(renew(true));
    return heard;
  } catch (error) {
    var held = await kept(known, address);
    if (!held) return asked;
    asked.catch(function () {});
    if (stop) stop.abort();
    /* Only a line that hangs is left alone for a while. One that is gone says so at once; and a request a page let go of as it was left says nothing about the line. */
    if (error === HUNG) goneUntil = Date.now() + QUIET;
    if (page !== null) stoodFor = page;
    return held;
  }
}

self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (list !== undefined) {
    var address = standIn(list, request, url);
    if (address !== null) event.respondWith(answer(request, list, address, event));
    return;
  }
  /* Just woken, the list not read yet: only what could be listed waits for it. */
  var could = request.mode === 'navigate' || /^\\/(assets|apps)\\//.test(url.pathname) || /^\\/api\\/v1\\/add-ons\\/[^/]+\\/pages\\/[^/]+\\/(bundle$|files\\/)/.test(url.pathname);
  if (!could) return;
  event.respondWith(reading.then(function (known) {
    var found = standIn(known, request, url);
    return found === null ? fetch(request) : answer(request, known, found, event);
  }));
});
`;

const HEAD = `/* SPDX-License-Identifier: MIT */\n'use strict';\n`;

/** The worker of an address that keeps pages. The same for every address: its own folder tells it which pages. */
export const OFFLINE_WORKER = `${HEAD}${SHARED}${STAYING}`;

/** The worker of an address with nothing to keep: it empties itself and leaves. */
export const OFFLINE_WORKER_LEAVING = `${HEAD}${SHARED}${LEAVING}`;
