// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/analytics.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "visitors": {
    "about": "约",
    "breakdown": {
      "appScreens": {
        "sub": "你的应用客户端的界面",
        "title": "应用界面"
      },
      "browser": {
        "sub": "按浏览器统计的浏览量",
        "title": "浏览器"
      },
      "clicks": {
        "sub": "你统计的按钮和链接，按你给每个起的名称",
        "title": "点击"
      },
      "country": {
        "sub": "浏览量 · 根据地址判断，从不保存",
        "title": "国家/地区"
      },
      "device": {
        "sub": "按设备类型统计的浏览量",
        "title": "设备"
      },
      "joiner": "、",
      "language": {
        "sub": "按浏览器语言统计的浏览量",
        "title": "语言"
      },
      "none": "此期间尚未统计到任何内容。",
      "os": {
        "sub": "按操作系统统计的浏览量",
        "title": "系统"
      },
      "outlinks": {
        "sub": "统计链接的点击，按其指向的网站",
        "title": "指向其他网站的链接"
      },
      "referrer": {
        "sub": "按来源页面统计的浏览量",
        "title": "完整来源地址"
      },
      "scroll": {
        "sub": "按页面滚动深度统计的浏览量",
        "title": "滚动深度"
      },
      "time": {
        "sub": "按页面打开时长统计的浏览量",
        "title": "页面停留时间"
      },
      "width": {
        "sub": "按屏幕宽度统计的浏览量",
        "title": "屏幕宽度"
      }
    },
    "campaigns": {
      "apart": "每个标签单独统计：活动从不与来源对应。",
      "none": "此期间没有地址带有 utm_ 标签。",
      "sub": "来自地址中的 utm_ 标签",
      "tag": "标签",
      "title": "推广活动",
      "value": "值"
    },
    "card": {
      "downloadCsv": "下载 CSV",
      "more": "{name}：更多"
    },
    "col": {
      "day": "日期",
      "views": "浏览量"
    },
    "counted": {
      "joiner": "、",
      "line": "统计内容：{list}。",
      "none": "没有统计任何内容。",
      "seeInTracking": "在“跟踪”中查看",
      "see": "查看统计内容",
      "hide": "隐藏统计内容"
    },
    "delta": {
      "new": "新"
    },
    "desktop": {
      "body": "Adminium Desktop 只在这台电脑上运行，外部无人能访问，因此不会统计任何内容。把你的应用放到服务器上即可统计访客。你的看板和数据照常可用。",
      "link": "如何迁移到服务器",
      "title": "这台电脑不提供公开页面"
    },
    "device": {
      "desktop": "电脑",
      "mobile": "手机",
      "other": "其他",
      "tablet": "平板"
    },
    "empty": "此期间尚未统计到任何内容。第一次访问后一分钟内会显示在这里。",
    "estimate": {
      "body": "每天的不同访客在不记住任何人的情况下统计，因此每天的数字约有 3% 的误差。较长的期间会把各天相加：在两天里都来过的人会算两次。",
      "button": "为什么是估算",
      "title": "估算值"
    },
    "failed": {
      "body": "读取统计数据时出错。请稍后再试。",
      "retry": "重试",
      "title": "无法读取访问数据"
    },
    "few": "少量",
    "fewFoot": "“少量”表示少于 3 次浏览：小数字从不精确显示。",
    "fewTitle": "少于 3",
    "forms": {
      "none": "此期间没有打开任何表单。",
      "sub": "打开 / 提交",
      "title": "表单"
    },
    "funnels": {
      "body": "从落地页到提交表单或下单的各个步骤，请在 Pages 附加组件中查看。",
      "link": "Pages 附加组件中的漏斗 →",
      "linkRtl": "Pages 附加组件中的漏斗 ←",
      "title": "漏斗"
    },
    "legend": {
      "opened": "打开",
      "sent": "提交",
      "views": "浏览量",
      "visitors": "访客（约）"
    },
    "loading": "正在读取访问数据…",
    "measure": {
      "appScreens": "应用界面",
      "campaign": "推广活动",
      "clicks": "点击",
      "country": "国家/地区",
      "customer": "已登录客户",
      "device": "设备",
      "language": "语言",
      "measure": "屏幕、时长和滚动",
      "perVisitor": "回访访客",
      "referrer": "完整来源地址",
      "source": "来源",
      "views": "浏览量",
      "visitors": "访客"
    },
    "noReach": {
      "body": "这台服务器没有访客可以打开的公开地址，因此不会统计任何内容。一旦有了公开地址，访问会在一分钟内显示在这里。",
      "check": "访客能访问你的公开页面吗？",
      "title": "访客暂时无法访问这台服务器"
    },
    "off": {
      "ask": "统计已关闭。请让负责隐私的人开启它。",
      "body": "不会统计打开你公开页面的人的任何信息。开启统计后即可在这里看到访问。",
      "title": "统计已关闭",
      "turnOn": "在“跟踪”中开启"
    },
    "overTime": {
      "aria": "每日浏览量和访客，{from} 至 {to}：{views} 次浏览，约 {visitors} 位访客。",
      "showTable": "以表格显示",
      "sub": "每日 · 虚线为估算值",
      "title": "浏览量和访客趋势"
    },
    "pages": {
      "none": "此期间没有打开任何页面。",
      "sub": "落地页和网站页面 · 浏览量",
      "title": "热门页面"
    },
    "products": {
      "aria": "每日浏览量，{from} 至 {to}",
      "none": "此期间没有人浏览。",
      "perDay": "每日浏览量",
      "sub": "你的应用客户端上的浏览量",
      "title": "热门：{label}",
      "titleMany": "浏览最多的条目"
    },
    "scroll": {
      "all": "滚动到底",
      "between": "{from}–{to}%"
    },
    "section": {
      "breakdowns": "细分",
      "from": "他们从哪里来",
      "look": "他们看了什么"
    },
    "since": {
      "body": "{day} 之前未统计 · 无对比：统计从 {day} 开始。",
      "chip": "自 {day} 起",
      "lead": "自 {day} 起。"
    },
    "sourceKind": {
      "email": "邮件",
      "search": "搜索",
      "social": "社交"
    },
    "sources": {
      "foot": "来源是按网络估算的：有多个服务器进程时，少数访问会被算作直接访问。",
      "none": "此期间没有统计到来源。",
      "sub": "按来源网站统计的浏览量",
      "title": "来源"
    },
    "tile": {
      "counted": "{label}：浏览量",
      "countedHow": "当某个应用统计其条目（例如商品）被浏览的次数时，会显示在这里：应用会在其应用文件中把它们标记为需统计。",
      "countedMany": "你的应用中的浏览量",
      "countedNone": "商品浏览量",
      "formsSent": "已提交表单",
      "views": "浏览量",
      "visitors": "访客",
      "vsPrior": "上一期间为 {value}",
      "vsPriorAbout": "上一期间约为 {value}",
      "vsYear": "去年同期为 {value}",
      "vsYearAbout": "去年同期约为 {value}"
    },
    "time": {
      "m1to3": "1 到 3 分钟",
      "m3to10": "3 到 10 分钟",
      "over10m": "超过 10 分钟",
      "s10to30": "10 到 30 秒",
      "s30to1m": "30 秒到 1 分钟",
      "under10s": "少于 10 秒"
    },
    "value": {
      "direct": "直接访问",
      "none": "未提供",
      "other": "（其他）",
      "unknown": "未知"
    },
    "where": {
      "everywhere": "所有公开位置",
      "label": "位置",
      "landing": "落地页",
      "site": "你的网站 · {site}",
      "siteUnnamed": "你的网站",
      "unknownCountry": "私有或未知地址"
    },
    "width": {
      "between": "{from}–{to} px",
      "over": "{px} px 及以上",
      "under": "小于 {px} px"
    }
  }
} as const;
