---
'@adminium/server': minor
'@adminium/meta': minor
'@adminium/docs': patch
---

**Skins can be previewed, fetched from the catalog and chosen for every install.** `adminium skin preview <folder>` installs the released app with its sample data on a throwaway loopback server and wears the folder as its skin, read again on every save; `--review` and `--shots` run the kit's drawn review and take phone and desktop shots in Chromium. A staff preview of a live shop can now wear a stored skin package or a draft staged in memory (`PUT …/customer-surfaces/:surface/skin-draft`), in that one browser only, with the preview bar. The server reads the skins list at `/api/v1/marketplace/skins` behind the add-on catalogue's switches, and a skin's download is checked against that list alone (`GET /api/v1/add-ons/skins`). `POST /api/v1/add-ons/skins/:key/use` puts a skin on chosen installs, and `PUT /api/v1/add-ons/skins/every-install/:appKey` makes every install of an app wear it on the surfaces that follow their install (the served config says `set: "server"`).
