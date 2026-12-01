// SPDX-License-Identifier: MIT
/**
 * WHAT CHANGED BETWEEN TWO RELEASES OF AN APP'S CONTRACT, AND WHETHER A SKIN
 * WRITTEN FOR THE OLD ONE STILL FITS THE NEW.
 *
 * A minor may only add (a slot, a prop, an optional field, a host, a route, a
 * word, an icon, a value an enum takes). Anything taken away or retyped, a host
 * made required, a prop that stops being optional, is breaking, and needs the
 * major to move. Each app's CI runs `assertAdditive` over its released
 * contracts, so a breaking change can't ship as a minor by accident.
 *
 * Pure.
 */
import { parseVersion } from './version.js';
import type { PropSpec, SkinContract } from './contract.js';

export interface ContractChange {
  kind: 'additive' | 'breaking';
  path: string;
  what: string;
}

function propChanges(prev: PropSpec, next: PropSpec | undefined, path: string, out: ContractChange[]): void {
  if (next === undefined) {
    out.push({ kind: 'breaking', path, what: 'removed' });
    return;
  }
  if (prev.kind !== next.kind) {
    out.push({ kind: 'breaking', path, what: `kind ${prev.kind} became ${next.kind}` });
    return;
  }
  // A prop that may now be empty breaks a skin that drew it without `when`.
  if ((prev.optional ?? false) !== (next.optional ?? false)) out.push({ kind: 'breaking', path, what: next.optional === true ? 'may now be empty' : 'is no longer optional' });
  if (prev.kind === 'object') {
    for (const [name, spec] of Object.entries(prev.props ?? {})) propChanges(spec, next.props?.[name], `${path}.${name}`, out);
    for (const name of Object.keys(next.props ?? {})) if (prev.props?.[name] === undefined) out.push({ kind: 'additive', path: `${path}.${name}`, what: 'added' });
  }
  if (prev.kind === 'list' && prev.of !== undefined) propChanges(prev.of, next.of, `${path}[]`, out);
  if (prev.kind === 'enum') {
    for (const value of prev.values ?? []) if (!(next.values ?? []).includes(value)) out.push({ kind: 'breaking', path, what: `no longer takes "${value}"` });
    for (const value of next.values ?? []) if (!(prev.values ?? []).includes(value)) out.push({ kind: 'additive', path, what: `takes "${value}"` });
  }
}

function listChanges(prev: readonly string[], next: readonly string[], path: string, out: ContractChange[], removing: 'breaking' | 'additive' = 'breaking'): void {
  for (const item of prev) if (!next.includes(item)) out.push({ kind: removing, path, what: `"${item}" removed` });
  for (const item of next) if (!prev.includes(item)) out.push({ kind: removing === 'breaking' ? 'additive' : 'breaking', path, what: `"${item}" added` });
}

/** Every change from `prev` to `next`. */
export function diffContracts(prev: SkinContract, next: SkinContract): ContractChange[] {
  const out: ContractChange[] = [];
  if (prev.app !== next.app) out.push({ kind: 'breaking', path: 'app', what: `"${prev.app}" became "${next.app}"` });
  if (prev.container !== next.container) out.push({ kind: 'breaking', path: 'container', what: 'renamed' });
  listChanges(prev.routes, next.routes, 'routes', out);
  listChanges(prev.icons ?? [], next.icons ?? [], 'icons', out);
  // A family the app now owns that it didn't breaks a skin that declared it; releasing one is additive.
  listChanges(prev.reservedFaces, next.reservedFaces, 'reservedFaces', out, 'additive');
  for (const name of Object.keys(prev.hosts)) if (next.hosts[name] === undefined) out.push({ kind: 'breaking', path: `hosts.${name}`, what: 'removed' });
  for (const name of Object.keys(next.hosts)) if (prev.hosts[name] === undefined) out.push({ kind: 'additive', path: `hosts.${name}`, what: 'added' });
  for (const [id, slot] of Object.entries(prev.slots)) {
    const after = next.slots[id];
    const at = `slots.${id}`;
    if (after === undefined) {
      out.push({ kind: 'breaking', path: at, what: 'removed' });
      continue;
    }
    for (const [name, spec] of Object.entries(slot.props)) propChanges(spec, after.props[name], `${at}.props.${name}`, out);
    for (const name of Object.keys(after.props)) if (slot.props[name] === undefined) out.push({ kind: 'additive', path: `${at}.props.${name}`, what: 'added' });
    listChanges(slot.words ?? [], after.words ?? [], `${at}.words`, out);
    listChanges(slot.hosts ?? [], after.hosts ?? [], `${at}.hosts`, out);
    const groups = (s: typeof slot) => (s.requiredHosts ?? []).map((g) => [...g].sort().join('|'));
    // A required group that is new, or narrower, breaks a skin that placed none of it.
    for (const group of groups(after)) if (!groups(slot).includes(group)) out.push({ kind: 'breaking', path: `${at}.requiredHosts`, what: `requires ${group}` });
    for (const group of groups(slot)) if (!groups(after).includes(group)) out.push({ kind: 'additive', path: `${at}.requiredHosts`, what: `no longer requires ${group}` });
    if ((slot.reusable ?? false) && !(after.reusable ?? false)) out.push({ kind: 'breaking', path: `${at}.reusable`, what: 'no longer reusable' });
  }
  for (const id of Object.keys(next.slots)) if (prev.slots[id] === undefined) out.push({ kind: 'additive', path: `slots.${id}`, what: 'added' });
  // More rules screens draw fewer slots: a skin keeps fitting, so either way is additive for the contract.
  listChanges(prev.rulesSlots, next.rulesSlots, 'rulesSlots', out, 'additive');
  // Showing pages is new room for a skin; taking them away, or moving them, breaks a skin that carries some.
  if (prev.pages === undefined && next.pages !== undefined) out.push({ kind: 'additive', path: 'pages', what: `shows pages at ${next.pages.prefix}` });
  else if (prev.pages !== undefined && next.pages === undefined) out.push({ kind: 'breaking', path: 'pages', what: 'shows no pages' });
  else if (prev.pages !== undefined && next.pages !== undefined && prev.pages.prefix !== next.pages.prefix) out.push({ kind: 'breaking', path: 'pages.prefix', what: `${prev.pages.prefix} became ${next.pages.prefix}` });
  return out;
}

/** Throws when `next` takes something away from `prev` but keeps its major. */
export function assertAdditive(prev: SkinContract, next: SkinContract): ContractChange[] {
  const changes = diffContracts(prev, next);
  const a = parseVersion(prev.contract);
  const b = parseVersion(next.contract);
  if (a === null || b === null) throw new Error('assertAdditive: a contract version is not major.minor');
  const breaking = changes.filter((change) => change.kind === 'breaking');
  if (b.major === a.major) {
    if (b.minor < a.minor) throw new Error(`contract ${next.contract} is older than ${prev.contract}`);
    if (breaking.length > 0) throw new Error(`contract ${prev.contract} → ${next.contract} keeps its major but breaks skins: ${breaking.map((c) => `${c.path} ${c.what}`).join('; ')}`);
    if (b.minor === a.minor && changes.length > 0) throw new Error(`contract ${next.contract} changed without a new minor: ${changes.map((c) => `${c.path} ${c.what}`).join('; ')}`);
  } else if (b.major < a.major) throw new Error(`contract ${next.contract} is older than ${prev.contract}`);
  return changes;
}
