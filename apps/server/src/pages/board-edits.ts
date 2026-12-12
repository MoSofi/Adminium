// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A board changed by Milo, and undone.
 *
 * Every change Milo makes to a board goes through {@link saveBoardChange}:
 * the board's page config is written back only if the page is still at the
 * revision the change was made from (another person's save in between is a
 * refusal, never an overwrite), and the config as it was before is kept in
 * the board's history (`boardChangesRepo`, the newest 10 a board).
 *
 * {@link undoBoardChange} puts one change back: the newest standing one, only
 * while the board is as it left it, within a day. A board Milo made is undone
 * by removing it. Who may do either is the caller's check: the board's edit
 * grant (or page management), as the layout route asks.
 */
import { auditRepo, boardChangesRepo, pagesRepo, undoStateOf, usersRepo, type BoardChange, type BoardChangeSummary, type BoardUndoState, type MetaDb, type Page } from '@adminium/meta';
import { pageLayoutSchema, type PageLayout } from '@adminium/engine/config';

/** A board as Milo edits it: its page, its template config, and its layout. */
export interface Board {
  page: Page;
  /** The template config (`envelope.config`), layout included. */
  body: Record<string, unknown>;
  layout: PageLayout;
}

const asRecord = (value: unknown): Record<string, unknown> => (typeof value === 'object' && value !== null && !Array.isArray(value) ? (value as Record<string, unknown>) : {});

/**
 * The page as a board, or why it is not one: a dashboard page whose layout
 * reads. A page from the project folder is changed there, never here.
 */
export function boardOf(page: Page): Board | { refused: string } {
  const envelope = asRecord(page.config);
  if (envelope['kind'] !== 'dashboard') return { refused: `"${page.title}" is not a board: only a dashboard page has figures to change.` };
  if (page.origin === 'project') return { refused: `"${page.title}" comes from pages/${page.slug}.tsx in the project folder, so it is changed there.` };
  const body = asRecord(envelope['config']);
  const layout = pageLayoutSchema.safeParse(body['layout'] ?? { version: 1, items: [] });
  if (!layout.success) return { refused: `The layout of "${page.title}" does not read, so it is not changed.` };
  return { page, body, layout: layout.data };
}

export type SaveBoardOutcome = { ok: true; page: Page; change: BoardChange } | { ok: false; code: 'BOARD_CHANGED' | 'BOARD_GONE'; message: string };

/**
 * Write `layout` (and, when given, more of the template config) over the
 * board, if it still stands at the revision it was read at, and keep the
 * change in its history.
 */
export async function saveBoardChange(
  meta: MetaDb,
  input: { board: Board; layout: PageLayout; userId: string; tool: string; summary: BoardChangeSummary; at: number; /** False when the route writes the audit row itself (a person's own change). */ audit?: boolean },
): Promise<SaveBoardOutcome> {
  const { board } = input;
  const next = { ...board.body, layout: input.layout };
  const written = await pagesRepo(meta).setTemplateConfig(board.page.id, next, { expectedRevision: board.page.revision, at: input.at });
  if (written === 'not-found') return { ok: false, code: 'BOARD_GONE', message: `The board "${board.page.title}" is gone.` };
  if (written === 'conflict') {
    return { ok: false, code: 'BOARD_CHANGED', message: `Someone changed "${board.page.title}" while this change was made, so it was not saved. Read the board again and make it over.` };
  }
  const change = await boardChangesRepo(meta).record({
    pageId: board.page.id,
    userId: input.userId,
    tool: input.tool,
    summary: input.summary,
    configBefore: board.body,
    revisionAfter: written.revision,
    at: input.at,
  });
  if (input.audit !== false) await auditBoard(meta, input.userId, 'page.layout.update', { pageId: board.page.id, tool: input.tool, changeId: change.id, by: 'assistant' }, board.page.connectionId, input.at);
  return { ok: true, page: written, change };
}

/** Keep a board Milo made in its history, so it can be undone (by removing it). */
export async function recordBoardMade(meta: MetaDb, input: { page: Page; userId: string; summary: BoardChangeSummary; at: number }): Promise<BoardChange> {
  const change = await boardChangesRepo(meta).record({
    pageId: input.page.id,
    userId: input.userId,
    tool: 'make_board',
    summary: input.summary,
    configBefore: null,
    revisionAfter: input.page.revision,
    at: input.at,
  });
  await auditBoard(meta, input.userId, 'page.create', { pageId: input.page.id, slug: input.page.slug, template: input.page.type, changeId: change.id, by: 'assistant' }, input.page.connectionId, input.at);
  return change;
}

async function auditBoard(meta: MetaDb, userId: string, action: string, after: Record<string, unknown>, connectionId: string | null, at: number): Promise<void> {
  const asker = await usersRepo(meta).findById(userId);
  await auditRepo(meta).append(
    {
      actorKind: 'user',
      actorId: userId,
      actorLabel: asker?.email ?? userId,
      category: action === 'page.create' ? 'settings' : 'data',
      action,
      ...(connectionId === null ? {} : { connectionId }),
      changes: { after },
    },
    at,
  );
}

/** One row of a board's history, with whether it can be undone now. */
export interface BoardHistoryRow {
  change: BoardChange;
  undo: BoardUndoState;
}

/** A board's history, newest first, each with its undo state. */
export async function boardHistory(meta: MetaDb, page: Page, now: number): Promise<BoardHistoryRow[]> {
  const history = await boardChangesRepo(meta).list(page.id);
  return history.map((change) => ({ change, undo: undoStateOf(change, history, page.revision, now) }));
}

/** Why an undo was not done, in words a person reads. */
const UNDO_REFUSALS: Readonly<Record<Exclude<BoardUndoState, 'available'>, string>> = {
  undone: 'This change was already undone.',
  later: 'A later change on this board stands: undo that one first.',
  changed: 'The board was changed since, so undoing this would put back a board without those changes. Change it by hand instead.',
  expired: 'This change is older than a day, so it can no longer be undone.',
};

export type UndoOutcome =
  | { ok: true; removed: boolean; page: Page | null; change: BoardChange }
  | { ok: false; state: Exclude<BoardUndoState, 'available'> | 'not-found'; message: string };

/**
 * Put one change back. `available` only (see `undoStateOf`); the write is
 * itself rev-checked, so a save racing the undo makes it a refusal.
 */
export async function undoBoardChange(meta: MetaDb, input: { page: Page; changeId: string; userId: string; at: number; /** False when the route writes the audit row itself. */ audit?: boolean }): Promise<UndoOutcome> {
  const { page } = input;
  const changes = boardChangesRepo(meta);
  const history = await changes.list(page.id);
  const change = history.find((row) => row.id === input.changeId);
  if (change === undefined) return { ok: false, state: 'not-found', message: 'This board has no such change: it is older than the board\'s last 10.' };
  const state = undoStateOf(change, history, page.revision, input.at);
  if (state !== 'available') return { ok: false, state, message: UNDO_REFUSALS[state] };

  if (change.configBefore === null) {
    // A board Milo made: undone, it goes. Its history goes with it.
    await pagesRepo(meta).delete(page.id);
    if (input.audit !== false) await auditBoard(meta, input.userId, 'page.delete', { pageId: page.id, slug: page.slug, undid: change.id, by: 'assistant' }, page.connectionId, input.at);
    return { ok: true, removed: true, page: null, change };
  }
  const written = await pagesRepo(meta).setTemplateConfig(page.id, change.configBefore, { expectedRevision: page.revision, at: input.at });
  if (written === 'not-found') return { ok: false, state: 'not-found', message: 'The board is gone.' };
  if (written === 'conflict') return { ok: false, state: 'changed', message: UNDO_REFUSALS.changed };
  await changes.markUndone(change.id, written.revision, input.at);
  if (input.audit !== false) await auditBoard(meta, input.userId, 'page.layout.update', { pageId: page.id, undid: change.id, by: 'assistant' }, page.connectionId, input.at);
  return { ok: true, removed: false, page: written, change: { ...change, undoneAt: input.at, undoneRevision: written.revision } };
}

/**
 * What a person's save of a board's layout changed, for its History: the figures it added, took off and moved or
 * resized (`added`, `removed`, `moved`), by their titles.
 */
export function layoutChangeOf(before: readonly PageLayout['items'][number][], after: readonly PageLayout['items'][number][]): BoardChangeSummary {
  const titleOf = (item: PageLayout['items'][number]): string => {
    const title = (item.config as { title?: unknown } | undefined)?.title;
    return typeof title === 'string' && title !== '' ? title : item.widget;
  };
  const was = new Map(before.map((item) => [item.i, item]));
  const now = new Set(after.map((item) => item.i));
  const figures: { id: string; title: string }[] = [];
  const fields = new Set<string>();
  for (const item of after) {
    const old = was.get(item.i);
    if (old === undefined) fields.add('added');
    else if (old.x !== item.x || old.y !== item.y || old.w !== item.w || old.h !== item.h) fields.add('moved');
    else if (JSON.stringify(old.config ?? {}) !== JSON.stringify(item.config ?? {})) fields.add('figure');
    else continue;
    figures.push({ id: item.i, title: titleOf(item) });
  }
  for (const item of before) {
    if (now.has(item.i)) continue;
    fields.add('removed');
    figures.push({ id: item.i, title: titleOf(item) });
  }
  return { figures: figures.slice(0, 60), fields: [...fields] };
}

/**
 * The board as it was right after one of its last changes: the stored "before" of the change that followed it, or
 * the board as it stands for the newest. Null when the change is not among them.
 */
export async function boardVersion(meta: MetaDb, page: Page, changeId: string): Promise<{ body: Record<string, unknown>; newest: boolean } | null> {
  const history = await boardChangesRepo(meta).list(page.id);
  const at = history.findIndex((row) => row.id === changeId);
  if (at === -1) return null;
  if (at === 0) {
    const board = boardOf(page);
    return 'refused' in board ? null : { body: board.body, newest: true };
  }
  const after = history[at - 1]?.configBefore ?? null;
  return after === null ? null : { body: after, newest: false };
}

export type RestoreOutcome = { ok: true; page: Page; change: BoardChange } | { ok: false; code: 'not-found' | 'current' | 'changed'; message: string };

/**
 * Put a version back as a NEW change ("Restore"): any of the board's last versions, at any time; the version it
 * replaced is kept as that change's "before", so a restore is itself in the history and can be restored over.
 */
export async function restoreBoardVersion(meta: MetaDb, input: { page: Page; changeId: string; userId: string; at: number }): Promise<RestoreOutcome> {
  const version = await boardVersion(meta, input.page, input.changeId);
  if (version === null) return { ok: false, code: 'not-found', message: 'This board has no such version: it is older than the board\'s last 10.' };
  if (version.newest) return { ok: false, code: 'current', message: 'This is the board as it is now.' };
  const board = boardOf(input.page);
  if ('refused' in board) return { ok: false, code: 'not-found', message: board.refused };
  const written = await pagesRepo(meta).setTemplateConfig(input.page.id, version.body, { expectedRevision: input.page.revision, at: input.at });
  if (written === 'not-found') return { ok: false, code: 'not-found', message: 'The board is gone.' };
  if (written === 'conflict') return { ok: false, code: 'changed', message: 'Someone changed the board just now. Open History again.' };
  const change = await boardChangesRepo(meta).record({ pageId: input.page.id, userId: input.userId, tool: 'restore', summary: { figures: [], fields: ['restore'] }, configBefore: board.body, revisionAfter: written.revision, at: input.at });
  return { ok: true, page: written, change };
}
