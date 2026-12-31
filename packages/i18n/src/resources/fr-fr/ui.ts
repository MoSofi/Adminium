// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/ui.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "action": {
    "close": "Fermer",
    "cancel": "Annuler",
    "confirm": "Confirmer",
    "save": "Enregistrer",
    "apply": "Appliquer",
    "delete": "Supprimer",
    "edit": "Modifier",
    "copy": "Copier",
    "copied": "Copié",
    "undo": "Annuler",
    "retry": "Réessayer",
    "clear": "Effacer",
    "selectAll": "Tout sélectionner",
    "clearSelection": "Effacer la sélection",
    "showPassword": "Afficher le mot de passe",
    "hidePassword": "Masquer le mot de passe",
    "reveal": "Révéler",
    "hide": "Masquer",
    "clearSearch": "Effacer la recherche"
  },
  "state": {
    "loading": "Chargement…",
    "empty": "Rien ici pour l’instant",
    "noResults": "Aucun résultat",
    "optional": "Facultatif",
    "required": "Obligatoire",
    "error": "Une erreur s’est produite"
  },
  "pagination": {
    "previous": "Précédent",
    "next": "Suivant",
    "pageOf": "Page {page, number} sur {pages, number}",
    "rowsPerPage": "Lignes par page",
    "range": "{from, number}–{to, number} sur {total, number}"
  },
  "table": {
    "sortAscending": "Trier par ordre croissant",
    "sortDescending": "Trier par ordre décroissant",
    "rowActions": "Actions de ligne",
    "selectRow": "Sélectionner la ligne",
    "selectAllRows": "Sélectionner toutes les lignes"
  },
  "dialog": {
    "close": "Fermer la boîte de dialogue",
    "confirmTitle": "Êtes-vous sûr ?"
  },
  "formDialog": {
    "calendar": {
      "days": "Jours de {month}",
      "next": "Mois suivant",
      "noTimes": "Aucun horaire ce jour-là",
      "previous": "Mois précédent",
      "times": "Horaires",
      "unchecked": "Ce mois compte trop de réservations pour être vérifié ici."
    },
    "control": {
      "fewer": "Un de moins",
      "hide": "Masquer",
      "more": "Un de plus",
      "removeChip": "Supprimer {value}",
      "reveal": "Afficher",
      "upTo": "jusqu’à {size} Mo"
    },
    "cta": {
      "add": "Ajouter {entity}",
      "create": "Créer {entity}"
    },
    "footnote": {
      "required": "Les champs obligatoires sont marqués *"
    },
    "issue": {
      "required": "Ce champ est obligatoire.",
      "notAllowed": "Choisissez une des valeurs proposées.",
      "choiceNeeded": "Choisissez une valeur ici : votre rôle ne permet pas de laisser ce champ sans choix.",
      "invalid": "Cette valeur n'est pas valide ici.",
      "invalidCharacter": "Ce texte contient un caractère invisible qui ne peut pas être enregistré. Saisissez-le à nouveau.",
      "unknownCode": "Aucun code de ce type n'est proposé ici.",
      "usedUp": "Ce code a été utilisé autant de fois que possible.",
      "plainText": "Utilisez uniquement des lettres, des espaces et la ponctuation courante : pas d’adresse web ni d’adresse e-mail.",
      "notFound": "Cet élément n’existe plus. Choisissez-en un autre.",
      "reserved": "Un code de réduction ne peut pas commencer comme un code de bon ou de carte cadeau.",
      "email": "Saisissez une adresse e-mail valide.",
      "url": "Saisissez une adresse web valide.",
      "phone": "Saisissez un numéro de téléphone valide.",
      "number": "Saisissez un nombre.",
      "integer": "Saisissez un nombre entier.",
      "tooShort": "Utilisez au moins {n} caractères.",
      "tooLong": "Utilisez au plus {n} caractères.",
      "tooSmall": "Doit être supérieur ou égal à {min}.",
      "tooLarge": "Doit être inférieur ou égal à {max}.",
      "outOfRange": "Ce nombre est hors limites.",
      "duplicate": "Déjà ajouté.",
      "form": "Certaines valeurs ont été refusées. Vérifiez les champs signalés.",
      "mentionUnknown": "Une personne mentionnée ici ne se connecte pas ici. Tapez @ et choisissez-la dans la liste.",
      "cannotOpen": "Cette personne ne peut pas encore ouvrir ces enregistrements. Il lui faut un rôle qui les ouvre et, si ce rôle l’exige, un second facteur configuré sur son compte.",
      "cannotOpenSecondFactor": "Cette personne n’a pas configuré son second facteur, et son rôle n’ouvre rien sans lui. Demandez-lui de le configurer dans « Mot de passe et sessions », puis enregistrez à nouveau.",
      "tooManyMentions": "Trop de personnes sont mentionnées ici. Mentionnez-en moins.",
      "fileNotHere": "Ce fichier ne peut pas être gardé ici. Envoyez-le de nouveau depuis ce champ.",
      "fileType": "Ce type de fichier n’est pas accepté ici.",
      "fileTooLarge": "Ce fichier est trop volumineux pour ce champ.",
      "tooManyFiles": "{n} fichiers au plus ici."
    },
    "lines": {
      "add": "Ajouter une ligne",
      "remove": "Supprimer la ligne {n}"
    },
    "quick": {
      "today": "Aujourd’hui",
      "tomorrow": "Demain",
      "thisWeek": "Cette semaine",
      "nextWeek": "La semaine prochaine",
      "pickDate": "Choisir une date",
      "clear": "Aucun {field}"
    },
    "reference": {
      "noAccess": "Vous ne pouvez pas lire {table}, ce champ n’est donc pas modifiable ici."
    },
    "subtitle": {
      "sections": "Détails : {list}"
    },
    "title": {
      "create": "Nouveau {entity}",
      "edit": "Modifier {entity}"
    },
    "wizard": {
      "rail": "Étapes",
      "step": "Étape {n}",
      "back": "Retour",
      "next": "Continuer"
    },
    "unavailable": "Ce champ ne peut pas être affiché : rien ne relie cet enregistrement aux lignes qu’il désigne.",
    "person": {
      "people": "personnes",
      "none": "Personne de ce nom ne se connecte ici. Une personne invitée apparaît une fois qu’elle a accepté."
    }
  },
  "combobox": {
    "placeholder": "Sélectionner…",
    "search": "Rechercher…",
    "noMatches": "Aucune correspondance"
  },
  "toast": {
    "dismiss": "Fermer la notification"
  },
  "widgets": {
    "kpi": {
      "statCard": {
        "description": "La carte de mesure de référence : un agrégat principal avec pastille de tendance et mini-sparkline en option."
      },
      "usageMeter": {
        "description": "Consommation du quota par rapport à une limite ; la barre passe à l'orange puis au rouge au-delà de vos seuils.",
        "usageLabel": "Utilisation",
        "ofLabel": "sur"
      },
      "statTileCompact": {
        "description": "Une tuile de mesure fine avec micro-libellé, puce de tendance et spark à 6 barres — pour des rangées denses de 4 à 6."
      },
      "metricHero": {
        "description": "Une mesure surdimensionnée qui s'incrémente au chargement, avec pastille de tendance, spark et progression vers l'objectif.",
        "goalLabel": "Objectif"
      },
      "statPairCard": {
        "description": "Deux mesures côte à côte ; la seconde peut être dérivée de la première."
      },
      "gaugeRing": {
        "description": "Une jauge annulaire pour un score ou un pourcentage, teintée selon la plage où tombe la valeur."
      },
      "gaugeArc": {
        "description": "Un arc de compteur avec plages qualitatives et aiguille ; affiche aussi une grille de jauges.",
        "emptyTitle": "Aucune jauge à afficher",
        "emptyBody": "Les services apparaissent ici sous forme de jauges dès qu’une mesure existe pour eux."
      },
      "periodComparison": {
        "description": "Cette période face à la précédente en deux barres, avec l'écart calculé en dessous.",
        "higherLabel": "de plus",
        "lowerLabel": "de moins",
        "flatLabel": "stable",
        "periodALabel": "Cette période",
        "periodBLabel": "Période précédente"
      },
      "microKpiSubtitle": {
        "description": "Une statistique d'en-tête sur une ligne, construite à partir d'un modèle et recalculée en direct."
      },
      "autoInsights": {
        "description": "Des constats classés — un chiffre clé, une phrase et un spark — avec rotation par actualisation.",
        "emptyTitle": "Aucun constat pour l'instant",
        "emptyBody": "Les constats apparaissent dès qu'il y a assez de données pour dégager une tendance.",
        "refreshLabel": "Actualiser"
      }
    },
    "charts": {
      "boxplot": {
        "description": "Résumé en boîte à moustaches de la dispersion d'une colonne numérique par catégorie — min, quartiles, médiane et max.",
        "emptyTitle": "Aucune distribution à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres pour les boîtes à moustaches.",
        "chartLabel": "Boîte à moustaches"
      },
      "violin": {
        "description": "Courbes de densité en miroir comparant la distribution d'une colonne numérique entre les groupes.",
        "emptyTitle": "Aucune distribution à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres pour les profils de densité.",
        "chartLabel": "Diagramme en violon"
      },
      "ridgeline": {
        "description": "Crêtes de densité superposées comparant une colonne numérique entre groupes ordonnés.",
        "emptyTitle": "Aucune crête à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres pour les profils de densité.",
        "chartLabel": "Crêtes de densité"
      },
      "scatterBubble": {
        "description": "Deux colonnes numériques en points, avec une taille de bulle et une ligne de tendance en option.",
        "emptyTitle": "Aucun point à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres pour les colonnes choisies.",
        "chartLabel": "Nuage de points"
      },
      "hexbin": {
        "description": "Densité hexagonale de deux colonnes numériques, teintée selon le nombre de lignes par tuile.",
        "emptyTitle": "Aucune densité à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres à regrouper.",
        "chartLabel": "Densité hexagonale"
      },
      "correlationMatrix": {
        "description": "Corrélation de Pearson entre colonnes numériques choisies, du fortement positif au fortement négatif.",
        "emptyTitle": "Rien à corréler",
        "emptyBody": "Choisissez au moins deux colonnes numériques avec des lignes correspondantes.",
        "chartLabel": "Matrice de corrélation"
      },
      "parallelCoordinates": {
        "description": "Chaque enregistrement en ligne sur plusieurs axes numériques normalisés, coloré par catégorie.",
        "emptyTitle": "Aucun enregistrement à tracer",
        "emptyBody": "Aucune ligne ne correspond aux filtres sur les axes choisis.",
        "chartLabel": "Coordonnées parallèles"
      },
      "unexpectedShape": "Format de données inattendu.",
      "lineArea": {
        "chartLabel": "Graphique en courbes",
        "description": "Une mesure dans le temps sous forme de courbe avec aire remplie en douceur, et une comparaison en pointillés avec la période précédente en option."
      },
      "bar": {
        "chartLabel": "Graphique à barres",
        "description": "Des valeurs par catégorie ou par intervalle de temps en barres verticales, avec mise en évidence de la barre la plus haute ou de la barre actuelle en option."
      },
      "donut": {
        "chartLabel": "Graphique en anneau",
        "otherLabel": "Autres",
        "description": "Les parts de chaque catégorie en segments d’anneau, avec légende et total au centre, les petites parts étant regroupées sous « Autres »."
      },
      "bullet": {
        "chartLabel": "Graphique en puce",
        "description": "La progression vers un objectif sous forme de barre de mesure sur des plages qualitatives, avec un repère de cible par ligne.",
        "emptyTitle": "Aucun objectif à suivre",
        "emptyBody": "Ajoutez des mesures assorties de cibles à comparer."
      },
      "rankingBars": {
        "chartLabel": "Classement",
        "description": "Un classement des N premiers en barres horizontales — le leader en pleine intensité, les autres atténués — avec les valeurs à côté.",
        "emptyTitle": "Rien à classer",
        "emptyBody": "Aucun enregistrement ne correspond encore à cette répartition."
      },
      "pareto": {
        "chartLabel": "Diagramme de Pareto",
        "description": "Des barres de catégories triées sous une courbe de pourcentage cumulé, avec une ligne de coupure à 80 % en option.",
        "emptyTitle": "Aucune catégorie à représenter",
        "emptyBody": "Aucun décompte groupé n’a été renvoyé pour cette plage."
      },
      "waterfall": {
        "chartLabel": "Graphique en cascade",
        "description": "Un pont de barres flottantes allant d’un total de départ à un total net, en passant par des étapes positives et négatives.",
        "emptyTitle": "Aucune variation à relier",
        "emptyBody": "Aucune étape de départ, de variation ou de total n’a été trouvée."
      },
      "marimekko": {
        "chartLabel": "Graphique Marimekko",
        "description": "Une répartition à deux niveaux en colonnes empilées de largeur variable — la largeur pour la part extérieure, les segments pour la répartition intérieure.",
        "emptyTitle": "Aucune répartition à détailler",
        "emptyBody": "Aucune répartition à deux niveaux n’a été renvoyée pour cette plage."
      },
      "stackedBar100": {
        "chartLabel": "Barre empilée à 100 %",
        "description": "Une barre à 100 % découpée en segments proportionnels avec légende, pour comparer les parts d’un tout.",
        "emptyTitle": "Aucune part à répartir",
        "emptyBody": "Aucune part n’a été renvoyée pour cette répartition."
      },
      "slope": {
        "chartLabel": "Graphique de pente",
        "description": "Deux périodes reliées par une ligne par enregistrement, colorée selon que la valeur a augmenté ou baissé.",
        "emptyTitle": "Aucune évolution entre périodes à afficher",
        "emptyBody": "Aucune valeur avant/après n’a été renvoyée à comparer."
      },
      "multiline": {
        "chartLabel": "Graphique multicourbes",
        "description": "Plusieurs séries en courbes superposées avec libellés en fin de courbe, pour comparer les tendances sur la même période.",
        "emptyTitle": "Aucune série à tracer",
        "emptyBody": "Aucune série temporelle ne correspond aux filtres pour cette plage."
      },
      "stream": {
        "chartLabel": "Graphique en flux",
        "description": "Des bandes empilées ondulant autour d’un axe central, montrant comment la composition d’un total évolue dans le temps.",
        "emptyTitle": "Aucun flux à représenter",
        "emptyBody": "Aucune série empilée n’a été renvoyée pour cette plage."
      },
      "forecast": {
        "chartLabel": "Graphique de prévision",
        "nowLabel": "Maintenant",
        "forecastLabel": "Prévision",
        "actualLabel": "Réel",
        "description": "Une courbe d’historique prolongée par une projection en pointillés dans une bande de confiance qui s’élargit, séparée par un repère du moment présent.",
        "emptyTitle": "Aucun historique à projeter",
        "emptyBody": "Aucun point passé n’a été renvoyé pour établir une prévision."
      },
      "anomaly": {
        "chartLabel": "Graphique d’anomalies",
        "description": "Une courbe de valeurs sur sa plage attendue, signalant par des points auréolés ceux qui en sortent.",
        "emptyTitle": "Aucun signal à analyser",
        "emptyBody": "Aucun point n’a été renvoyé pour rechercher des anomalies."
      },
      "candlestick": {
        "chartLabel": "Graphique en chandeliers",
        "livePillLabel": "Actif",
        "description": "Des chandeliers ouverture-haut-bas-clôture colorés selon le sens, avec une ligne de dernier cours en pointillés et une pastille d’activité en option.",
        "emptyTitle": "Aucun chandelier à représenter",
        "emptyBody": "Aucune ligne ouverture-haut-bas-clôture ne correspond à cette plage."
      },
      "bump": {
        "chartLabel": "Graphique de rangs",
        "description": "Des courbes de rang dans le temps montrant comment les concurrents échangent leurs places d’une période à l’autre.",
        "emptyTitle": "Aucun rang à tracer",
        "emptyBody": "Aucun classement d’une période à l’autre n’a été renvoyé."
      },
      "timelineLanes": {
        "chartLabel": "Couloirs chronologiques",
        "laneLabel": "Événements",
        "description": "Des événements datés sous forme de pastilles sur des couloirs horizontaux partageant un même axe temporel.",
        "emptyTitle": "Aucun événement à placer",
        "emptyBody": "Aucun événement ne correspond aux filtres pour cette plage."
      },
      "treemap": {
        "chartLabel": "Carte proportionnelle",
        "otherLabel": "Autres",
        "description": "Une répartition partie-tout sous forme de tuiles carrées dimensionnées par valeur, les petites parts étant regroupées dans une tuile « Autres ».",
        "emptyTitle": "Aucune part à disposer",
        "emptyBody": "Aucune catégorie n’a été renvoyée pour cette répartition."
      },
      "sunburst": {
        "chartLabel": "Rayons de soleil",
        "description": "Une hiérarchie à deux niveaux en anneaux imbriqués — les parents à l’intérieur, leurs enfants à l’extérieur — avec une légende des parents.",
        "emptyTitle": "Aucun anneau à dessiner",
        "emptyBody": "Aucune catégorie groupée n’a été renvoyée à imbriquer."
      },
      "funnel": {
        "chartLabel": "Entonnoir",
        "description": "Des étapes ordonnées qui se rétrécissent, avec un taux de passage par étape et un pied de page indiquant la conversion globale.",
        "emptyTitle": "Aucune étape à représenter",
        "emptyBody": "Aucun décompte d’étape n’a été renvoyé pour cette plage."
      },
      "radialBar": {
        "chartLabel": "Barres radiales",
        "description": "Jusqu’à quatre pourcentages en anneaux de progression concentriques avec une légende à pastilles.",
        "emptyTitle": "Aucun anneau à remplir",
        "emptyBody": "Aucune catégorie ne correspond encore à cette répartition."
      },
      "radar": {
        "chartLabel": "Radar",
        "description": "Plusieurs axes nommés sur un polygone avec une forme remplie par série, sur une superposition de cible en option.",
        "emptyTitle": "Aucun axe à comparer",
        "emptyBody": "Aucune matrice de séries et d’axes n’a été renvoyée."
      },
      "chord": {
        "chartLabel": "Diagramme en cordes",
        "description": "Des flux deux à deux sous forme de rubans entre des nœuds disposés en anneau, l’opacité des rubans reflétant le volume.",
        "emptyTitle": "Aucun flux à relier",
        "emptyBody": "Aucune connexion entre groupes n’a été renvoyée."
      },
      "wordcloud": {
        "chartLabel": "Nuage de mots",
        "description": "Des termes dimensionnés selon leur fréquence et répartis en lignes, pour voir d’un coup d’œil ce qui domine.",
        "emptyTitle": "Aucun terme à afficher",
        "emptyBody": "Aucun terme pondéré ne correspond aux filtres."
      },
      "cohortMatrix": {
        "chartLabel": "Rétention par cohorte",
        "description": "Des lignes de cohortes face à des colonnes de périodes, chaque cellule étant teintée selon la rétention ou le chiffre d’affaires.",
        "regionLabel": "Matrice de cohortes"
      },
      "heatmapCalendar": {
        "chartLabel": "Calendrier d’activité",
        "legendLessLabel": "Moins",
        "legendMoreLabel": "Plus",
        "description": "Une année d’activité quotidienne sous forme de grille semaines × jours teintée selon l’intensité.",
        "regionLabel": "Calendrier d’activité"
      },
      "heatMonth": {
        "chartLabel": "Activité mensuelle",
        "description": "Un mois calendaire sous forme de grille de jours teintée selon la valeur de chaque jour.",
        "regionLabel": "Carte thermique mensuelle"
      },
      "choroplethGrid": {
        "chartLabel": "Répartition régionale",
        "legendLowLabel": "Faible",
        "legendHighLabel": "Élevé",
        "description": "Des valeurs régionales sous forme de carte en tuiles des États-Unis ou de grille compacte, avec une liste de classement des N premiers en option."
      },
      "sankey": {
        "chartLabel": "Flux",
        "description": "Des flux source-cible en couches sous forme de rubans dont l’épaisseur traduit le volume."
      },
      "sparkline": {
        "description": "Une micro-tendance en ligne des valeurs récentes — sans axes ni libellés — pour les cartes d’indicateurs, les cellules de tableau et les lignes de liste."
      },
      "slotStrip": {
        "chartLabel": "Créneaux",
        "slot": "{slot} : {taken} sur {size} pris",
        "slotNoSize": "{slot} : {taken} pris",
        "held": "{held} retenus",
        "paused": "En pause",
        "closedDay": "Fermé",
        "past": "Passé",
        "now": "Maintenant",
        "closed": "Fermé ce jour-là : personne ne peut prendre ces créneaux."
      }
    },
    "feeds": {
      "activityFeed": {
        "description": "Un fil continu de qui a fait quoi sur votre serveur, du plus récent au plus ancien.",
        "emptyTitle": "Aucune activité récente",
        "emptyBody": "Les actions effectuées sur votre serveur apparaîtront ici.",
        "viewAllLabel": "Tout afficher"
      },
      "notificationFeed": {
        "description": "Notifications groupées avec état non lu, filtres et actions intégrées.",
        "emptyTitle": "Aucune notification",
        "emptyBody": "Les nouvelles notifications apparaîtront ici.",
        "allLabel": "Toutes",
        "unreadLabel": "Non lues",
        "mentionsLabel": "Mentions",
        "filterLabel": "Filtre de notifications",
        "markAllReadLabel": "Tout marquer comme lu",
        "todayLabel": "Aujourd’hui",
        "yesterdayLabel": "Hier",
        "earlierLabel": "Plus tôt",
        "dismissLabel": "Fermer",
        "emptyUnreadTitle": "Vous êtes à jour",
        "emptyMentionsTitle": "Aucune mention"
      },
      "realtimeFeed": {
        "description": "Un flux d’événements en direct qui ajoute les nouveaux éléments en tête.",
        "emptyTitle": "En attente d’événements",
        "emptyBody": "Les événements en direct s’afficheront au fur et à mesure.",
        "liveLabel": "Actif",
        "pausedLabel": "En pause",
        "pauseLabel": "Mettre en pause",
        "resumeLabel": "Reprendre"
      },
      "timelineVertical": {
        "description": "Une chronologie verticale d’événements, de versions, d’incidents ou d’étapes d’exécution.",
        "emptyTitle": "Rien pour l’instant",
        "emptyBody": "Les événements apparaîtront sur cette chronologie au fur et à mesure."
      },
      "unreadBadge": {
        "description": "Une pastille de comptage des éléments non lus, synchronisée avec le fil.",
        "unitLabel": "non lus"
      },
      "loadOlderPaginator": {
        "description": "Un bouton de pied de page qui charge les enregistrements plus anciens par lots jusqu'à épuisement du flux.",
        "label": "Charger plus anciens",
        "loadingLabel": "Chargement…",
        "exhaustedLabel": "Rien de plus ancien",
        "ofLabel": "sur"
      },
      "toastStack": {
        "description": "L'hôte des notifications éphémères : de brèves confirmations avec une annulation en option.",
        "undoLabel": "Annuler",
        "dismissLabel": "Fermer",
        "regionLabel": "Notifications"
      }
    },
    "calendar": {
      "calendarMonth": {
        "description": "Une grille mensuelle des événements planifiés avec des puces par jour et la navigation entre les mois.",
        "emptyTitle": "Rien de planifié",
        "emptyBody": "Les événements planifiés apparaîtront dans ce calendrier.",
        "previousLabel": "Mois précédent",
        "nextLabel": "Mois suivant",
        "overflowLabel": "+{count} de plus",
        "today": "Aujourd’hui",
        "newEvent": "Nouvel événement"
      },
      "dayAgenda": {
        "description": "Les événements du jour sélectionné sous forme d'agenda chronologique.",
        "emptyTitle": "Rien de planifié",
        "emptyBody": "Les événements du jour sélectionné apparaîtront ici.",
        "countLabel": "{count, plural, one {{n} événement} other {{n} événements}}"
      },
      "scheduleMatrix": {
        "description": "Une grille de postes par ressource et par jour avec la couverture quotidienne et une légende.",
        "emptyTitle": "Aucun poste planifié",
        "emptyBody": "Les postes attribués apparaîtront dans ce planning.",
        "resourceLabel": "Ressource",
        "coverageLabel": "Couverture",
        "hoursLabel": "{hours}h"
      },
      "capacityBoard": {
        "description": "Des barres d'utilisation par membre avec une répartition par projet et un statut de charge.",
        "emptyTitle": "Aucune donnée de charge",
        "emptyBody": "L'utilisation des membres apparaîtra ici une fois les affectations créées.",
        "status": {
          "overloaded": "Surchargé",
          "balanced": "Équilibré",
          "available": "Disponible"
        },
        "utilizationLabel": "{name} : {util} %",
        "assignmentLabel": "{project} · {hours}h",
        "periodLabel": "h · {period}",
        "period": {
          "week": "semaine",
          "month": "mois"
        }
      },
      "calendarLegendFilter": {
        "description": "Catégories d'événements avec compteur ; cocher filtre le calendrier voisin.",
        "emptyTitle": "Aucune catégorie",
        "emptyBody": "Les catégories d'événements apparaîtront ici dès qu'il y aura des événements.",
        "uncategorizedLabel": "Sans catégorie",
        "listLabel": "Catégories"
      },
      "upcomingEventsList": {
        "description": "Les prochains événements par ordre de date, avec responsable et statut.",
        "emptyTitle": "Rien à venir",
        "emptyBody": "Les événements planifiés apparaîtront ici au fur et à mesure.",
        "listLabel": "Événements à venir"
      },
      "dateRangePicker": {
        "description": "Une plage de dates avec raccourcis, qui filtre le reste de la page.",
        "previousLabel": "Mois précédent",
        "nextLabel": "Mois suivant",
        "summaryLabel": "{n} jours sélectionnés",
        "presets": {
          "7d": "7 derniers jours",
          "30d": "30 derniers jours",
          "90d": "90 derniers jours",
          "mtd": "Mois en cours",
          "qtd": "Trimestre en cours",
          "ytd": "Année en cours"
        }
      },
      "scheduledJobsList": {
        "description": "Rapports et exports récurrents avec fréquence, prochaine exécution et interrupteur.",
        "emptyTitle": "Aucune tâche planifiée",
        "emptyBody": "Les rapports et exports récurrents apparaîtront ici une fois planifiés.",
        "nextRunLabel": "Prochaine exécution",
        "toggleLabel": "Activer la planification",
        "recipientsLabel": "Destinataires",
        "listLabel": "Tâches planifiées"
      }
    },
    "tables": {
      "masterList": {
        "description": "Une liste sélectionnable d’enregistrements qui pilote un volet de détail.",
        "emptyTitle": "Aucun élément",
        "emptyBody": "Les éléments apparaîtront ici une fois créés.",
        "allLabel": "Tous",
        "toggleLabel": "Basculer {title}",
        "progressLabel": "Progression de {title}"
      },
      "logTable": {
        "description": "Un journal d’événements avec recherche, filtre d’erreurs et actions par ligne.",
        "emptyTitle": "Aucune entrée de journal",
        "emptyBody": "Les événements seront enregistrés ici au fur et à mesure.",
        "liveLabel": "Actif",
        "placeholder": "Rechercher dans les journaux…",
        "filterLabel": "Filtre du journal",
        "allLabel": "Tout",
        "errorsLabel": "Erreurs",
        "noMatchesLabel": "Aucune entrée correspondante",
        "todayLabel": "Aujourd’hui",
        "yesterdayLabel": "Hier",
        "action": {
          "retry": "réessayer",
          "download": "télécharger",
          "inspect": "inspecter"
        }
      },
      "cardGallery": {
        "description": "Une galerie responsive de cartes d’entités avec statut et actions rapides.",
        "emptyTitle": "Rien à afficher",
        "emptyBody": "Les éléments apparaîtront ici sous forme de cartes."
      },
      "groupedSummaryTable": {
        "description": "Lignes groupées avec colonnes d’agrégats, détails dépliables et totaux.",
        "emptyTitle": "Aucune donnée de synthèse",
        "emptyBody": "Les totaux groupés apparaîtront ici dès qu’il y aura des données.",
        "groupLabel": "Groupe",
        "totalsLabel": "Total"
      },
      "schemaTree": {
        "description": "Un explorateur de schémas, tables et colonnes avec badges de type et de clé.",
        "emptyTitle": "Aucun schéma analysé",
        "emptyBody": "Connectez une base de données pour explorer son schéma ici.",
        "treeLabel": "Schéma",
        "viewLabel": "vue"
      },
      "toggleMatrix": {
        "description": "Une grille interactive de bascules booléennes pour rôles, règles ou canaux.",
        "emptyTitle": "Aucune matrice configurée",
        "emptyBody": "Les lignes et colonnes apparaîtront ici une fois configurées.",
        "matrixLabel": "Matrice de permissions",
        "rowHeaderLabel": "Permission"
      },
      "sparklineTable": {
        "description": "Lignes de métriques avec micro-courbe, valeur actuelle et pastille d'évolution positive ou négative.",
        "emptyTitle": "Aucune métrique",
        "emptyBody": "Les métriques apparaîtront ici dès qu'il y aura des données à résumer."
      },
      "topMoversList": {
        "description": "Les métriques qui ont le plus évolué, avec un sens jugé favorable ou défavorable.",
        "emptyTitle": "Aucune évolution",
        "emptyBody": "Les métriques qui évoluent le plus apparaîtront ici."
      },
      "rankedEntityList": {
        "description": "Les meilleures entités selon une métrique, avec rang et barre proportionnelle.",
        "emptyTitle": "Aucun classement",
        "emptyBody": "Les meilleures entités apparaîtront ici dès qu'il y aura des données à classer."
      },
      "accordionList": {
        "description": "Lignes dépliables avec badge et panneau de détail, ouverture simple ou multiple.",
        "emptyTitle": "Rien à déplier",
        "emptyBody": "Les entrées apparaîtront ici dès qu'il y en aura."
      },
      "comparisonMatrix": {
        "description": "Une grille comparant les offres, avec une colonne mise en avant.",
        "includedLabel": "Inclus",
        "notIncludedLabel": "Non inclus",
        "promotedLabel": "Recommandé"
      },
      "chipCloud": {
        "description": "Puces à la ligne pour les tables détectées, les variables ou les suggestions.",
        "emptyTitle": "Rien de détecté",
        "emptyBody": "Les tables et variables apparaîtront ici sous forme de puces une fois détectées.",
        "moreLabel": "+{n} de plus"
      },
      "dataGrid": {
        "selectAllLabel": "Sélectionner toutes les lignes",
        "selectRowLabel": "Sélectionner la ligne",
        "sortByLabel": "Trier par {column}",
        "description": "La grille CRUD de référence, avec colonnes triables, sélection de lignes et cellules adaptées au type.",
        "rowActionsLabel": "Actions de ligne"
      },
      "paginationFooter": {
        "emptyLabel": "0 ligne",
        "ofLabel": "sur",
        "pageSizeLabel": "Lignes",
        "a11y": {
          "pageSize": "Lignes par page"
        },
        "prevLabel": "Page précédente",
        "nextLabel": "Page suivante",
        "description": "Un pied de page avec la plage de lignes visible, la pagination précédent/suivant et un sélecteur de taille de page."
      },
      "bulkActionToolbar": {
        "selectedLabel": "sélectionnées",
        "clearLabel": "Effacer la sélection",
        "toolbarLabel": "Actions groupées",
        "description": "Une barre d’outils liée à la sélection, affichant le nombre d’éléments sélectionnés et les actions groupées."
      },
      "miniTable": {
        "viewAllLabel": "Tout afficher",
        "description": "Une liste de lignes compacte pour tableau de bord, avec colonnes mappées et un lien « tout afficher »."
      },
      "revealLabel": "Révéler la valeur",
      "hideLabel": "Masquer la valeur",
      "trueLabel": "vrai",
      "falseLabel": "faux",
      "detailKeyValue": {
        "description": "Les champs d’un enregistrement en lignes libellé/valeur, avec des valeurs adaptées au type."
      },
      "fileDownload": "Télécharger",
      "capacityLeft": {
        "left": "{left} restants",
        "taken": "{taken} sur {size} pris",
        "takenOnly": "{taken} pris"
      },
      "capacityBar": {
        "takenOnly": "{taken} pris",
        "label": "{taken} sur {size} pris, {left} restant(s)",
        "labelHeld": "{taken} sur {size} pris, {held} en attente, {left} restant(s)",
        "ratio": "{taken} / {size}",
        "labelOver": "{taken} sur {size} pris, {over} en trop",
        "labelHeldOver": "{taken} sur {size} pris, {held} en attente, {over} en trop"
      }
    },
    "boards": {
      "kanbanBoard": {
        "description": "Colonnes de statut fixes avec des cartes déplaçables ; faites glisser une carte vers une autre colonne pour changer son statut.",
        "emptyTitle": "Aucune carte pour l'instant",
        "emptyBody": "Les cartes apparaîtront dans leurs colonnes de statut à mesure que des enregistrements sont créés."
      },
      "kanbanSwimlaneGrid": {
        "description": "Une grille couloirs × colonnes ; déplacer une carte réaffecte à la fois son couloir et son statut.",
        "emptyTitle": "Aucun couloir à afficher",
        "emptyBody": "Regroupez les enregistrements par un champ de couloir et un champ de statut pour construire la grille."
      },
      "addCard": "Ajouter une carte",
      "notMoved": "La carte {title} n’a pas été déplacée.",
      "notAdded": "La carte {title} n’a pas été ajoutée.",
      "cardNotAdded": "La carte n’a pas été ajoutée.",
      "dismissNotice": "Fermer",
      "grip": "Glisser pour déplacer la carte",
      "cardActions": "Actions pour {title}",
      "pointsUnit": "pts",
      "laneSummary": "Σ{points} pts · {count}",
      "a11y": {
        "grabbed": "{title} saisie. Utilisez les flèches pour déplacer, Entrée pour déposer, Échap pour annuler.",
        "over": "{title} est au-dessus de {cell}.",
        "moved": "{title} déplacée vers {cell}.",
        "returned": "{title} est revenue à sa position d'origine.",
        "failed": "Impossible de déplacer {title} ; elle est revenue à sa position d'origine.",
        "draggable": "carte déplaçable",
        "openHint": "Entrée saisit cette carte pour la déplacer. Maj+Entrée l’ouvre."
      },
      "boardCard": {
        "description": "Une carte de tableau : étiquette, titre, progression, responsable et échéance.",
        "emptyTitle": "Aucune carte",
        "emptyBody": "Aucun enregistrement n'est encore associé à cette carte."
      },
      "inlineComposeCard": {
        "description": "Ajout rapide qui crée un enregistrement avec les valeurs par défaut de la colonne.",
        "placeholder": "Titre de la carte…",
        "addLabel": "Ajouter",
        "cancelLabel": "Annuler",
        "openLabel": "Ajouter une carte"
      },
      "pctComplete": "{pct} % terminé",
      "noLane": "Aucune",
      "laneCount": "{count, plural, one {# carte} other {# cartes}}",
      "pct": "{pct} %"
    },
    "communication": {
      "conversationInbox": {
        "description": "Une liste sélectionnable de conversations avec compteurs de non-lus, présence et aperçu du dernier message.",
        "emptyTitle": "Aucune conversation",
        "emptyBody": "Les conversations apparaîtront ici à mesure que des messages arrivent.",
        "noMatchesTitle": "Aucune conversation correspondante",
        "searchLabel": "Rechercher dans les conversations",
        "searchPlaceholder": "Rechercher dans les conversations…"
      },
      "chatThread": {
        "description": "Bulles de messages groupées par auteur et par jour, avec pièces jointes et champ de saisie.",
        "emptyTitle": "Aucun message pour l'instant",
        "emptyBody": "Les messages de cette conversation apparaîtront ici.",
        "composerPlaceholder": "Écrire un message…",
        "sendLabel": "Envoyer",
        "attachLabel": "Ajouter une pièce jointe",
        "typingLabel": "en train d'écrire…",
        "composerLabel": "Message",
        "transcriptLabel": "Conversation"
      },
      "aiChatPanel": {
        "description": "Un panneau d'assistant pour poser des questions sur votre schéma et vos données.",
        "emptyTitle": "Posez une question sur vos données",
        "emptyBody": "Posez une question sur votre schéma, vos tables ou vos métriques pour commencer.",
        "composerPlaceholder": "Poser une question…",
        "sendLabel": "Envoyer",
        "pendingLabel": "Réflexion…",
        "configureTitle": "Aucun fournisseur d'IA configuré",
        "configureBody": "Ajoutez une clé Anthropic ou OpenAI — ou pointez Adminium vers votre propre point de terminaison — pour poser des questions sur votre schéma.",
        "configureCtaLabel": "Configurer un fournisseur",
        "assistantLabel": "Assistant",
        "composerLabel": "Poser une question",
        "transcriptLabel": "Transcription de l’assistant"
      },
      "typingIndicator": {
        "description": "Un avatar et une ligne en italique « en train d’écrire… », liée à un booléen actif par conversation.",
        "label": "en train d’écrire…",
        "emptyTitle": "Aucune saisie en cours",
        "emptyBody": "L’état de saisie apparaîtra ici dès que la conversation sera active."
      },
      "callWidget": {
        "description": "Un appel entrant, audio ou vidéo : avatar de l’appelant, état de l’appel et actions pour accepter ou refuser.",
        "voiceLabel": "Appel audio",
        "videoLabel": "Appel vidéo",
        "ringingLabel": "Sonnerie…",
        "connectingLabel": "Connexion…",
        "activeLabel": "En communication",
        "endedLabel": "Appel terminé",
        "acceptLabel": "Accepter",
        "declineLabel": "Refuser",
        "endLabel": "Raccrocher",
        "emptyTitle": "Aucun appel en cours",
        "emptyBody": "Un appel entrant apparaîtra ici."
      }
    },
    "geo": {
      "mapBubble": {
        "description": "Une carte dont les marqueurs circulaires sont dimensionnés selon la métrique choisie, accompagnée d’un classement des principaux lieux.",
        "emptyTitle": "Aucun lieu",
        "emptyBody": "Les lignes comportant une latitude et une longitude apparaissent ici sous forme de marqueurs.",
        "mapUnavailableLabel": "La carte n’a pas pu être jointe. Voici la liste.",
        "regionsLabel": "Principales régions",
        "metricLabel": "Métrique",
        "mapsOffLabel": "Les cartes sont désactivées. Voici la liste.",
        "mapsOffLink": "Ouvrir Paramètres → Cartes",
        "mapLabel": "Carte",
        "zoomIn": "Zoom avant",
        "zoomOut": "Zoom arrière",
        "byTown": "par ville",
        "pinMoveHint": "Faites glisser jusqu’à l’endroit exact. Au clavier : Entrée saisit le repère, les touches fléchées le déplacent, Entrée garde l’endroit et Échap le remet en place.",
        "sharedTown": "{count, plural, one {# lieu n’est connu} other {# lieux ne sont connus}} que par cette ville",
        "stopsLabel": "Arrêts",
        "placesLabel": "Lieux",
        "areasLabel": "Zones",
        "legAbout": "environ {distance} depuis l’arrêt précédent",
        "legExact": "{distance} depuis l’arrêt précédent",
        "legUnknown": "distance depuis l’arrêt précédent inconnue",
        "legSameTown": "les deux arrêts sont épinglés sur la ville ; placez-les pour mesurer",
        "openInMaps": "Ouvrir dans mon appli de cartes",
        "openOnMapsSite": "Ouvrir sur OpenStreetMap (nouvel onglet)",
        "legDrive": "{duration} de route",
        "totalAbout": "Trajet entier : environ {distance}",
        "totalExact": "Trajet entier : {distance}",
        "tryAgain": "Réessayer",
        "saidTrying": "Nouvel essai de chargement de la carte.",
        "routeUnavailable": "Le trajet entre les arrêts n’a pas pu être calculé : les distances sont inconnues.",
        "placingHint": "Cliquez sur la carte là où se trouve {name}. Au clavier : placez le focus sur la carte, déplacez-la avec les flèches, puis appuyez sur Entrée pour mettre {name} sous la croix.",
        "placeAtMiddle": "Placer au centre de la carte",
        "placingStop": "Arrêter le placement",
        "saidPlaced": "{name} placé à {position}.",
        "saidPlaceRefused": "{name} n’a pas été placé.",
        "cornerLabel": "Sommet {number}",
        "areaChangeHint": "Faites glisser un sommet pour le déplacer. Choisissez un sommet pour le retirer ou en ajouter un après lui.",
        "areaDrawHint": "Cliquez sur la carte pour ajouter les sommets de la zone, puis fermez la forme.",
        "areaAddCornerHere": "Ajouter un sommet au centre de la carte",
        "areaClose": "Fermer la forme",
        "areaInsertCorner": "Ajouter un sommet après celui-ci",
        "areaRemoveCorner": "Retirer ce sommet",
        "areaRestart": "Recommencer",
        "areaDone": "Terminé",
        "areaPickHint": "Choisissez une zone sur la carte ou dans la liste pour la modifier.",
        "areaNew": "Dessiner une nouvelle zone",
        "areaChange": "Modifier",
        "areaUnnamed": "Zone {number}",
        "areaPoints": "{count, plural, one {# point} other {# points}}",
        "areaPiecesHint": "Cette zone a un trou ou plusieurs parties. Ils restent tels quels pendant que vous modifiez ce contour. « Recommencer » remplace toute la zone par une seule nouvelle forme.",
        "listMore": "et {count, plural, one {# autre} other {# autres}}",
        "saidCornerAdded": "Sommet ajouté. {count, plural, one {# sommet} other {# sommets}}.",
        "saidShapeClosed": "Forme fermée.",
        "saidPinKept": "Repère gardé à {position}.",
        "saidPinPicked": "Repère saisi. Déplacez-le avec les touches fléchées, puis appuyez sur Entrée pour garder l’endroit ou sur Échap pour le remettre en place.",
        "saidPinBack": "Le repère est revenu à sa place.",
        "saidPinRefused": "Le nouvel endroit n’a pas été gardé. Le repère est revenu à sa place."
      },
      "mapChoroplethGrid": {
        "description": "Des tuiles de régions teintées selon la valeur — pour les tables comportant des codes de région mais pas de coordonnées.",
        "emptyTitle": "Aucune région",
        "emptyBody": "Les lignes comportant un code de région et une valeur numérique apparaissent ici sous forme de tuiles teintées.",
        "legendLowLabel": "Faible",
        "legendHighLabel": "Élevé",
        "chartLabel": "Répartition régionale"
      },
      "place": {
        "pinName": "Ce lieu",
        "placeholder": "Saisissez une ville, ou collez des coordonnées ou un lien de carte",
        "searching": "Recherche…",
        "noTown": "Aucune ville de ce nom. Essayez une autre orthographe, ou collez des coordonnées.",
        "searchFailed": "La liste des villes n’a pas pu être interrogée pour l’instant. Réessayez, ou collez des coordonnées.",
        "whereIAm": "Là où je suis",
        "byTown": "Par ville : {name}",
        "exact": "Endroit exact : {position}",
        "exactNamed": "Endroit exact : {name} ({position})",
        "pending": "Lu à l’enregistrement : {text}",
        "none": "Pas encore de lieu",
        "clear": "Effacer",
        "whereError": "Cet appareil n’a pas indiqué où il se trouve. Vérifiez que le navigateur peut utiliser votre position.",
        "issue": {
          "unreadable": "Ceci n’a pas pu être lu comme un lieu. Choisissez une ville dans la liste, ou collez des coordonnées telles que 30.0444, 31.2357.",
          "shortLink": "Un lien court ne dit pas où il mène, et il n’est pas suivi. Ouvrez-le, puis collez le lien complet ou les coordonnées.",
          "outOfRange": "Ces coordonnées ne sont pas sur la carte. La latitude va de -90 à 90, la longitude de -180 à 180.",
          "unknown": "Cette ville n’est plus dans la liste. Choisissez-la de nouveau."
        }
      },
      "area": {
        "points": "Zone · {count, plural, one {# point} other {# points}}",
        "unreadable": "La valeur enregistrée n’est pas une zone. Dessinez-en une pour la remplacer.",
        "none": "Pas encore de zone",
        "clear": "Effacer",
        "mapsOff": "Une zone se dessine sur la carte, et les cartes sont désactivées. La zone enregistrée est conservée telle quelle.",
        "issue": {
          "unreadable": "Ceci n’a pas pu être lu comme une zone. Dessinez-la de nouveau.",
          "tooLarge": "Cette zone a trop de points. Dessinez-la avec moins de points."
        }
      }
    },
    "domain": {
      "orgChart": {
        "description": "L'arbre hiérarchique construit à partir de la référence au responsable d'une table de personnes, avec branches repliables.",
        "emptyTitle": "Aucune structure hiérarchique",
        "emptyBody": "L'organigramme apparaît dès que les lignes de personnes référencent un responsable.",
        "reportsLabel": "Rattachements · {count}",
        "a11yLabel": "Organigramme"
      },
      "ganttChart": {
        "description": "Barres de tâches sur un axe temporel, groupées par phase, avec avancement, jalons et repère du jour.",
        "emptyTitle": "Rien de planifié",
        "emptyBody": "Les tâches apparaissent ici dès qu'elles ont une date de début et de fin.",
        "ungroupedLabel": "Tâches",
        "stats": {
          "tasks": "Tâches au total",
          "onTrack": "Dans les temps",
          "atRisk": "À risque",
          "milestones": "Jalons"
        },
        "zoom": "Échelle du planning",
        "weeks": "Semaines",
        "months": "Mois",
        "taskColumn": "Tâche",
        "taskCount": "{count, plural, one {# tâche} other {# tâches}}",
        "today": "Aujourd’hui"
      },
      "documentCanvas": {
        "description": "Un canevas de document au style papier — facture, rapport ou e-mail — dont les blocs peuvent être sélectionnés, réordonnés et supprimés.",
        "emptyTitle": "Ce document est vide",
        "emptyBody": "Ajoutez un bloc depuis la palette pour commencer à composer le document.",
        "addBlockLabel": "Ajouter un bloc",
        "removeBlockLabel": "Supprimer le bloc",
        "moveUpLabel": "Déplacer le bloc vers le haut",
        "moveDownLabel": "Déplacer le bloc vers le bas",
        "blockListLabel": "Blocs du document",
        "billedToLabel": "Facturé à",
        "issuedLabel": "Émis le",
        "dueLabel": "Échéance",
        "noDocumentTitle": "Aucun document pour l’instant",
        "noDocumentBody": "Choisissez un modèle de départ ou ajoutez un bloc pour commencer."
      },
      "blockTotalsSummary": {
        "description": "Les totaux du document — sous-total, remise, taxe et total dû, recalculés à partir des lignes.",
        "emptyTitle": "Pas encore de totaux",
        "emptyBody": "Les totaux apparaissent dès que le document comporte des lignes.",
        "subtotalLabel": "Sous-total",
        "discountLabel": "Remise",
        "taxLabel": "Taxe",
        "totalLabel": "Total dû"
      },
      "blockLineItems": {
        "description": "Lignes modifiables de description, quantité et tarif qui alimentent les totaux du document.",
        "emptyTitle": "Aucune ligne",
        "emptyBody": "Ajoutez une ligne pour facturer une prestation sur ce document.",
        "descHeader": "Description",
        "qtyHeader": "Qté",
        "rateHeader": "Tarif",
        "amountHeader": "Montant"
      },
      "blockKpiRow": {
        "description": "Une rangée de tuiles de statistiques dont la variation est colorée selon son signe.",
        "emptyTitle": "Aucun indicateur",
        "emptyBody": "Les indicateurs apparaissent ici dès que le rapport contient des chiffres."
      },
      "blockBarChart": {
        "description": "Un mini-graphique à barres dans la couleur du document, dimensionné pour un bloc.",
        "emptyTitle": "Aucune donnée à représenter",
        "emptyBody": "Les barres apparaissent dès que le rapport contient une série.",
        "a11yLabel": "Graphique à barres"
      },
      "blockLineChart": {
        "description": "Un mini-graphique en courbe avec aire remplie facultative, dimensionné pour un bloc.",
        "emptyTitle": "Aucune donnée à représenter",
        "emptyBody": "La courbe apparaît dès que le rapport contient une série.",
        "a11yLabel": "Graphique en courbes"
      },
      "blockTwoColTable": {
        "description": "Un tableau à deux colonnes avec une ligne d'en-tête stylisée et une colonne de valeurs en chasse fixe.",
        "emptyTitle": "Aucune ligne",
        "emptyBody": "Les lignes apparaissent ici dès que le rapport contient des valeurs."
      },
      "blockTaxBreakdown": {
        "description": "Lignes de taxe avec libellé, taux et montant, appliquées au sous-total du document.",
        "emptyTitle": "Aucune ligne de taxe",
        "emptyBody": "Les lignes de taxe apparaissent dès que le document comporte des taux."
      },
      "blockMultiCurrency": {
        "description": "Le total du document converti par devise aux taux indiqués.",
        "emptyTitle": "Aucune conversion",
        "emptyBody": "Les conversions apparaissent dès que le document indique des taux de change.",
        "footnote": "Les taux sont indicatifs et peuvent différer au règlement."
      },
      "blockPaymentHistory": {
        "description": "Paiements passés avec date, moyen masqué, montant et pastille de statut.",
        "emptyTitle": "Aucun paiement",
        "emptyBody": "Les paiements liés à ce document apparaissent ici."
      },
      "blockDiscountCodes": {
        "description": "Codes de remise appliqués avec leur libellé et le montant crédité.",
        "emptyTitle": "Aucune remise appliquée",
        "emptyBody": "Les codes de remise appliqués à ce document apparaissent ici."
      },
      "blockLoyaltyBanner": {
        "description": "Une bannière de fidélité avec le solde de points, le niveau et les points gagnés sur cette commande.",
        "emptyTitle": "Aucun solde de fidélité",
        "emptyBody": "La bannière de fidélité apparaît dès que le client dispose de points.",
        "balanceLabel": "{balance} pts · {tier}",
        "earnedLabel": "+{earned} gagnés sur cette commande"
      },
      "blockRecurringBanner": {
        "description": "Une bannière annonçant la fréquence de facturation, la prochaine échéance et les cycles restants.",
        "emptyTitle": "Non récurrent",
        "emptyBody": "Cette bannière apparaît dès que le document suit un échéancier récurrent.",
        "template": "Récurrent — {freq} · Prochain le {next} · {count} cycles"
      },
      "blockQrPay": {
        "description": "Une tuile à scanner pour payer, avec légende et montant dû.",
        "emptyTitle": "Rien à payer",
        "emptyBody": "Le code de paiement apparaît dès que le document comporte un montant dû.",
        "amountLabel": "Montant dû"
      },
      "blockDeliveryStepper": {
        "description": "Étapes de livraison horizontales marquées comme faites, en cours ou à venir.",
        "emptyTitle": "Aucune étape de livraison",
        "emptyBody": "Les étapes apparaissent dès que la commande a un parcours de livraison."
      },
      "blockSignature": {
        "description": "Lignes de signature pour un nom et une fonction, avec la date de signature.",
        "emptyTitle": "Aucune signature",
        "emptyBody": "Les lignes de signature apparaissent dès que le document désigne un signataire.",
        "namePlaceholder": "Nom complet",
        "titlePlaceholder": "Fonction",
        "dateLabel": "Date",
        "nameInputLabel": "Nom du signataire"
      },
      "blockTermsCheckbox": {
        "description": "Une case pour les conditions, avec libellé modifiable.",
        "defaultLabel": "J'accepte les conditions générales"
      },
      "blockApproval": {
        "description": "Une carte d'approbateur avec pastille teintée selon le statut et actions facultatives d'approbation ou de rejet.",
        "emptyTitle": "Aucun approbateur",
        "emptyBody": "La carte d'approbation apparaît dès que le document désigne un approbateur.",
        "approveLabel": "Approuver",
        "rejectLabel": "Rejeter",
        "pendingLabel": "En attente",
        "approvedLabel": "Approuvé",
        "rejectedLabel": "Rejeté"
      },
      "blockAttachments": {
        "description": "Fichiers joints avec leur nom et leur taille.",
        "emptyTitle": "Aucune pièce jointe",
        "emptyBody": "Les fichiers joints à ce document apparaissent ici."
      },
      "blockLateFees": {
        "description": "Un encadré d'avertissement indiquant les pénalités de retard et le délai de grâce.",
        "emptyTitle": "Aucune pénalité de retard",
        "emptyBody": "Cet encadré apparaît dès que le document définit une pénalité de retard.",
        "template": "Une pénalité de retard de {rate} s'applique après {days} jours."
      },
      "blockImagePlaceholder": {
        "description": "Un cadre en pointillés tenant lieu d'image, avec une légende.",
        "emptyTitle": "Aucune image",
        "emptyBody": "Le cadre apparaît dès que le bloc comporte une légende."
      },
      "blockContact": {
        "description": "Lignes de contact pour un nom, une adresse e-mail et un numéro de téléphone.",
        "emptyTitle": "Aucun contact",
        "emptyBody": "Les coordonnées apparaissent dès que le document désigne un contact."
      },
      "blockHighlightBox": {
        "description": "Un encadré associant un libellé à une grande valeur en chasse fixe.",
        "emptyTitle": "Rien à mettre en avant",
        "emptyBody": "L'encadré apparaît dès que le bloc comporte une valeur."
      },
      "starterTemplatePicker": {
        "description": "Une grille de modèles prédéfinis avec vignettes générées ; en choisir un initialise un document complet.",
        "emptyTitle": "Aucun modèle",
        "emptyBody": "Définissez des modèles dans la configuration ou liez une table de modèles.",
        "blankLabel": "Vierge",
        "kicker": {
          "invoice": "Facture",
          "report": "Rapport",
          "email": "E-mail"
        }
      },
      "sloMonitorCard": {
        "description": "Carte SLA par service avec statut, disponibilité par rapport à la cible, bande de disponibilité quotidienne, budget d'erreur et latence p95.",
        "emptyTitle": "Aucun moniteur",
        "emptyBody": "Liez une table de moniteurs avec une colonne de statut et de disponibilité.",
        "targetLabel": "Cible",
        "budgetLabel": "Budget d’erreur",
        "latencyLabel": "Latence p95",
        "status": {
          "operational": "Opérationnel",
          "degraded": "Dégradé",
          "down": "Hors service",
          "unknown": "Inconnu"
        }
      },
      "uptimeSegmentBar": {
        "description": "Bandes journalières de type page de statut, colorées selon le statut du jour, avec bascule 30/90 jours.",
        "emptyTitle": "Aucun historique de disponibilité",
        "emptyBody": "Les lignes de statut quotidien apparaissent ici sous forme de bande.",
        "daysAgoLabel": "Il y a {days} jours",
        "todayLabel": "Aujourd’hui",
        "uptimeLabel": "de disponibilité",
        "period30Label": "30 j",
        "period90Label": "90 j",
        "status": {
          "operational": "Opérationnel",
          "degraded": "Dégradé",
          "down": "Hors service",
          "unknown": "Aucune donnée"
        }
      },
      "experimentVariantCompare": {
        "description": "Barres de conversion par variante avec le gain face au témoin et un indicateur de significativité.",
        "emptyTitle": "Aucune variante",
        "emptyBody": "Liez une table de variantes d'expérience avec des chiffres de conversion.",
        "controlLabel": "TÉMOIN",
        "winnerLabel": "GAGNANTE",
        "significanceLabel": "Confiance",
        "verdictSignificantLabel": "Statistiquement significatif — vous pouvez conclure.",
        "verdictInconclusiveLabel": "Pas encore significatif — laissez le test se poursuivre.",
        "countsLabel": "{users} participants · {conversions} conversions"
      },
      "creditCardTile": {
        "description": "Un moyen de paiement enregistré sous forme de carte de marque avec numéro masqué, titulaire et expiration.",
        "emptyTitle": "Aucun moyen de paiement",
        "emptyBody": "Ajoutez une carte pour la voir ici.",
        "defaultLabel": "Par défaut",
        "setDefaultLabel": "Définir par défaut",
        "manageLabel": "Gérer",
        "addLabel": "Ajouter un moyen de paiement",
        "expiresLabel": "Expire le"
      },
      "planPricingCards": {
        "description": "Paliers tarifaires avec bascule mensuel/annuel, listes de fonctionnalités et une offre mise en avant.",
        "emptyTitle": "Aucune offre",
        "emptyBody": "Liez une table d'offres avec un nom et un prix mensuel.",
        "monthlyLabel": "Mensuel",
        "annualLabel": "Annuel",
        "popularLabel": "POPULAIRE",
        "perMonthLabel": "/ mois",
        "billedAnnuallyLabel": "Facturé {total} par an",
        "currentLabel": "Offre actuelle",
        "ctaLabel": "Choisir cette offre"
      },
      "apiKeysPanel": {
        "description": "Clés d'API avec badges d'environnement, valeurs masquées, portées, dernière utilisation et actions de copie, de renouvellement et de révocation.",
        "emptyTitle": "Aucune clé d'API",
        "emptyBody": "Créez une clé pour commencer à appeler l'API.",
        "revealedTitle": "Clé créée",
        "revealedBody": "Copiez-la maintenant — elle ne sera plus jamais affichée.",
        "copyLabel": "Copier",
        "copiedLabel": "Copié",
        "revealLabel": "Révéler la clé",
        "hideLabel": "Masquer la clé",
        "rollLabel": "Renouveler la clé",
        "revokeLabel": "Révoquer la clé",
        "neverUsedLabel": "Jamais utilisée",
        "lastUsedLabel": "Dernière utilisation {since}"
      },
      "apiPlayground": {
        "description": "Un compositeur de requête avec paramètres et volet de réponse. Il compose seulement et n'envoie jamais de vraie requête.",
        "emptyTitle": "Aucun point de terminaison sélectionné",
        "emptyBody": "Choisissez un point de terminaison pour composer une requête.",
        "sendLabel": "Envoyer",
        "requestLabel": "Requête",
        "responseLabel": "Réponse",
        "paramsLabel": "Paramètres",
        "responsePlaceholder": "Envoyez la requête pour voir la réponse."
      },
      "codeSnippetBlock": {
        "description": "Un extrait de code copiable avec une puce de langage et des onglets optionnels par langage.",
        "emptyTitle": "Aucun extrait",
        "emptyBody": "Liez une colonne de code ou définissez un extrait statique dans la configuration.",
        "copyLabel": "Copier",
        "copiedLabel": "Copié"
      },
      "webhookEndpointsList": {
        "description": "Points de terminaison webhook avec leur événement, URL cible, dernier déclenchement et interrupteur d'activation.",
        "emptyTitle": "Aucun point de terminaison",
        "emptyBody": "Ajoutez un point de terminaison webhook pour recevoir les événements de table.",
        "neverFiredLabel": "Jamais déclenché",
        "lastFiredLabel": "Dernier déclenchement {since}"
      },
      "resourceApiCard": {
        "description": "La surface d'API générée d'une table : nombre de lignes, badge de sécurité, puces de méthode et volume de requêtes.",
        "emptyTitle": "Aucune ressource",
        "emptyBody": "Liez une table pour afficher sa surface d'API générée.",
        "rlsLabel": "RLS",
        "publicLabel": "Public",
        "rowsLabel": "lignes",
        "perDayLabel": "{count}/jour"
      },
      "liveTimer": {
        "description": "Un chronomètre démarrer/arrêter pour une tâche ; l'arrêter enregistre une entrée de temps.",
        "emptyTitle": "Aucun chronomètre",
        "emptyBody": "Liez une ligne d'entrée de temps avec une tâche et une colonne de durée.",
        "startLabel": "Démarrer",
        "stopLabel": "Arrêter",
        "taskPlaceholder": "Tâche sans titre"
      },
      "syncStatusCard": {
        "description": "Identité de la connexion, latence, lignes synchronisées et planning de synchronisation, avec une action de synchronisation immédiate.",
        "emptyTitle": "Aucune connexion",
        "emptyBody": "Liez une ligne de connexion pour afficher son état de synchronisation.",
        "connectedLabel": "Connectée",
        "disconnectedLabel": "Déconnectée",
        "rowsSyncedLabel": "Lignes synchronisées",
        "tablesLabel": "Tables",
        "lastSyncLabel": "Dernière synchronisation",
        "nextSyncLabel": "Prochaine synchronisation",
        "syncingLabel": "Synchronisation…",
        "syncActionLabel": "Synchroniser maintenant"
      },
      "ipAllowlistCard": {
        "description": "Adresses IP de sortie fixes à autoriser dans un pare-feu, chacune avec un bouton de copie.",
        "emptyTitle": "Aucune IP de sortie",
        "emptyBody": "Les adresses de sortie apparaissent ici une fois la connexion provisionnée.",
        "copyLabel": "Copier",
        "copiedLabel": "Copié"
      },
      "onboardingChecklist": {
        "description": "Étapes de configuration avec estimations de durée et actions, au-dessus d'un anneau et d'une barre de progression recalculés en direct.",
        "emptyTitle": "Rien à configurer",
        "emptyBody": "Ajoutez des étapes d'intégration dans la configuration ou liez une table d'étapes.",
        "progressLabel": "{done} sur {total} terminées",
        "celebrateTitle": "Tout est terminé"
      },
      "testimonialCard": {
        "description": "Une citation client avec avatar et attribution.",
        "emptyTitle": "Aucun témoignage",
        "emptyBody": "Liez une ligne de citation pour afficher un témoignage client."
      },
      "trustBadges": {
        "description": "Une ligne d'affirmations de conformité et de confiance séparées par des points.",
        "emptyTitle": "Aucun badge",
        "emptyBody": "Ajoutez des affirmations de conformité dans la configuration ou liez une table de badges."
      },
      "policyList": {
        "description": "Politiques de sécurité au niveau des lignes par table, avec leur commande, leur rôle et un interrupteur d'activation.",
        "emptyTitle": "Aucune politique",
        "emptyBody": "Cette table n'a pas encore de politiques de sécurité au niveau des lignes."
      },
      "blockEmailHeading": {
        "emptyTitle": "Aucun titre",
        "emptyBody": "Ajoutez le texte du titre de cet e-mail."
      },
      "blockEmailText": {
        "emptyTitle": "Aucun texte",
        "emptyBody": "Ajoutez un paragraphe à cet e-mail."
      },
      "blockEmailButton": {
        "emptyTitle": "Bouton incomplet",
        "emptyBody": "Un bouton doit avoir un texte et un lien pour être envoyé."
      },
      "blockEmailSpacer": {
        "label": "Espace de {size} px"
      },
      "blockEmailFooter": {
        "emptyTitle": "Aucun pied de page",
        "emptyBody": "Mentions légales, adresse et lien de désabonnement."
      },
      "visitorTiles": {
        "description": "Ce que les visiteurs ont fait sur la période de la page, en une carte : vues, visiteurs, formulaires envoyés et vues de produits.",
        "views": "Vues",
        "visitors": "Visiteurs",
        "formsSent": "Formulaires envoyés",
        "productViews": "Vues de produits",
        "about": "Environ",
        "estimateLabel": "Pourquoi une estimation",
        "estimateTitle": "Une estimation",
        "estimateBody": "Les visiteurs différents sont comptés une fois par jour, sans cookie : ce nombre est proche mais pas exact. Une personne qui revient un autre jour compte de nouveau ce jour-là.",
        "none": "Aucune visite pour l’instant",
        "leftOut": "Les vues de produits sur des lignes dont vous ne lisez qu’une partie sont omises."
      }
    },
    "media": {
      "fileBrowser": {
        "description": "Parcourez fichiers et dossiers sous forme de grille ou de liste, avec fil d'Ariane, icônes de type et favoris.",
        "emptyTitle": "Ce dossier est vide",
        "emptyBody": "Téléversez des fichiers ou créez un dossier pour commencer."
      },
      "uploadDropzone": {
        "description": "Une cible glisser-déposer pour téléverser des fichiers, avec contraintes de format et de taille.",
        "dropTitle": "Déposez les fichiers à téléverser",
        "browsePrefix": "ou",
        "browseLabel": "parcourir"
      },
      "uploadProgressList": {
        "description": "Lignes par fichier avec barre de progression et statut ; pilote aussi les tâches de la file d'export.",
        "emptyTitle": "Aucun téléversement en cours",
        "emptyBody": "Les fichiers que vous téléversez afficheront ici leur progression."
      },
      "attachmentList": {
        "description": "Fichiers conservés avec une fiche, avec icônes de type, tailles et actions de téléchargement ou de suppression.",
        "emptyTitle": "Aucun fichier",
        "emptyBody": "Les fichiers conservés avec cette fiche apparaissent ici."
      },
      "imageBoard": {
        "description": "Une grille de moodboard avec emplacements d'images et légendes, pour les tables contenant des URL d'images.",
        "emptyTitle": "Aucune image pour l'instant",
        "emptyBody": "Les images de référence apparaîtront sur ce tableau.",
        "placeholder": "Déposez une référence"
      },
      "linkList": {
        "description": "Liens de référence avec titres et URL, ouverts dans un nouvel onglet.",
        "emptyTitle": "Aucun lien pour l'instant",
        "emptyBody": "Les liens de référence apparaîtront ici."
      },
      "root": "Fichiers",
      "breadcrumb": "Fil d'Ariane",
      "gridView": "Vue en grille",
      "listView": "Vue en liste",
      "nameHeader": "Nom",
      "sizeHeader": "Taille",
      "modifiedHeader": "Modifié",
      "star": "Favori",
      "items": "éléments",
      "done": "Terminé",
      "failed": "Échec",
      "queued": "En file d'attente",
      "retry": "Réessayer",
      "download": "Télécharger",
      "cancel": "Annuler",
      "delete": "Supprimer",
      "remove": "Retirer",
      "addImage": "Ajouter une image",
      "caption": "Légende",
      "addLink": "Ajouter un lien",
      "linkTitlePlaceholder": "Titre",
      "linkUrlPlaceholder": "https://…",
      "add": "Ajouter"
    },
    "forms": {
      "modalWizard": {
        "description": "Un formulaire de création en modale avec confirmation — le flux « nouvel enregistrement » standard.",
        "trigger": "Créer",
        "submit": "Créer",
        "cancel": "Annuler",
        "done": "Terminé",
        "successTitle": "Enregistrement créé",
        "successBody": "L’enregistrement a été sauvegardé.",
        "required": "Ce champ est obligatoire.",
        "titleLabel": "Créer un enregistrement",
        "closeLabel": "Fermer"
      },
      "drawerForm": {
        "description": "Un panneau latéral de création ou d’édition pour les enregistrements à nombreux champs.",
        "trigger": "Nouveau",
        "submit": "Enregistrer",
        "cancel": "Annuler",
        "titleLabel": "Nouvel enregistrement",
        "closeLabel": "Fermer"
      },
      "stepper": {
        "description": "Un indicateur d’étapes montrant l’avancement d’un parcours en plusieurs étapes.",
        "a11yLabel": "Progression"
      },
      "progressBar": {
        "description": "Une barre de progression déterminée avec pourcentage.",
        "label": "Progression"
      },
      "otpInput": {
        "description": "Un champ de saisie de code à usage unique.",
        "label": "Code à usage unique"
      },
      "chipInput": {
        "description": "Une saisie de tags : puces supprimables et texte libre validé par Entrée.",
        "remove": "Supprimer",
        "placeholder": "Saisir puis appuyer sur Entrée…"
      },
      "segmentedControl": {
        "description": "Un sélecteur unique pour périodes, environnements et filtres.",
        "a11yLabel": "Choisir une option"
      },
      "filterChipBar": {
        "description": "Des puces de filtre avec compteurs calculés en direct sur la liste filtrée.",
        "all": "Tout",
        "a11yLabel": "Filtrer",
        "meta": "{shown} sur {total}"
      },
      "toggleSwitchList": {
        "description": "Une liste de réglages, chacun avec un interrupteur.",
        "save": "Enregistrer",
        "dirty": "Vous avez des modifications non enregistrées",
        "emptyTitle": "Aucun réglage",
        "emptyBody": "Les réglages apparaîtront ici une fois configurés."
      },
      "optionCards": {
        "description": "Une grille de cartes à choix unique pour sources, modèles et forfaits.",
        "a11yLabel": "Choisir une option"
      },
      "ruleBuilder": {
        "description": "Un éditeur de conditions dont les règles deviennent un filtre — l’éditeur de segments.",
        "add": "Ajouter une condition",
        "remove": "Supprimer la condition",
        "all": "TOUTES",
        "any": "AU MOINS UNE",
        "field": "Champ",
        "operator": "Opérateur",
        "value": "Valeur",
        "valuePlaceholder": "Valeur…",
        "emptyBody": "Aucune condition — ajoutez-en une pour définir ce segment.",
        "op": {
          "eq": "est",
          "neq": "n’est pas",
          "gt": "est supérieur à",
          "gte": "est supérieur ou égal à",
          "lt": "est inférieur à",
          "lte": "est inférieur ou égal à",
          "contains": "contient",
          "not-contains": "ne contient pas",
          "starts-with": "commence par",
          "in": "fait partie de",
          "before": "est avant",
          "after": "est après",
          "is-null": "est vide",
          "is-not-null": "n’est pas vide"
        }
      },
      "flowBuilder": {
        "description": "Un canevas vertical de workflow : étapes déclencheur, condition et action.",
        "add": "Ajouter une étape",
        "remove": "Supprimer l’étape",
        "paletteTitle": "Ajouter une étape",
        "stats": "{runs} exécutions · {rate} % de réussite",
        "emptyBody": "Aucune étape — ajoutez un déclencheur pour démarrer ce workflow."
      },
      "connectionStringField": {
        "description": "Un champ de chaîne de connexion qui détecte le moteur de base de données à la saisie.",
        "label": "Chaîne de connexion",
        "helper": "postgres://user:motdepasse@hote:5432/base — mysql:// et sqlite: fonctionnent aussi.",
        "quickFill": "Remplissage rapide :",
        "host": "Hôte : {host}",
        "invalidScheme": "Schéma de chaîne de connexion non reconnu.",
        "incomplete": "Ajoutez un hôte et une base à la chaîne de connexion."
      },
      "tableInclusionChecklist": {
        "description": "Les tables à inclure, avec le nombre de lignes et les alertes de données personnelles.",
        "pii": "DCP",
        "highVolume": "volume élevé",
        "a11yLabel": "Tables à inclure",
        "emptyTitle": "Aucune table trouvée",
        "emptyBody": "Connectez une base de données et ses tables apparaîtront ici."
      },
      "columnMappingTable": {
        "description": "Associe les colonnes d’un fichier importé aux champs d’une table.",
        "skip": "Ne pas importer",
        "sourceHeader": "Colonne source",
        "sampleHeader": "Exemple",
        "targetHeader": "Champ cible",
        "emptyTitle": "Aucune colonne à associer",
        "emptyBody": "Importez un fichier et ses colonnes apparaîtront ici."
      },
      "validationIssuesList": {
        "description": "Problèmes d’import et de validation, du plus grave au moins grave, avec le nombre de lignes.",
        "emptyTitle": "Aucun problème détecté",
        "emptyBody": "Tout est en ordre — vous pouvez importer."
      },
      "exportBuilder": {
        "description": "Configure un export de données : format, période et contenu.",
        "format": "Format",
        "from": "Du",
        "to": "Au",
        "groupBy": "Grouper par",
        "includeCharts": "Inclure les graphiques",
        "email": "M’envoyer l’export par e-mail",
        "submit": "Exporter",
        "running": "Préparation de votre export…",
        "done": "Export prêt",
        "failed": "L’export a échoué. Réessayez.",
        "download": "Télécharger"
      },
      "questionBuilder": {
        "description": "Un éditeur de sondage : ajoutez des types de question et réordonnez-les.",
        "paletteTitle": "Ajouter une question",
        "add": "Ajouter une question",
        "remove": "Supprimer la question",
        "moveUp": "Monter",
        "moveDown": "Descendre",
        "required": "Obligatoire",
        "questionPlaceholder": "Posez une question…",
        "emptyTitle": "Aucune question",
        "emptyBody": "Choisissez un type de question pour commencer votre sondage.",
        "questionLabel": "Question",
        "dropdownPlaceholder": "Choisir…",
        "kind": {
          "single-choice": "Choix unique",
          "multi-choice": "Choix multiple",
          "dropdown": "Liste déroulante",
          "short-text": "Texte court",
          "long-text": "Texte long",
          "rating": "Note en étoiles",
          "nps": "NPS 0–10",
          "date": "Date"
        }
      },
      "inlineEditableField": {
        "description": "Une valeur modifiable d’un clic dans un document ou un canevas.",
        "edit": "Modifier",
        "save": "Enregistrer",
        "cancel": "Annuler",
        "empty": "Vide",
        "valueLabel": "Valeur"
      },
      "passwordStrengthMeter": {
        "description": "Un indicateur en quatre segments de la robustesse du mot de passe.",
        "label": "Robustesse du mot de passe",
        "weak": "Faible",
        "fair": "Moyen",
        "good": "Bon",
        "strong": "Fort"
      }
    },
    "chrome": {
      "sidebarNav": {
        "description": "La barre de navigation groupée de l’application, avec compteurs en direct.",
        "a11yLabel": "Navigation principale",
        "emptyTitle": "Pas encore de navigation",
        "emptyBody": "Les tables incluses apparaîtront ici une fois une connexion générée."
      },
      "commandPalette": {
        "description": "La palette ⌘K : rechercher actions, pages et enregistrements depuis n’importe où.",
        "title": "Palette de commandes",
        "placeholder": "Rechercher actions, pages et enregistrements…",
        "navigate": "Naviguer",
        "select": "Ouvrir",
        "close": "Fermer",
        "emptyTitle": "Aucun résultat pour « {query} »",
        "emptyBody": "Commencez à taper pour rechercher.",
        "groupActions": "Actions",
        "groupNavigate": "Naviguer",
        "groupRecent": "Récents",
        "groupPages": "Pages",
        "groupMetrics": "Indicateurs",
        "groupPeople": "Personnes",
        "groupRecords": "Enregistrements"
      },
      "globalSearch": {
        "description": "Recherche sur toutes les entités, avec facettes par type et extraits.",
        "placeholder": "Rechercher partout…",
        "all": "Tout",
        "summary": "{count} résultats pour « {query} »",
        "emptyTitle": "Aucun résultat",
        "emptyBody": "Essayez un autre terme de recherche.",
        "searchLabel": "Rechercher",
        "facetRailLabel": "Filtrer par type"
      },
      "breadcrumb": {
        "description": "Le fil d’Ariane de l’enregistrement ou du dossier courant.",
        "a11yLabel": "Fil d’Ariane"
      },
      "tabBar": {
        "description": "Des onglets qui changent de panneau ou naviguent, avec compteurs optionnels.",
        "a11yLabel": "Onglets"
      },
      "navCard": {
        "description": "Une grille de cartes de liens pour les pages d’accueil et de hub.",
        "emptyTitle": "Rien à afficher",
        "emptyBody": "Les liens apparaîtront ici une fois les pages générées."
      },
      "shortcutsPanel": {
        "description": "L’aide-mémoire des raccourcis clavier.",
        "footerHint": "Appuyez sur ? à tout moment",
        "then": "puis",
        "emptyTitle": "Aucun raccourci enregistré.",
        "generalGroupLabel": "Général",
        "navigationGroupLabel": "Navigation",
        "recordsGroupLabel": "Enregistrements",
        "openCommandPaletteLabel": "Ouvrir la palette de commandes",
        "searchLabel": "Rechercher",
        "showShortcutsLabel": "Afficher les raccourcis",
        "goToDashboardLabel": "Aller au tableau de bord",
        "goToOrdersLabel": "Aller aux commandes",
        "newRecordLabel": "Nouvel enregistrement",
        "saveLabel": "Enregistrer",
        "undoLabel": "Annuler"
      },
      "avatarStack": {
        "description": "Des avatars superposés avec débordement « +N » et présence optionnelle.",
        "online": "{count} en ligne",
        "a11yLabel": "Personnes"
      }
    },
    "system": {
      "stateHero": {
        "description": "Un écran d’état pleine page pour 404, 500, hors ligne, accès refusé et maintenance.",
        "notFoundTitle": "Cette page s’est perdue en route",
        "notFoundBody": "La page recherchée a été déplacée, renommée, ou n’a jamais existé.",
        "serverErrorTitle": "Quelque chose a cassé de notre côté",
        "serverErrorBody": "L’erreur a été enregistrée et l’équipe notifiée. Réessayer fonctionne souvent.",
        "offlineTitle": "Vous êtes hors ligne",
        "offlineBody": "Vérifiez votre connexion — le tableau de bord se reconnecte automatiquement.",
        "forbiddenTitle": "Vous n’avez pas accès",
        "forbiddenBody": "Demandez à un administrateur de vous accorder l’accès à cette page.",
        "maintenanceTitle": "Maintenance en cours",
        "maintenanceBody": "Nous améliorons les choses. Cela prend généralement quelques minutes.",
        "connErrorTitle": "Base de données injoignable",
        "connErrorBody": "La connexion a été refusée ou a expiré. Vérifiez les paramètres de connexion.",
        "backToDashboard": "Retour au tableau de bord",
        "tryAgain": "Réessayer",
        "retry": "Réessayer",
        "testConnection": "Tester la connexion"
      },
      "emptyState": {
        "description": "Un panneau centré « rien ici pour l’instant » avec actions optionnelles."
      },
      "statusPill": {
        "description": "Un badge coloré pour une colonne enum — l’affichage de statut universel."
      },
      "alertBanner": {
        "description": "Un encart en ligne pour les alertes de quota, de gel et de planification.",
        "dismiss": "Fermer"
      },
      "statusBannerHero": {
        "description": "Un bandeau de santé des services dont l’état dérive du pire service de la liste.",
        "upTitle": "Tous les systèmes sont opérationnels",
        "upBody": "Tous les services surveillés répondent normalement.",
        "degradedTitle": "Performances dégradées",
        "degradedBody": "Certains services sont plus lents que d’habitude. Nous investiguons.",
        "downTitle": "Panne majeure",
        "downBody": "Un ou plusieurs services sont indisponibles. Nous intervenons."
      },
      "connectionStatus": {
        "description": "Le résultat de connexion ou de test d’une connexion de base de données.",
        "idle": "Non connecté",
        "connecting": "Connexion…",
        "connected": "Connecté",
        "failed": "Échec de la connexion",
        "test": "Tester"
      },
      "autosaveIndicator": {
        "description": "La pastille « non enregistré → enregistrement → enregistré » pour les documents en sauvegarde auto.",
        "dirty": "Modifications non enregistrées",
        "saving": "Enregistrement…",
        "saved": "Toutes les modifications sont enregistrées",
        "error": "Échec de l’enregistrement"
      },
      "progressLogConsole": {
        "description": "Une console de logs en flux avec barre de progression, pour les tâches longues.",
        "a11yLabel": "Journal de progression",
        "progressLabel": "Progression",
        "emptyTitle": "Rien à signaler pour l’instant",
        "emptyBody": "Les lignes de log apparaîtront au démarrage de la tâche."
      },
      "diagnosticsReadout": {
        "description": "Résultats des vérifications de connexion en lignes clé/valeur colorées, avec horodatage.",
        "checkedAt": "Dernière vérification",
        "host": "Hôte",
        "dns": "DNS",
        "tcp": "TCP",
        "tls": "TLS",
        "auth": "Authentification",
        "latency": "Latence"
      },
      "widgetMissing": {
        "description": "La carte de repli affichée lorsqu’une page enregistrée référence un widget qui n’est pas installé.",
        "title": "Widget indisponible",
        "bodyLead": "Aucun widget n’est enregistré sous",
        "bodyTail": "Il appartient peut-être à une version plus récente ou à une extension désinstallée."
      },
      "wholeOnly": {
        "title": "Réservé à toute l’équipe",
        "body": "Ce chiffre est celui de toute l’équipe. Il ne vous est pas affiché, car votre rôle ne lit qu’une partie des lignes à partir desquelles il est calculé."
      },
      "switchedOff": {
        "title": "Désactivé",
        "body": "Le rapport des absences par équipe est désactivé. Il peut être activé dans les Paramètres."
      },
      "personOff": {
        "title": "Réservé à l’équipe",
        "body": "Ce chiffre porterait sur une seule personne. Le support garde ses chiffres par équipe tant que « {name} » est désactivé."
      },
      "tooNew": {
        "title": "Mettez à jour pour voir ce chiffre",
        "body": "Ce chiffre a été enregistré par une version plus récente d’Adminium. Rechargez la page ; si ce message reste, le serveur doit être mis à jour."
      }
    },
    "files": {
      "tooLarge": "Ce fichier est trop volumineux pour ce champ.",
      "wrongType": "Ce type de fichier n’est pas accepté ici.",
      "notAllowed": "Vous ne pouvez pas ajouter de fichiers ici.",
      "notSent": "L’envoi a échoué. Réessayez.",
      "signature": {
        "name": "Signature",
        "pad": "Signez ici avec le doigt, un stylet ou la souris.",
        "typedPad": "Le nom, écrit comme signature.",
        "line": "Signez au-dessus de la ligne",
        "clear": "Effacer",
        "typeInstead": "Saisir le nom à la place",
        "drawInstead": "Signer à la main à la place",
        "typedLabel": "Nom, comme signature",
        "keep": "Garder cette signature",
        "again": "Signer de nouveau",
        "saving": "Envoi de la signature…",
        "kept": "Signature gardée.",
        "cleared": "Signature effacée. Signez de nouveau.",
        "empty": "Signez d’abord, puis gardez la signature.",
        "keptAlt": "La signature gardée"
      },
      "photos": {
        "name": "Photos",
        "add": "Ajouter une photo",
        "count": "{count} sur {max}",
        "full": "Ce champ ne prend pas plus de photos.",
        "alt": "Photo {n}",
        "remove": "Retirer la photo {n}",
        "sending": "Envoi…",
        "added": "Photo ajoutée.",
        "refused": "La photo n’a pas été gardée : {reason}",
        "removed": "Photo {n} retirée."
      },
      "madeWithAi": "Créé par IA",
      "madeWithAiBy": "Créé par IA ({service}, {model})"
    },
    "download": {
      "png": "PNG",
      "csv": "CSV",
      "excel": "Excel"
    }
  },
  "grid": {
    "dragHandle": "Faire glisser pour déplacer {title}",
    "resizeHandle": "Redimensionner {title}",
    "a11y": {
      "grabbed": "{title} saisi. Utilisez les touches fléchées pour déplacer, maintenez Maj pour redimensionner, Entrée pour enregistrer, Échap pour annuler.",
      "moved": "{title} déplacé vers la colonne {col}, ligne {row}.",
      "resized": "{title} redimensionné à {w} colonnes sur {h} lignes.",
      "committed": "{title} placé à la colonne {col}, ligne {row}.",
      "reverted": "{title} remis à sa position initiale."
    },
    "draggableRole": "widget déplaçable"
  },
  "templates": {
    "crud": {
      "bulkDeleteBody": "Les conséquences référentielles s’appliquent à chaque ligne sélectionnée.",
      "bulkDeleteConfirm": "Supprimer les lignes",
      "bulkDeleteTitle": "{count, plural, one {Supprimer {n} ligne} other {Supprimer {n} lignes}}",
      "confirmPrompt": "Saisissez {value} pour confirmer",
      "createSubtitle": "Crée une ligne dans {table}.",
      "deleteConsequencesIntro": "Supprimer cette ligne affecte aussi :",
      "deleteNoReferences": "Cette ligne n’a aucune référence entrante.",
      "deletePreflight": "Vérification des références…",
      "deleteTitle": "Supprimer {entity}",
      "detail": {
        "fields": "Champs",
        "inboundReferences": "références entrantes",
        "relatedCount": "{count, plural, one {{n} enregistrement lié dans {table}} other {{n} enregistrements liés dans {table}}}",
        "loadError": "Impossible de charger l’enregistrement."
      },
      "emptyTitle": "{count, plural, one {Pas encore de {entity}} other {Pas encore de {entity}}}",
      "emptyTitleNamed": "Aucun élément dans {things} pour l’instant",
      "exportAction": "Exporter",
      "file": {
        "tooLarge": "Ce fichier dépasse la limite de {limit}.",
        "uploading": "Envoi en cours",
        "cancel": "Annuler l'envoi",
        "replace": "Remplacer",
        "remove": "Retirer le fichier",
        "choose": "Importer",
        "add": "Ajouter des fichiers",
        "removeNamed": "Retirer {name}",
        "capReached": "Cet enregistrement accepte au maximum {count, plural, one {# fichier} other {# fichiers}}."
      },
      "filters": {
        "chip": "{name} : {values}",
        "custom": "Personnalisé",
        "days": "{days} j",
        "from": "à partir de {value}",
        "no": "Non",
        "rangeFrom": "De",
        "rangeTo": "À",
        "to": "jusqu'à {value}",
        "yes": "Oui"
      },
      "loadingRows": "Chargement des lignes",
      "newRow": "Nouvelle ligne",
      "noMatchesTitle": "Aucune ligne correspondante",
      "openPage": "Ouvrir la page",
      "peekAction": "Aperçu",
      "queryFailed": "Échec de la requête",
      "referenceRows": "{count, plural, one {{n} ligne} other {{n} lignes}}",
      "removeFilter": "Supprimer le filtre {column}",
      "saveSubmit": "Enregistrer les modifications",
      "searchPlaceholder": "Rechercher dans {table}…",
      "toast": {
        "bulkDeleteFailed": "Échec de la suppression groupée.",
        "bulkDeleted": "{count, plural, one {{n} ligne supprimée.} other {{n} lignes supprimées.}}",
        "createFailed": "Échec de la création.",
        "created": "{entity} créé.",
        "createdMany": "{count, plural, one {# enregistrement créé.} many {# enregistrements créés.} other {# enregistrements créés.}}",
        "deleteFailed": "Échec de la suppression.",
        "deleted": "{name} supprimé.",
        "exportIncomplete": "Export de {written, number} lignes sur {selected, number} sélectionnées — rechargez la page et réessayez.",
        "saved": "Modifications enregistrées.",
        "undoFailed": "Échec de l’annulation.",
        "undone": "Modification annulée.",
        "updateFailed": "Échec de la mise à jour."
      },
      "uniqueHelper": "Doit être unique dans {table}.",
      "uniqueHelperCounted": "{count, plural, one {Vérifié sur {n} ligne.} other {Vérifié sur {n} lignes.}}",
      "linkFilter": {
        "remove": "Retirer le filtre {column}",
        "today": "aujourd’hui",
        "eq": "{name} est {value}",
        "neq": "{name} n’est pas {value}",
        "in": "{name} est l’un de {values}",
        "gt": "{name} supérieur à {value}",
        "gte": "{name} {value} ou plus",
        "lt": "{name} inférieur à {value}",
        "lte": "{name} {value} ou moins",
        "after": "{name} après {value}",
        "before": "{name} avant {value}",
        "onOrAfter": "{name} le {value} ou après",
        "onOrBefore": "{name} le {value} ou avant",
        "thisMonth": "{name} ce mois-ci",
        "lastMonth": "{name} le mois dernier",
        "set": "{name} est renseigné",
        "unset": "{name} est vide",
        "ignoredColumn": "Pas de filtre sur {name} : cette liste n’a pas cette colonne",
        "ignoredMasked": "Pas de filtre sur {name} : cette colonne vous est masquée",
        "ignoredTooMany": "Pas de filtre sur {name} : un lien peut porter 8 filtres",
        "ignoredValue": "Pas de filtre sur {name} : « {filter} » n’est pas un filtre accepté par cette colonne",
        "now": "maintenant",
        "daysAgo": "{count, plural, one {J-#} other {J-#}}",
        "daysAhead": "{count, plural, one {J+#} other {J+#}}"
      },
      "picture": {
        "allKinds": "PNG, JPEG, WebP ou GIF",
        "kinds": "{kinds}.",
        "hint": "{kinds}, jusqu’à {size}.",
        "listKinds": "{count, plural, one {Jusqu’à # image.} other {Jusqu’à # images.}} {kinds}.",
        "listHint": "{count, plural, one {Jusqu’à # image.} other {Jusqu’à # images.}} {kinds}, jusqu’à {size} chacune.",
        "noType": "Cette colonne n’accepte pas les fichiers {type}.",
        "saved": "Enregistrée avec la fiche.",
        "tooLarge": "Cette image dépasse la limite de {limit} de cette colonne.",
        "tooLargePublic": "Les clients voient ces images : chacune peut faire au plus {limit}. Choisissez une image plus petite.",
        "refused": "Vous ne pouvez pas modifier {table}, vous ne pouvez donc pas y ajouter d’image.",
        "choose": "Choisir une image existante…",
        "remove": "Retirer",
        "removeFrom": "Retirer l’image de {column}",
        "removeNamed": "Retirer {file} de {column}",
        "empty": "Pas encore d’image",
        "gone": "Cette image n’est plus disponible.",
        "link": "Une image sur un autre site. Ce tableau de bord n’affiche pas les images de {host}.",
        "add": "Ajouter"
      },
      "pageChanged": "Les réglages de cette page ont changé. Votre image est conservée ; enregistrez à nouveau.",
      "picker": {
        "title": "Choisir une image",
        "for": "Pour {column}",
        "tabs": "Provenance des images",
        "usedIn": "Utilisées dans {page}",
        "filesPage": "Depuis la page Fichiers",
        "search": "Rechercher par nom de fichier",
        "grid": "Images",
        "copy": "La fiche reçoit sa propre copie.",
        "tileRecord": "Image de {record}, {file}",
        "tileFile": "{file}, {size}",
        "addCount": "{count, plural, one {Ajouter # image} other {Ajouter # images}}",
        "more": "{count, plural, one {Encore # image possible} other {Encore # images possibles}}",
        "upTo": "Jusqu’à {count} peuvent être ajoutées",
        "capLine": "C’est le maximum pour cette fiche. Retirez-en une pour en choisir une autre.",
        "emptyUsed": "Aucune autre fiche de {page} n’a encore d’image.",
        "emptyFiles": "Aucune image sur la page Fichiers pour l’instant. Importez-en une ici ou sur la page Fichiers.",
        "noMatch": "Aucun nom de fichier ne correspond à « {q} ».",
        "loading": "Chargement des images",
        "failed": "Impossible de charger ces images.",
        "retry": "Réessayer",
        "gone": "Cette image n’est plus disponible.",
        "cancel": "Annuler",
        "close": "Fermer"
      },
      "deleteReason": "Pourquoi est-ce supprimé ?",
      "deleteReasonOptional": "Pourquoi est-ce supprimé ? (facultatif)"
    },
    "queue": {
      "allSegment": "Tout",
      "daysUnit": "{count, plural, one {{count} jour} other {{count} jours}}",
      "approvedToast": "{count} approuvées.",
      "rejectedToast": "{count} rejetées.",
      "undoneToast": "Décision annulée.",
      "undoFailedToast": "Impossible d’annuler cette décision.",
      "failedToast": "Échec de la décision.",
      "invalidConfig": "La configuration enregistrée de cette file d’attente est invalide. Régénérez la page pour la restaurer.",
      "queueLabel": "File d’attente",
      "statusFilterLabel": "Filtre de statut",
      "errorTitle": "Cette file d’attente n’a pas pu être chargée",
      "loading": "Chargement de la file d’attente",
      "emptyTitle": "Rien dans la file d’attente",
      "emptyBody": "Les nouvelles demandes apparaissent ici à mesure qu’elles arrivent.",
      "caughtUpTitle": "Vous êtes à jour",
      "caughtUpBody": "Aucune demande dans cet onglet pour l’instant.",
      "selectItem": "Sélectionner {title}",
      "selectPrompt": "Sélectionnez une demande",
      "selectBody": "Choisissez un élément pour en examiner les détails.",
      "rejectTitle": "Rejeter les demandes",
      "rejectCount": "Sélectionnées · {count}",
      "rejectPlaceholder": "Ajoutez une note pour le demandeur…",
      "rejectReasonLabel": "Motif du rejet",
      "rejectNote": "Le demandeur sera notifié avec votre note."
    },
    "dashboard": {
      "invalidLayout": "La disposition enregistrée de ce tableau de bord est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "day": {
        "label": "Jour",
        "today": "Aujourd’hui",
        "yesterday": "Hier",
        "week": "Cette semaine",
        "pick": "Choisir un jour",
        "pickHelp": "Un jour à la fois, à l’heure de l’établissement.",
        "cancel": "Annuler",
        "show": "Afficher le jour"
      }
    },
    "builder": {
      "publish": "Publier",
      "paletteTitle": "Blocs",
      "inspectorTitle": "Inspecteur",
      "startFromTemplate": "Partir d’un modèle",
      "untitledDoc": "Document sans titre",
      "invalidConfig": "La configuration enregistrée de cette page d’éditeur est invalide. Régénérez la page ou réinitialisez-la.",
      "starterPicker": {
        "subtitle": "Votre sélection remplace le brouillon actuel."
      },
      "inspector": {
        "titleLabel": "Titre",
        "numberLabel": "Numéro",
        "currencyLabel": "Devise",
        "taxRateLabel": "Taux de taxe %",
        "modulesLabel": "Modules"
      },
      "summary": {
        "questions": "Questions",
        "estLength": "Durée est.",
        "estMinutes": "~{minutes} min",
        "steps": "Étapes",
        "triggers": "Déclencheurs",
        "conditions": "Conditions",
        "actions": "Actions",
        "triggerLocked": "L’étape de déclenchement ne peut pas être supprimée."
      },
      "publishModal": {
        "confirmTitle": "Publier le sondage ?",
        "confirmSubtitle": "Vérifiez avant la mise en ligne.",
        "confirmCta": "Publier le sondage",
        "publishedTitle": "Sondage publié",
        "publishedSubtitle": "Votre sondage est en ligne et collecte des réponses dès maintenant."
      },
      "blocks": {
        "block-totals-summary": "Récapitulatif des totaux",
        "block-line-items": "Lignes du document",
        "block-kpi-row": "Rangée de KPI",
        "block-bar-chart": "Graphique à barres",
        "block-line-chart": "Graphique en courbes",
        "block-two-col-table": "Tableau à deux colonnes",
        "block-tax-breakdown": "Détail des taxes",
        "block-multi-currency": "Multidevise",
        "block-payment-history": "Historique des paiements",
        "block-discount-codes": "Codes de remise",
        "block-loyalty-banner": "Points de fidélité",
        "block-recurring-banner": "Récurrence",
        "block-qr-pay": "QR de paiement",
        "block-delivery-stepper": "Suivi de livraison",
        "block-signature": "Signature",
        "block-terms-checkbox": "Conditions",
        "block-approval": "Approbation",
        "block-attachments": "Pièces jointes",
        "block-late-fees": "Pénalités de retard",
        "block-image-placeholder": "Image",
        "block-contact": "Contact",
        "block-highlight-box": "Encadré",
        "email-heading": "Titre",
        "email-text": "Paragraphe",
        "email-button": "Appel à l'action",
        "email-divider": "Séparateur",
        "email-spacer": "Espacement",
        "email-footer": "Pied de page"
      },
      "starters": {
        "titles": {
          "st-standard": "Facture standard",
          "st-recurring": "Abonnement récurrent",
          "st-deposit": "Demande d’acompte",
          "st-credit-note": "Avoir",
          "st-late-reminder": "Relance de paiement en retard",
          "st-quote": "Devis / estimation",
          "st-proforma": "Pro forma",
          "st-receipt": "Reçu de paiement",
          "st-retainer": "Provision sur honoraires",
          "st-usage": "Facture à l’usage",
          "st-milestone": "Jalon de projet",
          "st-donation": "Reçu de don (numéro fiscal)",
          "st-monthly": "Récapitulatif mensuel",
          "st-quarterly": "Bilan trimestriel",
          "st-usage-report": "Détail de la consommation",
          "st-exec": "Synthèse d’une page",
          "st-welcome": "E-mail de bienvenue",
          "st-receipt-email": "Reçu de facture",
          "st-digest": "Résumé hebdomadaire",
          "st-dunning": "Rappel de paiement"
        },
        "categories": {
          "invoicing": "Facturation",
          "sales": "Ventes",
          "nonProfit": "Associatif",
          "reports": "Rapports",
          "lifecycle": "Cycle de vie",
          "transactional": "Transactionnel",
          "marketing": "Marketing"
        }
      }
    },
    "common": {
      "clearFilters": "Effacer les filtres",
      "noMatchesBody": "Essayez une autre recherche ou supprimez un filtre.",
      "detailLabel": "Détail",
      "loadingRecord": "Chargement de l’enregistrement",
      "connectionPaused": "Cette connexion est en pause"
    },
    "directory": {
      "invalidConfig": "La configuration enregistrée de cet annuaire est invalide. Régénérez la page pour la restaurer.",
      "searchPlaceholder": "Rechercher des personnes…",
      "memberCount": "{count, plural, one {{n} personne} other {{n} personnes}}",
      "errorTitle": "Cet annuaire n’a pas pu être chargé",
      "loading": "Chargement des personnes",
      "emptyTitle": "Aucune personne pour l’instant",
      "emptyBody": "Les personnes apparaissent ici à mesure que des lignes arrivent dans la table.",
      "noMatchesTitle": "Aucune personne correspondante",
      "detailTitle": "Personne"
    },
    "masterDetail": {
      "invalidConfig": "La configuration enregistrée de cette page est invalide. Régénérez la page pour la restaurer.",
      "railTitle": "Enregistrements",
      "errorTitle": "Cette liste n’a pas pu être chargée",
      "loading": "Chargement des enregistrements",
      "emptyBody": "Les enregistrements apparaissent ici à mesure que des lignes arrivent dans la table.",
      "noMatchesTitle": "Aucun enregistrement correspondant",
      "noMatchesBody": "Essayez de supprimer un filtre.",
      "selectPrompt": "Sélectionnez un enregistrement",
      "selectBody": "Choisissez un élément de la liste pour en voir les détails."
    },
    "chat": {
      "invalidLayout": "La disposition enregistrée de cette page de messagerie est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "noInboxTitle": "Aucune boîte de réception sur cette page",
      "noInboxBody": "Régénérez la page.",
      "conversationsFailed": "La requête des conversations a échoué",
      "messagesFailed": "La requête des messages a échoué",
      "loadingConversations": "Chargement des conversations",
      "loadingMessages": "Chargement des messages",
      "selectTitle": "Sélectionnez une conversation",
      "selectBody": "Choisissez une conversation dans la boîte de réception pour lire ses messages."
    },
    "files": {
      "allFiles": "Tous les fichiers",
      "recent": "Récents",
      "starred": "Favoris",
      "invalidLayout": "La disposition enregistrée de cette page de fichiers est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "missingSlotTitle": "Aucun explorateur de fichiers sur cette page",
      "missingSlotBody": "La disposition enregistrée n’a aucun emplacement d’explorateur. Régénérez la page.",
      "loadFailed": "La requête des fichiers a échoué",
      "loading": "Chargement des fichiers",
      "uploadsUnavailable": "Les téléversements ne sont pas encore disponibles sur cette page.",
      "previewTitle": "Fichier",
      "kindLabel": "Nature",
      "linkLabel": "Lien"
    },
    "logViewer": {
      "invalidLayout": "La disposition enregistrée de cette page de journal est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "levelFilterLabel": "Filtre de niveau de journal",
      "timeFilterLabel": "Filtre de fenêtre temporelle",
      "window": {
        "1h": "1 h",
        "24h": "24 h",
        "7d": "7 j"
      },
      "heldCount": "+{count}",
      "missingSlotTitle": "Aucun widget de journal sur cette page",
      "missingSlotBody": "La disposition enregistrée n’a aucun emplacement de journal. Régénérez la page.",
      "loadFailed": "La requête du journal a échoué",
      "loading": "Chargement des entrées de journal",
      "traceTitle": "Trace",
      "latestTitle": "Activité récente",
      "backToLatest": "Revenir aux dernières entrées",
      "eventFallback": "Événement"
    },
    "board": {
      "invalidLayout": "La disposition enregistrée de ce tableau est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "noRowsTitle": "Aucune carte pour l’instant",
      "noColumnsTitle": "Pas encore de colonnes",
      "noColumnsBody": "Ce tableau prend ses colonnes dans les lignes d’une table, et cette table n’a pas encore de lignes. Ajoutez-en une et elle apparaît ici comme colonne.",
      "invalidOnly": "Ce tableau ne doit afficher qu’une partie des lignes de sa table, et ce réglage est illisible ; le tableau n’est donc pas affiché. Régénérez la page.",
      "columnsError": "Les colonnes de ce tableau n’ont pas pu être lues depuis {table}.",
      "columnsCut": "{count, plural, one {Seule la première colonne est affichée : la table dont ce tableau tire ses colonnes compte davantage de lignes.} other {Seules les # premières colonnes sont affichées : la table dont ce tableau tire ses colonnes compte davantage de lignes.}}",
      "noRowsBody": "Les cartes apparaissent ici dès que la table contient des lignes.",
      "days": "{count, plural, one {# jour} other {# jours}}",
      "toolbar": "Tableau",
      "person": "Personne",
      "everyone": "Tout le monde",
      "toolbarCount": "{count, plural, one {# carte} other {# cartes}}",
      "toolbarCountNamed": "{count, plural, one {# {one}} other {# {other}}}",
      "daysLabelled": "{days} {label}",
      "secondAmount": "{label} {amount}",
      "newItem": "Nouveau : {item}",
      "addItem": "Ajouter : {item}",
      "itemName": "Nom ({item})…",
      "newCard": "Nouvelle carte",
      "roadmapYear": "Année de la feuille de route",
      "previousYear": "Année précédente",
      "nextYear": "Année suivante",
      "thisYear": "Cette année"
    },
    "calendar": {
      "eventCount": "{count, plural, one {{n} événement} other {{n} événements}}",
      "composePlaceholder": "Titre de l’événement…",
      "addEvent": "Ajouter un événement",
      "dateRange": "Période",
      "upcomingTitle": "À venir",
      "invalidLayout": "La disposition enregistrée de ce calendrier est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "composeChoose": "Objet de cet événement",
      "composeChoosePlaceholder": "Choisir…",
      "calendarsTitle": "Calendriers"
    },
    "scheduler": {
      "previousWeek": "Semaine précédente",
      "nextWeek": "Semaine suivante",
      "week": "Semaine",
      "month": "Mois",
      "invalidLayout": "La disposition enregistrée de ce planning est invalide. Régénérez la page ou réinitialisez sa disposition.",
      "shiftCount": "{count, plural, one {{n} créneau} other {{n} créneaux}}",
      "addShift": "Ajouter un créneau",
      "teamMember": "Membre de l’équipe",
      "hoursUnit": "h",
      "thisWeek": "Cette semaine",
      "weekOf": "Semaine du {start} au {end}",
      "cellHint": "Choisissez une case vide pour ajouter un créneau",
      "addShiftSubtitle": "Planifier un créneau pour un membre de l’équipe.",
      "day": "Date",
      "start": "Début",
      "end": "Fin",
      "type": "Type",
      "addRefused": "Le créneau n’a pas été ajouté.",
      "stats": {
        "staff": "Personnes planifiées",
        "shifts": "Total des créneaux",
        "hours": "Heures planifiées",
        "uncovered": "Jours non couverts"
      }
    },
    "settings": {
      "title": "Paramètres de notification",
      "subtitle": "Choisissez de quoi vous êtes notifié et comment",
      "matrixLabel": "Me notifier pour",
      "rowHeader": "Événement",
      "saved": "Enregistré",
      "unavailableTag": "Pas encore disponible",
      "loading": "Chargement des préférences",
      "errorTitle": "Ces paramètres n’ont pas pu être chargés",
      "emptyTitle": "Rien à configurer pour l’instant",
      "emptyBody": "Les événements de notification apparaissent ici à mesure que leurs producteurs sont livrés."
    },
    "pageCrud": {
      "description": "La page de table de référence : grille de données avec recherche, formulaires de création et d’édition, suppressions sûres avec vérification des références et modifications annulables."
    },
    "pageDashboard": {
      "description": "Un tableau de bord de widgets sur vos données : cartes de KPI, graphiques et listes sur une grille modifiable."
    },
    "pageBoard": {
      "description": "Un tableau kanban regroupé par un champ de statut — faites glisser les cartes entre les colonnes pour mettre à jour les enregistrements."
    },
    "pageCalendar": {
      "description": "Un calendrier mensuel avec agenda, filtres de catégorie et saisie rapide d’événements à partir d’un champ de date."
    },
    "pageScheduler": {
      "description": "Une matrice de créneaux semaine par ressource, avec suivi de la capacité et totaux de couverture."
    },
    "pageDirectory": {
      "description": "Un annuaire de personnes avec recherche, filtres de groupe et un panneau latéral de profil."
    },
    "pageMasterDetail": {
      "description": "Une disposition liste et détail : choisissez un enregistrement à gauche, travaillez dessus à droite."
    },
    "pageQueueInbox": {
      "description": "Une file d’attente de revue avec décisions d’approbation ou de rejet, actions groupées et annulation."
    },
    "pageLogViewer": {
      "description": "Un tableau de journal en suivi direct, avec filtres de niveau et de temps et un panneau latéral de trace."
    },
    "pageFiles": {
      "description": "Un explorateur de fichiers avec dossiers intelligents, téléversements et un panneau latéral d’aperçu."
    },
    "pageChat": {
      "description": "Une boîte de réception de conversations à côté d’un fil de messages, liée à vos tables de messages."
    },
    "pageBuilder": {
      "description": "Un éditeur de documents en glisser-déposer avec palette de blocs, inspecteur et flux de publication."
    },
    "pageWizard": {
      "description": "Un flux guidé en plusieurs étapes qui accompagne les utilisateurs dans un processus structuré."
    },
    "pageSettings": {
      "description": "Une matrice de préférences de notification avec interrupteurs par canal et enregistrement automatique."
    },
    "record": {
      "relatedEmptyTitle": "Aucun enregistrement lié",
      "loadError": "Impossible de charger l’enregistrement.",
      "loadingActivity": "Chargement de l’activité",
      "activityTab": "Activité",
      "activityEmptyTitle": "Aucune activité enregistrée",
      "activityEmptyBody": "Les modifications effectuées via Adminium apparaîtront ici.",
      "activityLoadOlder": "Charger l’activité plus ancienne",
      "activity": {
        "created": "{actor} a créé cet enregistrement",
        "updated": "{actor} a mis à jour cet enregistrement",
        "deleted": "{actor} a supprimé cet enregistrement",
        "undone": "{actor} a annulé une modification",
        "changedFields": "{count, plural, one {{n} champ modifié} other {{n} champs modifiés}}"
      },
      "attachmentsTab": "Fichiers",
      "attachments": {
        "emptyTitle": "Aucun fichier pour le moment",
        "emptyBody": "Les fichiers conservés avec cette fiche apparaissent ici.",
        "loading": "Chargement des fichiers",
        "removed": "{name} a été déplacé vers la corbeille.",
        "tooLarge": "Ce fichier dépasse ce que ce serveur autorise.",
        "lead": "Fichiers conservés avec cette fiche.",
        "allFiles": "Tous les fichiers sont sur la page Fichiers",
        "inColumn": "Dans {column}",
        "inColumnHelp": "Modifiez-le dans le champ {column} de la fiche."
      }
    },
    "pageRecord": {
      "description": "Un enregistrement en pleine page : ses champs, ses enregistrements liés avec compteurs en direct et son activité."
    },
    "planning": {
      "unplaced": {
        "calendar": "Aucune ligne de cette table n’a encore de date, le calendrier est donc vide. Une ligne apparaît ici dès qu’elle en a une.",
        "board": "Aucune ligne de cette table n’a encore de statut, le tableau est donc vide. Une ligne apparaît ici dès qu’elle en a un.",
        "boardColumns": "Aucune ligne de cette table n’est encore dans l’une des colonnes du tableau, le tableau est donc vide. Une ligne apparaît ici dès qu’elle est placée dans l’une d’elles.",
        "boardColumnsSome": "{count, plural, one {# ligne n’est dans aucune des colonnes du tableau ; elle n’est donc pas affichée ici.} other {# lignes ne sont dans aucune des colonnes du tableau ; elles ne sont donc pas affichées ici.}}",
        "scheduler": "Aucune ligne de cette table n’a encore de personne, de date et de type de poste, le planning est donc vide. Une ligne apparaît ici dès qu’elle a les trois."
      }
    },
    "settingsRecord": {
      "save": "Enregistrer",
      "loading": "Chargement des paramètres",
      "extraRows": "{count, plural, one {Cette table contient # autre ligne. Seule la première est modifiée ici ; l’autre n’est pas lue comme un paramètre.} other {Cette table contient # autres lignes. Seule la première est modifiée ici ; les autres ne sont pas lues comme des paramètres.}}",
      "emptyTitle": "Rien n’est encore réglé",
      "emptyReadOnly": "Une personne qui peut modifier ces paramètres doit d’abord les remplir.",
      "empty": "Rien n’est encore réglé. Remplissez ces champs et enregistrez."
    }
  },
  "frame": {
    "noResult": "Aucun résultat pour ce widget",
    "emptyTitle": "Aucune donnée pour cette période",
    "loadError": "Une erreur s’est produite lors du chargement de ce widget.",
    "renderError": "Ce widget n’a pas pu s’afficher.",
    "refreshing": "Actualisation",
    "infoLabel": "Infos du widget",
    "menuLabel": "Menu du widget",
    "showData": "Afficher les données",
    "data": {
      "period": "Période",
      "value": "Valeur",
      "prior": "Période précédente",
      "category": "Catégorie",
      "share": "Part",
      "row": "Ligne",
      "from": "De",
      "to": "À",
      "min": "Le plus bas",
      "q1": "Quartile inférieur",
      "median": "Médiane",
      "q3": "Quartile supérieur",
      "max": "Le plus haut",
      "open": "Ouverture",
      "high": "Haut",
      "low": "Bas",
      "close": "Clôture",
      "place": "Lieu"
    }
  },
  "charts": {
    "livePillLabel": "En direct",
    "forecast": {
      "nowLabel": "Maintenant",
      "forecastLabel": "Prévision",
      "actualLabel": "Réel"
    },
    "otherLabel": "Autre",
    "heat": {
      "lessLabel": "Moins",
      "moreLabel": "Plus"
    },
    "choropleth": {
      "lowLabel": "Faible",
      "highLabel": "Élevé"
    },
    "funnel": {
      "stepConversion": "{pct}% poursuivent",
      "overallConversion": "{pct}% au total"
    }
  },
  "documents": {
    "panel": {
      "title": "Documents",
      "empty": "Aucun document n’a encore été établi pour cet enregistrement.",
      "unnumbered": "Sans numéro",
      "voided": "annulé",
      "failed": "n’a pas pu être établi",
      "redacted": "vous n’avez pas le droit de le lire",
      "download": "Télécharger",
      "downloadXml": "Télécharger la facture électronique en XML",
      "print": "Imprimer",
      "original": "original",
      "copy": "copie",
      "cleared": "Supprimé le {date}, à la fin de sa durée de conservation."
    },
    "make": {
      "label": "Établir un document",
      "one": "Établir {name}"
    },
    "noCurrency": {
      "title": "Aucune devise n’est définie pour cette connexion",
      "open": "Ouvrir Connexions de données",
      "body": "Ses documents ne peuvent pas afficher les montants dans votre devise. Définissez-la dans les paramètres régionaux de la connexion, puis refaites le document.",
      "ask": "Ses documents ne peuvent pas afficher les montants dans votre devise. Demandez à une personne qui gère les connexions de données de la définir, puis refaites le document."
    }
  },
  "payments": {
    "panel": {
      "title": "Paiement",
      "membership": "Adhésion"
    }
  },
  "lists": {
    "name": {
      "countries": "Pays",
      "us-states": "États des États-Unis",
      "gender": "Genre"
    },
    "gender": {
      "female": "Femme",
      "male": "Homme",
      "other": "Autre"
    }
  },
  "record": {
    "lockedHint": "Verrouillé une fois {state}",
    "deleteRefused": "Cet enregistrement ne peut pas être supprimé. Annulez-le plutôt.",
    "timedMoveAt": "Passe à {to} de lui-même le {time}.",
    "timedMoveSoon": "Passe à {to} de lui-même."
  },
  "pages": {
    "record": {
      "more": "Plus",
      "cancel": "Annuler",
      "add": "Ajouter",
      "working": "En cours…",
      "needsRows": "Ajoutez d'abord au moins {n} ligne(s) dans {rows}.",
      "roles": "Votre rôle ne permet pas cette action.",
      "moved": "Quelqu'un d'autre a modifié cet enregistrement ; il est maintenant {state}. Regardez à nouveau.",
      "waits": "Ce n'est pas encore possible.",
      "already": "C'est déjà fait.",
      "rowChanged": "Cet enregistrement a changé pendant que vous le regardiez. Regardez à nouveau.",
      "locked": "Cet enregistrement est verrouillé et ne peut donc pas être modifié.",
      "forbidden": "Votre rôle ne permet pas de modifier ceci.",
      "notFound": "Cet enregistrement, ou cette action, n'existe plus.",
      "fieldRequired": "Renseignez d'abord ce champ.",
      "panelFailed": "Ce panneau n’a pas pu être chargé. Rien n’en a été exécuté.",
      "fieldNote": "Source : {source}",
      "addOnAction": {
        "failed": "Impossible de charger cet élément. Rien n’en a été exécuté."
      }
    },
    "bulk": {
      "tooMany": "Sélectionnez {max} lignes au plus.",
      "leftOut": "{left} sur {count} sont laissées de côté : cela ne les concerne pas.",
      "none": "Aucune des lignes cochées n'est concernée.",
      "notReached": "{count} non atteintes — appuyez de nouveau pour celles-ci.",
      "unknown": "On ne sait pas si quelque chose a été créé. Regardez la liste et appuyez de nouveau.",
      "refused": "{count} n'ont pas pu être créées :",
      "cancel": "Annuler",
      "close": "Fermer",
      "working": "En cours…"
    },
    "linked": {
      "add": "Ajouter",
      "pick": "Choisir",
      "which": "Que voulez-vous ajouter ?",
      "nothing": "Rien à choisir",
      "empty": "Rien n’est encore lié.",
      "remove": "Retirer",
      "removed": "Retiré",
      "loading": "Chargement…",
      "failed": "Chargement impossible.",
      "previous": "Précédent",
      "next": "Suivant",
      "range": "{from}–{to} sur {total}",
      "enough": "Assez pour {exact} de plus",
      "first": "{item} sera épuisé en premier",
      "onHand": "{exact} {unit} en stock",
      "onHandBare": "{exact} en stock",
      "soon": "Expire bientôt",
      "in": "En stock",
      "low": "Faible",
      "out": "Épuisé"
    }
  },
  "mentions": {
    "people": "Personnes à mentionner"
  }
} as const;
