// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/analytics.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "visitors": {
    "about": "Environ",
    "breakdown": {
      "appScreens": {
        "sub": "Écrans des côtés clients de vos apps",
        "title": "Écrans d’app"
      },
      "browser": {
        "sub": "Vues par navigateur",
        "title": "Navigateur"
      },
      "clicks": {
        "sub": "Les boutons et liens que vous comptez, par le nom donné à chacun",
        "title": "Clics"
      },
      "country": {
        "sub": "Vues · d’après l’adresse, jamais enregistrée",
        "title": "Pays"
      },
      "device": {
        "sub": "Vues par type d’appareil",
        "title": "Appareil"
      },
      "joiner": ", ",
      "language": {
        "sub": "Vues par langue du navigateur",
        "title": "Langue"
      },
      "none": "Rien de compté sur cette période pour l’instant.",
      "os": {
        "sub": "Vues par système d’exploitation",
        "title": "Système"
      },
      "outlinks": {
        "sub": "Clics sur les liens comptés, par le site où ils mènent",
        "title": "Liens vers d’autres sites"
      },
      "referrer": {
        "sub": "Vues par page d’où ils venaient",
        "title": "Adresse d’origine complète"
      },
      "scroll": {
        "sub": "Vues selon jusqu’où la page a défilé",
        "title": "Défilement"
      },
      "time": {
        "sub": "Vues selon le temps où la page est restée ouverte",
        "title": "Temps sur la page"
      },
      "width": {
        "sub": "Vues par largeur d’écran",
        "title": "Largeur d’écran"
      }
    },
    "campaigns": {
      "apart": "Chaque balise est comptée à part : une campagne n’est jamais associée à une source.",
      "none": "Aucune adresse ne portait de balises utm_ sur cette période.",
      "sub": "D’après les balises utm_ de l’adresse",
      "tag": "Balise",
      "title": "Campagnes",
      "value": "Valeur"
    },
    "card": {
      "downloadCsv": "Télécharger le CSV",
      "more": "{name} : plus"
    },
    "col": {
      "day": "Jour",
      "views": "Vues"
    },
    "counted": {
      "joiner": ", ",
      "line": "Ce qui est compté : {list}.",
      "none": "Rien n’est compté.",
      "seeInTracking": "Voir dans Suivi",
      "see": "Voir ce qui est compté",
      "hide": "Masquer ce qui est compté"
    },
    "delta": {
      "new": "nouveau"
    },
    "desktop": {
      "body": "Adminium Desktop ne tourne que sur cet ordinateur : personne de l’extérieur ne peut le visiter et rien n’est compté. Mettez votre app sur un serveur pour compter les visiteurs. Vos tableaux et vos chiffres fonctionnent comme d’habitude.",
      "link": "Comment passer sur un serveur",
      "title": "Cet ordinateur ne sert pas de pages publiques"
    },
    "device": {
      "desktop": "Ordinateur",
      "mobile": "Téléphone",
      "other": "Autre",
      "tablet": "Tablette"
    },
    "empty": "Rien n’a encore été compté sur cette période. Les visites apparaissent ici moins d’une minute après la première.",
    "estimate": {
      "body": "Les visiteurs différents d’une journée sont comptés sans se souvenir de personne, donc le chiffre d’un jour est juste à environ 3 % près. Une période plus longue additionne ses jours : quelqu’un venu deux jours compte deux fois.",
      "button": "Pourquoi une estimation",
      "title": "Une estimation"
    },
    "failed": {
      "body": "Un problème est survenu en lisant ce qui a été compté. Réessayez dans un instant.",
      "retry": "Réessayer",
      "title": "Impossible de lire les visites"
    },
    "few": "peu",
    "fewFoot": "« peu » signifie moins de 3 vues : les petits nombres ne sont jamais montrés exactement.",
    "fewTitle": "Moins de 3",
    "forms": {
      "none": "Aucun formulaire n’a été ouvert sur cette période.",
      "sub": "Ouverts / envoyés",
      "title": "Formulaires"
    },
    "funnels": {
      "body": "Les étapes d’une page d’atterrissage jusqu’à un formulaire envoyé ou une commande se trouvent dans le module Pages.",
      "link": "Entonnoirs dans le module Pages →",
      "linkRtl": "Entonnoirs dans le module Pages ←",
      "title": "Entonnoirs"
    },
    "legend": {
      "opened": "Ouverts",
      "sent": "Envoyés",
      "views": "Vues",
      "visitors": "Visiteurs (environ)"
    },
    "loading": "Lecture des visites…",
    "measure": {
      "appScreens": "écrans d’app",
      "campaign": "campagnes",
      "clicks": "clics",
      "country": "pays",
      "customer": "clients connectés",
      "device": "appareil",
      "language": "langue",
      "measure": "écran, temps et défilement",
      "perVisitor": "visiteurs qui reviennent",
      "referrer": "l’adresse d’origine complète",
      "source": "sources",
      "views": "vues",
      "visitors": "visiteurs"
    },
    "noReach": {
      "body": "Ce serveur n’a pas d’adresse publique que les visiteurs peuvent ouvrir, donc rien n’est compté. Dès qu’il en aura une, les visites apparaîtront ici en moins d’une minute.",
      "check": "Les visiteurs peuvent-ils atteindre vos pages publiques ?",
      "title": "Les visiteurs ne peuvent pas encore atteindre ce serveur"
    },
    "off": {
      "ask": "Le comptage est désactivé. Demandez aux personnes chargées de la confidentialité de l’activer.",
      "body": "Rien n’est compté sur les personnes qui ouvrent vos pages publiques. Activez le comptage pour voir les visites ici.",
      "title": "Le comptage est désactivé",
      "turnOn": "Activer dans Suivi"
    },
    "overTime": {
      "aria": "Vues et visiteurs par jour, du {from} au {to} : {views} vues et environ {visitors} visiteurs.",
      "showTable": "Afficher en tableau",
      "sub": "Par jour · la ligne pointillée est une estimation",
      "title": "Vues et visiteurs dans le temps"
    },
    "pages": {
      "none": "Aucune page n’a été ouverte sur cette période.",
      "sub": "Pages d’atterrissage et pages du site · vues",
      "title": "Pages les plus vues"
    },
    "products": {
      "aria": "Vues par jour, du {from} au {to}",
      "none": "Rien n’a été regardé sur cette période.",
      "perDay": "Vues par jour",
      "sub": "Vues sur les côtés clients de vos apps",
      "title": "Les plus vus : {label}",
      "titleMany": "Entrées les plus vues"
    },
    "scroll": {
      "all": "Jusqu’en bas",
      "between": "{from}–{to} %"
    },
    "section": {
      "breakdowns": "Répartitions",
      "from": "D’où ils viennent",
      "look": "Ce qu’ils regardent"
    },
    "since": {
      "body": "Non compté avant le {day} · pas de comparaison : le comptage a commencé le {day}.",
      "chip": "depuis le {day}",
      "lead": "Depuis le {day}."
    },
    "sourceKind": {
      "email": "e-mail",
      "search": "recherche",
      "social": "réseaux sociaux"
    },
    "sources": {
      "foot": "Les sources sont des estimations par réseau : avec plusieurs processus serveur, quelques visites comptent comme directes.",
      "none": "Aucune source n’a été comptée sur cette période.",
      "sub": "Vues par site d’où ils venaient",
      "title": "Sources"
    },
    "tile": {
      "counted": "{label} : vues",
      "countedHow": "S’affiche ici dès qu’une app compte combien de fois ses entrées sont regardées, comme ses produits : l’app les marque comme comptées dans son fichier d’app.",
      "countedMany": "Vues dans vos apps",
      "countedNone": "Vues de produits",
      "formsSent": "Formulaires envoyés",
      "views": "Vues",
      "visitors": "Visiteurs",
      "vsPrior": "contre {value} la période précédente",
      "vsPriorAbout": "contre environ {value} la période précédente",
      "vsYear": "contre {value} la même période l’an dernier",
      "vsYearAbout": "contre environ {value} la même période l’an dernier"
    },
    "time": {
      "m1to3": "1 à 3 minutes",
      "m3to10": "3 à 10 minutes",
      "over10m": "Plus de 10 minutes",
      "s10to30": "10 à 30 secondes",
      "s30to1m": "30 secondes à une minute",
      "under10s": "Moins de 10 secondes"
    },
    "value": {
      "direct": "direct",
      "none": "Non indiquée",
      "other": "(autre)",
      "unknown": "Inconnu"
    },
    "where": {
      "everywhere": "Partout en public",
      "label": "Où",
      "landing": "Page d’atterrissage",
      "site": "Votre site · {site}",
      "siteUnnamed": "Votre site",
      "unknownCountry": "adresse privée ou inconnue"
    },
    "width": {
      "between": "{from}–{to} px",
      "over": "{px} px et plus",
      "under": "Moins de {px} px"
    }
  }
} as const;
