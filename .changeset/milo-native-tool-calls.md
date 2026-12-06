---
'@adminium/server': patch
---

**Milo uses Claude's own tool calls.** Milo used to ask every model to write its tool calls as JSON text. Claude models sometimes wrote their own tool syntax instead, and once Claude Sonnet 5.5 repeated it until it had used 8,000 tokens on a single reply. On an Anthropic model, Milo now offers its tools as real tools of the API. A call arrives as a call, and a call written as JSON is still read as before. After a tool result, Claude often answers in plain words; on a page that drafts nothing, those words are now taken as the answer instead of being sent back for a repair. In a live run of nine questions on Claude Sonnet 5.5, this left no unreadable replies (three before) and no stray tool syntax. The slowest answer dropped from 46 s to 28 s, and the output tokens halved. Other providers are asked exactly as before.
