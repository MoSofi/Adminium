---
title: The page assistant
description: An assistant that knows the page you opened it from — it drafts emails and reports in that page's own format, and it never saves anything itself.
---

Open an Adminium page that builds documents — Email templates, Report
builder — and there is an **Ask** button in the header. It opens an assistant that already knows what that page holds: the
templates in it, the format they are written in, your branding, and which
tables your role can read.

It drafts. **It never saves.** Every button that would change something is
locked until you turn actions on for that session, needs the same permission
the page's own Save needs, and asks once more before it runs.

## Where the button is

| Page | Where |
|---|---|
| Email templates, and its editor | In the header, before *Duplicate* |
| Report builder, and its editor | In the header, before *Duplicate* |

The button appears only for a role that holds the assistant permission. It
does **not** disappear when no AI provider is configured — the window opens and
tells you what is missing and who can fix it, because a button that vanishes
teaches nobody anything.

### On an app's own staff address

An installed app's staff screens can be opened by themselves: at
`/apps/<key>/staff/`, or on a domain attached to that side. There too the
assistant has a button, in the bottom corner, for a signed-in person whose role
holds the assistant permission. Where the app has a menu or a bar of its own at
the bottom, as on a phone, the button stands above it. The first press opens the same panel as in the
dashboard; a question is asked as the general assistant, with the app named.

- It is the same assistant: the same permission, the same limits on what a role
  reads, the same switches for what it may do, the same daily allowance, and
  the same confirmation before anything is written.
- **The customer side of an app never has it**, whoever is signed in and
  whatever address it is opened at.
- Nobody signed out sees it: the side's own sign-in comes first.
- Inside the dashboard, where an app's staff screens are shown in a frame, the
  dashboard's own button serves and the app's page gets none.
- **Settings → AI → What the assistant may do** has a switch, *On your apps'
  staff addresses*, on by default. Off, the assistant stays in the dashboard
  and no role needs to change.

A person whose roles are all [screens only](/guides/apps/roles-and-staff-access/#people-who-only-use-the-app)
(a cashier) gets the button only when an administrator has given their role the
assistant permission on **Admin → Roles**; no role has it by default, and an
app cannot give it to its own roles. Such a person can ask about their app's
data and where things are done. The document pages of the dashboard (email
templates, invoices, reports, rules) are not their screens, so the assistant
does not open those conversations for them, and it saves no drafts for them.

## What it reads

Always:

- **The page's own documents** — names, and the one you have open.
- **The document format** the page accepts, generated from the page's own
  validator, so a draft that passes there is a draft the editor can open.
- **Your database schema** — tables, columns and their types, for the tables
  your role can read.

Only when an administrator turns it on:

- **Rows from those tables.** Masked, at most 50 per request, and every table
  a turn touched is listed under **Sources read** on the result.

The switch is in **Settings → AI**, off by default, and it is not carried by an
exported bundle: importing somebody else's configuration can never turn it on
for you.

Everything it reads goes to the AI provider **you** configured. If that matters
for your data, leave the row switch off — the assistant still drafts from your
documents and your schema.

## Speaking to it

With **Settings → AI → Voice → Speak to the assistant** switched on (it is off
on a new server), the field has a microphone at its start.

1. Press it. The first time, a line says where your voice goes; press **OK**.
2. Speak. The field shows the language being listened in and the seconds.
3. Press it again, or press Escape. The words are written into the field,
   selected, for you to check.
4. Send them yourself. **Nothing is sent to the assistant by voice alone.**

A recording stops by itself at two minutes. Leaving the panel while it listens
stops it and throws away what was heard.

**Who writes the words down** depends on the server's AI provider:

| Provider | Who writes it down |
|---|---|
| OpenAI, or a compatible server that has a transcription route | The provider. The recording goes to it through your Adminium server, and is kept nowhere: not stored, not logged. The audit log says who dictated and for how many seconds, never what was said. |
| Anthropic, Ollama, or a compatible server without that route | Your browser's own speech service, where the browser has one (Chrome, Edge, Safari). The server never hears it. |

Where neither can work, there is no microphone: Firefox with a provider that
does not transcribe, and the desktop app with such a provider.

**Minutes a person may dictate in a day** (Settings → AI → Voice; 30 by
default, 0 for no limit) are counted for the provider's way, from what the
server received, before the provider is asked. One person has one recording
under way at a time. When the day's minutes are used, the microphone says so.

In the **desktop app** the microphone is the only browser permission that is
ever allowed, for audio only, and only while the switch is on. macOS asks once
for the microphone, by the app's name.

## Having it read to you

Each reply has a speaker at its end: press it to hear the reply, press it again
to stop. The panel's header has a speaker too, with your own choices:

- **Read replies aloud**: each reply is read as it arrives. Off until you
  switch it on.
- **Speed**, and a **voice** where your browser has several for your language.

Your choices are kept with your account, so they are the same on your other
devices. The reading is done by your browser's own voice: nothing is sent
anywhere for it.

- It reads what the assistant **said**. For a draft or a change it adds one
  short line ("There is a draft for you to look at."); it never reads the
  draft, the table or the list of changes itself.
- It stops when you press stop, press Escape, send a new message, close the
  panel, or open the microphone.
- It never starts by itself when a page loads: only replies that arrive while
  the panel is open are read.
- Where your browser has no voice for your language, there is no speaker.
- Confirming a change is always a click. Nothing is confirmed by voice.

An administrator can switch reading aloud off for the whole server in
**Settings → AI → Voice**.

## What it never does

- **It never writes.** The model's last move is a draft. Creating the row is a
  separate action you take, behind a confirmation.
- **It never sends anything to your customers.** *Send test email* goes to your
  own address and nowhere else.
- **It never publishes.** A saved draft is a draft: an email template arrives
  disabled, a report arrives with status `draft`.
- **It never changes existing rows.** A draft changes no customer record, and
  the window says so.

## Permission, and who has it

The assistant is gated by a system permission, seeded on a fresh install to
**Super Admin** and **Admin** — not to Editor or Viewer. Opening it sends your
documents, and (with the switch on) rows you can read, to a third-party model;
withholding that from a role is a decision an operator has to be able to make.
Grant or revoke it on **Admin → Roles**.

Saving is a **second** permission — the same one the page's own Save button
needs, which on a stock install only Super Admin holds. So a role that can
draft but cannot save is the ordinary case, not an edge:

> Your role can look, draft and preview here, but not save.

Everything still works — questions, drafts, previews, and (in an editor) putting
a draft straight onto the screen so you can save it yourself. Only the buttons
that write are locked, and they say why.

## The trail

Every action that changes something writes an audit row, so *who asked for this
draft, and who saved it* is answerable months later. The window says so in its
footer. Reading is not audited; saving, sending a test and adding a language
variation are.

Each conversation is stored as a session with its turns, and swept away on the
retention schedule you set for the server.

## You need a provider

The assistant uses the same AI provider Adminium's schema enrichment uses —
configure one in **Settings → AI**. There is no bring-your-own copy-paste path
here: a conversation is many round trips, and pasting each one is not a
workflow anybody would want. [LLM assist](/guides/llm-assist/) covers the
enrichment paths, where BYO **is** a first-class option.

## When it will not open

| What you see | What it means | What fixes it |
|---|---|---|
| *No AI provider is configured yet.* | Nobody has set one up on this instance. | An administrator configures one in **Settings → AI**. |
| *Outbound network features are off on this instance.* | This install is air-gapped, or outbound calls are switched off. | A change to the instance's configuration — the assistant needs to reach a provider. |
| *You do not have permission to use …* | Your role does not hold the assistant permission. | Whoever manages roles grants it on **Admin → Roles**. |

## Naming it

**Settings → AI** also decides what the assistant is called. The name shows on
the Ask button and throughout the window. It is per instance, so a server
can call it whatever suits the people using it.

The reasoning behind the shape of all this is on
[the assistant proposes, a person saves](/anatomy/decisions/assistant-proposes/).
