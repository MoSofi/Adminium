// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "自动化规则",
    "subtitle": "在事情发生时自动触发工作流。",
    "new": "新建规则",
    "empty": {
      "title": "还没有规则",
      "body": "创建一条规则，让步骤在事情发生时自动执行。"
    },
    "none": "选择一条规则以查看其流程"
  },
  "kpi": {
    "activeRules": "启用中的规则",
    "runsToday": "今日运行",
    "successRate": "成功率",
    "timeSaved": "节省时间（月）"
  },
  "filter": {
    "all": "全部",
    "active": "启用",
    "paused": "已暂停"
  },
  "card": {
    "runs": "次运行",
    "success": "成功率",
    "never": "从未运行",
    "toggle": "切换"
  },
  "status": {
    "active": "启用",
    "paused": "已暂停"
  },
  "flow": {
    "steps": "{count, plural, other {# 个步骤}}",
    "saves": "每次运行节省 {time}",
    "runs30d": "30 天运行",
    "success": "成功率",
    "test": "测试",
    "running": "运行中",
    "noSample": "没有可用于测试的记录 — 请先添加一条",
    "menu": "规则操作"
  },
  "menu": {
    "rename": "重命名",
    "duplicate": "复制",
    "delete": "删除"
  },
  "delete": {
    "title": "删除 {name}？",
    "body": "运行历史将一并删除，且无法撤销。",
    "confirm": "删除",
    "cancel": "取消"
  },
  "save": {
    "unsaved": "有未保存的更改",
    "saving": "保存中…",
    "saved": "已全部保存",
    "action": "保存"
  },
  "guard": {
    "title": "不保存就离开？",
    "body": "你对这条规则的更改将会丢失。",
    "stay": "继续编辑",
    "leave": "离开"
  },
  "toast": {
    "saved": "规则已保存",
    "enabled": "{name} 已启用",
    "paused": "{name} 已暂停",
    "incomplete": "先完成“{step}”，再启用这条规则",
    "duplicated": "已复制 {name}",
    "deleted": "已删除 {name}",
    "failed": "未能保存 — {reason}",
    "unfilled": "“{step}”将原样发送 {names} — 没有内容填充它"
  },
  "canvas": {
    "insert": "在此插入步骤",
    "addStep": "添加步骤",
    "remove": "移除步骤"
  },
  "kind": {
    "trigger": "触发器",
    "condition": "筛选",
    "branch": "条件分支",
    "wait": "延迟",
    "action": "动作"
  },
  "branch": {
    "ifMatches": "匹配时",
    "otherwise": "否则"
  },
  "picker": {
    "title": "添加步骤",
    "before": "在 {title} 之前",
    "end": "在流程末尾",
    "inBranch": "在分支 {label} 内",
    "actions": "动作",
    "logic": "逻辑",
    "close": "关闭",
    "addOns": "来自附加组件",
    "addOnStep": "{addOn}：{step}"
  },
  "pick": {
    "email": "发送邮件",
    "emailDesc": "使用已保存的模板",
    "notification": "发送通知",
    "notificationDesc": "通知此服务器上的成员",
    "create": "创建记录",
    "createDesc": "向表中新增一行",
    "update": "更新字段",
    "updateDesc": "写回到记录",
    "webhook": "调用 Webhook",
    "webhookDesc": "把数据发送到任何地方",
    "slack": "Slack 消息",
    "slackDesc": "发布到频道",
    "branch": "条件分支",
    "branchDesc": "分成两条路径",
    "filter": "仅在满足时继续",
    "filterDesc": "不匹配时停止",
    "wait": "等待 / 延迟",
    "waitDesc": "在下一步之前暂停",
    "stop": "停止流程",
    "stopDesc": "在此结束本次运行",
    "document": "生成文档",
    "digest": "给每人发送摘要",
    "digestDesc": "每人一封邮件，只含属于自己的行",
    "text": "发送短信",
    "textDesc": "使用短信模板发送一条简短短信"
  },
  "node": {
    "email": {
      "sub": "模板 · 请选择",
      "summary": "模板 · {template} → {to}"
    },
    "notification": {
      "sub": "选择通知对象",
      "summary": "发送给 · {who}"
    },
    "create": {
      "sub": "表 · 请选择",
      "summary": "{table} · {count} 个值"
    },
    "update": {
      "sub": "设置一个值",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON 负载",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "频道 · 添加 Webhook URL",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "等待 / 延迟",
      "sub": "暂停 {duration}"
    },
    "stop": {
      "title": "停止流程",
      "sub": "结束本次运行"
    },
    "condition": {
      "empty": "设置一个条件"
    },
    "trigger": {
      "record": "当 {table} 中有记录被{event}时",
      "interval": "每 {minutes} 分钟",
      "daily": "每天 {time}",
      "weekly": "每周{day} {time}",
      "monthly": "每月 {day} 日 {time}",
      "sub": "触发器 · {event}",
      "figure": "当 {figure} 越过界线时"
    },
    "document": {
      "summary": "生成文档"
    },
    "digest": {
      "summary": "{template} · {count, plural, other {# 个分区}}"
    },
    "text": {
      "sub": "模板 · 选择一个",
      "summary": "短信 · {template} → {to}"
    }
  },
  "event": {
    "created": "创建",
    "updated": "更新",
    "deleted": "删除"
  },
  "insp": {
    "stepName": "步骤名称",
    "description": "说明",
    "condition": "条件",
    "lookAt": "查看",
    "thisRecord": "本条记录",
    "related": "关联记录",
    "field": "字段",
    "value": "值",
    "countOf": "统计",
    "where": "其中",
    "isThisRecords": "等于本记录的",
    "andWhere": "并且",
    "branchLabels": "分支名称",
    "onError": "出错时继续",
    "onErrorBody": "即使此步骤失败也继续执行后续步骤",
    "moveUp": "上移",
    "moveDown": "下移",
    "duplicate": "复制",
    "delete": "删除",
    "close": "关闭",
    "settings": "设置",
    "documentNote": "此步骤属于某个文档映射。要更改它生成的内容和发送对象，请前往管理后台 › 文档映射。",
    "wordsIs": "{link}：{addOn} 显示{state}",
    "wordsNot": "{link}：{addOn} 未显示{state}",
    "wordsIn": "有货",
    "wordsLow": "库存不多",
    "wordsOut": "缺货",
    "wordsNote": "此条件由附加组件回答。附加组件关闭或无法回答时，此条件不成立。"
  },
  "op": {
    "is": "等于",
    "isNot": "不等于",
    "contains": "包含",
    "gt": "大于",
    "lt": "小于",
    "isEmpty": "为空",
    "notEmpty": "不为空",
    "withinNext": "在未来",
    "withinLast": "在过去",
    "moreThanAgo": "早于……之前",
    "moreThanAhead": "晚于……之后"
  },
  "unit": {
    "minutes": "{count, plural, other {分钟}}",
    "hours": "{count, plural, other {小时}}",
    "days": "{count, plural, other {天}}"
  },
  "trig": {
    "title": "触发器",
    "kind": "何时",
    "record": "记录被{event}",
    "schedule": "按计划",
    "table": "表",
    "changed": "仅当此列发生变化时",
    "anyColumn": "任意列",
    "watch": {
      "on": "同时监视在 Adminium 之外写入的行 · 每分钟 · 通过 {column}",
      "off": "监视已关闭：此表没有“{shape}”形式的列，也没有递增主键，因此只有通过 Adminium 的写入才会触发这条规则",
      "deleted": "已删除的行无法监视；只有通过 Adminium 的删除才会触发这条规则",
      "fromNow": "从现在起的行"
    },
    "when": "仅当",
    "every": "每",
    "at": "在",
    "timezone": "时区",
    "forEach": "对以下表的每条记录",
    "forEachWhere": "其中",
    "noTable": "不选表 — 每个周期运行一次",
    "once": "每条记录仅一次",
    "onceBody": "已匹配过的记录不会再次运行",
    "timeSaved": "每次运行节省的时间",
    "timeSavedBody": "一个人本会花费的分钟数 — 在规则上显示为“节省”",
    "addCondition": "添加条件",
    "connection": "连接",
    "perSpell": "再次符合时重新运行",
    "perSpellBody": "记录不再符合、之后又符合时会再次运行：每个这样的阶段运行一次"
  },
  "sched": {
    "interval": "间隔",
    "daily": "每天",
    "weekly": "每周",
    "monthly": "每月"
  },
  "email": {
    "template": "模板",
    "to": "收件人",
    "toField": "本记录的邮箱",
    "toFixed": "地址",
    "column": "列",
    "addresses": "添加地址…",
    "placeholders": "占位符",
    "ph": {
      "appOwned": "此模板属于某个应用，发送时由该应用自行填充。规则只填充此处标明的内容。",
      "hint": "模板读取的内容，以及每一项由什么填充。",
      "record": "来自此记录",
      "rule": "由规则填充",
      "mapped": "由此步骤填充",
      "backup": "自带备用文字",
      "unfilled": "未填充",
      "fillWith": "{token} 的填充内容",
      "text": "一段文字",
      "textFor": "{token} 的文字"
    },
    "notAddress": "{column} 不是地址。请选择包含地址的列。",
    "templatesOff": "{count, plural, other {#}} 个模板已关闭，未在此显示。",
    "templatesOffLink": "打开邮件模板",
    "findColumn": "查找列…",
    "noColumn": "没有匹配的列。",
    "addressColumns": "地址列",
    "thisTable": "此表 · {table}",
    "fromLink": "来自 {link} · {table}.{column}",
    "toStaff": "此记录上的人员"
  },
  "notif": {
    "to": "发送给",
    "roles": "拥有某角色的所有人",
    "users": "指定的人",
    "title": "标题",
    "body": "消息",
    "column": "此记录上的人员",
    "columnPick": "哪位人员",
    "columnChoose": "选择一列…",
    "columnNone": "此表没有保存员工的列。",
    "columnEmpty": "该列为空的记录不会通知任何人，运行记录中会注明。",
    "urgent": "紧急",
    "urgentBody": "立即通知，即使在对方的免打扰时段",
    "languages": "另有{languages}版本：每个人都会收到自己语言的通知。在此更改标题或消息后，所有人看到的都将是同一种语言。"
  },
  "rec": {
    "table": "表",
    "values": "值",
    "addValue": "添加一个值",
    "column": "列",
    "value": "值",
    "now": "现在",
    "fromSetting": "来自设置：{column}",
    "dayCount": "{count, plural, other {# 天}}",
    "daysAfter": "{from} 之后 {days}",
    "remove": "移除此值",
    "tokenHint": "使用 {token} 从记录中取值",
    "name": "新行的名称，供后续步骤使用（可选）",
    "nameHint": "后续步骤通过 {token} 读取"
  },
  "hook": {
    "url": "URL",
    "method": "方法",
    "body": "正文",
    "bodyJson": "JSON（事件、规则、记录）",
    "bodyText": "自定义文本",
    "header": "请求头",
    "headerName": "名称",
    "headerValue": "值",
    "slackUrl": "Slack Webhook URL",
    "slackText": "消息"
  },
  "wait": {
    "for": "等待",
    "max": "最多 30 天",
    "amount": "数量",
    "unit": "单位"
  },
  "modal": {
    "title": "新建规则",
    "subtitle": "在事情发生时自动触发工作流。",
    "name": "规则名称",
    "namePlaceholder": "例如：欢迎新注册用户",
    "when": "当（触发器）",
    "then": "则（动作）",
    "enable": "立即启用",
    "enableBody": "规则创建后立即开始运行",
    "cancel": "取消",
    "create": "创建规则",
    "doneTitle": "规则已创建",
    "doneBody": "规则已启用，下次被触发时就会运行。",
    "savedTitle": "规则已保存",
    "savedBody": "完成它的步骤后再启用。",
    "done": "完成",
    "trigger": {
      "recordCreated": "创建了一条记录",
      "recordUpdated": "更新了一条记录",
      "recordDeleted": "删除了一条记录",
      "schedule": "按计划",
      "figure": "数字越过界线"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "搜索表…",
    "tableEmpty": "没有匹配的表",
    "figure": {
      "board": "看板",
      "pickBoard": "选择看板",
      "card": "数字",
      "pick": "选择数字",
      "none": "此看板没有单个数字",
      "direction": "方向",
      "above": "高于",
      "below": "低于",
      "change": "变化幅度达 %",
      "line": "界线"
    }
  },
  "logs": {
    "title": "工作流日志",
    "subtitle": "你的自动化的执行历史。",
    "refresh": "刷新",
    "kpi": {
      "runsToday": "今日运行",
      "success": "成功率",
      "failed": "失败",
      "avgDuration": "平均时长"
    },
    "filter": {
      "all": "全部",
      "success": "成功",
      "failed": "失败",
      "running": "运行中"
    },
    "status": {
      "success": "成功",
      "failed": "失败",
      "running": "运行中",
      "pending": "{when}开始",
      "waiting": "等待中 · {when}继续",
      "skipped": "已跳过",
      "cancelled": "已取消"
    },
    "trigger": "触发器",
    "duration": "时长",
    "started": "开始于",
    "trace": "执行轨迹",
    "loadOlder": "加载更早的",
    "empty": {
      "title": "还没有运行记录",
      "filtered": "最近 7 天没有“{status}”的运行"
    },
    "select": "选择一次运行以查看其轨迹",
    "justNow": "刚刚"
  },
  "trace": {
    "trigger": "记录 = {label} · {summary}",
    "scheduleTick": "触发 · {stamp}",
    "evaluated": "求值 → {result}",
    "stopped": "求值 → false · 已停止",
    "branch": "走了“{label}”",
    "wait": "{stamp}继续",
    "wouldWait": "将等待 {duration}",
    "email": {
      "ok": "{smtp} · 已投递至 {to}",
      "fail": "错误 · {reason}",
      "would": "将把“{subject}”发送至 {to}",
      "noSmtp": "未配置 SMTP — 设置 → 邮件",
      "noRecipient": "没有收件人：{column} 为空",
      "unfilled": "没有内容填充 {names}"
    },
    "notif": {
      "ok": "已通知 {count, plural, other {# 人}}"
    },
    "create": {
      "ok": "已创建 {label}"
    },
    "update": {
      "ok": "已设置 {pairs}"
    },
    "write": {
      "would": "将设置 {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} 毫秒",
      "fail": "{method} {path} → {status}",
      "would": "将执行 {method} {url}"
    },
    "stop": "在此停止",
    "undone": "在运行前被撤销",
    "gone": "记录已不存在",
    "ruleOff": "等待期间规则被关闭",
    "skipped": "—",
    "document": {
      "ok": "已绘制单据 · {number}",
      "skipped": "未绘制单据 · {reason}",
      "would": "将绘制 {kind} · {name}",
      "off": "映射已关闭 · {name}"
    },
    "text": {
      "queued": "短信已排队发送给 {to}",
      "held": "发给 {to} 的短信暂缓至 {at}：不在发送时段内",
      "would": "将向 {to} 发送短信",
      "wouldHold": "将暂缓发给 {to} 的短信至 {at}：不在发送时段内",
      "notSent": "未发送短信：{reason}",
      "reason": {
        "number": "无法识别该号码",
        "cannotReceive": "该号码无法接收短信",
        "country": "不向该国家或地区发送短信",
        "kind": "此类短信无法从这里发送",
        "stopped": "此人已要求不再接收短信",
        "noConsent": "此人未同意接收短信",
        "template": "模板或其中的值无法发送",
        "unfilled": "有占位符没有值",
        "optOut": "无法为此发送方提供退订方式",
        "notConnected": "未连接短信服务商",
        "off": "此服务器已关闭短信",
        "limit": "今日短信额度已用完",
        "hours": "发送时段会使其等待过久",
        "sample": "这是示例数据行",
        "open": "此步骤之前的发送仍未结束"
      }
    }
  },
  "dur": {
    "ms": "{ms} 毫秒",
    "s": "{s} 秒",
    "none": "—"
  },
  "saved": {
    "h": "{h} 小时",
    "m": "{m} 分钟"
  },
  "shipped": {
    "addOns": "来自您的附加组件",
    "apps": "来自您的应用",
    "partOff": "此部分已关闭，因此其规则不会运行。",
    "edited": "已由您更改",
    "copy": "编辑副本",
    "readOnly": "此规则随 {name} 提供。可在此处开启或关闭；要更改其行为，请编辑副本。"
  },
  "heldBack": {
    "note": "一次更新关闭了此规则。它此前从未生效，因为它查找含有下划线、百分号或反斜杠的文本。关闭时有 {count, plural, other {# 条记录}}符合。如果希望它对符合的记录启动，请将其开启。"
  },
  "addOn": {
    "gone": "附加组件 {name} 已不再安装。",
    "goneNote": "此步骤会保留其设置。附加组件恢复后，步骤即可再次运行；在此之前无法开启该规则。",
    "noRight": "你的角色不能为 {name} 添加行，因此你的规则无法使用此步骤。",
    "optional": "{label}（可选）",
    "choose": "请选择…",
    "fillWith": "用以下内容填写“{label}”",
    "fromColumn": "记录中的某一列",
    "typedAddress": "手动输入的地址",
    "typedNumber": "手动输入的数字",
    "noRows": "附加组件的表不存在，无可选择。",
    "findRow": "查找…",
    "noRow": "没有匹配项。",
    "personRecord": "{record}本身",
    "personLink": "{record}的{link}",
    "noPerson": "从此记录无法联系到任何人：它的表中没有人员，它的链接也都不指向人员表。"
  },
  "assistant": {
    "changed": "{name} 修改了此规则。",
    "undo": "撤销 {name} 的修改",
    "addedBy": "由 {name} 添加"
  },
  "digest": {
    "help": "每人一封邮件，只列出属于其本人且其有权读取的行。在每个人为摘要选择的时间发送，否则在规则运行时发送。",
    "sectionKey": "分区名称（模板的行区块引用它）",
    "chooseTable": "选择一个表…",
    "owner": "此人在以下列中的行",
    "readable": "此人能访问的每一行，无论属于谁。保持原样。",
    "conditions": "{count, plural, other {另有 # 个条件，保持不变。}}",
    "withinYear": "仅限按 {column} 计今年的行，以企业日历为准。保持不变。",
    "withinDays": "{count, plural, other {仅限按 {column} 计最近 # 天的行，以企业日历为准。保持不变。}}",
    "limit": "最多显示的行数",
    "removeSection": "移除此分区",
    "addSection": "添加分区",
    "sendEmpty": "没有内容时也发送",
    "sendEmptyBody": "关闭：任何分区都没有行的人不会收到邮件",
    "readAt": "数据读取时间：{when}。"
  },
  "appFilter": {
    "note": "仅显示 {app} 的规则。",
    "clear": "显示全部规则"
  },
  "listed": {
    "summary": "{table} 中列出的人员",
    "option": "此记录上列出的人员",
    "pick": "列于",
    "choose": "选择一个表…",
    "help": "列出的人员中，只有能够登录并打开此记录的人才会收到通知。未列出任何人的记录不会通知任何人，运行记录中会注明。"
  },
  "mailClass": {
    "label": "邮件类型",
    "marketing": "营销邮件",
    "service": "服务邮件",
    "help": "服务邮件（报价单、收据、预订）仍会送达禁止发送邮件名单上的人。营销邮件永远不会。",
    "why": "您写信的原因",
    "newsletter": "新闻通讯",
    "surveys": "调查",
    "subMarketing": "营销邮件 · {purpose}",
    "subService": "服务邮件",
    "recheck": "发送时会再次检查同意情况和禁止发送邮件名单。",
    "older": "保存于邮件分类之前：在您选择之前按服务邮件发送。"
  },
  "companyFill": {
    "label": "补全公司信息",
    "desc": "从免费登记机构补全空白信息",
    "title": "补全公司信息 · {addOn}",
    "by": "查询依据",
    "byValue": "公司编号，否则按名称和城市",
    "registers": "登记机构",
    "registersOnly": "规则只使用免费的登记机构。网站、付费来源和人员搜索只有在有人点击“补全”时才会读取。",
    "emptyOnly": "只填写空白字段。不会更改任何人输入的内容。",
    "budget": "规则每天在每个登记机构最多查询 50 次。",
    "pick": "登记机构 · 选择一个",
    "summary": "从 {registers} 补全空白信息"
  },
  "text": {
    "characters": "字符",
    "checked": "发送时会检查同意情况、短信拒收名单、发送时段和今日上限。不能发送的短信会被跳过，自动化继续运行。",
    "estimate": "估算，基于一条示例记录",
    "fillWith": "一段文字，或记录中的某一列",
    "noMoment": "无时间点：只要在发送时段内就发送",
    "noProvider": "请先在“短信”中连接服务商。",
    "noTemplates": "还没有应用安装短信模板。",
    "notAfter": "此时间之后不再发送",
    "openTexts": "打开“短信”",
    "segments": "段",
    "standard": "标准",
    "template": "短信模板",
    "to": "电话号码列",
    "unicode": "Unicode"
  }
} as const;
