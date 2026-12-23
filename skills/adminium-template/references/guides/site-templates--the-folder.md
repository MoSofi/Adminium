<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § The folder; do not edit -->

# Site templates: The folder

A template is an add-on package in the `template` category, MIT:

| Path | Holds |
|---|---|
| `manifest.json` | The template's own manifest: an add-on with a `template` block, its key starting `template-` |
| `app/` | The app's manifest as parts: `app.json`, `tables/`, `pages/`, `settings.json`, `option-lists.json`, `sample.json`, `access.json`, `add-ons.json`, `legal.json`, `points.json`, `automations.json`, `emails.json` |
| `site/` | `site.json`, the site's working copy, and `fonts/` with the faces its theme lists |
| `seeds/` | The sample rows a remix loads, and the pictures they add |
| `assets/pictures/` | `spots.json` (the picture spots), `CREDITS.json` (each picture's maker and licence) and the pictures |

A remix starts unpublished, so a template never carries the site's published copy
(`site/.published/`).
