<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Public access; do not edit -->

# Manifest spec: Public access

An `availability` entry answers free or full and never returns a row. It is `GET` only, and the
table must declare a [`capacity`](https://docs.adminium.dev/reference/manifest/#capacity) or a [`booking`](https://docs.adminium.dev/reference/manifest/#booking). On a capacity table it
answers by the limit's kind; see [Availability](https://docs.adminium.dev/reference/manifest/#availability). On a booking table it answers the
times of a day, or a strip of up to 31 days, for a kind and optionally a person; a guest is offered
only people bookable online, and is never told who. An availability entry reads no rows, so it is
never the parent another entry is [visible with](https://docs.adminium.dev/reference/manifest/#rows-visible-with-their-parent).

The install's check step lists every endpoint it will create, and warns about anything that would
stop the key working, such as the public API being off or no time zone set on the database.
