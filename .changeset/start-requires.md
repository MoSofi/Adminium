---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

An app that decides who may join can ask for its own answer before anybody pays: `"startRequires": { "table": "admissions", "by": "person_id", "where": [{ "column": "let_in_at", "empty": false }] }` on its memberships. Until such a row names the person (the child, where a guardian joins for one), joining, a free trial, a change of plan, resuming, taking a cancel back and accepting a new price are refused with the reason `not-admitted`, before anything is made or sent to a payment service. A pay link asks again each time its page opens. A first payment made on a payment service's page left open by somebody who was put out meanwhile opens nothing: the membership ends, the money goes back by itself and the payment managers are told. Cancelling, withdrawing and paying a period already owed never ask. `available()` answers `admitted`, so a page can show the join button only to people who may use it.
