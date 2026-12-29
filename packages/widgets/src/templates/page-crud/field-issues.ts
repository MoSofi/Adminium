// SPDX-License-Identifier: MIT
/**
 * REFUSED VALUES, IN THE READER'S LANGUAGE.
 *
 * The server answers a refused write with 422 and `details.fields = { <column>:
 * { code } }` — a CODE, never a sentence. The wording is chosen here, on the
 * client, for two reasons: the server's English would otherwise appear in the
 * middle of a translated screen, and the same code has to read the same way
 * whether it came back from Postgres, from a column rule, or from the form's
 * own check before the request was ever made.
 *
 * THE MAP IS AN EXHAUSTIVE LITERAL. `t('ui:formDialog.issue.' + code)` would
 * compile, pass every lint, and ship keys no bundle carries — `t()` renders its
 * fallback for a missing key, so the failure is invisible in English and
 * identical in all eight locales. Spelling every key out is what lets
 * `key-coverage.test.ts` see them.
 */

/** Every code a refusal can carry — the server's and the form's own. */
export const FIELD_ISSUE_CODES = [
  'required',
  'not-allowed',
  'choice-needed',
  'invalid',
  'invalid-character',
  'format',
  'too-short',
  'too-long',
  'too-small',
  'too-large',
  'out-of-range',
  'refused-range',
  'email',
  'url',
  'phone',
  'number',
  'integer',
  'duplicate',
  'unknown',
  'used-up',
  'plain-text',
  'not-found',
  'cannot-open',
  'reserved',
  'mention-unknown',
  'too-many-mentions',
  'place-unreadable',
  'place-short-link',
  'place-out-of-range',
  'place-unknown',
  'area-unreadable',
  'area-too-large',
  'file-not-here',
  'file-type',
  'file-too-large',
  'too-many-files',
] as const;

export type FieldIssueCode = (typeof FIELD_ISSUE_CODES)[number];

export interface FieldIssue {
  code: string;
  /** The bound a message needs: "Use at most {n} characters", "{min} or more". */
  n?: number | undefined;
  /** Why, where the code alone does not say it: `cannot-open` with `second-factor`. */
  reason?: string | undefined;
  /** With `refused-range`: the app's own words, by language. */
  words?: Readonly<Record<string, string>> | undefined;
}

/** The words for the reader: their language, one that shares its first part, US English; null where there are none. */
function readersWords(words: Readonly<Record<string, string>> | undefined): string | null {
  if (words === undefined) return null;
  const tag = typeof document === 'undefined' ? '' : document.documentElement.lang.toLowerCase();
  const all = Object.entries(words);
  const base = tag.split('-')[0];
  const found = all.find(([key]) => key.toLowerCase() === tag) ?? all.find(([key]) => key.toLowerCase().split('-')[0] === base);
  return found?.[1] ?? words['en-US'] ?? null;
}

type Translate = (key: string, fallback: string, args?: Record<string, unknown>) => string;

export function isFieldIssueCode(value: unknown): value is FieldIssueCode {
  return typeof value === 'string' && (FIELD_ISSUE_CODES as readonly string[]).includes(value);
}

/**
 * One refusal as a sentence. An unknown code — a newer server, a code this
 * build does not know — reads as the generic "not valid here" rather than as a
 * raw identifier: a person should never be shown `too_wibbly`.
 */
export function fieldIssueMessage(t: Translate, issue: FieldIssue): string {
  const n = issue.n;
  switch (issue.code) {
    case 'required':
      return t('ui:formDialog.issue.required', 'This field is required.');
    case 'not-allowed':
      return t('ui:formDialog.issue.notAllowed', 'Choose one of the listed values.');
    // Left out, the field would take a value this person's role may not give.
    case 'choice-needed':
      return t('ui:formDialog.issue.choiceNeeded', 'Choose a value here: your role may not leave this open.');
    case 'email':
      return t('ui:formDialog.issue.email', 'Enter a valid email address.');
    case 'url':
      return t('ui:formDialog.issue.url', 'Enter a valid web address.');
    case 'phone':
      return t('ui:formDialog.issue.phone', 'Enter a valid phone number.');
    case 'number':
      return t('ui:formDialog.issue.number', 'Enter a number.');
    case 'integer':
      return t('ui:formDialog.issue.integer', 'Enter a whole number.');
    case 'too-short':
      return t('ui:formDialog.issue.tooShort', 'Use at least {n} characters.', { n: n ?? 0 });
    case 'too-long':
      return t('ui:formDialog.issue.tooLong', 'Use at most {n} characters.', { n: n ?? 0 });
    case 'too-small':
      return t('ui:formDialog.issue.tooSmall', 'Must be {min} or more.', { min: n ?? 0 });
    case 'too-large':
      return t('ui:formDialog.issue.tooLarge', 'Must be {max} or less.', { max: n ?? 0 });
    case 'out-of-range':
      return t('ui:formDialog.issue.outOfRange', 'This number is out of range.');
    // A number the app refuses, for a reason only the app can say.
    case 'refused-range':
      return readersWords(issue.words) ?? t('ui:formDialog.issue.invalid', 'This value is not valid here.');
    case 'duplicate':
      return t('ui:formDialog.issue.duplicate', 'Already added.');
    // U+0000, usually pasted in from elsewhere: no database keeps it the same way.
    case 'invalid-character':
      return t('ui:formDialog.issue.invalidCharacter', 'This text contains a hidden character that cannot be saved. Type it again.');
    // A code typed (a discount, a presale) that finds none on offer; one whose uses are all taken.
    case 'unknown':
      return t('ui:formDialog.issue.unknownCode', 'No code like this is on offer here.');
    case 'used-up':
      return t('ui:formDialog.issue.usedUp', 'This code has been used as many times as it can be.');
    // A name or a note that may send nobody anywhere; a link to a row of an add-on that is not there.
    case 'plain-text':
      return t('ui:formDialog.issue.plainText', 'Use letters, spaces and ordinary punctuation only: no web or email address.');
    case 'not-found':
      return t('ui:formDialog.issue.notFound', 'This is no longer there. Choose another.');
    // A person who could not open what this record would list them on. What their account lacks is said only when the server did.
    case 'cannot-open':
      return issue.reason === 'second-factor'
        ? t('ui:formDialog.issue.cannotOpenSecondFactor', 'This person has not set up their second factor, and their role opens nothing without it. Ask them to set it up under Password & sessions, then save again.')
        : t('ui:formDialog.issue.cannotOpen', 'This person cannot open these records yet. They need a role that opens them and, if that role asks for one, a second factor set up on their account.');
    // Somebody named after an @ who does not sign in here (removed since, or typed by hand).
    case 'mention-unknown':
      return t('ui:formDialog.issue.mentionUnknown', 'Somebody mentioned here is not a person who signs in. Type @ and choose them from the list.');
    case 'too-many-mentions':
      return t('ui:formDialog.issue.tooManyMentions', 'Too many people are mentioned here. Mention fewer.');
    // A place or an area the server could not take. These words load with the map's own (`ui:widgets`).
    case 'place-unreadable':
      return t('ui:widgets.geo.place.issue.unreadable', 'This could not be read as a place. Choose a town from the list, or paste coordinates such as 30.0444, 31.2357.');
    case 'place-short-link':
      return t('ui:widgets.geo.place.issue.shortLink', 'A short link does not say where it leads, and it is not followed. Open it, then paste the full link or the coordinates.');
    case 'place-out-of-range':
      return t('ui:widgets.geo.place.issue.outOfRange', 'These coordinates are not on the map. Latitude runs from -90 to 90, longitude from -180 to 180.');
    case 'place-unknown':
      return t('ui:widgets.geo.place.issue.unknown', 'This town is not in the list any more. Choose it again.');
    case 'area-unreadable':
      return t('ui:widgets.geo.area.issue.unreadable', 'This could not be read as an area. Draw it again.');
    case 'area-too-large':
      return t('ui:widgets.geo.area.issue.tooLarge', 'This area has too many points. Draw it with fewer.');
    // A file column (an app's `column.file`): a file this record may not be given — not one the writer
    // uploaded here, or one another record keeps — one of a kind it does not take, too large, too many.
    case 'file-not-here':
      return t('ui:formDialog.issue.fileNotHere', 'This file cannot be kept here. Upload it again from this field.');
    case 'file-type':
      return t('ui:formDialog.issue.fileType', 'This kind of file is not taken here.');
    case 'file-too-large':
      return t('ui:formDialog.issue.fileTooLarge', 'This file is too large for this field.');
    case 'too-many-files':
      return t('ui:formDialog.issue.tooManyFiles', 'Keep at most {n} files here.', { n: n ?? 0 });
    // A discount code spelled like a voucher's or a gift card's: a typed value starting so would be taken for one of those.
    case 'reserved':
      return t('ui:formDialog.issue.reserved', 'A discount code cannot start like a voucher or a gift card code.');
    // `format` is the server's word for "a validation rule said no" with no
    // shape named; it reads as the general refusal, which is what it is.
    case 'format':
    case 'invalid':
    default:
      return t('ui:formDialog.issue.invalid', 'This value is not valid here.');
  }
}

/** The form-level line for a refusal with no column to put it under. */
export function formIssueMessage(t: Translate): string {
  return t('ui:formDialog.issue.form', 'Some values were refused. Check the marked fields.');
}

/**
 * The refusal an API client attached to its error, as messages by column.
 *
 * `fieldIssues` is what `apps/dashboard/src/api/crud.ts` puts on an `ApiError`
 * whose envelope carried `details.fields`. Anything else — a network failure, a
 * 500, a hook rejection — answers null and stays a toast.
 */
export function fieldMessagesOf(t: Translate, reason: unknown): Record<string, string> | null {
  if (typeof reason !== 'object' || reason === null || !('fieldIssues' in reason)) return null;
  const issues = (reason as { fieldIssues: unknown }).fieldIssues;
  if (typeof issues !== 'object' || issues === null) return null;
  const out: Record<string, string> = {};
  for (const [column, issue] of Object.entries(issues as Record<string, unknown>)) {
    if (typeof issue !== 'object' || issue === null) continue;
    const { code, n, reason: why, words } = issue as { code?: unknown; n?: unknown; reason?: unknown; words?: unknown };
    if (typeof code !== 'string') continue;
    out[column] = fieldIssueMessage(t, { code, ...(typeof n === 'number' ? { n } : {}), ...(typeof why === 'string' ? { reason: why } : {}), ...(typeof words === 'object' && words !== null ? { words: words as Record<string, string> } : {}) });
  }
  return Object.keys(out).length === 0 ? null : out;
}
