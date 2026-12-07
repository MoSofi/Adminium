---
'@adminium/server': patch
'@adminium/skin-kit': patch
---

**A skin can start as a copy of an app's built-in look.**

- **The skin contract may list the app's built-in looks:** `looks: [{ id, name, author }]`, in the order the app offers them. Listing them needs no new contract version.
- **`adminium skin new <app> --from <look id>`** starts the released app on a throwaway Adminium wearing that look, opens its home in Chromium, and writes its colours and faces as a skin folder with a local manifest. What the copy can't take (the look's own drawings, above all) is printed. An id that is no look names the looks the app has. `--from` is read in order: a folder that exists, a catalog key, a look.
- **`adminium skin list --app <key>`** also lists the app's built-in looks and, run inside a project, the skins installed there for the app (own or catalog). `--json` carries both.
