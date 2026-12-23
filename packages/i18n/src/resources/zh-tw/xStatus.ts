// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/xStatus.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "steps": "進度",
  "allSteps": "全部步驟",
  "state": {
    "done": "已完成",
    "now": "目前",
    "next": "尚未開始",
    "stopped": "到此結束"
  },
  "yes": "是",
  "no": "否",
  "more": "還有更多內容未在此顯示。",
  "zone": "時間為商家當地時間（{zone}）。",
  "private": "任何擁有此連結的人都可以檢視此頁面。",
  "dead": {
    "title": "此連結已失效",
    "body": "它可能已到期，或已被新的連結取代。請向傳送連結的商家索取新連結。"
  },
  "ask": {
    "thanks": "謝謝",
    "thanksBody": "您的答覆已收到。",
    "answered": "此項已答覆",
    "answeredBody": "以下方的答覆為準。",
    "changed": "內容有變更",
    "changedBody": "尚未傳送任何內容。請重新查看，並對現在顯示的內容作出答覆。",
    "newer": "有較新的版本",
    "newerBody": "您剛才看的版本已失效，由此版本取代。",
    "expired": "已失效",
    "expiredBody": "有效期限已過。請向商家索取新的版本。",
    "gone": "已無需答覆",
    "goneBody": "商家已將其撤回。您會收到新的版本或來電。",
    "call": "此金額請致電商家",
    "callBody": "較大金額由商家當面或以電話確認。您的選擇已保留。",
    "tries": "請稍候",
    "triesBody": "嘗試次數過多。請十分鐘後再試，或致電商家。",
    "offline": "沒有網路連線",
    "offlineBody": "您的選擇已保留。恢復連線後請再次傳送：只計一次。",
    "added": "新增：{name}",
    "price": "{name}：{now}，原為 {before}",
    "reworded": "說明有變：{name}",
    "removed": "已移除：{name}",
    "changes": "變更內容",
    "picture": "{name} 的圖片 {n}",
    "chosen": "已選",
    "tax": "含稅 {amount}",
    "before": "您先前已同意 {before}。合計將為 {all}。",
    "valid": "有效期限至 {day}。",
    "terms": "商家條款",
    "over": "此金額商家請您致電確認。",
    "declining": "您即將拒絕此處的全部內容。",
    "decline": "拒絕",
    "declineAll": "全部拒絕",
    "sending": "正在傳送您的答覆…",
    "every": "請對每一項選擇「是」或「否」。",
    "still": "尚未選擇：{names}",
    "close": "關閉",
    "ranOut": "已失效。請向商家索取新的版本。",
    "done": "此項已答覆。",
    "how": {
      "link": "於 {at} 在此答覆。",
      "phone": "於 {at} 電話記錄。",
      "counter": "於 {at} 到店記錄。",
      "message": "根據 {at} 的訊息記錄。"
    },
    "saidNone": "您拒絕了全部內容。",
    "saidSome": "您同意了 {all} 項中的 {yes} 項。",
    "yes": "您選擇了「是」",
    "no": "您選擇了「否」",
    "mind": "改變主意了？請盡快致電：工作可能已經開始。",
    "print": "列印",
    "apart": "只有同意全部內容時才會扣減「{name}」。其他情況請致電商家。"
  },
  "pay": {
    "due": "待付款",
    "go": "立即付款",
    "not": "目前無法線上付款。您可以直接向商家付款。"
  },
  "say": {
    "title": "聯絡",
    "about": "關於哪一項？",
    "call": "請打電話給我",
    "question": "提問",
    "count": "{n}/{max} 個字元。",
    "notAnswer": "這不是答覆。您的選擇已保留。",
    "send": "傳送問題",
    "called": "商家已知道您希望接到電話。您仍可在此答覆。",
    "calledPlain": "商家已知道您希望接到電話。",
    "asked": "您的問題已傳送。",
    "offline": "未能傳送。請檢查網路連線後再試。"
  },
  "busy": {
    "title": "目前無法顯示此頁面",
    "body": "您的連結仍然有效。請等待一分鐘，然後再試一次。"
  }
} as const;
