// SPDX-License-Identifier: MIT
/**
 * The entry of the pages a stranger sees at `/x/`: which page this is, which
 * language and theme, then the page (a form's, a live chat's window, or a
 * landing page, light only, in the language the server wrote on it). The
 * engine's words are loaded before the first render, so nothing is drawn in
 * one language and redrawn in another; the install's accent comes with the
 * form or the chat.
 */
import { StrictMode } from 'react';
import { createRoot } from 'react-dom/client';
import { I18nProvider } from '@adminium/i18n/react';

import { applyDirection, XApp } from './XApp.js';
import { routeOf } from './route.js';
import { initXWords, languageOfTag, X_LANGUAGES, xLocaleFor } from './words.js';
import './x.css';

function theme(): void {
  const dark = window.matchMedia?.('(prefers-color-scheme: dark)');
  const apply = (): void => {
    document.documentElement.dataset['theme'] = dark?.matches === true ? 'dark' : 'light';
  };
  apply();
  dark?.addEventListener?.('change', apply);
}

async function start(): Promise<void> {
  const route = routeOf(window.location.pathname, window.location.search, document.querySelector('meta[name="adminium-site"]') !== null);
  // A frame is the website's page: its own background shows round the card, light. A chat's window
  // keeps the document light too, and paints its own theme on itself (`chat/ChatApp.tsx`).
  // A landing page and a site are light only, as their owner sees them in the editor.
  if (route.frame || route.kind === 'chat' || route.kind === 'page' || route.kind === 'site') document.documentElement.dataset['theme'] = 'light';
  else theme();
  // A landing page's language is its own: the server wrote it on the document with its direction (`x-door/head.ts`).
  const own = route.kind === 'page' && document.documentElement.hasAttribute('dir') ? document.documentElement.getAttribute('lang') : null;
  const locale = xLocaleFor(own ?? route.lang, navigator.languages ?? [navigator.language]);
  const language = X_LANGUAGES.find((one) => one.id === locale) ?? languageOfTag('en-US');
  applyDirection(language);
  const i18n = await initXWords(locale);
  const container = document.getElementById('x-root');
  if (container === null) return;
  // A chat's window, a landing page, a site, the connect page, a status page and the tablet at the door are chunks of their own: a form's page never loads any.
  const page =
    route.kind === 'chat'
      ? await import('./chat/ChatApp.js').then(({ ChatApp }) => <ChatApp route={route} />)
      : route.kind === 'page'
        ? await import('./pages/LandingApp.js').then(({ LandingApp }) => <LandingApp route={route} />)
        : route.kind === 'site'
          ? await import('./sites/SiteApp.js').then(({ SiteApp }) => <SiteApp route={route} />)
        : route.kind === 'connect'
          ? await import('./connect/ConnectApp.js').then(async ({ ConnectApp, addConnectWords }) => {
              await addConnectWords(i18n, language.tag);
              return <ConnectApp />;
            })
        : route.kind === 'status'
          ? await import('./status/StatusApp.js').then(async ({ StatusApp, addStatusWords }) => {
              await addStatusWords(i18n, language.tag);
              return <StatusApp lang={route.lang} />;
            })
        : route.kind === 'pin'
          ? await import('./pin/PinApp.js').then(async ({ PinApp, addPinWords }) => {
              await addPinWords(i18n, language.tag);
              return <PinApp lang={route.lang} />;
            })
          : <XApp route={route} />;
  createRoot(container).render(
    <StrictMode>
      <I18nProvider i18n={i18n}>{page}</I18nProvider>
    </StrictMode>,
  );
}

void start();
