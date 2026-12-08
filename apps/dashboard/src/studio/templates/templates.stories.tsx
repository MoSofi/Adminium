// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Studio › Templates' cards, for the VRT: where the Designer runs (Remix), and where it doesn't ("Remix needs
 * Adminium Designer" with the command). A card without a picture or a demo is among them. Nothing reads a server.
 */
import type { ReactNode } from 'react';

import { TemplateCard } from './TemplatesPage.js';
import type { ListedTemplate } from './templatesApi.js';

// Plain CSF objects: Storybook needs no types, and the dashboard does not depend on Storybook.
const meta = { title: 'Studio/Templates' };
export default meta;

const SAMPLES: readonly ListedTemplate[] = [
  { key: 'template-pizzeria', version: '1.0.0', name: { en: 'Pizzeria' }, tagline: { en: 'A menu from a table, opening hours and a booking request.' }, author: { name: 'Adminium' }, languages: ['en', 'de'], shots: [], page: 'https://adminium.dev/marketplace/templates/template-pizzeria/', demo: 'https://demo.adminium.dev/template-pizzeria/' },
  { key: 'template-salon', version: '1.2.0', name: { en: 'Salon' }, tagline: { en: 'Services with prices, a team page and appointment requests.' }, author: { name: 'Adminium' }, languages: ['en'], shots: [], page: 'https://adminium.dev/marketplace/templates/template-salon/', demo: 'https://demo.adminium.dev/template-salon/' },
  { key: 'template-corner-cafe', version: '1.0.0', name: { en: 'Corner Café' }, tagline: { en: 'Collect a stamp with every cup. The tenth one is on us.' }, author: { name: 'Halden Studio' }, languages: ['en'], shots: [], page: 'https://adminium.dev/marketplace/templates/template-corner-cafe/' },
];

function Grid({ canRemix }: { canRemix: boolean }): ReactNode {
  return (
    <ul className="m-0 grid w-full max-w-[1040px] list-none items-start gap-4 bg-bg p-4 sm:grid-cols-2 xl:grid-cols-3">
      {SAMPLES.map((template) => (
        <li key={template.key} className="min-w-0">
          <TemplateCard template={template} canRemix={canRemix} busy={false} onRemix={() => undefined} />
        </li>
      ))}
    </ul>
  );
}

export const WithDesigner = { tags: ['vrt'], render: (): ReactNode => <Grid canRemix /> };
export const WithoutDesigner = { tags: ['vrt'], render: (): ReactNode => <Grid canRemix={false} /> };
