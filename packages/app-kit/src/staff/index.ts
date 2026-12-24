// SPDX-License-Identifier: MIT
/**
 * `./staff`: what a hosted staff side needs to boot from Adminium. The staff
 * config (`surface-config.json`), the same-origin session transport, the
 * snapshot port both transports satisfy, the nav contract's types, and the
 * storage keys of one install.
 *
 * It reads no build-time values: the app passes its baked base and whether it
 * is a hosted staff build.
 */
export {
  configBase,
  fetchSurfaceDocument,
  loadStaffConfig,
  parseStaffConfig,
  PARSED_KEYS,
  PASSED_THROUGH_KEYS,
  PAYMENTS_OFF,
  withInstall,
  type ExtendContext,
  type LoadStaffConfigOptions,
  type ParseOptions,
  type StaffAccess,
  type StaffAddOn,
  type StaffConfig,
  type StaffKit,
  type StaffMaps,
  type StaffOffline,
  type StaffPayments,
  type TableAction,
  type ThemePreference,
} from './config.js';
export {
  createSessionTransport,
  ACTING_HEADER,
  actingAs,
  INSTALL_HEADER,
  isSameOriginPath,
  NoAnswerError,
  rateLimitWait,
  retryAfterMs,
  SessionPortError,
  sessionPort,
  type CallOptions,
  type MutateOptions,
  type SessionPortOptions,
  type SessionTransport,
  type StaffFileBytes,
  type StaffFileSent,
  type StaffFileTarget,
  type TableOfRef,
  type TimezoneSource,
  type WriteMethod,
} from './session.js';
export type { ListCondition, ListOptions, SnapshotPort } from './snapshot-port.js';
export type { SurfaceNavEntry, SurfaceParamEntry } from '../url.js';
export { mountBase, mountKey, mountSuffix } from './mount.js';
