---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

A person can have one address for letters and another to sign in with: `people[].signIn` names the second column. A family can share the letters address while each of them signs in with their own. Only the address somebody signs in with opens anything: what is kept under it is theirs. The address for letters finds the row it stands on and nothing else. When an address stands for several people the Privacy page names each of them with their app and asks whose data you need; the others stay as they are. Apps that do not say `signIn` work as before.
