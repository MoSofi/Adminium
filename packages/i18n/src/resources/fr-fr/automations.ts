// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "Règles d'automatisation",
    "subtitle": "Déclenchez des flux automatiquement quand quelque chose se produit.",
    "new": "Nouvelle règle",
    "empty": {
      "title": "Aucune règle pour l'instant",
      "body": "Créez une règle pour exécuter des étapes automatiquement quand quelque chose se produit."
    },
    "none": "Sélectionnez une règle pour voir son flux"
  },
  "kpi": {
    "activeRules": "Règles actives",
    "runsToday": "Exécutions aujourd'hui",
    "successRate": "Taux de réussite",
    "timeSaved": "Temps gagné (mois)"
  },
  "filter": {
    "all": "Toutes",
    "active": "Actives",
    "paused": "En pause"
  },
  "card": {
    "runs": "exécutions",
    "success": "réussite",
    "never": "Jamais exécutée",
    "toggle": "Activer/désactiver"
  },
  "status": {
    "active": "Active",
    "paused": "En pause"
  },
  "flow": {
    "steps": "{count, plural, one {# étape} other {# étapes}}",
    "saves": "gagne {time} / exécution",
    "runs30d": "exéc. 30 j",
    "success": "réussite",
    "test": "Tester",
    "running": "En cours",
    "noSample": "Aucun enregistrement pour tester — ajoutez-en un d'abord",
    "menu": "Actions sur la règle"
  },
  "menu": {
    "rename": "Renommer",
    "duplicate": "Dupliquer",
    "delete": "Supprimer"
  },
  "delete": {
    "title": "Supprimer {name} ?",
    "body": "Son historique d'exécutions part avec elle. Cette action est irréversible.",
    "confirm": "Supprimer",
    "cancel": "Annuler"
  },
  "save": {
    "unsaved": "Modifications non enregistrées",
    "saving": "Enregistrement…",
    "saved": "Tout est enregistré",
    "action": "Enregistrer"
  },
  "guard": {
    "title": "Quitter sans enregistrer ?",
    "body": "Vos modifications sur cette règle seront perdues.",
    "stay": "Continuer l'édition",
    "leave": "Quitter"
  },
  "toast": {
    "saved": "Règle enregistrée",
    "enabled": "{name} est activée",
    "paused": "{name} est en pause",
    "incomplete": "Terminez « {step} » avant d'activer cette règle",
    "duplicated": "{name} dupliquée",
    "deleted": "{name} supprimée",
    "failed": "Cela n'a pas été enregistré — {reason}",
    "unfilled": "« {step} » enverra {names} tel quel — rien ne le remplit"
  },
  "canvas": {
    "insert": "Insérer une étape ici",
    "addStep": "Ajouter une étape",
    "remove": "Supprimer l'étape"
  },
  "kind": {
    "trigger": "DÉCLENCHEUR",
    "condition": "FILTRE",
    "branch": "SI / SINON",
    "wait": "DÉLAI",
    "action": "ACTION"
  },
  "branch": {
    "ifMatches": "Si ça correspond",
    "otherwise": "Sinon"
  },
  "picker": {
    "title": "Ajouter une étape",
    "before": "Avant · {title}",
    "end": "À la fin du flux",
    "inBranch": "Dans la branche · {label}",
    "actions": "Actions",
    "logic": "Logique",
    "close": "Fermer",
    "addOns": "Des modules",
    "addOnStep": "{addOn} : {step}"
  },
  "pick": {
    "email": "Envoyer un e-mail",
    "emailDesc": "Depuis un modèle enregistré",
    "notification": "Envoyer une notification",
    "notificationDesc": "Prévenir des personnes de ce serveur",
    "create": "Créer un enregistrement",
    "createDesc": "Ajouter une ligne à une table",
    "update": "Mettre à jour un champ",
    "updateDesc": "Réécrire dans un enregistrement",
    "webhook": "Appeler un webhook",
    "webhookDesc": "Envoyer des données n'importe où",
    "slack": "Message Slack",
    "slackDesc": "Publier dans un canal",
    "branch": "Branche si / sinon",
    "branchDesc": "Séparer en deux chemins",
    "filter": "Continuer seulement si",
    "filterDesc": "S'arrêter si ça ne correspond pas",
    "wait": "Attendre / temporiser",
    "waitDesc": "Patienter avant l'étape suivante",
    "stop": "Arrêter le flux",
    "stopDesc": "Interrompre cette exécution ici",
    "document": "Générer un document",
    "digest": "Envoyer un récapitulatif à chacun",
    "digestDesc": "Un e-mail par personne, avec ses propres lignes",
    "text": "Envoyer un SMS",
    "textDesc": "Un SMS court, depuis un modèle de SMS"
  },
  "node": {
    "email": {
      "sub": "Modèle · à choisir",
      "summary": "Modèle · {template} → {to}"
    },
    "notification": {
      "sub": "Choisissez qui prévenir",
      "summary": "À · {who}"
    },
    "create": {
      "sub": "Table · à choisir",
      "summary": "{table} · {count} valeurs"
    },
    "update": {
      "sub": "Définir une valeur",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · charge JSON",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "Canal · ajoutez une URL de webhook",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "Attendre / temporiser",
      "sub": "Pause de {duration}"
    },
    "stop": {
      "title": "Arrêter le flux",
      "sub": "Met fin à l'exécution"
    },
    "condition": {
      "empty": "Définir une condition"
    },
    "trigger": {
      "record": "Quand un enregistrement est {event} dans {table}",
      "interval": "Toutes les {minutes} minutes",
      "daily": "Chaque jour à {time}",
      "weekly": "Chaque semaine le {day} à {time}",
      "monthly": "Chaque mois le {day} à {time}",
      "sub": "Déclencheur · {event}",
      "figure": "Quand {figure} franchit un seuil"
    },
    "document": {
      "summary": "Génère un document"
    },
    "digest": {
      "summary": "{template} · {count, plural, one {# section} other {# sections}}"
    },
    "text": {
      "sub": "Modèle · à choisir",
      "summary": "SMS · {template} → {to}"
    }
  },
  "event": {
    "created": "créé",
    "updated": "mis à jour",
    "deleted": "supprimé"
  },
  "insp": {
    "stepName": "Nom de l'étape",
    "description": "Description",
    "condition": "Condition",
    "lookAt": "Regarder",
    "thisRecord": "Cet enregistrement",
    "related": "Enregistrements liés",
    "field": "Champ",
    "value": "Valeur",
    "countOf": "Nombre de",
    "where": "où",
    "isThisRecords": "est égal au champ de cet enregistrement",
    "andWhere": "et où",
    "branchLabels": "Libellés des branches",
    "onError": "Continuer en cas d'erreur",
    "onErrorBody": "Exécuter les étapes suivantes même si celle-ci échoue",
    "moveUp": "Monter",
    "moveDown": "Descendre",
    "duplicate": "Dupliquer",
    "delete": "Supprimer",
    "close": "Fermer",
    "settings": "Réglages",
    "documentNote": "Cette étape appartient à un mappage de document. Modifiez ce qu’elle génère, et à qui elle l’envoie, dans Administration › Mappages de documents.",
    "wordsIs": "{link} : {addOn} indique {state}",
    "wordsNot": "{link} : {addOn} n’indique pas {state}",
    "wordsIn": "en stock",
    "wordsLow": "stock bas",
    "wordsOut": "en rupture",
    "wordsNote": "Un module complémentaire répond à cette condition. Elle est fausse tant que le module est désactivé ou ne peut pas répondre."
  },
  "op": {
    "is": "est",
    "isNot": "n'est pas",
    "contains": "contient",
    "gt": "est supérieur à",
    "lt": "est inférieur à",
    "isEmpty": "est vide",
    "notEmpty": "n'est pas vide",
    "withinNext": "est dans les prochaines",
    "withinLast": "est dans les dernières",
    "moreThanAgo": "était il y a plus de …",
    "moreThanAhead": "est dans plus de …"
  },
  "unit": {
    "minutes": "{count, plural, one {minute} other {minutes}}",
    "hours": "{count, plural, one {heure} other {heures}}",
    "days": "{count, plural, one {jour} other {jours}}"
  },
  "trig": {
    "title": "Déclencheur",
    "kind": "Quand",
    "record": "Un enregistrement est {event}",
    "schedule": "Selon un calendrier",
    "table": "Table",
    "changed": "Seulement quand cette colonne change",
    "anyColumn": "N'importe quelle colonne",
    "watch": {
      "on": "Surveille aussi les lignes écrites hors d'Adminium · chaque minute · via {column}",
      "off": "Surveillance désactivée : cette table n'a ni colonne de type « {shape} » ni clé croissante, donc seules les écritures faites via Adminium déclenchent cette règle",
      "deleted": "Les lignes supprimées ne peuvent pas être surveillées ; seules les suppressions faites via Adminium déclenchent cette règle",
      "fromNow": "Les lignes à partir de maintenant"
    },
    "when": "Seulement si",
    "every": "Toutes les",
    "at": "À",
    "timezone": "Fuseau horaire",
    "forEach": "Pour chaque enregistrement de",
    "forEachWhere": "où",
    "noTable": "Aucune table — une exécution par tick",
    "once": "Une fois par enregistrement",
    "onceBody": "Un enregistrement déjà traité ne l'est pas de nouveau",
    "timeSaved": "Temps gagné par exécution",
    "timeSavedBody": "Minutes qu'une personne aurait passées — affiché comme « gagne » sur la règle",
    "addCondition": "Ajouter une condition",
    "connection": "Connexion",
    "perSpell": "De nouveau quand cela correspond à nouveau",
    "perSpellBody": "Un enregistrement qui cesse de correspondre puis correspond à nouveau est relancé : une fois par période"
  },
  "sched": {
    "interval": "Intervalle",
    "daily": "Quotidien",
    "weekly": "Hebdomadaire",
    "monthly": "Mensuel"
  },
  "email": {
    "template": "Modèle",
    "to": "À",
    "toField": "L'e-mail de cet enregistrement",
    "toFixed": "Adresses",
    "column": "Colonne",
    "addresses": "Ajouter une adresse…",
    "placeholders": "Variables",
    "ph": {
      "appOwned": "Ce modèle appartient à une application, qui remplit elle-même ces variables à l’envoi. Une règle ne remplit que ce qui est indiqué ici.",
      "hint": "Ce que lit le modèle, et ce qui remplit chaque variable.",
      "record": "Depuis cet enregistrement",
      "rule": "Remplie par la règle",
      "mapped": "Remplie par cette étape",
      "backup": "A son propre texte de secours",
      "unfilled": "Non remplie",
      "fillWith": "Remplir {token} avec",
      "text": "Un texte",
      "textFor": "Texte pour {token}"
    },
    "notAddress": "{column} n’est pas une adresse. Choisissez une colonne qui en contient une.",
    "templatesOff": "{count, plural, one {# modèle est désactivé et n’est pas affiché} other {# modèles sont désactivés et ne sont pas affichés}}.",
    "templatesOffLink": "Ouvrir les modèles d’e-mail",
    "findColumn": "Rechercher une colonne…",
    "noColumn": "Aucune colonne ne correspond.",
    "addressColumns": "Colonnes d’adresse",
    "thisTable": "Cette table · {table}",
    "fromLink": "Via {link} · {table}.{column}",
    "toStaff": "La personne de cet enregistrement"
  },
  "notif": {
    "to": "Envoyer à",
    "roles": "Toutes les personnes ayant un rôle",
    "users": "Des personnes précises",
    "title": "Titre",
    "body": "Message",
    "column": "La personne de cet enregistrement",
    "columnPick": "Quelle personne",
    "columnChoose": "Choisir une colonne…",
    "columnNone": "Cette table n’a aucune colonne contenant un membre du personnel.",
    "columnEmpty": "Un enregistrement sans personne dans cette colonne ne prévient personne, et l’exécution le dit.",
    "urgent": "Urgent",
    "urgentBody": "Signalé aussitôt, même pendant les heures calmes d’une personne",
    "languages": "Également rédigée en {languages} : chaque personne la reçoit dans sa langue. Modifier ici le titre ou le message l’écrit dans une seule langue pour tout le monde."
  },
  "rec": {
    "table": "Table",
    "values": "Valeurs",
    "addValue": "Ajouter une valeur",
    "column": "Colonne",
    "value": "Valeur",
    "now": "Maintenant",
    "fromSetting": "Depuis les réglages : {column}",
    "dayCount": "{count, plural, one {# jour} other {# jours}}",
    "daysAfter": "{days} après {from}",
    "remove": "Supprimer cette valeur",
    "tokenHint": "Utilisez {token} pour reprendre la valeur de l'enregistrement",
    "name": "Nom de la nouvelle ligne, pour les étapes suivantes (facultatif)",
    "nameHint": "Une étape suivante la lit avec {token}"
  },
  "hook": {
    "url": "URL",
    "method": "Méthode",
    "body": "Corps",
    "bodyJson": "JSON (événement, règle, enregistrement)",
    "bodyText": "Texte personnalisé",
    "header": "En-tête",
    "headerName": "Nom",
    "headerValue": "Valeur",
    "slackUrl": "URL du webhook Slack",
    "slackText": "Message"
  },
  "wait": {
    "for": "Attendre",
    "max": "Jusqu'à 30 jours",
    "amount": "Quantité",
    "unit": "Unité"
  },
  "modal": {
    "title": "Nouvelle règle",
    "subtitle": "Déclenchez des flux automatiquement quand quelque chose se produit.",
    "name": "Nom de la règle",
    "namePlaceholder": "ex. Accueillir les nouvelles inscriptions",
    "when": "Quand (déclencheur)",
    "then": "Alors (action)",
    "enable": "Activer immédiatement",
    "enableBody": "Commence à s'exécuter dès la création de la règle",
    "cancel": "Annuler",
    "create": "Créer la règle",
    "doneTitle": "Règle créée",
    "doneBody": "Votre règle est active et s'exécutera au prochain déclenchement.",
    "savedTitle": "Règle enregistrée",
    "savedBody": "Terminez ses étapes, puis activez-la.",
    "done": "Terminé",
    "trigger": {
      "recordCreated": "Un enregistrement est créé",
      "recordUpdated": "Un enregistrement est mis à jour",
      "recordDeleted": "Un enregistrement est supprimé",
      "schedule": "Selon un calendrier",
      "figure": "Un chiffre franchit un seuil"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "Rechercher une table…",
    "tableEmpty": "Aucune table correspondante",
    "figure": {
      "board": "Tableau",
      "pickBoard": "Choisir un tableau",
      "card": "Chiffre",
      "pick": "Choisir un chiffre",
      "none": "Ce tableau n’a aucun chiffre unique",
      "direction": "Sens",
      "above": "au-dessus de",
      "below": "en dessous de",
      "change": "varie de %",
      "line": "Seuil"
    }
  },
  "logs": {
    "title": "Journaux des flux",
    "subtitle": "Historique d'exécution de vos automatisations.",
    "refresh": "Actualiser",
    "kpi": {
      "runsToday": "Exécutions aujourd'hui",
      "success": "Taux de réussite",
      "failed": "Échecs",
      "avgDuration": "Durée moy."
    },
    "filter": {
      "all": "Toutes",
      "success": "Réussies",
      "failed": "Échouées",
      "running": "En cours"
    },
    "status": {
      "success": "Réussie",
      "failed": "Échouée",
      "running": "En cours",
      "pending": "Démarre {when}",
      "waiting": "En attente · reprend {when}",
      "skipped": "Ignorée",
      "cancelled": "Annulée"
    },
    "trigger": "Déclencheur",
    "duration": "Durée",
    "started": "Démarrée",
    "trace": "Trace d'exécution",
    "loadOlder": "Charger plus anciennes",
    "empty": {
      "title": "Aucune exécution",
      "filtered": "Aucune exécution « {status} » ces 7 derniers jours"
    },
    "select": "Sélectionnez une exécution pour voir sa trace",
    "justNow": "à l'instant"
  },
  "trace": {
    "trigger": "enregistrement = {label} · {summary}",
    "scheduleTick": "top · {stamp}",
    "evaluated": "évalué → {result}",
    "stopped": "évalué → false · arrêté",
    "branch": "a pris « {label} »",
    "wait": "reprend {stamp}",
    "wouldWait": "Attendrait {duration}",
    "email": {
      "ok": "{smtp} · remis à {to}",
      "fail": "ERREUR · {reason}",
      "would": "Enverrait « {subject} » à {to}",
      "noSmtp": "SMTP n'est pas configuré — Paramètres → E-mail",
      "noRecipient": "Aucun destinataire : {column} est vide",
      "unfilled": "rien n’a rempli {names}"
    },
    "notif": {
      "ok": "{count, plural, one {# personne} other {# personnes}} prévenue(s)"
    },
    "create": {
      "ok": "{label} créé"
    },
    "update": {
      "ok": "{pairs} défini"
    },
    "write": {
      "would": "Définirait {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} ms",
      "fail": "{method} {path} → {status}",
      "would": "Ferait {method} {url}"
    },
    "stop": "Arrêté ici",
    "undone": "Annulé avant son exécution",
    "gone": "L'enregistrement n'existe plus",
    "ruleOff": "La règle a été désactivée pendant l'attente",
    "skipped": "—",
    "document": {
      "ok": "document établi · {number}",
      "skipped": "aucun document établi · {reason}",
      "would": "Établirait {kind} · {name}",
      "off": "correspondance désactivée · {name}"
    },
    "text": {
      "queued": "SMS mis en file pour {to}",
      "held": "SMS retenu pour {to} jusqu’à {at} : hors des heures d’envoi",
      "would": "Enverrait un SMS à {to}",
      "wouldHold": "Retiendrait un SMS pour {to} jusqu’à {at} : hors des heures d’envoi",
      "notSent": "Aucun SMS envoyé : {reason}",
      "reason": {
        "number": "le numéro est illisible",
        "cannotReceive": "ce numéro ne peut pas recevoir de SMS",
        "country": "les SMS ne partent pas vers ce pays",
        "kind": "ce type de SMS ne peut pas partir d’ici",
        "stopped": "cette personne ne veut plus de SMS",
        "noConsent": "cette personne n’a pas accepté les SMS",
        "template": "le modèle ou une valeur qu’il contient ne peut pas être envoyé",
        "unfilled": "un champ n’a pas de valeur",
        "optOut": "aucun moyen de désinscription possible pour cet expéditeur",
        "notConnected": "aucun fournisseur de SMS n’est connecté",
        "off": "les SMS sont désactivés sur ce serveur",
        "limit": "la limite de SMS du jour est atteinte",
        "hours": "les heures d’envoi le retiendraient trop longtemps",
        "sample": "ceci est une ligne d’exemple",
        "open": "un envoi précédent de cette étape est encore ouvert"
      }
    }
  },
  "dur": {
    "ms": "{ms} ms",
    "s": "{s} s",
    "none": "—"
  },
  "saved": {
    "h": "{h} h",
    "m": "{m} min"
  },
  "shipped": {
    "addOns": "De vos modules",
    "apps": "De vos applications",
    "partOff": "Cette partie est désactivée : ses règles ne s’exécutent pas.",
    "edited": "Modifiée par vous",
    "copy": "Modifier une copie",
    "readOnly": "Cette règle est fournie avec {name}. Activez-la ou désactivez-la ici ; pour changer ce qu'elle fait, modifiez une copie."
  },
  "heldBack": {
    "note": "Une mise à jour a désactivé cette règle. Elle n’avait jamais fonctionné, car elle cherche un texte contenant un tiret bas, un signe pour cent ou une barre oblique inverse. Au moment de sa désactivation, {count, plural, one {# enregistrement correspondait} other {# enregistrements correspondaient}}. Activez-la si elle doit démarrer pour ce qui correspond."
  },
  "addOn": {
    "gone": "Le module {name} n’est plus installé.",
    "goneNote": "L’étape garde ses réglages. Si le module revient, l’étape fonctionne à nouveau ; d’ici là, la règle ne peut pas être activée.",
    "noRight": "Votre rôle ne peut pas ajouter de lignes pour {name} : une règle que vous créez ne peut donc pas utiliser cette étape.",
    "optional": "{label} (facultatif)",
    "choose": "Choisir…",
    "fillWith": "Remplir « {label} » avec",
    "fromColumn": "Une colonne de l’enregistrement",
    "typedAddress": "Une adresse saisie",
    "typedNumber": "Un nombre saisi",
    "noRows": "La table du module n’est pas là : rien à choisir.",
    "findRow": "Rechercher…",
    "noRow": "Aucun résultat.",
    "personRecord": "{record} lui-même",
    "personLink": "{link} de {record}",
    "noPerson": "Personne n’est joignable depuis cet enregistrement : sa table ne contient pas de personnes, et aucun de ses liens ne mène à une table de personnes."
  },
  "assistant": {
    "changed": "{name} a modifié cette règle.",
    "undo": "Annuler la modification de {name}",
    "addedBy": "Ajouté par {name}"
  },
  "digest": {
    "help": "Un e-mail par personne, ne listant que les lignes qui sont les siennes et qu’elle peut lire. Il est envoyé à l’heure choisie par chacun pour les récapitulatifs, sinon à l’exécution de la règle.",
    "sectionKey": "Nom de la section (le bloc de lignes du modèle le cite)",
    "chooseTable": "Choisir une table…",
    "owner": "Lignes où cette personne est",
    "readable": "Toutes les lignes que la personne atteint, à qui qu’elles soient. Conservé tel quel.",
    "conditions": "{count, plural, one {Et # autre condition, conservée telle quelle.} other {Et # autres conditions, conservées telles quelles.}}",
    "withinYear": "Seulement les lignes de cette année selon {column}, au calendrier de l’entreprise. Conservé tel quel.",
    "withinDays": "{count, plural, one {Seulement les lignes d’aujourd’hui selon {column}, au calendrier de l’entreprise. Conservé tel quel.} other {Seulement les lignes des # derniers jours selon {column}, au calendrier de l’entreprise. Conservé tel quel.}}",
    "limit": "Au plus ce nombre de lignes",
    "removeSection": "Supprimer cette section",
    "addSection": "Ajouter une section",
    "sendEmpty": "Envoyer même s’il n’y a rien à lister",
    "sendEmptyBody": "Désactivé : une personne sans aucune ligne dans aucune section ne reçoit pas d’e-mail",
    "readAt": "Chiffres relevés le {when}."
  },
  "appFilter": {
    "note": "Seules les règles de {app} sont affichées.",
    "clear": "Afficher toutes les règles"
  },
  "listed": {
    "summary": "les personnes inscrites dans {table}",
    "option": "Les personnes inscrites sur cet enregistrement",
    "pick": "Inscrites dans",
    "choose": "Choisir une table…",
    "help": "Parmi les personnes inscrites, seules celles qui peuvent se connecter et ouvrir cet enregistrement sont prévenues. Un enregistrement où personne n’est inscrit ne prévient personne, et l’exécution le dit."
  },
  "mailClass": {
    "label": "Type d’e-mail",
    "marketing": "E-mail marketing",
    "service": "E-mail de service",
    "help": "Les e-mails de service (un devis, un reçu, une réservation) parviennent même aux personnes de la liste « Pas d’e-mail ». Les e-mails marketing, jamais.",
    "why": "Pourquoi vous écrivez",
    "newsletter": "Newsletter",
    "surveys": "Enquêtes",
    "subMarketing": "E-mail marketing · {purpose}",
    "subService": "E-mail de service",
    "recheck": "Revérifie le consentement et la liste « Pas d’e-mail » à l’envoi.",
    "older": "Enregistré avant les types d’e-mail : il part comme e-mail de service tant que vous ne choisissez pas."
  },
  "companyFill": {
    "label": "Compléter l’entreprise",
    "desc": "Les champs vides, depuis des registres gratuits",
    "title": "Compléter l’entreprise · {addOn}",
    "by": "Rechercher par",
    "byValue": "Numéro d’entreprise, sinon nom et ville",
    "registers": "Registres",
    "registersOnly": "Les règles n’utilisent que les registres gratuits. Les sites web, les sources payantes et les recherches de personnes ne sont lus que lorsque quelqu’un clique sur Compléter.",
    "emptyOnly": "Ne remplit que les champs vides. Rien de ce qu’une personne a saisi n’est modifié.",
    "budget": "Jusqu’à 50 recherches par jour pour les règles, sur chaque registre.",
    "pick": "Registres · en choisir un",
    "summary": "Champs vides depuis {registers}"
  },
  "text": {
    "characters": "caractères",
    "checked": "Le consentement, la liste « pas de SMS », les heures d’envoi et la limite du jour sont vérifiés au moment de l’envoi. Un SMS qui ne peut pas partir est ignoré, et l’exécution continue.",
    "estimate": "estimation, pour un enregistrement d’exemple",
    "fillWith": "Un texte, ou une colonne de l’enregistrement",
    "noMoment": "Pas de moment précis : envoyer dès que les heures le permettent",
    "noProvider": "Connectez d’abord un fournisseur dans SMS.",
    "noTemplates": "Aucune application n’a encore installé de modèle de SMS.",
    "notAfter": "Ne jamais envoyer après",
    "openTexts": "Ouvrir SMS",
    "segments": "segments",
    "standard": "Standard",
    "template": "Modèle de SMS",
    "to": "Colonne du numéro de téléphone",
    "unicode": "Unicode"
  }
} as const;
