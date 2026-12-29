// SPDX-License-Identifier: MIT
/**
 * What a visitor of a public demo may do: everything else that is not a read
 * is refused (`demo/visitors.ts`), so a route added later is locked until it
 * is put here on purpose.
 *
 *   copy   it changes something: a visitor with no copy gets one first;
 *   read   it only reads, sent as a POST: it works on what is there.
 *
 * Patterns are the ROUTE's own (`request.routeOptions.url`), never the path
 * somebody typed: a parameter is `:`, and `/**` ends one that stands for all
 * below it.
 *
 * Not here on purpose: whatever changes the setup, asks an AI, calls another
 * service, brings in packages, or reaches a person outside (campaigns, texts,
 * invitations); the doors other services call (`/m/…`, `/x/connect/…`); and
 * what a page sends by itself while somebody only looks (`/x/m`,
 * `/x/consent/visit`), which would make a copy for every passer-by.
 */
export type DemoUse = 'copy' | 'read';

const COPY: readonly string[] = [
  // Signing in and out. Changing a password is not: the accounts are everybody's.
  'POST /api/v1/auth/login',
  'POST /api/v1/auth/logout',
  // The person's own view of things.
  'PATCH /api/v1/me/prefs',
  'PUT /api/v1/me/views/:/layout',
  'DELETE /api/v1/me/views/:/layout',
  'POST /api/v1/me/notifications/:/read',
  'POST /api/v1/me/notifications/read-all',
  'POST /api/v1/onboarding/dismiss',
  // Records, their actions, and undoing.
  'POST /api/v1/data/**',
  'PATCH /api/v1/data/**',
  'DELETE /api/v1/data/**',
  // The desks some tables have: tickets, time off, reviews, quizzes.
  'POST /api/v1/desk/**',
  'DELETE /api/v1/desk/**',
  'POST /api/v1/leave/**',
  'DELETE /api/v1/leave/**',
  'POST /api/v1/reviews/:/:/:/delete',
  'PUT /api/v1/quiz-attempts/:/:/:/grades',
  // A record's files and papers.
  'POST /api/v1/files',
  'PATCH /api/v1/files/:',
  'DELETE /api/v1/files/:',
  'POST /api/v1/files/:/copy',
  'POST /api/v1/files/:/attach',
  'POST /api/v1/files/:/detach',
  'POST /api/v1/files/:/restore',
  'POST /api/v1/documents/render',
  'POST /api/v1/documents/:/void',
  'POST /api/v1/apps/:/documents/render',
  'POST /api/v1/apps/:/documents/check',
  'POST /api/v1/add-ons/:/documents/render',
  'POST /api/v1/exports',
  // Money kept by hand, and what a member's page asks for.
  'POST /api/v1/payments/record-payment',
  'POST /api/v1/payments/record-refund',
  'POST /api/v1/payments/refunds',
  'POST /api/v1/payments/memberships/action',
  'POST /api/v1/payments/memberships/request',
  'POST /api/v1/consent/record-consent',
  'POST /api/v1/consent/said-no',
  'POST /api/v1/consent/replied',
  // Conversations with customers.
  'POST /api/v1/chat/:/conversations/:/take',
  'POST /api/v1/chat/:/conversations/:/reply',
  'POST /api/v1/chat/:/conversations/:/close',
  'POST /api/v1/chat/:/conversations/:/reopen',
  'POST /api/v1/chat/:/conversations/:/enquiry',
  'POST /api/v1/chat/:/conversations/:/ticket',
  'POST /api/v1/chat/:/conversations/:/add',
  'POST /api/v1/chat/:/conversations/:/hand',
  'POST /api/v1/chat/:/available',
  // The customers' side, whole: orders, bookings, accounts, uploads.
  'POST /api/v1/public/**',
  'PUT /api/v1/public/**',
  'PATCH /api/v1/public/**',
  'DELETE /api/v1/public/**',
  // …and what the server draws itself: the pay page with its built-in test provider, a form, a chat, a site's form.
  'POST /pay/api/:/checkout',
  'POST /pay/api/demo/:',
  'POST /pay/api/demo/membership/:',
  'POST /pay/demo/manage/:/:',
  'POST /x/forms/api/:/answers',
  'POST /x/forms/api/:/files',
  'POST /x/sites/api/:/forms/:',
  'POST /x/chat/api/:/**',
  'POST /x/choice',
  'POST /surface-sign-out',
];

const READ: readonly string[] = [
  'POST /api/v1/widget-data/query',
  'POST /api/v1/widget-data/batch',
  'POST /api/v1/widget-data/link-filters',
  'POST /api/v1/files/resolve',
  'POST /api/v1/exports/preview',
  'POST /api/v1/consent/panel',
  'POST /api/v1/payments/panel',
  'POST /api/v1/payments/panel/rows',
  'POST /api/v1/payments/links/current',
  'POST /api/v1/payments/memberships/preview',
  'POST /api/v1/analytics/overview',
  'POST /api/v1/analytics/boards/:/figures',
  'POST /api/v1/data/:/:/dry-run',
  'POST /api/v1/data/:/:/:/dry-run',
  'POST /api/v1/public/picture-links/:',
  'POST /api/v1/public/records/:/dry-run',
  'POST /api/v1/public/records/:/:/dry-run',
];

export const DEMO_ALLOWED: ReadonlyMap<string, DemoUse> = new Map<string, DemoUse>([...COPY.map((entry) => [entry, 'copy'] as const), ...READ.map((entry) => [entry, 'read'] as const)]);

const PREFIXES = [...DEMO_ALLOWED].filter(([entry]) => entry.endsWith('/**')).map(([entry, use]) => ({ start: entry.slice(0, -2), use }));

/** A route's pattern with its parameters unnamed: `/data/:connectionId/:table` is `/data/:/:`. */
const unnamed = (pattern: string): string => pattern.replace(/:[^/]+/g, ':');

/** What a write on `pattern` is to a demo, or null: refused. An exact entry wins over one ending in `/**`. */
export function demoUse(method: string, pattern: string | undefined): DemoUse | null {
  if (pattern === undefined) return null;
  const asked = `${method} ${unnamed(pattern)}`;
  return DEMO_ALLOWED.get(asked) ?? PREFIXES.find((prefix) => asked.startsWith(prefix.start))?.use ?? null;
}
