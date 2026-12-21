<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A place booked by what a person holds; do not edit -->

# Manifest spec: requiredSchema — A place booked by what a person holds

| Route | What it does |
|---|---|
| `GET /api/v1/public/book/<ref>/<class key>` | What the person holds for the class, the best first, what a cancel costs, the spots taken. |
| `POST /api/v1/public/book/<ref>/<class key>` | Books: `{ "key", "way"?, "id"?, "spot"?, "total"? }`. `201` made, `200` for the same key again or a late cancel taken back. A price answers with `payUrl`. |
| `POST /api/v1/public/book/<ref>/<class key>/cancel` | `{ "accept": "free" \| "late", "reasonToShow"?: true }`. `free` never costs anything: past the moment it is refused as `late`, with what would be lost. |
| `GET /api/v1/public/book/<ref>/mine` | The coming bookings, and what pays for each. |

A guardian names the child in `x-adminium-public-for`. A refusal is `409 PUBLIC_BOOK_REFUSED` with
`params.reason`: `closed`, `started`, `person`, `booked`, `rules`, `blocked`, `owes`, `age`,
`age-unknown`, `overlap`, `opens`, `nothing`, `no-membership`, `starts`, `ends`, `cover`, `week`,
`month`, `no-pack`, `pack-cover`, `pack-from`, `pack-ends`, `used-up`, `pack`, `not-sold`, `minor`,
`pays-off`, `held`, `not-free`, `ask`, `full`, `spot-needed`, `spot`, `spot-taken`, `total`, `late`,
`key`, `not-booked` or `paying`. A holding that is not theirs is answered as one that does not exist,
and somebody else's debt as `ask`. In the public client: `book.sheet`, `book.place`, `book.cancel`,
`book.mine`.

**The desk's door** is `GET` and `POST /api/v1/data/<connection>/<table>/book`, `…/book/cancel` and
`…/book/spot`, for a role that may create bookings, on a class it reaches; the person by key when it
reaches them, or by their exact address. It has every place, waits for no opening, and books until
the class is over. A refusal is `409 BOOK_REFUSED` with the same reasons.
