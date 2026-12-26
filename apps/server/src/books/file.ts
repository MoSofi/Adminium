// SPDX-License-Identifier: MIT
/**
 * Books that are read in by hand: a line with nothing to call. Its add-on only
 * writes a file, so there is no account and no sign-in; whose books they are
 * stands in the add-on's settings.
 */
import {
  ACCOUNTING_FILE_CONTRACT,
  ACCOUNTING_FILE_VERSION,
  ACCOUNTING_FILE_WRITER,
  DEMO_ACCOUNTING_FILE_KEY,
  demoAccountingFile,
  guardAccountingFile,
  type AccountingDocument,
  type AccountingFileAbout,
  type AccountingFileDocument,
  type AccountingFileSettings,
  type AccountingFileWriter,
  type GuardedAccountingFileWriter,
} from '@adminium/add-on-contracts';
import { addOnSettingsRepo, manifestsRepo, type MetaDb, type OutsideChannel } from '@adminium/meta';

import { providerByKey, providersFor, type AddOnRuntimeState } from '../add-ons/runtime.js';
import type { FileMade, FileWish } from '../outside-sends/service.js';

/** What the service of such a line begins with, so that it is told from one that is called even when its add-on is gone. */
const FILE_SERVICE = 'file.';
export const fileServiceOf = (addOn: string): string => `${FILE_SERVICE}${addOn}`;
export const isFileLine = (channel: Pick<OutsideChannel, 'remoteKey'>): boolean => channel.remoteKey.startsWith(FILE_SERVICE);
const addOnOf = (channel: Pick<OutsideChannel, 'remoteKey'>): string => channel.remoteKey.slice(FILE_SERVICE.length, channel.remoteKey.indexOf(':'));

export interface BooksFilesDeps {
  meta: MetaDb;
  runtime: () => AddOnRuntimeState | null;
  /** Whether this server offers the practice file. */
  practice: boolean;
  log?: (message: string, fields: Record<string, unknown>) => void;
}

export interface FileWriterHere {
  addOn: string;
  name: string;
  manifestId: string | null;
  about: AccountingFileAbout;
  writer: GuardedAccountingFileWriter;
  settings: AccountingFileSettings;
}

export function createBooksFiles(deps: BooksFilesDeps) {
  const manifests = manifestsRepo(deps.meta, { encrypt: (value) => value, decrypt: (value) => value });

  function writerOf(module: unknown): AccountingFileWriter | null {
    const own = module as (Record<string, unknown> & { default?: Record<string, unknown> }) | null;
    const found = (own?.[ACCOUNTING_FILE_WRITER] ?? own?.default?.[ACCOUNTING_FILE_WRITER]) as Partial<AccountingFileWriter> | undefined;
    return typeof found?.about === 'function' && typeof found.build === 'function' ? (found as AccountingFileWriter) : null;
  }

  /** Only plain values: a list or an object is no setting of a file. */
  const plain = (values: Record<string, unknown>): AccountingFileSettings =>
    Object.fromEntries(Object.entries(values).filter((one): one is [string, string | number | boolean | null] => one[1] === null || ['string', 'number', 'boolean'].includes(typeof one[1])));

  /** An add-on that writes files, with what its settings say. `switched-off`: it is there and may not. */
  async function here(addOn: string, company?: string): Promise<FileWriterHere | 'switched-off' | null> {
    if (addOn === DEMO_ACCOUNTING_FILE_KEY) {
      if (!deps.practice) return null;
      const settings = { company: company ?? 'Practice books' };
      return { addOn, name: 'Practice file', manifestId: null, about: demoAccountingFile.about(settings), writer: guardAccountingFile(demoAccountingFile, deps.log), settings };
    }
    const install = (await manifests.list('add-on')).find((one) => one.row.manifestKey === addOn);
    if (install === undefined) return null;
    if (install.row.status !== 'installed') return 'switched-off';
    const state = deps.runtime();
    const module = state === null ? null : (providerByKey(state, ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_VERSION, addOn)?.module ?? null);
    const found = writerOf(module);
    if (found === null) return null;
    const settings = plain(await addOnSettingsRepo(deps.meta).valuesForInstall(install.row.id));
    const writer = guardAccountingFile(found, deps.log);
    const about = writer.about(settings);
    return about === null ? null : { addOn, name: (install.document as { name?: string }).name ?? addOn, manifestId: install.row.id, about, writer, settings };
  }

  return {
    here,
    of: (channel: Pick<OutsideChannel, 'remoteKey'>) => here(addOnOf(channel), channel.remoteKey.slice(channel.remoteKey.indexOf(':') + 1)),

    /** Every add-on that writes files, and whose books its settings name. */
    async all(): Promise<FileWriterHere[]> {
      const state = deps.runtime();
      const keys = [...(deps.practice ? [DEMO_ACCOUNTING_FILE_KEY] : []), ...(state === null ? [] : providersFor(state, ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_VERSION).map((entry) => entry.addOnKey))];
      const out: FileWriterHere[] = [];
      for (const key of new Set(keys)) {
        const found = await here(key);
        if (found !== null && found !== 'switched-off') out.push(found);
      }
      return out;
    },

    async write(channel: OutsideChannel, wish: FileWish): Promise<FileMade | null> {
      const found = await this.of(channel);
      if (found === null || found === 'switched-off') return null;
      const documents = wish.sends.map((one): AccountingFileDocument => ({ ...(one.body as Omit<AccountingDocument, 'on'>), kind: one.kind as AccountingDocument['kind'], on: one.on, key: one.id }));
      const file = found.writer.build({ settings: found.settings, from: wish.from, to: wish.to, madeAt: new Date(wish.madeAt).toISOString(), part: wish.part, documents });
      if (file === null) return null;
      return {
        service: found.addOn,
        name: file.name,
        bytes: file.bytes,
        lines: file.lines,
        placed: file.placed.map((one) => ({ id: one.document, line: one.line })),
        problems: file.problems.map((one) => ({ id: one.document, code: one.code, ref: one.ref ?? null })),
      };
    },
  };
}
export type BooksFiles = ReturnType<typeof createBooksFiles>;
