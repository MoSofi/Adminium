---
'@adminium/server': patch
'@adminium/manifest': patch
'@adminium/widgets': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
'@adminium/docs': patch
---

An app can say which values a role, or a visitor's page, may give a column of a new row. Such a column that is left out is now judged as if its default had been sent: when the default is not one of the allowed values, the save is refused, and the form says at the field that a choice is needed. Until now the default was taken, although it could not have been sent. A column without a default, and a record's first state, are left out as before. A price can still be asked for before every choice is made: only the save asks for it. Forms you have published go on taking answers: one that has no question for such a column writes the default as before, and the form's page says that a question is missing.

If you built a website of your own on an app's public access, check that it sends these columns. Two apps have one that a page could leave out until now, and is refused without it from this release on: Bookings, where a new booking must say its `channel` (`page` or `embed`), and Clubs & Associations, where somebody who puts their name down for a duty must send `state` (`coming`). The apps' own pages send both already.

An import into a table is refused before it starts when the person's role may not give the default of a column it cannot bring in. And a new app that limits the values of a column Adminium works out itself is refused when it is installed or updated, because that limit would not be kept; apps installed already go on running.
