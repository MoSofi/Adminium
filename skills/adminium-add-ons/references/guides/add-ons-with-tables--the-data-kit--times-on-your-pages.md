<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit — Times on your pages; do not edit -->

# Add-ons that keep tables of their own: The data kit — Times on your pages

### Times on your pages

From Adminium 0.4.17, `useAccess()` gives `timeZone`: the time zone Adminium holds for the database
your tables are in, as an IANA name such as `Europe/Berlin`. Emails and reminders write their times
in it. Draw a row's times in the same zone, not in the browser's, so a page and an email name the
same hour:

```tsx
const { timeZone, timeZoneGuessed } = useAccess();
const time = new Intl.DateTimeFormat(locale, { timeStyle: 'short', timeZone: timeZone ?? 'UTC' });
```

- `timeZone` is `null` when the database has none. Emails are then in UTC.
- `timeZoneGuessed` is `true` while the zone is only the server's own and nobody has set it. On a
  server that runs in a container that is mostly UTC: say which zone the times are in. An
  administrator sets it under **Data connections › Regional settings**, or answers the question about
  it on **Getting started**.
