// SPDX-License-Identifier: MIT
/**
 * A public demo as an operator sets one up, for the suites that visit it: an
 * ordinary server on a PostgreSQL database with two rows, made into a
 * template, then a demo of it. Needs TEST_POSTGRES_URL, whose login may make
 * databases.
 */
import { randomBytes } from 'node:crypto';
import { mkdtemp, rm } from 'node:fs/promises';
import { tmpdir } from 'node:os';
import { join } from 'node:path';

import { firstRun, settingsRepo } from '@adminium/meta';
import type { LightMyRequestResponse } from 'fastify';
import { expect } from 'vitest';

import { openRuntime, type CliRuntime } from '../src/cli/runtime.js';
import { composeServer, type ComposedServer } from '../src/compose.js';
import { enforceProfile, type Env } from '../src/config/env.js';
import { runIntrospection } from '../src/connections/introspect.js';
import type { ControlPool } from '../src/demo/copies.js';
import { dsnFor } from '../src/demo/routing.js';
import { seedBuiltinEmailTemplates } from '../src/email/builtins.js';
import { emailSecretKey, resolveSmtpConfig } from '../src/email/config.js';
import { openControlPool } from '../src/meta/store.js';
import { makeEnv, TEST_SECRET } from './helpers.js';

export const DEMO_TEST_URL = process.env['TEST_POSTGRES_URL'] || undefined;
export const PASSWORD = 'a-long-enough-test-password-1!';
export const OWNER = { email: 'owner@example.com', password: PASSWORD };
export const HOST = 'shop.demo.example.com';
export const ORIGIN = `https://${HOST}`;
export const ACCOUNTS = [{ label: 'Owner', ...OWNER }];

export interface Answer {
  status: number;
  body: Record<string, unknown>;
  cookies: { name: string; value: string }[];
  setCookie: string;
}

export class DemoServer {
  readonly run = randomBytes(4).toString('hex');
  readonly shop = `demot_${this.run}_shop`;
  readonly template = `demot_${this.run}_template`;
  readonly control = `demot_${this.run}_control`;
  admin!: ControlPool;
  dir!: string;
  env!: Env;
  runtime!: CliRuntime;
  composed!: ComposedServer;
  connection!: string;
  /** The publishable key the shop's own pages carry. */
  pageKey!: string;

  at(database: string): string {
    return dsnFor(DEMO_TEST_URL as string, { database, readOnly: false });
  }

  get demo(): NonNullable<CliRuntime['demo']> {
    return this.runtime.demo as NonNullable<CliRuntime['demo']>;
  }

  async start(from: Env): Promise<void> {
    this.runtime = await openRuntime(from);
    const { runtime } = this;
    await firstRun(runtime.metaStore.meta);
    this.composed = await composeServer({
      env: from,
      metaStore: runtime.metaStore,
      manager: runtime.manager,
      runService: runtime.runService,
      applyService: runtime.applyService,
      allowed: runtime.allowed,
      ...(runtime.demo === undefined ? {} : { demo: runtime.demo }),
      logger: false,
      telemetry: false,
    });
    await this.composed.app.ready();
    await this.composed.addOnsLoaded;
  }

  async stop(): Promise<void> {
    await this.composed.app.close();
    await this.runtime.close();
  }

  /** Every visitor's database there is. */
  async databases(): Promise<string[]> {
    return (await this.admin.query('select datname from pg_database where starts_with(datname, $1) order by 1', [`demo_${this.template}_`])).rows.map((row) => String(row['datname']));
  }

  /** `more`: variables of the demo server's own. `prepare`: what else is set up before the template is made. */
  async setUp(more: Record<string, string> = {}, prepare: (maker: Browser) => Promise<void> = async () => undefined): Promise<void> {
    this.dir = await mkdtemp(join(tmpdir(), 'demo-mode-'));
    this.admin = await openControlPool(DEMO_TEST_URL as string);
    for (const name of [this.shop, this.control]) await this.admin.query(`create database "${name}"`);
    const seed = await openControlPool(this.at(this.shop));
    await seed.query('create table things (id serial primary key, name text not null)');
    await seed.query(`insert into things (name) values ('first'), ('second')`);
    await seed.end();

    const address = new URL(DEMO_TEST_URL as string);
    const base = {
      ADMINIUM_META_URL: this.at(this.shop),
      ADMINIUM_DATA_DIR: this.dir,
      ADMINIUM_DATABASE_HOSTS: `${address.hostname}:${address.port || '5432'}`,
      HOST: '127.0.0.1',
      ADMINIUM_PUBLIC_API_ORIGINS: ORIGIN,
    };
    // The template is made as an operator makes it: an ordinary server set up on it, then stopped.
    await this.start(makeEnv(base));
    const set = await this.composed.app.inject({ method: 'POST', url: '/api/v1/setup/super-admin', payload: { ...OWNER, name: 'Owner' } });
    expect(set.statusCode, set.body).toBe(201);
    const maker = new Browser(this, '192.0.2.1');
    await maker.signIn();
    const made = await maker.send('POST', '/api/v1/connections', { name: 'shop', engine: 'postgres', dsn: this.at(this.shop) });
    expect(made.status, JSON.stringify(made.body)).toBeLessThan(300);
    this.connection = String(made.body['id'] ?? (made.body['data'] as { id?: string } | undefined)?.id);
    const { meta } = this.runtime.metaStore;
    await runIntrospection({ manager: this.runtime.manager, meta, connectionId: this.connection });
    await maker.things();
    await settingsRepo(meta).set('publicApi.enabled', true);
    const key = await maker.send('POST', '/api/v1/public-keys', { name: 'Pages', connectionId: this.connection, access: [{ ref: 'things', methods: ['GET', 'POST'] }] });
    expect(key.status, JSON.stringify(key.body)).toBe(201);
    this.pageKey = String(key.body['token']);
    // A template made on a server with mail and a model set up: neither is reached from a demo.
    const mail = await maker.send('PUT', '/api/v1/settings/email', { smtp: { host: 'smtp.example.com', port: 587, user: '', from: 'Shop <shop@example.com>', secure: false } });
    expect(mail.status, JSON.stringify(mail.body)).toBe(200);
    expect(await resolveSmtpConfig(meta, emailSecretKey(TEST_SECRET))).toMatchObject({ host: 'smtp.example.com' });
    await seedBuiltinEmailTemplates(meta);
    await prepare(maker);
    await this.stop();
    await this.admin.query(`create database "${this.template}" template "${this.shop}"`);

    this.env = enforceProfile(
      makeEnv({
        ...base,
        ADMINIUM_DEMO_MODE: 'on',
        ADMINIUM_PUBLIC_ORIGIN: ORIGIN,
        ADMINIUM_DEMO_CONTROL_URL: this.at(this.control),
        ADMINIUM_DEMO_TEMPLATE: this.template,
        ADMINIUM_DEMO_ACCOUNTS: JSON.stringify(ACCOUNTS),
        ADMINIUM_DEMO_MAX_COPIES: '20',
        ...more,
      }),
    );
    await this.start(this.env);
  }

  async tearDown(): Promise<void> {
    await this.stop().catch(() => undefined);
    for (const name of [...(await this.databases()), this.shop, this.template, this.control]) await this.admin.query(`drop database if exists "${name}" with (force)`);
    await this.admin.end();
    await rm(this.dir, { recursive: true, force: true });
  }
}

/** One browser: its cookies, its token, its address. */
export class Browser {
  readonly jar = new Map<string, string>();
  csrf = '';
  constructor(
    readonly server: DemoServer,
    readonly ip: string,
  ) {}

  /** The answer as it came. */
  async raw(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object | string, headers: Record<string, string> = {}, ip = this.ip): Promise<LightMyRequestResponse> {
    const response = await this.server.composed.app.inject({
      method,
      url,
      remoteAddress: ip,
      headers: { host: HOST, cookie: [...this.jar].map(([name, value]) => `${name}=${value}`).join('; '), ...(this.csrf === '' ? {} : { 'x-csrf-token': this.csrf }), ...headers },
      ...(payload === undefined ? {} : { payload }),
    });
    for (const cookie of response.cookies) this.jar.set(cookie.name, cookie.value);
    return response;
  }

  async send(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', url: string, payload?: object, headers: Record<string, string> = {}): Promise<Answer> {
    const response = await this.raw(method, url, payload, headers);
    return {
      status: response.statusCode,
      body: response.headers['content-type']?.toString().startsWith('application/json') === true ? response.json<Record<string, unknown>>() : {},
      cookies: response.cookies,
      setCookie: [response.headers['set-cookie'] ?? []].flat().join('\n'),
    };
  }

  async signIn(): Promise<Answer> {
    const answer = await this.send('POST', '/api/v1/auth/login', OWNER);
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    this.csrf = String((((await this.send('GET', '/api/v1/bootstrap')).body['data'] ?? {}) as Record<string, unknown>)['csrfToken']);
    return answer;
  }

  async things(): Promise<string[]> {
    const answer = await this.send('GET', `/api/v1/data/${this.server.connection}/things?limit=50`);
    expect(answer.status, JSON.stringify(answer.body)).toBe(200);
    return (answer.body['data'] as { name: string }[]).map((row) => row.name).sort();
  }
}
