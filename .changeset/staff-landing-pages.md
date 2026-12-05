---
'@adminium/server': patch
'@adminium/docs': patch
---

**An app's staff side can list its own Landing pages, drafts included, and open one in the editor.** `GET /api/v1/apps/<key>/landing-pages` (the side module's `staff.landingPages()`) answers, to anybody who may open that copy's staff screens, every page of each Landing pages add-on attached to that copy on its database: its add-on, key, name, address, state (draft, live, off), language and when it was changed and published, never its content. Each page and each add-on carries `href`, the dashboard path of the Landing pages editor on it (`/add-ons/pages/pages/page/<key>`), or null for a reader who could not open it there. A reader held to some pages, or a pages table kept private or read-logged, is told of none. An older server has no such route.
