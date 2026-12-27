// SPDX-License-Identifier: MIT
// @vitest-environment jsdom
import { afterEach, describe, expect, it, vi } from 'vitest';

import { postSiteForm } from './sites/api.js';

const sent = async (): Promise<RequestInit | undefined> => {
  const calls = vi.spyOn(globalThis, 'fetch').mockResolvedValue(new Response('{"state":"sent"}'));
  await postSiteForm('pizzeria', 'book', { values: {}, website: '' }, 'proof');
  return calls.mock.calls[0]![1];
};

describe('a public page’s own calls', () => {
  afterEach(() => {
    vi.restoreAllMocks();
    document.body.replaceChildren();
  });

  it('carry no cookie', async () => {
    expect((await sent())?.credentials).toBe('omit');
  });

  it('carry the visitor’s copy on a demo, which the server’s mark tells', async () => {
    const mark = document.createElement('script');
    mark.setAttribute('src', '/x/demo/mark.js?v=1');
    document.body.append(mark);
    expect((await sent())?.credentials).toBe('same-origin');
  });
});
