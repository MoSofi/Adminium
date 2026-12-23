// SPDX-License-Identifier: MIT
/**
 * Studio role gate: Studio routes require role ≥ Admin. Editors and viewers
 * keep the shell and get the `forbidden` system state inside the content
 * outlet — never a blank screen. (The server independently guards every
 * Studio API with `system:connections:manage` and friends.)
 */
import { useQuery, useSuspenseQuery } from '@tanstack/react-query';
import { lazy, Suspense, type ReactNode } from 'react';

import { bootstrapQuery, holdsSystemAction, type SystemAction } from '../app/bootstrap.js';
import { systemInfoQuery } from '../app/capabilities.js';
import { StatePage } from '../states/StatePage.js';

// The predicate itself lives in a leaf (`./studioAccess.js`) so a non-Studio
// surface can ask the question without importing this module's `StatePage`.
// Re-exported here because every existing caller reads it from the guard.
import { hasStudioAccess } from './studioAccess.js';

export { hasStudioAccess };

const DemoLocked = lazy(async () => ({ default: (await import('../demo/DemoLocked.js')).DemoLocked }));

/**
 * `requires` narrows the gate to the one `system:` key the surface's routes
 * check, for screens the Admin role alone does not open (Roles needs
 * `roles.manage`, API keys `api-keys.manage`). With it the role test is not
 * consulted at all: a custom role holding the key gets in, an Admin without it
 * gets the `forbidden` state rather than a page whose every request 403s.
 *
 * `refused` replaces that state for a surface that draws its own refusal, one
 * that names the grant it needs (Translations).
 */
export function StudioGuard({
  children,
  requires,
  alsoFor,
  refused,
}: {
  children: ReactNode;
  /** One key, or a list meaning ANY of them opens the screen (Payments: `payments.manage` or `payments.view`). */
  requires?: SystemAction | readonly SystemAction[];
  /** With no `requires`: the role test, or this key (the settings hub opens to a marketer holding `settings.manage`). */
  alsoFor?: SystemAction;
  /** What a person who may not open the screen reads instead of the `forbidden` state. */
  refused?: ReactNode;
}) {
  const { data: bootstrap } = useSuspenseQuery(bootstrapQuery());
  const demo = useQuery(systemInfoQuery()).data?.demo != null;
  const keys: readonly SystemAction[] | null = requires === undefined ? null : typeof requires === 'string' ? [requires] : requires;
  const allowed =
    keys === null ? hasStudioAccess(bootstrap.roles) || (alsoFor !== undefined && holdsSystemAction(bootstrap, alsoFor)) : keys.some((key) => holdsSystemAction(bootstrap, key));
  // On a public demo the setup is locked for everybody: the role test alone opens nothing, and the refusal says why.
  if (demo && (keys === null || !allowed)) {
    return (
      <Suspense fallback={null}>
        <DemoLocked />
      </Suspense>
    );
  }
  if (!allowed) {
    return refused ?? <StatePage stateId="forbidden" fullPage={false} />;
  }
  return <>{children}</>;
}
