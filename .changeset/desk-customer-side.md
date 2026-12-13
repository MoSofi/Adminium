---
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/server': patch
---

A support desk's customer side. A signed-in customer lists their requests, reads each one's public thread (the agent's shown name, never a note), answers it (Waiting comes back to Open; a closed request, or one solved past the reopen window, gets a follow-up that names it), and marks it solved or reopens it. The web form takes a guest's request after a human check, mails its confirm link, and can send it again or take the request back ("Wrong address?"). A guest's request is refused before anything is written when this server cannot send mail. A ticket's own link reads that one request. The desk word can name a help centre (`help: { articles, misses }`): its search finds articles that hold every word, counts missed searches on the server (never one holding an address or a long number), and its popular list is read from counted views over a floor. A token claim whose code is 16 characters or more now counts as proving the mailbox for its own row and the rows shown with it. An erased person's ticket links are stopped for good.
