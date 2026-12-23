---
"@adminium/server": patch
---

An app's pages open sooner on a slow connection. The scripts, styles and words of its sides are packed with Brotli and gzip when the app is installed or updated, and sent that way to every browser that takes them, which is all of them: about a third of the size. Apps installed before are packed once, at the next start. Only an app's own files are packed; a page, its configuration and the API's answers leave as they did. The packed files lie in `packed/` in the data folder and can be deleted at any time. When they cannot be written, as on a full disk, the files are sent as they are.
