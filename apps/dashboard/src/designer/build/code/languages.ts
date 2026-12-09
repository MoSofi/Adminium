// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The language of a file, by its ending. Only the language objects are taken
 * from the packages: their bundled setups bring completion, lint and HTML,
 * which this editor does not have and would triple its weight for.
 *
 * The app's own code (TypeScript, JavaScript, JSON) is read in every project,
 * so its languages come with the editor. A stylesheet (a skin's or a site's)
 * and a Markdown note are opened in some projects only: their parsers are
 * fetched with the first such file, which is shown as plain text until they
 * arrive, and they stay for every later one.
 */
import { javascriptLanguage, jsxLanguage, tsxLanguage, typescriptLanguage } from '@codemirror/lang-javascript';
import { jsonLanguage } from '@codemirror/lang-json';
import type { Language } from '@codemirror/language';
import type { Extension } from '@codemirror/state';

interface Kind {
  ending: RegExp;
  name: string;
  /** With the editor. */
  language?: Language;
  /** Fetched when first needed, then kept. */
  load?: () => Promise<Language>;
}

const loaded = new Map<string, Promise<Language>>();
const ready = new Map<string, Language>();

const KINDS: readonly Kind[] = [
  { ending: /\.tsx$/i, name: 'typescript', language: tsxLanguage },
  { ending: /\.jsx$/i, name: 'javascript', language: jsxLanguage },
  { ending: /\.ts$/i, name: 'typescript', language: typescriptLanguage },
  { ending: /\.(mjs|js)$/i, name: 'javascript', language: javascriptLanguage },
  { ending: /\.css$/i, name: 'css', load: async () => (await import('@codemirror/lang-css')).cssLanguage },
  { ending: /\.json$/i, name: 'json', language: jsonLanguage },
  { ending: /\.md$/i, name: 'markdown', load: async () => (await import('./markdown.js')).markdownLanguage },
];

const kindOf = (path: string): Kind | undefined => KINDS.find((kind) => kind.ending.test(path));

/** The language's name for a path, or null for plain text. */
export function languageName(path: string): string | null {
  return kindOf(path)?.name ?? null;
}

/** The language a file is drawn in now: plain text while a fetched one is still on its way. */
export function languageFor(path: string): Extension {
  const kind = kindOf(path);
  return kind?.language ?? (kind === undefined ? undefined : ready.get(kind.name)) ?? [];
}

/** The language a file still waits for, fetched once for every file of its kind; null when it needs none. */
export function languageToLoad(path: string): Promise<Language> | null {
  const kind = kindOf(path);
  if (kind?.load === undefined || ready.has(kind.name)) return null;
  let pending = loaded.get(kind.name);
  if (pending === undefined) {
    const name = kind.name;
    pending = kind.load().then((language) => {
      ready.set(name, language);
      return language;
    });
    // A failed fetch is tried again with the next file; this one stays plain text.
    pending.catch(() => loaded.delete(name));
    loaded.set(name, pending);
  }
  return pending;
}
