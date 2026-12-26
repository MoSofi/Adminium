// SPDX-License-Identifier: MIT
/**
 * The data kit's shim: what a page bundle's build aliases
 * `@adminium/add-on-data` to (see `./index.ts`), so the page lays itself out
 * with the HOST's parts and reads and writes its add-on's tables through the
 * HOST's hooks — the signed-in reader's grants, the dashboard's own cache.
 *
 * The names are `ADD_ON_DATA_EXPORTS` and nothing else; `add-on-host.test.ts`
 * holds the two equal. Importing this module on a host that publishes no kit,
 * or an older one, throws `AddOnHostTooOld` — which the host shows as "This
 * page needs a newer Adminium."
 */

import { requireAddOnData } from './index.js';

const data = requireAddOnData();

export const Card = data['Card'] as never;
export const Grid = data['Grid'] as never;
export const Stack = data['Stack'] as never;
export const Sheet = data['Sheet'] as never;
export const SheetHeader = data['SheetHeader'] as never;
export const SheetBody = data['SheetBody'] as never;
export const SheetFooter = data['SheetFooter'] as never;
export const StickyBar = data['StickyBar'] as never;
export const Divider = data['Divider'] as never;
export const Skeleton = data['Skeleton'] as never;
export const DataTable = data['DataTable'] as never;
export const Stat = data['Stat'] as never;
export const KeyValueList = data['KeyValueList'] as never;
export const StatusPill = data['StatusPill'] as never;
export const ProgressBar = data['ProgressBar'] as never;
export const Pagination = data['Pagination'] as never;
export const MonoText = data['MonoText'] as never;
export const Field = data['Field'] as never;
export const Input = data['Input'] as never;
export const NumberInput = data['NumberInput'] as never;
export const Textarea = data['Textarea'] as never;
export const DateInput = data['DateInput'] as never;
export const Select = data['Select'] as never;
export const Combobox = data['Combobox'] as never;
export const Switch = data['Switch'] as never;
export const Checkbox = data['Checkbox'] as never;
export const RadioGroup = data['RadioGroup'] as never;
export const RadioCard = data['RadioCard'] as never;
export const ToggleChip = data['ToggleChip'] as never;
export const InputGroup = data['InputGroup'] as never;
export const Menu = data['Menu'] as never;
export const MenuItem = data['MenuItem'] as never;
export const ConfirmModal = data['ConfirmModal'] as never;
/** The three phone parts: undefined on a host older than 0.4.14 (`MapViewProps`, `SignaturePadProps` and `PhotoInputProps` type them). */
export const MapView = data['MapView'] as never;
export const SignaturePad = data['SignaturePad'] as never;
export const PhotoInput = data['PhotoInput'] as never;
/** Undefined on a host older than 0.4.17 (`OfflineBarProps` types it). */
export const OfflineBar = data['OfflineBar'] as never;
export const Link = data['Link'] as never;
export const useRecords = data['useRecords'] as never;
export const useRecord = data['useRecord'] as never;
export const useRead = data['useRead'] as never;
export const useWrite = data['useWrite'] as never;
export const useTreeWrite = data['useTreeWrite'] as never;
export const useStateMove = data['useStateMove'] as never;
export const useAccess = data['useAccess'] as never;
export const useLookUp = data['useLookUp'] as never;
export const useWords = data['useWords'] as never;
export const useDocument = data['useDocument'] as never;
export const useExport = data['useExport'] as never;
export const useFormSummary = data['useFormSummary'] as never;
export const useFormTables = data['useFormTables'] as never;
/** Undefined on a host older than 0.3.43: a page asks `host.data.useUpload` before it offers an upload. */
export const useUpload = data['useUpload'] as never;
/** Undefined on a host older than 0.3.64: a page asks `host.data.useLiveTable` before it follows a table. */
export const useLiveTable = data['useLiveTable'] as never;
/** Undefined on a host older than 0.4.14: a page asks `host.data.useQueueSession` before it keeps saves on the phone. */
export const useQueueSession = data['useQueueSession'] as never;
/** Undefined on a host older than 0.4.17: a page asks `host.data.useWorkOutAgain` before it offers to work a row out again. */
export const useWorkOutAgain = data['useWorkOutAgain'] as never;
/** Undefined on a host older than 0.4.17: a page that says `offline` asks its lists with it. */
export const useKept = data['useKept'] as never;
/** Undefined on a host older than 0.3.64: a page asks `host.data.openAssistant` before it offers "Ask Milo". */
export const openAssistant = data['openAssistant'] as never;
/** Undefined on a host older than 0.4.5: a page asks `studio?.available` before it offers Adminium Studio. */
export const studio = data['studio'] as never;
/** Undefined on a host older than 0.4.5: a page asks `ai` is there before it offers own-key AI (`ai.text()`, `ai.pictures()`). */
export const ai = data['ai'] as never;

export default data;
