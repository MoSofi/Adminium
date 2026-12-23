---
'@adminium/app-kit': patch
---

`adminium-app publish` reads the manifest of an app's last release when it is larger than 1 MiB. Before, an app with points to check stopped there with "spawnSync tar ENOBUFS".
