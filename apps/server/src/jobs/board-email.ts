// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The board email: a scheduled report of `kind: 'board'`
 * mails a board's number cards to staff.
 *
 * EACH RECIPIENT, AS THEY MAY READ IT. Recipients are staff user ids, looked
 * up again at every run: one removed, suspended, or no longer allowed to open
 * the board is skipped, and the person who set the email up is told. Each
 * card is read under the recipient's OWN grants (`widget-data/read-as.ts`:
 * their tables, their columns, their rows); a card they may not read is left
 * out and named, in one line, in their language. Nothing one recipient may
 * read reaches another.
 *
 * BOUNDED. At most {@link BOARD_EMAIL_RECIPIENTS_MAX} recipients and
 * {@link BOARD_EMAIL_READS_MAX} reads (recipients × cards) a run; refused when
 * saved, and failed (with the existing failure notice) if a board grew past it.
 *
 * Which cards: the board's `table-query` cards that say one number (`single-
 * metric`, `metric+delta`), or the ones `board_options.figures` names, in the
 * board's order.
 *
 * WHICH PERIOD. A card that follows the board's period control is read over
 * the email's own span (`board_options.period`: the 7 or 30 days before the
 * day it is sent, or the month before; the 7 days when unset), on its
 * database's clock, and held against the span before it, as the board holds
 * it. A card with a window of its own keeps it, as it does on the board.
 */
import {
  BOARD_EMAIL_PERIOD_DEFAULT,
  BOARD_EMAIL_RECIPIENTS_MAX,
  connectionTenantConfig,
  pagesRepo,
  settingsRepo,
  usersRepo,
  type BoardEmailPeriod,
  type MetaDb,
  type Page,
  type ReportBoardOptions,
  type ReportSchedule,
  type ScheduledReport,
} from '@adminium/meta';
import { queryDescriptorSchema, type QueryDescriptor } from '@adminium/engine/config';

import type { ConnectionManager } from '../connections/manager.js';
import { BOARD_EMAIL_TEMPLATE_KEY, enqueueEmail, type EmailLogger } from '../email/send.js';
import { venueClock } from '../crud/venue-time.js';
import { AppError } from '../errors.js';
import { recipientLocale, translatorFor } from '../i18n/server-i18n.js';
import { businessZone } from '../notifications/notify.js';
import { permissionSetAllows, resolvePermissionSet } from '../rbac/resolver.js';
import { boardItemsOf } from '../widget-data/insights.js';
import { readDescriptorAs } from '../widget-data/read-as.js';

export { BOARD_EMAIL_RECIPIENTS_MAX };
/** The most card reads one run makes: recipients × cards. */
export const BOARD_EMAIL_READS_MAX = 200;
/** The send time a board email takes when none is given: 08:00 on Mondays, in the business's zone. */
export const BOARD_EMAIL_TIME = '08:00';

/** One number card of a board. */
export interface BoardEmailFigure {
  id: string;
  title: string;
  descriptor: QueryDescriptor;
}

/** The board's cards a board email carries, in the board's order. */
export function boardEmailFigures(envelope: unknown, options: ReportBoardOptions | null): BoardEmailFigure[] {
  const out: BoardEmailFigure[] = [];
  for (const item of boardItemsOf(envelope)) {
    if (typeof item.i !== 'string' || typeof item.config !== 'object' || item.config === null) continue;
    const config = item.config as { binding?: unknown; title?: unknown };
    const binding = queryDescriptorSchema.safeParse(config.binding);
    if (!binding.success || binding.data.kind !== 'table-query') continue;
    if (binding.data.shape !== 'single-metric' && binding.data.shape !== 'metric+delta') continue;
    if (options?.figures !== undefined && !options.figures.includes(item.i)) continue;
    const title = typeof config.title === 'string' && config.title.trim() !== '' ? config.title : binding.data.source.name;
    out.push({ id: item.i, title, descriptor: binding.data as QueryDescriptor });
  }
  return out;
}

/** The schedule a board email takes when it is given none. */
export async function defaultBoardSchedule(meta: MetaDb): Promise<ReportSchedule> {
  return { frequency: 'weekly', dayOfWeek: 1, time: BOARD_EMAIL_TIME, timezone: await businessZone(meta) };
}

/** Refused when a board email would read more than a run may. */
export class BoardEmailTooBigError extends AppError {
  override readonly name = 'BoardEmailTooBigError';
  constructor(recipients: number, figures: number) {
    super(
      422,
      'BOARD_EMAIL_TOO_BIG',
      `This board email would read ${String(recipients * figures)} figures a run (${String(recipients)} people × ${String(figures)} figures); at most ${String(BOARD_EMAIL_READS_MAX)}.`,
      { recipients, figures, max: BOARD_EMAIL_READS_MAX },
    );
  }
}

export function assertBoardEmailSize(recipients: number, figures: number): void {
  if (recipients > BOARD_EMAIL_RECIPIENTS_MAX || recipients * figures > BOARD_EMAIL_READS_MAX) throw new BoardEmailTooBigError(recipients, figures);
}

/** The first and last day an email's period covers (`YYYY-MM-DD`, both in) on a clock, sent at `at`. */
export function emailPeriodDays(period: BoardEmailPeriod, at: Date, zone: string): { from: string; to: string } {
  const today = Date.parse(`${venueClock(at, zone).day}T00:00:00Z`);
  const day = (ms: number) => new Date(ms).toISOString().slice(0, 10);
  if (period === 'month-before') {
    const first = new Date(today);
    const start = Date.UTC(first.getUTCFullYear(), first.getUTCMonth() - 1, 1);
    const end = Date.UTC(first.getUTCFullYear(), first.getUTCMonth(), 1) - 86_400_000;
    return { from: day(start), to: day(end) };
  }
  const n = period === '30-days-before' ? 30 : 7;
  return { from: day(today - n * 86_400_000), to: day(today - 86_400_000) };
}

/**
 * A card as the email reads it: one that follows the board's period control
 * (`window.param`) is given the email's span as that control's value, its
 * "compare with" left to the card (the span before, unless it says other); the
 * descriptor says `v: 2`, the version the span's words need. A card with a
 * window of its own is read as it is.
 */
export function figureOverPeriod(descriptor: QueryDescriptor, days: { from: string; to: string }): { descriptor: QueryDescriptor; params: Record<string, unknown> | undefined; follows: boolean } {
  const param = descriptor.window?.param;
  if (param === undefined) return { descriptor, params: undefined, follows: false };
  // A figure that follows the board's "compare with" is held against the same span before, as the mail says.
  const compare = descriptor.window?.compareParam;
  return {
    descriptor: { ...descriptor, v: Math.max(descriptor.v ?? 1, 2) } as QueryDescriptor,
    params: { [param]: `${days.from}..${days.to}`, ...(compare === undefined ? {} : { [compare]: 'prior' }) },
    follows: true,
  };
}

/** One card as one recipient reads it. */
export interface RecipientFigure {
  id: string;
  title: string;
  value: number | null;
  /** With a figure it is compared with: how far it moved; null otherwise. */
  deltaPct: number | null;
  /** It was read over the email's period (it follows the board's), not a window of its own. */
  follows: boolean;
}

/** What one recipient's email carries, or why they get none. */
export interface RecipientBoard {
  userId: string;
  name: string | null;
  email: string | null;
  /** `gone`: no such person, suspended, or a sample; `board`: may not open the board. Null: mailed. */
  skipped: 'gone' | 'board' | null;
  figures: RecipientFigure[];
  /** The cards they may not read (or that could not be read): named in one line. */
  leftOut: { id: string; title: string }[];
  /** The days the cards that follow the board's period were read over, when any was; null otherwise. */
  period: { from: string; to: string } | null;
}

/** The board as one recipient may read it now. */
export async function boardForRecipient(
  meta: MetaDb,
  manager: ConnectionManager,
  page: Page,
  figures: readonly BoardEmailFigure[],
  userId: string,
  at: Date,
  period: BoardEmailPeriod = BOARD_EMAIL_PERIOD_DEFAULT,
): Promise<RecipientBoard> {
  const user = await usersRepo(meta).findById(userId);
  if (user === null || user.status === 'suspended' || user.status === 'sample') return { userId, name: user?.name ?? null, email: user?.email ?? null, skipped: 'gone', figures: [], leftOut: [], period: null };
  const set = await resolvePermissionSet(meta, { kind: 'user', id: user.id, label: user.name });
  const mayOpen = permissionSetAllows(set, `page:${page.id}:view`) || permissionSetAllows(set, 'system:pages:manage');
  if (!mayOpen) return { userId, name: user.name, email: user.email, skipped: 'board', figures: [], leftOut: [], period: null };
  const shown: RecipientFigure[] = [];
  const leftOut: { id: string; title: string }[] = [];
  // The email's days on each database's own clock, as the board reads its figures.
  const daysOn = new Map<string, { from: string; to: string }>();
  let read: { from: string; to: string } | null = null;
  for (const figure of figures) {
    const connectionId = figure.descriptor.connectionId;
    let days = daysOn.get(connectionId);
    if (days === undefined) {
      days = emailPeriodDays(period, at, (await connectionTenantConfig(meta, connectionId))?.timezone ?? 'UTC');
      daysOn.set(connectionId, days);
    }
    const over = figureOverPeriod(figure.descriptor, days);
    try {
      const shaped = (await readDescriptorAs(meta, manager, { userId: user.id, connectionId, descriptor: over.descriptor, at, params: over.params })) as { value?: unknown; deltaPct?: unknown };
      const value = typeof shaped.value === 'number' && Number.isFinite(shaped.value) ? shaped.value : null;
      const deltaPct = typeof shaped.deltaPct === 'number' && Number.isFinite(shaped.deltaPct) ? shaped.deltaPct : null;
      shown.push({ id: figure.id, title: figure.title, value, deltaPct, follows: over.follows });
      if (over.follows) read ??= days;
    } catch {
      // Not theirs to read, or not readable now: named, never shown.
      leftOut.push({ id: figure.id, title: figure.title });
    }
  }
  return { userId, name: user.name, email: user.email, skipped: null, figures: shown, leftOut, period: read };
}

/** The email's days as one line, in the recipient's way of writing dates ("1–7 Dec 2026"). */
export function periodLine(days: { from: string; to: string }, locale: string): string {
  const tag = locale.replace('_', '-');
  const format = new Intl.DateTimeFormat(tag, { day: 'numeric', month: 'short', year: 'numeric', timeZone: 'UTC' });
  return format.formatRange(new Date(`${days.from}T00:00:00Z`), new Date(`${days.to}T00:00:00Z`));
}

/** One card's line, in the recipient's way of writing numbers. */
export function figureLine(figure: RecipientFigure, locale: string): string {
  const tag = locale.replace('_', '-');
  const value = figure.value === null ? '–' : new Intl.NumberFormat(tag, { maximumFractionDigits: 2 }).format(figure.value);
  const change = figure.deltaPct === null ? '' : ` (${figure.deltaPct < 0 ? '−' : '+'}${new Intl.NumberFormat(tag, { maximumFractionDigits: 0 }).format(Math.abs(figure.deltaPct) * 100)}%)`;
  return `${figure.title}: ${value}${change}`;
}

export interface BoardEmailDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  secret?: string | undefined;
  logger?: EmailLogger | undefined;
}

/** What one run sent and skipped. */
export interface BoardEmailRun {
  sent: number;
  skipped: { userId: string; name: string | null; why: 'gone' | 'board' }[];
  /** Mails the email layer would not take (no mail server set up). */
  unsent: number;
}

/** The board's link, as the email opens it. */
async function boardLink(meta: MetaDb, page: Page): Promise<string> {
  const stored = await settingsRepo(meta).get('system.publicOrigin').catch(() => null);
  const origin = typeof stored === 'string' && stored !== '' ? stored.replace(/\/+$/, '') : '';
  return `${origin}/p/${page.slug}`;
}

/** Mail the board to each recipient, as each may read it. */
export async function sendBoardEmail(deps: BoardEmailDeps, report: ScheduledReport, page: Page, due: number, at: Date): Promise<BoardEmailRun> {
  const figures = boardEmailFigures(page.config, report.boardOptions);
  assertBoardEmailSize(report.recipients.length, figures.length);
  const appName = (await settingsRepo(deps.meta).get('branding.appName')) ?? 'Adminium';
  const sender = report.createdBy === null ? null : await usersRepo(deps.meta).findById(report.createdBy);
  const link = await boardLink(deps.meta, page);
  const run: BoardEmailRun = { sent: 0, skipped: [], unsent: 0 };
  for (const userId of [...new Set(report.recipients)]) {
    const board = await boardForRecipient(deps.meta, deps.manager, page, figures, userId, at, report.boardOptions?.period ?? BOARD_EMAIL_PERIOD_DEFAULT);
    if (board.skipped !== null || board.email === null) {
      run.skipped.push({ userId, name: board.name, why: board.skipped ?? 'gone' });
      continue;
    }
    const locale = await recipientLocale(deps.meta, userId);
    const t = (await translatorFor(deps.meta, userId)).t;
    const leftOutLine = board.leftOut.length === 0 ? '' : t('email:boardEmail.leftOut', { names: board.leftOut.map((one) => one.title).join(', '), defaultValue: 'Not shown to you: {names}.' });
    const emptyLine = board.figures.length === 0 ? t('email:boardEmail.none', { defaultValue: 'None of this board’s figures can be shown to you.' }) : '';
    const job = await enqueueEmail(
      { meta: deps.meta, ...(deps.secret === undefined ? {} : { secret: deps.secret }), ...(deps.logger === undefined ? {} : { logger: deps.logger }) },
      {
        to: board.email,
        templateKey: BOARD_EMAIL_TEMPLATE_KEY,
        locale,
        vars: {
          appName,
          name: board.name ?? '',
          board: page.title,
          sender: sender?.name ?? appName,
          // The days the figures that follow the board's period cover head the list.
          figures: [board.period === null ? '' : periodLine(board.period, locale), emptyLine, ...board.figures.map((figure) => figureLine(figure, locale))].filter((line) => line !== '').join('\n'),
          leftOutLine,
          boardUrl: link,
        },
        dedupeKey: `board-email:${report.id}:${String(due)}:${userId}`,
      },
    );
    if (job === null) run.unsent += 1;
    else run.sent += 1;
  }
  return run;
}

/** The pages repo, for callers that hold only meta. */
export const boardPageOf = async (meta: MetaDb, pageId: string): Promise<Page | null> => pagesRepo(meta).findById(pageId);
