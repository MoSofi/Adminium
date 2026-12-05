---
'@adminium/server': patch
'@adminium/docs': patch
---

**A staff screen's row can be offered to one of the app's roles, or to whoever may write one column.** A staff side's `nav.json` row may now name in `requires` one of the roles its manifest declares (`role:@manager`), offered to whoever holds that role on that install and to Super Admin, or a write of one column (`column:@settings.theme:update`, or `:create`), offered to whoever holds the table right with that column among what their role may write: a role whose `limits` name `writable` (`creatable`) without it does not hold it. So an app can keep its Skin row from a box office that holds the same table rights as a manager. A role, table or column the install does not have offers the row to nobody. A server of 0.3.89 or 0.3.90 offers such a row to nobody, so an app naming one asks for 0.3.91.
