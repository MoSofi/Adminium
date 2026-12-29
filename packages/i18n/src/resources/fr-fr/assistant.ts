// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/assistant.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "actions": {
    "saved": "Enregistré"
  },
  "ask": {
    "continue": "Continuer",
    "pick": "Choisissez une option dans chaque groupe",
    "picked": "Choisi : {labels}",
    "ready": "Prêt",
    "waiting": "En attente de vous"
  },
  "audit": {
    "note": "Chaque action est consignée dans le journal d’audit"
  },
  "automation": {
    "action1": "Ouvrir dans le générateur",
    "action2": "Enregistrer la règle (désactivée)",
    "blurb": "Connaît cette page : {rules, plural, one {# règle} other {# règles}} · {templates, plural, one {# modèle d’e-mail actif} other {# modèles d’e-mail actifs}} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "chip1": "Envoyer un e-mail de remerciement au client quand sa commande est expédiée",
    "chip2": "Prévenir les administrateurs quand un nouveau client est ajouté",
    "chip3": "Chaque matin, signaler les commandes dont la date requise est dépassée",
    "confirm": {
      "body": "{name} va ajouter « {title} » aux Règles d’automatisation, désactivée. Rien ne s’exécute tant que vous ne l’activez pas.",
      "bodyOpen": "{name} va ajouter « {title} » aux Règles d’automatisation, désactivée, et l’ouvrir dans le générateur.",
      "button": "Enregistrer désactivée",
      "title": "Enregistrer cette règle ?"
    },
    "echo": {
      "editor": "Enregistrée désactivée. Ouverture dans le générateur.",
      "saved": "Enregistrée dans les Règles d’automatisation, désactivée."
    },
    "greeting": "Je vois vos règles d’automatisation, vos modèles d’e-mail actifs et les tables que votre rôle peut lire.",
    "greetingSub": "Décrivez ce qui doit se passer et quand, et je rédigerai la règle. Elle est enregistrée désactivée jusqu’à ce que vous l’activiez.",
    "page": "Règles d'automatisation",
    "placeholder": "Décrivez la règle dont vous avez besoin…",
    "readPage": "Règles d’automatisation · {rules, plural, one {# règle} other {# règles}} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "scopePrimary": "automations",
    "workTitle": "Nouvelle règle rédigée",
    "applied": "Appliqué à cette règle. Elle n’est pas encore enregistrée.",
    "apply": "Appliquer à cette règle",
    "handoff": "Ouvrez les modèles d’e-mail pour en rédiger un.",
    "handoffSub": "Cette conversation vous suit.",
    "handoffOpen": "Ouvrir les modèles d’e-mail",
    "waiting": "En attente d’un modèle",
    "savedOff": "Sera enregistrée désactivée",
    "notSaved": "Rien n’est enregistré tant que vous n’enregistrez pas la règle.",
    "workTitleChange": "Règle ouverte modifiée"
  },
  "button": "Demander à {name}",
  "buttonTitle": "Interroger {name} sur cette page",
  "close": "Fermer",
  "composer": {
    "send": "Envoyer",
    "working": "Travail en cours…"
  },
  "mic": {
    "speak": "Parler à {name}",
    "stop": "Arrêter l’écoute",
    "listening": "À l’écoute",
    "asking": "Autorisez le microphone pour parler à {name}",
    "working": "Transcription de vos paroles…",
    "check": "Vérifiez le texte, puis envoyez.",
    "stopped": "Arrêté à {minutes, plural, one {# minute} other {# minutes}}.",
    "blocked": "Le microphone est bloqué pour ce site. Autorisez-le dans la barre d’adresse de votre navigateur.",
    "used": "Le temps de parole est épuisé pour aujourd’hui.",
    "failed": "Cela n’a pas fonctionné. Réessayez.",
    "noticeProvider": "Ce que vous dites est envoyé à {provider} pour être transcrit. Rien n’est conservé.",
    "noticeBrowser": "Ce que vous dites est transcrit par le service vocal de votre navigateur.",
    "noticeOk": "OK",
    "ownService": "le service de modèles de votre serveur"
  },
  "speak": {
    "play": "Lire à voix haute",
    "stop": "Arrêter la lecture",
    "settings": "Lecture à voix haute",
    "readAloud": "Lire les réponses à voix haute",
    "speed": "Vitesse",
    "voice": "Voix",
    "voiceDefault": "Celle du navigateur",
    "draft": "Il y a un brouillon à regarder.",
    "proposal": "J’ai affiché à l’écran ce qui changerait, pour que vous le regardiez."
  },
  "confirm": {
    "cancel": "Annuler"
  },
  "details": {
    "checks": "Vérifications",
    "figures": "Chiffres",
    "figuresValue": "{blocks, plural, one {# bloc chiffré} other {# blocs chiffrés}}",
    "format": "Format",
    "formatEmailValue": "E-mail Adminium · {blocks, plural, one {# bloc} other {# blocs}}",
    "formatInvoiceValue": "Modèle de facture Adminium · {sections, plural, one {# section active} other {# sections actives}}",
    "lines": "Lignes",
    "linesValue": "{lines, plural, one {# ligne} other {# lignes}} · {total}",
    "noChecks": "aucune déclarée",
    "none": "aucune",
    "notPublished": "Non publié",
    "notPublishedValue": "enregistré comme brouillon",
    "notTouched": "Intact",
    "notTouchedValue": "aucune ligne client modifiée, aucun e-mail envoyé",
    "record": "Enregistrement",
    "recordValue": "document de facture · 1 nouvelle ligne · statut brouillon",
    "sources": "Sources lues",
    "sourcesChosen": "Sources choisies",
    "taxLines": "Lignes de TVA",
    "taxLinesValue": "{rate} %",
    "tokens": "Jetons",
    "tokensValue": "{in} en entrée · {out} en sortie",
    "variables": "Variables"
  },
  "diff": {
    "adds": "+{n}",
    "against": "Comparé à {name}",
    "dels": "−{n}",
    "new": "Nouveau {kind} — champs qui seront écrits",
    "truncated": "La comparaison a été tronquée — ouvrez le brouillon pour voir la suite."
  },
  "draft": {
    "account": "Compte",
    "draft": "brouillon",
    "due": "Échéance",
    "issued": "Émise",
    "lineCount": "{n, plural, one {# ligne} other {# lignes}}",
    "lines": "Lignes récupérées",
    "notTouched": "Aucune ligne client n’est modifiée et aucun e-mail n’est envoyé.",
    "status": "Statut",
    "template": "Modèle",
    "total": "Total"
  },
  "echo": {
    "applied": "Inséré dans l’éditeur — vérifiez les blocs mis en évidence."
  },
  "email": {
    "action1": "Envoyer un e-mail de test",
    "action2": "Ouvrir dans l’éditeur",
    "action3": "Enregistrer le modèle",
    "blurb": "Connaît cette page : {templates, plural, one {# modèle} other {# modèles}} · {campaigns, plural, one {# campagne} other {# campagnes}} · identité visuelle",
    "chip1": "Rédige une relance pour une facture impayée",
    "chip2": "Crée un rappel de rendez-vous, 3 jours avant",
    "chip3": "Traduis le modèle Bienvenue en allemand",
    "confirm": {
      "body": "{name} va créer « {title} » comme brouillon dans Modèles d’e-mail. Rien n’est envoyé aux clients tant que vous ne l’activez pas.",
      "bodyOpen": "{name} va créer « {title} » comme brouillon dans Modèles d’e-mail et l’ouvrir dans l’éditeur.",
      "button": "Enregistrer comme brouillon",
      "title": "Enregistrer comme nouveau modèle ?"
    },
    "echo": {
      "editor": "Enregistré comme modèle brouillon. Ouverture dans l’éditeur.",
      "sample": "Échantillon rendu pour {record}.",
      "saved": "Enregistré comme modèle brouillon.",
      "test": "Test envoyé à {email} avec des données d’exemple."
    },
    "greeting": "Je vois vos modèles d’e-mail — le format des blocs, votre identité visuelle et les variables que chaque modèle peut utiliser.",
    "greetingSub": "Décrivez l’e-mail qu’il vous faut : je le rédigerai au format de modèle d’Adminium, puis vous pourrez l’envoyer en test avant de l’enregistrer.",
    "language": {
      "saved": "Variante {locale} ajoutée comme brouillon."
    },
    "page": "Modèles d’e-mail",
    "placeholder": "Décrivez le modèle qu’il vous faut…",
    "readPage": "Modèles d’e-mail · {templates, plural, one {# modèle} other {# modèles}} · identité visuelle",
    "scopePrimary": "email_templates",
    "workTitle": "Nouveau modèle d’e-mail rédigé"
  },
  "error": {
    "generic": "Cela n’a pas fonctionné. Reposez la question.",
    "smtp": "L’e-mail n’est pas encore configuré. Ouvrez les paramètres d’e-mail pour ajouter un relais.",
    "tooLong": "Cette conversation est trop longue pour le modèle — démarrez une nouvelle session.",
    "tryAgain": "Réessayer",
    "modelFormat": "Ce modèle ne répond pas de la manière dont {name} a besoin. Choisissez un autre modèle dans Paramètres → IA.",
    "modelFormatAsk": "Ce modèle ne répond pas de la manière dont {name} a besoin. Demandez à un administrateur de choisir un autre modèle.",
    "setup": "Cette page n’a pas pu être lue pour l’instant. Reposez votre question.",
    "busy": "Votre dernière question est encore en cours. Attendez-la ou arrêtez-la d’abord.",
    "budget": "Cela s’est arrêté en cours de route : le quota du jour est épuisé.",
    "unreachable": "Rien ne répond à l’adresse du modèle. Vérifiez qu’il est lancé, puis réessayez.",
    "noModel": "Le modèle est introuvable : son fournisseur ne l’a pas. Choisissez un autre modèle dans Paramètres → IA.",
    "noModelAsk": "Le modèle est introuvable : son fournisseur ne l’a pas. Demandez à un administrateur d’en choisir un autre."
  },
  "invoiceTemplate": {
    "action1": "Voir un autre échantillon",
    "action2": "Ouvrir dans l’éditeur",
    "action3": "Enregistrer le modèle",
    "blurb": "Connaît cette page : {templates, plural, one {# modèle} other {# modèles}} · numérotation {pattern} · {invoices, plural, one {# facture} other {# factures}}",
    "chip1": "Crée un modèle pour les clients de l’UE avec autoliquidation de la TVA",
    "chip2": "Ajoute une section de pénalités de retard à l’un de mes modèles",
    "chip3": "Aligne l’un de mes modèles sur nos couleurs de marque",
    "confirm": {
      "body": "{name} va ajouter « {title} » aux Modèles de facture comme brouillon. Les factures existantes ne changent pas.",
      "bodyOpen": "{name} va ajouter « {title} » aux Modèles de facture comme brouillon et l’ouvrir dans l’éditeur.",
      "button": "Enregistrer comme brouillon",
      "title": "Enregistrer comme nouveau modèle de facture ?"
    },
    "echo": {
      "editor": "Enregistré comme brouillon. Ouverture dans l’éditeur.",
      "noSample": "Il n’y a ici aucune facture à partir de laquelle dessiner un exemple.",
      "sample": "Échantillon rendu pour {record}.",
      "saved": "Enregistré comme modèle brouillon.",
      "test": "Test envoyé à {email}."
    },
    "greeting": "Je vois vos modèles de facture, votre schéma de numérotation et les lignes de TVA que vos modèles utilisent.",
    "greetingSub": "Dites-moi le modèle qu’il vous faut : je le construirai au format de facture d’Adminium, puis je rendrai un échantillon avec de vraies données de compte.",
    "language": {
      "saved": "Variante {locale} ajoutée comme brouillon."
    },
    "page": "Modèles de facture",
    "placeholder": "Décrivez le modèle de facture qu’il vous faut…",
    "readPage": "Modèles de facture · {templates, plural, one {# modèle} other {# modèles}} · numérotation {pattern}",
    "scopePrimary": "invoice_templates",
    "workTitle": "Nouveau modèle de facture construit"
  },
  "invoices": {
    "action1": "Ouvrir dans l’éditeur",
    "action2": "Créer une facture brouillon",
    "blurb": "Connaît cette page : {invoices, plural, one {# facture} other {# factures}} · {templates, plural, one {# modèle} other {# modèles}} · votre rôle peut {write, select, true {écrire} other {lire}}",
    "chip1": "Crée une facture pour un client pour le mois dernier",
    "chip2": "Rédige une facture à partir des entrées non facturées du mois dernier",
    "chip3": "Liste les factures dont l’échéance est dépassée",
    "confirm": {
      "body": "{name} va ajouter cette facture aux Factures comme brouillon. Aucune ligne client n’est modifiée tant que vous ne l’envoyez pas.",
      "bodyOpen": "{name} va ajouter cette facture aux Factures comme brouillon et l’ouvrir dans l’éditeur.",
      "button": "Créer le brouillon",
      "title": "Créer cette facture brouillon ?"
    },
    "echo": {
      "editor": "Créée comme brouillon. Ouverture dans l’éditeur de facture.",
      "sample": "Échantillon rendu pour {record}.",
      "saved": "Créée comme brouillon. Elle est en haut du tableau.",
      "test": "Test envoyé à {email}."
    },
    "greeting": "Je vois la table des factures, vos modèles et les endroits d’où les données de facturation peuvent venir.",
    "greetingSub": "Dites-moi qui facturer : je demanderai quel modèle utiliser et d’où tirer les lignes avant de rédiger quoi que ce soit.",
    "language": {
      "saved": "Variante {locale} ajoutée comme brouillon."
    },
    "page": "Factures",
    "placeholder": "par ex. crée une facture pour un client pour le mois dernier…",
    "readPage": "Factures · {invoices, plural, one {# enregistrement} other {# enregistrements}} · votre rôle peut {write, select, true {écrire} other {lire}}",
    "scopePrimary": "invoices",
    "workTitle": "Facture rédigée"
  },
  "readOnly": {
    "noWrite": "Votre rôle peut consulter, rédiger et prévisualiser ici, mais pas enregistrer.",
    "noWriteTitle": "Votre rôle ne peut pas faire cela ici",
    "switchedOff": "L’enregistrement est désactivé pour {name} sur ce serveur.",
    "openSettings": "Ouvrir les réglages",
    "switchedOffTitle": "L’enregistrement est désactivé pour {name} sur ce serveur"
  },
  "report": {
    "action1": "Lancer l’aperçu complet",
    "action2": "Ouvrir dans le générateur",
    "action3": "Enregistrer le rapport",
    "blurb": "Connaît cette page : {reports, plural, one {# rapport} other {# rapports}} · {connection} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "chip1": "Quels clients demandent le plus de temps de support ? À vous de choisir les sources",
    "chip2": "Construis un rapport de rétention à partir des clients et des commandes",
    "chip3": "Crée un modèle de revue opérationnelle mensuelle",
    "confirm": {
      "body": "{name} va ajouter « {title} » aux Rapports. Il s’exécute à la demande — sans planification tant que vous n’en définissez pas une.",
      "bodyOpen": "{name} va ajouter « {title} » aux Rapports et l’ouvrir dans le générateur.",
      "button": "Enregistrer le rapport",
      "title": "Enregistrer ce rapport ?"
    },
    "echo": {
      "editor": "Enregistré dans Rapports. Ouverture dans le générateur.",
      "resampled": "Sources ré-exécutées — {n, plural, one {# chiffre mis à jour} other {# chiffres mis à jour}}.",
      "resampledRefused": "Sources ré-exécutées — {n, plural, one {# chiffre mis à jour} other {# chiffres mis à jour}} ; {refused, plural, one {# source illisible} other {# sources illisibles}}.",
      "resampledRefusedWhy": "Sources ré-exécutées — {n, plural, one {# chiffre mis à jour} other {# chiffres mis à jour}} ; {refused, plural, one {# source illisible} other {# sources illisibles}} : {why}",
      "sample": "Requête complète exécutée pour {record}.",
      "saved": "Enregistré dans Rapports. Ajoutez une planification depuis l’en-tête du rapport.",
      "test": "Test envoyé à {email}."
    },
    "greeting": "Je vois votre bibliothèque de rapports et les {tables, plural, one {# table} other {# tables}} que votre rôle peut lire dans {connection}.",
    "greetingSub": "Nommez les tables et la mise en page, ou dites-moi simplement la question : je choisirai les sources et vous montrerai pourquoi.",
    "language": {
      "saved": "Variante {locale} ajoutée comme brouillon."
    },
    "page": "Générateur de rapports",
    "placeholder": "Demandez un rapport, ou nommez les tables à utiliser…",
    "readPage": "Générateur de rapports · {reports, plural, one {# rapport} other {# rapports}} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "scopePrimary": "reports",
    "workTitle": "Rapport construit"
  },
  "scope": {
    "connection": "{connection} · {n, plural, one {# table} other {# tables}}",
    "extra": "+{n}",
    "title": "Données que cette session peut lire"
  },
  "steps": {
    "done": "terminé",
    "failed": "échec",
    "note": {
      "ready": "prêt",
      "warning": "{n, plural, one {# avertissement} other {# avertissements}}"
    },
    "readPage": "Page lue",
    "step": "étape {n}",
    "title": {
      "answered": "A cherché la réponse",
      "asked": "A une question pour vous",
      "failed": "N’a pas pu aboutir",
      "proposed": "A déterminé ce qui changerait"
    },
    "working": "Au travail"
  },
  "tabs": {
    "details": "Détails",
    "diff": "Diff",
    "preview": "Aperçu"
  },
  "tokens": {
    "hint": "~{n} jetons",
    "title": "Jetons utilisés dans cette session",
    "value": "{n} jetons"
  },
  "try": "Essayer",
  "tryFrom": "De {addOn}",
  "unavailable": {
    "askAdmin": "Demandez à un administrateur d’en configurer un.",
    "forbidden": "Vous n’avez pas la permission d’utiliser {name}.",
    "network": "Les fonctions réseau sortantes sont désactivées sur cette instance.",
    "noProvider": "Aucun fournisseur d’IA n’est encore configuré.",
    "settings": "Ouvrir Paramètres → IA"
  },
  "budget": {
    "usedUp": "Le quota du jour est épuisé. Il repart à {time}."
  },
  "data": {
    "page": "Cette page",
    "blurb": "Connaît cette page : {table} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "blurbNoTable": "Connaît cette page · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "greeting": "Je peux lire ce que cette page affiche, ainsi que les autres tables que votre rôle peut lire.",
    "greetingSub": "Posez une question sur les lignes affichées. Je réponds en mots, avec les chiffres, et j’indique les tables que j’ai lues.",
    "placeholder": "Posez une question sur ces données…",
    "chip1": "Combien de lignes sont affichées ici ?",
    "chip2": "Résume ce que cette page affiche",
    "chip3": "Qu’est-ce qui a changé le plus récemment ?",
    "workTitle": "Données lues",
    "scopePrimary": "cette page",
    "readPage": "{page} · {table} · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "readPageNoTable": "{tables, plural, one {# table lisible} other {# tables lisibles}}",
    "confirm": {
      "title": "Rien à enregistrer ici",
      "body": "{name} ne rédige rien sur cette page.",
      "button": "Fermer"
    }
  },
  "general": {
    "page": "Ce serveur",
    "blurb": "Connaît ce serveur · {tables, plural, one {# table lisible} other {# tables lisibles}}",
    "greeting": "Je peux lire les tables que votre rôle peut lire et vous dire où les choses se font.",
    "greetingSub": "Posez une question sur vos données ou sur l’endroit où modifier quelque chose. Je réponds en mots, avec un lien vers l’endroit.",
    "placeholder": "Posez une question sur ce serveur…",
    "chip1": "Où inviter un collègue ?",
    "chip2": "Que puis-je voir sur ce serveur ?",
    "chip3": "Quelle table contient le plus de lignes ?",
    "workTitle": "Recherche effectuée",
    "scopePrimary": "serveur",
    "readPage": "{tables, plural, one {# table lisible} other {# tables lisibles}}"
  },
  "answer": {
    "from": "Source :",
    "part": "{returned, number} lignes lues sur {total, number} dans {table}.",
    "nothingRead": "Rien n’a été lu pour cette réponse.",
    "readAgain": "Relire",
    "readAgainAsk": "{question} Lis les données pour répondre.",
    "forgot": "{name} n’a plus {count, plural, one {le premier message} other {les # premiers messages}} en tête."
  },
  "suggestion": {
    "open": "Ouvrir",
    "openLabel": "Ouvrir {addOn} dans Modules",
    "askAdmin": "Demandez à un administrateur de l’installer."
  },
  "panel": {
    "loading": "Chargement de la conversation…",
    "recordOpen": "{page} · {record} ouvert",
    "rowsShown": "{page} · {rows, plural, one {# ligne affichée} other {# lignes affichées}}",
    "new": "Nouvelle conversation",
    "earlier": "{count, plural, one {# message antérieur n’est pas affiché} other {# messages antérieurs ne sont pas affichés}}.",
    "onPage": "sur {page}",
    "closedElsewhere": "Cette conversation a été fermée dans une autre fenêtre.",
    "stillWorking": "{name} travaille encore sur votre dernière question.",
    "stop": "Arrêter",
    "pageDialog": "Fermez ce qui est ouvert sur la page pour utiliser {name}.",
    "aged": "Votre conversation précédente a été fermée en raison de son ancienneté."
  },
  "chip": {
    "selected": "{count, plural, one {# sélectionnée} other {# sélectionnées}}",
    "record": "L’enregistrement ouvert",
    "filtered": "{rows, plural, one {# ligne filtrée} other {# lignes filtrées}}",
    "filteredUnknown": "Lignes filtrées",
    "remove": "Demander sans « {label} »"
  },
  "parked": {
    "madeOn": "Créé sur {page}.",
    "open": "Ouvrir {page} pour utiliser ce brouillon",
    "deleted": "Le document de ce brouillon a été supprimé."
  },
  "proposal": {
    "checking": {
      "title": "Une modification à confirmer",
      "line": "Vérification de ce qui changerait…"
    },
    "badge": {
      "replaced": "Remplacée",
      "expired": "Expirée",
      "cancelled": "Annulée",
      "parked": "En attente"
    },
    "replaced": "Autre chose a été demandé ensuite. Rien n’a été modifié.",
    "expired": "Cette proposition date de 30 minutes. Redemandez.",
    "overCap": "Cela fait {count} modifications ; on peut en confirmer {cap} au plus à la fois. Pour davantage, utilisez les outils groupés de la page.",
    "applying": "En cours…",
    "undone": "Annulé. Tout est comme avant.",
    "undonePart": "{count, plural, one {# modification a été annulée} other {# modifications ont été annulées}}.",
    "undoneRest": "Le reste demeure modifié.",
    "interrupted": "Cela s’est arrêté en cours de route.",
    "group": {
      "done": "Fait",
      "check": "À vérifier",
      "checkLine": "L’enregistrement a été coupé. La ligne a peut-être changé, peut-être pas.",
      "notTried": "Non tenté",
      "shared": "{field} {arrow} {value} sur {count, plural, one {# ligne} other {# lignes}}"
    },
    "openHome": "Ouvrir {page}",
    "notTried": "Non tenté : trop de requêtes à la fois. Redemandez dans une minute.",
    "again": "Proposer le reste à nouveau",
    "againAsk": "Propose à nouveau les modifications qui n’ont pas été faites :\n{rows}",
    "undo": "Annuler",
    "undoSome": "Annuler {count} sur {total}",
    "undoPassed": "Le délai pour annuler est passé.",
    "noUndo": "Cela ne peut pas être annulé d’ici.",
    "noUndoSome": "{count, plural, one {# modification ne peut pas être annulée} other {# modifications ne peuvent pas être annulées}} d’ici.",
    "notChanged": "{count, plural, one {Celle-ci n’a pas été modifiée} other {Ces # n’ont pas été modifiées}} :",
    "cancelled": "Rien n’a été modifié.",
    "parked": "Ouvrez {page} pour l’utiliser.",
    "someRefused": "{refused} sur {count, plural, one {# modification} other {# modifications}} ne peuvent pas être faites.",
    "changedSince": "Cela a changé depuis qu’on vous l’a montré. Regardez à nouveau avant de confirmer.",
    "fix": "Demander à {name} de corriger",
    "fixAsk": "Une partie ne peut pas être faite. Corrige ces points et propose-le à nouveau, avec les noms de colonnes de la table ; ne retire que ce qui est impossible :\n{reasons}",
    "send": {
      "template": "Modèle",
      "subject": "Objet",
      "to": "À",
      "roles": "toutes les personnes ayant le rôle {roles} ({count, plural, one {# personne} other {# personnes}})",
      "open": "Ouvrir le modèle",
      "skipped": "{count, plural, one {# personne s’est désinscrite et ne reçoit} other {# personnes se sont désinscrites et ne reçoivent}} rien."
    },
    "more": "{count} de plus. Ouvrez en grand pour tout voir.",
    "irreversible": "Cela ne peut pas être annulé.",
    "chosen": "{picked} sur {count} choisies",
    "large": "Ouvrir en grand",
    "doc": {
      "email": "modèle d’e-mail",
      "report": "rapport",
      "rule": "règle",
      "invoice": "facture",
      "invoiceTemplate": "modèle de facture"
    },
    "ask": {
      "change": "Modifier {count, plural, one {# ligne} other {# lignes}}",
      "add": "Ajouter {count, plural, one {# ligne} other {# lignes}}",
      "delete": "Supprimer {count, plural, one {# ligne} other {# lignes}}",
      "save": "Enregistrer comme nouveau : {what}",
      "saveOver": "Enregistrer par-dessus « {name} »",
      "deleteDoc": "Supprimer « {name} »",
      "deleteDocs": "Supprimer {count, plural, one {# document} other {# documents}}",
      "send": "Envoyer à {count, plural, one {# personne} other {# personnes}}",
      "mixed": "Faire {count, plural, one {# modification} other {# modifications}}"
    },
    "done": {
      "changePart": "{done} sur {count, plural, one {# ligne} other {# lignes}} modifiées.",
      "part": "{done} sur {count, plural, one {# modification} other {# modifications}} faites.",
      "change": "{count, plural, one {# ligne modifiée} other {# lignes modifiées}}.",
      "add": "{count, plural, one {# ligne ajoutée} other {# lignes ajoutées}}.",
      "delete": "{count, plural, one {# ligne supprimée} other {# lignes supprimées}}.",
      "save": "Enregistré.",
      "deleteDoc": "{count, plural, one {# document supprimé} other {# documents supprimés}}.",
      "send": "Envoi à {count, plural, one {# personne} other {# personnes}}.",
      "mixed": "{count, plural, one {# modification faite} other {# modifications faites}}."
    },
    "refused": {
      "generic": "Le serveur a refusé.",
      "switchedOff": "C’est désactivé pour {name} sur ce serveur.",
      "notThisTable": "D’ici, seule la table de la page où la question a été posée peut être modifiée.",
      "notData": "Ce n’est pas une table de vos données.",
      "noChange": "La ligne contient déjà ces valeurs.",
      "unsafeKey": "Cet identifiant ne peut pas être utilisé.",
      "notFound": "Cela n’existe plus.",
      "notOffered": "Cela ne peut pas être fait d’ici.",
      "builtIn": "Un e-mail intégré se modifie sur son propre écran.",
      "notCampaign": "Seule une campagne peut être envoyée à des personnes.",
      "noRecipients": "Personne ne recevrait cet e-mail.",
      "notLive": "Un brouillon est activé par une personne avant de pouvoir être envoyé.",
      "fields": "Refusé : {reasons}.",
      "field": {
        "invalid": "« {column} » n’accepte pas cette valeur",
        "notAllowed": "« {column} » ne peut pas être défini ici",
        "outOfRange": "« {column} » est hors limites",
        "required": "« {column} » doit avoir une valeur",
        "tooLong": "« {column} » est trop long",
        "choiceNeeded": "« {column} » demande un choix : ce rôle ne permet pas de le laisser ouvert",
        "unknown": "il n’y a pas de colonne « {column} »"
      },
      "notSeen": "{name} a écrit la dernière version de cette campagne et personne ne l’a relue depuis. Ouvrez-la d’abord dans l’éditeur et appuyez sur « C’est bon », ou enregistrez-la."
    },
    "row": {
      "untitled": "Sans titre",
      "new": "Nouvelle ligne",
      "switchesOff": "Enregistrée désactivée : réactivez-la après l’avoir relue."
    },
    "delete": {
      "reference": "{count} dans {table}",
      "references": "D’autres lignes y font référence : {list}. Elles partent ou changent avec elle, comme pour la suppression sur la page.",
      "unread": "Des lignes que vous ne pouvez pas voir y font référence. Elles partent ou changent avec elle, comme pour la suppression sur la page.",
      "reason": "Motif : {reason}",
      "noReason": "Aucun motif indiqué"
    },
    "noneAble": "Rien de cela ne peut être fait",
    "checkAgain": "Vérifier à nouveau",
    "undoFailed": "{count, plural, one {# modification n’a pas pu être annulée} other {# modifications n’ont pas pu être annulées}}. Réessayez.",
    "parkedNoHome": "Revenez à {page}, où cela a été demandé, pour l’utiliser."
  },
  "leftOut": {
    "title": "Ce que j’ai laissé de côté, et pourquoi",
    "nothing": "Rien."
  },
  "board": {
    "region": "Modification faite par Milo",
    "changed": "Tableau modifié",
    "made": "J’ai créé le tableau « {board} ».",
    "did": "{change} sur {board}.",
    "madeDetail": "Annuler supprime à nouveau le tableau.",
    "addedDetail": "1 chiffre ajouté. Rien d’autre n’a bougé.",
    "undo": "Annuler",
    "lasts": "L’annulation reste possible 24 heures",
    "undone": "Annulé",
    "refused": "Impossible d’annuler : le tableau a changé depuis.",
    "openHistory": "Ouvrir l’historique",
    "failed": "L’annulation n’a pas abouti. Réessayez.",
    "added": "J’ai ajouté « {title} » à {board}.",
    "change": {
      "made": "A créé le tableau",
      "restoredVersion": "A remis une version précédente",
      "period": "A modifié la période",
      "added": "A ajouté « {title} »",
      "removed": "A retiré « {title} »",
      "movedOne": "A déplacé « {title} »",
      "moved": "A déplacé {n} chiffres",
      "changedOne": "A modifié « {title} »",
      "changed": "A modifié le tableau"
    }
  }
} as const;
