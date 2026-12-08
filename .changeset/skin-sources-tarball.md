---
'@adminium/server': patch
'@adminium/skin-kit': patch
---

**A font listed in `SOURCES.txt` as a file inside its npm tarball is checked against it.** The kit read the `#` in `<tarball url>#package/files/<file>.woff2` as the start of a comment, and the CLI looked for `package/files/…` among entries that drop npm's `package/` folder, so `adminium skin check --catalog` called every such font "couldn't be fetched". A comment now starts a line or follows a space, and the file is found either way.
