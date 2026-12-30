// SPDX-License-Identifier: MIT
/**
 * The `email.send` job handler — the delivery half of `email/send.ts`.
 *
 * It does four things: decrypt the sealed envelope, resolve the SMTP
 * transport from `adminium_settings`, read the bytes of every attachment and
 * inline image the message references, and hand the message over. Rendering
 * already happened at enqueue time, so nothing here reads a template, a
 * locale or a user row; a message that was queued is a message whose content
 * is final. What is NOT final at enqueue is the BYTES (39-email-templates-and-
 * campaigns.md D8): a fixed attachment is a library file whose bytes are read
 * right before `sendMail`, so a queue holding ten thousand copies of a PDF is
 * never a thing.
 *
 * A MISSING OR TRASHED FILE FAILS THE SEND LOUDLY. A receipt without its
 * document is worse than no receipt: the handler throws with the filename,
 * the worker retries on its schedule, and the row dead-letters where an
 * operator can see it — rather than the message going out with a hole in it.
 *
 * INTERNAL KIND, deliberately. `POST /jobs` lets a `jobs:manage` holder
 * hand-craft a payload for any non-internal kind. For this one that would be a
 * mail-relay primitive: pick any recipient, any subject, any HTML, sent from
 * the workspace's own verified domain. The `internal: true` flag is what keeps
 * `email.send` reachable only through `enqueueEmail`, where the content comes
 * from an operator-owned template.
 *
 * FAILURES RETRY. A refused connection or a 4xx from the relay throws, and the
 * worker's existing backoff owns the rest until `maxAttempts` lands the row in
 * terminal `failed` — the dead-letter state an operator can see in the jobs UI.
 * Silently completing would lose the mail with no trace.
 *
 * THE ROW A MESSAGE WAS SENT FOR SAYS SO. An app's outbox row reads `sent` from
 * the moment its mail is queued, so whatever ends the mail without its going
 * tells the row: the last try, a cancelled job, a mail this server holds back.
 * Where the row cannot be told just then (its database is away), a job of its
 * own tries again for some hours.
 */
import { z } from 'zod';
import { emailRunsRepo, emailSendsRepo, filesRepo, jobsRepo, type MetaDb } from '@adminium/meta';

import { decryptSecret } from '../config/secrets.js';
import { createSmtpTransport, emailSecretKey, resolveSmtpConfig } from '../email/config.js';
import { createMarketingMail, HARD_BOUNCED_SENTENCE, marketingSkipSentence, saidNoSentence, STOPPED_FOR_PURPOSE_SENTENCE, type MarketingMail } from '../email/marketing.js';
import { isShippedMark, loadMarkBytes } from '../email/marks.js';
import { campaignMessageId, campaignSendOfReport, outboxMessageId } from '../email/message-id.js';
import { UnreadableRecipientError } from '../email/readable.js';
import type { PermanentRefusal } from '../email/refused.js';
import { EMAIL_SEND_JOB_KIND, PLAIN_RECIPIENT, REPLY_TO, emailEnvelopeKey, type EmailSendReport } from '../email/send.js';
import {
  operatorMailOn,
  ownServerFrom,
  recipientsOf,
  relayDeliveryFrom,
  relayInUse,
  relaySent,
  trialMailOn,
  TRIAL_RECIPIENTS_PER_MESSAGE,
  userMailStopped,
} from '../email/trial-relay.js';
import type {
  EmailSendAttachmentRef,
  EmailSendInlineRef,
  EmailTransport,
  OutboundAttachment,
  SmtpConfig,
} from '../email/types.js';
import type { FileStore } from '../files/store.js';
import { QR_MAX_BYTES, qrCarries, qrPng } from '../qr/index.js';
import { CAMPAIGN_SKIP_DO_NOT_EMAIL, CAMPAIGN_SKIP_NOT_AGREED } from './email-campaign-checks.js';
import type { JobHandlerContext, JobRegistry } from './registry.js';

export { EMAIL_SEND_JOB_KIND };
/** Tells the row a message was sent for that it did not go, where that failed the first time. */
export const EMAIL_UNDELIVERED_JOB_KIND = 'email.undelivered';

/** A fixed attachment: the library file whose bytes travel with the message. */
export const emailSendAttachmentRefSchema: z.ZodType<EmailSendAttachmentRef> = z.object({
  fileId: z.string().min(1).max(36),
  filename: z.string().min(1).max(255),
});

/** An inline image the HTML references by `cid:` — a shipped mark, or a library file (the logo, a Files image). */
export const emailSendInlineRefSchema: z.ZodType<EmailSendInlineRef> = z.discriminatedUnion('kind', [
  z.object({ cid: z.string().min(1).max(80), kind: z.literal('mark'), mark: z.string().min(1).max(20) }),
  z.object({
    cid: z.string().min(1).max(80),
    kind: z.literal('file'),
    fileId: z.string().min(1).max(36),
    /** A picture from a row's file column: the most it may weigh, asked again of the file as it is now. */
    maxBytes: z.number().int().positive().optional(),
  }),
]);
export type { EmailSendAttachmentRef, EmailSendInlineRef };

const reportSchema = z.object({
  app: z.string().min(1).max(64),
  connectionId: z.string().min(1).max(64),
  table: z.string().min(1).max(200),
  pk: z.record(z.string(), z.union([z.string(), z.number()])),
  sentAt: z.number().int().optional(),
});

/**
 * The stored payload. `envelope` is opaque here — its schema is enforced by
 * {@link envelopeSchema} AFTER decryption, so a tampered row fails on the GCM
 * tag rather than on a shape check. `v: 1` rows (queued before wave 39) carry
 * no attachment or inline references and still deliver.
 */
export const emailSendPayloadSchema = z.object({
  v: z.number().int().min(1).max(4),
  templateKey: z.string().min(1).max(120),
  locale: z.string().min(2).max(35),
  envelope: z.string().min(1),
  attachments: z.array(emailSendAttachmentRefSchema).max(20).optional(),
  inline: z.array(emailSendInlineRefSchema).max(60).optional(),
  report: reportSchema.optional(),
});
export type EmailSendJobPayload = z.infer<typeof emailSendPayloadSchema>;

/** One `Message-ID`, in its angle brackets, on one line. */
const MESSAGE_ID = /^<[^<>\s@]{1,200}@[^<>\s@]{1,253}>$/;

const envelopeSchema = z.object({
  to: z.string().min(3),
  subject: z.string(),
  html: z.string(),
  text: z.string(),
  /** A configured sender's `Name <addr>`; absent = the transport's
   * `email.smtp.from`. */
  from: z.string().optional(),
  /**
   * Where a reply goes: one plain address (an app's house address). An older
   * server reading an envelope with it drops it and sends without the header.
   */
  replyTo: z.string().max(254).regex(REPLY_TO).optional(),
  /** QR codes the HTML shows (`v: 3`): drawn here, from their text, as PNGs. */
  qr: z
    .array(z.object({ cid: z.string().min(1).max(80), text: z.string().min(1).max(QR_MAX_BYTES).refine(qrCarries, `at most ${String(QR_MAX_BYTES)} bytes`) }))
    .max(60)
    .optional(),
  /** Marketing or service mail to a contact (`v: 4` for marketing); absent for mail to staff and server notices. */
  mailClass: z.enum(['marketing', 'service']).optional(),
  /** Sent by one of the server's account flows: system mail on a trial. An older server drops it. */
  account: z.literal(true).optional(),
  /** A marketing mail's `List-Unsubscribe` and `List-Unsubscribe-Post`. */
  headers: z
    .record(z.string().regex(/^List-Unsubscribe(-Post)?$/), z.string().max(2000).regex(/^[^\r\n]*$/))
    .optional(),
  /**
   * What a marketing mail was judged on when queued (`MarketingStanding`):
   * asked again at the hand-over. Absent on one queued before this was
   * carried: the do-not-email list alone is asked again then.
   */
  standing: z
    .object({
      purpose: z.enum(['newsletter', 'surveys']),
      basis: z.enum(['consent', 'existing-customers']),
      person: z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(500) }).nullable(),
    })
    .optional(),
  /**
   * A service mail sent for a consent purpose (a survey invitation): asked
   * again at the hand-over, so a "no" for that purpose given since it was
   * queued stops it. An older server drops it and sends.
   */
  objection: z
    .object({
      purpose: z.enum(['newsletter', 'surveys']),
      person: z.object({ connectionId: z.string().min(1).max(64), table: z.string().min(1).max(200), key: z.string().min(1).max(500) }).nullable(),
    })
    .optional(),
  /**
   * Where the mail stands in a conversation: the `Message-ID` it was given
   * when it was written (so a try again sends the very same mail), the one it
   * answers, and the thread before it. An older server drops it and sends
   * with one of its own making.
   */
  thread: z
    .object({
      messageId: z.string().regex(MESSAGE_ID),
      inReplyTo: z.string().regex(MESSAGE_ID).optional(),
      references: z.array(z.string().regex(MESSAGE_ID)).max(11).optional(),
    })
    .optional(),
  /** Sent by no person: a receipt or a notice, marked so no auto-reply answers it. */
  autoSubmitted: z.literal(true).optional(),
  /** The calendar entry the mail carries. An older server drops it and sends the mail without. */
  calendar: z.object({ method: z.enum(['REQUEST', 'CANCEL']), content: z.string().min(1).max(64_000) }).optional(),
});

/**
 * The mail server refused the address for good at send time (a 5xx to its
 * recipient, from a direct relay): the address went on the do-not-email
 * list, and the message is not tried again. The row it was sent for is told
 * at once, as a bounce.
 */
export class PermanentlyRefusedError extends Error {
  override readonly name = 'PermanentlyRefusedError';
  constructor(readonly refusal: PermanentRefusal) {
    super(`Refused for good: ${refusal.response === '' ? String(refusal.code) : refusal.response}`);
  }
}

/**
 * Not sent, and never tried: at the hand-over the address was on the
 * do-not-email list, no address, or said no; or, for service mail, mail to it
 * had bounced for good (`hard-bounce`).
 */
export class StoppedAtDeliveryError extends Error {
  override readonly name = 'StoppedAtDeliveryError';
  constructor(
    readonly why: 'do-not-email' | 'not-an-address' | 'not-agreed' | 'hard-bounce',
    sentence: string,
  ) {
    super(sentence);
  }
}

export interface EmailSendHandlerDeps {
  meta: MetaDb;
  /** `ADMINIUM_SECRET` — derives the key that opens the envelope. */
  secret: string;
  /** Transport factory; tests inject a recorder instead of a socket. */
  createTransport?: ((cfg: SmtpConfig) => EmailTransport) | undefined;
  /** Where attachment and inline-image bytes are read from. */
  storage?: FileStore | undefined;
  /**
   * A message sent for a row (an app's outbox) could not be delivered after
   * its last try: tell the row. Never throws into the job.
   */
  onGiveUp?: ((report: EmailSendReport, error: unknown) => Promise<void>) | undefined;
  /**
   * The relay took a message sent for a row (an app's outbox): stamp the row.
   * A failure here only means no proof: the mail has gone, so it never fails the job.
   */
  onAccepted?: ((report: EmailSendReport, at: number) => Promise<void>) | undefined;
  /**
   * What a marketing mail is signed and switched with at delivery, and what a
   * permanent refusal does to a contact's address (`email/marketing.ts`).
   * Made from `meta` and `secret` when absent.
   */
  marketing?: MarketingMail | undefined;
}

async function readAll(stream: AsyncIterable<Buffer | string>): Promise<Buffer> {
  const chunks: Buffer[] = [];
  for await (const chunk of stream) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
  return Buffer.concat(chunks);
}

/** The bytes of a LIVE library file — throws with the filename when it is
 * missing or trashed. */
async function readLibraryFile(
  deps: EmailSendHandlerDeps,
  fileId: string,
  filename: string,
  /** The most the file may weigh (a picture from a row's file column), asked of the file as it is now and of its bytes. */
  maxBytes?: number,
): Promise<{ content: Buffer; contentType: string; filename: string }> {
  const row = await filesRepo(deps.meta).findById(fileId);
  if (row === null || row.deletedAt !== null) {
    throw new Error(`attachment "${filename}" (${fileId}) is missing or in the trash — cannot deliver this message`);
  }
  const tooBig = () => new Error(`picture "${filename}" (${fileId}) is larger than ${String(maxBytes)} bytes — cannot deliver this message`);
  if (maxBytes !== undefined && row.sizeBytes > maxBytes) throw tooBig();
  if (deps.storage === undefined) {
    throw new Error(`attachment "${filename}" (${fileId}) cannot be read: no file store is wired to the email runner`);
  }
  const opened = await deps.storage.open({ destinationId: row.destinationId, storageKey: row.storageKey });
  const content = await readAll(opened.stream);
  if (maxBytes !== undefined && content.length > maxBytes) throw tooBig();
  return { content, contentType: row.mime, filename: row.filename };
}

/**
 * Every part the message needs, as bytes: inline images first (the HTML
 * references them), then the fixed attachments. Exported so the campaign
 * runner resolves them once per run rather than once per recipient.
 */
export async function resolveEmailParts(
  deps: EmailSendHandlerDeps,
  refs: { inline?: readonly EmailSendInlineRef[] | undefined; attachments?: readonly EmailSendAttachmentRef[] | undefined },
  /** QR codes from the sealed envelope: each drawn as a PNG under its `cid`. */
  qr: readonly { cid: string; text: string }[] = [],
): Promise<OutboundAttachment[]> {
  const parts: OutboundAttachment[] = [];
  for (const ref of refs.inline ?? []) {
    if (ref.kind === 'mark') {
      if (!isShippedMark(ref.mark)) throw new Error(`unknown brand mark "${ref.mark}"`);
      const mark = await loadMarkBytes(ref.mark);
      parts.push({ filename: mark.filename, content: mark.content, contentType: mark.contentType, cid: ref.cid });
    } else {
      const file = await readLibraryFile(deps, ref.fileId, ref.cid, ref.maxBytes);
      parts.push({ filename: file.filename, content: file.content, contentType: file.contentType, cid: ref.cid });
    }
  }
  // A ticket's QR code, drawn from its text here and nowhere earlier: the PNG is never stored.
  for (const code of qr) {
    parts.push({ filename: `${code.cid}.png`, content: qrPng(code.text), contentType: 'image/png', cid: code.cid });
  }
  for (const ref of refs.attachments ?? []) {
    const file = await readLibraryFile(deps, ref.fileId, ref.filename);
    parts.push({ filename: ref.filename, content: file.content, contentType: file.contentType });
  }
  return parts;
}

/** A campaign row's reason, and an outbox row's sentence, when a marketing mail's recipient is not one plain address. */
const NOT_AN_ADDRESS = 'not-an-address';
const MARKETING_OFF = 'marketing email needs a mail server of your own';
const NOT_AN_ADDRESS_SENTENCE = 'Not sent: the recipient is not one plain e-mail address';

/** Registers the `email.send` handler on `registry` (internal kind). */
export function registerEmailSendHandler(registry: JobRegistry, deps: EmailSendHandlerDeps): void {
  const makeTransport = deps.createTransport ?? createSmtpTransport;
  const marketing = deps.marketing ?? createMarketingMail({ meta: deps.meta, secret: deps.secret });

  /** Tells the row a message was sent for that it did not go. Never a throw into the mail's own job. */
  async function undelivered(report: EmailSendReport | undefined, error: unknown): Promise<void> {
    if (report === undefined || deps.onGiveUp === undefined) return;
    try {
      await deps.onGiveUp(report, error);
    } catch {
      await jobsRepo(deps.meta)
        .enqueue({ kind: EMAIL_UNDELIVERED_JOB_KIND, payload: { report, detail: (error instanceof Error ? error.message : String(error)).slice(0, 500) }, runAt: Date.now() + 60_000, maxAttempts: 10 })
        .catch(() => undefined);
    }
  }
  registry.registerJobHandler(
    EMAIL_UNDELIVERED_JOB_KIND,
    z.object({ report: reportSchema, detail: z.string().max(500) }).strict(),
    async ({ report, detail }) => {
      await deps.onGiveUp?.(report, new Error(detail));
      return {};
    },
    { internal: true },
  );

  registry.registerJobHandler(
    EMAIL_SEND_JOB_KIND,
    emailSendPayloadSchema,
    async (payload, ctx) => {
      try {
        return await deliver(payload, ctx);
      } catch (error) {
        // A cancelled job is not tried again either.
        if (ctx.attempt >= ctx.maxAttempts || ctx.signal.aborted) await undelivered(payload.report, error);
        throw error;
      }
    },
    { internal: true, unrun: (payload) => undelivered(payload.report, new Error('the email was cancelled before it was sent')) },
  );

  /**
   * THE LIST, AND THE PERSON'S ANSWER, ASKED AGAIN AT DELIVERY. A marketing
   * mail was checked when it was queued, but an address may be stopped
   * between then and now (an unsubscribe, a mail service's notice, an
   * erasure while a batch was out), and a person may say no to the mail's
   * purpose (a staff member's "Record consent", their own page). So right
   * before the hand-over, by the bare address:
   *  - a recipient that is not one plain address is never handed over (a
   *    mail server would deliver `<x@y>` to `x@y`, past the list);
   *  - a stopped address is skipped: a campaign's send-log row reads
   *    skipped-stop (the run counts one less sent, one more skipped), and an
   *    app's outbox row is told it was not sent, and why;
   *  - a mail that carries what it was judged on (`standing`) is judged again
   *    by the very function the send side uses (`MarketingMail.verdict`: the
   *    plain address, the list, then the answer for its purpose on its basis):
   *    a "no" since then is skipped the same way, the send-log row reading
   *    skipped-consent and not-agreed. One verdict per message: the queue
   *    hands messages over one at a time, so there is no batch to ask once.
   * The list's keys unreadable (the server's secret changed without them):
   * it throws, so the mail is not sent and the queue tries again later.
   * Null when the mail may go.
   */
  async function stoppedAtDelivery(payload: EmailSendJobPayload, envelope: z.infer<typeof envelopeSchema>): Promise<'do-not-email' | 'not-an-address' | 'not-agreed' | null> {
    const address = envelope.to.trim().toLowerCase();
    const standing = envelope.standing;
    let why: 'do-not-email' | 'not-an-address' | 'not-agreed' | null;
    if (standing === undefined) {
      why = !PLAIN_RECIPIENT.test(address) ? 'not-an-address' : (await marketing.consent.stop.has(address)) ? 'do-not-email' : null;
    } else {
      const verdict = await marketing.verdict({ address, person: standing.person, purpose: standing.purpose, existingCustomer: standing.basis === 'existing-customers' });
      why = !('skip' in verdict) ? null : verdict.skip === 'do-not-email' || verdict.skip === 'not-an-address' ? verdict.skip : 'not-agreed';
    }
    if (why === null) return null;
    const at = Date.now();
    const sendId = campaignSendOfReport(payload.report);
    const sends = emailSendsRepo(deps.meta);
    const runs = emailRunsRepo(deps.meta);
    if (sendId !== null) {
      if (why === 'not-an-address') {
        const row = await sends.markGivenUp(sendId, NOT_AN_ADDRESS, at, 'failed');
        if (row !== null) await runs.countGivenUp(row.runId);
      } else {
        const row = why === 'do-not-email' ? await sends.markGivenUp(sendId, CAMPAIGN_SKIP_DO_NOT_EMAIL, at, 'skipped-stop') : await sends.markGivenUp(sendId, CAMPAIGN_SKIP_NOT_AGREED, at, 'skipped-consent');
        if (row !== null) await runs.countStoppedAtDelivery(row.runId);
      }
    } else {
      const sentence = why === 'not-an-address' ? NOT_AN_ADDRESS_SENTENCE : marketingSkipSentence(why);
      await undelivered(payload.report, new StoppedAtDeliveryError(why, sentence));
    }
    return why;
  }

  async function deliver(payload: EmailSendJobPayload, ctx: JobHandlerContext) {
    const config = await resolveSmtpConfig(deps.meta, emailSecretKey(deps.secret));
    if (config === null) {
      // Configured at enqueue, gone by delivery. Retrying is right: an
      // operator who is mid-edit on the SMTP settings gets the mail once
      // they finish, and a genuine removal dead-letters visibly.
      throw new Error('SMTP is no longer configured — cannot deliver this message');
    }

    const envelope = envelopeSchema.parse(
      JSON.parse(decryptSecret(payload.envelope, emailEnvelopeKey(deps.secret))),
    );
    // On a trial: user mail held past the end does not go, nor marketing mail, nor a list the relay would not have queued;
    // From is the relay's (`email/trial-relay.ts`). Only an account flow's mail is system mail, whatever the template key.
    const trial = trialMailOn();
    if (trial && envelope.account !== true && (userMailStopped() || envelope.mailClass === 'marketing')) {
      await undelivered(payload.report, new Error(envelope.mailClass === 'marketing' ? MARKETING_OFF : 'this trial has ended'));
      ctx.progress(100, { step: 'skipped' });
      return { templateKey: payload.templateKey, locale: payload.locale, skipped: envelope.mailClass === 'marketing' ? 'marketing-off' : 'trial-ended' };
    }
    if (trial && ((recipientsOf(envelope.to)?.length ?? Infinity) > TRIAL_RECIPIENTS_PER_MESSAGE)) {
      await undelivered(payload.report, new Error('too many recipients for one email'));
      ctx.progress(100, { step: 'skipped' });
      return { templateKey: payload.templateKey, locale: payload.locale, skipped: 'not-an-address' };
    }
    // The operator's mail server (`ADMINIUM_OPERATOR_SMTP_URL`) carries this mail only while the installation has none
    // of its own: then its From is pinned and no marketing mail goes; through its own, the operator's From is dropped.
    const relay = trial || (await relayInUse(deps.meta));
    if (!trial && relay && envelope.mailClass === 'marketing') {
      await undelivered(payload.report, new Error(MARKETING_OFF));
      ctx.progress(100, { step: 'skipped' });
      return { templateKey: payload.templateKey, locale: payload.locale, skipped: 'marketing-off' };
    }
    if (relay) {
      const from = await relayDeliveryFrom(deps.meta, envelope.from);
      if (from !== undefined) envelope.from = from;
    } else if (operatorMailOn() && envelope.from !== undefined && ownServerFrom(envelope.from) === undefined) {
      delete envelope.from;
    }
    // A marketing mail asks the do-not-email list, and its purpose's answer, once more right before it goes (see `stoppedAtDelivery`).
    if (envelope.mailClass === 'marketing') {
      const stopped = await stoppedAtDelivery(payload, envelope);
      if (stopped !== null) {
        ctx.progress(100, { step: 'skipped' });
        return { templateKey: payload.templateKey, locale: payload.locale, skipped: stopped };
      }
    }
    // A service mail sent for a purpose (a survey invitation) asks the person's answer for it once more, and the
    // do-not-email list: an address put on it since the mail was queued is not written to.
    if (envelope.mailClass === 'service' && envelope.objection !== undefined) {
      const address = envelope.to.trim().toLowerCase();
      const standing = await marketing.consent.stateFor({ person: envelope.objection.person, address }, envelope.objection.purpose);
      const stopped = standing.state !== 'no' && (!PLAIN_RECIPIENT.test(address) || (await marketing.consent.stop.has(address)));
      if (standing.state === 'no' || stopped) {
        const why = stopped ? STOPPED_FOR_PURPOSE_SENTENCE : saidNoSentence(envelope.objection.purpose);
        await undelivered(payload.report, new Error(why));
        ctx.progress(100, { step: 'skipped' });
        return { templateKey: payload.templateKey, locale: payload.locale, skipped: stopped ? 'do-not-email' : 'said-no' };
      }
    }
    // A service mail to an address that bounced for good since it was queued (a signed notice, or the relay refusing the
    // mailbox) is not sent: it would only bounce again. A delivery report read from a mailbox never puts one there.
    if (envelope.mailClass === 'service' && (await marketing.consent.stop.hardBounced(envelope.to.trim().toLowerCase()))) {
      await undelivered(payload.report, new StoppedAtDeliveryError('hard-bounce', HARD_BOUNCED_SENTENCE));
      ctx.progress(100, { step: 'skipped' });
      return { templateKey: payload.templateKey, locale: payload.locale, skipped: 'hard-bounce' };
    }
    // Bytes are read HERE, never at enqueue: the queue row carries
    // ids, the message carries content, and a file trashed in between fails
    // the send instead of sending a copy nobody can revoke.
    ctx.progress(25, { step: 'attachments', message: 'reading attachments' });
    const attachments = await resolveEmailParts(deps, payload, envelope.qr ?? []);
    ctx.progress(50, { step: 'send', message: `sending ${payload.templateKey}` });
    // A marketing mail goes signed with Adminium's key for its From (when there is one), with the relay's tracking off.
    const from = envelope.from ?? config.from;
    const signed = envelope.mailClass === 'marketing' ? await marketing.signing(from, config.host) : null;
    const headers = { ...(envelope.headers ?? {}), ...(signed?.headers ?? {}) };
    // A campaign mail leaves with a Message-ID naming its send-log row: a mail service's notice about it finds the row.
    const sendId = campaignSendOfReport(payload.report);
    // An app's outbox mail leaves with one naming this job, whose report says which row it is for.
    const outboxReport = sendId === null ? payload.report : undefined;
    const messageId = envelope.thread !== undefined ? envelope.thread.messageId : sendId !== null ? campaignMessageId(sendId, from) : outboxReport !== undefined ? outboxMessageId(ctx.jobId, from) : null;
    try {
      await makeTransport(config).send({
        to: envelope.to,
        subject: envelope.subject,
        html: envelope.html,
        text: envelope.text,
        ...(envelope.from === undefined ? {} : { from: envelope.from }),
        ...(envelope.replyTo === undefined ? {} : { replyTo: envelope.replyTo }),
        ...(attachments.length === 0 ? {} : { attachments }),
        ...(envelope.calendar === undefined ? {} : { calendar: envelope.calendar }),
        ...(Object.keys(headers).length === 0 ? {} : { headers }),
        ...(signed?.dkim == null ? {} : { dkim: signed.dkim }),
        ...(messageId === null ? {} : { messageId }),
        ...(envelope.thread?.inReplyTo === undefined ? {} : { inReplyTo: envelope.thread.inReplyTo }),
        ...(envelope.thread?.references === undefined ? {} : { references: envelope.thread.references }),
        ...(envelope.autoSubmitted === true ? { autoSubmitted: true as const } : {}),
      });
    } catch (error) {
      // Nobody can be written to at that address, now or later: its row is told now. A mail without a row fails as a job, where it is seen.
      if (error instanceof UnreadableRecipientError && payload.report !== undefined) {
        await undelivered(payload.report, new StoppedAtDeliveryError('not-an-address', error.message));
        ctx.progress(100, { step: 'refused' });
        return { templateKey: payload.templateKey, locale: payload.locale, skipped: 'not-an-address' };
      }
      // A contact's address refused for good: on the do-not-email list, the row told now, and never tried again.
      const refused = envelope.mailClass === undefined ? null : await marketing.bounced({ error, smtpHost: config.host, address: envelope.to, origin: payload.report?.app ?? null });
      if (refused === null) throw error;
      await undelivered(payload.report, new PermanentlyRefusedError(refused));
      ctx.progress(100, { step: 'refused' });
      return { templateKey: payload.templateKey, locale: payload.locale, refused: refused.code };
    }
    if (relay) relaySent(ctx.jobId);
    // Never a throw from here: it would retry a mail that has gone. A stamp that fails means no proof, and the days stay.
    if (outboxReport !== undefined && deps.onAccepted !== undefined) {
      try {
        await deps.onAccepted(outboxReport, Date.now());
      } catch {
        // No proof, as above.
      }
    }
    ctx.progress(100, { step: 'sent' });
    // The recipient address is PII and the body is a secret — the result is
    // the only thing that survives into `adminium_jobs.result`, so it names
    // the template and nothing else.
    return { templateKey: payload.templateKey, locale: payload.locale };
  }
}
