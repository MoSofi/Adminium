<!-- produced from apps/docs/src/content/docs/reference/manifest.md § Compatibility; do not edit -->

# Manifest spec: Compatibility

```json
"compatibility": {
  "minAdminiumVersion": "0.3.27",
  "engines": ["postgres", "mysql", "sqlite"],
  "requires": ["realtime"]
}
```

| Field | Required | Rule |
|---|---|---|
| `minAdminiumVersion` | yes | The oldest Adminium the package runs on. An install on an older server is refused. |
| `maxAdminiumVersion` | no | An exclusive upper bound. It must be greater than `minAdminiumVersion`. The installer does not enforce it in this release. |
| `engines` | no | The databases the package's tables work on: `postgres`, `mysql`, `sqlite`. At least one when present. Informational in this release. |
| `requires` | no | Capabilities the package cannot run without, from the same list as `capabilities`. Informational in this release. |
| `updatesFrom` | no | The installed versions this release can update in place, as a semver range (`>=0.2.0`, `^0.2.0`, `>=0.2.0 <1.0.0`, `^1.0.0 \|\| >=2.0.0`), up to 120 characters. Absent means any older version. |

Use `updatesFrom` when a release changes its tables in a way an update cannot carry. An install
outside the range is not offered the update, and an update or upload of it is refused with a
message telling the operator to uninstall the old version first. That is better than an update
that fails half-way.

Versions are compared as semver orders them: a release candidate comes before its release, and
`rc.5` before `rc.6`. So `"minAdminiumVersion": "0.4.0-rc.5"` is met by `0.4.0-rc.5`, `0.4.0-rc.6`
and `0.4.0`, and refused by `0.4.0-rc.4` (from Adminium 0.4.0-rc.5; an older server ignores the
tail and reads it as `0.4.0`). A range's upper bound that is a release (`<0.4.0`, `^0.3.0`) keeps
out that release's candidates too.

When a package starts using a field that an older Adminium does not know, raise
`minAdminiumVersion` to the release that reads it. An older server then tells the operator to
upgrade instead of reporting the manifest as invalid.
