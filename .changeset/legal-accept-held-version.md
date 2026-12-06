---
'@adminium/server': patch
'@adminium/docs': patch
---

**A customer accepting an order under the legal texts it already holds is now stamped as accepted.** A quote staff made takes the newest texts with no acceptance time; when the customer then accepts it and the texts have not changed, their change names that same version. It used to be dropped as a repeat, so `terms_accepted_at` stayed empty for the most common acceptance. The first such change by the customer now stamps it (not assumed); the version is kept, and a time already stamped never moves.
