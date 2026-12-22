// SPDX-License-Identifier: MIT
/**
 * What a sender may do in a stretch of time, counted on one row however many
 * ask at once, and an open sign-in found by its own subject and by the address
 * it was sent to, on every engine.
 */
import { describe, expect, it } from 'vitest';

import { connectionsRepo, publicChallengesRepo, publicKeysRepo, publicScopesRepo, type DsnCrypto } from '../src/index.js';
import { TEST_DIALECTS, migrateOnly, useMetaDb } from './helpers/db.js';

const crypto: DsnCrypto = { encrypt: (plain) => `enc:test:${plain}`, decrypt: (token) => token.slice('enc:test:'.length) };
const DAY = 86_400_000;
const T0 = 400 * DAY;

for (const dialect of TEST_DIALECTS) {
  describe.skipIf(!dialect.available)(`counts and open sign-ins of the public doors [${dialect.name}]`, () => {
    const meta = useMetaDb(dialect, migrateOnly);
    const keyId = async (): Promise<string> => {
      const connectionId = (await connectionsRepo(meta(), crypto).create({ name: 'studio', engine: 'postgres', introspectDsn: 'postgres://ro:s@db/studio' })).id;
      const scope = await publicScopesRepo(meta()).create({ connectionId, side: 'customer', name: 'studio', timezone: 'Europe/Berlin', document: '{"version":1,"resources":[]}' }, T0);
      return (await publicKeysRepo(meta()).create({ name: 'page', prefix: 'adm_pub_win00001', tokenHash: 'h'.repeat(64), tokenEncrypted: 'sealed', scopeId: scope.id, side: 'customer', appKey: 'studio' }, T0)).id;
    };

    it('lets so many through in a stretch, all at once or one by one, and begins again with the next', async () => {
      const key = await keyId();
      const repo = publicChallengesRepo(meta());
      const day = { purpose: 'invite-mails', windowMs: DAY, max: 5 };
      const at = await Promise.all(Array.from({ length: 12 }, () => repo.chargeWindow('people:1', key, day, T0)));
      expect(at.filter(Boolean)).toHaveLength(5);
      expect(await repo.chargeWindow('people:1', key, day, T0 + DAY - 1)).toBe(false);
      // Somebody else, another purpose and the next day each count for themselves.
      expect(await repo.chargeWindow('people:2', key, day, T0)).toBe(true);
      expect(await repo.chargeWindow('people:1', key, { ...day, purpose: 'other' }, T0)).toBe(true);
      expect(await repo.chargeWindow('people:1', key, day, T0 + DAY)).toBe(true);
      // One that did not go out is given back, and never more than were taken.
      await repo.refundWindow('people:1', day, T0);
      expect(await repo.chargeWindow('people:1', key, day, T0)).toBe(true);
      expect(await repo.chargeWindow('people:1', key, day, T0)).toBe(false);
      for (let i = 0; i < 3; i += 1) await repo.refundWindow('people:2', day, T0);
      const after = await Promise.all(Array.from({ length: 6 }, () => repo.chargeWindow('people:2', key, day, T0)));
      expect(after.filter(Boolean)).toHaveLength(5);
    });

    it('finds an open sign-in by its subject and by the address it went to, until it is used or over', async () => {
      const key = await keyId();
      const repo = publicChallengesRepo(meta());
      const sent = (subject: string, at: number) => repo.create({ keyId: key, ref: 'people', destinationHash: 'x'.repeat(64), codeHash: 'y'.repeat(64), expiresAt: at + 7 * DAY, sessionId: null, purpose: 'child-login', subject } as never, at);
      const lea = await sent('people:lea', T0);
      const tom = await sent('people:tom', T0 + 1);
      for (const one of [lea, tom]) await repo.noteUnder('address:a', 'child-login-to', one, T0 + 2);
      expect((await repo.openFor('people:lea', 'child-login', T0 + 2))?.id).toBe(lea.id);
      expect(await repo.openFor('people:lea', 'other', T0 + 2)).toBeNull();
      expect((await repo.openUnder('address:a', 'child-login-to', T0 + 2)).map((one) => one.id)).toEqual([tom.id, lea.id]);
      expect(await repo.openUnder('address:b', 'child-login-to', T0 + 2)).toEqual([]);
      expect(await repo.consume(tom.id, T0 + 3)).toBe(true);
      expect((await repo.openUnder('address:a', 'child-login-to', T0 + 4)).map((one) => one.id)).toEqual([lea.id]);
      expect(await repo.openFor('people:lea', 'child-login', T0 + 7 * DAY)).toBeNull();
      expect(await repo.openUnder('address:a', 'child-login-to', T0 + 7 * DAY)).toEqual([]);
    });
  });
}
