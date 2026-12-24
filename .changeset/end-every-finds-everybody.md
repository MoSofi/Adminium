---
"@adminium/server": patch
"@adminium/dashboard": patch
"@adminium/meta": patch
"@adminium/i18n": patch
---

"End every membership" loses nobody. When it was stopped halfway, or one member's rows could not be saved, the memberships it had cancelled were not on its list, so an undo missed them, and a renewal written ahead could stay due. The list is now kept as it goes, one member keeps no other waiting, and the next run finishes what was left. Only one run is at work at a time, and an undo stops it and takes back the whole list. A member who cancels by themselves meanwhile stays cancelled, and the card and a notice say how many still end, and why. A member whose own cancel meets somebody else's save too often now reads "try again". When its tries are used up, the payment managers are told how many memberships are left, and the card offers "Try again", which goes on with the same list; an undo does the same.
