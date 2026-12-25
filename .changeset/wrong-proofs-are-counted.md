---
"@adminium/server": patch
"@adminium/manifest": patch
"@adminium/add-on-contracts": patch
"@adminium/dashboard": patch
"@adminium/i18n": patch
---

An add-on's action can say which input proves who a person is (`proof`), such as an address or the last digits of a mobile. Adminium then counts wrong ones: after 10 for a person in a day, or 20 by one user in an hour, it refuses further tries with `too-many-tries` and says how long to wait. A right proof costs nothing, also when the save is refused for something else. Whoever reads the person's details anyway needs no proof, and can let the others try again.
