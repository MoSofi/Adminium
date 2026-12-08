// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What the template commands take from elsewhere in the server: the remix
 * (`template new --from`) and the templates catalog (`template list`). Each is
 * a function a test hands in through `CliDeps`; these are what the CLI uses
 * when none is handed in.
 *
 * Neither is on this server yet: the remix says so plainly and writes
 * nothing, and the catalog is listed as not open.
 */

import { CliError } from '../../exit.js';

/** What a remix is made from: a template the catalog lists, or a file a person has. */
export type TemplateSource = { kind: 'catalog'; key: string; version: string } | { kind: 'file'; bytes: Uint8Array; label: string };

/** A table as the Remix card names it: by its name in the app, and its columns. */
export interface RemixCardTable {
  table: string;
  columns: string[];
}

/** What a person is shown before a remix writes anything, in the server's words. */
export interface RemixCard {
  template: { key: string; version: string; name: string; author: string; reviewed: boolean; file?: string | undefined };
  /** The remix's suggested name and key. */
  name: string;
  appKey: string;
  /** What anyone may see. */
  shows: RemixCardTable[];
  /** What anyone may send in. */
  takes: RemixCardTable[];
  /** Mail its rules send, always to staff. */
  sends: { rule: string; table: string | null }[];
  /** Add-ons it needs. */
  addOns: { key: string; name: string; publisher: string | null }[];
  /** How many made-up sample rows it brings. */
  sampleRows: number;
}

/** A template read and reviewed, not yet written: its card, and the write the person's yes runs. */
export interface PreparedTemplateRemix {
  card: RemixCard;
  /** Write the remix as `apps/<appKey>/` of the project; the paths written under it. */
  write: (input: { appKey: string; name: string; addOns: readonly string[] }) => Promise<string[]>;
}

/** Read, review and card a template for the project at `root`. Throws an error whose message says why it can't be remixed. */
export type RemixTemplate = (source: TemplateSource, root: string) => Promise<PreparedTemplateRemix>;

/** The remix, until it is on this server: refused plainly, nothing written. */
export const remixNotHere: RemixTemplate = () => Promise.reject(new CliError('Starting from a template needs the remix, which is not on this server yet. Nothing was written.'));

/** A template the catalog lists. */
export interface CatalogTemplateListing {
  key: string;
  version: string;
  /** Its name and its author, the catalog's words. */
  name: string;
  author: string;
}

/** The catalog's templates now; `open: false` where this server reads no templates catalog, or it is off. */
export type FetchTemplates = () => Promise<{ open: boolean; templates: readonly CatalogTemplateListing[] }>;

/** The templates catalog, until its client is on this server: not open. */
export const catalogNotHere: FetchTemplates = () => Promise.resolve({ open: false, templates: [] });
