// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "添加规则",
    "addCountry": "添加国家",
    "addGroup": "添加一组：",
    "asSet": "询问方式：按“统计内容”中的设置。",
    "asSetOption": "按“统计内容”中的设置",
    "asSetShort": "按“统计内容”中的设置",
    "asSetSo": "询问方式：按“统计内容”中的设置，即 {list}。",
    "askingFor": "此区域中 {measure} 的询问方式",
    "countries": "{count, plural, other {# 个国家}}",
    "countriesHelp": "一个国家出现在两条规则中时，第一条规则生效。国家名称使用你使用 Adminium 的语言。",
    "countriesLabel": "国家",
    "done": "完成",
    "down": "下移 {name}",
    "edit": "编辑",
    "editRule": "编辑 {name}",
    "editing": "编辑中",
    "else": "其他所有人",
    "elseSub": "其他所有国家。始终排在最后；无法删除。",
    "empty": "还没有区域规则：每位访客都按“统计内容”中的设置询问；在欧盟、欧洲经济区、英国和瑞士，询问绝不会少于指标的初始设置。",
    "euName": "欧盟和欧洲经济区",
    "floorHelp": "在欧盟、欧洲经济区、英国和瑞士，以及国家未知时，指标的询问绝不会少于其初始设置。",
    "groupCh": "瑞士",
    "groupEu": "欧盟/欧洲经济区",
    "groupUk": "英国",
    "groupUs": "美国",
    "heading": "区域规则",
    "inRegion": "此区域的询问方式",
    "less": "询问少于欧盟",
    "lessEu": "询问少于欧盟 · 你的企业在欧盟",
    "more": "以及另外 {count} 个",
    "name": "名称",
    "nameTaken": "已有另一条规则使用此名称。",
    "none": "直接统计",
    "notice": "告知他们并允许拒绝",
    "ownList": "询问方式，自己的设置：{list}。",
    "ownShort": "自己的设置，按指标",
    "remove": "删除 {name}",
    "removeCountry": "移除 {country}",
    "strictDefault": "欧盟、欧洲经济区、英国和瑞士",
    "strictNote": "小脚本和记住访客在这里总是先征求同意。",
    "sub": "按此顺序检查：第一条与访客所在国家匹配的规则生效。区域是根据地址推测的；VPN 可能会误导它。",
    "tooMany": "一条规则最多包含 {max} 个国家。",
    "unknown": "{region}。这包括私有地址、不在国家表中的地址，以及本服务器不信任的代理。",
    "unknownLead": "未知国家按你最严格的区域处理：",
    "up": "上移 {name}",
    "usual": "添加常用规则：欧盟和欧洲经济区、英国、瑞士",
    "yes": "先征求同意"
  },
  "check": {
    "asked": "{who}会被询问：{groups}。",
    "askedFirst": "先征求同意",
    "askedNothing": "{who}不会被询问任何内容。",
    "at": "在 {place}。",
    "counted": "不询问直接统计",
    "else": "其他所有人。",
    "failed": "无法计算。请重试。",
    "from": "访客来自",
    "heading": "检查访客",
    "leftOut": "无：已排除",
    "place": "位置",
    "rule": "规则 {at}，{name}。",
    "sub": "来自某个国家的访客在每个位置会被询问什么。",
    "told": "告知后：{list}",
    "unknownOption": "未知国家",
    "unknownRule": "按 {region} 处理。",
    "unknownWho": "国家未知的访客",
    "who": "来自 {country} 的访客",
    "working": "正在计算…",
    "you": "你本人当前的访问：{country}。",
    "youUnknown": "你本人当前的访问：国家未知，因此按 {region} 处理。"
  },
  "common": {
    "cancel": "取消",
    "save": "保存"
  },
  "group": {
    "customer": {
      "name": "关联到客户",
      "what": "已登录客户看过的内容，记在其记录中。"
    },
    "devices": {
      "name": "设备和语言",
      "what": "从每个浏览器本来就会发送的信息中读取。"
    },
    "from": {
      "name": "访客从哪里来",
      "what": "把他们带来的网站或链接。"
    },
    "remember": {
      "name": "记住访客",
      "what": "一个 Cookie 跨多次访问保存同一位访客的页面。"
    },
    "script": {
      "name": "需要一个小脚本",
      "what": "一个小脚本在访客的浏览器中读取屏幕和滚动。"
    },
    "visits": {
      "name": "访问",
      "what": "页面被浏览的次数，以及大约多少人。"
    }
  },
  "keeping": {
    "days": "{count, plural, other {# 天}}",
    "detail": "分项明细",
    "detailNote": "按天、按页面。之后汇总为月，按上方各指标的保留期限保存。",
    "forever": "永久保留",
    "keptFor": "保留时长",
    "months": "{count, plural, other {# 个月}}",
    "note": "备注",
    "noteCustomer": "在客户记录中；随客户一并删除。",
    "noteDetail": "90 天内按天，之后按月。",
    "notePerson": "删除该人员时也一并删除。",
    "offCount": "{count, plural, other {# 个指标已关闭。开启后其保留期限生效。}}",
    "showOff": "显示",
    "sub": "设置统计数据保留多久的唯一位置。到期后即删除。“保留期限”指向这里。",
    "totals": "月度合计",
    "totalsNote": "每月的浏览量、访客天数、来源和活动。每月浏览少于 5 次的名称会归入“（其他）”，因此其中不包含任何个人。",
    "what": "内容"
  },
  "leave": {
    "add": "添加",
    "addMine": "添加我当前的地址",
    "addParam": "添加查询参数",
    "addRange": "添加地址范围",
    "already": "已在列表中。",
    "count": "{n} / {max}",
    "gpc": "遵守 Global Privacy Control 和 Do Not Track",
    "gpcHelp": "发送其中任一信号的浏览器，除普通页面浏览外一律视为“不同意”，除非访客在你的横幅上同意。关闭此项会减少询问，因此需要你先输入一句话。",
    "paramError": "查询参数名称：字母、数字和 _ . - [ ]，最多 64 个字符。",
    "params": "查询参数",
    "paramsHelp": "地址中带有其中任一参数的浏览不统计，例如 ?preview 或 ?internal=1。最多 {max} 个。",
    "places": "位置",
    "placesHelp": "在这里完全不统计。",
    "rangeError": "不是地址范围。请写成 198.51.100.0/24 的形式：IPv4 范围以 /0 到 /32 结尾。",
    "ranges": "地址范围",
    "rangesHelp": "你店铺或办公室的 Wi-Fi。最多 {max} 个。",
    "removeItem": "移除 {item}",
    "staff": "已登录的员工",
    "staffHelp": "排除在此浏览器中登录 Adminium 的任何人。仅在公开页面与本服务器使用同一地址时有效；使用自己地址的网站看不到登录状态，所以也请在上面添加你的 Wi-Fi。",
    "sub": "来自这些来源的访问绝不统计，也不保留任何相关内容，哪怕片刻。"
  },
  "loadFailed": "无法加载统计内容。请重试。",
  "measure": {
    "appScreens": {
      "name": "应用界面",
      "what": "你的应用客户端的界面，按名称记录。"
    },
    "campaign": {
      "name": "活动标签",
      "what": "你分享的链接上的 utm_ 标签。"
    },
    "clicks": {
      "name": "点击和外部链接",
      "what": "你标记为“统计点击”的按钮，以及指向其他网站的链接。"
    },
    "country": {
      "name": "国家/地区",
      "what": "根据访客的地址得出，随后丢弃该地址。未知的国家/地区按你最严格的区域计。"
    },
    "customer": {
      "name": "已登录客户看过的内容",
      "what": "在客户记录中显示为“最近查看”。"
    },
    "device": {
      "name": "设备、浏览器和系统",
      "what": "手机、平板或电脑；浏览器和系统的名称。"
    },
    "language": {
      "name": "语言",
      "what": "浏览器的首选语言。"
    },
    "measure": {
      "name": "屏幕、时长和滚动",
      "what": "屏幕宽度、在页面上的时长以及向下阅读的程度，按区间记录。"
    },
    "perVisitor": {
      "name": "按访客，跨多次访问",
      "what": "一位访客看过的页面，若其提交表单则与其关联。同意后设置 Cookie。"
    },
    "referrer": {
      "name": "完整来源地址",
      "what": "链接页面的地址，取其前两部分。网页邮箱和搜索只保留网站名称。"
    },
    "source": {
      "name": "来源网站",
      "what": "链接到这里的网站，以名称记录：Google、Instagram、一份新闻通讯。"
    },
    "views": {
      "name": "页面浏览量",
      "what": "每天每个被浏览的页面。已知的机器人不计入。"
    },
    "visitors": {
      "name": "不同访客（约数）",
      "what": "根据地址和浏览器每天估算，午夜即遗忘。从不存储。"
    }
  },
  "needsNotice": "请先设置隐私声明：访客必须能够读到统计了什么。",
  "notice": {
    "changed": "段落在此期间已更改。请重新复制。",
    "changedOn": "统计内容于 {date} 更改。",
    "copied": "已复制。该段落已标记为最新。",
    "copy": "复制段落",
    "copyFailed": "段落未复制。请重试。",
    "copyInto": "将新段落复制到你的隐私声明中。",
    "copyIntoAt": "将新段落复制到你的隐私声明中，地址：",
    "copyNote": "复制后段落即标记为最新。",
    "copyShort": "复制",
    "download": "下载为文本",
    "heading": "建议的隐私声明段落",
    "held": "段落的措辞仍在审核中。审核完成后会显示在这里。",
    "language": "语言",
    "lastCopied": "上次复制于 {date}。",
    "lastCopiedBy": "上次由 {name} 于 {date} 复制。",
    "neverCopied": "尚未复制。",
    "notAdvice": "仅作起点，并非法律建议。发布前请先阅读。",
    "notReady": "请先填写你的企业名称和隐私声明地址：段落需要说明由谁统计。",
    "stale": "你的隐私声明段落已过时。",
    "sub": "根据你的开关、位置和区域生成。"
  },
  "openNotice": "打开隐私声明",
  "part": {
    "asking": "询问与区域",
    "keeping": "保留",
    "leave": "排除",
    "notice": "隐私声明段落",
    "places": "位置",
    "presets": "预设",
    "what": "统计内容"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}：客户端",
    "forms": "表单",
    "pages": "落地页",
    "site": "你的网站 {name}"
  },
  "places": {
    "allBack": "全部恢复为服务器设置",
    "askingFor": "{place} 中 {measure} 的询问方式",
    "close": "关闭",
    "fromServer": "来自服务器",
    "give": "给它自己的设置",
    "giveOne": "给一个指标设置自己的值",
    "itsOwn": "自己的",
    "kindApp": "应用的客户端",
    "kindForms": "表单和调查",
    "kindPages": "在 Adminium 中制作的页面",
    "kindSite": "在 Adminium 中制作的网站",
    "leftOut": "已在“排除”中排除：这里不统计任何内容。",
    "onWith": "开启 · {asking}",
    "open": "打开",
    "own": "{count, plural, other {自己的设置 · # 处不同}}",
    "pick": "要设置自己的值的指标",
    "pickOne": "选择一个指标…",
    "same": "与服务器相同",
    "sameAsServer": "与服务器相同",
    "sub": "访客到达的地方。每个位置都跟随服务器设置，除非你给它自己的设置。之后添加的网站或应用跟随服务器设置。",
    "switchFor": "{place} 的 {measure}"
  },
  "preset": {
    "counts": {
      "name": "统计",
      "on": "页面浏览量、不同访客（约数）、来源网站、活动标签、国家/地区、设备、浏览器和系统、语言。",
      "sees": "没有横幅，没有 Cookie。页脚有一个用于拒绝的链接。"
    },
    "countsAsBefore": {
      "name": "统计（同以前）",
      "on": "页面浏览量，按页面和天。",
      "sees": "没有横幅，没有 Cookie。"
    },
    "custom": {
      "name": "自定义",
      "on": "你在“统计内容”中设置的任何内容。",
      "sees": "取决于你的设置。"
    },
    "everything": {
      "name": "全部",
      "on": "所有指标：上述统计、完整来源地址、小脚本、点击、应用界面、按访客，以及已登录客户看过的内容。",
      "sees": "带三个选项的横幅。仅在同意后设置 Cookie。"
    },
    "off": {
      "name": "关闭",
      "on": "无。",
      "sees": "没有横幅，没有 Cookie。"
    },
    "perVisitor": {
      "name": "按访客",
      "on": "页面浏览量，以及访客同意后其跨多次访问看过的页面。",
      "sees": "横幅先征求同意。仅在同意后设置 Cookie。"
    }
  },
  "presets": {
    "asksLess": "{name}（在欧盟以外征求较少）",
    "back": "返回{preset}",
    "customOn": "{preset}，另加 {count, plural, other {# 个指标}}。",
    "customUnused": "未使用。更改任一开关，此卡片会列出不同之处。",
    "everythingCaution": "需要先设置隐私声明。脚本、记住访客和客户相关内容会先征求同意。",
    "freshStart": "新服务器从这里开始",
    "heading": "预设",
    "kept": "沿用更新前的设置",
    "oldName": "即 0.3.95 中的“仅统计次数”",
    "plusLead": "{preset}，另加：",
    "saveNote": "保存之前不会有任何更改。",
    "sees": "访客看到",
    "sub": "预设会设置“统计内容”中的每个开关。更改任一开关，预设就会变为“自定义”，并列出不同之处。",
    "turnsOn": "开启"
  },
  "saveFailed": "统计内容未保存。请重试。",
  "saved": "已保存",
  "sentence": {
    "after": "之后",
    "audit": "将连同你的姓名、时间以及更改前后的内容记录到审计日志中。",
    "confirm": "确认",
    "copy": "复制句子",
    "everywhere": "在欧盟、欧洲经济区、英国和瑞士以外的所有地方",
    "floor": "欧盟、欧洲经济区、英国和瑞士的访客仍先征求同意，国家/地区未知的访客也一样。",
    "gpc": "Global Privacy Control 和 Do Not Track",
    "matches": "已匹配。可以确认。",
    "measure": "指标",
    "next": "下一步",
    "notYet": "尚未匹配。匹配之前无法确认。",
    "now": "现在",
    "placeLabel": "位置",
    "region": "适用于区域 {name}",
    "regionLabel": "区域",
    "server": "整个服务器",
    "step": "{at}/{all}",
    "subGpc": "排除 › Global Privacy Control 和 Do Not Track",
    "titleGpc": "不再把 Global Privacy Control 和 Do Not Track 视为拒绝？",
    "titleNone": "不先征求同意就统计{measure}？",
    "titleNotice": "告知访客（可拒绝）后统计{measure}？",
    "type": "输入此句以确认"
  },
  "strip": {
    "asksFirst": "{count} 个先征求同意",
    "counting": "统计：{preset}",
    "kept": "最长保留 {count, plural, other {# 个月}}",
    "label": "当前统计内容",
    "measures": "{count, plural, other {# 个指标}}",
    "places": "有自己设置的位置：{count}",
    "placesNone": "有自己设置的位置：无",
    "regions": "区域规则：{count}",
    "regionsNone": "区域规则：无",
    "stale": "隐私声明段落已过期"
  },
  "update": {
    "before": "此服务器仍然只统计以前统计的内容。",
    "choose": "选择要开启的内容",
    "dismiss": "关闭此卡片",
    "help": "这六项只做统计：没有 Cookie，也没有横幅。你的隐私声明必须列出它们；Tracking 会为你写好段落。同样是新的、且已关闭的：完整来源地址、小脚本的指标、点击、应用界面，以及已登录客户看过的内容。",
    "notNow": "暂不",
    "title": "有新的指标可用 — 在你开启之前保持关闭"
  },
  "what": {
    "alwaysAsks": "总是先征求同意",
    "askingFor": "{measure}的征求方式",
    "colAsking": "征求方式",
    "colKeeping": "保留",
    "colMeasure": "指标",
    "colSince": "开始于",
    "credit": "国家/地区表：DB-IP Lite，CC BY 4.0，",
    "detail90": "明细 90 天",
    "floorCustomer": "已知客户在任何地方都总是先征求同意",
    "floorStrict": "欧盟、欧洲经济区、英国和瑞士的访客仍先征求同意",
    "groupCount": "已开启 {on}/{all}",
    "heading": "统计内容",
    "keepingFor": "{measure}的保留期限",
    "lowered": "征求方式低于初始设置",
    "loweredBy": "由 {name} 于 {date} 降低",
    "noTable": "未读取国家/地区表：所有国家/地区均未知，因此每位访客都按你最严格的区域计。",
    "off": "关闭",
    "on": "开启",
    "onAtPlaces": "{count, plural, other {在 # 个位置开启}}",
    "readOnlyAsk": "如需更改，请联系负责隐私的人员。",
    "readOnlyLead": "你可以查看统计内容。",
    "saveNote": "降低征求方式需要你先输入一句话。",
    "scriptHint": "为此加载一个小脚本（约 3 KB）",
    "since": "自 {date}",
    "sinceNow": "现在",
    "sub": "按对访客的意义分组。每个指标都有自己的开关、征求方式和保留期限。",
    "tableMonth": "国家/地区表版本 {month}",
    "tableOld": "国家/地区表已超过一年。更新 Adminium 以获取较新的版本。"
  }
} as const;
