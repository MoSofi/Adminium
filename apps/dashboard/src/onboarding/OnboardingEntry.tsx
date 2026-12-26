// SPDX-License-Identifier: MIT
/**
 * Onboarding entry: the proactive surfacing of the setup checklist for
 * admins. Mounted by StudioSettingsPage (/studio/settings) only — not
 * shell-global — so it never competes for attention on other routes.
 *
 * - Incomplete & not dismissed → a dismissible Banner ("Finish setting up…"),
 *   the "shows it for admins until complete" surface. Dismissal persists per
 *   user (server writes it to user prefs).
 * - Complete & not dismissed, with the time zone still the server's own guess
 *   and not this browser's → the same Banner asks about it instead.
 * - Dismissed, otherwise complete, or non-admin → nothing, permanently (no fallback
 *   "way back" affordance once dismissed).
 */

import { useNavigate } from '@tanstack/react-router';
import { Suspense, type ReactNode } from 'react';
import { Compass } from 'lucide-react';
import { Banner, Button } from '@adminium/ui';

import type { BootstrapData } from '../app/bootstrap.js';
import { t } from '../i18n/t.js';
import { useCommonWords } from '../i18n/commonWords.js';
import { timeZoneQuestion } from './timeZoneQuestion.js';
import { useOnboarding } from './useOnboarding.js';

export function OnboardingEntry({ bootstrap }: { bootstrap: BootstrapData }): ReactNode {
  const navigate = useNavigate();
  const { state, dismiss } = useOnboarding(bootstrap);

  // Nothing to surface: not an admin (query disabled → no data), still
  // loading, or dismissed.
  if (state === undefined || state.dismissed) return null;
  // Complete: only an open question about the time zone is still said.
  const askedZone = state.checklist.complete ? (timeZoneQuestion(state)?.server ?? null) : null;
  if (state.checklist.complete && askedZone === null) return null;

  // The banner's words load when there is a banner to draw, not with the first paint and not with a
  // settings page that shows none: the page round it is drawn meanwhile.
  return (
    <Suspense fallback={null}>
      <EntryBanner askedZone={askedZone} done={state.checklist.doneCount} total={state.checklist.totalCount} onDismiss={() => dismiss(true)} onContinue={() => void navigate({ to: '/welcome' })} />
    </Suspense>
  );
}

function EntryBanner({ askedZone, done, total, onDismiss, onContinue }: { askedZone: string | null; done: number; total: number; onDismiss: () => void; onContinue: () => void }): ReactNode {
  useCommonWords();
  return (
    <Banner
      tone="info"
      icon={<Compass />}
      onDismiss={onDismiss}
      dismissLabel={t('onboarding.entry.dismiss', 'Dismiss setup checklist')}
      action={
        <Button size="sm" variant="secondary" onClick={onContinue}>
          {askedZone === null ? t('onboarding.entry.continue', 'Continue setup') : t('onboarding.timeZone.choose', 'Choose')}
        </Button>
      }
    >
      {askedZone === null
        ? t('onboarding.entry.banner', 'Finish setting up your server — {done} of {total} steps done.', {
            done,
            total,
          })
        : t('onboarding.timeZone.question', 'Your server’s clock says {zone}. Which time do your customers read?', { zone: askedZone })}
    </Banner>
  );
}
