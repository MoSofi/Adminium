// SPDX-License-Identifier: MIT
/**
 * THE PARTS ONLY A FILE MADE ON AN ADMINIUM CARRIES, INSTALLED.
 *
 * A dashboard saved as an app brings its report documents, invoice layouts,
 * scheduled reports and payments set-up (`saved-parts.ts` in
 * `@adminium/manifest`). Each is written with the writer its own screen uses
 * (the report and invoice repos, the scheduled reports repo, the payable
 * profiles and ways to pay), so the target holds them exactly as if somebody
 * had made them there by hand. Nothing in the file does more than the person
 * installing it could: each part needs the permission its own screen needs
 * ({@link savedPartsRefusal}), asked before anything is made.
 *
 * WHOSE A MADE ROW IS. The app's, until somebody changes it. An install
 * records each report, layout and schedule it made with a fingerprint of what
 * it wrote (`adminium_app_parts`). An update rewrites a row whose fingerprint
 * still matches, leaves one somebody changed, and takes away an unchanged one
 * the new version no longer carries; the uninstall takes away every unchanged
 * one. What the owner fills in after the install — who a schedule goes to,
 * its switch — is kept out of the fingerprint.
 *
 * PAYMENTS. A payable table is the app's (`owner_app`) and goes with it. The
 * ways to pay and the pay page are the deployment's: written only where none
 * is set yet, never changed by an update, never taken away. A bank account,
 * a service's keys and a contact never travel: they are on the "After you
 * install" list. Adminium is never a party to a payment.
 *
 * Meta store only.
 */
import { createHash } from 'node:crypto';

import { isShapePayable, type Manifest, type SavedPayable, type SavedPayments } from '@adminium/manifest';
import {
  appPartsRepo,
  appTablesRepo,
  connectionTenantConfig,
  invoiceDocumentsRepo,
  manifestsRepo,
  membershipsRepo,
  NO_RULES,
  pagesRepo,
  payableMappingSchema,
  payableProfilesRepo,
  paymentMethodsRepo,
  paymentSettingsRepo,
  reportDocumentsRepo,
  scheduledReportsRepo,
  settingsRepo,
  type AppPart,
  type AppPartKind,
  type DocumentProfile,
  type MetaDb,
  type PayableMapping,
  type ShapePayableMapping,
} from '@adminium/meta';
import type { EffectiveModel } from '../connections/effective-schema.js';
import { tellPaymentManagers } from '../payments/notices.js';
import { installMemberships, removeMemberships } from '../memberships/install.js';
import { payableIssues } from '../payments/payable-rules.js';

import { ForbiddenError, ValidationFailedError } from '../errors.js';
import { acceptInvoiceBody, bodyColumn as invoiceBodyColumn, withInferredCode } from '../invoices/document.js';
import { summaryOf as invoiceSummaryOf } from '../invoices/summary.js';
import { paymentAddOnKeys } from '../payments/ready.js';
import { recordByWider, type RecordByWider } from '../payments/record-right.js';
import { MANUAL_SOURCE } from '../payments/ways.js';
import { businessName } from '../privacy/business.js';
import { PERMISSIONS } from '../rbac/permissions.js';
import { acceptReportBody, bodyColumn as reportBodyColumn } from '../report-documents/document.js';
import { BLANK_ICON } from '../report-documents/starters.js';
import { summaryOf as reportSummaryOf } from '../report-documents/summary.js';
import { PAY_PAGE_DOC, payPageSchema } from '../routes/payments/ways.js';
import { nextRunAtOf } from '../schedule/next-run.js';
import type { AfterInstallItem } from './after-install.js';
import { canonicalJson } from './sample-ledger.js';

type SavedParts = Pick<Extract<Manifest, { kind: 'app' }>, 'reports' | 'invoiceLayouts' | 'scheduledReports' | 'payments'>;
const partsOf = (manifest: Manifest): SavedParts => (manifest.kind === 'app' ? manifest : {});

const NO_SECRETS = { encrypt: (value: string) => value, decrypt: (value: string) => value };

/**
 * A picture of a report or layout body that is a file of the package: a save
 * writes a picture kept in its Files library as `package:parts/<sha256>.<ext>`,
 * and the install puts the picture back in the body, inline, as the builders
 * keep one.
 */
export const PACKAGE_IMAGE_PREFIX = 'package:';
const PACKAGE_IMAGE = /^package:(parts\/[0-9a-f]{64}\.(png|jpg|webp|gif))$/;
const IMAGE_MIME: Readonly<Record<string, string>> = { png: 'image/png', jpg: 'image/jpeg', webp: 'image/webp', gif: 'image/gif' };

/** A body with every package picture inline; one the package does not hold is emptied. */
async function withPackagePictures<T>(value: T, read: ((path: string) => Promise<Uint8Array>) | undefined): Promise<T> {
  if (typeof value === 'string') {
    const found = PACKAGE_IMAGE.exec(value);
    if (found === null) return value;
    if (read === undefined) return '' as T;
    try {
      const bytes = await read(found[1]!);
      return `data:${IMAGE_MIME[found[2]!]!};base64,${Buffer.from(bytes).toString('base64')}` as T;
    } catch {
      return '' as T;
    }
  }
  if (Array.isArray(value)) return (await Promise.all(value.map((one) => withPackagePictures(one, read)))) as T;
  if (typeof value === 'object' && value !== null) {
    const out: Record<string, unknown> = {};
    for (const [key, one] of Object.entries(value)) out[key] = await withPackagePictures(one, read);
    return out as T;
  }
  return value;
}

/**
 * Why this person may not install what the file carries, or null. Each part
 * needs what its own screen needs: report documents and invoice layouts the
 * settings permission, scheduled reports the reports permission, payments
 * the payments permission.
 */
export async function savedPartsRefusal(manifest: Manifest, can: (permission: string) => Promise<boolean>): Promise<ForbiddenError | null> {
  const parts = partsOf(manifest);
  const asks: [unknown, string, string][] = [
    [parts.reports, PERMISSIONS.settingsManage, 'report documents'],
    [parts.invoiceLayouts, PERMISSIONS.settingsManage, 'invoice layouts'],
    [parts.scheduledReports, PERMISSIONS.reportsManage, 'scheduled reports'],
    // An app's payables arrive switched off, for a payments manager to switch on: installing them asks for no right.
    // A file made on an Adminium brings them switched on, with its ways to pay and pay page: those ask for the payments right.
    [manifest.publisher.id === 'local' ? parts.payments : undefined, PERMISSIONS.paymentsManage, 'payments'],
  ];
  for (const [part, permission, what] of asks) {
    if (part === undefined || (await can(permission))) continue;
    return new ForbiddenError(`"${manifest.name}" brings ${what}, which you may not make here: installing it needs ${permission}.`, 'FORBIDDEN', { permission, reason: 'SAVED_PART_PERMISSION' });
  }
  return null;
}

const hashOf = (value: unknown): string => createHash('sha256').update(canonicalJson(value)).digest('hex');

export interface SavedPartsResult {
  /** Entries made, or rewritten because nobody had changed them: `<kind>:<key>`. */
  written: string[];
  /** Entries somebody changed: left as they are. */
  kept: string[];
  /** Unchanged entries the file no longer carries, taken away. */
  removed: string[];
  /** Entries that could not be made here, with why. */
  skipped: { entry: string; reason: string }[];
  afterInstall: AfterInstallItem[];
  /** The payables an update lets more people record payments on, by their tables' ids here: for the audit log. */
  recordBy: ({ table: string } & RecordByWider)[];
}

export interface InstallSavedPartsInput {
  meta: MetaDb;
  manifest: Manifest;
  /** The install's own row. */
  manifestId: string;
  connectionId: string;
  /** One of the app's tables → its id here, or null. */
  realId: (ref: string) => string | null;
  /** The database's zone, for a schedule. */
  timezone: string;
  createdBy: string | null;
  at?: number | undefined;
  /** The bytes of a file of the app's package, by its path there: a body's pictures. */
  readPackageFile?: ((path: string) => Promise<Uint8Array>) | undefined;
  /** The database as Adminium reads it now, the app's tables made: an app's payables are checked against it. */
  model?: Pick<EffectiveModel, 'tables' | 'enums'> | null | undefined;
}

/** One kind of part: what a row of it holds that the fingerprint reads, and how a row is made, read and rewritten. */
interface PartWriter<E extends { key: string }> {
  kind: AppPartKind;
  /** What the entry writes, as the fingerprint reads it. */
  content: (entry: E) => Promise<unknown> | unknown;
  /** What a stored row holds, as the fingerprint reads it; null when the row is gone. */
  stored: (id: string) => Promise<unknown>;
  create: (entry: E, content: unknown) => Promise<string>;
  rewrite: (id: string, entry: E, content: unknown) => Promise<void>;
  remove: (id: string) => Promise<void>;
}

async function syncParts<E extends { key: string }>(entries: readonly E[], writer: PartWriter<E>, records: readonly AppPart[], input: InstallSavedPartsInput, result: SavedPartsResult): Promise<void> {
  const parts = appPartsRepo(input.meta);
  const mine = records.filter((record) => record.kind === writer.kind);
  for (const entry of entries) {
    const name = `${writer.kind}:${entry.key}`;
    const content = await writer.content(entry);
    const hash = hashOf(content);
    const record = mine.find((one) => one.partKey === entry.key);
    const now = record === undefined ? null : await writer.stored(record.targetId);
    // Somebody changed what the app made: it is theirs now.
    if (record !== undefined && now !== null && hashOf(now) !== record.contentHash) {
      result.kept.push(name);
      continue;
    }
    if (record !== undefined && now !== null) {
      if (record.contentHash !== hash) await writer.rewrite(record.targetId, entry, content);
      await parts.put({ manifestId: input.manifestId, kind: writer.kind, partKey: entry.key, targetId: record.targetId, contentHash: hashOf((await writer.stored(record.targetId)) ?? content) }, input.at);
      result.written.push(name);
      continue;
    }
    // Never made, or taken away by somebody since: made (again).
    const id = await writer.create(entry, content);
    await parts.put({ manifestId: input.manifestId, kind: writer.kind, partKey: entry.key, targetId: id, contentHash: hashOf((await writer.stored(id)) ?? content) }, input.at);
    result.written.push(name);
  }
  const shipped = new Set(entries.map((entry) => entry.key));
  for (const record of mine) {
    if (shipped.has(record.partKey)) continue;
    await letGo(record, writer, input.meta, result);
  }
}

/** A part the app no longer carries: its row goes if nobody changed it; the record goes either way. */
async function letGo<E extends { key: string }>(record: AppPart, writer: PartWriter<E>, meta: MetaDb, result: SavedPartsResult): Promise<void> {
  const now = await writer.stored(record.targetId);
  if (now !== null && hashOf(now) === record.contentHash) {
    await writer.remove(record.targetId);
    result.removed.push(`${record.kind}:${record.partKey}`);
  }
  await appPartsRepo(meta).remove(record.id);
}

function writers(input: InstallSavedPartsInput, pageIds: ReadonlyMap<string, string>) {
  const { meta, at, createdBy } = input;
  const reports = reportDocumentsRepo(meta);
  const invoices = invoiceDocumentsRepo(meta);
  const schedules = scheduledReportsRepo(meta);
  type Report = NonNullable<SavedParts['reports']>[number];
  type Layout = NonNullable<SavedParts['invoiceLayouts']>[number];
  type Schedule = NonNullable<SavedParts['scheduledReports']>[number];

  const report: PartWriter<Report> = {
    kind: 'report',
    content: (entry) => {
      let body;
      try {
        body = acceptReportBody(entry.body);
      } catch (error) {
        throw new ValidationFailedError(`The report "${entry.key}" cannot be installed: ${error instanceof Error ? error.message : String(error)}`, { report: entry.key });
      }
      return { kind: entry.kind ?? 'report', name: entry.name, status: entry.status ?? 'draft', body: reportBodyColumn(body) };
    },
    stored: async (id) => {
      const row = await reports.findById(id);
      return row === null ? null : { kind: row.kind, name: row.name, status: row.status, body: row.body };
    },
    create: async (_entry, content) => {
      const c = content as { kind: 'report' | 'template'; name: string; status: 'draft' | 'sent' | 'live'; body: Record<string, unknown> };
      const body = acceptReportBody(c.body);
      const row = await reports.create({ kind: c.kind, name: c.name, status: c.status, starter: null, originId: null, body: c.body, summary: reportSummaryOf(body, { starterIcon: BLANK_ICON }), createdBy }, at);
      return row.id;
    },
    rewrite: async (id, _entry, content) => {
      const c = content as { name: string; status: 'draft' | 'sent' | 'live'; body: Record<string, unknown> };
      const before = await reports.findById(id);
      await reports.patch(id, { name: c.name, status: c.status, body: c.body, summary: reportSummaryOf(acceptReportBody(c.body), { starterIcon: before?.summary.starterIcon ?? BLANK_ICON }) }, at);
    },
    remove: async (id) => void (await reports.removeById(id)),
  };

  const layout: PartWriter<Layout> = {
    kind: 'invoice-layout',
    content: (entry) => {
      let body;
      try {
        body = withInferredCode(acceptInvoiceBody(entry.body));
      } catch (error) {
        throw new ValidationFailedError(`The invoice layout "${entry.key}" cannot be installed: ${error instanceof Error ? error.message : String(error)}`, { invoiceLayout: entry.key });
      }
      return { name: entry.name, topic: entry.topic ?? 'other', lang: entry.lang ?? 'en', body: invoiceBodyColumn(body) };
    },
    stored: async (id) => {
      const row = await invoices.findById(id);
      return row === null ? null : { name: row.name, topic: row.topic, lang: row.lang, body: row.body };
    },
    create: async (_entry, content) => {
      const c = content as { name: string; topic: 'other'; lang: 'en'; body: Record<string, unknown> };
      const body = acceptInvoiceBody(c.body);
      // A layout is a template: its number is an example on a design, never one minted.
      const row = await invoices.create({ kind: 'template', name: c.name, status: 'draft', topic: c.topic, lang: c.lang, number: body.number, starter: null, originId: null, body: c.body, summary: invoiceSummaryOf(body), createdBy }, at);
      return row.id;
    },
    rewrite: async (id, _entry, content) => {
      const c = content as { name: string; topic: 'other'; lang: 'en'; body: Record<string, unknown> };
      const body = acceptInvoiceBody(c.body);
      await invoices.patch(id, { name: c.name, topic: c.topic, lang: c.lang, body: c.body, summary: invoiceSummaryOf(body), number: body.number }, at);
    },
    remove: async (id) => void (await invoices.removeById(id)),
  };

  /** A schedule as the fingerprint reads it: who it goes to, its switch and its zone are the owner's. */
  const scheduleContent = (row: { name: string; pageId: string; format: string; schedule: { frequency: 'daily' | 'weekly' | 'monthly'; dayOfWeek?: number | null | undefined; dayOfMonth?: number | null | undefined; time: string } }) => ({
    name: row.name,
    pageId: row.pageId,
    format: row.format,
    schedule: { frequency: row.schedule.frequency, dayOfWeek: row.schedule.dayOfWeek ?? null, dayOfMonth: row.schedule.dayOfMonth ?? null, time: row.schedule.time },
  });
  const schedule: PartWriter<Schedule> = {
    kind: 'scheduled-report',
    content: (entry) => {
      const pageId = pageIds.get(entry.page);
      if (pageId === undefined) throw new ValidationFailedError(`The scheduled report "${entry.key}" reports on the page "${entry.page}", which the install did not make.`, { scheduledReport: entry.key });
      return scheduleContent({ name: entry.name, pageId, format: entry.format ?? 'pdf', schedule: entry.schedule });
    },
    stored: async (id) => {
      const row = await schedules.findById(id);
      return row === null ? null : scheduleContent(row);
    },
    create: async (_entry, content) => {
      const c = content as ReturnType<typeof scheduleContent>;
      // Nobody on it, and switched off: who it goes to is chosen here.
      const row = await schedules.create(
        { pageId: c.pageId, name: c.name, schedule: { ...c.schedule, timezone: input.timezone }, recipients: [], format: c.format as 'pdf' | 'png', enabled: false, nextRunAt: null, createdBy },
        at,
      );
      return row.id;
    },
    rewrite: async (id, _entry, content) => {
      const c = content as ReturnType<typeof scheduleContent>;
      const before = await schedules.findById(id);
      if (before === null) return;
      // Its zone and its switch stay; a schedule switched on runs by the new times.
      const next = { ...c.schedule, timezone: before.schedule.timezone };
      await schedules.update(id, { name: c.name, pageId: c.pageId, format: c.format as 'pdf' | 'png', schedule: next, nextRunAt: before.enabled ? nextRunAtOf(next, at ?? Date.now()) : null }, at);
    },
    remove: async (id) => void (await schedules.remove(id)),
  };
  return { report, layout, schedule };
}

/** A payable table's mapping in the payments screen's words: every column by its name here. */
function storedMapping(payable: SavedPayable, realId: (ref: string) => string | null): PayableMapping | { reason: string } {
  const payments = payable.payments;
  let kept: PayableMapping['payments'] = { kind: 'kept' };
  if (payments.kind === 'table') {
    const table = realId(payments.table);
    if (table === null) return { reason: `"${payments.table}" is not a table the install made` };
    kept = {
      kind: 'table',
      table,
      link: payments.link,
      amount: payments.amount,
      method: { column: payments.method.column, values: { ...payments.method.values } },
      note: payments.note ?? null,
      voided: payments.voided ?? null,
      reference: payments.reference,
      refunded: payments.refunded ?? null,
      amountUnit: payments.amountUnit ?? 'units',
      date: payments.date ?? null,
      ...(payments.paidAt === undefined ? {} : { paidAt: payments.paidAt }),
      ...(payments.provider === undefined ? {} : { provider: payments.provider }),
      ...(payments.approvalCode === undefined ? {} : { approvalCode: payments.approvalCode }),
      ...(payments.last4 === undefined ? {} : { last4: payments.last4 }),
      ...(payments.currency === undefined ? {} : { currency: payments.currency }),
      ...(payments.refundedElsewhere === undefined ? {} : { refundedElsewhere: payments.refundedElsewhere }),
      ...(payments.tip === undefined ? {} : { tip: payments.tip }),
      ...(payments.country === undefined ? {} : { country: payments.country }),
      ...(payments.fee === undefined ? {} : { fee: payments.fee }),
      ...(payments.receipt === undefined ? {} : { receipt: payments.receipt }),
    };
    // Dated money events (LA21): their table by its name here.
    if (payments.events !== undefined) {
      const events = realId(payments.events.table);
      if (events === null) return { reason: `"${payments.events.table}" is not a table the install made` };
      kept = { ...kept, events: { ...payments.events, table: events } };
    }
  }
  // Refunds kept as the app's own rows, and the moves that refund by themselves: their tables by their names here.
  let refunds: PayableMapping['refunds'];
  if (payable.refunds?.model === 'rows') {
    const rows = payable.refunds;
    const table = realId(rows.table);
    if (table === null) return { reason: `"${rows.table}" is not a table the install made` };
    refunds = {
      model: 'rows',
      table,
      payment: rows.payment,
      amount: rows.amount,
      when: rows.when.map((condition) => ({ ...condition })),
      providerRef: rows.providerRef,
      state: rows.state,
      ...(rows.openIn === undefined ? {} : { openIn: rows.openIn }),
      ...(rows.auto === undefined ? {} : { auto: { values: { ...rows.auto.values } } }),
    };
  } else if (payable.refunds !== undefined) refunds = { model: 'column' };
  let refundOn: PayableMapping['refundOn'];
  if (payable.refundOn !== undefined) {
    const on = payable.refundOn;
    const settingOf = (ref: { table: string; column: string }): { table: string; column: string } | null => {
      const table = realId(ref.table);
      return table === null ? null : { table, column: ref.column };
    };
    const toggle = on.switch === undefined ? undefined : settingOf(on.switch);
    const hours = on.before === undefined ? undefined : settingOf(on.before.hours);
    if (toggle === null || hours === null) return { reason: 'a refund setting is not in a table the install made' };
    refundOn = {
      moves: on.moves.map((move) => ({ ...(move.from === undefined ? {} : { from: [...move.from] }), to: move.to, by: [...move.by] })),
      ...(on.amount === undefined ? {} : { amount: { column: on.amount.column } }),
      ...(toggle === undefined ? {} : { switch: toggle }),
      ...(hours === undefined || on.before === undefined ? {} : { before: { column: on.before.column, hours, ...(on.before.binds === undefined ? {} : { binds: on.before.binds }) } }),
    };
  }
  let withdraw: PayableMapping['withdraw'];
  if (payable.withdraw !== undefined) {
    const w = payable.withdraw;
    const table = realId(w.table);
    if (table === null) return { reason: `"${w.table}" is not a table the install made` };
    withdraw = {
      table,
      link: w.link,
      within: { days: w.within.days, from: w.within.from },
      refund: w.refund,
      ...(w.kept === undefined ? {} : { kept: w.kept }),
      ...(w.noRight === undefined ? {} : { noRight: { column: w.noRight.column, filled: true as const } }),
      state: { column: w.state.column, to: w.state.to },
    };
  }
  let currency: PayableMapping['currency'];
  if ('setting' in payable.currency) {
    const settings = realId(payable.currency.setting.table);
    if (settings === null) return { reason: `"${payable.currency.setting.table}" is not a table the install made` };
    currency = { setting: { table: settings, column: payable.currency.setting.column } };
  } else currency = { ...payable.currency };
  const status = payable.status;
  return {
    label: payable.label ?? null,
    amount: { column: payable.amount.column, unit: payable.amount.unit ?? null },
    currency,
    due: payable.due === undefined ? null : { column: payable.due.column },
    payments: kept,
    status:
      status === undefined
        ? null
        : {
            column: status.column,
            paid: status.paid,
            refunded: status.refunded ?? null,
            ...(status.from === undefined ? {} : { from: [...status.from] }),
            ...(status.refundedFrom === undefined ? {} : { refundedFrom: [...status.refundedFrom] }),
            ...(status.set === undefined ? {} : { set: { ...status.set } }),
          },
    customerEmail: payable.customerEmail ?? null,
    customerCountry: payable.customerCountry ?? null,
    pageFields: [...(payable.pageFields ?? [])],
    ...(payable.payableWhen === undefined ? {} : { payableWhen: payable.payableWhen.map((condition) => ({ ...condition })) }),
    ...(payable.returnTo === undefined ? {} : { returnTo: payable.returnTo }),
    ...(payable.receipt === undefined ? {} : { receipt: payable.receipt }),
    ...(payable.onlyOnline === undefined ? {} : { onlyOnline: payable.onlyOnline }),
    ...(payable.recordBy === undefined ? {} : { recordBy: payable.recordBy }),
    ...(payable.instantOnly === undefined ? {} : { instantOnly: payable.instantOnly === true ? true : { where: payable.instantOnly.where.map((condition) => ({ ...condition })) } }),
    ...(refunds === undefined ? {} : { refunds }),
    ...(refundOn === undefined ? {} : { refundOn }),
    ...(withdraw === undefined ? {} : { withdraw }),
  };
}

/**
 * What of a mapping switches the payments off when an update changes it. Who may write a payment down by hand
 * (`recordBy`) and which mail is the receipt (`receipt`) are not among it: they move no money anywhere else, and
 * customers would find the pay page shut for them.
 */
const whereMoneyGoes = ({ recordBy: _recordBy, receipt: _receipt, ...rest }: Pick<PayableMapping | ShapePayableMapping, 'recordBy' | 'receipt'>): unknown => rest;

async function installPayments(payments: SavedPayments | undefined, input: InstallSavedPartsInput, result: SavedPartsResult): Promise<void> {
  const { meta, connectionId } = input;
  const profiles = payableProfilesRepo(meta);
  const owned = (await profiles.list(connectionId)).filter((profile) => profile.ownerApp === input.manifest.key);
  const keep = new Set<string>();
  // A file made on an Adminium is the owner's own set-up, switched on as it was; a catalog app's payables arrive
  // switched off, on tables the app made itself, for someone who manages payments to switch on.
  const local = input.manifest.publisher.id === 'local';
  const made = local ? null : new Map((await appTablesRepo(meta).forInstall(connectionId, input.manifest.key)).map((record) => [record.ref, record]));
  const ownTable = (ref: string): string | null => {
    if (made === null) return null;
    const record = made.get(ref);
    if (record === undefined) return `"${ref}" is not a table this app made`;
    // A table shared with another app, or one made by hand and taken over, is not the app's to take payments into.
    return record.state === 'created' ? null : `"${ref}" is ${record.state === 'shared' ? 'shared with another app' : 'not one the app made'}: no payments are taken into it`;
  };
  const currency = local ? null : ((await connectionTenantConfig(meta, connectionId))?.currency ?? null);
  let changed = false;
  // A payable this version cannot set up, on a table the app's earlier version made payable: its profile stays (it
  // guards the payments already taken there) and goes off, for someone who manages payments to look at.
  const keepOff = async (table: string | null): Promise<void> => {
    const earlier = table === null ? undefined : owned.find((profile) => profile.tableName === table);
    if (earlier === undefined) return;
    keep.add(earlier.id);
    if (earlier.enabled) {
      await profiles.update(earlier.id, { enabled: false }, input.at);
      changed = true;
    }
  };
  for (const payable of payments?.payables ?? []) {
    const name = `payable:${payable.table}`;
    const table = input.realId(payable.table);
    if (table === null) {
      result.skipped.push({ entry: name, reason: `"${payable.table}" is not a table the install made` });
      continue;
    }
    const notOwn = ownTable(payable.table) ?? (isShapePayable(payable) || payable.payments.kind !== 'table' ? null : ownTable(payable.payments.table));
    if (notOwn !== null) {
      result.skipped.push({ entry: name, reason: notOwn });
      await keepOff(table);
      continue;
    }
    let mapping: PayableMapping | ShapePayableMapping | { reason: string };
    if (isShapePayable(payable)) {
      mapping = {
        kind: 'shape',
        ...(payable.returnTo === undefined ? {} : { returnTo: payable.returnTo }),
        ...(payable.receipt === undefined ? {} : { receipt: payable.receipt }),
        ...(payable.onlyOnline === undefined ? {} : { onlyOnline: payable.onlyOnline }),
        ...(payable.recordBy === undefined ? {} : { recordBy: payable.recordBy }),
      };
    } else {
      mapping = storedMapping(payable, input.realId);
      // Checked as the payments screen checks a person's mapping, against the tables the install made.
      if (!('reason' in mapping) && !local && input.model !== undefined && input.model !== null) {
        const parsed = payableMappingSchema.parse(mapping);
        const issues = payableIssues({ model: input.model, tableId: table, mapping: parsed, connectionCurrency: currency });
        // The connection's currency may be set after the install: that one is the owner's to give, not a fault of the app.
        // A column the app declares as money is one Adminium made for money, whatever SQLite reads it back as (`real`).
        const declaredMoney = new Set(
          (input.manifest.kind === 'app' ? (input.manifest.requiredSchema?.tables ?? []) : []).flatMap((one) =>
            one.columns.filter((column) => column.type === 'decimal' || column.type === 'money').map((column) => column.ref),
          ),
        );
        const faults = issues.filter(
          (issue) => !(issue.code === 'NO_CURRENCY' && issue.path === 'currency') && !(issue.code === 'NOT_A_MONEY_COLUMN' && issue.column !== null && declaredMoney.has(issue.column)),
        );
        if (faults.length > 0) mapping = { reason: faults.map((issue) => `${issue.path}: ${issue.code}${issue.column === null ? '' : ` (${issue.column})`}`).join('; ') };
      }
    }
    if ('reason' in mapping) {
      result.skipped.push({ entry: name, reason: mapping.reason });
      await keepOff(table);
      continue;
    }
    const here = await profiles.byTable(connectionId, table);
    if (here !== null && here.ownerApp !== input.manifest.key) {
      result.skipped.push({ entry: name, reason: `"${payable.table}" is payable already, set up here by hand: it is left as it is` });
      continue;
    }
    if (here === null) {
      const madeProfile = await profiles.create({ connectionId, tableName: table, mapping, ownerApp: input.manifest.key, createdBy: input.createdBy, enabled: local }, input.at);
      if (madeProfile !== null) keep.add(madeProfile.id);
      result.written.push(name);
      continue;
    }
    keep.add(here.id);
    // The mapping is the app's; whether the table takes payments is the owner's switch — and an app's update that
    // changes where its money goes switches it off, for someone who manages payments to look at and switch on again.
    const before = here.shape ?? here.mapping;
    if (hashOf(before) !== hashOf(mapping)) {
      const off = !local && here.enabled && hashOf(whereMoneyGoes(before ?? {})) !== hashOf(whereMoneyGoes(mapping));
      await profiles.update(here.id, { mapping, ...(off ? { enabled: false } : {}) }, input.at);
      if (off) changed = true;
      // The payments stay on, so who may write one down by hand is told instead of asked.
      const wider = local ? null : recordByWider(before?.recordBy, mapping.recordBy);
      if (wider !== null) result.recordBy.push({ table, ...wider });
    }
    result.written.push(name);
  }
  for (const profile of owned) {
    if (keep.has(profile.id)) continue;
    await profiles.remove(profile.id);
    result.removed.push(`payable:${profile.tableName}`);
  }
  if (changed) {
    const app = input.manifest.name;
    await tellPaymentManagers(
      { meta, ...(input.at === undefined ? {} : { now: () => input.at! }) },
      {
        kind: 'payments.needs-look',
        about: `app-payables-changed:${connectionId}:${input.manifest.key}:${input.manifest.version}`,
        actionUrl: '/studio/payments',
        words: () => ({
          title: { key: 'appPayablesChanged.title', fallback: '{app} was switched off for payments' },
          body: { key: 'appPayablesChanged.body', fallback: 'Its update changed how its payments are taken. Look at it in Payments and switch it on again.' },
          values: { app },
        }),
      },
    ).catch(() => 0);
  }
  if (result.recordBy.length > 0) {
    const app = input.manifest.name;
    await tellPaymentManagers(
      { meta, ...(input.at === undefined ? {} : { now: () => input.at! }) },
      {
        kind: 'payments.needs-look',
        about: `app-record-by-wider:${connectionId}:${input.manifest.key}:${input.manifest.version}`,
        actionUrl: '/studio/payments',
        words: () => ({
          title: { key: 'appRecordByWider.title', fallback: 'More people can record payments in {app}' },
          body: { key: 'appRecordByWider.body', fallback: 'Its update changed who may record a payment by hand. Online payments go on as before. Look at who holds which role, if you want fewer people to do it.' },
          values: { app },
        }),
      },
    ).catch(() => 0);
  }

  // The ways to pay and the pay page are the deployment's: only where none is set yet.
  const ways = paymentMethodsRepo(meta);
  const services = new Set(await paymentAddOnKeys({ manifests: manifestsRepo(meta, NO_SECRETS) }));
  for (const way of payments?.ways ?? []) {
    const name = `way:${way.source}/${way.method}`;
    if (way.source !== MANUAL_SOURCE && !services.has(way.source)) {
      result.skipped.push({ entry: name, reason: `"${way.source}" is not a payment service installed here` });
      continue;
    }
    if ((await ways.find(way.source, way.method)) !== null) continue;
    // A bank transfer with no account says nothing to pay into: it waits, switched off, for the owner's account.
    const enabled = way.source === MANUAL_SOURCE && way.method === 'bank-transfer' ? false : (way.enabled ?? true);
    await ways.put(
      {
        source: way.source,
        method: way.method,
        label: way.label === undefined ? null : { ...way.label },
        enabled,
        rules: { ...NO_RULES, countries: [...(way.rules?.countries ?? [])], currencies: [...(way.rules?.currencies ?? [])], min: way.rules?.min ?? null, max: way.rules?.max ?? null },
        details: null,
        position: way.position ?? 0,
      },
      input.at,
    );
    result.written.push(name);
  }
  const page = payments?.payPage;
  if (page !== undefined) {
    const docs = paymentSettingsRepo(meta);
    if ((await docs.get(PAY_PAGE_DOC, payPageSchema)) === null) {
      const appName = await settingsRepo(meta).get('branding.appName');
      const shopName = page.shopName ?? ((await businessName(meta)) || (typeof appName === 'string' ? appName : 'Adminium'));
      await docs.set(PAY_PAGE_DOC, payPageSchema, { shopName, logoFileId: null, contactEmail: null, contactPhone: null, shopCountry: page.shopCountry ?? null, showLines: page.showLines ?? false }, input.at);
      result.written.push('pay-page');
    }
  }
}

/** What the owner gives the payments after the install: each service's keys, the bank account a transfer pays into. */
function paymentItems(payments: SavedPayments | undefined, manifest?: Pick<Manifest, 'key' | 'publisher'>): AfterInstallItem[] {
  const out: AfterInstallItem[] = [];
  // An app's payables arrive switched off: someone who manages payments switches the app on.
  if (manifest !== undefined && manifest.publisher.id !== 'local' && (payments?.payables ?? []).length > 0) out.push({ kind: 'payments-switch', item: manifest.key, field: 'enabled' });
  const services = new Set((payments?.ways ?? []).filter((way) => way.source !== MANUAL_SOURCE).map((way) => way.source));
  for (const source of [...services].sort()) out.push({ kind: 'payment-key', item: source, field: 'keys' });
  if ((payments?.ways ?? []).some((way) => way.source === MANUAL_SOURCE && way.method === 'bank-transfer')) out.push({ kind: 'bank-account', item: `${MANUAL_SOURCE}/bank-transfer`, field: 'details.accounts' });
  return out;
}

/**
 * What the owner will fill in after an install of the file's parts, read
 * from the file alone, for the review: who each schedule goes to (a file
 * names nobody), the keys of each payment service, a bank account, and the
 * slot each document is mailed to.
 */
export function plannedAfterInstallOfParts(manifest: Manifest): AfterInstallItem[] {
  const parts = partsOf(manifest);
  const out: AfterInstallItem[] = (parts.scheduledReports ?? []).map((entry) => ({ kind: 'recipients' as const, item: entry.key, field: 'recipients' }));
  out.push(...paymentItems(parts.payments, manifest));
  for (const entry of manifest.kind === 'app' ? (manifest.documents ?? []) : []) {
    // A slot always arrives empty: where it is mailed is chosen here.
    if (entry.deliver?.emailSlot !== undefined) out.push({ kind: 'delivery', item: `${entry.table}/${entry.kind}`, field: 'deliver.emailSlot' });
  }
  return out;
}

/**
 * Makes (install) or brings up to date (update) what the file carries of
 * these parts, on the install's connection. Idempotent.
 */
export async function installSavedParts(input: InstallSavedPartsInput): Promise<SavedPartsResult | undefined> {
  const parts = partsOf(input.manifest);
  const records = await appPartsRepo(input.meta).list(input.manifestId);
  const owned = (await payableProfilesRepo(input.meta).list(input.connectionId)).some((profile) => profile.ownerApp === input.manifest.key);
  const memberships = input.manifest.kind === 'app' && (input.manifest.memberships ?? []).length > 0;
  const membersHere = (await membershipsRepo(input.meta).settingsOfApp(input.connectionId, input.manifest.key)).length > 0;
  if (parts.reports === undefined && parts.invoiceLayouts === undefined && parts.scheduledReports === undefined && parts.payments === undefined && records.length === 0 && !owned && !memberships && !membersHere) return undefined;

  const result: SavedPartsResult = { written: [], kept: [], removed: [], skipped: [], afterInstall: [], recordBy: [] };
  const pageIds = new Map((await pagesRepo(input.meta).listByManifest(input.manifestId)).map((page) => [page.slug, page.id]));
  const write = writers(input, pageIds);
  const pictured = async <E extends { body: Record<string, unknown> }>(entries: readonly E[]): Promise<E[]> =>
    await Promise.all(entries.map(async (entry) => ({ ...entry, body: await withPackagePictures(entry.body, input.readPackageFile) })));
  await syncParts(await pictured(parts.reports ?? []), write.report, records, input, result);
  await syncParts(await pictured(parts.invoiceLayouts ?? []), write.layout, records, input, result);
  await syncParts(parts.scheduledReports ?? [], write.schedule, records, input, result);
  await installPayments(parts.payments, input, result);
  // An app's memberships, paid through its period payable: after the payables, which they need.
  const members = await installMemberships({ meta: input.meta, manifest: input.manifest, connectionId: input.connectionId, realId: input.realId, payables: { written: result.written, skipped: result.skipped }, at: input.at });
  result.written.push(...members.written);
  result.removed.push(...members.removed);
  result.skipped.push(...members.skipped);

  // Who each schedule goes to is chosen here.
  for (const record of await appPartsRepo(input.meta).list(input.manifestId, 'scheduled-report')) {
    const row = await scheduledReportsRepo(input.meta).findById(record.targetId);
    if (row !== null && row.recipients.length === 0) result.afterInstall.push({ kind: 'recipients', item: record.partKey, field: 'recipients' });
  }
  result.afterInstall.push(...paymentItems(parts.payments, input.manifest));
  return result;
}

/** The uninstall's half: every unchanged report, layout and schedule the install made, and its payable tables. Ways to pay and the pay page stay. */
export async function removeSavedParts(meta: MetaDb, manifestId: string, connectionId: string | null, appKey: string): Promise<SavedPartsResult> {
  const result: SavedPartsResult = { written: [], kept: [], removed: [], skipped: [], afterInstall: [], recordBy: [] };
  const write = writers({ meta, manifest: { kind: 'app' } as Manifest, manifestId, connectionId: connectionId ?? '', realId: () => null, timezone: 'UTC', createdBy: null }, new Map());
  const byKind = { report: write.report, 'invoice-layout': write.layout, 'scheduled-report': write.schedule } as const;
  for (const record of await appPartsRepo(meta).list(manifestId)) {
    await letGo(record, byKind[record.kind] as PartWriter<{ key: string }>, meta, result);
  }
  if (connectionId !== null) {
    const profiles = payableProfilesRepo(meta);
    for (const profile of (await profiles.list(connectionId)).filter((one) => one.ownerApp === appKey)) {
      await profiles.remove(profile.id);
      result.removed.push(`payable:${profile.tableName}`);
    }
  }
  result.removed.push(...(await removeMemberships(meta, connectionId, appKey)));
  return result;
}

/** What the owner chooses of the app's documents after the install: the slot a document is mailed to. */
export function deliveryItems(manifest: Manifest, profiles: readonly DocumentProfile[], realId: (ref: string) => string | null): AfterInstallItem[] {
  const out: AfterInstallItem[] = [];
  for (const entry of manifest.kind === 'app' ? (manifest.documents ?? []) : []) {
    if (entry.deliver?.emailSlot === undefined) continue;
    const table = realId(entry.table);
    const profile = profiles.find((one) => one.table === table && one.kind === entry.kind && one.addOnKey === entry.addOn);
    if (profile === undefined) continue;
    const slot = (profile.deliver as { emailSlot?: string | null }).emailSlot;
    if (slot === null || slot === undefined || slot === '') out.push({ kind: 'delivery', item: `${entry.table}/${entry.kind}`, field: 'deliver.emailSlot' });
  }
  return out;
}
