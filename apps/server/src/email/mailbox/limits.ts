// SPDX-License-Identifier: AGPL-3.0-only
/** Bounds every mailbox reader shares, IMAP or a provider's API. */

/** The largest message read whole. A larger one is stored as its header block. */
export const MAILBOX_MESSAGE_MAX = 25 * 1024 * 1024;
