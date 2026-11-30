// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A SHOP'S OWN PAGES: the live Landing pages an app's customer side may show
 * inside itself (Maker Shop at `/p/<address>`), read as data beside the
 * shop's skin files:
 *
 *   GET <mount>_pages/index.json                   the live pages: address, title, language
 *   GET <mount>_pages/<address>                    one page's document, pictures and links
 *   GET <mount>_pages/<address>/pictures/<file>    one of its pictures
 *
 * `<mount>` is the customer side's own (`/apps/<key>/customer/`, an
 * instance's `/apps/<key>/<slug>/customer/`, or `/` on a host mapped to the
 * shop), and its `surface-config.json` names the folder (`pages: { base,
 * list }`) while a pages add-on serves this install.
 *
 * ─── WHICH PAGES: THIS INSTALL'S ONLY ─────────────────────────────────────
 * A page is answered for a mount only when a landing pages add-on is attached
 * to THAT install of the app, the attachment is switched on, the add-on is
 * installed on the same database as the install and vouched for (the pages
 * door's trust), the privacy notice is set, and its row is live with a
 * published copy the door would draw (`catalog.liveOf`: parsed whole, no
 * assistant's mark, a slug the rule takes). A draft, a page switched off, an
 * address nobody has here, another database's page, an add-on attached
 * elsewhere or switched off here: one same 404, so the answer never says
 * which pages exist. Where two attached add-ons hold one address, the oldest
 * install answers (the catalog's order).
 *
 * ─── WHAT A PAGE IS ANSWERED AS ───────────────────────────────────────────
 * Data, never HTML: the kit's page document (`@adminium/skin-kit` `page.ts`),
 * which is the Landing document without its form. A Form block, and every
 * button to "the form on this page", is left out: a form in the shop would
 * need the forms door's whole stranger path in every app, so a page whose
 * point is its form stays at `/x/pages/<address>`. A link to another page is
 * resolved to that page's address among this install's live pages (null
 * when it is not live); an `https:` link is kept as the vocabulary checked
 * it. Each picture's address is under this folder, never under `/x/pages/`
 * (which answers the first install holding a slug, and only while the
 * outside reaches the server): served exactly as the door serves a live
 * page's picture, the page's own cleaned copy and only one its published
 * document names.
 *
 * A lookup is kept {@link PAGE_CACHE_MS} per install and address and dropped
 * on any write to a pages or forms table (the catalog's `changes()`); the
 * replies are `no-store`, as the surface config is, so a page switched off is
 * gone on the next read. A page read counts one view, as the door's data read
 * does.
 */
import { pageLinks, pagePictures, type LandingBlock, type LandingPage } from '@adminium/add-on-contracts/landing';
import type { MetaDb } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { errorEnvelope } from '../errors.js';
import type { FileStore } from '../files/store.js';
import { privacyNoticeReady } from '../privacy/business.js';
import { matchesTag, pictureHeaders, PICTURE_MAX_BYTES, PICTURE_PIPELINE, readCapped, type PictureMime } from '../public-api/picture.js';
import { directionOf } from '../routes/x-door/head.js';
import type { ViewCounter } from '../views/counter.js';
import { PAGE_CACHE_MS, type LandingAddOn, type LandingCatalog, type LivePage } from './catalog.js';
import { pagePictureOf } from './pictures.js';

/** The folder a customer mount reads its pages from. */
export const SHOP_PAGES_FOLDER = '_pages';
/** The list's file in that folder: no page's address (an address has no dot). */
export const SHOP_PAGES_LIST = 'index.json';
/** The most live pages one add-on lists. */
const LIST_MAX = 200;
/** The most lookups kept at once. */
const CACHE_MAX = 500;
const ADDRESS = /^[a-z0-9](?:[a-z0-9-]{0,78}[a-z0-9])?$/;
const FILE_ID = /^[A-Za-z0-9][A-Za-z0-9_-]{0,63}$/;

/** The install of an app a mount serves, and its database. */
export interface ShopInstall {
  appKey: string;
  installId: string;
  connectionId: string | null;
}

/** A page as the shop is answered it. */
export interface ShopPageDocument {
  address: string;
  title: string;
  description: string;
  language: string;
  dir: 'ltr' | 'rtl';
  picture?: LandingPage['picture'];
  blocks: LandingBlock[];
  /** Each picture the page names, by its file id: its address under this folder. */
  pictures: Record<string, string>;
  /** Each page a link names, by its row key: its address here, or null while it is not live. */
  links: Record<string, string | null>;
}

export interface ShopPagesDeps {
  meta: MetaDb;
  catalog: Pick<LandingCatalog, 'servingAmong' | 'liveOf' | 'livePagesOf' | 'changes'>;
  /** A picture's bytes. */
  storage: Pick<FileStore, 'read'>;
  /** A page read is counted as the door's is; absent, nothing is counted. */
  views?: Pick<ViewCounter, 'count'> | undefined;
  now?: () => number;
}

/** The page as the shop draws it: no Form block, and no button to one. */
export function shopPageOf(page: LandingPage): LandingPage {
  const blocks: LandingBlock[] = [];
  for (const block of page.blocks) {
    if (block.kind === 'form') continue;
    if (block.kind === 'button' && block.link.kind === 'form') continue;
    if (block.kind === 'hero' && block.button?.link.kind === 'form') {
      const { button: _button, ...rest } = block;
      blocks.push(rest);
      continue;
    }
    // Never the assistant's mark: a published copy carries none (the judge refuses one), and the shop is told nothing of it.
    if (block.milo !== undefined) {
      const { milo: _milo, ...rest } = block;
      blocks.push(rest as LandingBlock);
      continue;
    }
    blocks.push(block);
  }
  return { ...page, blocks };
}

interface Found {
  live: LivePage;
  addOn: LandingAddOn;
  /** The page as the shop draws it. */
  page: LandingPage;
  links: Record<string, string | null>;
}

export function createShopPages(deps: ShopPagesDeps) {
  const { meta, catalog } = deps;
  const now = deps.now ?? Date.now;
  const kept = new Map<string, { at: number; generation: number; value: Promise<unknown> }>();

  /** A lookup kept a few seconds per install and what is asked, and dropped on any write to the pages. */
  function keep<T>(id: string, read: () => Promise<T>): Promise<T> {
    const at = now();
    const generation = catalog.changes();
    const hit = kept.get(id);
    if (hit !== undefined && hit.generation === generation && at - hit.at < PAGE_CACHE_MS) return hit.value as Promise<T>;
    if (kept.size >= CACHE_MAX) {
      for (const [one, entry] of kept) if (entry.generation !== generation || at - entry.at >= PAGE_CACHE_MS) kept.delete(one);
      if (kept.size >= CACHE_MAX) kept.clear();
    }
    const value = read();
    kept.set(id, { at, generation, value });
    // A read that failed is not kept.
    value.catch(() => kept.delete(id));
    return value;
  }

  /** The landing pages add-ons this install may show pages of: attached here and on, on its database, vouched; oldest first. */
  async function addOnsOf(install: ShopInstall): Promise<LandingAddOn[]> {
    if (install.connectionId === null || !(await privacyNoticeReady(meta))) return [];
    const attached = await meta.db
      .selectFrom('adminium_manifest_attachments as a')
      .innerJoin('adminium_manifests as m', 'm.id', 'a.manifestId')
      .select('m.id')
      .where('a.attachedTo', '=', install.appKey)
      .where('a.hostInstall', '=', install.installId)
      .where('a.disabledAt', 'is', null)
      .where('m.kind', '=', 'add-on')
      .where('m.status', '=', 'installed')
      .where('m.connectionId', '=', install.connectionId)
      .execute();
    const serving = await catalog.servingAmong(attached.map((row) => row.id));
    // The catalog reads the install's database again: a row moved since is never another database's.
    return serving.filter((addOn) => addOn.connectionId === install.connectionId);
  }

  const idOf = (install: ShopInstall, what: string) => JSON.stringify([install.appKey, install.installId, install.connectionId, what]);

  /** The page at an address for this install, with its links resolved here; null when it has none to show. */
  function find(install: ShopInstall, address: string): Promise<Found | null> {
    if (!ADDRESS.test(address)) return Promise.resolve(null);
    return keep(idOf(install, `page:${address}`), async () => {
      for (const addOn of await addOnsOf(install)) {
        const live = await catalog.liveOf(addOn, address);
        if (live === null) continue;
        const page = shopPageOf(live.page);
        const keys = [...new Set(pageLinks(page).flatMap(({ link }) => (link.kind === 'page' ? [link.key] : [])))];
        const linked = new Map<string, string>();
        if (keys.length > 0) for (const one of await catalog.livePagesOf(addOn, keys)) if (!linked.has(one.key)) linked.set(one.key, one.slug);
        return { live, addOn, page, links: Object.fromEntries(keys.map((key) => [key, linked.get(key) ?? null])) };
      }
      return null;
    });
  }

  /** Whether a pages add-on serves this install now: the config's `pages` entry is there only then. */
  function serving(install: ShopInstall): Promise<boolean> {
    return keep(idOf(install, 'serving'), async () => (await addOnsOf(install)).length > 0);
  }

  /** The live pages this install shows, by address (the first install holding one answers for it). */
  function list(install: ShopInstall): Promise<{ address: string; title: string; language: string }[]> {
    return keep(idOf(install, 'list'), async () => {
      const out = new Map<string, { address: string; title: string; language: string }>();
      for (const addOn of await addOnsOf(install)) {
        const slugs = [...new Set((await catalog.livePagesOf(addOn)).map((one) => one.slug))].sort().slice(0, LIST_MAX);
        for (const slug of slugs) {
          if (out.has(slug)) continue;
          const live = await catalog.liveOf(addOn, slug);
          if (live !== null) out.set(slug, { address: slug, title: live.page.title, language: live.language });
        }
      }
      return [...out.values()].sort((a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0));
    });
  }

  /** One page's document, its pictures' addresses under `base` (the mount's `_pages/`). */
  async function page(install: ShopInstall, address: string, base: string): Promise<{ document: ShopPageDocument; live: LivePage } | null> {
    const found = await find(install, address);
    if (found === null) return null;
    const { live, page: shown } = found;
    const pictureOf = (file: string) => `${base}${encodeURIComponent(address)}/pictures/${encodeURIComponent(file)}`;
    return {
      live,
      document: {
        address,
        title: shown.title,
        description: shown.description,
        language: live.language,
        dir: directionOf(live.language),
        ...(shown.picture === undefined ? {} : { picture: shown.picture }),
        blocks: shown.blocks,
        pictures: Object.fromEntries(pagePictures(shown).map((file) => [file, pictureOf(file)])),
        links: found.links,
      },
    };
  }

  /** Where a picture of a page shown here is kept: only a file the shown page names, and only its own copy. */
  async function pictureOwner(install: ShopInstall, address: string, file: string) {
    if (!FILE_ID.test(file)) return null;
    const found = await find(install, address);
    if (found === null || !pagePictures(found.page).includes(file)) return null;
    return { connectionId: found.live.connectionId, pagesTable: found.live.pagesTable, page: found.live.key };
  }

  /**
   * Answer a request for the `_pages/` folder of a mount: `rest` is what
   * follows it, `base` the folder's own path. Every miss is one same 404.
   */
  async function answer(request: FastifyRequest, reply: FastifyReply, install: ShopInstall | null, rest: string, base: string): Promise<FastifyReply> {
    const missing = () =>
      reply
        .code(404)
        .header('cache-control', 'no-store')
        .header('x-content-type-options', 'nosniff')
        .send(errorEnvelope('NOT_FOUND', 'Nothing is served at this address.', request.id));
    const data = (body: unknown) => reply.header('cache-control', 'no-store').header('x-content-type-options', 'nosniff').header('content-type', 'application/json; charset=utf-8').send(body);
    if (install === null) return missing();
    if (rest === SHOP_PAGES_LIST) return data({ pages: await list(install) });
    const pictured = /^([^/]{1,80})\/pictures\/([^/]{1,64})$/.exec(rest);
    if (pictured !== null) {
      const owner = await pictureOwner(install, pictured[1]!, pictured[2]!);
      const file = owner === null ? null : await pagePictureOf(meta, owner, pictured[2]!);
      if (file === null) return missing();
      // The cleaned copy's tag, as the pages door gives it.
      const picture = { mime: file.mime as PictureMime, etag: `"${PICTURE_PIPELINE}-${file.sha256}"` };
      if (matchesTag(request.headers['if-none-match'], picture.etag)) return reply.headers(pictureHeaders(picture, 'picture')).code(304).send();
      let bytes: Buffer;
      try {
        bytes = await readCapped(await deps.storage.read(file), PICTURE_MAX_BYTES);
      } catch {
        return missing();
      }
      return reply.headers(pictureHeaders(picture, 'picture', bytes.length)).send(bytes);
    }
    if (rest.includes('/')) return missing();
    const found = await page(install, rest, base);
    if (found === null) return missing();
    // Counted where only a browser drawing the page asks, as the door's data read is.
    deps.views?.count({ installId: found.live.installId, kind: 'page', thing: found.live.key, request });
    return data(found.document);
  }

  return { serving, list, page, pictureOwner, answer };
}

export type ShopPages = ReturnType<typeof createShopPages>;
