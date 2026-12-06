---
'@adminium/llm': patch
'@adminium/server': patch
---

**Enrich with AI and Milo's automatic chat answers work on Claude's current models.** Every Anthropic call outside the Designer was one request that had to finish within 60 seconds, and it gave the model no room to think. Claude models from generation 5 think before they answer, and their thinking counts against the same token limit. So enrichment of a 14-table database never finished: it timed out after 60 seconds on every current model, and even with no time limit Haiku 5.5 spent 15,093 of its 16,000 tokens thinking. The live-chat answerer's 64 tokens came back empty on Haiku 5.5 and Fable 5.2 for a message that needed a moment's thought, so the visitor was handed to staff instead of getting the stored answer. These calls are now streamed like the Designer's, stopped only when a reply stops arriving, and a generation-5 model gets the same room to think on top of the answer's budget. Milo's page assistant, its chat and landing-page drafts and "Test connection" go through the same call, and Milo's repeated rounds now read their shared start from Anthropic's prompt cache.
