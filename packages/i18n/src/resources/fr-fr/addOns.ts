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
      "namesLeftBody": "Certains événements de l’agenda {calendar} n’ont pas pu être supprimés avant la fin de cette connexion. Demandez à {person} de les y supprimer.",
      "accessTitle": "Mettez fin vous-même à l’accès chez {provider}",
      "accessBody": "La connexion de {account} est supprimée ici, mais {provider} n’a pas confirmé la fin de l’accès. Connectez-vous là-bas, ouvrez la liste des applications connectées et retirez celle-ci.",
      "accessBodyAt": "La connexion de {account} est supprimée ici, mais {provider} n’a pas confirmé la fin de l’accès. Connectez-vous sur {url} et retirez-y cette application."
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
      "holdSetting": "Un réglage de votre service de comptabilité doit d’abord être changé. Les pages de comptabilité disent lequel. Ce qui attend part ensuite tout seul.",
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
    },
    "refused": {
      "gone": "Cet élément n’existe plus ici. Rechargez la page.",
      "closed": "Cette comptabilité est fermée ici. Rouvrez-la d’abord.",
      "down": "Le service de comptabilité est injoignable pour le moment. Réessayez dans quelques minutes.",
      "busy": "Un envoi ou une création est en cours. Réessayez dans une minute.",
      "settings": "Il manque encore quelque chose dans les réglages du module : {settings}. Complétez-les, puis réessayez.",
      "otherCompanyOpen": "Une autre comptabilité est encore ouverte ici. Fermez-la d’abord.",
      "noAccount": "Le compte de la comptabilité n’est plus connecté. Reconnectez-le dans Modules.",
      "badDay": "Cette date ne convient pas ici. Choisissez-en une autre.",
      "beforeStart": "La comptabilité commence ici le {day}. Choisissez ce jour ou un jour plus tard.",
      "nameDiffers": "La société porte maintenant un autre nom que celui que vous avez vu. Rechargez la page et vérifiez de nouveau.",
      "customerFields": "Ce fichier a besoin de données de vos clients : {fields}. Lisez cette liste et acceptez-la, puis ouvrez de nouveau la comptabilité.",
      "customerFieldsNone": "Ce fichier n’a plus besoin d’aucune donnée de vos clients. Rechargez la page, puis ouvrez de nouveau la comptabilité.",
      "notByFile": "Cette comptabilité est envoyée à un service : il n’y a pas de fichier à créer.",
      "monthNotOver": "Le mois n’est pas terminé : {month}. Son fichier pourra être créé une fois le mois fini.",
      "monthNotIn": "La fin du mois ({month}) n’a pas encore été collectée pour : {apps}. Cela se fait tout seul une fois le dernier jour terminé là-bas. Réessayez dans une heure.",
      "openProblems": "{count, plural, one {Une écriture de {month} vous attend encore : {numbers}. Occupez-vous-en d’abord, ou créez le fichier sans elle.} many {# écritures de {month} vous attendent encore : {numbers}. Occupez-vous-en d’abord, ou créez le fichier sans elles.} other {# écritures de {month} vous attendent encore : {numbers}. Occupez-vous-en d’abord, ou créez le fichier sans elles.}}",
      "nothingToWrite": "Rien de nouveau à écrire pour {month}. Ce qui pouvait partir est déjà dans un fichier.",
      "noFileMade": "Le fichier de {month} n’a pas pu être écrit. Rien n’est perdu : toutes les écritures attendent, et un fichier précédent est conservé. Vérifiez les réglages du module, puis réessayez.",
      "held": "L’envoi est arrêté pour le moment. Ouvrez la comptabilité pour voir pourquoi, et faites-le d’abord reprendre.",
      "handedAlready": "Ce fichier est déjà marqué comme remis. Ce qui est nouveau ira dans le suivant.",
      "noAnswerYet": "{count, plural, one {Une écriture n’a pas encore de réponse du service de comptabilité. Attendez-la, ou fermez quand même et vérifiez vous-même là-bas.} many {# écritures n’ont pas encore de réponse du service de comptabilité. Attendez-la, ou fermez quand même et vérifiez vous-même là-bas.} other {# écritures n’ont pas encore de réponse du service de comptabilité. Attendez-la, ou fermez quand même et vérifiez vous-même là-bas.}}",
      "noSuchAccount": "Le compte choisi pour « {line} » n’existe pas dans votre comptabilité. Choisissez-en un autre.",
      "noTaxHere": "« {line} » ne prend pas de code de taxe. Laissez-le vide.",
      "noSuchTaxCode": "Le code de taxe choisi pour « {line} » n’existe pas dans votre comptabilité. Choisissez-en un autre.",
      "otherRate": "Le code de taxe choisi pour « {line} » a un autre taux. Choisissez-en un avec le même taux.",
      "noRate": "Le taux de taxe de « {line} » est inconnu. Choisissez un code de taxe qui indique son taux.",
      "needsAnswer": "Une question sur ce réglage reste ouverte. Répondez-y d’abord, puis activez-le.",
      "wentAlready": "À partir du {day}, quelque chose est déjà dans la comptabilité, ou quelqu’un a pris une décision. Ce premier jour reste donc. Rien n’a été modifié.",
      "changed": "Cela a changé entre-temps. Rechargez la page, regardez de nouveau, puis décidez.",
      "cardsWent": "Des cartes cadeaux sont déjà dans la comptabilité selon votre choix précédent. Cette réponse reste donc. Avec une autre, leur taxe manquerait ou compterait deux fois. Demandez à votre conseiller fiscal si cela doit changer.",
      "notClosed": "Seule une écriture dont le mois est clôturé dans la comptabilité peut partir à une autre date.",
      "noReason": "Indiquez pourquoi.",
      "noTestPayment": "Cette écriture n’a pas été écartée à cause d’un paiement test. Il n’y a rien à reprendre.",
      "endsByItself": "Cet arrêt prend fin tout seul dès que sa cause disparaît. Vous n’avez rien à faire.",
      "stuck": "Cette écriture ne peut pas partir ainsi. Ouvrez-la pour voir ce qui ne va pas et que faire.",
      "cannot": "Ce n’est pas possible avec cette écriture. Rechargez-la et regardez de nouveau.",
      "goesByItself": "Il n’y a rien à régler à la main ici. Cela part tout seul dans la comptabilité, ou attend votre accord.",
      "seenInComparison": "Ceci a été modifié dans l’application, pas dans le service de comptabilité. Ouvrez la comparaison du mois et marquez-le comme vu à cet endroit."
    },
    "stuck": {
      "noMatch": "Aucun compte n’est choisi pour « {line} ». Choisissez-en un sous Correspondances, et {number} continuera.",
      "notMatched": "La comptabilité ne connaît plus un compte ou un code de taxe utilisé par {number}. Choisissez-le de nouveau sous Correspondances, et {number} continuera.",
      "targetMissing": "La facture liée à {number} n’est plus dans la comptabilité. Rétablissez-la là-bas et renvoyez {number}, ou écartez cette écriture.",
      "refused": "Le service de comptabilité n’a pas accepté {number}. Cherchez-y la cause, puis renvoyez. Ou saisissez cette écriture là-bas à la main et écartez-la ici.",
      "noNumber": "Il manque un numéro, et la comptabilité en a besoin. Ajoutez-le dans l’application, puis envoyez.",
      "tooLong": "Le numéro {number} est trop long pour la comptabilité. Raccourcissez-le dans l’application, ou saisissez l’écriture là-bas à la main et écartez-la ici.",
      "zeroDay": "La comptabilité n’accepte pas un jour dont le total est nul. Saisissez {number} là-bas à la main si vous en avez besoin, et écartez-le ici.",
      "baseMissing": "{number} dépend d’une écriture qui n’est pas dans la comptabilité. Envoyez-la d’abord, ou écartez aussi celle-ci.",
      "rowTaken": "Une partie de ceci est déjà dans une autre écriture. Écartez l’une des deux.",
      "changedSince": "{number} a été modifié après l’accord de quelqu’un. Regardez de nouveau, puis envoyez.",
      "noAnswer": "Le service de comptabilité n’a jamais dit s’il avait pris {number}. Cherchez-le là-bas. Dites ensuite ici qu’il y est, ou faites-le chercher de nouveau.",
      "notThere": "{number} date d’avant votre premier jour ici et n’a pas été trouvé dans la comptabilité. Il n’est pas créé. Saisissez-le là-bas à la main, ou écartez-le.",
      "differs": "{number} est dans la comptabilité avec d’autres montants. Corrigez-les là-bas, ou dites ici que c’est la même chose.",
      "twice": "{number} est deux fois dans la comptabilité. Supprimez-en un là-bas, puis faites-le chercher de nouveau.",
      "void": "{number} a été annulé dans la comptabilité. Rétablissez-le là-bas, ou écartez-le ici.",
      "numberUsed": "Le numéro {number} désigne autre chose dans la comptabilité. Changez l’un des deux, ou dites ici que c’est la même chose.",
      "notInFile": "Le fichier ne peut pas contenir {number}. Modifiez-le dans l’application, ou saisissez-le à la main et écartez-le ici.",
      "sums": "Les montants de {number} ne tombent pas juste : rien n’a été envoyé. Vérifiez ses lignes et ses paiements dans l’application.",
      "planLimit": "Votre abonnement au service de comptabilité n’en permet pas plus pour le moment, {number} n’a donc pas été accepté. Prenez-y une formule plus grande ou attendez le mois prochain, puis renvoyez. Ou saisissez cette écriture là-bas à la main et écartez-la ici."
    },
    "check": {
      "someOrders": "Une ou plusieurs commandes",
      "orderTotal": "{orders} : les parties de la commande ne donnent pas son total. Corrigez-la dans l’application, ou retirez-la du jour.",
      "orderPaid": "{orders} : l’application compte un autre montant payé que la somme des paiements. Vérifiez les paiements, ou retirez la commande du jour.",
      "refundTotal": "{orders} : ce qu’un remboursement indique comme rendu pour chaque partie ne donne pas le montant versé. Corrigez-le dans l’application, ou retirez la commande du jour.",
      "orderState": "{orders} : la commande a un statut que l’application n’explique pas à la comptabilité. Changez le statut, ou retirez la commande du jour.",
      "orderRate": "{orders} : la commande contient de la taxe, mais son taux manque. Saisissez le taux dans l’application, ou retirez la commande du jour.",
      "currency": "{orders} : une même commande contient deux devises. Corrigez-la dans l’application, ou retirez-la du jour.",
      "dayPayments": "{orders} : un paiement a été compté ce jour-là mais pas retrouvé avec sa commande, ou l’inverse. Vérifiez les paiements de la commande, ou retirez-la du jour.",
      "daySales": "{orders} : une vente a été comptée ce jour-là mais pas retrouvée, ou l’inverse. Vérifiez la commande, ou retirez-la du jour.",
      "daySides": "{orders} : les ventes et les paiements ne donnent pas la même somme. Vérifiez la commande, ou retirez-la du jour.",
      "sample": "{orders} : ce sont des données d’exemple ou un test. Cela ne va jamais dans la comptabilité. Retirez-les du jour.",
      "invoiceLines": "{orders} : les lignes de la facture ne donnent pas ses montants. Corrigez-la dans l’application, ou écartez-la.",
      "invoiceTotal": "{orders} : le net et la taxe de la facture ne donnent pas son total. Corrigez-la dans l’application, ou écartez-la.",
      "party": "{orders} : la facture n’indique aucun client. Ajoutez-en un dans l’application, et elle continuera. Si le client a été supprimé, envoyez-la au contact collectif, ou saisissez-la à la main dans la comptabilité et écartez-la ici.",
      "customerRemoved": "{orders} : le client a été supprimé dans l’application avant l’envoi à la comptabilité. Rien ne part plus tout seul. Envoyez l’écriture au contact collectif, ou saisissez-la à la main dans la comptabilité et écartez-la ici.",
      "creditCustomerRemoved": "{orders} : le client a été supprimé dans l’application avant l’envoi de cet avoir à la comptabilité. Il ne part plus tout seul. Envoyez-le sans le nom, pour la facture qui est déjà dans la comptabilité. Ou saisissez-le à la main et écartez-le ici."
    },
    "refund": {
      "unnamed": "{order} : {sum} du remboursement concernent des éléments pour lesquels il n’indique aucun montant, comme une livraison ou une carte cadeau. La somme y a été comptabilisée.",
      "more": "{order} : le remboursement a versé {sum} de plus que ce qu’il indique comme retourné. La différence a été comptabilisée sur le reste de la commande.",
      "less": "{order} : le remboursement a versé {sum} de moins que ce qu’il indique comme retourné. Le montant de chaque taux de taxe a été réduit en conséquence."
    },
    "why": {
      "dayNotOver": "La journée n’est pas terminée. Cela partira ensuite tout seul vers la comptabilité.",
      "nextDay": "Cela partira tout seul vers la comptabilité avec la prochaine journée.",
      "nextLook": "Cette journée est encore en cours de collecte. Cela partira tout seul.",
      "onItsWay": "C’est en route vers la comptabilité. Vous n’avez rien à faire.",
      "needsYes": "Cela attend votre accord. Regardez, puis envoyez ou écartez.",
      "needsYou": "C’est bloqué et cela a besoin de vous. Ouvrez l’écriture pour voir pourquoi.",
      "closedMonth": "Son mois est clôturé dans la comptabilité. Envoyez-la à une date d’un mois ouvert, ou écartez-la.",
      "correctionsOff": "Cela a été modifié après l’envoi, et les corrections sont désactivées. Activez-les. Ou corrigez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "rowGone": "C’est dans la comptabilité, mais cela a été supprimé ici. Corrigez-le à la main dans la comptabilité si c’était une erreur, puis indiquez ici que c’est réglé.",
      "sample": "C’est dans la comptabilité, mais cela compte ici comme donnée d’exemple. Annulez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "tooOld": "C’est trop ancien pour être collecté. Saisissez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "changed": "Cela a été modifié ici après l’envoi. Corrigez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "changedSums": "Cela a été modifié ici après l’envoi. Le montant envoyé était de {before}, il est maintenant de {after}. Assurez-vous que la comptabilité indique {after}, puis indiquez ici que c’est réglé.",
      "leftOut": "Quelqu’un l’a laissé de côté. Remettez-le s’il doit aller dans la comptabilité. Sinon, indiquez ici que c’est réglé.",
      "testPayment": "Il n’y a eu qu’un paiement de test, donc ce n’est pas dans la comptabilité. Si c’était une vraie vente, dites-le, et elle part avec le jour suivant. Vous pouvez revenir là-dessus. Si ce n’était qu’un essai, indiquez ici que c’est réglé.",
      "open": "C’est dans la comptabilité, mais ce qui a été vendu et ce qui a été payé ne sont pas encore égaux.",
      "incomplete": "Sa date ou sa devise manque ici. Saisissez-la, et cela ira de soi-même dans la comptabilité.",
      "noOrder": "Ce paiement n’indique aucune commande, donc personne ne sait à quoi il correspond. Reliez-le à sa commande. Ou saisissez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "notSent": "La facture n’a jamais été envoyée. Envoyez-la, ou retirez-en le paiement.",
      "otherCurrency": "C’est dans la comptabilité dans une autre devise qu’ici. Corrigez-le à la main dans la comptabilité, puis indiquez ici que c’est réglé.",
      "byHand": "Vous avez corrigé la comptabilité à la main, et cela a été modifié ici depuis. Comparez les deux, puis indiquez à nouveau ici que c’est réglé.",
      "byHandSums": "Vous avez corrigé la comptabilité à la main, et cela a été modifié ici depuis. Le montant envoyé était de {before}, il est maintenant de {after}. Assurez-vous que la comptabilité indique {after}, puis indiquez à nouveau ici que c’est réglé.",
      "realSale": "Il n’y a eu qu’un paiement de test. C’est dans la comptabilité parce que quelqu’un a dit que c’était une vraie vente.",
      "noWay": "Cette écriture de carte cadeau n’indique pas comment elle a été payée. Elle n’a donc pas été envoyée. Saisissez-la à la main dans la comptabilité, puis confirmez ici que vous vous en êtes occupé.",
      "beforeStart": "Sa date est antérieure au début de la comptabilité, donc cela n’est jamais comptabilisé tout seul. Si l’argent est arrivé plus tard, indiquez le jour où il est arrivé, et cela partira tout seul dans la comptabilité. Si la date est juste, assurez-vous que la comptabilité l’a bien, puis indiquez ici que c’est réglé.",
      "notAsThen": "C’était déjà là au début de la comptabilité, et cela a été supprimé ou modifié ici depuis. Si cela a été saisi à nouveau avec une date plus récente, la comptabilité a peut-être cet argent deux fois. Corrigez-le à la main dans la comptabilité si c’est faux, puis indiquez ici que c’est réglé.",
      "notEntered": "Tout l’argent de cette vente n’a pas été saisi dans l’application. Cette partie de la vente n’est pas dans la comptabilité, comme vous l’avez choisi.",
      "cardsDiffer": "Ce qu’il reste sur les cartes cadeaux n’est pas ce que la comptabilité doit, et aucune autre ligne ici ne dit pourquoi. Comparez l’historique des cartes avec les écritures de ces jours, saisissez l’écart à la main, puis confirmez ici que vous vous en êtes occupé."
    },
    "leftOut": {
      "gone": "Cela a été annulé dans l’application avant l’envoi. Il n’y a rien à faire.",
      "beforeStart": "Cela date d’avant votre premier jour ici. Rien n’est envoyé, car c’est à vous de le saisir.",
      "opening": "C’est ce qui restait ouvert la veille de votre premier jour. Cela sert seulement à comparer et n’est jamais envoyé.",
      "nothing": "Le total est nul. Il n’y a rien à envoyer.",
      "less": "Cela a été rendu avant votre premier jour. C’est seulement conservé ici et jamais envoyé.",
      "nothingOpen": "Rien n’était ouvert la veille au soir de votre premier jour. Il n’y a rien à faire.",
      "changed": "Vous avez écarté cette journée, et ses chiffres ont été modifiés ici depuis. Envoyez la différence, ou écartez-la si la comptabilité est déjà juste.",
      "changedSums": "Vous avez écarté cette journée, et ses chiffres ont été modifiés ici depuis. Son total était de {before}, dont {taxBefore} de taxe, et il est maintenant de {after}, dont {taxAfter} de taxe. Envoyez la différence, ou écartez-la si la comptabilité est déjà juste.",
      "changedSplit": "Vous avez écarté cette journée, et ses chiffres ont été modifiés ici depuis. Son total reste de {after}, dont {taxAfter} de taxe, mais les ventes ou les paiements sont répartis autrement. Envoyez la différence, ou écartez-la si la comptabilité est déjà juste."
    },
    "line": {
      "atRate": "{line} à {rate}",
      "sales": "Ventes",
      "delivery": "Livraison",
      "packs": "Forfaits",
      "memberships": "Abonnements",
      "cards": "Cartes cadeaux",
      "open": "Payé d’avance ou encore dû",
      "tips": "Pourboires",
      "rounding": "Arrondi",
      "over": "Écart de caisse",
      "cash": "Espèces",
      "card": "Carte",
      "transfer": "Virement",
      "online": "Paiements en ligne",
      "exempt": "Ventes exonérées",
      "reverseCharge": "Autoliquidation",
      "cardsOther": "Cartes cadeaux corrigées ou clôturées"
    },
    "collectiveContact": "Clients divers",
    "customer": {
      "name": "nom",
      "email": "adresse e-mail",
      "address": "adresse",
      "taxNumber": "numéro fiscal",
      "country": "pays"
    },
    "proof": {
      "equal": "Identique : la comptabilité contient tout ce que dit l’application.",
      "equalSeen": "{count, plural, one {Identique. Une ligne a été réglée à la main.} other {Identique. # lignes ont été réglées à la main.}}",
      "differs": "Pas encore identique. Les listes disent ce qui manque et ce qui vient ensuite.",
      "undated": "{count, plural, one {Une ligne n’a pas de date. Elle se trouve à côté des mois.} other {# lignes n’ont pas de date. Elles se trouvent à côté des mois.}}",
      "undatedMore": "Plus de {count} lignes n’ont pas de date. Les plus récentes se trouvent à côté des mois.",
      "cardsNotSent": "Les cartes vendues dans {app} ne sont pas envoyées : {count} en {month}, {sum}. Saisissez-les à la main dans la comptabilité.",
      "cardsEqual": "Les cartes cadeaux concordent : la comptabilité doit autant que ce qu’il reste sur les cartes.",
      "cardsDiffer": "Les cartes cadeaux et la comptabilité ne concordent pas encore : {sum} d’écart, dans {apps}. Comparez l’historique des cartes avec les écritures de ces jours.",
      "cardsNotAll": "Les cartes cadeaux concordent avec ce qui a été envoyé. Mais {apps} a vendu ou utilisé des cartes pendant que ses journées n’étaient pas envoyées : {sum} à saisir à la main dans la comptabilité.",
      "cardsWait": "Les cartes cadeaux ne sont pas encore comparées : les journées de {apps} n’ont pas encore été parcourues."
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
