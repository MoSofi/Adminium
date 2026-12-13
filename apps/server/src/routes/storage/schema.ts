// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Zod schemas for storage destinations.
 *
 * THE SECRET IS ASYMMETRIC AND THAT IS THE POINT. It goes IN on create and on
 * an explicit replace; it never comes back out. Reads carry `hasSecret: true`
 * and nothing more, so a route that renders a destination cannot serialize a
 * credential by accident and an editor cannot round-trip one it never saw.
 */

import { z } from 'zod';
import {
  localDestinationConfigSchema,
  s3DestinationConfigSchema,
  storageDestinationStatusSchema,
  storageDriverSchema,
  webdavDestinationConfigSchema,
} from '@adminium/meta';

export const destinationIdParams = z.object({ id: z.string().min(1) });

/** Per driver, so the wrong config for a driver is a 422 and not a stored lie. */
export const destinationSecret = z.union([
  z.object({ accessKeyId: z.string().min(1).max(200), secretAccessKey: z.string().min(1).max(400), sessionToken: z.string().max(4096).optional() }),
  z.object({ username: z.string().min(1).max(200), password: z.string().min(1).max(400) }),
]);

export const destinationCreateBody = z.object({
  name: z.string().min(1).max(80),
  driver: storageDriverSchema,
  config: z.union([localDestinationConfigSchema, s3DestinationConfigSchema, webdavDestinationConfigSchema]),
  secret: destinationSecret.optional(),
  /** Make it the default in the same transaction that creates it. */
  makeDefault: z.boolean().optional(),
});

export const destinationPatchBody = z.object({
  name: z.string().min(1).max(80).optional(),
  config: z.union([localDestinationConfigSchema, s3DestinationConfigSchema, webdavDestinationConfigSchema]).optional(),
  /**
   * Omitted keeps the stored credential; `null` clears it. The editor sends a
   * value only when the operator typed a new one, so "keep" is the
   * common case and needs no round trip.
   */
  secret: destinationSecret.nullable().optional(),
  disabled: z.boolean().optional(),
});

export const destinationView = z.object({
  id: z.string(),
  name: z.string(),
  driver: storageDriverSchema,
  config: z.union([localDestinationConfigSchema, s3DestinationConfigSchema, webdavDestinationConfigSchema]),
  /** True when a credential is stored. The credential itself never appears. */
  hasSecret: z.boolean(),
  isDefault: z.boolean(),
  status: storageDestinationStatusSchema,
  lastTestedAt: z.number().nullable(),
  lastError: z.string().nullable(),
  disabled: z.boolean(),
  createdAt: z.number(),
  updatedAt: z.number(),
  /** Live rows pointing here — what makes a delete refusal explicable. */
  fileCount: z.number(),
});
export type DestinationView = z.infer<typeof destinationView>;

export const destinationReply = z.object({ data: destinationView });
export const destinationsListReply = z.object({ data: z.array(destinationView) });

/**
 * The Test button. A FAILURE IS A 200, not a 4xx: "I could not reach your
 * bucket" is a successful answer to "can you reach my bucket", and an error
 * status would make the dashboard's error boundary swallow the provider's
 * message — which is the only part the operator can act on.
 */
export const destinationTestReply = z.object({
  data: z.union([
    z.object({ ok: z.literal(true), latencyMs: z.number() }),
    z.object({ ok: z.literal(false), error: z.string() }),
  ]),
});

/** Test a draft before it is saved — the first-configuration path. */
export const destinationTestDraftBody = z.object({
  driver: storageDriverSchema,
  config: z.union([localDestinationConfigSchema, s3DestinationConfigSchema, webdavDestinationConfigSchema]),
  secret: destinationSecret.optional(),
});

export const storageMigrateBody = z.object({
  /** `null` is this server's disk — how "move everything off the box" is said. */
  from: z.string().min(1).nullable(),
  to: z.string().min(1).nullable(),
  kinds: z.array(z.string().min(1).max(20)).max(10).optional(),
});
export const storageMigrateReply = z.object({ data: z.object({ jobId: z.string() }) });

// ── the malware scanner (`files/clamav.ts`) ─────────────────────────────────

/** Where clamd listens. A socket is an absolute path on this machine; a host is a name or an address, and a port. */
export const scannerSettingBody = z.discriminatedUnion('via', [
  z.object({ via: z.literal('socket'), path: z.string().trim().min(2).max(1024).regex(/^\//, 'An absolute path, starting with /') }).strict(),
  z.object({ via: z.literal('host'), host: z.string().trim().min(1).max(253), port: z.number().int().min(1).max(65_535) }).strict(),
]);

export const scannerSaveBody = z.object({
  setting: scannerSettingBody,
  timeoutSeconds: z.number().int().min(5).max(300).optional(),
});

/** Test a scanner before it is saved, or the saved one (no `setting`). */
export const scannerTestBody = z.object({ setting: scannerSettingBody.optional() });

/** `unreachable`: a setting not saved yet that did not answer as clamd, whatever the reason. */
const scannerFailure = z.enum(['refused', 'no-socket', 'timeout', 'too-big', 'closed', 'error', 'not-clamd', 'network-policy', 'unreachable']);

const scannerHealth = z.object({
  state: z.enum(['off', 'ok', 'down']),
  version: z.string().nullable(),
  reason: scannerFailure.nullable(),
  checkedAt: z.number().nullable(),
});
export const scannerHealthReply = z.object({ data: scannerHealth });

export const scannerView = z.object({
  setting: scannerSettingBody.nullable(),
  timeoutSeconds: z.number(),
  /** Whether this installation lets one be set up (off on a trial). */
  allowed: z.boolean(),
  /** Whether a socket on this machine may be named: not under a strict network policy. */
  socketAllowed: z.boolean(),
  /** The last answer kept by this server since it started or the setting changed; null before any (`/storage/scanner/health` asks). */
  health: scannerHealth.nullable(),
  /** Since when the people who manage storage were told files are kept unscanned; null while it answers. */
  toldAt: z.number().nullable(),
  /** Files the rescan passed over after the scanner gave no answer for them again and again: still "not scanned", a download only. The newest named. */
  unscannable: z.object({
    count: z.number().int(),
    files: z.array(z.object({ id: z.string(), name: z.string(), createdAt: z.number() })),
  }),
});
export type ScannerView = z.infer<typeof scannerView>;
export const scannerReply = z.object({ data: scannerView });

/** "Test": a 200 whatever it found, as a destination's test is. */
export const scannerTestReply = z.object({
  data: z.object({ ok: z.boolean(), version: z.string().nullable(), detects: z.boolean().nullable(), reason: scannerFailure.nullable() }),
});
