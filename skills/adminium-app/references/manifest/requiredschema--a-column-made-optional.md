<!-- produced from apps/docs/src/content/docs/reference/manifest.md § requiredSchema — A column made optional; do not edit -->

# Manifest spec: requiredSchema — A column made optional

### A column made optional

A new version may let a column of the app's own table be empty that the version before required
(`"nullable": true` where it had none, often with [`requiredWhen`](https://docs.adminium.dev/reference/manifest/#column-rules) to ask for it only
on a condition). The update makes the column nullable in the database before it writes the new
version's rules, and the update's review lists it ("may be left empty again"), beside its other
changes to the tables. It loses nothing and changes no value. Only on a table the app made itself
and its installed version declared; never on a table it took over or shares, never a key, and
never the other way: an update makes no column required. A column the installed version already
let be empty that the table keeps `NOT NULL` (someone made it so by hand) stays as it is, and the
review says so. An update that stopped at its rules on an older Adminium (`"email" is never empty
already`) finishes when it is run again. Needs Adminium 0.3.87.
