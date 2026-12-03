---
'@adminium/legal-kit': patch
'@adminium/docs': patch
---

**The legal kit words "How your contract is made" from an app's own facts.** Before an online order the shop must tell the customer the technical steps to the contract, whether it keeps the contract text and whether the customer can reach it, how to correct an entry, the languages and its codes of conduct (§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). `contractSteps(kind, locale, facts)` gives that block for ordering goods, booking a service, buying a gift card or a pack and accepting a quote, in the eight languages, with the kind's own button words. The app passes only facts: its checkout's steps (or none for the kit's), whether the text is kept, whether the confirmation e-mail carries it, the page where the customer finds it, the shop's languages and the owner's codes of conduct. A fact left out is not said, and `missing` names it. The block comes as plain words, as the small Markdown's blocks and as Markdown text, so an app draws it like a legal text.
