// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The place's empty and no-reach states, in the comp's one pattern: a tinted icon, a heading, one or two sentences,
 * and at most one way on.
 *
 * - "Visitors can't reach this server yet": the server has no public address visitors can open. The check ("Can
 *   visitors reach your public pages?", the Privacy page's own card) is offered only to whoever looks after
 *   privacy; everyone else reads the two lines.
 * - "This computer doesn't serve public pages": Adminium Desktop. Boards and figures over tables still work.
 */
import { Link } from '@tanstack/react-router';
import { GlobeLock, Monitor, Radar } from 'lucide-react';
import type { ReactNode } from 'react';
import { buttonVariants, cn } from '@adminium/ui';

import { t } from '../i18n/t.js';
import { PUT_ONLINE_URL } from '../kb/docsLinks.js';

export function PlaceEmpty({ icon, title, body, children, testId }: { icon: ReactNode; title: string; body: ReactNode; children?: ReactNode; testId?: string }): ReactNode {
  return (
    <div className="mx-auto flex max-w-[560px] flex-col items-center gap-2.5 px-5 pb-16 pt-14 text-center text-fg-muted" data-testid={testId}>
      <span aria-hidden="true" className="flex size-14 items-center justify-center rounded-[16px] bg-accent-soft p-3.5 text-accent [&_svg]:size-7">
        {icon}
      </span>
      <h2 className="text-[17px] font-extrabold text-fg">{title}</h2>
      <p className="text-[13px] leading-[1.55]">{body}</p>
      {children}
    </div>
  );
}

/** The two no-reach states of the Visitors tab; `desktop` is Adminium Desktop's. */
export function NoReach({ desktop, canCheck }: { desktop: boolean; canCheck: boolean }): ReactNode {
  if (desktop) {
    return (
      <PlaceEmpty
        testId="analytics-no-reach-desktop"
        icon={<Monitor />}
        title={t('analytics.reach.desktopTitle', 'This computer doesn’t serve public pages')}
        body={t(
          'analytics.reach.desktopBody',
          'Adminium Desktop runs on this computer only, so nobody outside can visit and nothing is counted. Put your app on a server to count visitors. Your boards and figures work as usual.',
        )}
      >
        <a className="font-bold text-accent hover:underline" href={PUT_ONLINE_URL} target="_blank" rel="noreferrer">
          {t('analytics.reach.desktopLink', 'How to move to a server')}
        </a>
      </PlaceEmpty>
    );
  }
  return (
    <PlaceEmpty
      testId="analytics-no-reach"
      icon={<GlobeLock />}
      title={t('analytics.reach.title', 'Visitors can’t reach this server yet')}
      body={t(
        'analytics.reach.body',
        'This server has no public address that visitors can open, so nothing is counted. Once it has one, visits show here within a minute.',
      )}
    >
      {canCheck ? (
        <div className="flex justify-center">
          <Link to="/studio/privacy" search={{ tab: 'websites' } as never} className={cn(buttonVariants({ variant: 'secondary' }), 'gap-[7px]')}>
            <Radar aria-hidden="true" className="size-4" />
            {t('analytics.reach.check', 'Can visitors reach your public pages?')}
          </Link>
        </div>
      ) : null}
    </PlaceEmpty>
  );
}
