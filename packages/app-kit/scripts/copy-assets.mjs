// SPDX-License-Identifier: MIT
/**
 * Copies the files the package ships as they are, beside the compiled code.
 *
 * `src/demo/demo-types.ts` is the demo card contract. The website hashes each
 * app's copy of it byte for byte against its own, and those copies carry no
 * licence line, so the shipped file is written without the first line (the
 * SPDX line this repo requires on every tracked source).
 */
import { mkdirSync, readFileSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const SPDX = '// SPDX-License-Identifier: MIT\n';

const source = readFileSync(join(root, 'src', 'demo', 'demo-types.ts'), 'utf8');
if (!source.startsWith(SPDX)) throw new Error('src/demo/demo-types.ts must start with its SPDX line');
mkdirSync(join(root, 'dist', 'demo'), { recursive: true });
writeFileSync(join(root, 'dist', 'demo', 'demo-types.app.ts'), source.slice(SPDX.length));
