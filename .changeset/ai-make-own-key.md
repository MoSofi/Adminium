---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
---

Own-key AI for add-on pages: `POST /api/v1/ai/make/text` answers a prompt through the install's own AI connection, on the person's daily AI allowance (with a JSON schema, the reply comes back as its object, checked and asked again once), and `POST /api/v1/ai/make/pictures` makes up to four pictures with the picture service chosen for the Designer, on its daily counts, kept as the person's own unattached files marked as made with AI. Both need "Make content with AI" (`ai.make`), as a signed-in person, and are audited without the words. The data kit gains `ai` (`text()`, `pictures()`), absent on older hosts.

Adminium Studio: a print PDF or a video a run makes is kept as the person's own file, as its pictures are (where `files.allowedTypes` takes the kind; one that is not kept is said in the run's `notes`, beside Studio's own), and a new row names it by file id. A long job answers 202 with `poll_after` and `queued`. A preset may take up to 8 photos (its `max_pictures`), and read the one row of a settings table (an add-on's own when it names one; never a secret or personal column). The runs this server starts are kept in a new table (migration 0234) for a week, so a long job is polled by its own person after a restart too, and its results are kept once.
