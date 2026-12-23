// SPDX-License-Identifier: MIT
/**
 * "How your contract is made": what a trader online must tell a customer
 * before the order (§ 312i(1) Nr. 2 BGB with Art. 246c EGBGB), clearly and
 * understandably:
 *
 *   1. the technical steps that lead to the contract;
 *   2. whether the trader keeps the contract text after the contract is made,
 *      and whether the customer can reach it;
 *   3. how to spot and correct input errors before the order is sent;
 *   4. the languages the contract can be made in;
 *   5. the codes of conduct the trader subscribes to, and where to read them.
 *
 * The words are the kit's, locked like its other checkout lines, per kind of
 * contract and in every language shipped. The app gives only facts: its own
 * checkout steps (already in the shopper's language) or none for the kit's,
 * whether the text is kept and where the customer finds it, the shop's
 * languages, and the codes the owner follows. A fact left out is not said:
 * the block never claims what the app did not state, and `missing` lists the
 * points it could not cover.
 *
 * The block comes as plain strings and as the blocks of the legal texts' small
 * Markdown, so an app draws it in its own faces, outside every skin slot, as
 * it draws a legal text. Product research, not legal advice: every line waits
 * for a person's legal review, and for a native speaker's.
 */
import { buttonWords, CONTRACT_KINDS, stepKindOf, type ContractKind, type StepKind } from './lines.js';
import { isLocale, LOCALES, localeOf, type InEvery, type Locale } from './locales.js';
import { inline, linkable, type Block, type Inline } from './markdown.js';

/**
 * The points of Art. 246c EGBGB, in its order: `steps` (Nr. 1), `stored` and
 * `access` (the two halves of Nr. 2), `correct` (Nr. 3), `languages` (Nr. 4)
 * and `codes` (Nr. 5).
 */
export const CONTRACT_POINTS = ['steps', 'stored', 'access', 'correct', 'languages', 'codes'] as const;
export type ContractPoint = (typeof CONTRACT_POINTS)[number];

/** The kinds whose last step words differ: a quote signed is a quote accepted. */

/** The words of the block in one language. Each line holds at most one placeholder, named in its note. */
export interface ContractStepWords {
  title: string;
  /** The kit's steps before the button, per kind, for an app that names none of its own. */
  steps: Record<ContractKind, string[]>;
  /** The press of the button, per kind: `{button}` is the kind's button words. */
  press: Record<StepKind, string>;
  /** The confirmation by e-mail, the last step, per kind. Said only while the app says its confirmation carries the contract. */
  confirm: Record<StepKind, string>;
  /** The business keeps the contract text after the contract is made. */
  storedYes: string;
  /** The business does not keep it. */
  storedNo: string;
  /** The confirmation e-mail carries the contract text and the terms. */
  email: string;
  /** `{page}`: the page where the customer sees their contract. */
  page: string;
  /** Neither an e-mail nor a page carries the text. */
  noAccess: string;
  /** How to correct an entry before the order, `{button}`: a checkout with a summary. */
  correct: string;
  /** The same for accepting a quote: the customer types only their details. */
  correctQuote: string;
  /** `{languages}`: the shop's languages, named in this language. */
  languages: string;
  /** `{codes}`: one code of conduct. */
  code: string;
  /** `{codes}`: several. */
  codes: string;
  /** Between the items of a list but the last two. */
  separator: string;
  /** Between the last two. */
  and: string;
}

export const CONTRACT_STEP_WORDS: InEvery<ContractStepWords> = {
  'en-US': {
    title: 'How your contract is made',
    steps: {
      order: ['Choose what you want.', 'Give your details.', 'Check the summary of your order.'],
      book: ['Choose what you want to book and when.', 'Give your details.', 'Check the summary of your booking.'],
      buy: ['Choose what you want to buy.', 'Give your details.', 'Check the summary of your purchase.'],
      acceptQuote: ['Read the quote and its terms.', 'Check your details.'],
      acceptQuoteAndSign: ['Read the quote and its terms.', 'Check your details.', 'Add your signature.'],
      orderWork: ['Say yes or no to each line of what we sent you.', 'Check the total of what you chose.'],
    },
    press: {
      order: 'Press “{button}”. This places your binding order.',
      book: 'Press “{button}”. This makes your booking binding.',
      buy: 'Press “{button}”. This makes your purchase binding.',
      acceptQuote: 'Press “{button}”. This accepts the quote and makes the contract binding.',
    },
    confirm: {
      order: 'We confirm your order by e-mail.',
      book: 'We confirm your booking by e-mail.',
      buy: 'We confirm your purchase by e-mail.',
      acceptQuote: 'We confirm the contract by e-mail.',
    },
    storedYes: 'We keep the text of your contract after it is made.',
    storedNo: 'We do not keep the text of your contract after it is made.',
    email: 'Your confirmation e-mail carries the text of your contract and our terms: keep that e-mail.',
    page: 'You can see your contract at any time on the page “{page}”.',
    noAccess: 'The text is not available to you online.',
    correct: 'Until you press “{button}”, you can check every entry in the summary and correct it: change it in its field, or go back a step.',
    correctQuote: 'Until you press “{button}”, you can check your details and correct them in their fields.',
    languages: 'The contract can be made in {languages}.',
    code: 'We subscribe to this code of conduct: {codes}.',
    codes: 'We subscribe to these codes of conduct: {codes}.',
    separator: ', ',
    and: ' and ',
  },
  'de-DE': {
    title: 'So kommt Ihr Vertrag zustande',
    steps: {
      order: ['Wählen Sie aus, was Sie möchten.', 'Geben Sie Ihre Daten an.', 'Prüfen Sie die Übersicht Ihrer Bestellung.'],
      book: ['Wählen Sie aus, was Sie wann buchen möchten.', 'Geben Sie Ihre Daten an.', 'Prüfen Sie die Übersicht Ihrer Buchung.'],
      buy: ['Wählen Sie aus, was Sie kaufen möchten.', 'Geben Sie Ihre Daten an.', 'Prüfen Sie die Übersicht Ihres Kaufs.'],
      acceptQuote: ['Lesen Sie das Angebot und seine Bedingungen.', 'Prüfen Sie Ihre Daten.'],
      acceptQuoteAndSign: ['Lesen Sie das Angebot und seine Bedingungen.', 'Prüfen Sie Ihre Daten.', 'Unterschreiben Sie.'],
      orderWork: ['Sagen Sie zu jeder Position Ja oder Nein.', 'Prüfen Sie die Summe Ihrer Auswahl.'],
    },
    press: {
      order: 'Klicken Sie auf „{button}“. Damit geben Sie eine verbindliche Bestellung ab.',
      book: 'Klicken Sie auf „{button}“. Damit buchen Sie verbindlich.',
      buy: 'Klicken Sie auf „{button}“. Damit kaufen Sie verbindlich.',
      acceptQuote: 'Klicken Sie auf „{button}“. Damit nehmen Sie das Angebot verbindlich an.',
    },
    confirm: {
      order: 'Wir bestätigen Ihre Bestellung per E-Mail.',
      book: 'Wir bestätigen Ihre Buchung per E-Mail.',
      buy: 'Wir bestätigen Ihren Kauf per E-Mail.',
      acceptQuote: 'Wir bestätigen den Vertrag per E-Mail.',
    },
    storedYes: 'Wir speichern den Vertragstext nach dem Vertragsschluss.',
    storedNo: 'Wir speichern den Vertragstext nach dem Vertragsschluss nicht.',
    email: 'Ihre Bestätigungs-E-Mail enthält den Vertragstext und unsere Geschäftsbedingungen: Bewahren Sie diese E-Mail auf.',
    page: 'Sie können Ihren Vertrag jederzeit auf der Seite „{page}“ einsehen.',
    noAccess: 'Der Vertragstext ist für Sie online nicht abrufbar.',
    correct:
      'Bis Sie auf „{button}“ klicken, können Sie jede Eingabe in der Übersicht prüfen und berichtigen: Ändern Sie sie im jeweiligen Feld oder gehen Sie einen Schritt zurück.',
    correctQuote: 'Bis Sie auf „{button}“ klicken, können Sie Ihre Daten prüfen und im jeweiligen Feld berichtigen.',
    languages: 'Der Vertrag kann in folgenden Sprachen geschlossen werden: {languages}.',
    code: 'Wir haben uns diesem Verhaltenskodex unterworfen: {codes}.',
    codes: 'Wir haben uns diesen Verhaltenskodizes unterworfen: {codes}.',
    separator: ', ',
    and: ' und ',
  },
  'fr-FR': {
    title: 'Comment votre contrat est conclu',
    steps: {
      order: ['Choisissez ce que vous voulez.', 'Indiquez vos coordonnées.', 'Vérifiez le récapitulatif de votre commande.'],
      book: ['Choisissez ce que vous voulez réserver et quand.', 'Indiquez vos coordonnées.', 'Vérifiez le récapitulatif de votre réservation.'],
      buy: ['Choisissez ce que vous voulez acheter.', 'Indiquez vos coordonnées.', 'Vérifiez le récapitulatif de votre achat.'],
      acceptQuote: ['Lisez le devis et ses conditions.', 'Vérifiez vos coordonnées.'],
      acceptQuoteAndSign: ['Lisez le devis et ses conditions.', 'Vérifiez vos coordonnées.', 'Signez.'],
      orderWork: ['Répondez par oui ou par non à chaque ligne.', 'Vérifiez le total de votre choix.'],
    },
    press: {
      order: 'Cliquez sur « {button} ». Vous passez ainsi une commande ferme.',
      book: 'Cliquez sur « {button} ». Vous réservez ainsi de manière ferme.',
      buy: 'Cliquez sur « {button} ». Vous achetez ainsi de manière ferme.',
      acceptQuote: 'Cliquez sur « {button} ». Vous acceptez ainsi le devis de manière ferme.',
    },
    confirm: {
      order: 'Nous confirmons votre commande par e-mail.',
      book: 'Nous confirmons votre réservation par e-mail.',
      buy: 'Nous confirmons votre achat par e-mail.',
      acceptQuote: 'Nous confirmons le contrat par e-mail.',
    },
    storedYes: 'Nous conservons le texte de votre contrat après sa conclusion.',
    storedNo: 'Nous ne conservons pas le texte de votre contrat après sa conclusion.',
    email: 'Votre e-mail de confirmation contient le texte de votre contrat et nos conditions : conservez cet e-mail.',
    page: 'Vous pouvez consulter votre contrat à tout moment sur la page « {page} ».',
    noAccess: 'Le texte ne vous est pas accessible en ligne.',
    correct:
      'Tant que vous n’avez pas cliqué sur « {button} », vous pouvez vérifier chaque saisie dans le récapitulatif et la corriger : modifiez-la dans son champ ou revenez d’une étape.',
    correctQuote: 'Tant que vous n’avez pas cliqué sur « {button} », vous pouvez vérifier vos coordonnées et les corriger dans leurs champs.',
    languages: 'Le contrat peut être conclu dans les langues suivantes : {languages}.',
    code: 'Nous adhérons à ce code de conduite : {codes}.',
    codes: 'Nous adhérons à ces codes de conduite : {codes}.',
    separator: ', ',
    and: ' et ',
  },
  'da-DK': {
    title: 'Sådan indgås din aftale',
    steps: {
      order: ['Vælg det, du ønsker.', 'Angiv dine oplysninger.', 'Tjek oversigten over din ordre.'],
      book: ['Vælg det, du vil booke, og hvornår.', 'Angiv dine oplysninger.', 'Tjek oversigten over din booking.'],
      buy: ['Vælg det, du vil købe.', 'Angiv dine oplysninger.', 'Tjek oversigten over dit køb.'],
      acceptQuote: ['Læs tilbuddet og dets betingelser.', 'Tjek dine oplysninger.'],
      acceptQuoteAndSign: ['Læs tilbuddet og dets betingelser.', 'Tjek dine oplysninger.', 'Skriv under.'],
      orderWork: ['Svar ja eller nej til hver linje.', 'Tjek summen af det, du har valgt.'],
    },
    press: {
      order: 'Tryk på »{button}«. Dermed afgiver du en bindende ordre.',
      book: 'Tryk på »{button}«. Dermed booker du bindende.',
      buy: 'Tryk på »{button}«. Dermed køber du bindende.',
      acceptQuote: 'Tryk på »{button}«. Dermed accepterer du tilbuddet bindende.',
    },
    confirm: {
      order: 'Vi bekræfter din ordre på e-mail.',
      book: 'Vi bekræfter din booking på e-mail.',
      buy: 'Vi bekræfter dit køb på e-mail.',
      acceptQuote: 'Vi bekræfter aftalen på e-mail.',
    },
    storedYes: 'Vi gemmer teksten til din aftale, efter at den er indgået.',
    storedNo: 'Vi gemmer ikke teksten til din aftale, efter at den er indgået.',
    email: 'Din bekræftelse på e-mail indeholder aftaleteksten og vores betingelser: Gem den e-mail.',
    page: 'Du kan til enhver tid se din aftale på siden »{page}«.',
    noAccess: 'Teksten er ikke tilgængelig for dig online.',
    correct: 'Indtil du trykker på »{button}«, kan du tjekke hver indtastning i oversigten og rette den: Ret den i feltet, eller gå et trin tilbage.',
    correctQuote: 'Indtil du trykker på »{button}«, kan du tjekke dine oplysninger og rette dem i felterne.',
    languages: 'Aftalen kan indgås på følgende sprog: {languages}.',
    code: 'Vi har tilsluttet os dette adfærdskodeks: {codes}.',
    codes: 'Vi har tilsluttet os disse adfærdskodekser: {codes}.',
    separator: ', ',
    and: ' og ',
  },
  'cs-CZ': {
    title: 'Jak se uzavírá vaše smlouva',
    steps: {
      order: ['Vyberte, co chcete.', 'Vyplňte své údaje.', 'Zkontrolujte souhrn objednávky.'],
      book: ['Vyberte, co a kdy chcete rezervovat.', 'Vyplňte své údaje.', 'Zkontrolujte souhrn rezervace.'],
      buy: ['Vyberte, co chcete koupit.', 'Vyplňte své údaje.', 'Zkontrolujte souhrn nákupu.'],
      acceptQuote: ['Přečtěte si nabídku a její podmínky.', 'Zkontrolujte své údaje.'],
      acceptQuoteAndSign: ['Přečtěte si nabídku a její podmínky.', 'Zkontrolujte své údaje.', 'Podepište se.'],
      orderWork: ['U každé položky zvolte ano, nebo ne.', 'Zkontrolujte součet toho, co jste vybrali.'],
    },
    press: {
      order: 'Klikněte na „{button}“. Tím odešlete závaznou objednávku.',
      book: 'Klikněte na „{button}“. Tím závazně rezervujete.',
      buy: 'Klikněte na „{button}“. Tím závazně nakupujete.',
      acceptQuote: 'Klikněte na „{button}“. Tím nabídku závazně přijímáte.',
    },
    confirm: {
      order: 'Objednávku vám potvrdíme e-mailem.',
      book: 'Rezervaci vám potvrdíme e-mailem.',
      buy: 'Nákup vám potvrdíme e-mailem.',
      acceptQuote: 'Smlouvu vám potvrdíme e-mailem.',
    },
    storedYes: 'Text vaší smlouvy po jejím uzavření uchováváme.',
    storedNo: 'Text vaší smlouvy po jejím uzavření neuchováváme.',
    email: 'Potvrzovací e-mail obsahuje text smlouvy a naše obchodní podmínky: tento e-mail si uschovejte.',
    page: 'Svou smlouvu si můžete kdykoli prohlédnout na stránce „{page}“.',
    noAccess: 'Text pro vás není dostupný online.',
    correct: 'Dokud nekliknete na „{button}“, můžete každý údaj v souhrnu zkontrolovat a opravit: změňte ho v příslušném poli nebo se vraťte o krok zpět.',
    correctQuote: 'Dokud nekliknete na „{button}“, můžete své údaje zkontrolovat a opravit v příslušných polích.',
    languages: 'Smlouvu lze uzavřít v těchto jazycích: {languages}.',
    code: 'Zavázali jsme se dodržovat tento kodex chování: {codes}.',
    codes: 'Zavázali jsme se dodržovat tyto kodexy chování: {codes}.',
    separator: ', ',
    and: ' a ',
  },
  'ar-EG': {
    title: 'كيف يُبرم عقدك',
    steps: {
      order: ['اختر ما تريد.', 'أدخل بياناتك.', 'راجع ملخص طلبك.'],
      book: ['اختر ما تريد حجزه وموعده.', 'أدخل بياناتك.', 'راجع ملخص حجزك.'],
      buy: ['اختر ما تريد شراءه.', 'أدخل بياناتك.', 'راجع ملخص مشترياتك.'],
      acceptQuote: ['اقرأ العرض وشروطه.', 'راجع بياناتك.'],
      acceptQuoteAndSign: ['اقرأ العرض وشروطه.', 'راجع بياناتك.', 'وقّع.'],
      orderWork: ['أجب بنعم أو لا عن كل بند.', 'راجع مجموع ما اخترته.'],
    },
    press: {
      order: 'اضغط على «{button}». بذلك ترسل طلبًا ملزمًا.',
      book: 'اضغط على «{button}». بذلك تحجز حجزًا ملزمًا.',
      buy: 'اضغط على «{button}». بذلك تشتري شراءً ملزمًا.',
      acceptQuote: 'اضغط على «{button}». بذلك تقبل العرض قبولًا ملزمًا.',
    },
    confirm: {
      order: 'نؤكد طلبك بالبريد الإلكتروني.',
      book: 'نؤكد حجزك بالبريد الإلكتروني.',
      buy: 'نؤكد شراءك بالبريد الإلكتروني.',
      acceptQuote: 'نؤكد العقد بالبريد الإلكتروني.',
    },
    storedYes: 'نحتفظ بنص عقدك بعد إبرامه.',
    storedNo: 'لا نحتفظ بنص عقدك بعد إبرامه.',
    email: 'تحتوي رسالة التأكيد على نص عقدك وشروطنا: احتفظ بهذه الرسالة.',
    page: 'يمكنك الاطلاع على عقدك في أي وقت في صفحة «{page}».',
    noAccess: 'النص غير متاح لك عبر الإنترنت.',
    correct: 'قبل الضغط على «{button}» يمكنك مراجعة كل ما أدخلته في الملخص وتصحيحه: عدّله في حقله أو ارجع خطوة إلى الوراء.',
    correctQuote: 'قبل الضغط على «{button}» يمكنك مراجعة بياناتك وتصحيحها في حقولها.',
    languages: 'يمكن إبرام العقد باللغات التالية: {languages}.',
    code: 'نلتزم بمدونة السلوك هذه: {codes}.',
    codes: 'نلتزم بمدونات السلوك هذه: {codes}.',
    separator: '، ',
    and: ' و',
  },
  'zh-CN': {
    title: '您的合同如何订立',
    steps: {
      order: ['选择您想要的商品。', '填写您的信息。', '核对订单摘要。'],
      book: ['选择您想预订的项目和时间。', '填写您的信息。', '核对预订摘要。'],
      buy: ['选择您想购买的商品。', '填写您的信息。', '核对购买摘要。'],
      acceptQuote: ['阅读报价及其条款。', '核对您的信息。'],
      acceptQuoteAndSign: ['阅读报价及其条款。', '核对您的信息。', '签名。'],
      orderWork: ['对每一项选择“是”或“否”。', '核对您所选内容的总额。'],
    },
    press: {
      order: '点击“{button}”，即提交具有约束力的订单。',
      book: '点击“{button}”，即完成具有约束力的预订。',
      buy: '点击“{button}”，即完成具有约束力的购买。',
      acceptQuote: '点击“{button}”，即具有约束力地接受报价。',
    },
    confirm: {
      order: '我们会通过电子邮件确认您的订单。',
      book: '我们会通过电子邮件确认您的预订。',
      buy: '我们会通过电子邮件确认您的购买。',
      acceptQuote: '我们会通过电子邮件确认合同。',
    },
    storedYes: '合同订立后，我们会保存您的合同文本。',
    storedNo: '合同订立后，我们不保存您的合同文本。',
    email: '您的确认邮件包含合同文本和我们的条款：请保存该邮件。',
    page: '您可以随时在“{page}”页面查看您的合同。',
    noAccess: '您无法在线获取该文本。',
    correct: '在点击“{button}”之前，您可以在摘要中核对每项输入并加以更正：在相应字段中修改，或返回上一步。',
    correctQuote: '在点击“{button}”之前，您可以核对您的信息，并在相应字段中更正。',
    languages: '可用以下语言订立合同：{languages}。',
    code: '我们遵守以下行为准则：{codes}。',
    codes: '我们遵守以下行为准则：{codes}。',
    separator: '、',
    and: '和',
  },
  'zh-TW': {
    title: '您的合約如何訂立',
    steps: {
      order: ['選擇您想要的商品。', '填寫您的資料。', '核對訂單摘要。'],
      book: ['選擇您想預訂的項目和時間。', '填寫您的資料。', '核對預訂摘要。'],
      buy: ['選擇您想購買的商品。', '填寫您的資料。', '核對購買摘要。'],
      acceptQuote: ['閱讀報價及其條款。', '核對您的資料。'],
      acceptQuoteAndSign: ['閱讀報價及其條款。', '核對您的資料。', '簽名。'],
      orderWork: ['對每一項選擇「是」或「否」。', '核對您所選內容的總額。'],
    },
    press: {
      order: '點擊「{button}」，即送出具有約束力的訂單。',
      book: '點擊「{button}」，即完成具有約束力的預訂。',
      buy: '點擊「{button}」，即完成具有約束力的購買。',
      acceptQuote: '點擊「{button}」，即具有約束力地接受報價。',
    },
    confirm: {
      order: '我們會透過電子郵件確認您的訂單。',
      book: '我們會透過電子郵件確認您的預訂。',
      buy: '我們會透過電子郵件確認您的購買。',
      acceptQuote: '我們會透過電子郵件確認合約。',
    },
    storedYes: '合約訂立後，我們會保存您的合約文字。',
    storedNo: '合約訂立後，我們不保存您的合約文字。',
    email: '您的確認郵件包含合約文字和我們的條款：請保存該郵件。',
    page: '您可以隨時在「{page}」頁面查看您的合約。',
    noAccess: '您無法在線上取得該文字。',
    correct: '在點擊「{button}」之前，您可以在摘要中核對每項輸入並加以更正：在相應欄位中修改，或返回上一步。',
    correctQuote: '在點擊「{button}」之前，您可以核對您的資料，並在相應欄位中更正。',
    languages: '可用以下語言訂立合約：{languages}。',
    code: '我們遵守以下行為準則：{codes}。',
    codes: '我們遵守以下行為準則：{codes}。',
    separator: '、',
    and: '和',
  },
};

type Row = [en: string, de: string, fr: string, da: string, cs: string, ar: string, zhCN: string, zhTW: string];

/** Each shipped language's name, as a sentence in a language names it; one row per page language, in the order of `LOCALES`. */
const NAMES: InEvery<Row> = {
  'en-US': ['English', 'German', 'French', 'Danish', 'Czech', 'Arabic', 'Simplified Chinese', 'Traditional Chinese'],
  'de-DE': ['Englisch', 'Deutsch', 'Französisch', 'Dänisch', 'Tschechisch', 'Arabisch', 'Chinesisch (vereinfacht)', 'Chinesisch (traditionell)'],
  'fr-FR': ['anglais', 'allemand', 'français', 'danois', 'tchèque', 'arabe', 'chinois simplifié', 'chinois traditionnel'],
  'da-DK': ['engelsk', 'tysk', 'fransk', 'dansk', 'tjekkisk', 'arabisk', 'forenklet kinesisk', 'traditionelt kinesisk'],
  'cs-CZ': ['angličtina', 'němčina', 'francouzština', 'dánština', 'čeština', 'arabština', 'zjednodušená čínština', 'tradiční čínština'],
  'ar-EG': ['الإنجليزية', 'الألمانية', 'الفرنسية', 'الدنماركية', 'التشيكية', 'العربية', 'الصينية المبسطة', 'الصينية التقليدية'],
  'zh-CN': ['英语', '德语', '法语', '丹麦语', '捷克语', '阿拉伯语', '简体中文', '繁体中文'],
  'zh-TW': ['英語', '德語', '法語', '丹麥語', '捷克語', '阿拉伯語', '簡體中文', '繁體中文'],
};

/** `LANGUAGE_NAMES_IN[page][language]`: a shipped language's name in a page's language ("Englisch" on a German page). */
export const LANGUAGE_NAMES_IN: InEvery<InEvery<string>> = Object.fromEntries(
  LOCALES.map((page) => [page, Object.fromEntries(LOCALES.map((language, i) => [language, NAMES[page][i]]))]),
) as InEvery<InEvery<string>>;

/** A page the customer reaches their contract on: its name in the shopper's language and, to link it, its absolute address. */
export interface ContractPage {
  name: string;
  /** An absolute `https:`, `http:`, `mailto:` or `tel:` address; any other address names the page without a link. */
  href?: string;
}

/** A code of conduct the owner subscribes to: its name and, to link it, its absolute address. */
export interface CodeOfConduct {
  name: string;
  /** An absolute `https:`, `http:`, `mailto:` or `tel:` address; any other address names the code without a link. */
  href?: string;
}

/**
 * What the app knows about its checkout, for the block. Every fact may be
 * left out; the block then says nothing about it, and names the point in
 * `missing`.
 */
export interface ContractFacts {
  /**
   * The checkout's own steps before the button, in order, already in the
   * shopper's language ("Basket", "Delivery", "Payment", "Check"). At most
   * 12. Left out (or empty): the kit's steps for the kind. The press of the
   * button always follows, in the kit's words.
   */
  steps?: readonly string[];
  /** Whether the business keeps the contract text after the contract is made (an app that keeps its orders: yes). */
  stored?: boolean;
  /**
   * Whether the confirmation e-mail carries the contract text and the terms
   * (`legalEmailParts` in it: yes). Yes also adds the confirmation as the
   * last step. `false` with no `page`: the block says the text is not
   * available online.
   */
  email?: boolean;
  /** The page where the customer sees their contract later ("Your orders"). Not with `stored: false`. */
  page?: ContractPage;
  /** The languages the contract can be made in: the shop's languages. Named in the page's language. */
  languages?: readonly Locale[];
  /** The codes of conduct the owner subscribes to; `[]` for none. Left out: not said. */
  codes?: readonly CodeOfConduct[];
}

/** The block, ready to draw. */
export interface ContractSteps {
  title: string;
  /** The steps, in order, the press of the button and (with `email`) the confirmation last. Plain words. */
  steps: string[];
  /** Whether the text is kept and how the customer reaches it; null while the facts say neither. */
  stored: string | null;
  /** How to correct an entry before the order. */
  correct: string;
  /** The languages; null while the facts name none. */
  languages: string | null;
  /** The codes of conduct; null while there are none or the facts say nothing. */
  codes: string | null;
  /** Everything below the title as the small Markdown's blocks, links where a page or a code has an address: what `parse(markdown)` gives. */
  blocks: Block[];
  /** Everything below the title in the small Markdown, for a page that draws legal texts from it. */
  markdown: string;
  /** The points the facts left out, in the order of `CONTRACT_POINTS`. */
  missing: ContractPoint[];
}

/** The most steps an app may name: a short list. */
export const CONTRACT_STEPS_MAX = 12;

/** An app's words on one line: line breaks and runs of spaces read as one space, so nothing the app passes can start a heading or a list. */
const oneLine = (words: string): string => words.split(/\s+/).filter((part) => part !== '').join(' ');

/** Brackets and spaces percent-encoded, so the small Markdown reads the address whole. */
const encoded = (href: string): string => href.replace(/[()[\]\s]/g, (char) => `%${char.charCodeAt(0).toString(16).toUpperCase().padStart(2, '0')}`);

/** A name, as a link where its address is one a link may go to; its brackets read as parentheses either way, so a name can never make a link of its own. */
function named(name: string, href: string | undefined): string {
  const words = oneLine(name).replace(/\[/g, '(').replace(/\]/g, ')');
  const to = (href ?? '').trim();
  return linkable(to) ? `[${words}](${encoded(to)})` : words;
}

/** Items joined the way a sentence in this language lists them. */
function listed(items: readonly string[], words: ContractStepWords): string {
  const head = items.slice(0, -1).join(words.separator);
  return head === '' ? items.join('') : `${head}${words.and}${items[items.length - 1]!}`;
}

const put = (line: string, placeholder: string, value: string): string => line.split(`{${placeholder}}`).join(value);
const plain = (parts: readonly Inline[]): string => parts.map((part) => part.text).join('');

/** The steps-before-the-button the block lists: the app's, or the kit's for the kind. */
function stepsOf(kind: ContractKind, words: ContractStepWords, facts: ContractFacts): string[] {
  const own = (facts.steps ?? []).map(oneLine).filter((step) => step !== '');
  if (own.length > CONTRACT_STEPS_MAX) throw new RangeError(`contractSteps: at most ${String(CONTRACT_STEPS_MAX)} steps, not ${String(own.length)}`);
  return own.length > 0 ? own : words.steps[kind];
}

/** Point 2 as one paragraph, or null while the facts say nothing of it. */
function storedOf(words: ContractStepWords, facts: ContractFacts): string | null {
  const page = facts.page === undefined || oneLine(facts.page.name) === '' ? null : facts.page;
  if (facts.stored === false && page !== null) throw new RangeError('contractSteps: a page shows a contract the business keeps; it cannot go with stored: false');
  const lines: string[] = [];
  if (facts.stored !== undefined) lines.push(facts.stored ? words.storedYes : words.storedNo);
  if (facts.email === true) lines.push(words.email);
  if (page !== null) lines.push(put(words.page, 'page', named(page.name, page.href)));
  if (facts.email === false && page === null) lines.push(words.noAccess);
  return lines.length === 0 ? null : lines.join(' ');
}

/**
 * "How your contract is made" for a kind of contract, in a language, from the
 * app's facts (§ 312i(1) Nr. 2 BGB, Art. 246c EGBGB). Draw it before the
 * order: at the start of the checkout or beside its summary, and on the terms
 * page. The press of the button names the kind's own button words.
 *
 * Throws a `RangeError` for a kind that makes no paid contract
 * (`bookPrepaid`), more than 12 steps, or a page with `stored: false`.
 */
export function contractSteps(kind: ContractKind, locale: Locale, facts: ContractFacts = {}): ContractSteps {
  if (!(CONTRACT_KINDS as readonly string[]).includes(kind)) throw new RangeError(`contractSteps: "${String(kind)}" makes no paid contract`);
  const tag = localeOf(locale);
  const words = CONTRACT_STEP_WORDS[tag];
  const button = buttonWords(kind, tag);
  const last: StepKind = stepKindOf(kind);

  const stepLines = [...stepsOf(kind, words, facts), put(words.press[last], 'button', button)];
  if (facts.email === true) stepLines.push(words.confirm[last]);
  const storedLine = storedOf(words, facts);
  const correctLine = put(last === 'acceptQuote' ? words.correctQuote : words.correct, 'button', button);
  const tags = [...new Set((facts.languages ?? []).filter(isLocale))];
  const languagesLine = tags.length === 0 ? null : put(words.languages, 'languages', listed(tags.map((language) => LANGUAGE_NAMES_IN[tag][language]), words));
  const codes = (facts.codes ?? []).filter((code) => oneLine(code.name) !== '').map((code) => named(code.name, code.href));
  const codesLine = codes.length === 0 ? null : put(codes.length === 1 ? words.code : words.codes, 'codes', listed(codes, words));

  const paras = [storedLine, correctLine, languagesLine, codesLine].filter((line): line is string => line !== null);
  const items = stepLines.map(inline);
  const blocks: Block[] = [{ kind: 'list', ordered: true, items }, ...paras.map((line): Block => ({ kind: 'para', text: inline(line) }))];
  const markdown = [stepLines.map((line, i) => `${String(i + 1)}. ${line}`).join('\n'), ...paras].join('\n\n');

  const said: Record<ContractPoint, boolean> = {
    steps: true,
    stored: facts.stored !== undefined,
    access: facts.email !== undefined || (facts.page !== undefined && oneLine(facts.page.name) !== ''),
    correct: true,
    languages: languagesLine !== null,
    codes: facts.codes !== undefined && (facts.codes.length === 0 || codes.length > 0),
  };
  const text = (line: string | null): string | null => (line === null ? null : plain(inline(line)));
  return {
    title: words.title,
    steps: items.map(plain),
    stored: text(storedLine),
    correct: correctLine,
    languages: languagesLine,
    codes: text(codesLine),
    blocks,
    markdown,
    missing: CONTRACT_POINTS.filter((point) => !said[point]),
  };
}
