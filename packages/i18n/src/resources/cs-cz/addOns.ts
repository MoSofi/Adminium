// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/cs-CZ/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "Tento add-on není nainstalovaný",
    "body": "Stránka, kterou jste otevřeli, patří add-onu, který na tomto serveru není nainstalovaný nebo byl vypnutý. Správce jej může nainstalovat v Administraci."
  },
  "unknown": {
    "title": "Taková stránka neexistuje",
    "body": "Tento add-on je nainstalovaný, na této adrese ale žádnou stránku nemá."
  },
  "retry": "Zkusit znovu",
  "noBundle": {
    "title": "Tuto stránku se nepodařilo načíst",
    "body": "Add-on tuto stránku ohlašuje, ale odpovídající soubor nedodává. Pomůže opětovná instalace nebo novější verze."
  },
  "failed": {
    "title": "Tuto stránku se nepodařilo načíst",
    "body": "Kód add-onu se nepodařilo stáhnout, nebo neodpovídal otisku zaznamenanému při instalaci. Nic z něj nebylo spuštěno."
  },
  "refused": {
    "body": "Kód stránky se načetl, ale server odmítl jeden z jejích požadavků: {reason}"
  },
  "crashed": {
    "body": "Kód stránky se načetl, ale zastavil se s chybou: {reason}"
  },
  "listFailed": {
    "body": "Seznam nainstalovaných add-onů se nepodařilo načíst, takže nelze určit, který soubor má tato stránka načíst."
  },
  "tooOld": {
    "title": "Tato stránka potřebuje novější Adminium",
    "body": "Stránka tohoto doplňku byla vytvořena pro novější verzi Adminia, než je tato. Otevře ji aktualizace Adminia; nic ze stránky nebylo spuštěno."
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} připojil(a) účet",
      "connectedBody": "{person} je teď připojen(a) ke službě {provider} jako {account}.",
      "refusedTitle": "{provider} odmítl aplikaci tohoto serveru",
      "refusedBody": "Zkontrolujte ID klienta a tajný klíč uložené pro {provider}. Nikdo se nemusí znovu připojovat: připojení se obnoví, jakmile bude aplikace přijata.",
      "clashTitle": "{person} má v kalendáři kolizi",
      "clashBody": "Obsazený čas v kalendáři osoby {person} se teď překrývá s rezervací. Otevřete rezervaci a přesuňte ji, nebo ji ponechte.",
      "staleTitle": "Obsazené časy osoby {person} byly odebrány",
      "staleBody": "{person} se 7 dní znovu nepřipojil(a), takže tento kalendář už neblokuje časy.",
      "removedTitle": "{person} odstranil(a) kalendář {calendar}",
      "removedBody": "Byl smazán dvakrát během týdne, takže rezervace už do kalendáře osoby {person} nechodí, dokud je znovu nezapne.",
      "remadeTitle": "Kalendář {calendar} byl vytvořen znovu",
      "remadeBody": "Byl smazán z účtu osoby {person}, takže byl vytvořen znovu s nadcházejícími rezervacemi.",
      "silentTitle": "Změny z kalendáře osoby {person} přicházejí opožděně",
      "silentBody": "Okamžité aktualizace se zastavily, takže změny přicházejí s pravidelnou kontrolou, přibližně do 12 minut.",
      "secretEndingTitle": "Tajný klíč klienta {provider} končí {date}",
      "secretEndingBody": "Před tímto dnem vytvořte nový tajný klíč a vložte ho do průvodce nastavením, jinak se všechna připojení k {provider} zastaví. Nikdo se nemusí znovu připojovat.",
      "unreadableTitle": "Jeden kalendář osoby {person} už nelze číst",
      "unreadableBody": "Byl smazán nebo už není sdílený, proto byl odebrán z kalendářů počítaných jako obsazené a už neblokuje časy osoby {person}. Ostatní kalendáře je blokují dál.",
      "namesLeftTitle": "V kalendáři uživatele {person} může být stále vidět jméno zákazníka",
      "namesLeftBody": "Některé události v kalendáři {calendar} se nepodařilo odstranit před ukončením tohoto připojení. Požádejte uživatele {person} o jejich smazání.",
      "accessTitle": "Ukončete přístup u {provider} sami",
      "accessBody": "Připojení účtu {account} je tu smazané, ale {provider} nepotvrdil, že přístup skončil. Přihlaste se tam, otevřete seznam připojených aplikací a tuto odeberte.",
      "accessBodyAt": "Připojení účtu {account} je tu smazané, ale {provider} nepotvrdil, že přístup skončil. Přihlaste se na {url} a aplikaci tam odeberte."
    }
  },
  "answers": {
    "refused": {
      "title": "Záznam se nepodařilo aktualizovat z doplňku {addOn}",
      "body": "{table}, záznam {row}: databáze odmítla to, co ohlásil doplněk {addOn}. Samotný doplněk {addOn} je aktuální. V protokolu auditu je každý záznam, kterého se to týká.",
      "bodyReason": "{table}, záznam {row}: {reason} Samotný doplněk {addOn} je aktuální. V protokolu auditu je každý záznam, kterého se to týká."
    }
  },
  "books": {
    "notice": {
      "holdTitle": "Do {company} teď nic neodchází",
      "holdSignIn": "Někdo se musí znovu přihlásit k účetní službě. Co čeká, zůstane uložené a pak odejde samo.",
      "holdSetup": "Účetní služba odmítla aplikaci tohoto serveru. Zkontrolujte ID klienta a tajný klíč v průvodci.",
      "holdPermission": "Přihlášení už nemá ve vašem účetnictví potřebná práva. Vraťte mu je tam, nebo se přihlaste jiným účtem.",
      "holdCompany": "Přihlášený účet nemá k této firmě přístup. Přihlaste se účtem, který ho má. Do jiné firmy se nic neposílá.",
      "holdSetting": "Nejdřív je potřeba změnit nastavení ve vaší účetní službě. Které, uvádějí stránky účetnictví. Co čeká, pak odejde samo.",
      "holdSwitchedOff": "Účetní doplněk je vypnutý. Co čeká, zůstane uložené, dokud nebude znovu zapnutý.",
      "holdCopied": "Toto vypadá jako kopie připojeného serveru. Posílat smí jen jeden z nich. Otevřete účetnictví a určete který.",
      "holdRestored": "Byla obnovena záloha. Než se zase něco odešle, projděte, co čeká.",
      "holdAway": "Tento server stál déle než den a nepodařilo se zjistit, co se mezitím odeslalo do vašeho účetnictví. Podívejte se tam a pak řekněte, zda smí tento server pokračovat.",
      "holdOther": "Tento server stál a mezitím se jeho jménem něco odeslalo: {number} je ve vašem účetnictví a tento server o tom nic neví. Možná jde o starou kopii. Posílat smí jen jeden z nich. Otevřete účetnictví a určete který.",
      "holdStopped": "V účetnictví jsou jiné částky, než jaké byly odeslány. Vše čeká, dokud se na to nepodíváte.",
      "holdPaused": "Odesílání bylo ručně pozastaveno. Bude pokračovat, až ho někdo znovu zapne.",
      "slowTitle": "{company} už šest hodin nic nepřijala",
      "slowBody": "Účetní služba je přetížená nebo nedostupná. Co čeká, zůstane uložené a odejde samo. Nic se neposílá dvakrát.",
      "slowGapBody": "Tento server stál déle než den a nedaří se mu zjistit, co se mezitím odeslalo do vašeho účetnictví. Do té doby se nic neposílá. Pokud se to nepodaří celý den, zeptáme se vás.",
      "slowAppTitle": "Některé záznamy pro účetnictví nešlo přečíst",
      "slowAppBody": "Už šest hodin nešlo sebrat vše, co patří do {company}. Zkouší se to znovu každých deset minut. Zkontrolujte připojení k databázi.",
      "needsTitle": "{count, plural, one {Jeden záznam pro účetnictví vás potřebuje} few {# záznamy pro účetnictví vás potřebují} many {# záznamu pro účetnictví vás potřebuje} other {# záznamů pro účetnictví vás potřebuje}}",
      "needsBody": "Do {company} to neodešlo. Otevřete účetnictví a uvidíte proč a co dělat.",
      "unsureTitle": "{count, plural, one {Jeden záznam pro účetnictví je zatím bez odpovědi} few {# záznamy pro účetnictví jsou zatím bez odpovědi} many {# záznamu pro účetnictví je zatím bez odpovědi} other {# záznamů pro účetnictví je zatím bez odpovědi}}",
      "unsureBody": "Čeká se už hodiny. Dál se díváme do {company} a nic neposíláme dvakrát. Zatím nemusíte nic dělat.",
      "changedTitle": "{count, plural, one {Jeden záznam už v účetnictví není stejný} few {# záznamy už v účetnictví nejsou stejné} many {# záznamu už v účetnictví není stejné} other {# záznamů už v účetnictví není stejných}}",
      "changedBody": "Něco bylo v {company} změněno, stornováno, smazáno nebo zdvojeno, nebo změněno tady po odeslání. My tam nic neměníme.",
      "asksTitle": "Účetnictví čeká na vaši odpověď",
      "asksBody": "Přepínač pro {company} je zapnutý, ale otázka k němu je otevřená. Dokud nebude zodpovězená, nic z toho se neodešle.",
      "personTitle": "Za {company} se teď přihlašuje jiný účet",
      "personBody": "{account} byl připojen místo předchozího. Pokud ho neznáte, odpojte ho v doplňcích.",
      "lookTitle": "Co bylo odesláno do {company}, se už několik dní nezkontrolovalo",
      "lookBody": "Každou noc se díváme, zda je odeslané na místě stále stejné. Už tři dny se to nedaří, takže změny, smazání nebo zdvojení by si nikdo nevšiml.",
      "clockTitle": "Do {company} nic neodchází: hodiny tohoto serveru jdou špatně",
      "clockBody": "Hodiny tohoto serveru a jeho databáze se liší o více než dvě minuty. Odesílání čeká, dokud se neshodnou, aby se nic neposlalo dvakrát."
    },
    "refused": {
      "gone": "Tohle už tu není. Načtěte stránku znovu.",
      "closed": "Toto účetnictví je tu zavřené. Nejdřív ho znovu otevřete.",
      "down": "Účetní služba je teď nedostupná. Zkuste to za pár minut znovu.",
      "busy": "Právě se něco odesílá nebo vytváří. Zkuste to za minutu znovu.",
      "settings": "V nastavení doplňku ještě něco chybí: {settings}. Vyplňte to a zkuste to znovu.",
      "otherCompanyOpen": "Je tu ještě otevřené jiné účetnictví. Nejdřív ho zavřete.",
      "noAccount": "Účet pro účetnictví už není připojený. Připojte ho znovu v Doplňcích.",
      "badDay": "Toto datum tu nejde použít. Vyberte jiné.",
      "beforeStart": "Účetnictví tu začíná dnem {day}. Vyberte tento den nebo pozdější.",
      "nameDiffers": "Firma se teď jmenuje jinak, než jak jste viděli. Načtěte stránku znovu a podívejte se ještě jednou.",
      "customerFields": "Tento soubor potřebuje údaje o vašich zákaznících: {fields}. Projděte si tento seznam, odsouhlaste ho a pak účetnictví otevřete znovu.",
      "customerFieldsNone": "Tento soubor už o vašich zákaznících nic nepotřebuje. Načtěte stránku znovu a pak účetnictví otevřete.",
      "notByFile": "Toto účetnictví se posílá do služby, takže se žádný soubor nevytváří.",
      "monthNotOver": "Měsíc ještě neskončil: {month}. Soubor půjde vytvořit, až skončí.",
      "monthNotIn": "Konec měsíce ({month}) ještě není stažený z: {apps}. Stane se to samo, až tam poslední den skončí. Zkuste to za hodinu znovu.",
      "openProblems": "{count, plural, one {Jeden záznam za {month} na vás ještě čeká: {numbers}. Nejdřív ho vyřešte, nebo vytvořte soubor bez něj.} few {# záznamy za {month} na vás ještě čekají: {numbers}. Nejdřív je vyřešte, nebo vytvořte soubor bez nich.} many {# záznamu za {month} na vás ještě čeká: {numbers}. Nejdřív je vyřešte, nebo vytvořte soubor bez nich.} other {# záznamů za {month} na vás ještě čeká: {numbers}. Nejdřív je vyřešte, nebo vytvořte soubor bez nich.}}",
      "nothingToWrite": "Za {month} není nic nového k zapsání. Co mohlo jít, už je v souboru.",
      "noFileMade": "Soubor za {month} se nepodařilo zapsat. Nic se neztratilo: všechny záznamy čekají a dřívější soubor zůstal. Zkontrolujte nastavení doplňku a zkuste to znovu.",
      "held": "Odesílání je teď zastavené. Otevřete účetnictví, podívejte se proč, a nejdřív ho nechte pokračovat.",
      "handedAlready": "Tento soubor už je označený jako předaný. Co je nové, půjde do dalšího.",
      "noAnswerYet": "{count, plural, one {U jednoho záznamu ještě chybí odpověď účetní služby. Počkejte na ni, nebo přesto zavřete a podívejte se tam.} few {U # záznamů ještě chybí odpověď účetní služby. Počkejte na ni, nebo přesto zavřete a podívejte se tam.} many {U # záznamu ještě chybí odpověď účetní služby. Počkejte na ni, nebo přesto zavřete a podívejte se tam.} other {U # záznamů ještě chybí odpověď účetní služby. Počkejte na ni, nebo přesto zavřete a podívejte se tam.}}",
      "noSuchAccount": "Účet vybraný pro „{line}“ ve vašem účetnictví není. Vyberte jiný.",
      "noTaxHere": "„{line}“ nemá daňový kód. Nechte ho prázdný.",
      "noSuchTaxCode": "Daňový kód vybraný pro „{line}“ ve vašem účetnictví není. Vyberte jiný.",
      "otherRate": "Daňový kód vybraný pro „{line}“ má jinou sazbu. Vyberte kód se stejnou sazbou.",
      "noRate": "Daňová sazba pro „{line}“ není známá. Vyberte daňový kód, který svou sazbu uvádí.",
      "needsAnswer": "K tomuto přepínači je ještě otevřená otázka. Nejdřív na ni odpovězte a pak ho zapněte.",
      "wentAlready": "Ode dne {day} už něco v účetnictví je, nebo o tom někdo rozhodl. První den proto zůstává. Nic se nezměnilo.",
      "changed": "Mezitím se to změnilo. Načtěte stránku znovu, podívejte se ještě jednou a pak se rozhodněte.",
      "cardsWent": "Dárkové poukazy už jsou v účetnictví tak, jak jste to vybrali dřív. Odpověď proto zůstává. S jinou by jejich daň chyběla nebo se počítala dvakrát. Pokud se to musí změnit, zeptejte se daňového poradce.",
      "notClosed": "K jinému dni může jít jen záznam, jehož měsíc je v účetnictví uzavřený.",
      "noReason": "Napište proč.",
      "noTestPayment": "Tento záznam nebyl vynechán kvůli testovací platbě, takže není co zařadit.",
      "endsByItself": "Toto zastavení skončí samo, jakmile zmizí jeho příčina. Nemusíte nic dělat.",
      "stuck": "Takto záznam odejít nemůže. Otevřete ho a uvidíte, co je špatně a co dělat.",
      "cannot": "S tímto záznamem to nejde. Načtěte ho znovu a podívejte se ještě jednou.",
      "goesByItself": "Tady není co vyřizovat ručně. Jde to do účetnictví samo, nebo to čeká na váš souhlas.",
      "seenInComparison": "Tohle se změnilo v aplikaci, ne v účetní službě. Otevřete porovnání daného měsíce a označte to jako viděné tam."
    },
    "stuck": {
      "noMatch": "Pro „{line}“ není vybraný účet. Vyberte ho v části Přiřazení a {number} půjde dál.",
      "notMatched": "Účetnictví už nezná účet nebo daňový kód, který {number} používá. Vyberte ho znovu v části Přiřazení a {number} půjde dál.",
      "targetMissing": "Faktura, ke které {number} patří, už v účetnictví není. Vraťte ji tam a odešlete {number} znovu, nebo záznam vynechte.",
      "refused": "Účetní služba {number} nepřijala. Najděte tam příčinu a odešlete záznam znovu. Nebo ho tam zadejte ručně a tady vynechte.",
      "noNumber": "Chybí tu číslo a účetnictví ho potřebuje. Doplňte ho v aplikaci a pak záznam odešlete.",
      "tooLong": "Číslo {number} je pro účetnictví příliš dlouhé. Zkraťte ho v aplikaci, nebo tam záznam zadejte ručně a tady ho vynechte.",
      "zeroDay": "Účetnictví nepřijímá den, který vychází na nulu. Pokud {number} potřebujete, zadejte ho tam ručně a tady ho vynechte.",
      "baseMissing": "{number} patří k záznamu, který v účetnictví není. Nejdřív odešlete ten, nebo vynechte i tento.",
      "rowTaken": "Část z toho už je v jiném záznamu. Jeden z nich vynechte.",
      "changedSince": "{number} se změnilo potom, co s tím někdo souhlasil. Podívejte se znovu a pak záznam odešlete.",
      "noAnswer": "Účetní služba nikdy neodpověděla, zda {number} přijala. Vyhledejte ho tam. Pak tady řekněte, že tam je, nebo ho nechte vyhledat znovu.",
      "notThere": "{number} je z doby před vaším prvním dnem tady a v účetnictví se nenašlo. Nevytvoří se. Zadejte ho tam ručně, nebo ho vynechte.",
      "differs": "{number} je v účetnictví s jinými částkami. Opravte je tam, nebo tady řekněte, že je to totéž.",
      "twice": "{number} je v účetnictví dvakrát. Jeden záznam tam smažte a pak nechte hledat znovu.",
      "void": "{number} bylo v účetnictví stornováno. Obnovte ho tam, nebo ho tady vynechte.",
      "numberUsed": "Číslo {number} patří v účetnictví k něčemu jinému. Změňte jedno z nich, nebo tady řekněte, že je to totéž.",
      "notInFile": "Do souboru se {number} nedá zapsat. Upravte záznam v aplikaci, nebo ho zadejte ručně a tady vynechte.",
      "sums": "Částky u {number} nesouhlasí, takže se nic neodeslalo. Zkontrolujte položky a platby v aplikaci.",
      "planLimit": "Váš tarif u účetní služby jich teď víc nedovoluje, takže {number} nepřijala. Přejděte tam na větší tarif nebo počkejte na další měsíc a odešlete záznam znovu. Nebo ho tam zadejte ručně a tady vynechte."
    },
    "check": {
      "someOrders": "Jedna nebo více objednávek",
      "orderTotal": "{orders}: části objednávky nedávají její součet. Opravte ji v aplikaci, nebo ji vyjměte ze dne.",
      "orderPaid": "{orders}: aplikace počítá jako zaplacenou jinou částku, než dávají platby. Zkontrolujte platby, nebo objednávku vyjměte ze dne.",
      "refundTotal": "{orders}: částky, které vrácení uvádí u jednotlivých částí, nedávají vyplacenou částku. Opravte je v aplikaci, nebo objednávku vyjměte ze dne.",
      "orderState": "{orders}: objednávka má stav, který aplikace účetnictví nevysvětluje. Změňte stav, nebo objednávku vyjměte ze dne.",
      "orderRate": "{orders}: na objednávce je daň, ale chybí její sazba. Zadejte sazbu v aplikaci, nebo objednávku vyjměte ze dne.",
      "currency": "{orders}: v jedné objednávce jsou dvě měny. Opravte ji v aplikaci, nebo ji vyjměte ze dne.",
      "dayPayments": "{orders}: platba se v tento den započítala, ale u objednávky se nenašla, nebo naopak. Zkontrolujte platby objednávky, nebo ji vyjměte ze dne.",
      "daySales": "{orders}: prodej se v tento den započítal, ale nenašel se, nebo naopak. Zkontrolujte objednávku, nebo ji vyjměte ze dne.",
      "daySides": "{orders}: prodané a zaplacené nedává stejný součet. Zkontrolujte objednávku, nebo ji vyjměte ze dne.",
      "sample": "{orders}: jsou to ukázková data nebo test. Do účetnictví nikdy nejdou. Vyjměte je ze dne.",
      "invoiceLines": "{orders}: položky faktury nedávají její součty. Opravte ji v aplikaci, nebo ji vynechte.",
      "invoiceTotal": "{orders}: základ a daň faktury nedávají její součet. Opravte ji v aplikaci, nebo ji vynechte.",
      "party": "{orders}: na faktuře není zákazník. Doplňte ho v aplikaci a faktura půjde dál. Pokud byl zákazník odstraněn, odešlete ji na souhrnný kontakt, nebo ji zapište do účetnictví ručně a tady ji vynechte.",
      "customerRemoved": "{orders}: zákazník byl v aplikaci odstraněn dřív, než to šlo do účetnictví. Samo to už nepůjde. Odešlete to na souhrnný kontakt, nebo to zapište do účetnictví ručně a tady to vynechte.",
      "creditCustomerRemoved": "{orders}: zákazník byl v aplikaci odstraněn dřív, než tento dobropis šel do účetnictví. Sám už nepůjde. Odešlete ho bez jména k faktuře, která už v účetnictví je. Nebo ho zapište ručně a tady ho vynechte."
    },
    "refund": {
      "unnamed": "{order}: {sum} z vrácených peněz patří k částem, u kterých vrácení neuvádí žádnou částku, například k doručení nebo dárkové kartě. Zaúčtovalo se to k nim.",
      "more": "{order}: vráceno bylo o {sum} více, než kolik je u vrácení uvedeno. Rozdíl se zaúčtoval ke zbývajícím částem objednávky.",
      "less": "{order}: vráceno bylo o {sum} méně, než kolik je u vrácení uvedeno. Částka u každé sazby daně se podle toho snížila."
    },
    "why": {
      "dayNotOver": "Den ještě neskončil. Potom to do účetnictví odejde samo.",
      "nextDay": "Do účetnictví to odejde samo s dalším dnem.",
      "nextLook": "Tento den se ještě stahuje. Odejde to samo.",
      "onItsWay": "Je to na cestě do účetnictví. Nemusíte nic dělat.",
      "needsYes": "Čeká to na váš souhlas. Podívejte se na to a pak to odešlete, nebo vynechte.",
      "needsYou": "Uvízlo to a potřebuje vás to. Otevřete záznam a uvidíte proč.",
      "closedMonth": "Měsíc tohoto záznamu je v účetnictví uzavřený. Odešlete ho k některému dni otevřeného měsíce, nebo ho vynechte.",
      "correctionsOff": "Po odeslání se to změnilo a opravy jsou vypnuté. Zapněte je. Nebo to opravte v účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "rowGone": "V účetnictví to je, ale tady to bylo smazáno. Pokud to bylo špatně, opravte to v účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "sample": "V účetnictví to je, ale tady se to počítá jako ukázková data. Zrušte to v účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "tooOld": "Je to příliš dávno, než aby se to dalo převzít. Zapište to do účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "changed": "Po odeslání se to tady změnilo. Opravte to v účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "changedSums": "Po odeslání se to tady změnilo. Odeslalo se {before}, teď je to {after}. Zkontrolujte, že je v účetnictví {after}, a pak zde řekněte, že je to vyřízené.",
      "leftOut": "Někdo to vynechal. Vraťte to, pokud to do účetnictví patří. Pokud ne, řekněte zde, že je to vyřízené.",
      "testPayment": "Byla za to jen zkušební platba, proto to v účetnictví není. Pokud to byl skutečný prodej, řekněte to a půjde s dalším dnem. Můžete to vzít zpět. Pokud to byl jen pokus, řekněte zde, že je to vyřízené.",
      "open": "V účetnictví to je, ale prodané a zaplacené se ještě nerovná.",
      "incomplete": "Chybí tu datum nebo měna. Doplňte je a do účetnictví to půjde samo.",
      "noOrder": "Tato platba neuvádí žádnou objednávku, takže nikdo neví, za co je. Propojte ji s její objednávkou. Nebo ji zapište do účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "notSent": "Faktura nebyla nikdy odeslána. Odešlete ji, nebo z ní platbu odeberte.",
      "otherCurrency": "V účetnictví je to v jiné měně než tady. Opravte to v účetnictví ručně a pak zde řekněte, že je to vyřízené.",
      "byHand": "Opravili jste účetnictví ručně a od té doby se to tady změnilo. Porovnejte obojí a pak zde znovu řekněte, že je to vyřízené.",
      "byHandSums": "Opravili jste účetnictví ručně a od té doby se to tady změnilo. Odeslalo se {before}, teď je to {after}. Zkontrolujte, že je v účetnictví {after}, a pak zde znovu řekněte, že je to vyřízené.",
      "realSale": "Byla za to jen zkušební platba. V účetnictví to je, protože někdo řekl, že to byl skutečný prodej.",
      "noWay": "U tohoto záznamu dárkové karty není uvedeno, jak se platilo, proto nebyl odeslán. Zapište ho do účetnictví ručně a pak zde potvrďte, že jste se o něj postarali.",
      "beforeStart": "Nese datum z doby před začátkem účetnictví, proto se samo nikdy nezaúčtuje. Pokud peníze přišly až později, zadejte den, kdy přišly, a odejde to do účetnictví samo. Pokud datum sedí, ujistěte se, že to účetnictví má, a pak zde řekněte, že je to vyřízené.",
      "notAsThen": "Když účetnictví začalo, už to tu bylo, a od té doby to bylo smazáno nebo změněno. Pokud to někdo zadal znovu s pozdějším datem, může mít účetnictví ty peníze dvakrát. Pokud je to tam špatně, opravte to ručně a pak zde řekněte, že je to vyřízené.",
      "notEntered": "V aplikaci nebyly zadány všechny peníze za tento prodej. Tato část prodeje v účetnictví není, jak jste zvolili.",
      "cardsDiffer": "Na dárkových kartách nezbývá tolik, kolik na nich účetnictví dluží, a žádný jiný řádek zde neříká proč. Porovnejte historii karet se záznamy z těchto dnů, zapište rozdíl ručně a pak zde potvrďte, že jste se o něj postarali."
    },
    "leftOut": {
      "gone": "V aplikaci se to vzalo zpět dřív, než to odešlo. Není co dělat.",
      "beforeStart": "Je to z doby před vaším prvním dnem tady. Neposílá se to, protože to zadáváte vy.",
      "opening": "Tohle bylo otevřené večer před vaším prvním dnem. Slouží to jen k porovnání a nikdy se to neposílá.",
      "nothing": "Všechno vychází na nulu. Není co poslat.",
      "less": "Tohle se vrátilo před vaším prvním dnem. Je to tu jen uložené a nikdy se to neposílá.",
      "nothingOpen": "Večer před vaším prvním dnem nebylo nic otevřené. Není co dělat.",
      "changed": "Tento den jste vynechali a jeho čísla se tu od té doby změnila. Rozdíl odešlete, nebo ho vynechte, pokud je účetnictví už správně.",
      "changedSums": "Tento den jste vynechali a jeho čísla se tu od té doby změnila. Vycházel na {before}, z toho daň {taxBefore}, a teď vychází na {after}, z toho daň {taxAfter}. Rozdíl odešlete, nebo ho vynechte, pokud je účetnictví už správně.",
      "changedSplit": "Tento den jste vynechali a jeho čísla se tu od té doby změnila. Stále vychází na {after}, z toho daň {taxAfter}, ale prodeje nebo platby jsou rozdělené jinak. Rozdíl odešlete, nebo ho vynechte, pokud je účetnictví už správně."
    },
    "line": {
      "atRate": "{line} se sazbou {rate}",
      "sales": "Prodej",
      "delivery": "Doručení",
      "packs": "Balíčky",
      "memberships": "Členství",
      "cards": "Dárkové poukazy",
      "open": "Zaplaceno předem nebo zbývá zaplatit",
      "tips": "Spropitné",
      "rounding": "Zaokrouhlení",
      "over": "Rozdíl v pokladně",
      "cash": "Hotovost",
      "card": "Karta",
      "transfer": "Bankovní převod",
      "online": "Online platby",
      "exempt": "Prodej osvobozený od daně",
      "reverseCharge": "Přenesení daňové povinnosti",
      "cardsOther": "Opravené nebo ukončené dárkové karty"
    },
    "collectiveContact": "Různí zákazníci",
    "customer": {
      "name": "jméno",
      "email": "e-mailová adresa",
      "address": "adresa",
      "taxNumber": "daňové číslo",
      "country": "země"
    },
    "proof": {
      "equal": "Shoduje se: v účetnictví je všechno, co říká aplikace.",
      "equalSeen": "{count, plural, one {Shoduje se. Jeden řádek byl vyřízen ručně.} few {Shoduje se. # řádky byly vyřízeny ručně.} other {Shoduje se. # řádků bylo vyřízeno ručně.}}",
      "differs": "Zatím se neshoduje. Seznamy říkají, co chybí a co bude dál.",
      "undated": "{count, plural, one {Jeden řádek nemá datum. Stojí vedle měsíců.} few {# řádky nemají datum. Stojí vedle měsíců.} other {# řádků nemá datum. Stojí vedle měsíců.}}",
      "undatedMore": "Více než {count} řádků nemá datum. Nejnovější z nich stojí vedle měsíců.",
      "cardsNotSent": "Karty prodané v {app} se neodesílají: {count} za {month}, {sum}. Zapište je do účetnictví ručně.",
      "cardsEqual": "Dárkové karty souhlasí: účetnictví na nich dluží tolik, kolik na nich zbývá.",
      "cardsDiffer": "Dárkové karty a účetnictví se zatím neshodují: rozdíl {sum}, v {apps}. Porovnejte historii karet se záznamy z těchto dnů.",
      "cardsNotAll": "Dárkové karty souhlasí s tím, co bylo odesláno. V {apps} se ale karty prodávaly nebo používaly v době, kdy se dny neodesílaly: {sum}. Zapište to do účetnictví ručně.",
      "cardsWait": "Dárkové karty zatím nejsou porovnány: dny aplikace {apps} ještě nebyly projity."
    }
  },
  "dataKit": {
    "partFailed": "Tuto část stránky se nepodařilo načíst. Zkuste stránku načíst znovu."
  },
  "offline": {
    "name": "Bez signálu",
    "made": "Zadáno {time}",
    "refused": "Nepřijato: {reason}",
    "old": "Je několik dní staré, proto se neodešle samo.",
    "sending": "Právě se odesílá",
    "waits": "Odešle se samo, jakmile bude signál",
    "sure": "Odebrat z tohoto telefonu? Neodešle se.",
    "takeOff": "Odebrat",
    "keep": "Ponechat",
    "tell": "Dát vědět kanceláři",
    "sendOld": "Přesto odeslat",
    "nothing": "V tomto telefonu teď není nic uchované.",
    "nothingMore": "Bez signálu se tu tato stránka neotevře.",
    "memory": "Co uložíte bez signálu, se po zavření stránky ztratí.",
    "asOf": "Server neodpovídá. Vidíte stav z {time}.",
    "newerWaits": "Novější verze této stránky se otevře, až bude vše odeslané.",
    "newer": "Je tu novější verze této stránky.",
    "openNewer": "Otevřít",
    "count": "{count, plural, =0 {Nic nečeká na odeslání} one {# záznam čeká na odeslání} few {# záznamy čekají na odeslání} many {# záznamu čeká na odeslání} other {# záznamů čeká na odeslání}}",
    "countRefused": "{count, plural, one {# nebyl přijat} few {# nebyly přijaty} many {# nebylo přijato} other {# nebylo přijato}}",
    "title": "Čeká na odeslání"
  },
  "kept": {
    "away": "Bez signálu. Stránka se otevřela z telefonu, stav z {time}.",
    "back": "Signál je zpět.",
    "whole": "Otevřít celé Adminium",
    "refused": {
      "title": "Přihlaste se znovu",
      "body": "Co bylo v telefonu uchované, je smazané. Neodeslané záznamy tu zůstaly a odešlou se, až se přihlásíte jako stejný člověk.",
      "open": "Přihlásit se"
    },
    "elsewhere": {
      "title": "Tato stránka potřebuje připojení",
      "body": "Právě není signál. Co je uchované v tomto telefonu, se otevře i bez něj.",
      "open": "Otevřít uchované"
    },
    "noAnswer": "Není signál a v telefonu pro to není nic uchované.",
    "stranded": {
      "title": "Některé záznamy už nelze odeslat",
      "body": "{count, plural, one {# záznam v tomto zařízení vznikl} few {# záznamy v tomto zařízení vznikly} many {# záznamu v tomto zařízení vzniklo} other {# záznamů v tomto zařízení vzniklo}} na stránce, která už není ve vaší nabídce. Už se neodešle. Smaže se při odhlášení."
    }
  },
  "rowsLeft": {
    "title": "{name}: něco zůstalo nedokončené",
    "body": "Řádky uložené bez jeho odpovědi stále čekají a Adminium se už samo neptá: {rows}. Otevřete Doplňky, abyste je viděli a nechali zpracovat nebo je uzavřeli."
  },
  "ruleStops": {
    "title": "{name}: nelze se zeptat na {table}",
    "switchedOff": "Doplněk je vypnutý pro aplikaci, která vede {table}. Řádky tam uložené čekají: {rows}. Zapněte ho pro tu aplikaci a zpracují se, nebo je uzavřete v Doplňcích.",
    "notConnected": "Doplněk už není propojený s aplikací, která vede {table}. Řádky tam uložené čekají: {rows}. Znovu ho propojte a zpracují se, nebo je uzavřete v Doplňcích.",
    "ruleOff": "Jeho pravidlo pro {table} je vypnuté. Řádky tam dříve uložené čekají: {rows}. Zapněte pravidlo a zpracují se, nebo je uzavřete v Doplňcích.",
    "invalid": "Jeho pravidlo pro {table} uvádí něco, co doplněk nemá. Řádky tam uložené čekají: {rows}. Aktualizujte aplikaci nebo doplněk, případně změňte pravidlo, a zpracují se. Můžete je také uzavřít v Doplňcích."
  }
} as const;
