// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/fr-FR/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "Solde dû",
    "paid": "Payé",
    "paidInFull": "Payé en totalité",
    "copyLink": "Copier le lien de paiement",
    "emailLink": "Envoyer le lien de paiement par e-mail",
    "record": "Enregistrer un paiement",
    "revoke": "Révoquer",
    "test": "Test",
    "refunded": "Remboursé",
    "linkLine": "Lien de paiement créé le {made} · valable jusqu’au {until}",
    "waitingWith": "Paiement par {way} commencé le {date} · en attente de la banque",
    "waitingPlain": "Un paiement en ligne a commencé le {date} · en attente de la banque",
    "recordedBy": "enregistré par {name}",
    "online": "Paiement en ligne ({service})",
    "listLabel": "Paiements de cet enregistrement",
    "notice": {
      "draft": "Envoyez d’abord la facture. Un paiement ne peut être enregistré que sur une facture envoyée.",
      "private": "Les clients ne peuvent pas joindre ce serveur, les liens de paiement sont donc désactivés. Vous pouvez toujours enregistrer des paiements.",
      "noAddress": "Ce serveur n’a pas encore d’adresse publique, les liens de paiement sont donc désactivés. Définissez-la comme « Adresse dans les liens des e-mails » dans Expéditeurs. Vous pouvez toujours enregistrer des paiements.",
      "update": "Cette table de factures a besoin de la mise à jour de son application pour accepter les paiements en ligne.",
      "voided": "Cette facture a été annulée. Aucun paiement ne peut être accepté.",
      "noCurrency": "Cet enregistrement n’a pas de devise, aucun paiement ne peut donc être enregistré.",
      "unclear": "Le montant de cet enregistrement n’est pas exact dans sa devise, aucun paiement ne peut donc être enregistré.",
      "notPayable": "Cet enregistrement ne peut pas recevoir de paiement pour le moment."
    },
    "by": {
      "bank-transfer": "par virement bancaire",
      "cash": "en espèces",
      "card": "par carte sur notre propre terminal",
      "cheque": "par chèque",
      "other": "d’une autre façon",
      "online": "en ligne"
    },
    "toast": {
      "copied": "Lien de paiement copié.",
      "replaced": "Un nouveau lien de paiement remplace celui créé le {date}.",
      "revoked": "Lien de paiement révoqué. L’ancienne adresse ne fonctionne plus.",
      "recorded": "Paiement de {amount} enregistré.",
      "copyFailed": "Le lien de paiement est créé, mais ce navigateur ne l’a pas copié : {url}",
      "failed": "Cela n’a pas fonctionné : {message}",
      "emailed": "Le lien de paiement est en route vers {to}.",
      "refundRequested": "Remboursement de {amount} demandé.",
      "refundFailed": "Le remboursement de {amount} a échoué : {reason}"
    },
    "moreFor": "Plus pour {ref}",
    "menu": {
      "refund": "Rembourser…"
    },
    "why": {
      "pending": "Ce paiement attend encore la banque.",
      "full": "Ce paiement est entièrement remboursé.",
      "offline": "Ce moyen de paiement ne peut pas être remboursé en ligne. Remboursez le client vous-même.",
      "disputed": "Ce paiement fait l’objet d’un litige. Répondez d’abord au litige dans le tableau de bord {service}.",
      "notTaken": "Aucun argent n’a été prélevé pour ce paiement."
    },
    "disputed": "Litige",
    "disputeLine": "Litige — répondez-y dans le tableau de bord {service}",
    "disputeNote": "Si le litige est perdu, l’argent revient au client. La facture n’est pas modifiée d’elle-même.",
    "disputeClosed": "Le litige est clos. Son issue figure dans le tableau de bord {service}.",
    "needsLook": "À vérifier",
    "demoService": "le service de démonstration",
    "refund": {
      "dispute": "Litige perdu — {amount} rendus au client",
      "provider": "Remboursement de {amount} fait dans le tableau de bord {service}",
      "staff": "Remboursement de {amount} fait dans Adminium",
      "member": "Rétractation du membre : remboursement de {amount}",
      "done": "Effectué",
      "waitingCustomer": "En attente du client",
      "failed": "Échoué",
      "failedNext": "Contactez le client et enregistrez ce que vous convenez.",
      "unanswered": "Sans réponse",
      "unansweredNext": "Le service de paiement n’a jamais répondu : le remboursement a peut-être été effectué. Regardez d’abord là-bas.",
      "cancelled": "Annulé : rien n’a été remboursé",
      "requested": "Demandé",
      "written": "Remboursement de {amount}",
      "disputeWon": "Litige gagné — {amount} sont revenus",
      "undone": "Annulé",
      "by": "Par {person}"
    },
    "partlyRefunded": "Partiellement remboursé",
    "disputeWon": "Le litige a été gagné.",
    "disputeLost": "Le litige a été perdu. {amount} sont retournés au client.",
    "disputeLostPlain": "Le litige a été perdu. L’argent est retourné au client."
  },
  "record": {
    "title": "Enregistrer un paiement",
    "amount": "Montant",
    "way": "Moyen de paiement",
    "wayPh": "Choisir un moyen de paiement",
    "ways": {
      "bank-transfer": "Virement bancaire",
      "cash": "Espèces",
      "card": "Carte sur notre propre terminal",
      "cheque": "Chèque",
      "other": "Autre",
      "till-receipt": "Ticket de caisse"
    },
    "date": "Date",
    "note": "Note",
    "notePh": "Facultatif",
    "approval": "Code d’autorisation",
    "approvalHelp": "Jusqu’à 12 lettres et chiffres.",
    "approvalErr": "Lettres et chiffres uniquement, jusqu’à 12.",
    "last4": "Quatre derniers chiffres",
    "last4Err": "Saisissez uniquement les quatre derniers chiffres.",
    "receipt": "Numéro du ticket",
    "receiptErr": "Saisissez le numéro du ticket de caisse.",
    "cardNumber": "Cela ressemble à un numéro de carte complet. N’écrivez jamais de numéro de carte ici.",
    "amountErr": "Saisissez un montant supérieur à zéro.",
    "overDue": "C’est plus que les {amount} dus.",
    "dateErr": "Le jour du paiement ne peut pas être dans le futur.",
    "pendingWarn": "Un paiement en ligne attend la banque. En enregistrer un autre risque de prendre l’argent deux fois.",
    "cancel": "Annuler",
    "submit": "Enregistrer le paiement",
    "close": "Fermer",
    "failed": "Le paiement n’a pas été enregistré : {message}"
  },
  "notice": {
    "landed": {
      "title": "Paiement reçu",
      "body": "{amount} pour {label}",
      "bodyWith": "{amount} pour {label} par {paidWith}"
    },
    "look": {
      "title": "Un paiement demande votre attention",
      "titleTest": "Un paiement de test demande votre attention",
      "notRecorded": "Payé sur {provider}, non enregistré : {label}",
      "notYet": "Payé sur {provider}, pas encore enregistré : {label}",
      "amount": "Payé sur {provider}, pas le montant demandé : {label}",
      "voided": "Payé sur {provider} après son annulation : {label}",
      "mode": "Payé sur {provider} dans l’autre mode, non retenu : {label}",
      "twice": "Payé deux fois sur {provider} : {label}",
      "missing": "Le paiement enregistré n’y est plus : {label}",
      "refundOwed": "{amount} sont à rendre pour {label}, et rien ne part tout seul. Remboursez ce montant, ou rendez-le autrement.",
      "refundOwedTest": "Le remboursement de {amount} pour {label} n’a pas été effectué. C’est un paiement de test : aucun argent n’est dû.",
      "refundedThere": "Remboursé dans le tableau de bord {provider} : {amount} sur {label}. Enregistré.",
      "refundOwedByHand": "{amount} sont à rendre pour {label}. La somme n’a pas été payée en ligne : rendez-la vous-même.",
      "refundLimitTitle": "Un remboursement n’a pas été envoyé",
      "refundLimit": "Le remboursement de {amount} pour {label} n’a pas été envoyé. {paid} ont été payés en ligne, et {gone} ont déjà été rendus, à la main ou autrement. Au plus {fits} peuvent encore être rendus. Remboursez cette somme, ou marquez-la comme vérifiée.",
      "refundLimitNone": "Le remboursement de {amount} pour {label} n’a pas été envoyé. {paid} ont été payés en ligne, et {gone} ont déjà été rendus, à la main ou autrement. Rien de plus ne peut être rendu. Vérifiez que le client a l’argent, et marquez-le comme vérifié.",
      "refundLook": "{label} a été annulé, puis modifié ou supprimé. {amount} avaient été payés en ligne, et rien n’a été rendu. Vérifiez si la somme est encore due : remboursez-la, ou marquez le paiement comme vérifié.",
      "refundUnanswered": "Le remboursement de {amount} pour {label} a été demandé à {provider}, et aucune réponse n’est arrivée. Il a peut-être été effectué. Regardez d’abord là-bas : si le client a l’argent, marquez le paiement comme vérifié. Sinon, remboursez-le.",
      "refundOwedBy": "{amount} sont à rendre pour {label} avant le {date}, et rien ne part tout seul. Remboursez ce montant, ou rendez-le autrement.",
      "owedDisputed": "{amount} sont à rendre pour {label}. Le paiement est en litige : ne rendez pas la somme autrement. Répondez au litige : s’il est gagné, Adminium envoie l’argent tout seul. Ou acceptez-le chez {provider} : la banque rend alors l’argent, et plus rien n’est dû.",
      "owedDisputedBy": "{amount} sont à rendre pour {label} avant le {date}. Le paiement est en litige : ne rendez pas la somme autrement. Répondez au litige : s’il est gagné, Adminium envoie l’argent tout seul. Ou acceptez-le chez {provider} : la banque rend alors l’argent, et plus rien n’est dû.",
      "owedDisputedTest": "Le remboursement de {amount} pour {label} attend la décision d’un litige. C’est un paiement de test : aucun argent n’est dû.",
      "owedThenDisputed": "{amount} sont à rendre pour {label}, et le paiement est en litige. Ne rendez pas la somme autrement tant que le litige est ouvert. S’il est gagné, vous êtes prévenu de nouveau. S’il est perdu, la banque rend l’argent, et plus rien n’est dû.",
      "owedDueTitle": "Un remboursement arrive à échéance",
      "owedDue": "{amount} pour {label} sont à rendre avant le {date}, et le paiement est toujours en litige. Ne rendez pas la somme autrement : répondez au litige, ou acceptez-le chez {provider}, et la banque rend l’argent.",
      "owedLongTitle": "Un litige est toujours ouvert",
      "owedLong": "{amount} sont toujours à rendre pour {label}, et le litige est ouvert depuis {days} jours. Regardez chez {provider} où il en est. S’il a été gagné, remboursez-y la somme. S’il a été perdu, la banque a rendu l’argent, et plus rien n’est dû.",
      "paidTwiceTitle": "Un remboursement a peut-être été versé deux fois",
      "paidTwice": "Le remboursement de {amount} pour {label} a été marqué comme vérifié, puis le litige a été perdu : la banque a aussi rendu {back} au client. Si vous avez rendu la somme autrement, les deux ont été versés. Demandez au client d’en rendre un.",
      "paidTwiceTest": "Le remboursement de {amount} pour {label} a été marqué comme vérifié, puis le litige a été perdu. C’est un paiement de test : aucun argent n’a été versé."
    },
    "key": {
      "title": "{provider} a refusé la clé",
      "body": "Les paiements sont suspendus jusqu’à ce qu’une clé valide soit enregistrée."
    },
    "webhook": {
      "title": "Le webhook de {provider} est silencieux",
      "body": "Aucun événement depuis le {date}. Les paiements sont trouvés en interrogeant, plus lentement.",
      "bodyNever": "Aucun événement réel n’est encore arrivé. Les paiements sont trouvés en interrogeant, plus lentement."
    },
    "reads": {
      "title": "Adminium interroge {provider} moins souvent",
      "body": "La moitié des lectures que {provider} permet ce mois-ci est utilisée."
    },
    "keysRemoved": {
      "title": "Les clés {provider} ont été supprimées",
      "body": "Par {by}. Aucun paiement ne démarre avec {provider} tant que de nouvelles clés ne sont pas enregistrées."
    },
    "redirect": {
      "account": "Une clé de paiement appartient maintenant à un autre compte",
      "bank": "Les coordonnées bancaires pour les virements ont changé",
      "payAddress": "L’adresse de paiement a changé",
      "body": "Avant {from} · maintenant {to} · par {by}",
      "byTo": "Maintenant {to} · par {by}",
      "byOnly": "Par {by}"
    },
    "refundFailed": {
      "title": "Remboursement échoué",
      "titleTest": "Remboursement de test échoué",
      "body": "{amount} vers {paidWith}",
      "bodyUnanswered": "{amount} vers {paidWith}. Le service de paiement n’a jamais répondu : le remboursement a peut-être été effectué. Regardez d’abord là-bas."
    },
    "dispute": {
      "title": "Litige ouvert",
      "titleTest": "Litige de test ouvert",
      "body": "{label} · réponse avant le {date}",
      "bodyNoDate": "{label} · répondez-y dans le tableau de bord {provider}",
      "lostTitle": "Litige perdu",
      "lostTitleTest": "Litige de test perdu",
      "lostBody": "{label} · {amount} rendus au client"
    },
    "appPayablesChanged": {
      "title": "{app} a été désactivée pour les paiements",
      "body": "Sa mise à jour a changé la façon dont ses paiements sont encaissés. Vérifiez-la dans Paiements et réactivez-la."
    },
    "appRecordByWider": {
      "title": "Plus de personnes peuvent enregistrer des paiements dans {app}",
      "body": "Sa mise à jour a changé qui peut enregistrer un paiement à la main. Les paiements en ligne continuent comme avant. Vérifiez qui a quel rôle si vous voulez que moins de personnes puissent le faire."
    },
    "appMembershipsChanged": {
      "title": "Les abonnements de {app} ont été désactivés",
      "body": "Sa mise à jour a changé la façon dont ses abonnements sont tenus. Vérifiez-les dans Paiements et réactivez-les."
    },
    "cardTesting": {
      "title": "Les paiements de vos applications sont en pause",
      "body": "Des cartes ont été refusées depuis {count} adresses différentes en moins d'une heure : quelqu'un semble tester des cartes volées. Les paiements lancés depuis les écrans de vos applications sont en pause pendant une heure ; les liens de paiement que vous envoyez fonctionnent toujours. Vous pouvez les reprendre dans Paiements."
    },
    "autoRefund": {
      "title": "Remboursé automatiquement",
      "titleTest": "Paiement de test remboursé automatiquement",
      "body": "{amount} pour {label}, après son annulation gratuite dans {app}"
    },
    "memberships": {
      "title": "Des adhésions demandent votre attention",
      "looks": "Adhésions de {app} qui demandent votre attention : {n}.",
      "prices": "Adhésions de {app} à un prix fixé chez {provider}, et non à l’une de ses formules : {n}.",
      "pastDue": "Adhésions de {app} en retard de paiement : {n}.",
      "stuck": "Événements liés aux adhésions qui n’ont pas pu être réglés : {n}.",
      "chargedAfter": "Abonnements de {app} que PayPal a continué à prélever après la résiliation : {n}. Ils sont maintenant résiliés pour de bon et rien n’a été remboursé. Voyez Paiements → Abonnements et remboursez ce qui a été prélevé après chaque résiliation.",
      "selfDeleted": "Abonnements de {app} toujours prélevés alors que la personne qui paie a supprimé ses propres données : {n}. Elle ne peut plus se connecter pour résilier. Rien n’a été résilié ni remboursé. Voyez Paiements → Abonnements, résiliez chacun d’eux et remboursez ce qui a été prélevé depuis.",
      "refundOwedTitle": "Un remboursement est dû",
      "refundOwed": "Un membre de {app} s’est rétracté et le service de paiement n’a pas rendu {amount}. Remboursez ce montant autrement, par virement par exemple, d’ici le {date}.",
      "refundOwedEnded": "Une adhésion de {app} a été terminée avec un remboursement, et le service de paiement n’a pas rendu {amount}. Remboursez de nouveau plus tard dans Paiements, ou rendez la somme autrement.",
      "noticeOwed": "Une adhésion à {app} a pris fin après préavis, et le service de paiement n’a pas rendu {amount} pour la période qui suivait. Remboursez ce montant autrement, par virement par exemple, d’ici le {date}.",
      "noticeByHand": "Une adhésion à {app} a pris fin après préavis. {amount} ont été encaissés à la main pour la période qui suivait : rendez-les de la même façon, d’ici le {date}.",
      "refusedOwed": "Une personne que {app} n’admet plus a payé une adhésion, et le service de paiement n’a pas rendu {amount}. Remboursez ce montant autrement, par virement par exemple, d’ici le {date}.",
      "turnedAwayTitle": "Une adhésion a été refusée",
      "turnedAway": "Une personne que {app} n’admet plus a payé une adhésion. Elle n’a pas été ouverte, et la somme payée est rendue automatiquement.",
      "turnedAwayBefore": "Une adhésion à {app} a été arrêtée avant son premier paiement, car la personne n’est plus admise. Rien n’a été débité.",
      "noticeSumTitle": "Un remboursement annoncé a changé",
      "noticeSum": "Un membre de {app} a donné son préavis, et on lui a annoncé {before} de remboursement le {date}. Après un remboursement fait depuis, c’est {amount}. Il en a été informé.",
      "pauseFeeOwed": "Une pause chez {app} a été annulée avant son début et le service de paiement n’a pas rendu ses frais de {amount}. Remboursez-les autrement, par virement par exemple.",
      "pauseFeeByHand": "Une pause chez {app} a été annulée avant son début. Ses frais de {amount} ont été encaissés à la main : rendez-les de la même façon.",
      "endedTalking": "Une adhésion a pris fin ici, mais son abonnement chez {provider} envoie encore des nouvelles. Vérifiez que {provider} ne le facture plus.",
      "silent": "Des adhésions ont été renouvelées chez {provider} sans qu’aucune nouvelle n’arrive. Les renouvellements sont retrouvés en interrogeant le service, plus lentement.",
      "putRight": "Lignes de membres de {app} qui ne correspondaient plus à leurs adhésions, désormais corrigées : {n}.",
      "cancelForm": "Une résiliation via le formulaire de {app} ne correspondait d’elle-même à aucun abonnement. Recherchez {name} ({address}) et vérifiez auprès du membre à l’adresse enregistrée avant d’agir.",
      "cancelFormSerious": "{name} ({address}) a résilié son abonnement à {app} pour un motif grave : « {reason} ». Il prend fin le {ends}, sauf si vous acceptez le motif et y mettez fin plus tôt. Vérifiez auprès du membre à l’adresse enregistrée, puis décidez dans Paiements → Abonnements : le membre reçoit votre décision par e-mail.",
      "cancelFormSeriousWaiting": "Une résiliation de {app} pour motif grave attend la décision du propriétaire.",
      "cancelLetterSerious": "Une résiliation de {app} pour motif grave, reçue par courrier ou par e-mail, attend votre décision dans Paiements → Abonnements.",
      "turnedAwayTest": "Une adhésion de test à {app} a été arrêtée, car son membre n’est plus admis. Aucun argent n’a été versé.",
      "noticeSumTest": "Un membre de {app} avec une adhésion de test a donné son préavis et a appris que {before} seraient rendus le {date}. Après un remboursement de test fait depuis, ce sont {amount}. Aucun argent réel n’est rendu.",
      "withdrewByHand": "Un membre de {app} s’est rétracté. Sur ce qui a été payé à la main, {amount} sont à rendre : rendez-les de la même façon, d’ici le {date}, moins ce que vous avez déjà rendu.",
      "owedUnsentBy": "{amount} sont dus à un membre de {app} d’ici le {date}. Adminium ne les a pas envoyés de lui-même, car une partie a peut-être déjà été rendue. Regardez d’abord dans le service de paiement, puis remboursez ce qui manque, ou payez-le autrement.",
      "owedUnsent": "{amount} sont dus à un membre de {app}. Adminium ne les a pas envoyés de lui-même, car une partie a peut-être déjà été rendue. Regardez d’abord dans le service de paiement, puis remboursez ce qui manque, ou payez-le autrement.",
      "everyEndedTitle": "Tous les abonnements se terminent",
      "everyEnded": "{app} : chaque abonnement se termine à la fin de sa période payée. Abonnements : {n}.",
      "everyEndedUntil": "{app} : chaque abonnement se termine à la fin de sa période payée. Abonnements : {n}. Annulable jusqu’au {date}.",
      "everyUndoneTitle": "Les abonnements se renouvellent de nouveau",
      "everyUndone": "{app} : la fin de tous les abonnements a été annulée. Abonnements qui se renouvellent comme avant : {n}.",
      "everyUndoneExcept": "{app} : la fin de tous les abonnements a été annulée. Abonnements qui se renouvellent comme avant : {n}. Se terminent quand même : résiliés par le membre : {own} ; terminés auprès du service de paiement : {atOnce} ; jours payés écoulés : {over}.",
      "everyStoppedTitle": "Il reste des abonnements",
      "everyStopped": "{app} : la fin de tous les abonnements s’est arrêtée après plusieurs essais. Abonnements encore à terminer : {n}. « Réessayer » dans Studio, sous Paiements, reprend avec eux.",
      "everyUndoStopped": "{app} : l’annulation de la fin de tous les abonnements s’est arrêtée après plusieurs essais. Abonnements pas encore rétablis : {n}. « Réessayer » dans Studio, sous Paiements, reprend avec eux."
    },
    "serviceSaid": "Le service de paiement a répondu : « {said} »"
  },
  "refund": {
    "step1": "Étape 1 sur 2",
    "step2": "Étape 2 sur 2",
    "title": "Rembourser un paiement",
    "close": "Fermer",
    "amount": "Montant",
    "full": "Total",
    "part": "Partiel",
    "upTo": "Jusqu’à {amount} peuvent être remboursés",
    "reason": "Motif",
    "reasons": {
      "requested_by_customer": "Demandé par le client",
      "duplicate": "Doublon",
      "fraudulent": "Frauduleux",
      "other": "Autre"
    },
    "note": "Note",
    "notePh": "Facultatif",
    "goesBack": "Retourne vers {paidWith}. En général 5 à 10 jours.",
    "goesBackPlain": "Retourne par le moyen de paiement utilisé. En général 5 à 10 jours.",
    "cancel": "Annuler",
    "continue": "Continuer",
    "question": "Rembourser {amount} vers {paidWith} ?",
    "questionPlain": "Rembourser {amount} ?",
    "cantUndo": "Cette action est irréversible.",
    "back": "Retour",
    "submit": "Rembourser",
    "failed": "Le remboursement n’a pas été demandé : {message}",
    "lost": "Aucune réponse n’est revenue. Appuyez à nouveau sur Rembourser : c’est le même remboursement qui est demandé, jamais un second.",
    "refusal": {
      "inApp": "Remboursez ce paiement dans son application, où ses remboursements sont tenus.",
      "owedGiven": "Ce remboursement a déjà été fait ou est en cours. Plus rien n’est dû.",
      "overLimit": "{paid} ont été payés en ligne, et {gone} ont déjà été rendus, à la main ou autrement. Au plus {fits} peuvent encore être rendus. Rien n’a été envoyé.",
      "overLimitNone": "{paid} ont été payés en ligne, et {gone} ont déjà été rendus, à la main ou autrement. Rien de plus ne peut être rendu. Rien n’a été envoyé.",
      "changed": "Un autre remboursement de ce paiement a été fait entre-temps. Vérifiez ce qui reste avant de rembourser davantage."
    },
    "given": "Déjà remboursé : {amount} le {day}"
  },
  "member": {
    "action": {
      "cancel": "Résilier à la fin de la période",
      "cancelNow": "Résilier maintenant",
      "change": "Changer de formule au renouvellement",
      "desk": "Encaisser à l’accueil",
      "endTrial": "Terminer cet essai plus tôt",
      "movePrice": "Passer au nouveau prix de la formule",
      "pause": "Mettre en pause",
      "refund": "Rembourser une période",
      "resume": "Reprendre",
      "undoCancel": "Annuler la résiliation",
      "undoPause": "Annuler la pause",
      "upgrade": "Monter en gamme maintenant",
      "recordCancel": "Enregistrer une résiliation reçue par courrier ou e-mail"
    },
    "back": "Retour",
    "cancel": {
      "body": "L’adhésion se termine le {date}. Le membre garde l’accès jusqu’au {last} et reçoit un e-mail.",
      "bodyPlain": "L’adhésion se termine à la fin de la période que le membre a payée. Le membre reçoit un e-mail.",
      "done": "L’adhésion se termine le {date}.",
      "donePlain": "L’adhésion se termine à la fin de sa période.",
      "submit": "Résilier à la fin"
    },
    "cancelNow": {
      "accessEnds": "L’accès s’arrête maintenant.",
      "amount": "Montant",
      "amountErr": "Saisissez un montant supérieur à zéro et d’au plus {amount}.",
      "done": "L’adhésion est terminée.",
      "doneOwed": "L’adhésion est terminée. Un remboursement de {amount} est dû au membre : le service de paiement ne l’a pas versé.",
      "doneNothingLeft": "L’adhésion est terminée. Rien de plus n’a été remboursé : la somme payée a déjà été rendue.",
      "doneRefund": "L’adhésion est terminée. {amount} est en cours de remboursement.",
      "keep": "Garder l’adhésion",
      "nothingOnline": "Rien n’a été payé en ligne pour la période en cours, donc rien n’est remboursé ici.",
      "of": "sur {amount} payés pour cette période",
      "question": "Terminer cette adhésion maintenant ? Rien n’est remboursé.",
      "questionRefund": "Terminer cette adhésion maintenant et rembourser {amount} ?",
      "refund": "Rembourser la partie non utilisée",
      "title": "Résilier cette adhésion maintenant",
      "doneDisputed": "L’adhésion est terminée. Un remboursement de {amount} est dû, et le paiement est en litige. Ne le versez pas autrement : si le litige est gagné, Adminium envoie l’argent tout seul.",
      "doneWithdrew": "Le membre s’est rétracté au même moment. Sa rétractation décide de ce qui est rendu.",
      "doneWithdrewRefund": "Le membre s’est rétracté au même moment. Sa rétractation rend {amount}, et rien ne s’y ajoute."
    },
    "cantUndo": "Cette action est irréversible.",
    "change": {
      "done": "Le passage à {plan} est réservé.",
      "note": "La nouvelle formule commence au renouvellement du {date}, plus chère ou moins chère. Seul « Passer au nouveau prix de la formule » attend 30 jours après un e-mail.",
      "notePlain": "La nouvelle formule commence au prochain renouvellement, plus chère ou moins chère. Seul « Passer au nouveau prix de la formule » attend 30 jours après un e-mail.",
      "plan": "Formule",
      "submit": "Réserver le changement",
      "title": "Changer de formule au renouvellement",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "Actuellement sur {plan} · {price}.",
      "nowPlain": "Actuellement sur {plan}.",
      "choose": "Choisir une formule"
    },
    "close": "Fermer",
    "continue": "Continuer",
    "desk": {
      "amount": "Montant",
      "bank": "Virement bancaire",
      "bankHint": "Arrivé sur votre compte",
      "card": "Terminal de paiement",
      "cardHint": "Votre propre terminal de paiement",
      "cash": "Espèces",
      "till": "Ticket de caisse",
      "tillHint": "Payé à votre propre caisse : le numéro du ticket est nécessaire",
      "cashHint": "Compté à l’accueil",
      "done": "{amount} enregistré · Accueil · {way}",
      "fixed": "fixé par la formule",
      "reference": "Référence",
      "receipt": "Numéro du ticket",
      "submit": "Enregistrer {amount}",
      "title": "Encaisser à l’accueil",
      "way": "Moyen"
    },
    "dismiss": "Annuler",
    "endTrial": {
      "done": "L’essai se termine le {date}.",
      "helper": "Au moins 3 jours à partir d’aujourd’hui.",
      "mail": "Le membre reçoit un e-mail avec un lien pour garder son adhésion.",
      "on": "L’essai se termine le",
      "submit": "Terminer l’essai le {date}",
      "submitPlain": "Terminer l’essai",
      "title": "Terminer cet essai plus tôt",
      "tooSoon": "Choisissez un jour au moins 3 jours à partir d’aujourd’hui."
    },
    "endedOn": "Terminée le {date}",
    "ends": "Se termine le {date} : accès jusqu’au {last}.",
    "endsPlain": "Se termine à la fin de sa période.",
    "error": {
      "failed": "Cela n’a pas fonctionné : {message}",
      "notNow": "Impossible de faire cela sur cette adhésion pour le moment. Regardez à nouveau.",
      "notSupported": "Ce service de paiement ne peut pas faire cela.",
      "notUpgrade": "Cette formule n’est pas une montée en gamme.",
      "needsMember": "Le membre doit approuver ce changement auprès du service de paiement. Demandez-lui de changer de formule sur sa page d’adhésion.",
      "plan": "Cette formule n’existe pas.",
      "samePlan": "Le membre a déjà cette formule.",
      "samePrice": "Le membre paie déjà ce prix.",
      "serviceAway": "Le service de paiement n’a pas répondu. Rien n’a changé. Réessayez plus tard.",
      "serviceRefused": "Le service de paiement a refusé, et rien n’a changé. Il a répondu : « {reason} »"
    },
    "kind": {
      "difference": "Différence de montée en gamme",
      "fee": "Frais d’inscription",
      "period": "Période",
      "trial": "Crédits d’essai"
    },
    "label": "Adhésion",
    "lapsed": "Le renouvellement a échoué et le service de paiement a abandonné. Le membre peut revenir en payant.",
    "look": {
      "amount": "Une période a été facturée d’un autre montant que le prix que garde cette adhésion.",
      "chargedAfter": "PayPal a continué à prélever après la résiliation du membre. L’adhésion est maintenant résiliée pour de bon. Remboursez ce qui a été prélevé après la résiliation.",
      "selfDeleted": "La personne qui paie a supprimé ses propres données et le service de paiement a continué à la prélever. Elle ne peut plus se connecter pour résilier. Résiliez l’adhésion et remboursez ce qui a été prélevé depuis ce jour : le journal d’activité en indique la date. Adminium n’a rien résilié ni remboursé.",
      "binding": "L’abonnement chez le service de paiement n’est pas celui de l’inscription à cette adhésion. Le membre n’a pas d’accès tant que personne n’a regardé.",
      "discounted": "Une remise s’applique chez le service de paiement. Le membre n’a pas d’accès tant que personne n’a regardé.",
      "foreign": "L’abonnement a été modifié chez le service de paiement d’une façon qu’Adminium ne pratique jamais. Le membre n’a pas d’accès tant que personne n’a regardé.",
      "mapping": "Les adhésions de l’application n’ont pas pu être lues.",
      "noMoney": "Une période est marquée payée chez le service de paiement sans paiement derrière.",
      "other": "Quelque chose dans cette adhésion demande un examen.",
      "periodCount": "Cette formule comporte un nombre fixe de paiements, et le membre a changé de formule en cours de route. Adminium ne peut pas savoir combien ont été payés sur celle-ci et n’a pas mis fin à l’abonnement. Comptez-les, et résiliez-le une fois le dernier payé.",
      "price": "Le service de paiement facture un autre prix que celui que garde cette adhésion.",
      "second": "Un second abonnement pour cette adhésion a été trouvé chez le service de paiement : il a été annulé et ce qu’il avait prélevé remboursé."
    },
    "more": "Plus",
    "movePrice": {
      "body": "Le nouveau prix s’applique au premier renouvellement du membre au moins 30 jours après l’e-mail d’aujourd’hui.",
      "done": "Le membre passe au nouveau prix de la formule.",
      "note": "Le membre reçoit aujourd’hui un e-mail avec un lien pour résilier. Sur PayPal, il l’approuve chez PayPal ; d’ici là, il garde son prix.",
      "submit": "Passer au nouveau prix",
      "offered": "Le nouveau prix est proposé. Il ne s’applique qu’une fois que le membre l’accepte.",
      "bodyConsent": "Un prix plus élevé est proposé : il s’applique au premier renouvellement au moins 30 jours après l’e-mail d’aujourd’hui, et seulement si le membre accepte. Un prix plus bas n’a pas besoin d’accord.",
      "noteConsent": "Le membre reçoit un e-mail aujourd’hui et accepte une fois connecté. Celui qui n’accepte jamais garde son prix."
    },
    "nextPlan": "{plan} à partir du {date}, réservé",
    "nextPlanPlain": "{plan} à partir du prochain renouvellement, réservé",
    "noPeriods": "Aucune période pour l’instant.",
    "notice": {
      "signup": "Une page d’inscription est ouverte. Rien n’est facturé tant que le membre ne l’a pas terminée.",
      "signupUntil": "Une page d’inscription est ouverte jusqu’au {date}. Rien n’est facturé tant que le membre ne l’a pas terminée.",
      "request": "Une résiliation pour motif grave attend la décision d’un propriétaire dans Paiements → Abonnements. La fin ordinaire s’applique d’ici là."
    },
    "paidThrough": "Payée jusqu’au {date}",
    "pastDue": "Le renouvellement du {date} a échoué. La règle en cas d’échec décide combien de temps le membre garde l’accès.",
    "pastDuePlain": "Le dernier renouvellement a échoué. La règle en cas d’échec décide combien de temps le membre garde l’accès.",
    "pause": {
      "body": "Le membre garde l’accès jusqu’au {last}. À partir du {from}, rien n’est facturé jusqu’à la reprise. Reprendre démarre une nouvelle période payée ce jour-là.",
      "bodyPlain": "Rien n’est facturé à partir de la fin de la période payée jusqu’à la reprise. Reprendre démarre une nouvelle période payée ce jour-là.",
      "done": "L’adhésion est en pause à partir du {date}.",
      "donePlain": "L’adhésion se met en pause à la fin de sa période.",
      "note": "La pause commence à la fin de la période que le membre a payée. Le membre reçoit un e-mail.",
      "submit": "Mettre en pause à partir du {date}",
      "title": "Mettre cette adhésion en pause"
    },
    "pausedSince": "En pause depuis le {date}",
    "pausesFrom": "En pause à partir du {date}. Rien n’est facturé jusqu’à ce que quelqu’un reprenne.",
    "pausesUntil": "En pause du {date} au {until}, à la demande du membre. Reprend d’elle-même.",
    "periods": "Périodes",
    "periodsLabel": "Périodes de cette adhésion",
    "priceMove": "Passe au nouveau prix de la formule à partir du {date}",
    "quantity": "{count} places",
    "record": "Fiche d’Adminium",
    "refund": {
      "ends": "Rembourser toute la période la termine : les cours qui en viennent sont repris.",
      "which": "Quelle période"
    },
    "rehearse": {
      "band": "Adhésion de test — vous seul la voyez",
      "cancels": "Résilier chez le service de paiement",
      "cancelsLine": "Comme si le membre avait résilié là-bas : l’adhésion se termine à la fin de sa période.",
      "dispute": "Ouvrir un litige sur le dernier paiement",
      "disputeLine": "Un litige de test s’ouvre sur la dernière période payée.",
      "done": "Fait : {step}. Le panneau du membre montre le nouvel état.",
      "endTrial": "Terminer l’essai maintenant",
      "endTrialLine": "L’essai se termine maintenant, comme son dernier jour le terminerait.",
      "fails": "Faire échouer le prochain renouvellement",
      "failsLine": "La carte de test est refusée ; la règle en cas d’échec s’applique.",
      "givesUp": "Faire abandonner le service de paiement",
      "givesUpLine": "Le service cesse de relancer le renouvellement échoué ; l’adhésion expire.",
      "label": "Panneau de test",
      "live": "La répétition demande le mode test. Vos vrais membres ne sont jamais touchés.",
      "next": "Passer au prochain renouvellement",
      "nextLine": "Le renouvellement est payé ; une nouvelle période commence.",
      "nextLinkLine": "La prochaine période par lien de paiement est inscrite comme due maintenant.",
      "pay": "Payer ce qui a échoué",
      "payLine": "Le membre paie le renouvellement échoué avec une carte de test valide.",
      "sample": "Membre fictif",
      "title": "Répéter"
    },
    "renews": "Se renouvelle le {date} · {amount} · {way}",
    "renewsLink": "Se renouvelle par lien de paiement · {amount} · la période à partir du {date}",
    "resume": {
      "body": "Une nouvelle période payée commence aujourd’hui. Le membre reçoit un e-mail.",
      "done": "L’adhésion est de nouveau active.",
      "title": "Reprendre cette adhésion"
    },
    "row": {
      "disputed": "Litige ouvert : décidez à sa clôture",
      "due": "Due à partir du {date}",
      "failed": "Le renouvellement a échoué",
      "failedWhy": "Le renouvellement a échoué : {message}",
      "disputedOn": "Litige ouvert le {date} : décidez à sa clôture"
    },
    "state": {
      "disputed": "Contesté",
      "due": "Dû",
      "failed": "Échoué",
      "open": "En cours",
      "paid": "Payé",
      "refunded": "Remboursé",
      "void": "Annulé"
    },
    "status": {
      "current": "Active",
      "ended": "Terminée",
      "ending": "Se termine",
      "firstPayment": "En attente du premier paiement",
      "scheduled": "Commence plus tard",
      "lapsed": "Expirée",
      "pastDue": "En retard",
      "paused": "En pause",
      "pausing": "Pause prévue",
      "signupClosed": "Inscription fermée",
      "signupOpen": "Inscription ouverte",
      "trial": "Essai"
    },
    "step1": "Étape 1 sur 2",
    "step2": "Étape 2 sur 2",
    "test": "Test",
    "testBand": "Adhésion de test — données fictives uniquement",
    "trialCard": "L’essai se termine le {date} · premier prélèvement {amount} · {way}",
    "startsOn": "Commence le {date} · premier paiement {amount} · rien n’est prélevé ni ouvert avant",
    "trialNoCard": "L’essai se termine le {date} · pas encore de carte",
    "undoCancel": {
      "body": "L’adhésion se renouvelle le {date} comme avant.",
      "bodyPlain": "L’adhésion se renouvelle comme avant.",
      "done": "La résiliation est annulée."
    },
    "undoPause": {
      "body": "La pause prévue à partir du {date} est annulée. L’adhésion se renouvelle comme avant.",
      "done": "La pause est annulée."
    },
    "way": {
      "desk": "Accueil",
      "link": "Lien de paiement",
      "online": "En ligne · {service}",
      "trial": "Sans carte"
    },
    "every": {
      "day": "{count, plural, one {jour} other {# jours}}",
      "week": "{count, plural, one {semaine} other {# semaines}}",
      "month": "{count, plural, one {mois} other {# mois}}",
      "year": "{count, plural, one {an} other {# ans}}"
    },
    "graceEnds": "Le délai de grâce se termine le {date} : le membre garde l’accès jusque-là.",
    "upgrade": {
      "title": "Monter en gamme maintenant",
      "submit": "Monter en gamme maintenant",
      "dueNow": "Dû maintenant",
      "until": "pour les jours jusqu’au {date}",
      "then": "Puis à chaque période",
      "note": "Ce qui est dû maintenant est une période à part, réglée à l’accueil ou par lien de paiement. Le membre passe à la nouvelle formule une fois qu’elle est payée.",
      "done": "La montée en gamme vers {plan} est faite. Le membre y passe une fois le montant dû payé."
    },
    "letter": {
      "title": "Enregistrer une résiliation reçue par courrier ou e-mail",
      "day": "Reçue le",
      "late": "Elle ne peut pas être arrivée plus tard que maintenant.",
      "time": "À",
      "kind": "Type de résiliation",
      "ordinary": "Ordinaire",
      "ordinaryHint": "À la fin de la période en cours à sa réception, ou de la durée minimale.",
      "extraordinary": "Pour motif grave",
      "extraordinaryHint": "La fin ordinaire est fixée tout de suite ; un propriétaire statue sur le motif.",
      "reason": "Le motif, tel que le membre l’a donné",
      "reasonHelp": "Seuls les propriétaires le lisent. N’indiquez jamais une maladie que le membre n’a pas nommée.",
      "reasonMissing": "Indiquez le motif.",
      "endsOn": "Fin demandée",
      "endsOnHelp": "Laissez vide pour la date la plus proche possible.",
      "mail": "Le membre reçoit par e-mail un accusé avec le moment de réception et la date de fin de l’abonnement.",
      "submit": "Enregistrer la résiliation",
      "doneSerious": "Enregistrée. La fin ordinaire est fixée, et un propriétaire statue sur le motif grave.",
      "donePlain": "La résiliation est enregistrée.",
      "done": "La résiliation est enregistrée : l’abonnement prend fin le {date}."
    },
    "cancelledForm": "Résilié via la page de résiliation, sans connexion, le {date}. Le membre reçoit un e-mail 3 jours avant la fin.",
    "cancelledLetter": "Résilié par un courrier ou e-mail reçu le {date}.",
    "cancelledMember": "Résilié par le membre le {date}.",
    "offer": {
      "waiting": "Nouveau prix {amount} proposé à partir du {date} : le membre n’a pas encore accepté et garde {previous} d’ici là.",
      "accepted": "Le membre a accepté le nouveau prix {amount} le {date}."
    },
    "serviceSaid": "Le service de paiement a répondu : « {reason} »"
  }
} as const;
