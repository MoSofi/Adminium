---
"@adminium/server": patch
---

"End every membership" loses nobody. When it was stopped halfway, or one member's rows could not be saved, the memberships it had cancelled were not on its list, so an undo missed them, and a renewal written ahead could stay due. The list is now kept as it goes, one member keeps no other waiting, and the next run finishes what was left. A member whose own cancel meets somebody else's save too often now reads "try again".
