<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § The catalog; do not edit -->

# Site templates: The catalog

`template check --catalog` and `template pack --catalog` hold a template to the catalog's standard,
which is stricter, because a catalog template speaks for more than its author: each font is its
upstream file byte for byte, the pictures are already cleaned and every one is described, the words
are checked for marks and for Adminium's name, and the add-ons it requires are published by
Adminium. Each picture marked `own` waits on your word that you may share it under the template's
licence: confirm it in the Designer, or pass `--confirm-own`. A catalog template is reviewed by
Adminium before it is listed.

Only Adminium publishes as Adminium: `template new --author Adminium` gives the template Adminium's
own publisher, as the catalog's packages carry it, and any other name that reads as Adminium's is
refused, by `template new` and by the check alike.

The Docker image and the desktop app can carry Adminium's launch templates (no release carries any
yet). While the templates list on adminium.dev can't be read (network features off, or the site out
of reach), the ones carried are listed and remixed in its place, each checked against the fingerprint built into the server; one that the
last list read withdrew is not offered. With the online list switched off in Studio, none is shown.

A template file works without the catalog, where sites are on: `adminium new --from <file>` makes a
project from it,
and `adminium template new <app> --from <file>` remixes it into a project that already exists.
Each remix reviews the file again, whatever it says of itself.
