// SPDX-License-Identifier: AGPL-3.0-only
/**
 * WHAT A COUNTED VIEW SAYS ABOUT ITS BROWSER (plan 89 S2, S3, N12): closed lists for the device type, the browser,
 * the system and the language, read from headers every browser sends anyway.
 *
 * - **Device, browser, system (S2)** from the `User-Agent` and the client hints a browser sends by default
 *   (`Sec-CH-UA-Mobile`, `Sec-CH-UA-Platform`, `Sec-CH-UA`): never a hint asked for, never a version. Each is one of
 *   its closed list ({@link DEVICES}, {@link BROWSERS}, {@link SYSTEMS}); anything else is `other`.
 * - **Language (S3)** from `Accept-Language`: the first tag's base language (`de-CH` → `de`), one of ISO 639-1's
 *   two-letter codes ({@link LANGUAGES}); none or anything else is `(none)`.
 * - The full referring address (S7) is the arrival's (`arrival.ts` `referrerOf`): it is read at the page's HTML.
 *
 * Nothing here keeps anything: each answers a value for one view, and the counter adds it up.
 */
/** No language asked for, or none of the list. */
const NONE = '(none)';

export const DEVICES = ['desktop', 'mobile', 'tablet', 'other'] as const;
export type Device = (typeof DEVICES)[number];
export const BROWSERS = ['chrome', 'safari', 'firefox', 'edge', 'opera', 'samsung', 'other'] as const;
export type Browser = (typeof BROWSERS)[number];
export const SYSTEMS = ['windows', 'macos', 'ios', 'android', 'linux', 'chromeos', 'other'] as const;
export type System = (typeof SYSTEMS)[number];

/** ISO 639-1: every two-letter language code. */
export const LANGUAGES: ReadonlySet<string> = new Set(
  (
    'aa ab ae af ak am an ar as av ay az ba be bg bi bm bn bo br bs ca ce ch co cr cs cu cv cy da de dv dz ee el en eo es et eu fa ff fi fj fo fr fy ga gd gl gn gu gv ' +
    'ha he hi ho hr ht hu hy hz ia id ie ig ii ik io is it iu ja jv ka kg ki kj kk kl km kn ko kr ks ku kv kw ky la lb lg li ln lo lt lu lv mg mh mi mk ml mn mr ms mt my ' +
    'na nb nd ne ng nl nn no nr nv ny oc oj om or os pa pi pl ps pt qu rm rn ro ru rw sa sc sd se sg si sk sl sm sn so sq sr ss st su sv sw ta te tg th ti tk tl tn to tr ts tt tw ty ' +
    'ug uk ur uz ve vi vo wa wo xh yi yo za zh zu'
  ).split(' '),
);

type Headers = Readonly<Record<string, string | readonly string[] | undefined>>;

function one(headers: Headers, name: string): string {
  const raw = headers[name];
  return typeof raw === 'string' ? raw : Array.isArray(raw) ? String(raw[0] ?? '') : '';
}

/** A client hint's quoted value (`"Windows"` → `windows`). */
function hint(headers: Headers, name: string): string {
  return one(headers, name).trim().replace(/^"|"$/g, '').toLowerCase();
}

/** The system: the platform hint first, then the user agent. */
export function systemOf(headers: Headers): System {
  const platform = hint(headers, 'sec-ch-ua-platform');
  if (platform !== '') {
    if (platform === 'windows') return 'windows';
    if (platform === 'macos') return 'macos';
    if (platform === 'ios') return 'ios';
    if (platform === 'android') return 'android';
    if (platform === 'linux') return 'linux';
    if (platform === 'chrome os' || platform === 'chromeos') return 'chromeos';
    return 'other';
  }
  const ua = one(headers, 'user-agent');
  if (/\bCrOS\b/.test(ua)) return 'chromeos';
  if (/\b(iPhone|iPad|iPod)\b/.test(ua)) return 'ios';
  if (/\bAndroid\b/.test(ua)) return 'android';
  if (/\bWindows\b/.test(ua)) return 'windows';
  if (/\bMac OS X\b|\bMacintosh\b/.test(ua)) return 'macos';
  if (/\bLinux\b|\bX11\b/.test(ua)) return 'linux';
  return 'other';
}

/** The device type: the mobile hint first, then the user agent. */
export function deviceOf(headers: Headers): Device {
  const ua = one(headers, 'user-agent');
  if (ua === '') return 'other';
  if (/\biPad\b|\bTablet\b/i.test(ua) || (/\bAndroid\b/.test(ua) && !/\bMobile\b/.test(ua))) return 'tablet';
  const mobile = hint(headers, 'sec-ch-ua-mobile');
  if (mobile === '?1') return 'mobile';
  if (mobile === '?0') return 'desktop';
  if (/\bMobi|\biPhone\b|\biPod\b/.test(ua)) return 'mobile';
  return /\b(Windows|Macintosh|X11|CrOS|Linux)\b/.test(ua) ? 'desktop' : 'other';
}

/** The browser, by its family; the brand hint first (a browser names itself there), then the user agent. */
export function browserOf(headers: Headers): Browser {
  const brands = one(headers, 'sec-ch-ua').toLowerCase();
  if (brands !== '') {
    if (brands.includes('microsoft edge')) return 'edge';
    if (brands.includes('opera')) return 'opera';
    if (brands.includes('samsung internet')) return 'samsung';
    if (brands.includes('google chrome') || brands.includes('chromium')) return 'chrome';
  }
  const ua = one(headers, 'user-agent');
  if (/\bEdg(e|A|iOS)?\//.test(ua)) return 'edge';
  if (/\bOPR\/|\bOpera\b/.test(ua)) return 'opera';
  if (/\bSamsungBrowser\//.test(ua)) return 'samsung';
  if (/\bFirefox\/|\bFxiOS\//.test(ua)) return 'firefox';
  if (/\bChrome\/|\bCriOS\/|\bChromium\//.test(ua)) return 'chrome';
  if (/\bSafari\//.test(ua) && /\bVersion\//.test(ua)) return 'safari';
  return 'other';
}

/** The first language the browser asks for, its base tag, from the closed list; `(none)` otherwise. */
export function languageOf(headers: Headers): string {
  const first = one(headers, 'accept-language').split(',')[0]?.split(';')[0]?.trim().toLowerCase() ?? '';
  const base = first.split('-')[0] ?? '';
  return LANGUAGES.has(base) ? base : NONE;
}
