// SPDX-License-Identifier: MIT
/**
 * The cancel page's fields (§ 312k BGB) and the rules each is held to: the
 * type of cancellation and, for an extraordinary one, the reason (Abs. 2
 * S. 3 Nr. 1 a); the name and address that identify the person (b, e); the
 * plan that identifies the contract (c), with the member's first name where
 * one person pays for several on one plan (a parent for two children); the
 * end (d, the earliest possible when none is given). Adminium holds what it is sent to the same rules and
 * remains the judge.
 *
 * What is typed is quoted back in the receipt sent to the address typed, so
 * the name and the reason are plain text with few digits and no web or
 * e-mail address, as the withdrawal form's (`./withdraw-form`).
 */
import { isEmailAddress, isPlain, type FieldProblem, type FieldRule } from './withdraw-form.js';

/** The type of cancellation. */
export const CANCEL_KINDS = ['ordinary', 'extraordinary'] as const;
export type CancelKind = (typeof CANCEL_KINDS)[number];

/** The typed fields and their limits. */
export const CANCEL_FIELDS = {
  name: { max: 120, digits: 0 },
  /** The member's first name, where the person cancelling pays for several on one plan; never a list of names on the page. */
  member: { max: 60, digits: 0 },
  reason: { max: 500, digits: 12 },
  email: { max: 254 },
} as const satisfies Record<string, FieldRule>;
export type CancelField = keyof typeof CANCEL_FIELDS;

/** A cancellation as the page holds it. `endsOn` is a day (`YYYY-MM-DD`), or empty for the earliest possible. */
export interface CancelValues {
  kind?: CancelKind | null;
  name?: string | null;
  member?: string | null;
  reason?: string | null;
  email?: string | null;
  endsOn?: string | null;
}

const DAY = /^\d{4}-\d{2}-\d{2}$/;

/** One field's problem, or null. */
export function cancelFieldProblem(field: CancelField, value: string | null | undefined, required: boolean): FieldProblem | null {
  const text = (value ?? '').trim();
  if (text === '') return required ? 'missing' : null;
  if (text.length > CANCEL_FIELDS[field].max) return 'too-long';
  // The same plain-text and address rules as the withdrawal form's, with this field's limits.
  if (field === 'email') return isEmailAddress(text) ? null : 'email';
  if (!isPlain(text)) return 'plain';
  return (text.match(/\p{Nd}/gu)?.length ?? 0) > CANCEL_FIELDS[field].digits ? 'digits' : null;
}

/** Every problem of the page, for its check before sending; `endsOn` refused unless a day. */
export function checkCancellation(values: CancelValues): Partial<Record<CancelField | 'endsOn', FieldProblem>> {
  const out: Partial<Record<CancelField | 'endsOn', FieldProblem>> = {};
  const name = cancelFieldProblem('name', values.name, true);
  if (name !== null) out.name = name;
  const email = cancelFieldProblem('email', values.email, true);
  if (email !== null) out.email = email;
  const member = cancelFieldProblem('member', values.member, false);
  if (member !== null) out.member = member;
  const reason = cancelFieldProblem('reason', values.reason, values.kind === 'extraordinary');
  if (reason !== null) out.reason = reason;
  const day = (values.endsOn ?? '').trim();
  if (day !== '' && (!DAY.test(day) || Number.isNaN(Date.parse(`${day}T00:00:00Z`)))) out.endsOn = 'plain';
  return out;
}
