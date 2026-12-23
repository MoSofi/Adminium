---
"@adminium/server": patch
"@adminium/meta": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

What an app says it keeps for a time is deleted when the time is over, also when something still points at it. Until now the nightly deletion stopped at the first row that an e-mail or another record named, and that row and everything after it in the same record class stayed, every night. Now an e-mail or a record that only names the row lets go of it, in a table you made yourself too, rows that belong together go in the right order, and one row that has to stay no longer keeps the others. A kept record is kept whole: a payment the law keeps, a record that is kept longer, an answer that is not due yet, and whatever belongs to somebody on hold never lose their link. The row they point at stays, and Record keeping shows how many and because of which records. When the other record has a time of its own, the row goes after it; when it has none, the row would stay for ever, and whoever may change the period is told once.

Nothing goes by surprise. Rows that should have gone before are counted first: the first night after this update, and after a period is made shorter. Whoever may change the period reads how many rows of what go on which day, a week ahead, and can keep them longer or place a hold until then. A period the law asks for can't be made shorter. A hold counts from the moment it is placed, also during the night. The audit log says how many rows went and how many links were emptied, by table.

The server goes on answering while many rows go: they go a few at a time, for an hour a night at most. The first night makes a missing index on each link to such rows, on the tables Adminium made for an app. On SQLite that takes about a tenth of a second for each hundred thousand rows.
