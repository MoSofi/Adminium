// SPDX-License-Identifier: AGPL-3.0-only
/**
 * The mail channel's names, with nothing imported: the request log's scrubber
 * reads them, and it sits below everything else.
 */

/** The channel's name: its door's path segment and its rows' `channel`. */
export const MAIL_INBOUND_CHANNEL = 'mail';

/** The sources that call the door. The request log keeps these names readable and hides what follows. */
export const MAIL_DOOR_SOURCES = ['resend'] as const;
