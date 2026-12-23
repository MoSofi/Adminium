---
title: Translations on your server
description: Admin › Translations for the people who run a server — every package's words in every language, the editor, locked and legal words, adding a language, who may change words, Fill with AI with its estimate, cap and undo, and Export for Adminium.
---

From Adminium 0.4.0.

**Admin › Translations** (`/studio/translations`) holds every word your server shows, in every language it has:
Adminium's own words, the legal kit's, and the words of each app, add-on and skin. You can change any word there,
fill a language's missing words with AI, and save the words you changed as a file to give back to Adminium.

It is a row in the sidebar, after Legal texts, and **Server settings** links it as **Languages & translations**. The
old address `/settings/translations` opens it too.

For the people who write a package and its `translations/` folder, see [A package's words](/guides/package-words/).

## Who may change words

Two permissions, given on **Settings › Roles**:

- **Edit, import and export translations** opens Admin › Translations: reading and changing words, approving AI
  drafts, Import, Export and Export for Adminium. Without it the place says "You can’t open Translations", and the
  server refuses every read. It is a permission of its own, apart from the server's settings, so a translator can be
  given the words and nothing else. The Super Admin and Admin roles have it, and a role that could change the server's settings before
  this permission existed was given it once, so nobody lost what they could do.
- **Fill translations with AI** shows the Fill with AI buttons. The Super Admin and Admin roles have it.

A third, **Run AI assist**, decides how a fill is paid for (see [the per-role limit](#the-per-role-limit)).
Adding, turning off and deleting a language needs **Manage server settings**.

## Packages and languages

The place has two tabs.

**Packages** is a table: one row per package, one column per language. The rows are grouped as **Core** (Core words,
which are Adminium itself, and Legal words, from the legal kit), **Apps**, **Add-ons**, **Skins** and **Sites**. Each
cell shows the percent written, with AI drafts drawn hatched, and up to four counts: untranslated, English changed,
AI draft and locked. A count of zero is left out. Search the packages by name, or show one kind.

Some rows have no cells, and say why instead:

- **A site** keeps its words in the site itself. Edit them in the Designer, on the page where they show; its page
  here lists only the site's languages. A site is never sent to Adminium.
- **An app with no `translations/` folder**: "This app’s screens can’t be edited yet". Its table, column and page
  names can still be renamed in Admin › Apps. When an update brings a folder, its words show here.
- **An app whose folder doesn't read** names the problem. Its author can check the folder with
  `adminium words check`.
- **An uninstalled package** keeps its edits for 30 days. Install it again before then and they are back where they
  were.

**Languages** lists the server's languages: each in its own name, with its tag, its direction, its plural forms and
how many packages take it. English is the language the packages are written in; an app's or an add-on's English words
can be changed on its own page (see [English](#english)). Each other language has the **Show AI drafts to customers** switch
(see [AI drafts](#ai-drafts)).

Open a package to see its page: its languages, each with its counts and its **Room for edits** ("12 of 48 KB"),
**Open**, and a ⋯ menu. For an app, an **Installs** card lists **Every install** (the words every business shares
unless one has its own) and each install, with how many edits it has and **Copy to every install**. An app's
**E-mails and texts** are counted there and edited where every e-mail and text is.

### English

If your business works in English, an app's or an add-on's English is yours to change like any other language. From
Adminium 0.4.14 its page lists English first, "your wording wins": **Open** it, and each word shows what the package
ships beside your own. **Reset** brings the shipped word back.

- What you change is shown to people reading in English. The other languages keep their own words.
- When an update changes an English word you changed, yours stays and is marked **English changed**.
- English is never filled by AI and has no export: it is the text the other languages are translated from.
- Adminium's own English and the legal kit's are not changed here.

An app shows your words where it asks the server for them. An older app may ask only for other languages; its author
can read [Words people changed](/guides/apps/building-a-side/#words-people-changed).

### Room for edits

Each language has room for a set amount of edits. For the core it is the same for every language. For a package it
is one and a half times the package's largest shipped language, and at least 8 KB. A word that would go past it is
refused.

## The editor

**Open** a language to edit its words. The head names the package and version, the language's tag, its direction
and its plural forms, with **Shipped language** when the package ships that language and **Added here** when it
doesn't.

- **Install**: for an app, **Every install** or one install. Each install keeps its own words: an install's edit
  wins over an every-install edit, which wins over what the app ships.
- **Part**: one part of the package's words, such as Staff screens, Customer screens, Shared or Labels; for the
  core, one of its own word files.
- **Search** looks at the keys, the English and the words in the language. It stops at 500 words; narrow it to see
  the rest.
- The filters, each with its count: **All**, **Untranslated**, **English changed**, **AI draft**, **Locked** and
  **No longer used**.

A row shows the part and key, the English, the word in the language and where it comes from: **Shipped**,
**Every install**, **This install**, **Edited by** a person, **Imported**, **AI draft**, **AI · approved by** a
person, **Untranslated** or **No longer used**. Tags say when a word is a **Plural**, **Keyed by its English** (an
app's labels) or a **Screen-reader name**, which may never be empty.

A field saves when you leave it with a changed, non-empty value. Clearing a field puts it back as it was; **Reset**
is how an edit goes. Every word gets the package's own checks (its placeholders, its plural forms, a skin's limits)
before it is saved.

### Plural forms

A plural word has one field per plural form of the language, each named by its form (`one`, `few`, `many`, `other`
…) with sample numbers under it, so you can see which numbers take it. English and German have two forms, Czech
three, Polish four, Arabic six, Chinese one. The fields save together when you leave the group.

### When the English changed

When an update changes the English under one of your edits, your edit is kept and flagged **English changed**: the
old English is shown struck through above the new, and the line says what the package now ships in the language.
Then:

- **Still right** keeps your word for the new English, and clears the flag.
- **Reset to shipped** drops your edit, and the package's own word shows again.

The package page says how many edits sit under changed English.

### Reset, delete and copy to every install

- **Reset** puts the shipped word back. For one install's edit, it goes back to the every-install word or the shipped
  one.
- A word an update dropped is **No longer used**. It waits 90 days, then goes. **Delete now** removes it sooner.
- **Copy to every install** (an install's own edit, or a whole install on the package page) makes that install's
  words every install's. It copies, never moves: the install keeps its edits, and every other install's own edits
  still win on its screens. The dialog says first how many words it copies, in which languages, and how many
  every-install edits they replace. To undo it, reset the every-install words in the editor.

### Import, Export and Copy from…

- **Export** (on the Packages tab, or a language's ⋯ menu) saves one package's words in one language as a file a
  translator can work in. The file holds the words edited on this server, for every install. Nothing leaves the
  server until you send the file.
- **Import** reads such a file into the core's words. One that fails the checks an edit gets is left out. Error
  messages and sign-in words are changed only when you tick "Also change error messages and sign-in words". A
  package's words go back to its author instead, and come back with its next version.
- **Copy from…** (the core's page) gives a language the core's words another language has, as a start for a language
  close to one you have, such as Austrian German from German. Words someone already edited are kept unless you tick
  "Also replace words someone already edited in this language".

## Locked and legal words

Some words are locked: a package's own locked keys, and the legal kit's words, which are the law's wording, checked
for each of the kit's eight languages.

- In a language the package ships, a locked word can't be changed here. **Legal words** in one of the kit's eight
  languages is locked whole: a legal-kit release changes them, and the apps read them from the kit.
- In a language the package doesn't ship, a locked word shows "Not written: needs your typed confirmation", and
  customers see the English until it is written. **Write it…** opens a dialog with the English as the model and a
  checked language beside it. Save stays off until you type the sentence it shows, which says you answer for the
  wording. The audit log keeps your name, the time, the sentence and the words. A legal word is written once, for
  every app that uses it.

Fill with AI never writes a locked word, and Export for Adminium never offers one.

## Adding a language

On the Languages tab, **Add a language** (for whoever holds Manage server settings) opens the languages screen. A new
language takes a language code, the language whose formatting rules it follows for numbers, dates and plurals, its
name in the language itself and in English, its direction and its script. The same screen turns a language off,
which takes it out of every language picker (whoever already uses it keeps it until they choose another), or
deletes it.

A new language starts with nothing written. The Packages tab names it once, in a banner, and every package gets a
column for it. Skins and sites take your languages up to their limit of 16.

## Fill with AI

**Fill with AI** writes a package's untranslated words in one language as **AI drafts**, for a person to read and
approve. It is in the editor's head, in a language's ⋯ menu as **Fill with AI…**, and in the new-language banner. It
is not offered for Legal words, nor for English.

### What it needs

An AI connection. Without one the button stays off, and a banner says "Fill with AI needs an AI connection." with a
link to set one up in **Settings › AI** for whoever may (see [LLM assist](/guides/llm-assist/)). A server that makes
no calls out never fills. Words can still be written by hand, imported or copied from another install.

### The estimate

The dialog says what a fill would do before it starts:

- **What gets written**: the package's parts, with their untranslated words. Untick a part to leave it for another
  run. A line counts what is left alone: locked words, AI drafts waiting for approval and words a person wrote.
- **Connection** and **Model**, for whoever holds Run AI assist. Anyone else fills on the default connection.
- **Terms the AI keeps to**: names to keep as they are, and English words to translate one way.
- **Words**, **Tokens in** (the English, sent as data), **Tokens out** (the answers, plus up to some thinking room
  as far as it is used) and **About**: a price at list price, shown only for the models Adminium lists (Claude Fable
  5.2, Opus 5.5, Sonnet 5.5 and Haiku 5.5), with the day it was the list price. Any other model shows tokens only.
  Your price may differ: a discount, a cloud's own rates or a gateway pays something else.
- The checks: whether the words fit the room left for edits in that language, whether customers will see the
  drafts, and, when the connection is the server's AI allowance, how many tokens it has left.

### The cap

**Stop at** is the most tokens the run may spend. Each call reserves its tokens before it starts, and a batch starts
only while the run has spent less than its cap, so a run passes the cap by one batch at most; the dialog says by
about how much. Whoever holds Run AI assist sets it, from 1,000 to 50,000,000 tokens, starting from a suggestion.
Anyone else gets their role's limit, and can't change it.

### The run

**Start filling** runs it in the background, in small batches. One fill at a time may be under way for a package,
install and language. Each batch shows up in the editor as it finishes, marked AI draft. You can leave the page; the
person who started the run is told in the bell when it ends by itself, as "A fill with AI ended".

- **Pause** stops after the batch in hand. **Resume** goes on where it stopped.
- A run also pauses by itself when it reaches its cap (resume with a higher cap, for whoever holds Run AI assist),
  when the server's AI allowance runs out, or when the room for that language's edits runs out (approve or delete
  words to make room).
- **Cancel run** stops it for good. Its drafts stay.
- When the provider asks to wait, the card says when the next batch starts.

Every word a model writes passes the package's checks and a few more: it has every plural form, and no markup, web
address, e-mail address or number the English doesn't have, and it is at most four times as long as the English. A
word that fails is asked for once more, with what failed. If it fails again it isn't written: it is listed under
**Need you**, with **Use**, **Suggest again** and **Write it**. A word whose answer was cut off, left out or declined
twice is listed under **Failed**, with **Try these again**.

### Approve and undo

An AI draft is approved one by one (**Approve** on its row), by selection, a whole run (**Approve the run**) or all
at once (**Approve all AI drafts**). Approving keeps the word marked as AI, now **AI · approved by** a person.

**Undo the run** stops the run first, so the batch in hand is not written, then removes the drafts it wrote. It
skips the ones a person approved or changed since: they are theirs now. The words it removes are untranslated
again. The tokens the run spent are not given back.

### AI drafts

Staff always see AI drafts; the editor marks each one. Customers see a draft only once a person approves it, or when
**Show AI drafts to customers** is on for that language (Languages tab). Until then they read the English. The
switch is off unless someone turns it on, and its line counts the drafts customers don't see.

### The per-role limit

Someone with Fill translations with AI but not Run AI assist fills on the default connection, and one run may spend
at most their role's limit: 200,000 tokens unless changed. Change it on **Settings › Roles**, under
**AI limit per run (tokens)**, one field per such role, from 1,000 to 50,000,000 tokens, or empty for the default.
Someone in several such roles gets the highest of their limits. A role with Run AI assist has no field: it chooses
its own cap, and its own connection and model.

## Export for Adminium

**Export for Adminium** saves the words you changed as a file you can give back, so a later release of the package
ships them. It is in the editor's head and in a language's ⋯ menu, for the core, apps and add-ons, and not for
English.

**Nothing leaves this server.** You save a file of the ticked words and send it yourself.

### What is offered

Only words that differ from what the package ships, written for every install. These are never offered, and the page
counts each kind:

- locked words, and every legal word;
- your own names for tables, columns and pages;
- e-mail and text-message words, which belong to your templates;
- words one install keeps for itself;
- words an app wrote for this server while it was set up;
- sites, whose words are your business's own.

A skin's words, a site's and the legal kit's never go back.

### The ticks

Each offered word has a tick. Most start ticked; these start unticked, and the page says why:

- **Flagged**: the word holds something the English doesn't, marked in the text: your business's name (or the legal
  name the server uses), the name of a user on this server, an e-mail address, a web address, a price or a phone
  number.
- **Imported** words: tick one only if you wrote it.
- **AI drafts** nobody approved. Approve them first, or tick them yourself: a ticked draft goes in the file marked as
  AI.

The counts say how many words differ, how many are ticked, and how many are flagged or imported and unticked.
**Unticked first** puts those at the top.

**I speak Polish fluently** (with your language's name) is a tick of its own, carried in the file. Accepted words are marked `contributed`
whatever it says; they become `reviewed` only when a second speaker or the pull-request review signs them off.

### The file

**Save the file** saves `<package>-<version>.<language>.adminium-words.json` in your downloads. It holds the package,
its version, the language, the fluent tick and each ticked word with the English it was written against and
where it came from (a person, AI, an import, or a word accepted before). It names no server, install, business
or person. The page then shows the file's first words.

To send it today, write it into a checkout of the package's repository, then open a pull request there, signed off
as its `TRANSLATING.md` says:

```
adminium words accept adminium-0.4.0.pl-PL.adminium-words.json --repo .
```

It writes only words the repository still has, and never overwrites a reviewed word without showing both Englishes
and both words (see [`words accept`](/reference/cli/#words-accept)). Later, the server will be able to send the same
file for you, once adminium.dev takes translations.
