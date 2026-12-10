// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "Ajouter une règle",
    "addCountry": "Ajouter un pays",
    "addGroup": "Ajouter un groupe :",
    "asSet": "Demande : comme défini dans Ce qui est compté.",
    "asSetOption": "Comme défini dans Ce qui est compté",
    "asSetShort": "Comme défini dans Ce qui est compté",
    "asSetSo": "Demande : comme défini dans Ce qui est compté, donc {list}.",
    "askingFor": "Demande pour {measure} dans cette région",
    "countries": "{count, plural, one {# pays} many {# pays} other {# pays}}",
    "countriesHelp": "Un pays dans deux règles : la première règle l’emporte. Les pays sont nommés dans la langue dans laquelle vous utilisez Adminium.",
    "countriesLabel": "Pays",
    "done": "Terminé",
    "down": "Descendre {name}",
    "edit": "Modifier",
    "editRule": "Modifier {name}",
    "editing": "En cours de modification",
    "else": "Tous les autres",
    "elseSub": "Tous les autres pays. Toujours en dernier ; ne peut pas être supprimée.",
    "empty": "Aucune règle par région pour l’instant : chaque visiteur est interrogé comme défini dans Ce qui est compté, et dans l’UE, l’EEE, au Royaume-Uni et en Suisse, on ne demande jamais moins qu’une mesure au départ.",
    "euName": "UE et EEE",
    "floorHelp": "Dans l’UE, l’EEE, au Royaume-Uni et en Suisse, et pour un pays inconnu, une mesure ne demande jamais moins qu’au départ.",
    "groupCh": "Suisse",
    "groupEu": "UE/EEE",
    "groupUk": "Royaume-Uni",
    "groupUs": "États-Unis",
    "heading": "Règles par région",
    "inRegion": "Demande dans cette région",
    "less": "Demande moins que l’UE",
    "lessEu": "Demande moins que l’UE · votre entreprise est dans l’UE",
    "more": "et {count} de plus",
    "name": "Nom",
    "nameTaken": "Une autre règle porte ce nom.",
    "none": "Compte simplement",
    "notice": "Les informe et leur permet de refuser",
    "ownList": "Demande, valeurs propres : {list}.",
    "ownShort": "Valeurs propres, par mesure",
    "remove": "Supprimer {name}",
    "removeCountry": "Retirer {country}",
    "strictDefault": "l’UE, l’EEE, le Royaume-Uni et la Suisse",
    "strictNote": "Le petit script et la mémorisation demandent toujours d’abord ici.",
    "sub": "Vérifiées dans cet ordre : la première règle qui correspond au pays d’un visiteur l’emporte. La région est devinée à partir de l’adresse ; un VPN peut la tromper.",
    "tooMany": "Une règle compte au plus {max} pays.",
    "unknown": "{region}. Cela couvre les adresses privées, les adresses absentes de la table des pays et un proxy auquel ce serveur ne fait pas confiance.",
    "unknownLead": "Un pays inconnu est traité comme votre région la plus stricte :",
    "up": "Monter {name}",
    "usual": "Ajouter les règles habituelles : UE et EEE, Royaume-Uni, Suisse",
    "yes": "Demande d’abord"
  },
  "check": {
    "asked": "{who} se verrait demander : {groups}.",
    "askedFirst": "Demandé d’abord",
    "askedNothing": "{who} ne se verrait rien demander.",
    "at": "Sur {place}.",
    "counted": "Compté sans demander",
    "else": "Tous les autres.",
    "failed": "Le calcul a échoué. Réessayez.",
    "from": "Un visiteur depuis",
    "heading": "Vérifier un visiteur",
    "leftOut": "Rien : exclu",
    "place": "Endroit",
    "rule": "Règle {at}, {name}.",
    "sub": "Ce qu’on demanderait à un visiteur d’un pays donné, à chaque endroit.",
    "told": "après les avoir informés : {list}",
    "unknownOption": "Pays inconnu",
    "unknownRule": "Traité comme {region}.",
    "unknownWho": "Un visiteur dont le pays est inconnu",
    "who": "Un visiteur depuis {country}",
    "working": "Calcul en cours…",
    "you": "Votre propre visite en ce moment : {country}.",
    "youUnknown": "Votre propre visite en ce moment : pays inconnu, elle est donc traitée comme {region}."
  },
  "common": {
    "cancel": "Annuler",
    "save": "Enregistrer"
  },
  "group": {
    "customer": {
      "name": "Lié à un client",
      "what": "Ce qu’un client connecté a consulté, sur sa fiche."
    },
    "devices": {
      "name": "Appareils et langues",
      "what": "Lu dans ce que tout navigateur envoie de toute façon."
    },
    "from": {
      "name": "D’où viennent les visiteurs",
      "what": "Le site ou le lien qui les a envoyés."
    },
    "remember": {
      "name": "Se souvient d’un visiteur",
      "what": "Un cookie garde les pages d’un visiteur d’une visite à l’autre."
    },
    "script": {
      "name": "Demande un petit script",
      "what": "Un petit script lit l’écran et le défilement dans le navigateur du visiteur."
    },
    "visits": {
      "name": "Visites",
      "what": "Combien de fois des pages ont été vues, et par environ combien de personnes."
    }
  },
  "keeping": {
    "days": "{count, plural, one {# jour} many {# jours} other {# jours}}",
    "detail": "Détail de la répartition",
    "detailNote": "Jour par jour, par page. Puis regroupé en mois, qui suivent la conservation de chaque mesure ci-dessus.",
    "forever": "Conservés pour toujours",
    "keptFor": "Conservé pendant",
    "months": "{count, plural, one {# mois} many {# mois} other {# mois}}",
    "note": "Remarque",
    "noteCustomer": "Sur la fiche du client ; effacé avec lui.",
    "noteDetail": "Jour par jour pendant 90 jours, puis par mois.",
    "notePerson": "Effacé aussi avec la personne, quand elle est effacée.",
    "offCount": "{count, plural, one {# mesure est désactivée. Sa conservation s’applique quand vous l’activez.} many {# mesures sont désactivées. Leur conservation s’applique quand vous les activez.} other {# mesures sont désactivées. Leur conservation s’applique quand vous les activez.}}",
    "showOff": "Les afficher",
    "sub": "Le seul endroit où régler combien de temps les données de comptage restent. Ensuite, elles sont effacées. « Durée de conservation » renvoie ici.",
    "totals": "Totaux mensuels",
    "totalsNote": "Vues, jours-visiteurs, sources et campagnes, par mois. Les noms avec moins de 5 vues par mois sont regroupés dans « (autres) », si bien qu’aucune personne n’y figure.",
    "what": "Quoi"
  },
  "leave": {
    "add": "Ajouter",
    "addMine": "Ajouter mon adresse actuelle",
    "addParam": "Ajouter un paramètre de requête",
    "addRange": "Ajouter une plage d’adresses",
    "already": "Déjà dans la liste.",
    "count": "{n} sur {max}",
    "gpc": "Respecter Global Privacy Control et Do Not Track",
    "gpcHelp": "Un navigateur qui envoie l’un des deux reçoit un « non » pour tout ce qui dépasse les simples pages vues, sauf si le visiteur dit oui sur votre bannière. Désactiver cela demande moins, il vous faut donc d’abord taper une phrase.",
    "paramError": "Le nom d’un paramètre de requête : lettres, chiffres et _ . - [ ], jusqu’à 64.",
    "params": "Paramètres de requête",
    "paramsHelp": "Une vue dont l’adresse porte l’un d’eux n’est pas comptée, par exemple ?preview ou ?internal=1. Jusqu’à {max}.",
    "places": "Endroits",
    "placesHelp": "Ne rien compter du tout ici.",
    "rangeError": "Ce n’est pas une plage d’adresses. Écrivez-la comme 198.51.100.0/24 : une plage IPv4 se termine par /0 à /32.",
    "ranges": "Plages d’adresses",
    "rangesHelp": "Le Wi-Fi de votre boutique ou de votre bureau. Jusqu’à {max}.",
    "removeItem": "Retirer {item}",
    "staff": "Équipe connectée",
    "staffHelp": "Exclut toute personne connectée à Adminium dans ce navigateur. Cela ne fonctionne que là où les pages publiques partagent l’adresse de ce serveur ; un site à sa propre adresse ne voit pas la connexion, ajoutez donc aussi votre Wi-Fi ci-dessus.",
    "sub": "Les visites venant d’ici ne sont jamais comptées, et rien n’en est conservé, pas même un instant."
  },
  "loadFailed": "Ce qui est compté n’a pas pu être chargé. Réessayez.",
  "measure": {
    "appScreens": {
      "name": "Écrans d’app",
      "what": "Les écrans des côtés client de vos apps, par nom."
    },
    "campaign": {
      "name": "Balises de campagne",
      "what": "Les balises utm_ des liens que vous avez partagés."
    },
    "clicks": {
      "name": "Clics et liens sortants",
      "what": "Les boutons marqués « Compter les clics », et les liens vers d’autres sites."
    },
    "country": {
      "name": "Pays",
      "what": "D’après l’adresse du visiteur, qui est ensuite abandonnée. Un pays inconnu compte comme votre région la plus stricte."
    },
    "customer": {
      "name": "Ce qu’un client connecté a consulté",
      "what": "Affiché sur la fiche du client sous « Consulté récemment »."
    },
    "device": {
      "name": "Appareil, navigateur et système",
      "what": "Téléphone, tablette ou ordinateur ; les noms du navigateur et du système."
    },
    "language": {
      "name": "Langue",
      "what": "La première langue du navigateur."
    },
    "measure": {
      "name": "Écran, temps et défilement",
      "what": "Largeur d’écran, temps passé sur une page et jusqu’où la lecture est allée, par tranches."
    },
    "perVisitor": {
      "name": "Par visiteur, d’une visite à l’autre",
      "what": "Les pages qu’un visiteur a vues, liées à lui s’il envoie un formulaire. Pose un cookie après un oui."
    },
    "referrer": {
      "name": "Adresse de provenance complète",
      "what": "L’adresse de la page qui fait le lien, ses deux premières parties. Pour les webmails et la recherche, seul le nom du site est gardé."
    },
    "source": {
      "name": "Sites d’origine",
      "what": "Le site qui a mis un lien ici, sous forme de nom : Google, Instagram, une newsletter."
    },
    "views": {
      "name": "Pages vues",
      "what": "Chaque page vue, par jour. Les robots connus sont exclus."
    },
    "visitors": {
      "name": "Visiteurs différents (environ)",
      "what": "Une estimation par jour à partir de l’adresse et du navigateur, oubliée à minuit. Jamais enregistrée."
    }
  },
  "needsNotice": "Configurez d’abord votre politique de confidentialité : les visiteurs doivent pouvoir lire ce qui est compté.",
  "notice": {
    "changed": "Le paragraphe a changé entre-temps. Copiez-le à nouveau.",
    "changedOn": "Ce qui est compté a changé le {date}.",
    "copied": "Copié. Le paragraphe est marqué à jour.",
    "copy": "Copier le paragraphe",
    "copyFailed": "Le paragraphe n’a pas été copié. Réessayez.",
    "copyInto": "Copiez le nouveau paragraphe dans votre politique de confidentialité.",
    "copyIntoAt": "Copiez le nouveau paragraphe dans votre politique de confidentialité à l’adresse",
    "copyNote": "Copier marque le paragraphe à jour.",
    "copyShort": "Copier",
    "download": "Télécharger en texte",
    "heading": "Paragraphe proposé pour la politique de confidentialité",
    "held": "Les mots du paragraphe sont encore en cours de vérification. Il apparaîtra ici une fois vérifié.",
    "language": "Langue",
    "lastCopied": "Copié pour la dernière fois le {date}.",
    "lastCopiedBy": "Copié pour la dernière fois le {date} par {name}.",
    "neverCopied": "Pas encore copié.",
    "notAdvice": "Un point de départ, pas un conseil juridique. Lisez-le avant de le publier.",
    "notReady": "Indiquez d’abord le nom de votre entreprise et l’adresse de votre politique de confidentialité : le paragraphe dit qui compte.",
    "stale": "Le paragraphe de votre politique n’est plus à jour.",
    "sub": "Rédigé à partir de vos interrupteurs, endroits et régions."
  },
  "openNotice": "Ouvrir la politique de confidentialité",
  "part": {
    "asking": "Demande et régions",
    "keeping": "Conservation",
    "leave": "Exclusions",
    "notice": "Paragraphe de la politique",
    "places": "Endroits",
    "presets": "Préréglages",
    "what": "Ce qui est compté"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name} : côté client",
    "forms": "Formulaires",
    "pages": "Pages d’atterrissage",
    "site": "Votre site {name}"
  },
  "places": {
    "allBack": "Tout revenir au serveur",
    "askingFor": "Demande pour {measure} sur {place}",
    "close": "Fermer",
    "fromServer": "du serveur",
    "give": "Lui donner ses propres valeurs",
    "giveOne": "Donner sa propre valeur à une mesure",
    "itsOwn": "Propre",
    "kindApp": "Le côté client d’une application",
    "kindForms": "Formulaires et enquêtes",
    "kindPages": "Pages créées dans Adminium",
    "kindSite": "Un site créé dans Adminium",
    "leftOut": "Exclu dans Exclusions : rien n’est compté ici.",
    "onWith": "Activé · {asking}",
    "open": "Ouvrir",
    "own": "{count, plural, one {Valeurs propres · # différence} many {Valeurs propres · # différences} other {Valeurs propres · # différences}}",
    "pick": "Mesure à laquelle donner sa propre valeur",
    "pickOne": "Choisir une mesure…",
    "same": "Comme le serveur",
    "sameAsServer": "Comme le serveur",
    "sub": "Là où arrivent les visiteurs. Chaque endroit suit le serveur, sauf si vous lui donnez ses propres valeurs. Un site ou une application ajouté plus tard suit le serveur.",
    "switchFor": "{measure} sur {place}"
  },
  "preset": {
    "counts": {
      "name": "Comptes",
      "on": "Pages vues, visiteurs différents (environ), sites d’origine, balises de campagne, pays, appareil, navigateur et système, langue.",
      "sees": "Pas de bandeau, pas de cookie. Un lien en pied de page pour refuser."
    },
    "countsAsBefore": {
      "name": "Comptes (comme avant)",
      "on": "Pages vues, par page et par jour.",
      "sees": "Pas de bandeau, pas de cookie."
    },
    "custom": {
      "name": "Personnalisé",
      "on": "Ce que vous réglez dans Ce qui est compté.",
      "sees": "Dépend de ce que vous réglez."
    },
    "everything": {
      "name": "Tout",
      "on": "Chaque mesure : les comptes ci-dessus, l’adresse de provenance complète, le petit script, les clics, les écrans d’app, par visiteur et ce qu’un client connecté a consulté.",
      "sees": "Un bandeau avec trois choix. Un cookie seulement après un oui."
    },
    "off": {
      "name": "Désactivé",
      "on": "Rien.",
      "sees": "Pas de bandeau, pas de cookie."
    },
    "perVisitor": {
      "name": "Par visiteur",
      "on": "Pages vues, et les pages qu’un visiteur a vues d’une visite à l’autre, une fois qu’il a dit oui.",
      "sees": "Un bandeau demande d’abord. Un cookie seulement après un oui."
    }
  },
  "presets": {
    "asksLess": "{name} (demande moins hors de l’UE)",
    "back": "Revenir à {preset}",
    "customOn": "{preset}, plus {count, plural, one {# autre mesure} many {# autres mesures} other {# autres mesures}}.",
    "customUnused": "Non utilisé. Changez un interrupteur et cette carte nomme ce qui diffère.",
    "everythingCaution": "Demande d’abord votre politique de confidentialité. Demande d’abord pour le script, la mémorisation et les clients.",
    "freshStart": "Les nouveaux serveurs commencent ici",
    "heading": "Préréglages",
    "kept": "Gardé d’avant la mise à jour",
    "oldName": "Ce que 0.3.95 appelait Comptes seulement",
    "plusLead": "{preset}, plus :",
    "saveNote": "Rien ne change avant que vous enregistriez.",
    "sees": "Les visiteurs voient",
    "sub": "Un préréglage règle chaque interrupteur de Ce qui est compté. Changez un interrupteur et le préréglage devient Personnalisé, qui nomme ce qui diffère.",
    "turnsOn": "Active"
  },
  "saveFailed": "Ce qui est compté n’a pas été enregistré. Réessayez.",
  "saved": "Enregistré",
  "sentence": {
    "after": "Après",
    "audit": "Enregistré dans le journal d’audit avec votre nom, l’heure, l’avant et l’après.",
    "confirm": "Confirmer",
    "copy": "Copier la phrase",
    "everywhere": "partout hors de l’UE, de l’EEE, du Royaume-Uni et de la Suisse",
    "floor": "Les visiteurs de l’UE, de l’EEE, du Royaume-Uni et de la Suisse sont toujours interrogés d’abord, de même que tout visiteur dont le pays est inconnu.",
    "gpc": "Global Privacy Control et Do Not Track",
    "matches": "Correspond. Confirmer est actif.",
    "measure": "Mesure",
    "next": "Suivant",
    "notYet": "Ne correspond pas encore. Confirmer reste inactif jusque-là.",
    "now": "Maintenant",
    "placeLabel": "Endroit",
    "region": "pour la région {name}",
    "regionLabel": "Région",
    "server": "Tout le serveur",
    "step": "{at} sur {all}",
    "subGpc": "Exclure › Global Privacy Control et Do Not Track",
    "titleGpc": "Ne plus lire Global Privacy Control et Do Not Track comme un non ?",
    "titleNone": "Compter {measure} sans demander d’abord ?",
    "titleNotice": "Compter {measure} après avoir informé les visiteurs, qui peuvent refuser ?",
    "type": "Tapez cette phrase pour confirmer"
  },
  "strip": {
    "asksFirst": "demande d’abord pour {count}",
    "counting": "Comptage : {preset}",
    "kept": "conservé jusqu’à {count, plural, one {# mois} many {# mois} other {# mois}}",
    "label": "Ce qui est compté en ce moment",
    "measures": "{count, plural, one {# mesure} many {# mesures} other {# mesures}}",
    "places": "Endroits avec leurs propres valeurs : {count}",
    "placesNone": "Endroits avec leurs propres valeurs : aucun",
    "regions": "Règles par région : {count}",
    "regionsNone": "Règles par région : aucune",
    "stale": "Paragraphe de la politique obsolète"
  },
  "update": {
    "before": "Ce serveur compte toujours exactement ce qu’il comptait avant.",
    "choose": "Choisir quoi activer",
    "dismiss": "Fermer cette carte",
    "help": "Ces six mesures comptent simplement : pas de cookie ni de bandeau. Votre politique de confidentialité doit les nommer ; Tracking rédige le paragraphe pour vous. Également nouvelles, et désactivées : l’adresse de provenance complète, les mesures du petit script, les clics, les écrans d’app et ce qu’un client connecté a consulté.",
    "notNow": "Pas maintenant",
    "title": "De nouvelles mesures sont disponibles — elles restent désactivées tant que vous ne les activez pas"
  },
  "what": {
    "alwaysAsks": "Demande toujours d’abord",
    "askingFor": "Demande pour {measure}",
    "colAsking": "Demande",
    "colKeeping": "Conservation",
    "colMeasure": "Mesure",
    "colSince": "Depuis",
    "credit": "Table des pays : DB-IP Lite, CC BY 4.0,",
    "detail90": "détail 90 jours",
    "floorCustomer": "Un client connu est toujours interrogé d’abord, partout",
    "floorStrict": "Les visiteurs de l’UE, de l’EEE, du Royaume-Uni et de la Suisse sont toujours interrogés d’abord",
    "groupCount": "{on} sur {all} activées",
    "heading": "Ce qui est compté",
    "keepingFor": "Conservation pour {measure}",
    "lowered": "Demande moins qu’au départ",
    "loweredBy": "Abaissé par {name} le {date}",
    "noTable": "Aucune table des pays n’est lue : chaque pays est inconnu, donc chaque visiteur compte comme votre région la plus stricte.",
    "off": "Désactivé",
    "on": "Activé",
    "onAtPlaces": "{count, plural, one {Activé à # endroit} many {Activé à # endroits} other {Activé à # endroits}}",
    "readOnlyAsk": "Demandez aux personnes chargées de la confidentialité de le modifier.",
    "readOnlyLead": "Vous pouvez voir ce qui est compté.",
    "saveNote": "Demander moins vous fait d’abord taper une phrase.",
    "scriptHint": "Charge un petit script (environ 3 Ko) pour cela",
    "since": "depuis le {date}",
    "sinceNow": "maintenant",
    "sub": "Regroupé selon ce que cela signifie pour un visiteur. Chaque mesure a son propre interrupteur, sa façon de demander et sa conservation.",
    "tableMonth": "Table des pays de {month}",
    "tableOld": "La table des pays a plus d’un an. Mettez Adminium à jour pour en avoir une plus récente."
  }
} as const;
