<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A self-made app — `payments`; do not edit -->

# Manifest spec: A self-made app — `payments`

| Call | What it answers |
|---|---|
| `GET /api/v1/public/payments/available` (`client.payments.available()`) | `{ "online" }`: true only while someone who manages payments has switched the app on, a payment service is live and customers can reach the pay address. Show **Pay now** only then; otherwise the screens read as they always did. `test: true` while someone who manages payments rehearses the checkout on this address (show the TEST band). |
| `POST /api/v1/public/payments/start` with `{ "ref", "id" }` (`client.payments.start(ref, id)`) | `{ "payUrl" }`: the pay link of a record the visitor can read through the entry `ref`. A proof is owed (`pay-start`; the client solves it). A record the visitor cannot read is `404 PUBLIC_REF_NOT_FOUND`, as for a read; one that cannot be paid now is `409 PUBLIC_PAY_REFUSED` with `params.reason` `off`, `not-payable`, `nothing-due` or `not-now`. The amount is always the record's own. |
| `GET /api/v1/public/payments/state?ref=…&id=…` (`client.payments.state(ref, id)`) | `{ "state", "test"? }`: how the record's newest online payment stands, for the customer who comes back from the pay page. Read through the entry `ref` as a start is, with the same `404`. `none` (no payment was started online), `open` (a checkout is open at the service, which has not said yet: show "Checking your payment…" and ask again), `confirming` (the bank is confirming it, which some ways take days for: say so, and not to pay again), `paid` (the money arrived; read the record again for what it now says), `failed` (it did not finish; nothing was taken) or `expired` (the time to pay on the service's page ran out; nothing was taken). `test: true` for a rehearsal's test payment. One word and nothing else: no amount, no service, no id, nothing of the customer. Never kept by a browser or a cache. Adminium 0.3.61 and later. |

All three are limited as every public call is (`429 PUBLIC_RATE_LIMITED`). A payable's `returnTo`
is where the pay page's **Back to …** sends the customer; it carries no token, so the screen there
finds the record by the customer's own session or claim, then asks `state`.
