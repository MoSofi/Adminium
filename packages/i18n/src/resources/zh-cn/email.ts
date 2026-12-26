// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/email.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "actions": {
    "menu": "更多操作",
    "eyebrow": "操作",
    "import": "导入模板",
    "senders": "管理发件人",
    "exportAll": "全部导出",
    "settings": "邮件设置",
    "archived": "已归档",
    "doNotEmail": "禁止发送邮件名单",
    "languages": "语言"
  },
  "archivedChip": {
    "field": "正在显示",
    "value": "已归档",
    "leave": "退出归档"
  },
  "blank": {
    "cta": "行动号召",
    "heading": "标题写在这里",
    "para": "开始撰写你的邮件…",
    "preheader": "预览文本",
    "subject": "主题行"
  },
  "blocks": {
    "heading": {
      "label": "标题",
      "hint": "区块标题"
    },
    "text": {
      "label": "文本块",
      "hint": "一个或多个段落"
    },
    "button": {
      "label": "按钮",
      "hint": "主要行动号召"
    },
    "divider": {
      "label": "分隔线 / 间距",
      "hint": "横线或空白"
    },
    "spacer": {
      "label": "间距",
      "hint": "空白区域"
    },
    "footer": {
      "label": "页脚文本",
      "hint": "旧版页脚块"
    },
    "image": {
      "label": "图片占位",
      "hint": "稍后放入图片"
    },
    "two-col": {
      "label": "两栏文本",
      "hint": "左右并排的文字"
    },
    "list": {
      "label": "项目符号列表",
      "hint": "简短要点"
    },
    "quote": {
      "label": "引用",
      "hint": "带署名的评价"
    },
    "social": {
      "label": "社交链接",
      "hint": "页脚链接标签"
    },
    "html": {
      "label": "自定义 HTML",
      "hint": "粘贴你自己的代码"
    },
    "box": {
      "label": "高亮框",
      "hint": "标签与一个大数值"
    },
    "stats": {
      "label": "数据行",
      "hint": "两到四个数字"
    },
    "product": {
      "label": "商品行",
      "hint": "带价格的明细"
    },
    "multi-currency": {
      "label": "多币种",
      "hint": "其他货币的合计"
    },
    "tax-breakdown": {
      "label": "税费明细",
      "hint": "各项税费"
    },
    "discount-codes": {
      "label": "折扣码",
      "hint": "已使用的优惠码"
    },
    "payment-history": {
      "label": "付款记录",
      "hint": "过往付款"
    },
    "recurring": {
      "label": "周期安排",
      "hint": "配送节奏"
    },
    "loyalty": {
      "label": "积分",
      "hint": "奖励余额"
    },
    "delivery": {
      "label": "配送进度",
      "hint": "履约状态"
    },
    "po-terms": {
      "label": "订单条款",
      "hint": "采购订单条款"
    },
    "legal": {
      "label": "法律页脚",
      "hint": "小字条款"
    },
    "refund-policy": {
      "label": "退款政策",
      "hint": "退货与退款"
    },
    "contact": {
      "label": "联系方式块",
      "hint": "支持联系信息"
    },
    "unknown": {
      "label": "区块"
    },
    "rows": {
      "label": "行",
      "hint": "应用邮件列出的行"
    }
  },
  "branding": {
    "brandName": "品牌名称",
    "logoMark": "标志图形",
    "yourLogo": "你的标志",
    "fromName": "发件人名称",
    "fromEmail": "发件人邮箱",
    "notConfigured": "不是已配置的发件人。",
    "manageSenders": "管理发件人",
    "noSenders": "尚未配置发件人 — 将使用默认发件人。",
    "defaultSenderOption": "默认发件人",
    "brandColour": "品牌色",
    "category": "类别",
    "status": "状态",
    "languageVariations": "语言版本",
    "languageHint": "添加语言会创建一个关联副本。各版本仍归在 {topic} 下。",
    "tagCurrent": "当前",
    "tagEdit": "编辑",
    "tagAdd": "添加",
    "noMatch": "没有匹配的发件人"
  },
  "campaign": {
    "title": "发送活动",
    "sendTo": "发送至",
    "workspaceUsers": "此服务器上的用户",
    "rolesHint": "所有人，或仅限所选角色的成员。",
    "when": "时间",
    "now": "立即",
    "schedule": "定时",
    "scheduleAt": "发送时间",
    "pastTime": "请选择一个未来的时间。",
    "counting": "正在统计收件人…",
    "countFailed": "无法统计收件人",
    "count": "{total, plural, other {# 位收件人}}",
    "optedOut": "{skipped} 位已退订",
    "note": "变量会按收件人填充 — {token} 会变成每个人的名字。",
    "unfilled": "没有内容可填充 {names}：每位收件人都会收到原样的文字。请在编辑器中为它设置备用文字，或将其删除。",
    "send": "发送活动",
    "scheduleAction": "定时发送活动",
    "sending": "发送中…",
    "failed": "活动发送失败。",
    "sentTitle": "活动已发送！",
    "sentBody": "{name} 正在发往{count, plural, other {# 位收件人}}。",
    "scheduledTitle": "活动已定时！",
    "scheduledBody": "{name} 将于 {when} 发出。",
    "done": "完成",
    "chipScheduled": "已定时 · {when}",
    "chipSending": "发送中 · {pct}%",
    "cancelSchedule": "取消定时",
    "cancelSending": "取消发送",
    "cancelled": "已取消定时",
    "sendingCancelled": "已取消发送",
    "cancelFailed": "无法取消"
  },
  "campaignSent": {
    "body": "已发送 {sent} · 失败 {failed}",
    "title": "活动已发送：{name}"
  },
  "canvas": {
    "livePreview": "实时预览 · 点击邮件的任意部分即可编辑",
    "device": "预览宽度",
    "desktop": "桌面",
    "mobile": "手机",
    "subject": "主题",
    "preheader": "预览文本",
    "preheaderPlaceholder": "预览文本…",
    "select": "编辑{label}",
    "insertAbove": "在{label}上方插入区块",
    "add": "添加",
    "addSection": "添加区块",
    "defaultSender": "默认发件人",
    "now": "刚刚",
    "attachments": "{count, plural, other {# 个附件}}",
    "fileMissing": "文件缺失",
    "variables": "变量",
    "imagePlaceholder": "图片占位",
    "htmlNote": "发送邮件时按原始 HTML 渲染。",
    "recurring": "周期性 — {freq}",
    "nextOn": "下次：{next} · {note}",
    "loyaltyBalance": "积分余额",
    "loyaltyLine": "{balance} 分 · {level}",
    "rowsOf": "{link} 的 {table} 行",
    "sections": {
      "branding": "品牌与发件人",
      "subject": "主题与预览文本",
      "footer": "页脚",
      "attachments": "附件"
    },
    "blockAdded": "已添加{label}"
  },
  "card": {
    "edit": "编辑",
    "duplicate": "复制",
    "rename": "重命名",
    "renameLabel": "新名称",
    "delete": "删除",
    "restore": "恢复",
    "deleteForGood": "永久删除",
    "reset": "重置为内置版本"
  },
  "category": {
    "transactional": "事务类",
    "lifecycle": "生命周期",
    "marketing": "营销"
  },
  "copySuffix": "{name}（副本）",
  "cycle": {
    "done": "已完成",
    "current": "进行中",
    "todo": "待处理"
  },
  "delete": {
    "title": "删除 {name}？",
    "archiveBody": "它会移到“已归档”，在那里可以恢复或永久删除。",
    "confirm": "删除",
    "forGoodTitle": "永久删除 {name}？",
    "forGoodBody": {
      "template": "此操作无法撤销。该模板将被永久移除。",
      "campaign": "此操作无法撤销。该活动将被永久移除。"
    },
    "forGood": "永久删除",
    "resetTitle": "将 {name} 重置为内置版本？",
    "resetBody": "你对该语言所做的修改将被自带的版本替换。",
    "reset": "重置"
  },
  "editor": {
    "kind": {
      "template": "模板",
      "campaign": "活动"
    },
    "nameLabel": "名称",
    "undo": "撤销",
    "redo": "重做",
    "test": "测试",
    "save": "保存",
    "saveTemplate": "保存模板",
    "sendCampaign": "发送活动",
    "shortcutSave": "保存邮件",
    "saveState": {
      "saving": "保存中…",
      "saved": "所有更改已保存",
      "dirty": "有未保存的更改",
      "error": "保存失败"
    },
    "languages": {
      "title": "语言版本",
      "current": "正在编辑",
      "translated": "已翻译",
      "needsTranslation": "需要翻译",
      "missing": "尚未创建",
      "created": "已创建 {language} 版本",
      "createdNeedsTranslation": "已创建 {language} 版本 — 需要翻译",
      "addFailed": "无法添加该语言"
    },
    "discard": {
      "title": "放弃未保存的更改？",
      "body": "你对 {name} 的修改将会丢失。",
      "keep": "继续编辑",
      "confirm": "放弃"
    },
    "saveFailed": "保存失败",
    "saved": "更改已保存",
    "loadFailed": "无法加载这封邮件",
    "assistantWrote": {
      "campaign": "请通读一遍。只有在你保存或确认无误之后，{name} 才能发送这个营销活动。",
      "looksRight": "确认无误",
      "template": "请通读一遍，然后保存或确认无误。在此之前，由它创建的营销活动会被暂缓发送。",
      "title": "这个版本由 {name} 撰写"
    }
  },
  "empty": {
    "templates": {
      "title": "还没有模板",
      "body": "设计一封可复用的邮件，让团队可以基于它发送。"
    },
    "campaigns": {
      "title": "还没有活动",
      "body": "基于模板或空白画布创建一个活动。"
    },
    "noMatch": {
      "templates": "没有匹配的模板",
      "campaigns": "没有匹配的活动",
      "body": "换个搜索词试试。"
    },
    "archived": {
      "templates": "没有已归档的模板",
      "campaigns": "没有已归档的活动",
      "body": "删除的内容会出现在这里，并且可以恢复。"
    }
  },
  "fields": {
    "heading": "标题",
    "buttonText": "按钮文字",
    "linkUrl": "链接 URL",
    "height": "高度（px）",
    "footer": "页脚",
    "placeholderLabel": "占位标签",
    "imageUrl": "图片 URL",
    "leftColumn": "左栏",
    "rightColumn": "右栏",
    "quote": "引用",
    "attribution": "署名",
    "html": "HTML",
    "label": "标签",
    "value": "数值",
    "sectionLabel": "区块标签",
    "baseAmount": "基础金额",
    "frequency": "频率",
    "nextIssueDate": "下次发出日期",
    "scheduleNote": "周期说明",
    "balance": "余额",
    "earned": "已获得",
    "level": "等级",
    "body": "正文",
    "finePrint": "小字条款",
    "contactName": "联系人姓名",
    "email": "邮箱",
    "phone": "电话",
    "whenNone": "没有时显示"
  },
  "group": {
    "languages": "{count, plural, other {# 种语言}}",
    "emails": "{count, plural, other {# 封邮件}}",
    "needsTranslation": "{count} 个需要翻译"
  },
  "groupBy": {
    "label": "分组方式",
    "none": "不分组",
    "topic": "主题",
    "language": "语言"
  },
  "imagePicker": {
    "title": "选择图片",
    "subtitle": "从此服务器的文件中选择、上传一张，或粘贴 URL。",
    "source": "来源",
    "workspaceFiles": "服务器文件",
    "upload": "上传",
    "noImages": "文件库中还没有图片 — 上传一张吧。",
    "connection": "上传到",
    "noConnection": "上传前请先连接数据源。",
    "drop": "将图片拖到这里",
    "formats": "PNG、JPG、GIF 或 SVG",
    "browse": "浏览文件",
    "url": "图片 URL",
    "urlPlaceholder": "…或粘贴图片 URL",
    "useUrl": "使用 URL",
    "selected": "已选择 {name}",
    "uploaded": "已上传 {name}"
  },
  "import": {
    "title": "导入模板",
    "subtitle": "从 Adminium 导出的包。",
    "choose": "选择一个包",
    "hint": "adminium-email-templates-<date>.json",
    "invalid": "该文件不是 Adminium 邮件包。",
    "summary": "{templates, plural, other {# 个模板}}和{campaigns, plural, other {# 个活动}} · {duplicates} 个已存在",
    "modeLabel": "已存在的文档",
    "skip": "跳过已存在的",
    "replace": "替换已存在的",
    "confirm": "导入",
    "failed": "导入失败。",
    "done": "已导入 {created} · 已替换 {replaced} · 已跳过 {skipped}",
    "errors": "{count, plural, other {# 个文档}}无法导入"
  },
  "inspector": {
    "tabs": "检查器",
    "sections": "区块",
    "design": "设计",
    "backToSections": "返回区块列表",
    "fixed": "固定",
    "bodySections": "正文区块 · 拖动可排序",
    "dragToReorder": "拖动可排序",
    "moveUp": "上移",
    "moveDown": "下移",
    "duplicateSection": "复制{label}",
    "removeSection": "移除{label}",
    "savedBlocks": "已保存的块",
    "savedBlocksHint": "在“设计”标签页中保存任意区块，即可在其他模板中复用。",
    "titles": {
      "subject": "主题"
    },
    "hints": {
      "branding": "标志、发件人、颜色、状态",
      "subject": "主题与预览文本",
      "attachments": "固定文件与生成文件",
      "footer": "法律信息与退订",
      "gone": "区块已移除"
    },
    "subjectLine": "主题行",
    "preheader": "预览文本",
    "insertVariable": "插入变量",
    "insertHint": "先点击一个字段，再点击变量即可插入。",
    "footerText": "页脚文本",
    "footerHint": "法律文本、地址与退订说明。显示在每封邮件的底部。",
    "attachedToEverySend": "每次发送都附带",
    "attachmentsEmpty": "还没有附件。可以添加随每次发送一起发出的固定文件，或按收件人生成的文件。",
    "generatedLabel": "标签",
    "generatedToken": "令牌",
    "resolvedPerRecipient": "发送时按收件人生成。",
    "removeAttachment": "移除附件",
    "addGeneratedFile": "添加生成文件",
    "workspaceDocuments": "服务器文档",
    "chooseImage": "选择图片",
    "addRow": "添加{noun}",
    "duplicateRow": "复制{noun}",
    "removeRow": "移除{noun}",
    "saveAsReusable": "保存为可复用块",
    "blockName": "块名称",
    "myBlock": "我的块",
    "save": "保存",
    "duplicate": "复制",
    "remove": "移除",
    "savedToBlocks": "已保存到你的块",
    "saveBlockFailed": "无法保存该块",
    "sectionDuplicated": "区块已复制",
    "sectionRemoved": "区块已移除",
    "sectionsReordered": "区块已重新排序",
    "noDocuments": "文档库中还没有文档。请在“文件”中上传。",
    "attached": "已附加 {name}"
  },
  "layout": {
    "label": "布局",
    "gallery": "画廊",
    "list": "列表"
  },
  "linkFallback": "如果按钮无法使用，请把这个链接粘贴到浏览器中：{url}",
  "list": {
    "name": "名称",
    "lang": "语言",
    "status": "状态",
    "updated": "更新时间",
    "actions": "操作"
  },
  "loadFailed": "无法加载邮件模板",
  "mirror": {
    "title": "应用到其他语言？",
    "body": "{label} 可以镜像到 {topic} 的{count, plural, other {# 个其他语言版本}}。保存时文字会原样复制，不做翻译。",
    "onlyThis": "仅 {native}",
    "applyAll": "应用到全部 {count} 个",
    "queued": "已排队应用到{count, plural, other {# 个其他语言}} — 保存时生效"
  },
  "needsTranslation": "需要翻译",
  "new": {
    "template": "新建模板",
    "campaign": "新建活动",
    "subtitle": "从空白开始，或使用现成的邮件设计。",
    "blank": "空白邮件",
    "blankHint": "从零开始",
    "yourTemplates": "你的模板",
    "failed": "创建失败",
    "startersFailed": "无法加载起始模板。可以从空白开始，或重试。"
  },
  "notification": {
    "action": "打开 {appName}",
    "footer": "你收到这封邮件，是因为你的 {appName} 账户开启了邮件通知。你可以在通知设置中将其关闭。",
    "name": "通知"
  },
  "nouns": {
    "paragraph": "段落",
    "item": "条目",
    "link": "链接",
    "stat": "数据",
    "currency": "货币",
    "taxLine": "税费行",
    "code": "优惠码",
    "payment": "付款",
    "step": "步骤"
  },
  "passwordReset": {
    "action": "设置新密码",
    "heading": "重置密码",
    "intro": "{name} 你好，我们收到了为 {email} 重置密码的请求。",
    "name": "密码重置",
    "notice": "此链接只能使用一次，并将在 {expiresInMinutes} 分钟后失效。如果你没有申请重置密码，可以忽略这封邮件——你当前的密码将继续有效。",
    "subject": "重置你的 {appName} 密码"
  },
  "picker": {
    "title": "添加区块",
    "above": "插入到{label}上方",
    "atEnd": "添加到邮件末尾",
    "groups": {
      "content": "内容",
      "commerce": "商务与数据",
      "legal": "法律与支持",
      "saved": "已保存的块"
    },
    "savedHint": "已保存：{label}"
  },
  "placeholders": {
    "paragraphText": "段落文字",
    "listItem": "列表项",
    "label": "标签",
    "iconName": "图标名称",
    "url": "URL",
    "itemName": "商品名称",
    "variant": "款式 / SKU",
    "stepName": "步骤名称",
    "description": "描述"
  },
  "rows": {
    "paragraphs": "段落",
    "listItems": "列表项",
    "links": "链接",
    "stats": "数据",
    "lineItems": "明细项",
    "currencies": "货币与汇率",
    "taxComponents": "税费项",
    "codes": "优惠码",
    "payments": "付款",
    "steps": "步骤"
  },
  "run": {
    "counts": "已发送 {sent} · 失败 {failed}",
    "sending": "发送中 · {pct}%"
  },
  "search": {
    "templates": "搜索模板…",
    "campaigns": "搜索活动…",
    "clear": "清除搜索"
  },
  "starters": {
    "digest": {
      "boxLabel": "已完成任务",
      "cta": "查看完整报告",
      "heading": "这一周你的表现",
      "name": "每周摘要",
      "para1": "你的团队完成了 128 项任务，发布了 3 个版本。收入比上周增长 12% — 干得漂亮。",
      "preheader": "本周快速回顾",
      "subject": "你的一周数据 📊"
    },
    "extras": {
      "cityTax": "城市税（2%）",
      "community": "社区",
      "contact": "联系我们",
      "delivered": "已送达",
      "delivery": "配送进度",
      "help": "有问题？联系我们",
      "hero": "主图 — 600 × 240",
      "item1": "工作坊门票",
      "item1Meta": "9 月 12 日（周六）· 2 个席位",
      "item2": "额外存储空间",
      "item2Meta": "250 GB",
      "order": "订单摘要",
      "ordered": "已下单",
      "payments": "付款记录",
      "processing": "处理中",
      "quote": "{appName} 让我们的报表时间减半。",
      "quoteAuthor": "Priya R., Northwind Co",
      "refund": "退款政策",
      "refundText": "购买后 30 天内可全额退款。请联系支持发起退货。",
      "shipped": "已发货",
      "stat1": "完成任务",
      "stat2": "发布版本",
      "stat3": "收入增长",
      "stateTax": "州税（6%）",
      "step1": "邀请团队",
      "step2": "连接数据",
      "step3": "搭建第一个仪表盘",
      "support": "{appName} 支持",
      "tax": "税费明细",
      "website": "网站"
    },
    "failed": {
      "boxLabel": "应付金额",
      "cta": "更新付款方式",
      "heading": "你的付款未成功",
      "name": "付款失败",
      "para1": "我们尝试为订单 #{orderNumber} 从你的卡中扣款，但付款失败了。为避免延误，请更新你的付款方式。",
      "para2": "我们将在 3 天后再次尝试。",
      "preheader": "更新你的付款方式",
      "subject": "需要处理：付款失败"
    },
    "feature": {
      "cta": "试试自动化",
      "heading": "把琐事交给自动化",
      "name": "功能发布",
      "para1": "认识一下自动化 — 搭建“触发 → 动作”流程，让它们自动运行。欢迎新注册用户、跟进停滞的订单，并自动分派工作。",
      "preheader": "把琐事交给自动化",
      "subject": "自动化功能上线 ⚡"
    },
    "feedback": {
      "cta": "分享反馈",
      "heading": "期待你的反馈",
      "name": "反馈请求",
      "para1": "你使用 {appName} 已经有一段时间了。能花两分钟告诉我们用得怎么样吗？你的回答将决定我们接下来做什么。",
      "preheader": "两分钟，一个问题",
      "subject": "我们做得怎么样，{firstName}？"
    },
    "footer": "你收到这封邮件，是因为你拥有 {appName} 账户。\n有问题？直接回复这封邮件。",
    "monthly": {
      "boxLabel": "月度收入",
      "cta": "查看完整报告",
      "heading": "你的 {month} 回顾",
      "name": "月度报告",
      "para1": "这是你在 {appName} 上这个月的故事。团队交付更多、推进更快 — 收入比上月增长 18%。",
      "para2": "深入完整明细，看看究竟是什么推动了这些数字。",
      "preheader": "你的月度回顾",
      "subject": "你的 {month} 报告已就绪 📈"
    },
    "paused": {
      "boxLabel": "数据保留",
      "boxValue": "30 天",
      "cta": "重新激活账户",
      "heading": "你的账户已暂停",
      "name": "账户已暂停",
      "para1": "你的账户已暂停，目前无法登录。别担心 — 你的数据是安全的，并会保留 30 天。",
      "para2": "随时可以重新激活，从上次离开的地方继续。",
      "preheader": "你的数据是安全的",
      "subject": "你的 {appName} 账户已暂停"
    },
    "receipt": {
      "attachment": "收据 PDF",
      "boxLabel": "扣款金额",
      "cta": "查看你的订单",
      "heading": "感谢你的订单",
      "name": "订单收据",
      "para1": "我们已收到你为订单 #{orderNumber} 支付的款项。收据副本已附上，供你存档。",
      "preheader": "感谢你的订单",
      "subject": "你在 {appName} 的收据"
    },
    "reengage": {
      "cta": "马上回来",
      "heading": "好久不见，{firstName}",
      "name": "召回邮件",
      "para1": "自你上次来过之后，变化很多。我们发布了自动化、更快的仪表盘，以及全新的报告构建器。",
      "para2": "来看看吧 — 你的账户还在原地等你。",
      "preheader": "看看有什么新变化",
      "subject": "{appName} 想念你"
    },
    "reminder": {
      "cta": "管理预约",
      "heading": "到时见，{firstName}",
      "name": "预约提醒",
      "para1": "你的预约时间是 {date} {time}。如需改期，请回复这封邮件或使用下方按钮。",
      "para2": "请提前几分钟到达。",
      "preheader": "{time} 见",
      "subject": "你的预约在 {date}"
    },
    "shipped": {
      "cta": "追踪配送",
      "heading": "你的订单已发货",
      "name": "配送更新",
      "para1": "好消息，{firstName} — 订单 #{orderNumber} 已离开仓库，正在路上。点击下方按钮追踪。",
      "preheader": "追踪你的配送",
      "subject": "你的订单 #{orderNumber} 正在路上"
    },
    "verify": {
      "cta": "确认邮箱地址",
      "heading": "确认你的邮箱",
      "name": "确认邮箱",
      "para1": "感谢注册！请确认你的邮箱地址以激活 {appName} 账户。这有助于保护你的账户安全。",
      "preheader": "只需一步",
      "subject": "确认你的邮箱地址"
    },
    "welcome": {
      "cta": "打开 {appName}",
      "heading": "欢迎加入，{firstName}！",
      "name": "欢迎邮件",
      "para1": "很高兴你加入 {appName}。你的账户已准备好 — 这样开始吧。",
      "para2": "需要帮忙？随时回复这封邮件，会有真人为你解答。",
      "preheader": "我们帮你完成设置",
      "subject": "欢迎来到 {appName} 👋"
    }
  },
  "status": {
    "draft": "草稿",
    "live": "已启用",
    "scheduled": "已定时",
    "sending": "发送中",
    "sent": "已发送",
    "failed": "失败"
  },
  "style": {
    "title": "块样式",
    "alignment": "对齐",
    "align": {
      "start": "左对齐",
      "center": "居中",
      "end": "右对齐"
    },
    "background": "背景",
    "bg": {
      "none": "无",
      "soft": "灰色",
      "tint": "品牌浅色",
      "accent": "品牌色",
      "dark": "深色"
    },
    "textColour": "文字颜色",
    "fg": {
      "auto": "正文",
      "strong": "加深",
      "muted": "柔和",
      "accent": "品牌色",
      "white": "白色"
    },
    "spacing": "间距",
    "pad": {
      "none": "无"
    },
    "textSize": "文字大小",
    "size": {
      "s": "小",
      "m": "中",
      "l": "大"
    },
    "border": "边框",
    "borderKind": {
      "none": "无",
      "thin": "实线",
      "dashed": "虚线"
    },
    "radius": "圆角",
    "radiusKind": {
      "none": "直角",
      "md": "圆角",
      "lg": "大圆角"
    },
    "fullWidth": "通栏",
    "fullWidthHint": "延伸至邮件边缘"
  },
  "subtitle": "设计可复用的邮件，以及基于它们发送的活动。",
  "tabs": {
    "label": "类型",
    "templates": "模板",
    "campaigns": "活动"
  },
  "testSend": {
    "title": "发送测试邮件",
    "to": "发送至",
    "placeholder": "name@company.com, …",
    "removeRecipient": "移除 {email}",
    "quickAdd": "快速添加同事",
    "note": "测试发送时，{token} 这类变量会用示例数据填充。",
    "noteNoVars": "测试邮件会原样发出。",
    "count": "{count, plural, other {# 位收件人}}",
    "send": "发送测试",
    "sending": "发送中…",
    "failed": "测试邮件发送失败。",
    "sentTitle": "测试已发送！",
    "sentBody": "{name} 的测试邮件正在发往{count, plural, other {# 位收件人}}。",
    "sendAnother": "再发一封",
    "done": "完成",
    "queued": "测试邮件已发送给{count, plural, other {# 位收件人}}"
  },
  "title": "邮件模板",
  "toast": {
    "duplicated": {
      "template": "模板已复制",
      "campaign": "活动已复制"
    },
    "duplicateFailed": "复制失败",
    "deleted": {
      "template": "模板已删除",
      "campaign": "活动已删除"
    },
    "deleteFailed": "删除失败",
    "restored": {
      "template": "模板已恢复",
      "campaign": "活动已恢复"
    },
    "restoreFailed": "恢复失败",
    "deletedForGood": {
      "template": "模板已永久删除",
      "campaign": "活动已永久删除"
    },
    "reset": "已重置为内置版本",
    "renameFailed": "重命名失败"
  },
  "untitled": {
    "campaign": "未命名活动",
    "template": "未命名模板"
  },
  "userInvite": {
    "action": "接受邀请",
    "heading": "你收到了一份邀请",
    "intro": "{inviterName}邀请你加入 {appName}。接受邀请，为 {email} 设置密码并登录。",
    "inviterFallback": "管理员",
    "name": "团队邀请",
    "notice": "此邀请只能使用一次，并将在 {expiresInDays} 天后失效。如果你并未预期会收到它，可以忽略这封邮件。",
    "subject": "你受邀加入 {appName}"
  },
  "documentReady": {
    "name": "单据已就绪",
    "subject": "来自 {business} 的{kind} {number}",
    "heading": "你的{kind}已就绪",
    "body": "{business} 为你绘制了{kind} {number}，已作为附件随本邮件发送。",
    "button": "在线打开",
    "footer": "你收到这封邮件，是因为 {business} 为你绘制了这份单据。",
    "attachment": "单据",
    "revised": "此版本取代我们之前以相同编号发送给您的版本。"
  },
  "bookingConfirmation": {
    "name": "预订确认",
    "subject": "您在 {venue} 的餐桌已预订",
    "preheader": "预订 {code} · {when} · {party} 人",
    "heading": "您的餐桌已预订",
    "intro": "我们已在 {venue} 为您保留餐桌。到店时请出示此代码。",
    "codeLabel": "预订代码",
    "when": "时间：{when}",
    "party": "人数：{party}",
    "guest": "姓名：{name}",
    "action": "管理您的预订",
    "cancel": "您最晚可在 {cancelHours} 小时前在线取消。",
    "footer": "{venue} · {address} · {phone}"
  },
  "signInCode": {
    "name": "登录验证码",
    "subject": "{code} 是您的 {appName} 验证码",
    "preheader": "有效期 {minutes} 分钟。",
    "heading": "您的验证码",
    "intro": "输入此验证码以确认是您本人。有效期 {minutes} 分钟。",
    "codeLabel": "验证码",
    "notice": "如果不是您本人申请，请忽略此邮件：没有验证码，任何人都无法使用。",
    "footer": "{appName}"
  },
  "emailChanged": {
    "name": "电子邮箱已更改",
    "subject": "您在 {appName} 的电子邮箱已更改",
    "heading": "您的电子邮箱已更改",
    "intro": "{name}，您好：您在 {appName} 记录中的电子邮箱现已改为 {newEmail}。",
    "notice": "如果不是您本人操作，请立即联系我们。",
    "noticePhone": "如果不是您本人操作，请立即致电 {phone} 联系我们。",
    "footer": "{appName}"
  },
  "signInLink": {
    "name": "登录链接",
    "subject": "你的 {appName} 登录链接",
    "preheader": "仅可使用一次，有效期 {minutes} 分钟。",
    "heading": "登录 {appName}",
    "intro": "点击按钮即可登录。此链接仅可使用一次，有效期 {minutes} 分钟。",
    "action": "登录",
    "codeIntro": "在另一台设备上登录？请在那里输入此验证码。",
    "codeLabel": "验证码",
    "notice": "如果不是你本人请求的，可以忽略此邮件：没有它，任何人都无法登录。",
    "footer": "{appName}"
  },
  "surfaceInvite": {
    "name": "商店邀请",
    "subject": "您受邀访问 {surfaceName}",
    "preheader": "链接仅可使用一次，有效期 {days} 天。",
    "heading": "您受邀访问 {surfaceName}",
    "intro": "{appName} 已为您开放此商店。请按下按钮登录。链接仅可使用一次，有效期 {days} 天。",
    "action": "打开商店",
    "notice": "如果您没有预期收到此邮件，可以忽略它。",
    "footer": "{appName}"
  },
  "childLogin": {
    "name": "孩子自己的登录",
    "subject": "您在 {appName} 的专属登录",
    "preheader": "该链接仅可使用一次，{days} 天内有效。",
    "heading": "您在 {appName} 的专属登录",
    "asked": "{by} 希望您拥有自己的登录。",
    "askedNoName": "您的家长或监护人希望您拥有自己的登录。",
    "askedFor": "{by} 希望 {child} 拥有自己的登录。",
    "askedForNoName": "家长或监护人希望 {child} 拥有自己的登录。",
    "how": "点击按钮即表示同意。此后您将使用此邮箱地址登录。",
    "keeps": "您的家长或监护人仍可查看您在那里的内容，并为其付款。",
    "action": "同意并登录",
    "notice": "该链接仅可使用一次，{days} 天内有效。不清楚这是什么？忽略此邮件即可，不会有任何更改。",
    "footer": "{appName}"
  },
  "detailsDeleted": {
    "name": "资料已删除",
    "subject": "您在 {appName} 的资料已删除",
    "heading": "您的资料已删除",
    "intro": "{name}，您好：按照您的要求，{appName} 保存的您的资料已删除，您已在所有设备上退出登录。",
    "kept": "您在我们这里已有的内容仍然有效，您已收到的邮件仍可打开它。除非您再次光临，否则我们不会再联系您。",
    "footer": "{appName}",
    "stopped": "您已收到的邮件中的链接已失效。除非您再次光临，否则我们不会再联系您。",
    "held": "有一个例外：仍有余额的套餐或礼品卡会保留你的姓名和电子邮箱，直到用完或过期，以便你继续使用。保留数量：{count}。",
    "gifts": "如果别人为你购买了礼品卡，它没有关联到你的账户，因此仍显示对方填写的姓名和电子邮箱。如需删除，请联系我们。"
  },
  "missing": {
    "chip": "{name}：设置缺少该值时写什么",
    "chipWith": "{name}：缺少该值时写“{backup}”",
    "dialog": "{name} 的备用文字",
    "ask": "如果没有“{name}”，就写：",
    "preview": "预览",
    "otherwiseTag": "否则显示的文字",
    "nothing": "缺少值时，这封邮件没有任何变化。给占位符加上备用文字，或把某个区块与一个值关联。",
    "showingOne": "正在显示没有“{name}”的读者收到的内容。",
    "showingMany": "正在显示缺少以下值时读者收到的内容：{names}。",
    "switch": "按缺少值预览",
    "ifMissing": "缺少时：",
    "ifMissingNothing": "缺少时：什么都不写",
    "visibility": "可见性",
    "showWhen": "仅在以下情况显示此区块",
    "always": "始终显示",
    "hasValue": "{name} 有值",
    "otherwise": "否则显示",
    "otherwiseHint": "这些文字会替换整个区块。留空则不发送任何内容。",
    "leftOut": "没有值时，此区块不会出现在邮件中。"
  },
  "appFilter": {
    "note": "仅显示 {app} 的邮件。",
    "clear": "显示全部邮件"
  },
  "paymentLink": {
    "name": "付款链接",
    "subject": "{shop} 发来的 {number} 付款链接",
    "preheader": "在线支付 {amount}。",
    "heading": "在线支付 {number}",
    "intro": "{shop} 向您发送了在线支付 {number} 的链接。",
    "amountLabel": "应付金额",
    "due": "付款截止日期：{date}。",
    "action": "打开付款页面",
    "notice": "您将在安全页面上付款；{shop} 不会看到您的银行卡信息。此链接有效期至 {expiresOn}。",
    "contact": "有疑问？请写信至 {contact}。"
  },
  "paymentReceipt": {
    "name": "付款收据",
    "subject": "{shop} 关于 {number} 的收据",
    "preheader": "已于 {paidOn} 支付 {amount}。",
    "heading": "感谢您的付款",
    "intro": "{shop} 已收到您对 {number} 的付款。",
    "amountLabel": "已付金额",
    "paidOn": "付款日期：{paidOn}",
    "method": "付款方式：{method}",
    "online": "在线付款（{service}）",
    "balance": "{number} 尚有 {amount} 待付。",
    "notice": "请保留此邮件作为记录。",
    "footer": "{shop}"
  },
  "marketingFooter": {
    "newsletter": "退订{business}的新闻通讯",
    "surveys": "退订{business}的调查",
    "all": "退订{business}的营销邮件"
  },
  "marketingRefused": {
    "title": "营销邮件正被跳过",
    "body": {
      "no-postal-address": "{source}：在您为发件人添加邮寄地址之前，营销邮件将被跳过。",
      "free-mail-from": "{source}：营销邮件被跳过：它将从免费邮箱地址发出。请使用您自己域名下的地址。",
      "dns-unchecked": "{source}：营销邮件被跳过：无法检查发件人的 DNS。",
      "no-dmarc": "{source}：营销邮件被跳过：发件人的域名还没有 DMARC 记录。",
      "not-aligned": "{source}：营销邮件被跳过：发件人的域名没有已发布的签名密钥（DKIM）。",
      "no-public-address": "{source}：营销邮件被跳过：此服务器没有公共地址，退订链接将无法使用。"
    }
  },
  "signUpConfirm": {
    "name": "订阅确认",
    "subject": "请确认您在 {business} 的订阅",
    "preheader": "只需一次点击即可完成订阅。",
    "heading": "请确认您的订阅",
    "greetingPlain": "您好，",
    "greeting": "{name}，您好：",
    "newsletter": "按“确认”即可收到 {business} 的新闻通讯。",
    "surveys": "按“确认”即可收到 {business} 的调查。",
    "action": "确认",
    "notice": "链接 {days} 天内有效。如果这不是您申请的，请忽略此邮件：只要您不按“确认”，就不会有任何变化。"
  },
  "membershipCancelReceived": {
    "name": "已收到取消请求",
    "subject": "我们已收到您的取消请求 — {appName}",
    "preheader": "收到时间：{receivedAt}。",
    "heading": "您的取消请求已送达",
    "received": "{appName} 于 {receivedAt} 收到了您的取消请求。",
    "ends": "您的会员资格将于 {endsOn} 结束，在此之前保持不变。",
    "look": "我们暂时无法将其与某个会员资格对应。工作人员会查看并与您联系。",
    "undo": "这不是您发送的，或者您改变了主意？请在此之前登录以保留您的会员资格。",
    "undoNot": "它已在支付服务处结束，无法撤销。这不是您发送的，或者您改变了主意？请联系我们，或在其结束后重新加入。",
    "notice": "请保留此邮件以备查。",
    "footer": "{appName}",
    "endsLatest": "您的会员资格最迟于 {endsOn} 结束，在此之前保持不变。",
    "declared": "您发送的内容：",
    "kindOrdinary": "类型：普通终止",
    "kindExtraordinary": "类型：因重大理由的特别终止",
    "reason": "理由：{reason}",
    "plan": "会员资格：{plan}",
    "wishEarliest": "希望的结束时间：最早可能的日期",
    "wishOn": "希望的结束时间：{day}",
    "nameLine": "姓名：{name}",
    "proof": "我们将对重大理由作出决定并写信给您。请不要通过邮件发送医生证明或写明病名：如需证明，我们会告诉您如何发送。"
  },
  "forms": {
    "answerTitle": "新回复：{form}",
    "limitTitle": "表单已达到上限",
    "limitForm": "{form} 已收到一小时内可接收的回复数量（{n}）。",
    "limitAddress": "同一网络地址向 {form} 发送的回复已达到一小时内的上限。",
    "limitEmail": "同一电子邮件地址在 {form} 中填写的次数已达到一天的上限。",
    "limitEntry": "{form} 写入的表已收到其应用允许的访客新行数上限。",
    "limitBody": "将于 {time} 重新开放。请在表单的“限制”中提高上限或使用更严格的验证。"
  },
  "sendAs": {
    "label": "发件身份",
    "server": "服务器",
    "serverFrom": "服务器 · {from}",
    "byRecord": "按记录所在的工作区",
    "workspaceFrom": "{workspace} · {from}",
    "workspaceNoSender": "{workspace} · 尚无发件人",
    "unseenWorkspace": "你看不到的工作区",
    "helper": {
      "byRecord": "与记录相关的邮件，以其数据库所在工作区的发件人发出。",
      "server": "此模板的每封邮件都以服务器的发件人发出。",
      "noSender": "{workspace} 尚无自己的发件人，因此此模板以服务器的发件人发出。",
      "workspace": "无论是哪条记录，此模板的每封邮件都以 {workspace} 的发件人发出。",
      "unseen": "此模板的每封邮件都以一个你看不到的工作区的发件人发出。"
    },
    "failed": "无法保存。请重试。",
    "docsLink": "“发件身份”如何选择发件人"
  },
  "trialRelay": {
    "footer": "由位于 {address} 的安装通过其运营方的邮件服务发送。",
    "report": "举报此邮件"
  },
  "chat": {
    "budgetTitle": "{chat} 的自动回答今天已停止",
    "budgetBody": "{chat} 在 UTC 18:00 之前就用完了今天可用的全部 {tokens} 个 token，因此在 UTC 午夜之前，每位访客都由人工回答。这么早用完，可能是有人在发送大量消息。请查看今天的对话，或在聊天设置中提高每日 token 数。",
    "aiNotice": "访客的消息会发送到 {service}，用于选择一个回答。不会发送其他任何内容。",
    "pausedTitle": "新对话已暂停：{chat}",
    "pausedBody": "一小时内开始的新对话太多，看起来像是脚本所为。在 {time} 之前，新访客无法开始对话；进行中的对话不受影响。你可以在对话设置中提前恢复新对话。",
    "replyName": "聊天回复",
    "replySubject": "来自 {business} 的回复",
    "replyPreheader": "{business} 回复了您的聊天。",
    "replyHeading": "{business} 回复了您的聊天",
    "replyNotice": "您收到这封邮件，是因为有人在 {business} 网站的聊天中留下了这个地址。如果不是您本人，请忽略。",
    "waitingTitle": "有聊天在等待：{chat}",
    "waitingBody": "一位访客正在等待人工回复。",
    "waitingOutside": "一位访客在非营业时间留下了问题，正在等待人工回复。",
    "handedTitle": "{name} 将一个对话交给了你：{chat}",
    "handedBody": "这位访客的对话现在由你来回复。"
  },
  "leadsTell": {
    "subject": "我们为何持有您的信息",
    "hello": "{name}，您好：",
    "helloNoName": "您好：",
    "source": "{source} 于 {date} 找到了您的工作邮箱地址。",
    "sourceStaff": "{source} 于 {date} 提供了您企业的登记信息。您的电子邮箱地址由我们的一名员工添加。",
    "why": "我们保留这些信息的原因：{purpose}",
    "basis": "我们依据的是我们在此方面的合法利益（GDPR 第 6 条第 1 款第 f 项）。",
    "keep": "{years, plural, other {我们自 {date} 起保留您的信息 # 年，或自您最后一次给我们写信时起算。}}",
    "rights": "您可以要求查看、更正或删除您的信息，限制我们对其的使用，反对我们保留这些信息，或获取一份副本。您也可以向您居住地负责数据隐私的机构投诉。",
    "notice": "我们的隐私声明：{url}",
    "objectAsk": "不希望我们保留您的信息？",
    "object": "提出反对",
    "questions": "有疑问？请写信至 {contact}。{who}。",
    "keptBy": "由 {who} 保留。"
  },
  "connectLink": {
    "name": "连接您的账户",
    "subject": "{business} 请您连接账户",
    "preheader": "此链接 {days} 天内有效。",
    "heading": "连接您的账户",
    "intro": "{name} 您好，{business} 请您连接您自己的账户。请使用属于您本人的账户。",
    "action": "连接我的账户",
    "notice": "此链接只能使用一次，{days} 天内有效。如果您没有预期收到此邮件，可以忽略：在您登录之前不会连接任何内容。"
  },
  "accountConnected": {
    "name": "账户已连接",
    "subject": "您的账户已在 {business} 连接",
    "heading": "您的账户已连接",
    "intro": "{name} 您好，您在 {business} 的 {provider} 现已连接为 {account}。",
    "notice": "如果这不是您本人的操作，请立即告知 {business}。"
  },
  "emailChangeConfirm": {
    "action": "确认此地址",
    "heading": "确认你的新地址",
    "intro": "{name}，你好。有人以 {currentEmail} 的身份登录 {appName}，并申请今后使用 {email} 登录。",
    "name": "确认新的登录地址",
    "notice": "请在登录该账户的状态下打开此链接。链接只能使用一次，将在 {expiresInHours} 小时后失效。如果你不认识此账户，请忽略这封邮件，一切都不会改变。",
    "subject": "确认你的 {appName} 新登录地址"
  },
  "personLinkConfirm": {
    "action": "是的，这是我",
    "heading": "这是您吗？",
    "intro": "{name}，您好。{appName} 中有一条您的员工记录，希望将其关联到您以 {email} 登录的账户。",
    "name": "确认员工记录属于您",
    "notice": "请在登录该账户时打开此链接。链接仅可使用一次，将在 {expiresInDays} 天后失效。如果这不是您，请忽略此邮件，不会有任何更改。",
    "subject": "确认您在 {appName} 的员工记录"
  },
  "textMarketingConfirm": {
    "name": "确认营销短信",
    "subject": "确认接收{business}的短信优惠",
    "preheader": "只需一次点击，不点击则不会有任何变化。",
    "heading": "请确认您希望通过短信接收优惠",
    "purpose": "点击“确认”，即可通过短信在 {phone} 接收{business}的优惠信息。",
    "action": "确认",
    "notice": "此链接 {days} 天内有效。如果这不是您的请求，请忽略此邮件：除非您点击“确认”，否则不会收到任何短信优惠。"
  },
  "texts": {
    "optOut": {
      "reply": "回复STOP退订。",
      "contact": "退订请联系{contact}。"
    },
    "stopConfirmed": "您已退订，将不再收到该商家的短信。",
    "notRead": {
      "withContact": "{business}：此号码无人查看。请联系：{contact}",
      "alone": "{business}：此号码无人查看。"
    },
    "test": "来自 Adminium 的测试短信。您的短信连接正常。"
  },
  "leaveExpiry": {
    "yearly": {
      "carryAndLapse": "您 {year} 年还剩 {left, plural, other {# 天}}。其中最多 {carry, plural, other {# 天}} 可结转至 {carryUntil}，届时仍未休的可能作废。其余 {atRisk, plural, other {# 天}} 可能在 {yearEnd} 之后作废，请在此之前休完。",
      "carryOnly": "您 {year} 年还剩 {left, plural, other {# 天}}。这些天数可结转至 {carryUntil}，届时仍未休的可能作废。",
      "lapseOnly": "您 {year} 年还剩 {left, plural, other {# 天}}。请在 {yearEnd} 之前休完，否则可能作废。"
    },
    "fresh": "您 {year} 年仍有 {left, plural, other {# 天}}。请在 {takeBy} 之前休完，否则可能作废。",
    "keep": "请保留这封邮件，它是本通知的记录。"
  },
  "leaveLimits": {
    "englandWales": {
      "irregularHours": "不适用于工时不固定或只工作一年中部分时间的员工：他们的假期按工作小时数的 12.07% 累积，本预设不计算这一点。",
      "firstYear": "新员工入职即按比例获得当年的全部天数。员工第一年每月累积十二分之一的规则交由政策决定。",
      "leaveYear": "假期年度从一月到十二月。从其他日期开始的假期年度（通常为 4 月 1 日）不在支持范围内。",
      "carry": "自动结转最多 5 天至 3 月 31 日。因病假或家庭假未能休的天数，只有在 HR 记录原因后才会结转。",
      "sickPay": "记录病假，但不计算法定病假工资（Statutory Sick Pay）。",
      "toil": "调休在法律上没有规定：任何调休（TOIL）都只按政策执行。",
      "holidayPay": "不计算假期工资：既不计算浮动工资的 52 周平均值，也不计算离职时未休天数的折算金额。离职结算单列出天数。"
    },
    "germany": {
      "sixDays": "按每周五天计算：法定 20 天。每周工作六天的人依法享有 24 天，本预设不计算这一点。",
      "waiting": "不会因六个月等待期（Wartezeit）而暂扣新员工的天数：从第一天起即可休假。",
      "extraByLaw": "不添加其他法律或协议给予的天数：重度残疾人额外 5 天（SGB IX 第 208 条）、未成年人更多天数（JArbSchG），或集体协议（Tarifvertrag）的天数。请在政策中设置。",
      "extraLikeStatutory": "额外天数与法定天数同等对待：只有在发出通知后才会作废，病假期间予以保留。合同可以对其另作约定。",
      "carry": "不会自动结转。因紧急的业务或个人原因结转至 3 月 31 日的天数（BUrlG 第 7 条）需要 HR 记录原因。",
      "holidays": "各地点的公共假日因联邦州而异，取自节假日插件：本预设没有自己的日历。",
      "pay": "不计算假期工资（13 周平均值）、假期津贴（Urlaubsgeld），也不计算离职时未休天数的折算金额（Urlaubsabgeltung）。离职结算单列出天数。"
    },
    "us": {
      "noFloor": "联邦层面没有最低标准：每年的天数由政策自定，在 HR 确认数字前为 15 天。",
      "sickLeave": "记录病假，但不涉及各州或城市的带薪病假法律：累积多少、上限多少、结转多少。",
      "noCap": "对累积的天数不设上限，也不会让任何天数过期。设有上限或年底作废天数的政策（部分州禁止这样做）不在支持范围内。",
      "payout": "不计算离职时未休天数的折算金额，而部分州要求支付。离职结算单列出天数。",
      "earning": "按月累积天数，而不是按工作小时数。",
      "family": "不计算 FMLA 规定的 12 周无薪受保护假期，也不计算各州的家庭假。"
    },
    "france": {
      "units": "按每周五天的工作日（jours ouvrés）计算：每年 25 天，而不是按周一至周六计算的 30 天。",
      "fractionnement": "不会为在 5 月 1 日至 10 月 31 日之外休部分主假期而增加的一两天（fractionnement）自动加天。请手动添加。",
      "absences": "每个在职月份都按全额累积：不会降低病假期间（每月 2 天，按周一至周六计算）或其他不计为工作的缺勤期间的累积。",
      "takingPeriod": "参考年度的假期保留至其结束后的 12 月 31 日，剩余部分结转至 5 月 31 日。另行设定休假期的企业须核对日期。",
      "sickness": "不计算病愈返岗者自返岗时收到通知起用于休假的 15 个月。请记录结转原因。"
    },
    "denmark": {
      "fifthWeek": "不会自动结转第五周：将其移至下一休假期需在 12 月 31 日前签订书面协议。请将其记录为结转原因，且不超过 20 天以上的部分。",
      "hindrance": "不会结转因休假障碍（生病、育儿假）而未能休的天数。请记录结转原因，最多四周。",
      "holidayPay": "不计算假期工资：不计算缴入劳动力市场假期基金的金额，也不计算第五周的支付。",
      "partMonths": "每个在职月份都累积，不足一个月的按日历天数分摊。不区分带薪假期与假期津贴。",
      "feriefridage": "协议增加的天数（feriefridage）与假期一起按相同规则计算。协议对这些天数的自有规则未建模。"
    },
    "czechia": {
      "hours": "按固定周的天数计算。劳动法以小时计算假期，因此对时长不等的班次或不规律的排班，此预设不适用。",
      "weeksWorked": "将每个在职周都视为已工作。劳动法不计入的周（无薪假、无故缺勤、超过 20 周的病假或其他缺勤）在此仍会累积假期，超过 52 周的部分不再增加。",
      "publicEmployers": "不强制公共雇主的 5 周（25 天）或教师的 8 周：请填写数字。",
      "rounding": "向上取整到千分之一天，而不是下一个整小时。",
      "carry": "将剩余全部结转至次年年底。劳动法未规定权利终止的日期：在让结转天数作废前请咨询您的顾问。"
    }
  },
  "signInIssued": {
    "body": "人力资源部为您的账户创建了新的登录方式，并已用它设置了您的密码。如果这不是您本人，请告诉人力资源部或此处管理账户的人。",
    "title": "人力资源部于 {date} 为您签发了登录凭据"
  },
  "leaveFigures": {
    "weeks": {
      "approved": "已批准",
      "waiting": "待审批"
    },
    "closing": {
      "carries": "结转",
      "wouldLapse": "将失效",
      "noNotice": "不能失效（未通知）",
      "away": "不能失效（不在岗）"
    },
    "teams": {
      "none": "无团队"
    },
    "tiles": {
      "people": "人员",
      "active": "在职",
      "joining": "入职",
      "leaving": "离职",
      "awayToday": "今日不在",
      "waiting": "待决定",
      "waitingManager": "待经理审批",
      "waitingHr": "待人事部门审批",
      "waitingChange": "已要求修改",
      "taken": "已休（天）",
      "booked": "已预订（天）",
      "pending": "待审批（天）"
    },
    "needsYou": {
      "what": "事项",
      "contested": "名额争抢的日期",
      "atHr": "待人事部门处理",
      "notices": "年末通知",
      "starts": "入职",
      "lastDay": "最后一天",
      "confidential": "即将到期的保密文件"
    }
  },
  "deskFigures": {
    "tiles": {
      "open": "未结",
      "atRisk": "有风险",
      "missed": "已超时",
      "created": "新建",
      "solved": "已解决",
      "firstReplyMedian": "首次回复，中位数（分钟）",
      "targetsMet": "达标率，%",
      "rating": "好评率，%"
    },
    "weeks": {
      "created": "新建",
      "solved": "已解决"
    },
    "needsYou": {
      "what": "事项",
      "atRisk": "即将超出目标",
      "privacy": "有风险的数据保护请求",
      "mailbox": "未收取邮件的邮箱",
      "held": "等待人工处理的邮件",
      "unstarted": "已确认，未开始"
    }
  },
  "leaveWeekly": {
    "heading": "下周不在 · {range}",
    "range": "{first}至{last}",
    "line": "{name}：{days}",
    "morning": "{day}（上午）",
    "afternoon": "{day}（下午）",
    "why": "您团队中有人向您汇报，所以您每周会收到一次这份通知。它只说明谁不在，从不说明原因。",
    "decisions": "待决定 · {count}",
    "decision": "休假 · {dates} · {days, plural, other {# 天}}",
    "openQueue": "打开队列：{address}",
    "queueClear": "队列已清空。没有等您处理的事项。",
    "fullHouse": "全员到齐。下周您的团队无人缺勤。"
  },
  "leaveFeed": {
    "away": "不在"
  },
  "boardEmail": {
    "name": "看板邮件",
    "subject": "{board}：数据",
    "preheader": "{appName} 中 {board} 的数据（按您的权限显示）",
    "intro": "{name}，您好，以下是 {board} 的数据。",
    "button": "打开看板",
    "footer": "您收到此邮件，是因为 {sender} 设置了 {appName} 向您发送此看板。如需停止，请联系对方。",
    "leftOut": "未向您显示：{names}。",
    "none": "此看板的数据均无法向您显示。"
  },
  "translationsFilled": {
    "doneTitle": "已用{language}填写 {name}",
    "failedTitle": "用{language}填写 {name} 失败",
    "stoppedTitle": "用{language}填写 {name} 已停止",
    "body": "已写 {written}/{total} 个词 · {needYou} 个需要你处理 · {failed} 个失败"
  },
  "mailbox": {
    "testSubject": "来自 Adminium 的测试",
    "testBody": "Adminium 发送此邮件，用于检查邮件能否送达 {address}。无需任何操作，它也不会被保存为消息。",
    "alertTitle": "{address} 已停止接收邮件",
    "failingBody": "Adminium 已有十分钟无法读取 {address}。不会丢失任何邮件：邮件会留在邮箱中，直到可以再次读取。打开该邮箱查看原因。",
    "numberingBody": "邮件服务器对 {address} 中的所有邮件重新编号，因此 Adminium 停止了读取，以免把旧邮件当作新邮件。打开该邮箱，选择从哪里继续读取。",
    "gapBody": "{address} 已超过一周没有被读取，且有邮件在等待。打开该邮箱，将邮件导入，或从现在开始。",
    "resendFailingTitle": "Resend 已停止交付邮件",
    "resendWindowTitle": "邮件在 Resend 未读等待",
    "resendFailingBody": "Adminium 已有十分钟无法读取你的 Resend 账户。邮件会在 Resend 等待 30 天，因此目前没有任何丢失。请打开 Resend 账户查看原因。",
    "resendWindowBody": "部分邮件已在 Resend 未读等待三周。Resend 将收到的邮件保留 30 天，之后即消失。请选择一个应用来读取，或打开 Resend 账户查看为何在等待。",
    "signedOutBody": "Adminium 用来读取 {address} 的 {account} 的登录已结束。不会丢失任何内容：邮件会留在邮箱中。请打开该邮箱，并以 {account} 重新登录。"
  },
  "sending": {
    "alertTitle": "此服务器的邮件没有发出",
    "signedOutBody": "Adminium 用于发送此服务器邮件的 {account} 登录已结束或被拒绝。未能发出的邮件会在一段时间内重试。请打开“设置 → 邮件”，以 {account} 重新登录。"
  },
  "desk": {
    "undeliveredTitle": "您在 {code} 上的回复未送达客户",
    "suppressedBody": "未发送：该地址在禁止发送邮件名单上。工单已重新打开。请通过其他方式与客户核对地址。",
    "bouncedBody": "客户的邮件服务器退回了这封邮件。工单已重新打开。请核对地址，或通过其他方式联系客户。",
    "failedBody": "无法发送。工单已重新打开，点击“重试”会发送同一回复。",
    "hardBouncedBody": "未发送：之前发往该地址的邮件已被永久退回。工单已重新打开。请通过其他方式与客户核对地址。",
    "replyAbove": "请在此行上方输入您的回复",
    "heldTitle": "有一封邮件等待处理",
    "heldOnTitle": "{code} 的一封邮件等待处理",
    "heldBody": "它在进入工单之前被暂扣。打开暂扣邮件查看，然后放行或拦截。"
  },
  "scanner": {
    "downTitle": "文件正在未经恶意软件扫描就被保存",
    "downBody": "在“存储”中设置的恶意软件扫描器没有回应，因此别人发来的文件会被标记为未扫描后保存：只能下载，绝不显示。打开“存储”查看原因并测试它。",
    "foundTitle": "已移除一个文件：恶意软件扫描器在其中发现了问题",
    "foundBody": "扫描器没有回应期间，“{name}”被标记为未扫描后保存。现在扫描后发现其中含有 {finding}，因此已将其移除。",
    "foundBodyUnnamed": "扫描器没有回应期间，“{name}”被标记为未扫描后保存。现在扫描后在其中发现了问题，因此已将其移除。"
  },
  "firstStarts": {
    "offTitle": "{count, plural, other {已关闭 # 个从未生效的自动化}}",
    "offBody": "在 SQLite 数据库中，查找含有下划线、百分号或反斜杠的文本的自动化从未启动过。现在已修复。以下自动化会一次性对所有符合的记录启动，因此已被关闭：{rules}。您可以在“自动化”中重新开启仍需要的。",
    "rule": "“{name}”（{count, plural, other {# 条记录符合}}）",
    "name": "“{name}”",
    "more": "{count, plural, other {另外 # 个}}",
    "countedTitle": "{count, plural, other {# 个自动化此前计数有误}}",
    "countedBody": "以下自动化仍保持开启，但此前计数有误，因为它们统计的相关记录数始终为 0：{rules}。请检查它们做过什么。"
  },
  "deskMails": {
    "common": {
      "footer": "{postal}\n您收到此邮件的原因：{why}",
      "replyHint": "回复此邮件，您的回复会直接进入您的请求。",
      "see": "查看此请求",
      "personal": "这是您的个人链接。任何拥有此邮件的人都能打开它，请勿转发。"
    },
    "confirm": {
      "name": "客服中心：确认请求",
      "subject": "请为请求 {code} 确认您的地址",
      "preheader": "确认您的地址后，您的请求即会送达 {business}。",
      "heading": "确认您的地址",
      "sent": "有人通过我们的网站，用此地址向 {business} 发送了一个请求。",
      "held": "在您确认是您本人之前，我们会暂留请求 {code}。在此之前没有人会处理它。",
      "button": "确认并发送我的请求",
      "again": "这会打开我们网站上的一个页面，请在页面上点按“确认我的请求”。此链接只能使用一次，24 小时内有效。",
      "ignore": "如果不是您本人，请忽略此邮件。该请求不会被发送。",
      "why": "有人在 {business} 的帮助网站上填写了此地址。"
    },
    "ask": {
      "name": "客服中心：请确认您的地址",
      "subject": "{business}：请确认您的地址",
      "preheader": "确认后，{business} 才能给您发邮件。",
      "heading": "请确认您的地址",
      "chat": "您在聊天中联系了 {business}，并留下了此地址。确认后，我们就能通过邮件告诉您请求的进展。",
      "wrote": "您从此地址给 {business} 写过信。确认这是您的地址后，我们就能通过邮件告诉您请求的进展。",
      "button": "确认我的地址",
      "again": "这会打开我们网站上的一个页面，请在页面上再点按一次“确认”。此链接只能使用一次，24 小时内有效。",
      "ignoreChat": "如果您没有和我们聊天，请忽略此邮件。",
      "ignoreWrote": "如果您没有给我们写信，请忽略此邮件。",
      "why": "有人把此地址提供给了 {business}，我们在发邮件之前先征得确认。"
    },
    "link": {
      "name": "客服中心：请求的新链接",
      "subject": "您的请求 {code} 的新链接",
      "preheader": "30 天内有效。",
      "heading": "您的请求的新链接",
      "body": "这是您在 {business} 的请求 {code} 的新链接，30 天内有效。我们之前发给您的链接已无法再打开它。",
      "ignore": "如果您没有申请新链接，可以忽略此邮件。",
      "why": "有人申请了此请求的新链接。"
    },
    "received": {
      "name": "客服中心：已收到请求",
      "subject": "{business}：我们已收到您的请求 {code}",
      "preheader": "您的请求有一个编号，请保留以备后用。",
      "heading": "我们已收到您的请求",
      "body": "您的请求编号为 {code}。{business} 会尽快回复您。",
      "why": "您向 {business} 发送了一个请求。",
      "stored": "我们已收到您的请求，会尽快回复。"
    },
    "reply": {
      "name": "客服中心回复",
      "subject": "回复：{subject} [{code}]",
      "preheader": "{business} 回复了您的请求 {code}。",
      "author": "{agent}，{business}",
      "why": "您在 {business} 有一个未关闭的请求。"
    },
    "solved": {
      "name": "客服中心：请求已解决",
      "subject": "{business}：您的请求 {code} 已解决",
      "preheader": "如果没有解决，请回复，我们会继续处理。",
      "heading": "您的请求已解决",
      "body": "我们已将请求 {code} 标记为已解决。",
      "again": "如果没有解决，请回复，我们会继续处理。",
      "days": "如果您在 {days} 天后再写信给我们，我们会新建一个请求，并将其与此请求关联。",
      "why": "您在 {business} 有一个请求。",
      "stored": "我们已将您的请求标记为已解决。"
    },
    "survey": {
      "name": "客服中心：我们帮到您了吗？",
      "subject": "{business}：关于 {code}，我们帮到您了吗？",
      "preheader": "关于您的请求的一个问题。",
      "heading": "我们帮到您了吗？",
      "question": "我们解决了您的请求 {code} 吗？",
      "yes": "是",
      "no": "否",
      "page": "每个回答都会打开我们网站上的一个页面。在您点按该页面上的按钮之前，不会保存任何内容。",
      "why": "我们只问一次，在请求解决 24 小时后。",
      "stored": "我们询问了是否解决了您的请求。"
    },
    "followUp": {
      "name": "客服中心：已新建后续请求",
      "subject": "{business}：我们已新建后续请求 {code}",
      "preheader": "您之前的请求 {earlier} 已关闭。",
      "heading": "我们已新建后续请求",
      "body": "您之前的请求 {earlier} 已经关闭，因此我们把您的新消息放入了请求 {code}。",
      "there": "{business} 会在那里回复您。团队也能看到您之前的请求。",
      "why": "您就一个已关闭的请求给 {business} 写了信。",
      "stored": "由于您之前的请求已关闭，我们为您的消息新建了此请求。"
    },
    "cc": {
      "name": "客服中心：发给抄送人的副本",
      "subject": "来自 {business} 的消息（{code}）",
      "preheader": "您被抄送在 {business} 的一个请求中。",
      "copied": "您被抄送在此请求中。从现在起，您会收到它的新消息。之前的消息不会共享。",
      "added": "{business} 将您加入了此请求的抄送。从现在起，您会收到它的新消息。之前的消息不会共享。",
      "held": "如果您回复，{business} 的工作人员会先阅读您的回复，然后再将其加入。如果不想再收到这些邮件，请回复告诉我们。",
      "why": "此地址被抄送在 {business} 的一个请求中。"
    },
    "week": {
      "name": "客服中心：团队的一周",
      "subject": "{business}：您团队的一周，{from} 至 {to}",
      "preheader": "新建 {created}，解决 {solved}。",
      "heading": "您团队的一周",
      "span": "{from} 至 {to}",
      "created": "新建",
      "solved": "已解决",
      "met": "达成目标",
      "same": "团队中每个人收到的这份简报都相同，其中没有任何个人的数据。",
      "why": "您是 {business} 客服中心某个团队的成员。您可以在通知设置中关闭此简报。"
    },
    "hours": {
      "span": "{from}至{to}",
      "range": "{start}–{end}",
      "days": "{days} {times}",
      "line": "我们的回复时间为{when}（{zone}）。",
      "allDay": "全天"
    }
  },
  "deskNotices": {
    "assigned": {
      "title": "{code} 已分配给您"
    },
    "line": {
      "priority": "优先级：{value}",
      "team": "团队：{value}",
      "inbox": "收件箱：{value}",
      "created": "创建时间：{value}",
      "due": "截止：{value}"
    },
    "noWords": "此处不包含客户所写的内容。请打开工单查看。",
    "atRisk": {
      "titleNoDue": "目标有风险：{code}，{clock}",
      "title": "目标有风险：{code}，{clock}截止于 {when}",
      "reason": "目标 {target}，还剩 {left}。",
      "why": "当目标只剩 {share} 时，我们会发送此通知。目标只计算客服中心的工作时间。"
    },
    "week": {
      "noTargets": "本周没有目标计时结束。",
      "metLine": "{of} 个目标中达成 {met} 个，{pct}。",
      "ratings": "评价：本周 {answers} 个回答，{pct} 表示我们帮到了他们。",
      "ratingsFew": "评价：本周 {answers} 个回答。回答达到 {floor} 个时才显示比例。",
      "team": "{name}：新建 {created}，解决 {solved}，{of} 个目标中达成 {met} 个"
    },
    "priority": {
      "low": "低",
      "high": "高",
      "urgent": "紧急",
      "normal": "普通"
    },
    "clock": {
      "first": "首次回复",
      "next": "下一次回复",
      "resolution": "解决"
    }
  },
  "membershipEnding": {
    "name": "会员资格已取消",
    "subject": "您的会员资格将于 {endsOn} 结束 — {appName}",
    "preheader": "已取消：将于 {endsOn} 结束。",
    "heading": "您的会员资格将于 {endsOn} 结束",
    "ends": "您的会员资格已取消，将于 {endsOn} 结束，此后不再收费。",
    "refund": "我们将以您的付款方式退还 {refund}。",
    "refundOwed": "我们应退还您 {refund}。这笔款项尚未能付出：我们会确保您收到。",
    "refundChanged": "此前告知您的退款金额有变，因为您的部分付款已在此期间退还。届时我们将以您的付款方式退还 {refund}。",
    "refundNone": "此前告知您的退款金额有变：您的付款已在此期间退还，因此届时不再退款。",
    "notice": "请保留此邮件以备查。",
    "footer": "{appName}",
    "refundBank": "您的付款在银行处存在争议。{refund} 的退款需等待银行裁定：如果银行不退还给您，我们会退还。",
    "withdrew": "我们已收到您的撤回声明。您的会员资格此前已于 {endsOn} 结束。",
    "refundNothing": "不再向您退还其他款项。"
  },
  "membershipTrialReminder": {
    "name": "试用即将结束提醒",
    "subject": "提醒：您的付费会员资格将于 {chargeOn} 开始 — {appName}",
    "preheader": "除非取消，{chargeOn} 将收取 {amount}。",
    "heading": "除非您在 {cancelBy} 前取消，否则将于 {chargeOn} 支付 {amount}",
    "continues": "您的免费试用即将结束。除非您终止，否则会员资格将转为付费会员。",
    "charge": "{chargeOn} 将向您收取 {amount}。",
    "previous": "到目前为止您未支付任何费用：这比之前多 {amount}。",
    "after": "此后您将{every}支付 {each}，直到您终止为止。",
    "minimum": "如果您不采取任何行动，您将至少支付 {minimum}。",
    "next": "之后的付款日期为 {nextOn}。",
    "how": "如需终止，请在 {cancelBy} 前在 {page} 取消。",
    "howReply": "如需终止，请在 {cancelBy} 前在您的账户中取消。",
    "everyDay": "每天",
    "everyDays": "每 {n} 天",
    "everyWeek": "每周",
    "everyWeeks": "每 {n} 周",
    "everyMonth": "每月",
    "everyMonths": "每 {n} 个月",
    "everyYear": "每年",
    "everyYears": "每 {n} 年",
    "footer": "{appName}",
    "contactReply": "您也可以回复本邮件来终止。",
    "contactPhone": "您也可以致电 {phone} 来终止。"
  },
  "membershipRenewalReminder": {
    "name": "续订提醒",
    "subject": "提醒：您的会员资格将于 {renewOn} 续订 — {appName}",
    "preheader": "除非您取消，否则将于 {renewOn} 收取 {amount}。",
    "heading": "除非您在 {cancelBy} 前取消，否则将于 {renewOn} 支付 {amount}",
    "continues": "除非您终止，否则您的会员资格将自动续订。",
    "charge": "{renewOn} 将向您收取 {amount}。",
    "previousMore": "您上次支付了 {previous}：这次多 {difference}。",
    "previousLess": "您上次支付了 {previous}。",
    "previousSame": "您上次支付了 {previous}，与这次相同。",
    "minimum": "如果您不采取任何行动，从这次续订起您将至少支付 {minimum}。",
    "footer": "{appName}"
  },
  "membershipCoolingOff": {
    "name": "续订后的冷静期",
    "subject": "您仍可在 {until} 前取消 — {appName}",
    "preheader": "您的取消权利有效期至 {until}。",
    "heading": "您可以在 {until} 前取消",
    "startTrial": "您的免费试用已结束，付费会员资格已于 {startedOn} 开始。",
    "startRenewal": "您的会员资格已于 {startedOn} 续订。",
    "right": "您有 14 天时间改变主意并取消：截至 {until}。",
    "refund": "如果您取消，我们将退还您为取消后的天数所支付的费用。",
    "howAccount": "如需取消，请在 {until} 前在您的账户中选择“撤回”。",
    "how": "如需取消，请在 {until} 前在 {page} 选择“撤回”。",
    "footer": "{appName}"
  },
  "membershipCancelDecision": {
    "name": "关于取消的决定",
    "subject": "我们对您的取消的决定 — {appName}",
    "preheader": "关于您于 {receivedAt} 提交的取消。",
    "heading": "我们对您的取消的决定",
    "accepted": "我们接受您在 {receivedAt} 取消时提出的重大理由。",
    "endedNow": "您的会员资格已于今天（{endsOn}）终止，不再收取任何费用。",
    "endsOn": "您的会员资格将于 {endsOn} 终止，此后不再收取任何费用。",
    "refused": "我们无法接受您在 {receivedAt} 取消时提出的重大理由。",
    "ordinary": "您的取消按普通取消处理：您的会员资格将于 {endsOn} 终止。",
    "note": "原因：{note}",
    "footer": "{appName}",
    "refundThen": "届时我们将以您的付款方式退还 {refund}。"
  },
  "membershipFormEnding": {
    "name": "会员资格即将终止",
    "subject": "您的会员资格将于 {endsOn} 终止 — {appName}",
    "preheader": "因为我们收到了取消申请。",
    "heading": "您的会员资格将于 {endsOn} 终止",
    "ends": "由于我们在 {receivedAt} 收到了取消请求，您的会员资格将于 {endsOn} 终止。",
    "keepAccount": "不是您本人？请在此之前登录您的账户以保留。",
    "keep": "不是您本人？请在此之前登录 {page} 以保留。",
    "keepNot": "不是您本人？它已在支付服务处结束，无法撤销。请联系我们，或在其结束后重新加入。",
    "footer": "{appName}"
  },
  "membershipPriceOffer": {
    "name": "待接受的新价格",
    "subject": "您的会员资格新价格：您同意吗？— {appName}",
    "preheader": "自 {from} 起 {amount}，仅在您同意时生效。",
    "heading": "您同意自 {from} 起支付 {amount} 吗？",
    "offer": "我们希望将您的会员价格从 {previous} 调整为 {amount}，自 {from} 起收取。",
    "acceptAccount": "只有在您同意时价格才会变更。如需同意，请登录您的账户并接受新价格。",
    "accept": "只有在您同意时价格才会变更。如需同意，请登录 {page} 并接受新价格。",
    "keep": "如果您不同意，您将继续支付 {previous}。",
    "contactReply": "有疑问？请回复此邮件。",
    "footer": "{appName}"
  },
  "membershipPriceNotice": {
    "name": "新价格提醒",
    "subject": "您的会员价格将于 {from} 变更 — {appName}",
    "preheader": "自 {from} 起 {amount}。",
    "heading": "自 {from} 起您将支付 {amount}",
    "change": "您的会员价格将从 {previous} 调整为 {amount}，自 {from} 起收取。",
    "footer": "{appName}"
  },
  "stillRight": {
    "name": "待确认的信息",
    "subject": "这些信息仍然正确吗？ — {appName}",
    "preheader": "到您自己的页面看一眼即可。",
    "heading": "您告诉我们的信息仍然正确吗？",
    "intro": "您曾在自己的页面上向 {appName} 提供过一些信息，关于您本人或您照顾的孩子。只有在您确认信息仍然正确时，我们才会继续保存。",
    "until": "如果没有收到您的回复，我们将于 {until} 删除它。其他一切不变。",
    "action": "打开我的页面",
    "notice": "如需保留，请登录并告诉我们它仍然正确。您也可以在那里修改，或立即删除。为保护您的隐私，本邮件不说明具体内容。",
    "footer": "{appName}"
  },
  "childLoginAsked": {
    "name": "为孩子申请登录（致监护人）",
    "subject": "有人在 {appName} 为您的孩子申请了登录",
    "preheader": "在使用之前，您可以撤回。",
    "heading": "有人为您的孩子申请了登录",
    "what": "有人以家长或监护人身份登录，为 {child} 申请了登录，邮箱地址为 {address}。",
    "whatNoName": "有人以家长或监护人身份登录，为您的孩子申请了登录，邮箱地址为 {address}。",
    "means": "能读取该邮箱邮件的人可以以您孩子的身份登录，并看到孩子的信息。如果您知情，则无需任何操作。",
    "back": "如果不知情，请登录并在您的家庭页面撤回。在使用之前均可撤回，最长 {days} 天。",
    "none": "该邮箱没有收到邮件？它可能以前在这里使用过。请联系我们，我们会处理。",
    "action": "打开 {appName}",
    "used": "已经被使用了？请联系我们，我们会处理。",
    "footer": "{appName}"
  },
  "childLoginAgain": {
    "name": "孩子自己的登录（重新发送）",
    "subject": "登录 {appName}",
    "preheader": "有一个登录正在等您确认。",
    "heading": "有一个登录正在等您确认",
    "why": "有人请求使用此邮箱地址登录 {appName}。",
    "several": "有不止一个人为此邮箱地址申请了登录。请只同意您认识的人。不确定？请先询问您的家长或监护人。",
    "own": "您不认识对方，或想要自己的账户？那就创建一个。等待中的登录将随之结束。",
    "ownAction": "创建我自己的账户",
    "notice": "每个链接只能使用一次。不是您本人请求的？忽略此邮件即可，不会有任何变化。",
    "footer": "{appName}"
  },
  "recordClass": {
    "countedTitle": "{name}：自{day}起将删除记录",
    "countedBody": "根据您的数据，有 {count, plural, other {# 行}}涉及已没有任何有效项目的人员。自{day}起将永久删除，不留副本。如果不对，请在此之前补全缺少的数据，或在“记录保管”中延长保留期限。",
    "countedLateTitle": "{name}：{day}到期的行比平时多",
    "countedLateBody": "到{day}，有 {count, plural, other {# 行}}超过保留期限{named, select, yes {（{tables}）} other {}}。这比其他日子多，因此在那之前不会对它们执行任何操作。当天{then, select, empty {它们的个人信息字段将被永久清空} other {它们将被永久删除}}。如果不对，请在此之前在“记录保管”中延长保留期限或设置保留。",
    "staysTitle": "{name}：有 {count, plural, other {# 行}}无法删除",
    "staysBody": "有 {count, plural, other {# 行}}已超过保留期限，但其他记录仍需要它们{named, select, yes {（{tables}）} other {}}。在那些记录消失之前，它们会保留。其他到期的内容都已删除。数量可在“记录保管”中查看。"
  },
  "linkAway": {
    "mail": {
      "title": "没有人能登录 {app}",
      "body": "有人请求了登录链接，但 Adminium 没有可用来发送的邮件服务。请在“设置”的“电子邮件”中设置一个。"
    },
    "address": {
      "title": "没有人能登录 {app}",
      "body": "有人请求了登录链接，但 {app} 没有可供链接打开的公开地址。请在“设置”中填写公开地址，或为应用设置自己的域名。"
    }
  },
  "forgetAsked": {
    "waits": {
      "title": "一位被保留的人申请删除",
      "body": "{app}：没有删除任何内容。对方得知请求已送达您的团队，但不知道有保留。对方是谁，请见“记录保管”中的“保留”。保留解除后即应删除。"
    },
    "due": {
      "title": "有一项删除申请应当处理",
      "body": "{app}：对此人的保留已解除。对方是谁，请见“记录保管”中的“保留”。请在“隐私”中删除此人。"
    }
  },
  "pin": {
    "tabletTitle": "平板电脑“{tablet}”（{place}）上有多次错误的 PIN 码",
    "tabletBody": "一小时内有人输入了 30 次错误的 PIN 码。平板电脑仍会接受每次打卡，但不再提示 PIN 码是否正确。请查看是谁在那里。您按下“已恢复正常”后，PIN 码正确的打卡会自动计入。",
    "codeTitle": "您有新的初始码",
    "codeBody": "{by} 为您生成了工作平板电脑的新初始码。您的旧 PIN 码已失效。如果这不是您要求的，请与 {by} 沟通。"
  },
  "languages": {
    "title": "邮件语言",
    "subtitle": "选择以哪些语言保存邮件模板。",
    "note": "只要邮件处于开启状态，使用其他语言的人仍会收到 Adminium 自带的该语言文本。",
    "all": "全选",
    "default": "您的服务器语言",
    "edited": "移除该语言时，您在该语言中编辑过的模板会保留。",
    "one": "请至少保留一种语言。",
    "save": "保存语言",
    "saved": "邮件语言已保存",
    "failed": "无法保存语言"
  }
} as const;
