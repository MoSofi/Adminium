// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/xStatus.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "steps": "进度",
  "allSteps": "全部步骤",
  "state": {
    "done": "已完成",
    "now": "当前",
    "next": "尚未开始",
    "stopped": "到此结束"
  },
  "yes": "是",
  "no": "否",
  "more": "还有更多内容未在此显示。",
  "zone": "时间为商家当地时间（{zone}）。",
  "private": "任何拥有此链接的人都可以查看此页面。",
  "dead": {
    "title": "此链接已失效",
    "body": "它可能已到期，或已被新的链接取代。请向发送链接的商家索取新链接。"
  },
  "ask": {
    "thanks": "谢谢",
    "thanksBody": "您的答复已收到。",
    "answered": "此项已答复",
    "answeredBody": "以下面的答复为准。",
    "changed": "内容有变化",
    "changedBody": "尚未发送任何内容。请重新查看，并对现在显示的内容作出答复。",
    "newer": "有更新的版本",
    "newerBody": "您刚才看的版本已失效，由此版本取代。",
    "expired": "已失效",
    "expiredBody": "有效期已过。请向商家索取新的版本。",
    "gone": "已无需答复",
    "goneBody": "商家已将其撤回。您会收到新的版本或来电。",
    "call": "此金额请致电商家",
    "callBody": "较大金额由商家当面或电话确认。您的选择已保留。",
    "tries": "请稍候",
    "triesBody": "尝试次数过多。请十分钟后再试，或致电商家。",
    "offline": "没有网络连接",
    "offlineBody": "您的选择已保留。恢复连接后请再次发送：只计一次。",
    "added": "新增：{name}",
    "price": "{name}：{now}，原为 {before}",
    "reworded": "说明有变：{name}",
    "removed": "已移除：{name}",
    "changes": "变化内容",
    "picture": "{name} 的图片 {n}",
    "chosen": "已选",
    "tax": "含税 {amount}",
    "before": "您之前已同意 {before}。合计将为 {all}。",
    "valid": "有效期至 {day}。",
    "terms": "商家条款",
    "over": "此金额商家请您致电确认。",
    "declining": "您即将拒绝此处的全部内容。",
    "decline": "拒绝",
    "declineAll": "全部拒绝",
    "sending": "正在发送您的答复…",
    "every": "请对每一项选择“是”或“否”。",
    "still": "尚未选择：{names}",
    "close": "关闭",
    "ranOut": "已失效。请向商家索取新的版本。",
    "done": "此项已答复。",
    "how": {
      "link": "于 {at} 在此答复。",
      "phone": "于 {at} 电话记录。",
      "counter": "于 {at} 到店记录。",
      "message": "根据 {at} 的消息记录。"
    },
    "saidNone": "您拒绝了全部内容。",
    "saidSome": "您同意了 {all} 项中的 {yes} 项。",
    "yes": "您选择了“是”",
    "no": "您选择了“否”",
    "mind": "改变主意了？请尽快致电：工作可能已经开始。",
    "print": "打印",
    "apart": "只有同意全部内容时才会扣减“{name}”。其他情况请致电商家。"
  },
  "pay": {
    "due": "待付款",
    "go": "立即付款",
    "not": "目前无法在线付款。您可以直接向商家付款。"
  },
  "say": {
    "title": "联系",
    "about": "关于哪一项？",
    "call": "请给我打电话",
    "question": "提问",
    "count": "{n}/{max} 个字符。",
    "notAnswer": "这不是答复。您的选择已保留。",
    "send": "发送问题",
    "called": "商家已知道您希望接到电话。您仍可在此答复。",
    "calledPlain": "商家已知道您希望接到电话。",
    "asked": "您的问题已发送。",
    "offline": "未能发送。请检查网络连接后重试。"
  },
  "busy": {
    "title": "暂时无法显示此页面",
    "body": "您的链接仍然有效。请等待一分钟，然后重试。"
  }
} as const;
