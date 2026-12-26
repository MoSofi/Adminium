// SPDX-License-Identifier: MIT
/**
 * What the kit's browser code may do, read from its source.
 *
 * The apps hold their own shipped code to these rules (no request to a host
 * they do not control, no real clock or dice, nothing of Node). Code an app
 * takes from this kit sits in `node_modules`, where no app's scan reaches, so
 * the kit holds its own browser source to the same rules here:
 *
 * - it names no address: every request goes to a path on the origin that
 *   served the page, so no `scheme://host` is ever written;
 * - only the staff connection and a side's start without a signal issue
 *   requests, with `fetch`, never with credentials for another origin (the
 *   boundary around a screen alone asks for the page it stands on, to see
 *   whether the server answers before it loads that page anew); one file
 *   registers a service worker, at an address of the same origin; nothing
 *   else beacons, opens a socket, navigates or imports a script from elsewhere;
 * - it reads no clock and rolls no dice: the apps derive every date from a
 *   moment they pass in, and the kit's code runs inside their screens (the
 *   offline queue alone rolls dice, for its retry keys, and the boundary
 *   around a screen alone reads the time, to load a page anew only so often);
 * - it imports nothing of Node, reads no `import.meta` and no `process`, and
 *   no package at all: the kit has no runtime dependency.
 *
 * Read over whatever browser source exists, so a new file is held as soon as
 * it is written.
 */
import { builtinModules } from 'node:module';
import { existsSync, readFileSync, readdirSync, statSync } from 'node:fs';
import { join, relative, sep } from 'node:path';
import { fileURLToPath } from 'node:url';

import { describe, expect, it } from 'vitest';

import { withoutComments } from '../src/testing/source.js';

const SRC = fileURLToPath(new URL('../src/', import.meta.url));
/** The modules that run in a browser: the rest (`vite`, `words`, `testing`, `cli`) are Node only. */
const BROWSER_ROOTS = ['staff', 'url.ts', 'embed.ts', 'offline.ts', 'offline', 'screens.ts', 'demo'];
/** Only the staff connection, and a staff side's start without a signal, speak to the server. */
const MAY_FETCH = /^(?:staff\/|offline\/side\.ts$)/;
/** The one file that registers the worker of a page that opens without a signal. */
const MAY_WORK = 'offline/worker.ts';
/** One request outside it, held to its exact words: the page's own address, before it is loaded anew. */
const OWN_PAGE = { file: 'screens.ts', call: "fetch(location.href.split('#')[0]!, { cache: 'no-store', credentials: 'same-origin' })" };
/** The offline queue makes a retry key per save and a name per file: the one place that needs a die. */
const MAY_ROLL: Record<string, string> = {
  'offline.ts': 'crypto.getRandomValues(), the same die',
  // A page loads itself anew at most once in ten minutes, and nothing the app derives hangs on it.
  'screens.ts': 'Date.now(), the real clock',
};

const walk = (path: string): string[] =>
  statSync(path).isDirectory() ? readdirSync(path).flatMap((entry) => walk(join(path, entry))) : [path];

const BROWSER = BROWSER_ROOTS.filter((root) => existsSync(join(SRC, root)))
  .flatMap((root) => walk(join(SRC, root)))
  .filter((file) => /\.(ts|tsx)$/.test(file) && !file.endsWith('.d.ts') && !file.includes('.test.'))
  .map((file) => ({ rel: relative(SRC, file).split(sep).join('/'), code: withoutComments(readFileSync(file, 'utf8')) }));

/* ── the nets, ported from the apps' own egress and purity rules ─────────────── */

/** URL namespaces, which are identifiers an SVG or XML document carries and nothing fetches. */
const NAMESPACE_ORIGINS = ['http://www.w3.org', 'https://www.w3.org'];

/** The base the same-origin check resolves a path against: `.invalid` never resolves (RFC 2606). */
const NEVER_FETCHED = ['http://same-origin.invalid'];

/** Every absolute or protocol-relative address in a text whose origin is not a namespace. */
function addressesIn(text: string): string[] {
  const out: string[] = [];
  for (const [match] of text.matchAll(/(?:[a-zA-Z][a-zA-Z0-9+.-]*:)?\/\/[^\s'"`()<>\\]+/g)) {
    const scheme = /^([a-zA-Z][a-zA-Z0-9+.-]*:)/.exec(match)?.[1] ?? '';
    const host = match.slice(scheme.length + 2).split(/[/?#]/)[0] ?? '';
    // `a // b` is not an address: one has a dot or an interpolation in its host.
    if (host === '' || !/[.]|\$\{/.test(host)) continue;
    if (NAMESPACE_ORIGINS.includes(`${scheme}//${host}`) || NEVER_FETCHED.includes(`${scheme}//${host}`)) continue;
    out.push(match);
  }
  return out;
}

/** APIs that exist to issue a request, written without a receiver so an alias does not hide them. */
const SENDERS: readonly { pattern: RegExp; means: string }[] = [
  { pattern: /(?<![\w$.])fetch\s*\(/, means: 'fetch()' },
  { pattern: /(?<![\w$.])(?:window|self|top|parent|globalThis)\s*\.\s*fetch\b/, means: 'fetch reached through a global' },
  { pattern: /(?<![\w$.'"`])(?<!typeof\s+)fetch(?![\w$])(?!\s*[?:(])/, means: 'fetch handed on' },
  { pattern: /XMLHttpRequest/, means: 'XMLHttpRequest' },
  { pattern: /WebSocket/, means: 'a WebSocket' },
  { pattern: /EventSource/, means: 'an EventSource' },
  { pattern: /sendBeacon/, means: 'sendBeacon()' },
  { pattern: /(?<![\w$.])new\s+Image\b/, means: 'new Image, an image beacon' },
  { pattern: /(?<![\w$.])new\s+Audio\b/, means: 'new Audio, an audio beacon' },
  { pattern: /(?<![\w$.])new\s+(?:Shared)?Worker\b/, means: 'a Worker, which fetches its own script' },
  { pattern: /serviceWorker/, means: 'a service worker' },
  { pattern: /importScripts/, means: 'importScripts()' },
  { pattern: /RTCPeerConnection/, means: 'WebRTC' },
  { pattern: /(?<![\w$.])new\s+FontFace\b/, means: 'FontFace, which loads a font by URL' },
  { pattern: /registerProtocolHandler/, means: 'registerProtocolHandler()' },
  { pattern: /(?<![\w$.])(?:window|self|top|parent|globalThis)\s*\.\s*open\s*\(/, means: 'window.open(), a navigation' },
  {
    pattern: /(?<![\w$.])(?:(?:window|self|top|parent|document|globalThis)\s*\.\s*)?location\s*\.\s*(?:assign|replace)\s*\(/,
    means: 'location.assign()/replace(), a navigation',
  },
  {
    pattern: /(?<![\w$.])(?:(?:window|self|top|parent|document|globalThis)\s*\.\s*)?location\s*\.\s*href\s*=(?!=)/,
    means: 'location.href = …, a navigation',
  },
  { pattern: /navigator\s*\.\s*(?:geolocation|connection)/, means: 'a navigator egress API' },
  { pattern: /credentials\s*:\s*['"]include['"]/, means: "credentials: 'include', which carries cookies to another origin" },
  { pattern: /mode\s*:\s*['"](?:no-)?cors['"]/, means: 'a cross-origin request mode' },
];
const FETCHES = ['fetch()', 'fetch reached through a global', 'fetch handed on'];

/** A dynamic `import()` of anything but a relative literal: a script from somewhere else. */
function foreignImportsIn(code: string): string[] {
  const out: string[] = [];
  for (const [, arg] of code.matchAll(/(?<![\w$.])import\s*\(\s*([^)]*)\)/g)) {
    const spec = (arg ?? '').trim();
    if (!/^(["'])\.{1,2}\/[^"']*\1$/.test(spec)) out.push(`import(${spec.slice(0, 60)})`);
  }
  return out;
}

/** A clock or a die: an answer that is not a function of the inputs. */
const IMPURITIES: readonly { pattern: RegExp; means: string }[] = [
  { pattern: /(?<![\w$.])Date\s*\.\s*now\s*\(/, means: 'Date.now(), the real clock' },
  { pattern: /new\s+Date\s*\(\s*\)/, means: 'new Date() with no argument, the real clock' },
  { pattern: /(?<![\w$])performance\s*\.\s*now\s*\(/, means: 'performance.now(), a clock under another name' },
  { pattern: /(?<![\w$.])Math\s*\.\s*random\s*\(/, means: 'Math.random(), a die' },
  { pattern: /(?<![\w$])crypto\s*\.\s*randomUUID/, means: 'crypto.randomUUID(), a die that looks like an identifier' },
  { pattern: /(?<![\w$])crypto\s*\.\s*getRandomValues/, means: 'crypto.getRandomValues(), the same die' },
];

const NODE_BUILTINS = new Set(builtinModules.flatMap((name) => [name, `node:${name}`]));

/** Every module a source imports or re-exports for its values (a type-only import is erased). */
function valueImportsIn(code: string): string[] {
  const out: string[] = [];
  for (const [statement, , spec] of code.matchAll(/(?:^|[;\n])\s*(?:import|export)\b([^;'"`]*?)\bfrom\s*['"]([^'"]+)['"]/g)) {
    if (/^\s*(?:import|export)\s+type\b/.test(statement.replace(/^[;\n]/, ''))) continue;
    out.push(spec ?? '');
  }
  for (const [, spec] of code.matchAll(/(?:^|[;\n])\s*import\s*['"]([^'"]+)['"]/g)) out.push(spec ?? '');
  return out;
}

/** What makes a browser module reach for Node or for the build. */
function nodeUseIn(code: string): string[] {
  const out = valueImportsIn(code)
    .filter((spec) => NODE_BUILTINS.has(spec) || NODE_BUILTINS.has(spec.split('/')[0] ?? ''))
    .map((spec) => `imports ${spec}`);
  if (/(?<![\w$.])require\s*\(/.test(code)) out.push('require()');
  if (/(?<![\w$.])process\s*\./.test(code)) out.push('process');
  if (/(?<![\w$.])(?:Buffer|__dirname|__filename)\b/.test(code)) out.push('a Node global');
  if (/\bimport\s*\.\s*meta\b/.test(code)) out.push('import.meta, which only the app reads');
  return out;
}

const sendersIn = (code: string) => SENDERS.filter((s) => s.pattern.test(code)).map((s) => s.means);
const impuritiesIn = (code: string) => IMPURITIES.filter((s) => s.pattern.test(code)).map((s) => s.means);
const packagesIn = (code: string) => valueImportsIn(code).filter((spec) => !spec.startsWith('./') && !spec.startsWith('../'));

/* ── the kit's browser source ─────────────────────────────────────────────── */

describe("the kit's browser code reaches only the origin that served it", () => {
  it('reads every browser module, so an empty result is never a pass', () => {
    expect(existsSync(join(SRC, 'url.ts')) && existsSync(join(SRC, 'embed.ts'))).toBe(true);
    expect(BROWSER.some((f) => f.rel.startsWith('staff/'))).toBe(true);
    expect(BROWSER.some((f) => f.rel.startsWith('demo/'))).toBe(true);
  });

  it('names no address: every request is a path on the same origin', () => {
    expect(BROWSER.flatMap((f) => addressesIn(f.code).map((a) => `${f.rel} → ${a}`))).toEqual([]);
  });

  it('issues requests only from the staff connection and a side\'s start, with fetch and nothing else', () => {
    const offenders = BROWSER.flatMap((f) =>
      sendersIn(f.rel === OWN_PAGE.file ? f.code.replace(OWN_PAGE.call, '') : f.code)
        .filter((means) => !(MAY_FETCH.test(f.rel) && FETCHES.includes(means)) && !(f.rel === MAY_WORK && means === 'a service worker'))
        .map((means) => `${f.rel} → ${means}`),
    );
    expect(offenders).toEqual([]);
  });

  it('imports no script from elsewhere, and no package at all', () => {
    const offenders = BROWSER.flatMap((f) => [
      ...foreignImportsIn(f.code).map((spec) => `${f.rel} → ${spec}`),
      ...packagesIn(f.code).map((spec) => `${f.rel} → imports ${spec}, and the kit has no runtime dependency`),
    ]);
    expect(offenders).toEqual([]);
  });

  it('reads no real clock and rolls no dice', () => {
    expect(BROWSER.flatMap((f) => impuritiesIn(f.code).filter((means) => means !== MAY_ROLL[f.rel]).map((means) => `${f.rel} → ${means}`))).toEqual([]);
  });

  it('uses nothing of Node, and reads no import.meta or process', () => {
    expect(BROWSER.flatMap((f) => nodeUseIn(f.code).map((use) => `${f.rel} → ${use}`))).toEqual([]);
  });
});

/* ── the nets refuse what they are for ────────────────────────────────────── */

describe('the nets refuse what they are for', () => {
  it('finds an address, a protocol-relative one and an interpolated host, and lets a namespace and a path pass', () => {
    expect(addressesIn('fetch("https://tracker.example.net/p")')).toEqual(['https://tracker.example.net/p']);
    expect(addressesIn('img.src = "//cdn.example.com/x.gif"')).toEqual(['//cdn.example.com/x.gif']);
    expect(addressesIn('const u = `https://${host}/p`')).toEqual(['https://${host}/p']);
    expect(addressesIn('<svg xmlns="http://www.w3.org/2000/svg">; fetch("/api/v1/data"); a // b')).toEqual([]);
  });

  it('finds every sender, and tells fetch from a prefetch or a fetch option', () => {
    const planted = `
      const img = new Image();
      navigator.sendBeacon(endpoint, payload);
      const ws = new WebSocket(url);
      window.location.assign(next);
      globalThis.fetch.bind(globalThis);
      send(url, { credentials: 'include', mode: 'cors' });
    `;
    expect(sendersIn(planted)).toEqual([
      'fetch reached through a global',
      'a WebSocket',
      'sendBeacon()',
      'new Image, an image beacon',
      'location.assign()/replace(), a navigation',
      "credentials: 'include', which carries cookies to another origin",
      'a cross-origin request mode',
    ]);
    expect(sendersIn('const send = opts.fetchImpl ?? fetch;')).toEqual(['fetch handed on']);
    expect(sendersIn('prefetch(x); refetch(); type T = { fetch?: typeof fetch }; const fetchImpl = 1;')).toEqual([]);
    expect(sendersIn("fetch(path, { credentials: 'same-origin' })")).toEqual(['fetch()']);
  });

  it('lets a relative import() pass, and nothing else', () => {
    expect(foreignImportsIn('import("./lazy.js"); import(\'../x.js\')')).toEqual([]);
    expect(foreignImportsIn('import(entry); import("https://x.example/k.js")')).toEqual([
      'import(entry)',
      'import("https://x.example/k.js")',
    ]);
  });

  it('finds a clock and a die, and lets a pinned date pass', () => {
    expect(impuritiesIn('export const zz = { at: performance.now(), id: crypto.randomUUID() };')).toHaveLength(2);
    expect(impuritiesIn('Date.now(); new Date(); Math.random(); crypto.getRandomValues(a);')).toHaveLength(4);
    expect(impuritiesIn('new Date(Date.UTC(2026, 7, 5)); new Date(iso); clock.now();')).toEqual([]);
  });

  it('finds Node, the build and a package, and lets a type-only import pass', () => {
    const planted = [
      "import { readFileSync } from 'node:fs';",
      "import path from 'path';",
      "import 'node:process';",
      "export { join } from 'node:path';",
      "import type { Plugin } from 'vite';",
      "export type { X } from 'node:url';",
      "import { useState } from 'react';",
      "import { configBase } from './config.js';",
      'const base = import.meta.env.BASE_URL;',
      'const k = process.env.KEY; const b = Buffer.from(k); const m = require("x");',
    ].join('\n');
    expect(nodeUseIn(planted)).toEqual([
      'imports node:fs',
      'imports path',
      'imports node:path',
      'imports node:process',
      'require()',
      'process',
      'a Node global',
      'import.meta, which only the app reads',
    ]);
    expect(packagesIn(planted)).toEqual(['node:fs', 'path', 'node:path', 'react', 'node:process']);
  });

  it('reads the code, not the prose: a rule quoted in a comment is no finding', () => {
    const code = withoutComments('/* fetch("https://x.example") Date.now() */\n// new Image() import.meta.env\nexport {};');
    expect([...addressesIn(code), ...sendersIn(code), ...impuritiesIn(code), ...nodeUseIn(code)]).toEqual([]);
  });
});
