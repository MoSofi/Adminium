---
'@adminium/llm': patch
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

**Four smaller fixes from a day of testing on real Claude models.**

- **The Designer stops reading the same guide pages again and again.** It kept only the last four pages a model had read and cut the older ones down to a line saying they could be read again. Claude Fable 5.2 reads about five pages at a time, so it kept re-reading them: one app took 470 page reads of 38 different pages and ran out of steps twice. Now every page that was read stays in full while the pages fit in 60,000 characters, and when a page is read twice, only the older copy is cut.
- **Milo needs fewer rounds.** When a model only asked for data and left out the sentence Milo shows, Milo used to send the whole request back for a repair. That cost one extra round per question on some models. Now a reply that only asks for data needs no sentence.
- **A model set in the server's environment can be tested from Settings → AI.** On a server that gets its model from `ADMINIUM_AI_*` variables (the Docker and hosted setup), the page now names that model and offers "Test connection" and "Test Milo with this model". Before, both were off, and the model list answered "No LLM provider is configured" even though Milo was working.
- **The offline model list names Claude Fable 5.2** in place of 5.1.
