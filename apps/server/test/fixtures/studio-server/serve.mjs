// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Adminium Studio's own API (`studio-api@1`) from a checkout of adminium.app, served on the
 * loopback with fake providers, for `test/ai-studio-e2e.test.ts`.
 *
 *   node serve.mjs <adminium.app checkout>
 *
 * It builds the service the way that checkout's own tests do (`test/studio-presets.test.ts`): an
 * in-memory store, its fake Docker, made-up provider keys, one paid installation with credits to
 * spare. The text provider answers every step with a sample of the JSON schema it was asked for;
 * the picture provider with a small real PNG. Nothing reaches a network. It prints one line,
 * `{"url":…,"token":…}`, once it listens, and runs until it is killed. Nothing is written into the
 * checkout: the store is in memory and the data folder is a temporary one.
 */
import { mkdtempSync } from 'node:fs';
import { createServer } from 'node:http';
import { tmpdir } from 'node:os';
import { join } from 'node:path';
import { pathToFileURL } from 'node:url';
import { crc32, deflateSync } from 'node:zlib';

const root = process.argv[2];
if (!root) throw new Error('usage: node serve.mjs <adminium.app checkout>');
const from = (path) => import(pathToFileURL(join(root, path)).href);

const { Store } = await from('src/lib/store.ts');
const { Control } = await from('src/lib/control.ts');
const { readConfig } = await from('src/lib/config.ts');
const { signIn } = await from('src/lib/accounts.ts');
const { FakeDocker } = await from('test/fake-docker.ts');

/** A 2×2 grey PNG, as a picture model would answer one (base64). */
function png() {
  const chunk = (type, data) => {
    const head = Buffer.alloc(4);
    head.writeUInt32BE(data.length);
    const body = Buffer.concat([Buffer.from(type, 'latin1'), data]);
    const crc = Buffer.alloc(4);
    crc.writeUInt32BE(crc32(body));
    return Buffer.concat([head, body, crc]);
  };
  const ihdr = Buffer.alloc(13);
  ihdr.writeUInt32BE(2, 0);
  ihdr.writeUInt32BE(2, 4);
  ihdr[8] = 8; // bit depth
  ihdr[9] = 0; // greyscale
  const rows = Buffer.from([0, 120, 120, 0, 120, 120]);
  return Buffer.concat([Buffer.from([0x89, 0x50, 0x4e, 0x47, 0x0d, 0x0a, 0x1a, 0x0a]), chunk('IHDR', ihdr), chunk('IDAT', deflateSync(rows)), chunk('IEND', Buffer.alloc(0))]).toString('base64');
}
const PICTURE = png();

/** A value of a JSON schema, as a model that keeps to it would write one: short words, small numbers, two of a list. */
function sample(schema, name = 'value') {
  if (!schema || typeof schema !== 'object') return 'Sample';
  if (Array.isArray(schema.enum)) return schema.enum[0];
  switch (schema.type) {
    case 'object':
      return Object.fromEntries(Object.entries(schema.properties ?? {}).map(([key, sub]) => [key, sample(sub, key)]));
    case 'array':
      return Array.from({ length: Math.max(2, Number(schema.minItems ?? 0)) }, () => sample(schema.items, name));
    case 'integer':
      return 30;
    case 'number':
      return 3;
    case 'boolean':
      return true;
    default:
      return `Sample ${name}`;
  }
}

const store = new Store(':memory:');
const docker = new FakeDocker();
const config = readConfig({
  ADMINIUM_IMAGE: 'ghcr.io/mosofi/adminium:0.3.52',
  PUBLIC_ORIGIN: 'https://adminium.app',
  JOBS: 'off',
  DATA_DIR: mkdtempSync(join(tmpdir(), 'studio-e2e-')),
  ARCHIVE_KEY: 'cd'.repeat(32),
  HASH_SECRET: 'hash-secret-for-tests',
});
const control = new Control(store, docker, config, () => Date.UTC(2026, 11, 19, 9, 0, 0));
control.fleet.readProc = async () => null;
control.fleet.appReady = async () => true;
control.ai.fetch = async (input, init) => {
  const url = String(input);
  const body = JSON.parse(String(init?.body ?? '{}'));
  if (url.endsWith('/images/generations')) return Response.json({ data: Array.from({ length: Number(body.n ?? 1) }, () => ({ b64_json: PICTURE })) });
  const schema = body.output_config?.format?.schema;
  return Response.json({ id: 'msg_fake', type: 'message', role: 'assistant', content: [{ type: 'text', text: JSON.stringify(sample(schema)) }], stop_reason: 'end_turn', usage: { input_tokens: 1000, output_tokens: 200 } });
};
for (const [provider, model, uses, extra] of [
  ['anthropic', 'claude-sonnet-5-5', ['paid_studio_text'], {}],
  ['anthropic', 'claude-haiku-5-5', ['paid_studio_text'], { priceIn: '0.10', priceOut: '0.50' }],
  ['openai', 'gpt-image-2', ['paid_studio_images'], { priceIn: '5', priceOut: '40', priceImage: '0.053' }],
]) {
  const made = control.addAiKey({ provider, baseUrl: '', apiKey: `test-key-not-real-${model}`, model, priceIn: '2', priceOut: '10', uses, ...extra });
  if (!made.ok) throw new Error(made.error);
}

const account = signIn(store, { email: 'studio-e2e@example.com', ip: '203.0.113.9', now: Date.UTC(2026, 11, 19) });
if (!account.ok) throw new Error('sign-in failed');
control.fleet.updateCapacity('local', { slots: '10', reserve: '0', awakeLimit: '10' });
const created = await control.createInstallation(account.account, { name: 'studio-e2e', country: 'US', terms: true });
if (!created.ok) throw new Error(created.error);
await control.settled();
const installationId = created.installation.id;
// A paying customer with credits to spare: every run here is charged its list and passes.
control.ai.paidBudget = (row) => (row.id === installationId ? { resetsAt: Date.UTC(2027, 0, 1), remainingUsd: 500 } : null);
const token = docker.containers.get('aapp-studio-e2e').spec.env.ADMINIUM_AI_COMPATIBLE_API_KEY;

const server = createServer(async (req, res) => {
  const chunks = [];
  for await (const chunk of req) chunks.push(chunk);
  const url = new URL(req.url ?? '/', 'http://127.0.0.1');
  const path = url.pathname.replace(/^\/studio\/v1\/?/, '');
  const headers = new Headers();
  for (const [name, value] of Object.entries(req.headers)) if (typeof value === 'string') headers.set(name, value);
  const body = chunks.length > 0 ? Buffer.concat(chunks) : undefined;
  const answer = await control.studio.handle(new Request(`https://adminium.app${url.pathname}${url.search}`, { method: req.method, headers, ...(body === undefined || req.method === 'GET' ? {} : { body }) }), path);
  res.writeHead(answer.status, Object.fromEntries(answer.headers.entries()));
  res.end(Buffer.from(await answer.arrayBuffer()));
});
server.listen(0, '127.0.0.1', () => {
  process.stdout.write(`${JSON.stringify({ url: `http://127.0.0.1:${server.address().port}/studio/v1`, token })}\n`);
});
