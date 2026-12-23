// SPDX-License-Identifier: MIT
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
 * list }`) while a pages add-on serves this install. From 0.3.91 only on a
 * surface open to everyone: one that keeps a visitor out (members-only,
 * invited, switched off) names no `pages`, and its folder answers the one
 * same 404 to everybody (`showsPagesToAnyone`, `plugins/surfaces.ts`).
 *
 * ─── WHICH PAGES: THIS INSTALL'S ONLY ─────────────────────────────────────
 * A page is answered for a mount only when a landing pages add-on is attached
 * to THAT install of the app, the attachment is switched on, the add-on is
 * installed on the same database as the install and vouched for (the pages
 * door's trust), the privacy notice is set (the server's, or the install's
 * own published one with its business named), and its row is live with a
 * published copy the door would draw (`catalog.liveOf`: parsed whole, no
 * assistant's mark, a slug the rule takes). A draft, a page switched off, an
 * address nobody has here, another database's page, an add-on attached
 * elsewhere or switched off here: one same 404, so the answer never says
 * which pages exist. Where two attached add-ons hold one address, the oldest
 * install answers (the catalog's order).
 *
 * ─── WHAT A PAGE IS ANSWERED AS ───────────────────────────────────────────
 * Data, never HTML: exactly the kit's served page document (`@adminium/skin-kit`
 * `page.ts`), `{ v, title, description, language, picture?, blocks }`, so an
 * app hands it to the kit's `PageView` as it is read; it is checked with the
 * kit's own rule before it goes out (one that fails is not available). It is
 * the Landing document without its form: a Form block, and every button to
 * "the form on this page", is left out (a form in the shop would need the
 * forms door's whole stranger path in every app, so a page whose point is
 * its form stays at `/x/pages/<address>`). A link to another page names that
 * page's address among this install's live pages; a button to a page that
 * isn't live here is left out. An `https:` link is kept as the vocabulary
 * checked it. Each picture's `file` is its address under this folder, never under `/x/pages/`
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
import { type LandingBlock, type LandingLink, type LandingPage, type PictureRef } from '@adminium/add-on-contracts/landing';
import { parseSite, type SiteDocument } from '@adminium/site';
import { pageProblems, type PageBlock, type PageDocument, type PagePicture } from '@adminium/skin-kit';
import type { MetaDb } from '@adminium/meta';
import type { FastifyReply, FastifyRequest } from 'fastify';

import { errorEnvelope } from '../errors.js';
import type { FileStore } from '../files/store.js';
import { privacyNoticeReady } from '../privacy/business.js';
import { matchesTag, pictureHeaders, PICTURE_MAX_BYTES, PICTURE_PIPELINE, readCapped, type PictureMime } from '../public-api/picture.js';
import type { ViewCounter } from '../views/counter.js';
import { sitesEnabled } from '../sites/document.js';
import { PAGE_CACHE_MS, type LandingAddOn, type LandingCatalog, type LivePage } from './catalog.js';
import { factsOf, isSitePage, servedSiteOf, type ServedLanding } from './format.js';
import type { OldPageReaders } from './format-notes.js';
import { pagePictureOf } from './pictures.js';
import { VisitorMap } from '../demo/per-visitor.js';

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

/**
 * The kit's served page document for a page the shop draws: each picture's
 * file its address (`pictureOf`), each link to another page that page's
 * address (`addressOf`), a button to a page with none left out.
 */
export function servedDocumentOf(page: LandingPage, language: string, pictureOf: (file: string) => string, addressOf: (key: string) => string | null): PageDocument {
  const picture = (ref: PictureRef): PagePicture => ('alt' in ref ? { file: pictureOf(ref.file), alt: ref.alt } : { file: pictureOf(ref.file), decorative: true });
  const link = (to: LandingLink) => {
    if (to.kind === 'url') return to;
    if (to.kind === 'page') {
      const address = addressOf(to.key);
      return address === null ? null : { kind: 'page' as const, key: address };
    }
    return null;
  };
  const blocks: PageBlock[] = [];
  for (const block of page.blocks) {
    switch (block.kind) {
      case 'hero': {
        const { button, picture: pic, milo: _milo, ...rest } = block;
        const to = button === undefined ? null : link(button.link);
        blocks.push({ ...rest, ...(button !== undefined && to !== null ? { button: { label: button.label, link: to } } : {}), ...(pic === undefined ? {} : { picture: picture(pic) }) });
        break;
      }
      case 'button': {
        const to = link(block.link);
        if (to !== null) blocks.push({ id: block.id, kind: 'button', label: block.label, link: to });
        break;
      }
      case 'picture':
        blocks.push({ id: block.id, kind: 'picture', picture: picture(block.picture) });
        break;
      case 'columns':
        blocks.push({
          id: block.id,
          kind: 'columns',
          columns: block.columns.map((one) => ({ text: one.text, ...(one.heading === undefined ? {} : { heading: one.heading }), ...(one.picture === undefined ? {} : { picture: picture(one.picture) }) })),
        });
        break;
      case 'form':
        break;
      default: {
        const { milo: _milo, ...rest } = block;
        blocks.push(rest as PageBlock);
      }
    }
  }
  return { v: 1, title: page.title, description: page.description, language, ...(page.picture === undefined ? {} : { picture: picture(page.picture) }), blocks };
}

export interface ShopPagesDeps {
  meta: MetaDb;
  catalog: Pick<LandingCatalog, 'servingAmong' | 'liveOf' | 'livePagesOf' | 'changes'> & Partial<Pick<LandingCatalog, 'find'>>;
  /** A picture's bytes. */
  storage: Pick<FileStore, 'read'>;
  /** A page read is counted as the door's is; absent, nothing is counted. */
  views?: Pick<ViewCounter, 'count'> | undefined;
  /** Told of a side that read pages the old way on a server with sites, for Studio to name it (`format-notes.ts`). */
  oldReaders?: Pick<OldPageReaders, 'saw'> | undefined;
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
  /** The page as the shop draws it: version 1 without its form, or the site format (its form left out when served). */
  page: ServedLanding;
  links: Record<string, string | null>;
}

export function createShopPages(deps: ShopPagesDeps) {
  const { meta, catalog } = deps;
  const now = deps.now ?? Date.now;
  const kept = new VisitorMap<string, { at: number; generation: number; value: Promise<unknown> }>();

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
    // The install's own published privacy notice and business are enough: a partner's shop needs nothing of the server's.
    if (install.connectionId === null || !(await privacyNoticeReady(meta, install.installId))) return [];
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
        const page = isSitePage(live.page) ? live.page : shopPageOf(live.page);
        const keys = factsOf(page, live.language).pageKeys;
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
          if (live !== null) out.set(slug, { address: slug, title: factsOf(live.page, live.language).title, language: live.language });
        }
      }
      return [...out.values()].sort((a, b) => (a.address < b.address ? -1 : a.address > b.address ? 1 : 0));
    });
  }

  /**
   * One page's document, as the kit takes a served page: its pictures at their
   * addresses under `base` (the mount's `_pages/`). Null when there is none,
   * or (never by the seal's rules) when the kit would refuse it.
   */
  async function page(install: ShopInstall, address: string, base: string): Promise<{ document: PageDocument | SiteDocument; live: LivePage; title: string; description: string } | null> {
    const found = await find(install, address);
    if (found === null) return null;
    const { live, page: shown } = found;
    const pictureOf = (file: string) => `${base}${encodeURIComponent(address)}/pictures/${encodeURIComponent(file)}`;
    const addressOf = (key: string) => found.links[key] ?? null;
    const { title, description } = factsOf(shown, live.language);
    if (isSitePage(shown)) {
      // The site format's served profile, checked as the kit's reader takes it (strictly: the engine wrote it).
      const document = servedSiteOf(shown, pictureOf, addressOf);
      return parseSite(document, { profile: 'served', mode: 'write' }).ok ? { live, document, title, description } : null;
    }
    const document = servedDocumentOf(shown, live.language, pictureOf, addressOf);
    return pageProblems(document, { kind: 'served' }).length === 0 ? { live, document, title, description } : null;
  }

  /**
   * What an in-site page's head says (from 0.3.91): a live page's title,
   * description and language, as `page` would answer them, and whether the
   * pages door (`/x/pages/<address>`) serves this very page, so its address
   * there may be named canonical. Null when `page` would answer nothing.
   */
  async function head(install: ShopInstall, address: string): Promise<{ title: string; description: string; door: boolean } | null> {
    const found = await page(install, address, '');
    if (found === null) return null;
    const { live, title, description } = found;
    // The door answers the first install holding a slug: another business's page there is never this one's address.
    const atDoor = catalog.find === undefined ? null : await catalog.find(address).catch(() => null);
    const door = atDoor?.state === 'live' && atDoor.live.installId === live.installId && atDoor.live.connectionId === live.connectionId && atDoor.live.key === live.key;
    return { title, description, door };
  }

  /** Where a picture of a page shown here is kept: only a file the shown page names, and only its own copy. */
  async function pictureOwner(install: ShopInstall, address: string, file: string) {
    if (!FILE_ID.test(file)) return null;
    const found = await find(install, address);
    if (found === null || !factsOf(found.page, found.live.language).pictures.includes(file)) return null;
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
    /*
     * On a server with sites a page is the site format, sent only to a reader
     * that asks for it (`?v=2`): an app not yet updated reads version 1, so
     * it gets the one same 404 and shows no pages (its skin's own still show).
     * Its pictures are answered to anyone the page names them for.
     */
    const asked = (request.query as { v?: unknown } | undefined)?.v === '2';
    const pictureAsked = /^[^/]{1,80}\/pictures\/[^/]{1,64}$/.test(rest);
    if (sitesEnabled() && !asked && !pictureAsked) {
      deps.oldReaders?.saw(install);
      return missing();
    }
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

  return { serving, list, page, head, pictureOwner, answer };
}

export type ShopPages = ReturnType<typeof createShopPages>;
