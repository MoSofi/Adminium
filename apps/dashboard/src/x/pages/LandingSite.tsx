// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A landing page in the site format (`v: 2`), as a stranger sees it: drawn by
 * the site renderer, loaded only when such a page is shown (the `/x/` first
 * load stays small). Its pictures, its links to the add-on's other pages and
 * its forms come from the page's data, as a version 1 page's do: a form the
 * data leaves out is not drawn.
 */
import { useEffect, type ReactNode } from 'react';
import { pageHead, type SiteDocument } from '@adminium/site';
import { SiteView } from '@adminium/site/render';
import '@adminium/site/site.css';

import type { XBusiness } from '../api.js';
import type { XLandingPage } from './api.js';
import { FormBlock } from './FormBlock.js';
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
      slots={{
        picture: (picture, { alt, decorative }) => <PagePicture src={data.pictures[picture.src]} alt={alt} decorative={decorative} />,
        pageHref: (key) => data.links[key] ?? null,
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
