// SPDX-License-Identifier: MIT
/**
 * "Cancel a contract" (§ 356a BGB): the fields of the withdrawal declaration
 * and the rules each is held to. The same numbers build the `withdrawals`
 * table (`./manifest`), so the form a browser checks and the row Adminium
 * stores never disagree; Adminium remains the judge.
 *
 * What is typed is kept as typed and quoted back in a receipt sent to any
 * address typed. So the order number takes at most 8 digits and the "which
 * items" box at most 6, never enough for a phone number, and neither takes a
 * web or e-mail address. Nothing is looked up: every declaration gets the same
 * answer and the same receipt, whether an order of that number exists or not.
 */

/** A text field's limits: characters, and digits where it is held to plain text. */
export interface FieldRule {
  max: number;
  /** Plain text only (no address, no `/ # @ < > = %`), with at most this many digits; absent: not held to plain text. */
  digits?: number;
}

/** The declaration's fields. `name` is a person's name: plain text, no digits. */
export const WITHDRAW_FIELDS = {
  name: { max: 80, digits: 0 },
  order_ref: { max: 40, digits: 8 },
  which: { max: 200, digits: 6 },
  email: { max: 254 },
} as const satisfies Record<string, FieldRule>;
export type WithdrawField = keyof typeof WITHDRAW_FIELDS;

/** What a declaration may say it cancels. */
export const WITHDRAW_SCOPES = ['all', 'some'] as const;
export type WithdrawScope = (typeof WITHDRAW_SCOPES)[number];

/** The fields a declaration must carry; `which` too when only some items are cancelled. */
export const WITHDRAW_REQUIRED: readonly WithdrawField[] = ['name', 'order_ref', 'email'];

/** Letters, marks, spaces, digits and the punctuation a sentence is written with, in Latin, CJK and Arabic script. */
const PLAIN = /^[\p{L}\p{M}\p{Nd} .,'’()&\-!?:;"¿¡«»„“”，。、！？：；「」『』・،؛؟]*$/u;
const DIGIT = /\p{Nd}/gu;
const EMAIL = /^[^\s@<>()[\]\\,;:"]+@[^\s@<>()[\]\\,;:"]+\.[^\s@<>()[\]\\,;:".]{2,}$/u;

/** Why a field is refused, as a key the app turns into its own words. */
export type FieldProblem = 'missing' | 'too-long' | 'digits' | 'plain' | 'email';

/** A declaration as the form holds it. */
export interface WithdrawValues {
  name?: string | null;
  order_ref?: string | null;
  scope?: WithdrawScope | null;
  which?: string | null;
  email?: string | null;
}

/** One field's problem, or null. `required` says whether an empty value is a problem. */
export function fieldProblem(field: WithdrawField, value: string | null | undefined, required: boolean): FieldProblem | null {
  const text = (value ?? '').trim();
  if (text === '') return required ? 'missing' : null;
  const rule: FieldRule = WITHDRAW_FIELDS[field];
  if (text.length > rule.max) return 'too-long';
  if (field === 'email') return EMAIL.test(text) ? null : 'email';
  if (!isPlain(text)) return 'plain';
  if ((text.match(DIGIT)?.length ?? 0) > (rule.digits ?? Infinity)) return 'digits';
  return null;
}

/** Whether a text is plain: the letters and punctuation a sentence is written with, and no web address. */
export function isPlain(text: string): boolean {
  const lower = text.toLowerCase();
  return PLAIN.test(text) && !lower.includes('://') && !lower.includes('www.');
}

/** Whether a text is an e-mail address, by the form's own rule. */
export const isEmailAddress = (text: string): boolean => EMAIL.test(text);

/**
 * Every field's problem, for the form's first step. The browser's check only:
 * Adminium holds the stored row to the same rules and to more (web addresses
 * written without `www.`), and its answer wins.
 */
export function checkWithdrawal(values: WithdrawValues): Partial<Record<WithdrawField, FieldProblem>> {
  const out: Partial<Record<WithdrawField, FieldProblem>> = {};
  const some = values.scope === 'some';
  for (const field of Object.keys(WITHDRAW_FIELDS) as WithdrawField[]) {
    const problem = fieldProblem(field, values[field], WITHDRAW_REQUIRED.includes(field) || (field === 'which' && some));
    if (problem !== null) out[field] = problem;
  }
  return out;
}
