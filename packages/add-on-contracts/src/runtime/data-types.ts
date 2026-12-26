// SPDX-License-Identifier: MIT
/**
 * THE DATA KIT'S SIGNATURES — what `host.data` holds, as a page reads it.
 *
 * A page of an add-on that keeps tables reads and writes them through hooks
 * the host publishes, with the signed-in reader's own grants: nothing a page
 * can do here is something that reader could not do on a generated page.
 * Tables are named by the add-on's OWN short names; the host finds the real
 * table and the connection from the add-on's install.
 *
 * Types only. A host checks itself against them (`satisfies AddOnDataHooks`)
 * without importing the shim, which reads the host at module load.
 */

import type { FormSummary } from '../forms/summary.js';

/** A value as a row holds it: decimals and money are text, so no figure is rounded on the way. */
export type DataValue = string | number | boolean | null;
export type DataRow = Readonly<Record<string, DataValue>>;

/** One filter of a list: a column, how it is compared, and with what. */
export interface DataFilter {
  column: string;
  op: 'eq' | 'neq' | 'in' | 'gt' | 'gte' | 'lt' | 'lte' | 'contains' | 'empty' | 'notEmpty';
  value?: DataValue | readonly DataValue[];
}

export interface DataSort {
  column: string;
  direction: 'asc' | 'desc';
}

/** A refusal as the page may show it: the server's code, its sentence, and what it says of the row. */
export interface DataError {
  code: string;
  message: string;
  details?: Readonly<Record<string, unknown>>;
}

export interface UseRecordsOptions {
  filter?: readonly DataFilter[];
  sort?: readonly DataSort[];
  page?: number;
  pageSize?: number;
  /** The columns to read; absent, every column the reader may see. */
  columns?: readonly string[];
  /** Read nothing while false (a list that waits for a choice). */
  enabled?: boolean;
}

export interface UseRecordsResult {
  rows: readonly DataRow[];
  /** Whether a later page exists. The server filters and pages; the page never holds the whole table. */
  hasMore: boolean;
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}

export interface UseRecordResult {
  row: DataRow | null;
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}

/** What a ledger said of one save: whether its answer was written, and what it told staff of the line. */
export interface PostingSaid {
  ledger: string;
  state: string;
  reason?: string;
  left?: string;
  notes?: readonly { line: number; note: string }[];
}

/** One row's outcome of a write made row by row. */
export type EachResult = { key: string; ok: true; row: DataRow; postings?: readonly PostingSaid[] } | { key: string; ok: false; error: DataError } | { key: string; ok: false; notRun: true };

/**
 * A code Adminium made that is shown once and stored nowhere it can be read
 * again (a gift card's): handed to whoever made the row, with the ticket a
 * print of it takes.
 */
export interface OnceValue {
  table: string;
  key: string;
  column: string;
  value: string;
  print: string;
}

export interface WriteResult {
  /** The row as it was saved, with every column Adminium decided. */
  row: DataRow;
  once?: readonly OnceValue[];
  /** What each ledger the save posted into said of it; absent where it posted into none. */
  postings?: readonly PostingSaid[];
}

export interface UseWriteResult {
  create: (values: Readonly<Record<string, DataValue>>) => Promise<WriteResult>;
  update: (key: string | number, values: Readonly<Record<string, DataValue>>) => Promise<WriteResult>;
  /**
   * Removes one row. `reason`: why, for a table that asks (`removal.reason` in
   * its manifest): kept in the removal's audit entry and with the removed row;
   * refused by a table that asks for none, and required where it says so.
   */
  remove: (key: string | number, options?: { reason?: string }) => Promise<void>;
  /** The same change to up to 500 rows, one save each: what a bulk change is where a save may post. */
  /** `from`: the state every row was seen in — a row that moved meanwhile is refused, never moved twice. */
  updateEach: (keys: readonly (string | number)[], values: Readonly<Record<string, DataValue>>, options?: { from?: string }) => Promise<readonly EachResult[]>;
  /** Up to 500 rows made, one save each. */
  createEach: (rows: readonly Readonly<Record<string, DataValue>>[]) => Promise<readonly EachResult[]>;
  saving: boolean;
  error: DataError | null;
}

/**
 * Reads made when something happens — a scan, a run over a sheet's lines —
 * and not while the page is drawn: the same routes and the same grants as
 * the lists, answered as a promise.
 */
export interface UseReadResult {
  list: (table: string, options?: Omit<UseRecordsOptions, 'enabled'>) => Promise<{ rows: readonly DataRow[]; hasMore: boolean }>;
  /** One row by its key; null where there is none the reader may see. */
  get: (table: string, key: string | number) => Promise<DataRow | null>;
}

/** A row with the rows that belong to it, made in one save. */
export interface TreeNode {
  values: Readonly<Record<string, DataValue>>;
  children?: Readonly<Record<string, readonly TreeNode[]>>;
}

export interface UseTreeWriteResult {
  create: (tree: TreeNode) => Promise<WriteResult>;
  /** What the save would do, with nothing written. */
  dryRun: (tree: TreeNode) => Promise<Readonly<Record<string, unknown>>>;
  saving: boolean;
  error: DataError | null;
}

/** Moves a row along its states by one of its table's declared actions: the action's id, and what its confirm asked for. */
export type UseStateMoveResult = (key: string | number, actionId: string, values?: Readonly<Record<string, DataValue>>) => Promise<WriteResult>;

export interface UseAccessResult {
  /** False until the reader's grants are known. */
  ready: boolean;
  canRead: (table: string, columns?: readonly string[]) => boolean;
  canCreate: (table: string) => boolean;
  canUpdate: (table: string) => boolean;
  /** Whether the reader may make this declared action of the table, from the state a row is in. */
  canMove: (table: string, actionId: string, from?: string) => boolean;
  /** Whether the add-on is connected to something that offers this (`has` of the kit's one read). */
  has: (feature: string) => boolean;
  /** The currency of the database the add-on's tables are in (ISO 4217); null when the owner set none. Absent on a host older than 0.3.18. */
  currency?: string | null;
  /** The time zone Adminium holds for that database (an IANA name), which its mails write times in; null when it holds none. Absent on a host older than 0.4.17. */
  timeZone?: string | null;
  /** True while that zone is only the server's own and nobody has set it. Absent on a host older than 0.4.17. */
  timeZoneGuessed?: boolean;
}

export interface LookUpAnswer {
  kind: string;
  table: string;
  key: string;
  /** The columns the add-on's `lookUp` shows of the row. Never the code itself. */
  row: DataRow;
  rows?: readonly DataRow[];
  /** How the row was found: by the code typed, or by a customer's address. */
  by?: 'code' | 'address';
  /** The last four of the stored code, for "the card ending Q4XP"; null where there is no code to end. */
  last4?: string | null;
  /** An address only: how many further rows it matched. */
  more?: number;
}

export interface UseLookUpResult {
  /** One typed or scanned value, tried against each kind the add-on declares. Null: nothing found. */
  find: (typed: string) => Promise<LookUpAnswer | null>;
  finding: boolean;
  error: DataError | null;
}

/** What a ledger says of one row with nothing written. The staff fields are present only for a reader of the stock tables. */
export interface WordsAnswer {
  id: string;
  state: 'in' | 'low' | 'out';
  left?: string;
  exact?: string;
  after?: string;
  batch?: string;
  expires?: string;
  cause?: 'stock' | 'portions';
  first?: { item: string; unit: string };
  soon?: boolean;
}

export interface UseWordsResult {
  /** `table`: the host table's stored name; `ids`: up to 60 of its rows' keys. */
  ask: (table: string, ids: readonly (string | number)[]) => Promise<readonly WordsAnswer[]>;
}

export interface OpenDocumentOptions {
  /** Open the print dialog once it is drawn. */
  print?: boolean;
  paper?: string;
  /** The ticket of a code shown once (`OnceValue.print`). */
  once?: string;
  values?: Readonly<Record<string, DataValue>>;
  locale?: string;
}

export interface UseDocumentResult {
  open: (kind: string, table: string, key: string | number, options?: OpenDocumentOptions) => Promise<void>;
  opening: boolean;
  error: DataError | null;
}

export interface UseExportResult {
  /** Starts an export of a table's rows; answers its id. */
  start: (table: string, options: { filter?: readonly DataFilter[]; columns?: readonly string[]; format: 'csv' | 'xlsx' }) => Promise<string>;
  download: (id: string) => Promise<void>;
  running: boolean;
  error: DataError | null;
}

/**
 * A form's results, counted by the engine over every answer (a forms add-on's
 * pages): what a survey's results page shows, with no row read. `invited` and
 * `answered` count its invitations; null when the add-on keeps none.
 */
export interface FormSummaryAnswer extends FormSummary {
  invited: number | null;
  answered: number | null;
}

export interface UseFormSummaryResult {
  /** Null until it is in, and for no form. */
  summary: FormSummaryAnswer | null;
  loading: boolean;
  error: DataError | null;
  refetch: () => void;
}

/** A column of a table a form may become a row of. */
export interface FormTableColumn {
  name: string;
  label: string;
  /** Its kind (`text`, `integer`, `enum`, `date`, …). */
  kind: string;
  /** The row must have it. */
  required: boolean;
  /** A link to another row: filled only from a named survey's invitation, never from a question. */
  link: boolean;
  /** An enum's values, in order: what a choice question's ids must be to fill it (from Adminium 0.3.41). */
  values?: readonly string[];
  /** The longest text the column holds (from Adminium 0.3.41). */
  maxLength?: number;
}

/** A table an app opens to forms (its `publicAccess` entry under the key `forms`): what a form's answer may become a row of. */
export interface FormTable {
  /** The id "becomes" names it by. */
  id: string;
  tableRef: string;
  label: string;
  /** The name of the app that opens it. */
  app: string;
  /** The columns an answer may fill. */
  columns: readonly FormTableColumn[];
  /** The slug of a generated page of the table the reader may open: a row it became is at `/p/<page>/r/<key>` (from Adminium 0.3.41). */
  page?: string;
  /** The column a form's fixed "Source" value goes into, as the app names it (from Adminium 0.3.41). */
  sourceColumn?: string;
  /**
   * The app's own boxes for texts on this table (from Adminium 0.3.76): the
   * page a stranger fills draws each one, unticked, under any form whose map
   * fills its `phone`. Its `column` is never in `columns`: no question fills it.
   */
  textBoxes?: readonly FormTextBox[];
}

/** A box for texts an app's forms entry declares: what it agrees to, the number it is for, and the column it ticks. */
export interface FormTextBox {
  class: 'service' | 'marketing';
  phone: string;
  column: string;
}

export interface UseFormTablesResult {
  /** Every table a form of this add-on may become a row of; empty when no app opens one. Absent from a host older than 0.3.40. */
  tables: readonly FormTable[];
}

/** One row whose posting into the add-on's ledger produced nothing: the table by its short name (or a host's), the row's key, the rule's id. */
export interface WorkOutAgainAsk {
  table: string;
  key: string | number;
  posting: string;
}

/**
 * What came of it. `made`: rows were written now. `nothing`: it was worked
 * out and still wrote none. `not-due`: there is nothing to work out: it wrote
 * its rows before, was given back, or does not stand where its rule takes.
 * `refused`: the add-on's code said no or cannot be asked now (`reason`).
 */
export interface WorkedOutAgain {
  state: 'made' | 'nothing' | 'not-due' | 'refused';
  rows: number;
  reason?: string;
}

export interface UseWorkOutAgainResult {
  ask(row: WorkOutAgainAsk): Promise<WorkedOutAgain>;
  asking: boolean;
  /** The last ask the server turned away: a missing right, a row that is not there. */
  error: DataError | null;
}

/** A file put into a file column of one of the add-on's own rows, and the row as saved with it. */
export interface UploadResult {
  /** What the column now holds for the file: its reference, in the column's own shape. */
  ref: string;
  /** The stored file's id. */
  id: string;
  /** The file's name, as it was sent. */
  name: string;
  /** Its type, as Adminium read it from the bytes (never the browser's claim). */
  mime: string;
  /** Its size in bytes, as stored (a cleaned SVG is its cleaned size). */
  size: number;
  /**
   * An SVG is kept only cleaned: what the cleaner took out of it, by name (an
   * element as `<script>`, an attribute or a style property by its own name),
   * each once. Empty for any other file, and when nothing was taken out.
   */
  removed: readonly string[];
  /** The row as it was saved with the file in its column. */
  row: DataRow;
}

/**
 * Puts files into one file column of one of the add-on's own tables. The
 * bytes go through the dashboard's own files route, judged as a record
 * form's upload is: the reader's grant on the table, the column's file rule
 * (the kinds it takes, its size, an SVG cleaned, a font or a model read
 * whole). The row is then saved with the file in the column, through the data
 * routes and every rule of the table, which is when the file becomes the
 * row's. A refusal of either leaves no file behind.
 */
export interface UseUploadResult {
  /** Uploads `file` and saves it into the column of the row `key`. `name`: the file's name, when `file` is a Blob with none. */
  upload: (key: string | number, file: Blob, options?: { name?: string }) => Promise<UploadResult>;
  uploading: boolean;
  error: DataError | null;
}

/**
 * A table followed live: what the page is told while it follows one.
 * `connected` is false while the live line is down (the lists still read on
 * their own; they are read again as soon as it is back).
 */
export interface UseLiveTableResult {
  connected: boolean;
}

/* ─── The phone parts (from Adminium 0.4.14; absent before) ─── */

/** One place on a map. */
export interface MapViewPin {
  /** The row's key, as text: what `onSelect` and `onMovePin` are called with. */
  id: string;
  /** A row's position as its columns hold it, number or decimal text. One that is no position is left out of the map. */
  lat: number | string | null;
  lng: number | string | null;
  /** The place's name, in the reader's words: said by its pin and written in the list beside the map. */
  label: string;
  /** Default `accent`. */
  tone?: 'neutral' | 'accent' | 'pos' | 'warn' | 'danger' | 'info';
  /** `town`: only the middle of its town is known. Drawn hollow, and marked so. */
  by?: 'town' | 'exact';
}

/** One leg of a way, as the server measured it. */
export interface MapViewLeg {
  distanceM: number | null;
  durationS: number | null;
  /** A straight line and not a road. */
  estimate: boolean;
  unknown?: true | undefined;
}

export interface MapViewWay {
  /** One between each two neighbours. */
  legs: readonly MapViewLeg[];
  line?: { type: 'LineString'; coordinates: number[][] } | undefined;
}

/**
 * A map with a list of the same places beside it. Whether maps are shown is
 * the owner's setting; switched off, the list stands alone and nothing is
 * asked of the map server. An add-on that draws one says `maps: true` in its
 * manifest, so the owner is asked at its install.
 */
export interface MapViewProps {
  pins: readonly MapViewPin[];
  /** The `id` of the pin that is picked. Left out, the map keeps what the person picks. */
  selected?: string | null;
  onSelect?: (pinId: string) => void;
  /**
   * Saves a pin put on a new spot, by pointer or keyboard; giving it turns
   * that on. Answer the save's promise: a rejection, or `{ refused }` with
   * the reason in the reader's words, puts the pin back and says why.
   */
  onMovePin?: (pinId: string, at: { lat: number; lng: number }) => void | Promise<void | { refused: string }>;
  /**
   * Makes the pins the stops of a way, in their order. `true` lets this
   * server measure it: along roads where the owner allows that, else in
   * straight lines marked "about". A function answers a way of the page's own.
   */
  route?: boolean | ((stops: readonly { lat: number; lng: number }[]) => Promise<MapViewWay>);
  /** Default `km`. */
  units?: 'km' | 'mi';
  /** The list's heading for a screen reader. */
  listLabel?: string;
  /** Said in place of the map while there is no pin. */
  emptyLabel?: string;
  /** The map's name for a screen reader. */
  'aria-label'?: string;
}

/** What the signature pad and the photo field share: the file column of one of the add-on's own tables. */
interface FilePartProps {
  /** The add-on's own short name for the table. */
  table: string;
  /** The file column the files are for: its rule says what it takes. */
  column: string;
  label?: string;
  'aria-label'?: string;
  disabled?: boolean;
  /** Drawn as wrong, and said so (the save was refused for it). */
  invalid?: boolean;
  /**
   * Used in place of the browser's `fetch` for the files. An offline queue's
   * `fetchFor(fetch)` keeps them on the phone until the row that names them is sent.
   */
  fetch?: (input: string, init?: RequestInit) => Promise<Response>;
}

/**
 * A pad signed with a finger, a pen or the mouse, or by typing the name. What
 * is kept is sent for the column, and `onChange` gets its id: the page names
 * it in the row it saves. A signature signed over before that is thrown away.
 */
export interface SignaturePadProps extends FilePartProps {
  /** The file id the column holds now. */
  value?: string | null;
  onChange: (fileId: string | null) => void;
}

/**
 * Photos from the phone's camera or its pictures, each made smaller, sent for
 * the column and shown with a button that takes it out. `onChange` gets the
 * ids the field holds, in order: the page names them in the row it saves.
 */
export interface PhotoInputProps extends FilePartProps {
  value?: readonly string[];
  /** Default 6. */
  max?: number;
  /** The longest side a photo is sent at, in pixels. Default 2048. */
  maxSide?: number;
  onChange: (fileIds: string[]) => void;
  /** Whether a photo is still being sent: a page waits before it saves. */
  onBusy?: (busy: boolean) => void;
}

/** One question of a page that says `offline` in its manifest, asked with `useKept`. */
export interface UseKeptOptions extends Omit<UseRecordsOptions, 'page' | 'pageSize'> {
  /** One of the tables the page's `offline.reads` names. Rows of any other are shown and never kept. */
  table: string;
  /** The most rows to read. Default, and most: what the page may keep (`offline.rows`), or 500. */
  limit?: number;
  /**
   * When these rows have served their purpose (a finished round, twelve hours on): they leave the
   * phone then, however long the page may keep. Null: when the page's own time is over.
   */
  until?: (rows: readonly DataRow[]) => Date | null;
}

export interface UseKeptResult {
  rows: readonly DataRow[];
  loading: boolean;
  /** Why there are no rows: the server's refusal, or no signal and nothing kept. */
  error: DataError | null;
  /** Whether the server gave them just now. False: they are the ones kept on this phone, from `asOf`. */
  live: boolean;
  /** When the server gave them, by the phone's clock. */
  asOf: Date | null;
  /** More rows than the phone may keep: these are the first ones only. */
  cut: boolean;
  refetch: () => void;
}

/** What `OfflineBar` needs of a queue: `openQueue` of `@adminiumjs/app-kit/offline` answers one. */
export interface OfflineBarQueue {
  lines(): readonly OfflineBarLine[];
  subscribe(listener: () => void): () => void;
  kept(): 'phone' | 'memory';
  isOld(line: OfflineBarLine): boolean;
  sendOld(id: string): Promise<boolean>;
  remove(id: string): Promise<boolean>;
}

/** One save the queue holds, as the bar reads it. */
export interface OfflineBarLine {
  id: string;
  madeAt: string;
  kind: string;
  state: string;
  quiet: boolean;
  meta: Record<string, unknown>;
  refusal: { code: string; message: string } | null;
}

/**
 * What a page that works without a signal says of itself, in one bar: since
 * when its rows are, that nothing is kept on this phone, that a newer version
 * is here, and how many saves wait, with a list of them ("Waiting to be
 * sent"). It draws nothing while there is nothing to say.
 */
export interface OfflineBarProps {
  /** The page's queue; left out by a page that only reads. */
  queue?: OfflineBarQueue;
  /** Since when the rows on screen are, while they are kept ones (`asOf` of a `useKept` that is not `live`). */
  asOf?: Date | null;
  /** What a save is, in the page's words ("Stop 4 delivered"). */
  describe?: (line: OfflineBarLine) => string;
  /** Why it was refused, in the page's words. Left out: the server's sentence. */
  refusal?: (line: OfflineBarLine) => string;
  /** Shows "Tell the office" on a refused save, and is called when it is pressed. */
  onTell?: (line: OfflineBarLine) => void;
}

/** How a queued save ended: `unknown` when no answer came. */
export type QueueSaved = { state: 'saved'; row: DataRow } | { state: 'refused'; error: { status: number; code: string; message: string; details?: unknown } } | { state: 'unknown' };

/**
 * What an offline queue (`openQueue` of `@adminiumjs/app-kit/offline`) sends
 * a page's saves through: the add-on's own tables by their short names, as
 * the signed-in person. If somebody else signs in on the browser meanwhile,
 * it sends nothing and answers a 401, so what was kept waits for its person.
 */
export interface QueueSessionResult {
  readonly connectionId: string;
  /** What to call the store: one per add-on, install, database and person. `phoneStore(session.storeName)`. */
  readonly storeName: string;
  now: () => Date;
  /** With the retry key the table keeps in its `retryKey` column: the same key again answers the row the first one made. */
  create: (table: string, values: Readonly<Record<string, unknown>>, key: string) => Promise<QueueSaved>;
  update: (table: string, id: string | number, values: Readonly<Record<string, unknown>>, more?: { seen?: Readonly<Record<string, unknown>> }) => Promise<QueueSaved>;
  /** One of the table's declared actions, or a state's own name, from the state it was pressed in. */
  act: (table: string, id: string | number, action: string, from: string, more?: { values?: Readonly<Record<string, unknown>>; stateColumn?: string }) => Promise<QueueSaved>;
  get: (table: string, id: string | number) => Promise<DataRow | null>;
  list: (table: string, query?: { where?: { column: string; op: 'eq'; value: unknown }; limit?: number }) => Promise<{ rows: DataRow[] }>;
  /** The queue's own files, for a column of one of the add-on's own tables: `POST /files?…` and `DELETE /files/:id`. Nothing else is sent. */
  call: <T = unknown>(method: 'GET' | 'POST' | 'PATCH' | 'PUT' | 'DELETE', path: string, body?: unknown, headers?: Record<string, string>) => Promise<T>;
}

/**
 * Adminium Studio (`host.data.studio`, from Adminium 0.4.5; absent before): presets that make texts and
 * pictures for a record, run on adminium.app with the account's AI credits. Every call is the signed-in
 * person's, who needs "Make content with AI" (`ai.make`); what a preset reads of a record is the
 * columns its `reads` name and nothing else, as the person reads them. The answers are Studio's own
 * (`studio-api@1`), passed on: the fields typed here are the ones a page needs.
 */
export interface StudioPresetInput {
  id: string;
  /** `choice`: one of `options` (a shape, a length), sent as its value; left empty, the first is meant. */
  kind: 'text' | 'picture' | 'choice';
  label: string;
  required: boolean;
  options?: readonly { value: string; label: string }[];
  /** A text's most characters. */
  max?: number;
  multiline?: boolean;
  /** A picture's largest size, and the types taken (`image/jpeg`…). */
  maxBytes?: number;
  types?: readonly string[];
}

export interface StudioPreset {
  /** `<app>/<preset>`, e.g. `ecommerce-shop/product-texts`. */
  id: string;
  /**
   * The app it is for, as installed here (`ecommerce-shop@0.3.1`); for a preset offered whatever
   * apps there are, the add-on that keeps its results (`media@0.1.0`), or `*`.
   */
  app: string;
  kind: 'run' | 'job';
  label: string;
  description: string;
  /** What a done run charges, shown before it runs (for a run counted by the second, the least it costs). */
  credits: number;
  /** The page asks the person before it runs, naming the credits (an AI video clip). */
  confirm?: boolean;
  /** A run counted by the second (an AI clip): the credits a second, and the input that says how many seconds. */
  credits_per_second?: number;
  seconds_input?: string;
  /** For paid plans only; `available` is false on a trial (the page says why instead of the button). */
  paid_only?: boolean;
  available?: boolean;
  /** The most pictures one run takes (4; a slide video 8). */
  max_pictures?: number;
  inputs: readonly StudioPresetInput[];
  /**
   * The record columns it reads: the first entry is the record's own table; then a row it links to
   * (`via`), the last rows that link to it (`of`), or the one row of a settings table (`single`, of
   * the add-on `addOn` names where an app has a table of that name too). Tables are named by their
   * app's short names (`lessons`, Media's `media`), as in its manifest.
   */
  reads: readonly { table: string; columns: readonly string[]; as?: string; via?: string; of?: string; last?: number; single?: true; addOn?: string }[];
  /** What it makes, and where each result can be saved. */
  outputs: readonly { field: string; kind: 'text' | 'number' | 'list' | 'picture' | 'file' | 'rows'; label: string; to: StudioOutputTarget }[];
}

/**
 * Where a result can be saved: a column of the record (or of a row it reaches); the record's send
 * flow, as a draft; new rows (a `rows` result: each table it may add to, with the columns it may
 * set); or only as part of the new rows of the `rows` output named (`inRows`).
 */
export type StudioOutputTarget =
  | { table: string; column: string }
  | { email: 'subject' | 'body' }
  | { rows: readonly { table: string; columns: readonly string[] }[] }
  | { inRows: string };

/**
 * A row a run hands back to be created. Nothing is written by the run: the page saves the rows in
 * list order, as the person, when they save, each through the normal save.
 */
export interface StudioNewRow {
  /** The row's name inside the run, so a later row can point at it. */
  ref: string;
  /** The table, as this database names it (an add-on that prefixes its tables: `media_media`). */
  table: string;
  values: Record<string, unknown>;
  /** Columns set to the id of a row saved before it: an earlier row's `ref`, or `$record` for the run's record. */
  links?: Record<string, string>;
  /** Columns that take a picture or a file of the run: the file id it was kept as (the person's own, not yet in any record). */
  files?: Record<string, string>;
}

/**
 * A preset's short table names as this database names them, by app or add-on key: for each app and
 * add-on installed here, each short name its install made (`products`) to the real table
 * (`ecommerce_shop_products`). Only the tables of installed packages; a package with none has an
 * empty map. A page names the real table in its record picker, a run's `record` and its saves.
 */
export type StudioTableNames = { [appOrAddOnKey: string]: { [shortName: string]: string } };

export interface StudioPresets {
  lang: string;
  presets: readonly StudioPreset[];
  /** The short table names of each app and add-on here, as this database names them. */
  tables: StudioTableNames;
}

export interface StudioCredits {
  tier: 'trial' | 'paid';
  credits_left: number;
  payg: { on: boolean; left: number };
  resets_at: string | null;
  free_run: boolean;
  /** Where credits are added (adminium.app's billing page). */
  billing_url: string;
}

/**
 * A result of a run: words, numbers and lists as made (an empty text is left out); a picture, or a
 * file that is no picture (a print PDF, an MP4 video), kept as the person's own new file, not yet in
 * any record; new rows to save, in order.
 */
export type StudioResult =
  | { field: string; kind: 'text'; value: string }
  | { field: string; kind: 'number'; value: number }
  | { field: string; kind: 'list'; value: unknown[] }
  | { field: string; kind: 'rows'; value: readonly StudioNewRow[] }
  | { field: string; kind: 'picture'; fileId: string; mime: string; contentPath: string; made: { service: string; model: string } }
  | { field: string; kind: 'file'; fileId: string; mime: string; name: string; sizeBytes: number; contentPath: string; made: { service: string; model: string } };

/**
 * A run, or a long job's state. A job (a print file, a video) is answered at once without results
 * (`job`, `poll_after`): `poll` it, no sooner than `poll_after` seconds, until it is no longer
 * `running`. A job still waiting for its turn reads `running` with `queued: true`.
 */
export interface StudioRun {
  id: string;
  preset: string;
  kind?: 'run' | 'job';
  state: 'running' | 'done' | 'failed' | 'refused';
  /** The preset's list, and what was charged (0 for the free run or a run that failed). */
  credits: number;
  charged: number;
  free: boolean;
  error: string | null;
  /** A long job's id (the run's own), while it is one. */
  job?: string;
  /** A job waiting for its turn, not yet started. */
  queued?: boolean;
  /** Seconds to wait before the next poll, while the job runs. */
  poll_after?: number;
  /** A done job whose results Studio no longer keeps, and this server never saw. */
  expired?: boolean;
  /** What was changed on the way (a text trimmed to its limit), and a file this server did not keep. */
  notes?: readonly string[];
  /** Present once the run is done. */
  results?: readonly StudioResult[];
}

export interface StudioRunInput {
  preset: string;
  /** By the preset's input ids: words, or `{ fileId }` of a picture the person may read (at most the preset's `max_pictures`, 5 MiB each). */
  inputs?: Record<string, string | number | boolean | null | { fileId: string }>;
  /** The record the preset reads. `table` is its table's name, `id` its key. */
  record?: { connectionId: string; table: string; id: string | number };
  /** The database the pictures are kept for when no record is named. */
  connectionId?: string;
}

/**
 * A refusal as a page shows it, thrown by each call: `STUDIO_OFF`, `FORBIDDEN`, `STUDIO_NO_CREDITS`
 * (with `billing_url` in `details`: an "Add credits" button), `STUDIO_BUSY`, `STUDIO_TIMEOUT`…, and
 * Studio's own sentence in `message`.
 */
export interface StudioError extends DataError {
  status: number;
}

export interface AddOnStudio {
  /** Studio is on for this server and the person may use it: offer it only then. */
  readonly available: boolean;
  presets: () => Promise<StudioPresets>;
  credits: () => Promise<StudioCredits>;
  /** Runs a preset. A long job answers its state without results: `poll` it until it is done (`poll_after`). */
  run: (input: StudioRunInput) => Promise<StudioRun>;
  poll: (runId: string) => Promise<StudioRun>;
}

/**
 * Own-key AI for an add-on's page (`host.data.ai`, from Adminium 0.4.5; absent before): words and
 * pictures made with this install's own AI connection and picture maker, as the signed-in person,
 * who needs "Make content with AI" (`ai.make`). Nothing of a record is read: the page sends its own
 * words. No picture goes in (the providers take words only).
 */
export interface AiTextInput {
  /** What the model is told it is and does; at most 8,000 characters. */
  system?: string;
  /** At most 32,000 characters. */
  prompt: string;
  /**
   * A JSON schema the reply must fit (its root `"type": "object"`, at most 16 KB): said to the model,
   * its reply checked, and asked again once when it does not fit. Checked: `type`, `properties`,
   * `required`, `additionalProperties: false`, `items`, `enum`, `const`, the lengths, item counts
   * and number bounds.
   */
  schema?: Record<string, unknown>;
  /** The reply's most tokens, at most 8,000 (2,000 when left out). */
  maxTokens?: number;
}

export interface AiTextResult {
  text: string;
  /** With a schema: the reply as its object, checked against it. */
  json?: Record<string, unknown>;
  /** Asked again once because the first reply did not fit the schema. */
  repaired: boolean;
  /** Spent of the person's daily AI allowance (the one the assistant counts). */
  tokens: number;
  model: string;
}

export interface AiPicturesInput {
  /** What the picture shows: cut to 600 characters. */
  prompt: string;
  shape?: 'square' | 'wide' | 'tall';
  /** 1 to 4. */
  count?: number;
  /** The database the pictures are kept for, so they can go into its columns. */
  connectionId?: string;
}

export interface AiPicturesResult {
  /** Each the person's own new file, not yet in any record, marked as made with AI. */
  pictures: readonly { fileId: string; mime: string; width: number; height: number; contentPath: string; made: { service: string; model: string } }[];
  asked: number;
  refused: number;
  failed: number;
  /** The day's pictures left, the person's and everybody's on this server. */
  left: { mine: number; all: number };
}

/**
 * A refusal as a page shows it, thrown by each call: `FORBIDDEN` (no `ai.make`), `AI_UNAVAILABLE`,
 * `AI_ALLOWANCE_USED` (`resetsAt` in `details`), `AI_OUTPUT_INVALID`, `AI_PICTURES_UNAVAILABLE`,
 * `AI_PICTURE_ALLOWANCE`, `AI_PICTURE_REFUSED`…
 */
export interface AiError extends DataError {
  status: number;
}

export interface AddOnAi {
  text: (input: AiTextInput) => Promise<AiTextResult>;
  pictures: (input: AiPicturesInput) => Promise<AiPicturesResult>;
}

/** The data kit's hooks, by name. */
export interface AddOnDataHooks {
  useRecords: (table: string, options?: UseRecordsOptions) => UseRecordsResult;
  useRecord: (table: string, key: string | number | null) => UseRecordResult;
  useRead: () => UseReadResult;
  useWrite: (table: string) => UseWriteResult;
  useTreeWrite: (table: string) => UseTreeWriteResult;
  useStateMove: (table: string) => UseStateMoveResult;
  useAccess: () => UseAccessResult;
  useLookUp: (addOnKey?: string) => UseLookUpResult;
  useWords: (wordsId: string) => UseWordsResult;
  useDocument: () => UseDocumentResult;
  useExport: () => UseExportResult;
  /** A form's results, counted over every answer (a forms add-on, from Adminium 0.3.40). */
  useFormSummary: (formId: string | number | null) => UseFormSummaryResult;
  /** The tables a form may become a row of (a forms add-on, from Adminium 0.3.40). */
  useFormTables: () => UseFormTablesResult;
  /** A row that produced nothing in one of the add-on's ledgers, worked out again (from Adminium 0.4.17; absent before). */
  useWorkOutAgain: (ledger: string) => UseWorkOutAgainResult;
  /** Files into a file column of one of the add-on's own tables (from Adminium 0.3.43; absent before). */
  useUpload: (table: string, column: string) => UseUploadResult;
  /**
   * Follows one of the add-on's own tables live (from Adminium 0.3.64; absent
   * before): whenever a row of it is written, by anybody, through any door
   * (a stranger's chat message or form answer too), the page's lists and rows
   * of that table are read again, and once more each time the live line comes
   * back after a drop, since a change made while it was down is never sent
   * again. Only while the reader may read the table; nothing of the row
   * itself is handed to the page.
   */
  useLiveTable: (table: string, options?: { enabled?: boolean }) => UseLiveTableResult;
  /**
   * The session an offline queue sends this page's saves through (from Adminium 0.4.14; absent
   * before). The same object while the person, the add-on and its database are the same.
   */
  useQueueSession: () => QueueSessionResult;
  /**
   * Rows that are shown again without a signal (from Adminium 0.4.17; absent before): the server's
   * answer, kept on this phone for the person signed in, and the one kept last when none comes in
   * time. `name` tells one question of the page from another. On a page that does not say `offline`,
   * and where nothing may be kept, it is a plain list.
   */
  useKept: (name: string, options: UseKeptOptions) => UseKeptResult;
  /**
   * Opens the assistant's panel (Milo) beside the page (from Adminium 0.3.64;
   * absent before), with `prompt`, when given, in its box: the person reads
   * it, changes it if they like, and sends it themselves. Nothing is sent by
   * the call. A prompt is cut to 4,000 characters. False, and nothing opens,
   * for someone who may not use the assistant. A plain call, not a hook: call
   * it from a button's press.
   */
  openAssistant: (options?: { prompt?: string }) => boolean;
  /**
   * Adminium Studio (from Adminium 0.4.5; absent before): its presets, the account's credits, a
   * run and a long job's poll. Plain calls, not hooks. A page asks `studio?.available` before it
   * offers anything.
   */
  studio: AddOnStudio;
  /**
   * Own-key AI (from Adminium 0.4.5; absent before): words and pictures made with this install's own
   * AI, as the person. Plain calls, not hooks; a page checks `ai` is there before it offers them.
   */
  ai?: AddOnAi;
}

/**
 * What `host.data` is: its version, the hooks above, and the components of
 * `ADD_ON_DATA_EXPORTS` — each the host's own, so a page looks and behaves
 * like the rest of the dashboard.
 */
export type AddOnDataKit = { readonly version: number } & AddOnDataHooks & Readonly<Record<string, unknown>>;
