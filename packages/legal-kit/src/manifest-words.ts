// SPDX-License-Identifier: MIT
/**
 * The words the manifest builders show staff, in every language shipped:
 * the `withdrawals` table's name and columns, and the EU settings' columns.
 * Drafts until a native speaker has read them.
 */
import { LOCALES, type InEvery, type Locale } from './locales.js';

/** A label in every language, as a manifest takes it (US English always among them). */
export type Labels = { 'en-US': string } & Partial<Record<Exclude<Locale, 'en-US'>, string>>;

/** Each language's own name for itself: what a language column offers. */
export const LANGUAGE_NAMES: InEvery<string> = {
  'en-US': 'English',
  'de-DE': 'Deutsch',
  'fr-FR': 'Français',
  'da-DK': 'Dansk',
  'cs-CZ': 'Čeština',
  'ar-EG': 'العربية',
  'zh-CN': '简体中文',
  'zh-TW': '繁體中文',
};

type Row = [en: string, de: string, fr: string, da: string, cs: string, ar: string, zhCN: string, zhTW: string];

/** One label per row, in the order of `LOCALES`. */
const ROWS = {
  cancellation: ['Cancellation', 'Widerruf', 'Rétractation', 'Fortrydelse', 'Odstoupení', 'انسحاب', '撤销', '撤銷'],
  cancellations: ['Cancellations', 'Widerrufe', 'Rétractations', 'Fortrydelser', 'Odstoupení', 'طلبات الانسحاب', '撤销', '撤銷'],
  numberSeq: ['Number (running)', 'Nummer (fortlaufend)', 'Numéro (séquence)', 'Nummer (løbende)', 'Číslo (pořadové)', 'الرقم (تسلسلي)', '编号（流水）', '編號（流水）'],
  reference: ['Reference', 'Referenz', 'Référence', 'Reference', 'Číslo', 'المرجع', '编号', '編號'],
  name: ['Name', 'Name', 'Nom', 'Navn', 'Jméno', 'الاسم', '姓名', '姓名'],
  orderRef: ['Order number, as typed', 'Bestellnummer, wie eingegeben', 'Numéro de commande, tel que saisi', 'Ordrenummer, som skrevet', 'Číslo objednávky, jak bylo napsáno', 'رقم الطلب كما كُتب', '订单号（按填写原样）', '訂單編號（依填寫原樣）'],
  scope: ['What is cancelled', 'Was widerrufen wird', 'Ce qui est rétracté', 'Hvad der fortrydes', 'Od čeho se odstupuje', 'ما يُنسحب منه', '撤销内容', '撤銷內容'],
  all: ['The whole order', 'Die ganze Bestellung', 'Toute la commande', 'Hele bestillingen', 'Celá objednávka', 'الطلب بالكامل', '整个订单', '整筆訂單'],
  some: ['Some items', 'Einige Artikel', 'Certains articles', 'Nogle varer', 'Některé položky', 'بعض السلع', '部分商品', '部分商品'],
  which: ['Which items, as typed', 'Welche Artikel, wie eingegeben', 'Quels articles, tel que saisi', 'Hvilke varer, som skrevet', 'Které položky, jak bylo napsáno', 'أي السلع كما كُتب', '哪些商品（按填写原样）', '哪些商品（依填寫原樣）'],
  email: ['E-mail for the receipt', 'E-Mail für die Bestätigung', 'E-mail pour l’accusé de réception', 'E-mail til kvitteringen', 'E-mail pro potvrzení', 'البريد الإلكتروني للإيصال', '接收回执的邮箱', '接收回執的電子郵件'],
  language: ['Language', 'Sprache', 'Langue', 'Sprog', 'Jazyk', 'اللغة', '语言', '語言'],
  surface: ['Surface', 'Oberfläche', 'Surface', 'Overflade', 'Rozhraní', 'الواجهة', '页面', '頁面'],
  retryKey: ['Retry key', 'Wiederholungsschlüssel', 'Clé de nouvel essai', 'Genforsøgsnøgle', 'Klíč opakování', 'مفتاح إعادة المحاولة', '重试密钥', '重試金鑰'],
  receivedAt: ['Received at', 'Eingegangen am', 'Reçue le', 'Modtaget den', 'Přijato dne', 'تاريخ الاستلام', '收到时间', '收到時間'],
  order: ['Order', 'Bestellung', 'Commande', 'Bestilling', 'Objednávka', 'الطلب', '订单', '訂單'],
  checked: ['Checked', 'Geprüft', 'Vérifiée', 'Tjekket', 'Zkontrolováno', 'تمت المراجعة', '已核对', '已核對'],
  checkedAt: ['Checked at', 'Geprüft am', 'Vérifiée le', 'Tjekket den', 'Zkontrolováno dne', 'تاريخ المراجعة', '核对时间', '核對時間'],
  checkedBy: ['Checked by', 'Geprüft von', 'Vérifiée par', 'Tjekket af', 'Zkontroloval(a)', 'راجعه', '核对人', '核對人'],
  staffNote: ['Internal note', 'Interne Notiz', 'Note interne', 'Intern note', 'Interní poznámka', 'ملاحظة داخلية', '内部备注', '內部備註'],
  sellsEu: ['Sells to consumers in the EU', 'Verkauft an Verbraucher in der EU', 'Vend à des consommateurs dans l’UE', 'Sælger til forbrugere i EU', 'Prodává spotřebitelům v EU', 'يبيع للمستهلكين في الاتحاد الأوروبي', '向欧盟消费者销售', '向歐盟消費者銷售'],
  euOn: ['EU consumer parts shown', 'EU-Verbraucherteile werden gezeigt', 'Mentions pour les consommateurs de l’UE affichées', 'EU-forbrugerdele vises', 'Části pro spotřebitele v EU zobrazeny', 'عرض أجزاء مستهلكي الاتحاد الأوروبي', '显示欧盟消费者部分', '顯示歐盟消費者部分'],
  legalNotice: ['Legal notice', 'Impressum', 'Mentions légales', 'Kontaktoplysninger og virksomhedsoplysninger', 'Právní informace', 'البيانات القانونية', '法律声明', '法律聲明'],
  terms: ['Terms and conditions', 'Allgemeine Geschäftsbedingungen', 'Conditions générales', 'Handelsbetingelser', 'Obchodní podmínky', 'الشروط والأحكام', '条款与条件', '條款與條件'],
  privacy: ['Privacy', 'Datenschutz', 'Confidentialité', 'Privatliv', 'Ochrana soukromí', 'الخصوصية', '隐私', '隱私'],
  withdrawalInfo: ['Withdrawal information', 'Widerrufsbelehrung', 'Informations sur la rétractation', 'Oplysninger om fortrydelsesret', 'Poučení o odstoupení od smlouvy', 'معلومات الانسحاب', '撤销须知', '撤銷須知'],
} satisfies Record<string, Row>;

export type LabelKey = keyof typeof ROWS;

/** A label in every language. */
export function labels(key: LabelKey): Labels {
  const row: Row = ROWS[key];
  return Object.fromEntries(LOCALES.map((locale, i) => [locale, row[i]])) as Labels;
}
