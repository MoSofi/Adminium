---
'@adminium/server': patch
---

For an operator who starts trials for other people: a trial can be started before anybody asked for it and given to its person while it runs, so a sign-up no longer waits for a first start. Start it with `ADMINIUM_TRIAL_HAND_OVER=on`, then `POST /api/v1/operator/hand-over` on the operator endpoint gives it its address, end date and the Designer's first request, once. Nothing restarts, and the values survive a restart.
