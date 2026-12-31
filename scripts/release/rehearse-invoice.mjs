// SPDX-License-Identifier: MIT
/**
 * Two questions about an installed Adminium, asked by `rehearse-npx.mjs`.
 *
 * WHICH VERSIONS DID A USER GET? The tarball carries ranges, not the lockfile:
 * `npm install` takes the newest version of every library the ranges allow,
 * and no test of the repository ever ran on those. `versionsApart` names each
 * one that is not the lockfile's.
 *
 * DOES IT STILL WORK WITH THEM? A server that starts and answers a health check
 * says little: 0.4.28 did both, and no invoice could be issued on it, because a
 * newer query library had closed a handle one moment earlier. `issueInvoice`
 * goes through what a business does first: sign in, install an app with its
 * add-on, write an invoice, issue it, and get its original, the e-invoice that
 * is made inside the save. That passes through the store, the source, the
 * queue, the add-on runtime, the files and the PDF.
 */
import { createHash } from 'node:crypto';
import { readFileSync } from 'node:fs';

const PINS = JSON.parse(readFileSync(new URL('./rehearse-invoice.json', import.meta.url), 'utf8'));
const DOWNLOADS = 'https://downloads.adminium.dev';
/** The keys whose bytes the rehearsed server runs without a catalogue (`ADMINIUM_ADD_ON_DEV_TRUST`). */
export const REHEARSED_ADD_ONS = PINS.addOn.key;

const sleep = (ms) => new Promise((done) => setTimeout(done, ms));
const integrityOf = (bytes) => `sha512-${createHash('sha512').update(bytes).digest('base64')}`;

/**
 * The installed libraries whose version the lockfile does not have, by name.
 * `installed`: `[path, meta]` of npm's own lockfile. `lockfile`: pnpm-lock.yaml.
 */
export function versionsApart(installed, lockfile) {
  const locked = new Map();
  const packages = /^packages:\n([\s\S]*?)^\S/m.exec(lockfile)?.[1] ?? '';
  for (const [, name, version] of packages.matchAll(/^ {2}'?((?:@[^/'\s]+\/)?[^@'\s]+)@([^:'()\s]+)'?:$/gm)) {
    locked.set(name, [...(locked.get(name) ?? []), version]);
  }
  const apart = new Map();
  for (const [path, meta] of installed) {
    const name = meta.name ?? path.slice(path.lastIndexOf('node_modules/') + 'node_modules/'.length);
    if (/^@adminium(js)?\//.test(name) || locked.get(name)?.includes(meta.version)) continue;
    apart.set(`${name}@${meta.version}`, { name, version: meta.version, locked: locked.get(name) ?? [] });
  }
  return [...apart.values()].sort((a, b) => (a.name < b.name ? -1 : a.name > b.name ? 1 : 0));
}

async function fetchPinned(folder, { key, version, integrity }) {
  const url = `${DOWNLOADS}/${folder}/${key}/${key}-${version}.tgz`;
  let last;
  for (let attempt = 0; attempt < 3; attempt += 1) {
    try {
      const response = await fetch(url, { redirect: 'error', signal: AbortSignal.timeout(60_000) });
      if (!response.ok) throw new Error(`GET ${url} answered ${String(response.status)}`);
      const bytes = Buffer.from(await response.arrayBuffer());
      if (integrityOf(bytes) !== integrity) throw new Error(`${url} is not the file that was pinned`);
      return bytes;
    } catch (error) {
      last = error;
      await sleep(3_000);
    }
  }
  throw last;
}

/** Issues one invoice on the server at `base`, a fresh one, and throws unless its original comes. */
export async function issueInvoice({ base, setupToken, log }) {
  let cookie = '';
  let csrf = '';
  async function send(method, path, body) {
    for (let attempt = 0; ; attempt += 1) {
      const raw = Buffer.isBuffer(body);
      const response = await fetch(`${base}${path}`, {
        method,
        headers: {
          origin: base,
          ...(cookie === '' ? {} : { cookie }),
          ...(csrf === '' || method === 'GET' ? {} : { 'x-adminium-csrf': csrf }),
          ...(body === undefined ? {} : { 'content-type': raw ? 'application/octet-stream' : 'application/json' }),
        },
        ...(body === undefined ? {} : { body: raw ? new Uint8Array(body) : JSON.stringify(body) }),
      });
      const set = response.headers.getSetCookie();
      if (set.length > 0) cookie = set.map((one) => one.split(';')[0]).join('; ');
      const text = await response.text();
      // Busy, or another save was first: what any client does is ask again.
      if ((response.status === 429 || text.includes('WRITE_CONFLICT') || text.includes('BEING_MADE')) && attempt < 40) {
        await sleep(1_000);
        continue;
      }
      if (!response.ok) throw new Error(`${method} ${path} answered ${String(response.status)}: ${text.slice(0, 1_500)}`);
      return text === '' ? null : JSON.parse(text);
    }
  }

  // A password of this run only, for a server that is thrown away.
  const owner = { email: 'owner@rehearsal.test', password: `${createHash('sha256').update(String(process.hrtime.bigint())).digest('hex').slice(0, 24)}Aa1!`, name: 'Rehearsal' };
  await send('POST', '/api/v1/setup/super-admin', { ...owner, ...(setupToken === undefined ? {} : { setupToken }) });
  await send('POST', '/api/v1/auth/login', { email: owner.email, password: owner.password });
  csrf = (await send('GET', '/api/v1/bootstrap')).data.csrfToken;

  const connectionId = (await send('GET', '/api/v1/connections')).connections[0]?.id;
  if (connectionId === undefined) throw new Error('the server knows no database to install an app into');
  await send('PATCH', `/api/v1/connections/${connectionId}`, { timezone: 'UTC', currency: 'EUR' });
  for (const [folder, pin] of [['add-ons', PINS.addOn], ['apps', PINS.app]]) {
    await send('POST', `/api/v1/${folder}/upload?expectedSha512=${encodeURIComponent(pin.integrity)}`, await fetchPinned(folder, pin));
  }
  const app = { key: PINS.app.key, version: PINS.app.version, connectionId };
  let version = PINS.addOn.version;
  let asked;
  let drifts = 0;
  for (let attempt = 0; ; attempt += 1) {
    const { plan } = await send('POST', '/api/v1/apps/plan', { ...app, addOns: [PINS.addOn.key] });
    // Once the server has read the list of add-ons, it installs the newest one released, and asks for its file first.
    const offered = plan.addOns?.find((one) => one.key === PINS.addOn.key)?.offeredVersion;
    if (typeof offered === 'string') version = offered;
    if (attempt < 30 && plan.problems?.some((one) => one.code === 'ADD_ON_DOWNLOAD_REQUIRED')) {
      if (asked !== version) await send('POST', '/api/v1/add-ons/download', { key: PINS.addOn.key, version });
      asked = version;
      await sleep(2_000);
      continue;
    }
    if (!plan.installable) throw new Error(`the app cannot be installed: ${JSON.stringify(plan.problems)}`);
    try {
      await send('POST', '/api/v1/apps/install', { ...app, planChecksum: plan.checksum, publicAccess: true, addOns: [{ key: PINS.addOn.key, version }] });
      break;
    } catch (error) {
      // A new server reads the list of add-ons in its first seconds, and then asks for a new check.
      drifts += 1;
      if (drifts > 5 || !String(error.message).includes('SCHEMA_DRIFT')) throw error;
      await sleep(2_000);
    }
  }
  log(`✓ invoice: ${PINS.app.key} ${PINS.app.version} is installed, with ${PINS.addOn.key} ${version}`);

  const today = new Date().toISOString().slice(0, 10);
  await send('PUT', '/api/v1/add-ons/invoices/settings', {
    values: {
      business_name: 'Rehearsal Studio', business_lines: ['Turmweg 3', '10115 Berlin'], tax_name: 'MwSt.', tax_number: '12/345/67890', default_tax_rate: 19,
      payment_instructions: 'IBAN DE02 1203 0000 0000 2020 51', seller_street: 'Turmweg 3', seller_postcode: '10115', seller_city: 'Berlin', seller_country: 'DE',
      vat_id: 'DE123456788', contact_name: 'Nadia Cole', contact_phone: '+49 30 1234567', contact_email: 'mail@rehearsal.test',
    },
  });
  await send('PUT', '/api/v1/add-ons/invoices/settings', { values: { einvoices_from: today } });

  const { model } = await send('GET', `/api/v1/connections/${connectionId}/schema`);
  const at = (name) => {
    const table = model.tables.find((one) => one.name === `${PINS.app.key}_${name}`);
    if (table === undefined) throw new Error(`the app has no table ${name}`);
    return `/api/v1/data/${connectionId}/${encodeURIComponent(table.id)}`;
  };
  const make = async (table, values) => (await send('POST', at(table), { values })).data.id;
  const client = await make('clients', { company: 'Kontor Lindner GmbH', contact_name: 'Jo Lindner', email: 'jo@kontor-lindner.test', address: 'Speicherstr. 12', postcode: '20457', city: 'Hamburg', country: 'DE', language: 'de-DE' });
  const invoice = await make('invoices', { client_id: client, title: 'Gestaltung', terms: 'net14', service_from: today });
  await make('invoice_lines', { document_id: invoice, position: 1, description: 'Gestaltung', qty: '2', rate: '600' });
  await send('PATCH', `${at('invoices')}/${String(invoice)}`, { values: { status: 'sent' } });

  const drawn = await send('POST', `/api/v1/apps/${PINS.app.key}/documents/render`, { kind: 'invoice', ref: 'invoices', pk: { id: invoice }, locale: 'de-DE' });
  const file = await fetch(`${base}${drawn.contentUrl}`, { headers: { cookie } });
  const pdf = Buffer.from(await file.arrayBuffer());
  const { original } = drawn.document;
  if (!file.ok || !pdf.subarray(0, 5).equals(Buffer.from('%PDF-'))) throw new Error(`the invoice is no PDF (HTTP ${String(file.status)}, ${String(pdf.length)} bytes)`);
  if (original?.format !== 'zugferd' || !pdf.includes('factur-x.xml')) throw new Error(`an invoice was issued without its original: ${JSON.stringify(original ?? null)}`);
  log(`✓ invoice: issued, and its original is there (${original.format} ${original.profile}, ${String(Math.round(pdf.length / 1024))} KB)`);
}
