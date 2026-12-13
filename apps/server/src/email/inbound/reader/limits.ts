// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE MAIL READER'S LIMITS, in one place, because a mail is whatever any
 * stranger on the internet chose to send.
 *
 * Two kinds of limit, and both are needed:
 *  - the parser's own (size, parts, depth, header bytes), which turn a
 *    hostile shape into a refusal with a reason staff can read;
 *  - the worker thread's (heap, stack, time), which stop a bug INSIDE the
 *    parser: a limit the parser checks cannot stop the parser looping or
 *    eating memory in code that runs before the check. A blown worker limit
 *    is a failed event, never a dead server.
 */

const KIB = 1024;
const MIB = 1024 * KIB;

/** The largest raw mail read at all (Gmail sends 25 MB; a larger one is refused before it is opened). */
export const MAIL_RAW_MAX = 25 * MIB;
/** MIME parts in one mail, the inline forwarded messages' included. */
export const MAIL_PARTS_MAX = 500;
/** How deep multiparts may nest. Real clients stay under ten. */
export const MAIL_DEPTH_MAX = 32;
/** Header bytes across every part. */
export const MAIL_HEADERS_MAX = 512 * KIB;
/** How deep a forwarded message inside a forwarded message is still read as text. Deeper ones stay parts. */
export const MAIL_FORWARD_DEPTH_MAX = 3;
/** Addresses rendered from forwarded messages' headers. */
export const MAIL_FORWARDED_ADDRESSES_MAX = 1000;

/** Headers of the mail itself handed back from the worker, and the longest value kept of each. */
export const MAIL_HEADER_COUNT_MAX = 1000;
export const MAIL_HEADER_VALUE_MAX = 16 * KIB;
/** Addresses kept from each of To, Cc and Reply-To. */
export const MAIL_ADDRESS_LIST_MAX = 50;
/** The longest subject kept, in characters. */
export const MAIL_SUBJECT_MAX = 998;
/** Message-IDs kept from `References`: the first, and the newest after it. */
export const MAIL_REFERENCES_MAX = 20;

/** The longest HTML part turned into text. Past it, the text says it stopped. */
export const MAIL_HTML_MAX = 2 * MIB;
/** The longest full text kept in memory for the private file that holds it whole. */
export const MAIL_FULL_TEXT_MAX = 4 * MIB;
/**
 * Stored text stops here, in UTF-8 bytes, on every engine: a MySQL `TEXT`
 * column holds 65,535 bytes, and a long quoted thread in Arabic or Chinese
 * passes that easily. The whole text goes to a private file instead.
 */
export const MAIL_STORED_TEXT_MAX = 60_000;
/** The part of a delivery report read: its status fields and the returned headers. */
export const MAIL_REPORT_PART_MAX = 64 * KIB;

/** The worker's heap, its young space and its stack, in MB. */
export const MAIL_WORKER_HEAP_MB = 256;
export const MAIL_WORKER_YOUNG_MB = 48;
export const MAIL_WORKER_STACK_MB = 4;
/** A parse that takes longer than this is stopped, and the mail ends failed. */
export const MAIL_WORKER_TIMEOUT_MS = 20_000;
/** Parses at once. The job worker has two slots; this keeps a burst from taking both forever. */
export const MAIL_PARSES_AT_ONCE = 2;
/** Mails waiting for a parse slot. Past this, a mail waits in the store instead, using none of its tries. */
export const MAIL_PARSES_WAITING_MAX = 16;
