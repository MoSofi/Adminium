// SPDX-License-Identifier: MIT
/**
 * Privacy: the privacy notice, the sender's postal address, and one person's
 * data by their address (no screens yet; the privacy page reads these).
 *
 *   GET  /privacy/notice                 the business name and the privacy notice's address
 *   PUT  /privacy/notice                 change them (the address: https only)
 *   GET  /privacy/notice/public          what a page a stranger sees links: the name strangers read, the notice's address
 *   GET  /privacy/postal-address         the sender's postal address (the marketing mail settings)
 *   PUT  /privacy/postal-address         change it
 *   POST /privacy/find                   everybody an address or a number may mean, with what hangs on each
 *   POST /privacy/what-stays             what an erasure would leave, and why
 *   GET  /privacy/keeping                how long things are kept
 *   POST /privacy/exports                "Download everything": a .zip, written by a job
 *   GET  /privacy/exports                the downloads this person asked for
 *   GET  /privacy/exports/:id            one of them
 *   GET  /privacy/exports/:id/download   its file, for the person who asked alone
 *   POST /privacy/erase/preview          what an erasure would do: what goes and what stays, with counts
 *   POST /privacy/erase                  erase them in place, confirmed by the address, the number or the name typed again
 *   GET  /privacy/texts-left             texts that may be left from people removed earlier (`maybe-removed.ts`)
 *   POST /privacy/texts-left             empty the chosen ones for good, or keep them
 *   GET  /privacy/staff?q=               staff accounts by name or sign-in name: the finder of a person who has one
 *   POST /privacy/staff/erase/preview    what erasing a staff person would do, by their account
 *   POST /privacy/staff/erase            erase them, confirmed by their sign-in name or address typed again
 *   POST /privacy/staff/exports          "Download everything" for a staff person, by their account
 *   GET  /privacy/reach                  "Can visitors reach your public pages?": the forms door's own answer
 *   GET  /privacy/counting               "Visitor counting": the level, when counting started, the banner's words, the notice
 *   PUT  /privacy/counting               change the level and the banner's words ("Per visitor" needs the notice: 409)
 *   PUT  /privacy/keeping                change how long the counting rows are kept, in months
 *   GET  /privacy/websites               the websites that may show a form in a frame ("Your websites")
 *   POST /privacy/websites               add several, every line checked, all or none
 *   POST /privacy/websites/remove        take one off the list
 *   POST /privacy/websites/identity-key  set, replace or remove a website's signed-in visitors' key
 *   GET  /privacy/embeds                 the apps with screens for a website, for the snippet maker
 *   GET  /privacy/app-names              what the apps and add-ons the answers name by key are called
 *
 * ─── Who may ───────────────────────────────────────────────────────────────
 * Everything about a person, and the notice, under the privacy action
 * (`system:privacy:manage`), which only the Super Admin holds unless it is
 * granted on purpose: it reads every people table whole, past the role's
 * table and row limits. A person's data is asked for and downloaded by a
 * signed-in person, never with an API key. The postal address sits on the
 * marketing mail settings and rides their grant, `settings.manage`.
 *
 * ─── Whom it is about ──────────────────────────────────────────────────────
 * An address or a number names no one person: the search answers the people it
 * may mean (`privacy/people-list.ts`), and the four other requests about a
 * person carry the ids of those who were ticked. Without them they go on only
 * when there is one, and it is certain; else 409 `choose-people`. The list is
 * made again for each request: an id whose rows or name have changed since is
 * refused (409 `people-changed`), never read as somebody else.
 *
 * ─── What is never written down ────────────────────────────────────────────
 * The address or the number searched for. Every search and download is audited with the
 * counts found and the keyed hash of the address; it goes in a request body,
 * never a URL; the export's row and job keep it hashed and sealed. While the
 * address keys cannot be read (`ADMINIUM_SECRET` changed), a search answers
 * 503 rather than "nothing found", and an erasure touches nothing.
 *
 * ─── Your websites ─────────────────────────────────────────────────────────
 * Under the privacy action, as the rest of the page. A listed website feeds
 * the frame rule of a form drawn for a frame and the loader's origin check,
 * and nothing else: never the public API's origins, never the credentialed
 * CORS list (`forms/websites.ts`). A refused add answers each line's code;
 * the page words them. Each add and remove is audited with the origins.
 *
 * ─── Visitor counting ──────────────────────────────────────────────────────
 * Under the privacy action. "Per visitor" is refused (409
 * `PER_VISITOR_NEEDS_NOTICE`) while the privacy notice is not set. Going
 * down from it deletes every visitor and visit row at once and writes ONE
 * audit entry with the level before and after and the counts deleted (never
 * an id). The counter in this process uses the new level at once; the others
 * at their next minute's write, which reads it again (`views/counter.ts`).
 *
 * ─── Erasing ────────────────────────────────────────────────────────────────
 * Under the same action, by a signed-in person, and never through the staff
 * write path: the erasure writes as the system (`privacy/erase.ts`), past
 * any role's reach, and fires no rule. It is confirmed by the address or the
 * number typed a second time (the house's type-to-confirm), or by the name of
 * the one ticked among several, and its one audit entry keeps the counts, the
 * keyed hash and what was kept and why, never the address.
 */
import type { AddOnInstalls } from '../../apps/table-ref.js';
import { WEBSITES_MAX } from '@adminium/add-on-contracts/forms/websites';
import type { FastifyReply, FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { PRIVACY_EXPORT_REF, logOpens, privacyExportMark } from '../../crud/read-log-door.js';
import { BANNER_LOCALES, filesRepo, signInNameOf, isHttpsPageUrl, privacyExportsRepo, settingsRepo, usersRepo, type EnqueueJobInput, type AnalyticsTracking, type MetaDb, type PrivacyExport, type SettingKey, type TrackingMonths } from '@adminium/meta';

import { audited } from '../../audit/coverage.js';
import { AddressKeysLockedError, type ConsentService } from '../../consent/index.js';
import { sealAddress } from '../../consent/keys.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { invalidateWidgetData, type RecordWriteEvent } from '../../crud/after-record-write.js';
import { AppError, ConflictError, ForbiddenError, NotFoundError, UnauthorizedError, ValidationFailedError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import { formsReach, proxyUncheckedOf, type FormsReachFacts } from '../../forms/reach.js';
import { packageNames } from '../../apps/names.js';
import { embeddableApps } from '../../privacy/embeds.js';
import { addWebsites, keyFingerprint, readPastedKey, readWebsites, removeWebsite, setWebsiteKey, type ListedWebsite } from '../../forms/websites.js';
import { refuseUnlistedWebsites } from '../../trial/operator-hosts.js';
import { businessName, privacyNoticeOf, senderPostalAddress } from '../../privacy/business.js';
import { hangsOn, namesOf, onlyOne, peopleAt, peopleWith, pickedOf, sameName, type PeopleList, type Picked } from '../../privacy/people-list.js';
import { searchedNumber } from '../../privacy/number-rows.js';
import { subjectOf, type Person } from '../../privacy/whose.js';
import { erasePeople, finishErasure, previewPeople, whatStaysOf, type EraseDeps, type EraseResult } from '../../privacy/erase.js';
import { peopleFoundNotice } from '../../leads/notice.js';
import type { AnswerFilesRemover } from '../../forms/answers.js';
import type { DeskExport } from '../../desk/export.js';
import { countsOf, foundRowsOf, PRIVACY_EXPORT_KIND, personHash, sealPerson } from '../../privacy/export.js';
import { chatTranscriptsKeeping, foundPeopleKeeping, formAnswersKeeping, KEEPING_ROWS, keepingRows, receivedMailKeeping, shippingLabelsKeeping } from '../../privacy/keeping.js';
import { changeCounting, changeKeeping, countingState, PerVisitorNeedsNotice } from '../../views/tracking.js';
import { defaultBannerWords } from '../../views/visitor.js';
import type { ChatForget } from '../../chat/transcripts.js';
import { openPlanFor } from '../../privacy/erase-plan.js';
import { privacyScopeOf, refuseStaffAddress, STAFF_ADDRESS_REFUSAL, type PrivacyScope } from '../../privacy/scope.js';
import { eraseStaffPerson, isErasedAccount, previewStaffErasure, STAFF_SUBJECT, staffAccountOf } from '../../privacy/staff-person.js';
import { findPersonRows } from '../../privacy/erase-rows.js';
import { erasedNameOf, findPerson, searchAddress } from '../../privacy/sources.js';
import { normaliseAddress } from '../../public-api/claim-code.js';
import { PERMISSIONS } from '../../rbac/permissions.js';
import { maskPhone } from '../../sms/consent/redact.js';
import { storedDefaultCountry } from '../../sms/country.js';
import { textSubject } from '../../sms/consent/service.js';
import type { TextErasure } from '../../sms/erasure.js';
import {
  askedBody,
  countingBody,
  countingReply,
  eraseBody,
  erasePreviewReply,
  eraseReply,
  keepingBody,
  keepingReply,
  postalAddressBody,
  postalAddressReply,
  privacyExportBody,
  privacyExportCreateReply,
  privacyExportListReply,
  privacyExportParams,
  privacyExportReply,
  privacyFindReply,
  privacyNoticeBody,
  privacyNoticeReply,
  publicNoticeReply,
  staffEraseBody,
  staffErasePreviewReply,
  staffEraseReply,
  staffFindQuery,
  staffFindReply,
  staffPersonBody,
  reachReply,
  websiteRemoveBody,
  appNamesReply,
  embedsReply,
  websiteKeyBody,
  websitesAddBody,
  websitesReply,
  whatStaysReply,
} from './schema.js';
import { tagRoutes } from '../../security/route-audience.js';
import { registerMaybeRemoved } from './maybe-removed.js';

export interface PrivacyRoutesDeps {
  meta: MetaDb;
  manager: Pick<ConnectionManager, 'data'>;
  consent: ConsentService;
  storage: FileStore;
  secret: string;
  enqueue: (input: EnqueueJobInput) => Promise<{ id: string }>;
  /** Looks at once for texts of removed people the list had no room for. */
  textsLeftLookOn?: (() => void) | undefined;
  /** An erased person's rows told to the public door's address watch: their sessions end, their sign-in links are taken back. */
  signIns?: ((event: RecordWriteEvent) => Promise<void>) | undefined;
  /** What the reach card's answer reads (the forms door's own facts). */
  reach: FormsReachFacts;
  /** The strangers' file store's remover: an erasure takes their form answers' files from it. */
  answerFiles?: AnswerFilesRemover | undefined;
  /** Makes the chat store forget an erased conversation (`chat/store.ts`). */
  chatForget?: ChatForget | undefined;
  /** What is installed: a person's reviews keep their words and lose their name (`reviews/erase.ts`). */
  reviewInstalls?: (() => Promise<AddOnInstalls>) | undefined;
  /** The calendar sync, told of what an erasure wrote. */
  calendars?: EraseDeps['calendars'];
  deskLinks?: EraseDeps['deskLinks'];
  statusLinks?: EraseDeps['statusLinks'];
  pins?: EraseDeps['pins'];
  desk?: EraseDeps['desk'];
  /** A desk's notes a download may hold back (`desk/export.ts`). */
  deskExport?: Pick<DeskExport, 'notTheirs'>;
  /** A phone number's text records, for an erasure (`sms/erasure.ts`). */
  texts?: TextErasure | undefined;
  /** The mail they sent in, for an erasure (`email/inbound/erasure.ts`). */
  mailIn?: EraseDeps['mailIn'];
  /** A person's memberships: a live one cancelled at its period's end, its member row kept until then. */
  memberships?: EraseDeps['memberships'];
  /** What is kept apart about a person: counted for the preview, gone with them. */
  special?: EraseDeps['special'];
  /** Whether a mailbox or mail service is connected, so the keeping table shows received mail before any arrives. */
  mailConnected?: (() => Promise<boolean>) | undefined;
  /** The view counter of this process: told a new level at once (`views/counter.ts`). */
  counting?: { setTracking: (tracking: AnalyticsTracking) => void; refresh?: () => Promise<unknown> } | undefined;
}

/** The most people one answer names, and the most whose data it counts: past them, whoever asks looks by something closer. */
const PEOPLE_MAX = 100;
const HOLDS_MAX = 25;

/** One plain e-mail address, as the DPO contact setting takes it. */
const DPO_ADDRESS = /^[^\s@,;:<>"()[\]\\]+@[^\s@,;:<>"()[\]\\]+\.[^\s@,;:<>"()[\]\\]+$/;

/** The signed-in person asking: never an API key. */
function personOf(request: FastifyRequest): string {
  if (request.apiKeyPrincipal != null) throw new ForbiddenError('A person’s data is asked for by a signed-in person, never with an API key.', 'FORBIDDEN', { reason: 'api-key' });
  const id = (request as unknown as { user?: { id?: string } }).user?.id;
  if (id === undefined) throw new UnauthorizedError();
  return id;
}

/** A text field as kept: trimmed, and null when empty. */
function blankAsNull(value: string | null): string | null {
  return value === null || value.trim() === '' ? null : value.trim();
}

function exportView(row: PrivacyExport) {
  return { id: row.id, status: row.status, counts: row.counts, createdAt: row.createdAt, completedAt: row.completedAt, expiresAt: row.expiresAt };
}

export function privacyRoutes(deps: PrivacyRoutesDeps): FastifyPluginAsyncZod {
  const { meta, secret } = deps;
  const settings = settingsRepo(meta);
  const exports = privacyExportsRepo(meta);
  const eraseDeps = { meta, manager: deps.manager, consent: deps.consent, storage: deps.storage, secret, signIns: deps.signIns, answerFiles: deps.answerFiles, chatForget: deps.chatForget, reviewInstalls: deps.reviewInstalls, calendars: deps.calendars, deskLinks: deps.deskLinks, statusLinks: deps.statusLinks, pins: deps.pins, desk: deps.desk, texts: deps.texts, mailIn: deps.mailIn, memberships: deps.memberships, special: deps.special };

  /** Locked keys refused rather than read as "nothing found" (or, for an erasure, half done). */
  async function unlocked<T>(work: () => Promise<T>): Promise<T> {
    try {
      return await work();
    } catch (error) {
      if (error instanceof AddressKeysLockedError) throw new AppError(503, 'ADDRESS_KEYS_LOCKED', error.message);
      throw error;
    }
  }

  const eraseView = ({ counts, left, filesFailed, done, kept, since }: EraseResult) => ({ counts, left, filesFailed, done, kept, since });

  /** What an erasure did, as its audit entry says it: numbers, kinds and reasons, never whose. */
  const eraseEntry = ({ address, people, counts, left, filesFailed, done, told, kept, since }: EraseResult) => ({
    address,
    ...(people.length > 1 ? { people } : {}),
    counts,
    left: left.length,
    filesFailed,
    ...(done ? {} : { done: false }),
    // A person a source found leaves only the days they were told on ("told on {date}"), beside the hash.
    ...(told.length === 0 ? {} : { told }),
    ...(kept.length === 0 ? {} : { kept: kept.map(({ kind, reason, count, table, source }) => ({ kind, reason, count, ...(table === undefined ? {} : { table }), ...(source === undefined ? {} : { source }) })) }),
    ...(since.length === 0 ? {} : { since: since.length }),
  });

  /** Somebody asked for: the address or the number, and everybody it may mean as far as the asker reaches. */
  interface Asked {
    scope: PrivacyScope;
    /** As the page shows it: the address, or the number masked. */
    shown: string;
    by: 'address' | 'phone';
    /** What the keyed hash and an erasure's plan know it by: the address, or `tel:` and the number. */
    subject: string;
    /** Whether what was typed again is the same. */
    isIt: (typed: string) => boolean;
    list: PeopleList;
    /** Who it is when nobody on the list is meant: the address or the number alone. */
    nobody: Person;
    looked: string[];
  }

  async function askedFor(request: FastifyRequest, body: { address?: string | undefined; phone?: string | undefined }): Promise<Asked> {
    const scope = await privacyScopeOf(meta, personOf(request));
    if (scope === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { permission: PERMISSIONS.privacyPeople });
    if ((body.address === undefined) === (body.phone === undefined)) throw new ValidationFailedError('Ask by an address or by a phone number.', { field: 'address' });
    if (body.address !== undefined) {
      const address = searchAddress(body.address);
      await refuseStaffAddress(meta, scope, address);
      return { scope, shown: address, by: 'address', subject: address, isIt: (typed) => normaliseAddress(typed) === address, list: await unlocked(() => peopleAt(deps, address, scope.apps)), nobody: { address, rows: [], except: [] }, looked: [] };
    }
    const country = deps.texts === undefined ? await storedDefaultCountry(meta)() : await unlocked(() => deps.texts!.country());
    const number = searchedNumber(body.phone!, country);
    if (number === null) throw new ValidationFailedError('That is not a phone number that can be read.', { field: 'phone' });
    const { e164, digits } = number;
    const phone = e164 === null ? {} : { phone: { e164, country } };
    return {
      scope,
      shown: e164 === null ? digits : maskPhone(e164),
      by: 'phone',
      subject: e164 === null ? `tel:${digits}` : textSubject(e164),
      isIt: (typed) => {
        const again = searchedNumber(typed, country);
        return again !== null && again.e164 === e164 && again.digits === digits;
      },
      list: await unlocked(() => peopleWith(deps, number, scope.apps)),
      nobody: { address: '', rows: [], except: [], ...phone },
      looked: [...(e164 === null ? [] : [e164]), digits],
    };
  }

  /** Who was ticked, or the only one there is. A staff account's address behind one of them is refused as the address itself is. */
  async function pickedFor(asked: Asked, ids: readonly string[] | undefined): Promise<Picked[]> {
    const picked = pickedOf(asked.list, ids, asked.nobody);
    for (const { person } of picked) for (const address of [person.address, person.known ?? '']) if (address !== '' && address !== asked.subject) await refuseStaffAddress(meta, asked.scope, address);
    return picked;
  }

  /** What is typed again: the name of the one ticked among several, else what was searched by. */
  const confirmedBy = (asked: Asked, picked: readonly Picked[], ticked: boolean): 'name' | 'address' | 'phone' => (ticked && picked.length === 1 && asked.list.people.length > 1 && picked[0]!.name !== null ? 'name' : asked.by);

  /** How many rows with nobody's name go along although nobody ticked them: whoever sends an address alone is told. */
  const namelessOf = (picked: readonly Picked[]): number => picked.reduce((count, one) => count + (one.nameless ?? 0), 0);

  /** The entry of the audit log a request about them leaves: the keyed hash of what was typed. */
  const saidHash = async (asked: Asked): Promise<Record<string, unknown>> => ({ [asked.by]: await hashOf(asked.subject) });

  /** The rows of read-logged tables opened to name them, written down before the answer: a log that cannot be written answers 503, and names nobody. */
  const logNamed = async (request: FastifyRequest, asked: Asked, more: PeopleList['logged'] = []): Promise<void> => {
    const seen = new Set<string>();
    const rows = [...asked.list.logged, ...more].filter((row) => !seen.has(JSON.stringify([row.connectionId, row.tableRef, row.rowKey])) && seen.add(JSON.stringify([row.connectionId, row.tableRef, row.rowKey])) !== undefined);
    await logOpens(meta, request, rows.map((row) => ({ ...row, door: 'privacy' as const })));
  };

  async function hashOf(address: string) {
    try {
      return await personHash(meta, secret, address);
    } catch (error) {
      if (error instanceof AddressKeysLockedError) throw new AppError(503, 'ADDRESS_KEYS_LOCKED', error.message);
      throw error;
    }
  }

  async function noticeReply() {
    const notice = await privacyNoticeOf(meta);
    const dpo = await settings.get('privacy.dpoContact');
    return {
      data: {
        ...notice,
        ready: notice.businessName !== null && notice.noticeUrl !== null,
        shownName: await businessName(meta),
        dpoContact: typeof dpo === 'string' && dpo.trim() !== '' ? dpo.trim() : null,
        peopleFound: await peopleFoundNotice({ meta, manager: deps.manager }),
      },
    };
  }

  /** The list as the page shows it: each website with the name of who listed it. */
  async function websitesView(websites: readonly ListedWebsite[]) {
    const users = usersRepo(meta);
    const names = new Map<string, string | null>();
    for (const site of websites) {
      for (const by of [site.addedBy, site.identityKey?.addedBy ?? null]) {
        if (by !== null && !names.has(by)) names.set(by, (await users.findById(by))?.name ?? null);
      }
    }
    const who = (id: string | null) => {
      const name = id === null ? null : (names.get(id) ?? null);
      return id === null || name === null ? null : { id, name };
    };
    return {
      data: {
        websites: websites.map((site) => {
          const key = site.identityKey ?? null;
          return {
            origin: site.origin,
            addedBy: who(site.addedBy),
            addedAt: site.addedAt,
            identityKey: key === null ? null : { fingerprint: keyFingerprint(key.spki), addedBy: who(key.addedBy), addedAt: key.addedAt },
          };
        }),
        max: WEBSITES_MAX,
      },
    };
  }

  /** One of this person's own downloads, or 404 (somebody else's reads as none at all). */
  async function ownExport(request: FastifyRequest, id: string): Promise<PrivacyExport> {
    const userId = personOf(request);
    const row = await exports.findById(id);
    if (row === null || row.requestedBy !== userId) throw new NotFoundError('No such download.');
    return row;
  }

  return async (app) => {
    // For the instance's own people, not the public: kept while the public pages are hidden (`security/route-audience.ts`).
    tagRoutes(app, 'staff');
    const privacy = app.rbac.require(PERMISSIONS.privacyManage);
    /*
     * A PERSON'S DATA: find, download, erase. `privacy.people` opens these and
     * nothing else of the page (never the notice, never the websites); an
     * app's role may carry it (`privacy:@:people`), so a shop's owner answers
     * a customer's request. `privacy.manage` opens them too.
     */
    async function people(request: FastifyRequest, reply: FastifyReply): Promise<void> {
      if (typeof request.can === 'function' && (await request.can(PERMISSIONS.privacyPeople))) return;
      await privacy(request, reply);
    }
    const actingUserId = (request: FastifyRequest) => (request.apiKeyPrincipal == null ? ((request as unknown as { user?: { id?: string } }).user?.id ?? null) : null);

    // ── the privacy notice ──────────────────────────────────────────────────
    app.get('/privacy/notice', { preHandler: privacy, schema: { response: { 200: privacyNoticeReply } } }, async () => noticeReply());

    app.put(
      '/privacy/notice',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: privacyNoticeBody, response: { 200: privacyNoticeReply } } },
      async (request) => {
        const businessName = blankAsNull(request.body.businessName);
        const noticeUrl = blankAsNull(request.body.noticeUrl);
        if (noticeUrl !== null && !isHttpsPageUrl(noticeUrl)) throw new ValidationFailedError('Use an https:// address for the privacy notice, such as https://www.example.com/privacy.', { field: 'noticeUrl' });
        const dpoContact = request.body.dpoContact === undefined ? undefined : blankAsNull(request.body.dpoContact);
        if (dpoContact !== undefined && dpoContact !== null && !DPO_ADDRESS.test(dpoContact)) throw new ValidationFailedError('Use one plain e-mail address, such as privacy@example.com.', { field: 'dpoContact' });
        const before = await privacyNoticeOf(meta);
        const dpoBefore = await settings.get('privacy.dpoContact');
        const at = app.rbac.now();
        if (before.businessName !== businessName) await settings.set('privacy.businessName', businessName, { updatedBy: actingUserId(request), at });
        if (before.noticeUrl !== noticeUrl) await settings.set('privacy.noticeUrl', noticeUrl, { updatedBy: actingUserId(request), at });
        if (dpoContact !== undefined && dpoBefore !== dpoContact) await settings.set('privacy.dpoContact', dpoContact, { updatedBy: actingUserId(request), at });
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'privacy.notice.update',
          changes: { before: { ...before, ...(dpoContact === undefined ? {} : { dpoContact: dpoBefore }) }, after: { businessName, noticeUrl, ...(dpoContact === undefined ? {} : { dpoContact }) } },
        });
        return noticeReply();
      },
    );

    // What a page a stranger sees links to: no sign-in, as the sign-in page's branding is read.
    app.get('/privacy/notice/public', { schema: { response: { 200: publicNoticeReply } }, config: { audience: 'public' } }, async () => {
      const notice = await privacyNoticeOf(meta);
      return { data: { businessName: await businessName(meta), noticeUrl: notice.noticeUrl } };
    });

    // ── "Can visitors reach your public pages?" ─────────────────────────────
    // The forms door's own answer for this request, so the card never says reachable while the door refuses.
    app.get('/privacy/reach', { preHandler: privacy, schema: { response: { 200: reachReply } } }, async (request) => {
      const answer = await formsReach(meta, deps.reach, request);
      return { data: { state: answer.state, origin: answer.origin, checkedAt: app.rbac.now(), proxyUnchecked: proxyUncheckedOf(deps.reach, request) } };
    });

    // ── "Your websites" ─────────────────────────────────────────────────────
    app.get('/privacy/websites', { preHandler: privacy, schema: { response: { 200: websitesReply } } }, async () => websitesView(await readWebsites(meta)));

    // What the snippet maker may offer: the apps with screens for a website, and each screen's choices.
    app.get('/privacy/embeds', { preHandler: privacy, schema: { response: { 200: embedsReply } } }, async () => ({ data: { apps: await embeddableApps({ meta, manager: deps.manager }) } }));

    // The answers about a person name a list's app by its key: what each is called.
    app.get('/privacy/app-names', { preHandler: privacy, schema: { response: { 200: appNamesReply } } }, async () => ({ data: { names: await packageNames(meta) } }));

    app.post(
      '/privacy/websites',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: websitesAddBody, response: { 200: websitesReply } } },
      async (request) => {
        const userId = personOf(request);
        // Where the operator decides the addresses, only its listed domains (`trial/operator-hosts.ts`).
        refuseUnlistedWebsites(app, request.body.lines);
        const result = await addWebsites(meta, request.body.lines, { userId, at: app.rbac.now() });
        if (!result.ok) {
          // Each line's code, in order; nothing was added. The page words them.
          throw new ValidationFailedError('Some lines are not websites that can be listed.', {
            lines: result.lines.map((line) => ({ line: line.line, code: line.code, origin: line.origin })),
            tooMany: result.tooMany,
            max: WEBSITES_MAX,
          });
        }
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.websites.add', changes: { after: { origins: result.added } } });
        return websitesView(result.websites);
      },
    );

    app.post(
      '/privacy/websites/remove',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: websiteRemoveBody, response: { 200: websitesReply } } },
      async (request) => {
        const userId = personOf(request);
        const result = await removeWebsite(meta, request.body.origin, { userId, at: app.rbac.now() });
        if (!result.removed) throw new NotFoundError('That website is not on the list.');
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.websites.remove', changes: { before: { origin: result.origin } } });
        return websitesView(result.websites);
      },
    );

    // A website's signed-in visitors' key: set, replaced or removed. Audited by its fingerprint, never the key.
    app.post(
      '/privacy/websites/identity-key',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: websiteKeyBody, response: { 200: websitesReply } } },
      async (request) => {
        const userId = personOf(request);
        const spki = request.body.key === null ? null : readPastedKey(request.body.key);
        if (request.body.key !== null && spki === null) {
          throw new ValidationFailedError('That is not an Ed25519 public key.', { key: 'not-ed25519' });
        }
        const result = await setWebsiteKey(meta, request.body.origin, spki, { userId, at: app.rbac.now() });
        if (!result.listed) throw new NotFoundError('That website is not on the list.');
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'privacy.website.identity-key',
          changes: {
            before: { origin: result.origin, fingerprint: result.before === null ? null : keyFingerprint(result.before.spki) },
            after: { origin: result.origin, fingerprint: spki === null ? null : keyFingerprint(spki) },
          },
        });
        return websitesView(result.websites);
      },
    );

    // ── the sender's postal address (the marketing mail settings) ───────────
    app.get('/privacy/postal-address', { preHandler: app.rbac.require(PERMISSIONS.settingsManage), schema: { response: { 200: postalAddressReply } } }, async () => ({
      data: { postalAddress: await senderPostalAddress(meta) },
    }));

    app.put(
      '/privacy/postal-address',
      { preHandler: app.rbac.require(PERMISSIONS.settingsManage), config: { audit: audited('rbac') }, schema: { body: postalAddressBody, response: { 200: postalAddressReply } } },
      async (request) => {
        const postalAddress = blankAsNull(request.body.postalAddress);
        const before = await senderPostalAddress(meta);
        if (before !== postalAddress) await settings.set('email.postalAddress', postalAddress, { updatedBy: actingUserId(request), at: app.rbac.now() });
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.postal-address.update', changes: { before: { postalAddress: before }, after: { postalAddress } } });
        return { data: { postalAddress } };
      },
    );

    // ── one person's data ───────────────────────────────────────────────────
    app.post(
      '/privacy/find',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-find' }, schema: { body: askedBody, response: { 200: privacyFindReply } } },
      async (request) => {
        const asked = await askedFor(request, request.body);
        const { list, scope } = asked;
        // The one person meant, where that is plain: with several, whoever asks ticks first.
        const meant = request.body.people !== undefined || onlyOne(list) !== null || list.people.every((one) => one.by === 'child') ? await pickedFor(asked, request.body.people) : [];
        const found = await Promise.all(meant.map(({ person }) => unlocked(() => findPerson(deps, person, scope.apps))));
        await logNamed(request, asked, found.flatMap((one) => one.loggedRows));
        const shown = list.people.slice(0, PEOPLE_MAX);
        const holds: Awaited<ReturnType<typeof hangsOn>>[] = [];
        for (const one of shown.slice(0, HOLDS_MAX)) holds.push(await unlocked(() => hangsOn(deps, one.person, scope.apps)));
        const sources = found.length === 1 ? [...found[0]!.sources, ...found[0]!.unsure] : [];
        await app.rbac.audit(request, { category: 'data', action: 'privacy.find', changes: { after: { ...(await saidHash(asked)), people: list.people.length, counts: countsOf(sources) } } });
        const open = await unlocked(() => openPlanFor({ meta, secret }, { address: asked.subject }, scope.apps));
        return {
          data: {
            address: asked.shown,
            found: list.people.length > 0 || sources.length > 0,
            // The name they are listed by, where the first row found gives none.
            person: found.length !== 1 || found[0]!.person === null ? null : { ...found[0]!.person, name: found[0]!.person.name ?? meant[0]!.name },
            sources: sources.map(({ rows: _rows, csvRows: _csv, ...view }) => view),
            people: shown.map(({ id, by, maybe, name, places, link, phoneEnds }, at) => ({ id, by, maybe, name, places, phoneEnds, ...(link === undefined ? {} : { link }), holds: holds[at] ?? null })),
            more: list.people.length - shown.length,
            looked: list.people.length === 0 ? asked.looked : [],
            unfinished: open !== null,
            stuck: open?.stuck === true,
          },
        };
      },
    );

    app.post(
      '/privacy/what-stays',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-find' }, schema: { body: askedBody, response: { 200: whatStaysReply } } },
      async (request) => {
        const asked = await askedFor(request, request.body);
        const picked = await pickedFor(asked, request.body.people);
        const items = await unlocked(() => whatStaysOf(eraseDeps, picked.map(({ person }) => person), asked.scope.apps));
        await app.rbac.audit(request, { category: 'data', action: 'privacy.what-stays', changes: { after: { ...(await saidHash(asked)), items: items.length } } });
        return { data: { items } };
      },
    );

    const keepingNow = async () => ({
      data: { rows: [...(await keepingRows((key) => settings.get(key))), ...(await shippingLabelsKeeping(meta)), ...(await receivedMailKeeping(meta, deps.mailConnected ?? (async () => false))), ...(await formAnswersKeeping({ meta, manager: deps.manager })), ...(await chatTranscriptsKeeping({ meta, manager: deps.manager })), ...(await foundPeopleKeeping({ meta, manager: deps.manager }))] },
    });

    app.get('/privacy/keeping', { preHandler: privacy, schema: { response: { 200: keepingReply } } }, async () => keepingNow());

    // The rows a person may change (a setting behind them): each to one of its offered months, all or none.
    app.put(
      '/privacy/keeping',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: keepingBody, response: { 200: keepingReply } } },
      async (request) => {
        const changes: { setting: SettingKey; months: number; key: string }[] = [];
        for (const row of request.body.rows) {
          const def = KEEPING_ROWS.find((one) => one.key === row.key);
          if (def === undefined || def.fixed || def.setting === undefined) throw new ValidationFailedError('That row cannot be changed here.', { field: 'rows', key: row.key });
          if (!(def.options ?? []).includes(row.months)) throw new ValidationFailedError('Pick one of the offered months.', { field: 'rows', key: row.key });
          changes.push({ setting: def.setting, months: row.months, key: row.key });
        }
        const at = app.rbac.now();
        const before: Record<string, unknown> = {};
        for (const change of changes) before[change.key] = await settings.get(change.setting);
        // Both rows are the keeping of a measure: written through the one writer of what is counted (`views/tracking.ts`).
        const months = (setting: SettingKey): TrackingMonths | undefined => changes.find((change) => change.setting === setting)?.months as TrackingMonths | undefined;
        const written = await changeKeeping(meta, { views: months('privacy.viewCountsMonths'), perVisitor: months('privacy.visitsMonths') }, { by: actingUserId(request), at });
        deps.counting?.setTracking(written.after);
        // Read again: another save may have gone in between, and the newest is the one that counts.
        await deps.counting?.refresh?.().catch(() => undefined);
        await app.rbac.audit(request, { category: 'settings', action: 'privacy.keeping.update', changes: { before, after: Object.fromEntries(changes.map((change) => [change.key, change.months])) } });
        return keepingNow();
      },
    );

    // ── "Visitor counting" ──────────────────────────────────────────────────
    async function countingNow(deleted?: { visitors: number; visits: number } | null) {
      const state = await countingState(meta);
      const defaults = Object.fromEntries(await Promise.all(BANNER_LOCALES.map(async (language) => [language, await defaultBannerWords(meta, language)] as const)));
      return { data: { ...state, defaults, ...(deleted === undefined ? {} : { deleted }) } };
    }

    app.get('/privacy/counting', { preHandler: privacy, schema: { response: { 200: countingReply } } }, async () => countingNow());

    app.put(
      '/privacy/counting',
      { preHandler: privacy, config: { audit: audited('rbac') }, schema: { body: countingBody, response: { 200: countingReply } } },
      async (request) => {
        let change: Awaited<ReturnType<typeof changeCounting>>;
        try {
          change = await changeCounting(meta, { level: request.body.level, banner: request.body.banner }, { by: actingUserId(request), at: app.rbac.now() });
        } catch (error) {
          if (error instanceof PerVisitorNeedsNotice) throw new AppError(409, 'PER_VISITOR_NEEDS_NOTICE', error.message, { field: 'level' });
          throw error;
        }
        deps.counting?.setTracking(await settingsRepo(meta).get('analytics.tracking'));
        // Read again: another save may have gone in between, and the newest is the one that counts.
        await deps.counting?.refresh?.().catch(() => undefined);
        // One entry: the levels, whether the words changed, and what going down deleted (counts, never an id).
        await app.rbac.audit(request, {
          category: 'settings',
          action: 'privacy.counting.update',
          changes: {
            before: { level: change.before },
            after: { level: change.after, bannerChanged: request.body.banner !== undefined, ...(change.deleted === null ? {} : { deleted: change.deleted }) },
          },
        });
        return countingNow(change.deleted);
      },
    );

    // ── "Download everything" ───────────────────────────────────────────────
    app.post(
      '/privacy/exports',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-export' }, schema: { body: privacyExportBody, response: { 202: privacyExportCreateReply } } },
      async (request, reply) => {
        const userId = personOf(request);
        const asked = await askedFor(request, request.body);
        const { scope } = asked;
        const picked = await pickedFor(asked, request.body.people);
        // A file is handed to somebody: never one of two people.
        if (picked.length > 1) throw new ValidationFailedError('One person to a file: ask for each of them.', { reason: 'one-person-a-file' });
        const { person } = picked[0]!;
        // Notes held back after a person read them: each must be a note on one of their tickets, on a desk in scope.
        const withhold = request.body.withhold ?? [];
        if (withhold.length > 0) {
          const rows = await unlocked(async () => foundRowsOf(await findPersonRows({ meta, manager: deps.manager, erasedName: await erasedNameOf(meta), now: () => app.rbac.now() }, person, scope.apps)));
          const strangers = deps.deskExport === undefined ? withhold : await deps.deskExport.notTheirs({ address: person.address, byAddress: person.address !== '', apps: scope.apps, rows }, withhold);
          if (strangers.length > 0) throw new ValidationFailedError('Only notes on this person\'s own requests can be held back.', { reason: 'DESK_WITHHOLD_NOT_THEIRS', count: strangers.length });
        }
        // Kept under what they are known by, so an erasure of theirs finds and deletes it.
        const subject = subjectOf(person) === '' ? asked.subject : subjectOf(person);
        const hash = await hashOf(subject);
        const row = await exports.create({ requestedBy: userId, address: hash }, app.rbac.now());
        const job = await deps.enqueue({ kind: PRIVACY_EXPORT_KIND, payload: { exportId: row.id, userId, address: sealAddress(secret, subject), person: sealPerson(secret, person), ...(withhold.length === 0 ? {} : { withhold }) }, maxAttempts: 1 });
        await app.rbac.audit(request, { category: 'export', action: 'privacy.export.request', changes: { after: { exportId: row.id, address: hash, ...(withhold.length === 0 ? {} : { withheld: withhold.length }) } } });
        return reply.status(202).send({ data: { ...exportView(row), jobId: job.id, namelessRows: namelessOf(picked) } });
      },
    );

    app.get('/privacy/exports', { preHandler: people, schema: { response: { 200: privacyExportListReply } } }, async (request) => ({
      data: (await exports.listFor(personOf(request))).map(exportView),
    }));

    app.get('/privacy/exports/:id', { preHandler: people, schema: { params: privacyExportParams, response: { 200: privacyExportReply } } }, async (request) => ({
      data: exportView(await ownExport(request, request.params.id)),
    }));

    app.get(
      '/privacy/exports/:id/download',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-export' }, schema: { params: privacyExportParams } },
      async (request, reply) => {
        const row = await ownExport(request, request.params.id);
        if (row.status === 'expired' || (row.expiresAt !== null && row.expiresAt < app.rbac.now())) throw new AppError(410, 'EXPORT_EXPIRED', 'This download has expired: ask for a new one.');
        if (row.status !== 'ready' || row.fileId === null) throw new ConflictError(`The download is ${row.status}.`, 'CONFLICT', { status: row.status });
        const file = await filesRepo(meta).findById(row.fileId);
        if (file === null || file.deletedAt !== null) throw new NotFoundError('The download is no longer stored.');
        // A file that holds read-logged rows (marked when it was made): each download is an open of them.
        const marked = await privacyExportMark(meta, row.id);
        if (marked !== null) await logOpens(meta, request, [{ connectionId: marked.connectionId, tableRef: PRIVACY_EXPORT_REF, rowKey: row.id, subjectKey: null, door: 'privacy' }]);
        await app.rbac.audit(request, { category: 'export', action: 'privacy.export.download', changes: { after: { exportId: row.id, address: row.address, counts: row.counts } } });
        const stream = await deps.storage.read(file);
        return reply
          .header('content-type', 'application/zip')
          .header('content-length', String(file.sizeBytes))
          .header('content-disposition', `attachment; filename="${file.filename.replaceAll(/["\\\r\n]/g, '_')}"`)
          .header('cache-control', 'no-store')
          .send(stream);
      },
    );

    // ── erasing ─────────────────────────────────────────────────────────────
    app.post(
      '/privacy/erase/preview',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-find' }, schema: { body: askedBody, response: { 200: erasePreviewReply } } },
      async (request) => {
        const userId = personOf(request);
        const asked = await askedFor(request, request.body);
        const picked = await pickedFor(asked, request.body.people);
        await logNamed(request, asked);
        const preview = await unlocked(() => previewPeople(eraseDeps, picked, { apps: asked.scope.apps, by: userId }));
        await app.rbac.audit(request, {
          category: 'data',
          action: 'privacy.erase.preview',
          changes: { after: { ...(await saidHash(asked)), goes: Object.fromEntries(preview.goes.map((item) => [item.table ?? item.kind, item.count])) } },
        });
        return { data: { ...preview, address: asked.shown, names: namesOf(asked.list, picked), confirm: confirmedBy(asked, picked, request.body.people !== undefined), namelessRows: namelessOf(picked) } };
      },
    );

    app.post(
      '/privacy/erase',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-erase' }, schema: { body: eraseBody, response: { 200: eraseReply } } },
      async (request) => {
        const userId = personOf(request);
        const asked = await askedFor(request, request.body);
        const { scope } = asked;
        const mismatch = (what: string) => new ConflictError(`Type the ${what} again to confirm the erasure.`, 'CONFLICT', { reason: 'confirm-mismatch' });
        let result: EraseResult | null;
        let namelessRows = 0;
        if (request.body.finish === true) {
          // The one that was cut short, by the list it wrote down, and nobody else.
          if (!asked.isIt(request.body.confirm)) throw mismatch(asked.by === 'address' ? 'address' : 'number');
          result = await unlocked(() => finishErasure(eraseDeps, { address: asked.subject }, scope.apps));
          if (result === null) throw new NotFoundError('No erasure of this address was cut short.');
        } else {
          const picked = await pickedFor(asked, request.body.people);
          // Typed again, as the dialog asks: any case, spaces around it or not. The refusal never repeats it.
          const by = confirmedBy(asked, picked, request.body.people !== undefined);
          if (by === 'name' ? sameName(request.body.confirm) !== sameName(picked[0]!.name) : !asked.isIt(request.body.confirm)) throw mismatch(by === 'phone' ? 'number' : by);
          namelessRows = namelessOf(picked);
          result = await unlocked(() => erasePeople(eraseDeps, picked, { apps: scope.apps, by: userId, asked: { address: asked.subject } }));
        }
        await app.rbac.audit(request, { category: 'data', action: 'privacy.erase', changes: { after: { ...eraseEntry(result), ...(namelessRows === 0 ? {} : { namelessRows }) } } });
        return { data: { ...eraseView(result), namelessRows } };
      },
    );

    // ── texts that may be left from people removed earlier ──────────────────
    registerMaybeRemoved(app, { meta, manager: deps.manager, letGo: { storage: deps.storage, calendars: deps.calendars, changed: (connectionId, table) => invalidateWidgetData(app, connectionId, table) }, enqueue: deps.enqueue, lookOn: deps.textsLeftLookOn, people, personOf });

    // ── erasing a person who has a staff account ────────────────────────────
    // By the account, never a made-up address, and only for whoever manages privacy for the whole server:
    // a holder of `privacy.people` alone meets the staff-address refusal. Its audit entries keep the account's id alone.
    const manageScope = async (request: FastifyRequest): Promise<string> => {
      const userId = personOf(request);
      const scope = await privacyScopeOf(meta, userId);
      if (scope === null) throw new ForbiddenError('You do not have the required permission.', 'FORBIDDEN', { permission: PERMISSIONS.privacyPeople });
      if (!scope.manage) throw new AppError(403, 'STAFF_ADDRESS', STAFF_ADDRESS_REFUSAL);
      return userId;
    };

    app.get(
      '/privacy/staff',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-find' }, schema: { querystring: staffFindQuery, response: { 200: staffFindReply } } },
      async (request) => {
        await manageScope(request);
        const found = (await usersRepo(meta).list({ q: request.query.q })).slice(0, 25);
        await app.rbac.audit(request, { category: 'data', action: 'privacy.staff.find', changes: { after: { found: found.length } } });
        return {
          data: found.map((user) => {
            const signInName = signInNameOf(user.email);
            const erased = isErasedAccount(user);
            return { id: user.id, name: user.name, signInName, email: signInName === null && !erased ? user.email : null, status: user.status, erased };
          }),
        };
      },
    );

    app.post(
      '/privacy/staff/erase/preview',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-find' }, schema: { body: staffPersonBody, response: { 200: staffErasePreviewReply } } },
      async (request) => {
        const by = await manageScope(request);
        const preview = await unlocked(() => previewStaffErasure(eraseDeps, request.body.userId, by));
        await app.rbac.audit(request, {
          category: 'data',
          action: 'privacy.erase.preview',
          changes: { after: { userId: request.body.userId, goes: Object.fromEntries(preview.goes.map((item) => [item.table ?? item.kind, item.count])) } },
        });
        return { data: preview };
      },
    );

    app.post(
      '/privacy/staff/erase',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-erase' }, schema: { body: staffEraseBody, response: { 200: staffEraseReply } } },
      async (request) => {
        const by = await manageScope(request);
        const user = await staffAccountOf(meta, request.body.userId);
        // Typed again, as the dialog asks: their sign-in name or their address, never the name shown. The refusal never repeats it.
        const typed = request.body.confirm.trim().toLowerCase();
        if (typed !== user.email.toLowerCase() && typed !== signInNameOf(user.email)) {
          throw new ConflictError('Type their sign-in name or address again to confirm the erasure.', 'CONFLICT', { reason: 'confirm-mismatch' });
        }
        const result = await unlocked(() => eraseStaffPerson(eraseDeps, user.id, by));
        await app.rbac.audit(request, {
          category: 'data',
          action: 'privacy.erase',
          // The account's id stays, under its pseudonym: never the name, the address or the sign-in name.
          changes: { after: { userId: user.id, pseudonym: result.pseudonym, counts: result.counts, left: result.left.length, filesFailed: result.filesFailed } },
        });
        return { data: { counts: result.counts, left: result.left, filesFailed: result.filesFailed, pseudonym: result.pseudonym } };
      },
    );

    app.post(
      '/privacy/staff/exports',
      { preHandler: people, config: { audit: audited('rbac'), rateLimitBucket: 'privacy-export' }, schema: { body: staffPersonBody, response: { 202: privacyExportCreateReply } } },
      async (request, reply) => {
        const by = await manageScope(request);
        const user = await staffAccountOf(meta, request.body.userId);
        // Kept under the account, so an erasure finds and deletes it: the job's payload carries it sealed, as an address is.
        const subject = `${STAFF_SUBJECT}${user.id}`;
        const hash = await hashOf(subject);
        const row = await exports.create({ requestedBy: by, address: hash }, app.rbac.now());
        const job = await deps.enqueue({ kind: PRIVACY_EXPORT_KIND, payload: { exportId: row.id, userId: by, address: sealAddress(secret, subject), user: user.id }, maxAttempts: 1 });
        await app.rbac.audit(request, { category: 'export', action: 'privacy.export.request', changes: { after: { exportId: row.id, userId: user.id } } });
        return reply.status(202).send({ data: { ...exportView(row), jobId: job.id, namelessRows: 0 } });
      },
    );
  };
}
