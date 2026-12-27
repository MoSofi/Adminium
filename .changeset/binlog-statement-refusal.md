---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

A save that MySQL refuses because the server keeps its binary log by statement (`binlog_format=STATEMENT`) now says so in your language: which setting it is, what to set it to and where. It used to end in "Something went wrong". Adminium also says it in the server's log when it starts.
