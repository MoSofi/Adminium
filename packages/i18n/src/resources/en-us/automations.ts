// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "Automation rules",
    "subtitle": "Trigger workflows automatically when things happen.",
    "new": "New rule",
    "empty": {
      "title": "No rules yet",
      "body": "Create a rule to run steps automatically when something happens."
    },
    "none": "Select a rule to see its flow"
  },
  "kpi": {
    "activeRules": "Active rules",
    "runsToday": "Runs today",
    "successRate": "Success rate",
    "timeSaved": "Time saved (mo)"
  },
  "filter": {
    "all": "All",
    "active": "Active",
    "paused": "Paused"
  },
  "card": {
    "runs": "runs",
    "success": "success",
    "never": "Never run",
    "toggle": "Toggle"
  },
  "status": {
    "active": "Active",
    "paused": "Paused"
  },
  "flow": {
    "steps": "{count, plural, one {# step} other {# steps}}",
    "saves": "saves {time} / run",
    "runs30d": "runs 30d",
    "success": "success",
    "test": "Test",
    "running": "Running",
    "noSample": "No record to test with — add one first",
    "menu": "Rule actions"
  },
  "menu": {
    "rename": "Rename",
    "duplicate": "Duplicate",
    "delete": "Delete"
  },
  "delete": {
    "title": "Delete {name}?",
    "body": "Its run history goes with it. This cannot be undone.",
    "confirm": "Delete",
    "cancel": "Cancel"
  },
  "save": {
    "unsaved": "Unsaved changes",
    "saving": "Saving…",
    "saved": "All changes saved",
    "action": "Save"
  },
  "guard": {
    "title": "Leave without saving?",
    "body": "Your changes to this rule will be lost.",
    "stay": "Keep editing",
    "leave": "Leave"
  },
  "toast": {
    "saved": "Rule saved",
    "enabled": "{name} is on",
    "paused": "{name} is paused",
    "incomplete": "Finish “{step}” before switching this rule on",
    "duplicated": "{name} duplicated",
    "deleted": "{name} deleted",
    "failed": "That did not save — {reason}",
    "unfilled": "“{step}” will send {names} as written — nothing fills it"
  },
  "canvas": {
    "insert": "Insert step here",
    "addStep": "Add step",
    "remove": "Remove step"
  },
  "kind": {
    "trigger": "TRIGGER",
    "condition": "FILTER",
    "branch": "IF / ELSE",
    "wait": "DELAY",
    "action": "ACTION"
  },
  "branch": {
    "ifMatches": "If matches",
    "otherwise": "Otherwise"
  },
  "picker": {
    "title": "Add a step",
    "before": "Before · {title}",
    "end": "At the end of the flow",
    "inBranch": "Inside branch · {label}",
    "actions": "Actions",
    "logic": "Logic",
    "close": "Close",
    "addOns": "From add-ons",
    "addOnStep": "{addOn}: {step}"
  },
  "pick": {
    "email": "Send email",
    "emailDesc": "From a saved template",
    "notification": "Send notification",
    "notificationDesc": "Tell people on this server",
    "create": "Create record",
    "createDesc": "Add a row to a table",
    "update": "Update field",
    "updateDesc": "Write back to a record",
    "webhook": "Call webhook",
    "webhookDesc": "Send data anywhere",
    "slack": "Slack message",
    "slackDesc": "Post to a channel",
    "branch": "If / else branch",
    "branchDesc": "Split into two paths",
    "filter": "Only continue if",
    "filterDesc": "Stop when unmatched",
    "wait": "Wait / delay",
    "waitDesc": "Hold before next step",
    "stop": "Stop workflow",
    "stopDesc": "Halt this run here",
    "document": "Draw document",
    "digest": "Send each person a summary",
    "digestDesc": "One email each, of the rows that are theirs",
    "text": "Send text",
    "textDesc": "A short text from a text template"
  },
  "node": {
    "email": {
      "sub": "Template · pick one",
      "summary": "Template · {template} → {to}"
    },
    "notification": {
      "sub": "Choose who to tell",
      "summary": "To · {who}"
    },
    "create": {
      "sub": "Table · pick one",
      "summary": "{table} · {count} values"
    },
    "update": {
      "sub": "Set a value",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON payload",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "Channel · add a webhook URL",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "Wait / delay",
      "sub": "Pause for {duration}"
    },
    "stop": {
      "title": "Stop workflow",
      "sub": "Ends the run"
    },
    "condition": {
      "empty": "Set a condition"
    },
    "trigger": {
      "record": "When a record is {event} in {table}",
      "interval": "Every {minutes} minutes",
      "daily": "Daily at {time}",
      "weekly": "Weekly on {day} at {time}",
      "monthly": "Monthly on day {day} at {time}",
      "sub": "Trigger · {event}",
      "figure": "When {figure} crosses a line"
    },
    "document": {
      "summary": "Draws a document"
    },
    "digest": {
      "summary": "{template} · {count, plural, one {# section} other {# sections}}"
    },
    "text": {
      "sub": "Template · pick one",
      "summary": "Text · {template} → {to}"
    }
  },
  "event": {
    "created": "created",
    "updated": "updated",
    "deleted": "deleted"
  },
  "insp": {
    "stepName": "Step name",
    "description": "Description",
    "condition": "Condition",
    "lookAt": "Look at",
    "thisRecord": "This record",
    "related": "Related records",
    "field": "Field",
    "value": "Value",
    "countOf": "Count of",
    "where": "where",
    "isThisRecords": "is this record's",
    "andWhere": "and where",
    "branchLabels": "Branch labels",
    "onError": "Continue on error",
    "onErrorBody": "Run later steps even if this one fails",
    "moveUp": "Move up",
    "moveDown": "Move down",
    "duplicate": "Duplicate",
    "delete": "Delete",
    "close": "Close",
    "settings": "Settings",
    "documentNote": "This step belongs to a document mapping. Change what it draws, and who it is emailed to, in Admin › Document mappings.",
    "wordsIs": "{link}: {addOn} says {state}",
    "wordsNot": "{link}: {addOn} does not say {state}",
    "wordsIn": "in stock",
    "wordsLow": "low",
    "wordsOut": "out of stock",
    "wordsNote": "An add-on answers this. It is false while the add-on is off or cannot answer."
  },
  "op": {
    "is": "is",
    "isNot": "is not",
    "contains": "contains",
    "gt": "is greater than",
    "lt": "is less than",
    "isEmpty": "is empty",
    "notEmpty": "is not empty",
    "withinNext": "is within the next",
    "withinLast": "is within the last",
    "moreThanAgo": "was more than … ago",
    "moreThanAhead": "is more than … from now"
  },
  "unit": {
    "minutes": "{count, plural, one {minute} other {minutes}}",
    "hours": "{count, plural, one {hour} other {hours}}",
    "days": "{count, plural, one {day} other {days}}"
  },
  "trig": {
    "title": "Trigger",
    "kind": "When",
    "record": "A record is {event}",
    "schedule": "On a schedule",
    "table": "Table",
    "changed": "Only when this column changes",
    "anyColumn": "Any column",
    "watch": {
      "on": "Also watches for rows written outside Adminium · every minute · via {column}",
      "off": "Watching is off: this table has no {shape}-shaped column or increasing key, so only writes made through Adminium trigger this rule",
      "deleted": "Deleted rows cannot be watched; only deletes made through Adminium trigger this rule",
      "fromNow": "Rows from now on"
    },
    "when": "Only when",
    "every": "Every",
    "at": "At",
    "timezone": "Timezone",
    "forEach": "For each record of",
    "forEachWhere": "where",
    "noTable": "No table — one run per tick",
    "once": "Once per record",
    "onceBody": "A record that matched before is not run again",
    "timeSaved": "Time saved per run",
    "timeSavedBody": "Minutes a person would have spent — shown as “saves” on the rule",
    "addCondition": "Add a condition",
    "connection": "Connection",
    "perSpell": "Again when it matches anew",
    "perSpellBody": "A record that stops matching and matches again later is run again: once for each such spell"
  },
  "sched": {
    "interval": "Interval",
    "daily": "Daily",
    "weekly": "Weekly",
    "monthly": "Monthly"
  },
  "email": {
    "template": "Template",
    "to": "To",
    "toField": "This record's email",
    "toFixed": "Addresses",
    "column": "Column",
    "addresses": "Add an address…",
    "placeholders": "Placeholders",
    "ph": {
      "appOwned": "This template belongs to an app, which fills these itself when it sends. A rule fills only what is marked here.",
      "hint": "What the template reads, and what fills each one.",
      "record": "From this record",
      "rule": "Filled by the rule",
      "mapped": "Filled by this step",
      "backup": "Has its own backup text",
      "unfilled": "Not filled",
      "fillWith": "Fill {token} with",
      "text": "A text",
      "textFor": "Text for {token}"
    },
    "notAddress": "{column} is not an address. Choose a column that holds one.",
    "templatesOff": "{count, plural, one {# template is} other {# templates are}} switched off and not shown.",
    "templatesOffLink": "Open Email templates",
    "findColumn": "Find a column…",
    "noColumn": "No column matches.",
    "addressColumns": "Address columns",
    "thisTable": "This table · {table}",
    "fromLink": "From {link} · {table}.{column}",
    "toStaff": "The person on this record"
  },
  "notif": {
    "to": "Send to",
    "roles": "Everyone with a role",
    "users": "Specific people",
    "title": "Title",
    "body": "Message",
    "column": "The person on this record",
    "columnPick": "Which person",
    "columnChoose": "Choose a column…",
    "columnNone": "This table has no column that holds a staff member.",
    "columnEmpty": "A record with nobody in that column tells nobody, and the run says so.",
    "urgent": "Urgent",
    "urgentBody": "Told at once, also in a person’s quiet hours",
    "languages": "Also written in {languages}: each person is told in theirs. Changing the title or the message here writes it in one language for everybody."
  },
  "rec": {
    "table": "Table",
    "values": "Values",
    "addValue": "Add a value",
    "column": "Column",
    "value": "Value",
    "now": "Now",
    "fromSetting": "From settings: {column}",
    "dayCount": "{count, plural, one {# day} other {# days}}",
    "daysAfter": "{days} after {from}",
    "remove": "Remove this value",
    "tokenHint": "Use {token} to copy from the record",
    "name": "Name of the new row, for later steps (optional)",
    "nameHint": "A later step reads it as {token}"
  },
  "hook": {
    "url": "URL",
    "method": "Method",
    "body": "Body",
    "bodyJson": "JSON (event, rule, record)",
    "bodyText": "Custom text",
    "header": "Header",
    "headerName": "Name",
    "headerValue": "Value",
    "slackUrl": "Slack webhook URL",
    "slackText": "Message"
  },
  "wait": {
    "for": "Wait for",
    "max": "Up to 30 days",
    "amount": "Amount",
    "unit": "Unit"
  },
  "modal": {
    "title": "New rule",
    "subtitle": "Trigger workflows automatically when things happen.",
    "name": "Rule name",
    "namePlaceholder": "e.g. Welcome new signups",
    "when": "When (trigger)",
    "then": "Then (action)",
    "enable": "Enable immediately",
    "enableBody": "Start running as soon as the rule is created",
    "cancel": "Cancel",
    "create": "Create rule",
    "doneTitle": "Rule created",
    "doneBody": "Your rule is live and will run the next time it's triggered.",
    "savedTitle": "Rule saved",
    "savedBody": "Finish its steps, then switch it on.",
    "done": "Done",
    "trigger": {
      "recordCreated": "A record is created",
      "recordUpdated": "A record is updated",
      "recordDeleted": "A record is deleted",
      "schedule": "On a schedule",
      "figure": "A figure crosses a line"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "Search tables…",
    "tableEmpty": "No matching table",
    "figure": {
      "board": "Board",
      "pickBoard": "Pick a board",
      "card": "Figure",
      "pick": "Pick a figure",
      "none": "This board has no single numbers",
      "direction": "Direction",
      "above": "above",
      "below": "below",
      "change": "changes by %",
      "line": "Line"
    }
  },
  "logs": {
    "title": "Workflow logs",
    "subtitle": "Execution history for your automations.",
    "refresh": "Refresh",
    "kpi": {
      "runsToday": "Runs today",
      "success": "Success rate",
      "failed": "Failed",
      "avgDuration": "Avg. duration"
    },
    "filter": {
      "all": "All",
      "success": "Success",
      "failed": "Failed",
      "running": "Running"
    },
    "status": {
      "success": "Success",
      "failed": "Failed",
      "running": "Running",
      "pending": "Starts {when}",
      "waiting": "Waiting · resumes {when}",
      "skipped": "Skipped",
      "cancelled": "Cancelled"
    },
    "trigger": "Trigger",
    "duration": "Duration",
    "started": "Started",
    "trace": "Execution trace",
    "loadOlder": "Load older",
    "empty": {
      "title": "No runs yet",
      "filtered": "No {status} runs in the last 7 days"
    },
    "select": "Select a run to see its trace",
    "justNow": "just now"
  },
  "trace": {
    "trigger": "record = {label} · {summary}",
    "scheduleTick": "tick · {stamp}",
    "evaluated": "evaluated → {result}",
    "stopped": "evaluated → false · stopped",
    "branch": "took “{label}”",
    "wait": "resumes {stamp}",
    "wouldWait": "Would wait {duration}",
    "email": {
      "ok": "{smtp} · delivered to {to}",
      "fail": "ERROR · {reason}",
      "would": "Would send “{subject}” to {to}",
      "noSmtp": "SMTP is not configured — Settings → Email",
      "noRecipient": "No recipient: {column} is empty",
      "unfilled": "nothing filled {names}"
    },
    "notif": {
      "ok": "notified {count, plural, one {# person} other {# people}}"
    },
    "create": {
      "ok": "created {label}"
    },
    "update": {
      "ok": "set {pairs}"
    },
    "write": {
      "would": "Would set {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms}ms",
      "fail": "{method} {path} → {status}",
      "would": "Would {method} {url}"
    },
    "stop": "Stopped here",
    "undone": "Undone before it ran",
    "gone": "Record no longer exists",
    "ruleOff": "Rule was switched off while waiting",
    "skipped": "—",
    "document": {
      "ok": "document drawn · {number}",
      "skipped": "no document drawn · {reason}",
      "would": "Would draw {kind} · {name}",
      "off": "mapping is switched off · {name}"
    },
    "text": {
      "queued": "Text queued for {to}",
      "held": "Text held for {to} until {at}: outside the sending hours",
      "would": "Would send a text to {to}",
      "wouldHold": "Would hold a text for {to} until {at}: outside the sending hours",
      "notSent": "No text sent: {reason}",
      "reason": {
        "number": "the number cannot be read",
        "cannotReceive": "this number cannot receive texts",
        "country": "texts do not go to this country",
        "kind": "this kind of text cannot go from here",
        "stopped": "this person asked for no more texts",
        "noConsent": "this person has not agreed to texts",
        "template": "the template or a value in it cannot be sent",
        "unfilled": "a placeholder has no value",
        "optOut": "no way to opt out can be given for this sender",
        "notConnected": "no text provider is connected",
        "off": "texts are switched off on this server",
        "limit": "today’s text limit is used",
        "hours": "the sending hours would hold it too long",
        "sample": "this is a sample row",
        "open": "an earlier send of this step is still open"
      }
    }
  },
  "dur": {
    "ms": "{ms}ms",
    "s": "{s}s",
    "none": "—"
  },
  "saved": {
    "h": "{h}h",
    "m": "{m}m"
  },
  "shipped": {
    "addOns": "From your add-ons",
    "apps": "From your apps",
    "partOff": "This part is switched off, so its rules do not run.",
    "edited": "Changed by you",
    "copy": "Edit a copy",
    "readOnly": "This rule came with {name}. Switch it on or off here; to change what it does, edit a copy."
  },
  "heldBack": {
    "note": "An update switched this rule off. It never worked before, because it looks for a text with an underscore, a percent sign or a backslash. When it was switched off, {count, plural, one {# record} other {# records}} matched. Switch it on if it should start for what matches."
  },
  "addOn": {
    "gone": "The add-on {name} is no longer installed.",
    "goneNote": "The step keeps its settings. If the add-on comes back, the step works again; until then the rule cannot be switched on.",
    "noRight": "Your role may not add rows for {name}, so a rule of yours cannot use this step.",
    "optional": "{label} (optional)",
    "choose": "Choose…",
    "fillWith": "Fill {label} with",
    "fromColumn": "A column of the record",
    "typedAddress": "A typed address",
    "typedNumber": "A typed number",
    "noRows": "The add-on’s table is not there to choose from.",
    "findRow": "Find one…",
    "noRow": "Nothing matches.",
    "personRecord": "This record ({record})",
    "personLink": "{record} → {link}",
    "noPerson": "Nobody is reached from this record: its table holds no people, and none of its links leads to a table of people."
  },
  "assistant": {
    "changed": "{name} changed this rule.",
    "undo": "Undo {name}’s change",
    "addedBy": "Added by {name}"
  },
  "digest": {
    "help": "One email for each person, listing only the rows that are theirs and that they may read. It is sent at the time each person chose for summaries, or when the rule runs.",
    "sectionKey": "Section name (the template’s rows block names it)",
    "chooseTable": "Choose a table…",
    "owner": "Rows where this person is",
    "readable": "Every row the person reaches, whoever’s it is. Kept as it is.",
    "conditions": "{count, plural, one {And # more condition, kept as it is.} other {And # more conditions, kept as they are.}}",
    "withinYear": "Only the rows of this year by {column}, on the business’s calendar. Kept as it is.",
    "withinDays": "{count, plural, one {Only the rows of today by {column}, on the business’s calendar. Kept as it is.} other {Only the rows of the last # days by {column}, on the business’s calendar. Kept as it is.}}",
    "limit": "At most this many rows",
    "removeSection": "Remove this section",
    "addSection": "Add a section",
    "sendEmpty": "Send when there is nothing to list",
    "sendEmptyBody": "Off: a person with no row in any section gets no email",
    "readAt": "Figures read on {when}."
  },
  "appFilter": {
    "note": "Only the rules of {app} are shown.",
    "clear": "Show all rules"
  },
  "listed": {
    "summary": "the people listed in {table}",
    "option": "The people listed on this record",
    "pick": "Listed in",
    "choose": "Choose a table…",
    "help": "Of the people listed, only those who can sign in and open this record are told. A record that lists nobody tells nobody, and the run says so."
  },
  "mailClass": {
    "label": "Kind of mail",
    "marketing": "Marketing mail",
    "service": "Service mail",
    "help": "Service mail (a quote, a receipt, a booking) still reaches people on the do-not-email list. Marketing mail never does.",
    "why": "Why you're writing",
    "newsletter": "Newsletter",
    "surveys": "Surveys",
    "subMarketing": "Marketing mail · {purpose}",
    "subService": "Service mail",
    "recheck": "Checks consent and the do-not-email list again when it sends.",
    "older": "Saved before mail had kinds: it goes as service mail until you choose."
  },
  "companyFill": {
    "label": "Fill in the company",
    "desc": "Empty details, from free registers",
    "title": "Fill in the company · {addOn}",
    "by": "Look up by",
    "byValue": "Company number, else name and town",
    "registers": "Registers",
    "registersOnly": "Rules use the free registers only. Websites, paid sources and people searches are read only when someone presses Fill in.",
    "emptyOnly": "Fills only empty fields. Nothing a person typed is changed.",
    "budget": "Up to 50 look-ups a day for rules, on each register.",
    "pick": "Registers · pick one",
    "summary": "Empty details from {registers}"
  },
  "text": {
    "characters": "characters",
    "checked": "Consent, the do-not-text list, the sending hours and today’s limit are checked when it sends. A text that may not go is skipped, and the run goes on.",
    "estimate": "estimate, for a sample record",
    "fillWith": "A text, or a column of the record",
    "noMoment": "No moment: send whenever the hours allow",
    "noProvider": "Connect a provider in Texts first.",
    "noTemplates": "No app has installed a text template yet.",
    "notAfter": "Never send after",
    "openTexts": "Open Texts",
    "segments": "segments",
    "standard": "Standard",
    "template": "Text template",
    "to": "Phone number column",
    "unicode": "Unicode"
  }
} as const;
