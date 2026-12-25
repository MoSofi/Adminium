// SPDX-License-Identifier: MIT
/**
 * A SCREEN WHOSE FILE IS GONE.
 *
 * An app's screens are files of their own, each asked for when it first opens. A page left open while the app is
 * updated asks for a file the update took away, and React then draws nothing at all: a white page, with no word of
 * why. `catchScreens` makes the boundary that stands around a screen. It says in a sentence what happened, with
 * "Load again", and for a file that is gone it loads the page anew by itself, once the server answers and at most
 * once in ten minutes, and twice a day for one file: a file that is missing for good must not load the page over and over.
 *
 * The kit has no package of its own, so the app hands in its React:
 *
 * ```tsx
 * import { Component, createElement } from "react";
 * import { catchScreens } from "@adminiumjs/app-kit/screens";
 *
 * export const Catch = catchScreens({ Component, createElement });
 *
 * <Catch key={view} language={tag}>
 *   <Suspense fallback={<Loading />}><Screen /></Suspense>
 * </Catch>
 * ```
 *
 * `instead` draws it in the app's own look. A page that holds something nobody saved yet says `byItself={false}`.
 */

/** How long after a page loaded itself anew it does not do so again. */
export const ANEW_AFTER_MS = 10 * 60_000;

/** And how long after that a file it was loaded for twice is tried once more. */
const FORGOTTEN_AFTER_MS = 24 * 60 * 60_000;

const STORED_AS = 'adminium-loaded-anew';

/** What a browser says when a script or a style it was asked to load is not there: Chrome and Firefox, Safari (two), and Vite. */
const GONE = [
  'dynamically imported module',
  'importing a module script failed',
  'is not a valid javascript mime type',
  'unable to preload css',
];

/** Whether `error` is a screen's own file that did not come, and not a screen that broke. */
export function isMissingFile(error: unknown): boolean {
  const said = (error as { message?: unknown } | null | undefined)?.message;
  if (typeof said !== 'string') return false;
  const message = said.toLowerCase();
  return GONE.some((part) => message.includes(part));
}

/** Whether the server answers for this page now: one that restarts, in the update itself say, would leave the browser's own error page. */
export async function pageAnswers(): Promise<boolean> {
  try {
    if (!navigator.onLine) return false;
    return (await fetch(location.href.split('#')[0]!, { cache: 'no-store', credentials: 'same-origin' })).ok;
  } catch {
    return false;
  }
}

/** The file `error` names; its own words where a browser names none. */
function fileOf(error: unknown): string {
  const said = String((error as { message?: unknown } | null | undefined)?.message ?? '');
  return /[^/\s'"]+\.(?:m?js|css)\b/.exec(said)?.[0] ?? said;
}

/** What `loadAnew` asks of the browser; its own when not given. */
export interface AnewPage {
  store?: Pick<Storage, 'getItem' | 'setItem'>;
  /** Whether the server answers. */
  answers?: () => Promise<boolean>;
  now?: number;
  reload?: () => void;
}

/**
 * Load the page anew for a file that is gone, once the server answers. Not twice in ten minutes, and for one file
 * twice in a day at most: one that is still not there then will not come. False where it did not: just loaded, no
 * answer, or a browser that keeps nothing, where nobody could tell whether it had.
 */
export async function loadAnew(error: unknown, page: AnewPage = {}): Promise<boolean> {
  const file = fileOf(error);
  try {
    const store = page.store ?? sessionStorage;
    const now = page.now ?? Date.now();
    const was = store.getItem(STORED_AS);
    const [, at, times, last] = /^(\d+) (\d+) (.*)$/s.exec(was ?? '') ?? [];
    // A last time later than now is a clock that was set back: not loaded again on its word.
    if (at !== undefined && now - Number(at) < ANEW_AFTER_MS) return false;
    const before = at !== undefined && last === file && now - Number(at) < FORGOTTEN_AFTER_MS ? Number(times) : 0;
    if (before >= 2 || !(await (page.answers ?? pageAnswers)())) return false;
    // Two screens of one page asked at once: the first has it.
    if (store.getItem(STORED_AS) !== was) return false;
    const kept = `${String(now)} ${String(before + 1)} ${file}`;
    store.setItem(STORED_AS, kept);
    if (store.getItem(STORED_AS) !== kept) return false;
  } catch {
    return false;
  }
  (page.reload ?? (() => location.reload()))();
  return true;
}

export interface ScreenWords {
  /** The screen's file is gone. */
  gone: string;
  /** The screen itself broke. */
  broke: string;
  again: string;
}

const WORDS: Readonly<Record<string, ScreenWords>> = {
  'en-US': {
    gone: 'This screen could not open. The app may have been updated while this page was open: load the page again.',
    broke: 'This screen stopped working. Load the page again.',
    again: 'Load again',
  },
  'de-DE': {
    gone: 'Diese Ansicht konnte nicht geöffnet werden. Vielleicht wurde die App aktualisiert, während diese Seite offen war: Laden Sie die Seite neu.',
    broke: 'Diese Ansicht funktioniert nicht mehr. Laden Sie die Seite neu.',
    again: 'Neu laden',
  },
  'fr-FR': {
    gone: 'Cet écran n’a pas pu s’ouvrir. L’application a peut-être été mise à jour pendant que cette page était ouverte : rechargez la page.',
    broke: 'Cet écran a cessé de fonctionner. Rechargez la page.',
    again: 'Recharger',
  },
  'da-DK': {
    gone: 'Skærmen kunne ikke åbnes. Appen er måske blevet opdateret, mens siden var åben: genindlæs siden.',
    broke: 'Skærmen holdt op med at virke. Genindlæs siden.',
    again: 'Genindlæs',
  },
  'cs-CZ': {
    gone: 'Tuto obrazovku se nepodařilo otevřít. Aplikace se možná aktualizovala, zatímco byla stránka otevřená: načtěte stránku znovu.',
    broke: 'Tato obrazovka přestala fungovat. Načtěte stránku znovu.',
    again: 'Načíst znovu',
  },
  'ar-EG': {
    gone: 'تعذّر فتح هذه الشاشة. ربما جرى تحديث التطبيق والصفحة مفتوحة: أعد تحميل الصفحة.',
    broke: 'توقفت هذه الشاشة عن العمل. أعد تحميل الصفحة.',
    again: 'إعادة التحميل',
  },
  'zh-CN': {
    gone: '无法打开此页面。应用可能在此页面打开期间更新过：请重新加载页面。',
    broke: '此页面已停止工作。请重新加载页面。',
    again: '重新加载',
  },
  'zh-TW': {
    gone: '無法開啟此畫面。應用程式可能在此頁面開啟期間更新過：請重新載入頁面。',
    broke: '此畫面已停止運作。請重新載入頁面。',
    again: '重新載入',
  },
};

/** The languages the boundary speaks. */
export const SCREEN_LANGUAGES: readonly string[] = Object.keys(WORDS);

/** The boundary's words in a language (`de-DE`, `de_DE` or `de`), in English where the kit has none. */
export function screenWords(language: string): ScreenWords {
  const tag = language.replace('_', '-');
  const near = tag.split('-')[0]!;
  return WORDS[tag] ?? WORDS[SCREEN_LANGUAGES.find((one) => one.split('-')[0] === near) ?? 'en-US']!;
}

/** What `instead` is given to draw. */
export interface ScreenStopped {
  /** The sentence, in the page's language. */
  sentence: string;
  /** The button's label: "Load again". */
  again: string;
  /** Loads the page. */
  load: () => void;
  /** Whether the screen's file is gone; false where the screen itself broke. */
  gone: boolean;
}

export interface CatchProps {
  /** The page's language, for the kit's own words. */
  language: string;
  children?: unknown;
  /** The app's own look for it; a paragraph and a button when not given. */
  instead?: (stopped: ScreenStopped) => unknown;
  /** `false` where the page holds something not saved yet: it says so and waits for the press. */
  byItself?: boolean;
  /** Told what was caught, for an app that keeps a log of its own. */
  onCaught?: (error: unknown) => void;
}

/** The two parts of React the boundary is made of. */
export interface ReactParts {
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- React's own overloads, whatever version the app has
  Component: new (props: any) => any;
  // eslint-disable-next-line @typescript-eslint/no-explicit-any -- as above
  createElement: (...args: any[]) => any;
}

/** The boundary around a screen, made of the app's own React. Give it a `key` per screen, so the next one starts fresh. */
export function catchScreens<R extends ReactParts>(react: R): (props: CatchProps) => ReturnType<R['createElement']> {
  const { Component, createElement } = react;

  class ScreenBoundary extends Component {
    declare props: CatchProps;
    state: { caught: { error: unknown } | null } = { caught: null };

    static getDerivedStateFromError(error: unknown): { caught: { error: unknown } } {
      return { caught: { error } };
    }

    componentDidCatch(error: unknown): void {
      this.props.onCaught?.(error);
      if (this.props.byItself !== false && isMissingFile(error)) void loadAnew(error);
    }

    render(): unknown {
      const { caught } = this.state;
      if (caught === null) return this.props.children;
      const gone = isMissingFile(caught.error);
      const words = screenWords(this.props.language);
      const stopped: ScreenStopped = { sentence: gone ? words.gone : words.broke, again: words.again, load: () => location.reload(), gone };
      if (this.props.instead !== undefined) return this.props.instead(stopped);
      return createElement(
        'div',
        { role: 'alert', style: { padding: 24 } },
        createElement('p', null, stopped.sentence),
        createElement('button', { type: 'button', onClick: stopped.load }, stopped.again),
      );
    }
  }

  return function Catch(props: CatchProps) {
    return createElement(ScreenBoundary, props) as ReturnType<R['createElement']>;
  };
}
