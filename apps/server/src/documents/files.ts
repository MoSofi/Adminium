// SPDX-License-Identifier: MIT
/**
 * THE FILES OF ONE DOCUMENT, and which of them a mail carries.
 *
 * A PDF, its HTML print copy, and beside an original the file a program
 * reads: the XML of an e-invoice. The add-on says of each file whether a mail
 * carries it, for each customer anew, so the answer is kept with the document
 * (`subject.notMailed`): an original goes out months later as it did first.
 */
import type { DocumentRow } from '@adminium/meta';

/** Everything an add-on draws, and how it is kept. The type is ours: what an add-on calls its XML decides nothing. */
export const DOCUMENT_FILE_FORMATS = ['html', 'pdf', 'xml'] as const;
export type DocumentFileFormat = (typeof DOCUMENT_FILE_FORMATS)[number];

export const XML_MIME = 'application/xml';

type Files = Pick<DocumentRow, 'fileId' | 'htmlFileId' | 'xmlFileId'>;

/** Every file a document has. */
export const filesOf = (row: Files): string[] => [row.fileId, row.htmlFileId, row.xmlFileId].filter((id): id is string => id !== null);

/** What is written down of a draw's files that no mail carries; nothing where each may go. */
export function notMailedOf(produced: readonly { format: string; mailed?: unknown }[]): { notMailed?: string[] } {
  const kept = produced.filter((one) => one.mailed === false).map((one) => one.format);
  return kept.length === 0 ? {} : { notMailed: kept.sort() };
}

/** The files a mail carries: the PDF, or the HTML where there is none, and the XML beside it, less what the add-on keeps out. Never none where there is one. */
export function mailedFilesOf(row: Files & Pick<DocumentRow, 'subject'>): string[] {
  const said = row.subject?.['notMailed'];
  const out = new Set(Array.isArray(said) ? said : []);
  const [format, page] = row.fileId === null ? ['html', row.htmlFileId] : ['pdf', row.fileId];
  const going = [...(page === null || out.has(format) ? [] : [page]), ...(row.xmlFileId === null || out.has('xml') ? [] : [row.xmlFileId])];
  return going.length > 0 ? going : [page ?? row.xmlFileId].filter((id): id is string => id !== null);
}
