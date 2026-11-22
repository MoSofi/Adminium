// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/en-US/studio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "addOns": {
    "browse": {
      "all": "All",
      "bundled": "On this server",
      "categories": "Categories",
      "discard": "Discard",
      "download": "Download",
      "emptyBody": "This build shipped none, and the online catalogue is off.",
      "emptyOnlineBody": "The online catalogue is on, but the last check found nothing. Try checking for newer.",
      "emptyTitle": "No add-ons available",
      "install": "Install",
      "missing": "Missing",
      "missingBody": "Its files are not on this server, so none of it loads.",
      "needsNewer": "Needs Adminium {version} or later",
      "noMatchBody": "No add-on here matches that search and category.",
      "noMatchTitle": "Nothing matches",
      "offline": "Showing the add-ons already on this server. Browsing online is switched off, and nothing here has contacted the internet.",
      "online": "Includes add-ons from the online catalogue. Checking for newer versions is a separate action.",
      "refresh": "Check for newer",
      "search": "Search add-ons",
      "title": "Available",
      "toggle": "Browse the online catalogue",
      "upgrade": "v{version} available",
      "upgradeAction": "Update",
      "getting": "Getting it…",
      "onlineList": "What adminium.dev offers, and what is already on this server. Install fetches an add-on and asks before it adds anything.",
      "offLine": "The list of adminium.dev is off on this server. Showing it asks adminium.dev for the list, which tells it this server’s address, the time and its Adminium version. Installing an add-on names that add-on.",
      "showAvailable": "Show what is available",
      "fetchingTitle": "Fetching the list",
      "fetchingBody": "Asking adminium.dev what is available. This takes a moment."
    },
    "card": {
      "needsApiKey": "Needs an API key",
      "needsOauth": "Connects with OAuth",
      "by": "by {author}",
      "comingSoon": "Coming soon",
      "notYet": "Not available yet",
      "updated": "Updated {date}"
    },
    "category": {
      "artwork": "Artwork",
      "data": "Data",
      "delivery": "Delivery",
      "email": "Email",
      "marketing": "Marketing",
      "payments": "Payments"
    },
    "confirm": {
      "cancel": "Cancel",
      "close": "Close",
      "discard": "Discard",
      "discardBody": "The downloaded files are deleted. Nothing was installed, so nothing else changes — you can download it again whenever you like.",
      "discardTitle": "Discard this download",
      "disconnect": "Disconnect",
      "disconnectBody": "Its keys are deleted and it stops making calls. Every table and every row it created stays exactly as it is, and you can reconnect at any time.",
      "disconnectTitle": "Disconnect this add-on",
      "uninstall": "Uninstall",
      "uninstallBody": "Its keys are deleted and its files are removed from this server. Every table and every row it created stays exactly as it is. You can install it again later.",
      "uninstallTitle": "Uninstall this add-on",
      "updateTitle": "Update to {version}",
      "updateBody": "This version changes the add-on’s own tables. Nothing you have is removed; until the update finishes, the add-on does nothing.",
      "update": "Update",
      "updatePublicBody": "This version would open more of the add-on to the public. Update without ticking the box and nothing new is opened.",
      "updateRolesBody": "This version lets apps’ roles do more with the add-on’s tables. Check what each gets before you update.",
      "updateCopyTitle": "Update {addOn} on {database} to {version}",
      "updateCopyOf": "Copy {n} of {total}. Every copy runs one version, so each is updated in turn.",
      "updateWiderBody": "This version shows visitors more through endpoints they already use. Check what each shows before you update."
    },
    "connect": {
      "apiKey": "API key",
      "submit": "Connect"
    },
    "consent": {
      "cancel": "Cancel",
      "close": "Close",
      "confirm": "Install",
      "hosts": "Attach to",
      "loading": "Working out what this would do…",
      "subtitle": "What this add-on will do, before it can do it.",
      "title": "Install {name}",
      "database": "Which database?",
      "databaseHelp": "This add-on keeps tables of its own, and they all go in one database. It cannot be moved later.",
      "databasePick": "Choose a database"
    },
    "error": "Something went wrong",
    "incomplete": {
      "tables": "making its tables",
      "seeds": "adding the rows its tables start with",
      "writers": "adding its pages, roles and rules",
      "finish": "finishing",
      "body": "The install stopped while {stage}. Nothing was undone, and nothing is lost: install it again to finish.",
      "update": "The update stopped part way. Nothing was undone, and until it is finished the add-on does nothing: update it again to finish."
    },
    "installed": {
      "connected": "Connected",
      "disconnect": "Disconnect",
      "egress": "May contact: {hosts}",
      "emptyBody": "Install an add-on above and it will appear here with its hosts and connection.",
      "emptyTitle": "Nothing installed yet",
      "missing": "Missing",
      "missingBody": "Its files are not on this server, so none of it loads. Install it again, or remove it.",
      "untrusted": "Its code did not load: Adminium does not know who made this package (it is neither one this version ships nor one from the catalogue). Install it from the catalogue to use it.",
      "notLoaded": "Part of its code did not load. The server’s log says why.",
      "notConnected": "Not connected",
      "off": "off",
      "on": "on",
      "title": "Installed",
      "uninstall": "Uninstall",
      "setUpInPayments": "Set up in Payments",
      "paymentsWho": "Someone with the “Set up payments” permission sets this up in Payments.",
      "sourcesWhere": "Set up its sources on its own Sources screen.",
      "sourceEgress": "{source} may contact: {hosts}",
      "sourceWebsite": "{source}: Adminium reads each company’s own website itself"
    },
    "job": {
      "body": "Fetching and verifying. Nothing is installed until you say so.",
      "failed": "The download did not finish. Nothing was installed.",
      "title": "Downloading"
    },
    "plan": {
      "blocked": "This cannot be installed here",
      "needsColumns": "This add-on needs columns you do not have",
      "needsColumnsBody": "Adminium will not add columns to tables you already own. Add them yourself, then install.",
      "noData": "This add-on reads and writes no tables of its own.",
      "reuse": "This add-on will use tables you already have:",
      "willCreate": "This will create tables in your database",
      "willCreateBody": "Installing creates these tables. Uninstalling later leaves them, and their data, alone.",
      "database": "Its tables go in the database “{name}”.",
      "pages": "Pages: {names}.",
      "roles": "Roles: {names}. You are given the first one, so you can open its pages.",
      "lists": "Lists of choices: {names}.",
      "documents": "Document layouts: {count}.",
      "seeds": "Its tables start with a few rows of their own, which are yours to change.",
      "makesTitle": "Installing also adds"
    },
    "settings": {
      "badJson": "That is not valid JSON, so it was not saved.",
      "fillFailed": "This add-on’s own settings control could not be loaded. Nothing from it has been run.",
      "fillSaveFailed": "That change could not be saved. Nothing was changed.",
      "notHere": "This add-on is not installed",
      "notHereBody": "This add-on is not installed here, or its settings are not yours to keep. An administrator can install it, or give your role its settings.",
      "pageNamed": "{name} settings",
      "pageTitle": "Add-on settings",
      "save": "Save settings",
      "title": "Settings"
    },
    "sideload": {
      "file": "Package file (.tgz)",
      "hint": "For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.",
      "sha": "Integrity (sha512-…)",
      "shaHint": "The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.",
      "submit": "Upload",
      "title": "Upload a package",
      "uploaded": {
        "title": "Uploaded {name} {version}",
        "body": "Install it from the list above."
      },
      "untrusted": "The package is stored and can be installed, but Adminium does not know who made it: the part of it that decides things while a record is saved will not run.",
      "untrustedCode": "The package is stored and can be installed, but Adminium does not know who made it: the code it runs inside Adminium will not run. Install it from the catalogue to use it."
    },
    "subtitle": "Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "It is still in use",
      "inUsePosting": "A rule on “{table}” hands rows to it.",
      "inUsePrice": "The price rule on “{table}” asks it for prices.",
      "inUseFeature": "{app} uses it for “{feature}”. Switch it off for {app} first.",
      "pages": "Its pages go: {names}.",
      "pagesKept": "Pages you edited stay, as your own: {names}.",
      "roles": "Its roles go: {names}. People who hold one lose it ({count}).",
      "tables": "Its tables stay, with every row: {names}.",
      "drop": "Also delete its tables and everything in them. This cannot be undone.",
      "type": "Type {key} to delete its tables"
    },
    "upgradeNote": "Updating keeps the hosts an add-on is attached to and the connection it already has.",
    "veto": {
      "body": "The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.",
      "title": "This deployment cannot browse online"
    },
    "public": {
      "title": "Public access",
      "through": "Your customers can reach it through the public key of an app it is attached to: {refs}.",
      "link": "It makes a link key of its own: whoever holds a link opens that one record, and can only read it.",
      "ownLink": "It makes a link key of its own: whoever holds a record's own link opens that one record, and may change some of it while it is in a state the add-on names.",
      "ownLinkRemove": "It makes a link key of its own: whoever holds a record's own link opens that one record, and may change some of it or delete it while it is in a state the add-on names.",
      "allow": "Allow public access",
      "allowHelp": "Left unticked, nothing is opened to the public. You can allow it later.",
      "cannot": "Only someone who may manage API keys can allow this.",
      "askTitle": "Allow public access?",
      "askBody": "{name} is on for {app}, and nothing of it is open to the public yet. Allowing it puts these on the public key of {app}: {refs}.",
      "askLater": "Not now",
      "askConfirm": "Allow"
    },
    "forms": {
      "notVouched": "The package is stored and can be installed, but Adminium does not know who made it: its forms will not open for visitors. Install it from the catalogue to use them."
    },
    "copyFailed": "{database}, copy {n} of {total}: {message}",
    "copiesDone": "{count, plural, one {The copy before it is updated.} other {The # copies before it are updated.}} Press Update to carry on."
  },
  "capability": {
    "importNoLiveHealth": "No live database connection — health checks and schema-drift detection are unavailable for this source.",
    "importNoRowCounts": "Schema files carry no row counts — the tables list shows — instead of made-up numbers.",
    "mysqlApproxRows": "MySQL row counts are storage-engine estimates (they can drift up to ±40%) — shown with ≈.",
    "mysqlFkEnum": "MySQL FK/enum metadata is weaker: MyISAM tables declare no foreign keys, enums are per-column enum(…) types, and CHECK constraints need MySQL 8.0.16+ / MariaDB 10.2+.",
    "rowsApproximate": "Storage-engine estimate — can drift up to ±40% on InnoDB.",
    "rowsNoEstimate": "The engine reported no estimate for this table.",
    "rowsRunAnalyze": "No estimate yet — run ANALYZE on the database for row counts.",
    "rowsUnavailable": "Schema files have no live database — row counts are unknown until you connect one.",
    "sqliteCheckEnums": "SQLite has no native enum type — enums are synthesized from CHECK (col IN (…)) constraints.",
    "sqliteNoComments": "SQLite has no column comments — use the schema remap editor to add labels."
  },
  "design": {
    "adopt": {
      "action": "Add to my app",
      "done": "{created} pages created, {updated} updated, {unchanged} already current.",
      "everything": "This connection already shows every table, so nothing had to be included.",
      "forbidden": "Your role can change the schema but not generate pages. Ask an admin with connection management to add these tables to the app.",
      "grants": "No role is given access automatically — grant it in Settings → Roles.",
      "offer": "A new table does nothing until it has a page. Add {tables} to your app?",
      "skippedEdited": "Left untouched because you edited them: {pages}."
    },
    "apply": "Apply",
    "brokenEnumValues": "Every allowed value on {columns} needs to be filled in and different from the others.",
    "ceiling": {
      "authorise": "Authorise this rewrite",
      "body": "{table} holds over {rows} rows — past the size Adminium rewrites on its own. Only a Super Admin can authorise this, and the table will be locked for as long as the rewrite takes.",
      "hint": "Type the table name exactly as it appears above.",
      "notYours": "{table} holds over {rows} rows. Only a Super Admin can authorise a rewrite this large — ask one, or run the change during a maintenance window with your own tooling.",
      "prompt": "Type {table} again to authorise the rewrite"
    },
    "column": {
      "default": "Starts as",
      "defaultValue": "Value",
      "help": "What do these settings mean?",
      "length": "Length",
      "link": "Links to",
      "linkHelp": "Connect this to a row in another table.",
      "linkTypeNote": "The type is matched to the linked table’s key.",
      "name": "Name",
      "namePlaceholder": "client_id",
      "noLink": "Nothing",
      "onDelete": "If the linked row is deleted",
      "precision": "Precision",
      "primaryKey": "Primary key",
      "remove": "Remove {name}",
      "required": "Required",
      "type": "Type",
      "unique": "Unique"
    },
    "confirm": {
      "body": "This change discards data or removes an object. Adminium cannot undo it.",
      "cancel": "Cancel",
      "close": "Close",
      "confirm": "Apply changes",
      "prompt": "Type {word} to confirm",
      "title": "Apply a destructive change"
    },
    "default": {
      "autoincrement": "Count up from the last row",
      "false": "No",
      "literal": "A value",
      "none": "Nothing",
      "now": "The current date and time",
      "true": "Yes",
      "uuid": "A new unique id"
    },
    "designer": "Table designer",
    "discard": "Discard changes",
    "discardTable": "Discard this new table",
    "dropping": "Marked for deletion",
    "empty": {
      "body": "Create a table, or pick one to edit. Nothing reaches your database until you review the statements and apply them.",
      "title": "Design your schema"
    },
    "error": {
      "atColumn": "Column {n}, {field}",
      "atTable": "Table {field}",
      "empty": "A name is required.",
      "identifier": "Use lowercase letters, numbers and underscores, starting with a letter.",
      "tooLong": "Too long — {dialect} allows {max} characters.",
      "unsafeDefault": "This default expression cannot be used: it holds a semicolon, a comment, a backslash, a dollar sign, or a quote or parenthesis left open. Change it, then try again.",
      "unsafeType": "This column type cannot be used: it holds more than a type, such as a semicolon, a comment, a constraint, or a quote or parenthesis left open. Change it, then try again.",
      "unsafeCheck": "This check cannot be used: it holds a semicolon, a comment, a backslash, a dollar sign, or a quote or parenthesis left open. Change it, then try again."
    },
    "existing": "Existing tables",
    "hazard": {
      "irreversible": "Cannot be undone",
      "locking": "Holds a lock",
      "lossy": "Discards data",
      "refused": "Refused",
      "rewrite": "Rewrites the table",
      "safe": "Safe"
    },
    "help": {
      "close": "Close",
      "default": {
        "example": "A \"created at\" field that starts as the current date and time never has to be typed, and cannot be wrong.",
        "term": "Starts as",
        "what": "What the field holds when nobody fills it in. The database puts the value there itself, so it is also what fills the field for rows created outside Adminium."
      },
      "keyGeneration": {
        "example": "Only PostgreSQL can generate a unique id and hand it straight back, so on the other engines the key counts up.",
        "term": "How the key is filled",
        "what": "Where each row’s id comes from. Counting up from the last row gives 1, 2, 3 and is what most tables want; a unique id is a long random one, which is harder to guess and harder to read out loud."
      },
      "link": {
        "example": "A reservation links to a client. Adminium then shows the client on the reservation, and the reservations on the client.",
        "term": "Link to another table",
        "what": "Connects this row to a row in another table, and asks the database to keep the connection honest — you cannot point at something that is not there."
      },
      "primaryKey": {
        "example": "Without a primary key, Adminium can list the rows but cannot edit or delete an individual one.",
        "term": "Primary key",
        "what": "The field that identifies each row — the one Adminium uses to tell one row from another. Every table should have exactly one, and it is almost always the \"id\" field created for you."
      },
      "required": {
        "example": "An order needs a customer, so that field is required. A delivery note is optional, so it is not.",
        "term": "Required",
        "what": "The field must be filled in. A row cannot be saved while it is empty."
      },
      "subtitle": "Plain-language descriptions of each setting, and what it changes for the people using your app.",
      "title": "What these fields mean",
      "type": {
        "example": "A phone number is usually text, not a number — numbers drop leading zeros.",
        "term": "Type",
        "what": "What kind of information the field holds — words, whole numbers, money, a date, a yes/no answer. Picking the right one is what lets Adminium show a date picker instead of a text box, and add up a column of money."
      },
      "unique": {
        "example": "Two customers should not share an email address — mark it unique and they cannot.",
        "term": "Unique",
        "what": "No two rows may hold the same value. The database refuses the second one."
      },
      "values": {
        "example": "A status of new, in progress or done. Nobody can type \"in-progres\" and create a fourth status by accident.",
        "term": "Allowed values",
        "what": "The complete list of answers this field accepts. The database refuses anything else, and Adminium shows the list as buttons or a menu instead of a text box."
      }
    },
    "keepTable": "Keep {table}",
    "newTable": "New table",
    "onDelete": {
      "cascade": "Delete this row too",
      "restrict": "Prevent the deletion",
      "setNull": "Leave this field empty"
    },
    "plan": "Review changes",
    "result": {
      "applied": "Applied. Adminium re-read your schema.",
      "failed": "Nothing was applied — your database is unchanged. {error}",
      "partial": "Partly applied: {done} of {total} steps ran. Applying the same changes again completes them.",
      "repaired": "The rename was carried into {pages, plural, one {# page} other {# pages}}, {grants, plural, one {# role grant} other {# role grants}} and {overrides, plural, one {# schema override} other {# schema overrides}}."
    },
    "review": {
      "noChanges": "No schema changes yet.",
      "pending": "Review your changes to see the exact statements Adminium will run.",
      "steps": "Planned steps",
      "superAdmin": "Super Admin",
      "unfinished": "A previous apply on this connection never reported an outcome. Its schema may be part-way between two shapes — check the change history before applying more."
    },
    "reviewPane": "Review",
    "table": {
      "addColumn": "Add column",
      "columns": "Columns",
      "drop": "Drop this table",
      "dropHelp": "The table and every row in it are destroyed. You will see exactly what breaks before anything runs.",
      "keyCounted": "Count up from the last row",
      "keyGeneration": "How the key is filled",
      "keyGenerationHelp": "Adminium reads the new row back by this key after every insert.",
      "keyGenerationOne": "On {dialect} a key must be a counted integer: a database-generated id cannot be read back after an insert.",
      "keyUnique": "A new unique id",
      "name": "Table name",
      "nameHelp": "Lowercase letters, numbers and underscores.",
      "namePlaceholder": "reservations",
      "noKey": "This table has no primary key, so Adminium will treat it as read-only — rows can be listed but not edited.",
      "renameHelp": "Changing this renames the table in your database."
    },
    "unnamed": "Name every table and column to review the changes.",
    "unrepresentableDefaults": "These columns keep a database-generated default Adminium cannot edit here, and it is left as it is: {columns}",
    "valuelessEnum": "Give {columns} at least one allowed value to review the changes.",
    "values": {
      "add": "Add value",
      "addOnly": "This list is a type in your database, and Postgres cannot remove or rename a value once it exists. You can add more.",
      "down": "Move {value} down",
      "empty": "A choice column needs at least one value before this change can be reviewed.",
      "label": "Allowed values",
      "placeholder": "in_progress",
      "remove": "Remove {value}",
      "up": "Move {value} up",
      "value": "Value {n}"
    }
  },
  "diagram": {
    "ceiling": "Showing the {shown} most connected tables. {omitted} more are hidden — search to bring one in.",
    "legend": {
      "declared": "Foreign key",
      "inferred": "Inferred",
      "virtual": "Added in Adminium"
    },
    "legendLabel": "Legend",
    "node": {
      "foreignKey": "Foreign key",
      "more": "+{count} more",
      "primaryKey": "Primary key"
    },
    "outline": {
      "intro": "{tables} tables and {relations} relations, as a list.",
      "more": " and {count} more",
      "referencedBy": "Referenced by: {list}",
      "references": "References: {list}"
    },
    "saveLayout": "Save layout",
    "search": "Find a table or column",
    "showDiagram": "Show diagram",
    "showList": "Show as list"
  },
  "documents": {
    "cancel": "Cancel",
    "connectionLabel": "Connection",
    "delete": "Delete",
    "delivery": {
      "email": "Email it to",
      "noEmail": "Nobody — keep it on the record",
      "noEmailSlot": "This kind of document has no address field, so it cannot be emailed.",
      "noSmtp": "This Adminium has no email server set up yet, so nothing can be sent. Set one up in Studio → Settings → Email.",
      "stored": "Kept on the record, always."
    },
    "disabled": "switched off",
    "edit": "Edit",
    "empty": "No mappings yet.",
    "grants": {
      "refused": "This mapping reads {tables}, which you may not read. Documents from it will fail for you.",
      "title": "You cannot read all of this"
    },
    "intro": "A mapping says which columns of which table make one kind of document, what draws it, and where it goes.",
    "name": "Name this mapping",
    "newFrom": "New mapping for:",
    "noProvider": "No installed add-on can draw documents yet. Install one from Add-ons, and the mappings you can make will appear here.",
    "pickTable": "Choose a table…",
    "prefix": "Number prefix",
    "render": {
      "failedRow": "It did not draw: {reason}",
      "intro": "Draw one now, from a row you choose. Nothing is sent anywhere — it is kept on the record like any other.",
      "noRows": "No rows to draw from yet.",
      "open": "Open it",
      "pending": "Drawing…",
      "pick": "Draw this one",
      "ready": "Drawn.",
      "saveFirst": "Save the mapping first. A document is drawn from a saved one, so you can see what it makes before anybody else does.",
      "search": "Search rows",
      "slow": "No document has appeared yet. It may still be waiting its turn, or this installation may not be running background jobs — nothing draws until it does.",
      "slowTitle": "Still nothing"
    },
    "save": "Save mapping",
    "slot": {
      "byDefault": "Filled by Adminium",
      "lineColumnOf": "{column} of each line",
      "lineColumns": "What fills each column of a line",
      "looksLikeLines": "looks like lines",
      "noChildren": "Nothing in your database points at this table, so there are no lines to draw. A document needs a child table with a foreign key back to this one.",
      "noLines": "No lines",
      "pii": "hidden data",
      "typed": "A value I type",
      "typedHint": "Entered here, not read from your data — every document from this mapping gets the same value.",
      "typedValue": "Value for {slot}",
      "unmapped": "Not filled"
    },
    "step": {
      "delivery": "Where it goes",
      "kind": "Kind",
      "mapping": "What fills each field",
      "mappingHelp": "Each field reads a column, or takes a value you type here.",
      "render": "Try it on a row",
      "table": "Connection and table",
      "trigger": "What draws it"
    },
    "tableLabel": "Table",
    "title": "Document mappings",
    "trigger": {
      "created": "When a row is added",
      "manual": "Only when somebody asks",
      "manualShort": "on request",
      "note": "Rows added by an import or written straight into the database do not draw anything — only writes through Adminium do.",
      "noteTitle": "What counts as a change",
      "updated": "When a row changes",
      "whenColumn": "Only when this column changes",
      "anyColumn": "Any column",
      "whenValue": "…and becomes this value",
      "whenValuePlaceholder": "Any value",
      "whenHelp": "Leave it on “Any column” and every edit of the row draws the document again — and emails it again, if it is emailed. Choose a column and a value, such as status and paid, to draw it once."
    },
    "unbound": "Still to fill: {slots}",
    "deleteConfirm": {
      "title": "Delete this mapping?",
      "body": "The rule that fires it goes too, and documents already drawn from it lose their link back. This cannot be undone.",
      "prompt": "Type {name} to confirm",
      "confirm": "Delete mapping"
    },
    "deleteFailed": "The mapping was not deleted",
    "loadFailed": "The mappings could not be loaded"
  },
  "enrich": {
    "byo": {
      "cardDescription": "Copy a self-contained prompt into Claude Code, ChatGPT, anything — then paste the JSON back. No key needed, nothing leaves this machine automatically.",
      "cardTitle": "Copy a prompt to my own AI tool",
      "cardTitleRecommended": "Copy a prompt to my own AI tool — recommended",
      "chunkTab": "Prompt {index}",
      "chunkTabs": "Prompt chunks",
      "chunkValid": "Chunk {index} validated",
      "continueReview": "Continue to review",
      "copyErrors": "Copy errors for your AI tool",
      "copyErrorsDone": "Errors copied",
      "copyErrorsHint": "Paste this back into your AI tool to get a corrected response.",
      "copyPrompt": "Copy prompt",
      "copyPromptDone": "Prompt copied",
      "download": "Download .md",
      "droppedItems": "{count} suggestions were dropped during validation — review shows the rest.",
      "errorsTitle": "Validation found {count} issues",
      "guidance": "Run this in any AI tool — Claude Code, ChatGPT, anything. Paste the JSON it returns below.",
      "mergedBody": "Suggestions are ready to review against the heuristic baseline.",
      "mergedTitle": "All {count} chunks validated and merged",
      "mergedTitleSingle": "Response validated",
      "pasteLabel": "Paste the JSON response",
      "pastePlaceholder": "Paste the JSON response here…",
      "pendingBody": "Paste the JSON response above and validate it to continue to review.",
      "pendingBodyChunked": "Each chunk must validate before the suggestions merge. Paste and validate every prompt above.",
      "pendingTitle": "Validate every prompt to continue",
      "promptLabel": "Enrichment prompt",
      "promptLabelN": "Enrichment prompt {index} of {total}",
      "requestFailed": "Could not reach the server to validate — retry.",
      "tokenChip": "≈ {tokens} tokens",
      "valid": "Response validated",
      "validate": "Validate",
      "wholeDocument": "whole document"
    },
    "copied": "Copied",
    "createFailed": "Could not build the enrichment prompt — retry.",
    "createFailedTitle": "Could not start",
    "direct": {
      "back": "Back to options",
      "building": "Building prompt…",
      "cancel": "Cancel",
      "continueReview": "Continue to review",
      "done": "Enrichment complete — review the suggestions.",
      "errorTitle": "Enrichment failed",
      "failed": "The provider run failed. Check your AI settings and retry.",
      "jobFailed": "The enrichment run did not finish.",
      "logLabel": "Enrichment log",
      "retry": "Retry",
      "startFailed": "Could not start the run — retry.",
      "subtitle": "Sending your schema to",
      "title": "Enriching with AI"
    },
    "fileBody": "Schema-file sources have no snapshot to enrich yet. Connect a live database to use AI enrichment, or continue — the heuristic baseline still generates a complete app.",
    "fileTitle": "AI enrichment needs a live database",
    "noTablesBody": "This database has no tables yet, so there is nothing for AI to label or group. Continue — once tables exist, you can run AI enrichment any time from Settings → AI.",
    "noTablesTitle": "No tables to enrich",
    "generatePrompt": "Generate prompt",
    "intentLabel": "How would you like to enrich?",
    "localeLocked": "(required)",
    "localesLegend": "Translate labels into",
    "noSections": "Select at least one decision group to enrich.",
    "provider": {
      "configError": "Could not load the provider settings — set one up in Settings → AI, then come back to this step.",
      "description": "Run enrichment now against your configured provider. You review every suggestion as a diff.",
      "networkDisabled": "This Adminium has no outbound internet access, so it cannot reach a provider API. Use the copy-paste round-trip instead — same prompt, same review.",
      "readyBody": "Pick “Use my AI provider” above to run enrichment on this connection now.",
      "readyTitle": "AI provider configured",
      "setUpHere": "Set up a provider here",
      "setUpHide": "Hide provider setup",
      "settingsHint": "Want to run it directly?",
      "settingsLink": "Configure a provider in Settings → AI",
      "title": "Use my AI provider",
      "unconfigured": "No AI provider is configured yet — set one up below, or copy a prompt to your own AI tool."
    },
    "providerFallback": "your AI provider",
    "samplingHint": "Includes up to 20 real values per non-PII column in the prompt.",
    "samplingPreviewBody": "Up to 20 most-common values per non-PII column, plus min/max for numeric and date columns. PII-flagged columns are never sampled. Everything else stays aggregate-only. Review the exact prompt before copying (BYO) — nothing is sent without your action.",
    "samplingPreviewTitle": "What leaves this machine",
    "samplingTitle": "Include sample values",
    "section": {
      "enums": "Enum semantics",
      "groups": "Navigation groups",
      "icons": "Icons",
      "keys": "Key columns",
      "labels": "Labels & descriptions",
      "microcopy": "Micro-copy",
      "pii": "PII & masking",
      "relations": "Relations",
      "templates": "Page templates",
      "widgets": "Dashboard widgets"
    },
    "sectionsLegend": "What should the AI decide?",
    "skip": {
      "confirmBody": "The generated app will use the heuristic labels, groups and dashboards. Continue to generate — you can run AI enrichment any time from Settings → AI.",
      "confirmTitle": "Continuing with heuristics",
      "description": "Generate from the heuristic baseline. You can enrich later from Settings → AI — skipping is never penalized.",
      "title": "Skip — use heuristics only"
    },
    "startOver": "Start over",
    "startProvider": "Start enrichment",
    "subtitle": "Optionally refine the generated labels, groups, enums and dashboards with an LLM. The heuristic baseline works without it — this only adds suggestions you review before anything applies.",
    "title": "Enrich with AI"
  },
  "generate": {
    "errorTitle": "Generation failed",
    "failed": "Generation failed — retry, or re-run introspection first.",
    "fileBody": "Your schema parsed cleanly and the preview above is real. Generating a running app straight from a schema file (with placeholder rows) is not available yet — connect a live database to generate today.",
    "fileTitle": "Schema file parsed — generation needs a live database",
    "log": {
      "classifying": "Classifying schema…",
      "composing": "Composing templates…",
      "done": "{pages} pages generated across {groups} nav groups",
      "writing": "Writing pages…"
    },
    "logLabel": "Generation log",
    "openApp": "Open your app",
    "run": "Generate dashboard",
    "subtitle": "One page per included table plus dashboards per domain — intent:",
    "successBody": "{pages} pages across {groups} navigation groups — generated from your schema, editable in Studio.",
    "successTitle": "Your dashboard is ready",
    "title": "Generate your app",
    "blankBody": "Nothing was generated, exactly as you asked. Build your first page from this connection whenever you are ready.",
    "blankTitle": "Your connection is ready",
    "createPage": "Create a page"
  },
  "hostedApps": {
    "browse": {
      "title": "Apps you can install",
      "subtitle": "Ready-made apps that came with this build. Installing one creates the tables it needs and serves its screens — nothing happens until you confirm the plan.",
      "search": "Search apps…",
      "clear": "Clear the search",
      "all": "All",
      "by": "by {publisher}",
      "install": "Install",
      "installed": "Installed",
      "missing": "Missing",
      "noMatch": "No apps match that search",
      "noMatchBody": "Try a different term, or another category.",
      "emptyTitle": "No apps are available to install",
      "emptyBody": "Apps shipped with this build appear here. Point ADMINIUM_BUNDLED_APPS at a directory of app bundles, or upload one yourself.",
      "unreadable": "This package’s manifest could not be read. It cannot be installed — discard it below.",
      "subtitleOnline": "Apps that came with this build, plus those in the online catalogue. Installing one downloads it if needed and creates the tables it needs — nothing happens until you confirm the plan.",
      "neverChecked": "The online catalogue is on but has not been checked yet. Check for newer to list its apps.",
      "refresh": "Check for newer",
      "toggle": "Browse the online app catalogue",
      "emptyOnlineBody": "The online catalogue is on, but nothing is listed yet. Check for newer to fetch it.",
      "fromCatalog": "Online",
      "needsNewer": "Needs Adminium {version} or later",
      "comingSoon": "Coming soon",
      "notYet": "Not available yet",
      "updated": "Updated {date}",
      "needsAddOns": "Needs {names}",
      "fetching": "Asking adminium.dev what is available. This takes a moment.",
      "offLine": "The list of adminium.dev is off on this server. Showing it asks adminium.dev for the list, which tells it this server’s address, the time and its Adminium version. Installing an app names that app.",
      "showAvailable": "Show what is available"
    },
    "domains": {
      "add": "Attach a domain",
      "docsLink": "How to set up a domain",
      "hostLabel": "Host",
      "instanceLabel": "Instance",
      "instanceOwn": "The app's own",
      "issuesTitle": "The domain map was refused",
      "none": "No domains are attached.",
      "remove": "Remove",
      "save": "Save domains",
      "savedBody": "Mappings take effect within a few seconds. A host only answers once its DNS and your proxy actually reach this instance.",
      "savedTitle": "Saved",
      "stepDns": "Point the host at this server in your DNS — the same record type and target as the address you use for this dashboard.",
      "stepProxy": "Give the host its own site block on your reverse proxy, passing the Host header through unchanged — then reload the proxy. Editing its config file does not change a process that is already running.",
      "stepSignIn": "Staff surfaces ask you to sign in again: session cookies belong to one host, so a mapped host sends you to its own login page first.",
      "subtitle": "Point a domain’s DNS at your proxy, pass the Host header through to Adminium, and attach it here — that host then serves the surface instead of this dashboard. Certificates stay on your proxy.",
      "surfaceLabel": "Surface",
      "title": "Domains",
      "pages": "Forms and pages",
      "homeLabel": "Home page",
      "homeNone": "No live form or page yet",
      "homeOff": "This page isn’t live any more: visitors to {host} find nothing there.",
      "homeMissing": "Publish a form or a page first: this host needs a live one as its home page.",
      "invalidHome": "The home page of {host} must be a live form’s or page’s address under /x/."
    },
    "emptyBody": "Point ADMINIUM_SURFACES_DIR at a directory of built surfaces — one folder per app and side, each with its index.html — and restart. They are then served under /apps/ and appear here.",
    "emptyTitle": "No app surfaces are being served",
    "error": "Something went wrong",
    "install": {
      "steps": {
        "bundle": "Bundle",
        "database": "Database",
        "plan": "Schema plan",
        "done": "Done"
      },
      "progress": "Install progress",
      "failed": "Install failed",
      "bundle": {
        "title": "Upload the app bundle",
        "file": "Bundle file (.tgz)",
        "fileHint": "Nothing is created until you confirm on the schema-plan step.",
        "fileOnly": "The app’s file (.tgz)."
      },
      "database": {
        "title": "Install into which database?",
        "hint": "Pick a writable connection. This is where the tables will be created, and it is what the app reads afterwards.",
        "tables": "Tables: {count}",
        "readOnly": "Read-only",
        "writable": "Writable",
        "noWritable": "No writable connection",
        "allReadOnly": "Every connection here uses a read-only role, so no app can create its tables. Connect one that can run DDL first.",
        "version": "Installing {app} {version}.",
        "ownCopy": "Each database can have its own copy of {app}.",
        "noneTitle": "No database yet",
        "none": "Connect a database first. An app goes into a database this server already has.",
        "installed": "Installed · {version}",
        "notTouched": "This copy gets its own settings, roles and email templates. {app} on {databases} is not touched."
      },
      "plan": {
        "title": "Review the schema plan",
        "hint": "Exactly what will be created in your database. Nothing has been written yet.",
        "refused": "This app cannot be installed here",
        "create": "Create",
        "reuse": "Reuse existing",
        "toggleDdl": "Show the DDL preview",
        "ddl": "DDL preview",
        "ddlNote": "Illustrative. The server emits the exact statement for your engine, including foreign keys.",
        "summary": "{created} created · {reused} reused",
        "ruleWarnings": "Some of this app’s rules would show what a table of yours keeps hidden, and are left out",
        "pageWarnings": "Some of this app’s pages will arrive without a table",
        "oneVersion": "{database} has {app} {version}, and every copy of an app runs one version. Update the copies first, then install this one here."
      },
      "done": {
        "body": "{key} is being served now. Choose where its staff side appears below.",
        "titleApp": "{app} is installed",
        "tablesCreated": "Tables created in {connection}",
        "tablesKept": "Tables used as they were",
        "pages": "Pages generated",
        "sampleNotAdded": "not added",
        "sampleAdding": "adding…",
        "sampleAdded": "added",
        "sampleLater": "You can add it later from the app’s page.",
        "titleOn": "{app} {version} is installed on {database}",
        "rulesOff": "Rules that send data out",
        "rulesOffValue": "{count}, switched off",
        "toDo": "{count, plural, one {# thing to do} other {# things to do}}",
        "openPage": "Open the app’s page"
      },
      "cancel": "Cancel",
      "back": "Back",
      "upload": "Upload",
      "continue": "Continue",
      "confirm": "Install",
      "finish": "Manage apps",
      "staged": "Files unpacked: {files}",
      "footerStep": "Step {n} of {total}",
      "chosen": {
        "title": "Install {app}",
        "hint": "This app came with your build and is already on disk. Nothing is created until you confirm the schema plan."
      },
      "downloaded": {
        "hint": "Downloaded from the online app catalogue and checked against its published fingerprint. Nothing is created until you confirm the schema plan."
      },
      "uploaded": {
        "hint": "Read from the manifest.json inside the bundle you uploaded. Nothing is created until you confirm the schema plan.",
        "replace": "Upload a different bundle"
      },
      "check": {
        "title": "Check the tables",
        "hint": "{app} will create these in {connection}. Nothing changes until you press Install.",
        "hintUse": "{app} will use these in {connection} and create none. Nothing changes until you press Install.",
        "hintSome": "{app} will create some of these in {connection} and use the others. Nothing changes until you press Install.",
        "summaryNew": "{count} new",
        "summaryEarlier": "{count} from your earlier install",
        "summaryShared": "{count} shared with another app",
        "summaryTaken": "{count, plural, one {# name taken} other {# names taken}}",
        "altPrefixInUse": "Checked with the prefix {prefix}.",
        "usualPrefix": "Use the usual prefix",
        "badgeNew": "New",
        "badgeEarlier": "Yours from an earlier install",
        "badgeShared": "Shared with {app}",
        "badgeTaken": "Name taken",
        "columns": "{count, plural, one {# column} other {# columns}}",
        "keep": "Use it and keep its data",
        "sharedNote": "{app} uses this table too. Both apps keep reading and writing the same rows.",
        "earlierNote": "Adminium made this table on an earlier install of {app}.",
        "createPreview": "Create preview",
        "addsColumns": "{count, plural, one {Adds # column:} other {Adds # columns:}}",
        "widens": "Makes {column} wider, from {from} to {to}.",
        "setIdentity": "{column} numbers new rows by itself.",
        "enumValues": "{column} also accepts {values}.",
        "addUnique": "{column} may no longer hold the same value twice.",
        "addUniqueWith": "{column} may no longer hold the same value twice for one {with}.",
        "addLink": "{column} is linked to {to}: it may only name a row that is there.",
        "noLoss": "No column is removed and no data is lost.",
        "reuseNote": "The app reads and writes the rows already there.",
        "renameTitle": "Rename the existing table out of the way",
        "renameNote": "A fresh {table} is created for the app.",
        "renameField": "New name for the existing table",
        "renameFieldNote": "Adminium repairs its own pages and rules that pointed at the old name.",
        "prefixTitle": "Use a different prefix for this app",
        "prefixNote": "Applies to all of the app’s tables at once.",
        "prefixField": "Prefix",
        "prefixFieldNote": "{count, plural, one {The table will be checked again.} other {All # tables will be checked again.}}",
        "takenIntro": "{table} already exists and was made by hand. Pick what to do with it.",
        "takenIntroShort": "What to do with {table}",
        "pickFirst": "Pick what to do with {table} before you install.",
        "checkFirst": "Check the tables again before you install.",
        "nothingYet": "Nothing changes until you press Install.",
        "again": "Check again",
        "adoptedNote": "An earlier install of {app} used this table as it found it.",
        "share": {
          "useMenu": "Use {app}’s menu",
          "useTables": "Use {app}’s tables",
          "useMenuNote": "Both apps read and write the same dishes.",
          "useTablesNote": "Both apps read and write the same rows.",
          "addsColumns": "{count, plural, one {Adds # column to {app}’s tables:} other {Adds # columns to {app}’s tables:}}",
          "nothingChanges": "Nothing {app} reads changes.",
          "separateMenu": "Keep a separate menu",
          "separateTables": "Keep separate tables",
          "separateNote": "{app} makes its own {count, plural, one {table} other {# tables}}.",
          "introMenu": "{app} already keeps a menu here. {self} can use it, or keep a menu of its own.",
          "introTables": "{app} already keeps these tables here. {self} can use them, or keep its own.",
          "labelMenu": "Which menu {app} uses",
          "labelTables": "Which tables {app} uses",
          "recommended": "Recommended"
        },
        "summaryUsed": "{count, plural, one {# used as it is} other {# used as they are}}",
        "badgeUsed": "Used as it is"
      },
      "running": {
        "title": "Installing {app}",
        "hint": "Writing to {connection}.",
        "tables": "Tables",
        "pages": "Pages"
      },
      "stopped": {
        "failed": "failed",
        "notStarted": "not started",
        "atTables": "Creating the tables failed, so nothing after that ran.",
        "atIntrospect": "The tables were made. Reading them back failed, so nothing after that ran.",
        "atPages": "The tables were made. Creating the pages failed, so nothing after that ran.",
        "atFinish": "The tables and pages were made. Finishing the install failed.",
        "title": "The install stopped part way",
        "created": "{count} created",
        "made": "made",
        "said": "What the database said",
        "saidAbout": "What the database said about {table}",
        "resume": "Nothing was removed. Trying again finishes from where it stopped.",
        "retry": "Try again",
        "back": "Back to Schema plan"
      },
      "madeHere": "Made on this install. It does not come from adminium.dev, and nobody else has checked it. Install it only if you trust where it came from.",
      "quick": {
        "title": "Install {app}",
        "into": "It is installed into your database “{database}”. Nothing is added until you press Install.",
        "manyDatabases": "This server has more than one database, and the app goes into one of them. More choices opens the steps, where you choose.",
        "noDatabase": "This server has no database connected yet. More choices opens the steps, where one is chosen.",
        "reading": "Reading what it would add…",
        "more": "More choices",
        "tables": "{count, plural, one {It adds # new table to {database}. Show it} other {It adds # new tables to {database}. Show them}}",
        "getting": "Getting {addOn}, which {app} needs…",
        "brings": "Install first downloads {addOn}, which {app} needs, from adminium.dev.",
        "readFirst": "{addOn} is on this server now. Read what it adds, above, then press Install."
      },
      "privacyGrants": {
        "title": "A role can erase people",
        "body": "{roles} can find, download and erase everything this server keeps about a person, on the privacy page."
      },
      "footerStepVersion": "Step {n} of {total} · {app} {version}",
      "refundGrants": {
        "title": "Who may refund online payments",
        "body": "These roles may give back money customers paid online for this app’s records. Untick a role that should not."
      }
    },
    "installed": {
      "title": "Installed apps",
      "install": "Install an app",
      "emptyTitle": "No apps installed yet",
      "emptyBody": "Upload a built surface bundle to install one. Apps installed here are served immediately — no restart, unlike a directory you point at.",
      "emptyHere": "No app is installed on this workspace’s databases",
      "uninstall": "Uninstall",
      "stagedTitle": "Uploaded but not installed",
      "stagedHint": "Discard one you decided against, or upload the same key again to replace it.",
      "discard": "Discard",
      "installedAt": "installed {when}",
      "updatesAvailable": "{count, plural, one {# update available} other {# updates available}}",
      "updateTo": "Update to v{version}",
      "needsNewer": "v{version} needs Adminium {minimum} or later",
      "cannotUpdate": "v{version} cannot update this version in place. Uninstall it first, then install v{version}.",
      "missing": "Missing",
      "missingBody": "Its files are not on this server, so it is not served. Install the same version again, or uninstall it.",
      "update": "Update",
      "discardFailed": "The upload was not discarded",
      "renamed": "Tables renamed to {prefix}…",
      "oldNames": "This install uses the old table names.",
      "oldNamesWhy": "They were made before prefixes.",
      "renameTo": "Rename to {prefix}…",
      "madeHere": "Made on this install",
      "fromFolder": "From the folder {folder}",
      "folderGone": "Folder gone",
      "folderGoneBody": "apps/{key}/ is no longer in this project. The app stays installed, with its tables and pages, until you uninstall it.",
      "notApplied": "Not applied",
      "notAppliedBody": "The latest change in apps/{key}/ was not applied, and the app runs as it was. {message}",
      "removalsTitle": "apps/{key}/ no longer declares these, and they hold data. Nothing was removed.",
      "removalTable": "The table {table}, with {rows, plural, one {# row} other {# rows}}",
      "removalColumn": "The column {column}: {rows, plural, one {# row holds} other {# rows hold}} a value",
      "removalNarrow": "{column} holds less than it did: {rows, plural, one {# row does} other {# rows do}} not fit, and stay as they are",
      "removalKeep": "Keep the data",
      "removalRemove": "Remove them",
      "removalConfirm": "Yes, remove them and their data",
      "removalCancel": "Cancel"
    },
    "instances": {
      "add": "Add an instance",
      "appLabel": "App",
      "body": "Serve the same app over more than one database. Each instance is reachable at /apps/<app>/<segment>/<side>/ and reads only the connection you give it.",
      "empty": "No extra instances.",
      "failed": "Instances were not saved",
      "readsLabel": "Reads",
      "remove": "Remove",
      "save": "Save instances",
      "slugLabel": "URL segment",
      "title": "Instances"
    },
    "job": {
      "refreshTitle": "Checking the online app catalogue",
      "downloadTitle": "Downloading {app}",
      "body": "Fetching and verifying. Nothing is installed or changed until you say so.",
      "failed": "The job did not finish. Nothing was installed or changed."
    },
    "names": {
      "label": "Name for {app}",
      "save": "Save name",
      "subtitle": "What each app is called — in its own screens and in this dashboard’s sidebar. Leave it empty to use the name the app was built with.",
      "title": "App names"
    },
    "subtitle": "The app surfaces this instance serves — where each one appears, and the domains pointed at them.",
    "surfaces": {
      "boundKey": "Serves key",
      "connectionLabel": "Reads",
      "connectionUnset": "Whichever is serving",
      "customer": "Customer",
      "mintLink": "Mint one under Public API",
      "noKey": "No key bound — this surface cannot read data until one is minted for it.",
      "noNav": "Internal placement unavailable — rebuild this surface with the current toolkit so it emits surface.json.",
      "placementExternal": "External (own URL only)",
      "placementInternal": "In the sidebar (blended)",
      "placementLabel": "Placement",
      "staff": "Staff",
      "subtitle": "A staff surface can blend into this dashboard’s sidebar or stand on its own; a customer surface is public and reads through its bound key.",
      "title": "Surfaces"
    },
    "title": "Hosted apps",
    "update": {
      "title": "Update {app} to v{version}",
      "subtitle": "This version needs tables the installed one did not have.",
      "body": "They are created in the database this app already uses. Tables that are already there are not changed.",
      "cancel": "Cancel",
      "confirm": "Update",
      "close": "Close",
      "done": "{app} updated to v{version}",
      "missingColumns": "Missing: {tables}.",
      "accessSubtitle": "Check what this version lets the app’s customers do.",
      "checkSubtitle": "Check the tables this version uses.",
      "pickFirst": "Pick what to do with {table} before you update.",
      "checkFirst": "Check the tables again before you update.",
      "nothingYet": "Nothing changes until you press Update.",
      "rolesSubtitle": "Check what this version’s roles may do with add-ons’ tables.",
      "grantsSubtitle": "Check what this version’s roles are newly given.",
      "grantsAdded": {
        "title": "This version gives its roles more",
        "addOnSettings": "{roles} can change the settings of {addOn}, which every app it serves shares.",
        "refund": "{roles} can give back money customers paid online for this app’s records."
      },
      "stopped": {
        "pages": "The update to {to} stopped while writing pages. Nothing was lost; {from}’s pages are still here.",
        "other": "The update to {to} stopped part way. Nothing was lost, and finishing it carries on from where it stopped.",
        "seeds": "The update to {to} stopped while adding its starting rows. Nothing was lost, and finishing it adds the rest.",
        "instance": "The update to {to} stopped while applying the look and languages. Nothing was lost, and finishing it applies them."
      },
      "titleOn": "Update {app} on {database} to v{version}",
      "copyOf": "Copy {n} of {total} · {from} → {to}",
      "reviewSubtitle": "Check what this version brings.",
      "onlyThis": "Only {app} on {database} changes in this dialog. Its settings, roles and email templates there are kept.",
      "finish": "Finish the update",
      "instanceRestore": {
        "title": "The server’s look goes back",
        "body": "{count, plural, one {This version no longer carries the server’s look and languages. # value it set goes back to what it was: the look, the words and the system emails.} other {This version no longer carries the server’s look and languages. # values it set go back to what they were: the look, the words and the system emails.}}",
        "manager": "Only someone who may change the server’s settings can run this update.",
        "locked": "Only someone who may change the server’s settings can run this update: ask someone who has that permission."
      },
      "everyCopy": {
        "title": "Update the add-on on every database first",
        "body": "{addOns, plural, one {{names} runs} other {{names} run}} on another database too, and every copy runs one version. Update every copy on the Add-ons page, then update this app.",
        "link": "Open Add-ons"
      },
      "addOnsSubtitle": "Check the add-ons this version needs.",
      "widerSubtitle": "Check what this version shows visitors."
    },
    "veto": {
      "title": "This deployment cannot browse online",
      "body": "The setting is saved, but network features are off for this server and that wins. Installed apps keep working, and you can still upload one yourself."
    },
    "columns": {
      "title": "Update {app} to v{version}",
      "subtitle": "This version needs columns that tables in your database do not have yet.",
      "body": "Adminium can add them for you. You will see the exact statement before anything runs, nothing is removed, and the app is updated only once the columns exist.",
      "alsoCreates": "The update also creates these tables:",
      "noDdl": "Adminium cannot add these columns here",
      "failed": "The columns could not be added",
      "valuesFailed": "The columns were added, but their allowed values could not be recorded",
      "confirm": "Add the columns and update"
    },
    "rename": {
      "title": "Rename tables to {prefix}…",
      "subtitle": "{count, plural, one {# table in {connection}} other {# tables in {connection}}}",
      "close": "Close",
      "body": "This install was made before prefixes. Renaming gives every table the app’s prefix, so {app} can recognise its own tables.",
      "planFailed": "The rename could not be planned",
      "refused": "These tables cannot be renamed here",
      "failed": "The tables were not renamed",
      "repair": "Adminium also updates its own pages and rules that point at the old names.",
      "cancel": "Cancel",
      "confirm": "Rename tables"
    },
    "review": {
      "source": {
        "title": "Where it came from",
        "badge": "Your own app",
        "madeOn": "Made on {date} · Adminium {version}",
        "madeAt": "Made at {label} on {date} · Adminium {version}",
        "publisher": "Published by {publisher}",
        "warning": "It was saved on another Adminium server, not on adminium.dev. Install it only if you know who saved it."
      },
      "fingerprint": {
        "label": "Check against the fingerprint shown when it was saved",
        "labelRelease": "Check against the fingerprint published with the release",
        "check": "Check",
        "ok": "Matches. This is the file that was saved.",
        "okRelease": "Matches. This is the file that was published.",
        "bad": "Does not match. This is not the file that was saved.",
        "badRelease": "Does not match. This is not the file that was published.",
        "none": "Not checked",
        "hold": "The fingerprint does not match. Clear it, or paste the one shown when it was saved."
      },
      "existing": {
        "title": "{count, plural, one {# table already exists here with this name.} other {# tables already exist here with these names.}}",
        "use": "Use the existing tables",
        "useNote": "Uses them as they are, with their rows. Never renames them.",
        "used": "{count, plural, one {# used as it is · 0 changes to it} other {# used as they are · 0 changes to them}}",
        "cannot": "{table} can’t be used as it is.",
        "cannotHelp": "Rename the table here, or save the app again without it.",
        "whyRename": "Using the existing tables never renames one out of the way.",
        "whyRequired": "It requires columns the app never fills, so every row the app saves there would be refused.",
        "whyRequiredColumns": "It requires {columns}, which the app never fills, so every row the app saves there would be refused.",
        "whyNotOffered": "It isn’t offered for use as it is.",
        "whyChanges": "Using it would change these columns: {columns}. Using the existing tables changes none of them."
      },
      "change": "Change",
      "pages": {
        "title": "{count, plural, one {# page has a name already used here} other {# pages have names already used here}}",
        "untouched": "— the page here is as Adminium made it.",
        "changed": "— changed here.",
        "replace": "Replace it",
        "rename": "Rename the page here",
        "skip": "Skip it",
        "replaced": "Replaced by the app’s page.",
        "skipped": "Skipped. The page here stays.",
        "renamed": "The page here moves to {address}.",
        "renameField": "New address for the page here",
        "hold": "Choose what to do with {pages}."
      },
      "outside": {
        "title": "These rules would send data out",
        "bodyUpdate": "A new one arrives switched off and empty. One already here keeps its address.",
        "body": "They arrive switched off and empty. Someone who manages automations can turn them on.",
        "webhook": "sends to a web address · address left empty",
        "address": "emails a fixed address · address left empty",
        "outbound": "sends out by what it writes or links to · check it first",
        "off": "Off"
      },
      "instance": {
        "title": "The look and languages",
        "tick": "Also apply the look and languages",
        "locked": "Ask someone who manages settings to apply this part.",
        "what": "What’s in it",
        "languagesOn": "Languages switched on: {languages}",
        "languagesOff": "Languages switched off: {languages}",
        "wording": "{count, plural, one {# edited wording} other {# edited wordings}}",
        "emails": "System emails changed: {count}",
        "left": "Not taken here:",
        "caption": "Passwords, keys and email server settings are never in the file. You can undo this part from the app’s page.",
        "hideChanges": "Hide changes",
        "showChanges": "Show changes",
        "noLinks": "It has no links, so it is applied with this part.",
        "links": "Links in this email go to:",
        "carries": "A link to {host} carries {names}, filled in when the email is sent.",
        "subject": "Subject: {from} → {to}",
        "blocks": "Blocks: {added} added · {removed} removed · {changed} changed",
        "preheader": "Preview text changed",
        "footer": "Footer changed"
      },
      "screens": {
        "title": "Screens",
        "lead": "This app has its own screens.",
        "body": "They run with the rights of whoever opens them. Install it only if you trust who saved it."
      },
      "after": {
        "webhook": "The web address of the rule {item}",
        "address": "Who the rule {item} emails",
        "document": "The document the rule {item} makes",
        "delivery": "Where the document {item} is mailed",
        "paymentKey": "The keys of the payment service {item}",
        "bankAccount": "The bank account for {item}",
        "recipients": "{count, plural, one {Who receives the scheduled report {item}} other {Who receives the # scheduled reports}}",
        "sender": "{count, plural, one {The sender address of the email {item}} other {The sender address for # email templates}}",
        "systemGrant": "The {item} role’s console rights",
        "outbound": "What the rule {item} sends out",
        "title": "After you install",
        "note": "These stay on the app’s page until they are done.",
        "paymentsSwitch": "Payments: off. Switch it on in Payments when you want customers to pay in this app."
      },
      "title": "Check before you install",
      "intro": "{app} goes into {database}. Nothing changes until you press Install.",
      "docsLink": "What the review checks"
    },
    "refusal": {
      "back": "Back",
      "older": {
        "copy": "{database} already has {version}",
        "title": "An older file",
        "body": "{copies}. The file is the older {version}."
      },
      "lineage": {
        "title": "A different app with this key",
        "body": "This server already has a different {key}, on {database}. Save this one with another key."
      },
      "newer": {
        "title": "Needs a newer Adminium",
        "body": "This file needs Adminium {needed} or newer. This server runs {running}."
      },
      "savedHere": {
        "title": "Saved from this database",
        "body": "This file was saved from {database} on this server. Installing it there would run every automation twice. Pick another database, or try it on a test server."
      },
      "everywhere": {
        "title": "Installed on every database",
        "body": "{app} {version} is already installed on every database here."
      },
      "docsLink": "Why a file is refused"
    },
    "route": {
      "update": {
        "button": "Update every copy ({databases})",
        "rest": "Update the rest ({databases})",
        "also": "Also install on another database",
        "title": "Update {app} to {version}",
        "body": "This file is newer than every copy on this server. Every copy runs one version, so each one is updated, with its own review.",
        "updated": "Updated",
        "waiting": "Not updated yet",
        "done": "{app} is on {version} on every database."
      },
      "another": {
        "button": "Install on another database",
        "title": "Install {app} on another database",
        "body": "{app} {version} is installed on {databases}. Each database can have its own copy."
      }
    }
  },
  "hub": {
    "action": {
      "delete": "Delete",
      "pause": "Pause",
      "pausedHint": "This connection is paused — resume it to reach the database.",
      "regional": "Regional settings",
      "reintrospect": "Re-introspect",
      "reintrospectFile": "Schema-file sources have no live database — re-upload the file instead.",
      "remap": "Remap schema",
      "rename": "Rename",
      "resume": "Resume",
      "test": "Test",
      "saveAsApp": "Save as app",
      "changeOwnDatabase": "Change on your account"
    },
    "card": {
      "lastIntrospected": "Last introspected",
      "latency": "Latency",
      "latencyMs": "{latency, number} ms",
      "never": "Never",
      "pages": "Pages",
      "paused": "Adminium is not connecting to this database. Its pages load again when you resume it.",
      "pausedSince": "Paused {when} — Adminium is not connecting to this database. Its pages load again when you resume it.",
      "readOnly": "Read-only",
      "tables": "Tables",
      "timezone": "Timezone",
      "timezoneGuessed": "from this server",
      "timezoneNone": "not set — dates render in {zone}, this server’s zone"
    },
    "connectNew": "New connection",
    "delete": {
      "body": "This deletes “{name}” and its generated pages. Your database itself is never touched.",
      "cancel": "Cancel",
      "close": "Close",
      "confirm": "Delete connection",
      "failed": "Could not delete the connection. Try again.",
      "prompt": "Type {name} to confirm",
      "success": "Connection “{name}” deleted",
      "title": "Delete connection",
      "forbidden": "Your role does not include managing connections, so this one was not deleted.",
      "liveKeys": {
        "body": "Pages built on these keys would stop working. Revoke them on the Public API page first, then delete the connection.",
        "title": "Publishable keys still use this connection"
      }
    },
    "empty": {
      "body": "Connect a database and Adminium generates your admin panel from its schema.",
      "cta": "Connect a database",
      "title": "No data sources yet"
    },
    "hostedApps": "Hosted apps",
    "introspect": {
      "failed": "Introspection failed. Try again.",
      "masksProposed": "{count, plural, one {# column} other {# columns}} proposed for masking — review in the remap editor.",
      "noChanges": "Schema unchanged — no new snapshot.",
      "updated": "Schema re-introspected"
    },
    "pause": {
      "body": "Adminium stops opening any connection to “{name}”. Its {pages, plural, one {# page} other {# pages}}, scheduled reports and hosted apps stop loading data until you resume it.",
      "confirm": "Pause connection",
      "keeps": "Nothing is deleted — the connection, its schema and its {pages, plural, one {# page} other {# pages}} are all kept, and one click brings them back.",
      "pauseFailed": "Could not pause the connection. Try again.",
      "pausedToast": "Connection “{name}” paused",
      "resumeFailed": "Could not resume the connection. Try again.",
      "resumedToast": "Connection “{name}” resumed",
      "title": "Pause this connection?"
    },
    "regional": {
      "currency": "Currency",
      "currencyHelper": "Used to format money. Optional — leaving it unset affects formatting only.",
      "currencyPlaceholder": "ISO-4217 code",
      "failed": "Regional settings could not be saved",
      "guessedBody": "Adminium filled it in from the machine it runs on, not from anyone here. Save to confirm it, or pick the zone this business actually keeps.",
      "guessedTitle": "This zone came from the server",
      "intro": "These describe the business this database belongs to, not the person reading it. Apps served from Adminium read them from here.",
      "noMatch": "No matching zone",
      "noMatchCurrency": "No matching currency",
      "notSet": "Not set",
      "save": "Save",
      "saved": "Regional settings updated",
      "timezone": "Timezone",
      "timezoneHelper": "Dates and times render in this zone. Apps hosted by Adminium fall back to UTC without one, and say on screen that they are doing it.",
      "timezonePlaceholder": "Region/City",
      "title": "Regional settings"
    },
    "rename": {
      "failed": "The connection could not be renamed",
      "helper": "What this database is called throughout Adminium — the card, the sidebar group over its pages, and every picker that offers it. The database itself is not renamed.",
      "label": "Name",
      "save": "Rename",
      "saved": "Connection renamed",
      "title": "Rename connection"
    },
    "stats": {
      "connections": "Connections",
      "healthy": "Healthy",
      "pages": "Generated pages",
      "tables": "Tables included"
    },
    "status": {
      "connected": "Connected",
      "error": "Error",
      "paused": "Paused",
      "testing": "Testing…",
      "unconfigured": "Draft"
    },
    "subtitle": "{healthy, number} of {total, plural, one {# connection} other {# connections}} healthy",
    "subtitlePaused": "{healthy, number} of {total, plural, one {# connection} other {# connections}} healthy · {paused, number} paused",
    "test": {
      "failed": "Connection test failed",
      "ok": "Connection healthy · {latency, number} ms"
    },
    "title": "Data connections",
    "workspaces": {
      "title": "Workspaces",
      "subtitle": "Databases that serve one business share one menu. A database can be in several.",
      "new": {
        "title": "New workspace",
        "name": "Name",
        "nameHint": "Its tile shows the first letters of its name.",
        "databases": "Databases to put in it",
        "tables": "{engine} · {count, plural, one {# table} other {# tables}}",
        "first": "Everyone’s menu groups by workspace from now on. Databases in none show under Other databases.",
        "create": "Create workspace"
      },
      "error": {
        "nameRequired": "Give the workspace a name.",
        "nameLong": "Keep the name to 80 characters.",
        "nameTaken": "A workspace already has that name.",
        "noDatabase": "Tick at least one database.",
        "saveFailed": "The workspace could not be saved. Try again.",
        "deleteFailed": "The workspace could not be deleted. Try again."
      },
      "created": "Workspace “{name}” created",
      "deleted": "Workspace “{name}” deleted",
      "rename": {
        "title": "Rename workspace",
        "save": "Rename"
      },
      "delete": {
        "title": "Delete {name}?",
        "body": "Its databases stay. They leave this workspace.",
        "last": "It is the last workspace: everyone’s menu goes back to one list.",
        "confirm": "Delete"
      },
      "connection": {
        "title": "Workspaces for {name}",
        "newInline": "New workspace…",
        "note": "Its pages and apps show in each workspace you tick. Nobody’s access changes.",
        "saved": "Workspaces saved",
        "action": "Workspaces…"
      },
      "reorderFailed": "The order could not be saved. Try again.",
      "moved": "{name} moved to {position} of {total}.",
      "move": "Move {name}. Drag, or use the arrow keys.",
      "otherLock": "Always last. It can’t be renamed or deleted.",
      "sender": "Sender",
      "empty": {
        "title": "No workspaces yet",
        "body": "Until there is one, everyone’s menu lists every database’s pages together."
      },
      "youAreIn": "The workspace you are in",
      "tickNone": "Tick none to put it in Other databases.",
      "docsLink": "How workspaces work"
    }
  },
  "intent": {
    "analytics": {
      "description": "Dashboards, charts and read-only grids. No forms, no writes — every role capped at Viewer.",
      "title": "Read-only analytics"
    },
    "crud": {
      "description": "One editing page per table plus search and import/export — a minimal home, no dashboards.",
      "title": "CRUD tables"
    },
    "fullAdmin": {
      "description": "Dashboards, CRUD pages, search, imports and exports — everything your schema supports.",
      "title": "Full admin panel"
    },
    "subtitle": "The intent shapes which pages get generated. You can change it later — changing it proposes a regeneration, never a silent rewrite.",
    "support": {
      "description": "Queues, ticket and customer detail pages first. Deletes off by default. (Queue templates land in M7 — the v1 page set matches Full admin.)",
      "title": "Support console"
    },
    "title": "What do you need?",
    "trust": "We read your schema only — never your row data during setup.",
    "blank": {
      "description": "Generate nothing. Connect a database and build the pages you want, one at a time.",
      "title": "Blank canvas"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "The accepted suggestions below are read-only.",
        "title": "This run has been applied"
      },
      "apply": {
        "confirm": "Apply changes",
        "empty": "Nothing selected to apply.",
        "subtitle": "These changes are written in one transaction and can be undone.",
        "title": "Apply {n} suggestions"
      },
      "applyFailed": "Nothing was applied",
      "applyUnknown": "The server did not say why.",
      "bulk": {
        "acceptAll": "Accept all ≥ {pct}%",
        "clear": "Clear selection",
        "thresholdAria": "Accept-all confidence threshold",
        "thresholdLabel": "Confidence threshold"
      },
      "cat": {
        "copy": "micro-copy",
        "dashboard": "dashboard",
        "enum": "enum",
        "group": "navigation group",
        "key": "key columns",
        "label": "label",
        "pii": "PII",
        "relation": "relation",
        "template": "page template",
        "widget": "widget"
      },
      "empty": {
        "body": "This run produced no suggestions to review.",
        "title": "No suggestions"
      },
      "error": {
        "title": "Could not load this run"
      },
      "footer": {
        "apply": "Apply {n} accepted suggestions",
        "count": "{n} suggestions selected",
        "failed": "Apply failed"
      },
      "group": {
        "dashboards": "Dashboards & widgets",
        "enums": "Enum semantics",
        "icons": "Icons",
        "keys": "Key columns",
        "labels": "Labels & translations",
        "microcopy": "Micro-copy",
        "navigation": "Navigation & domains",
        "pii": "PII & masking",
        "relations": "Relations",
        "templates": "Page templates"
      },
      "header": {
        "agree": "{n} agree",
        "byo": "BYO",
        "conflict": "{n} conflict",
        "countsAria": "Suggestion counts",
        "model": "Model",
        "new": "{n} new",
        "pathByo": "Copy-paste",
        "pathDirect": "Direct API",
        "rejects": "{n} rejects",
        "snapshot": "Snapshot",
        "title": "Review AI suggestions"
      },
      "notReady": {
        "body": "A run must be validated before its suggestions can be reviewed. Generate or paste a response first.",
        "title": "This run has no suggestions to review yet"
      },
      "row": {
        "acceptAria": "Accept {noun} suggestion for {target}",
        "confidenceAria": "Confidence {pct}%",
        "hideTranslations": "Hide translations",
        "keptEdited": "kept — edited by you",
        "noAi": "No AI suggestion",
        "rejectsCallout": "The AI rejects a heuristic decision — confirm before accepting.",
        "showTranslations": "Show translations"
      },
      "section": {
        "acceptedCount": "{n} accepted",
        "selectAllAria": "Select all in {group}"
      },
      "status": {
        "agree": "Agrees",
        "conflict": "Conflict",
        "heuristicOnly": "Heuristic only",
        "locked": "Locked",
        "new": "New",
        "rejects": "Rejects heuristic"
      },
      "toast": {
        "applied": "Applied {n} suggestions",
        "appliedPartial": "Applied {n} suggestions (some skipped)",
        "applyFailed": "Could not apply suggestions",
        "undoFailed": "Could not undo this change"
      },
      "value": {
        "absent": "None",
        "dash": "—",
        "description": "Description",
        "display": "Display",
        "enumCategory": "Category",
        "enumWorkflow": "Workflow",
        "guidance": "Empty-state guidance",
        "headline": "Empty-state headline",
        "key": "Key",
        "label": "Label",
        "none": "No value",
        "notPii": "Not PII",
        "rank": "rank {n}",
        "span": "span {n}",
        "subtitle": "Page subtitle",
        "tableCount": "{n} tables",
        "widgetCount": "{n} widgets"
      }
    }
  },
  "meta": {
    "checking": "Checking where Adminium keeps its own tables…",
    "keep": {
      "description": "Where Adminium keeps its own tables now. Nothing is moved, and your database is not written to.",
      "title": "Keep it in the file on this machine"
    },
    "move": {
      "copying": "Moving Adminium’s tables…",
      "copyingBody": "Copying every adminium_ table into the new database. Your source data is not touched, and nothing is switched over until the copy is verified.",
      "failed": "Could not move Adminium’s tables — retry.",
      "restarting": "Restarting…",
      "restartingBody": "The copy is done. Adminium is restarting onto the new database — this page will continue by itself in a few seconds.",
      "timeout": "Adminium moved its tables but has not come back yet. Your data is safe in the new database — reload this page in a moment.",
      "title": "Moving Adminium’s tables"
    },
    "sameDb": {
      "description": "adminium_* tables are created beside your source tables. Simplest setup — needs a role with write and CREATE TABLE privileges.",
      "disabledFile": "A schema file has no live database — choose a separate database for Adminium’s own tables.",
      "disabledNoDdl": "This role cannot run DDL — Adminium migrations need CREATE TABLE. Choose a separate database for Adminium’s own tables.",
      "disabledReadOnly": "Your role is read-only — Adminium never writes to this database. Choose a separate database for Adminium’s own tables.",
      "title": "Same database"
    },
    "separate": {
      "description": "Adminium keeps its tables in a different database. Your source stays untouched — required for read-only sources.",
      "dsn": "Meta database connection string",
      "errorTitle": "Meta store not compatible",
      "helper": "Needs write + DDL privileges — Adminium runs its own migrations there.",
      "insufficient": "This role cannot host the meta store — Adminium needs write and CREATE TABLE privileges there.",
      "ok": "Compatible — write ✓ · DDL ✓",
      "test": "Test connection",
      "title": "Separate database"
    },
    "settled": {
      "body": "Adminium keeps its own tables where they are now, and this step does not move them. There is nothing to choose here."
    },
    "subtitle": "Pages, roles, audit log and settings live in adminium_-prefixed tables — never mixed into your data.",
    "testFailed": "Connection failed.",
    "title": "Where should Adminium keep its own tables?",
    "v1Note": {
      "body": "This server already keeps its own tables in a configured database, and this step does not move them. It validates that your choice is compatible with this connection — the server enforces the same rule independently (409 META_PLACEMENT_INVALID).",
      "title": "About this install"
    },
    "willMove": {
      "body": "Adminium is currently using its built-in SQLite store. Continue copies that store into the database you picked and restarts onto it — accounts, pages and settings come with it, so you stay signed in.",
      "title": "This will move Adminium’s tables"
    }
  },
  "pages": {
    "action": {
      "delete": "Delete page",
      "duplicate": "Duplicate",
      "edit": "Edit page",
      "hide": "Hide from sidebar",
      "show": "Show in sidebar"
    },
    "attachments": {
      "accept": "Accepted file types",
      "acceptHint": "Choosing none accepts everything this server allows. A choice here can only narrow that list, never widen it.",
      "column": {
        "adoptHint": "This table already has that column, so nothing is created — it is used as it is.",
        "bound": "Files are stored in this table’s {column} column.",
        "boundHint": "Turning this off later unbinds this page. The column and the files in it are left alone.",
        "confirm": "Run it",
        "create": "Create the column",
        "createHint": "Adminium adds one text column to this table. You will see the exact statement before anything runs.",
        "createdHint": "The column exists now. Save this page to finish wiring it up.",
        "failed": "That did not work",
        "invalid": "A column name must start with a letter and use only lowercase letters, digits and underscores.",
        "label": "Column that holds the files",
        "required": "Give the column a name.",
        "tooLong": "That name is too long for a column.",
        "use": "Use this column",
        "wrongType": "This table already has a column with that name, and it cannot hold a file reference. Pick another name."
      },
      "destination": "Where the files go",
      "destinationDefault": "The default destination",
      "destinationHint": "Leave this on the default unless this table’s files belong somewhere else.",
      "destinationIsDefault": "{name} (the default)",
      "destinationLocal": "This server’s disk",
      "enable": "Let each record keep a list of files",
      "enableHint": "Files are linked on Adminium’s side, so this table needs no new column — it works on a read-only connection, and on a table you would rather not alter.",
      "enableHintColumn": "Files are stored in one column on this table, so they appear in the New and Edit dialogs as well as on each record.",
      "enableHintSidecar": "Files are linked on Adminium’s side instead. They appear on each record’s page, not in the New dialog.",
      "maxBytes": "Largest file (MB)",
      "maxBytesHint": "Leave empty to follow the server’s limit. A number here can only lower it.",
      "maxCount": "Most files per record",
      "maxCountHint": "Leave empty to accept as many as a record needs.",
      "sidecar": {
        "noPrivilege": "This connection's role cannot alter tables, so Adminium cannot add a column to it.",
        "readOnlyIntent": "This connection is set up for read-only analytics, so Adminium cannot add a column to it.",
        "readOnlyRole": "This connection signs in with a read-only role, so Adminium cannot add a column to it.",
        "schemaFile": "This connection was created from a schema file, so Adminium cannot add a column to it."
      },
      "type": {
        "office": "Office documents",
        "text": "Plain text"
      },
      "pictureHint": "For the item’s own picture, set a column to Picture under Columns."
    },
    "columns": {
      "addFromLinked": "From linked tables",
      "addFromTable": "From {table}",
      "addLinkedFrom": "Tables that link here",
      "addLinkedFromHelp": "Count the rows that point at each record, or add up one of their numbers.",
      "addLinkedHelp": "Show a value from the table a link column points to.",
      "addNoMatches": "No columns match “{query}”.",
      "addOpen": "Add column",
      "addSearch": "Search columns…",
      "addTitle": "Add a column",
      "addVia": "via {column}",
      "avatar": "Initials",
      "avatarToggle": "Show initials beside {name}",
      "countBadge": "Count",
      "dragHandle": "Reorder {name}",
      "empty": "No columns yet — add them below.",
      "file": {
        "acceptHelp": "Leave every type off to accept whatever this server accepts. Choosing types can only narrow that list — a column can never accept a type the server refuses.",
        "acceptLabel": "Accepted types",
        "badge": "File",
        "destinationDefault": "The default destination",
        "destinationHelp": "Where the bytes uploaded through this column are kept.",
        "destinationLabel": "Destination",
        "inlineHelp": "Only images are drawn in the cell. Everything else stays a chip with its name and size, however this is set.",
        "inlineLabel": "Show it in the table",
        "maxCountHelp": "Leave empty to accept as many as a record needs.",
        "maxCountLabel": "Most files per record",
        "maxCountToggle": "Most files on one {name}",
        "maxHelp": "Leave empty to use the server’s limit. A column can only ask for less.",
        "maxLabel": "Largest file (MB)",
        "maxToggle": "Largest file accepted by {name}, in MB",
        "multipleHelp": "The column stores a list of files instead of one. Existing single values keep working — they read as a list of one.",
        "multipleLabel": "Hold more than one file",
        "ref": {
          "id": "Adminium's file id",
          "key": "The key in the destination",
          "url": "A link to the file"
        },
        "refHelp": "What is written into this column when a file is uploaded. Values already stored keep working — this only changes the next one.",
        "refLabel": "Stored value",
        "refTooNarrow": "This column is too short to hold that value. Pick one it can hold, or widen the column in the database.",
        "refWidth": "{shape} — needs {needs} characters, this column holds {holds}",
        "switch": "File",
        "switchToggle": "{name} stores a file",
        "type": {
          "3mf": "3MF 3D model",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "GLB 3D model",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "MP3 audio",
          "mp4": "MP4 video",
          "office": "Office documents",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "STL 3D model",
          "svg": "SVG",
          "text": "Plain text",
          "wav": "WAV audio",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "WOFF2 font",
          "zip": "ZIP"
        },
        "acceptPictures": "Pictures only. Untick the kinds this column should refuse."
      },
      "fold": {
        "avg": "Average",
        "max": "Max",
        "min": "Min",
        "sum": "Sum"
      },
      "foldAdd": "Add",
      "foldLabel": "Aggregate",
      "followColumn": "Follow {name}",
      "header": "Header for {name}",
      "help": "Drag to reorder columns, rename their headers, and choose which are shown in the table.",
      "lookupBack": "Back",
      "lookupBadge": "Linked",
      "lookupBroken": "That link no longer resolves",
      "lookupBrokenBody": "The schema changed while you were browsing. Start the link again.",
      "lookupBrowse": "Pick what to show from {table}",
      "mask": "Mask",
      "maskHelp": "Mask hides a value behind a reveal control for readers allowed to see it. Whether the data leaves the database at all is set on the connection, not here.",
      "maskToggle": "Hide {name} behind a reveal control",
      "masked": "Masked",
      "none": {
        "body": "Columns are read from the table when the page is generated. Bind this page to a table and regenerate to fill them in.",
        "title": "This page has no columns yet"
      },
      "pk": "Key",
      "remove": "Remove {name}",
      "schemaUnavailable": "Database columns could not be listed, so columns cannot be added back here.",
      "shown": "Shown",
      "toggle": "Show {name} in the table",
      "avatarPicture": {
        "name": "Picture beside the name",
        "it": "Picture beside it",
        "toggle": "Show the row's picture beside {column}, or its initials",
        "none": "No column holds a picture yet, so initials show.",
        "from": "Picture from"
      },
      "holds": {
        "label": "Holds",
        "name": "What {name} holds",
        "text": "Text",
        "picture": "Picture",
        "file": "File",
        "app": "The {app} app sets this column: it holds {kind, select, picture {pictures} other {files}} up to {size}. It cannot be changed here.",
        "appUnnamed": "An app sets this column: it holds {kind, select, picture {pictures} other {files}} up to {size}. It cannot be changed here.",
        "toText": "Values already stored stay in the column. The form shows them as text.",
        "hint": "This column looks like it holds links to pictures. Set it to Picture to upload or choose pictures here. Links already in it stay."
      }
    },
    "create": {
      "failed": "The page could not be created",
      "submit": "Create page",
      "subtitle": "Pick what this page shows and how it looks.",
      "title": "New page"
    },
    "createButton": "New page",
    "delete": {
      "body": "This cannot be undone. Saved views and personal layouts on this page are deleted for everyone.",
      "bodyGenerated": "This page was created by schema generation, so it will come back the next time you regenerate. Saved views and personal layouts on it are deleted for everyone.",
      "confirm": "Delete page",
      "prompt": "Type {slug} to confirm",
      "title": "Delete this page?",
      "failed": "The page was not deleted"
    },
    "derived": {
      "add": "Add column",
      "atLeast": "is at least",
      "cancel": "Cancel",
      "emptyBody": "Summarize a linked table in the Columns card first — the rules here are built from those numbers.",
      "emptyTitle": "No computed numbers yet",
      "fieldBadge": "Computed",
      "foldBadge": "Fold",
      "help": "Work out numbers from the summaries above and this record’s own columns. They are calculated when the page loads and cannot be sorted.",
      "label": "Column header",
      "minus": "minus",
      "numberHelp": "Numbers are plain decimals — 500 or 12.50, never 1,000 or 5e3.",
      "operandA": "Number",
      "operandB": "Number",
      "operator": "Operator",
      "otherwise": "otherwise",
      "percentOf": "per cent from this record",
      "plus": "plus",
      "preset": {
        "combine": "Add or subtract two numbers",
        "percent": "Percentage of a number",
        "rule": "Rule with a threshold"
      },
      "previewHelp": "Sample values, calculated by the same code the page uses.",
      "previewTitle": "Preview",
      "remove": "Remove {name}",
      "thenShow": "then show"
    },
    "duplicate": {
      "failed": "The page could not be duplicated",
      "submit": "Duplicate",
      "title": "Duplicate page"
    },
    "editor": {
      "appearance": "Appearance",
      "attachments": "Files on each record",
      "columns": "Columns",
      "contentInvalid": "This page’s configuration is not readable",
      "contentInvalidBody": "It was written by a newer version, or it is malformed. Regenerate the page or delete it.",
      "contentUnavailable": "Page contents could not be loaded",
      "contentUnavailableBody": "The details above can still be saved.",
      "data": "Data",
      "derived": "Derived numbers",
      "details": "Details",
      "generated": {
        "body": "Your changes survive regeneration. Deleting only lasts until the next run recreates it.",
        "title": "This page was generated from your schema"
      },
      "itemsPending": "Save the change above first — the contents are rebuilt from it.",
      "missing": "That page no longer exists",
      "missingBody": "It may have been deleted, or removed by a regeneration run.",
      "notBindable": "This template is not bound to one table",
      "notBindableBody": "Its contents are built widget by widget instead. Open the page and use Edit to add them.",
      "openPage": "Open page",
      "recompose": "This page will be rebuilt",
      "recomposeBody": "Saving rebuilds the contents. Column and widget edits here are lost.",
      "save": "Save changes",
      "saveFailed": "Changes could not be saved",
      "schemaFailed": "Tables could not be listed",
      "schemaFailedBody": "This connection may not have been analysed yet. Run introspection from Studio → Data connections.",
      "title": "Edit page"
    },
    "empty": {
      "body": "Connect a database to generate pages automatically, or create one by hand.",
      "title": "No pages yet"
    },
    "field": {
      "connection": "Data source",
      "connectionNone": "None",
      "group": "Sidebar group",
      "groupHint": "Which section of the sidebar it appears in.",
      "icon": "Icon",
      "iconHint": "Shown beside the page name in the sidebar.",
      "iconPick": "Choose the page icon",
      "newRowLabel": "Add button",
      "newRowLabelHint": "What the button that adds a record says. Leave empty to use the default, which is translated.",
      "padding": "Page padding",
      "slug": "Page address",
      "slugHint": "Lowercase letters, numbers and dashes. Just the last part — the rest of the address is added for you.",
      "slugTaken": "Another page already uses this address.",
      "slugWarning": "Changing the address breaks existing links and bookmarks to this page.",
      "table": "Table",
      "tableChoose": "Choose a table…",
      "tableCreateHint": "The table this page reads.",
      "tableNeedsConnection": "Pick a data source first.",
      "tableNoConnection": "Connect a database first — this page is built from one of its tables.",
      "tableNone": "Not bound",
      "template": "Template",
      "templateHint": "Decides what the page can hold. You can change it later.",
      "title": "Title",
      "titleHint": "Shown in the sidebar and the page header.",
      "visible": "Show in sidebar",
      "visibleHint": "A hidden page stays reachable at its URL for anyone who has the link.",
      "width": "Content width",
      "widthHint": "How wide the page’s content column may grow on a large screen.",
      "groupApp": "In its app’s own section"
    },
    "filters": {
      "add": "Add a filter",
      "control": "Control for {column}",
      "down": "Move {column} down",
      "empty": "This page has no filters. Add one below.",
      "full": "A page shows at most {max} filters.",
      "name": "Name for {column}",
      "remove": "Remove {column} filter",
      "reset": "Back to the suggested filters",
      "subtitle": "The questions the toolbar can ask about this table. Untouched, it follows the table.",
      "title": "Filters",
      "up": "Move {column} up"
    },
    "fit": {
      "alternatives": {
        "title": "Use a table that already fits",
        "help": "Nothing is written to your database — this only points the page at a table that already has what it needs.",
        "use": "Use this table"
      },
      "checkFailed": "Adminium could not check this table",
      "checkFailedBody": "You can still create the page. If the table cannot back it, creating it will say so.",
      "columns": {
        "title": "Add what is missing to this table",
        "help": "Adminium adds these columns to your table. You will see the exact statement before anything runs, and nothing is removed.",
        "review": "Review the change",
        "confirm": "Run it",
        "failed": "That did not work",
        "partial": "One thing this page needs cannot be added for you, so it will still be incomplete afterwards.",
        "cannot": "Adminium cannot add this one for you",
        "cannotBody": "This page needs a link to another table, which has to be set up in Studio → Schema.",
        "halfDone": "The columns were added, but Adminium could not record what they mean",
        "halfDoneBody": "Nothing needs running again — the columns exist. Set their meaning in Studio → Schema, or ask an administrator to."
      },
      "needs": "To build this page, the table needs:",
      "noDdl": "Adminium cannot change this table for you",
      "role": {
        "eventDate": "a date on each row",
        "title": "a text column to show as each row’s title",
        "status": "a status column whose values read as workflow states",
        "personFk": "a link to a table of people",
        "shiftType": "a column saying which kind of shift each row is"
      },
      "slotOnly": "Nothing on this table can fill its “{slot}” area.",
      "tag": {
        "title": "Use a column you already have",
        "help": "This only records what the column means. Your database is not changed, and you can undo it in Studio → Schema.",
        "action": "Use this column",
        "failed": "That column could not be marked"
      },
      "title": "This table cannot back this page yet",
      "table": {
        "title": "Start a new table for this page",
        "help": "Adminium creates a table with everything this page needs. You will see the exact statement before anything runs, and your other tables are not touched.",
        "open": "Or start a new table for this page",
        "name": "Table name",
        "nameTaken": "A table with this name already exists.",
        "nameInvalid": "Use lowercase letters, numbers and underscores, starting with a letter.",
        "people": "Assign each row to someone from",
        "peopleNew": "A new table of people",
        "peopleCreated": "Also creates “{table}”, a small table of the people rows are assigned to.",
        "noCompose": "A table under this name would not work for this page. Try another name.",
        "confirm": "Create the table",
        "noDdl": "Adminium cannot create a table here",
        "halfDone": "The table was created, but Adminium could not record what its columns mean",
        "halfDoneBody": "Nothing needs running again — the table exists. Set its columns’ meaning in Studio → Schema, or ask an administrator to.",
        "notReread": "The table was created, but Adminium could not read it back yet",
        "notRereadBody": "Nothing needs running again. Refresh the schema from Studio → Data connections, then choose the new table here."
      },
      "related": {
        "title": "Use the dates of a linked table",
        "help": "Nothing is written to your database. The page is built on a table linked to this one, and each entry shows a name from this table.",
        "reason": "Dates from “{date}”, each titled with “{title}” through “{via}”",
        "chosen": "Built on {table}, each entry titled with “{title}” from {from}",
        "undo": "Go back to {table}"
      }
    },
    "form": {
      "addLines": "{label} as lines",
      "dialog": {
        "cta": "Button",
        "ctaIcon": "Button icon",
        "iconDefault": "Default",
        "subtitle": "Subtitle",
        "title": "Dialog title",
        "titleHelp": "Empty uses the generated words."
      },
      "field": {
        "availability": "Already taken when",
        "availabilityAny": "Any row holds that time",
        "availabilityHelp": "Another row holds the same time. Pick a column to narrow it to one room, one person, one machine. Left off, nothing is shown as taken.",
        "availabilityOff": "Do not check",
        "control": "Control",
        "down": "Move {name} down",
        "drag": "Reorder {name}",
        "help": "Help text",
        "initial": "Starting value",
        "initialHelp": "What a NEW record starts with. An edit never applies it.",
        "initialLiteral": "A fixed value",
        "initialNone": "Nothing",
        "initialNow": "The current date and time",
        "initialToday": "Today",
        "initialUser": "Who is signed in",
        "initialValue": "The value",
        "label": "Label",
        "placeholder": "Placeholder",
        "recap": "Recap",
        "recapHelp": "A summary box. Its wording is edited in the page’s JSON for now.",
        "remove": "Remove {name}",
        "required": "Ask for it",
        "requiredHelp": "The form refuses to save without it. What the DATABASE requires is set in Schema.",
        "ruleChecks": "extra checks apply",
        "ruleDatabase": "the database fills it in",
        "ruleFilled": "Adminium fills it in",
        "ruleList": "only values from the list {key}",
        "ruleRequired": "the database requires it",
        "ruleValues": "only a fixed set of values",
        "rules": "This column: {rules}.",
        "rulesLink": "Change in Schema",
        "settings": "Settings for {name}",
        "slotsEnd": "until",
        "slotsEvery": "every",
        "slotsHelp": "Leave the times empty for a day picker with no times.",
        "slotsStart": "Times from",
        "span": "Width",
        "spanHelp": "How many of the section’s columns this field takes.",
        "up": "Move {name} up"
      },
      "gallery": {
        "choice": {
          "body": "Selectable choice cards, a pill switch and a slider.",
          "title": "Choice cards"
        },
        "multi": {
          "body": "Email chips input, role select, permission checkbox list.",
          "title": "Multi-entry"
        },
        "quick": {
          "body": "One title field with inline meta pills. No section chrome.",
          "title": "Quick create"
        },
        "repeater": {
          "body": "A reference, repeatable line items and live totals.",
          "title": "Repeater and totals"
        },
        "sectioned": {
          "body": "Long record split into labelled sections with a scrolling body.",
          "title": "Sectioned"
        },
        "segmented": {
          "body": "Segmented priority, long description, file list, assignee.",
          "title": "Segmented and files"
        },
        "split": {
          "body": "Two panes: the first section beside the rest. Made for a calendar.",
          "title": "Split pane"
        },
        "upload": {
          "body": "Media dropzone, currency inputs, tag chips and a publish toggle.",
          "title": "Upload and chips"
        },
        "wizard": {
          "body": "Step-by-step wizard with a progress rail and Back / Next footer.",
          "title": "Wizard"
        }
      },
      "missing": {
        "title": "Not on this form. A column the database demands is added back automatically when the dialog opens."
      },
      "preview": "Preview",
      "previewEntity": "record",
      "reset": "Reset to generated",
      "section": {
        "add": "Add a section",
        "columnCount": "{count} columns",
        "columns": "Columns",
        "empty": "No fields here yet — move one in, or add one below.",
        "label": "Section name",
        "remove": "Remove this section",
        "unnamed": "Unnamed section"
      },
      "subtitle": "What the New and Edit dialogs show. Untouched, it follows the table.",
      "title": "Create form"
    },
    "icon": {
      "noMatches": "No icons match that search.",
      "none": "Choose an icon",
      "search": "Search icons"
    },
    "list": {
      "count": "{count, plural, one {# page} other {# pages}}",
      "title": "Pages"
    },
    "loadFailed": {
      "body": "Managing pages needs the “Manage pages” permission. Ask an administrator to grant it to one of your roles.",
      "title": "Pages could not be loaded"
    },
    "origin": {
      "generated": "Generated",
      "llm": "Assistant",
      "manifest": "Add-on",
      "project": "Project code",
      "system": "System",
      "user": "Custom"
    },
    "padding": {
      "custom": "Custom…",
      "default": "Default for this template",
      "none": "None",
      "standard": "Standard (28 × 24)",
      "x": "Sides (px)",
      "y": "Top and bottom (px)"
    },
    "preview": {
      "note": "An illustration of the layout, not your data.",
      "untitled": "Untitled page"
    },
    "project": {
      "badge": {
        "changed": "Changed on server",
        "conflict": "Conflict",
        "outside": "Not in project"
      },
      "changed": {
        "body": "Pull the changes into your project and deploy it, or they stay on this server only:",
        "title": "{count, plural, one {# page was changed on this server} other {# pages were changed on this server}}"
      },
      "conflicts": {
        "body": "This server keeps its own version until you choose one.",
        "title": "{count, plural, one {# page was changed here and in the project} other {# pages were changed here and in the project}}"
      },
      "fromCode": "This page comes from {source}. Change it there.",
      "invalid": {
        "body": "Fix these files. Until then the last good version stays in use.",
        "title": "{count, plural, one {# project file was not applied} other {# project files were not applied}}"
      },
      "keepServer": "Keep server copy",
      "notConfigured": "Some of them belong to a database the project does not list. Add it to adminium.config.ts to keep its pages in the project.",
      "outside": {
        "body": "They exist on this server only. Pull them into the project to keep them:",
        "title": "{count, plural, one {# page is not in the project} other {# pages are not in the project}}"
      },
      "resolveFailed": "That could not be changed.",
      "useProject": "Use project copy"
    },
    "row": {
      "menu": "Actions for {title}"
    },
    "sidebar": {
      "discard": "Discard",
      "emptyGroup": "No pages in this group.",
      "help": "Reorder pages within a group, or move one to another group. Changes apply to every user.",
      "moveDown": "Move {title} down",
      "moveTo": "Move {title} to a group",
      "moveUp": "Move {title} up",
      "save": "Save order",
      "saveFailed": "The new order could not be saved",
      "ungrouped": {
        "body": "These pages work at their URL but appear nowhere in the sidebar. Open each one and pick a group.",
        "title": "Some pages are in no sidebar group"
      },
      "apps": {
        "title": "In installed apps’ sections",
        "body": "Each app keeps its pages in its own section of the sidebar."
      }
    },
    "status": {
      "hidden": "Hidden",
      "live": "Live"
    },
    "subtitle": "Add, edit and organise the pages of your app, and the order they appear in the sidebar.",
    "tab": {
      "pages": "All pages",
      "sidebar": "Sidebar order"
    },
    "title": "Pages",
    "width": {
      "content": "Content (900px)",
      "dash": "Dashboard (1320px)",
      "default": "Default for this template",
      "full": "Full width (no limit)",
      "narrow": "Narrow (720px)",
      "page": "Page (1080px)",
      "wide": "Wide (1800px)"
    },
    "toggleFailed": "The page was not changed"
  },
  "project": {
    "actions": {
      "bulk": "One or more records",
      "empty": "No actions. A file in actions/ puts a button on records.",
      "needs": "Needs: {permission}",
      "single": "One record",
      "title": "Actions"
    },
    "changes": {
      "empty": "Every page and schema file matches this server.",
      "open": "Resolve in Pages",
      "title": "Changed on this server"
    },
    "code": {
      "disabled": "Not loaded: the desktop app never runs project code",
      "label": "Project code",
      "loaded": "Loaded {when}",
      "none": "None loaded"
    },
    "failures": {
      "empty": "No hook has failed since the server started.",
      "title": "Hook errors"
    },
    "files": {
      "count": "{count, plural, one {# file} other {# files}}",
      "pages": "Page files",
      "schema": "Schema files",
      "title": "Files"
    },
    "folder": "Folder",
    "hooks": {
      "empty": "No hooks. A file in hooks/ runs code when records change.",
      "onImport": "Also for CSV imports",
      "title": "Hooks"
    },
    "loadFailed": "The project could not be loaded",
    "mode": {
      "dev": "Development: the folder and Studio stay in step",
      "label": "Runs as",
      "server": "Server: the folder changes only with a deploy"
    },
    "none": {
      "body": "A project is a folder made with `npx @adminiumjs/adminium new`. Its pages, hooks and actions show here when the server runs it.",
      "title": "This server runs no project"
    },
    "pages": {
      "empty": "No pages. A .tsx file in pages/ adds a page of your own.",
      "hidden": "Not in the sidebar",
      "title": "Pages"
    },
    "permission": {
      "create": "Add",
      "delete": "Delete",
      "read": "View",
      "update": "Edit"
    },
    "problems": {
      "body": "Fix these files. The rest of the project code is running.",
      "title": "{count, plural, one {# file did not load} other {# files did not load}}"
    },
    "status": {
      "changed": "Changed on this server",
      "conflict": "Conflict",
      "invalid": "Not valid",
      "outside": "Not in the project",
      "pending": "Not applied yet"
    },
    "subtitle": "The project folder this server runs, and the code it loaded.",
    "superAdminOnly": "Only a super admin can see the project this server runs.",
    "title": "Project",
    "version": "Adminium",
    "widgets": {
      "card": "Dashboard card",
      "cell": "Table cell",
      "empty": "No widgets. A file in widgets/ adds a table cell or a dashboard card.",
      "title": "Widgets"
    }
  },
  "publicApi": {
    "cancel": "Cancel",
    "close": "Close",
    "error": "Something went wrong",
    "keys": {
      "appHint": "The app’s customer surface then serves this key itself — rotating it needs no rebuild.",
      "appLabel": "Bind to a hosted app surface (optional)",
      "appNone": "Not bound",
      "create": "Create key",
      "emptyBody": "Create a scope first, then mint a key for it.",
      "emptyTitle": "No keys yet",
      "formLabel": "Create a key",
      "nameLabel": "Name",
      "reveal": "Show key",
      "revoke": "Revoke",
      "rotate": "Rotate",
      "scopeIsAuthBody": "A key can reach exactly what its scope lists and nothing else. It does not use roles or table permissions, and it cannot read anything through the rest of the API.",
      "scopeIsAuthTitle": "The scope is the only permission",
      "scopeLabel": "Scope",
      "scopePlaceholder": "Choose a scope",
      "subtitle": "These go in your page’s JavaScript, so anyone can read them. That is expected — a key can only ever do what its scope allows.",
      "title": "Keys"
    },
    "notRegistered": {
      "body": "Set ADMINIUM_PUBLIC_API_ORIGINS to the exact origins allowed to call it, then restart. Until then these routes are not served at all.",
      "title": "Not enabled on this server"
    },
    "origins": {
      "label": "Origins allowed to call it"
    },
    "scopes": {
      "connectionLabel": "Connection ID",
      "create": "Create scope",
      "delete": "Delete",
      "deleteConfirm": "Delete scope",
      "deletePrompt": "Type the scope name to confirm",
      "deleteTitle": "Delete this scope",
      "documentHint": "Compiled against your schema when you save. Every column a caller can reach is listed here and nowhere else. A default may be '{'\"$generate\": \"uuid\"'}' or '{'\"$generate\": \"now\"'}' — the server fills those in on create, so a visitor can add a row without choosing its id.",
      "documentLabel": "Scope document",
      "emptyBody": "Create one below. It is checked against your live schema before it is saved.",
      "emptyTitle": "No scopes yet",
      "formLabel": "Create a scope",
      "issuesTitle": "This scope did not compile",
      "keyCount": "{count, plural, =0 {no keys} one {# key} other {# keys}}",
      "nameLabel": "Name",
      "subtitle": "A scope is the whole of what a key may reach — the tables, the exact columns, and a filter the caller can narrow but never remove.",
      "title": "Scopes",
      "deleteBodyKeys": "A scope with live keys cannot be deleted. Revoke its keys first. Keys that are already revoked or expired are deleted with the scope.",
      "liveKeys": {
        "body": "Pages built on these keys would stop working. Revoke them in the keys list first, then delete the scope.",
        "title": "Publishable keys still use this scope"
      }
    },
    "status": {
      "heading": "Status"
    },
    "subtitle": "Let your own customer- or staff-facing pages read this database, through a scope you define.",
    "title": "Public API",
    "toggle": {
      "hint": "Turning this off stops every public request immediately. Nothing is deleted — keys, scopes and data all survive.",
      "label": "Serve the public API"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "Masked",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIQUE"
    },
    "column": {
      "currency": "Currency",
      "currencyHelper": "ISO 4217 code applied to money formatting.",
      "enum": "Enum semantics",
      "enumCategory": "Category",
      "enumHelper": "Workflow enums drive status pills and board columns; tones map values onto the semantic tint scale.",
      "enumKind": "Enum kind",
      "enumLabelFor": "Label for {value}",
      "enumToneAuto": "auto",
      "enumToneFor": "Tone for {value}",
      "enumWorkflow": "Workflow",
      "labelHelper": "Inferred: {name}",
      "labelOverride": "Display label",
      "logicalType": "Logical type",
      "logicalTypeHelper": "Inferred: {type} (from {dbType}) — mapped by the adapter; not overridable in v1.",
      "nullable": "nullable",
      "pii": "Mask by default",
      "piiHelper": "Masked values render redacted; unmasking requires the data.unmask_pii permission and is audit-logged.",
      "semantic": "Semantic type",
      "semanticHelper": "Classifier: {tag} · {confidence}% confidence · source: {source}",
      "semanticInferred": "inferred: {tag}",
      "unclassified": "Not classified yet."
    },
    "diff": {
      "count": "{count} changes",
      "one": "1 change",
      "regenerate": "Regenerate pages",
      "revertAll": "Revert all",
      "revertOne": "Revert {change}",
      "save": "Save overrides",
      "saved": "Overrides saved."
    },
    "empty": {
      "description": "Select something in the schema tree to remap its label, type, relations or masking.",
      "title": "Pick a table or column"
    },
    "inspector": "Inspector",
    "loadFailed": "Could not load the schema for this connection.",
    "mode": {
      "design": "Design",
      "diagram": "Diagram",
      "remap": "Labels & relations"
    },
    "modeLabel": "Editor mode",
    "noDesign": {
      "noPrivilege": "This connection's role cannot create or alter tables. Grant it schema privileges, or connect a role that has them.",
      "readOnlyIntent": "This connection was set up for read-only analytics. Change its intent in Settings to edit its schema.",
      "readOnlyRole": "This connection signs in with a read-only role, so Adminium cannot change its schema.",
      "schemaFile": "This connection was created from a schema file, so there is no database to change. Labels and relations still work."
    },
    "relations": {
      "accept": "Accept",
      "accepted": "Accepted",
      "add": "Add virtual relation",
      "addButton": "Add relation",
      "cardinality": "Cardinality",
      "confidence": "inferred · {pct}%",
      "declared": "Declared foreign keys",
      "fromColumn": "From column",
      "fromPlaceholder": "customer_id",
      "inferred": "Inferred relations",
      "noColumns": "No matching column",
      "noTables": "No matching table",
      "noneDeclared": "No declared foreign keys touch this table.",
      "noneInferred": "Nothing inferred for this table.",
      "overrideBadge": "override",
      "overrides": "Override relations (applied)",
      "suppress": "Suppress",
      "suppressed": "Suppressed",
      "toColumn": "To column",
      "toTable": "To table"
    },
    "rules": {
      "fill": "Starts as",
      "fillDb": "The database fills it (a trigger)",
      "fillDefault": "Leave it to the database",
      "fillHelp": "What Adminium puts here when nobody fills it in.",
      "fillImplicit": "Adminium fills this in automatically.",
      "fillLiteral": "A fixed value",
      "fillNone": "Nothing — leave it empty",
      "fillNow": "The current date and time",
      "fillText": "The value",
      "fillUser": "Who is signed in",
      "fillUuid": "A new unique id",
      "format": "Format",
      "formatAny": "Anything",
      "formatEmail": "An email address",
      "formatPhone": "A phone number",
      "formatUrl": "A web address",
      "help": "These apply wherever a row is written — forms, imports, automations and the API — not just in this app.",
      "max": "Largest",
      "maxLength": "Longest",
      "min": "Smallest",
      "minLength": "Shortest",
      "onUpdate": "Fill it in again on every change",
      "optionsFromDatabase": "Your database fixes the allowed values for this column. Change them in Design.",
      "optionsHelp": "One per line. Leave empty to accept anything.",
      "required": "Must be filled in",
      "requiredAlready": "Your database already requires this column.",
      "requiredHelp": "The form asks for it, and a write without it is refused.",
      "title": "Rules",
      "optionsAnything": "Anything",
      "optionsInline": "These values",
      "optionsList": "A list",
      "optionsListHelp": "Edit the lists themselves in Studio → Lists.",
      "optionsListLabel": "List",
      "optionsListUnavailable": "The lists could not be read.",
      "optionsMissingList": "{key} (not on this server)",
      "optionsPickList": "Choose a list…",
      "optionsSource": "Allowed values",
      "optionsSourceHelp": "A list is written once in Studio and used by every column that names it.",
      "optionsValues": "The values",
      "decided": {
        "title": "Decided by Adminium",
        "help": "Adminium fills this in on every write, and a public endpoint can never let a visitor set it.",
        "copy": "Copied from {from} of the row {via} points at",
        "copyAlways": "always, whatever the writer gives",
        "copyDefault": "unless the writer gives a value",
        "sequence": "The next number in order, from {start}",
        "code": "A random code like {example}",
        "remove": "Remove this rule",
        "rollup": "The total of {sum} over its rows in {from}",
        "rollupTimes": "The total of {sum} × {times} over its rows in {from}",
        "stampCreate": "Set to {what} when the row is created",
        "stampChange": "Set to {what} when {column} becomes {values}",
        "stampNow": "the time",
        "stampUserName": "the name of whoever does it",
        "stampUserId": "the id of whoever does it",
        "stampByOrigin": "“{public}” from the public side, “{staff}” from staff",
        "rollupWhere": "counting only rows where {column} is {value}",
        "rollupBalance": "and keeps {balance} = {of} − {minus} − this total",
        "rollupCap": "A write that would take the balance below zero is refused.",
        "rollupCapUnless": "A write that would take the balance below zero is refused, unless {column} is on for the row.",
        "rollupLatest": "The {of} of its newest row in {from}, by {by}",
        "rollupLatestRow": "and keeps that row’s key in {row}",
        "stampToday": "the date",
        "stampClaim": "the signed-in person’s {column}",
        "stampAddDays": "{date} plus {days} days",
        "stampAddDaysColumn": "{date} plus the days {column} gives",
        "stampAddWorkingDays": "{from} plus {days} working days",
        "stampHashOf": "a fingerprint of the row",
        "stampFilled": "Set to {what} when {column} is first filled",
        "sequenceGapless": "The next number in order, with no gaps and none repeated",
        "sequenceScope": "counted separately for each {scope}",
        "formula": "Worked out from {columns} on every write",
        "format": "Written as {example}, from the number in {from}",
        "scale": "Rounded to {places} decimal places",
        "scaleCurrency": "Rounded to the decimal places of its currency",
        "stampByOriginOwn": "“{public}” from the public side, and what staff choose from staff",
        "stampCopy": "the value of {column}",
        "normalizeEmail": "Stored trimmed and in lower case",
        "normalizeTrim": "Stored without spaces at either end",
        "states": "Changes only by the moves its rules allow",
        "statesLock": "the row is locked while it is {states}",
        "priced": "Written by the price rule of {table}: worked out inside every save, and set by nobody else."
      },
      "venueLocal": "A time written here without a zone is the venue’s own time.",
      "fillFromCurrency": "The connection’s currency",
      "fillFromSetting": "A setting: {setting}",
      "shape": {
        "setBy": "Set by {addOn}",
        "confirmTitle": "Switch off a rule set by {addOn}?",
        "numbers": "Numbers may repeat or skip.",
        "totals": "Totals will be whatever is typed.",
        "edits": "Sent invoices can be edited.",
        "kept": "{addOn} will stop filling this in.",
        "confirmHelp": "Once you change it, the rule is yours: no update of the app or the add-on puts it back.",
        "keep": "Keep it",
        "switchOff": "Switch it off"
      },
      "bounds": {
        "notAfter": "Never later than today",
        "notAfterColumn": "Never after {column}",
        "notAfterDays": "At most {days} days after {column}",
        "notBefore": "Never before {column}",
        "notBeforeNow": "Never before now, on a new row"
      }
    },
    "saveFailed": "Save failed: {message}",
    "subtitle": "{tables} tables · {applied} overrides applied",
    "table": {
      "hierarchy": "Hierarchy",
      "icon": "Icon",
      "iconPicker": "Table icon",
      "include": "Include in generated app",
      "includeHelper": "Excluded tables get no pages and disappear from nav.",
      "kind": "Kind",
      "labelHelper": "Inferred: {name}",
      "labelOverride": "Display label",
      "navGroup": "Nav group",
      "navGroupHelper": "Nav placement is decided by the generator — a table.navGroup override is not in the v1 vocabulary.",
      "polymorphic": "Polymorphic pairs",
      "role": "Role",
      "rows": "Row estimate",
      "selfFk": "Self-reference via {column}",
      "shape": "Table shape (classified)",
      "shapeHelper": "Classification is recomputed on every introspection; overrides layer on top and survive regeneration.",
      "system": "System",
      "unclassified": "Not classified"
    },
    "tabs": {
      "details": "Details",
      "relations": "Relations"
    },
    "title": "Schema",
    "toast": {
      "regenerateFailed": "Regeneration failed",
      "regenerated": "{created} created · {updated} updated · {unchanged} unchanged",
      "regeneratedDetail": "Pages you edited by hand are preserved — only pages with an untouched generated_hash were regenerated in place.",
      "saved": "Schema overrides saved",
      "savedDetail": "The applied schema below reflects your changes."
    },
    "tree": {
      "collapse": "Collapse table",
      "excluded": "Excluded",
      "expand": "Expand table",
      "label": "Schema",
      "noMatches": "No tables match your search.",
      "search": "Search tables and columns",
      "searchPlaceholder": "Search tables…",
      "unsaved": "Unsaved change"
    },
    "unavailableBody": "This build does not include the remap editor yet. Re-run generation after it lands to remap labels, types and relations.",
    "unavailableTitle": "Schema remap editor not available"
  },
  "review": {
    "unavailableBody": "This build does not include the enrichment review screen yet. It lands with the diff-and-apply flow.",
    "unavailableTitle": "Review screen not available"
  },
  "settings": {
    "globalDefaultsNav": "Global defaults",
    "title": "Settings",
    "workspaceSection": "Server"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "Assistant name",
        "hint": "Shown on the Ask button and in the assistant window."
      },
      "rowData": {
        "label": "Let {name} read table rows",
        "hint": "When on, {name} may send rows your role can read to the configured provider — masked, at most 50 per request, and listed under Sources read. When off, it works from documents and schema only."
      },
      "save": "Save",
      "saveFailed": "Could not save the assistant settings. Try again.",
      "saved": "Assistant settings saved",
      "subtitle": "What it is called here, and what it may read.",
      "title": "Assistant"
    },
    "byo": {
      "body": "Studio can generate a self-contained prompt from your schema. Run it in Claude Code, ChatGPT, or any tool you like, then paste the JSON it returns back into the connect wizard. Same validation, same review, same result as the direct path.",
      "guarantee1": "The prompt carries only your schema and aggregate stats — never row data by default.",
      "guarantee2": "No credentials, instance URL, or identifiers are embedded.",
      "guarantee3": "BYO runs make zero network calls.",
      "guaranteeTitle": "Telemetry-free guarantee",
      "heading": "No key? Use your own AI tool",
      "headingRecommended": "Use your own AI tool — no key needed",
      "promptVersion": "Prompt {version}",
      "recommended": "Recommended",
      "schemaVersion": "Schema {version}",
      "subtitle": "The copy-paste round-trip — nothing leaves this machine."
    },
    "configure": {
      "heading": "Configure {provider}"
    },
    "field": {
      "baseUrl": "Base URL",
      "baseUrlHelper": "The endpoint root that serves /chat/completions.",
      "baseUrlOptional": "Leave as-is unless Ollama runs on another host.",
      "key": "API key",
      "keyMask": "sk-…{last4}",
      "keyOptional": "Optional — some endpoints need no key.",
      "keyReplace": "Replace key",
      "keyStored": "Stored encrypted. Replace it to use a different key.",
      "keyWriteOnly": "Write-only: once saved it is never shown again.",
      "model": "Model",
      "modelFreeText": "Enter the exact model id your endpoint serves.",
      "modelLive": "Loaded live from the provider.",
      "modelLoading": "Loading…",
      "modelPlaceholder": "Select a model…",
      "modelStatic": "A known-good list; type a custom id after saving to refresh it.",
      "noKeyBody": "Ollama runs locally, so nothing leaves this machine.",
      "noKeyRemoteBody": "This is an Ollama cloud model: Ollama runs it on its own servers, so what the model is given leaves this machine.",
      "noKeyTitle": "No API key needed"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "Chunks",
      "colDate": "Date",
      "colSource": "Source",
      "colStatus": "Status",
      "connection": "Connection",
      "directPath": "Direct",
      "empty": "No enrichment runs yet. Enrich a schema from the connect wizard to see history here.",
      "errorBody": "Refresh the page to try again.",
      "errorTitle": "Could not load runs",
      "heading": "Run history",
      "noConnections": "Connect a database first — enrichment runs are recorded per connection.",
      "openReview": "Open review for the run from {date}",
      "subtitle": "Past enrichment runs. Open one to review its suggestions.",
      "tableLabel": "Enrichment runs"
    },
    "provider": {
      "active": "Active",
      "anthropic": {
        "desc": "Claude models via the Anthropic API.",
        "label": "Anthropic"
      },
      "heading": "AI provider",
      "networkDisabledBody": "This Adminium is configured with no outbound internet access, so it cannot reach a provider API. Use the copy-paste round-trip below — it needs no key and no network.",
      "networkDisabledTitle": "Direct AI providers are turned off on this install",
      "ollama": {
        "desc": "Models run through your own Ollama — no key.",
        "label": "Ollama (local)"
      },
      "openai": {
        "desc": "GPT models via the OpenAI API.",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "Any endpoint that speaks the OpenAI wire format — Groq, Together, vLLM, LM Studio.",
        "label": "OpenAI-compatible"
      },
      "requiresNetwork": "Requires internet & an API key",
      "subtitle": "Choose how Adminium reaches a model to enrich your schema. Keys are stored encrypted and never shown again."
    },
    "runStatus": {
      "applied": "Applied",
      "awaitingResponse": "Awaiting response",
      "discarded": "Discarded",
      "draft": "Draft",
      "failed": "Failed",
      "partiallyApplied": "Partially applied",
      "running": "Running",
      "validated": "Validated"
    },
    "save": "Save provider",
    "saveFailed": "Could not save the AI provider. Try again.",
    "saved": "AI provider saved",
    "subtitle": "Connect a model to let Adminium suggest labels, groups, relations and more — always reviewed as a diff before anything applies.",
    "test": "Test connection",
    "testError": "Test failed",
    "testErrorBody": "Could not reach the provider. Check the key and base URL.",
    "testHintDirty": "Save your changes before testing.",
    "testOk": "Connected to {model} in {latency} ms",
    "testUnknownModel": "the provider",
    "testing": "Pinging the provider…",
    "title": "AI enrichment",
    "designer": {
      "title": "Adminium Designer",
      "lead": "Lets people with the permission describe an app and have a model write it into this project: tables, pages, screens and, with a yes each time, server code. Every turn is recorded in the audit log.",
      "local": "Adminium Designer is running on this machine (adminium design).",
      "switch": "Adminium Designer on this server",
      "switchLine": "What it builds is served to your staff like any app: screens a model wrote run in their browsers, with what their roles may do.",
      "notAllowed": "The server’s operator has not allowed this. They set ADMINIUM_DESIGNER=live in the server’s environment.",
      "noProject": "The Designer builds apps into a project folder, and this server runs without one.",
      "diskNotKept": "It was switched off: the project folder did not come back after a restart, so what the Designer builds here would be lost. Keep the folder on a disk that stays.",
      "noBundler": "The project has no esbuild, which the Designer builds screens with. Install it in the project: npm install --save-dev esbuild",
      "notWritable": "The project folder cannot be written to.",
      "password": "Your password, to switch it on",
      "switchOn": "Switch it on",
      "open": "Open the Designer",
      "failed": "The switch could not be changed."
    },
    "assistantTest": {
      "button": "Test {name} with this model",
      "running": "Asking the model to use one of {name}’s tools…",
      "ok": "This model can run {name}. {rounds, plural, one {# round} other {# rounds}}, {latency} ms.",
      "format": "This model answers, but not in the way {name} needs. Choose another model.",
      "noTool": "This model answered without using the tool it was given. {name} would guess instead of reading your data. Choose another model.",
      "wrongValue": "This model used the tool and then reported something else. Choose another model.",
      "provider": "The model did not answer: {message}",
      "error": "The test could not be run. Try again.",
      "unreachable": "Nothing answers at the model’s address. Check that it is running. ({message})",
      "noModel": "The model is not there: its provider does not have it. Choose another model. ({message})"
    },
    "allowance": {
      "title": "Daily allowance",
      "subtitle": "How much of {name} one person may use in a day.",
      "field": "Tokens a person may use in a day",
      "hint": "0 means no limit. A day is counted in UTC, so it starts again for everyone at the same moment: {time} your time.",
      "save": "Save",
      "saved": "Allowance saved",
      "saveFailed": "Could not save the allowance. Try again.",
      "today": "Today",
      "person": "Person",
      "questions": "Questions",
      "tokens": "Tokens",
      "empty": "Nobody has used {name} today.",
      "atLimit": "At the limit",
      "roles": "Roles that may use {name}",
      "rolesHint": "Set in each role’s permissions.",
      "rolesNone": "Only Super Admin may use {name}."
    },
    "abilities": {
      "title": "What {name} may do",
      "onlyRead": "{name} can only read.",
      "can": "{name} can {list}.",
      "cannot": "It cannot {list}.",
      "verb": {
        "read": "read",
        "create": "create",
        "change": "change",
        "send": "send",
        "delete": "delete"
      },
      "create": "Create",
      "createWhat": "Add a row, or save a new template, report or rule. You confirm each one.",
      "change": "Change",
      "changeWhat": "Edit a row or a saved document. You confirm each one.",
      "send": "Send",
      "sendWhat": "Send an existing email template to people on this server. You confirm each one.",
      "delete": "Delete",
      "deleteWhat": "Remove a row or a document. You confirm each one.",
      "rows": "Rows in one confirmation",
      "rowsHint": "1 to {max}",
      "staffAddresses": "On your apps’ staff addresses",
      "staffAddressesWhat": "Show {name}’s button on an app’s own staff screens, to the people whose role may use {name}. A customer side never has it.",
      "save": "Save",
      "saveFailed": "Could not save that. Try again.",
      "never": "{name} never changes permissions, people, connections, the database’s structure, or these settings."
    },
    "voice": {
      "title": "Voice",
      "speak": "Speak to {name}",
      "speakProvider": "What a person says is sent to your AI provider to be written down. Nothing is kept.",
      "speakBrowser": "Your AI provider does not write speech down, so each person’s own browser does, where it can. Nothing is kept.",
      "minutes": "Minutes a person may dictate in a day",
      "minutesHint": "0 means no limit",
      "save": "Save",
      "saveFailed": "Could not save that. Try again.",
      "aloud": "{name} reads its replies aloud",
      "aloudWhat": "Uses the browser’s own voices. Each person switches it on for themselves."
    },
    "pictures": {
      "saveFailed": "Could not save that. Try again.",
      "perDay": "Pictures a person may make in a day",
      "perDayAll": "Pictures everybody together may make in a day",
      "perTurn": "Pictures one Designer chat turn may make",
      "title": "Pictures made with AI",
      "what": "Each picture the Designer makes is charged to the account of the key it is made with. The service is chosen in the Designer’s picture dialog.",
      "zero": "0 turns making pictures off",
      "save": "Save"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "Browse, install and connect add-ons — extra blocks, data packs and integrations — or upload one yourself.",
      "cta": "Open add-ons",
      "heading": "Add-ons"
    },
    "aiCard": {
      "body": "Configure an AI provider (or the copy-paste round-trip) to enrich labels, groups and relations.",
      "cta": "Open AI settings",
      "heading": "AI enrichment"
    },
    "apiCard": {
      "api": {
        "helper": "Serve the endpoints your keys are scoped to. Off, every key stops working at once; nothing is deleted.",
        "label": "Public API"
      },
      "docs": {
        "helper": "A public page at /api-docs listing the endpoints your live keys can call — staff-level ones included — with their paths, methods and column names, to anyone who can reach this server. It shows no data and no keys.",
        "label": "API documentation page"
      },
      "failed": "The switch did not change. Try again.",
      "heading": "Public API",
      "notRegistered": {
        "body": "Set ADMINIUM_PUBLIC_API_ORIGINS and restart. Until then these switches change nothing.",
        "title": "Not enabled on this server"
      }
    },
    "danger": {
      "deleteCta": "Delete connection",
      "deleteDesc": "Deletes the connection and its generated pages. Your database is not touched. Cannot be undone.",
      "empty": "Nothing to delete — no connections yet.",
      "heading": "Danger zone",
      "subtitle": "Irreversible actions."
    },
    "defaultsCard": {
      "body": "Server-wide theme, accent, density and language live under Global defaults.",
      "cta": "Open global defaults",
      "heading": "Appearance & language defaults"
    },
    "email": {
      "attachmentCap": {
        "error": "Between {min, number} and {max, number} MB.",
        "helper": "The most one message may carry in attachments.",
        "label": "Attachment limit (MB)"
      },
      "from": {
        "error": "Enter an email address.",
        "helper": "A bare address, or a display name in front of one.",
        "label": "From address"
      },
      "heading": "Email (SMTP)",
      "host": {
        "error": "A bare hostname or IP address — no scheme, port or credentials.",
        "label": "SMTP host"
      },
      "linkOrigin": {
        "error": "Enter an address such as https://admin.example.com, with no path.",
        "helper": "Password-reset and invitation links open this address. If it is empty, Adminium fills it in from the next admin who signs in or saves a change, unless they are on localhost.",
        "label": "Address in email links",
        "operator": "The server’s operator set this address. Password-reset and invitation links always open it."
      },
      "pass": {
        "error": "This username needs a password.",
        "helper": "Stored encrypted and never shown again. Leave blank to keep the current one.",
        "label": "Password"
      },
      "port": {
        "error": "Between {min, number} and {max, number}.",
        "label": "Port"
      },
      "remove": "Remove mail server",
      "review": {
        "password": "Replaced",
        "removed": "Removed"
      },
      "secure": {
        "helper": "On for port 465. Off starts in cleartext and upgrades with STARTTLS, which is what port 587 expects.",
        "label": "Implicit TLS"
      },
      "senders": {
        "add": "Add sender",
        "address": "Address",
        "error": "Enter an email address.",
        "heading": "Senders",
        "helper": "Addresses an email may be sent from. The SMTP From address is always available.",
        "implicit": "SMTP From address",
        "name": "Display name",
        "remove": "Remove sender",
        "review": "Senders"
      },
      "unconfigured": "No mail server is set, so Adminium cannot send password resets, user invites or scheduled reports.",
      "user": {
        "helper": "Leave empty for a relay that does not authenticate.",
        "label": "Username"
      },
      "relay": {
        "title": "Email is sent through the operator’s mail service",
        "from": "From address",
        "fromLine": "{from}, replies go to {replyTo}",
        "noRelay": "The operator has not set up a mail service for this installation, so no email is sent.",
        "use": "Today’s use",
        "useLine": "{today, number} of {perDay, number} emails today · {hour, number} of {perHour, number} this hour",
        "people": "{people, number} of {max, number} people written to today",
        "dayBar": "Emails today",
        "hourBar": "Emails this hour",
        "limitDay": "Daily email limit reached. {count, plural, one {# email is waiting and goes out tomorrow.} other {# emails are waiting and go out tomorrow.}}",
        "limitDayOnly": "Daily email limit reached.",
        "limitHour": "Hourly email limit reached. {count, plural, one {# email is waiting and goes out at {time}.} other {# emails are waiting and go out from {time}.}}",
        "limitHourOnly": "Hourly email limit reached.",
        "limitPeople": "Today’s limit of {max, number} people is reached. Emails to someone new wait for tomorrow.",
        "limitBounces": "Email is paused until tomorrow: too many emails bounced or were reported as spam today.",
        "waiting": "{count, plural, one {# email is waiting and goes out at {time}.} other {# emails are waiting; the first goes out at {time}.}}",
        "open": "Open the outbox",
        "outboxTitle": "Waiting emails",
        "outboxHelp": "They go out by themselves when the email limits allow. Nothing here can be changed.",
        "to": "To",
        "subject": "Subject",
        "queued": "Queued",
        "goesOut": "Goes out",
        "empty": "No emails are waiting.",
        "failed": "The waiting emails could not be loaded.",
        "close": "Close",
        "operatorTitle": "Email goes through the operator’s mail service for now",
        "operatorUseLine": "{today, number} of {perDay, number} emails today",
        "operatorOwn": "Password resets, invitations and other account emails are not counted. Add your own mail server below and all email goes through it, with no daily limit."
      },
      "microsoft": {
        "title": "Microsoft 365 is changing password sign-in for mail",
        "body": "This server signs in to Microsoft 365 with a password to send mail. Microsoft plans to turn this off by default at the end of December 2026, and has not named the exact day. If it goes off, Adminium stops sending mail, including password resets and receipts.",
        "options": "What you can do today: your Microsoft 365 admin can keep SMTP AUTH on for this mailbox for now, or you can switch to another mail relay in the fields below. Microsoft says it will announce a final removal date in the second half of 2027.",
        "guide": "How to prepare"
      }
    },
    "identity": {
      "appName": {
        "error": "Enter a name of at most 60 characters.",
        "helper": "Shown in the sidebar, browser title, and emails.",
        "label": "Application name"
      },
      "heading": "Server identity",
      "logo": {
        "badType": "Choose a PNG, JPEG, WebP, GIF or SVG image.",
        "drop": "Drop an image here",
        "helper": "PNG, JPEG, WebP, GIF or SVG, up to 1 MB. Replaces the built-in mark everywhere.",
        "label": "Logo",
        "remove": "Remove",
        "removed": "Logo removed",
        "replace": "Replace logo",
        "tooLarge": "That image is larger than 1 MB.",
        "undo": "Undo",
        "upload": "Upload logo",
        "uploaded": "Logo updated"
      },
      "showVersion": {
        "helper": "The build number beside the logo. Off hides which version you run.",
        "label": "Version in the sidebar"
      }
    },
    "pagesCard": {
      "body": "Add, edit and delete pages, change what each one shows, and reorder the sidebar.",
      "cta": "Manage pages",
      "heading": "Pages"
    },
    "projectCard": {
      "body": "The project folder this server runs: its hooks, actions and page files.",
      "cta": "Open project",
      "heading": "Project"
    },
    "publicApiCard": {
      "body": "Create endpoints and the keys that may call them.",
      "cta": "Open API keys",
      "heading": "API keys"
    },
    "review": {
      "cancel": "Cancel",
      "change": "{before} → {after}",
      "close": "Close",
      "confirm": "Save changes",
      "hidden": "Hidden",
      "off": "Off",
      "on": "On",
      "shown": "Shown",
      "subtitle": "Review your changes before saving.",
      "title": "Save server settings"
    },
    "save": "Save changes",
    "saveFailed": "Could not save the server settings. Try again.",
    "saved": "Server settings updated",
    "security": {
      "allowSignup": {
        "desc": "Anyone can create an account — off keeps this server invite-only.",
        "label": "Allow self-signup"
      },
      "heading": "Security",
      "passwordMin": {
        "error": "Between {min, number} and {max, number} characters.",
        "label": "Minimum password length"
      },
      "require2fa": {
        "desc": "Every member must enable 2FA to sign in.",
        "label": "Require two-factor auth",
        "note": "Advisory, not a barrier: members without 2FA are sent to set it up and can no longer turn it off, but their sign-in is never blocked, and API keys are unaffected."
      },
      "sessionTtl": {
        "error": "Between {min, number} and {max, number} hours.",
        "label": "Session lifetime (hours)"
      }
    },
    "storageCard": {
      "body": "Choose where uploaded files, exports and other stored bytes live — this server, a bucket, or your own server.",
      "cta": "Open storage",
      "heading": "Storage"
    },
    "subtitle": "Identity, security and destructive actions for this server.",
    "superAdminOnly": "Only a super admin can change the server’s identity and security settings.",
    "superAdminOnlyTitle": "Super admin required",
    "title": "Server settings",
    "translationsCard": {
      "body": "Reword anything in Adminium, choose which languages people can pick, and add your own.",
      "cta": "Open translations",
      "heading": "Languages & translations"
    },
    "listsCard": {
      "body": "The answers a column accepts — countries, stages, departments — named once and used from anywhere.",
      "cta": "Open lists",
      "heading": "Lists"
    },
    "documentsCard": {
      "heading": "Document mappings",
      "body": "Say which table an invoice, a receipt or a statement is drawn from, what draws it, and who it is emailed to.",
      "cta": "Open document mappings"
    },
    "mapsCard": {
      "heading": "Maps",
      "body": "Whether maps are shown, which servers are asked, and what each of them learns.",
      "cta": "Open maps"
    },
    "paymentsCard": {
      "heading": "Payments",
      "body": "Let customers pay what they owe: pay links, a pay page, Stripe and PayPal, and ways to pay by hand.",
      "cta": "Open payments"
    },
    "localDatabases": {
      "heading": "Connections",
      "subtitle": "Databases this installation reads and writes.",
      "label": "Allow databases on this server",
      "help": "Lets connections reach databases running on this same server, like {example}. Only for databases you set up here.",
      "alwaysHere": "This server already reaches databases on this machine, so this switch changes nothing here.",
      "lockedHosts": "The operator allows only these hosts:",
      "lockedNone": "The operator allows no databases on this server.",
      "turnedOn": "Turned on by {name}, {date}",
      "password": "Your password, to switch it on",
      "switchOn": "Switch it on",
      "wrongPassword": "That is not your password.",
      "lockedRefused": "The server’s operator has locked this off.",
      "failed": "The switch could not be changed. Try again."
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://user:password@host:5432/database — mysql:// and sqlite: work too.",
      "incomplete": "Add host and database, e.g. postgres://user@host:5432/db",
      "invalidScheme": "Unrecognized scheme — expected postgres://, mysql://, mariadb:// or sqlite:",
      "label": "Connection string",
      "quickFill": "Quick fill:"
    },
    "engine": {
      "label": "Database engine",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "Database",
      "host": "Host",
      "password": "Password",
      "port": "Port",
      "preview": "Connection string preview:",
      "ssl": "SSL mode",
      "user": "User"
    },
    "file": {
      "columns": "columns",
      "detectedAs": "Detected: {format}",
      "dropHint": "SQL DDL / pg_dump, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django models, Adminium JSON",
      "dropTitle": "Drop your schema file here, or browse",
      "errorTitle": "Could not parse the file",
      "moreWarnings": "+{count} more warnings — the full list appears in the analyze step.",
      "parseFailed": "We could not parse that file. If auto-detect guessed wrong, pick the format explicitly and retry.",
      "parsing": "Reading uploaded schema file…",
      "pitch": "No database connection required — we parse your schema file and build the same dashboards.",
      "requestFailed": "Upload failed — check your connection and try again.",
      "tables": "tables",
      "unsupported": "That format is not recognized — SQL DDL, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, Django models and Adminium JSON are supported. Pick one explicitly and retry.",
      "warnings": "warnings"
    },
    "format": {
      "auto": "Auto-detect",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "Leave on auto-detect unless the detection gets it wrong.",
      "json": "Adminium JSON",
      "label": "Schema format",
      "prisma": "Prisma schema",
      "rails": "Rails schema.rb",
      "sequelize": "Sequelize models",
      "sql": "SQL DDL / pg_dump",
      "typeorm": "TypeORM entities"
    },
    "mode": {
      "dsn": "Connection string",
      "fields": "Individual fields",
      "file": "Schema file"
    },
    "modeLabel": "Source input mode",
    "name": "Connection name",
    "namePlaceholder": "Production Postgres",
    "readOnlyRole": {
      "body": "During setup Adminium reads schema metadata only — never your rows. We recommend a dedicated user with SELECT-only grants; you can decide where Adminium keeps its own tables in the meta-storage step.",
      "title": "Use a read-only role"
    },
    "sqlite": {
      "file": "Database file path",
      "helper": "SQLite is a file, not a server — give the absolute path on the machine running Adminium."
    },
    "subtitle": "Point Adminium at a database and we'll generate an admin dashboard from its schema.",
    "title": "Connect your database"
  },
  "storage": {
    "actionFailed": "That did not work",
    "add": "Add a destination",
    "availableOnDisk": "{size} available on this disk",
    "default": "Default",
    "defaultBlockedByDisabled": "A disabled destination cannot be the default. Enable it first.",
    "delete": {
      "blockedBody": "{name} still holds {count, plural, one {# file} other {# files}}. Move them to another destination first, then delete it.",
      "blockedTitle": "This destination still holds files",
      "body": "Adminium forgets {name} and its credential. Nothing stored in it is touched — the bucket or server itself is yours, and files still recorded against it will refuse the delete.",
      "confirm": "Delete destination",
      "title": "Delete this destination"
    },
    "deleteButton": "Delete",
    "disable": "Disable",
    "disabled": "Disabled",
    "driver": {
      "local": "A path on this machine",
      "s3": "S3-compatible bucket",
      "webdav": "WebDAV server"
    },
    "edit": "Edit",
    "editor": {
      "createTitle": "Add a destination",
      "editTitle": "Edit destination",
      "subtitle": "Adminium reads and writes through this destination on your behalf; it is infrastructure you control."
    },
    "enable": "Enable",
    "field": {
      "accessKeyId": "Access key ID",
      "bucket": "Bucket",
      "driver": "Kind",
      "driverLocked": "Changing the kind of a destination that already holds files would leave those files unreachable.",
      "endpoint": "Endpoint",
      "endpointDerived": "Leave empty for AWS itself — the endpoint follows from the region.",
      "name": "Name",
      "namePlaceholder": "Uploads bucket",
      "password": "Password",
      "pathStyle": "Path-style addressing",
      "pathStyleToggle": "Address the bucket as a path rather than a hostname",
      "prefix": "Prefix",
      "prefixHelper": "A folder inside the destination. Two destinations on one bucket that differ only here share the bucket without sharing a namespace.",
      "preset": "Provider",
      "presetHelper": "Fills in the endpoint, region and addressing style. Anything the provider cannot know about your account is left blank for you to type.",
      "publicBaseUrl": "Public base URL",
      "publicBaseUrlHelper": "Optional. Where these objects are readable without Adminium — a CDN in front of a public bucket. Used only when a column stores a link.",
      "region": "Region",
      "root": "Directory",
      "rootHelper": "An absolute path this server can write to — a mounted volume or a network share. Not the default directory, which is already the first entry in the list.",
      "secretAccessKey": "Secret access key",
      "secretKept": "A key is stored. Leave both fields blank to keep it; fill in both to replace it.",
      "url": "Collection URL",
      "urlHelper": "The collection Adminium writes into, as your server publishes it.",
      "username": "Username"
    },
    "fileCount": "{count, plural, one {# file} other {# files}}",
    "kind": {
      "archive": "Archived audit batches",
      "branding": "The server’s logo",
      "export": "Export artifacts",
      "import": "Uploaded CSVs and their error reports",
      "schema": "Imported schema files",
      "upload": "Files kept with records"
    },
    "list": {
      "subtitle": "New files go to the default destination. Existing files stay where they are until you move them.",
      "title": "Destinations"
    },
    "loadFailed": {
      "forbidden": "Changing where files are stored needs the “Manage storage” permission. Ask an administrator to grant it to one of your roles.",
      "title": "Destinations could not be loaded"
    },
    "localDisk": "This server's disk",
    "move": {
      "from": "From",
      "kinds": "Limit to",
      "kindsHelp": "Leave everything unticked to move all of them. Uploads are the files people attach; the rest are artifacts Adminium made.",
      "open": "Move files…",
      "start": "Start the move",
      "startedBody": "It runs in the background as job {jobId} and keeps going if you leave this page. The counts below change as files arrive — reload to see them.",
      "startedTitle": "The move has started",
      "subtitle": "Copies every file from one destination to another and then forgets the old copy. Downloads keep working throughout.",
      "title": "Move files",
      "to": "To"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO or another S3-compatible server",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "Save destination",
    "secret": {
      "partialBody": "Fill in both fields to replace the stored credential, or clear both to keep it. Saving one alone would quietly keep the old one.",
      "partialTitle": "Half a credential is not a credential"
    },
    "setDefault": "Set as default",
    "status": {
      "error": "Unreachable",
      "ok": "Reachable",
      "untested": "Not tested"
    },
    "subtitle": "Where this instance keeps uploaded files, exports and other stored bytes.",
    "test": {
      "button": "Test",
      "failed": "Could not reach this destination",
      "ok": "Reached in {ms}ms",
      "unreachable": "The test could not be run"
    },
    "title": "Storage",
    "usedBytes": "{size} used"
  },
  "tables": {
    "emptyBody": "This database has no tables yet. You can still continue — once you create tables, use Re-introspect on this connection to bring them in.",
    "emptyFileBody": "This schema file defines no tables. Go back and upload a different file, or continue anyway.",
    "emptyFilter": "No tables match your filter.",
    "emptyTitle": "No tables found",
    "highVolume": "high volume",
    "highVolumeNote": "Tables over 100,000 rows start unchecked — ops tables rarely belong in a dashboard.",
    "importNoCounts": "Schema files carry no row counts — the column shows — until a live database is connected.",
    "joinHidden": "{count} join/system tables are pre-hidden — they still power many-to-many relations.",
    "listLabel": "Includable tables",
    "pii": "PII",
    "search": "Filter tables…",
    "subtitle": "Choose which to include. You can change this anytime.",
    "title": "Choose your tables"
  },
  "test": {
    "errorTitle": "Connection failed",
    "hint": {
      "auth": "Authentication failed — check the user name and password in your DSN.",
      "hostUnreachable": "Host unreachable — check the hostname and port, and that the database accepts connections from this machine (allowlist our IPs).",
      "metaPlacement": "This source cannot host Adminium’s meta tables — continue with a separate meta database.",
      "permission": "The role connected but lacks schema-read privileges — grant USAGE on the schema to your introspection role.",
      "timeout": "The database did not answer in time — check network path and load, then retry.",
      "tls": "TLS negotiation failed — try sslmode=require, or upload the CA certificate your server expects.",
      "unknown": "Connection failed — verify the DSN and retry."
    },
    "log": {
      "connectFailed": "Connection failed.",
      "connected": "Connected ({latency} ms) · read-only introspection",
      "connecting": "Establishing secure connection…",
      "detected": "Detected {tables} tables · {columns} columns",
      "found": "Found {tables} tables · {columns} columns",
      "jobFailed": "Introspection failed.",
      "mapping": "Mapping column types → input widgets",
      "moreWarnings": "+{count} more parser warnings",
      "networkFailed": "Request failed — check your connection and retry.",
      "parsingFile": "Parsing {file}…",
      "piiDone": "PII scan complete — {count} columns masked by default",
      "piiDoneUnknown": "PII scan complete",
      "piiScan": "Scanning for PII columns…",
      "readingFile": "Reading uploaded schema file…",
      "readingSchema": "Reading schema: public",
      "ready": "Ready",
      "relations": "Detecting relations…",
      "handoff": "Connected through Supabase · read-only introspection"
    },
    "logLabel": "Introspection log",
    "retry": "Retry",
    "subtitle": "Introspecting tables, columns, and relationships. This takes a few seconds.",
    "title": "Analyzing your schema",
    "trust": "We only read your schema and data. Nothing is modified."
  },
  "title": "Studio",
  "wizard": {
    "back": "Back",
    "bridgeAppliedBody": "Handed over from adminium.dev by your browser — it went straight to this machine and was never uploaded. Check it below, then continue.",
    "bridgeAppliedTitle": "Connection string received",
    "bridgeFailedBody": "It has already been used or has expired. Paste your connection string below instead.",
    "bridgeFailedTitle": "That hand-off could not be used",
    "continue": "Continue",
    "persistFailed": "Could not save your table selection — retry.",
    "persistFailedTitle": "Save failed",
    "progress": "Setup progress",
    "startOver": {
      "action": "Start over",
      "body": "Everything entered here is cleared and the wizard returns to the first step.",
      "bodyCreated": "Everything entered here is cleared and the wizard returns to the first step. The connection Adminium already created is not deleted — it stays in Data connections.",
      "confirm": "Start over",
      "keep": "Keep going",
      "title": "Start this wizard over?"
    },
    "step": {
      "enrich": "Enrich",
      "generate": "Generate",
      "intent": "Intent",
      "meta": "Meta storage",
      "source": "Source",
      "tables": "Tables",
      "test": "Analyze",
      "finish": "Finish"
    },
    "title": "New connection"
  },
  "lists": {
    "addValue": "Add value",
    "andMore": "and {count} more",
    "builtin": "Built in",
    "builtinCount": "{count} values",
    "builtinSubtitle": "A list Adminium ships. It is the same on every server, and its names are written in each person’s own language.",
    "cancel": "Cancel",
    "close": "Close",
    "copiedFrom": "a copy of {key}",
    "copyTitle": "A copy of {name}",
    "create": "Create list",
    "delete": "Delete",
    "deleteBody": "The list goes. The values already stored in your rows stay exactly as they are — a list says what a form offers, not what a column holds.",
    "deleteTitle": "Delete {name}?",
    "edit": "Edit",
    "editSubtitle": "The answers a column with this list accepts, in the order a form offers them.",
    "editTitle": "Edit {name}",
    "emptyBody": "A list is a set of answers a column accepts.",
    "emptyTitle": "No lists yet",
    "errorUnknown": "That did not work. Try again.",
    "inUseBody": "Remove it from {columns} first.",
    "inUseNone": "Remove it from the columns that use it first.",
    "inUseTitle": "{name} is used by a column",
    "issueBlank": "One of the values is empty. Fill it in or remove the row.",
    "issueDuplicate": "\"{value}\" is in the list twice.",
    "issueEmpty": "A list needs at least one value.",
    "issueName": "Give the list a name.",
    "key": "Key",
    "keyFixed": "Rules name this list as",
    "keyHelper": "What rules and project files call this list. It cannot be changed later.",
    "labelAt": "Label {n}",
    "labelPlaceholder": "What people read",
    "makeCopy": "Make a copy I can edit",
    "moveDown": "Move {value} down",
    "moveUp": "Move {value} up",
    "name": "Name",
    "namePlaceholder": "Departments",
    "new": "New list",
    "removeValue": "Remove {value}",
    "save": "Save changes",
    "storeLabel": "Store the label instead",
    "storeLabelHelp": "A copy stores the code, e.g. DE. \"Store the label instead\" stores what it is called here, e.g. Germany — in this server’s language, from now on.",
    "subtitle": "The answers a column accepts, named once and used from anywhere.",
    "title": "Lists",
    "valueAt": "Value {n}",
    "valueCount": "{count} values",
    "values": "Values",
    "view": "View"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "Copy it now — you won't be able to see it again. Scoped to {summary}.",
      "bodyRevealable": "Copy it now — you can reveal it again from the list below. Scoped to {summary}.",
      "copied": "Copied",
      "copy": "Copy",
      "titleNamed": "{name} created"
    },
    "builder": {
      "auth": {
        "anon": "Anon",
        "authenticated": "Authenticated",
        "label": "Auth requirement",
        "service": "Service role"
      },
      "cancel": "Cancel",
      "columns": {
        "all": "All",
        "label": "Exposed columns",
        "none": "None"
      },
      "create": "Create endpoint",
      "delete": "Delete endpoint",
      "deleteRefused": "{count, plural, one {# key still uses} other {# keys still use}} this endpoint: {names}.",
      "filters": {
        "add": "Add",
        "empty": "No filters — every row of the source is reachable.",
        "label": "Default filters",
        "remove": "Remove filter",
        "value": "value"
      },
      "footer": {
        "applyFirst": "Apply or revert the edited definition first."
      },
      "methodUnsupported": "This source cannot support {method}: it has no primary key.",
      "methods": "Methods",
      "op": {
        "between": "between",
        "eq": "equals",
        "gt": "greater than",
        "gte": "at least",
        "ilike": "contains (any case)",
        "in": "in list",
        "is_null": "is empty",
        "like": "contains",
        "lt": "less than",
        "lte": "at most",
        "neq": "not equals",
        "not_null": "is not empty",
        "today": "is today",
        "fromToday": "from today on"
      },
      "paging": {
        "asc": "Asc",
        "defaultLimit": "Default limit",
        "desc": "Desc",
        "label": "Pagination & sorting",
        "maxLimit": "Max limit",
        "orderBy": "Order by"
      },
      "pane": {
        "apply": "Apply to form",
        "dirty": "edited — not applied",
        "format": "Format",
        "label": "Route definition, JSON",
        "more": "{first} (+{n} more)",
        "revert": "Revert",
        "synced": "synced with form",
        "title": "Route definition"
      },
      "rate": {
        "hour": "hour",
        "label": "Rate limit & response",
        "minute": "minute",
        "per": "Per",
        "requests": "Requests",
        "second": "second"
      },
      "refused": {
        "keys": "Saving this would break {count, plural, one {# key} other {# keys}}: {names}."
      },
      "route": "Route",
      "routePlaceholder": "customers",
      "routeRename": "Callers must switch to the new path.",
      "save": "Save changes",
      "shape": {
        "array": "Bare array",
        "label": "Response shape",
        "single": "Single object",
        "wrapped": "Wrapped in '{' data '}'"
      },
      "source": "Source table or view",
      "subtitle": "Configure it visually — Adminium writes the route definition for you",
      "titleEdit": "Edit endpoint",
      "titleNew": "New endpoint"
    },
    "connection": {
      "label": "Connection"
    },
    "create": "Create key",
    "endpoints": {
      "col": {
        "auth": "Auth",
        "methods": "Methods",
        "rate": "Rate limit",
        "route": "Route"
      },
      "custom": "CUSTOM",
      "edit": "Edit endpoint",
      "explore": "Explore API",
      "new": "New endpoint",
      "subtitle": "Generated from your schema. Keys are scoped to these.",
      "title": "Endpoints",
      "unavailable": "UNAVAILABLE"
    },
    "keys": {
      "col": {
        "access": "Access",
        "actions": "Actions",
        "key": "Key",
        "lastUsed": "Last used",
        "name": "Name"
      },
      "count": "{n, plural, one {# key} other {# keys}}",
      "empty": "No active keys. Create one to get started.",
      "hide": "Hide key",
      "kind": {
        "browser": "BROWSER",
        "server": "SERVER",
        "app": "PHONE APP"
      },
      "never": "Never",
      "reveal": "Reveal key",
      "revoke": "Revoke",
      "revokeConfirm": {
        "body": "Anything using this key stops working at once. This cannot be undone.",
        "confirm": "Revoke key",
        "prompt": "Type “{name}” to confirm",
        "title": "Revoke {name}?"
      },
      "revokeFailed": "That key could not be revoked. It is still active.",
      "title": "Active keys",
      "untitled": "Untitled key",
      "staffOnly": "Staff screen only",
      "staffOnlyHint": "Answers only on a screen where a staff member holding {role} is signed in.",
      "peak": "Peak {reads}/{writes}",
      "peakHint": "At its app's peak this key reads up to {reads} and writes up to {writes} a minute; each visitor gets a twelfth."
    },
    "method": {
      "BATCH": {
        "desc": "Bulk insert or upsert, up to 500 rows",
        "title": "Batch"
      },
      "DELETE": {
        "desc": "Remove a row by primary key",
        "title": "Delete"
      },
      "GET": {
        "desc": "List rows and fetch a single record",
        "title": "Read"
      },
      "PATCH": {
        "desc": "Partial update of a row by primary key",
        "title": "Update"
      },
      "POST": {
        "desc": "Insert a new row",
        "title": "Create"
      },
      "PUT": {
        "desc": "Replace a full row by primary key",
        "title": "Replace"
      }
    },
    "note": {
      "notRegistered": "The public API is not enabled on this server. Set ADMINIUM_PUBLIC_API_ORIGINS and restart — keys made here will work from then on.",
      "off": "The public API is switched off, so no key works right now.",
      "offLink": "Open Server settings"
    },
    "quick": {
      "body": "Authenticate requests with your key in the Authorization header.",
      "title": "Quick start"
    },
    "sheet": {
      "allMethods": "Select all methods",
      "app": {
        "label": "App",
        "none": "None"
      },
      "cancel": "Cancel",
      "clear": "Clear",
      "close": "Close",
      "count": "{permissions, plural, one {permission} other {permissions}} on {endpoints, plural, one {# endpoint} other {# endpoints}}",
      "deselectAll": "Deselect all",
      "edit": "Edit endpoint",
      "expires": {
        "d30": "30 days",
        "d90": "90 days",
        "label": "Expires",
        "never": "Never"
      },
      "filter": "Filter endpoints",
      "focusMeta": "{source} · {rows} rows · limit {limit}, order {order}",
      "focusMetaNoRows": "{source} · limit {limit}, order {order}",
      "footer": {
        "empty": "Select at least one method to create a key.",
        "more": "+{n} more",
        "refused": "This key cannot be created yet: {issue}",
        "summary": "This key will be able to call {paths}"
      },
      "kind": {
        "browser": "Browser",
        "label": "Used from",
        "server": "Server"
      },
      "layout": {
        "label": "Layout",
        "list": "List",
        "panes": "Panes"
      },
      "name": {
        "label": "Key name",
        "placeholder": "e.g. Orders sync worker"
      },
      "newEndpoint": "New endpoint",
      "readOnly": "Read-only preset",
      "rowMeta": "{source} · {rows} rows",
      "rowMetaNoRows": "{source}",
      "selectAll": "Select all",
      "selectAllShort": "Select all",
      "submit": "Create key",
      "subtitle": "Pick the endpoints and methods this key may call",
      "title": "Create API key",
      "toggleAll": "Toggle all methods",
      "unsupported": "{count, plural, one {{methods} is not exposed on this route. Edit the endpoint to enable it.} other {{methods} are not exposed on this route. Edit the endpoint to enable them.}}"
    },
    "stats": {
      "endpoints": "Endpoints",
      "keys": "Active keys",
      "requests": "Requests · 24h"
    },
    "subtitle": "Manage programmatic access to your server",
    "summary": "{endpoints, plural, one {# endpoint} other {# endpoints}} · {methods, plural, one {# method} other {# methods}}",
    "title": "API keys & tokens"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} isn’t available right now.",
      "body": "Please try again later."
    },
    "staff": {
      "appOff": "{app} is switched off for now.",
      "sideOff": "The staff screens of {app} are switched off.",
      "advice": "Ask your manager to switch it on in {app} → Settings.",
      "signOut": "Sign out",
      "noAccess": "This account can’t open {app}.",
      "noAccessAdvice": "Ask your manager for a role that opens {app}.",
      "partsOff": "Nothing in {app} is switched on for you.",
      "partsOffAdvice": "Every role you hold belongs to a part of {app} that is switched off. Ask your manager to switch it on, or for another role."
    },
    "notFound": {
      "title": "Page not found",
      "body": "There’s nothing at this address. Check the link and try again."
    },
    "moved": {
      "one": "{app} is installed on {database}.",
      "other": "{app} is installed on other databases.",
      "body": "This address belonged to a copy that has been taken away.",
      "open": "Open {app} on {database}",
      "hidden": "{app} has moved.",
      "signIn": "This address moved; sign in to see where.",
      "signInLink": "Sign in",
      "noCopy": "This address moved to a copy this account can’t open.",
      "guest": "This address has moved."
    },
    "hidden": {
      "title": "This page is unavailable."
    }
  },
  "appSettings": {
    "notInstalled": "This app is not installed",
    "backToApps": "Back to apps",
    "statusDisabled": "Disabled",
    "statusUpdate": "Update available · {version}",
    "statusActive": "Active",
    "version": "Version {version} · by {publisher}",
    "open": "Open the app",
    "upToDate": "Up to date",
    "update": "Update",
    "saveFailed": "The change was not saved",
    "screens": "Sets of screens",
    "sideStaff": "Staff screens",
    "sideCustomer": "Customer screens",
    "sideAppOff": "The whole app is switched off.",
    "staffOnHelp": "Your team signs in here with their own accounts.",
    "customerOnHelp": "Customers use these pages. They are public.",
    "staffOffHelp": "These screens are not served. Nothing was deleted.",
    "customerOffHelp": "Customers see “not available”. Nothing was deleted.",
    "sideSwitch": "{side}, on or off",
    "on": "On",
    "off": "Off",
    "whereItLives": "Where it lives",
    "ownAddress": "On its own address",
    "insideDashboard": "Inside the dashboard",
    "copyAddress": "Copy address",
    "copied": "Copied",
    "copy": "Copy",
    "addDomain": "Add a domain",
    "preview": "Preview",
    "domainField": "Domain",
    "addDomainSave": "Add",
    "data": "Data",
    "noTables": "This app uses no tables.",
    "rows": "{count, plural, one {# row} other {# rows}}",
    "activity": {
      "staged": "Uploaded by {actor}",
      "installed": "Installed by {actor}",
      "updated": "Updated by {actor}",
      "disabled": "Switched off by {actor}",
      "enabled": "Switched on by {actor}",
      "settings": "Settings changed by {actor}",
      "domains": "Domains changed by {actor}",
      "instances": "Instances changed by {actor}",
      "renamed": "Tables renamed by {actor}",
      "title": "Activity",
      "none": "Nothing yet.",
      "sampleAdded": "Sample data added by {actor}",
      "sampleRemoved": "Sample data removed by {actor}",
      "addOn": "{name} set up by {actor}",
      "addOnUnnamed": "An add-on set up by {actor}",
      "installFailed": "An install by {actor} did not finish",
      "updateFailed": "An update by {actor} did not finish",
      "other": "Changed by {actor}"
    },
    "danger": "Danger zone",
    "disabledNote": "The app is switched off. Enable brings back exactly what was there.",
    "disableNote": "Hides the app everywhere and stops its endpoints. Nothing is deleted.",
    "enable": "Enable",
    "disable": "Disable",
    "uninstallNote": "Removes the app’s files and pages. Keeps the tables and data.",
    "uninstall": "Uninstall",
    "disableTitle": "Disable {app}?",
    "close": "Close",
    "nothingDeleted": "Nothing is deleted.",
    "enableBrings": "Enable brings back exactly what was there.",
    "cancel": "Cancel",
    "disableLine1": "Its section is hidden for everyone.",
    "disableLine2": "Its screens and its own endpoints stop answering.",
    "disableLine3": "The tables, records and settings stay as they are.",
    "crumb": "Apps",
    "sampleLedger": "Adminium’s list of sample records",
    "customerApiOff": "These pages open, but they cannot read or save anything: the public API is switched off. Switch it on under Studio › API keys.",
    "customerNoAccess": "These pages open, but they cannot read or save anything: the app was installed without its public access. Update the app and allow it.",
    "phone": "Phone app",
    "phoneLine": "This app has a phone app for customers. Adminium serves it to nobody: it runs on a phone, and reaches what guests may reach with a key of its own. Switching the customer screens off stops it too.",
    "phoneBuild": "A phone app built for a store needs two things from this server: its address as a phone reaches it, and the app’s “phone app” key.",
    "phoneKeys": "Open API keys"
  },
  "uninstall": {
    "files": "The app’s files",
    "pages": "{count, plural, one {# page} other {# pages}}",
    "keys": "{count, plural, one {Its browser key} other {Its # browser keys}}",
    "settings": "Its settings",
    "instance": "The look and languages it applied, put back as they were",
    "instanceLocked": "It changed the look and languages of the whole server. Putting them back needs the permission to change the server’s settings: ask someone who has it to uninstall this app.",
    "hosts": "{count, plural, one {Its domain} other {Its # domains}}",
    "tables": "{count, plural, one {# table and every record in it} other {# tables and every record in them}}",
    "editedPages": "Pages you edited stay as ordinary pages",
    "audit": "Its entries in the audit log",
    "title": "Uninstall {app}?",
    "close": "Close",
    "planFailed": "What would be removed could not be read",
    "removed": "Removed",
    "kept": "Kept",
    "roleCascade": "Removing this role takes it from {members, plural, one {# person} other {# people}} and deletes {keys, plural, one {# API key} other {# API keys}} bound to it. Those keys stop working at once.",
    "dropTitle": "Also delete its tables and data",
    "dropBody": "{count, plural, one {Deletes the # table it made and every record in it.} other {Deletes the # tables it made and every record in them.}} This cannot be undone.",
    "typeKey": "Type the app’s key {key} to confirm.",
    "failed": "The app was not uninstalled",
    "cancel": "Cancel",
    "confirmDrop": "Uninstall and delete data",
    "confirm": "Uninstall",
    "rules": "{count, plural, one {Its column rule} other {Its # column rules}}",
    "sharedTables": "{app} also uses {count, plural, one {# table} other {# tables}}, never deleted: {tables}",
    "sharedSample": "Its sample rows in the shared tables stay. Remove the sample data first to take them out."
  },
  "sampleData": {
    "title": "Sample data",
    "add": "Add sample data",
    "installNote": "a few example records in the app’s tables, so there is something to try it with. You can remove it in one click.",
    "installAddOns": "An add-on installed with it gets its own sample data too, where it has some. An add-on that was already here is left as it is: you can add its sample data under Add-ons.",
    "remove": "Remove sample data",
    "keptNotice": "{count, plural, one {# sample record stays: your own records use it, or you changed it.} other {# sample records stay: your own records use them, or you changed them.}}",
    "notLoaded": "Not loaded",
    "loadedCount": "Loaded · {count, plural, one {# record} other {# records}}",
    "loaded": "Loaded · {count, plural, one {# record} other {# records}} · {date}",
    "addSubtitle": "Into {connection}",
    "close": "Close",
    "addBodyNoConnection": "A few example records in the app’s tables. Nothing else is touched.",
    "addBody": "A few example records in the app’s tables. Nothing else in {connection} is touched.",
    "images": "Images, added to Files",
    "total": "Total",
    "records": "{count, plural, one {# record} other {# records}}",
    "none": "This app ships no sample data",
    "adding": "Adding sample data",
    "addFailed": "The sample data was not added",
    "addFailedBody": "The sample data was not added. Nothing was written.",
    "cancel": "Cancel",
    "removeSubtitle": "{count, plural, one {# record added on {date}} other {# records added on {date}}}",
    "removeBody": "Adminium kept a list of every record it added, so it takes out exactly those.",
    "planFailed": "What would be removed could not be read",
    "removes": "Removes",
    "kept": "Kept",
    "usedBy": "{count, plural, one {used by # of your own records} other {used by # of your own records}}",
    "keepChanged": "Keep the ones I changed",
    "changedList": "{count, plural, one {# sample record you edited: {names}.} other {# sample records you edited: {names}.}}",
    "removeFailed": "The sample data was not removed",
    "removeConfirm": "Remove",
    "banner": "Sample data is loaded",
    "bannerRemove": "Remove it",
    "addOnAddBody": "A few example records in the add-on’s own tables. Nothing else is touched.",
    "addOnNone": "This add-on ships no sample data"
  },
  "appPublicAccess": {
    "title": "Public access",
    "intro": "The app’s customer screens need to:",
    "availability": "Read free or full times of {table}",
    "claim": "Look up their own {table} by {fields}",
    "claimByLink": "Look up their own {table} through a link sent to them",
    "create": "Add to {table}",
    "update": "Change {table}",
    "read": "Read {table}",
    "later": "arrives in a later release",
    "allow": "Allow this public access",
    "helper": "You can narrow it later on the API keys page.",
    "cannotGrant": "Only someone who may manage API keys can allow it, so the app installs without it.",
    "opensWithoutStaff": "Let anyone with a link open what the {key} key reads, with no staff member signed in",
    "warning": {
      "apiOff": "The public API is switched off, so none of this answers until it is on.",
      "originSelf": "The allowed origins do not include “self”, so the app’s own pages on this server cannot call it.",
      "timeZone": "This database has no time zone set, which the public API needs for dates and times.",
      "noEmail": "Email is not set up, so guests will not be sent a confirmation.",
      "noEmailSignIn": "Email is not set up, so nobody can be sent a sign-in link.",
      "noPublicAddress": "This app has no public address, so no sign-in link can be sent. Map a domain to its customer side, or set the server’s public address.",
      "currency": "This database has no currency set, so the app’s money shows in US dollars on the dashboard and with no currency in its emails. Set one under Studio › Connections › Regional settings."
    },
    "createConfirmed": "Add to {table}, and get a confirmation email",
    "phoneKey": "Give the app’s phone app a key of its own, for what guests may already reach. It works from a phone app, never from a web page."
  },
  "addOnNeeded": {
    "appDisabled": "Switched off — it still needs it",
    "appInstalling": "Its install has not finished — it still needs it",
    "close": "Close",
    "confirm": {
      "switchOff": "Switch it off anyway",
      "uninstall": "Uninstall anyway"
    },
    "lead": {
      "feature": "{app}’s {features} will switch off.",
      "switchOff": "{addOn} can’t be switched off for {app}. {app} needs it.",
      "uninstall": "{addOn} can’t be uninstalled. {count, plural, one {{apps} needs it.} other {{apps} need it.}}"
    },
    "note": {
      "feature": "The rest of {apps} works without it.",
      "switchOff": "To switch it off, uninstall {app} first.",
      "uninstall": "To uninstall it, uninstall {apps} first."
    },
    "openApp": "Open {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "Switch off for {app}",
      "switchOffAsk": "Switch off for {app}?",
      "uninstall": "Uninstall {addOn}",
      "uninstallAsk": "Uninstall {addOn}?"
    },
    "useFeature": "{app} (Needed for: {features})",
    "useRequired": "{app} (Required)",
    "useSuggested": "{app} (Suggested)",
    "usedBy": "Used by",
    "usedByLine": "Used by {apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "Also used by {apps}",
    "block": {
      "download": "Download {addOn} first: it is in the add-on catalogue, not on this server yet.",
      "noVersion": "{app} needs {addOn} {version}, and no such version is available here.",
      "problem": "{addOn} can’t be installed with {app}. Its row says why.",
      "tooOld": "{app} needs {addOn} {version}.",
      "unavailable": "{app} needs {addOn}, which isn’t available here.",
      "untick": "{addOn} can’t be used with {app} here. Untick it to install {app} without it."
    },
    "card": {
      "connect": "Connect",
      "connected": "{addOn} connected to {app}",
      "consentConnect": "It will be connected to {app}.",
      "featureOff": "{features} is off: its pages are not in the sidebar until {addOn} is installed and connected.",
      "install": "Install",
      "installed": "{addOn} installed and connected to {app}",
      "metaAbsent": "Not installed · v{version} · {source}",
      "metaInstalled": "Installed · v{version} · {source}",
      "metaOld": "Installed · v{version}",
      "metaUnavailable": "Not installed · {source}",
      "notConnected": "Not connected to {app}",
      "openSettings": "Open its settings"
    },
    "done": {
      "installed": "Also installed: {names}. {count, plural, one {Its settings are} other {Their settings are}} under {addOns}.",
      "updated": "Also updated: {names}. {count, plural, one {Its settings are} other {Their settings are}} under {addOns}."
    },
    "download": "Download it",
    "downloading": "Downloading… {pct}%",
    "grant": "{roles} will be able to change its settings, which every app it serves shares.",
    "howTo": "How to add an add-on",
    "intro": "{app} works with {count, plural, one {this add-on} other {these add-ons}}.",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} needs {version} or later",
    "needsRange": "{app} needs {range}",
    "orLater": "{version} or later",
    "pill": {
      "feature": "Needed for: {features}",
      "required": "Required",
      "suggested": "Suggested"
    },
    "plan": {
      "creates": "Creates {count, plural, one {# table} other {# tables}} in {connection}: {tables}"
    },
    "running": {
      "attach": "Connecting {addOn}",
      "connected": "connected",
      "install": "Installing {addOn}",
      "update": "Updating {addOn}"
    },
    "shared": "Add-ons are shared. Any other app you install can use them too.",
    "source": {
      "bundled": "Comes with Adminium",
      "catalog": "From the add-on catalogue",
      "none": "Doesn’t come with this Adminium, and the add-on catalogue has no version it can use",
      "off": "Doesn’t come with this Adminium, and the add-on catalogue is off",
      "upload": "Uploaded to this Adminium"
    },
    "status": {
      "attached": "Already connected to {app}",
      "downloadFirst": "Will be installed, once it is downloaded from the add-on catalogue",
      "tooOld": "Installed v{installed} — {need}",
      "unavailable": "{addOn} isn’t available on this Adminium",
      "willConnect": "Installed · v{version} · will be connected to {app}",
      "willInstall": "Will be installed",
      "wontConnect": "Installed · v{version} · won’t be connected"
    },
    "stopped": {
      "atAddOns": "Installing the add-ons it needs failed, so nothing after that ran."
    },
    "title": "Add-ons",
    "uninstall": {
      "kept": "{addOn} stays installed. Uninstall it from Add-ons if nothing else uses it.",
      "link": "Its link to {addOn}"
    },
    "updateToo": "Update it too",
    "roleTables": {
      "summary": "{app}’s roles get {count, plural, one {# of its tables} other {# of its tables}}. See what they read and change.",
      "unchecked": "{addOn} isn’t on this server yet, so this is what {app} asks for. The add-on may allow less.",
      "everyColumn": "every column",
      "reads": "Reads {columns}",
      "readsAll": "Reads every column",
      "changes": "Changes {columns}",
      "changesAll": "Changes every column",
      "adds": "Adds rows, filling in {columns}",
      "addsAll": "Adds rows, filling in any column",
      "notOffered": "Not given: {addOn} shares this table with no app.",
      "keptBack": "Not given: {addOn} keeps this table to itself.",
      "unknown": "Not given: {addOn} has no such table or column.",
      "allowsLess": "Not given: {addOn} allows less than this.",
      "notGiven": "Asked for, not given: {what}",
      "wider": "New in this version: {what}",
      "updateTitle": "Roles get more of add-ons’ tables",
      "updateBody": "This version lets these roles do more with tables that belong to add-ons. Updating allows it.",
      "action": {
        "read": "read",
        "create": "add rows",
        "update": "change rows",
        "readPii": "see personal details",
        "delete": "remove rows"
      },
      "keyShown": "A read also shows each row’s key. A link to another row is shown only where it is listed.",
      "othersTitle": "Apps’ roles get more of an add-on’s tables",
      "othersBody": "The add-on’s new version lets these roles do more with its tables. Going ahead allows it.",
      "appRoles": "{app}’s roles",
      "seesPii": "Sees personal details in what it reads",
      "removes": "Removes rows"
    }
  },
  "featurePage": {
    "ask": "Someone who manages apps can install it.",
    "body": "This page works only with {count, plural, one {an add-on} other {add-ons}} this app does not have here yet, so it is not in the sidebar. It comes back once {count, plural, one {it is} other {they are}} installed and connected to the app.",
    "open": "Open the app’s settings",
    "title": "{page} needs an add-on"
  },
  "appParts": {
    "title": "Parts",
    "help": "Switch off the parts this business does not use. A part that is off has no pages, rules or roles; its records stay.",
    "onePage": "1 page",
    "pages": "{n} pages",
    "oneRule": "1 rule on",
    "rules": "{n} rules on",
    "roles": "Roles: {roles}",
    "leftOut": "Not set up yet. Connect {addOns} under Add-ons and it is put in.",
    "waiting": "Off until {addOns} is connected, under Add-ons.",
    "always": "Always on",
    "needs": "Needs an add-on",
    "switch": "{part}, on or off",
    "on": "On",
    "off": "Off",
    "dialogClose": "Close",
    "cancel": "Cancel",
    "onDialog": {
      "title": "Switch on {part}?",
      "back": "Its pages, rules and roles are back at once. No update and no restart is needed.",
      "noCatchUp": "Nothing that happened while it was off is caught up: its rules did not run, and they will not run now for what was missed.",
      "confirm": "Switch on"
    },
    "offDialog": {
      "title": "Switch off {part}?",
      "stops": "Its pages leave the menu, its rules stop and its roles give nothing until it is switched on again.",
      "stays": "Its records stay. A role of another part that reads them still does.",
      "open": "Open in it right now:",
      "openRows": "{n} not finished in {table}",
      "oneRule": "1 rule that is on will stop",
      "rules": "{n} rules that are on will stop",
      "oneStranded": "1 person will have nothing switched on for them",
      "stranded": "{n} people will have nothing switched on for them",
      "nothingOpen": "Nothing is open in it right now.",
      "confirm": "Switch off"
    },
    "installHelp": "Choose the parts of {app} to start with. Any of them can be switched on or off later, in the app’s settings.",
    "installTick": "Start with {part}",
    "installAlways": "always on",
    "installWaiting": "Waiting for the {addOns} add-on.",
    "installCount": "{count, plural, one {# part.} other {# parts.}}",
    "installCountFixed": "{count, plural, one {# part.} other {# parts.}} {fixed} {always, plural, one {is} other {are}} always part of it.",
    "groupAddOn": "add-on",
    "groupTicked": "Ticked under Add-ons: the parts below come with it.",
    "groupWaiting": "Not ticked under Add-ons: the parts below wait for it. Tick it there, or connect it later and they are put in.",
    "groupConnected": "Connected: the parts below work with it.",
    "groupNotConnected": "Not connected: the parts below wait for it. Connect it under Add-ons and they are put in.",
    "installStranded": "{roles} {count, plural, one {is} other {are}} left with nothing to open with these parts.",
    "willMake": "Will make",
    "willMakeCounts": "{tables, plural, one {# table} other {# tables}}, {roles, plural, one {# role} other {# roles}}, {rules, plural, one {# rule} other {# rules}}"
  },
  "installMaps": {
    "title": "Maps",
    "tick": "Show maps (uses OpenFreeMap)",
    "note": "each person’s browser fetches the map’s pictures from the map server. It learns which area is looked at, and nothing about your records. This is one switch for every app here.",
    "tickHost": "Show maps (uses {host})"
  },
  "settingsMaps": {
    "title": "Maps",
    "subtitle": "Whether maps are shown, and which servers are asked.",
    "saveFailed": "This could not be saved. Try again.",
    "loadFailed": "These settings could not be read. Reload the page.",
    "reload": {
      "title": "Maps are on. Reload to see them.",
      "body": "A page that was open while maps were off may not ask the map server. Reload it, here and in other open tabs.",
      "cta": "Reload this page"
    },
    "maps": {
      "heading": "Show maps",
      "sees": "A map is drawn from pictures of the part of the world on screen. Each staff member’s browser fetches them from the map server, which learns that person’s internet address and the area they looked at. It is never sent a record, a name or where your pins are.",
      "server": "Map server: {host}. Set by whoever runs this server, with ADMINIUM_MAP_SERVER. It cannot be changed here.",
      "serverNone": "Map server: none.",
      "off": "With maps off, a list of the same places is shown where a map would be, and no outside server is asked.",
      "whyDesktop": "The desktop app works without the internet and shows no outside map. A list is shown where a map would be.",
      "whyEnvOff": "Whoever runs this server switched maps off for it (ADMINIUM_MAP_SERVER=off), so this switch does nothing."
    },
    "routes": {
      "heading": "Routes along roads",
      "sees": "While this is on, this server asks the routing server for the way between a route’s stops, and sends it the stops’ positions in order. It learns this server’s address, never a staff member’s, a name or a record.",
      "server": "Routing server: {host}. Set by whoever runs this server, with ADMINIUM_ROUTING_SERVER.",
      "serverNone": "Routing server: none.",
      "off": "With this off, distances are straight lines worked out on this server and marked “about”. Nothing is asked outside.",
      "whyEnvOff": "Whoever runs this server switched the routing server off (ADMINIUM_ROUTING_SERVER=off, or all outside calls with ADMINIUM_NETWORK_FEATURES=off), so this switch does nothing."
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "Connects to Stripe",
      "connectsPaypal": "Connects to PayPal",
      "connectsSquare": "Connects to Square",
      "notLoaded": "This add-on did not load, so its keys cannot be checked.",
      "notLoadedBody": "A payment service loads only from a package Adminium can vouch for: one this build bundles, or one downloaded from the catalogue.",
      "paypalOnce": "PayPal shows once: through this card, not on the Stripe page.",
      "fixAddressFirst": "Fix the address above first: online payments stay off until then.",
      "readersOnly": "For card readers at your counter. Save its keys here, then pair each reader in Card readers, in test or live mode."
    },
    "reach": {
      "badge": {
        "networkOff": "Works offline",
        "thisComputer": "This computer only",
        "notSet": "Not set",
        "private": "Private network",
        "https": "Needs https",
        "proxy": "Proxy setting",
        "reachable": "Reachable"
      },
      "problem": {
        "networkOff": "This server is set to work without the internet, so it cannot take online payments.",
        "thisComputer": "This server runs on this computer only. Customers cannot reach it.",
        "notSet": "This server has no public address yet.",
        "private": "Only people on your own network can reach this address.",
        "https": "Pay pages need https. Put this server behind HTTPS first.",
        "proxy": "This server is behind a proxy that hides your customers' addresses. Turn on ADMINIUM_TRUST_PROXY."
      },
      "fix": {
        "networkOff": "Set ADMINIUM_NETWORK_FEATURES=on on the server, restart it, then check again.",
        "thisComputer": "Run Adminium on a server with a public https address, then set up payments there.",
        "notSet": "Add the address people use to open this server. It is “Address in email links” in the Senders card.",
        "private": "Give this server a public https address, and set it as “Address in email links” in Senders.",
        "https": "When HTTPS works, change the address in Senders to the https one.",
        "proxy": "Set ADMINIUM_TRUST_PROXY=on on the server, restart it, then check again."
      },
      "heading": "Can customers reach this server?",
      "ok": "Customers can reach this server.",
      "address": "This server's public address:",
      "change": "Change",
      "current": "Current value",
      "notSetValue": "not set",
      "still": "Still works here: ways to pay by hand, recording payments, the card-terminal record.",
      "setAddress": "Set the address",
      "checkAgain": "Check again",
      "portTitle": "The address has a port",
      "portBody": "PayPal only sends webhooks to port 443. Use an address without a port.",
      "fixLabel": "Fix:"
    },
    "step": {
      "paypal": {
        "testKey": "Sandbox app",
        "testWebhook": "Sandbox webhook",
        "liveKey": "Live app"
      },
      "path": "Choose how to make your Stripe key",
      "testKey": "Test key",
      "testWebhook": "Test webhook",
      "testPayment": "Send a test payment",
      "liveKey": "Live key",
      "liveWebhook": "Live webhook",
      "livePayment": "First live payment arrived"
    },
    "field": {
      "testKey": "Test key",
      "liveKey": "Live key",
      "signingSecret": "Signing secret",
      "clientId": "Client id",
      "secret": "Secret",
      "webhookId": "Webhook ID",
      "testKeyPrompt": "Paste the key that starts with rk_test_",
      "liveKeyPrompt": "Paste the key that starts with rk_live_",
      "signingSecretPrompt": "Paste the signing secret from the endpoint's page in Stripe. It starts with whsec_.",
      "webhookIdPrompt": "PayPal shows it on the webhook’s page. Adminium needs it to check that a message really came from PayPal.",
      "savedWhen": "Saved {when}",
      "replace": "Replace",
      "save": "Save",
      "checkAndSave": "Check and save",
      "cancel": "Cancel",
      "notSet": "Not set",
      "saving": "Saving…",
      "checking": "Checking with {provider}…"
    },
    "refused": {
      "secretKey": "This is a secret key (sk_). Stripe asks plugins not to use them. Make a restricted key instead.",
      "publishableKey": "This is a publishable key (pk_). Paste the restricted key (rk_) instead.",
      "webhookSecretInKey": "This is a webhook secret (whsec_). It goes in the webhook card below.",
      "keyInSecret": "This is a key, not a signing secret. Paste the secret that starts with whsec_ from the endpoint’s page.",
      "liveInTest": "This is a live key. This field is for the test key.",
      "testInLive": "This is a test key. This field is for the live key.",
      "notRestricted": "This is not a restricted key. It starts with rk_test_ or rk_live_.",
      "notSigningSecret": "This is not a signing secret. It starts with whsec_.",
      "hasSpaces": "There is a space or a line break inside what you pasted. Paste one value only.",
      "empty": "Paste a value first.",
      "networkOff": "This server is set to work without the internet, so no payment service can be connected.",
      "desktop": "The desktop app takes payments by hand only: customers cannot reach this computer."
    },
    "error": {
      "unknown": "That did not work. Try again."
    },
    "copied": "Copied",
    "copy": "Copy",
    "check": {
      "missing": "{provider} says this key is missing: {list}. Edit the key in {provider} and paste it again.",
      "ok": "{provider} accepted this key. Checked {when}.",
      "failed": "{provider} could not check this key.",
      "again": "Check",
      "liveInTest": "This key is for live payments, and this field is for the test key.",
      "testInLive": "This key is for test payments, and this field is for the live key."
    },
    "webhook": {
      "noAddress": "This server needs a public address first.",
      "copyAddress": "Copy the webhook address",
      "events": "Tick these events in {provider}",
      "copyEvent": "Copy {event}",
      "snapshot": "Choose the Snapshot payload.",
      "stripeListen": "The secret that stripe listen prints is a different one.",
      "arrived": "The first event arrived {when}, checked.",
      "noLiveEvent": "No live event has arrived yet.",
      "nothing": "Nothing has reached this address yet. If you made the endpoint, check that your proxy lets it through.",
      "last": "Last event {when}, checked.",
      "badLive": "{count, plural, one {# event} other {# events}} arrived in the last hour but the signature did not match. Is this the secret from the endpoint page, for live mode?",
      "badTest": "{count, plural, one {# event} other {# events}} arrived in the last hour but the signature did not match. Is this the secret from the endpoint page, for test mode?",
      "caught": "Adminium found a payment {when} that no webhook had announced. The webhook is not reaching this server.",
      "slowed": "Adminium checks {provider} less often this month: it has used half of the reads {provider} allows.",
      "moved": "The webhook address changed. Update it at {provider}:",
      "headingTestStripe": "Test webhook (Stripe calls it a webhook endpoint)",
      "headingLiveStripe": "Live webhook (Stripe calls it a webhook endpoint)",
      "headingTest": "Test webhook",
      "headingLive": "Live webhook",
      "headingSandbox": "Sandbox webhook",
      "addressTest": "Test webhook address",
      "addressLive": "Live webhook address",
      "addressSandbox": "Sandbox webhook address"
    },
    "mode": {
      "test": "Test",
      "live": "Live"
    },
    "access": {
      "sessionsWrite": "Start a payment and end one that is no longer needed",
      "sessionsRead": "See how a payment ended",
      "intentsRead": "See the amount taken",
      "refundsWrite": "Give refunds (in Stripe this access also allows changing charges)",
      "eventsRead": "Catch a payment whose webhook went missing",
      "disputesRead": "Show disputes",
      "methodsRead": "See which ways to pay you switched on",
      "accountRead": "Show which Stripe account the key belongs to",
      "webhooksRead": "Check your live webhook",
      "heading": "The access the key needs",
      "note": "Both ways give the key exactly this. Leave everything else at None.",
      "access": "Access",
      "why": "Why",
      "where": "Where in Stripe",
      "optional": "(optional)"
    },
    "path": {
      "app": {
        "step1": "Install Node.js 22 or later",
        "step2": "Install the Stripe CLI",
        "title": "With your own Stripe App (the way Stripe recommends)",
        "desc": "You upload a small app to your own Stripe account once, using the Stripe command-line tool. It makes a key with exactly the access below.",
        "download": "Download the app template",
        "note": "Upload once in your test account and once in your live account.",
        "create": "Run {command} and answer its questions with anything",
        "copy": "Copy {file} from the template you downloaded into the {folder} folder, replacing the one there",
        "upload": "Run {first}, then {second}",
        "install": "Install the app in the Stripe dashboard, open View API keys and copy the key that starts with {prefix}"
      },
      "hand": {
        "step1": "In the Stripe dashboard, open Developers → API keys",
        "step2": "Choose “Create restricted key”",
        "step3": "Name it Adminium",
        "step4": "Set the access in the list below. Leave everything else at None.",
        "step5": "Create the key and copy it",
        "title": "By hand in the Stripe dashboard (no terminal)",
        "desc": "Make a restricted key yourself with the access below. Stripe prefers the app, but this works too."
      }
    },
    "alarm": {
      "refused": "{provider} refused the key. It may have been revoked, or the app uninstalled.",
      "permission": "{provider} refused the key: it is missing a permission.",
      "paused": "Payments are paused until a working key is saved.",
      "account": "The {provider} account changed from {from} to {to} {when}, by {by}.",
      "bank": "The bank details for bank transfers changed {when}, by {by}.",
      "address": "Your pay address changed from {from} to {to} {when}, by {by}. Update the webhook address at Stripe and PayPal.",
      "heading": "Where the money goes changed",
      "emailed": "Everyone who manages payments was emailed.",
      "gotIt": "Got it"
    },
    "stop": {
      "label": "Stop new payments",
      "desc": "No new payments start. Adminium keeps the key to finish waiting payments and to give refunds.",
      "confirmTitle": "Stop new payments?",
      "confirmBody": "Customers cannot start a payment with {service} until you turn this off again. Payments already on their way still finish, and refunds still work.",
      "cancel": "Keep taking payments",
      "confirm": "Stop new payments",
      "badge": "New payments stopped"
    },
    "close": "Close",
    "checklist": {
      "heading": "Setup checklist",
      "progress": "{done} of {total} done · your progress is kept",
      "done": "done"
    },
    "title": "Payments",
    "subtitle": "Take payments for invoices and other records. The money goes straight to your own Stripe or PayPal account; Adminium never holds it.",
    "tab": {
      "setup": "Setup",
      "ways": "Ways to pay",
      "payables": "What can be paid",
      "page": "Pay page",
      "activity": "Activity",
      "apps": "Apps",
      "readers": "Card readers"
    },
    "loadFailed": "Payments could not be loaded",
    "forbidden": "Seeing payments needs the “Set up payments” or the “See payment activity” permission.",
    "viewOnly": "You can see how payments are set up, but not change it.",
    "noServices": "No payment service is installed. Install Card payments or Wallet payments from Add-ons, then set it up here.",
    "ways": {
      "anyCountry": "Any country",
      "anyCurrency": "any currency",
      "between": "{min} to {max}",
      "fromMin": "from {min}",
      "upToMax": "up to {max}",
      "onlyForLine": "only for {list}",
      "previewTitle": "What a customer sees",
      "previewHelp": "Pick a customer to check your rules.",
      "country": "Country",
      "currency": "Currency",
      "amount": "Amount",
      "amountInvalid": "Write an amount such as 120.00.",
      "previewChecking": "Checking…",
      "previewNone": "A customer in {country} paying {amount} for an invoice sees: no way to pay.",
      "previewSees": "A customer in {country} paying {amount} for an invoice sees: {list}.",
      "rulesKickerHand": "Rules · By hand",
      "rulesKicker": "Rules",
      "countries": "Countries",
      "countriesHelp": "Two-letter codes, such as DE. None means any country.",
      "removeChip": "Remove {item}",
      "addCountry": "Add a country",
      "currencies": "Currencies",
      "currenciesHelp": "Three-letter codes, such as EUR. None means any currency.",
      "addCurrency": "Add a currency",
      "smallest": "Smallest amount",
      "none": "None",
      "largest": "Largest amount",
      "onlyFor": "Only for",
      "onlyForHelp": "Leave every box empty to offer it for every record that can be paid.",
      "countrySource": "Where the country comes from",
      "countrySourceNoShop": "The customer's country column. Set the shop's country on the Pay page tab for customers without one.",
      "countrySourceShop": "The customer's country column, or the shop's country ({country}) when it is empty.",
      "cancel": "Cancel",
      "saveRules": "Save rules",
      "bankTitle": "Bank transfer",
      "bankKicker": "Settings · By hand",
      "bankEach": "Each currency has its own account.",
      "removeAccount": "Remove the {currency} account",
      "holder": "Account holder",
      "iban": "IBAN",
      "accountNumber": "Account number",
      "accountNumberHelp": "Only where there is no IBAN.",
      "bic": "BIC",
      "sortCode": "Sort code",
      "bank": "Bank",
      "bankShown": "Customers paying in {currency} see these details on the pay page.",
      "addAccount": "Add the account",
      "note": "What the customer is told",
      "noteHelp": "For example: Quote the invoice number as the reference.",
      "bankIncomplete": "Each account needs a holder and an IBAN or an account number.",
      "saveBank": "Save bank details",
      "on": "On",
      "off": "Off",
      "tagHand": "By hand",
      "followsCards": "It follows cards: it cannot be left out of one payment on its own. Switch it off in the Stripe dashboard.",
      "noAccounts": "No bank account yet: customers are shown nothing to pay into.",
      "accounts": "Accounts in {list}",
      "editDetails": "Edit details",
      "editRulesOf": "Edit the rules of {way}",
      "editRules": "Edit rules",
      "moveUp": "Move {way} up",
      "moveDown": "Move {way} down",
      "remove": "Remove {way}",
      "from": "From {provider}",
      "providerNote": "These are switched on in your {provider} dashboard. {provider} makes the final choice for each customer.",
      "addFromProvider": "Add the ways {provider} has switched on",
      "noneFromProvider": "No way to pay from {provider} is listed yet.",
      "onlyShape": "Invoices built on the invoice format",
      "onlyDocument": "Invoices made on the Invoices page",
      "emptyTitle": "No ways to pay yet.",
      "emptyBody": "Connect Stripe or PayPal on Setup, or add a way to pay by hand.",
      "byHand": "By hand",
      "byHandNote": "Ways the customer pays outside Adminium. Staff record the payment when it arrives.",
      "noManual": "No way to pay by hand yet.",
      "addHand": "Add a way to pay by hand",
      "choose": "Choose…",
      "add": "Add"
    },
    "loading": "Loading…",
    "payables": {
      "issue": {
        "table": "This table cannot be made payable: it is private, left out of the schema, or not there any more.",
        "noColumn": "The column {column} is not in the table any more. Choose another.",
        "notMoney": "{column} does not hold an amount Adminium can count exactly. Choose a whole-number or decimal column.",
        "unit": "Say whether {column} holds whole amounts or cents.",
        "decimals": "{column} keeps fewer decimal places than the currency needs. Choose another column.",
        "currency": "The connection has no currency set. Choose a currency column or one fixed currency, or set the connection's currency in its regional settings.",
        "unique": "Choose the column that is unique for each payment.",
        "methodValues": "Say what each way to pay is written as in {column}.",
        "statusChoice": "{column} has no list of values. Choose a status column with its own list.",
        "statusWritable": "Adminium may not set {column}: it is a key, a link, worked out by Adminium, or personal.",
        "statusValue": "{column} has no such value. Choose one from its list.",
        "personal": "{column} is personal and is never shown on the pay page.",
        "methodValueUnknown": "{column} has no such value. Choose one from its list for each way to pay."
      },
      "may": {
        "read": "You need permission to read {table} to set it up.",
        "update": "You need permission to edit {table} to set it up.",
        "rowLimit": "You see only some rows of {table}, so you cannot make every row of it payable.",
        "create": "You need permission to add rows to the payments table to set it up.",
        "columnLimit": "You may read or change only some columns of {table}, so you cannot set it up."
      },
      "method": {
        "card": "Cards and wallets",
        "bank": "Bank debits and transfers",
        "other": "Any other online way"
      },
      "chooseColumn": "Choose a column",
      "step1": "How much is owed",
      "step2": "How payments land",
      "step3": "What the pay page shows",
      "setUpTable": "Set up a table",
      "chooseTableTitle": "Choose a table",
      "connection": "Connection",
      "chooseConnection": "Choose a connection",
      "table": "Table",
      "chooseTable": "Choose a table",
      "amount": "Amount",
      "unitQuestion": "Is 12000 “twelve thousand” or “120.00”?",
      "wholeAmounts": "Whole amounts",
      "wholeHelp": "12000 is twelve thousand.",
      "cents": "Cents",
      "centsHelp": "12000 is one hundred and twenty.",
      "currency": "Currency",
      "currencyConnection": "The connection's currency",
      "currencyColumn": "From a column",
      "currencyFixed": "Always one currency",
      "currencyColumnLabel": "Currency column",
      "currencyCode": "Currency code",
      "label": "The number the customer knows it by",
      "kept": "Adminium keeps the payments",
      "keptHelp": "Adminium records each payment against its row. Your tables stay as they are.",
      "own": "This table has its own payments table",
      "ownHelp": "Each payment is written as a row in a table you choose.",
      "paymentsTable": "Payments table",
      "link": "The column naming the record",
      "date": "Date",
      "wayToPay": "Way to pay",
      "methodValues": "What each way to pay is written as",
      "note": "Note",
      "voided": "Voided flag",
      "unique": "Unique for each payment",
      "uniqueHelp": "Adminium uses it so a payment is never written twice.",
      "ownUnit": "The payments table counts",
      "balance": "Balance column of {table}",
      "balanceNeeded": "A table that keeps its own payments names its balance, or a paid record would read as still owed.",
      "optional": "Optional",
      "statusPaid": "When it is paid in full, set Status to",
      "statusColumn": "Status column",
      "statusPaidValue": "Value when paid in full",
      "statusRefunded": "When it is refunded in full, set Status to",
      "statusNoValues": "Give this column a list of values (in the table's schema) to use it as a status.",
      "leaveAsIs": "Leave it as it is",
      "pageFields": "Columns allowed on the pay page",
      "personal": "Personal: never shown",
      "amountShown": "The amount and currency are always shown.",
      "email": "Customer email (for sending the pay link)",
      "country": "Customer country",
      "countryHelp": "Used by the rules on Ways to pay.",
      "preview": "Preview",
      "previewOf": "Three rows from {table}",
      "previewSummary": "{count, plural, one {# problem} other {# problems}}",
      "previewWaiting": "Choose the amount to see three rows.",
      "previewIncomplete": "Finish the choices above to see three rows.",
      "becomes": "when paid, {column} becomes {value}",
      "back": "Back",
      "stepOf": "Step {step} of 3",
      "next": "Next",
      "turnOn": "Turn on payments",
      "needsSaving": "Needs setting up again",
      "on": "Can be paid",
      "paused": "Paused",
      "intoOwn": "Into its own payments table",
      "keptShort": "Adminium keeps the payments",
      "pauseLabel": "Payments for {table}",
      "stop": "Stop",
      "stopTitle": "Stop payments for {table}?",
      "stopBody": "Its rows can no longer be paid, and pay links already sent for them stop working. Payments already made stay recorded.",
      "keep": "Keep it payable",
      "title": "What can be paid",
      "intro": "Customers can pay a row from these tables with a pay link.",
      "setUp": "Set up a table",
      "done": "{table} can be paid now.",
      "empty": "No table can be paid yet. Set one up, or install an app built on the invoice format.",
      "canBePaid": "Can be paid",
      "actions": "Actions",
      "ready": "Ready",
      "builtOn": "Built on the invoice format",
      "needsUpdate": "Built on the invoice format. Online payments need the app’s update; payments by hand work.",
      "previewHidden": "Rows are shown only to someone who may set this table up.",
      "fromApp": "From {app} · switched on and off in Apps"
    },
    "page": {
      "logoType": "The logo must be a PNG, JPEG or WebP image.",
      "saved": "Pay page saved",
      "title": "What customers see",
      "intro": "The name, logo and contact on every pay page.",
      "shopName": "Shop name",
      "shopNameNeeded": "The pay page needs a name.",
      "logo": "Logo",
      "noLogo": "No logo yet",
      "logoUploaded": "Logo uploaded",
      "upload": "Upload a logo",
      "removeLogo": "Remove the logo",
      "logoHelp": "PNG, JPEG or WebP. Square works best.",
      "email": "Contact email",
      "emailInvalid": "Write an address such as hello@example.com.",
      "phone": "Contact phone",
      "country": "The shop's country",
      "countryHelp": "A two-letter code, such as DE. The rules on Ways to pay use it when a customer’s country is not known.",
      "countryInvalid": "Write a two-letter code, such as DE.",
      "lines": "Show the invoice's lines on the pay page",
      "providerBranding": "Customers also see the name and logo set in your Stripe dashboard on the Stripe page.",
      "logoPending": "Logo uploaded. Save to use it on the pay page.",
      "where": "Where customers pay",
      "whereStaff": "(your staff address)",
      "whereCustomer": "(your customer address)",
      "whereNote": "Pay links always use the address you choose here.",
      "whereNone": "Set this server's public address first: pay links need an address customers can reach.",
      "previewTitle": "Preview · invoice",
      "previewFrame": "Pay page preview",
      "openPreview": "Open a full preview",
      "previewNote": "Staff only. It uses a pretend payment service and moves no money.",
      "previewFailed": "The full preview could not be opened. Try again."
    },
    "way": {
      "card": "Cards",
      "sepa": "SEPA Direct Debit",
      "bankTransfer": "Bank transfer",
      "cashOnDelivery": "Cash on delivery",
      "other": "Another way to pay by hand",
      "acssDebit": "Pre-authorized debit (Canada)",
      "stripeTransfer": "Bank transfer (Stripe)",
      "krCard": "Korean cards",
      "crypto": "Crypto"
    },
    "test": {
      "title": "Send a test payment",
      "intro": "Opens the pay page for a pretend {amount} invoice in a new tab.",
      "send": "Send a test payment",
      "waitingStripe": "Waiting for the payment on the pay page. Use the Stripe test card {card}.",
      "waitingPaypal": "Waiting for the payment on the pay page. A test payment needs a sandbox buyer login: Testing tools → Sandbox accounts on the PayPal developer site.",
      "again": "Open the pay page again",
      "took": "{service} took {amount} (Test)",
      "webhook": "the webhook arrived",
      "noWebhook": "no webhook arrived: the payment was found by asking",
      "wouldRecord": "this is what would be recorded: one payment of {amount}.",
      "wouldRecordWith": "this is what would be recorded: one payment of {amount}, {paidWith}.",
      "nothingWritten": "Nothing was written to your tables.",
      "noWay": "Customers see this service only once a way is switched on in Ways to pay.",
      "openWays": "Open Ways to pay"
    },
    "activity": {
      "state": {
        "started": "Started",
        "paid": "Paid",
        "waiting": "Waiting for the bank",
        "failed": "Did not go through",
        "expired": "Expired",
        "refunded": "Refunded",
        "refundFailed": "Refund failed",
        "disputed": "Disputed"
      },
      "service": {
        "demo": "Demo service"
      },
      "way": {
        "card": "Card",
        "sepa": "SEPA Direct Debit"
      },
      "noRecord": "a record no longer there",
      "flag": {
        "notRecorded": "Paid at {service}, not recorded: {record} · {amount}.",
        "moreThanDue": "Paid, but more than is now due: {service} took {taken} on {record}.",
        "otherCurrency": "Paid, but in another currency: {service} took {taken}, the invoice was for {asked}.",
        "otherCurrencyRecord": "Paid, but in another currency: {service} took {taken}, {record} asked for {asked}.",
        "amountDiffers": "Paid, but the amount differs: {service} took {taken}, the invoice was for {asked}.",
        "amountDiffersRecord": "Paid, but the amount differs: {service} took {taken}, {record} asked for {asked}.",
        "refundedThereNoRecord": "Refunded in the {service} dashboard: {amount}. Recorded.",
        "refundedThere": "Refunded in the {service} dashboard: {amount} on {record}. Recorded.",
        "refundNotWritten": "Refunded {amount}, but it could not be written to {record} yet. It is tried again by itself.",
        "refundRecordGone": "Refunded {amount}, but the payment it refunds is no longer in {record}. Nothing was written.",
        "refundPastPaid": "Refunds on {record} now stand above what was paid. The record shows what was paid as refunded, and no more.",
        "refundOtherCurrency": "Refunded {amount} at {service}, in another currency than {record} was paid in. Nothing was written to the record.",
        "voided": "Paid after the invoice was voided: {record} · {amount}.",
        "voidedRecord": "Paid after the record was removed or voided: {record} · {amount}.",
        "modeMismatch": "Not believed: {service} answered in the other mode (test or live) for {record} · {amount}. Nothing was recorded.",
        "paidTwice": "Paid twice: a payment for {record} · {amount} arrived while another was on its way. Both are recorded.",
        "waitingLong": "Waiting for the bank for {days} days: {record} · {amount}.",
        "waitingLongWay": "Waiting for the bank for {days} days: {record} · {amount} ({way}).",
        "statusRefused": "Paid and recorded, but {record} did not move to its paid state: {reason} Move it in its app, or refund the payment.",
        "recordChanged": "A recorded payment changed: {record} · {amount} is no longer written down as it was.",
        "disputed": "Disputed: {record} · {amount}. Answer it in the {service} dashboard.",
        "disputeLost": "Dispute lost: {amount} went back to the customer on {record}. Recorded as a refund.",
        "refundOwed": "Refund owed: {record} · {amount} was cancelled, and its refund did not start by itself. Give it back, or mark it as checked."
      },
      "why": {
        "alreadyPaid": "The invoice was already paid in full.",
        "alreadyPaidRecord": "The record was already paid in full.",
        "notTaken": "{service} did not say what it took.",
        "notSent": "The invoice was not sent yet.",
        "refused": "Its table did not take the payment."
      },
      "story": {
        "refundThere": "Refunded in the {service} dashboard: {amount}",
        "refundDispute": "Dispute lost — {amount} returned to the customer",
        "refundStarted": "Refund of {amount} started",
        "refunded": "{service} says refunded",
        "refundFailed": "{service} says the refund failed",
        "refundApplied": "The record’s balance follows it",
        "startedFor": "Started for {amount}",
        "started": "Started",
        "onPayPage": "Waiting for the customer to finish on the {service} page",
        "waiting": "{service} says it is waiting for the bank",
        "failed": "{service} says it did not go through",
        "nothingTaken": "Nothing was taken",
        "expired": "The {service} checkout expired before it was paid",
        "left": "The customer left the {service} page",
        "abandoned": "The checkout was never opened",
        "paidAmount": "{service} says paid {amount}",
        "paid": "{service} says paid",
        "recorded": "Recorded",
        "notRecorded": "Not recorded: it needs a look",
        "disputed": "Dispute opened by the card holder",
        "disputeAnswer": "Answer it in the {service} dashboard",
        "disputeClosed": "The dispute was closed. Its outcome is in the {service} dashboard.",
        "disputeWon": "The dispute was won.",
        "disputeLost": "The dispute was lost: the money went back to the customer.",
        "refundDisputeWon": "Dispute won — {amount} came back",
        "refundAuto": "Refunded by itself after a free cancellation: {amount}",
        "refundInApp": "Refund of {amount} started from the app’s own refund"
      },
      "checkedBy": "Checked by {name}",
      "someone": "someone",
      "checkedByNote": "Checked by {name} · {note}",
      "checkedByYou": "Checked by you",
      "checkedByYouNote": "Checked by you · {note}",
      "markChecked": "Mark as checked",
      "toast": {
        "checked": "Marked as checked",
        "copied": "Copied",
        "copyFailed": "Could not copy. Select the text and copy it.",
        "downloaded": "Downloaded {file}",
        "exportFailed": "Could not export. Try again.",
        "refundRequested": "Refund of {amount} requested.",
        "refundFailed": "The refund of {amount} failed: {reason}"
      },
      "cancel": "Cancel",
      "noteRequired": "Note (required)",
      "note": "Note",
      "noteHelp": "The note stays on this row for everyone who can see Activity.",
      "notePlaceholder": "What did you check?",
      "noteNeeded": "Say what you checked.",
      "needsLook": "Needs a look",
      "nothingNeedsLook": "Nothing needs a look.",
      "silentNever": "No webhook from {service} has arrived yet. Adminium found a payment by checking {service}.",
      "silent": "No webhook from {service} for {hours, plural, one {# hour} other {# hours}}. Adminium found a payment by checking {service}.",
      "openSetup": "Open setup",
      "loadFailed": "Could not load payments",
      "tryAgain": "Try again",
      "refundOf": "Refund",
      "id": {
        "attempt": "Attempt id",
        "checkout": "{service} checkout id",
        "payment": "{service} payment id",
        "refund": "{service} refund id"
      },
      "payment": "Payment",
      "close": "Close",
      "col": {
        "way": "Way to pay",
        "service": "Service",
        "record": "Record",
        "when": "When",
        "what": "What",
        "amount": "Amount",
        "state": "State",
        "mode": "Test or live"
      },
      "whatHappened": "What happened",
      "ids": "Ids",
      "copyId": "Copy {label}",
      "all": "All activity",
      "allSub": "Payment attempts, payments and refunds",
      "filter": {
        "state": "State",
        "allStates": "All states",
        "service": "Service",
        "allServices": "All services",
        "way": "Way to pay",
        "allWays": "All ways",
        "mode": "Test / Live",
        "allModes": "Test and live",
        "from": "From",
        "to": "To"
      },
      "export": "Export CSV",
      "loading": "Loading payments",
      "noMatch": "No payments match these filters.",
      "clearFilters": "Clear filters",
      "emptyTitle": "No payments yet.",
      "emptyBody": "When customers pay, they appear here.",
      "older": "Load older payments",
      "viewOnly": "You can view payments. Ask someone who manages payments to act.",
      "countLabel": "{count, plural, one {# needs a look} other {# need a look}}",
      "refundAmount": "Refund {amount}",
      "refund": "Refund"
    },
    "live": {
      "ready": "The live key works",
      "readyBody": "Turning on live payments sends customers to real payments. Every test link stops working then.",
      "on": "Live is on",
      "firstPayment": "First live payment arrived {when}",
      "unproven": "Live is on, but the webhook is not proven yet.",
      "unprovenBody": "Adminium checks {provider} more often until the first live event arrives.",
      "turnOff": "Turn off live payments",
      "turnOn": "Turn on live payments",
      "confirmTitle": "Turn on live payments?",
      "confirmBody": "Customers will pay real money with {provider}. Every test link stops working, and test payment pages still open are ended."
    },
    "disconnect": {
      "title": "Disconnect {provider}?",
      "waiting": "{count, plural, one {# payment is} other {# payments are}} still waiting for the bank",
      "refundable": "{count, plural, one {# payment} other {# payments}} can still be refunded",
      "choice": "What to do",
      "stop": "Stop new payments",
      "stopBody": "No new payments start. Adminium keeps the key to finish the waiting payments and to give refunds.",
      "remove": "Remove keys",
      "removeBody": "Deletes the {provider} keys from this server. Adminium can no longer finish payments or give refunds.",
      "removeWaiting": "{count, plural, one {# payment is} other {# payments are}} still waiting for the bank. Remove the keys anyway? They will need settling by hand.",
      "settle": "Yes, remove the keys and settle {count, plural, one {the # payment} other {the # payments}} by hand",
      "roll": "Removing the key here does not cancel it at {provider}. To be safe, roll the key in your {provider} dashboard.",
      "cancel": "Cancel",
      "typeName": "Type {provider} to confirm"
    },
    "menu": {
      "check": "Check keys again",
      "disconnect": "Disconnect…"
    },
    "clock": {
      "title": "This server's clock is {seconds} seconds off the {provider} clock.",
      "body": "Set the server time automatically (NTP). Past five minutes, payment messages from {provider} are refused."
    },
    "menuLabel": "More for {service}",
    "apps": {
      "title": "Apps that can take payments",
      "sub": "Each installed app that can ask customers to pay. Payments stay off until you switch them on.",
      "line": "Customers pay for: {tables}",
      "needsUpdate": "Update the app to take payments again.",
      "connectFirst": "Connect a payment service first",
      "canTake": "Can take payments",
      "on": "On",
      "off": "Off",
      "confirmTitle": "Switch on payments for {app}?",
      "confirmBody": "{app} will ask its customers to pay online, through the payment services you connected. You can switch it off at any time.",
      "cancel": "Cancel",
      "switchOn": "Switch on",
      "toastOn": "Payments are on for {app}.",
      "toastOff": "Payments are off for {app}.",
      "empty": "No installed app takes payments yet.",
      "viewOnly": "You can view payments. Ask someone who manages payments to act.",
      "tryAsCustomer": "Try {app} as a customer"
    },
    "publicPaused": {
      "title": "Payments from your apps are paused until {time}",
      "body": "Cards were declined from many addresses within an hour, which looks like someone testing stolen cards. Your apps offer their other ways to pay meanwhile; pay links you send keep working.",
      "resume": "Resume now"
    },
    "rehearsal": {
      "title": "TEST · Rehearsal on until {time}",
      "body": "Orders you make in your apps are sample data, and you pay for them with test payments. Their e-mails come to you. Remove sample data takes them all away.",
      "stop": "Stop rehearsing"
    },
    "readers": {
      "pairTitle": "Pair a card reader",
      "service": "Service",
      "mode": "Mode",
      "test": "Test",
      "live": "Live",
      "name": "Name",
      "namePh": "Front counter",
      "location": "Location",
      "enterCode": "Type the code the reader shows",
      "showCode": "Type this code on the reader, then press Done: {code}",
      "waiting": "The reader has not taken the code yet.",
      "next": "Next",
      "done": "Done",
      "lastSeen": "Last seen {when}",
      "online": "Online",
      "offline": "Offline",
      "unpair": "Unpair",
      "viewOnly": "Pairing card readers needs the “Set up payments” permission.",
      "title": "Card readers",
      "sub": "Readers at your counter. Each till picks its reader in its own settings.",
      "pair": "Pair a reader",
      "empty": "No card reader is paired yet."
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, one {A document waits for an add-on update} other {# documents wait for an add-on update}}",
      "item": "{document}: {addOn} does not draw it yet. It is made when {addOn} is updated."
    }
  },
  "privacy": {
    "erasedPerson": "Erased person",
    "notice": {
      "httpsOnly": "Use an address that starts with https, such as https://www.example.com/privacy.",
      "loadFailed": "The privacy settings could not be loaded. Try again.",
      "saved": "Saved",
      "saveFailed": "The privacy notice was not saved. Try again.",
      "unset": "Set both: they’re shown on every form, the chat and the cookie banner once they arrive.",
      "heading": "Privacy notice",
      "name": "Business name",
      "namePlaceholder": "Your company’s legal name",
      "url": "Privacy notice address",
      "help": "Shown on every form, the chat and the cookie banner.",
      "save": "Save",
      "dpo": "Data privacy contact (optional)",
      "dpoPlaceholder": "privacy@your-company.com",
      "dpoHelp": "Whom people write to about their details, such as your data privacy officer. Named in the mail that tells a found person where their details came from.",
      "dpoError": "Use one e-mail address, such as privacy@example.com.",
      "peopleFoundHeading": "Your privacy notice must also name",
      "peopleFoundSources": "{addOn} keeps people’s work details. Say where they come from:",
      "peopleFoundWebsite": "The company’s own website",
      "peopleFoundRecipients": "And who receives what is searched: {hosts}"
    },
    "person": {
      "locked": "This server can’t read its address keys (its secret was changed), so nobody can be found or erased. Ask whoever runs this server.",
      "staffAddress": "This address belongs to a member of staff here. Only someone who manages privacy for the whole server can look it up or erase it.",
      "copyOf": "{label} (copies of them)",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "Consent history",
        "stopList": "Do-not-email list",
        "campaignMail": "Campaign e-mails",
        "campaignFailures": "Campaign sends that failed",
        "documents": "Documents",
        "invoices": "Invoices",
        "payments": "Payments",
        "paymentEvents": "Messages from the payment services",
        "automationRuns": "Rule runs",
        "notifications": "Notifications to staff",
        "files": "Files on their rows",
        "appRows": "Rows in an app",
        "answers": "Form answers",
        "invitations": "Survey invitations",
        "answerFiles": "Files sent with form answers",
        "reviews": "Reviews"
      },
      "onList": "yes",
      "rows": "{count, plural, one {# row} other {# rows}}",
      "entries": "{count, plural, one {# entry} other {# entries}}",
      "group": {
        "gave": "What they gave you",
        "agreed": "What they agreed to or asked",
        "held": "What the business keeps about them"
      },
      "notAddress": "That isn’t an e-mail address. Enter one like name@company.com.",
      "findFailed": "The search did not finish. Try again.",
      "downloadQueued": "The download is being made. It shows under Downloads when it’s ready.",
      "downloadFailed": "The download could not be asked for. Try again.",
      "q": "E-mail address",
      "find": "Find",
      "done": "Erased. Saved in the audit log.",
      "filesFailed": "{count, plural, one {# file could not be deleted from storage. Erase again to try it once more.} other {# files could not be deleted from storage. Erase again to try them once more.}}",
      "none": "Nothing here for that address.",
      "noneSub": "Check the spelling, or try another address this person used.",
      "audit": "Open the audit log",
      "nameAt": "{name} · {company}",
      "openLabel": "Open {what}",
      "open": "Open",
      "download": "Download everything",
      "downloadSub": "A .zip of JSON and CSV files.",
      "erase": "Erase…",
      "answers": "{count, plural, one {# answer} other {# answers}}",
      "invitations": "{count, plural, one {# invitation} other {# invitations}}",
      "files": "{count, plural, one {# file} other {# files}}",
      "chats": "{count, plural, one {# conversation} other {# conversations}}",
      "chatMessages": "{count, plural, one {# message} other {# messages}}",
      "reviews": "{count, plural, one {# review} other {# reviews}}"
    },
    "erase": {
      "goes": {
        "people": "{count, plural, one {# row} other {# rows}} in {label}",
        "copy": "{count, plural, one {# copy} other {# copies}} in {label}",
        "outbox": "{count, plural, one {# e-mail} other {# e-mails}} in {label}",
        "consent": "{count, plural, one {# consent entry} other {# consent entries}}",
        "campaignMail": "{count, plural, one {# campaign e-mail} other {# campaign e-mails}}",
        "files": "{count, plural, one {# file} other {# files}}",
        "answers": "{count, plural, one {# form answer} other {# form answers}} in {label}",
        "invitations": "{count, plural, one {# survey invitation} other {# survey invitations}} in {label}, kept without their address",
        "answerFiles": "{count, plural, one {# file} other {# files}} sent with form answers in {label}",
        "chats": "{count, plural, one {# chat conversation} other {# chat conversations}} in {label}, with their messages",
        "foundPeople": "{count, plural, one {# record} other {# records}} of where they were found in {label}, with the mails that told them",
        "reviews": "{count, plural, one {# review} other {# reviews}} in {label}, kept without their name"
      },
      "stays": {
        "forGood": "Kept for good.",
        "days": "{count, plural, one {Kept for # day.} other {Kept for # days.}}",
        "doNotEmail": "Their address stays on the do-not-email list as a code, so they’re never e-mailed again.",
        "lawHealth": "{count, plural, one {# row} other {# rows}} in {label}, because health law needs them.",
        "lawContract": "{count, plural, one {# row} other {# rows}} in {label}, because a contract needs them.",
        "lawSafety": "{count, plural, one {# row} other {# rows}} in {label}, because safety law needs them.",
        "lawTax": "{count, plural, one {# row} other {# rows}} in {label}, because tax law needs them.",
        "documents": "{count, plural, one {# document, as it was sent.} other {# documents, as they were sent.}}",
        "invoices": "{count, plural, one {# invoice, because tax law needs it.} other {# invoices, because tax law needs them.}}",
        "payments": "{count, plural, one {# payment record.} other {# payment records.}}",
        "paymentEvents": "{count, plural, one {# message from a payment service.} other {# messages from the payment services.}}",
        "automationRuns": "{count, plural, one {# rule run in the rules’ history.} other {# rule runs in the rules’ history.}}",
        "notifications": "{count, plural, one {# notification to staff.} other {# notifications to staff.}}",
        "campaignFailures": "{count, plural, one {# failed campaign send, kept with the campaign’s send log.} other {# failed campaign sends, kept with the campaign’s send log.}}",
        "exports": "Data exports staff made of a table may hold them, until each one expires."
      },
      "mismatch": "That isn’t the same address. Type it again.",
      "failed": "The erasure did not finish. Erase again to finish it: what was already done stays done.",
      "title": "Erase everything about this person?",
      "cancel": "Cancel",
      "previewFailed": "What an erasure would do could not be worked out. Close this and try again.",
      "loading": "Working out what goes…",
      "goesLabel": "What goes",
      "nothingGoes": "Nothing in the apps’ tables or the mail: only what is listed under What stays.",
      "staysLabel": "What stays",
      "leftLabel": "Left as it is",
      "leftSub": "These columns can’t be emptied, so what they hold stays:",
      "leftRows": "{count, plural, one {# row} other {# rows}}",
      "confirm": "Type the address to confirm",
      "eraseForGood": "Erase for good"
    },
    "title": "Privacy & public pages",
    "tab": {
      "notice": "Privacy notice",
      "person": "A person’s data",
      "keeping": "How long we keep things"
    },
    "keeping": {
      "consentHistory": "Consent history",
      "untilErased": "Kept until the person is erased",
      "consentWhy": "Kept, because it proves what a person agreed to or asked",
      "doNotEmail": "Do-not-email list",
      "forGood": "Kept for good",
      "doNotEmailWhy": "Kept as a code once the person is erased, so they’re never e-mailed again",
      "loadFailed": "How long things are kept could not be loaded. Try again.",
      "heading": "How long we keep things",
      "sub": "After this, each item is erased.",
      "what": "What",
      "keptFor": "Kept for",
      "answers": "Form answers — {addOn}",
      "answersMonths": "{count, plural, one {Kept for # month} other {Kept for # months}}",
      "answersUntilRemoved": "Kept until someone removes them",
      "answersWhy": "Set in {addOn}’s settings. Older answers are deleted each night.",
      "chatConversations": "Chat conversations — {addOn}",
      "chatMonths": "{count, plural, one {Kept for # month} other {Kept for # months}}",
      "chatUntilRemoved": "Kept until someone removes them",
      "chatWhy": "Set in {addOn}’s settings. Older conversations are deleted each night, with their messages.",
      "views": "View counts",
      "viewsWhy": "Views of your landing pages and forms, per day. Older days are deleted each night.",
      "visits": "Pages a visitor saw",
      "visitsWhy": "At Per visitor, the pages one visitor saw. Older visits are deleted each night, and all of them with the person.",
      "viewsMonths": "{count, plural, one {# month} other {# months}}",
      "viewsKeptFor": "Kept for: {what}",
      "viewsSave": "Save",
      "viewsSaved": "Saved",
      "viewsSaveFailed": "How long things are kept was not saved. Try again.",
      "foundPeople": "People found — {addOn}",
      "foundPeopleYears": "{count, plural, one {Kept for # year} other {Kept for # years}}",
      "foundPeopleWhy": "Set in {addOn}’s settings, from when they were found or the last time they wrote. Anyone not told where their details came from by their tell-by day is deleted then."
    },
    "downloads": {
      "processing": "Being made…",
      "ready": "Ready",
      "failed": "Failed",
      "expired": "Expired",
      "heading": "Downloads",
      "sub": "Only you can download these. Each is deleted when it expires.",
      "asked": "Asked {when}",
      "until": "Until {when}",
      "getLabel": "Download the file asked {when}",
      "get": "Download"
    },
    "hub": {
      "heading": "Privacy & public pages",
      "body": "Your privacy notice, one person’s data, and how long things are kept.",
      "cta": "Open privacy"
    },
    "websites": {
      "tab": "Your websites",
      "listHeading": "Websites that may show your forms and chat",
      "addedBy": "Added by {name} · {date}",
      "addedOn": "Added {date}",
      "remove": "Remove",
      "removeLabel": "Remove {url}",
      "removed": "Removed {url}",
      "removeFailed": "{url} was not removed. Try again.",
      "none": "None yet. A form shows on another website only once that website is on this list.",
      "addLabel": "Add a website",
      "addHelp": "One website per line, starting with https://.",
      "add": "Add",
      "added": "Added",
      "addFailed": "The websites were not added. Try again.",
      "line": {
        "onePerLine": "One website per line, no *",
        "https": "Use https://",
        "address": "Not a website address",
        "path": "Just the address, no path",
        "self": "That's this server's own address",
        "listed": "Already on the list",
        "ok": "Ready to add"
      },
      "tooMany": "The list holds at most {max} websites. Remove one first.",
      "note": "A listed website can show your forms and chat in a frame. It never gets access to your data.",
      "embedHeading": "Put it on your website",
      "copy": "Copy",
      "copied": "Copied",
      "copyLabel": "Copy the loader line",
      "embedLine": "Then add a form or the chat where you want it. Each form's Share tab has its own line.",
      "loadFailed": "The websites could not be loaded. Try again.",
      "reach": {
        "heading": "Can visitors reach your public pages?",
        "checked": "Checked {when}",
        "ok": "Visitors can reach {origin}",
        "badge": {
          "reachable": "Reachable",
          "proxy": "Proxy setting",
          "noAddress": "No address"
        },
        "proxy": "This server is behind a proxy that hides visitors' addresses, so limits on forms can't work. Set {setting}.",
        "ask": "Ask whoever runs this server to set it and restart.",
        "noAddress": "This server has no public https address. Forms, chat and unsubscribe links need one.",
        "address": "This server's public address:",
        "notSet": "(not set)",
        "setIt": "Set it",
        "checkAgain": "Check again",
        "loadFailed": "Whether visitors can reach this server could not be checked. Try again."
      }
    },
    "reach": {
      "proxyUnchecked": "If visitors reach this server through a proxy or a load balancer, they will see “not available” until the server is told to trust it. Your host's guide says how."
    },
    "counting": {
      "tab": "Visitor counting",
      "loadFailed": "Visitor counting could not be loaded. Try again.",
      "heading": "How visitors are counted",
      "sub": "On your landing pages and forms. The chat is not counted.",
      "offTitle": "Off",
      "offDesc": "Nothing is counted.",
      "countsTitle": "Counts only",
      "countsDesc": "How many times each page and step was seen. No cookie, no banner. These are views, not people; known bots are left out.",
      "visitorTitle": "Per visitor",
      "visitorDesc": "Remembers which of your pages one visitor saw, and joins it to them if they send a form. Asks first with a banner; nothing is kept before they say yes.",
      "default": "Default",
      "needsNotice": "Set your privacy notice first: the banner links to it.",
      "setNotice": "Set the privacy notice",
      "since": "Counting started on {date}.",
      "offNow": "Counting is off. What was counted stays until its time is up.",
      "keptCounts": "Kept: view counts {counts, plural, one {# month} other {# months}}.",
      "keptVisitor": "Kept: view counts {counts, plural, one {# month} other {# months}}; one visitor’s pages {visits, plural, one {# month} other {# months}}; removed with the person.",
      "bannerHeading": "The banner",
      "bannerSub": "Shown on your landing pages and form pages before anything about a visitor is kept.",
      "languageButton": "Language: {name}",
      "languages": "Language variations",
      "editingNow": "Editing now",
      "ownWords": "Your words",
      "defaultWords": "Default words",
      "fieldTitle": "Title",
      "fieldMessage": "Message",
      "fieldYes": "Yes button",
      "fieldNo": "No button",
      "equal": "Both buttons look the same, so saying no is as easy as saying yes.",
      "preview": "Preview",
      "previewLabel": "Banner preview",
      "previewTag": "form page",
      "privacyNotice": "Privacy notice",
      "save": "Save",
      "saved": "Saved",
      "saveFailed": "This could not be saved. Try again.",
      "cancel": "Cancel",
      "downTitle": "Stop counting per visitor?",
      "downBody": "{count, plural, one {This deletes # visitor’s page history now.} other {This deletes # visitors’ page history now.}}",
      "downConfirm": "Delete and save",
      "downDone": "{count, plural, one {Saved. # visitor’s page history was deleted.} other {Saved. # visitors’ page history was deleted.}}"
    },
    "sources": {
      "visits": "Pages they saw",
      "visitsCount": "{count, plural, one {# page visit} other {# page visits}}",
      "visitsGoes": "{count, plural, one {# page visit} other {# page visits}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "Another service",
      "signingKey": "Signing key",
      "signingKeyPaste": "Paste the signing key from {service}",
      "signingKeySaved": "Signing key saved.",
      "verificationKey": "Verification key",
      "verificationKeyPaste": "Paste the verification key from {service}",
      "verificationKeySaved": "Verification key saved.",
      "topicArn": "Topic ARN",
      "topicArnPaste": "Paste the topic ARN from {service}",
      "topicArnSaved": "Topic ARN saved.",
      "setOn": "Set on {date}",
      "failed": "That was not saved. Try again.",
      "invalid": "That was not saved. Check what you pasted and try again.",
      "replace": "Replace",
      "copyThese": "Copy these into {service}",
      "user": "User name",
      "copyUser": "Copy user name",
      "password": "Password",
      "copyPassword": "Copy password",
      "shownOnce": "Shown only now. “Replace” makes new ones and stops these.",
      "save": "Save",
      "title": "Bounces and spam reports",
      "body": "Your mail service tells Adminium when a mail bounces or is marked as spam, and that address goes on the do-not-email list.",
      "service": "Your mail service",
      "otherNote": "Mails refused while sending are still caught. Add other bounces by hand to the do-not-email list.",
      "paste": "Paste this address into {service}",
      "noOrigin": "Set the address in email links first: your mail service needs it to reach this server.",
      "setOrigin": "Set the address",
      "copyAddress": "Copy address",
      "nothingYet": "Nothing has arrived yet",
      "lastNotice": "Last notice {ago}"
    },
    "copied": "Copied to the clipboard.",
    "dne": {
      "why": {
        "link": "Unsubscribed by link",
        "spam": "Marked as spam",
        "bounce": "Bounced",
        "hand": "Added by hand",
        "relayUnsubscribe": "Unsubscribed through the mail service",
        "oldMark": "Unsubscribed before records were kept",
        "leadFinder": "Objected through Lead finder",
        "erased": "Erased on request"
      },
      "addedBy": "Added by {name}",
      "leadFinder": "Lead finder",
      "add": "Add addresses",
      "title": "Do-not-email list",
      "loadFailed": "The list could not be loaded. Try again.",
      "empty": "Nobody is on the list yet.",
      "search": "Search addresses",
      "whyLabel": "Why",
      "whyAny": "Why: any",
      "count": "{count, plural, one {# entry} other {# entries}}",
      "col": {
        "address": "Address",
        "why": "Why",
        "when": "When",
        "from": "Where from",
        "actions": "Actions"
      },
      "noMatch": "No entry matches.",
      "erased": "Erased person — kept so they’re never e-mailed again",
      "remove": "Remove",
      "more": "Show more",
      "added": "{added, plural, one {# address added} other {# addresses added}}",
      "notAddresses": "Not addresses, left out: {list}",
      "already": "{count, plural, one {# was on the list already} other {# were on the list already}}",
      "removed": "{address} is off the list.",
      "addFailed": "The addresses were not added. Try again.",
      "addresses": "Addresses",
      "onePerLine": "One address per line",
      "removeFailed": "The address was not removed. Try again.",
      "removeTitle": "Remove from the list?",
      "removeBody": "They will get marketing mail again only if they agree again."
    },
    "close": "Close",
    "cancel": "Cancel",
    "dkim": {
      "makeFailed": "The key could not be made. Try again.",
      "checking": "Checking {domain} in DNS…",
      "checkAgain": "Check again",
      "label": "Sign marketing mail (DKIM)",
      "unusable": "This key no longer works on this server. Make a new one and publish its record.",
      "make": "Make a key",
      "copy": "Copy DNS record",
      "found": "Found in DNS",
      "notFound": "Not found yet — DNS can take an hour"
    },
    "postal": {
      "label": "Postal address",
      "sub": "Required for marketing mail.",
      "error": "At most 300 characters."
    },
    "replyTo": {
      "label": "Replies to marketing mail go to",
      "error": "Enter one e-mail address, such as hello@example.com."
    },
    "dns": {
      "unchecked": "DNS could not be asked",
      "asking": "Asking DNS…"
    },
    "heading": "Marketing mail",
    "freeMail": "Can’t send marketing mail: use your own domain.",
    "dmarc": {
      "label": "DMARC",
      "found": "Found:",
      "notFound": "Not found",
      "howTo": "How to add a DMARC record"
    },
    "sheet": {
      "titlePlain": "E-mail settings",
      "refused": "You can’t change the e-mail settings of this table.",
      "loadFailed": "These settings could not be loaded. Try again.",
      "saved": "E-mail settings saved.",
      "saveFailed": "The settings were not saved. Try again.",
      "title": "E-mail settings for {table}",
      "subtitle": "{table} — {app}",
      "canEmail": "Can be e-mailed from campaigns",
      "emailColumn": "E-mail column",
      "nameColumn": "Name column",
      "existingHeading": "Existing customers",
      "existing": "Existing customers may get marketing mail without ticking a box",
      "existingBody": "In the UK, the EU and Canada (for two years after a purchase) you may e-mail your own customers about similar things if you offered a way to say no when you took their address, and in every mail. It does not apply everywhere:",
      "guide": "check the guide",
      "customer": "Who counts as a customer",
      "tick": "I offered a way to say no when we took their address",
      "save": "Save"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "Address",
        "detail": "Detail",
        "person": "Person",
        "state": "State",
        "time": "Time"
      },
      "csv": "Download CSV",
      "detail": {
        "afterSending": "After sending",
        "otherService": "your mail service",
        "reportedBy": "Reported by {service}",
        "willRetry": "{reason} — will try again"
      },
      "empty": "Nobody in this state.",
      "filter": {
        "all": "All",
        "bounced": "Bounced",
        "failed": "Failed",
        "sent": "Sent",
        "skipped": "Skipped",
        "spam": "Marked as spam",
        "unsubscribed": "Unsubscribed",
        "waiting": "Waiting",
        "notSent": "Not sent"
      },
      "filterLabel": "Filter by state",
      "loadFailed": "The send log could not be loaded. Try again.",
      "more": "Show more",
      "runOf": "Sent {when}",
      "search": "Search people or addresses",
      "state": {
        "bounced": "Bounced",
        "failed": "Failed",
        "sent": "Sent",
        "skippedAddressChanged": "Skipped — address changed",
        "skippedErased": "Skipped — erased on request",
        "skippedList": "Skipped — do-not-email list",
        "skippedMailOff": "Skipped — turned campaign mail off",
        "skippedNotAgreed": "Skipped — hasn’t agreed",
        "skippedNotMarked": "Skipped — not offered a way to say no",
        "skippedOutOfReach": "Skipped — no longer in reach",
        "skippedNotTold": "Skipped — found person, not told yet",
        "skippedReserved": "Skipped — test address",
        "skippedReview": "Skipped — waiting for review",
        "skippedSample": "Skipped — sample row",
        "spam": "Marked as spam",
        "unsubscribed": "Unsubscribed",
        "waiting": "Waiting",
        "notSent": "Not sent — the send was stopped"
      },
      "summary": {
        "bounced": "Bounced",
        "failed": "Failed",
        "sent": "Sent",
        "skipped": "Skipped",
        "spam": "Marked as spam",
        "unsubscribed": "Unsubscribed",
        "waiting": "Waiting",
        "notSent": "Not sent"
      },
      "tab": "Send log",
      "tabEdit": "Edit",
      "tabs": "Campaign",
      "whichSend": "Which send"
    },
    "send": {
      "allRows": "All of {table}",
      "anHour": "an hour",
      "atMost": "At most",
      "breakdown": {
        "awaitingReview": "ticked before records were kept — waiting for review",
        "consent": "may be e-mailed for the {purpose}",
        "doNotEmail": "on the do-not-email list — skipped",
        "existing": "existing customers",
        "noAddress": "with no address — skipped",
        "notAgreed": "haven’t agreed — skipped",
        "notMarked": "customers never offered a way to say no — skipped",
        "reserved": "test addresses — skipped",
        "sample": "sample rows — skipped",
        "title": "Breakdown"
      },
      "clicks": "Count clicks on links",
      "clicksHint": "Each link goes through this server first, so the send log can say who clicked. Off unless you turn it on.",
      "count": "{count, plural, one {# recipient} other {# recipients}} · {skipped} skipped",
      "estimate": "About {hours, plural, one {# hour} other {# hours}} for {count, plural, one {# person} other {# people}}.",
      "existing": "Also existing customers who didn’t tick",
      "existingByOther": "Where the law allows it. {name} turned this on for {table} on {date}.",
      "existingByYou": "Where the law allows it. You turned this on for {table} on {date}.",
      "existingSub": "Where the law allows it.",
      "fast": "As fast as your mail server allows",
      "fix": {
        "addAddress": "Add address",
        "changeSender": "Change sender",
        "checkAgain": "Check again",
        "howToAdd": "How to add one",
        "makeKey": "Make a key",
        "setAddress": "Set the address"
      },
      "footer": {
        "business": "your business",
        "locked": "Added to every marketing mail. You can’t remove them.",
        "noPostal": "Your postal address (not set yet: marketing mail waits for it)",
        "newsletter": "Unsubscribe from {business}’s newsletter"
      },
      "marketingLine": "This is marketing mail. Every copy carries an unsubscribe link, and the do-not-email list is always skipped.",
      "only": "Only these",
      "perHour": "Mails an hour",
      "purpose": {
        "newsletter": "Newsletter",
        "surveys": "Surveys"
      },
      "refusal": {
        "dnsUnchecked": "DNS couldn’t be asked about {domain}, so its DMARC record couldn’t be checked. Try again in a moment.",
        "freeMail": "{address} can’t send marketing mail. Use an address at your own domain.",
        "noDmarc": "{domain} has no DMARC record yet, so marketing mail can’t go out yet.",
        "noPostalAddress": "Add your postal address to the sender first. The law in many countries asks for it in every marketing mail.",
        "noPublicAddress": "This server has no public address, so unsubscribe links would not work.",
        "notAligned": "{domain} has no signing key (DKIM) of yours in DNS yet, so marketing mail can’t go out yet.",
        "yourDomain": "Your domain",
        "yourSender": "Your sender"
      },
      "refused": {
        "cannotRead": "You can no longer read {table}, so you can’t send to it.",
        "cannotSend": "You may no longer send campaigns.",
        "existingOff": "Existing customers aren’t switched on for {table}.",
        "hidden": "Your role doesn’t show the addresses in {table}, so you can’t send to it.",
        "masked": "You see the addresses in {table} masked, so you can’t send to it.",
        "notPeople": "{table} can’t be e-mailed from campaigns.",
        "viewGone": "That view is gone. Pick another.",
        "viewHiddenColumn": "That view filters by a column your role can’t see. Pick another.",
        "viewSearch": "That view has a search in it, so it would mail more people than it shows. Pick another."
      },
      "review": {
        "back": "Back to Send campaign",
        "card": "{count, plural, one {# person says} other {# people say}} yes but {count, plural, one {was} other {were}} ticked before records were kept. Confirm them before sending?",
        "confirm": "Confirm",
        "confirmed": "Confirmed",
        "count": "{confirmed} confirmed · {left} left out · {open} to decide",
        "done": "Done",
        "failed": "Not every answer was saved. Try again.",
        "forbidden": "You can’t change {table}, so you can’t answer for its people.",
        "leaveOut": "Leave out",
        "leftOut": "Left out",
        "listLabel": "People to review",
        "loadFailed": "The list could not be loaded. Try again.",
        "more": "The first {shown} of {total}: answer these, and the rest come next.",
        "open": "Review the {count}",
        "ticked": "Ticked before records were kept",
        "tickedBy": "Ticked by {name}",
        "tickedByOn": "Ticked by {name} · {date}",
        "tickedOn": "Ticked on {date}",
        "title": "Review the {count}",
        "undo": "Undo"
      },
      "run": {
        "frozen": "Changes you make now apply to the next send, not this one.",
        "keep": "Keep sending",
        "of": "{done} of {total}",
        "pause": "Pause sending",
        "pauseFailed": "Could not pause the send. Try again.",
        "paused": "Paused",
        "resume": "Go on sending",
        "resumeFailed": "Could not go on sending. Try again.",
        "sending": "Sending",
        "stop": "Stop sending",
        "stopBody": "{count, plural, one {# person won’t} other {# people won’t}} get it. A stopped send can’t be started again.",
        "stopFailed": "Could not stop the send. Try again.",
        "stopTitle": "Stop for good?",
        "stopped": "Stopped. {count, plural, one {# person won’t} other {# people won’t}} get it.",
        "stoppedOther": "The last send stopped before it ended: the person who sent it may no longer send to this table.",
        "stoppedRefused": "The last send stopped: {reason}"
      },
      "scheduledCapped": "{name} goes out {day} at {time}, at most {rate} an hour.",
      "settingsFor": "E-mail settings for {table}",
      "speed": "Sending speed",
      "switchedOff": "Switched off",
      "switchedOffItem": "{table}: open its e-mail settings",
      "table": "Table",
      "tableName": "{table} — {app}",
      "tablePeople": "People in a table",
      "why": "Why you’re writing",
      "withRecord": "Send to the {count} with a record",
      "dialog": {
        "cancelFailed": "Could not cancel",
        "cancelSchedule": "Cancel schedule",
        "cancelled": "Schedule cancelled",
        "chipScheduled": "Scheduled · {when}",
        "count": "{total, plural, one {# recipient} other {# recipients}}",
        "countFailed": "Couldn’t count recipients",
        "counting": "Counting recipients…",
        "done": "Done",
        "failed": "The campaign could not be sent.",
        "note": "Variables are filled per recipient — {token} becomes each person’s name.",
        "now": "Now",
        "pastTime": "Pick a time in the future.",
        "rolesHint": "Everyone, or only the holders of the roles you pick.",
        "schedule": "Schedule",
        "scheduleAction": "Schedule campaign",
        "scheduleAt": "Send at",
        "scheduledBody": "{name} goes out {when}.",
        "scheduledTitle": "Campaign scheduled!",
        "send": "Send campaign",
        "sendTo": "Send to",
        "sending": "Sending…",
        "sentBody": "{name} is on its way to {count, plural, one {# recipient} other {# recipients}}.",
        "sentTitle": "Campaign sent!",
        "title": "Send campaign",
        "unfilled": "Nothing fills {names}: every recipient would get it as written. Give it a backup in the editor, or take it out.",
        "when": "When",
        "workspaceUsers": "Users on this server"
      }
    }
  },
  "workspaceSender": {
    "title": "Sender for {workspace}",
    "subtitle": "Mail about the records in this workspace’s databases goes from this sender.",
    "close": "Close",
    "loading": "Loading",
    "accepted": {
      "title": "Addresses this server can send from",
      "domains": "Any address at:",
      "addresses": "Or exactly:"
    },
    "noMail": {
      "title": "This server has no sender yet",
      "body": "Set up e-mail in Settings first. Until then, a workspace cannot have a sender of its own.",
      "action": "Open e-mail settings"
    },
    "name": {
      "label": "Sender name",
      "helper": "Who the mail says it is from, such as Kiln Street Pottery."
    },
    "from": {
      "label": "From address",
      "helper": "An address at one of the places above."
    },
    "replyTo": {
      "label": "Reply-to",
      "helper": "Where replies go. Leave it blank for the From address."
    },
    "postal": {
      "label": "Postal address",
      "helper": "Printed at the foot of this workspace’s marketing mail. Leave it blank for the server’s."
    },
    "sharedList": "The do-not-email list belongs to the whole server: someone who unsubscribes from one business gets no marketing mail from any business on it.",
    "refusal": {
      "notSendingDomain": "This server can only send from {accepted}. Use an address there.",
      "noMail": "This server has no sender yet. Set up e-mail in Settings first.",
      "notAnAddress": "Enter one e-mail address, such as hello@example.com."
    },
    "failed": "The sender could not be saved. Try again.",
    "footer": {
      "own": "Its mail goes from {from}.",
      "server": "Until a From address is saved, its mail goes from the server’s sender."
    },
    "clear": "Use the server’s sender",
    "cancel": "Cancel",
    "save": "Save sender",
    "docsLink": "Which sender a mail uses"
  },
  "saveApp": {
    "step": {
      "database": "Database",
      "include": "What to include",
      "about": "About the app",
      "check": "Check",
      "download": "Download"
    },
    "progress": "Save as app progress",
    "loading": "Reading the database…",
    "footerStep": "Step {n} of {total}",
    "footerStepKey": "Step {n} of {total} · {key}",
    "include": {
      "nothingChanges": "Saving changes nothing on this server.",
      "title": "What to include",
      "body": "Untick anything to leave it out. Rows go in only where you choose them.",
      "searchLabel": "Search what to include",
      "search": "Search tables, pages, roles…",
      "nothing": "Nothing to include",
      "showMore": "Show {count} more",
      "paymentsBody": "Which tables take payments, and how. Payment keys never go in the file.",
      "instanceBody": "The look, the logo, the languages, changed wording and edited system emails. The new server applies them only if the person installing ticks them.",
      "pageMade": "As Adminium made it",
      "pageChanged": "Changed by hand",
      "pagesNote": "{total, plural, one {# page} other {# pages}}: {made} as Adminium made them, {changed} changed by hand.",
      "brought": "Brought in with it: {names}",
      "columns": "{count, plural, one {# column} other {# columns}}",
      "rows": "{count, plural, one {# row} other {# rows}}",
      "rowsAbout": "{count, plural, one {about # row} other {about # rows}}",
      "rowsFor": "Rows for {table}",
      "rowsNone": "Nothing",
      "rowsStarting": "Starting rows",
      "rowsSample": "Sample rows",
      "leftOut": "Left out",
      "rowsNotYours": "You can’t read {table}, so its rows can’t go in. Its structure still can.",
      "chooseWhich": "{rows} rows — choose which {cap}",
      "whichRows": "Which {cap} rows of {table}",
      "pageOrder": "The page’s order",
      "byView": "Saved view: {view}",
      "personal": "Personal:",
      "included": "— included",
      "leftOutDash": "— left out",
      "leaveThemOut": "Leave them out",
      "includeThem": "Include them",
      "secretLike": "{count, plural, one {looks like a key} other {look like keys}}",
      "leaveItOut": "{count, plural, one {Leave it out} other {Leave them out}}",
      "includeIt": "{count, plural, one {Include it} other {Include them}}"
    },
    "done": "Done",
    "download": {
      "done": "{file} downloaded",
      "failed": "The file could not be downloaded",
      "button": "Download",
      "body": "{app} {version} is saved as a file. Download it to install it on another server.",
      "fingerprint": "Fingerprint",
      "copied": "Fingerprint copied",
      "copyFailed": "The fingerprint could not be copied",
      "copy": "Copy",
      "keep": "Keep the fingerprint with the file. The new server asks for it to check the file is the one you saved."
    },
    "cancel": "Cancel",
    "back": "Back",
    "save": "Save",
    "continue": "Continue",
    "database": {
      "title": "Database",
      "body": "One app describes one database.",
      "none": "This server has no database connected yet.",
      "tables": "Tables: {count}",
      "other": "Other databases"
    },
    "about": {
      "title": "About the app",
      "body": "How the app is named and shown where it is installed.",
      "name": "Name",
      "key": "Key",
      "keyFree": "No other app uses {key}",
      "version": "Version",
      "lastSaved": "Last saved: {last} on {date}. This one: {next}.",
      "description": "Description",
      "label": "Made at",
      "labelHint": "Shown where the app is installed. Use a name, not an address.",
      "labelPlaceholder": "This server’s name",
      "nameMissing": "Give the app a name.",
      "keyShape": "A key is 2 to 80 lower-case letters, digits and -, starting with a letter.",
      "keyTaken": "That key belongs to an app on adminium.dev. Pick another.",
      "keyElsewhere": "That key was saved from another database. Pick another.",
      "versionShape": "A version is three numbers, like 1.2.0.",
      "versionSaved": "{version} was already saved. A saved version can’t be saved again.",
      "versionOlder": "{version} is older than {last}, the last one saved. Use a higher version.",
      "labelAddress": "That looks like an address. Use a name, not an address.",
      "icon": "Icon"
    },
    "group": {
      "tables": "Tables",
      "pages": "Pages",
      "roles": "Roles",
      "automations": "Automations",
      "emailTemplates": "Email templates",
      "documents": "Documents",
      "reports": "Reports",
      "invoiceLayouts": "Invoice layouts",
      "scheduledReports": "Scheduled reports",
      "publicEndpoints": "Public access",
      "views": "Saved views",
      "payments": "Payments setup",
      "instance": "This server’s look and words"
    },
    "views": {
      "sharedOf": "{shared} of {total} shared",
      "isShared": "Shared in the app",
      "notShared": "Not shared · see Check",
      "shared": "{shared} of {total}"
    },
    "deps": {
      "title": "Other things use {name}",
      "body": "If {name} stays out, these lose what they point to.",
      "group": "{group} ({count})",
      "links": "Tables that link to it ({count})",
      "leaveAll": "Leave them all out",
      "keepColumns": "Keep the columns, drop the links",
      "keep": "Keep {name}"
    },
    "check": {
      "noteProblems": "Fix what blocks saving to save.",
      "noteSecret": "Clear or leave out the saved secret to save.",
      "noteChoices": "{count, plural, one {Answer # choice to save.} other {Answer # choices to save.}}",
      "body": "What goes in the file, and what needs you first.",
      "blocks": "Blocks saving",
      "choices": "Needs a choice",
      "after": "After you install",
      "info": "For your information",
      "checking": "Checking the file again…",
      "backToInclude": "Back to What to include",
      "afterNote": "Passwords, keys and addresses are never in the file. The new server lists these until they are done.",
      "undo": "Undo",
      "views": "{count, plural, one {# saved view belongs to a person. Make it shared in the app to take it along.} other {# saved views belong to people. Make a view shared in the app to take it along.}}",
      "answer": {
        "makeShared": "Make shared",
        "carry": "Carry as text",
        "leaveOut": "Leave it out",
        "clear": "Clear this field",
        "keep": "It is not a key",
        "carryKey": "Keep them unique together"
      },
      "done": {
        "clear": "The field will be empty in the file. Nothing on this server changes.",
        "leaveOutColumn": "The column is left out of the file. The table on this server is unchanged.",
        "leaveOut": "It is left out of the file. Nothing on this server changes.",
        "keep": "Marked as not a key. It goes in as written.",
        "carry": "It goes in as text. The column on this server is unchanged.",
        "makeShared": "It goes in as a shared view of the app. Here it stays as it is.",
        "carryKey": "It goes in with those columns kept unique together, and no key. The table on this server is unchanged."
      },
      "secret": "{kind} ‘{item}’ · {field} · holds a saved secret of this server.",
      "secretLikely": "{kind} ‘{item}’ · {field} · looks like a key.",
      "noType": "{column} has no matching type. Carry it as text, or leave it out.",
      "columnName": "{column} has a name an app file cannot hold. Leave it out, or rename it first.",
      "compositeKey": "{table} is keyed by several columns together. Carry them kept unique together, or leave the table out.",
      "pageTable": "‘{page}’ shows a table that is not in the app. Leave the page out, or put its table in.",
      "emailEnglish": "‘{email}’ has no US English text, which an app’s mail needs. Leave it out, or write one first.",
      "rowsPersonal": "{column} is personal or looks like a key, and every row needs a value in it. Include its values, or leave the rows of {table} out.",
      "rowsCycle": "The rows of {table} need rows of another table that need them back. Leave the rows of one of them out.",
      "noPage": "An app needs at least one page. Include a page of this database.",
      "docsLink": "What each group means",
      "named": "{kind} ‘{item}’",
      "personalView": "‘{view}’ is somebody’s own view. Make it a shared view of the app, or leave it out.",
      "ruleEmailEnglish": "‘{rule}’ sends a mail with no US English text, which an app’s mail needs. Leave the rule out, or write one first.",
      "ruleBuiltinEmail": "‘{rule}’ sends a built-in mail, which is not saved in an app. Leave the rule out, or change it first.",
      "ruleAppEmail": "‘{rule}’ sends a mail of an installed app, which is not saved in this one. Leave the rule out, or change it first.",
      "ruleTellsPeople": "‘{rule}’ tells people by name, and an app tells roles. Leave it out, or change it to tell a role first.",
      "ruleRoles": "‘{rule}’ tells only roles that are not in the app (a built-in role, or one left out). Leave it out, or change it to tell another role first.",
      "rowsHidden": "{column} never travels (a code a shared link opens its row with, or a column your role does not read), and every row needs a value in it. Leave the rows of {table} out."
    },
    "planFailed": "The file could not be checked",
    "saveFailed": "Could not save. Nothing was written. Try again.",
    "tryAgain": "Try again",
    "quick": {
      "title": "Save {database} as an app",
      "body": "Everything on {database} goes in, without rows. Nothing on this server changes.",
      "summary": "{tables, plural, one {# table} other {# tables}}, {pages, plural, one {# page} other {# pages}}, {roles, plural, one {# role} other {# roles}}, {automations, plural, one {# automation} other {# automations}} and {more, plural, one {# more thing} other {# more things}}.",
      "hide": "Hide them",
      "show": "Show them",
      "viewsNote": "Saved views belong to people, so none go in until they are shared.",
      "checking": "Checking what the file would hold…",
      "ready": "Ready to save",
      "needs": "{count, plural, one {# thing needs a choice} other {# things need a choice}}",
      "viewsNeed": "{count, plural, one {# saved view belongs to a person} other {# saved views belong to people}}",
      "more": "More choices",
      "review": "Review choices"
    },
    "inventoryFailed": "This database could not be read for saving",
    "saved": {
      "title": "Saved from here",
      "emptyTitle": "Nothing saved yet",
      "empty": "Save as app turns a database’s dashboard into a file you can install on another server.",
      "when": "saved {date}",
      "by": "by {person}",
      "copy": "Copy fingerprint",
      "again": "Download again",
      "newer": "Save a newer version",
      "docsLink": "About saved versions",
      "notDownloadable": "Download again is not open to you: its copy is gone, or it carries something you do not have the rights for."
    },
    "entry": {
      "button": "Save as app",
      "which": "Save which database?",
      "tables": "{count, plural, one {# table} other {# tables}}"
    },
    "kind": {
      "table": "Table",
      "column": "Column",
      "page": "Page",
      "view": "Saved view",
      "role": "Role",
      "automation": "Automation",
      "email": "Email template",
      "document": "Document",
      "report": "Report",
      "invoice": "Invoice layout",
      "schedule": "Scheduled report",
      "public": "Public access",
      "payments": "Payments setup",
      "rows": "Rows",
      "addOn": "Add-on",
      "optionList": "Option list",
      "setting": "Setting",
      "instance": "Look and words",
      "file": "File",
      "app": "App"
    },
    "after": {
      "webhook": "The web address of ‘{rule}’",
      "webhookHeader": "The header values of ‘{rule}’",
      "addresses": "The fixed addresses of ‘{rule}’",
      "systemGrant": "The {role} role’s console rights (they never travel)",
      "paymentKey": "The payment keys for {item}",
      "documentRecipient": "Who receives ‘{document}’",
      "senders": "{count, plural, one {The sender address for # email template} other {The sender address for # email templates}}",
      "schedules": "{count, plural, one {Who receives the # scheduled report} other {Who receives the # scheduled reports}}",
      "instanceSender": "Who the system email ‘{email}’ is sent from",
      "addOnCredentials": "The keys and passwords of {addOn}",
      "addOnSetting": "The {setting} setting of {addOn}",
      "bankAccount": "The bank account a transfer is paid into (paying by transfer stays off until then)",
      "contact": "The contact address and phone of ‘{item}’",
      "paymentLines": "The payment lines (where to pay) of ‘{item}’"
    },
    "info": {
      "wildcard": "{roles, plural, one {# role can use every table.} other {# roles can use every table.}} {tables, plural, one {In the app they cover this # table only.} other {In the app they cover these # tables only.}}",
      "builtinRoles": "{count, plural, one {The # built-in role stays behind.} other {The # built-in roles stay behind.}}",
      "minVersion": "Needs Adminium {version} or newer.",
      "viewNotCarried": "{table} is a view of the database, not a table: an app makes tables only, so it is left out.",
      "tableNoColumns": "{table} has no column an app file can hold, so it is left out.",
      "keyFieldNotCarried": "The column {table} names its rows by is left out, so the target names them its own way.",
      "existingCustomers": "{table} lets existing customers get marketing mail. An install never switches that on: whoever sends campaigns there decides it, with their own tick.",
      "keyNotUnique": "{table} is carried without its key, and its key columns cannot be kept unique together.",
      "enumEmpty": "{column} allows an empty answer, which an app file’s choices cannot hold; it is left off the list.",
      "longText": "{column} has a length limit an app file does not keep; it travels as text of any length.",
      "timestampZone": "{column} keeps a time without a zone; an app file makes it a time with a zone.",
      "keyNumbered": "{column} is a number key the database does not count itself; an install makes it count.",
      "semanticNotCarried": "{column} was marked as a kind of value an app file cannot name; the target guesses it again.",
      "uniqueTextWidth": "{column} is unique and of any length; an app file gives it a length limit so every database can keep it unique.",
      "columnFieldNotCarried": "{column} keeps a setting here only: an app file cannot hold it as it is.",
      "linkRemoval": "{column} was taken off a link Adminium guessed; the target guesses its links again.",
      "linkTableLeftOut": "{column} links to a table that is not in the app, so it is carried as a plain column.",
      "linkNotToKey": "{column} links to a column that is not its table’s one key; an app file links only to a key, so it is carried as a plain column.",
      "defaultNotCarried": "{column} has a default the database works out; an app file cannot carry it, so the target’s column has none.",
      "columnRule": "{column} keeps a rule here only: an app file cannot carry it as it is.",
      "tableRule": "{table} keeps a rule or setting here only: an app file cannot carry it as it is.",
      "uniqueNotCarried": "{table} keeps some columns unique together in a way an app file cannot hold; the target goes without it.",
      "indexNotCarried": "{table} has an index an app file cannot hold; the target goes without it.",
      "stateRole": "A move between the states of {table} is kept for a role that is not in the app; it keeps the roles that are, or is left out if none is.",
      "listNotCarried": "An app file cannot hold this list as it is, so it is left out.",
      "appTableRenamed": "{table} is an installed app’s table, saved under another name, so the install could not find it.",
      "rowsTableLeftOut": "The rows of {table} stay behind: the table is not in the app.",
      "rowsPrivate": "{table} is private: only the people its rows belong to write it, so it starts empty.",
      "rowsViewGone": "The view chosen for {table} is not there any more: its rows are picked in key order.",
      "rowsViewUnread": "The view chosen for {table} filters in a way the save cannot read: its rows are picked in key order.",
      "rowsFirst": "Only the first rows of {table} travel. Pick a saved view to choose others.",
      "rowsPersonalEmpty": "{column} holds personal data or looks like a secret: its values stay behind and the rows carry it empty. Tick it to carry them.",
      "rowsPersonalLeftOut": "{column} holds personal data or looks like a secret: its values stay behind, and the target fills its default. Tick it to carry them.",
      "rowsPeople": "{column} holds or names staff members: people never travel, so the rows carry it empty.",
      "rowsFiles": "Some files in the rows of {table} stay behind (only pictures travel, and only in sample rows); those cells are empty.",
      "rowsBytes": "Raw bytes in the rows of {table} cannot travel in an app file; those cells are empty.",
      "rowsJson": "Some json values in the rows of {table} hold keys starting with “@”, which an app file reads as directions; those cells are empty.",
      "rowsParentEmpty": "Some rows of {table} carry {column} empty: the rows it names do not travel with them.",
      "rowsParentLeftOut": "Some rows of {table} stay behind: they need {column}, and the rows it names do not travel with them.",
      "rowsCycleEmpty": "Some sample rows of {table} carry {column} empty: they and the rows they name point at each other, and sample rows are written in one pass.",
      "rowsCode": "{column} is a code Adminium makes: its values never travel, whatever is ticked, and the target makes new ones.",
      "rowsLinkCode": "{column} is the code a shared link opens its row with: its values never travel, whatever is ticked.",
      "rowsUnreadable": "{column} is not shown to your role: its values never travel, whatever is ticked.",
      "widgetTable": "A card reads a table that is not in the app, so the card was left out.",
      "columnTable": "A column counts rows of a table that is not in the app, so the column was left out.",
      "formField": "A form field picks rows of a table that is not in the app, so the field was left out.",
      "pageLink": "A link opens a page that is not in the app, so it will lead nowhere there.",
      "instanceValue": "An entry names something that exists only on this server (a person, a role, a record of its own), so it was left out.",
      "destination": "Files go to the default storage of the server the app is installed on.",
      "tabTable": "A related tab shows a table that is not in the app, so the tab was left out.",
      "measureTable": "A page total adds up a table that is not in the app, so the total was left out.",
      "viewsTooMany": "The page already carries as many views as an app file holds, so this one was left out.",
      "pageUnreadable": "The page has no document Adminium can read, so it was left out.",
      "pageDisabled": "The page is switched off here; it is switched on where the app is installed.",
      "limitTable": "A limit names a table that is not in the app, so that part of the limit is left out.",
      "addOnTableAction": "Export and import on an add-on’s table are not carried; the role gets them by hand.",
      "grantTable": "A grant on a table that is not in the app is left out.",
      "grantPage": "A grant on a page that is not in the app is left out.",
      "grantAddOn": "A grant on the settings of an add-on this database does not have is left out.",
      "appScreens": "A grant on another app’s screens is not carried.",
      "appScreensAll": "A grant on the screens of every app is not carried.",
      "screensOnly": "The app has no screens of its own, so the role opens the dashboard.",
      "builtinEmail": "A built-in mail is not saved in an app.",
      "emailMissing": "This mail has no live text, so it is left out.",
      "emailNotSent": "No rule of the app sends this mail and it is not a campaign, so it is left out.",
      "emailNotOurs": "This mail belongs to an installed app, so it is left out.",
      "builtinEmailEdited": "An edited built-in mail travels with this server’s look and words, not in this app.",
      "emailFileMissing": "A file this mail carries could not be read, so it is left out.",
      "emailFileKind": "A file this mail carries is not a kind an app’s mail may carry, so it is left out.",
      "emailLanguageEmpty": "A language of this mail has no subject or nothing left to send, so that language is left out.",
      "emailHtml": "An app’s mail may not hold an HTML block, so that block is left out.",
      "emailLibraryPicture": "A picture from the Files library does not travel in a mail’s text, so that block is left out.",
      "emailRowsTable": "A block lists the rows of a table that is not in the app, so that block is left out.",
      "emailBlockStyle": "How some blocks look (their padding, colours and borders) is not saved in an app.",
      "emailDocument": "A document drawn for each mail is not carried; only files are.",
      "ruleNoDatabase": "This rule is not tied to a database, so it is not saved in an app.",
      "ruleUnfinished": "This rule is not finished, so it is left out.",
      "rulesTooMany": "The app already carries as many rules as a file holds, so this one is left out.",
      "ruleTable": "This rule reads a table that is not in the app, so it is left out.",
      "ruleRole": "A role this rule tells is not in the app (a built-in role, or one left out), so it is not told.",
      "ruleEmailLeftOut": "This rule sends a mail you left out, so it is left out too.",
      "ruleStep": "This rule has a step an app cannot carry, so it is left out.",
      "ruleDocument": "This rule draws a document that is not in the app, so it is left out.",
      "documentTrigger": "What draws it cannot be said in a file: it arrives drawn by hand only.",
      "documentOff": "It is switched off here, so it is not saved.",
      "cannotSay": "It cannot be said in a file as it is, so it is not saved.",
      "ownLanguage": "It is a language made here: it is switched on where the app is installed only if that server has it too.",
      "defaultLanguageOff": "The language everybody starts in is switched off here, so which language comes first stays out.",
      "instanceLeft": "A saved app cannot carry this as it is, so it stays out.",
      "wordsCut": "There are more changed words than a saved app carries: the rest stay out.",
      "instanceEmailHtml": "This system email holds an HTML block, which a saved app cannot carry: it stays out.",
      "instanceEmailLook": "The look of this system email (its name, mark and colour) stays here: it is sent with the look of the server it is installed on.",
      "instanceEmailStyle": "The block styles of this system email stay here: its blocks travel in the plain style.",
      "instanceEmailFiles": "What this system email attaches stays as the server it is installed on has it.",
      "secretSetting": "A secret setting never travels: it is set again on the server the app is installed on, if it is needed there.",
      "instanceNothing": "Nothing of this server’s look, languages, wording, system emails or settings was changed, so none of it travels.",
      "instanceTicked": "This server’s look, languages, wording, system emails and settings travel. They are written over the server it is installed on only when the person installing ticks them.",
      "logoLeft": "The logo could not be carried (it is gone from the Files library, cannot be read, or is not a PNG, JPEG, WebP, GIF or SVG picture), so it stays out.",
      "faviconLeft": "The browser tab icon could not be carried (it is gone from the Files library, cannot be read, or is not a PNG, JPEG, WebP, GIF or SVG picture), so it stays out.",
      "appFromFile": "It was installed from a file. Its tables, pages and rules stay with it; save it again where it was made.",
      "appsTooMany": "The file already names as many apps as it can: install this one on the target first.",
      "appRequired": "It must be installed on the target database first, at the version it has here or later.",
      "addOnNotHere": "It is named by what is saved but is not installed here, so any version of it is asked for.",
      "addOnsTooMany": "The file already names as many add-ons as it can: install this one on the target by hand.",
      "payableLeftOut": "It is not saved as payable: its table, a column of it, or its set-up cannot travel.",
      "paymentWayNarrowed": "It is offered here for some payable tables only; after installing it is offered for all of them until that is chosen again.",
      "payPageContacts": "The pay page’s logo and contact details are not saved: they are set again after installing.",
      "paymentsLeftOut": "The payments set-up cannot be said in a file, so it is not saved.",
      "publicScopeByHand": "A public scope written by hand cannot be said in a file, so it is not saved.",
      "publicKeyLeftOut": "This key cannot be said in a file as it is, so it is not saved. Make one again after installing if it is needed.",
      "publicShared": "It is served through another key too, which is not saved that way: after installing it is served through one key only.",
      "publicUnused": "No key that is saved serves it, so it is not saved.",
      "publicNarrowed": "What strangers may filter, search or sort by is not saved: after installing they may do less here.",
      "publicKeysNew": "New keys are made when it is installed: the apps that call it need the new key, and its allowed origins are set again.",
      "pictureLeftOut": "A picture linked from elsewhere is not saved: put it in again after installing.",
      "customerLines": "Its example customer and delivery lines are not saved: they may name a real person.",
      "scheduleLeftOut": "The page it reports on is not saved, so it is not saved either."
    },
    "icon": {
      "coffee": "Coffee",
      "bean": "Bean",
      "flame": "Flame",
      "package": "Package",
      "store": "Shop",
      "truck": "Truck",
      "leaf": "Leaf",
      "sprout": "Sprout",
      "shoppingBag": "Shopping bag",
      "receipt": "Receipt",
      "warehouse": "Warehouse",
      "cupSoda": "Cup"
    },
    "problem": {
      "instanceId": "The file would hold an id of this server at {place}, so it cannot be made. Leave out what holds it, then check again.",
      "instanceIdNoPlace": "The file would hold an id of this server, so it cannot be made. Leave out what holds it, then check again.",
      "manifest": "The file would not pass the checks every app file meets at {place}, so it cannot be made. Leave out what it names, then check again.",
      "manifestNoPlace": "The file would not pass the checks every app file meets, so it cannot be made. Leave out what it names, then check again.",
      "plan": "Installing the file would be refused at {place}, so it cannot be made. Leave out what it names, then check again.",
      "planNoPlace": "Installing the file would be refused, so it cannot be made. Leave out what it names, then check again.",
      "other": "The file cannot be made as it is. Leave out what was added last, then check again."
    },
    "error": {
      "snapshotMissing": "This database has not been read yet. Refresh its schema, then save.",
      "keyElsewhere": "An app with this key was saved from another database. Give this app another key.",
      "versionSaved": "This version was saved before. Save a newer version.",
      "versionOlder": "A higher version was saved before. Save a version above it.",
      "instanceNotYours": "Saving the look, languages, wording and system emails needs managing settings.",
      "rowsNotYours": "Saving rows needs reading and exporting the whole table, and personal columns need reading them. Leave out what you may not save.",
      "filesNotYours": "The app carries files from the Files library, and saving them needs managing files.",
      "tableNotYours": "You may not save a table you cannot read, nor a page or a public endpoint of one. Leave it out, then save again.",
      "viewNotYours": "You may share only your own views. Leave out a view that is not yours, then save again.",
      "refused": "The file cannot be made. Fix what blocks saving in Check, then save again.",
      "needsAnswers": "Something in Check still needs an answer. Answer it, then save again.",
      "downloadNotYours": "You may not download this file again: it carries something you do not have the rights for."
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "Choose a database",
      "chooseWhere": "Choose where {app} goes.",
      "counts": {
        "after": "{count, plural, one {# thing after you install} other {# things after you install}}",
        "choices": "{count, plural, one {# choice} other {# choices}}",
        "outside": "{count, plural, one {# outside address} other {# outside addresses}}",
        "screens": "{count, plural, one {# screen} other {# screens}}",
        "tables": "{count, plural, one {# table} other {# tables}}"
      },
      "hideReview": "Hide the review",
      "installOn": "Install on",
      "showReview": "Show the review",
      "update": "This file is newer. Every copy of {app} is updated: {databases}."
    },
    "cancel": "Cancel",
    "choice": {
      "addTo": "Add to {name}",
      "create": "Create workspace {name}",
      "createHint": "The databases the apps go into are put in it.",
      "existing": "Add to an existing workspace",
      "existingHint": "Pick it below.",
      "existingLabel": "Existing workspace",
      "first": "Everyone’s menu groups by workspace from now on. Databases in none show under Other databases.",
      "none": "No workspace",
      "noneHint": "The databases stay in Other databases.",
      "noneHintFirst": "The databases stay as they are in the menu.",
      "noneYet": "No workspaces on {server} yet",
      "title": "Workspace"
    },
    "close": "Close",
    "copied": "Copied",
    "copy": "Copy",
    "done": {
      "chooseRest": "Choose a database for the rest",
      "inExisting": "They are on {server}, in the workspace {workspace}.",
      "inNew": "They are on {server}, in the new workspace {workspace}.",
      "installed": "Installed",
      "notInstalled": "Not installed",
      "notFinished": "not finished",
      "on": "They are on {server}.",
      "onDatabase": "on {database}",
      "openWorkspace": "Open the workspace",
      "rest": "Install the rest",
      "stoppedPartWay": "{done} of {total} installed. {app} stopped part way. Nothing was removed, and Install the rest finishes from where it stopped.",
      "title": "{done} of {total} apps are installed",
      "waiting": "not installed yet",
      "what": "What happened",
      "workspace": "Workspace",
      "workspaceGone": "They are on {server}. The workspace {workspace} was deleted, so the rest are in no workspace."
    },
    "error": "Something went wrong",
    "install": {
      "apps": "{count, plural, one {# app} other {# apps}}",
      "appsIntro": "Each app installs on its own database. One that is refused does not stop the others.",
      "appsTitle": "Apps in the file",
      "back": "Back",
      "badge": "Workspace file",
      "button": "{count, plural, one {Install # app} other {Install # apps}}",
      "buttonBoth": "{installs, plural, one {Install # app} other {Install # apps}}, {updates, plural, one {update #} other {update #}}",
      "buttonUpdate": "{count, plural, one {Update # app} other {Update # apps}}",
      "checkIntro": "The apps in {workspace} go onto {server}. Nothing changes until you press Install.",
      "checkTitle": "Check before you install",
      "failed": "The install did not run",
      "footer": "Step {n} of {total} · {file}",
      "noDatabases": {
        "body": "Apps go onto databases that are connected. Connect a database first, then come back to this file.",
        "title": "No database here yet"
      },
      "progress": "Install progress",
      "reading": "Reading the workspace file…",
      "steps": {
        "bundle": "Bundle",
        "done": "Done",
        "review": "Review"
      },
      "summary": {
        "refused": "{apps} {count, plural, one {is refused.} other {are refused.}} The others install.",
        "refusedAll": "{apps} {count, plural, one {is refused.} other {are refused.}}",
        "waiting": "{ready} {count, plural, one {installs now.} other {install now.}} Make the choices for {apps} to add {others, plural, one {it} other {them}}.",
        "waitingAll": "Choose a database for {apps}, and answer its review."
      },
      "title": "Install a workspace file",
      "workspaceGone": {
        "title": "The workspace was deleted",
        "body": "The workspace {workspace} was deleted after the first apps were installed. The rest install in no workspace."
      }
    },
    "refusal": {
      "extra": "The file carries something its list of apps does not name.",
      "integrity": "An app inside is not the file that was saved: its fingerprint does not match.",
      "mismatch": "An app inside is not the app the file says it is.",
      "missing": "An app the file names is not in it.",
      "nested": "A workspace file inside a workspace file is not installed.",
      "title": "This workspace file can’t be installed",
      "twoInstances": "Two apps inside carry the server settings. A workspace file carries them with one app at most.",
      "app": "This app can’t be installed on that database as it is.",
      "plan": "This app can’t be installed on that database as it is. Open it to see what stands in the way."
    },
    "save": {
      "button": "Save workspace",
      "include": "Include {database}",
      "intro": "Each database becomes an app inside one file. Nothing on this server changes.",
      "key": "Key",
      "lastSaved": "Last saved {version}",
      "moreChoices": "More choices",
      "choicesTitle": "More choices for {database}",
      "name": "Name",
      "needChoice": "{count, plural, one {# thing needs a choice} other {# things need a choice}}",
      "noneIncluded": "Tick at least one database.",
      "ready": "Nothing needs a choice.",
      "save": "Save",
      "settings": {
        "from": "From {database}",
        "help": "The look, languages, wording and system emails of this server travel with one app at most.",
        "label": "Server settings",
        "none": "None"
      },
      "subtitle": "Workspace · {count, plural, one {{n} database} other {{n} databases}}",
      "title": "Save {workspace} as one file",
      "tooBig": "This workspace file would be larger than {size}. Leave out a database or its sample rows and try again.",
      "useMoreChoices": "Use More choices on an app to make its choices.",
      "useChoices": "Use these choices",
      "version": "Version",
      "leaks": "The workspace file would carry a secret or an id of this server in a workspace, database or label name. Rename it, then save again."
    },
    "saved": {
      "copyApp": "Copy the fingerprint of {file}",
      "copyFile": "Copy the file’s fingerprint",
      "done": "Done",
      "download": "Download",
      "fingerprint": "Fingerprint",
      "inside": "Apps inside",
      "intro": "Download it to install it on another server.",
      "keep": "Keep the fingerprints with the file. The new server asks for them to check the file is the one you saved.",
      "title": "{workspace} is saved as one file"
    },
    "saves": {
      "again": "Save a newer version",
      "copy": "Copy fingerprint",
      "download": "Download again",
      "label": "Workspace files saved here",
      "saved": "saved {date} · {size}"
    },
    "status": {
      "checking": "Checking",
      "choice": "Needs a choice",
      "installed": "Installed · {version}",
      "ready": "Ready",
      "refused": "Refused",
      "stopped": "Stopped",
      "update": "Update · {from} → {to}",
      "updated": "Updated"
    },
    "waiting": {
      "discard": "Discard",
      "label": "Workspace files waiting",
      "review": "Review and install",
      "staged": "{workspace} is uploaded and waits to be installed.",
      "stopped": "{workspace}: {done} of {total} installed. The install stopped part way."
    },
    "docsLink": "How workspace files work",
    "saveRefusal": {
      "changed": "The workspace file came out different from the one saved. Save the workspace again.",
      "tooLarge": "This workspace file would be larger than 128 MB. Leave out a database or its sample rows and try again.",
      "appTooLarge": "An app would be larger than 32 MB. Leave out its sample rows and try again.",
      "empty": "Choose at least one database to save.",
      "tooMany": "A workspace file holds too many apps. Leave out a database.",
      "notMember": "Some of those databases are not in this workspace.",
      "duplicate": "Each database becomes one app: name it once.",
      "duplicateKey": "Two apps would have the same key. Give each its own.",
      "instanceFrom": "The server settings travel with one of the apps saved."
    }
  },
  "apps": {
    "copies": {
      "on": "on {database}",
      "updateEvery": "Update every copy",
      "screensFirstOnly": "This app’s screens open for its first install only. Its pages, tables and rules work here.",
      "screensFirstOnlyOn": "This app’s screens open for its first install only, on {database}. Its pages, tables and rules work here.",
      "uninstallNote": "Removes {app} from {database}: its pages and rules there. Keeps the tables and their rows.",
      "uninstall": "Uninstall {app} from {database}",
      "docsLink": "How the copies of one app update"
    },
    "page": {
      "versionOnly": "Version {version}",
      "ownVersion": "Version {version} · Your own app",
      "uploadNewer": "Upload a newer version",
      "uninstallNoteBefore": "Removes the app’s pages and rules. Keeps the tables and their rows — they were here before the app.",
      "uninstallNote": "Removes the app’s pages and rules. Keeps the tables and their rows.",
      "madeOn": "Version {version} · Your own app · made on {date}",
      "madeAt": "Version {version} · Your own app · made at {label} on {date}"
    },
    "added": {
      "onlyHere": "On {database} only.",
      "pagesOnly": "Pages only. This app has no screens of its own.",
      "pages": "Pages",
      "emailTemplates": "Email templates",
      "scheduledReports": "Scheduled reports",
      "roles": "Roles",
      "title": "What it added",
      "nothing": "Nothing of its own yet."
    },
    "own": {
      "badge": "Your own app",
      "madeOn": "Made on {date}",
      "madeAtList": "Made at {label} · {date}"
    },
    "afterInstall": {
      "item": {
        "webhookHeader": "Fill in the header value of '{name}'",
        "webhook": "Add the web address to '{name}'",
        "address": "Add the email address to '{name}'",
        "document": "Choose the document '{name}' sends",
        "delivery": "Choose where '{name}' is mailed",
        "recipients": "{count, plural, one {Choose who receives the scheduled report} other {Choose who receives the # scheduled reports}}",
        "sender": "{count, plural, one {Set the sender address for # email template} other {Set the sender address for # email templates}}",
        "paymentKey": "Add the keys for '{name}'",
        "bankAccount": "Add the bank account for '{name}'",
        "systemGrant": "Give the {name} role its console rights",
        "outbound": "Check what '{name}' sends out, then switch it on",
        "other": "Fill in '{name}'",
        "paymentsSwitch": "Switch on payments for this app in Payments"
      },
      "link": {
        "automation": "Open the rule",
        "emailTemplates": "Open email settings",
        "reports": "Open reports",
        "roles": "Open roles",
        "payments": "Open payments",
        "documents": "Open documents",
        "settings": "Open settings"
      },
      "needs": {
        "automations": "Needs someone who manages automations",
        "settings": "Needs someone who manages settings",
        "reports": "Needs someone who manages reports",
        "roles": "Needs someone who manages roles",
        "payments": "Needs someone who manages payments",
        "apps": "Needs someone who manages apps"
      },
      "hidden": "After you install is hidden",
      "count": "{done} of {total} done",
      "allSet": "All set",
      "allSetBody": "Every step after installing is done.",
      "hide": "Hide",
      "title": "After you install",
      "seenDone": "Done",
      "doneBy": "Done by {name} {when}"
    },
    "look": {
      "part": {
        "logo": "logo",
        "colours": "colours",
        "languages": "{count, plural, one {# language} other {# languages}}",
        "wordings": "{count, plural, one {# wording} other {# wordings}}",
        "systemEmails": "{count, plural, one {# system email} other {# system emails}}",
        "settings": "{count, plural, one {# setting} other {# settings}}"
      },
      "undone": "The look and languages are back to what was here before",
      "row": {
        "logo": "Logo",
        "colours": "Colours",
        "languages": "{count, plural, one {# language · {names}} other {# languages · {names}}}",
        "wordings": "{count, plural, one {# wording} other {# wordings}}",
        "systemEmails": "{count, plural, one {# system email} other {# system emails}}",
        "settings": "{count, plural, one {# setting} other {# settings}}"
      },
      "title": "The look and languages",
      "body": "Applied from the file on {date}: {parts}.",
      "undo": "Undo",
      "confirmTitle": "Put back what was here before?",
      "confirmSubtitle": "The look and languages · {app}",
      "confirmBody": "These were applied from the file on {date}. Undo puts back what this server had before.",
      "changedSince": "changed since, left as they are",
      "untouched": "Pages, rules and data are not touched.",
      "putBack": "Put it back"
    },
    "editable": {
      "folderExists": "{folder} already exists here. Rename or remove that folder first.",
      "severalInstalls": "{app} is installed on {count, plural, one {# database} other {# databases}}. Remove the others first.",
      "noProject": "Editing screens needs a project folder. Open this server with the Designer to make one.",
      "done": "{app} is editable here",
      "title": "Edit these screens",
      "after": "Open this server with the Designer to change the screens.",
      "body": "The file has the source of these screens. Copy it into this server's project folder to change them in the Designer.",
      "action": "Make it editable here",
      "confirmTitle": "Make {app} editable here?",
      "confirmBody": "Its source is copied to {folder} so the Designer can change it. From then on the app comes from that folder: newer files of it can't be uploaded here.",
      "confirm": "Make it editable"
    },
    "data": {
      "before": "{count, plural, one {# table} other {# tables}}. {before} of them were here before the app."
    }
  },
  "publicWider": {
    "title": "Shows visitors more",
    "intro": "This version changes {count, plural, one {a public endpoint} other {public endpoints}} that visitors already use, so they would see or do more:",
    "columns": "shows {columns}",
    "methods": "takes {methods}",
    "rows": "lets more rows through",
    "more": "reaches more",
    "allow": "Allow it",
    "hold": "Tick “Allow it” to let visitors see more, or keep the running version.",
    "notYours": "Only someone who may manage API keys can allow this."
  },
  "exportEverything": {
    "title": "Export everything",
    "subtitle": "One file with everything you made in this installation.",
    "superAdminOnly": "Only a super admin can export everything.",
    "hub": {
      "heading": "Export everything",
      "body": "One file with everything you made in this installation, to keep or to move to another host.",
      "cta": "Open export"
    },
    "holds": {
      "title": "What the download holds",
      "pages": "Pages",
      "tables": "Tables’ settings",
      "roles": "Roles",
      "views": "Views",
      "apps": "Apps’ settings",
      "files": "Uploaded files"
    },
    "inFile": "In the file",
    "leftOut": "Left out",
    "out": {
      "passwords": "People’s passwords",
      "secrets": "Secrets and keys",
      "rows": "The database rows, unless you {link}",
      "rowsLink": "export the database"
    },
    "downloadEverything": "Download everything",
    "startFailed": "The export could not be started.",
    "expired": "That file expired before it was downloaded. Download everything again.",
    "failed": "The file could not be made.",
    "preparing": "Preparing your file… {percent}%",
    "progressLabel": "Preparing your file",
    "ready": "Ready · {size}",
    "download": "Download",
    "copyLabel": "Copy the command",
    "copied": "Copied",
    "copy": "Copy",
    "move": {
      "title": "Move to another host",
      "server": "On your own server",
      "desktop": "In the desktop app",
      "desktopItem": "Open a project",
      "desktopLine": "Choose {item} and pick the file."
    },
    "putOnline": {
      "title": "Put this online",
      "line": "Run this installation at its own public address."
    },
    "desktop": {
      "title": "Export this project…",
      "line": "On this computer the project makes its own file: in the Designer, open the project’s menu (its name, top left) and choose Export this project….",
      "open": "Open the Designer"
    }
  },
  "ownCode": {
    "addOnsOff": "Uploads are turned off on this server by its operator. Install add-ons from the catalog.",
    "appsOff": "Uploads are turned off on this server by its operator. Install apps from the catalog."
  },
  "operatorHidden": {
    "title": "Your public pages are hidden by the operator.",
    "reason": "Reason: {reason}",
    "reply": "Reply to the operator’s email if this is a mistake.",
    "chip": "Hidden"
  }
} as const;
