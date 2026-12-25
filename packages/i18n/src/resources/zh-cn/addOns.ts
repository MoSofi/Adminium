// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "尚未安装此 Add-on",
    "body": "您打开的页面属于某个 Add-on，但该 Add-on 未安装在此服务器上，或已被关闭。管理员可以在管理后台中安装它。"
  },
  "unknown": {
    "title": "页面不存在",
    "body": "此 Add-on 已安装，但在该地址下没有页面。"
  },
  "retry": "重试",
  "noBundle": {
    "title": "无法加载此页面",
    "body": "该 Add-on 声明了此页面，却没有附带它指向的文件。重新安装或升级到更新的版本即可解决。"
  },
  "failed": {
    "title": "无法加载此页面",
    "body": "无法获取该 Add-on 的代码，或其内容与安装时记录的指纹不符。其中的代码未被执行。"
  },
  "refused": {
    "body": "页面代码已加载，但服务器拒绝了它的一个请求：{reason}"
  },
  "crashed": {
    "body": "页面代码已加载，但因出错而停止：{reason}"
  },
  "listFailed": {
    "body": "无法读取已安装的 Add-on 列表，因此无法确定此页面应加载哪个文件。"
  },
  "tooOld": {
    "title": "此页面需要更新版本的 Adminium",
    "body": "此附加组件的页面是为比当前更新的 Adminium 版本构建的。更新 Adminium 后即可打开；页面中的任何内容都未运行。"
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} 连接了一个账户",
      "connectedBody": "{person} 现已以 {account} 连接到 {provider}。",
      "refusedTitle": "{provider} 拒绝了此服务器的应用",
      "refusedBody": "请检查为 {provider} 保存的客户端 ID 和密钥。无需任何人重新连接：应用被接受后，连接会自动恢复。",
      "clashTitle": "{person} 的日历有冲突",
      "clashBody": "{person} 日历中的忙碌时间现在与一项预约重叠。打开该预约以改期或保留。",
      "staleTitle": "已移除 {person} 的忙碌时间",
      "staleBody": "{person} 已 7 天未重新连接，因此其日历不再占用时间。",
      "removedTitle": "{person} 删除了日历 {calendar}",
      "removedBody": "该日历在一周内被删除两次，因此预约不再写入 {person} 的日历，直到其重新开启。",
      "remadeTitle": "已重新创建日历 {calendar}",
      "remadeBody": "该日历已从 {person} 的账户中删除，因此已连同即将到来的预约重新创建。",
      "silentTitle": "{person} 日历的更改到达延迟",
      "silentBody": "即时更新已停止，更改将随定期检查到达，大约在 12 分钟内。",
      "secretEndingTitle": "{provider} 客户端密钥将于 {date} 到期",
      "secretEndingBody": "请在此日期前创建新的客户端密钥并粘贴到设置指南中，否则所有 {provider} 连接都会停止。无需任何人重新连接。",
      "unreadableTitle": "{person} 的一个日历已无法读取",
      "unreadableBody": "该日历已被删除或不再共享，因此已从计为忙碌的日历中移除，不再占用 {person} 的时段。其他日历仍会占用。",
      "namesLeftTitle": "{person} 的日历可能仍显示客户姓名",
      "namesLeftBody": "在此连接结束前，未能从 {calendar} 日历中移除部分日程。请让 {person} 在该日历中删除它们。"
    }
  },
  "answers": {
    "refused": {
      "title": "有一条记录无法根据 {addOn} 更新",
      "body": "{table}，记录 {row}：数据库拒绝了 {addOn} 报告的内容。{addOn} 本身的数据是最新的。审计日志列出了所有受影响的记录。",
      "bodyReason": "{table}，记录 {row}：{reason} {addOn} 本身的数据是最新的。审计日志列出了所有受影响的记录。"
    }
  },
  "books": {
    "notice": {
      "holdTitle": "目前没有内容发送到 {company}",
      "holdSignIn": "需要有人重新登录记账服务。等待中的内容会保留，之后自动发送。",
      "holdSetup": "记账服务拒绝了此服务器的应用。请检查设置指南中的客户端 ID 和密钥。",
      "holdPermission": "该登录在您的账簿中不再拥有所需权限。请在那里重新授予，或使用其他账户登录。",
      "holdCompany": "当前登录的账户无法访问这家公司。请用可以访问的账户登录。不会向其他公司发送任何内容。",
      "holdSwitchedOff": "记账插件已关闭。等待中的内容会保留，直到重新开启。",
      "holdCopied": "这看起来是已连接服务器的副本。两者中只有一个可以发送。请打开账簿并指明是哪一个。",
      "holdRestored": "已恢复备份。再次发送之前，请先检查等待中的内容。",
      "holdAway": "此服务器停止运行超过一天，而且无法查明这段时间向您的账簿发送了什么。请先在账簿中核对，再确认此服务器是否可以继续。",
      "holdOther": "此服务器曾停止运行，而在此期间有内容以它的名义发送：{number} 已在您的账簿中，但此服务器对此毫无记录。它可能是一个旧副本。两者中只有一个可以发送。请打开账簿并指明是哪一个。",
      "holdStopped": "账簿中的金额与发送的不同。在您查看之前，一切都会等待。",
      "holdPaused": "发送已被手动暂停。有人重新开启后会继续。",
      "slowTitle": "{company} 已有六小时没有接收任何内容",
      "slowBody": "记账服务繁忙或无法访问。等待中的内容会保留并自动发送。不会重复发送。",
      "slowGapBody": "此服务器停止运行超过一天，目前无法查明这段时间向您的账簿发送了什么。在查明之前不会发送任何内容。如果一天内仍无法查明，将会询问您。",
      "slowAppTitle": "部分用于记账的记录无法读取",
      "slowAppBody": "六小时以来，未能收集到属于 {company} 的全部内容。每十分钟会重试一次。请检查数据库连接。",
      "needsTitle": "{count, plural, other {有 # 条记账条目需要您处理}}",
      "needsBody": "它们尚未发送到 {company}。请打开账簿查看原因和处理办法。",
      "unsureTitle": "{count, plural, other {有 # 条记账条目尚无答复}}",
      "unsureBody": "已等待数小时。我们会继续在 {company} 中查找，不会重复发送。您暂时无需操作。",
      "changedTitle": "{count, plural, other {账簿中有 # 条条目已不一致}}",
      "changedBody": "它们在 {company} 中被更改、作废、删除或重复，或发送后在此处被更改。我们不会更改那里的任何内容。",
      "asksTitle": "账簿正在等待您的回答",
      "asksBody": "{company} 的一个开关已打开，但有一个相关问题尚未回答。在回答之前，不会发送其中任何内容。",
      "personTitle": "现在由另一个账户登录 {company}",
      "personBody": "已连接 {account}，取代之前的账户。如果您不认识它，请在插件中断开连接。",
      "lookTitle": "发送到 {company} 的内容已有数天未核对",
      "lookBody": "我们每晚都会查看已发送的内容在那边是否保持不变。这项检查已连续三天失败，因此更改、删除或重复将不会被发现。",
      "clockTitle": "没有内容发送到 {company}：此服务器的时钟不准",
      "clockBody": "此服务器与其数据库的时钟相差超过两分钟。发送会等到两者一致，以免任何内容被发送两次。"
    }
  },
  "dataKit": {
    "partFailed": "页面的这一部分无法加载。请重新加载页面后再试。"
  },
  "rowsLeft": {
    "title": "{name} 有未完成的事项",
    "body": "未得到其答复就已保存的行仍在等待，Adminium 不再自动询问：{rows}。请打开“附加组件”页面查看，并处理或关闭它们。"
  },
  "ruleStops": {
    "title": "无法就 {table} 询问 {name}",
    "switchedOff": "它对保存 {table} 的应用已关闭。在那里保存的行正在等待：{rows}。为该应用开启它，这些行就会得到处理；也可以在“附加组件”页面关闭这些行。",
    "notConnected": "它不再与保存 {table} 的应用相连。在那里保存的行正在等待：{rows}。重新连接后，这些行就会得到处理；也可以在“附加组件”页面关闭这些行。",
    "ruleOff": "它在 {table} 上的规则已关闭。此前在那里保存的行正在等待：{rows}。开启该规则，这些行就会得到处理；也可以在“附加组件”页面关闭这些行。",
    "invalid": "它在 {table} 上的规则引用了附加组件没有的内容。在那里保存的行正在等待：{rows}。更新应用或附加组件，或修改规则，这些行就会得到处理。也可以在“附加组件”页面关闭这些行。"
  }
} as const;
