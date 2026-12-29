// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "待付余额",
    "paid": "已付",
    "paidInFull": "已全额付清",
    "copyLink": "复制付款链接",
    "emailLink": "通过电子邮件发送付款链接",
    "record": "记录一笔付款",
    "revoke": "撤销",
    "test": "测试",
    "refunded": "已退款",
    "linkLine": "付款链接创建于 {made} · 有效期至 {until}",
    "waitingWith": "通过 {way} 的付款开始于 {date} · 等待银行确认",
    "waitingPlain": "一笔在线付款开始于 {date} · 等待银行确认",
    "recordedBy": "由 {name} 记录",
    "online": "在线付款（{service}）",
    "listLabel": "此记录的付款",
    "notice": {
      "draft": "请先发送发票。只有已发送的发票才能记录付款。",
      "private": "客户无法访问此服务器，因此付款链接已关闭。您仍可以记录付款。",
      "noAddress": "此服务器还没有公开地址，因此付款链接已关闭。请在“发件人”中将其设为“邮件链接中的地址”。您仍可以记录付款。",
      "update": "此发票表需要其应用的更新才能接受在线付款。",
      "voided": "此发票已作废，无法收款。",
      "noCurrency": "此记录没有币种，因此无法记录付款。",
      "unclear": "此记录的金额在其币种中不精确，因此无法记录付款。",
      "notPayable": "此记录目前无法接受付款。"
    },
    "by": {
      "bank-transfer": "通过银行转账",
      "cash": "现金",
      "card": "通过我们自己的刷卡终端",
      "cheque": "通过支票",
      "other": "其他方式",
      "online": "在线"
    },
    "toast": {
      "copied": "已复制付款链接。",
      "replaced": "新的付款链接已替换 {date} 创建的链接。",
      "revoked": "已撤销付款链接。旧地址不再有效。",
      "recorded": "已记录 {amount} 的付款。",
      "copyFailed": "付款链接已创建，但此浏览器未能复制：{url}",
      "failed": "操作未成功：{message}",
      "emailed": "付款链接正在发送至 {to}。",
      "refundRequested": "已申请退款 {amount}。",
      "refundFailed": "退款 {amount} 失败：{reason}"
    },
    "moreFor": "{ref} 的更多操作",
    "menu": {
      "refund": "退款…"
    },
    "why": {
      "pending": "这笔付款仍在等待银行处理。",
      "full": "这笔付款已全额退款。",
      "offline": "这种付款方式无法在线退款。请自行向客户退款。",
      "disputed": "这笔付款有争议。请先在 {service} 控制台中答复争议。",
      "notTaken": "这笔付款没有扣到钱。"
    },
    "disputed": "有争议",
    "disputeLine": "有争议 — 请在 {service} 控制台中答复",
    "disputeNote": "如果争议败诉，款项会退还给客户。发票不会因此自动更改。",
    "disputeClosed": "争议已结束。结果请在 {service} 控制台中查看。",
    "needsLook": "需要查看",
    "demoService": "演示服务",
    "refund": {
      "dispute": "争议败诉 — {amount} 已退回给客户",
      "provider": "在 {service} 控制台中退款 {amount}",
      "staff": "在 Adminium 中退款 {amount}",
      "member": "会员撤回：退款 {amount}",
      "done": "已完成",
      "waitingCustomer": "等待客户操作",
      "failed": "失败",
      "failedNext": "请联系客户，并记录你们商定的结果。",
      "unanswered": "没有答复",
      "unansweredNext": "支付服务一直没有答复，因此退款可能已经完成。请先在那里查看。",
      "cancelled": "已取消：未退还任何款项",
      "requested": "已申请",
      "written": "退款 {amount}",
      "disputeWon": "争议胜诉 — {amount} 已退回",
      "undone": "已撤销",
      "by": "操作人：{person}"
    },
    "partlyRefunded": "部分退款",
    "disputeWon": "争议已胜诉。",
    "disputeLost": "争议已败诉。{amount} 已退回给客户。",
    "disputeLostPlain": "争议已败诉。款项已退回给客户。"
  },
  "record": {
    "title": "记录一笔付款",
    "amount": "金额",
    "way": "付款方式",
    "wayPh": "选择付款方式",
    "ways": {
      "bank-transfer": "银行转账",
      "cash": "现金",
      "card": "我们自己的刷卡终端",
      "cheque": "支票",
      "other": "其他",
      "till-receipt": "收银小票"
    },
    "date": "日期",
    "note": "备注",
    "notePh": "可选",
    "approval": "授权码",
    "approvalHelp": "最多 12 个字母和数字。",
    "approvalErr": "只能使用字母和数字，最多 12 个。",
    "last4": "卡号后四位",
    "last4Err": "只输入卡号后四位。",
    "receipt": "小票编号",
    "receiptErr": "请输入收银小票上的编号。",
    "cardNumber": "这看起来像完整的卡号。请勿在此填写卡号。",
    "amountErr": "请输入大于零的金额。",
    "overDue": "这超过了待付的 {amount}。",
    "dateErr": "付款日期不能在未来。",
    "pendingWarn": "有一笔在线付款正在等待银行确认。再记录一笔可能会重复收款。",
    "cancel": "取消",
    "submit": "记录付款",
    "close": "关闭",
    "failed": "付款未记录：{message}"
  },
  "notice": {
    "landed": {
      "title": "已收到付款",
      "body": "{label} 的 {amount}",
      "bodyWith": "{label} 的 {amount}，通过 {paidWith}"
    },
    "look": {
      "title": "有一笔付款需要查看",
      "titleTest": "有一笔测试付款需要查看",
      "notRecorded": "已在 {provider} 付款，未记录：{label}",
      "notYet": "已在 {provider} 付款，尚未记录：{label}",
      "amount": "已在 {provider} 付款，但金额与要求不符：{label}",
      "voided": "作废后在 {provider} 付款：{label}",
      "mode": "在 {provider} 以另一种模式付款，未被认可：{label}",
      "twice": "在 {provider} 付款了两次：{label}",
      "missing": "已记录的付款已不存在：{label}",
      "refundOwed": "{label} 有 {amount} 待退还，且不会自动退款。请退款，或通过其他方式支付。",
      "refundOwedTest": "{label} 的 {amount} 退款未能完成。这是一笔测试付款，无需退还任何款项。",
      "refundedThere": "已在 {provider} 控制台中退款：{label} 的 {amount}。已记录。",
      "refundOwedByHand": "{label} 有 {amount} 须退还。这笔钱不是在线支付的：请自行退还。",
      "refundLimitTitle": "有一笔退款没有发出",
      "refundLimit": "{label} 的退款 {amount} 没有发出。在线支付了 {paid}，其中 {gone} 已经以人工或其他方式退还。最多还可以退 {fits}。请退还这笔金额，或标记为已检查。",
      "refundLimitNone": "{label} 的退款 {amount} 没有发出。在线支付了 {paid}，其中 {gone} 已经以人工或其他方式退还。不能再退更多。请查看客户是否已收到款项，并标记为已检查。",
      "refundLook": "{label} 已取消，之后又被更改或已删除。其中 {amount} 为在线支付，尚未退还。请查看是否仍需退款：请退款，或将该付款标记为已检查。",
      "refundUnanswered": "已向 {provider} 请求为 {label} 退款 {amount}，但没有收到答复。退款可能已经完成。请先在那里查看：如果客户已收到款项，请将该付款标记为已检查；如果没有，请退款。",
      "refundOwedBy": "{label} 有 {amount} 须在 {date} 前退还，且不会自动退款。请退款，或通过其他方式支付。",
      "owedDisputed": "{label} 有 {amount} 待退还。该付款存在争议：请勿以其他方式支付。请答复争议：如果胜诉，Adminium 会自动退款。或者在 {provider} 接受争议：银行将退还款项，您无需再退。",
      "owedDisputedBy": "{label} 有 {amount} 须在 {date} 前退还。该付款存在争议：请勿以其他方式支付。请答复争议：如果胜诉，Adminium 会自动退款。或者在 {provider} 接受争议：银行将退还款项，您无需再退。",
      "owedDisputedTest": "{label} 的 {amount} 退款正在等待争议裁定。这是一笔测试付款，无需退还任何款项。",
      "owedThenDisputed": "{label} 有 {amount} 待退还，且该付款存在争议。争议未结束前，请勿以其他方式支付。如果胜诉，您会再次收到通知。如果败诉，银行将退还款项，您无需再退。",
      "owedDueTitle": "有一笔退款即将到期",
      "owedDue": "{label} 的 {amount} 须在 {date} 前退还，而该付款仍有争议。请勿以其他方式支付：请答复争议，或在 {provider} 接受争议，由银行退还款项。",
      "owedLongTitle": "有一项争议仍未结束",
      "owedLong": "{label} 仍有 {amount} 待退还，其争议已持续 {days} 天。请在 {provider} 查看进展。如果已胜诉，请在那里退款。如果已败诉，银行已退还款项，您无需再退。",
      "paidTwiceTitle": "有一笔退款可能支付了两次",
      "paidTwice": "{label} 的 {amount} 退款已被标记为已检查，之后争议败诉：银行又向客户退还了 {back}。如果您已通过其他方式退款，则两笔都已支付。请让客户退回其中一笔。",
      "paidTwiceTest": "{label} 的 {amount} 退款已被标记为已检查，之后争议败诉。这是一笔测试付款，没有支付任何款项。"
    },
    "key": {
      "title": "{provider} 拒绝了密钥",
      "body": "在保存可用的密钥之前，付款已暂停。"
    },
    "webhook": {
      "title": "{provider} 的 webhook 没有消息",
      "body": "自 {date} 起没有事件。将通过查询找到付款，速度较慢。",
      "bodyNever": "尚未收到任何正式事件。将通过查询找到付款，速度较慢。"
    },
    "reads": {
      "title": "Adminium 向 {provider} 查询的频率降低",
      "body": "本月 {provider} 允许的查询次数已用掉一半。"
    },
    "keysRemoved": {
      "title": "{provider} 的密钥已删除",
      "body": "由 {by} 删除。在保存新密钥之前，不会通过 {provider} 开始任何付款。"
    },
    "redirect": {
      "account": "某个付款密钥现在属于另一个账户",
      "bank": "银行转账的银行信息已更改",
      "payAddress": "付款地址已更改",
      "body": "原为 {from} · 现为 {to} · 由 {by} 更改",
      "byTo": "现为 {to} · 由 {by} 更改",
      "byOnly": "由 {by} 更改"
    },
    "refundFailed": {
      "title": "退款失败",
      "titleTest": "测试退款失败",
      "body": "{amount} 退至 {paidWith}",
      "bodyUnanswered": "{amount} 退至 {paidWith}。支付服务一直没有答复，因此退款可能已经完成。请先在那里查看。"
    },
    "dispute": {
      "title": "已发起争议",
      "titleTest": "已发起测试争议",
      "body": "{label} · 请在 {date} 前答复",
      "bodyNoDate": "{label} · 请在 {provider} 控制台中答复",
      "lostTitle": "争议败诉",
      "lostTitleTest": "测试争议败诉",
      "lostBody": "{label} · {amount} 已退回给客户"
    },
    "appPayablesChanged": {
      "title": "{app} 的付款已关闭",
      "body": "其更新改变了收款方式。请在“付款”中查看，然后重新开启。"
    },
    "appRecordByWider": {
      "title": "{app} 中有更多人可以记录付款",
      "body": "其更新改变了谁可以手动记录付款。在线付款照常进行。如果你希望更少的人可以这样做，请查看谁拥有哪个角色。"
    },
    "appMembershipsChanged": {
      "title": "{app} 的会员资格已关闭",
      "body": "其更新改变了会员资格的记录方式。请在“付款”中查看，然后重新开启。"
    },
    "cardTesting": {
      "title": "来自你的应用的付款已暂停",
      "body": "一小时内有来自 {count} 个不同地址的卡被拒绝，看起来有人在测试被盗的卡。从你的应用页面发起的付款已暂停一小时；你发送的付款链接仍然可用。你可以在“付款”中恢复。"
    },
    "autoRefund": {
      "title": "已自动退款",
      "titleTest": "测试付款已自动退款",
      "body": "{label} 的 {amount}，在 {app} 中免费取消之后"
    },
    "memberships": {
      "title": "会员资格需要查看",
      "looks": "{app} 有 {n} 个会员资格需要查看。",
      "prices": "{app} 有 {n} 个会员资格使用在 {provider} 设置的价格，而不是它的套餐。",
      "pastDue": "{app} 有 {n} 个会员资格已逾期。",
      "stuck": "有 {n} 个会员资格事件无法结算。",
      "chargedAfter": "会员取消后 PayPal 仍继续扣款的 {app} 会员资格：{n}。它们现已彻底取消，但尚未退款。请查看“付款 → 会员资格”，退还每次取消之后扣取的款项。",
      "selfDeleted": "付款人自行删除个人资料后仍在继续扣款的 {app} 会员资格：{n}。付款人已无法登录来取消。系统没有取消任何会员资格，也没有退款。请查看“付款 → 会员资格”，逐一取消，并退还此后扣取的款项。",
      "refundOwedTitle": "有一笔退款待支付",
      "refundOwed": "{app} 的一名会员已撤回合同，但支付服务未退还 {amount}。请在 {date} 前通过其他方式退还，例如银行转账。",
      "refundOwedEnded": "{app} 的一个会员资格已结束并应退款，但支付服务没有退回 {amount}。请稍后在“付款”中再次退款，或以其他方式支付。",
      "noticeOwed": "{app} 的一份会员资格已在通知期满后结束，但支付服务未退还其后时段的 {amount}。请在 {date} 前通过其他方式退还，例如银行转账。",
      "noticeByHand": "{app} 的一份会员资格已在通知期满后结束。其后时段的 {amount} 是人工收取的：请在 {date} 前以同样方式退还。",
      "refusedOwed": "{app} 不再接纳的一位用户支付了会员费，但支付服务未退还 {amount}。请在 {date} 前通过其他方式退还，例如银行转账。",
      "turnedAwayTitle": "一份会员资格被拒绝",
      "turnedAway": "{app} 不再接纳的一位用户支付了会员费。该会员资格未开通，所付款项会自动退还。",
      "turnedAwayBefore": "{app} 的一份会员资格在首次付款前已停止，因为该会员不再被接纳。未收取任何费用。",
      "noticeSumTitle": "已告知的退款金额有变",
      "noticeSum": "{app} 的一位会员已提出取消，并被告知将于 {date} 退还 {before}。因其后有一笔退款，现为 {amount}。已通知该会员。",
      "pauseFeeOwed": "{app} 的一次暂停在开始前已取消，但支付服务未退还 {amount} 的费用。请通过其他方式退还，例如银行转账。",
      "pauseFeeByHand": "{app} 的一次暂停在开始前已取消。其 {amount} 的费用是人工收取的：请以同样方式退还。",
      "endedTalking": "一个会员资格已在此结束，但它在 {provider} 的订阅仍在发送消息。请确认 {provider} 已停止扣款。",
      "silent": "{provider} 上的会员资格已续订，但没有收到任何消息。续订现在通过查询来发现，速度更慢。",
      "putRight": "{app} 有 {n} 行会员数据与其会员资格不再一致，已被更正。",
      "cancelForm": "通过 {app} 终止表单提交的终止请求未能自动匹配任何会员资格。请查找 {name}（{address}），并在采取行动前通过登记的地址向会员确认。",
      "cancelFormSerious": "{name}（{address}）因重大理由取消了 {app} 的会员资格：“{reason}”。除非您接受该理由并提前终止，否则将于 {ends} 终止。请通过存档地址与会员核实，然后在“付款 → 会员资格”中作出决定：会员将通过邮件收到您的决定。",
      "cancelFormSeriousWaiting": "一项因重大理由终止 {app} 的请求正等待所有者决定。",
      "cancelLetterSerious": "一份因重大理由提交的 {app} 取消请求（通过信件或邮件收到）正在“付款 → 会员资格”中等待您的决定。",
      "turnedAwayTest": "{app} 的一份测试会员资格已停止，因为该会员不再获准加入。没有支付任何款项。",
      "noticeSumTest": "{app} 的一位测试会员提出了解约，并被告知 {date} 将退还 {before}。此后又有一笔测试退款，现为 {amount}。不会退还真实款项。",
      "withdrewByHand": "{app} 的一名会员已撤回合同。其人工支付的款项中有 {amount} 须退还：请在 {date} 前以同样方式退还，并扣除您已退还的部分。",
      "owedUnsentBy": "须在 {date} 前向 {app} 的一名会员退还 {amount}。Adminium 没有自动发送，因为其中一部分可能已经退还。请先查看支付服务，再退还不足的部分，或以其他方式支付。",
      "owedUnsent": "须向 {app} 的一名会员退还 {amount}。Adminium 没有自动发送，因为其中一部分可能已经退还。请先查看支付服务，再退还不足的部分，或以其他方式支付。",
      "everyEndedTitle": "所有会员资格都将结束",
      "everyEnded": "{app}：每个会员资格都将在其已付费周期结束时终止。会员资格：{n}。",
      "everyEndedUntil": "{app}：每个会员资格都将在其已付费周期结束时终止。会员资格：{n}。可撤销至 {date}。",
      "everyUndoneTitle": "会员资格恢复续订",
      "everyUndone": "{app}：已撤销终止所有会员资格。照常续订的会员资格：{n}。",
      "everyUndoneExcept": "{app}：已撤销终止所有会员资格。照常续订的会员资格：{n}。仍将结束：会员自行取消：{own}；已在支付服务处结束：{atOnce}；已付费天数用完：{over}。",
      "everyStoppedTitle": "仍有会员资格未处理",
      "everyStopped": "{app}：终止所有会员资格在多次尝试后已停止。尚待终止的会员资格：{n}。在 Studio 的“付款”中点击“重试”可继续处理。",
      "everyUndoStopped": "{app}：撤销终止所有会员资格在多次尝试后已停止。尚未撤销的会员资格：{n}。在 Studio 的“付款”中点击“重试”可继续处理。"
    },
    "serviceSaid": "支付服务的答复：“{said}”"
  },
  "refund": {
    "step1": "第 1 步，共 2 步",
    "step2": "第 2 步，共 2 步",
    "title": "退款",
    "close": "关闭",
    "amount": "金额",
    "full": "全额",
    "part": "部分",
    "upTo": "最多可退款 {amount}",
    "reason": "原因",
    "reasons": {
      "requested_by_customer": "客户要求",
      "duplicate": "重复付款",
      "fraudulent": "欺诈",
      "other": "其他"
    },
    "note": "备注",
    "notePh": "可选",
    "goesBack": "退回至 {paidWith}。通常需要 5–10 天。",
    "goesBackPlain": "按原付款方式退回。通常需要 5–10 天。",
    "cancel": "取消",
    "continue": "继续",
    "question": "向 {paidWith} 退款 {amount}？",
    "questionPlain": "退款 {amount}？",
    "cantUndo": "此操作无法撤销。",
    "back": "返回",
    "submit": "退款",
    "failed": "未能申请退款：{message}",
    "lost": "没有收到回复。请再次点击“退款”：这会请求同一笔退款，绝不会退第二次。",
    "refusal": {
      "inApp": "请在此付款所属的应用中退款，它的退款记录保存在那里。",
      "owedGiven": "这笔退款已经退过，或正在途中。没有更多欠款。",
      "overLimit": "在线支付了 {paid}，其中 {gone} 已经以人工或其他方式退还。最多还可以退 {fits}。没有发出任何款项。",
      "overLimitNone": "在线支付了 {paid}，其中 {gone} 已经以人工或其他方式退还。不能再退更多。没有发出任何款项。",
      "changed": "在此期间，这笔付款已有另一笔退款。继续退款前，请先查看剩余金额。"
    },
    "given": "已退款：{amount}，{day}"
  },
  "member": {
    "action": {
      "cancel": "在周期结束时取消",
      "cancelNow": "立即取消",
      "change": "续订时更换方案",
      "desk": "在前台收款",
      "endTrial": "提前结束此试用",
      "movePrice": "改为方案的新价格",
      "pause": "暂停",
      "refund": "退还一个周期的款项",
      "resume": "恢复",
      "undoCancel": "撤销取消",
      "undoPause": "撤销暂停",
      "upgrade": "立即升级",
      "recordCancel": "记录通过信件或邮件收到的取消"
    },
    "back": "返回",
    "cancel": {
      "body": "会员资格于 {date} 结束。会员在 {last} 前仍可使用，并会收到一封电子邮件。",
      "bodyPlain": "会员资格在会员已付费周期结束时终止。会员会收到一封电子邮件。",
      "done": "会员资格于 {date} 结束。",
      "donePlain": "会员资格在其周期结束时终止。",
      "submit": "在结束时取消"
    },
    "cancelNow": {
      "accessEnds": "使用权限立即终止。",
      "amount": "金额",
      "amountErr": "请输入大于零且不超过 {amount} 的金额。",
      "done": "会员资格已结束。",
      "doneOwed": "会员资格已结束。应退还会员 {amount}：支付服务没有付出这笔退款。",
      "doneNothingLeft": "会员资格已结束。没有再退款：已付的款项此前已退还。",
      "doneRefund": "会员资格已结束。{amount} 正在退回。",
      "keep": "保留会员资格",
      "nothingOnline": "当前周期没有在线付款，因此这里不会退款。",
      "of": "本周期已付 {amount}",
      "question": "立即结束此会员资格？不会退款。",
      "questionRefund": "立即结束此会员资格并退还 {amount}？",
      "refund": "退还未使用的部分",
      "title": "立即取消此会员资格",
      "doneDisputed": "会员资格已结束。应退还 {amount}，而该付款存在争议。请勿以其他方式支付：如果胜诉，Adminium 会自动退款。",
      "doneWithdrew": "会员同时撤回了合同。退款金额由该撤回决定。",
      "doneWithdrewRefund": "会员同时撤回了合同。该撤回将退还 {amount}，不再另加。"
    },
    "cantUndo": "此操作无法撤销。",
    "change": {
      "done": "已预订更换为 {plan}。",
      "note": "新方案从 {date} 的续订开始生效，无论更贵还是更便宜。只有“改为方案的新价格”需要在发送电子邮件后等待 30 天。",
      "notePlain": "新方案从下一次续订开始生效，无论更贵还是更便宜。只有“改为方案的新价格”需要在发送电子邮件后等待 30 天。",
      "plan": "方案",
      "submit": "预订更换",
      "title": "续订时更换方案",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "当前为 {plan} · {price}。",
      "nowPlain": "当前为 {plan}。",
      "choose": "选择方案"
    },
    "close": "关闭",
    "continue": "继续",
    "desk": {
      "amount": "金额",
      "bank": "银行转账",
      "bankHint": "已到达您的账户",
      "card": "刷卡机",
      "cardHint": "您自己的刷卡机",
      "cash": "现金",
      "till": "收银小票",
      "tillHint": "在您自己的收银台付款：需要小票编号",
      "cashHint": "在前台点清",
      "done": "已记录 {amount} · 前台 · {way}",
      "fixed": "由方案确定",
      "reference": "参考号",
      "receipt": "小票编号",
      "submit": "记录 {amount}",
      "title": "在前台收款",
      "way": "方式"
    },
    "dismiss": "取消",
    "endTrial": {
      "done": "试用于 {date} 结束。",
      "helper": "至少从今天起 3 天后。",
      "mail": "会员会收到一封带有保留会员资格链接的电子邮件。",
      "on": "试用结束日期",
      "submit": "于 {date} 结束试用",
      "submitPlain": "结束试用",
      "title": "提前结束此试用",
      "tooSoon": "请选择从今天起至少 3 天后的日期。"
    },
    "endedOn": "于 {date} 结束",
    "ends": "于 {date} 结束：可使用至 {last}。",
    "endsPlain": "在其周期结束时终止。",
    "error": {
      "failed": "操作未成功：{message}",
      "notNow": "此会员资格目前无法执行此操作。请再看一下。",
      "notSupported": "此支付服务无法执行此操作。",
      "notUpgrade": "该方案不是升级。",
      "needsMember": "该会员必须在支付服务处批准此更改。请让其在自己的会员页面上更改方案。",
      "plan": "该方案不存在。",
      "samePlan": "会员已在使用该方案。",
      "samePrice": "会员已在支付该价格。",
      "serviceAway": "支付服务没有响应。没有任何更改。请稍后再试。",
      "serviceRefused": "支付服务拒绝了此操作，没有任何更改。其答复：“{reason}”"
    },
    "kind": {
      "difference": "升级差价",
      "fee": "入会费",
      "period": "周期",
      "trial": "试用额度"
    },
    "label": "会员资格",
    "lapsed": "续订失败，支付服务已放弃重试。会员可以通过付款重新加入。",
    "look": {
      "amount": "某个周期的扣款金额与此会员资格保留的价格不同。",
      "chargedAfter": "会员取消后，PayPal 仍继续扣款。该会员资格现已彻底取消。请退还取消之后扣取的款项。",
      "selfDeleted": "付款人自行删除了个人资料，而付款服务仍在继续扣款。付款人已无法登录来取消。请取消该会员资格，并退还自那天起扣取的款项：具体日期见活动日志。Adminium 没有取消，也没有退款。",
      "binding": "支付服务上的订阅不是此会员资格注册时的那一个。在有人查看之前，会员无法使用。",
      "discounted": "支付服务上有折扣生效。在有人查看之前，会员无法使用。",
      "foreign": "订阅在支付服务上以 Adminium 从不使用的方式被更改。在有人查看之前，会员无法使用。",
      "mapping": "无法读取该应用的会员资格。",
      "noMoney": "某个周期在支付服务上被标记为已付，但没有对应的付款。",
      "other": "此会员资格有需要查看的地方。",
      "periodCount": "此方案有固定的付款次数，而会员中途更换过方案。Adminium 无法确定其中有多少次是按此方案支付的，因此没有结束该会员资格。请核对次数，并在支付最后一次后取消。",
      "price": "支付服务收取的价格与此会员资格保留的价格不同。",
      "second": "在支付服务上发现此会员资格的第二个订阅：它已被取消，所扣款项已退还。"
    },
    "more": "更多",
    "movePrice": {
      "body": "新价格从今天邮件发出至少 30 天后会员的第一次续订开始生效。",
      "done": "会员将改为方案的新价格。",
      "note": "会员今天会收到一封带有取消链接的电子邮件。使用 PayPal 的会员需在 PayPal 上同意；在此之前保持原价。",
      "submit": "改为新价格",
      "offered": "新价格已提供，仅在会员同意后生效。",
      "bodyConsent": "将提供更高的价格：从今天邮件发出至少 30 天后的首次续订开始生效，且仅在会员同意后生效。更低的价格无需同意。",
      "noteConsent": "会员今天会收到邮件，并在登录后同意。从不同意的会员保持原价。"
    },
    "nextPlan": "自 {date} 起为 {plan}，已预订",
    "nextPlanPlain": "自下次续订起为 {plan}，已预订",
    "noPeriods": "还没有周期。",
    "notice": {
      "signup": "有一个注册页面处于打开状态。会员完成之前不会扣款。",
      "signupUntil": "有一个注册页面开放至 {date}。会员完成之前不会扣款。",
      "request": "一份因重大理由提交的取消正在“付款 → 会员资格”中等待所有者决定。在此期间普通终止日期有效。"
    },
    "paidThrough": "已付至 {date}",
    "pastDue": "{date} 的续订失败。失败续订规则决定会员可继续使用多久。",
    "pastDuePlain": "上一次续订失败。失败续订规则决定会员可继续使用多久。",
    "pause": {
      "body": "会员可使用至 {last}。自 {from} 起不再扣款，直到您恢复。恢复当天开始新的付费周期。",
      "bodyPlain": "自已付费周期结束起不再扣款，直到您恢复。恢复当天开始新的付费周期。",
      "done": "会员资格自 {date} 起暂停。",
      "donePlain": "会员资格在其周期结束时暂停。",
      "note": "暂停从会员已付费周期结束时开始。会员会收到一封电子邮件。",
      "submit": "自 {date} 起暂停",
      "title": "暂停此会员资格"
    },
    "pausedSince": "自 {date} 起暂停",
    "pausesFrom": "将自 {date} 起暂停。在有人恢复之前不会扣款。",
    "pausesUntil": "应会员要求，自 {date} 暂停至 {until}，之后自动恢复。",
    "periods": "周期",
    "periodsLabel": "此会员资格的周期",
    "priceMove": "自 {date} 起改为方案的新价格",
    "quantity": "{count} 个名额",
    "record": "Adminium 的记录",
    "refund": {
      "ends": "退还整个周期会使该周期结束：其中的课程将被收回。",
      "which": "哪个周期"
    },
    "rehearse": {
      "band": "测试会员资格 — 只有您能看到",
      "cancels": "在支付服务上取消",
      "cancelsLine": "就像会员在那里取消一样：会员资格在其周期结束时终止。",
      "dispute": "对最近一笔付款发起争议",
      "disputeLine": "对最近一个已付周期发起测试争议。",
      "done": "已完成：{step}。会员面板显示新的状态。",
      "endTrial": "立即结束试用",
      "endTrialLine": "试用立即结束，就像在最后一天结束一样。",
      "fails": "让下一次续订失败",
      "failsLine": "测试卡被拒绝；失败续订规则生效。",
      "givesUp": "让支付服务放弃",
      "givesUpLine": "服务不再重试失败的续费；会员资格失效。",
      "label": "测试面板",
      "live": "演练需要测试模式。您的真实会员永远不会受到影响。",
      "next": "跳到下一次续订",
      "nextLine": "续订已付款；新周期开始。",
      "nextLinkLine": "下一个付款链接周期现在被记为待付。",
      "pay": "支付失败的款项",
      "payLine": "会员用一张可用的测试卡支付失败的续订。",
      "sample": "示例会员",
      "title": "演练"
    },
    "renews": "于 {date} 续订 · {amount} · {way}",
    "renewsLink": "通过付款链接续订 · {amount} · 自 {date} 起的周期",
    "resume": {
      "body": "新的付费周期从今天开始。会员会收到一封电子邮件。",
      "done": "会员资格已恢复。",
      "title": "恢复此会员资格"
    },
    "row": {
      "disputed": "争议未结：结案时再决定",
      "due": "自 {date} 起待付",
      "failed": "续订失败",
      "failedWhy": "续订失败：{message}",
      "disputedOn": "争议于 {date} 发起：结案时再决定"
    },
    "state": {
      "disputed": "有争议",
      "due": "待付",
      "failed": "失败",
      "open": "进行中",
      "paid": "已付",
      "refunded": "已退款",
      "void": "作废"
    },
    "status": {
      "current": "有效",
      "ended": "已结束",
      "ending": "即将结束",
      "firstPayment": "等待首次付款",
      "scheduled": "稍后开始",
      "lapsed": "已失效",
      "pastDue": "逾期",
      "paused": "已暂停",
      "pausing": "即将暂停",
      "signupClosed": "注册已关闭",
      "signupOpen": "注册进行中",
      "trial": "试用"
    },
    "step1": "第 1 步，共 2 步",
    "step2": "第 2 步，共 2 步",
    "test": "测试",
    "testBand": "测试会员资格 — 仅示例数据",
    "trialCard": "试用于 {date} 结束 · 首次扣款 {amount} · {way}",
    "startsOn": "{date} 开始 · 首次收款 {amount} · 在此之前不收费，也不开放",
    "trialNoCard": "试用于 {date} 结束 · 尚未绑定卡",
    "undoCancel": {
      "body": "会员资格将照常于 {date} 续订。",
      "bodyPlain": "会员资格将照常续订。",
      "done": "已撤销取消。"
    },
    "undoPause": {
      "body": "自 {date} 起预订的暂停将被撤销。会员资格照常续订。",
      "done": "已撤销暂停。"
    },
    "way": {
      "desk": "前台",
      "link": "付款链接",
      "online": "在线 · {service}",
      "trial": "无卡"
    },
    "every": {
      "day": "{count, plural, other {# 天}}",
      "week": "{count, plural, other {# 周}}",
      "month": "{count, plural, other {# 个月}}",
      "year": "{count, plural, other {# 年}}"
    },
    "graceEnds": "宽限期于 {date} 结束：在此之前会员仍可使用。",
    "upgrade": {
      "title": "立即升级",
      "submit": "立即升级",
      "dueNow": "现在应付",
      "until": "用于截至 {date} 的天数",
      "then": "之后每期",
      "note": "现在应付的是单独的一期，可在前台或通过付款链接支付。付清后会员即转到新方案。",
      "done": "已升级到 {plan}。应付款项付清后，会员即转到该方案。"
    },
    "letter": {
      "title": "记录通过信件或邮件收到的取消",
      "day": "收到日期",
      "late": "收到时间不能晚于现在。",
      "time": "时间",
      "kind": "取消类型",
      "ordinary": "普通",
      "ordinaryHint": "在收到时所处周期结束时，或在最短期限结束时。",
      "extraordinary": "因重大理由",
      "extraordinaryHint": "普通终止日期会立即设定；由所有者决定该理由。",
      "reason": "会员给出的理由",
      "reasonHelp": "只有所有者可以阅读。切勿填写会员未提及的疾病。",
      "reasonMissing": "请填写理由。",
      "endsOn": "要求的终止日期",
      "endsOnHelp": "留空表示尽早终止。",
      "mail": "会员将收到一封邮件回执，包含收到时间和会员资格终止日期。",
      "submit": "记录取消",
      "doneSerious": "已记录。普通终止日期已设定，将由所有者决定重大理由。",
      "donePlain": "取消已记录。",
      "done": "取消已记录：会员资格于 {date} 终止。"
    },
    "cancelledForm": "于 {date} 通过取消页面在未登录的情况下取消。会员将在终止前 3 天收到邮件。",
    "cancelledLetter": "通过 {date} 收到的信件或邮件取消。",
    "cancelledMember": "会员于 {date} 取消。",
    "offer": {
      "waiting": "已提供自 {date} 起的新价格 {amount}：会员尚未同意，在同意前保持 {previous}。",
      "accepted": "会员已于 {date} 同意新价格 {amount}。"
    },
    "serviceSaid": "支付服务的答复：“{reason}”"
  }
} as const;
