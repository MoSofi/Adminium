// SPDX-License-Identifier: MIT
/**
 * The demo card's contract, as the app's demo bridge and its tests import it.
 *
 * `demo-types.ts` is the byte contract the website hashes, so it never grows.
 * What `demo.json` carries beyond it (the card's `note`, a persona's `who`
 * line, a clock step's icon) is typed here, as the website types it.
 */
import type { DemoChoice, DemoClockReset, DemoJson, DemoLabels, DemoPersona } from './demo-types.js';

export * from './demo-types.js';

/** A persona as `demo.json` writes it: with an optional line saying who that person is. */
export type DemoPersonaDocument = DemoPersona & { who?: { labels: DemoLabels } };

/** A clock step as `demo.json` writes it: with an optional icon. */
export type DemoClockStep = DemoChoice & { icon?: string };

/** `demo.json` as the demo build writes it: the contract, plus the optional `note`, `who` and step icons. */
export type DemoDocument = Omit<DemoJson, 'personas' | 'clock'> & {
  note?: { labels: DemoLabels };
  personas?: DemoPersonaDocument[];
  clock?: { advance: DemoClockStep[]; reset: DemoClockReset };
};
