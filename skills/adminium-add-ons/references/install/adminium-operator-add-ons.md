<!-- produced from apps/docs/src/content/docs/self-hosting/installing-add-ons.md § `ADMINIUM_OPERATOR_ADD_ONS`; do not edit -->

# Installing add-ons: `ADMINIUM_OPERATOR_ADD_ONS`

For a host that runs Adminium for others: a second folder, of **your own**
add-ons, that every server you run gets installed and kept up to date. Mount it
read-only and name it with an absolute path:

```bash
ADMINIUM_OPERATOR_ADD_ONS=/run/adminium/operator-add-ons adminium start
```

The layout is the bundled set's: `<key>-<version>.tgz` beside a
`<key>-<version>.tgz.integrity` holding the `sha512-…` string. On every boot,
after the bundled set:

1. each tarball is verified against its sidecar and seeded into the store, and
   counted as vouched for, as the build's own are. One that does not match is
   refused and logged, and the boot goes on;
2. each add-on that is not installed is installed, once per server, mounted on
   the dashboard when it has pages, by nobody (the audit log says the system);
3. each add-on installed at an older version is updated to the newest version
   the folder carries. One installed at a newer version is left as it is: never
   a downgrade.

An admin can switch such an add-on's page off, but can't uninstall it
(`409 ADD_ON_FROM_HOST`); the Add-ons page says *Provided by your host* in place
of the button. Which add-ons are yours is read from the folder's filenames, so
taking one out of the folder gives it back to the admins.

An add-on that keeps tables of its own is seeded but not installed: there is no
database to choose at boot. Your folder never stands in for the image's bundled
set, which is still seeded from `ADMINIUM_BUNDLED_ADD_ONS`. Unset, nothing
changes.
