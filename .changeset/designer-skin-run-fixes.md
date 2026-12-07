---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/skin-kit': patch
---

**The Designer's skin mode, after a run with real models.**

- **The look check stays current during a turn:** the preview reloads after each file-writing step, and `check_skin` waits briefly for the browser's report, so it no longer says "of an earlier version".
- **Fonts:** `delete_file` can remove font files no face uses; `use_font` removes a replaced family's files, keeps one OFL text per family, and accepts a font whose name table carries its weight ("Archivo SemiBold").
- **AUTHORS.txt** names the person by display name, never by e-mail address.
- **With the shop's public API off,** the preview says why it's empty and links to the setting.
- **No more 409** from the pictures request on a skin session.
- **Clearer words for the model:** `cls` is one string of class names; the prop path in the prompt is an example.
