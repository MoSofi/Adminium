<!-- produced from apps/docs/src/content/docs/guides/apps/site-templates.md § The catalog; do not edit -->

# Site templates: The catalog

`template check --catalog` and `template pack --catalog` hold a template to the catalog's standard,
which is stricter, because a catalog template speaks for more than its author: each font is its
upstream file byte for byte, the pictures are already cleaned and every one is described, the words
are checked for marks and for Adminium's name, and the add-ons it requires are published by
Adminium. A catalog template is reviewed by Adminium before it is listed.

A template file works without the catalog, where sites are on: `adminium new --from <file>` makes a
project from it,
and `adminium template new <app> --from <file>` remixes it into a project that already exists.
Each remix reviews the file again, whatever it says of itself.
