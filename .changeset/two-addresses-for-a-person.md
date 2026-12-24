---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A person can have one address for letters and another to sign in with: `people[].signIn` names the second column. A family can share the letters address while each of them signs in with their own. The Privacy page finds a person by either address. When several people have an address it asks whose data you need, and downloads or erases that one person. Apps that do not say `signIn` work as before.
