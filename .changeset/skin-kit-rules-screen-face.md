---
'@adminium/skin-kit': patch
'@adminium/docs': patch
---

**A rules screen keeps the app's own font under a skin.** An app that sets its font once on an outer wrapper had its rules screens (pay, accept, a legal text) drawn in the skin's font wherever the text named no font of its own. With a skin on, the kit now sets the app's text face on the rules screen's main content itself; an app's own rule there still wins. The guide also says where the container a contract names belongs: on an element of the app that holds the slots, never on one that holds its toasts or sheets.
