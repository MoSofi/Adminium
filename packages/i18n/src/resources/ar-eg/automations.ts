// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/ar-EG/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "قواعد الأتمتة",
    "subtitle": "شغّل سير العمل تلقائيًا عندما يحدث شيء ما.",
    "new": "قاعدة جديدة",
    "empty": {
      "title": "لا توجد قواعد بعد",
      "body": "أنشئ قاعدة لتشغيل الخطوات تلقائيًا عندما يحدث شيء ما."
    },
    "none": "اختر قاعدة لعرض مسارها"
  },
  "kpi": {
    "activeRules": "القواعد النشطة",
    "runsToday": "عمليات التشغيل اليوم",
    "successRate": "معدّل النجاح",
    "timeSaved": "الوقت الموفَّر (شهريًا)"
  },
  "filter": {
    "all": "الكل",
    "active": "نشطة",
    "paused": "متوقفة مؤقتًا"
  },
  "card": {
    "runs": "تشغيل",
    "success": "نجاح",
    "never": "لم تُشغَّل قط",
    "toggle": "تبديل"
  },
  "status": {
    "active": "نشطة",
    "paused": "متوقفة مؤقتًا"
  },
  "flow": {
    "steps": "{count, plural, zero {# خطوة} one {خطوة واحدة} two {خطوتان} few {# خطوات} many {# خطوة} other {# خطوة}}",
    "saves": "توفّر {time} لكل تشغيل",
    "runs30d": "تشغيل خلال ٣٠ يومًا",
    "success": "نجاح",
    "test": "اختبار",
    "running": "قيد التشغيل",
    "noSample": "لا يوجد سجل للاختبار — أضف واحدًا أولًا",
    "menu": "إجراءات القاعدة"
  },
  "menu": {
    "rename": "إعادة تسمية",
    "duplicate": "تكرار",
    "delete": "حذف"
  },
  "delete": {
    "title": "حذف {name}؟",
    "body": "سيُحذف سجل عمليات التشغيل معها، ولا يمكن التراجع عن ذلك.",
    "confirm": "حذف",
    "cancel": "إلغاء"
  },
  "save": {
    "unsaved": "تغييرات غير محفوظة",
    "saving": "جارٍ الحفظ…",
    "saved": "تم حفظ كل التغييرات",
    "action": "حفظ"
  },
  "guard": {
    "title": "المغادرة دون حفظ؟",
    "body": "ستفقد تغييراتك على هذه القاعدة.",
    "stay": "متابعة التحرير",
    "leave": "مغادرة"
  },
  "toast": {
    "saved": "تم حفظ القاعدة",
    "enabled": "{name} مفعَّلة",
    "paused": "{name} متوقفة مؤقتًا",
    "incomplete": "أكمل «{step}» قبل تفعيل هذه القاعدة",
    "duplicated": "تم تكرار {name}",
    "deleted": "تم حذف {name}",
    "failed": "لم يتم الحفظ — {reason}",
    "unfilled": "«{step}» سترسل {names} كما هي مكتوبة — لا شيء يملؤها"
  },
  "canvas": {
    "insert": "أدرج خطوة هنا",
    "addStep": "إضافة خطوة",
    "remove": "إزالة الخطوة"
  },
  "kind": {
    "trigger": "مُشغِّل",
    "condition": "مرشّح",
    "branch": "إذا / وإلا",
    "wait": "تأخير",
    "action": "إجراء"
  },
  "branch": {
    "ifMatches": "إذا تطابق",
    "otherwise": "وإلا"
  },
  "picker": {
    "title": "إضافة خطوة",
    "before": "قبل · {title}",
    "end": "في نهاية المسار",
    "inBranch": "داخل الفرع · {label}",
    "actions": "الإجراءات",
    "logic": "المنطق",
    "close": "إغلاق",
    "addOns": "من الإضافات",
    "addOnStep": "{addOn}: {step}"
  },
  "pick": {
    "email": "إرسال بريد إلكتروني",
    "emailDesc": "من قالب محفوظ",
    "notification": "إرسال إشعار",
    "notificationDesc": "إبلاغ أشخاص على هذا الخادم",
    "create": "إنشاء سجل",
    "createDesc": "إضافة صف إلى جدول",
    "update": "تحديث حقل",
    "updateDesc": "الكتابة مرة أخرى في سجل",
    "webhook": "استدعاء Webhook",
    "webhookDesc": "إرسال البيانات إلى أي مكان",
    "slack": "رسالة Slack",
    "slackDesc": "النشر في قناة",
    "branch": "تفرّع إذا / وإلا",
    "branchDesc": "التقسيم إلى مسارين",
    "filter": "المتابعة فقط إذا",
    "filterDesc": "التوقف عند عدم التطابق",
    "wait": "انتظار / تأخير",
    "waitDesc": "التوقف قبل الخطوة التالية",
    "stop": "إيقاف سير العمل",
    "stopDesc": "إنهاء هذا التشغيل هنا",
    "document": "إنشاء مستند",
    "digest": "إرسال ملخص لكل شخص",
    "digestDesc": "بريد واحد لكل شخص، بصفوفه هو",
    "text": "إرسال رسالة نصية",
    "textDesc": "رسالة قصيرة من قالب رسالة نصية"
  },
  "node": {
    "email": {
      "sub": "القالب · اختر واحدًا",
      "summary": "القالب · {template} ← {to}"
    },
    "notification": {
      "sub": "اختر مَن تُبلغه",
      "summary": "إلى · {who}"
    },
    "create": {
      "sub": "الجدول · اختر واحدًا",
      "summary": "{table} · {count} قيمة"
    },
    "update": {
      "sub": "تعيين قيمة",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · حمولة JSON",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "القناة · أضف عنوان Webhook",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "انتظار / تأخير",
      "sub": "توقّف لمدة {duration}"
    },
    "stop": {
      "title": "إيقاف سير العمل",
      "sub": "ينهي التشغيل"
    },
    "condition": {
      "empty": "حدّد شرطًا"
    },
    "trigger": {
      "record": "عند {event} سجل في {table}",
      "interval": "كل {minutes} دقيقة",
      "daily": "يوميًا في {time}",
      "weekly": "أسبوعيًا يوم {day} في {time}",
      "monthly": "شهريًا في اليوم {day} الساعة {time}",
      "sub": "المُشغِّل · {event}",
      "figure": "عندما يتجاوز {figure} حدًّا"
    },
    "document": {
      "summary": "ينشئ مستندًا"
    },
    "digest": {
      "summary": "{template} · {count, plural, zero {بلا أقسام} one {قسم واحد} two {قسمان} few {# أقسام} many {# قسمًا} other {# قسم}}"
    },
    "text": {
      "sub": "قالب · اختر واحدًا",
      "summary": "رسالة نصية · {template} ← {to}"
    }
  },
  "event": {
    "created": "إنشاء",
    "updated": "تحديث",
    "deleted": "حذف"
  },
  "insp": {
    "stepName": "اسم الخطوة",
    "description": "الوصف",
    "condition": "الشرط",
    "lookAt": "انظر إلى",
    "thisRecord": "هذا السجل",
    "related": "السجلات المرتبطة",
    "field": "الحقل",
    "value": "القيمة",
    "countOf": "عدد",
    "where": "حيث",
    "isThisRecords": "يساوي حقل هذا السجل",
    "andWhere": "وحيث",
    "branchLabels": "تسميات الفروع",
    "onError": "المتابعة عند الخطأ",
    "onErrorBody": "تشغيل الخطوات اللاحقة حتى لو فشلت هذه الخطوة",
    "moveUp": "تحريك لأعلى",
    "moveDown": "تحريك لأسفل",
    "duplicate": "تكرار",
    "delete": "حذف",
    "close": "إغلاق",
    "settings": "الإعدادات",
    "documentNote": "هذه الخطوة تتبع ربط مستند. غيّر ما تنشئه ومن يُرسَل إليه من لوحة الإدارة › ربط المستندات.",
    "wordsIs": "{link}: {addOn} يقول {state}",
    "wordsNot": "{link}: {addOn} لا يقول {state}",
    "wordsIn": "متوفر",
    "wordsLow": "منخفض",
    "wordsOut": "نفد",
    "wordsNote": "تجيب إضافة على هذا الشرط. يكون غير متحقق طالما الإضافة متوقفة أو لا تستطيع الإجابة."
  },
  "op": {
    "is": "يساوي",
    "isNot": "لا يساوي",
    "contains": "يحتوي على",
    "gt": "أكبر من",
    "lt": "أصغر من",
    "isEmpty": "فارغ",
    "notEmpty": "غير فارغ",
    "withinNext": "خلال الـ",
    "withinLast": "خلال آخر",
    "moreThanAgo": "كان قبل أكثر من …",
    "moreThanAhead": "بعد أكثر من …"
  },
  "unit": {
    "minutes": "{count, plural, zero {دقيقة} one {دقيقة} two {دقيقتان} few {دقائق} many {دقيقة} other {دقيقة}}",
    "hours": "{count, plural, zero {ساعة} one {ساعة} two {ساعتان} few {ساعات} many {ساعة} other {ساعة}}",
    "days": "{count, plural, zero {يوم} one {يوم} two {يومان} few {أيام} many {يومًا} other {يوم}}"
  },
  "trig": {
    "title": "المُشغِّل",
    "kind": "متى",
    "record": "يتم {event} سجل",
    "schedule": "وفق جدول زمني",
    "table": "الجدول",
    "changed": "فقط عند تغيّر هذا العمود",
    "anyColumn": "أي عمود",
    "watch": {
      "on": "يراقب أيضًا الصفوف المكتوبة خارج Adminium · كل دقيقة · عبر {column}",
      "off": "المراقبة متوقفة: لا يحتوي هذا الجدول على عمود من نوع «{shape}» ولا على مفتاح تصاعدي، لذا لا تُشغِّل القاعدة إلا عمليات الكتابة عبر Adminium",
      "deleted": "لا يمكن مراقبة الصفوف المحذوفة؛ لا تُشغِّل القاعدة إلا عمليات الحذف عبر Adminium",
      "fromNow": "الصفوف من الآن فصاعدًا"
    },
    "when": "فقط عندما",
    "every": "كل",
    "at": "في",
    "timezone": "المنطقة الزمنية",
    "forEach": "لكل سجل في",
    "forEachWhere": "حيث",
    "noTable": "بدون جدول — تشغيل واحد لكل دورة",
    "once": "مرة واحدة لكل سجل",
    "onceBody": "السجل الذي تطابق سابقًا لا يُشغَّل مرة أخرى",
    "timeSaved": "الوقت الموفَّر لكل تشغيل",
    "timeSavedBody": "الدقائق التي كان سيقضيها شخص — تظهر بوصفها «توفّر» على القاعدة",
    "addCondition": "إضافة شرط",
    "connection": "الاتصال",
    "perSpell": "مرة أخرى عند التطابق من جديد",
    "perSpellBody": "السجل الذي يتوقف عن التطابق ثم يتطابق لاحقًا يُشغَّل من جديد: مرة لكل فترة كهذه"
  },
  "sched": {
    "interval": "فاصل زمني",
    "daily": "يوميًا",
    "weekly": "أسبوعيًا",
    "monthly": "شهريًا"
  },
  "email": {
    "template": "القالب",
    "to": "إلى",
    "toField": "البريد الإلكتروني لهذا السجل",
    "toFixed": "العناوين",
    "column": "العمود",
    "addresses": "أضف عنوانًا…",
    "placeholders": "المتغيرات",
    "ph": {
      "appOwned": "هذا القالب يخص تطبيقًا يملأ هذه المتغيرات بنفسه عند الإرسال. القاعدة تملأ فقط ما هو محدد هنا.",
      "hint": "ما يقرؤه القالب، وما يملأ كل متغير.",
      "record": "من هذا السجل",
      "rule": "تملؤه القاعدة",
      "mapped": "تملؤه هذه الخطوة",
      "backup": "له نص بديل خاص به",
      "unfilled": "غير مملوء",
      "fillWith": "املأ {token} بـ",
      "text": "نص",
      "textFor": "نص {token}"
    },
    "notAddress": "{column} ليس عنوانًا. اختر عمودًا يحتوي عنوانًا.",
    "templatesOff": "{count, plural, zero {لا قوالب متوقفة} one {قالب واحد متوقف وغير معروض} two {قالبان متوقفان وغير معروضين} few {# قوالب متوقفة وغير معروضة} many {# قالبًا متوقفًا وغير معروض} other {# قالب متوقف وغير معروض}}.",
    "templatesOffLink": "افتح قوالب البريد",
    "findColumn": "ابحث عن عمود…",
    "noColumn": "لا عمود مطابق.",
    "addressColumns": "أعمدة العناوين",
    "thisTable": "هذا الجدول · {table}",
    "fromLink": "عبر {link} · {table}.{column}",
    "toStaff": "الشخص المذكور في هذا السجل"
  },
  "notif": {
    "to": "إرسال إلى",
    "roles": "كل من لديه دور",
    "users": "أشخاص محددون",
    "title": "العنوان",
    "body": "الرسالة",
    "column": "الشخص المذكور في هذا السجل",
    "columnPick": "أي شخص",
    "columnChoose": "اختر عمودًا…",
    "columnNone": "لا يحتوي هذا الجدول على عمود يضم أحد الموظفين.",
    "columnEmpty": "السجل الذي لا يذكر أحدًا في ذلك العمود لا يُبلِّغ أحدًا، ويذكر التشغيل ذلك.",
    "urgent": "عاجل",
    "urgentBody": "يُبلَّغ فورًا، حتى في ساعات الهدوء لدى الشخص",
    "languages": "مكتوبة أيضًا بـ{languages}: يتلقاها كل شخص بلغته. تغيير العنوان أو الرسالة هنا يجعلها بلغة واحدة للجميع."
  },
  "rec": {
    "table": "الجدول",
    "values": "القيم",
    "addValue": "إضافة قيمة",
    "column": "العمود",
    "value": "القيمة",
    "now": "الآن",
    "fromSetting": "من الإعدادات: {column}",
    "dayCount": "{count, plural, zero {# يوم} one {يوم واحد} two {يومان} few {# أيام} many {# يومًا} other {# يوم}}",
    "daysAfter": "{days} بعد {from}",
    "remove": "إزالة هذه القيمة",
    "tokenHint": "استخدم {token} لأخذ القيمة من السجل",
    "name": "اسم الصف الجديد للخطوات اللاحقة (اختياري)",
    "nameHint": "تقرؤه خطوة لاحقة بالصيغة {token}"
  },
  "hook": {
    "url": "العنوان",
    "method": "الطريقة",
    "body": "المحتوى",
    "bodyJson": "JSON (الحدث، القاعدة، السجل)",
    "bodyText": "نص مخصّص",
    "header": "الترويسة",
    "headerName": "الاسم",
    "headerValue": "القيمة",
    "slackUrl": "عنوان Webhook الخاص بـ Slack",
    "slackText": "الرسالة"
  },
  "wait": {
    "for": "انتظر",
    "max": "حتى ٣٠ يومًا",
    "amount": "المقدار",
    "unit": "الوحدة"
  },
  "modal": {
    "title": "قاعدة جديدة",
    "subtitle": "شغّل سير العمل تلقائيًا عندما يحدث شيء ما.",
    "name": "اسم القاعدة",
    "namePlaceholder": "مثال: الترحيب بالمشتركين الجدد",
    "when": "عندما (المُشغِّل)",
    "then": "عندها (الإجراء)",
    "enable": "تفعيل فورًا",
    "enableBody": "تبدأ بالعمل فور إنشاء القاعدة",
    "cancel": "إلغاء",
    "create": "إنشاء القاعدة",
    "doneTitle": "تم إنشاء القاعدة",
    "doneBody": "قاعدتك مفعَّلة وستعمل في المرة القادمة التي تُشغَّل فيها.",
    "savedTitle": "تم حفظ القاعدة",
    "savedBody": "أكمل خطواتها ثم فعّلها.",
    "done": "تم",
    "trigger": {
      "recordCreated": "يتم إنشاء سجل",
      "recordUpdated": "يتم تحديث سجل",
      "recordDeleted": "يتم حذف سجل",
      "schedule": "وفق جدول زمني",
      "figure": "رقم يتجاوز حدًّا"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "ابحث في الجداول…",
    "tableEmpty": "لا يوجد جدول مطابق",
    "figure": {
      "board": "اللوحة",
      "pickBoard": "اختر لوحة",
      "card": "الرقم",
      "pick": "اختر رقمًا",
      "none": "لا تحتوي هذه اللوحة على أرقام مفردة",
      "direction": "الاتجاه",
      "above": "أعلى من",
      "below": "أقل من",
      "change": "يتغيّر بنسبة %",
      "line": "الحد"
    }
  },
  "logs": {
    "title": "سجلات سير العمل",
    "subtitle": "سجل تنفيذ عمليات الأتمتة لديك.",
    "refresh": "تحديث",
    "kpi": {
      "runsToday": "عمليات التشغيل اليوم",
      "success": "معدّل النجاح",
      "failed": "فاشلة",
      "avgDuration": "متوسط المدة"
    },
    "filter": {
      "all": "الكل",
      "success": "ناجحة",
      "failed": "فاشلة",
      "running": "قيد التشغيل"
    },
    "status": {
      "success": "ناجحة",
      "failed": "فاشلة",
      "running": "قيد التشغيل",
      "pending": "تبدأ {when}",
      "waiting": "في الانتظار · تستأنف {when}",
      "skipped": "متخطّاة",
      "cancelled": "ملغاة"
    },
    "trigger": "المُشغِّل",
    "duration": "المدة",
    "started": "بدأت",
    "trace": "أثر التنفيذ",
    "loadOlder": "تحميل الأقدم",
    "empty": {
      "title": "لا توجد عمليات تشغيل بعد",
      "filtered": "لا توجد عمليات تشغيل «{status}» خلال آخر ٧ أيام"
    },
    "select": "اختر عملية تشغيل لعرض أثرها",
    "justNow": "الآن"
  },
  "trace": {
    "trigger": "السجل = {label} · {summary}",
    "scheduleTick": "نبضة · {stamp}",
    "evaluated": "التقييم ← {result}",
    "stopped": "التقييم ← false · توقّف",
    "branch": "سلك «{label}»",
    "wait": "يستأنف {stamp}",
    "wouldWait": "سينتظر {duration}",
    "email": {
      "ok": "{smtp} · تم التسليم إلى {to}",
      "fail": "خطأ · {reason}",
      "would": "سيرسل «{subject}» إلى {to}",
      "noSmtp": "لم يتم إعداد SMTP — الإعدادات ← البريد الإلكتروني",
      "noRecipient": "لا يوجد مستلم: {column} فارغ",
      "unfilled": "لم يملأ شيء {names}"
    },
    "notif": {
      "ok": "تم إشعار {count, plural, zero {# شخص} one {شخص واحد} two {شخصان} few {# أشخاص} many {# شخصًا} other {# شخص}}"
    },
    "create": {
      "ok": "تم إنشاء {label}"
    },
    "update": {
      "ok": "تم تعيين {pairs}"
    },
    "write": {
      "would": "سيعيّن {pairs}"
    },
    "hook": {
      "ok": "{method} {path} ← {status} · {ms} م.ث",
      "fail": "{method} {path} ← {status}",
      "would": "سينفّذ {method} {url}"
    },
    "stop": "توقّف هنا",
    "undone": "تم التراجع عنه قبل تشغيله",
    "gone": "لم يعد السجل موجودًا",
    "ruleOff": "أُوقفت القاعدة أثناء الانتظار",
    "skipped": "—",
    "document": {
      "ok": "رُسم المستند · {number}",
      "skipped": "لم يُرسم مستند · {reason}",
      "would": "سيرسم {kind} · {name}",
      "off": "الربط موقوف · {name}"
    },
    "text": {
      "queued": "تمت إضافة الرسالة النصية إلى قائمة الانتظار لـ {to}",
      "held": "الرسالة النصية إلى {to} مؤجلة حتى {at}: خارج ساعات الإرسال",
      "would": "سيتم إرسال رسالة نصية إلى {to}",
      "wouldHold": "سيتم تأجيل رسالة نصية إلى {to} حتى {at}: خارج ساعات الإرسال",
      "notSent": "لم تُرسل رسالة نصية: {reason}",
      "reason": {
        "number": "تعذّرت قراءة الرقم",
        "cannotReceive": "لا يمكن لهذا الرقم استقبال الرسائل النصية",
        "country": "لا تُرسل رسائل نصية إلى هذا البلد",
        "kind": "لا يمكن إرسال هذا النوع من الرسائل من هنا",
        "stopped": "طلب هذا الشخص عدم تلقي رسائل نصية أخرى",
        "noConsent": "لم يوافق هذا الشخص على الرسائل النصية",
        "template": "لا يمكن إرسال القالب أو قيمة فيه",
        "unfilled": "أحد العناصر النائبة بلا قيمة",
        "optOut": "لا يمكن توفير طريقة لإلغاء الاشتراك لهذا المرسل",
        "notConnected": "لا يوجد مزود رسائل نصية متصل",
        "off": "الرسائل النصية متوقفة على هذا الخادم",
        "limit": "تم استنفاد حد الرسائل النصية لليوم",
        "hours": "ستؤخرها ساعات الإرسال أكثر من اللازم",
        "sample": "هذا صف تجريبي",
        "open": "لا يزال إرسال سابق لهذه الخطوة مفتوحًا"
      }
    }
  },
  "dur": {
    "ms": "{ms} م.ث",
    "s": "{s} ث",
    "none": "—"
  },
  "saved": {
    "h": "{h} س",
    "m": "{m} د"
  },
  "shipped": {
    "addOns": "من إضافاتك",
    "apps": "من تطبيقاتك",
    "partOff": "هذا الجزء متوقف، لذلك لا تعمل قواعده.",
    "edited": "غيّرتها أنت",
    "copy": "تعديل نسخة",
    "readOnly": "جاءت هذه القاعدة مع {name}. شغّلها أو أوقفها من هنا؛ ولتغيير ما تفعله، عدّل نسخة منها."
  },
  "heldBack": {
    "note": "أوقف تحديثٌ هذه القاعدة. لم تعمل من قبل قط، لأنها تبحث عن نص فيه شرطة سفلية أو علامة نسبة مئوية أو شرطة مائلة عكسية. عند إيقافها كان عدد السجلات المطابقة {count, plural, zero {#} one {#} two {#} few {#} many {#} other {#}}. شغّلها إذا كان ينبغي أن تبدأ لما يطابقها."
  },
  "addOn": {
    "gone": "الإضافة {name} لم تعد مثبّتة.",
    "goneNote": "تحتفظ الخطوة بإعداداتها. إذا عادت الإضافة عملت الخطوة من جديد؛ وحتى ذلك الحين لا يمكن تشغيل القاعدة.",
    "noRight": "دورك لا يسمح بإضافة صفوف في {name}، لذا لا يمكن لقاعدة تخصّك استخدام هذه الخطوة.",
    "optional": "{label} (اختياري)",
    "choose": "اختر…",
    "fillWith": "املأ «{label}» بـ",
    "fromColumn": "عمود من السجل",
    "typedAddress": "عنوان مكتوب",
    "typedNumber": "رقم مكتوب",
    "noRows": "جدول الإضافة غير موجود للاختيار منه.",
    "findRow": "ابحث عن واحد…",
    "noRow": "لا شيء مطابق.",
    "personRecord": "{record} نفسه",
    "personLink": "{link} في {record}",
    "noPerson": "لا يمكن الوصول إلى أي شخص من هذا السجل: جدوله لا يضم أشخاصًا، ولا يؤدي أي من روابطه إلى جدول أشخاص."
  },
  "assistant": {
    "changed": "{name} غيّر هذه القاعدة.",
    "undo": "التراجع عن تغيير {name}",
    "addedBy": "أضافه {name}"
  },
  "digest": {
    "help": "بريد واحد لكل شخص يضم فقط الصفوف التي تخصه ويحق له قراءتها. يُرسل في الوقت الذي اختاره كل شخص للملخصات، أو عند تشغيل القاعدة.",
    "sectionKey": "اسم القسم (يذكره مقطع الصفوف في القالب)",
    "chooseTable": "اختر جدولًا…",
    "owner": "الصفوف التي يكون فيها هذا الشخص",
    "readable": "كل صف يصل إليه الشخص، أيًّا كان صاحبه. يُحفظ كما هو.",
    "conditions": "{count, plural, zero {ولا شرط آخر.} one {وشرط # آخر، يبقى كما هو.} two {وشرطان آخران، يبقيان كما هما.} few {و# شروط أخرى، تبقى كما هي.} many {و# شرطًا آخر، تبقى كما هي.} other {و# شرط آخر، تبقى كما هي.}}",
    "withinYear": "الصفوف الخاصة بهذا العام فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.",
    "withinDays": "{count, plural, zero {الصفوف الخاصة باليوم فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.} one {الصفوف الخاصة باليوم فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.} two {الصفوف الخاصة بآخر يومين فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.} few {الصفوف الخاصة بآخر # أيام فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.} many {الصفوف الخاصة بآخر # يومًا فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.} other {الصفوف الخاصة بآخر # يوم فقط حسب {column}، وفق تقويم النشاط. تبقى كما هي.}}",
    "limit": "بحد أقصى هذا العدد من الصفوف",
    "removeSection": "إزالة هذا القسم",
    "addSection": "إضافة قسم",
    "sendEmpty": "الإرسال حتى إن لم يوجد ما يُدرج",
    "sendEmptyBody": "متوقف: من لا صف له في أي قسم لا يتلقى بريدًا",
    "readAt": "قُرئت الأرقام في {when}."
  },
  "appFilter": {
    "note": "تُعرض قواعد {app} فقط.",
    "clear": "عرض كل القواعد"
  },
  "listed": {
    "summary": "الأشخاص المدرجون في {table}",
    "option": "الأشخاص المدرجون في هذا السجل",
    "pick": "مدرجون في",
    "choose": "اختر جدولًا…",
    "help": "من بين الأشخاص المدرجين، لا يُبلَّغ إلا من يستطيع تسجيل الدخول وفتح هذا السجل. السجل الذي لا يُدرج فيه أحد لا يُبلِّغ أحدًا، ويذكر التشغيل ذلك."
  },
  "mailClass": {
    "label": "نوع البريد",
    "marketing": "بريد تسويقي",
    "service": "بريد خدمة",
    "help": "بريد الخدمة (عرض سعر، إيصال، حجز) يصل حتى إلى من هم على قائمة عدم المراسلة. البريد التسويقي لا يصل إليهم أبدًا.",
    "why": "سبب مراسلتك",
    "newsletter": "النشرة الإخبارية",
    "surveys": "الاستبيانات",
    "subMarketing": "بريد تسويقي · {purpose}",
    "subService": "بريد خدمة",
    "recheck": "يتحقّق من الموافقة ومن قائمة عدم المراسلة مجددًا عند الإرسال.",
    "older": "حُفظت قبل أن يكون للبريد نوع: تُرسل كبريد خدمة حتى تختار."
  },
  "companyFill": {
    "label": "إكمال بيانات الشركة",
    "desc": "البيانات الفارغة، من السجلات المجانية",
    "title": "إكمال بيانات الشركة · {addOn}",
    "by": "البحث بواسطة",
    "byValue": "رقم الشركة، وإلا الاسم والمدينة",
    "registers": "السجلات",
    "registersOnly": "تستخدم القواعد السجلات المجانية فقط. لا تُقرأ المواقع والمصادر المدفوعة وعمليات البحث عن الأشخاص إلا عندما يضغط شخص ما على إكمال.",
    "emptyOnly": "يملأ الحقول الفارغة فقط. لا يتغير أي شيء كتبه شخص.",
    "budget": "حتى 50 عملية بحث يوميًا للقواعد، في كل سجل.",
    "pick": "السجلات · اختر واحدًا",
    "summary": "البيانات الفارغة من {registers}"
  },
  "text": {
    "characters": "حرف",
    "checked": "تُفحص الموافقة وقائمة عدم المراسلة النصية وساعات الإرسال وحد اليوم عند الإرسال. تُتخطى الرسالة التي لا يجوز إرسالها، ويستمر التشغيل.",
    "estimate": "تقدير، لسجل نموذجي",
    "fillWith": "نص، أو عمود من السجل",
    "noMoment": "بلا موعد: أرسل متى سمحت الساعات",
    "noProvider": "اربط مزوّدًا في الرسائل النصية أولًا.",
    "noTemplates": "لم يثبّت أي تطبيق قالب رسالة نصية بعد.",
    "notAfter": "لا ترسل أبدًا بعد",
    "openTexts": "فتح الرسائل النصية",
    "segments": "مقطع",
    "standard": "قياسي",
    "template": "قالب الرسالة النصية",
    "to": "عمود رقم الهاتف",
    "unicode": "Unicode"
  }
} as const;
