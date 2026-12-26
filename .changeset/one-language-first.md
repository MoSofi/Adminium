---
'@adminium/server': patch
'@adminium/dashboard': patch
'@adminium/meta': patch
'@adminium/i18n': patch
'@adminium/docs': patch
---

A new server is lighter and speaks one language first. The setup wizard asks for the language; the dashboard and the email templates start in it, and **Languages** on the Email templates page adds any of the others. The Docker image carries a ready-made database, so a first start no longer runs every migration. Servers already set up keep every template they have.

After too many tries, setup says to wait a minute instead of asking to check the connection.
