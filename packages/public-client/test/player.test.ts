// SPDX-License-Identifier: MIT
// @vitest-environment happy-dom
/**
 * The lesson player (`player.ts`): it plays a file in a `<video>` and a
 * film on a video service in `<hls-video>`; it says the state where the
 * film cannot play, in the page's language; it asks again while a film is
 * being prepared; it renews the link before it ends and plays on from the
 * second it reached; a service's 402 is the hours used up; it starts where
 * the person stopped and keeps their place; it adds the captions.
 */
import { afterEach, describe, expect, it, vi } from 'vitest';

import type { PublicMediaLink } from '../src/index.js';
import { clockOf, createPlayerCore, loadVideoJs, mountPlayer, PLAYER_LOCALES, PLAYER_POLL_EVERY_MS, PLAYER_RENEW_AHEAD_MS, PLAYER_SAVE_EVERY_MS, PLAYER_WORDS, playerLocale, type MediaLike, type PlayerClient, type PlayerSource } from '../src/player.js';

const T0 = 1_000_000;
const target = { ref: 'lessons', rowId: 7, column: 'film' };

/** A media element the test drives: it says what was set, and fires what the test asks. */
class FakeMedia extends EventTarget implements MediaLike {
  currentTime = 0;
  duration = 600;
  paused = true;
  src = '';
  plays = 0;
  play() {
    this.paused = false;
    this.plays += 1;
  }
  fire(type: string) {
    this.dispatchEvent(new Event(type));
  }
  override addEventListener(type: string, listener: () => void) {
    super.addEventListener(type, listener);
  }
  override removeEventListener(type: string, listener: () => void) {
    super.removeEventListener(type, listener);
  }
}

/** Timers the test runs by hand. */
function clock() {
  let at = T0;
  let next = 1;
  const queue = new Map<number, { due: number; run: () => void }>();
  return {
    now: () => at,
    timers: {
      set: (run: () => void, ms: number) => {
        const id = next++;
        queue.set(id, { due: at + ms, run });
        return id;
      },
      clear: (handle: unknown) => queue.delete(handle as number),
    },
    /** Move on, running what came due. */
    async advance(ms: number) {
      at += ms;
      for (const [id, one] of [...queue.entries()].sort((a, b) => a[1].due - b[1].due)) {
        if (one.due > at) continue;
        queue.delete(id);
        one.run();
        await new Promise((done) => setTimeout(done, 0));
      }
    },
    pending: () => queue.size,
    set: (ms: number) => {
      at = ms;
    },
  };
}

const ready = (url: string, expiresAt = T0 + 30 * 60_000): PublicMediaLink => ({ kind: 'provider', state: 'ready', provider: 'adminium-video', url, thumbnailUrl: `${url}.jpg`, storyboardUrl: `${url}.vtt`, expiresAt, durationMs: 600_000 });
const fileLink = (url: string): PublicMediaLink => ({ kind: 'file', url, expiresAt: T0 + 60_000, mime: 'text/vtt', sizeBytes: 3, durationMs: null });

function fakeClient(links: (column: string) => PublicMediaLink | Error, places: { seconds: number }[] = []) {
  const saved: unknown[] = [];
  const asked: string[] = [];
  const client: PlayerClient = {
    mediaLink: vi.fn(async (_ref: string, _id: string | number, column: string) => {
      asked.push(column);
      const link = links(column);
      if (link instanceof Error) throw link;
      return link;
    }),
    mediaPositions: vi.fn(async () => places.map((one) => ({ ref: 'lessons', rowId: '7', column: 'film', seconds: one.seconds, durationSeconds: 600, updatedAt: 1 }))),
    saveMediaPositions: vi.fn(async (positions) => {
      saved.push(...positions);
    }),
  };
  return { client, saved, asked };
}

const refusal = (status: number) => Object.assign(new Error('refused'), { status });

describe('the player’s words', () => {
  it('speaks eight languages, each with every word', () => {
    expect(PLAYER_LOCALES).toHaveLength(8);
    const keys = Object.keys(PLAYER_WORDS.en).sort();
    for (const locale of PLAYER_LOCALES) {
      expect(Object.keys(PLAYER_WORDS[locale]).sort()).toEqual(keys);
      for (const word of Object.values(PLAYER_WORDS[locale])) expect(word.length).toBeGreaterThan(3);
      expect(PLAYER_WORDS[locale].resumed).toContain('{time}');
    }
  });

  it('picks the language from the page’s tag', () => {
    expect(playerLocale('de-AT')).toBe('de');
    expect(playerLocale('fr')).toBe('fr');
    expect(playerLocale('zh-Hant-TW')).toBe('zh-TW');
    expect(playerLocale('zh-HK')).toBe('zh-TW');
    expect(playerLocale('zh')).toBe('zh-CN');
    expect(playerLocale('ar_EG')).toBe('ar');
    expect(playerLocale('pt-BR')).toBe('en');
    expect(playerLocale(undefined)).toBe('en');
    expect(playerLocale(null)).toBe('en');
  });

  it('says a second as a clock', () => {
    expect(clockOf(5)).toBe('0:05');
    expect(clockOf(125.9)).toBe('2:05');
    expect(clockOf(3725)).toBe('1:02:05');
    expect(clockOf(-3)).toBe('0:00');
  });
});

describe('the player’s core', () => {
  const setup = (links: (column: string) => PublicMediaLink | Error, opts: { places?: { seconds: number }[]; fetchStatus?: number | Error; captions?: boolean } = {}) => {
    const c = clock();
    const { client, saved, asked } = fakeClient(links, opts.places);
    const shown: [string, string][] = [];
    const announced: string[] = [];
    const attached: PlayerSource[] = [];
    const media = new FakeMedia();
    const fetchImpl = vi.fn(async () => {
      if (opts.fetchStatus instanceof Error) throw opts.fetchStatus;
      return new Response('', { status: opts.fetchStatus ?? 403 });
    });
    const core = createPlayerCore({
      client,
      target,
      ...(opts.captions === true ? { captions: [{ column: 'captions', label: 'English', srclang: 'en', default: true }, { column: 'missing', label: 'Deutsch', srclang: 'de' }] } : {}),
      attach: (source) => {
        attached.push(source);
        media.src = source.url;
        return media;
      },
      show: (state, text) => shown.push([state, text]),
      announce: (text) => announced.push(text),
      fetchImpl: fetchImpl as unknown as typeof fetch,
      now: c.now,
      timers: c.timers,
    });
    return { c, core, client, saved, asked, shown, announced, attached, media, fetchImpl };
  };

  it('plays a ready film in the HLS element, with its picture and captions, from where the person stopped', async () => {
    const s = setup((column) => (column === 'film' ? ready('https://media.example/hls/pb/t1/master.m3u8') : column === 'captions' ? fileLink('https://api.example/vtt') : refusal(404)), { places: [{ seconds: 125 }], captions: true });
    await s.core.start();
    expect(s.attached).toEqual([{ kind: 'hls', url: 'https://media.example/hls/pb/t1/master.m3u8', poster: 'https://media.example/hls/pb/t1/master.m3u8.jpg', storyboard: 'https://media.example/hls/pb/t1/master.m3u8.vtt', tracks: [{ url: 'https://api.example/vtt', label: 'English', srclang: 'en', default: true }] }]);
    expect(s.shown.map(([state]) => state)).toEqual(['loading', 'ready']);
    expect(s.shown[1]).toEqual(['ready', '']);
    s.media.fire('loadedmetadata');
    expect(s.media.currentTime).toBe(125);
    expect(s.announced).toEqual(['Playing on from 2:05, where you stopped.']);
    expect(s.core.state()).toBe('ready');
  });

  it('plays a file in a video, and starts at the start when the place is at either end', async () => {
    for (const seconds of [3, 598]) {
      const s = setup(() => ({ kind: 'file', url: 'https://api.example/public/media/x', expiresAt: T0 + 60 * 60_000, mime: 'video/mp4', sizeBytes: 9, durationMs: 600_000 }), { places: [{ seconds }] });
      await s.core.start();
      expect(s.attached[0]).toMatchObject({ kind: 'file', poster: null, tracks: [] });
      s.media.fire('loadedmetadata');
      expect(s.media.currentTime).toBe(0);
      expect(s.announced).toEqual([]);
    }
  });

  it('starts at the start when the places cannot be read', async () => {
    const s = setup(() => ready('https://m/hls/a'));
    (s.client.mediaPositions as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('offline'));
    await s.core.start();
    s.media.fire('loadedmetadata');
    expect(s.media.currentTime).toBe(0);
  });

  it('says a film is being prepared, and asks again until it is ready', async () => {
    let n = 0;
    const s = setup(() => (n++ < 2 ? { kind: 'provider', state: 'processing', provider: 'adminium-video', url: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs: null } : ready('https://m/hls/b')));
    await s.core.start();
    expect(s.shown.at(-1)).toEqual(['processing', PLAYER_WORDS.en.processing]);
    expect(s.attached).toHaveLength(0);
    await s.c.advance(PLAYER_POLL_EVERY_MS);
    expect(s.attached).toHaveLength(0);
    await s.c.advance(PLAYER_POLL_EVERY_MS);
    expect(s.attached).toHaveLength(1);
    expect(s.core.state()).toBe('ready');
  });

  it('says why a film cannot play: could not be made, not there, signed out, any other refusal', async () => {
    const cases: [PublicMediaLink | Error, string][] = [
      [{ kind: 'provider', state: 'errored', provider: 'adminium-video', url: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs: null }, 'errored'],
      [refusal(404), 'unavailable'],
      [refusal(410), 'unavailable'],
      [refusal(401), 'signed-out'],
      [refusal(503), 'errored'],
      [new Error('offline'), 'errored'],
    ];
    for (const [link, state] of cases) {
      const s = setup(() => link);
      await s.core.start();
      expect(s.core.state()).toBe(state);
      expect(s.shown.at(-1)![1].length).toBeGreaterThan(3);
    }
  });

  it('asks for a new link a minute before the old one ends, and plays on from the second reached', async () => {
    let n = 0;
    const s = setup(() => ready(`https://m/hls/t${String(++n)}/master.m3u8`, T0 + 10 * 60_000));
    await s.core.start();
    s.media.fire('loadedmetadata');
    s.media.play();
    s.media.currentTime = 321;
    await s.c.advance(10 * 60_000 - PLAYER_RENEW_AHEAD_MS);
    expect(s.media.src).toBe('https://m/hls/t2/master.m3u8');
    s.media.currentTime = 0;
    s.media.paused = true;
    s.media.fire('loadedmetadata');
    expect(s.media.currentTime).toBe(321);
    expect(s.media.plays).toBe(2);
    // Renewed again before that one ends: never a gap.
    expect(s.c.pending()).toBeGreaterThan(0);
  });

  it('says the hours are used up when the service answers 402', async () => {
    const s = setup(() => ready('https://m/hls/c'), { fetchStatus: 402 });
    await s.core.start();
    s.media.fire('error');
    await new Promise((done) => setTimeout(done, 0));
    expect(s.fetchImpl).toHaveBeenCalledWith('https://m/hls/c', expect.objectContaining({ credentials: 'omit' }));
    expect(s.core.state()).toBe('hours-used-up');
    expect(s.shown.at(-1)![1]).toBe(PLAYER_WORDS.en.hoursUsedUp);
  });

  it('asks again once when the link is refused, then gives up', async () => {
    let n = 0;
    const s = setup(() => ready(`https://m/hls/r${String(++n)}`), { fetchStatus: new Error('cors') });
    await s.core.start();
    s.media.fire('error');
    await new Promise((done) => setTimeout(done, 0));
    await new Promise((done) => setTimeout(done, 0));
    expect(s.media.src).toBe('https://m/hls/r2');
    s.media.fire('error');
    await new Promise((done) => setTimeout(done, 0));
    expect(s.core.state()).toBe('errored');
    // A file that fails asks again without reading the address.
    const f = setup(() => ({ kind: 'file', url: `https://api/f${String(++n)}`, expiresAt: null as unknown as number, mime: 'video/mp4', sizeBytes: 1, durationMs: null }));
    await f.core.start();
    f.media.fire('error');
    await new Promise((done) => setTimeout(done, 0));
    expect(f.fetchImpl).not.toHaveBeenCalled();
    expect(f.client.mediaLink).toHaveBeenCalledTimes(2);
  });

  it('keeps the place every fifteen seconds while playing, on pause and at the end, once per second', async () => {
    const s = setup(() => ready('https://m/hls/d'));
    await s.core.start();
    s.media.fire('loadedmetadata');
    s.media.play();
    s.media.currentTime = 10.6;
    s.c.set(T0 + PLAYER_SAVE_EVERY_MS);
    s.media.fire('timeupdate');
    await Promise.resolve();
    expect(s.saved).toEqual([{ ref: 'lessons', rowId: '7', column: 'film', seconds: 10, durationSeconds: 600 }]);
    // Within fifteen seconds: nothing more.
    s.media.currentTime = 12;
    s.media.fire('timeupdate');
    expect(s.saved).toHaveLength(1);
    s.media.paused = true;
    s.media.fire('pause');
    await Promise.resolve();
    expect(s.saved).toHaveLength(2);
    // The same second again: not sent twice.
    s.media.fire('ended');
    await Promise.resolve();
    expect(s.saved).toHaveLength(2);
  });

  it('tries the place again after a save fails, and keeps it on stop', async () => {
    const s = setup(() => ready('https://m/hls/e'));
    await s.core.start();
    s.media.currentTime = 40;
    s.media.fire('timeupdate');
    (s.client.saveMediaPositions as ReturnType<typeof vi.fn>).mockRejectedValueOnce(new Error('offline'));
    s.media.fire('pause');
    await new Promise((done) => setTimeout(done, 0));
    expect(s.saved).toHaveLength(0);
    s.media.duration = Number.NaN;
    await s.core.stop();
    expect(s.saved).toEqual([{ ref: 'lessons', rowId: '7', column: 'film', seconds: 40, durationSeconds: null }]);
    // Stopped: no timer left, no listener heard, a second stop does nothing.
    expect(s.c.pending()).toBe(0);
    s.media.fire('pause');
    await s.core.stop();
    expect(s.saved).toHaveLength(1);
  });

  it('runs on the page’s own clock and timers when given none', async () => {
    const { client } = fakeClient(() => ({ kind: 'provider', state: 'processing', provider: 'adminium-video', url: null, thumbnailUrl: null, storyboardUrl: null, expiresAt: null, durationMs: null }));
    const core = createPlayerCore({ client, target, attach: () => new FakeMedia(), show: () => {} });
    await core.start();
    expect(core.state()).toBe('processing');
    await core.stop();
  });

  it('does nothing after it was stopped while asking', async () => {
    let release: (link: PublicMediaLink) => void = () => {};
    const s = setup(() => ready('x'));
    (s.client.mediaLink as ReturnType<typeof vi.fn>).mockImplementationOnce(() => new Promise<PublicMediaLink>((done) => (release = done)));
    const started = s.core.start();
    await new Promise((done) => setTimeout(done, 0));
    await s.core.stop();
    release(ready('https://m/late'));
    await started;
    expect(s.attached).toHaveLength(0);
  });
});

describe('the mounted player', () => {
  afterEach(() => {
    document.body.replaceChildren();
    document.documentElement.lang = '';
  });

  it('builds Video.js’s player with its skin, the app’s accent, a status region, in the page’s language', async () => {
    document.documentElement.lang = 'de-DE';
    const { client } = fakeClient((column) => (column === 'film' ? ready('https://media.example/hls/pb/t/master.m3u8') : fileLink('https://api.example/vtt')));
    const where = document.createElement('div');
    document.body.append(where);
    const loaded = vi.fn(async () => undefined);
    const player = await mountPlayer(where, { client, target, title: 'Lektion 1', captions: [{ column: 'captions', label: 'Deutsch', srclang: 'de' }], loadVideoJs: loaded, words: { unavailable: 'Weg.' } });
    expect(loaded).toHaveBeenCalledOnce();
    expect(where.getAttribute('role')).toBe('region');
    expect(where.getAttribute('aria-label')).toBe('Lektion 1');
    expect(where.dataset['state']).toBe('ready');
    const i18n = where.querySelector('media-i18n')!;
    expect(i18n.getAttribute('lang')).toBe('de');
    const skin = where.querySelector('media-i18n > video-player > video-skin') as HTMLElement;
    expect(skin.style.getPropertyValue('--media-accent-color')).toBe('var(--accent, #2563eb)');
    const film = skin.querySelector('hls-video')!;
    expect(film.getAttribute('src')).toBe('https://media.example/hls/pb/t/master.m3u8');
    expect(film.getAttribute('poster')).toBe('https://media.example/hls/pb/t/master.m3u8.jpg');
    expect(film.getAttribute('crossorigin')).toBe('anonymous');
    expect(film.getAttribute('aria-label')).toBe('Lektion 1');
    const track = film.querySelector('track')!;
    expect([track.getAttribute('kind'), track.getAttribute('src'), track.getAttribute('srclang'), track.getAttribute('label'), track.hasAttribute('default')]).toEqual(['captions', 'https://api.example/vtt', 'de', 'Deutsch', false]);
    // The pictures over the time bar, by the name Video.js looks for.
    const pictures = film.querySelector('track[kind="metadata"]')!;
    expect([pictures.getAttribute('label'), pictures.getAttribute('src'), pictures.hasAttribute('default')]).toEqual(['thumbnails', 'https://media.example/hls/pb/t/master.m3u8.vtt', true]);
    const status = where.querySelector('[role="status"]') as HTMLElement;
    expect(status.getAttribute('aria-live')).toBe('polite');
    expect(status.hidden).toBe(true);
    await player.stop();
    expect(where.querySelector('media-i18n')).toBeNull();
    expect(where.classList.contains('adm-player')).toBe(false);
  });

  it('says the state in its own words, a page’s own word first, and announces the place', async () => {
    const { client } = fakeClient(() => refusal(404));
    const where = document.createElement('div');
    const player = await mountPlayer(where, { client, target, lang: 'fr', loadVideoJs: async () => undefined, words: { unavailable: 'Plus là.' } });
    const status = where.querySelector('[role="status"]') as HTMLElement;
    expect(where.dataset['state']).toBe('unavailable');
    expect(status.textContent).toBe('Plus là.');
    expect(status.hidden).toBe(false);
    expect((where.querySelector('media-i18n') as HTMLElement).hidden).toBe(true);
    expect(where.getAttribute('role')).toBeNull();
    await player.stop();

    const resumed = fakeClient(() => ({ kind: 'file', url: 'https://api/f', expiresAt: T0 + 3_600_000, mime: 'video/mp4', sizeBytes: 1, durationMs: null }), [{ seconds: 90 }]);
    const there = document.createElement('div');
    const again = await mountPlayer(there, { client: resumed.client, target, lang: 'fr', loadVideoJs: async () => undefined });
    const film = there.querySelector('video')!;
    expect(film.getAttribute('poster')).toBeNull();
    film.dispatchEvent(new Event('loadedmetadata'));
    expect((there.querySelector('[role="status"]') as HTMLElement).textContent).toBe('Reprise à 1:30, là où vous vous étiez arrêté.');
    await again.stop();
  });

  it('loads Video.js’s elements from the app’s own bundle', async () => {
    await loadVideoJs();
    expect(customElements.get('hls-video')).toBeDefined();
    expect(customElements.get('video-skin')).toBeDefined();
    expect(customElements.get('media-i18n')).toBeDefined();
  });
});
