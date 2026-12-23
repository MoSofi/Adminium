---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/public-client": patch
---

"Delete my details" can ask what becomes of what the person made. `forget.choices` on the entry people sign in with names two to four answers, each saying per table which columns are emptied, what is set and whether the link to the person goes; the config lists the names as `claim.forgetChoices`, and `forgetMe({ choice })` sends the one they picked. A delete without an answer is refused (`PUBLIC_FORGET_CHOICE`) and changes nothing. It happens in the transaction that empties the person's own row, totals and copies are right the moment it answers, and pictures are deleted with it. An app saved from an install now keeps `forget.copies` too. The person is signed out everywhere the moment the delete stands, what another browser of theirs wrote until then is chosen about too, and files are let go of even if the server stops right after. Memberships somebody else pays for them end only once nothing refuses the delete.
