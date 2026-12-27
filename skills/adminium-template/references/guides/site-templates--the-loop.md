<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § The loop; do not edit -->

# Site templates: The loop

1. **Start from a site app.** Make one in Adminium Designer, or remix a template into the project
   first: `adminium template new <app> --from <template>` (a catalog key, `key@x.y.z`, or a
   template file) remixes it into a new site app named `<app>`, once you say yes to what its site
   shows, takes in and sends.
2. **Make the folder.** `adminium template new <app>` copies the app into `templates/<app>/`: its
   manifest parts, its site's working copy and fonts, its sample rows and its pictures. It prints
   what it left out, and reviews the folder once. The key is `template-<app>` unless `--key` says
   otherwise, and the first version is `1.0.0`.
3. **Change the folder**, not the app: the folder is a copy, and a new `template new` takes the app
   as it is then.
4. **Check it** after each change: `adminium template check <name>`. It exits `2` when something
   must be fixed, and says where.
5. **Look at it**: `adminium template preview <name>` starts a throwaway Adminium on `127.0.0.1`
   with an empty SQLite database and sites on, installs the template's app with its site published,
   and loads its sample rows. Nothing of yours is changed. Run it again to see a change.
6. **Pack it**: `adminium template pack <name>` cleans the pictures, reviews the folder and packs it
   only when nothing must be fixed, into `<key>-<version>.tgz` with its fingerprint beside it.
   `--app` packs the site itself instead, published, for an Adminium that already runs: upload it in
   Studio, Apps. Several sites can stand in one Adminium this way.

A name in place of a folder is one under the project's `templates/`. `adminium template list` lists
those folders, what the Designer published as templates, and the catalog's templates.
