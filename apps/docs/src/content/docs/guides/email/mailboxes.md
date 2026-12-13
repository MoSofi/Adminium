---
title: Mailboxes
description: Let Adminium read a mailbox, over IMAP or by signing in with Microsoft or Google through an app you register yourself, and send this server's mail through the same app with no password.
---

A **mailbox** is an address whose incoming mail Adminium reads and hands to
one app, such as a help desk. Connect one under **Settings → Mailboxes**.
Reading is read only: nothing in the mailbox is moved, marked or deleted.
Mail is read from the moment the mailbox is connected; what is already in
it stays there.

There are three ways in:

- **Mailbox login (IMAP)** — any mailbox with IMAP, with its address and a
  password or app password. Works everywhere, the desktop app included.
- **Sign in with Microsoft** — Microsoft 365 and Outlook.com, with no
  password stored.
- **Sign in with Google** — Google Workspace. A personal Gmail account is
  simpler over Mailbox login with an app password.

Adminium checks every mailbox once a minute. A mailbox never reads more than
500 messages in one check; the rest come in the next minute.

## Signing in with Microsoft or Google

Signing in goes through **an app you register in your own Microsoft tenant
or Google Cloud project**. You do it once, and every mailbox of that kind can
use it. Adminium the company hosts nothing for it and never sees your mail:
the sign-in goes from your server to Microsoft or Google and back.

### The return address

Microsoft and Google send you back to your server after you sign in, to:

```
https://<your server>/api/v1/mailboxes/sign-in/callback
```

The **Sign in with …** dialog shows the exact address to paste, built from
the server's public address (**Settings → General**). It works only when that
address is:

- `https` on a name, like `https://admin.example.com`, or
- this computer: `http://localhost:<port>` or `http://127.0.0.1:<port>`.

Plain `http` on a name, or a raw IP address, is refused by both. Google also
refuses a name only your network knows (no dot, or ending in `.local`,
`.lan`, `.internal` or `.home.arpa`). The dialog says which applies and stops
before you register anything.

### Registering a Microsoft app

1. In the [Microsoft Entra admin center](https://entra.microsoft.com), open
   **App registrations** and choose **New registration**.
2. Give it a name you will recognise; people see it when they sign in.
3. **Supported account types**:
   - for Microsoft 365, *Accounts in this organizational directory only*;
   - for an Outlook.com or Hotmail mailbox, *Personal Microsoft accounts only*.
4. **Redirect URI**: choose **Web** and paste the return address exactly.
5. Under **API permissions**, add these Microsoft Graph *delegated*
   permissions: `Mail.Read`, `offline_access`, `User.Read`. Add
   `Mail.Read.Shared` too if you will read a shared mailbox, and `Mail.Send`
   if this server's own mail is to go out through a sign-in.
6. Under **Certificates & secrets**, create a client secret and copy its
   **Value** (not the Secret ID). Microsoft shows it once. Note when it
   ends: paste a new one in Adminium before then, or reading stops.

In Adminium, choose *Work or school* or *Personal*, and paste the
**Application (client) ID**, for work also the **Directory (tenant) ID**
(both on the app's Overview page), and the secret. The secret is saved
encrypted and never shown again; the dialog offers **Replace** instead.

### Registering a Google app

1. In [Google Cloud console](https://console.cloud.google.com), create a
   project.
2. Under **APIs & Services**, enable the **Gmail API**.
3. Open **Google Auth platform** and set up the consent screen. For
   **Audience**:
   - **Internal** — only people in your Google Workspace organisation. No
     Google review is needed, and sign-ins last.
   - **External** — any Google account. While the app's publishing status is
     *Testing*, Google ends every sign-in after **7 days**, and Adminium says
     when. Reading mail with an external app in production needs Google's
     review.
4. Under **Data access**, add the scope
   `https://www.googleapis.com/auth/gmail.readonly`, and
   `https://www.googleapis.com/auth/gmail.send` if this server's own mail is
   to go out through a sign-in.
5. Under **Clients**, create an OAuth client of type **Web application** and
   add the return address as an authorized redirect URI.
6. Paste the **Client ID** and **Client secret** into Adminium.

### Signing in

Type the mailbox's address and choose **Sign in with Microsoft** or **Sign in
with Google**. The provider's page opens in a new tab (in the desktop app, in
your browser); sign in and accept. The dialog updates by itself.

The account you sign in as must be the address you typed. Signing in as
someone else connects nothing and says so.

**A shared mailbox (Microsoft 365).** Choose *A shared mailbox* before signing
in, and sign in as yourself. You need *Full Access* to that mailbox in
Exchange. Adminium reads it with your sign-in, so it stops if you leave or
lose that access: someone else can sign in again later.

What Adminium asks for is read only: `Mail.Read` (or `Mail.Read.Shared` for
a shared mailbox), `offline_access` to keep the access, and `User.Read` to
know who signed in; with Google, `gmail.readonly`. It cannot send, move or
delete anything with it. Only the inbox is read.

### When a sign-in ends

A sign-in ends when the password changes, an admin revokes it, the client
secret expires, or Google's 7 days pass. Adminium tells the people who
manage settings at once, naming the account. Nothing is lost: mail waits in
the mailbox. Open the mailbox and choose **Sign in again**, as the same
account; another account is another mailbox.

If the provider forgets where reading stood (it does after a long pause),
Adminium reads the inbox again from an hour before the last mail it read,
and stores nothing twice. When more than 500 messages would come in that way,
it stops and asks someone to bring them in or start from now.

## Sending through a sign-in

This server's own mail (password resets, invitations, receipts, and every
app's mail) can go out through a Microsoft or Google sign-in instead of an SMTP
password. In **Studio → Settings → Email**, choose **Sign in with Microsoft**
or **Sign in with Google**, and sign in as the account mail is to go out as.

It uses the same app as your mailboxes, with one more permission: `Mail.Send`
at Microsoft, `gmail.send` at Google (see the registration steps above). It is
a sign-in of its own, asked for separately: it may only send, never read, and
a mailbox's sign-in may never send.

Mail goes out through each provider's own API, Microsoft Graph `sendMail` and
the Gmail API, not SMTP:

- At Microsoft, a tenant or a single mailbox can switch SMTP AUTH off, and an
  OAuth sign-in does not get past that switch. Graph needs only `Mail.Send`.
- Gmail over SMTP takes only the `https://mail.google.com/` permission, which
  can also read, change and delete every mail. The API sends with `gmail.send`.

The message is the one SMTP would carry, headers, signature and attachments
included. The From address is the account that signed in, with the display
name you had. Microsoft takes a message of up to about 3 MB this way, Gmail up
to 35 MB; a larger one is refused with that reason.

When the sign-in ends (the password changes, an admin revokes it, the client
secret expires, or Google's 7 days pass for an app in *Testing*), mail stops
going out. The people who manage settings are told in Adminium, not by mail,
and the card says so: choose **Sign in again**. Mail that could not go is tried
again for a while.

To go back to a password, choose **Use a mail server and password instead**
and save the mail server. The sign-in is then forgotten.

## Sender checks

Anyone can type any address into the From line of a mail. The mail server that
receives a mail can check it against the sender domain's DMARC record and
writes what it found into an `Authentication-Results` header. A sender can
write that same header into their own mail, so Adminium believes it only under
the name of the server that received this mailbox's mail. A mail is then:

- **confirmed**, when that server's DMARC check passed for the From domain;
- **not confirmed**, when it failed, or the From cannot be read as exactly one
  address;
- **not known**, for anything else: no check, no DMARC record, a second copy
  of the header under the same name, or a mailbox whose server is not known.

What the app that reads the mailbox does with each is up to that app. A
mailbox's page shows whose checks apply under **Sender checks**:

- **Mailbox login (IMAP)** — learnt from **Send a test**. That test mail left
  this server with no such header, so the topmost one it arrives with is the
  mailbox server's own. Until a test has arrived, no sender is confirmed. A
  server that adds no check, or no DMARC verdict, confirms no sender either.
  Pointing the mailbox at another server forgets the name; send a test again.
- **Sign in with Google** — Gmail's own checks, written as `mx.google.com`.
- **Sign in with Microsoft** — Microsoft 365's own checks. Microsoft writes
  them with no server name, so they are believed only on mail that Exchange
  marked as coming from outside your organisation
  (`X-MS-Exchange-Organization-AuthAs: Anonymous`). Exchange removes that
  header from any mail that arrives with it. Mail from inside your
  organisation is not known.

A mailbox at Microsoft 365 read over IMAP has no server name to learn, so its
senders are not confirmed; sign in with Microsoft instead.
