// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/dataio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "back": "返回",
  "import": {
    "stepUpload": "上傳",
    "stepMap": "對應欄位",
    "stepValidate": "驗證",
    "stepRun": "匯入並檢查",
    "targetLabel": "目標資料表",
    "targetPlaceholder": "選擇一個資料表頁面…",
    "notATable": "該頁面不是資料表——請選擇要匯入的資料表頁面。",
    "dropTitle": "拖放 CSV 檔案以匯入",
    "dropHint": "CSV 最大 32 MB——第一列必須是標題列",
    "skipTarget": "不匯入",
    "mapHint": "{file} 中有 {count} 行資料——請為每一欄選擇目標。",
    "validating": "正在驗證…",
    "toValidate": "驗證",
    "validateFailed": "驗證失敗。",
    "validationSummary": "{total} 行中有 {valid} 行可匯入——將略過 {invalid} 行。",
    "allValid": "所有列均通過驗證",
    "run": "執行匯入",
    "runSkipping": "匯入 {valid} 行（略過 {invalid} 行）",
    "progressLabel": "匯入進度",
    "running": "正在匯入…",
    "kpiTotal": "檔案中的列數",
    "kpiCreated": "已建立",
    "kpiUpdated": "已更新",
    "kpiSkipped": "已略過",
    "inconsistent": "匯入數字不一致——總數必須等於已建立 + 已更新 + 已略過。",
    "downloadErrors": "下載略過列報告（CSV）",
    "runFailed": "匯入失敗。",
    "pasteLabel": "或貼上從試算表複製的資料列",
    "pasteFirstRow": "第一列是欄位名稱",
    "pasteUse": "使用這些資料列",
    "matchLabel": "比對依據",
    "matchNone": "無：每一行都是新的",
    "matchHint": "如果某行在此欄位的值已在資料表中，就不會再新增一次。",
    "matchUnmapped": "無法依 {column} 比對各行：檔案中沒有任何欄位對應到它。",
    "whenHereLabel": "已存在的行",
    "whenHereSkip": "保持原狀",
    "whenHereUpdate": "更新它們",
    "previewNew": "新增",
    "previewHere": "已存在",
    "previewRefused": "已拒絕",
    "previewLine": "第 {row} 行",
    "previewEarlier": "與第 {line} 行相同",
    "previewCapped": "只檢查了 {total} 行中的前 {judged} 行。其餘的行會在匯入執行時判斷。",
    "previewHooksNotRun": "此專案自己的程式碼也會檢查此資料表的資料列。它只在匯入執行時才會執行，因此仍可能拒絕此處顯示的行。",
    "previewShowMore": "顯示更多",
    "previewFailed": "匯入前無法檢查這些行。",
    "nothingToBring": "這裡沒有任何內容會被匯入。",
    "reviewAlreadyHere": "已存在並保持原狀：{count}",
    "targetFailed": "無法開啟該頁面。",
    "noImportRight": "你沒有匯入 {table} 的權限。請向管理員申請。",
    "noReadToMatch": "要將各行與已有的資料列比對，需要讀取 {table} 的權限。請選擇不比對，或向管理員申請該權限。",
    "noUpdateRight": "您沒有修改 {table} 中資料列的權限。請保留已有的資料列不變，或向管理員申請。",
    "tooLarge": "這超出了匯入可接受的大小：最多 32 MB。",
    "issueRequired": "{column}：為空，但必須填寫",
    "issueBadNumber": "{column}：不是數字",
    "issueBadBoolean": "{column}：不是「是」或「否」",
    "issueBadDate": "{column}：不是日期",
    "issueBadJson": "{column}：不是有效的 JSON",
    "issueOther": "{column}：{message}",
    "issueExample": "例如第 {row} 行的「{value}」。",
    "issueExampleLine": "例如第 {row} 行。",
    "summaryNew": "{count, plural, other {將匯入 # 行新資料。}}",
    "summaryNewAndUpdate": "{created, plural, other {將匯入 # 行新資料}}，並{updated, plural, other {更新 # 行已存在的資料。}}",
    "summaryUpdateOnly": "{count, plural, other {將更新 # 行已存在的資料。}}",
    "restHere": "{count} 行已存在，將保持原狀",
    "restRefused": "{count} 行已拒絕",
    "runNew": "{count, plural, other {匯入 # 行新資料}}",
    "runNewAndUpdate": "匯入 {created, plural, other {# 行新資料}}並更新 {updated} 行",
    "runUpdateOnly": "{count, plural, other {更新 # 行}}"
  },
  "exports": {
    "tableLabel": "資料表",
    "tablePlaceholder": "選擇資料表…",
    "notATable": "該頁面不是資料表——請選擇要匯出的資料表頁面。",
    "formatLabel": "格式",
    "create": "匯出",
    "createFailed": "無法發起匯出。",
    "retention": "匯出檔案保留 30 天後過期。",
    "statusProcessing": "處理中…",
    "statusReady": "已就緒——{rows} 行·點擊下載",
    "statusFailed": "失敗——{error}",
    "statusCancelled": "已取消",
    "statusExpired": "已過期",
    "emptyTitle": "尚未有匯出",
    "emptyBody": "在上方發起匯出——產出的檔案會連同狀態顯示在這裡。",
    "new": "新增匯出",
    "leaveReport": {
      "sampleSkipped": "{count, plural, other {已略過 # 列範例人員的資料。此檔案只包含真實員工。}}"
    }
  },
  "builder": {
    "title": "新增匯出",
    "subtitle": "選擇資料表，挑選欄位，檢查檔案，然後匯出。",
    "cancel": "取消",
    "backToExports": "返回資料匯出",
    "basedOn": "基於 {name}",
    "noAccess": {
      "title": "目前沒有可匯出的內容",
      "body": "您對此連線的任何資料表都沒有匯出權限。請管理員在{link}中授予。",
      "link": "角色與權限"
    },
    "step": "第 {n} 步，共 3 步",
    "steps": {
      "source": "來源",
      "columns": "欄位",
      "preview": "預覽"
    },
    "continue": "繼續",
    "export": "匯出",
    "back": "返回",
    "hint": {
      "chooseTable": "選擇一個資料表以繼續。",
      "fromAll": "從 {table} 的全部欄位開始。",
      "fromPage": "從繫結到 {table} 的頁面開始。",
      "noColumns": "至少新增一個欄位以繼續。",
      "dupes": "有兩個欄位使用相同的標題。請重新命名其中一個以繼續。",
      "order": "將依此順序寫入 {n} 個欄位。",
      "readSample": "匯出前請先查看樣本。",
      "downloads": "檔案準備好後可在資料匯出中下載。"
    },
    "source": {
      "title": "哪個資料表？",
      "search": "搜尋資料表…",
      "meta": "{rows} 列 · {cols} 欄",
      "metaNoRows": "{cols} 欄",
      "usedBy": "被 {n, plural, other {# 個頁面}}使用",
      "locked": "無匯出權限",
      "lockedToast": "您沒有 {table} 的匯出權限"
    },
    "startFrom": {
      "title": "起點",
      "body": "選擇欄位清單從哪裡開始。下一步可以更改所有內容。",
      "all": "{table} 的全部欄位",
      "page": "某個頁面的欄位 — {page}",
      "pageMeta": "{page} · {n} 欄 · {linked} 個連結 · {totals, plural, other {# 個合計}}",
      "none": "沒有頁面繫結到此資料表"
    },
    "columns": {
      "title": "檔案中包含什麼。",
      "add": "新增欄位",
      "inFile": "您的檔案中",
      "summary": "{n} 欄 · {linked} 個連結 · {totals, plural, other {# 個合計}}",
      "reset": "重設為資料表的欄位",
      "removeAll": "全部移除",
      "empty": {
        "title": "還沒有欄位",
        "body": "從面板新增欄位，或重設為資料表本身的欄位。"
      },
      "dragTitle": "拖曳以重新排序，或使用方向鍵",
      "reorder": "重新排序 {header}",
      "headerLabel": "檔案中的標題",
      "masked": "除非您擁有顯示權限，否則匯出為 •••••",
      "dupe": "另一個欄位使用了此標題",
      "removeTitle": "從檔案中移除",
      "remove": "移除 {header}"
    },
    "browser": {
      "search": "搜尋欄位…",
      "broken": "該連結已無法解析——請重新開始。",
      "brokenBack": "返回全部資料表",
      "suggested": "建議",
      "fromTable": "來自 {table}",
      "fromTheTable": "來自資料表",
      "readOnly": "唯讀欄位",
      "noMatch": "沒有欄位符合該搜尋。",
      "allIn": "此資料表的所有欄位都已在您的檔案中。",
      "linked": "來自連結的資料表",
      "budget": "{used} / {max}",
      "inbound": "連結到此表的資料表",
      "via": "經由 {column}",
      "count": "計數",
      "aggregate": "彙總",
      "add": "新增",
      "singleNote": "最小值和最大值只取一個欄位。",
      "limit": "已達上限——移除一個才能再新增",
      "fourMax": "最多四個欄位",
      "pickNumeric": "請先選擇一個數值欄位",
      "already": "{header} 已在您的檔案中",
      "added": "已新增 {header}",
      "calculated": "計算欄位",
      "hop": "新增一個欄位，或繼續沿連結向外查找。",
      "hopLimit": "最多三層連結。在此新增欄位，或返回上一層。",
      "addName": "新增 {name}",
      "noRead": "無讀取權限"
    },
    "calc": {
      "arith": "兩個欄位相加或相減",
      "first": "第一個欄位",
      "op": "運算子",
      "second": "第二個欄位",
      "pct": "某個欄位的百分比",
      "pctLabel": "百分比",
      "pctOf": "% 的",
      "column": "欄位",
      "rule": "帶門檻的規則",
      "if": "如果",
      "isOver": "超過",
      "then": "則",
      "else": "否則",
      "threshold": "門檻",
      "whenOver": "超過時的值",
      "otherwise": "否則的值",
      "needTwo": "請先新增兩個數值欄位",
      "needOne": "請先新增一個數值欄位"
    },
    "gen": {
      "count": "{table} 計數",
      "countSrc": "經由 {column} 統計 {table}",
      "foldSrc": "{table}.{cols} 的{fn}",
      "linkedSrc": "{table}.{column} 經由 {path}",
      "arithHeader": "{a} {op} {b}",
      "pctHeader": "{a} 的 {pct}%",
      "ruleHeader": "{then} 或 {else}",
      "ruleSrc": "如果 {a} 超過 {threshold} 則 {then}，否則 {else}",
      "sumOf": "合計",
      "average": "平均",
      "min": "最小",
      "max": "最大"
    },
    "badge": {
      "key": "鍵",
      "linked": "連結",
      "count": "計數",
      "sum": "合計",
      "avg": "平均",
      "min": "最小",
      "max": "最大",
      "calculated": "計算",
      "masked": "已隱藏"
    },
    "fold": {
      "sum": "合計",
      "avg": "平均",
      "min": "最小",
      "max": "最大"
    },
    "preview": {
      "title": "檢查檔案，然後匯出。",
      "fileName": "檔案名稱",
      "format": "格式",
      "csv": "CSV",
      "jsonl": "JSON Lines",
      "rows": "列",
      "allRows": "全部列 · {n}",
      "allRowsUnknown": "全部列",
      "viewRows": "已儲存檢視的列",
      "savedView": "已儲存的檢視",
      "viewLabel": "{name} · {filters} 個篩選 · {rows} 列",
      "viewLabelNoRows": "{name} · {filters} 個篩選",
      "headerRow": "標題列",
      "tabTable": "表格",
      "tabRaw": "原始檔案",
      "sample": "{n} 列樣本 · 更新於{when}",
      "justNow": "剛剛",
      "minutesAgo": "{n, plural, other {# 分鐘前}}",
      "refresh": "重新整理",
      "failed": "無法讀取樣本。",
      "failedTimeout": "連線回應太慢。匯出本身尚未執行。",
      "retry": "重試",
      "headerOnly": "檔案將只包含標題列。"
    },
    "summary": {
      "title": "檔案",
      "columns": "欄數",
      "rows": "列數",
      "size": "預計大小",
      "retention": "保留期",
      "kept": "保留 30 天",
      "fileName": "檔案名稱"
    },
    "warn": {
      "title": "需要了解",
      "masked": "{n, plural, other {# 個欄位}}將以隱藏方式匯出",
      "search": "此檢視帶有搜尋詞，匯出無法包含它",
      "noRows": "此資料表目前沒有任何列"
    },
    "started": {
      "preparing": "正在準備 {file} · {rows} 列",
      "ready": "已就緒 · {rows} 列",
      "noteBusy": "它會出現在資料匯出中，準備好後可在那裡下載。",
      "noteReady": "已就緒。它也在資料匯出中，您可以稍後再回來。",
      "download": "下載 {format}",
      "busy": "正在準備檔案…",
      "another": "再匯出一個",
      "failed": "匯出失敗。"
    },
    "toast": {
      "started": "匯出已開始"
    }
  },
  "recordsStatement": {
    "period": {
      "hours": "{count, plural, other {# 小時}}",
      "days": "{count, plural, other {# 天}}",
      "months": "{count, plural, other {# 個月}}",
      "years": "{count, plural, other {# 年}}"
    },
    "keep": {
      "from": "自{column}起{period}",
      "while": "只要其中任何一項仍與此人相關（{tables}）；最後一項結束後再保留{period}，若{column}較晚，則自{column}起計算。從未有任何一項與之相關的人員，其記錄會保留",
      "untilDeleted": "直到有人刪除",
      "untilRead": "保留至閱讀後，再保留{period}",
      "session": "直到您登出，最長{period}",
      "floor": "{period}，且在紀錄被登記期間不少於一年"
    },
    "then": {
      "delete": "然後刪除",
      "empty": "然後清空{columns}，其餘保留",
      "bundle": "然後隨其休假年度一併刪除"
    },
    "law": {
      "tax": "稅法要求保留：即使刪除某人的資料，這些紀錄也會保留到期限結束。",
      "health": "衛生法規要求保留：即使刪除某人的資料，這些紀錄也會保留到期限結束。",
      "contract": "契約法要求保留：即使刪除某人的資料，這些紀錄也會保留到期限結束。",
      "safety": "安全法規要求保留：即使刪除某人的資料，這些紀錄也會保留到期限結束。",
      "workingTime": "工時法規要求保留：即使刪除某人的資料，這些紀錄也會保留到期限結束。"
    },
    "readers": {
      "qualified": "{role}（{limits}）",
      "none": "沒有角色可以讀取",
      "private": "僅限相關本人",
      "you": "您",
      "maker": "建立該檔案的人"
    },
    "limits": {
      "own": "自己的紀錄",
      "team": "其團隊的紀錄",
      "some": "部分紀錄",
      "columns": "部分欄位"
    },
    "table": {
      "named": "只有明確指定此表的角色才能讀取。",
      "logged": "每次有人開啟，都會記入閱讀紀錄。"
    },
    "server": {
      "activity-log": "活動紀錄：誰修改了紀錄，以及何時",
      "read-log": "閱讀紀錄：誰開啟了被登記的紀錄，以及何時",
      "sign-ins": "登入應用程式畫面：時間，不含位址或裝置",
      "notifications": "發給您的通知，以及您閱讀的時間",
      "sessions": "您的登入工作階段",
      "exports": "員工從表中匯出的檔案"
    },
    "always": {
      "top-administrator": "經營此伺服器的人在技術上可以開啟所有內容。每次他們透過 Adminium 開啟被登記的紀錄，都會記入閱讀紀錄。",
      "outside-the-log": "能直接存取資料庫或伺服器磁碟的人，不在任何應用程式可以記錄的範圍之內。",
      "holds": "被保全的紀錄會在期限之後繼續保留，直到保全解除。",
      "away-colleagues": "您休假期間，同事只能看到您不在，而且只到今天為止。他們永遠看不到原因。",
      "away-planned": "尚未開始的休假會以「不在」顯示給同事。",
      "away-managers": "您的主管和人資部門可以看到完整日期和類型。",
      "account-number": "主管會在其部屬的紀錄上看到一個內部帳號編號。它不指明任何人，也打不開任何東西。",
      "exports-name-no-row": "匯出檔案不指明任何紀錄，因此刪除某人的資料時不會搜尋它。期限結束時它會被刪除。"
    }
  },
  "myData": {
    "about": "此下載包含以您登入所用的電子郵件地址保存的內容。",
    "alone": "以下記錄僅憑該地址找到，上面沒有說明屬於誰。如果還有別人使用該地址，這些記錄可能是對方的：",
    "entries": "{count, plural, other {# 筆記錄}}",
    "others": "帶有他人姓名的記錄未包含在內。如需了解是否還保存了與您有關的其他內容，請詢問商家。"
  }
} as const;
