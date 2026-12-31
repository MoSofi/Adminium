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
      "namesLeftBody": "在此连接结束前，未能从 {calendar} 日历中移除部分日程。请让 {person} 在该日历中删除它们。",
      "accessTitle": "请自行在 {provider} 结束访问权限",
      "accessBody": "{account} 的连接已在此处删除，但 {provider} 没有确认访问权限已结束。请在那里登录，打开已连接应用的列表并移除此应用。",
      "accessBodyAt": "{account} 的连接已在此处删除，但 {provider} 没有确认访问权限已结束。请在 {url} 登录并移除此应用。"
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
      "holdSetting": "需要先在您的记账服务中更改一项设置。记账页面会说明是哪一项。之后等待中的内容会自动发送。",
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
    },
    "refused": {
      "gone": "此内容已不在这里。请重新加载页面。",
      "closed": "此账簿在这里已关闭。请先重新打开。",
      "down": "目前无法访问记账服务。请过几分钟再试。",
      "busy": "正在发送或生成内容。请过一分钟再试。",
      "settings": "插件的设置还缺少内容：{settings}。请填写后再试。",
      "otherCompanyOpen": "这里还开着另一套账簿。请先关闭它。",
      "noAccount": "记账账户已断开连接。请在插件中重新连接。",
      "badDay": "这个日期在这里不能使用。请选择其他日期。",
      "beforeStart": "这里的账簿从{day}开始。请选择这一天或之后的日期。",
      "nameDiffers": "公司现在的名称与您看到的不同。请重新加载页面并再次确认。",
      "customerFields": "此文件需要您客户的以下信息：{fields}。请查看并同意这份清单，然后重新打开账簿。",
      "customerFieldsNone": "此文件不再需要您客户的任何信息。请重新加载页面，然后重新打开账簿。",
      "notByFile": "此账簿会发送到服务，因此没有文件可生成。",
      "monthNotOver": "{month}还没有结束。月份结束后才能生成文件。",
      "monthNotIn": "{apps} 尚未收集完{month}的最后几天。当地最后一天结束后会自动完成。请过一小时再试。",
      "openProblems": "{count, plural, other {{month}还有 # 条条目等待您处理：{numbers}。请先处理，或生成不含它们的文件。}}",
      "nothingToWrite": "{month}没有新内容可写入。能写入的已在文件中。",
      "noFileMade": "无法写入{month}的文件。没有丢失任何内容：所有条目都在等待，之前的文件也已保留。请检查插件的设置，然后再试。",
      "held": "发送目前已停止。请打开账簿查看原因，并先让发送继续。",
      "handedAlready": "此文件已标记为已交付。新内容会进入下一个文件。",
      "noAnswerYet": "{count, plural, other {还有 # 条条目没有收到记账服务的答复。请等待，或仍然关闭并自行到那里查看。}}",
      "noSuchAccount": "为“{line}”选择的科目不在您的账簿中。请选择其他科目。",
      "noTaxHere": "“{line}”不需要税码。请留空。",
      "noSuchTaxCode": "为“{line}”选择的税码不在您的账簿中。请选择其他税码。",
      "otherRate": "为“{line}”选择的税码税率不同。请选择税率相同的税码。",
      "noRate": "无法确定“{line}”的税率。请选择标明税率的税码。",
      "needsAnswer": "关于此开关还有一个问题未回答。请先回答，然后再打开。",
      "wentAlready": "从{day}起已有内容进入账簿，或已有人作出决定。因此第一天保持不变。没有更改任何内容。",
      "changed": "此内容在此期间已更改。请重新加载页面，再看一遍，然后决定。",
      "cardsWent": "礼品卡已按您之前的选择进入账簿，因此这个回答保持不变。换成其他回答，它们的税会缺失或重复计算。如果必须更改，请咨询您的税务顾问。",
      "notClosed": "只有所属月份在账簿中已结账的条目，才能记到其他日期。",
      "noReason": "请写明原因。",
      "noTestPayment": "此条目不是因测试付款而未计入的，因此没有可计入的内容。",
      "endsByItself": "原因消除后，此停止会自动结束。您无需操作。",
      "stuck": "此条目目前无法发送。请打开它，查看问题所在和处理办法。",
      "cannot": "此条目无法这样处理。请重新加载并再看一遍。",
      "goesByItself": "这里没有需要手动处理的内容。它会自动入账，或者正在等待您的同意。",
      "seenInComparison": "这是在应用中更改的，不是在记账服务中更改的。请打开该月的对比，在那里将其标为已查看。"
    },
    "stuck": {
      "noMatch": "尚未为“{line}”选择科目。请在“科目对应”中选择，之后 {number} 会继续。",
      "notMatched": "账簿中已没有 {number} 使用的某个科目或税码。请在“科目对应”中重新选择，之后 {number} 会继续。",
      "targetMissing": "{number} 所属的发票已不在账簿中。请在那里恢复发票并重新发送 {number}，或将其排除。",
      "refused": "记账服务没有接受 {number}。请在那里查找原因，然后重新发送。或在那里手动录入，并在这里排除。",
      "noNumber": "此内容没有编号，而账簿需要编号。请在应用中添加编号，然后发送。",
      "tooLong": "编号 {number} 对账簿来说太长。请在应用中缩短，或在那里手动录入，并在这里排除。",
      "zeroDay": "账簿不接受合计为零的一天。如有需要，请在那里手动录入 {number}，并在这里排除。",
      "baseMissing": "{number} 所属的条目不在账簿中。请先发送那一条，或将这一条也排除。",
      "rowTaken": "其中一部分已在另一条目中。请排除两者之一。",
      "changedSince": "{number} 在有人同意之后被更改。请再看一遍，然后发送。",
      "noAnswer": "记账服务一直没有答复是否接受了 {number}。请在那里查找。然后在这里说明它已存在，或让系统重新查找。",
      "notThere": "{number} 早于您在这里的第一天，并且在账簿中没有找到。系统不会创建它。请在那里手动录入，或将其排除。",
      "differs": "{number} 在账簿中的金额不同。请在那里更正，或在这里说明两者相同。",
      "twice": "{number} 在账簿中出现了两次。请在那里删除一条，然后让系统重新查找。",
      "void": "{number} 在账簿中已作废。请在那里恢复，或在这里排除。",
      "numberUsed": "编号 {number} 在账簿中属于其他内容。请更改其中一个，或在这里说明两者相同。",
      "notInFile": "文件无法写入 {number}。请在应用中修改，或手动录入并在这里排除。",
      "sums": "{number} 的金额对不上，因此没有发送。请在应用中检查明细和付款。",
      "planLimit": "您的记账服务套餐目前不允许更多条目，因此 {number} 未被接受。请在那里升级套餐或等到下个月，然后重新发送。或在那里手动录入，并在这里排除。"
    },
    "check": {
      "someOrders": "一个或多个订单",
      "orderTotal": "{orders}：订单各部分之和与总额不符。请在应用中更正，或将订单移出当天。",
      "orderPaid": "{orders}：应用记录的已付金额与付款之和不符。请检查付款，或将订单移出当天。",
      "refundTotal": "{orders}：退款中各部分的退回金额之和与实际退款金额不符。请在应用中更正，或将订单移出当天。",
      "orderState": "{orders}：应用没有向账簿说明该订单的状态。请更改状态，或将订单移出当天。",
      "orderRate": "{orders}：该订单有税额，但缺少税率。请在应用中填写税率，或将订单移出当天。",
      "currency": "{orders}：同一订单中有两种货币。请在应用中更正，或将订单移出当天。",
      "dayPayments": "{orders}：某笔付款计入了当天，但在订单中没有找到，或者相反。请检查订单的付款，或将订单移出当天。",
      "daySales": "{orders}：某笔销售计入了当天，但没有找到，或者相反。请检查订单，或将其移出当天。",
      "daySides": "{orders}：销售额与付款额的合计不一致。请检查订单，或将其移出当天。",
      "sample": "{orders}：这是示例数据或测试，绝不会进入账簿。请将其移出当天。",
      "invoiceLines": "{orders}：发票明细之和与发票金额不符。请在应用中更正，或将其排除。",
      "invoiceTotal": "{orders}：发票的净额与税额之和与总额不符。请在应用中更正，或将其排除。",
      "party": "{orders}：发票上没有客户。请在应用中添加客户，之后它会继续。如果客户已被移除，请将它发送到汇总联系人，或手动记入账簿并在此处将它设为不计入。",
      "customerRemoved": "{orders}：在它进入账簿之前，客户已在应用中被移除。它不会再自动发送。请将它发送到汇总联系人，或手动记入账簿并在此处将它设为不计入。",
      "creditCustomerRemoved": "{orders}：在这张贷项通知单进入账簿之前，客户已在应用中被移除。它不会再自动发送。请不带姓名发送，它会归到账簿中已有的发票。或手动记入并在此处将它设为不计入。"
    },
    "refund": {
      "unnamed": "{order}：退款中有 {sum} 属于未注明金额的部分，例如配送费或礼品卡，已记入这些部分。",
      "more": "{order}：实际退款比其注明的退回金额多 {sum}，已记入订单的其余部分。",
      "less": "{order}：实际退款比其注明的退回金额少 {sum}，各税率的金额已相应减少。"
    },
    "why": {
      "dayNotOver": "这一天还没有结束。结束后会自动进入账簿。",
      "nextDay": "会随下一天自动进入账簿。",
      "nextLook": "这一天仍在收集中。会自动发送。",
      "onItsWay": "正在发送到账簿。您无需操作。",
      "needsYes": "正在等待您同意。请查看，然后发送或排除。",
      "needsYou": "已卡住，需要您处理。请打开条目查看原因。",
      "closedMonth": "所属月份在账簿中已结账。请记到未结账月份的某一天，或将其排除。",
      "correctionsOff": "它在发送之后被更改，而更正功能已关闭。请打开更正功能。或者在账簿中手动改正，然后在这里说明已处理。",
      "rowGone": "它在账簿中，但在这里已被删除。如果有误，请在账簿中手动改正，然后在这里说明已处理。",
      "sample": "它在账簿中，但在这里算作示例数据。请在账簿中手动撤销，然后在这里说明已处理。",
      "tooOld": "时间太久，无法再收集。请手动录入账簿，然后在这里说明已处理。",
      "changed": "它在发送之后在这里被更改。请在账簿中手动改正，然后在这里说明已处理。",
      "changedSums": "它在发送之后在这里被更改。发送时为 {before}，现在为 {after}。请确认账簿中为 {after}，然后在这里说明已处理。",
      "leftOut": "有人把它排除了。如果应该入账，请把它放回去。如果不应该，请在这里说明已处理。",
      "testPayment": "它只有一笔测试付款，所以不在账簿中。如果是真实销售，请说明，它会随下一天一起入账。您可以撤回这一说明。如果只是试用，请在这里说明已处理。",
      "open": "账簿中有这一项，但销售额与付款额还不相等。",
      "incomplete": "这里缺少日期或币种。补上后，它会自动进入账簿。",
      "noOrder": "这笔付款没有注明订单，所以没人知道它是为了什么。请把它关联到对应的订单。或者手动录入账簿，然后在这里说明已处理。",
      "notSent": "这张发票从未发出。请发出它，或者从中移除这笔付款。",
      "otherCurrency": "它在账簿中的币种与这里不同。请在账簿中手动改正，然后在这里说明已处理。",
      "byHand": "您已手动改正账簿，但之后它在这里被更改。请比较两者，然后在这里再次说明已处理。",
      "byHandSums": "您已手动改正账簿，但之后它在这里被更改。发送时为 {before}，现在为 {after}。请确认账簿中为 {after}，然后在这里再次说明已处理。",
      "realSale": "它只有一笔测试付款。它在账簿中，是因为有人说这是真实销售。",
      "noWay": "这条礼品卡记录没有写明付款方式，因此没有发送。请手动记入账簿，然后在这里确认您已处理。",
      "beforeStart": "它的日期早于账簿的起始日，所以绝不会自动入账。如果这笔钱是后来才收到的，请改为实际收到的日期，它就会自动进入账簿。如果日期无误，请确认账簿中已有这一笔，然后在这里说明已处理。",
      "notAsThen": "账簿开始时它就在这里，之后被删除或更改了。如果有人用较晚的日期重新录入，账簿中可能会有两笔同样的钱。如有错误，请在账簿中手动改正，然后在这里说明已处理。",
      "notEntered": "这笔销售的款项没有全部录入应用。按照您的选择，这部分销售不在账簿中。",
      "cardsDiffer": "礼品卡的余额与账簿中的欠款不同，这里也没有其他行说明原因。请将礼品卡的历史记录与这些日期的条目进行比较，手动记入差额，然后在这里确认您已处理。"
    },
    "leftOut": {
      "gone": "在发送之前已在应用中撤销。无需处理。",
      "beforeStart": "早于您在这里的第一天。不会发送，因为这部分由您自行录入。",
      "opening": "这是您第一天的前一晚仍未结清的内容。仅供核对，绝不会发送。",
      "nothing": "全部合计为零。没有可发送的内容。",
      "less": "这是在您的第一天之前退还的。仅在这里保存，绝不会发送。",
      "nothingOpen": "您第一天的前一晚没有任何未结清的内容。无需处理。",
      "changed": "您已排除这一天，之后它的数字在这里被更改。请发送差额；如果账簿已经正确，请将其排除。",
      "changedSums": "您已排除这一天，之后它的数字在这里被更改。原来合计 {before}，其中税额 {taxBefore}；现在合计 {after}，其中税额 {taxAfter}。请发送差额；如果账簿已经正确，请将其排除。",
      "changedSplit": "您已排除这一天，之后它的数字在这里被更改。合计仍为 {after}，其中税额 {taxAfter}，但销售或付款方式的划分不同了。请发送差额；如果账簿已经正确，请将其排除。"
    },
    "line": {
      "atRate": "{line}（{rate}）",
      "sales": "销售",
      "delivery": "配送",
      "packs": "套餐",
      "memberships": "会员",
      "cards": "礼品卡",
      "open": "预付或未付款项",
      "tips": "小费",
      "rounding": "舍入差额",
      "over": "现金长短款",
      "cash": "现金",
      "card": "银行卡",
      "transfer": "银行转账",
      "online": "在线付款",
      "exempt": "免税销售",
      "reverseCharge": "反向征税",
      "cardsOther": "更正或终止的礼品卡"
    },
    "collectiveContact": "其他客户",
    "customer": {
      "name": "姓名",
      "email": "电子邮箱",
      "address": "地址",
      "taxNumber": "税号",
      "country": "国家/地区"
    },
    "proof": {
      "equal": "一致：账簿中有应用所记录的一切。",
      "equalSeen": "{count, plural, other {一致。其中 # 行是手动处理的。}}",
      "differs": "尚不一致。列表会说明缺少什么以及接下来会怎样。",
      "undated": "{count, plural, other {有 # 行没有日期，列在各月份旁边。}}",
      "undatedMore": "超过 {count} 行没有日期。其中最新的列在各月份旁边。",
      "cardsNotSent": "在 {app} 中售出的礼品卡不会发送：{month} {count} 张，共 {sum}。请手动记入账簿。",
      "cardsEqual": "礼品卡相符：账簿中的欠款与卡内余额相同。",
      "cardsDiffer": "礼品卡与账簿还不相符：相差 {sum}，涉及 {apps}。请将礼品卡的历史记录与这些日期的条目进行比较。",
      "cardsNotAll": "礼品卡与已发送的内容相符。但 {apps} 在日期未发送期间售出或使用了礼品卡：{sum}，请手动记入账簿。",
      "cardsWait": "礼品卡尚未比较：{apps} 的日期还没有核对过。"
    }
  },
  "dataKit": {
    "partFailed": "页面的这一部分无法加载。请重新加载页面后再试。"
  },
  "offline": {
    "name": "没有信号",
    "made": "记录于 {time}",
    "refused": "未被接受：{reason}",
    "old": "已是几天前的记录，因此不会自动发送。",
    "sending": "正在发送",
    "waits": "有信号后会自动发送",
    "sure": "从这部手机上移除？它不会被发送。",
    "takeOff": "移除",
    "keep": "保留",
    "tell": "告诉办公室",
    "sendOld": "仍然发送",
    "nothing": "这部手机上现在没有保存任何内容。",
    "nothingMore": "没有信号时，此页面无法在这里打开。",
    "memory": "没有信号时保存的内容会在关闭此页面后丢失。",
    "asOf": "服务器没有响应。您看到的是 {time} 的内容。",
    "newerWaits": "全部发送后即可打开此页面的新版本。",
    "newer": "此页面有新版本。",
    "openNewer": "打开",
    "count": "{count, plural, =0 {没有等待发送的内容} other {# 条记录等待发送}}",
    "countRefused": "{count, plural, other {# 条未被接受}}",
    "title": "等待发送"
  },
  "kept": {
    "away": "没有信号。此页面从您的手机打开，内容截至 {time}。",
    "back": "信号已恢复。",
    "whole": "打开完整的 Adminium",
    "refused": {
      "title": "请重新登录",
      "body": "这部手机上保存的内容已删除。未发送的记录仍在这里，用同一个人的账号登录后会发送。",
      "open": "登录"
    },
    "elsewhere": {
      "title": "此页面需要网络连接",
      "body": "现在没有信号。这部手机上保存的内容无需信号也能打开。",
      "open": "打开已保存的内容"
    },
    "noAnswer": "没有信号，您的手机上也没有保存这项内容。",
    "stranded": {
      "title": "有些记录无法再发送",
      "body": "这台设备上有 {count, plural, other {# 条记录}}来自已不在您菜单中的页面。它们不会再被发送，退出登录时会删除。"
    }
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
