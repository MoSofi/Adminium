---
"@adminium/widgets": patch
"@adminium/server": patch
"@adminium/dashboard": patch
---

Editing a record saves only the lists its form shows, and in them only what was changed. It used to send back every row that points at the record: a product with orders could not be saved ("These rows are saved one at a time."), and a changed price did not reach the product's variants.
