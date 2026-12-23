---
"@adminium/server": patch
"@adminium/manifest": patch
---

Rows can be seen only where their parent may be read, the parent's own membership or list of holders included: `"visibleWith": { "table": "posts", "via": "post_id", "holds": true }` on comments. A comment under a hidden post, or in a space the reader's plan does not cover, is in no list, count, filter or search, is not found by its key, and nobody can write under such a post. A child may have its own `holds` as well, and then both are asked. Without the word nothing changes for an app that has it today.
