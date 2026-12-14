---
'@adminium/server': patch
---

A review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) now take the reviews table by the real name a page's config gives (`forms_reviews`), bare or with its schema, as well as by its model id, so an app's Reviews screen shows why a review waits and can delete one instead of answering 404 "No such table.".
