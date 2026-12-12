// SPDX-License-Identifier: MIT
/**
 * AN APP'S SKIN CONTRACT: what a shop's own skin may fill in that app.
 *
 * Each app ships one `skin-contract.json` in its customer build: its slots and
 * the props each one is given, its hosts (its own controls a skin may place
 * but never change), the route ids a skin may link to, its rules screens, the
 * font families it owns, and the colour pairs it draws on its own derived
 * tokens. The kit holds the vocabulary; the app holds this data.
 *
 * `parseContract` checks the contract itself, so a typo in an app's data is a
 * build failure in that app rather than a skin refused for no visible reason.
 *
 * Pure.
 */
import { COLOR_TOKENS, DERIVED_TOKENS, type AppAaPair, type Derivation, familyKey } from './tokens.js';
import { KIT_VERSION, fitProblem, parseVersion } from './version.js';

/** The kit version that added pages. */
export const PAGES_KIT = '1.1';
/**
 * The kit version that added per-theme derived shares, the contract button's
 * pinned corner, hosts in a reusable slot, a page title's heading level and
 * `together` props.
 */
export const KIT_1_2 = '1.2';
/**
 * The kit version that draws pages with the site format: a skin's pages may
 * be site-format pages, and a contract's `pages.format: 2` says the app asks
 * for its served pages in that format.
 */
export const KIT_1_3 = '1.3';

/** What a prop holds, and so where a skin may put it. */
export const PROP_KINDS = ['text', 'figure', 'bool', 'enum', 'image', 'route', 'target', 'anchor', 'icon', 'rich', 'object', 'list'] as const;
export type PropKind = (typeof PROP_KINDS)[number];

export interface PropSpec {
  kind: PropKind;
  /** May be null (or absent): a block reading it should sit under `when`. */
  optional?: boolean;
  /** `object`: its fields. */
  props?: Readonly<Record<string, PropSpec>>;
  /** `list`: what each element is. */
  of?: PropSpec;
  /** `enum`: the values it takes. */
  values?: readonly string[];
  /**
   * Kit 1.2, a `text` prop: it is the page's title, drawn as a heading of this
   * level (a skin drawing it must use a heading block of that level).
   */
  heading?: 1 | 2;
}

export interface SlotSpec {
  props: Readonly<Record<string, PropSpec>>;
  /** The app's own words this slot is given as `t.<key>`, in the shopper's language. */
  words?: readonly string[];
  /** The hosts a skin may place in this slot. */
  hosts?: readonly string[];
  /** Groups of hosts: each group needs one of its hosts in the slot (and visible). */
  requiredHosts?: readonly (readonly string[])[];
  /**
   * Another slot may draw this one for each element of a list (only the product card). From kit 1.2 a reusable
   * slot may place hosts: each is drawn for the element it stands in (the app's host is handed the item).
   */
  reusable?: boolean;
  /**
   * Kit 1.2: groups of prop paths a skin shows together or not at all (`[["price", "priceNote"]]`): a slot that
   * draws one draws every one of its group.
   */
  together?: readonly (readonly string[])[];
}

export interface HostSpec {
  /** The app may draw it as off (a closed surface hides search, basket and nav); an off host satisfies its group. */
  mayBeOff?: boolean;
}

export interface SkinContract {
  app: string;
  contract: string;
  kit: string;
  /**
   * The container name the app puts round its frame; a skin's `@container` may query only it.
   * The app must declare it (`container: <name> / inline-size`) on an element holding the
   * slots, or those rules match nothing, and never on one holding its fixed layers (toasts,
   * sheets): a container is the box such a layer is placed in.
   */
  container: string;
  /** Every family the app's font stacks name, served or system: a skin may not declare one. */
  reservedFaces: readonly string[];
  /** The app's own derived tokens: `[from, over, share]` (kit 1.2: the share may be `{ light, dark }`). */
  derived?: Readonly<Record<string, Derivation>>;
  /** The pairs the app draws on its derived tokens, checked as the kit's are. */
  aaPairs?: readonly AppAaPair[];
  /**
   * Kit 1.2: the contract button's corner, pinned like the app's faces (`--app-contract-radius`): `0px`–`48px` or
   * `999px`. No skin sets it.
   */
  contractRadius?: string;
  /** Literal route ids a skin may link to. Routes with a parameter come as `route` props. */
  routes: readonly string[];
  /** Icon ids the app draws (its own set). */
  icons?: readonly string[];
  hosts: Readonly<Record<string, HostSpec>>;
  slots: Readonly<Record<string, SlotSpec>>;
  /** Views where only `rulesSlots` draw (`rules`), or no slot at all (`bare`). */
  screens: { rules: readonly string[]; bare: readonly string[] };
  rulesSlots: readonly string[];
  /** Elements the scan checks are present and unhidden. */
  guards?: readonly string[];
  /**
   * Kit 1.1: the app shows pages (a Landing page the owner made, a skin's own
   * page) at `<prefix><address>` (Maker Shop `/p/`). Absent: a skin carries no
   * pages for this app.
   */
  pages?: PagesSpec;
  /**
   * The app's built-in looks (looks it draws with its own code), in the order
   * the app offers them. A data skin can start as a copy of one
   * (`adminium skin new <app> --from <id>`). Absent: the app has none to copy.
   */
  looks?: readonly BuiltInLook[];
}

/** One of an app's built-in looks. */
export interface BuiltInLook {
  /** What the app's look setting stores (`data-look` on the page): lower-case words joined by dashes. */
  id: string;
  /** Its name, as the app shows it. */
  name: string;
  /** Who made it. */
  author: string;
}

/** A built-in look's id. */
export const LOOK_ID_RE = /^[a-z][a-z0-9-]*$/;

/** Where an app shows pages. */
export interface PagesSpec {
  /** The path before a page's address, from the app's mount: `/p/`. */
  prefix: string;
  /**
   * Kit 1.3: the app reads its served pages in the site format (it asks
   * `_pages/` for `?v=2`), so the engine draws the page's `<head>` from that
   * format too. Absent: version 1.
   */
  format?: 2;
}

/** A page prefix: one lower-case word between slashes. */
export const PAGE_PREFIX_RE = /^\/[a-z][a-z0-9-]{0,15}\/$/;

/** A slot id: dotted lower-case words. */
export const SLOT_ID_RE = /^[a-z]+(\.[a-z]+)*$/;
/** A host, word, prop or route id. */
export const NAME_RE = /^[a-z][a-zA-Z0-9]{0,31}$/;
export const ROUTE_RE = /^[a-z][a-z0-9-]{0,31}$/;
export const APP_KEY_RE = /^[a-z][a-z0-9-]{0,47}$/;

export interface ContractProblem {
  path: string;
  message: string;
}

function isRecord(value: unknown): value is Record<string, unknown> {
  return typeof value === 'object' && value !== null && !Array.isArray(value);
}

function stringList(value: unknown, re: RegExp): string[] | null {
  if (!Array.isArray(value) || value.some((v) => typeof v !== 'string' || !re.test(v))) return null;
  return [...new Set(value as string[])].length === value.length ? (value as string[]) : null;
}

function propProblems(spec: unknown, path: string, out: ContractProblem[], depth = 0, kit12 = false): void {
  if (depth > 8) {
    out.push({ path, message: 'props nest too deep' });
    return;
  }
  if (!isRecord(spec)) {
    out.push({ path, message: 'must be a prop spec' });
    return;
  }
  for (const key of Object.keys(spec)) if (!['kind', 'optional', 'props', 'of', 'values', 'heading'].includes(key)) out.push({ path, message: `unknown field "${key}"` });
  if (spec['heading'] !== undefined) {
    if (!kit12) out.push({ path, message: `heading needs kit ${KIT_1_2}` });
    else if (spec['kind'] !== 'text' || (spec['heading'] !== 1 && spec['heading'] !== 2)) out.push({ path, message: 'heading is 1 or 2, on a text prop' });
  }
  const kind = spec['kind'];
  if (!(PROP_KINDS as readonly string[]).includes(kind as string)) {
    out.push({ path, message: `kind must be one of ${PROP_KINDS.join(', ')}` });
    return;
  }
  if (spec['optional'] !== undefined && typeof spec['optional'] !== 'boolean') out.push({ path, message: 'optional must be true or false' });
  if (kind === 'object') {
    if (!isRecord(spec['props'])) out.push({ path, message: 'an object needs props' });
    else for (const [name, inner] of Object.entries(spec['props'])) {
      if (!NAME_RE.test(name)) out.push({ path: `${path}.${name}`, message: 'is not a prop name' });
      propProblems(inner, `${path}.${name}`, out, depth + 1, kit12);
    }
  } else if (spec['props'] !== undefined) out.push({ path, message: 'only an object has props' });
  if (kind === 'list') propProblems(spec['of'], `${path}[]`, out, depth + 1, kit12);
  else if (spec['of'] !== undefined) out.push({ path, message: 'only a list has of' });
  if (kind === 'enum') {
    if (stringList(spec['values'], ROUTE_RE) === null || (spec['values'] as unknown[]).length === 0) out.push({ path, message: 'an enum needs distinct lower-case values' });
  } else if (spec['values'] !== undefined) out.push({ path, message: 'only an enum has values' });
}

/** A contract, checked; throws with every problem when it is wrong. */
export function parseContract(input: unknown): SkinContract {
  const problems = contractProblems(input);
  if (problems.length > 0) throw new Error(`skin contract: ${problems.map((p) => `${p.path}: ${p.message}`).join('; ')}`);
  return input as SkinContract;
}

/** Every problem with a contract's data; empty when it is right. */
export function contractProblems(input: unknown): ContractProblem[] {
  const out: ContractProblem[] = [];
  if (!isRecord(input)) return [{ path: '', message: 'must be an object' }];
  const allowed = ['app', 'contract', 'kit', 'container', 'reservedFaces', 'derived', 'aaPairs', 'contractRadius', 'routes', 'icons', 'hosts', 'slots', 'screens', 'rulesSlots', 'guards', 'pages', 'looks', '$comment'];
  for (const key of Object.keys(input)) if (!allowed.includes(key)) out.push({ path: key, message: 'unknown field' });
  if (typeof input['app'] !== 'string' || !APP_KEY_RE.test(input['app'])) out.push({ path: 'app', message: 'must be an app key' });
  if (parseVersion(input['contract']) === null) out.push({ path: 'contract', message: 'must be major.minor' });
  const kitProblem = fitProblem('the kit', KIT_VERSION, String(input['kit']));
  if (kitProblem !== null) out.push({ path: 'kit', message: kitProblem });
  const kit12 = kitProblem === null && fitProblem('', String(input['kit']), KIT_1_2) === null;
  if (input['contractRadius'] !== undefined) {
    if (!kit12) out.push({ path: 'contractRadius', message: `contractRadius needs kit ${KIT_1_2}` });
    else if (typeof input['contractRadius'] !== 'string' || !(input['contractRadius'] === '999px' || (/^(0|[1-9]\d?)px$/.test(input['contractRadius']) && Number.parseInt(input['contractRadius'], 10) <= 48))) out.push({ path: 'contractRadius', message: 'must be 0px to 48px, or 999px' });
  }
  if (typeof input['container'] !== 'string' || !/^[a-z][a-z0-9-]{0,31}$/.test(input['container'])) out.push({ path: 'container', message: 'must be a container name' });
  if (!Array.isArray(input['reservedFaces']) || input['reservedFaces'].some((f) => typeof f !== 'string' || f.trim() === '')) out.push({ path: 'reservedFaces', message: 'must list font families' });
  if (input['derived'] !== undefined) {
    if (!isRecord(input['derived'])) out.push({ path: 'derived', message: 'must map tokens to [from, over, share]' });
    else
      for (const [name, d] of Object.entries(input['derived'])) {
        const share = (n: unknown) => typeof n === 'number' && n >= 0 && n <= 100;
        const perTheme = Array.isArray(d) && isRecord(d[2]) && Object.keys(d[2]).sort().join() === 'dark,light' && share(d[2]['light']) && share(d[2]['dark']);
        const ok = /^--[a-z][a-z0-9-]{0,31}$/.test(name) && Array.isArray(d) && d.length === 3 && typeof d[0] === 'string' && typeof d[1] === 'string' && (share(d[2]) || perTheme);
        if (!ok) out.push({ path: `derived.${name}`, message: 'must be [from token, over token, share 0–100] (or, from kit 1.2, a share { light, dark })' });
        else if (perTheme && !kit12) out.push({ path: `derived.${name}`, message: `a share per theme needs kit ${KIT_1_2}` });
        if ((COLOR_TOKENS as readonly string[]).includes(name) || (DERIVED_TOKENS as readonly string[]).includes(name)) out.push({ path: `derived.${name}`, message: 'is a kit token' });
      }
  }
  if (input['aaPairs'] !== undefined && (!Array.isArray(input['aaPairs']) || input['aaPairs'].some((p) => !isRecord(p) || typeof p['fg'] !== 'string' || typeof p['on'] !== 'string' || typeof p['need'] !== 'number'))) {
    out.push({ path: 'aaPairs', message: 'must list { fg, on, need }' });
  }
  const routes = stringList(input['routes'], ROUTE_RE);
  if (routes === null) out.push({ path: 'routes', message: 'must list distinct route ids' });
  if (input['icons'] !== undefined && stringList(input['icons'], ROUTE_RE) === null) out.push({ path: 'icons', message: 'must list distinct icon ids' });
  const hosts = isRecord(input['hosts']) ? input['hosts'] : null;
  if (hosts === null) out.push({ path: 'hosts', message: 'must map host ids to their spec' });
  else
    for (const [name, spec] of Object.entries(hosts)) {
      if (!NAME_RE.test(name)) out.push({ path: `hosts.${name}`, message: 'is not a host id' });
      if (!isRecord(spec) || Object.keys(spec).some((k) => k !== 'mayBeOff') || (spec['mayBeOff'] !== undefined && typeof spec['mayBeOff'] !== 'boolean')) out.push({ path: `hosts.${name}`, message: 'may only say mayBeOff' });
    }
  const slots = isRecord(input['slots']) ? input['slots'] : null;
  if (slots === null || Object.keys(slots).length === 0) out.push({ path: 'slots', message: 'must name at least one slot' });
  else
    for (const [id, raw] of Object.entries(slots)) {
      const at = `slots.${id}`;
      if (!SLOT_ID_RE.test(id)) out.push({ path: at, message: 'a slot id is dotted lower-case words' });
      if (!isRecord(raw)) {
        out.push({ path: at, message: 'must be a slot spec' });
        continue;
      }
      for (const key of Object.keys(raw)) if (!['props', 'words', 'hosts', 'requiredHosts', 'reusable', 'together'].includes(key)) out.push({ path: `${at}.${key}`, message: 'unknown field' });
      if (!isRecord(raw['props'])) out.push({ path: `${at}.props`, message: 'must map prop names to specs' });
      else
        for (const [name, spec] of Object.entries(raw['props'])) {
          if (!NAME_RE.test(name) || name === 't' || name === 'w') out.push({ path: `${at}.props.${name}`, message: 'is not a prop name (t and w are taken)' });
          propProblems(spec, `${at}.props.${name}`, out, 0, kit12);
        }
      if (raw['words'] !== undefined && stringList(raw['words'], NAME_RE) === null) out.push({ path: `${at}.words`, message: 'must list distinct word keys' });
      const slotHosts = raw['hosts'] === undefined ? [] : stringList(raw['hosts'], NAME_RE);
      if (slotHosts === null) out.push({ path: `${at}.hosts`, message: 'must list distinct host ids' });
      else if (hosts !== null) for (const h of slotHosts) if (!(h in hosts)) out.push({ path: `${at}.hosts`, message: `"${h}" is not in hosts` });
      if (raw['requiredHosts'] !== undefined) {
        const groups = raw['requiredHosts'];
        if (!Array.isArray(groups) || groups.some((g) => stringList(g, NAME_RE) === null || (g as unknown[]).length === 0 || (g as string[]).some((h) => !(slotHosts ?? []).includes(h)))) {
          out.push({ path: `${at}.requiredHosts`, message: "must be groups of this slot's hosts" });
        }
      }
      if (raw['reusable'] !== undefined) {
        const item = isRecord(raw['props']) ? raw['props']['item'] : undefined;
        if (raw['reusable'] !== true || !isRecord(item) || item['kind'] !== 'object' || Object.keys(raw['props'] as object).length !== 1) {
          out.push({ path: `${at}.reusable`, message: 'a reusable slot has exactly one prop, item, an object' });
        }
        if ((slotHosts ?? []).length > 0 && !kit12) out.push({ path: `${at}.reusable`, message: `a reusable slot places a host only from kit ${KIT_1_2}` });
      }
      if (raw['together'] !== undefined) {
        const groups = raw['together'];
        const props = isRecord(raw['props']) ? (raw['props'] as Record<string, PropSpec>) : {};
        if (!kit12) out.push({ path: `${at}.together`, message: `together needs kit ${KIT_1_2}` });
        else if (!Array.isArray(groups) || groups.some((g) => !Array.isArray(g) || g.length < 2 || new Set(g).size !== g.length || g.some((p) => typeof p !== 'string' || propAt(props, p.split('.')) === null))) {
          out.push({ path: `${at}.together`, message: 'must be groups of two or more of this slot\'s prop paths' });
        }
      }
    }
  const screens = isRecord(input['screens']) ? input['screens'] : null;
  if (screens === null || stringList(screens['rules'], ROUTE_RE) === null || stringList(screens['bare'], ROUTE_RE) === null || Object.keys(screens).some((k) => k !== 'rules' && k !== 'bare')) {
    out.push({ path: 'screens', message: 'must be { rules: [views], bare: [views] }' });
  }
  const rulesSlots = stringList(input['rulesSlots'], SLOT_ID_RE);
  if (rulesSlots === null) out.push({ path: 'rulesSlots', message: 'must list slot ids' });
  else if (slots !== null) for (const s of rulesSlots) if (!(s in slots)) out.push({ path: 'rulesSlots', message: `"${s}" is not a slot` });
  if (input['guards'] !== undefined && (!Array.isArray(input['guards']) || input['guards'].some((g) => typeof g !== 'string'))) out.push({ path: 'guards', message: 'must list selectors' });
  if (input['pages'] !== undefined) {
    const pages = input['pages'];
    if (!isRecord(pages) || Object.keys(pages).some((k) => k !== 'prefix' && k !== 'format') || typeof pages['prefix'] !== 'string' || !PAGE_PREFIX_RE.test(pages['prefix'])) out.push({ path: 'pages', message: 'must be { prefix: "/p/", format?: 2 }' });
    else if (pages['format'] !== undefined && pages['format'] !== 2) out.push({ path: 'pages.format', message: 'is 2 (the site format), or absent' });
    else if (pages['format'] === 2 && kitProblem === null && fitProblem('pages.format', String(input['kit']), KIT_1_3) !== null) out.push({ path: 'pages.format', message: `the site format needs kit ${KIT_1_3}: the contract says kit ${String(input['kit'])}` });
    if (kitProblem === null && fitProblem('pages', String(input['kit']), PAGES_KIT) !== null) out.push({ path: 'pages', message: `pages need kit ${PAGES_KIT}: the contract says kit ${String(input['kit'])}` });
  }
  if (input['looks'] !== undefined) lookProblems(input['looks'], out);
  return out;
}

function lookProblems(looks: unknown, out: ContractProblem[]): void {
  if (!Array.isArray(looks)) {
    out.push({ path: 'looks', message: 'must list { id, name, author }' });
    return;
  }
  const seen = new Set<string>();
  looks.forEach((look: unknown, i) => {
    const at = `looks[${i}]`;
    if (!isRecord(look)) {
      out.push({ path: at, message: 'must be { id, name, author }' });
      return;
    }
    for (const key of Object.keys(look)) if (!['id', 'name', 'author'].includes(key)) out.push({ path: `${at}.${key}`, message: 'unknown field' });
    const id = look['id'];
    if (typeof id !== 'string' || !LOOK_ID_RE.test(id)) out.push({ path: `${at}.id`, message: 'must be lower-case words joined by dashes' });
    else if (seen.has(id)) out.push({ path: `${at}.id`, message: `"${id}" is listed twice` });
    else seen.add(id);
    for (const field of ['name', 'author'] as const) {
      if (typeof look[field] !== 'string' || (look[field] as string).trim() === '') out.push({ path: `${at}.${field}`, message: 'must be a non-empty string' });
    }
  });
}

/** The spec a dotted prop path names in a slot's props, or null. */
export function propAt(props: Readonly<Record<string, PropSpec>>, path: readonly string[]): PropSpec | null {
  let spec: PropSpec | undefined = props[path[0] ?? ''];
  for (const seg of path.slice(1)) spec = spec?.kind === 'object' ? spec.props?.[seg] : undefined;
  return spec ?? null;
}

/** The reserved families, as compared. */
export function reservedFamilies(contract: Pick<SkinContract, 'reservedFaces'>): Set<string> {
  return new Set(contract.reservedFaces.map(familyKey));
}

/** Whether two prop specs describe the same value (a reused slot's `item` and the list that feeds it). */
/**
 * Where two prop specs part, in words, or null when they are the same
 * ({@link sameSpec}): the first field one has and the other lacks, or the
 * first field drawn as another kind. `a` is the slot's item, `b` what a list
 * hands it, so a problem can say which field to add where.
 */
export function specDifference(a: PropSpec | undefined, b: PropSpec | undefined, at = ''): string | null {
  const here = at === '' ? 'the item' : `\`${at}\``;
  if (a === undefined || b === undefined) return a === b ? null : a === undefined ? `the list's elements have ${here}, the slot's item does not` : `the slot's item has ${here}, the list's elements do not`;
  if (a.kind !== b.kind) return `${here} is a ${a.kind} in the slot's item and a ${b.kind} in the list's elements`;
  if ((a.optional ?? false) !== (b.optional ?? false)) return `${here} is optional in ${a.optional === true ? "the slot's item" : "the list's elements"} only`;
  if (a.kind === 'enum') return JSON.stringify(a.values ?? []) === JSON.stringify(b.values ?? []) ? null : `${here} takes other values in the slot's item than in the list's elements`;
  if (a.kind === 'list') return specDifference(a.of, b.of, at === '' ? '[]' : `${at}[]`);
  if (a.kind === 'object') {
    const keys = [...new Set([...Object.keys(a.props ?? {}), ...Object.keys(b.props ?? {})])].sort();
    for (const key of keys) {
      const found = specDifference(a.props?.[key], b.props?.[key], at === '' ? key : `${at}.${key}`);
      if (found !== null) return found;
    }
  }
  return null;
}

export function sameSpec(a: PropSpec | undefined, b: PropSpec | undefined): boolean {
  if (a === undefined || b === undefined) return a === b;
  if (a.kind !== b.kind || (a.optional ?? false) !== (b.optional ?? false)) return false;
  if (a.kind === 'enum') return JSON.stringify(a.values ?? []) === JSON.stringify(b.values ?? []);
  if (a.kind === 'list') return sameSpec(a.of, b.of);
  if (a.kind === 'object') {
    const ka = Object.keys(a.props ?? {}).sort();
    const kb = Object.keys(b.props ?? {}).sort();
    return ka.length === kb.length && ka.every((k, i) => k === kb[i] && sameSpec(a.props?.[k], b.props?.[k]));
  }
  return true;
}
