// SPDX-License-Identifier: AGPL-3.0-only
/** A skin session's folder as its preview stages it: what the page sends as the draft, and what its mark is taken of. */
import { existsSync, readFileSync } from 'node:fs';
import { join } from 'node:path';

import { readSkinFolder } from '../../project/skins/skin-folder.js';
import { SKINS_DIR } from './jail.js';

/** A skin folder's files as a preview stages them (every file but the manifest, base64), and the folder read, or null. */
export function stagedFiles(root: string, folderName: string): { folder: ReturnType<typeof readSkinFolder> | null; files: Record<string, string>; bytes: number } {
  const dir = join(root, SKINS_DIR, folderName);
  let folder;
  try {
    folder = readSkinFolder(dir);
  } catch {
    folder = null;
  }
  const files: Record<string, string> = {};
  let bytes = 0;
  if (existsSync(join(dir, 'skin.json'))) {
    const raw = readFileSync(join(dir, 'skin.json'));
    files['skin.json'] = raw.toString('base64');
    bytes += raw.byteLength;
  }
  for (const [path, content] of folder?.files ?? []) {
    files[path] = Buffer.from(content).toString('base64');
    bytes += content.byteLength;
  }
  return { folder, files, bytes };
}
