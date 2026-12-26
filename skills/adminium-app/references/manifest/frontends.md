<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Frontends; do not edit -->

# Manifest spec: Frontends

`frontends` declares the app's own screens: a **staff** side, a **customer** side, a **mobile**
side (a phone app), or any of them together. At least one is required, and each side may appear
once. The Adminium dashboard itself is always
there and is not declared.

```json
"frontends": [
  { "side": "staff", "kind": "spa", "entry": "index.html",
    "routes": { "pos": "/" }, "placement": "external" },
  { "side": "customer", "kind": "spa", "entry": "index.html",
    "routes": { "book": "/", "manage": "/manage" } }
]
```

| Field | Required | Rule |
|---|---|---|
| `side` | yes | `staff`, `customer` or `mobile`. |
| `kind` | yes | `spa`, `electron` or `none`; `expo` for the `mobile` side, and for it alone. |
| `entry` | no | The frontend's entry file (`index.html`). |
| `env` | no | The environment variables the frontend reads, each `{ "required": boolean, "example"?: string }`. |
| `routes` | no | The views this side owns, from a view name to a path. |
| `placement` | no | Staff side only: `internal` opens the screens inside the dashboard, `external` on their own address (a till). The operator can change it. Absent means `internal`. |
| `enabled` | no | Whether the side starts switched on. Absent means on. |
| `records` | no | Staff side only: where a record opens on this side, from a table ref to a path with one `{id}`; see [Where a record opens](https://docs.adminium.dev/reference/manifest/#where-a-record-opens). Needs Adminium 0.3.28. |
| `instances` | no | `true`: the side reads its instance base and sends the `X-Adminium-Install` header, so every copy of the app (one per database) opens it. Without it, only the first copy's screens open; a later copy brings its pages, tables, roles and rules, and says its screens open for the first install only. See [An app on several databases](https://docs.adminium.dev/self-hosting/apps-per-database/#screens-of-a-later-copy). Needs Adminium 0.3.49. |
| `embed` | no | Customer side only: the screens a website on "Your websites" may show in a frame, as `{ "paths": [...], "modes": ["inline", "button", "floating"] }`. A path is `/book`, or `{ "path", "label", "choose" }` where `choose` names a query and a table's two shown columns for the snippet maker. See [An app's screens on your website](https://docs.adminium.dev/guides/apps/on-your-website/). Needs Adminium 0.3.71. |

| `offline` | no | Staff side only: the routes that open again without a signal, as `{ "routes", "reads", "hours", "rows" }`; see [Pages that open without a signal](https://docs.adminium.dev/reference/manifest/#pages-that-open-without-a-signal). Needs Adminium 0.4.17. |
