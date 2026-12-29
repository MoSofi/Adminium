// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/assistant.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "actions": {
    "saved": "已保存"
  },
  "ask": {
    "continue": "继续",
    "pick": "请在每组中各选一项",
    "picked": "已选择：{labels}",
    "ready": "就绪",
    "waiting": "等你决定"
  },
  "audit": {
    "note": "每一次操作都会记入审计日志"
  },
  "automation": {
    "action1": "在构建器中打开",
    "action2": "保存规则（关闭状态）",
    "blurb": "了解本页：{rules, plural, other {# 条规则}} · {templates, plural, other {# 个已启用的邮件模板}} · {tables, plural, other {# 张可读表}}",
    "chip1": "订单发货时给客户发一封感谢邮件",
    "chip2": "新增客户时通知管理员",
    "chip3": "每天早上标记已超过要求日期的订单",
    "confirm": {
      "body": "{name} 会把“{title}”以关闭状态加入自动化规则。在你开启之前不会运行任何内容。",
      "bodyOpen": "{name} 会把“{title}”以关闭状态加入自动化规则，并在构建器中打开。",
      "button": "以关闭状态保存",
      "title": "保存这条规则？"
    },
    "echo": {
      "editor": "已以关闭状态保存，正在构建器中打开。",
      "saved": "已保存到自动化规则，处于关闭状态。"
    },
    "greeting": "我能看到你的自动化规则、已启用的邮件模板，以及你的角色可读取的表。",
    "greetingSub": "说明什么时候该发生什么，我来起草规则。保存后它处于关闭状态，直到你将它开启。",
    "page": "自动化规则",
    "placeholder": "描述你需要的规则…",
    "readPage": "自动化规则 · {rules, plural, other {# 条规则}} · {tables, plural, other {# 张可读表}}",
    "scopePrimary": "automations",
    "workTitle": "已起草新规则",
    "applied": "已应用到此规则，尚未保存。",
    "apply": "应用到此规则",
    "handoff": "打开邮件模板来起草一个。",
    "handoffSub": "此对话会随你一起过去。",
    "handoffOpen": "打开邮件模板",
    "waiting": "等待模板",
    "savedOff": "将以关闭状态保存",
    "notSaved": "在你保存规则之前，不会保存任何内容。",
    "workTitleChange": "已修改打开的规则"
  },
  "button": "询问 {name}",
  "buttonTitle": "就此页面询问 {name}",
  "close": "关闭",
  "composer": {
    "send": "发送",
    "working": "处理中…"
  },
  "mic": {
    "speak": "对 {name} 说话",
    "stop": "停止聆听",
    "listening": "正在聆听",
    "asking": "请允许使用麦克风以便对 {name} 说话",
    "working": "正在记录您说的话…",
    "check": "检查文字，然后发送。",
    "stopped": "已在 {minutes, plural, other {# 分钟}}时停止。",
    "blocked": "此网站的麦克风已被阻止。请在浏览器地址栏中允许它。",
    "used": "今天的语音时间已用完。",
    "failed": "没有成功。请重试。",
    "noticeProvider": "您说的话会发送给 {provider} 进行记录。不会保留任何内容。",
    "noticeBrowser": "您说的话由浏览器自带的语音服务记录。",
    "noticeOk": "好的",
    "ownService": "您服务器的模型服务"
  },
  "speak": {
    "play": "朗读",
    "stop": "停止朗读",
    "settings": "朗读",
    "readAloud": "朗读回复",
    "speed": "速度",
    "voice": "语音",
    "voiceDefault": "浏览器自带的",
    "draft": "有一份草稿供您查看。",
    "proposal": "我已把将要更改的内容显示在屏幕上，供您查看。"
  },
  "confirm": {
    "cancel": "取消"
  },
  "details": {
    "checks": "检查项",
    "figures": "数字",
    "figuresValue": "{blocks, plural, other {# 个含数字的区块}}",
    "format": "格式",
    "formatEmailValue": "Adminium 邮件 · {blocks, plural, other {# 个区块}}",
    "formatInvoiceValue": "Adminium 发票模板 · {sections, plural, other {已启用 # 个板块}}",
    "lines": "明细",
    "linesValue": "{lines, plural, other {# 条明细}} · {total}",
    "noChecks": "未声明",
    "none": "无",
    "notPublished": "未发布",
    "notPublishedValue": "已保存为草稿",
    "notTouched": "未改动",
    "notTouchedValue": "不会改动任何客户数据行，也不会发送邮件",
    "record": "记录",
    "recordValue": "发票文档 · 新增 1 行 · 状态为草稿",
    "sources": "已读取的来源",
    "sourcesChosen": "选用的来源",
    "taxLines": "税目",
    "taxLinesValue": "{rate}%",
    "tokens": "令牌",
    "tokensValue": "输入 {in} · 输出 {out}",
    "variables": "变量"
  },
  "diff": {
    "adds": "+{n}",
    "against": "与 {name} 对比",
    "dels": "−{n}",
    "new": "新建 {kind} — 将写入的字段",
    "truncated": "对比结果已截断 — 打开草稿查看其余部分。"
  },
  "draft": {
    "account": "账户",
    "draft": "草稿",
    "due": "到期",
    "issued": "开具",
    "lineCount": "{n, plural, other {# 条明细}}",
    "lines": "提取的明细",
    "notTouched": "不会改动任何客户数据行，也不会发送邮件。",
    "status": "状态",
    "template": "模板",
    "total": "合计"
  },
  "echo": {
    "applied": "已放入编辑器 — 请检查高亮的区块。"
  },
  "email": {
    "action1": "发送测试邮件",
    "action2": "在编辑器中打开",
    "action3": "保存模板",
    "blurb": "了解本页：{templates, plural, other {# 个模板}} · {campaigns, plural, other {# 个营销活动}} · 品牌设置",
    "chip1": "为一张未付发票起草催款邮件",
    "chip2": "创建提前 3 天的预约提醒",
    "chip3": "把欢迎模板本地化为德语",
    "confirm": {
      "body": "{name} 会在邮件模板中创建“{title}”草稿。在你将其上线前不会发送给任何客户。",
      "bodyOpen": "{name} 会在邮件模板中创建“{title}”草稿，并在编辑器中打开。",
      "button": "保存为草稿",
      "title": "保存为新模板？"
    },
    "echo": {
      "editor": "已保存为草稿模板，正在编辑器中打开。",
      "sample": "已为 {record} 渲染示例。",
      "saved": "已保存为草稿模板。",
      "test": "已用示例数据向 {email} 发送测试。"
    },
    "greeting": "我能看到你的邮件模板 — 区块格式、你的品牌设置，以及每个模板可用的变量。",
    "greetingSub": "描述你需要的邮件，我会按 Adminium 的模板格式起草；保存前你可以先发一封测试邮件。",
    "language": {
      "saved": "已添加 {locale} 版本草稿。"
    },
    "page": "邮件模板",
    "placeholder": "描述你需要的模板…",
    "readPage": "邮件模板 · {templates, plural, other {# 个模板}} · 品牌设置",
    "scopePrimary": "email_templates",
    "workTitle": "已起草新的邮件模板"
  },
  "error": {
    "generic": "这次没成功，请再问一次。",
    "smtp": "尚未配置邮件。请在邮件设置中添加一个中继。",
    "tooLong": "这段对话超出了模型的上下文 — 请开始新的会话。",
    "tryAgain": "重试",
    "modelFormat": "此模型的回答方式不是 {name} 需要的。请在“设置 → AI”中换一个模型。",
    "modelFormatAsk": "此模型的回答方式不是 {name} 需要的。请让管理员换一个模型。",
    "setup": "刚才无法读取此页面。请再问一次。",
    "busy": "你的上一个问题还在处理中。请等待它完成，或先停止它。",
    "budget": "处理到一半停下了：今天的额度已用完。",
    "unreachable": "模型的地址没有任何响应。请确认它正在运行，然后重试。",
    "noModel": "模型不存在：提供方没有它。请在“设置 → AI”中选择其他模型。",
    "noModelAsk": "模型不存在：提供方没有它。请让管理员选择其他模型。"
  },
  "invoiceTemplate": {
    "action1": "换一个示例预览",
    "action2": "在编辑器中打开",
    "action3": "保存模板",
    "blurb": "了解本页：{templates, plural, other {# 个模板}} · 编号 {pattern} · {invoices, plural, other {# 张发票}}",
    "chip1": "为欧盟客户创建一个适用反向征收增值税的模板",
    "chip2": "为我的某个模板添加滞纳金说明板块",
    "chip3": "把我的某个模板调整为我们的品牌色",
    "confirm": {
      "body": "{name} 会把“{title}”作为草稿加入发票模板。现有发票不受影响。",
      "bodyOpen": "{name} 会把“{title}”作为草稿加入发票模板，并在编辑器中打开。",
      "button": "保存为草稿",
      "title": "保存为新的发票模板？"
    },
    "echo": {
      "editor": "已保存为草稿，正在编辑器中打开。",
      "noSample": "这里没有可用来生成示例的发票。",
      "sample": "已为 {record} 渲染示例。",
      "saved": "已保存为草稿模板。",
      "test": "已向 {email} 发送测试。"
    },
    "greeting": "我能看到你的发票模板、编号方案，以及模板使用的税目。",
    "greetingSub": "告诉我你需要的模板，我会按 Adminium 的发票格式构建，然后用真实账户数据渲染一个示例。",
    "language": {
      "saved": "已添加 {locale} 版本草稿。"
    },
    "page": "发票模板",
    "placeholder": "描述你需要的发票模板…",
    "readPage": "发票模板 · {templates, plural, other {# 个模板}} · 编号 {pattern}",
    "scopePrimary": "invoice_templates",
    "workTitle": "已构建新的发票模板"
  },
  "invoices": {
    "action1": "在编辑器中打开",
    "action2": "创建发票草稿",
    "blurb": "了解本页：{invoices, plural, other {# 张发票}} · {templates, plural, other {# 个模板}} · 你的角色可以{write, select, true {写入} other {读取}}",
    "chip1": "为某位客户创建上个月的发票",
    "chip2": "用上个月未开票的条目起草一张发票",
    "chip3": "列出已过到期日的发票",
    "confirm": {
      "body": "{name} 会把这张发票作为草稿加入发票列表。在你发送之前不会改动任何客户数据行。",
      "bodyOpen": "{name} 会把这张发票作为草稿加入发票列表，并在编辑器中打开。",
      "button": "创建草稿",
      "title": "创建这张发票草稿？"
    },
    "echo": {
      "editor": "已创建为草稿，正在发票编辑器中打开。",
      "sample": "已为 {record} 渲染示例。",
      "saved": "已创建为草稿，就在表格顶部。",
      "test": "已向 {email} 发送测试。"
    },
    "greeting": "我能看到发票表、你的模板，以及发票数据可能的来源。",
    "greetingSub": "告诉我要向谁开票，我会先问用哪个模板、从哪里取明细，然后才起草。",
    "language": {
      "saved": "已添加 {locale} 版本草稿。"
    },
    "page": "发票",
    "placeholder": "例如：为某位客户创建上个月的发票…",
    "readPage": "发票 · {invoices, plural, other {# 条记录}} · 你的角色可以{write, select, true {写入} other {读取}}",
    "scopePrimary": "invoices",
    "workTitle": "已起草发票"
  },
  "readOnly": {
    "noWrite": "你的角色在这里可以查看、起草和预览，但不能保存。",
    "noWriteTitle": "你的角色在这里无法执行此操作",
    "switchedOff": "此服务器已为 {name} 关闭保存。",
    "openSettings": "打开设置",
    "switchedOffTitle": "此服务器已为 {name} 关闭保存"
  },
  "report": {
    "action1": "运行完整预览",
    "action2": "在构建器中打开",
    "action3": "保存报告",
    "blurb": "了解本页：{reports, plural, other {# 份报告}} · {connection} · {tables, plural, other {# 张可读表}}",
    "chip1": "哪些客户占用的支持时间最多？来源由你来选",
    "chip2": "用客户和订单构建一份留存报告",
    "chip3": "创建一个月度运营回顾模板",
    "confirm": {
      "body": "{name} 会把“{title}”加入报告。它按需运行 — 在你设置计划之前不会定时执行。",
      "bodyOpen": "{name} 会把“{title}”加入报告，并在构建器中打开。",
      "button": "保存报告",
      "title": "保存这份报告？"
    },
    "echo": {
      "editor": "已保存到报告，正在构建器中打开。",
      "resampled": "已重新运行数据源 — 更新了 {n, plural, other {# 项数据}}。",
      "resampledRefused": "已重新运行数据源 — 更新了 {n, plural, other {# 项数据}}；{refused, plural, other {# 个数据源}}无法读取。",
      "resampledRefusedWhy": "已重新运行数据源 — 更新了 {n, plural, other {# 项数据}}；{refused, plural, other {# 个数据源}}无法读取：{why}",
      "sample": "已为 {record} 运行完整查询。",
      "saved": "已保存到报告。可在报告标题栏添加计划。",
      "test": "已向 {email} 发送测试。"
    },
    "greeting": "我能看到你的报告库，以及你的角色在 {connection} 中可读取的 {tables, plural, other {# 张表}}。",
    "greetingSub": "说出表和版式，或者直接把问题告诉我 — 我来挑选来源，并说明理由。",
    "language": {
      "saved": "已添加 {locale} 版本草稿。"
    },
    "page": "报告构建器",
    "placeholder": "要一份报告，或说出要用哪些表…",
    "readPage": "报表生成器 · {reports, plural, other {# 个报表}} · {tables, plural, other {# 张可读表}}",
    "scopePrimary": "reports",
    "workTitle": "已构建报告"
  },
  "scope": {
    "connection": "{connection} · {n, plural, other {# 张表}}",
    "extra": "+{n}",
    "title": "本次会话可读取的数据"
  },
  "steps": {
    "done": "完成",
    "failed": "失败",
    "note": {
      "ready": "就绪",
      "warning": "{n, plural, other {# 条警告}}"
    },
    "readPage": "已读取此页面",
    "step": "第 {n} 步",
    "title": {
      "answered": "已查询",
      "asked": "有一个问题要问你",
      "failed": "未能完成",
      "proposed": "已算出将会更改的内容"
    },
    "working": "正在处理"
  },
  "tabs": {
    "details": "详情",
    "diff": "差异",
    "preview": "预览"
  },
  "tokens": {
    "hint": "约 {n} 令牌",
    "title": "本次会话已用令牌",
    "value": "{n} 令牌"
  },
  "try": "试试",
  "tryFrom": "来自 {addOn}",
  "unavailable": {
    "askAdmin": "请让管理员配置一个。",
    "forbidden": "你没有使用 {name} 的权限。",
    "network": "本实例已关闭对外网络功能。",
    "noProvider": "尚未配置 AI 服务商。",
    "settings": "打开 设置 → AI"
  },
  "budget": {
    "usedUp": "今天的额度已用完。将于 {time} 重新开始。"
  },
  "data": {
    "page": "此页面",
    "blurb": "了解此页面：{table} · {tables, plural, other {# 张可读的表}}",
    "blurbNoTable": "了解此页面 · {tables, plural, other {# 张可读的表}}",
    "greeting": "我可以读取此页面显示的内容，以及你的角色可以读取的其他表。",
    "greetingSub": "可以问这里的行。我用文字回答，附上数字，并说明读了哪些表。",
    "placeholder": "就这些数据提问…",
    "chip1": "这里显示了多少行？",
    "chip2": "总结此页面显示的内容",
    "chip3": "最近有什么变化？",
    "workTitle": "已读取数据",
    "scopePrimary": "此页面",
    "readPage": "{page} · {table} · {tables, plural, other {# 张可读的表}}",
    "readPageNoTable": "{tables, plural, other {# 张可读的表}}",
    "confirm": {
      "title": "这里没有可保存的内容",
      "body": "{name} 在此页面不起草任何内容。",
      "button": "关闭"
    }
  },
  "general": {
    "page": "此服务器",
    "blurb": "了解此服务器 · {tables, plural, other {# 张可读的表}}",
    "greeting": "我可以读取您的角色有权读取的表，并告诉您在哪里完成各项操作。",
    "greetingSub": "可以询问您的数据，或在哪里更改某项内容。我会用文字回答，并附上该位置的链接。",
    "placeholder": "询问此服务器…",
    "chip1": "在哪里邀请同事？",
    "chip2": "我在此服务器上能看到什么？",
    "chip3": "哪个表的行数最多？",
    "workTitle": "已查找",
    "scopePrimary": "服务器",
    "readPage": "{tables, plural, other {# 张可读的表}}"
  },
  "answer": {
    "from": "来源：",
    "part": "已读取 {table} 的 {total, number} 行中的 {returned, number} 行。",
    "nothingRead": "此回答未读取任何数据。",
    "readAgain": "重新读取",
    "readAgainAsk": "{question} 请读取数据后再回答。",
    "forgot": "{name} 已不再记得最早的 {count, plural, other {# 条消息}}。"
  },
  "suggestion": {
    "open": "打开",
    "openLabel": "在 Add-ons 中打开 {addOn}",
    "askAdmin": "请让管理员安装此项。"
  },
  "panel": {
    "loading": "正在加载对话…",
    "recordOpen": "{page} · 已打开 {record}",
    "rowsShown": "{page} · {rows, plural, other {显示 # 行}}",
    "new": "新对话",
    "earlier": "{count, plural, other {有 # 条更早的消息未显示}}。",
    "onPage": "在 {page}",
    "closedElsewhere": "此对话已在另一个窗口中关闭。",
    "stillWorking": "{name} 仍在处理您的上一个问题。",
    "stop": "停止",
    "pageDialog": "请先关闭页面上打开的内容，再使用 {name}。",
    "aged": "您之前的对话因时间过久已关闭。"
  },
  "chip": {
    "selected": "{count, plural, other {已选 # 项}}",
    "record": "已打开的记录",
    "filtered": "{rows, plural, other {# 行已筛选}}",
    "filteredUnknown": "已筛选的行",
    "remove": "不带“{label}”提问"
  },
  "parked": {
    "madeOn": "创建于 {page}。",
    "open": "打开 {page} 以使用此草稿",
    "deleted": "此草稿的文档已被删除。"
  },
  "proposal": {
    "checking": {
      "title": "待确认的更改",
      "line": "正在检查会更改什么…"
    },
    "badge": {
      "replaced": "已被替换",
      "expired": "已过期",
      "cancelled": "已取消",
      "parked": "已搁置"
    },
    "replaced": "之后又问了别的问题。没有任何更改。",
    "expired": "此提议已过去 30 分钟。请重新提问。",
    "overCap": "共 {count} 项更改；一次最多可确认 {cap} 项。更多请使用页面自带的批量工具。",
    "applying": "处理中…",
    "undone": "已撤销。一切恢复原样。",
    "undonePart": "已撤回 {count, plural, other {#}} 项更改。",
    "undoneRest": "其余保持已更改。",
    "interrupted": "此操作中途停止了。",
    "group": {
      "done": "已完成",
      "check": "请检查此项",
      "checkLine": "保存被中断。它可能已更改，也可能没有。",
      "notTried": "未尝试",
      "shared": "{count, plural, other {#}} 行的 {field} {arrow} {value}"
    },
    "openHome": "打开{page}",
    "notTried": "未尝试：同时请求过多。请一分钟后再问。",
    "again": "重新提议其余部分",
    "againAsk": "请重新提议未完成的更改：\n{rows}",
    "undo": "撤销",
    "undoSome": "撤销 {total} 项中的 {count} 项",
    "undoPassed": "撤销时间已过。",
    "noUndo": "此操作无法在这里撤销。",
    "noUndoSome": "{count, plural, other {#}} 项更改无法在这里撤销。",
    "notChanged": "以下 {count, plural, other {#}} 项未更改：",
    "cancelled": "没有任何更改。",
    "parked": "打开{page}以使用此项。",
    "someRefused": "{count, plural, other {#}} 项更改中有 {refused} 项无法执行。",
    "changedSince": "自向你展示后，此内容已发生变化。确认前请再看一遍。",
    "fix": "让 {name} 修正",
    "fixAsk": "其中一部分无法执行。请改正以下各项后重新提议，并使用表自身的列名；只去掉完全无法执行的内容：\n{reasons}",
    "send": {
      "template": "模板",
      "subject": "主题",
      "to": "收件人",
      "roles": "所有拥有 {roles} 角色的人（{count, plural, other {#}} 人）",
      "open": "打开模板",
      "skipped": "{count, plural, other {#}} 人已退订，不会收到。"
    },
    "more": "还有 {count} 项。放大查看全部。",
    "irreversible": "此操作无法撤销。",
    "chosen": "已选 {picked}/{count}",
    "large": "放大查看",
    "doc": {
      "email": "邮件模板",
      "report": "报告",
      "rule": "规则",
      "invoice": "发票",
      "invoiceTemplate": "发票模板"
    },
    "ask": {
      "change": "更改 {count, plural, other {#}} 行",
      "add": "添加 {count, plural, other {#}} 行",
      "delete": "删除 {count, plural, other {#}} 行",
      "save": "另存为新的{what}",
      "saveOver": "覆盖保存“{name}”",
      "deleteDoc": "删除“{name}”",
      "deleteDocs": "删除 {count, plural, other {#}} 个文档",
      "send": "发送给 {count, plural, other {#}} 人",
      "mixed": "执行 {count, plural, other {#}} 项更改"
    },
    "done": {
      "changePart": "已更改 {count, plural, other {#}} 行中的 {done} 行。",
      "part": "已执行 {count, plural, other {#}} 项更改中的 {done} 项。",
      "change": "已更改 {count, plural, other {#}} 行。",
      "add": "已添加 {count, plural, other {#}} 行。",
      "delete": "已删除 {count, plural, other {#}} 行。",
      "save": "已保存。",
      "deleteDoc": "已删除 {count, plural, other {#}} 个文档。",
      "send": "正在发送给 {count, plural, other {#}} 人。",
      "mixed": "已执行 {count, plural, other {#}} 项更改。"
    },
    "refused": {
      "generic": "服务器拒绝了此操作。",
      "switchedOff": "此服务器已为 {name} 关闭此功能。",
      "notThisTable": "在这里只能更改提问所在页面的表。",
      "notData": "这不是你的数据表。",
      "noChange": "该行已是这些值。",
      "unsafeKey": "无法使用该 ID。",
      "notFound": "此项已不存在。",
      "notOffered": "无法在这里执行此操作。",
      "builtIn": "内置邮件需在其自己的页面上更改。",
      "notCampaign": "只有营销邮件可以发送给人员。",
      "noRecipients": "没有人会收到这封邮件。",
      "notLive": "草稿需由人开启后才能发送。",
      "fields": "已拒绝：{reasons}。",
      "field": {
        "invalid": "“{column}”不接受这个值",
        "notAllowed": "此处不能设置“{column}”",
        "outOfRange": "“{column}”超出范围",
        "required": "“{column}”需要一个值",
        "tooLong": "“{column}”太长",
        "choiceNeeded": "“{column}”需要选择一个值：此角色不能将其留空不选",
        "unknown": "没有“{column}”这一列"
      },
      "notSeen": "这个营销活动的最新版本由 {name} 撰写，之后还没有人看过。请先在编辑器中打开它并按“确认无误”，或保存它。"
    },
    "row": {
      "untitled": "未命名",
      "new": "新行",
      "switchesOff": "保存后为关闭状态：查看后再重新开启。"
    },
    "delete": {
      "reference": "{table} 中 {count} 行",
      "references": "其他行引用了此项：{list}。它们会随之删除或更改，与页面自身的删除相同。",
      "unread": "有您看不到的行引用了此项。它们会随之删除或更改，与页面自身的删除相同。",
      "reason": "原因：{reason}",
      "noReason": "未说明原因"
    },
    "noneAble": "这些都无法执行",
    "checkAgain": "重新检查",
    "undoFailed": "{count, plural, other {#}} 项更改未能撤回。请重试。",
    "parkedNoHome": "请回到提出此问题的{page}以使用它。"
  },
  "leftOut": {
    "title": "我省略了什么，以及原因",
    "nothing": "没有。"
  },
  "board": {
    "region": "Milo 所做的更改",
    "changed": "看板已更改",
    "made": "我创建了看板“{board}”。",
    "did": "{change}，在 {board}。",
    "madeDetail": "撤销会再次移除该看板。",
    "addedDetail": "添加了 1 个数字。其他内容未移动。",
    "undo": "撤销",
    "lasts": "撤销可在 24 小时内使用",
    "undone": "已撤销",
    "refused": "无法撤销：看板此后已更改。",
    "openHistory": "打开历史记录",
    "failed": "撤销未成功。请重试。",
    "added": "我已将“{title}”添加到 {board}。",
    "change": {
      "made": "创建了看板",
      "restoredVersion": "恢复了较早的版本",
      "period": "更改了时间段",
      "added": "添加了“{title}”",
      "removed": "移除了“{title}”",
      "movedOne": "移动了“{title}”",
      "moved": "移动了 {n} 个数字",
      "changedOne": "更改了“{title}”",
      "changed": "更改了看板"
    }
  }
} as const;
