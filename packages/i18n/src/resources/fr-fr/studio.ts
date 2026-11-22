// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/studio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "addOns": {
    "browse": {
      "all": "Tout",
      "bundled": "Sur ce serveur",
      "categories": "Catégories",
      "discard": "Supprimer",
      "download": "Télécharger",
      "emptyBody": "Cette version n’en contient aucun et le catalogue en ligne est désactivé.",
      "emptyOnlineBody": "Le catalogue en ligne est activé, mais la dernière vérification n’a rien trouvé. Cherchez des nouveautés.",
      "emptyTitle": "Aucun module disponible",
      "install": "Installer",
      "missing": "Introuvable",
      "missingBody": "Ses fichiers ne sont pas sur ce serveur, rien n'en est donc chargé.",
      "needsNewer": "Nécessite Adminium {version} ou plus récent",
      "noMatchBody": "Aucun module ne correspond à cette recherche et à cette catégorie.",
      "noMatchTitle": "Aucun résultat",
      "offline": "Affiche les modules déjà présents sur ce serveur. La navigation en ligne est désactivée et rien ici n’a contacté Internet.",
      "online": "Inclut les modules du catalogue en ligne. Rechercher des versions plus récentes est une action distincte.",
      "refresh": "Rechercher des nouveautés",
      "search": "Rechercher des modules",
      "title": "Disponibles",
      "toggle": "Parcourir le catalogue en ligne",
      "upgrade": "v{version} disponible",
      "upgradeAction": "Mettre à jour",
      "getting": "Récupération…",
      "onlineList": "Ce que propose adminium.dev, et ce qui est déjà sur ce serveur. Installer récupère une extension et demande avant d’ajouter quoi que ce soit.",
      "offLine": "La liste d’adminium.dev est désactivée sur ce serveur. L’afficher demande la liste à adminium.dev, qui apprend ainsi l’adresse de ce serveur, l’heure et sa version d’Adminium. Installer une extension nomme cette extension.",
      "showAvailable": "Afficher ce qui est disponible",
      "fetchingTitle": "Récupération de la liste",
      "fetchingBody": "On demande à adminium.dev ce qui est disponible. Cela prend un instant."
    },
    "card": {
      "needsApiKey": "Nécessite une clé API",
      "needsOauth": "Se connecte via OAuth",
      "by": "par {author}",
      "comingSoon": "Bientôt disponible",
      "notYet": "Pas encore disponible",
      "updated": "Mis à jour le {date}"
    },
    "category": {
      "artwork": "Création",
      "data": "Données",
      "delivery": "Expédition",
      "email": "E-mail",
      "marketing": "Marketing",
      "payments": "Paiements"
    },
    "confirm": {
      "cancel": "Annuler",
      "close": "Fermer",
      "discard": "Supprimer",
      "discardBody": "Les fichiers téléchargés sont supprimés. Rien n’a été installé, donc rien d’autre ne change — vous pouvez le retélécharger quand vous voulez.",
      "discardTitle": "Supprimer ce téléchargement",
      "disconnect": "Déconnecter",
      "disconnectBody": "Ses clés sont supprimées et il cesse ses appels. Chaque table et chaque ligne qu’il a créées restent telles quelles, et vous pouvez le reconnecter à tout moment.",
      "disconnectTitle": "Déconnecter ce module",
      "uninstall": "Désinstaller",
      "uninstallBody": "Ses clés sont supprimées et ses fichiers retirés de ce serveur. Chaque table et chaque ligne qu’il a créées restent telles quelles. Vous pourrez le réinstaller plus tard.",
      "uninstallTitle": "Désinstaller ce module",
      "updateTitle": "Mettre à jour vers {version}",
      "updateBody": "Cette version modifie les tables du module complémentaire. Rien de ce que vous avez n’est supprimé ; tant que la mise à jour n’est pas terminée, le module ne fait rien.",
      "update": "Mettre à jour",
      "updatePublicBody": "Cette version ouvrirait davantage le module au public. Mettez à jour sans cocher la case et rien de nouveau n’est ouvert.",
      "updateRolesBody": "Cette version permet à des rôles d’applications d’en faire plus avec les tables du module. Vérifiez ce que chacun obtient avant de mettre à jour.",
      "updateCopyTitle": "Mettre à jour {addOn} sur {database} vers {version}",
      "updateCopyOf": "Copie {n} sur {total}. Chaque copie tourne avec la même version, elles sont donc mises à jour l’une après l’autre.",
      "updateWiderBody": "Cette version montre davantage aux visiteurs via des points d’accès qu’ils utilisent déjà. Vérifiez ce que chacun montre avant de mettre à jour."
    },
    "connect": {
      "apiKey": "Clé API",
      "submit": "Connecter"
    },
    "consent": {
      "cancel": "Annuler",
      "close": "Fermer",
      "confirm": "Installer",
      "hosts": "Attacher à",
      "loading": "Analyse de ce que cela ferait…",
      "subtitle": "Ce que ce module fera, avant qu’il puisse le faire.",
      "title": "Installer {name}",
      "database": "Quelle base de données ?",
      "databaseHelp": "Ce module complémentaire a ses propres tables, et elles vont toutes dans une seule base de données. Il ne pourra pas être déplacé ensuite.",
      "databasePick": "Choisir une base de données"
    },
    "error": "Une erreur est survenue",
    "incomplete": {
      "tables": "pendant la création de ses tables",
      "seeds": "pendant l’ajout des lignes de départ de ses tables",
      "writers": "pendant l’ajout de ses pages, rôles et règles",
      "finish": "pendant la finalisation",
      "body": "L’installation s’est arrêtée {stage}. Rien n’a été annulé et rien n’est perdu : installez-le de nouveau pour terminer.",
      "update": "La mise à jour s’est arrêtée en cours de route. Rien n’a été annulé et, tant qu’elle n’est pas terminée, le module ne fait rien : relancez la mise à jour pour la terminer."
    },
    "installed": {
      "connected": "Connecté",
      "disconnect": "Déconnecter",
      "egress": "Peut contacter : {hosts}",
      "emptyBody": "Installez un module ci-dessus et il apparaîtra ici avec ses hôtes et sa connexion.",
      "emptyTitle": "Rien d’installé pour l’instant",
      "missing": "Introuvable",
      "missingBody": "Ses fichiers ne sont pas sur ce serveur, rien n'en est donc chargé. Réinstallez-le, ou supprimez-le.",
      "untrusted": "Son code n’a pas été chargé : Adminium ne sait pas qui a créé ce paquet (ce n’est ni un paquet livré avec cette version, ni un paquet du catalogue). Installez-le depuis le catalogue pour l’utiliser.",
      "notLoaded": "Une partie de son code n’a pas été chargée. Le journal du serveur indique pourquoi.",
      "notConnected": "Non connecté",
      "off": "désactivé",
      "on": "activé",
      "title": "Installés",
      "uninstall": "Désinstaller",
      "setUpInPayments": "Configurer dans Paiements",
      "paymentsWho": "Une personne ayant l’autorisation « Configurer les paiements » le configure dans Paiements.",
      "sourcesWhere": "Configurez ses sources sur son écran « Sources ».",
      "sourceEgress": "{source} peut contacter : {hosts}",
      "sourceWebsite": "{source} : Adminium lit lui-même le site de chaque entreprise"
    },
    "job": {
      "body": "Récupération et vérification. Rien n’est installé sans votre accord.",
      "failed": "Le téléchargement ne s’est pas terminé. Rien n’a été installé.",
      "title": "Téléchargement"
    },
    "plan": {
      "blocked": "Impossible d’installer ici",
      "needsColumns": "Ce module a besoin de colonnes que vous n’avez pas",
      "needsColumnsBody": "Adminium n’ajoute pas de colonnes aux tables qui vous appartiennent déjà. Ajoutez-les vous-même, puis installez.",
      "noData": "Ce module ne lit ni n’écrit de tables qui lui soient propres.",
      "reuse": "Ce module utilisera des tables que vous avez déjà :",
      "willCreate": "Cela créera des tables dans votre base de données",
      "willCreateBody": "L’installation crée ces tables. Une désinstallation ultérieure les laisse intactes, ainsi que leurs données.",
      "database": "Ses tables vont dans la base de données « {name} ».",
      "pages": "Pages : {names}.",
      "roles": "Rôles : {names}. Le premier vous est attribué, pour que vous puissiez ouvrir ses pages.",
      "lists": "Listes de choix : {names}.",
      "documents": "Mises en page de documents : {count}.",
      "seeds": "Ses tables commencent avec quelques lignes, que vous pouvez modifier.",
      "makesTitle": "L’installation ajoute aussi"
    },
    "settings": {
      "badJson": "Ce n’est pas du JSON valide ; rien n’a été enregistré.",
      "fillFailed": "Le réglage propre à ce module n’a pas pu être chargé. Rien n’en a été exécuté.",
      "fillSaveFailed": "Cette modification n’a pas pu être enregistrée. Rien n’a changé.",
      "notHere": "Ce module n’est pas installé",
      "notHereBody": "Ce module n’est pas installé ici, ou ses réglages ne vous reviennent pas. Un administrateur peut l’installer, ou confier ses réglages à votre rôle.",
      "pageNamed": "Réglages : {name}",
      "pageTitle": "Réglages du module",
      "save": "Enregistrer les réglages",
      "title": "Réglages"
    },
    "sideload": {
      "file": "Fichier du paquet (.tgz)",
      "hint": "Pour un serveur sans internet. Vérifié exactement comme un téléchargement, il lui faut donc l’empreinte fournie.",
      "sha": "Intégrité (sha512-…)",
      "shaHint": "L’empreinte sha512- publiée avec la version, affichée à côté de son lien de téléchargement sur adminium.dev/marketplace. Refusé si les octets n’y correspondent pas.",
      "submit": "Téléverser",
      "title": "Téléverser un paquet",
      "uploaded": {
        "title": "{name} {version} téléversé",
        "body": "Installez-le depuis la liste ci-dessus."
      },
      "untrusted": "Le paquet est enregistré et peut être installé, mais Adminium ne sait pas qui l’a créé : la partie qui prend des décisions pendant l’enregistrement d’une fiche ne s’exécutera pas.",
      "untrustedCode": "Le paquet est enregistré et peut être installé, mais Adminium ne sait pas qui l’a créé : le code qu’il exécute dans Adminium ne s’exécutera pas. Installez-le depuis le catalogue pour l’utiliser."
    },
    "subtitle": "Des capacités supplémentaires pour vos applications — expédition, graphisme, données. Chacune indique ce dont elle a besoin avant l’installation.",
    "title": "Modules",
    "uninstall": {
      "inUseTitle": "Il est encore utilisé",
      "inUsePosting": "Une règle sur « {table} » lui transmet des lignes.",
      "inUsePrice": "La règle de prix sur « {table} » lui demande des prix.",
      "inUseFeature": "{app} l’utilise pour « {feature} ». Désactivez-le d’abord pour {app}.",
      "pages": "Ses pages sont supprimées : {names}.",
      "pagesKept": "Les pages que vous avez modifiées restent les vôtres : {names}.",
      "roles": "Ses rôles sont supprimés : {names}. Les personnes qui en ont un le perdent ({count}).",
      "tables": "Ses tables restent, avec toutes leurs lignes : {names}.",
      "drop": "Supprimer aussi ses tables et tout leur contenu. Cette action est irréversible.",
      "type": "Saisissez {key} pour supprimer ses tables"
    },
    "upgradeNote": "La mise à jour conserve les hôtes auxquels un module est attaché ainsi que sa connexion existante.",
    "veto": {
      "body": "Le réglage est enregistré, mais les fonctions réseau sont coupées sur ce serveur et cela prime. Les modules déjà téléchargés fonctionnent, et vous pouvez en téléverser un.",
      "title": "Ce déploiement ne peut pas consulter le catalogue en ligne"
    },
    "public": {
      "title": "Accès public",
      "through": "Vos clients peuvent y accéder par la clé publique d’une application à laquelle il est rattaché : {refs}.",
      "link": "Il crée sa propre clé de lien : la personne qui détient un lien ouvre cet enregistrement seulement, et ne peut que le lire.",
      "ownLink": "Il crée sa propre clé de lien : quiconque détient le lien propre d’un enregistrement ouvre cet enregistrement, et peut en modifier une partie tant qu’il est dans un état que l’extension indique.",
      "ownLinkRemove": "Il crée sa propre clé de lien : quiconque détient le lien propre d’un enregistrement ouvre cet enregistrement, et peut en modifier une partie ou le supprimer tant qu’il est dans un état que l’extension indique.",
      "allow": "Autoriser l’accès public",
      "allowHelp": "Sans cocher, rien n’est ouvert au public. Vous pourrez l’autoriser plus tard.",
      "cannot": "Seule une personne autorisée à gérer les clés d’API peut l’autoriser.",
      "askTitle": "Autoriser l’accès public ?",
      "askBody": "{name} est activé pour {app}, et rien n’en est encore ouvert au public. En l’autorisant, ceci est ajouté à la clé publique de {app} : {refs}.",
      "askLater": "Pas maintenant",
      "askConfirm": "Autoriser"
    },
    "forms": {
      "notVouched": "Le paquet est enregistré et peut être installé, mais Adminium ne sait pas qui l’a créé : ses formulaires ne s’ouvriront pas pour les visiteurs. Installez-le depuis le catalogue pour les utiliser."
    },
    "copyFailed": "{database}, copie {n} sur {total} : {message}",
    "copiesDone": "{count, plural, one {La copie précédente est à jour.} other {Les # copies précédentes sont à jour.}} Cliquez sur Mettre à jour pour continuer."
  },
  "capability": {
    "importNoLiveHealth": "Pas de connexion à une base de données réelle — les contrôles de santé et la détection de dérive du schéma sont indisponibles pour cette source.",
    "importNoRowCounts": "Les fichiers de schéma ne contiennent pas de nombres de lignes — la liste des tables affiche — plutôt que des chiffres inventés.",
    "mysqlApproxRows": "Les nombres de lignes MySQL sont des estimations du moteur de stockage (dérive possible jusqu’à ±40 %) — affichés avec ≈.",
    "mysqlFkEnum": "Les métadonnées FK/enum de MySQL sont plus limitées : les tables MyISAM ne déclarent pas de clés étrangères, les enums sont des types enum(…) par colonne et les contraintes CHECK requièrent MySQL 8.0.16+ / MariaDB 10.2+.",
    "rowsApproximate": "Estimation du moteur de stockage — dérive possible jusqu’à ±40 % avec InnoDB.",
    "rowsNoEstimate": "Le moteur n’a communiqué aucune estimation pour cette table.",
    "rowsRunAnalyze": "Pas encore d’estimation — exécutez ANALYZE sur la base pour obtenir les nombres de lignes.",
    "rowsUnavailable": "Les fichiers de schéma n’ont pas de base de données réelle — les nombres de lignes restent inconnus tant que vous n’en connectez pas une.",
    "sqliteCheckEnums": "SQLite n’a pas de type enum natif — les enums sont synthétisés à partir des contraintes CHECK (col IN (…)).",
    "sqliteNoComments": "SQLite n’a pas de commentaires de colonne — utilisez l’éditeur de remappage du schéma pour ajouter des libellés."
  },
  "design": {
    "adopt": {
      "action": "Ajouter à mon application",
      "done": "{created} pages créées, {updated} mises à jour, {unchanged} déjà à jour.",
      "everything": "Cette connexion affiche déjà toutes les tables ; rien n’a eu besoin d’être inclus.",
      "forbidden": "Votre rôle peut modifier le schéma mais pas générer des pages. Demandez à un administrateur disposant de la gestion des connexions d’ajouter ces tables à l’application.",
      "grants": "Aucun rôle ne reçoit l’accès automatiquement — accordez-le dans Paramètres → Rôles.",
      "offer": "Une nouvelle table ne sert à rien tant qu'elle n'a pas de page. Ajouter {tables} à votre application ?",
      "skippedEdited": "Laissées intactes parce que vous les avez modifiées : {pages}."
    },
    "apply": "Appliquer",
    "brokenEnumValues": "Chaque valeur autorisée de {columns} doit être renseignée et différente des autres.",
    "ceiling": {
      "authorise": "Autoriser cette réécriture",
      "body": "{table} contient plus de {rows} lignes — au-delà de la taille qu’Adminium réécrit de lui-même. Seul un Super Admin peut l’autoriser, et la table restera verrouillée pendant toute la réécriture.",
      "hint": "Saisissez le nom de la table exactement tel qu’il apparaît ci-dessus.",
      "notYours": "{table} contient plus de {rows} lignes. Seul un Super Admin peut autoriser une réécriture de cette taille — demandez-en un, ou effectuez la modification pendant une fenêtre de maintenance avec vos propres outils.",
      "prompt": "Saisissez à nouveau {table} pour autoriser la réécriture"
    },
    "column": {
      "default": "Valeur de départ",
      "defaultValue": "Valeur",
      "help": "Que signifient ces réglages ?",
      "length": "Longueur",
      "link": "Lié à",
      "linkHelp": "Reliez ceci à une ligne d’une autre table.",
      "linkTypeNote": "Le type correspond à la clé de la table liée.",
      "name": "Nom",
      "namePlaceholder": "client_id",
      "noLink": "Rien",
      "onDelete": "Si la ligne liée est supprimée",
      "precision": "Précision",
      "primaryKey": "Clé primaire",
      "remove": "Supprimer {name}",
      "required": "Obligatoire",
      "type": "Type",
      "unique": "Unique"
    },
    "confirm": {
      "body": "Cette modification supprime des données ou un objet. Adminium ne peut pas l'annuler.",
      "cancel": "Annuler",
      "close": "Fermer",
      "confirm": "Appliquer les modifications",
      "prompt": "Saisissez {word} pour confirmer",
      "title": "Appliquer une modification destructrice"
    },
    "default": {
      "autoincrement": "Compter à partir de la dernière ligne",
      "false": "Non",
      "literal": "Une valeur",
      "none": "Rien",
      "now": "La date et l’heure actuelles",
      "true": "Oui",
      "uuid": "Un nouvel identifiant unique"
    },
    "designer": "Concepteur de tables",
    "discard": "Abandonner les modifications",
    "discardTable": "Abandonner cette nouvelle table",
    "dropping": "Marquée pour suppression",
    "empty": {
      "body": "Créez une table ou choisissez-en une à modifier. Rien n'atteint votre base de données avant que vous n'examiniez les instructions et ne les appliquiez.",
      "title": "Concevez votre schéma"
    },
    "error": {
      "atColumn": "Colonne {n}, {field}",
      "atTable": "Table {field}",
      "empty": "Un nom est requis.",
      "identifier": "Utilisez des minuscules, des chiffres et des tirets bas, en commençant par une lettre.",
      "tooLong": "Trop long — {dialect} autorise {max} caractères.",
      "unsafeDefault": "Cette expression par défaut ne peut pas être utilisée : elle contient un point-virgule, un commentaire, une barre oblique inverse, un signe dollar, ou un guillemet ou une parenthèse non fermés. Modifiez-la, puis réessayez.",
      "unsafeType": "Ce type de colonne ne peut pas être utilisé : il contient plus qu’un type, comme un point-virgule, un commentaire, une contrainte, ou un guillemet ou une parenthèse non fermés. Modifiez-le, puis réessayez.",
      "unsafeCheck": "Cette vérification ne peut pas être utilisée : elle contient un point-virgule, un commentaire, une barre oblique inverse, un signe dollar, ou un guillemet ou une parenthèse non fermés. Modifiez-la, puis réessayez."
    },
    "existing": "Tables existantes",
    "hazard": {
      "irreversible": "Irréversible",
      "locking": "Pose un verrou",
      "lossy": "Supprime des données",
      "refused": "Refusé",
      "rewrite": "Réécrit la table",
      "safe": "Sûr"
    },
    "help": {
      "close": "Fermer",
      "default": {
        "example": "Un champ « créé le » qui démarre à la date et l’heure actuelles n’a jamais à être saisi, et ne peut pas être faux.",
        "term": "Valeur de départ",
        "what": "Ce que contient le champ quand personne ne le remplit. C’est la base de données qui inscrit la valeur, y compris pour les lignes créées en dehors d’Adminium."
      },
      "keyGeneration": {
        "example": "Seul PostgreSQL sait générer un identifiant unique et le renvoyer aussitôt ; sur les autres moteurs, la clé s’incrémente.",
        "term": "Comment la clé est remplie",
        "what": "D’où vient l’identifiant de chaque ligne. Compter à partir de la dernière ligne donne 1, 2, 3 et convient à la plupart des tables ; un identifiant unique est long et aléatoire, plus difficile à deviner et à lire à voix haute."
      },
      "link": {
        "example": "Une réservation est liée à un client. Adminium affiche alors le client sur la réservation, et les réservations sur le client.",
        "term": "Lien vers une autre table",
        "what": "Relie cette ligne à une ligne d’une autre table, et demande à la base de données de veiller à ce que ce lien reste valide — vous ne pouvez pas pointer vers quelque chose qui n’existe pas."
      },
      "primaryKey": {
        "example": "Sans clé primaire, Adminium peut lister les lignes, mais il ne peut ni en modifier ni en supprimer une en particulier.",
        "term": "Clé primaire",
        "what": "Le champ qui identifie chaque ligne — celui qu’Adminium utilise pour distinguer une ligne d’une autre. Chaque table devrait en avoir exactement un, et c’est presque toujours le champ « id » créé pour vous."
      },
      "required": {
        "example": "Une commande a besoin d’un client, donc ce champ est obligatoire. Une note de livraison est facultative, donc elle ne l’est pas.",
        "term": "Obligatoire",
        "what": "Le champ doit être rempli. Une ligne ne peut pas être enregistrée tant qu’il est vide."
      },
      "subtitle": "Des descriptions en langage simple de chaque paramètre, et de ce qu’il change pour les personnes qui utilisent votre application.",
      "title": "Ce que signifient ces champs",
      "type": {
        "example": "Un numéro de téléphone est généralement du texte, pas un nombre — les nombres perdent les zéros du début.",
        "term": "Type",
        "what": "Le genre d’information que contient le champ — des mots, des nombres entiers, de l’argent, une date, une réponse oui/non. Choisir le bon type est ce qui permet à Adminium d’afficher un sélecteur de date plutôt qu’une zone de texte, et d’additionner une colonne de montants."
      },
      "unique": {
        "example": "Deux clients ne devraient pas partager la même adresse e-mail — marquez ce champ comme unique et ils ne le pourront plus.",
        "term": "Unique",
        "what": "Deux lignes ne peuvent pas contenir la même valeur. La base de données refuse la seconde."
      },
      "values": {
        "example": "Un statut : nouveau, en cours ou terminé. Personne ne peut taper « en-cour » et créer un quatrième statut par accident.",
        "term": "Valeurs autorisées",
        "what": "La liste complète des réponses que ce champ accepte. La base refuse tout le reste, et Adminium affiche la liste sous forme de boutons ou de menu plutôt qu’une zone de texte."
      }
    },
    "keepTable": "Conserver {table}",
    "newTable": "Nouvelle table",
    "onDelete": {
      "cascade": "Supprimer aussi cette ligne",
      "restrict": "Empêcher la suppression",
      "setNull": "Laisser ce champ vide"
    },
    "plan": "Examiner les modifications",
    "result": {
      "applied": "Appliqué. Adminium a relu votre schéma.",
      "failed": "Rien n'a été appliqué — votre base de données est inchangée. {error}",
      "partial": "Partiellement appliqué : {done} étapes sur {total} ont été exécutées. Réappliquer les mêmes modifications les termine.",
      "repaired": "Le renommage a été répercuté sur {pages, plural, one {# page} other {# pages}}, {grants, plural, one {# autorisation de rôle} other {# autorisations de rôle}} et {overrides, plural, one {# substitution de schéma} other {# substitutions de schéma}}."
    },
    "review": {
      "noChanges": "Aucune modification de schéma pour l’instant.",
      "pending": "Examinez vos modifications pour voir les instructions exactes qu’Adminium exécutera.",
      "steps": "Étapes prévues",
      "superAdmin": "Super administrateur",
      "unfinished": "Une application précédente sur cette connexion n’a jamais signalé de résultat. Son schéma est peut-être à mi-chemin entre deux formes — consultez l’historique des modifications avant d’en appliquer d’autres."
    },
    "reviewPane": "Examen",
    "table": {
      "addColumn": "Ajouter une colonne",
      "columns": "Colonnes",
      "drop": "Supprimer cette table",
      "dropHelp": "La table et toutes ses lignes sont détruites. Vous verrez exactement ce qui sera cassé avant toute exécution.",
      "keyCounted": "Compter à partir de la dernière ligne",
      "keyGeneration": "Comment la clé est remplie",
      "keyGenerationHelp": "Adminium relit la nouvelle ligne grâce à cette clé après chaque insertion.",
      "keyGenerationOne": "Sur {dialect}, une clé doit être un entier incrémenté : un identifiant généré par la base ne peut pas être relu après une insertion.",
      "keyUnique": "Un nouvel identifiant unique",
      "name": "Nom de la table",
      "nameHelp": "Lettres minuscules, chiffres et tirets bas.",
      "namePlaceholder": "reservations",
      "noKey": "Cette table n’a pas de clé primaire ; Adminium la traitera comme étant en lecture seule — les lignes peuvent être listées mais pas modifiées.",
      "renameHelp": "La modifier renomme la table dans votre base de données."
    },
    "unnamed": "Nommez chaque table et chaque colonne pour examiner les modifications.",
    "unrepresentableDefaults": "Ces colonnes conservent une valeur par défaut générée par la base qu’Adminium ne peut pas modifier ici ; elle est laissée telle quelle : {columns}",
    "valuelessEnum": "Donnez au moins une valeur autorisée à {columns} pour vérifier les modifications.",
    "values": {
      "add": "Ajouter une valeur",
      "addOnly": "Cette liste est un type dans votre base de données, et Postgres ne peut ni supprimer ni renommer une valeur existante. Vous pouvez en ajouter d’autres.",
      "down": "Déplacer {value} vers le bas",
      "empty": "Une colonne à choix a besoin d’au moins une valeur avant que la modification puisse être vérifiée.",
      "label": "Valeurs autorisées",
      "placeholder": "in_progress",
      "remove": "Supprimer {value}",
      "up": "Déplacer {value} vers le haut",
      "value": "Valeur {n}"
    }
  },
  "diagram": {
    "ceiling": "Affichage des {shown} tables les plus connectées. {omitted} autres sont masquées — recherchez-en une pour l’ajouter.",
    "legend": {
      "declared": "Clé étrangère",
      "inferred": "Déduit",
      "virtual": "Ajouté dans Adminium"
    },
    "legendLabel": "Légende",
    "node": {
      "foreignKey": "Clé étrangère",
      "more": "+{count} de plus",
      "primaryKey": "Clé primaire"
    },
    "outline": {
      "intro": "{tables} tables et {relations} relations, sous forme de liste.",
      "more": " et {count} de plus",
      "referencedBy": "Référencé par : {list}",
      "references": "Références : {list}"
    },
    "saveLayout": "Enregistrer la disposition",
    "search": "Rechercher une table ou une colonne",
    "showDiagram": "Afficher le diagramme",
    "showList": "Afficher en liste"
  },
  "documents": {
    "cancel": "Annuler",
    "connectionLabel": "Connexion",
    "delete": "Supprimer",
    "delivery": {
      "email": "Envoyer à",
      "noEmail": "À personne — garder sur la fiche",
      "noEmailSlot": "Ce type de document n'a pas de champ d'adresse : il ne peut pas être envoyé.",
      "noSmtp": "Aucun serveur e-mail n'est configuré pour cet Adminium, rien ne peut donc être envoyé. Configurez-en un dans Studio → Paramètres → E-mail.",
      "stored": "Conservé sur la fiche, toujours."
    },
    "disabled": "désactivée",
    "edit": "Modifier",
    "empty": "Aucune correspondance pour l’instant.",
    "grants": {
      "refused": "Cette correspondance lit {tables}, que vous n’avez pas le droit de lire. Les documents qui en viennent échoueront pour vous.",
      "title": "Vous n’avez pas accès à tout cela"
    },
    "intro": "Une correspondance indique quelles colonnes de quelle table font une sorte de document, ce qui le déclenche et où il va.",
    "name": "Nommer cette correspondance",
    "newFrom": "Nouvelle correspondance pour :",
    "noProvider": "Aucun add-on installé ne peut encore établir de documents. Installez-en un depuis Add-ons et les correspondances possibles apparaîtront ici.",
    "pickTable": "Choisir une table…",
    "prefix": "Préfixe de numéro",
    "render": {
      "failedRow": "Rien n'a été dessiné : {reason}",
      "intro": "Dessinez-en un maintenant, à partir d'une ligne de votre choix. Rien n'est envoyé nulle part — il reste sur la fiche comme les autres.",
      "noRows": "Aucune ligne à dessiner pour l'instant.",
      "open": "Ouvrir",
      "pending": "Dessin en cours…",
      "pick": "Dessiner celle-ci",
      "ready": "Dessiné.",
      "saveFirst": "Enregistrez d'abord la correspondance. Un document se dessine à partir d'une correspondance enregistrée : vous verrez ce qu'elle donne avant tout le monde.",
      "search": "Rechercher des lignes",
      "slow": "Aucun document n'est encore apparu. Il attend peut-être son tour, ou cette installation n'exécute aucune tâche de fond — rien ne sera dessiné tant qu'elle ne le fait pas.",
      "slowTitle": "Toujours rien"
    },
    "save": "Enregistrer la correspondance",
    "slot": {
      "byDefault": "Rempli par Adminium",
      "lineColumnOf": "{column} de chaque ligne",
      "lineColumns": "Ce qui remplit chaque colonne d'une ligne",
      "looksLikeLines": "ressemble à des lignes",
      "noChildren": "Rien dans votre base ne pointe vers cette table : il n'y a donc aucune ligne à dessiner. Un document a besoin d'une table enfant avec une clé étrangère vers celle-ci.",
      "noLines": "Aucune ligne",
      "pii": "données masquées",
      "typed": "Une valeur que je saisis",
      "typedHint": "Saisie ici, non lue dans vos données — chaque document de cette correspondance reçoit la même valeur.",
      "typedValue": "Valeur pour {slot}",
      "unmapped": "Non rempli"
    },
    "step": {
      "delivery": "Où il va",
      "kind": "Sorte",
      "mapping": "Ce qui remplit chaque champ",
      "mappingHelp": "Chaque champ lit une colonne, ou prend une valeur que vous saisissez ici.",
      "render": "Essayer sur une ligne",
      "table": "Connexion et table",
      "trigger": "Ce qui le déclenche"
    },
    "tableLabel": "Table",
    "title": "Correspondances de documents",
    "trigger": {
      "created": "Quand une ligne est ajoutée",
      "manual": "Uniquement à la demande",
      "manualShort": "à la demande",
      "note": "Les lignes venues d’un import ou écrites directement dans la base ne déclenchent rien — seules les écritures passant par Adminium le font.",
      "noteTitle": "Ce qui compte comme changement",
      "updated": "Quand une ligne change",
      "whenColumn": "Seulement quand cette colonne change",
      "anyColumn": "N’importe quelle colonne",
      "whenValue": "…et prend cette valeur",
      "whenValuePlaceholder": "N’importe quelle valeur",
      "whenHelp": "Laissez « N’importe quelle colonne » et chaque modification de la ligne génère de nouveau le document — et le renvoie par e-mail s’il est envoyé. Choisissez une colonne et une valeur, par exemple le statut et « payé », pour ne le générer qu’une fois."
    },
    "unbound": "Reste à remplir : {slots}",
    "deleteConfirm": {
      "title": "Supprimer ce mappage ?",
      "body": "La règle qui le déclenche est aussi supprimée, et les documents déjà produits perdent leur lien vers lui. Cette action est irréversible.",
      "prompt": "Saisissez {name} pour confirmer",
      "confirm": "Supprimer le mappage"
    },
    "deleteFailed": "Le mappage n’a pas été supprimé",
    "loadFailed": "Impossible de charger les mappages"
  },
  "enrich": {
    "byo": {
      "cardDescription": "Copiez une invite autonome dans Claude Code, ChatGPT, n’importe quoi — puis recollez le JSON. Aucune clé nécessaire, rien ne quitte cette machine automatiquement.",
      "cardTitle": "Copier une invite vers mon propre outil d’IA",
      "cardTitleRecommended": "Copier une invite vers mon propre outil IA — recommandé",
      "chunkTab": "Invite {index}",
      "chunkTabs": "Segments d’invite",
      "chunkValid": "Segment {index} validé",
      "continueReview": "Continuer vers la vérification",
      "copyErrors": "Copier les erreurs pour votre outil d’IA",
      "copyErrorsDone": "Erreurs copiées",
      "copyErrorsHint": "Recollez ceci dans votre outil d’IA pour obtenir une réponse corrigée.",
      "copyPrompt": "Copier l’invite",
      "copyPromptDone": "Invite copiée",
      "download": "Télécharger .md",
      "droppedItems": "{count} suggestions ont été écartées lors de la validation — la vérification montre le reste.",
      "errorsTitle": "La validation a trouvé {count} problèmes",
      "guidance": "Exécutez ceci dans n’importe quel outil d’IA — Claude Code, ChatGPT, peu importe. Collez le JSON renvoyé ci-dessous.",
      "mergedBody": "Les suggestions sont prêtes à être vérifiées par rapport à la base heuristique.",
      "mergedTitle": "Les {count} segments sont validés et fusionnés",
      "mergedTitleSingle": "Réponse validée",
      "pasteLabel": "Collez la réponse JSON",
      "pastePlaceholder": "Collez la réponse JSON ici…",
      "pendingBody": "Collez la réponse JSON ci-dessus et validez-la pour passer à la vérification.",
      "pendingBodyChunked": "Chaque segment doit être validé avant la fusion des suggestions. Collez et validez chaque invite ci-dessus.",
      "pendingTitle": "Validez chaque invite pour continuer",
      "promptLabel": "Invite d’enrichissement",
      "promptLabelN": "Invite d’enrichissement {index} sur {total}",
      "requestFailed": "Impossible de joindre le serveur pour valider — réessayez.",
      "tokenChip": "≈ {tokens} jetons",
      "valid": "Réponse validée",
      "validate": "Valider",
      "wholeDocument": "document entier"
    },
    "copied": "Copié",
    "createFailed": "Impossible de construire l’invite d’enrichissement — réessayez.",
    "createFailedTitle": "Impossible de démarrer",
    "direct": {
      "back": "Retour aux options",
      "building": "Construction de l’invite…",
      "cancel": "Annuler",
      "continueReview": "Continuer vers la vérification",
      "done": "Enrichissement terminé — vérifiez les suggestions.",
      "errorTitle": "Échec de l’enrichissement",
      "failed": "L’exécution du fournisseur a échoué. Vérifiez vos paramètres d’IA et réessayez.",
      "jobFailed": "L’exécution de l’enrichissement ne s’est pas terminée.",
      "logLabel": "Journal d’enrichissement",
      "retry": "Réessayer",
      "startFailed": "Impossible de démarrer l’exécution — réessayez.",
      "subtitle": "Envoi de votre schéma à",
      "title": "Enrichissement par IA"
    },
    "fileBody": "Les sources de type fichier de schéma n’ont pas encore d’instantané à enrichir. Connectez une base de données active pour utiliser l’enrichissement par IA, ou continuez — la base heuristique génère tout de même une application complète.",
    "fileTitle": "L’enrichissement par IA nécessite une base de données active",
    "noTablesBody": "Cette base de données n’a pas encore de tables : l’IA n’a donc rien à étiqueter ni à regrouper. Continuez — dès que des tables existeront, vous pourrez lancer l’enrichissement par IA à tout moment depuis Paramètres → IA.",
    "noTablesTitle": "Aucune table à enrichir",
    "generatePrompt": "Générer l’invite",
    "intentLabel": "Comment souhaitez-vous enrichir ?",
    "localeLocked": "(requis)",
    "localesLegend": "Traduire les libellés en",
    "noSections": "Sélectionnez au moins un groupe de décisions à enrichir.",
    "provider": {
      "configError": "Impossible de charger les paramètres du fournisseur — configurez-en un dans Paramètres → IA, puis revenez à cette étape.",
      "description": "Lancez l’enrichissement maintenant avec votre fournisseur configuré. Vous vérifiez chaque suggestion sous forme de diff.",
      "networkDisabled": "Cet Adminium n'a pas d'accès Internet sortant : il ne peut joindre aucune API de fournisseur. Utilisez plutôt l'aller-retour copier-coller — même invite, même revue.",
      "readyBody": "Choisissez « Utiliser mon fournisseur d’IA » ci-dessus pour lancer l’enrichissement de cette connexion maintenant.",
      "readyTitle": "Fournisseur d’IA configuré",
      "setUpHere": "Configurer un fournisseur ici",
      "setUpHide": "Masquer la configuration du fournisseur",
      "settingsHint": "Vous voulez le lancer directement ?",
      "settingsLink": "Configurer un fournisseur dans Paramètres → IA",
      "title": "Utiliser mon fournisseur d’IA",
      "unconfigured": "Aucun fournisseur d’IA n’est encore configuré — configurez-en un ci-dessous, ou copiez une invite dans votre propre outil d’IA."
    },
    "providerFallback": "votre fournisseur d’IA",
    "samplingHint": "Inclut jusqu’à 20 valeurs réelles par colonne non-PII dans l’invite.",
    "samplingPreviewBody": "Jusqu’à 20 valeurs les plus fréquentes par colonne non-PII, plus min/max pour les colonnes numériques et de date. Les colonnes marquées PII ne sont jamais échantillonnées. Tout le reste demeure purement agrégé. Vérifiez l’invite exacte avant de copier (BYO) — rien n’est envoyé sans votre action.",
    "samplingPreviewTitle": "Ce qui quitte cette machine",
    "samplingTitle": "Inclure des valeurs d’exemple",
    "section": {
      "enums": "Sémantique des énumérations",
      "groups": "Groupes de navigation",
      "icons": "Icônes",
      "keys": "Colonnes clés",
      "labels": "Libellés et descriptions",
      "microcopy": "Microcopie",
      "pii": "PII et masquage",
      "relations": "Relations",
      "templates": "Modèles de page",
      "widgets": "Widgets de tableau de bord"
    },
    "sectionsLegend": "Que doit décider l’IA ?",
    "skip": {
      "confirmBody": "L’application générée utilisera les libellés, groupes et tableaux de bord heuristiques. Continuez la génération — vous pouvez lancer l’enrichissement par IA à tout moment depuis Paramètres → IA.",
      "confirmTitle": "Poursuite avec l’heuristique",
      "description": "Générer à partir de la base heuristique. Vous pourrez enrichir plus tard depuis Paramètres → IA — ignorer n’est jamais pénalisé.",
      "title": "Ignorer — utiliser uniquement l’heuristique"
    },
    "startOver": "Recommencer",
    "startProvider": "Démarrer l’enrichissement",
    "subtitle": "Affinez éventuellement les libellés, groupes, énumérations et tableaux de bord générés à l’aide d’un LLM. La base heuristique fonctionne sans cela — ceci ajoute seulement des suggestions que vous vérifiez avant toute application.",
    "title": "Enrichir avec l’IA"
  },
  "generate": {
    "errorTitle": "Échec de la génération",
    "failed": "Échec de la génération — réessayez, ou relancez d’abord l’introspection.",
    "fileBody": "Votre schéma a été analysé proprement et l’aperçu ci-dessus est réel. Générer une application fonctionnelle directement depuis un fichier de schéma (avec des lignes fictives) n’est pas encore disponible — connectez une base active pour générer dès aujourd’hui.",
    "fileTitle": "Fichier de schéma analysé — la génération nécessite une base active",
    "log": {
      "classifying": "Classification du schéma…",
      "composing": "Composition des modèles…",
      "done": "{pages} pages générées dans {groups} groupes de navigation",
      "writing": "Écriture des pages…"
    },
    "logLabel": "Journal de génération",
    "openApp": "Ouvrir votre application",
    "run": "Générer le tableau de bord",
    "subtitle": "Une page par table incluse plus des tableaux de bord par domaine — intention :",
    "successBody": "{pages} pages dans {groups} groupes de navigation — générées depuis votre schéma, modifiables dans le Studio.",
    "successTitle": "Votre tableau de bord est prêt",
    "title": "Générez votre application",
    "blankBody": "Rien n’a été généré, comme vous l’avez demandé. Construisez votre première page à partir de cette connexion quand vous serez prêt.",
    "blankTitle": "Votre connexion est prête",
    "createPage": "Créer une page"
  },
  "hostedApps": {
    "browse": {
      "title": "Applications installables",
      "subtitle": "Des applications prêtes à l’emploi livrées avec cette version. En installer une crée les tables nécessaires et sert ses écrans — rien ne se passe avant que vous confirmiez le plan.",
      "search": "Rechercher des applications…",
      "clear": "Effacer la recherche",
      "all": "Toutes",
      "by": "par {publisher}",
      "install": "Installer",
      "installed": "Installée",
      "missing": "Introuvable",
      "noMatch": "Aucune application ne correspond",
      "noMatchBody": "Essayez un autre terme, ou une autre catégorie.",
      "emptyTitle": "Aucune application à installer",
      "emptyBody": "Les applications livrées avec cette version apparaissent ici. Faites pointer ADMINIUM_BUNDLED_APPS vers un dossier de paquets, ou téléversez-en un.",
      "unreadable": "Le manifeste de ce paquet n’a pas pu être lu. Il ne peut pas être installé — écartez-le ci-dessous.",
      "subtitleOnline": "Les applications livrées avec cette version, plus celles du catalogue en ligne. En installer une la télécharge si besoin et crée les tables nécessaires — rien ne se passe avant que vous confirmiez le plan.",
      "neverChecked": "Le catalogue en ligne est activé mais n’a pas encore été consulté. Recherchez des nouveautés pour afficher ses applications.",
      "refresh": "Rechercher des nouveautés",
      "toggle": "Parcourir le catalogue d’applications en ligne",
      "emptyOnlineBody": "Le catalogue en ligne est activé, mais rien n’est encore listé. Recherchez des nouveautés pour le récupérer.",
      "fromCatalog": "En ligne",
      "needsNewer": "Nécessite Adminium {version} ou plus récent",
      "comingSoon": "Bientôt disponible",
      "notYet": "Pas encore disponible",
      "updated": "Mis à jour le {date}",
      "needsAddOns": "Nécessite {names}",
      "fetching": "On demande à adminium.dev ce qui est disponible. Cela prend un instant.",
      "offLine": "La liste d’adminium.dev est désactivée sur ce serveur. L’afficher demande la liste à adminium.dev, qui apprend ainsi l’adresse de ce serveur, l’heure et sa version d’Adminium. Installer une application nomme cette application.",
      "showAvailable": "Afficher ce qui est disponible"
    },
    "domains": {
      "add": "Attacher un domaine",
      "docsLink": "Comment configurer un domaine",
      "hostLabel": "Hôte",
      "instanceLabel": "Instance",
      "instanceOwn": "L'application elle-même",
      "issuesTitle": "La carte des domaines a été refusée",
      "none": "Aucun domaine attaché.",
      "remove": "Retirer",
      "save": "Enregistrer les domaines",
      "savedBody": "Les attributions prennent effet en quelques secondes. Un hôte ne répond que lorsque son DNS et votre proxy atteignent réellement cette instance.",
      "savedTitle": "Enregistré",
      "stepDns": "Dirigez l’hôte vers ce serveur dans votre DNS — même type d’enregistrement et même cible que l’adresse par laquelle vous accédez à ce tableau de bord.",
      "stepProxy": "Donnez à l’hôte son propre bloc de site sur votre proxy inverse, en transmettant l’en-tête Host tel quel — puis rechargez le proxy. Modifier son fichier de configuration ne change rien à un processus déjà en cours d’exécution.",
      "stepSignIn": "Les surfaces personnel demandent une nouvelle connexion : les cookies de session appartiennent à un seul hôte, donc un hôte attribué vous envoie d’abord vers sa propre page de connexion.",
      "subtitle": "Pointez le DNS d’un domaine vers votre proxy, transmettez l’en-tête Host à Adminium, puis attachez-le ici — cet hôte sert alors la surface au lieu de ce tableau de bord. Les certificats restent sur votre proxy.",
      "surfaceLabel": "Surface",
      "title": "Domaines",
      "pages": "Formulaires et pages",
      "homeLabel": "Page d’accueil",
      "homeNone": "Aucun formulaire ni aucune page en ligne pour l’instant",
      "homeOff": "Cette page n’est plus en ligne : les visiteurs de {host} n’y trouvent rien.",
      "homeMissing": "Publiez d’abord un formulaire ou une page : cet hôte a besoin d’une page d’accueil en ligne.",
      "invalidHome": "La page d’accueil de {host} doit être l’adresse d’un formulaire ou d’une page en ligne sous /x/."
    },
    "emptyBody": "Pointez ADMINIUM_SURFACES_DIR vers un répertoire de surfaces compilées — un dossier par app et par côté, chacun avec son index.html — puis redémarrez. Elles sont alors servies sous /apps/ et apparaissent ici.",
    "emptyTitle": "Aucune surface d’app n’est servie",
    "error": "Un problème est survenu",
    "install": {
      "steps": {
        "bundle": "Paquet",
        "database": "Base de données",
        "plan": "Plan de schéma",
        "done": "Terminé"
      },
      "progress": "Progression de l’installation",
      "failed": "Échec de l’installation",
      "bundle": {
        "title": "Téléverser le paquet de l’application",
        "file": "Fichier du paquet (.tgz)",
        "fileHint": "Rien n’est créé tant que vous n’avez pas confirmé à l’étape du plan de schéma.",
        "fileOnly": "Le fichier de l’application (.tgz)."
      },
      "database": {
        "title": "Dans quelle base de données installer ?",
        "hint": "Choisissez une connexion accessible en écriture. C’est là que les tables seront créées, et c’est ce que l’application lit ensuite.",
        "tables": "Tables : {count}",
        "readOnly": "Lecture seule",
        "writable": "Accessible en écriture",
        "noWritable": "Aucune connexion en écriture",
        "allReadOnly": "Toutes les connexions ici utilisent un rôle en lecture seule, aucune application ne peut donc créer ses tables. Connectez-en d’abord une capable d’exécuter du DDL.",
        "version": "Installation de {app} {version}.",
        "ownCopy": "Chaque base de données peut avoir sa propre copie de {app}.",
        "noneTitle": "Aucune base de données",
        "none": "Connectez d’abord une base de données. Une application s’installe dans une base de données que ce serveur a déjà.",
        "installed": "Installée · {version}",
        "notTouched": "Cette copie a ses propres paramètres, rôles et modèles d’e-mail. {app} sur {databases} n’est pas touchée."
      },
      "plan": {
        "title": "Vérifier le plan de schéma",
        "hint": "Exactement ce qui sera créé dans votre base. Rien n’a encore été écrit.",
        "refused": "Cette application ne peut pas être installée ici",
        "create": "Créer",
        "reuse": "Réutiliser l’existante",
        "toggleDdl": "Afficher l’aperçu DDL",
        "ddl": "Aperçu DDL",
        "ddlNote": "À titre indicatif. Le serveur produit l’instruction exacte pour votre moteur, clés étrangères comprises.",
        "summary": "{created} créées · {reused} réutilisées",
        "ruleWarnings": "Certaines règles de cette app montreraient ce qu’une de vos tables garde caché : elles sont laissées de côté",
        "pageWarnings": "Certaines pages de cette app arriveront sans table",
        "oneVersion": "{database} a {app} {version}, et chaque copie d’une application utilise la même version. Mettez d’abord les copies à jour, puis installez celle-ci ici."
      },
      "done": {
        "body": "{key} est désormais servie. Choisissez ci-dessous où apparaît son côté personnel.",
        "titleApp": "{app} est installée",
        "tablesCreated": "Tables créées dans {connection}",
        "tablesKept": "Tables utilisées telles quelles",
        "pages": "Pages générées",
        "sampleNotAdded": "non ajoutées",
        "sampleAdding": "ajout en cours…",
        "sampleAdded": "ajoutées",
        "sampleLater": "Vous pourrez les ajouter plus tard depuis la page de l’app.",
        "titleOn": "{app} {version} est installée sur {database}",
        "rulesOff": "Règles qui envoient des données à l’extérieur",
        "rulesOffValue": "{count}, désactivées",
        "toDo": "{count, plural, one {# chose à faire} other {# choses à faire}}",
        "openPage": "Ouvrir la page de l’application"
      },
      "cancel": "Annuler",
      "back": "Retour",
      "upload": "Téléverser",
      "continue": "Continuer",
      "confirm": "Installer",
      "finish": "Gérer les applications",
      "staged": "Fichiers décompressés : {files}",
      "footerStep": "Étape {n} sur {total}",
      "chosen": {
        "title": "Installer {app}",
        "hint": "Cette application est livrée avec votre version et se trouve déjà sur le disque. Rien n’est créé tant que vous n’avez pas confirmé le plan de schéma."
      },
      "downloaded": {
        "hint": "Téléchargée depuis le catalogue d’applications en ligne et vérifiée d’après son empreinte publiée. Rien n’est créé tant que vous n’avez pas confirmé le plan de schéma."
      },
      "uploaded": {
        "hint": "Lu dans le manifest.json du paquet que vous avez téléversé. Rien n’est créé tant que vous n’avez pas confirmé le plan de schéma.",
        "replace": "Téléverser un autre paquet"
      },
      "check": {
        "title": "Vérifier les tables",
        "hint": "{app} les créera dans {connection}. Rien ne change tant que vous n’avez pas cliqué sur Installer.",
        "hintUse": "{app} utilisera celles-ci dans {connection} et n’en créera aucune. Rien ne change tant que vous n’avez pas cliqué sur Installer.",
        "hintSome": "{app} créera certaines d’entre elles dans {connection} et utilisera les autres. Rien ne change tant que vous n’avez pas cliqué sur Installer.",
        "summaryNew": "{count} nouvelles",
        "summaryEarlier": "{count} de votre installation précédente",
        "summaryShared": "{count} partagées avec une autre app",
        "summaryTaken": "{count, plural, one {# nom déjà pris} other {# noms déjà pris}}",
        "altPrefixInUse": "Vérifié avec le préfixe {prefix}.",
        "usualPrefix": "Utiliser le préfixe habituel",
        "badgeNew": "Nouvelle",
        "badgeEarlier": "À vous, d’une installation précédente",
        "badgeShared": "Partagée avec {app}",
        "badgeTaken": "Nom déjà pris",
        "columns": "{count, plural, one {# colonne} other {# colonnes}}",
        "keep": "L’utiliser et garder ses données",
        "sharedNote": "{app} utilise aussi cette table. Les deux apps continuent de lire et d’écrire les mêmes lignes.",
        "earlierNote": "Adminium a créé cette table lors d’une installation précédente de {app}.",
        "createPreview": "Aperçu de la création",
        "addsColumns": "{count, plural, one {Ajoute # colonne :} other {Ajoute # colonnes :}}",
        "widens": "Élargit {column}, de {from} à {to}.",
        "setIdentity": "{column} numérote lui-même les nouvelles lignes.",
        "enumValues": "{column} accepte aussi {values}.",
        "addUnique": "{column} ne pourra plus contenir deux fois la même valeur.",
        "addUniqueWith": "{column} ne pourra plus contenir deux fois la même valeur pour un même {with}.",
        "addLink": "{column} est lié à {to} : il ne peut désigner qu’une ligne qui existe.",
        "noLoss": "Aucune colonne n’est supprimée et aucune donnée n’est perdue.",
        "reuseNote": "L’app lit et écrit les lignes déjà présentes.",
        "renameTitle": "Renommer la table existante pour libérer le nom",
        "renameNote": "Une nouvelle table {table} est créée pour l’app.",
        "renameField": "Nouveau nom de la table existante",
        "renameFieldNote": "Adminium répare ses propres pages et règles qui pointaient vers l’ancien nom.",
        "prefixTitle": "Utiliser un autre préfixe pour cette app",
        "prefixNote": "S’applique à toutes les tables de l’app en une fois.",
        "prefixField": "Préfixe",
        "prefixFieldNote": "{count, plural, one {La table sera vérifiée à nouveau.} other {Les # tables seront vérifiées à nouveau.}}",
        "takenIntro": "{table} existe déjà et a été créée à la main. Choisissez quoi en faire.",
        "takenIntroShort": "Que faire de {table}",
        "pickFirst": "Choisissez quoi faire de {table} avant d’installer.",
        "checkFirst": "Vérifiez à nouveau les tables avant d’installer.",
        "nothingYet": "Rien ne change tant que vous n’avez pas cliqué sur Installer.",
        "again": "Vérifier à nouveau",
        "adoptedNote": "Une installation précédente de {app} a utilisé cette table telle qu’elle l’a trouvée.",
        "share": {
          "useMenu": "Utiliser la carte de {app}",
          "useTables": "Utiliser les tables de {app}",
          "useMenuNote": "Les deux apps lisent et écrivent les mêmes plats.",
          "useTablesNote": "Les deux apps lisent et écrivent les mêmes lignes.",
          "addsColumns": "{count, plural, one {Ajoute # colonne aux tables de {app} :} other {Ajoute # colonnes aux tables de {app} :}}",
          "nothingChanges": "Rien de ce que lit {app} ne change.",
          "separateMenu": "Garder une carte séparée",
          "separateTables": "Garder des tables séparées",
          "separateNote": "{app} crée {count, plural, one {sa propre table} other {ses # propres tables}}.",
          "introMenu": "{app} tient déjà une carte ici. {self} peut l’utiliser, ou garder sa propre carte.",
          "introTables": "{app} tient déjà ces tables ici. {self} peut les utiliser, ou garder les siennes.",
          "labelMenu": "La carte qu’utilise {app}",
          "labelTables": "Les tables qu’utilise {app}",
          "recommended": "Recommandé"
        },
        "summaryUsed": "{count, plural, one {# utilisée telle quelle} other {# utilisées telles quelles}}",
        "badgeUsed": "Utilisée telle quelle"
      },
      "running": {
        "title": "Installation de {app}",
        "hint": "Écriture dans {connection}.",
        "tables": "Tables",
        "pages": "Pages"
      },
      "stopped": {
        "failed": "échec",
        "notStarted": "non commencé",
        "atTables": "La création des tables a échoué, rien n’a donc été exécuté ensuite.",
        "atIntrospect": "Les tables ont été créées. Leur relecture a échoué, rien n’a donc été exécuté ensuite.",
        "atPages": "Les tables ont été créées. La création des pages a échoué, rien n’a donc été exécuté ensuite.",
        "atFinish": "Les tables et les pages ont été créées. La fin de l’installation a échoué.",
        "title": "L’installation s’est arrêtée en cours de route",
        "created": "{count} créées",
        "made": "créées",
        "said": "Ce que la base de données a répondu",
        "saidAbout": "Ce que la base de données a répondu à propos de {table}",
        "resume": "Rien n’a été supprimé. Réessayer reprend là où cela s’est arrêté.",
        "retry": "Réessayer",
        "back": "Retour au plan de schéma"
      },
      "madeHere": "Créée sur cette installation. Elle ne vient pas d’adminium.dev et personne d’autre ne l’a vérifiée. Ne l’installez que si vous faites confiance à sa provenance.",
      "quick": {
        "title": "Installer {app}",
        "into": "Elle est installée dans votre base de données « {database} ». Rien n’est ajouté tant que vous n’appuyez pas sur Installer.",
        "manyDatabases": "Ce serveur a plusieurs bases de données, et l’application va dans l’une d’elles. Plus de choix ouvre les étapes, où vous choisissez.",
        "noDatabase": "Ce serveur n’a pas encore de base de données connectée. Plus de choix ouvre les étapes, où l’on en choisit une.",
        "reading": "Lecture de ce qu’elle ajouterait…",
        "more": "Plus de choix",
        "tables": "{count, plural, one {Elle ajoute # nouvelle table à {database}. L’afficher} other {Elle ajoute # nouvelles tables à {database}. Les afficher}}",
        "getting": "Obtention de {addOn}, dont {app} a besoin…",
        "brings": "Installer télécharge d’abord {addOn}, dont {app} a besoin, depuis adminium.dev.",
        "readFirst": "{addOn} est maintenant sur ce serveur. Lisez ci-dessus ce qu’elle ajoute, puis appuyez sur Installer."
      },
      "privacyGrants": {
        "title": "Un rôle peut effacer des personnes",
        "body": "{roles} peut trouver, télécharger et effacer tout ce que ce serveur conserve sur une personne, sur la page de confidentialité."
      },
      "footerStepVersion": "Étape {n} sur {total} · {app} {version}",
      "refundGrants": {
        "title": "Qui peut rembourser les paiements en ligne",
        "body": "Ces rôles peuvent rendre l’argent payé en ligne par les clients pour les fiches de cette application. Décochez un rôle qui ne doit pas le faire."
      }
    },
    "installed": {
      "title": "Applications installées",
      "install": "Installer une application",
      "emptyTitle": "Aucune application installée",
      "emptyBody": "Téléversez un paquet de surface compilé pour en installer une. Les applications installées ici sont servies immédiatement — sans redémarrage, contrairement à un dossier.",
      "emptyHere": "Aucune application n’est installée sur les bases de données de cet espace de travail",
      "uninstall": "Désinstaller",
      "stagedTitle": "Téléversés mais non installés",
      "stagedHint": "Écartez celui que vous avez renoncé à installer, ou téléversez à nouveau la même clé pour le remplacer.",
      "discard": "Écarter",
      "installedAt": "installé {when}",
      "updatesAvailable": "{count, plural, one {# mise à jour disponible} other {# mises à jour disponibles}}",
      "updateTo": "Mettre à jour vers v{version}",
      "needsNewer": "v{version} nécessite Adminium {minimum} ou plus récent",
      "cannotUpdate": "v{version} ne peut pas mettre à jour cette version sur place. Désinstallez-la d’abord, puis installez v{version}.",
      "missing": "Introuvable",
      "missingBody": "Ses fichiers ne sont pas sur ce serveur, elle n'est donc pas servie. Réinstallez la même version, ou désinstallez-la.",
      "update": "Mettre à jour",
      "discardFailed": "Le téléversement n’a pas été abandonné",
      "renamed": "Tables renommées en {prefix}…",
      "oldNames": "Cette installation utilise les anciens noms de tables.",
      "oldNamesWhy": "Elles ont été créées avant les préfixes.",
      "renameTo": "Renommer en {prefix}…",
      "madeHere": "Créée sur cette installation",
      "fromFolder": "Depuis le dossier {folder}",
      "folderGone": "Dossier absent",
      "folderGoneBody": "apps/{key}/ n’est plus dans ce projet. L’application reste installée, avec ses tables et ses pages, jusqu’à ce que vous la désinstalliez.",
      "notApplied": "Non appliqué",
      "notAppliedBody": "La dernière modification dans apps/{key}/ n’a pas été appliquée, et l’application fonctionne comme avant. {message}",
      "removalsTitle": "apps/{key}/ ne déclare plus ces éléments, et ils contiennent des données. Rien n’a été supprimé.",
      "removalTable": "La table {table}, avec {rows, plural, one {# ligne} other {# lignes}}",
      "removalColumn": "La colonne {column} : {rows, plural, one {# ligne contient} other {# lignes contiennent}} une valeur",
      "removalNarrow": "{column} contient moins qu’avant : {rows, plural, one {# ligne ne convient} other {# lignes ne conviennent}} plus et restent telles quelles",
      "removalKeep": "Conserver les données",
      "removalRemove": "Les supprimer",
      "removalConfirm": "Oui, les supprimer avec leurs données",
      "removalCancel": "Annuler"
    },
    "instances": {
      "add": "Ajouter une instance",
      "appLabel": "Application",
      "body": "Servir la même application sur plusieurs bases. Chaque instance est accessible à /apps/<app>/<segment>/<side>/ et ne lit que la connexion que vous lui donnez.",
      "empty": "Aucune instance supplémentaire.",
      "failed": "Les instances n'ont pas été enregistrées",
      "readsLabel": "Lit",
      "remove": "Retirer",
      "save": "Enregistrer les instances",
      "slugLabel": "Segment d'URL",
      "title": "Instances"
    },
    "job": {
      "refreshTitle": "Consultation du catalogue d’applications en ligne",
      "downloadTitle": "Téléchargement de {app}",
      "body": "Récupération et vérification. Rien n’est installé ni modifié sans votre accord.",
      "failed": "La tâche ne s’est pas terminée. Rien n’a été installé ni modifié."
    },
    "names": {
      "label": "Nom pour {app}",
      "save": "Enregistrer le nom",
      "subtitle": "Le nom de chaque application — dans ses propres écrans et dans la barre latérale de ce tableau de bord. Laissez vide pour utiliser le nom avec lequel l’application a été créée.",
      "title": "Noms des applications"
    },
    "subtitle": "Les surfaces d’app que cette instance sert — où chacune apparaît, et les domaines qui pointent vers elles.",
    "surfaces": {
      "boundKey": "Sert la clé",
      "connectionLabel": "Lit",
      "connectionUnset": "Celle qui est active",
      "customer": "Client",
      "mintLink": "En créer une sous API publique",
      "noKey": "Aucune clé liée — cette surface ne peut pas lire de données tant qu’une clé n’est pas créée pour elle.",
      "noNav": "Placement interne indisponible — recompilez cette surface avec le toolkit actuel pour qu’elle émette surface.json.",
      "placementExternal": "Externe (URL propre uniquement)",
      "placementInternal": "Dans la barre latérale (fondue)",
      "placementLabel": "Placement",
      "staff": "Équipe",
      "subtitle": "Une surface équipe peut se fondre dans la barre latérale de ce tableau de bord ou rester autonome ; une surface client est publique et lit via sa clé liée.",
      "title": "Surfaces"
    },
    "title": "Apps hébergées",
    "update": {
      "title": "Mettre à jour {app} vers v{version}",
      "subtitle": "Cette version a besoin de tables que la version installée n’avait pas.",
      "body": "Elles sont créées dans la base de données que cette application utilise déjà. Les tables existantes ne sont pas modifiées.",
      "cancel": "Annuler",
      "confirm": "Mettre à jour",
      "close": "Fermer",
      "done": "{app} mise à jour vers v{version}",
      "missingColumns": "Manquant : {tables}.",
      "accessSubtitle": "Vérifiez ce que cette version permet aux clients de l’application.",
      "checkSubtitle": "Vérifiez les tables utilisées par cette version.",
      "pickFirst": "Choisissez quoi faire de {table} avant de mettre à jour.",
      "checkFirst": "Vérifiez à nouveau les tables avant de mettre à jour.",
      "nothingYet": "Rien ne change tant que vous n’avez pas cliqué sur Mettre à jour.",
      "rolesSubtitle": "Vérifiez ce que les rôles de cette version peuvent faire des tables des modules.",
      "grantsSubtitle": "Vérifiez ce que les rôles de cette version reçoivent de nouveau.",
      "grantsAdded": {
        "title": "Cette version donne plus à ses rôles",
        "addOnSettings": "{roles} peut modifier les réglages de {addOn}, partagés par toutes les apps qu’il sert.",
        "refund": "{roles} peuvent rendre l’argent payé en ligne par les clients pour les fiches de cette application."
      },
      "stopped": {
        "pages": "La mise à jour vers {to} s’est arrêtée pendant l’écriture des pages. Rien n’a été perdu ; les pages de {from} sont toujours là.",
        "other": "La mise à jour vers {to} s’est arrêtée en cours de route. Rien n’a été perdu, et la terminer reprend là où elle s’est arrêtée.",
        "seeds": "La mise à jour vers {to} s’est arrêtée pendant l’ajout de ses lignes de départ. Rien n’a été perdu, et la terminer ajoute le reste.",
        "instance": "La mise à jour vers {to} s’est arrêtée pendant l’application de l’apparence et des langues. Rien n’a été perdu, et la terminer les applique."
      },
      "titleOn": "Mettre à jour {app} sur {database} vers v{version}",
      "copyOf": "Copie {n} sur {total} · {from} → {to}",
      "reviewSubtitle": "Vérifiez ce qu’apporte cette version.",
      "onlyThis": "Seule {app} sur {database} change dans cette fenêtre. Ses paramètres, rôles et modèles d’e-mail y sont conservés.",
      "finish": "Terminer la mise à jour",
      "instanceRestore": {
        "title": "L’apparence du serveur revient en arrière",
        "body": "{count, plural, one {Cette version n’apporte plus l’apparence ni les langues du serveur. # valeur qu’elle a définie revient à ce qu’elle était : l’apparence, les textes et les e-mails système.} other {Cette version n’apporte plus l’apparence ni les langues du serveur. # valeurs qu’elle a définies reviennent à ce qu’elles étaient : l’apparence, les textes et les e-mails système.}}",
        "manager": "Seule une personne autorisée à modifier les réglages du serveur peut lancer cette mise à jour.",
        "locked": "Seule une personne autorisée à modifier les réglages du serveur peut lancer cette mise à jour : demandez-le à quelqu’un qui a cette permission."
      },
      "everyCopy": {
        "title": "Mettez d’abord à jour le module sur chaque base de données",
        "body": "{addOns, plural, one {{names} tourne} other {{names} tournent}} aussi sur une autre base de données, et chaque copie tourne avec la même version. Mettez à jour chaque copie sur la page Modules, puis cette application.",
        "link": "Ouvrir les modules"
      },
      "addOnsSubtitle": "Vérifiez les modules dont cette version a besoin.",
      "widerSubtitle": "Vérifiez ce que cette version montre aux visiteurs."
    },
    "veto": {
      "title": "Ce déploiement ne peut pas consulter le catalogue en ligne",
      "body": "Le réglage est enregistré, mais les fonctions réseau sont coupées sur ce serveur et cela prime. Les applications installées continuent de fonctionner, et vous pouvez toujours en téléverser une."
    },
    "columns": {
      "title": "Mettre à jour {app} vers v{version}",
      "subtitle": "Cette version a besoin de colonnes que des tables de votre base de données n’ont pas encore.",
      "body": "Adminium peut les ajouter pour vous. Vous verrez l’instruction exacte avant toute exécution, rien n’est supprimé, et l’app n’est mise à jour qu’une fois les colonnes créées.",
      "alsoCreates": "La mise à jour crée aussi ces tables :",
      "noDdl": "Adminium ne peut pas ajouter ces colonnes ici",
      "failed": "Les colonnes n’ont pas pu être ajoutées",
      "valuesFailed": "Les colonnes ont été ajoutées, mais leurs valeurs autorisées n’ont pas pu être enregistrées",
      "confirm": "Ajouter les colonnes et mettre à jour"
    },
    "rename": {
      "title": "Renommer les tables en {prefix}…",
      "subtitle": "{count, plural, one {# table dans {connection}} other {# tables dans {connection}}}",
      "close": "Fermer",
      "body": "Cette installation date d’avant les préfixes. Le renommage donne à chaque table le préfixe de l’app, pour que {app} reconnaisse ses propres tables.",
      "planFailed": "Le renommage n’a pas pu être planifié",
      "refused": "Ces tables ne peuvent pas être renommées ici",
      "failed": "Les tables n’ont pas été renommées",
      "repair": "Adminium met aussi à jour ses propres pages et règles qui pointent vers les anciens noms.",
      "cancel": "Annuler",
      "confirm": "Renommer les tables"
    },
    "review": {
      "source": {
        "title": "D’où elle vient",
        "badge": "Votre propre application",
        "madeOn": "Créée le {date} · Adminium {version}",
        "madeAt": "Créée sur {label} le {date} · Adminium {version}",
        "publisher": "Publiée par {publisher}",
        "warning": "Elle a été enregistrée sur un autre serveur Adminium, pas sur adminium.dev. Ne l’installez que si vous savez qui l’a enregistrée."
      },
      "fingerprint": {
        "label": "Comparer avec l’empreinte affichée lors de l’enregistrement",
        "labelRelease": "Comparer avec l’empreinte publiée avec la version",
        "check": "Vérifier",
        "ok": "Correspond. C’est le fichier qui a été enregistré.",
        "okRelease": "Correspond. C’est le fichier qui a été publié.",
        "bad": "Ne correspond pas. Ce n’est pas le fichier qui a été enregistré.",
        "badRelease": "Ne correspond pas. Ce n’est pas le fichier qui a été publié.",
        "none": "Non vérifiée",
        "hold": "L’empreinte ne correspond pas. Videz le champ, ou collez celle affichée lors de l’enregistrement."
      },
      "existing": {
        "title": "{count, plural, one {# table existe déjà ici sous ce nom.} other {# tables existent déjà ici sous ces noms.}}",
        "use": "Utiliser les tables existantes",
        "useNote": "Les utilise telles quelles, avec leurs lignes. Ne les renomme jamais.",
        "used": "{count, plural, one {# utilisée telle quelle · 0 modification} other {# utilisées telles quelles · 0 modification}}",
        "cannot": "{table} ne peut pas être utilisée telle quelle.",
        "cannotHelp": "Renommez la table ici, ou enregistrez à nouveau l’application sans elle.",
        "whyRename": "Utiliser les tables existantes ne renomme jamais une table pour faire de la place.",
        "whyRequired": "Elle exige des colonnes que l’application ne remplit jamais : chaque ligne que l’application y enregistrerait serait refusée.",
        "whyRequiredColumns": "Elle exige {columns}, que l’application ne remplit jamais : chaque ligne que l’application y enregistrerait serait refusée.",
        "whyNotOffered": "Elle n’est pas proposée telle quelle.",
        "whyChanges": "L’utiliser modifierait ces colonnes : {columns}. Utiliser les tables existantes n’en modifie aucune."
      },
      "change": "Modifier",
      "pages": {
        "title": "{count, plural, one {# page porte un nom déjà utilisé ici} other {# pages portent des noms déjà utilisés ici}}",
        "untouched": "— la page d’ici est telle qu’Adminium l’a créée.",
        "changed": "— modifiée ici.",
        "replace": "La remplacer",
        "rename": "Renommer la page d’ici",
        "skip": "L’ignorer",
        "replaced": "Remplacée par la page de l’application.",
        "skipped": "Ignorée. La page d’ici reste.",
        "renamed": "La page d’ici passe à {address}.",
        "renameField": "Nouvelle adresse de la page d’ici",
        "hold": "Choisissez quoi faire de {pages}."
      },
      "outside": {
        "title": "Ces règles enverraient des données à l’extérieur",
        "bodyUpdate": "Une nouvelle arrive désactivée et vide. Celle qui est déjà ici garde son adresse.",
        "body": "Elles arrivent désactivées et vides. Une personne qui gère les automatisations peut les activer.",
        "webhook": "envoie vers une adresse web · adresse laissée vide",
        "address": "envoie un e-mail à une adresse fixe · adresse laissée vide",
        "outbound": "envoie à l’extérieur par ce qu’elle écrit ou ses liens · à vérifier d’abord",
        "off": "Désactivée"
      },
      "instance": {
        "title": "L’apparence et les langues",
        "tick": "Appliquer aussi l’apparence et les langues",
        "locked": "Demandez à une personne qui gère les paramètres d’appliquer cette partie.",
        "what": "Ce qu’elle contient",
        "languagesOn": "Langues activées : {languages}",
        "languagesOff": "Langues désactivées : {languages}",
        "wording": "{count, plural, one {# texte modifié} other {# textes modifiés}}",
        "emails": "E-mails système modifiés : {count}",
        "left": "Non repris ici :",
        "caption": "Les mots de passe, les clés et les réglages du serveur d’e-mail ne sont jamais dans le fichier. Vous pouvez annuler cette partie depuis la page de l’application.",
        "hideChanges": "Masquer les modifications",
        "showChanges": "Voir les modifications",
        "noLinks": "Il ne contient aucun lien : il est appliqué avec cette partie.",
        "links": "Les liens de cet e-mail mènent à :",
        "carries": "Un lien vers {host} transmet {names}, renseigné à l’envoi de l’e-mail.",
        "subject": "Objet : {from} → {to}",
        "blocks": "Blocs : {added} ajoutés · {removed} retirés · {changed} modifiés",
        "preheader": "Texte d’aperçu modifié",
        "footer": "Pied de page modifié"
      },
      "screens": {
        "title": "Écrans",
        "lead": "Cette application a ses propres écrans.",
        "body": "Ils s’exécutent avec les droits de la personne qui les ouvre. Ne l’installez que si vous faites confiance à qui l’a enregistrée."
      },
      "after": {
        "webhook": "L’adresse web de la règle {item}",
        "address": "À qui la règle {item} envoie un e-mail",
        "document": "Le document que crée la règle {item}",
        "delivery": "Où le document {item} est envoyé",
        "paymentKey": "Les clés du service de paiement {item}",
        "bankAccount": "Le compte bancaire de {item}",
        "recipients": "{count, plural, one {Qui reçoit le rapport planifié {item}} other {Qui reçoit les # rapports planifiés}}",
        "sender": "{count, plural, one {L’adresse d’expéditeur de l’e-mail {item}} other {L’adresse d’expéditeur de # modèles d’e-mail}}",
        "systemGrant": "Les droits de console du rôle {item}",
        "outbound": "Ce que la règle {item} envoie à l’extérieur",
        "title": "Après l’installation",
        "note": "Ils restent sur la page de l’application jusqu’à ce qu’ils soient faits.",
        "paymentsSwitch": "Paiements : désactivés. Activez-les dans Paiements quand vous voulez que les clients paient dans cette app."
      },
      "title": "Vérifier avant d’installer",
      "intro": "{app} s’installe dans {database}. Rien ne change tant que vous n’avez pas cliqué sur Installer.",
      "docsLink": "Ce que la vérification contrôle"
    },
    "refusal": {
      "back": "Retour",
      "older": {
        "copy": "{database} a déjà {version}",
        "title": "Un fichier plus ancien",
        "body": "{copies}. Le fichier est la version plus ancienne {version}."
      },
      "lineage": {
        "title": "Une autre application avec cette clé",
        "body": "Ce serveur a déjà une autre {key}, sur {database}. Enregistrez celle-ci sous une autre clé."
      },
      "newer": {
        "title": "Nécessite un Adminium plus récent",
        "body": "Ce fichier nécessite Adminium {needed} ou plus récent. Ce serveur utilise {running}."
      },
      "savedHere": {
        "title": "Enregistrée depuis cette base de données",
        "body": "Ce fichier a été enregistré depuis {database} sur ce serveur. L’y installer exécuterait chaque automatisation deux fois. Choisissez une autre base de données, ou essayez-le sur un serveur de test."
      },
      "everywhere": {
        "title": "Installée sur chaque base de données",
        "body": "{app} {version} est déjà installée sur chaque base de données d’ici."
      },
      "docsLink": "Pourquoi un fichier est refusé"
    },
    "route": {
      "update": {
        "button": "Mettre à jour chaque copie ({databases})",
        "rest": "Mettre à jour les autres ({databases})",
        "also": "L’installer aussi sur une autre base de données",
        "title": "Mettre à jour {app} vers {version}",
        "body": "Ce fichier est plus récent que chaque copie de ce serveur. Chaque copie utilise la même version, donc chacune est mise à jour, avec sa propre vérification.",
        "updated": "Mise à jour",
        "waiting": "Pas encore mise à jour",
        "done": "{app} est en {version} sur chaque base de données."
      },
      "another": {
        "button": "Installer sur une autre base de données",
        "title": "Installer {app} sur une autre base de données",
        "body": "{app} {version} est installée sur {databases}. Chaque base de données peut avoir sa propre copie."
      }
    }
  },
  "hub": {
    "action": {
      "delete": "Supprimer",
      "pause": "Mettre en pause",
      "pausedHint": "Cette connexion est en pause — reprenez-la pour atteindre la base de données.",
      "regional": "Paramètres régionaux",
      "reintrospect": "Réintrospecter",
      "reintrospectFile": "Les sources de type fichier de schéma n’ont pas de base de données active — téléversez à nouveau le fichier.",
      "remap": "Remapper le schéma",
      "rename": "Renommer",
      "resume": "Reprendre",
      "test": "Tester",
      "saveAsApp": "Enregistrer comme application",
      "changeOwnDatabase": "Modifier dans votre compte"
    },
    "card": {
      "lastIntrospected": "Dernière introspection",
      "latency": "Latence",
      "latencyMs": "{latency, number} ms",
      "never": "Jamais",
      "pages": "Pages",
      "paused": "Adminium ne se connecte pas à cette base de données. Ses pages se chargeront de nouveau dès que vous la reprendrez.",
      "pausedSince": "En pause {when} — Adminium ne se connecte pas à cette base de données. Ses pages se chargeront de nouveau dès que vous la reprendrez.",
      "readOnly": "Lecture seule",
      "tables": "Tables",
      "timezone": "Fuseau horaire",
      "timezoneGuessed": "depuis ce serveur",
      "timezoneNone": "non défini — les dates s’affichent en {zone}, le fuseau de ce serveur"
    },
    "connectNew": "Nouvelle connexion",
    "delete": {
      "body": "Cette action supprime « {name} » et les pages générées. Votre base de données n’est jamais touchée.",
      "cancel": "Annuler",
      "close": "Fermer",
      "confirm": "Supprimer la connexion",
      "failed": "Impossible de supprimer la connexion. Réessayez.",
      "prompt": "Saisissez {name} pour confirmer",
      "success": "Connexion « {name} » supprimée",
      "title": "Supprimer la connexion",
      "forbidden": "Votre rôle ne permet pas de gérer les connexions : celle-ci n’a donc pas été supprimée.",
      "liveKeys": {
        "body": "Les pages construites sur ces clés cesseraient de fonctionner. Révoquez-les d’abord sur la page API publique, puis supprimez la connexion.",
        "title": "Des clés publiables utilisent encore cette connexion"
      }
    },
    "empty": {
      "body": "Connectez une base de données : Adminium génère votre panneau d’administration à partir de son schéma.",
      "cta": "Connecter une base de données",
      "title": "Aucune source de données"
    },
    "hostedApps": "Apps hébergées",
    "introspect": {
      "failed": "Échec de l’introspection. Réessayez.",
      "masksProposed": "{count, plural, one {# colonne proposée} other {# colonnes proposées}} au masquage — à vérifier dans l’éditeur de remappage.",
      "noChanges": "Schéma inchangé — aucun nouvel instantané.",
      "updated": "Schéma réintrospecté"
    },
    "pause": {
      "body": "Adminium n’ouvre plus aucune connexion vers « {name} ». Ses {pages, plural, one {# page} other {# pages}}, ses rapports planifiés et ses applications hébergées cessent de charger des données jusqu’à ce que vous la repreniez.",
      "confirm": "Mettre la connexion en pause",
      "keeps": "Rien n’est supprimé — la connexion, son schéma et ses {pages, plural, one {# page} other {# pages}} sont conservés, et un clic les ramène.",
      "pauseFailed": "Impossible de mettre la connexion en pause. Réessayez.",
      "pausedToast": "Connexion « {name} » mise en pause",
      "resumeFailed": "Impossible de reprendre la connexion. Réessayez.",
      "resumedToast": "Connexion « {name} » reprise",
      "title": "Mettre cette connexion en pause ?"
    },
    "regional": {
      "currency": "Devise",
      "currencyHelper": "Sert à formater les montants. Facultatif : ne pas la définir n'affecte que le formatage.",
      "currencyPlaceholder": "Code ISO-4217",
      "failed": "Impossible d'enregistrer les paramètres régionaux",
      "guessedBody": "Adminium l'a repris de la machine sur laquelle il tourne ; personne ne l'a choisi ici. Enregistrez pour le confirmer, ou choisissez le fuseau dans lequel cette entreprise travaille réellement.",
      "guessedTitle": "Ce fuseau vient du serveur",
      "intro": "Ils décrivent l'entreprise à laquelle appartient cette base de données, et non la personne qui la consulte. Les applications servies par Adminium les lisent ici.",
      "noMatch": "Aucun fuseau correspondant",
      "noMatchCurrency": "Aucune devise correspondante",
      "notSet": "Non défini",
      "save": "Enregistrer",
      "saved": "Paramètres régionaux mis à jour",
      "timezone": "Fuseau horaire",
      "timezoneHelper": "Les dates et heures s'affichent dans ce fuseau. Sans fuseau, les applications hébergées par Adminium basculent en UTC et l'indiquent à l'écran.",
      "timezonePlaceholder": "Région/Ville",
      "title": "Paramètres régionaux"
    },
    "rename": {
      "failed": "La connexion n'a pas pu être renommée",
      "helper": "Le nom de cette base partout dans Adminium — la carte, le groupe de la barre latérale au-dessus de ses pages, et chaque sélecteur qui la propose. La base elle-même n'est pas renommée.",
      "label": "Nom",
      "save": "Renommer",
      "saved": "Connexion renommée",
      "title": "Renommer la connexion"
    },
    "stats": {
      "connections": "Connexions",
      "healthy": "En bonne santé",
      "pages": "Pages générées",
      "tables": "Tables incluses"
    },
    "status": {
      "connected": "Connectée",
      "error": "Erreur",
      "paused": "En pause",
      "testing": "Test en cours…",
      "unconfigured": "Brouillon"
    },
    "subtitle": "{healthy, number} sur {total, plural, one {# connexion} other {# connexions}} en bonne santé",
    "subtitlePaused": "{healthy, number} sur {total, plural, one {# connexion} other {# connexions}} en bonne santé · {paused, number} en pause",
    "test": {
      "failed": "Échec du test de connexion",
      "ok": "Connexion en bonne santé · {latency, number} ms"
    },
    "title": "Connexions de données",
    "workspaces": {
      "title": "Espaces de travail",
      "subtitle": "Les bases de données d’une même entreprise partagent un menu. Une base peut figurer dans plusieurs.",
      "new": {
        "title": "Nouvel espace de travail",
        "name": "Nom",
        "nameHint": "Sa vignette affiche les premières lettres de son nom.",
        "databases": "Bases de données à y mettre",
        "tables": "{engine} · {count, plural, one {# table} other {# tables}}",
        "first": "Désormais, le menu de chacun est regroupé par espace de travail. Les bases sans espace apparaissent sous Autres bases de données.",
        "create": "Créer l’espace de travail"
      },
      "error": {
        "nameRequired": "Donnez un nom à l’espace de travail.",
        "nameLong": "Le nom ne doit pas dépasser 80 caractères.",
        "nameTaken": "Un espace de travail porte déjà ce nom.",
        "noDatabase": "Cochez au moins une base de données.",
        "saveFailed": "Impossible d’enregistrer l’espace de travail. Réessayez.",
        "deleteFailed": "Impossible de supprimer l’espace de travail. Réessayez."
      },
      "created": "Espace de travail « {name} » créé",
      "deleted": "Espace de travail « {name} » supprimé",
      "rename": {
        "title": "Renommer l’espace de travail",
        "save": "Renommer"
      },
      "delete": {
        "title": "Supprimer {name} ?",
        "body": "Ses bases de données restent. Elles quittent seulement cet espace de travail.",
        "last": "C’est le dernier espace de travail : le menu de chacun redevient une seule liste.",
        "confirm": "Supprimer"
      },
      "connection": {
        "title": "Espaces de travail de {name}",
        "newInline": "Nouvel espace de travail…",
        "note": "Ses pages et applications apparaissent dans chaque espace coché. Les accès de chacun ne changent pas.",
        "saved": "Espaces de travail enregistrés",
        "action": "Espaces de travail…"
      },
      "reorderFailed": "Impossible d’enregistrer l’ordre. Réessayez.",
      "moved": "{name} déplacé en position {position} sur {total}.",
      "move": "Déplacer {name}. Faites glisser ou utilisez les flèches.",
      "otherLock": "Toujours en dernier. Ne peut être ni renommé ni supprimé.",
      "sender": "Expéditeur",
      "empty": {
        "title": "Aucun espace de travail pour l’instant",
        "body": "Tant qu’il n’y en a pas, le menu de chacun réunit les pages de toutes les bases."
      },
      "youAreIn": "L’espace de travail où vous êtes",
      "tickNone": "Ne cochez rien pour la mettre dans Autres bases de données.",
      "docsLink": "Fonctionnement des espaces de travail"
    }
  },
  "intent": {
    "analytics": {
      "description": "Tableaux de bord, graphiques et grilles en lecture seule. Pas de formulaires, pas d’écritures — chaque rôle plafonné à Lecteur.",
      "title": "Analytique en lecture seule"
    },
    "crud": {
      "description": "Une page d’édition par table plus recherche et import/export — un accueil minimal, sans tableaux de bord.",
      "title": "Tables CRUD"
    },
    "fullAdmin": {
      "description": "Tableaux de bord, pages CRUD, recherche, imports et exports — tout ce que votre schéma permet.",
      "title": "Panneau d’administration complet"
    },
    "subtitle": "L’intention détermine quelles pages sont générées. Vous pourrez la changer plus tard — la changer propose une régénération, jamais une réécriture silencieuse.",
    "support": {
      "description": "Files d’attente, pages de tickets et de fiches clients d’abord. Suppressions désactivées par défaut. (Les modèles de files arrivent en M7 — l’ensemble de pages v1 correspond à l’admin complet.)",
      "title": "Console de support"
    },
    "title": "De quoi avez-vous besoin ?",
    "trust": "Nous ne lisons que votre schéma — jamais vos données de lignes pendant la configuration.",
    "blank": {
      "description": "Ne rien générer. Connectez une base et construisez les pages que vous voulez, une par une.",
      "title": "Page blanche"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "Les suggestions acceptées ci-dessous sont en lecture seule.",
        "title": "Cette exécution a été appliquée"
      },
      "apply": {
        "confirm": "Appliquer les modifications",
        "empty": "Rien à appliquer.",
        "subtitle": "Ces modifications sont écrites en une seule transaction et peuvent être annulées.",
        "title": "Appliquer {n} suggestions"
      },
      "applyFailed": "Rien n’a été appliqué",
      "applyUnknown": "Le serveur n’a pas dit pourquoi.",
      "bulk": {
        "acceptAll": "Tout accepter ≥ {pct}%",
        "clear": "Effacer la sélection",
        "thresholdAria": "Seuil de confiance pour « Tout accepter »",
        "thresholdLabel": "Seuil de confiance"
      },
      "cat": {
        "copy": "microcopie",
        "dashboard": "tableau de bord",
        "enum": "énumération",
        "group": "groupe de navigation",
        "key": "colonnes clés",
        "label": "libellé",
        "pii": "DCP",
        "relation": "relation",
        "template": "modèle de page",
        "widget": "widget"
      },
      "empty": {
        "body": "Cette exécution n’a produit aucune suggestion à examiner.",
        "title": "Aucune suggestion"
      },
      "error": {
        "title": "Impossible de charger cette exécution"
      },
      "footer": {
        "apply": "Appliquer {n} suggestions acceptées",
        "count": "{n} suggestions sélectionnées",
        "failed": "Échec de l’application"
      },
      "group": {
        "dashboards": "Tableaux de bord et widgets",
        "enums": "Sémantique des énumérations",
        "icons": "Icônes",
        "keys": "Colonnes clés",
        "labels": "Libellés et traductions",
        "microcopy": "Microcopie",
        "navigation": "Navigation et domaines",
        "pii": "DCP et masquage",
        "relations": "Relations",
        "templates": "Modèles de page"
      },
      "header": {
        "agree": "{n} d’accord",
        "byo": "BYO",
        "conflict": "{n} en conflit",
        "countsAria": "Nombre de suggestions",
        "model": "Modèle",
        "new": "{n} nouvelles",
        "pathByo": "Copier-coller",
        "pathDirect": "API directe",
        "rejects": "{n} rejets",
        "snapshot": "Instantané",
        "title": "Examiner les suggestions de l’IA"
      },
      "notReady": {
        "body": "Une exécution doit être validée avant que ses suggestions puissent être examinées. Générez ou collez d’abord une réponse.",
        "title": "Cette exécution n’a pas encore de suggestions à examiner"
      },
      "row": {
        "acceptAria": "Accepter la suggestion {noun} pour {target}",
        "confidenceAria": "Confiance {pct}%",
        "hideTranslations": "Masquer les traductions",
        "keptEdited": "conservé — modifié par vous",
        "noAi": "Aucune suggestion de l’IA",
        "rejectsCallout": "L’IA rejette une décision heuristique — confirmez avant d’accepter.",
        "showTranslations": "Afficher les traductions"
      },
      "section": {
        "acceptedCount": "{n} acceptées",
        "selectAllAria": "Tout sélectionner dans {group}"
      },
      "status": {
        "agree": "Concorde",
        "conflict": "Conflit",
        "heuristicOnly": "Heuristique seule",
        "locked": "Verrouillé",
        "new": "Nouveau",
        "rejects": "Rejette l’heuristique"
      },
      "toast": {
        "applied": "{n} suggestions appliquées",
        "appliedPartial": "{n} suggestions appliquées (certaines ignorées)",
        "applyFailed": "Impossible d’appliquer les suggestions",
        "undoFailed": "Impossible d’annuler cette modification"
      },
      "value": {
        "absent": "Aucun",
        "dash": "—",
        "description": "Description",
        "display": "Affichage",
        "enumCategory": "Catégorie",
        "enumWorkflow": "Flux",
        "guidance": "Conseil de l’état vide",
        "headline": "Titre de l’état vide",
        "key": "Clé",
        "label": "Libellé",
        "none": "Aucune valeur",
        "notPii": "Pas de DCP",
        "rank": "rang {n}",
        "span": "largeur {n}",
        "subtitle": "Sous-titre de page",
        "tableCount": "{n} tables",
        "widgetCount": "{n} widgets"
      }
    }
  },
  "meta": {
    "checking": "Vérification de l’emplacement des tables d’Adminium…",
    "keep": {
      "description": "Là où Adminium garde ses propres tables aujourd’hui. Rien n’est déplacé, et rien n’est écrit dans votre base.",
      "title": "Les garder dans le fichier sur cette machine"
    },
    "move": {
      "copying": "Déplacement des tables d’Adminium…",
      "copyingBody": "Copie de chaque table adminium_ vers la nouvelle base. Vos données sources ne sont pas touchées, et rien n’est basculé tant que la copie n’est pas vérifiée.",
      "failed": "Impossible de déplacer les tables d’Adminium — réessayez.",
      "restarting": "Redémarrage…",
      "restartingBody": "La copie est terminée. Adminium redémarre sur la nouvelle base — cette page continuera d’elle-même dans quelques secondes.",
      "timeout": "Adminium a déplacé ses tables mais n’est pas encore revenu. Vos données sont en sécurité dans la nouvelle base — rechargez cette page dans un instant.",
      "title": "Déplacement des tables d’Adminium"
    },
    "sameDb": {
      "description": "Les tables adminium_* sont créées à côté de vos tables sources. La configuration la plus simple — nécessite un rôle avec droits d’écriture et CREATE TABLE.",
      "disabledFile": "Un fichier de schéma n’a pas de base active — choisissez une base séparée pour les tables d’Adminium.",
      "disabledNoDdl": "Ce rôle ne peut pas exécuter de DDL — les migrations d’Adminium exigent CREATE TABLE. Choisissez une base séparée pour les tables d’Adminium.",
      "disabledReadOnly": "Votre rôle est en lecture seule — Adminium n’écrit jamais dans cette base. Choisissez une base séparée pour les tables d’Adminium.",
      "title": "Même base de données"
    },
    "separate": {
      "description": "Adminium garde ses tables dans une autre base. Votre source reste intacte — requis pour les sources en lecture seule.",
      "dsn": "Chaîne de connexion de la base méta",
      "errorTitle": "Magasin méta incompatible",
      "helper": "Nécessite des droits d’écriture + DDL — Adminium y exécute ses propres migrations.",
      "insufficient": "Ce rôle ne peut pas héberger le magasin méta — Adminium y a besoin des droits d’écriture et CREATE TABLE.",
      "ok": "Compatible — écriture ✓ · DDL ✓",
      "test": "Tester la connexion",
      "title": "Base de données séparée"
    },
    "settled": {
      "body": "Adminium garde ses propres tables là où elles sont, et cette étape ne les déplace pas. Il n’y a rien à choisir ici."
    },
    "subtitle": "Pages, rôles, journal d’audit et paramètres vivent dans des tables préfixées adminium_ — jamais mêlés à vos données.",
    "testFailed": "Échec de la connexion.",
    "title": "Où Adminium doit-il ranger ses propres tables ?",
    "v1Note": {
      "body": "Ce serveur garde déjà ses propres tables dans une base configurée, et cette étape ne les déplace pas. Elle vérifie que votre choix est compatible avec cette connexion — le serveur applique la même règle indépendamment (409 META_PLACEMENT_INVALID).",
      "title": "À propos de cette installation"
    },
    "willMove": {
      "body": "Adminium utilise actuellement son magasin SQLite intégré. « Continuer » copie ce magasin dans la base choisie et redémarre dessus — comptes, pages et paramètres suivent, vous restez connecté.",
      "title": "Cette étape va déplacer les tables d’Adminium"
    }
  },
  "pages": {
    "action": {
      "delete": "Supprimer la page",
      "duplicate": "Dupliquer",
      "edit": "Modifier la page",
      "hide": "Masquer dans la barre latérale",
      "show": "Afficher dans la barre latérale"
    },
    "attachments": {
      "accept": "Types de fichiers acceptés",
      "acceptHint": "N’en choisir aucun accepte tout ce que ce serveur autorise. Un choix ici ne peut que restreindre cette liste, jamais l’élargir.",
      "column": {
        "adoptHint": "Cette table possède déjà cette colonne ; rien n’est créé — elle est utilisée telle quelle.",
        "bound": "Les fichiers sont stockés dans la colonne {column} de cette table.",
        "boundHint": "Désactiver ceci plus tard dissocie cette page. La colonne et ses fichiers restent tels quels.",
        "confirm": "Exécuter",
        "create": "Créer la colonne",
        "createHint": "Adminium ajoute une colonne texte à cette table. Vous verrez l’instruction exacte avant toute exécution.",
        "createdHint": "La colonne existe désormais. Enregistrez cette page pour terminer.",
        "failed": "Cela n’a pas fonctionné",
        "invalid": "Un nom de colonne doit commencer par une lettre et ne contenir que des minuscules, des chiffres et des tirets bas.",
        "label": "Colonne qui contient les fichiers",
        "required": "Donnez un nom à la colonne.",
        "tooLong": "Ce nom est trop long pour une colonne.",
        "use": "Utiliser cette colonne",
        "wrongType": "Cette table possède déjà une colonne de ce nom, et elle ne peut pas contenir une référence de fichier. Choisissez un autre nom."
      },
      "destination": "Où vont les fichiers",
      "destinationDefault": "La destination par défaut",
      "destinationHint": "Laissez la destination par défaut, sauf si les fichiers de cette table ont leur place ailleurs.",
      "destinationIsDefault": "{name} (par défaut)",
      "destinationLocal": "Le disque de ce serveur",
      "enable": "Chaque fiche peut garder une liste de fichiers",
      "enableHint": "Les fichiers sont liés du côté d’Adminium : cette table n’a donc besoin d’aucune nouvelle colonne — cela fonctionne sur une connexion en lecture seule, comme sur une table que vous préférez ne pas modifier.",
      "enableHintColumn": "Les fichiers sont stockés dans une colonne de cette table : ils apparaissent donc dans les boîtes de dialogue Nouveau et Modifier ainsi que sur chaque enregistrement.",
      "enableHintSidecar": "Les fichiers sont liés du côté d’Adminium à la place. Ils apparaissent sur la page de chaque enregistrement, pas dans la boîte de dialogue Nouveau.",
      "maxBytes": "Fichier le plus volumineux (Mo)",
      "maxBytesHint": "Laissez vide pour suivre la limite du serveur. Un nombre ici ne peut que l’abaisser.",
      "maxCount": "Nombre maximal de fichiers par enregistrement",
      "maxCountHint": "Laissez vide pour en accepter autant qu’un enregistrement en a besoin.",
      "sidecar": {
        "noPrivilege": "Le rôle de cette connexion ne peut pas modifier de tables, Adminium ne peut donc pas y ajouter de colonne.",
        "readOnlyIntent": "Cette connexion est configurée pour l’analyse en lecture seule, Adminium ne peut donc pas y ajouter de colonne.",
        "readOnlyRole": "Cette connexion se connecte avec un rôle en lecture seule, Adminium ne peut donc pas y ajouter de colonne.",
        "schemaFile": "Cette connexion a été créée à partir d’un fichier de schéma, Adminium ne peut donc pas y ajouter de colonne."
      },
      "type": {
        "office": "Documents Office",
        "text": "Texte brut"
      },
      "pictureHint": "Pour l’image propre de l’élément, réglez une colonne sur Image dans Colonnes."
    },
    "columns": {
      "addFromLinked": "Depuis les tables liées",
      "addFromTable": "Depuis {table}",
      "addLinkedFrom": "Tables qui pointent ici",
      "addLinkedFromHelp": "Comptez les lignes qui pointent vers chaque enregistrement, ou additionnez l’un de leurs nombres.",
      "addLinkedHelp": "Affiche une valeur de la table vers laquelle pointe une colonne de liaison.",
      "addNoMatches": "Aucune colonne ne correspond à « {query} ».",
      "addOpen": "Ajouter une colonne",
      "addSearch": "Rechercher des colonnes…",
      "addTitle": "Ajouter une colonne",
      "addVia": "via {column}",
      "avatar": "Initiales",
      "avatarToggle": "Afficher les initiales à côté de {name}",
      "countBadge": "Nombre",
      "dragHandle": "Réordonner {name}",
      "empty": "Pas encore de colonnes — ajoutez-en ci-dessous.",
      "file": {
        "acceptHelp": "Ne cochez aucun type pour accepter tout ce que ce serveur accepte. Choisir des types ne peut que restreindre cette liste — une colonne ne peut jamais accepter un type que le serveur refuse.",
        "acceptLabel": "Types acceptés",
        "badge": "Fichier",
        "destinationDefault": "La destination par défaut",
        "destinationHelp": "L’endroit où sont conservés les octets téléversés via cette colonne.",
        "destinationLabel": "Destination",
        "inlineHelp": "Seules les images sont dessinées dans la cellule. Tout le reste demeure une pastille portant son nom et sa taille, quel que soit ce réglage.",
        "inlineLabel": "L’afficher dans le tableau",
        "maxCountHelp": "Laissez vide pour accepter autant de fichiers qu’un enregistrement en a besoin.",
        "maxCountLabel": "Nombre maximal de fichiers par enregistrement",
        "maxCountToggle": "Nombre maximal de fichiers pour {name}",
        "maxHelp": "Laissez vide pour utiliser la limite du serveur. Une colonne ne peut qu’en demander moins.",
        "maxLabel": "Fichier le plus volumineux (Mo)",
        "maxToggle": "Fichier le plus volumineux accepté par {name}, en Mo",
        "multipleHelp": "La colonne stocke une liste de fichiers au lieu d’un seul. Les valeurs uniques existantes continuent de fonctionner — elles sont lues comme une liste d’un élément.",
        "multipleLabel": "Contenir plusieurs fichiers",
        "ref": {
          "id": "L’identifiant de fichier d’Adminium",
          "key": "La clé dans la destination",
          "url": "Un lien vers le fichier"
        },
        "refHelp": "Ce qui est écrit dans cette colonne lorsqu’un fichier est téléversé. Les valeurs déjà stockées continuent de fonctionner — ceci ne change que la suivante.",
        "refLabel": "Valeur stockée",
        "refTooNarrow": "Cette colonne est trop courte pour contenir cette valeur. Choisissez-en une qu’elle peut contenir, ou élargissez la colonne dans la base de données.",
        "refWidth": "{shape} — nécessite {needs} caractères, cette colonne en contient {holds}",
        "switch": "Fichier",
        "switchToggle": "{name} stocke un fichier",
        "type": {
          "3mf": "Modèle 3D 3MF",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "Modèle 3D GLB",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "Audio MP3",
          "mp4": "Vidéo MP4",
          "office": "Documents Office",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "Modèle 3D STL",
          "svg": "SVG",
          "text": "Texte brut",
          "wav": "Audio WAV",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "Police WOFF2",
          "zip": "ZIP"
        },
        "acceptPictures": "Images uniquement. Décochez les types que cette colonne doit refuser."
      },
      "fold": {
        "avg": "Moyenne",
        "max": "Max",
        "min": "Min",
        "sum": "Somme"
      },
      "foldAdd": "Ajouter",
      "foldLabel": "Agrégat",
      "followColumn": "Suivre {name}",
      "header": "En-tête de {name}",
      "help": "Glissez pour réordonner les colonnes, renommez leurs en-têtes et choisissez celles qui apparaissent dans le tableau.",
      "lookupBack": "Retour",
      "lookupBadge": "Liée",
      "lookupBroken": "Ce lien ne se résout plus",
      "lookupBrokenBody": "Le schéma a changé pendant votre navigation. Recommencez le lien.",
      "lookupBrowse": "Choisissez quoi afficher depuis {table}",
      "mask": "Masquer",
      "maskHelp": "Le masquage cache une valeur derrière un bouton d’affichage pour les lecteurs autorisés à la voir. Le fait que la donnée quitte ou non la base se règle sur la connexion, pas ici.",
      "maskToggle": "Masquer {name} derrière un bouton d’affichage",
      "masked": "Masquée",
      "none": {
        "body": "Les colonnes sont lues dans la table lors de la génération de la page. Liez cette page à une table puis régénérez pour les renseigner.",
        "title": "Cette page n’a pas encore de colonnes"
      },
      "pk": "Clé",
      "remove": "Retirer {name}",
      "schemaUnavailable": "Les colonnes de la base n’ont pas pu être listées ; impossible d’ajouter des colonnes ici.",
      "shown": "Affichée",
      "toggle": "Afficher {name} dans le tableau",
      "avatarPicture": {
        "name": "Image à côté du nom",
        "it": "Image à côté",
        "toggle": "Afficher l’image de la ligne à côté de {column}, ou ses initiales",
        "none": "Aucune colonne ne contient encore d’image, les initiales s’affichent donc.",
        "from": "Image depuis"
      },
      "holds": {
        "label": "Contient",
        "name": "Ce que contient {name}",
        "text": "Texte",
        "picture": "Image",
        "file": "Fichier",
        "app": "L’application {app} définit cette colonne : elle contient des {kind, select, picture {images} other {fichiers}} jusqu’à {size}. Elle ne peut pas être modifiée ici.",
        "appUnnamed": "Une application définit cette colonne : elle contient des {kind, select, picture {images} other {fichiers}} jusqu’à {size}. Elle ne peut pas être modifiée ici.",
        "toText": "Les valeurs déjà enregistrées restent dans la colonne. Le formulaire les affiche en texte.",
        "hint": "Cette colonne semble contenir des liens vers des images. Réglez-la sur Image pour importer ou choisir des images ici. Les liens qu’elle contient déjà restent."
      }
    },
    "create": {
      "failed": "Impossible de créer la page",
      "submit": "Créer la page",
      "subtitle": "Choisissez ce que cette page affiche et son apparence. L’aperçu suit vos choix.",
      "title": "Nouvelle page"
    },
    "createButton": "Nouvelle page",
    "delete": {
      "body": "Cette action est irréversible. Les vues enregistrées et les dispositions personnelles de cette page sont supprimées pour tout le monde.",
      "bodyGenerated": "Cette page provient de la génération du schéma : elle réapparaîtra à la prochaine génération. Les vues enregistrées et les dispositions personnelles sont supprimées pour tout le monde.",
      "confirm": "Supprimer la page",
      "prompt": "Saisissez {slug} pour confirmer",
      "title": "Supprimer cette page ?",
      "failed": "La page n’a pas été supprimée"
    },
    "derived": {
      "add": "Ajouter une colonne",
      "atLeast": "est au moins",
      "cancel": "Annuler",
      "emptyBody": "Synthétisez d’abord une table liée dans la carte Colonnes — les règles ici s’appuient sur ces nombres.",
      "emptyTitle": "Aucun nombre calculé pour l’instant",
      "fieldBadge": "Calculé",
      "foldBadge": "Synthèse",
      "help": "Calculez des nombres à partir des synthèses ci-dessus et des colonnes de cet enregistrement. Ils sont calculés au chargement de la page et ne peuvent pas être triés.",
      "label": "En-tête de colonne",
      "minus": "moins",
      "numberHelp": "Les nombres sont des décimaux simples — 500 ou 12.50, jamais 1,000 ni 5e3.",
      "operandA": "Nombre",
      "operandB": "Nombre",
      "operator": "Opérateur",
      "otherwise": "sinon",
      "percentOf": "pour cent de cet enregistrement",
      "plus": "plus",
      "preset": {
        "combine": "Additionner ou soustraire deux nombres",
        "percent": "Pourcentage d’un nombre",
        "rule": "Règle avec un seuil"
      },
      "previewHelp": "Valeurs d’exemple, calculées par le même code que la page.",
      "previewTitle": "Aperçu",
      "remove": "Retirer {name}",
      "thenShow": "alors afficher"
    },
    "duplicate": {
      "failed": "Impossible de dupliquer la page",
      "submit": "Dupliquer",
      "title": "Dupliquer la page"
    },
    "editor": {
      "appearance": "Apparence",
      "attachments": "Fichiers sur chaque fiche",
      "columns": "Colonnes",
      "contentInvalid": "La configuration de cette page est illisible",
      "contentInvalidBody": "Elle provient d’une version plus récente, ou elle est corrompue. Régénérez la page ou supprimez-la.",
      "contentUnavailable": "Impossible de charger le contenu de la page",
      "contentUnavailableBody": "Les informations ci-dessus peuvent tout de même être enregistrées.",
      "data": "Données",
      "derived": "Nombres calculés",
      "details": "Détails",
      "generated": {
        "body": "Vos modifications sont conservées lors d’une nouvelle génération : la page est marquée comme modifiée et laissée intacte. En revanche, une suppression ne tient que jusqu’à ce que la génération suivante la recrée.",
        "title": "Cette page a été générée à partir de votre schéma"
      },
      "itemsPending": "Enregistrez d’abord la modification ci-dessus — le contenu de la page est reconstruit à partir du nouveau modèle et de la nouvelle table.",
      "missing": "Cette page n’existe plus",
      "missingBody": "Elle a peut-être été supprimée, ou retirée par une génération.",
      "notBindable": "Ce modèle n’est pas lié à une seule table",
      "notBindableBody": "Son contenu se construit widget par widget. Ouvrez la page et utilisez « Modifier » pour les ajouter.",
      "openPage": "Ouvrir la page",
      "recompose": "Cette page va être reconstruite",
      "recomposeBody": "L’enregistrement remplace son contenu par une nouvelle disposition pour le modèle et la table ci-dessus. Les ajustements de colonnes et les modifications de widgets de cette page seront perdus.",
      "save": "Enregistrer les modifications",
      "saveFailed": "Impossible d’enregistrer les modifications",
      "schemaFailed": "Impossible de lister les tables",
      "schemaFailedBody": "Cette connexion n’a peut-être pas encore été analysée. Lancez l’introspection depuis Studio → Connexions de données.",
      "title": "Modifier la page"
    },
    "empty": {
      "body": "Connectez une base de données pour générer des pages automatiquement, ou créez-en une à la main.",
      "title": "Aucune page pour l’instant"
    },
    "field": {
      "connection": "Source de données",
      "connectionNone": "Aucune",
      "group": "Groupe de la barre latérale",
      "groupHint": "La section de la barre latérale où elle apparaît.",
      "icon": "Icône",
      "iconHint": "Affichée à côté du nom de la page dans la barre latérale.",
      "iconPick": "Choisir l’icône de la page",
      "newRowLabel": "Bouton d’ajout",
      "newRowLabelHint": "Le texte du bouton qui ajoute un enregistrement. Laissez vide pour utiliser le libellé par défaut, qui est traduit.",
      "padding": "Marge de la page",
      "slug": "Adresse de la page",
      "slugHint": "Minuscules, chiffres et tirets. Seulement la dernière partie — le reste de l’adresse est ajouté pour vous.",
      "slugTaken": "Une autre page utilise déjà cette adresse.",
      "slugWarning": "Modifier l’adresse casse les liens et les favoris existants vers cette page.",
      "table": "Table",
      "tableChoose": "Choisissez une table…",
      "tableCreateHint": "La table que cette page lit.",
      "tableNeedsConnection": "Choisissez d’abord une source de données.",
      "tableNoConnection": "Connectez d’abord une base de données — cette page est construite à partir de l’une de ses tables.",
      "tableNone": "Non liée",
      "template": "Modèle",
      "templateHint": "Détermine ce que la page peut contenir. Modifiable par la suite.",
      "title": "Titre",
      "titleHint": "Affiché dans la barre latérale et dans l’en-tête de la page.",
      "visible": "Afficher dans la barre latérale",
      "visibleHint": "Une page masquée reste accessible à son URL pour qui possède le lien.",
      "width": "Largeur du contenu",
      "widthHint": "Largeur maximale de la colonne de contenu de la page sur un grand écran.",
      "groupApp": "Dans la section de son app"
    },
    "filters": {
      "add": "Ajouter un filtre",
      "control": "Contrôle pour {column}",
      "down": "Déplacer {column} vers le bas",
      "empty": "Cette page n'a aucun filtre. Ajoutez-en un ci-dessous.",
      "full": "Une page affiche au maximum {max} filtres.",
      "name": "Nom pour {column}",
      "remove": "Supprimer le filtre {column}",
      "reset": "Revenir aux filtres suggérés",
      "subtitle": "Les questions que la barre d'outils peut poser sur cette table. Sans modification, elle suit la table.",
      "title": "Filtres",
      "up": "Déplacer {column} vers le haut"
    },
    "fit": {
      "alternatives": {
        "title": "Utiliser une table qui convient déjà",
        "help": "Rien n’est écrit dans votre base de données — la page pointe simplement vers une table qui a déjà ce qu’il faut.",
        "use": "Utiliser cette table"
      },
      "checkFailed": "Adminium n’a pas pu vérifier cette table",
      "checkFailedBody": "Vous pouvez quand même créer la page. Si la table ne convient pas, la création vous le dira.",
      "columns": {
        "title": "Ajouter ce qui manque à cette table",
        "help": "Adminium ajoute ces colonnes à votre table. Vous verrez l’instruction exacte avant toute exécution, et rien n’est supprimé.",
        "review": "Voir la modification",
        "confirm": "Exécuter",
        "failed": "Cela n’a pas fonctionné",
        "partial": "Une des choses dont cette page a besoin ne peut pas être ajoutée pour vous ; elle restera donc incomplète.",
        "cannot": "Adminium ne peut pas ajouter celle-ci pour vous",
        "cannotBody": "Cette page a besoin d’un lien vers une autre table, à configurer dans Studio → Schéma.",
        "halfDone": "Les colonnes ont été ajoutées, mais Adminium n’a pas pu enregistrer leur signification",
        "halfDoneBody": "Rien n’est à relancer — les colonnes existent. Définissez leur signification dans Studio → Schéma, ou demandez-le à un administrateur."
      },
      "needs": "Pour construire cette page, la table a besoin de :",
      "noDdl": "Adminium ne peut pas modifier cette table pour vous",
      "role": {
        "eventDate": "une date sur chaque ligne",
        "title": "une colonne de texte à afficher comme titre de chaque ligne",
        "status": "une colonne de statut dont les valeurs décrivent des étapes de travail",
        "personFk": "un lien vers une table de personnes",
        "shiftType": "une colonne indiquant le type de créneau de chaque ligne"
      },
      "slotOnly": "Rien dans cette table ne peut remplir sa zone « {slot} ».",
      "tag": {
        "title": "Utiliser une colonne que vous avez déjà",
        "help": "Cela enregistre seulement ce que signifie la colonne. Votre base de données n’est pas modifiée et vous pouvez annuler dans Studio → Schéma.",
        "action": "Utiliser cette colonne",
        "failed": "Cette colonne n’a pas pu être marquée"
      },
      "title": "Cette table ne peut pas encore alimenter cette page",
      "table": {
        "title": "Créer une nouvelle table pour cette page",
        "help": "Adminium crée une table avec tout ce dont cette page a besoin. Vous verrez l’instruction exacte avant toute exécution, et vos autres tables ne sont pas modifiées.",
        "open": "Ou créer une nouvelle table pour cette page",
        "name": "Nom de la table",
        "nameTaken": "Une table porte déjà ce nom.",
        "nameInvalid": "Utilisez des minuscules, des chiffres et des tirets bas, en commençant par une lettre.",
        "people": "Attribuer chaque ligne à une personne de",
        "peopleNew": "Une nouvelle table de personnes",
        "peopleCreated": "Crée aussi « {table} », une petite table des personnes auxquelles les lignes sont attribuées.",
        "noCompose": "Une table portant ce nom ne fonctionnerait pas pour cette page. Essayez un autre nom.",
        "confirm": "Créer la table",
        "noDdl": "Adminium ne peut pas créer de table ici",
        "halfDone": "La table a été créée, mais Adminium n’a pas pu enregistrer la signification de ses colonnes",
        "halfDoneBody": "Rien n’est à relancer — la table existe. Définissez la signification de ses colonnes dans Studio → Schéma, ou demandez-le à un administrateur.",
        "notReread": "La table a été créée, mais Adminium n’a pas encore pu la relire",
        "notRereadBody": "Rien n’est à relancer. Actualisez le schéma depuis Studio → Connexions de données, puis choisissez ici la nouvelle table."
      },
      "related": {
        "title": "Utiliser les dates d’une table liée",
        "help": "Rien n’est écrit dans votre base de données. La page est construite sur une table liée à celle-ci, et chaque entrée affiche un nom provenant de cette table.",
        "reason": "Dates tirées de « {date} », chacune intitulée avec « {title} » via « {via} »",
        "chosen": "Construite sur {table}, chaque entrée intitulée avec « {title} » de {from}",
        "undo": "Revenir à {table}"
      }
    },
    "form": {
      "addLines": "{label} en lignes",
      "dialog": {
        "cta": "Bouton",
        "ctaIcon": "Icône du bouton",
        "iconDefault": "Par défaut",
        "subtitle": "Sous-titre",
        "title": "Titre de la boîte de dialogue",
        "titleHelp": "Vide utilise les mots générés."
      },
      "field": {
        "availability": "Déjà pris lorsque",
        "availabilityAny": "N’importe quelle ligne occupe cet horaire",
        "availabilityHelp": "Une autre ligne occupe le même horaire. Choisissez une colonne pour restreindre à une salle, une personne, une machine. Sans cela, rien n’est indiqué comme pris.",
        "availabilityOff": "Ne pas vérifier",
        "control": "Contrôle",
        "down": "Descendre {name}",
        "drag": "Réordonner {name}",
        "help": "Texte d’aide",
        "initial": "Valeur de départ",
        "initialHelp": "Ce avec quoi un NOUVEL enregistrement commence. Une modification ne l’applique jamais.",
        "initialLiteral": "Une valeur fixe",
        "initialNone": "Rien",
        "initialNow": "La date et l’heure actuelles",
        "initialToday": "Aujourd’hui",
        "initialUser": "La personne connectée",
        "initialValue": "La valeur",
        "label": "Libellé",
        "placeholder": "Texte indicatif",
        "recap": "Récapitulatif",
        "recapHelp": "Un encadré de synthèse. Son texte se modifie pour l’instant dans le JSON de la page.",
        "remove": "Retirer {name}",
        "required": "Le demander",
        "requiredHelp": "Le formulaire refuse d’enregistrer sans cette valeur. Ce que la BASE exige se règle dans Schéma.",
        "ruleChecks": "des vérifications supplémentaires s’appliquent",
        "ruleDatabase": "la base la remplit",
        "ruleFilled": "Adminium la remplit",
        "ruleList": "uniquement les valeurs de la liste {key}",
        "ruleRequired": "la base l’exige",
        "ruleValues": "uniquement un ensemble fixe de valeurs",
        "rules": "Cette colonne : {rules}.",
        "rulesLink": "Modifier dans Schéma",
        "settings": "Réglages de {name}",
        "slotsEnd": "jusqu'à",
        "slotsEvery": "toutes les",
        "slotsHelp": "Laissez les horaires vides pour un simple sélecteur de jour.",
        "slotsStart": "Horaires de",
        "span": "Largeur",
        "spanHelp": "Combien de colonnes de la section ce champ occupe.",
        "up": "Monter {name}"
      },
      "gallery": {
        "choice": {
          "body": "Cartes de choix sélectionnables, un interrupteur en pilule et un curseur.",
          "title": "Cartes de choix"
        },
        "multi": {
          "body": "Saisie d’e-mails en chips, sélection de rôle, liste de permissions.",
          "title": "Saisie multiple"
        },
        "quick": {
          "body": "Un champ titre avec des pastilles en ligne. Sans habillage de section.",
          "title": "Création rapide"
        },
        "repeater": {
          "body": "Une référence, des lignes répétables et des totaux en direct.",
          "title": "Répéteur et totaux"
        },
        "sectioned": {
          "body": "Enregistrement long découpé en sections nommées, avec un corps défilant.",
          "title": "Sections"
        },
        "segmented": {
          "body": "Priorité segmentée, description longue, liste de fichiers, personne assignée.",
          "title": "Segments et fichiers"
        },
        "split": {
          "body": "Deux volets : la première section à côté du reste. Conçu pour un calendrier.",
          "title": "Deux volets"
        },
        "upload": {
          "body": "Zone de dépôt média, champs monétaires, chips de tags et un interrupteur de publication.",
          "title": "Envoi et chips"
        },
        "wizard": {
          "body": "Assistant pas à pas avec un rail de progression et un pied Retour / Suivant.",
          "title": "Assistant"
        }
      },
      "missing": {
        "title": "Absent de ce formulaire. Une colonne exigée par la base est rajoutée automatiquement à l’ouverture du dialogue."
      },
      "preview": "Aperçu",
      "previewEntity": "enregistrement",
      "reset": "Revenir au formulaire généré",
      "section": {
        "add": "Ajouter une section",
        "columnCount": "{count} colonnes",
        "columns": "Colonnes",
        "empty": "Aucun champ ici — déplacez-en un, ou ajoutez-en un ci-dessous.",
        "label": "Nom de la section",
        "remove": "Retirer cette section",
        "unnamed": "Section sans nom"
      },
      "subtitle": "Ce que montrent les dialogues Nouveau et Modifier. Intact, il suit la table.",
      "title": "Formulaire de création"
    },
    "icon": {
      "noMatches": "Aucune icône ne correspond à cette recherche.",
      "none": "Choisir une icône",
      "search": "Rechercher des icônes"
    },
    "list": {
      "count": "{count, plural, one {# page} other {# pages}}",
      "title": "Pages"
    },
    "loadFailed": {
      "body": "La gestion des pages requiert l’autorisation « Gérer les pages ». Demandez à un administrateur de l’attribuer à l’un de vos rôles.",
      "title": "Impossible de charger les pages"
    },
    "origin": {
      "generated": "Générée",
      "llm": "Assistant",
      "manifest": "Extension",
      "project": "Code du projet",
      "system": "Système",
      "user": "Personnalisée"
    },
    "padding": {
      "custom": "Personnalisée…",
      "default": "Par défaut pour ce modèle",
      "none": "Aucune",
      "standard": "Standard (28 × 24)",
      "x": "Côtés (px)",
      "y": "Haut et bas (px)"
    },
    "preview": {
      "note": "Une illustration de la disposition, pas de vos données. La vraie page se remplit une fois enregistrée.",
      "untitled": "Page sans titre"
    },
    "project": {
      "badge": {
        "changed": "Modifiée sur le serveur",
        "conflict": "Conflit",
        "outside": "Hors du projet"
      },
      "changed": {
        "body": "Récupérez les modifications dans votre projet et déployez-le, sinon elles restent uniquement sur ce serveur :",
        "title": "{count, plural, one {# page a été modifiée sur ce serveur} other {# pages ont été modifiées sur ce serveur}}"
      },
      "conflicts": {
        "body": "Ce serveur conserve sa propre version jusqu’à ce que vous en choisissiez une.",
        "title": "{count, plural, one {# page a été modifiée ici et dans le projet} other {# pages ont été modifiées ici et dans le projet}}"
      },
      "fromCode": "Cette page vient de {source}. Modifiez-la là-bas.",
      "invalid": {
        "body": "Corrigez ces fichiers. En attendant, la dernière version valide reste utilisée.",
        "title": "{count, plural, one {# fichier du projet n’a pas été appliqué} other {# fichiers du projet n’ont pas été appliqués}}"
      },
      "keepServer": "Garder la version du serveur",
      "notConfigured": "Certaines appartiennent à une base de données que le projet ne liste pas. Ajoutez-la à adminium.config.ts pour garder ses pages dans le projet.",
      "outside": {
        "body": "Elles n’existent que sur ce serveur. Récupérez-les dans le projet pour les garder :",
        "title": "{count, plural, one {# page n’est pas dans le projet} other {# pages ne sont pas dans le projet}}"
      },
      "resolveFailed": "Impossible d’effectuer ce changement.",
      "useProject": "Utiliser la version du projet"
    },
    "row": {
      "menu": "Actions pour {title}"
    },
    "sidebar": {
      "discard": "Abandonner",
      "emptyGroup": "Aucune page dans ce groupe.",
      "help": "Réordonnez les pages au sein d’un groupe, ou déplacez-en une vers un autre groupe. Les changements s’appliquent à tout le monde.",
      "moveDown": "Descendre {title}",
      "moveTo": "Déplacer {title} vers un groupe",
      "moveUp": "Monter {title}",
      "save": "Enregistrer l’ordre",
      "saveFailed": "Impossible d’enregistrer le nouvel ordre",
      "ungrouped": {
        "body": "Ces pages fonctionnent à leur URL mais n’apparaissent nulle part dans la barre latérale. Ouvrez chacune d’elles et choisissez un groupe.",
        "title": "Certaines pages n’appartiennent à aucun groupe"
      },
      "apps": {
        "title": "Dans les sections des apps installées",
        "body": "Chaque app range ses pages dans sa propre section de la barre latérale."
      }
    },
    "status": {
      "hidden": "Masquée",
      "live": "Active"
    },
    "subtitle": "Ajoutez, modifiez et organisez les pages de votre application, ainsi que leur ordre dans la barre latérale.",
    "tab": {
      "pages": "Toutes les pages",
      "sidebar": "Ordre de la barre latérale"
    },
    "title": "Pages",
    "width": {
      "content": "Contenu (900 px)",
      "dash": "Tableau de bord (1320 px)",
      "default": "Valeur par défaut de ce modèle",
      "full": "Pleine largeur (sans limite)",
      "narrow": "Étroite (720 px)",
      "page": "Page (1080 px)",
      "wide": "Large (1800 px)"
    },
    "toggleFailed": "La page n’a pas été modifiée"
  },
  "project": {
    "actions": {
      "bulk": "Un ou plusieurs enregistrements",
      "empty": "Aucune action. Un fichier dans actions/ ajoute un bouton aux enregistrements.",
      "needs": "Nécessite : {permission}",
      "single": "Un enregistrement",
      "title": "Actions"
    },
    "changes": {
      "empty": "Tous les fichiers de pages et de schéma correspondent à ce serveur.",
      "open": "Régler dans Pages",
      "title": "Modifié sur ce serveur"
    },
    "code": {
      "disabled": "Non chargé : l’application de bureau n’exécute jamais le code d’un projet",
      "label": "Code du projet",
      "loaded": "Chargé {when}",
      "none": "Rien de chargé"
    },
    "failures": {
      "empty": "Aucun hook n’a échoué depuis le démarrage du serveur.",
      "title": "Erreurs de hooks"
    },
    "files": {
      "count": "{count, plural, one {# fichier} other {# fichiers}}",
      "pages": "Fichiers de pages",
      "schema": "Fichiers de schéma",
      "title": "Fichiers"
    },
    "folder": "Dossier",
    "hooks": {
      "empty": "Aucun hook. Un fichier dans hooks/ exécute du code quand des enregistrements changent.",
      "onImport": "Aussi pour les imports CSV",
      "title": "Hooks"
    },
    "loadFailed": "Impossible de charger le projet",
    "mode": {
      "dev": "Développement : le dossier et Studio restent synchronisés",
      "label": "Mode",
      "server": "Serveur : le dossier ne change qu’avec un déploiement"
    },
    "none": {
      "body": "Un projet est un dossier créé avec `npx @adminiumjs/adminium new`. Ses pages, hooks et actions apparaissent ici quand le serveur l’exécute.",
      "title": "Ce serveur n’exécute aucun projet"
    },
    "pages": {
      "empty": "Aucune page. Un fichier .tsx dans pages/ ajoute une page à vous.",
      "hidden": "Absente de la barre latérale",
      "title": "Pages"
    },
    "permission": {
      "create": "Ajouter",
      "delete": "Supprimer",
      "read": "Consulter",
      "update": "Modifier"
    },
    "problems": {
      "body": "Corrigez ces fichiers. Le reste du code du projet fonctionne.",
      "title": "{count, plural, one {# fichier n’a pas été chargé} other {# fichiers n’ont pas été chargés}}"
    },
    "status": {
      "changed": "Modifié sur ce serveur",
      "conflict": "Conflit",
      "invalid": "Non valide",
      "outside": "Hors du projet",
      "pending": "Pas encore appliqué"
    },
    "subtitle": "Le dossier de projet que ce serveur exécute, et le code qu’il a chargé.",
    "superAdminOnly": "Seul un super administrateur peut voir le projet que ce serveur exécute.",
    "title": "Projet",
    "version": "Adminium",
    "widgets": {
      "card": "Carte de tableau de bord",
      "cell": "Cellule de tableau",
      "empty": "Aucun widget. Un fichier dans widgets/ ajoute une cellule de tableau ou une carte de tableau de bord.",
      "title": "Widgets"
    }
  },
  "publicApi": {
    "cancel": "Annuler",
    "close": "Fermer",
    "error": "Un problème est survenu",
    "keys": {
      "appHint": "La surface client de l’app sert alors cette clé elle-même — la faire tourner n’exige aucune recompilation.",
      "appLabel": "Lier à une surface d’app hébergée (facultatif)",
      "appNone": "Non liée",
      "create": "Créer la clé",
      "emptyBody": "Créez d’abord une portée, puis créez-lui une clé.",
      "emptyTitle": "Aucune clé pour l’instant",
      "formLabel": "Créer une clé",
      "nameLabel": "Nom",
      "reveal": "Afficher la clé",
      "revoke": "Révoquer",
      "rotate": "Faire tourner",
      "scopeIsAuthBody": "Une clé atteint exactement ce que sa portée énumère, et rien d’autre. Elle n’utilise ni les rôles ni les autorisations de table, et elle ne peut rien lire via le reste de l’API.",
      "scopeIsAuthTitle": "La portée est la seule autorisation",
      "scopeLabel": "Portée",
      "scopePlaceholder": "Choisissez une portée",
      "subtitle": "Elles vont dans le JavaScript de votre page, donc n’importe qui peut les lire. C’est normal — une clé ne peut jamais faire que ce que sa portée autorise.",
      "title": "Clés"
    },
    "notRegistered": {
      "body": "Définissez ADMINIUM_PUBLIC_API_ORIGINS avec les origines exactes autorisées à l’appeler, puis redémarrez. D’ici là, ces routes ne sont pas servies du tout.",
      "title": "Non activée sur ce serveur"
    },
    "origins": {
      "label": "Origines autorisées à l’appeler"
    },
    "scopes": {
      "connectionLabel": "Identifiant de connexion",
      "create": "Créer la portée",
      "delete": "Supprimer",
      "deleteConfirm": "Supprimer la portée",
      "deletePrompt": "Saisissez le nom de la portée pour confirmer",
      "deleteTitle": "Supprimer cette portée",
      "documentHint": "Compilé par rapport à votre schéma lors de l’enregistrement. Toutes les colonnes qu’un appelant peut atteindre sont listées ici et nulle part ailleurs. Une valeur par défaut peut être '{'\"$generate\": \"uuid\"'}' ou '{'\"$generate\": \"now\"'}' — le serveur les remplit à la création, pour qu’un visiteur puisse ajouter une ligne sans choisir son id.",
      "documentLabel": "Document de portée",
      "emptyBody": "Créez-en une ci-dessous. Elle est vérifiée par rapport à votre schéma actif avant d’être enregistrée.",
      "emptyTitle": "Aucune portée pour l’instant",
      "formLabel": "Créer une portée",
      "issuesTitle": "Cette portée n’a pas compilé",
      "keyCount": "{count, plural, =0 {aucune clé} one {# clé} other {# clés}}",
      "nameLabel": "Nom",
      "subtitle": "Une portée est tout ce qu’une clé peut atteindre — les tables, les colonnes exactes et un filtre que l’appelant peut restreindre mais jamais retirer.",
      "title": "Portées",
      "deleteBodyKeys": "Une portée qui a des clés actives ne peut pas être supprimée. Révoquez d’abord ses clés. Les clés déjà révoquées ou expirées sont supprimées avec la portée.",
      "liveKeys": {
        "body": "Les pages construites sur ces clés cesseraient de fonctionner. Révoquez-les d’abord dans la liste des clés, puis supprimez la portée.",
        "title": "Des clés publiables utilisent encore cette portée"
      }
    },
    "status": {
      "heading": "Statut"
    },
    "subtitle": "Laissez vos propres pages destinées aux clients ou au personnel lire cette base de données, via une portée que vous définissez.",
    "title": "API publique",
    "toggle": {
      "hint": "La désactiver arrête immédiatement toutes les requêtes publiques. Rien n’est supprimé — les clés, les portées et les données sont conservées.",
      "label": "Servir l’API publique"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "Masquée",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIQUE"
    },
    "column": {
      "currency": "Devise",
      "currencyHelper": "Code ISO 4217 appliqué au formatage monétaire.",
      "enum": "Sémantique de l’énumération",
      "enumCategory": "Catégorie",
      "enumHelper": "Les énumérations de flux pilotent les pastilles de statut et les colonnes de tableau ; les tonalités associent les valeurs à l’échelle de teintes sémantiques.",
      "enumKind": "Nature de l’énumération",
      "enumLabelFor": "Libellé pour {value}",
      "enumToneAuto": "auto",
      "enumToneFor": "Tonalité pour {value}",
      "enumWorkflow": "Flux",
      "labelHelper": "Inféré : {name}",
      "labelOverride": "Libellé d’affichage",
      "logicalType": "Type logique",
      "logicalTypeHelper": "Inféré : {type} (depuis {dbType}) — mappé par l’adaptateur ; non remplaçable en v1.",
      "nullable": "nullable",
      "pii": "Masquer par défaut",
      "piiHelper": "Les valeurs masquées s’affichent caviardées ; le démasquage requiert la permission data.unmask_pii et est consigné dans le journal d’audit.",
      "semantic": "Type sémantique",
      "semanticHelper": "Classificateur : {tag} · confiance {confidence}% · source : {source}",
      "semanticInferred": "inféré : {tag}",
      "unclassified": "Pas encore classifié."
    },
    "diff": {
      "count": "{count} modifications",
      "one": "1 modification",
      "regenerate": "Régénérer les pages",
      "revertAll": "Tout annuler",
      "revertOne": "Annuler {change}",
      "save": "Enregistrer les remplacements",
      "saved": "Remplacements enregistrés."
    },
    "empty": {
      "description": "Sélectionnez un élément dans l’arborescence du schéma pour remapper son libellé, son type, ses relations ou son masquage.",
      "title": "Choisissez une table ou une colonne"
    },
    "inspector": "Inspecteur",
    "loadFailed": "Impossible de charger le schéma de cette connexion.",
    "mode": {
      "design": "Conception",
      "diagram": "Diagramme",
      "remap": "Libellés et relations"
    },
    "modeLabel": "Mode d’édition",
    "noDesign": {
      "noPrivilege": "Le rôle de cette connexion ne peut ni créer ni modifier de tables. Accordez-lui des privilèges de schéma, ou connectez un rôle qui en dispose.",
      "readOnlyIntent": "Cette connexion a été configurée pour de l'analytique en lecture seule. Modifiez son intention dans les Paramètres pour modifier son schéma.",
      "readOnlyRole": "Cette connexion utilise un rôle en lecture seule ; Adminium ne peut donc pas modifier son schéma.",
      "schemaFile": "Cette connexion a été créée à partir d'un fichier de schéma ; il n'y a donc aucune base de données à modifier. Les libellés et les relations fonctionnent toujours."
    },
    "relations": {
      "accept": "Accepter",
      "accepted": "Acceptée",
      "add": "Ajouter une relation virtuelle",
      "addButton": "Ajouter la relation",
      "cardinality": "Cardinalité",
      "confidence": "inférée · {pct}%",
      "declared": "Clés étrangères déclarées",
      "fromColumn": "Colonne source",
      "fromPlaceholder": "customer_id",
      "inferred": "Relations inférées",
      "noColumns": "Aucune colonne correspondante",
      "noTables": "Aucune table correspondante",
      "noneDeclared": "Aucune clé étrangère déclarée ne touche cette table.",
      "noneInferred": "Rien d’inféré pour cette table.",
      "overrideBadge": "remplacement",
      "overrides": "Relations de remplacement (appliquées)",
      "suppress": "Écarter",
      "suppressed": "Écartée",
      "toColumn": "Colonne cible",
      "toTable": "Table cible"
    },
    "rules": {
      "fill": "Valeur de départ",
      "fillDb": "La base de données le remplit (un déclencheur)",
      "fillDefault": "Laisser faire la base de données",
      "fillHelp": "Ce qu’Adminium inscrit ici quand personne ne le remplit.",
      "fillImplicit": "Adminium le remplit automatiquement.",
      "fillLiteral": "Une valeur fixe",
      "fillNone": "Rien — laisser vide",
      "fillNow": "La date et l’heure actuelles",
      "fillText": "La valeur",
      "fillUser": "La personne connectée",
      "fillUuid": "Un nouvel identifiant unique",
      "format": "Format",
      "formatAny": "N’importe quoi",
      "formatEmail": "Une adresse e-mail",
      "formatPhone": "Un numéro de téléphone",
      "formatUrl": "Une adresse web",
      "help": "Elles s’appliquent partout où une ligne est écrite — formulaires, imports, automatisations et API —, pas seulement dans cette application.",
      "max": "Maximum",
      "maxLength": "Longueur maximale",
      "min": "Minimum",
      "minLength": "Longueur minimale",
      "onUpdate": "Le remplir à nouveau à chaque modification",
      "optionsFromDatabase": "Votre base de données fixe les valeurs autorisées de cette colonne. Modifiez-les dans Conception.",
      "optionsHelp": "Une par ligne. Laissez vide pour tout accepter.",
      "required": "Doit être renseigné",
      "requiredAlready": "Votre base de données exige déjà cette colonne.",
      "requiredHelp": "Le formulaire le demande, et une écriture sans lui est refusée.",
      "title": "Règles",
      "optionsAnything": "N’importe quoi",
      "optionsInline": "Ces valeurs",
      "optionsList": "Une liste",
      "optionsListHelp": "Les listes elles-mêmes se modifient dans Studio → Listes.",
      "optionsListLabel": "Liste",
      "optionsListUnavailable": "Les listes n’ont pas pu être lues.",
      "optionsMissingList": "{key} (absente de ce serveur)",
      "optionsPickList": "Choisir une liste…",
      "optionsSource": "Valeurs autorisées",
      "optionsSourceHelp": "Une liste s’écrit une fois dans Studio et sert à toutes les colonnes qui la nomment.",
      "optionsValues": "Les valeurs",
      "decided": {
        "title": "Décidé par Adminium",
        "help": "Adminium remplit ce champ à chaque écriture, et un point de terminaison public ne peut jamais laisser un visiteur le définir.",
        "copy": "Copié depuis {from} de la ligne vers laquelle pointe {via}",
        "copyAlways": "toujours, quoi que fournisse l’auteur",
        "copyDefault": "sauf si l’auteur fournit une valeur",
        "sequence": "Le numéro suivant dans l’ordre, à partir de {start}",
        "code": "Un code aléatoire comme {example}",
        "remove": "Supprimer cette règle",
        "rollup": "Le total de {sum} sur ses lignes dans {from}",
        "rollupTimes": "Le total de {sum} × {times} sur ses lignes dans {from}",
        "stampCreate": "Réglé sur {what} à la création de la ligne",
        "stampChange": "Réglé sur {what} quand {column} devient {values}",
        "stampNow": "l’heure",
        "stampUserName": "le nom de la personne qui le fait",
        "stampUserId": "l’identifiant de la personne qui le fait",
        "stampByOrigin": "« {public} » côté public, « {staff} » côté équipe",
        "rollupWhere": "en ne comptant que les lignes où {column} vaut {value}",
        "rollupBalance": "et tient {balance} = {of} − {minus} − ce total",
        "rollupCap": "Une écriture qui ferait passer le solde sous zéro est refusée.",
        "rollupCapUnless": "Une écriture qui ferait passer le solde sous zéro est refusée, sauf si {column} est activé pour la ligne.",
        "rollupLatest": "{of} de la ligne la plus récente de {from}, selon {by}",
        "rollupLatestRow": "et conserve la clé de cette ligne dans {row}",
        "stampToday": "la date",
        "stampClaim": "{column} de la personne connectée",
        "stampAddDays": "{date} plus {days} jours",
        "stampAddDaysColumn": "{date} plus les jours indiqués par {column}",
        "stampAddWorkingDays": "{from} plus {days} jours ouvrés",
        "stampHashOf": "une empreinte de la ligne",
        "stampFilled": "Défini sur {what} quand {column} est rempli pour la première fois",
        "sequenceGapless": "Le numéro suivant dans l’ordre, sans trou ni doublon",
        "sequenceScope": "compté séparément pour chaque {scope}",
        "formula": "Calculé à partir de {columns} à chaque écriture",
        "format": "Écrit sous la forme {example}, à partir du numéro de {from}",
        "scale": "Arrondi à {places} décimales",
        "scaleCurrency": "Arrondi aux décimales de sa devise",
        "stampByOriginOwn": "« {public} » côté public, et ce que choisit l’équipe côté équipe",
        "stampCopy": "la valeur de {column}",
        "normalizeEmail": "Enregistré sans espaces aux extrémités et en minuscules",
        "normalizeTrim": "Enregistré sans espaces au début ni à la fin",
        "states": "Ne change que par les étapes que ses règles permettent",
        "statesLock": "la ligne est verrouillée tant qu’elle est {states}",
        "priced": "Écrit par la règle de prix de {table} : calculé à chaque enregistrement, et défini par personne d’autre."
      },
      "venueLocal": "Une heure écrite ici sans fuseau est l’heure locale de l’établissement.",
      "fillFromCurrency": "La devise de la connexion",
      "fillFromSetting": "Un réglage : {setting}",
      "shape": {
        "setBy": "Défini par {addOn}",
        "confirmTitle": "Désactiver une règle définie par {addOn} ?",
        "numbers": "Des numéros peuvent se répéter ou manquer.",
        "totals": "Les totaux seront ce qui est saisi.",
        "edits": "Les factures envoyées pourront être modifiées.",
        "kept": "{addOn} cessera de remplir ce champ.",
        "confirmHelp": "Dès que vous la modifiez, la règle vous appartient : aucune mise à jour de l’app ou de l’add-on ne la rétablit.",
        "keep": "La garder",
        "switchOff": "La désactiver"
      },
      "bounds": {
        "notAfter": "Jamais après aujourd’hui",
        "notAfterColumn": "Jamais après {column}",
        "notAfterDays": "Au plus {days} jours après {column}",
        "notBefore": "Jamais avant {column}",
        "notBeforeNow": "Jamais avant maintenant, sur une nouvelle ligne"
      }
    },
    "saveFailed": "Échec de l’enregistrement : {message}",
    "subtitle": "{tables} tables · {applied} remplacements appliqués",
    "table": {
      "hierarchy": "Hiérarchie",
      "icon": "Icône",
      "iconPicker": "Icône de la table",
      "include": "Inclure dans l’application générée",
      "includeHelper": "Les tables exclues n’ont aucune page et disparaissent de la navigation.",
      "kind": "Nature",
      "labelHelper": "Inféré : {name}",
      "labelOverride": "Libellé d’affichage",
      "navGroup": "Groupe de navigation",
      "navGroupHelper": "Le placement dans la navigation est décidé par le générateur — un remplacement table.navGroup ne fait pas partie du vocabulaire v1.",
      "polymorphic": "Paires polymorphes",
      "role": "Rôle",
      "rows": "Estimation du nombre de lignes",
      "selfFk": "Auto-référence via {column}",
      "shape": "Forme de la table (classifiée)",
      "shapeHelper": "La classification est recalculée à chaque introspection ; les remplacements se superposent et survivent à la régénération.",
      "system": "Système",
      "unclassified": "Non classifiée"
    },
    "tabs": {
      "details": "Détails",
      "relations": "Relations"
    },
    "title": "Schéma",
    "toast": {
      "regenerateFailed": "Échec de la régénération",
      "regenerated": "{created} créées · {updated} mises à jour · {unchanged} inchangées",
      "regeneratedDetail": "Les pages que vous avez modifiées à la main sont préservées — seules les pages dont le generated_hash est intact ont été régénérées sur place.",
      "saved": "Remplacements de schéma enregistrés",
      "savedDetail": "Le schéma appliqué ci-dessous reflète vos modifications."
    },
    "tree": {
      "collapse": "Replier la table",
      "excluded": "Exclue",
      "expand": "Déplier la table",
      "label": "Schéma",
      "noMatches": "Aucune table ne correspond à votre recherche.",
      "search": "Rechercher des tables et des colonnes",
      "searchPlaceholder": "Rechercher des tables…",
      "unsaved": "Modification non enregistrée"
    },
    "unavailableBody": "Cette version n’inclut pas encore l’éditeur de remappage. Relancez la génération une fois qu’il sera disponible pour remapper les libellés, les types et les relations.",
    "unavailableTitle": "Éditeur de remappage du schéma indisponible"
  },
  "review": {
    "unavailableBody": "Cette version n’inclut pas encore l’écran de revue d’enrichissement. Il arrive avec le flux diff-et-application.",
    "unavailableTitle": "Écran de revue indisponible"
  },
  "settings": {
    "globalDefaultsNav": "Valeurs par défaut globales",
    "title": "Paramètres",
    "workspaceSection": "Serveur"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "Nom de l’assistant",
        "hint": "Affiché sur le bouton de demande et dans la fenêtre de l’assistant."
      },
      "rowData": {
        "label": "Autoriser {name} à lire les lignes des tables",
        "hint": "Quand c’est activé, {name} peut envoyer au fournisseur configuré les lignes que votre rôle peut lire — masquées, au plus 50 par requête, et listées sous « Sources lues ». Quand c’est désactivé, il travaille uniquement à partir des documents et du schéma."
      },
      "save": "Enregistrer",
      "saveFailed": "Impossible d’enregistrer les paramètres de l’assistant. Réessayez.",
      "saved": "Paramètres de l’assistant enregistrés",
      "subtitle": "Son nom ici, et ce qu’il peut lire.",
      "title": "Assistant"
    },
    "byo": {
      "body": "Studio peut générer un prompt autonome à partir de votre schéma. Exécutez-le dans Claude Code, ChatGPT ou l’outil de votre choix, puis collez le JSON renvoyé dans l’assistant de connexion. Même validation, même revue, même résultat que la voie directe.",
      "guarantee1": "Le prompt ne contient que votre schéma et des statistiques agrégées — jamais de données de lignes par défaut.",
      "guarantee2": "Aucun identifiant, URL d’instance ni justificatif n’y est intégré.",
      "guarantee3": "Les exécutions BYO ne font aucun appel réseau.",
      "guaranteeTitle": "Garantie sans télémétrie",
      "heading": "Pas de clé ? Utilisez votre propre outil IA",
      "headingRecommended": "Utilisez votre propre outil IA — aucune clé requise",
      "promptVersion": "Prompt {version}",
      "recommended": "Recommandé",
      "schemaVersion": "Schéma {version}",
      "subtitle": "L’aller-retour copier-coller — rien ne quitte cette machine."
    },
    "configure": {
      "heading": "Configurer {provider}"
    },
    "field": {
      "baseUrl": "URL de base",
      "baseUrlHelper": "La racine du point de terminaison qui sert /chat/completions.",
      "baseUrlOptional": "Laissez tel quel, sauf si Ollama tourne sur un autre hôte.",
      "key": "Clé API",
      "keyMask": "sk-…{last4}",
      "keyOptional": "Facultatif — certains points de terminaison n’exigent aucune clé.",
      "keyReplace": "Remplacer la clé",
      "keyStored": "Stockée chiffrée. Remplacez-la pour utiliser une autre clé.",
      "keyWriteOnly": "En écriture seule : une fois enregistrée, elle n’est jamais réaffichée.",
      "model": "Modèle",
      "modelFreeText": "Saisissez l’identifiant exact du modèle servi par votre point de terminaison.",
      "modelLive": "Chargé en direct depuis le fournisseur.",
      "modelLoading": "Chargement…",
      "modelPlaceholder": "Sélectionner un modèle…",
      "modelStatic": "Une liste éprouvée ; saisissez un identifiant personnalisé après l’enregistrement pour l’actualiser.",
      "noKeyBody": "Ollama tourne localement, donc rien ne quitte cette machine.",
      "noKeyRemoteBody": "Ceci est un modèle cloud d’Ollama : Ollama l’exécute sur ses propres serveurs, donc ce qui est donné au modèle quitte cette machine.",
      "noKeyTitle": "Aucune clé API requise"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "Blocs",
      "colDate": "Date",
      "colSource": "Source",
      "colStatus": "Statut",
      "connection": "Connexion",
      "directPath": "Directe",
      "empty": "Aucune exécution d’enrichissement pour l’instant. Enrichissez un schéma depuis l’assistant de connexion pour voir l’historique ici.",
      "errorBody": "Rechargez la page pour réessayer.",
      "errorTitle": "Impossible de charger les exécutions",
      "heading": "Historique des exécutions",
      "noConnections": "Connectez d’abord une base de données — les exécutions d’enrichissement sont enregistrées par connexion.",
      "openReview": "Ouvrir la revue de l’exécution du {date}",
      "subtitle": "Exécutions d’enrichissement passées. Ouvrez-en une pour revoir ses suggestions.",
      "tableLabel": "Exécutions d’enrichissement"
    },
    "provider": {
      "active": "Actif",
      "anthropic": {
        "desc": "Modèles Claude via l’API Anthropic.",
        "label": "Anthropic"
      },
      "heading": "Fournisseur IA",
      "networkDisabledBody": "Cet Adminium est configuré sans accès Internet sortant : il ne peut joindre aucune API de fournisseur. Utilisez l'aller-retour copier-coller ci-dessous — ni clé ni réseau requis.",
      "networkDisabledTitle": "Les fournisseurs IA directs sont désactivés sur cette installation",
      "ollama": {
        "desc": "Des modèles exécutés par votre propre Ollama — sans clé.",
        "label": "Ollama (local)"
      },
      "openai": {
        "desc": "Modèles GPT via l’API OpenAI.",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "Tout point de terminaison au format OpenAI — Groq, Together, vLLM, LM Studio.",
        "label": "Compatible OpenAI"
      },
      "requiresNetwork": "Nécessite Internet et une clé API",
      "subtitle": "Choisissez comment Adminium atteint un modèle pour enrichir votre schéma. Les clés sont stockées chiffrées et ne sont jamais réaffichées."
    },
    "runStatus": {
      "applied": "Appliqué",
      "awaitingResponse": "En attente de réponse",
      "discarded": "Abandonné",
      "draft": "Brouillon",
      "failed": "Échoué",
      "partiallyApplied": "Partiellement appliqué",
      "running": "En cours",
      "validated": "Validé"
    },
    "save": "Enregistrer le fournisseur",
    "saveFailed": "Impossible d’enregistrer le fournisseur IA. Réessayez.",
    "saved": "Fournisseur IA enregistré",
    "subtitle": "Connectez un modèle pour qu’Adminium suggère des libellés, des groupes, des relations et plus encore — toujours revus sous forme de diff avant toute application.",
    "test": "Tester la connexion",
    "testError": "Échec du test",
    "testErrorBody": "Impossible de joindre le fournisseur. Vérifiez la clé et l’URL de base.",
    "testHintDirty": "Enregistrez vos modifications avant de tester.",
    "testOk": "Connecté à {model} en {latency} ms",
    "testUnknownModel": "le fournisseur",
    "testing": "Test du fournisseur en cours…",
    "title": "Enrichissement par IA",
    "designer": {
      "title": "Adminium Designer",
      "lead": "Permet aux personnes qui en ont l’autorisation de décrire une application qu’un modèle écrit dans ce projet : tables, pages, écrans et, avec un oui à chaque fois, du code serveur. Chaque tour est consigné dans le journal d’audit.",
      "local": "Adminium Designer tourne sur cette machine (adminium design).",
      "switch": "Adminium Designer sur ce serveur",
      "switchLine": "Ce qu’il construit est servi à votre équipe comme n’importe quelle application : des écrans écrits par un modèle s’exécutent dans leurs navigateurs, avec ce que leurs rôles autorisent.",
      "notAllowed": "L’opérateur du serveur ne l’a pas autorisé. Il définit ADMINIUM_DESIGNER=live dans l’environnement du serveur.",
      "noProject": "Le Designer construit les applications dans un dossier de projet, et ce serveur fonctionne sans.",
      "diskNotKept": "Il a été désactivé : le dossier du projet n’est pas revenu après un redémarrage, ce que le Designer construit ici serait donc perdu. Placez le dossier sur un disque conservé.",
      "noBundler": "Le projet n’a pas esbuild, avec lequel le Designer construit les écrans. Installez-le dans le projet : npm install --save-dev esbuild",
      "notWritable": "Impossible d’écrire dans le dossier du projet.",
      "password": "Votre mot de passe, pour l’activer",
      "switchOn": "L’activer",
      "open": "Ouvrir le Designer",
      "failed": "L’interrupteur n’a pas pu être modifié."
    },
    "assistantTest": {
      "button": "Tester {name} avec ce modèle",
      "running": "On demande au modèle d’utiliser l’un des outils de {name}…",
      "ok": "Ce modèle peut faire fonctionner {name}. {rounds, plural, one {# tour} other {# tours}}, {latency} ms.",
      "format": "Ce modèle répond, mais pas de la manière dont {name} a besoin. Choisissez un autre modèle.",
      "noTool": "Ce modèle a répondu sans utiliser l’outil fourni. {name} devinerait au lieu de lire vos données. Choisissez un autre modèle.",
      "wrongValue": "Ce modèle a utilisé l’outil puis a rapporté autre chose. Choisissez un autre modèle.",
      "provider": "Le modèle n’a pas répondu : {message}",
      "error": "Le test n’a pas pu être exécuté. Réessayez.",
      "unreachable": "Rien ne répond à l’adresse du modèle. Vérifiez qu’il est lancé. ({message})",
      "noModel": "Le modèle est introuvable : son fournisseur ne l’a pas. Choisissez un autre modèle. ({message})"
    },
    "allowance": {
      "title": "Quota quotidien",
      "subtitle": "Ce qu’une personne peut utiliser de {name} en une journée.",
      "field": "Jetons qu’une personne peut utiliser par jour",
      "hint": "0 signifie aucune limite. La journée est comptée en UTC : elle repart donc pour tout le monde au même instant, à {time} chez vous.",
      "save": "Enregistrer",
      "saved": "Quota enregistré",
      "saveFailed": "Impossible d’enregistrer le quota. Réessayez.",
      "today": "Aujourd’hui",
      "person": "Personne",
      "questions": "Questions",
      "tokens": "Jetons",
      "empty": "Personne n’a utilisé {name} aujourd’hui.",
      "atLimit": "À la limite",
      "roles": "Rôles pouvant utiliser {name}",
      "rolesHint": "Défini dans les autorisations de chaque rôle.",
      "rolesNone": "Seul le Super Admin peut utiliser {name}."
    },
    "abilities": {
      "title": "Ce que {name} peut faire",
      "onlyRead": "{name} peut seulement lire.",
      "can": "{name} peut : {list}.",
      "cannot": "Impossible : {list}.",
      "verb": {
        "read": "lire",
        "create": "créer",
        "change": "modifier",
        "send": "envoyer",
        "delete": "supprimer"
      },
      "create": "Créer",
      "createWhat": "Ajouter une ligne, ou enregistrer un nouveau modèle, rapport ou une nouvelle règle. Vous confirmez chaque action.",
      "change": "Modifier",
      "changeWhat": "Modifier une ligne ou un document enregistré. Vous confirmez chaque action.",
      "send": "Envoyer",
      "sendWhat": "Envoyer un modèle d’e-mail existant à des personnes de ce serveur. Vous confirmez chaque envoi.",
      "delete": "Supprimer",
      "deleteWhat": "Supprimer une ligne ou un document. Vous confirmez chaque action.",
      "rows": "Lignes par confirmation",
      "rowsHint": "1 à {max}",
      "staffAddresses": "Sur les adresses du personnel de vos apps",
      "staffAddressesWhat": "Affiche le bouton de {name} sur les écrans du personnel d’une app, pour les personnes dont le rôle peut utiliser {name}. Un côté client ne l’a jamais.",
      "save": "Enregistrer",
      "saveFailed": "Impossible d’enregistrer. Réessayez.",
      "never": "{name} ne modifie jamais les autorisations, les personnes, les connexions, la structure de la base de données ni ces paramètres."
    },
    "voice": {
      "title": "Voix",
      "speak": "Parler à {name}",
      "speakProvider": "Ce qu’une personne dit est envoyé à votre fournisseur d’IA pour être transcrit. Rien n’est conservé.",
      "speakBrowser": "Votre fournisseur d’IA ne transcrit pas la parole : le navigateur de chaque personne s’en charge, là où il le peut. Rien n’est conservé.",
      "minutes": "Minutes de dictée par personne et par jour",
      "minutesHint": "0 signifie aucune limite",
      "save": "Enregistrer",
      "saveFailed": "Impossible d’enregistrer cela. Réessayez.",
      "aloud": "{name} lit ses réponses à voix haute",
      "aloudWhat": "Utilise les voix du navigateur. Chaque personne l’active pour elle-même."
    },
    "pictures": {
      "saveFailed": "Impossible d’enregistrer cela. Réessayez.",
      "perDay": "Images qu’une personne peut créer par jour",
      "perDayAll": "Images que tout le monde ensemble peut créer par jour",
      "perTurn": "Images qu’un tour de chat du Designer peut créer",
      "title": "Images créées par IA",
      "what": "Chaque image créée par le Designer est facturée sur le compte de la clé utilisée pour la créer. Le service se choisit dans la fenêtre Images du Designer.",
      "zero": "0 désactive la création d’images",
      "save": "Enregistrer"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "Parcourez, installez et connectez des modules — blocs supplémentaires, packs de données et intégrations — ou téléversez-en un vous-même.",
      "cta": "Ouvrir les modules",
      "heading": "Modules"
    },
    "aiCard": {
      "body": "Configurez un fournisseur IA (ou l’aller-retour copier-coller) pour enrichir libellés, groupes et relations.",
      "cta": "Ouvrir les réglages IA",
      "heading": "Enrichissement par IA"
    },
    "apiCard": {
      "api": {
        "helper": "Sert les points de terminaison auxquels vos clés sont limitées. Désactivée, plus aucune clé ne fonctionne, immédiatement ; rien n’est supprimé.",
        "label": "API publique"
      },
      "docs": {
        "helper": "Une page publique à l’adresse /api-docs qui liste, pour toute personne pouvant joindre ce serveur, les points de terminaison que vos clés actives peuvent appeler — y compris ceux réservés au personnel — avec leurs chemins, leurs méthodes et leurs noms de colonnes. Elle n’affiche ni données ni clés.",
        "label": "Page de documentation de l’API"
      },
      "failed": "L’interrupteur n’a pas changé. Réessayez.",
      "heading": "API publique",
      "notRegistered": {
        "body": "Définissez ADMINIUM_PUBLIC_API_ORIGINS et redémarrez. D’ici là, ces interrupteurs ne changent rien.",
        "title": "Non activée sur ce serveur"
      }
    },
    "danger": {
      "deleteCta": "Supprimer la connexion",
      "deleteDesc": "Supprime la connexion et les pages générées. Votre base de données n’est pas touchée. Irréversible.",
      "empty": "Rien à supprimer — aucune connexion pour l’instant.",
      "heading": "Zone de danger",
      "subtitle": "Actions irréversibles."
    },
    "defaultsCard": {
      "body": "Le thème, la couleur d’accent, la densité et la langue de tout le serveur se trouvent dans les valeurs par défaut globales.",
      "cta": "Ouvrir les valeurs par défaut globales",
      "heading": "Valeurs par défaut d’apparence et de langue"
    },
    "email": {
      "attachmentCap": {
        "error": "Entre {min, number} et {max, number} Mo.",
        "helper": "La taille maximale des pièces jointes d’un même message.",
        "label": "Limite des pièces jointes (Mo)"
      },
      "from": {
        "error": "Saisissez une adresse e-mail.",
        "helper": "Une adresse seule, ou un nom d’affichage devant.",
        "label": "Adresse d’expéditeur"
      },
      "heading": "E-mail (SMTP)",
      "host": {
        "error": "Un nom d’hôte ou une adresse IP uniquement — sans schéma, port ni identifiants.",
        "label": "Hôte SMTP"
      },
      "linkOrigin": {
        "error": "Saisissez une adresse comme https://admin.example.com, sans chemin.",
        "helper": "Les liens de réinitialisation du mot de passe et d’invitation ouvrent cette adresse. Si elle est vide, Adminium la reprend du prochain administrateur qui se connecte ou enregistre une modification, sauf s’il passe par localhost.",
        "label": "Adresse des liens dans les e-mails",
        "operator": "L’opérateur du serveur a fixé cette adresse. Les liens de réinitialisation du mot de passe et d’invitation l’ouvrent toujours."
      },
      "pass": {
        "error": "Ce nom d’utilisateur exige un mot de passe.",
        "helper": "Chiffré au stockage et jamais réaffiché. Laissez vide pour conserver l’actuel.",
        "label": "Mot de passe"
      },
      "port": {
        "error": "Entre {min, number} et {max, number}.",
        "label": "Port"
      },
      "remove": "Supprimer le serveur de messagerie",
      "review": {
        "password": "Remplacé",
        "removed": "Supprimé"
      },
      "secure": {
        "helper": "Activé pour le port 465. Désactivé démarre en clair puis passe à STARTTLS, ce qu’attend le port 587.",
        "label": "TLS implicite"
      },
      "senders": {
        "add": "Ajouter un expéditeur",
        "address": "Adresse",
        "error": "Saisissez une adresse e-mail.",
        "heading": "Expéditeurs",
        "helper": "Adresses depuis lesquelles un e-mail peut être envoyé. L’adresse d’expédition SMTP est toujours disponible.",
        "implicit": "Adresse d’expédition SMTP",
        "name": "Nom affiché",
        "remove": "Retirer l’expéditeur",
        "review": "Expéditeurs"
      },
      "unconfigured": "Aucun serveur de messagerie n’est configuré, donc Adminium ne peut envoyer ni réinitialisation de mot de passe, ni invitation, ni rapport planifié.",
      "user": {
        "helper": "Laissez vide si le relais ne demande pas d’authentification.",
        "label": "Nom d’utilisateur"
      },
      "relay": {
        "title": "Les e-mails sont envoyés par le service de messagerie de l’opérateur",
        "from": "Adresse d’expédition",
        "fromLine": "{from}, les réponses vont à {replyTo}",
        "noRelay": "L’opérateur n’a pas configuré de service de messagerie pour cette installation : aucun e-mail n’est envoyé.",
        "use": "Utilisation du jour",
        "useLine": "{today, number} e-mails sur {perDay, number} aujourd’hui · {hour, number} sur {perHour, number} cette heure-ci",
        "people": "{people, number} personnes sur {max, number} contactées aujourd’hui",
        "dayBar": "E-mails aujourd’hui",
        "hourBar": "E-mails cette heure-ci",
        "limitDay": "Limite quotidienne d’e-mails atteinte. {count, plural, one {# e-mail attend et part demain.} other {# e-mails attendent et partent demain.}}",
        "limitDayOnly": "Limite quotidienne d’e-mails atteinte.",
        "limitHour": "Limite horaire d’e-mails atteinte. {count, plural, one {# e-mail attend et part à {time}.} other {# e-mails attendent et partent à partir de {time}.}}",
        "limitHourOnly": "Limite horaire d’e-mails atteinte.",
        "limitPeople": "La limite du jour de {max, number} personnes est atteinte. Les e-mails à une nouvelle personne attendent demain.",
        "limitBounces": "L’envoi est suspendu jusqu’à demain : trop d’e-mails ont été rejetés ou signalés comme spam aujourd’hui.",
        "waiting": "{count, plural, one {# e-mail attend et part à {time}.} other {# e-mails attendent ; le premier part à {time}.}}",
        "open": "Ouvrir la boîte d’envoi",
        "outboxTitle": "E-mails en attente",
        "outboxHelp": "Ils partent d’eux-mêmes dès que les limites d’e-mails le permettent. Rien ne peut être modifié ici.",
        "to": "À",
        "subject": "Objet",
        "queued": "Mis en file",
        "goesOut": "Part le",
        "empty": "Aucun e-mail en attente.",
        "failed": "Impossible de charger les e-mails en attente.",
        "close": "Fermer",
        "operatorTitle": "Les e-mails passent pour l’instant par le service de messagerie de l’opérateur",
        "operatorUseLine": "{today, number} e-mails sur {perDay, number} aujourd’hui",
        "operatorOwn": "Les réinitialisations de mot de passe, invitations et autres e-mails de compte ne sont pas comptés. Ajoutez votre propre serveur de messagerie ci-dessous et tous les e-mails passeront par lui, sans limite quotidienne."
      },
      "microsoft": {
        "title": "Microsoft 365 modifie la connexion par mot de passe pour l’e-mail",
        "body": "Ce serveur se connecte à Microsoft 365 avec un mot de passe pour envoyer des e-mails. Microsoft prévoit de désactiver cette méthode par défaut fin décembre 2026 et n’a pas encore précisé le jour exact. Une fois désactivée, Adminium n’enverra plus d’e-mails, y compris les réinitialisations de mot de passe et les reçus.",
        "options": "Ce que vous pouvez faire dès aujourd’hui : votre administrateur Microsoft 365 peut laisser SMTP AUTH activé pour cette boîte aux lettres pour le moment, ou vous pouvez passer à un autre relais de messagerie dans les champs ci-dessous. Microsoft indique qu’il annoncera une date de retrait définitive au second semestre 2027.",
        "guide": "Comment s’y préparer"
      }
    },
    "identity": {
      "appName": {
        "error": "Saisissez un nom de 60 caractères maximum.",
        "helper": "Affiché dans la barre latérale, le titre du navigateur et les e-mails.",
        "label": "Nom de l’application"
      },
      "heading": "Identité du serveur",
      "logo": {
        "badType": "Choisissez une image PNG, JPEG, WebP, GIF ou SVG.",
        "drop": "Déposez une image ici",
        "helper": "PNG, JPEG, WebP, GIF ou SVG, jusqu’à 1 Mo. Remplace la marque intégrée partout.",
        "label": "Logo",
        "remove": "Supprimer",
        "removed": "Logo supprimé",
        "replace": "Remplacer le logo",
        "tooLarge": "Cette image dépasse 1 Mo.",
        "undo": "Annuler",
        "upload": "Importer un logo",
        "uploaded": "Logo mis à jour"
      },
      "showVersion": {
        "helper": "Le numéro de build à côté du logo. Désactivé, il masque votre version.",
        "label": "Version dans la barre latérale"
      }
    },
    "pagesCard": {
      "body": "Ajoutez, modifiez et supprimez des pages, changez leur contenu et réordonnez la barre latérale.",
      "cta": "Gérer les pages",
      "heading": "Pages"
    },
    "projectCard": {
      "body": "Le dossier de projet que ce serveur exécute : ses hooks, ses actions et ses fichiers de pages.",
      "cta": "Ouvrir le projet",
      "heading": "Projet"
    },
    "publicApiCard": {
      "body": "Créez des points de terminaison et les clés autorisées à les appeler.",
      "cta": "Ouvrir les clés API",
      "heading": "Clés API"
    },
    "review": {
      "cancel": "Annuler",
      "change": "{before} → {after}",
      "close": "Fermer",
      "confirm": "Enregistrer les modifications",
      "hidden": "Masqué",
      "off": "Désactivé",
      "on": "Activé",
      "shown": "Affiché",
      "subtitle": "Vérifiez vos modifications avant d’enregistrer.",
      "title": "Enregistrer les paramètres du serveur"
    },
    "save": "Enregistrer les modifications",
    "saveFailed": "Impossible d’enregistrer les paramètres du serveur. Réessayez.",
    "saved": "Paramètres du serveur mis à jour",
    "security": {
      "allowSignup": {
        "desc": "N’importe qui peut créer un compte — désactivé, le serveur reste sur invitation uniquement.",
        "label": "Autoriser l’auto-inscription"
      },
      "heading": "Sécurité",
      "passwordMin": {
        "error": "Entre {min, number} et {max, number} caractères.",
        "label": "Longueur minimale du mot de passe"
      },
      "require2fa": {
        "desc": "Chaque membre doit activer la 2FA pour se connecter.",
        "label": "Exiger l’authentification à deux facteurs",
        "note": "Indicatif, pas bloquant : les membres sans 2FA sont dirigés vers sa configuration et ne peuvent plus la désactiver, mais leur connexion n’est jamais bloquée, et les clés API ne sont pas concernées."
      },
      "sessionTtl": {
        "error": "Entre {min, number} et {max, number} heures.",
        "label": "Durée de session (heures)"
      }
    },
    "storageCard": {
      "body": "Choisissez où vivent les fichiers téléversés, les exports et les autres octets stockés — ce serveur, un bucket ou votre propre serveur.",
      "cta": "Ouvrir le stockage",
      "heading": "Stockage"
    },
    "subtitle": "Identité, sécurité et actions destructrices pour ce serveur.",
    "superAdminOnly": "Seul un super administrateur peut modifier l’identité et les paramètres de sécurité du serveur.",
    "superAdminOnlyTitle": "Super administrateur requis",
    "title": "Paramètres du serveur",
    "translationsCard": {
      "body": "Reformulez n’importe quel texte d’Adminium, choisissez les langues proposées et ajoutez les vôtres.",
      "cta": "Ouvrir les traductions",
      "heading": "Langues et traductions"
    },
    "listsCard": {
      "body": "Les réponses qu’accepte une colonne — pays, étapes, services — nommées une fois et utilisables partout.",
      "cta": "Ouvrir les listes",
      "heading": "Listes"
    },
    "documentsCard": {
      "heading": "Mappages de documents",
      "body": "Indiquez de quelle table une facture, un reçu ou un relevé est généré, ce qui le déclenche et à qui il est envoyé par e-mail.",
      "cta": "Ouvrir les mappages de documents"
    },
    "mapsCard": {
      "heading": "Cartes",
      "body": "Si les cartes sont affichées, quels serveurs sont interrogés et ce que chacun apprend.",
      "cta": "Ouvrir les cartes"
    },
    "paymentsCard": {
      "heading": "Paiements",
      "body": "Laissez vos clients régler ce qu’ils doivent : liens de paiement, page de paiement, Stripe et PayPal, et moyens de paiement manuels.",
      "cta": "Ouvrir les paiements"
    },
    "localDatabases": {
      "heading": "Connexions",
      "subtitle": "Les bases de données que cette installation lit et écrit.",
      "label": "Autoriser les bases de données sur ce serveur",
      "help": "Permet aux connexions d’atteindre des bases de données qui tournent sur ce même serveur, comme {example}. Uniquement pour les bases de données que vous avez installées ici.",
      "alwaysHere": "Ce serveur atteint déjà les bases de données de cette machine : cet interrupteur ne change donc rien ici.",
      "lockedHosts": "L’opérateur n’autorise que ces hôtes :",
      "lockedNone": "L’opérateur n’autorise aucune base de données sur ce serveur.",
      "turnedOn": "Activé par {name}, le {date}",
      "password": "Votre mot de passe, pour l’activer",
      "switchOn": "L’activer",
      "wrongPassword": "Ce n’est pas votre mot de passe.",
      "lockedRefused": "L’opérateur du serveur a verrouillé ce réglage.",
      "failed": "L’interrupteur n’a pas pu être modifié. Réessayez."
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://utilisateur:motdepasse@hote:5432/base — mysql:// et sqlite: fonctionnent aussi.",
      "incomplete": "Ajoutez l’hôte et la base, p. ex. postgres://user@host:5432/db",
      "invalidScheme": "Schéma non reconnu — attendu : postgres://, mysql://, mariadb:// ou sqlite:",
      "label": "Chaîne de connexion",
      "quickFill": "Remplissage rapide :"
    },
    "engine": {
      "label": "Moteur de base de données",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "Base de données",
      "host": "Hôte",
      "password": "Mot de passe",
      "port": "Port",
      "preview": "Aperçu de la chaîne de connexion :",
      "ssl": "Mode SSL",
      "user": "Utilisateur"
    },
    "file": {
      "columns": "colonnes",
      "detectedAs": "Détecté : {format}",
      "dropHint": "SQL DDL / pg_dump, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, modèles Django, Adminium JSON",
      "dropTitle": "Déposez votre fichier de schéma ici, ou parcourez",
      "errorTitle": "Impossible d’analyser le fichier",
      "moreWarnings": "+{count} avertissements supplémentaires — la liste complète apparaît à l’étape d’analyse.",
      "parseFailed": "Nous n’avons pas pu analyser ce fichier. Si la détection automatique s’est trompée, choisissez le format explicitement et réessayez.",
      "parsing": "Lecture du fichier de schéma téléversé…",
      "pitch": "Aucune connexion à la base requise — nous analysons votre fichier de schéma et construisons les mêmes tableaux de bord.",
      "requestFailed": "Échec du téléversement — vérifiez votre connexion et réessayez.",
      "tables": "tables",
      "unsupported": "Format non reconnu — SQL DDL, Prisma, Drizzle, TypeORM, Sequelize, Rails schema.rb, modèles Django et Adminium JSON sont pris en charge. Choisissez-en un explicitement et réessayez.",
      "warnings": "avertissements"
    },
    "format": {
      "auto": "Détection automatique",
      "django": "models.py Django",
      "drizzle": "Drizzle ORM",
      "helper": "Laissez la détection automatique, sauf si elle se trompe.",
      "json": "JSON Adminium",
      "label": "Format du schéma",
      "prisma": "Schéma Prisma",
      "rails": "schema.rb Rails",
      "sequelize": "Modèles Sequelize",
      "sql": "DDL SQL / pg_dump",
      "typeorm": "Entités TypeORM"
    },
    "mode": {
      "dsn": "Chaîne de connexion",
      "fields": "Champs individuels",
      "file": "Fichier de schéma"
    },
    "modeLabel": "Mode de saisie de la source",
    "name": "Nom de la connexion",
    "namePlaceholder": "Postgres de production",
    "readOnlyRole": {
      "body": "Lors de la configuration, Adminium ne lit que les métadonnées du schéma — jamais vos lignes. Nous recommandons un utilisateur dédié avec des droits SELECT uniquement ; vous choisirez où Adminium conserve ses propres tables à l’étape de stockage des métadonnées.",
      "title": "Utilisez un rôle en lecture seule"
    },
    "sqlite": {
      "file": "Chemin du fichier de base de données",
      "helper": "SQLite est un fichier, pas un serveur — indiquez le chemin absolu sur la machine qui exécute Adminium."
    },
    "subtitle": "Pointez Adminium vers une base de données et nous générerons un tableau de bord d’administration à partir de son schéma.",
    "title": "Connectez votre base de données"
  },
  "storage": {
    "actionFailed": "Cela n’a pas fonctionné",
    "add": "Ajouter une destination",
    "availableOnDisk": "{size} disponibles sur ce disque",
    "default": "Par défaut",
    "defaultBlockedByDisabled": "Une destination désactivée ne peut pas être la destination par défaut. Activez-la d’abord.",
    "delete": {
      "blockedBody": "{name} contient encore {count, plural, one {# fichier} other {# fichiers}}. Déplacez-les d’abord vers une autre destination, puis supprimez-la.",
      "blockedTitle": "Cette destination contient encore des fichiers",
      "body": "Adminium oublie {name} et ses identifiants. Rien de ce qui y est stocké n’est touché — le bucket ou le serveur vous appartient, et des fichiers encore enregistrés sur cette destination feront échouer la suppression.",
      "confirm": "Supprimer la destination",
      "title": "Supprimer cette destination"
    },
    "deleteButton": "Supprimer",
    "disable": "Désactiver",
    "disabled": "Désactivée",
    "driver": {
      "local": "Un chemin sur cette machine",
      "s3": "Bucket compatible S3",
      "webdav": "Serveur WebDAV"
    },
    "edit": "Modifier",
    "editor": {
      "createTitle": "Ajouter une destination",
      "editTitle": "Modifier la destination",
      "subtitle": "Adminium lit et écrit à travers cette destination en votre nom ; c’est une infrastructure que vous contrôlez."
    },
    "enable": "Activer",
    "field": {
      "accessKeyId": "Identifiant de clé d’accès",
      "bucket": "Bucket",
      "driver": "Type",
      "driverLocked": "Changer le type d’une destination qui contient déjà des fichiers rendrait ces fichiers inaccessibles.",
      "endpoint": "Point de terminaison",
      "endpointDerived": "Laissez vide pour AWS lui-même — le point de terminaison découle de la région.",
      "name": "Nom",
      "namePlaceholder": "Bucket des téléversements",
      "password": "Mot de passe",
      "pathStyle": "Adressage par chemin",
      "pathStyleToggle": "Adresser le bucket comme un chemin plutôt que comme un nom d’hôte",
      "prefix": "Préfixe",
      "prefixHelper": "Un dossier à l’intérieur de la destination. Deux destinations sur un même bucket qui ne diffèrent que par ce champ partagent le bucket sans partager d’espace de noms.",
      "preset": "Fournisseur",
      "presetHelper": "Renseigne le point de terminaison, la région et le style d’adressage. Ce que le fournisseur ne peut pas savoir de votre compte reste vide, à vous de le saisir.",
      "publicBaseUrl": "URL de base publique",
      "publicBaseUrlHelper": "Facultatif. L’endroit où ces objets sont lisibles sans Adminium — un CDN devant un bucket public. Utilisé uniquement lorsqu’une colonne stocke un lien.",
      "region": "Région",
      "root": "Répertoire",
      "rootHelper": "Un chemin absolu dans lequel ce serveur peut écrire — un volume monté ou un partage réseau. Pas le répertoire par défaut, qui figure déjà en première ligne de la liste.",
      "secretAccessKey": "Clé d’accès secrète",
      "secretKept": "Une clé est enregistrée. Laissez les deux champs vides pour la conserver ; remplissez-les tous les deux pour la remplacer.",
      "url": "URL de la collection",
      "urlHelper": "La collection dans laquelle Adminium écrit, telle que votre serveur la publie.",
      "username": "Nom d’utilisateur"
    },
    "fileCount": "{count, plural, one {# fichier} other {# fichiers}}",
    "kind": {
      "archive": "Lots archivés du journal d’audit",
      "branding": "Le logo du serveur",
      "export": "Fichiers issus des exports de données",
      "import": "CSV téléversés et leurs rapports d’erreurs",
      "schema": "Fichiers de schéma importés",
      "upload": "Fichiers conservés avec les fiches"
    },
    "list": {
      "subtitle": "Les nouveaux fichiers vont vers la destination par défaut. Les fichiers existants restent où ils sont tant que vous ne les déplacez pas.",
      "title": "Destinations"
    },
    "loadFailed": {
      "forbidden": "Changer l’endroit où les fichiers sont stockés requiert l’autorisation « Gérer le stockage ». Demandez à un administrateur de l’attribuer à l’un de vos rôles.",
      "title": "Impossible de charger les destinations"
    },
    "localDisk": "Le disque de ce serveur",
    "move": {
      "from": "Depuis",
      "kinds": "Limiter à",
      "kindsHelp": "Ne cochez rien pour tous les déplacer. Les téléversements sont les fichiers que les gens joignent ; le reste, ce sont les artefacts produits par Adminium.",
      "open": "Déplacer des fichiers…",
      "start": "Démarrer le déplacement",
      "startedBody": "Il s’exécute en arrière-plan sous la tâche {jobId} et se poursuit même si vous quittez cette page. Les compteurs ci-dessous évoluent à mesure que les fichiers arrivent — rechargez la page pour les voir.",
      "startedTitle": "Le déplacement a commencé",
      "subtitle": "Copie tous les fichiers d’une destination vers une autre, puis oublie l’ancienne copie. Les téléchargements continuent de fonctionner pendant toute l’opération.",
      "title": "Déplacer des fichiers",
      "to": "Vers"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO ou un autre serveur compatible S3",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "Enregistrer la destination",
    "secret": {
      "partialBody": "Remplissez les deux champs pour remplacer les identifiants enregistrés, ou videz-les tous les deux pour les conserver. N’en enregistrer qu’un seul conserverait discrètement les anciens.",
      "partialTitle": "Des identifiants à moitié saisis n’en sont pas"
    },
    "setDefault": "Définir par défaut",
    "status": {
      "error": "Injoignable",
      "ok": "Joignable",
      "untested": "Non testée"
    },
    "subtitle": "L’endroit où cette instance conserve les fichiers téléversés, les exports et les autres octets stockés.",
    "test": {
      "button": "Tester",
      "failed": "Impossible de joindre cette destination",
      "ok": "Atteinte en {ms} ms",
      "unreachable": "Le test n’a pas pu être exécuté"
    },
    "title": "Stockage",
    "usedBytes": "{size} utilisés"
  },
  "tables": {
    "emptyBody": "Cette base de données n’a pas encore de tables. Vous pouvez tout de même continuer — une fois les tables créées, utilisez « Réintrospecter » sur cette connexion pour les importer.",
    "emptyFileBody": "Ce fichier de schéma ne définit aucune table. Revenez en arrière pour importer un autre fichier, ou continuez quand même.",
    "emptyFilter": "Aucune table ne correspond à votre filtre.",
    "emptyTitle": "Aucune table trouvée",
    "highVolume": "gros volume",
    "highVolumeNote": "Les tables de plus de 100 000 lignes démarrent décochées — les tables techniques ont rarement leur place dans un tableau de bord.",
    "importNoCounts": "Les fichiers de schéma ne contiennent pas de nombres de lignes — la colonne affiche — tant qu’aucune base réelle n’est connectée.",
    "joinHidden": "{count} tables de jointure/système sont masquées d’avance — elles alimentent toujours les relations plusieurs-à-plusieurs.",
    "listLabel": "Tables incluables",
    "pii": "PII",
    "search": "Filtrer les tables…",
    "subtitle": "Choisissez lesquelles inclure. Vous pourrez en changer à tout moment.",
    "title": "Choisissez vos tables"
  },
  "test": {
    "errorTitle": "Échec de la connexion",
    "hint": {
      "auth": "Échec de l’authentification — vérifiez le nom d’utilisateur et le mot de passe dans votre DSN.",
      "hostUnreachable": "Hôte injoignable — vérifiez le nom d’hôte et le port, et que la base accepte les connexions depuis cette machine (ajoutez nos IP à la liste d’autorisation).",
      "metaPlacement": "Cette source ne peut pas héberger les tables méta d’Adminium — continuez avec une base méta séparée.",
      "permission": "Le rôle s’est connecté mais n’a pas les droits de lecture du schéma — accordez USAGE sur le schéma à votre rôle d’introspection.",
      "timeout": "La base n’a pas répondu à temps — vérifiez le chemin réseau et la charge, puis réessayez.",
      "tls": "Échec de la négociation TLS — essayez sslmode=require, ou téléversez le certificat CA attendu par votre serveur.",
      "unknown": "Échec de la connexion — vérifiez la DSN et réessayez."
    },
    "log": {
      "connectFailed": "Échec de la connexion.",
      "connected": "Connecté ({latency} ms) · introspection en lecture seule",
      "connecting": "Établissement d’une connexion sécurisée…",
      "detected": "{tables} tables · {columns} colonnes détectées",
      "found": "{tables} tables · {columns} colonnes trouvées",
      "jobFailed": "Échec de l’introspection.",
      "mapping": "Correspondance des types de colonnes → widgets de saisie",
      "moreWarnings": "+{count} avertissements du parseur supplémentaires",
      "networkFailed": "Échec de la requête — vérifiez votre connexion et réessayez.",
      "parsingFile": "Analyse de {file}…",
      "piiDone": "Analyse PII terminée — {count} colonnes masquées par défaut",
      "piiDoneUnknown": "Analyse PII terminée",
      "piiScan": "Recherche de colonnes PII…",
      "readingFile": "Lecture du fichier de schéma téléversé…",
      "readingSchema": "Lecture du schéma : public",
      "ready": "Prêt",
      "relations": "Détection des relations…",
      "handoff": "Connecté via Supabase · lecture seule du schéma"
    },
    "logLabel": "Journal d’introspection",
    "retry": "Réessayer",
    "subtitle": "Introspection des tables, colonnes et relations. Cela prend quelques secondes.",
    "title": "Analyse de votre schéma",
    "trust": "Nous ne faisons que lire votre schéma et vos données. Rien n’est modifié."
  },
  "title": "Studio",
  "wizard": {
    "back": "Retour",
    "bridgeAppliedBody": "Transmise depuis adminium.dev par votre navigateur — elle est allée directement à cette machine et n’a jamais été téléversée. Vérifiez-la ci-dessous, puis continuez.",
    "bridgeAppliedTitle": "Chaîne de connexion reçue",
    "bridgeFailedBody": "Il a déjà été utilisé ou a expiré. Collez plutôt votre chaîne de connexion ci-dessous.",
    "bridgeFailedTitle": "Ce transfert n’a pas pu être utilisé",
    "continue": "Continuer",
    "persistFailed": "Impossible d’enregistrer votre sélection de tables — réessayez.",
    "persistFailedTitle": "Échec de l’enregistrement",
    "progress": "Progression de la configuration",
    "startOver": {
      "action": "Recommencer",
      "body": "Tout ce qui a été saisi ici est effacé et l’assistant revient à la première étape.",
      "bodyCreated": "Tout ce qui a été saisi ici est effacé et l’assistant revient à la première étape. La connexion déjà créée par Adminium n’est pas supprimée — elle reste dans « Connexions de données ».",
      "confirm": "Recommencer",
      "keep": "Continuer",
      "title": "Recommencer cet assistant ?"
    },
    "step": {
      "enrich": "Enrichir",
      "generate": "Générer",
      "intent": "Intention",
      "meta": "Stockage méta",
      "source": "Source",
      "tables": "Tables",
      "test": "Analyser",
      "finish": "Terminer"
    },
    "title": "Nouvelle connexion"
  },
  "lists": {
    "addValue": "Ajouter une valeur",
    "andMore": "et {count} de plus",
    "builtin": "Intégrée",
    "builtinCount": "{count} valeurs",
    "builtinSubtitle": "Une liste fournie par Adminium. Elle est la même sur chaque serveur, et ses noms s’affichent dans la langue de chaque personne.",
    "cancel": "Annuler",
    "close": "Fermer",
    "copiedFrom": "une copie de {key}",
    "copyTitle": "Une copie de {name}",
    "create": "Créer la liste",
    "delete": "Supprimer",
    "deleteBody": "La liste disparaît. Les valeurs déjà enregistrées dans vos lignes restent exactement telles quelles — une liste dit ce qu’un formulaire propose, pas ce qu’une colonne contient.",
    "deleteTitle": "Supprimer {name} ?",
    "edit": "Modifier",
    "editSubtitle": "Les réponses qu’accepte une colonne liée à cette liste, dans l’ordre où un formulaire les propose.",
    "editTitle": "Modifier {name}",
    "emptyBody": "Une liste est un ensemble de réponses qu’accepte une colonne.",
    "emptyTitle": "Aucune liste pour l’instant",
    "errorUnknown": "Cela n’a pas fonctionné. Réessayez.",
    "inUseBody": "Retirez-la d’abord de {columns}.",
    "inUseNone": "Retirez-la d’abord des colonnes qui l’utilisent.",
    "inUseTitle": "{name} est utilisée par une colonne",
    "issueBlank": "Une des valeurs est vide. Remplissez-la ou supprimez la ligne.",
    "issueDuplicate": "« {value} » figure deux fois dans la liste.",
    "issueEmpty": "Une liste a besoin d’au moins une valeur.",
    "issueName": "Donnez un nom à la liste.",
    "key": "Clé",
    "keyFixed": "Les règles appellent cette liste",
    "keyHelper": "Le nom que les règles et les fichiers du projet donnent à cette liste. Il ne peut plus changer ensuite.",
    "labelAt": "Libellé {n}",
    "labelPlaceholder": "Ce que les gens lisent",
    "makeCopy": "Faire une copie modifiable",
    "moveDown": "Descendre {value}",
    "moveUp": "Monter {value}",
    "name": "Nom",
    "namePlaceholder": "Services",
    "new": "Nouvelle liste",
    "removeValue": "Retirer {value}",
    "save": "Enregistrer les modifications",
    "storeLabel": "Enregistrer le libellé à la place",
    "storeLabelHelp": "Une copie enregistre le code, par exemple DE. « Enregistrer le libellé à la place » enregistre son nom ici, par exemple Allemagne — dans la langue de ce serveur, à partir de maintenant.",
    "subtitle": "Les réponses qu’accepte une colonne, nommées une fois et utilisables partout.",
    "title": "Listes",
    "valueAt": "Valeur {n}",
    "valueCount": "{count} valeurs",
    "values": "Valeurs",
    "view": "Voir"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "Copiez-la maintenant — vous ne pourrez plus la voir ensuite. Limitée à {summary}.",
      "bodyRevealable": "Copiez-la maintenant — vous pourrez l’afficher de nouveau depuis la liste ci-dessous. Limitée à {summary}.",
      "copied": "Copié",
      "copy": "Copier",
      "titleNamed": "{name} créée"
    },
    "builder": {
      "auth": {
        "anon": "Anon",
        "authenticated": "Authentifié",
        "label": "Authentification requise",
        "service": "Rôle de service"
      },
      "cancel": "Annuler",
      "columns": {
        "all": "Toutes",
        "label": "Colonnes exposées",
        "none": "Aucune"
      },
      "create": "Créer le point de terminaison",
      "delete": "Supprimer le point de terminaison",
      "deleteRefused": "{count, plural, one {# clé utilise encore} other {# clés utilisent encore}} ce point de terminaison : {names}.",
      "filters": {
        "add": "Ajouter",
        "empty": "Aucun filtre — chaque ligne de la source est accessible.",
        "label": "Filtres par défaut",
        "remove": "Retirer le filtre",
        "value": "valeur"
      },
      "footer": {
        "applyFirst": "Appliquez ou annulez d’abord la définition modifiée."
      },
      "methodUnsupported": "Cette source ne peut pas prendre en charge {method} : elle n’a pas de clé primaire.",
      "methods": "Méthodes",
      "op": {
        "between": "entre",
        "eq": "égal à",
        "gt": "supérieur à",
        "gte": "au moins",
        "ilike": "contient (sans tenir compte de la casse)",
        "in": "dans la liste",
        "is_null": "est vide",
        "like": "contient",
        "lt": "inférieur à",
        "lte": "au plus",
        "neq": "différent de",
        "not_null": "n’est pas vide",
        "today": "est aujourd’hui",
        "fromToday": "à partir d’aujourd’hui"
      },
      "paging": {
        "asc": "Croiss.",
        "defaultLimit": "Limite par défaut",
        "desc": "Décroiss.",
        "label": "Pagination et tri",
        "maxLimit": "Limite maximale",
        "orderBy": "Trier par"
      },
      "pane": {
        "apply": "Appliquer au formulaire",
        "dirty": "modifiée — non appliquée",
        "format": "Mettre en forme",
        "label": "Définition de la route, JSON",
        "more": "{first} (+{n} autres)",
        "revert": "Annuler",
        "synced": "synchronisée avec le formulaire",
        "title": "Définition de la route"
      },
      "rate": {
        "hour": "heure",
        "label": "Limite de requêtes et réponse",
        "minute": "minute",
        "per": "Par",
        "requests": "Requêtes",
        "second": "seconde"
      },
      "refused": {
        "keys": "Enregistrer ceci casserait {count, plural, one {# clé} other {# clés}} : {names}."
      },
      "route": "Route",
      "routePlaceholder": "customers",
      "routeRename": "Les appelants devront passer au nouveau chemin.",
      "save": "Enregistrer les modifications",
      "shape": {
        "array": "Tableau brut",
        "label": "Forme de la réponse",
        "single": "Objet unique",
        "wrapped": "Enveloppé dans '{' data '}'"
      },
      "source": "Table ou vue source",
      "subtitle": "Configurez-le visuellement — Adminium écrit la définition de la route pour vous",
      "titleEdit": "Modifier le point de terminaison",
      "titleNew": "Nouveau point de terminaison"
    },
    "connection": {
      "label": "Connexion"
    },
    "create": "Créer une clé",
    "endpoints": {
      "col": {
        "auth": "Auth.",
        "methods": "Méthodes",
        "rate": "Limite de requêtes",
        "route": "Route"
      },
      "custom": "PERSONNALISÉ",
      "edit": "Modifier le point de terminaison",
      "explore": "Explorer l’API",
      "new": "Nouveau point de terminaison",
      "subtitle": "Générés à partir de votre schéma. Les clés sont limitées à ceux-ci.",
      "title": "Points de terminaison",
      "unavailable": "INDISPONIBLE"
    },
    "keys": {
      "col": {
        "access": "Accès",
        "actions": "Actions",
        "key": "Clé",
        "lastUsed": "Dernière utilisation",
        "name": "Nom"
      },
      "count": "{n, plural, one {# clé} other {# clés}}",
      "empty": "Aucune clé active. Créez-en une pour commencer.",
      "hide": "Masquer la clé",
      "kind": {
        "browser": "NAVIGATEUR",
        "server": "SERVEUR",
        "app": "APP MOBILE"
      },
      "never": "Jamais",
      "reveal": "Afficher la clé",
      "revoke": "Révoquer",
      "revokeConfirm": {
        "body": "Tout ce qui utilise cette clé cesse aussitôt de fonctionner. Cette action est irréversible.",
        "confirm": "Révoquer la clé",
        "prompt": "Saisissez « {name} » pour confirmer",
        "title": "Révoquer {name} ?"
      },
      "revokeFailed": "Cette clé n’a pas pu être révoquée. Elle est toujours active.",
      "title": "Clés actives",
      "untitled": "Clé sans nom",
      "staffOnly": "Écran du personnel uniquement",
      "staffOnlyHint": "Ne répond que sur un écran où un membre du personnel ayant le rôle {role} est connecté.",
      "peak": "Pic {reads}/{writes}",
      "peakHint": "Au pic de son app, cette clé lit jusqu’à {reads} et écrit jusqu’à {writes} par minute ; chaque visiteur en reçoit un douzième."
    },
    "method": {
      "BATCH": {
        "desc": "Insertion ou upsert en masse, jusqu’à 500 lignes",
        "title": "Lot"
      },
      "DELETE": {
        "desc": "Supprimer une ligne par sa clé primaire",
        "title": "Supprimer"
      },
      "GET": {
        "desc": "Lister des lignes et récupérer un enregistrement",
        "title": "Lire"
      },
      "PATCH": {
        "desc": "Mise à jour partielle d’une ligne par sa clé primaire",
        "title": "Mettre à jour"
      },
      "POST": {
        "desc": "Insérer une nouvelle ligne",
        "title": "Créer"
      },
      "PUT": {
        "desc": "Remplacer une ligne entière par sa clé primaire",
        "title": "Remplacer"
      }
    },
    "note": {
      "notRegistered": "L’API publique n’est pas activée sur ce serveur. Définissez ADMINIUM_PUBLIC_API_ORIGINS et redémarrez — les clés créées ici fonctionneront dès lors.",
      "off": "L’API publique est désactivée, donc aucune clé ne fonctionne pour le moment.",
      "offLink": "Ouvrir les paramètres du serveur"
    },
    "quick": {
      "body": "Authentifiez les requêtes avec votre clé dans l’en-tête Authorization.",
      "title": "Démarrage rapide"
    },
    "sheet": {
      "allMethods": "Sélectionner toutes les méthodes",
      "app": {
        "label": "App",
        "none": "Aucune"
      },
      "cancel": "Annuler",
      "clear": "Effacer",
      "close": "Fermer",
      "count": "{permissions, plural, one {autorisation} other {autorisations}} sur {endpoints, plural, one {# point de terminaison} other {# points de terminaison}}",
      "deselectAll": "Tout désélectionner",
      "edit": "Modifier le point de terminaison",
      "expires": {
        "d30": "30 jours",
        "d90": "90 jours",
        "label": "Expire",
        "never": "Jamais"
      },
      "filter": "Filtrer les points de terminaison",
      "focusMeta": "{source} · {rows} lignes · limite {limit}, tri {order}",
      "focusMetaNoRows": "{source} · limite {limit}, tri {order}",
      "footer": {
        "empty": "Sélectionnez au moins une méthode pour créer une clé.",
        "more": "+{n} autres",
        "refused": "Cette clé ne peut pas encore être créée : {issue}",
        "summary": "Cette clé pourra appeler {paths}"
      },
      "kind": {
        "browser": "Navigateur",
        "label": "Utilisée depuis",
        "server": "Serveur"
      },
      "layout": {
        "label": "Disposition",
        "list": "Liste",
        "panes": "Volets"
      },
      "name": {
        "label": "Nom de la clé",
        "placeholder": "p. ex. Worker de synchronisation des commandes"
      },
      "newEndpoint": "Nouveau point de terminaison",
      "readOnly": "Préréglage lecture seule",
      "rowMeta": "{source} · {rows} lignes",
      "rowMetaNoRows": "{source}",
      "selectAll": "Tout sélectionner",
      "selectAllShort": "Tout sélectionner",
      "submit": "Créer la clé",
      "subtitle": "Choisissez les points de terminaison et les méthodes que cette clé peut appeler",
      "title": "Créer une clé d’API",
      "toggleAll": "Basculer toutes les méthodes",
      "unsupported": "{count, plural, one {{methods} n’est pas exposée sur cette route. Modifiez le point de terminaison pour l’activer.} other {{methods} ne sont pas exposées sur cette route. Modifiez le point de terminaison pour les activer.}}"
    },
    "stats": {
      "endpoints": "Points de terminaison",
      "keys": "Clés actives",
      "requests": "Requêtes · 24 h"
    },
    "subtitle": "Gérez l’accès programmatique à votre serveur",
    "summary": "{endpoints, plural, one {# point de terminaison} other {# points de terminaison}} · {methods, plural, one {# méthode} other {# méthodes}}",
    "title": "Clés d’API et jetons"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} n’est pas disponible pour le moment.",
      "body": "Veuillez réessayer plus tard."
    },
    "staff": {
      "appOff": "{app} est désactivé pour le moment.",
      "sideOff": "Les écrans du personnel de {app} sont désactivés.",
      "advice": "Demandez à votre responsable de l’activer dans {app} → Paramètres.",
      "signOut": "Se déconnecter",
      "noAccess": "Ce compte ne peut pas ouvrir {app}.",
      "noAccessAdvice": "Demandez à votre responsable un rôle qui ouvre {app}.",
      "partsOff": "Rien n’est activé pour vous dans {app}.",
      "partsOffAdvice": "Chacun de vos rôles appartient à une partie désactivée de {app}. Demandez à votre responsable de l’activer ou de vous attribuer un autre rôle."
    },
    "notFound": {
      "title": "Page introuvable",
      "body": "Il n’y a rien à cette adresse. Vérifiez le lien et réessayez."
    },
    "moved": {
      "one": "{app} est installé sur {database}.",
      "other": "{app} est installé sur d’autres bases de données.",
      "body": "Cette adresse appartenait à une copie qui a été retirée.",
      "open": "Ouvrir {app} sur {database}",
      "hidden": "{app} a déménagé.",
      "signIn": "Cette adresse a changé ; connectez-vous pour voir où.",
      "signInLink": "Se connecter",
      "noCopy": "Cette adresse mène désormais à une copie que ce compte ne peut pas ouvrir.",
      "guest": "Cette adresse a changé."
    },
    "hidden": {
      "title": "Cette page n’est pas disponible."
    }
  },
  "appSettings": {
    "notInstalled": "Cette app n’est pas installée",
    "backToApps": "Retour aux apps",
    "statusDisabled": "Désactivée",
    "statusUpdate": "Mise à jour disponible · {version}",
    "statusActive": "Active",
    "version": "Version {version} · par {publisher}",
    "open": "Ouvrir l’app",
    "upToDate": "À jour",
    "update": "Mettre à jour",
    "saveFailed": "La modification n’a pas été enregistrée",
    "screens": "Ensembles d’écrans",
    "sideStaff": "Écrans du personnel",
    "sideCustomer": "Écrans clients",
    "sideAppOff": "Toute l’app est désactivée.",
    "staffOnHelp": "Votre équipe se connecte ici avec ses propres comptes.",
    "customerOnHelp": "Les clients utilisent ces pages. Elles sont publiques.",
    "staffOffHelp": "Ces écrans ne sont pas servis. Rien n’a été supprimé.",
    "customerOffHelp": "Les clients voient « indisponible ». Rien n’a été supprimé.",
    "sideSwitch": "{side}, activé ou désactivé",
    "on": "Activé",
    "off": "Désactivé",
    "whereItLives": "Où elle se trouve",
    "ownAddress": "À sa propre adresse",
    "insideDashboard": "Dans le tableau de bord",
    "copyAddress": "Copier l’adresse",
    "copied": "Copiée",
    "copy": "Copier",
    "addDomain": "Ajouter un domaine",
    "preview": "Aperçu",
    "domainField": "Domaine",
    "addDomainSave": "Ajouter",
    "data": "Données",
    "noTables": "Cette app n’utilise aucune table.",
    "rows": "{count, plural, one {# ligne} other {# lignes}}",
    "activity": {
      "staged": "Téléversée par {actor}",
      "installed": "Installée par {actor}",
      "updated": "Mise à jour par {actor}",
      "disabled": "Désactivée par {actor}",
      "enabled": "Activée par {actor}",
      "settings": "Paramètres modifiés par {actor}",
      "domains": "Domaines modifiés par {actor}",
      "instances": "Instances modifiées par {actor}",
      "renamed": "Tables renommées par {actor}",
      "title": "Activité",
      "none": "Rien pour l’instant.",
      "sampleAdded": "Données d’exemple ajoutées par {actor}",
      "sampleRemoved": "Données d’exemple retirées par {actor}",
      "addOn": "{name} configuré par {actor}",
      "addOnUnnamed": "Un module configuré par {actor}",
      "installFailed": "Une installation par {actor} n’a pas abouti",
      "updateFailed": "Une mise à jour par {actor} n’a pas abouti",
      "other": "Modifié par {actor}"
    },
    "danger": "Zone de danger",
    "disabledNote": "L’app est désactivée. Activer rétablit exactement ce qui existait.",
    "disableNote": "Masque l’app partout et arrête ses points de terminaison. Rien n’est supprimé.",
    "enable": "Activer",
    "disable": "Désactiver",
    "uninstallNote": "Supprime les fichiers et les pages de l’app. Conserve les tables et les données.",
    "uninstall": "Désinstaller",
    "disableTitle": "Désactiver {app} ?",
    "close": "Fermer",
    "nothingDeleted": "Rien n’est supprimé.",
    "enableBrings": "Activer rétablit exactement ce qui existait.",
    "cancel": "Annuler",
    "disableLine1": "Sa section est masquée pour tout le monde.",
    "disableLine2": "Ses écrans et ses propres points de terminaison cessent de répondre.",
    "disableLine3": "Les tables, enregistrements et paramètres restent tels quels.",
    "crumb": "Apps",
    "sampleLedger": "La liste des enregistrements d’exemple d’Adminium",
    "customerApiOff": "Ces pages s’ouvrent, mais elles ne peuvent rien lire ni enregistrer : l’API publique est désactivée. Activez-la dans Studio › Clés API.",
    "customerNoAccess": "Ces pages s’ouvrent, mais elles ne peuvent rien lire ni enregistrer : l’application a été installée sans son accès public. Mettez-la à jour et autorisez-le.",
    "phone": "Application mobile",
    "phoneLine": "Cette application a une application mobile pour les clients. Adminium ne la sert à personne : elle s’exécute sur un téléphone et atteint, avec une clé à elle, ce que les invités peuvent atteindre. Désactiver les écrans clients l’arrête aussi.",
    "phoneBuild": "Une application mobile construite pour un store a besoin de deux choses de ce serveur : son adresse telle qu’un téléphone l’atteint, et la clé « application mobile » de l’application.",
    "phoneKeys": "Ouvrir les clés d’API"
  },
  "uninstall": {
    "files": "Les fichiers de l’app",
    "pages": "{count, plural, one {# page} other {# pages}}",
    "keys": "{count, plural, one {Sa clé navigateur} other {Ses # clés navigateur}}",
    "settings": "Ses paramètres",
    "instance": "L’apparence et les langues qu’elle a appliquées, remises comme avant",
    "instanceLocked": "Elle a modifié l’apparence et les langues de tout le serveur. Les remettre demande l’autorisation de modifier les réglages du serveur : demandez à quelqu’un qui l’a de désinstaller cette app.",
    "hosts": "{count, plural, one {Son domaine} other {Ses # domaines}}",
    "tables": "{count, plural, one {# table et tous ses enregistrements} other {# tables et tous leurs enregistrements}}",
    "editedPages": "Les pages que vous avez modifiées restent comme pages ordinaires",
    "audit": "Ses entrées dans le journal d’audit",
    "title": "Désinstaller {app} ?",
    "close": "Fermer",
    "planFailed": "Ce qui serait supprimé n’a pas pu être lu",
    "removed": "Supprimé",
    "kept": "Conservé",
    "roleCascade": "Supprimer ce rôle le retire à {members, plural, one {# personne} other {# personnes}} et supprime {keys, plural, one {# clé API liée} other {# clés API liées}}. Ces clés cessent de fonctionner immédiatement.",
    "dropTitle": "Supprimer aussi ses tables et données",
    "dropBody": "{count, plural, one {Supprime la # table qu’elle a créée et tous ses enregistrements.} other {Supprime les # tables qu’elle a créées et tous leurs enregistrements.}} Action irréversible.",
    "typeKey": "Saisissez la clé de l’app {key} pour confirmer.",
    "failed": "L’app n’a pas été désinstallée",
    "cancel": "Annuler",
    "confirmDrop": "Désinstaller et supprimer les données",
    "confirm": "Désinstaller",
    "rules": "{count, plural, one {Sa règle de colonne} other {Ses # règles de colonne}}",
    "sharedTables": "{app} utilise aussi {count, plural, one {# table} other {# tables}}, jamais supprimées : {tables}",
    "sharedSample": "Ses lignes d’exemple dans les tables partagées restent. Retirez d’abord les données d’exemple pour les enlever."
  },
  "sampleData": {
    "title": "Données d’exemple",
    "add": "Ajouter des données d’exemple",
    "installNote": "quelques enregistrements d’exemple dans les tables de l’app, pour avoir de quoi l’essayer. Vous pouvez les retirer en un clic.",
    "installAddOns": "Un module installé avec elle reçoit aussi ses propres données d’exemple, s’il en a. Un module déjà présent reste tel quel : vous pouvez ajouter ses données d’exemple sous Modules.",
    "remove": "Retirer les données d’exemple",
    "keptNotice": "{count, plural, one {# enregistrement d’exemple reste : vos propres enregistrements l’utilisent, ou vous l’avez modifié.} other {# enregistrements d’exemple restent : vos propres enregistrements les utilisent, ou vous les avez modifiés.}}",
    "notLoaded": "Non chargées",
    "loadedCount": "Chargées · {count, plural, one {# enregistrement} other {# enregistrements}}",
    "loaded": "Chargées · {count, plural, one {# enregistrement} other {# enregistrements}} · {date}",
    "addSubtitle": "Dans {connection}",
    "close": "Fermer",
    "addBodyNoConnection": "Quelques enregistrements d’exemple dans les tables de l’app. Rien d’autre n’est touché.",
    "addBody": "Quelques enregistrements d’exemple dans les tables de l’app. Rien d’autre dans {connection} n’est touché.",
    "images": "Images, ajoutées aux Fichiers",
    "total": "Au total",
    "records": "{count, plural, one {# enregistrement} other {# enregistrements}}",
    "none": "Cette app ne fournit pas de données d’exemple",
    "adding": "Ajout des données d’exemple",
    "addFailed": "Les données d’exemple n’ont pas été ajoutées",
    "addFailedBody": "Les données d’exemple n’ont pas été ajoutées. Rien n’a été écrit.",
    "cancel": "Annuler",
    "removeSubtitle": "{count, plural, one {# enregistrement ajouté le {date}} other {# enregistrements ajoutés le {date}}}",
    "removeBody": "Adminium a gardé la liste de chaque enregistrement ajouté, et retire donc exactement ceux-là.",
    "planFailed": "Ce qui serait retiré n’a pas pu être lu",
    "removes": "Retirés",
    "kept": "Conservés",
    "usedBy": "{count, plural, one {utilisé par # de vos propres enregistrements} other {utilisé par # de vos propres enregistrements}}",
    "keepChanged": "Garder ceux que j’ai modifiés",
    "changedList": "{count, plural, one {# enregistrement d’exemple que vous avez modifié : {names}.} other {# enregistrements d’exemple que vous avez modifiés : {names}.}}",
    "removeFailed": "Les données d’exemple n’ont pas été retirées",
    "removeConfirm": "Retirer",
    "banner": "Les données d’exemple sont chargées",
    "bannerRemove": "Les retirer",
    "addOnAddBody": "Quelques exemples d’enregistrements dans les tables du module. Rien d’autre n’est modifié.",
    "addOnNone": "Ce module ne fournit pas de données d’exemple"
  },
  "appPublicAccess": {
    "title": "Accès public",
    "intro": "Les écrans clients de l’application doivent pouvoir :",
    "availability": "Lire les créneaux libres ou complets de {table}",
    "claim": "Retrouver leurs propres {table} par {fields}",
    "claimByLink": "Retrouver leurs propres {table} via un lien qui leur est envoyé",
    "create": "Ajouter à {table}",
    "update": "Modifier {table}",
    "read": "Lire {table}",
    "later": "arrive dans une version ultérieure",
    "allow": "Autoriser cet accès public",
    "helper": "Vous pourrez le restreindre plus tard sur la page Clés d’API.",
    "cannotGrant": "Seule une personne autorisée à gérer les clés d’API peut l’autoriser : l’application s’installe donc sans.",
    "opensWithoutStaff": "Permettre à toute personne disposant d’un lien d’ouvrir ce que lit la clé {key}, sans qu’un membre de l’équipe soit connecté",
    "warning": {
      "apiOff": "L’API publique est désactivée : rien de ceci ne répondra tant qu’elle ne sera pas activée.",
      "originSelf": "Les origines autorisées n’incluent pas « self » : les pages de l’application sur ce serveur ne peuvent donc pas l’appeler.",
      "timeZone": "Cette base de données n’a pas de fuseau horaire, dont l’API publique a besoin pour les dates et les heures.",
      "noEmail": "L’e-mail n’est pas configuré : les clients ne recevront pas de confirmation.",
      "noEmailSignIn": "L’e-mail n’est pas configuré : personne ne peut recevoir de lien de connexion.",
      "noPublicAddress": "Cette application n’a pas d’adresse publique : aucun lien de connexion ne peut être envoyé. Associez un domaine à son côté client, ou définissez l’adresse publique du serveur.",
      "currency": "Aucune devise n’est définie pour cette base de données : les montants de l’application s’affichent en dollars américains dans le tableau de bord et sans devise dans ses e-mails. Définissez-en une dans Studio › Connexions › Paramètres régionaux."
    },
    "createConfirmed": "Ajouter à {table} et recevoir un e-mail de confirmation",
    "phoneKey": "Donner à l’application mobile de l’app une clé à elle, pour ce que les invités peuvent déjà atteindre. Elle fonctionne depuis une application mobile, jamais depuis une page web."
  },
  "addOnNeeded": {
    "appDisabled": "Désactivée — elle en a toujours besoin",
    "appInstalling": "Son installation n’est pas terminée — elle en a toujours besoin",
    "close": "Fermer",
    "confirm": {
      "switchOff": "Désactiver quand même",
      "uninstall": "Désinstaller quand même"
    },
    "lead": {
      "feature": "{features} de {app} sera désactivé.",
      "switchOff": "{addOn} ne peut pas être désactivé pour {app}. {app} en a besoin.",
      "uninstall": "{addOn} ne peut pas être désinstallé. {count, plural, one {{apps} en a besoin.} other {{apps} en ont besoin.}}"
    },
    "note": {
      "feature": "Le reste de {apps} fonctionne sans lui.",
      "switchOff": "Pour le désactiver, désinstallez d’abord {app}.",
      "uninstall": "Pour le désinstaller, désinstallez d’abord {apps}."
    },
    "openApp": "Ouvrir {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "Désactiver pour {app}",
      "switchOffAsk": "Désactiver pour {app} ?",
      "uninstall": "Désinstaller {addOn}",
      "uninstallAsk": "Désinstaller {addOn} ?"
    },
    "useFeature": "{app} (Nécessaire pour : {features})",
    "useRequired": "{app} (Requis)",
    "useSuggested": "{app} (Suggéré)",
    "usedBy": "Utilisé par",
    "usedByLine": "Utilisé par {apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "Aussi utilisé par {apps}",
    "block": {
      "download": "Téléchargez d’abord {addOn} : il est dans le catalogue de modules, pas encore sur ce serveur.",
      "noVersion": "{app} a besoin de {addOn} {version}, et aucune version de ce type n’est disponible ici.",
      "problem": "{addOn} ne peut pas être installé avec {app}. Sa ligne indique pourquoi.",
      "tooOld": "{app} a besoin de {addOn} {version}.",
      "unavailable": "{app} a besoin de {addOn}, qui n’est pas disponible ici.",
      "untick": "{addOn} ne peut pas être utilisé avec {app} ici. Décochez-le pour installer {app} sans lui."
    },
    "card": {
      "connect": "Connecter",
      "connected": "{addOn} connecté à {app}",
      "consentConnect": "Il sera connecté à {app}.",
      "featureOff": "{features} est désactivé : ses pages ne sont pas dans la barre latérale tant que {addOn} n’est pas installé et connecté.",
      "install": "Installer",
      "installed": "{addOn} installé et connecté à {app}",
      "metaAbsent": "Non installé · v{version} · {source}",
      "metaInstalled": "Installé · v{version} · {source}",
      "metaOld": "Installé · v{version}",
      "metaUnavailable": "Non installé · {source}",
      "notConnected": "Non connecté à {app}",
      "openSettings": "Ouvrir ses réglages"
    },
    "done": {
      "installed": "Également installé : {names}. {count, plural, one {Ses réglages sont} other {Leurs réglages sont}} dans {addOns}.",
      "updated": "Également mis à jour : {names}. {count, plural, one {Ses réglages sont} other {Leurs réglages sont}} dans {addOns}."
    },
    "download": "Le télécharger",
    "downloading": "Téléchargement… {pct} %",
    "grant": "{roles} pourra modifier ses réglages, partagés par toutes les apps qu’il sert.",
    "howTo": "Comment ajouter un module",
    "intro": "{app} fonctionne avec {count, plural, one {ce module} other {ces modules}}.",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} a besoin de la version {version} ou ultérieure",
    "needsRange": "{app} a besoin de {range}",
    "orLater": "{version} ou ultérieure",
    "pill": {
      "feature": "Nécessaire pour : {features}",
      "required": "Requis",
      "suggested": "Suggéré"
    },
    "plan": {
      "creates": "Crée {count, plural, one {# table} other {# tables}} dans {connection} : {tables}"
    },
    "running": {
      "attach": "Connexion de {addOn}",
      "connected": "connecté",
      "install": "Installation de {addOn}",
      "update": "Mise à jour de {addOn}"
    },
    "shared": "Les modules sont partagés. Toute autre app que vous installez peut aussi les utiliser.",
    "source": {
      "bundled": "Fourni avec Adminium",
      "catalog": "Du catalogue de modules",
      "none": "N’est pas fourni avec cet Adminium, et le catalogue de modules n’a aucune version utilisable",
      "off": "N’est pas fourni avec cet Adminium, et le catalogue de modules est désactivé",
      "upload": "Téléversé dans cet Adminium"
    },
    "status": {
      "attached": "Déjà connecté à {app}",
      "downloadFirst": "Sera installé une fois téléchargé depuis le catalogue de modules",
      "tooOld": "Installé v{installed} — {need}",
      "unavailable": "{addOn} n’est pas disponible sur cet Adminium",
      "willConnect": "Installé · v{version} · sera connecté à {app}",
      "willInstall": "Sera installé",
      "wontConnect": "Installé · v{version} · ne sera pas connecté"
    },
    "stopped": {
      "atAddOns": "L’installation des modules nécessaires a échoué, donc rien d’autre n’a été exécuté."
    },
    "title": "Modules",
    "uninstall": {
      "kept": "{addOn} reste installé. Désinstallez-le depuis Modules si rien d’autre ne l’utilise.",
      "link": "Sa connexion à {addOn}"
    },
    "updateToo": "Le mettre à jour aussi",
    "roleTables": {
      "summary": "Les rôles de {app} accèdent à {count, plural, one {# de ses tables} other {# de ses tables}}. Voyez ce qu’ils lisent et modifient.",
      "unchecked": "{addOn} n’est pas encore sur ce serveur : voici donc ce que demande {app}. Le module peut en permettre moins.",
      "everyColumn": "toutes les colonnes",
      "reads": "Lit {columns}",
      "readsAll": "Lit toutes les colonnes",
      "changes": "Modifie {columns}",
      "changesAll": "Modifie toutes les colonnes",
      "adds": "Ajoute des lignes en remplissant {columns}",
      "addsAll": "Ajoute des lignes en remplissant n’importe quelle colonne",
      "notOffered": "Non accordé : {addOn} ne partage cette table avec aucune app.",
      "keptBack": "Non accordé : {addOn} garde cette table pour lui.",
      "unknown": "Non accordé : {addOn} n’a pas cette table ou cette colonne.",
      "allowsLess": "Non accordé : {addOn} en permet moins.",
      "notGiven": "Demandé, non accordé : {what}",
      "wider": "Nouveau dans cette version : {what}",
      "updateTitle": "Des rôles obtiennent plus des tables des modules",
      "updateBody": "Cette version permet à ces rôles d’en faire plus avec des tables qui appartiennent à des modules. Mettre à jour l’autorise.",
      "action": {
        "read": "lire",
        "create": "ajouter des lignes",
        "update": "modifier des lignes",
        "readPii": "voir les données personnelles",
        "delete": "supprimer des lignes"
      },
      "keyShown": "Une lecture montre aussi la clé de chaque ligne. Un lien vers une autre ligne n’est montré que là où il est listé.",
      "othersTitle": "Des rôles d’applications obtiennent plus des tables d’un module",
      "othersBody": "La nouvelle version du module permet à ces rôles d’en faire plus avec ses tables. Continuer l’autorise.",
      "appRoles": "Rôles de {app}",
      "seesPii": "Voit les données personnelles de ce qu’il lit",
      "removes": "Supprime des lignes"
    }
  },
  "featurePage": {
    "ask": "Une personne qui gère les apps peut l’installer.",
    "body": "Cette page ne fonctionne qu’avec {count, plural, one {un module} other {des modules}} que cette app n’a pas encore ici ; elle n’est donc pas dans la barre latérale. Elle revient dès que {count, plural, one {il est installé et connecté} other {ils sont installés et connectés}} à l’app.",
    "open": "Ouvrir les réglages de l’app",
    "title": "{page} a besoin d’un module"
  },
  "appParts": {
    "title": "Parties",
    "help": "Désactivez les parties que cette entreprise n’utilise pas. Une partie désactivée n’a ni pages, ni règles, ni rôles ; ses enregistrements restent.",
    "onePage": "1 page",
    "pages": "{n} pages",
    "oneRule": "1 règle active",
    "rules": "{n} règles actives",
    "roles": "Rôles : {roles}",
    "leftOut": "Pas encore installée. Connectez {addOns} sous Modules et elle sera mise en place.",
    "waiting": "Désactivée tant que {addOns} n’est pas connecté, sous Modules.",
    "always": "Toujours activée",
    "needs": "Nécessite un module",
    "switch": "{part}, activée ou non",
    "on": "Oui",
    "off": "Non",
    "dialogClose": "Fermer",
    "cancel": "Annuler",
    "onDialog": {
      "title": "Activer {part} ?",
      "back": "Ses pages, règles et rôles reviennent aussitôt. Aucune mise à jour ni redémarrage n’est nécessaire.",
      "noCatchUp": "Rien de ce qui s’est passé pendant la désactivation n’est rattrapé : ses règles n’ont pas tourné et ne tourneront pas maintenant pour ce qui a été manqué.",
      "confirm": "Activer"
    },
    "offDialog": {
      "title": "Désactiver {part} ?",
      "stops": "Ses pages quittent le menu, ses règles s’arrêtent et ses rôles ne donnent rien jusqu’à sa réactivation.",
      "stays": "Ses enregistrements restent. Un rôle d’une autre partie qui les lit continue de les lire.",
      "open": "En cours dans cette partie :",
      "openRows": "{n} non terminés dans {table}",
      "oneRule": "1 règle active s’arrêtera",
      "rules": "{n} règles actives s’arrêteront",
      "oneStranded": "1 personne n’aura plus rien d’activé",
      "stranded": "{n} personnes n’auront plus rien d’activé",
      "nothingOpen": "Rien n’est en cours dans cette partie.",
      "confirm": "Désactiver"
    },
    "installHelp": "Choisissez les parties de {app} avec lesquelles commencer. Chacune peut être activée ou désactivée plus tard, dans les réglages de l’application.",
    "installTick": "Commencer avec {part}",
    "installAlways": "toujours activée",
    "installWaiting": "En attente du module {addOns}.",
    "installCount": "{count, plural, one {# partie.} other {# parties.}}",
    "installCountFixed": "{count, plural, one {# partie.} other {# parties.}} {fixed} {always, plural, one {en fait} other {en font}} toujours partie.",
    "groupAddOn": "module",
    "groupTicked": "Coché sous Modules : les parties ci-dessous viennent avec lui.",
    "groupWaiting": "Non coché sous Modules : les parties ci-dessous l’attendent. Cochez-le là, ou connectez-le plus tard et elles seront mises en place.",
    "groupConnected": "Connecté : les parties ci-dessous fonctionnent avec lui.",
    "groupNotConnected": "Non connecté : les parties ci-dessous l’attendent. Connectez-le sous Modules et elles seront mises en place.",
    "installStranded": "{roles} {count, plural, one {n’a} other {n’ont}} rien à ouvrir avec ces parties.",
    "willMake": "Créera",
    "willMakeCounts": "{tables, plural, one {# table} other {# tables}}, {roles, plural, one {# rôle} other {# rôles}}, {rules, plural, one {# règle} other {# règles}}"
  },
  "installMaps": {
    "title": "Cartes",
    "tick": "Afficher les cartes (utilise OpenFreeMap)",
    "note": "le navigateur de chaque personne récupère les images de la carte auprès du serveur de cartes. Celui-ci apprend quelle zone est regardée, et rien de vos enregistrements. C’est un seul réglage pour toutes les applications ici.",
    "tickHost": "Afficher les cartes (utilise {host})"
  },
  "settingsMaps": {
    "title": "Cartes",
    "subtitle": "Si les cartes sont affichées, et quels serveurs sont interrogés.",
    "saveFailed": "L’enregistrement a échoué. Réessayez.",
    "loadFailed": "Ces paramètres n’ont pas pu être lus. Rechargez la page.",
    "reload": {
      "title": "Les cartes sont activées. Rechargez pour les voir.",
      "body": "Une page ouverte pendant que les cartes étaient désactivées ne peut pas interroger le serveur de cartes. Rechargez-la, ici et dans les autres onglets ouverts.",
      "cta": "Recharger cette page"
    },
    "maps": {
      "heading": "Afficher les cartes",
      "sees": "Une carte est dessinée à partir d’images de la partie du monde affichée. Le navigateur de chaque membre de l’équipe les récupère auprès du serveur de cartes, qui apprend l’adresse internet de cette personne et la zone qu’elle a regardée. Aucun enregistrement, aucun nom ni la position de vos repères ne lui sont jamais envoyés.",
      "server": "Serveur de cartes : {host}. Défini par la personne qui exploite ce serveur, avec ADMINIUM_MAP_SERVER. Il ne peut pas être modifié ici.",
      "serverNone": "Serveur de cartes : aucun.",
      "off": "Quand les cartes sont désactivées, une liste des mêmes lieux s’affiche à la place de la carte, et aucun serveur extérieur n’est interrogé.",
      "whyDesktop": "L’application de bureau fonctionne sans internet et n’affiche aucune carte extérieure. Une liste s’affiche à la place de la carte.",
      "whyEnvOff": "La personne qui exploite ce serveur y a désactivé les cartes (ADMINIUM_MAP_SERVER=off) ; ce réglage n’a donc aucun effet."
    },
    "routes": {
      "heading": "Itinéraires par la route",
      "sees": "Tant que ce réglage est activé, ce serveur demande au serveur d’itinéraires le chemin entre les arrêts d’un itinéraire et lui envoie les positions des arrêts dans l’ordre. Celui-ci apprend l’adresse de ce serveur, jamais celle d’un membre de l’équipe, ni un nom, ni un enregistrement.",
      "server": "Serveur d’itinéraires : {host}. Défini par la personne qui exploite ce serveur, avec ADMINIUM_ROUTING_SERVER.",
      "serverNone": "Serveur d’itinéraires : aucun.",
      "off": "Quand ce réglage est désactivé, les distances sont des lignes droites calculées sur ce serveur et marquées « environ ». Rien n’est demandé à l’extérieur.",
      "whyEnvOff": "La personne qui exploite ce serveur a désactivé le serveur d’itinéraires (ADMINIUM_ROUTING_SERVER=off, ou tous les appels extérieurs avec ADMINIUM_NETWORK_FEATURES=off) ; ce réglage n’a donc aucun effet."
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "Se connecte à Stripe",
      "connectsPaypal": "Se connecte à PayPal",
      "connectsSquare": "Se connecte à Square",
      "notLoaded": "Ce module n’a pas été chargé : ses clés ne peuvent donc pas être vérifiées.",
      "notLoadedBody": "Un service de paiement ne se charge que depuis un paquet dont Adminium peut se porter garant : un paquet fourni avec cette version, ou téléchargé depuis le catalogue.",
      "paypalOnce": "PayPal n’apparaît qu’une fois : via cette carte, pas sur la page Stripe.",
      "fixAddressFirst": "Corrigez d’abord l’adresse ci-dessus : les paiements en ligne restent désactivés d’ici là.",
      "readersOnly": "Pour les terminaux de paiement à votre comptoir. Enregistrez ses clés ici, puis associez chaque terminal dans Terminaux de paiement, en mode test ou en direct."
    },
    "reach": {
      "badge": {
        "networkOff": "Fonctionne hors ligne",
        "thisComputer": "Cet ordinateur uniquement",
        "notSet": "Non défini",
        "private": "Réseau privé",
        "https": "Https requis",
        "proxy": "Réglage du proxy",
        "reachable": "Accessible"
      },
      "problem": {
        "networkOff": "Ce serveur est réglé pour fonctionner sans internet : il ne peut donc pas encaisser de paiements en ligne.",
        "thisComputer": "Ce serveur ne fonctionne que sur cet ordinateur. Les clients ne peuvent pas y accéder.",
        "notSet": "Ce serveur n'a pas encore d'adresse publique.",
        "private": "Seules les personnes de votre propre réseau peuvent accéder à cette adresse.",
        "https": "Les pages de paiement exigent https. Placez d’abord ce serveur derrière HTTPS.",
        "proxy": "Ce serveur est derrière un proxy qui masque les adresses de vos clients. Activez ADMINIUM_TRUST_PROXY."
      },
      "fix": {
        "networkOff": "Définissez ADMINIUM_NETWORK_FEATURES=on sur le serveur, redémarrez-le, puis vérifiez à nouveau.",
        "thisComputer": "Faites tourner Adminium sur un serveur avec une adresse https publique, puis configurez les paiements là-bas.",
        "notSet": "Ajoutez l’adresse utilisée pour ouvrir ce serveur. C’est « Adresse dans les liens des e-mails » dans la carte Expéditeurs.",
        "private": "Donnez à ce serveur une adresse https publique et définissez-la comme « Adresse dans les liens des e-mails » dans Expéditeurs.",
        "https": "Quand HTTPS fonctionne, remplacez l’adresse dans Expéditeurs par l’adresse https.",
        "proxy": "Définissez ADMINIUM_TRUST_PROXY=on sur le serveur, redémarrez-le, puis vérifiez à nouveau."
      },
      "heading": "Les clients peuvent-ils accéder à ce serveur ?",
      "ok": "Les clients peuvent accéder à ce serveur.",
      "address": "Adresse publique de ce serveur :",
      "change": "Modifier",
      "current": "Valeur actuelle",
      "notSetValue": "non défini",
      "still": "Fonctionne toujours ici : les moyens de paiement manuels, l’enregistrement des paiements, la saisie du terminal de carte.",
      "setAddress": "Définir l’adresse",
      "checkAgain": "Vérifier à nouveau",
      "portTitle": "L’adresse comporte un port",
      "portBody": "PayPal n’envoie les webhooks qu’au port 443. Utilisez une adresse sans port.",
      "fixLabel": "Solution :"
    },
    "step": {
      "paypal": {
        "testKey": "App sandbox",
        "testWebhook": "Webhook sandbox",
        "liveKey": "App en direct"
      },
      "path": "Choisissez comment créer votre clé Stripe",
      "testKey": "Clé de test",
      "testWebhook": "Webhook de test",
      "testPayment": "Envoyer un paiement test",
      "liveKey": "Clé en direct",
      "liveWebhook": "Webhook en direct",
      "livePayment": "Premier paiement réel reçu"
    },
    "field": {
      "testKey": "Clé de test",
      "liveKey": "Clé en direct",
      "signingSecret": "Secret de signature",
      "clientId": "ID client",
      "secret": "Secret",
      "webhookId": "ID du webhook",
      "testKeyPrompt": "Collez la clé qui commence par rk_test_",
      "liveKeyPrompt": "Collez la clé qui commence par rk_live_",
      "signingSecretPrompt": "Collez le secret de signature affiché sur la page du point de terminaison dans Stripe. Il commence par whsec_.",
      "webhookIdPrompt": "PayPal l’affiche sur la page du webhook. Adminium en a besoin pour vérifier qu’un message vient vraiment de PayPal.",
      "savedWhen": "Enregistré {when}",
      "replace": "Remplacer",
      "save": "Enregistrer",
      "checkAndSave": "Vérifier et enregistrer",
      "cancel": "Annuler",
      "notSet": "Non défini",
      "saving": "Enregistrement…",
      "checking": "Vérification avec {provider}…"
    },
    "refused": {
      "secretKey": "C’est une clé secrète (sk_). Stripe demande aux plugins de ne pas les utiliser. Créez plutôt une clé restreinte.",
      "publishableKey": "C’est une clé publiable (pk_). Collez plutôt la clé restreinte (rk_).",
      "webhookSecretInKey": "C’est un secret de webhook (whsec_). Il va dans la carte Webhook ci-dessous.",
      "keyInSecret": "C’est une clé, pas un secret de signature. Collez le secret qui commence par whsec_ depuis la page du point de terminaison.",
      "liveInTest": "C’est une clé en direct. Ce champ est pour la clé de test.",
      "testInLive": "C’est une clé de test. Ce champ est pour la clé en direct.",
      "notRestricted": "Ce n’est pas une clé restreinte. Elle commence par rk_test_ ou rk_live_.",
      "notSigningSecret": "Ce n’est pas un secret de signature. Il commence par whsec_.",
      "hasSpaces": "Ce que vous avez collé contient un espace ou un saut de ligne. Collez une seule valeur.",
      "empty": "Collez d’abord une valeur.",
      "networkOff": "Ce serveur est réglé pour fonctionner sans internet : aucun service de paiement ne peut donc être connecté.",
      "desktop": "L’application de bureau n’enregistre les paiements qu’à la main : les clients ne peuvent pas accéder à cet ordinateur."
    },
    "error": {
      "unknown": "Cela n’a pas fonctionné. Réessayez."
    },
    "copied": "Copié",
    "copy": "Copier",
    "check": {
      "missing": "{provider} indique qu’il manque à cette clé : {list}. Modifiez la clé dans {provider} et collez-la à nouveau.",
      "ok": "{provider} a accepté cette clé. Vérifiée {when}.",
      "failed": "{provider} n’a pas pu vérifier cette clé.",
      "again": "Vérifier",
      "liveInTest": "Cette clé est pour les paiements en direct, et ce champ est pour la clé de test.",
      "testInLive": "Cette clé est pour les paiements de test, et ce champ est pour la clé en direct."
    },
    "webhook": {
      "noAddress": "Ce serveur a d’abord besoin d’une adresse publique.",
      "copyAddress": "Copier l’adresse du webhook",
      "events": "Cochez ces événements dans {provider}",
      "copyEvent": "Copier {event}",
      "snapshot": "Choisissez la charge utile Snapshot.",
      "stripeListen": "Le secret qu’affiche stripe listen est différent.",
      "arrived": "Le premier événement est arrivé {when}, vérifié.",
      "noLiveEvent": "Aucun événement réel n’est encore arrivé.",
      "nothing": "Rien n’est encore arrivé à cette adresse. Si vous avez créé le point de terminaison, vérifiez que votre proxy le laisse passer.",
      "last": "Dernier événement {when}, vérifié.",
      "badLive": "{count, plural, one {# événement est arrivé} other {# événements sont arrivés}} dans la dernière heure, mais la signature ne correspondait pas. Est-ce le secret de la page de l’endpoint, pour le mode en direct ?",
      "badTest": "{count, plural, one {# événement est arrivé} other {# événements sont arrivés}} dans la dernière heure, mais la signature ne correspondait pas. Est-ce le secret de la page de l’endpoint, pour le mode test ?",
      "caught": "Adminium a trouvé {when} un paiement qu’aucun webhook n’avait annoncé. Le webhook n’atteint pas ce serveur.",
      "slowed": "Adminium interroge {provider} moins souvent ce mois-ci : la moitié des lectures que {provider} autorise est utilisée.",
      "moved": "L’adresse du webhook a changé. Mettez-la à jour chez {provider} :",
      "headingTestStripe": "Webhook de test (Stripe l’appelle un point de terminaison webhook)",
      "headingLiveStripe": "Webhook en direct (Stripe l’appelle un point de terminaison webhook)",
      "headingTest": "Webhook de test",
      "headingLive": "Webhook en direct",
      "headingSandbox": "Webhook sandbox",
      "addressTest": "Adresse du webhook de test",
      "addressLive": "Adresse du webhook en direct",
      "addressSandbox": "Adresse du webhook sandbox"
    },
    "mode": {
      "test": "Test",
      "live": "En direct"
    },
    "access": {
      "sessionsWrite": "Démarrer un paiement et en clore un qui n’est plus utile",
      "sessionsRead": "Voir comment un paiement s’est terminé",
      "intentsRead": "Voir le montant encaissé",
      "refundsWrite": "Effectuer des remboursements (dans Stripe, cet accès permet aussi de modifier des débits)",
      "eventsRead": "Rattraper un paiement dont le webhook s’est perdu",
      "disputesRead": "Afficher les litiges",
      "methodsRead": "Voir les moyens de paiement que vous avez activés",
      "accountRead": "Indiquer à quel compte Stripe appartient la clé",
      "webhooksRead": "Vérifier votre webhook réel",
      "heading": "Les accès dont la clé a besoin",
      "note": "Les deux méthodes donnent exactement ces accès à la clé. Laissez tout le reste sur Aucun.",
      "access": "Accès",
      "why": "Pourquoi",
      "where": "Où dans Stripe",
      "optional": "(facultatif)"
    },
    "path": {
      "app": {
        "step1": "Installer Node.js 22 ou plus récent",
        "step2": "Installer la Stripe CLI",
        "title": "Avec votre propre app Stripe (la méthode recommandée par Stripe)",
        "desc": "Vous téléversez une fois une petite app dans votre propre compte Stripe, avec l’outil en ligne de commande Stripe. Elle crée une clé avec exactement les accès ci-dessous.",
        "download": "Télécharger le modèle d’app",
        "note": "Téléversez une fois dans votre compte de test et une fois dans votre compte réel.",
        "create": "Lancez {command} et répondez n’importe quoi à ses questions",
        "copy": "Copiez {file} depuis le modèle téléchargé dans le dossier {folder}, à la place de celui qui s’y trouve",
        "upload": "Lancez {first}, puis {second}",
        "install": "Installez l’app dans le tableau de bord Stripe, ouvrez « View API keys » et copiez la clé qui commence par {prefix}"
      },
      "hand": {
        "step1": "Dans le tableau de bord Stripe, ouvrez Développeurs → Clés API",
        "step2": "Choisissez « Créer une clé restreinte »",
        "step3": "Nommez-la Adminium",
        "step4": "Réglez les accès comme dans la liste ci-dessous. Laissez tout le reste sur Aucun.",
        "step5": "Créez la clé et copiez-la",
        "title": "À la main dans le tableau de bord Stripe (sans terminal)",
        "desc": "Créez vous-même une clé restreinte avec les accès ci-dessous. Stripe préfère l’app, mais cela fonctionne aussi."
      }
    },
    "alarm": {
      "refused": "{provider} a refusé la clé. Elle a peut-être été révoquée, ou l’app désinstallée.",
      "permission": "{provider} a refusé la clé : il lui manque une autorisation.",
      "paused": "Les paiements sont en pause jusqu’à l’enregistrement d’une clé qui fonctionne.",
      "account": "Le compte {provider} est passé de {from} à {to} {when}, par {by}.",
      "bank": "Les coordonnées bancaires des virements ont changé {when}, par {by}.",
      "address": "Votre adresse de paiement est passée de {from} à {to} {when}, par {by}. Modifiez l’adresse du webhook chez Stripe et PayPal.",
      "heading": "L’endroit où va l’argent a changé",
      "emailed": "Toutes les personnes qui gèrent les paiements ont reçu un e-mail.",
      "gotIt": "J’ai compris"
    },
    "stop": {
      "label": "Arrêter les nouveaux paiements",
      "desc": "Aucun nouveau paiement ne démarre. Adminium garde la clé pour terminer les paiements en attente et effectuer les remboursements.",
      "confirmTitle": "Arrêter les nouveaux paiements ?",
      "confirmBody": "Les clients ne peuvent pas démarrer de paiement avec {service} tant que vous ne désactivez pas ceci. Les paiements déjà en cours se terminent quand même, et les remboursements fonctionnent toujours.",
      "cancel": "Continuer à encaisser",
      "confirm": "Arrêter les nouveaux paiements",
      "badge": "Nouveaux paiements arrêtés"
    },
    "close": "Fermer",
    "checklist": {
      "heading": "Liste de configuration",
      "progress": "{done} sur {total} terminées · votre progression est conservée",
      "done": "terminé"
    },
    "title": "Paiements",
    "subtitle": "Encaissez les paiements de vos factures et autres fiches. L’argent va directement sur votre propre compte Stripe ou PayPal ; Adminium ne le détient jamais.",
    "tab": {
      "setup": "Configuration",
      "ways": "Moyens de paiement",
      "payables": "Ce qui peut être payé",
      "page": "Page de paiement",
      "activity": "Activité",
      "apps": "Apps",
      "readers": "Terminaux de paiement"
    },
    "loadFailed": "Les paiements n’ont pas pu être chargés",
    "forbidden": "Pour voir les paiements, il faut l’autorisation « Configurer les paiements » ou « Voir l’activité des paiements ».",
    "viewOnly": "Vous pouvez voir comment les paiements sont configurés, mais pas les modifier.",
    "noServices": "Aucun service de paiement n’est installé. Installez Card payments ou Wallet payments depuis les modules, puis configurez-le ici.",
    "ways": {
      "anyCountry": "Tous les pays",
      "anyCurrency": "toutes les devises",
      "between": "{min} à {max}",
      "fromMin": "à partir de {min}",
      "upToMax": "jusqu’à {max}",
      "onlyForLine": "seulement pour {list}",
      "previewTitle": "Ce que voit un client",
      "previewHelp": "Choisissez un client pour vérifier vos règles.",
      "country": "Pays",
      "currency": "Devise",
      "amount": "Montant",
      "amountInvalid": "Saisissez un montant comme 120.00.",
      "previewChecking": "Vérification…",
      "previewNone": "Un client en {country} qui paie {amount} pour une facture voit : aucun moyen de paiement.",
      "previewSees": "Un client en {country} qui paie {amount} pour une facture voit : {list}.",
      "rulesKickerHand": "Règles · À la main",
      "rulesKicker": "Règles",
      "countries": "Pays",
      "countriesHelp": "Codes à deux lettres, comme DE. Aucun signifie tous les pays.",
      "removeChip": "Retirer {item}",
      "addCountry": "Ajouter un pays",
      "currencies": "Devises",
      "currenciesHelp": "Codes à trois lettres, comme EUR. Aucune signifie toutes les devises.",
      "addCurrency": "Ajouter une devise",
      "smallest": "Montant minimal",
      "none": "Aucun",
      "largest": "Montant maximal",
      "onlyFor": "Seulement pour",
      "onlyForHelp": "Laissez toutes les cases vides pour le proposer pour chaque enregistrement payable.",
      "countrySource": "D’où vient le pays",
      "countrySourceNoShop": "La colonne pays du client. Définissez le pays de la boutique dans l’onglet Page de paiement pour les clients qui n’en ont pas.",
      "countrySourceShop": "La colonne pays du client, ou le pays de la boutique ({country}) quand elle est vide.",
      "cancel": "Annuler",
      "saveRules": "Enregistrer les règles",
      "bankTitle": "Virement bancaire",
      "bankKicker": "Réglages · À la main",
      "bankEach": "Chaque devise a son propre compte.",
      "removeAccount": "Retirer le compte en {currency}",
      "holder": "Titulaire du compte",
      "iban": "IBAN",
      "accountNumber": "Numéro de compte",
      "accountNumberHelp": "Seulement quand il n’y a pas d’IBAN.",
      "bic": "BIC",
      "sortCode": "Code de tri (Royaume-Uni)",
      "bank": "Banque",
      "bankShown": "Les clients qui paient en {currency} voient ces coordonnées sur la page de paiement.",
      "addAccount": "Ajouter le compte",
      "note": "Ce qui est dit au client",
      "noteHelp": "Par exemple : indiquez le numéro de facture comme référence.",
      "bankIncomplete": "Chaque compte a besoin d’un titulaire et d’un IBAN ou d’un numéro de compte.",
      "saveBank": "Enregistrer les coordonnées bancaires",
      "on": "Activé",
      "off": "Désactivé",
      "tagHand": "À la main",
      "followsCards": "Suit les cartes : il ne peut pas être retiré seul d’un paiement. Désactivez-le dans le tableau de bord Stripe.",
      "noAccounts": "Pas encore de compte bancaire : le client ne voit aucun compte où payer.",
      "accounts": "Comptes en {list}",
      "editDetails": "Modifier les coordonnées",
      "editRulesOf": "Modifier les règles de {way}",
      "editRules": "Modifier les règles",
      "moveUp": "Monter {way}",
      "moveDown": "Descendre {way}",
      "remove": "Retirer {way}",
      "from": "De {provider}",
      "providerNote": "Ils sont activés dans votre tableau de bord {provider}. {provider} fait le choix final pour chaque client.",
      "addFromProvider": "Ajouter les moyens activés chez {provider}",
      "noneFromProvider": "Aucun moyen de paiement de {provider} n’est encore listé.",
      "onlyShape": "Factures au format facture",
      "onlyDocument": "Factures faites sur la page Factures",
      "emptyTitle": "Pas encore de moyen de paiement.",
      "emptyBody": "Connectez Stripe ou PayPal dans Configuration, ou ajoutez un moyen de paiement à la main.",
      "byHand": "À la main",
      "byHandNote": "Moyens que le client utilise hors d’Adminium. L’équipe enregistre le paiement quand il arrive.",
      "noManual": "Pas encore de moyen de paiement à la main.",
      "addHand": "Ajouter un moyen de paiement à la main",
      "choose": "Choisir…",
      "add": "Ajouter"
    },
    "loading": "Chargement…",
    "payables": {
      "issue": {
        "table": "Cette table ne peut pas devenir payable : elle est privée, exclue du schéma ou n’existe plus.",
        "noColumn": "La colonne {column} n’est plus dans la table. Choisissez-en une autre.",
        "notMoney": "{column} ne contient pas un montant qu’Adminium peut compter exactement. Choisissez une colonne entière ou décimale.",
        "unit": "Indiquez si {column} contient des montants entiers ou des centimes.",
        "decimals": "{column} garde moins de décimales que la devise n’en demande. Choisissez une autre colonne.",
        "currency": "La connexion n’a pas de devise. Choisissez une colonne de devise ou une devise fixe, ou définissez la devise de la connexion dans ses réglages régionaux.",
        "unique": "Choisissez la colonne unique pour chaque paiement.",
        "methodValues": "Indiquez comment chaque moyen de paiement est écrit dans {column}.",
        "statusChoice": "{column} n’a pas de liste de valeurs. Choisissez une colonne de statut avec sa propre liste.",
        "statusWritable": "Adminium ne peut pas définir {column} : c’est une clé, un lien, une valeur calculée par Adminium ou une donnée personnelle.",
        "statusValue": "{column} n’a pas cette valeur. Choisissez-en une dans sa liste.",
        "personal": "{column} est une donnée personnelle et n’est jamais affichée sur la page de paiement.",
        "methodValueUnknown": "{column} n’a pas cette valeur. Choisissez-en une dans sa liste pour chaque moyen de paiement."
      },
      "may": {
        "read": "Il vous faut l’autorisation de lire {table} pour la configurer.",
        "update": "Il vous faut l’autorisation de modifier {table} pour la configurer.",
        "rowLimit": "Vous ne voyez que certaines lignes de {table} et ne pouvez donc pas rendre chaque ligne payable.",
        "create": "Il vous faut l’autorisation d’ajouter des lignes à la table des paiements pour la configurer.",
        "columnLimit": "Vous ne pouvez lire ou modifier que certaines colonnes de {table}, vous ne pouvez donc pas la configurer."
      },
      "method": {
        "card": "Cartes et portefeuilles",
        "bank": "Prélèvements et virements",
        "other": "Tout autre moyen en ligne"
      },
      "chooseColumn": "Choisir une colonne",
      "step1": "Combien est dû",
      "step2": "Où arrivent les paiements",
      "step3": "Ce que montre la page de paiement",
      "setUpTable": "Configurer une table",
      "chooseTableTitle": "Choisir une table",
      "connection": "Connexion",
      "chooseConnection": "Choisir une connexion",
      "table": "Table",
      "chooseTable": "Choisir une table",
      "amount": "Montant",
      "unitQuestion": "12000, c’est « douze mille » ou « 120.00 » ?",
      "wholeAmounts": "Montants entiers",
      "wholeHelp": "12000 vaut douze mille.",
      "cents": "Centimes",
      "centsHelp": "12000 vaut cent vingt.",
      "currency": "Devise",
      "currencyConnection": "La devise de la connexion",
      "currencyColumn": "Depuis une colonne",
      "currencyFixed": "Toujours une devise",
      "currencyColumnLabel": "Colonne de devise",
      "currencyCode": "Code de devise",
      "label": "Le numéro sous lequel le client le connaît",
      "kept": "Adminium garde les paiements",
      "keptHelp": "Adminium enregistre chaque paiement sur sa ligne. Vos tables restent telles quelles.",
      "own": "Cette table a sa propre table des paiements",
      "ownHelp": "Chaque paiement est écrit comme une ligne dans la table de votre choix.",
      "paymentsTable": "Table des paiements",
      "link": "La colonne qui nomme l’enregistrement",
      "date": "Date",
      "wayToPay": "Moyen de paiement",
      "methodValues": "Comment chaque moyen de paiement est écrit",
      "note": "Note",
      "voided": "Indicateur d’annulation",
      "unique": "Unique pour chaque paiement",
      "uniqueHelp": "Adminium l’utilise pour qu’un paiement ne soit jamais écrit deux fois.",
      "ownUnit": "La table des paiements compte en",
      "balance": "Colonne de solde de {table}",
      "balanceNeeded": "Une table qui garde ses propres paiements nomme son solde, sinon un enregistrement payé paraîtrait encore dû.",
      "optional": "Facultatif",
      "statusPaid": "Une fois payé en entier, mettre le statut à",
      "statusColumn": "Colonne de statut",
      "statusPaidValue": "Valeur une fois payé en entier",
      "statusRefunded": "Une fois remboursé en entier, mettre le statut à",
      "statusNoValues": "Donnez à cette colonne une liste de valeurs (dans le schéma de la table) pour l’utiliser comme statut.",
      "leaveAsIs": "Laisser tel quel",
      "pageFields": "Colonnes autorisées sur la page de paiement",
      "personal": "Personnel : jamais affiché",
      "amountShown": "Le montant et la devise sont toujours affichés.",
      "email": "E-mail du client (pour envoyer le lien de paiement)",
      "country": "Pays du client",
      "countryHelp": "Utilisé par les règles des Moyens de paiement.",
      "preview": "Aperçu",
      "previewOf": "Trois lignes de {table}",
      "previewSummary": "{count, plural, one {# problème} other {# problèmes}}",
      "previewWaiting": "Choisissez le montant pour voir trois lignes.",
      "previewIncomplete": "Terminez les choix ci-dessus pour voir trois lignes.",
      "becomes": "une fois payé, {column} devient {value}",
      "back": "Retour",
      "stepOf": "Étape {step} sur 3",
      "next": "Suivant",
      "turnOn": "Activer les paiements",
      "needsSaving": "À reconfigurer",
      "on": "Payable",
      "paused": "En pause",
      "intoOwn": "Dans sa propre table des paiements",
      "keptShort": "Adminium garde les paiements",
      "pauseLabel": "Paiements pour {table}",
      "stop": "Arrêter",
      "stopTitle": "Arrêter les paiements pour {table} ?",
      "stopBody": "Ses lignes ne peuvent plus être payées, et les liens de paiement déjà envoyés cessent de fonctionner. Les paiements déjà faits restent enregistrés.",
      "keep": "La garder payable",
      "title": "Ce qui peut être payé",
      "intro": "Les clients peuvent payer une ligne de ces tables avec un lien de paiement.",
      "setUp": "Configurer une table",
      "done": "{table} peut être payée maintenant.",
      "empty": "Aucune table n’est encore payable. Configurez-en une, ou installez une application au format facture.",
      "canBePaid": "Payable",
      "actions": "Actions",
      "ready": "Prête",
      "builtOn": "Construite au format facture",
      "needsUpdate": "Construite au format facture. Les paiements en ligne demandent la mise à jour de l’application ; les paiements à la main fonctionnent.",
      "previewHidden": "Les lignes ne sont montrées qu’à une personne qui peut configurer cette table.",
      "fromApp": "De {app} · activé et désactivé dans Apps"
    },
    "page": {
      "logoType": "Le logo doit être une image PNG, JPEG ou WebP.",
      "saved": "Page de paiement enregistrée",
      "title": "Ce que voient les clients",
      "intro": "Le nom, le logo et le contact sur chaque page de paiement.",
      "shopName": "Nom de la boutique",
      "shopNameNeeded": "La page de paiement a besoin d’un nom.",
      "logo": "Logo",
      "noLogo": "Pas encore de logo",
      "logoUploaded": "Logo téléversé",
      "upload": "Téléverser un logo",
      "removeLogo": "Retirer le logo",
      "logoHelp": "PNG, JPEG ou WebP. Un carré rend le mieux.",
      "email": "E-mail de contact",
      "emailInvalid": "Saisissez une adresse comme hello@example.com.",
      "phone": "Téléphone de contact",
      "country": "Pays de la boutique",
      "countryHelp": "Un code à deux lettres, comme DE. Les règles des Moyens de paiement l’utilisent quand le pays du client n’est pas connu.",
      "countryInvalid": "Saisissez un code à deux lettres, comme DE.",
      "lines": "Afficher les lignes de la facture sur la page de paiement",
      "providerBranding": "Les clients voient aussi le nom et le logo définis dans votre tableau de bord Stripe, sur la page Stripe.",
      "logoPending": "Logo téléversé. Enregistrez pour l’utiliser sur la page de paiement.",
      "where": "Où les clients paient",
      "whereStaff": "(votre adresse pour le personnel)",
      "whereCustomer": "(votre adresse pour les clients)",
      "whereNote": "Les liens de paiement utilisent toujours l’adresse que vous choisissez ici.",
      "whereNone": "Définissez d’abord l’adresse publique de ce serveur : les liens de paiement ont besoin d’une adresse que les clients peuvent atteindre.",
      "previewTitle": "Aperçu · facture",
      "previewFrame": "Aperçu de la page de paiement",
      "openPreview": "Ouvrir un aperçu complet",
      "previewNote": "Réservé à l’équipe. L’aperçu utilise un service de paiement fictif et ne fait circuler aucun argent.",
      "previewFailed": "L’aperçu complet n’a pas pu s’ouvrir. Réessayez."
    },
    "way": {
      "card": "Cartes",
      "sepa": "Prélèvement SEPA",
      "bankTransfer": "Virement bancaire",
      "cashOnDelivery": "Paiement à la livraison",
      "other": "Un autre moyen de paiement à la main",
      "acssDebit": "Prélèvement préautorisé (Canada)",
      "stripeTransfer": "Virement bancaire (Stripe)",
      "krCard": "Cartes coréennes",
      "crypto": "Cryptomonnaies"
    },
    "test": {
      "title": "Envoyer un paiement test",
      "intro": "Ouvre la page de paiement d’une facture fictive de {amount} dans un nouvel onglet.",
      "send": "Envoyer un paiement test",
      "waitingStripe": "En attente du paiement sur la page de paiement. Utilisez la carte de test Stripe {card}.",
      "waitingPaypal": "En attente du paiement sur la page de paiement. Un paiement test demande les identifiants d’un acheteur sandbox : Testing tools → Sandbox accounts sur le site pour développeurs de PayPal.",
      "again": "Rouvrir la page de paiement",
      "took": "{service} a encaissé {amount} (Test)",
      "webhook": "le webhook est arrivé",
      "noWebhook": "aucun webhook n’est arrivé : le paiement a été trouvé en interrogeant le service",
      "wouldRecord": "voici ce qui serait enregistré : un paiement de {amount}.",
      "wouldRecordWith": "voici ce qui serait enregistré : un paiement de {amount}, {paidWith}.",
      "nothingWritten": "Rien n’a été écrit dans vos tables.",
      "noWay": "Les clients ne voient ce service qu’une fois un moyen activé dans « Moyens de paiement ».",
      "openWays": "Ouvrir Moyens de paiement"
    },
    "activity": {
      "state": {
        "started": "Commencé",
        "paid": "Payé",
        "waiting": "En attente de la banque",
        "failed": "N'a pas abouti",
        "expired": "Expiré",
        "refunded": "Remboursé",
        "refundFailed": "Remboursement échoué",
        "disputed": "Litige"
      },
      "service": {
        "demo": "Service de démonstration"
      },
      "way": {
        "card": "Carte",
        "sepa": "Prélèvement SEPA"
      },
      "noRecord": "un enregistrement qui n'existe plus",
      "flag": {
        "notRecorded": "Payé chez {service}, non enregistré : {record} · {amount}.",
        "moreThanDue": "Payé, mais plus que ce qui est dû : {service} a prélevé {taken} pour {record}.",
        "otherCurrency": "Payé, mais dans une autre devise : {service} a prélevé {taken}, la facture était de {asked}.",
        "otherCurrencyRecord": "Payé, mais dans une autre devise : {service} a prélevé {taken}, {record} demandait {asked}.",
        "amountDiffers": "Payé, mais le montant diffère : {service} a prélevé {taken}, la facture était de {asked}.",
        "amountDiffersRecord": "Payé, mais le montant diffère : {service} a prélevé {taken}, {record} demandait {asked}.",
        "refundedThereNoRecord": "Remboursé dans le tableau de bord {service} : {amount}. Enregistré.",
        "refundedThere": "Remboursé dans le tableau de bord {service} : {amount} sur {record}. Enregistré.",
        "refundNotWritten": "{amount} remboursé, mais pas encore enregistré dans {record}. Une nouvelle tentative a lieu d’elle-même.",
        "refundRecordGone": "{amount} remboursé, mais le paiement remboursé n’est plus dans {record}. Rien n’a été enregistré.",
        "refundPastPaid": "Les remboursements sur {record} dépassent désormais ce qui a été payé. L’enregistrement indique ce qui a été payé comme remboursé, pas plus.",
        "refundOtherCurrency": "{amount} remboursé chez {service}, dans une autre devise que celle du paiement de {record}. Rien n’a été enregistré.",
        "voided": "Payé après l'annulation de la facture : {record} · {amount}.",
        "voidedRecord": "Payé après la suppression ou l'annulation de l'enregistrement : {record} · {amount}.",
        "modeMismatch": "Non retenu : {service} a répondu dans l'autre mode (test ou en direct) pour {record} · {amount}. Rien n'a été enregistré.",
        "paidTwice": "Payé deux fois : un paiement pour {record} · {amount} est arrivé alors qu'un autre était en cours. Les deux sont enregistrés.",
        "waitingLong": "En attente de la banque depuis {days} jours : {record} · {amount}.",
        "waitingLongWay": "En attente de la banque depuis {days} jours : {record} · {amount} ({way}).",
        "statusRefused": "Payé et enregistré, mais {record} n'est pas passé à l'état payé : {reason} Changez-le dans l'app, ou remboursez le paiement.",
        "recordChanged": "Un paiement enregistré a changé : {record} · {amount} n'est plus enregistré comme avant.",
        "disputed": "Litige : {record} · {amount}. Répondez-y dans le tableau de bord {service}.",
        "disputeLost": "Litige perdu : {amount} est revenu au client sur {record}. Enregistré comme remboursement.",
        "refundOwed": "Remboursement dû : {record} · {amount} a été annulé, et son remboursement n’a pas démarré tout seul. Remboursez-le, ou marquez-le comme vérifié."
      },
      "why": {
        "alreadyPaid": "La facture était déjà entièrement payée.",
        "alreadyPaidRecord": "L'enregistrement était déjà entièrement payé.",
        "notTaken": "{service} n'a pas indiqué le montant prélevé.",
        "notSent": "La facture n'avait pas encore été envoyée.",
        "refused": "Sa table n'a pas accepté le paiement."
      },
      "story": {
        "refundThere": "Remboursé dans le tableau de bord {service} : {amount}",
        "refundDispute": "Litige perdu — {amount} rendus au client",
        "refundStarted": "Remboursement de {amount} commencé",
        "refunded": "{service} indique : remboursé",
        "refundFailed": "{service} indique : le remboursement a échoué",
        "refundApplied": "Le solde de l'enregistrement en tient compte",
        "startedFor": "Commencé pour {amount}",
        "started": "Commencé",
        "onPayPage": "En attente que le client termine sur la page {service}",
        "waiting": "{service} indique : en attente de la banque",
        "failed": "{service} indique : n'a pas abouti",
        "nothingTaken": "Rien n'a été prélevé",
        "expired": "Le paiement {service} a expiré avant d'être réglé",
        "left": "Le client a quitté la page {service}",
        "abandoned": "Le paiement n'a jamais été ouvert",
        "paidAmount": "{service} indique : {amount} payé",
        "paid": "{service} indique : payé",
        "recorded": "Enregistré",
        "notRecorded": "Non enregistré : à examiner",
        "disputed": "Litige ouvert par le titulaire de la carte",
        "disputeAnswer": "Répondez-y dans le tableau de bord {service}",
        "disputeClosed": "Le litige est clos. Son issue figure dans le tableau de bord {service}.",
        "disputeWon": "Le litige a été gagné.",
        "disputeLost": "Le litige a été perdu : l’argent est revenu au client.",
        "refundDisputeWon": "Litige gagné — {amount} sont revenus",
        "refundAuto": "Remboursé automatiquement après une annulation gratuite : {amount}",
        "refundInApp": "Remboursement de {amount} lancé depuis le remboursement de l’application"
      },
      "checkedBy": "Vérifié par {name}",
      "someone": "quelqu'un",
      "checkedByNote": "Vérifié par {name} · {note}",
      "checkedByYou": "Vérifié par vous",
      "checkedByYouNote": "Vérifié par vous · {note}",
      "markChecked": "Marquer comme vérifié",
      "toast": {
        "checked": "Marqué comme vérifié",
        "copied": "Copié",
        "copyFailed": "Impossible de copier. Sélectionnez le texte et copiez-le.",
        "downloaded": "{file} téléchargé",
        "exportFailed": "Impossible d'exporter. Réessayez.",
        "refundRequested": "Remboursement de {amount} demandé.",
        "refundFailed": "Le remboursement de {amount} a échoué : {reason}"
      },
      "cancel": "Annuler",
      "noteRequired": "Note (obligatoire)",
      "note": "Note",
      "noteHelp": "La note reste sur cette ligne pour toute personne qui peut voir l'activité.",
      "notePlaceholder": "Qu'avez-vous vérifié ?",
      "noteNeeded": "Indiquez ce que vous avez vérifié.",
      "needsLook": "À examiner",
      "nothingNeedsLook": "Rien à examiner.",
      "silentNever": "Aucun webhook de {service} n'est encore arrivé. Adminium a trouvé un paiement en interrogeant {service}.",
      "silent": "Aucun webhook de {service} depuis {hours, plural, one {# heure} other {# heures}}. Adminium a trouvé un paiement en interrogeant {service}.",
      "openSetup": "Ouvrir la configuration",
      "loadFailed": "Impossible de charger les paiements",
      "tryAgain": "Réessayer",
      "refundOf": "Remboursement",
      "id": {
        "attempt": "Identifiant de tentative",
        "checkout": "Identifiant de paiement en ligne {service}",
        "payment": "Identifiant de paiement {service}",
        "refund": "Identifiant de remboursement {service}"
      },
      "payment": "Paiement",
      "close": "Fermer",
      "col": {
        "way": "Moyen de paiement",
        "service": "Service",
        "record": "Enregistrement",
        "when": "Quand",
        "what": "Quoi",
        "amount": "Montant",
        "state": "État",
        "mode": "Test ou en direct"
      },
      "whatHappened": "Ce qui s'est passé",
      "ids": "Identifiants",
      "copyId": "Copier {label}",
      "all": "Toute l'activité",
      "allSub": "Tentatives de paiement, paiements et remboursements",
      "filter": {
        "state": "État",
        "allStates": "Tous les états",
        "service": "Service",
        "allServices": "Tous les services",
        "way": "Moyen de paiement",
        "allWays": "Tous les moyens",
        "mode": "Test / En direct",
        "allModes": "Test et en direct",
        "from": "Du",
        "to": "Au"
      },
      "export": "Exporter en CSV",
      "loading": "Chargement des paiements",
      "noMatch": "Aucun paiement ne correspond à ces filtres.",
      "clearFilters": "Effacer les filtres",
      "emptyTitle": "Aucun paiement pour l'instant.",
      "emptyBody": "Quand des clients paient, les paiements apparaissent ici.",
      "older": "Charger des paiements plus anciens",
      "viewOnly": "Vous pouvez consulter les paiements. Demandez à une personne qui gère les paiements d'agir.",
      "countLabel": "{count, plural, one {# à examiner} other {# à examiner}}",
      "refundAmount": "Rembourser {amount}",
      "refund": "Rembourser"
    },
    "live": {
      "ready": "La clé réelle fonctionne",
      "readyBody": "Activer les paiements réels envoie les clients vers de vrais paiements. Tous les liens de test cessent alors de fonctionner.",
      "on": "Le mode réel est activé",
      "firstPayment": "Premier paiement réel reçu {when}",
      "unproven": "Le mode réel est activé, mais le webhook n’est pas encore confirmé.",
      "unprovenBody": "Adminium interroge {provider} plus souvent jusqu’à l’arrivée du premier événement réel.",
      "turnOff": "Désactiver les paiements réels",
      "turnOn": "Activer les paiements réels",
      "confirmTitle": "Activer les paiements réels ?",
      "confirmBody": "Les clients paieront de l’argent réel avec {provider}. Tous les liens de test cessent de fonctionner, et les pages de paiement test encore ouvertes sont fermées."
    },
    "disconnect": {
      "title": "Déconnecter {provider} ?",
      "waiting": "{count, plural, one {# paiement attend} other {# paiements attendent}} encore la banque",
      "refundable": "{count, plural, one {# paiement peut} other {# paiements peuvent}} encore être remboursés",
      "choice": "Que faire",
      "stop": "Arrêter les nouveaux paiements",
      "stopBody": "Aucun nouveau paiement ne démarre. Adminium garde la clé pour terminer les paiements en attente et effectuer les remboursements.",
      "remove": "Supprimer les clés",
      "removeBody": "Supprime les clés {provider} de ce serveur. Adminium ne peut plus terminer les paiements ni rembourser.",
      "removeWaiting": "{count, plural, one {# paiement attend} other {# paiements attendent}} encore la banque. Supprimer les clés quand même ? Il faudra les régler à la main.",
      "settle": "Oui, supprimer les clés et régler {count, plural, one {le # paiement} other {les # paiements}} à la main",
      "roll": "Supprimer la clé ici ne l’annule pas chez {provider}. Par précaution, renouvelez la clé dans votre tableau de bord {provider}.",
      "cancel": "Annuler",
      "typeName": "Saisissez {provider} pour confirmer"
    },
    "menu": {
      "check": "Vérifier les clés à nouveau",
      "disconnect": "Déconnecter…"
    },
    "clock": {
      "title": "L’horloge de ce serveur est décalée de {seconds} secondes par rapport à celle de {provider}.",
      "body": "Réglez l’heure du serveur automatiquement (NTP). Au-delà de cinq minutes, les messages de paiement de {provider} sont refusés."
    },
    "menuLabel": "Plus pour {service}",
    "apps": {
      "title": "Apps qui peuvent encaisser des paiements",
      "sub": "Chaque app installée qui peut demander aux clients de payer. Les paiements restent désactivés jusqu’à ce que vous les activiez.",
      "line": "Les clients paient : {tables}",
      "needsUpdate": "Mettez l’app à jour pour encaisser à nouveau des paiements.",
      "connectFirst": "Connectez d’abord un service de paiement",
      "canTake": "Peut encaisser des paiements",
      "on": "Activé",
      "off": "Désactivé",
      "confirmTitle": "Activer les paiements pour {app} ?",
      "confirmBody": "{app} demandera à ses clients de payer en ligne, via les services de paiement que vous avez connectés. Vous pouvez le désactiver à tout moment.",
      "cancel": "Annuler",
      "switchOn": "Activer",
      "toastOn": "Les paiements sont activés pour {app}.",
      "toastOff": "Les paiements sont désactivés pour {app}.",
      "empty": "Aucune app installée n’encaisse encore de paiements.",
      "viewOnly": "Vous pouvez voir les paiements. Demandez à une personne qui gère les paiements d’agir.",
      "tryAsCustomer": "Essayer {app} en tant que client"
    },
    "publicPaused": {
      "title": "Les paiements de vos applications sont en pause jusqu'à {time}",
      "body": "Des cartes ont été refusées depuis de nombreuses adresses en moins d'une heure : quelqu'un semble tester des cartes volées. En attendant, vos applications proposent leurs autres moyens de paiement ; les liens de paiement que vous envoyez fonctionnent toujours.",
      "resume": "Reprendre maintenant"
    },
    "rehearsal": {
      "title": "TEST · Répétition jusqu’à {time}",
      "body": "Les commandes que vous passez dans vos applications sont des données d’exemple, et vous les payez par des paiements de test. Leurs e-mails vous sont envoyés. Retirer les données d’exemple les enlève toutes.",
      "stop": "Arrêter la répétition"
    },
    "readers": {
      "pairTitle": "Associer un terminal de paiement",
      "service": "Service",
      "mode": "Mode",
      "test": "Test",
      "live": "Production",
      "name": "Nom",
      "namePh": "Comptoir avant",
      "location": "Emplacement",
      "enterCode": "Saisissez le code affiché par le terminal",
      "showCode": "Saisissez ce code sur le terminal, puis appuyez sur Terminé : {code}",
      "waiting": "Le terminal n’a pas encore pris le code.",
      "next": "Suivant",
      "done": "Terminé",
      "lastSeen": "Vu pour la dernière fois {when}",
      "online": "En ligne",
      "offline": "Hors ligne",
      "unpair": "Dissocier",
      "viewOnly": "Associer des terminaux de paiement demande l’autorisation « Configurer les paiements ».",
      "title": "Terminaux de paiement",
      "sub": "Les terminaux de votre comptoir. Chaque caisse choisit son terminal dans ses propres réglages.",
      "pair": "Associer un terminal",
      "empty": "Aucun terminal de paiement n’est associé."
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, one {Un document attend une mise à jour de module} other {# documents attendent une mise à jour de module}}",
      "item": "{document} : {addOn} ne le produit pas encore. Il sera créé dès que {addOn} sera mis à jour."
    }
  },
  "privacy": {
    "erasedPerson": "Personne effacée",
    "notice": {
      "httpsOnly": "Utilisez une adresse qui commence par https, par exemple https://www.example.com/privacy.",
      "loadFailed": "Les paramètres de confidentialité n’ont pas pu être chargés. Réessayez.",
      "saved": "Enregistré",
      "saveFailed": "L’avis de confidentialité n’a pas été enregistré. Réessayez.",
      "unset": "Renseignez les deux : ils seront affichés sur chaque formulaire, dans le chat et dans la bannière de cookies quand ceux-ci arriveront.",
      "heading": "Avis de confidentialité",
      "name": "Nom de l’entreprise",
      "namePlaceholder": "La raison sociale de votre entreprise",
      "url": "Adresse de l’avis de confidentialité",
      "help": "Affiché sur chaque formulaire, dans le chat et dans la bannière de cookies.",
      "save": "Enregistrer",
      "dpo": "Contact pour la confidentialité des données (facultatif)",
      "dpoPlaceholder": "confidentialite@votre-entreprise.fr",
      "dpoHelp": "À qui les personnes écrivent au sujet de leurs coordonnées, comme votre délégué à la confidentialité des données. Indiqué dans l’e-mail qui dit à une personne trouvée d’où viennent ses coordonnées.",
      "dpoError": "Utilisez une seule adresse e-mail, comme privacy@example.com.",
      "peopleFoundHeading": "Votre avis de confidentialité doit aussi indiquer",
      "peopleFoundSources": "{addOn} garde les coordonnées de travail de personnes. Dites d’où elles viennent :",
      "peopleFoundWebsite": "Le site web de l’entreprise elle-même",
      "peopleFoundRecipients": "Et qui reçoit ce qui est recherché : {hosts}"
    },
    "person": {
      "locked": "Ce serveur ne peut pas lire ses clés d’adresse (son secret a été changé) : personne ne peut être trouvé ni effacé. Demandez à la personne qui gère ce serveur.",
      "staffAddress": "Cette adresse appartient à un membre de l’équipe ici. Seule une personne qui gère la confidentialité de tout le serveur peut la rechercher ou l’effacer.",
      "copyOf": "{label} (copies)",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "Historique du consentement",
        "stopList": "Liste « Pas d’e-mail »",
        "campaignMail": "E-mails de campagne",
        "campaignFailures": "Envois de campagne échoués",
        "documents": "Documents",
        "invoices": "Factures",
        "payments": "Paiements",
        "paymentEvents": "Messages des services de paiement",
        "automationRuns": "Exécutions de règles",
        "notifications": "Notifications à l’équipe",
        "files": "Fichiers sur ses lignes",
        "appRows": "Lignes dans une app",
        "answers": "Réponses aux formulaires",
        "invitations": "Invitations aux enquêtes",
        "answerFiles": "Fichiers envoyés avec les réponses aux formulaires",
        "reviews": "Avis"
      },
      "onList": "oui",
      "rows": "{count, plural, one {# ligne} other {# lignes}}",
      "entries": "{count, plural, one {# entrée} other {# entrées}}",
      "group": {
        "gave": "Ce qu’elle vous a donné",
        "agreed": "Ce qu’elle a accepté ou demandé",
        "held": "Ce que l’entreprise conserve à son sujet"
      },
      "notAddress": "Ce n’est pas une adresse e-mail. Saisissez-en une comme nom@entreprise.com.",
      "findFailed": "La recherche n’a pas abouti. Réessayez.",
      "downloadQueued": "Le téléchargement est en préparation. Il apparaîtra sous Téléchargements quand il sera prêt.",
      "downloadFailed": "Le téléchargement n’a pas pu être demandé. Réessayez.",
      "q": "Adresse e-mail",
      "find": "Rechercher",
      "done": "Effacé. Enregistré dans le journal d’audit.",
      "filesFailed": "{count, plural, one {# fichier n’a pas pu être supprimé du stockage. Effacez à nouveau pour réessayer.} other {# fichiers n’ont pas pu être supprimés du stockage. Effacez à nouveau pour réessayer.}}",
      "none": "Rien ici pour cette adresse.",
      "noneSub": "Vérifiez l’orthographe, ou essayez une autre adresse utilisée par cette personne.",
      "audit": "Ouvrir le journal d’audit",
      "nameAt": "{name} · {company}",
      "openLabel": "Ouvrir {what}",
      "open": "Ouvrir",
      "download": "Tout télécharger",
      "downloadSub": "Un .zip de fichiers JSON et CSV.",
      "erase": "Effacer…",
      "answers": "{count, plural, one {# réponse} other {# réponses}}",
      "invitations": "{count, plural, one {# invitation} other {# invitations}}",
      "files": "{count, plural, one {# fichier} other {# fichiers}}",
      "chats": "{count, plural, one {# conversation} other {# conversations}}",
      "chatMessages": "{count, plural, one {# message} other {# messages}}",
      "reviews": "{count, plural, one {# avis} other {# avis}}"
    },
    "erase": {
      "goes": {
        "people": "{count, plural, one {# ligne} other {# lignes}} dans {label}",
        "copy": "{count, plural, one {# copie} other {# copies}} dans {label}",
        "outbox": "{count, plural, one {# e-mail} other {# e-mails}} dans {label}",
        "consent": "{count, plural, one {# entrée de consentement} other {# entrées de consentement}}",
        "campaignMail": "{count, plural, one {# e-mail de campagne} other {# e-mails de campagne}}",
        "files": "{count, plural, one {# fichier} other {# fichiers}}",
        "answers": "{count, plural, one {# réponse à un formulaire} other {# réponses à des formulaires}} dans {label}",
        "invitations": "{count, plural, one {# invitation à une enquête} other {# invitations à des enquêtes}} dans {label}, conservées sans l’adresse",
        "answerFiles": "{count, plural, one {# fichier envoyé} other {# fichiers envoyés}} avec des réponses à des formulaires dans {label}",
        "chats": "{count, plural, one {# conversation de chat} other {# conversations de chat}} dans {label}, avec leurs messages",
        "foundPeople": "{count, plural, one {# fiche} other {# fiches}} indiquant où la personne a été trouvée dans {label}, avec les e-mails qui l’en ont informée",
        "reviews": "{count, plural, one {# avis} other {# avis}} dans {label}, conservés sans leur nom"
      },
      "stays": {
        "forGood": "Conservé pour toujours.",
        "days": "{count, plural, one {Conservé # jour.} other {Conservé # jours.}}",
        "doNotEmail": "Son adresse reste sur la liste « Pas d’e-mail » sous forme de code, pour qu’elle ne reçoive plus jamais d’e-mail.",
        "lawHealth": "{count, plural, one {# ligne} other {# lignes}} dans {label}, car le droit de la santé l’exige.",
        "lawContract": "{count, plural, one {# ligne} other {# lignes}} dans {label}, car un contrat l’exige.",
        "lawSafety": "{count, plural, one {# ligne} other {# lignes}} dans {label}, car le droit de la sécurité l’exige.",
        "lawTax": "{count, plural, one {# ligne} other {# lignes}} dans {label}, car le droit fiscal l’exige.",
        "documents": "{count, plural, one {# document, tel qu’il a été envoyé.} other {# documents, tels qu’ils ont été envoyés.}}",
        "invoices": "{count, plural, one {# facture, car le droit fiscal l’exige.} other {# factures, car le droit fiscal l’exige.}}",
        "payments": "{count, plural, one {# enregistrement de paiement.} other {# enregistrements de paiement.}}",
        "paymentEvents": "{count, plural, one {# message d’un service de paiement.} other {# messages des services de paiement.}}",
        "automationRuns": "{count, plural, one {# exécution de règle dans l’historique des règles.} other {# exécutions de règles dans l’historique des règles.}}",
        "notifications": "{count, plural, one {# notification à l’équipe.} other {# notifications à l’équipe.}}",
        "campaignFailures": "{count, plural, one {# envoi de campagne échoué, conservé avec le journal d’envoi de la campagne.} other {# envois de campagne échoués, conservés avec le journal d’envoi de la campagne.}}",
        "exports": "Les exports de données que l’équipe a faits d’une table peuvent la contenir, jusqu’à l’expiration de chacun."
      },
      "mismatch": "Ce n’est pas la même adresse. Saisissez-la à nouveau.",
      "failed": "L’effacement n’est pas allé au bout. Effacez à nouveau pour le terminer : ce qui est fait reste fait.",
      "title": "Effacer tout ce qui concerne cette personne ?",
      "cancel": "Annuler",
      "previewFailed": "Ce qu’un effacement ferait n’a pas pu être déterminé. Fermez et réessayez.",
      "loading": "Calcul de ce qui part…",
      "goesLabel": "Ce qui part",
      "nothingGoes": "Rien dans les tables des apps ni dans les e-mails : seulement ce qui figure sous Ce qui reste.",
      "staysLabel": "Ce qui reste",
      "leftLabel": "Laissé tel quel",
      "leftSub": "Ces colonnes ne peuvent pas être vidées, leur contenu reste :",
      "leftRows": "{count, plural, one {# ligne} other {# lignes}}",
      "confirm": "Saisissez l’adresse pour confirmer",
      "eraseForGood": "Effacer définitivement"
    },
    "title": "Confidentialité et pages publiques",
    "tab": {
      "notice": "Avis de confidentialité",
      "person": "Les données d’une personne",
      "keeping": "Durée de conservation"
    },
    "keeping": {
      "consentHistory": "Historique du consentement",
      "untilErased": "Conservé jusqu’à l’effacement de la personne",
      "consentWhy": "Conservé, car il prouve ce qu’une personne a accepté ou demandé",
      "doNotEmail": "Liste « Pas d’e-mail »",
      "forGood": "Conservé pour toujours",
      "doNotEmailWhy": "Conservé sous forme de code une fois la personne effacée, pour qu’elle ne reçoive plus jamais d’e-mail",
      "loadFailed": "La durée de conservation n’a pas pu être chargée. Réessayez.",
      "heading": "Durée de conservation",
      "sub": "Ensuite, chaque élément est effacé.",
      "what": "Quoi",
      "keptFor": "Conservé",
      "answers": "Réponses aux formulaires — {addOn}",
      "answersMonths": "{count, plural, one {Conservées # mois} other {Conservées # mois}}",
      "answersUntilRemoved": "Conservées jusqu’à ce que quelqu’un les supprime",
      "answersWhy": "Réglé dans les paramètres de {addOn}. Les réponses plus anciennes sont supprimées chaque nuit.",
      "chatConversations": "Conversations du chat — {addOn}",
      "chatMonths": "{count, plural, one {Conservées # mois} other {Conservées # mois}}",
      "chatUntilRemoved": "Conservées jusqu’à ce que quelqu’un les supprime",
      "chatWhy": "Réglé dans les paramètres de {addOn}. Les conversations plus anciennes sont supprimées chaque nuit, avec leurs messages.",
      "views": "Comptes de vues",
      "viewsWhy": "Les vues de vos pages d’atterrissage et formulaires, par jour. Les jours plus anciens sont supprimés chaque nuit.",
      "visits": "Pages vues par un visiteur",
      "visitsWhy": "En mode Par visiteur, les pages qu’un visiteur a vues. Les visites plus anciennes sont supprimées chaque nuit, et toutes avec la personne.",
      "viewsMonths": "{count, plural, one {# mois} many {# mois} other {# mois}}",
      "viewsKeptFor": "Conservé : {what}",
      "viewsSave": "Enregistrer",
      "viewsSaved": "Enregistré",
      "viewsSaveFailed": "La durée de conservation n’a pas été enregistrée. Réessayez.",
      "foundPeople": "Personnes trouvées — {addOn}",
      "foundPeopleYears": "{count, plural, one {Conservées # an} other {Conservées # ans}}",
      "foundPeopleWhy": "Réglé dans les paramètres de {addOn}, à partir du moment où elles ont été trouvées ou de leur dernier message. Une personne qui n’a pas été informée de l’origine de ses coordonnées à sa date limite est alors supprimée."
    },
    "downloads": {
      "processing": "En préparation…",
      "ready": "Prêt",
      "failed": "Échec",
      "expired": "Expiré",
      "heading": "Téléchargements",
      "sub": "Vous seul pouvez les télécharger. Chacun est supprimé à son expiration.",
      "asked": "Demandé le {when}",
      "until": "Jusqu’au {when}",
      "getLabel": "Télécharger le fichier demandé le {when}",
      "get": "Télécharger"
    },
    "hub": {
      "heading": "Confidentialité et pages publiques",
      "body": "Votre avis de confidentialité, les données d’une personne et la durée de conservation.",
      "cta": "Ouvrir la confidentialité"
    },
    "websites": {
      "tab": "Vos sites web",
      "listHeading": "Sites web qui peuvent afficher vos formulaires et le chat",
      "addedBy": "Ajouté par {name} · {date}",
      "addedOn": "Ajouté le {date}",
      "remove": "Retirer",
      "removeLabel": "Retirer {url}",
      "removed": "{url} retiré",
      "removeFailed": "{url} n’a pas été retiré. Réessayez.",
      "none": "Aucun pour l’instant. Un formulaire ne s’affiche sur un autre site qu’une fois ce site sur cette liste.",
      "addLabel": "Ajouter un site web",
      "addHelp": "Un site web par ligne, commençant par https://.",
      "add": "Ajouter",
      "added": "Ajouté",
      "addFailed": "Les sites web n’ont pas été ajoutés. Réessayez.",
      "line": {
        "onePerLine": "Un site web par ligne, sans *",
        "https": "Utilisez https://",
        "address": "Ce n’est pas une adresse de site web",
        "path": "L’adresse seule, sans chemin",
        "self": "C’est l’adresse de ce serveur",
        "listed": "Déjà dans la liste",
        "ok": "Prêt à ajouter"
      },
      "tooMany": "La liste contient au plus {max} sites web. Retirez-en un d’abord.",
      "note": "Un site de la liste peut afficher vos formulaires et le chat dans un cadre. Il n’a jamais accès à vos données.",
      "embedHeading": "Mettez-le sur votre site web",
      "copy": "Copier",
      "copied": "Copié",
      "copyLabel": "Copier la ligne de chargement",
      "embedLine": "Ajoutez ensuite un formulaire ou le chat là où vous le voulez. Chaque formulaire a sa propre ligne dans son onglet Partager.",
      "loadFailed": "Les sites web n’ont pas pu être chargés. Réessayez.",
      "reach": {
        "heading": "Les visiteurs peuvent-ils atteindre vos pages publiques ?",
        "checked": "Vérifié {when}",
        "ok": "Les visiteurs peuvent atteindre {origin}",
        "badge": {
          "reachable": "Accessible",
          "proxy": "Réglage du proxy",
          "noAddress": "Aucune adresse"
        },
        "proxy": "Ce serveur est derrière un proxy qui masque l’adresse des visiteurs : les limites des formulaires ne peuvent pas fonctionner. Réglez {setting}.",
        "ask": "Demandez à la personne qui gère ce serveur de le régler et de le redémarrer.",
        "noAddress": "Ce serveur n’a pas d’adresse https publique. Les formulaires, le chat et les liens de désinscription en ont besoin.",
        "address": "Adresse publique de ce serveur :",
        "notSet": "(non définie)",
        "setIt": "La définir",
        "checkAgain": "Vérifier à nouveau",
        "loadFailed": "Impossible de vérifier si les visiteurs peuvent atteindre ce serveur. Réessayez."
      }
    },
    "reach": {
      "proxyUnchecked": "Si les visiteurs atteignent ce serveur par un proxy ou un répartiteur de charge, ils verront « non disponible » tant que le serveur n'a pas été configuré pour lui faire confiance. Le guide de votre hébergeur explique comment faire."
    },
    "counting": {
      "tab": "Comptage des visiteurs",
      "loadFailed": "Le comptage des visiteurs n’a pas pu être chargé. Réessayez.",
      "heading": "Comment les visiteurs sont comptés",
      "sub": "Sur vos pages d’atterrissage et vos formulaires. Le chat n’est pas compté.",
      "offTitle": "Désactivé",
      "offDesc": "Rien n’est compté.",
      "countsTitle": "Comptes seulement",
      "countsDesc": "Combien de fois chaque page et chaque étape ont été vues. Pas de cookie, pas de bannière. Ce sont des vues, pas des personnes ; les robots connus sont exclus.",
      "visitorTitle": "Par visiteur",
      "visitorDesc": "Retient les pages qu’un visiteur a vues et les lui associe s’il envoie un formulaire. Demande d’abord avec une bannière ; rien n’est gardé avant son oui.",
      "default": "Par défaut",
      "needsNotice": "Indiquez d’abord votre politique de confidentialité : la bannière y renvoie.",
      "setNotice": "Indiquer la politique de confidentialité",
      "since": "Le comptage a commencé le {date}.",
      "offNow": "Le comptage est désactivé. Ce qui a été compté reste jusqu’à la fin de sa durée.",
      "keptCounts": "Conservé : comptes de vues {counts, plural, one {# mois} many {# mois} other {# mois}}.",
      "keptVisitor": "Conservé : comptes de vues {counts, plural, one {# mois} many {# mois} other {# mois}} ; pages d’un visiteur {visits, plural, one {# mois} many {# mois} other {# mois}} ; supprimées avec la personne.",
      "bannerHeading": "La bannière",
      "bannerSub": "Affichée sur vos pages d’atterrissage et vos pages de formulaire avant que quoi que ce soit sur un visiteur ne soit gardé.",
      "languageButton": "Langue : {name}",
      "languages": "Variantes de langue",
      "editingNow": "En cours de modification",
      "ownWords": "Vos mots",
      "defaultWords": "Texte par défaut",
      "fieldTitle": "Titre",
      "fieldMessage": "Message",
      "fieldYes": "Bouton Oui",
      "fieldNo": "Bouton Non",
      "equal": "Les deux boutons se ressemblent, pour que dire non soit aussi simple que dire oui.",
      "preview": "Aperçu",
      "previewLabel": "Aperçu de la bannière",
      "previewTag": "page de formulaire",
      "privacyNotice": "Politique de confidentialité",
      "save": "Enregistrer",
      "saved": "Enregistré",
      "saveFailed": "Ceci n’a pas pu être enregistré. Réessayez.",
      "cancel": "Annuler",
      "downTitle": "Arrêter le comptage par visiteur ?",
      "downBody": "{count, plural, one {Cela supprime maintenant l’historique des pages de # visiteur.} many {Cela supprime maintenant l’historique des pages de # visiteurs.} other {Cela supprime maintenant l’historique des pages de # visiteurs.}}",
      "downConfirm": "Supprimer et enregistrer",
      "downDone": "{count, plural, one {Enregistré. L’historique des pages de # visiteur a été supprimé.} many {Enregistré. L’historique des pages de # visiteurs a été supprimé.} other {Enregistré. L’historique des pages de # visiteurs a été supprimé.}}"
    },
    "sources": {
      "visits": "Pages vues",
      "visitsCount": "{count, plural, one {# visite de page} many {# visites de page} other {# visites de page}}",
      "visitsGoes": "{count, plural, one {# visite de page} many {# visites de page} other {# visites de page}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "Autre service",
      "signingKey": "Clé de signature",
      "signingKeyPaste": "Collez la clé de signature de {service}",
      "signingKeySaved": "Clé de signature enregistrée.",
      "verificationKey": "Clé de vérification",
      "verificationKeyPaste": "Collez la clé de vérification de {service}",
      "verificationKeySaved": "Clé de vérification enregistrée.",
      "topicArn": "ARN de la rubrique",
      "topicArnPaste": "Collez l’ARN de la rubrique de {service}",
      "topicArnSaved": "ARN de la rubrique enregistré.",
      "setOn": "Défini le {date}",
      "failed": "Ce n’a pas été enregistré. Réessayez.",
      "invalid": "Ce n’a pas été enregistré. Vérifiez ce que vous avez collé et réessayez.",
      "replace": "Remplacer",
      "copyThese": "Copiez-les dans {service}",
      "user": "Nom d’utilisateur",
      "copyUser": "Copier le nom d’utilisateur",
      "password": "Mot de passe",
      "copyPassword": "Copier le mot de passe",
      "shownOnce": "Affichés une seule fois. « Remplacer » en crée de nouveaux et désactive ceux-ci.",
      "save": "Enregistrer",
      "title": "Rebonds et signalements de spam",
      "body": "Votre service d’e-mail indique à Adminium quand un e-mail rebondit ou est signalé comme spam, et cette adresse est ajoutée à la liste « Pas d’e-mail ».",
      "service": "Votre service d’e-mail",
      "otherNote": "Les e-mails refusés à l’envoi sont tout de même détectés. Ajoutez les autres rebonds à la main à la liste « Pas d’e-mail ».",
      "paste": "Collez cette adresse dans {service}",
      "noOrigin": "Définissez d’abord l’adresse des liens dans les e-mails : votre service d’e-mail en a besoin pour joindre ce serveur.",
      "setOrigin": "Définir l’adresse",
      "copyAddress": "Copier l’adresse",
      "nothingYet": "Rien n’est encore arrivé",
      "lastNotice": "Dernier avis {ago}"
    },
    "copied": "Copié dans le presse-papiers.",
    "dne": {
      "why": {
        "link": "Désabonné par le lien",
        "spam": "Signalé comme spam",
        "bounce": "Rebond",
        "hand": "Ajouté à la main",
        "relayUnsubscribe": "Désabonné via le service d’e-mail",
        "oldMark": "Désabonné avant la tenue des registres",
        "leadFinder": "Opposition via Lead finder",
        "erased": "Effacé sur demande"
      },
      "addedBy": "Ajoutée par {name}",
      "leadFinder": "Lead finder",
      "add": "Ajouter des adresses",
      "title": "Liste « Pas d’e-mail »",
      "loadFailed": "La liste n’a pas pu être chargée. Réessayez.",
      "empty": "Personne n’est encore sur la liste.",
      "search": "Rechercher des adresses",
      "whyLabel": "Motif",
      "whyAny": "Motif : tous",
      "count": "{count, plural, one {# entrée} other {# entrées}}",
      "col": {
        "address": "Adresse",
        "why": "Motif",
        "when": "Quand",
        "from": "Provenance",
        "actions": "Actions"
      },
      "noMatch": "Aucune entrée ne correspond.",
      "erased": "Personne effacée — conservée pour ne plus jamais lui écrire",
      "remove": "Retirer",
      "more": "Afficher plus",
      "added": "{added, plural, one {# adresse ajoutée} other {# adresses ajoutées}}",
      "notAddresses": "Pas des adresses, ignorées : {list}",
      "already": "{count, plural, one {# était déjà sur la liste} other {# étaient déjà sur la liste}}",
      "removed": "{address} ne figure plus sur la liste.",
      "addFailed": "Les adresses n’ont pas été ajoutées. Réessayez.",
      "addresses": "Adresses",
      "onePerLine": "Une adresse par ligne",
      "removeFailed": "L’adresse n’a pas été retirée. Réessayez.",
      "removeTitle": "Retirer de la liste ?",
      "removeBody": "Cette personne ne recevra à nouveau des e-mails marketing que si elle donne de nouveau son accord."
    },
    "close": "Fermer",
    "cancel": "Annuler",
    "dkim": {
      "makeFailed": "La clé n’a pas pu être créée. Réessayez.",
      "checking": "Vérification de {domain} dans le DNS…",
      "checkAgain": "Vérifier à nouveau",
      "label": "Signer les e-mails marketing (DKIM)",
      "unusable": "Cette clé ne fonctionne plus sur ce serveur. Créez-en une nouvelle et publiez son enregistrement.",
      "make": "Créer une clé",
      "copy": "Copier l’enregistrement DNS",
      "found": "Trouvé dans le DNS",
      "notFound": "Pas encore trouvé — le DNS peut prendre une heure"
    },
    "postal": {
      "label": "Adresse postale",
      "sub": "Obligatoire pour les e-mails marketing.",
      "error": "300 caractères au maximum."
    },
    "replyTo": {
      "label": "Les réponses aux e-mails marketing vont à",
      "error": "Saisissez une adresse e-mail, par exemple hello@example.com."
    },
    "dns": {
      "unchecked": "Le DNS n’a pas pu être interrogé",
      "asking": "Interrogation du DNS…"
    },
    "heading": "E-mails marketing",
    "freeMail": "Impossible d’envoyer des e-mails marketing : utilisez votre propre domaine.",
    "dmarc": {
      "label": "DMARC",
      "found": "Trouvé :",
      "notFound": "Introuvable",
      "howTo": "Comment ajouter un enregistrement DMARC"
    },
    "sheet": {
      "titlePlain": "Paramètres e-mail",
      "refused": "Vous ne pouvez pas modifier les paramètres e-mail de cette table.",
      "loadFailed": "Ces paramètres n’ont pas pu être chargés. Réessayez.",
      "saved": "Paramètres e-mail enregistrés.",
      "saveFailed": "Les paramètres n’ont pas été enregistrés. Réessayez.",
      "title": "Paramètres e-mail de {table}",
      "subtitle": "{table} — {app}",
      "canEmail": "Peut recevoir des e-mails des campagnes",
      "emailColumn": "Colonne e-mail",
      "nameColumn": "Colonne du nom",
      "existingHeading": "Clients existants",
      "existing": "Les clients existants peuvent recevoir des e-mails marketing sans cocher de case",
      "existingBody": "Au Royaume-Uni, dans l’UE et au Canada (pendant deux ans après un achat), vous pouvez écrire à vos propres clients au sujet de choses similaires si vous leur avez proposé de refuser lorsque vous avez pris leur adresse, et dans chaque e-mail. Cela ne s’applique pas partout :",
      "guide": "consultez le guide",
      "customer": "Qui compte comme client",
      "tick": "J’ai proposé un moyen de refuser lorsque nous avons pris leur adresse",
      "save": "Enregistrer"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "Adresse",
        "detail": "Détail",
        "person": "Personne",
        "state": "État",
        "time": "Heure"
      },
      "csv": "Télécharger le CSV",
      "detail": {
        "afterSending": "Après l’envoi",
        "otherService": "votre service d’e-mail",
        "reportedBy": "Signalé par {service}",
        "willRetry": "{reason} — nouvel essai prévu"
      },
      "empty": "Personne dans cet état.",
      "filter": {
        "all": "Tous",
        "bounced": "Rebonds",
        "failed": "Échecs",
        "sent": "Envoyés",
        "skipped": "Ignorés",
        "spam": "Signalés comme spam",
        "unsubscribed": "Désabonnés",
        "waiting": "En attente",
        "notSent": "Non envoyés"
      },
      "filterLabel": "Filtrer par état",
      "loadFailed": "Le journal d’envoi n’a pas pu être chargé. Réessayez.",
      "more": "Afficher plus",
      "runOf": "Envoyé le {when}",
      "search": "Rechercher des personnes ou des adresses",
      "state": {
        "bounced": "Rebond",
        "failed": "Échec",
        "sent": "Envoyé",
        "skippedAddressChanged": "Ignoré — adresse modifiée",
        "skippedErased": "Ignoré — effacé sur demande",
        "skippedList": "Ignoré — liste « Pas d’e-mail »",
        "skippedMailOff": "Ignoré — e-mails de campagne désactivés",
        "skippedNotAgreed": "Ignoré — n’a pas accepté",
        "skippedNotMarked": "Ignoré — aucun moyen de refuser proposé",
        "skippedOutOfReach": "Ignoré — plus accessible",
        "skippedNotTold": "Ignoré — personne trouvée, pas encore informée",
        "skippedReserved": "Ignoré — adresse de test",
        "skippedReview": "Ignoré — en attente de vérification",
        "skippedSample": "Ignoré — ligne d’exemple",
        "spam": "Signalé comme spam",
        "unsubscribed": "Désabonné",
        "waiting": "En attente",
        "notSent": "Non envoyé — l’envoi a été arrêté"
      },
      "summary": {
        "bounced": "Rebonds",
        "failed": "Échecs",
        "sent": "Envoyés",
        "skipped": "Ignorés",
        "spam": "Signalés comme spam",
        "unsubscribed": "Désabonnés",
        "waiting": "En attente",
        "notSent": "Non envoyés"
      },
      "tab": "Journal d’envoi",
      "tabEdit": "Modifier",
      "tabs": "Campagne",
      "whichSend": "Quel envoi"
    },
    "send": {
      "allRows": "Tout {table}",
      "anHour": "par heure",
      "atMost": "Au plus",
      "breakdown": {
        "awaitingReview": "cochés avant la tenue des registres — en attente de vérification",
        "consent": "peuvent recevoir un e-mail pour : {purpose}",
        "doNotEmail": "sur la liste « Pas d’e-mail » — ignorés",
        "existing": "clients existants",
        "noAddress": "sans adresse — ignorés",
        "notAgreed": "n’ont pas accepté — ignorés",
        "notMarked": "clients à qui aucun moyen de refuser n’a été proposé — ignorés",
        "reserved": "adresses de test — ignorées",
        "sample": "lignes d’exemple — ignorées",
        "title": "Répartition"
      },
      "clicks": "Compter les clics sur les liens",
      "clicksHint": "Chaque lien passe d’abord par ce serveur, afin que le journal d’envoi indique qui a cliqué. Désactivé tant que vous ne l’activez pas.",
      "count": "{count, plural, one {# destinataire} other {# destinataires}} · {skipped} ignorés",
      "estimate": "Environ {hours, plural, one {# heure} other {# heures}} pour {count, plural, one {# personne} other {# personnes}}.",
      "existing": "Aussi les clients existants qui n’ont pas coché",
      "existingByOther": "Là où la loi le permet. {name} a activé ceci pour {table} le {date}.",
      "existingByYou": "Là où la loi le permet. Vous avez activé ceci pour {table} le {date}.",
      "existingSub": "Là où la loi le permet.",
      "fast": "Aussi vite que votre serveur de messagerie le permet",
      "fix": {
        "addAddress": "Ajouter l’adresse",
        "changeSender": "Changer d’expéditeur",
        "checkAgain": "Vérifier à nouveau",
        "howToAdd": "Comment en ajouter un",
        "makeKey": "Créer une clé",
        "setAddress": "Définir l’adresse"
      },
      "footer": {
        "business": "votre entreprise",
        "locked": "Ajoutées à chaque e-mail marketing. Vous ne pouvez pas les retirer.",
        "noPostal": "Votre adresse postale (pas encore définie : les e-mails marketing l’attendent)",
        "newsletter": "Se désabonner de la newsletter de {business}"
      },
      "marketingLine": "Ceci est un e-mail marketing. Chaque exemplaire contient un lien de désabonnement, et la liste « Pas d’e-mail » est toujours ignorée.",
      "only": "Seulement ceux-ci",
      "perHour": "E-mails par heure",
      "purpose": {
        "newsletter": "Newsletter",
        "surveys": "Enquêtes"
      },
      "refusal": {
        "dnsUnchecked": "Le DNS de {domain} n’a pas pu être interrogé, donc son enregistrement DMARC n’a pas pu être vérifié. Réessayez dans un instant.",
        "freeMail": "{address} ne peut pas envoyer d’e-mails marketing. Utilisez une adresse de votre propre domaine.",
        "noDmarc": "{domain} n’a pas encore d’enregistrement DMARC, donc les e-mails marketing ne peuvent pas encore partir.",
        "noPostalAddress": "Ajoutez d’abord votre adresse postale à l’expéditeur. Dans de nombreux pays, la loi l’exige dans chaque e-mail marketing.",
        "noPublicAddress": "Ce serveur n’a pas d’adresse publique, donc les liens de désabonnement ne fonctionneraient pas.",
        "notAligned": "{domain} n’a pas encore de clé de signature (DKIM) à vous dans le DNS, donc les e-mails marketing ne peuvent pas encore partir.",
        "yourDomain": "Votre domaine",
        "yourSender": "Votre expéditeur"
      },
      "refused": {
        "cannotRead": "Vous ne pouvez plus lire {table}, vous ne pouvez donc pas y envoyer.",
        "cannotSend": "Vous ne pouvez plus envoyer de campagnes.",
        "existingOff": "Les clients existants ne sont pas activés pour {table}.",
        "hidden": "Votre rôle n’affiche pas les adresses de {table}, vous ne pouvez donc pas y envoyer.",
        "masked": "Vous voyez les adresses de {table} masquées, vous ne pouvez donc pas y envoyer.",
        "notPeople": "{table} ne peut pas recevoir d’e-mails de campagne.",
        "viewGone": "Cette vue n’existe plus. Choisissez-en une autre.",
        "viewHiddenColumn": "Cette vue filtre selon une colonne que votre rôle ne voit pas. Choisissez-en une autre.",
        "viewSearch": "Cette vue contient une recherche : elle écrirait à plus de personnes qu’elle n’en affiche. Choisissez-en une autre."
      },
      "review": {
        "back": "Retour à « Envoyer la campagne »",
        "card": "{count, plural, one {# personne dit} other {# personnes disent}} oui mais {count, plural, one {a été cochée} other {ont été cochées}} avant la tenue des registres. Les confirmer avant l’envoi ?",
        "confirm": "Confirmer",
        "confirmed": "Confirmé",
        "count": "{confirmed} confirmés · {left} écartés · {open} à décider",
        "done": "Terminé",
        "failed": "Toutes les réponses n’ont pas été enregistrées. Réessayez.",
        "forbidden": "Vous ne pouvez pas modifier {table}, vous ne pouvez donc pas répondre pour ses personnes.",
        "leaveOut": "Écarter",
        "leftOut": "Écarté",
        "listLabel": "Personnes à vérifier",
        "loadFailed": "La liste n’a pas pu être chargée. Réessayez.",
        "more": "Les {shown} premiers sur {total} : répondez pour ceux-ci, les suivants viendront ensuite.",
        "open": "Vérifier les {count}",
        "ticked": "Coché avant la tenue des registres",
        "tickedBy": "Coché par {name}",
        "tickedByOn": "Coché par {name} · {date}",
        "tickedOn": "Coché le {date}",
        "title": "Vérifier les {count}",
        "undo": "Annuler"
      },
      "run": {
        "frozen": "Les modifications que vous faites maintenant s’appliquent au prochain envoi, pas à celui-ci.",
        "keep": "Continuer l’envoi",
        "of": "{done} sur {total}",
        "pause": "Mettre l’envoi en pause",
        "pauseFailed": "L’envoi n’a pas pu être mis en pause. Réessayez.",
        "paused": "En pause",
        "resume": "Reprendre l’envoi",
        "resumeFailed": "L’envoi n’a pas pu reprendre. Réessayez.",
        "sending": "Envoi en cours",
        "stop": "Arrêter l’envoi",
        "stopBody": "{count, plural, one {# personne ne le recevra pas} other {# personnes ne le recevront pas}}. Un envoi arrêté ne peut pas être relancé.",
        "stopFailed": "L’envoi n’a pas pu être arrêté. Réessayez.",
        "stopTitle": "Arrêter définitivement ?",
        "stopped": "Arrêté. {count, plural, one {# personne ne le recevra pas} other {# personnes ne le recevront pas}}.",
        "stoppedOther": "Le dernier envoi s’est arrêté avant la fin : la personne qui l’a envoyé ne peut peut-être plus écrire à cette table.",
        "stoppedRefused": "Le dernier envoi s’est arrêté : {reason}"
      },
      "scheduledCapped": "{name} part le {day} à {time}, au plus {rate} par heure.",
      "settingsFor": "Paramètres e-mail de {table}",
      "speed": "Vitesse d’envoi",
      "switchedOff": "Désactivées",
      "switchedOffItem": "{table} : ouvrir ses paramètres e-mail",
      "table": "Table",
      "tableName": "{table} — {app}",
      "tablePeople": "Personnes d’une table",
      "why": "Pourquoi vous écrivez",
      "withRecord": "Envoyer aux {count} avec une preuve",
      "dialog": {
        "cancelFailed": "Annulation impossible",
        "cancelSchedule": "Annuler la programmation",
        "cancelled": "Programmation annulée",
        "chipScheduled": "Programmé · {when}",
        "count": "{total, plural, one {# destinataire} other {# destinataires}}",
        "countFailed": "Impossible de compter les destinataires",
        "counting": "Comptage des destinataires…",
        "done": "Terminé",
        "failed": "La campagne n’a pas pu être envoyée.",
        "note": "Les variables sont remplies par destinataire — {token} devient le nom de chaque personne.",
        "now": "Maintenant",
        "pastTime": "Choisissez un moment dans le futur.",
        "rolesHint": "Tout le monde, ou seulement les titulaires des rôles choisis.",
        "schedule": "Programmer",
        "scheduleAction": "Programmer la campagne",
        "scheduleAt": "Envoyer le",
        "scheduledBody": "{name} partira le {when}.",
        "scheduledTitle": "Campagne programmée !",
        "send": "Envoyer la campagne",
        "sendTo": "Envoyer à",
        "sending": "Envoi…",
        "sentBody": "{name} est en route vers {count, plural, one {# destinataire} other {# destinataires}}.",
        "sentTitle": "Campagne envoyée !",
        "title": "Envoyer la campagne",
        "unfilled": "Rien ne remplit {names} : chaque destinataire le recevrait tel quel. Donnez-lui un texte de secours dans l’éditeur, ou retirez-le.",
        "when": "Quand",
        "workspaceUsers": "Utilisateurs de ce serveur"
      }
    }
  },
  "workspaceSender": {
    "title": "Expéditeur de {workspace}",
    "subtitle": "Les e-mails concernant les enregistrements des bases de données de cet espace de travail partent de cet expéditeur.",
    "close": "Fermer",
    "loading": "Chargement",
    "accepted": {
      "title": "Adresses depuis lesquelles ce serveur peut envoyer",
      "domains": "Toute adresse sur :",
      "addresses": "Ou exactement :"
    },
    "noMail": {
      "title": "Ce serveur n’a pas encore d’expéditeur",
      "body": "Configurez d’abord l’e-mail dans les Paramètres. D’ici là, un espace de travail ne peut pas avoir son propre expéditeur.",
      "action": "Ouvrir les paramètres e-mail"
    },
    "name": {
      "label": "Nom de l’expéditeur",
      "helper": "Le nom sous lequel l’e-mail est envoyé, par exemple Kiln Street Pottery."
    },
    "from": {
      "label": "Adresse d’expédition",
      "helper": "Une adresse sur l’un des domaines ci-dessus."
    },
    "replyTo": {
      "label": "Adresse de réponse",
      "helper": "Où vont les réponses. Laissez vide pour l’adresse d’expédition."
    },
    "postal": {
      "label": "Adresse postale",
      "helper": "Imprimée au bas des e-mails marketing de cet espace de travail. Laissez vide pour celle du serveur."
    },
    "sharedList": "La liste d’exclusion e-mail appartient à tout le serveur : une personne qui se désabonne d’une entreprise ne reçoit plus d’e-mail marketing d’aucune entreprise de ce serveur.",
    "refusal": {
      "notSendingDomain": "Ce serveur ne peut envoyer que depuis {accepted}. Utilisez une adresse de ce type.",
      "noMail": "Ce serveur n’a pas encore d’expéditeur. Configurez d’abord l’e-mail dans les Paramètres.",
      "notAnAddress": "Saisissez une seule adresse e-mail, par exemple hello@example.com."
    },
    "failed": "L’expéditeur n’a pas pu être enregistré. Réessayez.",
    "footer": {
      "own": "Ses e-mails partent de {from}.",
      "server": "Tant qu’aucune adresse d’expédition n’est enregistrée, ses e-mails partent de l’expéditeur du serveur."
    },
    "clear": "Utiliser l’expéditeur du serveur",
    "cancel": "Annuler",
    "save": "Enregistrer l’expéditeur",
    "docsLink": "Quel expéditeur un e-mail utilise"
  },
  "saveApp": {
    "step": {
      "database": "Base de données",
      "include": "Contenu",
      "about": "À propos de l’application",
      "check": "Vérification",
      "download": "Téléchargement"
    },
    "progress": "Progression de l’enregistrement comme application",
    "loading": "Lecture de la base de données…",
    "footerStep": "Étape {n} sur {total}",
    "footerStepKey": "Étape {n} sur {total} · {key}",
    "include": {
      "nothingChanges": "L’enregistrement ne change rien sur ce serveur.",
      "title": "Contenu",
      "body": "Décochez un élément pour l’exclure. Les lignes ne sont incluses que là où vous les choisissez.",
      "searchLabel": "Rechercher dans le contenu",
      "search": "Rechercher des tables, pages, rôles…",
      "nothing": "Rien à inclure",
      "showMore": "Afficher {count} de plus",
      "paymentsBody": "Quelles tables encaissent des paiements, et comment. Les clés de paiement ne vont jamais dans le fichier.",
      "instanceBody": "L’apparence, le logo, les langues, les textes modifiés et les e-mails système édités. Le nouveau serveur ne les applique que si la personne qui installe les coche.",
      "pageMade": "Telle qu’Adminium l’a créée",
      "pageChanged": "Modifiée à la main",
      "pagesNote": "{total, plural, one {# page} other {# pages}} : {made} telles qu’Adminium les a créées, {changed} modifiées à la main.",
      "brought": "Inclus avec : {names}",
      "columns": "{count, plural, one {# colonne} other {# colonnes}}",
      "rows": "{count, plural, one {# ligne} other {# lignes}}",
      "rowsAbout": "{count, plural, one {environ # ligne} other {environ # lignes}}",
      "rowsFor": "Lignes de {table}",
      "rowsNone": "Aucune",
      "rowsStarting": "Lignes de départ",
      "rowsSample": "Lignes d’exemple",
      "leftOut": "Exclu",
      "rowsNotYours": "Vous ne pouvez pas lire {table}, ses lignes ne peuvent donc pas être incluses. Sa structure, si.",
      "chooseWhich": "{rows} lignes — choisissez lesquelles ({cap})",
      "whichRows": "Quelles {cap} lignes de {table}",
      "pageOrder": "L’ordre de la page",
      "byView": "Vue enregistrée : {view}",
      "personal": "Personnelle :",
      "included": "— inclus",
      "leftOutDash": "— exclu",
      "leaveThemOut": "Les exclure",
      "includeThem": "Les inclure",
      "secretLike": "{count, plural, one {ressemble à une clé} other {ressemblent à des clés}}",
      "leaveItOut": "{count, plural, one {L’exclure} other {Les exclure}}",
      "includeIt": "{count, plural, one {L’inclure} other {Les inclure}}"
    },
    "done": "Terminé",
    "download": {
      "done": "{file} téléchargé",
      "failed": "Le fichier n’a pas pu être téléchargé",
      "button": "Télécharger",
      "body": "{app} {version} est enregistrée dans un fichier. Téléchargez-le pour l’installer sur un autre serveur.",
      "fingerprint": "Empreinte",
      "copied": "Empreinte copiée",
      "copyFailed": "L’empreinte n’a pas pu être copiée",
      "copy": "Copier",
      "keep": "Conservez l’empreinte avec le fichier. Le nouveau serveur la demande pour vérifier que le fichier est bien celui que vous avez enregistré."
    },
    "cancel": "Annuler",
    "back": "Retour",
    "save": "Enregistrer",
    "continue": "Continuer",
    "database": {
      "title": "Base de données",
      "body": "Une application décrit une seule base de données.",
      "none": "Aucune base de données n’est encore connectée à ce serveur.",
      "tables": "Tables : {count}",
      "other": "Autres bases de données"
    },
    "about": {
      "title": "À propos de l’application",
      "body": "Le nom et la présentation de l’application là où elle est installée.",
      "name": "Nom",
      "key": "Clé",
      "keyFree": "Aucune autre application n’utilise {key}",
      "version": "Version",
      "lastSaved": "Dernier enregistrement : {last} le {date}. Celle-ci : {next}.",
      "description": "Description",
      "label": "Créée chez",
      "labelHint": "Affiché là où l’application est installée. Indiquez un nom, pas une adresse.",
      "labelPlaceholder": "Le nom de ce serveur",
      "nameMissing": "Donnez un nom à l’application.",
      "keyShape": "Une clé compte de 2 à 80 lettres minuscules, chiffres et -, et commence par une lettre.",
      "keyTaken": "Cette clé appartient à une application sur adminium.dev. Choisissez-en une autre.",
      "keyElsewhere": "Cette clé a été enregistrée depuis une autre base de données. Choisissez-en une autre.",
      "versionShape": "Une version se compose de trois nombres, comme 1.2.0.",
      "versionSaved": "{version} a déjà été enregistrée. Une version enregistrée ne peut pas l’être à nouveau.",
      "versionOlder": "{version} est antérieure à {last}, la dernière enregistrée. Utilisez une version supérieure.",
      "labelAddress": "Cela ressemble à une adresse. Indiquez un nom, pas une adresse.",
      "icon": "Icône"
    },
    "group": {
      "tables": "Tables",
      "pages": "Pages",
      "roles": "Rôles",
      "automations": "Automatisations",
      "emailTemplates": "Modèles d’e-mail",
      "documents": "Documents",
      "reports": "Rapports",
      "invoiceLayouts": "Mises en page de facture",
      "scheduledReports": "Rapports planifiés",
      "publicEndpoints": "Accès public",
      "views": "Vues enregistrées",
      "payments": "Configuration des paiements",
      "instance": "Apparence et textes de ce serveur"
    },
    "views": {
      "sharedOf": "{shared} sur {total} partagées",
      "isShared": "Partagée dans l’application",
      "notShared": "Non partagée · voir Vérification",
      "shared": "{shared} sur {total}"
    },
    "deps": {
      "title": "D’autres éléments utilisent {name}",
      "body": "Si {name} est exclu, ces éléments perdent ce vers quoi ils pointent.",
      "group": "{group} ({count})",
      "links": "Tables qui y sont liées ({count})",
      "leaveAll": "Tout exclure",
      "keepColumns": "Garder les colonnes, supprimer les liens",
      "keep": "Garder {name}"
    },
    "check": {
      "noteProblems": "Corrigez ce qui bloque l’enregistrement pour enregistrer.",
      "noteSecret": "Effacez ou excluez le secret enregistré pour enregistrer.",
      "noteChoices": "{count, plural, one {Faites # choix pour enregistrer.} other {Faites # choix pour enregistrer.}}",
      "body": "Ce qui va dans le fichier, et ce qui vous attend d’abord.",
      "blocks": "Bloque l’enregistrement",
      "choices": "Choix requis",
      "after": "Après l’installation",
      "info": "Pour information",
      "checking": "Nouvelle vérification du fichier…",
      "backToInclude": "Retour à « Contenu »",
      "afterNote": "Les mots de passe, clés et adresses ne sont jamais dans le fichier. Le nouveau serveur les liste jusqu’à ce qu’ils soient renseignés.",
      "undo": "Annuler",
      "views": "{count, plural, one {# vue enregistrée appartient à une personne. Partagez-la dans l’application pour l’emporter.} other {# vues enregistrées appartiennent à des personnes. Partagez une vue dans l’application pour l’emporter.}}",
      "answer": {
        "makeShared": "Partager",
        "carry": "Transmettre en texte",
        "leaveOut": "L’exclure",
        "clear": "Vider ce champ",
        "keep": "Ce n’est pas une clé",
        "carryKey": "Les garder uniques ensemble"
      },
      "done": {
        "clear": "Le champ sera vide dans le fichier. Rien ne change sur ce serveur.",
        "leaveOutColumn": "La colonne est exclue du fichier. La table sur ce serveur reste inchangée.",
        "leaveOut": "L’élément est exclu du fichier. Rien ne change sur ce serveur.",
        "keep": "Marqué comme n’étant pas une clé. Il est inclus tel quel.",
        "carry": "Elle est incluse en texte. La colonne sur ce serveur reste inchangée.",
        "makeShared": "Elle est incluse comme vue partagée de l’application. Ici, elle reste telle quelle.",
        "carryKey": "Elle est incluse avec ces colonnes uniques ensemble, et sans clé. La table sur ce serveur reste inchangée."
      },
      "secret": "{kind} « {item} » · {field} · contient un secret enregistré de ce serveur.",
      "secretLikely": "{kind} « {item} » · {field} · ressemble à une clé.",
      "noType": "{column} n’a pas de type correspondant. Transmettez-la en texte, ou excluez-la.",
      "columnName": "{column} porte un nom qu’un fichier d’application ne peut pas contenir. Excluez-la, ou renommez-la d’abord.",
      "compositeKey": "{table} a pour clé plusieurs colonnes à la fois. Transmettez-les en les gardant uniques ensemble, ou excluez la table.",
      "pageTable": "« {page} » affiche une table qui n’est pas dans l’application. Excluez la page, ou incluez sa table.",
      "emailEnglish": "« {email} » n’a pas de texte en anglais américain, nécessaire aux e-mails d’une application. Excluez-le, ou rédigez-en un d’abord.",
      "rowsPersonal": "{column} est personnelle ou ressemble à une clé, et chaque ligne doit y avoir une valeur. Incluez ses valeurs, ou excluez les lignes de {table}.",
      "rowsCycle": "Les lignes de {table} ont besoin des lignes d’une autre table qui ont elles-mêmes besoin d’elles. Excluez les lignes de l’une des deux.",
      "noPage": "Une application a besoin d’au moins une page. Incluez une page de cette base de données.",
      "docsLink": "Ce que signifie chaque groupe",
      "named": "{kind} « {item} »",
      "personalView": "« {view} » est la vue personnelle de quelqu’un. Faites-en une vue partagée de l’application, ou excluez-la.",
      "ruleEmailEnglish": "« {rule} » envoie un e-mail sans texte en anglais américain, nécessaire aux e-mails d’une application. Excluez la règle, ou rédigez-en un d’abord.",
      "ruleBuiltinEmail": "« {rule} » envoie un e-mail intégré, qui n’est pas enregistré dans une application. Excluez la règle, ou modifiez-la d’abord.",
      "ruleAppEmail": "« {rule} » envoie un e-mail d’une application installée, qui n’est pas enregistré dans celle-ci. Excluez la règle, ou modifiez-la d’abord.",
      "ruleTellsPeople": "« {rule} » prévient des personnes nommément, alors qu’une application prévient des rôles. Excluez-la, ou modifiez-la d’abord pour prévenir un rôle.",
      "ruleRoles": "« {rule} » ne prévient que des rôles absents de l’application (un rôle intégré, ou un rôle exclu). Excluez-la, ou modifiez-la d’abord pour prévenir un autre rôle.",
      "rowsHidden": "{column} n’est jamais transmise (un code avec lequel un lien partagé ouvre sa ligne, ou une colonne que votre rôle ne lit pas), et chaque ligne doit y avoir une valeur. Excluez les lignes de {table}."
    },
    "planFailed": "Le fichier n’a pas pu être vérifié",
    "saveFailed": "Enregistrement impossible. Rien n’a été écrit. Réessayez.",
    "tryAgain": "Réessayer",
    "quick": {
      "title": "Enregistrer {database} comme application",
      "body": "Tout le contenu de {database} est inclus, sans les lignes. Rien ne change sur ce serveur.",
      "summary": "{tables, plural, one {# table} other {# tables}}, {pages, plural, one {# page} other {# pages}}, {roles, plural, one {# rôle} other {# rôles}}, {automations, plural, one {# automatisation} other {# automatisations}} et {more, plural, one {# autre élément} other {# autres éléments}}.",
      "hide": "Les masquer",
      "show": "Les afficher",
      "viewsNote": "Les vues enregistrées appartiennent à des personnes : aucune n’est incluse tant qu’elle n’est pas partagée.",
      "checking": "Vérification du contenu du fichier…",
      "ready": "Prêt à enregistrer",
      "needs": "{count, plural, one {# élément demande un choix} other {# éléments demandent un choix}}",
      "viewsNeed": "{count, plural, one {# vue enregistrée appartient à une personne} other {# vues enregistrées appartiennent à des personnes}}",
      "more": "Plus de choix",
      "review": "Revoir les choix"
    },
    "inventoryFailed": "Cette base de données n’a pas pu être lue pour l’enregistrement",
    "saved": {
      "title": "Enregistrées depuis ce serveur",
      "emptyTitle": "Rien d’enregistré pour l’instant",
      "empty": "« Enregistrer comme application » transforme le tableau de bord d’une base de données en un fichier à installer sur un autre serveur.",
      "when": "enregistrée {date}",
      "by": "par {person}",
      "copy": "Copier l’empreinte",
      "again": "Télécharger à nouveau",
      "newer": "Enregistrer une version plus récente",
      "docsLink": "À propos des versions enregistrées",
      "notDownloadable": "« Télécharger à nouveau » ne vous est pas ouvert : sa copie n’existe plus, ou il contient quelque chose pour lequel vous n’avez pas les droits."
    },
    "entry": {
      "button": "Enregistrer comme application",
      "which": "Quelle base de données enregistrer ?",
      "tables": "{count, plural, one {# table} other {# tables}}"
    },
    "kind": {
      "table": "Table",
      "column": "Colonne",
      "page": "Page",
      "view": "Vue enregistrée",
      "role": "Rôle",
      "automation": "Automatisation",
      "email": "Modèle d’e-mail",
      "document": "Document",
      "report": "Rapport",
      "invoice": "Mise en page de facture",
      "schedule": "Rapport planifié",
      "public": "Accès public",
      "payments": "Configuration des paiements",
      "rows": "Lignes",
      "addOn": "Module",
      "optionList": "Liste d’options",
      "setting": "Réglage",
      "instance": "Apparence et textes",
      "file": "Fichier",
      "app": "Application"
    },
    "after": {
      "webhook": "L’adresse web de « {rule} »",
      "webhookHeader": "Les valeurs d’en-tête de « {rule} »",
      "addresses": "Les adresses fixes de « {rule} »",
      "systemGrant": "Les droits de console du rôle {role} (ils ne sont jamais transmis)",
      "paymentKey": "Les clés de paiement pour {item}",
      "documentRecipient": "Les destinataires de « {document} »",
      "senders": "{count, plural, one {L’adresse d’expéditeur de # modèle d’e-mail} other {L’adresse d’expéditeur de # modèles d’e-mail}}",
      "schedules": "{count, plural, one {Les destinataires du # rapport planifié} other {Les destinataires des # rapports planifiés}}",
      "instanceSender": "L’expéditeur de l’e-mail système « {email} »",
      "addOnCredentials": "Les clés et mots de passe de {addOn}",
      "addOnSetting": "Le réglage {setting} de {addOn}",
      "bankAccount": "Le compte bancaire sur lequel un virement est versé (le paiement par virement reste désactivé d’ici là)",
      "contact": "L’adresse de contact et le téléphone de « {item} »",
      "paymentLines": "Les lignes de paiement (où payer) de « {item} »"
    },
    "info": {
      "wildcard": "{roles, plural, one {# rôle peut utiliser toutes les tables.} other {# rôles peuvent utiliser toutes les tables.}} {tables, plural, one {Dans l’application, ils ne couvrent que cette # table.} other {Dans l’application, ils ne couvrent que ces # tables.}}",
      "builtinRoles": "{count, plural, one {Le # rôle intégré reste sur place.} other {Les # rôles intégrés restent sur place.}}",
      "minVersion": "Nécessite Adminium {version} ou plus récent.",
      "viewNotCarried": "{table} est une vue de la base de données, pas une table : une application ne crée que des tables, elle est donc exclue.",
      "tableNoColumns": "{table} n’a aucune colonne qu’un fichier d’application peut contenir, elle est donc exclue.",
      "keyFieldNotCarried": "La colonne qui nomme les lignes de {table} est exclue, le serveur cible les nomme donc à sa façon.",
      "existingCustomers": "{table} permet aux clients existants de recevoir des e-mails marketing. Une installation ne l’active jamais : qui envoie des campagnes là-bas en décide, en cochant lui-même la case.",
      "keyNotUnique": "{table} est transmise sans sa clé, et ses colonnes de clé ne peuvent pas être gardées uniques ensemble.",
      "enumEmpty": "{column} accepte une réponse vide, que les choix d’un fichier d’application ne peuvent pas contenir ; elle est retirée de la liste.",
      "longText": "{column} a une longueur maximale qu’un fichier d’application ne garde pas ; elle est transmise en texte de longueur libre.",
      "timestampZone": "{column} garde une heure sans fuseau ; un fichier d’application en fait une heure avec fuseau.",
      "keyNumbered": "{column} est une clé numérique que la base de données n’incrémente pas elle-même ; une installation la fait s’incrémenter.",
      "semanticNotCarried": "{column} a été marquée comme un genre de valeur qu’un fichier d’application ne sait pas nommer ; le serveur cible le devine à nouveau.",
      "uniqueTextWidth": "{column} est unique et de longueur libre ; un fichier d’application lui donne une longueur maximale pour que chaque base de données puisse la garder unique.",
      "columnFieldNotCarried": "{column} garde un réglage ici seulement : un fichier d’application ne peut pas le contenir tel quel.",
      "linkRemoval": "{column} a été retirée d’un lien deviné par Adminium ; le serveur cible devine à nouveau ses liens.",
      "linkTableLeftOut": "{column} pointe vers une table qui n’est pas dans l’application, elle est donc transmise comme une simple colonne.",
      "linkNotToKey": "{column} pointe vers une colonne qui n’est pas la clé unique de sa table ; un fichier d’application ne pointe que vers une clé, elle est donc transmise comme une simple colonne.",
      "defaultNotCarried": "{column} a une valeur par défaut calculée par la base de données ; un fichier d’application ne peut pas la transmettre, la colonne du serveur cible n’en a donc pas.",
      "columnRule": "{column} garde une règle ici seulement : un fichier d’application ne peut pas la transmettre telle quelle.",
      "tableRule": "{table} garde une règle ou un réglage ici seulement : un fichier d’application ne peut pas le transmettre tel quel.",
      "uniqueNotCarried": "{table} garde des colonnes uniques ensemble d’une façon qu’un fichier d’application ne peut pas contenir ; le serveur cible s’en passe.",
      "indexNotCarried": "{table} a un index qu’un fichier d’application ne peut pas contenir ; le serveur cible s’en passe.",
      "stateRole": "Un passage entre les états de {table} est réservé à un rôle absent de l’application ; il garde les rôles présents, ou est exclu s’il n’y en a aucun.",
      "listNotCarried": "Un fichier d’application ne peut pas contenir cette liste telle quelle, elle est donc exclue.",
      "appTableRenamed": "{table} est une table d’une application installée, enregistrée sous un autre nom, l’installation n’a donc pas pu la trouver.",
      "rowsTableLeftOut": "Les lignes de {table} restent sur place : la table n’est pas dans l’application.",
      "rowsPrivate": "{table} est privée : seules les personnes à qui ses lignes appartiennent y écrivent, elle démarre donc vide.",
      "rowsViewGone": "La vue choisie pour {table} n’existe plus : ses lignes sont prises dans l’ordre de la clé.",
      "rowsViewUnread": "La vue choisie pour {table} filtre d’une façon que l’enregistrement ne sait pas lire : ses lignes sont prises dans l’ordre de la clé.",
      "rowsFirst": "Seules les premières lignes de {table} sont transmises. Choisissez une vue enregistrée pour en prendre d’autres.",
      "rowsPersonalEmpty": "{column} contient des données personnelles ou ressemble à un secret : ses valeurs restent sur place et les lignes la transmettent vide. Cochez-la pour transmettre ses valeurs.",
      "rowsPersonalLeftOut": "{column} contient des données personnelles ou ressemble à un secret : ses valeurs restent sur place, et le serveur cible y met sa valeur par défaut. Cochez-la pour transmettre ses valeurs.",
      "rowsPeople": "{column} contient ou nomme des membres de l’équipe : les personnes ne sont jamais transmises, les lignes la transmettent donc vide.",
      "rowsFiles": "Certains fichiers des lignes de {table} restent sur place (seules les images sont transmises, et seulement dans les lignes d’exemple) ; ces cellules sont vides.",
      "rowsBytes": "Les octets bruts des lignes de {table} ne peuvent pas être transmis dans un fichier d’application ; ces cellules sont vides.",
      "rowsJson": "Certaines valeurs json des lignes de {table} ont des clés commençant par « @ », qu’un fichier d’application lit comme des instructions ; ces cellules sont vides.",
      "rowsParentEmpty": "Certaines lignes de {table} transmettent {column} vide : les lignes qu’elle désigne ne sont pas transmises avec elles.",
      "rowsParentLeftOut": "Certaines lignes de {table} restent sur place : elles ont besoin de {column}, et les lignes qu’elle désigne ne sont pas transmises avec elles.",
      "rowsCycleEmpty": "Certaines lignes d’exemple de {table} transmettent {column} vide : elles et les lignes qu’elles désignent pointent les unes vers les autres, et les lignes d’exemple sont écrites en une seule passe.",
      "rowsCode": "{column} est un code créé par Adminium : ses valeurs ne sont jamais transmises, quoi qu’on coche, et le serveur cible en crée de nouvelles.",
      "rowsLinkCode": "{column} est le code avec lequel un lien partagé ouvre sa ligne : ses valeurs ne sont jamais transmises, quoi qu’on coche.",
      "rowsUnreadable": "{column} n’est pas affichée à votre rôle : ses valeurs ne sont jamais transmises, quoi qu’on coche.",
      "widgetTable": "Une carte lit une table qui n’est pas dans l’application, la carte a donc été exclue.",
      "columnTable": "Une colonne compte les lignes d’une table qui n’est pas dans l’application, la colonne a donc été exclue.",
      "formField": "Un champ de formulaire choisit des lignes d’une table qui n’est pas dans l’application, le champ a donc été exclu.",
      "pageLink": "Un lien ouvre une page qui n’est pas dans l’application, il ne mènera donc nulle part là-bas.",
      "instanceValue": "Une entrée désigne quelque chose qui n’existe que sur ce serveur (une personne, un rôle, un enregistrement qui lui est propre), elle a donc été exclue.",
      "destination": "Les fichiers vont dans le stockage par défaut du serveur où l’application est installée.",
      "tabTable": "Un onglet lié affiche une table qui n’est pas dans l’application, l’onglet a donc été exclu.",
      "measureTable": "Un total de page additionne une table qui n’est pas dans l’application, le total a donc été exclu.",
      "viewsTooMany": "La page porte déjà autant de vues qu’un fichier d’application peut en contenir, celle-ci a donc été exclue.",
      "pageUnreadable": "La page n’a aucun document qu’Adminium sait lire, elle a donc été exclue.",
      "pageDisabled": "La page est désactivée ici ; elle est activée là où l’application est installée.",
      "limitTable": "Une limite désigne une table qui n’est pas dans l’application, cette partie de la limite est donc exclue.",
      "addOnTableAction": "L’export et l’import sur la table d’un module ne sont pas transmis ; le rôle les reçoit à la main.",
      "grantTable": "Un droit sur une table qui n’est pas dans l’application est exclu.",
      "grantPage": "Un droit sur une page qui n’est pas dans l’application est exclu.",
      "grantAddOn": "Un droit sur les réglages d’un module que cette base de données n’a pas est exclu.",
      "appScreens": "Un droit sur les écrans d’une autre application n’est pas transmis.",
      "appScreensAll": "Un droit sur les écrans de toutes les applications n’est pas transmis.",
      "screensOnly": "L’application n’a pas d’écrans à elle, le rôle ouvre donc le tableau de bord.",
      "builtinEmail": "Un e-mail intégré n’est pas enregistré dans une application.",
      "emailMissing": "Cet e-mail n’a aucun texte actif, il est donc exclu.",
      "emailNotSent": "Aucune règle de l’application n’envoie cet e-mail et ce n’est pas une campagne, il est donc exclu.",
      "emailNotOurs": "Cet e-mail appartient à une application installée, il est donc exclu.",
      "builtinEmailEdited": "Un e-mail intégré modifié est transmis avec l’apparence et les textes de ce serveur, pas dans cette application.",
      "emailFileMissing": "Un fichier joint à cet e-mail n’a pas pu être lu, il est donc exclu.",
      "emailFileKind": "Un fichier joint à cet e-mail n’est pas d’un type que les e-mails d’une application peuvent porter, il est donc exclu.",
      "emailLanguageEmpty": "Une langue de cet e-mail n’a pas d’objet ou plus rien à envoyer, cette langue est donc exclue.",
      "emailHtml": "Les e-mails d’une application ne peuvent pas contenir de bloc HTML, ce bloc est donc exclu.",
      "emailLibraryPicture": "Une image de la bibliothèque de fichiers n’est pas transmise dans le texte d’un e-mail, ce bloc est donc exclu.",
      "emailRowsTable": "Un bloc liste les lignes d’une table qui n’est pas dans l’application, ce bloc est donc exclu.",
      "emailBlockStyle": "L’apparence de certains blocs (leurs marges, couleurs et bordures) n’est pas enregistrée dans une application.",
      "emailDocument": "Un document produit pour chaque e-mail n’est pas transmis ; seuls les fichiers le sont.",
      "ruleNoDatabase": "Cette règle n’est liée à aucune base de données, elle n’est donc pas enregistrée dans une application.",
      "ruleUnfinished": "Cette règle n’est pas terminée, elle est donc exclue.",
      "rulesTooMany": "L’application porte déjà autant de règles qu’un fichier peut en contenir, celle-ci est donc exclue.",
      "ruleTable": "Cette règle lit une table qui n’est pas dans l’application, elle est donc exclue.",
      "ruleRole": "Un rôle que cette règle prévient n’est pas dans l’application (un rôle intégré, ou un rôle exclu), il n’est donc pas prévenu.",
      "ruleEmailLeftOut": "Cette règle envoie un e-mail que vous avez exclu, elle est donc exclue aussi.",
      "ruleStep": "Cette règle a une étape qu’une application ne peut pas transmettre, elle est donc exclue.",
      "ruleDocument": "Cette règle produit un document qui n’est pas dans l’application, elle est donc exclue.",
      "documentTrigger": "Ce qui le déclenche ne peut pas être dit dans un fichier : il arrive produit à la main seulement.",
      "documentOff": "Il est désactivé ici, il n’est donc pas enregistré.",
      "cannotSay": "Il ne peut pas être dit tel quel dans un fichier, il n’est donc pas enregistré.",
      "ownLanguage": "C’est une langue créée ici : elle n’est activée là où l’application est installée que si ce serveur l’a aussi.",
      "defaultLanguageOff": "La langue dans laquelle tout le monde commence est désactivée ici, le choix de la première langue n’est donc pas transmis.",
      "instanceLeft": "Une application enregistrée ne peut pas le transmettre tel quel, il est donc exclu.",
      "wordsCut": "Il y a plus de textes modifiés qu’une application enregistrée ne peut en transmettre : le reste est exclu.",
      "instanceEmailHtml": "Cet e-mail système contient un bloc HTML, qu’une application enregistrée ne peut pas transmettre : il est exclu.",
      "instanceEmailLook": "L’apparence de cet e-mail système (son nom, son logo et sa couleur) reste ici : il est envoyé avec l’apparence du serveur où il est installé.",
      "instanceEmailStyle": "Les styles de blocs de cet e-mail système restent ici : ses blocs sont transmis dans le style simple.",
      "instanceEmailFiles": "Les pièces jointes de cet e-mail système restent celles du serveur où il est installé.",
      "secretSetting": "Un réglage secret n’est jamais transmis : il est redéfini sur le serveur où l’application est installée, s’il y est nécessaire.",
      "instanceNothing": "Rien de l’apparence, des langues, des textes, des e-mails système ou des réglages de ce serveur n’a été modifié, rien n’en est donc transmis.",
      "instanceTicked": "L’apparence, les langues, les textes, les e-mails système et les réglages de ce serveur sont transmis. Ils ne remplacent ceux du serveur où l’application est installée que si la personne qui installe les coche.",
      "logoLeft": "Le logo n’a pas pu être transmis (il n’est plus dans la bibliothèque de fichiers, ne peut pas être lu, ou n’est pas une image PNG, JPEG, WebP, GIF ou SVG), il est donc exclu.",
      "faviconLeft": "L’icône d’onglet du navigateur n’a pas pu être transmise (elle n’est plus dans la bibliothèque de fichiers, ne peut pas être lue, ou n’est pas une image PNG, JPEG, WebP, GIF ou SVG), elle est donc exclue.",
      "appFromFile": "Elle a été installée depuis un fichier. Ses tables, pages et règles restent avec elle ; enregistrez-la à nouveau là où elle a été créée.",
      "appsTooMany": "Le fichier désigne déjà autant d’applications qu’il le peut : installez celle-ci d’abord sur le serveur cible.",
      "appRequired": "Elle doit d’abord être installée sur la base de données cible, dans la version qu’elle a ici ou plus récente.",
      "addOnNotHere": "Il est désigné par ce qui est enregistré mais n’est pas installé ici, n’importe quelle version est donc demandée.",
      "addOnsTooMany": "Le fichier désigne déjà autant de modules qu’il le peut : installez celui-ci à la main sur le serveur cible.",
      "payableLeftOut": "Elle n’est pas enregistrée comme payable : sa table, une de ses colonnes ou sa configuration ne peut pas être transmise.",
      "paymentWayNarrowed": "Il est proposé ici pour certaines tables payables seulement ; après l’installation, il est proposé pour toutes jusqu’à ce que ce choix soit refait.",
      "payPageContacts": "Le logo et les coordonnées de la page de paiement ne sont pas enregistrés : ils sont redéfinis après l’installation.",
      "paymentsLeftOut": "La configuration des paiements ne peut pas être dite dans un fichier, elle n’est donc pas enregistrée.",
      "publicScopeByHand": "Une portée publique écrite à la main ne peut pas être dite dans un fichier, elle n’est donc pas enregistrée.",
      "publicKeyLeftOut": "Cette clé ne peut pas être dite telle quelle dans un fichier, elle n’est donc pas enregistrée. Créez-en une nouvelle après l’installation si elle est nécessaire.",
      "publicShared": "Il est aussi servi par une autre clé, ce qui n’est pas enregistré ainsi : après l’installation, il n’est servi que par une seule clé.",
      "publicUnused": "Aucune clé enregistrée ne le sert, il n’est donc pas enregistré.",
      "publicNarrowed": "Ce selon quoi des inconnus peuvent filtrer, chercher ou trier n’est pas enregistré : après l’installation, ils pourront en faire moins ici.",
      "publicKeysNew": "De nouvelles clés sont créées à l’installation : les applications qui l’appellent ont besoin de la nouvelle clé, et ses origines autorisées sont redéfinies.",
      "pictureLeftOut": "Une image liée depuis ailleurs n’est pas enregistrée : remettez-la après l’installation.",
      "customerLines": "Ses lignes d’exemple de client et de livraison ne sont pas enregistrées : elles pourraient désigner une personne réelle.",
      "scheduleLeftOut": "La page dont il rend compte n’est pas enregistrée, il ne l’est donc pas non plus."
    },
    "icon": {
      "coffee": "Café",
      "bean": "Grain",
      "flame": "Flamme",
      "package": "Colis",
      "store": "Boutique",
      "truck": "Camion",
      "leaf": "Feuille",
      "sprout": "Pousse",
      "shoppingBag": "Sac de courses",
      "receipt": "Reçu",
      "warehouse": "Entrepôt",
      "cupSoda": "Gobelet"
    },
    "problem": {
      "instanceId": "Le fichier contiendrait un identifiant de ce serveur à {place}, il ne peut donc pas être créé. Excluez ce qui le contient, puis vérifiez de nouveau.",
      "instanceIdNoPlace": "Le fichier contiendrait un identifiant de ce serveur, il ne peut donc pas être créé. Excluez ce qui le contient, puis vérifiez de nouveau.",
      "manifest": "Le fichier ne passerait pas, à {place}, les vérifications que tout fichier d’application doit passer, il ne peut donc pas être créé. Excluez ce qui y est désigné, puis vérifiez de nouveau.",
      "manifestNoPlace": "Le fichier ne passerait pas les vérifications que tout fichier d’application doit passer, il ne peut donc pas être créé. Excluez ce qui y est désigné, puis vérifiez de nouveau.",
      "plan": "L’installation du fichier serait refusée à {place}, il ne peut donc pas être créé. Excluez ce qui y est désigné, puis vérifiez de nouveau.",
      "planNoPlace": "L’installation du fichier serait refusée, il ne peut donc pas être créé. Excluez ce qui y est désigné, puis vérifiez de nouveau.",
      "other": "Le fichier ne peut pas être créé tel quel. Excluez ce qui a été ajouté en dernier, puis vérifiez de nouveau."
    },
    "error": {
      "snapshotMissing": "Cette base de données n’a pas encore été lue. Actualisez son schéma, puis enregistrez.",
      "keyElsewhere": "Une application avec cette clé a été enregistrée depuis une autre base de données. Donnez une autre clé à cette application.",
      "versionSaved": "Cette version a déjà été enregistrée. Enregistrez une version plus récente.",
      "versionOlder": "Une version plus élevée a déjà été enregistrée. Enregistrez une version supérieure.",
      "instanceNotYours": "Enregistrer l’apparence, les langues, les textes et les e-mails système nécessite de pouvoir gérer les réglages.",
      "rowsNotYours": "Enregistrer des lignes nécessite de pouvoir lire et exporter toute la table, et les colonnes personnelles nécessitent de pouvoir les lire. Excluez ce que vous ne pouvez pas enregistrer.",
      "filesNotYours": "L’application contient des fichiers de la bibliothèque de fichiers, et les enregistrer nécessite de pouvoir gérer les fichiers.",
      "tableNotYours": "Vous ne pouvez pas enregistrer une table que vous ne pouvez pas lire, ni une de ses pages ou de ses points d’accès publics. Laissez-la de côté, puis enregistrez à nouveau.",
      "viewNotYours": "Vous ne pouvez partager que vos propres vues. Laissez de côté une vue qui n’est pas la vôtre, puis enregistrez à nouveau.",
      "refused": "Le fichier ne peut pas être créé. Corrigez dans Vérification ce qui bloque l’enregistrement, puis enregistrez de nouveau.",
      "needsAnswers": "Un élément de Vérification attend encore une réponse. Répondez-y, puis enregistrez de nouveau.",
      "downloadNotYours": "Vous ne pouvez pas télécharger à nouveau ce fichier : il contient quelque chose pour lequel vous n’avez pas les droits."
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "Choisir une base de données",
      "chooseWhere": "Choisissez où va {app}.",
      "counts": {
        "after": "{count, plural, one {# chose après l’installation} other {# choses après l’installation}}",
        "choices": "{count, plural, one {# choix} other {# choix}}",
        "outside": "{count, plural, one {# adresse extérieure} other {# adresses extérieures}}",
        "screens": "{count, plural, one {# écran} other {# écrans}}",
        "tables": "{count, plural, one {# table} other {# tables}}"
      },
      "hideReview": "Masquer la vérification",
      "installOn": "Installer sur",
      "showReview": "Afficher la vérification",
      "update": "Ce fichier est plus récent. Chaque copie de {app} est mise à jour : {databases}."
    },
    "cancel": "Annuler",
    "choice": {
      "addTo": "Ajouter à {name}",
      "create": "Créer l’espace de travail {name}",
      "createHint": "Les bases de données qui reçoivent les apps y sont placées.",
      "existing": "Ajouter à un espace de travail existant",
      "existingHint": "Choisissez-le ci-dessous.",
      "existingLabel": "Espace de travail existant",
      "first": "Le menu de chacun se regroupe désormais par espace de travail. Les bases de données qui n’en ont aucun apparaissent sous Autres bases de données.",
      "none": "Aucun espace de travail",
      "noneHint": "Les bases de données restent sous Autres bases de données.",
      "noneHintFirst": "Les bases de données restent telles quelles dans le menu.",
      "noneYet": "Aucun espace de travail sur {server} pour l’instant",
      "title": "Espace de travail"
    },
    "close": "Fermer",
    "copied": "Copié",
    "copy": "Copier",
    "done": {
      "chooseRest": "Choisir une base de données pour le reste",
      "inExisting": "Elles sont sur {server}, dans l’espace de travail {workspace}.",
      "inNew": "Elles sont sur {server}, dans le nouvel espace de travail {workspace}.",
      "installed": "Installée",
      "notInstalled": "Non installée",
      "notFinished": "pas terminée",
      "on": "Elles sont sur {server}.",
      "onDatabase": "sur {database}",
      "openWorkspace": "Ouvrir l’espace de travail",
      "rest": "Installer le reste",
      "stoppedPartWay": "{done} sur {total} installées. {app} s’est arrêtée en cours de route. Rien n’a été supprimé, et Installer le reste reprend là où cela s’est arrêté.",
      "title": "{done} apps sur {total} sont installées",
      "waiting": "pas encore installée",
      "what": "Ce qui s’est passé",
      "workspace": "Espace de travail",
      "workspaceGone": "Elles sont sur {server}. L’espace de travail {workspace} a été supprimé : les autres ne sont dans aucun espace de travail."
    },
    "error": "Un problème est survenu",
    "install": {
      "apps": "{count, plural, one {# app} other {# apps}}",
      "appsIntro": "Chaque app s’installe sur sa propre base de données. Une app refusée n’arrête pas les autres.",
      "appsTitle": "Apps du fichier",
      "back": "Retour",
      "badge": "Fichier d’espace de travail",
      "button": "{count, plural, one {Installer # app} other {Installer # apps}}",
      "buttonBoth": "{installs, plural, one {Installer # app} other {Installer # apps}}, {updates, plural, one {en mettre # à jour} other {en mettre # à jour}}",
      "buttonUpdate": "{count, plural, one {Mettre à jour # app} other {Mettre à jour # apps}}",
      "checkIntro": "Les apps de {workspace} vont sur {server}. Rien ne change avant que vous n’appuyiez sur Installer.",
      "checkTitle": "Vérifier avant d’installer",
      "failed": "L’installation n’a pas eu lieu",
      "footer": "Étape {n} sur {total} · {file}",
      "noDatabases": {
        "body": "Les apps vont sur des bases de données connectées. Connectez d’abord une base de données, puis revenez à ce fichier.",
        "title": "Aucune base de données ici pour l’instant"
      },
      "progress": "Progression de l’installation",
      "reading": "Lecture du fichier d’espace de travail…",
      "steps": {
        "bundle": "Paquet",
        "done": "Terminé",
        "review": "Vérification"
      },
      "summary": {
        "refused": "{apps} {count, plural, one {est refusée.} other {sont refusées.}} Les autres s’installent.",
        "refusedAll": "{apps} {count, plural, one {est refusée.} other {sont refusées.}}",
        "waiting": "{ready} {count, plural, one {s’installe maintenant.} other {s’installent maintenant.}} Faites les choix pour {apps} afin de {others, plural, one {l’ajouter} other {les ajouter}}.",
        "waitingAll": "Choisissez une base de données pour {apps} et répondez à sa vérification."
      },
      "title": "Installer un fichier d’espace de travail",
      "workspaceGone": {
        "title": "L’espace de travail a été supprimé",
        "body": "L’espace de travail {workspace} a été supprimé après l’installation des premières apps. Les autres s’installent sans espace de travail."
      }
    },
    "refusal": {
      "extra": "Le fichier contient quelque chose que sa liste d’apps ne nomme pas.",
      "integrity": "Une app du fichier n’est pas celle qui a été enregistrée : son empreinte ne correspond pas.",
      "mismatch": "Une app du fichier n’est pas l’app que le fichier annonce.",
      "missing": "Une app que le fichier nomme n’y est pas.",
      "nested": "Un fichier d’espace de travail dans un fichier d’espace de travail n’est pas installé.",
      "title": "Ce fichier d’espace de travail ne peut pas être installé",
      "twoInstances": "Deux apps du fichier emportent les réglages du serveur. Un fichier d’espace de travail les emporte avec une seule app au plus.",
      "app": "Cette application ne peut pas être installée telle quelle sur cette base de données.",
      "plan": "Cette application ne peut pas être installée telle quelle sur cette base de données. Ouvrez-la pour voir ce qui l’en empêche."
    },
    "save": {
      "button": "Enregistrer l’espace de travail",
      "include": "Inclure {database}",
      "intro": "Chaque base de données devient une app dans un seul fichier. Rien ne change sur ce serveur.",
      "key": "Clé",
      "lastSaved": "Dernier enregistrement {version}",
      "moreChoices": "Plus de choix",
      "choicesTitle": "Plus de choix pour {database}",
      "name": "Nom",
      "needChoice": "{count, plural, one {# élément demande un choix} other {# éléments demandent un choix}}",
      "noneIncluded": "Cochez au moins une base de données.",
      "ready": "Rien ne demande de choix.",
      "save": "Enregistrer",
      "settings": {
        "from": "Depuis {database}",
        "help": "L’apparence, les langues, les formulations et les e-mails système de ce serveur voyagent avec une seule app au plus.",
        "label": "Réglages du serveur",
        "none": "Aucun"
      },
      "subtitle": "Espace de travail · {count, plural, one {{n} base de données} other {{n} bases de données}}",
      "title": "Enregistrer {workspace} dans un seul fichier",
      "tooBig": "Ce fichier d’espace de travail dépasserait {size}. Retirez une base de données ou ses lignes d’exemple, puis réessayez.",
      "useMoreChoices": "Utilisez Plus de choix sur une app pour faire ses choix.",
      "useChoices": "Utiliser ces choix",
      "version": "Version",
      "leaks": "Le fichier d’espace de travail contiendrait un secret ou un identifiant de ce serveur dans un nom d’espace de travail, de base de données ou de libellé. Renommez-le, puis enregistrez de nouveau."
    },
    "saved": {
      "copyApp": "Copier l’empreinte de {file}",
      "copyFile": "Copier l’empreinte du fichier",
      "done": "Terminé",
      "download": "Télécharger",
      "fingerprint": "Empreinte",
      "inside": "Apps incluses",
      "intro": "Téléchargez-le pour l’installer sur un autre serveur.",
      "keep": "Conservez les empreintes avec le fichier. Le nouveau serveur les demande pour vérifier que le fichier est bien celui que vous avez enregistré.",
      "title": "{workspace} est enregistré dans un seul fichier"
    },
    "saves": {
      "again": "Enregistrer une version plus récente",
      "copy": "Copier l’empreinte",
      "download": "Télécharger à nouveau",
      "label": "Fichiers d’espace de travail enregistrés ici",
      "saved": "enregistré le {date} · {size}"
    },
    "status": {
      "checking": "Vérification",
      "choice": "Demande un choix",
      "installed": "Installée · {version}",
      "ready": "Prête",
      "refused": "Refusée",
      "stopped": "Arrêtée",
      "update": "Mise à jour · {from} → {to}",
      "updated": "Mise à jour"
    },
    "waiting": {
      "discard": "Abandonner",
      "label": "Fichiers d’espace de travail en attente",
      "review": "Vérifier et installer",
      "staged": "{workspace} est envoyé et attend d’être installé.",
      "stopped": "{workspace} : {done} sur {total} installées. L’installation s’est arrêtée en cours de route."
    },
    "docsLink": "Fonctionnement des fichiers d’espace de travail",
    "saveRefusal": {
      "changed": "Le fichier d’espace de travail obtenu diffère de celui enregistré. Enregistrez de nouveau l’espace de travail.",
      "tooLarge": "Ce fichier d’espace de travail dépasserait 128 Mo. Retirez une base de données ou ses lignes d’exemple, puis réessayez.",
      "appTooLarge": "Une application dépasserait 32 Mo. Retirez ses lignes d’exemple, puis réessayez.",
      "empty": "Choisissez au moins une base de données à enregistrer.",
      "tooMany": "Un fichier d’espace de travail contiendrait trop d’applications. Retirez une base de données.",
      "notMember": "Certaines de ces bases de données ne font pas partie de cet espace de travail.",
      "duplicate": "Chaque base de données devient une application : ne la mentionnez qu’une fois.",
      "duplicateKey": "Deux applications auraient la même clé. Donnez à chacune la sienne.",
      "instanceFrom": "Les réglages du serveur sont transmis avec l’une des applications enregistrées."
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "Modèles d’e-mail",
      "nothing": "Rien qui lui soit propre pour l’instant.",
      "onlyHere": "Sur {database} seulement.",
      "pages": "Pages",
      "pagesOnly": "Des pages seulement. Cette app n’a pas d’écrans à elle.",
      "roles": "Rôles",
      "scheduledReports": "Rapports planifiés",
      "title": "Ce qu’elle a ajouté"
    },
    "afterInstall": {
      "allSet": "Tout est prêt",
      "allSetBody": "Chaque étape après l’installation est faite.",
      "count": "{done} sur {total} faites",
      "doneBy": "Fait par {name} {when}",
      "hidden": "« Après l’installation » est masqué",
      "hide": "Masquer",
      "item": {
        "address": "Ajouter l’adresse e-mail à '{name}'",
        "bankAccount": "Ajouter le compte bancaire pour '{name}'",
        "delivery": "Choisir où '{name}' est envoyé",
        "document": "Choisir le document que '{name}' envoie",
        "other": "Remplir '{name}'",
        "paymentKey": "Ajouter les clés pour '{name}'",
        "recipients": "{count, plural, one {Choisir qui reçoit le rapport planifié} other {Choisir qui reçoit les # rapports planifiés}}",
        "sender": "{count, plural, one {Définir l’adresse d’expéditeur de # modèle d’e-mail} other {Définir l’adresse d’expéditeur de # modèles d’e-mail}}",
        "systemGrant": "Donner au rôle {name} ses droits sur la console",
        "outbound": "Vérifier ce que '{name}' envoie à l’extérieur, puis l’activer",
        "webhook": "Ajouter l’adresse web à '{name}'",
        "webhookHeader": "Remplir la valeur d’en-tête de '{name}'",
        "paymentsSwitch": "Activer les paiements pour cette app dans Paiements"
      },
      "link": {
        "automation": "Ouvrir la règle",
        "documents": "Ouvrir les documents",
        "emailTemplates": "Ouvrir les réglages e-mail",
        "payments": "Ouvrir les paiements",
        "reports": "Ouvrir les rapports",
        "roles": "Ouvrir les rôles",
        "settings": "Ouvrir les réglages"
      },
      "needs": {
        "apps": "Il faut quelqu’un qui gère les apps",
        "automations": "Il faut quelqu’un qui gère les automatisations",
        "payments": "Il faut quelqu’un qui gère les paiements",
        "reports": "Il faut quelqu’un qui gère les rapports",
        "roles": "Il faut quelqu’un qui gère les rôles",
        "settings": "Il faut quelqu’un qui gère les réglages"
      },
      "seenDone": "Fait",
      "title": "Après l’installation"
    },
    "copies": {
      "on": "sur {database}",
      "screensFirstOnly": "Les écrans de cette app ne s’ouvrent que pour sa première installation. Ses pages, tables et règles fonctionnent ici.",
      "screensFirstOnlyOn": "Les écrans de cette app ne s’ouvrent que pour sa première installation, sur {database}. Ses pages, tables et règles fonctionnent ici.",
      "uninstall": "Désinstaller {app} de {database}",
      "uninstallNote": "Retire {app} de {database} : ses pages et ses règles là-bas. Garde les tables et leurs lignes.",
      "updateEvery": "Mettre à jour chaque copie",
      "docsLink": "Comment se mettent à jour les copies d’une application"
    },
    "editable": {
      "action": "La rendre modifiable ici",
      "after": "Ouvrez ce serveur avec le Designer pour changer les écrans.",
      "body": "Le fichier contient le code source de ces écrans. Copiez-le dans le dossier de projet de ce serveur pour les changer dans le Designer.",
      "confirm": "La rendre modifiable",
      "confirmBody": "Son code source est copié dans {folder} pour que le Designer puisse le changer. Dès lors, l’app vient de ce dossier : ses fichiers plus récents ne peuvent plus être envoyés ici.",
      "confirmTitle": "Rendre {app} modifiable ici ?",
      "done": "{app} est modifiable ici",
      "folderExists": "{folder} existe déjà ici. Renommez ou retirez d’abord ce dossier.",
      "noProject": "Modifier des écrans demande un dossier de projet. Ouvrez ce serveur avec le Designer pour en créer un.",
      "severalInstalls": "{app} est installée sur {count, plural, one {# base de données} other {# bases de données}}. Retirez d’abord les autres.",
      "title": "Modifier ces écrans"
    },
    "look": {
      "body": "Appliqué depuis le fichier le {date} : {parts}.",
      "changedSince": "modifié depuis, laissé tel quel",
      "confirmBody": "Ces éléments ont été appliqués depuis le fichier le {date}. Annuler remet ce que ce serveur avait avant.",
      "confirmSubtitle": "L’apparence et les langues · {app}",
      "confirmTitle": "Remettre ce qui était là avant ?",
      "part": {
        "colours": "couleurs",
        "languages": "{count, plural, one {# langue} other {# langues}}",
        "logo": "logo",
        "settings": "{count, plural, one {# réglage} other {# réglages}}",
        "systemEmails": "{count, plural, one {# e-mail système} other {# e-mails système}}",
        "wordings": "{count, plural, one {# formulation} other {# formulations}}"
      },
      "putBack": "Remettre",
      "row": {
        "colours": "Couleurs",
        "languages": "{count, plural, one {# langue · {names}} other {# langues · {names}}}",
        "logo": "Logo",
        "settings": "{count, plural, one {# réglage} other {# réglages}}",
        "systemEmails": "{count, plural, one {# e-mail système} other {# e-mails système}}",
        "wordings": "{count, plural, one {# formulation} other {# formulations}}"
      },
      "title": "L’apparence et les langues",
      "undo": "Annuler",
      "undone": "L’apparence et les langues sont revenues à ce qui était là avant",
      "untouched": "Les pages, les règles et les données ne sont pas touchées."
    },
    "own": {
      "badge": "Votre propre app",
      "madeAtList": "Créée chez {label} · {date}",
      "madeOn": "Créée le {date}"
    },
    "page": {
      "madeAt": "Version {version} · Votre propre app · créée chez {label} le {date}",
      "madeOn": "Version {version} · Votre propre app · créée le {date}",
      "ownVersion": "Version {version} · Votre propre app",
      "uninstallNote": "Retire les pages et les règles de l’app. Garde les tables et leurs lignes.",
      "uninstallNoteBefore": "Retire les pages et les règles de l’app. Garde les tables et leurs lignes — elles étaient là avant l’app.",
      "uploadNewer": "Envoyer une version plus récente",
      "versionOnly": "Version {version}"
    },
    "data": {
      "before": "{count, plural, one {# table} other {# tables}}. {before} d’entre elles étaient là avant l’app."
    }
  },
  "publicWider": {
    "title": "Montre plus aux visiteurs",
    "intro": "Cette version modifie {count, plural, one {un point d’accès public} other {des points d’accès publics}} que les visiteurs utilisent déjà : ils pourraient voir ou faire davantage :",
    "columns": "montre {columns}",
    "methods": "accepte {methods}",
    "rows": "laisse passer plus de lignes",
    "more": "atteint davantage",
    "allow": "L’autoriser",
    "hold": "Cochez « L’autoriser » pour que les visiteurs voient davantage, ou gardez la version en cours.",
    "notYours": "Seule une personne autorisée à gérer les clés d’API peut l’autoriser."
  },
  "exportEverything": {
    "title": "Tout exporter",
    "subtitle": "Un seul fichier avec tout ce que vous avez créé dans cette installation.",
    "superAdminOnly": "Seul un super administrateur peut tout exporter.",
    "hub": {
      "heading": "Tout exporter",
      "body": "Un seul fichier avec tout ce que vous avez créé dans cette installation, à garder ou à déplacer vers un autre hébergeur.",
      "cta": "Ouvrir l’export"
    },
    "holds": {
      "title": "Ce que contient le téléchargement",
      "pages": "Pages",
      "tables": "Réglages des tables",
      "roles": "Rôles",
      "views": "Vues",
      "apps": "Réglages des applications",
      "files": "Fichiers envoyés"
    },
    "inFile": "Dans le fichier",
    "leftOut": "Exclu",
    "out": {
      "passwords": "Les mots de passe des personnes",
      "secrets": "Secrets et clés",
      "rows": "Les lignes de la base de données, sauf si vous {link}",
      "rowsLink": "exportez la base de données"
    },
    "downloadEverything": "Tout télécharger",
    "startFailed": "L’export n’a pas pu démarrer.",
    "expired": "Ce fichier a expiré avant d’être téléchargé. Téléchargez tout à nouveau.",
    "failed": "Le fichier n’a pas pu être créé.",
    "preparing": "Préparation de votre fichier… {percent} %",
    "progressLabel": "Préparation de votre fichier",
    "ready": "Prêt · {size}",
    "download": "Télécharger",
    "copyLabel": "Copier la commande",
    "copied": "Copié",
    "copy": "Copier",
    "move": {
      "title": "Déplacer vers un autre hébergeur",
      "server": "Sur votre propre serveur",
      "desktop": "Dans l’application de bureau",
      "desktopItem": "Ouvrir un projet",
      "desktopLine": "Choisissez {item}, puis le fichier."
    },
    "putOnline": {
      "title": "Mettre en ligne",
      "line": "Faites tourner cette installation à sa propre adresse publique."
    },
    "desktop": {
      "title": "Exporter ce projet…",
      "line": "Sur cet ordinateur, le projet crée son propre fichier : dans le Designer, ouvrez le menu du projet (son nom, en haut à gauche) et choisissez Exporter ce projet….",
      "open": "Ouvrir le Designer"
    }
  },
  "ownCode": {
    "addOnsOff": "Les envois de fichiers sont désactivés sur ce serveur par son opérateur. Installez les modules depuis le catalogue.",
    "appsOff": "Les envois de fichiers sont désactivés sur ce serveur par son opérateur. Installez les applications depuis le catalogue."
  },
  "operatorHidden": {
    "title": "Vos pages publiques sont masquées par l’opérateur.",
    "reason": "Motif : {reason}",
    "reply": "Répondez à l’e-mail de l’opérateur s’il s’agit d’une erreur.",
    "chip": "Masquée"
  }
} as const;
