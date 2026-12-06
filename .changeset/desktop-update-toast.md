---
'@adminium/desktop': patch
'@adminium/dashboard': patch
---

**The desktop app says when an update is downloading.** Clicking "Download and Install" used to close the dialog and go quiet until the download finished. Now a toast shows at the click, "Downloading the update in the background", with the percent as it comes down. It then turns into "Update ready to install" with a "Restart now" button, or into "The update could not be downloaded" with a short reason. It is one toast that changes as the download goes on, whether the download was started from the menu or from the About page. The main process sends a new `downloading` update event at the click, and a failed download's reason is cut to its first line.
