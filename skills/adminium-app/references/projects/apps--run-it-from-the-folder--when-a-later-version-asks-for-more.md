<!-- produced from apps/docs/src/content/docs/projects/apps.md § Run it from the folder — When a later version asks for more; do not edit -->

# An app in your project: Run it from the folder — When a later version asks for more

### When a later version asks for more

`publicAccess: true` is the yes for what the app asks for when it is first given access. The start
log lists what it opened. A later version that shows visitors more, lets them fill in more, drops a
check or adds a new entry is put in **without the more**: the entries that were allowed go on
working as they were, narrower than the new `access.json` asks. What an app stops asking for is
taken off at once, with nobody asked.

Entries are compared by what they say, not by their place in the file: a new entry put in before the
others asks for itself alone. Where a new entry takes the place of an old one:

- **It shows no more, and asks a stronger sign-in** (a proved mailbox in place of a code and a
  number): it takes effect at once, and nobody is asked.
- **It would let visitors do more**: it waits for the yes, and the old one goes on under its old
  terms until then. The yes puts the new one in its place. This holds only for an entry that you
  replace by another in the same deploy. An entry you take out closes at once, whatever else of the
  same table waits.
- **It cannot be told which new entry takes the old one's place**, because several would fit, or none
  shows the same rows: the old one closes and the new ones wait for the yes.
- **The new version no longer has the sign-in the old one was opened through**: the old one cannot go
  on. It is closed until the yes.

The start log and the app's page name each entry that was closed, and why.

What waits stands in the start log, a line for each entry, at every start until somebody says yes:

```
App "repairs" asks for more public access than was allowed, and it is NOT open. What was allowed goes on as it was. It waits for a yes:
  - new: GET notices (shows id, body)
  - more: "repairs_requests" would let visitors write handled
  To allow exactly this: on the app's page (Admin → Apps → Public access), or with apps.repairs.publicAccessCode: 'k7mw-3hd9-qx2p' in adminium.config.ts and a restart.
```

When another entry waits to take the place of an old one, the log goes on with what holds until then:

```
Until then these go on as before, and a yes puts the new ones in their place:
  - …
These are CLOSED until then, because this version no longer has the sign-in or the list they were opened through:
  - …
These are CLOSED, because this version has them no more and it cannot be told which new one takes their place:
  - …
These are CLOSED, because this version has them no more:
  - …
```

There are two ways to allow it:

- **On the app's page.** The **Public access** card under **Admin → Apps** shows the same list with
  **Allow this public access**. It needs the permission to manage API keys and opens at once.
- **In the config.** Put the code into `apps.<key>.publicAccessCode` beside `publicAccess: true` and
  start the server again. The code stands for exactly that list on that server. When the app asks
  for anything else, or its access was taken back since, there is a new code and the old one opens
  nothing. It can stay in the file.

A code is for one server. Where one `adminium.config.ts` runs several (a test server and the real
one), read it from each server's own variables: `publicAccessCode: env('REPAIRS_ACCESS_CODE')`.

**If you already have `publicAccess: true` in your config**, nothing that is open today closes when
you update Adminium, and there is nothing to change. What is new shows at the next deploy of an app
that asks for more: until now a new entry, or a form with a new field, opened by itself. From now on
it waits, the start log lists it with its code, and the new field or list is refused to visitors
until you allow it. So look at the start log after a deploy that changes `access.json`.

While you work on the folder (`adminium dev`, Adminium Designer on your machine), a change to
`access.json` takes effect when the app is applied: an entry may show one more column, or be reached
by a claim instead of by anyone. An update of a published app asks first and shows more only when
you allow it. One exception, on your own machine only: when `adminium dev` updates a published
add-on the folder's app needs, that add-on's endpoints show what its new version declares without
asking, and each widening is written to the audit log.
