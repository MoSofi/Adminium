---
'@adminium/server': patch
---

**A table's create rules now run for every row made in it.** That includes rows made below a record in one save (a form's line items, or rows a template copies), rows added below a record when it is changed, and every row a file of people brings in. Before, only a row made on its own started them. Among the released apps only Sales CRM ships create rules, on tables no screen makes as children; what changes is any rule an owner made on a child table.
