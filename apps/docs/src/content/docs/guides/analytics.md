---
title: Analytics
description: The Analytics place — Overview, Boards and Visitors — with one period and "compare with", who sees what, boards Milo makes and changes, Alert me, the weekly board email, downloads, cohorts and funnels, Insights, and what SQLite refuses.
---

From Adminium 0.3.97.

**Analytics** is one place in the rail, after Report builder. It holds three tabs:

- **Overview**: an automatic board drawn from your tables, and four tiles about your visitors.
- **Boards**: every board you may open. A board is a dashboard page of figures you choose.
- **Visitors**: how your public pages, sites and apps' customer sides are used. What is counted
  there is set in Tracking (see [Visitors and Tracking](/guides/privacy/visitor-counting/)).

## The period and "compare with"

One period control sits above the figures: **Today**, **7 days**, **30 days**, **This month**,
**Last month** and **Custom…** (two days you pick, up to 400 days, none still to come). "This
month" is counted in the business's time zone.

Beside it, **Compare with** holds the figures against the **Period before** or the **Same period
last year**. A figure with no data for the compared period shows no change rather
than +100 %.

Every figure follows the control, unless its card has a period of its own. That card keeps it and
says so with a chip, such as "Last 12 months (fixed)" or "Its own period (fixed)", and the control
says how many it reaches: "Applies to 6 of 8 figures". The period and the comparison are kept in
the page's address, so a link opens the same view.

## Who sees what

The rail shows **Analytics** to anyone who may open a board, or who holds the Analytics grant.

| Person | Overview | Boards | Visitors | Tracking |
|---|---|---|---|---|
| The Super Admin | Figures and visitor tiles | All | Yes | Changes it |
| A role with **See visitors and what is counted** | Visitor tiles, and the figures on tables it reads | As its page grants | Yes, with "See what is counted", read-only | No |
| Staff with some tables | Figures on tables they read | As their page grants | No | No |
| Staff held to some rows | Figures on tables they read whole; the rest left out, with one line saying why | As their page grants | No | No |

- **See visitors and what is counted** is the Analytics grant (`system:analytics:view`). Give it on
  **Team → Roles**. No built-in role holds it: until a role is given it, only the Super Admin
  sees visitors. A role that opens screens only (no dashboard) cannot hold it.
- **Tracking** is changed by whoever holds the privacy permission (see
  [A person's data](/guides/email/privacy/)).
- **A board** is opened by whoever may open its page: a page grant, or managing pages.
- **Every figure is read as the person looking**: their tables, their columns, their row limits.
  Two people on one board can see different numbers.

Someone who may not change Tracking and finds counting off reads "Ask the people who look after
privacy to turn it on". The privacy holder gets **Turn on in Tracking** instead.

## Overview

Pick a connection (it is remembered on this device). Adminium draws a board from that database's
tables: one main figure over the last 12 months, and the other figures on its table over the
period you chose. Tables you may not read are left out; tables you read only in part are left out
and said once.

A holder of the Analytics grant also sees the **Visitors** card: views, visitors, forms sent and
product views, against the compared period. On the first day it says counting started today;
when counting is off, a panel says so in its place.

**Edit board** saves the Overview as a board, the first time anyone edits it, and opens it in the
builder. It then shows under Boards as "Saved from Overview on …".

## Boards

The Boards tab lists every board you may open: **All**, **Made here** or **From apps**. Each card
says how many figures it holds, when it was last changed and by whom, or the app it came from.

- **New board** names one and opens it in the builder. It is kept in Analytics.
- **Move to Pages** / **Move to Analytics**: a board shows in one place in the rail, Analytics or
  Pages. A board an app brought, and a saved Overview, stay where they are.
- A board opens inside Analytics, with the period control above it. Its **Board menu** has
  **Edit**, **History**, **Share…**, **Move to Pages** or **Move to Analytics**, **Duplicate** and
  **Open as a page**.

### History

Every change to a board is kept as a version, the last 10: yours, a colleague's, and Milo's
("Milo, asked by Ana"). Open a version to see which figures it held and where. **Restore** puts an
earlier version back as a new version, so nothing is lost. It is refused when someone saved the
board in between; open History again and choose.

## Milo on a board

[Milo](/guides/llm-assist/milo/) can make a board and change one, when you ask him to:
"make me a board of this month's orders", "add revenue by week", "move the refunds figure to the
top", "show last month instead".

- **What he may change.** On a board, Milo is offered its changes only if you may change that
  board yourself. He can make a new board only if you may manage pages. He adds, changes, moves
  and takes off figures, and sets the board's period.
- **What he may read.** Each figure is read as you before it goes on the board. A figure of a
  table or column you may not read is refused, in words, and nothing is put in its place.
- **The change card.** Each change shows as a card under his answer: "Board changed", what he did
  ("I added “Revenue by week” to Weekly sales."), and **Undo**. Undo lasts 24 hours. Several undos
  step back one change at a time, newest first.
- **When Undo is refused.** If someone changed the board after Milo, Undo says "Undo isn't
  possible: the board changed since." and offers **Open history**, where any of the last 10
  versions can be restored.
- **Why a figure moved.** Ask him, and he reads the figure broken down, this period against the
  one before.

Every change he makes is in the board's History and in the audit log.

## Alert me

A figure's **⋯** menu has **Alert me** on a single number, and on a line over days, weeks or months
(watched as its last period against the one before). It is not offered on lists, tables, visitor
figures, cohorts or funnels.

The dialog is one sentence: **Tell me when** the figure **is above**, **is below**, or **changes by
%**, a line, **Checked every** 15 minutes, hour or day (a daily check runs at 09:00 in the
business's time zone), and **Tell me by** a notice in Adminium, an email to your own address, or
both.

- **Your own alerts.** Anyone who may see the figure may set one. It is saved in your name and
  read with your access every time, so it never tells you more than you may see.
- **Your alerts.** The **Your alerts** button at the top of Analytics lists the alerts you saved:
  the figure, its rule and how often it is checked, how it tells you, when it last did, and
  whether it paused. **Delete** removes one. The notice a paused alert sends opens this list.
- **Once per crossing.** It tells you once when the figure crosses the line, then waits until the
  figure is back on the other side. "Changes by n %" tells you once when the figure moves by n %
  or more against the period before, then waits until it is back within it.
- **At most 10 a day.** Past that, a crossing sends nothing.
- **When it stops.** An alert pauses, and tells you, if you can no longer read the figure, or after
  3 failed reads in a row.

Alerts are rules. Whoever manages automations sees them with the other rules, and can make one in
**Automations → New** with the trigger **A figure crosses a line**: pick a board, then one of its
single numbers, the side and the line. It is checked every 15 minutes, and can do whatever a rule
does.

## The weekly board email

**Share → Email this weekly** on a board sends its figures by email, to staff who have an account.

- **When.** Monday at 08:00 in the business's time zone, unless you pick another day and time.
- **Who.** Pick people from your staff. Each row says what that person will get: "Sees all 6
  figures"; "Sam will see 4 of 6 figures — 2 need tables Sam can't read"; "can't read any: not
  sent"; "can't open this board"; or "has no active account: not sent". **Preview as** shows one
  person's email.
- **Each person's own figures.** At every send, each figure is read under the recipient's own
  access. A figure they may not read is left out and named in one line. Someone who has lost
  access, or whose account is gone, is skipped, and you are told.
- **What it carries.** The board's single numbers (number cards), each with its change, and an
  **Open the board** button. Charts, lists and visitor figures are not mailed.
- **Period in the email.** **The 7 days before** the send (the default), **The 30 days before**,
  or **The month before** (the last whole calendar month), on the business's calendar. Each figure
  that follows the board's period is read over it, held against the same length before, and the
  email says the dates above the figures. A figure set to a period of its own (the last 90 days,
  say) keeps it. The preview shows the dates the next send covers.
- **Limits.** At most 50 people, and 200 figure reads a send (people × figures).

Starting a board email needs the right to manage Scheduled reports. It is listed there as
"Board · *name*". Its mail is a built-in email template, which
you can edit like the others.

## Downloads

A figure's **⋯ → Download** gives:

- **PNG**, a picture of the card, where the card can be drawn as one;
- **CSV**, the figure's numbers, made in your browser;
- **Excel**, the same table as an `.xlsx` file.

A table on the Data exports page can also be exported as Excel.

## Add to a board

**Add to a board**, first in the ⋯ menu of each card on Visitors, puts the figure at the bottom of
a board you may change, or of a new board. It is kept in that board's History.

## Cohorts and funnels

Two figures read your rows in a way a plain count cannot. In the board builder, add a **Chart
cohort matrix** or a **Chart funnel** card, open its **Data source**, and pick in **What it
reads**:

- **Who comes back (a cohort)**, on the cohort matrix: the table, its **First date**, the table
  rows **Come back in** (only tables with a column that links to the first are offered), the
  column it is **Linked by** and the **Date it came back**, **Group by** weekly or monthly,
  **Periods shown** (2 to 12), and whether **Each cell shows** the share of the group or how many
  came back.
- **How far rows get (a funnel)**, on the funnel: the table, then its **Steps**: a choice
  column's stages (untick the ones that are not steps; they stay in the column's order) or 2 to 6
  date columns in order. **Only rows in the board's period** reads the period on a date column
  you pick (by date columns, the first step's date when none is picked).

Milo can add either when asked ("who comes back after their first order", "how far do deals
get"), read as you first, as he does any figure. The bindings can also be written into a board's
layout in a [page file](/projects/page-files/) (see
[Cards for an overview page](/guides/pages/overview-widgets/) for where a layout is written).
Both need `"v": 2`.

**Who comes back** (`chart-cohort-matrix`): the rows of a table, such as customers, grouped by the
week or month of their first date, and for each later period the share of them (or how many) with
a row in another table, such as orders, that links to them.

```json
"binding": {
  "v": 2,
  "kind": "cohort",
  "source": { "name": "customers" },
  "shape": "matrix",
  "cohort": {
    "first": "created_at",
    "returns": { "table": "orders", "link": "customer_id", "date": "ordered_at" },
    "unit": "month",
    "periods": 12,
    "value": "percent"
  }
}
```

`unit` is `week` or `month`; `periods` is 2 to 12; `value` is `percent` (of the group) or `count`.
`link` must be a column of the return table that points at the source table. Periods still to come
are left empty.

**How far rows get** (`chart-funnel`): one step after another, each counting the rows that reached
it. The steps are either a choice column's values in order, where a row at a later step counts at
every step before it, or 2 to 6 date columns, where a row reached a step when that column and
every one before it are filled.

```json
"binding": {
  "v": 2,
  "kind": "funnel",
  "source": { "name": "deals" },
  "shape": "categorical",
  "funnel": {
    "stages": { "column": "stage", "steps": ["lead", "qualified", "proposal", "won"] },
    "on": "created_at",
    "period": "30d"
  }
}
```

Without `steps`, the column's own order of choices is used. In place of `stages`, give
`"dates": ["signed_up_at", "activated_at", "paid_at"]`. `period` is a period of the control above
(`today`, `7d`, `30d`, `month`, `last-month`, or `2026-01-01..2026-03-31`); `param` follows the
page's own period control instead. `on` names the date column the period is read on.

Both are read as the person looking, through the row limits of both tables.

## Insights

The **Insights** card (`auto-insights`) on a board lists the board's figures that moved most:
"Revenue +40 %", "Refunds −12 %".

- Every night, between 01:00 and 05:00, Adminium reads the boards whose Insights card was shown in
  the last 14 days and whose tables changed since. It looks at the board's number cards that hold
  a figure against the period before.
- When you open the board, each line is read again as you. A figure you may not read, or that no
  longer moved, is left out.
- An Insights card with no figure of its own reads its own board. Nothing is written into the
  board.

## Time limits, and what SQLite refuses

- **A figure stops after 10 seconds** on PostgreSQL and MySQL or MariaDB, and the card says "This
  figure took too long." Nothing is kept of it, so the next read tries again. Make the period
  shorter, or ask for a smaller figure.
- **SQLite has no time limit**, so the heavy figures are refused instead: a cohort, a funnel, or a
  median or other percentile, over a table of more than 200,000 rows says "This figure needs a
  bigger database." Move the data to PostgreSQL or MySQL to read it. Alerts and the nightly
  Insights read under the same rule.

## For operators

- The routes are under `/api/v1/analytics/` (see the [REST API](/reference/rest-api/)). Each is
  read under the caller's own grants.
