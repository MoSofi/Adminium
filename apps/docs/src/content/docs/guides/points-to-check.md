---
title: Points to check
description: What your apps decided and a lawyer or a tax adviser should look at for your country - where the list is, marking a point as checked, what an update does to a mark, suggesting a better wording, and, for app authors, writing the points.
---

From Adminium 0.4.13, for an app or an add-on that names its points in its manifest (its
[`points` block](/reference/manifest/#points-to-check)).

An app that signs people up, charges them or keeps their data makes choices: how a sentence is worded, how long a
period is, which tax it leaves out. The law on these differs from country to country. The people who wrote the app
made one choice for everybody. **Points to check** lists those choices, so that you can have them looked at for your
business.

:::caution[These are choices, not legal advice]
They were made with care, but no lawyer and no tax adviser has read them. Have them checked by somebody who knows
the law of your country. Nothing waits for that: the app works the same with every point open.
:::

## Where to find it

Open **Points to check** (`/studio/points`) from **Legal texts**, from **Server settings**, or from the line
"3 points to check" on the app's card in **Admin → Apps** and an add-on's in **Admin → Add-ons**. The links are there
once an app or an add-on names a point.

- Whoever holds the privacy permission (`system:privacy:manage`, the Super Admin's) sees every app and add-on.
- Whoever writes an install's [legal texts](/guides/legal-texts/) (`legal:@:edit` in an app's role) sees that
  install's points, and no other's. An add-on's points need the privacy permission.
- An API key neither reads nor marks them.

## The list

Each app has its own part of the page, in this order:

1. The open points **for a business in your country**.
2. The open points **for every country**.
3. The **checked** ones.
4. **About other countries**, folded. They are not counted.

Your country is the app's own setting when it has one. Otherwise it is the country in **Studio → Payments**, for the
first install of the app; a second copy belongs to another business and never takes it. While no country is known,
every point counts, and the page says where to set it.

Open a point to read what the app does, why it may be different for you, what was chosen and why, whom to ask (a
lawyer or a tax adviser) and **where to change it**: a legal text, a word in
[Translations](/guides/translations/), an e-mail or a setting. A place you may not open is named without a link.

## Mark a point as checked

**Mark as checked** asks who checked it, on which day, and for a note if you want one. The name can be your lawyer's,
your tax adviser's or your own. The point then moves to **Checked** with that name and day. **Open again** takes the
mark back. Both are in the [audit log](/reference/rest-api/), without the name and the note.

Marks belong to the install. Uninstalling the app deletes them.

### What an update does

Each point has a revision, which the app's author raises when the text or the choice changes.

- **The same revision**: the point stays checked.
- **A new revision**: the point is open again, and says who checked the earlier wording and when.
- **Back to an earlier version**: the mark made on that wording counts again.
- **A point that was taken out** disappears. If it comes back unchanged, it is still checked.

Changing a word yourself opens nothing: you know what you changed. If an update changes a point while you have the
page open, marking it is refused and the page reads it again, so nobody marks a wording they haven't read.

## Suggest it for everybody

If your lawyer has a better wording, others may want it too. **Suggest it for everybody** opens a new issue in the
app's public repository on GitHub, filled in with the app, its version, the point, the language and the wording you
typed, and nothing else. You see the text first, and you send it yourself, from your own browser and your own GitHub
account. Your server sends nothing. The issue is public, so leave out your business and your customers.

An app that names no repository doesn't offer this.

## For app authors

Write the points in `manifest/points.json`, and raise `minAdminiumVersion` to `0.4.13`:

```json title="manifest/points.json"
{
  "repository": "https://github.com/your-name/studio",
  "country": { "table": "settings", "column": "country" },
  "list": [
    {
      "key": "early-start",
      "rev": 1,
      "ask": "lawyer",
      "countries": ["EU"],
      "where": ["words:customer:early.ask", "email:studio-welcome", "legal:terms"],
      "title": { "en-US": "Starting before the 14 days are over" },
      "does": { "en-US": "The checkout asks members to agree that the membership starts at once." },
      "why": { "en-US": "Some countries ask for other words, or for a separate tick." },
      "choice": { "en-US": "One sentence with one tick, as the EU directive has it." }
    }
  ]
}
```

- Write a point for a choice the law may see differently, not for a preference. Say plainly what the app does; whoever
  reads it is not a developer.
- Write all four texts in every language your app is in.
- `where` takes up to six places. `words:<part>:<key>` names a word of your
  [`translations/`](/guides/package-words/) folder. `adminium app check`, a build, a pack and an install all refuse a
  key that isn't there.
- **Raise `rev` whenever the choice changes, the point's text says something else, or the words, e-mail or default it
  points at do.** That is what tells a business to have it checked again. A corrected comma needs no new `rev`.
- Never use a `key` again for another matter.

`adminium-app publish` (`@adminiumjs/app-kit`) compares the points with your newest release. It refuses a release
that changed a point's text in English, whom it asks, or the words, e-mail or default its places name, in any language
both releases have, under the same `rev`. Case, spaces and punctuation don't count, and neither does a new language.

The full rules are in [the manifest reference](/reference/manifest/#points-to-check).
