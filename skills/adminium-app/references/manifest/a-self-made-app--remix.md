<!-- produced from apps/docs/src/content/docs/reference/manifest.md § A self-made app — `remix`; do not edit -->

# Manifest spec: A self-made app — `remix`

### `remix`

An app made as a remix of a site template carries the template's credit. Adminium writes it when
the remix is made; you do not write it by hand. Sites and templates are on from Adminium 0.3.96,
unless the server starts with `ADMINIUM_EXPERIMENTAL_SITES=off`.

```json
"remix": {
  "from": { "key": "template-harbor-pizza", "version": "1.0.0", "name": "Harbor Pizza", "author": "Jo Baker", "reviewed": true }
}
```

| Field | Required | Rule |
|---|---|---|
| `from.key` | yes | The template's key, which starts `template-`. |
| `from.version` | yes | The template's version, strict semver. |
| `from.name` | yes | The template's name, 1–80 characters of plain words: no address, no markup, no hidden marks. |
| `from.author` | yes | Who published it, under the same rule. |
| `from.reviewed` | no | `true` when the template came from the catalog, which Adminium reviews. Left out for a template from a file. |
