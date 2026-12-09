// SPDX-License-Identifier: MIT
/**
 * React in a test page, with no bundler: the CommonJS builds of react and
 * react-dom packed into one classic script (a tiny `require` of its own), and
 * an ES module for each name the kit's `dist/` imports, mapped by the page's
 * import map. Development builds, as an app's own tests run them.
 */
import { readFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';

const here = createRequire(import.meta.url);

/** The names the kit's React parts import, and where the page serves each. */
export const REACT_MODULES = { react: '/vendor/react.mjs', 'react/jsx-runtime': '/vendor/react-jsx-runtime.mjs', 'react-dom/client': '/vendor/react-dom-client.mjs' } as const;

/** One classic script that defines `window.__kitRequire(name)` for each of `REACT_MODULES`. */
export function reactScript(): string {
  const ids = new Map<string, number>();
  const defs: string[] = [];
  const pack = (file: string): number => {
    const known = ids.get(file);
    if (known !== undefined) return known;
    const id = ids.size;
    ids.set(file, id);
    defs.push('');
    const source = readFileSync(file, 'utf8');
    const resolve = createRequire(file);
    const deps: Record<string, number> = {};
    for (const [, spec] of source.matchAll(/require\(['"]([^'"]+)['"]\)/g)) if (spec !== undefined) deps[spec] ??= pack(resolve.resolve(spec));
    defs[id] = `${String(id)}: [function (module, exports, require, process) {\n${source}\n}, ${JSON.stringify(deps)}]`;
    return id;
  };
  const entries = Object.fromEntries(Object.keys(REACT_MODULES).map((name) => [name, pack(here.resolve(name))]));
  return `(() => {
const defs = {${defs.join(',\n')}};
const cache = {};
const process = { env: { NODE_ENV: 'development' } };
function load(id) {
  if (cache[id]) return cache[id].exports;
  const module = { exports: {} };
  cache[id] = module;
  const [fn, deps] = defs[id];
  fn(module, module.exports, (spec) => load(deps[spec]), process);
  return module.exports;
}
const entries = ${JSON.stringify(entries)};
window.__kitRequire = (name) => load(entries[name]);
})();`;
}

/** The ES module served for one of `REACT_MODULES`: its default and every named export. */
export function reactModule(name: keyof typeof REACT_MODULES): string {
  const keys = Object.keys(here(name) as object).filter((key) => key !== 'default' && /^[A-Za-z_$][\w$]*$/.test(key));
  return `const m = window.__kitRequire(${JSON.stringify(name)});\nexport default m;\nexport const { ${keys.join(', ')} } = m;\n`;
}

/** The site format the kit draws pages with (`@adminium/site`, kit 1.3), served from its own `dist/` under `/vendor/site/`. */
export const SITE_MODULES = { '@adminium/site': '/vendor/site/index.js', '@adminium/site/render': '/vendor/site/render/index.js', '@adminium/site/v1': '/vendor/site/v1-check.js' } as const;

const SITE_DIST = dirname(here.resolve('@adminium/site'));

/** A file of the site format's `dist/` for a path under `/vendor/site/`; null for any other path, or one outside it. */
export function siteModule(path: string): string | null {
  if (!path.startsWith('/vendor/site/')) return null;
  const file = join(SITE_DIST, path.slice('/vendor/site/'.length));
  if (!file.startsWith(SITE_DIST)) return null;
  try {
    return readFileSync(file, 'utf8');
  } catch {
    return null;
  }
}

/** The import map that sends the kit's bare imports to those modules. */
export function importMap(): string {
  return `<script type="importmap">${JSON.stringify({ imports: { ...REACT_MODULES, ...SITE_MODULES } })}</script>`;
}
