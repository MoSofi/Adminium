// SPDX-License-Identifier: AGPL-3.0-only
/**
 * THE SKINS A SKIN SESSION CAN START FROM (plan 86 S2), and copying one.
 *
 *  - a blank (`startSkin`, the app's default as ground);
 *  - a copy of a skin on this server: its files, its author kept in
 *    `AUTHORS.txt` ("Based on …"), no manifest (the copy is a new package);
 *  - a new version of the shop's own skin (`local-` publisher): its files and
 *    its manifest, so packing it again keeps its key and only moves its version.
 *
 * A catalog skin's new version goes through the site's "New version of"
 * (F-8), not here; a built-in skin's copy needs the app's look read from a
 * rendered page (K2) and comes with it.
 */
import { skinBlockOf } from '../../skins/state.js';

/** A skin package installed on this server, for one app. */
export interface InstalledSkin {
  key: string;
  version: string;
  name: string;
  /** Who published it: a person's or shop's name, never a link. */
  author: string;
  /** The shop's own (`local` publisher): a new version of it keeps its key. */
  own: boolean;
  /** The contract it was made against. */
  contract: string;
}

/** A skin package's files, as a copy takes them. */
export interface SkinPackageFiles {
  document: unknown;
  /** `skin.json` and every asset, by path. */
  files: Map<string, Uint8Array>;
}

export interface SkinSources {
  installed(app: string): Promise<InstalledSkin[]>;
  read(key: string, version: string): Promise<SkinPackageFiles | null>;
}

export interface SkinSourcesDeps {
  /** Every add-on installed here, with its document. */
  addOns(): Promise<{ row: { key: string; version: string; status: string }; document: unknown }[]>;
  /** One file of a stored package, verified against its pinned hash. */
  readFile(key: string, version: string, path: string): Promise<Buffer>;
}

const textOf = (value: unknown, max: number): string => (typeof value === 'string' ? value.replace(/\s+/g, ' ').trim().slice(0, max) : '');

export function createSkinSources(deps: SkinSourcesDeps): SkinSources {
  return {
    async installed(app) {
      const seen = new Set<string>();
      const out: InstalledSkin[] = [];
      for (const one of await deps.addOns()) {
        if (one.row.status !== 'installed') continue;
        const block = skinBlockOf(one.document);
        if (block === null || block.of.app !== app) continue;
        const id = `${one.row.key}@${one.row.version}`;
        if (seen.has(id)) continue;
        seen.add(id);
        const doc = one.document as { name?: unknown; publisher?: { id?: unknown; name?: unknown } };
        out.push({
          key: one.row.key,
          version: one.row.version,
          name: textOf(doc.name, 60) || one.row.key,
          author: textOf(doc.publisher?.name, 80) || 'Unknown',
          own: doc.publisher?.id === 'local',
          contract: block.of.contract,
        });
      }
      return out.sort((a, b) => a.name.localeCompare(b.name) || a.version.localeCompare(b.version));
    },
    async read(key, version) {
      let document: unknown;
      try {
        document = JSON.parse((await deps.readFile(key, version, 'manifest.json')).toString('utf8')) as unknown;
      } catch {
        return null;
      }
      const block = skinBlockOf(document);
      if (block === null) return null;
      const files = new Map<string, Uint8Array>();
      for (const path of [block.data, ...(block.assets ?? [])]) {
        if (files.has(path)) continue;
        files.set(path, await deps.readFile(key, version, path));
      }
      return { document, files };
    },
  };
}
