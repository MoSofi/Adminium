// SPDX-License-Identifier: MIT
/**
 * THE STYLE PANEL'S MODEL: what a node shows on the frame being edited, and
 * the operations that change it. Pure.
 *
 * Desktop's values are the node's `style`; Tablet's and Phone's override them
 * key by key (`styleOn`). A value set on Tablet or Phone that equals what the
 * frame would show anyway is no override: the frame's own key is taken off
 * instead, so "Differs from Desktop" means exactly that.
 */
import {
  childrenOf,
  isSiteAddress,
  ADDRESSES_RESERVED,
  SITE_TEXT_MAX,
  styleOn,
  type SiteColorToken,
  type SiteDocument,
  type SiteFrame,
  type SiteLink,
  type SiteLinkKind,
  type SiteNode,
  type SiteOp,
  type SiteStyle,
  type SiteStyleKey,
  type SiteTheme,
} from '@adminium/site';

export const FRAME_KEY: Readonly<Record<SiteFrame, 'style' | 'tablet' | 'phone'>> = { desktop: 'style', tablet: 'tablet', phone: 'phone' };

/** What a frame shows for a key it doesn't set: nothing for Desktop, Desktop's for Tablet, Tablet's (over Desktop's) for Phone, whose header is never at a side by itself. */
export function inheritedValue<K extends SiteStyleKey>(node: SiteNode, frame: SiteFrame, key: K): SiteStyle[K] | undefined {
  if (frame === 'desktop') return undefined;
  return styleOn({ style: node.style ?? {}, tablet: (frame === 'phone' ? node.tablet : undefined) ?? {} }, frame)[key];
}

/** What a key is on a frame. */
export function valueOn<K extends SiteStyleKey>(node: SiteNode, frame: SiteFrame, key: K): SiteStyle[K] | undefined {
  return styleOn(node, frame)[key];
}

/** Whether a frame sets a key of its own (Tablet or Phone only). */
export function overridden(node: SiteNode, frame: SiteFrame, key: SiteStyleKey): boolean {
  return frame !== 'desktop' && node[FRAME_KEY[frame]]?.[key] !== undefined;
}

function frameStyleOp(node: SiteNode, frame: SiteFrame, next: SiteStyle): SiteOp {
  const key = FRAME_KEY[frame];
  return Object.keys(next).length === 0 ? { op: 'set', target: { node: node.id }, key } : { op: 'set', target: { node: node.id }, key, value: next };
}

/** Sets one key on one frame (`undefined` takes it off): an override only where it differs. */
export function styleKeyOps<K extends SiteStyleKey>(node: SiteNode, frame: SiteFrame, key: K, value: SiteStyle[K] | undefined): SiteOp[] {
  const own: SiteStyle = { ...node[FRAME_KEY[frame]] };
  if (value === undefined || (frame !== 'desktop' && value === inheritedValue(node, frame, key))) delete own[key];
  else own[key] = value as SiteStyle[K];
  return [frameStyleOp(node, frame, own)];
}

/** "Reset to Desktop": the frame's own values for these keys are taken off. */
export function resetOps(node: SiteNode, frame: SiteFrame, keys: readonly SiteStyleKey[]): SiteOp[] {
  if (frame === 'desktop') return [];
  const own: SiteStyle = { ...node[FRAME_KEY[frame]] };
  for (const key of keys) delete own[key];
  return [frameStyleOp(node, frame, own)];
}

/** Whether a node is shown on a frame (hidden on Desktop hides it on every frame that doesn't say otherwise). */
export function shownOn(node: SiteNode, frame: SiteFrame): boolean {
  return valueOn(node, frame, 'visible') !== false;
}

/** Shows or hides a node on one frame, and only there: the frames above keep what they showed. */
export function shownOps(node: SiteNode, frame: SiteFrame, shown: boolean): SiteOp[] {
  const before = { desktop: shownOn(node, 'desktop'), tablet: shownOn(node, 'tablet'), phone: shownOn(node, 'phone') };
  const out: SiteOp[] = [];
  let now = node;
  const make = (at: SiteFrame, want: boolean) => {
    // Desktop's own key, or the frame's own key only where the frame below shows otherwise.
    const below = at === 'desktop' ? true : inheritedValue(now, at, 'visible') !== false;
    const value = want === below ? undefined : want;
    const op = styleKeyOps(now, at, 'visible', value)[0] as SiteOp & { value?: SiteStyle };
    if (JSON.stringify(op.value ?? {}) === JSON.stringify(now[FRAME_KEY[at]] ?? {})) return;
    out.push(op);
    now = { ...now, [FRAME_KEY[at]]: op.value } as SiteNode;
  };
  make(frame, shown);
  const above: SiteFrame[] = frame === 'desktop' ? ['tablet', 'phone'] : frame === 'tablet' ? ['phone'] : [];
  for (const up of above) if (shownOn(now, up) !== before[up]) make(up, before[up]);
  return out;
}

// ── which sections a node shows ──────────────────────────────────────────────

export type StyleSection = 'size' | 'layout' | 'box' | 'text' | 'position' | 'vis' | 'motion' | 'a11y';

const CONTAINERS = new Set(['section', 'stack', 'grid', 'disclosure', 'form', 'rows', 'groups', 'board']);
const WORDY = new Set(['text', 'button', 'link', 'quote', 'nav']);

export function isContainer(node: SiteNode): boolean {
  return CONTAINERS.has(node.kind);
}

/** The sections of the Style panel for a node, in the panel's order. */
export function sectionsFor(doc: SiteDocument, node: SiteNode): StyleSection[] {
  const out: StyleSection[] = ['size'];
  if (isContainer(node)) out.push('layout', 'box');
  if (WORDY.has(node.kind)) out.push('text');
  // A page's section isn't in a stack: only the site's header has a Position (where it stands, and whether it sticks to the top).
  if (node.kind !== 'section' || doc.header?.id === node.id) out.push('position');
  out.push('vis', 'motion');
  if (node.kind === 'picture') out.push('a11y');
  return out;
}

/** The style keys a section shows, for its "Reset to Desktop". */
export const SECTION_KEYS: Readonly<Record<StyleSection, readonly SiteStyleKey[]>> = {
  size: ['width', 'height', 'content', 'ratio', 'fit', 'focus', 'mirror', 'layer'],
  layout: ['direction', 'columns', 'split', 'gap', 'padding', 'align'],
  box: ['background', 'shade', 'radius', 'shadow', 'border'],
  text: ['textSize', 'color', 'textAlign'],
  position: ['self', 'order', 'place', 'sticky', 'layer'],
  vis: ['visible'],
  motion: ['appear'],
  a11y: [],
};

/** The comp's text styles, by the theme's text sizes. */
export const TEXT_STYLES = [
  ['poster', '7xl'],
  ['banner', '6xl'],
  ['title', '5xl'],
  ['display', '4xl'],
  ['h1', '3xl'],
  ['h2', '2xl'],
  ['body', 'm'],
  ['small', 's'],
] as const;

export const TEXT_COLOURS: readonly SiteColorToken[] = ['fg', 'fg-muted', 'accent'];

/** Whether a node sits inside data (rows, groups, a board or a row): only there may a link go to "a row". */
export function insideData(doc: SiteDocument, id: string): boolean {
  const walk = (node: SiteNode, inData: boolean): boolean | null => {
    if (node.id === id) return inData;
    const now = inData || node.kind === 'rows' || node.kind === 'groups' || node.kind === 'board' || node.kind === 'row';
    for (const kid of childrenOf(node) ?? []) {
      const found = walk(kid, now);
      if (found !== null) return found;
    }
    return null;
  };
  const roots: SiteNode[] = [...(doc.header === undefined ? [] : [doc.header]), ...doc.pages.flatMap((page) => page.sections), ...(doc.footer === undefined ? [] : [doc.footer])];
  for (const root of roots) {
    const found = walk(root, false);
    if (found !== null) return found;
  }
  return false;
}

/** The forms of a site, by id, with the page each is on. */
export function formsOf(doc: SiteDocument): { id: string; name: string | undefined; page: string | null }[] {
  const out: { id: string; name: string | undefined; page: string | null }[] = [];
  const walk = (node: SiteNode, page: string | null) => {
    if (node.kind === 'form') out.push({ id: node.id, name: node.name, page });
    for (const kid of childrenOf(node) ?? []) walk(kid, page);
  };
  for (const page of doc.pages) for (const section of page.sections) walk(section, page.id);
  if (doc.header !== undefined) walk(doc.header, null);
  if (doc.footer !== undefined) walk(doc.footer, null);
  return out;
}

/** The link kinds the picker offers, in its order (route is a skin's only, and never offered here). */
export const LINK_KINDS: readonly Exclude<SiteLinkKind, 'route'>[] = ['page', 'row', 'form', 'url', 'mail', 'tel'];

/** A link as the picker first shows it for a kind: the current one if it is that kind, else the kind's first choice. */
export function linkFor(kind: Exclude<SiteLinkKind, 'route'>, current: SiteLink | undefined, choices: { pages: string[]; forms: string[]; mail: string[]; tel: string[] }): SiteLink | null {
  if (current?.kind === kind) return current;
  switch (kind) {
    case 'page':
    case 'row':
      return choices.pages[0] === undefined ? null : { kind, page: choices.pages[0] };
    case 'form':
      return choices.forms[0] === undefined ? { kind: 'form' } : { kind: 'form', form: choices.forms[0] };
    case 'url':
      return null;
    case 'mail':
    case 'tel':
      return choices[kind][0] === undefined ? null : { kind, setting: choices[kind][0] };
  }
}

// ── the page ─────────────────────────────────────────────────────────────────

export const DESCRIPTION_MAX = SITE_TEXT_MAX.description;

/** Why an address can't be a page's, or null. */
export function addressProblem(doc: SiteDocument, pageId: string, address: string): 'shape' | 'reserved' | 'taken' | null {
  // The server's own addresses first: `isSiteAddress` refuses them too.
  if (ADDRESSES_RESERVED.includes(address.split('/')[0] ?? '')) return 'reserved';
  if (!isSiteAddress(address)) return 'shape';
  if (doc.pages.some((page) => page.id !== pageId && page.address === address)) return 'taken';
  return null;
}

// ── the theme ────────────────────────────────────────────────────────────────

export const HEX_RE = /^#[0-9a-f]{6}$/;

/** A hex as the theme keeps it (`#rrggbb`, lower case), or null. */
export function normalHex(text: string): string | null {
  let hex = text.trim().toLowerCase();
  if (!hex.startsWith('#')) hex = `#${hex}`;
  if (/^#[0-9a-f]{3}$/.test(hex)) hex = `#${hex[1] ?? ''}${hex[1] ?? ''}${hex[2] ?? ''}${hex[2] ?? ''}${hex[3] ?? ''}${hex[3] ?? ''}`;
  return HEX_RE.test(hex) ? hex : null;
}

/** One colour of one scheme. Dark starts as a copy of Light the first time it is edited. */
export function themeColourOps(theme: SiteTheme, scheme: 'light' | 'dark', token: SiteColorToken, hex: string): SiteOp[] {
  const light = { ...theme.colors.light };
  const dark = theme.colors.dark === undefined ? undefined : { ...theme.colors.dark };
  if (scheme === 'light') light[token] = hex;
  const colors = scheme === 'dark' ? { light, dark: { ...(dark ?? theme.colors.light), [token]: hex } } : dark === undefined ? { light } : { light, dark };
  return [{ op: 'set', target: { site: true }, key: 'theme', value: { ...theme, colors } }];
}

/** A theme with one of its values changed. */
export function themeOps(theme: SiteTheme, change: Partial<Pick<SiteTheme, 'radius' | 'shadow' | 'density' | 'scale'>>): SiteOp[] {
  return [{ op: 'set', target: { site: true }, key: 'theme', value: { ...theme, ...change } }];
}

/**
 * The face of headings or of text. An OFL family joins the theme's face list
 * (regular and bold); a face no role uses any more leaves it.
 */
export function themeFaceOps(theme: SiteTheme, role: 'heading' | 'body', family: string, system: readonly string[]): SiteOp[] {
  const fonts = { ...theme.fonts, [role]: family };
  const used = new Set([fonts.heading, fonts.body]);
  const faces = theme.fonts.faces.filter((face) => used.has(face.family));
  if (!system.includes(family) && !faces.some((face) => face.family === family)) faces.push({ family, weights: [400, 700] });
  return [{ op: 'set', target: { site: true }, key: 'theme', value: { ...theme, fonts: { ...fonts, faces } } }];
}
