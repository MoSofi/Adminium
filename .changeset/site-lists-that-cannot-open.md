---
"@adminium/server": patch
---

- Website templates and sites: the check names a list a site could not show once installed, such as one ordered by a column it does not show, with its table and column. Before, the check passed and the site answered “not available” for every list and form. The server now writes a warning to its log when a site’s lists cannot be opened, and the site’s forms keep working.
