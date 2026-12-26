<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Add-on manifests — The price question; do not edit -->

# Manifest spec: Add-on manifests — The price question

### The price question

An add-on that keeps offers declares `addOn.adjuster` and provides the contract `price-adjust`
(`provides: [{ "contract": "price-adjust", "version": 1, "server": "dist/server.js" }]`). Adminium
reads what the adjuster names, asks the add-on's code, and writes the answer. From Adminium 0.3.19.

| Field | Rule |
|---|---|
| `offers` | Up to 6 reads of the add-on's own tables, in order: `{ "as", "table", "by": [{ "column", "from" }], "where"?, "limit"? }`. `from` is `now`, `input.codes` (the keys of the code rows the typed codes found), `setting.<name>` or `<as>.<column>` of an earlier read. The first read's table is the table of offers. |
| `codes` | `{ "table", "column", "where"?, "reserved"? }`: discount codes. `reserved`: 1–8 words of 2–4 capital letters no discount code may start with (a voucher's and a gift card's routing words). |
| `vouchers` | `{ "table", "column", "prefixes", "held"?, "unheld"? }`: vouchers and packs, found by the typed text with its prefix cut (`VC-`). `held`: the column that names a voucher's holder, who may type `held:<key>` instead of the code (0.3.71). `unheld`: the vouchers with no holder that staff may name the same way (0.4.17), see below. |
| `applied` | Where Adminium keeps what was applied: `table`, `source` (`table`, `row`, `line`), `columns` (`offer`, `code`, `voucher`, `name`, `kind`, `amount`, `reason`, `typed`, `at`). |
| `person` | Optional, read only for a proved customer: `groups` (`table`, `member`, `group`, and `active?`: a yes/no column; a row whose `active` says no keeps a person who left the group out of it — needs Adminium 0.4.0), `uses` (`table`, `customer`, `offer`, `state`, `counted`), `orders?`. |
| `ceilings` | Optional: `{ "table", "role", "maxPercent", "maxAmount", "comp"? }` — what each role may take off by hand. |
| `customerKey` | `"hash"`: a customer reaches the add-on as a keyed hash, never as an address. |

The codes and the vouchers are two tables. A discount code written with a reserved start is refused
(`VALIDATION_FAILED`, the code column `reserved`), whichever way it is written; a code Adminium
makes for that column never has one.

**A voucher with no holder, at the desk.** A guest who gave a phone number alone holds a voucher that
names no address, and a till that never shows a code has nothing to type. `unheld` says which of
those vouchers staff may name by their key:

```json
"vouchers": { "table": "vouchers", "column": "code", "prefixes": ["VC-"], "held": "holder_key",
  "unheld": { "where": [
    { "column": "points_member_id", "set": true },
    { "column": "holder_forgotten", "eq": false } ] } }
```

`where` takes 1–4 conditions, and a row meets all of them: a column equal to a value (`eq`), one of
several (`in`), or filled in (`"set": true`). It works for a signed-in member of staff whose role
reads that very row of the vouchers table; the code itself may stay hidden from them (`readable`).
A visitor, an API key and an automation never can, and a voucher that has a holder keeps its rules.
Every other case is the answer an unknown code gets, so trying keys says nothing. A voucher an
order already took stays on it, whoever changes the order next; a code moved to another order is
judged again, for whoever moves it. Left out, no voucher without a
holder is found by its key. Needs Adminium 0.4.17.
