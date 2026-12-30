---
title: Run memberships
description: Switch on the memberships an app sells, choose what happens when a renewal fails, set trials and upgrades, add the webhook events Stripe and PayPal need, check your Stripe settings, look after members from their panel, give refunds, end every membership, and try it all with test memberships.
---

From Adminium 0.4.0-rc.13. The upgrade at once from the member panel came in 0.4.0-rc.14.

An app that sells memberships (Bookings, for example) lets its customers join a plan and pay for it
every period: on the Stripe or PayPal page, charged by that service each period, or by a pay link
before each renewal. You decide the rules: what happens when a renewal fails, whether there are free
trials, whether members may upgrade at once.

How an app declares its memberships is in [Sell memberships from your app](/guides/memberships/).

## Who the seller is

**Your business is the seller.** You open your own Stripe or PayPal account, you set your plans and
prices in the app, and you are responsible for the memberships you sell, for your members' questions
about them, and for the texts your members agree to.

Adminium is software you run. It holds no payment account and no money, keeps no card, and charges
nothing. Stripe or PayPal charges your member each period, retries a failed charge, and keeps their
card or PayPal account. Adminium listens, writes each paid period into the app's tables, and decides
from that who has what the plan gives. This page is not legal advice: check what applies to your
business.

## What you need

- Everything [Take payments](/guides/take-payments/#what-you-need) needs: a server customers can
  reach on `https`, a payment add-on (**Card payments** for Stripe, **Wallet payments** for PayPal)
  switched live, and a person with **Set up payments**.
- For memberships paid by Stripe or PayPal: the add-on release that takes memberships (add-ons
  1.0.46 or later), and the extra permissions and webhook events below.
- An installed app that sells memberships, and its plans written in its plans table.
- Your legal texts, the withdrawal information among them, in **Admin → Legal texts**
  ([Legal texts](/guides/legal-texts/)).

## Who may do what

| Permission | What it allows |
|---|---|
| **Set up payments** | Everything on **Admin → Payments → Memberships**: switching memberships on and off, every setting, ending trials early, ending every membership. On a member: everything the front desk may, and cancel now, an upgrade at once, moving to the plan's new price, ending a trial early, the test panel. |
| **See payment activity** | Reads the Memberships tab and members' panels. |
| **Give refunds** | Refunds a period from a member's panel. |
| The app's members right (the app gives it to a role, such as Bookings' front desk) | Opens the panel of a member whose row they can read. Pause and resume, cancel at the end of the period and undo it, change the plan at the next renewal, take a desk payment. |

Every action is a signed-in person's, never an API key's, and is kept in the audit log.

## Switch memberships on

Open **Admin → Payments → Memberships**. Each installed app that sells memberships has a card,
with counts of current members, trials, past due, lapsed, paused, ending, sign-ups open and those
that need a look. Memberships arrive switched off, with nothing chosen.

1. Choose **When a renewal fails** (below). There is no preset, and memberships cannot be switched
   on before you choose.
2. Choose the **Ways to renew**: **Automatically, by Stripe or PayPal** (the member's card or PayPal
   account is charged each period), **Pay link** (for members who want no automatic charge: they get
   a link before the period ends), or both.
3. For pay links, **Send the pay link** so many days before the period ends (1 to 60; a week until
   you set it). The same days set when the app's renewal reminder goes out. A member on a plan that
   renews a year or more at a time hears of the renewal at least 30 days ahead, whatever you set.
4. Choose **What members may do**: upgrades at once, free trials, and whether trials need a card.
5. **Switch on**. The app now offers its plans, and its membership payments are switched on with it.

With no payment service connected yet you can still switch memberships on and try them as a customer
in test mode. Nobody joins for real until Stripe or PayPal is live.

A setting changes only what comes next: members already running keep what they joined with.

### Switching off

While any member still pays through Stripe or PayPal, switching off is refused: end every membership
at the end of its period first ([below](#end-every-membership)), so nobody loses a paid day. While
memberships are off nobody new can join, and members already paying keep their access until their
memberships end.

Switching off the app's payments in **Payments → Apps**, or stopping new payments at the service,
stops new sign-ups too. Members who already have access keep it.

## When a renewal fails

A card is declined, a bank refuses a debit. Stripe and PayPal try again for a while. You choose what
the member has meanwhile:

| Rule | The member |
|---|---|
| **Lock at once** | loses access the moment a renewal fails. |
| **Give a grace period** | keeps access for the days you set (1 to 30) while Stripe or PayPal tries again. |
| **Until Stripe or PayPal gives up** | keeps access while the service retries, for at most 30 days. |

With **Until Stripe or PayPal gives up**, also set the **Grace for members who renew by pay link**:
nobody retries a pay link, so you say how long those members keep access.

- **A failed first charge after a trial always locks**, whatever the rule: that member never paid.
- **A change applies to the next failure**, not to members already past due: the rule in force when
  a renewal failed is kept on the membership.
- Once memberships are on, a rule is always chosen: you can change it, never empty it.

A member is **past due** from the first failure the service reports, never from the date alone: a
renewal on its way (a card charged an hour after the invoice, a bank debit confirmed days later)
keeps them current for three days past the end of their paid period, and fourteen while a bank
debit is processing. When the service gives up, the membership is **lapsed**: no access, and it
comes back as soon as the member pays.

A pay-link member whose period is still unpaid at the end of the paid period is past due under the
same rule, and the membership ends once the grace has passed (under **Lock at once**, after 30 days
in which a late payment still counts).

How long Stripe retries, and what it does after the last retry, is set in your Stripe account
([below](#stripe-settings-to-check)).

## Upgrades at once

**Members may upgrade at once and pay the difference** lets a member move to a dearer plan of the
same period and currency now, paying the new price less the old for the time left of the period
they paid for, rounded down. They see the figure before they confirm.

- On Stripe the difference is charged at once. When the bank asks the member to confirm the charge,
  a page at Stripe asks them; until they do, the old plan stays.
- On PayPal a change of what a member pays applies from the next period: an upgrade waits for the
  renewal, and the member approves it at PayPal.
- A pay-link member gets the difference as a period due now, with its pay link. From the member's
  panel, whoever may set up payments can upgrade a pay-link member at once too, after reading what
  it makes due.

Downgrades, changes of period or currency, and every change while this is off, take effect at the
next renewal. The old plan stays in force until the next period is paid.

## Trials

A plan offers a free trial when its row in the app has trial days. Your switches:

- **New free trials**: on or off at any moment. It reaches new sign-ups at once; trials already
  running continue.
- **Trials need a card**: on, the member gives a card first and the first charge is taken when the
  trial ends. Off, the member chooses a trial with or without a card.
- **Credits during a free trial**: off until you switch it on. On, a trial without a card gives the
  plan's credits (classes, visits) for the trial's days. The switch is greyed out when the app gives
  no credits during a trial.

One person gets one free trial per app, counted by their address. A trial with a card shorter than
two days charges at once: Stripe refuses a first charge closer than that.

A trial without a card is held by Adminium alone: nothing exists at Stripe or PayPal until the member
joins. The app emails them (Bookings does so three days before it ends and on its last day), with
a sign-in link to their membership page, never a link that joins by itself. A member who joins in the last two days of the trial starts paying that day.

**End trials without a card early…** ends every such trial on a date you choose, at least three days
from today. Each member is emailed the new date, with a way to stay, by the app's own mail. Every payment manager and the
Super Admin are told, and you can undo it until that date. One member's trial can be ended early
from their panel the same way.

## The webhook events each service needs

Memberships use the same webhook address and signing secret as your payments, one per mode. Add
these events to the endpoint you made for payments, in test and in live. The **Test webhook** and
**Live webhook** cards on the Setup tab list the payment events only: add these as well by hand.

**Stripe** (Card payments), besides the payment events already ticked:

- `invoice.paid`, `invoice.payment_failed`, `invoice.payment_action_required`,
  `invoice.finalization_failed`
- `customer.subscription.created`, `customer.subscription.updated`,
  `customer.subscription.deleted`, `customer.subscription.paused`,
  `customer.subscription.resumed`, `customer.subscription.pending_update_applied`,
  `customer.subscription.pending_update_expired`
- `setup_intent.setup_failed`

Adminium needs no other event: leave `invoice.created` and "all events" unticked.

**PayPal** (Wallet payments), besides the payment events already ticked:

- the seven events under Subscriptions: `BILLING.SUBSCRIPTION.CREATED`,
  `BILLING.SUBSCRIPTION.ACTIVATED`, `BILLING.SUBSCRIPTION.UPDATED`, `BILLING.SUBSCRIPTION.EXPIRED`,
  `BILLING.SUBSCRIPTION.CANCELLED`, `BILLING.SUBSCRIPTION.SUSPENDED`,
  `BILLING.SUBSCRIPTION.PAYMENT.FAILED`
- `PAYMENT.SALE.COMPLETED`, `PAYMENT.SALE.DENIED`, `PAYMENT.SALE.PENDING`,
  `PAYMENT.SALE.REFUNDED`, `PAYMENT.SALE.REVERSED`

A missed event is not lost: Adminium also asks the service, hourly while a membership is signing up
or past due and daily while any is live. A webhook that stays silent while renewals were due is
reported to the payment managers.

## Stripe settings to check

**The key.** A restricted key made by hand needs six more permissions for memberships, each marked
"memberships only" on the setup card: Customers, Products, Prices, Subscriptions, Invoices and
Customer portal, all write. A key made with your own Stripe App gets them from the app template.

**The card page (customer portal).** A member changes their card on a page at Stripe. Adminium makes
that page's settings itself (the card and past invoices, nothing else). Your account's **default**
portal settings are yours: turn off cancelling, changing subscriptions and the portal's login link
there, or a member could change their membership on a page Adminium does not send them to.

**Emails.** The app's payable sends one receipt per period. Turn off the emails Stripe sends for
successful payments, or members get two receipts. If your app sends its own mails about upcoming
renewals and failed payments (Bookings does), turn off those at Stripe too.

**Failed payments.** At Stripe, under Billing settings for failed payments, choose how often Stripe
retries and what it does after the last retry. **Mark the subscription as unpaid** makes the
membership lapsed: the member can come back by paying. **Cancel the subscription** ends it.

**Coupons and dashboard changes.** The join page offers no discount codes and no change of quantity.
A change made in the Stripe dashboard is read back, never ignored: a discount, a price that is not
one of the app's plans, or a subscription reshaped in a way Adminium never makes, flags the
membership as needing a look, and a discount or a reshaped subscription holds the member's access
until someone looks.

## PayPal: what is different

- The REST app needs **Subscriptions**. The add-on's check says so when it may not use them.
- PayPal ends a membership only at once, and it cannot be taken back. When a member cancels,
  Adminium tells PayPal straight away, so nothing more is charged, and keeps the days already paid
  for. The mails to the member say it cannot be taken back. A member bound by a minimum term is
  charged to its end, and PayPal is told then.
- **Before Adminium 0.4.7** such a cancel did not reach PayPal, and the member went on being charged.
  Within an hour of the update Adminium finds those memberships and cancels them for good. It refunds
  nothing by itself: it tells the payment managers how many members were charged after the end they
  had asked for, and marks each "needs a look".
- A change of what a member pays waits for them to approve it at PayPal, and applies from their next
  period. Until they approve, they keep their price.
- PayPal has no card page: a member changes how they pay in their PayPal account.
- A join page lasts a day. If a member approves an older or a later page anyway, the extra
  subscription is cancelled, what it took is refunded in full, and the membership is flagged for you.

## Fees

Adminium takes no fee. Stripe charges its card fees on each period, and Stripe Billing adds a share
of what members pay (0.7% at the time of writing), charged by Stripe to your account; Admin says so
on the card when Stripe is connected. PayPal charges its usual fees on each payment. Check your own
Stripe and PayPal pricing.

## Looking after members

The **Needs a look** list on the card shows memberships Adminium will not guess about, with the
reason: a subscription that is not the one the member signed up for, a discount, a change made at
the service, a price or an amount that differs from the member's, a period marked paid with no money,
a second subscription that was cancelled and refunded, or a person who deleted their own details and
is still charged. The first three hold the member's access
until someone looks.

**Before Adminium 0.4.10** a person could delete their own details while they paid for a membership,
their own or a child's. That signed them out for good, and the payment service went on charging
them. Within an hour of the update Adminium looks once for those it can be certain of, marks each
"needs a look", and tells the payment managers how many there are. It cancels and refunds nothing by
itself: cancel each one, and give back what was charged since they deleted their details. The activity
log has the day. A delete older than the activity log is kept (a year, unless you changed it) cannot
be found.

Open a member from the list, or from the member's record in the app: the **member panel** shows
the status, plan, next plan, paid through, next renewal, how they pay, and every period with its
payment, why a charge failed, and any dispute. Its actions, by right:

| Action | What it does |
|---|---|
| **Pause** | From the end of the period the member paid for: they keep access until then, and nothing is charged until you resume. Only an active, paid membership. |
| **Resume** | A pause not begun yet is taken back: the membership renews on its old day and nothing is charged now. A pause that has begun starts a new paid period today, charged at once (a pay-link member gets it due). |
| **Cancel at the end of the period** / **Undo the cancel** | As the member can. A cancel takes effect at the later of the end of the paid period and the plan's minimum term. |
| **Change plan at renewal** | Books another plan from the next renewal. At a service where the member must approve such a change (PayPal), nothing is booked: ask them to change the plan on their membership page. |
| **Take a desk payment** | Records a pay-link member's period due as paid by card terminal, cash or bank transfer, with a reference. |
| **Cancel now** | Ends the membership now. When the period running now was paid online, the refund of its unused part is filled in for you; change it or refund nothing. Where the payment service refuses the refund, it is owed: see [A refund the service refuses](#a-refund-the-service-refuses). |
| **Upgrade now** | A pay-link member, while upgrades at once are on: shows what it makes due, then writes the difference due. |
| **Move to the plan's new price** | The member is emailed today with a link to cancel. A dearer price starts at their first renewal at least 30 days later; a cheaper one at the next. On PayPal it starts once the member has approved it there. |
| **End this trial early** | A trial without a card, on a date at least three days away. |
| **Refund a period** | Through the refund flow, by the period's payment (below). |

### A new price

Changing a plan's price in the app reaches new members at once. Members already on the plan keep the
price they joined at until you move each of them with **Move to the plan's new price**.

The member's panel shows the day the new price starts. Until a period at the new price is paid, the
member's price stays the old one there, because that is what they pay. Stripe and PayPal are given
the new price three days before the renewal. A bank debit is made longer ahead, so that service gets
it as many days earlier as it asks for (from Adminium 0.4.14). It never reaches a renewal before the
day the member was told. When a debit was already made at the old price, that period costs the old
price and the day moves on to the next renewal.

## Refunds and disputes

A period's payment is a payment like any other: refund it from the member's panel (or from
**Payments → Activity**) as in [Take payments](/guides/take-payments/#refunds).

- **A full refund** of a period means that period paid for nothing: the paid time shrinks by it, and
  what the period gave (Bookings' classes) is taken back. A partial refund, a goodwill gesture,
  changes nothing else.
- **A dispute** only flags the period while it is open; the member keeps their time while it may
  still be won. A lost dispute counts as a full refund.
- **A withdrawal**: within 14 days of joining a member may withdraw from their membership page. It
  ends now and is refunded in full, or for the unused part when they asked to start before the
  withdrawal period ended. Their joining fee and an upgrade's difference are refunded too. It shows
  as "Withdrawal by the member". In an app that keeps its refunds as rows of its own, Adminium writes
  the app's refund row for it, so the app's books say so.
  The 14 days run on after **Cancel now**, and after a cancel of the member's own (from Adminium 0.4.14):
  the member may still withdraw on their page, and gets what the withdrawal gives by the day the
  membership ended, less what you refunded since. What they paid at the desk you give back by hand:
  whoever manages payments is told how much, by when.
- **A withdrawal by letter, or through the app's form that works without signing in**, is yours to carry
  out: end the membership with **Cancel now** if it still runs, and refund the payment in **Payments ›
  Activity**. It counts within the 14 days, also when the membership has ended already.
- **Cancel now** offers the unused part of the period running now, as above.

### A refund the service refuses

A payment service can refuse a refund, at once or days after it was asked. A bank debit, for one, may
be given back only some days after it was taken. The money is then owed to the member (from Adminium
0.4.14):

- You read it as you end the membership, with the service's own reason, such as the day to try again
  from. Everyone who manages payments is told.
- The payment is marked "Refund owed" in **Admin → Payments → Activity**, with the sum and the reason.
  Refund it there again later, which clears the mark, or pay it another way and mark it as checked.
- The mail about the end tells the member that the refund is owed, not that it is on its way.
- What you mark as checked counts as paid. Should more become owed later, only the rest is asked for.

Before Adminium sends money back by itself, it asks the payment service what was given back of that payment
already, in the service's own dashboard too. Nothing is sent, and everyone who manages payments is told the sum
and looks at the payment service first:

- where the service cannot say, and your server was stopped before it sent the refund, or the money became
  owed a while ago;
- where the service names a refund that Adminium has not heard of, for nothing says what it was for.

Every refund you make after you ended the membership counts towards what it owes, also while Adminium's own is
still on its way. Should that one fail, only the rest is owed.

### A refund while the bank holds a dispute

While a dispute on the payment is open, no refund can be sent (from Adminium 0.4.14). A membership that
ends meanwhile, by a withdrawal, a notice or **Cancel now**, owes its refund all the same:

- Everyone who manages payments is told once: the sum, the day it is due by law where there is one, and
  that the payment is disputed. They are told again shortly before that day if the dispute is still open.
- **Do not pay it another way.** The bank may give the same money back, and the member would have it twice.
- There are two ways out. Answer the dispute: if it is won, Adminium sends the refund by itself. Or accept
  it at the payment service: the bank gives the money back, and what it gave is no longer owed. Should a
  lost dispute be won after all, the refund is owed again, and you are told or it is sent, as before.
- **Activity** shows the refund owed beside the dispute. Marking the dispute as checked leaves the refund
  owed.
- The member's mail says that the refund waits for the bank's decision, and names no day.

When the payment service refuses something else you do to a member, such as a change of plan, whoever
manages payments reads its reason on screen. The front desk reads only that it could not be done.
The server's log has the reason too, without names, addresses, account numbers and keys.

A refund made in the Stripe or PayPal dashboard is read back and recorded too.

## The right of withdrawal and your texts

When a member joins, the app shows your terms and withdrawal information and records the version
they accepted, when, and whether they asked to start before the withdrawal period ends. Write those
texts in **Admin → Legal texts** ([Legal texts](/guides/legal-texts/)). They are yours: Adminium
keeps and shows them, and does not check what they say.

Members can always cancel without signing in, through the app's cancel form. Each gets a receipt at
once. A form that matches no membership by itself is passed to the payment managers to look up and
answer.

The card warns of an active plan whose minimum term binds members for longer than 24 months: in
Germany a consumer membership may bind for 24 months at most.

## End every membership

**End every membership at the end of its period…** cancels every running membership of the app at
the end of the period each member paid for. Nobody loses a paid day. Each member is emailed by the
app's own mail. Every payment manager and the Super Admin are told once it is done, with how many
memberships end.

If a payment service or a database cannot be reached, Adminium tries again for about an hour. After
that it stops, and the same people are told how many memberships are left. The card then offers **Try
again**, which goes on with the same list. An undo that could not finish works the same way, also
after the last day to take it back.

You choose a day at least three days ahead until which it can be taken back: each membership it
cancelled whose paid time has not run out then renews as before. If memberships are still being
ended, that stops first. The card says when the undo is done.

An undo leaves some to end, and the card and a notice say how many and why:

- the member cancelled by themselves meanwhile, or was erased;
- the membership is paid through PayPal, or was paused and is paid by card: it ended at once at the
  service (its paid days still run), and that cannot be taken back;
- the paid days have run out.

Somebody who joins while memberships are being ended is not on the list. Switching memberships off
counts them and refuses until they end too.

You need this before:

- switching memberships off while members pay through Stripe or PayPal;
- uninstalling the app (refused while any membership lives);
- removing the payment add-on that members pay through (refused while memberships are paid through it).

## Privacy

A member who asks to be forgotten is erased as anyone else is. A running membership is cancelled at
the end of its period, and the member is told, as for any cancel. Its record keeps what it needs
until then, and is emptied once it ends. Periods and payments stay as payment records. A person's
data export lists their memberships and periods, without the service's references.

A payment page they left open is closed at the payment service. PayPal cannot close one: if it is
approved afterwards all the same, Adminium stops the subscription and gives the payment back.

## Test memberships

Walk the whole thing as a customer before you go live. In **Admin → Payments**, **Try {app} as a
customer** turns rehearsal on for you ([Take payments](/guides/take-payments/#try-an-app-as-a-customer)).
A membership you start then is a **test membership**: its rows in the app are your sample data, it
counts only for you while you rehearse, and **Remove sample data** ends it. Live members are never
touched.

A test membership is paid through a payment service whose test key works, or through the demo
service when none has one. Its member panel carries a band, "Test membership", and, for whoever may
set up payments, a **test panel** that moves it on without moving any clock:

- **Move to the next renewal**: the renewal is paid and a new period starts now. For a pay-link
  member, the next period is written due now; for a trial without a card, the trial ends now.
- **Make the next renewal fail**: the test card declines and your failed-renewal rule runs.
- **Make the payment service give up**, after a failure: the membership lapses.
- **Pay what failed**, with a working test card.
- **Cancel at the payment service**, as if the member cancelled there.
- **Open a dispute on the last payment**.

The steps for a card membership work through the demo service only. A test membership in test mode at Stripe
or in the sandbox at PayPal renews on that service's own schedule.

## On a hosted trial

A server run as a free trial for someone else (an operator's trial mode) has payment services
switched off. Memberships cannot be switched on there ("The operator has switched payments off for
this installation, so memberships cannot be switched on."), the app's page offers no way to join,
and test memberships cannot be started either. See
[Run Adminium for other people](/self-hosting/for-other-people/#10-trial-mode-a-trial-for-a-stranger).

## See also

- [Sell memberships from your app](/guides/memberships/): the app author's side.
- [Take payments](/guides/take-payments/): keys, webhooks, pay links, refunds and disputes.
- [Payments on your server](/self-hosting/payments/): the pay address and the webhook address.
- [Legal texts](/guides/legal-texts/).
