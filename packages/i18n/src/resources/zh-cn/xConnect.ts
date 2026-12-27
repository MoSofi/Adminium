// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/xConnect.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "sentBy": "由 {business} 的 {name} 发送。您无需账户。",
  "yourAccount": "日历",
  "titleReconnect": "将您的日历重新连接到 {business}",
  "title": "将您的日历连接到 {business}",
  "titleReconnectBy": "{sender} 请您将日历重新连接到 {business}",
  "titleBy": "{sender} 请您将日历连接到 {business}",
  "hi": "{name}，您好：",
  "willHeading": "它会做什么、不会做什么",
  "will1": "您在 {business} 的预约会显示在您 {account} 账户中名为 {calendar} 的日历里，预约变更时会随之移动或移除。",
  "will2": "您在自己的日历中忙碌时，就无法被预约。前台只看到灰色的“忙碌”块，绝不会看到具体内容。",
  "will3": "只读取“忙碌”，绝不读取事件名称。",
  "button": "使用 {provider} 连接",
  "signInOne": "{provider} 会请您在其自己的页面上登录。{business} 绝不会看到您的密码。",
  "signInMany": "{providers} 会请您在其自己的页面上登录。{business} 绝不会看到您的密码。",
  "or": " 或 ",
  "worksOnce": "此链接可使用一次。",
  "linkFor": "此链接供 {address} 使用，可使用一次。",
  "theProvider": "服务提供商",
  "whoSent": "发送者",
  "tryAgain": "重试",
  "nothingTitle": "未连接任何内容",
  "doneTitle": "完成：您在 {business} 的预约将显示在名为 {calendar} 的日历中。",
  "doneClose": "您可以关闭此页面。",
  "doneAs": "已连接为 {address}。您可以关闭此页面。",
  "doneDiffers": "这不是 {business} 记录的您的地址，因此已通知他们。如果账户有误，请向 {who} 索取新链接。",
  "doneLater": "如需以后断开连接，请联系 {who}，或在您的 {provider} 账户中移除 {business} 的访问权限。",
  "deniedBody": "您未在 {provider} 的页面上允许访问，因此您的日历未更改，{business} 也无法查看。",
  "partialTitle": "有一个复选框未勾选",
  "partialBody": "{business} 需要 {provider} 页面上的所有复选框，否则预约或忙碌时间会悄然缺失。未连接任何内容。",
  "differentTitle": "这是另一个账户",
  "differentBody": "此链接用于重新连接您之前使用的账户。请使用该账户登录，或向 {who} 索取新链接。",
  "otherTitle": "您已通过其他方式连接",
  "otherBody": "您已连接了一个日历。请先让 {who} 断开它。",
  "adminTitle": "您的 Microsoft 365 管理员需要先批准此应用",
  "adminBody": "您的组织不允许个人自行批准日历访问权限。未连接任何内容。",
  "adminWhat": "请管理员打开 Microsoft Entra，前往 App registrations → 此应用 → API permissions，然后点击“Grant admin consent”。之后请重新打开此链接。",
  "setupTitle": "暂时无法连接",
  "setupBody": "{business} 还需要完成设置。您这边没有问题，无需进行任何操作。请让 {who} 检查设置。",
  "theBusiness": "该商家",
  "cannotTitle": "无法在此连接",
  "cannotBody": "此地址无法从互联网访问，因此 {provider} 无法将您送回此处。",
  "deadTitle": "此链接已失效",
  "deadBody": "它可能已被使用或已超过 7 天。没有任何更改。请向发送者索取新链接。",
  "nothingBody": "无法完成此次登录，您的日历未更改。请在此页面重试。",
  "back": "返回 Adminium",
  "books": {
    "title": "连接 {business} 的账簿",
    "titleReconnect": "重新登录 {business} 的账簿",
    "titleBy": "{sender} 请您连接 {business} 的账簿",
    "titleReconnectBy": "{sender} 请您重新登录 {business} 的账簿",
    "will1": "{business} 的发票和每日营业额可以发送到您的 {account} 账户。在 {business} 有人开启之前，不会发送任何内容。",
    "will2": "只会添加新条目。您账簿中已有的内容不会被更改或删除。",
    "will3": "会读取您的公司、科目和税率，并按编号查找条目。",
    "doneTitle": "完成：{business} 已连接到 {provider}。",
    "doneNext": "请返回 {business} 并选择公司。在此之前不会发送任何内容。",
    "denied": "您没有在 {provider} 的页面上允许访问，因此未建立连接，您的账簿没有变化。",
    "partial": "{business} 需要勾选 {provider} 页面上的所有选项，否则条目会在无人察觉的情况下缺失。未建立连接。",
    "other": "这里已连接了另一个账户。请让{who}先断开它。",
    "nothing": "登录未能完成，因此未建立连接。请在此页面重试。",
    "titleOwn": "连接您的账簿",
    "titleReconnectOwn": "重新登录您的账簿",
    "will1Own": "您的发票和每日营业额可以发送到您的 {account} 账户。在您于 Adminium 中开启之前，不会发送任何内容。",
    "doneTitleOwn": "完成：您的账簿已连接到 {provider}。",
    "setupTitle": "{provider} 没有接受此服务器的密钥",
    "setupBody": "此处保存的客户端 ID 或密钥有误或已过期。您的登录没有问题。请在指南中输入新的密钥，然后重新登录。",
    "openGuide": "打开指南"
  }
} as const;
