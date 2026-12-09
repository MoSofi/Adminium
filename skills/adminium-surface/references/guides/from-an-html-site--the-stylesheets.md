<!-- produced from apps/docs/src/content/docs/guides/apps/from-an-html-site.md § The stylesheets; do not edit -->

# An HTML site as a working app: The stylesheets

`site/index.css` imports the HTML site's stylesheets in the order the pages linked them. They are kept
as the HTML site wrote them, with four changes, listed in a comment at the top of each:

- **Comments out.** A licence comment (`/*! … */`) stays.
- **Extensions in lower case**, in the file's name and in every reference to it.
- **A `url()` to a file the HTML site lacks** is set to `none`.
- **Nothing from another host.** A served screen loads no stylesheet, font or script from another
  address ([what a served screen may not load](https://docs.adminium.dev/guides/apps/building-a-side/#what-a-served-screen-may-not-load)).
  A `@import` of Google Fonts or a `url(https://…)` would only fail. Take it out, and bring what it
  loaded as a package.
- **Fonts as packages.** A Google font is installed as its `@fontsource` package
  (`@fontsource/inter`), one import per weight the stylesheet uses, before the HTML site's
  stylesheet. In Adminium Designer the HTML site's Google fonts are on the plan, under "Added to the
  project", and `site/index.css` imports each ticked one first. Another font is asked for with
  `request_package`.
- **A CSS library from a CDN as a package.** Font Awesome's `<link>` to cdnjs becomes
  `@fortawesome/fontawesome-free`, imported from `main.tsx`.

What the build takes from a stylesheet: pictures (`.png`, `.jpg`, `.jpeg`, `.gif`, `.webp`, `.avif`,
`.svg`, `.ico`) and fonts as `.woff`, `.woff2`, `.ttf`, `.otf` and `.eot`, by lower-case names. An
icon font's stylesheet (Font Awesome 6's) names `.ttf` files beside its `.woff2` ones, and builds.
