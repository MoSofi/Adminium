<!-- produced from apps/docs/src/content/docs/guides/apps/identity-and-own-links.md § Delete my details; do not edit -->

# Guests, their details and their own links: Delete my details

A guest can delete their details: `DELETE /api/v1/public/account`, with `forgetMe()` in the client.
The identity entry names what is emptied:

```json
{
  "table": "customers",
  "methods": ["GET", "PATCH"],
  "select": ["name", "email"],
  "writable": ["name"],
  "claim": { "verify": "email-link", "email": "email" },
  "humanCheck": true,
  "forget": { "columns": ["email", "name", "phone"], "stamp": "forgotten_at" }
}
```

- **Only a mailbox proved moments ago.** The session must be verified, and must have pressed a
  sign-in link or typed a code in the last 10 minutes. Otherwise `403` `PUBLIC_CODE_STEP_UP`, and
  the page asks for a new sign-in link first.
- **Not while they pay for a membership.** From 0.4.10, the delete is refused `409`
  `PUBLIC_MEMBERSHIP_RUNNING` while a membership they pay for goes on, their own or a child's:
  afterwards they could not open the page that cancels it. Nothing is deleted. Show them the page
  where they cancel, then let them try again. A membership cancelled for the end of its paid time
  does not stand in the way, nor a trial without a card. An erasure by staff is not refused: it
  cancels the membership for them.
- **Not while it can't be done.** From 0.4.15, the delete is refused `409` `PUBLIC_FORGET_LATER` while
  your team has a hold on the person, or on a record the delete would empty, as it is for staff.
  Nothing is changed and they stay signed in. The answer says only that it can't be done right now and
  that the request has reached the team: show both, and never guess at a reason. The request stands under
  **Record keeping → Holds**, with the day and what they answered (`forget.choices`). Whoever may open that page is told,
  and told again once the hold is lifted: then staff erase the person, or the person asks again.
- **The person's row keeps its key.** Every column in `forget.columns` is emptied (a yes/no that
  cannot be empty is set to no), the address first, so no link or code can sign them in again.
  `stamp` gets the time. The rows that point at the person stay theirs: a ticket still opens at
  the door, the desk still finds the order.
- **Every session ends**, and every open sign-in link is taken back.
- **One last email** goes to the old address: the built-in **Details deleted** email, in the
  visitor's language, signed with the app's name. It greets them by name: by the column the app's
  outbox names its recipients by, or else a column the schema reads as a person's name, never
  another column.
- It is audited, without the values.

| Field | Rule |
|---|---|
| `forget` | On the identity entry, which signs people in by email (a link, or an emailed code). |
| `forget.columns` | 1 to 16. Nullable columns or yes/no columns, never the key and never a column Adminium fills. It includes the column the person signs in by. |
| `forget.stamp` | A nullable `timestamptz`, not in `columns`. |
| `forget.links` | `true` to stop the person's own links too ([below](https://docs.adminium.dev/guides/apps/identity-and-own-links/#stopping-own-links-too)). |
| `forget.copies` | `true` to also empty the person's copies on the rows linked to them ([below](https://docs.adminium.dev/guides/apps/identity-and-own-links/#emptying-their-copies-too)). Needs Adminium 0.3.71. |
| `forget.choices` | 2 to 4 named answers to what becomes of what the person made ([below](https://docs.adminium.dev/guides/apps/identity-and-own-links/#what-becomes-of-what-they-made)). Needs Adminium 0.4.14. |

See the [manifest reference](https://docs.adminium.dev/reference/manifest/#delete-my-details).
