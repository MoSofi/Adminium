<!-- produced from apps/docs/src/content/docs/guides/apps/building-a-side.md § A staff side — The person's language and look; do not edit -->

# Building an app's screens: A staff side — The person's language and look

### The person's language and look

The session carries what the person chose in Adminium, so a staff side opened on its own (a till on a
tablet, not inside the dashboard) can speak and look as the rest of Adminium does to them:

```ts
document.documentElement.lang = staff.locale; // 'de-DE'
document.documentElement.dir = staff.dir; // 'ltr' or 'rtl'
const dark = staff.theme === 'dark' || (staff.theme === 'system' && matchMedia('(prefers-color-scheme: dark)').matches);
document.documentElement.classList.toggle('dark', dark);
```

`theme` is `system` when the person follows their device. The same three are in `surface-config.json`
as `locale`, `dir` and `theme`, for a screen built without this module.

A screen may offer a switch. `savePrefs` saves the person's own choice, as the dashboard's settings
do, and answers what is now in force; the session's `locale`, `dir` and `theme` follow:

```ts
const now = await staff.savePrefs({ theme: 'dark' }); // { locale: 'de-DE', dir: 'ltr', theme: 'dark' }
await staff.savePrefs({ locale: 'fr-FR' });
await staff.savePrefs({ locale: null, theme: null }); // back to the workspace's
```

`locale` must be a language this Adminium has. Draw the screen again from the answer: nothing else is
told, and the dashboard picks the change up the next time it loads. Someone who opens only an app's
screens may save their own preferences too. Without this module, it is `PATCH /api/v1/me/prefs` with
`{ "locale": "fr_FR", "theme": "dark" }` (a locale as Adminium writes it, with `_`), the
`csrfToken` from `surface-config.json` as `X-Adminium-CSRF`, and the cookie.
