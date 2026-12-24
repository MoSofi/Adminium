// SPDX-License-Identifier: MIT
/**
 * Vite 7 config for the dashboard SPA.
 *
 * Dev: `/api` and `/ws` proxy to the Fastify server on :4600 (its default
 * ADMINIUM_PORT) so cookies stay same-origin. Prod: `vite build` emits to
 * `dist/`; `apps/server`'s static plugin serves it when `buildServer()` gets
 * `staticRoot: 'apps/dashboard/dist'` (SPA fallback included) — see
 * apps/server/src/plugins/static.ts.
 */
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

import tailwindcss from '@tailwindcss/vite';
import react from '@vitejs/plugin-react';
import { defineConfig, type Plugin } from 'vite';

const here = dirname(fileURLToPath(import.meta.url));

/**
 * The kit for an app's own screens (src/kit-host/): a further entry of this
 * same build, so the React that draws its parts is the very file the
 * dashboard loads, not a second copy, and a part that is heavy on both sides
 * (the map engine) can only ever be one file.
 *
 * Its own files go under `assets/kit/` with a hash in each name; what they
 * share with the dashboard stays where the dashboard has it. `kit.json` says
 * which file is the door, since nobody can guess a hash: the server reads it
 * and tells a staff side through its config.
 *
 * `styles` there lists every sheet of the kit: the one all parts stand on
 * (src/kit-host/kit.css, told by the names it alone defines) first, then one
 * per part that has its own. The kit loads them itself as parts are mounted;
 * the list is for a page that wants them fetched early.
 */
const KIT_SOURCE = '/src/kit-host/';
const inKit = (id: string): boolean => id.replaceAll('\\', '/').includes(KIT_SOURCE);
/** A name only the kit's base sheet defines (src/kit-host/kit.css). */
const KIT_BASE_MARK = '--adm-kit-surface:';

function kitManifest(): Plugin {
  return {
    name: 'adminium-kit-manifest',
    apply: 'build',
    generateBundle(_options, bundle) {
      const files = Object.values(bundle);
      const entry = files.find((file) => file.type === 'chunk' && file.isEntry && file.name === 'kit');
      if (entry === undefined) this.error('The kit entry (src/kit-host/index.ts) is not in the build.');
      const sheets = files.filter((file) => file.type === 'asset' && file.fileName.startsWith('assets/kit/') && file.fileName.endsWith('.css'));
      const isBase = (file: (typeof sheets)[number]): boolean => file.type === 'asset' && String(file.source).includes(KIT_BASE_MARK);
      if (sheets.filter(isBase).length !== 1) this.error(`The kit must have exactly one base sheet (the one defining ${KIT_BASE_MARK}); found ${String(sheets.filter(isBase).length)} among ${String(sheets.length)}.`);
      const styles = [...sheets.filter(isBase), ...sheets.filter((file) => !isBase(file)).sort((a, b) => a.fileName.localeCompare(b.fileName))].map((file) => file.fileName.slice('assets/kit/'.length));
      this.emitFile({
        type: 'asset',
        fileName: 'assets/kit/kit.json',
        source: `${JSON.stringify({ contract: 1, entry: entry.fileName.slice('assets/kit/'.length), styles })}\n`,
      });
    },
  };
}

/**
 * What a phone may keep of this build, as `offline.json` beside index.html:
 * the server reads it, hashes each file and hands a phone the list
 * (apps/server/src/offline/). The build is some eighty megabytes, and only it
 * knows which of its files a page needs.
 *
 * `page` is what an add-on's own page needs of the dashboard: the entry, and
 * everything the modules in {@link OFFLINE_ROOTS} pull in. `kit` is what an
 * app's own screens need of the kit. A module that is only ever fetched on
 * demand (`import()`) is in the list only when it is a root itself; those of
 * one language are listed under it, so a phone keeps the reader's alone. The
 * map is in neither: its pictures come from a map server, which a phone
 * without a signal can't reach.
 */
const OFFLINE_ROOTS = [
  '/src/add-ons/AddOnPageHost.tsx',
  '/src/add-ons/runtime.ts',
  '/src/add-ons/data-kit/index.ts',
  '/src/offline/open.ts',
  '/src/offline/page.ts',
  '/src/offline/KeptShell.tsx',
  '/src/add-ons/deviceSaves.ts',
  '/src/pages/toastStack.ts',
  '/src/app/refusalWords.ts',
  '/src/i18n/overrides.ts',
] as const;
/** The English that comes after the first load: what an English reader sees, and what stands behind every other language. */
const OFFLINE_ENGLISH = /\/packages\/i18n\/(?:src|dist)\/resources\/en-us\/(ui|common|errors)-deferred\.[jt]s$/;
/** The parts a phone's page is built of; the rest of the kit works on the server's rows and is of no use without it. */
const OFFLINE_PARTS = ['mentions', 'signature', 'photos', 'offline'].map((part) => `/src/kit-host/parts/${part}.tsx`);
/** The words those pages and parts read: the namespaces fetched per language, and the kit's own file of each. */
const OFFLINE_WORDS = /\/packages\/i18n\/(?:src|dist)\/resources\/([a-z]{2}-[a-z]{2})\/(common|ui|generated|errors|addOns)\.[jt]s$/;
const KIT_WORDS = /\/src\/kit-host\/words\/([a-z]{2}-[A-Z]{2})\.ts$/;
const LOCALE_TAG = (folder: string): string => folder.replace(/-([a-z]{2})$/, (_, region: string) => `-${region.toUpperCase()}`);

function offlineManifest(): Plugin {
  return {
    name: 'adminium-offline-manifest',
    apply: 'build',
    // After every sheet and chunk has its last name.
    enforce: 'post',
    generateBundle(_options, bundle) {
      type Chunk = Extract<(typeof bundle)[string], { type: 'chunk' }> & { viteMetadata?: { importedCss: Set<string>; importedAssets: Set<string> } };
      const chunks = Object.values(bundle).filter((file): file is Chunk => file.type === 'chunk');
      const holding = (id: (module: string) => boolean): Chunk[] => chunks.filter((chunk) => chunk.moduleIds.some((module) => id(module.replaceAll('\\', '/'))));
      const closure = (from: readonly Chunk[]): Set<string> => {
        const names = new Set<string>();
        const visit = (chunk: Chunk): void => {
          if (names.has(chunk.fileName)) return;
          names.add(chunk.fileName);
          for (const name of chunk.viteMetadata?.importedCss ?? []) names.add(name);
          for (const name of chunk.viteMetadata?.importedAssets ?? []) names.add(name);
          for (const name of chunk.imports) {
            const next = bundle[name];
            if (next?.type === 'chunk') visit(next);
          }
        };
        from.forEach(visit);
        return names;
      };
      const roots = (wanted: readonly string[]): Chunk[] =>
        wanted.flatMap((source) => {
          const found = holding((module) => module.endsWith(source));
          if (found.length === 0) this.error(`offline.json: ${source} is in no chunk of the build.`);
          return found;
        });
      const byLocale = (pattern: RegExp, tag: (found: string) => string, base: ReadonlySet<string>): Record<string, string[]> => {
        const out: Record<string, Set<string>> = {};
        for (const chunk of chunks) {
          for (const module of chunk.moduleIds) {
            const found = pattern.exec(module.replaceAll('\\', '/'));
            if (found === null) continue;
            const names = (out[tag(found[1]!)] ??= new Set());
            for (const name of closure([chunk])) if (!base.has(name)) names.add(name);
          }
        }
        return Object.fromEntries(Object.entries(out).sort(([a], [b]) => a.localeCompare(b)).map(([locale, names]) => [locale, [...names].sort()]));
      };
      const entry = (name: string): Chunk => chunks.find((chunk) => chunk.isEntry && chunk.name === name) ?? this.error(`offline.json: the build has no entry "${name}".`);
      const english = holding((module) => OFFLINE_ENGLISH.test(module));
      if (english.length === 0) this.error('offline.json: the English that comes after the first load is in no chunk of the build.');
      const page = closure([entry('index'), ...roots([...OFFLINE_ROOTS, ...OFFLINE_PARTS]), ...english]);
      const kit = closure([entry('kit'), ...roots(OFFLINE_PARTS)]);
      const merged = (...all: Record<string, string[]>[]): Record<string, string[]> => {
        const out: Record<string, string[]> = {};
        for (const one of all) for (const [locale, names] of Object.entries(one)) out[locale] = [...new Set([...(out[locale] ?? []), ...names])].sort();
        return out;
      };
      const kitWords = (base: ReadonlySet<string>) => byLocale(KIT_WORDS, (tag) => tag, base);
      this.emitFile({
        type: 'asset',
        fileName: 'offline.json',
        source: `${JSON.stringify({
          contract: 1,
          page: { files: [...page].sort(), locales: merged(byLocale(OFFLINE_WORDS, LOCALE_TAG, page), kitWords(page)) },
          kit: { files: [...kit].sort(), locales: kitWords(kit) },
        })}\n`,
      });
    },
  };
}

/**
 * A library's own sheet, held under the kit's wrapper: a stylesheet imported
 * with `?kit-scoped` (the map library's, by src/kit-host/parts/map.tsx) has
 * every rule of it put inside `.adm-kit { … }`, so `.maplibregl-map` becomes
 * `.adm-kit .maplibregl-map` and the sheet, like every sheet of the kit,
 * styles nothing of the app's own page. `@keyframes` cannot stand inside a
 * rule, so they are lifted out; they are names, and paint nothing alone.
 */
const KIT_SCOPED = /\.css\?kit-scoped$/;
const KEYFRAMES = /@keyframes\s+[\w-]+\s*\{(?:[^{}]*\{[^{}]*\})*[^{}]*\}/g;

function kitScopedSheet(): Plugin {
  return {
    name: 'adminium-kit-scoped-sheet',
    enforce: 'pre',
    transform(code, id) {
      if (!KIT_SCOPED.test(id)) return null;
      const frames = code.match(KEYFRAMES) ?? [];
      return { code: `${frames.join('\n')}\n.adm-kit {\n${code.replace(KEYFRAMES, '')}\n}\n`, map: null };
    },
  };
}

/**
 * Backend the dev server proxies to. Defaults to :4600, so nothing changes
 * without the override — it exists so the live source can be pointed at an
 * alternate instance (the throwaway `e2e-app` on :4620, a colleague's box)
 * without editing this file. `ADMINIUM_DEV_PORT` does the same for the SPA.
 */
const API_HOST = process.env.ADMINIUM_DEV_API ?? '127.0.0.1:4600';

export default defineConfig({
  plugins: [react(), kitScopedSheet(), tailwindcss(), kitManifest(), offlineManifest()],
  server: {
    port: Number(process.env.ADMINIUM_DEV_PORT ?? 5173),
    proxy: {
      '/api': { target: `http://${API_HOST}`, changeOrigin: false },
      '/ws': { target: `ws://${API_HOST}`, ws: true },
      // Installed apps' own screens are served by the server, not by this SPA.
      '/apps': { target: `http://${API_HOST}`, changeOrigin: false },
    },
  },
  build: {
    outDir: 'dist',
    sourcemap: true,
    rollupOptions: {
      input: { index: join(here, 'index.html'), kit: join(here, 'src/kit-host/index.ts') },
      // The kit's entry is imported by other people's code: what it exports must stay exported.
      preserveEntrySignatures: 'exports-only',
      output: {
        entryFileNames: (chunk) => (chunk.name === 'kit' ? 'assets/kit/kit-[hash].js' : 'assets/[name]-[hash].js'),
        // A chunk holding any of the kit's own modules is the kit's: nothing of the dashboard reaches them.
        chunkFileNames: (chunk) => (chunk.moduleIds.some(inKit) ? 'assets/kit/[name]-[hash].js' : 'assets/[name]-[hash].js'),
        // The kit's sheet is told by its wrapper class, which no sheet of the dashboard names.
        assetFileNames: (asset) =>
          asset.names.some((name) => name.endsWith('.css')) && String(asset.source).includes('.adm-kit') ? 'assets/kit/[name]-[hash][extname]' : 'assets/[name]-[hash][extname]',
      },
    },
  },
});
