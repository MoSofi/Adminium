---
'@adminium/server': patch
---

A walk-in whose save is refused (a time outside the hours, a person who does not offer that visit) no longer leaves a customer behind. Since 0.4.0-rc.10 the customer for a new address was made before the row's own checks, so the desk's second try found the address on file and linked nobody. A refused save now takes back the customer it made, and the customer is announced (activity, live screens, rules) only once the row is saved.
