// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/ar-EG/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "رجوع",
  "import": {
    "stepUpload": "رفع",
    "stepMap": "مطابقة الأعمدة",
    "stepValidate": "التحقق",
    "stepRun": "الاستيراد والمراجعة",
    "targetLabel": "الجدول الهدف",
    "targetPlaceholder": "اختر صفحة جدول…",
    "notATable": "هذه الصفحة ليست جدولًا — اختر صفحة جدول للاستيراد إليها.",
    "dropTitle": "أسقط ملف CSV للاستيراد",
    "dropHint": "ملف CSV حتى 32 ميغابايت — يجب أن يكون الصف الأول هو صف العناوين",
    "skipTarget": "عدم الاستيراد",
    "mapHint": "{count} صفوف بيانات في {file} — اختر هدفًا لكل عمود.",
    "validating": "جارٍ التحقق…",
    "toValidate": "التحقق",
    "validateFailed": "فشل التحقق.",
    "validationSummary": "{valid} من {total} صفًا جاهزة للاستيراد — سيتم تخطي {invalid}.",
    "allValid": "اجتازت جميع الصفوف التحقق",
    "run": "تشغيل الاستيراد",
    "runSkipping": "استيراد {valid} صفًا (تخطي {invalid})",
    "progressLabel": "تقدم الاستيراد",
    "running": "جارٍ الاستيراد…",
    "kpiTotal": "صفوف الملف",
    "kpiCreated": "تم إنشاؤها",
    "kpiUpdated": "تم تحديثها",
    "kpiSkipped": "تم تخطيها",
    "inconsistent": "أرقام الاستيراد غير متسقة — يجب أن يساوي الإجمالي مجموع ما تم إنشاؤه وتحديثه وتخطيه.",
    "downloadErrors": "تنزيل تقرير الصفوف المتخطاة (CSV)",
    "runFailed": "فشل الاستيراد.",
    "pasteLabel": "أو الصق صفوفًا منسوخة من جدول بيانات",
    "pasteFirstRow": "الصف الأول يحتوي على أسماء الأعمدة",
    "pasteUse": "استخدام هذه الصفوف",
    "matchLabel": "المطابقة حسب",
    "matchNone": "لا شيء: كل سطر جديد",
    "matchHint": "السطر الذي توجد قيمته في هذا العمود بالفعل في الجدول لا يُضاف مرة ثانية.",
    "matchUnmapped": "لا يمكن مطابقة السطور حسب {column}: لا يوجد عمود من الملف مربوط به.",
    "whenHereLabel": "السطور الموجودة بالفعل",
    "whenHereSkip": "تركها كما هي",
    "whenHereUpdate": "تحديثها",
    "previewNew": "جديد",
    "previewHere": "موجود بالفعل",
    "previewRefused": "مرفوض",
    "previewLine": "السطر {row}",
    "previewEarlier": "مثل السطر {line}",
    "previewCapped": "تم فحص أول {judged} من {total} سطرًا فقط. يُحكم على الباقي عند تشغيل الاستيراد.",
    "previewHooksNotRun": "كود هذا المشروع يفحص صفوف هذا الجدول أيضًا. وهو لا يعمل إلا عند تشغيل الاستيراد، لذا قد يرفض سطرًا معروضًا هنا.",
    "previewShowMore": "عرض المزيد",
    "previewFailed": "تعذّر فحص السطور قبل الاستيراد.",
    "nothingToBring": "لا شيء هنا سيُستورد.",
    "reviewAlreadyHere": "موجودة بالفعل وتُركت كما هي: {count}",
    "targetFailed": "تعذّر فتح هذه الصفحة.",
    "noImportRight": "ليس لديك حق الاستيراد إلى {table}. اطلبه من أحد المسؤولين.",
    "noReadToMatch": "مطابقة الأسطر مع الصفوف الموجودة بالفعل تتطلب حق قراءة {table}. اختر عدم المطابقة، أو اطلب هذا الحق من أحد المسؤولين.",
    "noUpdateRight": "ليس لديك صلاحية تعديل صفوف {table}. اترك السطور الموجودة كما هي، أو اطلبها من أحد المسؤولين.",
    "tooLarge": "هذا أكبر مما يقبله الاستيراد: 32 ميغابايت على الأكثر.",
    "issueRequired": "{column}: فارغ، والقيمة مطلوبة",
    "issueBadNumber": "{column}: ليس رقمًا",
    "issueBadBoolean": "{column}: ليس نعم ولا لا",
    "issueBadDate": "{column}: ليس تاريخًا",
    "issueBadJson": "{column}: ليس JSON صالحًا",
    "issueOther": "{column}: {message}",
    "issueExample": "مثلًا «{value}» في السطر {row}.",
    "issueExampleLine": "مثلًا في السطر {row}.",
    "summaryNew": "{count, plural, one {سيُستورد سطر جديد واحد.} two {سيُستورد سطران جديدان.} few {ستُستورد # أسطر جديدة.} many {سيُستورد # سطرًا جديدًا.} other {سيُستورد # سطر جديد.}}",
    "summaryNewAndUpdate": "{created, plural, one {سيُستورد سطر جديد واحد} two {سيُستورد سطران جديدان} few {ستُستورد # أسطر جديدة} many {سيُستورد # سطرًا جديدًا} other {سيُستورد # سطر جديد}}، و{updated, plural, one {يُحدَّث سطر واحد موجود بالفعل.} two {يُحدَّث سطران موجودان بالفعل.} few {تُحدَّث # أسطر موجودة بالفعل.} many {يُحدَّث # سطرًا موجودًا بالفعل.} other {يُحدَّث # سطر موجود بالفعل.}}",
    "summaryUpdateOnly": "{count, plural, one {سيُحدَّث سطر واحد موجود بالفعل.} two {سيُحدَّث سطران موجودان بالفعل.} few {ستُحدَّث # أسطر موجودة بالفعل.} many {سيُحدَّث # سطرًا موجودًا بالفعل.} other {سيُحدَّث # سطر موجود بالفعل.}}",
    "restHere": "{count} موجودة بالفعل وستُترك كما هي",
    "restRefused": "{count} مرفوضة",
    "runNew": "{count, plural, one {استيراد سطر جديد واحد} two {استيراد سطرين جديدين} few {استيراد # أسطر جديدة} many {استيراد # سطرًا جديدًا} other {استيراد # سطر جديد}}",
    "runNewAndUpdate": "استيراد {created, plural, one {سطر جديد واحد} two {سطرين جديدين} few {# أسطر جديدة} many {# سطرًا جديدًا} other {# سطر جديد}} وتحديث {updated}",
    "runUpdateOnly": "{count, plural, one {تحديث سطر واحد} two {تحديث سطرين} few {تحديث # أسطر} many {تحديث # سطرًا} other {تحديث # سطر}}"
  },
  "exports": {
    "tableLabel": "الجدول",
    "tablePlaceholder": "اختر جدولًا…",
    "notATable": "هذه الصفحة ليست جدولًا — اختر صفحة جدول لتصديرها.",
    "formatLabel": "التنسيق",
    "create": "تصدير",
    "createFailed": "تعذّر طلب التصدير.",
    "retention": "تُحفظ عمليات التصدير لمدة 30 يومًا ثم تنتهي صلاحيتها.",
    "statusProcessing": "جارٍ المعالجة…",
    "statusReady": "جاهز — {rows} صفًا · انقر للتنزيل",
    "statusFailed": "فشل — {error}",
    "statusCancelled": "أُلغي",
    "statusExpired": "منتهي الصلاحية",
    "emptyTitle": "لا توجد عمليات تصدير بعد",
    "emptyBody": "اطلب واحدة أعلاه — تظهر الملفات الناتجة هنا مع حالتها.",
    "new": "تصدير جديد",
    "leaveReport": {
      "sampleSkipped": "{count, plural, one {حُذف سطر واحد عن شخص تجريبي. لا يضم هذا الملف إلا موظفيك الحقيقيين.} two {حُذف سطران عن أشخاص تجريبيين. لا يضم هذا الملف إلا موظفيك الحقيقيين.} few {حُذفت # أسطر عن أشخاص تجريبيين. لا يضم هذا الملف إلا موظفيك الحقيقيين.} many {حُذف # سطرًا عن أشخاص تجريبيين. لا يضم هذا الملف إلا موظفيك الحقيقيين.} other {حُذف # سطر عن أشخاص تجريبيين. لا يضم هذا الملف إلا موظفيك الحقيقيين.}}"
    }
  },
  "builder": {
    "title": "تصدير جديد",
    "subtitle": "اختر جدولًا، ثم الأعمدة، ثم راجع الملف، ثم صدّر.",
    "cancel": "إلغاء",
    "backToExports": "العودة إلى تصدير البيانات",
    "basedOn": "استنادًا إلى {name}",
    "noAccess": {
      "title": "لا يوجد ما يمكن تصديره بعد",
      "body": "ليست لديك صلاحية التصدير لأي جدول في هذا الاتصال. اطلب من المسؤول منحها من {link}.",
      "link": "الأدوار والصلاحيات"
    },
    "step": "الخطوة {n} من 3",
    "steps": {
      "source": "المصدر",
      "columns": "الأعمدة",
      "preview": "المعاينة"
    },
    "continue": "متابعة",
    "export": "تصدير",
    "back": "رجوع",
    "hint": {
      "chooseTable": "اختر جدولًا للمتابعة.",
      "fromAll": "البدء من كل أعمدة {table}.",
      "fromPage": "البدء من صفحة مرتبطة بـ {table}.",
      "noColumns": "أضف عمودًا واحدًا على الأقل للمتابعة.",
      "dupes": "عمودان يحملان العنوان نفسه. أعد تسمية أحدهما للمتابعة.",
      "order": "سيُكتب {n} من الأعمدة بهذا الترتيب.",
      "readSample": "اقرأ العيّنة قبل التصدير.",
      "downloads": "يُنزَّل الملف من تصدير البيانات عندما يصبح جاهزًا."
    },
    "source": {
      "title": "أي جدول؟",
      "search": "ابحث في الجداول…",
      "meta": "{rows} صفًا · {cols} عمودًا",
      "metaNoRows": "{cols} عمودًا",
      "usedBy": "{n, plural, zero {لا تستخدمه أي صفحة} one {تستخدمه صفحة واحدة} two {تستخدمه صفحتان} few {تستخدمه # صفحات} many {تستخدمه # صفحة} other {تستخدمه # صفحة}}",
      "locked": "لا صلاحية تصدير",
      "lockedToast": "ليست لديك صلاحية تصدير {table}"
    },
    "startFrom": {
      "title": "البدء من",
      "body": "حدّد من أين تبدأ قائمة الأعمدة. يمكنك تغيير كل شيء في الخطوة التالية.",
      "all": "كل أعمدة {table}",
      "page": "أعمدة صفحة — {page}",
      "pageMeta": "{page} · {n} عمودًا · {linked} مرتبطًا · {totals, plural, zero {لا مجاميع} one {مجموع واحد} two {مجموعان} few {# مجاميع} many {# مجموعًا} other {# مجموع}}",
      "none": "لا توجد صفحة مرتبطة بهذا الجدول"
    },
    "columns": {
      "title": "ما الذي يدخل في الملف.",
      "add": "إضافة أعمدة",
      "inFile": "في ملفك",
      "summary": "{n} عمودًا · {linked} مرتبطًا · {totals, plural, zero {لا مجاميع} one {مجموع واحد} two {مجموعان} few {# مجاميع} many {# مجموعًا} other {# مجموع}}",
      "reset": "إعادة الضبط إلى أعمدة الجدول",
      "removeAll": "إزالة الكل",
      "empty": {
        "title": "لا أعمدة بعد",
        "body": "أضف أعمدة من اللوحة، أو أعد الضبط إلى أعمدة الجدول نفسه."
      },
      "dragTitle": "اسحب لإعادة الترتيب، أو استخدم مفاتيح الأسهم",
      "reorder": "إعادة ترتيب {header}",
      "headerLabel": "العنوان في الملف",
      "masked": "يُصدَّر كـ ••••• ما لم تكن لديك صلاحية الكشف",
      "dupe": "عمود آخر يستخدم هذا العنوان",
      "removeTitle": "إزالة من الملف",
      "remove": "إزالة {header}"
    },
    "browser": {
      "search": "ابحث في الأعمدة…",
      "broken": "لم يعد هذا الرابط قابلًا للحل — ابدأه من جديد.",
      "brokenBack": "العودة إلى كل الجداول",
      "suggested": "مقترح",
      "fromTable": "من {table}",
      "fromTheTable": "من الجدول",
      "readOnly": "عمود للقراءة فقط",
      "noMatch": "لا يطابق أي عمود هذا البحث.",
      "allIn": "كل أعمدة هذا الجدول موجودة في ملفك بالفعل.",
      "linked": "من الجداول المرتبطة",
      "budget": "{used} من {max}",
      "inbound": "الجداول التي ترتبط بهذا الجدول",
      "via": "عبر {column}",
      "count": "العدد",
      "aggregate": "التجميع",
      "add": "إضافة",
      "singleNote": "الحد الأدنى والأقصى يأخذان عمودًا واحدًا.",
      "limit": "بلغت الحد — أزل واحدًا لتضيف آخر",
      "fourMax": "حتى أربعة أعمدة",
      "pickNumeric": "اختر عمودًا رقميًا أولًا",
      "already": "{header} موجود في ملفك بالفعل",
      "added": "تمت إضافة {header}",
      "calculated": "محسوب",
      "hop": "أضف عمودًا، أو اتبع رابطًا آخر للخارج.",
      "hopLimit": "ثلاث قفزات هي الحد. أضف عمودًا هنا، أو ارجع خطوة.",
      "addName": "إضافة {name}",
      "noRead": "لا صلاحية قراءة"
    },
    "calc": {
      "arith": "جمع عمودين أو طرحهما",
      "first": "العمود الأول",
      "op": "العملية",
      "second": "العمود الثاني",
      "pct": "نسبة مئوية من عمود",
      "pctLabel": "النسبة المئوية",
      "pctOf": "% من",
      "column": "العمود",
      "rule": "قاعدة بحدّ",
      "if": "إذا",
      "isOver": "تجاوز",
      "then": "فـ",
      "else": "وإلا",
      "threshold": "الحد",
      "whenOver": "القيمة عند التجاوز",
      "otherwise": "القيمة وإلا",
      "needTwo": "أضف عمودين رقميين أولًا",
      "needOne": "أضف عمودًا رقميًا أولًا"
    },
    "gen": {
      "count": "عدد {table}",
      "countSrc": "عدد {table} عبر {column}",
      "foldSrc": "{fn} لـ {table}.{cols}",
      "linkedSrc": "{table}.{column} عبر {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{pct}% من {a}",
      "ruleHeader": "{then} أو {else}",
      "ruleSrc": "إذا تجاوز {a} {threshold} فـ {then}، وإلا {else}",
      "sumOf": "مجموع",
      "average": "متوسط",
      "min": "أدنى",
      "max": "أقصى"
    },
    "badge": {
      "key": "مفتاح",
      "linked": "مرتبط",
      "count": "عدد",
      "sum": "مجموع",
      "avg": "متوسط",
      "min": "أدنى",
      "max": "أقصى",
      "calculated": "محسوب",
      "masked": "مخفي"
    },
    "fold": {
      "sum": "مجموع",
      "avg": "متوسط",
      "min": "أدنى",
      "max": "أقصى"
    },
    "preview": {
      "title": "راجع الملف، ثم صدّر.",
      "fileName": "اسم الملف",
      "format": "الصيغة",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "الصفوف",
      "allRows": "كل الصفوف · {n}",
      "allRowsUnknown": "كل الصفوف",
      "viewRows": "صفوف عرض محفوظ",
      "savedView": "العرض المحفوظ",
      "viewLabel": "{name} · {filters} مرشحات · {rows} صفًا",
      "viewLabelNoRows": "{name} · {filters} مرشحات",
      "headerRow": "صف العناوين",
      "tabTable": "جدول",
      "tabRaw": "الملف الخام",
      "sample": "عيّنة من {n} صفًا · حُدّثت {when}",
      "justNow": "للتو",
      "minutesAgo": "{n, plural, zero {قبل # دقائق} one {قبل دقيقة} two {قبل دقيقتين} few {قبل # دقائق} many {قبل # دقيقة} other {قبل # دقيقة}}",
      "refresh": "تحديث",
      "failed": "تعذّر قراءة العيّنة.",
      "failedTimeout": "استجاب الاتصال ببطء شديد. لم يُنفَّذ التصدير نفسه.",
      "retry": "إعادة المحاولة",
      "headerOnly": "سيحتوي الملف على صف العناوين فقط."
    },
    "summary": {
      "title": "الملف",
      "columns": "الأعمدة",
      "rows": "الصفوف",
      "size": "الحجم التقديري",
      "retention": "الاحتفاظ",
      "kept": "يُحتفظ به 30 يومًا",
      "fileName": "اسم الملف"
    },
    "warn": {
      "title": "جدير بالمعرفة",
      "masked": "{n, plural, zero {لا يُصدَّر أي عمود مخفيًا} one {يُصدَّر عمود واحد مخفيًا} two {يُصدَّر عمودان مخفيين} few {تُصدَّر # أعمدة مخفية} many {يُصدَّر # عمودًا مخفيًا} other {يُصدَّر # عمود مخفيًا}}",
      "search": "لهذا العرض مصطلح بحث لا يمكن للتصدير حمله",
      "noRows": "ليس في هذا الجدول أي صفوف الآن"
    },
    "started": {
      "preparing": "جارٍ تجهيز {file} · {rows} صفًا",
      "ready": "جاهز · {rows} صفًا",
      "noteBusy": "سيظهر في تصدير البيانات ويُنزَّل من هناك عندما يصبح جاهزًا.",
      "noteReady": "جاهز. وهو موجود أيضًا في تصدير البيانات إن أردت العودة إليه لاحقًا.",
      "download": "تنزيل {format}",
      "busy": "جارٍ تجهيز الملف…",
      "another": "تصدير آخر",
      "failed": "فشل التصدير."
    },
    "toast": {
      "started": "بدأ التصدير"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, zero {# ساعة} one {ساعة واحدة} two {ساعتان} few {# ساعات} many {# ساعة} other {# ساعة}}",
      "days": "{count, plural, zero {# يوم} one {يوم واحد} two {يومان} few {# أيام} many {# يومًا} other {# يوم}}",
      "months": "{count, plural, zero {# شهر} one {شهر واحد} two {شهران} few {# أشهر} many {# شهرًا} other {# شهر}}",
      "years": "{count, plural, zero {# سنة} one {سنة واحدة} two {سنتان} few {# سنوات} many {# سنة} other {# سنة}}"
    },
    "keep": {
      "from": "{period} من {column}",
      "while": "ما دام أحد هذه يربط الشخص ({tables})، ثم {period} من انتهاء آخرها، أو من {column} إن كان ذلك لاحقًا. أما صفوف من لم يربطه أيٌّ من هذه قط فتبقى",
      "untilDeleted": "إلى أن يحذفه أحد",
      "untilRead": "يُحتفظ به حتى قراءته، ثم لمدة {period}",
      "session": "حتى تسجّل الخروج، و{period} على الأكثر",
      "floor": "{period}، ولا تقل أبدًا عن سنة ما دامت السجلات تُدوَّن"
    },
    "then": {
      "delete": "ثم يُحذف",
      "empty": "ثم تُفرَّغ {columns} ويبقى الباقي",
      "bundle": "ثم يُحذف مع سنة الإجازات الخاصة به"
    },
    "law": {
      "tax": "يُلزم قانون الضرائب بالاحتفاظ بها: المحو يتركها حتى انتهاء المدة.",
      "health": "يُلزم قانون الصحة بالاحتفاظ بها: المحو يتركها حتى انتهاء المدة.",
      "contract": "يُلزم قانون العقود بالاحتفاظ بها: المحو يتركها حتى انتهاء المدة.",
      "safety": "يُلزم قانون السلامة بالاحتفاظ بها: المحو يتركها حتى انتهاء المدة.",
      "workingTime": "يُلزم قانون ساعات العمل بالاحتفاظ بها: المحو يتركها حتى انتهاء المدة."
    },
    "readers": {
      "qualified": "{role} ({limits})",
      "none": "لا يقرؤه أي دور",
      "private": "الشخص المعني فقط",
      "you": "أنت",
      "maker": "من أنشأ الملف"
    },
    "limits": {
      "own": "سجلاته الخاصة",
      "team": "سجلات فريقه",
      "some": "بعض السجلات",
      "columns": "بعض الأعمدة"
    },
    "table": {
      "named": "لا يقرأ هذا الجدول إلا دور يسمّيه صراحةً.",
      "logged": "كل مرة يفتح فيها أحد سجلًا منه، يُدوَّن ذلك في سجل القراءة."
    },
    "server": {
      "activity-log": "سجل النشاط: من غيّر سجلًا ومتى",
      "read-log": "سجل القراءة: من فتح سجلًا مدوَّنًا ومتى",
      "sign-ins": "عمليات الدخول إلى شاشات التطبيق: متى، دون عنوان أو جهاز",
      "notifications": "الإشعارات المرسلة إليك ومتى قرأتها",
      "sessions": "جلسات دخولك",
      "exports": "الملفات التي يصدّرها الموظفون من جدول"
    },
    "always": {
      "top-administrator": "يمكن للشخص الذي يدير هذا الخادم تقنيًا فتح كل شيء. في كل مرة يفتح فيها سجلًا مدوَّنًا عبر Adminium، يُدوَّن ذلك في سجل القراءة.",
      "outside-the-log": "من لديه وصول مباشر إلى قاعدة البيانات أو قرص الخادم يقع خارج ما يمكن لأي تطبيق تدوينه.",
      "holds": "السجل الموقوف يُحتفظ به بعد مدته إلى أن يُرفع الإيقاف.",
      "away-colleagues": "أثناء غيابك، يرى الزملاء فقط أنك غائب، وحتى اليوم فقط. ولا يرون السبب أبدًا.",
      "away-planned": "الإجازة التي لم تبدأ بعد تظهر للزملاء بكلمة غائب.",
      "away-managers": "يرى مديرك والموارد البشرية التواريخ كاملة والنوع.",
      "account-number": "يرى المديرون رقم حساب داخليًا على سجلات مرؤوسيهم. لا يسمّي أحدًا ولا يفتح شيئًا.",
      "exports-name-no-row": "لا يسمّي التصدير أي سجل، لذا لا يبحث فيه المحو. ويُحذف عند انتهاء مدته."
    }
  },
  "myData": {
    "about": "يضم هذا التنزيل ما هو محفوظ تحت عنوان البريد الإلكتروني الذي سجّلت الدخول به.",
    "alone": "عُثر على هذه السجلات بالعنوان وحده، ولا شيء فيها يبيّن صاحبها. فإن كان شخص آخر يستخدم العنوان أيضًا فقد تكون له:",
    "entries": "{count, plural, zero {لا سجلات} one {سجل واحد} two {سجلان} few {# سجلات} many {# سجلًا} other {# سجل}}",
    "others": "السجلات التي تحمل اسم شخص آخر غير مضمّنة. لمعرفة ما إذا كان محفوظًا عنك شيء آخر، اسأل الشركة."
  }
} as const;
