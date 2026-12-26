// SPDX-License-Identifier: MIT
/**
 * WHAT AN APP'S ROLES HOLD OF AN ADD-ON'S TABLES (`roles[].tables`).
 *
 * An app may give one of its roles a narrow hold on a table of an add-on it
 * names: a hotel's housekeeping writes a stock transfer; a clinic's clinician
 * reads the item list without its costs. The grant is the app's, the table is
 * the add-on's — so it is written when the two are together and taken back
 * when they are not:
 *
 *  - written while the add-on is live for the app (named by it, installed in
 *    the same database, attached to it and switched on);
 *  - taken back the moment that stops being true, and given again on return;
 *  - an action is given ONCE (a ledger of what was given says so): an owner
 *    who takes it away keeps it away; the limit is written every time;
 *  - the actions and their limit go in ONE row, one statement: never a grant
 *    that stands for a moment without its limit;
 *  - never widened past what the add-on's own shape allows: no hold at all on
 *    a ledger's receipts, read only on a table a ledger's code writes (an
 *    add and a change there only where the add-on's `appGrants` allows it,
 *    never a remove);
 *  - `read_pii` shows the table's personal columns in clear, beside `read`;
 *    `delete` removes rows: each given and taken back as the others are;
 *  - never past what the add-on lets an app's role hold (`appGrants`): an
 *    action or a column outside it is left out, by name, and a grant on such
 *    a table is written with its column lists — never whole;
 *  - a table or a column the add-on does not have skips the entry, by name —
 *    a role is then narrower than the app asked, never wider.
 *
 * Reads and writes the meta store only.
 */
import { parseDatabaseModel } from '@adminium/engine';
import { addOnReachWider, addOnRoleTableHold, holdWider, type RoleTableResult, type AddOnManifest, type Manifest, type RoleTableHold } from '@adminium/manifest';
import { appTablesRepo, permissionsRepo, realTableOf, rolesRepo, settingsRepo, snapshotsRepo, type MetaDb, type ReadLimit, type RowLimit, type TableActions, type UpdateLimit } from '@adminium/meta';

import { addOnOfPageGrant, addOnScreensOf, roleGrantsOf, roleSlugFor, SEEDED_APP_ROLE_GRANTS_KEY, storedRowLimit } from './manifest-roles.js';
import { addOnGrantsWider, holdOf, roleTablesOf, widerWords, type AddOnGrantWider, type RoleTableCheck } from '../add-ons/grants-wider.js';
import { tableIdOrNull } from '../installs/table-id.js';
import { OWNER_ROW_LIMITS_PENDING_KEY, ownerRowsOf, rowLimitWith } from './owner-row-limits.js';

export { addOnGrantsWider, roleTablesOf, widerWords, type AddOnGrantWider, type RoleTableCheck };

type AppRole = NonNullable<Extract<Manifest, { kind: 'app' }>['roles']>[number];
type RoleTable = NonNullable<AppRole['tables']>[number];
type Action = RoleTable['actions'][number];

/** What a settle gave each role of an add-on's tables (kept beside the add-on's own words, so the add-on installer reads it too). */
export type { RoleTableResult } from '@adminium/manifest';

/** What each role of the app asks of add-ons' tables, for whoever is about to install it. */
export function roleTablesAsked(app: Manifest): { role: string; roleName: string; addOn: string; table: string; actions: string[] }[] {
  if (app.kind !== 'app') return [];
  const roles = app.roles ?? [];
  return roles.flatMap((role) => roleTablesOf(role, roles).map((entry) => ({ role: role.key, roleName: role.name, addOn: entry.addOn, table: entry.table, actions: [...entry.actions] })));
}

/**
 * What each role of the app will hold of the add-ons' tables, judged by each
 * add-on's manifest where one is at hand; with `before` (the running
 * version), what each holds more than it did.
 */
/** The parts of a grant's limit that narrow it beyond its columns. */
const NARROWING = ['rows', 'writableValues', 'creatableValues', 'writableFrom'] as const;

export function roleTablesChecked(
  app: Manifest,
  addOns: ReadonlyMap<string, AddOnManifest>,
  before?: Manifest | null,
  /** The add-ons as they run now, when the update brings another version of one: the running version's hold is judged by the running add-on. */
  addOnsBefore?: ReadonlyMap<string, AddOnManifest>,
): RoleTableCheck[] {
  if (app.kind !== 'app') return [];
  const roles = app.roles ?? [];
  const earlier = before?.kind === 'app' ? (before.roles ?? []) : null;
  return roles.flatMap((role) =>
    roleTablesOf(role, roles).map((entry) => {
      const hold = holdOf(entry, addOns.get(entry.addOn));
      const out: RoleTableCheck = { role: role.key, roleName: role.name, addOn: entry.addOn, table: entry.table, ...hold, actions: [...hold.actions] };
      if (earlier === null) return out;
      const was = earlier.find((one) => one.key === role.key);
      const old = was === undefined ? undefined : roleTablesOf(was, earlier).find((one) => one.addOn === entry.addOn && one.table === entry.table);
      let wider = holdWider(old === undefined ? null : holdOf(old, addOnsBefore?.get(entry.addOn) ?? addOns.get(entry.addOn)), hold);
      // Which rows it reaches and which values it may write narrow a grant as its columns do: one the running version
      // held that this one drops or changes is a widening too, said by the limit's name (`rows`, `writableValues`, …).
      const loosened = old === undefined ? [] : NARROWING.filter((key) => old.limit?.[key] !== undefined && JSON.stringify(old.limit[key]) !== JSON.stringify(entry.limit?.[key]));
      // The add-on this update brings along may say more people a row is theirs: the same words of the app, of more rows.
      const [addOnNow, addOnWas] = [addOns.get(entry.addOn), addOnsBefore?.get(entry.addOn)];
      if (old !== undefined && hold.actions.length > 0 && !loosened.includes('rows') && addOnNow !== undefined && addOnWas !== undefined && addOnReachWider(entry, addOnWas, addOnNow)) loosened.push('rows');
      if (loosened.length > 0) wider = { actions: wider?.actions ?? [], columns: [...(wider?.columns ?? []), ...loosened.map((key) => `(${key})`)] };
      return wider === null ? out : { ...out, wider };
    }),
  );
}

const PAIR = /^table:@([a-z][a-z0-9-]{1,79})\/([A-Za-z0-9_]+):(read|create|update|read_pii|delete|history)$/;
/** Whether a ledger pair is a grant on an add-on's table (its `/` cannot occur in a grant on the app's own). */
export const isAddOnTablePair = (grant: string): boolean => PAIR.test(grant);

const pairOf = (slug: string, addOn: string, table: string, action: string): string => `${slug}|table:@${addOn}/${table}:${action}`;

interface LiveForApp {
  key: string;
  manifest: AddOnManifest;
}

const PAGE_GRANT = /^page:@([a-z][a-z0-9-]*):view$/;
const PAGE_PAIR = /^page:@([a-z][a-z0-9-]{1,79})\/([a-z][a-z0-9-]*):view$/;
const pagePairOf = (slug: string, addOn: string, ref: string): string => `${slug}|page:@${addOn}/${ref}:view`;

/** What a settle did with one of the app's grants of an add-on's page or panel. */
export interface RolePageResult {
  role: string;
  addOn: string;
  page: string;
  /** Held by the role now (given now or before, and not taken away by the owner). */
  held: boolean;
  /** Left out: the add-on has no page or panel of that id. */
  skipped?: 'unknown-page';
}

/**
 * WHAT AN APP'S ROLES SEE OF AN ADD-ON'S PAGES AND PANELS (`page:@<ref>:view`
 * for a ref of an add-on the app names). The grant is the app's, the screen
 * the add-on's, so it follows the role's `tables`: given while the add-on is
 * here for the app and has that page or panel, once (an owner who takes it
 * away keeps it away); taken back the moment the add-on is not, and given
 * again on its return. Only `view`: the grant is on the ref, as the add-on's
 * own roles hold it (`page:<ref>:view`), so the same gates read it.
 */
export async function settleRolePages(input: { meta: MetaDb; app: Manifest; connectionId: string; live: readonly LiveForApp[] }): Promise<RolePageResult[]> {
  const { meta, app } = input;
  const out: RolePageResult[] = [];
  if (app.kind !== 'app') return out;
  const declared = app.roles ?? [];
  const settings = settingsRepo(meta);
  const seeded = new Set(await settings.get(SEEDED_APP_ROLE_GRANTS_KEY));
  const slugs = new Map(declared.map((role) => [roleSlugFor(app.key, role.key), role]));
  /** What the ledger says was given to this app's roles of add-ons' screens. */
  const given = [...seeded].flatMap((pair) => {
    const cut = pair.indexOf('|');
    const found = PAGE_PAIR.exec(pair.slice(cut + 1));
    return found === null || !slugs.has(pair.slice(0, cut)) ? [] : [{ pair, slug: pair.slice(0, cut), addOn: found[1]!, ref: found[2]! }];
  });
  /** What each role asks for of add-ons' screens, by its add-on. */
  const asked = [...slugs].flatMap(([slug, role]) =>
    roleGrantsOf(role, declared).flatMap((grant) => {
      const ref = PAGE_GRANT.exec(grant)?.[1];
      const addOn = ref === undefined ? null : addOnOfPageGrant(app, ref);
      return addOn === null ? [] : [{ slug, role: role.key, addOn, ref: ref! }];
    }),
  );
  if (given.length === 0 && asked.length === 0) return out;
  const live = new Map(input.live.map((addOn) => [addOn.key, addOn.manifest]));
  const roles = rolesRepo(meta);
  const permissions = permissionsRepo(meta);
  let changed = false;
  const keep = new Set<string>();
  try {
    for (const one of asked) {
      const manifest = live.get(one.addOn);
      // Not here for this app: nothing is written, and what was given before is taken back below.
      if (manifest === undefined) continue;
      if (!addOnScreensOf(manifest).includes(one.ref)) {
        out.push({ role: one.role, addOn: one.addOn, page: one.ref, held: false, skipped: 'unknown-page' });
        continue;
      }
      const role = await roles.findBySlug(one.slug);
      if (role === null || role.appKey !== app.key) continue;
      const pair = pagePairOf(one.slug, one.addOn, one.ref);
      keep.add(pair);
      const existing = await permissions.find(role.id, 'page', one.ref);
      // Given once: an owner who took it away keeps it away.
      if (!seeded.has(pair)) {
        await permissions.grant(role.id, 'page', one.ref, { edit: false, ...(existing?.actions as Record<string, boolean> | undefined), view: true } as never);
        seeded.add(pair);
        changed = true;
      }
      const now = await permissions.find(role.id, 'page', one.ref);
      out.push({ role: one.role, addOn: one.addOn, page: one.ref, held: (now?.actions as Record<string, unknown> | undefined)?.['view'] === true });
    }
    // Given, and no longer asked for or its add-on not here for the app: taken back.
    for (const one of given) {
      if (keep.has(one.pair)) continue;
      const stillAsked = asked.some((entry) => entry.slug === one.slug && entry.addOn === one.addOn && entry.ref === one.ref);
      const role = await roles.findBySlug(one.slug);
      if (role !== null && role.appKey !== app.key) continue;
      const existing = role === null ? null : await permissions.find(role.id, 'page', one.ref);
      const held = (existing?.actions as Record<string, unknown> | undefined)?.['view'] === true;
      if (existing !== null && held) {
        const actions = { ...(existing.actions as Record<string, unknown>), view: false };
        if (Object.values(actions).some((value) => value === true)) await permissions.grant(role!.id, 'page', one.ref, actions as never);
        else await permissions.revoke(role!.id, 'page', one.ref);
      }
      // What the row held is forgotten, so the add-on's return gives it again; what the owner took away stays remembered while the
      // app still asks for it. An entry the app no longer asks for is forgotten whole.
      if (held || !stillAsked || role === null) {
        seeded.delete(one.pair);
        changed = true;
      }
    }
  } finally {
    if (changed) await settings.set(SEEDED_APP_ROLE_GRANTS_KEY, [...seeded].sort());
  }
  return out;
}

/**
 * Settles what the app's roles hold of every add-on's tables: written for an
 * add-on in `live`, taken back for any other. Answers what each entry came
 * to, by name. The app's grants of the add-ons' pages and panels are settled
 * first, the same way (`settleRolePages`).
 */
export async function settleRoleTables(input: { meta: MetaDb; app: Manifest; connectionId: string; live: readonly LiveForApp[]; }): Promise<RoleTableResult[]> {
  const { meta, app, connectionId } = input;
  const out: RoleTableResult[] = [];
  if (app.kind !== 'app') return out;
  await settleRolePages(input);
  const declared = app.roles ?? [];
  const settings = settingsRepo(meta);
  const seeded = new Set(await settings.get(SEEDED_APP_ROLE_GRANTS_KEY));
  // Installs whose stored limits are not sorted yet into the app's and the owner's: what is on their rows is kept.
  const unsorted = new Set(await settings.get(OWNER_ROW_LIMITS_PENDING_KEY));
  const slugs = new Map(declared.map((role) => [roleSlugFor(app.key, role.key), role]));
  /** What the ledger says was given to this app's roles on add-ons' tables. */
  const given = [...seeded].flatMap((pair) => {
    const cut = pair.indexOf('|');
    const found = PAIR.exec(pair.slice(cut + 1));
    return found === null || !slugs.has(pair.slice(0, cut)) ? [] : [{ pair, slug: pair.slice(0, cut), addOn: found[1]!, table: found[2]!, action: found[3]! as Action }];
  });
  if (given.length === 0 && !declared.some((role) => roleTablesOf(role, declared).length > 0)) return out;

  const roles = rolesRepo(meta);
  const permissions = permissionsRepo(meta);
  const snapshot = await snapshotsRepo(meta).latest(connectionId);
  const model = snapshot === null ? null : parseDatabaseModel(snapshot.schema);
  const records = await appTablesRepo(meta).forConnection(connectionId);
  /** One of an add-on's own tables as it stands here: made or taken by it, and still its own. A released record answers nothing. */
  const tableId = (addOn: string, ref: string): string | null => {
    const record = records.find((one) => one.appKey === addOn && one.ref === ref && (one.state === 'created' || one.state === 'adopted'));
    return record === undefined || model === null ? null : tableIdOrNull(model, realTableOf(record));
  };
  let changed = false;

  /**
   * Takes these actions of one table back from a role: the row goes when
   * nothing is left on it. The ledger forgets a pair only once its action is
   * off the row (or the role is gone): a table that cannot be found right now
   * keeps its pairs, so the next event tries again. An action the row no
   * longer held (the owner took it away) keeps its pair: given once, it is
   * not given again when the add-on returns.
   */
  const takeBack = async (slug: string, addOn: string, table: string, actions: readonly string[]): Promise<void> => {
    const role = await roles.findBySlug(slug);
    // Never another's role: neither its row nor its pairs are this app's to touch.
    if (role !== null && role.appKey !== app.key) return;
    let forget: readonly string[] = actions;
    if (role !== null) {
      // The table wherever it still stands — a record the add-on has let go of names it too: the row must be found to be narrowed.
      const recorded = records.find((one) => one.appKey === addOn && one.ref === table);
      const real = tableId(addOn, table) ?? (recorded === undefined || model === null ? null : tableIdOrNull(model, realTableOf(recorded)));
      if (real === null) return;
      const ref = `${connectionId}/${real}`;
      const existing = await permissions.find(role.id, 'table', ref);
      // Only what the row still held was this grant's to take; what the owner already took stays remembered
      // while the add-on is away, so its return gives nothing back. An entry the app itself no longer asks for is forgotten whole.
      if (!live.has(addOn)) forget = actions.filter((action) => (existing?.actions as Record<string, unknown> | undefined)?.[action] === true);
      if (existing !== null) {
        const held = { ...(existing.actions as Record<string, unknown>) };
        if (unsorted.has(role.manifestId ?? '')) {
          const owner = ownerRowsOf(existing.actions as TableActions, true);
          if (owner !== undefined) held['ownerRows'] = owner;
        }
        for (const action of actions) held[action] = false;
        // A limit narrows an action: with the action taken back, so is what narrowed it.
        if (actions.includes('read')) delete held['readLimit'];
        if (actions.includes('update')) delete held['updateLimit'];
        if (actions.includes('create')) delete held['createLimit'];
        // Which rows an action reaches goes with the action too.
        if (held['rowLimit'] !== undefined) {
          const rows = Object.fromEntries(Object.entries(held['rowLimit'] as Record<string, unknown>).filter(([action]) => !(actions as readonly string[]).includes(action)));
          if (Object.keys(rows).length === 0) delete held['rowLimit'];
          else held['rowLimit'] = rows;
        }
        const anyLeft = Object.entries(held).some(([name_, value]) => !name_.endsWith('Limit') && value === true);
        // What the owner limited waits on the row, for when the add-on is back.
        if (anyLeft || held['ownerRows'] !== undefined) await permissions.grant(role.id, 'table', ref, held as never);
        else await permissions.revoke(role.id, 'table', ref);
      }
    }
    for (const action of forget) changed = seeded.delete(pairOf(slug, addOn, table, action)) || changed;
  };

  const live = new Map(input.live.map((addOn) => [addOn.key, addOn.manifest]));
  const asked = new Set<string>();
  try {
  for (const [slug, declaredRole] of slugs) {
    for (const entry of roleTablesOf(declaredRole, declared)) {
      const manifest = live.get(entry.addOn);
      // Not here for this app: nothing is written, and what was given before is taken back below.
      if (manifest === undefined) continue;
      const result = (hold: RoleTableHold): void => {
        const { limit: _limit, ...said } = hold;
        out.push({ role: declaredRole.key, addOn: entry.addOn, table: entry.table, ...said, actions: [...said.actions] });
      };
      const role = await roles.findBySlug(slug);
      if (role === null || role.appKey !== app.key) continue;
      const id = tableId(entry.addOn, entry.table);
      // Cut to the add-on's own words: its shape (receipts, ledger tables), its columns, and what it lets an app's role hold (`appGrants`).
      const hold = addOnRoleTableHold(entry, manifest);
      if (id === null || hold.skipped === 'unknown-table') {
        result({ actions: [], narrowed: { actions: [...new Set(entry.actions)] }, skipped: 'unknown-table' });
        continue;
      }
      // Nothing left to give: the whole entry is said, and what was given before is taken back below.
      if (hold.actions.length === 0) {
        result(hold);
        continue;
      }
      const actions = hold.actions;
      const limit = hold.limit;
      asked.add(`${slug}|${entry.addOn}/${entry.table}`);

      const ref = `${connectionId}/${id}`;
      const existing = await permissions.find(role.id, 'table', ref);
      const { updateLimit: _update, readLimit: _read, createLimit: _create, rowLimit: _rows, ...held } = { read: false, create: false, update: false, delete: false, export: false, import: false, ...(existing?.actions as TableActions | undefined) };
      const next: Record<string, unknown> = { ...held };
      const giving: string[] = [];
      for (const action of actions) {
        const pair = pairOf(slug, entry.addOn, entry.table, action);
        // Given once: an owner who took it away keeps it away.
        if (seeded.has(pair)) continue;
        next[action] = true;
        giving.push(pair);
      }
      // An action the app no longer asks for (or may not hold here any more) leaves the row.
      const leaving = given.filter((one) => one.slug === slug && one.addOn === entry.addOn && one.table === entry.table && !actions.includes(one.action));
      for (const before of leaving) next[before.action] = false;
      /*
       * The limit of every action the entry asks for, whatever that action's
       * state on the row right now: an owner who unticks "read" and ticks it
       * again finds it limited as the app wrote it, never whole.
       */
      const asks = (action: Action): boolean => (actions as readonly string[]).includes(action);
      const update: UpdateLimit | undefined = limit?.writable === undefined || !asks('update') ? undefined : { writable: [...limit.writable], ...(limit.writableValues === undefined ? {} : { writableValues: limit.writableValues }), ...(limit.writableFrom === undefined ? {} : { writableFrom: limit.writableFrom }) };
      const read: ReadLimit | undefined = limit?.readable === undefined || !asks('read') ? undefined : { readable: [...limit.readable] };
      const create: UpdateLimit | undefined = limit?.creatable === undefined || !asks('create') ? undefined : { writable: [...limit.creatable], ...(limit.creatableValues === undefined ? {} : { writableValues: limit.creatableValues }) };
      // Which rows the read and the update reach: kept for the actions the entry asks for, as the limits above are.
      // A reach through the app's own rows names the app's table by its id here (LA18).
      const wholeRows = limit?.rows === undefined ? {} : storedRowLimit(limit.rows, (ref) => ref, (ref) => tableId(app.key, ref) ?? ref);
      const rows: Record<string, unknown> = Object.fromEntries(Object.entries(wholeRows).filter(([action]) => asks(action as Action)));
      /*
       * A table the add-on shares among the apps it is attached to (`appGrants.appColumn`, a review's app): an app's
       * role reaches only its own app's rows, whatever else it is given — written every time, as every limit is. A
       * reach the app gave already is held to the app's rows too; one already held to another column cannot be, and
       * then the action is not given.
       */
      const appColumn = (manifest.requiredSchema?.tables.find((table) => table.ref === entry.table)?.appGrants as { appColumn?: string } | undefined)?.appColumn;
      if (appColumn !== undefined) {
        const ownApp = { column: appColumn, in: [app.key] };
        for (const action of ['read', 'update', 'delete'] as const) {
          if (!asks(action)) continue;
          const given = rows[action] as Record<string, unknown> | Record<string, unknown>[] | undefined;
          const reaches = given === undefined ? [{ reach: 'all' }] : Array.isArray(given) ? given : [given];
          if (reaches.some((reach) => reach['while'] !== undefined)) {
            next[action] = false;
            continue;
          }
          const held = reaches.map((reach) => ({ ...reach, while: ownApp }));
          rows[action] = held.length === 1 ? held[0] : held;
        }
      }
      // The owner's reach stands over what the app declares; on a shared table it is held to this app's rows too.
      const ownerRows = existing === null ? undefined : ownerRowsOf(existing.actions as TableActions, unsorted.has(role.manifestId ?? ''));
      const settled = rowLimitWith(ownerRows, rows as RowLimit, appColumn === undefined ? null : { column: appColumn, in: [app.key] });
      const stoppedPairs = new Set(settled.blocked.map((action) => pairOf(slug, entry.addOn, entry.table, action)));
      for (const action of settled.blocked) {
        next[action] = false;
        // Not "given and taken away by the owner": it is given again once the owner's limit can hold here.
        changed = seeded.delete(pairOf(slug, entry.addOn, entry.table, action)) || changed;
      }
      const rowLimit = settled.rows;
      const anyLeft = Object.values(next).some((value) => value === true);
      // The actions and their limits, one row, one statement.
      if (anyLeft || ownerRows !== undefined || (existing !== null && (update !== undefined || read !== undefined || create !== undefined || rowLimit !== undefined))) {
        await permissions.grant(role.id, 'table', ref, { ...next, ...(update === undefined ? {} : { updateLimit: update }), ...(read === undefined ? {} : { readLimit: read }), ...(create === undefined ? {} : { createLimit: create }), ...(rowLimit === undefined ? {} : { rowLimit }) } as never);
      } else if (existing !== null) await permissions.revoke(role.id, 'table', ref);
      // The ledger says what the row now holds — written down only once the row does.
      for (const pair of giving) if (!stoppedPairs.has(pair)) seeded.add(pair);
      for (const before of leaving) seeded.delete(before.pair);
      changed = changed || giving.length > 0 || leaving.length > 0;
      result({ ...hold, actions: actions.filter((action) => next[action] === true) });
    }
  }

  // What was given and is no longer asked for, or whose add-on is not here for the app any more: taken back.
  const stale = new Map<string, { slug: string; addOn: string; table: string; actions: string[] }>();
  for (const one of given) {
    if (!seeded.has(one.pair) || asked.has(`${one.slug}|${one.addOn}/${one.table}`)) continue;
    const at = `${one.slug}|${one.addOn}/${one.table}`;
    const kept = stale.get(at) ?? { slug: one.slug, addOn: one.addOn, table: one.table, actions: [] };
    kept.actions.push(one.action);
    stale.set(at, kept);
  }
  for (const one of stale.values()) await takeBack(one.slug, one.addOn, one.table, one.actions);
  } finally {
    // Whatever stopped it part way: the ledger holds every grant that was written, so each can be taken back later.
    if (changed) await settings.set(SEEDED_APP_ROLE_GRANTS_KEY, [...seeded].sort());
  }
  return out;
}
