// SPDX-License-Identifier: AGPL-3.0-only
/**
 * "Landing pages in the new format": on a server with sites, what still reads
 * or writes landing pages in version 1, named so a person knows what to do.
 *
 *  - a landing pages add-on still writing version 1: update it (its pages
 *    are shown either way; its editor moves to the canvas);
 *  - an app whose shop reads pages the old way: it shows none until it is
 *    updated;
 *  - a copy of this server's own: it never updates, so it is rebuilt with
 *    the new page format (the Designer's recipe, asked in these words).
 *
 * Read from `GET /api/v1/landing/page-format`, which answers only on a server
 * with sites and to someone who manages what is installed: anything else
 * shows nothing here. Shown in Studio › Add-ons and in the canvas's landing
 * mode (`only="apps"`, since an add-on drawn on the canvas writes the new
 * format already).
 */
import { Alert } from '@adminium/ui';
import { useQuery } from '@tanstack/react-query';

import { api } from '../../app/api.js';
import { t } from '../../i18n/t.js';

export interface PageFormatNotes {
  addOns: { key: string; name: string; installId: string; version: string; connectionId: string | null }[];
  apps: { key: string; name: string; installId: string; address: string; copy: boolean; why: 'contract' | 'asked' }[];
}

export const pageFormatQuery = {
  queryKey: ['landing', 'page-format'] as const,
  queryFn: async () => (await api.get<{ data: PageFormatNotes }>('/api/v1/landing/page-format')).data,
  retry: false,
  staleTime: 60_000,
};

/** The lines to show, in order: add-ons to update, apps to update, copies to rebuild. */
export function pageFormatLines(notes: PageFormatNotes, only?: 'apps'): string[] {
  const lines: string[] = [];
  if (only !== 'apps') {
    for (const addOn of notes.addOns) {
      lines.push(t('studio:pageFormat.addOn', '{name} still writes its pages in the old format. Update it to edit them on the canvas; visitors see them either way.', { name: addOn.name }));
    }
  }
  for (const app of notes.apps.filter((one) => !one.copy)) {
    lines.push(t('studio:pageFormat.app', '{name} shows no landing pages in its shop until it is updated.', { name: app.name }));
  }
  for (const app of notes.apps.filter((one) => one.copy)) {
    lines.push(
      t('studio:pageFormat.copy', '{name} is your own copy: it shows no landing pages in its shop until it is rebuilt with the new page format. Ask the Designer: “Move this copy to the new page format”.', {
        name: app.name,
      }),
    );
  }
  return lines;
}

export function PageFormatNote({ only }: { only?: 'apps' }) {
  const { data } = useQuery(pageFormatQuery);
  const lines = data === undefined ? [] : pageFormatLines(data, only);
  if (lines.length === 0) return null;
  return (
    <Alert tone="warn" data-part="page-format-note" title={t('studio:pageFormat.title', 'Landing pages in the new format')}>
      <ul className="flex list-disc flex-col gap-1 ps-5">
        {lines.map((line) => (
          <li key={line}>{line}</li>
        ))}
      </ul>
    </Alert>
  );
}
