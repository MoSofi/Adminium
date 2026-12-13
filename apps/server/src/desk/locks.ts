// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The names a desk's writers queue on. Every write to a ticket's thread, its
 * state or its clocks holds its ticket's name, so two of them (a reply and the
 * bounce of the one before, two mails at once) run one after the other. A mail
 * that may open a ticket holds its sender's name first, so two mails from one
 * person can't both open one.
 */
import type { NamedLock } from '../crud/capacity/locks.js';

export const ticketLock = (connectionId: string, ticketId: unknown): NamedLock => ({ name: `desk|${connectionId}|ticket|${String(ticketId)}`, busy: 'WRITE_CONFLICT' });

/** A sender, by the digest of their address. */
export const senderLock = (connectionId: string, addressKey: string): NamedLock => ({ name: `desk|${connectionId}|sender|${addressKey.slice(0, 32)}`, busy: 'WRITE_CONFLICT' });
