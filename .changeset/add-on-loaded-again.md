---
'@adminium/server': patch
---

Add-ons: when a server started on a computer that was very busy, an add-on such as Offers could fail to load and was missing until the next start. Adminium now loads it again by itself, a few seconds later at first, and the log says so. The other add-ons are left alone meanwhile, and an update or a removal that happens at the same time always counts.
