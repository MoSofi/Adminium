// SPDX-License-Identifier: AGPL-3.0-only
/**
 * HONEST REVIEWS THE FILTER MUST NOT HOLD, per language: ordinary praise and
 * complaint, with the words, numbers and shapes that look like a reason and
 * are not one (Danish "slut" is "end", German "Gift" is "poison", 操作 holds
 * 操, a price, a date, "10/10", a size, a postcode, an order number). Each
 * language's list is checked by a native speaker with the word lists.
 */
export const HONEST_REVIEWS: Readonly<Record<string, readonly string[]>> = {
  'en-US': [
    'Great shoes, size 9.5 fits perfectly. 10/10 would buy again.',
    'Arrived on 12/10/2026, two days late, but the support team sorted it out.',
    'The room was small but clean. Paid $129.50 a night, worth it.',
    'Not great. The strap broke after a week and nobody answered my e-mail.',
    'Dr. Nguyen was kind and explained everything. The wait was 40 minutes.',
    'Order 1234567 came complete. LOVE IT!',
    'Bit loud at night, but the breakfast was excellent.',
    'Soooo good, the cake was gone in an hour.',
    'Ordered the hell of a burger, asked for it well done, came out perfect.',
    'The gift wrap was a nice touch, my mum loved it.',
  ],
  'de-DE': [
    'Tolles Hotel, das Frühstück war super. Gerne wieder!',
    'Die Lieferung kam am 12.10.2026, also zwei Tage zu spät.',
    'Leider war die Jacke zu dick für den Frühling, Größe 38 passt aber.',
    'Kein Gift, keine Zusatzstoffe, schmeckt einfach gut.',
    'Preis 49,90 € ist fair. Versand nach 10115 Berlin ging schnell.',
    'Mist, das Paket war beschädigt, aber der Ersatz kam sofort.',
    'Frau Dr. Weber hat sich viel Zeit genommen. Danke!',
    'Die Fahrt zum Hotel war kurz, das Zimmer ruhig.',
    'Bestellnummer 4711 kam vollständig. Sehr gut.',
  ],
  'fr-FR': [
    'Très bon accueil, la chambre était propre et calme.',
    'Livraison le 12/10/2026, un peu en retard mais le produit est parfait.',
    'Prix correct, 39,90 € pour une taille 42 qui tombe bien.',
    'Le chili con carne était délicieux, je recommande.',
    "Service rapide, le serveur était gentil. On revient l'an prochain.",
    'Le code postal 75011 était bien noté, colis reçu sans souci.',
    'Pas terrible, la boîte était abîmée et la notice manquait.',
  ],
  'da-DK': [
    'Rigtig god oplevelse fra start til slut.',
    'Fart på leveringen, pakken kom dagen efter.',
    'Værelset var lidt lille, men rent. Pris 899 kr. pr. nat.',
    'Kys og kram til personalet, de var søde.',
    'Levering til 8000 Aarhus C gik fint, ordre 12345 var komplet.',
    'Ikke så god, skoen gik i stykker efter en uge.',
    'Bad og toilet var rent, morgenmaden god.',
  ],
  'cs-CZ': [
    'Skvělá obsluha, jídlo bylo výborné. Určitě přijdeme znovu.',
    'Doručení 12.10.2026, o den později, ale vše v pořádku.',
    'Cena 1 290 Kč je v pořádku, velikost 42 sedí.',
    'Pokoj byl malý, ale čistý. PSČ 110 00 Praha.',
    'Nic moc, krabice byla poškozená.',
    'Paní doktorka byla milá a vše vysvětlila.',
  ],
  'ar-EG': [
    'خدمة ممتازة والأكل كان لذيذ جدا. شكرا لكم.',
    'وصل الطلب يوم ١٢/١٠/٢٠٢٦ متأخر يومين لكن المنتج ممتاز.',
    'السعر ٤٥٠ جنيه مناسب، المقاس ٤٢ مضبوط.',
    'الغرفة كانت صغيرة لكن نظيفة والموظفين محترمين.',
    'مش حلو، العلبة كانت مكسورة.',
  ],
  'zh-CN': [
    '服务很好，菜也好吃，下次还来。',
    '宫保鸡丁很好吃，鸡肉很嫩。',
    '操作很简单，客服回复也快。',
    '12月10日到货，晚了两天，但是质量不错。',
    '价格199元，尺码42正合适。',
    '很好',
    '房间有点小，不过很干净。',
  ],
  'zh-TW': [
    '服務很好，餐點也好吃，下次還會再來。',
    '操作很簡單，客服回覆也快。',
    '12月10日收到，晚了兩天，但品質不錯。',
    '價格新台幣590元，尺寸剛好。',
    '房間有點小，不過很乾淨。',
  ],
};
