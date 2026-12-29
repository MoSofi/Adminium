---
'@adminium/manifest': patch
'@adminium/i18n': patch
'@adminium/server': patch
'@adminium/dashboard': patch
---

Apps: an app can say in which states of a record a customer may open its document, such as an invoice once the order is paid (`documents: [{ "kind": "invoice", "when": { "status": ["paid"] } }]`). Until now a customer could get a document of their own record that the app's pages did not offer yet, by a request made by hand. Asked for in another state, it is not there and nothing is drawn; one the office drew in another state stays with the office; and one the customer had while the record stood right stays theirs, also after a refund or a cancellation. When an app starts to use it, the update's check names the documents, since one a customer could open before may close. The manifest then asks for Adminium 0.4.27. An app that names its documents as before works as before.
