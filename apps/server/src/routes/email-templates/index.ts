// SPDX-License-Identifier: MIT
/**
 * Email documents — templates and campaigns (`adminium_email_templates`),
 * mounted under `/api/v1`. The reply bodies are mirrored type-for-type by
 * `apps/dashboard/src/email/api.ts` (the copied-mirror convention).
 *
 * THE ONE RULE EVERY WRITE HERE OBEYS: nothing writes the row while an
 * operator types. `PUT /:id` is the explicit save; the test send and the
 * mirror-to-siblings op both carry the ON-SCREEN document — the test send in
 * its body, the mirror ops on the save — so a half-typed password reset is
 * never the row `enqueueEmail` renders from between keystrokes.
 *
 * WHAT 39 RETIRED. `PUT /email-templates/:key/:locale` (implicit create
 * by key, the M7 autosave's target) and `POST /email-templates/:key/test-send`
 * (one address, the stored row, the actor's locale) are gone; their semantics
 * are the ones this module replaces. `GET /email-templates/:key/:locale` stays
 * as a read alias.
 *
 * Reads need a session (the manager lists what the workspace sends); every
 * write, test send, import, export and campaign send needs
 * `system:settings:manage` (email documents add no permission key, the
 * json-payloads standing note).
 *
 * WHY TEST-SEND IS 409 AND NOT 422 when SMTP is unset. The request is
 * well-formed and the caller is authorized; what is wrong is the SERVER's
 * state — there is no transport configured yet. That is a conflict with the
 * current state of the resource, and it lets the SPA tell the operator to go
 * configure SMTP instead of hunting for a bad field in their own payload.
 */
import { assertNamedFiles, fileIdsOf } from '../../email/file-reach.js';
import type { FileRecord } from '../../files/read-limited.js';
import { createHash } from 'node:crypto';

import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';
import {
  EmailTemplateExistsError,
  compareLocales,
  emailBlocksRepo,
  emailRunsRepo,
  emailSendsRepo,
  emailTemplatesRepo,
  filesRepo,
  jobsRepo,
  localesRepo,
  newId,
  settingsRepo,
  TEMPLATE_SEND_AS_SERVER,
  workspacesRepo,
  writeBool,
  type EmailAttachment,
  type EmailDocumentKind,
  type EmailRun,
  type EmailSend,
  type EmailSendFilter,
  type EmailTemplate,
  type MetaDb,
} from '@adminium/meta';
import { allLocales, BUILTIN_LOCALE_IDS, dirForLocale, isLocaleId, localeEntry } from '@adminium/i18n';

import { audited, auditExempt } from '../../audit/coverage.js';
import { campaignUnfilled, listedPlaceholders, resolveCampaignAudience } from '../../email/audience.js';
import { sendLogSight, type PersonSight } from '../../email/send-log-sight.js';
import { AudienceRefusedError, audienceVariableNames, openTableAudience, type AudienceAccess, type AudienceDeps, type TableAudience } from '../../email/audience-table.js';
import { registerEmailAudienceRoutes, tableAudiencePreview, type EmailAudienceRoutesDeps } from './audience.js';
import { EXPORT_BOM, serializeCsvRow } from '../../data-io/csv.js';
import { EMAIL_CAMPAIGN_RUN_KIND, EMAIL_CAMPAIGN_RUN_MAX_ATTEMPTS, estimateMinutes } from '../../jobs/email-campaign-run.js';
import {
  BUILTIN_EMAIL_TEMPLATE_KEYS,
  emailTemplateLanguages,
  ensureBuiltinEmailTemplate,
  listedInLanguages,
  resetBuiltinEmailTemplate,
  seedBuiltinEmailTemplates,
  setEmailTemplateLanguages,
  translatorForLocale,
} from '../../email/builtins.js';
import {
  bareAddress,
  documentColumns,
  documentVars,
  isBuiltinEmailKey,
  mintKey,
  normalizeDocument,
  slugKey,
  validateDocument,
  type EmailDocument,
} from '../../email/document.js';
import { createMarketingMail, marketingRefusalSentence, type MarketingMail } from '../../email/marketing.js';
import type { MarketingRefusal } from '../../email/sender/index.js';
import { renderEmail } from '../../email/render.js';
import {
  enqueueRenderedEmail,
  isEmailConfigured,
  senderFor,
  prepareEmail,
  resolveGeneratedAttachments,
} from '../../email/send.js';
import { isEmailStarterKey, renderStarter, starterCards, starterSampleVars } from '../../email/starters.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import { policyOf, refuseUnlessAllowed } from '../../trial/refuse.js';
import type { FileStore } from '../../files/store.js';
import { translatorFor } from '../../i18n/server-i18n.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { linkOrigin } from '../../security/public-origin.js';
import { saveShownIn, shownInFilter, shownInOf, shownInSeenOnly } from '../../workspaces/shown-in.js';
import { canOf, visibleWorkspaceIds, visibleWorkspaces } from '../../workspaces/visibility.js';
import {
  emailAddLanguageBody,
  emailAudiencePreviewBody,
  emailAudiencePreviewReply,
  emailBundle,
  emailCreateBody,
  emailDocumentDetail,
  emailDocumentsListQuery,
  emailDocumentsListReply,
  emailDocumentSummary,
  emailExportQuery,
  emailFromTemplateBody,
  emailIdParams,
  emailImportBody,
  emailImportReply,
  emailKeyLocaleParams,
  emailPatchBody,
  emailPutBody,
  emailRunCancelReply,
  emailRunMoveReply,
  emailRunProgressReply,
  emailRunStopReply,
  emailRunsReply,
  emailSendAsBody,
  emailSendAsOptionsReply,
  emailSendAsReply,
  emailSendLogCsvQuery,
  emailSendLogQuery,
  emailSendLogReply,
  emailSendBody,
  emailSendReply,
  emailStartersReply,
  emailTestSendBody,
  emailTestSendReply,
  savedBlockCreateBody,
  savedBlockDetailReply,
  savedBlocksListReply,
  type EmailBundle,
  type EmailDocumentDetailView,
  type EmailDocumentSummaryView,
  type EmailRunView,
  type EmailSendLogRowView,
  emailTemplateLanguagesBody,
  emailTemplateLanguagesReply,
  type EmailTemplateLanguagesReply,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';

/** "Send as" a workspace the reader does not see, as their replies say it. Saved again, it keeps that workspace. */
export const SEND_AS_UNSEEN = 'unseen';

export interface EmailTemplatesRoutesDeps {
  meta: MetaDb;
  /**
   * `ADMINIUM_SECRET`. Optional: compose registers this plugin with `{ meta }`
   * only, so the default reads it off `app.authContext` — the same place the
   * other bare-plugin routes reach for `Env`.
   */
  secret?: string | undefined;
  /** Bytes for export (fixed attachments inline) and import (files re-created in the library). */
  storage?: FileStore | undefined;
  /**
   * Whether the caller reaches the record a file hangs on (`files/read-
   * limited.ts`): a file of a record out of their reach is not theirs to
   * attach to an email, which would send its bytes to whoever they choose.
   */
  reachesRecord?: ((request: FastifyRequest, record: FileRecord, action: 'read' | 'update') => Promise<boolean>) | undefined;
  /**
   * `app.jobs.worker.requestCancel` — the cooperative cancel of a RUNNING
   * campaign. Optional: a harness without a worker cancels only scheduled
   * runs.
   */
  cancelRunningJob?: ((jobId: string) => boolean) | undefined;
  /**
   * What a campaign to a table's people reads and writes (`audience.ts`):
   * the source tables and the consent log. Absent, a table audience is
   * refused and its routes are not there.
   */
  audience?: EmailAudienceRoutesDeps | undefined;
  /**
   * Marketing mail's sender checks (`email/marketing.ts`): a send to a
   * table's people is marketing mail, so the preview lists what would refuse
   * it and the send refuses before a run is made. Absent, one is made from
   * the meta store and the secret (DNS asked for real).
   */
  marketing?: Pick<MarketingMail, 'refusals'> | undefined;
}

/** A "go on" found the run's chain already moved on: the run goes on without a new head. */
class HeadTaken extends Error {}

function requireUserId(request: FastifyRequest): string {
  const user = (request as unknown as { user?: { id?: string } }).user;
  const id = user?.id ?? request.apiKeyPrincipal?.id ?? null;
  if (id === null) throw new UnauthorizedError();
  return id;
}

function headingOf(row: EmailTemplate): string {
  for (const block of row.blocks) {
    if (block['block'] !== 'email.heading') continue;
    const data = block['data'];
    const text = typeof data === 'object' && data !== null ? (data as Record<string, unknown>)['text'] : undefined;
    return typeof text === 'string' ? text : '';
  }
  return '';
}

/**
 * A run as the routes give it. `failures` names recipients (each entry's
 * `to` is a contact's address, and its error often repeats it), so only a
 * reader who sees every recipient of the run in clear gets them all (`full`,
 * from {@link failureSight}); anybody else gets only the run's own entries
 * (`to` empty: why the run stopped, never an address).
 */
async function runView(run: EmailRun, sight: (run: EmailRun) => Promise<boolean>): Promise<EmailRunView> {
  const full = run.failures.every((failure) => failure.to === '') || (await sight(run));
  return {
    id: run.id,
    status: run.status,
    total: run.total,
    sent: run.sent,
    failed: run.failed,
    skipped: run.skipped,
    scheduledAt: run.scheduledAt,
    startedAt: run.startedAt,
    finishedAt: run.finishedAt,
    jobId: run.jobId,
    audience: run.audience,
    failures: full ? run.failures : run.failures.filter((failure) => failure.to === ''),
    createdAt: run.createdAt,
    state: run.state,
    ratePerHour: run.ratePerHour,
    mailClass: run.mailClass,
    basis: run.basis,
    trackClicks: run.trackClicks,
  };
}

/**
 * A log row as a reader who does not see its person in clear is shown it:
 * no address (and no name, where the table hides that too), and no reason
 * that repeats the address (a relay's "550 … <address>: …").
 */
function seenAs(view: EmailSendLogRowView, address: string, sight: PersonSight): EmailSendLogRowView {
  if (sight.address && sight.name) return view;
  const bare = address.trim().toLowerCase();
  const reason = !sight.address && view.reason !== null && bare !== '' && view.reason.toLowerCase().includes(bare) ? null : view.reason;
  return { ...view, address: sight.address ? view.address : '', name: sight.name ? view.name : '', reason };
}

/** The send log's row: the time it was handed over or settled, and whether the mail queue is still trying. */
function logRow(row: EmailSend, retrying: ReadonlyMap<string, string>): EmailSendLogRowView {
  const lastError = row.jobId === null ? undefined : retrying.get(row.jobId);
  const waits = row.state === 'queued' || row.state === 'sending';
  return {
    id: row.id,
    seq: row.seq,
    name: row.name,
    address: row.address,
    language: row.language,
    state: row.state,
    reason: row.state === 'sent' && lastError !== undefined ? lastError : row.reason,
    time: waits ? null : (row.sentAt ?? row.updatedAt),
    retrying: row.state === 'sent' && lastError !== undefined,
    attempts: row.attempts,
    clicks: row.clicks,
  };
}

/**
 * A spreadsheet reads a cell that starts with `=`, `+`, `-` or `@` as a
 * formula; a name a stranger typed could be one. Such a cell is written with
 * a leading apostrophe, which the spreadsheet shows as text.
 */
function csvText(value: string): string {
  return /^[=+\-@\t\r]/.test(value) ? `'${value}` : value;
}

/** The registry's picker order — what `compareLocales` sorts siblings by. */
function localeOrder(): string[] {
  return allLocales().map((entry) => entry.id);
}

/** `topicLabel` per key: the `en_US` sibling's name, else the first in locale
 * order. */
function topicLabels(rows: readonly EmailTemplate[]): Map<string, string> {
  const order = localeOrder();
  const byKey = new Map<string, EmailTemplate[]>();
  for (const row of rows) byKey.set(row.key, [...(byKey.get(row.key) ?? []), row]);
  const out = new Map<string, string>();
  for (const [key, family] of byKey) {
    const sorted = [...family].sort((a, b) => compareLocales(a.locale, b.locale, order));
    out.set(key, sorted[0]?.name ?? key);
  }
  return out;
}

/** Sample substitutions for a test send — every built-in's and every starter's var, plausible and obviously fake. */
function testSendVars(appName: string, origin: string, to: string): Record<string, string> {
  return {
    ...starterSampleVars({ appName, origin, to }),
    inviterName: 'Sample Admin',
    resetUrl: `${origin}/reset/sample-token`,
    activationUrl: `${origin}/reset/sample-token`,
    expiresInMinutes: '30',
    expiresInDays: '7',
    title: `Test message from ${appName}`,
    body: 'This is a test message. If you received it, your SMTP settings work.',
    actionUrl: `${origin}/`,
    // The address-change notice's closing line: the variant with a number to ring, the other left out.
    phoneLine: 'If this wasn’t you, ring us on 0117 496 0142.',
    contactLine: '',
  };
}

export function emailTemplatesRoutes(deps: EmailTemplatesRoutesDeps): FastifyPluginAsyncZod {
  const { meta } = deps;
  const templates = emailTemplatesRepo(meta);
  const blocks = emailBlocksRepo(meta);
  const runs = emailRunsRepo(meta);
  const files = filesRepo(meta);
  const settings = settingsRepo(meta);
  const jobs = jobsRepo(meta);
  const sends = emailSendsRepo(meta);
  const workspaces = workspacesRepo(meta);
  /** Every email document's chosen workspaces, read once per reply. */
  const shownLinks = () => workspaces.linksOfKind('email-template');

  /**
   * A new row of a family (another language) is listed where its family is;
   * a copy (a new key) where its source is.
   */
  async function shownAsSource(sourceId: string, created: EmailTemplate): Promise<EmailTemplate> {
    const shown = await workspaces.shownIn('email-template', sourceId);
    if (shown === null || shown.mode === 'all') return created;
    await workspaces.setShownIn('email-template', created.id, shown.workspaceIds);
    return (await templates.findById(created.id)) ?? created;
  }

  async function knownLocale(locale: string): Promise<boolean> {
    if (!isLocaleId(locale)) return false;
    if (allLocales().some((entry) => entry.id === locale)) return true;
    return (await localesRepo(meta).list()).some((row) => row.locale === locale);
  }

  async function summaryOf(
    row: EmailTemplate,
    labels: Map<string, string>,
    latest: Map<string, EmailRun>,
    sight: (run: EmailRun) => Promise<boolean>,
    links: ReadonlyMap<string, readonly string[]>,
  ): Promise<EmailDocumentSummaryView> {
    const run = latest.get(row.id);
    return {
      id: row.id,
      kind: row.kind,
      key: row.key,
      locale: row.locale,
      name: row.name,
      subject: row.subject,
      category: row.category,
      enabled: row.enabled,
      needsTranslation: row.needsTranslation,
      assistantWrote: row.assistantWroteAt !== null,
      archivedAt: row.archivedAt,
      updatedAt: row.updatedAt,
      isBuiltin: isBuiltinEmailKey(row.key),
      isBuiltinCopy: row.isBuiltinCopy,
      starter: row.starter,
      brand: row.brand === null ? null : { accent: row.brand.accent, mark: row.brand.mark },
      heading: headingOf(row),
      topicLabel: labels.get(row.key) ?? row.name,
      shownIn: shownInOf(row.shownIn, links, row.id),
      ...(run === undefined ? {} : { run: await runView(run, sight) }),
    };
  }

  async function detailOf(row: EmailTemplate, sight: (run: EmailRun) => Promise<boolean>): Promise<EmailDocumentDetailView> {
    const siblings = await templates.siblings(row.key, { localeOrder: localeOrder() });
    const labels = topicLabels(siblings.length === 0 ? [row] : siblings);
    const latest = row.kind === 'campaign' ? await runs.latestByTemplates([row.id]) : new Map<string, EmailRun>();
    const attachmentsResolved = [];
    for (const attachment of row.attachments) {
      if (attachment.kind !== 'file') continue;
      const file = await files.findById(attachment.fileId);
      const missing = file === null || file.deletedAt !== null;
      attachmentsResolved.push({
        id: attachment.id,
        fileId: attachment.fileId,
        filename: missing ? attachment.fileId : file.filename,
        sizeBytes: missing ? 0 : file.sizeBytes,
        mime: missing ? '' : file.mime,
        missing,
      });
    }
    return {
      ...(await summaryOf(row, labels, latest, sight, await shownLinks())),
      document: normalizeDocument(row),
      vars: [...documentVars(row.key, row.starter)],
      languages: siblings.map((s) => ({
        id: s.id,
        locale: s.locale,
        needsTranslation: s.needsTranslation,
        enabled: s.enabled,
        archived: s.archivedAt !== null,
      })),
      attachmentsResolved,
      sendAs: await templates.sendAsOf(row.key),
    };
  }

  async function mustFind(id: string): Promise<EmailTemplate> {
    const row = await templates.findById(id);
    if (row === null) throw new NotFoundError(`Email document ${id} not found.`);
    return row;
  }

  /** The configured From addresses — `email.smtp.from` plus `email.senders`. */
  async function senders(): Promise<string[]> {
    const [smtp, list] = await Promise.all([settings.get('email.smtp'), settings.get('email.senders')]);
    return [...(smtp === null ? [] : [smtp.from]), ...list.map((s) => s.address)];
  }

  /** Normalize + validate a wire document against the workspace. */
  async function acceptDocument(input: Parameters<typeof normalizeDocument>[0]): Promise<EmailDocument> {
    const doc = normalizeDocument(input);
    const attachmentSizes = new Map<string, number | null>();
    for (const attachment of doc.attachments) {
      if (attachment.kind !== 'file') continue;
      const file = await files.findById(attachment.fileId);
      attachmentSizes.set(attachment.fileId, file === null || file.deletedAt !== null ? null : file.sizeBytes);
    }
    validateDocument(doc, {
      senders: await senders(),
      maxAttachmentBytes: await settings.get('email.maxAttachmentBytes'),
      attachmentSizes,
    });
    return doc;
  }

  /**
   * The files a document coming in names beyond what the stored one already
   * does: each one its author may send (`email/file-reach.ts`). Before
   * anything else reads them — their size is not told for a file refused.
   */
  async function assertFiles(request: FastifyRequest, stored: EmailTemplate, input: Parameters<typeof normalizeDocument>[0]): Promise<void> {
    const reaches = deps.reachesRecord;
    await assertNamedFiles(meta, normalizeDocument(input), new Set(fileIdsOf(stored)), {
      userId: request.user?.id ?? null,
      can: (permission) => request.can(permission),
      reachesRow: async (file) =>
        reaches === undefined ? true : reaches(request, { connectionId: file.entityConnectionId!, table: file.entityTable!, recordId: file.entityId, uploadedBy: file.uploadedBy }, 'read'),
    });
  }

  /** A scheduled run cannot outlive its campaign's archive or deletion. */
  async function cancelScheduledRun(templateId: string, at: number): Promise<void> {
    const run = await runs.active(templateId);
    if (run === null || run.status !== 'scheduled') return;
    if (run.jobId !== null) await jobs.cancel(run.jobId, at);
    await runs.update(run.id, { status: 'cancelled', state: 'stopped', finishedAt: at, jobId: null }, at);
  }

  /**
   * "Stop for good": the run is `stopped` (status `cancelled`) and the rows not
   * yet handed over stay `queued` for ever. A batch handing a row over at this
   * moment holds the run's row until it commits, so the count after the stop
   * is exact. Null when the run was not running, paused or scheduled.
   */
  async function stopForGood(run: EmailRun, at: number, cancelRunning?: (jobId: string) => boolean): Promise<{ run: EmailRun; left: number } | null> {
    const moved = await runs.moveState(run.id, ['running', 'paused', null], 'stopped', { status: 'cancelled', finishedAt: at, statuses: ['scheduled', 'running'] }, at);
    if (!moved) return null;
    await sends.releaseClaims(run.id, at);
    if (run.jobId !== null) {
      await jobs.cancel(run.jobId, at);
      // A batch in flight ends at its next row; nothing it holds can be handed over now.
      cancelRunning?.(run.jobId);
    }
    return { run: (await runs.findById(run.id)) ?? run, left: await sends.remaining(run.id) };
  }

  /** A deleted campaign's run in flight stops for good; the run and its log stay. */
  async function stopActiveRun(templateId: string, at: number, cancelRunning?: (jobId: string) => boolean): Promise<void> {
    const run = await runs.active(templateId);
    if (run === null) return;
    if (run.status === 'scheduled') await cancelScheduledRun(templateId, at);
    else await stopForGood(run, at, cancelRunning);
  }

  /** Queues a new head of the run's chain at `runAt` (a "go on"); false when another batch already holds it. */
  async function queueHead(run: EmailRun, runAt: number, at: number): Promise<boolean> {
    try {
      await meta.db.transaction().execute(async (trx) => {
        const tx = { ...meta, db: trx } as MetaDb;
        const job = await jobsRepo(tx).enqueue(
          {
            kind: EMAIL_CAMPAIGN_RUN_KIND,
            payload: { runId: run.id, ...(run.templateId === null ? {} : { templateId: run.templateId }), ...(run.createdBy === null ? {} : { userId: run.createdBy }) },
            runAt,
            maxAttempts: EMAIL_CAMPAIGN_RUN_MAX_ATTEMPTS,
          },
          at,
        );
        const moved = run.jobId === null ? (await emailRunsRepo(tx).update(run.id, { jobId: job.id }, at)) !== null : await emailRunsRepo(tx).advance(run.id, run.jobId, job.id, at);
        if (!moved) throw new HeadTaken();
      });
      return true;
    } catch (error) {
      if (error instanceof HeadTaken) return false;
      throw error;
    }
  }

  async function mintFor(name: string): Promise<string> {
    return mintKey(name, await templates.keysLike(slugKey(name)));
  }

  /** The comp's `createBlank` (1055), through the target locale's translator. */
  function blankDocument(t: Awaited<ReturnType<typeof translatorForLocale>>['t']): EmailDocument {
    return normalizeDocument({
      subject: t('email:blank.subject', { defaultValue: 'Subject line' }),
      preheader: t('email:blank.preheader', { defaultValue: 'Preview text' }),
      blocks: [
        { block: 'email.heading', data: { text: t('email:blank.heading', { defaultValue: 'Heading goes here' }), level: 1 } },
        { block: 'email.text', data: { paras: [t('email:blank.para', { defaultValue: 'Start writing your email…' })] } },
        { block: 'email.button', data: { label: t('email:blank.cta', { defaultValue: 'Call to action' }), url: 'https://example.com/' } },
      ],
      footer: '',
      brand: null,
      attachments: [],
    });
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    // A "Shown in" names only the workspaces this person sees.
    app.addHook('preSerialization', shownInSeenOnly(meta));
    // So does "Send as": a workspace they do not see is said as one, never by its id.
    app.addHook('preSerialization', async (request, _reply, payload: unknown) => {
      if (payload === null || typeof payload !== 'object' || Array.isArray(payload)) return payload;
      const reply = payload as { sendAs?: unknown };
      if (typeof reply.sendAs !== 'string' || reply.sendAs === TEMPLATE_SEND_AS_SERVER || reply.sendAs === SEND_AS_UNSEEN) return payload;
      if (!(await visibleWorkspaceIds(meta, request)).has(reply.sendAs)) reply.sendAs = SEND_AS_UNSEEN;
      return payload;
    });
    const secret = deps.secret ?? app.authContext?.env.ADMINIUM_SECRET ?? null;

    /** What a table audience reads; refused when this server was put together without it. */
    function audienceDeps(): AudienceDeps {
      if (deps.audience === undefined) throw new ConflictError('This server cannot send to the people of a table.', 'CONFLICT');
      return { meta, manager: deps.audience.manager, consent: deps.audience.consent };
    }

    /** A table audience is sent by a signed-in person: their rights are what each batch asks again. */
    function signedInUserId(request: FastifyRequest): string {
      if (request.apiKeyPrincipal != null) throw new ForbiddenError('A campaign to the people of a table is sent by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
      return requireUserId(request);
    }

    /** The table audience as the sender reaches it now, or the refusal by name. */
    async function openedTableAudience(request: FastifyRequest, audience: TableAudience): Promise<AudienceAccess> {
      const opened = await openTableAudience(audienceDeps(), signedInUserId(request), audience);
      if (!('ok' in opened)) throw new AudienceRefusedError(opened.refuse, opened.label);
      return opened.ok;
    }

    let marketingKit: Pick<MarketingMail, 'refusals'> | null = deps.marketing ?? null;
    /**
     * What would refuse a marketing send of this campaign now: the sender's
     * checks, for the From the campaign goes from (the sender of its
     * audience's workspace, or the one it names, else its brand's sender,
     * else the mail server's) and that sender's postal address. The same
     * function the run asks at its first batch, so the dialog, the send and
     * the run never disagree.
     */
    async function senderRefusals(row: EmailTemplate, connectionId: string | null): Promise<{ sender: string | null; refusals: MarketingRefusal[] }> {
      const resolved = await senderFor(meta, row.brand, { connectionId, templateKey: row.key });
      const from = resolved.from ?? '';
      const sender = bareAddress(from) === '' ? null : bareAddress(from);
      if (marketingKit === null) {
        if (secret === null) return { sender, refusals: [] };
        marketingKit = createMarketingMail({ meta, secret });
      }
      return { sender, refusals: await marketingKit.refusals(from, { postal: resolved.sender.postal }) };
    }

    /** Whether this reader sees a run's per-recipient failures (`runView`): the e-mail managers only. */
    /**
     * Whether this reader sees a run's per-recipient failures (`runView`): an
     * e-mail manager who sees the address of every table the run wrote to in
     * clear, by the send log's own rule (`email/send-log-sight.ts`): the
     * tables its ledger rows came from, and its audience's table. A manager
     * who sees one of them masked, or not at all, gets the run's own entries
     * only, as the send log would show them nothing of the person either.
     * Asked once per run per request.
     */
    function failureSight(request: FastifyRequest): (run: EmailRun) => Promise<boolean> {
      let manager: Promise<boolean> | undefined;
      let sightOf: Promise<ReturnType<typeof sendLogSight>> | undefined;
      const known = new Map<string, Promise<boolean>>();
      const judge = async (run: EmailRun): Promise<boolean> => {
        if (!(await (manager ??= request.can(PERMISSIONS.settingsManage)))) return false;
        const of = await (sightOf ??= app.rbac.resolve(request).then((set) => sendLogSight(meta, set)));
        const tables: { connectionId: string | null; personTable: string | null }[] = await sends.tablesOf(run.id);
        const audience = run.audience as { kind?: unknown; connectionId?: unknown; table?: unknown };
        if (audience.kind === 'table' && typeof audience.connectionId === 'string' && typeof audience.table === 'string') {
          tables.push({ connectionId: audience.connectionId, personTable: audience.table });
        }
        for (const one of tables) if (!(await of(one.connectionId, one.personTable)).address) return false;
        return true;
      };
      return (run) => {
        let seen = known.get(run.id);
        if (seen === undefined) known.set(run.id, (seen = judge(run)));
        return seen;
      };
    }

    async function requireSettingsManage(request: FastifyRequest, what: string): Promise<void> {
      if (await request.can(PERMISSIONS.settingsManage)) return;
      throw new ForbiddenError(`You do not have permission to ${what}.`, 'FORBIDDEN', {
        permission: PERMISSIONS.settingsManage,
      });
    }

    // ── reads ──────────────────────────────────────────────────────────────

    app.get(
      '/email-templates',
      { schema: { querystring: emailDocumentsListQuery, response: { 200: emailDocumentsListReply } } },
      async (request) => {
        requireUserId(request);
        const { kind, archived, q, app: appKey, workspaceId } = request.query;
        const inWorkspace = await shownInFilter(meta, request, 'email-template', workspaceId);
        // One app's documents, and those shown in one workspace: cuts of the rows the list answers anyway, made after the read, so they can only narrow.
        const languages = await templateLanguages();
        const gone = await templates.list({ archived: true });
        const ofApp = (list: EmailTemplate[]): EmailTemplate[] =>
          (archived === true ? list : listedInLanguages(list, languages, [...list, ...gone])).filter((row) => (appKey === undefined || row.managedBy === appKey) && (inWorkspace === null || inWorkspace(row)));
        // Topic labels come from the whole family, not the filtered page: a
        // search that matches only the German variant still labels the topic
        // with the English name. And which languages are listed is a question
        // about the family too, so a search is cut to the family's rows.
        const familyRows = ofApp(await templates.list({ kind, archived: archived ?? false }));
        const listed = new Set(familyRows.map((row) => row.id));
        const rows = q === undefined || q === '' ? familyRows : (await templates.list({ kind, archived: archived ?? false, q })).filter((row) => listed.has(row.id));
        const labels = topicLabels(familyRows);
        const latest = await runs.latestByTemplates(rows.filter((r) => r.kind === 'campaign').map((r) => r.id));
        const items = [];
        const sight = failureSight(request);
        const links = await shownLinks();
        for (const row of rows) items.push(await summaryOf(row, labels, latest, sight, links));
        // The badges count the same cut: the listed languages, this app's (or this workspace's) documents of each kind, and the archived ones.
        const shown = ofApp(await templates.list({ archived: archived ?? false }));
        return { items, counts: { template: shown.filter((row) => row.kind === 'template').length, campaign: shown.filter((row) => row.kind === 'campaign').length, archived: gone.filter((row) => (appKey === undefined || row.managedBy === appKey) && (inWorkspace === null || inWorkspace(row))).length } };
      },
    );

    /** The template languages; the first read after setup writes the rows of an install whose account no wizard made. */
    async function templateLanguages(): Promise<string[]> {
      const held = await settings.get('email.templateLanguages');
      if (held !== null) return held;
      const at = app.rbac.now();
      const languages = await emailTemplateLanguages(meta, at);
      if (languages.length > 0) await seedBuiltinEmailTemplates(meta, at, languages);
      return languages;
    }

    async function languagesView(): Promise<EmailTemplateLanguagesReply> {
      const kept = await templateLanguages();
      const edited = await meta.db
        .selectFrom('adminium_email_templates')
        .select(['locale', ({ fn }) => fn.countAll<number>().as('n')])
        .where('key', 'in', [...BUILTIN_EMAIL_TEMPLATE_KEYS])
        .where('isBuiltinCopy', '=', writeBool(meta, false))
        .where('archivedAt', 'is', null)
        .groupBy('locale')
        .execute();
      const editedIn = new Map(edited.map((row) => [row.locale, Number(row.n)]));
      return {
        languages: BUILTIN_LOCALE_IDS.map((locale) => ({ locale, kept: kept.includes(locale), edited: editedIn.get(locale) ?? 0 })),
        defaultLocale: await settings.get('locale.default'),
      };
    }

    app.get('/email-templates/languages', { schema: { response: { 200: emailTemplateLanguagesReply } } }, async (request) => {
      requireUserId(request);
      return await languagesView();
    });

    app.put(
      '/email-templates/languages',
      {
        config: { audit: audited('rbac') },
        schema: { body: emailTemplateLanguagesBody, response: { 200: emailTemplateLanguagesReply } },
      },
      async (request) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'choose the languages of the email templates');
        const { locales } = request.body;
        const unknown = locales.find((locale) => !(BUILTIN_LOCALE_IDS as readonly string[]).includes(locale));
        if (unknown !== undefined) throw new ValidationFailedError(`Adminium ships no email text in ${unknown}.`, { locale: unknown });
        const before = await templateLanguages();
        const after = await setEmailTemplateLanguages(meta, locales, { at: app.rbac.now(), updatedBy: userId });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.languages',
          changes: { before: { languages: before }, after: { languages: after } },
        });
        return await languagesView();
      },
    );

    app.get('/email-templates/starters', { schema: { response: { 200: emailStartersReply } } }, async (request) => {
      const userId = requireUserId(request);
      const { t } = await translatorFor(meta, userId);
      return { starters: starterCards(t) };
    });

    app.get(
      '/email-templates/export',
      { schema: { querystring: emailExportQuery, response: { 200: emailBundle } } },
      async (request, reply) => {
        requireUserId(request);
        await requireSettingsManage(request, 'export email templates');
        const wanted = request.query.ids === undefined ? null : new Set(request.query.ids.split(',').map((s) => s.trim()).filter(Boolean));
        const rows = (await templates.list({ kind: request.query.kind })).filter((r) => wanted === null || wanted.has(r.id));
        const cap = await settings.get('email.maxAttachmentBytes');
        const documents: EmailBundle['documents'] = [];
        for (const row of rows) {
          const doc = normalizeDocument(row);
          const bundled: EmailBundle['documents'][number]['files'] = [];
          for (const attachment of doc.attachments) {
            if (attachment.kind !== 'file' || deps.storage === undefined) continue;
            const file = await files.findById(attachment.fileId);
            if (file === null || file.deletedAt !== null || file.sizeBytes > cap) continue;
            const opened = await deps.storage.open({ destinationId: file.destinationId, storageKey: file.storageKey });
            const chunks: Buffer[] = [];
            for await (const chunk of opened.stream) chunks.push(typeof chunk === 'string' ? Buffer.from(chunk) : chunk);
            bundled.push({
              attachmentId: attachment.id,
              filename: file.filename,
              mime: file.mime,
              sha256: file.sha256,
              base64: Buffer.concat(chunks).toString('base64'),
            });
          }
          documents.push({
            kind: row.kind,
            key: row.key,
            locale: row.locale,
            name: row.name,
            category: row.category,
            starter: row.starter,
            subject: doc.subject,
            preheader: doc.preheader,
            blocks: documentColumns(doc).blocks,
            footer: doc.footer,
            brand: doc.brand,
            attachments: doc.attachments,
            files: bundled,
          });
        }
        const date = new Date(app.rbac.now()).toISOString().slice(0, 10);
        void reply.header('content-disposition', `attachment; filename="adminium-email-templates-${date}.json"`);
        return { adminium: { kind: 'email-templates' as const, version: 1 as const }, documents };
      },
    );

    app.get('/email-blocks', { schema: { response: { 200: savedBlocksListReply } } }, async (request) => {
      requireUserId(request);
      return { blocks: (await blocks.list()).map((b) => ({ id: b.id, name: b.name, block: b.block, createdAt: b.createdAt })) };
    });

    app.get(
      '/email-templates/:key/:locale',
      { schema: { params: emailKeyLocaleParams, response: { 200: emailDocumentDetail } } },
      async (request) => {
        requireUserId(request);
        const { key, locale } = request.params;
        const row = await templates.findByKeyLocale(key, locale);
        if (row === null) throw new NotFoundError(`Email template ${key}/${locale} not found.`);
        return await detailOf(row, failureSight(request));
      },
    );

    app.get(
      '/email-templates/:id',
      { schema: { params: emailIdParams, response: { 200: emailDocumentDetail } } },
      async (request) => {
        requireUserId(request);
        return await detailOf(await mustFind(request.params.id), failureSight(request));
      },
    );

    // ── create ─────────────────────────────────────────────────────────────

    app.post(
      '/email-templates',
      {
        config: { audit: audited('rbac') },
        schema: { body: emailCreateBody, response: { 201: emailDocumentDetail } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'create email templates');
        const { kind } = request.body;
        const own = await settings.get('locale.default');
        const locale = request.body.locale ?? ((await knownLocale(own)) ? own : 'en_US');
        if (!(await knownLocale(locale))) {
          throw new ValidationFailedError(`${locale} is not a locale this server knows.`, { locale });
        }
        const starterKey = request.body.starter ?? null;
        if (starterKey !== null && !isEmailStarterKey(starterKey)) {
          throw new ValidationFailedError(`Unknown starter ${starterKey}.`, { starter: starterKey });
        }
        const { t: tl } = await translatorForLocale(meta, locale);
        let name: string;
        let doc: EmailDocument;
        let category: EmailTemplate['category'];
        if (starterKey !== null) {
          const starter = renderStarter(starterKey, tl);
          name = request.body.name ?? starter.name;
          doc = starter.document;
          category = starter.category;
        } else {
          const { t } = await translatorFor(meta, userId);
          name =
            request.body.name ??
            (kind === 'template'
              ? t('email:untitled.template', { defaultValue: 'Untitled template' })
              : t('email:untitled.campaign', { defaultValue: 'Untitled campaign' }));
          doc = blankDocument(tl);
          category = 'lifecycle';
        }
        const row = await templates.create(
          {
            kind,
            key: await mintFor(name),
            locale,
            name,
            category,
            starter: starterKey,
            enabled: false,
            createdBy: userId,
            ...documentColumns(doc),
          },
          app.rbac.now(),
        );
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.create',
          changes: { after: { id: row.id, kind, key: row.key, locale, name, starter: starterKey } },
        });
        return await reply.status(201).send(await detailOf(row, failureSight(request)));
      },
    );

    // ── the document ───────────────────────────────────────────────────────

    app.put(
      '/email-templates/:id',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailPutBody, response: { 200: emailDocumentDetail } },
      },
      async (request) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'edit email templates');
        const row = await mustFind(request.params.id);
        await assertFiles(request, row, request.body.document);
        const doc = await acceptDocument(request.body.document);
        const at = app.rbac.now();
        const { name, category, enabled } = request.body;
        const updated = await templates.patch(
          row.id,
          {
            name,
            category,
            enabled,
            ...documentColumns(doc),
            // The row is human-owned now, and a saved variant is a translated
            // one.
            isBuiltinCopy: false,
            needsTranslation: false,
            updatedBy: userId,
            // Saved by the assistant for this person: marked, until somebody has looked at it.
            // Saved by the person in the editor: they are looking at it, and the mark goes.
            assistantWroteAt: request.assistantVia === null ? null : at,
          },
          at,
        );
        if (updated === null) throw new NotFoundError(`Email document ${row.id} not found.`);
        const mirrored =
          request.body.mirrorOps === undefined || request.body.mirrorOps.length === 0
            ? []
            : await templates.applyMirrorOps(row.id, request.body.mirrorOps, { updatedBy: userId, at });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.update',
          changes: {
            before: { name: row.name, enabled: row.enabled, blocks: row.blocks.length },
            after: { key: row.key, locale: row.locale, name, enabled, blocks: doc.blocks.length, mirrored: mirrored.length },
          },
        });
        return await detailOf(updated, failureSight(request));
      },
    );

    app.patch(
      '/email-templates/:id',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailPatchBody, response: { 200: emailDocumentSummary } },
      },
      async (request) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'edit email templates');
        const row = await mustFind(request.params.id);
        const at = app.rbac.now();
        const { name, enabled, category, archived, shownIn } = request.body;
        // "Looks right" is a person's word: never the assistant's own request.
        const reviewed = request.body.reviewed === true && request.assistantVia === null;
        let next: EmailTemplate | null = row;
        if (name !== undefined || category !== undefined || enabled !== undefined || reviewed) {
          next = await templates.patch(
            row.id,
            {
              ...(name === undefined ? {} : { name }),
              ...(category === undefined ? {} : { category }),
              ...(enabled === undefined ? {} : { enabled }),
              // A rename or a re-categorisation is a human edit the seed must respect; the
              // Draft/Live pill alone is not (the seed has always preserved `enabled`).
              ...(name === undefined && category === undefined ? {} : { isBuiltinCopy: false }),
              ...(reviewed ? { assistantWroteAt: null } : {}),
              updatedBy: userId,
            },
            at,
          );
        }
        if (archived === true) {
          await cancelScheduledRun(row.id, at);
          next = await templates.archive(row.id, at);
        } else if (archived === false) {
          next = await templates.restore(row.id, at);
        }
        if (next === null) throw new NotFoundError(`Email document ${row.id} not found.`);
        const { shownIn: _shownIn, ...edited } = request.body;
        if (Object.keys(edited).length > 0) {
          await app.rbac.audit(request, {
            category: 'settings',
            action: archived === undefined ? 'email-template.update' : archived ? 'email-template.archive' : 'email-template.restore',
            changes: { before: { name: row.name, enabled: row.enabled, archived: row.archivedAt !== null }, after: { ...edited } },
          });
        }
        const siblings = await templates.siblings(next.key, { localeOrder: localeOrder() });
        if (shownIn !== undefined) {
          // A rule names the key: every language of it is listed in the same workspaces.
          const family = siblings.some((one) => one.id === row.id) ? siblings.map((one) => one.id) : [row.id];
          const moved = await saveShownIn(meta, 'email-template', [row.id, ...family.filter((id) => id !== row.id)], shownIn, await visibleWorkspaceIds(meta, request));
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'email-template.shown-in',
            changes: { before: { id: row.id, key: row.key, shownIn: moved.before }, after: { shownIn: moved.after, languages: family.length } },
          });
          next = (await templates.findById(row.id)) ?? next;
        }
        const latest = next.kind === 'campaign' ? await runs.latestByTemplates([next.id]) : new Map<string, EmailRun>();
        return await summaryOf(next, topicLabels(siblings), latest, failureSight(request), await shownLinks());
      },
    );

    app.delete(
      '/email-templates/:id',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, response: { 200: emailDocumentDetail, 204: z.null() } },
      },
      async (request, reply) => {
        requireUserId(request);
        await requireSettingsManage(request, 'delete email templates');
        const row = await mustFind(request.params.id);
        const at = app.rbac.now();
        await stopActiveRun(row.id, at, deps.cancelRunningJob);
        if (isBuiltinEmailKey(row.key)) {
          // A built-in can never be absent: "delete for good" resets it.
          const reset = await resetBuiltinEmailTemplate(meta, row.key, row.locale, at);
          if (reset === null) throw new NotFoundError(`Email document ${row.id} not found.`);
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'email-template.reset',
            changes: { before: { name: row.name }, after: { key: row.key, locale: row.locale, isBuiltinCopy: true } },
          });
          return await detailOf(reset, failureSight(request));
        }
        await templates.removeById(row.id);
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.delete',
          changes: { before: { id: row.id, kind: row.kind, key: row.key, locale: row.locale, name: row.name } },
        });
        return await reply.status(204).send(null);
      },
    );

    /*
     * What "Send as" offers: the server's own From, and each workspace this
     * person sees, with whether it has a sender of its own. The workspace's
     * From address itself only to those who manage senders (they manage
     * connections): to anyone else it is null, and `hasSender` says it has one.
     */
    app.get('/email-templates/send-as-options', { schema: { response: { 200: emailSendAsOptionsReply } } }, async (request) => {
      requireUserId(request);
      await requireSettingsManage(request, 'edit email templates');
      const seen = await visibleWorkspaces(meta, canOf(request));
      return {
        server: (await senderFor(meta, null)).from,
        workspaces: seen.all
          .filter((workspace) => workspace.visible)
          .map((workspace) => ({ id: workspace.id, name: workspace.name, from: seen.manages ? workspace.sender.from : null, hasSender: workspace.sender.from !== null })),
      };
    });

    // "Send as": the sender every language of the template goes as. Null = the sender of the workspace the mail's
    // record is in (the server's for a database in none); `server`; or one workspace, whatever the record.
    app.put(
      '/email-templates/:id/send-as',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailSendAsBody, response: { 200: emailSendAsReply } },
      },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'edit email templates');
        const row = await mustFind(request.params.id);
        const wanted = request.body.sendAs;
        const seen = await visibleWorkspaceIds(meta, request);
        const before = await templates.sendAsOf(row.key);
        // A workspace they do not see, read back as one and saved again: it stays the one it was.
        if (wanted === SEND_AS_UNSEEN && before !== null && before !== TEMPLATE_SEND_AS_SERVER && !seen.has(before)) return { key: row.key, sendAs: SEND_AS_UNSEEN };
        // A workspace this person does not see is not found, as on every list that names one.
        if (wanted !== null && wanted !== TEMPLATE_SEND_AS_SERVER && !seen.has(wanted)) {
          throw new NotFoundError('There is no such workspace.', { sendAs: wanted });
        }
        if (before !== wanted) await templates.setSendAs(row.key, wanted, app.rbac.now());
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.send-as',
          changes: { before: { key: row.key, sendAs: before }, after: { sendAs: wanted } },
        });
        return { key: row.key, sendAs: wanted };
      },
    );

    // ── families ───────────────────────────────────────────────────────────

    app.post(
      '/email-templates/:id/duplicate',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, response: { 201: emailDocumentDetail } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'duplicate email templates');
        const row = await mustFind(request.params.id);
        const { t } = await translatorFor(meta, userId);
        const name = t('email:copySuffix', { name: row.name, defaultValue: '{name} (copy)' });
        const copy = await templates.create(
          {
            kind: row.kind,
            key: await mintFor(name),
            locale: row.locale,
            name,
            category: row.category,
            starter: row.starter,
            needsTranslation: row.needsTranslation,
            enabled: false,
            createdBy: userId,
            // A copy of what nobody has read is not read either.
            assistantWroteAt: row.assistantWroteAt,
            ...documentColumns(normalizeDocument(row)),
          },
          app.rbac.now(),
        );
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.duplicate',
          changes: { before: { id: row.id, key: row.key }, after: { id: copy.id, key: copy.key, name } },
        });
        return await reply.status(201).send(await detailOf(await shownAsSource(row.id, copy), failureSight(request)));
      },
    );

    app.post(
      '/email-templates/:id/languages',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailAddLanguageBody, response: { 201: emailDocumentDetail } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'add email template languages');
        const row = await mustFind(request.params.id);
        const { locale } = request.body;
        if (!(await knownLocale(locale))) {
          throw new ValidationFailedError(`${locale} is not a locale this server knows.`, { locale });
        }
        const existing = await templates.findByKeyLocale(row.key, locale);
        if (existing !== null) {
          // The client opens it instead.
          throw new ConflictError(`${row.key} already has a ${locale} variation.`, 'CONFLICT', { existingId: existing.id });
        }
        // A built-in: the text Adminium ships in that language, as the languages dialog adds it.
        const shipped = await ensureBuiltinEmailTemplate(meta, row.key, locale, app.rbac.now());
        if (shipped !== null) {
          await app.rbac.audit(request, {
            category: 'settings',
            action: 'email-template.language.add',
            changes: { after: { id: shipped.id, key: row.key, locale, needsTranslation: false } },
          });
          return await reply.status(201).send(await detailOf(shipped, failureSight(request)));
        }
        const siblings = await templates.siblings(row.key, { localeOrder: localeOrder() });
        const topicLabel = topicLabels(siblings).get(row.key) ?? row.name;
        let name: string;
        let doc: EmailDocument;
        let needsTranslation: boolean;
        if (row.starter !== null && isEmailStarterKey(row.starter)) {
          // A starter family: the starter itself, in the target language.
          const { t } = await translatorForLocale(meta, locale);
          const starter = renderStarter(row.starter, t);
          name = starter.name;
          // Structure the operator set on the family travels; copy comes from the starter.
          doc = { ...starter.document, brand: row.brand, attachments: row.attachments };
          needsTranslation = false;
        } else {
          name = `${topicLabel} · ${localeEntry(locale).native}`;
          doc = normalizeDocument(row);
          needsTranslation = true;
        }
        let created: EmailTemplate;
        try {
          created = await templates.create(
            {
              kind: row.kind,
              key: row.key,
              locale,
              name,
              category: row.category,
              starter: row.starter,
              needsTranslation,
              enabled: false,
              createdBy: userId,
              // The same words as the row it copies; a starter's own text is nobody's draft.
              assistantWroteAt: needsTranslation ? row.assistantWroteAt : null,
              ...documentColumns(doc),
            },
            app.rbac.now(),
          );
        } catch (error) {
          if (error instanceof EmailTemplateExistsError) {
            throw new ConflictError(`${row.key} already has a ${locale} variation.`, 'CONFLICT');
          }
          throw error;
        }
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.language.add',
          changes: { after: { id: created.id, key: row.key, locale, needsTranslation } },
        });
        return await reply.status(201).send(await detailOf(await shownAsSource(row.id, created), failureSight(request)));
      },
    );

    app.post(
      '/email-templates/:id/from-template',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailFromTemplateBody, response: { 201: emailDocumentDetail } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'create campaigns');
        // `:id` is the TEMPLATE the new campaign starts from (the
        // campaign tab's New modal lists the workspace's templates); the
        // campaign is minted here, in one request, from the template's document.
        const source = await mustFind(request.params.id);
        if (source.kind !== 'template' || source.archivedAt !== null) {
          throw new ConflictError('Only a live template can start a campaign.', 'CONFLICT', { kind: source.kind });
        }
        const name = request.body.name ?? source.name;
        const doc = normalizeDocument(source);
        const campaign = await templates.create(
          {
            kind: 'campaign',
            key: await mintFor(name),
            locale: source.locale,
            name,
            category: source.category,
            starter: source.starter,
            enabled: false,
            createdBy: userId,
            // A campaign started from a template the assistant drafted and nobody opened is as unread as it.
            assistantWroteAt: source.assistantWroteAt,
            ...documentColumns(doc),
          },
          app.rbac.now(),
        );
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.from-template',
          changes: { after: { id: campaign.id, key: campaign.key, templateId: source.id } },
        });
        return await reply.status(201).send(await detailOf(campaign, failureSight(request)));
      },
    );

    // ── test send (the on-screen document) ─────────────────────────────────

    app.post(
      '/email-templates/:id/test-send',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailTestSendBody, response: { 202: emailTestSendReply } },
      },
      async (request, reply) => {
        requireUserId(request);
        await requireSettingsManage(request, 'send test emails');
        const row = await mustFind(request.params.id);

        // `isEmailConfigured` is the one door that lets a bad stored value
        // surface instead of degrading — a password saved under a different
        // ADMINIUM_SECRET, a host a config-bundle import smuggled in. Both are
        // "your SMTP settings are not usable", which is the same 409.
        let configured = false;
        let reason = 'not configured';
        try {
          configured = await isEmailConfigured(meta, secret);
        } catch (error) {
          reason = error instanceof Error ? error.message : 'unreadable';
        }
        if (!configured) {
          throw new ConflictError(
            reason === 'not configured'
              ? 'No SMTP transport is configured — set one up before sending a test message.'
              : reason,
            'CONFLICT',
            { setting: 'email.smtp', reason },
          );
        }

        // The on-screen document, which may name files the stored one does not: asked as a save asks.
        await assertFiles(request, row, request.body.document);
        const doc = await acceptDocument(request.body.document);
        const appName = await settings.get('branding.appName');
        const origin = await linkOrigin(meta, request);
        // As the sender the template names ("Send as"), if any: a test send is about no record.
        const prepared = await prepareEmail(meta, doc, { about: { templateKey: row.key } });
        const locale = row.locale;
        let queued = 0;
        for (const to of request.body.to) {
          const vars = testSendVars(appName, origin, to);
          const generated = await resolveGeneratedAttachments(meta, doc.attachments, vars, request.log);
          const rendered = renderEmail({
            ...prepared.render,
            locale,
            vars,
            dir: isLocaleId(locale) ? dirForLocale(locale) : 'ltr',
          });
          const job = await enqueueRenderedEmail(
            { meta, ...(secret === null ? {} : { secret }), logger: request.log },
            {
              to,
              templateKey: row.key,
              locale,
              rendered,
              from: prepared.from,
              attachments: [...prepared.attachments, ...generated],
            },
          );
          if (job !== null) queued += 1;
        }
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.test-send',
          // The RECIPIENTS are the audit-worthy fact; the rendered body is not,
          // and the token-bearing half of it never leaves the sealed payload.
          changes: { after: { id: row.id, key: row.key, locale, to: request.body.to } },
        });
        return await reply.status(202).send({ queued, locale });
      },
    );

    // ── campaigns ──────────────────────────────────────────────────────────

    /** The campaign in every language it is sent in: itself, and its siblings that are not waiting for a translation. */
    const sentVariants = async (row: EmailTemplate): Promise<EmailTemplate[]> => [
      row,
      ...(await templates.siblings(row.key)).filter((sibling) => sibling.id !== row.id && sibling.archivedAt === null && !sibling.needsTranslation),
    ];

    app.post(
      '/email-templates/:id/audience/preview',
      {
        // A recipient COUNT: reads the directory and the prefs matrix, writes nothing.
        config: { audit: auditExempt('a recipient count — reads the directory and the prefs matrix, writes nothing') },
        schema: { params: emailIdParams, body: emailAudiencePreviewBody, response: { 200: emailAudiencePreviewReply } },
      },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'send campaigns');
        const row = await mustFind(request.params.id);
        if (request.body.audience.kind === 'table') {
          const preview = await tableAudiencePreview(audienceDeps(), signedInUserId(request), request.body.audience, await sentVariants(row), request.body.ratePerHour ?? null);
          // Mail to a table's people is marketing: what would refuse it, so the dialog shows it before the send.
          return { ...preview, ...(await senderRefusals(row, request.body.audience.connectionId)) };
        }
        const audience = await resolveCampaignAudience(meta, request.body.audience);
        return {
          total: audience.total,
          skipped: audience.skipped,
          unfilled: campaignUnfilled(await sentVariants(row)),
          estimateMinutes: estimateMinutes(audience.total - audience.skipped, request.body.ratePerHour ?? null),
        };
      },
    );

    app.post(
      '/email-templates/:id/send',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, body: emailSendBody, response: { 202: emailSendReply } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'send campaigns');
        refuseUnlessAllowed(policyOf(app), 'marketingCampaigns', 'Marketing campaigns are switched off on this installation by its operator.');
        const row = await mustFind(request.params.id);
        if (row.kind !== 'campaign') {
          throw new ConflictError('Only a campaign can be sent to an audience.', 'CONFLICT', { kind: row.kind });
        }
        if (row.archivedAt !== null) throw new ConflictError('An archived campaign cannot be sent.', 'CONFLICT');
        let configured = false;
        try {
          configured = await isEmailConfigured(meta, secret);
        } catch {
          configured = false;
        }
        if (!configured) {
          throw new ConflictError('No SMTP transport is configured — set one up before sending a campaign.', 'CONFLICT', {
            setting: 'email.smtp',
          });
        }
        // A table's people: the sender must reach them now, and the mail fills the table's own columns too.
        const toTable = request.body.audience.kind === 'table' ? await openedTableAudience(request, request.body.audience) : null;
        // Marketing mail the sender's checks refuse is refused here, before a run is made (the run would stop at its first batch).
        if (toTable !== null) {
          const { refusals } = await senderRefusals(row, toTable.audience.connectionId);
          if (refusals.length > 0) {
            throw new AppError(409, 'SENDER_REFUSED', `This campaign can't go out yet. ${refusals.map(marketingRefusalSentence).join('. ')}.`, { refusals });
          }
        }
        // A person is here to put it right: a mail that would reach everyone with `{{…}}` in it does not go.
        const unfilled = campaignUnfilled(await sentVariants(row), toTable === null ? [] : audienceVariableNames(toTable));
        if (unfilled.length > 0) {
          throw new AppError(
            422,
            'PLACEHOLDER_UNFILLED',
            `Nothing fills ${listedPlaceholders(unfilled)} in this campaign. Give it a backup in the editor, or take it out; a campaign fills {{first_name}}, {{name}}, {{email}} and {{appName}}.`,
            { placeholders: unfilled },
          );
        }
        const active = await runs.active(row.id);
        if (active !== null) {
          throw new ConflictError(
            active.status === 'running' ? 'This campaign is being sent right now.' : 'This campaign is already scheduled.',
            'CONFLICT',
            { runId: active.id, status: active.status },
          );
        }
        const at = app.rbac.now();
        const scheduleAt = request.body.scheduleAt;
        if (scheduleAt !== undefined && scheduleAt < at - 60_000) {
          throw new ValidationFailedError('The scheduled time is in the past.', { scheduleAt });
        }
        const runAt = scheduleAt ?? at;
        // The run, its first batch job and the run's pointer at it, together: the job is never claimed
        // before the run names it as the head of its chain.
        const { withJob, job } = await meta.db.transaction().execute(async (trx) => {
          const tx = { ...meta, db: trx } as MetaDb;
          const run = await emailRunsRepo(tx).create(
            {
              templateId: row.id,
              audience: request.body.audience,
              scheduledAt: runAt,
              createdBy: userId,
              ratePerHour: request.body.ratePerHour ?? null,
              // Mail to a table's people is marketing, on consent or also on existing customers; the workspace's own people are never classed.
              ...(toTable === null ? {} : { mailClass: 'marketing' as const, basis: toTable.existing ? ('existing-customers' as const) : ('consent' as const) }),
              trackClicks: request.body.trackClicks === true,
            },
            at,
          );
          const queued = await jobsRepo(tx).enqueue(
            {
              kind: EMAIL_CAMPAIGN_RUN_KIND,
              payload: { runId: run.id, templateId: row.id, userId },
              runAt,
              maxAttempts: EMAIL_CAMPAIGN_RUN_MAX_ATTEMPTS,
            },
            at,
          );
          return { withJob: (await emailRunsRepo(tx).update(run.id, { jobId: queued.id }, at)) ?? run, job: queued };
        });
        const run = withJob;
        await app.rbac.audit(request, {
          category: 'settings',
          action: scheduleAt === undefined ? 'email-campaign.send' : 'email-campaign.schedule',
          changes: { after: { id: row.id, key: row.key, runId: run.id, jobId: job.id, audience: request.body.audience, runAt } },
        });
        return await reply.status(202).send({ run: await runView(withJob, failureSight(request)) });
      },
    );

    app.get(
      '/email-templates/:id/runs',
      { schema: { params: emailIdParams, response: { 200: emailRunsReply } } },
      async (request) => {
        requireUserId(request);
        const row = await mustFind(request.params.id);
        const sight = failureSight(request);
        const list = [];
        for (const run of await runs.listByTemplate(row.id)) list.push(await runView(run, sight));
        return { runs: list };
      },
    );

    app.post(
      '/email-runs/:id/cancel',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, response: { 200: emailRunCancelReply } },
      },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'cancel campaign sends');
        const run = await runs.findById(request.params.id);
        if (run === null) throw new NotFoundError(`Campaign run ${request.params.id} not found.`);
        const at = app.rbac.now();
        let next = run;
        if (run.status === 'scheduled' && run.state !== 'paused') {
          if (run.jobId !== null) await jobs.cancel(run.jobId, at);
          next = (await runs.update(run.id, { status: 'cancelled', state: 'stopped', finishedAt: at, jobId: null }, at)) ?? run;
        } else {
          // A run that has started (or a paused one) stops for good: who got it keeps it, nobody else does.
          const stopped = await stopForGood(run, at, deps.cancelRunningJob);
          if (stopped === null) throw new ConflictError(`This run is already ${run.status}.`, 'CONFLICT', { status: run.status });
          next = stopped.run;
        }
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-campaign.cancel',
          changes: { before: { runId: run.id, status: run.status }, after: { status: next.status } },
        });
        return { run: await runView(next, failureSight(request)) };
      },
    );

    // ── a run: progress, pause, go on, stop for good, the send log ─────────

    async function mustFindRun(id: string): Promise<EmailRun> {
      const run = await runs.findById(id);
      if (run === null) throw new NotFoundError(`Campaign run ${id} not found.`);
      return run;
    }

    app.get(
      '/email-runs/:id',
      { schema: { params: emailIdParams, response: { 200: emailRunProgressReply } } },
      async (request) => {
        requireUserId(request);
        const run = await mustFindRun(request.params.id);
        const content = await runs.content(run.id);
        const left = await sends.remaining(run.id);
        const active = run.state === 'running' || run.state === 'paused';
        return {
          run: await runView(run, failureSight(request)),
          name: content?.name ?? null,
          done: run.total - left,
          total: run.total,
          left,
          estimateMinutes: active && left > 0 ? estimateMinutes(left, run.ratePerHour) : null,
        };
      },
    );

    app.post(
      '/email-runs/:id/pause',
      { config: { audit: audited('rbac') }, schema: { params: emailIdParams, response: { 200: emailRunMoveReply } } },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'pause campaign sends');
        const run = await mustFindRun(request.params.id);
        const at = app.rbac.now();
        // A batch handing a row over now finishes that row; the next one finds the run paused.
        if (!(await runs.moveState(run.id, ['running', null], 'paused', { statuses: ['scheduled', 'running'] }, at))) {
          throw new ConflictError('Only a run that is sending or scheduled can be paused.', 'CONFLICT', { status: run.status, state: run.state });
        }
        // The waiting batch would only find the run paused: it is taken off the queue now.
        if (run.jobId !== null) await jobs.cancel(run.jobId, at);
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-campaign.pause',
          changes: { before: { runId: run.id, state: run.state }, after: { state: 'paused' } },
        });
        return { run: await runView((await runs.findById(run.id)) ?? run, failureSight(request)) };
      },
    );

    app.post(
      '/email-runs/:id/resume',
      { config: { audit: audited('rbac') }, schema: { params: emailIdParams, response: { 200: emailRunMoveReply } } },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'resume campaign sends');
        refuseUnlessAllowed(policyOf(app), 'marketingCampaigns', 'Marketing campaigns are switched off on this installation by its operator.');
        const run = await mustFindRun(request.params.id);
        const at = app.rbac.now();
        if (!(await runs.moveState(run.id, ['paused'], 'running', { statuses: ['scheduled', 'running'] }, at))) {
          throw new ConflictError('Only a paused run can go on.', 'CONFLICT', { status: run.status, state: run.state });
        }
        // The same run goes on where it stopped, at its schedule if it has not started yet.
        await queueHead(run, run.status === 'scheduled' ? Math.max(at, run.scheduledAt) : at, at);
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-campaign.resume',
          changes: { before: { runId: run.id, state: 'paused' }, after: { state: 'running' } },
        });
        return { run: await runView((await runs.findById(run.id)) ?? run, failureSight(request)) };
      },
    );

    app.post(
      '/email-runs/:id/stop',
      { config: { audit: audited('rbac') }, schema: { params: emailIdParams, response: { 200: emailRunStopReply } } },
      async (request) => {
        requireUserId(request);
        await requireSettingsManage(request, 'stop campaign sends');
        const run = await mustFindRun(request.params.id);
        const stopped = await stopForGood(run, app.rbac.now(), deps.cancelRunningJob);
        if (stopped === null) throw new ConflictError(`This run is already ${run.status}.`, 'CONFLICT', { status: run.status, state: run.state });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-campaign.stop',
          changes: { before: { runId: run.id, state: run.state }, after: { state: 'stopped', left: stopped.left } },
        });
        return { run: await runView(stopped.run, failureSight(request)), left: stopped.left };
      },
    );

    /** The send log's summary: the ledger's states, grouped as the screen counts them. */
    async function logSummary(runId: string) {
      const counts = await sends.counts(runId);
      const n = (state: keyof typeof counts): number => counts[state] ?? 0;
      return {
        total: Object.values(counts).reduce((sum, value) => sum + (value ?? 0), 0),
        sent: n('sent'),
        waiting: n('queued') + n('sending'),
        skipped: n('skipped-stop') + n('skipped-consent'),
        bounced: n('bounced'),
        spam: n('spam'),
        failed: n('failed'),
        unsubscribed: n('unsubscribed'),
      };
    }

    /**
     * The log as this reader may see it (`email/send-log-sight.ts`): each
     * row's person shown as the table it came from shows them to the reader,
     * and the search matched only on what every row of the run shows.
     */
    async function logSight(request: FastifyRequest, runId: string) {
      const sightOf = sendLogSight(meta, await app.rbac.resolve(request));
      let address = true;
      let name = true;
      for (const one of await sends.tablesOf(runId)) {
        const seen = await sightOf(one.connectionId, one.personTable);
        address &&= seen.address;
        name &&= seen.name;
      }
      const searchIn = address && name ? ('name-and-address' as const) : name ? ('name' as const) : ('nothing' as const);
      const view = async (row: EmailSend, retrying: ReadonlyMap<string, string>): Promise<EmailSendLogRowView> => seenAs(logRow(row, retrying), row.address, await sightOf(row.connectionId, row.personTable));
      return { searchIn, view };
    }

    const filterOf = (filter: string | undefined): EmailSendFilter | undefined =>
      filter === undefined || filter === 'all' ? undefined : (filter as EmailSendFilter);

    app.get(
      '/email-runs/:id/log',
      { schema: { params: emailIdParams, querystring: emailSendLogQuery, response: { 200: emailSendLogReply } } },
      async (request) => {
        requireUserId(request);
        // Who was mailed, by address: the grant every campaign route asks.
        await requireSettingsManage(request, 'read campaign send logs');
        const run = await mustFindRun(request.params.id);
        const limit = request.query.limit ?? 50;
        const sight = await logSight(request, run.id);
        const page = await sends.list(run.id, { filter: filterOf(request.query.filter), q: request.query.q, searchIn: sight.searchIn, after: request.query.after, limit: limit + 1 });
        const rows = page.slice(0, limit);
        const retrying = await sends.retrying(rows.flatMap((row) => (row.state === 'sent' && row.jobId !== null ? [row.jobId] : [])));
        const shown = [];
        for (const row of rows) shown.push(await sight.view(row, retrying));
        return {
          summary: await logSummary(run.id),
          rows: shown,
          next: page.length > limit ? (rows.at(-1)?.seq ?? null) : null,
        };
      },
    );

    app.get(
      '/email-runs/:id/log.csv',
      { schema: { params: emailIdParams, querystring: emailSendLogCsvQuery } },
      async (request, reply) => {
        requireUserId(request);
        await requireSettingsManage(request, 'download campaign send logs');
        const run = await mustFindRun(request.params.id);
        const filter = filterOf(request.query.filter);
        const sight = await logSight(request, run.id);
        const lines: string[] = [EXPORT_BOM + serializeCsvRow(['name', 'address', 'state', 'time', 'detail'])];
        let after: number | undefined;
        let count = 0;
        for (;;) {
          const page = await sends.list(run.id, { filter, q: request.query.q, searchIn: sight.searchIn, after, limit: 1000 });
          const retrying = await sends.retrying(page.flatMap((row) => (row.state === 'sent' && row.jobId !== null ? [row.jobId] : [])));
          for (const row of page) {
            const view = await sight.view(row, retrying);
            lines.push(serializeCsvRow([csvText(view.name), csvText(view.address), view.state, view.time === null ? '' : new Date(view.time).toISOString(), csvText(view.reason ?? '')]));
          }
          count += page.length;
          const last = page.at(-1);
          if (page.length < 1000 || last === undefined) break;
          after = last.seq;
        }
        // A file of addresses leaves the product: who took it is kept.
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-campaign.log-download',
          changes: { after: { runId: run.id, rows: count, filter: request.query.filter ?? 'all', q: request.query.q ?? null } },
        });
        return await reply
          .header('content-type', 'text/csv; charset=utf-8')
          .header('content-disposition', `attachment; filename="send-log-${run.id}.csv"`)
          .send(lines.join(''));
      },
    );

    // ── import ─────────────────────────────────────────────────────────────

    app.post(
      '/email-templates/import',
      {
        config: { audit: audited('rbac') },
        schema: { body: emailImportBody, response: { 200: emailImportReply } },
      },
      async (request) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'import email templates');
        const { bundle, mode } = request.body;
        const at = app.rbac.now();

        // Refuse the WHOLE bundle before writing anything when a document names
        // a sender this workspace has not configured: the 422 names them
        // so the operator can add them and retry.
        const configured = (await senders()).map((s) => s.toLowerCase());
        const unconfigured = new Set<string>();
        for (const document of bundle.documents) {
          const from = document.brand?.fromEmail.trim() ?? '';
          if (from !== '' && !configured.some((s) => s.includes(from.toLowerCase()))) unconfigured.add(from);
        }
        if (unconfigured.size > 0) {
          throw new ValidationFailedError(`The bundle sends from addresses that are not configured senders: ${[...unconfigured].join(', ')}.`, {
            code: 'SENDER_NOT_CONFIGURED',
            addresses: [...unconfigured],
          });
        }

        let created = 0;
        let replaced = 0;
        let skipped = 0;
        const errors: { key: string; locale: string; reason: string }[] = [];
        for (const document of bundle.documents) {
          try {
            // Attachment bytes first (dedupe on sha256), so the document's ids resolve.
            const fileIds = new Map<string, string>();
            for (const file of document.files) {
              const bytes = Buffer.from(file.base64, 'base64');
              const sha256 = createHash('sha256').update(bytes).digest('hex');
              if (sha256 !== file.sha256) throw new Error(`attachment ${file.filename} does not match its sha256`);
              const existingFile = await files.findBySha256(sha256);
              if (existingFile !== null) {
                fileIds.set(file.attachmentId, existingFile.id);
                continue;
              }
              if (deps.storage === undefined) throw new Error('no file store is wired — attachments cannot be imported');
              const id = newId('file');
              const stored = await deps.storage.write({ id, kind: 'upload', filename: file.filename, mime: file.mime, bytes });
              await files.create(
                {
                  id,
                  storage: stored.storage,
                  storageKey: stored.storageKey,
                  filename: file.filename,
                  mime: file.mime,
                  sizeBytes: stored.sizeBytes,
                  sha256: stored.sha256,
                  kind: 'upload',
                  uploadedBy: userId,
                  destinationId: stored.destinationId,
                  // A library file: claimed, so the unattached sweep leaves it.
                  attachedAt: at,
                },
                at,
              );
              fileIds.set(file.attachmentId, id);
            }
            const attachments: EmailAttachment[] = [];
            for (const attachment of document.attachments) {
              if (attachment.kind !== 'file') {
                attachments.push(attachment);
                continue;
              }
              const fileId = fileIds.get(attachment.id);
              if (fileId !== undefined) attachments.push({ ...attachment, fileId });
            }
            const doc = normalizeDocument({
              subject: document.subject,
              preheader: document.preheader,
              blocks: document.blocks,
              footer: document.footer,
              brand: document.brand,
              attachments,
            });
            const found = await templates.findByKeyLocale(document.key, document.locale);
            // A built-in in a language the templates are not kept in: its row is made from the shipped text, then written over.
            const existing = found ?? (await ensureBuiltinEmailTemplate(meta, document.key, document.locale, at));
            if (existing !== null) {
              if (found !== null && mode === 'skip') {
                skipped += 1;
                continue;
              }
              await templates.patch(
                existing.id,
                {
                  name: document.name,
                  category: document.category,
                  starter: document.starter,
                  ...documentColumns(doc),
                  isBuiltinCopy: false,
                  updatedBy: userId,
                },
                at,
              );
              if (found === null) created += 1;
              else replaced += 1;
              continue;
            }
            if (isBuiltinEmailKey(document.key)) {
              // A built-in in a language Adminium does not ship is never minted here.
              errors.push({ key: document.key, locale: document.locale, reason: 'built-in keys can only replace an existing row' });
              continue;
            }
            await templates.create(
              {
                kind: document.kind as EmailDocumentKind,
                key: document.key,
                locale: document.locale,
                name: document.name,
                category: document.category,
                starter: document.starter,
                enabled: false,
                createdBy: userId,
                ...documentColumns(doc),
              },
              at,
            );
            created += 1;
          } catch (error) {
            errors.push({
              key: document.key,
              locale: document.locale,
              reason: error instanceof Error ? error.message : String(error),
            });
          }
        }
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-template.import',
          changes: { after: { mode, documents: bundle.documents.length, created, replaced, skipped, errors: errors.length } },
        });
        return { created, replaced, skipped, errors };
      },
    );

    // ── saved blocks ───────────────────────────────────────────────────────

    app.post(
      '/email-blocks',
      {
        config: { audit: audited('rbac') },
        schema: { body: savedBlockCreateBody, response: { 201: savedBlockDetailReply } },
      },
      async (request, reply) => {
        const userId = requireUserId(request);
        await requireSettingsManage(request, 'save email blocks');
        const saved = await blocks.create({ name: request.body.name, block: request.body.block, createdBy: userId }, app.rbac.now());
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-block.create',
          changes: { after: { id: saved.id, name: saved.name, block: String(saved.block['block'] ?? '') } },
        });
        return await reply.status(201).send({ block: { id: saved.id, name: saved.name, block: saved.block, createdAt: saved.createdAt } });
      },
    );

    app.delete(
      '/email-blocks/:id',
      {
        config: { audit: audited('rbac') },
        schema: { params: emailIdParams, response: { 204: z.null() } },
      },
      async (request, reply) => {
        requireUserId(request);
        await requireSettingsManage(request, 'delete email blocks');
        const saved = await blocks.findById(request.params.id);
        if (saved === null) throw new NotFoundError(`Saved block ${request.params.id} not found.`);
        await blocks.remove(saved.id);
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'email-block.delete',
          changes: { before: { id: saved.id, name: saved.name } },
        });
        return await reply.status(204).send(null);
      },
    );

    // ── a campaign to the people of a table ───────────────────────────────
    if (deps.audience !== undefined) await registerEmailAudienceRoutes(app, meta, deps.audience);
  };
}
