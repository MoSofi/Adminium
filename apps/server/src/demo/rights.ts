// SPDX-License-Identifier: MIT
/**
 * What a demo's accounts may not do, whatever their roles say. The routes are
 * closed already (`allowed.ts`); without the right as well, the dashboard
 * offers no editor that would end in a refusal, and a screen that reads the
 * setup answers as it does for anybody without that right.
 *
 * Kept: reading, and the work an owner does on records. Every other `system:`
 * right is withheld, so one added later is too.
 */
const KEPT: ReadonlySet<string> = new Set([
  'system:audit:read',
  'system:exports:manage',
  'system:files:manage',
  'system:jobs:read',
  'system:payments:view',
  'system:payments:refund',
  'system:texts:read',
  'system:analytics:view',
  'system:reviews:delete',
]);

/** Whether a public demo withholds `permission` from everybody. */
export function demoWithholds(permission: string): boolean {
  return (permission.startsWith('system:') && !KEPT.has(permission)) || /^page:.*:edit$/.test(permission);
}
