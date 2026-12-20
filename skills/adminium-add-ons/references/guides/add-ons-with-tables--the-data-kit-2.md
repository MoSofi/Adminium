<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit; do not edit -->

# Add-ons that keep tables of their own: The data kit

- **Lay a page out with the parts.** A class of your own is in no stylesheet the dashboard
  loads. A part carries no words: pass every label from the add-on's own strings.
- **Money and decimals are text** in a row, so no figure is rounded on the way.
- **An older Adminium has no kit.** Importing the shim there throws, and the dashboard shows "This
  page needs a newer Adminium." in place of the page. `compatibility.minAdminiumVersion` keeps the
  add-on from being installed there in the first place.
