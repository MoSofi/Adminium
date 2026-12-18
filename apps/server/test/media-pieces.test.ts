// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The pieces gated media is made of (LA3, LA17), one at a time: the signed
 * link, the byte range, a film's length, the kinds the bytes say, the players
 * a customer page may frame, and a classroom's seats on every count.
 */
import { createHmac } from 'node:crypto';

import { describe, expect, it } from 'vitest';

import { createS3Driver } from '../src/files/drivers/s3.js';
import { readRange, parseRange, unsatisfiedRange } from '../src/files/range.js';
import { createDurationCache, mvhdDurationMs } from '../src/files/media-duration.js';
import { MP4_VIDEO_BRANDS, sniff } from '../src/files/sniff.js';
import { createClassroomIndex, normaliseClassrooms, readClassrooms, seatsByAddress, seatsFor, classroomsSchema, CLASSROOM_SEAT_BUDGET } from '../src/public-api/classrooms.js';
import { createPublicRateLimiter, PUBLIC_FLOOD_GUARD, PUBLIC_MEDIA, MEDIA_SEAT_BUDGET } from '../src/public-api/limiter.js';
import { createMediaPolicy, isCustomerPage, MEDIA_PLAYER_ORIGINS, playerOrigins, withMediaSources } from '../src/public-api/media-players.js';
import { MEDIA_TOKEN_MAX_MS, MEDIA_TOKEN_SLACK_MS, MEDIA_TOKEN_UNKNOWN_MS, mediaKey, mediaTokenEnd, readMediaToken, signMediaToken, type MediaClaim } from '../src/public-api/media-token.js';
import { mp4 } from './media-files.js';

const claim: MediaClaim = { keyId: 'pk_1', sessionId: 'pss_1', ref: 'lessons', rowId: '7', column: 'film', fileId: 'fil_1', entityTable: 'tbl', entityId: '7', expiresAt: 2_000_000 };

describe('a signed media link', () => {
  const key = mediaKey('a-sufficiently-long-dev-secret');

  it('reads back what it was signed with, until it ends', () => {
    const token = signMediaToken(key, claim);
    expect(readMediaToken(key, token, 1_000_000)).toEqual({ ok: true, claim });
    expect(readMediaToken(key, token, 2_000_000)).toEqual({ ok: false, reason: 'expired' });
  });

  it('is no link under another secret, changed, or cut', () => {
    const token = signMediaToken(key, claim);
    expect(readMediaToken(mediaKey('another-sufficiently-long-secret'), token, 1)).toEqual({ ok: false, reason: 'malformed' });
    const [payload, signature] = token.split('.') as [string, string];
    const changed = Buffer.from(JSON.stringify([1, 'pk_1', 'pss_1', 'lessons', '8', 'film', 'fil_1', 'tbl', '7', 2_000_000])).toString('base64url');
    expect(readMediaToken(key, `${changed}.${signature}`, 1).ok).toBe(false);
    expect(readMediaToken(key, payload, 1).ok).toBe(false);
    expect(readMediaToken(key, `${payload}.`, 1).ok).toBe(false);
    expect(readMediaToken(key, `${token}.x`, 1).ok).toBe(false);
    expect(readMediaToken(key, 'x'.repeat(3000), 1).ok).toBe(false);
  });

  it('refuses a well-signed payload of a version the server does not write', () => {
    const payload = Buffer.from(JSON.stringify([2, 'pk_1', null, 'a', 'b', 'c', 'd', 'e', 'f', 9e12])).toString('base64url');
    const hmac = (createHmac('sha256', key).update(payload).digest() as Buffer).toString('base64url');
    expect(readMediaToken(key, `${payload}.${hmac}`, 1)).toEqual({ ok: false, reason: 'malformed' });
    const shortPayload = Buffer.from(JSON.stringify([1, 'pk_1'])).toString('base64url');
    expect(readMediaToken(key, `${shortPayload}.${createHmac('sha256', key).update(shortPayload).digest().toString('base64url')}`, 1)).toEqual({ ok: false, reason: 'malformed' });
  });

  it('lasts the film and half an hour, three hours when the length is unknown, never past twelve', () => {
    expect(mediaTokenEnd(0, 90_000)).toBe(90_000 + MEDIA_TOKEN_SLACK_MS);
    expect(mediaTokenEnd(0, null)).toBe(MEDIA_TOKEN_UNKNOWN_MS);
    expect(mediaTokenEnd(0, 0)).toBe(MEDIA_TOKEN_UNKNOWN_MS);
    expect(mediaTokenEnd(0, 40 * 3_600_000)).toBe(MEDIA_TOKEN_MAX_MS);
  });
});

describe('a byte range', () => {
  it('reads a part, a suffix and an open end, and the whole for anything it cannot read', () => {
    expect(readRange(undefined, 100)).toEqual({ kind: 'whole' });
    expect(readRange('bytes=0-9', 100)).toEqual({ kind: 'part', start: 0, end: 9 });
    expect(readRange('bytes=90-', 100)).toEqual({ kind: 'part', start: 90, end: 99 });
    expect(readRange('bytes=-10', 100)).toEqual({ kind: 'part', start: 90, end: 99 });
    expect(readRange('bytes=-500', 100)).toEqual({ kind: 'part', start: 0, end: 99 });
    expect(readRange('bytes=50-5000', 100)).toEqual({ kind: 'part', start: 50, end: 99 });
    expect(readRange('bytes=0-1,5-9', 100)).toEqual({ kind: 'whole' });
    expect(readRange('items=0-9', 100)).toEqual({ kind: 'whole' });
    expect(readRange('bytes=9-0', 100)).toEqual({ kind: 'whole' });
  });

  it('is unsatisfiable past the end, or for no bytes at all', () => {
    expect(readRange('bytes=100-', 100)).toEqual({ kind: 'unsatisfiable' });
    expect(readRange('bytes=150-160', 100)).toEqual({ kind: 'unsatisfiable' });
    expect(readRange('bytes=-0', 100)).toEqual({ kind: 'unsatisfiable' });
    expect(readRange('bytes=0-', 0)).toEqual({ kind: 'unsatisfiable' });
    expect(unsatisfiedRange(100)).toBe('bytes */100');
    // The staff route's older reader: null for both.
    expect(parseRange('bytes=150-', 100)).toBeNull();
    expect(parseRange(undefined, 100)).toBeNull();
  });
});

describe('a film’s length', () => {
  it('reads an mvhd box, version 0 and 1, and nothing from bytes without one', () => {
    expect(mvhdDurationMs(mp4(90))).toBe(90_000);
    const v1 = Buffer.alloc(8 + 4 + 8 + 8 + 4 + 8);
    v1.writeUInt32BE(v1.length, 0);
    v1.write('mvhd', 4, 'latin1');
    v1[8] = 1;
    v1.writeUInt32BE(600, 8 + 20);
    v1.writeBigUInt64BE(600n * 75n, 8 + 24);
    expect(mvhdDurationMs(v1)).toBe(75_000);
    expect(mvhdDurationMs(Buffer.from('no index here at all'))).toBeNull();
    expect(mvhdDurationMs(Buffer.from('mvhd'))).toBeNull();
  });

  it('reads a file once, and never a kind outside the MP4 family', async () => {
    const cache = createDurationCache(2);
    let opened = 0;
    const bytes = mp4(12);
    const open = async (range: { start: number; end: number }) => {
      opened += 1;
      const piece = bytes.subarray(range.start, range.end + 1);
      return { stream: (async function* () { yield piece; })(), sizeBytes: piece.length };
    };
    const file = { id: 'fil_a', mime: 'video/mp4', sizeBytes: bytes.length };
    expect(await cache.of(file, open as never)).toBe(12_000);
    const after = opened;
    expect(await cache.of(file, open as never)).toBe(12_000);
    expect(opened).toBe(after);
    expect(await cache.of({ id: 'fil_b', mime: 'video/webm', sizeBytes: 10 }, open as never)).toBeNull();
    expect(opened).toBe(after);
  });
});

describe('the kinds the bytes say', () => {
  const ftyp = (brand: string) => Buffer.concat([Buffer.from([0, 0, 0, 24]), Buffer.from(`ftyp${brand}`, 'latin1'), Buffer.alloc(12)]);

  it('knows a film by every brand the web writes, and a phone’s recording apart from it', () => {
    for (const brand of MP4_VIDEO_BRANDS) {
      const read = sniff(ftyp(brand), 'clip.bin');
      expect(read.ok && read.type.mime, brand).toBe('video/mp4');
    }
    for (const brand of ['M4A ', 'M4B ']) {
      const read = sniff(ftyp(brand), 'voice.bin');
      expect(read.ok && read.type.key, brand).toBe('m4a');
      expect(read.ok && read.type.mime).toBe('audio/mp4');
    }
  });

  it('knows captions by their first word, whatever the file is called, and nothing that only starts alike', () => {
    for (const head of ['WEBVTT\n\n00:00.000 --> 00:01.000\nHi\n', '﻿WEBVTT\n', 'WEBVTT - a title\n', 'WEBVTT']) {
      const read = sniff(Buffer.from(head), 'captions.txt');
      expect(read.ok && read.type.key, JSON.stringify(head)).toBe('vtt');
    }
    const notCaptions = sniff(Buffer.from('WEBVTTX\n'), 'captions.bin');
    expect(notCaptions.ok && notCaptions.type.key).not.toBe('vtt');
    const badUtf8 = sniff(Buffer.concat([Buffer.from('WEBVTT\n'), Buffer.from([0xff, 0xfe, 0xfd])]), 'x.bin');
    expect(badUtf8.ok && badUtf8.type.key).not.toBe('vtt');
  });
});

describe('the players a customer page may frame', () => {
  it('names the origins of the players switched on, and nothing for a name it does not know', () => {
    expect(playerOrigins(['vimeo'])).toEqual(MEDIA_PLAYER_ORIGINS.vimeo);
    expect(playerOrigins(['vimeo', 'evil', 'vimeo'])).toEqual(['https://player.vimeo.com']);
    expect(playerOrigins([])).toEqual([]);
  });

  it('is a customer page’s policy only, never staff’s', () => {
    expect(isCustomerPage('/apps/learning/customer')).toBe(true);
    expect(isCustomerPage('/apps/learning/main/customer/lessons/1')).toBe(true);
    expect(isCustomerPage('/apps/learning/staff/customer')).toBe(false);
    expect(isCustomerPage('/apps/learning/staff')).toBe(false);
    expect(isCustomerPage('/studio')).toBe(false);
  });

  it('adds a frame-src only for players switched on, and the stores to media-src', () => {
    const base = "default-src 'self'; img-src 'self' data:";
    expect(withMediaSources(base, { frames: [], media: [] })).toBe("default-src 'self'; img-src 'self' data:; media-src 'self' blob:");
    expect(withMediaSources(base, { frames: ['https://player.vimeo.com'], media: ['https://bucket.s3.example.com'] })).toBe(
      "default-src 'self'; img-src 'self' data:; frame-src 'self' https://player.vimeo.com; media-src 'self' blob: https://bucket.s3.example.com",
    );
    expect(withMediaSources("default-src 'self'; media-src 'self'", { frames: [], media: ['https://b.example.com'] })).toBe("default-src 'self'; media-src 'self' https://b.example.com");
  });

  it('frames no player origin that is not switched on, re-reading the setting after its time', async () => {
    let players: string[] = [];
    let at = 0;
    const policy = createMediaPolicy({ players: async () => players, storeOrigins: async () => [], ttlMs: 1000, now: () => at });
    const base = "default-src 'self'";
    const off = await policy.apply('/apps/learning/customer', base);
    expect(off).not.toContain('frame-src');
    expect(off).not.toContain('youtube');
    players = ['youtube'];
    expect(await policy.apply('/apps/learning/customer', base)).not.toContain('youtube');
    at = 2000;
    const on = await policy.apply('/apps/learning/customer', base);
    expect(on).toContain("frame-src 'self' https://www.youtube-nocookie.com");
    expect(on).not.toContain('vimeo');
    // A staff page, or a policy that is not the server's own: untouched.
    expect(await policy.apply('/apps/learning/staff', base)).toBe(base);
    expect(await policy.apply('/apps/learning/customer', "default-src 'none'")).toBe("default-src 'none'");
  });
});

describe('a classroom', () => {
  it('takes an address and two to two hundred seats, keeps the larger of two for one address, and an IPv6 room by its /64', () => {
    expect(classroomsSchema.safeParse([{ address: '203.0.113.9', seats: 30 }]).success).toBe(true);
    expect(classroomsSchema.safeParse([{ address: '203.0.113.9', seats: 1 }]).success).toBe(false);
    expect(classroomsSchema.safeParse([{ address: '203.0.113.9', seats: 201 }]).success).toBe(false);
    expect(classroomsSchema.safeParse([{ address: 'school.example.com', seats: 30 }]).success).toBe(false);
    expect(classroomsSchema.safeParse([{ address: '203.0.113.9', seats: 30, extra: 1 }]).success).toBe(false);
    const rooms = normaliseClassrooms([
      { address: '203.0.113.9', seats: 30, label: 'Room A' },
      { address: '203.0.113.9', seats: 12 },
      { address: '2001:db8:1:2::5', seats: 40, label: '' },
    ]);
    expect(rooms).toEqual([
      { address: '203.0.113.9', seats: 30, label: 'Room A' },
      { address: expect.any(String) as string, seats: 40, label: null },
    ]);
    const map = seatsByAddress(rooms);
    expect(seatsFor(map, '203.0.113.9')).toBe(30);
    expect(seatsFor(map, '::ffff:203.0.113.9')).toBe(30);
    expect(seatsFor(map, '2001:db8:1:2::77')).toBe(40);
    expect(seatsFor(map, '203.0.113.10')).toBeNull();
    expect(seatsFor(null, '203.0.113.9')).toBeNull();
  });

  it('reads what a store kept, and nothing it cannot read', () => {
    expect(readClassrooms(null)).toEqual([]);
    expect(readClassrooms('not json')).toEqual([]);
    expect(readClassrooms('{"a":1}')).toEqual([]);
    expect(readClassrooms(JSON.stringify([{ address: '198.51.100.4', seats: 25, label: null }, { address: 'nope', seats: 9 }]))).toEqual([{ address: '198.51.100.4', seats: 25, label: null }]);
  });

  it('is indexed over every live key, the largest room winning', async () => {
    const rows = [{ classrooms: JSON.stringify([{ address: '198.51.100.4', seats: 25 }]) }, { classrooms: JSON.stringify([{ address: '198.51.100.4', seats: 60 }]) }, { classrooms: null }];
    const index = createClassroomIndex({ list: async () => rows, everyMs: 3_600_000 });
    try {
      expect(index.seatsAt('198.51.100.4')).toBeNull();
      await index.reload();
      expect(index.seatsAt('198.51.100.4')).toBe(60);
      expect(index.seatsAt('198.51.100.5')).toBeNull();
    } finally {
      index.close();
    }
  });

  it('raises every count kept by the address alone, a seat’s budget each, and no other', () => {
    const limiter = createPublicRateLimiter();
    const ip = '198.51.100.4';
    // The flood guard: a seat's budget each, never below its own ceiling.
    let allowed = 0;
    for (let i = 0; i < 30 * CLASSROOM_SEAT_BUDGET + 5; i++) if (limiter.hitUnverified(ip, 30).allowed) allowed += 1;
    expect(allowed).toBe(30 * CLASSROOM_SEAT_BUDGET);
    const lone = createPublicRateLimiter();
    allowed = 0;
    for (let i = 0; i < PUBLIC_FLOOD_GUARD.max + 5; i++) if (lone.hitUnverified('198.51.100.9', null).allowed) allowed += 1;
    expect(allowed).toBe(PUBLIC_FLOOD_GUARD.max);
    // A film's pieces: the same, by the media budget.
    const media = createPublicRateLimiter();
    allowed = 0;
    for (let i = 0; i < 20 * MEDIA_SEAT_BUDGET + 5; i++) if (media.hitMedia(ip, 20).allowed) allowed += 1;
    expect(allowed).toBe(Math.max(PUBLIC_MEDIA.max, 20 * MEDIA_SEAT_BUDGET));
    // A class count kept by key and address: a seat's share each; one kept by session: its own.
    const classes = createPublicRateLimiter();
    const byAddress = classes.hit('public-read', { keyId: 'pk_1', ip, seats: 30 });
    const bySession = classes.hit('public-read', { keyId: 'pk_1', ip, sessionId: 'pss_1', seats: 30 });
    expect(byAddress.limit).toBe(bySession.limit * 30);
    // A claim's guesses: one address, always.
    const claims = classes.hit('public-claim', { keyId: 'pk_1', ip, seats: 30 });
    expect(claims.limit).toBe(classes.hit('public-claim', { keyId: 'pk_2', ip }).limit);
    // An endpoint's own rate: a seat's each, by address only.
    const rate = { max: 10, windowMs: 60_000 };
    expect(classes.hitEndpoint({ keyId: 'pk_1', ip, ref: 'lessons', kind: 'browser', seats: 30 }, rate).limit).toBe(300);
    expect(classes.hitEndpoint({ keyId: 'pk_1', ip, ref: 'lessons', kind: 'browser', sessionId: 'pss_1', seats: 30 }, rate).limit).toBe(10);
  });

  it('gives a classroom’s address a share of the key a seat, never more than the whole key', () => {
    const limiter = createPublicRateLimiter();
    const max = 1200;
    let held = 0;
    for (let i = 0; i < max + 10; i++) if ('ticket' in limiter.holdKey('pk_1', 'read', { ip: '198.51.100.4', seats: 200 } as never, max)) held += 1;
    expect(held).toBe(max);
    const alone = createPublicRateLimiter();
    held = 0;
    for (let i = 0; i < max; i++) if ('ticket' in alone.holdKey('pk_1', 'read', { ip: '198.51.100.4' } as never, max)) held += 1;
    expect(held).toBe(max / 12);
  });
});

describe('an S3 store’s address for one request', () => {
  it('lasts minutes, names the type and the disposition the server chose, and says its origin', () => {
    const driver = createS3Driver({
      config: { endpoint: 'https://s3.example.com', region: 'eu-central-1', bucket: 'films', prefix: 'school', forcePathStyle: true },
      credentials: { accessKeyId: 'AKIDEXAMPLE', secretAccessKey: 'wJalrXUtnFEMI/K7MDENG+bPxRfiCYEXAMPLEKEY' },
    });
    const got = driver.presignGet!('school/ab/cd.mp4', { expiresInSeconds: 300, contentType: 'video/mp4', contentDisposition: 'inline; filename="lesson.mp4"' });
    const url = new URL(got.url);
    expect(got.origin).toBe('https://s3.example.com');
    expect(url.pathname).toBe('/films/school/ab/cd.mp4');
    expect(url.searchParams.get('X-Amz-Expires')).toBe('300');
    expect(url.searchParams.get('response-content-type')).toBe('video/mp4');
    expect(url.searchParams.get('response-content-disposition')).toBe('inline; filename="lesson.mp4"');
    expect(url.searchParams.get('X-Amz-Signature')).toMatch(/^[0-9a-f]{64}$/);
  });
});
