---
title: Connect a MySQL or MariaDB database
description: Connection strings, TLS, and a read-only user recipe for connecting Adminium to MySQL or MariaDB.
---

MySQL and MariaDB share one adapter. Where they differ, it is noted below.

## Connection string

```
mysql://user:password@host:3306/database
```

| Parameter | Notes |
|---|---|
| `ssl` / `sslmode` | Required by most managed providers (PlanetScale, RDS, Aiven). |
| Database name | Required. MySQL's "database" is what PostgreSQL calls a schema — Adminium introspects the one you name. |

Percent-encode anything exotic in the password.

`ssl` takes a profile name or `{"rejectUnauthorized":true}` (PlanetScale's
form); `charset`, `timezone` and `connectTimeout` are accepted too, and so are
Prisma's `sslaccept`, `connection_limit` and `pool_timeout` (from 0.3.54), which
the driver ignores. Any other
parameter is refused, naming it. That includes `socketPath`, which would send
the connection somewhere other than the host the string names, and `flags` and
`multipleStatements`, which change what the connection may do. A
percent-encoded host is refused too.

In production (`NODE_ENV=production`) the string must name a host. One with no
host would reach a socket on the Adminium machine, and is refused.

These checks are from 0.3.53, and they also hold for a connection saved before.
A connection whose string carries a refused parameter stops connecting after the
upgrade, and its error names the parameter. Edit the connection, take the
parameter out, and save it again.

## A read-only user

```sql
CREATE USER 'adminium_ro'@'%' IDENTIFIED BY 'a-strong-password';
GRANT SELECT ON mydb.* TO 'adminium_ro'@'%';
FLUSH PRIVILEGES;
```

Narrow `'%'` to Adminium's actual source host if you can — `'adminium_ro'@'10.0.1.%'`.

The probe reports `read-only role`, and you get a read-only app with a banner
saying so.

:::caution[A read-only user forces a separate meta store]
Adminium must write its `adminium_*` tables somewhere, and a `SELECT`-only user
cannot host them. Same-database placement is refused with
`META_PLACEMENT_INVALID` at connect time. See
[Read-only sources & the meta database](/guides/connect/read-only-and-meta/).
:::

## A read-write user

```sql
CREATE USER 'adminium_rw'@'%' IDENTIFIED BY 'a-strong-password';
GRANT SELECT, INSERT, UPDATE, DELETE ON mydb.* TO 'adminium_rw'@'%';
FLUSH PRIVILEGES;
```

For same-database meta placement, the user also needs DDL on its own database:

```sql
CREATE DATABASE adminium_meta;
GRANT ALL PRIVILEGES ON adminium_meta.* TO 'adminium_rw'@'%';
FLUSH PRIVILEGES;
```

Then point `ADMINIUM_META_URL` at `mysql://adminium_rw:…@host:3306/adminium_meta`.

## What the probe reports

```
Connected — 41 ms · 8.0.36 · read-only role
```

MariaDB reports its own version string (`10.11.6-MariaDB`); Adminium adapts
introspection accordingly.

## What Adminium reads

Schema only: tables, columns and types, primary and foreign keys, unique
constraints, indexes, `ENUM` and `SET` definitions, `AUTO_INCREMENT` flags, and
column comments — all from `information_schema`. `ENUM` columns become select
inputs; foreign keys become navigable relations.

## MySQL-specific notes worth knowing

**Foreign keys need InnoDB.** MyISAM tables declare no foreign keys, so Adminium
sees no relationships to follow and generates flat tables instead of linked
detail pages. Check with:

```sql
SELECT table_name, engine FROM information_schema.tables
WHERE table_schema = 'mydb' AND engine <> 'InnoDB';
```

**`TINYINT(1)` is how MySQL spells boolean.** Adminium treats it as one, which is
right almost always — and wrong if you genuinely store 0–127 in a `TINYINT(1)`.
Override the field type if so.

**Zero dates.** `0000-00-00` is not a date any client can represent. If your
schema still allows them, expect nulls where those values are.

**Run the server in strict mode.** Adminium sets no `sql_mode` of its own, so it
writes under the server's. Keep `STRICT_TRANS_TABLES` in it, as MySQL's and
MariaDB's defaults do. On a server without it, a value too long for its column is
cut short and saved with only a warning, instead of being refused. That goes for
your own tables and for Adminium's. Check with:

```sql
SELECT @@GLOBAL.sql_mode;
```

**A binary log kept by statement refuses some saves.** A save that moves
a total, a bulk edit, an import, a form with rows under it, and a save of a row that an add-on keeps
a ledger for (stock, a gift card) run at `READ COMMITTED`, so that they see what another save wrote
while they waited. MySQL allows that with `binlog_format` set to `ROW` (MySQL 8's default) or `MIXED`
(MariaDB's), and refuses it with `STATEMENT`. Check with:

```sql
SELECT @@GLOBAL.binlog_format;
```

With `STATEMENT` such a save answers `409 BINLOG_STATEMENT` and nothing is saved, and Adminium says it
in its log when it starts. Set `binlog_format=ROW` under `[mysqld]` in the server's settings file, or
run `SET GLOBAL binlog_format = 'ROW'` for a server that must not restart, then restart Adminium so
that it connects again.

**Case sensitivity depends on the host filesystem.** `lower_case_table_names`
differs between a Linux server and a macOS one; a schema that introspects on one
may not on the other. This bites during migrations more than during
introspection.

### Time zone

A `DATETIME` column has no time zone. Adminium writes and reads it on
the clock of the server Adminium runs on, and the tables it makes for an app on MySQL or MariaDB use
`DATETIME` as well. So when Adminium moves to a server in another zone (a new host, a container,
which runs in UTC, or a restored backup), every time saved before shows hours off, and new ones are
saved on the new clock beside them. Before the first start there, set the old server's zone for
Adminium:

```bash
TZ=Europe/Berlin
```

From 0.4.24 Adminium says so in its log when it starts in another zone than at the last start, with
the name of the zone before. Set `TZ` and restart it before anything new is saved: what was saved in
between keeps the wrong hour. `TIMESTAMP` columns, plain dates and SQLite databases are not moved. On
PostgreSQL only your own `timestamp` columns without a zone are read this way; `timestamptz`, which
the tables of apps use, is not.

## Troubleshooting

**`Access denied for user`** — the user exists but not for the host Adminium is
connecting from. MySQL identity is user *and* host: `'adminium_ro'@'localhost'`
and `'adminium_ro'@'%'` are different users.

**`Public Key Retrieval is not allowed`** — MySQL 8's `caching_sha2_password`
over a non-TLS connection. Enable TLS, or use `mysql_native_password` for this
user.

**No relationships in the generated app** — see the InnoDB note above.
