// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "Bez připojení.",
    "kept": "Záznamy se tu uchovají.",
    "count": "Uchováno: {n}",
    "sending": "Odesílá se: {n}",
    "wait": "Okamžik.",
    "stuck": "Tento tablet teď nefunguje. Řekněte to vedoucímu.",
    "left": "Některé záznamy se zatím nepodařilo předat. Odešlou se později samy."
  },
  "time": {
    "label": "Zavře se samo. Každý dotek začne znovu."
  },
  "pad": {
    "label": "Číslice",
    "next": "Dále",
    "delete": "Smazat"
  },
  "pin": {
    "notYou": "Nejste to vy?",
    "digit": "Číslice {i} z {n}",
    "four": "Vaše čtyři číslice",
    "six": "Vašich šest číslic",
    "start": "Mám startovací kód"
  },
  "names": {
    "around": "Právě teď",
    "everybody": "Všichni",
    "in": "v práci",
    "until": "do {time}",
    "letters": "Písmena",
    "number": "Zadejte své osobní číslo"
  },
  "none": {
    "body": "Požádejte vedoucího o startovací kód.",
    "have": "Mám kód"
  },
  "noted": {
    "title": "Zaznamenáno v {time}.",
    "body": "Vedoucí to zkontroluje.",
    "later": "Zkontroluje se, až bude připojení zpět.",
    "soon": "Za okamžik se to zkontroluje.",
    "stuck": "Záznam zůstane v tomto tabletu, dokud nebude zase fungovat. Řekněte to vedoucímu.",
    "left": "Záznam zůstane v tomto tabletu a odešle se později sám. Řekněte to vedoucímu.",
    "again": "Zadat PIN znovu"
  },
  "acts": {
    "close": "Zpět ke jménům",
    "ask": "Co chcete udělat?",
    "morning": "Dobré ráno, {name}.",
    "hello": "Dobrý den, {name}.",
    "evening": "Dobrý večer, {name}.",
    "else": "Něco jiného",
    "newCode": "Váš startovací kód byl vytvořen znovu: {day}",
    "newCodeBy": "{who} vám vytvořil(a) nový startovací kód: {day}",
    "yes": "ano",
    "no": "ne"
  },
  "code": {
    "title": "Zadejte svůj startovací kód",
    "body": "Šest číslic od vašeho vedoucího.",
    "old": "Tento startovací kód je starší než 24 hodin. Požádejte vedoucího o nový.",
    "later": "Tady to teď nejde.",
    "wait": "Zkuste to znovu za minutu.",
    "off": "Bez připojení.",
    "offBody": "Startovací kód ho potřebuje. Zkuste to znovu, až bude zpět."
  },
  "choose": {
    "four": "Zvolte si čtyři číslice",
    "six": "Zvolte si šest číslic",
    "body": "Znáte je jen vy.",
    "easy": "{digits} se dá snadno uhodnout. Zvolte jiné číslo.",
    "differ": "Obě zadání se lišila. Začněte znovu.",
    "again": "Ještě jednou totéž",
    "done": "Váš PIN je nastaven.",
    "doneBody": "Příště: vaše jméno, pak tyto číslice.",
    "doneNumber": "Příště: vaše číslo, pak tyto číslice."
  },
  "gone": {
    "off": "Tento tablet je teď vypnutý.",
    "title": "Tento tablet není připojen.",
    "body": "Zeptejte se vedoucího.",
    "retry": "Zkusí se to znovu samo."
  },
  "connect": {
    "title": "Připojit tento tablet",
    "body": "Zadejte šest číslic z obrazovky vedoucího.",
    "old": "Platnost těchto šesti číslic vypršela. Platí 10 minut. Požádejte o nové.",
    "wrong": "Těchto šest číslic nesouhlasí. Zadejte je znovu.",
    "wait": "Příliš mnoho pokusů. Počkejte deset minut.",
    "done": "Připojeno: {place}",
    "doneBody": "Všichni z tohoto místa se tu teď mohou zapisovat."
  }
} as const;
