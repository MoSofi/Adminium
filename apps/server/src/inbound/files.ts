// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Where a large inbound body is kept: a sealed file in the server's file store,
 * beside every other byte Adminium stores, on whatever destination is the
 * default when it arrives.
 *
 * The core seals the bytes before they come here and opens them after, so
 * nothing written through this is readable without the address keys. No
 * `adminium_files` row is made: the event's own row says where the file is,
 * and the core removes it whenever the event's body is dropped (finish,
 * dismiss, the failed-body sweep, an erasure).
 */
import { newId } from '@adminium/meta';

import type { FileStore } from '../files/store.js';

/** Where one body's file is: what the event's row keeps. */
export interface InboundFilePlace {
  /** NULL = this server's disk. */
  destinationId: string | null;
  storageKey: string;
}

export interface InboundFiles {
  /** Writes sealed bytes, and says where they are. */
  write(sealed: Buffer): Promise<InboundFilePlace>;
  /** Reads them back whole. Throws when they cannot be read now. */
  read(place: InboundFilePlace): Promise<Buffer>;
  /** Idempotent: a file already gone is success. */
  remove(place: InboundFilePlace): Promise<void>;
}

/** The kind the file store is told, which names the key on a remote destination. */
export const INBOUND_FILE_KIND = 'inbound';

/** A place as the row keeps it, and back. Null when it is not one of ours. */
export function placeText(place: InboundFilePlace): string {
  return JSON.stringify({ d: place.destinationId, k: place.storageKey });
}

export function placeOf(text: string | null): InboundFilePlace | null {
  if (text === null) return null;
  try {
    const parsed = JSON.parse(text) as { d?: unknown; k?: unknown };
    if ((parsed.d === null || typeof parsed.d === 'string') && typeof parsed.k === 'string' && parsed.k.length > 0) return { destinationId: parsed.d, storageKey: parsed.k };
  } catch {
    // Not one of ours.
  }
  return null;
}

/** The file store as the inbound core uses it. */
export function inboundFilesOn(storage: Pick<FileStore, 'write' | 'read' | 'remove'>): InboundFiles {
  return {
    async write(sealed) {
      // A `file_` id, because the local disk takes no other key.
      const stored = await storage.write({ id: newId('file'), kind: INBOUND_FILE_KIND, filename: 'body.bin', mime: 'application/octet-stream', bytes: sealed });
      return { destinationId: stored.destinationId, storageKey: stored.storageKey };
    },

    async read(place) {
      const chunks: Buffer[] = [];
      for await (const chunk of await storage.read(place)) chunks.push(Buffer.isBuffer(chunk) ? chunk : Buffer.from(chunk as Uint8Array));
      return Buffer.concat(chunks);
    },

    remove: (place) => storage.remove(place),
  };
}
