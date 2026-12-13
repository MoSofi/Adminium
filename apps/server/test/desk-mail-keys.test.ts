// SPDX-License-Identifier: AGPL-3.0-only
/** The keys a desk matches mail with, its reply tokens and its Message-IDs. */
import { afterAll, beforeAll, describe, expect, it } from 'vitest';

import {
  ccCopyMessageId,
  deskMailKeys,
  deskMessageIdParts,
  isCcMarkOf,
  mintMessageId,
  normaliseMessageId,
  readReplyToken,
  type DeskMailKeys,
} from '../src/desk/mail/keys.js';
import { META_ENGINES, type MetaHandle } from './meta-dialects.js';

const SECRET = 'a-desk-mail-keys-test-secret-of-length-32';
const sqlite = META_ENGINES.find((engine) => engine.name === 'sqlite')!;
const DESK = 'desk:conn_1:main.tickets';
const BOX = 'help@hearth.example';

let handle: MetaHandle;
let keys: DeskMailKeys;
beforeAll(async () => {
  handle = await sqlite.make();
  keys = deskMailKeys(handle.meta, SECRET);
});
afterAll(async () => {
  await handle.destroy();
});

describe('match keys', () => {
  it('are equal only when the values are, whatever case or spaces an address was written in', async () => {
    const one = await keys.addressKey('Robin@Example.COM ');
    expect(one).toMatch(/^[0-9a-f]{64}$/);
    expect(await keys.addressKey('robin@example.com')).toBe(one);
    expect(await keys.addressKey('adà@example.com')).not.toBe(await keys.addressKey('ada@example.com'));
    // A lookup asks for every version's digest, the newest among them.
    expect(await keys.addressKeys('robin@example.com')).toContain(one);
  });

  it('read a Message-ID without its brackets, its domain in any case, its left part as it is', async () => {
    expect(normaliseMessageId(' <Abc.1@Mail.Example> ')).toBe('Abc.1@mail.example');
    expect(normaliseMessageId('no-at-sign')).toBeNull();
    expect(normaliseMessageId('<a b@x>')).toBeNull();
    expect(await keys.messageKey('<Abc.1@MAIL.example>')).toBe(await keys.messageKey('Abc.1@mail.example'));
    expect(await keys.messageKey('<abc.1@mail.example>')).not.toBe(await keys.messageKey('<Abc.1@mail.example>'));
    expect(await keys.messageKey('junk')).toBeNull();
    expect(await keys.messageKeys('junk')).toEqual([]);
    // An address and a Message-ID never share a digest.
    expect(await keys.messageKey('robin@example.com')).not.toBe(await keys.addressKey('robin@example.com'));
  });
});

describe('the reply token', () => {
  it('is a plus-address of the mailbox that names the ticket, and opens it only at its epoch, on its desk', async () => {
    const address = await keys.replyAddress({ desk: DESK, ticket: '42', epoch: 3, mailbox: BOX });
    expect(address).toMatch(/^help\+r42\.[a-z2-7]{16}@hearth\.example$/);
    const parts = readReplyToken(address!, BOX)!;
    expect(parts.ticket).toBe('42');
    expect(await keys.tokenOpens({ desk: DESK, ticket: '42', epoch: 3, mac: parts.mac })).toBe(true);
    expect(await keys.tokenOpens({ desk: DESK, ticket: '42', epoch: 4, mac: parts.mac })).toBe(false);
    expect(await keys.tokenOpens({ desk: DESK, ticket: '43', epoch: 3, mac: parts.mac })).toBe(false);
    expect(await keys.tokenOpens({ desk: 'desk:conn_2:main.tickets', ticket: '42', epoch: 3, mac: parts.mac })).toBe(false);
    // Delivered with its case folded the other way, it still reads.
    expect(readReplyToken(address!.toUpperCase(), BOX)).toEqual(parts);
  });

  it('writes any other key as hex, and none past what fits an address', async () => {
    const uuid = '3F2A9C1E-0000-4000-8000-000000000001';
    const address = await keys.replyAddress({ desk: DESK, ticket: 'T-1/a', epoch: 0, mailbox: BOX });
    expect(readReplyToken(address!, BOX)?.ticket).toBe('T-1/a');
    // A plain key that starts with `x` cannot be mistaken for hex.
    expect(readReplyToken((await keys.replyAddress({ desk: DESK, ticket: 'x12', epoch: 0, mailbox: BOX }))!, BOX)?.ticket).toBe('x12');
    expect(await keys.replyAddress({ desk: DESK, ticket: uuid, epoch: 0, mailbox: BOX })).toBeNull();
    expect(readReplyToken((await keys.replyAddress({ desk: DESK, ticket: uuid.toLowerCase(), epoch: 0, mailbox: BOX }))!, BOX)?.ticket).toBe(uuid.toLowerCase());
    expect(await keys.replyAddress({ desk: DESK, ticket: '1', epoch: 0, mailbox: `${'a'.repeat(60)}@hearth.example` })).toBeNull();
  });

  it('is no token of another mailbox, nor a plain or another plus-address', () => {
    expect(readReplyToken('help+r42.aaaaaaaaaaaaaaaa@hearth.example', 'sales@hearth.example')).toBeNull();
    expect(readReplyToken('help+r42.aaaaaaaaaaaaaaaa@other.example', BOX)).toBeNull();
    expect(readReplyToken('help@hearth.example', BOX)).toBeNull();
    expect(readReplyToken('help+news@hearth.example', BOX)).toBeNull();
    expect(readReplyToken('help+r42.short@hearth.example', BOX)).toBeNull();
    expect(readReplyToken('help+rx0g.aaaaaaaaaaaaaaaa@hearth.example', BOX)).toBeNull();
  });
});

describe('Message-IDs', () => {
  it('are made fresh at the domain, and read back as ours', () => {
    const one = mintMessageId('Hearth.Example');
    expect(one).toMatch(/^<edm\.[a-z2-7]{26}@hearth\.example>$/);
    expect(mintMessageId('Hearth.Example')).not.toBe(one);
    expect(mintMessageId('not a domain')).toMatch(/@localhost>$/);
    expect(deskMessageIdParts(one)).toEqual({ message: one, ccMark: null });
    expect(deskMessageIdParts('<CAF123@mail.gmail.com>')).toBeNull();
  });

  it("mark a Cc's copy so an answer to it is known for that Cc's", () => {
    const one = mintMessageId('hearth.example');
    const copy = ccCopyMessageId(one, 'ab'.repeat(32));
    expect(copy).not.toBe(one);
    const parts = deskMessageIdParts(copy)!;
    expect(parts.message).toBe(one);
    expect(isCcMarkOf(parts.ccMark!, 'ab'.repeat(32))).toBe(true);
    expect(isCcMarkOf(parts.ccMark!, 'cd'.repeat(32))).toBe(false);
  });
});
