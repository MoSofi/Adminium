// SPDX-License-Identifier: MIT
/**
 * THE DOCUMENTS SWEEP: `retention.documentsDays` deletes an issued document's
 * bytes and what it printed once it is older than the setting. Empty (the
 * default) keeps them for good, and this does nothing.
 *
 * The row stays, without a word of whoever it was for. It is the register of
 * what was issued and which number it took, so a number is never given twice:
 * its kind, number, day, currency and amounts, the row it was made of, and
 * when it was cleared. One that has no bytes (they went before its words did,
 * or it was never drawn) is cleared just so. The bytes go first and the row's
 * words after, as the files sweep does: a failure
 * leaves a row that is tried again tomorrow, never bytes nothing points at. A
 * held person's documents are passed over, and an original stays until the
 * years the law asks for are over, whatever the setting says.
 */
import { documentsRepo, filesRepo, originalDuesRepo, originalKeptUntil, refIsHeld, type HeldKeys, type MetaDb } from '@adminium/meta';

import type { FileStore } from '../files/store.js';

const DAY_MS = 86_400_000;
const PAGE = 100;

/** Longer than any original is kept for the law. */
const OWED_DAYS = 10 * 366;

export interface DocumentsSwept {
  cleared: number;
  failed: number;
}

export async function sweepDocuments(deps: { meta: MetaDb; storage: Pick<FileStore, 'remove'>; log?: { warn: (object: unknown, message: string) => void } | undefined }, at: number, days: number | null, held: HeldKeys): Promise<DocumentsSwept> {
  const out: DocumentsSwept = { cleared: 0, failed: 0 };
  if (days === null) return out;
  // What an original was never made of, past every year it could be asked for.
  await originalDuesRepo(deps.meta).forgetBefore(at - OWED_DAYS * DAY_MS);
  const documents = documentsRepo(deps.meta);
  const files = filesRepo(deps.meta);
  // What stays (held, or whose bytes would not go) stays first in the order, so the next page starts past it.
  let passed = 0;
  for (;;) {
    const page = await documents.listExpiredBefore(at - days * DAY_MS, PAGE, passed);
    if (page.length === 0) return out;
    for (const document of page) {
      // By the row it names: a document keeps its own form of the key (`id=7`), and a hold the record's (`7`).
      if (refIsHeld(held, document.entity) || (document.original !== null && originalKeptUntil(document.renderedAt ?? document.createdAt) > at)) {
        passed += 1;
        continue;
      }
      try {
        for (const id of [document.fileId, document.htmlFileId]) {
          if (id === null) continue;
          const file = await files.findById(id);
          if (file === null) continue;
          await deps.storage.remove(file);
          await files.purge(file.id);
        }
        await documents.clear(document.id, at);
        out.cleared += 1;
      } catch (error) {
        passed += 1;
        out.failed += 1;
        deps.log?.warn({ err: error, documentId: document.id }, 'could not remove a document’s bytes');
      }
    }
    if (page.length < PAGE) return out;
  }
}
