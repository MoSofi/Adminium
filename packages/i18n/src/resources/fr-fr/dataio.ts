// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "Retour",
  "import": {
    "stepUpload": "Téléverser",
    "stepMap": "Mapper les colonnes",
    "stepValidate": "Valider",
    "stepRun": "Importer et vérifier",
    "targetLabel": "Table cible",
    "targetPlaceholder": "Choisissez une page de table…",
    "notATable": "Cette page n’est pas une table — choisissez une page de table pour l’import.",
    "dropTitle": "Déposez un fichier CSV à importer",
    "dropHint": "CSV jusqu’à 32 Mo — la première ligne doit être l’en-tête",
    "skipTarget": "Ne pas importer",
    "mapHint": "{count} lignes de données dans {file} — choisissez une cible pour chaque colonne.",
    "validating": "Validation…",
    "toValidate": "Valider",
    "validateFailed": "Échec de la validation.",
    "validationSummary": "{valid} lignes sur {total} prêtes à l’import — {invalid} seront ignorées.",
    "allValid": "Toutes les lignes ont passé la validation",
    "run": "Lancer l’import",
    "runSkipping": "Importer {valid} lignes (ignorer {invalid})",
    "progressLabel": "Progression de l’import",
    "running": "Import en cours…",
    "kpiTotal": "Lignes dans le fichier",
    "kpiCreated": "Créées",
    "kpiUpdated": "Mises à jour",
    "kpiSkipped": "Ignorées",
    "inconsistent": "Les totaux de l’import sont incohérents — le total doit égaler créées + mises à jour + ignorées.",
    "downloadErrors": "Télécharger le rapport des lignes ignorées (CSV)",
    "runFailed": "L’import a échoué.",
    "pasteLabel": "Ou collez des lignes copiées depuis un tableur",
    "pasteFirstRow": "La première ligne contient les noms des colonnes",
    "pasteUse": "Utiliser ces lignes",
    "matchLabel": "Faire correspondre sur",
    "matchNone": "Rien : chaque ligne est nouvelle",
    "matchHint": "Une ligne dont la valeur dans cette colonne est déjà dans la table n’est pas ajoutée une seconde fois.",
    "matchUnmapped": "Les lignes ne peuvent pas être mises en correspondance sur {column} : aucune colonne du fichier n’y est associée.",
    "whenHereLabel": "Lignes déjà présentes",
    "whenHereSkip": "Les laisser telles quelles",
    "whenHereUpdate": "Les mettre à jour",
    "previewNew": "Nouvelle",
    "previewHere": "Déjà présente",
    "previewRefused": "Refusée",
    "previewLine": "Ligne {row}",
    "previewEarlier": "Identique à la ligne {line}",
    "previewCapped": "Seules les {judged} premières lignes sur {total} ont été examinées. Les autres seront jugées à l’exécution de l’import.",
    "previewHooksNotRun": "Le code propre à ce projet vérifie aussi les lignes de cette table. Il ne s’exécute qu’au moment de l’import et peut donc encore refuser une ligne affichée ici.",
    "previewShowMore": "Afficher plus",
    "previewFailed": "Les lignes n’ont pas pu être examinées avant l’import.",
    "nothingToBring": "Rien ici ne serait importé.",
    "reviewAlreadyHere": "Déjà présentes, laissées telles quelles : {count}",
    "targetFailed": "Cette page n’a pas pu être ouverte.",
    "noImportRight": "Vous n’avez pas le droit d’importer dans {table}. Demandez-le à un administrateur.",
    "noReadToMatch": "Comparer les lignes aux enregistrements déjà présents exige le droit de lire {table}. Ne comparez sur rien, ou demandez ce droit à un administrateur.",
    "noUpdateRight": "Vous n’avez pas le droit de modifier les lignes de {table}. Laissez telles quelles les lignes déjà présentes, ou demandez-le à un administrateur.",
    "tooLarge": "C’est plus que ce qu’un import accepte : 32 Mo au maximum.",
    "issueRequired": "{column} : vide, alors qu’une valeur est requise",
    "issueBadNumber": "{column} : ce n’est pas un nombre",
    "issueBadBoolean": "{column} : ni oui ni non",
    "issueBadDate": "{column} : ce n’est pas une date",
    "issueBadJson": "{column} : JSON non valide",
    "issueOther": "{column} : {message}",
    "issueExample": "Par exemple « {value} », à la ligne {row}.",
    "issueExampleLine": "Par exemple à la ligne {row}.",
    "summaryNew": "{count, plural, one {# nouvelle ligne sera importée.} other {# nouvelles lignes seront importées.}}",
    "summaryNewAndUpdate": "{created, plural, one {# nouvelle ligne sera importée} other {# nouvelles lignes seront importées}} et {updated, plural, one {# ligne déjà présente mise à jour.} other {# lignes déjà présentes mises à jour.}}",
    "summaryUpdateOnly": "{count, plural, one {# ligne déjà présente sera mise à jour.} other {# lignes déjà présentes seront mises à jour.}}",
    "restHere": "{count} déjà présentes, laissées telles quelles",
    "restRefused": "{count} refusées",
    "runNew": "{count, plural, one {Importer # nouvelle ligne} other {Importer # nouvelles lignes}}",
    "runNewAndUpdate": "Importer {created, plural, one {# nouvelle ligne} other {# nouvelles lignes}} et en mettre à jour {updated}",
    "runUpdateOnly": "{count, plural, one {Mettre à jour # ligne} other {Mettre à jour # lignes}}"
  },
  "exports": {
    "tableLabel": "Table",
    "tablePlaceholder": "Choisissez une table…",
    "notATable": "Cette page n’est pas une table — choisissez une page de table à exporter.",
    "formatLabel": "Format",
    "create": "Exporter",
    "createFailed": "Impossible de demander l’export.",
    "retention": "Les exports sont conservés 30 jours, puis expirent.",
    "statusProcessing": "Traitement…",
    "statusReady": "Prêt — {rows} lignes · cliquez pour télécharger",
    "statusFailed": "Échec — {error}",
    "statusCancelled": "Annulé",
    "statusExpired": "Expiré",
    "emptyTitle": "Aucun export pour l’instant",
    "emptyBody": "Demandez-en un ci-dessus — les artefacts apparaissent ici avec leur statut.",
    "new": "Nouvel export",
    "leaveReport": {
      "sampleSkipped": "{count, plural, one {# ligne concernant une personne d’exemple a été omise. Ce fichier ne contient que votre personnel réel.} other {# lignes concernant des personnes d’exemple ont été omises. Ce fichier ne contient que votre personnel réel.}}"
    }
  },
  "builder": {
    "title": "Nouvel export",
    "subtitle": "Choisissez une table, sélectionnez les colonnes, vérifiez le fichier, exportez.",
    "cancel": "Annuler",
    "backToExports": "Retour aux exports de données",
    "basedOn": "Basé sur {name}",
    "noAccess": {
      "title": "Rien à exporter pour l’instant",
      "body": "Vous n’avez le droit d’export sur aucune table de cette connexion. Demandez à un administrateur de l’accorder dans {link}.",
      "link": "Rôles et accès"
    },
    "step": "Étape {n} sur 3",
    "steps": {
      "source": "Source",
      "columns": "Colonnes",
      "preview": "Aperçu"
    },
    "continue": "Continuer",
    "export": "Exporter",
    "back": "Retour",
    "hint": {
      "chooseTable": "Choisissez une table pour continuer.",
      "fromAll": "À partir de toutes les colonnes de {table}.",
      "fromPage": "À partir d’une page liée à {table}.",
      "noColumns": "Ajoutez au moins une colonne pour continuer.",
      "dupes": "Deux colonnes ont le même en-tête. Renommez-en une pour continuer.",
      "order": "{n} colonnes seront écrites dans cet ordre.",
      "readSample": "Lisez l’échantillon avant d’exporter.",
      "downloads": "Le fichier se télécharge depuis Exports de données une fois prêt."
    },
    "source": {
      "title": "Quelle table ?",
      "search": "Rechercher des tables…",
      "meta": "{rows} lignes · {cols} colonnes",
      "metaNoRows": "{cols} colonnes",
      "usedBy": "Utilisée par {n, plural, one {# page} other {# pages}}",
      "locked": "Pas de droit d’export",
      "lockedToast": "Vous n’avez pas le droit d’exporter {table}"
    },
    "startFrom": {
      "title": "Partir de",
      "body": "Choisissez où commence la liste des colonnes. Vous pourrez tout modifier à l’étape suivante.",
      "all": "Toutes les colonnes de {table}",
      "page": "Les colonnes d’une page — {page}",
      "pageMeta": "{page} · {n} colonnes · {linked} liées · {totals, plural, one {# total} other {# totaux}}",
      "none": "Aucune page n’est liée à cette table"
    },
    "columns": {
      "title": "Ce qui va dans le fichier.",
      "add": "Ajouter des colonnes",
      "inFile": "Dans votre fichier",
      "summary": "{n} colonnes · {linked} liées · {totals, plural, one {# total} other {# totaux}}",
      "reset": "Revenir aux colonnes de la table",
      "removeAll": "Tout retirer",
      "empty": {
        "title": "Pas encore de colonnes",
        "body": "Ajoutez des colonnes depuis le panneau, ou revenez aux colonnes de la table."
      },
      "dragTitle": "Glissez pour réordonner, ou utilisez les flèches",
      "reorder": "Réordonner {header}",
      "headerLabel": "En-tête dans le fichier",
      "masked": "Exporté en ••••• sauf si vous avez le droit de révélation",
      "dupe": "Une autre colonne utilise cet en-tête",
      "removeTitle": "Retirer du fichier",
      "remove": "Retirer {header}"
    },
    "browser": {
      "search": "Rechercher des colonnes…",
      "broken": "Ce lien ne se résout plus — recommencez-le.",
      "brokenBack": "Retour à toutes les tables",
      "suggested": "Suggestions",
      "fromTable": "Depuis {table}",
      "fromTheTable": "Depuis la table",
      "readOnly": "Colonne en lecture seule",
      "noMatch": "Aucune colonne ne correspond à cette recherche.",
      "allIn": "Toutes les colonnes de cette table sont déjà dans votre fichier.",
      "linked": "Depuis les tables liées",
      "budget": "{used} sur {max}",
      "inbound": "Tables qui pointent ici",
      "via": "via {column}",
      "count": "Nombre",
      "aggregate": "Agrégat",
      "add": "Ajouter",
      "singleNote": "Min et Max prennent une seule colonne.",
      "limit": "Limite atteinte — retirez-en une pour en ajouter une autre",
      "fourMax": "Jusqu’à quatre colonnes",
      "pickNumeric": "Choisissez d’abord une colonne numérique",
      "already": "{header} est déjà dans votre fichier",
      "added": "{header} ajouté",
      "calculated": "Calculé",
      "hop": "Ajoutez une colonne, ou suivez un autre lien.",
      "hopLimit": "Trois sauts est la limite. Ajoutez une colonne ici, ou revenez en arrière.",
      "addName": "Ajouter {name}",
      "noRead": "Pas de droit de lecture"
    },
    "calc": {
      "arith": "Additionner ou soustraire deux colonnes",
      "first": "Première colonne",
      "op": "Opérateur",
      "second": "Seconde colonne",
      "pct": "Un pourcentage d’une colonne",
      "pctLabel": "Pourcentage",
      "pctOf": "% de",
      "column": "Colonne",
      "rule": "Une règle avec un seuil",
      "if": "Si",
      "isOver": "dépasse",
      "then": "alors",
      "else": "sinon",
      "threshold": "Seuil",
      "whenOver": "Valeur si dépassé",
      "otherwise": "Valeur sinon",
      "needTwo": "Ajoutez d’abord deux colonnes numériques",
      "needOne": "Ajoutez d’abord une colonne numérique"
    },
    "gen": {
      "count": "Nombre de {table}",
      "countSrc": "nombre de {table} via {column}",
      "foldSrc": "{fn} de {table}.{cols}",
      "linkedSrc": "{table}.{column} via {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{pct}% de {a}",
      "ruleHeader": "{then} ou {else}",
      "ruleSrc": "si {a} dépasse {threshold} alors {then}, sinon {else}",
      "sumOf": "Somme de",
      "average": "Moyenne",
      "min": "Min",
      "max": "Max"
    },
    "badge": {
      "key": "Clé",
      "linked": "Lié",
      "count": "Nombre",
      "sum": "Somme",
      "avg": "Moyenne",
      "min": "Min",
      "max": "Max",
      "calculated": "Calculé",
      "masked": "Masqué"
    },
    "fold": {
      "sum": "Somme",
      "avg": "Moyenne",
      "min": "Min",
      "max": "Max"
    },
    "preview": {
      "title": "Vérifiez le fichier, puis exportez.",
      "fileName": "Nom du fichier",
      "format": "Format",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "Lignes",
      "allRows": "Toutes les lignes · {n}",
      "allRowsUnknown": "Toutes les lignes",
      "viewRows": "Lignes d’une vue enregistrée",
      "savedView": "Vue enregistrée",
      "viewLabel": "{name} · {filters} filtres · {rows} lignes",
      "viewLabelNoRows": "{name} · {filters} filtres",
      "headerRow": "Ligne d’en-tête",
      "tabTable": "Tableau",
      "tabRaw": "Fichier brut",
      "sample": "Échantillon de {n} lignes · actualisé {when}",
      "justNow": "à l’instant",
      "minutesAgo": "{n, plural, one {il y a # minute} other {il y a # minutes}}",
      "refresh": "Actualiser",
      "failed": "L’échantillon n’a pas pu être lu.",
      "failedTimeout": "La connexion a répondu trop lentement. L’export lui-même n’a pas été lancé.",
      "retry": "Réessayer",
      "headerOnly": "Le fichier ne contiendra que la ligne d’en-tête."
    },
    "summary": {
      "title": "Le fichier",
      "columns": "Colonnes",
      "rows": "Lignes",
      "size": "Taille estimée",
      "retention": "Conservation",
      "kept": "Conservé 30 jours",
      "fileName": "Nom du fichier"
    },
    "warn": {
      "title": "Bon à savoir",
      "masked": "{n, plural, one {# colonne s’exporte} other {# colonnes s’exportent}} masquée(s)",
      "search": "Cette vue a un terme de recherche qu’un export ne peut pas reprendre",
      "noRows": "Cette table n’a aucune ligne pour le moment"
    },
    "started": {
      "preparing": "Préparation de {file} · {rows} lignes",
      "ready": "Prêt · {rows} lignes",
      "noteBusy": "Il apparaîtra dans Exports de données et s’y téléchargera une fois prêt.",
      "noteReady": "Prêt. Il est aussi dans Exports de données si vous préférez y revenir plus tard.",
      "download": "Télécharger {format}",
      "busy": "Préparation du fichier…",
      "another": "Faire un autre export",
      "failed": "L’export a échoué."
    },
    "toast": {
      "started": "Export lancé"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, one {# heure} other {# heures}}",
      "days": "{count, plural, one {# jour} other {# jours}}",
      "months": "{count, plural, one {# mois} other {# mois}}",
      "years": "{count, plural, one {# an} other {# ans}}"
    },
    "keep": {
      "from": "{period} à partir de {column}",
      "while": "Tant que l’un de ces éléments retient la personne ({tables}), puis {period} à partir de la fin du dernier, ou à partir de {column} si c’est plus tard. Les lignes sur une personne qu’aucun de ces éléments n’a jamais retenue sont conservées",
      "untilDeleted": "Jusqu'à ce que quelqu'un le supprime",
      "untilRead": "Conservé jusqu'à la lecture, puis pendant {period}",
      "session": "Jusqu'à ce que vous vous déconnectiez, {period} au plus",
      "floor": "{period}, et jamais moins d'un an tant que des fiches sont journalisées"
    },
    "then": {
      "delete": "Puis supprimé",
      "empty": "Puis {columns} sont vidés, et le reste demeure",
      "bundle": "Puis supprimé avec son année de congés"
    },
    "law": {
      "tax": "Le droit fiscal impose de les garder : un effacement les laisse en place jusqu’à la fin de la durée.",
      "health": "Le droit de la santé impose de les garder : un effacement les laisse en place jusqu’à la fin de la durée.",
      "contract": "Le droit des contrats impose de les garder : un effacement les laisse en place jusqu’à la fin de la durée.",
      "safety": "Le droit de la sécurité impose de les garder : un effacement les laisse en place jusqu’à la fin de la durée.",
      "workingTime": "Le droit du temps de travail impose de les garder : un effacement les laisse en place jusqu’à la fin de la durée."
    },
    "readers": {
      "qualified": "{role} ({limits})",
      "none": "Aucun rôle ne le lit",
      "private": "Seulement la personne concernée",
      "you": "Vous",
      "maker": "La personne qui a créé le fichier"
    },
    "limits": {
      "own": "ses propres fiches",
      "team": "les fiches de son équipe",
      "some": "certaines fiches",
      "columns": "certaines colonnes"
    },
    "table": {
      "named": "Seul un rôle qui nomme cette table peut la lire.",
      "logged": "Chaque ouverture est inscrite au journal des lectures."
    },
    "server": {
      "activity-log": "Le journal d'activité : qui a modifié une fiche, et quand",
      "read-log": "Le journal des lectures : qui a ouvert une fiche journalisée, et quand",
      "sign-ins": "Les connexions aux écrans de l'app : quand, sans adresse ni appareil",
      "notifications": "Les avis qui vous sont envoyés, et quand vous les avez lus",
      "sessions": "Vos sessions ouvertes",
      "exports": "Les fichiers que le personnel exporte d'une table"
    },
    "always": {
      "top-administrator": "La personne qui gère ce serveur peut techniquement tout ouvrir. Chaque fois qu’elle ouvre une fiche journalisée via Adminium, c’est inscrit au journal des lectures.",
      "outside-the-log": "Une personne ayant un accès direct à la base de données ou au disque du serveur échappe à ce qu'une app peut journaliser.",
      "holds": "Une fiche sous conservation est gardée au-delà de sa durée, jusqu'à la levée de la conservation.",
      "away-colleagues": "Pendant votre absence, vos collègues voient seulement que vous êtes absent, et seulement jusqu'à aujourd'hui. Ils ne voient jamais pourquoi.",
      "away-planned": "Les congés qui n’ont pas encore commencé apparaissent à vos collègues comme « Absent ».",
      "away-managers": "Votre responsable et les RH voient les dates complètes et le type.",
      "account-number": "Les responsables voient un numéro de compte interne sur les fiches de leurs équipes. Il ne nomme personne et n’ouvre rien.",
      "exports-name-no-row": "Un export ne nomme aucune fiche : un effacement ne le parcourt donc pas. Il est supprimé à la fin de sa durée."
    }
  },
  "myData": {
    "about": "Ce téléchargement contient ce qui est conservé sous l’adresse e-mail avec laquelle vous vous êtes connecté.",
    "alone": "Ces entrées ont été trouvées par l’adresse seule. Rien n’y indique à qui elles sont : si quelqu’un d’autre utilise aussi l’adresse, elles peuvent être à cette personne :",
    "entries": "{count, plural, one {# entrée} other {# entrées}}",
    "others": "Les entrées portant le nom d’une autre personne ne sont pas incluses. Pour savoir si autre chose est conservé à votre sujet, demandez à l’entreprise."
  }
} as const;
