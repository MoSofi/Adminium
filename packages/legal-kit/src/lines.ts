// SPDX-License-Identifier: MIT
/**
 * The fixed lines the law asks of a checkout, per kind of contract, in every
 * language shipped. An app places them; it never words or translates them, so
 * no skin, no owner text and no app copy can soften one:
 *
 *   - the contract button's words (§ 312j(3) BGB: the button that makes a paid
 *     contract must say so; without it no contract is formed, § 312j(4));
 *   - the two withdrawal buttons (§ 356a BGB);
 *   - a "no right of withdrawal" line per exception (Art. 246a § 1(3) Nr. 1
 *     EGBGB asks the trader to say that no right exists, not that an item
 *     "can't be returned");
 *   - the express request to start a service early (§ 356(5), § 357a(2) BGB);
 *   - the steps to the contract, whether its text is kept, how to correct an
 *     entry and the languages (Art. 246c EGBGB);
 *   - the lines at the start of a checkout, on delivery and payment
 *     (§ 312j(1) BGB), and the headings of the summary above the button
 *     (§ 312j(2) BGB).
 *
 * German follows the statute's own words where it has them ("zahlungspflichtig
 * bestellen"); French, Danish and Czech follow their own transpositions of
 * Art. 8(2) of Directive 2011/83/EU; English, Arabic and Chinese an equally
 * plain wording. Product research, not legal advice: every line waits for a
 * person's legal review, and for a native speaker's.
 */
import type { InEvery, Locale } from './locales.js';

// ── the contract button ─────────────────────────────────────────────────────

/**
 * What a contract button does:
 *   - `order`: order goods or food (Print Shop, Online Shop, Ordering, Events);
 *   - `book`: book a service, a stay or a visit with a price (Bookings, Hotel, Clinic);
 *   - `buy`: buy a gift card or a pack;
 *   - `acceptQuote`: accept a quote online (Sales CRM, Print Shop's delivery quote);
 *   - `acceptQuoteAndSign`: accept a proposal and sign it (Client Portal);
 *   - `orderWork`: order work to be done, from the lines somebody chose (a
 *     repair, a treatment, an alteration), on a status page;
 *   - `approve`: agree to something that costs nothing: no duty to pay arises
 *     at this press;
 *   - `bookPrepaid`: book a visit already paid for (from a pack): no duty to pay
 *     arises at this press, so plain "Book".
 */
export const BUTTON_KINDS = ['order', 'book', 'buy', 'acceptQuote', 'acceptQuoteAndSign', 'orderWork', 'bookPrepaid', 'approve'] as const;
export type ButtonKind = (typeof BUTTON_KINDS)[number];

/** The kinds whose press makes a paid contract: the ones § 312j(3) and Art. 246c speak to. */
export type ContractKind = Exclude<ButtonKind, 'bookPrepaid' | 'approve'>;
export const CONTRACT_KINDS: readonly ContractKind[] = ['order', 'book', 'buy', 'acceptQuote', 'acceptQuoteAndSign', 'orderWork'];

/** The kinds with words of their own beside the button: accepting and signing, and ordering work from its lines, are told as accepting a quote is. */
export type StepKind = Exclude<ContractKind, 'acceptQuoteAndSign' | 'orderWork'>;
export const stepKindOf = (kind: ContractKind): StepKind => (kind === 'acceptQuoteAndSign' || kind === 'orderWork' ? 'acceptQuote' : kind);

/** The contract button's words. Never with the amount in them: the amount stands beside the button. */
export const BUTTON_WORDS: InEvery<Record<ButtonKind, string>> = {
  'en-US': {
    order: 'Order and pay',
    book: 'Book and pay',
    buy: 'Buy and pay',
    acceptQuote: 'Accept and pay',
    acceptQuoteAndSign: 'Accept and sign',
    orderWork: 'Place the order: I agree to pay',
    bookPrepaid: 'Book',
    approve: 'Approve',
  },
  'de-DE': {
    order: 'Zahlungspflichtig bestellen',
    book: 'Zahlungspflichtig buchen',
    buy: 'Zahlungspflichtig bestellen',
    acceptQuote: 'Angebot zahlungspflichtig annehmen',
    acceptQuoteAndSign: 'Angebot zahlungspflichtig annehmen und unterschreiben',
    orderWork: 'Auftrag zahlungspflichtig erteilen',
    bookPrepaid: 'Buchen',
    approve: 'Zustimmen',
  },
  'fr-FR': {
    order: 'Commande avec obligation de paiement',
    book: 'Réservation avec obligation de paiement',
    buy: 'Commande avec obligation de paiement',
    acceptQuote: 'Accepter le devis avec obligation de paiement',
    acceptQuoteAndSign: 'Accepter le devis avec obligation de paiement et signer',
    orderWork: 'Passer la commande avec obligation de paiement',
    bookPrepaid: 'Réserver',
    approve: 'Approuver',
  },
  'da-DK': {
    order: 'Ordre med betalingsforpligtelse',
    book: 'Booking med betalingsforpligtelse',
    buy: 'Ordre med betalingsforpligtelse',
    acceptQuote: 'Accepter tilbuddet med betalingsforpligtelse',
    acceptQuoteAndSign: 'Accepter tilbuddet med betalingsforpligtelse og underskriv',
    orderWork: 'Bestil arbejdet med betalingsforpligtelse',
    bookPrepaid: 'Book',
    approve: 'Godkend',
  },
  'cs-CZ': {
    order: 'Objednávka zavazující k platbě',
    book: 'Rezervace zavazující k platbě',
    buy: 'Objednávka zavazující k platbě',
    acceptQuote: 'Přijetí nabídky zavazující k platbě',
    acceptQuoteAndSign: 'Přijetí nabídky zavazující k platbě a podpis',
    orderWork: 'Objednávka zavazující k platbě',
    bookPrepaid: 'Rezervovat',
    approve: 'Schválit',
  },
  'ar-EG': {
    order: 'اطلب مع الالتزام بالدفع',
    book: 'احجز مع الالتزام بالدفع',
    buy: 'اشترِ مع الالتزام بالدفع',
    acceptQuote: 'اقبل العرض مع الالتزام بالدفع',
    acceptQuoteAndSign: 'اقبل العرض مع الالتزام بالدفع ووقّع',
    orderWork: 'أكّد الطلب مع الالتزام بالدفع',
    bookPrepaid: 'احجز',
    approve: 'موافقة',
  },
  'zh-CN': {
    order: '下单并付款',
    book: '预订并付款',
    buy: '购买并付款',
    acceptQuote: '接受报价并付款',
    acceptQuoteAndSign: '接受报价、付款并签署',
    orderWork: '确认订单并承担付款义务',
    bookPrepaid: '预订',
    approve: '同意',
  },
  'zh-TW': {
    order: '下單並付款',
    book: '預訂並付款',
    buy: '購買並付款',
    acceptQuote: '接受報價並付款',
    acceptQuoteAndSign: '接受報價、付款並簽署',
    orderWork: '確認訂單並承擔付款義務',
    bookPrepaid: '預訂',
    approve: '同意',
  },
};

/** The contract button's words for a kind and a language. */
export const buttonWords = (kind: ButtonKind, locale: Locale): string => BUTTON_WORDS[locale][kind];

// ── the withdrawal buttons ──────────────────────────────────────────────────

/**
 * The withdrawal function's two buttons (§ 356a BGB): the one that opens it,
 * on every page while it is offered, and the one that sends the declaration.
 */
export interface WithdrawalButtons {
  /** The link or button that opens the withdrawal function. */
  start: string;
  /** The button that sends the declaration. */
  confirm: string;
}

export const WITHDRAWAL_BUTTONS: InEvery<WithdrawalButtons> = {
  'en-US': { start: 'Cancel a contract', confirm: 'Confirm the cancellation' },
  'de-DE': { start: 'Vertrag widerrufen', confirm: 'Widerruf bestätigen' },
  'fr-FR': { start: 'Se rétracter du contrat', confirm: 'Confirmer la rétractation' },
  'da-DK': { start: 'Fortryd aftalen', confirm: 'Bekræft fortrydelsen' },
  'cs-CZ': { start: 'Odstoupit od smlouvy', confirm: 'Potvrdit odstoupení' },
  'ar-EG': { start: 'الانسحاب من العقد', confirm: 'تأكيد الانسحاب' },
  'zh-CN': { start: '撤销合同', confirm: '确认撤销' },
  'zh-TW': { start: '撤銷合約', confirm: '確認撤銷' },
};

// ── the cancel page ─────────────────────────────────────────────────────────

/**
 * The cancel page's words (§ 312k BGB): the button that opens it, on every
 * page while memberships are sold ("Verträge hier kündigen"), the one that
 * sends it ("jetzt kündigen"), and the choices the page asks for — the type
 * of cancellation (Abs. 2 S. 3 Nr. 1 a) and the end (Nr. 1 d, the earliest
 * possible when none is given, Abs. 5). The page holds these fields and
 * nothing else: no offer, no pause, no feedback (BGH I ZR 200/25).
 */
export interface CancelPageWords {
  /** The link or button that opens the cancel page. */
  start: string;
  /** The button that sends the cancellation. */
  confirm: string;
  /** The type: an ordinary cancellation. */
  ordinary: string;
  /** The type: an extraordinary one, for a serious reason. */
  extraordinary: string;
  /** The field for the serious reason. */
  reason: string;
  /** The end: as early as the contract allows. */
  earliest: string;
  /** The end: on a day the member names. */
  onDay: string;
}

export const CANCEL_PAGE_WORDS: InEvery<CancelPageWords> = {
  'en-US': { start: 'Cancel contracts here', confirm: 'Cancel now', ordinary: 'Ordinary cancellation', extraordinary: 'Extraordinary cancellation for a serious reason', reason: 'The serious reason', earliest: 'At the earliest possible date', onDay: 'On this date' },
  'de-DE': { start: 'Verträge hier kündigen', confirm: 'jetzt kündigen', ordinary: 'Ordentliche Kündigung', extraordinary: 'Außerordentliche Kündigung aus wichtigem Grund', reason: 'Der wichtige Grund', earliest: 'Zum nächstmöglichen Zeitpunkt', onDay: 'Zu diesem Datum' },
  'fr-FR': { start: 'Résilier des contrats ici', confirm: 'Résilier maintenant', ordinary: 'Résiliation ordinaire', extraordinary: 'Résiliation extraordinaire pour motif grave', reason: 'Le motif grave', earliest: 'À la date la plus proche possible', onDay: 'À cette date' },
  'da-DK': { start: 'Opsig aftaler her', confirm: 'Opsig nu', ordinary: 'Almindelig opsigelse', extraordinary: 'Ekstraordinær opsigelse af en væsentlig grund', reason: 'Den væsentlige grund', earliest: 'Til den tidligst mulige dato', onDay: 'Til denne dato' },
  'cs-CZ': { start: 'Zde vypovědět smlouvy', confirm: 'Vypovědět nyní', ordinary: 'Řádná výpověď', extraordinary: 'Mimořádná výpověď ze závažného důvodu', reason: 'Závažný důvod', earliest: 'K nejbližšímu možnému datu', onDay: 'K tomuto datu' },
  'ar-EG': { start: 'إنهاء العقود من هنا', confirm: 'إنهاء الآن', ordinary: 'إنهاء عادي', extraordinary: 'إنهاء استثنائي لسبب جدي', reason: 'السبب الجدي', earliest: 'في أقرب موعد ممكن', onDay: 'في هذا التاريخ' },
  'zh-CN': { start: '在此终止合同', confirm: '立即终止', ordinary: '普通终止', extraordinary: '因重大理由的特别终止', reason: '重大理由', earliest: '在最早可能的日期', onDay: '在此日期' },
  'zh-TW': { start: '在此終止合約', confirm: '立即終止', ordinary: '一般終止', extraordinary: '因重大理由的特別終止', reason: '重大理由', earliest: '在最早可能的日期', onDay: '在此日期' },
};

// ── no right of withdrawal ──────────────────────────────────────────────────

/**
 * Why a contract carries no right of withdrawal, by the exception in
 * § 312g(2) BGB (Art. 16 of Directive 2011/83/EU):
 *   - `madeToDesign`: this item is made to the customer's own design (Nr. 1);
 *   - `madeToDesignAll`: every order of the shop is (Nr. 1);
 *   - `printedToDesign`: every order of a print shop is printed to it (Nr. 1);
 *   - `perishable`: goods that spoil quickly (Nr. 2);
 *   - `foodForSetTime`: food prepared for a set time (Nr. 2 and Nr. 9);
 *   - `lodgingSetDates`: a stay on set dates (Nr. 9);
 *   - `eventSetDate`: an event on a set date (Nr. 9);
 *   - `leisureSetDate`: a leisure service booked for a set date (Nr. 9).
 */
export const NO_WITHDRAWAL_REASONS = [
  'madeToDesign',
  'madeToDesignAll',
  'printedToDesign',
  'perishable',
  'foodForSetTime',
  'lodgingSetDates',
  'eventSetDate',
  'leisureSetDate',
] as const;
export type NoWithdrawalReason = (typeof NO_WITHDRAWAL_REASONS)[number];

/** The exception each reason rests on, for staff help and the legal review. */
export const NO_WITHDRAWAL_BASIS: Record<NoWithdrawalReason, string> = {
  madeToDesign: '§ 312g Abs. 2 Nr. 1 BGB',
  madeToDesignAll: '§ 312g Abs. 2 Nr. 1 BGB',
  printedToDesign: '§ 312g Abs. 2 Nr. 1 BGB',
  perishable: '§ 312g Abs. 2 Nr. 2 BGB',
  foodForSetTime: '§ 312g Abs. 2 Nr. 2 und Nr. 9 BGB',
  lodgingSetDates: '§ 312g Abs. 2 Nr. 9 BGB',
  eventSetDate: '§ 312g Abs. 2 Nr. 9 BGB',
  leisureSetDate: '§ 312g Abs. 2 Nr. 9 BGB',
};

/** The line that says there is no right of withdrawal, per reason. Shown while the EU parts are on. */
export const NO_WITHDRAWAL: InEvery<Record<NoWithdrawalReason, string>> = {
  'en-US': {
    madeToDesign: 'Made to your design: no right of withdrawal',
    madeToDesignAll: 'Every order is made to your own design: there is no right of withdrawal',
    printedToDesign: 'Every order is printed to your own design: there is no right of withdrawal',
    perishable: 'No right of withdrawal: goods that spoil quickly',
    foodForSetTime: 'No right of withdrawal: food prepared for a set time',
    lodgingSetDates: 'No right of withdrawal: a stay on set dates',
    eventSetDate: 'No right of withdrawal: an event on a set date',
    leisureSetDate: 'No right of withdrawal: a booking for a set date',
  },
  'de-DE': {
    madeToDesign: 'Nach Ihren Vorgaben gefertigt: Für diesen Artikel besteht kein Widerrufsrecht (§ 312g Abs. 2 Nr. 1 BGB)',
    madeToDesignAll: 'Alle Aufträge werden nach Ihren Vorgaben gefertigt: Es besteht kein Widerrufsrecht',
    printedToDesign: 'Alle Aufträge werden nach Ihren Vorgaben gedruckt: Es besteht kein Widerrufsrecht',
    perishable: 'Kein Widerrufsrecht: Waren, die schnell verderben',
    foodForSetTime: 'Kein Widerrufsrecht: Speisen, die für einen festen Zeitpunkt zubereitet werden',
    lodgingSetDates: 'Kein Widerrufsrecht: ein Aufenthalt zu festen Daten',
    eventSetDate: 'Kein Widerrufsrecht: eine Veranstaltung an einem festen Termin',
    leisureSetDate: 'Kein Widerrufsrecht: eine Buchung für einen festen Termin',
  },
  'fr-FR': {
    madeToDesign: 'Fabriqué selon vos indications : pas de droit de rétractation pour cet article',
    madeToDesignAll: 'Chaque commande est fabriquée selon vos indications : il n’y a pas de droit de rétractation',
    printedToDesign: 'Chaque commande est imprimée selon vos indications : il n’y a pas de droit de rétractation',
    perishable: 'Pas de droit de rétractation : des biens qui se détériorent rapidement',
    foodForSetTime: 'Pas de droit de rétractation : des plats préparés pour une heure fixée',
    lodgingSetDates: 'Pas de droit de rétractation : un séjour à des dates fixées',
    eventSetDate: 'Pas de droit de rétractation : un événement à une date fixée',
    leisureSetDate: 'Pas de droit de rétractation : une réservation à une date fixée',
  },
  'da-DK': {
    madeToDesign: 'Lavet efter dine specifikationer: ingen fortrydelsesret for denne vare',
    madeToDesignAll: 'Alle ordrer laves efter dine specifikationer: der er ingen fortrydelsesret',
    printedToDesign: 'Alle ordrer trykkes efter dine specifikationer: der er ingen fortrydelsesret',
    perishable: 'Ingen fortrydelsesret: varer, der hurtigt forringes',
    foodForSetTime: 'Ingen fortrydelsesret: mad tilberedt til et fast tidspunkt',
    lodgingSetDates: 'Ingen fortrydelsesret: et ophold på faste datoer',
    eventSetDate: 'Ingen fortrydelsesret: et arrangement på en fast dato',
    leisureSetDate: 'Ingen fortrydelsesret: en booking på en fast dato',
  },
  'cs-CZ': {
    madeToDesign: 'Vyrobeno podle vašich požadavků: u tohoto zboží nelze od smlouvy odstoupit',
    madeToDesignAll: 'Každá zakázka se vyrábí podle vašich požadavků: od smlouvy nelze odstoupit',
    printedToDesign: 'Každá zakázka se tiskne podle vašich požadavků: od smlouvy nelze odstoupit',
    perishable: 'Od smlouvy nelze odstoupit: zboží, které rychle podléhá zkáze',
    foodForSetTime: 'Od smlouvy nelze odstoupit: jídlo připravené na pevně daný čas',
    lodgingSetDates: 'Od smlouvy nelze odstoupit: pobyt v pevně daných termínech',
    eventSetDate: 'Od smlouvy nelze odstoupit: akce v pevně daném termínu',
    leisureSetDate: 'Od smlouvy nelze odstoupit: rezervace na pevně daný termín',
  },
  'ar-EG': {
    madeToDesign: 'مصنوع حسب طلبك: لا يوجد حق في الانسحاب لهذه السلعة',
    madeToDesignAll: 'كل الطلبات تُصنع حسب طلبك: لا يوجد حق في الانسحاب',
    printedToDesign: 'كل الطلبات تُطبع حسب تصميمك: لا يوجد حق في الانسحاب',
    perishable: 'لا يوجد حق في الانسحاب: سلع سريعة التلف',
    foodForSetTime: 'لا يوجد حق في الانسحاب: طعام يُحضَّر لموعد محدد',
    lodgingSetDates: 'لا يوجد حق في الانسحاب: إقامة في تواريخ محددة',
    eventSetDate: 'لا يوجد حق في الانسحاب: فعالية في موعد محدد',
    leisureSetDate: 'لا يوجد حق في الانسحاب: حجز لموعد محدد',
  },
  'zh-CN': {
    madeToDesign: '按您的要求定制：此商品不享有撤销权',
    madeToDesignAll: '所有订单均按您的要求制作：不享有撤销权',
    printedToDesign: '所有订单均按您的设计印制：不享有撤销权',
    perishable: '不享有撤销权：易腐商品',
    foodForSetTime: '不享有撤销权：为指定时间制作的餐食',
    lodgingSetDates: '不享有撤销权：指定日期的住宿',
    eventSetDate: '不享有撤销权：指定日期的活动',
    leisureSetDate: '不享有撤销权：指定日期的预订',
  },
  'zh-TW': {
    madeToDesign: '依您的要求訂製：此商品不享有撤銷權',
    madeToDesignAll: '所有訂單均依您的要求製作：不享有撤銷權',
    printedToDesign: '所有訂單均依您的設計印製：不享有撤銷權',
    perishable: '不享有撤銷權：易腐商品',
    foodForSetTime: '不享有撤銷權：為指定時間製作的餐點',
    lodgingSetDates: '不享有撤銷權：指定日期的住宿',
    eventSetDate: '不享有撤銷權：指定日期的活動',
    leisureSetDate: '不享有撤銷權：指定日期的預訂',
  },
};

/** The no-withdrawal line for a reason and a language. */
export const noWithdrawalLine = (reason: NoWithdrawalReason, locale: Locale): string => NO_WITHDRAWAL[locale][reason];

/**
 * The full stop that ends a sentence in each language, for an app that shows a
 * line of this kit (`NO_WITHDRAWAL` above) as a sentence: the lines carry none,
 * so the app adds `FULL_STOP[locale]` (Chinese "。", every other language ".").
 */
export const FULL_STOP: InEvery<string> = {
  'en-US': '.',
  'de-DE': '.',
  'fr-FR': '.',
  'da-DK': '.',
  'cs-CZ': '.',
  'ar-EG': '.',
  'zh-CN': '。',
  'zh-TW': '。',
};

// ── the early start of a service ────────────────────────────────────────────

/**
 * The customer's express request to start a service inside the 14 days, and
 * their acknowledgement of what it costs them (§ 356(5) Nr. 2, § 357a(2)
 * BGB). A tick box, unticked and required where it applies; the app decides
 * where (a slot inside the 14 days, a pack bought less than 14 days ago).
 */
export const EARLY_START_REQUEST: InEvery<string> = {
  'en-US':
    'I ask you to start before my 14-day withdrawal period ends. I know that my right of withdrawal ends once the service is fully done, and that if I withdraw earlier I pay for what was already done.',
  'de-DE':
    'Ich verlange ausdrücklich, dass Sie vor Ablauf der 14-tägigen Widerrufsfrist mit der Leistung beginnen. Mir ist bekannt, dass mein Widerrufsrecht mit der vollständigen Erbringung der Leistung erlischt und dass ich bei einem früheren Widerruf für das bereits Geleistete Wertersatz zahle.',
  'fr-FR':
    'Je demande expressément que vous commenciez avant la fin de mon délai de rétractation de 14 jours. Je sais que mon droit de rétractation prend fin une fois le service entièrement exécuté et que, si je me rétracte avant, je paie ce qui a déjà été fourni.',
  'da-DK':
    'Jeg anmoder udtrykkeligt om, at I begynder, før min fortrydelsesfrist på 14 dage udløber. Jeg ved, at min fortrydelsesret ophører, når ydelsen er fuldt leveret, og at jeg betaler for det, der allerede er leveret, hvis jeg fortryder før.',
  'cs-CZ':
    'Výslovně žádám, abyste začali před uplynutím mé čtrnáctidenní lhůty pro odstoupení od smlouvy. Vím, že mé právo odstoupit zaniká úplným poskytnutím služby a že při dřívějším odstoupení zaplatím za to, co již bylo poskytnuto.',
  'ar-EG':
    'أطلب صراحةً أن تبدأوا قبل انتهاء مهلة الانسحاب البالغة 14 يومًا. وأعلم أن حقي في الانسحاب ينتهي بعد تقديم الخدمة كاملةً، وأنني إذا انسحبت قبل ذلك أدفع مقابل ما قُدِّم بالفعل.',
  'zh-CN': '我明确要求在14天撤销期结束前开始提供服务。我知道服务全部完成后我的撤销权即告终止；若我在此之前撤销，需为已提供的部分付费。',
  'zh-TW': '我明確要求在14天撤銷期結束前開始提供服務。我知道服務全部完成後我的撤銷權即告終止；若我在此之前撤銷，需為已提供的部分付費。',
};

// ── the early start of digital content ──────────────────────────────────────

/**
 * The customer's express consent to be given digital content that is not on
 * a physical medium (a recorded course, a download) inside the 14 days, and
 * their acknowledgement that the consent ends their right of withdrawal once
 * the giving starts (§ 356(5) Nr. 1–2 BGB; Art. 16(m) Directive 2011/83/EU).
 * A tick box, unticked and required where it applies, beside the service's
 * own line ({@link EARLY_START_REQUEST}): the app picks the line by what it
 * sells. The right ends only once the business has also confirmed the
 * consent on a durable medium (§ 356(5) Nr. 3, § 312f BGB): the confirmation
 * e-mail repeats this line with the time it was given.
 *
 * (The service line above cites § 356(5) Nr. 2 BGB; since 2022 a service is
 * § 356(4) and digital content § 356(5). Flagged for the lawyer's read;
 * no words changed.)
 *
 * Product research, not legal advice.
 */
export const EARLY_ACCESS_DIGITAL: InEvery<string> = {
  'en-US':
    'I agree that you start giving me the digital content before my 14-day withdrawal period ends. I know that I lose my right of withdrawal once you start.',
  'de-DE':
    'Ich stimme ausdrücklich zu, dass Sie vor Ablauf der 14-tägigen Widerrufsfrist mit der Bereitstellung der digitalen Inhalte beginnen. Mir ist bekannt, dass ich durch diese Zustimmung mit Beginn der Bereitstellung mein Widerrufsrecht verliere.',
  'fr-FR':
    'J’accepte expressément que vous commenciez à me fournir le contenu numérique avant la fin de mon délai de rétractation de 14 jours. Je sais que je perds mon droit de rétractation dès que la fourniture commence.',
  'da-DK':
    'Jeg giver udtrykkeligt samtykke til, at I begynder at levere det digitale indhold, før min fortrydelsesfrist på 14 dage udløber. Jeg ved, at jeg mister min fortrydelsesret, når leveringen begynder.',
  'cs-CZ':
    'Výslovně souhlasím s tím, abyste mi začali poskytovat digitální obsah před uplynutím mé čtrnáctidenní lhůty pro odstoupení od smlouvy. Vím, že jakmile poskytování začne, ztrácím právo od smlouvy odstoupit.',
  'ar-EG':
    'أوافق صراحةً على أن تبدأوا بتزويدي بالمحتوى الرقمي قبل انتهاء مهلة الانسحاب البالغة 14 يومًا. وأعلم أنني أفقد حقي في الانسحاب بمجرد بدء التزويد.',
  'zh-CN': '我明确同意在14天撤销期结束前开始向我提供数字内容。我知道一旦开始提供，我将失去撤销权。',
  'zh-TW': '我明確同意在14天撤銷期結束前開始向我提供數位內容。我知道一旦開始提供，我將失去撤銷權。',
};

// ── the steps to the contract (Art. 246c EGBGB) ─────────────────────────────

/** The words of the Art. 246c information in one language. `{button}` is the kind's button words; `{languages}` the app's list. */
export interface StepsWords {
  title: string;
  /** The technical steps to the contract, per kind (`acceptQuoteAndSign` uses `acceptQuote`'s). */
  steps: Record<StepKind, string>;
  /** Whether the contract text is kept, and how the customer reaches it. */
  stored: string;
  /** How to find and correct an input error before the order. */
  correct: string;
  /** The languages the contract can be made in. */
  languages: string;
}

export const ECOMMERCE_STEPS: InEvery<StepsWords> = {
  'en-US': {
    title: 'How the contract is made',
    steps: {
      order: 'Choose what you want, give your details and check the summary. Pressing “{button}” places your binding order. We confirm it by e-mail.',
      book: 'Choose what you want to book and when, give your details and check the summary. Pressing “{button}” makes your binding booking. We confirm it by e-mail.',
      buy: 'Choose what you want to buy, give your details and check the summary. Pressing “{button}” makes your binding purchase. We confirm it by e-mail.',
      acceptQuote: 'Read the quote and its terms. Pressing “{button}” accepts the quote and makes the contract binding. We confirm it by e-mail.',
    },
    stored: 'We keep the text of the contract. You receive it with your confirmation e-mail, our terms included: keep that e-mail. Our current terms are always on this site.',
    correct: 'Until you press the button, you can check every entry in the summary and correct it: go back a step, or change it in its field.',
    languages: 'The contract can be made in {languages}.',
  },
  'de-DE': {
    title: 'So kommt der Vertrag zustande',
    steps: {
      order: 'Wählen Sie aus, was Sie möchten, geben Sie Ihre Daten an und prüfen Sie die Übersicht. Mit Klick auf „{button}“ geben Sie eine verbindliche Bestellung ab. Wir bestätigen sie per E-Mail.',
      book: 'Wählen Sie aus, was Sie wann buchen möchten, geben Sie Ihre Daten an und prüfen Sie die Übersicht. Mit Klick auf „{button}“ buchen Sie verbindlich. Wir bestätigen die Buchung per E-Mail.',
      buy: 'Wählen Sie aus, was Sie kaufen möchten, geben Sie Ihre Daten an und prüfen Sie die Übersicht. Mit Klick auf „{button}“ kaufen Sie verbindlich. Wir bestätigen den Kauf per E-Mail.',
      acceptQuote: 'Lesen Sie das Angebot und seine Bedingungen. Mit Klick auf „{button}“ nehmen Sie das Angebot verbindlich an. Wir bestätigen den Vertrag per E-Mail.',
    },
    stored: 'Wir speichern den Vertragstext. Sie erhalten ihn mit Ihrer Bestätigungs-E-Mail, unsere Geschäftsbedingungen eingeschlossen: Bewahren Sie diese E-Mail auf. Unsere aktuellen Geschäftsbedingungen stehen jederzeit auf dieser Website.',
    correct: 'Bis Sie auf den Button klicken, können Sie jede Eingabe in der Übersicht prüfen und berichtigen: Gehen Sie einen Schritt zurück oder ändern Sie sie im jeweiligen Feld.',
    languages: 'Der Vertrag kann in folgenden Sprachen geschlossen werden: {languages}.',
  },
  'fr-FR': {
    title: 'Comment le contrat est conclu',
    steps: {
      order: 'Choisissez ce que vous voulez, indiquez vos coordonnées et vérifiez le récapitulatif. En cliquant sur « {button} », vous passez une commande ferme. Nous la confirmons par e-mail.',
      book: 'Choisissez ce que vous voulez réserver et quand, indiquez vos coordonnées et vérifiez le récapitulatif. En cliquant sur « {button} », vous réservez de manière ferme. Nous confirmons la réservation par e-mail.',
      buy: 'Choisissez ce que vous voulez acheter, indiquez vos coordonnées et vérifiez le récapitulatif. En cliquant sur « {button} », vous achetez de manière ferme. Nous confirmons l’achat par e-mail.',
      acceptQuote: 'Lisez le devis et ses conditions. En cliquant sur « {button} », vous acceptez le devis de manière ferme. Nous confirmons le contrat par e-mail.',
    },
    stored: 'Nous conservons le texte du contrat. Vous le recevez avec votre e-mail de confirmation, nos conditions comprises : conservez cet e-mail. Nos conditions en vigueur sont toujours sur ce site.',
    correct: 'Tant que vous n’avez pas cliqué sur le bouton, vous pouvez vérifier chaque saisie dans le récapitulatif et la corriger : revenez d’une étape ou modifiez-la dans son champ.',
    languages: 'Le contrat peut être conclu dans les langues suivantes : {languages}.',
  },
  'da-DK': {
    title: 'Sådan indgås aftalen',
    steps: {
      order: 'Vælg det, du ønsker, angiv dine oplysninger, og tjek oversigten. Når du trykker på »{button}«, afgiver du en bindende ordre. Vi bekræfter den på e-mail.',
      book: 'Vælg det, du vil booke, og hvornår, angiv dine oplysninger, og tjek oversigten. Når du trykker på »{button}«, booker du bindende. Vi bekræfter bookingen på e-mail.',
      buy: 'Vælg det, du vil købe, angiv dine oplysninger, og tjek oversigten. Når du trykker på »{button}«, køber du bindende. Vi bekræfter købet på e-mail.',
      acceptQuote: 'Læs tilbuddet og dets betingelser. Når du trykker på »{button}«, accepterer du tilbuddet bindende. Vi bekræfter aftalen på e-mail.',
    },
    stored: 'Vi gemmer aftaleteksten. Du får den med din bekræftelse på e-mail, inklusive vores betingelser: Gem den e-mail. Vores gældende betingelser står altid på dette websted.',
    correct: 'Indtil du trykker på knappen, kan du tjekke hver indtastning i oversigten og rette den: Gå et trin tilbage, eller ret den i feltet.',
    languages: 'Aftalen kan indgås på følgende sprog: {languages}.',
  },
  'cs-CZ': {
    title: 'Jak se uzavírá smlouva',
    steps: {
      order: 'Vyberte, co chcete, vyplňte své údaje a zkontrolujte souhrn. Kliknutím na „{button}“ odešlete závaznou objednávku. Potvrdíme vám ji e-mailem.',
      book: 'Vyberte, co a kdy chcete rezervovat, vyplňte své údaje a zkontrolujte souhrn. Kliknutím na „{button}“ závazně rezervujete. Rezervaci vám potvrdíme e-mailem.',
      buy: 'Vyberte, co chcete koupit, vyplňte své údaje a zkontrolujte souhrn. Kliknutím na „{button}“ závazně nakupujete. Nákup vám potvrdíme e-mailem.',
      acceptQuote: 'Přečtěte si nabídku a její podmínky. Kliknutím na „{button}“ nabídku závazně přijímáte. Smlouvu vám potvrdíme e-mailem.',
    },
    stored: 'Text smlouvy uchováváme. Obdržíte ho v potvrzovacím e-mailu včetně našich obchodních podmínek: tento e-mail si uschovejte. Naše aktuální obchodní podmínky jsou vždy na tomto webu.',
    correct: 'Dokud nekliknete na tlačítko, můžete každý údaj v souhrnu zkontrolovat a opravit: vraťte se o krok zpět nebo ho změňte v příslušném poli.',
    languages: 'Smlouvu lze uzavřít v těchto jazycích: {languages}.',
  },
  'ar-EG': {
    title: 'كيف يُبرم العقد',
    steps: {
      order: 'اختر ما تريد، وأدخل بياناتك، وراجع الملخص. بالضغط على «{button}» ترسل طلبًا ملزمًا. ونؤكده لك بالبريد الإلكتروني.',
      book: 'اختر ما تريد حجزه وموعده، وأدخل بياناتك، وراجع الملخص. بالضغط على «{button}» تحجز حجزًا ملزمًا. ونؤكد الحجز لك بالبريد الإلكتروني.',
      buy: 'اختر ما تريد شراءه، وأدخل بياناتك، وراجع الملخص. بالضغط على «{button}» تشتري شراءً ملزمًا. ونؤكد الشراء لك بالبريد الإلكتروني.',
      acceptQuote: 'اقرأ العرض وشروطه. بالضغط على «{button}» تقبل العرض قبولًا ملزمًا. ونؤكد العقد لك بالبريد الإلكتروني.',
    },
    stored: 'نحتفظ بنص العقد. ويصلك مع رسالة التأكيد بالبريد الإلكتروني، بما في ذلك شروطنا: احتفظ بهذه الرسالة. وشروطنا الحالية متاحة دائمًا على هذا الموقع.',
    correct: 'قبل الضغط على الزر يمكنك مراجعة كل ما أدخلته في الملخص وتصحيحه: ارجع خطوة إلى الوراء أو عدّله في حقله.',
    languages: 'يمكن إبرام العقد باللغات التالية: {languages}.',
  },
  'zh-CN': {
    title: '合同如何订立',
    steps: {
      order: '选择您想要的商品，填写您的信息并核对摘要。点击“{button}”即提交具有约束力的订单。我们会通过电子邮件确认。',
      book: '选择您想预订的项目和时间，填写您的信息并核对摘要。点击“{button}”即完成具有约束力的预订。我们会通过电子邮件确认预订。',
      buy: '选择您想购买的商品，填写您的信息并核对摘要。点击“{button}”即完成具有约束力的购买。我们会通过电子邮件确认购买。',
      acceptQuote: '阅读报价及其条款。点击“{button}”即具有约束力地接受报价。我们会通过电子邮件确认合同。',
    },
    stored: '我们保存合同文本。您会在确认邮件中收到它，其中包括我们的条款：请保存该邮件。我们现行的条款始终可在本网站查阅。',
    correct: '在点击按钮之前，您可以在摘要中核对每项输入并加以更正：返回上一步，或在相应字段中修改。',
    languages: '可用以下语言订立合同：{languages}。',
  },
  'zh-TW': {
    title: '合約如何訂立',
    steps: {
      order: '選擇您想要的商品，填寫您的資料並核對摘要。點擊「{button}」即送出具有約束力的訂單。我們會透過電子郵件確認。',
      book: '選擇您想預訂的項目和時間，填寫您的資料並核對摘要。點擊「{button}」即完成具有約束力的預訂。我們會透過電子郵件確認預訂。',
      buy: '選擇您想購買的商品，填寫您的資料並核對摘要。點擊「{button}」即完成具有約束力的購買。我們會透過電子郵件確認購買。',
      acceptQuote: '閱讀報價及其條款。點擊「{button}」即具有約束力地接受報價。我們會透過電子郵件確認合約。',
    },
    stored: '我們保存合約文字。您會在確認郵件中收到它，其中包括我們的條款：請保存該郵件。我們現行的條款隨時可在本網站查閱。',
    correct: '在點擊按鈕之前，您可以在摘要中核對每項輸入並加以更正：返回上一步，或在相應欄位中修改。',
    languages: '可用以下語言訂立合約：{languages}。',
  },
};

/** The Art. 246c information for a kind, ready to draw: a title and four paragraphs. */
export interface EcommerceInfo {
  title: string;
  paras: [steps: string, stored: string, correct: string, languages: string];
}

/**
 * The Art. 246c information for a kind of contract, drawn at the start of a
 * checkout and on the terms page. Its words say the confirmation e-mail
 * carries the contract, whatever the app does: `contractSteps()` takes the
 * app's own steps and facts instead, and says only what they state. `languages` is the app's own list of the
 * languages the contract can be made in, already in the page's language
 * ("English and German").
 */
export function ecommerceSteps(kind: ContractKind, locale: Locale, languages: string): EcommerceInfo {
  const words = ECOMMERCE_STEPS[locale];
  const steps = words.steps[stepKindOf(kind)];
  return {
    title: words.title,
    paras: [
      steps.replace('{button}', buttonWords(kind, locale)),
      words.stored,
      words.correct,
      words.languages.replace('{languages}', languages),
    ],
  };
}

// ── the start of a checkout and the summary above its button ────────────────

/** How a customer may pay, as a checkout's first lines list it. */
export const PAYMENT_WAYS = ['online', 'invoice', 'transfer', 'inPerson', 'onCollection'] as const;
export type PaymentWay = (typeof PAYMENT_WAYS)[number];

/** The checkout's lines: delivery and payment at its start (§ 312j(1)), the summary's headings above the button (§ 312j(2)). */
export interface CheckoutWords {
  /** Heading of the delivery line. */
  delivers: string;
  /** `{countries}`: the app's list, in the page's language. */
  deliversTo: string;
  /** Heading of the payment line. */
  pays: string;
  ways: Record<PaymentWay, string>;
  /** The summary's heading, per kind. */
  points: Record<StepKind, string>;
  total: string;
}

export const CHECKOUT_WORDS: InEvery<CheckoutWords> = {
  'en-US': {
    delivers: 'Where we deliver:',
    deliversTo: 'We deliver to {countries}.',
    pays: 'How you can pay:',
    ways: {
      online: 'By card or another way the secure pay page offers.',
      invoice: 'By the invoice we send with your order.',
      transfer: 'By bank transfer.',
      inPerson: 'In person, when you come.',
      onCollection: 'When you collect it.',
    },
    points: { order: 'What you’re ordering', book: 'What you’re booking', buy: 'What you’re buying', acceptQuote: 'What you’re accepting' },
    total: 'Total',
  },
  'de-DE': {
    delivers: 'Wohin wir liefern:',
    deliversTo: 'Wir liefern nach {countries}.',
    pays: 'Wie Sie bezahlen können:',
    ways: {
      online: 'Per Karte oder auf einem anderen Weg, den die sichere Bezahlseite anbietet.',
      invoice: 'Per Rechnung, die wir mit Ihrer Bestellung schicken.',
      transfer: 'Per Überweisung.',
      inPerson: 'Vor Ort, wenn Sie kommen.',
      onCollection: 'Bei der Abholung.',
    },
    points: { order: 'Was Sie bestellen', book: 'Was Sie buchen', buy: 'Was Sie kaufen', acceptQuote: 'Was Sie annehmen' },
    total: 'Gesamt',
  },
  'fr-FR': {
    delivers: 'Où nous livrons :',
    deliversTo: 'Nous livrons : {countries}.',
    pays: 'Comment payer :',
    ways: {
      online: 'Par carte ou par un autre moyen proposé sur la page de paiement sécurisée.',
      invoice: 'Sur la facture que nous envoyons avec votre commande.',
      transfer: 'Par virement bancaire.',
      inPerson: 'Sur place, lors de votre venue.',
      onCollection: 'Au retrait.',
    },
    points: { order: 'Ce que vous commandez', book: 'Ce que vous réservez', buy: 'Ce que vous achetez', acceptQuote: 'Ce que vous acceptez' },
    total: 'Total',
  },
  'da-DK': {
    delivers: 'Hvor vi leverer:',
    deliversTo: 'Vi leverer til {countries}.',
    pays: 'Sådan kan du betale:',
    ways: {
      online: 'Med kort eller på en anden måde, som den sikre betalingsside tilbyder.',
      invoice: 'Via den faktura, vi sender med din ordre.',
      transfer: 'Med bankoverførsel.',
      inPerson: 'På stedet, når du kommer.',
      onCollection: 'Når du afhenter.',
    },
    points: { order: 'Det bestiller du', book: 'Det booker du', buy: 'Det køber du', acceptQuote: 'Det accepterer du' },
    total: 'I alt',
  },
  'cs-CZ': {
    delivers: 'Kam doručujeme:',
    deliversTo: 'Doručujeme do těchto zemí: {countries}.',
    pays: 'Jak můžete zaplatit:',
    ways: {
      online: 'Kartou nebo jinak, jak nabídne zabezpečená platební stránka.',
      invoice: 'Na fakturu, kterou pošleme s objednávkou.',
      transfer: 'Bankovním převodem.',
      inPerson: 'Na místě, až přijdete.',
      onCollection: 'Při vyzvednutí.',
    },
    points: { order: 'Co objednáváte', book: 'Co rezervujete', buy: 'Co kupujete', acceptQuote: 'Co přijímáte' },
    total: 'Celkem',
  },
  'ar-EG': {
    delivers: 'أين نوصّل:',
    deliversTo: 'نوصّل إلى {countries}.',
    pays: 'طرق الدفع:',
    ways: {
      online: 'بالبطاقة أو بطريقة أخرى تتيحها صفحة الدفع الآمنة.',
      invoice: 'عبر الفاتورة التي نرسلها مع طلبك.',
      transfer: 'بتحويل بنكي.',
      inPerson: 'شخصيًا عند حضورك.',
      onCollection: 'عند الاستلام.',
    },
    points: { order: 'ما تطلبه', book: 'ما تحجزه', buy: 'ما تشتريه', acceptQuote: 'ما تقبله' },
    total: 'الإجمالي',
  },
  'zh-CN': {
    delivers: '配送范围：',
    deliversTo: '我们配送至 {countries}。',
    pays: '付款方式：',
    ways: {
      online: '银行卡，或安全支付页面提供的其他方式。',
      invoice: '按我们随订单寄出的发票付款。',
      transfer: '银行转账。',
      inPerson: '到店时当面付款。',
      onCollection: '取货时付款。',
    },
    points: { order: '您订购的商品', book: '您预订的项目', buy: '您购买的商品', acceptQuote: '您接受的报价' },
    total: '合计',
  },
  'zh-TW': {
    delivers: '配送範圍：',
    deliversTo: '我們配送至 {countries}。',
    pays: '付款方式：',
    ways: {
      online: '信用卡，或安全付款頁面提供的其他方式。',
      invoice: '依我們隨訂單寄出的發票付款。',
      transfer: '銀行轉帳。',
      inPerson: '到店時當面付款。',
      onCollection: '取貨時付款。',
    },
    points: { order: '您訂購的商品', book: '您預訂的項目', buy: '您購買的商品', acceptQuote: '您接受的報價' },
    total: '合計',
  },
};

/** The summary heading above the button for a kind. */
export const summaryHeading = (kind: ContractKind, locale: Locale): string =>
  CHECKOUT_WORDS[locale].points[stepKindOf(kind)];
