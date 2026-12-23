<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit; do not edit -->

# Add-ons that keep tables of their own: The data kit

The parts are `Card`, `Grid`, `Stack`, `Sheet` (with `SheetHeader`, `SheetBody`, `SheetFooter`),
`StickyBar`, `Divider`, `Skeleton`, `DataTable`, `Stat`, `KeyValueList`, `StatusPill`,
`ProgressBar`, `Pagination`, `MonoText`, `Field`, `Input`, `NumberInput`, `Textarea`, `DateInput`,
`Select`, `Combobox`, `Switch`, `Checkbox`, `RadioGroup`, `RadioCard`, `ToggleChip`, `InputGroup`,
`Menu`, `MenuItem`, `ConfirmModal` and `Link`, and three for work [on a phone](https://docs.adminium.dev/guides/add-ons-with-tables/#on-a-phone):
`MapView`, `SignaturePad` and `PhotoInput`.

Three things to know:

- **Lay a page out with the parts.** A class of your own is in no stylesheet the dashboard
  loads. A part carries no words: pass every label from the add-on's own strings.
- **Money and decimals are text** in a row, so no figure is rounded on the way.
- **An older Adminium has no kit.** Importing the shim there throws, and the dashboard shows "This
  page needs a newer Adminium." in place of the page. `compatibility.minAdminiumVersion` keeps the
  add-on from being installed there in the first place.
