// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Publish as template: the More menu, the three steps, Download, and Submit
 * (closed while the catalog check has something to fix; otherwise it saves the
 * catalog package and opens adminium.dev's form).
 */
import { QueryClient, QueryClientProvider } from '@tanstack/react-query';
import { fireEvent, render, screen, waitFor, within } from '@testing-library/react';
import { userEvent } from '@testing-library/user-event';
import type { ReactNode } from 'react';
import { beforeAll, beforeEach, describe, expect, it, vi } from 'vitest';

import { installTestI18n } from '../../i18n/testing.js';
import type { PackOutcome, TemplateCheck, TemplateDescription, TemplateDraft, TemplateProfile } from './site/siteTemplate.js';
import { fileNameOf, megabytes, PublishTemplate } from './PublishTemplate.js';

let draft: TemplateDraft;
let catalog: TemplateCheck;
let packs: { profile: TemplateProfile; described: TemplateDescription }[] = [];
let packReply: PackOutcome;
let saved: string[] = [];
let confirmed: string[] = [];

vi.mock('./site/siteTemplate.js', async (importOriginal) => {
  const real = await importOriginal<typeof import('./site/siteTemplate.js')>();
  return {
    ...real,
    readTemplateDraft: async () => draft,
    checkTemplate: async () => catalog,
    packTemplate: async (_id: string, profile: TemplateProfile, described: TemplateDescription) => {
      packs.push({ profile, described });
      return packReply;
    },
    saveTarball: (fileName: string) => {
      saved.push(fileName);
    },
    confirmTemplatePicture: async (_id: string, file: string) => {
      confirmed.push(file);
      draft = { ...draft, check: { ...draft.check, findings: draft.check.findings.filter((one) => one.where !== file) } };
    },
  };
});

beforeAll(() => {
  installTestI18n();
});

const PACKED = { key: 'template-rosa', version: '1.0.0', fileName: 'template-rosa-1.0.0.tgz', integrity: 'sha512-x', bytes: 2_400_000, tarball: 'AA==' };

beforeEach(() => {
  draft = {
    key: 'template-rosa',
    again: null,
    description: { name: 'Rosa', description: '', version: '1.0.0', categories: [] },
    check: {
      verdict: 'changes',
      left: [],
      findings: [
        { level: 'must-fix', code: 'real-address', where: 'Messages › row 3', words: 'A sample address looks real.' },
        { level: 'should-fix', code: 'language-incomplete', where: 'words · de', words: 'Deutsch is missing 6 words.' },
      ],
    },
  };
  catalog = { verdict: 'pass', findings: [], left: [] };
  packs = [];
  packReply = { ok: true, packed: PACKED };
  saved = [];
  confirmed = [];
});

function wrap(node: ReactNode) {
  const client = new QueryClient({ defaultOptions: { queries: { retry: false } } });
  return render(<QueryClientProvider client={client}>{node}</QueryClientProvider>);
}

async function openDialog(onFix?: (message: string) => void) {
  const user = userEvent.setup();
  const onSaved = vi.fn();
  wrap(<PublishTemplate sessionId="s1" onSaved={onSaved} onFix={onFix} />);
  const more = screen.getByRole('button', { name: 'More' });
  more.focus();
  fireEvent.keyDown(more, { key: 'Enter' });
  await user.click(await screen.findByRole('menuitem', { name: 'Publish as template' }));
  const dialog = await screen.findByRole('dialog', { name: 'Publish as template' });
  return { user, onSaved, dialog };
}

describe('Publish as template', () => {
  it('names the file and the size as the toast says them', () => {
    expect(fileNameOf('template-rosa', '1.0.4')).toBe('template-rosa-1.0.4.tgz');
    expect(megabytes(2_400_000)).toBe('2.4');
    expect(megabytes(1_000)).toBe('0.1');
  });

  it('checks, describes and downloads the private package', async () => {
    const { user, onSaved, dialog } = await openDialog();
    expect(within(dialog).getByRole('list', { name: 'Steps' })).toBeTruthy();
    expect(await within(dialog).findByText('1 to fix · 1 to look at · 1 note')).toBeTruthy();
    expect(within(dialog).getByText('A sample address looks real.')).toBeTruthy();
    expect(within(dialog).getByText('Messages › row 3')).toBeTruthy();
    expect(within(dialog).getByText(/never packed/)).toBeTruthy();

    await user.click(within(dialog).getByRole('button', { name: /Next/ }));
    const name = within(dialog).getByLabelText('Name');
    await user.clear(name);
    await user.type(name, 'Rosa Flowers');
    await user.click(within(dialog).getByRole('button', { name: 'Shops' }));
    expect(within(dialog).getByRole('button', { name: 'Shops' }).getAttribute('aria-pressed')).toBe('true');
    const version = within(dialog).getByLabelText('Version');
    await user.clear(version);
    expect(within(dialog).getByRole('button', { name: /Next/ }).hasAttribute('disabled')).toBe(true);
    await user.type(version, '1.0.0');

    await user.click(within(dialog).getByRole('button', { name: /Next/ }));
    expect(within(dialog).getByText('template-rosa-1.0.0.tgz')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Download' }));
    await waitFor(() => expect(saved).toEqual(['template-rosa-1.0.0.tgz']));
    expect(packs).toEqual([{ profile: 'private', described: { name: 'Rosa Flowers', description: '', version: '1.0.0', categories: ['shops'] } }]);
    expect(onSaved).toHaveBeenCalledWith('template-rosa-1.0.0.tgz', 2_400_000);
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('says a template packed before is a new version of it', async () => {
    draft = { ...draft, again: { template: 'template-rosa', version: '1.0.0', name: 'Rosa' }, description: { ...draft.description, version: '1.0.1' } };
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByRole('button', { name: /Next/ }));
    expect(within(dialog).getByRole('status').textContent).toBe('New version of Rosa 1.0.0');
    expect((within(dialog).getByLabelText('Version') as HTMLInputElement).value).toBe('1.0.1');
  });

  it('keeps Submit closed while the catalog check has something to fix, and says what', async () => {
    catalog = { verdict: 'changes', left: [], findings: [{ level: 'must-fix', code: 'sample-address', where: 'Messages › row 3', words: 'a sample address looks real.' }] };
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByRole('button', { name: /Next/ }));
    await user.click(within(dialog).getByRole('button', { name: /Next/ }));
    const submit = within(dialog).getByRole('button', { name: 'Submit to the catalog' });
    await waitFor(() => expect(submit.getAttribute('aria-describedby')).not.toBeNull());
    expect(submit.hasAttribute('disabled')).toBe(true);
    expect(document.getElementById(submit.getAttribute('aria-describedby') ?? '')?.textContent).toBe('Fix 1 thing first: a sample address looks real.');
  });

  it('submits: saves the catalog package and opens adminium.dev, the name filled in', async () => {
    const form = { opener: {} as unknown, location: { href: 'about:blank' }, close: vi.fn() };
    const open = vi.spyOn(window, 'open').mockReturnValue(form as unknown as Window);
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByRole('button', { name: /Next/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Food' }));
    await user.click(within(dialog).getByRole('button', { name: /Next/ }));
    const submit = within(dialog).getByRole('button', { name: 'Submit to the catalog' });
    await waitFor(() => expect(submit.hasAttribute('disabled')).toBe(false));
    await user.click(submit);
    const asked = await screen.findByRole('dialog', { name: 'Submit Rosa to adminium.dev' });
    expect(asked.textContent).toContain('template-rosa-1.0.0.tgz');
    await user.click(within(asked).getByRole('button', { name: 'Save and open adminium.dev' }));
    await waitFor(() => expect(saved).toEqual(['template-rosa-1.0.0.tgz']));
    expect(packs[0]?.profile).toBe('catalog');
    expect(form.location.href).toBe('https://adminium.dev/templates/submit/?name=Rosa&categories=food');
    expect(form.opener).toBeNull();
    open.mockRestore();
  });

  it('says why a refused pack was refused, and saves nothing', async () => {
    packReply = { ok: false, findings: [{ level: 'must-fix', code: 'name', where: 'name', words: 'The name can’t say Adminium.' }], message: 'Refused' };
    const { user, dialog } = await openDialog();
    await user.click(await within(dialog).findByRole('button', { name: /Next/ }));
    await user.click(within(dialog).getByRole('button', { name: /Next/ }));
    await user.click(within(dialog).getByRole('button', { name: 'Download' }));
    expect((await within(dialog).findByRole('alert')).textContent).toBe('The name can’t say Adminium.');
    expect(saved).toEqual([]);
  });

  it('hands a finding to the Designer, and closes', async () => {
    const onFix = vi.fn();
    const { user, dialog } = await openDialog(onFix);
    await within(dialog).findByText('A sample address looks real.');
    expect(within(dialog).getByRole('button', { name: 'Add them' })).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'Fix it' }));
    expect(onFix).toHaveBeenCalledWith('Before this site is published as a template, fix this: A sample address looks real. (Messages › row 3)');
    await waitFor(() => expect(screen.queryByRole('dialog')).toBeNull());
  });

  it('hides Fix it and Add them while the Designer is busy', async () => {
    const { dialog } = await openDialog();
    await within(dialog).findByText('A sample address looks real.');
    expect(within(dialog).queryByRole('button', { name: 'Fix it' })).toBeNull();
    expect(within(dialog).queryByRole('button', { name: 'Add them' })).toBeNull();
  });

  it('keeps the person’s word on a picture of their own, and checks again', async () => {
    draft.check.findings.push({ level: 'should-fix', code: 'picture-own', where: 'assets/pictures/hero.png', words: 'is marked Your own: confirm you may share it under the template’s licence' });
    const { user, dialog } = await openDialog();
    expect(await within(dialog).findByText('1 to fix · 2 to look at · 1 note')).toBeTruthy();
    await user.click(within(dialog).getByRole('button', { name: 'I confirm' }));
    expect(confirmed).toEqual(['assets/pictures/hero.png']);
    expect(await within(dialog).findByText('1 to fix · 1 to look at · 1 note')).toBeTruthy();
    expect(within(dialog).queryByRole('button', { name: 'I confirm' })).toBeNull();
  });
});
