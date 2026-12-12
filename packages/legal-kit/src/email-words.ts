// SPDX-License-Identifier: MIT
/**
 * The e-mails' words for the legal duties, in every language shipped: the
 * receipt "Cancel a contract" sends, and what a contract's confirmation
 * carries below the order or booking (the business's terms, its withdrawal
 * information and the EU's model withdrawal form).
 *
 * Every legal text is the business's own, read from where the app keeps it:
 * nothing here is legal prose of the app's. An empty withdrawal text prints the
 * placeholder line (`notWritten`) while the EU parts are on, so the owner sees
 * what to fill; empty terms are left out.
 *
 * `{business}` is the business's name; the builders in `./manifest` put the
 * outbox variable that holds it in its place. Product research, not legal
 * advice. Drafts until a native speaker has read them.
 */
import type { InEvery } from './locales.js';
import { MODEL_FORM, type ModelForm } from './texts.js';

/** One e-mail's sentences. */
export interface ReceiptWords {
  /** What the e-mail is called on the E-mails page. */
  name: string;
  subject: string;
  preheader: string;
  heading: string;
  paras: string[];
  after: string[];
}

/** The model form as an e-mail prints it: a translation says so in its first line. `to` keeps its `{to}`. */
export type EmailForm = Omit<ModelForm, 'translation'>;

export interface LegalEmailWords {
  receipt: ReceiptWords;
  /** The receipt's rows: what was sent, as typed. */
  reference: string;
  name: string;
  orderNumber: string;
  cancelling: string;
  whichItems: string;
  received: string;
  /** Why the receipt reached this address. */
  whyWithdrawal: string;
  /** Under a confirmation's heading while the EU parts are on and the contract carries a right of withdrawal. */
  keepIt: string;
  /** The same, for a contract that carries none. */
  keepItNoWithdrawal: string;
  termsTitle: string;
  withdrawTitle: string;
  /** In place of a text the business has not written yet. */
  notWritten: string;
  form: EmailForm;
}

const asEmail = ({ translation, ...form }: ModelForm): EmailForm => ({
  ...form,
  intro: translation === null ? form.intro : `${translation} ${form.intro}`,
});

export const LEGAL_EMAIL_WORDS: InEvery<LegalEmailWords> = {
  'en-US': {
    receipt: {
      name: 'Cancellation received',
      subject: 'We received your cancellation {{withdrawal.number}}',
      preheader: 'Received {{withdrawal.received_at}}. This is your receipt.',
      heading: 'We received your cancellation',
      paras: ['This is your receipt. It repeats what you sent us, as you typed it.'],
      after: ['{business} checks it against the order and replies.'],
    },
    reference: 'Reference',
    name: 'Name',
    orderNumber: 'Order number',
    cancelling: 'Cancelling',
    whichItems: 'Which items',
    received: 'Received',
    whyWithdrawal: 'You’re getting this e-mail because this address was given when a contract with {business} was cancelled.',
    keepIt: 'This e-mail confirms the contract. Keep it: it holds what was agreed, our terms, how to withdraw and the form to do it.',
    keepItNoWithdrawal: 'This e-mail confirms the contract. Keep it: it holds what was agreed and our terms.',
    termsTitle: 'Terms and conditions',
    withdrawTitle: 'Your right to withdraw',
    notWritten: 'This text has not been written yet.',
    form: asEmail(MODEL_FORM['en-US']),
  },
  'de-DE': {
    receipt: {
      name: 'Widerruf eingegangen',
      subject: 'Ihr Widerruf {{withdrawal.number}} ist bei uns eingegangen',
      preheader: 'Eingegangen am {{withdrawal.received_at}}. Dies ist Ihre Eingangsbestätigung.',
      heading: 'Ihr Widerruf ist bei uns eingegangen',
      paras: ['Dies ist Ihre Eingangsbestätigung. Sie wiederholt, was Sie uns geschickt haben, so wie Sie es eingegeben haben.'],
      after: ['{business} prüft ihn anhand der Bestellung und antwortet Ihnen.'],
    },
    reference: 'Referenz',
    name: 'Ihr Name',
    orderNumber: 'Bestellnummer',
    cancelling: 'Widerrufen wird',
    whichItems: 'Welche Artikel',
    received: 'Eingegangen',
    whyWithdrawal: 'Sie erhalten diese E-Mail, weil diese Adresse bei einem Widerruf eines Vertrags mit {business} angegeben wurde.',
    keepIt: 'Diese E-Mail bestätigt den Vertrag. Bewahren Sie sie auf: Sie enthält, was vereinbart wurde, unsere Geschäftsbedingungen, die Widerrufsbelehrung und das Formular dafür.',
    keepItNoWithdrawal: 'Diese E-Mail bestätigt den Vertrag. Bewahren Sie sie auf: Sie enthält, was vereinbart wurde, und unsere Geschäftsbedingungen.',
    termsTitle: 'Allgemeine Geschäftsbedingungen',
    withdrawTitle: 'Ihr Widerrufsrecht',
    notWritten: 'Dieser Text wurde noch nicht geschrieben.',
    form: asEmail(MODEL_FORM['de-DE']),
  },
  'fr-FR': {
    receipt: {
      name: 'Rétractation reçue',
      subject: 'Nous avons reçu votre rétractation {{withdrawal.number}}',
      preheader: 'Reçue le {{withdrawal.received_at}}. Voici votre accusé de réception.',
      heading: 'Nous avons reçu votre rétractation',
      paras: ['Voici votre accusé de réception. Il reprend ce que vous nous avez envoyé, tel que vous l’avez saisi.'],
      after: ['{business} la vérifie au regard de la commande et vous répond.'],
    },
    reference: 'Référence',
    name: 'Nom',
    orderNumber: 'Numéro de commande',
    cancelling: 'Rétractation de',
    whichItems: 'Quels articles',
    received: 'Reçue',
    whyWithdrawal: 'Vous recevez cet e-mail parce que cette adresse a été indiquée lors d’une rétractation d’un contrat avec {business}.',
    keepIt: 'Cet e-mail confirme le contrat. Conservez-le : il contient ce qui a été convenu, nos conditions, la façon de vous rétracter et le formulaire pour le faire.',
    keepItNoWithdrawal: 'Cet e-mail confirme le contrat. Conservez-le : il contient ce qui a été convenu et nos conditions.',
    termsTitle: 'Conditions générales',
    withdrawTitle: 'Votre droit de rétractation',
    notWritten: 'Ce texte n’a pas encore été rédigé.',
    form: asEmail(MODEL_FORM['fr-FR']),
  },
  'da-DK': {
    receipt: {
      name: 'Fortrydelse modtaget',
      subject: 'Vi har modtaget din fortrydelse {{withdrawal.number}}',
      preheader: 'Modtaget {{withdrawal.received_at}}. Dette er din kvittering.',
      heading: 'Vi har modtaget din fortrydelse',
      paras: ['Dette er din kvittering. Den gentager, hvad du sendte os, sådan som du skrev det.'],
      after: ['{business} tjekker den mod bestillingen og svarer dig.'],
    },
    reference: 'Referencenummer',
    name: 'Navn',
    orderNumber: 'Ordrenummer',
    cancelling: 'Fortrydelse af',
    whichItems: 'Hvilke varer',
    received: 'Modtaget',
    whyWithdrawal: 'Du får denne e-mail, fordi denne adresse blev oplyst, da en aftale med {business} blev fortrudt.',
    keepIt: 'Denne e-mail bekræfter aftalen. Gem den: den indeholder det aftalte, vores betingelser, hvordan du fortryder og formularen til det.',
    keepItNoWithdrawal: 'Denne e-mail bekræfter aftalen. Gem den: den indeholder det aftalte og vores betingelser.',
    termsTitle: 'Handelsbetingelser',
    withdrawTitle: 'Din fortrydelsesret',
    notWritten: 'Denne tekst er ikke skrevet endnu.',
    form: asEmail(MODEL_FORM['da-DK']),
  },
  'cs-CZ': {
    receipt: {
      name: 'Odstoupení přijato',
      subject: 'Přijali jsme vaše odstoupení {{withdrawal.number}}',
      preheader: 'Přijato {{withdrawal.received_at}}. Toto je vaše potvrzení o přijetí.',
      heading: 'Přijali jsme vaše odstoupení',
      paras: ['Toto je vaše potvrzení o přijetí. Opakuje, co jste nám poslali, tak jak jste to napsali.'],
      after: ['{business} ho porovná s objednávkou a odpoví vám.'],
    },
    reference: 'Číslo',
    name: 'Jméno',
    orderNumber: 'Číslo objednávky',
    cancelling: 'Odstoupení od',
    whichItems: 'Které položky',
    received: 'Přijato',
    whyWithdrawal: 'Tento e-mail dostáváte, protože tato adresa byla uvedena při odstoupení od smlouvy s {business}.',
    keepIt: 'Tento e-mail potvrzuje smlouvu. Uschovejte si ho: obsahuje, co bylo dohodnuto, naše obchodní podmínky, poučení o odstoupení a formulář k tomu.',
    keepItNoWithdrawal: 'Tento e-mail potvrzuje smlouvu. Uschovejte si ho: obsahuje, co bylo dohodnuto, a naše obchodní podmínky.',
    termsTitle: 'Obchodní podmínky',
    withdrawTitle: 'Vaše právo odstoupit od smlouvy',
    notWritten: 'Tento text zatím nebyl napsán.',
    form: asEmail(MODEL_FORM['cs-CZ']),
  },
  'ar-EG': {
    receipt: {
      name: 'تم استلام الانسحاب',
      subject: 'استلمنا طلب الانسحاب {{withdrawal.number}}',
      preheader: 'استُلم في {{withdrawal.received_at}}. هذا إيصالك.',
      heading: 'استلمنا طلب الانسحاب الخاص بك',
      paras: ['هذا إيصالك. يكرر ما أرسلته إلينا كما كتبته.'],
      after: ['يراجعه {business} مقابل الطلب ويرد عليك.'],
    },
    reference: 'المرجع',
    name: 'الاسم',
    orderNumber: 'رقم الطلب',
    cancelling: 'الانسحاب من',
    whichItems: 'أي السلع',
    received: 'تاريخ الاستلام',
    whyWithdrawal: 'تصلك هذه الرسالة لأن هذا العنوان ذُكر عند الانسحاب من عقد مع {business}.',
    keepIt: 'تؤكد هذه الرسالة العقد. احتفظ بها: فهي تتضمن ما اتُّفق عليه وشروطنا وطريقة الانسحاب والنموذج الخاص به.',
    keepItNoWithdrawal: 'تؤكد هذه الرسالة العقد. احتفظ بها: فهي تتضمن ما اتُّفق عليه وشروطنا.',
    termsTitle: 'الشروط والأحكام',
    withdrawTitle: 'حقك في الانسحاب',
    notWritten: 'لم يُكتب هذا النص بعد.',
    form: asEmail(MODEL_FORM['ar-EG']),
  },
  'zh-CN': {
    receipt: {
      name: '已收到撤销',
      subject: '我们已收到您的撤销 {{withdrawal.number}}',
      preheader: '收到时间 {{withdrawal.received_at}}。这是您的回执。',
      heading: '我们已收到您的撤销',
      paras: ['这是您的回执。它按您填写的原样重复您发给我们的内容。'],
      after: ['{business} 会对照订单核对后回复您。'],
    },
    reference: '编号',
    name: '姓名',
    orderNumber: '订单号',
    cancelling: '撤销内容',
    whichItems: '哪些商品',
    received: '收到时间',
    whyWithdrawal: '您收到此邮件，是因为在撤销与 {business} 的合同时填写了此地址。',
    keepIt: '此邮件确认合同。请保存：其中包含约定内容、我们的条款、撤销方法及撤销表格。',
    keepItNoWithdrawal: '此邮件确认合同。请保存：其中包含约定内容及我们的条款。',
    termsTitle: '条款与条件',
    withdrawTitle: '您的撤销权',
    notWritten: '此文本尚未撰写。',
    form: asEmail(MODEL_FORM['zh-CN']),
  },
  'zh-TW': {
    receipt: {
      name: '已收到撤銷',
      subject: '我們已收到您的撤銷 {{withdrawal.number}}',
      preheader: '收到時間 {{withdrawal.received_at}}。這是您的回執。',
      heading: '我們已收到您的撤銷',
      paras: ['這是您的回執。它依您填寫的原樣重述您寄給我們的內容。'],
      after: ['{business} 會對照訂單核對後回覆您。'],
    },
    reference: '編號',
    name: '姓名',
    orderNumber: '訂單編號',
    cancelling: '撤銷內容',
    whichItems: '哪些商品',
    received: '收到時間',
    whyWithdrawal: '您收到此郵件，是因為在撤銷與 {business} 的合約時填寫了此地址。',
    keepIt: '此郵件確認合約。請保存：其中包含約定內容、我們的條款、撤銷方式及撤銷表格。',
    keepItNoWithdrawal: '此郵件確認合約。請保存：其中包含約定內容及我們的條款。',
    termsTitle: '條款與條件',
    withdrawTitle: '您的撤銷權',
    notWritten: '此文字尚未撰寫。',
    form: asEmail(MODEL_FORM['zh-TW']),
  },
};
