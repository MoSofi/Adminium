---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/meta": patch
"@adminium/app-kit": patch
---

An app's role may need a second factor (`roles[].secondFactor: true`): until the person holding it has set one up, the role grants nothing but its app's staff screens, the session and sign-in replies say `twoFactorSetupRequired`, and the staff screens' config says `secondFactorNeeded`; once set up, it cannot be turned off while such a role is held. The flag follows the manifest on every update (meta wave 0230). Word `roles.secondFactor`.
