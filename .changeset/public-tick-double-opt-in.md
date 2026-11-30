---
'@adminium/server': minor
'@adminium/manifest': minor
'@adminium/meta': minor
'@adminium/dashboard': minor
'@adminium/i18n': minor
'@adminium/docs': minor
---

**A public consent tick can wait for a click in an e-mail (double opt-in).** In Germany a newsletter yes counts only once the person confirms it from their mailbox. An app's public entry now asks for that with `publicAccess[].consent.confirm`: `true` always, or `"by-country"` where the database's time zone is Germany's (and wherever none is set). A tick that waits logs nothing and keeps its column off (a create writes it off; a change keeps a yes that is already there), so no `onCreate` mail or rule takes it for a yes. A moment later Adminium mails the person its own Sign-up confirmation in the language they ticked in, with one button to a new page of the mail door (`/m/s/<token>`). Opening the link changes nothing; pressing Confirm adds the yes to the consent log with the time it was confirmed and the tick's own wording, version, network address and browser, takes the address off the do-not-email list, then sets the person's consent column and the tick's own column, each as a change of its row, so an outbox `onChange` producer (a welcome mail) and rules fire after the click. One mail a day per address (shared with a form's sign-ups), ten an hour per network address, none to a person whose confirmed yes already stands; the link works for 30 days, a newer mail retires it, and an erased person's waiting ticks are deleted. The public write answers the same for any address. An app whose tick waits for a mail this server cannot send yet is warned on install (`NO_EMAIL_CONFIRM`). New meta table `adminium_consent_confirmations` (migration 0160).
