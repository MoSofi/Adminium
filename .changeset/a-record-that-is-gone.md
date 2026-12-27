---
"@adminium/server": patch
---

Changing a record somebody else has just deleted now says that it is gone. Before, the save answered as if it had worked, and the activity log and automations heard of a change that never was. A change of a record's own key is answered, logged and undone as what it is.
