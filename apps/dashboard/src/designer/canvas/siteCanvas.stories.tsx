// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The site canvas's shell, for the VRT: the top bar with the publish toolbar, the left panel, the frames
 * (Desktop edited, Tablet and Phone beside it), the right panel and the status line, over the sample site;
 * and the publish toolbar in each of its states. Dark, right-to-left and density come from the Storybook
 * globals and the VRT matrix. Nothing here reads a server: the rows are samples.
 */
import type { ReactNode } from 'react';

import { t } from '../../i18n/t.js';
import { sampleSite } from './canvas.fixture.js';
import { PublishBar, type PublishState } from './PublishBar.js';
import { SiteEditor } from './site/SiteEditor.js';

// Plain CSF objects: Storybook needs no types, and the dashboard does not depend on Storybook.
const meta = { title: 'Designer/Site canvas' };
export default meta;

const noop = () => undefined;

export const Shell = {
  tags: ['vrt'],
  render: (): ReactNode => (
    <div className="h-[860px] w-full bg-bg">
      <SiteEditor
        document={sampleSite()}
        language="en"
        status={t('designer:canvas.save.saved', 'Saved')}
        topBar={({ onPreview }) => (
          <div className="flex min-h-11 shrink-0 items-center justify-end gap-2 border-b border-border bg-surface px-3.5">
            <PublishBar state="changes" onPreview={onPreview} onPublish={noop} />
          </div>
        )}
      />
    </div>
  ),
};

const STATES: readonly PublishState[] = ['never', 'changes', 'live', 'local'];

export const PublishStates = {
  tags: ['vrt'],
  render: (): ReactNode => (
    <div className="flex w-[720px] flex-col items-end gap-3 bg-bg p-4">
      {STATES.map((state) => (
        <PublishBar key={state} state={state} onPreview={noop} onPublish={noop} onShowHere={noop} onPutOnline={noop} />
      ))}
      <PublishBar state="changes" unreached={{ title: 'Visitors can’t reach this server yet', text: 'This server has no public https address.', link: { label: 'Open the address settings', href: '#' } }} onPreview={noop} onPublish={noop} />
    </div>
  ),
};
