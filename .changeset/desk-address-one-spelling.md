---
'@adminium/server': patch
---

A help desk's web form and trusted door now refuse an address that holds a character nobody sees (a zero-width space, a direction mark), and keep an address's domain as the DNS spells it, so `x@bücher.de` is kept as `x@xn--bcher-kva.de`. A public create's per-mailbox count and the desk's day counts treat both spellings, and a full-width letter, as one mailbox.
