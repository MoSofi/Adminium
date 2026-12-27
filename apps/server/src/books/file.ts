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
  customerWith,
  demoAccountingFile,
  guardAccountingFile,
  type AccountingDocument,
  type AccountingFileAbout,
  type AccountingFileCustomerField,
  type AccountingFileDocument,
  type AccountingFileSettings,
  type AccountingFileWriter,
  type GuardedAccountingFileWriter,
} from '@adminium/add-on-contracts';
import { addOnSettingsRepo, booksRepo, manifestsRepo, type InstalledManifest, type MetaDb, type OutsideChannel } from '@adminium/meta';

import { providerByKey, providersFor, type AddOnRuntimeState } from '../add-ons/runtime.js';
import type { FileMade, FileWish } from '../outside-sends/service.js';

/** What the service of such a line begins with, so that it is told from one that is called even when its add-on is gone. */
const FILE_SERVICE = 'file.';
export const fileServiceOf = (addOn: string): string => `${FILE_SERVICE}${addOn}`;
export const isFileLine = (channel: Pick<OutsideChannel, 'remoteKey'>): boolean => channel.remoteKey.startsWith(FILE_SERVICE);
/** The add-on that writes the files of such a line. */
export const addOnOf = (channel: Pick<OutsideChannel, 'remoteKey'>): string => channel.remoteKey.slice(FILE_SERVICE.length, channel.remoteKey.indexOf(':'));

/** Kept beside the owner's answers: what of a customer goes into the file, as they were shown it. No source can ask it. */
export const CUSTOMER_FIELDS = '@customer';
export const fieldsText = (fields: readonly string[]): string => [...new Set(fields)].sort().join('+');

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
  /** When they were last saved. */
  settingsAt: number;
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

  /** One install of an add-on that writes files, with what its own settings say. */
  async function read(install: InstalledManifest): Promise<FileWriterHere | 'switched-off' | null> {
    if (install.row.status !== 'installed') return 'switched-off';
    const addOn = install.row.manifestKey;
    const state = deps.runtime();
    const found = writerOf(state === null ? null : (providerByKey(state, ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_VERSION, addOn)?.module ?? null));
    if (found === null) return null;
    const saved = await addOnSettingsRepo(deps.meta).getForInstall(install.row.id);
    const settings = plain(saved?.values ?? {});
    const writer = guardAccountingFile(found, deps.log);
    const about = writer.about(settings);
    return about === null ? null : { addOn, name: (install.document as { name?: string }).name ?? addOn, manifestId: install.row.id, about, writer, settings, settingsAt: Number(saved?.updatedAt ?? 0) };
  }

  function practice(): FileWriterHere {
    const settings = { company: 'Practice books' };
    return { addOn: DEMO_ACCOUNTING_FILE_KEY, name: 'Practice file', manifestId: null, about: demoAccountingFile.about(settings), writer: guardAccountingFile(demoAccountingFile, deps.log), settings, settingsAt: 0 };
  }

  /**
   * The writer for one company's books. An add-on may be there once for each
   * database, each with settings of its own: the install that names these books
   * is the one, the line's own first. None does: the line's own, or any, so
   * that the caller can say whose it names instead.
   */
  async function writerFor(addOn: string, company: string, manifestId: string | null = null): Promise<FileWriterHere | 'switched-off' | null> {
    if (addOn === DEMO_ACCOUNTING_FILE_KEY) return deps.practice ? practice() : null;
    const installs = await manifests.listByKey(addOn);
    const found: (FileWriterHere | 'switched-off' | null)[] = [];
    for (const install of [...installs.filter((one) => one.row.id === manifestId), ...installs.filter((one) => one.row.id !== manifestId)]) found.push(await read(install));
    const there = found.filter((one) => one !== null && one !== 'switched-off');
    const named = there.find((one) => one.about.company?.id === company);
    if (named !== undefined) return named;
    const ownIsOff = installs.some((one) => one.row.id === manifestId) && found[0] === 'switched-off';
    return ownIsOff ? 'switched-off' : (there[0] ?? (found.includes('switched-off') ? 'switched-off' : null));
  }

  /** What the owner agreed to for this line. Nothing: they never were asked. */
  async function agreedFor(channelId: string): Promise<AccountingFileCustomerField[]> {
    const said = (await booksRepo(deps.meta).answers(channelId)).find((one) => one.question === CUSTOMER_FIELDS)?.toldAbout ?? '';
    return said === '' ? [] : (said.split('+') as AccountingFileCustomerField[]);
  }

  return {
    writerFor,
    agreedFor,
    of: (channel: Pick<OutsideChannel, 'remoteKey' | 'manifestId'>) => writerFor(addOnOf(channel), channel.remoteKey.slice(channel.remoteKey.indexOf(':') + 1), channel.manifestId),

    /** Every install that writes files, and whose books its settings name. */
    async all(): Promise<FileWriterHere[]> {
      const state = deps.runtime();
      const out: FileWriterHere[] = deps.practice ? [practice()] : [];
      for (const key of new Set(state === null ? [] : providersFor(state, ACCOUNTING_FILE_CONTRACT, ACCOUNTING_FILE_VERSION).map((entry) => entry.addOnKey))) {
        for (const install of await manifests.listByKey(key)) {
          const found = await read(install);
          if (found !== null && found !== 'switched-off') out.push(found);
        }
      }
      return out;
    },

    async write(channel: OutsideChannel, wish: FileWish): Promise<FileMade | null> {
      const found = await this.of(channel);
      if (found === null || found === 'switched-off') return null;
      if (found.about.company?.id !== channel.remoteKey.slice(channel.remoteKey.indexOf(':') + 1)) return null;
      // What the format asks for now and the owner agreed to then: one more field goes nowhere until they say so.
      const agreed = await agreedFor(channel.id);
      const fields = found.about.customer.filter((one) => agreed.includes(one));
      const documents = wish.sends.map((one): AccountingFileDocument => {
        const { party, ...body } = one.body as Omit<AccountingDocument, 'on'>;
        return { ...body, kind: one.kind as AccountingDocument['kind'], on: one.on, key: one.id, customer: customerWith(party, fields) };
      });
      const file = found.writer.build({ settings: found.settings, from: wish.from, to: wish.to, madeAt: new Date(wish.madeAt).toISOString(), part: wish.part, documents });
      if (file === null) return null;
      return {
        service: found.addOn,
        name: file.name,
        bytes: file.bytes,
        lines: file.lines,
        placed: file.placed.map((one) => ({ id: one.document, line: one.line })),
        problems: file.problems.map((one) => ({ id: one.document, code: one.code, ref: one.ref ?? null })),
        notes: (file.notes ?? []).map((one) => ({ code: one.code, ref: one.ref ?? null })),
      };
    },
  };
}
export type BooksFiles = ReturnType<typeof createBooksFiles>;
