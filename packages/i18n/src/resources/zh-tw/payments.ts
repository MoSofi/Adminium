// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/payments.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "panel": {
    "balanceDue": "待付餘額",
    "paid": "已付",
    "paidInFull": "已全額付清",
    "copyLink": "複製付款連結",
    "emailLink": "以電子郵件傳送付款連結",
    "record": "記錄一筆付款",
    "revoke": "撤銷",
    "test": "測試",
    "refunded": "已退款",
    "linkLine": "付款連結建立於 {made} · 有效至 {until}",
    "waitingWith": "透過 {way} 的付款開始於 {date} · 等待銀行確認",
    "waitingPlain": "一筆線上付款開始於 {date} · 等待銀行確認",
    "recordedBy": "由 {name} 記錄",
    "online": "線上付款（{service}）",
    "listLabel": "此筆記錄的付款",
    "notice": {
      "draft": "請先寄出發票。只有已寄出的發票才能記錄付款。",
      "private": "客戶無法連到此伺服器，因此付款連結已關閉。您仍可記錄付款。",
      "noAddress": "此伺服器還沒有公開網址，因此付款連結已關閉。請在「寄件者」中將其設為「郵件連結中的網址」。您仍可記錄付款。",
      "update": "此發票資料表需要其應用程式的更新才能接受線上付款。",
      "voided": "此發票已作廢，無法收款。",
      "noCurrency": "此筆記錄沒有幣別，因此無法記錄付款。",
      "unclear": "此筆記錄的金額在其幣別中不精確，因此無法記錄付款。",
      "notPayable": "此筆記錄目前無法接受付款。"
    },
    "by": {
      "bank-transfer": "透過銀行轉帳",
      "cash": "現金",
      "card": "透過我們自己的刷卡機",
      "cheque": "透過支票",
      "other": "其他方式",
      "online": "線上"
    },
    "toast": {
      "copied": "已複製付款連結。",
      "replaced": "新的付款連結已取代 {date} 建立的連結。",
      "revoked": "已撤銷付款連結。舊網址已失效。",
      "recorded": "已記錄 {amount} 的付款。",
      "copyFailed": "付款連結已建立，但此瀏覽器未能複製：{url}",
      "failed": "操作未成功：{message}",
      "emailed": "付款連結正在寄往 {to}。",
      "refundRequested": "已申請退款 {amount}。",
      "refundFailed": "退款 {amount} 失敗：{reason}"
    },
    "moreFor": "{ref} 的更多操作",
    "menu": {
      "refund": "退款…"
    },
    "why": {
      "pending": "這筆付款仍在等待銀行處理。",
      "full": "這筆付款已全額退款。",
      "offline": "這種付款方式無法線上退款。請自行退款給客戶。",
      "disputed": "這筆付款有爭議。請先在 {service} 主控台中回覆爭議。",
      "notTaken": "這筆付款沒有扣到款項。"
    },
    "disputed": "有爭議",
    "disputeLine": "有爭議 — 請在 {service} 主控台中回覆",
    "disputeNote": "若爭議敗訴，款項會退還給客戶。發票不會因此自動變更。",
    "disputeClosed": "爭議已結束。結果請在 {service} 主控台中查看。",
    "needsLook": "需要查看",
    "demoService": "示範服務",
    "refund": {
      "dispute": "爭議敗訴 — {amount} 已退回給客戶",
      "provider": "在 {service} 主控台中退款 {amount}",
      "staff": "在 Adminium 中退款 {amount}",
      "member": "會員撤回：退款 {amount}",
      "done": "已完成",
      "waitingCustomer": "等待客戶操作",
      "failed": "失敗",
      "failedNext": "請聯絡客戶，並記錄你們商定的結果。",
      "unanswered": "沒有回覆",
      "unansweredNext": "付款服務一直沒有回覆，因此退款可能已經完成。請先在那裡查看。",
      "cancelled": "已取消：未退還任何款項",
      "requested": "已申請",
      "written": "退款 {amount}",
      "disputeWon": "爭議勝訴 — {amount} 已退回",
      "undone": "已撤銷",
      "by": "操作人：{person}"
    },
    "partlyRefunded": "部分退款",
    "disputeWon": "爭議已勝訴。",
    "disputeLost": "爭議已敗訴。{amount} 已退回給客戶。",
    "disputeLostPlain": "爭議已敗訴。款項已退回給客戶。"
  },
  "record": {
    "title": "記錄一筆付款",
    "amount": "金額",
    "way": "付款方式",
    "wayPh": "選擇付款方式",
    "ways": {
      "bank-transfer": "銀行轉帳",
      "cash": "現金",
      "card": "我們自己的刷卡機",
      "cheque": "支票",
      "other": "其他",
      "till-receipt": "收銀收據"
    },
    "date": "日期",
    "note": "備註",
    "notePh": "選填",
    "approval": "授權碼",
    "approvalHelp": "最多 12 個字母和數字。",
    "approvalErr": "只能使用字母和數字，最多 12 個。",
    "last4": "卡號末四碼",
    "last4Err": "只輸入卡號末四碼。",
    "receipt": "收據編號",
    "receiptErr": "請輸入收銀收據上的編號。",
    "cardNumber": "這看起來像完整的卡號。請勿在此填寫卡號。",
    "amountErr": "請輸入大於零的金額。",
    "overDue": "這超過了待付的 {amount}。",
    "dateErr": "付款日期不能在未來。",
    "pendingWarn": "有一筆線上付款正在等待銀行確認。再記錄一筆可能會重複收款。",
    "cancel": "取消",
    "submit": "記錄付款",
    "close": "關閉",
    "failed": "付款未記錄：{message}"
  },
  "notice": {
    "landed": {
      "title": "已收到付款",
      "body": "{label} 的 {amount}",
      "bodyWith": "{label} 的 {amount}，透過 {paidWith}"
    },
    "look": {
      "title": "有一筆付款需要查看",
      "titleTest": "有一筆測試付款需要查看",
      "notRecorded": "已在 {provider} 付款，未記錄：{label}",
      "notYet": "已在 {provider} 付款，尚未記錄：{label}",
      "amount": "已在 {provider} 付款，但金額與要求不符：{label}",
      "voided": "作廢後在 {provider} 付款：{label}",
      "mode": "在 {provider} 以另一種模式付款，未獲認可：{label}",
      "twice": "在 {provider} 付款了兩次：{label}",
      "missing": "已記錄的付款已不存在：{label}",
      "refundOwed": "{label} 有 {amount} 待退還，且不會自動退款。請退款，或以其他方式支付。",
      "refundOwedTest": "{label} 的 {amount} 退款未能完成。這是一筆測試付款，無需退還任何款項。",
      "refundedThere": "已在 {provider} 主控台中退款：{label} 的 {amount}。已記錄。",
      "refundOwedByHand": "{label} 有 {amount} 須退還。這筆錢不是線上付款的：請自行退還。",
      "refundLimitTitle": "有一筆退款沒有送出",
      "refundLimit": "{label} 的退款 {amount} 沒有送出。線上付款 {paid}，其中 {gone} 已經以人工或其他方式退還。最多還可以退 {fits}。請退還這筆金額，或標記為已檢查。",
      "refundLimitNone": "{label} 的退款 {amount} 沒有送出。線上付款 {paid}，其中 {gone} 已經以人工或其他方式退還。不能再退更多。請查看客戶是否已收到款項，並標記為已檢查。",
      "refundLook": "{label} 已取消，之後又被更改或已刪除。其中 {amount} 為線上付款，尚未退還。請查看是否仍需退款：請退款，或將該付款標記為已檢查。",
      "refundUnanswered": "已向 {provider} 請求為 {label} 退款 {amount}，但沒有收到回覆。退款可能已經完成。請先在那裡查看：如果客戶已收到款項，請將該付款標記為已檢查；如果沒有，請退款。",
      "refundOwedBy": "{label} 有 {amount} 須在 {date} 前退還，且不會自動退款。請退款，或以其他方式支付。",
      "owedDisputed": "{label} 有 {amount} 待退還。該付款有爭議：請勿以其他方式支付。請回覆爭議：如果勝訴，Adminium 會自動退款。或者在 {provider} 接受爭議：銀行將退還款項，您無需再退。",
      "owedDisputedBy": "{label} 有 {amount} 須在 {date} 前退還。該付款有爭議：請勿以其他方式支付。請回覆爭議：如果勝訴，Adminium 會自動退款。或者在 {provider} 接受爭議：銀行將退還款項，您無需再退。",
      "owedDisputedTest": "{label} 的 {amount} 退款正在等待爭議裁定。這是一筆測試付款，無需退還任何款項。",
      "owedThenDisputed": "{label} 有 {amount} 待退還，且該付款有爭議。爭議未結束前，請勿以其他方式支付。如果勝訴，您會再次收到通知。如果敗訴，銀行將退還款項，您無需再退。",
      "owedDueTitle": "有一筆退款即將到期",
      "owedDue": "{label} 的 {amount} 須在 {date} 前退還，而該付款仍有爭議。請勿以其他方式支付：請回覆爭議，或在 {provider} 接受爭議，由銀行退還款項。",
      "owedLongTitle": "有一項爭議仍未結束",
      "owedLong": "{label} 仍有 {amount} 待退還，其爭議已持續 {days} 天。請在 {provider} 查看進展。如果已勝訴，請在那裡退款。如果已敗訴，銀行已退還款項，您無需再退。",
      "paidTwiceTitle": "有一筆退款可能支付了兩次",
      "paidTwice": "{label} 的 {amount} 退款已被標記為已檢查，之後爭議敗訴：銀行又向客戶退還了 {back}。如果您已用其他方式退款，則兩筆都已支付。請讓客戶退回其中一筆。",
      "paidTwiceTest": "{label} 的 {amount} 退款已被標記為已檢查，之後爭議敗訴。這是一筆測試付款，沒有支付任何款項。"
    },
    "key": {
      "title": "{provider} 拒絕了金鑰",
      "body": "在儲存可用的金鑰之前，付款已暫停。"
    },
    "webhook": {
      "title": "{provider} 的 webhook 沒有訊息",
      "body": "自 {date} 起沒有事件。將透過查詢找到付款，速度較慢。",
      "bodyNever": "尚未收到任何正式事件。將透過查詢找到付款，速度較慢。"
    },
    "reads": {
      "title": "Adminium 向 {provider} 查詢的頻率降低",
      "body": "本月 {provider} 允許的查詢次數已用掉一半。"
    },
    "keysRemoved": {
      "title": "{provider} 的金鑰已刪除",
      "body": "由 {by} 刪除。在儲存新金鑰之前，不會透過 {provider} 開始任何付款。"
    },
    "redirect": {
      "account": "某個付款金鑰現在屬於另一個帳戶",
      "bank": "銀行轉帳的銀行資料已變更",
      "payAddress": "付款地址已變更",
      "body": "原為 {from} · 現為 {to} · 由 {by} 變更",
      "byTo": "現為 {to} · 由 {by} 變更",
      "byOnly": "由 {by} 變更"
    },
    "refundFailed": {
      "title": "退款失敗",
      "titleTest": "測試退款失敗",
      "body": "{amount} 退至 {paidWith}",
      "bodyUnanswered": "{amount} 退至 {paidWith}。付款服務一直沒有回覆，因此退款可能已經完成。請先在那裡查看。"
    },
    "dispute": {
      "title": "已提出爭議",
      "titleTest": "已提出測試爭議",
      "body": "{label} · 請在 {date} 前回覆",
      "bodyNoDate": "{label} · 請在 {provider} 主控台中回覆",
      "lostTitle": "爭議敗訴",
      "lostTitleTest": "測試爭議敗訴",
      "lostBody": "{label} · {amount} 已退回給客戶"
    },
    "appPayablesChanged": {
      "title": "{app} 的付款已關閉",
      "body": "其更新改變了收款方式。請在「付款」中查看，然後重新開啟。"
    },
    "appRecordByWider": {
      "title": "{app} 中有更多人可以記錄付款",
      "body": "其更新改變了誰可以手動記錄付款。線上付款照常進行。如果你希望較少人可以這樣做，請查看誰擁有哪個角色。"
    },
    "appMembershipsChanged": {
      "title": "{app} 的會員資格已關閉",
      "body": "其更新改變了會員資格的記錄方式。請在「付款」中查看，然後重新開啟。"
    },
    "cardTesting": {
      "title": "來自你的應用程式的付款已暫停",
      "body": "一小時內有來自 {count} 個不同位址的卡片被拒絕，看起來有人在測試被盜的卡片。從你的應用程式畫面發起的付款已暫停一小時；你傳送的付款連結仍可使用。你可以在「付款」中恢復。"
    },
    "autoRefund": {
      "title": "已自動退款",
      "titleTest": "測試付款已自動退款",
      "body": "{label} 的 {amount}，在 {app} 中免費取消之後"
    },
    "memberships": {
      "title": "會員資格需要查看",
      "looks": "{app} 有 {n} 個會員資格需要查看。",
      "prices": "{app} 有 {n} 個會員資格使用在 {provider} 設定的價格，而不是它的方案。",
      "pastDue": "{app} 有 {n} 個會員資格已逾期。",
      "stuck": "有 {n} 個會員資格事件無法結算。",
      "chargedAfter": "會員取消後 PayPal 仍繼續扣款的 {app} 會員資格：{n}。它們現已徹底取消，但尚未退款。請查看「付款 → 會員資格」，退還每次取消之後扣取的款項。",
      "selfDeleted": "付款人自行刪除個人資料後仍在繼續扣款的 {app} 會員資格：{n}。付款人已無法登入來取消。系統沒有取消任何會員資格，也沒有退款。請查看「付款 → 會員資格」，逐一取消，並退還此後扣取的款項。",
      "refundOwedTitle": "有一筆退款待支付",
      "refundOwed": "{app} 的一名會員已撤回合約，但付款服務未退還 {amount}。請在 {date} 前以其他方式退還，例如銀行轉帳。",
      "refundOwedEnded": "{app} 的一個會員資格已結束並應退款，但付款服務沒有退回 {amount}。請稍後在「付款」中再次退款，或以其他方式支付。",
      "noticeOwed": "{app} 的一份會員資格已在通知期滿後結束，但付款服務未退還其後時段的 {amount}。請在 {date} 前以其他方式退還，例如銀行轉帳。",
      "noticeByHand": "{app} 的一份會員資格已在通知期滿後結束。其後時段的 {amount} 是人工收取的：請在 {date} 前以同樣方式退還。",
      "refusedOwed": "{app} 不再接納的一位使用者支付了會員費，但付款服務未退還 {amount}。請在 {date} 前以其他方式退還，例如銀行轉帳。",
      "turnedAwayTitle": "一份會員資格被拒絕",
      "turnedAway": "{app} 不再接納的一位使用者支付了會員費。該會員資格未開通，所付款項會自動退還。",
      "turnedAwayBefore": "{app} 的一份會員資格在首次付款前已停止，因為該會員不再被接納。未收取任何費用。",
      "noticeSumTitle": "已告知的退款金額有變",
      "noticeSum": "{app} 的一位會員已提出取消，並被告知將於 {date} 退還 {before}。因其後有一筆退款，現為 {amount}。已通知該會員。",
      "pauseFeeOwed": "{app} 的一次暫停在開始前已取消，但付款服務未退還 {amount} 的費用。請以其他方式退還，例如銀行轉帳。",
      "pauseFeeByHand": "{app} 的一次暫停在開始前已取消。其 {amount} 的費用是人工收取的：請以同樣方式退還。",
      "endedTalking": "一個會員資格已在此結束，但它在 {provider} 的訂閱仍在傳送訊息。請確認 {provider} 已停止扣款。",
      "silent": "{provider} 上的會員資格已續訂，但沒有收到任何訊息。續訂現在透過查詢來發現，速度更慢。",
      "putRight": "{app} 有 {n} 列會員資料與其會員資格不再一致，已被更正。",
      "cancelForm": "透過 {app} 終止表單送出的終止申請未能自動對應任何會員資格。請查找 {name}（{address}），並在採取行動前透過登記的地址向會員確認。",
      "cancelFormSerious": "{name}（{address}）因重大理由取消了 {app} 的會員資格：「{reason}」。除非您接受該理由並提前終止，否則將於 {ends} 終止。請透過存檔地址與會員核實，然後在「付款 → 會員資格」中作出決定：會員將透過郵件收到您的決定。",
      "cancelFormSeriousWaiting": "一項因重大理由終止 {app} 的申請正等待擁有者決定。",
      "cancelLetterSerious": "一份因重大理由提交的 {app} 取消請求（透過信件或郵件收到）正在「付款 → 會員資格」中等待您的決定。",
      "turnedAwayTest": "{app} 的一份測試會員資格已停止，因為該會員不再獲准加入。沒有支付任何款項。",
      "noticeSumTest": "{app} 的一位測試會員提出了解約，並被告知 {date} 將退還 {before}。此後又有一筆測試退款，現為 {amount}。不會退還真實款項。",
      "withdrewByHand": "{app} 的一名會員已撤回合約。其人工支付的款項中有 {amount} 須退還：請在 {date} 前以同樣方式退還，並扣除您已退還的部分。",
      "owedUnsentBy": "須在 {date} 前向 {app} 的一名會員退還 {amount}。Adminium 沒有自動傳送，因為其中一部分可能已經退還。請先查看付款服務，再退還不足的部分，或以其他方式支付。",
      "owedUnsent": "須向 {app} 的一名會員退還 {amount}。Adminium 沒有自動傳送，因為其中一部分可能已經退還。請先查看付款服務，再退還不足的部分，或以其他方式支付。",
      "everyEndedTitle": "所有會員資格都將結束",
      "everyEnded": "{app}：每個會員資格都將在其已付費週期結束時終止。會員資格：{n}。",
      "everyEndedUntil": "{app}：每個會員資格都將在其已付費週期結束時終止。會員資格：{n}。可復原至 {date}。",
      "everyUndoneTitle": "會員資格恢復續訂",
      "everyUndone": "{app}：已復原終止所有會員資格。照常續訂的會員資格：{n}。",
      "everyUndoneExcept": "{app}：已復原終止所有會員資格。照常續訂的會員資格：{n}。仍將結束：會員自行取消：{own}；已在付款服務處結束：{atOnce}；已付費天數用完：{over}。",
      "everyStoppedTitle": "仍有會員資格未處理",
      "everyStopped": "{app}：終止所有會員資格在多次嘗試後已停止。尚待終止的會員資格：{n}。在 Studio 的「付款」中按「重試」可繼續處理。",
      "everyUndoStopped": "{app}：復原終止所有會員資格在多次嘗試後已停止。尚未復原的會員資格：{n}。在 Studio 的「付款」中按「重試」可繼續處理。"
    },
    "serviceSaid": "付款服務的答覆：「{said}」"
  },
  "refund": {
    "step1": "第 1 步，共 2 步",
    "step2": "第 2 步，共 2 步",
    "title": "退款",
    "close": "關閉",
    "amount": "金額",
    "full": "全額",
    "part": "部分",
    "upTo": "最多可退款 {amount}",
    "reason": "原因",
    "reasons": {
      "requested_by_customer": "客戶要求",
      "duplicate": "重複付款",
      "fraudulent": "詐欺",
      "other": "其他"
    },
    "note": "備註",
    "notePh": "選填",
    "goesBack": "退回至 {paidWith}。通常需要 5–10 天。",
    "goesBackPlain": "依原付款方式退回。通常需要 5–10 天。",
    "cancel": "取消",
    "continue": "繼續",
    "question": "要退款 {amount} 至 {paidWith} 嗎？",
    "questionPlain": "要退款 {amount} 嗎？",
    "cantUndo": "此操作無法復原。",
    "back": "返回",
    "submit": "退款",
    "failed": "未能申請退款：{message}",
    "lost": "沒有收到回覆。請再次點擊「退款」：這會請求同一筆退款，絕不會退第二次。",
    "refusal": {
      "inApp": "請在此付款所屬的應用程式中退款，它的退款記錄保存在那裡。",
      "owedGiven": "這筆退款已經退過，或正在途中。沒有其他欠款。",
      "overLimit": "線上付款 {paid}，其中 {gone} 已經以人工或其他方式退還。最多還可以退 {fits}。沒有送出任何款項。",
      "overLimitNone": "線上付款 {paid}，其中 {gone} 已經以人工或其他方式退還。不能再退更多。沒有送出任何款項。",
      "changed": "在此期間，這筆付款已有另一筆退款。繼續退款前，請先查看剩餘金額。"
    },
    "given": "已退款：{amount}，{day}"
  },
  "member": {
    "action": {
      "cancel": "在週期結束時取消",
      "cancelNow": "立即取消",
      "change": "續訂時更換方案",
      "desk": "在前台收款",
      "endTrial": "提前結束此試用",
      "movePrice": "改為方案的新價格",
      "pause": "暫停",
      "refund": "退還一個週期的款項",
      "resume": "恢復",
      "undoCancel": "復原取消",
      "undoPause": "復原暫停",
      "upgrade": "立即升級",
      "recordCancel": "記錄透過信件或郵件收到的取消"
    },
    "back": "返回",
    "cancel": {
      "body": "會員資格於 {date} 結束。會員在 {last} 前仍可使用，並會收到一封電子郵件。",
      "bodyPlain": "會員資格在會員已付費週期結束時終止。會員會收到一封電子郵件。",
      "done": "會員資格於 {date} 結束。",
      "donePlain": "會員資格在其週期結束時終止。",
      "submit": "在結束時取消"
    },
    "cancelNow": {
      "accessEnds": "使用權限立即終止。",
      "amount": "金額",
      "amountErr": "請輸入大於零且不超過 {amount} 的金額。",
      "done": "會員資格已結束。",
      "doneOwed": "會員資格已結束。應退還會員 {amount}：付款服務沒有付出這筆退款。",
      "doneNothingLeft": "會員資格已結束。沒有再退款：已付的款項先前已退還。",
      "doneRefund": "會員資格已結束。{amount} 正在退回。",
      "keep": "保留會員資格",
      "nothingOnline": "當前週期沒有在線付款，因此這裡不會退款。",
      "of": "本週期已付 {amount}",
      "question": "立即結束此會員資格？不會退款。",
      "questionRefund": "立即結束此會員資格並退還 {amount}？",
      "refund": "退還未使用的部分",
      "title": "立即取消此會員資格",
      "doneDisputed": "會員資格已結束。應退還 {amount}，而該付款有爭議。請勿以其他方式支付：如果勝訴，Adminium 會自動退款。",
      "doneWithdrew": "會員同時撤回了合約。退款金額由該撤回決定。",
      "doneWithdrewRefund": "會員同時撤回了合約。該撤回將退還 {amount}，不再另加。"
    },
    "cantUndo": "此操作無法復原。",
    "change": {
      "done": "已預訂更換為 {plan}。",
      "note": "新方案從 {date} 的續訂開始生效，無論更貴還是更便宜。只有「改為方案的新價格」需要在寄出電子郵件後等待 30 天。",
      "notePlain": "新方案從下一次續訂開始生效，無論更貴還是更便宜。只有「改為方案的新價格」需要在寄出電子郵件後等待 30 天。",
      "plan": "方案",
      "submit": "預訂更換",
      "title": "續訂時更換方案",
      "price": "{price} / {every}",
      "option": "{name} · {price}",
      "now": "目前為 {plan} · {price}。",
      "nowPlain": "目前為 {plan}。",
      "choose": "選擇方案"
    },
    "close": "關閉",
    "continue": "繼續",
    "desk": {
      "amount": "金額",
      "bank": "銀行轉帳",
      "bankHint": "已到達您的帳戶",
      "card": "刷卡機",
      "cardHint": "您自己的刷卡機",
      "cash": "現金",
      "till": "收銀收據",
      "tillHint": "在您自己的收銀台付款：需要收據編號",
      "cashHint": "在前台點清",
      "done": "已記錄 {amount} · 前台 · {way}",
      "fixed": "由方案確定",
      "reference": "參考編號",
      "receipt": "收據編號",
      "submit": "記錄 {amount}",
      "title": "在前台收款",
      "way": "方式"
    },
    "dismiss": "取消",
    "endTrial": {
      "done": "試用於 {date} 結束。",
      "helper": "至少從今天起 3 天後。",
      "mail": "會員會收到一封帶有保留會員資格連結的電子郵件。",
      "on": "試用結束日期",
      "submit": "於 {date} 結束試用",
      "submitPlain": "結束試用",
      "title": "提前結束此試用",
      "tooSoon": "請選擇從今天起至少 3 天後的日期。"
    },
    "endedOn": "於 {date} 結束",
    "ends": "於 {date} 結束：可使用至 {last}。",
    "endsPlain": "在其週期結束時終止。",
    "error": {
      "failed": "操作未成功：{message}",
      "notNow": "此會員資格目前無法執行此操作。請再看一下。",
      "notSupported": "此付款服務無法執行此操作。",
      "notUpgrade": "該方案不是升級。",
      "needsMember": "該會員必須在付款服務處核准此變更。請對方在自己的會員頁面上變更方案。",
      "plan": "該方案不存在。",
      "samePlan": "會員已在使用該方案。",
      "samePrice": "會員已在支付該價格。",
      "serviceAway": "付款服務沒有響應。沒有任何更改。請稍後再試。",
      "serviceRefused": "付款服務拒絕了此操作，沒有任何更改。其答覆：「{reason}」"
    },
    "kind": {
      "difference": "升級差價",
      "fee": "入會費",
      "period": "週期",
      "trial": "試用額度"
    },
    "label": "會員資格",
    "lapsed": "續訂失敗，付款服務已放棄重試。會員可以透過付款重新加入。",
    "look": {
      "amount": "某個週期的扣款金額與此會員資格保留的價格不同。",
      "chargedAfter": "會員取消後，PayPal 仍繼續扣款。該會員資格現已徹底取消。請退還取消之後扣取的款項。",
      "selfDeleted": "付款人自行刪除了個人資料，而付款服務仍在繼續扣款。付款人已無法登入來取消。請取消該會員資格，並退還自那天起扣取的款項：具體日期見活動記錄。Adminium 沒有取消，也沒有退款。",
      "binding": "付款服務上的訂閱不是此會員資格注冊時的那一個。在有人查看之前，會員無法使用。",
      "discounted": "付款服務上有折扣生效。在有人查看之前，會員無法使用。",
      "foreign": "訂閱在付款服務上以 Adminium 從不使用的方式被更改。在有人查看之前，會員無法使用。",
      "mapping": "無法讀取該應用程式的會員資格。",
      "noMoney": "某個週期在付款服務上被標記為已付，但沒有對應的付款。",
      "other": "此會員資格有需要查看的地方。",
      "periodCount": "此方案有固定的付款次數，而會員中途更換過方案。Adminium 無法確定其中有多少次是按此方案支付的，因此沒有結束該會員資格。請核對次數，並在支付最後一次後取消。",
      "price": "付款服務收取的價格與此會員資格保留的價格不同。",
      "second": "在付款服務上發現此會員資格的第二個訂閱：它已被取消，所扣款項已退還。"
    },
    "more": "更多",
    "movePrice": {
      "body": "新價格從今天郵件發出至少 30 天後會員的第一次續訂開始生效。",
      "done": "會員將改為方案的新價格。",
      "note": "會員今天會收到一封帶有取消連結的電子郵件。使用 PayPal 的會員需在 PayPal 上同意；在此之前保持原價。",
      "submit": "改為新價格",
      "offered": "新價格已提供，僅在會員同意後生效。",
      "bodyConsent": "將提供更高的價格：從今天郵件發出至少 30 天後的首次續訂開始生效，且僅在會員同意後生效。更低的價格無需同意。",
      "noteConsent": "會員今天會收到郵件，並在登入後同意。從不同意的會員保持原價。"
    },
    "nextPlan": "自 {date} 起為 {plan}，已預訂",
    "nextPlanPlain": "自下次續訂起為 {plan}，已預訂",
    "noPeriods": "還沒有週期。",
    "notice": {
      "signup": "有一個注冊頁面處於打開狀態。會員完成之前不會扣款。",
      "signupUntil": "有一個註冊頁面開放至 {date}。會員完成之前不會扣款。",
      "request": "一份因重大理由提交的取消正在「付款 → 會員資格」中等待擁有者決定。在此期間一般終止日期有效。"
    },
    "paidThrough": "已付至 {date}",
    "pastDue": "{date} 的續訂失敗。失敗續訂規則決定會員可繼續使用多久。",
    "pastDuePlain": "上一次續訂失敗。失敗續訂規則決定會員可繼續使用多久。",
    "pause": {
      "body": "會員可使用至 {last}。自 {from} 起不再扣款，直到您恢復。恢復當天開始新的付費週期。",
      "bodyPlain": "自已付費週期結束起不再扣款，直到您恢復。恢復當天開始新的付費週期。",
      "done": "會員資格自 {date} 起暫停。",
      "donePlain": "會員資格在其週期結束時暫停。",
      "note": "暫停從會員已付費週期結束時開始。會員會收到一封電子郵件。",
      "submit": "自 {date} 起暫停",
      "title": "暫停此會員資格"
    },
    "pausedSince": "自 {date} 起暫停",
    "pausesFrom": "將自 {date} 起暫停。在有人恢復之前不會扣款。",
    "pausesUntil": "應會員要求，自 {date} 暫停至 {until}，之後自動恢復。",
    "periods": "週期",
    "periodsLabel": "此會員資格的週期",
    "priceMove": "自 {date} 起改為方案的新價格",
    "quantity": "{count} 個名額",
    "record": "Adminium 的記錄",
    "refund": {
      "ends": "退還整個週期會使該週期結束：其中的課程將被收回。",
      "which": "哪個週期"
    },
    "rehearse": {
      "band": "測試會員資格 — 只有您能看到",
      "cancels": "在付款服務上取消",
      "cancelsLine": "就像會員在那裡取消一樣：會員資格在其週期結束時終止。",
      "dispute": "對最近一筆付款發起爭議",
      "disputeLine": "對最近一個已付週期發起測試爭議。",
      "done": "已完成：{step}。會員面板顯示新的狀態。",
      "endTrial": "立即結束試用",
      "endTrialLine": "試用立即結束，就像在最後一天結束一樣。",
      "fails": "讓下一次續訂失敗",
      "failsLine": "測試卡被拒絕；失敗續訂規則生效。",
      "givesUp": "讓付款服務放棄",
      "givesUpLine": "服務不再重試失敗的續約；會員資格失效。",
      "label": "測試面板",
      "live": "演練需要測試模式。您的真實會員永遠不會受到影響。",
      "next": "跳到下一次續訂",
      "nextLine": "續訂已付款；新週期開始。",
      "nextLinkLine": "下一個付款連結週期現在被記為待付。",
      "pay": "支付失敗的款項",
      "payLine": "會員用一張可用的測試卡支付失敗的續訂。",
      "sample": "範例會員",
      "title": "演練"
    },
    "renews": "於 {date} 續訂 · {amount} · {way}",
    "renewsLink": "透過付款連結續訂 · {amount} · 自 {date} 起的週期",
    "resume": {
      "body": "新的付費週期從今天開始。會員會收到一封電子郵件。",
      "done": "會員資格已恢復。",
      "title": "恢復此會員資格"
    },
    "row": {
      "disputed": "爭議未結：結案時再決定",
      "due": "自 {date} 起待付",
      "failed": "續訂失敗",
      "failedWhy": "續訂失敗：{message}",
      "disputedOn": "爭議於 {date} 發起：結案時再決定"
    },
    "state": {
      "disputed": "有爭議",
      "due": "待付",
      "failed": "失敗",
      "open": "進行中",
      "paid": "已付",
      "refunded": "已退款",
      "void": "作廢"
    },
    "status": {
      "current": "有效",
      "ended": "已結束",
      "ending": "即將結束",
      "firstPayment": "等待首次付款",
      "scheduled": "稍後開始",
      "lapsed": "已失效",
      "pastDue": "逾期",
      "paused": "已暫停",
      "pausing": "即將暫停",
      "signupClosed": "注冊已關閉",
      "signupOpen": "注冊進行中",
      "trial": "試用"
    },
    "step1": "第 1 步，共 2 步",
    "step2": "第 2 步，共 2 步",
    "test": "測試",
    "testBand": "測試會員資格 — 僅範例數據",
    "trialCard": "試用於 {date} 結束 · 首次扣款 {amount} · {way}",
    "startsOn": "{date} 開始 · 首次收款 {amount} · 在此之前不收費，也不開放",
    "trialNoCard": "試用於 {date} 結束 · 尚未綁定卡",
    "undoCancel": {
      "body": "會員資格將照常於 {date} 續訂。",
      "bodyPlain": "會員資格將照常續訂。",
      "done": "已復原取消。"
    },
    "undoPause": {
      "body": "自 {date} 起預訂的暫停將被復原。會員資格照常續訂。",
      "done": "已復原暫停。"
    },
    "way": {
      "desk": "前台",
      "link": "付款連結",
      "online": "在線 · {service}",
      "trial": "無卡"
    },
    "every": {
      "day": "{count, plural, other {# 天}}",
      "week": "{count, plural, other {# 週}}",
      "month": "{count, plural, other {# 個月}}",
      "year": "{count, plural, other {# 年}}"
    },
    "graceEnds": "寬限期於 {date} 結束：在此之前會員仍可使用。",
    "upgrade": {
      "title": "立即升級",
      "submit": "立即升級",
      "dueNow": "現在應付",
      "until": "用於截至 {date} 的天數",
      "then": "之後每期",
      "note": "現在應付的是單獨的一期，可在前台或透過付款連結支付。付清後會員即轉到新方案。",
      "done": "已升級到 {plan}。應付款項付清後，會員即轉到該方案。"
    },
    "letter": {
      "title": "記錄透過信件或郵件收到的取消",
      "day": "收到日期",
      "late": "收到時間不能晚於現在。",
      "time": "時間",
      "kind": "取消類型",
      "ordinary": "一般",
      "ordinaryHint": "在收到時所處週期結束時，或在最短期限結束時。",
      "extraordinary": "因重大理由",
      "extraordinaryHint": "一般終止日期會立即設定；由擁有者決定該理由。",
      "reason": "會員給出的理由",
      "reasonHelp": "只有擁有者可以閱讀。切勿填寫會員未提及的疾病。",
      "reasonMissing": "請填寫理由。",
      "endsOn": "要求的終止日期",
      "endsOnHelp": "留空表示盡早終止。",
      "mail": "會員將收到一封郵件回執，包含收到時間和會員資格終止日期。",
      "submit": "記錄取消",
      "doneSerious": "已記錄。一般終止日期已設定，將由擁有者決定重大理由。",
      "donePlain": "取消已記錄。",
      "done": "取消已記錄：會員資格於 {date} 終止。"
    },
    "cancelledForm": "於 {date} 透過取消頁面在未登入的情況下取消。會員將在終止前 3 天收到郵件。",
    "cancelledLetter": "透過 {date} 收到的信件或郵件取消。",
    "cancelledMember": "會員於 {date} 取消。",
    "offer": {
      "waiting": "已提供自 {date} 起的新價格 {amount}：會員尚未同意，在同意前保持 {previous}。",
      "accepted": "會員已於 {date} 同意新價格 {amount}。"
    },
    "serviceSaid": "付款服務的答覆：「{reason}」"
  }
} as const;
