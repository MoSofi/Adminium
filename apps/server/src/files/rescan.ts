// SPDX-License-Identifier: AGPL-3.0-only
/**
 * FILES KEPT "NOT SCANNED", SCANNED AGAIN once the owner's ClamAV answers.
 *
 * While the scanner was down, a stranger's file was kept as "not scanned"
 * (`scanner.ts`): a download only. This sweep, on its schedule, asks the
 * scanner's health first and does nothing while it does not answer. Then it
 * sends each such file to it once, in the order the files were made:
 *   - clean: the file is marked so, and a mail's picture may now be shown;
 *   - found: the file goes as one found at intake would never have been kept.
 *     Its bytes, then its file row, then what held it (a guest's upload, a
 *     mail's file) says so. Everyone who manages storage is told which file,
 *     and what was found;
 *   - too big for the scanner, or its bytes gone: it stays "not scanned", a
 *     download only, and is not sent again;
 *   - no answer: the sweep stops there and that file is sent again next time.
 *
 * "Once" is a cursor (`files.rescanAfter`): the id of the last file sent. Ids
 * sort by when a file was made, so a file kept unscanned later always comes
 * after it. A file is only looked at once it is {@link RESCAN_SETTLE_MS} old,
 * so the intake that is still scanning it has written its mark.
 */
import { filesRepo, publicUploadsRepo, settingsRepo, type MetaDb, type StoredFile } from '@adminium/meta';

import { mailFilesRepo } from '../email/inbound/attachments/repo.js';
import { MAIL_FILE_SETTLED_KEEP_MS, MAIL_PREVIEW_TYPES } from '../email/inbound/attachments/store.js';
import type { EmailLogger } from '../email/send.js';
import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import type { ClamavScanner } from './clamav.js';
import { SCAN_NAME_MAX } from './scanner.js';
import type { FileStore } from './store.js';

export const FILE_RESCAN_NAME = 'files-rescan';
export const FILE_RESCAN_CRON = '*/10 * * * *';

/** A file younger than this is left to the intake still scanning it. Past the longest scan a setting allows. */
export const RESCAN_SETTLE_MS = 10 * 60_000;

/** The most files one run sends; the rest wait for the next. */
export const RESCAN_MAX_PER_RUN = 500;

/** The notice's kind: its own row in each person's notification settings. */
export const RESCAN_FOUND_NOTICE = 'files.scan-found';

const PAGE = 100;

export interface FileRescanDeps {
  meta: MetaDb;
  storage: Pick<FileStore, 'open' | 'remove'>;
  scanner: Pick<ClamavScanner, 'configured' | 'scan' | 'health'>;
  /** `PERMISSIONS.storageManage`: who is told what was found. */
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  now?: (() => number) | undefined;
}

export interface FileRescanRun {
  /** Not asked: no scanner set up, or it did not answer. */
  waiting: 'no-scanner' | 'down' | null;
  clean: number;
  found: number;
  /** Too big for the scanner, or no bytes to read: left "not scanned", not sent again. */
  passed: number;
  /** It stopped answering part way: what is left is sent next time. */
  stopped: boolean;
}

export function createFileRescan(deps: FileRescanDeps) {
  const now = deps.now ?? Date.now;
  const files = filesRepo(deps.meta);
  const uploads = publicUploadsRepo(deps.meta);
  const mail = mailFilesRepo(deps.meta);
  const settings = settingsRepo(deps.meta);

  async function tell(file: StoredFile, finding: string | null): Promise<void> {
    try {
      for (const userId of await holdersOf(deps.meta, deps.manageGrant)) {
        const i18n = await translatorFor(deps.meta, userId);
        const title = i18n.t('email:scanner.foundTitle', { defaultValue: 'A file was removed: the malware scanner found something in it' });
        const body =
          finding === null
            ? i18n.t('email:scanner.foundBodyUnnamed', { name: file.filename, defaultValue: '“{name}” was kept as not scanned while the scanner did not answer. Scanned now, something was found in it, so it was removed.' })
            : i18n.t('email:scanner.foundBody', { name: file.filename, finding, defaultValue: '“{name}” was kept as not scanned while the scanner did not answer. Scanned now, it was found to hold {finding}, so it was removed.' });
        await notify(deps.meta, { userId, kind: RESCAN_FOUND_NOTICE, title, body }, { at: now(), ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });
      }
    } catch (error) {
      deps.logger?.warn({ err: error, file: file.id }, 'a scan finding could not be told');
    }
  }

  /** The file as one found at intake: bytes, file row, then what held it. False when the bytes would not go (sent again next time). */
  async function remove(file: StoredFile, finding: string | null): Promise<boolean> {
    const mailRow = await mail.byFile(file.id);
    const upload = await uploads.byFileId(file.id);
    try {
      await deps.storage.remove(file);
    } catch (error) {
      deps.logger?.warn({ err: error, file: file.id }, 'files rescan: a found file’s bytes could not be removed');
      return false;
    }
    await files.purge(file.id);
    if (mailRow !== null) await mail.markFound(mailRow.id, finding, now() + MAIL_FILE_SETTLED_KEEP_MS);
    if (upload !== null) await uploads.delete([upload.id]);
    deps.logger?.warn({ file: file.id, found: finding }, 'files rescan: the malware scanner found something in a file kept unscanned, which was removed');
    await tell(file, finding);
    return true;
  }

  async function markClean(file: StoredFile): Promise<void> {
    await files.setScan(file.id, 'clean');
    const mailRow = await mail.byFile(file.id);
    if (mailRow !== null) await mail.markClean(mailRow.id, mailRow.type !== null && MAIL_PREVIEW_TYPES.has(mailRow.type));
  }

  return {
    async sweep(): Promise<FileRescanRun> {
      const run: FileRescanRun = { waiting: null, clean: 0, found: 0, passed: 0, stopped: false };
      if (!(await deps.scanner.configured())) return { ...run, waiting: 'no-scanner' };
      if ((await deps.scanner.health()).state !== 'ok') return { ...run, waiting: 'down' };
      let after = await settings.get('files.rescanAfter');
      let sent = 0;
      while (sent < RESCAN_MAX_PER_RUN) {
        const due = await files.listNotScanned({ afterId: after, before: now() - RESCAN_SETTLE_MS, limit: Math.min(PAGE, RESCAN_MAX_PER_RUN - sent) });
        for (const file of due) {
          sent += 1;
          const verdict = await deps.scanner.scan({ open: async () => (await deps.storage.open(file)).stream, name: file.filename });
          if (verdict.verdict === 'unavailable') {
            if (verdict.reason !== 'too-big' && verdict.reason !== 'unreadable') return { ...run, stopped: true };
            run.passed += 1;
          } else if (verdict.verdict === 'clean') {
            await markClean(file);
            run.clean += 1;
          } else {
            // eslint-disable-next-line no-control-regex -- a scanner's words, kept as plain text
            const name = verdict.name.replace(/[\u0000-\u001f\u007f]/g, ' ').trim().slice(0, SCAN_NAME_MAX);
            if (!(await remove(file, name === '' ? null : name))) return { ...run, stopped: true };
            run.found += 1;
          }
          after = file.id;
          await settings.set('files.rescanAfter', after, { updatedBy: null });
        }
        if (due.length < PAGE) break;
      }
      return run;
    },
  };
}

export type FileRescan = ReturnType<typeof createFileRescan>;
