// SPDX-License-Identifier: MIT
/**
 * FERNLIGHT: a made-up studio's own skin, written for the demo-shop contract.
 * The designer's package (plan 83 P6) re-pointed at an Online Shop's slots and
 * brought inside the kit's rules: pictures are <img> blocks, hosts are placed
 * by area only, scrims are tokens, every property is logical, a hover lift
 * only moves when motion is welcome.
 */
export const FERNLIGHT_FILES = [
  'css/header.css',
  'css/announcement.css',
  'css/home-hero.css',
  'css/home-categories.css',
  'css/home-featured.css',
  'css/home-benefits.css',
  'css/home-story.css',
  'css/product-card.css',
  'css/footer.css',
  'fonts/bricolage.woff2',
  'fonts/dm-sans.woff2',
  'fonts/OFL.txt',
  'img/studio.webp',
];

const light = {
  '--bg': '#f2ecdf',
  '--surface': '#fbf8f1',
  '--surface-2': '#f6f1e6',
  '--surface-3': '#e9e0cd',
  '--border': '#ddd3c0',
  '--border-strong': '#c8baa1',
  '--border-control': '#7a705c',
  '--fg': '#16211b',
  '--fg-muted': '#424d45',
  '--fg-subtle': '#56605a',
  '--accent': '#1f4b36',
  '--accent-fg': '#fbf8f1',
  '--accent-2': '#d8c299',
  '--accent-2-fg': '#1a2a20',
  '--pos': '#1c6a43',
  '--warn': '#8a5400',
  '--danger': '#b0281e',
  '--info': '#235a8c',
  '--radius-card': '4px',
  '--radius-control': '6px',
  '--radius-chip': '3px',
  '--radius-pill': '999px',
  '--shadow-color': 'rgba(22, 33, 27, .10)',
  '--shadow': '0 1px 2px var(--shadow-color)',
  '--shadow-md': '0 1px 2px var(--shadow-color), 0 8px 22px var(--shadow-color)',
  '--shadow-lg': '0 2px 4px var(--shadow-color), 0 18px 44px var(--shadow-color)',
  '--font-display': "'Bricolage Grotesque', system-ui, sans-serif",
  '--font-heading': "'Bricolage Grotesque', system-ui, sans-serif",
  '--font-text': "'DM Sans', system-ui, sans-serif",
  '--font-mono': "'JetBrains Mono', ui-monospace, monospace",
  '--scrim-photo': 'rgba(8, 14, 10, .64)',
};

const dark = {
  '--bg': '#0e1611',
  '--surface': '#152019',
  '--surface-2': '#1a261e',
  '--surface-3': '#223028',
  '--border': '#2a382f',
  '--border-strong': '#3a4a40',
  '--border-control': '#7f8e83',
  '--fg': '#efe9dc',
  '--fg-muted': '#c4c1b2',
  '--fg-subtle': '#aaa999',
  '--accent': '#d2bc8e',
  '--accent-fg': '#13201a',
  '--accent-2': '#2f5c45',
  '--accent-2-fg': '#f2ecdf',
  '--pos': '#6cc497',
  '--warn': '#e3ad5a',
  '--danger': '#ff8b80',
  '--info': '#8cb9ee',
  '--shadow-color': 'rgba(0, 0, 0, .45)',
  '--scrim-photo': 'rgba(8, 14, 10, .66)',
};

export const FERNLIGHT = {
  kit: '1.0',
  of: { app: 'demo-shop', contract: '1.0' },
  name: 'Fernlight',
  defaultLanguage: 'en',
  tokens: { light, dark },
  faces: [
    { family: 'Bricolage Grotesque', file: 'fonts/bricolage.woff2', weight: '200 800' },
    { family: 'DM Sans', file: 'fonts/dm-sans.woff2', weight: '100 900' },
  ],
  words: {
    en: { from: 'from ', whyOrder: 'Why order from us' },
    ar: { from: 'من ', whyOrder: 'لماذا تطلب منا' },
  },
  slots: {
    header: {
      t: 'stack', tag: 'header', cls: 'wrap', c: [
        { t: 'row', cls: 'bar', c: [
          { t: 'link', to: 'home', cls: 'brand', label: '{brand.name}{t.home}', c: [
            { t: 'text', inline: true, cls: 'name', text: '{brand.name}' },
            { t: 'text', inline: true, cls: 'tag', when: 'brand.tagline', text: '{brand.tagline}' },
          ] },
          { t: 'stack', cls: 'navwrap', c: [{ t: 'host', name: 'nav' }] },
          { t: 'host', name: 'search', area: 'search' },
          { t: 'row', cls: 'tools', c: [{ t: 'host', name: 'account' }, { t: 'host', name: 'basket' }, { t: 'host', name: 'menu' }] },
        ] },
      ],
    },
    announcement: {
      t: 'row', cls: 'ann', on: 'accent-2', c: [
        { t: 'text', inline: true, text: '{text}' },
        { t: 'link', when: 'link', to: '{link.to}', cls: 'lnk', text: '{link.label}' },
      ],
    },
    'home.hero': {
      t: 'grid', tag: 'section', cls: 'hero', c: [
        { t: 'stack', cls: 'panel', on: 'accent', c: [
          { t: 'heading', level: 1, cls: 'h', text: '{title}' },
          { t: 'text', cls: 'line', when: 'sub', text: '{sub}' },
          { t: 'link', to: '{cta.to}', cls: 'btn', text: '{cta.label}' },
        ] },
        { t: 'image', cls: 'pic', when: 'picture', src: '{picture}' },
        { t: 'image', cls: 'pic', when: '!picture', src: 'asset:img/studio.webp', alt: 'The studio bench, with cut parts of a walnut box' },
      ],
    },
    'home.categories': {
      t: 'stack', tag: 'section', cls: 'cats', c: [
        { t: 'heading', level: 2, cls: 'h', text: '{t.title}' },
        { t: 'grid', tag: 'ul', cls: 'list', each: 'items', item: {
          t: 'stack', tag: 'li', cls: 'li', c: [
            { t: 'link', to: '{item.to}', cls: 'tile', c: [
              { t: 'icon', cls: 'ic', name: '{item.icon}' },
              { t: 'text', inline: true, cls: 'lab', text: '{item.name}' },
              { t: 'text', inline: true, cls: 'n', parts: [{ text: '{item.count}' }, { text: ' {item.countLabel}' }] },
            ] },
          ],
        } },
      ],
    },
    'home.featured': {
      t: 'stack', tag: 'section', cls: 'feat', c: [
        { t: 'heading', level: 2, cls: 'h', text: '{t.title}' },
        { t: 'grid', cls: 'list', each: 'items', item: '@product.card' },
        { t: 'link', to: '{seeAll}', cls: 'all', text: '{t.seeAll}' },
      ],
    },
    'home.benefits': {
      t: 'grid', tag: 'section', cls: 'ben', on: 'accent-2', label: '{w.whyOrder}', each: 'items', item: {
        t: 'stack', cls: 'it', c: [
          { t: 'icon', cls: 'ic', name: '{item.icon}' },
          { t: 'heading', level: 3, cls: 'lab', text: '{item.label}' },
        ],
      },
    },
    'home.story': {
      t: 'grid', tag: 'section', cls: 'story', c: [
        { t: 'image', cls: 'pic', when: 'picture', src: '{picture}' },
        { t: 'stack', cls: 'txt', c: [
          { t: 'heading', level: 2, cls: 'h', text: '{t.title}' },
          { t: 'text', cls: 'p', text: '{text}' },
          { t: 'link', to: '{more}', cls: 'more', text: '{t.readMore}' },
        ] },
      ],
    },
    'product.card': {
      t: 'link', to: '{item.to}', cls: 'card', c: [
        { t: 'stack', cls: 'pic', c: [
          { t: 'image', cls: 'img', when: 'item.picture', src: '{item.picture}' },
          { t: 'icon', cls: 'stand', when: '!item.picture', name: '{item.icon}' },
          { t: 'text', inline: true, when: 'item.isNew', cls: 'mark', text: '{t.new}' },
        ] },
        { t: 'stack', cls: 'body', c: [
          { t: 'heading', level: 3, cls: 'nm', text: '{item.name}' },
          { t: 'text', cls: 'mat', when: 'item.category', text: '{item.category}' },
          { t: 'row', cls: 'meta', c: [
            { t: 'text', inline: true, parts: [{ text: '{w.from}' }, { text: '{item.price}', mono: true }] },
            { t: 'text', inline: true, cls: 'stock', when: 'item.stock=low', text: '{item.stockLabel}' },
          ] },
        ] },
      ],
    },
    footer: {
      t: 'stack', tag: 'footer', cls: 'ft', on: 'accent', c: [
        { t: 'grid', cls: 'in', c: [
          { t: 'stack', cls: 'col', c: [
            { t: 'text', cls: 'name', text: '{brand.name}' },
            { t: 'stack', tag: 'address', cls: 'addr', each: 'address', item: { t: 'text', inline: true, text: '{item}' } },
            { t: 'link', when: 'email', to: '{email.to}', cls: 'a', text: '{email.label}' },
          ] },
          { t: 'stack', tag: 'nav', cls: 'col', label: '{t.shop}', c: [
            { t: 'heading', level: 2, cls: 'k', text: '{t.shop}' },
            { t: 'stack', cls: 'lst', each: 'shop', item: { t: 'link', to: '{item.to}', cls: 'a', text: '{item.label}' } },
          ] },
          { t: 'stack', tag: 'nav', cls: 'col', label: '{t.help}', c: [
            { t: 'heading', level: 2, cls: 'k', text: '{t.help}' },
            { t: 'stack', cls: 'lst', each: 'help', item: { t: 'link', to: '{item.to}', cls: 'a', text: '{item.label}' } },
          ] },
          { t: 'stack', cls: 'col', c: [
            { t: 'host', name: 'news' },
            { t: 'row', cls: 'prefs', c: [{ t: 'host', name: 'language' }, { t: 'host', name: 'theme' }] },
          ] },
        ] },
      ],
    },
  },
  styles: {
    header: 'css/header.css',
    announcement: 'css/announcement.css',
    'home.hero': 'css/home-hero.css',
    'home.categories': 'css/home-categories.css',
    'home.featured': 'css/home-featured.css',
    'home.benefits': 'css/home-benefits.css',
    'home.story': 'css/home-story.css',
    'product.card': 'css/product-card.css',
    footer: 'css/footer.css',
  },
};

/** The per-slot CSS, by file. Every rule passes the kit's filter. */
export const FERNLIGHT_CSS: Record<string, string> = {
  'css/header.css': `
.wrap{background-color:var(--bg);color:var(--fg);border-block-end:1px solid var(--border-strong)}
.bar{display:grid;grid-template-columns:auto minmax(0,1fr) auto auto;grid-template-areas:"brand nav search tools";align-items:center;gap:12px 28px;max-inline-size:1200px;margin-inline:auto;padding-block:14px;padding-inline:28px}
.brand{display:flex;flex-direction:column;gap:3px;color:var(--fg);text-decoration:none;border-radius:var(--radius-control)}
.name{font-family:var(--font-display);font-size:27px;font-weight:700;letter-spacing:-.035em;line-height:1}
.tag{font-family:var(--font-mono);font-size:12px;font-weight:600;letter-spacing:.12em;color:var(--fg-subtle)}
.navwrap{justify-self:start}
.tools{display:flex;align-items:center;gap:8px}
@container shop (max-width: 899px){
.bar{grid-template-columns:minmax(0,1fr) auto;grid-template-areas:"brand tools" "search search";padding-block:10px 8px;padding-inline:16px;gap:10px 12px}
.name{font-size:23px}
.navwrap{display:none}
}`,
  'css/announcement.css': `
.ann{display:flex;justify-content:center;align-items:center;flex-wrap:wrap;gap:2px 14px;padding-block:9px;padding-inline:20px;background-color:var(--accent-2);color:var(--accent-2-fg);font-size:14px;font-weight:500;text-align:center;line-height:1.45}
.lnk{color:var(--accent-2-fg);font-weight:700;text-decoration:underline;text-underline-offset:3px;min-block-size:24px;display:inline-flex;align-items:center}`,
  'css/home-hero.css': `
.hero{display:grid;grid-template-columns:minmax(0,5fr) minmax(0,7fr);min-block-size:540px;border-radius:var(--radius-card);overflow:hidden;box-shadow:var(--shadow-md)}
.panel{background-color:var(--accent);color:var(--accent-fg);padding-block:48px;padding-inline:44px;display:flex;flex-direction:column;justify-content:flex-end;gap:18px}
.h{margin:0;font-family:var(--font-display);font-size:68px;font-weight:700;line-height:.96;letter-spacing:-.045em;text-wrap:balance}
.line{margin:0;font-size:17px;line-height:1.55;max-inline-size:34ch}
.btn{align-self:flex-start;display:inline-flex;align-items:center;min-block-size:48px;padding-block:12px;padding-inline:24px;border:1.5px solid var(--accent-fg);border-radius:var(--radius-pill);color:var(--accent-fg);font-size:15px;font-weight:700;text-decoration:none}
.btn:hover{text-decoration:underline;text-underline-offset:3px}
.pic{inline-size:100%;block-size:100%;object-fit:cover}
@container shop (max-width: 899px){
.hero{grid-template-columns:minmax(0,1fr);min-block-size:0}
.pic{order:-1;aspect-ratio:4/3}
.panel{padding-block:24px 28px;padding-inline:20px;gap:14px}
.h{font-size:42px}
}`,
  'css/home-categories.css': `
.cats{display:flex;flex-direction:column;gap:18px}
.h{margin:0;font-family:var(--font-heading);font-size:32px;font-weight:700;letter-spacing:-.035em}
.list{list-style-type:none;margin:0;padding:0;display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:12px}
.tile{display:flex;flex-direction:column;gap:8px;padding:20px;border-radius:var(--radius-card);background-color:var(--surface-2);color:var(--fg);text-decoration:none}
.ic{inline-size:28px;block-size:28px}
.lab{font-size:17px;font-weight:700}
.n{font-size:13px;color:var(--fg-muted)}
.tile:hover .lab{text-decoration:underline;text-underline-offset:3px}
@container shop (max-width: 899px){
.list{grid-template-columns:repeat(2,minmax(0,1fr))}
}`,
  'css/home-featured.css': `
.feat{display:flex;flex-direction:column;gap:18px}
.h{margin:0;font-family:var(--font-heading);font-size:32px;font-weight:700;letter-spacing:-.035em}
.list{display:grid;grid-template-columns:repeat(4,minmax(0,1fr));gap:20px}
.all{align-self:flex-start;color:var(--fg);font-weight:700}
@container shop (max-width: 899px){
.list{grid-template-columns:repeat(2,minmax(0,1fr));gap:18px 12px}
}`,
  'css/home-benefits.css': `
.ben{display:grid;grid-template-columns:repeat(3,minmax(0,1fr));background-color:var(--accent-2);color:var(--accent-2-fg);border-radius:var(--radius-card);padding-block:8px}
.it{display:flex;flex-direction:column;gap:8px;padding-block:26px;padding-inline:30px;border-inline-start:1px solid var(--accent-2-fg)}
.it:first-child{border-inline-start:0}
.lab{margin:0;font-family:var(--font-heading);font-size:19px;font-weight:700}
@container shop (max-width: 899px){
.ben{grid-template-columns:minmax(0,1fr)}
.it{border-inline-start:0;border-block-start:1px solid var(--accent-2-fg);padding:20px}
}`,
  'css/home-story.css': `
.story{display:grid;grid-template-columns:minmax(0,1fr) minmax(0,1fr);gap:56px;align-items:center}
.pic{aspect-ratio:4/5;inline-size:100%;object-fit:cover;border-radius:var(--radius-card);box-shadow:var(--shadow)}
.txt{display:flex;flex-direction:column;gap:16px}
.h{margin:0;font-family:var(--font-display);font-size:48px;font-weight:700;letter-spacing:-.04em;line-height:1}
.p{margin:0;font-size:19px;line-height:1.65;color:var(--fg-muted);max-inline-size:42ch}
@container shop (max-width: 899px){
.story{grid-template-columns:minmax(0,1fr);gap:20px}
.h{font-size:32px}
}`,
  'css/product-card.css': `
.card{display:flex;flex-direction:column;gap:12px;color:var(--fg);text-decoration:none;border-radius:var(--radius-card)}
.pic{position:relative;aspect-ratio:4/5;border-radius:var(--radius-card);overflow:hidden;background-color:var(--surface-3);color:var(--fg)}
.img{position:absolute;inset:0;inline-size:100%;block-size:100%;object-fit:cover;transition:transform .5s}
.stand{position:absolute;inset:0;margin:auto;inline-size:40px;block-size:40px}
.mark{position:absolute;inset-block-start:10px;inset-inline-start:10px;padding-block:4px;padding-inline:9px;border-radius:var(--radius-chip);font-size:12px;font-weight:700;background-color:var(--accent);color:var(--accent-fg)}
.body{display:flex;flex-direction:column;gap:3px}
.nm{margin:0;font-family:var(--font-heading);font-size:17px;font-weight:700;line-height:1.2}
.card:hover .nm{text-decoration:underline;text-underline-offset:3px}
.mat{margin:0;font-size:13.5px;color:var(--fg-muted)}
.meta{display:flex;justify-content:space-between;flex-wrap:wrap;gap:4px 10px;margin-block-start:7px;padding-block-start:8px;border-block-start:1px solid var(--border-strong);font-size:13px;color:var(--fg-muted)}
@media (prefers-reduced-motion: no-preference){
.card:hover .img{transform:scale(1.035)}
}`,
  'css/footer.css': `
.ft{background-color:var(--accent);color:var(--accent-fg)}
.in{max-inline-size:1200px;margin-inline:auto;padding-block:52px 44px;padding-inline:28px;display:grid;grid-template-columns:minmax(0,1.5fr) minmax(0,1fr) minmax(0,1fr) minmax(0,1fr);gap:28px 44px}
.col{display:flex;flex-direction:column;gap:10px;align-items:flex-start}
.name{margin:0;font-family:var(--font-display);font-size:40px;font-weight:700;letter-spacing:-.045em;line-height:1}
.addr{font-style:normal;display:flex;flex-direction:column;font-size:14px;line-height:1.6}
.k{margin:0;font-family:var(--font-mono);font-size:11px;font-weight:600;letter-spacing:.14em;text-transform:uppercase}
.lst{display:flex;flex-direction:column;gap:2px}
.a{color:var(--accent-fg);font-size:14px;text-decoration:underline;text-underline-offset:3px;min-block-size:28px;display:inline-flex;align-items:center}
.prefs{display:flex;flex-wrap:wrap;gap:8px}
@container shop (max-width: 899px){
.in{grid-template-columns:minmax(0,1fr);padding-block:34px 30px;padding-inline:16px;gap:26px}
.name{font-size:32px}
}`,
};
