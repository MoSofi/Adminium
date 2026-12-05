// SPDX-License-Identifier: AGPL-3.0-only
/**
 * AN IN-SITE PAGE'S OWN HEAD, as words (`surfaces/page-head.ts`, from 0.3.91):
 * the title the skin kit's `usePageHead` sets, the description and sharing
 * tags, the canonical address; every value escaped, the build's own tags for
 * the same things said once.
 */
import { describe, expect, it } from 'vitest';

import { escapeHtml, pageHeadTitle, withPageHead } from '../src/surfaces/page-head.js';

const BUILD = [
  '<!doctype html><html lang="en"><head>',
  '<meta charset="utf-8">',
  '<title>Birch &amp; Row</title>',
  '<meta name="description" content="The shop.">',
  '<meta property="og:title" content="Birch &amp; Row">',
  '<link rel="canonical" href="https://old.example/">',
  '<script type="module" src="/apps/shop/customer/assets/index.js"></script>',
  '</head><body><div id="root"></div></body></html>',
].join('\n');

describe('an in-site page\'s head', () => {
  it('titles a page as the skin kit does: the page, a dash, the site; the page alone with no site', () => {
    expect(pageHeadTitle('Our story', 'Birch Row')).toBe('Our story — Birch Row');
    expect(pageHeadTitle('Our story', '  ')).toBe('Our story');
    expect(pageHeadTitle('Our story', null)).toBe('Our story');
    expect(pageHeadTitle('Birch Row', 'Birch Row')).toBe('Birch Row');
  });

  it('says the page\'s title, description and canonical address once each, escaped, and keeps the rest of the build', () => {
    const html = withPageHead(BUILD, { title: 'Tom & Jerry\'s "story"', description: '<b>Come</b> & see.', canonical: 'https://shop.example/x/pages/our-story?a=1&b=2' }, null)!;
    // The site's name is the build's own title, read as text and escaped again.
    expect(html).toContain('<title>Tom &amp; Jerry&#39;s &quot;story&quot; — Birch &amp; Row</title>');
    expect(html).toContain('<meta name="description" content="&lt;b&gt;Come&lt;/b&gt; &amp; see.">');
    expect(html).toContain('<meta property="og:title" content="Tom &amp; Jerry&#39;s &quot;story&quot;">');
    expect(html).toContain('<meta property="og:description" content="&lt;b&gt;Come&lt;/b&gt; &amp; see.">');
    expect(html).toContain('<link rel="canonical" href="https://shop.example/x/pages/our-story?a=1&amp;b=2">');
    expect(html).toContain('<meta property="og:url" content="https://shop.example/x/pages/our-story?a=1&amp;b=2">');
    expect(html.match(/<title>/g)).toHaveLength(1);
    expect(html.match(/name="description"/g)).toHaveLength(1);
    expect(html.match(/property="og:title"/g)).toHaveLength(1);
    expect(html.match(/rel="canonical"/g)).toHaveLength(1);
    expect(html).not.toContain('old.example');
    expect(html).not.toContain('The shop.');
    expect(html).toContain('<meta charset="utf-8">');
    expect(html).toContain('<script type="module" src="/apps/shop/customer/assets/index.js"></script>');
    expect(html.endsWith('</head><body><div id="root"></div></body></html>')).toBe(true);
  });

  it('names the operator\'s site name over the build\'s, adds a title where the build has none, and leaves out what it has not got', () => {
    const named = withPageHead(BUILD, { title: 'Visiting', description: '', canonical: null }, 'Birch Row <Studio>')!;
    expect(named).toContain('<title>Visiting — Birch Row &lt;Studio&gt;</title>');
    expect(named).not.toContain('name="description"');
    expect(named).not.toContain('og:description');
    expect(named).not.toContain('canonical');
    expect(named).not.toContain('og:url');
    const bare = withPageHead('<html><head><meta charset=utf-8><meta name=description content=old></head><body></body></html>', { title: 'Visiting', description: 'Come by.', canonical: null }, null)!;
    expect(bare).toBe('<html><head><meta charset=utf-8><title>Visiting</title><meta name="description" content="Come by."><meta property="og:title" content="Visiting"><meta property="og:description" content="Come by."></head><body></body></html>');
  });

  it('leaves a file with no head alone', () => {
    expect(withPageHead('<body data-app="shop"></body>', { title: 'A', description: 'B', canonical: null }, null)).toBeNull();
    expect(escapeHtml(`<>&"'`)).toBe('&lt;&gt;&amp;&quot;&#39;');
  });
});
