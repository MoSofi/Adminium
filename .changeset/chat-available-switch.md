---
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/server": patch
---

A website chat can say whether someone is there to answer. Each person who answers chats has an "Available" switch; while it is on and a dashboard page of theirs is open (or they did something in the last ten minutes), they count as there. A chat whose settings turn on "Show as open only while someone is available" tells its window `here` in its config and polls, so a website can show a green dot only while someone is in. Its hours are unchanged: with nobody there in hours, automatic answers still reply and the chat waits for a person. Chats that never turn it on behave exactly as before.
