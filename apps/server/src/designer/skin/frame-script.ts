// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE FRAMED SKIN PREVIEW'S HELPER: the first script of a shop's page when
 * the Designer shows a skin session's draft on the preview's own address
 * (`designer/preview.ts`, `plugins/surfaces.ts`).
 *
 * It carries the kit's DOM checks (`AdminiumSkinKitDom`, the one-file build
 * of `@adminium/skin-kit/testing/dom`) and a few lines that:
 *  - read the page as a shopper's browser draws it (`renderedProblems`) once
 *    it settles, and again after it changes, and post what they found to the
 *    Designer's window, the one origin named on the script tag;
 *  - take the Designer's view from it: light or dark (`data-theme` on
 *    `<html>`, as the kit's loader reads it), the language the browser
 *    claims (set before the shop's own code asks, so the page is loaded
 *    again), and the catalog's stricter levels. The view is kept for this
 *    tab in `sessionStorage`; a language the shopper picked inside the shop
 *    is the shop's to keep, and wins.
 *
 *  - read the page into a skin when the Designer asks (`adminium:skin-copy`):
 *    a frame served wearing one of the app's built-in looks, while a skin
 *    starts as a copy of it (`copy-look.ts`), waits until the app says it
 *    wears the look (`data-look` on `<html>`, at most 10 seconds), runs the
 *    kit's `readBuiltInSkin` on itself and posts the copy back
 *    (`adminium:skin-copied`: the skin, its files base64, what it could not
 *    take; or an error).
 *
 * Nothing in it is anyone's data: the page's own words, measured, go to the
 * Designer that framed it, and nowhere else.
 */
import { domScript } from '@adminium/skin-kit/testing';

/** The message the frame posts: `type` is {@link FRAME_REPORT}. */
export const FRAME_REPORT = 'adminium:skin-frame';
/** The message the Designer posts to the frame: `type` is {@link FRAME_VIEW}. */
export const FRAME_VIEW = 'adminium:skin-view';
/** The Designer asks the frame to read the look it wears: `{ type, look: { id, name, author }, contract }`. */
export const FRAME_COPY = 'adminium:skin-copy';
/** The frame's answer: `{ type, look, skin, files, losses }`, or `{ type, look, error, words? }`. */
export const FRAME_COPIED = 'adminium:skin-copied';
/** How long the frame waits for the app to say it wears the look. */
export const LOOK_WAIT_MS = 10_000;

const DRIVER = `
(function () {
  'use strict';
  var me = document.currentScript;
  var parentOrigin = me ? me.getAttribute('data-parent') : null;
  if (!parentOrigin || window.parent === window) return;
  var KEY = 'adminium-skin-frame';
  var view = {};
  try { view = JSON.parse(sessionStorage.getItem(KEY) || '{}') || {}; } catch (e) { view = {}; }
  if (typeof view.lang === 'string' && /^[a-z]{2,3}(-[A-Za-z0-9]{2,8}){0,3}$/.test(view.lang)) {
    var lang = view.lang;
    try {
      Object.defineProperty(Navigator.prototype, 'language', { configurable: true, get: function () { return lang; } });
      Object.defineProperty(Navigator.prototype, 'languages', { configurable: true, get: function () { return [lang]; } });
    } catch (e) { /* the browser's own list stays */ }
  }
  function applyTheme() {
    var root = document.documentElement;
    if (view.theme === 'light' || view.theme === 'dark') root.setAttribute('data-theme', view.theme);
  }
  applyTheme();
  var timer = 0;
  var sent = '';
  function clip(value, most) { return String(value == null ? '' : value).slice(0, most); }
  function report() {
    timer = 0;
    var kit = window.AdminiumSkinKitDom;
    var found = [];
    var ran = false;
    try {
      if (kit && document.body) { found = kit.renderedProblems(document, view.profile === 'catalog' ? 'catalog' : 'private'); ran = true; }
    } catch (e) { found = []; }
    var root = document.documentElement;
    var message = {
      type: '${FRAME_REPORT}',
      path: clip(location.pathname + location.search, 500),
      rules: document.querySelector('[data-kit-rules-main]') !== null,
      skinned: root.hasAttribute('data-kit-skin'),
      ran: ran,
      theme: root.getAttribute('data-theme') === 'dark' || (root.getAttribute('data-theme') !== 'light' && window.matchMedia('(prefers-color-scheme: dark)').matches) ? 'dark' : 'light',
      lang: clip(root.getAttribute('lang'), 35),
      look: clip(root.getAttribute('data-look'), 40),
      findings: found.slice(0, 60).map(function (f) { return { level: clip(f.level, 12), code: clip(f.code, 60), where: clip(f.where, 200), words: clip(f.words, 400) }; })
    };
    var text = JSON.stringify(message);
    if (text === sent) return;
    sent = text;
    window.parent.postMessage(message, parentOrigin);
  }
  var waitingSince = 0;
  function soon() {
    // A page that never settles (a carousel) is still read, at most every 3 seconds.
    var now = Date.now();
    if (!timer) waitingSince = now;
    if (timer && now - waitingSince > 3000) return;
    if (timer) clearTimeout(timer);
    timer = setTimeout(report, 700);
  }
  var copying = false;
  function toBase64(bytes) {
    var text = '';
    for (var i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode.apply(null, bytes.subarray(i, i + 0x8000));
    return btoa(text);
  }
  function wearing(id) {
    var root = document.documentElement;
    return root.getAttribute('data-look') === id || root.getAttribute('data-skin') === id;
  }
  function copyLook(data) {
    var look = data.look && typeof data.look === 'object' ? data.look : {};
    var id = typeof look.id === 'string' ? look.id : '';
    function answer(message) {
      message.type = '${FRAME_COPIED}';
      message.look = id;
      window.parent.postMessage(message, parentOrigin);
    }
    var kit = window.AdminiumSkinKitDom;
    if (copying) return;
    if (!kit || typeof kit.readBuiltInSkin !== 'function' || !/^[a-z][a-z0-9-]{0,39}$/.test(id) || !data.contract || typeof data.contract !== 'object') { answer({ error: 'unreadable' }); return; }
    copying = true;
    var since = Date.now();
    (function wait() {
      if (!wearing(id)) {
        if (Date.now() - since > ${String(LOOK_WAIT_MS)}) { copying = false; answer({ error: 'not-worn' }); return; }
        setTimeout(wait, 200);
        return;
      }
      var page = {
        url: function () { return location.href; },
        evaluate: function (fn, arg) { return Promise.resolve().then(function () { return fn(arg); }); }
      };
      kit.readBuiltInSkin(page, { contract: data.contract, from: clip(look.name || id, 60), fromAuthor: clip(look.author, 80) }).then(function (copy) {
        var files = {};
        copy.files.forEach(function (bytes, path) { files[path] = toBase64(bytes); });
        copying = false;
        answer({ skin: copy.skin, files: files, losses: copy.losses.slice(0, 200).map(function (loss) { return clip(loss, 1000); }) });
      }, function (error) {
        copying = false;
        answer({ error: 'failed', words: clip(error && error.message, 300) });
      });
    })();
  }
  window.addEventListener('message', function (event) {
    if (event.origin !== parentOrigin || event.source !== window.parent) return;
    var data = event.data;
    if (data && data.type === '${FRAME_COPY}') { copyLook(data); return; }
    if (!data || data.type !== '${FRAME_VIEW}') return;
    var next = {
      theme: data.theme === 'light' || data.theme === 'dark' ? data.theme : 'auto',
      lang: typeof data.lang === 'string' ? data.lang.slice(0, 35) : '',
      profile: data.profile === 'catalog' ? 'catalog' : 'private'
    };
    var reload = next.lang !== (view.lang || '');
    view = next;
    try { sessionStorage.setItem(KEY, JSON.stringify(view)); } catch (e) { /* this load only */ }
    if (reload) { location.reload(); return; }
    if (view.theme === 'auto') document.documentElement.removeAttribute('data-theme'); else applyTheme();
    sent = '';
    soon();
  });
  function watch() {
    soon();
    new MutationObserver(soon).observe(document.documentElement, { subtree: true, childList: true, attributes: true, characterData: true });
  }
  if (document.readyState === 'complete') watch(); else window.addEventListener('load', watch);
})();
`;

/** The script: the kit's DOM checks, then the driver. */
export function skinFrameScript(): string {
  return `${domScript()}\n${DRIVER}`;
}
