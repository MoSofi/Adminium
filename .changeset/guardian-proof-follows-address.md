---
"@adminium/server": patch
"@adminium/manifest": patch
---

A guardian link's proofs are of the addresses they were made from. When the sign-in address of the guardian changes, by any writer, every proof of the link goes; when the student's changes, the student's accept goes. A link no longer proved leaves the active state, to `guardians.state.invited` (word `publicAccess.guardians.invited`, from 0.4.0-rc.19), or ends where the app names no such state.
