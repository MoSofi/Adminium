// SPDX-License-Identifier: MIT
/**
 * A REQUEST THAT WRITES IS ONE SAVE: what it asks the meta store about the
 * database (its schema, what is installed, whose a table is, its time zone) is
 * read once and kept for at most a second, however many rows it writes and
 * tells of (`keptRead` in `@adminium/meta`).
 *
 * Hooked on `preHandler`, after the body was read: a hook that runs before it
 * loses its place while the body comes in.
 */
import { withKeptReads } from '@adminium/meta';
import type { FastifyInstance } from 'fastify';

export function keepReadsWhileSaving(app: Pick<FastifyInstance, 'addHook'>): void {
  app.addHook('preHandler', (request, _reply, done) => {
    if (request.method === 'GET' || request.method === 'HEAD' || request.method === 'OPTIONS') done();
    else withKeptReads(() => done());
  });
}
