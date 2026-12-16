---
"@adminium/public-client": patch
"@adminium/server": patch
---

An app's own screens can now take memberships through the public client: `client.memberships` reads the plans and the ways open, joins (with its human check), answers what the signed-in person holds and runs each of their actions on it — pay, cancel, take a cancel back, the card page, a change of plan, joining from a trial, withdrawal — and sends the cancel form for anyone. `memberships.preview` answers what an upgrade at once charges today before the member confirms it (`POST /api/v1/public/memberships/preview`): the payment service's own figure where it can say, else Adminium's sum over the paid period running now. The client also knows the `PUBLIC_MEMBERSHIP_REFUSED` and `PUBLIC_NOT_HOLDING` refusals.
