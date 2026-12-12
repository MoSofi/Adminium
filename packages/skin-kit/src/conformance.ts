// SPDX-License-Identifier: MIT
/**
 * AN APP HELD TO ITS OWN CONTRACT, and a drawn page held to what no skin
 * reaches. Run in each app's tests (`@adminiumjs/skin-kit/testing`):
 *
 *  - `contractConformance(contract, app)`: the contract says what the app's
 *    own code does (slots, hosts, routes, words, icons), and every view of
 *    its router is in exactly one of rules, bare and free.
 *  - `rulesScreenProblems(root)`: a rules screen's main content carries no
 *    slot.
 *  - `contractButtonProblems(root)`: each contract button is outside every
 *    slot, carries the kit's class and mark and no skin class, and never the
 *    amount.
 *  - `inlineTokenProblems(root)`: no element declares a kit token in its
 *    `style` attribute: a token's value lives in a stylesheet rule only, so an
 *    inline value can't split a palette or hand a locked part another face.
 *
 * Pure over the DOM it is handed.
 */
import { contractProblems, type SkinContract } from './contract.js';
import { CONTRACT_BUTTON, CONTRACT_TOKENS, contractLabelProblem, LOCKED_FACE_TOKENS } from './locks.js';
import { screenListProblems } from './screens.js';
import { APP_TOKENS, DERIVED_TOKENS, SKIN_TOKENS } from './tokens.js';

/** What an app's own code draws, to hold its contract to. Each field left out is not checked. */
export interface AppSurface {
  /** Slot ids the app draws. */
  slots?: readonly string[];
  /** Host ids the app draws. */
  hosts?: readonly string[];
  /** Hosts per slot. */
  slotHosts?: Readonly<Record<string, readonly string[]>>;
  /** Slots that draw on rules screens. */
  rulesSlots?: readonly string[];
  /** The fixed route ids a slot may link to. */
  routes?: readonly string[];
  /** Icons the app can hand a slot: each must be in the contract. */
  icons?: readonly string[];
  /** Each slot's own word keys. */
  words?: Readonly<Record<string, readonly string[]>>;
  /** Every view of the app's router, as the contract names screens, and those the app lets a skin dress. */
  views?: readonly string[];
  free?: readonly string[];
}

const sameSet = (a: readonly string[], b: readonly string[]): boolean => {
  const x = [...new Set(a)].sort();
  const y = [...new Set(b)].sort();
  return x.length === y.length && x.every((v, i) => v === y[i]);
};

/** Every way an app's contract and its own code disagree; empty when they agree. */
export function contractConformance(contract: SkinContract, app: AppSurface): string[] {
  const out = contractProblems(contract).map((p) => `contract ${p.path}: ${p.message}`);
  if (out.length > 0) return out;
  const list = (xs: readonly string[]) => xs.join(', ');
  if (app.slots !== undefined && !sameSet(Object.keys(contract.slots), app.slots)) out.push(`slots: the contract lists ${list(Object.keys(contract.slots))}; the app draws ${list(app.slots)}`);
  if (app.hosts !== undefined && !sameSet(Object.keys(contract.hosts), app.hosts)) out.push(`hosts: the contract lists ${list(Object.keys(contract.hosts))}; the app draws ${list(app.hosts)}`);
  if (app.slotHosts !== undefined)
    for (const id of Object.keys(contract.slots)) if (!sameSet(contract.slots[id]?.hosts ?? [], app.slotHosts[id] ?? [])) out.push(`slots.${id}.hosts: the contract lists ${list(contract.slots[id]?.hosts ?? [])}; the app places ${list(app.slotHosts[id] ?? [])}`);
  if (app.rulesSlots !== undefined && !sameSet(contract.rulesSlots, app.rulesSlots)) out.push(`rulesSlots: the contract lists ${list(contract.rulesSlots)}; the app draws ${list(app.rulesSlots)}`);
  if (app.routes !== undefined && !sameSet(contract.routes, app.routes)) out.push(`routes: the contract lists ${list(contract.routes)}; the app has ${list(app.routes)}`);
  if (app.icons !== undefined) for (const icon of app.icons) if (!(contract.icons ?? []).includes(icon)) out.push(`icons: "${icon}" is drawn by the app but not in the contract`);
  if (app.words !== undefined)
    for (const id of Object.keys(contract.slots)) if (!sameSet(contract.slots[id]?.words ?? [], app.words[id] ?? [])) out.push(`slots.${id}.words: the contract lists ${list(contract.slots[id]?.words ?? [])}; the app gives ${list(app.words[id] ?? [])}`);
  if (app.views !== undefined) out.push(...screenListProblems(contract, app.views, app.free ?? []).map((p) => `screens: ${p}`));
  return out;
}

/** On every rules screen drawn under `root` (`[data-kit-rules-main]`), each slot mark found inside its main content. */
export function rulesScreenProblems(root: ParentNode): string[] {
  const out: string[] = [];
  for (const main of Array.from(root.querySelectorAll('[data-kit-rules-main]'))) {
    for (const slot of Array.from(main.querySelectorAll('[data-slot], [data-kit-slot]'))) out.push(`a rules screen carries the slot "${slot.getAttribute('data-slot') ?? slot.getAttribute('data-kit-slot') ?? ''}"`);
  }
  return out;
}

/** The words a button says: its text, without a decorative part hidden from screen readers (its icon). */
function spokenWords(button: Element): string {
  const copy = button.cloneNode(true) as Element;
  for (const hidden of Array.from(copy.querySelectorAll('[aria-hidden="true"]'))) hidden.remove();
  return (copy.textContent ?? '').trim();
}

/** Each contract button under `root` that sits inside a slot, carries a skin class, or carries the amount. */
export function contractButtonProblems(root: ParentNode): string[] {
  const out: string[] = [];
  for (const button of Array.from(root.querySelectorAll(`[${CONTRACT_BUTTON.attribute}], .${CONTRACT_BUTTON.className}`))) {
    const words = spokenWords(button);
    if (!button.classList.contains(CONTRACT_BUTTON.className) || !button.hasAttribute(CONTRACT_BUTTON.attribute)) out.push(`"${words}": a contract button carries both the class and the mark`);
    if (button.closest('[data-kit-slot], [data-slot]') !== null) out.push(`"${words}": a contract button is drawn inside a slot`);
    if (Array.from(button.classList).some((c) => c.startsWith('sk-'))) out.push(`"${words}": a contract button carries a skin class`);
    const label = contractLabelProblem(words);
    if (label !== null) out.push(`"${words}": a contract button ${label}`);
  }
  return out;
}

const KIT_TOKEN_NAMES: ReadonlySet<string> = new Set([...SKIN_TOKENS, ...DERIVED_TOKENS, ...APP_TOKENS, ...Object.values(LOCKED_FACE_TOKENS), ...Object.values(CONTRACT_TOKENS).map(([name]) => name)]);

/**
 * Each element under `root` whose `style` attribute declares a kit token: a
 * token's value lives in a stylesheet rule only, so an inline value can't
 * split a palette or hand a locked part another face.
 */
export function inlineTokenProblems(root: ParentNode): string[] {
  const out: string[] = [];
  for (const el of Array.from(root.querySelectorAll('[style]'))) {
    const style = el.getAttribute('style') ?? '';
    for (const m of style.matchAll(/(--[a-zA-Z0-9-]+)\s*:/g)) if (KIT_TOKEN_NAMES.has(m[1] ?? '')) out.push(`<${el.tagName.toLowerCase()}> declares ${m[1] ?? ''} inline`);
  }
  return out;
}
