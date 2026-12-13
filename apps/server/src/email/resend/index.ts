// SPDX-License-Identifier: AGPL-3.0-only
/**
 * Mail a Resend account receives: read through Resend's API on the mail
 * channel's minute, and at once when Resend's signed webhook says it arrived.
 * Joined to the mail channel as its `resend` source (`wiring.ts`).
 */
export { createResendAlerts, RESEND_PAGE } from './alerts.js';
export { createResendApi, RESEND_API_ORIGIN, RESEND_FAILURES, ResendFailure, type ReceivedEmail, type ReceivedListItem, type ResendApi, type ResendApiDeps, type ResendAuthentication, type ResendFailureCode } from './api.js';
export { RESEND_KEY_SALT, resendKey } from './key.js';
export { resendRoutes, type ResendRoutesDeps } from './routes.js';
export { createResendService, ResendGoneError, ResendInputError, type ResendConnectResult, type ResendHealth, type ResendService, type ResendView, type ResendWebhookState } from './service.js';
export {
  createResendSource,
  RESEND_AUTH_HEADER,
  RESEND_FETCH_MAX,
  RESEND_GMAIL_CODE_MS,
  RESEND_KEEPS_MS,
  RESEND_LIST_PAGES,
  RESEND_MESSAGE_MAX,
  RESEND_POLL_MS,
  RESEND_SOURCE,
  RESEND_WINDOW_WARN_MS,
  resendAuthLine,
  resendAuthOf,
  withoutResendAuth,
  type ResendAlert,
  type ResendSource,
} from './source.js';
export { createResendStore, RESEND_ERRORS, RESEND_HOLDS, ResendConflictError, type ResendRow, type ResendStore } from './store.js';
export { SVIX_TOLERANCE_MS, svixRefusal, svixSecretBytes, svixSign, type SvixRefusal } from './svix.js';
export { createResendWiring, type ResendWiring, type ResendWiringDeps } from './wiring.js';
