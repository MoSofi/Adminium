// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Markdown as text with its headings and marks told apart: no preview, no
 * nested languages. Its own module so its parser is fetched only with the
 * first Markdown file opened (`languages.ts`).
 */
import { defineLanguageFacet, Language } from '@codemirror/language';
import { parser as markdownParser } from '@lezer/markdown';

export const markdownLanguage = new Language(defineLanguageFacet(), markdownParser, [], 'markdown');
