// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/addOns.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "notInstalled": {
    "title": "尚未安裝此 Add-on",
    "body": "您開啟的頁面屬於某個 Add-on，但該 Add-on 未安裝於此伺服器，或已被關閉。管理員可以在管理後台中安裝它。"
  },
  "unknown": {
    "title": "頁面不存在",
    "body": "此 Add-on 已安裝，但在該位址下沒有頁面。"
  },
  "retry": "重試",
  "noBundle": {
    "title": "無法載入此頁面",
    "body": "該 Add-on 宣告了此頁面，卻沒有附帶它指向的檔案。重新安裝或升級到較新的版本即可解決。"
  },
  "failed": {
    "title": "無法載入此頁面",
    "body": "無法取得該 Add-on 的程式碼，或其內容與安裝時記錄的指紋不符。其中的程式碼未被執行。"
  },
  "refused": {
    "body": "頁面程式碼已載入，但伺服器拒絕了它的一個請求：{reason}"
  },
  "crashed": {
    "body": "頁面程式碼已載入，但因發生錯誤而停止：{reason}"
  },
  "listFailed": {
    "body": "無法讀取已安裝的 Add-on 清單，因此無法確定此頁面應載入哪個檔案。"
  },
  "tooOld": {
    "title": "此頁面需要較新版本的 Adminium",
    "body": "此附加元件的頁面是為比目前更新的 Adminium 版本所建置。更新 Adminium 後即可開啟；頁面中的任何內容都未執行。"
  },
  "accounts": {
    "notice": {
      "connectedTitle": "{person} 連接了一個帳戶",
      "connectedBody": "{person} 現已以 {account} 連接到 {provider}。",
      "refusedTitle": "{provider} 拒絕了此伺服器的應用程式",
      "refusedBody": "請檢查為 {provider} 儲存的用戶端 ID 和密鑰。無需任何人重新連接：應用程式被接受後，連線會自動恢復。",
      "clashTitle": "{person} 的行事曆有衝突",
      "clashBody": "{person} 行事曆中的忙碌時間現在與一筆預約重疊。開啟該預約以改期或保留。",
      "staleTitle": "已移除 {person} 的忙碌時間",
      "staleBody": "{person} 已 7 天未重新連線，因此其行事曆不再佔用時間。",
      "removedTitle": "{person} 刪除了行事曆 {calendar}",
      "removedBody": "該行事曆在一週內被刪除兩次，因此預約不再寫入 {person} 的行事曆，直到其重新開啟。",
      "remadeTitle": "已重新建立行事曆 {calendar}",
      "remadeBody": "該行事曆已從 {person} 的帳戶中刪除，因此已連同即將到來的預約重新建立。",
      "silentTitle": "{person} 行事曆的變更延遲到達",
      "silentBody": "即時更新已停止，變更將隨定期檢查到達，大約在 12 分鐘內。",
      "secretEndingTitle": "{provider} 用戶端密碼將於 {date} 到期",
      "secretEndingBody": "請在此日期前建立新的用戶端密碼並貼到設定指南中，否則所有 {provider} 連線都會停止。不需要任何人重新連結。",
      "unreadableTitle": "{person} 的一個日曆已無法讀取",
      "unreadableBody": "該日曆已被刪除或不再共用，因此已從計為忙碌的日曆中移除，不再佔用 {person} 的時段。其他日曆仍會佔用。",
      "namesLeftTitle": "{person} 的行事曆可能仍顯示客戶姓名",
      "namesLeftBody": "在此連線結束前，未能從 {calendar} 行事曆中移除部分活動。請 {person} 在該行事曆中刪除它們。",
      "accessTitle": "請自行在 {provider} 結束存取權",
      "accessBody": "{account} 的連結已在此處刪除，但 {provider} 沒有確認存取權已結束。請在那裡登入，開啟已連結應用程式的清單並移除此應用程式。",
      "accessBodyAt": "{account} 的連結已在此處刪除，但 {provider} 沒有確認存取權已結束。請在 {url} 登入並移除此應用程式。"
    }
  },
  "answers": {
    "refused": {
      "title": "有一筆記錄無法依 {addOn} 更新",
      "body": "{table}，記錄 {row}：資料庫拒絕了 {addOn} 回報的內容。{addOn} 本身的資料是最新的。稽核日誌列出了所有受影響的記錄。",
      "bodyReason": "{table}，記錄 {row}：{reason} {addOn} 本身的資料是最新的。稽核日誌列出了所有受影響的記錄。"
    }
  },
  "books": {
    "notice": {
      "holdTitle": "目前沒有內容傳送到 {company}",
      "holdSignIn": "需要有人重新登入記帳服務。等待中的內容會保留，之後自動傳送。",
      "holdSetup": "記帳服務拒絕了此伺服器的應用程式。請檢查設定指南中的用戶端 ID 和密鑰。",
      "holdPermission": "該登入在您的帳簿中不再擁有所需權限。請在那裡重新授予，或使用其他帳戶登入。",
      "holdCompany": "目前登入的帳戶無法存取這家公司。請用可以存取的帳戶登入。不會向其他公司傳送任何內容。",
      "holdSetting": "需要先在您的記帳服務中變更一項設定。記帳頁面會說明是哪一項。之後等待中的內容會自動傳送。",
      "holdSwitchedOff": "記帳附加元件已關閉。等待中的內容會保留，直到重新開啟。",
      "holdCopied": "這看起來是已連結伺服器的副本。兩者中只有一個可以傳送。請開啟帳簿並指明是哪一個。",
      "holdRestored": "已還原備份。再次傳送之前，請先檢查等待中的內容。",
      "holdAway": "此伺服器停止運作超過一天，而且無法查明這段時間向您的帳簿傳送了什麼。請先在帳簿中核對，再確認此伺服器是否可以繼續。",
      "holdOther": "此伺服器曾停止運作，而在此期間有內容以它的名義傳送：{number} 已在您的帳簿中，但此伺服器對此毫無記錄。它可能是一個舊副本。兩者中只有一個可以傳送。請開啟帳簿並指明是哪一個。",
      "holdStopped": "帳簿中的金額與傳送的不同。在您查看之前，一切都會等待。",
      "holdPaused": "傳送已被手動暫停。有人重新開啟後會繼續。",
      "slowTitle": "{company} 已有六小時沒有接收任何內容",
      "slowBody": "記帳服務忙碌或無法連線。等待中的內容會保留並自動傳送。不會重複傳送。",
      "slowGapBody": "此伺服器停止運作超過一天，目前無法查明這段時間向您的帳簿傳送了什麼。在查明之前不會傳送任何內容。如果一天內仍無法查明，將會詢問您。",
      "slowAppTitle": "部分用於記帳的紀錄無法讀取",
      "slowAppBody": "六小時以來，未能收集到屬於 {company} 的全部內容。每十分鐘會重試一次。請檢查資料庫連線。",
      "needsTitle": "{count, plural, other {有 # 筆記帳項目需要您處理}}",
      "needsBody": "它們尚未傳送到 {company}。請開啟帳簿查看原因和處理方式。",
      "unsureTitle": "{count, plural, other {有 # 筆記帳項目尚無回覆}}",
      "unsureBody": "已等待數小時。我們會繼續在 {company} 中尋找，不會重複傳送。您暫時無需操作。",
      "changedTitle": "{count, plural, other {帳簿中有 # 筆項目已不一致}}",
      "changedBody": "它們在 {company} 中被變更、作廢、刪除或重複，或傳送後在此處被變更。我們不會變更那裡的任何內容。",
      "asksTitle": "帳簿正在等待您的回答",
      "asksBody": "{company} 的一個開關已開啟，但有一個相關問題尚未回答。在回答之前，不會傳送其中任何內容。",
      "personTitle": "現在由另一個帳戶登入 {company}",
      "personBody": "已連結 {account}，取代之前的帳戶。如果您不認識它，請在附加元件中斷開連結。",
      "lookTitle": "傳送到 {company} 的內容已有數天未核對",
      "lookBody": "我們每晚都會查看已傳送的內容在那邊是否保持不變。這項檢查已連續三天失敗，因此變更、刪除或重複將不會被發現。",
      "clockTitle": "沒有內容傳送到 {company}：此伺服器的時鐘不準",
      "clockBody": "此伺服器與其資料庫的時鐘相差超過兩分鐘。傳送會等到兩者一致，以免任何內容被傳送兩次。"
    },
    "refused": {
      "gone": "此內容已不在這裡。請重新載入頁面。",
      "closed": "此帳簿在這裡已關閉。請先重新開啟。",
      "down": "目前無法連線到記帳服務。請過幾分鐘再試。",
      "busy": "正在傳送或產生內容。請過一分鐘再試。",
      "settings": "附加元件的設定還缺少內容：{settings}。請填寫後再試。",
      "otherCompanyOpen": "這裡還開著另一套帳簿。請先關閉它。",
      "noAccount": "記帳帳戶已中斷連線。請在附加元件中重新連線。",
      "badDay": "這個日期在這裡不能使用。請選擇其他日期。",
      "beforeStart": "這裡的帳簿從{day}開始。請選擇這一天或之後的日期。",
      "nameDiffers": "公司現在的名稱與您看到的不同。請重新載入頁面並再次確認。",
      "customerFields": "此檔案需要您客戶的下列資料：{fields}。請查看並同意這份清單，然後重新開啟帳簿。",
      "customerFieldsNone": "此檔案不再需要您客戶的任何資料。請重新載入頁面，然後重新開啟帳簿。",
      "notByFile": "此帳簿會傳送到服務，因此沒有檔案可產生。",
      "monthNotOver": "{month}還沒有結束。月份結束後才能產生檔案。",
      "monthNotIn": "{apps} 尚未收集完{month}的最後幾天。當地最後一天結束後會自動完成。請過一小時再試。",
      "openProblems": "{count, plural, other {{month}還有 # 筆項目等待您處理：{numbers}。請先處理，或產生不含它們的檔案。}}",
      "nothingToWrite": "{month}沒有新內容可寫入。能寫入的已在檔案中。",
      "noFileMade": "無法寫入{month}的檔案。沒有遺失任何內容：所有項目都在等待，之前的檔案也已保留。請檢查附加元件的設定，然後再試。",
      "held": "傳送目前已停止。請開啟帳簿查看原因，並先讓傳送繼續。",
      "handedAlready": "此檔案已標記為已交付。新內容會進入下一個檔案。",
      "noAnswerYet": "{count, plural, other {還有 # 筆項目沒有收到記帳服務的答覆。請等待，或仍然關閉並自行到那裡查看。}}",
      "noSuchAccount": "為「{line}」選擇的科目不在您的帳簿中。請選擇其他科目。",
      "noTaxHere": "「{line}」不需要稅碼。請留空。",
      "noSuchTaxCode": "為「{line}」選擇的稅碼不在您的帳簿中。請選擇其他稅碼。",
      "otherRate": "為「{line}」選擇的稅碼稅率不同。請選擇稅率相同的稅碼。",
      "noRate": "無法確定「{line}」的稅率。請選擇標明稅率的稅碼。",
      "needsAnswer": "關於此開關還有一個問題未回答。請先回答，然後再開啟。",
      "wentAlready": "從{day}起已有內容進入帳簿，或已有人作出決定。因此第一天維持不變。沒有變更任何內容。",
      "changed": "此內容在這段期間已變更。請重新載入頁面，再看一次，然後決定。",
      "cardsWent": "禮物卡已依您之前的選擇進入帳簿，因此這個回答維持不變。換成其他回答，它們的稅會缺少或重複計算。如果必須變更，請詢問您的稅務顧問。",
      "notClosed": "只有所屬月份在帳簿中已結帳的項目，才能記到其他日期。",
      "noReason": "請寫明原因。",
      "noTestPayment": "此項目不是因測試付款而未計入的，因此沒有可計入的內容。",
      "endsByItself": "原因消除後，此停止會自動結束。您不需要做任何事。",
      "stuck": "此項目目前無法傳送。請開啟它，查看問題所在和處理方式。",
      "cannot": "此項目無法這樣處理。請重新載入並再看一次。",
      "goesByItself": "這裡沒有需要手動處理的內容。它會自動入帳，或者正在等待您的同意。",
      "seenInComparison": "這是在應用程式中變更的，不是在記帳服務中變更的。請開啟該月的比對，在那裡將其標為已查看。"
    },
    "stuck": {
      "noMatch": "尚未為「{line}」選擇科目。請在「科目對應」中選擇，之後 {number} 會繼續。",
      "notMatched": "帳簿中已沒有 {number} 使用的某個科目或稅碼。請在「科目對應」中重新選擇，之後 {number} 會繼續。",
      "targetMissing": "{number} 所屬的發票已不在帳簿中。請在那裡還原發票並重新傳送 {number}，或將其排除。",
      "refused": "記帳服務沒有接受 {number}。請在那裡查找原因，然後重新傳送。或在那裡手動輸入，並在這裡排除。",
      "noNumber": "此內容沒有編號，而帳簿需要編號。請在應用程式中加上編號，然後傳送。",
      "tooLong": "編號 {number} 對帳簿來說太長。請在應用程式中縮短，或在那裡手動輸入，並在這裡排除。",
      "zeroDay": "帳簿不接受合計為零的一天。如有需要，請在那裡手動輸入 {number}，並在這裡排除。",
      "baseMissing": "{number} 所屬的項目不在帳簿中。請先傳送那一筆，或將這一筆也排除。",
      "rowTaken": "其中一部分已在另一個項目中。請排除兩者之一。",
      "changedSince": "{number} 在有人同意之後被變更。請再看一次，然後傳送。",
      "noAnswer": "記帳服務一直沒有答覆是否接受了 {number}。請在那裡查找。然後在這裡說明它已存在，或讓系統重新查找。",
      "notThere": "{number} 早於您在這裡的第一天，而且在帳簿中沒有找到。系統不會建立它。請在那裡手動輸入，或將其排除。",
      "differs": "{number} 在帳簿中的金額不同。請在那裡更正，或在這裡說明兩者相同。",
      "twice": "{number} 在帳簿中出現了兩次。請在那裡刪除一筆，然後讓系統重新查找。",
      "void": "{number} 在帳簿中已作廢。請在那裡還原，或在這裡排除。",
      "numberUsed": "編號 {number} 在帳簿中屬於其他內容。請變更其中一個，或在這裡說明兩者相同。",
      "notInFile": "檔案無法寫入 {number}。請在應用程式中修改，或手動輸入並在這裡排除。",
      "sums": "{number} 的金額對不上，因此沒有傳送。請在應用程式中檢查明細和付款。",
      "planLimit": "您的記帳服務方案目前不允許更多項目，因此 {number} 未被接受。請在那裡升級方案或等到下個月，然後重新傳送。或在那裡手動輸入，並在這裡排除。"
    },
    "check": {
      "someOrders": "一筆或多筆訂單",
      "orderTotal": "{orders}：訂單各部分的總和與總額不符。請在應用程式中更正，或將訂單移出當天。",
      "orderPaid": "{orders}：應用程式記錄的已付金額與付款總和不符。請檢查付款，或將訂單移出當天。",
      "refundTotal": "{orders}：退款中各部分的退回金額總和與實際退款金額不符。請在應用程式中更正，或將訂單移出當天。",
      "orderState": "{orders}：應用程式沒有向帳簿說明該訂單的狀態。請變更狀態，或將訂單移出當天。",
      "orderRate": "{orders}：該訂單有稅額，但缺少稅率。請在應用程式中填寫稅率，或將訂單移出當天。",
      "currency": "{orders}：同一筆訂單中有兩種貨幣。請在應用程式中更正，或將訂單移出當天。",
      "dayPayments": "{orders}：某筆付款計入了當天，但在訂單中沒有找到，或者相反。請檢查訂單的付款，或將訂單移出當天。",
      "daySales": "{orders}：某筆銷售計入了當天，但沒有找到，或者相反。請檢查訂單，或將其移出當天。",
      "daySides": "{orders}：銷售額與付款額的合計不一致。請檢查訂單，或將其移出當天。",
      "sample": "{orders}：這是範例資料或測試，絕不會進入帳簿。請將其移出當天。",
      "invoiceLines": "{orders}：發票明細的總和與發票金額不符。請在應用程式中更正，或將其排除。",
      "invoiceTotal": "{orders}：發票的淨額與稅額總和與總額不符。請在應用程式中更正，或將其排除。",
      "party": "{orders}：發票上沒有客戶。請在應用程式中加上客戶，之後它會繼續。如果客戶已被移除，請將它傳送到彙總聯絡人，或手動記入帳簿並在此處將它設為不計入。",
      "customerRemoved": "{orders}：在它進入帳簿之前，客戶已在應用程式中被移除。它不會再自動傳送。請將它傳送到彙總聯絡人，或手動記入帳簿並在此處將它設為不計入。",
      "creditCustomerRemoved": "{orders}：在這張折讓單進入帳簿之前，客戶已在應用程式中被移除。它不會再自動傳送。請不帶姓名傳送，它會歸到帳簿中已有的發票。或手動記入並在此處將它設為不計入。"
    },
    "refund": {
      "unnamed": "{order}：退款中有 {sum} 屬於未註明金額的部分，例如運費或禮品卡，已記入這些部分。",
      "more": "{order}：實際退款比其註明的退回金額多 {sum}，已記入訂單的其餘部分。",
      "less": "{order}：實際退款比其註明的退回金額少 {sum}，各稅率的金額已相應減少。"
    },
    "why": {
      "dayNotOver": "這一天還沒有結束。結束後會自動進入帳簿。",
      "nextDay": "會隨下一天自動進入帳簿。",
      "nextLook": "這一天仍在收集中。會自動傳送。",
      "onItsWay": "正在傳送到帳簿。您不需要做任何事。",
      "needsYes": "正在等待您同意。請查看，然後傳送或排除。",
      "needsYou": "已卡住，需要您處理。請開啟項目查看原因。",
      "closedMonth": "所屬月份在帳簿中已結帳。請記到未結帳月份的某一天，或將其排除。",
      "correctionsOff": "它在傳送之後被變更，而更正功能已關閉。請開啟更正功能。或者在帳簿中手動改正，然後在這裡說明已處理。",
      "rowGone": "它在帳簿中，但在這裡已被刪除。如果有誤，請在帳簿中手動改正，然後在這裡說明已處理。",
      "sample": "它在帳簿中，但在這裡算作範例資料。請在帳簿中手動撤銷，然後在這裡說明已處理。",
      "tooOld": "時間太久，無法再收集。請手動登錄帳簿，然後在這裡說明已處理。",
      "changed": "它在傳送之後在這裡被變更。請在帳簿中手動改正，然後在這裡說明已處理。",
      "changedSums": "它在傳送之後在這裡被變更。傳送時為 {before}，現在為 {after}。請確認帳簿中為 {after}，然後在這裡說明已處理。",
      "leftOut": "有人把它排除了。如果應該入帳，請把它放回去。如果不應該，請在這裡說明已處理。",
      "testPayment": "它只有一筆測試付款，所以不在帳簿中。如果是真實銷售，請說明，它會隨下一天一起入帳。您可以撤回這項說明。如果只是試用，請在這裡說明已處理。",
      "open": "帳簿中有這一項，但銷售額與付款額還不相等。",
      "incomplete": "這裡缺少日期或幣別。補上後，它會自動進入帳簿。",
      "noOrder": "這筆付款沒有註明訂單，所以沒人知道它是為了什麼。請把它連結到對應的訂單。或者手動登錄帳簿，然後在這裡說明已處理。",
      "notSent": "這張發票從未寄出。請寄出它，或者從中移除這筆付款。",
      "otherCurrency": "它在帳簿中的幣別與這裡不同。請在帳簿中手動改正，然後在這裡說明已處理。",
      "byHand": "您已手動改正帳簿，但之後它在這裡被變更。請比較兩者，然後在這裡再次說明已處理。",
      "byHandSums": "您已手動改正帳簿，但之後它在這裡被變更。傳送時為 {before}，現在為 {after}。請確認帳簿中為 {after}，然後在這裡再次說明已處理。",
      "realSale": "它只有一筆測試付款。它在帳簿中，是因為有人說這是真實銷售。",
      "noWay": "這筆禮品卡記錄沒有寫明付款方式，因此沒有傳送。請手動記入帳簿，然後在這裡確認您已處理。",
      "beforeStart": "它的日期早於帳簿的起始日，所以絕不會自動入帳。如果這筆錢是後來才收到的，請改為實際收到的日期，它就會自動進入帳簿。如果日期無誤，請確認帳簿中已有這一筆，然後在這裡說明已處理。",
      "notAsThen": "帳簿開始時它就在這裡，之後被刪除或變更了。如果有人用較晚的日期重新輸入，帳簿中可能會有兩筆同樣的錢。如有錯誤，請在帳簿中手動改正，然後在這裡說明已處理。",
      "notEntered": "這筆銷售的款項沒有全部輸入應用程式。依照您的選擇，這部分銷售不在帳簿中。",
      "cardsDiffer": "禮品卡的餘額與帳簿中的欠款不同，這裡也沒有其他行說明原因。請將禮品卡的歷史記錄與這些日期的項目進行比較，手動記入差額，然後在這裡確認您已處理。"
    },
    "leftOut": {
      "gone": "在傳送之前已在應用程式中撤銷。不需要處理。",
      "beforeStart": "早於您在這裡的第一天。不會傳送，因為這部分由您自行輸入。",
      "opening": "這是您第一天的前一晚仍未結清的內容。僅供核對，絕不會傳送。",
      "nothing": "全部合計為零。沒有可傳送的內容。",
      "less": "這是在您的第一天之前退還的。僅在這裡保存，絕不會傳送。",
      "nothingOpen": "您第一天的前一晚沒有任何未結清的內容。無需處理。",
      "changed": "您已排除這一天，之後它的數字在這裡被變更。請傳送差額；如果帳簿已經正確，請將其排除。",
      "changedSums": "您已排除這一天，之後它的數字在這裡被變更。原來合計 {before}，其中稅額 {taxBefore}；現在合計 {after}，其中稅額 {taxAfter}。請傳送差額；如果帳簿已經正確，請將其排除。",
      "changedSplit": "您已排除這一天，之後它的數字在這裡被變更。合計仍為 {after}，其中稅額 {taxAfter}，但銷售或付款方式的劃分不同了。請傳送差額；如果帳簿已經正確，請將其排除。"
    },
    "line": {
      "atRate": "{line}（{rate}）",
      "sales": "銷售",
      "delivery": "配送",
      "packs": "套票",
      "memberships": "會員",
      "cards": "禮物卡",
      "open": "預付或未付款項",
      "tips": "小費",
      "rounding": "捨入差額",
      "over": "現金長短款",
      "cash": "現金",
      "card": "銀行卡",
      "transfer": "銀行轉帳",
      "online": "線上付款",
      "exempt": "免稅銷售",
      "reverseCharge": "反向課稅",
      "cardsOther": "更正或終止的禮品卡"
    },
    "collectiveContact": "其他客戶",
    "customer": {
      "name": "姓名",
      "email": "電子郵件",
      "address": "地址",
      "taxNumber": "稅號",
      "country": "國家/地區"
    },
    "proof": {
      "equal": "一致：帳簿中有應用程式所記錄的一切。",
      "equalSeen": "{count, plural, other {一致。其中 # 行是手動處理的。}}",
      "differs": "尚不一致。清單會說明缺少什麼以及接下來會怎樣。",
      "undated": "{count, plural, other {有 # 行沒有日期，列在各月份旁邊。}}",
      "undatedMore": "超過 {count} 行沒有日期。其中最新的列在各月份旁邊。",
      "cardsNotSent": "在 {app} 中售出的禮品卡不會傳送：{month} {count} 張，共 {sum}。請手動記入帳簿。",
      "cardsEqual": "禮品卡相符：帳簿中的欠款與卡內餘額相同。",
      "cardsDiffer": "禮品卡與帳簿還不相符：相差 {sum}，涉及 {apps}。請將禮品卡的歷史記錄與這些日期的項目進行比較。",
      "cardsNotAll": "禮品卡與已傳送的內容相符。但 {apps} 在日期未傳送期間售出或使用了禮品卡：{sum}，請手動記入帳簿。",
      "cardsWait": "禮品卡尚未比較：{apps} 的日期還沒有核對過。"
    }
  },
  "dataKit": {
    "partFailed": "頁面的這個部分無法載入。請重新載入頁面後再試。"
  },
  "offline": {
    "name": "沒有訊號",
    "made": "記錄於 {time}",
    "refused": "未被接受：{reason}",
    "old": "已是幾天前的記錄，因此不會自動傳送。",
    "sending": "正在傳送",
    "waits": "有訊號後會自動傳送",
    "sure": "從這支手機上移除？它不會被傳送。",
    "takeOff": "移除",
    "keep": "保留",
    "tell": "告訴辦公室",
    "sendOld": "仍要傳送",
    "nothing": "這支手機上現在沒有保存任何內容。",
    "nothingMore": "沒有訊號時，此頁面無法在這裡開啟。",
    "memory": "沒有訊號時儲存的內容會在關閉此頁面後遺失。",
    "asOf": "伺服器沒有回應。您看到的是 {time} 的內容。",
    "newerWaits": "全部傳送後即可開啟此頁面的新版本。",
    "newer": "此頁面有新版本。",
    "openNewer": "開啟",
    "count": "{count, plural, =0 {沒有等待傳送的內容} other {# 筆記錄等待傳送}}",
    "countRefused": "{count, plural, other {# 筆未被接受}}",
    "title": "等待傳送"
  },
  "kept": {
    "away": "沒有訊號。此頁面從您的手機開啟，內容截至 {time}。",
    "back": "訊號已恢復。",
    "whole": "開啟完整的 Adminium",
    "refused": {
      "title": "請重新登入",
      "body": "這支手機上保存的內容已刪除。未傳送的記錄仍在這裡，用同一個人的帳號登入後會傳送。",
      "open": "登入"
    },
    "elsewhere": {
      "title": "此頁面需要網路連線",
      "body": "目前沒有訊號。這支手機上保存的內容不需訊號也能開啟。",
      "open": "開啟已保存的內容"
    },
    "noAnswer": "沒有訊號，您的手機上也沒有保存這項內容。",
    "stranded": {
      "title": "有些記錄無法再傳送",
      "body": "這部裝置上有 {count, plural, other {# 筆記錄}}來自已不在您選單中的頁面。它們不會再被傳送，登出時會刪除。"
    }
  },
  "rowsLeft": {
    "title": "{name} 有未完成的事項",
    "body": "未得到其答覆就已儲存的列仍在等待，Adminium 不再自動詢問：{rows}。請開啟「附加元件」頁面查看，並處理或關閉它們。"
  },
  "ruleStops": {
    "title": "無法就 {table} 詢問 {name}",
    "switchedOff": "它對保存 {table} 的應用程式已關閉。在那裡儲存的列正在等待：{rows}。為該應用程式開啟它，這些列就會得到處理；也可以在「附加元件」頁面關閉這些列。",
    "notConnected": "它不再與保存 {table} 的應用程式相連。在那裡儲存的列正在等待：{rows}。重新連接後，這些列就會得到處理；也可以在「附加元件」頁面關閉這些列。",
    "ruleOff": "它在 {table} 上的規則已關閉。先前在那裡儲存的列正在等待：{rows}。開啟該規則，這些列就會得到處理；也可以在「附加元件」頁面關閉這些列。",
    "invalid": "它在 {table} 上的規則引用了附加元件沒有的內容。在那裡儲存的列正在等待：{rows}。更新應用程式或附加元件，或修改規則，這些列就會得到處理。也可以在「附加元件」頁面關閉這些列。"
  }
} as const;
