// SPDX-License-Identifier: MIT
/**
 * Writes `dist/page.css`: the site format's own rules (`@adminium/site`'s
 * `site.css`) in the `kit-page.site` layer, then the kit's page rules
 * (`src/page.css`), which set the site's tokens from the app's shared ones.
 * One file, so an app keeps importing `@adminiumjs/skin-kit/page.css` alone.
 */
import { readFileSync, writeFileSync } from 'node:fs';
import { createRequire } from 'node:module';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const root = join(dirname(fileURLToPath(import.meta.url)), '..');
const require = createRequire(join(root, 'package.json'));
const site = readFileSync(require.resolve('@adminium/site/site.css'), 'utf8').replace(/^\/\* SPDX-License-Identifier: MIT \*\/\n/, '');
const kit = readFileSync(join(root, 'src/page.css'), 'utf8').replace(/^\/\* SPDX-License-Identifier: MIT \*\/\n/, '');
writeFileSync(join(root, 'dist/page.css'), `/* SPDX-License-Identifier: MIT */\n@layer kit-page.site {\n${site}\n}\n${kit}`);
