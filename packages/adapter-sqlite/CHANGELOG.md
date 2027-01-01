# @adminium/adapter-sqlite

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

- cdd56b3: When two people save the same record at the same moment, everything that follows a save now goes by what that save really changed: the activity log, Undo, emails, automations, refunds, live screens and add-ons. Before, some of them could name an amount the other save had already changed, and Undo could bring back such an amount. A record moved twice in one save is told with its final totals, and a price typed by hand is kept when its quantity is back in the same price band.
- @adminium/engine@0.4.20

## 0.4.19

### Patch Changes

- @adminium/engine@0.4.19

## 0.4.18

### Patch Changes

- @adminium/engine@0.4.18

## 0.4.17

### Patch Changes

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

- Updated dependencies [0007d6b]
- Updated dependencies [58ba7a9]
  - @adminium/engine@0.3.39

## 0.3.38

### Patch Changes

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

- @adminium/engine@0.2.7

## 0.2.6

### Patch Changes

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
- 00cd08f: Refresh the dependency tree, including four runtime majors.
  
  Runtime dependencies that reach consumers: `i18next` 25 → 26, `pino` 9 → 10, `croner` 9 → 10 and `fastify-type-provider-zod` 6 → 7, alongside `fastify` 5.12, `kysely` 0.29, `pg` 8.23, `mysql2` 3.23, `argon2` 0.45 and the `@fastify/*` plugins. Build tooling moved too — `dependency-cruiser` 18, `@changesets/cli` 3, `@types/better-sqlite3` 9 (now matching the `better-sqlite3` 13 it describes).
  
  `i18next` 26 is the one worth knowing about, because the runtime override layer is built directly on 25's semantics: the reason overrides are applied by rebuilding the instance on each revision bump, rather than mutating the resource store, is that i18next cannot delete a key from a bundle — so the store has no way to express "reset this key to the built-in", which is the most common admin operation. That design still holds under 26, and the 171 `@adminium/i18n` tests pass unchanged. `argon2` 0.45 remains Node-API (`napi_versions: [8]`), so the packaging notes about native addons are unaffected.
  
  This release also carries `builtinLocaleDir`, exported from `@adminium/ui`'s theme barrel, which landed earlier without a changeset of its own.
  
  Several things were deliberately held back rather than swept, each for a measured reason, and are recorded in `.github/dependabot.yml` so they stop arriving weekly: `lucide-react` 1.x (+16.1 KiB gz on the dashboard entry chunk, and it drops the brand icons), the `@radix-ui/*` set (+4.8 KiB gz together), `happy-dom` 20 (breaks a desktop About test that passes on 18), and the `vite` 8 cluster (no stable `electron-vite` accepts it). The entry chunk came out of the sweep 0.6 KiB *smaller* than before, so the size ratchet clicked down with it.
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
- Updated dependencies [2684976]
- Updated dependencies [ef1c300]
  - @adminium/engine@0.2.2-rc.0

## 0.2.1

### Patch Changes

- @adminium/engine@0.2.1

## 0.2.0

### Patch Changes

- Updated dependencies [1d7c7b4]
- Updated dependencies [1d7c7b4]
  - @adminium/engine@0.2.0

## 0.1.0

### Minor Changes

- First public release: the Adminium CLI/server and its library packages.

### Patch Changes

- Updated dependencies
  - @adminium/engine@0.1.0
