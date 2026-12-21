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

| Hook | What it gives |
|---|---|
| `useRecords(table, options?)` | A filtered, sorted page of rows, and whether more exist. The server filters and pages. |
| `useRecord(table, key)` | One row. |
| `useRead()` | `list` and `get` as promises, for a read made when something happens (a scan, a run over a sheet's lines) and not while the page is drawn. |
| `useWrite(table)` | `create`, `update`, `remove`, and `createEach` / `updateEach` for up to 500 rows, one save each. `updateEach` takes `{from}`, the state the rows were seen in, and answers what a ledger said of each row. `remove(key, { reason })` says why, for a table that asks ([Removed rows](https://docs.adminium.dev/reference/manifest/#removed-rows)). |
| `useTreeWrite(table)` | A row with the rows under it in one save, and a `dryRun` of it. |
| `useStateMove(table)` | Makes one of the table's declared [actions](https://docs.adminium.dev/reference/manifest/#buttons-on-a-record) on a row. |
| `useAccess()` | `canRead`, `canCreate`, `canUpdate`, `canMove`, `has(feature)`, and `currency`: the currency of the database your tables are in, or `null` when the owner set none. |
| `useLookUp()` | Finds a row by a typed or scanned code, through the add-on's [`lookUp`](https://docs.adminium.dev/reference/manifest/#what-a-typed-code-may-find). |
| `useWords(id)` | Asks the add-on's [stock words](https://docs.adminium.dev/reference/manifest/#stock-words) about up to 60 rows. |
| `useDocument()` | Draws a document for a row and opens it, or prints it. |
| `useExport()` | Starts an export of a table's rows and downloads it. |
| `useFormSummary(formId)` | A forms add-on: the form's results, counted by Adminium over every answer (per choice, per score, per star, the recommend score, answers per language, and how many were invited and answered), under the reader's read grant on the answers. No row reaches the page. From Adminium 0.3.40. |
| `useFormTables()` | A forms add-on: the tables an app opens to forms (its `publicAccess` entry under the key `forms`), each with its app's name and the columns an answer may fill, the link columns marked (filled only from a named survey's invitation). A page lists them and reads none of their rows. From Adminium 0.3.40. |
| `useUpload(table, column)` | `upload(key, file, { name? })` puts a file into a file column of one of the add-on's own rows: the bytes are judged by the column's rule, then the row is saved with the file. Answers the reference the column holds, the file's id, name, type, size, and `removed`: what was taken out of an SVG. See [Files in its own columns](https://docs.adminium.dev/guides/add-ons-with-tables/#files-in-its-own-columns). From Adminium 0.3.43. |
| `useLiveTable(table, { enabled? })` | Follows one of the add-on's own tables: whenever a row of it is written, by anybody and through any door, the page's lists and rows of that table are read again. Only while the reader may read the table; nothing of the row is handed to the page. From Adminium 0.3.64. |
| `openAssistant({ prompt? })` | Not a hook: a call for a button's press. Opens the assistant's panel beside the page, with `prompt` (cut to 4,000 characters) in its box for the person to read and send; nothing is sent by the call. Answers `false`, and opens nothing, for someone who may not use the assistant. From Adminium 0.3.64. |
| `studio` | Not a hook: Adminium Studio's calls, where the server's operator switched Studio on. `studio.available` is true only there, for someone whose role has **Make content with AI**: ask it before offering anything (`studio` itself is absent before 0.4.5). `presets()` lists what Studio makes for the apps installed here, in the person's language, each with its inputs, the record columns it `reads` (of the record, a row it links to, the rows that link to it, or the one row of a settings table, never a secret or personal column), its outputs and its credits, and beside them `tables`: for each app and add-on installed here, its short table names as this database names them (`{ "ecommerce-shop": { "products": "ecommerce_shop_products" } }`), which a page uses in its record picker, a run's `record` and its saves; `credits()` what the account has left. `run({ preset, inputs, record? })` runs one: inputs are words or `{ fileId }` of a picture the person may read (at most the preset's `max_pictures`, 4 unless it says more and never past 8, 5 MiB each), `record` is `{ connectionId, table, id }` (the table by its real name, or the preset's short name). Only the columns the preset reads leave the server, as the person reads them, and pictures only cleaned. Texts come back as they were made; each picture, and each file that is no picture (a print PDF, an MP4 video, kept only where the server takes that kind), as the person's own new file (`fileId`), marked as made with AI, which a save puts into a column; `notes` say what was changed on the way, or a file that was not kept. A long job answers 202 with its id and `poll_after` (and `queued: true` while it waits its turn): `poll(id)` until it is no longer `running`. A job's results are kept on the server the first time a poll finds it done, for its person alone, after a restart too, for a week. A refusal is thrown with the server's `code` and Studio's own `message` (`STUDIO_NO_CREDITS` carries `billing_url` in `details`, for an "Add credits" button). |
| `ai` | Not a hook: own-key AI, through this server's own AI connection and picture maker, for someone whose role has **Make content with AI** (`ai` itself is absent before 0.4.5). `ai.text({ prompt, system?, schema?, maxTokens? })` answers a prompt (at most 32,000 characters; a system text at most 8,000; at most 8,000 tokens back) on the person's daily AI allowance, the one the assistant counts; with a JSON `schema` (its root an object, at most 16 KB) the reply comes back as `json`, checked against it and asked again once when it does not fit. `ai.pictures({ prompt, shape?, count?, connectionId? })` makes up to 4 pictures with the picture service chosen for the Designer, on the same daily counts, each kept as the person's own new file (`fileId`), marked as made with AI. No picture goes in: the services take words only. A refusal is thrown with the server's `code` (`AI_ALLOWANCE_USED` carries `resetsAt` in `details`). |

The parts are `Card`, `Grid`, `Stack`, `Sheet` (with `SheetHeader`, `SheetBody`, `SheetFooter`),
`StickyBar`, `Divider`, `Skeleton`, `DataTable`, `Stat`, `KeyValueList`, `StatusPill`,
`ProgressBar`, `Pagination`, `MonoText`, `Field`, `Input`, `NumberInput`, `Textarea`, `DateInput`,
`Select`, `Combobox`, `Switch`, `Checkbox`, `RadioGroup`, `RadioCard`, `ToggleChip`, `InputGroup`,
`Menu`, `MenuItem`, `ConfirmModal` and `Link`.

Three things to know:
