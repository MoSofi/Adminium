<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A staff side — Whether a rule is switched on; do not edit -->

# Building an app's screens: A staff side — Whether a rule is switched on

### Whether a rule is switched on

An app may ship rules that start switched off, and a screen that depends on one should say so.
Switching a rule belongs to whoever manages rules in Adminium, which no role of an app does, but
anybody who may open the app's staff screens can read the switches:

```ts
const rules = await staff.rules();
// [{ key: 'nudge-stale', name: 'A deal sits too long: tell its manager', on: false }, …]
```

`staff.rules()` asks `GET /api/v1/apps/<key>/rules`, which a screen built without this module can
ask itself, sending the `installId` from `surface-config.json` as `X-Adminium-Install` (the module
does).

Each entry is one rule the installed app ships: its `key` from the manifest, its `name` in the
reader's language, and whether it is `on` now. Nothing else of a rule is answered: not what
starts it, its steps, who it tells, or its runs. A rule somebody made by hand is not listed (also
one on the app's own tables), nor is another app's or an add-on's, a rule of a
[part](https://docs.adminium.dev/guides/apps/parts/) that is switched off, or a rule of a later version that is not
installed. Somebody without `app:@:staff` on the app gets `403`.

The answer is the state when it is asked. Ask when the screen opens: a switch flipped since shows
at the next ask, without a reload. Name who to ask in the screen's own words; the answer names
nobody.
