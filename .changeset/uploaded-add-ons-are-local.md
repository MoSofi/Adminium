---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

**An add-on you upload is `local`, with a key that starts `local-`.** A file can claim any name, so an upload that said it came from Adminium could take a catalogue add-on's key. From this release an uploaded add-on carries the publisher `local` and a `local-…` key, and runs nothing inside Adminium (no contract it provides, no event's server half). An upload under another publisher's name is taken only when Adminium vouches for those very bytes (the build's own, the catalogue's, or a developer's key on a test or development server), or when it puts back the version already installed after a redeploy lost its files. A catalogue download that claims `local` is refused. An add-on uploaded before this release keeps working, and Studio says on its row how to upload it again. App harnesses that upload an add-on of their own name it in `ADMINIUM_ADD_ON_DEV_TRUST`, as they already do for one that provides a contract.
