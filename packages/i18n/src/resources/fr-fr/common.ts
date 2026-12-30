// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "Fermer",
    "notifications": "Notifications",
    "retry": "Réessayer",
    "undo": "Annuler",
    "close": "Fermer",
    "cancel": "Annuler",
    "back": "Retour",
    "loading": "Chargement",
    "clearSearch": "Effacer la recherche",
    "clear": "Effacer",
    "save": "Enregistrer",
    "supabasePoolerUser": "Avec le pooler de Supabase, l’utilisateur est le rôle, un point et la référence de votre projet — par exemple adminium_rw.abcdefghijklmnop — et le mot de passe est celui de ce rôle."
  },
  "auth": {
    "headline": "Transformez n’importe quelle base de données en tableau de bord.",
    "description": "Connectez PostgreSQL et Adminium génère une application d’administration personnalisable et respectueuse des permissions — sans écrire une ligne de code.",
    "trust": "Open source · Auto-hébergé · Vos données restent les vôtres",
    "signIn": {
      "title": "Bon retour",
      "subtitle": "Connectez-vous à votre serveur Adminium.",
      "passwordSetTitle": "Mot de passe enregistré",
      "passwordSetSubtitle": "Connectez-vous avec votre e-mail et le mot de passe que vous venez de choisir.",
      "email": "E-mail",
      "emailInvalid": "Saisissez une adresse e-mail valide.",
      "password": "Mot de passe",
      "passwordRequired": "Saisissez votre mot de passe.",
      "showPassword": "Afficher le mot de passe",
      "hidePassword": "Masquer le mot de passe",
      "remember": "Rester connecté",
      "forgot": "Oublié ?",
      "submit": "Se connecter",
      "invalid": "E-mail ou mot de passe invalide.",
      "rateLimited": "Trop de tentatives — réessayez dans une minute.",
      "failed": "Échec de la connexion. Vérifiez votre connexion et réessayez.",
      "identifier": "E-mail ou nom de connexion",
      "identifierInvalid": "Saisissez votre e-mail ou votre nom de connexion.",
      "invalidIdentifier": "Ce nom de connexion ou cet e-mail ne correspond pas au mot de passe.",
      "passwordSetSubtitleName": "Connectez-vous avec votre e-mail ou votre nom de connexion et le mot de passe que vous venez de choisir.",
      "haveCode": "Vous avez un code ?",
      "idle": "Vous avez été déconnecté après un moment d’inactivité. Rien n’est resté à l’écran.",
      "kept": "Vous êtes déconnecté, mais des saisies jamais envoyées sont encore sur cet appareil. Fermez tous les autres onglets de ce site pour les supprimer."
    },
    "forgot": {
      "title": "Réinitialiser votre mot de passe",
      "email": "E-mail",
      "emailInvalid": "Saisissez une adresse e-mail valide.",
      "submit": "Envoyer le lien de réinitialisation",
      "sentTitle": "Consultez votre boîte mail",
      "resend": "Renvoyer",
      "back": "Retour à la connexion",
      "done": "Retour à la connexion",
      "rateLimited": "Trop de demandes — réessayez plus tard.",
      "failed": "Une erreur s’est produite. Réessayez.",
      "smtpUnconfigured": "Cet Adminium n'a pas de serveur e-mail configuré : il ne peut pas envoyer de lien de réinitialisation. Demandez à un administrateur de réinitialiser votre mot de passe.",
      "subtitle": "Saisissez votre adresse e-mail et nous vous enverrons un lien de réinitialisation.",
      "sentBody": "Nous avons envoyé un lien de réinitialisation à {email}. Il expire dans 15 minutes.",
      "resendHint": "Vous ne l’avez pas reçu ?",
      "subtitleName": "Saisissez votre e-mail ou votre nom de connexion.",
      "nameSentTitle": "Et maintenant",
      "nameSentBody": "Si ce compte a une adresse e-mail, un lien de réinitialisation est en route. Si vous vous connectez avec un nom et n’avez pas d’e-mail, demandez un nouveau lien de connexion à votre employeur."
    },
    "reset": {
      "title": "Choisissez un mot de passe",
      "subtitle": "{min} caractères minimum.",
      "password": "Mot de passe",
      "confirm": "Confirmer le mot de passe",
      "showPassword": "Afficher le mot de passe",
      "hidePassword": "Masquer le mot de passe",
      "strength": "Robustesse du mot de passe",
      "weak": "Faible",
      "fair": "Moyen",
      "good": "Bon",
      "strong": "Fort",
      "tooShort": "Utilisez au moins {min} caractères.",
      "submit": "Enregistrer le mot de passe",
      "failed": "L’enregistrement a échoué. Réessayez.",
      "mismatch": "Les mots de passe ne correspondent pas."
    },
    "otp": {
      "title": "Authentification à deux facteurs",
      "subtitle": "Saisissez le code à 6 chiffres de votre application d’authentification.",
      "code": "Code à usage unique",
      "recoveryCode": "Code de récupération",
      "useRecovery": "Appareil perdu ? Utilisez un code de récupération",
      "useAuthenticator": "Utiliser plutôt votre application d’authentification",
      "submit": "Vérifier",
      "invalid": "Ce code n’a pas fonctionné. Réessayez.",
      "failed": "Échec de la vérification. Vérifiez votre connexion et réessayez."
    },
    "staff": {
      "subtitle": "{app} · Connexion du personnel",
      "shared": "Tablette partagée ? Chacun se connecte avec son propre compte.",
      "remember": "Rester connecté sur cette tablette",
      "invalid": "Impossible de vous connecter. Vérifiez votre e-mail et votre mot de passe, puis réessayez.",
      "rateLimited": "Trop de tentatives. Réessayez dans une minute.",
      "offline": "Impossible de joindre {app}. Vérifiez le réseau.",
      "opening": "Ouverture de {app}…",
      "openingApp": "Ouverture de l’app…",
      "signedInAs": "Connecté en tant que {name}",
      "codeInvalid": "Ce code n’a pas fonctionné. Essayez le plus récent de votre app."
    }
  },
  "slipCode": {
    "title": "Saisissez votre code",
    "subtitle": "Il figure sur le billet remis par votre employeur.",
    "label": "Code",
    "invalid": "Saisissez le code inscrit sur votre billet.",
    "submit": "Continuer",
    "back": "Retour à la connexion",
    "failedTitle": "Ce code ne fonctionne pas",
    "failedBody": "Vérifiez-le sur votre billet. S’il ne fonctionne toujours pas, demandez-en un nouveau à votre employeur."
  },
  "confirmPerson": {
    "title": "Cette fiche du personnel est-elle la vôtre ?",
    "checking": "Vérification de la personne connectée…",
    "signedOutBody": "Connectez-vous avec votre propre compte pour répondre. Rien ne change tant que vous ne l’avez pas fait.",
    "signIn": "Se connecter",
    "signedInBody": "Vous êtes connecté en tant que {name}. En répondant oui, vous reliez une fiche du personnel de votre employeur à ce compte. Ne le faites que si votre employeur vous l’a demandé.",
    "confirm": "Oui, c’est moi",
    "otherAccount": "Utiliser un autre compte",
    "doneTitle": "Vous êtes relié",
    "doneBody": "Votre fiche du personnel appartient désormais à ce compte.",
    "deadTitle": "Ce lien ne fonctionne pas",
    "deadBody": "Il a peut-être expiré, déjà été utilisé, été remplacé par un plus récent, ou il est destiné à un autre compte. Demandez-en un nouveau à votre employeur, ou connectez-vous avec un autre compte.",
    "failed": "Cela n’a pas fonctionné. Réessayez.",
    "retry": "Réessayer",
    "continue": "Continuer"
  },
  "nav": {
    "home": "Accueil",
    "primary": "Principal",
    "account": "Compte",
    "signOut": "Se déconnecter",
    "empty": "Les pages apparaîtront ici une fois une base de données connectée.",
    "connection": {
      "shared": "Partagé",
      "unnamed": "Connexion"
    },
    "imports": "Importer des données",
    "exports": "Exports de données",
    "emailTemplates": "Modèles d’e-mail",
    "invoices": "Factures",
    "reportBuilder": "Générateur de rapports",
    "automations": "Automatisations",
    "translations": "Traductions",
    "workflowLogs": "Journaux des flux",
    "notificationSettings": "Paramètres de notification",
    "scheduledReports": "Rapports planifiés",
    "group": {
      "workspace": "Pages",
      "library": "Bibliothèque",
      "planning": "Planification",
      "people": "Personnes",
      "account": "Compte"
    },
    "back": "Retour",
    "team": "Personnes",
    "roles": "Rôles et permissions",
    "audit": "Journal d’audit",
    "security": "Mot de passe et sessions",
    "files": "Fichiers",
    "addOnSettings": "Réglages : {name}",
    "emptyWithheld": "Aucune page n’a encore été partagée avec votre rôle. Demandez l’accès à un administrateur.",
    "emptyConnected": "Les pages apparaîtront ici une fois créées à partir de la base de données connectée.",
    "app": {
      "openStaff": "Ouvrir les écrans du personnel",
      "openStaffInstance": "Ouvrir les écrans du personnel · {instance}"
    },
    "drawerTitle": "Navigation",
    "emptyPartsOff": "Rien n’est activé pour vous pour le moment. Adressez-vous à un administrateur.",
    "teams": "Équipes",
    "otherDatabases": "Autres bases de données",
    "recordKeeping": "Conservation des données",
    "texts": "SMS",
    "legalTexts": "Textes juridiques",
    "analytics": "Analyses",
    "mailboxes": "Boîtes aux lettres"
  },
  "apps": {
    "frame": {
      "noFrames": "Cette application nécessite un navigateur prenant en charge les cadres."
    }
  },
  "topbar": {
    "search": "Rechercher…",
    "notifications": "Notifications",
    "notificationsUnread": "Notifications, {count} non lues",
    "notificationsLoading": "Chargement des notifications",
    "notificationsError": "Impossible de charger les notifications.",
    "notificationsEmpty": "Vous êtes à jour.",
    "theme": "Basculer clair / sombre",
    "userMenu": "Menu du compte",
    "profile": "Profil",
    "preferences": "Préférences",
    "studio": "Administration",
    "dataConnections": "Connexions de données",
    "workspaceSettings": "Paramètres du serveur",
    "help": "Centre d’aide",
    "askForHelp": "Demander de l’aide",
    "changelog": "Nouveautés",
    "signOut": "Se déconnecter",
    "toggleSidebar": "Afficher/masquer la barre latérale",
    "payments": "Paiements",
    "putOnline": "Mettre en ligne…",
    "shipping": "Expédition"
  },
  "palette": {
    "dialog": "Palette de commandes",
    "placeholder": "Saisissez une commande ou recherchez…",
    "navigate": "Naviguer",
    "actions": "Actions",
    "askAi": "Demander à l’IA",
    "shortcuts": "Raccourcis clavier",
    "signOut": "Se déconnecter",
    "themeDark": "Mode sombre",
    "themeLight": "Mode clair",
    "footerNavigate": "naviguer",
    "footerOpen": "sélectionner",
    "footerClose": "fermer",
    "recent": "Récents",
    "searching": "Recherche d’enregistrements…",
    "records": "Enregistrements",
    "empty": "Aucun résultat pour « {query} »",
    "apps": "Apps"
  },
  "shortcuts": {
    "title": "Raccourcis clavier",
    "subtitle": "Travaillez plus vite dans tout Adminium",
    "close": "Fermer",
    "dismiss": "Fermer ou ignorer",
    "palette": "Ouvrir la palette de commandes",
    "panel": "Afficher le panneau des raccourcis",
    "search": "Activer la recherche",
    "sidebar": "Afficher/masquer la barre latérale",
    "studio": "Aller à l’Administration",
    "theme": "Basculer clair / sombre",
    "then": "puis",
    "footerPre": "Appuyez sur",
    "footerPost": "à tout moment pour ouvrir ce panneau."
  },
  "states": {
    "checked": "vérifié il y a 8 s",
    "diagnostics": "Diagnostics",
    "reference": {
      "label": "Référence",
      "copy": "Copier la référence",
      "copied": "Copié",
      "hint": "Indiquez-la lorsque vous signalez le problème — le journal de votre serveur contient le même identifiant."
    },
    "notFound": {
      "title": "Page introuvable",
      "body": "Nous n’avons pas trouvé cette page. Elle a peut-être été déplacée, ou le lien est rompu.",
      "primary": "Retour au tableau de bord",
      "secondary": "Contacter le support"
    },
    "forbidden": {
      "title": "Vous n’avez pas accès",
      "body": "Cette page est restreinte. Demandez à un administrateur de vous donner accès.",
      "primary": "Demander l’accès",
      "secondary": "Retour"
    },
    "error": {
      "title": "Une erreur est survenue",
      "body": "Adminium a rencontré une erreur inattendue en traitant cette requête. Les détails se trouvent dans le journal du serveur.",
      "primary": "Réessayer"
    },
    "dbUnreachable": {
      "title": "Base de données injoignable",
      "body": "Impossible de joindre prod-db. Vos tableaux de bord reprendront une fois la connexion rétablie.",
      "primary": "Réessayer la connexion",
      "secondary": "Modifier la connexion",
      "diag": {
        "status": "connexion expirée (10 s)",
        "hint": "autorisez 52.9.14.2, puis réessayez"
      }
    },
    "maintenance": {
      "title": "Maintenance planifiée",
      "body": "Adminium est en maintenance et sera de retour sous peu. Merci de votre patience.",
      "primary": "Voir le statut"
    },
    "rateLimited": {
      "title": "Limite de requêtes atteinte",
      "body": "Trop de requêtes en peu de temps. Patientez quelques minutes, puis réessayez.",
      "primary": "Réessayer",
      "secondary": "Retour"
    },
    "offline": {
      "title": "Vous êtes hors ligne",
      "body": "Vérifiez votre connexion Internet. Adminium se reconnectera automatiquement dès votre retour en ligne.",
      "primary": "Réessayer maintenant",
      "banner": "Hors ligne — tentative de reconnexion…"
    },
    "expiredLink": {
      "title": "Ce lien a expiré",
      "body": "Les liens de connexion magiques expirent au bout de 10 minutes. Demandez-en un nouveau pour continuer.",
      "primary": "Envoyer un nouveau lien",
      "secondary": "Retour à la connexion"
    },
    "expiredSession": {
      "title": "Votre session a expiré",
      "body": "Pour votre sécurité, vous avez été déconnecté après une période d’inactivité. Connectez-vous pour reprendre où vous en étiez.",
      "primary": "Se reconnecter"
    },
    "emptyNoSources": {
      "title": "Aucune source de données",
      "body": "Connectez une base de données et Adminium générera votre premier tableau de bord d’administration.",
      "primary": "Connecter une base de données",
      "secondary": "Importer des données d’exemple"
    },
    "emptyNoPages": {
      "title": "Aucune page pour l’instant",
      "body": "Une base de données est connectée, mais aucune page n’en a encore été créée. Créez-les dans l’Administration ou installez une application."
    },
    "emptyWithheld": {
      "title": "Aucune page partagée avec vous pour l’instant",
      "body": "Aucune page n’a encore été partagée avec votre rôle. Demandez l’accès à un administrateur."
    },
    "readOnly": {
      "title": "Mode lecture seule",
      "body": "Vous disposez d’un accès Viewer à ce serveur. Vous pouvez explorer les tableaux de bord, mais l’édition et les actions destructrices sont désactivées.",
      "primary": "Demander l’accès en écriture",
      "secondary": "J’ai compris"
    },
    "suspended": {
      "title": "Ce serveur est suspendu",
      "body": "Ce serveur a été suspendu par un administrateur. Vos données sont conservées — contactez le propriétaire du serveur pour rétablir l’accès.",
      "primary": "Contacter le propriétaire",
      "secondary": "Retour"
    },
    "connectionPaused": {
      "title": "Cette connexion est en pause",
      "body": "Un administrateur a mis en pause la base de données derrière cette page, qui ne charge donc aucune donnée pour le moment. Rien n’a été supprimé — tout revient dès que la connexion est reprise dans Administration → Connexions de données.",
      "secondary": "Retour"
    },
    "appDisabled": {
      "title": "Cette app est désactivée",
      "body": "Un administrateur a désactivé cette app. Rien n’a été supprimé — réactivez-la dans Administration → Apps.",
      "secondary": "Retour"
    },
    "screensOff": {
      "title": "Ces écrans sont désactivés",
      "body": "Les écrans du personnel de cette app ont été désactivés. Rien n’a été supprimé — réactivez-les dans Administration → Apps.",
      "secondary": "Retour"
    },
    "appExternal": {
      "title": "Cette app s’ouvre à part",
      "body": "Elle s’ouvre à sa propre adresse, pas dans le tableau de bord.",
      "primary": "L’ouvrir"
    },
    "partOff": {
      "title": "Cette partie de l’application est désactivée",
      "body": "Un administrateur a désactivé cette partie de l’application. Rien n’a été supprimé — réactivez-la dans Administration → Applications, sous Parties.",
      "secondary": "Retour"
    },
    "partsOff": {
      "title": "Rien n’est activé pour vous",
      "body": "Chacun de vos rôles appartient à une partie d’application actuellement désactivée. Rien n’a été supprimé. Demandez à un administrateur d’activer cette partie ou de vous attribuer un autre rôle."
    },
    "outdated": {
      "title": "Cette page n’est plus à jour",
      "body": "Adminium a sans doute été mis à jour pendant que cette page était ouverte, et une partie de la page n’existe plus. Rechargez la page pour continuer.",
      "primary": "Recharger"
    }
  },
  "notFound": {
    "title": "Cette page a disparu",
    "body": "La page que vous cherchez n’existe pas ou a été déplacée. Vérifiez l’URL, ou revenez à votre tableau de bord.",
    "errorLine": "Erreur 404",
    "searchPlaceholder": "Rechercher une page…",
    "matches": "Pages correspondantes",
    "popular": "Destinations populaires",
    "goBack": "Retour",
    "backToDashboard": "Retour au tableau de bord",
    "noMatches": "Aucune page ne correspond à « {query} »"
  },
  "page": {
    "emptyLayout": {
      "title": "Cette page n’a encore rien à afficher",
      "board": "Liez-la à une table avec une colonne de statut : ses lignes deviennent des cartes regroupées en colonnes.",
      "calendar": "Liez-la à une table avec une colonne de date : ses lignes deviennent des événements sur la grille mensuelle.",
      "scheduler": "Liez-la à une table avec une colonne de date et la personne planifiée : ses lignes deviennent des créneaux sur un planning par personne.",
      "action": "Ouvrir les paramètres de la page",
      "askAdmin": "Demandez à un administrateur de terminer sa configuration."
    },
    "invalid": {
      "title": "La configuration de cette page est invalide",
      "body": "Le document de page enregistré a échoué à la validation et ne peut pas être affiché."
    },
    "renderError": {
      "title": "Cette page n’a pas pu s’afficher"
    },
    "tooNew": {
      "title": "Cette page nécessite une version plus récente d’Adminium",
      "body": "Cette page a été enregistrée avec la version de configuration {version}, mais cette version d’Adminium ne comprend que jusqu’à la version {latest}. Mettez Adminium à jour pour l’ouvrir."
    },
    "unknownTemplate": {
      "title": "Modèle de page inconnu",
      "body": "Cette page utilise un modèle que cette version ne reconnaît pas. Il provient peut-être d’un Adminium plus récent ou d’une extension qui n’est pas installée."
    },
    "linkFilters": {
      "pending": "Application des filtres du lien",
      "failedTitle": "Les filtres de ce lien n’ont pas pu être appliqués",
      "failedBody": "La liste n’est pas affichée, pour ne pas la confondre avec la liste filtrée.",
      "showAll": "Afficher toute la liste",
      "group": "Filtres du lien"
    },
    "settingsLoading": "Chargement des paramètres"
  },
  "mutation": {
    "created": "Enregistrement créé",
    "updated": "Enregistrement mis à jour",
    "deleted": "Enregistrement supprimé"
  },
  "undo": {
    "done": "Modification annulée",
    "failed": "Impossible d’annuler cette modification"
  },
  "projectAction": {
    "done": "{label} : terminé",
    "failed": "{label} n’a pas abouti",
    "menu": "Actions",
    "run": "Exécuter",
    "selected": "{count, plural, one {# enregistrement} other {# enregistrements}}"
  },
  "prefs": {
    "theme": {
      "label": "Thème",
      "light": "Clair",
      "dark": "Sombre",
      "system": "Système"
    },
    "accent": {
      "label": "Couleur d’accent",
      "indigo": "Indigo",
      "blue": "Bleu",
      "teal": "Bleu canard",
      "violet": "Violet",
      "rose": "Rose",
      "red": "Rouge",
      "orange": "Orange",
      "black": "Noir"
    },
    "density": {
      "label": "Densité",
      "comfortable": "Confortable",
      "compact": "Compacte"
    },
    "locale": {
      "label": "Langue",
      "directionNote": "Sens du texte : de droite à gauche (défini automatiquement par la langue)",
      "communityDraft": "Cette traduction est une version communautaire : elle n’a pas encore été relue par un locuteur natif."
    }
  },
  "account": {
    "title": "Compte",
    "subtitle": "L'identité de votre session en cours. Gérez les préférences d'affichage et les paramètres de notification sur leurs pages dédiées.",
    "preferencesLink": "Préférences",
    "notificationsLink": "Paramètres de notification",
    "name": "Nom",
    "email": "E-mail",
    "roles": "Rôles",
    "twoFactor": "Double authentification",
    "on": "Activée",
    "off": "Désactivée",
    "nameRequired": "Saisissez votre nom.",
    "confirmPassword": "Mot de passe actuel",
    "confirmPasswordHelper": "Confirmez votre identité avant que votre adresse de connexion ne change.",
    "save": "Enregistrer les modifications",
    "saveFailed": "Impossible d’enregistrer votre profil",
    "saved": "Profil mis à jour",
    "accessTitle": "Accès",
    "accessSubtitle": "Ce que ce compte peut faire, et comment il prouve son identité.",
    "rolesHelper": "Les rôles sont attribués par un administrateur et ne peuvent pas être modifiés depuis votre propre compte.",
    "manageTwoFactor": "Gérer",
    "setUpTwoFactor": "Configurer",
    "securityLink": "Mot de passe et sessions",
    "preferences": {
      "title": "Préférences",
      "subtitle": "L’apparence et la langue d’Adminium pour vous — sur cet appareil et tous ceux où vous vous connectez.",
      "workspaceDefault": "Valeur du serveur",
      "personal": "Personnel",
      "usingDefault": "Valeur par défaut du serveur utilisée ({value})",
      "reset": "Rétablir la valeur du serveur",
      "resetFailed": "Impossible de réinitialiser cette préférence. Réessayez.",
      "appliesInstantly": "Les changements s’appliquent immédiatement et sont enregistrés dans votre profil."
    },
    "emailHelperLink": "Sert à vous connecter. Pour la changer, il faut votre mot de passe et un lien envoyé à la nouvelle adresse.",
    "savedProfileBody": "Vos nouvelles informations sont utilisées sur ce serveur.",
    "emailPendingTitle": "Vérifiez votre nouvelle adresse",
    "emailPendingBody": "Nous avons envoyé un lien à {email}. Tant que vous ne l’avez pas ouvert, continuez à vous connecter avec {current}.",
    "confirmEmail": {
      "action": "Confirmer l’adresse",
      "back": "Retour à votre compte",
      "body": "L’adresse de votre e-mail deviendra l’adresse de connexion de ce compte.",
      "doneBody": "Connectez-vous désormais avec votre nouvelle adresse.",
      "doneTitle": "Adresse modifiée",
      "failedBody": "Il a peut-être expiré, été remplacé par un lien plus récent ou appartient à un autre compte. Vous pouvez en demander un nouveau sur la page de votre compte.",
      "failedTitle": "Ce lien ne fonctionne pas",
      "takenBody": "Cette adresse appartient désormais à un autre compte. Choisissez-en une autre sur la page de votre compte.",
      "title": "Confirmer votre nouvelle adresse"
    }
  },
  "settings": {
    "defaults": {
      "title": "Valeurs par défaut globales",
      "subtitle": "Apparence et langue par défaut pour tout le serveur.",
      "explainer": "Ces valeurs par défaut s’appliquent à tous les utilisateurs tant qu’ils ne les remplacent pas. Chacun peut définir ses propres préférences dans Profil → Préférences — les préférences personnelles l’emportent toujours pour cet utilisateur.",
      "appearanceHeading": "Apparence par défaut",
      "languageHeading": "Langue et région par défaut",
      "adoption": "{following, number} sur {total, plural, one {# utilisateur} other {# utilisateurs}} suivent cette valeur par défaut.",
      "weekStartNote": "Le premier jour de la semaine et les formats de nombres suivent la langue.",
      "save": "Enregistrer les valeurs par défaut",
      "saved": "Valeurs par défaut du serveur mises à jour",
      "saveFailed": "Impossible d’enregistrer les valeurs par défaut du serveur. Réessayez.",
      "liveNote": "L’enregistrement diffuse le changement en direct — les utilisateurs connectés qui suivent une valeur par défaut la voient s’appliquer sans recharger.",
      "workspaceView": {
        "label": "Espaces de travail dans le menu"
      }
    },
    "notifications": {
      "subtitle": "Choisissez de quoi vous êtes notifié et comment",
      "matrixLabel": "Me notifier pour",
      "rowHeader": "Événement",
      "saving": "Enregistrement…",
      "saved": "Enregistré",
      "unavailable": "Pas encore disponible",
      "loading": "Chargement des préférences",
      "errorTitle": "Ces paramètres n’ont pas pu être chargés",
      "emptyTitle": "Rien à configurer pour l’instant",
      "emptyBody": "Les événements de notification apparaissent ici à mesure que leurs producteurs sont livrés.",
      "saveFailed": "Impossible d’enregistrer cette modification."
    },
    "translations": {
      "locales": {
        "heading": "Langues disponibles",
        "help": "Désactivez une langue pour la retirer de tous les sélecteurs de langue. Les personnes qui l’utilisent déjà la conservent jusqu’à ce qu’elles en choisissent une autre."
      },
      "locale": {
        "builtin": "Intégrée",
        "custom": "Personnalisée",
        "overrides": "{count, plural, =0 {aucun texte personnalisé} one {# texte personnalisé} other {# textes personnalisés}}",
        "enable": "Activer",
        "disable": "Désactiver",
        "delete": "Supprimer",
        "deleted": "Langue supprimée",
        "deletedDetail": "{users, plural, one {# personne est revenue} other {# personnes sont revenues}} à la langue par défaut du serveur ; {strings, plural, one {# traduction supprimée} other {# traductions supprimées}}.",
        "deleteFailed": "Impossible de supprimer cette langue",
        "add": "Ajouter une langue",
        "added": "Langue ajoutée",
        "create": "Ajouter la langue",
        "id": "Code de langue",
        "intlTag": "Règles de format issues de",
        "native": "Nom dans la langue elle-même",
        "english": "Nom en anglais",
        "dir": "Sens du texte",
        "ltr": "De gauche à droite",
        "rtl": "De droite à gauche",
        "font": "Écriture",
        "latin": "Latine",
        "arabic": "Arabe",
        "cjk": "Chinois / japonais / coréen",
        "intlHelp": "Les règles de format déterminent le comportement des nombres, des dates et des pluriels. Choisissez la langue la plus proche qui les possède déjà — elle n’a pas à correspondre à votre code de langue."
      },
      "legal": {
        "lockedIn": "Verrouillé en {language}.",
        "lockedWhy": "Ce sont les textes du kit juridique, vérifiés pour chacune de ses 8 langues. On ne peut pas les modifier ici ; une version du kit juridique les modifie, et les apps les lisent depuis le kit.",
        "write": "L’écrire…",
        "writeTitle": "Écrire un texte verrouillé en {language}",
        "wording": "Formulation juridique",
        "why": "C’est la formulation de la loi. Le kit juridique la fournit vérifiée en 8 langues ; {language} n’en fait pas partie, vous l’écrivez donc une fois et déclarez en répondre.",
        "english": "Anglais",
        "model": "le modèle à suivre",
        "checked": "vérifié",
        "whyLocked": "Pourquoi verrouillé",
        "whyLockedText": "Ce qu’une entreprise doit dire à ses clients, en des termes vérifiés au regard de la loi.",
        "never": "Remplir avec l’IA n’écrit jamais de textes verrouillés, et Export pour Adminium ne les propose jamais.",
        "type": "Saisissez cette phrase pour confirmer",
        "copy": "Copier la phrase",
        "matches": "Correspond. Enregistrer est activé.",
        "notYet": "Ne correspond pas encore. Enregistrer reste désactivé jusque-là.",
        "audit": "Enregistré dans le journal d’audit avec votre nom, l’heure, la phrase et le texte.",
        "cancel": "Annuler",
        "save": "Enregistrer le texte verrouillé",
        "saved": "Texte verrouillé enregistré"
      }
    }
  },
  "onboarding": {
    "title": "Prise en main",
    "subtitle": "Quelques étapes pour préparer votre serveur.",
    "loading": "Chargement de votre liste de configuration…",
    "welcome": "Bienvenue sur Adminium, {name} 👋",
    "progressBody": "Vous avez terminé {done} étapes de configuration sur {total}. Terminez les autres pour tout débloquer.",
    "completeBody": "Tout est prêt — votre serveur est entièrement configuré.",
    "ringLabel": "{done} étapes sur {total} terminées",
    "done": "Terminé",
    "skip": "Plus tard",
    "goToWorkspace": "Aller au tableau de bord",
    "help": {
      "title": "Besoin d’aide ?",
      "body": "Nous sommes là pour vous aider à configurer rapidement."
    },
    "steps": {
      "connectDatabase": {
        "title": "Connecter une base de données",
        "desc": "Reliez Adminium à votre base Postgres, MySQL ou SQLite — un rôle en lecture seule suffit.",
        "time": "5 min",
        "action": "Connecter"
      },
      "chooseTables": {
        "title": "Choisir vos tables",
        "desc": "Choisissez les tables qui deviennent des pages — les données personnelles sont masquées par défaut.",
        "time": "2 min",
        "action": "Choisir"
      },
      "inviteTeammates": {
        "title": "Inviter des coéquipiers",
        "desc": "Faites venir votre équipe pour explorer et collaborer.",
        "time": "2 min",
        "action": "Inviter"
      },
      "workspaceDefaults": {
        "title": "Définir les valeurs par défaut du serveur",
        "desc": "Thème, accent, densité et langue pour tout le monde.",
        "time": "1 min",
        "action": "Définir"
      }
    },
    "entry": {
      "wayBack": "Prise en main · {done}/{total}",
      "dismiss": "Masquer la liste de configuration",
      "continue": "Continuer la configuration",
      "banner": "Terminez la configuration de votre serveur — {done} étapes sur {total} effectuées."
    },
    "timeZone": {
      "question": "L’horloge de votre serveur est réglée sur {zone}. Quelle heure vos clients lisent-ils ?",
      "desc": "Les e-mails et les rappels indiquent leurs heures dans ce fuseau horaire.",
      "label": "Fuseau horaire",
      "noMatch": "Aucun fuseau horaire correspondant",
      "save": "Enregistrer",
      "failed": "Le fuseau horaire n’a pas pu être enregistré. Réessayez.",
      "choose": "Choisir"
    },
    "desktopSetup": {
      "title": "Bienvenue dans Adminium",
      "subtitle": "Quatre étapes rapides et Adminium aura construit une application d’administration à partir de votre base de données. Tout reste sur cet ordinateur.",
      "progress": "Progression de la configuration",
      "back": "Retour",
      "continue": "Continuer",
      "createAccount": "Créer le compte et continuer",
      "step": {
        "location": "Bienvenue",
        "database": "Votre première base de données",
        "account": "Votre compte",
        "generate": "Générer"
      },
      "dataDir": {
        "heading": "Où Adminium doit-il conserver vos données ?",
        "description": "Vos bases de données, vos réglages et vos sauvegardes vivent tous dans ce dossier. Tout reste sur cet ordinateur — rien n’est envoyé nulle part.",
        "label": "Dossier de données",
        "loading": "Lecture de l’emplacement actuel…",
        "pending": "Adminium redémarre lorsque vous continuez, afin de basculer vers ce dossier.",
        "change": "Modifier…",
        "revert": "Annuler",
        "dialogTitle": "Choisissez où Adminium conserve vos données",
        "cloudSyncTitle": "Ce dossier est synchronisé avec le cloud",
        "cloudSyncWarning": "Adminium stocke ses données dans des fichiers SQLite. {provider} synchronise les fichiers de « {folder} » en les copiant en arrière-plan, ce qui peut corrompre une base de données ouverte — et faire perdre des données sans avertissement. Choisissez un dossier en dehors de {provider}.",
        "chooseAnother": "Choisir un autre dossier",
        "useAnyway": "L’utiliser quand même — j’accepte le risque",
        "unusableTitle": "Adminium ne peut pas utiliser ce dossier",
        "failed": "Adminium n’a pas pu utiliser ce dossier."
      },
      "source": {
        "heading": "À partir de quoi Adminium doit-il construire ?",
        "description": "Adminium lit le schéma d’une base de données et en génère une application d’administration. Vous pourrez ajouter d’autres bases plus tard.",
        "groupLabel": "Source de la base de données",
        "local": {
          "title": "Créer une base de données locale",
          "description": "Partez de zéro, ou d’un fichier de schéma que vous avez déjà. La base est créée dans votre dossier de données.",
          "name": "Nom de la base de données",
          "namePlaceholder": "Opérations",
          "nameUnusable": "Utilisez au moins une lettre ou un chiffre — le nom du fichier en est dérivé.",
          "fileHelper": "Crée {file}",
          "schemaLabel": "Partir de",
          "blank": "Vide",
          "fromFile": "Un fichier de schéma",
          "schemaFile": "Fichier de schéma",
          "schemaFileHelper": ".sql, pg_dump, Prisma, Drizzle, TypeORM, Sequelize, schema.rb, Django ou JSON Adminium. Adminium le traduit en SQLite.",
          "placeholder": "Générer automatiquement des entrées d’exemple",
          "placeholderHelper": "Vous avez importé un schéma sans lignes. Remplissez chaque table de données d’exemple réalistes pour que vos tableaux de bord et graphiques s’affichent immédiatement."
        },
        "openSqlite": {
          "title": "Ouvrir un fichier SQLite existant",
          "description": "Pointez Adminium vers un fichier .sqlite de cet ordinateur. Il est ouvert là où il se trouve — rien n’est copié ni déplacé.",
          "browse": "Choisir un fichier .sqlite…",
          "change": "Choisir un autre fichier…",
          "networkTitle": "Ce fichier se trouve sur un partage réseau",
          "networkBody": "Le verrouillage SQLite n’est pas fiable sur les partages de fichiers réseau, et une connexion interrompue en pleine écriture peut corrompre la base. Une copie sur le disque de cet ordinateur est plus sûre."
        },
        "remote": {
          "title": "Se connecter à une base de données serveur",
          "description": "PostgreSQL ou MySQL. Nécessite une base de données accessible sur le réseau ; les tables propres à Adminium restent malgré tout sur cet ordinateur.",
          "networkNote": "Nécessite une base de données accessible sur le réseau",
          "metaNote": "Les tables propres à Adminium — vos pages, vos réglages et votre connexion — restent dans le dossier de données de cet ordinateur dans tous les cas.",
          "engine": "Moteur",
          "name": "Nom de la connexion",
          "namePlaceholder": "Production",
          "dsn": "Chaîne de connexion",
          "dsnHelper": "Adminium la teste au moment de se connecter. Utilisez un rôle en lecture seule si vous ne voulez que des tableaux de bord."
        },
        "demo": {
          "title": "Explorer la base de démonstration",
          "description": "Une base d’exploitation d’équipe prête à l’emploi, pour voir ce qu’Adminium construit avant de le pointer vers vos propres données. Supprimez-la quand vous voulez.",
          "unavailable": "Cette version n’inclut pas les données de démonstration, il n’y a donc rien à charger. Choisissez l’une des options ci-dessus."
        }
      },
      "account": {
        "heading": "Créez votre compte",
        "description": "Il s’agit du compte administrateur de cette copie d’Adminium. Le mot de passe protège vos sauvegardes et toute personne avec qui vous partagez sur votre réseau — il ne vous sera pas demandé à chaque lancement.",
        "name": "Votre nom",
        "email": "E-mail",
        "password": "Mot de passe",
        "passwordHelper": "Au moins {min} caractères.",
        "confirm": "Confirmer le mot de passe",
        "strength": "Force du mot de passe",
        "strengthLevels": {
          "weak": "Faible",
          "fair": "Moyen",
          "good": "Bon",
          "strong": "Fort"
        },
        "singleUser": "Ignorer la connexion sur cet ordinateur",
        "singleUserHelper": "Adminium vous connecte automatiquement lorsque vous l’ouvrez ici. Désactivez cette option si d’autres personnes utilisent cette machine. Vous pourrez la modifier plus tard dans Réglages → Bureau.",
        "locale": "Langue",
        "theme": "Apparence",
        "alreadyExists": "Cette copie d’Adminium possède déjà un compte. Connectez-vous avec celui-ci.",
        "failed": "Adminium n’a pas pu créer ce compte."
      },
      "generate": {
        "checking": "Vérification de la connexion…",
        "creating": "Configuration de votre base de données…",
        "introspecting": "Lecture de votre schéma — tables, colonnes et relations…",
        "working": "En cours…",
        "offlineNote": "Tout cela se passe sur cet ordinateur.",
        "failedTitle": "Adminium n’a pas pu configurer cette base de données",
        "refusedTitle": "Adminium n’a pas pu se connecter à cette base de données",
        "failedBody": "Un problème est survenu. Réessayez.",
        "retry": "Réessayer",
        "changeConnection": "Modifier la connexion",
        "connectRefused": "La base de données a refusé la connexion.",
        "readFailed": "Adminium n’a pas pu lire les tables de cette base de données."
      }
    },
    "connectProvider": {
      "or": "ou",
      "supabase": {
        "title": "Connecter Supabase",
        "body": "Connectez-vous à Supabase et choisissez un projet.",
        "action": "Connecter Supabase",
        "again": "Reconnecter Supabase",
        "expired": "La connexion Supabase a expiré.",
        "failed": "Impossible de connecter Supabase.",
        "connecting": "Connexion de votre projet Supabase…",
        "picked": "Choisi. Vous vous connecterez à Supabase une fois votre compte créé."
      },
      "existing": {
        "title": "Utiliser un projet existant",
        "change": "Modifier",
        "label": "Saisissez le mot de passe de la base de données du projet {project}",
        "labelNoName": "Saisissez le mot de passe de la base de données de ce projet",
        "help": "L’opérateur ne le voit jamais : il va directement à cette installation.",
        "connect": "Connecter",
        "back": "Retour",
        "failed": "Ce mot de passe n’a pas permis la connexion. Vérifiez-le et réessayez."
      }
    }
  },
  "views": {
    "baseView": "Tous les enregistrements",
    "menuLabel": "Vues enregistrées",
    "saveAs": "Enregistrer la vue actuelle…",
    "updateActive": "Mettre à jour « {name} »",
    "rename": "Renommer…",
    "setDefault": "Définir par défaut",
    "delete": "Supprimer…",
    "saveTitle": "Enregistrer la vue",
    "save": "Enregistrer la vue",
    "renameTitle": "Renommer la vue",
    "saveName": "Enregistrer le nom",
    "nameLabel": "Nom de la vue",
    "namePlaceholder": "ex. Actifs ce mois-ci",
    "nameRequired": "Saisissez un nom pour cette vue.",
    "saveFailed": "Impossible d’enregistrer la vue.",
    "deleteTitle": "Supprimer la vue",
    "deleteBody": "Cela supprime la vue enregistrée. Vos données ne sont pas affectées.",
    "deletePrompt": "Saisissez le nom de la vue pour confirmer",
    "deleteConfirm": "Supprimer la vue",
    "savedToast": "Vue « {name} » enregistrée.",
    "updatedToast": "Vue « {name} » mise à jour.",
    "defaultToast": "« {name} » est désormais la vue par défaut.",
    "deletedToast": "Vue « {name} » supprimée."
  },
  "builder": {
    "view": "Aperçu",
    "edit": "Modifier",
    "done": "Terminé",
    "addWidget": "Ajouter un widget",
    "saveLayout": "Enregistrer la disposition",
    "saving": "Enregistrement…",
    "savedShort": "Enregistré",
    "options": "Options du tableau de bord",
    "resetLayout": "Réinitialiser la disposition",
    "resetTitle": "Réinitialiser à la disposition partagée ?",
    "resetBody": "Cela supprime vos modifications personnelles et restaure le tableau de bord que tout le monde voit. Vos données ne sont pas affectées.",
    "resetConfirm": "Réinitialiser la disposition",
    "resetDone": "Disposition réinitialisée sur la valeur partagée par défaut.",
    "sharedNote": "Vous modifiez le tableau de bord partagé que tout le monde voit.",
    "personalNote": "Vous modifiez votre disposition personnelle — vous seul voyez ces changements.",
    "sampleNote": "Les cartes affichent des chiffres d’exemple pendant la modification. Vos données reviennent quand vous avez fini de modifier.",
    "savedShared": "Tableau de bord enregistré pour tous les utilisateurs autorisés.",
    "empty": "Ce tableau de bord ne contient encore aucun widget.",
    "emptyAction": "Ajouter un widget",
    "palette": {
      "title": "Ajouter un widget",
      "count": "{count} widgets",
      "searchLabel": "Rechercher des widgets",
      "searchPlaceholder": "Rechercher des widgets…",
      "clear": "Effacer la recherche",
      "noResults": "Aucun widget ne correspond à « {query} ».",
      "add": "Ajouter {name}",
      "added": "{name} ajouté."
    },
    "inspector": {
      "title": "Configurer le widget",
      "empty": "Ce widget n’a aucune option à configurer.",
      "locked": "Verrouillé",
      "lockedHint": "Ce champ est défini par la source et ne peut pas être modifié ici.",
      "selectPlaceholder": "Sélectionner…",
      "increment": "Augmenter",
      "decrement": "Diminuer",
      "done": "Terminé"
    },
    "item": {
      "configure": "Configurer {name}",
      "duplicate": "Dupliquer {name}",
      "remove": "Supprimer {name}",
      "removed": "{name} supprimé.",
      "duplicated": "{name} dupliqué.",
      "unboundHint": "Ce widget affiche des données d’exemple ici et sur la page en ligne. Ouvrez « Configurer » pour le connecter à une table.",
      "unbound": "Données d’exemple"
    },
    "families": {
      "kpi": "Indicateurs",
      "charts": "Graphiques",
      "tables": "Tableaux",
      "feeds": "Flux",
      "calendar": "Calendrier",
      "boards": "Tableaux Kanban",
      "geo": "Cartes",
      "media": "Médias",
      "communication": "Communication",
      "forms": "Formulaires",
      "chrome": "Navigation",
      "system": "Système",
      "domain": "Domaine"
    },
    "versions": "Versions",
    "versionsEmpty": "Aucune version enregistrée pour l’instant",
    "saveAsVersion": "Enregistrer comme version",
    "saveVersionTitle": "Enregistrer une version",
    "saveVersionBody": "Capture l’état actuel du document. Restaurez-le à tout moment depuis Versions.",
    "versionName": "Nom de la version",
    "versionNamePlaceholder": "p. ex. Avant le changement des tarifs T3",
    "discard": "Abandonner les modifications",
    "discardTitle": "Abandonner vos modifications ?",
    "discardBody": "Le tableau de bord revient à son état à l’ouverture de l’éditeur. Vos données ne sont pas affectées.",
    "discardConfirm": "Abandonner les modifications",
    "keepEditing": "Continuer l’édition",
    "discarded": "Modifications abandonnées.",
    "binding": {
      "addFilter": "Ajouter un filtre",
      "brokenBody": "Elle ne correspond plus à une requête que cette version sait comprendre : le widget affiche donc une erreur sur la page en ligne.",
      "brokenTitle": "La requête de ce widget est cassée",
      "bucketColumn": "Colonne de date",
      "bucketRequired": "Choisissez la colonne qui porte la date.",
      "bucketUnit": "Regrouper le temps par",
      "columnNone": "Aucune",
      "columnPlaceholder": "Choisissez une colonne…",
      "connect": "Connecter aux données",
      "edit": "Modifier la requête",
      "event": {
        "category": "Colonne de catégorie (facultatif)",
        "date": "Colonne de date de début",
        "end": "Colonne de date de fin (facultatif)",
        "title": "Colonne de titre"
      },
      "filterColumnRequired": "Choisissez une colonne.",
      "filterColumn": "Colonne",
      "filterListHelper": "Séparez les valeurs par des virgules.",
      "filterOp": "Condition",
      "filterValue": "Valeur",
      "fn": {
        "avg": "Moyenne",
        "countDistinct": "Nombre de valeurs distinctes",
        "count": "Nombre de lignes",
        "max": "Maximum",
        "median": "Médiane",
        "min": "Minimum",
        "sum": "Somme"
      },
      "groupByColumns": "Colonnes",
      "groupByRequired": "Cette vue nécessite une colonne de ventilation.",
      "groupByRows": "Lignes",
      "groupBy": "Regrouper par",
      "incompleteBody": "Renseignez les champs signalés — une requête écrite à moitié échouerait sur le tableau de bord en ligne.",
      "incompleteTitle": "Cette requête n’est pas terminée",
      "limit": "Nombre maximal de lignes à récupérer",
      "loadingSchema": "Chargement des tables…",
      "lossyBody": "Certaines de ses parties — mesures supplémentaires, tris ou liens vers les filtres de page — ne sont pas affichées ici et seront supprimées si vous enregistrez.",
      "lossyTitle": "Cette requête est plus avancée que l’éditeur",
      "measureColumnRequired": "Ce calcul nécessite une colonne.",
      "measureColumn": "Sur la colonne",
      "measureFn": "Calculer",
      "noConnectionBody": "Les widgets ne peuvent être liés aux données que sur une page rattachée à une connexion.",
      "noConnectionTitle": "Cette page n’a aucune connexion à une base de données",
      "noDateColumns": "Cette table n’a aucune colonne de type date ou horodatage.",
      "noFilters": "Aucun filtre — toutes les lignes de la table sont comptées.",
      "noSnapshotBody": "Les tables et les colonnes proviennent de la dernière introspection de la connexion. Lancez une introspection dans l’Administration, puis rouvrez cet éditeur.",
      "noSnapshotTitle": "Aucun instantané de schéma pour cette connexion",
      "op": {
        "between": "est compris entre",
        "ilike": "contient (casse ignorée)",
        "in": "fait partie de",
        "isNull": "est vide",
        "like": "contient",
        "notNull": "n’est pas vide"
      },
      "orderAsc": "Plus ancien / plus petit d’abord",
      "orderBy": "Trier par",
      "orderDesc": "Plus récent / plus grand d’abord",
      "orderDir": "Sens",
      "orderNone": "Ordre de la base de données",
      "pickTableFirst": "Choisissez une table pour sélectionner ses colonnes.",
      "removeFilter": "Retirer le filtre",
      "remove": "Supprimer la source de données",
      "save": "Utiliser cette requête",
      "sectionBreakdown": "Ventilation",
      "sectionColumns": "Colonnes",
      "sectionFilters": "Filtres",
      "sectionMeasure": "Mesure",
      "sectionRows": "Lignes",
      "sectionSource": "Source",
      "sectionTime": "Axe temporel",
      "sectionWindow": "Période",
      "selectColumns": "Colonnes à afficher",
      "selectRequired": "Choisissez au moins une colonne à afficher.",
      "shape": {
        "calendarEvents": "Des événements datés",
        "categorical": "Une valeur par catégorie",
        "distribution": "La répartition d’une colonne",
        "matrix": "Une grille de lignes par colonnes",
        "metricDelta": "Un nombre, comparé à la période précédente",
        "multiTimeseries": "Une courbe dans le temps par catégorie",
        "recordList": "Une liste de lignes",
        "record": "Une seule ligne",
        "singleMetric": "Un seul nombre",
        "stream": "Un flux en direct des lignes récentes",
        "timeseries": "Une valeur dans le temps",
        "tree": "Une valeur par catégorie, répartie sur deux niveaux",
        "geoPoints": "Une valeur par lieu ou région",
        "flows": "Le volume qui passe d’une catégorie à une autre",
        "ohlc": "Ouverture, plus haut, plus bas et clôture par période",
        "booleanMap": "Un indicateur activé/désactivé par clé"
      },
      "shapeHelper": "Modifier ce choix change les réglages de requête applicables.",
      "shapeLabel": "Ce que ce widget affiche",
      "summaryColumns": "{count, plural, one {# colonne} other {# colonnes}}",
      "summaryFilters": "{count, plural, one {# filtre} other {# filtres}}",
      "tableEmpty": "Aucune table correspondante.",
      "tablePlaceholder": "Rechercher des tables…",
      "tableRequired": "Choisissez une table à interroger.",
      "table": "Table ou vue",
      "title": "Source de données",
      "unbindableBody": "Il affiche une forme de données que le moteur de requêtes ne construit pas encore : il rend donc son propre contenu d’exemple.",
      "unbindableTitle": "Ce widget ne peut pas encore interroger de données",
      "unboundBody": "Il affiche des chiffres d’exemple ici ET sur la page en ligne. Connectez-le à une table pour afficher des données réelles.",
      "unboundTitle": "Non connecté à vos données",
      "unit": {
        "day": "Quotidien",
        "hour": "Horaire",
        "month": "Mensuel",
        "quarter": "Trimestriel",
        "week": "Hebdomadaire",
        "year": "Annuel"
      },
      "valueColumnRequired": "Choisissez la colonne à mesurer.",
      "valueColumn": "Colonne de valeur",
      "windowColumn": "Colonne de date",
      "windowLast": "Sur les",
      "windowNone": "Depuis le début",
      "windowRequired": "La comparaison avec la période précédente nécessite une colonne de date.",
      "windowUnit": {
        "day": "derniers jours",
        "hour": "dernières heures",
        "month": "derniers mois",
        "quarter": "derniers trimestres",
        "week": "dernières semaines",
        "year": "dernières années"
      },
      "windowUnitLabel": "Unité",
      "role": {
        "flagKey": "Colonne de clé",
        "flagValue": "Colonne activé/désactivé"
      },
      "roleColumnsRequired": "Renseignez chaque colonne obligatoire et ne laissez aucun vide avant une colonne renseignée, car les colonnes sont lues dans l’ordre.",
      "readKind": "Ce qui est lu",
      "kind": {
        "query": "Les lignes de la table",
        "cohort": "Qui revient (une cohorte)",
        "funnel": "Jusqu’où vont les lignes (un entonnoir)"
      },
      "lossyPeriodBody": "Sa période fixe n’est pas affichée ici et sera perdue si vous enregistrez.",
      "sectionCohort": "Qui revient",
      "cohort": {
        "first": "Première date",
        "firstHelper": "Chaque ligne rejoint le groupe de la semaine ou du mois de cette date.",
        "firstRequired": "Choisissez la date à laquelle chaque ligne commence.",
        "returns": "Revient dans",
        "returnsHelper": "Une table avec une colonne qui renvoie à ces lignes.",
        "noReturns": "Aucune table ne renvoie à celle-ci.",
        "returnsRequired": "Choisissez la table dans laquelle les lignes reviennent.",
        "returnsPlaceholder": "Choisissez une table…",
        "link": "Liée par",
        "linkRequired": "Choisissez la colonne qui renvoie à cette table.",
        "returnsDate": "Date du retour",
        "returnsDateRequired": "Choisissez la date à laquelle une ligne est revenue.",
        "unit": "Grouper par",
        "periods": "Périodes affichées",
        "periodsHelper": "De 2 à 12, celle-ci comprise.",
        "value": "Chaque case affiche",
        "percent": "La part du groupe",
        "count": "Combien sont revenus"
      },
      "sectionFunnel": "Jusqu’où vont les lignes",
      "funnel": {
        "by": "Étapes",
        "byStages": "Les étapes d’une colonne à choix",
        "byDates": "Des colonnes de date, dans l’ordre",
        "stageColumn": "Colonne à choix",
        "noChoices": "Cette table n’a pas de colonne à choix.",
        "stageColumnRequired": "Choisissez une colonne à choix.",
        "steps": "Étapes, dans l’ordre",
        "stepsHelper": "Une ligne à une étape plus loin compte à chaque étape avant elle.",
        "stepsRequired": "Choisissez de 2 à 12 étapes.",
        "dates": "Une ligne a atteint une étape quand sa date et chacune des précédentes sont remplies.",
        "step": "Étape {n}",
        "removeStep": "Retirer l’étape {n}",
        "addStep": "Ajouter une étape",
        "datesRequired": "Choisissez de 2 à 6 colonnes de date différentes, sans étape vide.",
        "follows": "Seulement les lignes de la période du tableau",
        "on": "Période lue sur",
        "onFirst": "La date de la première étape",
        "onRequired": "Choisissez la date sur laquelle la période est lue."
      }
    }
  },
  "setup": {
    "title": "Configurer Adminium",
    "subtitle": "Créez le premier administrateur. Cela n’arrive qu’une fois.",
    "progress": "Progression de la configuration",
    "steps": {
      "account": "Compte administrateur",
      "consent": "Confidentialité"
    },
    "account": {
      "name": "Votre nom",
      "email": "E-mail",
      "emailInvalid": "Saisissez une adresse e-mail valide.",
      "password": "Mot de passe",
      "passwordHelper": "Au moins {min} caractères.",
      "passwordTooShort": "Utilisez au moins {min} caractères.",
      "confirm": "Confirmer le mot de passe",
      "passwordMismatch": "Les mots de passe ne correspondent pas.",
      "continue": "Continuer",
      "strength": "Robustesse du mot de passe",
      "strengthLevels": {
        "weak": "Faible",
        "fair": "Moyen",
        "good": "Bon",
        "strong": "Fort"
      }
    },
    "consent": {
      "telemetry": {
        "title": "Partager des données d’usage anonymes",
        "description": "Nous aide à voir quels moteurs de base de données prioriser. Désactivé tant que vous ne l’activez pas."
      },
      "updates": {
        "title": "Rechercher les nouvelles versions",
        "description": "Affiche un avis lorsqu’une nouvelle version — y compris un correctif de sécurité — est disponible. Cela interroge GitHub sur la dernière version, ce qui lui révèle l’adresse IP et la version de cette instance. Rien d’autre n’est envoyé."
      },
      "sentTitle": "Exactement ce qui est envoyé :",
      "sent": {
        "instanceId": "Un identifiant d’instance aléatoire (un UUID généré ici ; non dérivé de votre nom, de votre hôte ni de votre base de données)",
        "version": "La version d’Adminium exécutée par cette instance",
        "engines": "Les types de moteurs de base de données connectés (par ex. « postgres ») — les types seulement"
      },
      "neverTitle": "Jamais envoyé :",
      "never": {
        "schema": "Votre schéma — aucun nom de table, de colonne ni d’énumération",
        "rows": "Vos données — pas une seule ligne, jamais",
        "connections": "Chaînes de connexion, noms d’hôte ou identifiants",
        "people": "E-mails, noms ou identifiants d’utilisateurs",
        "llm": "Invites d’IA ou contenus d’exécution"
      },
      "reversible": "Les deux sont désactivés par défaut et vous pourrez les modifier plus tard dans les Paramètres.",
      "back": "Retour",
      "finish": "Créer le compte administrateur"
    },
    "error": {
      "alreadyCompleted": "Cette instance a déjà été configurée. Connectez-vous avec le compte administrateur existant.",
      "rejected": "Le serveur a refusé ces informations. Vérifiez l’e-mail et le mot de passe, puis réessayez.",
      "failed": "Échec de la configuration. Vérifiez votre connexion et réessayez."
    }
  },
  "about": {
    "title": "À propos d’Adminium",
    "subtitle": "Version, licence et emplacement du code source de cette instance.",
    "version": "Version",
    "license": "Licence",
    "metaStore": "Métabase",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "Libre et open source",
      "body": "Adminium est open source sous licence MIT. Vous êtes libre de l’utiliser, de l’étudier, de le modifier et de le partager, de le vendre ou de l’héberger pour d’autres ; gardez la mention de copyright et de licence avec le code."
    },
    "viewLicense": "Lire la licence",
    "viewSource": "Obtenir le code source",
    "updates": {
      "title": "Mises à jour",
      "description": "Si cette instance recherche de nouvelles versions."
    },
    "update": {
      "disabled": "La recherche de mises à jour est désactivée : cette instance ne contacte jamais GitHub. Activez-la dans les Paramètres pour être informé des nouvelles versions.",
      "current": "Vous utilisez la dernière version.",
      "available": "Adminium {version} est disponible",
      "availableBody": "Vous utilisez actuellement {version}.",
      "viewRelease": "Voir les notes de version"
    },
    "desktop": {
      "unknown": "Inconnu",
      "appVersion": "Version de l’application",
      "serverVersion": "Version du serveur",
      "migration": "Migration du méta-store",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Runtime Node",
      "system": {
        "title": "Système"
      },
      "dataDir": "Répertoire de données",
      "reveal": "Afficher dans le dossier",
      "secret": {
        "title": "Stockage du secret",
        "safe": "Chiffré par votre système d’exploitation",
        "plainWarning": "Cet ordinateur ne dispose d’aucun trousseau système, votre secret Adminium est donc stocké en clair sur le disque. Toute personne pouvant lire les fichiers de cette machine peut le lire. Configurez un trousseau de connexion (ou un service de secrets Linux) et redémarrez Adminium pour le protéger."
      },
      "updates": {
        "title": "Mises à jour",
        "mode": {
          "notify": "M’avertir des nouvelles versions",
          "manual": "Uniquement quand je vérifie",
          "disabled": "Désactivé (hors ligne)"
        },
        "disabledBody": "Les mises à jour automatiques sont désactivées (hors ligne). Installez les nouvelles versions manuellement.",
        "check": "Rechercher des mises à jour",
        "checking": "Vérification…",
        "lastChecked": "Dernière vérification {when}",
        "available": "La version {version} est disponible",
        "none": "Vous utilisez la dernière version.",
        "unavailable": "Les mises à jour sont désactivées dans cette installation.",
        "error": "Impossible de rechercher des mises à jour.",
        "download": "Télécharger la mise à jour",
        "downloading": "Téléchargement… {percent} %",
        "downloaded": "La version {version} est prête à être installée",
        "restart": "Redémarrer pour installer",
        "downloadError": "Le téléchargement ne s’est pas terminé. Vous pouvez réessayer.",
        "toast": {
          "available": "Une nouvelle version d’Adminium est disponible",
          "view": "Afficher",
          "downloading": "Téléchargement de la mise à jour en arrière-plan",
          "downloaded": "Mise à jour prête à installer",
          "downloadedBody": "Redémarrez Adminium pour terminer la mise à jour.",
          "restart": "Redémarrer maintenant",
          "failed": "La mise à jour n’a pas pu être téléchargée"
        }
      },
      "legal": {
        "title": "Licences",
        "agpl": "Adminium Desktop est open source sous licence MIT.",
        "viewLicense": "Voir la licence",
        "licenseTitle": "Licence MIT",
        "licenseUnavailable": "Le fichier de licence intégré n’est pas disponible dans cette version.",
        "viewNotices": "Licences tierces",
        "noticesTitle": "Mentions des tiers",
        "noticesUnavailable": "Les mentions des tiers sont générées lors de l’empaquetage de l’application et ne sont pas disponibles dans cette version.",
        "source": "Code source",
        "close": "Fermer"
      },
      "telemetry": {
        "title": "Données d’utilisation anonymes",
        "label": "Partager des données d’utilisation anonymes",
        "description": "Nous aide à décider quels moteurs de base de données prioriser. Désactivé sauf si vous l’activez ; aucun schéma, donnée ou information personnelle n’est jamais envoyé.",
        "saveFailed": "Impossible d’enregistrer ce paramètre. Réessayez."
      },
      "diagnostics": {
        "title": "Diagnostics",
        "description": "Détails utiles pour signaler un problème. Aucun schéma ni donnée n’est inclus.",
        "copy": "Copier les infos de diagnostic",
        "copied": "Copié",
        "showLogs": "Afficher les journaux",
        "dataSize": "Taille des données : {size}"
      }
    },
    "putOnline": {
      "title": "Mettre en ligne",
      "body": "Faites tourner cette installation à sa propre adresse publique.",
      "cta": "Mettre en ligne…"
    },
    "countryCredit": {
      "before": "Pays des visiteurs :",
      "after": "({licence}), données de {month}."
    }
  },
  "changelog": {
    "title": "Journal des modifications",
    "subtitle": "Nouveautés produit et versions.",
    "allReleases": "Toutes les versions",
    "tag": {
      "new": "Nouveau",
      "improved": "Amélioré",
      "fixed": "Corrigé",
      "security": "Sécurité"
    },
    "filter": {
      "all": "Tout",
      "label": "Filtrer les modifications par type"
    },
    "empty": {
      "title": "Rien sous ce filtre",
      "body": "Aucune version n’a encore comporté de modification de ce type.",
      "clear": "Afficher toutes les modifications"
    }
  },
  "kb": {
    "title": "Base de connaissances",
    "subtitle": "{count, plural, one {# guide} other {# guides}} · documentation complète sur docs.adminium.dev",
    "openDocs": "Ouvrir la documentation",
    "browse": "Parcourir par thème",
    "hero": {
      "title": "Comment pouvons-nous vous aider ?",
      "subtitle": "Cherchez dans les guides, la doc API et le dépannage.",
      "placeholder": "Rechercher dans la base de connaissances…",
      "label": "Rechercher dans la base de connaissances",
      "clear": "Effacer la recherche"
    },
    "category": {
      "start": "Premiers pas",
      "connect": "Connecter des données",
      "api": "API et développement",
      "security": "Sécurité et accès",
      "selfhost": "Auto-hébergement",
      "trouble": "Dépannage",
      "count": "{count, plural, one {# article} other {# articles}}",
      "selected": "Filtré"
    },
    "list": {
      "all": "Tous les guides",
      "clear": "Effacer le filtre"
    },
    "empty": {
      "title": "Aucun guide ne correspond à votre recherche",
      "body": "Essayez un autre mot, ou cherchez dans la documentation complète sur docs.adminium.dev.",
      "openDocs": "Ouvrir la documentation"
    },
    "article": {
      "apiKeys": {
        "title": "S’authentifier avec des clés d’API",
        "excerpt": "Créer et révoquer des clés, et pourquoi une clé ne vous est montrée qu’une seule fois."
      },
      "audit": {
        "title": "Lire le journal d’audit",
        "excerpt": "Qui a changé quoi, quand, et depuis où."
      },
      "backup": {
        "title": "Sauvegarder et déplacer une instance",
        "excerpt": "export-zip regroupe votre configuration serveur ; l’import rejoue la même installation ailleurs."
      },
      "columnRules": {
        "title": "Règles sur une colonne",
        "excerpt": "Ce qui remplit une colonne, ce qu’elle accepte et ses limites — à chaque écriture, pas seulement dans un formulaire."
      },
      "connectDb": {
        "title": "Connecter votre première base de données",
        "excerpt": "Pointez Adminium vers PostgreSQL, MySQL ou SQLite et générez une application d’administration."
      },
      "connectionFails": {
        "title": "Une connexion à la base échoue",
        "excerpt": "Lisez la carte de diagnostic : hôte, port, TLS, et l’IP que votre base doit autoriser."
      },
      "createDialog": {
        "title": "Les boîtes de dialogue Nouveau et Modifier",
        "excerpt": "D'où vient chaque champ, et comment concevoir la vôtre au lieu de celle qui est générée."
      },
      "docker": {
        "title": "Auto-héberger avec Docker",
        "excerpt": "L’image officielle, docker-compose, et l’usage d’une base méta séparée."
      },
      "firstAdmin": {
        "title": "Créer votre premier super-administrateur",
        "excerpt": "Ce que demande l’assistant de première exécution, et pourquoi il ne peut s’exécuter qu’une fois."
      },
      "install": {
        "title": "Installer Adminium",
        "excerpt": "Créez un projet avec une seule commande, ou lancez Adminium via docker run ou depuis un dépôt source."
      },
      "lineItems": {
        "title": "Lignes et réservations",
        "excerpt": "Tableaux de lignes enfants avec totaux en direct, calendriers liés à ce qui est déjà réservé, et un enregistrement par puce."
      },
      "manifest": {
        "title": "Le manifeste de page",
        "excerpt": "Comment une page se décrit en configuration, et comment en modifier une à la main."
      },
      "missingTables": {
        "title": "Des tables manquent après l’introspection",
        "excerpt": "Visibilité du schéma, tables exclues, et relance de la génération."
      },
      "readOnly": {
        "title": "Utiliser un rôle en lecture seule",
        "excerpt": "L’introspection ne lit que les métadonnées du schéma. Donnez à Adminium le minimum de privilèges."
      },
      "rest": {
        "title": "Référence de l’API REST",
        "excerpt": "Tous les points d’accès exposés par l’application générée, avec les formats de requête et de réponse."
      },
      "publicApi": {
        "title": "Points de terminaison et clés pour vos pages",
        "excerpt": "Permettez à une page ou à un autre serveur d’appeler les tables de votre choix, avec des clés limitées à des points de terminaison et à des méthodes."
      },
      "apiDocsPage": {
        "title": "La page de documentation de l’API",
        "excerpt": "Publiez /api-docs pour que les personnes qui appellent votre API puissent la parcourir et essayer une requête."
      },
      "roles": {
        "title": "Rôles et permissions",
        "excerpt": "Attribuez Lecteur, Éditeur et Admin, et construisez vos propres rôles depuis la matrice de permissions."
      },
      "schemaFile": {
        "title": "Générer depuis un fichier de schéma",
        "excerpt": "Importez un schéma Prisma, un models.py Django, un schema.rb Rails ou un dump .sql — sans aucune connexion."
      },
      "secrets": {
        "title": "Comment Adminium stocke vos secrets",
        "excerpt": "Les identifiants de connexion sont chiffrés au repos avec ADMINIUM_SECRET. Les clés d’API sont hachées."
      },
      "tableFilters": {
        "title": "Filtrer un tableau",
        "excerpt": "Les six types de filtre, les deux qu’une page obtient d’elle-même, et leur place dans une vue enregistrée."
      },
      "telemetry": {
        "title": "Télémétrie et vérification des mises à jour",
        "excerpt": "Les deux sont opt-in et désactivées par défaut. Ce qui est envoyé si vous les activez."
      },
      "saveAsApp": {
        "title": "Enregistrer une base de données comme application",
        "excerpt": "Transformez ce que vous avez construit sur une base de données en fichier d’application, avec la vérification, l’empreinte et chaque version enregistrée."
      },
      "installOwnApp": {
        "title": "Installer une application enregistrée par quelqu’un",
        "excerpt": "La vérification avant d’installer un fichier d’application, sa mise à jour, et chaque refus expliqué simplement."
      },
      "appsPerDatabase": {
        "title": "Une application sur plusieurs bases de données",
        "excerpt": "Installez la même application une fois par base de données : ce que chaque copie garde pour elle, et une seule version pour toutes les copies."
      },
      "workspaces": {
        "title": "Espaces de travail",
        "excerpt": "Regroupez les bases de données d’un serveur en espaces de travail, un par entreprise, et choisissez comment le menu les affiche."
      },
      "workspaceSenders": {
        "title": "Un expéditeur d’e-mails par espace de travail",
        "excerpt": "Donnez à chaque espace de travail son nom d’expéditeur, son adresse d’envoi et son adresse postale, et choisissez au nom de qui un modèle est envoyé."
      },
      "workspaceFiles": {
        "title": "Fichiers d’espace de travail",
        "excerpt": "Enregistrez toutes les bases de données d’un espace de travail dans un seul fichier, installez-le sur un autre serveur et terminez une installation interrompue."
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "Ces paramètres s’appliquent uniquement à l’application Adminium sur cet ordinateur. Ils sont enregistrés sur cette machine, pas dans les paramètres du serveur.",
      "title": "Paramètres du bureau"
    },
    "security": {
      "heading": "Connexion"
    },
    "requireLogin": {
      "label": "Exiger une connexion sur cet appareil",
      "description": "Adminium vous connecte normalement de façon automatique sur cet ordinateur. Activez cette option pour demander votre mot de passe à chaque démarrage — utile si d’autres personnes peuvent utiliser cette machine. La modification prend effet au prochain démarrage d’Adminium.",
      "savedOn": "Connexion requise au prochain démarrage",
      "savedOff": "Adminium ignorera la connexion sur cet ordinateur",
      "saveFailed": "Impossible d’enregistrer ce paramètre. Réessayez."
    },
    "chip": {
      "local": "Local",
      "lanShare": "Local · Partagé sur le réseau",
      "remoteDb": "Local + base distante",
      "remoteDbOffline": "Base distante hors ligne",
      "remoteDbOfflineDetail": "Impossible de joindre {names}. Les pages de ces connexions affichent un état de reconnexion."
    },
    "lan": {
      "heading": "Partager sur le réseau local",
      "label": "Autoriser les autres appareils de ce réseau à utiliser Adminium",
      "description": "Les autres ordinateurs, tablettes et téléphones du même réseau peuvent ouvrir Adminium dans un navigateur et se connecter avec leur propre compte. Adminium doit rester ouvert sur cet ordinateur pour qu'ils puissent y accéder.",
      "savedOn": "Partagé sur votre réseau local",
      "savedOff": "Partage arrêté — Adminium est de nouveau limité à cet ordinateur",
      "saveFailed": "Impossible de modifier le partage réseau",
      "noUsers": "Vous êtes la seule personne à avoir un compte, donc personne d'autre ne peut encore se connecter. Le partage fonctionne quand même — il vous suffira d'inviter des personnes avant qu'elles puissent l'utiliser.",
      "usersUnknown": "Adminium n'a pas pu vérifier qui d'autre possède un compte sur cet ordinateur. Le partage fonctionne toujours et toute personne disposant d'un compte peut se connecter — seule cette vérification a échoué.",
      "acknowledge": "J'ai compris — j'inviterai des personnes ensuite",
      "port": "Port",
      "portHelper": "Par défaut {port}",
      "portInvalid": "Utilisez un nombre entre 1024 et 65535.",
      "applyPort": "Changer de port",
      "portInUse": "Le port {port} est déjà utilisé par un autre programme.",
      "portInUseHint": "Rien n'a été modifié — le partage est toujours désactivé.",
      "portInUseNoSuggestion": "Rien n'a été modifié. Essayez un autre port.",
      "tryPort": "Essayer {port}",
      "urlsHeading": "Ouvrir ceci sur un autre appareil",
      "noUrls": "Cet ordinateur n'est connecté à aucun réseau pour le moment, il n'y a donc aucune adresse à partager. Connectez-vous au Wi-Fi ou branchez un câble et cette liste se remplira.",
      "copyUrl": "Copier",
      "sessions": "{count, plural, =0 {Aucun appareil connecté depuis ce réseau} one {# appareil connecté depuis ce réseau} other {# appareils connectés depuis ce réseau}}",
      "sessionsUnknown": "Vérification des appareils connectés…",
      "pending": "Démarrage du partage…",
      "mismatch": "Adminium reste accessible sur ce réseau",
      "mismatchBody": "Le partage est désactivé, mais le serveur n'a pas encore libéré le réseau. Redémarrez Adminium pour le fermer.",
      "transportTitle": "Le trafic sur votre réseau local n'est pas chiffré.",
      "transportBody": "Ne partagez que sur des réseaux de confiance. Pour un accès à distance, utilisez Adminium self-host derrière HTTPS.",
      "firewall": "La première fois que vous partagez, votre système d'exploitation vous demandera d'autoriser les connexions entrantes — choisissez Autoriser, sinon les autres appareils ne pourront pas accéder à Adminium.",
      "manageTeam": "Gérer les utilisateurs et les rôles"
    },
    "stop": {
      "turn": "Le Designer est au milieu d’un tour.",
      "start": "Une application est en cours d’ajout à ce projet.",
      "save": "Vos modifications sont en cours d’enregistrement.",
      "restore": "Une version antérieure est en cours de restauration.",
      "style": "Le style est en cours de modification.",
      "other": "Ce projet est en cours de modification.",
      "quitDetail": "Si vous quittez maintenant, il est arrêté là où il en est. Ce qui a déjà été écrit reste.",
      "closeDetail": "Si vous fermez le projet maintenant, il est arrêté là où il en est. Ce qui a déjà été écrit reste.",
      "quitAnyway": "Quitter quand même",
      "closeAnyway": "Fermer quand même",
      "keepWorking": "Continuer à travailler",
      "shareDetail": "Si vous partagez maintenant, il est arrêté là où il en est. Ce qui a déjà été écrit reste.",
      "shareAnyway": "Arrêter et partager"
    },
    "shared": {
      "banner": "Ce projet est partagé sur votre réseau. Le Designer est désactivé pendant ce temps.",
      "details": "Détails du partage"
    }
  },
  "capabilities": {
    "heading": "Autorisations des applications",
    "description": "Les applications que vous installez peuvent demander à utiliser le matériel de cet ordinateur. Vous approuvez chacune d’elles et pouvez révoquer l’accès à tout moment.",
    "grantedTo": "Autorisé pour {app}",
    "status": {
      "available": "Disponible",
      "stub": "Pas encore disponible",
      "unavailable": "Indisponible"
    },
    "allow": {
      "action": "Autoriser…"
    },
    "revoke": {
      "action": "Révoquer",
      "saved": "Accès révoqué",
      "failed": "Impossible de révoquer l’accès. Réessayez."
    },
    "grant": {
      "saved": "Accès autorisé",
      "failed": "Impossible d’autoriser l’accès. Réessayez."
    },
    "catalog": {
      "printerEscpos": {
        "name": "Imprimante de reçus (ESC/POS)",
        "scope": "Imprimer sur des imprimantes de reçus et ouvrir un tiroir-caisse connecté"
      }
    },
    "consent": {
      "title": "Autoriser {app} ?",
      "subtitle": "{app} demande à utiliser le matériel de cet ordinateur.",
      "willAllow": "Cela permettra à {app} de :",
      "revokeNote": "Vous pouvez révoquer ceci à tout moment dans Paramètres → Bureau. N’autorisez que les applications de confiance.",
      "deny": "Pas maintenant",
      "approve": "Autoriser"
    }
  },
  "board": {
    "addCard": "Ajouter une carte",
    "compose": {
      "placeholder": "Titre de la carte…",
      "add": "Ajouter",
      "cancel": "Annuler"
    },
    "empty": {
      "title": "Aucune colonne de tableau",
      "body": "Ajoutez un champ de statut pour regrouper les cartes en colonnes.",
      "noRowsTitle": "Aucune carte pour l’instant",
      "noRowsBody": "Les cartes apparaissent ici dès que la table contient des lignes."
    }
  },
  "calendar": {
    "dateRange": "Plage de dates",
    "compose": {
      "placeholder": "Titre de l’événement…",
      "add": "Ajouter",
      "cancel": "Annuler",
      "open": "Ajouter un événement",
      "choose": "Objet de cet événement",
      "choosePlaceholder": "Choisir…"
    },
    "agenda": {
      "empty": "Rien de prévu"
    }
  },
  "scheduler": {
    "prevWeek": "Semaine précédente",
    "nextWeek": "Semaine suivante",
    "week": "Semaine",
    "month": "Mois",
    "resource": "Ressource",
    "coverage": "Couverture",
    "addShift": "Ajouter un créneau",
    "shiftCount": "{n} créneaux"
  },
  "planning": {
    "drawer": {
      "close": "Fermer",
      "loading": "Chargement de l’enregistrement",
      "error": "Impossible de charger cet enregistrement."
    }
  },
  "chat": {
    "messageSent": "Message envoyé",
    "sendFailed": "Le message n’a pas pu être envoyé."
  },
  "templates": {
    "crud": {
      "title": "Enregistrements",
      "description": "Un tableau de lignes consultable, avec ajout, édition et suppression."
    },
    "dashboard": {
      "title": "Tableau de bord",
      "description": "Une grille de graphiques et de chiffres que vous disposez vous-même."
    },
    "board": {
      "title": "Tableau",
      "description": "Des cartes en colonnes par statut, déplaçables entre elles."
    },
    "calendar": {
      "title": "Calendrier",
      "description": "Des enregistrements placés par date sur une grille mensuelle ou hebdomadaire."
    },
    "scheduler": {
      "title": "Planning",
      "description": "Qui fait quoi, sous forme de planning par personne."
    },
    "logViewer": {
      "title": "Journaux",
      "description": "Des lignes d’événements denses et filtrables, avec une trace détaillée."
    },
    "files": {
      "title": "Fichiers",
      "description": "Fichiers et dossiers sous forme de bibliothèque navigable."
    },
    "chat": {
      "title": "Discussion",
      "description": "Des conversations en fils avec l’historique des messages."
    },
    "builder": {
      "title": "Éditeur",
      "description": "Un canevas glisser-déposer pour documents et modèles."
    },
    "wizard": {
      "title": "Assistant",
      "description": "Une séquence d’étapes guidée pour accomplir une tâche."
    },
    "settings": {
      "title": "Paramètres",
      "description": "Les paramètres d’un enregistrement, sous forme de formulaire."
    },
    "directory": {
      "title": "Annuaire",
      "searchPlaceholder": "Rechercher des personnes…",
      "allFilter": "Tous",
      "clearFilters": "Effacer les filtres",
      "detailTitle": "Personne",
      "emptyTitle": "Aucune personne pour l’instant",
      "emptyBody": "Les personnes apparaissent ici à mesure que des lignes arrivent dans la table.",
      "noMatchesTitle": "Aucune personne correspondante",
      "noMatchesBody": "Essayez une autre recherche ou retirez un filtre.",
      "errorTitle": "Cet annuaire n’a pas pu être chargé",
      "loading": "Chargement des personnes",
      "memberCount": "{count} personnes",
      "description": "Les personnes en cartes, avec un organigramme des rattachements."
    },
    "masterDetail": {
      "title": "Liste et détail",
      "allFilter": "Tous",
      "clearFilters": "Effacer les filtres",
      "emptyTitle": "Rien ici pour l’instant",
      "emptyBody": "Les enregistrements apparaissent ici à mesure que des lignes arrivent dans la table.",
      "noMatchesTitle": "Aucun enregistrement correspondant",
      "noMatchesBody": "Essayez de retirer un filtre.",
      "errorTitle": "Cette liste n’a pas pu être chargée",
      "loading": "Chargement des enregistrements",
      "selectPrompt": "Sélectionnez un enregistrement",
      "description": "Une liste à gauche, l’enregistrement sélectionné à côté."
    },
    "queueInbox": {
      "title": "File d’attente",
      "approve": "Approuver",
      "reject": "Rejeter",
      "allSegment": "Tous",
      "approvedToast": "{count} approuvés.",
      "rejectedToast": "{count} rejetés.",
      "undoneToast": "Décision annulée.",
      "failedToast": "Échec de la décision.",
      "bulkFailed": "{failed} des {total} lignes sélectionnées n’ont pas pu être mises à jour.",
      "undoFailedToast": "Impossible d’annuler cette décision.",
      "rejectTitle": "Rejeter les demandes",
      "rejectCount": "Sélection · {count}",
      "rejectNote": "Le demandeur sera notifié avec votre note.",
      "rejectPlaceholder": "Ajoutez une note pour le demandeur…",
      "rejectConfirm": "Rejeter",
      "emptyTitle": "Rien dans la file d’attente",
      "emptyBody": "Les nouvelles demandes apparaissent ici dès leur arrivée.",
      "caughtUpTitle": "Vous êtes à jour",
      "caughtUpBody": "Aucune demande dans cet onglet pour le moment.",
      "errorTitle": "Cette file d’attente n’a pas pu être chargée",
      "loading": "Chargement de la file d’attente",
      "selectPrompt": "Sélectionnez une demande",
      "daysUnit": "{count} jours",
      "description": "Une file de travail avec approuver et rejeter sur chaque élément."
    }
  },
  "reports": {
    "title": "Rapports planifiés",
    "subtitle": "Instantanés de données récurrents d’une page, livrés sous forme de notifications dans l’application.",
    "new": "Nouveau rapport",
    "loadFailed": "Impossible de charger les rapports planifiés.",
    "saveFailed": "Impossible d’enregistrer ce rapport.",
    "nextRun": "Prochaine exécution",
    "emptyTitle": "Aucun rapport planifié pour l’instant",
    "emptyBody": "Créez-en un pour obtenir un instantané de données récurrent de n’importe quelle page de table.",
    "createTitle": "Nouveau rapport planifié",
    "editTitle": "Modifier le rapport planifié",
    "nameLabel": "Nom",
    "namePlaceholder": "p. ex. Chiffre d’affaires hebdomadaire",
    "pageLabel": "Page",
    "pagePlaceholder": "Choisissez une page…",
    "frequencyLabel": "Fréquence",
    "frequency": {
      "daily": "Quotidien",
      "weekly": "Hebdomadaire",
      "monthly": "Mensuel"
    },
    "dayOfWeekLabel": "Jour",
    "dayOfMonthLabel": "Jour du mois",
    "timeLabel": "Heure",
    "timezoneLabel": "Fuseau horaire",
    "formatLabel": "Livraison",
    "formatHint": "Instantané de données (le rendu PDF/PNG arrivera dans une version ultérieure) — chaque exécution produit un instantané CSV et une notification dans l’application.",
    "recipientsLabel": "Destinataires",
    "recipientsHint": "Enregistrés avec le rapport. La livraison par e-mail arrivera dans une version ultérieure — pour l’instant, les exécutions vous notifient dans l’application.",
    "deliveryBadge": "Instantané CSV",
    "delete": "Supprimer",
    "create": "Créer",
    "cadence": {
      "daily": "Quotidien à {time} ({zone})",
      "weekly": "Hebdomadaire · {day} à {time} ({zone})",
      "monthly": "Mensuel · le {day} à {time} ({zone})"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "Dans l’application",
      "email": "E-mail",
      "push": "Push"
    },
    "event": {
      "reportReady": "Rapport planifié prêt",
      "reportFailed": "Échec du rapport planifié",
      "backupCompleted": "Sauvegarde terminée",
      "ruleNotice": "Une notification d’une règle",
      "mention": "Quelqu’un m’a mentionné",
      "formsAnswer": "Un formulaire a une nouvelle réponse",
      "formsLimit": "Un formulaire a atteint sa limite",
      "chatBudget": "Les réponses automatiques d’un chat sont arrêtées pour la journée",
      "chatWaiting": "Un chat du site attend une personne",
      "chatPaused": "Les nouveaux chats du site ont été mis en pause",
      "translationsFilled": "Un remplissage avec l’IA est terminé",
      "mailMailbox": "Une boîte aux lettres ne reçoit plus de courrier",
      "mailSending": "Les e-mails ne partent plus par une connexion",
      "deskReplyUndelivered": "Une réponse n’a pas atteint le client",
      "deskMailHeld": "Un e-mail est retenu au service d’assistance",
      "deskAssigned": "Un ticket vous est attribué",
      "deskAtRisk": "L’objectif d’un ticket est en danger",
      "deskWeek": "La semaine de votre équipe au support",
      "pinTablet": "Beaucoup de codes PIN erronés ont été tapés sur une tablette partagée",
      "pinNewCode": "Quelqu’un vous a créé un nouveau code de départ pour une tablette partagée"
    }
  },
  "theme": {
    "toLight": "Mode clair",
    "toDark": "Mode sombre"
  },
  "audit": {
    "action": {
      "view": "Voir"
    },
    "actor": {
      "apiKey": "Clé d’API",
      "automation": "Automatisation",
      "system": "Système",
      "user": "Utilisateur"
    },
    "category": {
      "auth": "Authentification et comptes",
      "automation": "Automatisations",
      "connection": "Connexions de données",
      "data": "Enregistrements",
      "export": "Imports et exports",
      "llm": "Assistance IA",
      "rbac": "Rôles et permissions",
      "schema": "Schéma",
      "settings": "Paramètres",
      "system": "Système",
      "addOn": "Modules",
      "app": "Applications",
      "payments": "Paiements",
      "leads": "Recherche d'entreprises"
    },
    "column": {
      "action": "Action",
      "actor": "Auteur",
      "category": "Catégorie",
      "details": "Détails",
      "when": "Quand"
    },
    "drawer": {
      "actorId": "Identifiant de l’auteur",
      "actorKind": "Type d’auteur",
      "after": "Après",
      "before": "Avant",
      "category": "Catégorie",
      "changes": "Modifications",
      "connection": "Connexion",
      "field": "Champ",
      "ip": "Adresse IP",
      "noChanges": "Cette action n’a enregistré aucun instantané avant/après.",
      "none": "Aucun",
      "requestId": "Identifiant de requête",
      "resource": "Ressource",
      "subtitle": "{actor} · {when}",
      "truncated": "Tronqué à 16 Ko",
      "userAgent": "Agent utilisateur",
      "subtitleVia": "{actor}, via {name} · {when}"
    },
    "empty": {
      "body": "Les modifications apportées aux données, au schéma, aux paramètres et aux permissions apparaissent ici au fil de l’eau.",
      "filtered": {
        "body": "Élargissez la plage de dates ou effacez le filtre de catégorie.",
        "title": "Aucun résultat pour ces filtres"
      },
      "title": "Rien n’a encore été enregistré"
    },
    "filterActor": "Identifiant de l’auteur",
    "filterCategoryAny": "Toutes les catégories",
    "filterCategory": "Filtrer par catégorie",
    "filterFrom": "Du",
    "filterTo": "Au",
    "listFailed": {
      "title": "Impossible de charger le journal d’audit"
    },
    "loadMore": "Charger les entrées plus anciennes",
    "subtitle": "Chaque modification effectuée sur ce serveur, son auteur, et ce qu’elle a changé.",
    "title": "Journal d’audit",
    "via": "via {name}"
  },
  "security": {
    "password": {
      "changedBody": "Utilisez le nouveau mot de passe à votre prochaine connexion. Vos autres appareils restent connectés — mettez fin à ces sessions si vous souhaitez les déconnecter.",
      "changed": "Mot de passe modifié",
      "confirm": "Confirmer le nouveau mot de passe",
      "current": "Mot de passe actuel",
      "failed": "Impossible de modifier votre mot de passe",
      "helper": "Au moins {min} caractères.",
      "mismatch": "Les deux mots de passe ne correspondent pas.",
      "new": "Nouveau mot de passe",
      "submit": "Modifier le mot de passe",
      "title": "Mot de passe"
    },
    "sessions": {
      "expires": "Expire {at}",
      "failedBody": "Cette liste est le seul endroit qui indique où votre compte est connecté : si elle est vide, considérez que l’information est inconnue, et non qu’il n’y a aucune session.",
      "failed": "Impossible de lire vos sessions",
      "ip": "IP {ip}",
      "loading": "Recherche des autres appareils connectés…",
      "noIp": "Aucune IP enregistrée",
      "revokeBody": "La session prend fin immédiatement et la personne qui l’utilise devra se reconnecter.",
      "revokeFailed": "Impossible de déconnecter cet appareil",
      "revokeTitle": "Déconnecter cet appareil",
      "revoke": "Déconnecter",
      "seenUnknown": "Dernière activité : inconnue",
      "seen": "Dernière activité {since}",
      "thisDevice": "Cet appareil",
      "title": "Sessions actives",
      "unknownDevice": "Appareil non reconnu"
    },
    "subtitle": "Votre mot de passe, votre second facteur, et tous les endroits où vous êtes connecté.",
    "title": "Sécurité",
    "twoFactor": {
      "activateFailed": "Ce code n’a pas été accepté",
      "activate": "Activer la double authentification",
      "body": "Une application d’authentification génère un code à 6 chiffres qu’Adminium demande après votre mot de passe.",
      "code": "Code de votre application",
      "copyKey": "Copier la clé de configuration",
      "copyLink": "Copier le lien de configuration",
      "disableBody": "Votre compte revient au mot de passe seul, et vos codes de récupération cessent de fonctionner.",
      "disableConfirm": "Désactiver",
      "disableFailed": "Impossible de désactiver la double authentification",
      "disablePassword": "Votre mot de passe",
      "disableTitle": "Désactiver l’authentification à deux facteurs",
      "disable": "Désactiver la double authentification",
      "enrollFailed": "Impossible de démarrer la configuration",
      "enroll": "Configurer la double authentification",
      "hide": "Masquer la clé de configuration",
      "off": "Désactivée",
      "on": "Activée",
      "recovery": {
        "body": "Chaque code vous connecte une seule fois si vous perdez votre application d’authentification. Ils ne sont affichés que maintenant.",
        "copy": "Copier les codes",
        "title": "Enregistrez vos codes de récupération"
      },
      "reveal": "Afficher la clé de configuration",
      "secretHelper": "Impossible de scanner ? Collez le lien de configuration dans votre application d’authentification, ou saisissez la clé à la main.",
      "qr": "Code QR à scanner avec votre application d’authentification",
      "scan": "Scannez ce code avec une application d’authentification sur votre téléphone, puis saisissez le code qu’elle affiche. Il n’est montré que maintenant.",
      "secret": "Clé de configuration",
      "title": "Authentification à deux facteurs"
    },
    "figma": {
      "title": "Figma",
      "none": "Non connecté. Connectez Figma depuis le menu Joindre du Designer, Depuis Figma…",
      "connectedAs": "Connecté à Figma en tant que {handle}",
      "kept": "Conservé chiffré sur ce serveur, pour vous seul. Seuls vos propres imports l’utilisent.",
      "environment": "Le jeton Figma défini dans l'environnement de ce projet est utilisé.",
      "changeToken": "Changer de jeton",
      "disconnect": "Déconnecter",
      "newToken": "Nouveau jeton",
      "saveToken": "Enregistrer le jeton",
      "cancel": "Annuler",
      "close": "Fermer",
      "refused": "Figma n’a pas accepté ce jeton. Vérifiez-le et collez-le à nouveau.",
      "off": "Figma est désactivé sur ce serveur : les fonctions réseau sont coupées.",
      "unreachable": "Figma n’a pas répondu. Réessayez dans un instant.",
      "disconnectTitle": "Déconnecter Figma ?",
      "disconnectBody": "Vos imports déjà dans le Designer restent."
    }
  },
  "team": {
    "action": {
      "reactivate": "Réactiver",
      "remove": "Supprimer",
      "resend": "Nouveau lien",
      "roles": "Rôles",
      "suspend": "Suspendre",
      "handOn": "Confier ses lignes"
    },
    "column": {
      "actions": "Actions",
      "lastSeen": "Dernière activité",
      "person": "Personne",
      "roles": "Rôles",
      "status": "Statut",
      "teams": "Équipes"
    },
    "counts": "{active} actifs · {invited} invités · {suspended} suspendus",
    "empty": {
      "body": "Invitez un coéquipier pour lui donner son propre accès et son propre rôle.",
      "filtered": {
        "body": "Effacez les filtres pour voir tout l’annuaire.",
        "title": "Personne ne correspond à ces filtres"
      },
      "title": "Vous êtes la seule personne à avoir un compte"
    },
    "filterRoleAny": "Tous les rôles",
    "filterRole": "Filtrer par rôle",
    "filterStatusAny": "Tous les statuts",
    "filterStatus": "Filtrer par statut",
    "invite": {
      "copied": "Copié",
      "copyLink": "Copier le lien",
      "created": {
        "body": "Envoyez vous-même ce lien à {email}. Il n’est affiché qu’une seule fois — Adminium n’en stocke qu’une empreinte, donc si vous le perdez, vous devrez supprimer l’invitation et en créer une nouvelle.",
        "title": "Invitation créée",
        "bodyEmailed": "Adminium a envoyé ce lien à {email} par e-mail. Il figure aussi ici au cas où l’e-mail n’arriverait pas, et il n’est affiché qu’une fois — Adminium n’en conserve qu’une empreinte."
      },
      "emailIt": "Envoyer l’invitation par e-mail",
      "expiresRelative": "Le lien expire {at} ({relative}).",
      "expires": "Le lien expire {at}.",
      "noEmail": {
        "smtp": "Aucun serveur SMTP n’est configuré sur cette instance : il n’y a donc rien pour envoyer le courrier. Partagez le lien par un canal auquel vous faites déjà confiance.",
        "title": "Adminium n’a pas envoyé ce lien par e-mail",
        "unknown": "Adminium n’a pas pu vérifier si cette instance est capable d’envoyer des e-mails. Partagez le lien par un canal auquel vous faites déjà confiance."
      },
      "emailed": {
        "title": "Adminium a envoyé ce lien par e-mail",
        "body": "L’invitation est en route vers {email}. Si elle n’est pas arrivée d’ici quelques minutes, partagez le lien ci-dessus par un canal de confiance."
      }
    },
    "inviteButton": "Inviter un coéquipier",
    "inviteDialog": {
      "description": "Adminium crée le compte et vous fournit un lien d’activation à usage unique à transmettre.",
      "emailPlaceholder": "nom@exemple.com",
      "email": "E-mail",
      "failed": "Impossible de créer l’invitation",
      "namePlaceholder": "ex. Dana Osei",
      "name": "Nom",
      "rolesHelper": "Choisissez le rôle le moins privilégié qui lui permette de faire son travail. Vous pourrez le modifier plus tard.",
      "roles": "Rôles",
      "submit": "Créer l’invitation",
      "title": "Inviter un coéquipier"
    },
    "listFailed": {
      "title": "Impossible de charger l’annuaire"
    },
    "loadMore": "Charger plus",
    "neverSignedIn": "Jamais connecté",
    "noRoles": "Aucun rôle",
    "remove": {
      "body": "Cette action efface le compte de {name}, ses préférences et ses sessions de connexion, et retire son nom de l’historique des paramètres qu’il a modifiés. Suspendre le compte conserve tout cela et l’empêche seulement de se connecter. Cette action est irréversible.",
      "confirm": "Supprimer définitivement",
      "prompt": "Saisissez « {email} » pour confirmer",
      "title": "Supprimer définitivement le compte",
      "failed": "Le compte n’a pas été supprimé",
      "rows": {
        "needed": "Choisissez d’abord qui reprend les lignes.",
        "line": "{table} : {count}",
        "to": "Les confier à",
        "choose": "Choisir une personne…",
        "kept": "Les lignes des tables privées restent telles quelles : personne d’autre ne peut les lire.",
        "unreadable": "Impossible de vérifier {names}. Des lignes peuvent encore y mentionner cette personne."
      }
    },
    "roles": {
      "unavailable": "Les rôles ne sont pas visibles pour votre compte : aucun ne peut donc être attribué ici.",
      "above": "Les rôles détenant des autorisations que vous n’avez pas ne peuvent être ni attribués ni retirés ici.",
      "refused": "Vous ne pouvez attribuer que des rôles dont vous détenez les autorisations, et vous ne pouvez pas retirer un rôle qui en détient plus que vous.",
      "accountRefused": "Cette personne détient des autorisations ou des lignes auxquelles vous n’avez pas accès : vous ne pouvez ni modifier son e-mail ni lui envoyer un nouveau lien de connexion.",
      "reachRefused": "Cela mettrait à votre portée des lignes que votre rôle ne vous donne pas.",
      "signInLocked": "Cette personne détient des autorisations ou des lignes auxquelles vous n’avez pas accès : seule une personne qui y a accès peut envoyer un nouveau lien."
    },
    "rolesDialog": {
      "description": "Un utilisateur cumule les permissions de tous les rôles qu’il détient.",
      "failed": "Impossible de modifier les rôles",
      "title": "Rôles de {name}",
      "invitedNote": "Attribuer un autre rôle à cette personne met fin à son invitation actuelle : envoyez-lui ensuite un nouveau lien."
    },
    "rolesLocked": "Modifier les rôles requiert la permission « Gérer les rôles ».",
    "search": "Rechercher un nom ou un e-mail",
    "sampleNote": "{count} personnes d’exemple proviennent des données d’exemple d’une application. Elles ne peuvent pas se connecter et disparaissent avec les données d’exemple.",
    "status": {
      "active": "Actif",
      "invited": "Invité",
      "sample": "Personne d’exemple",
      "suspended": "Suspendu"
    },
    "subtitle": "Toutes les personnes qui peuvent se connecter, avec leurs rôles et leurs équipes.",
    "title": "Personnes",
    "twoFactorOn": "L’authentification à deux facteurs est activée",
    "twoFactorShort": "2FA",
    "actionFailed": "Cette modification n’a pas été effectuée",
    "teams": {
      "title": "Équipes",
      "failed": "L’équipe n’a pas été modifiée",
      "over": "{name} dirige plus de {max} personnes. Seules les {max} premières sont atteintes.",
      "empty": "Aucune équipe pour l’instant",
      "deleteTitle": "Supprimer « {name} » ?",
      "deleteBody": "Son responsable n’atteint plus les lignes des membres. Aucun compte ni aucune ligne n’est touché.",
      "delete": "Supprimer l’équipe",
      "memberCount": "{count, plural, one {# personne} other {# personnes}}",
      "noMembers": "Personne n’est encore dans cette équipe.",
      "leads": "Dirige",
      "removeLabel": "Retirer {name} de {team}",
      "addMember": "Choisir quelqu’un…",
      "sample": "{name} (exemple)",
      "add": "Ajouter",
      "pageSubtitle": "Des groupes de personnes, chacun avec quelqu’un qui le dirige.",
      "notice": "Une équipe décide des fiches qu’une personne peut ouvrir quand son rôle dit « celles de son équipe ».",
      "rolesLink": "Rôles et accès",
      "newTeam": "Nouvelle équipe",
      "summary": "{teams, plural, one {# équipe} other {# équipes}} · {people, plural, one {# personne} other {# personnes}} dans au moins une",
      "loadFailed": "Impossible de lire les équipes.",
      "caption": "Les équipes, qui dirige chacune et qui en fait partie",
      "colTeam": "Équipe",
      "colLead": "Responsable",
      "colMembers": "Membres",
      "noLead": "Personne ne la dirige",
      "onlyLead": "Seulement le responsable",
      "inAll": "{names} · {count, plural, one {# personne} other {# personnes}} en tout",
      "emptyBody": "Tant qu’il n’y en a pas, un rôle réglé sur « celles de son équipe » ouvre les mêmes lignes que « les siennes ».",
      "untitled": "Équipe sans nom",
      "sheetEyebrow": "Équipe",
      "nameLabel": "Nom",
      "namePlaceholder": "p. ex. Nord",
      "people": "Personnes",
      "peopleHint": "Cochez qui dirige. Pour un responsable, « celles de son équipe » couvre tout le monde ici.",
      "addLabel": "Ajouter une personne",
      "save": "Enregistrer l’équipe",
      "needName": "Donnez d’abord un nom à l’équipe."
    },
    "teamLeads": "{team} (dirige)",
    "handOver": {
      "title": "Confier {count, plural, one {sa # ligne} other {ses # lignes}} à…",
      "remove": "Elles appartiennent à {name}. Une fois cette personne supprimée, elles ne seraient à personne : choisissez qui les reprend.",
      "suspend": "Elles appartiennent à {name}. Suspendue, cette personne les garde jusqu’à ce que quelqu’un les reprenne.",
      "later": "{name} est suspendu·e et elles lui appartiennent encore. Choisissez qui les reprend.",
      "keep": "Personne pour l’instant",
      "laterTitle": "Confier les lignes de {name}",
      "unknown": "Impossible de lire quelles lignes désignent {name}.",
      "none": "Aucune ligne ne désigne {name}.",
      "failed": "Les lignes n’ont pas été confiées",
      "confirm": "Les confier"
    },
    "suspend": {
      "title": "Suspendre {name} ?",
      "body": "{name} ne peut plus se connecter et est déconnecté·e partout. Son compte, ses rôles et son historique restent, et vous pourrez le réactiver.",
      "failed": "Le compte n’a pas été suspendu",
      "confirmHand": "Confier et suspendre"
    },
    "apiKeys": {
      "revokedOnSuspend": "Toutes les clés API créées par {name} sont révoquées maintenant. Réactiver {name} ne les rétablit pas.",
      "revokedOnRemove": "Toutes les clés API créées par {name} sont révoquées."
    },
    "statusLinks": {
      "end": "Mettre fin {count, plural, one {au # lien de page de suivi copié} other {aux # liens de page de suivi copiés}} par {name}",
      "why": "{name} pourrait encore les ouvrir. Ils cessent aussi de fonctionner dans les messages déjà envoyés ; le prochain message crée un nouveau lien.",
      "confirm": "Mettre fin aux liens",
      "endAny": "Mettre fin aux liens de page de suivi copiés par {name}"
    }
  },
  "invoices": {
    "copySuffix": "{name} (copie)",
    "untitled": {
      "invoice": "Facture sans titre",
      "template": "Modèle sans titre"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name} (copie)",
    "untitled": {
      "report": "Rapport sans titre",
      "template": "Modèle sans titre"
    }
  },
  "shell": {
    "assistant": {
      "open": "Demander à {name}",
      "working": "{name} travaille",
      "unread": "1 réponse non lue",
      "proposal": "Une modification vous attend"
    }
  },
  "quietHours": {
    "title": "Heures calmes",
    "leadOn": "Pendant ces heures, une notification apparaît toujours dans la cloche, sans son. Seul son e-mail attend, et part à leur fin. Ce qu’une règle marque comme urgent est envoyé aussitôt.",
    "leadOff": "Désactivé. Les notifications et leurs e-mails arrivent dès qu’ils se produisent.",
    "on": "Activé",
    "off": "Désactivé",
    "zone": "Votre fuseau horaire",
    "zoneDefault": "Celui de l’entreprise ({zone})",
    "days": "Jours et heures",
    "fromShort": "De",
    "toShort": "à",
    "from": "Calme à partir de, {day}",
    "to": "Calme jusqu’à, {day}",
    "endsOn": "finit {day}",
    "copy": "Utiliser les heures du {day} tous les jours",
    "example": "Un e-mail qui arrive le {day} à {from} part le {endDay} à {to}, sauf si son type est coché ci-dessous.",
    "always": "Me prévenir quand même aussitôt pour…",
    "alwaysNote": "Les récapitulatifs gardent leur propre jour et leur propre heure, ci-dessous.",
    "summariesTitle": "Récapitulatifs",
    "summariesLead": "Les e-mails qu’une règle vous envoie avec vos propres lignes, comme un récapitulatif hebdomadaire. Chacun est un e-mail : pendant vos heures calmes, il attend comme les autres.",
    "summariesOff": "Désactivé. Aucune règle ne vous envoie de récapitulatif. Votre jour et votre heure sont gardés pour quand vous les réactiverez.",
    "digestDay": "Jour",
    "digestWhenRun": "Le jour où chacun est préparé",
    "digestTime": "Heure"
  },
  "consent": {
    "panel": {
      "title": "Consentement aux e-mails",
      "replied": "A répondu",
      "repliedHint": "Cette personne a répondu à un e-mail marketing. Cela arrête ses séquences d’e-mails.",
      "record": "Enregistrer un consentement…",
      "saidNo": "A refusé",
      "loadFailed": "Le consentement aux e-mails n’a pas pu être chargé.",
      "retry": "Réessayer",
      "loading": "Chargement du consentement aux e-mails…",
      "banner": "Sur la liste « Pas d’e-mail » depuis le {date} ({why}). Les e-mails marketing l’ignorent ; les e-mails de service comme les devis et les reçus lui parviennent toujours.",
      "erased": "Cette personne a été effacée. Son adresse reste sur la liste « Pas d’e-mail », pour qu’elle ne reçoive plus jamais d’e-mail. Rien d’autre n’est conservé à son sujet.",
      "noAddress": "Cette fiche n’a pas encore d’adresse e-mail.",
      "history": "Historique du consentement",
      "historyNote": "Du plus récent au plus ancien. Conservé tel quel ; les entrées ne peuvent pas être modifiées.",
      "historyEmpty": "Rien d’enregistré pour l’instant."
    },
    "purpose": {
      "newsletter": "Newsletter",
      "surveys": "Enquêtes"
    },
    "state": {
      "yes": "Peut recevoir des e-mails",
      "notAsked": "Pas demandé",
      "unsubscribed": "Désabonné",
      "no": "A refusé"
    },
    "why": {
      "link": "désabonnement",
      "spam": "signalé comme spam",
      "bounce": "e-mail rejeté",
      "hand": "ajouté à la main",
      "relayUnsubscribe": "désabonnement via le service d’e-mail",
      "oldMark": "désabonnement avant la tenue des registres",
      "leadFinder": "opposition via Lead finder",
      "erased": "effacé sur demande"
    },
    "how": {
      "inPerson": "En personne",
      "phone": "Par téléphone",
      "email": "Par e-mail",
      "paper": "Sur papier"
    },
    "line": {
      "form": "Accord donné via le formulaire « {form} »",
      "formVersion": "Accord donné via le formulaire « {form} » (texte {version})",
      "confirmed": "Confirmé par e-mail",
      "confirmedOn": "confirmé par e-mail le {date}",
      "recorded": {
        "inPerson": "Accord donné en personne, enregistré par {name}",
        "phone": "Accord donné par téléphone, enregistré par {name}",
        "email": "Accord donné par e-mail, enregistré par {name}",
        "paper": "Accord donné sur papier, enregistré par {name}"
      },
      "ticked": "Coché par {name}",
      "unticked": "Décoché par {name}",
      "reviewYes": "Confirmé par {name}",
      "reviewYesExtra": "(coché avant la tenue des registres)",
      "reviewNo": "Écarté par {name} lors de la revue d’envoi",
      "import": "Importé depuis un fichier",
      "importNo": "Importé depuis un fichier comme un refus",
      "ownPageYes": "A accepté sur sa propre page",
      "ownPageNo": "A refusé sur sa propre page",
      "forget": "A demandé l’oubli de ses données",
      "ruleYes": "Mis à oui par une automatisation",
      "ruleNo": "Mis à non par une automatisation",
      "apiYes": "Mis à oui via l’API",
      "apiNo": "Mis à non via l’API",
      "systemYes": "Mis à oui",
      "systemNo": "Mis à non",
      "unsubscribed": {
        "newsletter": "Désabonné de la newsletter par le lien de l’e-mail",
        "surveys": "Désabonné des enquêtes par le lien de l’e-mail"
      },
      "unsubscribedAll": "Désabonné de tous les e-mails marketing par le lien de l’e-mail",
      "oneClick": "Désabonné avec le bouton de désabonnement de sa messagerie",
      "mailService": "Arrêté par le service d’e-mail",
      "replied": "A répondu — séquences d’e-mails arrêtées",
      "by": "par {name}",
      "from": "depuis {ip}",
      "note": "« {note} »"
    },
    "toast": {
      "recorded": "Consentement enregistré : {purpose}.",
      "replied": "Marqué comme ayant répondu. Ses séquences d’e-mails s’arrêtent.",
      "saidNo": "Cette personne est maintenant sur la liste « Pas d’e-mail ».",
      "already": "Cette personne était déjà sur la liste « Pas d’e-mail ».",
      "failed": "Rien n’a été enregistré. Réessayez.",
      "erased": "Cette personne a été effacée : plus rien n’est enregistré à son sujet."
    },
    "confirm": {
      "repliedTitle": "Marquer comme ayant répondu ?",
      "repliedConfirm": "Marquer comme ayant répondu",
      "saidNoTitle": "Mettre sur la liste « Pas d’e-mail » ?",
      "saidNoBody": "Les e-mails marketing l’ignorent désormais ; les e-mails de service comme les devis et les reçus lui parviennent toujours. Seul un Super Admin peut l’en retirer.",
      "saidNoConfirm": "Mettre sur la liste",
      "cancel": "Annuler"
    },
    "dialog": {
      "title": "Enregistrer un consentement",
      "purpose": "Objet",
      "how": "Comment a-t-elle donné son accord ?",
      "note": "Note",
      "stamp": "Votre nom et la date du jour sont enregistrés avec.",
      "cancel": "Annuler",
      "save": "Enregistrer le consentement",
      "close": "Fermer"
    }
  },
  "shownIn": {
    "label": "Affiché dans",
    "all": "Tous les espaces de travail",
    "chosen": "Uniquement ces espaces de travail",
    "none": "Aucun espace de travail",
    "noneHint": "Répertorié dans aucun espace de travail. Cochez-en un pour l’y répertorier. Ce qui l’utilise déjà continue de l’envoyer.",
    "unseen": "{count, plural, one {Également affiché dans # espace de travail que vous ne voyez pas.} other {Également affiché dans # espaces de travail que vous ne voyez pas.}}",
    "unseenChip": "{count, plural, one {# autre espace de travail} other {# autres espaces de travail}}",
    "filter": {
      "label": "Espace de travail",
      "other": "Autres bases de données"
    },
    "hidden": {
      "here": "Non répertorié dans {workspace}. Ce qui l’utilise continue de l’envoyer.",
      "other": "Non répertorié ici. Ce qui l’utilise continue de l’envoyer."
    },
    "kind": {
      "emailTemplate": "Modèle d’e-mail",
      "report": "Mise en page de rapport",
      "invoice": "Mise en page de facture"
    },
    "deletePlan": {
      "lead": "{count, plural, one {# élément n’est répertorié qu’ici. Après la suppression, il ne sera répertorié dans aucun espace de travail :} other {# éléments ne sont répertoriés qu’ici. Après la suppression, ils ne seront répertoriés dans aucun espace de travail :}}",
      "after": "Ils restent, et ce qui les utilise continue de les envoyer. Vous pourrez leur choisir de nouveaux espaces de travail plus tard."
    },
    "saveFailed": "Impossible de changer où il est répertorié",
    "docsLink": "Fonctionnement de « Affiché dans »"
  },
  "appCopies": {
    "retired": {
      "body": "Elle n’est plus à cette adresse. Ouvrez la copie que vous vouliez :",
      "open": "Ouvrir sur {database}",
      "title": "{app} est installée sur {databases}"
    }
  },
  "appFiles": {
    "download": {
      "action": "Télécharger",
      "again": "Télécharger à nouveau",
      "appLabel": "Télécharger {name}",
      "body": "Le fichier contient les écrans et leur code source, pour qu’un autre serveur puisse continuer à les modifier. Les réglages de build et les scripts sont laissés de côté.",
      "buildFailed": "Ses écrans n’ont pas pu être construits, elle ne peut donc pas être empaquetée. {message}",
      "cancel": "Annuler",
      "catalog": "Cette app vient du catalogue. Ses écrans ne sont jamais réempaquetés ici.",
      "checkFailed": "L’app n’a pas passé sa vérification, elle ne peut donc pas être empaquetée.",
      "close": "Terminé",
      "closeLabel": "Fermer",
      "copied": "Copié",
      "copy": "Copier",
      "downloading": "Téléchargement de {file}",
      "fingerprint": "Empreinte",
      "fingerprintHint": "La personne qui l’installe peut vérifier le fichier avec ceci.",
      "hitId": "{file}, ligne {line} : un identifiant de ce serveur",
      "hitSecret": "{file}, ligne {line} : un secret que ce serveur conserve",
      "leaks": "Le fichier contiendrait quelque chose qui doit rester sur ce serveur, il n’a donc pas été créé. Retirez-le de ces fichiers, puis téléchargez à nouveau.",
      "noVersions": "Rien n’est encore construit, il n’y a donc rien à télécharger.",
      "notInstalled": "Cette app n’est pas encore installée depuis son dossier, elle n’a donc pas de version de départ.",
      "notYet": "Créé quand vous appuyez sur Télécharger",
      "packing": "Vérification, construction et empaquetage…",
      "title": "Télécharger {app}",
      "tooLarge": "Le fichier ferait {size}, et un envoi accepte au plus 32 Mo. Les grandes images dans ses écrans ou ses lignes d’exemple en sont souvent la cause.",
      "version": "Version",
      "versionBelow": "Elle ne peut pas être inférieure à {version}, la version actuelle de l’app.",
      "versionShape": "Une version, ce sont trois nombres, comme 1.2.0."
    }
  },
  "workspaces": {
    "filter": {
      "label": "Espace de travail",
      "all": "Tous les espaces de travail"
    },
    "column": "Espaces de travail",
    "alsoIn": "aussi dans {workspace}",
    "section": {
      "addOn": "Module complémentaire"
    },
    "serverNav": "Serveur",
    "card": {
      "server": "Serveur",
      "notInOne": "Hors espace de travail",
      "workspace": "Espace de travail"
    },
    "menu": {
      "title": "Espaces de travail sur {server}",
      "manage": "Gérer les espaces de travail"
    },
    "databases": "{count, plural, one {# base de données} other {# bases de données}}",
    "view": {
      "label": "Afficher les espaces de travail",
      "one": "Un à la fois",
      "all": "Tous dans un seul menu",
      "caption": "S’applique à tout le monde sur ce serveur.",
      "docsLink": "Différences entre les deux affichages"
    },
    "switched": "Passage à {name}"
  },
  "operatorLock": {
    "chip": "Défini par l’opérateur",
    "lockedOff": "L’opérateur a désactivé ce réglage pour cette installation."
  },
  "operatorSwitches": {
    "sqlite": "Cette installation n’ouvre pas de fichiers SQLite : l’opérateur n’autorise que des serveurs de base de données.",
    "unlistedHost": "Cette installation ne se connecte qu’aux hôtes de base de données autorisés par son opérateur.",
    "otherLogin": "Sur cet hôte de base de données, seuls l’identifiant et la base que l’opérateur a donnés à cette installation fonctionnent.",
    "metaFixed": "L’opérateur décide où cette installation garde ses propres données.",
    "storage": "L’opérateur garde les fichiers de cette installation sur son propre disque : aucune autre destination ne peut être ajoutée ni testée.",
    "webhooks": "L’opérateur a désactivé les étapes webhook pour cette installation.",
    "aiProvider": "L’opérateur n’autorise sur cette installation que votre propre clé Anthropic, OpenAI ou Google.",
    "aiAddress": "L’opérateur n’autorise pas d’adresse d’IA personnelle sur cette installation.",
    "payments": "L’opérateur a désactivé les services de paiement pour cette installation.",
    "smsProviders": "L’opérateur a désactivé les SMS pour cette installation.",
    "askOperator": "Seul celui qui gère cette installation peut changer cela.",
    "dataOverCap": "Cette base de données dépasse la limite de taille de l’essai : elle est en lecture seule. Supprimez des lignes pour continuer.",
    "storageOverCap": "Les fichiers de cette installation dépassent la limite de l’essai : plus rien ne peut être enregistré. Supprimez des fichiers pour continuer.",
    "extraSources": "Un essai connecte au plus 3 bases de données. Retirez-en une pour en connecter une autre.",
    "sizeCapNotice": "Cette base de données dépasse la limite de {limit} Mo de l’essai : elle est en lecture seule. Supprimez des lignes pour continuer.",
    "sizeCapUsage": "{used} / {limit} Mo",
    "sizeCapLimit": "Limite de {limit} Mo",
    "sizeCapReadOnly": "Lecture seule : la base de données dépasse la limite de l’essai",
    "packageUploads": "Sur cette installation, l’opérateur n’installe les modules et les applications que depuis le catalogue : les envois sont désactivés.",
    "serverCodeUploads": "Cette installation n’accepte que les paquets envoyés sans code serveur. Ce paquet contient une partie qui s’exécuterait sur le serveur.",
    "uploadLimit": "Cette installation accepte {limit} envois de paquets par jour, et ils sont épuisés. Réessayez plus tard.",
    "packageUnderReview": "L’opérateur vérifie ce paquet. Il pourra être installé une fois la vérification réussie ; cela prend en général quelques minutes.",
    "packageRefused": "La vérification de l’opérateur a refusé ce paquet : {reason}",
    "designerUploads": "L’opérateur a désactivé les envois vers le Designer pour cette installation.",
    "designerCode": "L’opérateur a désactivé le code personnel pour cette installation : le Designer construit uniquement à partir de réglages.",
    "ownBuilds": "L’opérateur a désactivé les builds personnels pour cette installation.",
    "designerNetwork": "L’opérateur a désactivé la recherche d’images et Figma pour cette installation.",
    "userMail": "Cet essai est terminé : cette installation n’envoie plus d’e-mails.",
    "testBudget": "Cette installation a testé {limit} connexions à des bases de données au cours de la dernière minute. Attendez {seconds, plural, one {# seconde} other {# secondes}} et réessayez.",
    "payPages": "L’opérateur a désactivé les pages de paiement pour cette installation.",
    "paymentWebhooks": "L’opérateur ne laisse pas les services de paiement appeler cette installation.",
    "mappedDomains": "Seuls les domaines listés par l’opérateur peuvent pointer vers cette installation.",
    "marketingCampaigns": "L’opérateur a désactivé les campagnes marketing pour cette installation.",
    "liftMailHold": "Sur cette installation, les rebonds et signalements de spam du jour restent sur la liste « ne pas écrire » jusqu’à demain.",
    "customerScreens": "L’IA fournie avec cette installation ne crée que des tableaux de bord. Les écrans pour les clients demandent votre propre clé d’IA.",
    "reasonOperatorAiOnly": "Sur cette installation, l’IA passe par la connexion de l’opérateur, sauf si vous ajoutez votre propre clé Anthropic, OpenAI ou Google.",
    "reasonOperatorAiScope": "L’IA fournie avec cette installation ne crée que des tableaux de bord.",
    "reasonNotAllowed": "L’opérateur n’autorise pas cela sur cette installation."
  },
  "demo": {
    "accounts": {
      "title": "Ceci est une démo",
      "lead": "Choisissez un compte pour explorer. Vous avez votre propre copie : modifiez ce que vous voulez, personne d’autre ne le voit, et elle est supprimée en moins d’un jour.",
      "signInAs": "Se connecter en tant que {label}"
    },
    "locked": {
      "title": "La configuration est verrouillée dans cette démo",
      "body": "Toutes les personnes qui essaient cette démo partent de la même configuration, elle ne peut donc pas être modifiée ici. Les enregistrements, si : ajoutez, modifiez et supprimez ce que vous voulez. Dans votre propre Adminium, tout cela est ouvert.",
      "primary": "Retour à l’application"
    },
    "refused": {
      "full": "Cette démo est complète pour le moment. Réessayez dans quelques minutes.",
      "limit": "Trop de démos ont été lancées depuis ce réseau. Réessayez dans une heure.",
      "notReady": "Cette démo est en cours de mise à jour. Réessayez dans quelques minutes.",
      "size": "Votre copie de cette démo est pleine : rien de plus ne peut y être enregistré.",
      "setup": "Ceci est une démo, sa configuration ne peut donc pas être modifiée. Les enregistrements, si.",
      "off": "Ceci est désactivé dans la démo."
    }
  },
  "trial": {
    "noBackups": "Les essais ne sont pas sauvegardés. Exportez tout ce que vous voulez garder.",
    "daysLeft": "{count, plural, one {# jour restant} other {# jours restants}}",
    "exportEverything": "Tout exporter",
    "upgrade": "Mettre à niveau",
    "ended": "Cet essai est terminé.",
    "readOnly": "Lecture seule : cet essai est terminé",
    "readOnlyChip": "Lecture seule",
    "upgradeLine": "Garder cette installation : tout reste tel quel.",
    "ownDatabase": "Votre base de données sur {host} est utilisée",
    "ownDatabaseNoHost": "Votre propre base de données est utilisée",
    "ownDatabaseDown": "Impossible de joindre votre base de données sur {host} : {reason}",
    "ownDatabaseDownNoHost": "Impossible de joindre votre base de données : {reason}",
    "ownDatabaseChange": "Modifier",
    "ownDatabaseReason": {
      "auth": "le nom d’utilisateur ou le mot de passe a été refusé",
      "unreachable": "elle ne répond pas",
      "dns": "son adresse est introuvable",
      "tls": "la connexion sécurisée a échoué",
      "refusedByUs": "ce serveur ne se connecte pas à cette adresse",
      "locked": "la connexion a été refusée trop souvent, elle attend donc jusqu’à une heure",
      "ipv6Only": "elle n’est joignable qu’en IPv6",
      "noDatabase": "la base de données n’existe pas",
      "noPermission": "cet identifiant ne peut pas la lire",
      "empty": "elle n’a aucune table"
    }
  },
  "analytics": {
    "title": "Analyses",
    "subtitle": "Les chiffres de vos tables et de vos visiteurs, au même endroit.",
    "tab": {
      "overview": "Vue d’ensemble",
      "boards": "Tableaux",
      "visitors": "Visiteurs"
    },
    "period": {
      "menu": "Période",
      "today": "Aujourd’hui",
      "days7": "7 jours",
      "days30": "30 jours",
      "month": "Ce mois-ci",
      "lastMonth": "Le mois dernier",
      "custom": "Personnalisée…",
      "customShort": "Personnalisée",
      "zoneNote": "« Ce mois-ci » est compté dans le fuseau horaire de l’entreprise ({zone}).",
      "applies": "S’applique à {n} chiffres sur {m}"
    },
    "compare": {
      "label": "Comparer avec :",
      "menu": "Comparer avec",
      "prior": "Période précédente",
      "year": "Même période l’an dernier",
      "note": "Un chiffre sans données pour la période comparée n’affiche aucune variation plutôt que +100 %."
    },
    "custom": {
      "title": "Période personnalisée",
      "from": "Du",
      "to": "Au",
      "note": "Jusqu’à {n} jours.",
      "apply": "Appliquer",
      "order": "Le premier jour doit précéder le dernier.",
      "future": "Choisissez des jours jusqu’à aujourd’hui.",
      "long": "Choisissez au plus {n} jours."
    },
    "reach": {
      "title": "Les visiteurs ne peuvent pas encore atteindre ce serveur",
      "body": "Ce serveur n’a pas d’adresse publique que les visiteurs peuvent ouvrir, donc rien n’est compté. Dès qu’il en aura une, les visites s’afficheront ici en moins d’une minute.",
      "check": "Les visiteurs peuvent-ils atteindre vos pages publiques ?",
      "desktopTitle": "Cet ordinateur ne sert pas de pages publiques",
      "desktopBody": "Adminium Desktop ne fonctionne que sur cet ordinateur : personne de l’extérieur ne peut le visiter et rien n’est compté. Mettez votre application sur un serveur pour compter les visiteurs. Vos tableaux et vos chiffres fonctionnent comme d’habitude.",
      "desktopLink": "Comment passer sur un serveur"
    },
    "overview": {
      "connection": "Connexion",
      "automatic": "Un tableau automatique à partir de vos tables",
      "savedNote": "Enregistré comme tableau",
      "firstEdit": "Votre première modification l’enregistre comme tableau",
      "edit": "Modifier le tableau",
      "saveFailed": "Le tableau n’a pas pu être enregistré. Réessayez.",
      "visitorsTitle": "Visiteurs",
      "visitorsWhere": "Votre site et votre boutique",
      "vsPrior": "par rapport à la période précédente",
      "vsYear": "par rapport à la même période l’an dernier",
      "allVisitors": "Tous les visiteurs",
      "allTime": "Depuis le début (fixe)",
      "fixedMonths": "{n} derniers mois (fixe)",
      "fixedDays": "{n} derniers jours (fixe)",
      "fixedOwn": "Sa propre période (fixe)",
      "dayOne": {
        "title": "Le comptage a commencé aujourd’hui.",
        "body": "Les visites s’affichent ici dès que des personnes ouvrent votre site et votre boutique.",
        "link": "Vos pages publiques"
      },
      "reachable": "Les visiteurs peuvent atteindre ce serveur",
      "off": {
        "title": "Le comptage est désactivé.",
        "ask": "Demandez aux personnes chargées de la confidentialité de l’activer.",
        "none": "Rien n’est compté sur les visiteurs sur ce serveur.",
        "turnOn": "Activer dans Suivi"
      },
      "held": "Certains chiffres sont masqués, car vous ne pouvez lire qu’une partie des lignes.",
      "nothing": {
        "title": "Aucun chiffre à afficher pour l’instant",
        "body": "Dès qu’une base de données avec des tables que vous pouvez lire est connectée, ses chiffres s’affichent ici."
      },
      "none": {
        "title": "Rien à compter ici pour l’instant",
        "body": "Cette base de données n’a aucune table avec des dates pour en tirer des chiffres. Les tableaux que vous créez apparaissent dans l’onglet Tableaux."
      }
    },
    "boards": {
      "figure": "1 chiffre",
      "figures": "{n} chiffres",
      "fromApp": "De l’application {app}",
      "savedFromOverview": "Enregistré depuis la vue d’ensemble le {date}",
      "edited": "Modifié {when}",
      "editedBy": "Modifié {when} par {name}",
      "more": "{name} : plus",
      "open": "Ouvrir",
      "edit": "Modifier dans l’éditeur",
      "toPages": "Déplacer vers Pages",
      "toAnalytics": "Déplacer vers Analyses",
      "history": "Historique",
      "inAnalytics": "Analyses",
      "inPages": "Pages",
      "madeHere": "Créé ici",
      "fromApps": "Des applications",
      "all": "Tous",
      "show": "Afficher",
      "new": "Nouveau tableau",
      "newNote": "Il s’ouvre dans l’éditeur et reste dans Analyses.",
      "name": "Nom",
      "newFailed": "Le tableau n’a pas pu être créé. Réessayez.",
      "make": "Créer le tableau",
      "none": "Aucun tableau pour l’instant",
      "noneBody": "Un tableau est une page de chiffres que vous choisissez. Créez-en un dans l’éditeur, ou modifiez la vue d’ensemble : elle est enregistrée comme votre premier tableau.",
      "countOne": "1 tableau que vous pouvez ouvrir",
      "count": "{n} tableaux que vous pouvez ouvrir",
      "note": "Un tableau est une page de tableau de bord. Il apparaît à un seul endroit du menu : Analyses ou Pages.",
      "moveFailed": "Le tableau n’a pas pu être déplacé. Réessayez."
    },
    "board": {
      "gone": "Ce tableau n’existe pas",
      "goneBody": "Il a été supprimé, ou vous ne pouvez pas l’ouvrir.",
      "back": "Tous les tableaux",
      "breadcrumb": "Fil d’Ariane",
      "edit": "Modifier",
      "menu": "Menu du tableau",
      "asPage": "Ouvrir comme page",
      "share": "Partager…",
      "duplicate": "Dupliquer",
      "copyName": "{name} (copie)",
      "shareButton": "Partager"
    },
    "history": {
      "title": "Historique · 10 dernières versions",
      "made": "A créé le tableau",
      "period": "A modifié la période",
      "added": "A ajouté « {title} »",
      "removed": "A retiré « {title} »",
      "movedOne": "A déplacé « {title} »",
      "moved": "A déplacé {n} chiffres",
      "changedOne": "A modifié « {title} »",
      "changed": "A modifié le tableau",
      "someone": "Quelqu’un qui n’est plus là",
      "milo": "Milo, à la demande de {name}",
      "none": "Aucune version pour l’instant. Chaque modification du tableau est conservée ici, les 10 dernières.",
      "restore": "Restaurer",
      "restored": "Rétabli",
      "refused": "Impossible de rétablir : le tableau a changé depuis.",
      "note": "Ouvrir une version l’affiche ; « Restaurer » la remet comme nouvelle version.",
      "now": "Maintenant",
      "preview": "Cette version : {list}",
      "restoredVersion": "A remis une version précédente"
    },
    "alert": {
      "title": "M’alerter",
      "onOverview": "{figure} · dans la vue d’ensemble",
      "onBoard": "{figure} · sur {board}",
      "when": "Prévenez-moi quand",
      "is": "est",
      "direction": "Sens",
      "above": "au-dessus de",
      "below": "en dessous de",
      "change": "varie de %",
      "line": "Seuil",
      "checked": "Vérifié toutes les",
      "often": "À quelle fréquence",
      "every15": "15 minutes",
      "everyHour": "heures",
      "everyDay": "jours",
      "by": "Prévenez-moi par",
      "notice": "Notification dans Adminium",
      "email": "E-mail à {email}",
      "ruleAbove": "Elle se déclenche une fois à chaque franchissement, puis attend que le chiffre repasse sous {line}. 10 alertes par jour au maximum.",
      "ruleBelow": "Elle se déclenche une fois à chaque franchissement, puis attend que le chiffre repasse au-dessus de {line}. 10 alertes par jour au maximum.",
      "ruleChange": "Elle se déclenche une fois chaque fois que le chiffre varie de {line} % ou plus par rapport à la période précédente, puis attend qu’il revienne en deçà. 10 alertes par jour au maximum.",
      "failed": "L’alerte n’a pas pu être enregistrée. Réessayez.",
      "savedIn": "Enregistrée à votre nom : Analyses › Vos alertes",
      "save": "Enregistrer l’alerte"
    },
    "email": {
      "title": "Envoyer chaque semaine par e-mail",
      "from": "{board} · depuis Partager",
      "every": "Chaque",
      "at": "À",
      "period": "Période dans l’e-mail",
      "sevenDays": "Les 7 jours précédents",
      "thirtyDays": "Les 30 jours précédents",
      "monthBefore": "Le mois précédent",
      "recipients": "Destinataires · personnel avec un compte uniquement",
      "add": "Ajouter une personne",
      "addPlaceholder": "Ajouter une personne…",
      "matches": "Personnes trouvées",
      "remove": "Retirer {name}",
      "all": "Voit les {count} chiffres",
      "some": "{name} verra {shown} chiffres sur {count} — {left} nécessitent des tables que {name} ne peut pas lire",
      "none": "{name} ne peut lire aucun des {count} chiffres : non envoyé",
      "noBoard": "{name} ne peut pas ouvrir ce tableau",
      "gone": "{name} n’a pas de compte actif : non envoyé",
      "shareWith": "Partager le tableau avec {name}",
      "preview": "Aperçu",
      "previewAs": "Aperçu en tant que {name}",
      "mayNot": "Seule une personne qui gère les rapports planifiés peut lancer un e-mail de tableau.",
      "note": "Chacun reçoit les chiffres que son propre accès autorise, recalculés à chaque envoi. Une personne qui perd l’accès est ignorée, et vous en êtes informé dans le journal d’exécution.",
      "theirFigures": "Leurs chiffres sont lus avec leur propre accès au moment de l’envoi.",
      "leftOut": "Exclus pour vous : {list}. Ils nécessitent des tables que vous ne pouvez pas lire.",
      "openBoard": "Ouvrir le tableau",
      "failed": "L’e-mail n’a pas pu être lancé. Réessayez.",
      "listed": "Apparaît dans les rapports planifiés sous « Tableau · {board} ».",
      "reportName": "Tableau · {board}",
      "start": "Commencer l’envoi"
    },
    "addTo": {
      "title": "Ajouter à un tableau",
      "which": "Quel tableau",
      "new": "Un nouveau tableau",
      "none": "Aucun tableau que vous pouvez modifier, et vous ne pouvez pas en créer.",
      "add": "Ajouter au tableau",
      "done": "Ajouté en bas du tableau.",
      "open": "Ouvrir le tableau",
      "close": "Terminé",
      "failed": "Le chiffre n’a pas pu être ajouté. Réessayez."
    },
    "alerts": {
      "title": "Vos alertes",
      "subtitle": "Enregistrées à votre nom. Chacune lit son chiffre avec vos accès.",
      "above": "Au-dessus de {line}",
      "below": "En dessous de {line}",
      "change": "Varie de {line} %",
      "every15": "vérifiée toutes les 15 minutes",
      "everyHour": "vérifiée toutes les heures",
      "everyDay": "vérifiée chaque jour à 09:00",
      "byBoth": "Notification dans Adminium et e-mail",
      "byEmail": "E-mail",
      "byNotice": "Notification dans Adminium",
      "pausedLostRead": "En pause : vous ne pouvez plus lire ce chiffre",
      "pausedFailures": "En pause : il n’a pas pu être lu 3 fois de suite",
      "paused": "En pause",
      "loadFailed": "Vos alertes n’ont pas pu être chargées. Réessayez.",
      "none": "Aucune alerte pour l’instant. Pour en créer une, choisissez M’alerter dans le menu ⋯ d’un chiffre.",
      "never": "Ne vous a pas encore prévenu",
      "lastFired": "Dernière alerte : {when}",
      "deleteLabel": "Supprimer l’alerte « {figure} »",
      "delete": "Supprimer",
      "deleteFailed": "L’alerte n’a pas pu être supprimée. Réessayez."
    }
  },
  "statusLink": {
    "title": "Page de suivi",
    "intro": "Toute personne ayant le lien privé voit où cela en est, sans compte.",
    "copy": "Copier le lien",
    "renew": "Nouveau lien…",
    "end": "Mettre fin au lien…",
    "copied": "Copié. Le lien fonctionne au plus tard jusqu’au {date}.",
    "byHand": "Copiez ce lien. Il fonctionne au plus tard jusqu’au {date}.",
    "link": "Lien privé",
    "ended": "Le lien a pris fin. Le copier à nouveau, ou envoyer le prochain message, en crée un nouveau.",
    "copiedBy": "Copié par {people}",
    "somebodyGone": "un compte supprimé",
    "failed": "Cela n’a pas fonctionné",
    "renewTitle": "Créer un nouveau lien ?",
    "renewBody": "L’ancien lien cesse de fonctionner maintenant, y compris dans les messages déjà envoyés. Le nouveau est copié pour vous.",
    "renewConfirm": "Créer un nouveau lien",
    "endTitle": "Mettre fin à ce lien ?",
    "endBody": "Il cesse de fonctionner maintenant, y compris dans les messages déjà envoyés.",
    "endConfirm": "Mettre fin au lien",
    "copiedOnly": "Copié.",
    "byHandOnly": "Copiez ce lien.",
    "moved": "Le lien transmis auparavant ne fonctionne plus, car cette fiche appartient maintenant à quelqu’un d’autre. Copier le lien en crée un nouveau."
  },
  "signOutKept": {
    "title": "Se déconnecter et perdre ce qui n’a pas été envoyé ?",
    "body": "{count, plural, one {# enregistrement a été fait} other {# enregistrements ont été faits}} sans réseau et jamais envoyé, ou refusé. La déconnexion les supprime de cet appareil, avec leurs photos. Pour les garder, restez connecté et ouvrez la page où ils ont été faits.",
    "stay": "Rester connecté",
    "confirm": "Se déconnecter et les supprimer"
  }
} as const;
