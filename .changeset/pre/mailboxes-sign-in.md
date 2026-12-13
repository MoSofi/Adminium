---
'@adminium/server': patch
'@adminium/meta': patch
'@adminium/dashboard': patch
'@adminium/i18n': patch
---

Settings → Mailboxes can sign in with Microsoft (Microsoft 365, Outlook.com, shared mailboxes) or Google (Workspace) through an app the owner registers in their own tenant or project, and reads the inbox read-only through Graph or the Gmail API once a minute, from the moment it is connected. The client secret and tokens are sealed and never returned; an ended sign-in tells the settings managers at once and is mended by signing in again as the same account.
