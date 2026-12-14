// SPDX-License-Identifier: AGPL-3.0-only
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
      "done": "Done",
      "waitingCustomer": "Waiting for the customer",
      "failed": "Failed",
      "failedNext": "Contact the customer and record what you agree.",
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
      "other": "Other"
    },
    "date": "Date",
    "note": "Note",
    "notePh": "Optional",
    "approval": "Approval code",
    "approvalHelp": "Up to 12 letters and digits.",
    "approvalErr": "Use letters and digits only, up to 12.",
    "last4": "Last four digits",
    "last4Err": "Enter the last four digits only.",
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
      "refundedThere": "Refunded in the {provider} dashboard: {amount} on {label}. Recorded."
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
      "body": "{amount} to {paidWith}"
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
      "body": "{amount} for {label}, after its free cancellation in {app}"
    },
    "memberships": {
      "title": "Memberships need a look",
      "looks": "Memberships of {app} that need a look: {n}.",
      "prices": "Memberships of {app} on a price set at {provider}, not one of its plans: {n}.",
      "pastDue": "Memberships of {app} past due: {n}.",
      "stuck": "Events about memberships that could not be settled: {n}.",
      "endedTalking": "A membership ended here, and its subscription at {provider} still sends news. Check that {provider} stopped charging it.",
      "silent": "Memberships renewed at {provider} and no news came. Renewals are found by asking, more slowly.",
      "putRight": "Member rows of {app} that no longer said what their memberships do, now put right: {n}."
    }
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
      "inApp": "Refund this payment in its app, where its refunds are kept."
    }
  }
} as const;
