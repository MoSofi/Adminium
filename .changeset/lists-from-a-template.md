---
'@adminium/manifest': patch
'@adminium/meta': patch
'@adminium/server': patch
---

Apps: a row made from a template can be given up to four lists at once (`fromTemplate` as a list), such as the days, the parts and the rooms of a trip. They are written with the row in one save, all of them or none: up to 100 rows a list and 200 together. The manifest then asks for Adminium 0.4.27; an app with one list keeps its manifest as it is. A date copied from a template no longer becomes the day before on a PostgreSQL or MySQL database when the server's time zone is ahead of UTC.
