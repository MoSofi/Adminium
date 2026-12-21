---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A host's own add-ons: `ADMINIUM_OPERATOR_ADD_ONS` names a folder of `<key>-<version>.tgz` beside their `.integrity`, laid out like the bundled set. Every boot seeds them with the operator's trust, installs each one that is not installed (once per server, by nobody) and updates each to the newest version in the folder, never down. A tarball whose sidecar does not match is refused and logged, and the boot goes on; one that keeps tables of its own is seeded, not installed. An admin can switch such an add-on's page off but can't uninstall it (`409 ADD_ON_FROM_HOST`): the Add-ons page says "Provided by your host" in place of the button, and `GET /api/v1/add-ons` marks it `providedByHost`. The image's bundled set is still seeded from its own folder. Unset, nothing changes.

An operator add-on that keeps no tables but installs on a database (it declares `roles`, as the Studio add-on does) is installed on the server's one database at boot; with none, or more than one to choose from, it is seeded and logged, and the next boot tries again.
