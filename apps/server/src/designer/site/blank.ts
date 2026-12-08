// SPDX-License-Identifier: AGPL-3.0-only
/**
 * A NEW SITE, STARTED BLANK: an ordinary local app under a new key, written
 * as files the person then changes on the canvas or with the Designer.
 *
 *   manifest/app.json                 the app: no screens of its own (its
 *                                     customer side is the site)
 *   manifest/tables/messages.json     what visitors send
 *   manifest/pages/<key>-messages.json  the staff inbox of them
 *   manifest/access.json              the contact form's way in: a forms
 *                                     entry on Messages, and nothing else
 *   site/site.json                    the working copy: one page, a theme,
 *                                     and the contact form writing Messages
 *
 * Every site has at least one table and one staff page, so a new one starts
 * with these. It is not published (`site/.published/` is Publish's alone):
 * nobody sees it until the person publishes it.
 *
 * Everything here keeps to the site allow-list (`templateManifestIssues`), and
 * the form keeps to what a site form takes: limits per visitor and per name
 * or address, its words held to plain text, and the reply address taken as
 * one address. Nothing mails the visitor: whoever answers writes back
 * themselves.
 */
import { existsSync, mkdirSync, readdirSync, writeFileSync } from 'node:fs';
import { dirname, join } from 'node:path';

import { parseSite, type SiteDocument, type SiteTheme } from '@adminium/site';

import { starterParts } from '../../project/apps/scaffold-app.js';
import { appDir } from '../../project/apps/read-app.js';
import { SITE_FILE, SITE_FOLDER } from '../../sites/document.js';

/** The table a new site's contact form writes. */
export const MESSAGES_TABLE = 'messages';
/** The contact form's element id. */
export const CONTACT_FORM = 'contact-form';
/** The language a new site is written in, until the person adds others. */
const LANGUAGE = 'en';

/** Calm and readable: dark text on white, a deep green to act on (each pair reads at AA). */
const THEME: SiteTheme = {
  colors: {
    light: {
      bg: '#ffffff',
      surface: '#f6f5f2',
      'surface-2': '#ecebe6',
      fg: '#1c1b19',
      'fg-muted': '#5b5852',
      border: '#d8d5cd',
      accent: '#1f4e3d',
      'accent-fg': '#ffffff',
      'accent-2': '#8a3b12',
      'accent-2-fg': '#ffffff',
    },
  },
  fonts: { faces: [], heading: 'system-sans', body: 'system-sans' },
  radius: 'm',
  shadow: 'soft',
  density: 'm',
  scale: 'm',
};

/** The home page's words, by key. The name is the person's; the rest says what to put there. */
function words(name: string): Record<string, string> {
  return {
    'site.name': name,
    'home.title': name,
    'home.description': `Welcome to ${name}.`,
    'hero.title': name,
    'hero.lead': 'Say what you do and who it is for, in a sentence or two.',
    'hero.action': 'Get in touch',
    'contact.title': 'Get in touch',
    'contact.lead': 'Leave your name, your e-mail address and a short message. We read every one and write back.',
    'contact.name': 'Your name',
    'contact.email': 'Your e-mail address',
    'contact.message': 'Your message',
    'contact.send': 'Send',
    'contact.done': 'Thank you. Your message is with us.',
  };
}

/** A new site's document: one page with a welcome and a contact form that writes Messages. */
export function blankSiteDocument(name: string): SiteDocument {
  return {
    v: 2,
    rev: 1,
    name: 'site.name',
    defaultLanguage: LANGUAGE,
    languages: [LANGUAGE],
    home: 'home',
    pages: [
      {
        id: 'home',
        address: 'home',
        title: 'home.title',
        description: 'home.description',
        sections: [
          {
            id: 'hero',
            kind: 'section',
            style: { padding: 'xl', align: 'center', gap: 'm', textAlign: 'center' },
            children: [
              { id: 'hero-title', kind: 'text', as: 'heading', level: 1, text: 'hero.title' },
              { id: 'hero-lead', kind: 'text', as: 'paragraph', text: 'hero.lead', style: { color: 'fg-muted' } },
              { id: 'hero-action', kind: 'button', label: 'hero.action', link: { kind: 'form', form: CONTACT_FORM }, look: 'primary' },
            ],
          },
          {
            id: 'contact',
            kind: 'section',
            style: { padding: 'xl', gap: 'm', background: 'surface' },
            children: [
              { id: 'contact-title', kind: 'text', as: 'heading', level: 2, text: 'contact.title' },
              { id: 'contact-lead', kind: 'text', as: 'paragraph', text: 'contact.lead' },
              {
                id: CONTACT_FORM,
                kind: 'form',
                entry: MESSAGES_TABLE,
                fields: [
                  { column: 'name', label: 'contact.name', kind: 'text', required: true },
                  { column: 'email', label: 'contact.email', kind: 'email', required: true },
                  { column: 'message', label: 'contact.message', kind: 'long', required: true },
                ],
                submit: 'contact.send',
                done: 'contact.done',
              },
            ],
          },
        ],
      },
    ],
    theme: THEME,
    words: { [LANGUAGE]: words(name) },
  };
}

/**
 * The files of a new site, by path under its app folder. The app's own part is the starter's `app.json` with no
 * sides (its only side is "none"), and no roles: a site carries none, so the engine's own roles see its pages.
 */
export function blankSiteParts(opts: { key: string; name: string; version: string }): Record<string, unknown> {
  const { key, name } = opts;
  return {
    'manifest/app.json': starterParts({ key, name, sides: [], version: opts.version })['manifest/app.json'],
    [`manifest/tables/${MESSAGES_TABLE}.json`]: {
      ref: MESSAGES_TABLE,
      label: { 'en-US': 'Message' },
      labelPlural: { 'en-US': 'Messages' },
      keyField: 'name',
      columns: [
        { ref: 'id', type: 'int', role: 'pk' },
        { ref: 'name', type: 'text', maxLength: 80, default: '', label: { 'en-US': 'Name' } },
        // Where to write back: one address, checked as one, and mailed by nothing in the app.
        { ref: 'email', type: 'text', maxLength: 254, default: '', label: { 'en-US': 'E-mail' }, rules: { validation: { format: 'email' }, normalize: 'email' } },
        { ref: 'message', type: 'text', maxLength: 200, default: '', label: { 'en-US': 'Message' } },
        { ref: 'handled', type: 'bool', default: false, label: { 'en-US': 'Handled' } },
        { ref: 'created_at', type: 'timestamptz', role: 'created_at', default: 'now' },
      ],
    },
    // A page's ref is its address in the dashboard, shared by every app: it starts with the app's key.
    [`manifest/pages/${key}-${MESSAGES_TABLE}.json`]: {
      ref: `${key}-${MESSAGES_TABLE}`,
      template: 'page-crud',
      title: { key: `${key}.${MESSAGES_TABLE}`, fallback: 'Messages' },
      nav: { group: 'main', icon: 'inbox', order: 1 },
      bindings: { rows: MESSAGES_TABLE },
    },
    // What the contact form adds, and nothing else: no entry lets anyone read the messages.
    'manifest/access.json': {
      publicAccess: [
        {
          table: MESSAGES_TABLE,
          key: 'forms',
          methods: ['POST'],
          writable: ['name', 'email', 'message'],
          requires: ['name', 'email', 'message'],
          anonymous: { perIpHour: 20, perValue: { columns: ['name', 'email'], n: 3 }, plainText: ['name', { column: 'message', max: 200, digits: 4 }] },
        },
      ],
    },
    [`${SITE_FOLDER}/${SITE_FILE}`]: blankSiteDocument(name.slice(0, 70)),
  };
}

/** Write a new site into `apps/<key>/`, which must not hold anything yet. The paths written, under the app folder. */
export function writeBlankSite(root: string, opts: { key: string; name: string; version: string }): string[] {
  const dir = appDir(root, opts.key);
  if (existsSync(dir) && readdirSync(dir).length > 0) throw new Error(`apps/${opts.key} is not empty`);
  const parts = blankSiteParts(opts);
  const site = parseSite(parts[`${SITE_FOLDER}/${SITE_FILE}`], { profile: 'site', mode: 'write' });
  // Made here, so a problem is this file's: never a site that does not read.
  if (!site.ok) throw new Error(`a new site's document does not read: ${site.problems.map((problem) => `${problem.path} ${problem.message}`).join('; ')}`);
  const written: string[] = [];
  for (const [file, value] of Object.entries(parts)) {
    const target = join(dir, file);
    mkdirSync(dirname(target), { recursive: true });
    writeFileSync(target, `${JSON.stringify(value, null, 2)}\n`);
    written.push(file);
  }
  return written;
}
