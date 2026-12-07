// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SKIN STARTED AS A COPY OF ONE OF THE APP'S BUILT-IN LOOKS, in the Designer.
 *
 * `adminium skin new --from <look>` reads a look off a throwaway server wearing
 * it. The Designer reads it in the person's own preview instead: while the
 * session's skin is still the blank it started as, its frame, and only its
 * frame, is served the shop wearing the look (`skins/drafts.ts`,
 * `plugins/surfaces.ts`); the frame's helper runs the kit's `readBuiltInSkin`
 * on the page and posts the copy to the Designer's page, which hands it here.
 *
 * The copy came from a browser, so it is taken as any skin write is, and more
 * strictly:
 *  - `skin.json`: an object for this app's contract, its tokens those the kit
 *    takes (one it refuses is dropped and named), faces only for the files
 *    that came with it, and no slot drawn (a copy carries no drawings);
 *  - fonts as `use_font` takes them: the file's own name table names its
 *    family and the OFL, an OFL text comes beside each family, never a face
 *    the app owns; a face that fails is dropped and named, and the face
 *    stacks go on without it;
 *  - every file within the kit's caps and on the skin jail's paths;
 *  - `AUTHORS.txt` is written here, "Based on …" as the CLI writes it, and
 *    `SOURCES.txt` names each font file.
 */
import { existsSync, readdirSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { FACE_TOKENS, familyKey, GENERIC_FACES, reservedFamilies, SIZE_CAPS, sizeCap, SKIN_TOKENS, tokenValueProblem, validateSkin, type BuiltInLook, type SkinContract } from '@adminium/skin-kit';
import { faceList, isOflText, readFontFile } from '@adminium/skin-kit/testing';

import { ValidationFailedError } from '../../errors.js';
import { SOURCES_HEADER } from '../../project/skins/blank-skin.js';
import type { BuiltInLookFrom, SkinSessionTarget } from '../session-store.js';
import { isOflFileOf } from './fonts.js';
import { createSkinJail, SKINS_DIR } from './jail.js';

/** A look's copy as the Designer's page hands it on: the frame's `readBuiltInSkin`, its files base64. */
export interface LookCopy {
  /** The look's id: the one the session is copying. */
  look: string;
  /** The start of `skin.json`. */
  skin: unknown;
  /** The font files and their OFL texts, base64 by path (`AUTHORS.txt` and `SOURCES.txt` are made here). */
  files: Record<string, string>;
  /** What the copy could not take, as the kit said it. */
  losses: string[];
}

/** The look a contract lists by this id, or null. */
export function lookOf(contract: SkinContract | null, id: string): BuiltInLook | null {
  return (contract?.looks ?? []).find((look) => look.id === id) ?? null;
}

/** Whether a session's skin is a copy of a built-in look not yet read. */
export function copyingLook(target: SkinSessionTarget | undefined): target is SkinSessionTarget & { from: BuiltInLookFrom } {
  return target?.from.kind === 'built-in' && target.from.copied !== true;
}

const FONT_FILE = /^fonts\/[A-Za-z0-9][A-Za-z0-9-]{0,63}\.woff2$/;
const OFL_FILE = /^fonts\/OFL-[A-Za-z0-9-]{1,60}\.txt$/;
const BASE64 = /^[A-Za-z0-9+/]*={0,2}$/;
const SKIN_KEYS = new Set(['kit', 'of', 'name', 'defaultLanguage', 'tokens', 'faces', 'slots']);
const FACE_KEYS = new Set(['family', 'file', 'weight', 'style', 'unicodeRange']);
/** The most losses kept: the kit names one a token or a face, so a page's worth. */
const LOSSES_MAX = 80;

const isRecord = (value: unknown): value is Record<string, unknown> => typeof value === 'object' && value !== null && !Array.isArray(value);
// Control characters and the bidi overrides a spoofed line would use.
// eslint-disable-next-line no-control-regex
const CONTROL = /[\u0000-\u001f\u007f‪-‮⁦-⁩]/g;
const plain = (text: string, most: number): string => text.replace(CONTROL, ' ').replace(/\s+/g, ' ').trim().slice(0, most);
const refuse = (message: string): ValidationFailedError => new ValidationFailedError(message, { reason: 'LOOK_COPY' });

/**
 * Check a look's copy and write it into the session's skin folder: `skin.json`, the faces with their OFL texts,
 * `AUTHORS.txt` and `SOURCES.txt`. Refused (422) when it is not a copy of this look for this contract; what is
 * dropped of it is named among the losses. Returns the session's new `from`.
 */
export function writeLookCopy(root: string, target: SkinSessionTarget & { from: BuiltInLookFrom }, look: BuiltInLook, contract: SkinContract, copy: LookCopy, who: { author: string }): BuiltInLookFrom {
  if (copy.look !== target.from.look) throw refuse(`This skin is a copy of ${target.from.look}, not of ${copy.look}.`);
  const losses: string[] = [];
  const skin = copy.skin;
  if (!isRecord(skin)) throw refuse('The copy’s skin.json is not an object.');
  for (const key of Object.keys(skin)) if (!SKIN_KEYS.has(key)) throw refuse(`A look’s copy carries no "${key.slice(0, 40)}".`);
  const of = skin['of'];
  if (!isRecord(of) || of['app'] !== contract.app || of['contract'] !== contract.contract) throw refuse(`The copy is not of ${contract.app}’s skin contract ${contract.contract}.`);
  if (skin['slots'] !== undefined && (!isRecord(skin['slots']) || Object.keys(skin['slots']).length > 0)) throw refuse('A look’s copy draws no slot: its drawings are the app’s own code.');
  const tokens = skin['tokens'];
  if (!isRecord(tokens) || !isRecord(tokens['light']) || !isRecord(tokens['dark']) || Object.keys(tokens).some((key) => key !== 'light' && key !== 'dark')) throw refuse('The copy’s tokens are not { light, dark }.');

  // The files: fonts and their OFL texts on the jail's paths, within the kit's caps.
  const files = new Map<string, Uint8Array>();
  let sourcesText = '';
  let total = 0;
  for (const [path, base64] of Object.entries(copy.files)) {
    if (path === 'AUTHORS.txt') continue;
    if (path !== 'SOURCES.txt' && !FONT_FILE.test(path) && !OFL_FILE.test(path)) throw refuse(`"${path.slice(0, 80)}" is not a file a look’s copy brings: only fonts/<name>.woff2 and fonts/OFL-<Family>.txt.`);
    if (typeof base64 !== 'string' || !BASE64.test(base64)) throw refuse(`${path} is not base64.`);
    const bytes = Uint8Array.from(Buffer.from(base64, 'base64'));
    if (bytes.byteLength > sizeCap(path)) throw refuse(`${path} is larger than a skin’s file of that kind may be (${String(sizeCap(path) / 1024)} KB).`);
    total += bytes.byteLength;
    if (path === 'SOURCES.txt') sourcesText = Buffer.from(bytes).toString('utf8');
    else files.set(path, bytes);
  }
  if (files.size > SIZE_CAPS.files - 3 || total > SIZE_CAPS.total) throw refuse(`A skin carries at most ${String(SIZE_CAPS.files)} files and ${String(SIZE_CAPS.total / 1024 / 1024)} MB.`);

  // The faces, each as use_font would take it.
  const rawFaces = skin['faces'] === undefined ? [] : skin['faces'];
  if (!Array.isArray(rawFaces) || rawFaces.length > 8) throw refuse('The copy’s faces are not a list of at most 8.');
  const reserved = reservedFamilies(contract);
  const faces: Record<string, string>[] = [];
  const dropped = new Set<string>();
  const oflOf = (family: string): string | null => {
    for (const [path, bytes] of files) if (OFL_FILE.test(path) && isOflFileOf(path, family) && isOflText(Buffer.from(bytes).toString('utf8'))) return path;
    return null;
  };
  for (const raw of rawFaces as unknown[]) {
    if (!isRecord(raw) || Object.keys(raw).some((key) => !FACE_KEYS.has(key)) || Object.values(raw).some((value) => typeof value !== 'string')) throw refuse('A face of the copy is not { family, file, weight?, style?, unicodeRange? }.');
    const face = raw as Record<string, string>;
    const family = plain(face['family'] ?? '', 60);
    const file = face['file'] ?? '';
    const drop = (why: string) => {
      dropped.add(familyKey(family));
      losses.push(`The face "${family}" (${file.slice(0, 80)}) was left out: ${why}`);
    };
    if (reserved.has(familyKey(family))) {
      drop('it is a face the app owns, and a skin may not bring its own copy of it.');
      continue;
    }
    const bytes = files.get(file);
    if (bytes === undefined || !FONT_FILE.test(file)) {
      drop('its file did not come with the copy.');
      continue;
    }
    let report;
    try {
      report = readFontFile(bytes);
    } catch (error) {
      drop(`its file is not a font the kit reads (${error instanceof Error ? error.message : String(error)}).`);
      continue;
    }
    const named = [report.typographic, ...report.families].filter((one): one is string => one !== null);
    if (named.length > 0 && !named.some((one) => familyKey(one) === familyKey(family))) {
      drop(`its file names itself "${report.typographic ?? report.family ?? ''}".`);
      continue;
    }
    if (!report.ofl) {
      drop('its file doesn’t say it is under the SIL Open Font License in its own name table, and a skin brings OFL fonts only.');
      continue;
    }
    if (oflOf(family) === null) {
      drop('no OFL text came with it, and a skin carries each font’s licence beside it.');
      continue;
    }
    faces.push({ ...face, family });
  }
  // A family is kept when one of its faces is: a weight dropped beside a kept one is the copy's loss, not the family's.
  for (const face of faces) dropped.delete(familyKey(face.family ?? ''));

  // The files written: each kept face's, and one OFL text a family.
  const written = new Map<string, Uint8Array>();
  for (const face of faces) {
    const file = face['file'] ?? '';
    written.set(file, files.get(file) ?? new Uint8Array());
    const ofl = oflOf(face['family'] ?? '');
    if (ofl !== null && ![...written.keys()].some((path) => path.endsWith('.txt') && isOflFileOf(path, face['family'] ?? ''))) written.set(ofl, files.get(ofl) ?? new Uint8Array());
  }

  // The tokens the kit takes, the face stacks with the families the copy carries.
  const declared = new Set(faces.map((face) => face['family'] ?? ''));
  const spelled = new Map<string, string>([...contract.reservedFaces.map((f): [string, string] => [familyKey(f), f]), ...faces.map((f): [string, string] => [familyKey(f['family'] ?? ''), f['family'] ?? ''])]);
  const theme = (raw: Record<string, unknown>, which: string): Record<string, string> => {
    const out: Record<string, string> = {};
    for (const [token, value] of Object.entries(raw)) {
      if (!(SKIN_TOKENS as readonly string[]).includes(token) || typeof value !== 'string') {
        losses.push(`${which} ${plain(token, 40)} was left out: it is not a token a skin sets.`);
        continue;
      }
      let kept = value;
      if ((FACE_TOKENS as readonly string[]).includes(token)) {
        const stack: string[] = [];
        for (const family of faceList(value)) {
          const known = spelled.get(familyKey(family));
          if (known !== undefined) stack.push(`'${known}'`);
          else if ((GENERIC_FACES as readonly string[]).includes(family)) stack.push(family);
          else if (dropped.has(familyKey(family))) losses.push(`${which} ${token} named "${plain(family, 60)}", which was left out: the stack goes on without it.`);
        }
        kept = stack.join(', ');
        if (kept === '') continue;
      }
      const problem = tokenValueProblem(token, kept, declared, reserved);
      if (problem === null) out[token] = kept;
      else losses.push(`${which} ${token} (${plain(kept, 80)}) was left out: it ${problem}.`);
    }
    return out;
  };
  const light = theme(tokens['light'], 'Light');
  const dark = theme(tokens['dark'], 'Dark');

  // The skin keeps the name it was started with.
  const dir = join(root, SKINS_DIR, target.folder);
  let name = '';
  try {
    const now = JSON.parse(readFileSync(join(dir, 'skin.json'), 'utf8')) as { name?: unknown };
    name = typeof now.name === 'string' ? now.name : '';
  } catch {
    name = '';
  }
  if (name === '') name = plain(typeof skin['name'] === 'string' ? skin['name'] : `${look.name} copy`, 60);
  const language = typeof skin['defaultLanguage'] === 'string' && /^[a-z]{2}(-[A-Z]{2})?$/.test(skin['defaultLanguage']) ? skin['defaultLanguage'] : 'en';
  const doc = { kit: contract.kit, of: { app: contract.app, contract: contract.contract }, name, defaultLanguage: language, tokens: { light, dark }, ...(faces.length > 0 ? { faces } : {}), slots: {} };

  const authors = `${name}\n${who.author}\nBased on "${look.name}" by ${look.author} (a built-in look of ${contract.app}: its colours and faces).\n`;
  // Where each font file was read from, when the copy said: the author still names its upstream file.
  const readFrom = new Map<string, string>();
  for (const line of sourcesText.split('\n')) {
    const m = /^# (fonts\/[A-Za-z0-9-]+\.woff2): copied from (https?:\/\/[^\s;]{1,300});/.exec(line);
    if (m?.[1] !== undefined && m[2] !== undefined) readFrom.set(m[1], m[2]);
  }
  const sources = [
    SOURCES_HEADER.trimEnd(),
    ...[...written.keys()].filter((path) => path.endsWith('.woff2')).map((file) => `# ${file}: copied from ${readFrom.get(file) ?? `the built-in look "${look.name}"`}; replace this line with "${file} <its upstream https address>"`),
  ].join('\n');

  for (const problem of validateSkin(doc, contract, { files: [...written.keys(), 'AUTHORS.txt', 'SOURCES.txt'] }).problems) losses.push(`Still to fix: ${problem.path}: ${problem.message}.`);

  // Written last, all at once: font files and texts first, skin.json at the end.
  const jail = createSkinJail(root, target.folder);
  const fontsDir = join(dir, 'fonts');
  if (existsSync(fontsDir)) {
    for (const old of readdirSync(fontsDir)) {
      if (written.has(`fonts/${old}`)) continue;
      try {
        jail.delete(`${jail.root}/fonts/${old}`);
      } catch {
        // Not a font file or a text beside one: the jail leaves it, and the review names it.
      }
    }
  }
  for (const [path, bytes] of written) jail.writeBytes(path, bytes);
  jail.write(`${jail.root}/SOURCES.txt`, `${sources}\n`);
  jail.write(`${jail.root}/AUTHORS.txt`, authors);
  jail.write(`${jail.root}/skin.json`, `${JSON.stringify(doc, null, 2)}\n`);

  const said = new Set<string>();
  const all: string[] = [];
  for (const loss of [...copy.losses.slice(0, LOSSES_MAX).map((one) => plain(String(one), 600)), ...losses.map((one) => plain(one, 600))]) {
    if (loss === '' || said.has(loss)) continue;
    said.add(loss);
    all.push(loss);
  }
  return { kind: 'built-in', look: look.id, name: look.name, author: look.author, copied: true, losses: all.slice(0, LOSSES_MAX + 20) };
}
