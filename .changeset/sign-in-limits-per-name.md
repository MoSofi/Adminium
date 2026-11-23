---
'@adminium/server': patch
---

**The sign-in limit changed on every install.** One network address can now try up to 60 different names or email addresses a minute, where it previously had 5 attempts in all. Each name or address still gets 5 attempts a minute from that network address, and the two-factor step keeps its own 5. This lets a whole staff room on one network sign in at once. If you relied on the old limit to slow down password guessing across many accounts, put a limit of your own in front of Adminium.
