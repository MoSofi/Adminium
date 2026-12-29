// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "Balance due",
    "paid": "Paid",
    "paidInFull": "Paid in full",
    "copyLink": "Copy pay link",
    "emailLink": "Email pay link",
    "record": "Record a payment",
    "revoke": "Revoke",
    "test": "Test",
    "refunded": "Refunded",
    "linkLine": "Pay link made {made} · works until {until}",
    "waitingWith": "Payment by {way} started {date} · waiting for the bank",
    "waitingPlain": "An online payment started {date} · waiting for the bank",
    "recordedBy": "recorded by {name}",
    "online": "Online payment ({service})",
    "listLabel": "Payments on this record",
    "notice": {
      "draft": "Send the invoice first. A payment can only be recorded against a sent invoice.",
      "private": "Customers cannot reach this server, so pay links are off. You can still record payments.",
      "noAddress": "This server has no public address yet, so pay links are off. Set it as “Address in email links” in Senders. You can still record payments.",
      "update": "This invoice table needs its app's update to take online payments.",
      "voided": "This invoice was voided. No payment can be taken.",
      "noCurrency": "This record has no currency, so no payment can be recorded.",
      "unclear": "The amount of this record is not exact in its currency, so no payment can be recorded.",
      "notPayable": "This record cannot take a payment right now."
    },
    "by": {
      "bank-transfer": "by bank transfer",
      "cash": "in cash",
      "card": "by card on our own terminal",
      "cheque": "by cheque",
      "other": "another way",
      "online": "online"
    },
    "toast": {
      "copied": "Pay link copied.",
      "replaced": "A new pay link replaces the one made on {date}.",
      "revoked": "Pay link revoked. The old address no longer works.",
      "recorded": "Payment of {amount} recorded.",
      "copyFailed": "The pay link is made, but this browser would not copy it: {url}",
      "failed": "That did not work: {message}",
      "emailed": "The pay link is on its way to {to}.",
      "refundRequested": "Refund of {amount} requested.",
      "refundFailed": "The refund of {amount} failed: {reason}"
    },
    "moreFor": "More for {ref}",
    "menu": {
      "refund": "Refund…"
    },
    "why": {
      "pending": "This payment is still waiting for the bank.",
      "full": "This payment is fully refunded.",
      "offline": "This way to pay cannot be refunded online. Refund the customer by hand.",
      "disputed": "This payment is disputed. Answer the dispute in the {service} dashboard first.",
      "notTaken": "No money was taken for this payment."
    },
    "disputed": "Disputed",
    "disputeLine": "Disputed — answer it in the {service} dashboard",
    "disputeNote": "If the dispute is lost, the money goes back to the customer. The invoice is not changed by itself.",
    "disputeClosed": "The dispute was closed. Its outcome is in the {service} dashboard.",
    "needsLook": "Needs a look",
    "demoService": "the demo service",
    "refund": {
      "dispute": "Dispute lost — {amount} returned to the customer",
      "provider": "Refund of {amount} made in the {service} dashboard",
      "staff": "Refund of {amount} made in Adminium",
      "member": "Withdrawal by the member: refund of {amount}",
      "done": "Done",
      "waitingCustomer": "Waiting for the customer",
      "failed": "Failed",
      "failedNext": "Contact the customer and record what you agree.",
      "unanswered": "No answer",
      "unansweredNext": "The payment service never answered, so it may have been made. Look there first.",
      "cancelled": "Cancelled: nothing was refunded",
      "requested": "Requested",
      "written": "Refund of {amount}",
      "disputeWon": "Dispute won — {amount} came back",
      "undone": "Undone",
      "by": "By {person}"
    },
    "partlyRefunded": "Partly refunded",
    "disputeWon": "The dispute was won.",
    "disputeLost": "The dispute was lost. {amount} went back to the customer.",
    "disputeLostPlain": "The dispute was lost. The money went back to the customer."
  },
  "record": {
    "title": "Record a payment",
    "amount": "Amount",
    "way": "Way to pay",
    "wayPh": "Choose a way to pay",
    "ways": {
      "bank-transfer": "Bank transfer",
      "cash": "Cash",
      "card": "Card on our own terminal",
      "cheque": "Cheque",
      "other": "Other",
      "till-receipt": "Till receipt"
    },
    "date": "Date",
    "note": "Note",
    "notePh": "Optional",
    "approval": "Approval code",
    "approvalHelp": "Up to 12 letters and digits.",
    "approvalErr": "Use letters and digits only, up to 12.",
    "last4": "Last four digits",
    "last4Err": "Enter the last four digits only.",
    "receipt": "Receipt number",
    "receiptErr": "Enter the number on the till receipt.",
    "cardNumber": "This looks like a full card number. Never write card numbers here.",
    "amountErr": "Enter an amount above zero.",
    "overDue": "That is more than the {amount} that is due.",
    "dateErr": "The day it was paid cannot be in the future.",
    "pendingWarn": "An online payment is waiting for the bank. Recording another one may take the money twice.",
    "cancel": "Cancel",
    "submit": "Record payment",
    "close": "Close",
    "failed": "The payment was not recorded: {message}"
  },
  "notice": {
    "landed": {
      "title": "Payment received",
      "body": "{amount} for {label}",
      "bodyWith": "{amount} for {label} by {paidWith}"
    },
    "look": {
      "title": "A payment needs a look",
      "titleTest": "A test payment needs a look",
      "notRecorded": "Paid at {provider}, not recorded: {label}",
      "notYet": "Paid at {provider}, not recorded yet: {label}",
      "amount": "Paid at {provider}, not the amount asked: {label}",
      "voided": "Paid at {provider} after it was voided: {label}",
      "mode": "Paid at {provider} in the other mode, not believed: {label}",
      "twice": "Paid twice at {provider}: {label}",
      "missing": "Its recorded payment is no longer there: {label}",
      "refundOwed": "{amount} is owed back for {label}, and nothing sends it by itself. Refund it, or pay it another way.",
      "refundOwedTest": "The refund of {amount} for {label} was not made. It is a test payment: no money is owed.",
      "refundedThere": "Refunded in the {provider} dashboard: {amount} on {label}. Recorded.",
      "refundOwedByHand": "{amount} is owed back for {label}. It was not paid online: give it back by hand.",
      "refundLimitTitle": "A refund was not sent",
      "refundLimit": "The refund of {amount} for {label} was not sent. {paid} was paid online, and {gone} of it went back already, by hand or another way. At most {fits} can still go back. Refund that, or mark it as checked.",
      "refundLimitNone": "The refund of {amount} for {label} was not sent. {paid} was paid online, and {gone} of it went back already, by hand or another way. Nothing more can go back. Look whether the customer has the money, and mark it as checked.",
      "refundLook": "{label} was cancelled, and has changed since or is gone. {amount} of it was paid online, and nothing was sent back. Look whether it is still owed: refund it, or mark it as checked.",
      "refundUnanswered": "The refund of {amount} for {label} was asked of {provider}, and no answer came. It may have been made. Look there first: if the customer has the money, mark the payment as checked. If not, refund it.",
      "refundOwedBy": "{amount} is owed back for {label} by {date}, and nothing sends it by itself. Refund it, or pay it another way.",
      "owedDisputed": "{amount} is owed back for {label}. The payment is disputed: do not pay it another way. Answer the dispute: if it is won, Adminium sends the money by itself. Or accept it at {provider}: then the bank gives the money back, and nothing more is owed.",
      "owedDisputedBy": "{amount} is owed back for {label} by {date}. The payment is disputed: do not pay it another way. Answer the dispute: if it is won, Adminium sends the money by itself. Or accept it at {provider}: then the bank gives the money back, and nothing more is owed.",
      "owedDisputedTest": "The refund of {amount} for {label} waits for a dispute to be decided. It is a test payment: no money is owed.",
      "owedThenDisputed": "{amount} is owed back for {label}, and the payment is disputed. Do not pay it another way while the dispute is open. If it is won, you are told again. If it is lost, the bank gives the money back, and nothing more is owed.",
      "owedDueTitle": "A refund is due soon",
      "owedDue": "{amount} for {label} is to be given back by {date}, and the payment is still disputed. Do not pay it another way: answer the dispute, or accept it at {provider}, and the bank gives the money back.",
      "owedLongTitle": "A dispute is still open",
      "owedLong": "{amount} is still owed back for {label}, and its dispute has been open for {days} days. Look at {provider} how it stands. If it was won, give the refund there. If it was lost, the bank gave the money back, and nothing more is owed.",
      "paidTwiceTitle": "A refund may have been paid twice",
      "paidTwice": "The refund of {amount} for {label} was marked as checked, and then the dispute was lost: the bank gave the customer {back} as well. If you paid the refund another way, both were paid. Ask the customer to return one of them.",
      "paidTwiceTest": "The refund of {amount} for {label} was marked as checked, and then the dispute was lost. It is a test payment: no money was paid."
    },
    "key": {
      "title": "{provider} refused the key",
      "body": "Payments are paused until a working key is saved."
    },
    "webhook": {
      "title": "The {provider} webhook is silent",
      "body": "No event since {date}. Payments are found by asking, more slowly.",
      "bodyNever": "No live event has arrived yet. Payments are found by asking, more slowly."
    },
    "reads": {
      "title": "Adminium checks {provider} less often",
      "body": "It has used half of the reads {provider} allows this month."
    },
    "keysRemoved": {
      "title": "The {provider} keys were removed",
      "body": "By {by}. No payment starts with {provider} until new keys are saved."
    },
    "redirect": {
      "account": "A payment key now belongs to another account",
      "bank": "The bank details for bank transfers changed",
      "payAddress": "The pay address changed",
      "body": "Was {from} · now {to} · by {by}",
      "byTo": "Now {to} · by {by}",
      "byOnly": "By {by}"
    },
    "refundFailed": {
      "title": "Refund failed",
      "titleTest": "Test refund failed",
      "body": "{amount} to {paidWith}",
      "bodyUnanswered": "{amount} to {paidWith}. The payment service never answered, so it may have been made. Look there first."
    },
    "dispute": {
      "title": "Dispute opened",
      "titleTest": "Test dispute opened",
      "body": "{label} · answer by {date}",
      "bodyNoDate": "{label} · answer it in the {provider} dashboard",
      "lostTitle": "Dispute lost",
      "lostTitleTest": "Test dispute lost",
      "lostBody": "{label} · {amount} went back to the customer"
    },
    "appPayablesChanged": {
      "title": "{app} was switched off for payments",
      "body": "Its update changed how its payments are taken. Look at it in Payments and switch it on again."
    },
    "appRecordByWider": {
      "title": "More people can record payments in {app}",
      "body": "Its update changed who may record a payment by hand. Online payments go on as before. Look at who holds which role, if you want fewer people to do it."
    },
    "appMembershipsChanged": {
      "title": "Memberships of {app} were switched off",
      "body": "Its update changed how its memberships are kept. Look at them in Payments and switch them on again."
    },
    "cardTesting": {
      "title": "Payments from your apps are paused",
      "body": "Cards were declined from {count} different addresses within an hour, which looks like someone testing stolen cards. Payments started from your apps' own screens are paused for an hour; pay links you send keep working. You can resume them in Payments."
    },
    "autoRefund": {
      "title": "Refunded automatically",
      "titleTest": "Test payment refunded automatically",
      "body": "{amount} for {label}, after its free cancellation in {app}"
    },
    "memberships": {
      "title": "Memberships need a look",
      "looks": "Memberships of {app} that need a look: {n}.",
      "prices": "Memberships of {app} on a price set at {provider}, not one of its plans: {n}.",
      "pastDue": "Memberships of {app} past due: {n}.",
      "stuck": "Events about memberships that could not be settled: {n}.",
      "chargedAfter": "Memberships of {app} that PayPal went on charging after the member had cancelled: {n}. They are cancelled for good now, and nothing was refunded. See Payments → Memberships, and give back what was charged after each cancellation.",
      "selfDeleted": "Memberships of {app} still being charged after the person who pays deleted their own details: {n}. They can no longer sign in to cancel. Nothing was cancelled or refunded. See Payments → Memberships, cancel each one, and give back what was charged since.",
      "refundOwedTitle": "A refund is owed",
      "refundOwed": "A member of {app} withdrew, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.",
      "refundOwedEnded": "A membership of {app} was ended with a refund, and the payment service did not give {amount} back. Refund it again later in Payments, or pay it another way.",
      "noticeOwed": "A membership of {app} ended by notice, and the payment service did not give {amount} back for the time after it. Pay it another way, by bank transfer for one, by {date}.",
      "noticeByHand": "A membership of {app} ended by notice. {amount} was paid by hand for the time after it: give it back the same way, by {date}.",
      "refusedOwed": "Somebody {app} no longer lets in paid for a membership, and the payment service did not give {amount} back. Pay it another way, by bank transfer for one, by {date}.",
      "turnedAwayTitle": "A membership was turned away",
      "turnedAway": "Somebody {app} no longer lets in paid for a membership. It was not opened, and what they paid goes back by itself.",
      "turnedAwayBefore": "A membership of {app} was stopped before its first payment, because its member is no longer let in. Nothing was charged.",
      "noticeSumTitle": "A refund told to a member has changed",
      "noticeSum": "A member of {app} gave notice and was told {before} goes back on {date}. After a refund made since, it is {amount}. They were told.",
      "pauseFeeOwed": "A pause at {app} was taken back before it began, and the payment service did not give its fee of {amount} back. Pay it another way, by bank transfer for one.",
      "pauseFeeByHand": "A pause at {app} was taken back before it began. Its fee of {amount} was taken by hand: give it back the same way.",
      "endedTalking": "A membership ended here, and its subscription at {provider} still sends news. Check that {provider} stopped charging it.",
      "silent": "Memberships renewed at {provider} and no news came. Renewals are found by asking, more slowly.",
      "putRight": "Member rows of {app} that no longer said what their memberships do, now put right: {n}.",
      "cancelForm": "A cancellation through the cancel form of {app} matched no membership by itself. Look up {name} ({address}), and check with the member at the address on file before acting.",
      "cancelFormSerious": "{name} ({address}) cancelled their membership of {app} for a serious reason: “{reason}”. It ends on {ends} unless you accept the reason and end it sooner. Check with the member at the address on file, then decide it under Payments → Memberships: the member is mailed your decision.",
      "cancelFormSeriousWaiting": "A cancellation of {app} for a serious reason is waiting for the owner’s decision.",
      "cancelLetterSerious": "A cancellation of {app} for a serious reason, received by letter or e-mail, waits for your decision under Payments → Memberships.",
      "turnedAwayTest": "A test membership of {app} was stopped, because its member is no longer let in. No money was paid.",
      "noticeSumTest": "A member with a test membership of {app} gave notice and was told {before} goes back on {date}. After a test refund made since, it is {amount}. No real money goes back.",
      "withdrewByHand": "A member of {app} withdrew. {amount} of what they paid by hand goes back: give it back the same way, by {date}, less what you gave back already.",
      "owedUnsentBy": "{amount} is owed back to a member of {app} by {date}. Adminium did not send it by itself, for some of it may have been given back already. Look at the payment service first, then refund what is missing, or pay it another way.",
      "owedUnsent": "{amount} is owed back to a member of {app}. Adminium did not send it by itself, for some of it may have been given back already. Look at the payment service first, then refund what is missing, or pay it another way.",
      "everyEndedTitle": "Every membership ends",
      "everyEnded": "{app}: every membership ends at the end of its paid period. Memberships: {n}.",
      "everyEndedUntil": "{app}: every membership ends at the end of its paid period. Memberships: {n}. It can be taken back until {date}.",
      "everyUndoneTitle": "Memberships renew again",
      "everyUndone": "{app}: ending every membership was taken back. Memberships that renew as before: {n}.",
      "everyUndoneExcept": "{app}: ending every membership was taken back. Memberships that renew as before: {n}. Left to end: cancelled by the member: {own}; ended at the payment service: {atOnce}; paid days run out: {over}.",
      "everyStoppedTitle": "Some memberships are left",
      "everyStopped": "{app}: ending every membership has stopped after several tries. Memberships still to end: {n}. \"Try again\" in Studio, under Payments, goes on with them.",
      "everyUndoStopped": "{app}: taking back the end of every membership has stopped after several tries. Memberships not taken back yet: {n}. \"Try again\" in Studio, under Payments, goes on with them."
    },
    "serviceSaid": "The payment service said: “{said}”"
  },
  "refund": {
    "step1": "Step 1 of 2",
    "step2": "Step 2 of 2",
    "title": "Refund a payment",
    "close": "Close",
    "amount": "Amount",
    "full": "Full",
    "part": "Part",
    "upTo": "Up to {amount} can be refunded",
    "reason": "Reason",
    "reasons": {
      "requested_by_customer": "Requested by customer",
      "duplicate": "Duplicate",
      "fraudulent": "Fraudulent",
      "other": "Other"
    },
    "note": "Note",
    "notePh": "Optional",
    "goesBack": "Goes back to {paidWith}. Usually 5–10 days.",
    "goesBackPlain": "Goes back the way it was paid. Usually 5–10 days.",
    "cancel": "Cancel",
    "continue": "Continue",
    "question": "Refund {amount} to {paidWith}?",
    "questionPlain": "Refund {amount}?",
    "cantUndo": "This can't be undone.",
    "back": "Back",
    "submit": "Refund",
    "failed": "The refund was not asked: {message}",
    "lost": "No answer came back. Press Refund again: it asks for the same refund, never a second one.",
    "refusal": {
      "inApp": "Refund this payment in its app, where its refunds are kept.",
      "owedGiven": "This refund was given already, or is on its way. Nothing more is owed.",
      "overLimit": "{paid} was paid online, and {gone} of it went back already, by hand or another way. At most {fits} can still go back. Nothing was sent.",
      "overLimitNone": "{paid} was paid online, and {gone} of it went back already, by hand or another way. Nothing more can go back. Nothing was sent.",
      "changed": "Another refund of this payment was made meanwhile. Look at what is left before you give more."
    },
    "given": "Already refunded: {amount} on {day}"
  },
  "member": {
    "action": {
      "cancel": "Cancel at the end of the period",
      "cancelNow": "Cancel now",
      "change": "Change plan at renewal",
      "desk": "Take a desk payment",
      "endTrial": "End this trial early",
      "movePrice": "Move to the plan's new price",
      "pause": "Pause",
      "refund": "Refund a period",
      "resume": "Resume",
      "undoCancel": "Undo the cancel",
      "undoPause": "Undo the pause",
      "upgrade": "Upgrade now",
      "recordCancel": "Record a cancellation by letter or e-mail"
    },
    "back": "Back",
    "cancel": {
      "body": "The membership ends {date}. The member keeps access until {last} and gets an e-mail.",
      "bodyPlain": "The membership ends at the end of the period the member has paid for. The member gets an e-mail.",
      "done": "The membership ends {date}.",
      "donePlain": "The membership ends at the end of its period.",
      "submit": "Cancel at the end"
    },
    "cancelNow": {
      "accessEnds": "Access ends now.",
      "amount": "Amount",
      "amountErr": "Enter an amount above zero and no more than {amount}.",
      "done": "The membership has ended.",
      "doneOwed": "The membership has ended. A refund of {amount} is owed to the member: the payment service did not pay it out.",
      "doneNothingLeft": "The membership has ended. Nothing more was refunded: what was paid was given back already.",
      "doneRefund": "The membership has ended. {amount} is on its way back.",
      "keep": "Keep the membership",
      "nothingOnline": "Nothing was paid online for the period running now, so nothing is refunded here.",
      "of": "of {amount} paid for this period",
      "question": "End this membership now? Nothing is refunded.",
      "questionRefund": "End this membership now and refund {amount}?",
      "refund": "Refund the unused part",
      "title": "Cancel this membership now",
      "doneDisputed": "The membership has ended. A refund of {amount} is owed, and the payment is disputed. Do not pay it another way: if the dispute is won, Adminium sends the money by itself.",
      "doneWithdrew": "The member withdrew at the same moment. Their withdrawal decides what goes back.",
      "doneWithdrewRefund": "The member withdrew at the same moment. Their withdrawal gives {amount} back, and nothing is added."
    },
    "cantUndo": "This can't be undone.",
    "change": {
      "done": "The change to {plan} is booked.",
      "note": "The new plan starts at the renewal on {date}, dearer or cheaper. Only “Move to the plan's new price” waits 30 days after an e-mail.",
      "notePlain": "The new plan starts at the next renewal, dearer or cheaper. Only “Move to the plan's new price” waits 30 days after an e-mail.",
      "plan": "Plan",
      "submit": "Book the change",
      "title": "Change the plan at renewal",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "Now on {plan} · {price}.",
      "nowPlain": "Now on {plan}.",
      "choose": "Choose a plan"
    },
    "close": "Close",
    "continue": "Continue",
    "desk": {
      "amount": "Amount",
      "bank": "Bank transfer",
      "bankHint": "Arrived in your account",
      "card": "Card terminal",
      "cardHint": "Your own card terminal",
      "cash": "Cash",
      "till": "Till receipt",
      "tillHint": "Paid at your own till: the receipt number is needed",
      "cashHint": "Counted at the desk",
      "done": "Recorded {amount} · Desk · {way}",
      "fixed": "set by the plan",
      "reference": "Reference",
      "receipt": "Receipt number",
      "submit": "Record {amount}",
      "title": "Take a desk payment",
      "way": "Way"
    },
    "dismiss": "Cancel",
    "endTrial": {
      "done": "The trial ends {date}.",
      "helper": "At least 3 days from today.",
      "mail": "The member gets an e-mail with a link to keep the membership.",
      "on": "Trial ends on",
      "submit": "End the trial on {date}",
      "submitPlain": "End the trial",
      "title": "End this trial early",
      "tooSoon": "Choose a day at least 3 days from today."
    },
    "endedOn": "Ended {date}",
    "ends": "Ends {date}: access until {last}.",
    "endsPlain": "Ends at the end of its period.",
    "error": {
      "failed": "That did not work: {message}",
      "notNow": "This cannot be done to this membership now. Look again.",
      "notSupported": "This payment service cannot do that.",
      "notUpgrade": "That plan is not an upgrade.",
      "needsMember": "The member must approve this at the payment service. Ask them to change the plan on their membership page.",
      "plan": "No such plan.",
      "samePlan": "The member is on this plan already.",
      "samePrice": "The member pays this price already.",
      "serviceAway": "The payment service did not answer. Nothing changed. Try again later.",
      "serviceRefused": "The payment service refused this, and nothing changed. It said: “{reason}”"
    },
    "kind": {
      "difference": "Upgrade difference",
      "fee": "Joining fee",
      "period": "Period",
      "trial": "Trial credits"
    },
    "label": "Membership",
    "lapsed": "The renewal failed and the payment service gave up. The member can come back by paying.",
    "look": {
      "amount": "A period was charged another amount than the price this membership keeps.",
      "chargedAfter": "PayPal went on charging after the member had cancelled. The membership is cancelled for good now. Give back what was charged after the cancellation.",
      "selfDeleted": "The person who pays deleted their own details, and the payment service went on charging them. They can no longer sign in to cancel. Cancel the membership, and give back what was charged since that day: the activity log has the day. Adminium cancelled and refunded nothing.",
      "binding": "The subscription at the payment service is not the one this membership signed up for. The member has no access until someone looks.",
      "discounted": "A discount applies at the payment service. The member has no access until someone looks.",
      "foreign": "The subscription was changed at the payment service in a way Adminium never makes. The member has no access until someone looks.",
      "mapping": "The app's memberships could not be read.",
      "noMoney": "A period is marked paid at the payment service with no payment behind it.",
      "other": "Something about this membership needs a look.",
      "periodCount": "This plan has a fixed number of payments, and the member changed plans on the way. Adminium cannot tell how many were paid on this plan, so it did not end the membership. Count them, and cancel it once the last one is paid.",
      "price": "The payment service charges another price than the one this membership keeps.",
      "second": "A second subscription for this membership was found at the payment service: it was cancelled and what it took refunded."
    },
    "more": "More",
    "movePrice": {
      "body": "The new price starts at the member's first renewal at least 30 days after today's e-mail.",
      "done": "The member moves to the plan's new price.",
      "note": "The member gets an e-mail today with a link to cancel. On PayPal they approve it at PayPal; until they do they keep their price.",
      "submit": "Move to the new price",
      "offered": "The new price is offered. It applies only once the member agrees.",
      "bodyConsent": "A dearer price is offered: it starts at the member's first renewal at least 30 days after today's e-mail, and only once they agree. A cheaper one needs no yes.",
      "noteConsent": "The member gets an e-mail today and agrees signed in. Whoever never agrees keeps their price."
    },
    "nextPlan": "{plan} from {date}, booked",
    "nextPlanPlain": "{plan} from the next renewal, booked",
    "noPeriods": "No periods yet.",
    "notice": {
      "signup": "A sign-up page is open. Nothing is charged until the member finishes it.",
      "signupUntil": "A sign-up page is open until {date}. Nothing is charged until the member finishes it.",
      "request": "A cancellation for a serious reason waits for an owner’s decision under Payments → Memberships. The ordinary end stands meanwhile."
    },
    "paidThrough": "Paid through {date}",
    "pastDue": "The {date} renewal failed. The failure rule decides how long the member keeps access.",
    "pastDuePlain": "The last renewal failed. The failure rule decides how long the member keeps access.",
    "pause": {
      "body": "The member keeps access until {last}. From {from} nothing is charged until you resume. Resuming starts a new paid period that day.",
      "bodyPlain": "Nothing is charged from the end of the paid period until you resume. Resuming starts a new paid period that day.",
      "done": "The membership pauses from {date}.",
      "donePlain": "The membership pauses at the end of its period.",
      "note": "The pause starts at the end of the period the member has paid for. The member gets an e-mail.",
      "submit": "Pause from {date}",
      "title": "Pause this membership"
    },
    "pausedSince": "Paused since {date}",
    "pausesFrom": "Pauses from {date}. Nothing is charged until someone resumes.",
    "pausesUntil": "Pauses from {date} to {until}, asked for by the member. It resumes by itself.",
    "periods": "Periods",
    "periodsLabel": "Periods of this membership",
    "priceMove": "Moves to the plan's new price from {date}",
    "quantity": "{count} places",
    "record": "Adminium’s record",
    "refund": {
      "ends": "Refund the whole period ends it: classes from it are taken back.",
      "which": "Which period"
    },
    "rehearse": {
      "band": "Test membership — only you see this",
      "cancels": "Cancel at the payment service",
      "cancelsLine": "As if the member cancelled there: the membership ends at the end of its period.",
      "dispute": "Open a dispute on the last payment",
      "disputeLine": "A test dispute opens on the latest paid period.",
      "done": "Done: {step}. The member panel shows the new state.",
      "endTrial": "End the trial now",
      "endTrialLine": "The trial ends now, as its last day would end it.",
      "fails": "Make the next renewal fail",
      "failsLine": "The test card declines; the failure rule runs.",
      "givesUp": "Make the payment service give up",
      "givesUpLine": "The service stops retrying the failed renewal; the membership lapses.",
      "label": "Test panel",
      "live": "Rehearsal needs test mode. Your live members are never touched.",
      "next": "Move to the next renewal",
      "nextLine": "The renewal is paid; a new period starts.",
      "nextLinkLine": "The next pay-link period is written due now.",
      "pay": "Pay what failed",
      "payLine": "The member pays the failed renewal with a working test card.",
      "sample": "Sample member",
      "title": "Rehearse"
    },
    "renews": "Renews {date} · {amount} · {way}",
    "renewsLink": "Renews by pay link · {amount} · the period from {date}",
    "resume": {
      "body": "A new paid period starts today. The member gets an e-mail.",
      "done": "The membership is running again.",
      "title": "Resume this membership"
    },
    "row": {
      "disputed": "Open dispute: decide when it closes",
      "due": "Due from {date}",
      "failed": "The renewal failed",
      "failedWhy": "The renewal failed: {message}",
      "disputedOn": "Dispute opened {date}: decide when it closes"
    },
    "state": {
      "disputed": "Disputed",
      "due": "Due",
      "failed": "Failed",
      "open": "Running",
      "paid": "Paid",
      "refunded": "Refunded",
      "void": "Void"
    },
    "status": {
      "current": "Current",
      "ended": "Ended",
      "ending": "Ending",
      "firstPayment": "Waiting for the first payment",
      "scheduled": "Starts later",
      "lapsed": "Lapsed",
      "pastDue": "Past due",
      "paused": "Paused",
      "pausing": "Pausing",
      "signupClosed": "Sign-up closed",
      "signupOpen": "Sign-up open",
      "trial": "Trial"
    },
    "step1": "Step 1 of 2",
    "step2": "Step 2 of 2",
    "test": "Test",
    "testBand": "Test membership — sample data only",
    "trialCard": "Trial ends {date} · first charge {amount} · {way}",
    "startsOn": "Starts {date} · first charge {amount} · nothing is charged or open before",
    "trialNoCard": "Trial ends {date} · no card yet",
    "undoCancel": {
      "body": "The membership renews {date} as before.",
      "bodyPlain": "The membership renews as before.",
      "done": "The cancel is taken back."
    },
    "undoPause": {
      "body": "The pause booked from {date} is taken back. The membership renews as before.",
      "done": "The pause is taken back."
    },
    "way": {
      "desk": "Desk",
      "link": "Pay link",
      "online": "Online · {service}",
      "trial": "No card"
    },
    "every": {
      "day": "{count, plural, one {day} other {# days}}",
      "week": "{count, plural, one {week} other {# weeks}}",
      "month": "{count, plural, one {month} other {# months}}",
      "year": "{count, plural, one {year} other {# years}}"
    },
    "graceEnds": "The grace ends {date}: the member keeps access until then.",
    "upgrade": {
      "title": "Upgrade now",
      "submit": "Upgrade now",
      "dueNow": "Due now",
      "until": "for the days until {date}",
      "then": "Then each period",
      "note": "What is due now is a period of its own, taken at the desk or by pay link. The member moves to the new plan once it is paid.",
      "done": "The upgrade to {plan} is made. The member moves to it once what is due is paid."
    },
    "letter": {
      "title": "Record a cancellation by letter or e-mail",
      "day": "Arrived on",
      "late": "It cannot have arrived later than now.",
      "time": "At",
      "kind": "Type of cancellation",
      "ordinary": "Ordinary",
      "ordinaryHint": "At the end of the period that ran when it arrived, or of the minimum term.",
      "extraordinary": "For a serious reason",
      "extraordinaryHint": "The ordinary end is set at once; an owner decides the reason.",
      "reason": "The reason, as the member gave it",
      "reasonHelp": "Only the owners read it. Never type an illness the member did not name.",
      "reasonMissing": "Say the reason.",
      "endsOn": "End asked for",
      "endsOnHelp": "Leave empty for the earliest possible.",
      "mail": "The member is mailed a receipt with the moment it arrived and when the membership ends.",
      "submit": "Record the cancellation",
      "doneSerious": "Recorded. The ordinary end is set, and an owner decides the serious reason.",
      "donePlain": "The cancellation is recorded.",
      "done": "The cancellation is recorded: the membership ends {date}."
    },
    "cancelledForm": "Cancelled through the cancel page, without signing in, on {date}. The member is mailed 3 days before the end.",
    "cancelledLetter": "Cancelled by a letter or e-mail that arrived on {date}.",
    "cancelledMember": "Cancelled by the member on {date}.",
    "offer": {
      "waiting": "New price {amount} offered from {date}: the member has not agreed yet and keeps {previous} until they do.",
      "accepted": "The member agreed to the new price {amount} on {date}."
    },
    "serviceSaid": "The payment service said: “{reason}”"
  }
} as const;
