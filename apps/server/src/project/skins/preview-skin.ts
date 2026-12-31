// SPDX-License-Identifier: MIT
/**
 * A SKIN FOLDER ON A RELEASED APP, in a browser: `adminium skin preview`.
 *
 * A throwaway Adminium (`project/throwaway-app.ts`) in a temp folder,
 * listening on the loopback only, with an empty SQLite database: the released
 * app is uploaded and installed the way Studio does it, its sample data
 * loaded, and the folder worn as its skin (`skins/dev-folder.ts`), read again
 * on every request.
 *
 * With `look` in place of a folder it wears one of the app's built-in looks,
 * bare (no skin over it): what `adminium skin new <app> --from <look>` reads.
 *
 * It is also the catalog's review harness: the review CI and the form's
 * check start it, open the routes they list, and run the kit's rendered
 * review and shots on each.
 */
import { existsSync } from 'node:fs';
import { join } from 'node:path';

import { trustForThisRun } from '../../add-ons/dev-trust.js';
import type { CliDeps } from '../../cli/runtime.js';
import { wearFolderForThisRun, wearLookForThisRun } from '../../skins/dev-folder.js';
import { forgetSkinVerdicts } from '../../skins/state.js';
import { addOnKeysIn, startThrowawayApp } from '../throwaway-app.js';
import type { ReleasedApp } from './released-app.js';

export interface SkinPreviewOptions {
  app: ReleasedApp;
  /** The skin folder (holding `skin.json`). One of `folder` and `look`. */
  folder?: string;
  /** One of the app's built-in looks (its contract's `looks` id), worn with no skin over it. */
  look?: string;
  /** A folder of add-on packages the app needs (`<key>-<version>.tgz` + `.tgz.integrity`). */
  addOnsDir?: string;
  /** The currency the shop sells in (`GBP`). */
  currency?: string;
  /** The loopback port; 0 picks a free one. */
  port?: number;
  /** Keep the temp folder when closed. */
  keep?: boolean;
  openRuntime?: CliDeps['openRuntime'];
  onStep?: (text: string) => void;
}

export interface SkinPreview {
  /** `http://127.0.0.1:<port>` */
  origin: string;
  /** The customer side wearing the folder (or the look): `<origin>/apps/<key>/customer/`. */
  customerUrl: string;
  /** The temp folder. */
  dir: string;
  close: () => Promise<void>;
}

/** Start the preview server. Throws, having cleaned up, when the app can't be installed. */
export async function startSkinPreview(opts: SkinPreviewOptions): Promise<SkinPreview> {
  if ((opts.folder === undefined) === (opts.look === undefined)) throw new Error('A skin preview wears a skin folder or a built-in look: one of them.');
  if (opts.folder !== undefined && !existsSync(join(opts.folder, 'skin.json'))) throw new Error(`${opts.folder} holds no skin.json.`);
  const { key } = opts.app;
  // The released app's own server code runs here as in any shop; add-ons handed over are trusted for this run alone.
  const untrust = trustForThisRun([key, ...addOnKeysIn(opts.addOnsDir)]);
  const unwear = opts.folder !== undefined ? wearFolderForThisRun(key, opts.folder) : wearLookForThisRun(key, opts.look!);
  return startThrowawayApp({
    app: opts.app,
    label: 'skin',
    addOnsDir: opts.addOnsDir,
    currency: opts.currency,
    port: opts.port,
    keep: opts.keep,
    openRuntime: opts.openRuntime,
    onStep: opts.onStep,
    onClose: () => {
      unwear();
      untrust();
      forgetSkinVerdicts();
    },
  });
}
