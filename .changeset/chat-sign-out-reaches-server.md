---
"@adminium/server": patch
"@adminium/dashboard": patch
---

A signed-in website chat is forgotten on the server as soon as it is checked and another person, or nobody, is signed in now, and when the website's sign-out tells the chat window (`adminium.chat.forget()`): its last check is cleared, no ticket made from it is vouched for, and the window holding it starts afresh until the same account checks in again.
