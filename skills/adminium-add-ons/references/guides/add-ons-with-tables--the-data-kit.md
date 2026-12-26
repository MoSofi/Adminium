<!-- produced from apps/docs/src/content/docs/guides/add-ons-with-tables.md § The data kit; do not edit -->

# Add-ons that keep tables of their own: The data kit

A page of the add-on's own code does not fetch its tables itself. It imports
`@adminium/add-on-data`, which the build aliases to a shim, and gets the dashboard's own parts and
hooks: the signed-in reader's grants, the dashboard's cache, its look in light, dark and
right-to-left. A manifest whose pages use it says `"hostApi": 2`.

```tsx
import { Card, DataTable, StatusPill, useAccess, useRecords, useWrite } from '@adminium/add-on-data';

export default function Transfers() {
  const { rows, loading } = useRecords('transfers', { sort: [{ column: 'id', direction: 'desc' }] });
  const { canCreate } = useAccess();
  // …
}
```

Tables are named by the add-on's own short names (`transfers`, never `inventory_transfers`).
Nothing a page does through the kit is something its reader could not do on a generated page: a
read or a write the role does not grant is refused the same way.
