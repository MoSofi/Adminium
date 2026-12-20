// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Own-key AI for an add-on's page (`routes/ai-make`): words and pictures made with this install's
 * own AI, as the signed-in person, behind `ai.make`. Against a fake model and a fake picture maker,
 * on a real database of each engine: a reply on the person's daily allowance; a schema said to the
 * model, its reply checked and asked again once; pictures on the Designer's day, kept as the
 * person's own unattached files, marked as made with AI; and the refusals.
 */
import type { MakeRequest } from '@adminium/llm';
import { fakePictures } from '@adminium/llm';
import { assistantUseDay, assistantUseRepo, filesRepo, settingsRepo } from '@adminium/meta';
import { afterAll, beforeAll, beforeEach, describe, expect, it } from 'vitest';

import { checkAgainst, schemaRefusal } from '../src/ai-make/structured.js';
import { ENGINES, world, type PersonName, type World } from './row-limit-world.js';

type Reply = { statusCode: number; body: string };

const CONNECTION = { id: 'database', provider: 'anthropic', source: 'database', model: 'claude-test', baseUrl: null } as never;
const MAKER = { id: 'env:openai' as const, kind: 'openai' as const, label: 'OpenAI', local: false };

const SCHEMA = {
  type: 'object',
  properties: { title: { type: 'string', maxLength: 20 }, tags: { type: 'array', items: { type: 'string' }, maxItems: 3 } },
  required: ['title', 'tags'],
  additionalProperties: false,
};

describe('a schema an add-on page sends', () => {
  it('is taken when its root is an object, of the types this server checks, small and shallow', () => {
    expect(schemaRefusal(SCHEMA)).toBeNull();
    expect(schemaRefusal({ type: 'array' })).toMatch(/root/);
    expect(schemaRefusal({ type: 'object', properties: { a: { type: 'date' } } })).toMatch(/type/);
    expect(schemaRefusal({ type: 'object', description: 'x'.repeat(17 * 1024) })).toMatch(/16 KB/);
  });

  it('checks a reply against it: types, required, extra properties, lengths, items', () => {
    expect(checkAgainst(SCHEMA, { title: 'Spring sale', tags: ['a'] })).toEqual([]);
    expect(checkAgainst(SCHEMA, { title: 'x'.repeat(21), tags: ['a', 'b', 'c', 'd'], extra: 1 })).toEqual([
      { path: 'title', message: 'is 21 characters, at most 20' },
      { path: 'tags', message: 'has 4 items, at most 3' },
      { path: 'extra', message: 'is not a property the schema names' },
    ]);
    expect(checkAgainst(SCHEMA, { tags: [1] })).toEqual([
      { path: 'title', message: 'is required' },
      { path: 'tags[0]', message: 'expected string, got integer' },
    ]);
  });
});

for (const [dialect, available] of ENGINES) {
  describe.skipIf(!available)(`own-key AI for an add-on page [${dialect}]`, () => {
    let w: World;
    const cookies = new Map<PersonName, string>();
    const replies: string[] = [];
    const asked: { system: string; messages: { role: string; content: string }[]; maxTokens: number }[] = [];
    const pictureCalls: MakeRequest[] = [];
    const call = async (who: PersonName, url: string, payload: unknown): Promise<Reply> => {
      if (!cookies.has(who)) cookies.set(who, (await w.signIn(who)).cookie);
      return (await w.app.inject({ method: 'POST', url: `/api/v1/${url}`, headers: { cookie: cookies.get(who)! }, payload: payload as never })) as unknown as Reply;
    };
    const json = <T = Record<string, unknown>>(res: Reply): T => JSON.parse(res.body) as T;

    beforeAll(async () => {
      const model = {
        id: 'anthropic',
        complete: async (req: { system: string; messages: { role: string; content: string }[]; maxTokens: number }) => {
          asked.push({ system: req.system, messages: req.messages.map((one) => ({ ...one })), maxTokens: req.maxTokens });
          return { text: replies.shift() ?? 'Hello there.', usage: { inputTokens: 100, outputTokens: 20 } };
        },
      };
      w = await world(dialect, {
        compose: {
          aiMakeSeams: {
            connections: {
              default: async () => ({ connection: CONNECTION, model: 'claude-test' }),
              refusal: () => null,
              client: async () => ({ client: model, provider: 'anthropic', model: 'claude-test', baseUrl: null, maxOutputTokens: 8000 }) as never,
              pictureMakers: async () => [MAKER],
              pictureMaker: async () => ({ maker: fakePictures({ calls: pictureCalls }), info: MAKER, keyHash: 'key-1' }),
            },
          },
        },
      });
      await settingsRepo(w.meta).set('designer.pictures.maker', { id: 'env:openai', provider: 'openai', keyHash: 'key-1', model: 'gpt-image-2' });
      await w.role('maker', {});
      await w.system('maker', ['ai.make']);
      await w.give('dana', 'maker');
    }, 120_000);

    afterAll(async () => {
      await w?.close();
    });

    beforeEach(() => {
      replies.length = 0;
      asked.length = 0;
      pictureCalls.length = 0;
    });

    it('answers a prompt on the person’s daily allowance, and audits it without the words', async () => {
      const res = await call('dana', 'ai/make/text', { system: 'You write shop texts.', prompt: 'A line for the spring sale', maxTokens: 300 });
      expect(res.statusCode, res.body).toBe(200);
      expect(json(res)).toEqual({ data: { text: 'Hello there.', repaired: false, tokens: 120, model: 'claude-test' } });
      expect(asked[0]).toEqual({ system: 'You write shop texts.', messages: [{ role: 'user', content: 'A line for the spring sale' }], maxTokens: 300 });
      expect((await assistantUseRepo(w.meta).get(w.people.dana, assistantUseDay(Date.now()))).tokens).toBeGreaterThanOrEqual(120);
      const audit = await w.meta.db.selectFrom('adminium_audit_log').selectAll().where('action', '=', 'ai.make.text').execute();
      expect(audit.length).toBeGreaterThan(0);
      expect(JSON.stringify(audit)).not.toContain('spring sale');
    });

    it('says a schema to the model, reads its reply as the object, and asks again once when it does not fit', async () => {
      replies.push('{"title":"A title much too long for it","tags":["a"]}', 'Here: {"title":"Spring sale","tags":["a","b"]}');
      const res = await call('dana', 'ai/make/text', { prompt: 'Title and tags', schema: SCHEMA });
      expect(res.statusCode, res.body).toBe(200);
      expect(json(res)).toMatchObject({ data: { json: { title: 'Spring sale', tags: ['a', 'b'] }, repaired: true, tokens: 240 } });
      expect(asked[0]!.system).toContain(JSON.stringify(SCHEMA));
      expect(asked[1]!.messages.at(-1)!.content).toContain('- title: is 28 characters, at most 20');
    });

    it('refuses an answer that fits not even when asked again, and a schema it does not take', async () => {
      replies.push('no json', 'still none');
      const res = await call('dana', 'ai/make/text', { prompt: 'Title and tags', schema: SCHEMA });
      expect(res.statusCode, res.body).toBe(422);
      expect(json<{ error: { code: string } }>(res).error.code).toBe('AI_OUTPUT_INVALID');
      const bad = await call('dana', 'ai/make/text', { prompt: 'x', schema: { type: 'string' } });
      expect(bad.statusCode).toBe(422);
      expect(asked).toHaveLength(2);
    });

    it('refuses once the day’s allowance is used', async () => {
      await settingsRepo(w.meta).set('assistant.dailyTokens', 50);
      try {
        const res = await call('dana', 'ai/make/text', { prompt: 'One more' });
        expect(res.statusCode, res.body).toBe(429);
        expect(json<{ error: { code: string; details: { resetsAt: number } } }>(res).error).toMatchObject({ code: 'AI_ALLOWANCE_USED', details: { resetsAt: expect.any(Number) } });
        expect(asked).toHaveLength(0);
      } finally {
        await settingsRepo(w.meta).set('assistant.dailyTokens', 500_000);
      }
    });

    it('makes pictures with the install’s picture maker, kept as the person’s own files, made with AI, on the Designer’s day', async () => {
      const res = await call('dana', 'ai/make/pictures', { prompt: 'A bright shop window in spring', shape: 'wide', count: 2, connectionId: w.connectionId });
      expect(res.statusCode, res.body).toBe(200);
      const data = json<{ data: { pictures: { fileId: string; width: number }[]; asked: number; left: { mine: number } } }>(res).data;
      expect(pictureCalls).toEqual([expect.objectContaining({ prompt: 'A bright shop window in spring', model: 'gpt-image-2', shape: 'wide', count: 2 })]);
      expect(data.pictures).toHaveLength(2);
      expect(data.left.mine).toBe(18);
      for (const picture of data.pictures) {
        const file = (await filesRepo(w.meta).findById(picture.fileId))!;
        expect(file).toMatchObject({ uploadedBy: w.people.dana, attachedAt: null, entityConnectionId: w.connectionId, made: { by: 'ai', service: 'openai', model: 'gpt-image-2' } });
      }
    });

    it('gives the day back when the service proves nothing was made, and says a refusal', async () => {
      const busy = await call('dana', 'ai/make/pictures', { prompt: 'busy now', count: 3 });
      expect(busy.statusCode, busy.body).toBe(502);
      const refused = await call('dana', 'ai/make/pictures', { prompt: 'please refuse this', count: 1 });
      expect(json<{ error: { code: string } }>(refused).error.code).toBe('AI_PICTURE_REFUSED');
      // The busy three came back; the refused one stays counted (the service may have charged it).
      const ok = await call('dana', 'ai/make/pictures', { prompt: 'a plain square', count: 1 });
      expect(json<{ data: { left: { mine: number } } }>(ok).data.left.mine).toBe(16);
    });

    it('refuses a person without “Make content with AI”, before any model is asked', async () => {
      for (const res of [await call('omar', 'ai/make/text', { prompt: 'hi' }), await call('omar', 'ai/make/pictures', { prompt: 'hi' })]) {
        expect(res.statusCode, res.body).toBe(403);
      }
      expect(asked).toHaveLength(0);
      expect(pictureCalls).toHaveLength(0);
    });
  });
}
