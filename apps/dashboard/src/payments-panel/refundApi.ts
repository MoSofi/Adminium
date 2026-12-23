// SPDX-License-Identifier: MIT
/**
 * The refund dialog's transport, apart from `paymentPanelApi.ts`: the record
 * page imports that file to learn whether a record has a Payment panel, and
 * this only ever loads with the panel or the dialog.
 */
import { api } from '../app/api.js';
import type { PanelRefund } from './paymentPanelApi.js';

/** What the refund dialog needs: what may still be refunded, where it goes back to, or why it cannot be now. */
export interface RefundPreview {
  label: string;
  provider: string;
  test: boolean;
  taken: string;
  currency: string;
  refundable: string;
  paidWith: string | null;
  refusal: { code: string; message: string } | null;
  /** Refunded in its app, where its refund rows are kept: the app, and the staff screen a refund is made on. */
  inApp?: { app: string | null; openIn: string | null } | null;
  /** What is left, sent back with the refund: one made meanwhile refuses it. Absent from an older server. */
  seen?: string;
  /** How much is owed back; null for nothing, or nothing any more. */
  owed?: string | null;
  /** The latest refund given, or on its way. */
  given?: PanelRefund | null;
}

/** How the dialog reaches the server: the dashboard's own session, or (on an app's screen) the kit's. */
export interface RefundClient {
  /** `owed`: asked because a refund is owed. */
  preview(attemptId: string, owed?: boolean): Promise<RefundPreview>;
  request(input: RefundInput): Promise<{ refund: PanelRefund; fresh: boolean }>;
}

export const REFUND_REASONS = ['requested_by_customer', 'duplicate', 'fraudulent', 'other'] as const;
export type RefundReason = (typeof REFUND_REASONS)[number];

export interface RefundInput {
  attemptId: string;
  amount: string;
  reason: RefundReason;
  note: string | null;
  /** Minted at the confirm step: the same key again is the same refund. */
  key: string;
  seen?: string;
  owed?: boolean;
}

export async function fetchRefundPreview(attemptId: string, owed = false): Promise<RefundPreview> {
  return (await api.get<{ data: RefundPreview }>(`/api/v1/payments/attempts/${encodeURIComponent(attemptId)}/refund${owed ? '?owed=1' : ''}`)).data;
}

export async function requestRefund(input: RefundInput): Promise<{ refund: PanelRefund; fresh: boolean }> {
  return (await api.post<{ data: { refund: PanelRefund; fresh: boolean } }>('/api/v1/payments/refunds', input)).data;
}

/** The dashboard's own client. */
export const DASHBOARD_REFUNDS: RefundClient = { preview: fetchRefundPreview, request: requestRefund };
