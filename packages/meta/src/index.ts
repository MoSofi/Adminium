// SPDX-License-Identifier: MIT
/**
 * @adminium/meta — the adminium_* meta-store.
 *
 * Kysely models for every BRIEF table, prefixed-ULID ids, the up-only
 * migration runner with checksum drift detection, thin typed repos, and the
 * first-run bootstrap. Dialect-portable across PostgreSQL, MySQL/MariaDB, and
 * SQLite; database drivers are injected by the caller (see connect.ts).
 *
 * Imports only kysely + zod (+ node: builtins) — the import matrix bans
 * engine/adapters/server imports here.
 */

export * from './ids.js';
export * from './view-sketch.js';
export * from './prefix.js';
export * from './columns.js';
export * from './connect.js';
export { KEPT_READS_MS, keptAnswer, keptRead, withKeptReads, withPlainReads } from './kept-reads.js';
export * from './schema/index.js';
export * from './migrations/index.js';
export * from './migrate-lock.js';
export * from './migrator.js';
export * from './relocate.js';
export * from './dump.js';
export * from './job-order.js';
export * from './repos/index.js';
export * from './bootstrap.js';
export * from './setup-token.js';
export { NO_MAILBOX_DOMAIN, isNoMailbox, isSignInName, signInKey, signInNameOf } from './sign-in-key.js';
