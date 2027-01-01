# @adminium/adapter-postgres

## 0.4.34

### Patch Changes

- @adminium/engine@0.4.34

## 0.4.33

### Patch Changes

- @adminium/engine@0.4.33

## 0.4.32

### Patch Changes

- @adminium/engine@0.4.32

## 0.4.31

### Patch Changes

- ef3f83d: MySQL: a choice with a letter beyond English ("A café", "Größe") can be saved. MySQL spells such a letter wrongly in its list of checks, so Adminium took a garbled word for the allowed one and refused the right one, in the dashboard, in forms and with an app's sample data. A choice with a bracket ("Small (30 cm)"), and each one after it in the list, can be saved too, as can one with an apostrophe on MySQL. A server that is updated reads its tables once more at its first start, so nothing has to be done; no table is changed.
- @adminium/engine@0.4.31

## 0.4.30

### Patch Changes

- @adminium/engine@0.4.30

## 0.4.29

### Patch Changes

- @adminium/engine@0.4.29

## 0.4.28

### Patch Changes

- @adminium/engine@0.4.28

## 0.4.27

### Patch Changes

- @adminium/engine@0.4.27

## 0.4.26

### Patch Changes

- @adminium/engine@0.4.26

## 0.4.25

### Patch Changes

- Updated dependencies [56bc53f]
  - @adminium/engine@0.4.25

## 0.4.24

### Patch Changes

- @adminium/engine@0.4.24

## 0.4.23

### Patch Changes

- @adminium/engine@0.4.23

## 0.4.22

### Patch Changes

- @adminium/engine@0.4.22

## 0.4.21

### Patch Changes

- @adminium/engine@0.4.21

## 0.4.20

### Patch Changes

- @adminium/engine@0.4.20

## 0.4.19

### Patch Changes

- @adminium/engine@0.4.19

## 0.4.18

### Patch Changes

- @adminium/engine@0.4.18

## 0.4.17

### Patch Changes

- ca4315c: Saving many rows at once is much faster, on all three databases. In our tests with a club's fee run, a save with 1,000 rows below it takes about 4 seconds on PostgreSQL where it took two minutes, a change of 1,000 bills at once about 10 seconds where it took almost three minutes, and a file of 5,000 payments about 13 seconds where it took almost one. What is saved is the same: the same totals, numbers, mails, log and refusals. Adminium now reads its own settings and the schema once per save, adds up the totals of many rows together, and keeps the schema in memory until something changes it, here or on another server that uses the same database.
  
  Each link a total goes over now has an index. Adminium makes it with the table at an install, and in the background for tables that are there already, without holding up a save. The server's log and `adminium app check` name a link that has none.
- Updated dependencies [824be7c]
  - @adminium/engine@0.4.17

## 0.4.16

### Patch Changes

- @adminium/engine@0.4.16

## 0.4.15

### Patch Changes

- @adminium/engine@0.4.15

## 0.4.14

### Patch Changes

- 4ea9558: A save on PostgreSQL that waits for somebody else's now waits ten seconds at most, and is then told to try again: `409` `WRITE_CONFLICT` with `retry: true`, and `PUBLIC_SLOT_BUSY` to a customer. Before, it ended in an internal error after fifteen; a save that got its turn between the tenth and the fifteenth second went through, and is refused now. Nothing is saved, and the same save goes through once the other is done.
  
  - A save the database cuts off for its time, on PostgreSQL, MySQL or MariaDB, answers `WRITE_CONFLICT` with `reason: "OUT_OF_TIME"` and no `retry`: it would run as long again.
  - A read of a table that is being changed answers `503` `READ_BUSY`, "This is being changed at this moment. Look again shortly.", instead of an internal error. A slow list or report keeps its own answer.
  - An undo that was given up this way can be tried again while its minute lasts.
  - A wait you set yourself stays: in the connection's address (`options=-c lock_timeout=…`), on the role, on the database or in the server's configuration.
  - A pooled address (Neon's pooler, Supabase's port 6543, pgbouncer) refuses such settings, so there a save waits as before.
- @adminium/engine@0.4.14

## 0.4.13

### Patch Changes

- @adminium/engine@0.4.13

## 0.4.12

### Patch Changes

- @adminium/engine@0.4.12

## 0.4.11

### Patch Changes

- @adminium/engine@0.4.11

## 0.4.10

### Patch Changes

- @adminium/engine@0.4.10

## 0.4.9

### Patch Changes

- @adminium/engine@0.4.9

## 0.4.8

### Patch Changes

- @adminium/engine@0.4.8

## 0.4.7

### Patch Changes

- @adminium/engine@0.4.7

## 0.4.6

### Patch Changes

- @adminium/engine@0.4.6

## 0.4.5

### Patch Changes

- Updated dependencies [8e42ddb]
  - @adminium/engine@0.4.5

## 0.4.4

### Patch Changes

- @adminium/engine@0.4.4

## 0.4.3

### Patch Changes

- @adminium/engine@0.4.3

## 0.4.2

### Patch Changes

- @adminium/engine@0.4.2

## 0.4.1

### Patch Changes

- @adminium/engine@0.4.1

## 0.4.0

### Patch Changes

- @adminium/engine@0.4.0

## 0.4.0-rc.20

### Patch Changes

- @adminium/engine@0.4.0-rc.20

## 0.4.0-rc.19

### Patch Changes

- @adminium/engine@0.4.0-rc.19

## 0.4.0-rc.18

### Patch Changes

- @adminium/engine@0.4.0-rc.18

## 0.4.0-rc.17

### Patch Changes

- @adminium/engine@0.4.0-rc.17

## 0.4.0-rc.16

### Patch Changes

- @adminium/engine@0.4.0-rc.16

## 0.4.0-rc.15

### Patch Changes

- @adminium/engine@0.4.0-rc.15

## 0.4.0-rc.14

### Patch Changes

- @adminium/engine@0.4.0-rc.14

## 0.4.0-rc.13

### Patch Changes

- @adminium/engine@0.4.0-rc.13

## 0.4.0-rc.12

### Patch Changes

- @adminium/engine@0.4.0-rc.12

## 0.4.0-rc.11

### Patch Changes

- @adminium/engine@0.4.0-rc.11

## 0.4.0-rc.10

### Patch Changes

- @adminium/engine@0.4.0-rc.10

## 0.4.0-rc.9

### Patch Changes

- @adminium/engine@0.4.0-rc.9

## 0.4.0-rc.8

### Patch Changes

- @adminium/engine@0.4.0-rc.8

## 0.4.0-rc.7

### Patch Changes

- @adminium/engine@0.4.0-rc.7

## 0.4.0-rc.6

### Patch Changes

- @adminium/engine@0.4.0-rc.6

## 0.4.0-rc.5

### Patch Changes

- @adminium/engine@0.4.0-rc.5

## 0.4.0-rc.4

### Patch Changes

- @adminium/engine@0.4.0-rc.4

## 0.4.0-rc.3

### Patch Changes

- @adminium/engine@0.4.0-rc.3

## 0.4.0-rc.2

### Patch Changes

- @adminium/engine@0.4.0-rc.2

## 0.4.0-rc.1

### Patch Changes

- @adminium/engine@0.4.0-rc.1

## 0.4.0-rc.0

### Patch Changes

- @adminium/engine@0.4.0-rc.0

## 0.3.99

### Patch Changes

- @adminium/engine@0.3.99

## 0.3.98

### Patch Changes

- @adminium/engine@0.3.98

## 0.3.97

### Patch Changes

- @adminium/engine@0.3.97

## 0.3.96

### Patch Changes

- @adminium/engine@0.3.96

## 0.3.95

### Patch Changes

- @adminium/engine@0.3.95

## 0.3.94

### Patch Changes

- @adminium/engine@0.3.94

## 0.3.93

### Patch Changes

- @adminium/engine@0.3.93

## 0.3.93-rc.1

### Patch Changes

- @adminium/engine@0.3.93-rc.1

## 0.3.93-rc.0

### Patch Changes

- @adminium/engine@0.3.93-rc.0

## 0.3.92

### Patch Changes

- @adminium/engine@0.3.92

## 0.3.91

### Patch Changes

- @adminium/engine@0.3.91

## 0.3.90

### Patch Changes

- @adminium/engine@0.3.90

## 0.3.89

### Patch Changes

- @adminium/engine@0.3.89

## 0.3.88

### Patch Changes

- @adminium/engine@0.3.88

## 0.3.87

### Patch Changes

- @adminium/engine@0.3.87

## 0.3.86

### Patch Changes

- @adminium/engine@0.3.86

## 0.3.86-rc.0

### Patch Changes

- @adminium/engine@0.3.86-rc.0

## 0.3.85

### Patch Changes

- @adminium/engine@0.3.85

## 0.3.84

### Patch Changes

- @adminium/engine@0.3.84

## 0.3.83

### Patch Changes

- Updated dependencies [6f611ad]
  - @adminium/engine@0.3.83

## 0.3.82

### Patch Changes

- @adminium/engine@0.3.82

## 0.3.81

### Patch Changes

- @adminium/engine@0.3.81

## 0.3.80

### Patch Changes

- Updated dependencies [c5354f8]
  - @adminium/engine@0.3.80

## 0.3.79

### Patch Changes

- @adminium/engine@0.3.79

## 0.3.78

### Patch Changes

- @adminium/engine@0.3.78

## 0.3.77

### Patch Changes

- @adminium/engine@0.3.77

## 0.3.76

### Patch Changes

- @adminium/engine@0.3.76

## 0.3.75

### Patch Changes

- @adminium/engine@0.3.75

## 0.3.74

### Patch Changes

- @adminium/engine@0.3.74

## 0.3.73

### Patch Changes

- @adminium/engine@0.3.73

## 0.3.72

### Patch Changes

- @adminium/engine@0.3.72

## 0.3.71

### Patch Changes

- @adminium/engine@0.3.71

## 0.3.70

### Patch Changes

- @adminium/engine@0.3.70

## 0.3.69

### Patch Changes

- @adminium/engine@0.3.69

## 0.3.68

### Patch Changes

- @adminium/engine@0.3.68

## 0.3.67

### Patch Changes

- @adminium/engine@0.3.67

## 0.3.66

### Patch Changes

- @adminium/engine@0.3.66

## 0.3.65

### Patch Changes

- @adminium/engine@0.3.65

## 0.3.64

### Patch Changes

- @adminium/engine@0.3.64

## 0.3.63

### Patch Changes

- @adminium/engine@0.3.63

## 0.3.62

### Patch Changes

- @adminium/engine@0.3.62

## 0.3.61

### Patch Changes

- @adminium/engine@0.3.61

## 0.3.60

### Patch Changes

- @adminium/engine@0.3.60

## 0.3.59

### Patch Changes

- @adminium/engine@0.3.59

## 0.3.58

### Patch Changes

- @adminium/engine@0.3.58

## 0.3.57

### Patch Changes

- 49fc3a6: A source database's connection pool now checks its host name again for each new connection, instead of keeping the addresses from when the pool opened. After a managed database fails over (Amazon RDS or Aurora moving its name to a new primary), new connections go to the new address within about five seconds, without restarting Adminium. A name that moves to an address the server refuses (a cloud metadata address, or the server itself where that is not allowed) is refused on the next connection. One lookup serves every connection opened within five seconds.
- Updated dependencies [49fc3a6]
  - @adminium/engine@0.3.57

## 0.3.56

### Patch Changes

- @adminium/engine@0.3.56

## 0.3.55

### Patch Changes

- @adminium/engine@0.3.55

## 0.3.54

### Patch Changes

- @adminium/engine@0.3.54

## 0.3.53

### Patch Changes

- Updated dependencies [86dd478]
  - @adminium/engine@0.3.53

## 0.3.52

### Patch Changes

- Updated dependencies [9b9cdd6]
  - @adminium/engine@0.3.52

## 0.3.51

### Patch Changes

- @adminium/engine@0.3.51

## 0.3.50

### Patch Changes

- @adminium/engine@0.3.50

## 0.3.49

### Patch Changes

- @adminium/engine@0.3.49

## 0.3.48

### Patch Changes

- @adminium/engine@0.3.48

## 0.3.47

### Patch Changes

- e04d12d: A Postgres connection whose DSN names its own session zone (`?options=-c TimeZone=UTC`) keeps it: Adminium puts its data sessions in the server process's zone only when the DSN names none.
- ffa8fd3: A Postgres database kept in another time zone than the Adminium server no longer stamps a time column's own default hours off: each data session keeps the server's clock, as the times Adminium writes do.
- @adminium/engine@0.3.47

## 0.3.46

### Patch Changes

- @adminium/engine@0.3.46

## 0.3.45

### Patch Changes

- @adminium/engine@0.3.45

## 0.3.44

### Patch Changes

- @adminium/engine@0.3.44

## 0.3.43

### Patch Changes

- @adminium/engine@0.3.43

## 0.3.42

### Patch Changes

- @adminium/engine@0.3.42

## 0.3.41

### Patch Changes

- @adminium/engine@0.3.41

## 0.3.40

### Patch Changes

- @adminium/engine@0.3.40

## 0.3.39

### Patch Changes

- 4f96422: Setting up is smoother. Pressing Continue right after pasting a connection string moves on once the string has been checked, instead of doing nothing until you press it a second time. If the check finds an Adminium already in that database, you stay on the step to choose what to do. The connect wizard that follows setup no longer asks again where Adminium keeps its own data: setup has just asked, so it goes from Tables to Enrich. A Postgres table nobody has analysed yet (a new Supabase project's) shows its row count rather than "—".
- Updated dependencies [0007d6b]
- Updated dependencies [58ba7a9]
  - @adminium/engine@0.3.39

## 0.3.38

### Patch Changes

- 564cb03: A PostgreSQL role that may not read a table no longer breaks the admin over it. Introspection leaves out every table the role may not read and every schema it may not use (Supabase's `auth` and `storage`, to a role of the app's own), names them in `schemas-unusable` and `tables-unreadable` warnings, and drops the keys that point at them, so no page is generated over a table whose every query would fail. A list or record whose looked-up column the database refuses now loads, with that column empty and marked, instead of failing whole. A read the database refuses answers `403 SOURCE_READ_REFUSED`, naming the schema or table, instead of saying the role may not change the table. The PostgreSQL guide has a new section on Row Level Security: why a Supabase or Lovable app's tables look empty to the recipes' roles, and how to give Adminium's role `BYPASSRLS` or a policy.
- @adminium/engine@0.3.38

## 0.3.37

### Patch Changes

- Updated dependencies [79bc56e]
- Updated dependencies [07427b7]
  - @adminium/engine@0.3.37

## 0.3.36

### Patch Changes

- @adminium/engine@0.3.36

## 0.3.35

### Patch Changes

- Updated dependencies [19203c8]
  - @adminium/engine@0.3.35

## 0.3.34

### Patch Changes

- @adminium/engine@0.3.34

## 0.3.33

### Patch Changes

- Updated dependencies [abbb36a]
  - @adminium/engine@0.3.33

## 0.3.32

### Patch Changes

- @adminium/engine@0.3.32

## 0.3.31

### Patch Changes

- @adminium/engine@0.3.31

## 0.3.30

### Patch Changes

- @adminium/engine@0.3.30

## 0.3.29

### Patch Changes

- @adminium/engine@0.3.29

## 0.3.28

### Patch Changes

- Updated dependencies [96d2faf]
- Updated dependencies [33e06bb]
- Updated dependencies [96d2faf]
  - @adminium/engine@0.3.28

## 0.3.27

### Patch Changes

- @adminium/engine@0.3.27

## 0.3.26

### Patch Changes

- @adminium/engine@0.3.26

## 0.3.25

### Patch Changes

- @adminium/engine@0.3.25

## 0.3.24

### Patch Changes

- @adminium/engine@0.3.24

## 0.3.23

### Patch Changes

- @adminium/engine@0.3.23

## 0.3.22

### Patch Changes

- @adminium/engine@0.3.22

## 0.3.21

### Patch Changes

- @adminium/engine@0.3.21

## 0.3.20

### Patch Changes

- Updated dependencies [e663535]
  - @adminium/engine@0.3.20

## 0.3.19

### Patch Changes

- Updated dependencies [5cfc90d]
  - @adminium/engine@0.3.19

## 0.3.18

### Patch Changes

- Updated dependencies [e27492d]
  - @adminium/engine@0.3.18

## 0.3.18-rc.0

### Patch Changes

- Updated dependencies [e27492d]
  - @adminium/engine@0.3.18-rc.0

## 0.3.17

### Patch Changes

- @adminium/engine@0.3.17

## 0.3.16

### Patch Changes

- @adminium/engine@0.3.16

## 0.3.15

### Patch Changes

- @adminium/engine@0.3.15

## 0.3.14

### Patch Changes

- @adminium/engine@0.3.14

## 0.3.13

### Patch Changes

- Updated dependencies [60e321d]
- Updated dependencies [df91e11]
  - @adminium/engine@0.3.13

## 0.3.12

### Patch Changes

- @adminium/engine@0.3.12

## 0.3.11

### Patch Changes

- @adminium/engine@0.3.11

## 0.3.10

### Patch Changes

- @adminium/engine@0.3.10

## 0.3.9

### Patch Changes

- @adminium/engine@0.3.9

## 0.3.8

### Patch Changes

- Updated dependencies [56c75af]
  - @adminium/engine@0.3.8

## 0.3.7

### Patch Changes

- @adminium/engine@0.3.7

## 0.3.6

### Patch Changes

- Updated dependencies [765bc4f]
- Updated dependencies [f14031f]
  - @adminium/engine@0.3.6

## 0.3.5

### Patch Changes

- 77aba9a: A Postgres connection whose role may read and write rows but not create tables — the least-privilege role recommended for a production database — is no longer read-only. Adminium decided a connection was read-only when its role could not create a table in the default schema, so such a role could never save a row, even on tables it was granted `INSERT`, `UPDATE` and `DELETE` on. A connection is now read-only only when the role can write no table at all (and cannot create one), or when the server is a standby or the role's transactions are read-only by default. Where a role may write some tables and only read others, Adminium reads its grants per table: a table it may not change offers no New, Edit or Delete, a write to it is refused with 403 `READ_ONLY_MODE` before it reaches the database, and an import into it is refused before it starts. A write the database itself refuses for want of a right — a grant revoked in the last minute, a link row, a parent's total, an undo, or a MySQL table-access refusal — is the same 403 instead of a 500. Loading a page never waits on the source database to learn its grants. A connection added before this release keeps the read-only flag its last test gave it: press Test on the connection once to have it read again.
- 4b3dc3d: A Postgres 18 generated column is read as generated whether it is stored or virtual. Postgres 18 added virtual generated columns, and made them what a plain `GENERATED ALWAYS AS (…)` without `STORED` creates; Adminium read only stored ones as generated, so a virtual one showed as an ordinary column, its form offered a field for it, and saving any row of that table failed because Postgres refuses a value for a generated column. It now shows read-only like any other generated column, and saves leave it out. CI runs the adapter's live suites on Postgres 18 as well as 16.
- Updated dependencies [77aba9a]
- Updated dependencies [045e3ab]
  - @adminium/engine@0.3.5

## 0.3.4

### Patch Changes

- 4d26196: Updating an installed app in place now gives it what a fresh install of the new version has.
  
  - **New public access, with your say.** When a new version adds to what the app's customers can do (Client Portal 0.2.1's enquiry form, say), the update's check now shows what is new on the install's own "Allow this public access" card. Once you allow it, the app's own guest key gets exactly that. Before, the new endpoint was saved but the key never reached it, and there was no way to give it: the form answered nobody. Allowed, the key gains what the version declares and nothing else. Not allowed, it gains nothing, and the reply lists what was left out and why. A change the app's key may not take (seeing more columns of an entry it has) is shown as kept as it is. Only someone who may manage API keys can allow it; for anyone else the update goes ahead without it and says so. The box starts ticked for an app that has its public access, and unticked for one installed without it. Through the API, an update gives what a version adds only when it sends `publicAccess: true`: without it, nothing new is given (before, it was given unless the request said `false`). What a key gains or loses is in the audit log, written the moment it changes, even when a later step of the update fails.
  - **What a version drops is always taken back.** On every update, whatever you answer on the check, each of the app's keys loses the entries the new version no longer declares, and a second key whose name it no longer declares is revoked. Before, this happened only when the new version still declared some public access, when the guests' key had not been revoked, and when nothing else in the refresh failed first: an update to a version with no public access, or after you revoked the guests' key, left the app's keys serving every entry the old version had, and a shared link's key kept opening its rows. A key already holding something no longer allowed (a column a guest writes that Adminium has since started filling itself) still loses what the version drops; before, it kept everything.
  - **A staff screen's key never opens to a link on its own.** When a new version turns a key served only beside a staff sign-in into one a shared link opens, the update's check now says so, and the key stops asking for the sign-in only when you allow it. Before, it was unlocked silently.
  - **Shared links keep opening.** An update revoked the key a shared link opens its row with (a key declared with no staff sign-in, like Client Portal's `handover`), and never made it again. So every handover link a studio had already sent stopped opening. That key is now kept for as long as the version declares it, and taken back only when a version drops it. A staff-bound key (Clinic Desk's `kiosk`) was already kept and still is.
  - **New columns keep their rules.** A column an update adds now comes with its `unique` rule and its fixed default, as it does on a fresh install. Before, Client Portal's `invoice_lines.time_entry_id` let the same hours go on two invoice lines on an updated install, and a new count or switch stayed empty where a new install fills it. On SQLite the rule is a unique index, added in place: the table is not copied. An update or Studio edit that adds such a column to a table with rows is refused, before anything changes, if it would give every row the same default. Adding two such columns in one change no longer fails with "already exists" on Postgres and MySQL. Removing a column that has a unique rule in Studio's table designer no longer fails on Postgres and MySQL (it dropped the rule's index twice, or by a guessed name), and a MySQL table with a yes/no default can be saved there again: its default, read back as `0` or `1`, was refused as not a yes or no.
  - **Unique rules an install has, an update has too.** A column that is there without the unique rule its app declares (one an earlier update added without it, or a table you made) is given the rule by the next update. The check first makes sure no two rows already hold the same value, and names the column if they do; nothing changes until they differ. A number counted per parent row that an update adds is unique together with its parent, as on a fresh install. On MySQL, a unique text column longer than 768 characters, which MySQL cannot index, is refused on the check, at install and on update alike. Before, the install failed halfway, and the update added the column, failed at its rule, and succeeded on a second try without it.
  - **SQLite text defaults stay as they were.** Rebuilding a SQLite table, which an update does to add a choice value, declared `DEFAULT 'queued'` again as `DEFAULT '''queued'''`. So a row written outside Adminium read `'queued'` with its quotes, and every later rebuild added another pair. SQLite and Postgres defaults are now read as their values. A MySQL `tinyint(1)` whose default is true keeps it when the column is changed; it used to become false.
  - **Desktop local databases keep text defaults.** A local SQLite database the desktop app makes from a schema declared a text column's default `true`, `null` or `007` as the number 1, no default, and 7. Each default is now read by its column's type.
  - **Sample data after an update.** After an update added columns to a table, every sample row in it read as changed, so removing the sample kept all of them and everything they point at. A column added since the sample was written now counts as changed only when a value other than its default has been put there.
  
  Released apps lost no keys: Clinic Desk's kiosk key is staff-bound and was kept, and Point of Sale has no second key. No released update so far (Clinic Desk 0.2.0 to 0.2.1, Point of Sale 0.2.1 to 0.2.2) adds a public entry, a unique column or a column with a default either, so there is nothing to do after upgrading. One exception is a Point of Sale install first made at 0.1 and updated to 0.2. It never got the public access 0.2 added (its customers' table booking answers nobody), and 0.2's new columns came without their defaults, so a new ticket that leaves them out gets an empty `guests` or `held`. Allow the public access the next time you update the app. Set those defaults in Studio's table designer, or uninstall and install the app again.
- 4d26196: A date column now reads as `YYYY-MM-DD` text on every engine. Postgres and MySQL handed a `date` back as a JavaScript date at the server's local midnight, so its JSON spelling named the day before on a server east of UTC (`2026-08-14` read as `"2026-08-13T22:00:00.000Z"` in Berlin), and exports, API replies and anything that printed or compared it moved with the server's time zone. SQLite already answered `"2026-08-14"`; Postgres and MySQL now do too. For integrators: the REST API, the public API, webhooks, automations, exports and project code now receive a date column as `"2026-08-14"` from Postgres and MySQL where they received an ISO instant before. Code that did `new Date(value)` on it gets UTC midnight of that day, so read it as a day (split the text, or format it in UTC), not in the local zone. `timestamp`, `timestamptz`, `DATETIME` and `TIMESTAMP` columns are unchanged. Sample data added before this version still removes cleanly: a sample row is measured the way it was recorded, so only a row whose date was really changed is kept.
  
  Automations read a date column as its day too. A condition such as "within the last 3 days", "more than 7 days ago" or "in the next 2 days" on a date column compares calendar days on the server's clock, the same whether it is checked when a record changes or by a schedule's scan, on every engine; it used to compare the date as midnight UTC when a record changed, so on a server west of UTC an invoice due on the 14th counted as past from the evening of the 13th while the scan disagreed, and SQLite's scan used the UTC day. A rule watching a date "updated" column carries on where it stopped: its stored position and the records it already ran for are read as they were stored, so the first check after upgrading neither reads the day again nor runs a rule twice for the same change.
  
  The page a sign-in link opens greets the person by the first word of the name the app declares for them (its outbox recipient's `name`), and with none declared by the first text column the entry shows that is not the address. It used to read the entry's first column, so an entry listing `id` first greeted nobody, and one listing a company first greeted by the company. It never reads a number, a date, the address, a key (the entry's own, even a text one, or one naming another row) or a column the entry does not show, and it still finds the declared name after `/apps/:key/rename-tables` has moved an old install's tables to the app's prefix: a table rename now carries the new name into the app's stored outbox as well.
  
  An app installed on one connection can no longer be installed again on another. The plan for the second connection says so, naming the connection it is on, and an install sent anyway is refused `409` `APP_INSTALLED_ELSEWHERE` before anything is written. It used to move the app's record to the second database and leave the first one's tables, customer key and links serving on their own. Updating it where it is works as before.
  
  An app's email template that asks a column for a form its type does not have (`{{invoice.due_on.date}}` on a date column, which has only `{{invoice.due_on}}`, `.day_month` and `.days_since`) is refused at install and on update with `EMAIL_TEMPLATE_INVALID`, naming the template, its language and the variable. It used to install, and every message it made then failed at send with "nothing fills". Client Portal 0.2.0 has eight such variables and is now refused; 0.2.1 reads them correctly. Point of Sale and Clinic Desk are unaffected.
  
  A refusal because a row is linked from another (`lockLinked`) names that table by its own name in `details.linkedFrom`, and a child row refused for its parent's state names the parent the same way in `details.parent`, never with a schema in front (`main.`, `public.`, a MySQL database name). And a `lockLinked` link that can no longer be followed (its relation removed in Studio, its foreign key or a kept column dropped) no longer stops keeping anything without a word: nothing new may be linked through it, refused `409` `RECORD_LOCKED` with `details.unresolved: true`, until the relation is put back or the states are changed.
  
  A zip export works on a server west of UTC. Each entry is stamped with a fixed time so two exports of the same config are identical; that time was midnight UTC on 1 January 1980, which is still 1979 in the Americas, where the zip writer refused it and the export failed. The stamp is now noon on that day in the server's own time, which a zip stores the same in every time zone.
- Updated dependencies [4d26196]
  - @adminium/engine@0.3.4

## 0.3.3

### Patch Changes

- Updated dependencies [22f5722]
  - @adminium/engine@0.3.3

## 0.3.2

### Patch Changes

- Updated dependencies [a038c9a]
- Updated dependencies [e1742aa]
  - @adminium/engine@0.3.2

## 0.3.1

### Patch Changes

- @adminium/engine@0.3.1

## 0.3.0

### Patch Changes

- Updated dependencies [d3a8058]
- Updated dependencies [64a1f12]
- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
  - @adminium/engine@0.3.0

## 0.3.0-rc.4

### Patch Changes

- Updated dependencies [a795485]
- Updated dependencies [ab31a89]
- Updated dependencies [ab31a89]
  - @adminium/engine@0.3.0-rc.4

## 0.3.0-rc.3

### Patch Changes

- @adminium/engine@0.3.0-rc.3

## 0.3.0-rc.2

### Patch Changes

- @adminium/engine@0.3.0-rc.2

## 0.3.0-rc.1

### Patch Changes

- @adminium/engine@0.3.0-rc.1

## 0.3.0-rc.0

### Patch Changes

- @adminium/engine@0.3.0-rc.0

## 0.2.9

### Patch Changes

- @adminium/engine@0.2.9

## 0.2.8

### Patch Changes

- @adminium/engine@0.2.8

## 0.2.7

### Patch Changes

- 5445805: **A dropped Postgres connection no longer takes the server down.** Reported
  against 0.2.6: onboarding moved the meta store onto a remote Postgres, and a
  while later the process died with
  
      Error: read EADDRNOTAVAIL
      Emitted 'error' event on BoundPool instance at: Client.idleListener
  
  `pg` reports a connection that dies as an `'error'` event, and an `'error'`
  event with no listener is an uncaught exception, so the process exits. Anything
  that ends a connection can trigger it: a laptop's network changing (macOS raises
  EADDRNOTAVAIL), a provider's idle cutoff, a failover, `pg_terminate_backend`.
  Which emitter reports the death depends on where the client was:
  
  - **idle in the pool**: the pool emits. The meta store's pool had no listener at
    all, and this was the reported crash. The data pool that reads rows already
    had one.
  - **checked out**: the client itself emits. pg-pool detaches its own listener
    for the checkout and kysely never attaches one, so a connection lost under a
    running statement, inside a transaction, or handed out again before the pool
    noticed crashed the process through **both** pools. The meta store holds a
    client for a whole migration pass and for a relocation's copy.
  
  Both pools now listen on the pool and on every client. A statement that was
  running still rejects with the error, where it is reported, and the next checkout
  opens a fresh connection. MySQL is unaffected: every `mysql2` pool connection
  already listens for its own errors.
- @adminium/engine@0.2.7

## 0.2.6

### Patch Changes

- 65f69df: **The Postgres session settings now actually apply.** Three ways they did not,
  all silent, all on connections Adminium opens to your own database.
  
  **An `options=` in the DSN outranked ours.** `pg` resolves connection parameters
  as `Object.assign({}, config, parse(connectionString))`, so the parsed
  connection string wins — the opposite of what this adapter's own comment
  claimed. A source DSN carrying `options=` therefore dropped `statement_timeout`
  and `lock_timeout` entirely, on a direct endpoint as much as a pooled one, with
  no error raised and nothing in the log: the rails were simply absent on every
  connection. The DSN's `options` is now lifted out of the connection string and
  re-joined after ours, so ours win a conflict — a repeated `-c key=value`
  resolves to the final assignment — while anything else the operator set, a
  `search_path` say, still survives. Theirs is kept across the pooler downgrade
  too, deliberately: a pooler refuses their startup options exactly as it refuses
  ours, and such a DSN should fail with a hint naming `options=` rather than have
  a setting discarded behind their back.
  
  **The pool that reads rows had no budget at all.** `createQueryEngine` built its
  pool bare while the adapter's own pools have carried rails since M3, so a runaway
  CRUD query — a bad filter over a large table — had nothing to stop it scanning
  until the client gave up. It now sends the data role's settings, through the same
  `buildSessionSettings` call the adapter makes, so the two cannot drift apart.
  
  `SET LOCAL` is not available as the pooler fallback there. Kysely speaks the
  extended query protocol, one statement per Parse, so there is no multi-statement
  message to carry a prelude in and the trick `PostgresAdapter` uses does not
  transfer. `query_timeout` is no substitute either: it abandons the client's wait
  and leaves the backend running, which is the opposite of the guarantee. So behind
  a transaction pooler that pool keeps working without a server-side budget, exactly
  as it did before — every mechanism that would impose one sets the timeout on a
  backend the pooler then hands to somebody else, which is precisely what refuses to
  do. Direct endpoints, and session poolers, get it. The connect guide now says
  which is which.
  
  Kysely holds a facade rather than the pool itself, because the refusal lands
  inside `connect()` and that is where the one-time downgrade has to live; handing
  it the raw pool would have turned the refusal into a hard failure and stopped
  Adminium reading rows from a Neon database at all. A refusal is attributed to
  the pool that was *used*, not to global state, so checkouts racing a rebuild
  retry against the new pool instead of failing outright.
  
  **And the pooled-endpoint hint sent you to fix the wrong thing.** It still read
  "use the direct/unpooled connection string" — copy from before the adapter
  learned to downgrade to a `SET LOCAL` prelude on the first refusal. That
  downgrade means a pooled string simply works and the hint is unreachable on that
  path: it can only fire *after* the retry, on a pool that no longer sends options
  of its own, so what was refused is the DSN's own `options=`. That is what it
  names now. The Neon and Supabase host rewrites stay on as the fallback, since
  they still resolve it.
- @adminium/engine@0.2.6

## 0.2.5

### Patch Changes

- @adminium/engine@0.2.5

## 0.2.4

### Patch Changes

- @adminium/engine@0.2.4

## 0.2.3

### Patch Changes

- Updated dependencies [ac3f5e7]
  - @adminium/engine@0.2.3

## 0.2.2

### Patch Changes

- e52d7da: Recover schemas that four import paths were silently losing.
  
  - TypeORM: every entity declared with the documented `@Entity({ name: '...' })`
    object form was dropped, and a file using only that form failed outright with
    "no @Entity classes found in input". The decorator scan ended its search at the
    last `}`, which is the options object's own closing brace.
  - SQL: MySQL makes the constraint symbol optional, so `CONSTRAINT FOREIGN KEY
    (a) REFERENCES b(id)` parsed `FOREIGN` as the symbol and produced an index
    named `FOREIGN` instead of a relation.
  - SQL: `bit varying` / `varbit` mapped to `unknown` despite the parser building
    that two-word spelling exactly as it does `character varying`.
  - Postgres: `CREATE TYPE x AS ENUM ()` is legal, and the empty enum failed IR
    validation — one of them anywhere made the whole database un-introspectable.
    Valueless enums are now dropped with an `enum-empty` warning.
  - SQLite: CHECK-to-enum synthesis compared column names case-sensitively against
    case-insensitive identifiers, so `status TEXT CHECK (STATUS IN (...))`
    synthesized no enum and the column rendered as free text.
- d97ac21: Measure the ReDoS budgets on a warmed call so a cold JIT cannot fail the build
- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- aabc4e1: Diagnose transaction-pooling (PgBouncer) Postgres endpoints. Adminium sets its
  session timeouts in the startup packet, which Neon `-pooler` hosts and Supabase's
  port-6543 pooler reject with a bare `08P01: unsupported startup parameter in
  options: statement_timeout`. That failure now maps to `UNSUPPORTED` with a hint
  naming the fix — use the direct/unpooled connection string — and the connect
  wizard shows the adapter's hint instead of the generic "verify the DSN" copy.
  
  Adapter remediation hints are now persisted alongside the driver message
  (`adminium_connections.last_error_hint`, migration `0013`), so a failing
  connection still explains itself on the Hub after a reload.
- Updated dependencies [2dffc12]
- Updated dependencies [08df45d]
- Updated dependencies [2684976]
- Updated dependencies [ef1c300]
  - @adminium/engine@0.2.2

## 0.2.2-rc.0

### Patch Changes

- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
- aabc4e1: Diagnose transaction-pooling (PgBouncer) Postgres endpoints. Adminium sets its
  session timeouts in the startup packet, which Neon `-pooler` hosts and Supabase's
  port-6543 pooler reject with a bare `08P01: unsupported startup parameter in
  options: statement_timeout`. That failure now maps to `UNSUPPORTED` with a hint
  naming the fix — use the direct/unpooled connection string — and the connect
  wizard shows the adapter's hint instead of the generic "verify the DSN" copy.
  
  Adapter remediation hints are now persisted alongside the driver message
  (`adminium_connections.last_error_hint`, migration `0013`), so a failing
  connection still explains itself on the Hub after a reload.
- Updated dependencies [2684976]
- Updated dependencies [ef1c300]
  - @adminium/engine@0.2.2-rc.0

## 0.2.1

### Patch Changes

- @adminium/engine@0.2.1

## 0.2.0

### Patch Changes

- 1d7c7b4: Runtime translation overrides, add-on contracts, and Studio navigation.

  `@adminium/i18n` gains a runtime override layer (`createI18nWithOverrides`, `mergeOverrides`, `rebuildWithOverrides`, `overrideTag`) alongside runtime locale registration (`setRuntimeLocales`, `resetRuntimeLocales`, `availableLocales`) and format-failure reporting. The compiled bundle and the override tree are held separately and merged in userland, with the instance rebuilt on each revision bump rather than the i18next resource store being mutated: i18next 25 cannot delete a key from a bundle, so the store has no way to express "reset this key to the built-in" — the most common admin operation.

  `@adminium/add-on-contracts` is a new package carrying the add-on slot and provider-contract registries, their types, and conformance suites. `@adminium/manifest` grows the matching vocabulary — `addOnManifestSchema`, `manifestKindSchema`, `isAddOnManifest`, `addOnIssues` and the `AddOnBlock` type — so an add-on manifest is validated by the same path as an app manifest.

- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
  - @adminium/engine@0.2.0

## 0.1.0

### Minor Changes

- First public release: the Adminium CLI/server and its library packages.

### Patch Changes

- Updated dependencies
  - @adminium/engine@0.1.0

---

*A note on the entries above.* Some of them cited the internal work plan this
repository was built from — a document filename, a section, or a task id. That
plan was never published, so those citations were dead ends for every reader but
their author, and they were reworded on 2026-09-17. No entry's substance
changed: only the references went. The reasoning they pointed at is public now,
one short page per decision, at
<https://docs.adminium.dev/anatomy/decisions/>.
