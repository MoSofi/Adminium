// SPDX-License-Identifier: AGPL-3.0-only
/**
 * BRINGING PEOPLE IN FROM A FILE, AT THE APP'S PEOPLE DOOR.
 *
 * - `POST /apps/:key/people/import`: an uploaded file (`POST /imports/upload`)
 *   and how its headers map to the app's tables (`"<header>": "<table>.<column>"`).
 *   The mapping is checked, the whole file is read once (pass 1), and the
 *   import is kept in `adminium_imports`, its `tableName` the person table and
 *   the install it follows in `options.people`.
 * - `GET /apps/:key/people/import/:id/preview`: what running it would do with
 *   each line, judged again as the importer's roles stand now. It writes nothing.
 *
 * Both ask `people:<grantKey>:manage` of the install, the read of its table of
 * people, and `create` on every table a line writes; and each table's own
 * create limits and read limits on the columns the file brings, as any import
 * does. An import is its requester's alone. A people import is never run or
 * previewed by the plain import routes, which would read it as one table.
 */
import { appTablesRepo, filesRepo, importsRepo, manifestsRepo, type DataImport, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { audited } from '../../audit/coverage.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { unmaskAllows } from '../../crud/mask.js';
import { assertImportReadable, readViewOf } from '../../crud/read-view.js';
import { rowLimitContextOf } from '../../crud/row-limit-context.js';
import { assertNotPrivate } from '../../crud/row-limit.js';
import { parseCsv } from '../../data-io/csv.js';
import { ConflictError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import type { FileStore } from '../../files/store.js';
import type { PeopleDoor } from '../../people-accounts/guard.js';
import {
  PEOPLE_IMPORT_MAX_LINES,
  keyLookupOf,
  passOne,
  peopleImportShape,
  personRecords,
  resolvePeopleMapping,
  sameKeyOf,
  storedMappingOf,
  type PassOneResult,
  type PeopleImportShape,
} from '../../people-accounts/import-plan.js';
import type { PeopleDeps, PersonTable } from '../../people-accounts/service.js';
import { assertImportCreatable, createLimitOf } from '../../rbac/update-limits.js';
import { doorKey, peopleDoorFor } from './door.js';

export interface PeopleImportDeps extends PeopleDeps {
  manager: Pick<ConnectionManager, 'data' | 'mustFind'>;
  storage: FileStore;
}

const doorParams = z.object({ key: doorKey });
const importParams = z.object({ key: doorKey, id: z.string().min(1).max(64) });

const createBody = z
  .object({
    fileId: z.string().min(1).max(64),
    /** Each header of the file to `<table>.<column>`, or null to leave it out. */
    mapping: z.record(z.string().min(1).max(200), z.string().min(3).max(200).nullable()).refine((one) => Object.keys(one).length <= 200, 'at most 200 headers'),
  })
  .strict();

const counts = z.object({ new: z.number(), here: z.number(), refused: z.number(), waiting: z.number() });
const createReply = z.object({ id: z.string(), report: z.object({ total: z.number(), counts }) });
const previewReply = z.object({
  total: z.number(),
  counts,
  lines: z.array(
    z.object({
      line: z.number(),
      outcome: z.enum(['new', 'here', 'refused', 'waiting']),
      reason: z.string().optional(),
      column: z.string().optional(),
      detail: z.string().optional(),
      lines: z.array(z.number()).optional(),
      waitingOn: z.number().optional(),
      key: z.string().optional(),
      row: z.string().optional(),
      manager: z.union([z.object({ line: z.number() }), z.object({ row: z.string() })]).optional(),
    }),
  ),
  /** The rows the run would make in each table a cell looks a row up in, by name. Filled by pass 2. */
  willCreate: z.record(z.string(), z.array(z.object({ name: z.string(), within: z.string().optional() }))),
});

export function peopleImportRoutes(deps: PeopleImportDeps): FastifyPluginAsyncZod {
  return async (app) => {
    const meta: MetaDb = deps.meta;
    const manifests = manifestsRepo(meta, { encrypt: (value) => value, decrypt: (value) => value });
    const imports = importsRepo(meta);
    const files = filesRepo(meta);
    const actorOf = (request: FastifyRequest): string => (request.user as { id: string }).id;

    async function readFileText(fileId: string, actorId: string): Promise<string> {
      const upload = await files.findById(fileId);
      if (upload === null || upload.kind !== 'import' || upload.deletedAt !== null) throw new NotFoundError(`Upload ${fileId} not found.`);
      if (upload.uploadedBy !== actorId) throw new ForbiddenError('You can only import files you uploaded.', 'FORBIDDEN', {});
      const stream = await deps.storage.read(upload);
      stream.setEncoding('utf8');
      let text = '';
      for await (const chunk of stream) text += chunk as string;
      return text;
    }

    /** The door, its block, and everything that refuses the import as a whole. */
    async function shapeFor(door: PeopleDoor, person: PersonTable): Promise<PeopleImportShape> {
      const names = await appTablesRepo(meta).realNames(person.connectionId, door.install.row.manifestKey);
      const shape = peopleImportShape(door.install.document, person.view, names);
      if (shape === null) throw new NotFoundError('This app brings in no people from a file.');
      if ((await deps.manager.mustFind(person.connectionId)).readOnly) {
        throw new ForbiddenError('This connection is read-only — Adminium never writes to it.', 'READ_ONLY_MODE', { connectionId: person.connectionId });
      }
      for (const ref of [shape.block.root, ...(shape.block.parts ?? []).map((part) => part.table)]) assertNotPrivate(shape.tables.get(ref)!, 'no file is brought in to it');
      return shape;
    }

    /** The whole file read and judged, as the importer's roles stand now. */
    async function judge(request: FastifyRequest, person: PersonTable, shape: PeopleImportShape, fileId: string, asked: Readonly<Record<string, string | null>>) {
      const rows = parseCsv(await readFileText(fileId, actorOf(request)));
      const header = rows[0];
      if (header === undefined) throw new ValidationFailedError('The file is empty.', {});
      const records = personRecords(rows.slice(1));
      if (records.length === 0) throw new ValidationFailedError('There are no people in the file.', {});
      if (records.length > PEOPLE_IMPORT_MAX_LINES) {
        throw new ValidationFailedError(`A file brings in at most ${String(PEOPLE_IMPORT_MAX_LINES)} people at a time.`, { reason: 'TOO_MANY_LINES', lines: records.length, max: PEOPLE_IMPORT_MAX_LINES });
      }
      const mapping = resolvePeopleMapping(shape, header, asked);

      // Every table a line writes: the person's, and each part the file fills.
      const permissions = await app.rbac.resolve(request);
      const readView = readViewOf(person.view, permissions);
      const written = new Set([shape.block.root, ...mapping.cells.filter((cell) => cell.kind !== 'within').map((cell) => cell.table)]);
      for (const ref of written) {
        const table = shape.tables.get(ref)!;
        const permission = `table:${person.connectionId}:${table.id}:create`;
        if (!(await request.can(permission))) throw new ForbiddenError('You may not add rows to a table this file fills.', 'TABLE_FORBIDDEN', { permission });
        const columns = mapping.cells.filter((cell) => cell.table === ref && cell.kind !== 'within').map((cell) => ({ to: cell.column }));
        assertImportReadable(readView, table.id, columns, null, null, unmaskAllows(permissions, person.connectionId, table.id));
        assertImportCreatable(createLimitOf(permissions, person.connectionId, table.id), table.id, columns);
      }

      const reach = await rowLimitContextOf(meta, permissions, person.connectionId, person.view.model);
      const result = await passOne({
        shape,
        mapping,
        records,
        sameKey: sameKeyOf(person, shape.root),
        lookup: keyLookupOf(person, shape.root, reach),
      });
      return { mapping, result };
    }

    const reportOf = (result: PassOneResult) => ({ total: result.total, counts: result.counts });

    app.post(
      '/apps/:key/people/import',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door', audit: audited('rbac') },
        schema: { params: doorParams, body: createBody, response: { 201: createReply } },
      },
      async (request, reply) => {
        const { door, person } = await peopleDoorFor(deps, manifests, request, request.params.key);
        const shape = await shapeFor(door, person);
        const { mapping, result } = await judge(request, person, shape, request.body.fileId, request.body.mapping);
        const row = await imports.create({
          connectionId: person.connectionId,
          tableName: shape.root.id,
          requestedBy: actorOf(request),
          fileId: request.body.fileId,
          mapping: mapping.stored,
          options: { mode: 'insert', people: { installId: door.install.row.id } },
        });
        await imports.markReady(row.id, { total: result.total });
        await app.rbac.audit(request, {
          category: 'data',
          action: 'people.import.create',
          connectionId: person.connectionId,
          changes: { after: { importId: row.id, install: door.install.row.id, table: shape.root.id, ...reportOf(result) } },
        });
        return reply.status(201).send({ id: row.id, report: reportOf(result) });
      },
    );

    app.get(
      '/apps/:key/people/import/:id/preview',
      {
        onRequest: app.requireAuth,
        config: { audience: 'staff', rateLimitBucket: 'people-door' },
        schema: { params: importParams, response: { 200: previewReply } },
      },
      async (request) => {
        const { door, person } = await peopleDoorFor(deps, manifests, request, request.params.key);
        const row: DataImport | null = await imports.findById(request.params.id);
        // Its requester's alone, and only at the door of the install it follows.
        if (row === null || row.requestedBy !== actorOf(request) || row.options.people?.installId !== door.install.row.id) throw new NotFoundError(`Import ${request.params.id} not found.`);
        if (row.status !== 'ready') throw new ConflictError(`Import is ${row.status}.`, 'CONFLICT', { status: row.status });
        const shape = await shapeFor(door, person);
        const { result } = await judge(request, person, shape, row.fileId, storedMappingOf(row));
        const willCreate: Record<string, { name: string; within?: string }[]> = {};
        for (const one of shape.block.findOrCreate ?? []) {
          willCreate[one.table] = [];
          if (one.within !== undefined) willCreate[one.within.table] = [];
        }
        return { ...reportOf(result), lines: result.lines, willCreate };
      },
    );
  };
}
