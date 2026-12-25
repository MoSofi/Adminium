// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/roles.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "action": {
    "delete": "Supprimer",
    "rename": "Renommer"
  },
  "builtinLocked": "Les rôles intégrés ne peuvent pas être supprimés.",
  "category": {
    "access": "Accès",
    "data": "Données",
    "operations": "Opérations",
    "workspace": "Serveur",
    "records": "Pages et enregistrements",
    "apps": "Apps"
  },
  "column": {
    "actions": "Actions",
    "members": "Membres",
    "name": "Rôle"
  },
  "create": {
    "descriptionLabel": "Description",
    "description": "Un nouveau rôle démarre sans aucune permission.",
    "failed": "Impossible de créer le rôle",
    "namePlaceholder": "ex. Agent de support",
    "name": "Nom",
    "submit": "Créer le rôle",
    "title": "Nouveau rôle"
  },
  "createButton": "Nouveau rôle",
  "delete": {
    "confirm": "Supprimer le rôle",
    "description": "Le rôle et ses lignes de permissions sont supprimés.",
    "failed": "Impossible de supprimer le rôle",
    "hasMembers": "« {name} » compte encore {count, plural, one {# membre} other {# membres}}. Choisissez le rôle vers lequel les déplacer — Adminium ne laissera jamais un compte sans rôle.",
    "noMembers": "Personne ne détient « {name} », rien ne sera donc déplacé.",
    "reassignPlaceholder": "Choisissez un rôle…",
    "reassignTo": "Déplacer les membres vers",
    "title": "Supprimer le rôle"
  },
  "list": {
    "title": "Rôles"
  },
  "loadFailed": {
    "body": "La matrice ci-dessous est incomplète : l’enregistrer retirerait des permissions qui ne sont simplement pas chargées. Rechargez la page avant toute modification.",
    "title": "Certaines permissions n’ont pas pu être lues"
  },
  "matrix": {
    "discard": "Abandonner",
    "empty": {
      "body": "Cette instance n’a signalé aucune permission attribuable, ce qui ne devrait pas arriver — rechargez la page, et si le problème persiste, consultez le journal du serveur.",
      "title": "Aucune permission à afficher"
    },
    "label": "Permissions des rôles",
    "noChanges": "Aucune modification en attente",
    "pending": "{count, plural, one {# modification en attente} other {# modifications en attente}}",
    "rowHeader": "Permission",
    "title": "Permissions"
  },
  "memberCount": "{count, plural, one {# utilisateur} other {# utilisateurs}}",
  "permission": {
    "apiKeysManage": "Gérer les clés d’API",
    "auditRead": "Lire le journal d’audit",
    "connectionsManage": "Gérer les connexions aux bases de données",
    "exportsManage": "Gérer les exports de tout le monde",
    "importsManage": "Gérer les imports de tout le monde",
    "jobsManage": "Démarrer et annuler les tâches en arrière-plan",
    "manifestsManage": "Installer et gérer les applications et les modules",
    "jobsRead": "Voir toutes les tâches en arrière-plan",
    "llmRun": "Utiliser l’assistance IA",
    "pagesManage": "Créer et organiser les pages",
    "projectRead": "Lire les modifications de pages et de schéma pour une récupération de projet",
    "reportsManage": "Gérer les rapports planifiés",
    "rolesManage": "Gérer les rôles et les permissions",
    "schemaRemap": "Modifier les libellés et les remplacements du schéma",
    "schemaDdl": "Créer, modifier et supprimer des tables",
    "settingsManage": "Gérer les paramètres du serveur",
    "usersManage": "Gérer les utilisateurs",
    "filesManage": "Gérer les fichiers de tout le monde",
    "storageManage": "Gérer les destinations de stockage",
    "designerUse": "Créer des apps avec Adminium Designer",
    "paymentsManage": "Configurer les paiements",
    "paymentsRefund": "Effectuer des remboursements",
    "paymentsView": "Voir l’activité des paiements et l’exporter",
    "smsManage": "Configurer les SMS",
    "textsRead": "Lire les SMS des clients",
    "textsReply": "Répondre aux SMS des clients",
    "shippingManage": "Configurer la livraison",
    "privacyManage": "Trouver, télécharger et gérer les données d’une personne",
    "privacyPeople": "Trouver, télécharger et effacer les données d’une personne",
    "privacyRecords": "Voir ce qui est conservé et qui a ouvert quoi, et placer des gels de suppression",
    "analyticsView": "Voir les visiteurs et ce qui est compté",
    "translationsManage": "Modifier, importer et exporter les traductions",
    "translationsAi": "Remplir les traductions avec l’IA",
    "reviewsDelete": "Supprimer définitivement des avis",
    "aiMake": "Créer du contenu avec l’IA",
    "booksRead": "Voir ce qui part en comptabilité",
    "booksManage": "Associer, envoyer et écarter ce qui part en comptabilité"
  },
  "rename": {
    "failed": "Impossible de renommer le rôle",
    "title": "Renommer le rôle"
  },
  "saveFailed": {
    "title": "Impossible d’enregistrer tous les rôles"
  },
  "subtitle": "Ce que chaque rôle est autorisé à faire. Un utilisateur cumule les permissions de tous les rôles qu’il détient.",
  "title": "Rôles et permissions",
  "data": {
    "pagesView": "Voir toutes les pages",
    "read": "Lire les enregistrements",
    "readPii": "Voir les données personnelles des enregistrements",
    "history": "Voir qui a modifié un enregistrement, quand une table le garde pour elle",
    "create": "Créer des enregistrements",
    "update": "Modifier les enregistrements",
    "delete": "Supprimer des enregistrements",
    "export": "Exporter des enregistrements",
    "import": "Importer des enregistrements",
    "pagesEdit": "Modifier la mise en page des pages",
    "narrow": "{count, plural, one {# autorisation} other {# autorisations}} sur une seule page ou table s’appliquent aussi, en plus des lignes ci-dessous. L’enregistrement les conserve."
  },
  "apps": {
    "every": "Ouvrir les écrans du personnel de toutes les apps",
    "one": "Ouvrir les écrans du personnel de {app}",
    "shippingBook": "{app} : acheter des étiquettes, dans les limites que vous fixez",
    "shippingCancel": "{app} : demander le remboursement d’une étiquette",
    "shippingCustoms": "{app} : faire la déclaration en douane"
  },
  "rows": {
    "locked": "Super Admin atteint toutes les lignes.",
    "saveFirst": "Enregistrez ou annulez d’abord les modifications des autorisations.",
    "action": "Lignes",
    "actionLabel": {
      "read": "Lire",
      "update": "Modifier",
      "delete": "Supprimer"
    },
    "way": {
      "person": "la personne indiquée dans {column}",
      "listingDated": "toute personne inscrite pour elle dans {table} ce jour-là",
      "listing": "toute personne inscrite pour elle dans {table}",
      "parent": "quiconque atteint son élément {table}",
      "whileIn": "tant que {column} vaut {values}",
      "whileEmpty": "tant que {column} est vide",
      "whileSet": "tant que {column} est renseigné"
    },
    "follows": "Suit : {table}",
    "belongs": "Une ligne appartient à {ways}.",
    "sentence": {
      "all": "Toutes les lignes de {table}.",
      "allWhile": "Toutes les lignes de {table}",
      "team": "Seulement les lignes qui appartiennent à cette personne, ou à quelqu’un d’une équipe qu’elle dirige",
      "own": "Seulement les lignes qui appartiennent à cette personne",
      "unowned": "et les lignes qui n’appartiennent encore à personne",
      "while": "seulement tant que {column} vaut {values}",
      "by": "et seulement celles où {column} les désigne",
      "notThrough": "mais pas en tant que personne inscrite dans {listings}",
      "listedWhile": "et en tant que personne inscrite dans {listing}, seulement tant que {column} y vaut {values}",
      "listedWhileEmpty": "et en tant que personne inscrite dans {listing}, seulement tant que {column} y est vide",
      "listedWhileSet": "et en tant que personne inscrite dans {listing}, seulement tant que {column} y est renseigné",
      "viaOwn": "Seulement les lignes de {table} dont le {via} les désigne dans {column}",
      "viaTeam": "Seulement les lignes de {table} dont le {via} désigne dans {column} cette personne ou quelqu’un d’une équipe qu’elle dirige",
      "allWho": "Toutes les lignes de {table}, quel que soit {column}.",
      "only": "Seulement les lignes de {table} où {ways}",
      "onlyTeam": "Seulement les lignes de {table} où {ways}, ou quelqu’un d’une équipe qu’elle dirige",
      "onlyTeamWays": "Seulement les lignes de {table} où {ways}, ou de même pour quelqu’un d’une équipe qu’elle dirige"
    },
    "title": "Quelles lignes « {role} » atteint",
    "intro": "Un rôle atteint toutes les lignes d’une table qu’il peut ouvrir, sauf s’il est limité ici. Une limite ne vaut pour une personne que si chaque rôle qui lui donne la table est limité.",
    "loadFailed": "Impossible de lire les tables.",
    "empty": {
      "title": "Rien à limiter",
      "body": "Aucune table que ce rôle peut ouvrir n’indique à qui appartiennent ses lignes."
    },
    "tryAs": "Essayer en tant que",
    "tryAsNone": "Personne",
    "samplePerson": "{name} (exemple)",
    "failed": "Impossible d’enregistrer les limites de lignes",
    "private": "Lue par les personnes à qui chaque ligne appartient, et par personne d’autre. Il n’y a rien à choisir.",
    "reachLabel": "{action} : quelles lignes",
    "reach": {
      "all": "Toutes les lignes",
      "own": "Les siennes",
      "team": "Celles de son équipe",
      "allWhile": "Toutes les lignes, seulement tant que…"
    },
    "unowned": "et les lignes qui n’appartiennent encore à personne",
    "widened": "Ce rôle ouvre la table par une autorisation plus large. Enregistrer une limite lui donne aussi cette table nommément.",
    "count": "{name} verrait {reached} lignes sur {total} de {table}.",
    "capped": "Cette personne dirige plus de personnes qu’une portée n’en contient : toute son équipe n’est pas comptée.",
    "lifted": "{name} a aussi {roles}, qui donne toutes les lignes. Cette limite ne vaut pas pour cette personne.",
    "several": "Une seule suffit. L’application les a fixées, et elles restent telles qu’elle les a écrites.",
    "wayIs": {
      "person": "{column} est cette personne",
      "listing": "cette personne est inscrite dans {table}",
      "listingDated": "cette personne est inscrite dans {table} ce jour-là",
      "parent": "cette personne atteint son élément {table}"
    }
  },
  "partsOff": "Sa partie de l’application est désactivée : il ne donne rien tant qu’elle n’est pas activée.",
  "people": {
    "unnamed": "Personne sans nom"
  },
  "limits": {
    "note": "Vous ne pouvez attribuer que les autorisations que vous détenez vous-même. Les autres sont affichées mais ne peuvent pas être modifiées.",
    "notHeld": "Vous ne détenez pas cette autorisation, vous ne pouvez donc pas l’attribuer.",
    "roleAbove": "Ce rôle détient des autorisations que vous n’avez pas, vous ne pouvez donc pas le modifier.",
    "refused": "Vous ne pouvez attribuer que les autorisations que vous détenez vous-même, et vous ne pouvez pas modifier un rôle qui en détient plus que vous.",
    "noTargets": "Aucun rôle que vous pouvez attribuer ne peut accueillir ces membres : ce rôle ne peut donc pas encore être supprimé.",
    "fullAccess": "« Installer et gérer les applications et les modules » équivaut à un accès complet : les applications et modules exécutent du code sur ce serveur. Ne l’accordez qu’à une personne que vous nommeriez Super Admin."
  },
  "aiLimit": {
    "tokens": "tokens",
    "bad": "Un nombre entier entre {min} et {max}, ou vide pour la valeur par défaut.",
    "failed": "La limite n’a pas pu être enregistrée.",
    "title": "Limite IA par exécution (tokens)",
    "help": "Ce qu’un remplissage d’un rôle sans « Utiliser l’assistance IA » peut consommer. Il utilise la connexion par défaut. Vide signifie la valeur par défaut, {n} tokens.",
    "none": "Aucun rôle ne remplit les traductions avec l’IA sans « Utiliser l’assistance IA » : un rôle qui a les deux choisit son propre plafond."
  }
} as const;
