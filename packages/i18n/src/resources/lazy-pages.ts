// SPDX-License-Identifier: MIT
/**
 * The loaders of the public pages' words (`PAGE_NAMESPACES`): what a payment
 * page, a form, a chat window, a status page or a mail's door says. Kept from
 * ./lazy.ts, which is in the dashboard's first load, and reached through its
 * `loadLocaleBundle` alone. Each entry is a literal import, as there.
 */
import type { PageNamespace, ResourceBundle } from './namespaces.js';

type BundleModule = { default: ResourceBundle };

const LOADERS: Readonly<Record<string, () => Promise<BundleModule>>> = {
  'en-US/pay': () => import('./en-us/pay.js'),
  'en-US/mailDoor': () => import('./en-us/mailDoor.js'),
  'en-US/x': () => import('./en-us/x.js'),
  'en-US/xChat': () => import('./en-us/xChat.js'),
  'en-US/xConnect': () => import('./en-us/xConnect.js'),
  'en-US/xStatus': () => import('./en-us/xStatus.js'),
  'en-US/xPin': () => import('./en-us/xPin.js'),
  'de-DE/pay': () => import('./de-de/pay.js'),
  'de-DE/mailDoor': () => import('./de-de/mailDoor.js'),
  'de-DE/x': () => import('./de-de/x.js'),
  'de-DE/xChat': () => import('./de-de/xChat.js'),
  'de-DE/xConnect': () => import('./de-de/xConnect.js'),
  'de-DE/xStatus': () => import('./de-de/xStatus.js'),
  'de-DE/xPin': () => import('./de-de/xPin.js'),
  'fr-FR/pay': () => import('./fr-fr/pay.js'),
  'fr-FR/mailDoor': () => import('./fr-fr/mailDoor.js'),
  'fr-FR/x': () => import('./fr-fr/x.js'),
  'fr-FR/xChat': () => import('./fr-fr/xChat.js'),
  'fr-FR/xConnect': () => import('./fr-fr/xConnect.js'),
  'fr-FR/xStatus': () => import('./fr-fr/xStatus.js'),
  'fr-FR/xPin': () => import('./fr-fr/xPin.js'),
  'cs-CZ/pay': () => import('./cs-cz/pay.js'),
  'cs-CZ/mailDoor': () => import('./cs-cz/mailDoor.js'),
  'cs-CZ/x': () => import('./cs-cz/x.js'),
  'cs-CZ/xChat': () => import('./cs-cz/xChat.js'),
  'cs-CZ/xConnect': () => import('./cs-cz/xConnect.js'),
  'cs-CZ/xStatus': () => import('./cs-cz/xStatus.js'),
  'cs-CZ/xPin': () => import('./cs-cz/xPin.js'),
  'da-DK/pay': () => import('./da-dk/pay.js'),
  'da-DK/mailDoor': () => import('./da-dk/mailDoor.js'),
  'da-DK/x': () => import('./da-dk/x.js'),
  'da-DK/xChat': () => import('./da-dk/xChat.js'),
  'da-DK/xConnect': () => import('./da-dk/xConnect.js'),
  'da-DK/xStatus': () => import('./da-dk/xStatus.js'),
  'da-DK/xPin': () => import('./da-dk/xPin.js'),
  'zh-CN/pay': () => import('./zh-cn/pay.js'),
  'zh-CN/mailDoor': () => import('./zh-cn/mailDoor.js'),
  'zh-CN/x': () => import('./zh-cn/x.js'),
  'zh-CN/xChat': () => import('./zh-cn/xChat.js'),
  'zh-CN/xConnect': () => import('./zh-cn/xConnect.js'),
  'zh-CN/xStatus': () => import('./zh-cn/xStatus.js'),
  'zh-CN/xPin': () => import('./zh-cn/xPin.js'),
  'zh-TW/pay': () => import('./zh-tw/pay.js'),
  'zh-TW/mailDoor': () => import('./zh-tw/mailDoor.js'),
  'zh-TW/x': () => import('./zh-tw/x.js'),
  'zh-TW/xChat': () => import('./zh-tw/xChat.js'),
  'zh-TW/xConnect': () => import('./zh-tw/xConnect.js'),
  'zh-TW/xStatus': () => import('./zh-tw/xStatus.js'),
  'zh-TW/xPin': () => import('./zh-tw/xPin.js'),
  'ar-EG/pay': () => import('./ar-eg/pay.js'),
  'ar-EG/mailDoor': () => import('./ar-eg/mailDoor.js'),
  'ar-EG/x': () => import('./ar-eg/x.js'),
  'ar-EG/xChat': () => import('./ar-eg/xChat.js'),
  'ar-EG/xConnect': () => import('./ar-eg/xConnect.js'),
  'ar-EG/xStatus': () => import('./ar-eg/xStatus.js'),
  'ar-EG/xPin': () => import('./ar-eg/xPin.js'),
};

export async function loadPageBundle(tag: string, ns: PageNamespace): Promise<BundleModule | null> {
  return (await LOADERS[`${tag}/${ns}`]?.()) ?? null;
}
