// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A landing page in the site format (`v: 2`), as a stranger sees it: drawn by
 * the site renderer, loaded only when such a page is shown (the `/x/` first
 * load stays small). Its pictures, its links to the add-on's other pages and
 * its forms come from the page's data, as a version 1 page's do: a form the
 * data leaves out is not drawn. It wears the `/x/` look (`xp-site` in
 * `pages.css`): the column, faces, colours and spacing version 1 drew.
 */
import { useEffect, type ReactNode } from 'react';
import { pageHead, type SiteDocument } from '@adminium/site';
import { SiteView } from '@adminium/site/render';
import '@adminium/site/site.css';

import type { XBusiness } from '../api.js';
import './site-look.css';
import type { XLandingPage } from './api.js';
import { FormBlock } from './FormBlock.js';
import { featureIconByName } from './icons.js';
import { PagePicture } from './Picture.js';

type Live = Extract<XLandingPage, { state: 'live' }>;

export interface LandingSiteProps {
  data: Live;
  document: SiteDocument;
  business: XBusiness;
  query: URLSearchParams;
  say: (words: string) => void;
}

export default function LandingSite({ data, document: site, business, query, say }: LandingSiteProps): ReactNode {
  const page = site.pages[0];
  useEffect(() => {
    if (page !== undefined) window.document.title = pageHead(site, page, data.language).title;
  }, [site, page, data.language]);
  if (page === undefined) return null;
  return (
    <SiteView
      document={site}
      page={page.id}
      language={data.language}
      dir={data.dir}
      mode="visitor"
      scheme="light"
      // The host's <main> holds it (one main landmark), and `xp-site` (site-look.css) draws it in the /x/ column, faces and colours, as version 1 was.
      landmark={false}
      className="xp-site xp-site-tokens"
      slots={{
        picture: (picture, { alt, decorative }) => <PagePicture src={data.pictures[picture.src]} alt={alt} decorative={decorative} />,
        pageHref: (key) => data.links[key] ?? null,
        // A feature's icon, from the Landing pages' closed list, as a version 1 page draws it; none for a name off it.
        // (Never the contracts' list itself: its module checks with `new Function`, which /x/'s Trusted Types refuse.)
        icon: featureIconByName,
        form: (element) => {
          if (!('addOn' in element)) return null;
          const entry = data.forms[element.addOn]?.[element.form] ?? null;
          return entry === null ? null : (
            <FormBlock
              block={{ id: element.id, kind: 'form', addOn: element.addOn, form: element.form }}
              entry={entry}
              pageKey={data.key}
              preview={data.preview === true}
              business={business}
              query={query}
              tag={data.language}
              rtl={data.dir === 'rtl'}
              say={say}
            />
          );
        },
      }}
    />
  );
}
