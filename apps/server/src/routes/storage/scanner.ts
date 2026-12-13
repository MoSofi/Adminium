// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Settings → Storage → File scanning: where the owner's ClamAV listens
 * (`files/clamav.ts`), what it last answered, and a Test. Under the storage
 * grant, with the destinations beside it (`index.ts`): a scanner decides
 * whether a stranger's file is kept, so it is not `settings.manage`.
 *
 *   GET    /storage/scanner        the setting, the last health answer kept (asks nothing), and whether files are kept unscanned
 *   GET    /storage/scanner/health its health asked live: at most 5 seconds, so the card is drawn before it
 *   PUT    /storage/scanner        set it up (a host past the network guard; a socket not under a strict network), only where clamd answers PING
 *   DELETE /storage/scanner        none: files are kept with the type check alone
 *   POST   /storage/scanner/test   ping, version and the standard test file, saved or not; a 200 whatever it found
 *
 * A setting not saved yet that does not answer as clamd is refused, or
 * tested, with one answer whatever the reason (`unreachable`), never sooner
 * than a call may wait: the storage right never learns which ports of this
 * machine are open, and strangers' files are handed to clamd alone.
 *
 * Off on a trial (`fileScanner`). Nothing here is secret: a path, a host and
 * a port.
 */
import { settingsRepo, type MetaDb } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';
import type { ZodTypeProvider } from 'fastify-type-provider-zod';

import { audited } from '../../audit/coverage.js';
import { ValidationFailedError } from '../../errors.js';
import type { ClamavScanner, ScannerSetting } from '../../files/clamav.js';
import { policyOf, refuseUnlessAllowed } from '../../trial/refuse.js';
import { rescanSkipped } from '../../files/rescan.js';
import { scannerHealthReply, scannerReply, scannerSaveBody, scannerTestBody, scannerTestReply, type ScannerView } from './schema.js';

export interface ScannerRoutesDeps {
  meta: MetaDb;
  scanner: ClamavScanner;
  /** The mail server's host guard: the address to dial, null for the name; throws for a host that may not be called. */
  checkHost: (host: string) => Promise<string | null>;
  /** `ADMINIUM_NETWORK_POLICY=strict`: this machine is refused, and so is a socket on it. */
  strictNetwork: boolean;
}

export async function registerScannerRoutes(app: FastifyInstance, deps: ScannerRoutesDeps): Promise<void> {
  const typed = app.withTypeProvider<ZodTypeProvider>();
  const settings = settingsRepo(deps.meta);
  const allowed = (): boolean => policyOf(app).allows('fileScanner').allowed;
  const refuse = (): void => refuseUnlessAllowed(policyOf(app), 'fileScanner', 'The operator has switched the malware scanner off for this installation.');

  /** A setting this server may call: a host past the guard, a socket only where this machine may be called. */
  async function checked(setting: ScannerSetting): Promise<void> {
    if (setting.via === 'socket') {
      if (deps.strictNetwork) throw new ValidationFailedError('This installation calls no service on its own machine, so the scanner must be named by a host and port.', { path: 'network-policy' });
      return;
    }
    await deps.checkHost(setting.host);
  }

  async function view(): Promise<ScannerView> {
    return {
      setting: await settings.get('files.scanner'),
      timeoutSeconds: await settings.get('files.scannerTimeoutSeconds'),
      allowed: allowed(),
      socketAllowed: !deps.strictNetwork,
      health: deps.scanner.lastHealth(),
      toldAt: await settings.get('files.scannerToldAt'),
      unscannable: await rescanSkipped(deps.meta),
    };
  }

  typed.get('/storage/scanner', { schema: { response: { 200: scannerReply } } }, async () => ({ data: await view() }));

  typed.get('/storage/scanner/health', { schema: { response: { 200: scannerHealthReply } } }, async () => ({ data: await deps.scanner.health() }));

  typed.put(
    '/storage/scanner',
    { config: { audit: audited('rbac') }, schema: { body: scannerSaveBody, response: { 200: scannerReply } } },
    async (request) => {
      refuse();
      const setting = request.body.setting;
      await checked(setting);
      // Strangers' bytes go to clamd alone: a setting where nothing answers PING with PONG is not saved, whatever answered instead.
      if (!(await deps.scanner.answers(setting))) {
        throw new ValidationFailedError('Nothing answering as ClamAV’s clamd was found there. Check the address, and that clamd is running.', { path: 'setting', reason: 'unreachable' });
      }
      const by = { updatedBy: request.user?.id ?? null };
      const before = await settings.get('files.scanner');
      await settings.set('files.scanner', setting, by);
      if (request.body.timeoutSeconds !== undefined) await settings.set('files.scannerTimeoutSeconds', request.body.timeoutSeconds, by);
      await settings.set('files.scannerToldAt', null, by);
      deps.scanner.forget();
      await app.rbac.audit(request, { category: 'settings', action: 'storage.scanner.set', changes: { before: { setting: before }, after: { setting, timeoutSeconds: request.body.timeoutSeconds ?? null } } });
      return { data: await view() };
    },
  );

  typed.delete('/storage/scanner', { config: { audit: audited('rbac') }, schema: { response: { 200: scannerReply } } }, async (request) => {
    const before = await settings.get('files.scanner');
    const by = { updatedBy: request.user?.id ?? null };
    await settings.set('files.scanner', null, by);
    await settings.set('files.scannerToldAt', null, by);
    deps.scanner.forget();
    await app.rbac.audit(request, { category: 'settings', action: 'storage.scanner.remove', changes: { before: { setting: before }, after: { setting: null } } });
    return { data: await view() };
  });

  typed.post(
    '/storage/scanner/test',
    { config: { audit: audited('rbac') }, schema: { body: scannerTestBody, response: { 200: scannerTestReply } } },
    async (request) => {
      refuse();
      if (request.body.setting !== undefined) await checked(request.body.setting);
      const result = await deps.scanner.check(request.body.setting);
      await app.rbac.audit(request, { category: 'settings', action: 'storage.scanner.test', changes: { after: { draft: request.body.setting !== undefined, ok: result.ok, reason: result.reason } } });
      return { data: result };
    },
  );
}
