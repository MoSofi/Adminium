// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The door the add-on host API publishes for the landing page canvas: the
 * Pages add-on mounts it inside its own page. The
 * canvas, the site renderer and the Designer's words load the first time one
 * mounts (its own chunk, `LandingCanvas`), so a page that never shows one
 * never pays for it.
 */
import { lazy, Suspense, type ReactNode } from 'react';
import type { AddOnLandingCanvasProps } from '@adminium/add-on-contracts/runtime';

const Canvas = lazy(async () => {
  const [{ LandingCanvas }, { designerMessagesReady }] = await Promise.all([import('../designer/canvas/landing/LandingCanvas.js'), import('../designer/designerMessages.js')]);
  await designerMessagesReady();
  return { default: LandingCanvas };
});

export function LandingCanvas(props: AddOnLandingCanvasProps): ReactNode {
  return (
    <Suspense fallback={null}>
      <Canvas {...props} />
    </Suspense>
  );
}
