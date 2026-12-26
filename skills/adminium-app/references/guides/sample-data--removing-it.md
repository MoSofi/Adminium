<!-- produced from apps/docs/src/content/docs/guides/apps/sample-data.md § Removing it; do not edit -->

# Sample data: Removing it

**Remove sample data** on the card, or **Remove it** on the banner, opens a preview first:

- **Removes** — how many sample records go, per table.
- **Kept** — the sample records you have made your own:
  - a sample record one of your own records uses is **always** kept, with the records it points at
    in turn. Removing it would break your record;
  - a sample record you edited since it was added is kept while **Keep the ones I changed** is
    ticked, which it is by default. The preview names them. Untick the box to remove them too,
    whatever state they are in.

What Adminium does by itself while the sample is in is not an edit of yours: a class that ends and
is marked taught, a total that moves, a membership's next period, a pay line. The rows it makes from
sample records alone (a mark for a sample booking) are sample records too, and go with the rest. A
row it makes for one of your own records is yours, and so is one that names somebody real only by the
address, phone number or name written in it: it stays, and the preview names the sample record it is about.

From Adminium 0.4.17 that holds for all of it: what a help desk does by itself on a sample request (a target told at
risk, a request closed after its days or handed back, a mail it sent and what became of it), a quiz handed in when its
time ran out, a time that moves because another did, a link the nightly deletion empties, and a column an update of the
app fills. Where Adminium cannot tell whether a person did something, the record stays.

What somebody makes while they [try the app as a customer](https://docs.adminium.dev/guides/take-payments/#try-an-app-as-a-customer) goes too, whoever they tried it
for: the membership or the booking, what they signed, a booking they cancelled again, and the messages Adminium
wrote about them. The person they tried it for stays. What they typed on the app's own staff screens meanwhile
stays too, a location or a price or a customer. An order or a booking typed there goes only when a test payment was
taken on it, or when it names an order, a booking or a membership the trial made. Any other may be a real one: the
preview names it among the records you changed. A record that only names the **person** who tried it (your own entry
in the team, a note about them) is yours and stays, and that person with it (Adminium 0.4.15). So does what somebody
with a real account wrote on the customer screens in those hours, when it is no part of what was tried out. The
preview says by name what goes of the trying out.

A real record keeps the sample record it uses: a member's booking keeps its class, the class's room
and teacher, and the weekly slot it came from. The class counts its bookings again without the
sample's. A slot that stays goes on making classes: switch it off when you do not want them.

**Remove** then deletes the rest in one transaction. If the database refuses a delete because
something still points at a sample record, **nothing** is removed and the message names the table.

You can press it while Adminium is still at work on the sample, a timetable being made or a round of
memberships: the removal waits until that has finished and takes those rows too. When it takes longer
than half a minute, the dialog says so and what is left goes by itself soon after. Until then it is still
sample data, never records of yours, and **Add sample data** waits for it.

When it is done:

- **The dialog lists what stayed, and why:** your own records use it, it was changed since it was added (and in which
  columns), or it belongs to a record that stays. Nothing stayed: the dialog closes (Adminium 0.4.17).
- **Kept records are yours.** They leave Adminium's list and are never treated as sample data
  again.
- **The list ends empty,** so the card reads **Not loaded** and **Add sample data** is offered
  again. Adding it again starts afresh. Where a record you changed and kept holds something only one
  record may hold (a pay code, a room and an hour), yours stands for the sample's: the sample's own is
  left out, the rows that name it name yours, and yours stays when the sample goes. A record you made
  yourself that is in the way stops the add, and the message names the table, the columns and the value.
- **Images follow their records.** An image goes to the trash in **Files** unless a kept record
  still uses it, and is deleted for good like any other
  [trashed file](https://docs.adminium.dev/guides/files/#deleting-is-not-deleting).

A message on the card says how many sample records stayed, if any.

### Rows a ledger's receipt names

A sample row that posted into an [add-on's ledger](https://docs.adminium.dev/guides/apps/postings/) is named by that
ledger's receipt, as text. **Remove sample data** keeps such a row, as it keeps one a real row
links to, and says how many it kept — unless the receipt is itself a sample row of the same
removal, when both go. The balances the kept rows feed are added up again.

Sample rows are brought in as history: creating them posts nothing and is never refused by a
ledger.
