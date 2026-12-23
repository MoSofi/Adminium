<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access — A caller names only rows they may see; do not edit -->

# Manifest spec: Public access — A caller names only rows they may see

### A caller names only rows they may see

A row a caller writes often points at another one: the post they report, the course they enrol on.
In an app whose `minAdminiumVersion` is 0.4.14 or later, every such value is a row that an entry
with `GET` on the same key shows this caller: its `filters`, whose rows it lists (`claimedBy`,
`heldBy`), its parent (`visibleWith`) and what it is open for (`holds`) are all asked. This holds for
a create, a change, a replace and a batch, and there is no word to write for it.

- A row they may not see gets the answer of a row that does not exist: `400`
  `PUBLIC_WRITE_REFUSED`, with the `column` and the `reason` `not-offered` (a batch says neither).
- A change is asked about what it names anew. A row may keep what it names already, also when its
  owner may no longer see it.
- A column whose table no entry of the key reads takes no value at all from a caller. The manifest
  check warns of each: add an entry that reads the table, or take the column out of `writable`. The
  table people sign in by shows each person their own row alone, so it is no way to name others.
- On a new row, a column whose rows the entry's own gate says (`holds.via`, or the `row` every one of
  its sources matches) is judged by the gate. Where a source opens every row, as for a host, the
  column is asked like any other.
- An entry opened by a code (`unlockBy`) shows the rows whose code was typed, and a row a person
  names by its number counts as shown when that entry would open it: naming one tells that it exists.
  Keep such numbers out of what a caller writes where that matters.

An app written for an older Adminium is asked this on a create with rows below it, one with a retry
key (`clientKey`) or the other order words, and one seen with a parent. Where an entry names rows open
only to people who hold something, the check says how to have it asked.
