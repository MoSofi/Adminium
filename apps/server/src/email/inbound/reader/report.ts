// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A DELIVERY REPORT: the mail a server sends back when a mail it was handed
 * could not be delivered (RFC 3464), or a feedback report (RFC 5965, "marked
 * as spam").
 *
 * On a plain mailbox with SMTP sending this is the only way a bounce is ever
 * heard of: the relay took the mail, and the receiving server refused it
 * later. Such a report has an empty return path, so the loop guard would drop
 * it; it is read FIRST, and the thread decides what it moves.
 *
 * What a report proves: nothing about who sent it. Anyone can write one, so
 * it names a `Message-ID` and the thread checks that against what it really
 * sent. It may put a ticket back in front of an agent. It never adds an
 * address to the do-not-email list: only a signed provider notice or a
 * refusal at send time does that.
 *
 * The recipients' status is read as the send path reads a refusal
 * (`email/refused.ts`): `5.1.x` (but not `5.1.7` and `5.1.8`, the sender's
 * address) and `5.2.1` mean the mailbox takes no mail; any other `5.x.x` is a
 * permanent failure of this one mail; `4.x.x` is a delay.
 */
import { outboxJobOfMessageId, sendIdOfMessageId } from '../../message-id.js';
import { mailboxStatus } from '../../refused.js';
import { headerLines } from '../head.js';

/** Recipients kept from one report. */
export const REPORT_RECIPIENTS_MAX = 50;

export type DeliveryAction = 'failed' | 'delayed' | 'delivered' | 'relayed' | 'expanded';
const ACTIONS: readonly string[] = ['failed', 'delayed', 'delivered', 'relayed', 'expanded'];

export interface DeliveryRecipient {
  /** The address it was for, lower case, or null when the report names none readable. */
  address: string | null;
  action: DeliveryAction | null;
  /** The enhanced status, as `5.1.1`. */
  status: string | null;
  /** The receiving server's words, cut short. A stranger's words: shown as text, never as markup. */
  diagnostic: string | null;
  /** It will never arrive: `Action: failed` with a `5.x.x` status. */
  permanent: boolean;
  /** The mailbox itself takes no mail (see the header). */
  mailboxGone: boolean;
}

export interface DeliveryReport {
  type: 'delivery-status' | 'feedback-report';
  /** The `Message-ID` of the mail it is about, with its angle brackets; null when it names none. */
  originalMessageId: string | null;
  /** Whose mail that `Message-ID` names by its shape. Only a stored id proves it was ours. */
  names: { kind: 'outbox'; jobId: string } | { kind: 'campaign'; sendId: string } | null;
  recipients: DeliveryRecipient[];
  /** The worst of its recipients: one failure makes it `failed`. */
  outcome: 'failed' | 'delayed' | 'delivered' | 'other';
  /** A feedback report's type (`abuse`, `fraud`…), lower case. */
  feedbackType: string | null;
}

/** A parameter of a structured header value (`report-type=delivery-status`), lower case, or null. */
function parameterOf(value: string, name: string): string | null {
  const found = new RegExp(`;\\s*${name}\\s*=\\s*(?:"([^"]*)"|([^;\\s]+))`, 'iu').exec(value);
  return found === null ? null : (found[1] ?? found[2] ?? '').trim().toLowerCase();
}

/** Which report a mail is by its top `Content-Type`, or null when it is not one. */
export function reportTypeOf(contentType: string | null): DeliveryReport['type'] | null {
  if (contentType === null || !/^\s*multipart\/report\b/iu.test(contentType)) return null;
  const type = parameterOf(contentType, 'report-type');
  if (type === 'delivery-status' || type === 'global-delivery-status') return 'delivery-status';
  if (type === 'feedback-report') return 'feedback-report';
  return null;
}

/** A `Message-ID` as one `<…>`, or null. */
export function messageIdOf(value: string | null | undefined): string | null {
  if (value === null || value === undefined) return null;
  const bracketed = /<([^<>\s]{1,994})>/u.exec(value);
  if (bracketed !== null) return `<${bracketed[1]}>`;
  const bare = value.trim();
  return /^[^<>\s]{1,994}$/u.test(bare) && bare.includes('@') ? `<${bare}>` : null;
}

/** The blocks of a status part: groups of header lines between empty lines. */
function blocksOf(text: string): { name: string; value: string }[][] {
  return text
    .replace(/\r\n?/gu, '\n')
    .split(/\n[ \t]*\n/u)
    .map((block) => headerLines(block.trim()))
    .filter((block) => block.length > 0);
}

const field = (block: readonly { name: string; value: string }[], name: string): string | null => block.find((one) => one.name === name)?.value ?? null;

/** `rfc822; a@b` → `a@b`. */
function recipientAddress(value: string | null): string | null {
  if (value === null) return null;
  const semi = value.indexOf(';');
  const address = (semi >= 0 ? value.slice(semi + 1) : value).trim().replace(/^<|>$/gu, '').trim().toLowerCase();
  return address.includes('@') && address.length <= 254 && !/[\s<>]/u.test(address) ? address : null;
}

function statusOf(value: string | null): { text: string; parts: [number, number, number] } | null {
  const found = value === null ? null : /^\s*([245])\.(\d{1,3})\.(\d{1,3})\b/u.exec(value);
  return found === null ? null : { text: `${found[1]}.${found[2]}.${found[3]}`, parts: [Number(found[1]), Number(found[2]), Number(found[3])] };
}

/**
 * Reads a report from the mail's top `Content-Type`, its status part and the
 * headers it returned. Null when the mail is not a report.
 */
export function readReport(input: { contentType: string | null; status: string | null; returned: string | null }): DeliveryReport | null {
  const type = reportTypeOf(input.contentType);
  if (type === null) return null;
  const blocks = input.status === null ? [] : blocksOf(input.status);
  const [perMessage = [], ...perRecipient] = blocks;

  // The returned mail's own Message-ID first: that is the mail it is about. A field naming it is a fallback.
  const returned = input.returned === null ? [] : headerLines(input.returned.replace(/\r\n?/gu, '\n').split(/\n[ \t]*\n/u)[0] ?? '');
  const originalMessageId =
    messageIdOf(field(returned, 'message-id')) ?? messageIdOf(field(perMessage, 'original-message-id')) ?? messageIdOf(field(perMessage, 'x-original-message-id'));
  const job = outboxJobOfMessageId(originalMessageId);
  const send = job === null ? sendIdOfMessageId(originalMessageId) : null;

  const recipients: DeliveryRecipient[] = [];
  if (type === 'delivery-status') {
    for (const block of perRecipient.slice(0, REPORT_RECIPIENTS_MAX)) {
      const actionWord = (field(block, 'action') ?? '').trim().toLowerCase();
      const action = ACTIONS.includes(actionWord) ? (actionWord as DeliveryAction) : null;
      const status = statusOf(field(block, 'status'));
      const diagnostic = field(block, 'diagnostic-code');
      const permanent = action === 'failed' && status !== null && status.parts[0] === 5;
      recipients.push({
        address: recipientAddress(field(block, 'final-recipient') ?? field(block, 'original-recipient')),
        action,
        status: status?.text ?? null,
        diagnostic: diagnostic === null ? null : diagnostic.slice(0, 300),
        permanent,
        mailboxGone: permanent && mailboxStatus(status!.parts),
      });
    }
  }
  const actions = new Set(recipients.map((one) => one.action));
  const outcome = actions.has('failed') ? 'failed' : actions.has('delayed') ? 'delayed' : actions.has('delivered') || actions.has('relayed') || actions.has('expanded') ? 'delivered' : 'other';
  const feedback = type === 'feedback-report' ? field(perMessage, 'feedback-type') : null;
  return {
    type,
    originalMessageId,
    names: job !== null ? { kind: 'outbox', jobId: job } : send !== null ? { kind: 'campaign', sendId: send } : null,
    recipients,
    outcome,
    feedbackType: feedback === null ? null : feedback.trim().toLowerCase().slice(0, 32),
  };
}
