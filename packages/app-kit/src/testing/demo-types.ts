// SPDX-License-Identifier: MIT
/**
 * The app's `src/demo-types.ts` is the kit's demo card contract, byte for byte.
 *
 * The website's image build hashes each pinned app's copy against its own,
 * so the app keeps the file and this holds it to the one the kit ships,
 * `dist/demo/demo-types.app.ts` (the source without its licence line).
 */
import { existsSync, readFileSync } from 'node:fs';
import { fileURLToPath } from 'node:url';

const SPDX = '// SPDX-License-Identifier: MIT\n';

/** The demo card contract as the kit ships it for apps to copy. */
export function shippedDemoTypes(): string {
  const shipped = fileURLToPath(new URL('../demo/demo-types.app.ts', import.meta.url));
  if (existsSync(shipped)) return readFileSync(shipped, 'utf8');
  // Run from the source (the kit's own tests): the shipped file is the source less its first line.
  const source = readFileSync(fileURLToPath(new URL('../demo/demo-types.ts', import.meta.url)), 'utf8');
  if (!source.startsWith(SPDX)) throw new Error('the demo card contract has lost its licence line');
  return source.slice(SPDX.length);
}

/** Whether the app's copy (a path or a file URL) is byte-equal to the one the kit ships. */
export function demoTypesMatch(appFile: string | URL): boolean {
  const path = appFile instanceof URL ? fileURLToPath(appFile) : appFile;
  if (!existsSync(path)) return false;
  return readFileSync(path).equals(Buffer.from(shippedDemoTypes(), 'utf8'));
}
