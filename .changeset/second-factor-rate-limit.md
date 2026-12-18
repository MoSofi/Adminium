---
"@adminium/server": patch
---

Setting up and turning off a second factor (`POST /api/v1/auth/2fa/enroll`, `/disable`) are limited to five a minute per address, in their own bucket (`auth-second-factor`): both check the password of a signed-in person, so a stolen session can no longer guess it there at the general rate.
