// SPDX-License-Identifier: MIT
/**
 * THE LESSON PLAYER (`@adminium/public-client/player`, Adminium 0.4.7): one
 * media column of one row, played with Video.js 10.
 *
 * A page mounts it where the film goes and hands it its client:
 *
 *     import { mountPlayer } from '@adminium/public-client/player';
 *     const player = await mountPlayer(element, { client, target: { ref: 'lessons', rowId: 7, column: 'film' },
 *       captions: [{ column: 'captions', label: 'English', srclang: 'en' }], title: 'Lesson 1', lang: 'de' });
 *     // later: await player.stop();
 *
 * ── WHAT IT DOES ───────────────────────────────────────────────────────────
 *  - Asks the server for the film's link (`client.mediaLink`) and plays it: a
 *    film kept as a file in a `<video>`, a film on a video service in
 *    Video.js's own HLS element (`<hls-video>`, no extra package), with the
 *    service's picture as its poster.
 *  - Says the film's state where it cannot play yet: being prepared (asked
 *    again every half minute), could not be prepared, not available, the
 *    school's video hours used up for the month, the session ended. Said in
 *    a live region, in the page's language (eight of them).
 *  - Asks for a new link a minute before the old one ends, and when the
 *    service refuses one, and plays on from the second it reached.
 *  - Starts where the person stopped (`client.mediaPositions`), and keeps
 *    their place every fifteen seconds and when they pause, finish or leave
 *    (`client.saveMediaPositions`).
 *  - Adds the captions columns as `<track>`s, and the service's small pictures
 *    of the film, shown over the time bar.
 *  - The skin is Video.js's default: a quality menu, speed, captions,
 *    keyboard keys, labels for screen readers in the page's language, and
 *    the app's accent colour (`--accent`) where the page has one.
 *
 * ── BUNDLED ────────────────────────────────────────────────────────────────
 * Video.js comes from the app's own build (`@videojs/html`, Apache-2.0, a
 * peer of this package), never from a CDN: the customer page's policy
 * names no script host, and a school's page works offline from the bundle.
 * It is loaded when the first player mounts.
 */
import type { PublicClient, PublicMediaLink } from './index.js';

/** What one player needs of the client. */
export type PlayerClient = Pick<PublicClient, 'mediaLink' | 'mediaPositions' | 'saveMediaPositions'>;

/** The film: a media column of one row of an entry. */
export interface PlayerTarget {
  ref: string;
  rowId: string | number;
  column: string;
}

/** A captions column of the same row, played as a `<track>`. */
export interface PlayerCaptions {
  column: string;
  /** The language's name as the menu shows it: `English`. */
  label: string;
  /** Its BCP 47 tag: `en`. */
  srclang: string;
  default?: boolean;
}

export type PlayerState = 'loading' | 'ready' | 'processing' | 'errored' | 'unavailable' | 'hours-used-up' | 'signed-out';

/** The player's own words: what it says where the film cannot play. */
export interface PlayerWords {
  loading: string;
  processing: string;
  errored: string;
  unavailable: string;
  hoursUsedUp: string;
  signedOut: string;
  /** Said once, when the film starts where the person stopped; `{time}` is that second. */
  resumed: string;
}

export const PLAYER_LOCALES = ['en', 'de', 'fr', 'cs', 'da', 'ar', 'zh-CN', 'zh-TW'] as const;
export type PlayerLocale = (typeof PLAYER_LOCALES)[number];

export const PLAYER_WORDS: Readonly<Record<PlayerLocale, PlayerWords>> = {
  en: {
    loading: 'Loading the video…',
    processing: 'This video is still being prepared. It will play here in a few minutes.',
    errored: 'This video could not be prepared. Ask the school to upload it again.',
    unavailable: 'This video is not available.',
    hoursUsedUp: 'This school’s video hours are used up for this month. The video plays again next month, or when the school adds hours.',
    signedOut: 'Your session has ended. Sign in again to watch.',
    resumed: 'Playing on from {time}, where you stopped.',
  },
  de: {
    loading: 'Das Video wird geladen…',
    processing: 'Dieses Video wird noch vorbereitet. In wenigen Minuten läuft es hier.',
    errored: 'Dieses Video konnte nicht vorbereitet werden. Bitten Sie die Schule, es noch einmal hochzuladen.',
    unavailable: 'Dieses Video ist nicht verfügbar.',
    hoursUsedUp: 'Die Videostunden dieser Schule sind für diesen Monat aufgebraucht. Das Video läuft wieder im nächsten Monat oder sobald die Schule Stunden hinzufügt.',
    signedOut: 'Ihre Sitzung ist beendet. Melden Sie sich erneut an, um weiterzuschauen.',
    resumed: 'Es geht bei {time} weiter, wo Sie aufgehört haben.',
  },
  fr: {
    loading: 'Chargement de la vidéo…',
    processing: 'Cette vidéo est encore en préparation. Elle sera lisible ici dans quelques minutes.',
    errored: 'Cette vidéo n’a pas pu être préparée. Demandez à l’école de la téléverser à nouveau.',
    unavailable: 'Cette vidéo n’est pas disponible.',
    hoursUsedUp: 'Les heures de vidéo de cette école sont épuisées pour ce mois. La vidéo sera de nouveau lisible le mois prochain, ou dès que l’école ajoutera des heures.',
    signedOut: 'Votre session est terminée. Reconnectez-vous pour regarder.',
    resumed: 'Reprise à {time}, là où vous vous étiez arrêté.',
  },
  cs: {
    loading: 'Načítání videa…',
    processing: 'Toto video se ještě připravuje. Za několik minut se tu přehraje.',
    errored: 'Toto video se nepodařilo připravit. Požádejte školu, aby ho nahrála znovu.',
    unavailable: 'Toto video není k dispozici.',
    hoursUsedUp: 'Hodiny videa této školy jsou pro tento měsíc vyčerpány. Video se znovu přehraje příští měsíc, nebo až škola přidá hodiny.',
    signedOut: 'Vaše relace skončila. Pro sledování se znovu přihlaste.',
    resumed: 'Pokračuje se od {time}, kde jste skončili.',
  },
  da: {
    loading: 'Videoen indlæses…',
    processing: 'Denne video bliver stadig klargjort. Den kan afspilles her om få minutter.',
    errored: 'Denne video kunne ikke klargøres. Bed skolen om at uploade den igen.',
    unavailable: 'Denne video er ikke tilgængelig.',
    hoursUsedUp: 'Skolens videotimer er brugt for denne måned. Videoen kan afspilles igen næste måned, eller når skolen tilføjer timer.',
    signedOut: 'Din session er udløbet. Log ind igen for at se videre.',
    resumed: 'Afspiller videre fra {time}, hvor du slap.',
  },
  ar: {
    loading: 'جارٍ تحميل الفيديو…',
    processing: 'لا يزال هذا الفيديو قيد التجهيز. سيُعرض هنا خلال دقائق.',
    errored: 'تعذّر تجهيز هذا الفيديو. اطلب من المدرسة رفعه مرة أخرى.',
    unavailable: 'هذا الفيديو غير متاح.',
    hoursUsedUp: 'نفدت ساعات الفيديو لهذه المدرسة لهذا الشهر. سيُعرض الفيديو مجددًا في الشهر القادم، أو عندما تضيف المدرسة ساعات.',
    signedOut: 'انتهت جلستك. سجّل الدخول مرة أخرى للمشاهدة.',
    resumed: 'يُستأنف العرض من {time}، حيث توقفت.',
  },
  'zh-CN': {
    loading: '正在加载视频…',
    processing: '此视频仍在处理中，几分钟后即可在此播放。',
    errored: '此视频无法处理。请让学校重新上传。',
    unavailable: '此视频不可用。',
    hoursUsedUp: '本校本月的视频时长已用完。下个月或学校添加时长后即可再次播放。',
    signedOut: '您的会话已结束。请重新登录后观看。',
    resumed: '从您上次停止的 {time} 处继续播放。',
  },
  'zh-TW': {
    loading: '正在載入影片…',
    processing: '此影片仍在處理中，幾分鐘後即可在此播放。',
    errored: '此影片無法處理。請學校重新上傳。',
    unavailable: '此影片無法使用。',
    hoursUsedUp: '本校本月的影片時數已用完。下個月或學校新增時數後即可再次播放。',
    signedOut: '您的工作階段已結束。請重新登入後觀看。',
    resumed: '從您上次停止的 {time} 處繼續播放。',
  },
};

/** The player's language for a page's `lang`: one of the eight, else English. */
export function playerLocale(lang: string | null | undefined): PlayerLocale {
  const tag = (lang ?? '').trim().toLowerCase();
  if (tag.startsWith('zh')) return /^zh-(tw|hk|mo|hant)/.test(tag) ? 'zh-TW' : 'zh-CN';
  const base = tag.split(/[-_]/)[0] ?? '';
  return (PLAYER_LOCALES as readonly string[]).includes(base) ? (base as PlayerLocale) : 'en';
}

/** `m:ss`, or `h:mm:ss` past an hour. */
export function clockOf(seconds: number): string {
  const whole = Math.max(0, Math.floor(seconds));
  const h = Math.floor(whole / 3600);
  const m = Math.floor((whole % 3600) / 60);
  const s = String(whole % 60).padStart(2, '0');
  return h > 0 ? `${String(h)}:${String(m).padStart(2, '0')}:${s}` : `${String(m)}:${s}`;
}

/** What a player element needs to be, as the core drives it: an `HTMLMediaElement`, or Video.js's HLS one. */
export interface MediaLike {
  currentTime: number;
  readonly duration: number;
  readonly paused: boolean;
  src: string;
  play(): Promise<void> | void;
  addEventListener(type: string, listener: () => void): void;
  removeEventListener(type: string, listener: () => void): void;
}

/** What the view is asked to play. */
export interface PlayerSource {
  kind: 'file' | 'hls';
  url: string;
  poster: string | null;
  /** WebVTT of small pictures for the time bar; null for a file. */
  storyboard: string | null;
  tracks: { url: string; label: string; srclang: string; default: boolean }[];
}

export interface PlayerCoreOptions {
  client: PlayerClient;
  target: PlayerTarget;
  captions?: readonly PlayerCaptions[];
  /** Put an element that plays this source in the page, and hand it back. */
  attach: (source: PlayerSource) => MediaLike;
  /** Say the state; `text` is empty when the film plays. */
  show: (state: PlayerState, text: string) => void;
  /** Say something once, for a screen reader, while the film plays. */
  announce?: (text: string) => void;
  words?: PlayerWords;
  /** Reads a refused HLS address once, for its status (402 is the hours used up). */
  fetchImpl?: typeof fetch;
  now?: () => number;
  timers?: { set: (run: () => void, ms: number) => unknown; clear: (handle: unknown) => void };
}

/** How often a place is kept while the film plays. */
export const PLAYER_SAVE_EVERY_MS = 15_000;
/** How long before a link ends a new one is asked for. */
export const PLAYER_RENEW_AHEAD_MS = 60_000;
/** How often a film being prepared is asked about again. */
export const PLAYER_POLL_EVERY_MS = 30_000;
/** A place this close to the start or the end starts the film from the start. */
export const PLAYER_RESUME_MARGIN_S = 5;

export interface PlayerCore {
  start(): Promise<void>;
  /** Keep the place, and stop every timer. */
  stop(): Promise<void>;
  state(): PlayerState;
}

const statusOf = (error: unknown): number | null => (typeof error === 'object' && error !== null && typeof (error as { status?: unknown }).status === 'number' ? (error as { status: number }).status : null);

export function createPlayerCore(options: PlayerCoreOptions): PlayerCore {
  const words = options.words ?? PLAYER_WORDS.en;
  const { client, target } = options;
  const now = options.now ?? Date.now;
  const timers = options.timers ?? { set: (run: () => void, ms: number) => setTimeout(run, ms), clear: (handle: unknown) => clearTimeout(handle as ReturnType<typeof setTimeout>) };
  const fetchImpl = options.fetchImpl ?? globalThis.fetch.bind(globalThis);

  let state: PlayerState = 'loading';
  let media: MediaLike | null = null;
  let source: PlayerSource | null = null;
  let stopped = false;
  let resumeAt = 0;
  let seekTo: number | null = null;
  let playAfterSeek = false;
  let lastSeconds = 0;
  let savedSeconds = -1;
  let lastSaveAt = 0;
  let renewing = false;
  let lastRefusalAt = -Infinity;
  const pending = new Set<unknown>();
  const listeners: [string, () => void][] = [];

  const later = (run: () => void, ms: number) => {
    const handle = timers.set(() => {
      pending.delete(handle);
      if (!stopped) run();
    }, ms);
    pending.add(handle);
  };
  const say = (next: PlayerState) => {
    state = next;
    const text = next === 'ready' ? '' : (words[({ loading: 'loading', processing: 'processing', errored: 'errored', unavailable: 'unavailable', 'hours-used-up': 'hoursUsedUp', 'signed-out': 'signedOut' } as const)[next]] ?? '');
    options.show(next, text);
  };

  const save = async () => {
    if (media === null) return;
    const seconds = Math.floor(lastSeconds);
    if (seconds === savedSeconds) return;
    savedSeconds = seconds;
    lastSaveAt = now();
    const duration = Number.isFinite(media.duration) && media.duration > 0 ? Math.floor(media.duration) : null;
    try {
      await client.saveMediaPositions([{ ref: target.ref, rowId: String(target.rowId), column: target.column, seconds, durationSeconds: duration }]);
    } catch {
      // Kept next time: a place is worth a retry, never an error on the page.
      savedSeconds = -1;
    }
  };

  const refused = (error: unknown) => {
    const status = statusOf(error);
    say(status === 401 ? 'signed-out' : status === 404 || status === 410 ? 'unavailable' : 'errored');
  };

  /** The film's link now: its source to play, or the state it is in (said). */
  const ask = async (): Promise<PlayerSource | null> => {
    let link: PublicMediaLink;
    try {
      link = await client.mediaLink(target.ref, target.rowId, target.column);
    } catch (error) {
      refused(error);
      return null;
    }
    if (link.kind === 'provider' && (link.state !== 'ready' || link.url === null)) {
      if (link.state === 'processing') {
        say('processing');
        later(() => void open(), PLAYER_POLL_EVERY_MS);
      } else {
        say('errored');
      }
      return null;
    }
    const tracks: PlayerSource['tracks'] = [];
    for (const one of options.captions ?? []) {
      try {
        const captions = await client.mediaLink(target.ref, target.rowId, one.column);
        if (captions.kind === 'file') tracks.push({ url: captions.url, label: one.label, srclang: one.srclang, default: one.default === true });
      } catch {
        // A row with no captions in that column: the film plays without them.
      }
    }
    if (link.expiresAt !== null) later(() => void renew(), Math.max(5_000, link.expiresAt - now() - PLAYER_RENEW_AHEAD_MS));
    return { kind: link.kind === 'provider' ? 'hls' : 'file', url: link.url as string, poster: link.kind === 'provider' ? link.thumbnailUrl : null, storyboard: link.kind === 'provider' ? link.storyboardUrl : null, tracks };
  };

  const on = (type: string, listener: () => void) => {
    media!.addEventListener(type, listener);
    listeners.push([type, listener]);
  };

  const wire = () => {
    on('loadedmetadata', () => {
      const element = media!;
      if (seekTo !== null) {
        element.currentTime = seekTo;
        seekTo = null;
        if (playAfterSeek) void Promise.resolve(element.play()).catch(() => {});
        return;
      }
      if (resumeAt > PLAYER_RESUME_MARGIN_S && (!Number.isFinite(element.duration) || resumeAt < element.duration - PLAYER_RESUME_MARGIN_S)) {
        element.currentTime = resumeAt;
        options.announce?.(words.resumed.replace('{time}', clockOf(resumeAt)));
      }
      resumeAt = 0;
    });
    on('timeupdate', () => {
      lastSeconds = media!.currentTime;
      if (!media!.paused && now() - lastSaveAt >= PLAYER_SAVE_EVERY_MS) void save();
    });
    on('pause', () => void save());
    on('ended', () => void save());
    on('error', () => void failed());
  };

  /** The element was refused: the service's hours, a link that ended, or a film that does not play. */
  const failed = async () => {
    if (stopped || source === null) return;
    if (source.kind === 'hls') {
      let status: number | null = null;
      try {
        status = (await fetchImpl(source.url, { method: 'GET', credentials: 'omit', cache: 'no-store' })).status;
      } catch {
        status = null;
      }
      if (status === 402) {
        say('hours-used-up');
        return;
      }
    }
    // A link that ended, or was refused: ask once for a new one, at most every ten seconds.
    if (now() - lastRefusalAt < 10_000) {
      say('errored');
      return;
    }
    lastRefusalAt = now();
    await renew();
  };

  /** A new link, set as the source, the film playing on from where it was. */
  const renew = async () => {
    if (renewing || stopped || media === null) return;
    renewing = true;
    try {
      const at = media.currentTime;
      const wasPlaying = !media.paused;
      const next = await ask();
      if (next === null || stopped) return;
      source = next;
      seekTo = at;
      playAfterSeek = wasPlaying;
      media.src = next.url;
      say('ready');
    } finally {
      renewing = false;
    }
  };

  const open = async () => {
    const next = await ask();
    if (next === null || stopped) return;
    source = next;
    media = options.attach(next);
    wire();
    say('ready');
  };

  return {
    async start() {
      say('loading');
      try {
        const places = await client.mediaPositions(target.ref, [target.rowId]);
        resumeAt = places.find((one) => one.column === target.column && String(one.rowId) === String(target.rowId))?.seconds ?? 0;
      } catch {
        resumeAt = 0;
      }
      await open();
    },
    async stop() {
      if (stopped) return;
      stopped = true;
      for (const handle of pending) timers.clear(handle);
      pending.clear();
      await save();
      for (const [type, listener] of listeners) media?.removeEventListener(type, listener);
      listeners.length = 0;
    },
    state: () => state,
  };
}

export interface MountPlayerOptions extends Omit<PlayerCoreOptions, 'attach' | 'show' | 'announce' | 'words'> {
  /** The film's title: the player's accessible name. */
  title?: string;
  /** The page's language; default the document's `lang`. */
  lang?: string;
  /** Words to say instead of the player's own, for one language. */
  words?: Partial<PlayerWords>;
  /** Loads Video.js's elements; default the app's own `@videojs/html`. */
  loadVideoJs?: () => Promise<unknown>;
}

export interface MountedPlayer {
  core: PlayerCore;
  /** Keep the place, stop, and take the player out of the page. */
  stop(): Promise<void>;
}

/** Video.js's elements, from the app's own bundle: the language provider, the player, its skin, and the HLS element. */
export async function loadVideoJs(): Promise<unknown> {
  return Promise.all([import('@videojs/html/i18n'), import('@videojs/html/video/player'), import('@videojs/html/video/skin'), import('@videojs/html/media/hls-video')]);
}

/** The app's accent and font, where it has them: Video.js's skin reads its colours from these. */
const THEME: readonly [string, string][] = [
  ['--media-accent-color', 'var(--accent, #2563eb)'],
  ['--media-accent-text-color', 'var(--accent-fg, #ffffff)'],
  ['--media-focus-ring-color', 'var(--accent, #2563eb)'],
  ['--media-font-family', 'inherit'],
];

export async function mountPlayer(container: HTMLElement, options: MountPlayerOptions): Promise<MountedPlayer> {
  const doc = container.ownerDocument;
  const locale = playerLocale(options.lang ?? doc.documentElement.lang);
  const words: PlayerWords = { ...PLAYER_WORDS[locale], ...(options.words ?? {}) };
  await (options.loadVideoJs ?? loadVideoJs)();

  container.classList.add('adm-player');
  const i18n = doc.createElement('media-i18n');
  i18n.setAttribute('lang', locale);
  const player = doc.createElement('video-player');
  const skin = doc.createElement('video-skin');
  skin.className = 'adm-player__skin';
  for (const [name, value] of THEME) skin.style.setProperty(name, value);
  skin.style.setProperty('display', 'block');
  skin.style.setProperty('aspect-ratio', '16 / 9');
  player.append(skin);
  i18n.append(player);
  // What the player says where the film cannot play, and once when it starts where the person stopped.
  const status = doc.createElement('p');
  status.className = 'adm-player__status';
  status.setAttribute('role', 'status');
  status.setAttribute('aria-live', 'polite');
  container.append(i18n, status);
  if (options.title !== undefined) {
    container.setAttribute('role', 'region');
    container.setAttribute('aria-label', options.title);
  }

  const core = createPlayerCore({
    ...options,
    words,
    attach(source) {
      skin.replaceChildren();
      const element = doc.createElement(source.kind === 'hls' ? 'hls-video' : 'video');
      element.setAttribute('playsinline', '');
      element.setAttribute('preload', 'metadata');
      // The captions and the HLS pieces come from other origins, read with CORS.
      element.setAttribute('crossorigin', 'anonymous');
      if (options.title !== undefined) element.setAttribute('aria-label', options.title);
      if (source.poster !== null) element.setAttribute('poster', source.poster);
      for (const one of source.tracks) {
        const track = doc.createElement('track');
        track.setAttribute('kind', 'captions');
        track.setAttribute('src', one.url);
        track.setAttribute('srclang', one.srclang);
        track.setAttribute('label', one.label);
        if (one.default) track.setAttribute('default', '');
        element.append(track);
      }
      if (source.storyboard !== null) {
        // The name Video.js's time bar looks for; a browser loads it only as a default track.
        const pictures = doc.createElement('track');
        pictures.setAttribute('kind', 'metadata');
        pictures.setAttribute('label', 'thumbnails');
        pictures.setAttribute('src', source.storyboard);
        pictures.setAttribute('default', '');
        element.append(pictures);
      }
      element.setAttribute('src', source.url);
      skin.append(element);
      return element as unknown as MediaLike;
    },
    show(state, text) {
      container.dataset['state'] = state;
      status.textContent = text;
      status.hidden = text === '';
      i18n.hidden = state !== 'ready';
    },
    announce(text) {
      status.textContent = text;
      status.hidden = false;
      status.classList.add('adm-player__status--note');
    },
  });
  await core.start();
  return {
    core,
    async stop() {
      await core.stop();
      i18n.remove();
      status.remove();
      container.classList.remove('adm-player');
      delete container.dataset['state'];
    },
  };
}
