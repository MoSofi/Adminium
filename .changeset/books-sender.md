---
"@adminium/server": patch
---

The engine's part that sends documents to a bookkeeping service exactly once: it looks before it creates, asks for the owner's switch before each one, and tells people about whatever did not arrive. Nothing uses it yet. A server restored from a full backup sends nothing until a person says so. A server that was off for more than a day first asks the service what was sent in its name meanwhile: it goes on by itself when there is nothing it does not know, and otherwise stops and names the document.
