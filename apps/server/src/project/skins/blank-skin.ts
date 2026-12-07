// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A BLANK SKIN: the start `adminium skin new` and the Designer's skin mode
 * both write, so a skin begun in either is the same folder.
 *
 * A neutral palette that passes the kit's contrast checks in both themes, no
 * slot drawn (the app draws each slot in these colours until the author
 * redraws it), `AUTHORS.txt` (name, then author) and `SOURCES.txt`.
 */
import { mkdirSync, writeFileSync } from 'node:fs';
import { join } from 'node:path';

import type { SkinContract } from '@adminium/skin-kit';

/** A neutral palette that reads at AA in both themes. */
export const NEUTRAL_TOKENS = {
  light: {
    '--bg': '#f7f7f5', '--surface': '#ffffff', '--surface-2': '#f2f2ef', '--surface-3': '#e7e7e2', '--border': '#dcdcd6', '--border-strong': '#c4c4bc', '--border-control': '#74746c',
    '--fg': '#1b1b19', '--fg-muted': '#46463f', '--fg-subtle': '#5a5a52', '--accent': '#2d4a7a', '--accent-fg': '#ffffff', '--accent-2': '#e3d7bd', '--accent-2-fg': '#2a2418',
    '--pos': '#1e6b45', '--warn': '#8a5a00', '--danger': '#a5281e', '--info': '#245a8c', '--shadow-color': 'rgba(20, 20, 18, .10)',
    '--radius-card': '10px', '--radius-control': '8px', '--radius-chip': '6px', '--radius-pill': '999px',
  },
  dark: {
    '--bg': '#121211', '--surface': '#1a1a18', '--surface-2': '#20201e', '--surface-3': '#292926', '--border': '#33332f', '--border-strong': '#46463f', '--border-control': '#8c8c83',
    '--fg': '#f0f0ec', '--fg-muted': '#c4c4bc', '--fg-subtle': '#a9a9a0', '--accent': '#9db8e6', '--accent-fg': '#0f1726', '--accent-2': '#4a4130', '--accent-2-fg': '#f2ead8',
    '--pos': '#7fd1a0', '--warn': '#e5b45c', '--danger': '#f08a80', '--info': '#86bde0', '--shadow-color': 'rgba(0, 0, 0, .5)',
  },
} as const;

/** The first `SOURCES.txt` line: what each line after it says. */
export const SOURCES_HEADER = '# Each font file and the upstream file it is: "fonts/<file>.woff2 <https address>"\n';

/** `skin.json` for a blank skin against a contract. */
export function blankSkinDocument(contract: Pick<SkinContract, 'app' | 'contract' | 'kit'>, name: string): Record<string, unknown> {
  return { kit: contract.kit, of: { app: contract.app, contract: contract.contract }, name, defaultLanguage: 'en', tokens: NEUTRAL_TOKENS, slots: {} };
}

/** Write a blank skin into `folder` (which exists, or is made). */
export function writeBlankSkin(folder: string, contract: Pick<SkinContract, 'app' | 'contract' | 'kit'>, who: { name: string; author: string }): void {
  mkdirSync(join(folder, 'css'), { recursive: true });
  mkdirSync(join(folder, 'fonts'), { recursive: true });
  writeFileSync(join(folder, 'skin.json'), `${JSON.stringify(blankSkinDocument(contract, who.name), null, 2)}\n`);
  writeFileSync(join(folder, 'AUTHORS.txt'), `${who.name}\n${who.author}\n`);
  writeFileSync(join(folder, 'SOURCES.txt'), SOURCES_HEADER);
}
