---
'@adminium/server': patch
---

A screens-only account (a front desk that opens only its app's staff screens) may now call a review's holds (`GET /reviews/:connectionId/:table/holds`) and Delete (`POST /reviews/:connectionId/:table/:id/delete`) on a connection of its apps, so an app's Reviews screen shows why each review waits instead of a `403 APP_SCREENS_ONLY`. Each route still asks the reviews table's read and row limits, and Delete still asks `reviews.delete`.
