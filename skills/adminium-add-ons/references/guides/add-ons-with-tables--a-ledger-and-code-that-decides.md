<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § A ledger, and code that decides; do not edit -->

# Add-ons that keep tables of their own: A ledger, and code that decides

An add-on may keep a [ledger](https://docs.adminium.dev/reference/manifest/#ledgers): tables Adminium writes for it inside
the save of another table's row, from rows the add-on's own code answers. The add-on thinks;
Adminium reads and writes.

The code is **one file**, a classic script with no `import` and no `require`, at most 512 KiB,
that sets `module.exports = { rows }`. `rows(input)` is called with the lines to plan, the rows
Adminium read for it (the action's `reads`), the add-on's one settings row, and the moment as
text (`now`, `today`, `zone`). It answers the rows to insert or update, any refusals, and — in
`words` mode — what is left of each line.

- **It is pure.** No clock, no randomness, no network, no timers: `Date`, `Intl`, `Math.random`,
  `fetch`, `setTimeout`, `eval` and `Function` are not there. The same input gives the same
  answer.
- **A moment is text in UTC**, `2026-05-01T06:00:00.000Z`, whichever database the rows are read from
  and whatever zone the server runs in: `now` and a date with its time in `reads`, `settings`,
  `written` or an input are spelled the same way, so the one can be taken from the other. A day is
  `2026-05-01`. (Before Adminium 0.4.17, SQLite's moments came as the server's own clock time with no
  zone.) MySQL and SQLite keep a moment as the server's clock shows it, which says the hour from two
  to three twice on one night in autumn: a server whose clock is UTC has no such night.
- **It is quick.** A call has 250 ms of computing time; a call over 50 ms is logged. Only the time
  your code computes counts, not the time a busy computer makes it wait. After two seconds by the
  clock a call is stopped either way. A call the computer kept from computing is made again at once;
  one that used up its own time has failed. The server waits on it, so a slow answer slows every
  request; code that runs out of its time three times in a row is left alone for ten seconds, in
  that database and for that question. Only calls a person makes in
  the dashboard count towards that: not those of a guest, a customer, an API key, a payment or an
  automation. One save by a guest, a customer or a public key may hand your code 800 KB at most (640 before Adminium 0.4.26),
  all its calls together: more is refused (`too-much`) before your code runs. A giving back has no
  such limit.
- **It is checked.** Every row it answers must be for a table and column the ledger's `writes`
  list, must hang under a row one of its reads returned, and is prepared, capped and settled by
  Adminium like any row. An answer that fails a check fails the save
  (`POSTING_REFUSED {reason: "planner-failed"}`) and leaves one audit row, `ledger.refused`, that
  says which check. A call that threw or ran out of its time fails the same way.
- **A row that may stand without it, does.** Where the action declares
  [`unavailable`](https://docs.adminium.dev/reference/manifest/#ledgers) and every row it asks about allows it, a save goes
  through when your code cannot be asked, and also when it was asked and failed. The save leaves a
  receipt with the state `unplanned` and none of your rows. The same goes for a giving back.
  A save by a guest, a customer or a public key that your code failed to answer is refused all the
  same, or an order too large to judge would be the one that always goes through. Say
  `unavailable.public` where such a save may stand too. (What such a person gives back always
  stands.) If a setting of yours can forbid what the
  column allows, name it in `unavailable.allow.unless`, and under it such a save is refused for
  staff as well.
  Adminium asks again by itself: about 15 seconds later, then after growing pauses, the oldest
  receipt first, each answered once. A receipt without an answer holds the later ones back for its
  first five tries, and no longer than 15 minutes after it was saved; the later receipts of the same row always wait for it. After 20 tries, or a
  week, Adminium stops asking and tells the Super Admins; the time your add-on is away, or
  switched off, does not count. A rule that cannot be asked (your add-on is switched off for its
  app, or the rule names something you do not have any more) holds back its own rows only, and the
  Super Admins are told at once why. **Studio → Add-ons** shows what waits, why, and a button that
  asks at once.
- **A save that needs all of them first says so.** A stock count is laid beside what the books say,
  so a sale still waiting would be taken off twice. An action with
  [`settledFirst`](https://docs.adminium.dev/reference/manifest/#ledgers) has what waits worked out at once, for up to four
  seconds; while some is left it is refused (`POSTING_REFUSED {reason: "rows-waiting", waiting}`)
  and may be tried again. A row that had its first five tries, or was kept more than 15 minutes ago
  and still gets no answer, or whose rule cannot be asked, does not hold it back: the save goes
  past it, and from then on Adminium does not work that row
  out by itself. In **Studio → Add-ons** a person has it worked out, or closes it because the count
  has it in it already. Both buttons are there from the 15 minutes on.
- **This is hardening, not a sandbox.** It stops mistakes, not an attacker. So the file runs only
  when its package is one this server can vouch for: bundled with this release or an earlier one
  (from add-ons 1.0.48 on, known by their exact bytes), downloaded from the catalogue, or put in
  the host's own add-on folder (`ADMINIUM_OPERATOR_ADD_ONS`). Any other
  package uploaded by hand installs, and every save that would ask its code is refused
  `add-on-unavailable` until that version is released. On a developer's own server,
  `ADMINIUM_ADD_ON_DEV_TRUST` names the add-ons whose code runs as it is.

**An uninstall lets go of holds.** When an app is removed with its tables, Adminium first gives back
every round of its rows that only holds something, by a `reverse` your code answers like any other.
A round taken for good stays as it is.

**A receipt belongs to one row, not to its number.** When an app is removed with its tables, or a new
row gets the number of one that is gone, the old receipts are set aside: the table they name gets
`~` and the receipt's id behind it (`shop:orders~812`), so they are never taken for the new row's.
They are not deleted, and your rows still point at them by `receipt_id`. A table of your own that
keeps a row's `source_table` and `source_row` is yours to look after: Adminium does not change it.

The contracts package ships a conformance suite, `postingRowsConformance`, that an add-on's own
tests run over its case table: every answer inside `writes`, a give-back that nets to zero, two
calls that agree.
