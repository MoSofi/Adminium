// SPDX-License-Identifier: AGPL-3.0-only
/** The person takes back a request nobody has approved yet. Its days return at once. */
import { assertSeen, daysOfRequest, movedRefusal, notAllowed, releaseDays, replayTypes, type VerbHandler } from './shared.js';

export const cancel: VerbHandler = async (call) => {
  assertSeen(call);
  if (call.byId !== call.person.id) throw notAllowed(call);
  if (call.before['status'] !== 'pending') throw movedRefusal();
  await releaseDays(call, await daysOfRequest(call), 'cancelled');
  await replayTypes(call, [call.type.id]);
  return { event: 'cancelled', asRole: 'person', tell: 'cancelled' };
};
