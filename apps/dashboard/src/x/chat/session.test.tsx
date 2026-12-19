// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A signed-in visitor, as the window's session holds them (`session.ts`):
 * the first message and a question carry the website's token; a kept
 * conversation is proved again on its restore, and dropped for another
 * person or nobody; every ten minutes while it goes on it is proved again;
 * the website's sign-out drops it. A website that hands nothing over is never
 * asked twice for a stranger's chat.
 */
import { act, renderHook, waitFor } from '@testing-library/react';
import { afterEach, beforeEach, describe, expect, it, vi } from 'vitest';

import type { ChatDoorClient, ChatHours, ChatIdentified } from './api.js';
import type { WhoAnswer } from './link.js';
import { REIDENTIFY_EVERY_MS, tokenEmail, useChatSession } from './session.js';

const OPEN: ChatHours = { open: true, closesAt: null, nextOpen: null };
const SITE = 'https://app.lumen.example';
const KEY = 'adminium:chat:live-chat';
const token = (email: string): string => `h.${btoa(JSON.stringify({ email })).replace(/\+/g, '-').replace(/\//g, '_').replace(/=+$/, '')}.s`;

function fakeDoor(over: Partial<ChatDoorClient> = {}) {
  const calls: { name: string; sent?: unknown }[] = [];
  const door: ChatDoorClient = {
    config: async () => null,
    challenge: async () => ({ id: 'c', salt: 's', difficulty: 1 }),
    start: async (_proof, sent) => {
      calls.push({ name: 'start', sent });
      return { token: 'tok', conversation: { state: 'waiting', language: 'en-US' }, messages: [{ id: '1', kind: 'visitor', body: sent.body, sentAt: new Date().toISOString() }], cursor: '1', ...OPEN, ...(sent.identity === undefined ? {} : { signedIn: { email: 'marta@lumen.example' } }) };
    },
    post: async () => ({ state: 'lost' }),
    poll: async (_token, after) => {
      calls.push({ name: `poll:${after}` });
      return { state: 'waiting', staff: false, messages: [], cursor: after, ...OPEN };
    },
    details: async (_token, sent) => {
      calls.push({ name: 'details', sent });
      return { state: 'saved', conversation: { state: 'waiting', language: 'en-US' }, token: 'tok' };
    },
    question: async (_proof, sent) => {
      calls.push({ name: 'question', sent });
      return { state: 'sent', token: 'tok-q', ...(sent.identity === undefined ? {} : { signedIn: { email: 'marta@lumen.example' } }) };
    },
    identify: async (_token, sent) => {
      calls.push({ name: 'identify', sent });
      return { state: 'saved', conversation: { state: 'waiting', language: 'en-US' }, token: 'tok' };
    },
    ...over,
  };
  return { door, calls };
}

function session(door: ChatDoorClient, who?: () => Promise<WhoAnswer>) {
  return renderHook(() =>
    useChatSession({ addOn: 'live-chat', door, hours: OPEN, language: 'en-US', preview: false, page: () => null, giveBack: () => undefined, ...(who === undefined ? {} : { who, site: () => SITE }) }),
  );
}

vi.mock('../../pay/proof.js', () => ({ solve: () => 'solved' }));

beforeEach(() => window.sessionStorage.clear());
afterEach(() => vi.useRealTimers());

describe('a signed-in visitor in the window', () => {
  it('reads the address a token names, for showing only', () => {
    expect(tokenEmail(token('marta@lumen.example'))).toBe('marta@lumen.example');
    expect(tokenEmail('not-a-token')).toBeNull();
  });

  it('sends the website’s token with the first message, and shows the address proved', async () => {
    const { door, calls } = fakeDoor();
    const { result } = session(door, async () => ({ token: 'aaa.bbb.ccc', provider: true }));
    await act(async () => result.current.send('Hello'));
    await waitFor(() => expect(result.current.session.signedIn).toBe('marta@lumen.example'));
    expect(calls.find((one) => one.name === 'start')!.sent).toMatchObject({ identity: 'aaa.bbb.ccc', site: SITE });
    expect(result.current.session.email).toBe('marta@lumen.example');
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!)).toMatchObject({ signedIn: true });
    // The address is the website's: saving the details sends the name alone.
    await act(async () => void (await result.current.saveDetails('Marta', 'other@lumen.example')));
    expect(calls.find((one) => one.name === 'details')!.sent).toEqual({ name: 'Marta' });
  });

  it('with no website to ask, sends no identity, and never asks', async () => {
    const { door, calls } = fakeDoor();
    const { result } = session(door);
    await act(async () => result.current.send('Hello'));
    await waitFor(() => expect(result.current.session.token).toBe('tok'));
    expect(calls.find((one) => one.name === 'start')!.sent).not.toHaveProperty('identity');
    expect(result.current.session.signedIn).toBeNull();
  });

  it('a kept signed-in conversation with nobody signed in now is dropped on its restore, never read', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token: 'kept', cursor: '3', email: 'marta@lumen.example', saved: true, signedIn: true }));
    const mismatch: ChatIdentified = { state: 'mismatch', conversation: { state: 'waiting', language: 'en-US' } };
    const { door, calls } = fakeDoor({
      identify: async (_t, sent) => {
        calls.push({ name: 'identify', sent });
        return mismatch;
      },
    });
    const { result } = session(door, async () => ({ token: null, provider: true }));
    await waitFor(() => expect(result.current.session.token).toBeNull());
    expect(calls.map((one) => one.name)).toEqual(['identify']);
    expect(calls[0]!.sent).toEqual({ identity: null, site: SITE });
    expect(result.current.session).toMatchObject({ messages: [], email: '', signedIn: null, lost: false });
    expect(JSON.parse(window.sessionStorage.getItem(KEY)!)).not.toHaveProperty('token');
  });

  it('a kept signed-in conversation on a page that hands nothing over is proved with nobody, and dropped', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token: 'kept', cursor: '3', email: 'marta@lumen.example', signedIn: true }));
    const { door, calls } = fakeDoor({ identify: async (_t, sent) => (calls.push({ name: 'identify', sent }), { state: 'mismatch', conversation: { state: 'waiting', language: 'en-US' } }) });
    const { result } = session(door, async () => ({ token: null, provider: false }));
    await waitFor(() => expect(result.current.session.token).toBeNull());
    expect(calls.map((one) => one.name)).toEqual(['identify']);
  });

  it('a kept conversation proved again goes on, read from its start', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token: 'kept', cursor: '3', email: 'marta@lumen.example', signedIn: true }));
    const { door, calls } = fakeDoor({
      identify: async (_t, sent) => (calls.push({ name: 'identify', sent }), { state: 'verified', conversation: { state: 'waiting', language: 'en-US' }, signedIn: { email: 'marta@lumen.example' }, token: 'fresh' }),
    });
    const { result } = session(door, async () => ({ token: 'aaa.bbb.ccc', provider: true }));
    await waitFor(() => expect(calls.map((one) => one.name)).toEqual(['identify', 'poll:0']));
    expect(calls[0]!.sent).toEqual({ identity: 'aaa.bbb.ccc', site: SITE });
    expect(result.current.session).toMatchObject({ token: 'fresh', signedIn: 'marta@lumen.example' });
  });

  it('a stranger’s kept conversation on a website that hands nothing over is not proved: it is read at once', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token: 'kept', cursor: '3' }));
    const { door, calls } = fakeDoor();
    session(door, async () => ({ token: null, provider: false }));
    await waitFor(() => expect(calls.map((one) => one.name)).toEqual(['poll:0']));
  });

  it('a loader too busy to ask keeps the conversation as it is', async () => {
    window.sessionStorage.setItem(KEY, JSON.stringify({ token: 'kept', cursor: '3', email: 'marta@lumen.example', signedIn: true }));
    const { door, calls } = fakeDoor();
    const { result } = session(door, async () => ({ token: null, provider: true, busy: true }));
    await waitFor(() => expect(calls.map((one) => one.name)).toEqual(['poll:0']));
    expect(result.current.session.token).toBe('kept');
  });

  it('proves a conversation going every ten minutes, and the website’s sign-out drops it', async () => {
    vi.useFakeTimers({ shouldAdvanceTime: true });
    const { door, calls } = fakeDoor({
      identify: async (_t, sent) => (calls.push({ name: 'identify', sent }), { state: 'verified', conversation: { state: 'waiting', language: 'en-US' }, signedIn: { email: 'marta@lumen.example' }, token: 'tok' }),
    });
    const who = vi.fn(async (): Promise<WhoAnswer> => ({ token: 'aaa.bbb.ccc', provider: true }));
    const { result } = session(door, who);
    await act(async () => result.current.send('Hello'));
    await waitFor(() => expect(result.current.session.signedIn).toBe('marta@lumen.example'));
    expect(calls.filter((one) => one.name === 'identify')).toHaveLength(0);
    await act(async () => void (await vi.advanceTimersByTimeAsync(REIDENTIFY_EVERY_MS)));
    await waitFor(() => expect(calls.filter((one) => one.name === 'identify')).toHaveLength(1));
    const before = calls.filter((one) => one.name === 'identify').length;
    act(() => result.current.forget());
    expect(result.current.session).toMatchObject({ token: null, signedIn: null, messages: [] });
    // The door is told too: nobody is signed in now.
    expect(calls.filter((one) => one.name === 'identify')).toHaveLength(before + 1);
    expect(calls.at(-1)!.sent).toEqual({ identity: null, site: SITE });
  });

  it('a question outside hours carries the token fetched to show who is signed in, and needs no typed address', async () => {
    const { door, calls } = fakeDoor();
    const who = vi.fn(async (): Promise<WhoAnswer> => ({ token: token('marta@lumen.example'), provider: true }));
    const { result } = session(door, who);
    await act(async () => result.current.peek());
    expect(result.current.session.signedIn).toBe('marta@lumen.example');
    await act(async () => void (await result.current.question({ question: 'Late question', name: '', email: '' })));
    expect(who).toHaveBeenCalledTimes(1);
    expect(calls.find((one) => one.name === 'question')!.sent).toMatchObject({ identity: token('marta@lumen.example'), site: SITE, email: '' });
    expect(result.current.session.asked).toBe('marta@lumen.example');
  });
});
