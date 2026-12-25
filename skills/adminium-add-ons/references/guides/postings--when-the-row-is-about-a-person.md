<!-- produced from apps/docs/src/content/docs/guides/apps/postings.md § When the row is about a person; do not edit -->

# Rows that post into an add-on's ledger: When the row is about a person

A posting that maps a name, an address or a number puts them on the add-on's rows. So that
[erasing a person](https://docs.adminium.dev/guides/email/privacy/#erasing-a-person) reaches them there, the app adds the
posting to the copies of its `people` entry, and the add-on says on the action which of its columns
hold them (`holdsPeople`):

```json
"copies": [{ "table": "orders", "column": "email", "holds": "email", "via": "customer_id" }, { "posting": "van" }]
```

The rows are found by their receipts, and by the address or the person that stands in them. [People handed to an add-on](https://docs.adminium.dev/reference/manifest/#people-handed-to-an-add-on)
has both sides and their rules. Needs Adminium 0.4.17.
