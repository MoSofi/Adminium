// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "關閉",
    "notifications": "通知",
    "retry": "重試",
    "undo": "復原",
    "close": "關閉",
    "cancel": "取消",
    "back": "返回",
    "loading": "載入中",
    "clearSearch": "清除搜尋",
    "clear": "清除",
    "save": "儲存",
    "supabasePoolerUser": "在 Supabase 的連線池中，使用者名稱是角色、一個點和你的專案 ref，例如 adminium_rw.abcdefghijklmnop；密碼是該角色的密碼。"
  },
  "auth": {
    "headline": "把任何資料庫變成儀表板。",
    "description": "連上 PostgreSQL，Adminium 就會產生一套可換佈景、懂權限的管理後台——完全不必寫程式。",
    "trust": "開源 · 自行架設 · 資料永遠屬於你",
    "signIn": {
      "title": "歡迎回來",
      "subtitle": "登入你的 Adminium 伺服器。",
      "passwordSetTitle": "密碼已儲存",
      "passwordSetSubtitle": "請使用你的電子郵件和剛剛設定的密碼登入。",
      "email": "電子郵件",
      "emailInvalid": "請輸入有效的電子郵件地址。",
      "password": "密碼",
      "passwordRequired": "請輸入密碼。",
      "remember": "保持登入",
      "showPassword": "顯示密碼",
      "hidePassword": "隱藏密碼",
      "forgot": "忘記密碼？",
      "submit": "登入",
      "invalid": "電子郵件或密碼不正確。",
      "rateLimited": "嘗試次數過多——請一分鐘後再試。",
      "failed": "登入失敗。請檢查網路連線後再試一次。",
      "identifier": "電子郵件或登入名稱",
      "identifierInvalid": "請輸入您的電子郵件或登入名稱。",
      "invalidIdentifier": "登入名稱或電子郵件與密碼不相符。",
      "passwordSetSubtitleName": "請使用您的電子郵件或登入名稱以及剛設定的密碼登入。",
      "haveCode": "有代碼嗎？",
      "idle": "由於一段時間未使用，您已被登出。螢幕上沒有留下任何內容。",
      "kept": "您已登出，但此裝置上仍有從未傳送的儲存內容。關閉此網站的所有其他分頁即可將其刪除。"
    },
    "forgot": {
      "title": "重設密碼",
      "email": "電子郵件",
      "emailInvalid": "請輸入有效的電子郵件地址。",
      "submit": "傳送重設連結",
      "sentTitle": "請查看你的信箱",
      "resend": "再寄一次",
      "back": "返回登入",
      "done": "返回登入",
      "rateLimited": "要求次數過多——請稍後再試。",
      "failed": "發生錯誤。請再試一次。",
      "smtpUnconfigured": "此 Adminium 未設定郵件伺服器，無法寄送重設連結。請請管理員為你重設密碼。",
      "subtitle": "輸入你的電子郵件，我們就會寄送重設連結給你。",
      "sentBody": "我們已將重設連結寄至 {email}，連結將於 15 分鐘後失效。",
      "resendHint": "沒有收到嗎？",
      "subtitleName": "請輸入您的電子郵件或登入名稱。",
      "nameSentTitle": "接下來",
      "nameSentBody": "如果該帳戶有電子郵件地址，重設連結正在寄送。如果您使用登入名稱且沒有電子郵件，請向工作單位索取新的登入連結。"
    },
    "reset": {
      "title": "設定密碼",
      "subtitle": "至少 {min} 個字元。",
      "password": "密碼",
      "confirm": "確認密碼",
      "showPassword": "顯示密碼",
      "hidePassword": "隱藏密碼",
      "strength": "密碼強度",
      "weak": "弱",
      "fair": "普通",
      "good": "良好",
      "strong": "強",
      "tooShort": "請至少使用 {min} 個字元。",
      "submit": "儲存密碼",
      "failed": "未能儲存，請再試一次。",
      "mismatch": "兩次輸入的密碼不一致。"
    },
    "otp": {
      "title": "兩步驟驗證",
      "subtitle": "請輸入驗證器應用程式中的 6 位數驗證碼。",
      "code": "一次性驗證碼",
      "recoveryCode": "備用碼",
      "useRecovery": "裝置遺失？使用備用碼",
      "useAuthenticator": "改用驗證器應用程式",
      "submit": "驗證",
      "invalid": "驗證碼不正確。請再試一次。",
      "failed": "驗證失敗。請檢查網路連線後再試一次。"
    },
    "staff": {
      "subtitle": "{app} · 員工登入",
      "shared": "共用平板？每個人都用自己的帳號登入。",
      "remember": "在這台平板上保持登入",
      "invalid": "無法登入。請檢查電子郵件和密碼後再試一次。",
      "rateLimited": "嘗試次數過多。請一分鐘後再試。",
      "offline": "無法連線到 {app}。請檢查網路。",
      "opening": "正在開啟 {app}…",
      "openingApp": "正在開啟應用程式…",
      "signedInAs": "已登入為 {name}",
      "codeInvalid": "此驗證碼無效。請試試應用程式中最新的驗證碼。"
    }
  },
  "slipCode": {
    "title": "輸入您的代碼",
    "subtitle": "代碼在工作單位給您的紙條上。",
    "label": "代碼",
    "invalid": "請輸入紙條上的代碼。",
    "submit": "繼續",
    "back": "返回登入",
    "failedTitle": "此代碼無效",
    "failedBody": "請與紙條核對。如果仍然無效，請向工作單位索取新的代碼。"
  },
  "confirmPerson": {
    "title": "這是您的員工資料嗎？",
    "checking": "正在確認登入身分…",
    "signedOutBody": "請使用您自己的帳戶登入後回答。在此之前不會有任何變更。",
    "signIn": "登入",
    "signedInBody": "您目前以 {name} 的身分登入。選擇「是」後，您工作單位的一筆員工資料將連結到此帳戶。請僅在工作單位要求時這樣做。",
    "confirm": "是的，這是我",
    "otherAccount": "使用其他帳戶",
    "doneTitle": "已完成連結",
    "doneBody": "您的員工資料現已歸屬此帳戶。",
    "deadTitle": "此連結無效",
    "deadBody": "連結可能已過期、已被使用、已被新連結取代，或屬於其他帳戶。請向工作單位索取新連結，或使用其他帳戶登入。",
    "failed": "操作未成功，請重試。",
    "retry": "重試",
    "continue": "繼續"
  },
  "nav": {
    "home": "首頁",
    "primary": "主要",
    "account": "帳戶",
    "signOut": "登出",
    "empty": "連接資料庫後，頁面會出現在這裡。",
    "connection": {
      "shared": "共用",
      "unnamed": "連線"
    },
    "imports": "匯入資料",
    "exports": "資料匯出",
    "emailTemplates": "郵件範本",
    "invoices": "發票",
    "reportBuilder": "報表建構器",
    "automations": "自動化",
    "translations": "翻譯",
    "workflowLogs": "工作流程紀錄",
    "notificationSettings": "通知設定",
    "scheduledReports": "排程報表",
    "group": {
      "workspace": "頁面",
      "library": "資源庫",
      "planning": "規劃",
      "people": "人員",
      "account": "帳戶"
    },
    "back": "返回",
    "team": "人員",
    "roles": "角色與權限",
    "audit": "稽核紀錄",
    "security": "密碼與工作階段",
    "files": "檔案",
    "addOnSettings": "{name} 設定",
    "emptyWithheld": "尚未有頁面分享給您的角色。請向管理員申請存取權限。",
    "emptyConnected": "從已連接的資料庫建立頁面後，頁面會出現在這裡。",
    "app": {
      "openStaff": "開啟員工畫面",
      "openStaffInstance": "開啟員工畫面 · {instance}"
    },
    "drawerTitle": "導覽",
    "emptyPartsOff": "目前沒有為你開啟的內容。請聯絡管理員。",
    "teams": "團隊",
    "otherDatabases": "其他資料庫",
    "recordKeeping": "紀錄保管",
    "texts": "簡訊",
    "legalTexts": "法律文本",
    "analytics": "分析",
    "mailboxes": "信箱"
  },
  "apps": {
    "frame": {
      "noFrames": "此應用程式需要支援框架的瀏覽器。"
    }
  },
  "topbar": {
    "search": "搜尋…",
    "notifications": "通知",
    "notificationsUnread": "通知，{count} 則未讀",
    "notificationsLoading": "正在載入通知",
    "notificationsError": "無法載入通知。",
    "notificationsEmpty": "沒有新通知。",
    "theme": "切換淺色 / 深色",
    "userMenu": "帳戶選單",
    "profile": "個人資料",
    "preferences": "偏好設定",
    "studio": "管理後台",
    "dataConnections": "資料連線",
    "workspaceSettings": "伺服器設定",
    "help": "說明中心",
    "askForHelp": "尋求協助",
    "changelog": "新功能",
    "signOut": "登出",
    "toggleSidebar": "切換側邊欄",
    "payments": "付款",
    "putOnline": "將其上線…",
    "shipping": "寄送"
  },
  "palette": {
    "dialog": "命令面板",
    "placeholder": "輸入命令或搜尋…",
    "navigate": "導覽",
    "actions": "動作",
    "askAi": "詢問 AI",
    "shortcuts": "鍵盤快速鍵",
    "signOut": "登出",
    "themeDark": "深色模式",
    "themeLight": "淺色模式",
    "footerNavigate": "導覽",
    "footerOpen": "選取",
    "footerClose": "關閉",
    "recent": "最近使用",
    "searching": "正在搜尋記錄…",
    "records": "記錄",
    "empty": "找不到「{query}」的結果",
    "apps": "應用程式"
  },
  "shortcuts": {
    "title": "鍵盤快速鍵",
    "subtitle": "在 Adminium 中更有效率地工作",
    "close": "關閉",
    "dismiss": "關閉或取消",
    "palette": "開啟命令面板",
    "panel": "顯示快速鍵面板",
    "search": "聚焦搜尋欄",
    "sidebar": "切換側邊欄",
    "studio": "前往管理後台",
    "theme": "切換淺色 / 深色",
    "then": "接著",
    "footerPre": "隨時按下",
    "footerPost": "即可開啟此面板。"
  },
  "states": {
    "checked": "8 秒前檢查過",
    "diagnostics": "診斷",
    "reference": {
      "label": "參考編號",
      "copy": "複製參考編號",
      "copied": "已複製",
      "hint": "回報問題時請附上它——伺服器日誌中記錄了相同的 ID。"
    },
    "notFound": {
      "title": "找不到頁面",
      "body": "我們找不到該頁面。它可能已被移動，或是連結失效了。",
      "primary": "回到儀表板",
      "secondary": "聯絡支援團隊"
    },
    "forbidden": {
      "title": "你沒有存取權限",
      "body": "這個頁面受到限制。請向管理員申請存取權限。",
      "primary": "申請存取權限",
      "secondary": "返回上頁"
    },
    "error": {
      "title": "發生錯誤",
      "body": "Adminium 處理這個請求時發生非預期的錯誤。詳細資訊記錄在伺服器日誌中。",
      "primary": "再試一次"
    },
    "dbUnreachable": {
      "title": "無法連線到資料庫",
      "body": "我們無法連線到 prod-db。連線恢復後，你的儀表板就會繼續運作。",
      "primary": "重新連線",
      "secondary": "編輯連線",
      "diag": {
        "status": "連線逾時（10s）",
        "hint": "將 52.9.14.2 加入允許清單後重試"
      }
    },
    "maintenance": {
      "title": "排定維護",
      "body": "Adminium 正在進行維護，很快就會恢復。感謝你的耐心等候。",
      "primary": "查看服務狀態"
    },
    "rateLimited": {
      "title": "已達速率上限",
      "body": "短時間內的要求次數過多。請稍候幾分鐘後再試一次。",
      "primary": "再試一次",
      "secondary": "返回上頁"
    },
    "offline": {
      "title": "你目前離線",
      "body": "請檢查你的網路連線。恢復連線後，Adminium 會自動重新連上。",
      "primary": "立即重試",
      "banner": "目前離線——正在嘗試重新連線…"
    },
    "expiredLink": {
      "title": "此連結已過期",
      "body": "快速登入連結會在 10 分鐘後失效。請重新索取一個新連結以繼續。",
      "primary": "寄送新連結",
      "secondary": "返回登入"
    },
    "expiredSession": {
      "title": "你的工作階段已過期",
      "body": "為了你的帳戶安全，閒置一段時間後你已被登出。請重新登入，接續先前的進度。",
      "primary": "重新登入"
    },
    "emptyNoSources": {
      "title": "尚無資料來源",
      "body": "連接一個資料庫，Adminium 就會產生你的第一個管理儀表板。",
      "primary": "連接資料庫",
      "secondary": "匯入範例資料"
    },
    "emptyNoPages": {
      "title": "尚無頁面",
      "body": "已連接資料庫，但尚未從中建立任何頁面。請在管理後台中建立，或安裝一個應用程式。"
    },
    "emptyWithheld": {
      "title": "尚無與您分享的頁面",
      "body": "尚未有頁面分享給您的角色。請向管理員申請存取權限。"
    },
    "readOnly": {
      "title": "唯讀模式",
      "body": "你在這台伺服器上擁有 Viewer 權限。你可以瀏覽儀表板，但編輯與危險操作已停用。",
      "primary": "申請編輯權限",
      "secondary": "我知道了"
    },
    "suspended": {
      "title": "這台伺服器已停權",
      "body": "這台伺服器已被管理員停權。你的資料仍完整保留——請聯絡伺服器擁有者以恢復存取權限。",
      "primary": "聯絡擁有者",
      "secondary": "返回上頁"
    },
    "connectionPaused": {
      "title": "此連線已暫停",
      "body": "管理員暫停了此頁面所用的資料庫，因此目前不會載入資料。沒有任何內容被刪除 — 在管理後台 → 資料連線中恢復該連線後即可恢復正常。",
      "secondary": "返回"
    },
    "appDisabled": {
      "title": "此應用程式已關閉",
      "body": "管理員關閉了此應用程式。沒有刪除任何內容——在管理後台 → 應用程式 中開啟即可。",
      "secondary": "返回"
    },
    "screensOff": {
      "title": "這些畫面已關閉",
      "body": "此應用程式的員工畫面已關閉。沒有刪除任何內容——在管理後台 → 應用程式 中開啟即可。",
      "secondary": "返回"
    },
    "appExternal": {
      "title": "此應用程式在獨立的位址開啟",
      "body": "它在自己的位址開啟，而不是在儀表板內。",
      "primary": "開啟"
    },
    "partOff": {
      "title": "應用程式的這個部分已關閉",
      "body": "管理員關閉了應用程式的這個部分。沒有刪除任何內容——請在「管理後台 → 應用程式」的「組成部分」中重新開啟。",
      "secondary": "返回"
    },
    "partsOff": {
      "title": "目前沒有為你開啟的內容",
      "body": "你擁有的每個角色都屬於某個應用程式中目前已關閉的部分。沒有刪除任何內容。請讓管理員開啟該部分，或為你指派其他角色。"
    },
    "outdated": {
      "title": "此頁面已過期",
      "body": "Adminium 可能在此頁面開啟期間更新過，頁面的一部分已不存在。請重新載入頁面以繼續。",
      "primary": "重新載入"
    }
  },
  "notFound": {
    "title": "找不到這個頁面",
    "body": "你要找的頁面不存在或已被移動。請檢查網址，或回到你的儀表板。",
    "errorLine": "錯誤 404",
    "searchPlaceholder": "搜尋頁面…",
    "matches": "符合的頁面",
    "popular": "熱門目的地",
    "goBack": "返回上頁",
    "backToDashboard": "回到儀表板",
    "noMatches": "沒有符合「{query}」的頁面"
  },
  "page": {
    "emptyLayout": {
      "title": "此頁面尚無內容可顯示",
      "board": "將其繫結到含狀態欄的資料表，其中的列便會成為依欄分組的卡片。",
      "calendar": "將其繫結到含日期欄的資料表，其中的列便會成為月檢視格線上的事件。",
      "scheduler": "將其繫結到含日期欄與排班人員的資料表，其中的列便會成為時間軸上的班次。",
      "action": "開啟頁面設定",
      "askAdmin": "請聯絡管理員完成設定。"
    },
    "invalid": {
      "title": "此頁面的組態無效",
      "body": "儲存的頁面文件未通過驗證，無法呈現。"
    },
    "renderError": {
      "title": "此頁面無法呈現"
    },
    "tooNew": {
      "title": "此頁面需要較新版本的 Adminium",
      "body": "此頁面儲存時使用的組態版本是 {version}，但目前的組建最高只支援到版本 {latest}。請先更新 Adminium 再開啟。"
    },
    "unknownTemplate": {
      "title": "未知的頁面範本",
      "body": "此頁面使用了目前組建無法辨識的範本。它可能來自較新版本的 Adminium，或來自尚未安裝的擴充功能。"
    },
    "linkFilters": {
      "pending": "正在套用連結的篩選",
      "failedTitle": "無法套用此連結的篩選",
      "failedBody": "不顯示清單，以免被誤認為已篩選的清單。",
      "showAll": "顯示完整清單",
      "group": "來自連結的篩選"
    },
    "settingsLoading": "正在載入設定"
  },
  "mutation": {
    "created": "已建立記錄",
    "updated": "已更新記錄",
    "deleted": "已刪除記錄"
  },
  "undo": {
    "done": "已復原變更",
    "failed": "無法復原此變更"
  },
  "projectAction": {
    "done": "{label}：已完成",
    "failed": "{label} 未能完成",
    "menu": "動作",
    "run": "執行",
    "selected": "{count, plural, other {# 筆記錄}}"
  },
  "prefs": {
    "theme": {
      "label": "主題",
      "light": "淺色",
      "dark": "深色",
      "system": "跟隨系統"
    },
    "accent": {
      "label": "強調色",
      "indigo": "靛藍",
      "blue": "藍色",
      "teal": "藍綠",
      "violet": "紫色",
      "rose": "玫瑰紅",
      "red": "紅色",
      "orange": "橘色",
      "black": "黑色"
    },
    "density": {
      "label": "密度",
      "comfortable": "舒適",
      "compact": "緊湊"
    },
    "locale": {
      "label": "語言",
      "directionNote": "文字方向：由右至左（依語言自動設定）",
      "communityDraft": "此翻譯為社群草稿，尚未經過母語者審校。"
    }
  },
  "account": {
    "title": "帳戶",
    "subtitle": "目前工作階段的身分資訊。顯示偏好與通知設定請在各自的專屬頁面中管理。",
    "preferencesLink": "偏好設定",
    "notificationsLink": "通知設定",
    "name": "姓名",
    "email": "電子郵件",
    "roles": "角色",
    "twoFactor": "兩步驟驗證",
    "on": "已啟用",
    "off": "未啟用",
    "nameRequired": "請輸入你的姓名。",
    "confirmPassword": "目前密碼",
    "confirmPasswordHelper": "在變更登入地址前，請確認是你本人。",
    "save": "儲存變更",
    "saveFailed": "無法儲存你的個人資料",
    "saved": "個人資料已更新",
    "accessTitle": "存取權限",
    "accessSubtitle": "此帳戶可以做什麼，以及它如何證明身分。",
    "rolesHelper": "角色由管理員授予，無法在自己的帳戶中變更。",
    "manageTwoFactor": "管理",
    "setUpTwoFactor": "設定",
    "securityLink": "密碼與工作階段",
    "preferences": {
      "title": "偏好設定",
      "subtitle": "Adminium 為你呈現的外觀與語言——在這部裝置以及你登入的每部裝置上都適用。",
      "workspaceDefault": "伺服器預設",
      "personal": "個人",
      "usingDefault": "正在使用伺服器預設值（{value}）",
      "reset": "還原為伺服器預設值",
      "resetFailed": "無法重設此偏好設定。請再試一次。",
      "appliesInstantly": "變更會立即生效，並儲存至你的個人資料。"
    },
    "emailHelperLink": "用於登入。變更時需要輸入密碼，並開啟寄到新地址的連結。",
    "savedProfileBody": "你的新資料已在此伺服器上生效。",
    "emailPendingTitle": "請查看新地址的郵件",
    "emailPendingBody": "我們已將連結寄到 {email}。在開啟連結之前，請繼續使用 {current} 登入。",
    "confirmEmail": {
      "action": "確認地址",
      "back": "返回你的帳戶",
      "body": "這會將郵件中的地址設為此帳戶的登入地址。",
      "doneBody": "今後請使用新地址登入。",
      "doneTitle": "地址已變更",
      "failedBody": "連結可能已過期、已被新連結取代，或屬於其他帳戶。你可以在帳戶頁面重新申請。",
      "failedTitle": "此連結無法使用",
      "takenBody": "該地址現已屬於其他帳戶。請在帳戶頁面選擇其他地址。",
      "title": "確認你的新地址"
    }
  },
  "settings": {
    "defaults": {
      "title": "全域預設值",
      "subtitle": "套用於整台伺服器的外觀與語言預設值。",
      "explainer": "這些預設值適用於所有未自行覆寫的使用者。任何人都可以在「個人資料 → 偏好設定」中設定自己的偏好——對該使用者而言，個人偏好永遠優先。",
      "appearanceHeading": "外觀預設值",
      "languageHeading": "語言與地區預設值",
      "adoption": "共 {total, plural, other {# 位使用者}}，其中 {following, number} 位遵循此預設值。",
      "weekStartNote": "每週起始日與數字格式依語言而定。",
      "save": "儲存預設值",
      "saved": "已更新伺服器預設值",
      "saveFailed": "無法儲存伺服器預設值。請再試一次。",
      "liveNote": "儲存後變更會即時廣播——遵循預設值的線上使用者不必重新載入就會看到。",
      "workspaceView": {
        "label": "選單中的工作區"
      }
    },
    "notifications": {
      "subtitle": "選擇通知內容與方式",
      "matrixLabel": "通知我",
      "rowHeader": "事件",
      "saving": "儲存中…",
      "saved": "已儲存",
      "unavailable": "尚不可用",
      "loading": "正在載入偏好設定",
      "errorTitle": "無法載入這些設定",
      "emptyTitle": "尚無可設定項目",
      "emptyBody": "隨著功能推出，通知事件會顯示在這裡。",
      "saveFailed": "無法儲存此變更。"
    },
    "translations": {
      "locales": {
        "heading": "可用語言",
        "help": "關閉某個語言後，它會從所有語言選單中消失。已經在使用的人會繼續沿用，直到自己改選其他語言。"
      },
      "locale": {
        "builtin": "內建",
        "custom": "自訂",
        "overrides": "{count, plural, =0 {尚無自訂文字} other {# 則自訂文字}}",
        "enable": "開啟",
        "disable": "關閉",
        "delete": "刪除",
        "deleted": "已移除語言",
        "deletedDetail": "{users, plural, other {# 位使用者}}已改回伺服器預設語言；已刪除 {strings, plural, other {# 則翻譯}}。",
        "deleteFailed": "無法移除該語言",
        "add": "新增語言",
        "added": "已新增語言",
        "create": "確認新增",
        "id": "語言代碼",
        "intlTag": "格式規則參照",
        "native": "該語言中的名稱",
        "english": "英文名稱",
        "dir": "文字方向",
        "ltr": "由左至右",
        "rtl": "由右至左",
        "font": "文字系統",
        "latin": "拉丁文",
        "arabic": "阿拉伯文",
        "cjk": "中文 / 日文 / 韓文",
        "intlHelp": "格式規則決定數字、日期與複數的呈現方式。請挑選最接近且已具備這些規則的語言——它不必和你的語言代碼一致。"
      },
      "legal": {
        "lockedIn": "{language}中已鎖定。",
        "lockedWhy": "這些是法律套件的文字，已針對其 8 種語言逐一核對。無法在此變更；法律套件的新版本會變更它們，應用程式從套件中讀取。",
        "write": "撰寫…",
        "writeTitle": "以{language}撰寫鎖定文字",
        "wording": "法律措辭",
        "why": "這是法律的措辭。法律套件以 8 種語言提供經核對的版本；{language}不在其中，因此由你撰寫一次，並聲明你對此負責。",
        "english": "英文",
        "model": "可參照的範本",
        "checked": "已核對",
        "whyLocked": "為何鎖定",
        "whyLockedText": "企業必須告知客戶的內容，措辭已依法核對。",
        "never": "「用 AI 填寫」從不撰寫鎖定文字，「匯出給 Adminium」也從不提供它們。",
        "type": "輸入這句話以確認",
        "copy": "複製這句話",
        "matches": "已相符。儲存已開啟。",
        "notYet": "尚未相符。相符之前儲存保持關閉。",
        "audit": "將連同你的姓名、時間、這句話和文字儲存在稽核記錄中。",
        "cancel": "取消",
        "save": "儲存鎖定文字",
        "saved": "鎖定文字已儲存"
      }
    }
  },
  "onboarding": {
    "title": "開始使用",
    "subtitle": "幾個步驟，讓你的伺服器準備就緒。",
    "loading": "正在載入設定清單…",
    "welcome": "歡迎使用 Adminium，{name} 👋",
    "progressBody": "你已完成 {total} 個設定步驟中的 {done} 個。完成其餘步驟即可解鎖所有功能。",
    "completeBody": "全部就緒 — 你的伺服器已完全設定。",
    "ringLabel": "已完成 {total} 個步驟中的 {done} 個",
    "done": "完成",
    "skip": "暫時略過",
    "goToWorkspace": "前往儀表板",
    "help": {
      "title": "需要協助？",
      "body": "我們隨時協助你快速完成設定。"
    },
    "steps": {
      "connectDatabase": {
        "title": "連線資料庫",
        "desc": "將 Adminium 指向你的 Postgres、MySQL 或 SQLite — 唯讀角色也可以。",
        "time": "5 分鐘",
        "action": "連線"
      },
      "chooseTables": {
        "title": "選擇你的資料表",
        "desc": "選擇哪些資料表成為頁面 — 個人資訊預設已遮罩。",
        "time": "2 分鐘",
        "action": "選擇"
      },
      "inviteTeammates": {
        "title": "邀請團隊成員",
        "desc": "邀請團隊一起探索與協作。",
        "time": "2 分鐘",
        "action": "邀請"
      },
      "workspaceDefaults": {
        "title": "設定伺服器預設值",
        "desc": "為所有人設定主題、強調色、密度與語言。",
        "time": "1 分鐘",
        "action": "設定"
      }
    },
    "entry": {
      "wayBack": "開始使用 · {done}/{total}",
      "dismiss": "隱藏設定清單",
      "continue": "繼續設定",
      "banner": "完成伺服器設定 — 已完成 {total} 個步驟中的 {done} 個。"
    },
    "timeZone": {
      "question": "你的伺服器時鐘使用 {zone}。你的客戶看的是哪個時區的時間？",
      "desc": "電子郵件和提醒中的時間以此時區書寫。",
      "label": "時區",
      "noMatch": "沒有相符的時區",
      "save": "儲存",
      "failed": "無法儲存時區。請再試一次。",
      "choose": "選擇"
    },
    "desktopSetup": {
      "title": "歡迎使用 Adminium",
      "subtitle": "只需四個簡短步驟，Adminium 就能從你的資料庫生成一個管理應用程式。所有內容都保留在這台電腦上。",
      "progress": "設定進度",
      "back": "上一步",
      "continue": "繼續",
      "createAccount": "建立帳戶並繼續",
      "step": {
        "location": "歡迎",
        "database": "你的第一個資料庫",
        "account": "你的帳戶",
        "generate": "生成"
      },
      "dataDir": {
        "heading": "Adminium 應該把你的資料儲存在哪裡？",
        "description": "你的資料庫、設定和備份都存放在這個資料夾中。所有內容都保留在這台電腦上——不會上傳到任何地方。",
        "label": "資料夾",
        "loading": "正在讀取目前位置…",
        "pending": "繼續時 Adminium 會重新啟動，以便切換到這個資料夾。",
        "change": "變更…",
        "revert": "復原",
        "dialogTitle": "選擇 Adminium 儲存資料的位置",
        "cloudSyncTitle": "該資料夾會同步到雲端",
        "cloudSyncWarning": "Adminium 將資料儲存在 SQLite 檔案中。{provider} 會在背景複製「{folder}」中的檔案進行同步，這可能損毀正在開啟的資料庫——並在毫無提示的情況下遺失資料。請選擇 {provider} 之外的資料夾。",
        "chooseAnother": "選擇其他資料夾",
        "useAnyway": "仍然使用——我接受風險",
        "unusableTitle": "Adminium 無法使用該資料夾",
        "failed": "Adminium 無法使用該資料夾。"
      },
      "source": {
        "heading": "Adminium 應該根據什麼來建構？",
        "description": "Adminium 會讀取資料庫的結構並據此生成管理應用程式。你之後可以新增更多資料庫。",
        "groupLabel": "資料庫來源",
        "local": {
          "title": "建立新的本機資料庫",
          "description": "從零開始，或使用你已有的結構檔。資料庫會建立在你的資料夾中。",
          "name": "資料庫名稱",
          "namePlaceholder": "營運",
          "nameUnusable": "請至少使用一個字母或數字——檔名由此生成。",
          "fileHelper": "將建立 {file}",
          "schemaLabel": "起始方式",
          "blank": "空白",
          "fromFile": "結構檔",
          "schemaFile": "結構檔",
          "schemaFileHelper": ".sql、pg_dump、Prisma、Drizzle、TypeORM、Sequelize、schema.rb、Django 或 Adminium JSON。Adminium 會將其轉換為 SQLite。",
          "placeholder": "自動生成佔位資料",
          "placeholderHelper": "你匯入的結構沒有資料列。為每個資料表填入逼真的範例資料，讓儀表板和圖表立刻能夠呈現。"
        },
        "openSqlite": {
          "title": "開啟現有的 SQLite 檔案",
          "description": "讓 Adminium 指向這台電腦上的 .sqlite 檔案。檔案會在原處開啟——不會複製或移動。",
          "browse": "選擇一個 .sqlite 檔案…",
          "change": "選擇其他檔案…",
          "networkTitle": "該檔案位於網路共用上",
          "networkBody": "SQLite 的鎖定機制在網路檔案共用上並不可靠，寫入過程中斷線可能損毀資料庫。複製到這台電腦本機磁碟上更安全。"
        },
        "remote": {
          "title": "連線到伺服器資料庫",
          "description": "PostgreSQL 或 MySQL。需要一個可存取的網路資料庫；Adminium 自身的資料表仍然保留在這台電腦上。",
          "networkNote": "需要一個可存取的網路資料庫",
          "metaNote": "無論如何，Adminium 自身的資料表——你的頁面、設定和登入資訊——都保留在這台電腦的資料夾中。",
          "engine": "引擎",
          "name": "連線名稱",
          "namePlaceholder": "正式環境",
          "dsn": "連線字串",
          "dsnHelper": "Adminium 會在連線時測試它。如果你只需要儀表板，請使用唯讀角色。"
        },
        "demo": {
          "title": "體驗示範資料庫",
          "description": "一個現成的團隊營運資料庫，讓你在指向自己的資料之前先看看 Adminium 會建構出什麼。你可以隨時刪除它。",
          "unavailable": "此版本不包含示範資料，因此沒有可載入的內容。請選擇上面的某個選項。"
        }
      },
      "account": {
        "heading": "建立你的帳戶",
        "description": "這是這份 Adminium 的管理員帳戶。密碼用於保護你的備份以及你在網路上共用的對象——每次啟動時不會向你索取密碼。",
        "name": "你的姓名",
        "email": "電子郵件",
        "password": "密碼",
        "passwordHelper": "至少 {min} 個字元。",
        "confirm": "確認密碼",
        "strength": "密碼強度",
        "strengthLevels": {
          "weak": "弱",
          "fair": "普通",
          "good": "良好",
          "strong": "強"
        },
        "singleUser": "在這台電腦上略過登入",
        "singleUserHelper": "在這裡開啟時，Adminium 會自動為你登入。如果其他人也使用這台機器，請關閉此項。你之後可以在 設定 → 桌面 中變更。",
        "locale": "語言",
        "theme": "外觀",
        "alreadyExists": "這份 Adminium 已經有一個帳戶。請改用該帳戶登入。",
        "failed": "Adminium 無法建立該帳戶。"
      },
      "generate": {
        "checking": "正在檢查連線…",
        "creating": "正在設定你的資料庫…",
        "introspecting": "正在讀取你的結構——資料表、欄位和關聯…",
        "working": "處理中…",
        "offlineNote": "這一切都在這台電腦上完成。",
        "failedTitle": "Adminium 無法設定該資料庫",
        "refusedTitle": "Adminium 無法連線到該資料庫",
        "failedBody": "出了點問題。請重試。",
        "retry": "重試",
        "changeConnection": "修改連線",
        "connectRefused": "資料庫拒絕了連線。",
        "readFailed": "Adminium 無法讀取該資料庫的資料表。"
      }
    },
    "connectProvider": {
      "or": "或",
      "supabase": {
        "title": "連接 Supabase",
        "body": "登入 Supabase 並選擇一個專案。",
        "action": "連接 Supabase",
        "again": "重新連接 Supabase",
        "expired": "Supabase 連線已過期。",
        "failed": "無法連接 Supabase。",
        "connecting": "正在連接你的 Supabase 專案…",
        "picked": "已選擇。帳戶建立後，你將登入 Supabase。"
      },
      "existing": {
        "title": "使用現有專案",
        "change": "變更",
        "label": "輸入專案 {project} 的資料庫密碼",
        "labelNoName": "輸入此專案的資料庫密碼",
        "help": "營運方永遠看不到它：它直接傳送到此安裝。",
        "connect": "連接",
        "back": "返回",
        "failed": "此密碼未能連線。請檢查後再試一次。"
      }
    }
  },
  "views": {
    "baseView": "全部記錄",
    "menuLabel": "已儲存檢視",
    "saveAs": "將目前儲存為檢視…",
    "updateActive": "更新「{name}」",
    "rename": "重新命名…",
    "setDefault": "設為預設",
    "delete": "刪除…",
    "saveTitle": "儲存檢視",
    "save": "儲存檢視",
    "renameTitle": "重新命名檢視",
    "saveName": "儲存名稱",
    "nameLabel": "檢視名稱",
    "namePlaceholder": "例如：本月活躍",
    "nameRequired": "請輸入此檢視的名稱。",
    "saveFailed": "無法儲存檢視。",
    "deleteTitle": "刪除檢視",
    "deleteBody": "這會移除已儲存的檢視。你的資料不受影響。",
    "deletePrompt": "輸入檢視名稱以確認",
    "deleteConfirm": "刪除檢視",
    "savedToast": "檢視「{name}」已儲存。",
    "updatedToast": "檢視「{name}」已更新。",
    "defaultToast": "「{name}」現在是預設檢視。",
    "deletedToast": "檢視「{name}」已刪除。"
  },
  "builder": {
    "view": "檢視",
    "edit": "編輯",
    "done": "完成",
    "addWidget": "新增小工具",
    "saveLayout": "儲存版面",
    "saving": "正在儲存…",
    "savedShort": "已儲存",
    "options": "儀表板選項",
    "resetLayout": "重設版面",
    "resetTitle": "重設為共用版面？",
    "resetBody": "這會移除你的個人變更並還原所有人看到的儀表板。你的資料不受影響。",
    "resetConfirm": "重設版面",
    "resetDone": "版面已重設為共用預設值。",
    "sharedNote": "你正在編輯所有人都能看到的共用儀表板。",
    "personalNote": "你正在編輯個人版面——只有你能看到這些變更。",
    "sampleNote": "編輯時，卡片顯示的是範例數字。完成編輯後會恢復為你的資料。",
    "savedShared": "儀表板已為所有有權限的人儲存。",
    "empty": "此儀表板尚無任何小工具。",
    "emptyAction": "新增小工具",
    "palette": {
      "title": "新增小工具",
      "count": "{count} 個小工具",
      "searchLabel": "搜尋小工具",
      "searchPlaceholder": "搜尋小工具…",
      "clear": "清除搜尋",
      "noResults": "沒有小工具符合「{query}」。",
      "add": "新增 {name}",
      "added": "已新增 {name}。"
    },
    "inspector": {
      "title": "設定小工具",
      "empty": "此小工具沒有可設定的選項。",
      "locked": "已鎖定",
      "lockedHint": "此欄位由資料來源設定，無法在此處編輯。",
      "selectPlaceholder": "選擇…",
      "increment": "增加",
      "decrement": "減少",
      "done": "完成"
    },
    "item": {
      "configure": "設定 {name}",
      "duplicate": "複製 {name}",
      "remove": "移除 {name}",
      "removed": "已移除 {name}。",
      "duplicated": "已複製 {name}。",
      "unboundHint": "此小工具在這裡以及正式頁面上都顯示範例資料。請開啟「設定」將它連接到資料表。",
      "unbound": "範例資料"
    },
    "families": {
      "kpi": "關鍵指標",
      "charts": "圖表",
      "tables": "表格",
      "feeds": "動態",
      "calendar": "行事曆",
      "boards": "看板",
      "geo": "地圖",
      "media": "媒體",
      "communication": "溝通",
      "forms": "表單",
      "chrome": "導覽",
      "system": "系統",
      "domain": "領域"
    },
    "versions": "版本",
    "versionsEmpty": "尚未儲存任何版本",
    "saveAsVersion": "儲存為版本",
    "saveVersionTitle": "儲存版本",
    "saveVersionBody": "為目前文件建立快照。可隨時從「版本」還原。",
    "versionName": "版本名稱",
    "versionNamePlaceholder": "例如：Q3 費率調整前",
    "discard": "捨棄變更",
    "discardTitle": "捨棄你的變更？",
    "discardBody": "儀表板將回復到你開啟編輯器時的樣子。你的資料不受影響。",
    "discardConfirm": "捨棄變更",
    "keepEditing": "繼續編輯",
    "discarded": "變更已捨棄。",
    "binding": {
      "addFilter": "新增篩選條件",
      "brokenBody": "它已不符合此版本能理解的查詢格式，因此小工具在正式頁面上會顯示錯誤。",
      "brokenTitle": "此小工具的查詢已損毀",
      "bucketColumn": "日期欄位",
      "bucketRequired": "請選擇存放日期的欄位。",
      "bucketUnit": "時間分組單位",
      "columnNone": "無",
      "columnPlaceholder": "選擇欄位…",
      "connect": "連接資料",
      "edit": "編輯查詢",
      "event": {
        "category": "類別欄位（選填）",
        "date": "開始日期欄位",
        "end": "結束日期欄位（選填）",
        "title": "標題欄位"
      },
      "filterColumnRequired": "請選擇欄位。",
      "filterColumn": "欄位",
      "filterListHelper": "多個值請以逗號分隔。",
      "filterOp": "條件",
      "filterValue": "值",
      "fn": {
        "avg": "平均值",
        "countDistinct": "相異值計數",
        "count": "資料列筆數",
        "max": "最大值",
        "median": "中位數",
        "min": "最小值",
        "sum": "總和"
      },
      "groupByColumns": "直欄",
      "groupByRequired": "此檢視需要一個分組欄位。",
      "groupByRows": "橫列",
      "groupBy": "分組依據",
      "incompleteBody": "請填寫已標示的欄位——只寫了一半的查詢在正式儀表板上會失敗。",
      "incompleteTitle": "此查詢尚未完成",
      "limit": "最多擷取的資料列數",
      "loadingSchema": "正在載入資料表…",
      "lossyBody": "其中部分內容——額外的量值、排序或頁面篩選連結——不會顯示在這裡，若你儲存就會被捨棄。",
      "lossyTitle": "此查詢比編輯器所能處理的更進階",
      "measureColumnRequired": "此計算需要一個欄位。",
      "measureColumn": "計算欄位",
      "measureFn": "計算方式",
      "noConnectionBody": "只有隸屬於某個連線的頁面，才能將小工具繫結到資料。",
      "noConnectionTitle": "此頁面沒有資料庫連線",
      "noDateColumns": "此資料表沒有日期或時間戳記欄位。",
      "noFilters": "沒有篩選條件——資料表中的每一列都會被計入。",
      "noSnapshotBody": "資料表與欄位來自此連線上次的內省結果。請先在管理後台中執行內省，然後重新開啟此編輯器。",
      "noSnapshotTitle": "此連線沒有結構描述快照",
      "op": {
        "between": "介於",
        "ilike": "包含（不分大小寫）",
        "in": "是其中之一",
        "isNull": "是空值",
        "like": "包含",
        "notNull": "不是空值"
      },
      "orderAsc": "最舊／最小的在前",
      "orderBy": "排序依據",
      "orderDesc": "最新／最大的在前",
      "orderDir": "排序方向",
      "orderNone": "資料庫預設順序",
      "pickTableFirst": "請先選擇資料表，才能選擇其中的欄位。",
      "removeFilter": "移除篩選條件",
      "remove": "移除資料來源",
      "save": "使用此查詢",
      "sectionBreakdown": "分組",
      "sectionColumns": "欄位",
      "sectionFilters": "篩選條件",
      "sectionMeasure": "量值",
      "sectionRows": "資料列",
      "sectionSource": "來源",
      "sectionTime": "時間軸",
      "sectionWindow": "期間",
      "selectColumns": "要顯示的欄位",
      "selectRequired": "請至少選擇一個要顯示的欄位。",
      "shape": {
        "calendarEvents": "附日期的事件",
        "categorical": "每個類別一個值",
        "distribution": "單一欄位的分佈",
        "matrix": "由橫列與直欄組成的格線",
        "metricDelta": "一個數字，並與前一期間比較",
        "multiTimeseries": "每個類別一條隨時間變化的線",
        "recordList": "資料列清單",
        "record": "單一資料列",
        "singleMetric": "單一數字",
        "stream": "近期資料列的即時動態",
        "timeseries": "隨時間變化的值",
        "tree": "每個類別一個值，分成兩個層級",
        "geoPoints": "每個地點或地區一個值",
        "flows": "從一個類別流向另一個類別的數量",
        "ohlc": "每個期間的開盤、最高、最低與收盤價",
        "booleanMap": "每個鍵一個開／關標記"
      },
      "shapeHelper": "變更這項設定會改變可套用的查詢控制項。",
      "shapeLabel": "此小工具顯示的內容",
      "summaryColumns": "{count, plural, other {# 個欄位}}",
      "summaryFilters": "{count, plural, other {# 個篩選條件}}",
      "tableEmpty": "沒有符合的資料表。",
      "tablePlaceholder": "搜尋資料表…",
      "tableRequired": "請選擇要查詢的資料表。",
      "table": "資料表或檢視表",
      "title": "資料來源",
      "unbindableBody": "它呈現的資料形態是查詢引擎尚未支援的，因此會改用自己的範例內容。",
      "unbindableTitle": "此小工具尚無法查詢資料",
      "unboundBody": "它在這裡以及正式頁面上都顯示範例數字。請將它連接到資料表以顯示真實資料。",
      "unboundTitle": "尚未連接你的資料",
      "unit": {
        "day": "每日",
        "hour": "每小時",
        "month": "每月",
        "quarter": "每季",
        "week": "每週",
        "year": "每年"
      },
      "valueColumnRequired": "請選擇要計算的欄位。",
      "valueColumn": "數值欄位",
      "windowColumn": "日期欄位",
      "windowLast": "最近",
      "windowNone": "全部時間",
      "windowRequired": "與前一期間比較需要一個日期欄位。",
      "windowUnit": {
        "day": "天",
        "hour": "小時",
        "month": "個月",
        "quarter": "季",
        "week": "週",
        "year": "年"
      },
      "windowUnitLabel": "單位",
      "role": {
        "flagKey": "鍵欄位",
        "flagValue": "開／關欄位"
      },
      "roleColumnsRequired": "請填寫每個必填欄位，且在已填寫的欄位之前不能留空，因為這些欄位是依序讀取的。",
      "readKind": "讀取內容",
      "kind": {
        "query": "資料表的列",
        "cohort": "誰會回來（同期群）",
        "funnel": "列能走多遠（漏斗）"
      },
      "lossyPeriodBody": "其固定期間不在此顯示，儲存後將被捨棄。",
      "sectionCohort": "誰會回來",
      "cohort": {
        "first": "首個日期",
        "firstHelper": "每一列歸入該日期所在週或月的群組。",
        "firstRequired": "選擇每一列開始的日期。",
        "returns": "回來所在的資料表",
        "returnsHelper": "一個含有指向這些列之欄位的資料表。",
        "noReturns": "沒有資料表指向此表。",
        "returnsRequired": "選擇列回來所在的資料表。",
        "returnsPlaceholder": "選擇資料表…",
        "link": "關聯欄位",
        "linkRequired": "選擇指向此資料表的欄位。",
        "returnsDate": "回來的日期",
        "returnsDateRequired": "選擇列回來的日期。",
        "unit": "分組方式",
        "periods": "顯示的期數",
        "periodsHelper": "2 到 12 期，含目前這一期。",
        "value": "每個儲存格顯示",
        "percent": "佔該群組的比例",
        "count": "回來的數量"
      },
      "sectionFunnel": "列能走多遠",
      "funnel": {
        "by": "步驟",
        "byStages": "選項欄位的階段",
        "byDates": "日期欄位，依序",
        "stageColumn": "選項欄位",
        "noChoices": "此資料表沒有選項欄位。",
        "stageColumnRequired": "選擇一個選項欄位。",
        "steps": "步驟，依序",
        "stepsHelper": "位於較後步驟的列也計入之前的每一步。",
        "stepsRequired": "選擇 2 到 12 個步驟。",
        "dates": "當某列的該日期及之前所有日期都已填寫時，即視為到達該步驟。",
        "step": "第 {n} 步",
        "removeStep": "移除第 {n} 步",
        "addStep": "新增步驟",
        "datesRequired": "選擇 2 到 6 個不同的日期欄位，且不留空步驟。",
        "follows": "僅限看板期間內的列",
        "on": "期間讀取依據",
        "onFirst": "第一步的日期",
        "onRequired": "選擇讀取期間所依據的日期。"
      }
    }
  },
  "setup": {
    "title": "設定 Adminium",
    "subtitle": "建立第一位管理員。此操作只會進行一次。",
    "progress": "設定進度",
    "steps": {
      "account": "管理員帳戶",
      "consent": "隱私"
    },
    "account": {
      "name": "您的姓名",
      "email": "電子郵件",
      "emailInvalid": "請輸入有效的電子郵件地址。",
      "password": "密碼",
      "passwordHelper": "至少 {min} 個字元。",
      "passwordTooShort": "請至少使用 {min} 個字元。",
      "confirm": "確認密碼",
      "passwordMismatch": "兩次輸入的密碼不一致。",
      "continue": "繼續",
      "strength": "密碼強度",
      "strengthLevels": {
        "weak": "弱",
        "fair": "普通",
        "good": "良好",
        "strong": "強"
      }
    },
    "consent": {
      "telemetry": {
        "title": "分享匿名使用資料",
        "description": "協助我們瞭解應優先支援哪些資料庫引擎。預設關閉，除非您主動開啟。"
      },
      "updates": {
        "title": "檢查新版本",
        "description": "當有新版本（包括安全性修正）可用時顯示提示。這會向 GitHub 查詢最新發行版，因而會向 GitHub 揭露本執行個體的 IP 位址與版本。除此之外不會傳送任何內容。"
      },
      "sentTitle": "傳送的內容僅限於：",
      "sent": {
        "instanceId": "一組隨機執行個體 ID（在本機產生的 UUID；並非由您的姓名、主機或資料庫推導而來）",
        "version": "本執行個體執行的 Adminium 版本",
        "engines": "已連線的資料庫引擎類型（例如「postgres」）——僅類型"
      },
      "neverTitle": "絕不傳送：",
      "never": {
        "schema": "您的結構描述——不含任何資料表、欄位或列舉名稱",
        "rows": "您的資料——從不傳送任何一列",
        "connections": "連線字串、主機名稱或憑證",
        "people": "使用者的電子郵件、姓名或 ID",
        "llm": "AI 提示詞或執行內容"
      },
      "reversible": "兩項預設皆為關閉，之後您可以隨時在「設定」中變更。",
      "back": "返回",
      "finish": "建立管理員帳戶"
    },
    "error": {
      "alreadyCompleted": "本執行個體已完成設定。請使用現有的管理員帳戶登入。",
      "rejected": "伺服器拒絕了這些資訊。請檢查電子郵件與密碼後再試一次。",
      "failed": "設定失敗。請檢查您的網路連線後再試一次。"
    }
  },
  "about": {
    "title": "關於 Adminium",
    "subtitle": "版本、授權條款，以及本執行個體原始碼的位置。",
    "version": "版本",
    "license": "授權條款",
    "metaStore": "中繼資料儲存區",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "自由與開放原始碼",
      "body": "Adminium 以 MIT 授權條款開源。您可以自由地使用、研究、修改與分享它，也可以出售它或為他人代管；只需在程式碼中保留著作權與授權聲明。"
    },
    "viewLicense": "閱讀授權條款",
    "viewSource": "取得原始碼",
    "updates": {
      "title": "更新",
      "description": "本執行個體是否檢查新版本。"
    },
    "update": {
      "disabled": "更新檢查已關閉，因此本執行個體從不聯絡 GitHub。可在「設定」中開啟以得知新版本。",
      "current": "您正在使用最新版本。",
      "available": "Adminium {version} 已發行",
      "availableBody": "您目前執行的是 {version}。",
      "viewRelease": "檢視發行說明"
    },
    "desktop": {
      "unknown": "未知",
      "appVersion": "應用程式版本",
      "serverVersion": "伺服器版本",
      "migration": "中繼資料庫遷移",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Node 執行環境",
      "system": {
        "title": "系統"
      },
      "dataDir": "資料目錄",
      "reveal": "在資料夾中顯示",
      "secret": {
        "title": "祕密儲存",
        "safe": "由作業系統加密",
        "plainWarning": "此電腦沒有可用的系統金鑰圈，因此你的 Adminium 祕密以未加密方式儲存在磁碟上。任何能讀取本機檔案的人都能讀取它。請設定登入金鑰圈（或 Linux 祕密服務）並重新啟動 Adminium 以保護它。"
      },
      "updates": {
        "title": "更新",
        "mode": {
          "notify": "有新版本時通知我",
          "manual": "僅在我檢查時",
          "disabled": "關閉（離線）"
        },
        "disabledBody": "自動更新已關閉（離線）。請手動安裝新版本。",
        "check": "檢查更新",
        "checking": "正在檢查…",
        "lastChecked": "上次檢查 {when}",
        "available": "版本 {version} 可用",
        "none": "你已是最新版本。",
        "unavailable": "此安裝已關閉更新。",
        "error": "無法檢查更新。",
        "download": "下載更新",
        "downloading": "正在下載… {percent}%",
        "downloaded": "版本 {version} 已可安裝",
        "restart": "重新啟動以安裝",
        "downloadError": "下載未完成。你可以重試。",
        "toast": {
          "available": "有新版本的 Adminium 可用",
          "view": "檢視",
          "downloading": "正在背景下載更新",
          "downloaded": "更新已可安裝",
          "downloadedBody": "重新啟動 Adminium 以完成更新。",
          "restart": "立即重新啟動",
          "failed": "無法下載更新"
        }
      },
      "legal": {
        "title": "授權",
        "agpl": "Adminium Desktop 以 MIT 授權條款開源。",
        "viewLicense": "檢視授權",
        "licenseTitle": "MIT 授權條款",
        "licenseUnavailable": "此組建中沒有隨附的授權檔案。",
        "viewNotices": "第三方授權",
        "noticesTitle": "第三方聲明",
        "noticesUnavailable": "第三方聲明在應用程式封裝時產生，此組建中不可用。",
        "source": "原始碼",
        "close": "關閉"
      },
      "telemetry": {
        "title": "匿名使用資料",
        "label": "分享匿名使用資料",
        "description": "協助我們決定優先支援哪些資料庫引擎。除非你開啟，否則預設關閉；絕不會傳送結構描述、資料或個人資訊。",
        "saveFailed": "無法儲存該設定。請重試。"
      },
      "diagnostics": {
        "title": "診斷",
        "description": "有助於你回報問題的詳細資訊。不包含任何結構描述或資料。",
        "copy": "複製診斷資訊",
        "copied": "已複製",
        "showLogs": "顯示記錄",
        "dataSize": "資料大小：{size}"
      }
    },
    "putOnline": {
      "title": "將其上線",
      "body": "讓此安裝在它自己的公開位址上執行。",
      "cta": "將其上線…"
    },
    "countryCredit": {
      "before": "訪客所在國家：",
      "after": "（{licence}），資料來自 {month}。"
    }
  },
  "changelog": {
    "title": "變更紀錄",
    "subtitle": "產品更新與版本發佈。",
    "allReleases": "所有版本",
    "tag": {
      "new": "新增",
      "improved": "改進",
      "fixed": "修正",
      "security": "安全性"
    },
    "filter": {
      "all": "全部",
      "label": "依類型篩選變更"
    },
    "empty": {
      "title": "此篩選下沒有內容",
      "body": "尚無版本包含這類變更。",
      "clear": "顯示所有變更"
    }
  },
  "kb": {
    "title": "知識庫",
    "subtitle": "{count, plural, other {# 篇指南}} · 完整文件請見 docs.adminium.dev",
    "openDocs": "開啟文件",
    "browse": "依主題瀏覽",
    "hero": {
      "title": "需要什麼協助？",
      "subtitle": "搜尋指南、API 文件與疑難排解。",
      "placeholder": "搜尋知識庫…",
      "label": "搜尋知識庫",
      "clear": "清除搜尋"
    },
    "category": {
      "start": "入門",
      "connect": "連接資料",
      "api": "API 與開發",
      "security": "安全性與存取",
      "selfhost": "自架",
      "trouble": "疑難排解",
      "count": "{count, plural, other {# 篇文章}}",
      "selected": "篩選中"
    },
    "list": {
      "all": "所有指南",
      "clear": "清除篩選"
    },
    "empty": {
      "title": "沒有符合的指南",
      "body": "換個關鍵字，或前往 docs.adminium.dev 搜尋完整文件。",
      "openDocs": "開啟文件"
    },
    "article": {
      "apiKeys": {
        "title": "使用 API 金鑰驗證",
        "excerpt": "建立與撤銷金鑰，以及金鑰為何只向你顯示一次。"
      },
      "audit": {
        "title": "閱讀稽核紀錄",
        "excerpt": "誰在何時、從何處更動了什麼。"
      },
      "backup": {
        "title": "備份與搬遷執行個體",
        "excerpt": "export-zip 會打包伺服器組態；匯入後可在他處重現同一套設定。"
      },
      "columnRules": {
        "title": "欄位規則",
        "excerpt": "什麼填入欄位、欄位接受什麼、限制為何——每次寫入都生效，而不只是某一個表單。"
      },
      "connectDb": {
        "title": "連接你的第一個資料庫",
        "excerpt": "將 Adminium 指向 PostgreSQL、MySQL 或 SQLite，產生後台管理應用。"
      },
      "connectionFails": {
        "title": "資料庫連線失敗",
        "excerpt": "查看診斷卡片：主機、連接埠、TLS，以及資料庫須放行的 IP。"
      },
      "createDialog": {
        "title": "「新增」與「編輯」對話框",
        "excerpt": "每個欄位從何而來，以及如何自行設計而非使用產生的表單。"
      },
      "docker": {
        "title": "以 Docker 自架",
        "excerpt": "官方映像檔、docker-compose，以及獨立中繼資料庫的運行方式。"
      },
      "firstAdmin": {
        "title": "建立第一位超級管理員",
        "excerpt": "首次執行精靈會詢問什麼，以及它為何只能執行一次。"
      },
      "install": {
        "title": "安裝 Adminium",
        "excerpt": "用一道命令建立專案，或透過 docker run 或原始碼簽出執行 Adminium。"
      },
      "lineItems": {
        "title": "明細列與預訂",
        "excerpt": "帶即時合計的子列表格、了解既有預訂的日曆，以及每個標籤一筆記錄。"
      },
      "manifest": {
        "title": "頁面資訊清單",
        "excerpt": "頁面如何以組態描述，以及如何手動編輯。"
      },
      "missingTables": {
        "title": "自省後缺少資料表",
        "excerpt": "結構描述可見性、被排除的資料表，以及重新執行產生。"
      },
      "readOnly": {
        "title": "使用唯讀角色",
        "excerpt": "自省僅讀取結構描述中繼資料。請只授予 Adminium 必要的最小權限。"
      },
      "rest": {
        "title": "REST API 參考",
        "excerpt": "產生的應用所公開的每個端點，含請求與回應結構。"
      },
      "publicApi": {
        "title": "為你的頁面設定端點與金鑰",
        "excerpt": "讓頁面或其他伺服器呼叫你選定的資料表，金鑰的權限限定在所選端點與方法內。"
      },
      "apiDocsPage": {
        "title": "API 文件頁面",
        "excerpt": "發布 /api-docs，讓呼叫你的 API 的人可以瀏覽介面並試發請求。"
      },
      "roles": {
        "title": "角色與權限",
        "excerpt": "指派檢視者、編輯者與管理員，並以權限矩陣自訂角色。"
      },
      "schemaFile": {
        "title": "從結構描述檔產生",
        "excerpt": "上傳 Prisma schema、Django models.py、Rails schema.rb 或 .sql 傾印檔 —— 無需資料庫連線。"
      },
      "secrets": {
        "title": "Adminium 如何保存你的機密",
        "excerpt": "連線憑證以 ADMINIUM_SECRET 加密儲存，API 金鑰則以雜湊保存。"
      },
      "tableFilters": {
        "title": "篩選資料表",
        "excerpt": "六種篩選、頁面自動取得的兩個篩選，以及它們如何隨已儲存的檢視一起保留。"
      },
      "telemetry": {
        "title": "遙測與更新檢查",
        "excerpt": "兩者皆為選擇性啟用，預設關閉。啟用後會送出哪些內容。"
      },
      "saveAsApp": {
        "title": "將資料庫另存為應用程式",
        "excerpt": "把你在一個資料庫上建立的內容變成應用程式檔案，包括檢查、指紋和你儲存過的每個版本。"
      },
      "installOwnApp": {
        "title": "安裝別人儲存的應用程式",
        "excerpt": "安裝應用程式檔案前的檢查、它如何更新，以及每一種拒絕情況的白話說明。"
      },
      "appsPerDatabase": {
        "title": "一個應用程式用於多個資料庫",
        "excerpt": "為每個資料庫各安裝一次同一個應用程式：每一份各自保留什麼，以及所有副本共用一個版本。"
      },
      "workspaces": {
        "title": "工作區",
        "excerpt": "把伺服器的資料庫分組為工作區，每家企業一個，並選擇選單如何顯示它們。"
      },
      "workspaceSenders": {
        "title": "每個工作區一個寄件者",
        "excerpt": "為每個工作區設定自己的寄件者名稱、寄件地址和郵寄地址，並選擇範本以誰的身分寄出。"
      },
      "workspaceFiles": {
        "title": "工作區檔案",
        "excerpt": "把工作區的所有資料庫儲存為一個檔案，安裝到另一台伺服器上，並完成中途停止的安裝。"
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "這些設定僅適用於這台電腦上的 Adminium 應用程式，會儲存在本機，不會儲存到伺服器的設定中。",
      "title": "桌面設定"
    },
    "security": {
      "heading": "登入"
    },
    "requireLogin": {
      "label": "在此裝置上要求登入",
      "description": "Adminium 通常會在這台電腦上自動登入。開啟後，每次啟動都會要求輸入密碼——如果其他人也可能使用這台電腦，建議開啟。此設定會在下次開啟 Adminium 時生效。",
      "savedOn": "下次啟動時需要登入",
      "savedOff": "Adminium 將在這台電腦上略過登入",
      "saveFailed": "無法儲存此設定，請重試。"
    },
    "chip": {
      "local": "本機",
      "lanShare": "本機 · 已在區域網路分享",
      "remoteDb": "本機 + 遠端資料庫",
      "remoteDbOffline": "遠端資料庫離線",
      "remoteDbOfflineDetail": "無法連線 {names}。這些連線的頁面會顯示重新連線狀態。"
    },
    "lan": {
      "heading": "在區域網路中分享",
      "label": "允許此網路中的其他裝置使用 Adminium",
      "description": "同一網路中的其他電腦、平板和手機可以在瀏覽器中開啟 Adminium，並用各自的帳戶登入。Adminium 必須在這台電腦上保持開啟，他們才能存取。",
      "savedOn": "正在區域網路中分享",
      "savedOff": "已停止分享 — Adminium 恢復為僅限這台電腦",
      "saveFailed": "無法變更網路分享",
      "noUsers": "目前只有你擁有帳戶，因此還沒有其他人能登入。分享仍然可用 — 只是需要先邀請其他人才能使用。",
      "usersUnknown": "Adminium 無法檢查這台電腦上還有誰擁有帳戶。共用仍然有效，任何擁有帳戶的人都可以登入——只有這項檢查失敗了。",
      "acknowledge": "我知道了 — 我接下來會邀請其他人",
      "port": "連接埠",
      "portHelper": "預設 {port}",
      "portInvalid": "請輸入 1024 到 65535 之間的數字。",
      "applyPort": "變更連接埠",
      "portInUse": "連接埠 {port} 已被其他程式占用。",
      "portInUseHint": "未做任何變更 — 分享仍處於關閉狀態。",
      "portInUseNoSuggestion": "未做任何變更。請嘗試其他連接埠。",
      "tryPort": "嘗試 {port}",
      "urlsHeading": "在其他裝置上開啟",
      "noUrls": "這台電腦目前未連線到網路，因此沒有可分享的位址。連線 Wi-Fi 或插入網路線後，此清單會自動填入。",
      "copyUrl": "複製",
      "sessions": "{count, plural, =0 {沒有來自此網路的裝置登入} other {已有 # 台裝置從此網路登入}}",
      "sessionsUnknown": "正在檢查已連線的裝置…",
      "pending": "正在開始分享…",
      "mismatch": "Adminium 在此網路中仍可存取",
      "mismatchBody": "分享已關閉，但伺服器尚未釋放網路。請重新啟動 Adminium 以關閉它。",
      "transportTitle": "區域網路中的流量未加密。",
      "transportBody": "僅在你信任的網路中分享。如需遠端存取，請使用置於 HTTPS 之後的 Adminium 自架版本。",
      "firewall": "首次分享時，作業系統會詢問是否允許傳入連線 — 請選擇「允許」，否則其他裝置將無法存取 Adminium。",
      "manageTeam": "管理使用者與角色"
    },
    "stop": {
      "turn": "Designer 正在進行一輪操作。",
      "start": "正在將應用程式加入此專案。",
      "save": "正在儲存你的變更。",
      "restore": "正在還原較早的版本。",
      "style": "正在變更樣式。",
      "other": "此專案正在變更中。",
      "quitDetail": "如果現在結束，它會停在目前的位置。已寫入的內容會保留。",
      "closeDetail": "如果現在關閉專案，它會停在目前的位置。已寫入的內容會保留。",
      "quitAnyway": "仍要結束",
      "closeAnyway": "仍要關閉",
      "keepWorking": "繼續工作",
      "shareDetail": "如果現在分享，它會停在目前的位置。已寫入的內容會保留。",
      "shareAnyway": "停止並分享"
    },
    "shared": {
      "banner": "此專案正在你的網路上分享。分享期間 Designer 處於關閉狀態。",
      "details": "分享詳情"
    }
  },
  "capabilities": {
    "heading": "應用程式權限",
    "description": "您安裝的應用程式可以要求使用本電腦的硬體。您需逐一核准，並可隨時撤銷存取權限。",
    "grantedTo": "已允許 {app}",
    "status": {
      "available": "可用",
      "stub": "尚未可用",
      "unavailable": "無法使用"
    },
    "allow": {
      "action": "允許…"
    },
    "revoke": {
      "action": "撤銷",
      "saved": "已撤銷存取權限",
      "failed": "無法撤銷存取權限，請重試。"
    },
    "grant": {
      "saved": "已允許存取",
      "failed": "無法允許存取，請重試。"
    },
    "catalog": {
      "printerEscpos": {
        "name": "收據印表機 (ESC/POS)",
        "scope": "在收據印表機上列印並開啟連接的錢櫃"
      }
    },
    "consent": {
      "title": "允許 {app}？",
      "subtitle": "{app} 要求使用本電腦的硬體。",
      "willAllow": "這將允許 {app}：",
      "revokeNote": "您可以隨時在「設定 → 桌面」中撤銷。僅允許您信任的應用程式。",
      "deny": "暫不",
      "approve": "允許"
    }
  },
  "board": {
    "addCard": "新增卡片",
    "compose": {
      "placeholder": "卡片標題…",
      "add": "新增",
      "cancel": "取消"
    },
    "empty": {
      "title": "沒有看板欄",
      "body": "新增狀態欄位，將卡片分組到欄中。",
      "noRowsTitle": "還沒有卡片",
      "noRowsBody": "資料表中一有列，卡片就會顯示在這裡。"
    }
  },
  "calendar": {
    "dateRange": "日期範圍",
    "compose": {
      "placeholder": "事件標題…",
      "add": "新增",
      "cancel": "取消",
      "open": "新增事件",
      "choose": "此事件的對象",
      "choosePlaceholder": "請選擇…"
    },
    "agenda": {
      "empty": "尚無排程"
    }
  },
  "scheduler": {
    "prevWeek": "上一週",
    "nextWeek": "下一週",
    "week": "週",
    "month": "月",
    "resource": "資源",
    "coverage": "覆蓋",
    "addShift": "新增班次",
    "shiftCount": "{n} 個班次"
  },
  "planning": {
    "drawer": {
      "close": "關閉",
      "loading": "正在載入記錄",
      "error": "無法載入此記錄。"
    }
  },
  "chat": {
    "messageSent": "訊息已傳送",
    "sendFailed": "訊息無法傳送。"
  },
  "templates": {
    "crud": {
      "title": "記錄",
      "description": "可搜尋的資料表格，支援新增、編輯與刪除。"
    },
    "dashboard": {
      "title": "儀表板",
      "description": "由您自行排列的圖表與指標格線。"
    },
    "board": {
      "title": "看板",
      "description": "依狀態分欄的卡片，可在欄之間拖曳。"
    },
    "calendar": {
      "title": "行事曆",
      "description": "依日期排在月檢視或週檢視格線上的記錄。"
    },
    "scheduler": {
      "title": "排班",
      "description": "誰在做什麼——以每人一列的時間軸呈現。"
    },
    "logViewer": {
      "title": "記錄檔",
      "description": "密集且可篩選的事件列，附詳細追蹤。"
    },
    "files": {
      "title": "檔案",
      "description": "以可瀏覽的資料庫形式呈現檔案與資料夾。"
    },
    "chat": {
      "title": "聊天",
      "description": "附訊息歷史的對話討論串。"
    },
    "builder": {
      "title": "建立工具",
      "description": "用於製作文件與範本的拖放畫布。"
    },
    "wizard": {
      "title": "精靈",
      "description": "引導式的分步流程，逐步完成工作。"
    },
    "settings": {
      "title": "設定",
      "description": "以表單顯示一筆紀錄的設定。"
    },
    "directory": {
      "title": "通訊錄",
      "searchPlaceholder": "搜尋人員…",
      "allFilter": "全部",
      "clearFilters": "清除篩選",
      "detailTitle": "人員",
      "emptyTitle": "尚未有人員",
      "emptyBody": "資料表有資料後，人員會顯示在這裡。",
      "noMatchesTitle": "沒有相符的人員",
      "noMatchesBody": "試試其他搜尋詞或移除篩選。",
      "errorTitle": "無法載入此通訊錄",
      "loading": "正在載入人員",
      "memberCount": "{count} 人",
      "description": "以卡片呈現人員，並附組織圖。"
    },
    "masterDetail": {
      "title": "清單與詳情",
      "allFilter": "全部",
      "clearFilters": "清除篩選",
      "emptyTitle": "這裡還沒有內容",
      "emptyBody": "資料表有資料後，記錄會顯示在這裡。",
      "noMatchesTitle": "沒有相符的記錄",
      "noMatchesBody": "試試移除篩選。",
      "errorTitle": "無法載入此清單",
      "loading": "正在載入記錄",
      "selectPrompt": "選擇一筆記錄",
      "description": "左側是清單，選取的記錄顯示在旁邊。"
    },
    "queueInbox": {
      "title": "佇列",
      "approve": "核准",
      "reject": "拒絕",
      "allSegment": "全部",
      "approvedToast": "已核准 {count} 項。",
      "rejectedToast": "已拒絕 {count} 項。",
      "undoneToast": "已復原該決定。",
      "failedToast": "操作失敗。",
      "bulkFailed": "所選列中有 {failed}/{total} 列未能更新。",
      "undoFailedToast": "無法復原該決定。",
      "rejectTitle": "拒絕請求",
      "rejectCount": "已選 · {count}",
      "rejectNote": "請求者會收到通知與您的備註。",
      "rejectPlaceholder": "為請求者新增備註…",
      "rejectConfirm": "拒絕",
      "emptyTitle": "佇列是空的",
      "emptyBody": "新請求送達後會顯示在這裡。",
      "caughtUpTitle": "全部處理完畢",
      "caughtUpBody": "此索引標籤目前沒有請求。",
      "errorTitle": "無法載入此佇列",
      "loading": "正在載入佇列",
      "selectPrompt": "選擇一個請求",
      "daysUnit": "{count} 天",
      "description": "附有核准與拒絕操作的工作佇列。"
    }
  },
  "reports": {
    "title": "排程報表",
    "subtitle": "頁面的定期資料快照，以應用程式內通知送達。",
    "new": "新增報表",
    "loadFailed": "無法載入排程報表。",
    "saveFailed": "無法儲存此報表。",
    "nextRun": "下次執行",
    "emptyTitle": "尚未有排程報表",
    "emptyBody": "建立一個，即可定期取得任一資料表頁面的資料快照。",
    "createTitle": "新增排程報表",
    "editTitle": "編輯排程報表",
    "nameLabel": "名稱",
    "namePlaceholder": "例如：每週營收",
    "pageLabel": "頁面",
    "pagePlaceholder": "選擇頁面…",
    "frequencyLabel": "頻率",
    "frequency": {
      "daily": "每天",
      "weekly": "每週",
      "monthly": "每月"
    },
    "dayOfWeekLabel": "星期",
    "dayOfMonthLabel": "每月日期",
    "timeLabel": "時間",
    "timezoneLabel": "時區",
    "formatLabel": "送達方式",
    "formatHint": "資料快照（PDF/PNG 轉譯將在後續版本推出）——每次執行都會產生 CSV 快照與應用程式內通知。",
    "recipientsLabel": "收件者",
    "recipientsHint": "與報表一起儲存。郵件送達將在後續版本推出——目前執行結果以應用程式內通知提醒您。",
    "deliveryBadge": "CSV 快照",
    "delete": "刪除",
    "create": "建立",
    "cadence": {
      "daily": "每天 {time}（{zone}）",
      "weekly": "每週 · {day} {time}（{zone}）",
      "monthly": "每月 · {day} 日 {time}（{zone}）"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "應用程式內",
      "email": "郵件",
      "push": "推播"
    },
    "event": {
      "reportReady": "排程報表已就緒",
      "reportFailed": "排程報表失敗",
      "backupCompleted": "備份完成",
      "ruleNotice": "規則發出的通知",
      "mention": "有人提到了我",
      "formsAnswer": "表單有新回覆",
      "formsLimit": "表單已達到上限",
      "chatBudget": "聊天的自動回答今天已停止",
      "chatWaiting": "網站聊天正在等待真人",
      "chatPaused": "新的網站聊天已暫停",
      "translationsFilled": "一次 AI 填寫已結束",
      "mailMailbox": "某個信箱已停止接收郵件",
      "mailSending": "郵件已停止透過登入寄出",
      "deskReplyUndelivered": "有回覆未送達客戶",
      "deskMailHeld": "服務台有一封被暫扣的郵件",
      "deskAssigned": "有工單指派給您",
      "deskAtRisk": "工單的目標有風險",
      "deskWeek": "您團隊在客服中心的一週",
      "pinTablet": "共用平板電腦上多次輸入了錯誤的 PIN 碼",
      "pinNewCode": "有人為您產生了共用平板電腦的新初始碼"
    }
  },
  "theme": {
    "toLight": "淺色模式",
    "toDark": "深色模式"
  },
  "audit": {
    "action": {
      "view": "檢視"
    },
    "actor": {
      "apiKey": "API 金鑰",
      "automation": "自動化",
      "system": "系統",
      "user": "使用者"
    },
    "category": {
      "auth": "登入與帳戶",
      "automation": "自動化",
      "connection": "連線",
      "data": "記錄",
      "export": "匯入與匯出",
      "llm": "AI 協助",
      "rbac": "角色與權限",
      "schema": "結構描述",
      "settings": "設定",
      "system": "系統",
      "addOn": "附加元件",
      "app": "應用程式",
      "payments": "付款",
      "leads": "尋找公司"
    },
    "column": {
      "action": "動作",
      "actor": "執行者",
      "category": "類別",
      "details": "詳細資料",
      "when": "時間"
    },
    "drawer": {
      "actorId": "執行者 ID",
      "actorKind": "執行者類型",
      "after": "變更後",
      "before": "變更前",
      "category": "類別",
      "changes": "變更內容",
      "connection": "連線",
      "field": "欄位",
      "ip": "IP 位址",
      "noChanges": "此動作沒有記錄變更前後的內容。",
      "none": "無",
      "requestId": "要求 ID",
      "resource": "資源",
      "subtitle": "{actor} · {when}",
      "truncated": "已於 16 KB 處截斷",
      "userAgent": "使用者代理程式",
      "subtitleVia": "{actor}，透過 {name} · {when}"
    },
    "empty": {
      "body": "資料、結構描述、設定與權限的變更，會在發生時顯示在這裡。",
      "filtered": {
        "body": "請擴大日期範圍，或清除類別篩選。",
        "title": "沒有項目符合這些篩選條件"
      },
      "title": "尚未記錄任何項目"
    },
    "filterActor": "執行者 ID",
    "filterCategoryAny": "任何類別",
    "filterCategory": "依類別篩選",
    "filterFrom": "起始",
    "filterTo": "結束",
    "listFailed": {
      "title": "無法載入稽核紀錄"
    },
    "loadMore": "載入較舊的項目",
    "subtitle": "這台伺服器上的每一項變更、由誰執行，以及變更了什麼。",
    "title": "稽核紀錄",
    "via": "透過 {name}"
  },
  "security": {
    "password": {
      "changedBody": "下次登入時請使用新密碼。其他裝置仍保持登入——若你希望它們登出，請結束這些工作階段。",
      "changed": "密碼已變更",
      "confirm": "確認新密碼",
      "current": "目前的密碼",
      "failed": "無法變更你的密碼",
      "helper": "至少 {min} 個字元。",
      "mismatch": "兩次輸入的密碼不一致。",
      "new": "新密碼",
      "submit": "變更密碼",
      "title": "密碼"
    },
    "sessions": {
      "expires": "{at} 到期",
      "failedBody": "這份清單是唯一能顯示你的帳戶在哪些地方登入的地方，因此清單是空的時候，應視為狀態不明，而不是視為沒有任何登入。",
      "failed": "無法讀取你的工作階段",
      "ip": "IP {ip}",
      "loading": "正在尋找其他已登入的裝置…",
      "noIp": "未記錄 IP",
      "revokeBody": "該工作階段會立即結束，正在使用它的人必須重新登入。",
      "revokeFailed": "無法將該裝置登出",
      "revokeTitle": "將此裝置登出",
      "revoke": "登出",
      "seenUnknown": "上次活動：不明",
      "seen": "上次活動 {since}",
      "thisDevice": "這台裝置",
      "title": "已登入的裝置",
      "unknownDevice": "無法辨識的裝置"
    },
    "subtitle": "你的密碼、你的第二道驗證，以及你目前登入的所有位置。",
    "title": "安全性",
    "twoFactor": {
      "activateFailed": "這組驗證碼未被接受",
      "activate": "啟用兩步驟驗證",
      "body": "驗證器應用程式會產生一組 6 位數驗證碼，Adminium 會在你輸入密碼之後要求輸入它。",
      "code": "驗證器應用程式中的驗證碼",
      "copyKey": "複製設定金鑰",
      "copyLink": "複製設定連結",
      "disableBody": "你的帳戶會恢復為僅使用密碼，而你的備用碼將會失效。",
      "disableConfirm": "關閉",
      "disableFailed": "無法關閉兩步驟驗證",
      "disablePassword": "你的密碼",
      "disableTitle": "關閉兩步驟驗證",
      "disable": "關閉兩步驟驗證",
      "enrollFailed": "無法開始設定",
      "enroll": "設定兩步驟驗證",
      "hide": "隱藏設定金鑰",
      "off": "未啟用",
      "on": "已啟用",
      "recovery": {
        "body": "如果你遺失了驗證器，每一組備用碼都可以讓你登入一次。它們只會在現在顯示這一次。",
        "copy": "複製備用碼",
        "title": "儲存你的備用碼"
      },
      "reveal": "顯示設定金鑰",
      "secretHelper": "無法掃描？把設定連結貼到你的驗證器中，或手動輸入這組金鑰。",
      "qr": "用驗證器應用程式掃描的 QR 碼",
      "scan": "用手機上的驗證器應用程式掃描此碼，然後輸入它顯示的代碼。此碼僅在此時顯示。",
      "secret": "設定金鑰",
      "title": "兩步驟驗證"
    },
    "figma": {
      "title": "Figma",
      "none": "未連線。請在設計工具的「附加」選單中選擇「從 Figma…」來連線 Figma。",
      "connectedAs": "已以 {handle} 連線到 Figma",
      "kept": "僅為你加密保存在此伺服器上。只有你自己的匯入會使用它。",
      "environment": "正在使用此專案環境中設定的 Figma 權杖。",
      "changeToken": "更換權杖",
      "disconnect": "中斷連線",
      "newToken": "新權杖",
      "saveToken": "儲存權杖",
      "cancel": "取消",
      "close": "關閉",
      "refused": "Figma 未接受此權杖。請檢查後重新貼上。",
      "off": "此伺服器已關閉 Figma：網路功能已關閉。",
      "unreachable": "Figma 沒有回應。請稍後重試。",
      "disconnectTitle": "中斷 Figma 連線？",
      "disconnectBody": "已在設計工具中的匯入內容會保留。"
    }
  },
  "team": {
    "action": {
      "reactivate": "重新啟用",
      "remove": "刪除",
      "resend": "新連結",
      "roles": "角色",
      "suspend": "停權",
      "handOn": "移交其資料列"
    },
    "column": {
      "actions": "操作",
      "lastSeen": "上次活動",
      "person": "人員",
      "roles": "角色",
      "status": "狀態",
      "teams": "團隊"
    },
    "counts": "{active} 位啟用中 · {invited} 位已邀請 · {suspended} 位已停權",
    "empty": {
      "body": "邀請團隊成員加入，讓他們擁有自己的登入帳戶與角色。",
      "filtered": {
        "body": "清除篩選條件，即可看到完整的成員名冊。",
        "title": "沒有人符合這些篩選條件"
      },
      "title": "目前只有你擁有帳戶"
    },
    "filterRoleAny": "任何角色",
    "filterRole": "依角色篩選",
    "filterStatusAny": "任何狀態",
    "filterStatus": "依狀態篩選",
    "invite": {
      "copied": "已複製",
      "copyLink": "複製連結",
      "created": {
        "body": "請你自己把這個連結傳送給 {email}。它只會顯示這一次——Adminium 只保存它的雜湊值，因此一旦遺失，你就必須刪除這份邀請並重新發出一份新的。",
        "title": "邀請已建立",
        "bodyEmailed": "Adminium 已透過電子郵件將此連結寄給 {email}。連結也顯示在這裡，以防郵件未送達；它只顯示一次——Adminium 只儲存其雜湊值。"
      },
      "emailIt": "以電子郵件寄送邀請",
      "expiresRelative": "此連結將於 {at} 失效（{relative}）。",
      "expires": "此連結將於 {at} 失效。",
      "noEmail": {
        "smtp": "此執行個體未設定 SMTP 伺服器，因此沒有任何可用來寄送郵件的方式。請透過你原本就信任的管道分享這個連結。",
        "title": "Adminium 沒有以電子郵件寄出這個連結",
        "unknown": "Adminium 無法確認此執行個體是否能夠寄送郵件。請透過你原本就信任的管道分享這個連結。"
      },
      "emailed": {
        "title": "Adminium 已透過電子郵件寄出此連結",
        "body": "邀請正在寄送給 {email}。如果幾分鐘後仍未收到，請透過您信任的管道分享上面的連結。"
      }
    },
    "inviteButton": "邀請團隊成員",
    "inviteDialog": {
      "description": "Adminium 會建立帳戶，並給你一組一次性的啟用連結，讓你轉交出去。",
      "emailPlaceholder": "name@example.com",
      "email": "電子郵件",
      "failed": "無法建立邀請",
      "namePlaceholder": "例如：陳怡君",
      "name": "姓名",
      "rolesHelper": "請選擇足以讓他們完成工作的最小權限角色。之後可以再變更。",
      "roles": "角色",
      "submit": "建立邀請",
      "title": "邀請團隊成員"
    },
    "listFailed": {
      "title": "無法載入成員名冊"
    },
    "loadMore": "載入更多",
    "neverSignedIn": "從未登入",
    "noRoles": "沒有角色",
    "remove": {
      "body": "這會抹除 {name} 的帳戶、他們的偏好設定與登入工作階段，並把他們變更過的設定紀錄中的姓名清空。改用「停權」則會保留上述全部內容，只是讓他們無法登入。此操作無法復原。",
      "confirm": "永久刪除",
      "prompt": "輸入「{email}」以確認",
      "title": "永久刪除帳戶",
      "failed": "未刪除該帳戶",
      "rows": {
        "needed": "請先選擇由誰接手這些資料列。",
        "line": "{table}：{count}",
        "to": "移交給",
        "choose": "選擇人員…",
        "kept": "私人資料表中的列維持原狀：其他人都不能讀取。",
        "unreadable": "無法檢查 {names}。那裡的資料列可能仍提到此人。"
      }
    },
    "roles": {
      "unavailable": "你的帳戶無法檢視角色，因此無法在這裡指派任何角色。",
      "above": "擁有你沒有的權限的角色，無法在此授予或移除。",
      "refused": "你只能授予其權限你自己都擁有的角色，也不能移除權限比你多的角色。",
      "accountRefused": "此人擁有你無法觸及的權限或資料列，因此你無法變更其電子郵件或傳送新的登入連結給對方。",
      "reachRefused": "這會讓你能存取你的角色未授予的資料列。",
      "signInLocked": "此人擁有你無法觸及的權限或資料列，因此只有能觸及這些內容的人才能傳送新連結。"
    },
    "rolesDialog": {
      "description": "使用者會取得他所擁有的所有角色的權限總和。",
      "failed": "無法變更角色",
      "title": "{name} 的角色",
      "invitedNote": "為此人指派其他角色會使其目前的邀請失效：之後請傳送新連結給對方。"
    },
    "rolesLocked": "變更角色需要「管理角色」權限。",
    "search": "搜尋姓名或電子郵件",
    "sampleNote": "{count} 位範例人員來自某個應用程式的範例資料。他們無法登入，移除範例資料時會一併移除。",
    "status": {
      "active": "啟用中",
      "invited": "已邀請",
      "sample": "範例人員",
      "suspended": "已停權"
    },
    "subtitle": "所有可以登入的人，以及他們的角色和團隊。",
    "title": "人員",
    "twoFactorOn": "已啟用兩步驟驗證",
    "twoFactorShort": "2FA",
    "actionFailed": "未能完成此變更",
    "teams": {
      "title": "團隊",
      "failed": "團隊未變更",
      "over": "{name} 帶領的人數超過 {max}。只能存取前 {max} 人的資料列。",
      "empty": "尚無團隊",
      "deleteTitle": "刪除「{name}」？",
      "deleteBody": "其負責人將無法再存取成員的資料列。任何人的帳號和資料列都不受影響。",
      "delete": "刪除團隊",
      "memberCount": "{count, plural, other {# 人}}",
      "noMembers": "這個團隊裡還沒有人。",
      "leads": "負責人",
      "removeLabel": "將 {name} 從 {team} 移除",
      "addMember": "選擇人員…",
      "sample": "{name}（範例）",
      "add": "新增",
      "pageSubtitle": "一組組人員，每組都有負責人。",
      "notice": "當角色設為「其團隊的」時，團隊決定一個人能開啟誰的記錄。",
      "rolesLink": "角色與存取",
      "newTeam": "新增團隊",
      "summary": "{teams, plural, other {# 個團隊}} · {people, plural, other {# 人}}屬於至少一個團隊",
      "loadFailed": "無法讀取團隊。",
      "caption": "團隊、各自的負責人及成員",
      "colTeam": "團隊",
      "colLead": "負責人",
      "colMembers": "成員",
      "noLead": "無負責人",
      "onlyLead": "僅負責人",
      "inAll": "{names} · 共 {count, plural, other {# 人}}",
      "emptyBody": "在有團隊之前，設為「其團隊的」的角色與「自己的」能開啟的資料列相同。",
      "untitled": "未命名團隊",
      "sheetEyebrow": "團隊",
      "nameLabel": "名稱",
      "namePlaceholder": "例如：北區",
      "people": "人員",
      "peopleHint": "勾選負責人。負責人的「其團隊的」涵蓋這裡的每個人。",
      "addLabel": "新增人員",
      "save": "儲存團隊",
      "needName": "請先為團隊命名。"
    },
    "teamLeads": "{team}（負責人）",
    "handOver": {
      "title": "將其 {count, plural, other {# 列}}移交給…",
      "remove": "這些歸 {name} 所有。永久移除後它們將無人負責：請選擇由誰接手。",
      "suspend": "這些歸 {name} 所有。停權後它們仍歸 {name}，直到有人接手。",
      "later": "{name} 已被停權，這些仍歸其所有。請選擇由誰接手。",
      "keep": "暫不移交",
      "laterTitle": "移交 {name} 的資料列",
      "unknown": "無法讀取哪些資料列指向 {name}。",
      "none": "沒有資料列指向 {name}。",
      "failed": "資料列未移交",
      "confirm": "移交"
    },
    "suspend": {
      "title": "停權 {name}？",
      "body": "{name} 將無法再登入，並會在所有地方登出。其帳號、角色和歷史都會保留，你可以重新啟用。",
      "failed": "帳號未停權",
      "confirmHand": "移交並停權"
    },
    "apiKeys": {
      "revokedOnSuspend": "{name} 建立的所有 API 金鑰現在都會被撤銷。重新啟用 {name} 不會恢復這些金鑰。",
      "revokedOnRemove": "{name} 建立的所有 API 金鑰都會被撤銷。"
    },
    "statusLinks": {
      "end": "終止 {name} 複製的 {count, plural, other {# 個狀態頁面連結}}",
      "why": "{name} 仍可能開啟這些連結。已傳送訊息中的連結也會失效；下一則訊息會產生新連結。",
      "confirm": "終止連結",
      "endAny": "終止 {name} 複製的所有狀態頁面連結"
    }
  },
  "invoices": {
    "copySuffix": "{name}（副本）",
    "untitled": {
      "invoice": "未命名發票",
      "template": "未命名範本"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name}（副本）",
    "untitled": {
      "report": "未命名報表",
      "template": "未命名範本"
    }
  },
  "shell": {
    "assistant": {
      "open": "詢問 {name}",
      "working": "{name} 正在處理",
      "unread": "1 則未讀回答",
      "proposal": "有一項變更等待你確認"
    }
  },
  "quietHours": {
    "title": "勿擾時段",
    "leadOn": "在這些時段內，通知仍會顯示在鈴鐺中，但不發出聲音。只有其郵件會等待，在時段結束時傳送。規則標為緊急的內容會立即傳送。",
    "leadOff": "已關閉。通知及其郵件會即時送達。",
    "on": "開",
    "off": "關",
    "zone": "你的時區",
    "zoneDefault": "企業的時區（{zone}）",
    "days": "日期和時間",
    "fromShort": "從",
    "toShort": "至",
    "from": "勿擾開始，{day}",
    "to": "勿擾結束，{day}",
    "endsOn": "{day}結束",
    "copy": "每天使用{day}的時間",
    "example": "{day} {from} 到達的郵件會在{endDay} {to} 傳送，除非其類型已在下方勾選。",
    "always": "仍立即通知我以下內容…",
    "alwaysNote": "摘要有自己的日期和時間，見下方。",
    "summariesTitle": "摘要",
    "summariesLead": "規則寄給你的、包含你自己的資料列的郵件，例如每週摘要。每份都是郵件：在你的勿擾時段，它會像其他郵件一樣等待。",
    "summariesOff": "已關閉。沒有規則會寄給你摘要。你的日期和時間會保留，等你重新開啟時使用。",
    "digestDay": "日期",
    "digestWhenRun": "各摘要產生的當天",
    "digestTime": "時間"
  },
  "consent": {
    "panel": {
      "title": "電子郵件同意",
      "replied": "已回覆",
      "repliedHint": "對方回覆了一封行銷郵件。這會停止寄給對方的郵件序列。",
      "record": "記錄同意…",
      "saidNo": "已拒絕",
      "loadFailed": "無法載入電子郵件同意。",
      "retry": "重試",
      "loading": "正在載入電子郵件同意…",
      "banner": "自 {date} 起在禁止寄送郵件名單上（{why}）。行銷郵件會略過對方；報價單、收據等服務郵件仍會送達。",
      "erased": "此人已被刪除。其地址保留在禁止寄送郵件名單上，因此不會再收到任何郵件。不保留關於此人的其他任何資訊。",
      "noAddress": "此記錄還沒有電子郵件地址。",
      "history": "同意記錄",
      "historyNote": "最新的在前。依發生時保存；項目無法編輯。",
      "historyEmpty": "尚無記錄。"
    },
    "purpose": {
      "newsletter": "電子報",
      "surveys": "問卷"
    },
    "state": {
      "yes": "可寄送郵件",
      "notAsked": "未詢問",
      "unsubscribed": "已取消訂閱",
      "no": "已拒絕"
    },
    "why": {
      "link": "已取消訂閱",
      "spam": "被標記為垃圾郵件",
      "bounce": "郵件被退回",
      "hand": "手動新增",
      "relayUnsubscribe": "透過郵件服務取消訂閱",
      "oldMark": "在開始記錄之前取消訂閱",
      "leadFinder": "透過 Lead finder 提出異議",
      "erased": "應要求刪除"
    },
    "how": {
      "inPerson": "當面",
      "phone": "電話",
      "email": "電子郵件",
      "paper": "紙本"
    },
    "line": {
      "form": "在表單「{form}」中同意",
      "formVersion": "在表單「{form}」中同意（措辭 {version}）",
      "confirmed": "已透過電子郵件確認",
      "confirmedOn": "已於 {date} 透過電子郵件確認",
      "recorded": {
        "inPerson": "當面同意，由 {name} 記錄",
        "phone": "透過電話同意，由 {name} 記錄",
        "email": "透過電子郵件同意，由 {name} 記錄",
        "paper": "在紙本上同意，由 {name} 記錄"
      },
      "ticked": "由 {name} 勾選",
      "unticked": "由 {name} 取消勾選",
      "reviewYes": "由 {name} 確認",
      "reviewYesExtra": "（在開始記錄之前勾選）",
      "reviewNo": "{name} 在寄送審核時排除",
      "import": "從檔案匯入",
      "importNo": "從檔案匯入為拒絕",
      "ownPageYes": "在自己的頁面上同意",
      "ownPageNo": "在自己的頁面上拒絕",
      "forget": "要求刪除其資料",
      "ruleYes": "由自動化設為是",
      "ruleNo": "由自動化設為否",
      "apiYes": "透過 API 設為是",
      "apiNo": "透過 API 設為否",
      "systemYes": "設為是",
      "systemNo": "設為否",
      "unsubscribed": {
        "newsletter": "透過郵件連結取消訂閱了電子報",
        "surveys": "透過郵件連結取消訂閱了問卷"
      },
      "unsubscribedAll": "透過郵件連結取消訂閱了所有行銷郵件",
      "oneClick": "透過郵件應用程式的取消訂閱按鈕取消訂閱",
      "mailService": "被郵件服務停止",
      "replied": "已回覆 — 郵件序列已停止",
      "by": "由 {name}",
      "from": "來自 {ip}",
      "note": "「{note}」"
    },
    "toast": {
      "recorded": "已記錄同意：{purpose}。",
      "replied": "已標記為回覆。寄給對方的郵件序列會停止。",
      "saidNo": "對方現已在禁止寄送郵件名單上。",
      "already": "對方已在禁止寄送郵件名單上。",
      "failed": "未儲存。請重試。",
      "erased": "此人已被刪除：不再記錄關於此人的任何資訊。"
    },
    "confirm": {
      "repliedTitle": "標記為已回覆？",
      "repliedConfirm": "標記為已回覆",
      "saidNoTitle": "加入禁止寄送郵件名單？",
      "saidNoBody": "從現在起行銷郵件會略過對方；報價單、收據等服務郵件仍會送達。只有 Super Admin 能將其移出名單。",
      "saidNoConfirm": "加入名單",
      "cancel": "取消"
    },
    "dialog": {
      "title": "記錄同意",
      "purpose": "目的",
      "how": "對方如何同意？",
      "note": "備註",
      "stamp": "您的姓名和今天的日期會一併儲存。",
      "cancel": "取消",
      "save": "記錄同意",
      "close": "關閉"
    }
  },
  "shownIn": {
    "label": "顯示於",
    "all": "所有工作區",
    "chosen": "僅這些工作區",
    "none": "無工作區",
    "noneHint": "未在任何工作區列出。勾選一個即可在那裡列出。已在使用它的內容仍會傳送它。",
    "unseen": "{count, plural, other {也顯示在 # 個你看不到的工作區中。}}",
    "unseenChip": "{count, plural, other {另外 # 個工作區}}",
    "filter": {
      "label": "工作區",
      "other": "其他資料庫"
    },
    "hidden": {
      "here": "未在 {workspace} 中列出。使用它的內容仍會傳送它。",
      "other": "未在此處列出。使用它的內容仍會傳送它。"
    },
    "kind": {
      "emailTemplate": "郵件範本",
      "report": "報表版面",
      "invoice": "發票版面"
    },
    "deletePlan": {
      "lead": "{count, plural, other {有 # 項僅在此處列出。刪除後，它們將不在任何工作區中列出：}}",
      "after": "它們會保留，使用它們的內容仍會傳送它們。你之後可以為它們選擇新的工作區。"
    },
    "saveFailed": "無法變更它的列出位置",
    "docsLink": "「顯示於」如何運作"
  },
  "appCopies": {
    "retired": {
      "body": "它已不在這個地址。請開啟你要找的那一份：",
      "open": "在 {database} 上開啟",
      "title": "{app} 安裝在 {databases} 上"
    }
  },
  "appFiles": {
    "download": {
      "action": "下載",
      "again": "再次下載",
      "appLabel": "下載 {name}",
      "body": "檔案包含畫面及其原始碼，另一台伺服器可以繼續編輯。建置設定和指令碼不包含在內。",
      "buildFailed": "畫面建置失敗，因此無法封裝。{message}",
      "cancel": "取消",
      "catalog": "這個應用程式來自目錄。它的畫面在這裡永遠不會被重新封裝。",
      "checkFailed": "應用程式沒有通過檢查，因此無法封裝。",
      "close": "完成",
      "closeLabel": "關閉",
      "copied": "已複製",
      "copy": "複製",
      "downloading": "正在下載 {file}",
      "fingerprint": "指紋",
      "fingerprintHint": "安裝它的人可以用它核對檔案。",
      "hitId": "{file}，第 {line} 行：此伺服器的 ID",
      "hitSecret": "{file}，第 {line} 行：此伺服器保存的機密",
      "leaks": "該檔案會包含必須留在此伺服器上的內容，因此未產生。請從這些檔案中移除它，然後重新下載。",
      "noVersions": "還沒有建置任何內容，因此沒有可下載的。",
      "notInstalled": "這個應用程式還沒有從其資料夾安裝，因此沒有起始版本。",
      "notYet": "按下「下載」時產生",
      "packing": "正在檢查、建置並封裝…",
      "title": "下載 {app}",
      "tooLarge": "檔案將有 {size}，而上傳最多 32 MB。通常是畫面或範例列中的大圖片造成的。",
      "version": "版本",
      "versionBelow": "不能低於應用程式目前的版本 {version}。",
      "versionShape": "版本是三個數字，例如 1.2.0。"
    }
  },
  "workspaces": {
    "filter": {
      "label": "工作區",
      "all": "所有工作區"
    },
    "column": "工作區",
    "alsoIn": "也在 {workspace} 中",
    "section": {
      "addOn": "擴充功能"
    },
    "serverNav": "伺服器",
    "card": {
      "server": "伺服器",
      "notInOne": "不在工作區中",
      "workspace": "工作區"
    },
    "menu": {
      "title": "{server} 上的工作區",
      "manage": "管理工作區"
    },
    "databases": "{count, plural, other {# 個資料庫}}",
    "view": {
      "label": "顯示工作區",
      "one": "逐一顯示",
      "all": "全部在同一個選單中",
      "caption": "適用於此伺服器上的所有人。",
      "docsLink": "兩種顯示方式有何不同"
    },
    "switched": "已切換到 {name}"
  },
  "operatorLock": {
    "chip": "由營運方設定",
    "lockedOff": "營運方已為此安裝關閉此項。"
  },
  "operatorSwitches": {
    "sqlite": "此安裝不開啟 SQLite 檔案：營運方只允許資料庫伺服器。",
    "unlistedHost": "此安裝只連線至營運方允許的資料庫主機。",
    "otherLogin": "在此資料庫主機上，只有營運方分配給此安裝的登入名稱和資料庫可用。",
    "metaFixed": "營運方決定此安裝在哪裡保存自身資料。",
    "storage": "營運方將此安裝的檔案保存在自己的磁碟上，因此無法新增或測試其他儲存位置。",
    "webhooks": "營運方已為此安裝關閉 Webhook 步驟。",
    "aiProvider": "營運方在此安裝上只允許使用你自己的 Anthropic、OpenAI 或 Google 金鑰。",
    "aiAddress": "營運方不允許在此安裝上使用你自己的 AI 位址。",
    "payments": "營運方已為此安裝關閉付款服務。",
    "smsProviders": "營運方已為此安裝關閉簡訊。",
    "askOperator": "只有營運此安裝的人才能變更此項。",
    "dataOverCap": "此資料庫已超過試用版的大小上限，因此為唯讀。請刪除一些列以繼續。",
    "storageOverCap": "此安裝的檔案已超過試用版的上限，無法再儲存任何內容。請刪除一些檔案以繼續。",
    "extraSources": "試用版最多連接 3 個資料庫。請移除一個後再連接其他資料庫。",
    "sizeCapNotice": "此資料庫已超過試用版 {limit} MB 的上限，因此為唯讀。請刪除一些列以繼續。",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "上限 {limit} MB",
    "sizeCapReadOnly": "唯讀：資料庫已超過試用版的上限",
    "packageUploads": "營運方在此安裝中只從目錄安裝附加元件和應用程式，因此上傳已關閉。",
    "serverCodeUploads": "此安裝只接受不含伺服器程式碼的上傳套件。此套件含有會在伺服器上執行的部分。",
    "uploadLimit": "此安裝每天接受 {limit} 次套件上傳，今天的次數已用完。請稍後再試。",
    "packageUnderReview": "營運方正在檢查此套件。檢查通過後即可安裝；通常只需幾分鐘。",
    "packageRefused": "營運方的檢查拒絕了此套件：{reason}",
    "designerUploads": "營運方已為此安裝關閉向 Designer 上傳。",
    "designerCode": "營運方已為此安裝關閉自訂程式碼：Designer 只能依據設定建置。",
    "ownBuilds": "營運方已為此安裝關閉自訂建置。",
    "designerNetwork": "營運方已為此安裝關閉圖片搜尋和 Figma。",
    "userMail": "此試用已結束，因此此安裝不再傳送電子郵件。",
    "testBudget": "此安裝在過去一分鐘內測試了 {limit} 個資料庫連線。請等待 {seconds, plural, other {# 秒}}後再試。",
    "payPages": "營運方已為此安裝關閉付款頁面。",
    "paymentWebhooks": "營運方不允許付款服務呼叫此安裝。",
    "mappedDomains": "只有營運方列出的網域才能指向此安裝。",
    "marketingCampaigns": "營運方已為此安裝關閉行銷活動。",
    "liftMailHold": "在此安裝上，今天的退信和垃圾郵件檢舉會保留在「勿寄郵件」清單中，直到明天。",
    "customerScreens": "此安裝隨附的 AI 只建立儀表板。面向客戶的畫面需要你自己的 AI 金鑰。",
    "reasonOperatorAiOnly": "在此安裝上，AI 透過營運方的連線執行，除非你加入自己的 Anthropic、OpenAI 或 Google 金鑰。",
    "reasonOperatorAiScope": "此安裝隨附的 AI 只建立儀表板。",
    "reasonNotAllowed": "營運方不允許在此安裝上這麼做。"
  },
  "demo": {
    "accounts": {
      "title": "這是示範",
      "lead": "選擇一個帳戶隨意看看。您會得到自己的副本：可以任意修改，其他人看不到，並會在一天內刪除。",
      "signInAs": "以{label}身分登入"
    },
    "locked": {
      "title": "此示範的設定已鎖定",
      "body": "每位試用此示範的人都從相同的設定開始，因此無法在這裡變更設定。記錄可以變更：任意新增、編輯和刪除。在您自己的 Adminium 中，這些全部開放。",
      "primary": "返回應用程式"
    },
    "refused": {
      "full": "此示範目前已滿。請幾分鐘後再試。",
      "limit": "從此網路啟動的示範過多。請一小時後再試。",
      "notReady": "此示範正在更新。請幾分鐘後再試。",
      "size": "您的示範副本已滿，無法再儲存任何內容。",
      "setup": "這是示範，因此無法變更其設定。記錄可以變更。",
      "off": "此功能在示範中已關閉。"
    }
  },
  "trial": {
    "noBackups": "試用沒有備份。請匯出你想保留的任何內容。",
    "daysLeft": "{count, plural, other {還剩 # 天}}",
    "exportEverything": "匯出全部",
    "upgrade": "升級",
    "ended": "此試用已結束。",
    "readOnly": "唯讀：此試用已結束",
    "readOnlyChip": "唯讀",
    "upgradeLine": "保留此安裝：一切維持原樣。",
    "ownDatabase": "正在使用你位於 {host} 的資料庫",
    "ownDatabaseNoHost": "正在使用你自己的資料庫",
    "ownDatabaseDown": "無法連線你位於 {host} 的資料庫：{reason}",
    "ownDatabaseDownNoHost": "無法連線你的資料庫：{reason}",
    "ownDatabaseChange": "變更",
    "ownDatabaseReason": {
      "auth": "使用者名稱或密碼遭拒",
      "unreachable": "沒有回應",
      "dns": "找不到它的位址",
      "tls": "安全連線失敗",
      "refusedByUs": "此伺服器不連線到該位址",
      "locked": "登入被拒絕的次數過多，因此最多等待一小時",
      "ipv6Only": "只能透過 IPv6 連線",
      "noDatabase": "資料庫不存在",
      "noPermission": "此登入無權讀取",
      "empty": "沒有任何資料表"
    }
  },
  "analytics": {
    "title": "分析",
    "subtitle": "來自資料表和訪客的數字，集中在一處。",
    "tab": {
      "overview": "概覽",
      "boards": "看板",
      "visitors": "訪客"
    },
    "period": {
      "menu": "時間段",
      "today": "今天",
      "days7": "7 天",
      "days30": "30 天",
      "month": "本月",
      "lastMonth": "上個月",
      "custom": "自訂…",
      "customShort": "自訂",
      "zoneNote": "「本月」按商家所在時區（{zone}）計算。",
      "applies": "適用於 {m} 個數字中的 {n} 個"
    },
    "compare": {
      "label": "對比：",
      "menu": "對比",
      "prior": "上一時段",
      "year": "去年同期",
      "note": "對比時段沒有資料的數字顯示為無變化，而不是 +100%。"
    },
    "custom": {
      "title": "自訂時間段",
      "from": "從",
      "to": "到",
      "note": "最多 {n} 天。",
      "apply": "套用",
      "order": "開始日期須早於結束日期。",
      "future": "請選擇今天及以前的日期。",
      "long": "最多選擇 {n} 天。"
    },
    "reach": {
      "title": "訪客暫時無法存取此伺服器",
      "body": "此伺服器沒有訪客可以開啟的公開位址，因此不會統計任何資料。一旦有了公開位址，造訪會在一分鐘內顯示在這裡。",
      "check": "訪客能存取你的公開頁面嗎？",
      "desktopTitle": "這台電腦不提供公開頁面",
      "desktopBody": "Adminium Desktop 只在這台電腦上執行，外部無人能造訪，因此不會統計任何資料。把應用程式放到伺服器上即可統計訪客。你的看板和數字照常可用。",
      "desktopLink": "如何遷移到伺服器"
    },
    "overview": {
      "connection": "連線",
      "automatic": "根據資料表自動產生的看板",
      "savedNote": "已儲存為看板",
      "firstEdit": "首次編輯會將其儲存為看板",
      "edit": "編輯看板",
      "saveFailed": "無法儲存看板。請再試一次。",
      "visitorsTitle": "訪客",
      "visitorsWhere": "你的網站和商店",
      "vsPrior": "對比上一時段",
      "vsYear": "對比去年同期",
      "allVisitors": "全部訪客",
      "allTime": "全部時間（固定）",
      "fixedMonths": "最近 {n} 個月（固定）",
      "fixedDays": "最近 {n} 天（固定）",
      "fixedOwn": "自有時段（固定）",
      "dayOne": {
        "title": "今天開始計數。",
        "body": "有人開啟你的網站和商店時，造訪會顯示在這裡。",
        "link": "你的公開頁面"
      },
      "reachable": "訪客可以連上此伺服器",
      "off": {
        "title": "計數已關閉。",
        "ask": "請讓負責隱私的人開啟它。",
        "none": "此伺服器不統計任何訪客資料。",
        "turnOn": "在「追蹤」中開啟"
      },
      "held": "部分數字已隱藏，因為你只能讀取部分列。",
      "nothing": {
        "title": "尚無可顯示的數字",
        "body": "連線了包含你可讀取資料表的資料庫後，其數字會顯示在這裡。"
      },
      "none": {
        "title": "這裡尚無可統計的內容",
        "body": "此資料庫沒有含日期的資料表可用來產生數字。你建立的看板會顯示在「看板」分頁中。"
      }
    },
    "boards": {
      "figure": "1 個數字",
      "figures": "{n} 個數字",
      "fromApp": "來自 {app} 應用程式",
      "savedFromOverview": "於 {date} 從概覽儲存",
      "edited": "{when}編輯",
      "editedBy": "{name}於{when}編輯",
      "more": "{name}：更多",
      "open": "開啟",
      "edit": "在建構器中編輯",
      "toPages": "移到「頁面」",
      "toAnalytics": "移到「分析」",
      "history": "歷史記錄",
      "inAnalytics": "分析",
      "inPages": "頁面",
      "madeHere": "在此建立",
      "fromApps": "來自應用程式",
      "all": "全部",
      "show": "顯示",
      "new": "新增看板",
      "newNote": "它會在建構器中開啟，並保存在「分析」中。",
      "name": "名稱",
      "newFailed": "無法建立看板。請再試一次。",
      "make": "建立看板",
      "none": "尚無看板",
      "noneBody": "看板是由你挑選的數字組成的頁面。可在建構器中建立，或編輯概覽，它會儲存為你的第一個看板。",
      "countOne": "你可開啟 1 個看板",
      "count": "你可開啟 {n} 個看板",
      "note": "看板是一個儀表板頁面。它只在側邊欄的一個位置顯示：「分析」或「頁面」。",
      "moveFailed": "無法移動看板。請再試一次。"
    },
    "board": {
      "gone": "此看板不存在",
      "goneBody": "它已被移除，或你無權開啟。",
      "back": "全部看板",
      "breadcrumb": "階層導覽",
      "edit": "編輯",
      "menu": "看板選單",
      "asPage": "以頁面開啟",
      "share": "分享…",
      "duplicate": "複製",
      "copyName": "{name}（副本）",
      "shareButton": "分享"
    },
    "history": {
      "title": "歷史記錄 · 最近 10 個版本",
      "made": "建立了看板",
      "period": "變更了期間",
      "added": "新增了「{title}」",
      "removed": "移除了「{title}」",
      "movedOne": "移動了「{title}」",
      "moved": "移動了 {n} 個數字",
      "changedOne": "變更了「{title}」",
      "changed": "變更了看板",
      "someone": "已不在此處的人",
      "milo": "Milo，應 {name} 的要求",
      "none": "尚無版本。看板的每次變更都會保存在這裡，最多最近 10 次。",
      "restore": "還原",
      "restored": "已還原",
      "refused": "無法還原：看板此後已變更。",
      "note": "開啟版本即可查看；「還原」會將其作為新版本放回。",
      "now": "目前",
      "preview": "此版本：{list}",
      "restoredVersion": "還原了較早的版本"
    },
    "alert": {
      "title": "提醒我",
      "onOverview": "{figure} · 在概覽中",
      "onBoard": "{figure} · 在 {board}",
      "when": "在以下情況告訴我：",
      "is": "為",
      "direction": "方向",
      "above": "高於",
      "below": "低於",
      "change": "變化幅度達 %",
      "line": "界線",
      "checked": "檢查頻率：每",
      "often": "頻率",
      "every15": "15 分鐘",
      "everyHour": "小時",
      "everyDay": "天",
      "by": "通知方式",
      "notice": "Adminium 內通知",
      "email": "寄送電子郵件至 {email}",
      "ruleAbove": "每次越過界線時觸發一次，然後等待數字回到 {line} 以下。每天最多 10 次提醒。",
      "ruleBelow": "每次越過界線時觸發一次，然後等待數字回到 {line} 以上。每天最多 10 次提醒。",
      "ruleChange": "每當數字相對上一期間變化 {line}% 或更多時觸發一次，然後等待其回到該範圍內。每天最多 10 次提醒。",
      "failed": "無法儲存提醒。請再試一次。",
      "savedIn": "以你的名義儲存：分析 › 你的提醒",
      "save": "儲存提醒"
    },
    "email": {
      "title": "每週以電子郵件寄送",
      "from": "{board} · 來自分享",
      "every": "每",
      "at": "時間",
      "period": "郵件中的期間",
      "sevenDays": "之前 7 天",
      "thirtyDays": "之前 30 天",
      "monthBefore": "上個月",
      "recipients": "收件人 · 僅限有帳戶的員工",
      "add": "新增人員",
      "addPlaceholder": "新增人員…",
      "matches": "找到的人員",
      "remove": "移除 {name}",
      "all": "可看到全部 {count} 個數字",
      "some": "{name} 將看到 {count} 個數字中的 {shown} 個 — {left} 個需要 {name} 無法讀取的表格",
      "none": "{name} 無法讀取這 {count} 個數字中的任何一個：不寄送",
      "noBoard": "{name} 無法開啟此看板",
      "gone": "{name} 沒有有效帳戶：不寄送",
      "shareWith": "與 {name} 共用看板",
      "preview": "預覽",
      "previewAs": "以 {name} 的身分預覽",
      "mayNot": "只有管理排程報告的人才能啟動看板郵件。",
      "note": "每個人收到其自身權限允許的數字，每次寄送時都會重新計算。失去權限的人會被略過，並會在執行記錄中告知你。",
      "theirFigures": "寄送時，將依其自身權限讀取他們的數字。",
      "leftOut": "為你省略：{list}。它們需要你無法讀取的表格。",
      "openBoard": "開啟看板",
      "failed": "無法啟動郵件。請再試一次。",
      "listed": "在排程報告中顯示為「看板 · {board}」。",
      "reportName": "看板 · {board}",
      "start": "開始寄送"
    },
    "addTo": {
      "title": "新增到看板",
      "which": "哪個看板",
      "new": "新看板",
      "none": "沒有你可以變更的看板，你也不能建立看板。",
      "add": "新增到看板",
      "done": "已新增到看板底部。",
      "open": "開啟看板",
      "close": "完成",
      "failed": "無法新增該數字。請再試一次。"
    },
    "alerts": {
      "title": "你的提醒",
      "subtitle": "以你的名義儲存。每則提醒都依你的權限讀取它的數字。",
      "above": "高於 {line}",
      "below": "低於 {line}",
      "change": "變化幅度達 {line}%",
      "every15": "每 15 分鐘檢查一次",
      "everyHour": "每小時檢查一次",
      "everyDay": "每天 09:00 檢查",
      "byBoth": "Adminium 內通知和電子郵件",
      "byEmail": "電子郵件",
      "byNotice": "Adminium 內通知",
      "pausedLostRead": "已暫停：你已無法讀取這個數字",
      "pausedFailures": "已暫停：連續 3 次無法讀取",
      "paused": "已暫停",
      "loadFailed": "無法載入你的提醒。請再試一次。",
      "none": "還沒有提醒。要設定提醒，請在數字的 ⋯ 選單中選擇「提醒我」。",
      "never": "尚未提醒過你",
      "lastFired": "上次提醒：{when}",
      "deleteLabel": "刪除提醒「{figure}」",
      "delete": "刪除",
      "deleteFailed": "無法刪除提醒。請再試一次。"
    }
  },
  "statusLink": {
    "title": "狀態頁面",
    "intro": "任何擁有私人連結的人無需帳戶即可查看進度。",
    "copy": "複製連結",
    "renew": "新連結…",
    "end": "終止連結…",
    "copied": "已複製。連結最遲在 {date} 前有效。",
    "byHand": "請複製此連結。它最遲在 {date} 前有效。",
    "link": "私人連結",
    "ended": "連結已終止。再次複製或傳送下一則訊息時會產生新連結。",
    "copiedBy": "複製者：{people}",
    "somebodyGone": "已移除的帳戶",
    "failed": "操作未成功",
    "renewTitle": "產生新連結？",
    "renewBody": "舊連結立即失效，已傳送訊息中的連結也一樣。新連結會為您複製。",
    "renewConfirm": "產生新連結",
    "endTitle": "終止此連結？",
    "endBody": "它立即失效，已傳送訊息中的連結也一樣。",
    "endConfirm": "終止連結",
    "copiedOnly": "已複製。",
    "byHandOnly": "請複製此連結。",
    "moved": "先前提供的連結已失效，因為此記錄現在屬於其他人。複製連結時會產生新連結。"
  },
  "signOutKept": {
    "title": "登出並遺失未傳送的內容？",
    "body": "有 {count, plural, other {# 筆儲存}}是在沒有訊號時產生的，從未傳送或已遭拒絕。登出會將其連同相片從此裝置上刪除。如需保留，請保持登入並開啟產生它們的頁面。",
    "stay": "保持登入",
    "confirm": "登出並刪除"
  }
} as const;
