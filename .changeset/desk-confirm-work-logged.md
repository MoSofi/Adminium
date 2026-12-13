---
'@adminium/server': patch
---

A confirmed help-desk request that cannot become work (its clocks, its person, its portal) is now logged at `error`, with the connection, the desk, the ticket and the cause. Before, a press of the confirm link dropped the failure without a word, and a guest's confirming reply failed its mail once and was then skipped. The confirm itself is kept: it is a separate step that has already happened.
