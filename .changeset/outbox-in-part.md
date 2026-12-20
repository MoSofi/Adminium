---
"@adminium/server": patch
"@adminium/manifest": patch
---

An app's outbox reaches an add-on that only a part of the app needs. A producer of a part whose feature needs the add-on (or one gated by such a feature) may read that add-on's settings — a reminder dated by Invoices' own ladder — while the app only suggests the add-on (`outbox.settingInPart`); any other producer is still refused one. The part's mail may carry the add-on's document through the outbox's link to a table of the part (`emailTemplates.attachInPart`): installed without the add-on, the part is left out with the link, and a template no kind sends any more drops its document and the lines said only beside it, while one a kind outside the part still sends keeps it, so that install is refused unless the document is optional. Needs Adminium 0.4.3.
