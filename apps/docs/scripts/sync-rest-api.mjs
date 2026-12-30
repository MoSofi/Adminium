#!/usr/bin/env node
// SPDX-License-Identifier: MIT
/**
 * Regenerate the derived blocks of `reference/rest-api.md` from
 * `apps/server/openapi.json`.
 *
 *   node scripts/sync-rest-api.mjs [--check]
 *
 * WHY. The page's hand-written "Route groups" table named 18 prefixes. The API
 * has 31, over 161 operations — so 52 operations (a third of the surface:
 * exports, imports, scheduled-reports, email-templates, search, i18n, users,
 * permissions) appeared nowhere, and three of the rows it did have named
 * prefixes no route has ever used (`/views/*`, `/generate/*`, `/schema/*` are
 * all nested under other resources). A reference page that omits a third of the
 * API is worse than none, because it reads as complete.
 *
 * So the two derived blocks below are written from the generated spec, not by
 * hand. What stays hand-written is what a spec cannot say: what a group is FOR.
 * That lives in DESCRIPTIONS, and an undescribed prefix is a hard failure —
 * a new namespace cannot reach the docs as a bare path with no explanation.
 *
 * `--check` fails when the committed page differs from what this would write.
 * `docs-contract.test.ts` asserts the same completeness from the other side, so
 * the gate does not depend on anyone remembering to run this.
 */

import { readFile, writeFile } from 'node:fs/promises';
import { dirname, join } from 'node:path';
import { fileURLToPath } from 'node:url';

const here = dirname(fileURLToPath(import.meta.url));
const repoRoot = join(here, '..', '..', '..');
const SPEC = join(repoRoot, 'apps', 'server', 'openapi.json');
const PAGE = join(repoRoot, 'apps', 'docs', 'src', 'content', 'docs', 'reference', 'rest-api.md');

const check = process.argv.includes('--check');

/**
 * What each `/api/v1` prefix is for. Keyed by the first path segment, which is
 * how the API is actually namespaced — not by a hoped-for grouping.
 */
const DESCRIPTIONS = {
  'error-reports':
    'An error the dashboard had in your browser, given to its own server: only on an instance somebody operates for ' +
    'its owner (Settings → Error reports)',
  'calendar-feed':
    'A person’s private calendar link on a booking table: whether you may renew it, the link itself for its own ' +
    'person only, and a new link that ends the old one. Each route asks your reach on that person’s row',
  about: 'Build version, edition, and the update check',
  'pin-devices':
    'The shared tablets of an add-on that puts a PIN at the door: the places you look after and their tablets, six ' +
    'digits that connect a new one, ending one, and saying one is fine again. For a signed-in lead of the place; no API key',
  'pin-codes':
    'Who has a PIN at such a door, a new start code for somebody of your place (shown once), and setting your own PIN',
  'pin-noted': 'Taps at such a door that were noted and not written: the list for your places, counting or closing one, and closing all that a tablet handed in between two moments',
  ai:
    'Adminium Studio for an add-on’s page, where the operator switched it on: its presets for the apps installed, ' +
    'the account’s credits, a run on a record and the person’s pictures (only the columns a preset reads leave the ' +
    'server; the pictures and files it makes are kept as the person’s own files) and a long job’s state; and words ' +
    'and pictures made with the install’s own AI (a reply or a JSON object that fits a schema, on the person’s ' +
    'daily allowance; pictures on the Designer’s day, kept as the person’s own files). Each route needs ai.make, as ' +
    'a signed-in person',
  analytics:
    'What strangers saw, for staff who hold the analytics grant: each day’s counts, top things, where visitors came ' +
    'from, about how many different visitors each day had and the months kept forever; what is counted about them ' +
    '(read by that grant, changed under the privacy grant with a typed sentence per lowering); deleting one ' +
    'place’s history; and what one signed-in customer looked at, under the privacy people grant',
  leave:
    'One door to leave data on an app’s leave table: a request’s card for whoever has a part in it, deciding '+
    'one or two steps, cancelling, withdrawing, asking for and deciding a change, coming back early, reporting '+
    'sickness and ending it, recording past days, a manager’s queue, team and away answers, covers, contested '+
    'requests, read notices, year-end expiry notices, and HR’s period runs (preview, apply, undo)',
  'quiz-keys':
    'A quiz’s key on a forms table: the right answers and points the quiz door scores with, kept in the meta store ' +
    'and never in the form row. Each route asks your update reach on the form’s row',
  'quiz-attempts':
    'Marking a quiz attempt: its answers beside the key, and essay points a grader gives once it is handed in. ' +
    'Each route asks your update reach on the attempt’s row, a listedWhile limit included',
  desk:
    'A support desk’s reads on an app’s ticket table: the open tickets you reach, banded and ordered by the ' +
    'server’s clock with each view’s count, and the desk’s figures over a period for a holder of its reports right. ' +
    'A table that is not a desk, or one you may not read, is not there. `requests` is the desk’s trusted door: another ' +
    'service opens a request there with a key whose role holds the desk’s `intake` right alone, for a person it signed ' +
    'in or for a guest who confirms by email',
  legal:
    'The legal texts an app’s customers read (legal notice, privacy notice, terms, withdrawal information), ' +
    'per install beside the server’s own set: every scope you may write with what each shows and whose it is, ' +
    'drafts, publishing as the next locked version, history, using the server’s text for the legal notice or ' +
    'the privacy notice, the business the customers deal with, and the needed texts still empty',
  points:
    'What an app or an add-on decided and a lawyer or a tax adviser looks at for a business’s country: every ' +
    'install’s points you look after with their marks, how many are open, marking one as checked at the revision ' +
    'you read, and opening it again',
  chat:
    'A website chat, for staff: whether its automatic answers can call an AI service and a question tried ' +
    'on them; the visitor on the page or gone; taking, replying (also mailed to a visitor who left an ' +
    'address and the page), closing and reopening a conversation; an enquiry made from it under the ' +
    'person’s own create; a reply drafted by Milo; everything its settings page shows; and the breaker’s pause on new chats',
  forms:
    'Whether mail a stranger causes through a form (a sign-up’s confirmation, staff notices by ' +
    'e-mail) goes now, and why not: no public address, or no mail server, for anybody signed in; what a ' +
    'forms builder shows (that answer, whether strangers can reach the pages, the privacy notice, the public ' +
    'address, the listed websites and the roles by name), for staff who read a forms add-on’s forms; and the ' +
    'files strangers sent with a form answer, downloaded by staff who read that add-on’s answers',
  documents:
    'Documents drawn from your own records — the register of what was issued, the bytes ' +
    'behind each one, and the mappings that say which columns make which document. A ' +
    'document keeps a frozen copy of what it was drawn from, so editing or deleting the ' +
    'source row never changes an invoice somebody already has. Reading one needs read ' +
    'access to every table its mapping uses; a caller without all of them is told the ' +
    'document exists and not what is in it.',
  'add-ons':
    'Installed add-ons — list what a host should mount, preview what installing would do, ' +
    'install from a verified package, enable or disable per host, and uninstall',
  'api-keys': 'Issue, list and revoke API keys',
  apps:
    'Micro-SaaS apps installed into this instance — upload a built bundle or download one ' +
    'from the opt-in online catalog, browse what is staged or offered, plan its tables ' +
    'against a connection, install (with the public access it asks for, unless declined), update (giving what a new version adds to its public access only when allowed, and taking back what it drops), ' +
    'rename an older install’s tables to the app’s prefix, ' +
    'change one app’s settings, switch it off and on, set its domains and instances, ' +
    'add and remove its sample data, discard a staged version, uninstall, and upload, review and install a workspace file (several apps in one), finishing a stopped one with Install the rest, and make an own copy of an app or of its customer screens, with the build that serves them',
  assistant:
    'The page assistant — open a session on a page, ask it something, read what the turn ' +
    'came back with, and act on the draft it proposed. Every route needs the assistant ' +
    'permission; saving what it drafts additionally needs the same permission the page’s ' +
    'own save needs. The assistant reads; nothing it does writes a record on its own.',
  audit: 'The audit log — list and read single entries',
  automations:
    'Automation rules — the trigger, the steps and the branches between them; ' +
    'the tables, columns, templates and roles a rule can name; the 30-day counters ' +
    'the cards show; and a dry run that walks the flow without executing anything',
  'automation-runs':
    'Every execution of a rule — the last seven days, the three status filters, ' +
    'one run’s full step-by-step trace, and today’s counters',
  files:
    'Uploaded files and record attachments — upload, list, download (with Range and ETag), ' +
    'attach to a record, rename, move to trash and restore',
  storage:
    'Where uploaded and generated files are stored — configure destinations ' +
    '(this server’s disk, an S3-compatible bucket, a WebDAV server), test one, ' +
    'choose the default, and move existing files between them; and the malware scanner (ClamAV) the files people send are handed to',
  auth: 'Login, logout, session listing, 2FA enrolment, password change and reset',
  bootstrap: 'Everything the dashboard needs on first paint, in one call',
  books:
    'What goes to the business’s bookkeeping service: the one company it goes to, which account and tax code each line ' +
    'is matched to, the owner’s switches and answers, and every entry that waits, was sent or needs a person. ' +
    'It needs the books permissions, and an API key acts for nobody here',
  branding: 'Instance name, colours and logo (read is public; writes are admin)',
  consent:
    'Consent and the do-not-email list — the list itself (search, add, remove), and a record\'s consent: its standing per purpose, its history, recording a yes, "Replied" and "They said no"',
  connect:
    'Connect Supabase: the one-time hand-off from an operator\'s connect service (ADMINIUM_SUPABASE_CONNECT_URL). Start, the return with its one-time code, and the password for an existing project',
  'calendar-sync':
    'A person’s connected calendar as the desk uses it: its state, the calendars read, busy times with no words, ' +
    '"Sync now", and clashes with a booking and keeping them. Each route asks the person’s reach on the row, and an ' +
    'API key acts for nobody here',
  'connected-accounts':
    'A person’s own outside account on a row of an app (a team member’s calendar): its state, connecting it, ' +
    'a one-time link sent to the address on the row or copied, and ending the connection. Each route asks the ' +
    'person’s reach on that row and the app’s named action, and an API key acts for nobody here',
  connections: 'Databases Adminium is pointed at — CRUD, connection test, introspection, schema snapshots, diffs, overrides, and generation',
  data: 'Rows in your database — list, read, create, update, delete, bulk write, undo, and inbound references',
  leads:
    'Finding companies, for staff of an add-on that finds them: search a register, look up one company, add found companies, fill in a ' +
    'company\'s details, and find and keep the people who work there — every write made as the person asking; where each ' +
    'filled field of a company came from, while it still holds what was filled; and the mail a found person is sent, drawn for ' +
    'a made-up person and never sent',
  designer:
    'Adminium Designer on a server people reach — whether it is allowed and switched on, and the switch itself ' +
    '(a Super Admin, with their password). The Designer’s own routes exist only while the server runs it',
  email:
    'The marketing mail settings — each sender’s DKIM key and DNS checks, where replies go, and the addresses ' +
    'a mail service calls to report bounces and spam (no reply ever carries a key or a secret)',
  'email-audience':
    'A campaign to the people of a table — the tables you may send to, their saved views, the first send’s ' +
    'review of people ticked before records were kept, the owner’s switch for existing customers, and a ' +
    'table’s e-mail settings (whether campaigns may mail it, its address and name columns)',
  'email-blocks': 'Reusable email sections saved from the editor — list, save one, delete one',
  'email-runs': 'Campaign sends — cancel a scheduled or running run',
  'email-templates':
    'Email templates and campaigns — the documents, their language variations, the starters, ' +
    'test sends of the on-screen document, and export/import of a bundle',
  events: 'Server-sent events — the fallback when a WebSocket cannot be established',
  export: 'Export everything: one file with the whole installation, made and downloaded once (Super Admin)',
  exports: 'Queued exports of a whole result set, and their downloads',
  geo:
    'Places and routes, for anybody signed in. Towns found by name from a list that ships ' +
    'with the server (no other site is asked, with maps on or off), one town by its id, the ' +
    'towns of up to 200 addresses at once, and the legs between 2 to 50 stops: straight-line ' +
    'estimates unless routes along roads are switched on in Settings → Maps',
  healthz: 'Liveness',
  i18n: 'Runtime translations — locales, keys, bundles, import/export, format errors, and every package’s words per language and install (counts, the editor, approving drafts, copying to every install), filling a language with AI (the estimate, its runs, undo, the drafts customers see, each role’s limit), and Export for Adminium (a language’s changed words of one package, as a file to send back)',
  imports: 'CSV/spreadsheet imports — upload, dry run, run, error report',
  invoices:
    'Invoice templates and invoices — the documents, their language variations, the starters, ' +
    'duplicates, and building an invoice from a template',
  landing:
    'A landing pages add-on, for staff: a page drafted by Milo on the person’s own allowance (no rows, ' +
    'every block marked, never published); the live forms a Form block may show and the live pages a ' +
    'form may end on; the name and steps of the rule a funnel names; what else is counted that a funnel may take as a step (a site’s pages, a counted table’s rows, marked clicks), with its counts per day; a page’s own pictures; and what ' +
    'the editor’s page settings say (reach, notice, the pages hosts and a page’s addresses). The ' +
    'install is named as the add-on kit names it: the X-Adminium-Install header, else ?connectionId=',
  ledgers:
    'The rules that hand rows to an add-on\'s ledger (stock, gift cards) — which tables post into it, ' +
    'whether each rule runs, how many rows hold something under it and how many saves wait to be ' +
    'worked out; the tables and columns a new rule may be drawn from; making the ledger\'s items ' +
    'from a table\'s rows; recording the saves let through while the add-on could not be asked; having ' +
    'one row that produced nothing worked out again; and letting somebody whose wrong proofs are used up ' +
    'try again. Reading needs a session and the connection, the two ' +
    'runs the grant that changes what a table\'s columns mean, and one row again the right the add-on names ' +
    'for correcting, and letting somebody try again the right to read the whole table with its personal details. A rule itself is stored under /connections/:id/tables/:table/postings.',
  jobs: 'Background jobs — enqueue, poll, cancel',
  llm: 'LLM assist — provider config, runs, prompts, diffs, apply, undo',
  me: 'The signed-in user — profile, preferences, notifications, saved layouts',
  mail:
    'Received mail that could not be read: the list (the sender masked, never the message), reading one or all of them ' +
    'again, and setting one aside. Needs the settings grant and a signed-in person, never an API key',
  mailboxes:
    'Mailboxes the server reads its mail from, over IMAP or by signing in with Microsoft or Google: connecting one ' +
    '(over IMAP tested step by step, saved only when every step passes), changing it, the owner’s own Microsoft or ' +
    'Google app, starting a sign-in and asking how it ended, the app that reads it, where reading goes on after a ' +
    'pause, a test mail, its last day, and removing it. No password, client secret or token is ever returned. Needs ' +
    'the settings grant and a signed-in person, never an API key; the return from the provider needs neither',
  meta: 'Where the meta store lives, and relocating it',
  offline:
    'The files one person’s phone may keep so that a page opens again without a signal: only of pages they may open, ' +
    'each with its hash. Asked by the page’s own worker',
  onboarding: 'The first-run checklist',
  'option-lists':
    'Named sets of answers a column accepts, written once and pointed at by as many ' +
    'columns as need them. Reading one needs only a session — a create dialog has to render ' +
    'the choices to anyone who may add a row — while writing needs the same grant that points ' +
    'a column at a list. The built-in lists live in code and are served with their labels in ' +
    'the caller\'s locale; editing one makes an ordinary copy rather than changing it. Deleting ' +
    'a list a column still names is refused with 409 and the columns using it.',
  pages:
    'Pages and dashboards — layout, config, nav order, shared views, and what a template needs from a table (with a new table drafted to fit when none does)',
  project:
    'A project folder on the server that runs one — which pages and schema customizations ' +
    'differ from the deployed files, settling a page changed on both sides, the changed ' +
    'copies `adminium pull --from` writes into the project, running the project’s actions, ' +
    'the built files of its own pages and widgets, and what Admin shows about the project',
  public: 'The scoped public API for customer- and staff-facing pages (off by default)',
  'public-api': 'Turn the public API on or off, and see whether this instance opted in',
  'public-scopes': 'Define what a public key may read — resources, columns, filters and time zone',
  'public-keys': 'Issue, reveal, rotate and revoke the browser-safe keys your pages use',
  'public-endpoints': 'Build the endpoints a key can be granted — source, columns, filters, methods and limits',
  'api-docs': 'The public API catalogue behind /api-docs — what live keys can call; 404 while the page is off',
  permissions: 'The permission catalog every role is built from',
  presence:
    'Someone is using this dashboard: an empty answer the dashboard asks for once a minute while its person is ' +
    'active, only where the operator set ADMINIUM_PRESENCE=on, for a proxy that counts any request as use',
  readyz: 'Readiness — per-dependency verdicts, 503 when a dependency is down',
  'report-documents':
    'Report templates and reports — the block documents behind the report builder, the starters, ' +
    'duplicates, and building a report from a template',
  roles: 'RBAC roles, their permission sets, and which rows each reaches',
  'scheduled-reports': 'Recurring exports delivered on a schedule',
  'schema-import': 'Parse a schema file (SQL, Prisma, Drizzle, the JSON IR, …) into the IR',
  'status-answers':
    'What a record’s status page asks its customer and what was answered, and noting an answer given at the counter, ' +
    'on the phone or in a message',
  'status-links':
    'A record’s status page by private link: which pages a table’s records have, a link to copy, a new one that ends ' +
    'the old, ending it, and the links one person copied, for whoever manages accounts',
  search: 'Cross-resource search for the command palette',
  surfaces: 'Hosted app surfaces — placement in the dashboard, and attaching your own domains',
  settings: 'Instance settings — defaults, branding, email, security, telemetry',
  sites:
    'A site app as Admin shows it: whether it is published and at which revision, the tables and columns anyone ' +
    'may see on it, and the tables its forms write into',
  sms:
    'Text messages: the business’s own Twilio or Telnyx account, its sender, the daily limit and sending hours, ' +
    'Activity, the do-not-text list, text templates, and marketing texts (who a run reaches and why not, runs and ' +
    'their numbers, a person’s marketing yes with its double opt-in). Changes need a signed-in person, never an API key',
  texts:
    'Customers’ texts and the answers to them: the conversations a person may read (every one with `texts.read` ' +
    'or `texts.reply`, one app’s with its role’s `texts:@:read` or `texts:@:reply`), one conversation, a reply ' +
    'through the send path, marking it read, each app’s replies switch (`sms.manage`), and a text to the number ' +
    'on a record the person reaches. Every read and reply is audited; an API key reaches none of them',
  setup:
    'First-boot super-admin creation, whether setup is still open, the one-time setup token, and — in that same ' +
    'window — checking a database for an Adminium store already in it and adopting that store',
  system: 'Version and instance information',
  users: 'People on the server — invite, suspend, delete, assign roles',
  video:
    'Films on the streaming video service, when the operator set one (`ADMINIUM_VIDEO_*`): an upload address for one record\'s file column, a film already kept here sent by pull link, and where a film stands',
  teams: 'Teams and who leads them: a lead reaches the rows of the people in the team',
  templates:
    'The templates list on adminium.dev — what Adminium Designer reads of a template before it offers a remix',
  workspaces:
    'Workspaces: named groups of the server’s databases, kept by whoever manages connections. A database may be ' +
    'in several workspaces or in none, and deleting a workspace leaves its databases where they are. Save workspace makes one app per database and downloads them as one file',
  people: 'Names and ids of staff, for picking somebody (an owner, a hand-over)',
  payments:
    'Admin → Payments: connect a payment service with your own keys, choose the ways to pay and ' +
    'their rules, mark tables payable, set the pay page and make pay links. Setup changes need ' +
    'payments.manage and a signed-in person (never an API key); payments.view reads only.',
  privacy:
    'A person’s data by their e-mail address — finding everything kept about them, downloading it as a .zip of ' +
    'JSON and CSV, erasing them in place (with a preview of what goes and what stays), and how long things are kept — plus the privacy notice ' +
    '(business name, notice address), the sender’s postal address and visitor counting (Off, Counts only or Per ' +
    'visitor, and the visitor banner’s words). Needs privacy.manage (only the Super Admin ' +
    'holds it unless granted) and a signed-in person; the postal address needs settings.manage.',
  reviews:
    'A reviews add-on’s staff verbs beyond its table: why each review waits (the filter’s reasons as codes, whether it ' +
    'was taken private, the mode it came in under), for reviews you reach on the table, and deleting a review for good ' +
    'with a reason from the hide list. Delete needs reviews.delete (the Super Admin and the Admin hold it), has no undo, ' +
    'takes the review off the totals and keeps who, when, the reason and the stars, never the words. The table is named ' +
    'as /data names it: its real name (the one a page’s config gives), bare or with its schema, or its model id.',
  views:
    'How many times strangers saw a landing page or a form, per day (views, known bots left out; opened and sent ' +
    'for a form on a page), with when counting started. For whoever may read the table the counted rows are in.',
  'widget-data': 'The queries widgets run, singly and in batches',
  words:
    'What staff are told of the rows a screen shows, in an add-on\'s stock words — in, low or out for ' +
    'up to sixty rows of a table named as it is stored, and for a caller who reads the add-on\'s stock ' +
    'tables the figure behind the word: the exact count, the batch and its expiry, the line that runs ' +
    'out first, and whether stock or the day\'s portions bind',
};

const METHODS = ['get', 'post', 'put', 'patch', 'delete'];

function operations(spec) {
  const rows = [];
  for (const path of Object.keys(spec.paths)) {
    for (const method of METHODS) {
      if (spec.paths[path][method] === undefined) continue;
      rows.push({ method: method.toUpperCase(), path });
    }
  }
  return rows;
}

/** `/api/v1/connections/{id}/schema` → `connections`. */
function prefixOf(path) {
  return path.replace(/^\/api\/v1\//, '').split('/')[0];
}

function renderGroups(rows) {
  const byPrefix = new Map();
  for (const row of rows) {
    const prefix = prefixOf(row.path);
    byPrefix.set(prefix, (byPrefix.get(prefix) ?? 0) + 1);
  }
  const missing = [...byPrefix.keys()].filter((prefix) => DESCRIPTIONS[prefix] === undefined);
  if (missing.length > 0) {
    console.error(
      `No description for ${missing.map((m) => `/api/v1/${m}`).join(', ')}.\n` +
        `Add one to DESCRIPTIONS in ${'apps/docs/scripts/sync-rest-api.mjs'} — a new ` +
        'namespace must not reach the reference page as a bare path.',
    );
    process.exit(1);
  }
  const lines = ['| Group | Ops | |', '|---|---:|---|'];
  for (const prefix of [...byPrefix.keys()].sort()) {
    const count = byPrefix.get(prefix);
    const label = count === 1 ? `\`/api/v1/${prefix}\`` : `\`/api/v1/${prefix}/*\``;
    lines.push(`| ${label} | ${String(count)} | ${DESCRIPTIONS[prefix]} |`);
  }
  return lines.join('\n');
}

function renderOperations(rows) {
  const byPrefix = new Map();
  for (const row of rows) {
    const prefix = prefixOf(row.path);
    if (!byPrefix.has(prefix)) byPrefix.set(prefix, []);
    byPrefix.get(prefix).push(row);
  }
  const out = [];
  for (const prefix of [...byPrefix.keys()].sort()) {
    out.push(`### \`/${prefix}\``, '');
    out.push('```http');
    for (const row of byPrefix.get(prefix)) out.push(`${row.method} ${row.path}`);
    out.push('```', '');
  }
  return out.join('\n').trimEnd();
}

const BLOCKS = [
  ['groups', renderGroups],
  ['operations', renderOperations],
];

const spec = JSON.parse(await readFile(SPEC, 'utf8'));
const rows = operations(spec);
let page = await readFile(PAGE, 'utf8');

for (const [name, render] of BLOCKS) {
  const begin = `<!-- BEGIN GENERATED: ${name} -->`;
  const end = `<!-- END GENERATED: ${name} -->`;
  const from = page.indexOf(begin);
  const to = page.indexOf(end);
  if (from === -1 || to === -1) {
    console.error(`${PAGE} is missing the ${begin} … ${end} markers.`);
    process.exit(1);
  }
  page = `${page.slice(0, from + begin.length)}\n\n${render(rows)}\n\n${page.slice(to)}`;
}

const committed = await readFile(PAGE, 'utf8');
if (check) {
  if (committed !== page) {
    console.error(
      'reference/rest-api.md is STALE — the route tree no longer matches the page.\n' +
        'Re-generate it: pnpm --filter @adminium/docs run rest-api',
    );
    process.exit(1);
  }
  console.log(`ok — rest-api.md covers all ${String(rows.length)} operations`);
  process.exit(0);
}

await writeFile(PAGE, page, 'utf8');
console.log(`Wrote ${PAGE} (${String(rows.length)} operations)`);
