// SPDX-License-Identifier: MIT
/**
 * THE WORKER BEHIND A SHARED TABLET'S PAGE (`/x/pin`): what lets the page
 * open again without a signal, after somebody loaded it anew or the tablet
 * started again.
 *
 * It keeps the page and the bundle's files the page named, and nothing else:
 * no name, no tap, no answer of the door. The page is asked for from the
 * server first, and the kept one stands in when nothing is heard for three
 * seconds or the server fails. The bundle's files are named after what is in
 * them, so a kept one is the file.
 *
 * THE FILES OF ONE VERSION ARE ONE SET. The page says which files it runs
 * from; the page fetched anew is kept only when it runs from those. A tablet
 * left open over an update keeps what it has until it is loaded anew.
 *
 * It is a worker of its own, not the one of the pages people sign in to
 * (`offline/worker.ts`): that one keeps what the server lists for a person,
 * and empties itself when nobody is signed in. Nobody ever is, here.
 *
 * {@link PIN_WORKER_LEAVING} is served while the owner lets no page be kept
 * (`offline.pages`): it throws all of it away and leaves.
 */

/** The worker's own address. */
export const PIN_WORKER_PATH = '/x/pin/sw.js';
/** The one name the page's policy lets make a script's address (`trusted-types`), used for that address alone. */
export const PIN_WORKER_POLICY = 'adminium-pin-worker';

const SHARED = `/* SPDX-License-Identifier: MIT */
'use strict';
var KEPT = 'adminium-pin:1';
async function empty(except) {
  var names = await caches.keys();
  await Promise.all(names.filter(function (name) { return name.indexOf('adminium-pin:') === 0 && name !== except; }).map(function (name) { return caches.delete(name); }));
}
self.addEventListener('install', function () { self.skipWaiting(); });
`;

export const PIN_WORKER = `${SHARED}
var PAGE = '/x/pin';
var FILE = /^\\/x\\/assets\\/[A-Za-z0-9_-][A-Za-z0-9_.-]*$/;
var WAIT = 3000;
self.addEventListener('activate', function (event) {
  event.waitUntil(empty(KEPT).then(function () { return self.clients.claim(); }));
});

async function keep(named) {
  var files = Array.isArray(named) ? named.filter(function (one) { return typeof one === 'string' && FILE.test(one); }).slice(0, 200) : [];
  var page = await fetch(PAGE, { credentials: 'omit', cache: 'no-store', redirect: 'error' });
  if (!page.ok) return;
  var needs = (await page.clone().text()).match(/\\/x\\/assets\\/[A-Za-z0-9_.-]+/g) || [];
  /* A newer page than the one that asks: it is kept once it runs. */
  if (needs.length === 0 || needs.some(function (one) { return files.indexOf(one) === -1; })) return;
  var cache = await caches.open(KEPT);
  await Promise.all(files.map(async function (one) {
    if (await cache.match(one)) return;
    var file = await fetch(one, { credentials: 'omit' });
    if (!file.ok) throw new Error('not served: ' + one);
    await cache.put(one, file);
  }));
  await cache.put(PAGE, page);
  var held = await cache.keys();
  await Promise.all(held.filter(function (request) {
    var path = new URL(request.url).pathname;
    return path !== PAGE && files.indexOf(path) === -1;
  }).map(function (request) { return cache.delete(request); }));
}
self.addEventListener('message', function (event) {
  if (event.data && event.data.type === 'adminium-pin') event.waitUntil(keep(event.data.files).catch(function () {}));
});

async function pageOf(request) {
  var asked = fetch(request);
  try {
    var heard = await new Promise(function (resolve, reject) {
      setTimeout(reject, WAIT);
      asked.then(resolve, reject);
    });
    if (heard.status < 500) return heard;
    return (await caches.match(PAGE, { cacheName: KEPT })) || heard;
  } catch (error) {
    var held = await caches.match(PAGE, { cacheName: KEPT });
    if (!held) return asked;
    asked.catch(function () {});
    return held;
  }
}
self.addEventListener('fetch', function (event) {
  var request = event.request;
  if (request.method !== 'GET') return;
  var url = new URL(request.url);
  if (url.origin !== self.location.origin) return;
  if (request.mode === 'navigate') {
    if (url.pathname === PAGE) event.respondWith(pageOf(request));
  } else if (FILE.test(url.pathname)) {
    event.respondWith(caches.match(url.pathname, { cacheName: KEPT }).then(function (held) { return held || fetch(request); }));
  }
});
`;

export const PIN_WORKER_LEAVING = `${SHARED}
self.addEventListener('activate', function (event) {
  event.waitUntil(empty().then(function () { return self.registration.unregister(); }));
});
`;
