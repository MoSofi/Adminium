// SPDX-License-Identifier: MIT
/** A family's own doors from an app's screens: what is sent where, and why something was refused. */
import { describe, expect, it, vi } from 'vitest';

import { createPublicClient, PUBLIC_ERROR_CODES } from '../src/index.js';

function over(answer: unknown, status = 200) {
  const asked: string[] = [];
  const fetch = vi.fn(async (url: unknown, init?: RequestInit) => {
    asked.push(`${init?.method ?? 'GET'} ${String(url).slice('https://x/api/v1/public'.length)}${init?.body === undefined ? '' : ` ${String(init.body)}`}`);
    return new Response(JSON.stringify(answer), { status, headers: { 'content-type': 'application/json' } });
  });
  return { client: createPublicClient({ baseUrl: 'https://x', publishableKey: 'adm_pub_k', fetch: fetch as unknown as typeof globalThis.fetch })!, asked };
}

describe('a family', () => {
  it('is asked its age, adds a child, invites, and moves its links', async () => {
    const { client, asked } = over({ data: { age: 'of-age', asks: false } });
    expect(await client.family.age()).toEqual({ age: 'of-age', asks: false });
    await client.family.age({ for: '3' });
    await client.family.giveBirthDate('1984-05-06');
    await client.family.giveBirthDate('2015-05-06', { for: '3' });
    await client.family.links();
    await client.family.addChild({ name: 'Mia', born: '2019-01-02' });
    await client.family.inviteLogin('3', 'mia@example.com');
    await client.family.takeBackLogin('3');
    await client.family.invite({ as: 'guardian', for: '3', email: 'eva@example.com' });
    await client.family.invite({ as: 'child', email: 'tim@example.com' });
    for (const verb of ['prove', 'accept', 'end'] as const) await client.family[verb]('7');
    expect(asked).toEqual([
      'GET /age',
      'GET /age?for=3',
      'POST /age {"born":"1984-05-06"}',
      'POST /age {"born":"2015-05-06","for":"3"}',
      'GET /guardians',
      'POST /guardians/children {"name":"Mia","born":"2019-01-02"}',
      'POST /guardians/children/3/login {"email":"mia@example.com"}',
      'DELETE /guardians/children/3/login',
      'POST /guardians/invites {"as":"guardian","for":"3","email":"eva@example.com"}',
      'POST /guardians/invites {"as":"child","email":"tim@example.com"}',
      'POST /guardians/7/prove {}',
      'POST /guardians/7/accept {}',
      'POST /guardians/7/end {}',
    ]);
  });

  it('says why somebody may not buy', async () => {
    expect(PUBLIC_ERROR_CODES).toContain('PUBLIC_BUYER_REFUSED');
    const { client } = over({ error: { code: 'PUBLIC_BUYER_REFUSED', message: 'no', params: { reason: 'age-unknown' } } }, 403);
    await expect(client.family.addChild({ name: 'Mia', born: '2019-01-02' })).rejects.toMatchObject({ code: 'PUBLIC_BUYER_REFUSED', params: { reason: 'age-unknown' } });
  });
});
