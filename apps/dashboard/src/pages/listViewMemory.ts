// SPDX-License-Identifier: AGPL-3.0-only
/**
 * What each page's list last showed (`listView.ts`), for the life of the app. Apart from `listView.ts` because the
 * page renderer, which is in the first paint, reads it, while the list itself and its filters load with the page.
 */
import type { PageAssistantView } from '../shell/PageActionsProvider.js';

const lastListView = new Map<string, PageAssistantView>();

/** Keep what a page's list last showed, without the ticks: a selection does not outlive the list. */
export function rememberListView(pageId: string, view: PageAssistantView): void {
  const { selectedIds: _ticks, ...rest } = view;
  lastListView.set(pageId, rest);
}

export function rememberedListView(pageId: string): PageAssistantView {
  return lastListView.get(pageId) ?? {};
}
