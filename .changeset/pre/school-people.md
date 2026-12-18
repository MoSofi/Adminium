---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/public-client': patch
---

A school's people: a guardian reads a linked student's own rows, read-only, while the link is active with the guardian's proved mailbox and the adult student's accept or the office's outside check (`publicAccess.guardians`, `guardian`, `x-adminium-public-for`, `/public/guardians` doors; the proofs are Adminium's to write); a buyer hands out seats by address up to the number paid, with invites a day capped and a taken seat moving at most once a period (`seats`, `/public/seats/:ref/:id/take|remove`); a create taken only with a live session's open code (`sessionCode`); a person's own calendar feed (`calendar`, `/public/calendar-feed`); one message to each member a producer's links reach (`outbox.producers[].each`); a bounce stamped on the person (`outbox.recipient.bounced`); `{{inviteLink}}`, a seven-day sign-in link; and an import cell naming its linked row by a unique column (`mapping.columns[].by`).
