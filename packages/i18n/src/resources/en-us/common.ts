// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/en-US/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "Dismiss",
    "notifications": "Notifications",
    "retry": "Retry",
    "undo": "Undo",
    "close": "Close",
    "cancel": "Cancel",
    "back": "Back",
    "loading": "Loading",
    "clearSearch": "Clear search",
    "clear": "Clear",
    "save": "Save",
    "supabasePoolerUser": "On Supabase’s pooler the user is the role, a dot, and your project ref — for example adminium_rw.abcdefghijklmnop — and the password is that role’s."
  },
  "auth": {
    "headline": "Turn any database into a dashboard.",
    "description": "Connect PostgreSQL and Adminium generates a themeable, permission-aware admin app — no code required.",
    "trust": "AGPL core · Self-hosted · Your data stays yours",
    "signIn": {
      "title": "Welcome back",
      "subtitle": "Sign in to your Adminium server.",
      "passwordSetTitle": "Password saved",
      "passwordSetSubtitle": "Sign in with your email and the password you just chose.",
      "email": "Email",
      "emailInvalid": "Enter a valid email address.",
      "password": "Password",
      "passwordRequired": "Enter your password.",
      "showPassword": "Show password",
      "hidePassword": "Hide password",
      "remember": "Keep me signed in",
      "forgot": "Forgot?",
      "submit": "Sign in",
      "invalid": "Invalid email or password.",
      "rateLimited": "Too many attempts — try again in a minute.",
      "failed": "Sign-in failed. Check your connection and try again.",
      "identifier": "Email or sign-in name",
      "identifierInvalid": "Enter your email or sign-in name.",
      "invalidIdentifier": "That sign-in name or email and password don’t match.",
      "passwordSetSubtitleName": "Sign in with your email or sign-in name and the password you just chose.",
      "haveCode": "Have a code?",
      "idle": "You were signed out after a while without use. Nothing was left on screen."
    },
    "forgot": {
      "title": "Reset your password",
      "email": "Email",
      "emailInvalid": "Enter a valid email address.",
      "submit": "Send reset link",
      "sentTitle": "Check your email",
      "resend": "Send it again",
      "back": "Back to sign in",
      "done": "Back to sign in",
      "rateLimited": "Too many requests — try again later.",
      "failed": "Something went wrong. Try again.",
      "smtpUnconfigured": "This Adminium has no email server configured, so it cannot send a reset link. Ask an administrator to reset your password for you.",
      "subtitle": "Enter your email and we'll send you a reset link.",
      "sentBody": "We sent a reset link to {email}. It expires in 15 minutes.",
      "resendHint": "Didn't get it?",
      "subtitleName": "Enter your email or sign-in name.",
      "nameSentTitle": "What happens next",
      "nameSentBody": "If that account has an email address, a reset link is on its way. If you sign in with a name and have no email, ask your workplace for a new sign-in link."
    },
    "reset": {
      "title": "Choose a password",
      "subtitle": "Must be at least {min} characters.",
      "password": "Password",
      "confirm": "Confirm password",
      "showPassword": "Show password",
      "hidePassword": "Hide password",
      "strength": "Password strength",
      "weak": "Weak",
      "fair": "Fair",
      "good": "Good",
      "strong": "Strong",
      "tooShort": "Use at least {min} characters.",
      "submit": "Save password",
      "failed": "That did not save. Try again.",
      "mismatch": "Passwords don't match."
    },
    "otp": {
      "title": "Two-factor authentication",
      "subtitle": "Enter the 6-digit code from your authenticator app.",
      "code": "One-time code",
      "recoveryCode": "Recovery code",
      "useRecovery": "Lost your device? Use a recovery code",
      "useAuthenticator": "Use your authenticator app instead",
      "submit": "Verify",
      "invalid": "That code didn’t work. Try again.",
      "failed": "Verification failed. Check your connection and try again."
    },
    "staff": {
      "subtitle": "{app} · Staff sign-in",
      "shared": "Shared tablet? Everyone signs in with their own account.",
      "remember": "Keep me signed in on this tablet",
      "invalid": "We couldn’t sign you in. Check your email and password, then try again.",
      "rateLimited": "Too many tries. Try again in a minute.",
      "offline": "Can’t reach {app}. Check the network.",
      "opening": "Opening {app}…",
      "openingApp": "Opening the app…",
      "signedInAs": "Signed in as {name}",
      "codeInvalid": "That code didn’t work. Try the newest one in your app."
    }
  },
  "nav": {
    "home": "Home",
    "primary": "Primary",
    "account": "Account",
    "signOut": "Sign out",
    "empty": "Pages appear here once a database is connected.",
    "connection": {
      "shared": "Shared",
      "unnamed": "Connection"
    },
    "imports": "Import data",
    "exports": "Data exports",
    "emailTemplates": "Email templates",
    "invoices": "Invoices",
    "reportBuilder": "Report builder",
    "automations": "Automations",
    "workflowLogs": "Workflow logs",
    "notificationSettings": "Notification settings",
    "scheduledReports": "Scheduled reports",
    "group": {
      "workspace": "Pages",
      "library": "Library",
      "planning": "Planning",
      "people": "People",
      "account": "Account"
    },
    "back": "Back",
    "team": "People",
    "roles": "Roles & permissions",
    "audit": "Audit log",
    "security": "Password & sessions",
    "files": "Files",
    "addOnSettings": "{name} settings",
    "emptyWithheld": "No pages have been shared with your role yet. Ask an administrator for access.",
    "emptyConnected": "Pages appear here once they are made from the connected database.",
    "app": {
      "openStaff": "Open the staff screens",
      "openStaffInstance": "Open the staff screens · {instance}"
    },
    "drawerTitle": "Navigation",
    "emptyPartsOff": "Nothing is switched on for you right now. Ask an administrator.",
    "teams": "Teams",
    "otherDatabases": "Other databases",
    "recordKeeping": "Record keeping",
    "texts": "Texts",
    "legalTexts": "Legal texts",
    "analytics": "Analytics"
  },
  "apps": {
    "frame": {
      "noFrames": "This app needs a browser that supports frames."
    }
  },
  "topbar": {
    "search": "Search…",
    "notifications": "Notifications",
    "notificationsUnread": "Notifications, {count} unread",
    "notificationsLoading": "Loading notifications",
    "notificationsError": "Couldn’t load notifications.",
    "notificationsEmpty": "You’re all caught up.",
    "theme": "Toggle light / dark",
    "userMenu": "Account menu",
    "profile": "Profile",
    "preferences": "Preferences",
    "studio": "Studio",
    "dataConnections": "Data connections",
    "workspaceSettings": "Server settings",
    "help": "Help centre",
    "changelog": "What’s new",
    "signOut": "Sign out",
    "toggleSidebar": "Toggle sidebar",
    "payments": "Payments",
    "putOnline": "Put this online…",
    "shipping": "Shipping"
  },
  "shortcuts": {
    "title": "Keyboard shortcuts",
    "subtitle": "Work faster across Adminium",
    "close": "Close",
    "dismiss": "Close or dismiss",
    "palette": "Open command palette",
    "panel": "Show shortcuts panel",
    "search": "Focus search",
    "sidebar": "Toggle sidebar",
    "studio": "Go to Studio",
    "theme": "Toggle light / dark",
    "then": "then",
    "footerPre": "Press",
    "footerPost": "anytime to open this panel."
  },
  "states": {
    "checked": "checked 8s ago",
    "diagnostics": "Diagnostics",
    "reference": {
      "label": "Reference",
      "copy": "Copy reference",
      "copied": "Copied",
      "hint": "Quote this when reporting the problem — your server log records the same id."
    },
    "notFound": {
      "title": "Page not found",
      "body": "We couldn't find that page. It may have been moved or the link is broken.",
      "primary": "Back to dashboard",
      "secondary": "Contact support"
    },
    "forbidden": {
      "title": "You don’t have access",
      "body": "This page is restricted. Ask an administrator to grant you access.",
      "primary": "Request access",
      "secondary": "Go back"
    },
    "error": {
      "title": "Something went wrong",
      "body": "Adminium hit an unexpected error handling this request. The details are in the server log.",
      "primary": "Try again"
    },
    "dbUnreachable": {
      "title": "Database unreachable",
      "body": "We couldn't connect to prod-db. Your dashboards will resume once the connection is restored.",
      "primary": "Retry connection",
      "secondary": "Edit connection",
      "diag": {
        "status": "connection timed out (10s)",
        "hint": "allowlist 52.9.14.2, then retry"
      }
    },
    "maintenance": {
      "title": "Scheduled maintenance",
      "body": "Adminium is undergoing maintenance and will be back shortly. Thanks for your patience.",
      "primary": "View status"
    },
    "rateLimited": {
      "title": "Rate limit reached",
      "body": "Too many requests in a short time. Wait a few minutes and try again.",
      "primary": "Try again",
      "secondary": "Go back"
    },
    "offline": {
      "title": "You're offline",
      "body": "Check your internet connection. Adminium will reconnect automatically when you’re back.",
      "primary": "Retry now",
      "banner": "You're offline — trying to reconnect…"
    },
    "expiredLink": {
      "title": "This link has expired",
      "body": "Magic sign-in links expire after 10 minutes. Request a fresh one to continue.",
      "primary": "Send a new link",
      "secondary": "Back to sign in"
    },
    "expiredSession": {
      "title": "Your session expired",
      "body": "For your security you were signed out after a period of inactivity. Sign in to pick up where you left off.",
      "primary": "Sign in again"
    },
    "emptyNoSources": {
      "title": "No data sources yet",
      "body": "Connect a database and Adminium will generate your first admin dashboard.",
      "primary": "Connect a database",
      "secondary": "Import sample data"
    },
    "emptyNoPages": {
      "title": "No pages yet",
      "body": "A database is connected, but no pages have been made from it yet. Make them in Studio, or install an app."
    },
    "emptyWithheld": {
      "title": "No pages shared with you yet",
      "body": "No pages have been shared with your role yet. Ask an administrator for access."
    },
    "readOnly": {
      "title": "Read-only mode",
      "body": "You have Viewer access to this server. You can explore dashboards, but editing and destructive actions are disabled.",
      "primary": "Request edit access",
      "secondary": "Got it"
    },
    "suspended": {
      "title": "This server is suspended",
      "body": "This server has been suspended by an administrator. Your data is preserved — contact the server’s owner to restore access.",
      "primary": "Contact owner",
      "secondary": "Go back"
    },
    "connectionPaused": {
      "title": "This connection is paused",
      "body": "An admin paused the database behind this page, so it is not loading data right now. Nothing has been deleted — it comes back as soon as the connection is resumed in Studio → Data connections.",
      "secondary": "Go back"
    },
    "appDisabled": {
      "title": "This app is switched off",
      "body": "An admin switched this app off. Nothing was deleted — switch it on in Studio → Apps.",
      "secondary": "Go back"
    },
    "screensOff": {
      "title": "These screens are switched off",
      "body": "An admin switched off this app’s staff screens. Nothing was deleted — switch them on in Studio → Apps.",
      "secondary": "Go back"
    },
    "appExternal": {
      "title": "This app opens on its own",
      "body": "It opens at its own address, not inside the dashboard.",
      "primary": "Open it"
    },
    "partOff": {
      "title": "This part of the app is switched off",
      "body": "An admin switched this part of the app off. Nothing was deleted — switch it on in Studio → Apps, under Parts.",
      "secondary": "Go back"
    },
    "partsOff": {
      "title": "Nothing is switched on for you",
      "body": "Every role you hold belongs to a part of an app that is switched off right now. Nothing was deleted. Ask an administrator to switch that part on, or to give you another role."
    }
  },
  "notFound": {
    "title": "This page went missing",
    "body": "The page you're looking for doesn't exist or was moved. Check the URL, or head back to your dashboard.",
    "errorLine": "Error 404",
    "searchPlaceholder": "Search for a page…",
    "matches": "Matching pages",
    "popular": "Popular destinations",
    "goBack": "Go back",
    "backToDashboard": "Back to dashboard",
    "noMatches": "No pages match \"{query}\""
  },
  "page": {
    "emptyLayout": {
      "title": "This page has nothing to show yet",
      "board": "Bind it to a table with a status column, and its rows become cards grouped into columns.",
      "calendar": "Bind it to a table with a date column, and its rows become events on the month grid.",
      "scheduler": "Bind it to a table with a date column and a person to schedule, and its rows become shifts on a timeline.",
      "action": "Open page settings",
      "askAdmin": "Ask an administrator to finish setting it up."
    },
    "invalid": {
      "title": "This page’s configuration is invalid",
      "body": "The stored page document failed validation and cannot be rendered."
    },
    "renderError": {
      "title": "This page failed to render"
    },
    "tooNew": {
      "title": "This page needs a newer Adminium",
      "body": "This page was saved with config version {version}, but this build understands up to version {latest}. Upgrade Adminium to open it."
    },
    "unknownTemplate": {
      "title": "Unknown page template",
      "body": "This page uses a template this build doesn’t recognize. It may come from a newer Adminium or an extension that isn’t installed."
    },
    "linkFilters": {
      "pending": "Applying the link’s filters",
      "failedTitle": "This link’s filters could not be applied",
      "failedBody": "The list is not shown, so it is not mistaken for the filtered one.",
      "showAll": "Show the whole list",
      "group": "Filters from the link"
    },
    "settingsLoading": "Loading the settings"
  },
  "mutation": {
    "created": "Record created",
    "updated": "Record updated",
    "deleted": "Record deleted"
  },
  "undo": {
    "done": "Change undone",
    "failed": "Could not undo this change"
  },
  "theme": {
    "toLight": "Light mode",
    "toDark": "Dark mode"
  },
  "invoices": {
    "copySuffix": "{name} (copy)",
    "untitled": {
      "invoice": "Untitled invoice",
      "template": "Untitled template"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name} (copy)",
    "untitled": {
      "report": "Untitled report",
      "template": "Untitled template"
    }
  },
  "shell": {
    "assistant": {
      "open": "Ask {name}",
      "working": "{name} is working",
      "unread": "1 unread answer",
      "proposal": "A change is waiting for you"
    }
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
  }
} as const;
