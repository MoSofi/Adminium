// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "Back",
  "import": {
    "stepUpload": "Upload",
    "stepMap": "Map columns",
    "stepValidate": "Validate",
    "stepRun": "Import & review",
    "targetLabel": "Target table",
    "targetPlaceholder": "Choose a table page…",
    "notATable": "That page is not a table — pick a table page to import into.",
    "dropTitle": "Drop a CSV file to import",
    "dropHint": "CSV up to 32 MB — the first row must be the header",
    "skipTarget": "Don’t import",
    "mapHint": "{count} data rows in {file} — choose a target for each column.",
    "validating": "Validating…",
    "toValidate": "Validate",
    "validateFailed": "Validation failed.",
    "validationSummary": "{valid} of {total} rows ready to import — {invalid} will be skipped.",
    "allValid": "All rows passed validation",
    "run": "Run import",
    "runSkipping": "Import {valid} rows (skip {invalid})",
    "progressLabel": "Import progress",
    "running": "Importing…",
    "kpiTotal": "Rows in file",
    "kpiCreated": "Created",
    "kpiUpdated": "Updated",
    "kpiSkipped": "Skipped",
    "inconsistent": "Import numbers are inconsistent — total must equal created + updated + skipped.",
    "downloadErrors": "Download the skipped-rows report (CSV)",
    "runFailed": "The import failed.",
    "pasteLabel": "Or paste rows copied from a spreadsheet",
    "pasteFirstRow": "The first row holds the column names",
    "pasteUse": "Use these rows",
    "matchLabel": "Match on",
    "matchNone": "Nothing: every line is new",
    "matchHint": "A line whose value in this column is already in the table is not added a second time.",
    "matchUnmapped": "Lines cannot be matched on {column}: no column of the file is mapped to it.",
    "whenHereLabel": "Lines already here",
    "whenHereSkip": "Leave them as they are",
    "whenHereUpdate": "Update them",
    "previewNew": "New",
    "previewHere": "Already here",
    "previewRefused": "Refused",
    "previewLine": "Line {row}",
    "previewEarlier": "Same as line {line}",
    "previewCapped": "Only the first {judged} of {total} lines were looked at. The rest are judged when the import runs.",
    "previewHooksNotRun": "This project’s own code also checks rows of this table. It runs only when the import runs, so it may still refuse a line shown here.",
    "previewShowMore": "Show more",
    "previewFailed": "The lines could not be looked at before the import.",
    "nothingToBring": "Nothing here would be brought in.",
    "reviewAlreadyHere": "Already here, left as they were: {count}",
    "targetFailed": "That page could not be opened.",
    "noImportRight": "You do not hold the right to import into {table}. Ask an administrator for it.",
    "noReadToMatch": "Matching lines against the rows already there needs the right to read {table}. Match on nothing, or ask an administrator for it.",
    "noUpdateRight": "You do not hold the right to change rows of {table}. Leave the lines already here as they are, or ask an administrator for it.",
    "tooLarge": "This is more than an import takes: 32 MB at most.",
    "issueRequired": "{column}: empty, and a value is needed",
    "issueBadNumber": "{column}: not a number",
    "issueBadBoolean": "{column}: not a yes or a no",
    "issueBadDate": "{column}: not a date",
    "issueBadJson": "{column}: not valid JSON",
    "issueOther": "{column}: {message}",
    "issueExample": "For example “{value}”, on line {row}.",
    "issueExampleLine": "For example on line {row}.",
    "summaryNew": "{count, plural, one {# new line will be brought in.} other {# new lines will be brought in.}}",
    "summaryNewAndUpdate": "{created, plural, one {# new line will be brought in} other {# new lines will be brought in}}, and {updated, plural, one {# line already here updated.} other {# lines already here updated.}}",
    "summaryUpdateOnly": "{count, plural, one {# line already here will be updated.} other {# lines already here will be updated.}}",
    "restHere": "{count} already here will be left as they are",
    "restRefused": "{count} refused",
    "runNew": "{count, plural, one {Bring in # new line} other {Bring in # new lines}}",
    "runNewAndUpdate": "Bring in {created, plural, one {# new line} other {# new lines}} and update {updated}",
    "runUpdateOnly": "{count, plural, one {Update # line} other {Update # lines}}"
  },
  "exports": {
    "tableLabel": "Table",
    "tablePlaceholder": "Choose a table…",
    "notATable": "That page is not a table — pick a table page to export.",
    "formatLabel": "Format",
    "create": "Export",
    "createFailed": "Could not request the export.",
    "retention": "Exports are kept for 30 days, then expire.",
    "statusProcessing": "Processing…",
    "statusReady": "Ready — {rows} rows · click to download",
    "statusFailed": "Failed — {error}",
    "statusCancelled": "Cancelled",
    "statusExpired": "Expired",
    "emptyTitle": "No exports yet",
    "emptyBody": "Request one above — artifacts appear here with their status.",
    "new": "New export",
    "leaveReport": {
      "sampleSkipped": "{count, plural, one {# line about a sample person was left out. Only real staff are in this file.} other {# lines about sample people were left out. Only real staff are in this file.}}"
    }
  },
  "builder": {
    "badge": {
      "key": "Key",
      "linked": "Linked",
      "count": "Count",
      "sum": "Sum",
      "avg": "Average",
      "min": "Min",
      "max": "Max",
      "calculated": "Calculated",
      "masked": "Masked"
    },
    "fold": {
      "sum": "Sum",
      "avg": "Average",
      "min": "Min",
      "max": "Max"
    },
    "gen": {
      "sumOf": "Sum of",
      "average": "Average",
      "min": "Min",
      "max": "Max",
      "count": "{table} count",
      "countSrc": "count of {table} via {column}",
      "foldSrc": "{fn} of {table}.{cols}",
      "linkedSrc": "{table}.{column} via {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{pct}% of {a}",
      "ruleHeader": "{then} or {else}",
      "ruleSrc": "if {a} is over {threshold} then {then}, else {else}"
    },
    "steps": {
      "source": "Source",
      "columns": "Columns",
      "preview": "Preview"
    },
    "title": "New export",
    "subtitle": "Choose a table, pick the columns, check the file, export.",
    "cancel": "Cancel",
    "backToExports": "Back to Data exports",
    "basedOn": "Based on {name}",
    "noAccess": {
      "title": "Nothing to export yet",
      "body": "You do not have export access to any table on this connection. Ask an admin to grant it under {link}.",
      "link": "Roles & access"
    },
    "step": "Step {n} of 3",
    "continue": "Continue",
    "export": "Export",
    "back": "Back",
    "hint": {
      "chooseTable": "Choose a table to continue.",
      "fromAll": "Starting from all columns of {table}.",
      "fromPage": "Starting from a page bound to {table}.",
      "noColumns": "Add at least one column to continue.",
      "dupes": "Two columns have the same header. Rename one to continue.",
      "order": "{n} columns will be written in this order.",
      "readSample": "Read the sample before exporting.",
      "downloads": "The file downloads from Data exports when it is ready."
    },
    "source": {
      "title": "Which table?",
      "search": "Search tables…",
      "meta": "{rows} rows · {cols} columns",
      "metaNoRows": "{cols} columns",
      "usedBy": "Used by {n, plural, one {# page} other {# pages}}",
      "locked": "No export access",
      "lockedToast": "You do not have export access to {table}"
    },
    "startFrom": {
      "title": "Start from",
      "body": "Pick where the column list begins. You can change everything in the next step.",
      "all": "All columns of {table}",
      "page": "The columns of a page — {page}",
      "pageMeta": "{page} · {n} columns · {linked} linked · {totals, plural, one {# total} other {# totals}}",
      "none": "No page is bound to this table"
    },
    "columns": {
      "title": "What goes in the file.",
      "add": "Add columns",
      "inFile": "In your file",
      "summary": "{n} columns · {linked} linked · {totals, plural, one {# total} other {# totals}}",
      "reset": "Reset to table columns",
      "removeAll": "Remove all",
      "empty": {
        "title": "No columns yet",
        "body": "Add columns from the panel, or reset to the table's own columns."
      },
      "dragTitle": "Drag to reorder, or use the arrow keys",
      "reorder": "Reorder {header}",
      "headerLabel": "Header in the file",
      "masked": "Exports as ••••• unless you hold the reveal permission",
      "dupe": "Another column uses this header",
      "removeTitle": "Remove from the file",
      "remove": "Remove {header}"
    },
    "browser": {
      "search": "Search columns…",
      "broken": "That link no longer resolves — start it again.",
      "brokenBack": "Back to all tables",
      "suggested": "Suggested",
      "fromTable": "From {table}",
      "fromTheTable": "From the table",
      "readOnly": "Read-only column",
      "noMatch": "No column matches that search.",
      "allIn": "Every column of this table is already in your file.",
      "linked": "From linked tables",
      "budget": "{used} of {max}",
      "inbound": "Tables that link here",
      "via": "via {column}",
      "count": "Count",
      "aggregate": "Aggregate",
      "add": "Add",
      "singleNote": "Min and Max take one column.",
      "limit": "Limit reached — remove one to add another",
      "fourMax": "Up to four columns",
      "pickNumeric": "Pick a numeric column first",
      "already": "{header} is already in your file",
      "added": "{header} added",
      "calculated": "Calculated",
      "hop": "Add a column, or follow another link outward.",
      "hopLimit": "Three hops is the limit. Add a column here, or step back.",
      "addName": "Add {name}",
      "noRead": "No read access"
    },
    "calc": {
      "arith": "Add or subtract two columns",
      "first": "First column",
      "op": "Operator",
      "second": "Second column",
      "pct": "A percentage of one column",
      "pctLabel": "Percentage",
      "pctOf": "% of",
      "column": "Column",
      "rule": "A rule with a threshold",
      "if": "If",
      "isOver": "is over",
      "then": "then",
      "else": "else",
      "threshold": "Threshold",
      "whenOver": "Value when over",
      "otherwise": "Value otherwise",
      "needTwo": "Add two numeric columns first",
      "needOne": "Add a numeric column first"
    },
    "preview": {
      "title": "Check the file, then export.",
      "fileName": "File name",
      "format": "Format",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "Rows",
      "allRows": "All rows · {n}",
      "allRowsUnknown": "All rows",
      "viewRows": "Rows of a saved view",
      "savedView": "Saved view",
      "viewLabel": "{name} · {filters} filters · {rows} rows",
      "viewLabelNoRows": "{name} · {filters} filters",
      "headerRow": "Header row",
      "tabTable": "Table",
      "tabRaw": "Raw file",
      "sample": "Sample of {n} rows · refreshed {when}",
      "justNow": "just now",
      "minutesAgo": "{n, plural, one {# minute ago} other {# minutes ago}}",
      "refresh": "Refresh",
      "failed": "The sample could not be read.",
      "failedTimeout": "The connection answered too slowly. The export itself has not run.",
      "retry": "Retry",
      "headerOnly": "The file will contain the header row only."
    },
    "summary": {
      "title": "The file",
      "columns": "Columns",
      "rows": "Rows",
      "size": "Estimated size",
      "retention": "Retention",
      "kept": "Kept for 30 days",
      "fileName": "File name"
    },
    "warn": {
      "title": "Worth knowing",
      "masked": "{n, plural, one {# column exports} other {# columns export}} masked",
      "search": "This view has a search term, which an export cannot carry",
      "noRows": "This table has no rows right now"
    },
    "started": {
      "preparing": "Preparing {file} · {rows} rows",
      "ready": "Ready · {rows} rows",
      "noteBusy": "It will appear on Data exports and download from there when it is ready.",
      "noteReady": "Ready. It is also on Data exports if you would rather come back to it later.",
      "download": "Download {format}",
      "busy": "Preparing the file…",
      "another": "Export another",
      "failed": "The export failed."
    },
    "toast": {
      "started": "Export started"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, one {# hour} other {# hours}}",
      "days": "{count, plural, one {# day} other {# days}}",
      "months": "{count, plural, one {# month} other {# months}}",
      "years": "{count, plural, one {# year} other {# years}}"
    },
    "keep": {
      "from": "{period} from {column}",
      "while": "While one of these holds the person ({tables}), then {period} from the last one's end, or from {column} if that is later. Rows about somebody none of these ever held are kept",
      "untilDeleted": "Until someone deletes it",
      "untilRead": "Kept until read, then for {period}",
      "session": "Until you sign out, and {period} at most",
      "floor": "{period}, and never less than a year while records are logged"
    },
    "then": {
      "delete": "Then deleted",
      "empty": "Then {columns} are emptied, and the rest stays",
      "bundle": "Then deleted with its leave year"
    },
    "law": {
      "tax": "Tax law keeps these: erasing someone leaves them until the period ends.",
      "health": "Health law keeps these: erasing someone leaves them until the period ends.",
      "contract": "Contract law keeps these: erasing someone leaves them until the period ends.",
      "safety": "Safety law keeps these: erasing someone leaves them until the period ends.",
      "workingTime": "Working-time law keeps these: erasing someone leaves them until the period ends."
    },
    "readers": {
      "qualified": "{role} ({limits})",
      "none": "No role reads it",
      "private": "Only the person it is about",
      "you": "You",
      "maker": "Whoever made the file"
    },
    "limits": {
      "own": "their own rows",
      "team": "their team's rows",
      "some": "some rows",
      "columns": "some columns"
    },
    "table": {
      "named": "Only a role that names this table can read it.",
      "logged": "Every time someone opens one, it is written to the read log."
    },
    "server": {
      "activity-log": "The activity log: who changed a record, and when",
      "read-log": "The read log: who opened a logged record, and when",
      "sign-ins": "Sign-ins to the app's screens: when, with no address or device",
      "notifications": "Notices sent to you, and when you read them",
      "sessions": "Your signed-in sessions",
      "exports": "Files staff export from a table"
    },
    "always": {
      "top-administrator": "The person who runs this server can technically open everything. Each time they open a logged record through Adminium, it is written to the read log.",
      "outside-the-log": "Someone with direct access to the database or the server's disk is outside what any app can log.",
      "holds": "A record under a hold is kept past its period until the hold is lifted.",
      "away-colleagues": "While you are away, colleagues see only that you are away, and only up to today. They never see why.",
      "away-planned": "Time off that hasn't started yet shows to colleagues as Away.",
      "away-managers": "Your manager and HR see the full dates and the type.",
      "account-number": "Managers see an internal account number on their reports' rows. It names nobody and opens nothing.",
      "exports-name-no-row": "An export names no row, so erasing someone does not search it. It is deleted when its period ends."
    }
  },
  "myData": {
    "about": "This download holds what is kept under the email address you signed in with.",
    "alone": "These entries were found by the address alone. Nothing on them says whose they are, so if somebody else uses the address too, they may be theirs:",
    "entries": "{count, plural, one {# entry} other {# entries}}",
    "others": "Entries with another person’s name on them are not included. To find out whether anything else is kept about you, ask the business."
  }
} as const;
