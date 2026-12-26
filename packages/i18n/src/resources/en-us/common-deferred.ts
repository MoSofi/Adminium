// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/common.json (its builder, kb, about, team, quietHours, security, reports, changelog, onboarding, audit, capabilities, palette, account, templates, consent, shownIn, workspaces, appFiles, appCopies, operatorLock, operatorSwitches, demo, board, calendar, scheduler, chat, planning, trial, setup, prefs, notifications, desktop, slipCode, confirmPerson, settings, projectAction, views, analytics, statusLink, signOutKept groups: en-US's deferred part of `common`) — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "builder": {
    "view": "View",
    "edit": "Edit",
    "done": "Done",
    "addWidget": "Add widget",
    "saveLayout": "Save layout",
    "saving": "Saving…",
    "savedShort": "Saved",
    "options": "Dashboard options",
    "resetLayout": "Reset layout",
    "resetTitle": "Reset to the shared layout?",
    "resetBody": "This removes your personal changes and restores the dashboard everyone sees. Your data isn’t affected.",
    "resetConfirm": "Reset layout",
    "resetDone": "Layout reset to the shared default.",
    "sharedNote": "You’re editing the shared dashboard everyone sees.",
    "personalNote": "You’re editing your personal layout — only you see these changes.",
    "sampleNote": "The cards show sample numbers while you edit. Your data comes back when you finish editing.",
    "savedShared": "Dashboard saved for everyone with access.",
    "empty": "This dashboard has no widgets yet.",
    "emptyAction": "Add a widget",
    "palette": {
      "title": "Add a widget",
      "count": "{count} widgets",
      "searchLabel": "Search widgets",
      "searchPlaceholder": "Search widgets…",
      "clear": "Clear search",
      "noResults": "No widgets match “{query}”.",
      "add": "Add {name}",
      "added": "{name} added."
    },
    "inspector": {
      "title": "Configure widget",
      "empty": "This widget has no options to configure.",
      "locked": "Locked",
      "lockedHint": "This field is set by the source and can’t be edited here.",
      "selectPlaceholder": "Select…",
      "increment": "Increase",
      "decrement": "Decrease",
      "done": "Done"
    },
    "item": {
      "configure": "Configure {name}",
      "duplicate": "Duplicate {name}",
      "remove": "Remove {name}",
      "removed": "{name} removed.",
      "duplicated": "{name} duplicated.",
      "unboundHint": "This widget shows sample data here and on the live page. Open Configure to connect it to a table.",
      "unbound": "Sample data"
    },
    "families": {
      "kpi": "KPIs",
      "charts": "Charts",
      "tables": "Tables",
      "feeds": "Feeds",
      "calendar": "Calendar",
      "boards": "Boards",
      "geo": "Maps",
      "media": "Media",
      "communication": "Communication",
      "forms": "Forms",
      "chrome": "Navigation",
      "system": "System",
      "domain": "Domain"
    },
    "versions": "Versions",
    "versionsEmpty": "No saved versions yet",
    "saveAsVersion": "Save as version",
    "saveVersionTitle": "Save a version",
    "saveVersionBody": "Snapshots the current document. Restore it any time from Versions.",
    "versionName": "Version name",
    "versionNamePlaceholder": "e.g. Before Q3 rates change",
    "discard": "Discard changes",
    "discardTitle": "Discard your changes?",
    "discardBody": "The dashboard goes back to how it looked when you opened the editor. Your data isn’t affected.",
    "discardConfirm": "Discard changes",
    "keepEditing": "Keep editing",
    "discarded": "Changes discarded.",
    "binding": {
      "addFilter": "Add filter",
      "brokenBody": "It no longer matches a query this version understands, so the widget shows an error on the live page.",
      "brokenTitle": "This widget’s query is broken",
      "bucketColumn": "Date column",
      "bucketRequired": "Pick the column that carries the date.",
      "bucketUnit": "Group time by",
      "columnNone": "None",
      "columnPlaceholder": "Choose a column…",
      "connect": "Connect to data",
      "edit": "Edit query",
      "event": {
        "category": "Category column (optional)",
        "date": "Start date column",
        "end": "End date column (optional)",
        "title": "Title column"
      },
      "filterColumnRequired": "Pick a column.",
      "filterColumn": "Column",
      "filterListHelper": "Separate values with commas.",
      "filterOp": "Condition",
      "filterValue": "Value",
      "fn": {
        "avg": "Average",
        "countDistinct": "Count of distinct values",
        "count": "Count of rows",
        "max": "Maximum",
        "median": "Median",
        "min": "Minimum",
        "sum": "Sum"
      },
      "groupByColumns": "Columns",
      "groupByRequired": "This view needs a breakdown column.",
      "groupByRows": "Rows",
      "groupBy": "Group by",
      "incompleteBody": "Fill in the highlighted fields — a half-written query would fail on the live dashboard.",
      "incompleteTitle": "This query isn’t finished",
      "limit": "Most rows to fetch",
      "loadingSchema": "Loading tables…",
      "lossyBody": "Parts of it — extra measures, sorts or page-filter links — aren’t shown here and will be dropped if you save.",
      "lossyTitle": "This query is more advanced than the editor",
      "measureColumnRequired": "This calculation needs a column.",
      "measureColumn": "Of column",
      "measureFn": "Calculate",
      "noConnectionBody": "Widgets can only be bound on a page that belongs to a connection.",
      "noConnectionTitle": "This page has no database connection",
      "noDateColumns": "This table has no date or timestamp column.",
      "noFilters": "No filters — every row in the table is counted.",
      "noSnapshotBody": "Tables and columns come from the connection’s last introspection. Run introspection in Admin, then reopen this editor.",
      "noSnapshotTitle": "No schema snapshot for this connection",
      "op": {
        "between": "is between",
        "ilike": "contains (any case)",
        "in": "is one of",
        "isNull": "is empty",
        "like": "contains",
        "notNull": "is not empty"
      },
      "orderAsc": "Oldest / lowest first",
      "orderBy": "Sort by",
      "orderDesc": "Newest / highest first",
      "orderDir": "Direction",
      "orderNone": "Database order",
      "pickTableFirst": "Pick a table to choose its columns.",
      "removeFilter": "Remove filter",
      "remove": "Remove data source",
      "save": "Use this query",
      "sectionBreakdown": "Breakdown",
      "sectionColumns": "Columns",
      "sectionFilters": "Filters",
      "sectionMeasure": "Measure",
      "sectionRows": "Rows",
      "sectionSource": "Source",
      "sectionTime": "Time axis",
      "sectionWindow": "Period",
      "selectColumns": "Columns to show",
      "selectRequired": "Choose at least one column to show.",
      "shape": {
        "calendarEvents": "Dated events",
        "categorical": "A value per category",
        "distribution": "The spread of one column",
        "matrix": "A grid of rows by columns",
        "metricDelta": "A number, compared to the period before",
        "multiTimeseries": "One line over time per category",
        "recordList": "A list of rows",
        "record": "One row",
        "singleMetric": "A single number",
        "stream": "A live feed of recent rows",
        "timeseries": "A value over time",
        "tree": "A value per category, split in two levels",
        "geoPoints": "A value per place or region",
        "flows": "How much moves from one category to another",
        "ohlc": "Open, high, low and close per period",
        "booleanMap": "An on/off flag per key"
      },
      "shapeHelper": "Changing this changes which query controls apply.",
      "shapeLabel": "What this widget shows",
      "summaryColumns": "{count, plural, one {# column} other {# columns}}",
      "summaryFilters": "{count, plural, one {# filter} other {# filters}}",
      "tableEmpty": "No matching table.",
      "tablePlaceholder": "Search tables…",
      "tableRequired": "Pick a table to query.",
      "table": "Table or view",
      "title": "Data source",
      "unbindableBody": "It shows the shape of data the query engine doesn’t build yet, so it renders its own sample content.",
      "unbindableTitle": "This widget can’t query data yet",
      "unboundBody": "It shows sample numbers here AND on the live page. Connect it to a table to show real data.",
      "unboundTitle": "Not connected to your data",
      "unit": {
        "day": "Daily",
        "hour": "Hourly",
        "month": "Monthly",
        "quarter": "Quarterly",
        "week": "Weekly",
        "year": "Yearly"
      },
      "valueColumnRequired": "Pick the column to measure.",
      "valueColumn": "Value column",
      "windowColumn": "Date column",
      "windowLast": "Last",
      "windowNone": "All time",
      "windowRequired": "Comparing to the previous period needs a date column.",
      "windowUnit": {
        "day": "days",
        "hour": "hours",
        "month": "months",
        "quarter": "quarters",
        "week": "weeks",
        "year": "years"
      },
      "windowUnitLabel": "Unit",
      "role": {
        "flagKey": "Key column",
        "flagValue": "On/off column"
      },
      "roleColumnsRequired": "Fill every required column, and leave no gaps before one you filled — these columns are read in order.",
      "readKind": "What it reads",
      "kind": {
        "query": "Rows of the table",
        "cohort": "Who comes back (a cohort)",
        "funnel": "How far rows get (a funnel)"
      },
      "lossyPeriodBody": "Its fixed period isn’t shown here and will be dropped if you save.",
      "sectionCohort": "Who comes back",
      "cohort": {
        "first": "First date",
        "firstHelper": "Each row joins the group of the week or month of this date.",
        "firstRequired": "Pick the date each row starts on.",
        "returns": "Comes back in",
        "returnsHelper": "A table with a column that links to these rows.",
        "noReturns": "No table links to this one.",
        "returnsRequired": "Pick the table rows come back in.",
        "returnsPlaceholder": "Choose a table…",
        "link": "Linked by",
        "linkRequired": "Pick the column that links to this table.",
        "returnsDate": "Date it came back",
        "returnsDateRequired": "Pick the date a row came back on.",
        "unit": "Group by",
        "periods": "Periods shown",
        "periodsHelper": "2 to 12, this one included.",
        "value": "Each cell shows",
        "percent": "The share of the group",
        "count": "How many came back"
      },
      "sectionFunnel": "How far rows get",
      "funnel": {
        "by": "Steps",
        "byStages": "A choice column’s stages",
        "byDates": "Date columns, in order",
        "stageColumn": "Choice column",
        "noChoices": "This table has no choice column.",
        "stageColumnRequired": "Pick a choice column.",
        "steps": "Steps, in order",
        "stepsHelper": "A row at a later step counts at every step before it.",
        "stepsRequired": "Pick 2 to 12 steps.",
        "dates": "A row reached a step when its date and every one before it are filled.",
        "step": "Step {n}",
        "removeStep": "Remove step {n}",
        "addStep": "Add a step",
        "datesRequired": "Pick 2 to 6 different date columns, with no step left empty.",
        "follows": "Only rows in the board’s period",
        "on": "Period read on",
        "onFirst": "The first step’s date",
        "onRequired": "Pick the date the period is read on."
      }
    }
  },
  "kb": {
    "title": "Knowledge Base",
    "subtitle": "{count, plural, one {# guide} other {# guides}} · full docs at docs.adminium.dev",
    "openDocs": "Open the docs",
    "browse": "Browse by topic",
    "hero": {
      "title": "How can we help?",
      "subtitle": "Search guides, API docs and troubleshooting.",
      "placeholder": "Search the knowledge base…",
      "label": "Search the knowledge base",
      "clear": "Clear search"
    },
    "category": {
      "start": "Getting started",
      "connect": "Connecting data",
      "api": "API & developers",
      "security": "Security & access",
      "selfhost": "Self-hosting",
      "trouble": "Troubleshooting",
      "count": "{count, plural, one {# article} other {# articles}}",
      "selected": "Filtering"
    },
    "list": {
      "all": "All guides",
      "clear": "Clear filter"
    },
    "empty": {
      "title": "No guides match your search",
      "body": "Try a different word, or search the full documentation at docs.adminium.dev.",
      "openDocs": "Open the docs"
    },
    "article": {
      "apiKeys": {
        "title": "Authenticating with API keys",
        "excerpt": "Create and revoke keys, and why a key is only ever shown to you once."
      },
      "audit": {
        "title": "Reading the audit log",
        "excerpt": "Who changed what, when, and from where."
      },
      "backup": {
        "title": "Back up and move an instance",
        "excerpt": "export-zip bundles your server config; import it to replay the same setup elsewhere."
      },
      "columnRules": {
        "title": "Rules on a column",
        "excerpt": "What fills a column, what it accepts and what its limits are — on every write, not just one form."
      },
      "connectDb": {
        "title": "Connecting your first database",
        "excerpt": "Point Adminium at PostgreSQL, MySQL or SQLite and generate an admin app."
      },
      "connectionFails": {
        "title": "A database connection fails",
        "excerpt": "Read the diagnostics card: host, port, TLS, and the IP your database must allow."
      },
      "createDialog": {
        "title": "The New and Edit dialogs",
        "excerpt": "Where every field comes from, and how to design your own instead of the generated one."
      },
      "docker": {
        "title": "Self-host with Docker",
        "excerpt": "The official image, docker-compose, and running a separate meta database."
      },
      "firstAdmin": {
        "title": "Create your first super admin",
        "excerpt": "What the first-run wizard asks for, and why it can only run once."
      },
      "install": {
        "title": "Install Adminium",
        "excerpt": "Create a project with one command, or run Adminium from Docker or a source checkout."
      },
      "lineItems": {
        "title": "Line items and bookings",
        "excerpt": "Tables of child rows with live totals, calendars bound to what is already booked, and one record per chip."
      },
      "manifest": {
        "title": "The page manifest",
        "excerpt": "How a page is described as config, and how to hand-edit one."
      },
      "missingTables": {
        "title": "Tables are missing after introspection",
        "excerpt": "Schema visibility, excluded tables, and re-running generation."
      },
      "readOnly": {
        "title": "Use a read-only role",
        "excerpt": "Introspection reads schema metadata only. Give Adminium the least privilege it needs."
      },
      "rest": {
        "title": "REST API reference",
        "excerpt": "Every endpoint the generated app exposes, with request and response shapes."
      },
      "publicApi": {
        "title": "Endpoints and keys for your pages",
        "excerpt": "Let a page or another server call the tables you choose, with keys scoped to endpoints and methods."
      },
      "apiDocsPage": {
        "title": "The API documentation page",
        "excerpt": "Publish /api-docs so the people who call your API can browse it and try a request."
      },
      "roles": {
        "title": "Roles & permissions",
        "excerpt": "Assign Viewer, Editor and Admin, and build your own roles from the permission matrix."
      },
      "schemaFile": {
        "title": "Generate from a schema file",
        "excerpt": "Upload a Prisma schema, a Django models.py, a Rails schema.rb or a .sql dump — no connection needed."
      },
      "secrets": {
        "title": "How Adminium stores your secrets",
        "excerpt": "Connection credentials are encrypted at rest with ADMINIUM_SECRET. API keys are hashed."
      },
      "tableFilters": {
        "title": "Filtering a table",
        "excerpt": "The six kinds of filter, the two a page gets on its own, and how they ride into a saved view."
      },
      "telemetry": {
        "title": "Telemetry and update checks",
        "excerpt": "Both are opt-in and off by default. What is sent if you turn them on."
      },
      "saveAsApp": {
        "title": "Save a database as an app",
        "excerpt": "Turn what you built on one database into an app file, with Check, the fingerprint and every version you saved."
      },
      "installOwnApp": {
        "title": "Install an app someone saved",
        "excerpt": "The review before you install an app file, how it updates, and every refusal in plain words."
      },
      "appsPerDatabase": {
        "title": "One app on several databases",
        "excerpt": "Install the same app once per database: what each copy keeps to itself, and one version for every copy."
      },
      "workspaces": {
        "title": "Workspaces",
        "excerpt": "Group a server’s databases into workspaces, one per business, and choose how the menu shows them."
      },
      "workspaceSenders": {
        "title": "A mail sender per workspace",
        "excerpt": "Give each workspace its own sender name, From address and postal address, and choose who a template sends as."
      },
      "workspaceFiles": {
        "title": "Workspace files",
        "excerpt": "Save every database of a workspace as one file, install it on another server, and finish an install that stopped."
      }
    }
  },
  "about": {
    "title": "About Adminium",
    "subtitle": "Version, licence, and where this instance’s source code lives.",
    "version": "Version",
    "license": "Licence",
    "metaStore": "Meta store",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "Free and open source",
      "body": "Adminium is open source under the MIT License. You are free to use, study, change and share it, sell it or host it for others; keep the copyright and licence notice with the code."
    },
    "viewLicense": "Read the licence",
    "viewSource": "Get the source code",
    "updates": {
      "title": "Updates",
      "description": "Whether this instance checks for new releases."
    },
    "update": {
      "disabled": "Update checks are off, so this instance never contacts GitHub. Turn them on in Settings to hear about new releases.",
      "current": "You are on the latest release.",
      "available": "Adminium {version} is available",
      "availableBody": "You are running {version}.",
      "viewRelease": "View release notes"
    },
    "desktop": {
      "unknown": "Unknown",
      "appVersion": "App version",
      "serverVersion": "Server version",
      "migration": "Meta-store migration",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Node runtime",
      "system": {
        "title": "System"
      },
      "dataDir": "Data directory",
      "reveal": "Show in folder",
      "secret": {
        "title": "Secret storage",
        "safe": "Encrypted by your operating system",
        "plainWarning": "This computer has no system keychain available, so your Adminium secret is stored unencrypted on disk. Anyone who can read this machine’s files can read it. Set up a login keychain (or a Linux secret service) and restart Adminium to protect it."
      },
      "updates": {
        "title": "Updates",
        "mode": {
          "notify": "Notify me about new versions",
          "manual": "Only when I check",
          "disabled": "Off (air-gapped)"
        },
        "disabledBody": "Automatic updates are off (air-gapped). Install new versions manually.",
        "check": "Check for updates",
        "checking": "Checking…",
        "lastChecked": "Last checked {when}",
        "available": "Version {version} is available",
        "none": "You are on the latest version.",
        "unavailable": "Updates are turned off in this installation.",
        "error": "Could not check for updates.",
        "download": "Download update",
        "downloading": "Downloading… {percent}%",
        "downloaded": "Version {version} is ready to install",
        "restart": "Restart to install",
        "downloadError": "The download did not finish. You can try again.",
        "toast": {
          "available": "A new version of Adminium is available",
          "view": "View",
          "downloading": "Downloading the update in the background",
          "downloaded": "Update ready to install",
          "downloadedBody": "Restart Adminium to finish updating.",
          "restart": "Restart now",
          "failed": "The update could not be downloaded"
        }
      },
      "legal": {
        "title": "Licences",
        "agpl": "Adminium Desktop is open source under the MIT License.",
        "viewLicense": "View licence",
        "licenseTitle": "MIT License",
        "licenseUnavailable": "The bundled licence file is not available in this build.",
        "viewNotices": "Third-party licences",
        "noticesTitle": "Third-party notices",
        "noticesUnavailable": "Third-party notices are generated when the app is packaged and are not available in this build.",
        "source": "Source code",
        "close": "Close"
      },
      "telemetry": {
        "title": "Anonymous usage data",
        "label": "Share anonymous usage data",
        "description": "Helps us decide which database engines to prioritise. Off unless you turn it on; no schema, data, or personal information is ever sent.",
        "saveFailed": "Could not save that setting. Try again."
      },
      "diagnostics": {
        "title": "Diagnostics",
        "description": "Details that help when you report a problem. No schema or data is included.",
        "copy": "Copy diagnostic info",
        "copied": "Copied",
        "showLogs": "Show logs",
        "dataSize": "Data size: {size}"
      }
    },
    "putOnline": {
      "title": "Put this online",
      "body": "Run this installation at its own public address.",
      "cta": "Put this online…"
    },
    "countryCredit": {
      "before": "Visitors’ countries:",
      "after": "({licence}), data from {month}."
    }
  },
  "team": {
    "action": {
      "reactivate": "Reactivate",
      "remove": "Delete",
      "resend": "New link",
      "roles": "Roles",
      "suspend": "Suspend",
      "handOn": "Hand on rows"
    },
    "column": {
      "actions": "Actions",
      "lastSeen": "Last seen",
      "person": "Person",
      "roles": "Roles",
      "status": "Status",
      "teams": "Teams"
    },
    "counts": "{active} active · {invited} invited · {suspended} suspended",
    "empty": {
      "body": "Invite a teammate to give them their own sign-in and role.",
      "filtered": {
        "body": "Clear the filters to see the whole directory.",
        "title": "No one matches these filters"
      },
      "title": "Only you have an account"
    },
    "filterRoleAny": "Any role",
    "filterRole": "Filter by role",
    "filterStatusAny": "Any status",
    "filterStatus": "Filter by status",
    "invite": {
      "copied": "Copied",
      "copyLink": "Copy link",
      "created": {
        "body": "Send this link to {email} yourself. It is shown once — Adminium stores only a hash of it, so if you lose it you will have to delete the invitation and issue a new one.",
        "title": "Invitation created",
        "bodyEmailed": "Adminium emailed this link to {email}. It is here too in case the email does not arrive, and it is shown once — Adminium stores only a hash of it."
      },
      "emailIt": "Email the invitation",
      "expiresRelative": "The link expires {at} ({relative}).",
      "expires": "The link expires {at}.",
      "noEmail": {
        "smtp": "No SMTP server is configured on this instance, so there is nothing to send mail with. Share the link over a channel you already trust.",
        "title": "Adminium did not email this link",
        "unknown": "Adminium could not check whether this instance can send mail. Share the link over a channel you already trust."
      },
      "emailed": {
        "title": "Adminium emailed this link",
        "body": "The invitation is on its way to {email}. If it has not arrived in a few minutes, share the link above over a channel you already trust."
      }
    },
    "inviteButton": "Invite teammate",
    "inviteDialog": {
      "description": "Adminium creates the account and gives you a one-time activation link to pass on.",
      "emailPlaceholder": "name@example.com",
      "email": "Email",
      "failed": "Could not create the invitation",
      "namePlaceholder": "e.g. Dana Osei",
      "name": "Name",
      "rolesHelper": "Pick the least-privileged role that lets them do their job. You can change this later.",
      "roles": "Roles",
      "submit": "Create invitation",
      "title": "Invite a teammate"
    },
    "listFailed": {
      "title": "Could not load the directory"
    },
    "loadMore": "Load more",
    "neverSignedIn": "Never signed in",
    "noRoles": "No roles",
    "remove": {
      "body": "This erases {name}’s account, their preferences and their sign-in sessions, and blanks their name from the record of settings they changed. Suspending instead keeps all of it and only stops them signing in. This cannot be undone.",
      "confirm": "Delete permanently",
      "prompt": "Type “{email}” to confirm",
      "title": "Delete account permanently",
      "failed": "The account was not deleted",
      "rows": {
        "needed": "Choose who takes the rows first.",
        "line": "{table}: {count}",
        "to": "Hand them to",
        "choose": "Choose a person…",
        "kept": "Rows of private tables stay as they are: nobody else may read them.",
        "unreadable": "Could not check {names}. Rows there may still name this person."
      }
    },
    "roles": {
      "unavailable": "Roles are not visible to your account, so none can be assigned here.",
      "above": "Roles that hold permissions you do not have cannot be given or taken away here.",
      "refused": "You can give only roles whose permissions you hold yourself, and cannot take away a role that holds more than you do.",
      "accountRefused": "This person holds permissions or rows you do not reach, so you cannot change their email or send them a new sign-in link.",
      "reachRefused": "This would bring rows within your own reach that your role does not give you.",
      "signInLocked": "This person holds permissions or rows you do not reach, so only somebody who reaches them can send a new link."
    },
    "rolesDialog": {
      "description": "A user gets the union of every role they hold.",
      "failed": "Could not change the roles",
      "title": "Roles for {name}",
      "invitedNote": "Giving this person another role ends their current invitation: send them a new link afterwards."
    },
    "rolesLocked": "Changing roles needs the “Manage roles” permission.",
    "search": "Search name or email",
    "sampleNote": "{count} sample people came with an app’s sample data. They cannot sign in, and removing the sample data removes them.",
    "status": {
      "active": "Active",
      "invited": "Invited",
      "sample": "Sample person",
      "suspended": "Suspended"
    },
    "subtitle": "Everyone who can sign in, with their roles and teams.",
    "title": "People",
    "twoFactorOn": "Two-factor authentication is on",
    "twoFactorShort": "2FA",
    "actionFailed": "That change was not made",
    "teams": {
      "title": "Teams",
      "failed": "The team was not changed",
      "over": "{name} leads more than {max} people. Only the first {max} are reached.",
      "empty": "No teams yet",
      "deleteTitle": "Delete “{name}”?",
      "deleteBody": "Its lead stops reaching the members’ rows. Nobody’s account and nobody’s rows are touched.",
      "delete": "Delete team",
      "memberCount": "{count, plural, one {# person} other {# people}}",
      "noMembers": "Nobody is in this team yet.",
      "leads": "Leads",
      "removeLabel": "Remove {name} from {team}",
      "addMember": "Pick someone…",
      "sample": "{name} (sample)",
      "add": "Add",
      "pageSubtitle": "Groups of people, each with someone who leads it.",
      "notice": "A team decides whose records a person can open when their role says “their team’s”.",
      "rolesLink": "Roles & access",
      "newTeam": "New team",
      "summary": "{teams, plural, one {# team} other {# teams}} · {people, plural, one {# person} other {# people}} in one or more",
      "loadFailed": "The teams could not be read.",
      "caption": "Teams, who leads each and who is in it",
      "colTeam": "Team",
      "colLead": "Lead",
      "colMembers": "Members",
      "noLead": "Nobody leads it",
      "onlyLead": "Only the lead",
      "inAll": "{names} · {count, plural, one {# person} other {# people}} in all",
      "emptyBody": "Until there is one, a role set to “their team’s” opens the same rows as “their own”.",
      "untitled": "Untitled team",
      "sheetEyebrow": "Team",
      "nameLabel": "Name",
      "namePlaceholder": "e.g. North",
      "people": "People",
      "peopleHint": "Tick who leads. A lead’s “their team’s” covers everyone here.",
      "addLabel": "Add a person",
      "save": "Save team",
      "needName": "Give the team a name first."
    },
    "teamLeads": "{team} (leads)",
    "handOver": {
      "title": "Hand their {count, plural, one {# row} other {# rows}} to…",
      "remove": "{name} owns these. Removed for good, they would be nobody’s: choose who takes them.",
      "suspend": "{name} owns these. Suspended, they stay {name}’s until somebody takes them.",
      "later": "{name} is suspended and still owns these. Choose who takes them.",
      "keep": "Nobody for now",
      "laterTitle": "Hand {name}’s rows on",
      "unknown": "Which rows name {name} could not be read.",
      "none": "No row names {name}.",
      "failed": "The rows were not handed over",
      "confirm": "Hand them over"
    },
    "suspend": {
      "title": "Suspend {name}?",
      "body": "{name} can no longer sign in, and is signed out everywhere. Their account, roles and history stay, and you can reactivate them.",
      "failed": "The account was not suspended",
      "confirmHand": "Hand over and suspend"
    },
    "apiKeys": {
      "revokedOnSuspend": "Any API keys {name} made are revoked now. Reactivating {name} does not bring them back.",
      "revokedOnRemove": "Any API keys {name} made are revoked."
    },
    "statusLinks": {
      "end": "End the {count, plural, one {# status page link} other {# status page links}} {name} copied",
      "why": "{name} could still open them. Messages already sent with them stop working too; the next message makes a new link.",
      "confirm": "End the links",
      "endAny": "End any status page links {name} copied"
    }
  },
  "quietHours": {
    "title": "Quiet hours",
    "leadOn": "In these hours a notice still shows in the bell, without a sound. Only its e-mail waits, and goes when they end. Something a rule marks urgent is sent at once.",
    "leadOff": "Off. Notices and their e-mails arrive as they happen.",
    "on": "On",
    "off": "Off",
    "zone": "Your time zone",
    "zoneDefault": "The business’s ({zone})",
    "days": "Days and times",
    "fromShort": "From",
    "toShort": "to",
    "from": "Quiet from, {day}",
    "to": "Quiet until, {day}",
    "endsOn": "ends {day}",
    "copy": "Use {day}’s times every day",
    "example": "An e-mail that comes at {from} on {day} is sent at {to} on {endDay}, unless its kind is ticked below.",
    "always": "Still tell me at once about…",
    "alwaysNote": "Summaries keep their own day and time, below.",
    "summariesTitle": "Summaries",
    "summariesLead": "E-mails a rule sends you with your own rows, such as a weekly digest. Each is an e-mail: in your quiet hours it waits like any other.",
    "summariesOff": "Off. No rule sends you a summary. Your day and time are kept for when you switch them on.",
    "digestDay": "Day",
    "digestWhenRun": "The day each one is made",
    "digestTime": "Time"
  },
  "security": {
    "password": {
      "changedBody": "Use the new password the next time you sign in. Other devices stay signed in — end those sessions if you want them out.",
      "changed": "Password changed",
      "confirm": "Confirm new password",
      "current": "Current password",
      "failed": "Could not change your password",
      "helper": "At least {min} characters.",
      "mismatch": "The two passwords do not match.",
      "new": "New password",
      "submit": "Change password",
      "title": "Password"
    },
    "sessions": {
      "expires": "Expires {at}",
      "failedBody": "This list is the only place that shows where your account is signed in, so treat an empty one as unknown rather than as none.",
      "failed": "Could not read your sessions",
      "ip": "IP {ip}",
      "loading": "Looking for other signed-in devices…",
      "noIp": "No IP recorded",
      "revokeBody": "The session ends immediately and whoever is using it has to sign in again.",
      "revokeFailed": "Could not sign that device out",
      "revokeTitle": "Sign this device out",
      "revoke": "Sign out",
      "seenUnknown": "Last seen: unknown",
      "seen": "Last seen {since}",
      "thisDevice": "This device",
      "title": "Signed in",
      "unknownDevice": "Unrecognised device"
    },
    "subtitle": "Your password, your second factor, and everywhere you are signed in.",
    "title": "Security",
    "twoFactor": {
      "activateFailed": "That code was not accepted",
      "activate": "Turn on two-factor",
      "body": "An authenticator app generates a 6-digit code that Adminium asks for after your password.",
      "code": "Code from your app",
      "copyKey": "Copy setup key",
      "copyLink": "Copy setup link",
      "disableBody": "Your account goes back to password-only, and your recovery codes stop working.",
      "disableConfirm": "Turn it off",
      "disableFailed": "Could not turn off two-factor",
      "disablePassword": "Your password",
      "disableTitle": "Turn off two-factor authentication",
      "disable": "Turn off two-factor",
      "enrollFailed": "Could not start setup",
      "enroll": "Set up two-factor",
      "hide": "Hide setup key",
      "off": "Off",
      "on": "On",
      "recovery": {
        "body": "Each code signs you in once if you lose your authenticator. They are shown only now.",
        "copy": "Copy codes",
        "title": "Save your recovery codes"
      },
      "reveal": "Show setup key",
      "secretHelper": "Cannot scan? Paste the setup link into your authenticator, or type the key in by hand.",
      "qr": "QR code to scan with your authenticator app",
      "scan": "Scan this code with an authenticator app on your phone, then type the code it shows. It is shown only now.",
      "secret": "Setup key",
      "title": "Two-factor authentication"
    },
    "figma": {
      "title": "Figma",
      "none": "Not connected. Connect Figma from the Designer's Attach menu, From Figma…",
      "connectedAs": "Connected to Figma as {handle}",
      "kept": "Kept encrypted on this server for you only. Only your own imports use it.",
      "environment": "Using the Figma token set in this project's environment.",
      "changeToken": "Change token",
      "disconnect": "Disconnect",
      "newToken": "New token",
      "saveToken": "Save token",
      "cancel": "Cancel",
      "close": "Close",
      "refused": "Figma did not accept this token. Check it and paste it again.",
      "off": "Figma is off on this server: network features are turned off.",
      "unreachable": "Figma did not answer. Try again in a moment.",
      "disconnectTitle": "Disconnect Figma?",
      "disconnectBody": "Your imports already in the Designer stay."
    }
  },
  "reports": {
    "title": "Scheduled reports",
    "subtitle": "Recurring data snapshots of a page, delivered as in-app notifications.",
    "new": "New report",
    "loadFailed": "Could not load scheduled reports.",
    "saveFailed": "Could not save this report.",
    "nextRun": "Next run",
    "emptyTitle": "No scheduled reports yet",
    "emptyBody": "Create one to get a recurring data snapshot of any table page.",
    "createTitle": "New scheduled report",
    "editTitle": "Edit scheduled report",
    "nameLabel": "Name",
    "namePlaceholder": "e.g. Weekly revenue",
    "pageLabel": "Page",
    "pagePlaceholder": "Choose a page…",
    "frequencyLabel": "Frequency",
    "frequency": {
      "daily": "Daily",
      "weekly": "Weekly",
      "monthly": "Monthly"
    },
    "dayOfWeekLabel": "Day",
    "dayOfMonthLabel": "Day of month",
    "timeLabel": "Time",
    "timezoneLabel": "Timezone",
    "formatLabel": "Delivery",
    "formatHint": "Data snapshot (PDF/PNG rendering arrives in a later release) — each run produces a CSV snapshot and an in-app notification.",
    "recipientsLabel": "Recipients",
    "recipientsHint": "Stored with the report. Email delivery arrives in a later release — runs notify you in-app for now.",
    "deliveryBadge": "CSV snapshot",
    "delete": "Delete",
    "create": "Create",
    "cadence": {
      "daily": "Daily at {time} ({zone})",
      "weekly": "Weekly · {day} at {time} ({zone})",
      "monthly": "Monthly · day {day} at {time} ({zone})"
    }
  },
  "changelog": {
    "title": "Changelog",
    "subtitle": "Product updates & releases.",
    "allReleases": "All releases",
    "tag": {
      "new": "New",
      "improved": "Improved",
      "fixed": "Fixed",
      "security": "Security"
    },
    "filter": {
      "all": "All",
      "label": "Filter changes by type"
    },
    "empty": {
      "title": "Nothing under this filter",
      "body": "No release has carried a change of this kind yet.",
      "clear": "Show all changes"
    }
  },
  "onboarding": {
    "title": "Getting started",
    "subtitle": "A few steps to get your server ready.",
    "loading": "Loading your setup checklist…",
    "welcome": "Welcome to Adminium, {name} 👋",
    "progressBody": "You’ve completed {done} of {total} setup steps. Finish the rest to unlock everything.",
    "completeBody": "You’re all set — your server is fully configured.",
    "ringLabel": "{done} of {total} steps complete",
    "done": "Done",
    "skip": "Skip for now",
    "goToWorkspace": "Go to the dashboard",
    "help": {
      "title": "Need a hand?",
      "body": "We’re here to help you get set up fast."
    },
    "steps": {
      "connectDatabase": {
        "title": "Connect a database",
        "desc": "Point Adminium at your Postgres, MySQL or SQLite — a read-only role is welcome.",
        "time": "5 min",
        "action": "Connect"
      },
      "chooseTables": {
        "title": "Choose your tables",
        "desc": "Pick which tables become pages — PII is masked by default.",
        "time": "2 min",
        "action": "Choose"
      },
      "inviteTeammates": {
        "title": "Invite teammates",
        "desc": "Bring your team in to explore and collaborate.",
        "time": "2 min",
        "action": "Invite"
      },
      "workspaceDefaults": {
        "title": "Set server defaults",
        "desc": "Theme, accent, density and language everyone starts with.",
        "time": "1 min",
        "action": "Set defaults"
      }
    },
    "entry": {
      "wayBack": "Getting started · {done}/{total}",
      "dismiss": "Dismiss setup checklist",
      "continue": "Continue setup",
      "banner": "Finish setting up your server — {done} of {total} steps done."
    },
    "timeZone": {
      "question": "Your server’s clock says {zone}. Which time do your customers read?",
      "desc": "Emails and reminders write their times in this time zone.",
      "label": "Time zone",
      "noMatch": "No matching time zone",
      "save": "Save",
      "failed": "The time zone could not be saved. Try again.",
      "choose": "Choose"
    },
    "desktopSetup": {
      "title": "Welcome to Adminium",
      "subtitle": "Four short steps and Adminium will have built an admin app from your database. Everything stays on this computer.",
      "progress": "Setup progress",
      "back": "Back",
      "continue": "Continue",
      "createAccount": "Create account and continue",
      "step": {
        "location": "Welcome",
        "database": "Your first database",
        "account": "Your account",
        "generate": "Generate"
      },
      "dataDir": {
        "heading": "Where should Adminium keep your data?",
        "description": "Your databases, settings and backups all live in this folder. Everything stays on this computer — nothing is uploaded anywhere.",
        "label": "Data folder",
        "loading": "Reading the current location…",
        "pending": "Adminium restarts when you continue, so it can move to this folder.",
        "change": "Change…",
        "revert": "Undo",
        "dialogTitle": "Choose where Adminium keeps your data",
        "cloudSyncTitle": "This folder is synced to the cloud",
        "cloudSyncWarning": "Adminium stores its data in SQLite files. {provider} syncs files in “{folder}” by copying them in the background, which can corrupt a database that is open — losing data with no warning. Pick a folder outside {provider}.",
        "chooseAnother": "Choose another folder",
        "useAnyway": "Use it anyway — I accept the risk",
        "unusableTitle": "Adminium cannot use that folder",
        "failed": "Adminium could not use that folder."
      },
      "source": {
        "heading": "What should Adminium build from?",
        "description": "Adminium reads a database’s schema and generates an admin app from it. You can add more databases later.",
        "groupLabel": "Database source",
        "local": {
          "title": "Create a new local database",
          "description": "Start from nothing, or from a schema file you already have. The database is created inside your data folder.",
          "name": "Database name",
          "namePlaceholder": "Operations",
          "nameUnusable": "Use at least one letter or number — the file name is built from this.",
          "fileHelper": "Creates {file}",
          "schemaLabel": "Start from",
          "blank": "Blank",
          "fromFile": "A schema file",
          "schemaFile": "Schema file",
          "schemaFileHelper": ".sql, pg_dump, Prisma, Drizzle, TypeORM, Sequelize, schema.rb, Django or Adminium JSON. Adminium translates it to SQLite.",
          "placeholder": "Auto-generate placeholder entries",
          "placeholderHelper": "You imported a schema with no rows. Seed each table with realistic sample data so your dashboards and charts render immediately."
        },
        "openSqlite": {
          "title": "Open an existing SQLite file",
          "description": "Point Adminium at a .sqlite file on this computer. It is opened where it is — nothing is copied or moved.",
          "browse": "Choose a .sqlite file…",
          "change": "Choose a different file…",
          "networkTitle": "That file is on a network share",
          "networkBody": "SQLite locking is unreliable over network file shares, and a dropped connection mid-write can corrupt the database. A copy on this computer’s own disk is safer."
        },
        "remote": {
          "title": "Connect to a server database",
          "description": "PostgreSQL or MySQL. Requires a reachable network database; Adminium’s own tables still stay on this computer.",
          "networkNote": "Requires a reachable network database",
          "metaNote": "Adminium’s own tables — your pages, settings and sign-in — stay in the data folder on this computer either way.",
          "engine": "Engine",
          "name": "Connection name",
          "namePlaceholder": "Production",
          "dsn": "Connection string",
          "dsnHelper": "Adminium tests this when it connects. Use a read-only role if you only want dashboards."
        },
        "demo": {
          "title": "Explore the demo database",
          "description": "A ready-made team-operations database, so you can see what Adminium builds before pointing it at your own data. Delete it whenever you like.",
          "unavailable": "This build does not include the demo data, so there is nothing to load. Pick one of the options above."
        }
      },
      "account": {
        "heading": "Create your account",
        "description": "This is the administrator account for this copy of Adminium. The password protects your backups and anyone you share with on your network — you will not be asked for it at every launch.",
        "name": "Your name",
        "email": "Email",
        "password": "Password",
        "passwordHelper": "At least {min} characters.",
        "confirm": "Confirm password",
        "strength": "Password strength",
        "strengthLevels": {
          "weak": "Weak",
          "fair": "Fair",
          "good": "Good",
          "strong": "Strong"
        },
        "singleUser": "Skip login on this computer",
        "singleUserHelper": "Adminium signs you in automatically when you open it here. Turn this off if other people use this machine. You can change it later in Settings → Desktop.",
        "locale": "Language",
        "theme": "Appearance",
        "alreadyExists": "This copy of Adminium already has an account. Sign in with it instead.",
        "failed": "Adminium could not create that account."
      },
      "generate": {
        "checking": "Checking the connection…",
        "creating": "Setting up your database…",
        "introspecting": "Reading your schema — tables, columns and relationships…",
        "working": "Working…",
        "offlineNote": "All of this happens on this computer.",
        "failedTitle": "Adminium could not set that database up",
        "refusedTitle": "Adminium could not connect to that database",
        "failedBody": "Something went wrong. Try again.",
        "retry": "Try again",
        "changeConnection": "Change the connection",
        "connectRefused": "The database refused the connection.",
        "readFailed": "Adminium could not read that database’s tables."
      }
    },
    "connectProvider": {
      "or": "or",
      "supabase": {
        "title": "Connect Supabase",
        "body": "Sign in to Supabase and pick a project.",
        "action": "Connect Supabase",
        "again": "Connect Supabase again",
        "expired": "Supabase connection expired.",
        "failed": "Supabase could not be connected.",
        "connecting": "Connecting your Supabase project…",
        "picked": "Picked. You sign in to Supabase once your account exists."
      },
      "existing": {
        "title": "Use an existing project",
        "change": "Change",
        "label": "Enter the database password for project {project}",
        "labelNoName": "Enter the database password for this project",
        "help": "The operator never sees it: it goes straight to this installation.",
        "connect": "Connect",
        "back": "Back",
        "failed": "That password did not connect. Check it and try again."
      }
    }
  },
  "audit": {
    "action": {
      "view": "View"
    },
    "actor": {
      "apiKey": "API key",
      "automation": "Automation",
      "system": "System",
      "user": "User"
    },
    "category": {
      "auth": "Sign-in & accounts",
      "automation": "Automations",
      "connection": "Connections",
      "data": "Records",
      "export": "Imports & exports",
      "llm": "AI assist",
      "rbac": "Roles & permissions",
      "schema": "Schema",
      "settings": "Settings",
      "system": "System",
      "addOn": "Add-ons",
      "app": "Apps",
      "payments": "Payments",
      "leads": "Finding companies"
    },
    "column": {
      "action": "Action",
      "actor": "Actor",
      "category": "Category",
      "details": "Details",
      "when": "When"
    },
    "drawer": {
      "actorId": "Actor id",
      "actorKind": "Actor type",
      "after": "After",
      "before": "Before",
      "category": "Category",
      "changes": "Changes",
      "connection": "Connection",
      "field": "Field",
      "ip": "IP address",
      "noChanges": "This action recorded no before/after images.",
      "none": "None",
      "requestId": "Request id",
      "resource": "Resource",
      "subtitle": "{actor} · {when}",
      "truncated": "Truncated at 16 KB",
      "userAgent": "User agent",
      "subtitleVia": "{actor}, through {name} · {when}"
    },
    "empty": {
      "body": "Changes to data, schema, settings and permissions land here as they happen.",
      "filtered": {
        "body": "Widen the date range or clear the category filter.",
        "title": "Nothing matches these filters"
      },
      "title": "Nothing has been logged yet"
    },
    "filterActor": "Actor id",
    "filterCategoryAny": "Any category",
    "filterCategory": "Filter by category",
    "filterFrom": "From",
    "filterTo": "To",
    "listFailed": {
      "title": "Could not load the audit log"
    },
    "loadMore": "Load older entries",
    "subtitle": "Every change made on this server, who made it, and what it changed.",
    "title": "Audit log",
    "via": "through {name}"
  },
  "capabilities": {
    "heading": "App permissions",
    "description": "Apps you install can ask to use this computer’s hardware. You approve each one, and can revoke access anytime.",
    "grantedTo": "Allowed for {app}",
    "status": {
      "available": "Available",
      "stub": "Not available yet",
      "unavailable": "Unavailable"
    },
    "allow": {
      "action": "Allow…"
    },
    "revoke": {
      "action": "Revoke",
      "saved": "Access revoked",
      "failed": "Could not revoke access. Try again."
    },
    "grant": {
      "saved": "Access allowed",
      "failed": "Could not allow access. Try again."
    },
    "catalog": {
      "printerEscpos": {
        "name": "Receipt printer (ESC/POS)",
        "scope": "Print to receipt printers and open a connected cash drawer"
      }
    },
    "consent": {
      "title": "Allow {app}?",
      "subtitle": "{app} is asking to use this computer’s hardware.",
      "willAllow": "This will allow {app} to:",
      "revokeNote": "You can revoke this at any time in Settings → Desktop. Only allow apps you trust.",
      "deny": "Not now",
      "approve": "Allow"
    }
  },
  "palette": {
    "dialog": "Command palette",
    "placeholder": "Type a command or search…",
    "navigate": "Navigate",
    "actions": "Actions",
    "askAi": "Ask AI",
    "shortcuts": "Keyboard shortcuts",
    "signOut": "Sign out",
    "themeDark": "Dark mode",
    "themeLight": "Light mode",
    "footerNavigate": "navigate",
    "footerOpen": "select",
    "footerClose": "close",
    "recent": "Recent",
    "searching": "Searching records…",
    "records": "Records",
    "empty": "No results for \"{query}\"",
    "apps": "Apps"
  },
  "account": {
    "title": "Account",
    "subtitle": "The identity of your current session. Manage display preferences and notification settings on their dedicated pages.",
    "preferencesLink": "Preferences",
    "notificationsLink": "Notification settings",
    "name": "Name",
    "email": "Email",
    "roles": "Roles",
    "twoFactor": "Two-factor",
    "on": "Enabled",
    "off": "Off",
    "nameRequired": "Enter your name.",
    "confirmPassword": "Current password",
    "confirmPasswordHelper": "Confirm it is you before your sign-in address changes.",
    "save": "Save changes",
    "saveFailed": "Could not save your profile",
    "saved": "Profile updated",
    "accessTitle": "Access",
    "accessSubtitle": "What this account may do, and how it proves who it is.",
    "rolesHelper": "Roles are granted by an administrator and cannot be changed from your own account.",
    "manageTwoFactor": "Manage",
    "setUpTwoFactor": "Set up",
    "securityLink": "Password & sessions",
    "preferences": {
      "title": "Preferences",
      "subtitle": "How Adminium looks and reads for you — on this and every device you sign in from.",
      "workspaceDefault": "Server default",
      "personal": "Personal",
      "usingDefault": "Using the server default ({value})",
      "reset": "Reset to the server default",
      "resetFailed": "Could not reset this preference. Try again.",
      "appliesInstantly": "Changes apply instantly and are saved to your profile."
    },
    "emailHelperLink": "Used to sign in. Changing it needs your password and a link sent to the new address.",
    "savedProfileBody": "Your new details are in use across this server.",
    "emailPendingTitle": "Check your new address",
    "emailPendingBody": "We sent a link to {email}. Until you open it, keep signing in with {current}.",
    "confirmEmail": {
      "action": "Confirm address",
      "back": "Back to your account",
      "body": "This makes the address in your email your sign-in address for this account.",
      "doneBody": "Sign in with your new address from now on.",
      "doneTitle": "Address changed",
      "failedBody": "It may have expired, been replaced by a newer one, or belong to another account. You can ask for a new one on your account page.",
      "failedTitle": "This link doesn’t work",
      "takenBody": "That address now belongs to another account. Choose a different one on your account page.",
      "title": "Confirm your new address"
    }
  },
  "templates": {
    "crud": {
      "title": "Records",
      "description": "Rows in a searchable table."
    },
    "dashboard": {
      "title": "Dashboard",
      "description": "Charts and figures you arrange."
    },
    "board": {
      "title": "Board",
      "description": "Cards in columns by status."
    },
    "calendar": {
      "title": "Calendar",
      "description": "Records on a month grid, by date."
    },
    "scheduler": {
      "title": "Scheduler",
      "description": "A timeline per person."
    },
    "logViewer": {
      "title": "Logs",
      "description": "Filterable event lines."
    },
    "files": {
      "title": "Files",
      "description": "Files and folders to browse."
    },
    "chat": {
      "title": "Chat",
      "description": "Threaded conversations."
    },
    "builder": {
      "title": "Builder",
      "description": "A drag-and-drop document canvas."
    },
    "wizard": {
      "title": "Wizard",
      "description": "Guided steps to finish a task."
    },
    "settings": {
      "title": "Settings",
      "description": "One record’s settings, as a form."
    },
    "directory": {
      "title": "Directory",
      "searchPlaceholder": "Search people…",
      "allFilter": "All",
      "clearFilters": "Clear filters",
      "detailTitle": "Person",
      "emptyTitle": "No people yet",
      "emptyBody": "People appear here as rows land in the table.",
      "noMatchesTitle": "No matching people",
      "noMatchesBody": "Try a different search or remove a filter.",
      "errorTitle": "This directory failed to load",
      "loading": "Loading people",
      "memberCount": "{count} people",
      "description": "People cards and an org chart."
    },
    "masterDetail": {
      "title": "List & detail",
      "allFilter": "All",
      "clearFilters": "Clear filters",
      "emptyTitle": "Nothing here yet",
      "emptyBody": "Records appear here as rows land in the table.",
      "noMatchesTitle": "No matching records",
      "noMatchesBody": "Try removing a filter.",
      "errorTitle": "This list failed to load",
      "loading": "Loading records",
      "selectPrompt": "Select a record",
      "description": "A list, with the record beside it."
    },
    "queueInbox": {
      "title": "Queue",
      "approve": "Approve",
      "reject": "Reject",
      "allSegment": "All",
      "approvedToast": "{count} approved.",
      "rejectedToast": "{count} rejected.",
      "undoneToast": "Decision undone.",
      "failedToast": "Decision failed.",
      "bulkFailed": "{failed} of {total} selected rows could not be updated.",
      "undoFailedToast": "Could not undo this decision.",
      "rejectTitle": "Reject requests",
      "rejectCount": "Selected · {count}",
      "rejectNote": "The requester will be notified with your note.",
      "rejectPlaceholder": "Add a note for the requester…",
      "rejectConfirm": "Reject",
      "emptyTitle": "Nothing in the queue",
      "emptyBody": "New requests appear here as they arrive.",
      "caughtUpTitle": "You’re all caught up",
      "caughtUpBody": "No requests in this tab right now.",
      "errorTitle": "This queue failed to load",
      "loading": "Loading queue",
      "selectPrompt": "Select a request",
      "daysUnit": "{count} days",
      "description": "A work queue with approve and reject."
    }
  },
  "consent": {
    "panel": {
      "title": "E-mail consent",
      "replied": "Replied",
      "repliedHint": "They replied to a marketing e-mail. This stops their e-mail sequences.",
      "record": "Record consent…",
      "saidNo": "They said no",
      "loadFailed": "Their e-mail consent could not be loaded.",
      "retry": "Try again",
      "loading": "Loading their e-mail consent…",
      "banner": "On the do-not-email list since {date} ({why}). Marketing mail skips them; service mail like quotes and receipts still reaches them.",
      "erased": "This person was erased. Their address stays on the do-not-email list, so they are never e-mailed again. Nothing else is kept about them.",
      "noAddress": "This record has no e-mail address yet.",
      "history": "Consent history",
      "historyNote": "Newest first. Kept as it happened; entries can't be edited.",
      "historyEmpty": "Nothing recorded yet."
    },
    "purpose": {
      "newsletter": "Newsletter",
      "surveys": "Surveys"
    },
    "state": {
      "yes": "May be e-mailed",
      "notAsked": "Not asked",
      "unsubscribed": "Unsubscribed",
      "no": "Said no"
    },
    "why": {
      "link": "unsubscribed",
      "spam": "marked as spam",
      "bounce": "their mail bounced",
      "hand": "added by hand",
      "relayUnsubscribe": "unsubscribed through the mail service",
      "oldMark": "unsubscribed before records were kept",
      "leadFinder": "objected through Lead finder",
      "erased": "erased on request"
    },
    "how": {
      "inPerson": "In person",
      "phone": "By phone",
      "email": "By e-mail",
      "paper": "On paper"
    },
    "line": {
      "form": "Agreed on the form ‘{form}’",
      "formVersion": "Agreed on the form ‘{form}’ (wording {version})",
      "confirmed": "Confirmed by e-mail",
      "confirmedOn": "confirmed by e-mail {date}",
      "recorded": {
        "inPerson": "Agreed in person, recorded by {name}",
        "phone": "Agreed by phone, recorded by {name}",
        "email": "Agreed by e-mail, recorded by {name}",
        "paper": "Agreed on paper, recorded by {name}"
      },
      "ticked": "Ticked by {name}",
      "unticked": "Unticked by {name}",
      "reviewYes": "Confirmed by {name}",
      "reviewYesExtra": "(ticked before records were kept)",
      "reviewNo": "Left out by {name} at the send review",
      "import": "Brought in from a file",
      "importNo": "Brought in from a file as a no",
      "ownPageYes": "Said yes on their own page",
      "ownPageNo": "Said no on their own page",
      "forget": "Asked for their details to be forgotten",
      "ruleYes": "Set to yes by an automation",
      "ruleNo": "Set to no by an automation",
      "apiYes": "Set to yes through the API",
      "apiNo": "Set to no through the API",
      "systemYes": "Set to yes",
      "systemNo": "Set to no",
      "unsubscribed": {
        "newsletter": "Unsubscribed from the Newsletter by the e-mail link",
        "surveys": "Unsubscribed from Surveys by the e-mail link"
      },
      "unsubscribedAll": "Unsubscribed from all marketing mail by the e-mail link",
      "oneClick": "Unsubscribed with their mail app's unsubscribe button",
      "mailService": "Stopped by the mail service",
      "replied": "Replied — e-mail sequences stopped",
      "by": "by {name}",
      "from": "from {ip}",
      "note": "“{note}”"
    },
    "toast": {
      "recorded": "Consent recorded: {purpose}.",
      "replied": "Marked as replied. Their e-mail sequences stop.",
      "saidNo": "They are on the do-not-email list now.",
      "already": "They were on the do-not-email list already.",
      "failed": "That was not saved. Try again.",
      "erased": "This person was erased: nothing more is recorded about them."
    },
    "confirm": {
      "repliedTitle": "Mark as replied?",
      "repliedConfirm": "Mark as replied",
      "saidNoTitle": "Put them on the do-not-email list?",
      "saidNoBody": "Marketing mail skips them from now on; service mail like quotes and receipts still reaches them. Only a Super Admin can take them off the list.",
      "saidNoConfirm": "Put on the list",
      "cancel": "Cancel"
    },
    "dialog": {
      "title": "Record consent",
      "purpose": "Purpose",
      "how": "How did they agree?",
      "note": "Note",
      "stamp": "Your name and today's date are saved with it.",
      "cancel": "Cancel",
      "save": "Record consent",
      "close": "Close"
    }
  },
  "shownIn": {
    "label": "Shown in",
    "all": "All workspaces",
    "chosen": "Only these workspaces",
    "none": "No workspace",
    "noneHint": "Listed in no workspace. Tick one to list it there. Anything that already uses it still sends it.",
    "unseen": "{count, plural, one {Also shown in # workspace you can’t see.} other {Also shown in # workspaces you can’t see.}}",
    "unseenChip": "{count, plural, one {# other workspace} other {# other workspaces}}",
    "filter": {
      "label": "Workspace",
      "other": "Other databases"
    },
    "hidden": {
      "here": "Not listed in {workspace}. Anything that uses it still sends it.",
      "other": "Not listed here. Anything that uses it still sends it."
    },
    "kind": {
      "emailTemplate": "Email template",
      "report": "Report layout",
      "invoice": "Invoice layout"
    },
    "deletePlan": {
      "lead": "{count, plural, one {# item is listed only here. After the delete it is listed in no workspace:} other {# items are listed only here. After the delete they are listed in no workspace:}}",
      "after": "They stay, and anything that uses them still sends them. You can choose new workspaces for them later."
    },
    "saveFailed": "Couldn’t change where it is listed",
    "docsLink": "How Shown in works"
  },
  "workspaces": {
    "filter": {
      "label": "Workspace",
      "all": "All workspaces"
    },
    "column": "Workspaces",
    "alsoIn": "also in {workspace}",
    "section": {
      "addOn": "Add-on"
    },
    "serverNav": "Server",
    "card": {
      "server": "Server",
      "notInOne": "Not in a workspace",
      "workspace": "Workspace"
    },
    "menu": {
      "title": "Workspaces on {server}",
      "manage": "Manage workspaces"
    },
    "databases": "{count, plural, one {# database} other {# databases}}",
    "view": {
      "label": "Show workspaces",
      "one": "One at a time",
      "all": "All in one menu",
      "caption": "Applies to everyone on this server.",
      "docsLink": "How the two views differ"
    },
    "switched": "Switched to {name}"
  },
  "appFiles": {
    "download": {
      "action": "Download",
      "versionShape": "A version is three numbers, like 1.2.0.",
      "versionBelow": "It can’t be lower than {version}, the version the app is at.",
      "checkFailed": "The app did not pass its check, so it cannot be packed.",
      "tooLarge": "The file would be {size}, and an upload takes at most 32 MB. Large pictures in its screens or sample rows are the usual cause.",
      "buildFailed": "Its screens did not build, so it cannot be packed. {message}",
      "catalog": "This app is from the catalogue. Its screens are never packed again here.",
      "notInstalled": "This app is not installed from its folder yet, so it has no version to start from.",
      "title": "Download {app}",
      "closeLabel": "Close",
      "body": "The file holds the screens and their source, so another server can keep editing them. Build settings and scripts are left out.",
      "version": "Version",
      "packing": "Checking, building and packing…",
      "notYet": "Made when you press Download",
      "fingerprint": "Fingerprint",
      "copied": "Copied",
      "copy": "Copy",
      "fingerprintHint": "Whoever installs it can check the file against this.",
      "downloading": "Downloading {file}",
      "cancel": "Cancel",
      "close": "Done",
      "again": "Download again",
      "appLabel": "Download {name}",
      "noVersions": "Nothing is built yet, so there is nothing to download.",
      "leaks": "The file would carry something that must stay on this server, so it was not made. Take it out of these files, then download again.",
      "hitSecret": "{file}, line {line}: a secret this server keeps",
      "hitId": "{file}, line {line}: an id of this server"
    }
  },
  "appCopies": {
    "retired": {
      "title": "{app} is installed on {databases}",
      "body": "It is no longer at this address. Open the copy you meant:",
      "open": "Open it on {database}"
    }
  },
  "operatorLock": {
    "chip": "Set by the operator",
    "lockedOff": "The operator has switched this off for this installation."
  },
  "operatorSwitches": {
    "sqlite": "This installation does not open SQLite files: the operator allows only database servers.",
    "unlistedHost": "This installation connects only to the database hosts its operator allows.",
    "otherLogin": "On this database host, only the login and database the operator gave this installation work.",
    "metaFixed": "The operator decides where this installation keeps its own data.",
    "storage": "The operator keeps this installation’s files on its own disk, so no other destination can be added or tested.",
    "webhooks": "The operator has switched webhook steps off for this installation.",
    "aiProvider": "The operator allows only your own key to Anthropic, OpenAI or Google on this installation.",
    "aiAddress": "The operator does not allow an AI address of your own on this installation.",
    "payments": "The operator has switched payment services off for this installation.",
    "smsProviders": "The operator has switched text messages off for this installation.",
    "askOperator": "Only whoever runs this installation can change this.",
    "dataOverCap": "This database is over the trial’s size limit, so it is read-only. Delete some rows to continue.",
    "storageOverCap": "This installation’s files are over the trial’s limit, so nothing more can be stored. Delete some files to continue.",
    "extraSources": "A trial connects at most 3 databases. Remove one to connect another.",
    "sizeCapNotice": "This database is over the trial’s {limit} MB limit, so it is read-only. Delete some rows to continue.",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "{limit} MB limit",
    "sizeCapReadOnly": "Read-only: the database is over the trial’s limit",
    "packageUploads": "The operator installs add-ons and apps only from the catalog on this installation, so uploads are off.",
    "serverCodeUploads": "This installation takes uploaded packages without server code only. This package has a part that would run on the server.",
    "uploadLimit": "This installation takes {limit} package uploads a day, and they are used. Try again later.",
    "packageUnderReview": "The operator is checking this package. It can be installed once the check passes; this usually takes a few minutes.",
    "packageRefused": "The operator’s check refused this package: {reason}",
    "designerUploads": "The operator has switched uploads to the Designer off for this installation.",
    "designerCode": "The operator has switched code of your own off for this installation: the Designer builds from settings only.",
    "ownBuilds": "The operator has switched builds of your own off for this installation.",
    "designerNetwork": "The operator has switched picture search and Figma off for this installation.",
    "userMail": "This trial has ended, so this installation sends no more email.",
    "testBudget": "This installation has tested {limit} database connections in the last minute. Wait {seconds, plural, one {# second} other {# seconds}} and try again.",
    "payPages": "The operator has switched pay pages off for this installation.",
    "paymentWebhooks": "The operator does not let payment services call this installation.",
    "mappedDomains": "Only the domains the operator listed can point to this installation.",
    "marketingCampaigns": "The operator has switched marketing campaigns off for this installation.",
    "liftMailHold": "On this installation, today’s bounces and spam reports stay on the do-not-email list until tomorrow.",
    "customerScreens": "The AI that comes with this installation builds dashboards only. Screens for customers need your own AI key.",
    "reasonOperatorAiOnly": "On this installation, AI runs on the operator’s connection unless you add your own key to Anthropic, OpenAI or Google.",
    "reasonOperatorAiScope": "The AI that comes with this installation builds dashboards only.",
    "reasonNotAllowed": "The operator does not allow this on this installation."
  },
  "demo": {
    "accounts": {
      "title": "This is a demo",
      "lead": "Pick an account to look around. You get your own copy: change what you like, nobody else sees it, and it is deleted within a day.",
      "signInAs": "Sign in as {label}"
    },
    "locked": {
      "title": "The setup is locked in this demo",
      "body": "Everyone who tries this demo starts from the same setup, so it cannot be changed here. Records can: add, edit and delete as you like. Your own Adminium has all of this open.",
      "primary": "Back to the app"
    },
    "refused": {
      "full": "This demo is full right now. Try again in a few minutes.",
      "limit": "Too many demos were started from this network. Try again in an hour.",
      "notReady": "This demo is being updated. Try again in a few minutes.",
      "size": "Your copy of this demo is full, so nothing more can be saved in it.",
      "setup": "This is a demo, so its setup cannot be changed. Records can.",
      "off": "This is switched off in the demo."
    }
  },
  "board": {
    "addCard": "Add card",
    "compose": {
      "placeholder": "Card title…",
      "add": "Add",
      "cancel": "Cancel"
    },
    "empty": {
      "title": "No board columns",
      "body": "Add a status field to group cards into columns.",
      "noRowsTitle": "No cards yet",
      "noRowsBody": "Cards appear here as soon as the table has rows."
    }
  },
  "calendar": {
    "dateRange": "Date range",
    "compose": {
      "placeholder": "Event title…",
      "add": "Add",
      "cancel": "Cancel",
      "open": "Add event",
      "choose": "What this event is for",
      "choosePlaceholder": "Choose…"
    },
    "agenda": {
      "empty": "Nothing scheduled"
    }
  },
  "scheduler": {
    "prevWeek": "Previous week",
    "nextWeek": "Next week",
    "week": "Week",
    "month": "Month",
    "resource": "Resource",
    "coverage": "Coverage",
    "addShift": "Add shift",
    "shiftCount": "{n} shifts"
  },
  "chat": {
    "messageSent": "Message sent",
    "sendFailed": "The message could not be sent."
  },
  "planning": {
    "drawer": {
      "close": "Close",
      "loading": "Loading record",
      "error": "Could not load this record."
    }
  },
  "trial": {
    "noBackups": "Trials have no backups. Export anything you want to keep.",
    "daysLeft": "{count, plural, one {# day left} other {# days left}}",
    "exportEverything": "Export everything",
    "upgrade": "Upgrade",
    "ended": "This trial has ended.",
    "readOnly": "Read-only: this trial has ended",
    "readOnlyChip": "Read-only",
    "upgradeLine": "Keep this installation: everything stays as it is.",
    "ownDatabase": "Using your database at {host}",
    "ownDatabaseNoHost": "Using your own database",
    "ownDatabaseDown": "Can’t reach your database at {host}: {reason}",
    "ownDatabaseDownNoHost": "Can’t reach your database: {reason}",
    "ownDatabaseChange": "Change",
    "ownDatabaseReason": {
      "auth": "the user name or password was refused",
      "unreachable": "it does not answer",
      "dns": "its address cannot be found",
      "tls": "the secure connection failed",
      "refusedByUs": "this server does not connect to that address",
      "locked": "its login was refused too often, so it waits up to an hour",
      "ipv6Only": "it can be reached over IPv6 only",
      "noDatabase": "the database does not exist",
      "noPermission": "this login may not read it",
      "empty": "it has no tables"
    }
  },
  "setup": {
    "title": "Set up Adminium",
    "subtitle": "Create the first administrator. This happens once.",
    "progress": "Setup progress",
    "steps": {
      "account": "Admin account",
      "consent": "Privacy"
    },
    "account": {
      "name": "Your name",
      "email": "Email",
      "emailInvalid": "Enter a valid email address.",
      "password": "Password",
      "passwordHelper": "At least {min} characters.",
      "passwordTooShort": "Use at least {min} characters.",
      "confirm": "Confirm password",
      "passwordMismatch": "Passwords do not match.",
      "continue": "Continue",
      "strength": "Password strength",
      "strengthLevels": {
        "weak": "Weak",
        "fair": "Fair",
        "good": "Good",
        "strong": "Strong"
      }
    },
    "consent": {
      "telemetry": {
        "title": "Share anonymous usage data",
        "description": "Helps us see which database engines to prioritize. Off unless you turn it on."
      },
      "updates": {
        "title": "Check for new releases",
        "description": "Shows a notice when a new version — including a security fix — is available. This asks GitHub for the latest release, which reveals this instance’s IP address and version to GitHub. Nothing else is sent."
      },
      "sentTitle": "Exactly what is sent:",
      "sent": {
        "instanceId": "A random instance ID (a UUID generated here; not derived from your name, host, or database)",
        "version": "The Adminium version this instance runs",
        "engines": "Which database engine types are connected (e.g. \"postgres\") — types only"
      },
      "neverTitle": "Never sent:",
      "never": {
        "schema": "Your schema — no table, column, or enum names",
        "rows": "Your data — not a single row, ever",
        "connections": "Connection strings, hostnames, or credentials",
        "people": "User emails, names, or IDs",
        "llm": "AI prompts or run contents"
      },
      "reversible": "Both are off by default and you can change either one later in Settings.",
      "back": "Back",
      "finish": "Create admin account"
    },
    "error": {
      "alreadyCompleted": "This instance has already been set up. Sign in with the existing admin account.",
      "rejected": "The server rejected those details. Check the email and password and try again.",
      "failed": "Setup failed. Check your connection and try again."
    }
  },
  "prefs": {
    "theme": {
      "label": "Theme",
      "light": "Light",
      "dark": "Dark",
      "system": "System"
    },
    "accent": {
      "label": "Accent color",
      "indigo": "Indigo",
      "blue": "Blue",
      "teal": "Teal",
      "violet": "Violet",
      "rose": "Rose",
      "red": "Red",
      "orange": "Orange",
      "black": "Black"
    },
    "density": {
      "label": "Density",
      "comfortable": "Comfortable",
      "compact": "Compact"
    },
    "locale": {
      "label": "Language",
      "directionNote": "Text direction: right to left (set automatically by the language)",
      "communityDraft": "This translation is a community draft — it has not been reviewed by a native speaker yet."
    }
  },
  "notifications": {
    "channel": {
      "inApp": "In-app",
      "email": "Email",
      "push": "Push"
    },
    "event": {
      "reportReady": "Scheduled report ready",
      "reportFailed": "Scheduled report failed",
      "backupCompleted": "Backup completed",
      "ruleNotice": "A notice from a rule",
      "mention": "Somebody mentioned me",
      "formsAnswer": "A form has a new answer",
      "formsLimit": "A form hit its limit",
      "chatBudget": "A chat’s automatic answers stopped for the day",
      "chatWaiting": "A website chat is waiting for a person",
      "chatPaused": "New website chats were paused",
      "translationsFilled": "A fill with AI ended",
      "mailMailbox": "A mailbox stopped receiving mail",
      "mailSending": "Mail stopped going out through a sign-in",
      "deskReplyUndelivered": "A reply did not reach the customer",
      "deskMailHeld": "A mail is held at the desk",
      "deskAssigned": "A ticket is assigned to you",
      "deskAtRisk": "A ticket’s target is at risk",
      "deskWeek": "Your team’s week at the desk",
      "pinTablet": "Many wrong PINs were typed on a shared tablet",
      "pinNewCode": "Somebody made you a new start code for a shared tablet"
    }
  },
  "desktop": {
    "settings": {
      "explainer": "These settings apply to the Adminium app on this computer only. They are stored on this machine, not in the server’s settings.",
      "title": "Desktop settings"
    },
    "security": {
      "heading": "Sign-in"
    },
    "requireLogin": {
      "label": "Require login on this device",
      "description": "Adminium normally signs you in automatically on this computer. Turn this on to ask for your password at every launch — worth it if other people can use this machine. It takes effect the next time you open Adminium.",
      "savedOn": "Login required on the next launch",
      "savedOff": "Adminium will skip the login on this computer",
      "saveFailed": "Could not save that setting. Try again."
    },
    "chip": {
      "local": "Local",
      "lanShare": "Local · Sharing on LAN",
      "remoteDb": "Local + remote DB",
      "remoteDbOffline": "Remote DB offline",
      "remoteDbOfflineDetail": "Can't reach {names}. Pages for those connections show a reconnect state."
    },
    "lan": {
      "heading": "Share on local network",
      "label": "Let other devices on this network use Adminium",
      "description": "Other computers, tablets and phones on the same network can open Adminium in a browser and sign in with their own account. Adminium has to stay open on this computer for them to reach it.",
      "savedOn": "Sharing on your local network",
      "savedOff": "Sharing stopped — Adminium is back to this computer only",
      "saveFailed": "Could not change network sharing",
      "noUsers": "You're the only person with an account, so nobody else can sign in yet. Sharing still works — you'll just need to invite people before they can use it.",
      "usersUnknown": "Adminium couldn't check who else has an account on this computer. Sharing still works, and anyone with an account can sign in — this check is the only thing that failed.",
      "acknowledge": "I understand — I'll invite people next",
      "port": "Port",
      "portHelper": "Default {port}",
      "portInvalid": "Use a number between 1024 and 65535.",
      "applyPort": "Change port",
      "portInUse": "Port {port} is already in use by another program.",
      "portInUseHint": "Nothing was changed — sharing is still off.",
      "portInUseNoSuggestion": "Nothing was changed. Try a different port.",
      "tryPort": "Try {port}",
      "urlsHeading": "Open this on another device",
      "noUrls": "This computer isn't connected to a network right now, so there's no address to share. Connect to Wi-Fi or plug in a cable and this list will fill in.",
      "copyUrl": "Copy",
      "sessions": "{count, plural, =0 {No devices signed in from this network} one {# device signed in from this network} other {# devices signed in from this network}}",
      "sessionsUnknown": "Checking who is connected…",
      "pending": "Starting to share…",
      "mismatch": "Adminium is still reachable on this network",
      "mismatchBody": "Sharing is switched off, but the server has not released the network yet. Restart Adminium to close it.",
      "transportTitle": "Traffic on your local network is not encrypted.",
      "transportBody": "Share only on networks you trust. For remote access, use Adminium self-host behind HTTPS.",
      "firewall": "The first time you share, your operating system will ask whether to allow incoming connections — choose Allow, or other devices will not be able to reach Adminium.",
      "manageTeam": "Manage users & roles"
    },
    "stop": {
      "turn": "The Designer is in the middle of a turn.",
      "start": "An app is being added to this project.",
      "save": "Your changes are being saved.",
      "restore": "An earlier version is being put back.",
      "style": "The style is being changed.",
      "other": "This project is being changed.",
      "quitDetail": "If you quit now it is stopped where it is. What was already written stays.",
      "closeDetail": "If you close the project now it is stopped where it is. What was already written stays.",
      "quitAnyway": "Quit anyway",
      "closeAnyway": "Close anyway",
      "keepWorking": "Keep working",
      "shareDetail": "If you share now it is stopped where it is. What was already written stays.",
      "shareAnyway": "Stop and share"
    },
    "shared": {
      "banner": "This project is shared on your network. The Designer is off while it is.",
      "details": "Sharing details"
    }
  },
  "slipCode": {
    "title": "Enter your code",
    "subtitle": "It’s on the slip your workplace gave you.",
    "label": "Code",
    "invalid": "Enter the code from your slip.",
    "submit": "Continue",
    "back": "Back to sign in",
    "failedTitle": "That code doesn’t work",
    "failedBody": "Check it against your slip. If it still doesn’t work, ask your workplace for a new one."
  },
  "confirmPerson": {
    "title": "Is this your staff record?",
    "checking": "Checking who is signed in…",
    "signedOutBody": "Sign in with your own account to answer. Nothing changes until you do.",
    "signIn": "Sign in",
    "signedInBody": "You are signed in as {name}. Saying yes links a staff record at your workplace to this account. Only do it if your workplace asked you to.",
    "confirm": "Yes, this is me",
    "otherAccount": "Use a different account",
    "doneTitle": "You are linked",
    "doneBody": "Your staff record now belongs to this account.",
    "deadTitle": "This link doesn’t work",
    "deadBody": "It may have expired, already been used, been replaced by a newer one, or be meant for a different account. Ask your workplace for a new one, or sign in with a different account.",
    "failed": "That did not work. Try again.",
    "retry": "Try again",
    "continue": "Continue"
  },
  "settings": {
    "defaults": {
      "title": "Global defaults",
      "subtitle": "Server-wide appearance and language defaults.",
      "explainer": "These defaults apply to all users unless they override them. Anyone can set their own preference under Profile → Preferences — personal preferences always win for that user.",
      "appearanceHeading": "Appearance defaults",
      "languageHeading": "Language & region defaults",
      "adoption": "{following, number} of {total, plural, one {# user} other {# users}} follow this default.",
      "weekStartNote": "Week start and number formats follow the language.",
      "save": "Save defaults",
      "saved": "Server defaults updated",
      "saveFailed": "Could not save the server defaults. Try again.",
      "liveNote": "Saving broadcasts the change live — signed-in users who follow a default see it apply without a reload.",
      "workspaceView": {
        "label": "Workspaces in the menu"
      }
    },
    "notifications": {
      "subtitle": "Choose what you’re notified about and how",
      "matrixLabel": "Notify me about",
      "rowHeader": "Event",
      "saving": "Saving…",
      "saved": "Saved",
      "unavailable": "Not available yet",
      "loading": "Loading preferences",
      "errorTitle": "These settings failed to load",
      "emptyTitle": "Nothing to configure yet",
      "emptyBody": "Notification events appear here as producers ship.",
      "saveFailed": "Could not save this change."
    },
    "translations": {
      "locales": {
        "heading": "Available languages",
        "help": "Turn a language off to remove it from every language picker. Anyone already using it keeps it until they choose another."
      },
      "locale": {
        "builtin": "Built in",
        "custom": "Custom",
        "overrides": "{count, plural, =0 {no custom text} one {# custom string} other {# custom strings}}",
        "enable": "Turn on",
        "disable": "Turn off",
        "delete": "Delete",
        "deleted": "Language removed",
        "deletedDetail": "{users, plural, one {# person} other {# people}} moved back to the server default; {strings, plural, one {# translation} other {# translations}} deleted.",
        "deleteFailed": "Could not remove that language",
        "add": "Add a language",
        "added": "Language added",
        "create": "Add language",
        "id": "Language code",
        "intlTag": "Formatting rules from",
        "native": "Name in the language itself",
        "english": "Name in English",
        "dir": "Text direction",
        "ltr": "Left to right",
        "rtl": "Right to left",
        "font": "Script",
        "latin": "Latin",
        "arabic": "Arabic",
        "cjk": "Chinese / Japanese / Korean",
        "intlHelp": "Formatting rules decide how numbers, dates and plurals behave. Pick the closest language that already has them — it does not have to match your language code."
      },
      "legal": {
        "lockedIn": "Locked in {language}.",
        "lockedWhy": "These are the legal kit’s words, checked for each of its 8 languages. They can’t be changed here; a legal-kit release changes them, and the apps read them from the kit.",
        "write": "Write it…",
        "writeTitle": "Write a locked word in {language}",
        "wording": "Legal wording",
        "why": "This is the law’s wording. The legal kit ships it checked in 8 languages; {language} isn’t one of them, so you write it once and say you answer for it.",
        "english": "English",
        "model": "the model to follow",
        "checked": "checked",
        "whyLocked": "Why locked",
        "whyLockedText": "What a business must tell its customers, in words checked against the law.",
        "never": "Fill with AI never writes locked words, and Export for Adminium never offers them.",
        "type": "Type this sentence to confirm",
        "copy": "Copy the sentence",
        "matches": "Matches. Save is on.",
        "notYet": "Not matching yet. Save stays off until it does.",
        "audit": "Saved in the audit log with your name, the time, the sentence and the words.",
        "cancel": "Cancel",
        "save": "Save the locked word",
        "saved": "Locked word saved"
      }
    }
  },
  "projectAction": {
    "done": "{label}: done",
    "failed": "{label} did not finish",
    "menu": "Actions",
    "run": "Run",
    "selected": "{count, plural, one {# record} other {# records}}"
  },
  "views": {
    "baseView": "All records",
    "menuLabel": "Saved views",
    "saveAs": "Save current as view…",
    "updateActive": "Update “{name}”",
    "rename": "Rename…",
    "setDefault": "Set as default",
    "delete": "Delete…",
    "saveTitle": "Save view",
    "save": "Save view",
    "renameTitle": "Rename view",
    "saveName": "Save name",
    "nameLabel": "View name",
    "namePlaceholder": "e.g. Active this month",
    "nameRequired": "Enter a name for this view.",
    "saveFailed": "Could not save the view.",
    "deleteTitle": "Delete view",
    "deleteBody": "This removes the saved view. Your data is not affected.",
    "deletePrompt": "Type the view name to confirm",
    "deleteConfirm": "Delete view",
    "savedToast": "View “{name}” saved.",
    "updatedToast": "View “{name}” updated.",
    "defaultToast": "“{name}” is now the default view.",
    "deletedToast": "View “{name}” deleted."
  },
  "analytics": {
    "title": "Analytics",
    "subtitle": "Figures from your tables and from your visitors, in one place.",
    "tab": {
      "overview": "Overview",
      "boards": "Boards",
      "visitors": "Visitors"
    },
    "period": {
      "menu": "Period",
      "today": "Today",
      "days7": "7 days",
      "days30": "30 days",
      "month": "This month",
      "lastMonth": "Last month",
      "custom": "Custom…",
      "customShort": "Custom",
      "zoneNote": "“This month” is counted in the business’s time zone ({zone}).",
      "applies": "Applies to {n} of {m} figures"
    },
    "compare": {
      "label": "Compare with:",
      "menu": "Compare with",
      "prior": "Period before",
      "year": "Same period last year",
      "note": "A figure with no data for the compared period shows no change rather than +100%."
    },
    "custom": {
      "title": "Custom period",
      "from": "From",
      "to": "To",
      "note": "Up to {n} days.",
      "apply": "Apply",
      "order": "The first day comes before the last.",
      "future": "Pick days up to today.",
      "long": "Pick at most {n} days."
    },
    "reach": {
      "title": "Visitors can’t reach this server yet",
      "body": "This server has no public address that visitors can open, so nothing is counted. Once it has one, visits show here within a minute.",
      "check": "Can visitors reach your public pages?",
      "desktopTitle": "This computer doesn’t serve public pages",
      "desktopBody": "Adminium Desktop runs on this computer only, so nobody outside can visit and nothing is counted. Put your app on a server to count visitors. Your boards and figures work as usual.",
      "desktopLink": "How to move to a server"
    },
    "overview": {
      "connection": "Connection",
      "automatic": "An automatic board from your tables",
      "savedNote": "Saved as a board",
      "firstEdit": "Your first edit saves it as a board",
      "edit": "Edit board",
      "saveFailed": "The board could not be saved. Try again.",
      "visitorsTitle": "Visitors",
      "visitorsWhere": "Your site and shop",
      "vsPrior": "vs the period before",
      "vsYear": "vs the same period last year",
      "allVisitors": "All visitors",
      "allTime": "All time (fixed)",
      "fixedMonths": "Last {n} months (fixed)",
      "fixedDays": "Last {n} days (fixed)",
      "fixedOwn": "Its own period (fixed)",
      "dayOne": {
        "title": "Counting started today.",
        "body": "Visits show here as people open your site and shop.",
        "link": "Your public pages"
      },
      "reachable": "Visitors can reach this server",
      "off": {
        "title": "Counting is off.",
        "ask": "Ask the people who look after privacy to turn it on.",
        "none": "Nothing about visitors is counted on this server.",
        "turnOn": "Turn on in Tracking"
      },
      "held": "Some figures are hidden because you can read only some rows.",
      "nothing": {
        "title": "No figures to show yet",
        "body": "Once a database with tables you can read is connected, its figures show here."
      },
      "none": {
        "title": "Nothing to count here yet",
        "body": "This database has no table with dates to draw figures from. Boards you make show in the Boards tab."
      }
    },
    "boards": {
      "figure": "1 figure",
      "figures": "{n} figures",
      "fromApp": "From the {app} app",
      "savedFromOverview": "Saved from Overview on {date}",
      "edited": "Edited {when}",
      "editedBy": "Edited {when} by {name}",
      "more": "{name}: more",
      "open": "Open",
      "edit": "Edit in the builder",
      "toPages": "Move to Pages",
      "toAnalytics": "Move to Analytics",
      "history": "History",
      "inAnalytics": "Analytics",
      "inPages": "Pages",
      "madeHere": "Made here",
      "fromApps": "From apps",
      "all": "All",
      "show": "Show",
      "new": "New board",
      "newNote": "It opens in the builder, kept in Analytics.",
      "name": "Name",
      "newFailed": "The board could not be made. Try again.",
      "make": "Make board",
      "none": "No boards yet",
      "noneBody": "A board is a page of figures you choose. Make one in the builder, or edit the Overview and it is saved as your first board.",
      "countOne": "1 board you may open",
      "count": "{n} boards you may open",
      "note": "A board is a dashboard page. It shows in one place in the rail: Analytics or Pages.",
      "moveFailed": "The board could not be moved. Try again."
    },
    "board": {
      "gone": "This board is not there",
      "goneBody": "It was removed, or you may not open it.",
      "back": "All boards",
      "breadcrumb": "Breadcrumb",
      "edit": "Edit",
      "menu": "Board menu",
      "asPage": "Open as a page",
      "share": "Share…",
      "duplicate": "Duplicate",
      "copyName": "{name} (copy)",
      "shareButton": "Share"
    },
    "history": {
      "title": "History · last 10 versions",
      "made": "Made the board",
      "period": "Changed the period",
      "added": "Added “{title}”",
      "removed": "Took off “{title}”",
      "movedOne": "Moved “{title}”",
      "moved": "Moved {n} figures",
      "changedOne": "Changed “{title}”",
      "changed": "Changed the board",
      "someone": "Someone no longer here",
      "milo": "Milo, asked by {name}",
      "none": "No versions yet. Each change to the board is kept here, the last 10.",
      "restore": "Restore",
      "restored": "Put back",
      "refused": "It cannot be put back: the board changed since.",
      "note": "Opening a version shows it; “Restore” puts it back as a new version.",
      "now": "Now",
      "preview": "This version: {list}",
      "restoredVersion": "Put an earlier version back"
    },
    "alert": {
      "title": "Alert me",
      "onOverview": "{figure} · on the Overview",
      "onBoard": "{figure} · on {board}",
      "when": "Tell me when",
      "is": "is",
      "direction": "Direction",
      "above": "above",
      "below": "below",
      "change": "changes by %",
      "line": "Line",
      "checked": "Checked every",
      "often": "How often",
      "every15": "15 minutes",
      "everyHour": "hour",
      "everyDay": "day",
      "by": "Tell me by",
      "notice": "Notice in Adminium",
      "email": "Email to {email}",
      "ruleAbove": "It fires once each time it crosses the line, then waits until the figure is back below {line}. At most 10 alerts a day.",
      "ruleBelow": "It fires once each time it crosses the line, then waits until the figure is back above {line}. At most 10 alerts a day.",
      "ruleChange": "It fires once each time the figure moves by {line} % or more against the period before, then waits until it is back within it. At most 10 alerts a day.",
      "failed": "The alert could not be saved. Try again.",
      "savedIn": "Saved in your name: Analytics › Your alerts",
      "save": "Save alert"
    },
    "email": {
      "title": "Email this weekly",
      "from": "{board} · from Share",
      "every": "Every",
      "at": "At",
      "period": "Period in the email",
      "sevenDays": "The 7 days before",
      "thirtyDays": "The 30 days before",
      "monthBefore": "The month before",
      "recipients": "Recipients · staff with an account only",
      "add": "Add a person",
      "addPlaceholder": "Add a person…",
      "matches": "People found",
      "remove": "Remove {name}",
      "all": "Sees all {count} figures",
      "some": "{name} will see {shown} of {count} figures — {left} need tables {name} can’t read",
      "none": "{name} can’t read any of the {count} figures: not sent",
      "noBoard": "{name} can’t open this board",
      "gone": "{name} has no active account: not sent",
      "shareWith": "Share the board with {name}",
      "preview": "Preview",
      "previewAs": "Preview as {name}",
      "mayNot": "Only someone who manages Scheduled reports can start a board email.",
      "note": "Each person gets the figures their own access allows, worked out again at every send. Someone who loses access is skipped, and you are told in the run log.",
      "theirFigures": "Their figures are read under their own access when it is sent.",
      "leftOut": "Left out for you: {list}. They need tables you can’t read.",
      "openBoard": "Open board",
      "failed": "The email could not be started. Try again.",
      "listed": "Shows in Scheduled reports as “Board · {board}”.",
      "reportName": "Board · {board}",
      "start": "Start sending"
    },
    "addTo": {
      "title": "Add to a board",
      "which": "Which board",
      "new": "A new board",
      "none": "There is no board you may change, and you may not make one.",
      "add": "Add to board",
      "done": "Added at the bottom of the board.",
      "open": "Open the board",
      "close": "Done",
      "failed": "The figure could not be added. Try again."
    },
    "alerts": {
      "title": "Your alerts",
      "subtitle": "Saved in your name. Each reads its figure with your access.",
      "above": "Above {line}",
      "below": "Below {line}",
      "change": "Changes by {line} %",
      "every15": "checked every 15 minutes",
      "everyHour": "checked every hour",
      "everyDay": "checked every day at 09:00",
      "byBoth": "Notice in Adminium and email",
      "byEmail": "Email",
      "byNotice": "Notice in Adminium",
      "pausedLostRead": "Paused: you can no longer read this figure",
      "pausedFailures": "Paused: it could not be read 3 times in a row",
      "paused": "Paused",
      "loadFailed": "Your alerts could not be loaded. Try again.",
      "none": "No alerts yet. To set one, choose Alert me in a figure’s ⋯ menu.",
      "never": "Not told you yet",
      "lastFired": "Last told you {when}",
      "deleteLabel": "Delete the alert “{figure}”",
      "delete": "Delete",
      "deleteFailed": "The alert could not be deleted. Try again."
    }
  },
  "statusLink": {
    "title": "Status page",
    "intro": "Anyone who has the private link sees how far this is, without an account.",
    "copy": "Copy link",
    "renew": "New link…",
    "end": "End link…",
    "copied": "Copied. The link works until {date} at the latest.",
    "byHand": "Copy this link. It works until {date} at the latest.",
    "link": "Private link",
    "ended": "The link has ended. Copying it again, or the next message, makes a new one.",
    "copiedBy": "Copied by {people}",
    "somebodyGone": "a removed account",
    "failed": "That did not work",
    "renewTitle": "Make a new link?",
    "renewBody": "The old link stops working now, also in messages already sent. The new one is copied for you.",
    "renewConfirm": "Make a new link",
    "endTitle": "End this link?",
    "endBody": "It stops working now, also in messages already sent.",
    "endConfirm": "End the link",
    "copiedOnly": "Copied.",
    "byHandOnly": "Copy this link.",
    "moved": "The link handed out before has stopped, because this record now belongs to somebody else. Copying the link makes a new one."
  },
  "signOutKept": {
    "title": "Sign out and lose what was not sent?",
    "body": "{count, plural, one {# save was} other {# saves were}} made without a signal and never sent, or refused. Signing out deletes them from this device, with their photos. To keep them, stay signed in and open the page they were made on.",
    "stay": "Stay signed in",
    "confirm": "Sign out and delete them"
  }
} as const;
