// SPDX-License-Identifier: AGPL-3.0-only
/** The files that come with a received mail (`store.ts`), and their rows (`repo.ts`). */
export {
  createMailFiles,
  MAIL_FILE_HOLD_RECOVER_MS,
  MAIL_FILE_MAX_BYTES,
  MAIL_FILE_TYPES,
  MAIL_FILE_WAIT_MS,
  MAIL_FILES_MAX,
  MAIL_FULL_TEXT_NAME,
  MAIL_FULL_TEXT_PART,
  MAIL_INLINE_MIN_BYTES,
  MAIL_PREVIEW_TYPES,
  type HeldMailFiles,
  type MailFile,
  type MailFiles,
  type MailFilesDeps,
  type MailFilesTaken,
  type MailFileServed,
} from './store.js';
export { MAIL_FILE_REFUSALS, MAIL_FILE_STATES, mailFilesRepo, type MailFileOwner, type MailFileRefusal, type MailFileState } from './repo.js';
