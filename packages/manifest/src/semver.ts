// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Version ordering and the one range form a manifest writes.
 *
 * Deliberately small: no dependency, and pure so a browser can validate a
 * manifest. A pre-release orders below its release, as semver orders one
 * (`0.4.0-rc.2` < `0.4.0-rc.10` < `0.4.0`), so a floor of `0.4.0-rc.5` holds
 * between candidates: rc.0 to rc.4 do not meet it. A build tail (`+…`) is
 * ignored.
 */

/** A version's release triple and its pre-release identifiers (none for a release). */
function partsOf(v: string): { triple: [number, number, number]; pre: string[] } {
  const [core = '', ...tail] = v.split('+')[0]!.split('-');
  const [a = 0, b = 0, c = 0] = core.split('.').map((n) => Number.parseInt(n, 10));
  const pre = tail.length === 0 ? [] : tail.join('-').split('.');
  return { triple: [Number.isNaN(a) ? 0 : a, Number.isNaN(b) ? 0 : b, Number.isNaN(c) ? 0 : c], pre };
}

/** Two pre-release identifier lists, as semver orders them: numbers by value and below words, words by their characters, a shorter list first. */
function comparePre(a: readonly string[], b: readonly string[]): number {
  if (a.length === 0 || b.length === 0) return (a.length === 0 ? 1 : 0) - (b.length === 0 ? 1 : 0);
  for (let i = 0; i < Math.max(a.length, b.length); i += 1) {
    const x = a[i];
    const y = b[i];
    if (x === undefined) return -1;
    if (y === undefined) return 1;
    const xn = /^\d+$/.test(x);
    const yn = /^\d+$/.test(y);
    if (xn && yn) {
      const d = Number(x) - Number(y);
      if (d !== 0) return d;
    } else if (xn !== yn) return xn ? -1 : 1;
    else if (x !== y) return x < y ? -1 : 1;
  }
  return 0;
}

/** The release triples alone, numerically: <0, 0, >0. */
function compareTriples(a: string, b: string): number {
  const [a1, a2, a3] = partsOf(a).triple;
  const [b1, b2, b3] = partsOf(b).triple;
  return a1 - b1 || a2 - b2 || a3 - b3;
}

/**
 * Semver precedence: the release triple numerically, then a pre-release
 * below its release and candidates by their identifiers (`rc.2` < `rc.10`).
 * A build tail is ignored. Returns <0, 0, >0. Exported for the installer's
 * upgrade rule and every floor.
 */
export function compareSemver(a: string, b: string): number {
  return compareTriples(a, b) || Math.sign(comparePre(partsOf(a).pre, partsOf(b).pre));
}

/**
 * The floor a thing made on a build writes: the build's own version, a
 * candidate's tail kept and a build tail dropped. An app made on `0.4.0-rc.3`
 * floors on `0.4.0-rc.3`, so the server that made it takes it, and so does
 * the release; an earlier candidate does not.
 */
export function floorOf(version: string): string {
  return version.replace(/\+.*$/, '');
}

const VERSION = String.raw`(0|[1-9]\d*)\.(0|[1-9]\d*)\.(0|[1-9]\d*)(?:-[0-9A-Za-z.-]+)?`;
const COMPARATOR = new RegExp(`^(>=|<=|>|<|=|\\^|~)?(${VERSION})$`);

type Comparator = { op: '>=' | '<=' | '>' | '<' | '='; version: string };

/** `^1.2.3` → `>=1.2.3 <2.0.0` (`<0.3.0` below 1.0.0); `~1.2.3` → `>=1.2.3 <1.3.0`. */
function expand(op: string, version: string): Comparator[] {
  const [major = 0, minor = 0] = version.split('-')[0]!.split('.').map(Number);
  if (op === '^') {
    const upper = major > 0 ? `${String(major + 1)}.0.0` : `0.${String(minor + 1)}.0`;
    return [{ op: '>=', version }, { op: '<', version: upper }];
  }
  if (op === '~') return [{ op: '>=', version }, { op: '<', version: `${String(major)}.${String(minor + 1)}.0` }];
  return [{ op: (op === '' ? '=' : op) as Comparator['op'], version }];
}

/**
 * A range as sets of comparators: `||` separates alternatives, spaces join
 * comparators that must all hold. Accepts `>=0.2.0`, `>=0.2.0 <1.0.0`,
 * `^0.2.0`, `~0.2.1`, `0.2.0` and `*`. Null when the text is not one.
 */
export function parseSemverRange(range: string): Comparator[][] | null {
  const alternatives = range.split('||').map((part) => part.trim());
  const sets: Comparator[][] = [];
  for (const alternative of alternatives) {
    if (alternative === '*') {
      sets.push([]);
      continue;
    }
    if (alternative === '') return null;
    const set: Comparator[] = [];
    for (const word of alternative.split(/\s+/)) {
      const match = COMPARATOR.exec(word);
      if (match === null) return null;
      set.push(...expand(match[1] ?? '', match[2]!));
    }
    sets.push(set);
  }
  return sets;
}

/** Whether `version` falls inside `range`; false for a range that does not parse. */
export function satisfiesSemverRange(version: string, range: string): boolean {
  const sets = parseSemverRange(range);
  if (sets === null) return false;
  return sets.some((set) =>
    set.every(({ op, version: bound }) => {
      // An upper bound that is a release keeps out its own candidates: `^0.3.0` (below 0.4.0) never takes 0.4.0-rc.1.
      const order = op === '<' && partsOf(bound).pre.length === 0 ? compareTriples(version, bound) : compareSemver(version, bound);
      switch (op) {
        case '>=':
          return order >= 0;
        case '<=':
          return order <= 0;
        case '>':
          return order > 0;
        case '<':
          return order < 0;
        default:
          return order === 0;
      }
    }),
  );
}
