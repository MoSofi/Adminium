// SPDX-License-Identifier: MIT
/**
 * SEND EMAIL.
 *
 * --- Why this sends in-process instead of queueing ------------------------
 *
 * Every other outbound mail in the product goes through `enqueueEmail`, which
 * seals an envelope into a job and returns. This one does not, for a reason
 * the comp draws: Workflow Logs shows the SMTP reply as the step's log line —
 * "250 OK · delivered to jordan@acme.io" (Workflow Logs 144). A queued send
 * answers minutes later, by which time the run has finished and there is
 * nothing left to write the line onto. The campaign runner made the same
 * trade for the same reason, and both now share `email/deliver.ts`.
 *
 * --- Why it FAILS on unconfigured SMTP ------------------------------------
 *
 * `enqueueEmail` returns null with no SMTP and says nothing, deliberately: an
 * instance with no email layer must not accumulate a queue. That is the right
 * silence for a password-reset that nobody asked for and the wrong one here —
 * an operator who builds a rule around an email and gets a green run that
 * sent nothing has been lied to. So this step fails loudly, the run goes red,
 * and the message names the settings page (argument).
 *
 * --- The recipient, and the one masked column it may read -----------------
 *
 * "This record's `<column>`" is the normal case, and that column is very
 * often `email` — which the classifier masks as PII. The RUN reads the record
 * unmasked, so the address is there; what the step must not do is put it in
 * the trace, and the trace line is built from the trimmed address the same
 * way the comp draws it. A masked column stays out of the token map for
 * every other purpose (`templating.ts`).
 *
 * A mail TO A PERSON (`to.kind: staff`) is not about them: it goes only to
 * somebody who can open the record, and reads it as they do — a column their
 * role is not shown is empty, a personal column is there only when they are
 * shown that table's personal columns (`record-link.ts` `tokensAs`).
 *
 * --- Marketing or service --------------------------------------------------
 *
 * A mail to the record's own address says its class (`class`; none is
 * service, as an app built for an older Adminium sends). A MARKETING step is
 * judged again at its own send time, which for the second mail of a sequence
 * is days after the first: the do-not-email list, a "Replied" since the run
 * began (a reply stops the person's sequences), and their answer in the
 * consent log for the step's purpose ("Why you're writing"; the
 * newsletter when it says none). Any of them skips the mail, said in the
 * step's log, and the run goes on. A sender that is not ready for marketing
 * mail (`marketing.refusal`) fails the step by its reason. What goes carries
 * the unsubscribe link, its two headers and the locked footer, signed with
 * Adminium's key and with the relay's tracking off. A mail to staff (`staff`,
 * `listed`) or to addresses the rule's maker typed (`fixed`) has no class
 * and is never stopped. Mail of either class refused for good by a direct
 * relay puts the address on the do-not-email list.
 *
 * --- Sample rows ------------------------------------------------------------
 *
 * A sample row's address is nobody's to write to: a booking made in a
 * rehearsal may name a real member. The step to the record's own address is
 * skipped and says so, as a text is (`text.ts`). Mail to staff, or to an
 * address the rule's maker typed, goes out with TEST in its subject, so it is
 * never taken for a real customer's.
 */

import { dirForLocale, isLocaleId } from '@adminium/i18n';
import {
  automationRunsRepo,
  connectionTenantConfig,
  emailTemplatesRepo,
  settingsRepo,
  usersRepo,
  type AutomationAction,
  type EmailTemplate,
  type MetaDb,
  type ConsentPerson,
  type User,
} from '@adminium/meta';

import { createSmtpTransport, emailSecretKey, resolveSmtpConfig } from '../../email/config.js';
import { deliverPrepared } from '../../email/deliver.js';
import {
  createMarketingMail,
  DEFAULT_MARKETING_PURPOSE,
  marketingRefusalSentence,
  marketingSkipSentence,
  type MarketingMail,
} from '../../email/marketing.js';
import { pkLabel } from '../../crud/records.js';
import { renderEmail } from '../../email/render.js';
import { enqueueRenderedEmail, inlineRefs, prepareEmail } from '../../email/send.js';
import { relayInUse, trialMailOn } from '../../email/trial-relay.js';
import { resolveMailSender, type SendAbout } from '../../email/workspace-sender.js';
import { formatTag } from '../../i18n/bcp47.js';
import { recipientLocale } from '../../i18n/server-i18n.js';
import { resolveEmailParts } from '../../jobs/email-send.js';
import { valueForms } from '../../outbox/sender.js';
import { TEST_MARK } from '../../payments/rehearsal-state.js';
import { parseRelated } from '../related.js';
import { isSampleRun } from '../sample-rows.js';
import { resolveRuleTemplate, templateRequiredPlaceholders } from '../templates.js';
import { substitute, tokensFor, type TokenMap } from '../templating.js';
import { enqueueEmail } from '../../email/send.js';
import { heldUntil } from '../../notifications/notify.js';
import { readerOfRecord, recordUrlFor, tokensAs, type RecordReader } from '../record-link.js';
import { listedAt } from '../listed-recipients.js';
import { staffAt, staffReplyTo } from '../staff-recipient.js';
import { AUTOMATION_NOTICE_KIND } from './notice-kind.js';
import { ActionFailure, type ActionContext, type ActionResult } from './types.js';
import { UntoldUnjudgedError, untoldBy, untoldSentence } from '../../leads/people.js';

type EmailAction = Extract<AutomationAction, { kind: 'email' }>;

/** Addresses this step will send to, resolved from the record or the fixed list. */
export function recipientsFor(action: Pick<EmailAction, 'to'>, ctx: ActionContext): string[] {
  const to = action.to;
  if (to === null) return [];
  if (to.kind === 'fixed') {
    return to.addresses.map((address) => address.trim()).filter((address) => address.length > 0);
  }
  // The person on the row is looked up, and written to through the queue (`runStaffEmail`): never an address read off a column.
  if (to.kind === 'staff' || to.kind === 'listed') return [];
  if (ctx.source === null) return [];
  // The address of a related row: the order's customer's, `customer_id.email`.
  const related = parseRelated(to.column);
  if (related !== null) {
    const far = ctx.source.related?.get(related.link);
    if (far === undefined) throw new ActionFailure(`${ctx.source.table.id} no longer links ${related.link} to another table, so this step has nobody to write to.`);
    const address = far.row?.[related.column];
    return address === null || address === undefined || String(address).trim() === '' ? [] : [String(address).trim()];
  }
  // The address may live in a masked column — see the header.
  const value = ctx.source.row[to.column];
  const address = value === null || value === undefined ? '' : String(value).trim();
  return address.length === 0 ? [] : [address];
}

async function resolve(action: EmailAction, ctx: ActionContext) {
  if (action.templateKey === null || action.templateKey === '') {
    throw new ActionFailure('This step has no template.');
  }
  const locale = await recipientLocale(ctx.meta, null);
  const template = await resolveRuleTemplate(ctx.meta, action.templateKey, locale);
  if (template === null) {
    // Present but archived or switched off is an operator decision, and
    // falling back to another template would send the wrong mail.
    const exists = await existsInAnyLocale(ctx.meta, action.templateKey, locale);
    throw new ActionFailure(
      exists
        ? `Template ${action.templateKey} is archived or switched off.`
        : `Template ${action.templateKey} no longer exists.`,
    );
  }
  const recipients = recipientsFor(action, ctx);
  if (recipients.length === 0) {
    const column = action.to?.kind === 'field' ? action.to.column : 'the address list';
    throw new ActionFailure(ctx.text.emailNoRecipient(column));
  }
  const sample = await isSampleRun(ctx);
  return { template: sample ? marked(template) : template, recipients, locale, toNobody: sample && action.to?.kind === 'field' };
}

/** The template of a mail about a sample row: its subject says that it is a test. */
function marked(template: EmailTemplate): EmailTemplate {
  return { ...template, subject: `${TEST_MARK}${template.subject}` };
}

/** The step to a sample row's own address: skipped, with the reason in the log. */
function skippedForSample(ctx: ActionContext, recipients: readonly string[]): ActionResult {
  return { log: ctx.text.emailSkipped('Not sent: this is a sample row', recipients.join(', ')), skipped: true };
}

async function existsInAnyLocale(meta: MetaDb, key: string, locale: string): Promise<boolean> {
  const repo = emailTemplatesRepo(meta);
  if ((await repo.findByKeyLocale(key, locale)) !== null) return true;
  return (await repo.findByKeyLocale(key, 'en_US')) !== null;
}

// Where a template's placeholders are read: beside what a template key means, which this step also asks.
export { templatePlaceholders } from '../templates.js';

/** What every rule's email can read whatever its record is. A mail to a person (`to.kind: staff` or `listed`) also reads `recordUrl`. */
export const RULE_EMAIL_VARS = ['now', 'ruleName', 'recordLabel', 'appName'] as const;

/**
 * A record's dates and money as a person reads them — "Friday, October 2,
 * 2026 at 3:00 PM" and "$23.82", in the template's language, on the
 * connection's clock and in its currency — where the stored value is an
 * ISO stamp and a bare `23.82`. Only a MAIL reads these: a rule's own fields
 * (a webhook body, a written column) keep the stored value, which is what a
 * machine on the other end expects.
 */
async function formattedValues(ctx: ActionContext, locale: string): Promise<TokenMap> {
  const source = ctx.source;
  if (source === null) return {};
  const tenant = await connectionTenantConfig(ctx.meta, source.connectionId);
  const forms = valueForms({
    locale: formatTag(null, locale),
    zone: tenant?.timezone ?? 'UTC',
    currency: tenant?.currency ?? null,
    now: ctx.now,
  });
  // A row that keeps its own currency prints its money in it.
  const own = source.table.columns.has('currency') ? source.row['currency'] : null;
  const currency = typeof own === 'string' && /^[A-Za-z]{3}$/.test(own.trim()) ? own.trim().toUpperCase() : null;
  const out: TokenMap = {};
  const formatted = (name: string, column: { logicalType: string; secret: boolean }, value: unknown): string | undefined => {
    if (value === null || value === undefined || value === '') return undefined;
    if (column.logicalType === 'timestamp' || column.logicalType === 'timestamptz') return forms.instant(name, value)[name];
    if (column.logicalType === 'date') return forms.day(name, value)[name];
    // A yes/no reads as the reader says it ("Ja", "Non"), never `true` or `1`: whatever its name, it is no amount.
    if (column.logicalType === 'boolean') return forms.yesNo(value);
    if (source.table.table.columns.find((c) => c.name === name)?.semantics?.primary === 'money') return forms.money(value, currency);
    return undefined;
  };
  for (const [name, column] of source.table.columns) {
    // A secret is written in no mail, as a date or an amount no more than as it is stored.
    if (column.secret) continue;
    const text = formatted(name, column, source.row[name]);
    if (text !== undefined) {
      out[`record.${name}`] = text;
      out[name] = text;
    }
    // The record as it was before a change, read the same way.
    const was = source.was === undefined || source.was === null ? undefined : formatted(name, column, source.was[name]);
    if (was !== undefined) out[`was.${name}`] = was;
  }
  return out;
}

/**
 * The template's `vars`: every token the rule's fields see (D16's one
 * grammar) plus the record's masked-column values, which a TEMPLATE may show
 * even though a rule FIELD may not — the mail goes to the person the data is
 * about, and "Hi {{full_name}}" is the whole point of a welcome email.
 *
 * Then the step's own `vars`, last, so they win: a template is written once
 * and sent about many tables, and `{{first_name}}` on a table whose column
 * is `name` is filled by the step saying so, not by renaming a column.
 */
export async function varsFor(action: Pick<EmailAction, 'vars'>, ctx: ActionContext, locale: string, reader?: RecordReader): Promise<Record<string, string>> {
  const appName = await settingsRepo(ctx.meta).get('branding.appName');
  // A mail to a person: the record as they read it, a personal column only of a table whose personal columns they are shown.
  if (reader !== undefined) {
    const theirs = await tokensAs(ctx, reader, true);
    // A date or an amount as a person reads it, of what they are shown and nothing else.
    const formatted = Object.entries(await formattedValues(ctx, locale)).filter(([name]) => (theirs[name] ?? '') !== '');
    const read: Record<string, string> = { ...theirs, ...Object.fromEntries(formatted), appName };
    const mapped: Record<string, string> = {};
    for (const [name, text] of Object.entries(action.vars)) mapped[name] = substitute(text, read);
    return { ...read, ...mapped };
  }
  const unmasked =
    ctx.source === null
      ? {}
      : tokensFor({
          row: ctx.source.row,
          table: ctx.source.table,
          ruleName: ctx.rule.name,
          recordLabel: ctx.source.record.label,
          now: ctx.now,
          includeMasked: true,
          related: ctx.source.related,
          people: ctx.source.people,
          was: ctx.source.was,
        });
  const read: Record<string, string> = { ...ctx.tokens, ...unmasked, ...(await formattedValues(ctx, locale)), appName };
  const mapped: Record<string, string> = {};
  for (const [name, text] of Object.entries(action.vars)) mapped[name] = substitute(text, read);
  return { ...read, ...mapped };
}

/** The placeholders of the template that this send leaves as written. */
function unfilledIn(template: EmailTemplate, vars: Record<string, string>): string[] {
  return templateRequiredPlaceholders(template, vars).filter((name) => !Object.hasOwn(vars, name));
}

/** `{{a}}, {{b}}` — at most five named, the rest counted. */
function listed(names: readonly string[]): string {
  const shown = names.slice(0, 5).map((name) => `{{${name}}}`).join(', ');
  return names.length > 5 ? `${shown} +${String(names.length - 5)}` : shown;
}

/** Whose mail a step's is: the database the run is about (its workspace's sender), and the template's "Send as". */
function aboutOf(ctx: ActionContext, templateKey: string): SendAbout {
  return { connectionId: ctx.source?.connectionId ?? ctx.rule.connectionId ?? null, templateKey };
}

/**
 * To the person on the row. Their address is looked up, the mail is written
 * in their language, and it goes through the queue like a notice's email —
 * so it can be held to the end of their quiet hours. Nobody in the column
 * is a line in the log, not a failure.
 */
async function runStaffEmail(action: EmailAction & { to: { kind: 'staff'; column: string } }, ctx: ActionContext, dryRun: boolean): Promise<ActionResult> {
  if (action.templateKey === null || action.templateKey === '') throw new ActionFailure('This step has no template.');
  const found = await staffAt(ctx.meta, ctx, action.to.column);
  if (!('user' in found)) return { log: ctx.text.staffNobody(action.to.column, found.nobody) };
  const user = found.user;
  // The mail is about the record: somebody named on it who cannot open it is not written to (an approver whose roles reach other deals).
  const reader = await readerOfRecord(ctx, user.id);
  if (reader === null) return { log: ctx.text.staffNobody(action.to.column, 'closed') };
  return { log: await mailPerson(action, ctx, user, reader, dryRun) };
}

/**
 * To each of the people a listing names for the record, who signs in and can
 * open it now (`listed-recipients.ts`): one mail each, in their own language,
 * read as they read the record, with its address. Nobody left is a line in the log.
 */
async function runListedEmail(action: EmailAction & { to: { kind: 'listed'; table: string } }, ctx: ActionContext, dryRun: boolean): Promise<ActionResult> {
  if (action.templateKey === null || action.templateKey === '') throw new ActionFailure('This step has no template.');
  const found = await listedAt(ctx, action.to.table);
  if (found.told.length === 0) return { log: ctx.text.listedNobody(action.to.table, found.listed) };
  const users = usersRepo(ctx.meta);
  const said: string[] = [];
  for (const id of found.told) {
    const user = await users.findById(id);
    const reader = user === null ? null : await readerOfRecord(ctx, user.id);
    if (user !== null && reader !== null) said.push(await mailPerson(action, ctx, user, reader, dryRun));
  }
  if (said.length === 0) return { log: ctx.text.listedNobody(action.to.table, found.listed) };
  return { log: said.join(' · ') };
}

/** One person's mail of a step: written in their language and as they read the record, queued (or, in a test run, drawn); the log's line for it. */
async function mailPerson(action: EmailAction, ctx: ActionContext, user: User, reader: RecordReader, dryRun: boolean): Promise<string> {
  const templateKey = action.templateKey as string;
  const locale = await recipientLocale(ctx.meta, user.id);
  const found = await resolveRuleTemplate(ctx.meta, templateKey, locale);
  if (found === null) {
    const exists = await existsInAnyLocale(ctx.meta, templateKey, locale);
    throw new ActionFailure(exists ? `Template ${templateKey} is archived or switched off.` : `Template ${templateKey} no longer exists.`);
  }
  const template = (await isSampleRun(ctx)) ? marked(found) : found;
  // The record's address, for a person who can open it: what a notice's e-mail button carries. Last, so neither a
  // column nor a step's own vars named `recordUrl` can put another address in its place.
  const vars = { ...(await varsFor(action, ctx, template.locale, reader)), recordUrl: await recordUrlFor(ctx, user) };
  const unfilled = unfilledIn(template, vars);
  if (dryRun) {
    const prepared = await prepareEmail(ctx.meta, template, { about: aboutOf(ctx, templateKey) });
    const rendered = renderEmail({ ...prepared.render, locale: template.locale, vars, dir: 'ltr' });
    if (unfilled.length > 0) throw new ActionFailure(ctx.text.emailUnfilledStop(listed(unfilled)));
    return ctx.text.emailWould(rendered.subject, user.name);
  }
  const held = await heldUntil(ctx.meta, user.id, AUTOMATION_NOTICE_KIND, ctx.now);
  const replyTo = await staffReplyTo(ctx.meta, ctx, action.replyTo?.staff);
  const job = await enqueueEmail(
    { meta: ctx.meta, secret: ctx.secret, ...(held === null ? {} : { runAt: held }) },
    { to: user.email, templateKey, locale, vars, template, about: { connectionId: aboutOf(ctx, templateKey).connectionId ?? null }, ...(replyTo === null ? {} : { replyTo }) } as never,
  );
  if (job === null) throw new ActionFailure(ctx.text.emailNoSmtp());
  const said = [held === null ? ctx.text.emailQueued(user.name) : ctx.text.heldUntil(user.name, new Date(held).toISOString())];
  if (unfilled.length > 0) said.push(ctx.text.emailUnfilled(listed(unfilled)));
  return said.join(' · ');
}

/**
 * Who found the person an address is, while they have not been told yet; null
 * for anyone else. On the run's own database, when its found people cannot be
 * read, the step stops and says so: whether the mail is to one of them is not
 * known. Other databases' rules go on.
 */
async function untoldOf(ctx: ActionContext, to: string): Promise<string | null> {
  const on = ctx.source?.connectionId ?? ctx.rule.connectionId;
  try {
    return await untoldBy({ meta: ctx.meta, manager: ctx.manager }, to, { on });
  } catch (error) {
    if (error instanceof UntoldUnjudgedError) throw new ActionFailure(error.message);
    throw error;
  }
}

/** Why a step's mail was not queued on a trial: the relay's caps, its end, or marketing mail being off. */
const NOT_QUEUED_ON_TRIAL = 'Not queued: this trial’s email rules leave it out';
/** Why it was not queued through the operator's mail server: marketing mail needs the installation's own. */
const NOT_QUEUED_ON_OPERATOR = 'Not queued: the operator’s mail server does not send this; add your own mail server in Settings → Mail';

/**
 * The step on a trial: each recipient's mail queued through the operator's relay
 * (`email/trial-relay.ts`), where it is capped, held and given the trial's From,
 * Reply-To and footer. The log line says queued, not the relay's reply.
 */
async function queueThroughTrialRelay(action: EmailAction, ctx: ActionContext, template: Awaited<ReturnType<typeof resolve>>['template'], recipients: readonly string[]): Promise<ActionResult> {
  const sender = await resolveMailSender(ctx.meta, aboutOf(ctx, template.key));
  const prepared = await prepareEmail(ctx.meta, template, { sender });
  const vars = await varsFor(action, ctx, template.locale);
  const replyTo = (await staffReplyTo(ctx.meta, ctx, action.replyTo?.staff)) ?? sender.replyTo;
  const mailClass = action.to?.kind === 'field' ? (action.class ?? 'service') : undefined;
  const replies: string[] = [];
  for (const to of recipients) {
    // A found person not told yet gets no mail from a rule: only the one that tells them.
    const untold = await untoldOf(ctx, to);
    if (untold !== null) {
      replies.push(ctx.text.emailSkipped(untoldSentence(untold), to));
      continue;
    }
    const rendered = renderEmail({ ...prepared.render, locale: template.locale, vars, dir: isLocaleId(template.locale) ? dirForLocale(template.locale) : 'ltr' });
    const job = await enqueueRenderedEmail(
      { meta: ctx.meta, secret: ctx.secret },
      {
        to,
        templateKey: template.key,
        locale: template.locale,
        rendered,
        from: prepared.from,
        ...(replyTo === null ? {} : { replyTo }),
        attachments: prepared.attachments,
        ...(mailClass === undefined ? {} : { mailClass }),
      },
    );
    replies.push(job === null ? ctx.text.emailSkipped(trialMailOn() ? NOT_QUEUED_ON_TRIAL : NOT_QUEUED_ON_OPERATOR, to) : ctx.text.emailQueued(to));
  }
  const unfilled = unfilledIn(template, vars);
  if (unfilled.length > 0) replies.push(ctx.text.emailUnfilled(listed(unfilled)));
  return { log: replies.join(' · ') };
}

export async function runEmailAction(
  action: EmailAction,
  ctx: ActionContext,
): Promise<ActionResult> {
  if (action.to?.kind === 'staff') return runStaffEmail(action as EmailAction & { to: { kind: 'staff'; column: string } }, ctx, false);
  if (action.to?.kind === 'listed') return runListedEmail(action as EmailAction & { to: { kind: 'listed'; table: string } }, ctx, false);
  const { template, recipients, toNobody } = await resolve(action, ctx);
  if (toNobody) return skippedForSample(ctx, recipients);
  // On a trial every message goes through the operator's relay, counted and capped there: queued, never handed over here.
  // So does every message while the operator's mail server stands in for an installation's own.
  if (await relayInUse(ctx.meta)) return await queueThroughTrialRelay(action, ctx, template, recipients);

  const config = await resolveSmtpConfig(ctx.meta, emailSecretKey(ctx.secret));
  if (config === null) throw new ActionFailure(ctx.text.emailNoSmtp());

  // The sender it goes as: the workspace of the run's database, or the one the template names.
  const sender = await resolveMailSender(ctx.meta, aboutOf(ctx, template.key));
  const prepared = await prepareEmail(ctx.meta, template, { sender });
  const vars = await varsFor(action, ctx, template.locale);
  const probe = renderEmail({ ...prepared.render, locale: template.locale, vars, dir: 'ltr' });
  const parts = await resolveEmailParts(
    { meta: ctx.meta, secret: ctx.secret, ...(ctx.storage === undefined ? {} : { storage: ctx.storage }) },
    { inline: inlineRefs(probe), attachments: prepared.attachments },
  );
  const transport = (ctx.createTransport ?? createSmtpTransport)(config);
  // A reply goes to the person on the row, by the address they sign in with now; nobody there, to the sender's reply-to, else
  // the mail has no Reply-To.
  const replyTo = (await staffReplyTo(ctx.meta, ctx, action.replyTo?.staff)) ?? sender.replyTo;
  // Marketing or service: said of a mail to the record's own address only (see the header).
  const mailClass = action.to?.kind === 'field' ? (action.class ?? 'service') : null;
  // Why a marketing mail writes to them: the step's own purpose, else the newsletter (a step written before it could say).
  const purpose = action.purpose ?? DEFAULT_MARKETING_PURPOSE;
  const kit: MarketingMail | null = mailClass === null ? null : (ctx.marketing ?? createMarketingMail({ meta: ctx.meta, secret: ctx.secret }));
  const from = prepared.from ?? config.from;

  const replies: string[] = [];
  let senderChecked = false;
  for (const to of recipients) {
    // A found person not told yet gets no mail from a rule: only the one that tells them.
    const untold = await untoldOf(ctx, to);
    if (untold !== null) {
      replies.push(ctx.text.emailSkipped(untoldSentence(untold), to));
      continue;
    }
    let carry: Awaited<ReturnType<MarketingMail['carry']>> | null = null;
    let signed: Awaited<ReturnType<MarketingMail['signing']>> | null = null;
    if (mailClass === 'marketing' && kit !== null) {
      // Judged at its own send time: the second mail of a sequence, days after the first, asks again.
      const verdict = await kit.verdict({ address: to, person: personOf(action, ctx), purpose, repliedSince: await runStartedAt(ctx) });
      if ('skip' in verdict) {
        replies.push(ctx.text.emailSkipped(marketingSkipSentence(verdict.skip), to));
        continue;
      }
      if (!senderChecked) {
        const refused = await kit.refusal(from, { postal: sender.postal });
        if (refused !== null) throw new ActionFailure(ctx.text.emailFail(marketingRefusalSentence(refused)));
        senderChecked = true;
      }
      carry = await kit.carry({
        to,
        purpose: verdict.send === 'existing-customers' ? null : purpose,
        locale: template.locale,
        replyTo,
        // The business and postal address of the sender it goes as; the server's when that is the server.
        ...(sender.name === null ? {} : { business: sender.name }),
        postal: sender.postal,
      });
      signed = await kit.signing(from, config.host);
    }
    try {
      const headers = { ...(carry?.headers ?? {}), ...(signed?.headers ?? {}) };
      const result = await deliverPrepared({
        transport,
        prepared,
        locale: template.locale,
        to,
        vars,
        parts,
        // A marketing mail with no reply address of its own takes the marketing mail settings' one (the carry's).
        ...((carry?.replyTo ?? replyTo) === null ? {} : { replyTo: (carry?.replyTo ?? replyTo)! }),
        ...(carry === null ? {} : { locked: carry.locked }),
        ...(Object.keys(headers).length === 0 ? {} : { headers }),
        ...(signed?.dkim == null ? {} : { dkim: signed.dkim }),
      });
      replies.push(ctx.text.emailOk(result.response ?? '250 OK', to));
    } catch (error) {
      // Refused for good by a direct relay: the address goes on the do-not-email list (a contact's mail of either class).
      const refused = kit === null ? null : await kit.bounced({ error, smtpHost: config.host, address: to, origin: ctx.rule.name }).catch(() => null);
      const said = error instanceof Error ? error.message : String(error);
      throw new ActionFailure(ctx.text.emailFail(refused === null ? said : `${said} · put on the do-not-email list`));
    }
  }
  // Sent, and said: a placeholder nothing fills goes out as written, so the
  // line under the step is where an operator learns which one.
  const unfilled = unfilledIn(template, vars);
  if (unfilled.length > 0) replies.push(ctx.text.emailUnfilled(listed(unfilled)));
  return { log: replies.join(' · ') };
}

export async function dryRunEmailAction(
  action: EmailAction,
  ctx: ActionContext,
): Promise<ActionResult> {
  if (action.to?.kind === 'staff') return runStaffEmail(action as EmailAction & { to: { kind: 'staff'; column: string } }, ctx, true);
  if (action.to?.kind === 'listed') return runListedEmail(action as EmailAction & { to: { kind: 'listed'; table: string } }, ctx, true);
  const { template, recipients, toNobody } = await resolve(action, ctx);
  // Everything the real send does except the last line: the document is
  // resolved and RENDERED, so a broken template fails the test too.
  const prepared = await prepareEmail(ctx.meta, template, { about: aboutOf(ctx, template.key) });
  const vars = await varsFor(action, ctx, template.locale);
  const rendered = renderEmail({ ...prepared.render, locale: template.locale, vars, dir: 'ltr' });
  const would = ctx.text.emailWould(rendered.subject, recipients.join(', '));
  // A person is watching a test run: a placeholder nothing fills stops it here, by name, where it can be
  // put right. A real run still sends, and says which one under the step (an order's mail with one
  // `{{…}}` in it is a smaller fault than an order nobody was told about).
  const unfilled = unfilledIn(template, vars);
  if (unfilled.length > 0) throw new ActionFailure(ctx.text.emailUnfilledStop(listed(unfilled)));
  return toNobody ? skippedForSample(ctx, recipients) : { log: would };
}

/** The person a mail to the record's own address is about: the record, or the related row whose address it is. */
export function personOf(action: Pick<EmailAction, 'to'>, ctx: ActionContext): ConsentPerson | null {
  const source = ctx.source;
  if (source === null || action.to?.kind !== 'field') return null;
  const related = parseRelated(action.to.column);
  if (related === null) {
    return { connectionId: source.connectionId, table: source.table.id, key: pkLabel(source.table, source.record.pk) };
  }
  const far = source.related?.get(related.link);
  const key = far?.table.primaryKey[0];
  if (far === undefined || far.row === null || key === undefined || far.row[key] === null || far.row[key] === undefined) return null;
  return { connectionId: source.connectionId, table: far.table.id, key: pkLabel(far.table, { [key]: far.row[key] }) };
}

/** When this run began: a reply at or after it stops the run's marketing mails. */
async function runStartedAt(ctx: ActionContext): Promise<number> {
  const run = await automationRunsRepo(ctx.meta).findById(ctx.runId).catch(() => null);
  return run?.startedAt ?? ctx.now;
}
