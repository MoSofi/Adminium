// SPDX-License-Identifier: MIT
// The DOM checks as one browser file (global `AdminiumSkinKitDom`), for a Playwright page to add with addScriptTag.
import { build } from 'esbuild';

await build({
  entryPoints: ['dist/testing-dom.js'],
  outfile: 'dist/testing-dom.iife.js',
  bundle: true,
  format: 'iife',
  globalName: 'AdminiumSkinKitDom',
  platform: 'browser',
  target: 'es2022',
  legalComments: 'none',
  logLevel: 'warning',
});
