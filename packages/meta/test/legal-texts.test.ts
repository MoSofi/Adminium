// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Legal texts in the meta store (0161), on every available engine: a store
 * from before the wave upgrades with empty tables; each install keeps its own
 * numbered, locked versions beside the server's; numbers are gapless per
 * scope, also when publishes cross; several scopes publish together or not at
 * all; uninstalling an install keeps its versions and stops finding them for
 * it; a long text survives whole (MySQL's `longtext`).
 */
import { describe, expect, it } from 'vitest';

import {
  ALL_MIGRATIONS,
  applyMigrations,
  connectionsRepo,
  LEGAL_ADDRESS_WIDTH,
  LEGAL_SERVER_SCOPE,
  legalTextsRepo,
  manifestsRepo,
  outboxDayCountsRepo,
  type MetaDb,
} from '../src/index.js';
import { listTables, migrateOnly, TEST_DIALECTS, useMetaDb } from './helpers/db.js';

const crypto = { encrypt: (v: string) => v, decrypt: (v: string) => v };
const T0 = 1_750_000_000_000;
const ANNA = { id: 'usr_anna', name: 'Anna' };

async function installOf(meta: MetaDb, slug = ''): Promise<{ installId: string; connectionId: string }> {
  const connectionId = (await connectionsRepo(meta, crypto).create({ name: `shop${slug}`, engine: 'postgres', introspectDsn: `postgres://ro@db.internal:5432/shop${slug}` })).id;
  const install = await manifestsRepo(meta, crypto).install({ manifestKey: 'shop', version: '1.0.0', kind: 'app', source: 'file', document: {}, connectionId, scopeKey: connectionId, instanceSlug: slug });
  return { installId: install.row.id, connectionId };
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`legal texts in the meta store [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('upgrades a store from before the wave with the four tables, empty', async () => {
      // `useMetaDb` applied every wave; the ledger names this one and the tables are there with no rows.
      const tables = await listTables(meta());
      for (const name of ['adminium_legal_sources', 'adminium_legal_drafts', 'adminium_legal_versions', 'adminium_legal_texts']) expect(tables).toContain(name);
      expect(ALL_MIGRATIONS.map((m) => m.name)).toContain('0161_legal_texts');
      expect(await legalTextsRepo(meta()).sources()).toEqual([]);
    });

    it('starts an install own and empty, with its address at full width', async () => {
      const { installId, connectionId } = await installOf(meta());
      const repo = legalTextsRepo(meta());
      const address = `shop~${'b'.repeat(LEGAL_ADDRESS_WIDTH - 5)}`;
      const made = await repo.ensureInstall({ installId, appKey: 'shop', address, connectionId }, T0);
      expect(made).toMatchObject({ scope: installId, installId, appKey: 'shop', address, identity: null });
      // Made again: the same row.
      expect(await repo.ensureInstall({ installId, appKey: 'shop', address, connectionId }, T0 + 1)).toEqual(made);
      expect(await repo.latest(installId)).toBeNull();
      expect(await repo.drafts(installId)).toEqual([]);
      expect(await repo.sourceOfInstall(installId)).toEqual(made);
    });

    it('numbers each scope on its own, one more each time, and keeps every version whole', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      const b = await installOf(meta(), 'b');
      await repo.ensureServer(T0);
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      await repo.ensureInstall({ installId: b.installId, appKey: 'shop', address: 'shop~b', connectionId: b.connectionId }, T0);
      const [s1] = await repo.publish([{ scope: LEGAL_SERVER_SCOPE, cause: 'publish', texts: [{ kind: 'privacy', body: 'Server privacy', fromServerNumber: null }] }], ANNA, T0);
      const [a1] = await repo.publish([{ scope: a.installId, cause: 'publish', texts: [{ kind: 'terms', body: 'A terms 1', fromServerNumber: null }, { kind: 'legal_notice', body: 'A notice', fromServerNumber: null }] }], ANNA, T0 + 1);
      const [a2] = await repo.publish([{ scope: a.installId, cause: 'publish', texts: [{ kind: 'terms', body: 'A terms 2', fromServerNumber: null }, { kind: 'privacy', body: 'Server privacy', fromServerNumber: 1 }] }], ANNA, T0 + 2);
      const [b1] = await repo.publish([{ scope: b.installId, cause: 'publish', texts: [{ kind: 'terms', body: 'B terms', fromServerNumber: null }] }], { id: null, name: null }, T0 + 3);
      expect([s1!.number, a1!.number, a2!.number, b1!.number]).toEqual([1, 1, 2, 1]);

      const latest = await repo.latest(a.installId);
      expect(latest).toMatchObject({ number: 2, cause: 'publish', publishedAt: T0 + 2, publishedBy: 'usr_anna', publishedByName: 'Anna' });
      // In kind order, the server's text naming the server version it came from.
      expect(latest!.texts).toEqual([
        { kind: 'privacy', body: 'Server privacy', fromServerNumber: 1, language: null },
        { kind: 'terms', body: 'A terms 2', fromServerNumber: null, language: null },
      ]);
      expect((await repo.version(a.installId, 1))!.texts.map((text) => text.body)).toEqual(['A notice', 'A terms 1']);
      expect((await repo.versionById(b1!.id))!.texts).toEqual([{ kind: 'terms', body: 'B terms', fromServerNumber: null, language: null }]);
      // A version keeps the language each text was published in, on every engine.
      const [b2] = await repo.publish([{ scope: b.installId, cause: 'publish', texts: [{ kind: 'terms', body: 'B terms', fromServerNumber: null, language: 'zh-Hant-TW' }] }], ANNA, T0 + 4);
      expect((await repo.versionById(b2!.id))!.texts).toEqual([{ kind: 'terms', body: 'B terms', fromServerNumber: null, language: 'zh-Hant-TW' }]);
      expect((await repo.history(a.installId)).map((one) => [one.number, one.kinds.map((k) => k.kind)])).toEqual([
        [2, ['privacy', 'terms']],
        [1, ['legal_notice', 'terms']],
      ]);
      expect(Object.fromEntries(await repo.latestNumbers([a.installId, b.installId, LEGAL_SERVER_SCOPE, 'nobody']))).toEqual({ [a.installId]: 2, [b.installId]: 2, [LEGAL_SERVER_SCOPE]: 1 });
    });

    it('keeps numbers gapless when publishes cross', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      const made = await Promise.all(
        Array.from({ length: 8 }, (_, i) => repo.publish([{ scope: a.installId, cause: 'publish', texts: [{ kind: 'terms', body: `Terms ${String(i)}`, fromServerNumber: null }] }], ANNA, T0 + i)),
      );
      expect(made.map(([one]) => one!.number).sort((x, y) => x - y)).toEqual([1, 2, 3, 4, 5, 6, 7, 8]);
      expect((await repo.history(a.installId)).map((one) => one.number)).toEqual([8, 7, 6, 5, 4, 3, 2, 1]);
    });

    it('publishes several scopes together or not at all', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureServer(T0);
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      const both = await repo.publish(
        [
          { scope: LEGAL_SERVER_SCOPE, cause: 'publish', texts: [{ kind: 'legal_notice', body: 'Server notice', fromServerNumber: null }] },
          { scope: a.installId, cause: 'server', texts: [{ kind: 'legal_notice', body: 'Server notice', fromServerNumber: 1 }] },
        ],
        ANNA,
        T0,
      );
      expect(both.map((one) => [one.scope, one.number, one.cause])).toEqual([
        [LEGAL_SERVER_SCOPE, 1, 'publish'],
        [a.installId, 1, 'server'],
      ]);
      // A scope that is not there fails the whole publish: the server's set does not move on alone.
      await expect(
        repo.publish(
          [
            { scope: LEGAL_SERVER_SCOPE, cause: 'publish', texts: [{ kind: 'legal_notice', body: 'Server notice 2', fromServerNumber: null }] },
            { scope: 'gone', cause: 'server', texts: [{ kind: 'legal_notice', body: 'Server notice 2', fromServerNumber: 2 }] },
          ],
          ANNA,
          T0 + 1,
        ),
      ).rejects.toThrow();
      expect((await repo.latest(LEGAL_SERVER_SCOPE))!.number).toBe(1);
      await expect(repo.publish([{ scope: a.installId, cause: 'publish', texts: [] }, { scope: a.installId, cause: 'publish', texts: [] }], ANNA)).rejects.toThrow(/once per publish/);
    });

    it('plans a publish inside its transaction, naming the server number it is given', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureServer(T0);
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      await repo.saveDraft(a.installId, 'privacy', { followsServer: true }, ANNA, T0);
      await repo.publish([{ scope: LEGAL_SERVER_SCOPE, cause: 'publish', texts: [{ kind: 'privacy', body: 'Server privacy 1', fromServerNumber: null }] }], ANNA, T0);
      // Two server publishes cross: each copies into the follower the number it was given, and builds on what the other wrote.
      const plan = (body: string) => async (reads: { latest: (scope: string) => Promise<{ texts: { kind: string; body: string; fromServerNumber: number | null }[] } | null>; followers: (kind: 'privacy') => Promise<{ scope: string }[]> }) => {
        const follower = (await reads.followers('privacy'))[0]!;
        const theirs = await reads.latest(follower.scope);
        const kept = (theirs?.texts ?? []).filter((text) => text.kind !== 'privacy').map((text) => ({ ...text, kind: text.kind as 'terms' }));
        return [
          { scope: LEGAL_SERVER_SCOPE, cause: 'publish' as const, texts: [{ kind: 'privacy' as const, body, fromServerNumber: null }] },
          { scope: follower.scope, cause: 'server' as const, texts: [...kept, { kind: 'privacy' as const, body, fromServerNumber: 'this' as const }] },
        ];
      };
      await Promise.all([repo.publish(plan('Server privacy 2'), ANNA, T0 + 1), repo.publish(plan('Server privacy 3'), ANNA, T0 + 2)]);
      expect((await repo.history(LEGAL_SERVER_SCOPE)).map((one) => one.number)).toEqual([3, 2, 1]);
      const copies = await repo.history(a.installId);
      expect(copies.map((one) => [one.number, one.kinds[0]!.fromServerNumber])).toEqual([
        [2, 3],
        [1, 2],
      ]);
      const server3 = await repo.version(LEGAL_SERVER_SCOPE, 3);
      expect((await repo.latest(a.installId))!.texts[0]!.body).toBe(server3!.texts[0]!.body);
    });

    it('keeps drafts and the follow switch per scope and kind, and finds the installs that follow', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      const b = await installOf(meta(), 'b');
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      await repo.ensureInstall({ installId: b.installId, appKey: 'shop', address: 'shop~b', connectionId: b.connectionId }, T0);
      const saved = await repo.saveDraft(a.installId, 'terms', { body: 'Draft terms' }, ANNA, T0);
      expect(saved).toEqual({ scope: a.installId, kind: 'terms', body: 'Draft terms', followsServer: false, language: null, updatedAt: T0, updatedBy: 'usr_anna', updatedByName: 'Anna' });
      // The language it is written in is kept beside it, and stays when a later save leaves it out.
      expect(await repo.saveDraft(a.installId, 'terms', { language: 'de-DE' }, ANNA, T0)).toMatchObject({ body: 'Draft terms', language: 'de-DE' });
      expect(await repo.saveDraft(a.installId, 'terms', { body: 'Draft terms' }, ANNA, T0)).toMatchObject({ language: 'de-DE' });
      expect(await repo.saveDraft(a.installId, 'terms', { language: null }, ANNA, T0)).toMatchObject({ language: null });
      // The switch is kept beside the body, which stays as it was.
      expect(await repo.saveDraft(a.installId, 'terms', { followsServer: false }, ANNA, T0 + 1)).toMatchObject({ body: 'Draft terms', followsServer: false, updatedAt: T0 + 1 });
      await repo.saveDraft(a.installId, 'privacy', { followsServer: true }, ANNA, T0 + 2);
      await repo.saveDraft(b.installId, 'privacy', { body: 'B privacy', followsServer: false }, ANNA, T0 + 2);
      expect((await repo.drafts(a.installId)).map((one) => [one.kind, one.followsServer])).toEqual([
        ['privacy', true],
        ['terms', false],
      ]);
      expect((await repo.followers('privacy')).map((one) => one.scope)).toEqual([a.installId]);
      expect(await repo.followers('legal_notice')).toEqual([]);
    });

    it('keeps an identity per install', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      const identity = { name: 'Kestrel Cycles', address: 'Hauptstr. 1\n10115 Berlin', email: 'hi@kestrel.example', profession: { title: 'Zahnarzt', chamber: 'Zahnärztekammer Berlin' } };
      await repo.setIdentity(a.installId, identity, 'usr_anna', T0);
      expect(await repo.source(a.installId)).toMatchObject({ identity, identityUpdatedAt: T0, identityUpdatedBy: 'usr_anna' });
      await repo.setIdentity(a.installId, null, null, T0 + 1);
      expect((await repo.source(a.installId))!.identity).toBeNull();
    });

    it('keeps an uninstalled install\'s versions and never finds them for it again', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      await repo.saveDraft(a.installId, 'privacy', { followsServer: true }, ANNA, T0);
      const [v1] = await repo.publish([{ scope: a.installId, cause: 'publish', texts: [{ kind: 'terms', body: 'Accepted terms', fromServerNumber: null }] }], ANNA, T0);
      expect(await manifestsRepo(meta(), crypto).uninstall(a.installId)).toBe(true);
      // The link is gone; the scope, its app key, address and versions stay.
      expect(await repo.sourceOfInstall(a.installId)).toBeNull();
      expect(await repo.source(a.installId)).toMatchObject({ scope: a.installId, installId: null, appKey: 'shop', address: 'shop', connectionId: a.connectionId });
      expect((await repo.versionById(v1!.id))!.texts).toEqual([{ kind: 'terms', body: 'Accepted terms', fromServerNumber: null, language: null }]);
      expect(await repo.followers('privacy')).toEqual([]);
      // A later install of the same app starts its own scope, empty.
      const again = await installOf(meta(), 'again');
      const fresh = await repo.ensureInstall({ installId: again.installId, appKey: 'shop', address: 'shop', connectionId: again.connectionId }, T0 + 1);
      expect(fresh.scope).toBe(again.installId);
      expect(await repo.latest(again.installId)).toBeNull();
    });

    it('keeps a long text whole', async () => {
      const repo = legalTextsRepo(meta());
      const a = await installOf(meta());
      await repo.ensureInstall({ installId: a.installId, appKey: 'shop', address: 'shop', connectionId: a.connectionId }, T0);
      // Past MySQL's 65,535-byte `text`, in multi-byte letters.
      const body = 'Widerrufsbelehrung — Ä Ö Ü ß. '.repeat(4000);
      await repo.saveDraft(a.installId, 'withdrawal_info', { body }, ANNA, T0);
      await repo.publish([{ scope: a.installId, cause: 'publish', texts: [{ kind: 'withdrawal_info', body, fromServerNumber: null }] }], ANNA, T0);
      expect((await repo.draft(a.installId, 'withdrawal_info'))!.body).toBe(body);
      expect((await repo.latest(a.installId))!.texts[0]!.body).toBe(body);
    });
  });
}

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`an app's earlier legal texts, and a producer's daily cap [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);

    it('copies earlier versions with their numbers, dates and publisher, once, with the marker in the same write', async () => {
      const { installId, connectionId } = await installOf(meta());
      const repo = legalTextsRepo(meta());
      await repo.ensureInstall({ installId, appKey: 'shop', address: 'shop', connectionId }, T0);
      expect(await repo.importMarker(installId)).toBeNull();
      const versions = [
        { number: 2, publishedAt: T0 - 5_000, publishedByName: 'Ada', texts: [{ kind: 'terms' as const, body: 'Terms two' }] },
        { number: 3, publishedAt: T0 - 1_000, publishedByName: null, texts: [{ kind: 'terms' as const, body: 'Terms three' }, { kind: 'privacy' as const, body: 'Privacy' }] },
      ];
      expect(await repo.importVersions(installId, installId, 'versions', versions, T0)).toEqual({ made: 2 });
      const history = await repo.history(installId);
      expect(history.map((one) => [one.number, one.cause, one.publishedAt, one.publishedBy, one.publishedByName])).toEqual([
        [3, 'import', T0 - 1_000, null, null],
        [2, 'import', T0 - 5_000, null, 'Ada'],
      ]);
      expect(await repo.importMarker(installId)).toMatchObject({ state: 'done', outcome: 'published', versions: 2, source: 'versions', error: null, doneAt: T0 });
      // Again: nothing twice. The next publish follows the highest.
      expect(await repo.importVersions(installId, installId, 'versions', versions, T0 + 1)).toEqual({ made: 0 });
      expect((await repo.history(installId)).map((one) => one.number)).toEqual([3, 2]);
      const [next] = await repo.publish([{ scope: installId, cause: 'publish', texts: [{ kind: 'terms', body: 'Terms four', fromServerNumber: null }] }], ANNA, T0 + 2);
      expect(next!.number).toBe(4);
    });

    it('copies nothing beside a draft of the owner when asked to step aside for one', async () => {
      const { installId, connectionId } = await installOf(meta(), 'd');
      const repo = legalTextsRepo(meta());
      await repo.ensureInstall({ installId, appKey: 'shop', address: 'shop~d', connectionId }, T0);
      const old = [{ number: 1, publishedAt: T0, publishedByName: null, texts: [{ kind: 'terms' as const, body: 'Old terms' }] }];
      await repo.saveDraft(installId, 'privacy', { body: 'Privacy, being written' }, { id: null, name: 'Anna' }, T0);
      expect(await repo.importVersions(installId, installId, 'versions', old, T0, { besideDrafts: true })).toEqual({ theirs: true });
      expect(await repo.history(installId)).toEqual([]);
      expect(await repo.importMarker(installId)).toBeNull();
      // A first try is not asked to: a draft alone does not stop it.
      expect(await repo.importVersions(installId, installId, 'versions', old, T0)).toEqual({ made: 1 });
    });

    it('copies nothing into a scope with a version of its own, and keeps a failure on the marker', async () => {
      const { installId, connectionId } = await installOf(meta(), 'b');
      const repo = legalTextsRepo(meta());
      await repo.ensureInstall({ installId, appKey: 'shop', address: 'shop~b', connectionId }, T0);
      await repo.publish([{ scope: installId, cause: 'publish', texts: [{ kind: 'terms', body: 'Own terms', fromServerNumber: null }] }], ANNA, T0);
      expect(await repo.importVersions(installId, installId, 'settings', [{ number: 1, publishedAt: T0, publishedByName: null, texts: [{ kind: 'terms', body: 'Old terms' }] }], T0)).toEqual({ theirs: true });
      expect((await repo.history(installId)).map((one) => [one.number, one.cause])).toEqual([[1, 'publish']]);
      expect(await repo.importMarker(installId)).toBeNull();
      await repo.markImport(installId, { source: 'settings', state: 'failed', outcome: null, versions: 0, error: 'x'.repeat(900) }, T0);
      expect(await repo.importMarker(installId)).toMatchObject({ state: 'failed', doneAt: null, error: 'x'.repeat(500) });
      await repo.markImport(installId, { source: 'settings', state: 'done', outcome: 'drafts', versions: 0, error: null }, T0 + 1);
      expect(await repo.importMarker(installId)).toMatchObject({ state: 'done', outcome: 'drafts', error: null, doneAt: T0 + 1 });
    });

    it('lets so many go per install, kind and day, and no more, even when they ask at once', async () => {
      const a = (await installOf(meta(), 'c')).installId;
      const b = (await installOf(meta(), 'd')).installId;
      const counts = outboxDayCountsRepo(meta());
      const taken = await Promise.all(Array.from({ length: 6 }, () => counts.take(a, 'receipt', '2026-12-02', 4)));
      expect(taken.filter(Boolean)).toHaveLength(4);
      expect(await counts.used(a, 'receipt', '2026-12-02')).toBe(4);
      // Another day, another kind, another install: each its own.
      expect(await counts.take(a, 'receipt', '2026-12-03', 4)).toBe(true);
      expect(await counts.take(a, 'other', '2026-12-02', 4)).toBe(true);
      expect(await counts.take(b, 'receipt', '2026-12-02', 4)).toBe(true);
      expect(await counts.used(b, 'receipt', '2026-12-02')).toBe(1);
      await expect(counts.take(a, 'receipt', '2 Dec', 4)).rejects.toThrow('YYYY-MM-DD');
      // A place given back (its message was not kept) is free again; never below nothing.
      await counts.giveBack(a, 'receipt', '2026-12-02');
      expect(await counts.used(a, 'receipt', '2026-12-02')).toBe(3);
      expect(await counts.take(a, 'receipt', '2026-12-02', 4)).toBe(true);
      expect(await counts.take(a, 'receipt', '2026-12-02', 4)).toBe(false);
      await counts.giveBack(b, 'receipt', '2026-12-04');
      expect(await counts.used(b, 'receipt', '2026-12-04')).toBe(0);
      await counts.giveBack(b, 'receipt', '2026-12-02');
      await counts.giveBack(b, 'receipt', '2026-12-02');
      expect(await counts.used(b, 'receipt', '2026-12-02')).toBe(0);
    });
  });
}

describe('the 0161 wave on a store from before it', () => {
  const pre = ALL_MIGRATIONS.filter((m) => m.name < '0161_legal_texts');
  for (const dialect of TEST_DIALECTS) {
    it.skipIf(!dialect.available)(`adds the tables and nothing else [${dialect.name}]`, async () => {
      const t = await dialect.make();
      try {
        await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: pre });
        expect(await listTables(t.meta)).not.toContain('adminium_legal_sources');
        // Up to this wave only: a later one is its own test's.
        const upTo = ALL_MIGRATIONS.filter((m) => m.name <= '0161_legal_texts');
        const { applied } = await applyMigrations(t.meta.db, { dialect: t.meta.dialect, migrations: upTo });
        expect(applied).toEqual(['0161_legal_texts']);
        expect(await listTables(t.meta)).toEqual(expect.arrayContaining(['adminium_legal_sources', 'adminium_legal_drafts', 'adminium_legal_versions', 'adminium_legal_texts', 'adminium_legal_imports', 'adminium_outbox_day_counts']));
      } finally {
        await t.destroy();
      }
    });
  }
});
