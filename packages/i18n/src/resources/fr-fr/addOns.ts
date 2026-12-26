// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "Ce module n’est pas installé",
    "body": "La page que vous avez ouverte appartient à un module qui n’est pas installé sur ce serveur, ou qui a été désactivé. Un administrateur peut l’installer depuis l’Administration."
  },
  "unknown": {
    "title": "Page introuvable",
    "body": "Ce module est installé, mais il n’a aucune page à cette adresse."
  },
  "retry": "Réessayer",
  "noBundle": {
    "title": "Cette page n’a pas pu être chargée",
    "body": "Le module annonce cette page mais ne fournit pas le fichier correspondant. Le réinstaller, ou passer à une version plus récente, corrige ce problème."
  },
  "failed": {
    "title": "Cette page n’a pas pu être chargée",
    "body": "Le code du module n’a pas pu être récupéré, ou il ne correspondait pas à l’empreinte enregistrée lors de l’installation. Rien n’en a été exécuté."
  },
  "refused": {
    "body": "Le code de la page s’est chargé, mais le serveur a refusé une de ses demandes : {reason}"
  },
  "crashed": {
    "body": "Le code de la page s’est chargé, puis s’est arrêté sur une erreur : {reason}"
  },
  "listFailed": {
    "body": "La liste des modules installés n’a pas pu être lue ; impossible donc de savoir quel fichier cette page doit charger."
  },
  "tooOld": {
    "title": "Cette page demande un Adminium plus récent",
    "body": "La page de ce module a été conçue pour une version d'Adminium plus récente que celle-ci. Mettre Adminium à jour l'ouvrira ; rien de cette page n'a été exécuté."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} a connecté un compte",
      "connectedBody": "{person} est maintenant connecté à {provider} avec le compte {account}.",
      "refusedTitle": "{provider} a refusé l’application de ce serveur",
      "refusedBody": "Vérifiez l’ID client et le secret enregistrés pour {provider}. Personne n’a besoin de se reconnecter : les connexions reprendront dès que l’application sera acceptée.",
      "clashTitle": "{person} a un conflit d’agenda",
      "clashBody": "Un créneau occupé dans l’agenda de {person} chevauche désormais une réservation. Ouvrez la réservation pour la déplacer ou la conserver.",
      "staleTitle": "Les créneaux occupés de {person} ont été retirés",
      "staleBody": "{person} ne s’est pas reconnecté depuis 7 jours : son agenda ne bloque plus de créneaux.",
      "removedTitle": "{person} a supprimé l’agenda {calendar}",
      "removedBody": "Il a été supprimé deux fois en une semaine : les réservations ne vont plus dans l’agenda de {person} tant que cette personne ne les réactive pas.",
      "remadeTitle": "L’agenda {calendar} a été recréé",
      "remadeBody": "Il a été supprimé du compte de {person} : il a donc été recréé avec ses prochaines réservations.",
      "silentTitle": "Les changements de l’agenda de {person} arrivent en retard",
      "silentBody": "Les mises à jour instantanées se sont arrêtées : les changements arrivent avec la vérification régulière, sous 12 minutes environ.",
      "secretEndingTitle": "Le secret client {provider} expire le {date}",
      "secretEndingBody": "Créez un nouveau secret client et collez-le dans le guide de configuration avant cette date, sinon toutes les connexions {provider} s’arrêteront. Personne n’aura à se reconnecter.",
      "unreadableTitle": "Un agenda de {person} ne peut plus être lu",
      "unreadableBody": "Il a été supprimé ou n’est plus partagé. Il a donc été retiré des agendas comptés comme occupés et ne bloque plus les créneaux de {person}. Les autres agendas continuent de le faire.",
      "namesLeftTitle": "L’agenda de {person} peut encore afficher le nom d’un client",
      "namesLeftBody": "Certains événements de l’agenda {calendar} n’ont pas pu être supprimés avant la fin de cette connexion. Demandez à {person} de les y supprimer."
    }
  },
  "answers": {
    "refused": {
      "title": "Un enregistrement n’a pas pu être mis à jour depuis {addOn}",
      "body": "{table}, enregistrement {row} : la base de données a refusé ce que {addOn} a indiqué. {addOn} est bien à jour. Le journal d’audit liste chaque enregistrement concerné.",
      "bodyReason": "{table}, enregistrement {row} : {reason} {addOn} est bien à jour. Le journal d’audit liste chaque enregistrement concerné."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Rien ne part vers {company} pour le moment",
      "holdSignIn": "Quelqu’un doit se reconnecter au service de comptabilité. Ce qui attend est conservé et partira ensuite tout seul.",
      "holdSetup": "Le service de comptabilité a refusé l’application de ce serveur. Vérifiez l’identifiant client et le secret dans le guide.",
      "holdPermission": "La connexion n’a plus les droits nécessaires dans votre comptabilité. Rendez-les-lui là-bas, ou connectez-vous avec un autre compte.",
      "holdCompany": "Le compte connecté n’a pas accès à cette société. Connectez-vous avec un compte qui y a accès. Rien n’est envoyé à une autre société.",
      "holdSwitchedOff": "Le module de comptabilité est désactivé. Ce qui attend est conservé jusqu’à sa réactivation.",
      "holdCopied": "Ce serveur ressemble à une copie de celui qui était connecté. Un seul des deux peut envoyer. Ouvrez la comptabilité et dites lequel.",
      "holdRestored": "Une sauvegarde a été restaurée. Vérifiez ce qui attend avant tout nouvel envoi.",
      "holdAway": "Ce serveur est resté arrêté plus d’une journée, et il a été impossible de savoir ce qui a été envoyé à votre comptabilité entre-temps. Vérifiez-la, puis dites si ce serveur peut continuer.",
      "holdOther": "Ce serveur est resté arrêté et, entre-temps, un envoi a été fait en son nom : {number} figure dans votre comptabilité et ce serveur n’en sait rien. Il s’agit peut-être d’une ancienne copie. Un seul des deux peut envoyer. Ouvrez la comptabilité et dites lequel.",
      "holdStopped": "La comptabilité contient d’autres montants que ceux envoyés. Tout attend que vous ayez vérifié.",
      "holdPaused": "L’envoi a été mis en pause à la main. Il reprendra quand quelqu’un le réactivera.",
      "slowTitle": "{company} n’a rien accepté depuis six heures",
      "slowBody": "Le service de comptabilité est saturé ou injoignable. Ce qui attend est conservé et partira tout seul. Rien n’est envoyé deux fois.",
      "slowGapBody": "Ce serveur est resté arrêté plus d’une journée et n’arrive pas à savoir ce qui a été envoyé à votre comptabilité entre-temps. Rien n’est envoyé d’ici là. Si cela échoue pendant une journée, la question vous sera posée.",
      "slowAppTitle": "Des enregistrements n’ont pas pu être lus pour la comptabilité",
      "slowAppBody": "Depuis six heures, tout ce qui revient à {company} n’a pas pu être réuni. Un nouvel essai a lieu toutes les dix minutes. Vérifiez la connexion à votre base de données.",
      "needsTitle": "{count, plural, one {Une écriture pour la comptabilité a besoin de vous} many {# écritures pour la comptabilité ont besoin de vous} other {# écritures pour la comptabilité ont besoin de vous}}",
      "needsBody": "Rien de cela n’est parti vers {company}. Ouvrez la comptabilité pour voir pourquoi, et que faire.",
      "unsureTitle": "{count, plural, one {Une écriture pour la comptabilité est sans réponse} many {# écritures pour la comptabilité sont sans réponse} other {# écritures pour la comptabilité sont sans réponse}}",
      "unsureBody": "L’attente dure depuis des heures. Nous continuons de vérifier dans {company} et n’envoyons rien deux fois. Vous n’avez rien à faire pour l’instant.",
      "changedTitle": "{count, plural, one {Une écriture n’est plus la même en comptabilité} many {# écritures ne sont plus les mêmes en comptabilité} other {# écritures ne sont plus les mêmes en comptabilité}}",
      "changedBody": "Modification, annulation, suppression ou doublon dans {company}, ou modification ici après l’envoi. Nous ne changeons rien là-bas.",
      "asksTitle": "La comptabilité attend une réponse de votre part",
      "asksBody": "Un envoi vers {company} est activé, mais une question à son sujet reste ouverte. Rien n’en part tant qu’elle n’a pas de réponse.",
      "personTitle": "Un autre compte se connecte désormais pour {company}",
      "personBody": "{account} a été connecté à la place du précédent. Si vous ne le connaissez pas, déconnectez-le dans les modules.",
      "lookTitle": "Ce qui a été envoyé à {company} n’a pas été vérifié depuis des jours",
      "lookBody": "Chaque nuit, nous regardons si ce qui a été envoyé est resté identique là-bas. Cela échoue depuis trois jours : une modification, une suppression ou un doublon passerait inaperçu.",
      "clockTitle": "Rien ne part vers {company} : l’horloge de ce serveur est fausse",
      "clockBody": "Les horloges de ce serveur et de sa base de données diffèrent de plus de deux minutes. L’envoi attend qu’elles concordent, pour que rien ne soit envoyé deux fois."
    }
  },
  "dataKit": {
    "partFailed": "Cette partie de la page n’a pas pu être chargée. Rechargez la page pour réessayer."
  },
  "offline": {
    "name": "Sans réseau",
    "made": "Fait à {time}",
    "refused": "Refusé : {reason}",
    "old": "Il date de plusieurs jours et n’est donc pas envoyé tout seul.",
    "sending": "Envoi en cours",
    "waits": "Part tout seul dès qu’il y a du réseau",
    "sure": "Le retirer de ce téléphone ? Il ne sera pas envoyé.",
    "takeOff": "Retirer",
    "keep": "Garder",
    "tell": "Prévenir le bureau",
    "sendOld": "Envoyer quand même",
    "nothing": "Rien n’est gardé sur ce téléphone pour le moment.",
    "nothingMore": "Sans réseau, cette page ne s’ouvrira pas ici.",
    "memory": "Ce que vous enregistrez sans réseau est perdu à la fermeture de cette page.",
    "asOf": "Pas de réponse du serveur. Vous voyez l’état de {time}.",
    "newerWaits": "Une version plus récente de cette page s’ouvrira quand tout sera envoyé.",
    "newer": "Une version plus récente de cette page est là.",
    "openNewer": "L’ouvrir",
    "count": "{count, plural, =0 {Rien n’attend d’être envoyé} one {# saisie attend d’être envoyée} many {# saisies attendent d’être envoyées} other {# saisies attendent d’être envoyées}}",
    "countRefused": "{count, plural, one {# refusée} many {# refusées} other {# refusées}}",
    "title": "En attente d’envoi"
  },
  "kept": {
    "away": "Pas de réseau. Cette page vient de votre téléphone, état de {time}.",
    "back": "Le réseau est revenu.",
    "whole": "Ouvrir tout Adminium",
    "refused": {
      "title": "Reconnectez-vous",
      "body": "Ce qui était gardé sur ce téléphone est supprimé. Ce qui n’a pas été envoyé est toujours là et partira dès que vous serez reconnecté avec le même compte.",
      "open": "Se connecter"
    },
    "elsewhere": {
      "title": "Cette page a besoin d’une connexion",
      "body": "Il n’y a pas de réseau pour le moment. Ce qui a été gardé sur ce téléphone s’ouvre sans.",
      "open": "Ouvrir ce qui a été gardé"
    },
    "noAnswer": "Il n’y a pas de réseau, et rien n’est gardé pour cela sur votre téléphone.",
    "stranded": {
      "title": "Des saisies ne peuvent plus être envoyées",
      "body": "{count, plural, one {# saisie sur cet appareil vient} many {# saisies sur cet appareil viennent} other {# saisies sur cet appareil viennent}} d’une page qui n’est plus dans votre menu. Rien ne sera plus envoyé de là. Tout est supprimé quand vous vous déconnectez."
    }
  },
  "rowsLeft": {
    "title": "{name} a laissé quelque chose en suspens",
    "body": "Des lignes enregistrées sans sa réponse l’attendent encore, et Adminium ne redemande plus de lui-même : {rows}. Ouvrez Modules pour les voir, les faire calculer ou les fermer."
  },
  "ruleStops": {
    "title": "{name} ne peut pas être interrogé sur {table}",
    "switchedOff": "Il est désactivé pour l’application qui tient {table}. Des lignes enregistrées là attendent : {rows}. Activez-le pour cette application et elles seront calculées, ou fermez-les dans Modules.",
    "notConnected": "Il n’est plus relié à l’application qui tient {table}. Des lignes enregistrées là attendent : {rows}. Reliez-le de nouveau et elles seront calculées, ou fermez-les dans Modules.",
    "ruleOff": "Sa règle sur {table} est désactivée. Des lignes enregistrées là auparavant attendent : {rows}. Activez la règle et elles seront calculées, ou fermez-les dans Modules.",
    "invalid": "Sa règle sur {table} nomme quelque chose que le module n’a pas. Des lignes enregistrées là attendent : {rows}. Mettez à jour l’application ou le module, ou modifiez la règle, et elles seront calculées. Vous pouvez aussi les fermer dans Modules."
  }
} as const;
