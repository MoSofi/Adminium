---
"@adminium/server": patch
---

Trying a declined card works in a browser. On the demo payment service's card page, **Use a card that is declined** was refused with `CSRF_FAILED`, so nobody could see what an app does when a renewal fails. **Sign out** on the page of an app that is switched off was refused the same way, and works again. A post from another site is refused as before.
