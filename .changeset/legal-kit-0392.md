---
'@adminium/legal-kit': patch
'@adminium/docs': patch
---

**The EU switch can start at no, the cancellation link column is named, and a mail can carry no withdrawal parts at all.** `euSettingsColumns(columns, { default: false })` makes the owner's switch not nullable with a default of no, so the EU parts stay off until the owner says yes (Client Portal and Sales CRM patched this by hand). `receiptLinkColumn()` carries the kit's own "Cancellation" label in the eight languages. `legalEmailParts(source, locale, { withdrawal: "none" })` gives only the terms, for a contract the right of withdrawal does not cover at all, such as a medical treatment.
