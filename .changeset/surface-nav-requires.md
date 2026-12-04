---
'@adminium/server': patch
'@adminium/docs': patch
---

**An app's staff screen can be offered only to the roles that use it.** A row of a staff side's `nav.json` (and its `surface.json`) may name the right it needs, `requires`: one of the app's own table rights (`table:@settings:update`) or `app:@:staff`. The sidebar, the search and the app's own entry then offer the row only to someone who holds that right on that install; a row naming a right no install can grant is offered to nobody. The screen still opens by its address. `adminium app build` refuses a `requires` it cannot read. A server before this ignores the field.
