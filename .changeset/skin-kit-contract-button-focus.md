---
'@adminium/skin-kit': patch
'@adminium/docs': patch
---

**The contract button keeps keyboard and screen-reader users in place.** `ContractButton` is never natively disabled any more: while a press runs (`busy`) it keeps focus, says it is busy and takes no second press, and focus is still on it when the press fails; while it can't be pressed (`unavailable`, or `disabled`) it stays in the tab order, is announced as unavailable with the app's reason (`reasonId`) as its description, and sends no form. An optional decorative `icon` goes before its words, hidden from screen readers and pinned like the rest of the button.
