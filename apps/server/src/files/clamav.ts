// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE OWNER'S CLAMAV, behind the scanner seam (`scanner.ts`).
 *
 * Settings → Storage → File scanning names where the owner's clamd listens
 * (`files.scanner`): a socket on this machine, or a host and port. A host goes
 * through the mail server's guard (`checkSmtpHost`), asked when it is saved
 * and again before every call: metadata addresses always refused, and under a
 * strict network policy this machine and its own network too, the checked
 * address the one dialled. Adminium never installs or runs ClamAV itself.
 *
 * What a file gets:
 *   - nothing set up: no answer at all, and the caller says "no scanner";
 *   - `clean` or `found`, from clamd;
 *   - `unavailable` for every way it can fail to answer (down, refused, past
 *     its time, past its size limit, a host the guard refuses). Never thrown,
 *     and never read as clean: the caller keeps the file "not scanned".
 *
 * Its health is what the last call found. The Settings card shows the last
 * answer kept in memory ({@link ClamavScanner.lastHealth}) at once, then asks
 * it live ({@link ClamavScanner.health}), and its "Test" sends the standard
 * anti-virus test file, which every scanner is built to find, so a daemon
 * that answers but finds nothing is told apart from one that works.
 *
 * Once per trouble, everyone who manages this server's storage is told when
 * files start being kept unscanned: the stamp lives in `files.scannerToldAt`,
 * cleared by the next answer.
 */
import { settingsRepo, type MetaDb } from '@adminium/meta';

import { holdersOf } from '../forms/mail.js';
import { translatorFor } from '../i18n/server-i18n.js';
import type { EmailLogger } from '../email/send.js';
import { notify, type NotificationPublisher } from '../notifications/notify.js';
import { clamdPing, clamdScan, clamdVersion, type ClamdConnect, type ClamdFailure, type ClamdTarget } from './clamd.js';
import type { FileScanner, ScanInput, ScanVerdict } from './scanner.js';

/** The notice's kind: its own row in each person's notification settings. */
export const SCANNER_NOTICE = 'files.scanner';

/** Where the Settings card is. */
export const SCANNER_PAGE = '/studio/storage';

/** Where clamd listens, as the setting keeps it. */
export type ScannerSetting = { via: 'socket'; path: string } | { via: 'host'; host: string; port: number };

/** Why a scanner gave no answer: clamd's own failure, or a host the network guard refused. */
export type ScannerFailure = ClamdFailure | 'network-policy';

export interface ScannerHealth {
  /** `off`: none set up. `ok`: it answered. `down`: it did not. */
  state: 'off' | 'ok' | 'down';
  /** clamd's own `VERSION` line, while it answers. */
  version: string | null;
  reason: ScannerFailure | null;
  checkedAt: number | null;
}

/** What "Test" found: it answers, its version, and whether it found the standard test file. */
export interface ScannerCheck {
  ok: boolean;
  version: string | null;
  /** True when it found the test file, false when it answered and found nothing; null when it did not answer. */
  detects: boolean | null;
  reason: ScannerFailure | null;
}

export interface ClamavScanner extends FileScanner {
  /** Asked live: at most {@link QUICK_MS}. The answer is kept for {@link ClamavScanner.lastHealth}. */
  health(): Promise<ScannerHealth>;
  /** The last answer `health` got since this process started or the setting changed; null before any. Asks nothing. */
  lastHealth(): ScannerHealth | null;
  /** The setting changed: the answer kept was for another. */
  forget(): void;
  /** The whole test, with the saved setting or one not saved yet. */
  check(setting?: ScannerSetting): Promise<ScannerCheck>;
}

export interface ClamavDeps {
  meta: MetaDb;
  /** The host guard: the address to dial, null for the name; throws for a host that may not be called. */
  checkHost: (host: string) => Promise<string | null>;
  /** `PERMISSIONS.storageManage`: who is told when files start being kept unscanned. */
  manageGrant: string;
  hub?: NotificationPublisher | undefined;
  logger?: EmailLogger | undefined;
  /** `ADMINIUM_NETWORK_POLICY=strict`: a socket on this machine is never dialled, even one saved before. */
  strictNetwork?: boolean | undefined;
  /** The operator's word (`fileScanner`): false on a trial, where one saved before is never dialled. Default: allowed. */
  allowed?: (() => boolean) | undefined;
  connect?: ClamdConnect | undefined;
  now?: (() => number) | undefined;
}

/** How long a health or test call waits. A scan waits `files.scannerTimeoutSeconds`. */
const QUICK_MS = 5_000;

/**
 * The standard anti-virus test file (EICAR's), put together here so that no
 * file of Adminium's holds it whole for a scanner on a developer's machine
 * to quarantine.
 */
function testFile(): Uint8Array {
  return new TextEncoder().encode(['X5O!P%@AP[4\\PZX54(P^)7CC)7}$', 'EICAR-STANDARD-', 'ANTIVIRUS-TEST-FILE!$H+H*'].join(''));
}

export function createClamavScanner(deps: ClamavDeps): ClamavScanner {
  const now = deps.now ?? Date.now;
  const settings = settingsRepo(deps.meta);
  const allowed = deps.allowed ?? (() => true);
  let kept: ScannerHealth | null = null;
  /** The saved setting, or none while the operator does not allow one. */
  const saved = async (): Promise<ScannerSetting | null> => (allowed() ? settings.get('files.scanner') : null);

  async function targetOf(setting: ScannerSetting): Promise<ClamdTarget | { failure: 'network-policy' }> {
    if (setting.via === 'socket') return deps.strictNetwork === true ? { failure: 'network-policy' } : { path: setting.path };
    try {
      const address = await deps.checkHost(setting.host);
      return { host: address ?? setting.host, port: setting.port };
    } catch {
      return { failure: 'network-policy' };
    }
  }

  async function toldDown(reason: ScannerFailure): Promise<void> {
    try {
      if ((await settings.get('files.scannerToldAt')) !== null) return;
      await settings.set('files.scannerToldAt', now(), { updatedBy: null });
      for (const userId of await holdersOf(deps.meta, deps.manageGrant)) {
        const i18n = await translatorFor(deps.meta, userId);
        const title = i18n.t('email:scanner.downTitle', { defaultValue: 'Files are being kept without a malware scan' });
        const body = i18n.t('email:scanner.downBody', {
          defaultValue: "The malware scanner set up in Storage did not answer, so files people send are kept as not scanned: a download only, never shown. Open Storage to see why and test it.",
        });
        await notify(deps.meta, { userId, kind: SCANNER_NOTICE, title, body, actionUrl: SCANNER_PAGE }, { at: now(), ...(deps.hub === undefined ? {} : { hub: deps.hub }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) });
      }
      deps.logger?.warn({ reason }, 'the malware scanner did not answer');
    } catch (error) {
      deps.logger?.warn({ err: error }, 'a scanner notice could not be written');
    }
  }

  async function answered(): Promise<void> {
    try {
      if ((await settings.get('files.scannerToldAt')) !== null) await settings.set('files.scannerToldAt', null, { updatedBy: null });
    } catch {
      // The next answer clears it.
    }
  }

  async function scanWith(setting: ScannerSetting, source: Uint8Array | AsyncIterable<Uint8Array>, timeoutMs: number): Promise<ScanVerdict & { failure?: ScannerFailure }> {
    const target = await targetOf(setting);
    if ('failure' in target) return { verdict: 'unavailable', reason: target.failure, failure: target.failure };
    const verdict = await clamdScan(target, source, timeoutMs, deps.connect);
    if (verdict.verdict === 'unavailable') return { verdict: 'unavailable', reason: verdict.reason, failure: verdict.reason };
    return verdict;
  }

  return {
    async configured() {
      return (await saved()) !== null;
    },

    async scan(input: ScanInput) {
      const setting = await saved();
      if (setting === null) return { verdict: 'unavailable', reason: 'no-scanner' };
      const timeoutMs = (await settings.get('files.scannerTimeoutSeconds')) * 1000;
      let source: Uint8Array | AsyncIterable<Uint8Array>;
      try {
        source = 'bytes' in input ? input.bytes : await input.open();
      } catch {
        return { verdict: 'unavailable', reason: 'unreadable' };
      }
      let verdict: Awaited<ReturnType<typeof scanWith>>;
      try {
        verdict = await scanWith(setting, source, timeoutMs);
      } finally {
        // A kept file opened for the scan and not read to its end (no answer, a refusal): its handle is let go here.
        (source as { destroy?: () => void }).destroy?.();
      }
      if (verdict.verdict === 'unavailable') {
        if (verdict.failure !== undefined && verdict.failure !== 'too-big') await toldDown(verdict.failure);
        return { verdict: 'unavailable', reason: verdict.reason };
      }
      await answered();
      return verdict;
    },

    async health() {
      const setting = await saved();
      if (setting === null) return (kept = { state: 'off', version: null, reason: null, checkedAt: null });
      const at = now();
      const target = await targetOf(setting);
      if ('failure' in target) return (kept = { state: 'down', version: null, reason: target.failure, checkedAt: at });
      const version = await clamdVersion(target, QUICK_MS, deps.connect);
      if (!version.ok) return (kept = { state: 'down', version: null, reason: version.failure, checkedAt: at });
      return (kept = { state: 'ok', version: version.line.slice(0, 200), reason: null, checkedAt: at });
    },

    lastHealth() {
      return kept;
    },

    forget() {
      kept = null;
    },

    async check(given) {
      if (!allowed()) return { ok: false, version: null, detects: null, reason: null };
      const setting = given ?? (await saved());
      if (setting === null) return { ok: false, version: null, detects: null, reason: null };
      const target = await targetOf(setting);
      if ('failure' in target) return { ok: false, version: null, detects: null, reason: target.failure };
      const ping = await clamdPing(target, QUICK_MS, deps.connect);
      if (!ping.ok) return { ok: false, version: null, detects: null, reason: ping.failure };
      const version = await clamdVersion(target, QUICK_MS, deps.connect);
      const scanned = await clamdScan(target, testFile(), QUICK_MS, deps.connect);
      if (scanned.verdict === 'unavailable') return { ok: false, version: version.ok ? version.line.slice(0, 200) : null, detects: null, reason: scanned.reason };
      if (given === undefined) await answered();
      return { ok: scanned.verdict === 'found', version: version.ok ? version.line.slice(0, 200) : null, detects: scanned.verdict === 'found', reason: null };
    },
  };
}
