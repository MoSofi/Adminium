// SPDX-License-Identifier: MIT
/**
 * A public demo's own pages, under `/x/demo` so that every host serves them:
 * the Outbox, where a visitor reads the emails and texts their work would have
 * sent, the script that marks every page (`demo/mark.ts`), and the list of the
 * demo's sites and apps, for a demo that holds several.
 *
 * A mail is drawn in a frame that runs no script and is of no origin: it holds
 * whatever a visitor typed.
 */
import type { FastifyInstance, FastifyReply, FastifyRequest } from 'fastify';

import { BUILTIN_LOCALE_IDS, dirForLocale, type LocaleId } from '@adminium/i18n';
import { createServerI18n } from '@adminium/i18n/server';

import { bcp47 } from '../i18n/bcp47.js';
import { negotiateLocale } from '../plugins/surfaces.js';
import { escapeHtml } from '../surfaces/page-head.js';
import { pickOf, type DemoLook, type DemoPlace } from './looks.js';
import { normalizeHost } from '../security/csrf.js';
import { DEMO_PREFIX, MARK_PATH, MARK_SCRIPT, markPages, markTag, type MarkChoices } from './mark.js';
import type { DemoOutbox, KeptMessage } from './outbox.js';

/** A text's words, its web addresses as links. */
const linked = (text: string): string =>
  text
    .split(/(https?:\/\/[^\s<>"']+)/g)
    .map((part, at) => (at % 2 === 0 ? escapeHtml(part) : `<a href="${escapeHtml(part)}" target="_blank" rel="noopener">${escapeHtml(part)}</a>`))
    .join('');

/** A mail whose links open a tab of their own: in the frame they would have no origin and no sign-in. */
const inTabs = (html: string): string => {
  const base = '<base target="_blank">';
  return /<head\b[^>]*>/i.test(html) ? html.replace(/<head\b[^>]*>/i, (head) => `${head}${base}`) : `${base}${html}`;
};

const POLICY = "default-src 'none'; style-src 'unsafe-inline'; img-src 'self' data:; frame-ancestors 'self'; base-uri 'none'; form-action 'none'";
const MAIL_SANDBOX = 'allow-popups allow-popups-to-escape-sandbox';

const STYLE = `
*{box-sizing:border-box}
body{margin:0;background:#f6f6f8;color:#191920;font:15px/1.5 system-ui,-apple-system,"Segoe UI",Roboto,"Noto Sans","Noto Sans Arabic","PingFang SC","Microsoft YaHei",sans-serif}
main{max-inline-size:760px;margin:0 auto;padding:32px 16px 64px}
h1{margin:0;font-size:24px;line-height:1.3;overflow-wrap:anywhere}
.lead,.meta,.none{color:#5b5b68}
.lead{margin:6px 0 24px}
ul{list-style:none;margin:0;padding:0;background:#fff;border:1px solid #dedee5;border-radius:12px;overflow:hidden}
li+li{border-block-start:1px solid #ececf1}
li a{display:grid;grid-template-columns:1fr auto;gap:2px 16px;padding:14px 16px;color:inherit;text-decoration:none}
li a:hover{background:#fafafc}
li b,li span{overflow:hidden;text-overflow:ellipsis;white-space:nowrap}
li span{color:#5b5b68;font-size:14px}
.back{display:inline-flex;align-items:center;min-block-size:40px;color:#4646b8;font-weight:600}
.meta{margin:8px 0 20px;font-size:14px;overflow-wrap:anywhere}
.paper{background:#fff;border:1px solid #dedee5;border-radius:12px;overflow:hidden}
iframe{display:block;inline-size:100%;block-size:max(480px,calc(100vh - 260px));border:0}
.bubble{max-inline-size:420px;padding:12px 16px;border-radius:18px;background:#e6e6ec;white-space:pre-wrap;overflow-wrap:anywhere}
a:focus-visible{outline:2px solid #5b5bd6;outline-offset:-2px}
.wide{max-inline-size:1080px}
.places{display:grid;grid-template-columns:repeat(auto-fill,minmax(min(300px,100%),1fr));gap:20px;background:none;border:0;border-radius:0;overflow:visible}
.places li,.places li+li{display:flex;flex-direction:column;background:#fff;border:1px solid #dedee5;border-radius:12px;overflow:hidden}
.places img,.places .plain{display:block;inline-size:100%;block-size:180px;object-fit:cover;background:#ececf1}
.places div{display:flex;flex:1;flex-direction:column;padding:16px}
.places h2{margin:0;font-size:18px;line-height:1.35;overflow-wrap:anywhere}
.places p{margin:6px 0 16px;color:#5b5b68;font-size:14px;overflow-wrap:anywhere}
.places a{display:inline-flex;align-items:center;justify-content:center;min-block-size:40px;margin-block-start:auto;padding:0 16px;border-radius:8px;background:#191920;color:#fff;font-weight:600}
.places li a:hover{background:#33333d}
.places a:focus-visible,.staff a:focus-visible{outline-offset:2px}
.staff{margin-block-start:28px;color:#5b5b68}
.staff a{color:#4646b8;font-weight:600}
`;

export interface DemoPagesOptions {
  outbox: DemoOutbox;
  /** Where the app is presented (`ADMINIUM_DEMO_ABOUT_URL`), or null. */
  about: string | null;
  /** The address a visitor signs in with as a customer (`ADMINIUM_DEMO_CUSTOMER`), or null. */
  customer: string | null;
  /** The demo's public address, where its staff side is. */
  origin?: string | null | undefined;
  /** The domain its addresses are under (`ADMINIUM_DEMO_COOKIE_DOMAIN`). */
  domain?: string | undefined;
  now?: (() => number) | undefined;
}

export interface DemoPages {
  register(app: FastifyInstance): void;
  /** The mark's tag in the reader's language, for one HTML page. */
  tagFor(request: FastifyRequest): Promise<string>;
}

/** `href` is where it is opened; `mount`, where it is on every address of this server. */
type Place = DemoPlace & { mount: string };
type Say = (key: string, english: string, args?: Record<string, unknown>) => string;

export function createDemoPages({ outbox, about, customer, origin = null, domain, now = Date.now }: DemoPagesOptions): DemoPages {
  const words = new Map<LocaleId, Promise<Say>>();
  const tags = new Map<LocaleId, Promise<string>>();
  const localeOf = (request: FastifyRequest): LocaleId => {
    const wanted = negotiateLocale(request.headers['accept-language']);
    return wanted !== null && (BUILTIN_LOCALE_IDS as readonly string[]).includes(wanted) ? wanted : 'en_US';
  };
  /** The shipped words: a demo's are the same for everybody. */
  const sayIn = (locale: LocaleId): Promise<Say> => {
    let say = words.get(locale);
    if (say === undefined) {
      say = createServerI18n({ locale }).then((i18n): Say => (key, english, args) => i18n.t(key, { defaultValue: english, ...args }));
      words.set(locale, say);
    }
    return say;
  };

  const ago = (at: number, locale: LocaleId): string => {
    const minutes = Math.round((at - now()) / 60_000);
    const format = new Intl.RelativeTimeFormat(bcp47(locale), { numeric: 'auto' });
    return minutes > -60 ? format.format(Math.min(minutes, 0), 'minute') : format.format(Math.round(minutes / 60), 'hour');
  };

  /** What the server offers never changes while it runs: a demo's setup is locked. */
  let places: Promise<Place[]> | undefined;
  const looks = new Map<string, Promise<DemoLook[]>>();
  const placesOf = (request: FastifyRequest): Promise<Place[]> => {
    // An app with an address of its own is at its root, and its staff side at the demo's: neither answers for the other.
    places ??= request.server.demoChoices.places().then((all) =>
      all.map((place) => ({ ...place, mount: place.href, ...(place.host === null || origin === null ? {} : { href: `${new URL(origin).protocol}//${place.host}/`, staff: new URL(place.staff, origin).href }) })),
    );
    places.catch(() => (places = undefined));
    return places;
  };
  const looksOf = (request: FastifyRequest, appKey: string): Promise<DemoLook[]> => {
    let found = looks.get(appKey);
    if (found === undefined) {
      looks.set(appKey, (found = request.server.demoChoices.looks(appKey)));
      found.catch(() => looks.delete(appKey));
    }
    return found;
  };

  async function page(request: FastifyRequest, reply: FastifyReply, title: (say: Say) => string, body: (say: Say, locale: LocaleId) => string, status = 200, wide = false) {
    const locale = localeOf(request);
    const say = await sayIn(locale);
    return reply
      .code(status)
      .type('text/html; charset=utf-8')
      .header('cache-control', 'no-store')
      .header('content-security-policy', wide ? `${POLICY}; script-src 'self'; connect-src 'self'` : POLICY)
      .send(
        `<!doctype html><html lang="${bcp47(locale)}" dir="${dirForLocale(locale)}"><head><meta charset="utf-8"><meta name="viewport" content="width=device-width,initial-scale=1"><title>${escapeHtml(title(say))}</title><style>${STYLE}</style></head><body><main${wide ? ' class="wide"' : ''}>${body(say, locale)}</main></body></html>`,
      );
  }
  const nameOf = (message: KeptMessage): string => (message.kind === 'email' && message.subject !== '' ? message.subject : message.text.replace(/\s+/g, ' ').slice(0, 120));
  const kindOf = (message: KeptMessage, say: Say): string => (message.kind === 'email' ? say('x:demo.outbox.email', 'Email') : say('x:demo.outbox.text', 'Text message'));
  const back = (say: Say): string => `<a class="back" href="${DEMO_PREFIX}/outbox">${escapeHtml(say('x:demo.outbox.back', 'All messages'))}</a>`;
  const gone = (request: FastifyRequest, reply: FastifyReply) =>
    page(request, reply, (say) => say('x:demo.outbox.title', 'Outbox'), (say) => `${back(say)}<p class="none">${escapeHtml(say('x:demo.outbox.gone', 'This message is not here any more.'))}</p>`, 404);

  return {
    register(app) {
      markPages(true);
      app.addHook('onClose', async () => markPages(false));
      const config = { audience: 'public' as const, rateLimitBucket: 'public' as const };
      const schema = { hide: true };

      app.get(MARK_PATH, { config, schema }, async (_request, reply) => reply.type('text/javascript; charset=utf-8').header('cache-control', 'public, max-age=300').send(MARK_SCRIPT));

      app.get<{ Querystring: { after?: string } }>(`${DEMO_PREFIX}/latest`, { config, schema }, async (request, reply) => {
        const { count, newest } = await outbox.latest();
        const message = newest === null || newest === request.query.after ? null : await outbox.one(newest);
        return reply.header('cache-control', 'no-store').send({ count, newest, message: message === null ? null : { kind: message.kind, subject: nameOf(message) } });
      });

      app.get<{ Querystring: { at?: string } }>(`${DEMO_PREFIX}/choices`, { config, schema }, async (request, reply) => {
        const at = `${request.query.at ?? ''}/`;
        const all = await placesOf(request);
        const host = normalizeHost(request.host);
        const here = all.find((place) => place.host !== null && normalizeHost(place.host) === host) ?? all.find((place) => at.startsWith(place.mount));
        const picked = pickOf(request.headers.cookie);
        const offered = here === undefined || here.site ? [] : await looksOf(request, here.appKey);
        const worn = picked !== null && picked.appKey === here?.appKey ? `${picked.kind}.${picked.id}` : null;
        const answer: MarkChoices = {
          appKey: here?.appKey ?? null,
          staff: here?.staff ?? null,
          picked: offered.some((look) => look.value === worn) ? worn : null,
          looks: offered,
          sites: here === undefined ? [] : all.filter((place) => place !== here).map(({ name, href }) => ({ name, href })),
        };
        return reply.header('cache-control', 'no-store').send(answer);
      });

      app.get(DEMO_PREFIX, { config, schema }, async (request, reply) => {
        const all = await placesOf(request);
        return page(
          request,
          reply,
          (say) => say('x:demo.places.title', 'Try the sites'),
          (say) => `<h1>${escapeHtml(say('x:demo.places.title', 'Try the sites'))}</h1>
<p class="lead">${escapeHtml(say('x:demo.places.lead', 'Open one and use it as a visitor would: look around, send a form, book a time. What you send is in your own copy, and nobody else sees it.'))}</p>
<ul class="places">${all
            .map(
              (place) =>
                `<li>${place.picture === null ? '<span class="plain"></span>' : `<img src="${escapeHtml(place.picture)}" alt="" loading="lazy">`}<div><h2 dir="auto">${escapeHtml(place.name)}</h2>${place.about === null ? '' : `<p dir="auto">${escapeHtml(place.about)}</p>`}<a href="${escapeHtml(place.href)}" aria-label="${escapeHtml(say('x:demo.places.openNamed', 'Open {name}', { name: place.name }))}">${escapeHtml(say('x:demo.places.open', 'Open'))}</a></div></li>`,
            )
            .join('')}</ul>
<p class="staff">${escapeHtml(say('x:demo.places.staffLead', 'Sign in as the owner to see what your visitors sent.'))} <a href="/login">${escapeHtml(say('x:demo.mark.staff', 'Open the staff side'))}</a></p>`,
          200,
          true,
        );
      });

      app.get(`${DEMO_PREFIX}/outbox`, { config, schema }, async (request, reply) => {
        const messages = await outbox.list();
        return page(
          request,
          reply,
          (say) => say('x:demo.outbox.title', 'Outbox'),
          (say, locale) => `<h1>${escapeHtml(say('x:demo.outbox.title', 'Outbox'))}</h1>
<p class="lead">${escapeHtml(say('x:demo.outbox.lead', 'Every email and text message your demo would send is kept here for you to read. None of them is sent.'))}</p>
${
  messages.length === 0
    ? `<p class="none">${escapeHtml(say('x:demo.outbox.empty', 'Nothing yet. Place an order, book a time or sign in as a customer, then look here again.'))}</p>`
    : `<ul>${messages
        .map(
          (message) =>
            `<li><a href="${DEMO_PREFIX}/outbox/${message.id}"><b dir="auto">${escapeHtml(nameOf(message))}</b><span>${escapeHtml(ago(message.at, locale))}</span><span dir="auto">${escapeHtml(say('x:demo.outbox.toWhom', 'To {address}', { address: message.to }))}</span><span>${escapeHtml(kindOf(message, say))}</span></a></li>`,
        )
        .join('')}</ul>`
}`,
        );
      });

      app.get<{ Params: { id: string } }>(`${DEMO_PREFIX}/outbox/:id`, { config, schema }, async (request, reply) => {
        const message = await outbox.one(request.params.id);
        if (message === null) return gone(request, reply);
        return page(request, reply, () => nameOf(message), (say, locale) => {
          const meta = [
            say('x:demo.outbox.fromWhom', 'From {address}', { address: message.from }),
            say('x:demo.outbox.toWhom', 'To {address}', { address: message.to }),
            ago(message.at, locale),
            ...(message.files.length === 0 ? [] : [say('x:demo.outbox.files', 'With {files}', { files: message.files.join(', ') })]),
          ];
          const title = message.kind === 'email' ? nameOf(message) : kindOf(message, say);
          const body =
            message.kind === 'email'
              ? `<div class="paper"><iframe sandbox="${MAIL_SANDBOX}" title="${escapeHtml(title)}" srcdoc="${escapeHtml(inTabs(message.html))}"></iframe></div>`
              : `<div class="bubble" dir="auto">${linked(message.text)}</div>`;
          return `${back(say)}<h1 dir="auto">${escapeHtml(title)}</h1><p class="meta">${meta.map(escapeHtml).join('<br>')}</p>${body}`;
        });
      });
    },

    tagFor(request) {
      // These pages say it themselves.
      if (request.url.startsWith(`${DEMO_PREFIX}/`)) return Promise.resolve('');
      const locale = localeOf(request);
      let tag = tags.get(locale);
      if (tag === undefined) {
        tag = sayIn(locale).then((say) =>
          markTag(
            {
              dir: dirForLocale(locale),
              lang: bcp47(locale),
              demo: say('x:demo.mark.tab', 'Demo'),
              title: say('x:demo.mark.title', 'This is a demo'),
              body: say('x:demo.mark.body', 'Nothing you do leaves this demo. Your changes are in your own copy, which is deleted within a day.'),
              customer: customer === null ? '' : say('x:demo.mark.customer', 'To sign in as a customer, use {address}. The code arrives in the Outbox.', { address: customer }),
              outbox: say('x:demo.outbox.title', 'Outbox'),
              about: say('x:demo.mark.about', 'About this app'),
              newEmail: say('x:demo.mark.newEmail', 'New email in your Outbox'),
              newText: say('x:demo.mark.newText', 'New text message in your Outbox'),
              open: say('x:demo.mark.open', 'Read it'),
              close: say('x:demo.mark.close', 'Close'),
              skins: say('x:demo.mark.skins', 'Try a skin'),
              own: say('x:demo.mark.own', 'As set by the staff'),
              sites: say('x:demo.mark.sites', 'Other sites in this demo'),
              staff: say('x:demo.mark.staff', 'Open the staff side'),
            },
            about,
            domain,
          ),
        );
        tags.set(locale, tag);
      }
      return tag;
    },
  };
}
