// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where a SKIN session's model may read and write: `skins/<key>/` of the
 * project folder, and nothing else.
 *
 * A skin is data (`@adminium/skin-kit`), never code, so the jail is narrower
 * than an app's: the model writes `skin.json`, the slots' CSS under `css/`,
 * `AUTHORS.txt` and `SOURCES.txt`. Font files and their OFL texts are written
 * by the server's own `use_font` (`writeBytes`), never as text the model
 * made (the model may delete them, `delete_file`); `manifest.json` is made when the skin is packed. The path rules are
 * the app jail's (`../jail.ts`): no `..`, no hidden or short names, no links.
 */
import { existsSync, lstatSync, realpathSync, renameSync, rmSync, writeFileSync } from 'node:fs';
import { dirname, join, sep } from 'node:path';

import { refuseDesignerWrite } from '../../trial/size-cap.js';
import { checkPlainParents, isLink, JailError, MAX_WRITE_BYTES, plainSegments } from '../jail.js';

/** The folder every skin of a project is in. */
export const SKINS_DIR = 'skins';
/** A skin's folder name: what `skins/<key>/` is called. */
export const SKIN_FOLDER_KEY = /^[a-z][a-z0-9-]{1,39}$/;

/** The files the model writes as text: the skin's data, its slots' CSS, who made it and where its fonts are from. */
const MODEL_WRITES = /^(skin\.json|AUTHORS\.txt|SOURCES\.txt|css\/[a-z0-9][a-z0-9-]{0,47}\.css)$/;
/** What the model may read besides: the OFL texts `use_font` wrote, the manifest. */
const MODEL_READS = /^(fonts\/OFL-[A-Za-z0-9-]{1,60}\.txt|manifest\.json)$/;
/** What the server itself writes as bytes: a font file. */
const SERVER_BYTES = /^fonts\/[A-Za-z0-9][A-Za-z0-9-]{0,63}\.woff2$/;
/** An OFL text, written by the server with its font. */
const SERVER_TEXT = /^fonts\/OFL-[A-Za-z0-9-]{1,60}\.txt$/;
/** What may be deleted besides the model's own files: a font file or a text beside it, as `use_font` or a copied skin left them. */
const FONT_FOLDER_FILE = /^fonts\/[A-Za-z0-9][A-Za-z0-9._-]{0,99}\.(woff2|txt)$/;

export interface SkinJail {
  /** `skins/<key>`, as the model writes it. */
  readonly root: string;
  /** The absolute path for a project-relative one, or a `JailError`. */
  resolve(path: string, mode: 'read' | 'write' | 'delete' | 'list'): string;
  /** The path inside the skin's folder (`css/header.css`) for a project-relative one. */
  inner(path: string): string;
  write(path: string, content: string): string;
  delete(path: string): string;
  /** The server's own write of a font file or its OFL text: never the model's. */
  writeBytes(inner: string, bytes: Uint8Array): string;
}

/** Folded for comparison: one Unicode spelling, one case. */
const fold = (segment: string): string => segment.normalize('NFC').toLowerCase();

export function createSkinJail(projectRoot: string, key: string): SkinJail {
  if (!SKIN_FOLDER_KEY.test(key)) throw new JailError(`"${key}" is not a skin's folder name.`);
  const realRoot = realpathSync(projectRoot);
  const rootSegments = [SKINS_DIR, key];

  /** The parts of a path, under `skins/<key>/` by every reading of it. */
  function segmentsOf(path: string): string[] {
    const segments = plainSegments(path);
    const folded = segments.map(fold);
    if (folded[0] !== SKINS_DIR || folded[1] !== key) throw new JailError(`"${path}" is outside what this skin session may touch: ${rootSegments.join('/')}/.`);
    return [...rootSegments, ...segments.slice(2).map((segment) => segment.normalize('NFC'))];
  }

  function innerOf(segments: readonly string[]): string {
    return segments.slice(2).join('/');
  }

  function resolve(path: string, mode: 'read' | 'write' | 'delete' | 'list'): string {
    const segments = segmentsOf(path);
    const file = join(realRoot, ...segments);
    if (!file.startsWith(realRoot + sep)) throw new JailError(`"${path}" is outside the project.`);
    const inner = innerOf(segments);
    if (mode !== 'list') {
      if (inner === '') throw new JailError(`"${path}" is a folder, not a file.`);
      const allowed = mode === 'read' ? MODEL_WRITES.test(inner) || MODEL_READS.test(inner) : mode === 'delete' ? MODEL_WRITES.test(inner) || FONT_FOLDER_FILE.test(inner) : MODEL_WRITES.test(inner);
      if (!allowed) {
        throw new JailError(
          `"${path}": a skin session ${mode === 'read' ? 'reads' : 'writes'} skin.json, css/<name>.css, AUTHORS.txt and SOURCES.txt${mode === 'read' ? ' (and the OFL texts and manifest.json)' : ''}. Fonts come in through use_font; the manifest is made when the skin is packed.`,
        );
      }
    }
    checkPlainParents(realRoot, segments, false);
    if (existsSync(file) || isLink(file)) {
      const stat = lstatSync(file);
      if (stat.isSymbolicLink()) throw new JailError(`"${path}" is a link, which is never followed.`);
      if (mode === 'list' ? !stat.isDirectory() && !stat.isFile() : !stat.isFile()) throw new JailError(`"${path}" is not a plain file.`);
    } else if (mode === 'read' || mode === 'delete') {
      throw new JailError(`"${path}" does not exist.`);
    }
    return file;
  }

  function put(segments: readonly string[], bytes: string | Uint8Array): string {
    const file = join(realRoot, ...segments);
    refuseDesignerWrite(typeof bytes === 'string' ? Buffer.byteLength(bytes, 'utf8') : bytes.byteLength);
    checkPlainParents(realRoot, segments, true);
    if (isLink(file)) throw new JailError(`"${segments.join('/')}" is a link, which is never followed.`);
    const temp = join(dirname(file), `.designer-${String(process.pid)}.tmp`);
    writeFileSync(temp, bytes, { mode: 0o644 });
    renameSync(temp, file);
    return file;
  }

  return {
    root: rootSegments.join('/'),
    resolve,
    inner: (path) => innerOf(segmentsOf(path)),
    write(path, content) {
      if (typeof content !== 'string') throw new JailError('The content of a file is text.');
      if (content.includes('\0')) throw new JailError('The content of a file is text, and this has a NUL in it.');
      if (Buffer.byteLength(content, 'utf8') > MAX_WRITE_BYTES) throw new JailError(`A file is at most ${String(MAX_WRITE_BYTES / 1024)} KB.`);
      resolve(path, 'write');
      return put(segmentsOf(path), content);
    },
    delete(path) {
      const file = resolve(path, 'delete');
      rmSync(file);
      return file;
    },
    writeBytes(inner, bytes) {
      if (!SERVER_BYTES.test(inner) && !SERVER_TEXT.test(inner)) throw new JailError(`"${inner}" is not a font file or an OFL text.`);
      return put([...rootSegments, ...inner.split('/')], bytes);
    },
  };
}
