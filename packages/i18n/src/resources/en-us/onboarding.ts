// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/onboarding.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "account": {
    "body": "The first administrator. This happens once, and you stay signed in afterwards.",
    "confirm": "Confirm password",
    "email": "Email",
    "hidePassword": "Hide password",
    "label": "Your account",
    "name": "Your name",
    "password": "Password",
    "passwordHelper": "At least {min} characters.",
    "showPassword": "Show password",
    "strength": "Password strength",
    "strengthLevels": {
      "fair": "Fair",
      "good": "Good",
      "strong": "Strong",
      "weak": "Weak"
    },
    "sub": "Sign in details",
    "submit": "Create account",
    "title": "Create your account"
  },
  "back": "Back",
  "connect": {
    "body": "Point Adminium at a data source. We read the schema and never write to it unless you ask.",
    "bridge": {
      "body": "It was handed over from adminium.dev. Create your account and we will open it in the connect wizard, where you can read it before anything uses it.",
      "title": "A connection string is waiting for this instance"
    },
    "dsn": {
      "checking": "Checking that database…",
      "helper": "Nothing leaves this browser until your account exists — then we test it.",
      "incomplete": "Add the host and database, e.g. postgres://user@host:5432/db",
      "invalidScheme": "Unrecognized scheme — expected postgres://, mysql://, mariadb:// or sqlite:",
      "label": "Connection string"
    },
    "engine": {
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "engineLabel": "Database engine",
    "existing": {
      "adopt": "Use it and sign in",
      "adopting": "Pointing this instance at it…",
      "body": "It holds {count, plural, one {# Adminium table} other {# Adminium tables}} with data in them. Two things you can do:",
      "failed": "Could not point this instance at that database.",
      "otherSecret": "It was set up with a different ADMINIUM_SECRET: signing in there would work, but its saved connection strings cannot be decrypted by this instance.",
      "park": "Keep them and start fresh",
      "parked": {
        "body": "They are renamed out of the way — every row survives — and Adminium starts with fresh ones beside them. Nothing happens until you choose to put Adminium’s own data in this database.",
        "title": "The tables that are there will be kept"
      },
      "restarting": "Restarting onto it…",
      "timeout": "Adminium is pointed at that database but has not come back yet — reload this page in a moment.",
      "title": "That database already runs an Adminium"
    },
    "label": "Connect data",
    "sub": "Link a database",
    "title": "Connect your database"
  },
  "continue": "Continue",
  "done": {
    "connected": {
      "reading": "Connected — Adminium is reading your schema now.",
      "tables": "Connected · {count, plural, one {# table} other {# tables}} found."
    },
    "database": {
      "connected": "“{name}” connected.",
      "failed": "“{name}” could not be reached. Fix its address and restart Adminium.",
      "pages": "{count, plural, one {# page} other {# pages}} generated from “{name}”.",
      "tables": "“{name}” connected · {count, plural, one {# table} other {# tables}}."
    },
    "invited": "{count, plural, one {# invitation} other {# invitations}} created.",
    "label": "All set",
    "next": {
      "blank": "Your server is ready. Add a page whenever you are — nothing was generated, exactly as you asked.",
      "connected": "Your server is ready. The pages made from your database are on the dashboard.",
      "connectedNoPages": "Your server is ready. Your database is connected; add pages from Admin whenever you are.",
      "generate": "Your server is ready. Next we will pick the tables to include and generate your pages.",
      "ready": "Your server is ready."
    },
    "startPrompt": {
      "failed": "Your first build could not start: {detail}",
      "retry": "Try again",
      "skip": "Continue without it",
      "waiting": "The AI included with this server is busy for now. Your build starts by itself at {time}."
    },
    "storage": {
      "local": "Adminium keeps its own data in a file on this machine.",
      "sameDb": "Adminium keeps its own data in the database you connected.",
      "separate": "Adminium keeps its own data in the database you gave it."
    },
    "sub": "Start building",
    "title": "You’re all set! 🎉"
  },
  "error": {
    "alreadyCompleted": "This instance has already been set up. Sign in with the existing admin account.",
    "connectionFailed": "Your account was created and you are signed in — but that database could not be reached: {detail}",
    "connectionUnknown": "the database did not answer",
    "failed": "Setup failed. Check your connection and try again.",
    "rejected": "The server rejected those details. Check the email and password and try again.",
    "setupToken": "The server no longer accepts the setup token you entered. Reload this page and enter the one in its latest log."
  },
  "finish": "Go to dashboard",
  "kicker": "Step {n} of {total}",
  "meta": {
    "body": "Your login, the pages you generate and your saved settings. That is separate from the database you just connected, which Adminium only reads.",
    "bodyConnected": "Your login, the pages you generate and your saved settings. That is separate from the database already connected, which Adminium only reads.",
    "label": "Adminium’s data",
    "local": {
      "body": "Nothing to set up. Right for trying Adminium out, or for a single instance.",
      "title": "In a file on this machine"
    },
    "moving": {
      "copying": "Copying Adminium’s data across…",
      "failed": "Could not move Adminium’s data — retry.",
      "restarting": "Restarting onto the new database…",
      "timeout": "Adminium moved its data but has not come back yet. It is safe in the new database — reload this page in a moment."
    },
    "pinned": {
      "body": "This instance was started with its meta store configured, so there is nothing to move.",
      "title": "Adminium’s data already has a home"
    },
    "sameDb": {
      "alreadyAdminium": "That database already holds an Adminium instance. Go back a step to keep its tables and start beside them, or sign in to it instead.",
      "alreadyConnected": "That database was connected before this wizard opened, so this step cannot move Adminium’s data into it. Keep it in a file, or give Adminium a database of its own.",
      "body": "Adminium adds its own `adminium_` tables beside yours. One database to back up.",
      "disabledFile": "A SQLite file is not a server Adminium can add its own tables to.",
      "disabledNoDdl": "That role cannot run CREATE TABLE, which Adminium’s own migrations need.",
      "disabledReadOnly": "That role is read-only — Adminium never writes to your database. Keep its data in a file, or give it one of its own.",
      "noSource": "You have not connected a database yet — connect one first, or keep Adminium’s data in a file.",
      "parked": "The Adminium tables already in there are renamed out of the way first — every row survives — and Adminium starts with fresh ones beside them.",
      "title": "In the database you just connected"
    },
    "separate": {
      "body": "A PostgreSQL or MySQL database you provide. Right for production, or for several instances.",
      "failed": "That database did not answer.",
      "incomplete": "Add the host and database, e.g. postgres://user@host:5432/adminium",
      "insufficient": "That role cannot run CREATE TABLE — Adminium’s own migrations need it.",
      "invalidScheme": "Unrecognized scheme — expected postgres://, mysql:// or mariadb://",
      "label": "Connection string for Adminium",
      "ok": "Reachable, and it can create tables.",
      "test": "Test this database",
      "title": "In a database of its own"
    },
    "sub": "Where it lives",
    "title": "Where Adminium keeps its own data"
  },
  "progressComplete": "{percent}% complete",
  "progressLabel": "Setup progress",
  "skip": "Skip",
  "start": {
    "body": "This only shapes the pages we generate for you. You can change any of it later, or start from nothing.",
    "label": "Starting point",
    "options": {
      "analytics": {
        "body": "Charts and tables to read. Nothing writes back.",
        "title": "Read-only analytics"
      },
      "blank": {
        "body": "Generate nothing. Connect a database and build the pages you want, one at a time.",
        "title": "Blank canvas"
      },
      "crud": {
        "body": "Tables and forms, without the dashboards.",
        "title": "CRUD tables"
      },
      "fullAdmin": {
        "body": "A page per table, with create, edit and delete.",
        "title": "Full admin panel"
      },
      "support": {
        "body": "Queues and customer detail pages first, with deletes off.",
        "title": "Support console"
      }
    },
    "sub": "Pick a shape",
    "title": "What will you build first?"
  },
  "team": {
    "body": "Invite the people you work with. You can always add more later.",
    "copied": "Copied",
    "copyLink": "Copy link",
    "duplicate": "That person has already been invited.",
    "emailLabel": "Teammate’s email",
    "emailed": "Invitation emailed",
    "failed": "That invitation could not be created.",
    "invalidEmail": "Enter a valid email address.",
    "invite": "Invite",
    "label": "Your team",
    "note": "Invitations without email show a link you send yourself. It is shown once — Adminium keeps only a hash of it.",
    "placeholder": "teammate@company.com",
    "sub": "Add people",
    "title": "Bring your team"
  },
  "token": {
    "body": "Adminium printed a one-time setup token in its log when it started. It proves you run this server before you create its first account.",
    "empty": "Paste the setup token first.",
    "failed": "Could not check the token. Check your connection and try again.",
    "helper": "Look for the line that starts with “Setup token:” in the server or container log.",
    "label": "Setup token",
    "rateLimited": "Too many tries. Wait a minute, then try again.",
    "submit": "Continue",
    "title": "Enter your setup token",
    "wrong": "That is not this server’s setup token. Copy it again from the log."
  },
  "language": "Language"
} as const;
