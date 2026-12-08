// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Publish as template, for the VRT: the dialog at Check (a finding to fix, two to look at, the note), at
 * Describe (a new version of a template packed before), at Pack (Submit closed: "Fix 1 thing first"), and the
 * Submit dialog. The check is seeded into the query cache: nothing here reads a server.
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { useState, type ReactNode } from 'react';

import { PublishTemplate, type TemplateDialog } from './PublishTemplate.js';
import type { TemplateCheck, TemplateDraft } from './site/siteTemplate.js';

// Plain CSF objects: Storybook needs no types, and the dashboard does not depend on Storybook.
const meta = { title: 'Designer/Publish as template' };
export default meta;

const ADDRESS = { level: 'must-fix', code: 'real-address', where: 'Messages › row 3', words: 'A sample row in Messages has an address that looks real: use one on example.com.' } as const;

const DRAFT: TemplateDraft = {
  key: 'template-pepperwell-pizza',
  again: { template: 'template-pepperwell-pizza', version: '1.0.0', name: 'Pepperwell Pizza' },
  description: { name: 'Pepperwell Pizza', description: 'A pizzeria with its menu, opening hours and a table booking form.', version: '1.0.1', categories: ['food'] },
  check: {
    verdict: 'changes',
    left: [],
    findings: [
      ADDRESS,
      { level: 'should-fix', code: 'language-incomplete', where: 'words · de', words: 'Deutsch misses 6 words; it isn’t one of the site’s languages until it has them all.' },
      { level: 'should-fix', code: 'picture-own', where: 'assets/pictures/dining-room.jpg', words: 'is marked Your own: confirm you may share it under the template’s licence' },
    ],
  },
};

const CATALOG: TemplateCheck = { verdict: 'changes', left: [], findings: [ADDRESS] };

function Seeded({ initial }: { initial: TemplateDialog }): ReactNode {
  const [client] = useState(() => {
    const seeded = new QueryClient({ defaultOptions: { queries: { staleTime: Infinity, retry: false } } });
    seeded.setQueryData(['designer', 'site-template', 's1'], DRAFT);
    seeded.setQueryData(['designer', 'site-template-check', 's1', DRAFT.description], CATALOG);
    return seeded;
  });
  return (
    <QueryClientProvider client={client}>
      <div className="flex h-[720px] w-full items-start justify-end bg-bg p-3">
        <PublishTemplate sessionId="s1" initial={initial} onSaved={() => undefined} onFix={() => undefined} />
      </div>
    </QueryClientProvider>
  );
}

export const Check = { tags: ['vrt'], render: (): ReactNode => <Seeded initial={{ kind: 'steps', step: 0 }} /> };
export const Describe = { tags: ['vrt'], render: (): ReactNode => <Seeded initial={{ kind: 'steps', step: 1 }} /> };
export const PackSubmitClosed = { tags: ['vrt'], render: (): ReactNode => <Seeded initial={{ kind: 'steps', step: 2 }} /> };
export const Submit = { tags: ['vrt'], render: (): ReactNode => <Seeded initial={{ kind: 'submit' }} /> };
