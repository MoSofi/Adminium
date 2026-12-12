// SPDX-License-Identifier: MIT
/**
 * Valid version 1 pages for the converter's property tests, seeded so a
 * failure names its page. Read by this package's tests and by the Landing
 * vocabulary's own (which holds every page it makes to that vocabulary's
 * schema).
 */
import type { FromV1Options, V1Block, V1Link, V1Page, V1Picture } from '../src/convert.js';
import { SITE_ICONS } from '../src/document.js';

const rng = (seed: number) => () => {
  seed = (seed + 0x6d2b79f5) | 0;
  let t = Math.imul(seed ^ (seed >>> 15), 1 | seed);
  t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
  return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
};

const V1_MAX = { title: 70, description: 200, heading: 120, short: 600, medium: 2000, long: 5000, question: 200, label: 60, alt: 300 };
const V1_ICONS = SITE_ICONS.slice(0, 20);

/** A valid version 1 page, as the version 1 checks define it, pushed to its limits half the time. */
export function v1Generator(seed: number, profile: FromV1Options['profile']): V1Page {
  const next = rng(seed);
  const pick = <T,>(list: readonly T[]): T => list[Math.floor(next() * list.length)]!;
  const int = (lo: number, hi: number) => lo + Math.floor(next() * (hi - lo + 1));
  const big = () => next() < 0.5;
  const CHARS = ['a', 'Z', ' ', 'é', 'ß', '中', 'ع', '😀', '<b>', '&amp;', '"', '‮'];
  const text = (max: number, lines = false): string => {
    const length = big() ? max : int(1, Math.min(max, 40));
    let out = '';
    while (out.length < length) {
      const r = next();
      let piece = lines && r < 0.1 ? '\n' : lines && r < 0.15 ? '\n\n' : pick(CHARS);
      if (profile === 'skin' && piece === '‮') piece = 'x';
      out += piece;
    }
    out = out.slice(0, length);
    // At most `max` code units, a visible one among them, no lone surrogate at the cut.
    if (/[\uD800-\uDBFF]$/.test(out)) out = `${out.slice(0, -1)}a`;
    return /\S/.test(out) ? out : `a${out.slice(1)}`;
  };
  const id = (n: number) => (big() ? `${'b'.repeat(36)}${String(n).padStart(4, '0')}` : `b${String(n)}`);
  const pictureFile = () => (profile === 'landing' ? `f${String(int(0, 9999))}` : profile === 'served' ? `/pages/p${String(int(0, 99))}.webp` : `pics/p${String(int(0, 9))}.webp`);
  const pictureOf = (): V1Picture => (next() < 0.3 ? { file: pictureFile(), decorative: true } : { file: pictureFile(), alt: text(V1_MAX.alt) });
  const linkOf = (hasForm: boolean): V1Link => {
    const kinds: V1Link['kind'][] = ['url', 'page'];
    if (profile === 'landing' && hasForm) kinds.push('form');
    if (profile === 'skin') kinds.push('route');
    switch (pick(kinds)) {
      case 'url':
        return { kind: 'url', href: big() ? `https://example.org/${'x'.repeat(2000)}` : 'https://example.org/a?b=c#d' };
      case 'page':
        return { kind: 'page', key: profile === 'landing' ? pick(['about', 'A_b-9', 'k'.repeat(64)]) : pick(['about', `a${'b'.repeat(78)}c`]) };
      case 'form':
        return { kind: 'form' };
      default:
        return { kind: 'route', to: pick(['shop', `r${'o'.repeat(31)}`]) };
    }
  };
  const count = big() ? 60 : int(0, 12);
  const kinds: V1Block['kind'][] = ['hero', 'heading', 'text', 'picture', 'button', 'columns', 'features', 'quote', 'questions', 'spacer'];
  if (profile === 'landing') kinds.push('form');
  const hasForm = profile === 'landing' && next() < 0.7;
  const blocks: V1Block[] = [];
  if (hasForm) blocks.push({ id: id(9999), kind: 'form', form: 'join', addOn: 'forms' });
  for (let n = blocks.length; n < count; n += 1) {
    const base = { id: id(n), ...(profile === 'landing' && next() < 0.3 ? { milo: true as const } : {}) };
    switch (pick(kinds)) {
      case 'hero':
        blocks.push({ ...base, kind: 'hero', heading: text(V1_MAX.heading), text: text(V1_MAX.short, true), ...(next() < 0.6 ? { button: { label: text(V1_MAX.label), link: linkOf(hasForm) } } : {}), ...(next() < 0.6 ? { picture: pictureOf() } : {}) });
        break;
      case 'heading':
        blocks.push({ ...base, kind: 'heading', text: text(V1_MAX.heading) });
        break;
      case 'text':
        blocks.push({ ...base, kind: 'text', text: text(V1_MAX.long, true) });
        break;
      case 'picture':
        blocks.push({ ...base, kind: 'picture', picture: pictureOf() });
        break;
      case 'button':
        blocks.push({ ...base, kind: 'button', label: text(V1_MAX.label), link: linkOf(hasForm) });
        break;
      case 'columns':
        blocks.push({
          ...base,
          kind: 'columns',
          columns: Array.from({ length: big() ? 3 : 2 }, () => ({ ...(next() < 0.7 ? { heading: text(V1_MAX.heading) } : {}), text: text(V1_MAX.medium, true), ...(next() < 0.5 ? { picture: pictureOf() } : {}) })),
        });
        break;
      case 'features':
        blocks.push({
          ...base,
          kind: 'features',
          ...(next() < 0.5 ? { title: text(V1_MAX.heading) } : {}),
          items: Array.from({ length: big() ? 12 : int(1, 4) }, () => ({ ...(next() < 0.6 ? { icon: pick(V1_ICONS) } : {}), heading: text(V1_MAX.heading), text: text(V1_MAX.short, true) })),
        });
        break;
      case 'quote':
        blocks.push({ ...base, kind: 'quote', text: text(V1_MAX.short, true), who: text(V1_MAX.heading) });
        break;
      case 'questions':
        blocks.push({ ...base, kind: 'questions', title: text(V1_MAX.heading), items: Array.from({ length: big() ? 20 : int(1, 4) }, () => ({ question: text(V1_MAX.question), answer: text(V1_MAX.medium, true) })) });
        break;
      case 'spacer':
        blocks.push({ ...base, kind: 'spacer', size: pick(['s', 'm', 'l'] as const) });
        break;
      default:
        blocks.push({ ...base, kind: 'form', form: `f${String(n)}`, addOn: 'forms' });
    }
  }
  return {
    v: 1,
    title: text(V1_MAX.title),
    description: text(V1_MAX.description),
    ...(profile !== 'landing' && next() < 0.5 ? { language: pick(['en', 'ar-EG', 'zh-Hant-TW']) } : {}),
    ...(next() < 0.5 ? { picture: pictureOf() } : {}),
    blocks,
  };
}
