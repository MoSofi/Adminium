// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/en-US/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "Add a rule",
    "addCountry": "Add a country",
    "addGroup": "Add a group:",
    "asSet": "Asking: as set in What is counted.",
    "asSetOption": "As set in What is counted",
    "asSetShort": "As set in What is counted",
    "asSetSo": "Asking: as set in What is counted, so {list}.",
    "askingFor": "Asking for {measure} in this region",
    "countries": "{count, plural, one {# country} other {# countries}}",
    "countriesHelp": "A country in two rules: the first rule wins. Countries are named in the language you use Adminium in.",
    "countriesLabel": "Countries",
    "done": "Done",
    "down": "Move {name} down",
    "edit": "Edit",
    "editRule": "Edit {name}",
    "editing": "Editing",
    "else": "Everyone else",
    "elseSub": "Every other country. Always last; it can’t be removed.",
    "empty": "No region rules yet: every visitor is asked as set in What is counted, and the EU, the EEA, the UK and Switzerland are never asked less than a measure starts with.",
    "euName": "EU and EEA",
    "floorHelp": "In the EU, the EEA, the UK and Switzerland, and for an unknown country, a measure is never asked less than it starts with.",
    "groupCh": "Switzerland",
    "groupEu": "EU/EEA",
    "groupUk": "UK",
    "groupUs": "US",
    "heading": "Region rules",
    "inRegion": "Asking in this region",
    "less": "Asks less than the EU",
    "lessEu": "Asks less than the EU · your business is in the EU",
    "more": "and {count} more",
    "name": "Name",
    "nameTaken": "Another rule has this name.",
    "none": "Just counts",
    "notice": "Tells them and lets them say no",
    "ownList": "Asking, its own: {list}.",
    "ownShort": "Its own, per measure",
    "remove": "Remove {name}",
    "removeCountry": "Remove {country}",
    "strictDefault": "the EU, the EEA, the UK and Switzerland",
    "strictNote": "The small script and remembering always ask first here.",
    "sub": "Checked in this order: the first rule that matches a visitor’s country wins. Region is a guess from the address; a VPN can mislead it.",
    "tooMany": "A rule holds up to {max} countries.",
    "unknown": "{region}. That covers private addresses, addresses not in the country table, and a proxy this server does not trust.",
    "unknownLead": "Unknown country is treated as your strictest region:",
    "up": "Move {name} up",
    "usual": "Add the usual rules: EU and EEA, UK, Switzerland",
    "yes": "Asks first"
  },
  "check": {
    "asked": "{who} would be asked: {groups}.",
    "askedFirst": "Asked first",
    "askedNothing": "{who} would be asked nothing.",
    "at": "At {place}.",
    "counted": "Counted without asking",
    "else": "Everyone else.",
    "failed": "This could not be worked out. Try again.",
    "from": "A visitor from",
    "heading": "Check a visitor",
    "leftOut": "Nothing: left out",
    "place": "Place",
    "rule": "Rule {at}, {name}.",
    "sub": "What a visitor from one country would be asked, at each place.",
    "told": "after telling them: {list}",
    "unknownOption": "Unknown country",
    "unknownRule": "Treated as {region}.",
    "unknownWho": "A visitor whose country is unknown",
    "who": "A visitor from {country}",
    "working": "Working it out…",
    "you": "Your own visit right now: {country}.",
    "youUnknown": "Your own visit right now: country unknown, so it is treated as {region}."
  },
  "common": {
    "cancel": "Cancel",
    "save": "Save"
  },
  "group": {
    "customer": {
      "name": "Linked to a customer",
      "what": "What a signed-in customer looked at, on their record."
    },
    "devices": {
      "name": "Devices and languages",
      "what": "Read from what every browser sends anyway."
    },
    "from": {
      "name": "Where visitors come from",
      "what": "The site or link that sent them."
    },
    "remember": {
      "name": "Remembers a visitor",
      "what": "A cookie keeps one visitor’s pages across visits."
    },
    "script": {
      "name": "Needs a small script",
      "what": "A small script reads the screen and scrolling in the visitor’s browser."
    },
    "visits": {
      "name": "Visits",
      "what": "How many times pages were seen, and about how many people."
    }
  },
  "keeping": {
    "days": "{count, plural, one {# day} other {# days}}",
    "detail": "Breakdown detail",
    "detailNote": "Day by day, per page. Then rolled into months, which follow each measure’s keeping above.",
    "forever": "Kept forever",
    "keptFor": "Kept for",
    "months": "{count, plural, one {# month} other {# months}}",
    "note": "Note",
    "noteCustomer": "On the customer’s record; erased with them.",
    "noteDetail": "Day by day for 90 days, then by month.",
    "notePerson": "Also erased with the person, when they are erased.",
    "offCount": "{count, plural, one {# measure is off. Its keeping applies when you turn it on.} other {# measures are off. Their keeping applies when you turn them on.}}",
    "showOff": "Show them",
    "sub": "The one place to set how long counting data stays. After this, it is erased. “How long we keep things” points here.",
    "totals": "Monthly totals",
    "totalsNote": "Views, visitor-days, sources and campaigns, per month. Names with fewer than 5 views a month are folded into “(other)”, so no person is in them.",
    "what": "What"
  },
  "leave": {
    "add": "Add",
    "addMine": "Add my current address",
    "addParam": "Add a query parameter",
    "addRange": "Add an address range",
    "already": "Already on the list.",
    "count": "{n} of {max}",
    "gpc": "Honour Global Privacy Control and Do Not Track",
    "gpcHelp": "A browser that sends either gets a “no” for everything beyond plain page views, unless the visitor says yes on your banner. Turning this off asks less of you, so it asks you to type a sentence first.",
    "paramError": "A query parameter’s name: letters, digits and _ . - [ ], up to 64.",
    "params": "Query parameters",
    "paramsHelp": "A view whose address carries one of these is not counted, such as ?preview or ?internal=1. Up to {max}.",
    "places": "Places",
    "placesHelp": "Count nothing at all here.",
    "rangeError": "Not an address range. Write it like 198.51.100.0/24: an IPv4 range ends in /0 to /32.",
    "ranges": "Address ranges",
    "rangesHelp": "Your shop’s Wi-Fi or office. Up to {max}.",
    "removeItem": "Remove {item}",
    "staff": "Signed-in staff",
    "staffHelp": "Leaves out anyone signed in to Adminium in this browser. It works only where the public pages share this server’s address; a site on its own address can’t see the sign-in, so add your Wi-Fi above too.",
    "sub": "Visits from these are never counted, and nothing about them is held, not even for a moment."
  },
  "loadFailed": "What is counted could not be loaded. Try again.",
  "measure": {
    "appScreens": {
      "name": "App screens",
      "what": "Screens of your apps’ customer sides, by name."
    },
    "campaign": {
      "name": "Campaign tags",
      "what": "The utm_ tags on links you shared."
    },
    "clicks": {
      "name": "Clicks and outside links",
      "what": "Buttons you marked “Count clicks”, and links to other sites."
    },
    "country": {
      "name": "Country",
      "what": "From the visitor’s address, which is then dropped. An unknown country counts as your strictest region."
    },
    "customer": {
      "name": "What a signed-in customer looked at",
      "what": "Shown on the customer’s record as “Recently looked at”."
    },
    "device": {
      "name": "Device, browser and system",
      "what": "Phone, tablet or computer; the browser’s and system’s names."
    },
    "language": {
      "name": "Language",
      "what": "The browser’s first language."
    },
    "measure": {
      "name": "Screen, time and scroll",
      "what": "Screen width, time on a page and how far down they read, in ranges."
    },
    "perVisitor": {
      "name": "Per visitor, across visits",
      "what": "The pages one visitor saw, joined to them if they send a form. Sets a cookie after a yes."
    },
    "referrer": {
      "name": "Full referring address",
      "what": "The linking page’s address, its first two parts. Webmail and search keep the site name only."
    },
    "source": {
      "name": "Source sites",
      "what": "The site that linked here, as a name: Google, Instagram, a newsletter."
    },
    "views": {
      "name": "Page views",
      "what": "Each page seen, per day. Known bots are left out."
    },
    "visitors": {
      "name": "Different visitors (about)",
      "what": "An estimate per day from the address and browser, forgotten at midnight. Never stored."
    }
  },
  "needsNotice": "Set your privacy notice first: visitors must be able to read what is counted.",
  "notice": {
    "changed": "The paragraph changed meanwhile. Copy it again.",
    "changedOn": "What is counted changed on {date}.",
    "copied": "Copied. The paragraph is marked up to date.",
    "copy": "Copy paragraph",
    "copyFailed": "The paragraph was not copied. Try again.",
    "copyInto": "Copy the new paragraph into your privacy notice.",
    "copyIntoAt": "Copy the new paragraph into your privacy notice at",
    "copyNote": "Copying marks the paragraph up to date.",
    "copyShort": "Copy",
    "download": "Download as text",
    "heading": "Suggested privacy-notice paragraph",
    "held": "The paragraph’s words are still being checked. It appears here once they are.",
    "language": "Language",
    "lastCopied": "Last copied {date}.",
    "lastCopiedBy": "Last copied {date} by {name}.",
    "neverCopied": "Not copied yet.",
    "notAdvice": "A starting point, not legal advice. Read it before you publish it.",
    "notReady": "Name your business and your privacy notice’s address first: the paragraph says who counts.",
    "stale": "Your notice paragraph is out of date.",
    "sub": "Written from your switches, places and regions."
  },
  "openNotice": "Open the privacy notice",
  "part": {
    "asking": "Asking and regions",
    "keeping": "Keeping",
    "leave": "Leave out",
    "notice": "Notice paragraph",
    "places": "Places",
    "presets": "Presets",
    "what": "What is counted"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}: customer side",
    "forms": "Forms",
    "pages": "Landing pages",
    "site": "Your site {name}"
  },
  "places": {
    "allBack": "All back to the server",
    "askingFor": "Asking for {measure} at {place}",
    "close": "Close",
    "fromServer": "from the server",
    "give": "Give it its own values",
    "giveOne": "Give a measure its own value",
    "itsOwn": "Its own",
    "kindApp": "An app’s customer side",
    "kindForms": "Forms and surveys",
    "kindPages": "Pages made in Adminium",
    "kindSite": "A site made in Adminium",
    "leftOut": "Left out in Leave out: nothing is counted here.",
    "onWith": "On · {asking}",
    "open": "Open",
    "own": "{count, plural, one {Its own values · # difference} other {Its own values · # differences}}",
    "pick": "Measure to give its own value",
    "pickOne": "Choose a measure…",
    "same": "Same as the server",
    "sameAsServer": "Same as the server",
    "sub": "Where visitors arrive. Each place follows the server unless you give it its own values. A site or app added later follows the server.",
    "switchFor": "{measure} at {place}"
  },
  "preset": {
    "counts": {
      "name": "Counts",
      "on": "Page views, different visitors (about), source sites, campaign tags, country, device, browser and system, language.",
      "sees": "No banner, no cookie. A footer link to say no."
    },
    "countsAsBefore": {
      "name": "Counts (as before)",
      "on": "Page views, per page and day.",
      "sees": "No banner, no cookie."
    },
    "custom": {
      "name": "Custom",
      "on": "Whatever you set in What is counted.",
      "sees": "Depends on what you set."
    },
    "everything": {
      "name": "Everything",
      "on": "Every measure: the counts above, the full referring address, the small script, clicks, app screens, per visitor and a signed-in customer’s views.",
      "sees": "A banner with three choices. A cookie only after a yes."
    },
    "off": {
      "name": "Off",
      "on": "Nothing.",
      "sees": "No banner, no cookie."
    },
    "perVisitor": {
      "name": "Per visitor",
      "on": "Page views, and the pages one visitor saw across visits, once they say yes.",
      "sees": "A banner asks first. A cookie only after a yes."
    }
  },
  "presets": {
    "asksLess": "{name} (asks less outside the EU)",
    "back": "Back to {preset}",
    "customOn": "{preset}, plus {count, plural, one {# more measure} other {# more measures}}.",
    "customUnused": "Not in use. Change any switch and this card names what differs.",
    "everythingCaution": "Needs your privacy notice first. Asks first for the script, remembering and customers.",
    "freshStart": "New servers start here",
    "heading": "Presets",
    "kept": "Kept from before the update",
    "oldName": "What 0.3.95 called Counts only",
    "plusLead": "{preset}, plus:",
    "saveNote": "Nothing changes until you save.",
    "sees": "Visitors see",
    "sub": "A preset sets every switch in What is counted. Change one switch and the preset becomes Custom, which names what differs.",
    "turnsOn": "Turns on"
  },
  "saveFailed": "What is counted was not saved. Try again.",
  "saved": "Saved",
  "sentence": {
    "after": "After",
    "audit": "Saved in the audit log with your name, the time, and before and after.",
    "confirm": "Confirm",
    "copy": "Copy the sentence",
    "everywhere": "everywhere outside the EU, the EEA, the UK and Switzerland",
    "floor": "Visitors in the EU, EEA, UK and Switzerland are still asked first, and so is any visitor whose country is unknown.",
    "gpc": "Global Privacy Control and Do Not Track",
    "matches": "Matches. Confirm is on.",
    "measure": "Measure",
    "next": "Next",
    "notYet": "Not matching yet. Confirm stays off until it does.",
    "now": "Now",
    "placeLabel": "Place",
    "region": "for the region {name}",
    "regionLabel": "Region",
    "server": "The whole server",
    "step": "{at} of {all}",
    "subGpc": "Leave out › Global Privacy Control and Do Not Track",
    "titleGpc": "Stop reading Global Privacy Control and Do Not Track as a no?",
    "titleNone": "Count {measure} without asking first?",
    "titleNotice": "Count {measure} after telling visitors, who can say no?",
    "type": "Type this sentence to confirm"
  },
  "strip": {
    "asksFirst": "asks first on {count}",
    "counting": "Counting: {preset}",
    "kept": "kept up to {count, plural, one {# month} other {# months}}",
    "label": "What is counted right now",
    "measures": "{count, plural, one {# measure} other {# measures}}",
    "places": "Places with their own values: {count}",
    "placesNone": "Places with their own values: none",
    "regions": "Region rules: {count}",
    "regionsNone": "Region rules: none",
    "stale": "Notice paragraph out of date"
  },
  "update": {
    "before": "This server still counts exactly what it counted before.",
    "choose": "Choose what to turn on",
    "dismiss": "Dismiss this card",
    "help": "These six just count: no cookie and no banner. Your privacy notice must name them; Tracking writes the paragraph for you. Also new, and off: the full referring address, the small script’s measures, clicks, app screens and a signed-in customer’s views.",
    "notNow": "Not now",
    "title": "New measures are available — they stay off until you turn them on"
  },
  "what": {
    "alwaysAsks": "Always asks first",
    "askingFor": "Asking for {measure}",
    "colAsking": "Asking",
    "colKeeping": "Keeping",
    "colMeasure": "Measure",
    "colSince": "Since",
    "credit": "Country table: DB-IP Lite, CC BY 4.0,",
    "detail90": "detail 90 days",
    "floorCustomer": "A known customer is always asked first, everywhere",
    "floorStrict": "Visitors in the EU, EEA, UK and Switzerland are still asked first",
    "groupCount": "{on} of {all} on",
    "heading": "What is counted",
    "keepingFor": "Keeping for {measure}",
    "lowered": "Asks less than it starts with",
    "loweredBy": "Lowered by {name} on {date}",
    "noTable": "No country table is read: every country is unknown, so every visitor counts as your strictest region.",
    "off": "Off",
    "on": "On",
    "onAtPlaces": "{count, plural, one {On at # place} other {On at # places}}",
    "readOnlyAsk": "Ask the people who look after privacy to change this.",
    "readOnlyLead": "You can see what is counted.",
    "saveNote": "Lowering the asking asks you to type a sentence first.",
    "scriptHint": "Loads a small script (about 3 KB) for this",
    "since": "since {date}",
    "sinceNow": "now",
    "sub": "Grouped by what it means for a visitor. Each measure has its own switch, asking and keeping.",
    "tableMonth": "Country table from {month}",
    "tableOld": "The country table is more than a year old. Update Adminium for a newer one."
  }
} as const;
