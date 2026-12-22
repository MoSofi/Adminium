---
"@adminium/server": patch
"@adminium/manifest": patch
---

A row a visitor adds may name only rows they may see, and that now counts what they hold. Where a list is open only to people who hold something (a membership, an enrolment), a new row that points at one of its rows is refused unless the person holds that row, with the same answer as for a row that does not exist. Until now the filters, the owner and the parent of that list were asked, and not what it is open for, so trying numbers told which rows there are. This is asked where references were asked already: a create seen with a parent, a create with rows below it or a retry key, and a batch. A plain create still asks nothing, and neither does a change to a row that is there already. The manifest check now warns when a plain create can name such a row, with the two ways to close it; it does not warn of a change yet.

A key you made by hand can now be refused where it named a row its person does not hold.
