// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A person's own figure alerts ("Alert me" on a figure), apart from managing automations:
 *
 *   GET    /api/v1/analytics/alerts            the person's own alerts, newest first (`?pageId=` narrows to a board)
 *   POST   /api/v1/analytics/alerts            one alert on a figure they can read, in their name
 *   DELETE /api/v1/analytics/alerts/:id        one of their own
 *
 * An alert is a rule (`trigger.kind: 'figure'`) with one step: a notice to that person only, by the channels they
 * chose (in Adminium, by email, or both). It is checked as the rule's saver at every check, under their grants and
 * their rows, as every figure rule is (`automations/figure-alerts.ts`): a figure they can no longer read pauses it.
 * It fires once each time the figure crosses, at most 10 times a day. Admin-made rules keep the automations routes.
 *
 * Saving reads the figure once as the person: a figure they may not read, or read only in part, is refused.
 */
import { automationsRepo, type Automation, type MetaDb } from '@adminium/meta';
import type { FastifyRequest } from 'fastify';
import type { FastifyPluginAsyncZod } from 'fastify-type-provider-zod';
import { z } from 'zod';

import { isOwnAlert } from '../../automations/figure-alerts.js';
import { nextTickFor } from '../../automations/schedule.js';
import { figureDescriptorOf } from '../../automations/trigger-table.js';
import type { ConnectionManager } from '../../connections/manager.js';
import { AppError, ForbiddenError, NotFoundError, ValidationFailedError } from '../../errors.js';
import { businessZone } from '../../notifications/notify.js';
import { tagRoutes } from '../../security/route-audience.js';
import { readDescriptorAs } from '../../widget-data/read-as.js';

export interface AnalyticsAlertsDeps {
  meta: MetaDb;
  manager: ConnectionManager;
  /** The automation scheduler's own "rules changed" (its next tick). */
  onRulesChanged?: (() => void | Promise<void>) | undefined;
}

/** How often a figure is checked: every 15 minutes, every hour, once a day. */
export const ALERT_EVERY_MINUTES = [15, 60, 1440] as const;
/** When a once-a-day alert is checked, in the business's zone. */
const DAILY_AT = '09:00';

const alertBody = z.object({
  /** The figure's title, as the card says it: the alert's name. */
  title: z.string().trim().min(1).max(100),
  connectionId: z.string().min(1).max(64),
  descriptor: z.record(z.string(), z.unknown()),
  crosses: z.enum(['above', 'below', 'change']),
  line: z.number().finite(),
  everyMinutes: z.union([z.literal(15), z.literal(60), z.literal(1440)]),
  by: z.object({ notice: z.boolean(), email: z.boolean() }),
  pageId: z.string().max(64).optional(),
  widgetId: z.string().max(128).optional(),
});

const alertView = z.object({
  id: z.string(),
  title: z.string(),
  connectionId: z.string(),
  crosses: z.enum(['above', 'below', 'change']),
  line: z.number(),
  everyMinutes: z.number(),
  by: z.object({ notice: z.boolean(), email: z.boolean() }),
  pageId: z.string().nullable(),
  widgetId: z.string().nullable(),
  enabled: z.boolean(),
  /** Why it stopped, when it did (it can no longer read the figure, or failed three times running). */
  paused: z.string().nullable(),
  /** When a crossing last told the person; null while it never has. */
  lastFiredAt: z.number().nullable(),
  createdAt: z.number(),
});
type AlertView = z.infer<typeof alertView>;

function userIdOf(request: FastifyRequest): string {
  const id = (request as unknown as { user?: { id?: string } | null }).user?.id ?? null;
  if (id === null) throw new ForbiddenError('An alert is set by a person signed in.', 'FORBIDDEN');
  return id;
}

/** A rule is a person's alert when it watches a figure, they saved it, and it tells only them. */
export function alertOf(rule: Automation, userId: string): AlertView | null {
  if (rule.trigger.kind !== 'figure' || !isOwnAlert(rule, userId)) return null;
  const node = rule.graph.nodes.find((one) => one.kind === 'action');
  const step = node?.kind === 'action' && node.action.kind === 'notification' ? node.action : null;
  if (step === null) return null;
  const schedule = rule.trigger.schedule;
  const everyMinutes = schedule.kind === 'interval' ? Number(schedule.everyMinutes) : 1440;
  return {
    id: rule.id,
    title: rule.name,
    connectionId: rule.trigger.connectionId,
    crosses: rule.trigger.crosses,
    line: rule.trigger.line,
    everyMinutes,
    by: step.by ?? { notice: true, email: false },
    pageId: rule.trigger.pageId ?? null,
    widgetId: rule.trigger.widgetId ?? null,
    enabled: rule.enabled,
    paused: rule.figureState?.paused ?? null,
    lastFiredAt: rule.figureState?.firedAt ?? null,
    createdAt: rule.createdAt,
  };
}

export function analyticsAlertsRoutes(deps: AnalyticsAlertsDeps): FastifyPluginAsyncZod {
  const { meta, manager } = deps;
  const rules = automationsRepo(meta);

  return async (app) => {
    tagRoutes(app, 'staff');

    app.get(
      '/analytics/alerts',
      { preHandler: [app.requireAuth], schema: { querystring: z.object({ pageId: z.string().max(64).optional() }), response: { 200: z.object({ data: z.array(alertView) }) } } },
      async (request) => {
        const userId = userIdOf(request);
        const mine = (await rules.list())
          .map((rule) => alertOf(rule, userId))
          .filter((alert): alert is AlertView => alert !== null && (request.query.pageId === undefined || alert.pageId === request.query.pageId));
        mine.sort((a, b) => b.createdAt - a.createdAt);
        return { data: mine };
      },
    );

    app.post('/analytics/alerts', { preHandler: [app.requireAuth], schema: { body: alertBody, response: { 201: z.object({ data: alertView }) } } }, async (request, reply) => {
      const userId = userIdOf(request);
      const body = request.body;
      if (!body.by.notice && !body.by.email) throw new ValidationFailedError('An alert tells you somehow: in Adminium, by email, or both.', { by: body.by });
      // Every 15 minutes or every hour; once a day is at 09:00 in the business's zone.
      const schedule =
        body.everyMinutes === 1440
          ? { kind: 'daily' as const, time: DAILY_AT, timezone: await businessZone(meta) }
          : { kind: 'interval' as const, everyMinutes: String(body.everyMinutes) as '15' | '60' };
      const trigger = {
        kind: 'figure' as const,
        connectionId: body.connectionId,
        descriptor: body.descriptor,
        crosses: body.crosses,
        line: body.line,
        schedule,
        ...(body.pageId === undefined ? {} : { pageId: body.pageId }),
        ...(body.widgetId === undefined ? {} : { widgetId: body.widgetId }),
      };
      // What it watches has to be one number (a change, one held against the period before)…
      const descriptor = figureDescriptorOf(trigger as never);
      // …that the person reads now, whole: read once as them, under their grants and rows.
      try {
        await readDescriptorAs(meta, manager, { userId, connectionId: body.connectionId, descriptor, at: new Date(app.rbac.now()) });
      } catch (error) {
        // A figure about one person is not the person's to read while the desk keeps figures to teams: said in its own words, which name the switch.
        if (error instanceof AppError && error.code === 'DESK_PER_PERSON_OFF') throw error;
        if (error instanceof AppError && (error.statusCode === 403 || error.statusCode === 404)) {
          throw new ForbiddenError('You cannot read this figure, so it cannot alert you.', 'FORBIDDEN', { connectionId: body.connectionId });
        }
        throw error;
      }
      const at = app.rbac.now();
      const rule = await rules.create(
        {
          connectionId: body.connectionId,
          name: body.title,
          description: null,
          trigger,
          graph: {
            version: 1,
            nodes: [
              { id: 'trigger', kind: 'trigger', title: body.title },
              {
                id: 'tell',
                kind: 'action',
                title: '',
                onError: false,
                action: { kind: 'notification', to: { users: [userId] }, title: body.title, body: null, by: body.by },
              },
            ],
          },
          enabled: true,
          timeSavedMinutes: null,
          nextRunAt: nextTickFor(schedule, at),
          createdBy: userId,
        },
        at,
      );
      await app.rbac.audit(request, { category: 'automation', action: 'automation.create', connectionId: rule.connectionId, changes: { after: { id: rule.id, name: rule.name, alert: true } } });
      await deps.onRulesChanged?.();
      return reply.status(201).send({ data: alertOf(rule, userId) as AlertView });
    });

    app.delete(
      '/analytics/alerts/:id',
      { preHandler: [app.requireAuth], schema: { params: z.object({ id: z.string().min(1).max(64) }), response: { 200: z.object({ data: z.object({ id: z.string() }) }) } } },
      async (request) => {
        const userId = userIdOf(request);
        const rule = await rules.findById(request.params.id);
        // Another person's rule, or a rule that is no alert, is not there for this person.
        if (rule === null || alertOf(rule, userId) === null) throw new NotFoundError('No such alert.', { id: request.params.id });
        await rules.remove(rule.id);
        await app.rbac.audit(request, { category: 'automation', action: 'automation.delete', connectionId: rule.connectionId, changes: { before: { id: rule.id, name: rule.name, alert: true } } });
        await deps.onRulesChanged?.();
        return { data: { id: rule.id } };
      },
    );
  };
}
