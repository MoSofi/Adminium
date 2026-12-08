// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The canvas shell:
 *
 *  1. Three frames: the edited one live (a group, reachable), the other two `inert` and `aria-hidden`; a frame's
 *     label makes it the edited one; one frame shown is the edited one; no id repeats across the frames.
 *  2. A click selects: the chip and the floating tool bar; Move down reorders by the site format's operation and says so;
 *     Undo and Redo walk it back and forward; Escape lets the selection go.
 *  3. While the Designer works: the "Designer is working…" bar with Stop, clicks select nothing, the tool bar
 *     is off. A reader gets no tool bar and no Undo.
 *  4. The Publish toolbar's states and the dialog: the AI's changes listed, Publish off until "I've looked".
 *  5. Narrow: the panels as sheets from the bottom bar.
 */
import { act, fireEvent, render, screen, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import { siteFromV1, type SiteDocument } from '@adminium/site';
import { beforeAll, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import { SAMPLE_V1, sampleLanding } from './canvas.fixture.js';
import { useCanvasDoc, type CanvasDoc } from './model.js';
import { PublishBar, PublishDialog } from './PublishBar.js';
import { SiteCanvas, type SiteCanvasProps } from './SiteCanvas.js';
import { useCanvasView, type CanvasView } from './useCanvasView.js';

beforeAll(() => installTestI18n());

let latest: { doc: CanvasDoc; view: CanvasView } | null = null;

function Harness(props: Partial<SiteCanvasProps> & { frames?: 'all' | 'desktop'; initial?: SiteDocument }) {
  const doc = useCanvasDoc(props.initial ?? sampleLanding(), { profile: 'landing' });
  const view = useCanvasView({ frames: props.frames ?? 'all' });
  latest = { doc, view };
  return <SiteCanvas doc={doc} view={view} page={doc.document.pages[0]!.id} language="en" scheme="light" topBar={<div>top</div>} status="Designer is ready" askLabel="Ask the Designer" onAsk={() => undefined} {...props} />;
}

const sections = () => latest!.doc.document.pages[0]!.sections.map((one) => one.id);

describe('the frames', () => {
  it('draws one edited frame and two inert ones, and a label switches the edited one', async () => {
    const user = userEvent.setup();
    const { container } = render(<Harness />);
    expect(screen.getByRole('group', { name: 'Desktop frame, editing' }).getAttribute('tabindex')).toBe('0');
    const inert = container.querySelectorAll('[inert]');
    expect(inert).toHaveLength(2);
    for (const one of inert) expect(one.getAttribute('aria-hidden')).toBe('true');
    expect(screen.getByRole('button', { name: 'Desktop · 1280, editing' }).getAttribute('aria-current')).toBe('true');
    await user.click(screen.getByRole('button', { name: 'Tablet · 834. Click to edit this frame' }));
    expect(screen.getByRole('group', { name: 'Tablet frame, editing' })).toBeTruthy();
    await user.click(screen.getByRole('radio', { name: 'Phone' }));
    expect(screen.getByRole('group', { name: 'Phone frame, editing' })).toBeTruthy();
    expect(container.querySelectorAll('[inert]')).toHaveLength(0);
  });

  it('never repeats an id across the frames: each frame’s form anchor carries its frame', () => {
    const withForm = siteFromV1({ ...SAMPLE_V1, blocks: [...SAMPLE_V1.blocks, { id: 'book', kind: 'form', form: 'bookings', addOn: 'pages' }] }, { profile: 'landing', language: 'en' });
    const { container } = render(<Harness initial={withForm} slots={{ form: () => <p>Form</p> }} />);
    const ids = Array.from(container.querySelectorAll('.site-root [id]')).map((one) => one.id);
    const forms = ids.filter((id) => id.includes('site-form-'));
    expect(forms.map((id) => id.split('-site-form-')[0])).toEqual(['desktop', 'tablet', 'phone']);
    expect(new Set(ids).size).toBe(ids.length);
  });
});

describe('selecting and the tool bar', () => {
  it('selects on a click, moves down, undoes and redoes', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const frame = screen.getByRole('group', { name: 'Desktop frame, editing' });
    const [first, second] = sections();
    const node = frame.querySelector(`[data-node-id="${first}"]`)!;
    await user.click(node);
    expect(latest!.view.selected).toBe(first);
    const bar = screen.getByRole('toolbar', { name: 'Selection' });
    expect((within(bar).getByRole('button', { name: 'Move up' }) as HTMLButtonElement).disabled).toBe(true);
    await user.click(within(bar).getByRole('button', { name: 'Move down' }));
    expect(sections().slice(0, 2)).toEqual([second, first]);
    expect(screen.getByText('Moved down.')).toBeTruthy();

    await user.click(screen.getByRole('button', { name: 'Undo' }));
    expect(sections().slice(0, 2)).toEqual([first, second]);
    await user.click(screen.getByRole('button', { name: 'Redo' }));
    expect(sections().slice(0, 2)).toEqual([second, first]);
    // The keyboard: Ctrl+Z.
    fireEvent.keyDown(frame, { key: 'z', ctrlKey: true });
    expect(sections().slice(0, 2)).toEqual([first, second]);

    frame.focus();
    fireEvent.keyDown(frame, { key: 'Escape' });
    expect(latest!.view.selected).toBeNull();
  });

  it('asks about the selected node', async () => {
    const onAsk = vi.fn();
    const user = userEvent.setup();
    render(<Harness onAsk={onAsk} />);
    const frame = screen.getByRole('group', { name: 'Desktop frame, editing' });
    const [first] = sections();
    await user.click(frame.querySelector(`[data-node-id="${first}"]`)!);
    await user.click(screen.getByRole('button', { name: 'Ask the Designer' }));
    expect(onAsk).toHaveBeenCalledWith(first);
  });

  it('deletes, and lets the selection go', async () => {
    const user = userEvent.setup();
    render(<Harness />);
    const [first] = sections();
    await user.click(screen.getByRole('group', { name: 'Desktop frame, editing' }).querySelector(`[data-node-id="${first}"]`)!);
    await user.click(screen.getByRole('button', { name: 'Delete' }));
    expect(sections()).not.toContain(first);
    expect(latest!.view.selected).toBeNull();
  });
});

describe('locked and read-only', () => {
  it('shows the working bar with Stop and selects nothing', async () => {
    const onStop = vi.fn();
    const user = userEvent.setup();
    render(<Harness locked onStop={onStop} />);
    expect(screen.getByText('Designer is working…')).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Stop' }));
    expect(onStop).toHaveBeenCalled();
    const [first] = sections();
    await user.click(screen.getByRole('group', { name: 'Desktop frame, editing' }).querySelector(`[data-node-id="${first}"]`)!);
    expect(latest!.view.selected).toBeNull();
  });

  it('gives a reader no tool bar and no Undo', async () => {
    const user = userEvent.setup();
    render(<Harness readOnly />);
    const [first] = sections();
    await user.click(screen.getByRole('group', { name: 'Desktop frame, editing' }).querySelector(`[data-node-id="${first}"]`)!);
    expect(latest!.view.selected).toBe(first);
    expect(screen.queryByRole('toolbar', { name: 'Selection' })).toBeNull();
    expect(screen.queryByRole('button', { name: 'Undo' })).toBeNull();
  });
});

describe('publishing', () => {
  it('draws the toolbar in each state', () => {
    const noop = () => undefined;
    const { rerender } = render(<PublishBar state="changes" onPreview={noop} onPublish={noop} />);
    expect(screen.getByText('Unpublished changes')).toBeTruthy();
    rerender(<PublishBar state="live" onPreview={noop} onPublish={noop} />);
    expect(screen.getByText('Published · live to visitors')).toBeTruthy();
    expect((screen.getByRole('button', { name: 'Publish' }) as HTMLButtonElement).disabled).toBe(true);
    rerender(<PublishBar state="never" onPreview={noop} onPublish={noop} />);
    expect(screen.getByText('Not online yet')).toBeTruthy();
    rerender(<PublishBar state="local" onPreview={noop} onPublish={noop} onPutOnline={noop} />);
    expect(screen.getByRole('button', { name: 'Show it at this computer’s address' })).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Put it online' })).toBeTruthy();
    // Nowhere to put it online from here: the button is left out.
    rerender(<PublishBar state="local" onPreview={noop} onPublish={noop} />);
    expect(screen.queryByRole('button', { name: 'Put it online' })).toBeNull();
  });

  it('opens the reach popover and lists a refusal with Show me', async () => {
    const user = userEvent.setup();
    const onShow = vi.fn();
    render(
      <PublishBar
        state="changes"
        unreached={{ title: 'Visitors can’t reach this server yet', text: 'This server has no public HTTPS address.', link: { label: 'Open the address settings', href: '#a' } }}
        refused={[{ text: 'A picture on Contact has no alt text.', onShow }]}
        onPreview={() => undefined}
        onPublish={() => undefined}
      />,
    );
    expect(screen.getByRole('alertdialog', { name: 'Not published. Fix these first:' })).toBeTruthy();
    await user.click(screen.getByRole('button', { name: 'Show me' }));
    expect(onShow).toHaveBeenCalled();
    await user.click(screen.getByRole('button', { name: 'Visitors can’t reach this server yet' }));
    expect(screen.getByRole('link', { name: 'Open the address settings' })).toBeTruthy();
  });

  it('keeps Publish off until the AI’s changes are looked at', async () => {
    const user = userEvent.setup();
    const onPublish = vi.fn();
    render(
      <PublishDialog
        open
        name="Pepperwell Pizza"
        first={false}
        aiParts={[{ page: 'Home', parts: [{ label: 'Hero', onShow: () => undefined }, { label: 'Opening hours', onShow: () => undefined }] }]}
        anyone={['Menu items: name, price']}
        formsInto={['Messages']}
        onPublish={onPublish}
        onCancel={() => undefined}
      />,
    );
    expect(screen.getByText('The AI changed 2 parts since you last published')).toBeTruthy();
    const publish = screen.getByRole('button', { name: 'Publish' });
    expect((publish as HTMLButtonElement).disabled).toBe(true);
    await user.click(screen.getByRole('checkbox', { name: 'I’ve looked at these' }));
    await user.click(publish);
    expect(onPublish).toHaveBeenCalled();
    expect(screen.getByText('Anyone can see: Menu items: name, price')).toBeTruthy();
    expect(screen.getByText('Forms go into: Messages')).toBeTruthy();
    expect(screen.getByText('Publishing clears these marks.')).toBeTruthy();
  });
});

describe('narrow', () => {
  it('opens a panel as a sheet', async () => {
    const user = userEvent.setup();
    render(<Harness narrow frames="desktop" sheets={[{ key: 'layers', label: 'Layers', icon: null, body: <p>the tree</p> }]} />);
    await user.click(screen.getByRole('button', { name: 'Layers' }));
    expect(within(screen.getByRole('dialog', { name: 'Layers' })).getByText('the tree')).toBeTruthy();
    act(() => fireEvent.keyDown(screen.getByRole('dialog', { name: 'Layers' }), { key: 'Escape' }));
    expect(screen.queryByRole('dialog', { name: 'Layers' })).toBeNull();
  });
});

describe('the VRT stories', () => {
  // A story that throws reads as a VRT timeout: each renders here first.
  it('draw the shell and every publish state', async () => {
    const stories = await import('./siteCanvas.stories.js');
    const shell = render(<>{stories.Shell.render()}</>);
    expect(screen.getByRole('group', { name: 'Desktop frame, editing' })).toBeTruthy();
    expect(screen.getByText('Unpublished changes')).toBeTruthy();
    shell.unmount();
    render(<>{stories.PublishStates.render()}</>);
    expect(screen.getAllByRole('group', { name: 'Publishing' })).toHaveLength(5);
    expect(screen.getByText('Not online yet')).toBeTruthy();
    expect(screen.getByText('Published · live to visitors')).toBeTruthy();
    expect(screen.getByRole('button', { name: 'Put it online' })).toBeTruthy();
  });
});
