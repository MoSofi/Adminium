// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "Pas de connexion.",
    "kept": "Les pointages sont gardés ici.",
    "count": "{n} en attente",
    "sending": "Envoi de {n}",
    "wait": "Un instant.",
    "stuck": "Cette tablette ne fonctionne pas pour le moment. Prévenez votre responsable.",
    "left": "Certains pointages n’ont pas encore pu être transmis. Ils partiront plus tard, tout seuls."
  },
  "time": {
    "label": "Se ferme tout seul. Chaque contact relance le délai."
  },
  "pad": {
    "label": "Chiffres",
    "next": "Suivant",
    "delete": "Effacer"
  },
  "pin": {
    "notYou": "Ce n’est pas vous ?",
    "digit": "Chiffre {i} sur {n}",
    "four": "Vos quatre chiffres",
    "six": "Vos six chiffres",
    "start": "J’ai un code de départ"
  },
  "names": {
    "around": "En ce moment",
    "everybody": "Tout le monde",
    "in": "présent",
    "until": "jusqu’à {time}",
    "letters": "Lettres",
    "number": "Tapez votre numéro d’employé"
  },
  "none": {
    "body": "Demandez un code de départ à votre responsable.",
    "have": "J’ai un code"
  },
  "noted": {
    "title": "Noté à {time}.",
    "body": "Votre responsable va vérifier.",
    "later": "Ce sera vérifié dès le retour de la connexion.",
    "soon": "Ce sera vérifié dans un instant.",
    "stuck": "Le pointage reste sur cette tablette jusqu’à ce qu’elle fonctionne à nouveau. Prévenez votre responsable.",
    "left": "Le pointage reste sur cette tablette et partira plus tard, tout seul. Prévenez votre responsable.",
    "again": "Retaper mon code PIN"
  },
  "acts": {
    "close": "Retour aux noms",
    "ask": "Que voulez-vous faire ?",
    "morning": "Bonjour, {name}.",
    "hello": "Bonjour, {name}.",
    "evening": "Bonsoir, {name}.",
    "else": "Autre chose",
    "newCode": "Votre code de départ a été renouvelé : {day}",
    "newCodeBy": "{who} vous a créé un nouveau code de départ : {day}",
    "yes": "oui",
    "no": "non"
  },
  "code": {
    "title": "Tapez votre code de départ",
    "body": "Six chiffres, donnés par votre responsable.",
    "old": "Ce code de départ a plus de 24 heures. Demandez-en un nouveau à votre responsable.",
    "later": "Pas possible ici pour le moment.",
    "wait": "Réessayez dans une minute.",
    "off": "Pas de connexion.",
    "offBody": "Un code de départ en a besoin. Réessayez à son retour."
  },
  "choose": {
    "four": "Choisissez quatre chiffres",
    "six": "Choisissez six chiffres",
    "body": "Vous seul les connaissez.",
    "easy": "{digits} est facile à deviner. Prenez-en un autre.",
    "differ": "Les deux n’étaient pas identiques. Recommencez.",
    "again": "Encore une fois, les mêmes",
    "done": "Votre code PIN est défini.",
    "doneBody": "La prochaine fois : votre nom, puis ces chiffres.",
    "doneNumber": "La prochaine fois : votre numéro, puis ces chiffres."
  },
  "gone": {
    "off": "Cette tablette est désactivée pour le moment.",
    "title": "Cette tablette n’est pas connectée.",
    "body": "Demandez à votre responsable.",
    "retry": "Un nouvel essai se fait tout seul."
  },
  "connect": {
    "title": "Connecter cette tablette",
    "body": "Tapez les six chiffres affichés sur l’écran de votre responsable.",
    "old": "Ces six chiffres ont expiré. Ils sont valables 10 minutes. Demandez-en de nouveaux.",
    "wrong": "Ces six chiffres ne correspondent pas. Retapez-les.",
    "wait": "Trop d’essais. Attendez dix minutes.",
    "done": "Connectée : {place}",
    "doneBody": "Toutes les personnes de ce lieu peuvent maintenant pointer ici."
  }
} as const;
