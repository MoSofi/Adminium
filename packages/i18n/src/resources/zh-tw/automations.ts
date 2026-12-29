// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/automations.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "rules": {
    "title": "自動化規則",
    "subtitle": "在事情發生時自動觸發工作流程。",
    "new": "新增規則",
    "empty": {
      "title": "還沒有規則",
      "body": "建立一條規則，讓步驟在事情發生時自動執行。"
    },
    "none": "選擇一條規則以檢視其流程"
  },
  "kpi": {
    "activeRules": "啟用中的規則",
    "runsToday": "今日執行",
    "successRate": "成功率",
    "timeSaved": "節省時間（月）"
  },
  "filter": {
    "all": "全部",
    "active": "啟用",
    "paused": "已暫停"
  },
  "card": {
    "runs": "次執行",
    "success": "成功率",
    "never": "從未執行",
    "toggle": "切換"
  },
  "status": {
    "active": "啟用",
    "paused": "已暫停"
  },
  "flow": {
    "steps": "{count, plural, other {# 個步驟}}",
    "saves": "每次執行節省 {time}",
    "runs30d": "30 天執行",
    "success": "成功率",
    "test": "測試",
    "running": "執行中",
    "noSample": "沒有可用於測試的記錄 — 請先新增一筆",
    "menu": "規則操作"
  },
  "menu": {
    "rename": "重新命名",
    "duplicate": "複製",
    "delete": "刪除"
  },
  "delete": {
    "title": "刪除 {name}？",
    "body": "執行紀錄會一併刪除，且無法復原。",
    "confirm": "刪除",
    "cancel": "取消"
  },
  "save": {
    "unsaved": "有未儲存的變更",
    "saving": "儲存中…",
    "saved": "已全部儲存",
    "action": "儲存"
  },
  "guard": {
    "title": "不儲存就離開？",
    "body": "你對這條規則的變更將會遺失。",
    "stay": "繼續編輯",
    "leave": "離開"
  },
  "toast": {
    "saved": "規則已儲存",
    "enabled": "{name} 已啟用",
    "paused": "{name} 已暫停",
    "incomplete": "先完成「{step}」，再啟用這條規則",
    "duplicated": "已複製 {name}",
    "deleted": "已刪除 {name}",
    "failed": "未能儲存 — {reason}",
    "unfilled": "「{step}」會原樣傳送 {names} — 沒有內容填入它"
  },
  "canvas": {
    "insert": "在此插入步驟",
    "addStep": "新增步驟",
    "remove": "移除步驟"
  },
  "kind": {
    "trigger": "觸發器",
    "condition": "篩選",
    "branch": "條件分支",
    "wait": "延遲",
    "action": "動作"
  },
  "branch": {
    "ifMatches": "符合時",
    "otherwise": "否則"
  },
  "picker": {
    "title": "新增步驟",
    "before": "在 {title} 之前",
    "end": "在流程結尾",
    "inBranch": "在分支 {label} 內",
    "actions": "動作",
    "logic": "邏輯",
    "close": "關閉",
    "addOns": "來自附加元件",
    "addOnStep": "{addOn}：{step}"
  },
  "pick": {
    "email": "傳送郵件",
    "emailDesc": "使用已儲存的範本",
    "notification": "傳送通知",
    "notificationDesc": "通知此伺服器上的成員",
    "create": "建立記錄",
    "createDesc": "在表格中新增一列",
    "update": "更新欄位",
    "updateDesc": "寫回到記錄",
    "webhook": "呼叫 Webhook",
    "webhookDesc": "把資料送到任何地方",
    "slack": "Slack 訊息",
    "slackDesc": "發布到頻道",
    "branch": "條件分支",
    "branchDesc": "分成兩條路徑",
    "filter": "僅在符合時繼續",
    "filterDesc": "不符合時停止",
    "wait": "等待 / 延遲",
    "waitDesc": "在下一步之前暫停",
    "stop": "停止流程",
    "stopDesc": "在此結束這次執行",
    "document": "產生文件",
    "digest": "給每人傳送摘要",
    "digestDesc": "每人一封郵件，只含屬於自己的列",
    "text": "傳送簡訊",
    "textDesc": "用簡訊範本傳送一則簡短簡訊"
  },
  "node": {
    "email": {
      "sub": "範本 · 請選擇",
      "summary": "範本 · {template} → {to}"
    },
    "notification": {
      "sub": "選擇通知對象",
      "summary": "傳送給 · {who}"
    },
    "create": {
      "sub": "表格 · 請選擇",
      "summary": "{table} · {count} 個值"
    },
    "update": {
      "sub": "設定一個值",
      "summary": "{pairs}"
    },
    "webhook": {
      "sub": "POST · JSON 內容",
      "summary": "{method} {host}"
    },
    "slack": {
      "sub": "頻道 · 新增 Webhook URL",
      "summary": "Slack · {host}"
    },
    "wait": {
      "title": "等待 / 延遲",
      "sub": "暫停 {duration}"
    },
    "stop": {
      "title": "停止流程",
      "sub": "結束這次執行"
    },
    "condition": {
      "empty": "設定一個條件"
    },
    "trigger": {
      "record": "當 {table} 中有記錄被{event}時",
      "interval": "每 {minutes} 分鐘",
      "daily": "每天 {time}",
      "weekly": "每週{day} {time}",
      "monthly": "每月 {day} 日 {time}",
      "sub": "觸發器 · {event}",
      "figure": "當 {figure} 越過界線時"
    },
    "document": {
      "summary": "產生文件"
    },
    "digest": {
      "summary": "{template} · {count, plural, other {# 個區段}}"
    },
    "text": {
      "sub": "範本 · 請選擇一個",
      "summary": "簡訊 · {template} → {to}"
    }
  },
  "event": {
    "created": "建立",
    "updated": "更新",
    "deleted": "刪除"
  },
  "insp": {
    "stepName": "步驟名稱",
    "description": "說明",
    "condition": "條件",
    "lookAt": "檢視",
    "thisRecord": "這筆記錄",
    "related": "關聯記錄",
    "field": "欄位",
    "value": "值",
    "countOf": "統計",
    "where": "其中",
    "isThisRecords": "等於這筆記錄的",
    "andWhere": "而且",
    "branchLabels": "分支名稱",
    "onError": "發生錯誤時繼續",
    "onErrorBody": "即使此步驟失敗也繼續執行後續步驟",
    "moveUp": "上移",
    "moveDown": "下移",
    "duplicate": "複製",
    "delete": "刪除",
    "close": "關閉",
    "settings": "設定",
    "documentNote": "此步驟屬於某個文件對應。要變更它產生的內容和寄送對象，請前往管理後台 › 文件對應。",
    "wordsIs": "{link}：{addOn} 顯示{state}",
    "wordsNot": "{link}：{addOn} 未顯示{state}",
    "wordsIn": "有貨",
    "wordsLow": "庫存不多",
    "wordsOut": "缺貨",
    "wordsNote": "此條件由附加元件回答。附加元件關閉或無法回答時，此條件不成立。"
  },
  "op": {
    "is": "等於",
    "isNot": "不等於",
    "contains": "包含",
    "gt": "大於",
    "lt": "小於",
    "isEmpty": "為空",
    "notEmpty": "不為空",
    "withinNext": "在未來",
    "withinLast": "在過去",
    "moreThanAgo": "早於……之前",
    "moreThanAhead": "晚於……之後"
  },
  "unit": {
    "minutes": "{count, plural, other {分鐘}}",
    "hours": "{count, plural, other {小時}}",
    "days": "{count, plural, other {天}}"
  },
  "trig": {
    "title": "觸發器",
    "kind": "何時",
    "record": "記錄被{event}",
    "schedule": "依排程",
    "table": "表格",
    "changed": "僅當此欄位變動時",
    "anyColumn": "任一欄位",
    "watch": {
      "on": "同時監看在 Adminium 之外寫入的列 · 每分鐘 · 透過 {column}",
      "off": "監看已關閉：此表格沒有「{shape}」形式的欄位，也沒有遞增主鍵，因此只有透過 Adminium 的寫入才會觸發這條規則",
      "deleted": "已刪除的列無法監看；只有透過 Adminium 的刪除才會觸發這條規則",
      "fromNow": "從現在起的列"
    },
    "when": "僅當",
    "every": "每",
    "at": "在",
    "timezone": "時區",
    "forEach": "對以下表格的每筆記錄",
    "forEachWhere": "其中",
    "noTable": "不選表格 — 每個週期執行一次",
    "once": "每筆記錄僅一次",
    "onceBody": "已符合過的記錄不會再次執行",
    "timeSaved": "每次執行節省的時間",
    "timeSavedBody": "一個人本來會花的分鐘數 — 在規則上顯示為「節省」",
    "addCondition": "新增條件",
    "connection": "連線",
    "perSpell": "再次符合時重新執行",
    "perSpellBody": "記錄不再符合、之後又符合時會再次執行：每個這樣的階段執行一次"
  },
  "sched": {
    "interval": "間隔",
    "daily": "每天",
    "weekly": "每週",
    "monthly": "每月"
  },
  "email": {
    "template": "範本",
    "to": "收件者",
    "toField": "這筆記錄的電子郵件",
    "toFixed": "地址",
    "column": "欄位",
    "addresses": "新增地址…",
    "placeholders": "預留位置",
    "ph": {
      "appOwned": "此範本屬於某個應用程式，傳送時由該應用程式自行填入。規則只會填入此處標示的內容。",
      "hint": "範本讀取的內容，以及每一項由什麼填入。",
      "record": "來自此記錄",
      "rule": "由規則填入",
      "mapped": "由此步驟填入",
      "backup": "自帶備用文字",
      "unfilled": "未填入",
      "fillWith": "{token} 的填入內容",
      "text": "一段文字",
      "textFor": "{token} 的文字"
    },
    "notAddress": "{column} 不是位址。請選擇包含位址的欄。",
    "templatesOff": "{count, plural, other {#}} 個範本已關閉，未在此顯示。",
    "templatesOffLink": "開啟郵件範本",
    "findColumn": "尋找欄…",
    "noColumn": "沒有符合的欄。",
    "addressColumns": "位址欄",
    "thisTable": "此資料表 · {table}",
    "fromLink": "來自 {link} · {table}.{column}",
    "toStaff": "此記錄上的人員"
  },
  "notif": {
    "to": "傳送給",
    "roles": "擁有某角色的所有人",
    "users": "指定的人",
    "title": "標題",
    "body": "訊息",
    "column": "此記錄上的人員",
    "columnPick": "哪位人員",
    "columnChoose": "選擇一個欄位…",
    "columnNone": "此資料表沒有儲存員工的欄位。",
    "columnEmpty": "該欄位為空的記錄不會通知任何人，執行記錄中會註明。",
    "urgent": "緊急",
    "urgentBody": "立即通知，即使在對方的勿擾時段",
    "languages": "另有{languages}版本：每個人都會收到自己語言的通知。在此變更標題或訊息後，所有人看到的都將是同一種語言。"
  },
  "rec": {
    "table": "表格",
    "values": "值",
    "addValue": "新增一個值",
    "column": "欄位",
    "value": "值",
    "now": "現在",
    "fromSetting": "來自設定：{column}",
    "dayCount": "{count, plural, other {# 天}}",
    "daysAfter": "{from} 之後 {days}",
    "remove": "移除此值",
    "tokenHint": "使用 {token} 從記錄中取值",
    "name": "新列的名稱，供後續步驟使用（選填）",
    "nameHint": "後續步驟透過 {token} 讀取"
  },
  "hook": {
    "url": "URL",
    "method": "方法",
    "body": "內容",
    "bodyJson": "JSON（事件、規則、記錄）",
    "bodyText": "自訂文字",
    "header": "標頭",
    "headerName": "名稱",
    "headerValue": "值",
    "slackUrl": "Slack Webhook URL",
    "slackText": "訊息"
  },
  "wait": {
    "for": "等待",
    "max": "最多 30 天",
    "amount": "數量",
    "unit": "單位"
  },
  "modal": {
    "title": "新增規則",
    "subtitle": "在事情發生時自動觸發工作流程。",
    "name": "規則名稱",
    "namePlaceholder": "例如：歡迎新註冊使用者",
    "when": "當（觸發器）",
    "then": "則（動作）",
    "enable": "立即啟用",
    "enableBody": "規則建立後立即開始執行",
    "cancel": "取消",
    "create": "建立規則",
    "doneTitle": "規則已建立",
    "doneBody": "規則已啟用，下次被觸發時就會執行。",
    "savedTitle": "規則已儲存",
    "savedBody": "完成它的步驟後再啟用。",
    "done": "完成",
    "trigger": {
      "recordCreated": "建立了一筆記錄",
      "recordUpdated": "更新了一筆記錄",
      "recordDeleted": "刪除了一筆記錄",
      "schedule": "依排程",
      "figure": "數字越過界線"
    },
    "connection": "{connection} · {table}",
    "tablePlaceholder": "搜尋表格…",
    "tableEmpty": "沒有相符的表格",
    "figure": {
      "board": "看板",
      "pickBoard": "選擇看板",
      "card": "數字",
      "pick": "選擇數字",
      "none": "此看板沒有單一數字",
      "direction": "方向",
      "above": "高於",
      "below": "低於",
      "change": "變化幅度達 %",
      "line": "界線"
    }
  },
  "logs": {
    "title": "工作流程紀錄",
    "subtitle": "你的自動化的執行紀錄。",
    "refresh": "重新整理",
    "kpi": {
      "runsToday": "今日執行",
      "success": "成功率",
      "failed": "失敗",
      "avgDuration": "平均時長"
    },
    "filter": {
      "all": "全部",
      "success": "成功",
      "failed": "失敗",
      "running": "執行中"
    },
    "status": {
      "success": "成功",
      "failed": "失敗",
      "running": "執行中",
      "pending": "{when}開始",
      "waiting": "等待中 · {when}繼續",
      "skipped": "已略過",
      "cancelled": "已取消"
    },
    "trigger": "觸發器",
    "duration": "時長",
    "started": "開始於",
    "trace": "執行軌跡",
    "loadOlder": "載入更早的",
    "empty": {
      "title": "還沒有執行紀錄",
      "filtered": "最近 7 天沒有「{status}」的執行"
    },
    "select": "選擇一次執行以檢視其軌跡",
    "justNow": "剛剛"
  },
  "trace": {
    "trigger": "記錄 = {label} · {summary}",
    "scheduleTick": "觸發 · {stamp}",
    "evaluated": "求值 → {result}",
    "stopped": "求值 → false · 已停止",
    "branch": "走了「{label}」",
    "wait": "{stamp}繼續",
    "wouldWait": "將等待 {duration}",
    "email": {
      "ok": "{smtp} · 已投遞至 {to}",
      "fail": "錯誤 · {reason}",
      "would": "將把「{subject}」傳送至 {to}",
      "noSmtp": "未設定 SMTP — 設定 → 郵件",
      "noRecipient": "沒有收件者：{column} 為空",
      "unfilled": "沒有內容填入 {names}"
    },
    "notif": {
      "ok": "已通知 {count, plural, other {# 人}}"
    },
    "create": {
      "ok": "已建立 {label}"
    },
    "update": {
      "ok": "已設定 {pairs}"
    },
    "write": {
      "would": "將設定 {pairs}"
    },
    "hook": {
      "ok": "{method} {path} → {status} · {ms} 毫秒",
      "fail": "{method} {path} → {status}",
      "would": "將執行 {method} {url}"
    },
    "stop": "在此停止",
    "undone": "在執行前被復原",
    "gone": "記錄已不存在",
    "ruleOff": "等待期間規則被關閉",
    "skipped": "—",
    "document": {
      "ok": "已繪製單據 · {number}",
      "skipped": "未繪製單據 · {reason}",
      "would": "將繪製 {kind} · {name}",
      "off": "對應已關閉 · {name}"
    },
    "text": {
      "queued": "簡訊已排隊傳送給 {to}",
      "held": "傳給 {to} 的簡訊暫緩至 {at}：不在傳送時段內",
      "would": "將傳送簡訊給 {to}",
      "wouldHold": "將暫緩傳給 {to} 的簡訊至 {at}：不在傳送時段內",
      "notSent": "未傳送簡訊：{reason}",
      "reason": {
        "number": "無法辨識此號碼",
        "cannotReceive": "此號碼無法接收簡訊",
        "country": "不傳送簡訊至此國家或地區",
        "kind": "此類簡訊無法從這裡傳送",
        "stopped": "此人已要求不再接收簡訊",
        "noConsent": "此人未同意接收簡訊",
        "template": "範本或其中的值無法傳送",
        "unfilled": "有預留位置沒有值",
        "optOut": "無法為此傳送者提供退訂方式",
        "notConnected": "未連接簡訊服務商",
        "off": "此伺服器已關閉簡訊",
        "limit": "今日簡訊額度已用完",
        "hours": "傳送時段會使其等待過久",
        "sample": "這是範例資料列",
        "open": "此步驟先前的傳送仍未結束"
      }
    }
  },
  "dur": {
    "ms": "{ms} 毫秒",
    "s": "{s} 秒",
    "none": "—"
  },
  "saved": {
    "h": "{h} 小時",
    "m": "{m} 分鐘"
  },
  "shipped": {
    "addOns": "來自您的附加元件",
    "apps": "來自您的應用程式",
    "partOff": "此部分已關閉，因此其規則不會執行。",
    "edited": "已由您變更",
    "copy": "編輯副本",
    "readOnly": "此規則隨 {name} 提供。可在此開啟或關閉；若要變更其行為，請編輯副本。"
  },
  "heldBack": {
    "note": "一次更新關閉了此規則。它先前從未生效，因為它尋找含有底線、百分號或反斜線的文字。關閉時有 {count, plural, other {# 筆記錄}}符合。如果希望它對符合的記錄啟動，請將其開啟。"
  },
  "addOn": {
    "gone": "附加元件 {name} 已不再安裝。",
    "goneNote": "此步驟會保留其設定。附加元件恢復後，步驟即可再次執行；在此之前無法開啟該規則。",
    "noRight": "你的角色不能為 {name} 新增資料列，因此你的規則無法使用此步驟。",
    "optional": "{label}（選填）",
    "choose": "請選擇…",
    "fillWith": "用以下內容填寫「{label}」",
    "fromColumn": "記錄中的某一欄",
    "typedAddress": "手動輸入的地址",
    "typedNumber": "手動輸入的數字",
    "noRows": "附加元件的資料表不存在，無可選擇。",
    "findRow": "尋找…",
    "noRow": "沒有相符項目。",
    "personRecord": "{record}本身",
    "personLink": "{record}的{link}",
    "noPerson": "從此記錄無法聯絡到任何人：它的表格中沒有人員，它的連結也都不指向人員表格。"
  },
  "assistant": {
    "changed": "{name} 修改了此規則。",
    "undo": "復原 {name} 的修改",
    "addedBy": "由 {name} 新增"
  },
  "digest": {
    "help": "每人一封郵件，只列出屬於其本人且其有權讀取的列。在每個人為摘要選擇的時間傳送，否則在規則執行時傳送。",
    "sectionKey": "區段名稱（範本的列區塊會引用它）",
    "chooseTable": "選擇一個資料表…",
    "owner": "此人在以下欄位中的列",
    "readable": "此人能存取的每一列，無論屬於誰。保持原樣。",
    "conditions": "{count, plural, other {另有 # 個條件，保持不變。}}",
    "withinYear": "僅限依 {column} 計今年的列，以企業行事曆為準。保持不變。",
    "withinDays": "{count, plural, other {僅限依 {column} 計最近 # 天的列，以企業行事曆為準。保持不變。}}",
    "limit": "最多顯示的列數",
    "removeSection": "移除此區段",
    "addSection": "新增區段",
    "sendEmpty": "沒有內容時也傳送",
    "sendEmptyBody": "關閉：任何區段都沒有列的人不會收到郵件",
    "readAt": "資料讀取時間：{when}。"
  },
  "appFilter": {
    "note": "僅顯示 {app} 的規則。",
    "clear": "顯示全部規則"
  },
  "listed": {
    "summary": "{table} 中列出的人員",
    "option": "此記錄上列出的人員",
    "pick": "列於",
    "choose": "選擇一個資料表…",
    "help": "列出的人員中，只有能夠登入並開啟此記錄的人才會收到通知。未列出任何人的記錄不會通知任何人，執行記錄中會註明。"
  },
  "mailClass": {
    "label": "郵件類型",
    "marketing": "行銷郵件",
    "service": "服務郵件",
    "help": "服務郵件（報價單、收據、預訂）仍會送達禁止寄送郵件名單上的人。行銷郵件永遠不會。",
    "why": "您寫信的原因",
    "newsletter": "電子報",
    "surveys": "問卷",
    "subMarketing": "行銷郵件 · {purpose}",
    "subService": "服務郵件",
    "recheck": "寄送時會再次檢查同意情況和禁止寄送郵件名單。",
    "older": "儲存於郵件分類之前：在您選擇之前按服務郵件寄送。"
  },
  "companyFill": {
    "label": "補全公司資料",
    "desc": "從免費登記機構補全空白資料",
    "title": "補全公司資料 · {addOn}",
    "by": "查詢依據",
    "byValue": "公司編號，否則依名稱和城市",
    "registers": "登記機構",
    "registersOnly": "規則只使用免費的登記機構。網站、付費來源和人員搜尋只有在有人按下「補全」時才會讀取。",
    "emptyOnly": "只填寫空白欄位。不會變更任何人輸入的內容。",
    "budget": "規則每天在每個登記機構最多查詢 50 次。",
    "pick": "登記機構 · 選擇一個",
    "summary": "從 {registers} 補全空白資料"
  },
  "text": {
    "characters": "個字元",
    "checked": "傳送時會檢查同意、簡訊拒收名單、傳送時段和今日上限。不能傳送的簡訊會被略過，流程繼續執行。",
    "estimate": "估計值，以一筆範例記錄計算",
    "fillWith": "一段文字，或記錄中的某個欄位",
    "noMoment": "無指定時刻：在時段允許時隨時傳送",
    "noProvider": "請先在「簡訊」中連接服務商。",
    "noTemplates": "還沒有應用程式安裝簡訊範本。",
    "notAfter": "此時間之後不再傳送",
    "openTexts": "開啟「簡訊」",
    "segments": "段",
    "standard": "標準",
    "template": "簡訊範本",
    "to": "電話號碼欄位",
    "unicode": "Unicode"
  }
} as const;
