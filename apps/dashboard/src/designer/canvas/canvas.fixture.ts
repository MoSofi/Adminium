// SPDX-License-Identifier: AGPL-3.0-only
/** A small landing page for the canvas's tests and stories, through the version 1 converter as an opened v1 row is. */
import { siteFromV1, type SiteDocument, type V1Page } from '@adminium/site';

export const SAMPLE_V1: V1Page = {
  v: 1,
  title: 'Pepperwell Pizza',
  description: 'Wood-fired pizza on the corner.',
  blocks: [
    { id: 'hero', kind: 'hero', heading: 'Wood-fired since this spring', text: 'Slow dough, hot oven, a table for you on Sundays.', button: { label: 'Book a table', link: { kind: 'url', href: 'https://example.com/book' } } },
    { id: 'menu', kind: 'heading', text: 'Our menu' },
    { id: 'about', kind: 'text', text: 'Margherita, Marinara and Funghi, every day.' },
    { id: 'faq', kind: 'questions', title: 'Questions', items: [{ question: 'Do you deliver?', answer: 'Not yet.' }], milo: true },
  ],
};

export function sampleLanding(): SiteDocument {
  return siteFromV1(SAMPLE_V1, { profile: 'landing', language: 'en' });
}
