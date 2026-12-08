// SPDX-License-Identifier: MIT
/**
 * Writes `dist/site.css`: the hand-written base, then the Style panel's
 * utility classes generated from the built `resolve.js`, so the two can
 * never disagree on a class name.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const { utilityCss } = await import(join(root, 'dist/resolve.js'));
const base = readFileSync(join(root, 'src/site-base.css'), 'utf8');
writeFileSync(join(root, 'dist/site.css'), `${base}\n/* The Style panel's classes, generated. */\n${utilityCss()}\n`);
