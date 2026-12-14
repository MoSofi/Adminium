// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/ar-EG/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "الرصيد المستحق",
    "paid": "المدفوع",
    "paidInFull": "مدفوعة بالكامل",
    "copyLink": "نسخ رابط الدفع",
    "emailLink": "إرسال رابط الدفع بالبريد الإلكتروني",
    "record": "تسجيل دفعة",
    "revoke": "إلغاء",
    "test": "اختبار",
    "refunded": "مستردة",
    "linkLine": "أُنشئ رابط الدفع في {made} · يعمل حتى {until}",
    "waitingWith": "بدأت دفعة عبر {way} في {date} · في انتظار البنك",
    "waitingPlain": "بدأت دفعة عبر الإنترنت في {date} · في انتظار البنك",
    "recordedBy": "سجّلها {name}",
    "online": "دفع عبر الإنترنت ({service})",
    "listLabel": "الدفعات على هذا السجل",
    "notice": {
      "draft": "أرسل الفاتورة أولًا. لا يمكن تسجيل دفعة إلا على فاتورة مُرسلة.",
      "private": "لا يستطيع العملاء الوصول إلى هذا الخادم، لذا روابط الدفع متوقفة. لا يزال بإمكانك تسجيل الدفعات.",
      "noAddress": "ليس لهذا الخادم عنوان عام بعد، لذا روابط الدفع متوقفة. اضبطه بوصفه «العنوان في روابط البريد» في المرسِلين. لا يزال بإمكانك تسجيل الدفعات.",
      "update": "يحتاج جدول الفواتير هذا إلى تحديث تطبيقه لقبول المدفوعات عبر الإنترنت.",
      "voided": "أُلغيت هذه الفاتورة. لا يمكن قبول أي دفعة.",
      "noCurrency": "لا توجد عملة لهذا السجل، لذا لا يمكن تسجيل دفعة.",
      "unclear": "مبلغ هذا السجل غير دقيق في عملته، لذا لا يمكن تسجيل دفعة.",
      "notPayable": "لا يمكن لهذا السجل قبول دفعة الآن."
    },
    "by": {
      "bank-transfer": "بتحويل بنكي",
      "cash": "نقدًا",
      "card": "ببطاقة على جهازنا الخاص",
      "cheque": "بشيك",
      "other": "بطريقة أخرى",
      "online": "عبر الإنترنت"
    },
    "toast": {
      "copied": "نُسخ رابط الدفع.",
      "replaced": "يحل رابط دفع جديد محل الرابط الذي أُنشئ في {date}.",
      "revoked": "أُلغي رابط الدفع. العنوان القديم لم يعد يعمل.",
      "recorded": "سُجّلت دفعة بقيمة {amount}.",
      "copyFailed": "أُنشئ رابط الدفع، لكن هذا المتصفح لم ينسخه: {url}",
      "failed": "لم ينجح ذلك: {message}",
      "emailed": "رابط الدفع في طريقه إلى {to}.",
      "refundRequested": "طُلب استرداد {amount}.",
      "refundFailed": "فشل استرداد {amount}: {reason}"
    },
    "moreFor": "المزيد لـ {ref}",
    "menu": {
      "refund": "استرداد…"
    },
    "why": {
      "pending": "هذه الدفعة ما زالت تنتظر البنك.",
      "full": "استُردت هذه الدفعة بالكامل.",
      "offline": "لا يمكن استرداد طريقة الدفع هذه عبر الإنترنت. أعد المبلغ للعميل بنفسك.",
      "disputed": "على هذه الدفعة نزاع. رُدّ على النزاع أولًا في لوحة تحكم {service}.",
      "notTaken": "لم يُحصَّل أي مبلغ لهذه الدفعة."
    },
    "disputed": "نزاع",
    "disputeLine": "نزاع — رُدّ عليه في لوحة تحكم {service}",
    "disputeNote": "إذا خُسر النزاع، يعود المبلغ إلى العميل. لا تتغير الفاتورة من تلقاء نفسها.",
    "disputeClosed": "أُغلق النزاع. نتيجته في لوحة تحكم {service}.",
    "needsLook": "يحتاج إلى مراجعة",
    "demoService": "الخدمة التجريبية",
    "refund": {
      "dispute": "خُسر النزاع — أُعيد {amount} إلى العميل",
      "provider": "استرداد {amount} تم في لوحة تحكم {service}",
      "staff": "استرداد {amount} تم في Adminium",
      "done": "تم",
      "waitingCustomer": "بانتظار العميل",
      "failed": "فشل",
      "failedNext": "تواصل مع العميل وسجّل ما تتفقان عليه.",
      "cancelled": "أُلغي: لم يُسترد أي مبلغ",
      "requested": "تم طلبه",
      "written": "استرداد {amount}",
      "disputeWon": "كُسب النزاع — عاد {amount}",
      "undone": "أُلغي",
      "by": "بواسطة {person}"
    },
    "partlyRefunded": "مستردة جزئيًا",
    "disputeWon": "تم كسب النزاع.",
    "disputeLost": "خُسر النزاع. عاد {amount} إلى العميل.",
    "disputeLostPlain": "خُسر النزاع. عاد المبلغ إلى العميل."
  },
  "record": {
    "title": "تسجيل دفعة",
    "amount": "المبلغ",
    "way": "طريقة الدفع",
    "wayPh": "اختر طريقة الدفع",
    "ways": {
      "bank-transfer": "تحويل بنكي",
      "cash": "نقدًا",
      "card": "بطاقة على جهازنا الخاص",
      "cheque": "شيك",
      "other": "أخرى"
    },
    "date": "التاريخ",
    "note": "ملاحظة",
    "notePh": "اختياري",
    "approval": "رمز الموافقة",
    "approvalHelp": "حتى 12 حرفًا ورقمًا.",
    "approvalErr": "حروف وأرقام فقط، حتى 12.",
    "last4": "آخر أربعة أرقام",
    "last4Err": "أدخل آخر أربعة أرقام فقط.",
    "cardNumber": "يبدو هذا رقم بطاقة كاملًا. لا تكتب أرقام البطاقات هنا أبدًا.",
    "amountErr": "أدخل مبلغًا أكبر من صفر.",
    "overDue": "هذا أكثر من المبلغ المستحق {amount}.",
    "dateErr": "لا يمكن أن يكون يوم الدفع في المستقبل.",
    "pendingWarn": "هناك دفعة عبر الإنترنت في انتظار البنك. قد يؤدي تسجيل دفعة أخرى إلى أخذ المال مرتين.",
    "cancel": "إلغاء",
    "submit": "تسجيل الدفعة",
    "close": "إغلاق",
    "failed": "لم تُسجّل الدفعة: {message}"
  },
  "notice": {
    "landed": {
      "title": "تم استلام دفعة",
      "body": "{amount} مقابل {label}",
      "bodyWith": "{amount} مقابل {label} عبر {paidWith}"
    },
    "look": {
      "title": "دفعة تحتاج إلى مراجعة",
      "titleTest": "دفعة تجريبية تحتاج إلى مراجعة",
      "notRecorded": "تم الدفع عبر {provider} ولم تُسجَّل: {label}",
      "notYet": "تم الدفع عبر {provider} ولم تُسجَّل بعد: {label}",
      "amount": "تم الدفع عبر {provider} بمبلغ غير المطلوب: {label}",
      "voided": "تم الدفع عبر {provider} بعد الإلغاء: {label}",
      "mode": "تم الدفع عبر {provider} في الوضع الآخر، ولم يُعتمد: {label}",
      "twice": "تم الدفع مرتين عبر {provider}: {label}",
      "missing": "الدفعة المسجَّلة لم تعد موجودة: {label}",
      "refundedThere": "استُرد في لوحة تحكم {provider}: {amount} على {label}. مسجّل."
    },
    "key": {
      "title": "رفضت خدمة {provider} المفتاح",
      "body": "المدفوعات متوقفة حتى يُحفظ مفتاح يعمل."
    },
    "webhook": {
      "title": "لا يصل شيء من webhook خدمة {provider}",
      "body": "لا حدث منذ {date}. يُعثر على المدفوعات بالاستعلام، بشكل أبطأ.",
      "bodyNever": "لم يصل أي حدث مباشر بعد. يُعثر على المدفوعات بالاستعلام، بشكل أبطأ."
    },
    "reads": {
      "title": "يستعلم Adminium من {provider} بوتيرة أقل",
      "body": "استُخدم نصف الاستعلامات التي تسمح بها {provider} هذا الشهر."
    },
    "keysRemoved": {
      "title": "أُزيلت مفاتيح {provider}",
      "body": "بواسطة {by}. لن تبدأ أي دفعة عبر {provider} حتى تُحفظ مفاتيح جديدة."
    },
    "redirect": {
      "account": "مفتاح الدفع يتبع الآن حسابًا آخر",
      "bank": "تغيّرت البيانات المصرفية للتحويلات",
      "payAddress": "تغيّر عنوان الدفع",
      "body": "كان {from} · الآن {to} · بواسطة {by}",
      "byTo": "الآن {to} · بواسطة {by}",
      "byOnly": "بواسطة {by}"
    },
    "refundFailed": {
      "title": "فشل الاسترداد",
      "titleTest": "فشل استرداد تجريبي",
      "body": "{amount} إلى {paidWith}"
    },
    "dispute": {
      "title": "فُتح نزاع",
      "titleTest": "فُتح نزاع تجريبي",
      "body": "{label} · الرد قبل {date}",
      "bodyNoDate": "{label} · رُدّ عليه في لوحة تحكم {provider}",
      "lostTitle": "خُسر النزاع",
      "lostTitleTest": "خُسر نزاع تجريبي",
      "lostBody": "{label} · أُعيد {amount} إلى العميل"
    },
    "appPayablesChanged": {
      "title": "تم إيقاف المدفوعات في {app}",
      "body": "غيّر تحديثه طريقة استلام المدفوعات. راجعه في المدفوعات ثم شغّله مرة أخرى."
    },
    "appMembershipsChanged": {
      "title": "تم إيقاف العضويات في {app}",
      "body": "غيّر تحديثه طريقة حفظ العضويات. راجعها في المدفوعات ثم شغّلها مرة أخرى."
    },
    "cardTesting": {
      "title": "تم إيقاف المدفوعات من تطبيقاتك مؤقتًا",
      "body": "تم رفض بطاقات من {count} عناوين مختلفة خلال ساعة، ويبدو أن أحدًا يجرّب بطاقات مسروقة. تم إيقاف المدفوعات التي تبدأ من شاشات تطبيقاتك لمدة ساعة؛ وتظل روابط الدفع التي ترسلها تعمل. يمكنك استئنافها في المدفوعات."
    },
    "autoRefund": {
      "title": "تم الاسترداد تلقائيًا",
      "body": "{amount} مقابل {label}، بعد إلغائه المجاني في {app}"
    },
    "memberships": {
      "title": "عضويات تحتاج إلى مراجعة",
      "looks": "عدد عضويات {app} التي تحتاج إلى مراجعة: {n}.",
      "prices": "عدد عضويات {app} بسعر محدد لدى {provider} وليس بإحدى خططه: {n}.",
      "pastDue": "عدد عضويات {app} المتأخرة في الدفع: {n}.",
      "stuck": "عدد أحداث العضويات التي تعذرت تسويتها: {n}.",
      "endedTalking": "انتهت عضوية هنا، لكن اشتراكها لدى {provider} ما زال يرسل أخبارًا. تحقق من أن {provider} توقف عن تحصيل المبالغ.",
      "silent": "جُددت عضويات لدى {provider} ولم تصل أي أخبار. تُكتشف التجديدات الآن بالسؤال، وبشكل أبطأ.",
      "putRight": "عدد صفوف أعضاء {app} التي لم تعد تطابق عضوياتها وتم تصحيحها: {n}."
    }
  },
  "refund": {
    "step1": "الخطوة 1 من 2",
    "step2": "الخطوة 2 من 2",
    "title": "استرداد دفعة",
    "close": "إغلاق",
    "amount": "المبلغ",
    "full": "كامل",
    "part": "جزء",
    "upTo": "يمكن استرداد ما يصل إلى {amount}",
    "reason": "السبب",
    "reasons": {
      "requested_by_customer": "بطلب من العميل",
      "duplicate": "مكررة",
      "fraudulent": "احتيالية",
      "other": "سبب آخر"
    },
    "note": "ملاحظة",
    "notePh": "اختياري",
    "goesBack": "يعود إلى {paidWith}. عادةً خلال 5–10 أيام.",
    "goesBackPlain": "يعود بالطريقة التي دُفع بها. عادةً خلال 5–10 أيام.",
    "cancel": "إلغاء",
    "continue": "متابعة",
    "question": "استرداد {amount} إلى {paidWith}؟",
    "questionPlain": "استرداد {amount}؟",
    "cantUndo": "لا يمكن التراجع عن ذلك.",
    "back": "رجوع",
    "submit": "استرداد",
    "failed": "لم يُطلب الاسترداد: {message}",
    "lost": "لم يصل أي رد. اضغط «استرداد» مرة أخرى: سيُطلب الاسترداد نفسه، ولن يُطلب استرداد ثانٍ أبدًا.",
    "refusal": {
      "inApp": "استرد هذا الدفع في تطبيقه، حيث تُحفظ استرداداته."
    }
  }
} as const;
