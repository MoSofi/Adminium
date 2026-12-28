// SPDX-License-Identifier: MIT
/**
 * A public demo's requests (`ADMINIUM_DEMO_MODE`): each runs as its visitor,
 * and what a demo does not do is refused before anything else looks at it.
 *
 *  - The cookie {@link DEMO_COOKIE} finds the visitor's copy (`copies.ts`).
 *  - The first request that CHANGES something makes the copy, signing in
 *    among them: a guest's order must not land in the shop everybody sees.
 *    Looking around makes none. Where the demo's apps have addresses of their
 *    own (`ADMINIUM_DEMO_COOKIE_DOMAIN`), it is one copy on all of them.
 *  - A write that is not on the list (`allowed.ts`) is 403 `OFF_BY_OPERATOR`,
 *    question `setupWrites`, and makes no copy either.
 *
 * The context is entered again where Fastify leaves the request's own chain
 * (a body read from the socket, the answer finished).
 */
import { createHash } from 'node:crypto';

import type { FastifyInstance, FastifyRequest } from 'fastify';

import { OffByOperatorError } from '../trial/refuse.js';
import { demoUse } from './allowed.js';
import type { DemoBackground } from './background.js';
import { DemoSizeError, LIFE_MS, type DemoCopies } from './copies.js';
import type { DemoRouting, Visitor } from './routing.js';

export const DEMO_COOKIE = 'adminium_demo';

/** The end of a cookie's line that has it sent to every address under `domain`; none: to the one that set it. */
export const domainPart = (domain: string | undefined): string => (domain === undefined ? '' : `; Domain=${domain}`);

/** The cookie's name. Sent to every address of a domain, another demo there has to have one of its own. */
export function demoCookieName(origin: string | undefined, domain: string | undefined): string {
  return domain === undefined ? DEMO_COOKIE : `${DEMO_COOKIE}_${createHash('sha256').update(origin ?? '').digest('hex').slice(0, 8)}`;
}

/** What a copy that is full still does: signing in and out. */
const ALWAYS: ReadonlySet<string> = new Set(['/api/v1/auth/login', '/api/v1/auth/logout', '/surface-sign-out']);
const WRITE_METHODS: ReadonlySet<string> = new Set(['POST', 'PUT', 'PATCH', 'DELETE']);

declare module 'fastify' {
  interface FastifyRequest {
    /** A public demo's visitor; null: somebody with no copy yet. Undefined on any other server. */
    demoVisitor?: Visitor | null;
  }
}

export interface DemoVisitorsOptions {
  routing: DemoRouting;
  copies: DemoCopies;
  background: Pick<DemoBackground, 'wake' | 'known'>;
  /** The demo's public address: on https the cookie is sent over nothing else. */
  origin?: string | undefined;
  /** The domain the demo's addresses are under, or none: the cookie stays with one address. */
  domain?: string | undefined;
}

export function registerDemoVisitors(app: FastifyInstance, { routing, copies, background, origin, domain }: DemoVisitorsOptions): void {
  const name = demoCookieName(origin, domain);
  const cookieRe = new RegExp(`(?:^|;\\s*)${name}=([\\w-]{43})(?:;|$)`);
  const secure = origin?.startsWith('https:') === true;
  app.addHook('onRequest', (request, reply, done) => {
    const enter = (who: Visitor | null): void => {
      request.demoVisitor = who;
      routing.run(who, () => done());
    };
    const cookie = cookieRe.exec(request.headers.cookie ?? '')?.[1];
    const known = cookie === undefined ? null : copies.visitor(cookie);
    if (!WRITE_METHODS.has(request.method)) return enter(known);
    const use = demoUse(request.method, request.routeOptions.url);
    if (use === null) {
      request.demoVisitor = known;
      routing.run(known, () => done(new OffByOperatorError('setupWrites', 'demo-mode', 'This is a demo, so its setup cannot be changed.')));
      return;
    }
    if (known !== null && use === 'copy' && copies.isFull(known) && !ALWAYS.has(request.routeOptions.url ?? '')) {
      request.demoVisitor = known;
      routing.run(known, () => done(new DemoSizeError()));
      return;
    }
    if (known !== null || use === 'read') return enter(known);
    copies.make(request.ip).then(
      (made) => {
        void reply.header('set-cookie', `${name}=${made.cookie}${domainPart(domain)}; Path=/; Max-Age=${String(LIFE_MS / 1000)}; HttpOnly; SameSite=Lax${secure ? '; Secure' : ''}`);
        enter(made.visitor);
      },
      (error: unknown) => {
        request.demoVisitor = null;
        routing.run(null, () => done(error as Error));
      },
    );
  });

  const again = (request: FastifyRequest, go: () => void): void => {
    const who = request.demoVisitor ?? null;
    if (routing.current() === who) go();
    else routing.run(who, go);
  };
  app.addHook('preValidation', (request, _reply, done) => again(request, () => done()));
  app.addHook('onResponse', (request, _reply, done) => {
    // What a change queued is run soon after it; a visitor from before a restart may have something waiting.
    const who = request.demoVisitor ?? null;
    if (who !== null && (WRITE_METHODS.has(request.method) || !background.known(who))) background.wake(who);
    again(request, () => done());
  });
}
