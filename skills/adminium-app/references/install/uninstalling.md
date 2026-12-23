<!-- produced from apps/docs/src/content/docs/self-hosting/installing-apps.md § Uninstalling; do not edit -->

# Installing apps: Uninstalling

**Uninstall**, on the installed row or in the **Danger zone** of the app's page, opens a dialog
that lists what goes and what stays, read from the server before anything happens.
When the app is installed on several databases, it acts on one copy only ("Uninstall Invoices &
Receipts from kiln"), and the app's files leave the server with its last copy.

| Removed | Kept |
|---|---|
| The app's files | Its tables, and every record in them |
| The pages it made that nobody edited, with their grants | Pages you edited, as ordinary pages |
| Its browser key, revoked, and the public endpoints it made | Its entries in the audit log |
| Its roles | |
| Its settings, placement, name and extra instances | |
| The column rules it wrote, unless someone changed them | |
| Its domains | |

Removing an app's role takes it from everyone who holds it, and **deletes** the API keys bound to
it. When a role has members or keys, the dialog says how many before you confirm.

### Deleting its tables too

Tables and data are kept unless you tick **Also delete its tables and data** and type the app's key
to confirm; the button then reads **Uninstall and delete data**. Only the tables this app created
and no other app uses are dropped, and the dialog lists them. A table the app found and used, or
shares with another app, is always kept. This cannot be undone, and it needs Super Admin: the
option is not shown to anyone else.

What an add-on kept about the deleted rows (which stock a dish took, which gift card paid an order)
stays in the add-on's tables, set aside under the old table's name, and is never taken for a later
row's. The audit log says how many rows of each table were set aside.

If you deleted the tables by mistake, put the database back from a copy first, and then install the
app over its tables. Rows and links from the copy belong together again and stay as they are.

An Adminium before 0.4.15 set nothing aside when it deleted the tables. For an app that was installed
again after that, the first start of 0.4.15 sets the old receipts aside, once. It leaves an app alone
whose tables hold rows from before the uninstall: they came back with a copy. Where a table's rows do
not say when they were made, it is left too, and the server's log and the audit log name it.

### After an uninstall

- **A reinstall recognises the kept tables.** Installing the same app into the same database
  again shows them as **Yours from an earlier install** and uses them, with their rows.
- **A domain mapped to the app stops serving.** Its DNS still points here, so every request to
  it answers `503` with the code `SURFACE_UNAVAILABLE` until you attach the host to an app again.
  It never falls back to the dashboard.
