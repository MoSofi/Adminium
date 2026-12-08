// SPDX-License-Identifier: MIT
/**
 * "COPY THIS SKIN": the start of a data skin, read from a released app's
 * customer side wearing one of its built-in skins.
 *
 * A built-in skin is React code inside the app; a copy can't take that. What
 * it can take is what the browser shows:
 *  - the tokens, light and dark, as the page computes them (colours read back
 *    as #rrggbb, so a `color-mix()` or a `var()` in the app's sheet becomes
 *    the colour it paints);
 *  - the faces its face tokens name, with the `@font-face` files the build
 *    serves and the OFL text served beside each (`OFL-<Family>.txt`), never a
 *    face the app owns;
 *  - nothing of its drawings: every slot starts empty, so the app draws it in
 *    the copied tokens until the author redraws it as blocks.
 * What can't be taken is named in `losses`, so the author knows what the copy
 * is missing before starting. A file over the kit's caps (`sizeCap`, at most
 * `SIZE_CAPS.files` files and `SIZE_CAPS.total` bytes) is left out and named
 * there too.
 *
 * It drives a page already showing the skin: a Playwright page from Node, or
 * the page itself (`evaluate: (fn, arg) => fn(arg)`, as the Designer's framed
 * preview runs it from `@adminium/skin-kit/testing/dom`).
 */
import { reservedFamilies, type SkinContract } from './contract.js';
import { faceList } from './face.js';
import { COLOR_TOKENS, FACE_TOKENS, familyKey, GENERIC_FACES, needsBothThemes, SKIN_TOKENS, tokenValueProblem } from './tokens.js';
import { SIZE_CAPS, sizeCap, validateSkin, type Face, type SkinPackage } from './validate.js';

/** The slice of a Playwright page this needs. */
export interface ReadPage {
  url(): string;
  evaluate<R, A>(fn: (arg: A) => R | Promise<R>, arg: A): Promise<R>;
}

export interface ReadBuiltInOptions {
  /** The app's contract (its `skin-contract.json`). */
  contract: SkinContract;
  /** The built-in skin's name, as the app shows it ("Poster"). */
  from: string;
  /** Who made the built-in skin, for `AUTHORS.txt` ("the Maker Shop authors"). */
  fromAuthor: string;
  /** The new skin's name. Default "<from> copy". */
  name?: string;
  /** The attribute the app sets on `<html>` for a theme. Default `data-theme`. */
  themeAttribute?: string;
}

export interface BuiltInCopy {
  /** The start of `skin.json`. */
  skin: SkinPackage;
  /** Every other file: fonts, their OFL texts, `AUTHORS.txt`, `SOURCES.txt`. */
  files: Map<string, Uint8Array>;
  /** What the copy could not take, in plain words. */
  losses: string[];
}

interface PageFace {
  family: string;
  url: string;
  weight: string;
  style: string;
  unicodeRange: string;
}

/** Read the tokens of one theme off the page. */
async function readTheme(page: ReadPage, attribute: string, theme: 'light' | 'dark'): Promise<Record<string, string>> {
  return page.evaluate(
    async ({ attribute: attr, theme: t, tokens, colors }) => {
      const root = document.documentElement;
      root.setAttribute(attr, t);
      await new Promise((r) => requestAnimationFrame(() => requestAnimationFrame(r)));
      const style = getComputedStyle(root);
      const probe = document.createElement('i');
      probe.style.position = 'absolute';
      probe.style.visibility = 'hidden';
      document.body.append(probe);
      const canvas = document.createElement('canvas').getContext('2d');
      const hex = (value: string): string | null => {
        if (canvas === null) return null;
        probe.style.setProperty('color', value);
        const computed = getComputedStyle(probe).color;
        canvas.clearRect(0, 0, 1, 1);
        canvas.fillStyle = '#000000';
        canvas.fillStyle = computed;
        canvas.fillRect(0, 0, 1, 1);
        const [r = 0, g = 0, b = 0, a = 0] = canvas.getImageData(0, 0, 1, 1).data;
        if (a < 255) return null;
        return `#${[r, g, b].map((n) => n.toString(16).padStart(2, '0')).join('')}`;
      };
      const out: Record<string, string> = {};
      for (const token of tokens) {
        const raw = style.getPropertyValue(token).trim();
        if (raw === '') continue;
        out[token] = colors.includes(token) ? (hex(`var(${token})`) ?? raw) : raw;
      }
      probe.remove();
      return out;
    },
    { attribute, theme, tokens: [...SKIN_TOKENS], colors: [...COLOR_TOKENS, '--shadow-color'] },
  );
}

/** Every `@font-face` the page's sheets hold, its first woff2 address made absolute. */
async function readFaces(page: ReadPage): Promise<PageFace[]> {
  return page.evaluate(() => {
    const out: PageFace[] = [];
    const visit = (rules: CSSRuleList, base: string) => {
      for (const rule of Array.from(rules)) {
        if (rule instanceof CSSFontFaceRule) {
          const s = rule.style;
          const src = s.getPropertyValue('src');
          const m = /url\(\s*["']?([^"')]+\.woff2)["']?\s*\)/.exec(src);
          if (m?.[1] === undefined) continue;
          out.push({
            family: s.getPropertyValue('font-family').replace(/^["']|["']$/g, '').trim(),
            url: new URL(m[1], base).href,
            weight: s.getPropertyValue('font-weight').trim(),
            style: s.getPropertyValue('font-style').trim(),
            unicodeRange: s.getPropertyValue('unicode-range').trim(),
          });
        } else if ('cssRules' in rule) {
          try {
            visit((rule as CSSGroupingRule).cssRules, base);
          } catch {
            // a rule whose children can't be read
          }
        }
      }
    };
    for (const sheet of Array.from(document.styleSheets)) {
      try {
        visit(sheet.cssRules, sheet.href ?? document.baseURI);
      } catch {
        // a sheet from another origin can't be read
      }
    }
    return out;
  }, undefined);
}

/** A file the page can fetch, as bytes; null when it can't. */
async function fetchBytes(page: ReadPage, url: string): Promise<Uint8Array | null> {
  const base64 = await page.evaluate(async (u) => {
    try {
      const response = await fetch(u, { credentials: 'same-origin' });
      if (!response.ok) return null;
      const bytes = new Uint8Array(await response.arrayBuffer());
      let text = '';
      for (let i = 0; i < bytes.length; i += 0x8000) text += String.fromCharCode(...bytes.subarray(i, i + 0x8000));
      return btoa(text);
    } catch {
      return null;
    }
  }, url);
  return base64 === null ? null : Uint8Array.from(atob(base64), (char) => char.charCodeAt(0));
}

const GENERIC_RE = /^(serif|sans-serif|monospace|cursive|fantasy|system-ui|math|emoji|ui-[a-z-]+)$/i;

const slug = (text: string): string => text.toLowerCase().replace(/[^a-z0-9]+/g, '-').replace(/^-|-$/g, '').slice(0, 40) || 'face';

/** Read a built-in skin off a page wearing it, as the start of a data skin. */
export async function readBuiltInSkin(page: ReadPage, options: ReadBuiltInOptions): Promise<BuiltInCopy> {
  const { contract } = options;
  const attribute = options.themeAttribute ?? 'data-theme';
  const losses: string[] = [];
  const files = new Map<string, Uint8Array>();
  const reserved = reservedFamilies(contract);
  /** Whether a file of this many bytes still fits the kit's caps, beside the room the texts take. */
  let taken = 0;
  const fits = (path: string, bytes: Uint8Array): boolean => {
    const cap = sizeCap(path);
    if (bytes.byteLength > cap) {
      losses.push(`${path} was left out: it is ${String(Math.ceil(bytes.byteLength / 1024))} KB, and a skin's file of that kind is at most ${String(cap / 1024)} KB.`);
      return false;
    }
    if (files.size >= SIZE_CAPS.files - 3 || taken + bytes.byteLength > SIZE_CAPS.total - 2 * SIZE_CAPS.txt) {
      losses.push(`${path} was left out: a skin carries at most ${String(SIZE_CAPS.files)} files and ${String(SIZE_CAPS.total / 1024 / 1024)} MB.`);
      return false;
    }
    taken += bytes.byteLength;
    return true;
  };
  const before = await page.evaluate((attr) => document.documentElement.getAttribute(attr), attribute);
  const light = await readTheme(page, attribute, 'light');
  const dark = await readTheme(page, attribute, 'dark');
  await page.evaluate(({ attr, value }) => (value === null ? document.documentElement.removeAttribute(attr) : document.documentElement.setAttribute(attr, value)), { attr: attribute, value: before });

  // Faces: the families the face tokens name that the app doesn't own, with their files.
  const named = new Map<string, string>();
  for (const theme of [light, dark]) for (const token of FACE_TOKENS) for (const family of faceList(theme[token] ?? '')) if (!reserved.has(familyKey(family)) && !GENERIC_RE.test(family)) named.set(familyKey(family), family);
  const faces: Face[] = [];
  const sources: string[] = ['# Each font file and the upstream file it is (Google Fonts, Fontsource): "<file> <https address>".'];
  const pageFaces = await readFaces(page);
  for (const [key, family] of named) {
    const found = pageFaces.filter((f) => familyKey(f.family) === key);
    if (found.length === 0) {
      losses.push(`The face "${family}" is named but served from nowhere the page shows: it was left out (the copy draws its fallback).`);
      continue;
    }
    for (const face of found) {
      if (faces.length >= 8) {
        losses.push(`The face file ${face.url} was left out: a skin carries up to 8 faces.`);
        continue;
      }
      const file = `fonts/${slug(face.url.split('/').pop()?.replace(/\.woff2$/, '') ?? family)}.woff2`;
      const bytes = await fetchBytes(page, face.url);
      if (bytes === null) {
        losses.push(`The face file ${face.url} could not be fetched: "${family}" was left out.`);
        continue;
      }
      if (!fits(file, bytes)) continue;
      files.set(file, bytes);
      const entry: Face = { family: face.family, file };
      const weight = face.weight.replace(/\s+/g, ' ');
      if (/^[1-9]00( [1-9]00)?$/.test(weight)) entry.weight = weight;
      if (face.style === 'italic') entry.style = 'italic';
      const range = face.unicodeRange.toUpperCase().replace(/\s*,\s*/g, ', ');
      if (range !== '' && /^U\+[0-9A-F?]{1,6}(-[0-9A-F]{1,6})?(, ?U\+[0-9A-F?]{1,6}(-[0-9A-F]{1,6})?){0,31}$/.test(range)) entry.unicodeRange = range;
      faces.push(entry);
      sources.push(`# ${file}: copied from ${face.url}; replace this line with "${file} <its upstream https address>"`);
      const oflName = `OFL-${face.family.replace(/\s+/g, '')}.txt`;
      if (!files.has(`fonts/${oflName}`)) {
        const ofl = await fetchBytes(page, new URL(oflName, face.url).href);
        if (ofl === null) losses.push(`No ${oflName} is served beside ${face.url}: add the font's own OFL text before you share the skin.`);
        else if (fits(`fonts/${oflName}`, ofl)) files.set(`fonts/${oflName}`, ofl);
      }
    }
  }

  // Tokens: keep what the format takes; name what it doesn't.
  const declared = new Set(faces.map((f) => f.family));
  // A face token keeps the families the copy carries, the app's own and the generic ones, each spelled as declared.
  const spelled = new Map<string, string>([...contract.reservedFaces.map((f): [string, string] => [familyKey(f), f]), ...faces.map((f): [string, string] => [familyKey(f.family), f.family])]);
  const faceStack = (token: string, value: string, which: string): string => {
    const kept: string[] = [];
    for (const family of faceList(value)) {
      const known = spelled.get(familyKey(family));
      if (known !== undefined) kept.push(`'${known}'`);
      else if ((GENERIC_FACES as readonly string[]).includes(family)) kept.push(family);
      else losses.push(`${which} ${token} named "${family}", which the copy doesn't carry: the stack goes on without it.`);
    }
    return kept.join(', ');
  };
  const clean = (theme: Record<string, string>, which: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [token, raw] of Object.entries(theme)) {
      const value = (FACE_TOKENS as readonly string[]).includes(token) ? faceStack(token, raw, which) : raw;
      if (value === '') continue;
      const problem = tokenValueProblem(token, value, declared, reserved);
      if (problem === null) out[token] = value;
      else losses.push(`${which} ${token} (${value}) was left out: it ${problem}.`);
    }
    return out;
  };
  const tokens = { light: clean(light, 'Light'), dark: clean(dark, 'Dark') };
  for (const token of Object.keys(tokens.dark)) if (!needsBothThemes(token) && tokens.dark[token] === tokens.light[token]) delete tokens.dark[token];

  const name = options.name ?? `${options.from} copy`;
  const skin: SkinPackage = { kit: contract.kit, of: { app: contract.app, contract: contract.contract }, name: name.slice(0, 60), defaultLanguage: 'en', tokens: tokens as SkinPackage['tokens'], ...(faces.length > 0 ? { faces } : {}), slots: {} };
  losses.push(`${options.from}'s own drawings of the page (its layout, its decorations on the app's own parts) are code in the app and can't be copied: every slot starts as the app draws it, in the copied colours and faces. Redraw the slots you want as blocks.`);

  files.set('AUTHORS.txt', new TextEncoder().encode(`${name}\nBased on "${options.from}" by ${options.fromAuthor} (its colours and faces, read from ${page.url()}).\n`));
  files.set('SOURCES.txt', new TextEncoder().encode(`${sources.join('\n')}\n`));
  // The page served the faces from a throwaway address: where each came from is the author's to name.
  if (sources.length > 1) losses.push(`Still to fix: SOURCES.txt: give each of the ${String(sources.length - 1)} font file(s) its upstream https address (each line there says which); the catalog compares the files with them.`);

  const check = validateSkin(skin, contract, { files: [...files.keys()] });
  for (const p of check.problems) losses.push(`Still to fix: ${p.path}: ${p.message}.`);
  return { skin, files, losses };
}
