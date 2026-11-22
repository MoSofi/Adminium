// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/studio.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "addOns": {
    "browse": {
      "all": "全部",
      "bundled": "在此伺服器上",
      "categories": "分類",
      "discard": "Discard",
      "download": "Download",
      "emptyBody": "This build shipped none, and the online catalogue is off.",
      "emptyOnlineBody": "線上目錄已開啟，但上次檢查沒有找到內容。試試檢查更新。",
      "emptyTitle": "No add-ons available",
      "install": "Install",
      "missing": "遺失",
      "missingBody": "它的檔案不在此伺服器上，因此其中任何部分都不會載入。",
      "needsNewer": "需要 Adminium {version} 或更新版本",
      "noMatchBody": "沒有外掛符合該搜尋與分類。",
      "noMatchTitle": "沒有相符項目",
      "offline": "顯示此伺服器上已有的擴充功能。線上瀏覽已關閉，這裡沒有任何內容連線過網際網路。",
      "online": "Includes add-ons from the online catalogue. Checking for newer versions is a separate action.",
      "refresh": "Check for newer",
      "search": "搜尋外掛",
      "title": "Available",
      "toggle": "Browse the online catalogue",
      "upgrade": "v{version} available",
      "upgradeAction": "更新",
      "getting": "正在取得…",
      "onlineList": "adminium.dev 提供的內容，以及此伺服器上已有的內容。「安裝」會取得附加元件，並在加入任何內容之前先詢問。",
      "offLine": "此伺服器上已關閉 adminium.dev 的清單。顯示它會向 adminium.dev 請求清單，對方會得知此伺服器的位址、時間及其 Adminium 版本。安裝附加元件會說明是哪個附加元件。",
      "showAvailable": "顯示可用內容",
      "fetchingTitle": "正在取得清單",
      "fetchingBody": "正在向 adminium.dev 詢問可用內容。請稍候。"
    },
    "card": {
      "needsApiKey": "需要 API 金鑰",
      "needsOauth": "透過 OAuth 連接",
      "by": "由 {author} 提供",
      "comingSoon": "即將推出",
      "notYet": "尚未提供",
      "updated": "更新於 {date}"
    },
    "category": {
      "artwork": "美術",
      "data": "資料",
      "delivery": "配送",
      "email": "郵件",
      "marketing": "行銷",
      "payments": "付款"
    },
    "confirm": {
      "cancel": "Cancel",
      "close": "Close",
      "discard": "Discard",
      "discardBody": "The downloaded files are deleted. Nothing was installed, so nothing else changes — you can download it again whenever you like.",
      "discardTitle": "Discard this download",
      "disconnect": "Disconnect",
      "disconnectBody": "Its keys are deleted and it stops making calls. Every table and every row it created stays exactly as it is, and you can reconnect at any time.",
      "disconnectTitle": "Disconnect this add-on",
      "uninstall": "Uninstall",
      "uninstallBody": "Its keys are deleted and its files are removed from this server. Every table and every row it created stays exactly as it is. You can install it again later.",
      "uninstallTitle": "Uninstall this add-on",
      "updateTitle": "更新到 {version}",
      "updateBody": "此版本會變更附加元件自己的資料表。你現有的內容不會被移除；在更新完成之前，附加元件不會執行任何動作。",
      "update": "更新",
      "updatePublicBody": "此版本會向公眾開放該附加元件的更多內容。不勾選直接更新，則不會開放任何新內容。",
      "updateRolesBody": "此版本讓應用程式的角色可以對該附加元件的資料表做更多操作。更新前請查看每個角色取得的權限。",
      "updateCopyTitle": "將 {database} 上的 {addOn} 更新到 {version}",
      "updateCopyOf": "第 {n} 個副本，共 {total} 個。每個副本執行同一個版本，因此會依序更新。",
      "updateWiderBody": "此版本透過訪客已在使用的端點向他們顯示更多內容。更新前請檢查每個端點顯示的內容。"
    },
    "connect": {
      "apiKey": "API key",
      "submit": "Connect"
    },
    "consent": {
      "cancel": "Cancel",
      "close": "Close",
      "confirm": "Install",
      "hosts": "Attach to",
      "loading": "Working out what this would do…",
      "subtitle": "What this add-on will do, before it can do it.",
      "title": "Install {name}",
      "database": "使用哪個資料庫？",
      "databaseHelp": "此附加元件有自己的資料表，而且全部放在同一個資料庫中。之後無法移動。",
      "databasePick": "選擇資料庫"
    },
    "error": "Something went wrong",
    "incomplete": {
      "tables": "建立資料表時",
      "seeds": "新增資料表的初始列時",
      "writers": "新增頁面、角色和規則時",
      "finish": "收尾時",
      "body": "安裝在{stage}停止。沒有復原任何內容，也沒有遺失任何內容：再次安裝即可完成。",
      "update": "更新中途停止。沒有復原任何內容；在完成之前，附加元件不會執行任何動作：再次更新即可完成。"
    },
    "installed": {
      "connected": "Connected",
      "disconnect": "Disconnect",
      "egress": "May contact: {hosts}",
      "emptyBody": "Install an add-on above and it will appear here with its hosts and connection.",
      "emptyTitle": "Nothing installed yet",
      "missing": "遺失",
      "missingBody": "它的檔案不在此伺服器上，因此其中任何部分都不會載入。請重新安裝，或將其移除。",
      "untrusted": "它的程式碼未載入：Adminium 不知道此套件的製作者（它既不是此版本隨附的，也不是來自目錄的）。請從目錄安裝以使用它。",
      "notLoaded": "它的部分程式碼未載入。伺服器記錄中說明了原因。",
      "notConnected": "Not connected",
      "off": "off",
      "on": "on",
      "title": "Installed",
      "uninstall": "Uninstall",
      "setUpInPayments": "在「付款」中設定",
      "paymentsWho": "由擁有「設定付款」權限的人在「付款」中設定。",
      "sourcesWhere": "請在它自己的「來源」頁面上設定它的來源。",
      "sourceEgress": "{source} 可以聯絡：{hosts}",
      "sourceWebsite": "{source}：Adminium 自行讀取每家公司的網站"
    },
    "job": {
      "body": "Fetching and verifying. Nothing is installed until you say so.",
      "failed": "The download did not finish. Nothing was installed.",
      "title": "Downloading"
    },
    "plan": {
      "blocked": "This cannot be installed here",
      "needsColumns": "This add-on needs columns you do not have",
      "needsColumnsBody": "Adminium will not add columns to tables you already own. Add them yourself, then install.",
      "noData": "This add-on reads and writes no tables of its own.",
      "reuse": "This add-on will use tables you already have:",
      "willCreate": "This will create tables in your database",
      "willCreateBody": "Installing creates these tables. Uninstalling later leaves them, and their data, alone.",
      "database": "它的資料表會放在資料庫「{name}」中。",
      "pages": "頁面：{names}。",
      "roles": "角色：{names}。你會取得第一個角色，以便開啟它的頁面。",
      "lists": "選項清單：{names}。",
      "documents": "文件版面：{count}。",
      "seeds": "它的資料表會帶有幾列初始資料，你可以修改。",
      "makesTitle": "安裝還會新增"
    },
    "settings": {
      "badJson": "這不是有效的 JSON，因此未儲存。",
      "fillFailed": "無法載入此附加元件自己的設定控制項。其中的任何內容都未執行。",
      "fillSaveFailed": "無法儲存此變更。未做任何變更。",
      "notHere": "此附加元件未安裝",
      "notHereBody": "此附加元件未在此安裝，或其設定不歸您管理。管理員可以安裝它，或將其設定授予您的角色。",
      "pageNamed": "{name} 設定",
      "pageTitle": "附加元件設定",
      "save": "儲存設定",
      "title": "設定"
    },
    "sideload": {
      "file": "Package file (.tgz)",
      "hint": "For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.",
      "sha": "Integrity (sha512-…)",
      "shaHint": "The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.",
      "submit": "Upload",
      "title": "Upload a package",
      "uploaded": {
        "title": "已上傳 {name} {version}",
        "body": "請在上方清單中安裝。"
      },
      "untrusted": "套件已儲存，可以安裝，但 Adminium 不知道它的製作者：其中在儲存記錄時做出決定的部分不會執行。",
      "untrustedCode": "套件已儲存，可以安裝，但 Adminium 不知道它的製作者：它在 Adminium 中執行的程式碼不會執行。請從目錄安裝以使用它。"
    },
    "subtitle": "Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "它仍在使用中",
      "inUsePosting": "「{table}」上的一條規則會把資料列交給它。",
      "inUsePrice": "「{table}」上的價格規則會向它詢問價格。",
      "inUseFeature": "{app} 將它用於「{feature}」。請先為 {app} 關閉它。",
      "pages": "它的頁面將被移除：{names}。",
      "pagesKept": "你編輯過的頁面會保留為你自己的頁面：{names}。",
      "roles": "它的角色將被移除：{names}。擁有其中角色的人會失去該角色（{count}）。",
      "tables": "它的資料表會保留，每一列都在：{names}。",
      "drop": "同時刪除它的資料表及其中的所有內容。此操作無法復原。",
      "type": "輸入 {key} 以刪除它的資料表"
    },
    "upgradeNote": "更新會保留附加元件已連接的應用程式以及它現有的連線。",
    "veto": {
      "body": "The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.",
      "title": "This deployment cannot browse online"
    },
    "public": {
      "title": "公開存取",
      "through": "您的客戶可以透過它所連接的應用程式的公開金鑰存取它：{refs}。",
      "link": "它會建立自己的連結金鑰：持有連結的人只能開啟那一筆記錄，而且只能讀取。",
      "ownLink": "它會建立自己的連結金鑰：持有某筆記錄專屬連結的人可以開啟這一筆記錄，並在它處於附加元件指定的狀態時修改其中一部分。",
      "ownLinkRemove": "它會建立自己的連結金鑰：持有某筆記錄專屬連結的人可以開啟這一筆記錄，並在它處於附加元件指定的狀態時修改其中一部分或將其刪除。",
      "allow": "允許公開存取",
      "allowHelp": "不勾選則不會向公眾開放任何內容。您可以稍後再允許。",
      "cannot": "只有可以管理 API 金鑰的人才能允許此操作。",
      "askTitle": "允許公開存取？",
      "askBody": "{name} 已為 {app} 啟用，但目前沒有任何內容向公眾開放。允許後，以下內容將加入 {app} 的公開金鑰：{refs}。",
      "askLater": "暫時不要",
      "askConfirm": "允許"
    },
    "forms": {
      "notVouched": "此套件已儲存，可以安裝，但 Adminium 不知道它的製作者：其表單不會向訪客開放。請從目錄安裝以使用這些表單。"
    },
    "copyFailed": "{database}，第 {n} 個副本（共 {total} 個）：{message}",
    "copiesDone": "{count, plural, other {它之前的 # 個副本已更新。}}點擊「更新」繼續。"
  },
  "capability": {
    "importNoLiveHealth": "沒有即時資料庫連線——此來源無法進行健康檢查與綱要漂移偵測。",
    "importNoRowCounts": "綱要檔案不含資料列數——資料表清單會顯示 — 而不是虛構的數字。",
    "mysqlApproxRows": "MySQL 的資料列數為儲存引擎估計值（誤差可達 ±40%），以 ≈ 顯示。",
    "mysqlFkEnum": "MySQL 的外鍵／列舉中繼資料較弱：MyISAM 資料表不宣告外鍵，列舉是逐欄的 enum(…) 型別，CHECK 條件約束需要 MySQL 8.0.16+ / MariaDB 10.2+。",
    "rowsApproximate": "儲存引擎估計值——在 InnoDB 上誤差可達 ±40%。",
    "rowsNoEstimate": "引擎未回報此資料表的估計值。",
    "rowsRunAnalyze": "尚無估計值——請在資料庫上執行 ANALYZE 以取得資料列數。",
    "rowsUnavailable": "綱要檔案沒有即時資料庫——在連接資料庫之前，資料列數未知。",
    "sqliteCheckEnums": "SQLite 沒有原生列舉型別——列舉由 CHECK (col IN (…)) 條件約束合成。",
    "sqliteNoComments": "SQLite 不支援欄位註解——請在綱要重對應編輯器中新增標籤。"
  },
  "design": {
    "adopt": {
      "action": "加入我的應用程式",
      "done": "新建 {created} 個頁面，更新 {updated} 個，{unchanged} 個已是最新。",
      "everything": "此連線已顯示所有資料表，因此無需再包含任何內容。",
      "forbidden": "你的角色可以修改結構，但不能產生頁面。請讓擁有連線管理權限的管理員把這些資料表加入應用程式。",
      "grants": "不會自動給任何角色授權——請在「設定 → 角色」中授予。",
      "offer": "新資料表在有頁面之前不會起任何作用。要把 {tables} 加入你的應用程式嗎？",
      "skippedEdited": "因為你編輯過而保持原樣：{pages}。"
    },
    "apply": "套用",
    "brokenEnumValues": "{columns} 的每個允許值都必須填寫，且彼此不同。",
    "ceiling": {
      "authorise": "授權此次重寫",
      "body": "{table} 有超過 {rows} 列——超出 Adminium 自行重寫的規模。只有超級管理員可以授權，且重寫期間該資料表將被鎖定。",
      "hint": "請完全按照上方顯示的名稱輸入資料表名稱。",
      "notYours": "{table} 有超過 {rows} 列。只有超級管理員能授權這麼大的重寫——請聯繫一位，或在維護時段用你自己的工具執行。",
      "prompt": "再次輸入 {table} 以授權重寫"
    },
    "column": {
      "default": "初始值",
      "defaultValue": "值",
      "help": "這些設定是什麼意思？",
      "length": "長度",
      "link": "連結到",
      "linkHelp": "將此連結到另一個資料表中的一列。",
      "linkTypeNote": "型別已與連結資料表的主鍵相符。",
      "name": "名稱",
      "namePlaceholder": "client_id",
      "noLink": "無",
      "onDelete": "當連結的資料列被刪除時",
      "precision": "精確度",
      "primaryKey": "主鍵",
      "remove": "移除 {name}",
      "required": "必填",
      "type": "類型",
      "unique": "唯一"
    },
    "confirm": {
      "body": "此變更會捨棄資料或移除物件。Adminium 無法復原。",
      "cancel": "取消",
      "close": "關閉",
      "confirm": "套用變更",
      "prompt": "輸入 {word} 以確認",
      "title": "套用破壞性變更"
    },
    "default": {
      "autoincrement": "在最後一列之後遞增",
      "false": "否",
      "literal": "指定值",
      "none": "無",
      "now": "目前日期與時間",
      "true": "是",
      "uuid": "新的唯一 id"
    },
    "designer": "資料表設計工具",
    "discard": "捨棄變更",
    "discardTable": "捨棄這個新資料表",
    "dropping": "已標記為刪除",
    "empty": {
      "body": "建立一個資料表，或挑一個來編輯。在你檢視並套用這些陳述式之前，不會有任何內容寫入你的資料庫。",
      "title": "設計你的結構描述"
    },
    "error": {
      "atColumn": "第 {n} 欄，{field}",
      "atTable": "資料表 {field}",
      "empty": "需要填寫名稱。",
      "identifier": "請使用小寫字母、數字與底線，並以字母開頭。",
      "tooLong": "太長 — {dialect} 允許 {max} 個字元。",
      "unsafeDefault": "無法使用此預設運算式：它包含分號、註解、反斜線、美元符號，或未閉合的引號或括號。請修改後再試一次。",
      "unsafeType": "無法使用此欄位類型：它包含的不只是類型，例如分號、註解、約束，或未閉合的引號或括號。請修改後再試一次。",
      "unsafeCheck": "無法使用此檢查：它包含分號、註解、反斜線、美元符號，或未閉合的引號或括號。請修改後再試一次。"
    },
    "existing": "既有資料表",
    "hazard": {
      "irreversible": "無法復原",
      "locking": "會持有鎖定",
      "lossy": "會捨棄資料",
      "refused": "已拒絕",
      "rewrite": "會重寫資料表",
      "safe": "安全"
    },
    "help": {
      "close": "關閉",
      "default": {
        "example": "以目前日期與時間開始的「建立時間」欄位不需手動填寫，也不會填錯。",
        "term": "初始值",
        "what": "沒有人填寫時欄位裡的內容。值由資料庫自行寫入，因此在 Adminium 之外建立的資料列也會被填上。"
      },
      "keyGeneration": {
        "example": "只有 PostgreSQL 能產生唯一 id 並立即回傳，所以在其他引擎上主鍵採用遞增。",
        "term": "主鍵如何填入",
        "what": "每列的 id 從哪裡來。在最後一列之後遞增會得到 1、2、3，適合大多數資料表；唯一 id 則是又長又隨機，更難猜，也更難唸出來。"
      },
      "link": {
        "example": "一筆預約連結到一位客戶。Adminium 接著會在預約上顯示該客戶，也會在客戶上顯示他的預約。",
        "term": "連結到另一個資料表",
        "what": "把這一列連結到另一個資料表中的一列，並要求資料庫守住這層關聯——你無法指向一個不存在的東西。"
      },
      "primaryKey": {
        "example": "沒有主鍵，Adminium 可以列出資料列，但無法編輯或刪除其中任何一列。",
        "term": "主鍵",
        "what": "用來辨識每一列的欄位——Adminium 靠它分辨這一列和那一列。每個資料表都應該剛好有一個，而且幾乎總是系統為你建立的 \"id\" 欄位。"
      },
      "required": {
        "example": "訂單一定要有客戶，所以那個欄位是必填。送貨備註可有可無，所以不是。",
        "term": "必填",
        "what": "這個欄位一定要填。只要它是空的，該資料列就無法儲存。"
      },
      "subtitle": "用白話說明每一項設定，以及它會為使用你應用程式的人帶來什麼改變。",
      "title": "這些欄位是什麼意思",
      "type": {
        "example": "電話號碼通常是文字而不是數字——數字會把開頭的 0 去掉。",
        "term": "類型",
        "what": "這個欄位存放哪一種資訊——文字、整數、金額、日期，或是／否的答案。選對了，Adminium 才能顯示日期選擇器而不是文字方塊，也才能把一整欄金額加總起來。"
      },
      "unique": {
        "example": "兩位客戶不該共用同一個電子郵件地址——把它標為唯一，他們就不能了。",
        "term": "唯一",
        "what": "任何兩個資料列都不能存放相同的值。資料庫會拒絕第二個。"
      },
      "values": {
        "example": "狀態為新建、進行中或已完成。沒人能打成「進行種」而意外多出第四種狀態。",
        "term": "允許的值",
        "what": "這個欄位接受的完整答案清單。其他內容資料庫一律拒絕，Adminium 會把清單顯示為按鈕或選單，而不是文字方塊。"
      }
    },
    "keepTable": "保留 {table}",
    "newTable": "新增資料表",
    "onDelete": {
      "cascade": "一併刪除此列",
      "restrict": "阻止刪除",
      "setNull": "將此欄位留空"
    },
    "plan": "檢視變更",
    "result": {
      "applied": "已套用。Adminium 已重新讀取你的結構。",
      "failed": "未套用任何變更——你的資料庫沒有變化。{error}",
      "partial": "部分套用：{total} 個步驟中已執行 {done} 個。再次套用相同的變更即可完成。",
      "repaired": "重新命名已同步到 {pages, plural, other {# 個頁面}}、{grants, plural, other {# 項角色授權}}和 {overrides, plural, other {# 項結構覆寫}}。"
    },
    "review": {
      "noChanges": "尚無結構描述變更。",
      "pending": "檢視你的變更，即可看到 Adminium 將執行的確切陳述式。",
      "steps": "預定步驟",
      "superAdmin": "超級管理員",
      "unfinished": "此連線上先前的一次套用從未回報結果。它的結構描述可能停在兩種形態之間——在套用更多變更前請查看變更紀錄。"
    },
    "reviewPane": "檢視",
    "table": {
      "addColumn": "新增欄位",
      "columns": "欄位",
      "drop": "刪除此資料表",
      "dropHelp": "該資料表與其中所有資料列都會被銷毀。在執行任何動作前，您會看到具體會有什麼受影響。",
      "keyCounted": "在最後一列之後遞增",
      "keyGeneration": "主鍵如何填入",
      "keyGenerationHelp": "每次新增後，Adminium 會以這個主鍵讀回新的資料列。",
      "keyGenerationOne": "在 {dialect} 上，主鍵必須是遞增整數：資料庫產生的 id 在新增後無法讀回。",
      "keyUnique": "新的唯一 id",
      "name": "資料表名稱",
      "nameHelp": "小寫字母、數字與底線。",
      "namePlaceholder": "reservations",
      "noKey": "此資料表沒有主鍵，因此 Adminium 會將其視為唯讀——可以列出資料列，但無法編輯。",
      "renameHelp": "變更它會重新命名你資料庫中的資料表。"
    },
    "unnamed": "為每個資料表和欄位命名後才能檢視變更。",
    "unrepresentableDefaults": "這些欄位保留由資料庫產生的預設值，Adminium 無法在此編輯，將維持原樣：{columns}",
    "valuelessEnum": "為 {columns} 至少設定一個允許的值，才能檢視變更。",
    "values": {
      "add": "新增值",
      "addOnly": "這份清單是資料庫中的一種型別，值一旦存在，Postgres 就無法刪除或重新命名。您仍然可以新增值。",
      "down": "下移 {value}",
      "empty": "選擇欄位至少需要一個值，才能檢視這項變更。",
      "label": "允許的值",
      "placeholder": "in_progress",
      "remove": "移除 {value}",
      "up": "上移 {value}",
      "value": "值 {n}"
    }
  },
  "diagram": {
    "ceiling": "正在顯示關聯最多的 {shown} 個資料表。另有 {omitted} 個被隱藏——搜尋可將其叫出。",
    "legend": {
      "declared": "外來鍵",
      "inferred": "推斷",
      "virtual": "在 Adminium 中新增"
    },
    "legendLabel": "圖例",
    "node": {
      "foreignKey": "外來鍵",
      "more": "還有 {count} 個",
      "primaryKey": "主鍵"
    },
    "outline": {
      "intro": "{tables} 個資料表與 {relations} 個關聯，以清單呈現。",
      "more": " 以及另外 {count} 個",
      "referencedBy": "被引用於：{list}",
      "references": "引用：{list}"
    },
    "saveLayout": "儲存版面",
    "search": "尋找資料表或欄位",
    "showDiagram": "顯示圖表",
    "showList": "以清單顯示"
  },
  "documents": {
    "cancel": "取消",
    "connectionLabel": "連線",
    "delete": "刪除",
    "delivery": {
      "email": "寄送給",
      "noEmail": "不寄送——只留在記錄上",
      "noEmailSlot": "這種單據沒有地址欄位，因此無法寄送。",
      "noSmtp": "這套 Adminium 還沒有設定郵件伺服器，因此無法寄送。請在 Studio → 設定 → 郵件中設定一個。",
      "stored": "始終留在記錄上。"
    },
    "disabled": "已關閉",
    "edit": "編輯",
    "empty": "尚無對應。",
    "grants": {
      "refused": "這條對應會讀取 {tables}，而你無權閱讀。由它產生的單據對你會失敗。",
      "title": "你無權閱讀其中全部"
    },
    "intro": "一條對應說明哪張表的哪些欄位構成一種單據、由什麼觸發，以及去往何處。",
    "name": "為這條對應命名",
    "newFrom": "新增對應：",
    "noProvider": "尚無已安裝的外掛可以繪製單據。請先在「外掛」中安裝一個，可用的對應就會出現在這裡。",
    "pickTable": "選擇一張表…",
    "prefix": "編號前綴",
    "render": {
      "failedRow": "沒有繪製出來：{reason}",
      "intro": "現在就從你選的一筆資料繪製一份。不會送往任何地方——它像其他單據一樣留在記錄上。",
      "noRows": "還沒有可供繪製的資料。",
      "open": "開啟",
      "pending": "正在繪製…",
      "pick": "繪製這一筆",
      "ready": "已繪製。",
      "saveFirst": "請先儲存對應。單據是從已儲存的對應繪製的，這樣你能比其他人先看到結果。",
      "search": "搜尋資料",
      "slow": "還沒有單據出現。它可能仍在排隊，也可能這套安裝沒有執行背景工作——沒有執行就不會繪製。",
      "slowTitle": "仍然沒有"
    },
    "save": "儲存對應",
    "slot": {
      "byDefault": "由 Adminium 填入",
      "lineColumnOf": "每筆明細的 {column}",
      "lineColumns": "每一筆明細的各欄位由什麼填入",
      "looksLikeLines": "看起來像明細",
      "noChildren": "你的資料庫中沒有任何表指向這張表，因此沒有明細可繪製。單據需要一張帶外鍵指回本表的子表。",
      "noLines": "沒有明細",
      "pii": "隱藏資料",
      "typed": "我填寫的值",
      "typedHint": "在此填寫，不從你的資料中讀取——這條對應產生的每份單據都取同一個值。",
      "typedValue": "{slot} 的值",
      "unmapped": "不填入"
    },
    "step": {
      "delivery": "去往何處",
      "kind": "類型",
      "mapping": "各欄位由什麼填入",
      "mappingHelp": "每個單據欄位讀取一個資料欄位，或取用你在此填寫的值。",
      "render": "在一筆資料上試試",
      "table": "連線與表",
      "trigger": "由什麼觸發"
    },
    "tableLabel": "表",
    "title": "單據對應",
    "trigger": {
      "created": "新增一列時",
      "manual": "僅在有人要求時",
      "manualShort": "依要求",
      "note": "透過匯入新增的列、或直接寫入資料庫的列不會觸發任何繪製——只有經由 Adminium 的寫入才會。",
      "noteTitle": "什麼算作變更",
      "updated": "某列變更時",
      "whenColumn": "僅當此欄變更時",
      "anyColumn": "任何欄位",
      "whenValue": "…並變為此值",
      "whenValuePlaceholder": "任何值",
      "whenHelp": "保留「任何欄位」時，每次編輯該列都會重新產生文件——如果文件以郵件寄送，也會再寄一次。選擇一個欄位和一個值（例如狀態和已付款），即可只產生一次。"
    },
    "unbound": "仍需填寫：{slots}",
    "deleteConfirm": {
      "title": "刪除此對應？",
      "body": "觸發它的規則也會一併刪除，已據此產生的文件將失去回連結。此操作無法復原。",
      "prompt": "輸入 {name} 以確認",
      "confirm": "刪除對應"
    },
    "deleteFailed": "未刪除該對應",
    "loadFailed": "無法載入對應"
  },
  "enrich": {
    "byo": {
      "cardDescription": "將一個自包含的提示複製到 Claude Code、ChatGPT 或任何工具——然後將 JSON 貼回。無需金鑰，不會自動將任何內容傳出此機器。",
      "cardTitle": "複製提示到我自己的 AI 工具",
      "cardTitleRecommended": "把提示詞複製到我自己的 AI 工具——建議",
      "chunkTab": "提示 {index}",
      "chunkTabs": "提示分塊",
      "chunkValid": "分塊 {index} 已驗證",
      "continueReview": "繼續審閱",
      "copyErrors": "為你的 AI 工具複製錯誤",
      "copyErrorsDone": "錯誤已複製",
      "copyErrorsHint": "將其貼回你的 AI 工具以取得更正後的回應。",
      "copyPrompt": "複製提示",
      "copyPromptDone": "提示已複製",
      "download": "下載 .md",
      "droppedItems": "有 {count} 則建議在驗證時被捨棄——審閱中顯示其餘內容。",
      "errorsTitle": "驗證發現 {count} 個問題",
      "guidance": "在任意 AI 工具中執行——Claude Code、ChatGPT，皆可。將其回傳的 JSON 貼到下方。",
      "mergedBody": "建議已準備好，可對照啟發式基準進行審閱。",
      "mergedTitle": "全部 {count} 個分塊已驗證並合併",
      "mergedTitleSingle": "回應已驗證",
      "pasteLabel": "貼上 JSON 回應",
      "pastePlaceholder": "在此貼上 JSON 回應…",
      "pendingBody": "在上方貼上 JSON 回應並驗證，以繼續進行審閱。",
      "pendingBodyChunked": "每個分塊都必須先驗證，建議才會合併。請貼上並驗證上方的每個提示。",
      "pendingTitle": "驗證每個提示以繼續",
      "promptLabel": "豐富提示",
      "promptLabelN": "豐富提示 第 {index} 個，共 {total} 個",
      "requestFailed": "無法連接伺服器進行驗證——請重試。",
      "tokenChip": "≈ {tokens} 個 token",
      "valid": "回應已驗證",
      "validate": "驗證",
      "wholeDocument": "整份文件"
    },
    "copied": "已複製",
    "createFailed": "無法建立豐富提示——請重試。",
    "createFailedTitle": "無法啟動",
    "direct": {
      "back": "返回選項",
      "building": "正在建立提示…",
      "cancel": "取消",
      "continueReview": "繼續審閱",
      "done": "豐富完成——請審閱建議。",
      "errorTitle": "豐富失敗",
      "failed": "供應商執行失敗。請檢查你的 AI 設定並重試。",
      "jobFailed": "豐富執行未完成。",
      "logLabel": "豐富日誌",
      "retry": "重試",
      "startFailed": "無法啟動執行——請重試。",
      "subtitle": "正在將你的結構描述傳送至",
      "title": "正在使用 AI 豐富"
    },
    "fileBody": "結構描述檔案來源尚無可豐富的快照。連接一個線上資料庫以使用 AI 豐富，或繼續——啟發式基準仍會生成完整的應用程式。",
    "fileTitle": "AI 豐富需要一個線上資料庫",
    "noTablesBody": "此資料庫尚無任何資料表，因此 AI 沒有可標註或分組的內容。請繼續——資料表建立後，您可以隨時在「設定 → AI」中執行 AI 增強。",
    "noTablesTitle": "沒有可增強的資料表",
    "generatePrompt": "生成提示",
    "intentLabel": "你希望如何豐富？",
    "localeLocked": "（必填）",
    "localesLegend": "將標籤翻譯為",
    "noSections": "請至少選擇一個要豐富的決策群組。",
    "provider": {
      "configError": "無法載入供應商設定——請在「設定 → AI」中設定一個，然後回到此步驟。",
      "description": "立即使用已設定的供應商執行豐富。你將以差異形式審閱每則建議。",
      "networkDisabled": "此 Adminium 無對外網路存取，無法連線服務商 API。請改用複製貼上往返方式——同樣的提示詞，同樣的審閱。",
      "readyBody": "在上方選擇「使用我的 AI 供應商」，立即對此連線執行豐富。",
      "readyTitle": "AI 供應商已設定",
      "setUpHere": "在此設定供應商",
      "setUpHide": "隱藏供應商設定",
      "settingsHint": "想直接執行嗎？",
      "settingsLink": "在「設定 → AI」中設定供應商",
      "title": "使用我的 AI 供應商",
      "unconfigured": "尚未設定 AI 供應商——請在下方設定一個，或將提示複製到你自己的 AI 工具。"
    },
    "providerFallback": "你的 AI 供應商",
    "samplingHint": "在提示中為每個非 PII 欄位最多包含 20 個真實值。",
    "samplingPreviewBody": "每個非 PII 欄位最多 20 個最常見值，以及數值與日期欄位的最小/最大值。標記為 PII 的欄位永不取樣。其餘所有內容僅保留彙總值。複製前請審閱確切的提示（BYO）——未經你的操作不會傳送任何內容。",
    "samplingPreviewTitle": "離開此機器的內容",
    "samplingTitle": "包含範例值",
    "section": {
      "enums": "列舉語意",
      "groups": "導覽分組",
      "icons": "圖示",
      "keys": "關鍵欄位",
      "labels": "標籤與描述",
      "microcopy": "微文案",
      "pii": "PII 與遮罩",
      "relations": "關聯",
      "templates": "頁面範本",
      "widgets": "儀表板小工具"
    },
    "sectionsLegend": "應由 AI 決定哪些內容？",
    "skip": {
      "confirmBody": "生成的應用程式將使用啟發式的標籤、分組和儀表板。繼續生成——你可隨時在「設定 → AI」中執行 AI 豐富。",
      "confirmTitle": "繼續使用啟發式",
      "description": "從啟發式基準生成。你之後可在「設定 → AI」中豐富——略過絕不會受到懲罰。",
      "title": "略過——僅使用啟發式"
    },
    "startOver": "重新開始",
    "startProvider": "開始豐富",
    "subtitle": "可選擇使用 LLM 優化生成的標籤、分組、列舉和儀表板。啟發式基準無需它即可運作——這僅新增供你在套用前審閱的建議。",
    "title": "使用 AI 豐富"
  },
  "generate": {
    "errorTitle": "產生失敗",
    "failed": "產生失敗——請重試，或先重新執行內省。",
    "fileBody": "你的結構描述解析順利，上方預覽是真實的。直接從結構描述檔案產生可執行的應用程式（含佔位列）尚不可用——請連接即時資料庫立即產生。",
    "fileTitle": "結構描述檔案已解析——產生需要即時資料庫",
    "log": {
      "classifying": "正在對結構描述分類…",
      "composing": "正在組合範本…",
      "done": "已產生 {pages} 個頁面，分佈於 {groups} 個導覽群組",
      "writing": "正在寫入頁面…"
    },
    "logLabel": "產生記錄",
    "openApp": "開啟你的應用程式",
    "run": "產生儀表板",
    "subtitle": "每個已納入的資料表一個頁面，外加依領域產生的儀表板——意圖：",
    "successBody": "{pages} 個頁面，分佈於 {groups} 個導覽群組——由你的結構描述產生，可在 Studio 中編輯。",
    "successTitle": "你的儀表板已就緒",
    "title": "產生你的應用程式",
    "blankBody": "依照你的要求，沒有產生任何內容。準備好後，即可根據此連線建構你的第一個頁面。",
    "blankTitle": "你的連線已就緒",
    "createPage": "建立頁面"
  },
  "hostedApps": {
    "browse": {
      "title": "可安裝的應用程式",
      "subtitle": "隨此建置附帶的現成應用程式。安裝會建立它需要的資料表並開始提供其畫面——在你確認計畫之前不會發生任何事。",
      "search": "搜尋應用程式…",
      "clear": "清除搜尋",
      "all": "全部",
      "by": "來自 {publisher}",
      "install": "安裝",
      "installed": "已安裝",
      "missing": "遺失",
      "noMatch": "沒有符合的應用程式",
      "noMatchBody": "換個關鍵字，或換個分類試試。",
      "emptyTitle": "沒有可安裝的應用程式",
      "emptyBody": "隨此建置附帶的應用程式會顯示在這裡。把 ADMINIUM_BUNDLED_APPS 指向一個應用程式包目錄，或自行上傳一個。",
      "unreadable": "無法讀取這個包的資訊清單，因此無法安裝——請在下方捨棄它。",
      "subtitleOnline": "隨此建置附帶的應用程式，以及線上目錄中的應用程式。安裝時會視需要下載並建立所需的資料表——在你確認計畫之前不會發生任何事。",
      "neverChecked": "線上目錄已開啟，但尚未檢查。檢查更新以列出其中的應用程式。",
      "refresh": "檢查更新",
      "toggle": "瀏覽線上應用程式目錄",
      "emptyOnlineBody": "線上目錄已開啟，但還沒有列出任何內容。檢查更新以取得目錄。",
      "fromCatalog": "線上",
      "needsNewer": "需要 Adminium {version} 或更新版本",
      "comingSoon": "即將推出",
      "notYet": "尚未提供",
      "updated": "更新於 {date}",
      "needsAddOns": "需要 {names}",
      "fetching": "正在向 adminium.dev 詢問可用內容。請稍候。",
      "offLine": "此伺服器上已關閉 adminium.dev 的清單。顯示它會向 adminium.dev 請求清單，對方會得知此伺服器的位址、時間及其 Adminium 版本。安裝應用程式會說明是哪個應用程式。",
      "showAvailable": "顯示可用內容"
    },
    "domains": {
      "add": "附加網域",
      "docsLink": "如何設定網域",
      "hostLabel": "主機",
      "instanceLabel": "執行個體",
      "instanceOwn": "應用本身",
      "issuesTitle": "網域對應遭拒",
      "none": "未附加任何網域。",
      "remove": "移除",
      "save": "儲存網域",
      "savedBody": "對應會在數秒內生效。只有當其 DNS 與你的代理伺服器真正到達此執行個體時，主機才會回應。",
      "savedTitle": "已儲存",
      "stepDns": "在你的 DNS 中將該主機指向這台伺服器——記錄類型與目標和你存取本主控台所用的位址相同。",
      "stepProxy": "在你的反向代理上為該主機新增獨立的站台設定區塊，並原樣傳遞 Host 標頭——然後重新載入代理。只修改設定檔不會影響已在執行的處理程序。",
      "stepSignIn": "員工介面會要求你重新登入：工作階段 Cookie 只屬於一個主機，因此對應的主機會先帶你到它自己的登入頁。",
      "subtitle": "將網域的 DNS 指向你的代理伺服器，把 Host 標頭透傳給 Adminium，然後在此附加——該主機隨後會提供此介面而非本儀表板。憑證保留在你的代理伺服器上。",
      "surfaceLabel": "介面",
      "title": "網域",
      "pages": "表單和頁面",
      "homeLabel": "首頁",
      "homeNone": "還沒有已發布的表單或頁面",
      "homeOff": "此頁面已不再發布：造訪 {host} 的人在那裡什麼也看不到。",
      "homeMissing": "請先發布一個表單或頁面：此主機需要一個已發布的首頁。",
      "invalidHome": "{host} 的首頁必須是 /x/ 下某個已發布表單或頁面的位址。"
    },
    "emptyBody": "將 ADMINIUM_SURFACES_DIR 指向存放已建置介面的目錄——每個應用程式和端各一個資料夾，各含其 index.html——然後重新啟動。之後它們會在 /apps/ 下提供，並顯示在這裡。",
    "emptyTitle": "目前沒有提供任何應用介面",
    "error": "發生了一些問題",
    "install": {
      "steps": {
        "bundle": "安裝包",
        "database": "資料庫",
        "plan": "結構計畫",
        "done": "完成"
      },
      "progress": "安裝進度",
      "failed": "安裝失敗",
      "bundle": {
        "title": "上傳應用程式安裝包",
        "file": "安裝包檔案（.tgz）",
        "fileHint": "在你於結構計畫這一步確認之前，不會建立任何東西。",
        "fileOnly": "應用程式檔案（.tgz）。"
      },
      "database": {
        "title": "要安裝到哪個資料庫？",
        "hint": "選擇一個可寫入的連線。資料表會建立在那裡，應用程式之後也從那裡讀取。",
        "tables": "資料表：{count}",
        "readOnly": "唯讀",
        "writable": "可寫入",
        "noWritable": "沒有可寫入的連線",
        "allReadOnly": "這裡所有連線都使用唯讀角色，因此任何應用程式都無法建立自己的資料表。請先連接一個可以執行 DDL 的連線。",
        "version": "正在安裝 {app} {version}。",
        "ownCopy": "每個資料庫都可以有自己的一份 {app}。",
        "noneTitle": "還沒有資料庫",
        "none": "請先連接一個資料庫。應用程式只裝進此伺服器已有的資料庫。",
        "installed": "已安裝 · {version}",
        "notTouched": "這一份有自己的設定、角色和郵件範本。{databases} 上的 {app} 不受影響。"
      },
      "plan": {
        "title": "檢視結構計畫",
        "hint": "這正是將在你的資料庫中建立的內容。目前尚未寫入任何資料。",
        "refused": "這個應用程式無法安裝到這裡",
        "create": "建立",
        "reuse": "沿用現有",
        "toggleDdl": "顯示 DDL 預覽",
        "ddl": "DDL 預覽",
        "ddlNote": "僅供參考。伺服器會為你的資料庫引擎產生確切語句，包含外鍵。",
        "summary": "建立 {created} · 沿用 {reused}",
        "ruleWarnings": "此應用程式的部分規則會顯示你的資料表中隱藏的內容，因此不會套用",
        "pageWarnings": "此應用程式的部分頁面將在沒有資料表的情況下建立",
        "oneVersion": "{database} 已有 {app} {version}，而一個應用程式的每一份都執行同一版本。請先更新各份，再在這裡安裝這一份。"
      },
      "done": {
        "body": "{key} 已開始提供服務。請在下方選擇其員工端的顯示位置。",
        "titleApp": "{app} 已安裝",
        "tablesCreated": "在 {connection} 中建立的資料表",
        "tablesKept": "依原樣使用的資料表",
        "pages": "已產生的頁面",
        "sampleNotAdded": "未新增",
        "sampleAdding": "正在新增…",
        "sampleAdded": "已新增",
        "sampleLater": "你可以稍後在應用程式頁面中新增。",
        "titleOn": "{app} {version} 已安裝到 {database}",
        "rulesOff": "向外傳送資料的規則",
        "rulesOffValue": "{count} 條，已關閉",
        "toDo": "{count, plural, other {# 件待辦}}",
        "openPage": "開啟應用程式頁面"
      },
      "cancel": "取消",
      "back": "上一步",
      "upload": "上傳",
      "continue": "繼續",
      "confirm": "安裝",
      "finish": "管理應用程式",
      "staged": "已解開的檔案：{files}",
      "footerStep": "第 {n} 步，共 {total} 步",
      "chosen": {
        "title": "安裝 {app}",
        "hint": "這個應用程式隨你的建置附帶，已經在磁碟上。在你確認結構計畫之前不會建立任何東西。"
      },
      "downloaded": {
        "hint": "已從線上應用程式目錄下載，並依其公布的指紋驗證。在你確認結構計畫之前不會建立任何東西。"
      },
      "uploaded": {
        "hint": "讀取自你上傳的安裝包中的 manifest.json。在你確認結構計畫之前不會建立任何東西。",
        "replace": "上傳其他安裝包"
      },
      "check": {
        "title": "檢查資料表",
        "hint": "{app} 將在 {connection} 中建立這些資料表。按下「安裝」之前不會有任何變更。",
        "hintUse": "{app} 將使用 {connection} 中的這些資料表，不會新建任何資料表。按下「安裝」之前不會有任何變更。",
        "hintSome": "{app} 將在 {connection} 中建立其中部分資料表，並使用其餘的資料表。按下「安裝」之前不會有任何變更。",
        "summaryNew": "{count} 個新資料表",
        "summaryEarlier": "{count} 個來自先前的安裝",
        "summaryShared": "{count} 個與其他應用程式共用",
        "summaryTaken": "{count, plural, other {# 個名稱已被使用}}",
        "altPrefixInUse": "已使用前綴 {prefix} 檢查。",
        "usualPrefix": "使用一般前綴",
        "badgeNew": "新建",
        "badgeEarlier": "先前安裝留下的",
        "badgeShared": "與 {app} 共用",
        "badgeTaken": "名稱已被使用",
        "columns": "{count, plural, other {# 欄}}",
        "keep": "使用它並保留其資料",
        "sharedNote": "{app} 也在使用此資料表。兩個應用程式會繼續讀寫相同的資料列。",
        "earlierNote": "Adminium 在先前安裝 {app} 時建立了此資料表。",
        "createPreview": "建立預覽",
        "addsColumns": "{count, plural, other {新增 # 欄：}}",
        "widens": "將 {column} 從 {from} 加寬為 {to}。",
        "setIdentity": "{column} 會自動為新資料列編號。",
        "enumValues": "{column} 也接受 {values}。",
        "addUnique": "{column} 不再允許出現重複的值。",
        "addUniqueWith": "對同一個 {with}，{column} 不再允許出現重複的值。",
        "addLink": "{column} 將連結到 {to}：只能指向已存在的列。",
        "noLoss": "不會移除任何欄位，也不會遺失任何資料。",
        "reuseNote": "應用程式會讀寫既有的資料列。",
        "renameTitle": "重新命名既有資料表以騰出名稱",
        "renameNote": "將為應用程式建立新的 {table}。",
        "renameField": "既有資料表的新名稱",
        "renameFieldNote": "Adminium 會修復指向舊名稱的自有頁面與規則。",
        "prefixTitle": "為此應用程式使用不同的前綴",
        "prefixNote": "一次套用到應用程式的所有資料表。",
        "prefixField": "前綴",
        "prefixFieldNote": "{count, plural, other {將重新檢查全部 # 個資料表。}}",
        "takenIntro": "{table} 已存在，且是手動建立的。請選擇如何處理。",
        "takenIntroShort": "如何處理 {table}",
        "pickFirst": "安裝前請選擇如何處理 {table}。",
        "checkFirst": "安裝前請重新檢查資料表。",
        "nothingYet": "按下「安裝」之前不會有任何變更。",
        "again": "重新檢查",
        "adoptedNote": "先前安裝的 {app} 依原樣使用了此資料表。",
        "share": {
          "useMenu": "使用 {app} 的菜單",
          "useTables": "使用 {app} 的資料表",
          "useMenuNote": "兩個應用程式讀寫相同的菜品。",
          "useTablesNote": "兩個應用程式讀寫相同的資料列。",
          "addsColumns": "{count, plural, other {在 {app} 的資料表中新增 # 欄：}}",
          "nothingChanges": "{app} 讀取的內容不會改變。",
          "separateMenu": "保留獨立的菜單",
          "separateTables": "保留獨立的資料表",
          "separateNote": "{app} 會建立自己的 {count, plural, other {# 個資料表}}。",
          "introMenu": "{app} 在這裡已有菜單。{self} 可以使用它，或保留自己的菜單。",
          "introTables": "{app} 在這裡已有這些資料表。{self} 可以使用它們，或保留自己的資料表。",
          "labelMenu": "{app} 使用哪個菜單",
          "labelTables": "{app} 使用哪些資料表",
          "recommended": "推薦"
        },
        "summaryUsed": "{count, plural, other {# 個依原樣使用}}",
        "badgeUsed": "依原樣使用"
      },
      "running": {
        "title": "正在安裝 {app}",
        "hint": "正在寫入 {connection}。",
        "tables": "資料表",
        "pages": "頁面"
      },
      "stopped": {
        "failed": "失敗",
        "notStarted": "未開始",
        "atTables": "建立資料表失敗，之後的步驟皆未執行。",
        "atIntrospect": "資料表已建立。重新讀取失敗，之後的步驟皆未執行。",
        "atPages": "資料表已建立。建立頁面失敗，之後的步驟皆未執行。",
        "atFinish": "資料表與頁面已建立。完成安裝失敗。",
        "title": "安裝中途停止",
        "created": "已建立 {count} 個",
        "made": "已建立",
        "said": "資料庫回傳的訊息",
        "saidAbout": "資料庫關於 {table} 回傳的訊息",
        "resume": "沒有移除任何內容。重試會從停止的地方繼續。",
        "retry": "重試",
        "back": "返回結構計畫"
      },
      "madeHere": "在此安裝上製作。它並非來自 adminium.dev，也沒有其他人檢查過它。只有在你信任其來源時才安裝它。",
      "quick": {
        "title": "安裝 {app}",
        "into": "它將安裝到你的資料庫「{database}」。在你按下「安裝」之前不會加入任何內容。",
        "manyDatabases": "此伺服器有多個資料庫，應用程式將安裝到其中之一。「更多選項」會開啟各個步驟供你選擇。",
        "noDatabase": "此伺服器尚未連接資料庫。「更多選項」會開啟各個步驟，在其中選擇一個。",
        "reading": "正在讀取它將加入的內容…",
        "more": "更多選項",
        "tables": "{count, plural, other {它會向 {database} 加入 # 個新資料表。顯示它們}}",
        "getting": "正在取得 {app} 所需的 {addOn}…",
        "brings": "「安裝」會先從 adminium.dev 下載 {app} 所需的 {addOn}。",
        "readFirst": "{addOn} 現已在此伺服器上。請先閱讀上方它會加入的內容，然後按「安裝」。"
      },
      "privacyGrants": {
        "title": "某個角色可以刪除個人資料",
        "body": "{roles} 可以在隱私頁面尋找、下載並刪除此伺服器保存的關於某人的全部資料。"
      },
      "footerStepVersion": "第 {n} 步，共 {total} 步 · {app} {version}",
      "refundGrants": {
        "title": "誰可以退還線上付款",
        "body": "這些角色可以退還客戶為此應用程式的記錄線上支付的款項。取消勾選不應擁有此權限的角色。"
      }
    },
    "installed": {
      "title": "已安裝的應用程式",
      "install": "安裝應用程式",
      "emptyTitle": "尚未安裝任何應用程式",
      "emptyBody": "上傳已建置的介面包即可安裝。在這裡安裝的應用程式會立即提供服務——與指向目錄的做法不同，不需重新啟動。",
      "emptyHere": "此工作區的資料庫上未安裝任何應用程式",
      "uninstall": "解除安裝",
      "stagedTitle": "已上傳但未安裝",
      "stagedHint": "捨棄你決定不用的那一個，或再次上傳相同識別碼以取代它。",
      "discard": "捨棄",
      "installedAt": "安裝於 {when}",
      "updatesAvailable": "{count, plural, other {# 個可用更新}}",
      "updateTo": "更新至 v{version}",
      "needsNewer": "v{version} 需要 Adminium {minimum} 或更新版本",
      "cannotUpdate": "v{version} 無法直接更新此版本。請先解除安裝，再安裝 v{version}。",
      "missing": "遺失",
      "missingBody": "它的檔案不在此伺服器上，因此無法提供服務。請重新安裝相同版本，或將其解除安裝。",
      "update": "更新",
      "discardFailed": "未捨棄該上傳",
      "renamed": "資料表已重新命名為 {prefix}…",
      "oldNames": "此安裝使用的是舊的資料表名稱。",
      "oldNamesWhy": "這些資料表建立於前綴功能之前。",
      "renameTo": "重新命名為 {prefix}…",
      "madeHere": "在此安裝上製作",
      "fromFolder": "來自資料夾 {folder}",
      "folderGone": "資料夾已不存在",
      "folderGoneBody": "apps/{key}/ 已不在此專案中。應用程式連同其資料表和頁面維持安裝，直到你將其解除安裝。",
      "notApplied": "未套用",
      "notAppliedBody": "apps/{key}/ 中的最新變更未套用，應用程式照原樣執行。{message}",
      "removalsTitle": "apps/{key}/ 不再宣告這些內容，而它們存有資料。沒有移除任何內容。",
      "removalTable": "資料表 {table}，共 {rows, plural, other {# 列}}",
      "removalColumn": "欄位 {column}：{rows, plural, other {# 列}}存有值",
      "removalNarrow": "{column} 可容納的內容比以前少：{rows, plural, other {# 列}}不符合，並維持原樣",
      "removalKeep": "保留資料",
      "removalRemove": "移除它們",
      "removalConfirm": "是的，連同資料一起移除",
      "removalCancel": "取消"
    },
    "instances": {
      "add": "新增執行個體",
      "appLabel": "應用",
      "body": "讓同一個應用服務於多個資料庫。每個執行個體可透過 /apps/<app>/<segment>/<side>/ 存取，且只讀取你指定的連線。",
      "empty": "沒有額外的執行個體。",
      "failed": "執行個體未儲存",
      "readsLabel": "讀取",
      "remove": "移除",
      "save": "儲存執行個體",
      "slugLabel": "URL 片段",
      "title": "執行個體"
    },
    "job": {
      "refreshTitle": "正在檢查線上應用程式目錄",
      "downloadTitle": "正在下載 {app}",
      "body": "正在取得並驗證。在你同意之前不會安裝或變更任何東西。",
      "failed": "工作未完成。沒有安裝或變更任何東西。"
    },
    "names": {
      "label": "{app} 的名稱",
      "save": "儲存名稱",
      "subtitle": "每個應用程式的名稱——既用於它自己的畫面，也用於本主控台的側邊欄。留空則使用應用程式建置時自帶的名稱。",
      "title": "應用程式名稱"
    },
    "subtitle": "此執行個體所提供的應用介面——每個介面出現的位置，以及指向它們的網域。",
    "surfaces": {
      "boundKey": "提供金鑰",
      "connectionLabel": "讀取",
      "connectionUnset": "目前提供服務的連線",
      "customer": "客戶",
      "mintLink": "在「公開 API」中建立",
      "noKey": "未綁定金鑰——為其建立金鑰之前，此介面無法讀取資料。",
      "noNav": "內嵌位置無法使用——請用目前的工具鏈重新建置此介面，使其產生 surface.json。",
      "placementExternal": "外部（僅自有網址）",
      "placementInternal": "在側邊欄中（內嵌）",
      "placementLabel": "位置",
      "staff": "員工",
      "subtitle": "員工介面可以融入此儀表板的側邊欄，也可以獨立存在；客戶介面是公開的，透過其綁定的金鑰讀取資料。",
      "title": "介面"
    },
    "title": "託管應用程式",
    "update": {
      "title": "將 {app} 更新至 v{version}",
      "subtitle": "此版本需要已安裝版本沒有的資料表。",
      "body": "這些資料表會建立在此應用程式已在使用的資料庫中。既有的資料表不會變更。",
      "cancel": "取消",
      "confirm": "更新",
      "close": "關閉",
      "done": "{app} 已更新至 v{version}",
      "missingColumns": "缺少：{tables}。",
      "accessSubtitle": "檢查此版本讓應用程式的客戶可以做什麼。",
      "checkSubtitle": "檢查此版本使用的資料表。",
      "pickFirst": "更新前請選擇如何處理 {table}。",
      "checkFirst": "更新前請重新檢查資料表。",
      "nothingYet": "按下「更新」之前不會有任何變更。",
      "rolesSubtitle": "檢查此版本的角色可以對附加元件的資料表做什麼。",
      "grantsSubtitle": "檢查此版本的角色新獲得了什麼。",
      "grantsAdded": {
        "title": "此版本給了它的角色更多權限",
        "addOnSettings": "{roles} 可以變更 {addOn} 的設定，這些設定由它服務的所有應用程式共用。",
        "refund": "{roles} 可以退還客戶為此應用程式的記錄線上支付的款項。"
      },
      "stopped": {
        "pages": "更新至 {to} 時在寫入頁面期間停止。沒有遺失任何內容；{from} 的頁面仍在。",
        "other": "更新至 {to} 時中途停止。沒有遺失任何內容，完成更新會從停止處繼續。",
        "seeds": "更新至 {to} 時在新增初始列期間停止。沒有遺失任何內容，完成更新會新增其餘的列。",
        "instance": "更新至 {to} 時在套用外觀與語言期間停止。沒有遺失任何內容，完成更新會套用它們。"
      },
      "titleOn": "將 {database} 上的 {app} 更新至 v{version}",
      "copyOf": "第 {n} 份，共 {total} 份 · {from} → {to}",
      "reviewSubtitle": "查看此版本帶來的內容。",
      "onlyThis": "此對話框中只變更 {database} 上的 {app}。它在那裡的設定、角色和郵件範本會保留。",
      "finish": "完成更新",
      "instanceRestore": {
        "title": "伺服器外觀將恢復原樣",
        "body": "{count, plural, other {此版本不再包含伺服器的外觀和語言。它設定的 # 個值將恢復原樣：外觀、文字和系統郵件。}}",
        "manager": "只有可以變更伺服器設定的人才能執行此更新。",
        "locked": "只有可以變更伺服器設定的人才能執行此更新：請讓擁有該權限的人來操作。"
      },
      "everyCopy": {
        "title": "請先在每個資料庫上更新該附加元件",
        "body": "{addOns, plural, other {{names} 也在另一個資料庫上執行，而每個副本都執行同一個版本。請在「附加元件」頁面更新每個副本，然後再更新此應用程式。}}",
        "link": "開啟附加元件"
      },
      "addOnsSubtitle": "檢查此版本需要的附加元件。",
      "widerSubtitle": "檢查此版本向訪客顯示的內容。"
    },
    "veto": {
      "title": "此部署無法線上瀏覽",
      "body": "設定已儲存，但此伺服器關閉了網路功能，以此為準。已安裝的應用程式仍可使用，你也仍可以自行上傳應用程式。"
    },
    "columns": {
      "title": "將 {app} 更新到 v{version}",
      "subtitle": "此版本需要資料庫中某些資料表尚未包含的欄位。",
      "body": "Adminium 可以為您新增這些欄位。執行任何操作前您都會看到確切的陳述式，不會刪除任何內容，且只有在欄位建立後才會更新應用程式。",
      "alsoCreates": "此更新也會建立以下資料表：",
      "noDdl": "Adminium 無法在此新增這些欄位",
      "failed": "無法新增這些欄位",
      "valuesFailed": "欄位已新增，但無法記錄其允許的值",
      "confirm": "新增欄位並更新"
    },
    "rename": {
      "title": "將資料表重新命名為 {prefix}…",
      "subtitle": "{count, plural, other {{connection} 中的 # 個資料表}}",
      "close": "關閉",
      "body": "此安裝早於前綴功能。重新命名會為每個資料表加上應用程式的前綴，讓 {app} 能辨識自己的資料表。",
      "planFailed": "無法規劃重新命名",
      "refused": "這些資料表無法在此重新命名",
      "failed": "資料表未重新命名",
      "repair": "Adminium 也會更新指向舊名稱的自有頁面與規則。",
      "cancel": "取消",
      "confirm": "重新命名資料表"
    },
    "review": {
      "source": {
        "title": "來源",
        "badge": "你自己的應用程式",
        "madeOn": "製作於 {date} · Adminium {version}",
        "madeAt": "在 {label} 於 {date} 製作 · Adminium {version}",
        "publisher": "發布者：{publisher}",
        "warning": "它儲存於另一台 Adminium 伺服器，而非 adminium.dev。只有在你知道是誰儲存的時才安裝它。"
      },
      "fingerprint": {
        "label": "與儲存時顯示的指紋比對",
        "labelRelease": "與隨版本發布的指紋比對",
        "check": "比對",
        "ok": "一致。這就是儲存的那個檔案。",
        "okRelease": "一致。這就是發布的那個檔案。",
        "bad": "不一致。這不是儲存的那個檔案。",
        "badRelease": "不一致。這不是發布的那個檔案。",
        "none": "未比對",
        "hold": "指紋不一致。請清空該欄，或貼上儲存時顯示的指紋。"
      },
      "existing": {
        "title": "{count, plural, other {這裡已有 # 個同名的資料表。}}",
        "use": "使用現有的資料表",
        "useNote": "依原樣使用它們及其中的列。從不重新命名。",
        "used": "{count, plural, other {# 個依原樣使用 · 不做任何變更}}",
        "cannot": "{table} 無法依原樣使用。",
        "cannotHelp": "請在這裡重新命名該資料表，或不帶它重新儲存應用程式。",
        "whyRename": "使用現有的資料表從不會為騰出位置而重新命名資料表。",
        "whyRequired": "它要求填寫應用程式從不填寫的欄，因此應用程式儲存到其中的每一列都會被拒絕。",
        "whyRequiredColumns": "它要求填寫 {columns}，而應用程式從不填寫這些欄，因此應用程式儲存到其中的每一列都會被拒絕。",
        "whyNotOffered": "它不提供依原樣使用。",
        "whyChanges": "使用它會變更這些欄：{columns}。使用現有的資料表不會變更其中任何一個。"
      },
      "change": "變更",
      "pages": {
        "title": "{count, plural, other {# 個頁面的名稱在這裡已被使用}}",
        "untouched": "— 這裡的頁面與 Adminium 產生時一致。",
        "changed": "— 已在這裡修改。",
        "replace": "取代它",
        "rename": "重新命名這裡的頁面",
        "skip": "略過它",
        "replaced": "已由應用程式的頁面取代。",
        "skipped": "已略過。這裡的頁面保留。",
        "renamed": "這裡的頁面移到 {address}。",
        "renameField": "這裡頁面的新位址",
        "hold": "請選擇如何處理 {pages}。"
      },
      "outside": {
        "title": "這些規則會向外傳送資料",
        "bodyUpdate": "新規則到達時為關閉且空白。已在這裡的規則保留其位址。",
        "body": "它們到達時為關閉且空白。管理自動化的人可以開啟它們。",
        "webhook": "傳送到網址 · 位址留空",
        "address": "寄信到固定位址 · 位址留空",
        "outbound": "透過寫入的內容或連結向外傳送 · 請先檢查",
        "off": "關閉"
      },
      "instance": {
        "title": "外觀與語言",
        "tick": "同時套用外觀與語言",
        "locked": "請讓管理設定的人來套用這一部分。",
        "what": "包含內容",
        "languagesOn": "開啟的語言：{languages}",
        "languagesOff": "關閉的語言：{languages}",
        "wording": "{count, plural, other {# 處修改過的文字}}",
        "emails": "修改過的系統郵件：{count}",
        "left": "此處未採用：",
        "caption": "密碼、金鑰和郵件伺服器設定從不在檔案中。你可以在應用程式頁面復原這一部分。",
        "hideChanges": "隱藏變更",
        "showChanges": "顯示變更",
        "noLinks": "它沒有連結，因此隨這一部分一起套用。",
        "links": "此郵件中的連結指向：",
        "carries": "指向 {host} 的連結帶有 {names}，在寄出郵件時填入。",
        "subject": "主旨：{from} → {to}",
        "blocks": "區塊：新增 {added} · 移除 {removed} · 修改 {changed}",
        "preheader": "預覽文字已修改",
        "footer": "頁尾已修改"
      },
      "screens": {
        "title": "畫面",
        "lead": "此應用程式有自己的畫面。",
        "body": "它們以開啟者的權限執行。只有在你信任儲存它的人時才安裝。"
      },
      "after": {
        "webhook": "規則 {item} 的網址",
        "address": "規則 {item} 寄信給誰",
        "document": "規則 {item} 產生的文件",
        "delivery": "文件 {item} 寄到哪裡",
        "paymentKey": "付款服務 {item} 的金鑰",
        "bankAccount": "{item} 的銀行帳戶",
        "recipients": "{count, plural, =1 {誰接收排程報表 {item}} other {誰接收這 # 份排程報表}}",
        "sender": "{count, plural, =1 {郵件 {item} 的寄件位址} other {# 個郵件範本的寄件位址}}",
        "systemGrant": "角色 {item} 的主控台權限",
        "outbound": "規則 {item} 向外傳送的內容",
        "title": "安裝之後",
        "note": "這些會一直留在應用程式頁面，直到完成。",
        "paymentsSwitch": "付款：關閉。想讓客戶在此應用程式中付款時，請在「付款」中開啟。"
      },
      "title": "安裝前檢查",
      "intro": "{app} 將裝入 {database}。按下「安裝」之前不會有任何變更。",
      "docsLink": "檢查會核對哪些內容"
    },
    "refusal": {
      "back": "返回",
      "older": {
        "copy": "{database} 已有 {version}",
        "title": "較舊的檔案",
        "body": "{copies}。此檔案是較舊的 {version}。"
      },
      "lineage": {
        "title": "同一鍵名的另一個應用程式",
        "body": "此伺服器在 {database} 上已有另一個 {key}。請用另一個鍵名儲存這個。"
      },
      "newer": {
        "title": "需要更新版本的 Adminium",
        "body": "此檔案需要 Adminium {needed} 或更新版本。此伺服器執行的是 {running}。"
      },
      "savedHere": {
        "title": "從此資料庫儲存",
        "body": "此檔案是從此伺服器上的 {database} 儲存的。裝回那裡會讓每個自動化執行兩次。請選擇另一個資料庫，或在測試伺服器上試用。"
      },
      "everywhere": {
        "title": "每個資料庫都已安裝",
        "body": "{app} {version} 已安裝在這裡的每個資料庫上。"
      },
      "docsLink": "檔案為何被拒絕"
    },
    "route": {
      "update": {
        "button": "更新每一份（{databases}）",
        "rest": "更新其餘的（{databases}）",
        "also": "也安裝到另一個資料庫",
        "title": "將 {app} 更新至 {version}",
        "body": "此檔案比此伺服器上的每一份都新。每一份都執行同一版本，因此每一份都會更新，並各自檢查。",
        "updated": "已更新",
        "waiting": "尚未更新",
        "done": "每個資料庫上的 {app} 都已是 {version}。"
      },
      "another": {
        "button": "安裝到另一個資料庫",
        "title": "將 {app} 安裝到另一個資料庫",
        "body": "{app} {version} 已安裝在 {databases} 上。每個資料庫都可以有自己的一份。"
      }
    }
  },
  "hub": {
    "action": {
      "delete": "刪除",
      "pause": "暫停",
      "pausedHint": "此連線已暫停 — 恢復後才能存取資料庫。",
      "regional": "區域設定",
      "reintrospect": "重新內省",
      "reintrospectFile": "結構檔案來源沒有線上資料庫——請改為重新上傳檔案。",
      "remap": "重新對應結構",
      "rename": "重新命名",
      "resume": "恢復",
      "test": "測試",
      "saveAsApp": "另存為應用程式",
      "changeOwnDatabase": "在你的帳戶中變更"
    },
    "card": {
      "lastIntrospected": "上次內省",
      "latency": "延遲",
      "latencyMs": "{latency, number} 毫秒",
      "never": "從未",
      "pages": "頁面",
      "paused": "Adminium 不會連線至此資料庫。恢復後，其頁面會重新載入資料。",
      "pausedSince": "已於{when}暫停 — Adminium 不會連線至此資料庫。恢復後，其頁面會重新載入資料。",
      "readOnly": "唯讀",
      "tables": "資料表",
      "timezone": "時區",
      "timezoneGuessed": "來自此伺服器",
      "timezoneNone": "未設定——日期以 {zone} 顯示，即此伺服器的時區"
    },
    "connectNew": "新增連線",
    "delete": {
      "body": "此操作會刪除「{name}」及其產生的頁面。您的資料庫本身不會被更動。",
      "cancel": "取消",
      "close": "關閉",
      "confirm": "刪除連線",
      "failed": "無法刪除連線，請再試一次。",
      "prompt": "輸入 {name} 以確認",
      "success": "已刪除連線「{name}」",
      "title": "刪除連線",
      "forbidden": "您的角色不包含管理連線的權限，因此未刪除此連線。",
      "liveKeys": {
        "body": "以這些金鑰建置的頁面將無法繼續運作。請先在「公開 API」頁面撤銷它們，然後再刪除此連線。",
        "title": "仍有可發布金鑰在使用此連線"
      }
    },
    "empty": {
      "body": "連接資料庫後，Adminium 會根據其結構產生您的管理面板。",
      "cta": "連接資料庫",
      "title": "尚無資料來源"
    },
    "hostedApps": "託管應用程式",
    "introspect": {
      "failed": "內省失敗，請再試一次。",
      "masksProposed": "{count, plural, other {建議對 # 個欄位進行遮罩}}——請在重新對應編輯器中檢視。",
      "noChanges": "結構沒有變更——未建立新快照。",
      "updated": "已重新內省結構"
    },
    "pause": {
      "body": "Adminium 將不再開啟到「{name}」的任何連線。在你恢復之前，{pages, plural, other {它的 # 個頁面}}、排程報表與託管應用程式都會停止載入資料。",
      "confirm": "暫停連線",
      "keeps": "不會刪除任何內容 — 連線、它的結構和{pages, plural, other {它的 # 個頁面}}都會保留，一鍵即可恢復。",
      "pauseFailed": "無法暫停該連線。請重試。",
      "pausedToast": "已暫停連線「{name}」",
      "resumeFailed": "無法恢復該連線。請重試。",
      "resumedToast": "已恢復連線「{name}」",
      "title": "暫停此連線？"
    },
    "regional": {
      "currency": "貨幣",
      "currencyHelper": "用於格式化金額。選填——未設定僅影響格式。",
      "currencyPlaceholder": "ISO-4217 代碼",
      "failed": "無法儲存區域設定",
      "guessedBody": "Adminium 從其執行所在的機器取得該時區，並非有人在此選擇。儲存即可確認，或選擇該商家實際所在的時區。",
      "guessedTitle": "此時區來自伺服器",
      "intro": "這些設定描述該資料庫所屬的業務，而非閱讀者本人。由 Adminium 提供服務的應用程式會從這裡讀取。",
      "noMatch": "沒有相符的時區",
      "noMatchCurrency": "沒有相符的貨幣",
      "notSet": "未設定",
      "save": "儲存",
      "saved": "區域設定已更新",
      "timezone": "時區",
      "timezoneHelper": "日期和時間以此時區顯示。若未設定，由 Adminium 代管的應用會退回 UTC，並在畫面上說明。",
      "timezonePlaceholder": "地區/城市",
      "title": "區域設定"
    },
    "rename": {
      "failed": "無法重新命名該連線",
      "helper": "該資料庫在整個 Adminium 中的顯示名稱——卡片、其頁面上方的側邊欄群組，以及每個提供它的選擇器。資料庫本身不會被重新命名。",
      "label": "名稱",
      "save": "重新命名",
      "saved": "連線已重新命名",
      "title": "重新命名連線"
    },
    "stats": {
      "connections": "連線",
      "healthy": "正常",
      "pages": "已產生的頁面",
      "tables": "已包含的資料表"
    },
    "status": {
      "connected": "已連線",
      "error": "錯誤",
      "paused": "已暫停",
      "testing": "測試中…",
      "unconfigured": "草稿"
    },
    "subtitle": "{total, plural, other {# 個連線中 {healthy, number} 個}}狀態正常",
    "subtitlePaused": "{total, plural, other {# 個連線中 {healthy, number} 個}}狀態正常 · {paused, number} 個已暫停",
    "test": {
      "failed": "連線測試失敗",
      "ok": "連線正常 · {latency, number} 毫秒"
    },
    "title": "資料連線",
    "workspaces": {
      "title": "工作區",
      "subtitle": "服務同一家企業的資料庫共用一個選單。一個資料庫可以屬於多個工作區。",
      "new": {
        "title": "新增工作區",
        "name": "名稱",
        "nameHint": "其圖塊顯示名稱的首字母。",
        "databases": "要放入的資料庫",
        "tables": "{engine} · {count, plural, other {# 張資料表}}",
        "first": "從現在起，所有人的選單都依工作區分組。不屬於任何工作區的資料庫顯示在「其他資料庫」下。",
        "create": "建立工作區"
      },
      "error": {
        "nameRequired": "請為工作區命名。",
        "nameLong": "名稱不能超過 80 個字元。",
        "nameTaken": "已有工作區使用此名稱。",
        "noDatabase": "請至少勾選一個資料庫。",
        "saveFailed": "無法儲存工作區，請重試。",
        "deleteFailed": "無法刪除工作區，請重試。"
      },
      "created": "已建立工作區「{name}」",
      "deleted": "已刪除工作區「{name}」",
      "rename": {
        "title": "重新命名工作區",
        "save": "重新命名"
      },
      "delete": {
        "title": "刪除 {name}？",
        "body": "其資料庫會保留，只是離開此工作區。",
        "last": "這是最後一個工作區：所有人的選單將恢復為一個清單。",
        "confirm": "刪除"
      },
      "connection": {
        "title": "{name} 的工作區",
        "newInline": "新增工作區…",
        "note": "它的頁面和應用程式會顯示在你勾選的每個工作區中。任何人的存取權限都不變。",
        "saved": "工作區已儲存",
        "action": "工作區…"
      },
      "reorderFailed": "無法儲存順序，請重試。",
      "moved": "{name} 已移到第 {position} 位，共 {total} 位。",
      "move": "移動 {name}。拖曳或使用方向鍵。",
      "otherLock": "始終排在最後，無法重新命名或刪除。",
      "sender": "寄件者",
      "empty": {
        "title": "尚無工作區",
        "body": "在建立工作區之前，所有人的選單會把所有資料庫的頁面列在一起。"
      },
      "youAreIn": "你目前所在的工作區",
      "tickNone": "不勾選任何項目，即放入「其他資料庫」。",
      "docsLink": "工作區如何運作"
    }
  },
  "intent": {
    "analytics": {
      "description": "儀表板、圖表與唯讀網格。沒有表單、沒有寫入——所有角色上限為檢視者。",
      "title": "唯讀分析"
    },
    "crud": {
      "description": "每個資料表一個編輯頁面，外加搜尋與匯入/匯出——極簡首頁，沒有儀表板。",
      "title": "CRUD 資料表"
    },
    "fullAdmin": {
      "description": "儀表板、CRUD 頁面、搜尋、匯入與匯出——你的結構描述支援的一切。",
      "title": "完整管理面板"
    },
    "subtitle": "意圖決定會產生哪些頁面。之後可以變更——變更會提議重新產生，絕不會靜默改寫。",
    "support": {
      "description": "優先產生佇列、工單與客戶詳情頁面。預設關閉刪除。（佇列範本將於 M7 推出——v1 頁面集與完整管理面板相同。）",
      "title": "客服主控台"
    },
    "title": "你需要什麼？",
    "trust": "我們只讀取你的結構描述——設定期間絕不讀取列資料。",
    "blank": {
      "description": "不產生任何內容。連接資料庫後，逐一建構你想要的頁面。",
      "title": "空白畫布"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "下方已接受的建議為唯讀。",
        "title": "此執行已套用"
      },
      "apply": {
        "confirm": "套用變更",
        "empty": "未選擇任何要套用的內容。",
        "subtitle": "這些變更將在單一交易中寫入，並可復原。",
        "title": "套用 {n} 項建議"
      },
      "applyFailed": "沒有任何變更被套用",
      "applyUnknown": "伺服器沒有說明原因。",
      "bulk": {
        "acceptAll": "接受所有 ≥ {pct}%",
        "clear": "清除選取",
        "thresholdAria": "「全部接受」的信心度門檻",
        "thresholdLabel": "信心度門檻"
      },
      "cat": {
        "copy": "微文案",
        "dashboard": "儀表板",
        "enum": "列舉",
        "group": "導覽群組",
        "key": "鍵欄位",
        "label": "標籤",
        "pii": "個人資料",
        "relation": "關聯",
        "template": "頁面範本",
        "widget": "小工具"
      },
      "empty": {
        "body": "此執行未產生可審查的建議。",
        "title": "無建議"
      },
      "error": {
        "title": "無法載入此執行"
      },
      "footer": {
        "apply": "套用 {n} 項已接受的建議",
        "count": "已選擇 {n} 項建議",
        "failed": "套用失敗"
      },
      "group": {
        "dashboards": "儀表板與小工具",
        "enums": "列舉語意",
        "icons": "圖示",
        "keys": "鍵欄位",
        "labels": "標籤與翻譯",
        "microcopy": "微文案",
        "navigation": "導覽與領域",
        "pii": "個人資料與遮罩",
        "relations": "關聯",
        "templates": "頁面範本"
      },
      "header": {
        "agree": "{n} 項一致",
        "byo": "自帶",
        "conflict": "{n} 項衝突",
        "countsAria": "建議數量",
        "model": "模型",
        "new": "{n} 項新增",
        "pathByo": "複製貼上",
        "pathDirect": "直接 API",
        "rejects": "{n} 項拒絕",
        "snapshot": "快照",
        "title": "審查 AI 建議"
      },
      "notReady": {
        "body": "執行必須先通過驗證，才能審查其建議。請先產生或貼上回應。",
        "title": "此執行尚無可審查的建議"
      },
      "row": {
        "acceptAria": "接受 {target} 的{noun}建議",
        "confidenceAria": "信心度 {pct}%",
        "hideTranslations": "隱藏翻譯",
        "keptEdited": "已保留——由您編輯",
        "noAi": "無 AI 建議",
        "rejectsCallout": "AI 拒絕了某項啟發式決策——接受前請確認。",
        "showTranslations": "顯示翻譯"
      },
      "section": {
        "acceptedCount": "已接受 {n} 項",
        "selectAllAria": "全選 {group}"
      },
      "status": {
        "agree": "一致",
        "conflict": "衝突",
        "heuristicOnly": "僅啟發式",
        "locked": "已鎖定",
        "new": "新增",
        "rejects": "拒絕啟發式"
      },
      "toast": {
        "applied": "已套用 {n} 項建議",
        "appliedPartial": "已套用 {n} 項建議（部分已略過）",
        "applyFailed": "無法套用建議",
        "undoFailed": "無法復原此變更"
      },
      "value": {
        "absent": "無",
        "dash": "—",
        "description": "描述",
        "display": "顯示",
        "enumCategory": "分類",
        "enumWorkflow": "工作流程",
        "guidance": "空狀態提示",
        "headline": "空狀態標題",
        "key": "鍵",
        "label": "標籤",
        "none": "無值",
        "notPii": "非個人資料",
        "rank": "排名 {n}",
        "span": "跨距 {n}",
        "subtitle": "頁面副標題",
        "tableCount": "{n} 張資料表",
        "widgetCount": "{n} 個小工具"
      }
    }
  },
  "meta": {
    "checking": "正在檢查 Adminium 存放自身資料表的位置…",
    "keep": {
      "description": "Adminium 目前存放自身資料表的位置。不會搬移任何內容，也不會寫入你的資料庫。",
      "title": "保留在這台機器上的檔案中"
    },
    "move": {
      "copying": "正在搬移 Adminium 的資料表…",
      "copyingBody": "正在將每張 adminium_ 資料表複製到新資料庫。您的來源資料不會被更動，且必須通過驗證後才會切換。",
      "failed": "無法搬移 Adminium 的資料表——請重試。",
      "restarting": "正在重新啟動…",
      "restartingBody": "複製已完成。Adminium 正在新資料庫上重新啟動——本頁面將在數秒後自動繼續。",
      "timeout": "Adminium 已搬移資料表，但尚未恢復。您的資料已安全存放於新資料庫——請稍後重新載入本頁面。",
      "title": "正在搬移 Adminium 的資料表"
    },
    "sameDb": {
      "description": "adminium_* 資料表會建立在你的來源資料表旁。這是最簡單的設定——需要具有寫入與 CREATE TABLE 權限的角色。",
      "disabledFile": "結構描述檔案沒有即時資料庫——請為 Adminium 自身的資料表選擇獨立的資料庫。",
      "disabledNoDdl": "該角色無法執行 DDL——Adminium 遷移需要 CREATE TABLE 權限。請為 Adminium 自身的資料表選擇獨立的資料庫。",
      "disabledReadOnly": "你的角色為唯讀——Adminium 絕不會寫入此資料庫。請為 Adminium 自身的資料表選擇獨立的資料庫。",
      "title": "同一資料庫"
    },
    "separate": {
      "description": "Adminium 會將其資料表保存在另一個資料庫中。你的來源保持不變——唯讀來源必須如此。",
      "dsn": "中繼資料庫連線字串",
      "errorTitle": "中繼資料存放區不相容",
      "helper": "需要寫入與 DDL 權限——Adminium 會在那裡執行自己的遷移。",
      "insufficient": "該角色無法承載中繼資料存放區——Adminium 在那裡需要寫入與 CREATE TABLE 權限。",
      "ok": "相容——寫入 ✓ · DDL ✓",
      "test": "測試連線",
      "title": "獨立的資料庫"
    },
    "settled": {
      "body": "Adminium 的自身資料表保留在目前位置，此步驟不會搬移它們。這裡沒有需要選擇的內容。"
    },
    "subtitle": "頁面、角色、稽核記錄與設定存放在以 adminium_ 為前綴的資料表中——絕不混入你的資料。",
    "testFailed": "連線失敗。",
    "title": "Adminium 應將自己的資料表放在哪裡？",
    "v1Note": {
      "body": "此伺服器已將自有資料表保存在設定好的資料庫中，本步驟不會搬移它們。它只驗證您的選擇是否與此連線相容——伺服器會獨立執行相同規則（409 META_PLACEMENT_INVALID）。",
      "title": "關於此安裝"
    },
    "willMove": {
      "body": "Adminium 目前使用內建的 SQLite 儲存區。按「繼續」會將該儲存區複製到您選擇的資料庫並在其上重新啟動——帳號、頁面與設定都會一併搬移，您將保持登入狀態。",
      "title": "此步驟將搬移 Adminium 的資料表"
    }
  },
  "pages": {
    "action": {
      "delete": "刪除頁面",
      "duplicate": "建立複本",
      "edit": "編輯頁面",
      "hide": "在側邊欄中隱藏",
      "show": "在側邊欄中顯示"
    },
    "attachments": {
      "accept": "接受的檔案類型",
      "acceptHint": "一個都不選，即接受此伺服器允許的一切。這裡的選擇只會縮小那份清單，永遠不會擴大。",
      "column": {
        "adoptHint": "此資料表已有該欄位，因此不會建立——將直接使用它。",
        "bound": "檔案存放在此資料表的 {column} 欄位中。",
        "boundHint": "之後關閉此項會解除此頁面的綁定。該欄及其中的檔案保持不變。",
        "confirm": "執行",
        "create": "建立欄位",
        "createHint": "Adminium 會為此資料表新增一個文字欄位。執行前你會看到確切的敘述句。",
        "createdHint": "欄位已建立。儲存此頁面即可完成連接。",
        "failed": "操作未成功",
        "invalid": "欄位名稱必須以字母開頭，且只能包含小寫字母、數字與底線。",
        "label": "存放檔案的欄位",
        "required": "請為欄位命名。",
        "tooLong": "該名稱對欄位而言太長了。",
        "use": "使用此欄位",
        "wrongType": "此資料表已有同名欄位，且無法存放檔案參照。請換一個名稱。"
      },
      "destination": "檔案存放的位置",
      "destinationDefault": "預設目的地",
      "destinationHint": "除非此資料表的檔案該放在別處，否則保持預設即可。",
      "destinationIsDefault": "{name}（預設）",
      "destinationLocal": "本伺服器的磁碟",
      "enable": "讓每筆記錄保存一組檔案",
      "enableHint": "檔案在 Adminium 這一側建立關聯，因此此資料表不需要新增欄位——唯讀連線可用，你不想更動的資料表也可用。",
      "enableHintColumn": "檔案存放在此資料表的一個欄位中，因此會同時出現在「新增」和「編輯」對話方塊以及每筆記錄上。",
      "enableHintSidecar": "檔案改為在 Adminium 這一側關聯。它們出現在每筆記錄的頁面上，而不是「新增」對話方塊中。",
      "maxBytes": "最大檔案（MB）",
      "maxBytesHint": "留空即遵循伺服器的上限。在此填數字只會把它調得更低。",
      "maxCount": "每筆記錄最多檔案數",
      "maxCountHint": "留空即接受一筆記錄所需的任意數量。",
      "sidecar": {
        "noPrivilege": "此連線的角色無法變更資料表，因此 Adminium 無法為它新增欄位。",
        "readOnlyIntent": "此連線設定為唯讀分析，因此 Adminium 無法為它新增欄位。",
        "readOnlyRole": "此連線使用唯讀角色登入，因此 Adminium 無法為它新增欄位。",
        "schemaFile": "此連線由結構描述檔建立，因此 Adminium 無法為它新增欄位。"
      },
      "type": {
        "office": "Office 文件",
        "text": "純文字"
      },
      "pictureHint": "如需項目自己的圖片，請在「欄位」中將某一欄設為「圖片」。"
    },
    "columns": {
      "addFromLinked": "來自連結資料表",
      "addFromTable": "來自 {table}",
      "addLinkedFrom": "連結到此資料表的資料表",
      "addLinkedFromHelp": "統計指向每筆記錄的列數，或將其中一個數字相加。",
      "addLinkedHelp": "顯示連結欄位所指向資料表中的值。",
      "addNoMatches": "沒有符合「{query}」的欄位。",
      "addOpen": "新增欄位",
      "addSearch": "搜尋欄位…",
      "addTitle": "新增欄位",
      "addVia": "透過 {column}",
      "avatar": "首字母",
      "avatarToggle": "在 {name} 旁顯示首字母",
      "countBadge": "計數",
      "dragHandle": "調整 {name} 的順序",
      "empty": "尚無欄位——請在下方新增。",
      "file": {
        "acceptHelp": "所有類型都不勾選，即接受此伺服器所接受的一切。選擇類型只會縮小那份清單——欄位永遠無法接受伺服器拒絕的類型。",
        "acceptLabel": "接受的類型",
        "badge": "檔案",
        "destinationDefault": "預設目的地",
        "destinationHelp": "透過此欄位上傳的位元組存放在哪裡。",
        "destinationLabel": "目的地",
        "inlineHelp": "只有圖片會畫在儲存格中。無論這裡怎麼設定，其餘一律維持為標籤，顯示檔名與大小。",
        "inlineLabel": "在表格中顯示",
        "maxCountHelp": "留空則接受記錄所需的任意數量。",
        "maxCountLabel": "每筆記錄最多檔案數",
        "maxCountToggle": "{name} 最多可存放的檔案數",
        "maxHelp": "留空即採用伺服器的上限。欄位只能要求更小的值。",
        "maxLabel": "最大檔案（MB）",
        "maxToggle": "{name} 接受的最大檔案，單位為 MB",
        "multipleHelp": "該欄位儲存檔案清單而不是單一檔案。現有的單一值仍然有效——會被讀作只有一項的清單。",
        "multipleLabel": "存放多個檔案",
        "ref": {
          "id": "Adminium 的檔案 ID",
          "key": "目的地中的鍵值",
          "url": "檔案的連結"
        },
        "refHelp": "上傳檔案時寫入此欄位的內容。已經存好的值仍然可用——這只會改變下一個。",
        "refLabel": "儲存的值",
        "refTooNarrow": "此欄位太短，放不下該值。請改選它容得下的值，或在資料庫中加寬此欄位。",
        "refWidth": "{shape}——需要 {needs} 個字元，此欄位只容納 {holds}",
        "switch": "檔案",
        "switchToggle": "{name} 存放檔案",
        "type": {
          "3mf": "3MF 3D 模型",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "GLB 3D 模型",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "MP3 音訊",
          "mp4": "MP4 影片",
          "office": "Office 文件",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "STL 3D 模型",
          "svg": "SVG",
          "text": "純文字",
          "wav": "WAV 音訊",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "WOFF2 字型",
          "zip": "ZIP"
        },
        "acceptPictures": "僅限圖片。取消勾選此欄應拒絕的類型。"
      },
      "fold": {
        "avg": "平均值",
        "max": "最大值",
        "min": "最小值",
        "sum": "加總"
      },
      "foldAdd": "新增",
      "foldLabel": "彙總",
      "followColumn": "跟隨 {name}",
      "header": "{name} 的欄位標題",
      "help": "拖曳以重新排序欄位、重新命名欄位標題，並選擇哪些欄位顯示在表格中。",
      "lookupBack": "返回",
      "lookupBadge": "關聯",
      "lookupBroken": "該關聯已無法解析",
      "lookupBrokenBody": "瀏覽期間結構已變更。請重新開始關聯。",
      "lookupBrowse": "選擇要從 {table} 顯示的內容",
      "mask": "遮蔽",
      "maskHelp": "遮蔽會把數值藏在顯示按鈕之後，供有權檢視的人點開。資料是否離開資料庫，由連線設定決定，不在這裡。",
      "maskToggle": "將 {name} 隱藏在顯示按鈕之後",
      "masked": "已遮蔽",
      "none": {
        "body": "產生頁面時會從資料表讀取欄位。請將此頁面繫結至資料表後重新產生。",
        "title": "此頁面尚無欄位"
      },
      "pk": "主鍵",
      "remove": "移除 {name}",
      "schemaUnavailable": "無法列出資料庫的欄位，因此這裡無法重新加入欄位。",
      "shown": "顯示",
      "toggle": "在表格中顯示 {name}",
      "avatarPicture": {
        "name": "名稱旁的圖片",
        "it": "旁邊的圖片",
        "toggle": "在 {column} 旁顯示該列的圖片，或其首字母",
        "none": "還沒有欄位存放圖片，因此顯示首字母。",
        "from": "圖片來自"
      },
      "holds": {
        "label": "存放",
        "name": "{name} 存放的內容",
        "text": "文字",
        "picture": "圖片",
        "file": "檔案",
        "app": "此欄由 {app} 應用程式設定：存放不超過 {size} 的{kind, select, picture {圖片} other {檔案}}。無法在此變更。",
        "appUnnamed": "此欄由一個應用程式設定：存放不超過 {size} 的{kind, select, picture {圖片} other {檔案}}。無法在此變更。",
        "toText": "已儲存的值會保留在欄中，表單會以文字顯示它們。",
        "hint": "此欄似乎存放圖片連結。將其設為「圖片」即可在此上傳或選擇圖片。已有的連結會保留。"
      }
    },
    "create": {
      "failed": "無法建立頁面",
      "submit": "建立頁面",
      "subtitle": "選擇此頁面顯示什麼以及外觀如何。預覽會跟隨您的選擇。",
      "title": "新增頁面"
    },
    "createButton": "新增頁面",
    "delete": {
      "body": "此操作無法復原。此頁面上所有已儲存的檢視與個人版面配置將對所有人刪除。",
      "bodyGenerated": "此頁面由結構描述產生，下次重新產生時會再次出現。已儲存的檢視與個人版面配置將對所有人刪除。",
      "confirm": "刪除頁面",
      "prompt": "輸入 {slug} 以確認",
      "title": "確定要刪除此頁面嗎？",
      "failed": "未刪除該頁面"
    },
    "derived": {
      "add": "新增欄位",
      "atLeast": "至少為",
      "cancel": "取消",
      "emptyBody": "請先在「欄位」卡片中彙總一個關聯表——這裡的規則以那些數字為基礎。",
      "emptyTitle": "尚無計算數字",
      "fieldBadge": "計算值",
      "foldBadge": "彙總",
      "help": "根據上方的彙總與本筆記錄自身的欄位計算數字。它們在頁面載入時計算，無法排序。",
      "label": "欄位標題",
      "minus": "減",
      "numberHelp": "數字為普通小數——500 或 12.50，不能寫成 1,000 或 5e3。",
      "operandA": "數字",
      "operandB": "數字",
      "operator": "運算子",
      "otherwise": "否則",
      "percentOf": "來自本筆記錄的百分比",
      "plus": "加",
      "preset": {
        "combine": "兩個數字相加或相減",
        "percent": "某個數字的百分比",
        "rule": "帶門檻的規則"
      },
      "previewHelp": "範例值，由頁面所用的同一段程式碼計算。",
      "previewTitle": "預覽",
      "remove": "移除 {name}",
      "thenShow": "則顯示"
    },
    "duplicate": {
      "failed": "無法建立複本",
      "submit": "建立複本",
      "title": "建立頁面複本"
    },
    "editor": {
      "appearance": "外觀",
      "attachments": "每筆記錄的檔案",
      "columns": "欄位",
      "contentInvalid": "無法讀取此頁面的設定",
      "contentInvalidBody": "設定由較新的版本寫入，或已損毀。請重新產生或刪除此頁面。",
      "contentUnavailable": "無法載入頁面內容",
      "contentUnavailableBody": "上方的設定仍可儲存。",
      "data": "資料",
      "derived": "衍生數字",
      "details": "詳細資訊",
      "generated": {
        "body": "重新產生時會保留您的修改：頁面會標記為已編輯並原樣保留。但刪除只在下次產生前有效，屆時頁面會重新建立。",
        "title": "此頁面依您的結構描述產生"
      },
      "itemsPending": "請先儲存上方的變更——頁面內容將依新的範本與資料表重建。",
      "missing": "此頁面已不存在",
      "missingBody": "它可能已被刪除，或被某次重新產生移除。",
      "notBindable": "此範本不繫結單一資料表",
      "notBindableBody": "它的內容由小工具逐一組成。開啟頁面並點選「編輯」即可加入。",
      "openPage": "開啟頁面",
      "recompose": "此頁面將重新建立",
      "recomposeBody": "儲存後會依上方的範本與資料表用全新版面配置取代頁面內容。此頁面上的欄位調整與小工具變更將會遺失。",
      "save": "儲存變更",
      "saveFailed": "無法儲存變更",
      "schemaFailed": "無法列出資料表",
      "schemaFailedBody": "此連線可能尚未分析。請在「工作室 → 資料連線」中執行結構分析。",
      "title": "編輯頁面"
    },
    "empty": {
      "body": "連線資料庫即可自動產生頁面，也可以手動建立一個。",
      "title": "尚無頁面"
    },
    "field": {
      "connection": "資料來源",
      "connectionNone": "無",
      "group": "側邊欄群組",
      "groupHint": "頁面出現在側邊欄的哪個區塊。",
      "icon": "圖示",
      "iconHint": "顯示在側邊欄中頁面名稱的旁邊。",
      "iconPick": "選擇頁面圖示",
      "newRowLabel": "新增按鈕",
      "newRowLabelHint": "新增記錄的按鈕上顯示的文字。留空則使用預設文字，預設文字已翻譯。",
      "padding": "頁面內距",
      "slug": "頁面網址",
      "slugHint": "僅限小寫字母、數字與連字號。只需填寫最後一段，其餘部分會自動補上。",
      "slugTaken": "已有其他頁面使用此網址。",
      "slugWarning": "變更網址會使指向此頁面的現有連結與書籤失效。",
      "table": "資料表",
      "tableChoose": "選擇資料表…",
      "tableCreateHint": "此頁面讀取的資料表。",
      "tableNeedsConnection": "請先選擇資料來源。",
      "tableNoConnection": "請先連接資料庫，此頁面由其中一個資料表建構。",
      "tableNone": "未繫結",
      "template": "範本",
      "templateHint": "決定頁面可以承載哪些內容，之後可以變更。",
      "title": "標題",
      "titleHint": "顯示在側邊欄與頁面標題列中。",
      "visible": "在側邊欄中顯示",
      "visibleHint": "隱藏的頁面仍可透過網址存取，只要對方有連結。",
      "width": "內容寬度",
      "widthHint": "在大螢幕上，頁面內容欄最多可以有多寬。",
      "groupApp": "在所屬應用程式的專屬區段中"
    },
    "filters": {
      "add": "新增篩選",
      "control": "{column} 的控制項",
      "down": "下移 {column}",
      "empty": "此頁面沒有篩選。在下方新增一個。",
      "full": "一個頁面最多顯示 {max} 個篩選。",
      "name": "{column} 的名稱",
      "remove": "移除 {column} 篩選",
      "reset": "回到建議的篩選",
      "subtitle": "工具列可以對此資料表提出的問題。未變更時，它會跟隨資料表。",
      "title": "篩選",
      "up": "上移 {column}"
    },
    "fit": {
      "alternatives": {
        "title": "使用一個已經適用的資料表",
        "help": "不會寫入任何內容到你的資料庫——只是讓頁面指向一個已具備所需內容的資料表。",
        "use": "使用此資料表"
      },
      "checkFailed": "Adminium 無法檢查此資料表",
      "checkFailedBody": "你仍然可以建立該頁面。如果資料表不適用，建立時會告知你。",
      "columns": {
        "title": "為此資料表補上缺少的內容",
        "help": "Adminium 會向你的資料表新增這些欄位。在執行之前你會看到確切的語句，而且不會刪除任何內容。",
        "review": "查看變更",
        "confirm": "執行",
        "failed": "操作未成功",
        "partial": "此頁面所需的其中一項無法為你新增，因此之後仍會不完整。",
        "cannot": "這一項 Adminium 無法為你新增",
        "cannotBody": "此頁面需要指向另一個資料表的關聯，需要在 Studio → 結構 中設定。",
        "halfDone": "欄位已新增，但 Adminium 無法記錄它們的含意",
        "halfDoneBody": "無需重新執行——這些欄位已存在。請在 Studio → 結構 中設定它們的含意，或請管理員代為設定。"
      },
      "needs": "要建立此頁面，資料表還需要：",
      "noDdl": "Adminium 無法為你修改此資料表",
      "role": {
        "eventDate": "每一列一個日期",
        "title": "一個做為每列標題的文字欄",
        "status": "一個狀態欄，其值代表工作流程階段",
        "personFk": "指向人員資料表的關聯",
        "shiftType": "一個說明每列屬於哪種班別的欄位"
      },
      "slotOnly": "此資料表中沒有內容可以填入「{slot}」區域。",
      "tag": {
        "title": "使用你已有的欄位",
        "help": "這只會記錄該欄位的含意。你的資料庫不會被更動，並且可以在 Studio → 結構 中還原。",
        "action": "使用此欄位",
        "failed": "無法標記該欄位"
      },
      "title": "此資料表尚無法支撐這個頁面",
      "table": {
        "title": "為此頁面新建一個資料表",
        "help": "Adminium 會建立一個包含此頁面所需全部內容的資料表。執行任何操作前，您都會看到確切的陳述式，且不會變動您的其他資料表。",
        "open": "或為此頁面新建一個資料表",
        "name": "資料表名稱",
        "nameTaken": "已有同名的資料表。",
        "nameInvalid": "請使用小寫字母、數字和底線，並以字母開頭。",
        "people": "將每一列指派給以下資料表中的人員",
        "peopleNew": "一個新的人員資料表",
        "peopleCreated": "也會建立「{table}」，一個記錄列所指派人員的小型資料表。",
        "noCompose": "使用此名稱的資料表無法用於此頁面。請換一個名稱。",
        "confirm": "建立資料表",
        "noDdl": "Adminium 無法在此建立資料表",
        "halfDone": "資料表已建立，但 Adminium 無法記錄其欄位的含義",
        "halfDoneBody": "無需再次執行——資料表已存在。請在 Studio → 結構描述 中設定其欄位的含義，或請管理員設定。",
        "notReread": "資料表已建立，但 Adminium 暫時無法重新讀取它",
        "notRereadBody": "無需再次執行。請在 Studio → 資料連線 中重新整理結構描述，然後在此選擇新資料表。"
      },
      "related": {
        "title": "使用關聯資料表的日期",
        "help": "不會寫入任何內容到您的資料庫。頁面建立在與此資料表關聯的資料表上，每個項目顯示此資料表中的名稱。",
        "reason": "日期來自「{date}」，每項以「{title}」為標題（透過「{via}」）",
        "chosen": "建立在 {table} 上，每個項目以 {from} 的「{title}」為標題",
        "undo": "返回 {table}"
      }
    },
    "form": {
      "addLines": "{label}（明細列）",
      "dialog": {
        "cta": "按鈕",
        "ctaIcon": "按鈕圖示",
        "iconDefault": "預設",
        "subtitle": "副標題",
        "title": "對話方塊標題",
        "titleHelp": "留空則使用自動產生的文字。"
      },
      "field": {
        "availability": "已被占用的條件",
        "availabilityAny": "任一列占用該時間",
        "availabilityHelp": "另一列占用了同一時間。選擇一個欄位可縮小到某個房間、某人或某台機器。不選則不顯示任何占用。",
        "availabilityOff": "不檢查",
        "control": "控制項",
        "down": "將 {name} 下移",
        "drag": "重新排序 {name}",
        "help": "說明文字",
        "initial": "初始值",
        "initialHelp": "新增記錄時的初始內容。編輯時不會套用。",
        "initialLiteral": "固定值",
        "initialNone": "無",
        "initialNow": "目前日期與時間",
        "initialToday": "今天",
        "initialUser": "目前登入的人",
        "initialValue": "該值",
        "label": "標籤",
        "placeholder": "提示文字",
        "recap": "摘要",
        "recapHelp": "一個摘要方塊。目前其文案在頁面的 JSON 中編輯。",
        "remove": "移除 {name}",
        "required": "必須填寫",
        "requiredHelp": "缺少此值時表單不會儲存。資料庫本身的要求在「結構」中設定。",
        "ruleChecks": "另有額外檢查",
        "ruleDatabase": "由資料庫填寫",
        "ruleFilled": "由 Adminium 填寫",
        "ruleList": "僅接受清單 {key} 中的值",
        "ruleRequired": "資料庫要求填寫",
        "ruleValues": "僅接受固定的一組值",
        "rules": "此欄位：{rules}。",
        "rulesLink": "在「結構」中修改",
        "settings": "{name} 的設定",
        "slotsEnd": "到",
        "slotsEvery": "每",
        "slotsHelp": "留空時間即為僅選擇日期。",
        "slotsStart": "時間從",
        "span": "寬度",
        "spanHelp": "此欄位佔用本區段的幾個欄。",
        "up": "將 {name} 上移"
      },
      "gallery": {
        "choice": {
          "body": "可選取的選項卡片、膠囊開關與滑桿。",
          "title": "選項卡片"
        },
        "multi": {
          "body": "電子郵件標籤輸入、角色選擇、權限勾選清單。",
          "title": "多項輸入"
        },
        "quick": {
          "body": "一個標題欄位，並在同一行顯示資訊標籤。沒有區段外框。",
          "title": "快速建立"
        },
        "repeater": {
          "body": "一個參照、可重複的明細列和即時合計。",
          "title": "重複列與合計"
        },
        "sectioned": {
          "body": "較長的記錄拆成具名區段，內容區可捲動。",
          "title": "區段"
        },
        "segmented": {
          "body": "分段式優先順序、長描述、檔案清單、負責人。",
          "title": "分段與檔案"
        },
        "split": {
          "body": "兩欄：第一節在左，其餘在右。為日曆而設。",
          "title": "分欄"
        },
        "upload": {
          "body": "媒體拖放區、金額欄位、標籤與發佈開關。",
          "title": "上傳與標籤"
        },
        "wizard": {
          "body": "逐步精靈，含進度軌與「上一步 / 下一步」頁尾。",
          "title": "精靈"
        }
      },
      "missing": {
        "title": "不在此表單中。資料庫要求的欄位會在對話框開啟時自動補回。"
      },
      "preview": "預覽",
      "previewEntity": "記錄",
      "reset": "還原為自動產生",
      "section": {
        "add": "新增區段",
        "columnCount": "{count} 欄",
        "columns": "欄數",
        "empty": "這裡還沒有欄位——移一個進來，或在下方新增。",
        "label": "區段名稱",
        "remove": "移除此區段",
        "unnamed": "未命名區段"
      },
      "subtitle": "「新增」與「編輯」對話框顯示的內容。未變更時，它跟隨資料表。",
      "title": "建立表單"
    },
    "icon": {
      "noMatches": "沒有圖示符合此搜尋。",
      "none": "選擇圖示",
      "search": "搜尋圖示"
    },
    "list": {
      "count": "{count, plural, other {# 個頁面}}",
      "title": "頁面"
    },
    "loadFailed": {
      "body": "管理頁面需要「管理頁面」權限。請聯絡管理員將該權限授予您的其中一個角色。",
      "title": "無法載入頁面"
    },
    "origin": {
      "generated": "自動產生",
      "llm": "助理",
      "manifest": "外掛",
      "project": "專案程式碼",
      "system": "系統",
      "user": "自訂"
    },
    "padding": {
      "custom": "自訂…",
      "default": "此範本的預設值",
      "none": "無",
      "standard": "標準 (28 × 24)",
      "x": "左右 (px)",
      "y": "上下 (px)"
    },
    "preview": {
      "note": "這是版面示意圖，不是您的資料。儲存後真實頁面才會填入內容。",
      "untitled": "未命名頁面"
    },
    "project": {
      "badge": {
        "changed": "已在伺服器上變更",
        "conflict": "衝突",
        "outside": "不在專案中"
      },
      "changed": {
        "body": "請將這些變更拉取到專案中並部署，否則它們只會留在此伺服器上：",
        "title": "{count, plural, other {此伺服器上有 # 個頁面已變更}}"
      },
      "conflicts": {
        "body": "在你做出選擇之前，此伺服器會保留自己的版本。",
        "title": "{count, plural, other {有 # 個頁面在此處和專案中都已變更}}"
      },
      "fromCode": "此頁面來自 {source}。請在那裡修改。",
      "invalid": {
        "body": "請修正這些檔案。在此之前，會繼續使用最後一個有效版本。",
        "title": "{count, plural, other {有 # 個專案檔案未被套用}}"
      },
      "keepServer": "保留伺服器版本",
      "notConfigured": "其中一些屬於專案未列出的資料庫。將其加入 adminium.config.ts，即可將其頁面保留在專案中。",
      "outside": {
        "body": "它們只存在於此伺服器上。將它們拉取到專案中即可保留：",
        "title": "{count, plural, other {有 # 個頁面不在專案中}}"
      },
      "resolveFailed": "無法完成此變更。",
      "useProject": "使用專案版本"
    },
    "row": {
      "menu": "{title} 的操作"
    },
    "sidebar": {
      "discard": "捨棄",
      "emptyGroup": "此群組中沒有頁面。",
      "help": "在群組內重新排序頁面，或將頁面移至其他群組。變更會對所有人生效。",
      "moveDown": "將 {title} 下移",
      "moveTo": "將 {title} 移至其他群組",
      "moveUp": "將 {title} 上移",
      "save": "儲存排序",
      "saveFailed": "無法儲存新的排序",
      "ungrouped": {
        "body": "這些頁面可透過網址存取，但不會出現在側邊欄中。請逐一開啟並選擇群組。",
        "title": "有些頁面不屬於任何側邊欄群組"
      },
      "apps": {
        "title": "在已安裝應用程式的區段中",
        "body": "每個應用程式都把自己的頁面放在側邊欄中的專屬區段。"
      }
    },
    "status": {
      "hidden": "已隱藏",
      "live": "已啟用"
    },
    "subtitle": "新增、編輯與整理應用程式的頁面，以及它們在側邊欄中的排序。",
    "tab": {
      "pages": "所有頁面",
      "sidebar": "側邊欄排序"
    },
    "title": "頁面",
    "width": {
      "content": "內容（900px）",
      "dash": "儀表板（1320px）",
      "default": "此範本的預設值",
      "full": "全寬（不限制）",
      "narrow": "窄（720px）",
      "page": "頁面（1080px）",
      "wide": "寬（1800px）"
    },
    "toggleFailed": "未變更該頁面"
  },
  "project": {
    "actions": {
      "bulk": "一筆或多筆記錄",
      "empty": "沒有動作。actions/ 中的檔案會為記錄加上按鈕。",
      "needs": "需要：{permission}",
      "single": "一筆記錄",
      "title": "動作"
    },
    "changes": {
      "empty": "所有頁面與結構描述檔案都與此伺服器一致。",
      "open": "在「頁面」中處理",
      "title": "在此伺服器上已變更"
    },
    "code": {
      "disabled": "未載入：桌面應用程式從不執行專案程式碼",
      "label": "專案程式碼",
      "loaded": "已載入（{when}）",
      "none": "未載入任何內容"
    },
    "failures": {
      "empty": "伺服器啟動以來沒有掛鉤失敗。",
      "title": "掛鉤錯誤"
    },
    "files": {
      "count": "{count, plural, other {# 個檔案}}",
      "pages": "頁面檔案",
      "schema": "結構描述檔案",
      "title": "檔案"
    },
    "folder": "資料夾",
    "hooks": {
      "empty": "沒有掛鉤。hooks/ 中的檔案會在記錄變更時執行程式碼。",
      "onImport": "也適用於 CSV 匯入",
      "title": "掛鉤"
    },
    "loadFailed": "無法載入專案",
    "mode": {
      "dev": "開發：資料夾與 Studio 保持同步",
      "label": "執行方式",
      "server": "伺服器：資料夾只隨部署而改變"
    },
    "none": {
      "body": "專案是以 `npx @adminiumjs/adminium new` 建立的資料夾。伺服器執行專案時，其頁面、掛鉤與動作會顯示在這裡。",
      "title": "此伺服器未執行任何專案"
    },
    "pages": {
      "empty": "沒有頁面。pages/ 中的 .tsx 檔案會加上你自己的頁面。",
      "hidden": "不在側邊欄中",
      "title": "頁面"
    },
    "permission": {
      "create": "新增",
      "delete": "刪除",
      "read": "檢視",
      "update": "編輯"
    },
    "problems": {
      "body": "請修正這些檔案。其餘專案程式碼正在執行。",
      "title": "{count, plural, other {# 個檔案未能載入}}"
    },
    "status": {
      "changed": "在此伺服器上已變更",
      "conflict": "衝突",
      "invalid": "無效",
      "outside": "不在專案中",
      "pending": "尚未套用"
    },
    "subtitle": "此伺服器執行的專案資料夾，以及它載入的程式碼。",
    "superAdminOnly": "只有超級管理員可以查看此伺服器執行的專案。",
    "title": "專案",
    "version": "Adminium",
    "widgets": {
      "card": "儀表板卡片",
      "cell": "表格儲存格",
      "empty": "沒有小工具。widgets/ 中的檔案會加上表格儲存格或儀表板卡片。",
      "title": "小工具"
    }
  },
  "publicApi": {
    "cancel": "取消",
    "close": "關閉",
    "error": "發生了一些問題",
    "keys": {
      "appHint": "應用程式的客戶介面隨後會自行提供此金鑰——輪換金鑰無需重新建置。",
      "appLabel": "綁定到託管應用介面（選填）",
      "appNone": "未綁定",
      "create": "建立金鑰",
      "emptyBody": "請先建立範圍，再為它建立金鑰。",
      "emptyTitle": "尚無金鑰",
      "formLabel": "建立一個金鑰",
      "nameLabel": "名稱",
      "reveal": "顯示金鑰",
      "revoke": "撤銷",
      "rotate": "輪換",
      "scopeIsAuthBody": "金鑰能觸及的，恰好就是其範圍所列的內容，別無其他。它不使用角色或資料表權限，也無法透過 API 的其餘部分讀取任何東西。",
      "scopeIsAuthTitle": "範圍就是唯一的權限",
      "scopeLabel": "範圍",
      "scopePlaceholder": "選擇範圍",
      "subtitle": "這些金鑰會放進你頁面的 JavaScript，所以任何人都讀得到。這是預期中的——金鑰能做的，永遠不會超出其範圍所允許的。",
      "title": "金鑰"
    },
    "notRegistered": {
      "body": "請將 ADMINIUM_PUBLIC_API_ORIGINS 設為允許呼叫它的確切來源，然後重新啟動。在那之前，這些路由完全不會提供服務。",
      "title": "此伺服器未啟用"
    },
    "origins": {
      "label": "允許呼叫它的來源"
    },
    "scopes": {
      "connectionLabel": "連線 ID",
      "create": "建立範圍",
      "delete": "刪除",
      "deleteConfirm": "刪除範圍",
      "deletePrompt": "輸入範圍名稱以確認",
      "deleteTitle": "刪除此範圍",
      "documentHint": "儲存時會對照你的結構描述進行編譯。呼叫端能觸及的每個欄位都只列在這裡，別無他處。預設值可以是 '{'\"$generate\": \"uuid\"'}' 或 '{'\"$generate\": \"now\"'}'——伺服器會在建立時填入，因此訪客不必自己挑選 id 就能新增一列。",
      "documentLabel": "範圍文件",
      "emptyBody": "請在下方建立一個。儲存前會先對照你的線上結構描述進行檢查。",
      "emptyTitle": "尚無範圍",
      "formLabel": "建立一個範圍",
      "issuesTitle": "此範圍未通過編譯",
      "keyCount": "{count, plural, =0 {沒有金鑰} other {# 個金鑰}}",
      "nameLabel": "名稱",
      "subtitle": "範圍就是一把金鑰所能觸及的全部——哪些資料表、哪些確切欄位，以及一道呼叫端只能收窄、永遠無法移除的篩選條件。",
      "title": "範圍",
      "deleteBodyKeys": "仍有有效金鑰的範圍無法刪除，請先撤銷它的金鑰。已撤銷或已過期的金鑰會隨範圍一併刪除。",
      "liveKeys": {
        "body": "以這些金鑰建置的頁面將無法繼續運作。請先在金鑰清單中撤銷它們，然後再刪除此範圍。",
        "title": "仍有可發布金鑰在使用此範圍"
      }
    },
    "status": {
      "heading": "狀態"
    },
    "subtitle": "讓你自己面向客戶或員工的頁面，透過你定義的範圍讀取這個資料庫。",
    "title": "公開 API",
    "toggle": {
      "hint": "關閉後會立即中止所有公開請求。不會刪除任何東西——金鑰、範圍與資料都會保留。",
      "label": "提供公開 API"
    }
  },
  "remap": {
    "badge": {
      "fk": "FK",
      "masked": "已遮罩",
      "pii": "PII",
      "pk": "PK",
      "unique": "UNIQUE"
    },
    "column": {
      "currency": "貨幣",
      "currencyHelper": "套用於金額格式的 ISO 4217 代碼。",
      "enum": "列舉語意",
      "enumCategory": "類別",
      "enumHelper": "工作流程列舉會驅動狀態膠囊與看板欄；色調會將各值對應到語意色調刻度。",
      "enumKind": "列舉種類",
      "enumLabelFor": "{value} 的標籤",
      "enumToneAuto": "自動",
      "enumToneFor": "{value} 的色調",
      "enumWorkflow": "工作流程",
      "labelHelper": "推斷：{name}",
      "labelOverride": "顯示標籤",
      "logicalType": "邏輯型別",
      "logicalTypeHelper": "推斷：{type}（來自 {dbType}）——由配接器對應；v1 不可覆寫。",
      "nullable": "可為 null",
      "pii": "預設遮罩",
      "piiHelper": "遮罩的值會以隱匿形式呈現；取消遮罩需要 data.unmask_pii 權限，且會寫入稽核記錄。",
      "semantic": "語意型別",
      "semanticHelper": "分類器：{tag} · 信心度 {confidence}% · 來源：{source}",
      "semanticInferred": "推斷：{tag}",
      "unclassified": "尚未分類。"
    },
    "diff": {
      "count": "{count} 項變更",
      "one": "1 項變更",
      "regenerate": "重新產生頁面",
      "revertAll": "全部還原",
      "revertOne": "還原 {change}",
      "save": "儲存覆寫",
      "saved": "已儲存覆寫。"
    },
    "empty": {
      "description": "在結構描述樹中選取項目，即可重新對應其標籤、型別、關聯或遮罩。",
      "title": "選擇資料表或欄位"
    },
    "inspector": "檢閱器",
    "loadFailed": "無法載入此連線的結構描述。",
    "mode": {
      "design": "設計",
      "diagram": "關聯圖",
      "remap": "標籤與關聯"
    },
    "modeLabel": "編輯器模式",
    "noDesign": {
      "noPrivilege": "此連線的角色無法建立或修改資料表。請授予它結構權限，或改用具備權限的角色連線。",
      "readOnlyIntent": "此連線被設定為唯讀分析用途。請在「設定」中更改其用途，才能編輯其結構。",
      "readOnlyRole": "此連線使用唯讀角色登入，因此 Adminium 無法更改其結構。",
      "schemaFile": "此連線由結構檔案建立，因此沒有可更改的資料庫。標籤和關聯仍可使用。"
    },
    "relations": {
      "accept": "接受",
      "accepted": "已接受",
      "add": "新增虛擬關聯",
      "addButton": "新增關聯",
      "cardinality": "基數",
      "confidence": "推斷 · {pct}%",
      "declared": "已宣告的外鍵",
      "fromColumn": "來源欄位",
      "fromPlaceholder": "customer_id",
      "inferred": "推斷的關聯",
      "noColumns": "沒有符合的欄位",
      "noTables": "沒有符合的資料表",
      "noneDeclared": "沒有已宣告的外鍵涉及此資料表。",
      "noneInferred": "此資料表沒有任何推斷結果。",
      "overrideBadge": "覆寫",
      "overrides": "覆寫關聯（已套用）",
      "suppress": "抑制",
      "suppressed": "已抑制",
      "toColumn": "目標欄位",
      "toTable": "目標資料表"
    },
    "rules": {
      "fill": "初始值",
      "fillDb": "由資料庫填寫（觸發器）",
      "fillDefault": "交給資料庫處理",
      "fillHelp": "沒有人填寫時，Adminium 會在這裡放什麼。",
      "fillImplicit": "Adminium 會自動填寫。",
      "fillLiteral": "固定值",
      "fillNone": "不填——留空",
      "fillNow": "目前日期與時間",
      "fillText": "值",
      "fillUser": "目前登入的人",
      "fillUuid": "新的唯一 id",
      "format": "格式",
      "formatAny": "任意",
      "formatEmail": "電子郵件地址",
      "formatPhone": "電話號碼",
      "formatUrl": "網址",
      "help": "只要寫入資料列，這些規則都會生效——表單、匯入、自動化與 API，而不只是這個應用程式。",
      "max": "最大值",
      "maxLength": "最長長度",
      "min": "最小值",
      "minLength": "最短長度",
      "onUpdate": "每次變更時重新填寫",
      "optionsFromDatabase": "這個欄位的允許值由資料庫決定，請在「設計」中修改。",
      "optionsHelp": "每行一個。留空表示接受任何值。",
      "required": "必須填寫",
      "requiredAlready": "您的資料庫已經要求這個欄位必填。",
      "requiredHelp": "表單會要求填寫，缺少它的寫入會被拒絕。",
      "title": "規則",
      "optionsAnything": "任何內容",
      "optionsInline": "這些值",
      "optionsList": "一份清單",
      "optionsListHelp": "清單本身可在 Studio → 清單 中編輯。",
      "optionsListLabel": "清單",
      "optionsListUnavailable": "無法讀取清單。",
      "optionsMissingList": "{key}（不在此伺服器上）",
      "optionsPickList": "選擇一份清單…",
      "optionsSource": "允許的值",
      "optionsSourceHelp": "清單在 Studio 中寫一次，指向它的每個欄位都能使用。",
      "optionsValues": "這些值",
      "decided": {
        "title": "由 Adminium 決定",
        "help": "Adminium 會在每次寫入時填入此欄，公開端點永遠不能讓訪客設定它。",
        "copy": "從 {via} 指向的列的 {from} 複製",
        "copyAlways": "一律如此，無論寫入者提供什麼",
        "copyDefault": "除非寫入者提供了值",
        "sequence": "依序的下一個編號，從 {start} 開始",
        "code": "類似 {example} 的隨機代碼",
        "remove": "移除此規則",
        "rollup": "{from} 中其各列 {sum} 的合計",
        "rollupTimes": "{from} 中其各列 {sum} × {times} 的合計",
        "stampCreate": "建立該列時設為{what}",
        "stampChange": "當 {column} 變為 {values} 時設為{what}",
        "stampNow": "當前時間",
        "stampUserName": "操作者的姓名",
        "stampUserId": "操作者的 ID",
        "stampByOrigin": "公開端為「{public}」，員工端為「{staff}」",
        "rollupWhere": "只統計 {column} 為 {value} 的列",
        "rollupBalance": "並保持 {balance} = {of} − {minus} − 此合計",
        "rollupCap": "會使餘額低於零的寫入將被拒絕。",
        "rollupCapUnless": "會使餘額低於零的寫入將被拒絕，除非該列的 {column} 已開啟。",
        "rollupLatest": "{from} 中依 {by} 最新一列的 {of}",
        "rollupLatestRow": "並將該列的鍵存入 {row}",
        "stampToday": "當天日期",
        "stampClaim": "已登入者的 {column}",
        "stampAddDays": "{date} 加 {days} 天",
        "stampAddDaysColumn": "{date} 加上 {column} 給出的天數",
        "stampAddWorkingDays": "{from} 加上 {days} 個工作日",
        "stampHashOf": "該列的指紋",
        "stampFilled": "當 {column} 首次填寫時設為{what}",
        "sequenceGapless": "按順序的下一個編號，不跳號也不重複",
        "sequenceScope": "按每個 {scope} 分別計數",
        "formula": "每次寫入時由 {columns} 算出",
        "format": "按 {from} 中的編號寫成 {example}",
        "scale": "四捨五入到 {places} 位小數",
        "scaleCurrency": "四捨五入到其貨幣的小數位數",
        "stampByOriginOwn": "公開端為「{public}」，員工端為員工所選",
        "stampCopy": "{column} 的值",
        "normalizeEmail": "去除首尾空格並以小寫儲存",
        "normalizeTrim": "去除首尾空格後儲存",
        "states": "只能按其規則允許的步驟變更",
        "statesLock": "當其為 {states} 時該列被鎖定",
        "priced": "由 {table} 的價格規則寫入：每次儲存時計算，其他任何人都不能設定。"
      },
      "venueLocal": "在此寫入的不帶時區的時間即為場所的當地時間。",
      "fillFromCurrency": "連線的貨幣",
      "fillFromSetting": "一項設定：{setting}",
      "shape": {
        "setBy": "由 {addOn} 設定",
        "confirmTitle": "關閉由 {addOn} 設定的規則？",
        "numbers": "編號可能重複或跳號。",
        "totals": "合計將是手動輸入的值。",
        "edits": "已寄出的發票可以被修改。",
        "kept": "{addOn} 將不再填寫此項。",
        "confirmHelp": "一旦變更，此規則就屬於你：應用程式或附加元件的任何更新都不會還原它。",
        "keep": "保留",
        "switchOff": "關閉"
      },
      "bounds": {
        "notAfter": "不晚於今天",
        "notAfterColumn": "不晚於 {column}",
        "notAfterDays": "最多在 {column} 之後 {days} 天",
        "notBefore": "不早於 {column}",
        "notBeforeNow": "新增資料列時不早於目前時間"
      }
    },
    "saveFailed": "儲存失敗：{message}",
    "subtitle": "{tables} 個資料表 · 已套用 {applied} 項覆寫",
    "table": {
      "hierarchy": "階層",
      "icon": "圖示",
      "iconPicker": "資料表圖示",
      "include": "納入產生的應用程式",
      "includeHelper": "被排除的資料表不會產生頁面，並會從導覽中消失。",
      "kind": "種類",
      "labelHelper": "推斷：{name}",
      "labelOverride": "顯示標籤",
      "navGroup": "導覽群組",
      "navGroupHelper": "導覽位置由產生器決定——table.navGroup 覆寫不在 v1 詞彙表中。",
      "polymorphic": "多型配對",
      "role": "角色",
      "rows": "資料列估計值",
      "selfFk": "透過 {column} 自我參照",
      "shape": "資料表形態（已分類）",
      "shapeHelper": "每次內省都會重新計算分類；覆寫會疊加在其上，並在重新產生後保留。",
      "system": "系統",
      "unclassified": "未分類"
    },
    "tabs": {
      "details": "詳細資料",
      "relations": "關聯"
    },
    "title": "結構描述",
    "toast": {
      "regenerateFailed": "重新產生失敗",
      "regenerated": "已建立 {created} · 已更新 {updated} · 未變更 {unchanged}",
      "regeneratedDetail": "你手動編輯過的頁面會被保留——只有 generated_hash 未被更動的頁面才會就地重新產生。",
      "saved": "已儲存結構描述覆寫",
      "savedDetail": "下方已套用的結構描述已反映你的變更。"
    },
    "tree": {
      "collapse": "收合資料表",
      "excluded": "已排除",
      "expand": "展開資料表",
      "label": "結構描述",
      "noMatches": "沒有符合搜尋條件的資料表。",
      "search": "搜尋資料表與欄位",
      "searchPlaceholder": "搜尋資料表…",
      "unsaved": "未儲存的變更"
    },
    "unavailableBody": "目前的組建尚未包含重新對應編輯器。等它推出後重新執行產生流程，即可重新對應標籤、型別與關聯。",
    "unavailableTitle": "結構描述重新對應編輯器無法使用"
  },
  "review": {
    "unavailableBody": "此組建尚未包含增強審閱畫面。它將隨差異與套用流程一起推出。",
    "unavailableTitle": "審閱畫面不可用"
  },
  "settings": {
    "globalDefaultsNav": "全域預設值",
    "title": "設定",
    "workspaceSection": "伺服器"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "助理名稱",
        "hint": "顯示在提問按鈕與助理視窗中。"
      },
      "rowData": {
        "label": "允許 {name} 讀取資料表列",
        "hint": "開啟後，{name} 可以把你的角色有權讀取的資料列傳送給已設定的服務供應商 — 已遮罩、每次請求最多 50 列，並列在「已讀取的來源」中。關閉後，它只依據文件與結構描述運作。"
      },
      "save": "儲存",
      "saveFailed": "無法儲存助理設定。請重試。",
      "saved": "助理設定已儲存",
      "subtitle": "它在這裡的名稱，以及它可以讀取的內容。",
      "title": "助理"
    },
    "byo": {
      "body": "Studio 可以依你的結構描述產生一個自足的提示詞。在 Claude Code、ChatGPT 或任何工具中執行它，然後將回傳的 JSON 貼回連線精靈。驗證、審閱與結果都與直連方式相同。",
      "guarantee1": "提示詞僅包含你的結構描述與彙總統計——預設絕不包含列資料。",
      "guarantee2": "不嵌入任何憑證、執行個體 URL 或識別碼。",
      "guarantee3": "BYO 執行不進行任何網路呼叫。",
      "guaranteeTitle": "無遙測保證",
      "heading": "沒有金鑰？使用你自己的 AI 工具",
      "headingRecommended": "使用你自己的 AI 工具——不需金鑰",
      "promptVersion": "提示詞 {version}",
      "recommended": "建議",
      "schemaVersion": "結構描述 {version}",
      "subtitle": "複製貼上往返——沒有任何內容離開這台機器。"
    },
    "configure": {
      "heading": "設定 {provider}"
    },
    "field": {
      "baseUrl": "基礎 URL",
      "baseUrlHelper": "提供 /chat/completions 的端點根位址。",
      "baseUrlOptional": "除非 Ollama 執行於其他主機，否則保持不變。",
      "key": "API 金鑰",
      "keyMask": "sk-…{last4}",
      "keyOptional": "選填——部分端點不需要金鑰。",
      "keyReplace": "替換金鑰",
      "keyStored": "已加密儲存。替換它以使用其他金鑰。",
      "keyWriteOnly": "僅供寫入：一旦儲存即不再顯示。",
      "model": "模型",
      "modelFreeText": "輸入你的端點所提供的確切模型 ID。",
      "modelLive": "已從供應商即時載入。",
      "modelLoading": "載入中…",
      "modelPlaceholder": "選擇一個模型…",
      "modelStatic": "一份經過驗證的清單；儲存後輸入自訂 ID 可重新整理。",
      "noKeyBody": "Ollama 在本機執行，因此沒有任何內容離開這台機器。",
      "noKeyRemoteBody": "這是 Ollama 雲端模型：Ollama 在自己的伺服器上執行它，因此交給模型的內容會離開這台機器。",
      "noKeyTitle": "不需要 API 金鑰"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "區塊",
      "colDate": "日期",
      "colSource": "來源",
      "colStatus": "狀態",
      "connection": "連線",
      "directPath": "直連",
      "empty": "尚無增強執行。在連線精靈中增強結構描述後，紀錄將顯示於此。",
      "errorBody": "重新整理頁面以再試一次。",
      "errorTitle": "無法載入執行",
      "heading": "執行紀錄",
      "noConnections": "請先連線資料庫——增強執行會依連線分別記錄。",
      "openReview": "開啟 {date} 的執行審閱",
      "subtitle": "過往的增強執行。開啟其中一個以審閱其建議。",
      "tableLabel": "增強執行"
    },
    "provider": {
      "active": "使用中",
      "anthropic": {
        "desc": "透過 Anthropic API 使用 Claude 模型。",
        "label": "Anthropic"
      },
      "heading": "AI 供應商",
      "networkDisabledBody": "此 Adminium 設定為無對外網路存取，無法連線服務商 API。請使用下方的複製貼上往返方式——不需金鑰，也不需連網。",
      "networkDisabledTitle": "此安裝已關閉直連 AI 服務商",
      "ollama": {
        "desc": "透過你自己的 Ollama 執行的模型 — 不需金鑰。",
        "label": "Ollama（本機）"
      },
      "openai": {
        "desc": "透過 OpenAI API 使用 GPT 模型。",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "任何使用 OpenAI 協定的端點——Groq、Together、vLLM、LM Studio。",
        "label": "相容 OpenAI"
      },
      "requiresNetwork": "需要網際網路與 API 金鑰",
      "subtitle": "選擇 Adminium 如何存取模型以增強你的結構描述。金鑰會加密儲存且不再顯示。"
    },
    "runStatus": {
      "applied": "已套用",
      "awaitingResponse": "等待回應",
      "discarded": "已捨棄",
      "draft": "草稿",
      "failed": "失敗",
      "partiallyApplied": "部分套用",
      "running": "執行中",
      "validated": "已驗證"
    },
    "save": "儲存供應商",
    "saveFailed": "無法儲存 AI 供應商。請重試。",
    "saved": "AI 供應商已儲存",
    "subtitle": "連接一個模型，讓 Adminium 建議標籤、分組、關聯等——在套用之前一律以差異形式審閱。",
    "test": "測試連線",
    "testError": "測試失敗",
    "testErrorBody": "無法連線到供應商。請檢查金鑰與基礎 URL。",
    "testHintDirty": "測試前請先儲存變更。",
    "testOk": "已連線到 {model}，耗時 {latency} 毫秒",
    "testUnknownModel": "供應商",
    "testing": "正在連線供應商…",
    "title": "AI 增強",
    "designer": {
      "title": "Adminium Designer",
      "lead": "讓擁有權限的人描述一個應用程式，由模型把它寫入此專案：資料表、頁面、畫面，以及每次經過同意後的伺服器程式碼。每一輪都會記入稽核記錄。",
      "local": "Adminium Designer 正在這台電腦上執行（adminium design）。",
      "switch": "在此伺服器上使用 Adminium Designer",
      "switchLine": "它建置的內容會像其他應用程式一樣提供給你的員工：由模型撰寫的畫面在他們的瀏覽器中執行，權限以其角色為準。",
      "notAllowed": "伺服器的維運者尚未允許。需要在伺服器環境中設定 ADMINIUM_DESIGNER=live。",
      "noProject": "Designer 把應用程式建置到專案資料夾中，而此伺服器沒有專案資料夾。",
      "diskNotKept": "已被關閉：重新啟動後專案資料夾沒有恢復，Designer 在這裡建置的內容會遺失。請把資料夾放在會保留的磁碟上。",
      "noBundler": "專案中沒有 esbuild，Designer 需要它來建置畫面。請在專案中安裝：npm install --save-dev esbuild",
      "notWritable": "無法寫入專案資料夾。",
      "password": "輸入你的密碼以開啟",
      "switchOn": "開啟",
      "open": "開啟 Designer",
      "failed": "無法變更此開關。"
    },
    "assistantTest": {
      "button": "用此模型測試 {name}",
      "running": "正在請模型使用 {name} 的一個工具…",
      "ok": "此模型可以執行 {name}。{rounds, plural, other {# 輪}}，{latency} 毫秒。",
      "format": "此模型會回答，但不是 {name} 需要的方式。請換一個模型。",
      "noTool": "此模型沒有使用給它的工具就回答了。{name} 會用猜的，而不是讀取你的資料。請換一個模型。",
      "wrongValue": "此模型用了工具，卻回報了別的內容。請換一個模型。",
      "provider": "模型沒有回答：{message}",
      "error": "測試無法執行。請再試一次。",
      "unreachable": "模型的位址沒有任何回應。請確認它正在執行。（{message}）",
      "noModel": "模型不存在：提供者沒有它。請選擇其他模型。（{message}）"
    },
    "allowance": {
      "title": "每日額度",
      "subtitle": "每個人一天可以使用多少 {name}。",
      "field": "每人每天可用的權杖數",
      "hint": "0 表示不限。一天以 UTC 計算，所以對所有人在同一時刻重新開始：你當地時間 {time}。",
      "save": "儲存",
      "saved": "額度已儲存",
      "saveFailed": "無法儲存額度。請再試一次。",
      "today": "今天",
      "person": "人員",
      "questions": "提問",
      "tokens": "權杖",
      "empty": "今天還沒有人使用 {name}。",
      "atLimit": "已達上限",
      "roles": "可以使用 {name} 的角色",
      "rolesHint": "在每個角色的權限中設定。",
      "rolesNone": "只有超級管理員可以使用 {name}。"
    },
    "abilities": {
      "title": "{name} 可以做什麼",
      "onlyRead": "{name} 只能讀取。",
      "can": "{name} 可以{list}。",
      "cannot": "不能{list}。",
      "verb": {
        "read": "讀取",
        "create": "建立",
        "change": "變更",
        "send": "傳送",
        "delete": "刪除"
      },
      "create": "建立",
      "createWhat": "新增一列，或儲存新的範本、報表或規則。每一項都由您確認。",
      "change": "變更",
      "changeWhat": "編輯一列或已儲存的文件。每一項都由您確認。",
      "send": "傳送",
      "sendWhat": "將現有的電子郵件範本傳送給此伺服器上的人員。每一次都由您確認。",
      "delete": "刪除",
      "deleteWhat": "移除一列或一份文件。每一項都由您確認。",
      "rows": "一次確認的列數",
      "rowsHint": "1 到 {max}",
      "staffAddresses": "在您應用程式的員工網址上",
      "staffAddressesWhat": "在應用程式自己的員工畫面上顯示 {name} 的按鈕，僅對角色可以使用 {name} 的人顯示。客戶端永遠不會有。",
      "save": "儲存",
      "saveFailed": "無法儲存。請再試一次。",
      "never": "{name} 絕不會變更權限、人員、連線、資料庫結構或這些設定。"
    },
    "voice": {
      "title": "語音",
      "speak": "對 {name} 說話",
      "speakProvider": "一個人說的話會傳送給您的 AI 供應商進行記錄。不會保留任何內容。",
      "speakBrowser": "您的 AI 供應商不記錄語音，因此在可行時由每個人自己的瀏覽器來記錄。不會保留任何內容。",
      "minutes": "每人每天可口述的分鐘數",
      "minutesHint": "0 表示不限",
      "save": "儲存",
      "saveFailed": "無法儲存。請再試一次。",
      "aloud": "{name} 朗讀回覆",
      "aloudWhat": "使用瀏覽器內建的語音。每個人自行開啟。"
    },
    "pictures": {
      "saveFailed": "無法儲存。請再試一次。",
      "perDay": "每人每天可生成的圖片數",
      "perDayAll": "所有人每天合計可生成的圖片數",
      "perTurn": "Designer 聊天每輪可生成的圖片數",
      "title": "AI 生成的圖片",
      "what": "Designer 生成的每張圖片，都會向生成時所用金鑰的帳戶計費。服務在 Designer 的圖片對話框中選擇。",
      "zero": "0 表示關閉圖片生成",
      "save": "儲存"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "瀏覽、安裝並連接外掛——額外的區塊、資料包與整合——或自行上傳一個。",
      "cta": "開啟外掛",
      "heading": "外掛"
    },
    "aiCard": {
      "body": "設定 AI 供應商（或複製貼上往返）以增強標籤、分組與關聯。",
      "cta": "開啟 AI 設定",
      "heading": "AI 增強"
    },
    "apiCard": {
      "api": {
        "helper": "提供你的金鑰所限定的端點。關閉後，所有金鑰會立即失效；不會刪除任何東西。",
        "label": "公開 API"
      },
      "docs": {
        "helper": "位於 /api-docs 的公開頁面，會向任何能連上此伺服器的人列出你的有效金鑰可呼叫的端點（包括員工層級的端點），以及它們的路徑、方法與欄位名稱。頁面不會顯示任何資料或金鑰。",
        "label": "API 文件頁面"
      },
      "failed": "開關未能切換，請再試一次。",
      "heading": "公開 API",
      "notRegistered": {
        "body": "請設定 ADMINIUM_PUBLIC_API_ORIGINS 並重新啟動。在那之前，這些開關不會有任何作用。",
        "title": "此伺服器未啟用"
      }
    },
    "danger": {
      "deleteCta": "刪除連線",
      "deleteDesc": "刪除該連線及其產生的頁面。您的資料庫不會被更動。此操作無法復原。",
      "empty": "沒有可刪除的項目——尚無連線。",
      "heading": "危險區域",
      "subtitle": "不可逆的操作。"
    },
    "defaultsCard": {
      "body": "整台伺服器的主題、強調色、密度與語言設定位於全域預設值。",
      "cta": "開啟全域預設值",
      "heading": "外觀與語言預設值"
    },
    "email": {
      "attachmentCap": {
        "error": "介於 {min, number} 到 {max, number} MB 之間。",
        "helper": "單封郵件可夾帶的附件總大小上限。",
        "label": "附件上限（MB）"
      },
      "from": {
        "error": "請輸入電子郵件位址。",
        "helper": "可只填位址，或在位址前加上顯示名稱。",
        "label": "寄件者位址"
      },
      "heading": "電子郵件 (SMTP)",
      "host": {
        "error": "只能填寫主機名稱或 IP 位址 — 不含通訊協定、連接埠或憑證。",
        "label": "SMTP 主機"
      },
      "linkOrigin": {
        "error": "請輸入類似 https://admin.example.com 的位址，不要包含路徑。",
        "helper": "密碼重設與邀請連結會開啟此位址。若留空，Adminium 會從下一位登入或儲存變更的管理員自動填入，但使用 localhost 時除外。",
        "label": "電子郵件連結中的位址",
        "operator": "此位址由伺服器營運方設定。密碼重設與邀請連結一律開啟此位址。"
      },
      "pass": {
        "error": "此使用者名稱需要密碼。",
        "helper": "加密儲存且不會再顯示。留空即保留目前的密碼。",
        "label": "密碼"
      },
      "port": {
        "error": "介於 {min, number} 與 {max, number} 之間。",
        "label": "連接埠"
      },
      "remove": "移除郵件伺服器",
      "review": {
        "password": "已取代",
        "removed": "已移除"
      },
      "secure": {
        "helper": "連接埠 465 請開啟。關閉時以明文開始並透過 STARTTLS 升級，這正是連接埠 587 所預期的。",
        "label": "隱含式 TLS"
      },
      "senders": {
        "add": "新增寄件者",
        "address": "地址",
        "error": "請輸入電子郵件地址。",
        "heading": "寄件者",
        "helper": "郵件可使用的寄件地址。SMTP 寄件地址永遠可用。",
        "implicit": "SMTP 寄件地址",
        "name": "顯示名稱",
        "remove": "移除寄件者",
        "review": "寄件者"
      },
      "unconfigured": "尚未設定郵件伺服器，因此 Adminium 無法寄送密碼重設、使用者邀請或排程報表。",
      "user": {
        "helper": "若中繼不需驗證，請留空。",
        "label": "使用者名稱"
      },
      "relay": {
        "title": "郵件透過營運方的郵件服務寄出",
        "from": "寄件地址",
        "fromLine": "{from}，回覆將寄至 {replyTo}",
        "noRelay": "營運方尚未為此安裝設定郵件服務，因此不會寄出任何郵件。",
        "use": "今日用量",
        "useLine": "今日 {today, number} / {perDay, number} 封郵件 · 本小時 {hour, number} / {perHour, number} 封",
        "people": "今日已聯絡 {people, number} / {max, number} 人",
        "dayBar": "今日郵件",
        "hourBar": "本小時郵件",
        "limitDay": "已達每日郵件上限。{count, plural, other {有 # 封郵件在等待，將於明天寄出。}}",
        "limitDayOnly": "已達每日郵件上限。",
        "limitHour": "已達每小時郵件上限。{count, plural, other {有 # 封郵件在等待，將從 {time} 起寄出。}}",
        "limitHourOnly": "已達每小時郵件上限。",
        "limitPeople": "已達今日 {max, number} 人的上限。寄給新收件人的郵件將等到明天。",
        "limitBounces": "郵件寄送已暫停至明天：今天有太多郵件被退回或被檢舉為垃圾郵件。",
        "waiting": "{count, plural, other {有 # 封郵件在等待，第一封將於 {time} 寄出。}}",
        "open": "開啟寄件匣",
        "outboxTitle": "等待中的郵件",
        "outboxHelp": "在郵件上限允許時會自動寄出。此處無法變更任何內容。",
        "to": "收件人",
        "subject": "主旨",
        "queued": "加入佇列",
        "goesOut": "寄出時間",
        "empty": "沒有等待中的郵件。",
        "failed": "無法載入等待中的郵件。",
        "close": "關閉",
        "operatorTitle": "目前郵件透過營運方的郵件服務寄送",
        "operatorUseLine": "今日 {today, number} / {perDay, number} 封郵件",
        "operatorOwn": "密碼重設、邀請和其他帳戶郵件不計入。在下方新增你自己的郵件伺服器後，所有郵件都會透過它寄送，且沒有每日上限。"
      },
      "microsoft": {
        "title": "Microsoft 365 正在變更郵件的密碼登入方式",
        "body": "此伺服器使用密碼登入 Microsoft 365 來傳送郵件。Microsoft 計劃在 2026 年 12 月底預設關閉這種方式，確切日期尚未公布。關閉後，Adminium 將無法傳送郵件，包括密碼重設郵件和收據。",
        "options": "您現在可以這麼做：請 Microsoft 365 管理員暫時為此信箱保持開啟 SMTP AUTH，或在下方欄位改用其他郵件轉送服務。Microsoft 表示將在 2027 年下半年公布最終移除日期。",
        "guide": "如何做好準備"
      }
    },
    "identity": {
      "appName": {
        "error": "請輸入不超過 60 個字元的名稱。",
        "helper": "顯示在側邊欄、瀏覽器標題與電子郵件中。",
        "label": "應用程式名稱"
      },
      "heading": "伺服器識別",
      "logo": {
        "badType": "請選擇 PNG、JPEG、WebP、GIF 或 SVG 圖片。",
        "drop": "將圖片拖放到此處",
        "helper": "支援 PNG、JPEG、WebP、GIF 或 SVG，上限 1 MB。將在所有位置取代內建標誌。",
        "label": "標誌",
        "remove": "移除",
        "removed": "標誌已移除",
        "replace": "更換標誌",
        "tooLarge": "此圖片大於 1 MB。",
        "undo": "復原",
        "upload": "上傳標誌",
        "uploaded": "標誌已更新"
      },
      "showVersion": {
        "helper": "標誌旁的版本編號。關閉後將隱藏您執行的版本。",
        "label": "側邊欄中的版本"
      }
    },
    "pagesCard": {
      "body": "新增、編輯與刪除頁面，變更每個頁面的內容，並重新排列側邊欄。",
      "cta": "管理頁面",
      "heading": "頁面"
    },
    "projectCard": {
      "body": "此伺服器執行的專案資料夾：其掛鉤、動作與頁面檔案。",
      "cta": "開啟專案",
      "heading": "專案"
    },
    "publicApiCard": {
      "body": "建立端點，以及可以呼叫它們的金鑰。",
      "cta": "開啟 API 金鑰",
      "heading": "API 金鑰"
    },
    "review": {
      "cancel": "取消",
      "change": "{before} → {after}",
      "close": "關閉",
      "confirm": "儲存變更",
      "hidden": "隱藏",
      "off": "關",
      "on": "開",
      "shown": "顯示",
      "subtitle": "儲存前請確認您的變更。",
      "title": "儲存伺服器設定"
    },
    "save": "儲存變更",
    "saveFailed": "無法儲存伺服器設定，請再試一次。",
    "saved": "伺服器設定已更新",
    "security": {
      "allowSignup": {
        "desc": "任何人都可以建立帳戶——關閉後此伺服器僅限邀請。",
        "label": "允許自行註冊"
      },
      "heading": "安全性",
      "passwordMin": {
        "error": "介於 {min, number} 到 {max, number} 個字元之間。",
        "label": "密碼最小長度"
      },
      "require2fa": {
        "desc": "每位成員都必須啟用雙重驗證才能登入。",
        "label": "強制雙重驗證",
        "note": "這是提示而非強制：未啟用雙重驗證的成員會被導向設定，之後也無法再關閉，但登入不會被阻擋，API 金鑰也不受影響。"
      },
      "sessionTtl": {
        "error": "介於 {min, number} 到 {max, number} 小時之間。",
        "label": "工作階段有效期（小時）"
      }
    },
    "storageCard": {
      "body": "選擇上傳的檔案、匯出檔與其他已儲存位元組要放在哪裡——本伺服器、儲存貯體，或你自己的伺服器。",
      "cta": "開啟儲存空間",
      "heading": "儲存空間"
    },
    "subtitle": "此伺服器的識別、安全性與危險操作。",
    "superAdminOnly": "只有超級管理員才能變更伺服器識別與安全性設定。",
    "superAdminOnlyTitle": "需要超級管理員",
    "title": "伺服器設定",
    "translationsCard": {
      "body": "重寫 Adminium 中的任何文字，決定使用者可以選哪些語言，並加入你自己的語言。",
      "cta": "開啟翻譯",
      "heading": "語言與翻譯"
    },
    "listsCard": {
      "body": "一個欄位所接受的答案——國家和地區、階段、部門——命名一次，處處可用。",
      "cta": "開啟清單",
      "heading": "清單"
    },
    "documentsCard": {
      "heading": "文件對應",
      "body": "指定發票、收據或對帳單從哪個資料表產生、由什麼觸發，以及以郵件寄給誰。",
      "cta": "開啟文件對應"
    },
    "mapsCard": {
      "heading": "地圖",
      "body": "是否顯示地圖、會詢問哪些伺服器，以及每台伺服器會得知什麼。",
      "cta": "開啟地圖設定"
    },
    "paymentsCard": {
      "heading": "付款",
      "body": "讓客戶支付應付款項：付款連結、付款頁面、Stripe 和 PayPal，以及手動付款方式。",
      "cta": "開啟付款"
    },
    "localDatabases": {
      "heading": "連線",
      "subtitle": "此安裝讀取和寫入的資料庫。",
      "label": "允許本伺服器上的資料庫",
      "help": "允許連線存取在本伺服器上執行的資料庫，例如 {example}。僅用於你在這裡建立的資料庫。",
      "alwaysHere": "此伺服器本來就能存取本機上的資料庫，因此這個開關在這裡不起作用。",
      "lockedHosts": "營運方只允許這些主機：",
      "lockedNone": "營運方不允許本伺服器上的任何資料庫。",
      "turnedOn": "由 {name} 於 {date} 開啟",
      "password": "輸入你的密碼以開啟",
      "switchOn": "開啟",
      "wrongPassword": "這不是你的密碼。",
      "lockedRefused": "伺服器營運方已鎖定此項。",
      "failed": "無法變更此開關，請重試。"
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://user:password@host:5432/database——mysql:// 與 sqlite: 也可使用。",
      "incomplete": "請補齊主機與資料庫，例如 postgres://user@host:5432/db",
      "invalidScheme": "無法辨識的協定——應為 postgres://、mysql://、mariadb:// 或 sqlite:",
      "label": "連線字串",
      "quickFill": "快速填入："
    },
    "engine": {
      "label": "資料庫引擎",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "資料庫",
      "host": "主機",
      "password": "密碼",
      "port": "連接埠",
      "preview": "連線字串預覽：",
      "ssl": "SSL 模式",
      "user": "使用者"
    },
    "file": {
      "columns": "欄",
      "detectedAs": "偵測到：{format}",
      "dropHint": "SQL DDL / pg_dump、Prisma、Drizzle、TypeORM、Sequelize、Rails schema.rb、Django 模型、Adminium JSON",
      "dropTitle": "將結構描述檔案拖放到此處，或瀏覽選取",
      "errorTitle": "無法解析該檔案",
      "moreWarnings": "還有 {count} 則警告——完整清單會在分析步驟顯示。",
      "parseFailed": "我們無法解析該檔案。如果自動偵測判斷錯誤，請明確選擇格式後重試。",
      "parsing": "正在讀取上傳的結構描述檔案…",
      "pitch": "無需資料庫連線——我們會解析你的結構描述檔案並建立相同的儀表板。",
      "requestFailed": "上傳失敗——請檢查網路連線後重試。",
      "tables": "個資料表",
      "unsupported": "無法辨識該格式——支援 SQL DDL、Prisma、Drizzle、TypeORM、Sequelize、Rails schema.rb、Django 模型與 Adminium JSON。請明確選擇一種後重試。",
      "warnings": "警告"
    },
    "format": {
      "auto": "自動偵測",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "除非自動偵測判斷錯誤，否則保持自動偵測即可。",
      "json": "Adminium JSON",
      "label": "綱要格式",
      "prisma": "Prisma 綱要",
      "rails": "Rails schema.rb",
      "sequelize": "Sequelize 模型",
      "sql": "SQL DDL / pg_dump",
      "typeorm": "TypeORM 實體"
    },
    "mode": {
      "dsn": "連線字串",
      "fields": "逐項欄位",
      "file": "結構描述檔案"
    },
    "modeLabel": "來源輸入方式",
    "name": "連線名稱",
    "namePlaceholder": "正式環境 Postgres",
    "readOnlyRole": {
      "body": "設定期間 Adminium 只讀取結構描述中繼資料——絕不讀取你的資料列。建議使用僅具 SELECT 權限的專用使用者；Adminium 自己的資料表存放在哪裡，你可以在中繼資料儲存步驟中決定。",
      "title": "使用唯讀角色"
    },
    "sqlite": {
      "file": "資料庫檔案路徑",
      "helper": "SQLite 是檔案而非伺服器——請填寫執行 Adminium 的機器上的絕對路徑。"
    },
    "subtitle": "將 Adminium 指向資料庫，我們會根據其結構描述產生管理儀表板。",
    "title": "連接你的資料庫"
  },
  "storage": {
    "actionFailed": "這次沒有成功",
    "add": "新增目的地",
    "availableOnDisk": "此磁碟上有 {size} 可用",
    "default": "預設",
    "defaultBlockedByDisabled": "已停用的目的地無法設為預設。請先啟用它。",
    "delete": {
      "blockedBody": "{name} 仍存有 {count, plural, other {# 個檔案}}。請先把它們搬移到其他目的地，再刪除它。",
      "blockedTitle": "此目的地仍存有檔案",
      "body": "Adminium 會忘記 {name} 及其憑證。其中存放的內容不會被更動——儲存貯體或伺服器本身仍歸你所有；若仍有檔案記錄在它名下，刪除會被拒絕。",
      "confirm": "刪除目的地",
      "title": "刪除此目的地"
    },
    "deleteButton": "刪除",
    "disable": "停用",
    "disabled": "已停用",
    "driver": {
      "local": "這台機器上的路徑",
      "s3": "S3 相容的儲存貯體",
      "webdav": "WebDAV 伺服器"
    },
    "edit": "編輯",
    "editor": {
      "createTitle": "新增目的地",
      "editTitle": "編輯目的地",
      "subtitle": "Adminium 會代你透過此目的地讀寫；這是由你掌控的基礎設施。"
    },
    "enable": "啟用",
    "field": {
      "accessKeyId": "存取金鑰 ID",
      "bucket": "儲存貯體",
      "driver": "種類",
      "driverLocked": "變更已存有檔案的目的地種類，會讓那些檔案無法存取。",
      "endpoint": "端點",
      "endpointDerived": "使用 AWS 本身時請留空——端點會由區域推導而來。",
      "name": "名稱",
      "namePlaceholder": "上傳用儲存貯體",
      "password": "密碼",
      "pathStyle": "路徑式定址",
      "pathStyleToggle": "以路徑而非主機名稱定址儲存貯體",
      "prefix": "前綴",
      "prefixHelper": "目的地內的一個資料夾。同一個儲存貯體上只有這裡不同的兩個目的地，會共用該儲存貯體但不共用命名空間。",
      "preset": "供應商",
      "presetHelper": "會填入端點、區域與定址方式。供應商無從得知的帳戶資訊會留空，由你自行填寫。",
      "publicBaseUrl": "公開基礎 URL",
      "publicBaseUrlHelper": "選填。這些物件不經 Adminium 也能讀取的位址——例如公開儲存貯體前方的 CDN。只有在欄位儲存連結時才會用到。",
      "region": "區域",
      "root": "目錄",
      "rootHelper": "此伺服器可寫入的絕對路徑——掛載的磁碟區或網路共用。不要填預設目錄，它已經是清單中的第一項。",
      "secretAccessKey": "祕密存取金鑰",
      "secretKept": "已儲存一組金鑰。兩個欄位都留空即保留它；兩個都填寫則會取代它。",
      "url": "集合 URL",
      "urlHelper": "Adminium 寫入的集合，依你的伺服器公開它的形式填寫。",
      "username": "使用者名稱"
    },
    "fileCount": "{count, plural, other {# 個檔案}}",
    "kind": {
      "archive": "已封存的稽核記錄批次",
      "branding": "伺服器標誌",
      "export": "資料匯出產生的檔案",
      "import": "上傳的 CSV 檔案及其錯誤報告",
      "schema": "匯入的結構描述檔案",
      "upload": "隨記錄保存的檔案"
    },
    "list": {
      "subtitle": "新檔案會存入預設目的地。既有檔案在你搬移之前都留在原處。",
      "title": "目的地"
    },
    "loadFailed": {
      "forbidden": "變更檔案的存放位置需要「管理儲存空間」權限。請聯絡管理員將該權限授予你的其中一個角色。",
      "title": "無法載入目的地"
    },
    "localDisk": "本伺服器的磁碟",
    "move": {
      "from": "來源",
      "kinds": "限定為",
      "kindsHelp": "全部不勾選代表搬移所有種類。上傳檔案是大家附加的檔案；其餘都是 Adminium 自己產生的產物。",
      "open": "搬移檔案…",
      "start": "開始搬移",
      "startedBody": "它以背景工作 {jobId} 執行，即使你離開此頁面也會繼續。下方的計數會隨著檔案抵達而變動——請重新載入以查看。",
      "startedTitle": "搬移已開始",
      "subtitle": "把每個檔案從一個目的地複製到另一個，然後忘記舊的副本。整個過程中下載都照常運作。",
      "title": "搬移檔案",
      "to": "目標"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO 或其他 S3 相容伺服器",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "儲存目的地",
    "secret": {
      "partialBody": "兩個欄位都填寫才會取代已儲存的憑證，兩個都清空則保留它。只填其中一個，會在你毫無察覺的情況下沿用舊的那組。",
      "partialTitle": "只填一半的憑證不算憑證"
    },
    "setDefault": "設為預設",
    "status": {
      "error": "無法連線",
      "ok": "可連線",
      "untested": "尚未測試"
    },
    "subtitle": "此執行個體存放上傳檔案、匯出檔與其他已儲存位元組的位置。",
    "test": {
      "button": "測試",
      "failed": "無法連線到此目的地",
      "ok": "{ms} 毫秒內連線成功",
      "unreachable": "無法執行測試"
    },
    "title": "儲存空間",
    "usedBytes": "已使用 {size}"
  },
  "tables": {
    "emptyBody": "此資料庫尚無任何資料表。您仍然可以繼續——建立資料表後，在此連線上使用「重新內省」即可將其匯入。",
    "emptyFileBody": "此結構描述檔未定義任何資料表。請返回並上傳其他檔案，或直接繼續。",
    "emptyFilter": "沒有符合篩選條件的資料表。",
    "emptyTitle": "找不到資料表",
    "highVolume": "高資料量",
    "highVolumeNote": "超過 100,000 列的資料表預設不勾選——維運類資料表很少適合放進儀表板。",
    "importNoCounts": "綱要檔案不含資料列數——在連接即時資料庫之前，此欄會顯示 —。",
    "joinHidden": "{count} 個關聯/系統資料表已預先隱藏——它們仍支撐多對多關聯。",
    "listLabel": "可納入的資料表",
    "pii": "PII",
    "search": "篩選資料表…",
    "subtitle": "選擇要納入的資料表。之後可隨時變更。",
    "title": "選擇資料表"
  },
  "test": {
    "errorTitle": "連線失敗",
    "hint": {
      "auth": "驗證失敗——請檢查 DSN 中的使用者名稱與密碼。",
      "hostUnreachable": "無法連上主機——請檢查主機名稱與連接埠，並確認資料庫接受來自本機的連線（將我們的 IP 加入允許清單）。",
      "metaPlacement": "該資料來源無法承載 Adminium 的中繼資料表——請改用獨立的中繼資料庫繼續。",
      "permission": "該角色已連線，但缺少讀取結構描述的權限——請為內省角色授予該結構描述的 USAGE 權限。",
      "timeout": "資料庫未及時回應——請檢查網路路徑與負載後重試。",
      "tls": "TLS 交涉失敗——請嘗試 sslmode=require，或上傳伺服器所需的 CA 憑證。",
      "unknown": "連線失敗——請核對 DSN 後重試。"
    },
    "log": {
      "connectFailed": "連線失敗。",
      "connected": "已連線（{latency} 毫秒）· 唯讀內省",
      "connecting": "正在建立安全連線…",
      "detected": "偵測到 {tables} 個資料表 · {columns} 欄",
      "found": "共找到 {tables} 個資料表 · {columns} 欄",
      "jobFailed": "內省失敗。",
      "mapping": "正在對應欄類型 → 輸入元件",
      "moreWarnings": "還有 {count} 則解析器警告",
      "networkFailed": "要求失敗——請檢查網路連線後重試。",
      "parsingFile": "正在解析 {file}…",
      "piiDone": "PII 掃描完成——預設遮罩 {count} 欄",
      "piiDoneUnknown": "PII 掃描完成",
      "piiScan": "正在掃描 PII 欄…",
      "readingFile": "正在讀取上傳的結構描述檔案…",
      "readingSchema": "正在讀取結構描述：public",
      "ready": "就緒",
      "relations": "正在偵測關聯…",
      "handoff": "已透過 Supabase 連線 · 只讀取結構描述"
    },
    "logLabel": "內省記錄",
    "retry": "重試",
    "subtitle": "正在內省資料表、欄與關聯。這需要幾秒鐘。",
    "title": "正在分析你的結構描述",
    "trust": "我們只讀取你的結構描述與資料，不會進行任何修改。"
  },
  "title": "Studio",
  "wizard": {
    "back": "返回",
    "bridgeAppliedBody": "由你的瀏覽器從 adminium.dev 直接交給本機——它從未被上傳到任何伺服器。請在下方核對後繼續。",
    "bridgeAppliedTitle": "已收到連線字串",
    "bridgeFailedBody": "它已被使用或已過期。請改為在下方貼上你的連線字串。",
    "bridgeFailedTitle": "無法使用這次交接",
    "continue": "繼續",
    "persistFailed": "無法儲存你的資料表選擇——請重試。",
    "persistFailedTitle": "儲存失敗",
    "progress": "設定進度",
    "startOver": {
      "action": "重新開始",
      "body": "這裡輸入的所有內容都會被清除，精靈將回到第一步。",
      "bodyCreated": "這裡輸入的所有內容都會被清除，精靈將回到第一步。Adminium 已建立的連線不會被刪除——它仍保留在「資料連線」中。",
      "confirm": "重新開始",
      "keep": "繼續",
      "title": "重新開始此精靈？"
    },
    "step": {
      "enrich": "豐富",
      "generate": "產生",
      "intent": "意圖",
      "meta": "中繼資料儲存",
      "source": "來源",
      "tables": "資料表",
      "test": "分析",
      "finish": "完成"
    },
    "title": "新增連線"
  },
  "lists": {
    "addValue": "新增值",
    "andMore": "另有 {count} 項",
    "builtin": "內建",
    "builtinCount": "{count} 個值",
    "builtinSubtitle": "Adminium 內附的清單。它在每台伺服器上都相同，名稱會以各人自己的語言顯示。",
    "cancel": "取消",
    "close": "關閉",
    "copiedFrom": "{key} 的副本",
    "copyTitle": "{name} 的副本",
    "create": "建立清單",
    "delete": "刪除",
    "deleteBody": "清單會被刪除。列中已儲存的值維持原樣——清單決定表單提供什麼，而不是欄位裡存著什麼。",
    "deleteTitle": "刪除 {name}？",
    "edit": "編輯",
    "editSubtitle": "使用此清單的欄位所接受的答案，依表單提供的順序排列。",
    "editTitle": "編輯 {name}",
    "emptyBody": "清單就是一個欄位所接受的一組答案。",
    "emptyTitle": "尚無清單",
    "errorUnknown": "操作未成功，請再試一次。",
    "inUseBody": "請先從 {columns} 移除它。",
    "inUseNone": "請先從使用它的欄位移除它。",
    "inUseTitle": "{name} 正被某個欄位使用",
    "issueBlank": "其中一個值是空的。請填寫或刪除該列。",
    "issueDuplicate": "「{value}」在清單中出現兩次。",
    "issueEmpty": "清單至少需要一個值。",
    "issueName": "為清單取個名稱。",
    "key": "索引鍵",
    "keyFixed": "規則以此名稱指向這份清單",
    "keyHelper": "規則與專案檔用來指向這份清單的名稱，之後無法變更。",
    "labelAt": "標籤 {n}",
    "labelPlaceholder": "人們讀到的文字",
    "makeCopy": "建立一份我可以編輯的副本",
    "moveDown": "將 {value} 下移",
    "moveUp": "將 {value} 上移",
    "name": "名稱",
    "namePlaceholder": "部門",
    "new": "新增清單",
    "removeValue": "移除 {value}",
    "save": "儲存變更",
    "storeLabel": "改為儲存標籤",
    "storeLabelHelp": "副本儲存代碼，例如 DE。「改為儲存標籤」則儲存它在這裡的名稱，例如「德國」——採用本伺服器的語言，自此生效。",
    "subtitle": "一個欄位所接受的答案：命名一次，處處可用。",
    "title": "清單",
    "valueAt": "值 {n}",
    "valueCount": "{count} 個值",
    "values": "值",
    "view": "檢視"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "請立即複製——之後將無法再次檢視。適用範圍：{summary}。",
      "bodyRevealable": "請立即複製——之後可在下方清單中再次顯示。適用範圍：{summary}。",
      "copied": "已複製",
      "copy": "複製",
      "titleNamed": "已建立 {name}"
    },
    "builder": {
      "auth": {
        "anon": "匿名",
        "authenticated": "已驗證",
        "label": "驗證要求",
        "service": "服務角色"
      },
      "cancel": "取消",
      "columns": {
        "all": "全部",
        "label": "公開的欄位",
        "none": "無"
      },
      "create": "建立端點",
      "delete": "刪除端點",
      "deleteRefused": "{count, plural, other {仍有 # 個金鑰在使用}}此端點：{names}。",
      "filters": {
        "add": "新增",
        "empty": "沒有篩選條件——來源中的每一列都可存取。",
        "label": "預設篩選條件",
        "remove": "移除篩選條件",
        "value": "值"
      },
      "footer": {
        "applyFirst": "請先套用或還原已編輯的定義。"
      },
      "methodUnsupported": "此來源無法支援 {method}：它沒有主鍵。",
      "methods": "方法",
      "op": {
        "between": "介於",
        "eq": "等於",
        "gt": "大於",
        "gte": "至少",
        "ilike": "包含（不分大小寫）",
        "in": "在清單中",
        "is_null": "為空",
        "like": "包含",
        "lt": "小於",
        "lte": "至多",
        "neq": "不等於",
        "not_null": "不為空",
        "today": "是今天",
        "fromToday": "從今天起"
      },
      "paging": {
        "asc": "遞增",
        "defaultLimit": "預設筆數上限",
        "desc": "遞減",
        "label": "分頁與排序",
        "maxLimit": "最大筆數上限",
        "orderBy": "排序依據"
      },
      "pane": {
        "apply": "套用到表單",
        "dirty": "已編輯——尚未套用",
        "format": "格式化",
        "label": "路由定義，JSON",
        "more": "{first}（另有 {n} 項）",
        "revert": "還原",
        "synced": "已與表單同步",
        "title": "路由定義"
      },
      "rate": {
        "hour": "小時",
        "label": "速率上限與回應",
        "minute": "分鐘",
        "per": "每",
        "requests": "請求數",
        "second": "秒"
      },
      "refused": {
        "keys": "儲存後將導致 {count, plural, other {# 個金鑰}}失效：{names}。"
      },
      "route": "路由",
      "routePlaceholder": "customers",
      "routeRename": "呼叫端必須改用新的路徑。",
      "save": "儲存變更",
      "shape": {
        "array": "純陣列",
        "label": "回應結構",
        "single": "單一物件",
        "wrapped": "包在 '{' data '}' 中"
      },
      "source": "來源資料表或檢視表",
      "subtitle": "以視覺化方式設定——Adminium 會替你撰寫路由定義",
      "titleEdit": "編輯端點",
      "titleNew": "新增端點"
    },
    "connection": {
      "label": "連線"
    },
    "create": "建立金鑰",
    "endpoints": {
      "col": {
        "auth": "驗證",
        "methods": "方法",
        "rate": "速率上限",
        "route": "路由"
      },
      "custom": "自訂",
      "edit": "編輯端點",
      "explore": "探索 API",
      "new": "新增端點",
      "subtitle": "依據你的結構描述產生。金鑰的適用範圍限定於這些端點。",
      "title": "端點",
      "unavailable": "無法使用"
    },
    "keys": {
      "col": {
        "access": "存取權限",
        "actions": "動作",
        "key": "金鑰",
        "lastUsed": "上次使用",
        "name": "名稱"
      },
      "count": "{n, plural, other {# 個金鑰}}",
      "empty": "沒有有效的金鑰。建立一個即可開始使用。",
      "hide": "隱藏金鑰",
      "kind": {
        "browser": "瀏覽器",
        "server": "伺服器",
        "app": "手機應用程式"
      },
      "never": "從未",
      "reveal": "顯示金鑰",
      "revoke": "撤銷",
      "revokeConfirm": {
        "body": "所有使用此金鑰的地方都會立即失效。此動作無法復原。",
        "confirm": "撤銷金鑰",
        "prompt": "輸入「{name}」以確認",
        "title": "要撤銷 {name} 嗎？"
      },
      "revokeFailed": "無法撤銷該金鑰，它仍然有效。",
      "title": "有效金鑰",
      "untitled": "未命名金鑰",
      "staffOnly": "僅限員工螢幕",
      "staffOnlyHint": "僅在擁有 {role} 角色的員工已登入的螢幕上回應。",
      "peak": "峰值 {reads}/{writes}",
      "peakHint": "在應用程式尖峰時，此金鑰每分鐘最多讀取 {reads} 次、寫入 {writes} 次；每位訪客獲得其中的十二分之一。"
    },
    "method": {
      "BATCH": {
        "desc": "批次插入或 upsert，最多 500 列",
        "title": "批次"
      },
      "DELETE": {
        "desc": "依主鍵移除一列",
        "title": "刪除"
      },
      "GET": {
        "desc": "列出多列並取得單筆記錄",
        "title": "讀取"
      },
      "PATCH": {
        "desc": "依主鍵部分更新一列",
        "title": "更新"
      },
      "POST": {
        "desc": "插入新的一列",
        "title": "建立"
      },
      "PUT": {
        "desc": "依主鍵取代整列",
        "title": "取代"
      }
    },
    "note": {
      "notRegistered": "此伺服器未啟用公開 API。請設定 ADMINIUM_PUBLIC_API_ORIGINS 並重新啟動——之後在這裡建立的金鑰就能使用。",
      "off": "公開 API 已關閉，因此目前所有金鑰都無法使用。",
      "offLink": "開啟伺服器設定"
    },
    "quick": {
      "body": "在 Authorization 標頭中帶入金鑰完成驗證。",
      "title": "快速開始"
    },
    "sheet": {
      "allMethods": "選取所有方法",
      "app": {
        "label": "應用程式",
        "none": "無"
      },
      "cancel": "取消",
      "clear": "清除",
      "close": "關閉",
      "count": "{permissions, plural, other {項權限}}，涵蓋 {endpoints, plural, other {# 個端點}}",
      "deselectAll": "全部取消選取",
      "edit": "編輯端點",
      "expires": {
        "d30": "30 天",
        "d90": "90 天",
        "label": "到期時間",
        "never": "永不到期"
      },
      "filter": "篩選端點",
      "focusMeta": "{source} · {rows} 列 · 筆數上限 {limit}，排序 {order}",
      "focusMetaNoRows": "{source} · 筆數上限 {limit}，排序 {order}",
      "footer": {
        "empty": "至少選取一個方法才能建立金鑰。",
        "more": "另有 {n} 項",
        "refused": "目前還無法建立此金鑰：{issue}",
        "summary": "此金鑰將可呼叫 {paths}"
      },
      "kind": {
        "browser": "瀏覽器",
        "label": "使用位置",
        "server": "伺服器"
      },
      "layout": {
        "label": "版面",
        "list": "清單",
        "panes": "分欄"
      },
      "name": {
        "label": "金鑰名稱",
        "placeholder": "例如：訂單同步 Worker"
      },
      "newEndpoint": "新增端點",
      "readOnly": "唯讀預設",
      "rowMeta": "{source} · {rows} 列",
      "rowMetaNoRows": "{source}",
      "selectAll": "全選",
      "selectAllShort": "全選",
      "submit": "建立金鑰",
      "subtitle": "選擇此金鑰可以呼叫的端點與方法",
      "title": "建立 API 金鑰",
      "toggleAll": "切換所有方法",
      "unsupported": "{count, plural, other {此路由未開放 {methods}。請編輯端點以啟用。}}"
    },
    "stats": {
      "endpoints": "端點",
      "keys": "有效金鑰",
      "requests": "請求數 · 24 小時"
    },
    "subtitle": "管理對伺服器的程式化存取",
    "summary": "{endpoints, plural, other {# 個端點}} · {methods, plural, other {# 個方法}}",
    "title": "API 金鑰與權杖"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} 暫時無法使用。",
      "body": "請稍後再試。"
    },
    "staff": {
      "appOff": "{app} 目前已關閉。",
      "sideOff": "{app} 的員工畫面已關閉。",
      "advice": "請你的經理在 {app} → 設定 中開啟。",
      "signOut": "登出",
      "noAccess": "此帳號無法開啟 {app}。",
      "noAccessAdvice": "請你的主管為你指派可以開啟 {app} 的角色。",
      "partsOff": "{app} 中目前沒有為你開啟的內容。",
      "partsOffAdvice": "你擁有的每個角色都屬於 {app} 中已關閉的部分。請讓你的主管開啟該部分，或為你指派其他角色。"
    },
    "notFound": {
      "title": "找不到頁面",
      "body": "此網址沒有內容。請檢查連結後再試一次。"
    },
    "moved": {
      "one": "{app} 已安裝在 {database} 上。",
      "other": "{app} 已安裝在其他資料庫上。",
      "body": "此網址屬於一個已被移除的副本。",
      "open": "在 {database} 上開啟 {app}",
      "hidden": "{app} 已搬移。",
      "signIn": "此網址已搬移；登入後可查看搬到了哪裡。",
      "signInLink": "登入",
      "noCopy": "此網址已搬移到此帳號無法開啟的副本。",
      "guest": "此網址已搬移。"
    },
    "hidden": {
      "title": "此頁面無法使用。"
    }
  },
  "appSettings": {
    "notInstalled": "此應用程式未安裝",
    "backToApps": "返回應用程式",
    "statusDisabled": "已停用",
    "statusUpdate": "有可用更新 · {version}",
    "statusActive": "正常運作",
    "version": "版本 {version} · 由 {publisher} 提供",
    "open": "開啟應用程式",
    "upToDate": "已是最新",
    "update": "更新",
    "saveFailed": "變更未儲存",
    "screens": "畫面組",
    "sideStaff": "員工畫面",
    "sideCustomer": "客戶畫面",
    "sideAppOff": "整個應用程式已關閉。",
    "staffOnHelp": "你的團隊使用自己的帳號在此登入。",
    "customerOnHelp": "客戶使用這些頁面。它們是公開的。",
    "staffOffHelp": "這些畫面不再提供。沒有刪除任何內容。",
    "customerOffHelp": "客戶會看到「暫不可用」。沒有刪除任何內容。",
    "sideSwitch": "{side}，開啟或關閉",
    "on": "開啟",
    "off": "關閉",
    "whereItLives": "所在位置",
    "ownAddress": "使用獨立位址",
    "insideDashboard": "在儀表板內",
    "copyAddress": "複製位址",
    "copied": "已複製",
    "copy": "複製",
    "addDomain": "新增網域",
    "preview": "預覽",
    "domainField": "網域",
    "addDomainSave": "新增",
    "data": "資料",
    "noTables": "此應用程式不使用任何資料表。",
    "rows": "{count, plural, other {# 列}}",
    "activity": {
      "staged": "由 {actor} 上傳",
      "installed": "由 {actor} 安裝",
      "updated": "由 {actor} 更新",
      "disabled": "由 {actor} 關閉",
      "enabled": "由 {actor} 開啟",
      "settings": "由 {actor} 變更設定",
      "domains": "由 {actor} 變更網域",
      "instances": "由 {actor} 變更執行個體",
      "renamed": "由 {actor} 重新命名資料表",
      "title": "動態",
      "none": "目前沒有。",
      "sampleAdded": "由 {actor} 新增範例資料",
      "sampleRemoved": "由 {actor} 移除範例資料",
      "addOn": "{actor} 設定了 {name}",
      "addOnUnnamed": "{actor} 設定了一個擴充功能",
      "installFailed": "{actor} 的安裝未完成",
      "updateFailed": "{actor} 的更新未完成",
      "other": "由 {actor} 變更"
    },
    "danger": "危險操作",
    "disabledNote": "應用程式已關閉。啟用後將完全恢復原樣。",
    "disableNote": "在所有地方隱藏此應用程式並停止其端點。不會刪除任何內容。",
    "enable": "啟用",
    "disable": "停用",
    "uninstallNote": "刪除應用程式的檔案和頁面。保留資料表和資料。",
    "uninstall": "解除安裝",
    "disableTitle": "停用 {app}？",
    "close": "關閉",
    "nothingDeleted": "不會刪除任何內容。",
    "enableBrings": "啟用後將完全恢復原樣。",
    "cancel": "取消",
    "disableLine1": "其選單區域對所有人隱藏。",
    "disableLine2": "其畫面和自有端點停止回應。",
    "disableLine3": "資料表、記錄和設定保持不變。",
    "crumb": "應用程式",
    "sampleLedger": "Adminium 的範例記錄清單",
    "customerApiOff": "這些頁面可以開啟，但無法讀取或儲存任何內容：公開 API 已關閉。請在 Studio › API 金鑰中開啟。",
    "customerNoAccess": "這些頁面可以開啟，但無法讀取或儲存任何內容：安裝應用程式時未啟用其公開存取。請更新應用程式並允許它。",
    "phone": "手機應用程式",
    "phoneLine": "此應用程式附有給顧客用的手機應用程式。Adminium 不會提供給任何人：它在手機上執行，並用專屬金鑰存取訪客可以存取的內容。關閉顧客畫面也會讓它停止。",
    "phoneBuild": "為應用程式商店建置的手機應用程式需要這台伺服器提供兩樣東西：手機連得到的伺服器位址，以及該應用程式的「手機應用程式」金鑰。",
    "phoneKeys": "開啟 API 金鑰"
  },
  "uninstall": {
    "files": "應用程式的檔案",
    "pages": "{count, plural, other {# 個頁面}}",
    "keys": "{count, plural, other {其 # 個瀏覽器金鑰}}",
    "settings": "其設定",
    "instance": "它套用的外觀和語言，恢復為原樣",
    "instanceLocked": "它變更了整個伺服器的外觀和語言。恢復它們需要變更伺服器設定的權限：請讓擁有該權限的人解除安裝此應用程式。",
    "hosts": "{count, plural, other {其 # 個網域}}",
    "tables": "{count, plural, other {# 個資料表及其全部記錄}}",
    "editedPages": "你編輯過的頁面會保留為一般頁面",
    "audit": "其在稽核記錄中的項目",
    "title": "解除安裝 {app}？",
    "close": "關閉",
    "planFailed": "無法讀取將被移除的內容",
    "removed": "移除",
    "kept": "保留",
    "roleCascade": "移除此角色會將其從 {members, plural, other {# 人}} 身上撤下，並刪除綁定到它的 {keys, plural, other {# 個 API 金鑰}}。這些金鑰會立即失效。",
    "dropTitle": "同時刪除其資料表和資料",
    "dropBody": "{count, plural, other {刪除它建立的 # 個資料表及其全部記錄。}}此操作無法復原。",
    "typeKey": "輸入應用程式的鍵 {key} 以確認。",
    "failed": "應用程式未解除安裝",
    "cancel": "取消",
    "confirmDrop": "解除安裝並刪除資料",
    "confirm": "解除安裝",
    "rules": "{count, plural, other {它的 # 條欄位規則}}",
    "sharedTables": "{app} 也在使用 {count, plural, other {# 個資料表}}，永不刪除：{tables}",
    "sharedSample": "它在共用資料表中的範例資料列會保留。請先移除範例資料以將其刪除。"
  },
  "sampleData": {
    "title": "範例資料",
    "add": "新增範例資料",
    "installNote": "在應用程式的資料表中加入一些範例記錄，方便你試用。可以一鍵移除。",
    "installAddOns": "隨它一起安裝的附加元件也會加入自己的範例資料（如果有）。已經安裝的附加元件維持原樣：可以在「附加元件」下加入它的範例資料。",
    "remove": "移除範例資料",
    "keptNotice": "{count, plural, other {保留了 # 筆範例記錄：你自己的記錄在使用它們，或你修改過它們。}}",
    "notLoaded": "未載入",
    "loadedCount": "已載入 · {count, plural, other {# 筆記錄}}",
    "loaded": "已載入 · {count, plural, other {# 筆記錄}} · {date}",
    "addSubtitle": "加入 {connection}",
    "close": "關閉",
    "addBodyNoConnection": "在應用程式的資料表中加入一些範例記錄。不會變動其他任何內容。",
    "addBody": "在應用程式的資料表中加入一些範例記錄。{connection} 中的其他內容不會變動。",
    "images": "圖片，加入檔案",
    "total": "合計",
    "records": "{count, plural, other {# 筆記錄}}",
    "none": "此應用程式沒有附帶範例資料",
    "adding": "正在新增範例資料",
    "addFailed": "範例資料未新增",
    "addFailedBody": "範例資料未新增。沒有寫入任何內容。",
    "cancel": "取消",
    "removeSubtitle": "{count, plural, other {{date} 新增的 # 筆記錄}}",
    "removeBody": "Adminium 記錄了它新增的每一筆記錄，因此只會移除這些記錄。",
    "planFailed": "無法讀取將要移除的內容",
    "removes": "將移除",
    "kept": "將保留",
    "usedBy": "{count, plural, other {被你自己的 # 筆記錄使用}}",
    "keepChanged": "保留我修改過的記錄",
    "changedList": "{count, plural, other {你編輯過的 # 筆範例記錄：{names}。}}",
    "removeFailed": "範例資料未移除",
    "removeConfirm": "移除",
    "banner": "範例資料已載入",
    "bannerRemove": "移除",
    "addOnAddBody": "在此擴充功能自己的資料表中加入幾筆範例記錄。不會更動其他任何內容。",
    "addOnNone": "此擴充功能未附帶範例資料"
  },
  "appPublicAccess": {
    "title": "公開存取",
    "intro": "此應用程式的客戶畫面需要：",
    "availability": "讀取 {table} 的空閒或已滿時段",
    "claim": "依 {fields} 查詢自己的 {table}",
    "claimByLink": "透過傳送給他們的連結查詢自己的 {table}",
    "create": "新增至 {table}",
    "update": "變更 {table}",
    "read": "讀取 {table}",
    "later": "將於日後版本提供",
    "allow": "允許此公開存取",
    "helper": "之後可以在 API 金鑰頁面縮小範圍。",
    "cannotGrant": "只有可管理 API 金鑰的人才能允許，因此此應用程式會在沒有它的情況下安裝。",
    "opensWithoutStaff": "讓任何持有連結的人無需員工登入即可開啟 {key} 金鑰讀取的內容",
    "warning": {
      "apiOff": "公開 API 已關閉，在開啟之前這些都不會回應。",
      "originSelf": "允許的來源不包含「self」，因此此應用程式在這台伺服器上的頁面無法呼叫它。",
      "timeZone": "此資料庫未設定時區，而公開 API 需要時區來處理日期與時間。",
      "noEmail": "尚未設定電子郵件，因此不會向客人寄送確認。",
      "noEmailSignIn": "尚未設定電子郵件，因此無法向任何人寄送登入連結。",
      "noPublicAddress": "此應用程式沒有公開位址，因此無法寄送登入連結。請將網域對應到其客戶畫面，或設定伺服器的公開位址。",
      "currency": "此資料庫未設定貨幣，因此應用程式的金額在儀表板上以美元顯示，在其郵件中不帶貨幣。請在 Studio › 連線 › 區域設定中設定。"
    },
    "createConfirmed": "新增至 {table}，並收到確認郵件",
    "phoneKey": "為該應用程式的手機應用程式提供專屬金鑰，用於訪客原本就可以存取的內容。它只能在手機應用程式中使用，不能在網頁中使用。"
  },
  "addOnNeeded": {
    "appDisabled": "已關閉——仍然需要它",
    "appInstalling": "安裝尚未完成——仍然需要它",
    "close": "關閉",
    "confirm": {
      "switchOff": "仍然關閉",
      "uninstall": "仍然解除安裝"
    },
    "lead": {
      "feature": "{app} 的 {features} 將關閉。",
      "switchOff": "無法為 {app} 關閉 {addOn}。{app} 需要它。",
      "uninstall": "無法解除安裝 {addOn}。{count, plural, other {{apps} 需要它。}}"
    },
    "note": {
      "feature": "{apps} 的其餘部分不需要它也能運作。",
      "switchOff": "若要關閉它，請先解除安裝 {app}。",
      "uninstall": "若要解除安裝它，請先解除安裝 {apps}。"
    },
    "openApp": "開啟 {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "為 {app} 關閉",
      "switchOffAsk": "為 {app} 關閉？",
      "uninstall": "解除安裝 {addOn}",
      "uninstallAsk": "解除安裝 {addOn}？"
    },
    "useFeature": "{app}（用於：{features}）",
    "useRequired": "{app}（必要）",
    "useSuggested": "{app}（建議）",
    "usedBy": "使用者",
    "usedByLine": "使用者：{apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "{apps} 也在使用",
    "block": {
      "download": "請先下載 {addOn}：它在附加元件目錄中，尚未在此伺服器上。",
      "noVersion": "{app} 需要 {addOn} {version}，但這裡沒有這樣的版本。",
      "problem": "無法隨 {app} 安裝 {addOn}。原因見其所在列。",
      "tooOld": "{app} 需要 {addOn} {version}。",
      "unavailable": "{app} 需要 {addOn}，但這裡無法取得。",
      "untick": "這裡無法將 {addOn} 與 {app} 一起使用。取消勾選即可在不含它的情況下安裝 {app}。"
    },
    "card": {
      "connect": "連接",
      "connected": "已將 {addOn} 連接到 {app}",
      "consentConnect": "它將連接到 {app}。",
      "featureOff": "{features} 已關閉：在安裝並連接 {addOn} 之前，其頁面不會出現在側邊欄中。",
      "install": "安裝",
      "installed": "已安裝 {addOn} 並連接到 {app}",
      "metaAbsent": "未安裝 · v{version} · {source}",
      "metaInstalled": "已安裝 · v{version} · {source}",
      "metaOld": "已安裝 · v{version}",
      "metaUnavailable": "未安裝 · {source}",
      "notConnected": "未連接到 {app}",
      "openSettings": "開啟其設定"
    },
    "done": {
      "installed": "{count, plural, other {同時安裝了：{names}。設定位於 {addOns} 中。}}",
      "updated": "{count, plural, other {同時更新了：{names}。設定位於 {addOns} 中。}}"
    },
    "download": "下載",
    "downloading": "正在下載… {pct}%",
    "grant": "{roles} 將能變更其設定，這些設定由它服務的所有應用程式共用。",
    "howTo": "如何新增附加元件",
    "intro": "{count, plural, other {{app} 可搭配以下附加元件使用。}}",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} 需要 {version} 或更新版本",
    "needsRange": "{app} 需要 {range}",
    "orLater": "{version} 或更新版本",
    "pill": {
      "feature": "用於：{features}",
      "required": "必要",
      "suggested": "建議"
    },
    "plan": {
      "creates": "{count, plural, other {將在 {connection} 中建立 {count} 張資料表：{tables}}}"
    },
    "running": {
      "attach": "正在連接 {addOn}",
      "connected": "已連接",
      "install": "正在安裝 {addOn}",
      "update": "正在更新 {addOn}"
    },
    "shared": "附加元件是共用的。你安裝的其他應用程式也可以使用它們。",
    "source": {
      "bundled": "隨 Adminium 附帶",
      "catalog": "來自附加元件目錄",
      "none": "此 Adminium 未附帶，附加元件目錄中也沒有可用的版本",
      "off": "此 Adminium 未附帶，且附加元件目錄已關閉",
      "upload": "已上傳到此 Adminium"
    },
    "status": {
      "attached": "已連接到 {app}",
      "downloadFirst": "從附加元件目錄下載後即會安裝",
      "tooOld": "已安裝 v{installed}——{need}",
      "unavailable": "{addOn} 在此 Adminium 上無法使用",
      "willConnect": "已安裝 · v{version} · 將連接到 {app}",
      "willInstall": "將被安裝",
      "wontConnect": "已安裝 · v{version} · 不會連接"
    },
    "stopped": {
      "atAddOns": "安裝所需的附加元件失敗，因此之後的步驟皆未執行。"
    },
    "title": "附加元件",
    "uninstall": {
      "kept": "{addOn} 將保持安裝。如果沒有其他項目使用它，可在「附加元件」中解除安裝。",
      "link": "它與 {addOn} 的連接"
    },
    "updateToo": "一併更新",
    "roleTables": {
      "summary": "{count, plural, other {{app} 的角色可存取它的 # 張資料表。查看它們讀取與變更的內容。}}",
      "unchecked": "{addOn} 尚未安裝在此伺服器上，因此這裡顯示的是 {app} 要求的內容。附加元件可能允許的更少。",
      "everyColumn": "所有欄位",
      "reads": "讀取 {columns}",
      "readsAll": "讀取所有欄位",
      "changes": "變更 {columns}",
      "changesAll": "變更所有欄位",
      "adds": "新增資料列，填寫 {columns}",
      "addsAll": "新增資料列，可填寫任何欄位",
      "notOffered": "未授予：{addOn} 不與任何應用程式共用此資料表。",
      "keptBack": "未授予：{addOn} 將此資料表留給自己使用。",
      "unknown": "未授予：{addOn} 沒有這樣的資料表或欄位。",
      "allowsLess": "未授予：{addOn} 允許的更少。",
      "notGiven": "已要求但未授予：{what}",
      "wider": "此版本新增：{what}",
      "updateTitle": "角色可取得更多附加元件資料表的權限",
      "updateBody": "此版本讓這些角色可以對屬於附加元件的資料表做更多操作。更新即表示允許。",
      "action": {
        "read": "讀取",
        "create": "新增資料列",
        "update": "變更資料列",
        "readPii": "查看個人資訊",
        "delete": "刪除列"
      },
      "keyShown": "讀取時也會顯示每列的鍵。指向其他列的連結只有在列出時才會顯示。",
      "othersTitle": "應用程式的角色可取得附加元件資料表的更多權限",
      "othersBody": "該附加元件的新版本讓這些角色可以對它的資料表做更多操作。繼續即表示允許。",
      "appRoles": "{app} 的角色",
      "seesPii": "可查看所讀內容中的個人資訊",
      "removes": "刪除列"
    }
  },
  "featurePage": {
    "ask": "管理應用程式的人員可以安裝它。",
    "body": "{count, plural, other {此頁面只能搭配此應用程式在這裡尚未擁有的附加元件使用，因此不在側邊欄中。附加元件安裝並連接到應用程式後，它就會回來。}}",
    "open": "開啟應用程式的設定",
    "title": "{page} 需要附加元件"
  },
  "appParts": {
    "title": "組成部分",
    "help": "關閉這家企業用不到的部分。已關閉的部分沒有頁面、規則和角色；其記錄會保留。",
    "onePage": "1 個頁面",
    "pages": "{n} 個頁面",
    "oneRule": "1 條規則已開啟",
    "rules": "{n} 條規則已開啟",
    "roles": "角色：{roles}",
    "leftOut": "尚未設定。在「附加元件」中連接 {addOns} 後即會加入。",
    "waiting": "在「附加元件」中連接 {addOns} 之前保持關閉。",
    "always": "一律開啟",
    "needs": "需要附加元件",
    "switch": "{part}，開啟或關閉",
    "on": "開",
    "off": "關",
    "dialogClose": "關閉",
    "cancel": "取消",
    "onDialog": {
      "title": "開啟「{part}」？",
      "back": "其頁面、規則和角色會立即恢復，無需更新或重新啟動。",
      "noCatchUp": "關閉期間發生的事情不會補做：其規則當時沒有執行，現在也不會為錯過的內容執行。",
      "confirm": "開啟"
    },
    "offDialog": {
      "title": "關閉「{part}」？",
      "stops": "其頁面會從選單中移除，規則停止，角色在重新開啟前不授予任何權限。",
      "stays": "其記錄會保留。其他部分中讀取這些記錄的角色仍可讀取。",
      "open": "其中目前未完成的：",
      "openRows": "{table} 中有 {n} 筆未完成",
      "oneRule": "1 條已開啟的規則將停止",
      "rules": "{n} 條已開啟的規則將停止",
      "oneStranded": "將有 1 人沒有任何已開啟的內容",
      "stranded": "將有 {n} 人沒有任何已開啟的內容",
      "nothingOpen": "其中目前沒有未完成的內容。",
      "confirm": "關閉"
    },
    "installHelp": "選擇開始使用 {app} 的哪些部分。之後可在應用程式設定中隨時開啟或關閉任何一個。",
    "installTick": "開始時啟用「{part}」",
    "installAlways": "一律開啟",
    "installWaiting": "正在等待附加元件 {addOns}。",
    "installCount": "{count, plural, other {共 # 個部分。}}",
    "installCountFixed": "{count, plural, other {共 # 個部分。}}{fixed}{always, plural, other {一律包含在內。}}",
    "groupAddOn": "附加元件",
    "groupTicked": "已在「附加元件」中勾選：下面的部分隨之加入。",
    "groupWaiting": "未在「附加元件」中勾選：下面的部分在等待它。請在那裡勾選，或稍後連接後再加入。",
    "groupConnected": "已連接：下面的部分與它搭配使用。",
    "groupNotConnected": "未連接：下面的部分在等待它。在「附加元件」中連接後即會加入。",
    "installStranded": "{roles}{count, plural, other {在這些部分下沒有可開啟的內容。}}",
    "willMake": "將建立",
    "willMakeCounts": "{tables, plural, other {# 個資料表}}、{roles, plural, other {# 個角色}}、{rules, plural, other {# 條規則}}"
  },
  "installMaps": {
    "title": "地圖",
    "tick": "顯示地圖（使用 OpenFreeMap）",
    "note": "每個人的瀏覽器會從地圖伺服器取得地圖圖片。伺服器只知道正在查看哪個區域，不會得知你的任何記錄。這是此處所有應用程式共用的一個開關。",
    "tickHost": "顯示地圖（使用 {host}）"
  },
  "settingsMaps": {
    "title": "地圖",
    "subtitle": "是否顯示地圖，以及會詢問哪些伺服器。",
    "saveFailed": "無法儲存。請再試一次。",
    "loadFailed": "無法讀取這些設定。請重新載入頁面。",
    "reload": {
      "title": "地圖已開啟。重新載入後即可看到。",
      "body": "地圖關閉時已開啟的頁面不能存取地圖伺服器。請在這裡以及其他開啟的分頁中重新載入。",
      "cta": "重新載入本頁"
    },
    "maps": {
      "heading": "顯示地圖",
      "sees": "地圖由畫面上那部分世界的圖片繪成。每位員工的瀏覽器從地圖伺服器取得這些圖片，伺服器會得知此人的網路位址和所查看的區域。紀錄、姓名或你的圖釘位置絕不會傳送給它。",
      "server": "地圖伺服器：{host}。由執行本伺服器的人透過 ADMINIUM_MAP_SERVER 設定，不能在這裡變更。",
      "serverNone": "地圖伺服器：無。",
      "off": "地圖關閉時，原本顯示地圖的位置會顯示同樣地點的清單，不會詢問任何外部伺服器。",
      "whyDesktop": "桌面應用程式不需連網即可使用，不顯示外部地圖。原本顯示地圖的位置會顯示清單。",
      "whyEnvOff": "執行本伺服器的人已為它關閉地圖（ADMINIUM_MAP_SERVER=off），所以這個開關沒有作用。"
    },
    "routes": {
      "heading": "沿道路的路線",
      "sees": "開啟時，本伺服器會向路線伺服器詢問一條路線各停靠點之間的走法，並依序把停靠點位置傳給它。它會得知本伺服器的位址，但絕不會得知員工的位址、姓名或紀錄。",
      "server": "路線伺服器：{host}。由執行本伺服器的人透過 ADMINIUM_ROUTING_SERVER 設定。",
      "serverNone": "路線伺服器：無。",
      "off": "關閉時，距離是在本伺服器上算出的直線距離，並標為「約」。不會向外部詢問任何內容。",
      "whyEnvOff": "執行本伺服器的人已關閉路線伺服器（ADMINIUM_ROUTING_SERVER=off，或用 ADMINIUM_NETWORK_FEATURES=off 關閉所有對外請求），所以這個開關沒有作用。"
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "連接到 Stripe",
      "connectsPaypal": "連接到 PayPal",
      "connectsSquare": "連接到 Square",
      "notLoaded": "此附加元件未載入，因此無法檢查它的金鑰。",
      "notLoadedBody": "付款服務只會從 Adminium 能夠擔保的套件載入：隨此版本附帶的套件，或從目錄下載的套件。",
      "paypalOnce": "PayPal 只出現一次：透過此卡片，而不是在 Stripe 頁面上。",
      "fixAddressFirst": "請先修正上方的網址：在此之前，線上付款保持關閉。",
      "readersOnly": "用於櫃檯的讀卡機。在此儲存其金鑰，然後在「讀卡機」中以測試或正式模式配對每台讀卡機。"
    },
    "reach": {
      "badge": {
        "networkOff": "離線運作",
        "thisComputer": "僅限本機",
        "notSet": "未設定",
        "private": "私人網路",
        "https": "需要 https",
        "proxy": "代理設定",
        "reachable": "可連線"
      },
      "problem": {
        "networkOff": "此伺服器設定為不連網運作，因此無法接受線上付款。",
        "thisComputer": "此伺服器只在這台電腦上執行。客戶無法連到它。",
        "notSet": "此伺服器尚無公開網址。",
        "private": "只有您自己網路中的人才能連到此網址。",
        "https": "付款頁面需要 https。請先讓此伺服器透過 HTTPS 提供服務。",
        "proxy": "此伺服器位於一個隱藏客戶位址的代理之後。請開啟 ADMINIUM_TRUST_PROXY。"
      },
      "fix": {
        "networkOff": "在伺服器上設定 ADMINIUM_NETWORK_FEATURES=on，重新啟動後再檢查一次。",
        "thisComputer": "請在擁有公開 https 網址的伺服器上執行 Adminium，然後在那裡設定付款。",
        "notSet": "加入人們開啟此伺服器所用的網址。它就是「寄件者」卡片中的「郵件連結中的網址」。",
        "private": "為此伺服器設定一個公開 https 網址，並在「寄件者」中把它設為「郵件連結中的網址」。",
        "https": "HTTPS 可用後，在「寄件者」中把網址改為 https 網址。",
        "proxy": "在伺服器上設定 ADMINIUM_TRUST_PROXY=on，重新啟動後再檢查一次。"
      },
      "heading": "客戶能連到此伺服器嗎？",
      "ok": "客戶可以連到此伺服器。",
      "address": "此伺服器的公開網址：",
      "change": "變更",
      "current": "目前的值",
      "notSetValue": "未設定",
      "still": "這裡仍可使用：手動付款方式、記錄付款、刷卡終端機記錄。",
      "setAddress": "設定網址",
      "checkAgain": "重新檢查",
      "portTitle": "該網址帶有連接埠",
      "portBody": "PayPal 只會把 Webhook 傳送到 443 連接埠。請使用不帶連接埠的網址。",
      "fixLabel": "解決方法："
    },
    "step": {
      "paypal": {
        "testKey": "沙盒應用程式",
        "testWebhook": "沙盒 Webhook",
        "liveKey": "正式應用程式"
      },
      "path": "選擇如何建立您的 Stripe 金鑰",
      "testKey": "測試金鑰",
      "testWebhook": "測試 Webhook",
      "testPayment": "傳送測試付款",
      "liveKey": "正式金鑰",
      "liveWebhook": "正式 Webhook",
      "livePayment": "第一筆正式付款已入帳"
    },
    "field": {
      "testKey": "測試金鑰",
      "liveKey": "正式金鑰",
      "signingSecret": "簽章密鑰",
      "clientId": "用戶端 ID",
      "secret": "密鑰",
      "webhookId": "Webhook ID",
      "testKeyPrompt": "貼上以 rk_test_ 開頭的金鑰",
      "liveKeyPrompt": "貼上以 rk_live_ 開頭的金鑰",
      "signingSecretPrompt": "貼上 Stripe 中該端點頁面上的簽章密鑰。它以 whsec_ 開頭。",
      "webhookIdPrompt": "PayPal 會在該 Webhook 的頁面上顯示它。Adminium 需要它來確認訊息確實來自 PayPal。",
      "savedWhen": "儲存於 {when}",
      "replace": "取代",
      "save": "儲存",
      "checkAndSave": "檢查並儲存",
      "cancel": "取消",
      "notSet": "未設定",
      "saving": "正在儲存…",
      "checking": "正在與 {provider} 核對…"
    },
    "refused": {
      "secretKey": "這是一個秘密金鑰 (sk_)。Stripe 要求外掛不要使用它。請改為建立一個受限金鑰。",
      "publishableKey": "這是一個可公開金鑰 (pk_)。請改為貼上受限金鑰 (rk_)。",
      "webhookSecretInKey": "這是一個 Webhook 密鑰 (whsec_)。它應填在下方的 Webhook 卡片中。",
      "keyInSecret": "這是金鑰，不是簽章密鑰。請貼上端點頁面上以 whsec_ 開頭的簽章密鑰。",
      "liveInTest": "這是正式金鑰。此欄位用於測試金鑰。",
      "testInLive": "這是測試金鑰。此欄位用於正式金鑰。",
      "notRestricted": "這不是受限金鑰。受限金鑰以 rk_test_ 或 rk_live_ 開頭。",
      "notSigningSecret": "這不是簽章密鑰。簽章密鑰以 whsec_ 開頭。",
      "hasSpaces": "您貼上的內容中有空格或換行。請只貼上一個值。",
      "empty": "請先貼上一個值。",
      "networkOff": "此伺服器設定為不連網運作，因此無法連接任何付款服務。",
      "desktop": "桌面應用程式只能手動記錄付款：客戶無法連到這台電腦。"
    },
    "error": {
      "unknown": "操作未成功。請重試。"
    },
    "copied": "已複製",
    "copy": "複製",
    "check": {
      "missing": "{provider} 表示此金鑰缺少：{list}。請在 {provider} 中編輯該金鑰，然後重新貼上。",
      "ok": "{provider} 已接受此金鑰。檢查於 {when}。",
      "failed": "{provider} 無法檢查此金鑰。",
      "again": "檢查",
      "liveInTest": "這個金鑰用於正式付款，而此欄位用於測試金鑰。",
      "testInLive": "這個金鑰用於測試付款，而此欄位用於正式金鑰。"
    },
    "webhook": {
      "noAddress": "此伺服器需要先有公開網址。",
      "copyAddress": "複製 Webhook 網址",
      "events": "在 {provider} 中勾選這些事件",
      "copyEvent": "複製 {event}",
      "snapshot": "選擇 Snapshot 負載。",
      "stripeListen": "stripe listen 印出的密鑰是另一個。",
      "arrived": "第一個事件於 {when} 到達，已核驗。",
      "noLiveEvent": "還沒有正式事件到達。",
      "nothing": "還沒有任何內容到達此網址。如果您已建立端點，請檢查您的代理是否放行。",
      "last": "最近一次事件 {when}，已核驗。",
      "badLive": "過去一小時內收到 {count, plural, other {# 個事件}}，但簽章不符。這是端點頁面上用於正式模式的密鑰嗎？",
      "badTest": "過去一小時內收到 {count, plural, other {# 個事件}}，但簽章不符。這是端點頁面上用於測試模式的密鑰嗎？",
      "caught": "Adminium 在 {when} 發現了一筆沒有任何 Webhook 通知過的付款。Webhook 沒有到達此伺服器。",
      "slowed": "本月 Adminium 會減少檢查 {provider} 的次數：它已用掉 {provider} 允許讀取次數的一半。",
      "moved": "webhook 位址已變更。請在 {provider} 更新：",
      "headingTestStripe": "測試 Webhook（Stripe 稱之為 Webhook 端點）",
      "headingLiveStripe": "正式 Webhook（Stripe 稱之為 Webhook 端點）",
      "headingTest": "測試 Webhook",
      "headingLive": "正式 Webhook",
      "headingSandbox": "沙盒 Webhook",
      "addressTest": "測試 Webhook 網址",
      "addressLive": "正式 Webhook 網址",
      "addressSandbox": "沙盒 Webhook 網址"
    },
    "mode": {
      "test": "測試",
      "live": "正式"
    },
    "access": {
      "sessionsWrite": "發起付款，並結束不再需要的付款",
      "sessionsRead": "查看付款的結果",
      "intentsRead": "查看已收取的金額",
      "refundsWrite": "辦理退款（在 Stripe 中，此權限也允許變更扣款）",
      "eventsRead": "找回 Webhook 遺失的付款",
      "disputesRead": "顯示爭議",
      "methodsRead": "查看您開啟了哪些付款方式",
      "accountRead": "顯示該金鑰屬於哪個 Stripe 帳戶",
      "webhooksRead": "檢查您的正式 Webhook",
      "heading": "金鑰需要的權限",
      "note": "兩種方式都只給金鑰這些權限。其餘全部保持為「無」。",
      "access": "權限",
      "why": "用途",
      "where": "在 Stripe 中的位置",
      "optional": "（選用）"
    },
    "path": {
      "app": {
        "step1": "安裝 Node.js 22 或更新版本",
        "step2": "安裝 Stripe CLI",
        "title": "使用您自己的 Stripe App（Stripe 建議的方式）",
        "desc": "您只需用 Stripe 命令列工具把一個小應用程式上傳到您自己的 Stripe 帳戶一次。它會建立一個權限與下方完全一致的金鑰。",
        "download": "下載應用程式範本",
        "note": "在測試帳戶上傳一次，在正式帳戶再上傳一次。",
        "create": "執行 {command}，它提出的問題隨意回答即可",
        "copy": "把下載的範本中的 {file} 複製到 {folder} 資料夾，取代其中原有的檔案",
        "upload": "先執行 {first}，再執行 {second}",
        "install": "在 Stripe 控制台中安裝該應用程式，開啟 View API keys，複製以 {prefix} 開頭的金鑰"
      },
      "hand": {
        "step1": "在 Stripe 控制台中開啟「開發人員 → API 金鑰」",
        "step2": "選擇「建立受限金鑰」",
        "step3": "將其命名為 Adminium",
        "step4": "依下方清單設定權限。其餘全部保持為「無」。",
        "step5": "建立金鑰並複製",
        "title": "在 Stripe 控制台中手動建立（無需終端機）",
        "desc": "自己建立一個帶有下方權限的受限金鑰。Stripe 較建議使用應用程式，但這樣也可以。"
      }
    },
    "alarm": {
      "refused": "{provider} 拒絕了該金鑰。它可能已被撤銷，或應用程式已被解除安裝。",
      "permission": "{provider} 拒絕了該金鑰：它缺少一項權限。",
      "paused": "在儲存可用的金鑰之前，付款已暫停。",
      "account": "{provider} 帳戶於 {when} 由 {from} 變為 {to}，操作人：{by}。",
      "bank": "銀行轉帳的銀行資訊於 {when} 被變更，操作人：{by}。",
      "address": "您的付款網址於 {when} 由 {from} 變為 {to}，操作人：{by}。請在 Stripe 和 PayPal 更新 Webhook 網址。",
      "heading": "收款去向已變更",
      "emailed": "所有管理付款的人都已收到電子郵件。",
      "gotIt": "我知道了"
    },
    "stop": {
      "label": "停止新付款",
      "desc": "不會再開始新的付款。Adminium 會保留金鑰，以完成等待中的付款並辦理退款。",
      "confirmTitle": "停止新付款？",
      "confirmBody": "在您再次關閉此項之前，客戶無法透過 {service} 發起付款。已在進行的付款仍會完成，退款也照常可用。",
      "cancel": "繼續接受付款",
      "confirm": "停止新付款",
      "badge": "新付款已停止"
    },
    "close": "關閉",
    "checklist": {
      "heading": "設定清單",
      "progress": "已完成 {done}/{total} · 您的進度會被保留",
      "done": "已完成"
    },
    "title": "付款",
    "subtitle": "為發票和其他記錄收款。錢會直接進入您自己的 Stripe 或 PayPal 帳戶；Adminium 從不經手。",
    "tab": {
      "setup": "設定",
      "ways": "付款方式",
      "payables": "可付款的內容",
      "page": "付款頁面",
      "activity": "動態",
      "apps": "應用程式",
      "readers": "讀卡機"
    },
    "loadFailed": "無法載入付款",
    "forbidden": "查看付款需要「設定付款」或「查看付款活動」權限。",
    "viewOnly": "您可以查看付款的設定，但不能變更。",
    "noServices": "尚未安裝任何付款服務。請在「附加元件」中安裝 Card payments 或 Wallet payments，然後在此設定。",
    "ways": {
      "anyCountry": "任何國家",
      "anyCurrency": "任何貨幣",
      "between": "{min} 至 {max}",
      "fromMin": "從 {min} 起",
      "upToMax": "最多 {max}",
      "onlyForLine": "僅限 {list}",
      "previewTitle": "客戶看到的內容",
      "previewHelp": "選擇一位客戶來檢查您的規則。",
      "country": "國家",
      "currency": "貨幣",
      "amount": "金額",
      "amountInvalid": "請輸入金額，例如 120.00。",
      "previewChecking": "正在檢查…",
      "previewNone": "{country} 的客戶為一張發票支付 {amount} 時看到：沒有可用的付款方式。",
      "previewSees": "{country} 的客戶為一張發票支付 {amount} 時看到：{list}。",
      "rulesKickerHand": "規則 · 線下",
      "rulesKicker": "規則",
      "countries": "國家",
      "countriesHelp": "兩個字母的代碼，例如 DE。留空表示任何國家。",
      "removeChip": "移除 {item}",
      "addCountry": "新增國家",
      "currencies": "貨幣",
      "currenciesHelp": "三個字母的代碼，例如 EUR。留空表示任何貨幣。",
      "addCurrency": "新增貨幣",
      "smallest": "最小金額",
      "none": "無",
      "largest": "最大金額",
      "onlyFor": "僅限",
      "onlyForHelp": "全部不勾選，即對每筆可付款的記錄都提供。",
      "countrySource": "國家從哪裡來",
      "countrySourceNoShop": "客戶的國家欄。對沒有國家的客戶，請在「付款頁面」分頁中設定商店所在國家。",
      "countrySourceShop": "客戶的國家欄；為空時使用商店所在國家（{country}）。",
      "cancel": "取消",
      "saveRules": "儲存規則",
      "bankTitle": "銀行轉帳",
      "bankKicker": "設定 · 線下",
      "bankEach": "每種貨幣都有自己的帳戶。",
      "removeAccount": "移除 {currency} 帳戶",
      "holder": "帳戶持有人",
      "iban": "IBAN",
      "accountNumber": "帳號",
      "accountNumberHelp": "僅在沒有 IBAN 時填寫。",
      "bic": "BIC",
      "sortCode": "分行代碼（英國）",
      "bank": "銀行",
      "bankShown": "以 {currency} 付款的客戶會在付款頁面看到這些資訊。",
      "addAccount": "新增帳戶",
      "note": "告訴客戶的話",
      "noteHelp": "例如：請以發票號碼作為付款附言。",
      "bankIncomplete": "每個帳戶都需要持有人，以及 IBAN 或帳號。",
      "saveBank": "儲存銀行資訊",
      "on": "開",
      "off": "關",
      "tagHand": "線下",
      "followsCards": "它跟隨信用卡：無法在單筆付款中單獨移除。請在 Stripe 控制台中關閉它。",
      "noAccounts": "還沒有銀行帳戶：客戶看不到可以付款的帳戶。",
      "accounts": "{list} 的帳戶",
      "editDetails": "編輯資訊",
      "editRulesOf": "編輯 {way} 的規則",
      "editRules": "編輯規則",
      "moveUp": "上移 {way}",
      "moveDown": "下移 {way}",
      "remove": "移除 {way}",
      "from": "來自 {provider}",
      "providerNote": "這些已在您的 {provider} 控制台中開啟。對每位客戶，最終由 {provider} 決定。",
      "addFromProvider": "新增 {provider} 已開啟的付款方式",
      "noneFromProvider": "還沒有列出來自 {provider} 的付款方式。",
      "onlyShape": "基於發票格式的發票",
      "onlyDocument": "在「發票」頁面建立的發票",
      "emptyTitle": "還沒有付款方式。",
      "emptyBody": "在「設定」中連接 Stripe 或 PayPal，或新增一種線下付款方式。",
      "byHand": "線下",
      "byHandNote": "客戶在 Adminium 之外付款的方式。款項入帳後由員工記錄。",
      "noManual": "還沒有線下付款方式。",
      "addHand": "新增線下付款方式",
      "choose": "請選擇…",
      "add": "新增"
    },
    "loading": "正在載入…",
    "payables": {
      "issue": {
        "table": "無法讓此資料表可付款：它是私人的、未包含在結構描述中，或已不存在。",
        "noColumn": "欄 {column} 已不在資料表中。請另選一欄。",
        "notMoney": "{column} 中的金額 Adminium 無法精確計算。請選擇整數欄或小數欄。",
        "unit": "請說明 {column} 存的是整額還是分。",
        "decimals": "{column} 的小數位數少於該貨幣所需。請另選一欄。",
        "currency": "此連線未設定貨幣。請選擇貨幣欄或一種固定貨幣，或在連線的地區設定中設定貨幣。",
        "unique": "請選擇每筆付款都唯一的那一欄。",
        "methodValues": "請說明每種付款方式在 {column} 中如何書寫。",
        "statusChoice": "{column} 沒有值清單。請選擇帶有自身值清單的狀態欄。",
        "statusWritable": "Adminium 不能設定 {column}：它是鍵、連結、由 Adminium 計算，或屬於個人資料。",
        "statusValue": "{column} 中沒有這個值。請從清單中選擇一個。",
        "personal": "{column} 屬於個人資料，永遠不會在付款頁面上顯示。",
        "methodValueUnknown": "{column} 中沒有這個值。請為每種付款方式從清單中選擇一個。"
      },
      "may": {
        "read": "您需要讀取 {table} 的權限才能設定它。",
        "update": "您需要編輯 {table} 的權限才能設定它。",
        "rowLimit": "您只能看到 {table} 的部分列，因此無法讓它的每一列都可付款。",
        "create": "您需要在付款資料表中新增列的權限才能設定它。",
        "columnLimit": "您只能讀取或修改 {table} 的部分欄，因此無法設定它。"
      },
      "method": {
        "card": "信用卡和電子錢包",
        "bank": "銀行扣款和轉帳",
        "other": "任何其他線上方式"
      },
      "chooseColumn": "選擇一欄",
      "step1": "應付多少",
      "step2": "付款記在哪裡",
      "step3": "付款頁面顯示什麼",
      "setUpTable": "設定一個資料表",
      "chooseTableTitle": "選擇一個資料表",
      "connection": "連線",
      "chooseConnection": "選擇一個連線",
      "table": "資料表",
      "chooseTable": "選擇一個資料表",
      "amount": "金額",
      "unitQuestion": "12000 是「一萬二千」還是「120.00」？",
      "wholeAmounts": "整額",
      "wholeHelp": "12000 就是一萬二千。",
      "cents": "分",
      "centsHelp": "12000 就是一百二十。",
      "currency": "貨幣",
      "currencyConnection": "連線的貨幣",
      "currencyColumn": "來自某一欄",
      "currencyFixed": "一律為一種貨幣",
      "currencyColumnLabel": "貨幣欄",
      "currencyCode": "貨幣代碼",
      "label": "客戶認得的編號",
      "kept": "由 Adminium 保存付款",
      "keptHelp": "Adminium 將每筆付款記在對應的列上。您的資料表維持不變。",
      "own": "此資料表有自己的付款資料表",
      "ownHelp": "每筆付款都會作為一列寫入您選擇的資料表。",
      "paymentsTable": "付款資料表",
      "link": "指向記錄的欄",
      "date": "日期",
      "wayToPay": "付款方式",
      "methodValues": "每種付款方式的寫法",
      "note": "備註",
      "voided": "作廢標記",
      "unique": "每筆付款唯一",
      "uniqueHelp": "Adminium 用它來確保一筆付款不會被寫入兩次。",
      "ownUnit": "付款資料表的計數單位",
      "balance": "{table} 的餘額欄",
      "balanceNeeded": "自己保存付款的資料表需要指明餘額欄，否則已付款的記錄看起來仍然欠款。",
      "optional": "選填",
      "statusPaid": "全額付清時，將狀態設為",
      "statusColumn": "狀態欄",
      "statusPaidValue": "全額付清時的值",
      "statusRefunded": "全額退款時，將狀態設為",
      "statusNoValues": "請為此欄設定值清單（在資料表的結構中），才能將其用作狀態。",
      "leaveAsIs": "保持不變",
      "pageFields": "允許在付款頁面顯示的欄",
      "personal": "個人資料：永不顯示",
      "amountShown": "金額和貨幣一律顯示。",
      "email": "客戶電子郵件（用於傳送付款連結）",
      "country": "客戶國家",
      "countryHelp": "供「付款方式」中的規則使用。",
      "preview": "預覽",
      "previewOf": "來自 {table} 的三列",
      "previewSummary": "{count, plural, other {# 個問題}}",
      "previewWaiting": "選擇金額以查看三列。",
      "previewIncomplete": "完成上方的選擇即可查看三列。",
      "becomes": "付清後，{column} 變為 {value}",
      "back": "返回",
      "stepOf": "第 {step} 步，共 3 步",
      "next": "下一步",
      "turnOn": "開啟付款",
      "needsSaving": "需要重新設定",
      "on": "可付款",
      "paused": "已暫停",
      "intoOwn": "寫入其自己的付款資料表",
      "keptShort": "由 Adminium 保存付款",
      "pauseLabel": "{table} 的付款",
      "stop": "停止",
      "stopTitle": "停止 {table} 的付款？",
      "stopBody": "它的列將無法再付款，已經傳送的付款連結也會失效。已完成的付款仍會保留記錄。",
      "keep": "保持可付款",
      "title": "可付款的內容",
      "intro": "客戶可以透過付款連結為這些資料表中的一列付款。",
      "setUp": "設定一個資料表",
      "done": "{table} 現在可以付款了。",
      "empty": "還沒有可付款的資料表。請設定一個，或安裝一個基於發票格式的應用程式。",
      "canBePaid": "可付款",
      "actions": "動作",
      "ready": "就緒",
      "builtOn": "基於發票格式",
      "needsUpdate": "基於發票格式。線上付款需要更新該應用程式；線下付款可以使用。",
      "previewHidden": "只有可以設定此資料表的人才能看到這些列。",
      "fromApp": "來自 {app} · 在「應用程式」中開啟和關閉"
    },
    "page": {
      "logoType": "標誌必須是 PNG、JPEG 或 WebP 圖片。",
      "saved": "付款頁面已儲存",
      "title": "客戶看到的內容",
      "intro": "每個付款頁面上的名稱、標誌和聯絡方式。",
      "shopName": "商店名稱",
      "shopNameNeeded": "付款頁面需要一個名稱。",
      "logo": "標誌",
      "noLogo": "還沒有標誌",
      "logoUploaded": "標誌已上傳",
      "upload": "上傳標誌",
      "removeLogo": "移除標誌",
      "logoHelp": "PNG、JPEG 或 WebP。正方形效果最好。",
      "email": "聯絡電子郵件",
      "emailInvalid": "請輸入地址，例如 hello@example.com。",
      "phone": "聯絡電話",
      "country": "商店所在國家",
      "countryHelp": "兩個字母的代碼，例如 DE。不知道客戶所在國家時，「付款方式」中的規則會使用它。",
      "countryInvalid": "請輸入兩個字母的代碼，例如 DE。",
      "lines": "在付款頁面上顯示發票明細",
      "providerBranding": "在 Stripe 頁面上，客戶還會看到您在 Stripe 控制台中設定的名稱和標誌。",
      "logoPending": "標誌已上傳。儲存後才會在付款頁面上使用。",
      "where": "客戶在哪裡付款",
      "whereStaff": "（您的員工網址）",
      "whereCustomer": "（您的客戶網址）",
      "whereNote": "付款連結一律使用您在此處選擇的網址。",
      "whereNone": "請先設定此伺服器的公開網址：付款連結需要一個客戶能連上的網址。",
      "previewTitle": "預覽 · 發票",
      "previewFrame": "付款頁面預覽",
      "openPreview": "開啟完整預覽",
      "previewNote": "僅限員工。它使用模擬的付款服務，不會移轉任何金錢。",
      "previewFailed": "無法開啟完整預覽。請重試。"
    },
    "way": {
      "card": "信用卡",
      "sepa": "SEPA 直接扣款",
      "bankTransfer": "銀行轉帳",
      "cashOnDelivery": "貨到付款",
      "other": "其他線下付款方式",
      "acssDebit": "預先授權扣款（加拿大）",
      "stripeTransfer": "銀行轉帳（Stripe）",
      "krCard": "韓國信用卡",
      "crypto": "加密貨幣"
    },
    "test": {
      "title": "傳送測試付款",
      "intro": "在新分頁中為一張 {amount} 的模擬發票開啟付款頁面。",
      "send": "傳送測試付款",
      "waitingStripe": "正在等待付款頁面上的付款。請使用 Stripe 測試卡 {card}。",
      "waitingPaypal": "正在等待付款頁面上的付款。測試付款需要沙盒買家帳戶的登入資訊：請在 PayPal 開發者網站上前往 Testing tools → Sandbox accounts。",
      "again": "再次開啟付款頁面",
      "took": "{service} 收取了 {amount}（測試）",
      "webhook": "Webhook 已到達",
      "noWebhook": "沒有收到 Webhook：付款是透過查詢找到的",
      "wouldRecord": "將會記錄的內容：一筆 {amount} 的付款。",
      "wouldRecordWith": "將會記錄的內容：一筆 {amount} 的付款，{paidWith}。",
      "nothingWritten": "沒有在您的資料表中寫入任何內容。",
      "noWay": "只有在「付款方式」中開啟了一種方式後，客戶才會看到此服務。",
      "openWays": "開啟「付款方式」"
    },
    "activity": {
      "state": {
        "started": "已開始",
        "paid": "已付款",
        "waiting": "等待銀行確認",
        "failed": "未成功",
        "expired": "已過期",
        "refunded": "已退款",
        "refundFailed": "退款失敗",
        "disputed": "有爭議"
      },
      "service": {
        "demo": "示範服務"
      },
      "way": {
        "card": "信用卡",
        "sepa": "SEPA 直接扣款"
      },
      "noRecord": "已不存在的紀錄",
      "flag": {
        "notRecorded": "已在 {service} 付款，但未記錄：{record} · {amount}。",
        "moreThanDue": "已付款，但超過目前應付金額：{service} 就 {record} 扣取了 {taken}。",
        "otherCurrency": "已付款，但幣別不同：{service} 扣取了 {taken}，發票金額為 {asked}。",
        "otherCurrencyRecord": "已付款，但幣別不同：{service} 扣取了 {taken}，{record} 要求 {asked}。",
        "amountDiffers": "已付款，但金額不符：{service} 扣取了 {taken}，發票金額為 {asked}。",
        "amountDiffersRecord": "已付款，但金額不符：{service} 扣取了 {taken}，{record} 要求 {asked}。",
        "refundedThereNoRecord": "已在 {service} 主控台中退款：{amount}。已記錄。",
        "refundedThere": "已在 {service} 主控台中退款：{record} 的 {amount}。已記錄。",
        "refundNotWritten": "已退款 {amount}，但暫時無法寫入 {record}。系統會自動重試。",
        "refundRecordGone": "已退款 {amount}，但所退的付款已不在 {record} 中。未寫入任何內容。",
        "refundPastPaid": "{record} 的退款現已超過已付金額。紀錄顯示已付金額為已退款，不會更多。",
        "refundOtherCurrency": "已在 {service} 退款 {amount}，幣別與 {record} 的付款幣別不同。未寫入紀錄。",
        "voided": "發票作廢後才付款：{record} · {amount}。",
        "voidedRecord": "紀錄刪除或作廢後才付款：{record} · {amount}。",
        "modeMismatch": "未採信：{service} 對 {record} · {amount} 的回應來自另一種模式（測試或正式）。未記錄任何內容。",
        "paidTwice": "重複付款：{record} · {amount} 的一筆付款抵達時，另一筆付款正在處理中。兩筆都已記錄。",
        "waitingLong": "已等待銀行確認 {days} 天：{record} · {amount}。",
        "waitingLongWay": "已等待銀行確認 {days} 天：{record} · {amount}（{way}）。",
        "statusRefused": "已付款並記錄，但 {record} 未變為已付款狀態：{reason} 請在其應用程式中變更，或退款。",
        "recordChanged": "一筆已記錄的付款有了變化：{record} · {amount} 的紀錄已與先前不同。",
        "disputed": "有爭議：{record} · {amount}。請在 {service} 主控台中回覆。",
        "disputeLost": "爭議敗訴：{record} 的 {amount} 已退回客戶。已記為退款。",
        "refundOwed": "待退款：{record} · {amount} 已取消，但退款沒有自動開始。請退還，或標記為已檢查。"
      },
      "why": {
        "alreadyPaid": "該發票已全額付清。",
        "alreadyPaidRecord": "該紀錄已全額付清。",
        "notTaken": "{service} 未說明扣取的金額。",
        "notSent": "該發票尚未寄出。",
        "refused": "其資料表未接受這筆付款。"
      },
      "story": {
        "refundThere": "已在 {service} 主控台中退款：{amount}",
        "refundDispute": "爭議敗訴 — {amount} 已退回給客戶",
        "refundStarted": "已開始退款 {amount}",
        "refunded": "{service} 顯示：已退款",
        "refundFailed": "{service} 顯示：退款失敗",
        "refundApplied": "紀錄的餘額已隨之更新",
        "startedFor": "以 {amount} 開始",
        "started": "已開始",
        "onPayPage": "等待客戶在 {service} 頁面上完成付款",
        "waiting": "{service} 顯示：等待銀行確認",
        "failed": "{service} 顯示：未成功",
        "nothingTaken": "未扣取任何款項",
        "expired": "{service} 付款在完成前已過期",
        "left": "客戶離開了 {service} 頁面",
        "abandoned": "付款頁面從未被開啟",
        "paidAmount": "{service} 顯示：已付 {amount}",
        "paid": "{service} 顯示：已付款",
        "recorded": "已記錄",
        "notRecorded": "未記錄：需要查看",
        "disputed": "持卡人提出了爭議",
        "disputeAnswer": "請在 {service} 主控台中回覆",
        "disputeClosed": "爭議已結束。結果請在 {service} 主控台中查看。",
        "disputeWon": "爭議已勝訴。",
        "disputeLost": "爭議敗訴：款項已退回客戶。",
        "refundDisputeWon": "爭議勝訴 — {amount} 已退回",
        "refundAuto": "免費取消後已自動退款：{amount}",
        "refundInApp": "已從應用程式自己的退款發起 {amount} 的退款"
      },
      "checkedBy": "由 {name} 核對",
      "someone": "某人",
      "checkedByNote": "由 {name} 核對 · {note}",
      "checkedByYou": "由您核對",
      "checkedByYouNote": "由您核對 · {note}",
      "markChecked": "標記為已核對",
      "toast": {
        "checked": "已標記為已核對",
        "copied": "已複製",
        "copyFailed": "無法複製。請選取文字後複製。",
        "downloaded": "已下載 {file}",
        "exportFailed": "無法匯出。請重試。",
        "refundRequested": "已申請退款 {amount}。",
        "refundFailed": "退款 {amount} 失敗：{reason}"
      },
      "cancel": "取消",
      "noteRequired": "備註（必填）",
      "note": "備註",
      "noteHelp": "此備註會保留在這一列，所有能查看動態的人都看得到。",
      "notePlaceholder": "您核對了什麼？",
      "noteNeeded": "請寫下您核對了什麼。",
      "needsLook": "需要查看",
      "nothingNeedsLook": "沒有需要查看的項目。",
      "silentNever": "尚未收到來自 {service} 的 webhook。Adminium 透過向 {service} 查詢找到了一筆付款。",
      "silent": "已有 {hours, plural, other {#}} 小時未收到來自 {service} 的 webhook。Adminium 透過向 {service} 查詢找到了一筆付款。",
      "openSetup": "開啟設定",
      "loadFailed": "無法載入付款",
      "tryAgain": "重試",
      "refundOf": "退款",
      "id": {
        "attempt": "嘗試 ID",
        "checkout": "{service} 結帳 ID",
        "payment": "{service} 付款 ID",
        "refund": "{service} 退款 ID"
      },
      "payment": "付款",
      "close": "關閉",
      "col": {
        "way": "付款方式",
        "service": "服務",
        "record": "紀錄",
        "when": "時間",
        "what": "內容",
        "amount": "金額",
        "state": "狀態",
        "mode": "測試或正式"
      },
      "whatHappened": "經過",
      "ids": "ID",
      "copyId": "複製{label}",
      "all": "全部動態",
      "allSub": "付款嘗試、付款與退款",
      "filter": {
        "state": "狀態",
        "allStates": "全部狀態",
        "service": "服務",
        "allServices": "全部服務",
        "way": "付款方式",
        "allWays": "全部方式",
        "mode": "測試 / 正式",
        "allModes": "測試與正式",
        "from": "從",
        "to": "至"
      },
      "export": "匯出 CSV",
      "loading": "正在載入付款",
      "noMatch": "沒有符合這些篩選條件的付款。",
      "clearFilters": "清除篩選",
      "emptyTitle": "尚無付款。",
      "emptyBody": "客戶付款後，會顯示在這裡。",
      "older": "載入較早的付款",
      "viewOnly": "您可以檢視付款。如需處理，請聯絡管理付款的人員。",
      "countLabel": "{count, plural, other {# 項需要查看}}",
      "refundAmount": "退款 {amount}",
      "refund": "退款"
    },
    "live": {
      "ready": "正式金鑰可用",
      "readyBody": "開啟正式付款後，客戶將進行真實付款，所有測試連結隨即失效。",
      "on": "正式模式已開啟",
      "firstPayment": "首筆正式付款已於 {when} 到達",
      "unproven": "正式模式已開啟，但 webhook 尚未確認。",
      "unprovenBody": "在首個正式事件到達前，Adminium 會更頻繁地查詢 {provider}。",
      "turnOff": "關閉正式付款",
      "turnOn": "開啟正式付款",
      "confirmTitle": "開啟真實付款？",
      "confirmBody": "客戶將透過 {provider} 支付真實款項。所有測試連結將失效，仍開啟的測試付款頁面將被關閉。"
    },
    "disconnect": {
      "title": "中斷 {provider}？",
      "waiting": "{count, plural, other {# 筆付款}}仍在等待銀行",
      "refundable": "{count, plural, other {# 筆付款}}仍可退款",
      "choice": "要做什麼",
      "stop": "停止新付款",
      "stopBody": "不再開始新付款。Adminium 會保留金鑰，以完成等待中的付款並辦理退款。",
      "remove": "刪除金鑰",
      "removeBody": "從此伺服器刪除 {provider} 的金鑰。之後 Adminium 將無法完成付款或辦理退款。",
      "removeWaiting": "{count, plural, other {# 筆付款}}仍在等待銀行。仍要刪除金鑰嗎？這些付款需要手動處理。",
      "settle": "是的，刪除金鑰並手動處理這 {count, plural, other {# 筆付款}}",
      "roll": "在此刪除金鑰不會在 {provider} 作廢它。為安全起見，請在 {provider} 的控制台中更換金鑰。",
      "cancel": "取消",
      "typeName": "輸入 {provider} 以確認"
    },
    "menu": {
      "check": "再次檢查金鑰",
      "disconnect": "中斷…"
    },
    "clock": {
      "title": "此伺服器的時鐘與 {provider} 的時鐘相差 {seconds} 秒。",
      "body": "請自動設定伺服器時間（NTP）。超過五分鐘，來自 {provider} 的付款訊息將被拒絕。"
    },
    "menuLabel": "{service} 的更多操作",
    "apps": {
      "title": "可以收款的應用程式",
      "sub": "每個可以請客戶付款的已安裝應用程式。在你開啟之前，付款保持關閉。",
      "line": "客戶付款項目：{tables}",
      "needsUpdate": "更新該應用程式以重新收款。",
      "connectFirst": "請先連接一個支付服務",
      "canTake": "可以收款",
      "on": "開",
      "off": "關",
      "confirmTitle": "為 {app} 開啟付款？",
      "confirmBody": "{app} 將透過你連接的支付服務請客戶線上付款。你可以隨時關閉。",
      "cancel": "取消",
      "switchOn": "開啟",
      "toastOn": "{app} 的付款已開啟。",
      "toastOff": "{app} 的付款已關閉。",
      "empty": "還沒有已安裝的應用程式收款。",
      "viewOnly": "你可以查看付款。請讓管理付款的人來操作。",
      "tryAsCustomer": "以客戶身分試用 {app}"
    },
    "publicPaused": {
      "title": "來自你的應用程式的付款已暫停，直到 {time}",
      "body": "一小時內有來自許多位址的卡片被拒絕，看起來有人在測試被盜的卡片。在此期間，你的應用程式會提供其他付款方式；你傳送的付款連結仍可使用。",
      "resume": "立即恢復"
    },
    "rehearsal": {
      "title": "測試 · 演練開啟至 {time}",
      "body": "你在應用程式中建立的訂單是範例資料，並以測試付款支付。它們的電子郵件會寄給你。「移除範例資料」會把它們全部刪除。",
      "stop": "停止演練"
    },
    "readers": {
      "pairTitle": "配對讀卡機",
      "service": "服務",
      "mode": "模式",
      "test": "測試",
      "live": "正式",
      "name": "名稱",
      "namePh": "前台",
      "location": "位置",
      "enterCode": "輸入讀卡機顯示的代碼",
      "showCode": "在讀卡機上輸入此代碼，然後按「完成」：{code}",
      "waiting": "讀卡機尚未接受代碼。",
      "next": "下一步",
      "done": "完成",
      "lastSeen": "上次在線 {when}",
      "online": "在線",
      "offline": "離線",
      "unpair": "取消配對",
      "viewOnly": "配對讀卡機需要「設定付款」權限。",
      "title": "讀卡機",
      "sub": "櫃檯上的讀卡機。每台收銀機在自己的設定中選擇讀卡機。",
      "pair": "配對讀卡機",
      "empty": "尚未配對讀卡機。"
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, other {# 個文件正在等待附加元件更新}}",
      "item": "{document}：{addOn} 目前還無法產生它。{addOn} 更新後即會產生。"
    }
  },
  "privacy": {
    "erasedPerson": "已刪除的人員",
    "notice": {
      "httpsOnly": "請使用以 https 開頭的網址，例如 https://www.example.com/privacy。",
      "loadFailed": "無法載入隱私設定。請重試。",
      "saved": "已儲存",
      "saveFailed": "隱私聲明未儲存。請重試。",
      "unset": "請填寫這兩項：表單、聊天和 Cookie 橫幅上線後，它們會顯示在其中。",
      "heading": "隱私聲明",
      "name": "企業名稱",
      "namePlaceholder": "你公司的法定名稱",
      "url": "隱私聲明網址",
      "help": "顯示在每個表單、聊天和 Cookie 橫幅中。",
      "save": "儲存",
      "dpo": "資料隱私聯絡人（選填）",
      "dpoPlaceholder": "privacy@your-company.com",
      "dpoHelp": "人們就其資料寫信聯絡的人，例如您的資料隱私負責人。會寫在告知被找到的人其資料來源的電子郵件中。",
      "dpoError": "請使用一個電子郵件地址，例如 privacy@example.com。",
      "peopleFoundHeading": "您的隱私聲明還必須寫明",
      "peopleFoundSources": "{addOn} 保留人們的工作資料。請說明資料來自何處：",
      "peopleFoundWebsite": "公司自己的網站",
      "peopleFoundRecipients": "以及誰會收到所搜尋的內容：{hosts}"
    },
    "person": {
      "locked": "此伺服器無法讀取其地址金鑰（其密鑰已變更），因此無法尋找或刪除任何人。請聯絡執行此伺服器的人。",
      "staffAddress": "此地址屬於這裡的一名員工。只有管理整台伺服器隱私的人才能查詢或刪除它。",
      "copyOf": "{label}（其副本）",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "同意記錄",
        "stopList": "禁止寄送郵件名單",
        "campaignMail": "活動郵件",
        "campaignFailures": "寄送失敗的活動郵件",
        "documents": "文件",
        "invoices": "發票",
        "payments": "付款",
        "paymentEvents": "支付服務的訊息",
        "automationRuns": "規則執行",
        "notifications": "發給員工的通知",
        "files": "其列上的檔案",
        "appRows": "應用程式中的列",
        "answers": "表單回覆",
        "invitations": "問卷邀請",
        "answerFiles": "隨表單回覆傳送的檔案",
        "reviews": "評價"
      },
      "onList": "是",
      "rows": "{count, plural, other {# 列}}",
      "entries": "{count, plural, other {# 筆}}",
      "group": {
        "gave": "他們提供給你的",
        "agreed": "他們同意或要求的",
        "held": "企業保留的有關他們的內容"
      },
      "notAddress": "這不是電子郵件地址。請輸入類似 name@company.com 的地址。",
      "findFailed": "搜尋未完成。請重試。",
      "downloadQueued": "正在產生下載。準備好後會顯示在「下載」下。",
      "downloadFailed": "無法要求下載。請重試。",
      "q": "電子郵件地址",
      "find": "尋找",
      "done": "已刪除。已記入稽核紀錄。",
      "filesFailed": "{count, plural, other {有 # 個檔案無法從儲存空間刪除。再次刪除即可重試。}}",
      "none": "此地址沒有任何內容。",
      "noneSub": "請檢查拼字，或嘗試此人使用過的其他地址。",
      "audit": "開啟稽核紀錄",
      "nameAt": "{name} · {company}",
      "openLabel": "開啟{what}",
      "open": "開啟",
      "download": "全部下載",
      "downloadSub": "包含 JSON 和 CSV 檔案的 .zip。",
      "erase": "刪除…",
      "answers": "{count, plural, other {# 筆回覆}}",
      "invitations": "{count, plural, other {# 份邀請}}",
      "files": "{count, plural, other {# 個檔案}}",
      "chats": "{count, plural, other {# 個對話}}",
      "chatMessages": "{count, plural, other {# 則訊息}}",
      "reviews": "{count, plural, other {# 則評價}}"
    },
    "erase": {
      "goes": {
        "people": "{label} 中的 {count, plural, other {# 列}}",
        "copy": "{label} 中的 {count, plural, other {# 份副本}}",
        "outbox": "{label} 中的 {count, plural, other {# 封郵件}}",
        "consent": "{count, plural, other {# 筆同意記錄}}",
        "campaignMail": "{count, plural, other {# 封活動郵件}}",
        "files": "{count, plural, other {# 個檔案}}",
        "answers": "{label} 中的 {count, plural, other {# 筆表單回覆}}",
        "invitations": "{label} 中的 {count, plural, other {# 份問卷邀請}}，保留但不含地址",
        "answerFiles": "{label} 中隨表單回覆傳送的 {count, plural, other {# 個檔案}}",
        "chats": "{label} 中的 {count, plural, other {# 個聊天對話}}，連同其訊息",
        "foundPeople": "{label} 中關於其被找到之處的 {count, plural, other {# 筆紀錄}}，以及告知其本人的電子郵件",
        "reviews": "{label} 中的 {count, plural, other {# 則評價}}，保留但不含姓名"
      },
      "stays": {
        "forGood": "永久保留。",
        "days": "{count, plural, other {保留 # 天。}}",
        "doNotEmail": "其地址會以代碼形式保留在禁止寄送郵件名單中，確保永不再寄郵件給對方。",
        "lawHealth": "{label} 中的 {count, plural, other {# 列}}，因為衛生法規要求保留。",
        "lawContract": "{label} 中的 {count, plural, other {# 列}}，因為合約要求保留。",
        "lawSafety": "{label} 中的 {count, plural, other {# 列}}，因為安全法規要求保留。",
        "lawTax": "{label} 中的 {count, plural, other {# 列}}，因為稅法要求保留。",
        "documents": "{count, plural, other {# 份文件，保持寄出時的樣子。}}",
        "invoices": "{count, plural, other {# 張發票，因為稅法要求保留。}}",
        "payments": "{count, plural, other {# 筆付款紀錄。}}",
        "paymentEvents": "{count, plural, other {# 則來自支付服務的訊息。}}",
        "automationRuns": "{count, plural, other {規則歷史中的 # 次規則執行。}}",
        "notifications": "{count, plural, other {# 則發給員工的通知。}}",
        "campaignFailures": "{count, plural, other {# 次失敗的活動寄送，與活動的寄送紀錄一起保留。}}",
        "exports": "員工從表格匯出的資料可能包含其內容，直到每個匯出到期。"
      },
      "mismatch": "地址不一致。請重新輸入。",
      "failed": "刪除未完成。再次刪除即可完成：已完成的部分保持完成。",
      "title": "刪除有關此人的所有內容？",
      "cancel": "取消",
      "previewFailed": "無法確定刪除會產生什麼結果。請關閉後重試。",
      "loading": "正在確定將刪除的內容…",
      "goesLabel": "將刪除",
      "nothingGoes": "應用程式的表格和郵件中沒有任何內容：只有「將保留」下列出的內容。",
      "staysLabel": "將保留",
      "leftLabel": "保持原樣",
      "leftSub": "這些欄無法清空，因此其中的內容會保留：",
      "leftRows": "{count, plural, other {# 列}}",
      "confirm": "輸入地址以確認",
      "eraseForGood": "永久刪除"
    },
    "title": "隱私與公開頁面",
    "tab": {
      "notice": "隱私聲明",
      "person": "某個人的資料",
      "keeping": "保留期限"
    },
    "keeping": {
      "consentHistory": "同意記錄",
      "untilErased": "保留至此人被刪除",
      "consentWhy": "保留，因為它證明了此人同意或要求過什麼",
      "doNotEmail": "禁止寄送郵件名單",
      "forGood": "永久保留",
      "doNotEmailWhy": "此人被刪除後以代碼形式保留，確保永不再寄郵件給對方",
      "loadFailed": "無法載入保留期限。請重試。",
      "heading": "保留期限",
      "sub": "到期後，每一項都會被刪除。",
      "what": "內容",
      "keptFor": "保留時長",
      "answers": "表單回覆 — {addOn}",
      "answersMonths": "{count, plural, other {保留 # 個月}}",
      "answersUntilRemoved": "保留到有人刪除為止",
      "answersWhy": "在 {addOn} 的設定中設定。較舊的回覆每晚刪除。",
      "chatConversations": "聊天對話 — {addOn}",
      "chatMonths": "{count, plural, other {保留 # 個月}}",
      "chatUntilRemoved": "保留到有人刪除為止",
      "chatWhy": "在 {addOn} 的設定中設定。較舊的對話連同訊息每晚刪除。",
      "views": "檢視次數",
      "viewsWhy": "您的到達頁面和表單每天的檢視次數。較早的日期每晚刪除。",
      "visits": "訪客看過的頁面",
      "visitsWhy": "在「依訪客」模式下，單一訪客看過的頁面。較早的造訪每晚刪除，並隨此人全部刪除。",
      "viewsMonths": "{count, plural, other {# 個月}}",
      "viewsKeptFor": "保留時間：{what}",
      "viewsSave": "儲存",
      "viewsSaved": "已儲存",
      "viewsSaveFailed": "保留時間未儲存。請再試一次。",
      "foundPeople": "找到的人 — {addOn}",
      "foundPeopleYears": "{count, plural, other {保留 # 年}}",
      "foundPeopleWhy": "在 {addOn} 的設定中設定，自找到之時或其最後一次來信時起算。到期前仍未被告知資料來源的人，屆時會被刪除。"
    },
    "downloads": {
      "processing": "正在產生…",
      "ready": "就緒",
      "failed": "失敗",
      "expired": "已過期",
      "heading": "下載",
      "sub": "只有你能下載這些檔案。每個檔案到期後都會被刪除。",
      "asked": "要求於 {when}",
      "until": "有效至 {when}",
      "getLabel": "下載 {when} 要求的檔案",
      "get": "下載"
    },
    "hub": {
      "heading": "隱私與公開頁面",
      "body": "你的隱私聲明、某個人的資料，以及各類內容保留多久。",
      "cta": "開啟隱私"
    },
    "websites": {
      "tab": "您的網站",
      "listHeading": "可以顯示您的表單和聊天的網站",
      "addedBy": "由 {name} 新增 · {date}",
      "addedOn": "新增於 {date}",
      "remove": "移除",
      "removeLabel": "移除 {url}",
      "removed": "已移除 {url}",
      "removeFailed": "未能移除 {url}。請再試一次。",
      "none": "目前沒有。只有當某個網站在此清單中時，表單才會顯示在該網站上。",
      "addLabel": "新增網站",
      "addHelp": "每行一個網站，以 https:// 開頭。",
      "add": "新增",
      "added": "已新增",
      "addFailed": "未能新增這些網站。請再試一次。",
      "line": {
        "onePerLine": "每行一個網站，不要用 *",
        "https": "請使用 https://",
        "address": "不是網站位址",
        "path": "只要位址，不要路徑",
        "self": "這是本伺服器自己的位址",
        "listed": "已在清單中",
        "ok": "可以新增"
      },
      "tooMany": "清單最多容納 {max} 個網站。請先移除一個。",
      "note": "清單中的網站可以在框架中顯示您的表單和聊天，但永遠無法存取您的資料。",
      "embedHeading": "放到您的網站上",
      "copy": "複製",
      "copied": "已複製",
      "copyLabel": "複製載入程式碼行",
      "embedLine": "然後在您想要的位置加入表單或聊天。每個表單的「分享」分頁中都有它自己的程式碼行。",
      "loadFailed": "未能載入網站。請再試一次。",
      "reach": {
        "heading": "訪客能連到您的公開頁面嗎？",
        "checked": "檢查於 {when}",
        "ok": "訪客可以連到 {origin}",
        "badge": {
          "reachable": "可連線",
          "proxy": "代理設定",
          "noAddress": "沒有位址"
        },
        "proxy": "本伺服器位於一個隱藏訪客位址的代理之後，因此表單的限制無法生效。請設定 {setting}。",
        "ask": "請讓執行此伺服器的人進行設定並重新啟動。",
        "noAddress": "本伺服器沒有公開的 https 位址。表單、聊天和取消訂閱連結都需要它。",
        "address": "本伺服器的公開位址：",
        "notSet": "（未設定）",
        "setIt": "前往設定",
        "checkAgain": "重新檢查",
        "loadFailed": "無法檢查訪客能否連到此伺服器。請再試一次。"
      }
    },
    "reach": {
      "proxyUnchecked": "如果訪客透過代理或負載平衡器連到這台伺服器，在伺服器被設定為信任它之前，他們會看到「無法使用」。你的主機服務商的指南會說明如何設定。"
    },
    "counting": {
      "tab": "訪客統計",
      "loadFailed": "無法載入訪客統計。請再試一次。",
      "heading": "如何統計訪客",
      "sub": "在您的到達頁面和表單上。聊天不列入統計。",
      "offTitle": "關閉",
      "offDesc": "不統計任何內容。",
      "countsTitle": "僅統計次數",
      "countsDesc": "每個頁面和每個步驟被檢視的次數。不使用 Cookie，不顯示橫幅。這些是檢視次數，不是人數；已知的機器人不列入。",
      "visitorTitle": "依訪客",
      "visitorDesc": "記住某位訪客看過您的哪些頁面，若對方傳送表單，就將其與對方連結。先以橫幅詢問；對方同意之前不保存任何內容。",
      "default": "預設",
      "needsNotice": "請先設定您的隱私權聲明：橫幅會連結到它。",
      "setNotice": "設定隱私權聲明",
      "since": "統計開始於 {date}。",
      "offNow": "統計已關閉。已統計的內容會保留到期滿為止。",
      "keptCounts": "保留：檢視次數 {counts, plural, other {# 個月}}。",
      "keptVisitor": "保留：檢視次數 {counts, plural, other {# 個月}}；單一訪客看過的頁面 {visits, plural, other {# 個月}}；隨此人一併刪除。",
      "bannerHeading": "橫幅",
      "bannerSub": "在保存任何關於訪客的資訊之前，顯示在您的到達頁面和表單頁面上。",
      "languageButton": "語言：{name}",
      "languages": "語言版本",
      "editingNow": "正在編輯",
      "ownWords": "您的文字",
      "defaultWords": "預設文字",
      "fieldTitle": "標題",
      "fieldMessage": "訊息",
      "fieldYes": "「是」按鈕",
      "fieldNo": "「否」按鈕",
      "equal": "兩個按鈕外觀相同，因此說「否」和說「是」一樣容易。",
      "preview": "預覽",
      "previewLabel": "橫幅預覽",
      "previewTag": "表單頁面",
      "privacyNotice": "隱私權聲明",
      "save": "儲存",
      "saved": "已儲存",
      "saveFailed": "無法儲存。請再試一次。",
      "cancel": "取消",
      "downTitle": "停止依訪客統計？",
      "downBody": "{count, plural, other {這會立即刪除 # 位訪客的頁面紀錄。}}",
      "downConfirm": "刪除並儲存",
      "downDone": "{count, plural, other {已儲存。已刪除 # 位訪客的頁面紀錄。}}"
    },
    "sources": {
      "visits": "其看過的頁面",
      "visitsCount": "{count, plural, other {# 次頁面造訪}}",
      "visitsGoes": "{count, plural, other {# 次頁面造訪}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "其他服務",
      "signingKey": "簽署金鑰",
      "signingKeyPaste": "貼上來自 {service} 的簽署金鑰",
      "signingKeySaved": "簽署金鑰已儲存。",
      "verificationKey": "驗證金鑰",
      "verificationKeyPaste": "貼上來自 {service} 的驗證金鑰",
      "verificationKeySaved": "驗證金鑰已儲存。",
      "topicArn": "主題 ARN",
      "topicArnPaste": "貼上來自 {service} 的主題 ARN",
      "topicArnSaved": "主題 ARN 已儲存。",
      "setOn": "設定於 {date}",
      "failed": "未儲存，請再試一次。",
      "invalid": "未儲存。請檢查貼上的內容後再試一次。",
      "replace": "取代",
      "copyThese": "將這些複製到 {service}",
      "user": "使用者名稱",
      "copyUser": "複製使用者名稱",
      "password": "密碼",
      "copyPassword": "複製密碼",
      "shownOnce": "僅此次顯示。「取代」會產生新的並使這些失效。",
      "save": "儲存",
      "title": "退信與垃圾郵件檢舉",
      "body": "當郵件被退回或被標記為垃圾郵件時，您的郵件服務會通知 Adminium，該地址會被加入「禁止寄送郵件」名單。",
      "service": "您的郵件服務",
      "otherNote": "寄送時被拒收的郵件仍會被記錄。其他退信請手動加入「禁止寄送郵件」名單。",
      "paste": "將此網址貼到 {service}",
      "noOrigin": "請先設定電子郵件連結中的位址：您的郵件服務需要它來連到本伺服器。",
      "setOrigin": "設定位址",
      "copyAddress": "複製網址",
      "nothingYet": "尚未收到任何通知",
      "lastNotice": "最近一次通知：{ago}"
    },
    "copied": "已複製到剪貼簿。",
    "dne": {
      "why": {
        "link": "透過連結取消訂閱",
        "spam": "被標記為垃圾郵件",
        "bounce": "退信",
        "hand": "手動新增",
        "relayUnsubscribe": "透過郵件服務取消訂閱",
        "oldMark": "在開始記錄之前取消訂閱",
        "leadFinder": "透過 Lead finder 提出異議",
        "erased": "應要求刪除"
      },
      "addedBy": "由 {name} 新增",
      "leadFinder": "Lead finder",
      "add": "新增地址",
      "title": "禁止寄送郵件名單",
      "loadFailed": "無法載入名單，請再試一次。",
      "empty": "名單中還沒有任何人。",
      "search": "搜尋地址",
      "whyLabel": "原因",
      "whyAny": "原因：全部",
      "count": "{count, plural, other {# 筆}}",
      "col": {
        "address": "地址",
        "why": "原因",
        "when": "時間",
        "from": "來源",
        "actions": "操作"
      },
      "noMatch": "沒有符合的項目。",
      "erased": "已刪除的人——保留以確保永不再寄信給對方",
      "remove": "移除",
      "more": "顯示更多",
      "added": "{added, plural, other {已新增 # 個地址}}",
      "notAddresses": "不是地址，已略過：{list}",
      "already": "{count, plural, other {# 個已在名單中}}",
      "removed": "{address} 已從名單中移除。",
      "addFailed": "地址未新增，請再試一次。",
      "addresses": "地址",
      "onePerLine": "每行一個地址",
      "removeFailed": "地址未移除，請再試一次。",
      "removeTitle": "從名單中移除？",
      "removeBody": "只有對方再次同意後，才會重新收到行銷郵件。"
    },
    "close": "關閉",
    "cancel": "取消",
    "dkim": {
      "makeFailed": "無法產生金鑰，請再試一次。",
      "checking": "正在 DNS 中檢查 {domain}…",
      "checkAgain": "再次檢查",
      "label": "簽署行銷郵件（DKIM）",
      "unusable": "此金鑰在本伺服器上已失效。請產生新金鑰並發布其紀錄。",
      "make": "產生金鑰",
      "copy": "複製 DNS 紀錄",
      "found": "已在 DNS 中找到",
      "notFound": "尚未找到——DNS 可能需要一小時"
    },
    "postal": {
      "label": "郵寄地址",
      "sub": "行銷郵件必填。",
      "error": "最多 300 個字元。"
    },
    "replyTo": {
      "label": "行銷郵件的回覆寄至",
      "error": "請輸入一個電子郵件地址，例如 hello@example.com。"
    },
    "dns": {
      "unchecked": "無法查詢 DNS",
      "asking": "正在查詢 DNS…"
    },
    "heading": "行銷郵件",
    "freeMail": "無法寄送行銷郵件：請使用您自己的網域。",
    "dmarc": {
      "label": "DMARC",
      "found": "已找到：",
      "notFound": "未找到",
      "howTo": "如何新增 DMARC 紀錄"
    },
    "sheet": {
      "titlePlain": "電子郵件設定",
      "refused": "您無法變更此資料表的電子郵件設定。",
      "loadFailed": "無法載入這些設定，請再試一次。",
      "saved": "電子郵件設定已儲存。",
      "saveFailed": "設定未儲存，請再試一次。",
      "title": "{table} 的電子郵件設定",
      "subtitle": "{table} — {app}",
      "canEmail": "可透過行銷活動寄送郵件",
      "emailColumn": "電子郵件欄",
      "nameColumn": "姓名欄",
      "existingHeading": "現有客戶",
      "existing": "現有客戶無需勾選即可收到行銷郵件",
      "existingBody": "在英國、歐盟和加拿大（購買後兩年內），如果您在取得地址時以及在每封郵件中都提供了拒絕的方式，就可以就類似內容寄信給自己的客戶。並非所有地方都適用：",
      "guide": "查看指南",
      "customer": "誰算作客戶",
      "tick": "我們取得地址時我已提供了拒絕的方式",
      "save": "儲存"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "地址",
        "detail": "詳細資料",
        "person": "人員",
        "state": "狀態",
        "time": "時間"
      },
      "csv": "下載 CSV",
      "detail": {
        "afterSending": "寄送之後",
        "otherService": "您的郵件服務",
        "reportedBy": "由 {service} 回報",
        "willRetry": "{reason} — 將再次嘗試"
      },
      "empty": "沒有處於此狀態的人。",
      "filter": {
        "all": "全部",
        "bounced": "退信",
        "failed": "失敗",
        "sent": "已寄送",
        "skipped": "已略過",
        "spam": "被標記為垃圾郵件",
        "unsubscribed": "已取消訂閱",
        "waiting": "等待中",
        "notSent": "未寄送"
      },
      "filterLabel": "依狀態篩選",
      "loadFailed": "無法載入寄送紀錄。請再試一次。",
      "more": "顯示更多",
      "runOf": "寄送於 {when}",
      "search": "搜尋人員或地址",
      "state": {
        "bounced": "退信",
        "failed": "失敗",
        "sent": "已寄送",
        "skippedAddressChanged": "已略過 — 地址已變更",
        "skippedErased": "已略過 — 依要求清除",
        "skippedList": "已略過 — 禁止寄送郵件名單",
        "skippedMailOff": "已略過 — 已關閉活動郵件",
        "skippedNotAgreed": "已略過 — 未同意",
        "skippedNotMarked": "已略過 — 未提供拒絕方式",
        "skippedOutOfReach": "已略過 — 已不在可及範圍內",
        "skippedNotTold": "已略過 — 找到的聯絡人，尚未告知",
        "skippedReserved": "已略過 — 測試地址",
        "skippedReview": "已略過 — 等待審核",
        "skippedSample": "已略過 — 範例列",
        "spam": "被標記為垃圾郵件",
        "unsubscribed": "已取消訂閱",
        "waiting": "等待中",
        "notSent": "未寄送 — 寄送已停止"
      },
      "summary": {
        "bounced": "退信",
        "failed": "失敗",
        "sent": "已寄送",
        "skipped": "已略過",
        "spam": "被標記為垃圾郵件",
        "unsubscribed": "已取消訂閱",
        "waiting": "等待中",
        "notSent": "未寄送"
      },
      "tab": "寄送紀錄",
      "tabEdit": "編輯",
      "tabs": "活動",
      "whichSend": "哪一次寄送"
    },
    "send": {
      "allRows": "{table} 全部",
      "anHour": "每小時",
      "atMost": "最多",
      "breakdown": {
        "awaitingReview": "在開始保存紀錄之前被勾選 — 等待審核",
        "consent": "可以收到{purpose}郵件",
        "doNotEmail": "在禁止寄送郵件名單上 — 已略過",
        "existing": "現有客戶",
        "noAddress": "沒有地址 — 已略過",
        "notAgreed": "未同意 — 已略過",
        "notMarked": "從未獲得拒絕方式的客戶 — 已略過",
        "reserved": "測試地址 — 已略過",
        "sample": "範例列 — 已略過",
        "title": "明細"
      },
      "clicks": "統計連結點擊",
      "clicksHint": "每個連結都會先經過此伺服器，讓寄送紀錄顯示誰點擊了。除非您開啟，否則保持關閉。",
      "count": "{count, plural, other {# 位收件人}} · 已略過 {skipped} 位",
      "estimate": "約 {hours, plural, other {# 小時}}，共 {count, plural, other {# 人}}。",
      "existing": "也包括未勾選的現有客戶",
      "existingByOther": "在法律允許的情況下。{name} 於 {date} 為 {table} 開啟了此項。",
      "existingByYou": "在法律允許的情況下。您於 {date} 為 {table} 開啟了此項。",
      "existingSub": "在法律允許的情況下。",
      "fast": "以您的郵件伺服器允許的最快速度",
      "fix": {
        "addAddress": "新增地址",
        "changeSender": "更換寄件者",
        "checkAgain": "再次檢查",
        "howToAdd": "如何新增",
        "makeKey": "產生金鑰",
        "setAddress": "設定位址"
      },
      "footer": {
        "business": "您的企業",
        "locked": "會加入每封行銷郵件。您無法移除它們。",
        "noPostal": "您的通訊地址（尚未設定：行銷郵件需要它才能寄出）",
        "newsletter": "取消訂閱{business}的電子報"
      },
      "marketingLine": "這是行銷郵件。每一份都附有取消訂閱連結，並且一律略過禁止寄送郵件名單。",
      "only": "僅限這些",
      "perHour": "每小時郵件數",
      "purpose": {
        "newsletter": "電子報",
        "surveys": "問卷"
      },
      "refusal": {
        "dnsUnchecked": "無法查詢 {domain} 的 DNS，因此無法檢查其 DMARC 紀錄。請稍後再試。",
        "freeMail": "{address} 無法寄送行銷郵件。請使用您自己網域下的地址。",
        "noDmarc": "{domain} 還沒有 DMARC 紀錄，因此行銷郵件暫時無法寄出。",
        "noPostalAddress": "請先為寄件者新增您的通訊地址。許多國家的法律要求每封行銷郵件都包含它。",
        "noPublicAddress": "此伺服器沒有公開位址，因此取消訂閱連結將無法使用。",
        "notAligned": "{domain} 的 DNS 中還沒有您的簽章金鑰（DKIM），因此行銷郵件暫時無法寄出。",
        "yourDomain": "您的網域",
        "yourSender": "您的寄件者"
      },
      "refused": {
        "cannotRead": "您已無法讀取 {table}，因此無法寄送給它。",
        "cannotSend": "您已不能再寄送活動。",
        "existingOff": "{table} 未開啟現有客戶。",
        "hidden": "您的角色看不到 {table} 中的地址，因此無法寄送給它。",
        "masked": "您看到的 {table} 中的地址是遮蔽的，因此無法寄送給它。",
        "notPeople": "無法透過活動寄送郵件給 {table}。",
        "viewGone": "該檢視已不存在。請選擇其他檢視。",
        "viewHiddenColumn": "該檢視依您的角色看不到的欄位篩選。請選擇其他檢視。",
        "viewSearch": "該檢視包含搜尋，因此會寄給比它顯示的更多的人。請選擇其他檢視。"
      },
      "review": {
        "back": "返回寄送活動",
        "card": "有 {count, plural, other {# 人}}表示同意，但他們是在開始保存紀錄之前被勾選的。寄送前要確認他們嗎？",
        "confirm": "確認",
        "confirmed": "已確認",
        "count": "已確認 {confirmed} · 已排除 {left} · 待決定 {open}",
        "done": "完成",
        "failed": "並非所有回答都已儲存。請再試一次。",
        "forbidden": "您無法變更 {table}，因此無法替其中的人作答。",
        "leaveOut": "排除",
        "leftOut": "已排除",
        "listLabel": "待審核的人",
        "loadFailed": "無法載入清單。請再試一次。",
        "more": "共 {total} 人中的前 {shown} 人：回答完這些後，其餘的人會接著出現。",
        "open": "審核這 {count} 人",
        "ticked": "在開始保存紀錄之前被勾選",
        "tickedBy": "由 {name} 勾選",
        "tickedByOn": "由 {name} 勾選 · {date}",
        "tickedOn": "勾選於 {date}",
        "title": "審核這 {count} 人",
        "undo": "復原"
      },
      "run": {
        "frozen": "您現在所做的變更將套用於下一次寄送，而不是這一次。",
        "keep": "繼續寄送",
        "of": "{done} / {total}",
        "pause": "暫停寄送",
        "pauseFailed": "無法暫停寄送。請再試一次。",
        "paused": "已暫停",
        "resume": "繼續寄送",
        "resumeFailed": "無法繼續寄送。請再試一次。",
        "sending": "寄送中",
        "stop": "停止寄送",
        "stopBody": "{count, plural, other {# 人將收不到}}。已停止的寄送無法重新開始。",
        "stopFailed": "無法停止寄送。請再試一次。",
        "stopTitle": "永久停止？",
        "stopped": "已停止。{count, plural, other {# 人將收不到}}。",
        "stoppedOther": "上一次寄送在完成前停止了：寄送它的人可能已不能再寄送給此表格。",
        "stoppedRefused": "上一次寄送已停止：{reason}"
      },
      "scheduledCapped": "{name} 將於 {day} {time} 寄出，每小時最多 {rate} 封。",
      "settingsFor": "{table} 的電子郵件設定",
      "speed": "寄送速度",
      "switchedOff": "已關閉",
      "switchedOffItem": "{table}：開啟其電子郵件設定",
      "table": "表格",
      "tableName": "{table} — {app}",
      "tablePeople": "表格中的人",
      "why": "您寫信的原因",
      "withRecord": "寄送給有紀錄的 {count} 人",
      "dialog": {
        "cancelFailed": "無法取消",
        "cancelSchedule": "取消排程",
        "cancelled": "已取消排程",
        "chipScheduled": "已排程 · {when}",
        "count": "{total, plural, other {# 位收件者}}",
        "countFailed": "無法計算收件者",
        "counting": "正在計算收件者…",
        "done": "完成",
        "failed": "無法寄送活動。",
        "note": "變數會依收件者填入 — {token} 會變成每個人的名字。",
        "now": "立即",
        "pastTime": "請選擇未來的時間。",
        "rolesHint": "所有人，或僅限所選角色的成員。",
        "schedule": "排程",
        "scheduleAction": "排程寄送活動",
        "scheduleAt": "寄送時間",
        "scheduledBody": "{name} 將於 {when} 寄出。",
        "scheduledTitle": "活動已排程！",
        "send": "寄送活動",
        "sendTo": "寄送至",
        "sending": "寄送中…",
        "sentBody": "{name} 正寄往{count, plural, other {# 位收件者}}。",
        "sentTitle": "活動已寄出！",
        "title": "寄送活動",
        "unfilled": "沒有內容可填入 {names}：每位收件人都會收到原樣的文字。請在編輯器中為它設定備用文字，或將其移除。",
        "when": "時間",
        "workspaceUsers": "此伺服器上的使用者"
      }
    }
  },
  "workspaceSender": {
    "title": "{workspace} 的寄件者",
    "subtitle": "與此工作區資料庫中記錄相關的郵件，將以此寄件者寄出。",
    "close": "關閉",
    "loading": "正在載入",
    "accepted": {
      "title": "此伺服器可用於寄信的地址",
      "domains": "以下網域的任何地址：",
      "addresses": "或僅限："
    },
    "noMail": {
      "title": "此伺服器尚無寄件者",
      "body": "請先在設定中設定電子郵件。在此之前，工作區無法擁有自己的寄件者。",
      "action": "開啟電子郵件設定"
    },
    "name": {
      "label": "寄件者名稱",
      "helper": "郵件顯示的寄件方，例如 Kiln Street Pottery。"
    },
    "from": {
      "label": "寄件地址",
      "helper": "須為上方所列位置中的地址。"
    },
    "replyTo": {
      "label": "回覆地址",
      "helper": "回覆寄往的地址。留空則使用寄件地址。"
    },
    "postal": {
      "label": "郵寄地址",
      "helper": "印在此工作區行銷郵件的底部。留空則使用伺服器的地址。"
    },
    "sharedList": "禁止寄信名單屬於整台伺服器：在一家企業取消訂閱的人，將不會再收到此伺服器上任何企業的行銷郵件。",
    "refusal": {
      "notSendingDomain": "此伺服器只能從 {accepted} 寄信。請使用那裡的地址。",
      "noMail": "此伺服器尚無寄件者。請先在設定中設定電子郵件。",
      "notAnAddress": "請輸入一個電子郵件地址，例如 hello@example.com。"
    },
    "failed": "無法儲存寄件者。請再試一次。",
    "footer": {
      "own": "其郵件從 {from} 寄出。",
      "server": "在儲存寄件地址之前，其郵件將以伺服器的寄件者寄出。"
    },
    "clear": "使用伺服器的寄件者",
    "cancel": "取消",
    "save": "儲存寄件者",
    "docsLink": "郵件使用哪個寄件者"
  },
  "saveApp": {
    "step": {
      "database": "資料庫",
      "include": "包含內容",
      "about": "應用程式資訊",
      "check": "檢查",
      "download": "下載"
    },
    "progress": "另存為應用程式的進度",
    "loading": "正在讀取資料庫…",
    "footerStep": "第 {n} 步，共 {total} 步",
    "footerStepKey": "第 {n} 步，共 {total} 步 · {key}",
    "include": {
      "nothingChanges": "儲存不會變更此伺服器上的任何內容。",
      "title": "包含內容",
      "body": "取消勾選即可排除某項。只有你選擇的地方才會包含資料列。",
      "searchLabel": "搜尋包含內容",
      "search": "搜尋資料表、頁面、角色…",
      "nothing": "沒有可包含的內容",
      "showMore": "再顯示 {count} 項",
      "paymentsBody": "哪些資料表收款，以及如何收款。付款金鑰絕不會放入檔案。",
      "instanceBody": "外觀、標誌、語言、改過的文字與編輯過的系統郵件。只有安裝者勾選時，新伺服器才會套用它們。",
      "pageMade": "維持 Adminium 產生的樣子",
      "pageChanged": "已手動修改",
      "pagesNote": "{total, plural, other {# 個頁面}}：{made} 個維持 Adminium 產生的樣子，{changed} 個已手動修改。",
      "brought": "隨之一併包含：{names}",
      "columns": "{count, plural, other {# 欄}}",
      "rows": "{count, plural, other {# 列}}",
      "rowsAbout": "{count, plural, other {約 # 列}}",
      "rowsFor": "{table} 的資料列",
      "rowsNone": "無",
      "rowsStarting": "初始資料列",
      "rowsSample": "範例資料列",
      "leftOut": "已排除",
      "rowsNotYours": "你無法讀取 {table}，因此不能包含它的資料列，但仍可包含它的結構。",
      "chooseWhich": "{rows} 列 — 選擇其中 {cap} 列",
      "whichRows": "{table} 中的哪 {cap} 列",
      "pageOrder": "頁面的排序",
      "byView": "已儲存檢視：{view}",
      "personal": "個人：",
      "included": "— 已包含",
      "leftOutDash": "— 已排除",
      "leaveThemOut": "排除它們",
      "includeThem": "包含它們",
      "secretLike": "{count, plural, other {看起來像金鑰}}",
      "leaveItOut": "{count, plural, other {排除}}",
      "includeIt": "{count, plural, other {包含}}"
    },
    "done": "完成",
    "download": {
      "done": "已下載 {file}",
      "failed": "無法下載該檔案",
      "button": "下載",
      "body": "{app} {version} 已儲存為檔案。下載後即可安裝到另一台伺服器上。",
      "fingerprint": "指紋",
      "copied": "已複製指紋",
      "copyFailed": "無法複製指紋",
      "copy": "複製",
      "keep": "請將指紋與檔案一起保存。新伺服器會要求輸入指紋，以確認檔案就是你儲存的那一個。"
    },
    "cancel": "取消",
    "back": "上一步",
    "save": "儲存",
    "continue": "繼續",
    "database": {
      "title": "資料庫",
      "body": "一個應用程式對應一個資料庫。",
      "none": "此伺服器尚未連接任何資料庫。",
      "tables": "資料表：{count}",
      "other": "其他資料庫"
    },
    "about": {
      "title": "應用程式資訊",
      "body": "應用程式在安裝處的名稱與顯示方式。",
      "name": "名稱",
      "key": "識別碼",
      "keyFree": "沒有其他應用程式使用 {key}",
      "version": "版本",
      "lastSaved": "上次儲存：{last}，於 {date}。本次：{next}。",
      "description": "說明",
      "label": "製作於",
      "labelHint": "會顯示在安裝應用程式的地方。請填寫名稱，而不是位址。",
      "labelPlaceholder": "此伺服器的名稱",
      "nameMissing": "請為應用程式命名。",
      "keyShape": "識別碼由 2 到 80 個小寫字母、數字和 - 組成，並以字母開頭。",
      "keyTaken": "此識別碼已被 adminium.dev 上的應用程式使用。請另選一個。",
      "keyElsewhere": "此識別碼是從另一個資料庫儲存的。請另選一個。",
      "versionShape": "版本由三個數字組成，例如 1.2.0。",
      "versionSaved": "{version} 已儲存過。已儲存的版本不能再次儲存。",
      "versionOlder": "{version} 低於上次儲存的 {last}。請使用更高的版本。",
      "labelAddress": "這看起來像位址。請填寫名稱，而不是位址。",
      "icon": "圖示"
    },
    "group": {
      "tables": "資料表",
      "pages": "頁面",
      "roles": "角色",
      "automations": "自動化",
      "emailTemplates": "郵件範本",
      "documents": "文件",
      "reports": "報表",
      "invoiceLayouts": "發票版面",
      "scheduledReports": "排程報表",
      "publicEndpoints": "公開存取",
      "views": "已儲存檢視",
      "payments": "付款設定",
      "instance": "此伺服器的外觀與文字"
    },
    "views": {
      "sharedOf": "已共用 {shared}/{total}",
      "isShared": "已在應用程式中共用",
      "notShared": "未共用 · 請見「檢查」",
      "shared": "{shared}/{total}"
    },
    "deps": {
      "title": "還有其他項目在使用 {name}",
      "body": "如果排除 {name}，這些項目將失去它們指向的對象。",
      "group": "{group}（{count}）",
      "links": "連結到它的資料表（{count}）",
      "leaveAll": "全部排除",
      "keepColumns": "保留欄位，移除連結",
      "keep": "保留 {name}"
    },
    "check": {
      "noteProblems": "請先解決阻止儲存的問題，再進行儲存。",
      "noteSecret": "請清除或排除已儲存的機密，再進行儲存。",
      "noteChoices": "{count, plural, other {請先做出 # 項選擇，再進行儲存。}}",
      "body": "哪些內容會放入檔案，哪些需要你先處理。",
      "blocks": "阻止儲存",
      "choices": "需要選擇",
      "after": "安裝之後",
      "info": "供你參考",
      "checking": "正在重新檢查檔案…",
      "backToInclude": "返回「包含內容」",
      "afterNote": "密碼、金鑰和位址絕不會放入檔案。新伺服器會列出這些項目，直到處理完畢。",
      "undo": "復原",
      "views": "{count, plural, other {# 個已儲存檢視屬於個人。請在應用程式中將檢視設為共用，才能一併帶走。}}",
      "answer": {
        "makeShared": "設為共用",
        "carry": "以文字帶入",
        "leaveOut": "排除",
        "clear": "清空此欄位",
        "keep": "這不是金鑰",
        "carryKey": "保持組合唯一"
      },
      "done": {
        "clear": "該欄位在檔案中將為空白。此伺服器上的任何內容都不會改變。",
        "leaveOutColumn": "該欄位已從檔案中排除。此伺服器上的資料表維持不變。",
        "leaveOut": "已從檔案中排除。此伺服器上的任何內容都不會改變。",
        "keep": "已標記為非金鑰。將按原樣包含。",
        "carry": "將以文字包含。此伺服器上的該欄位維持不變。",
        "makeShared": "將作為應用程式的共用檢視包含。在這裡維持原樣。",
        "carryKey": "將以這些欄位組合唯一、且不設鍵的方式包含。此伺服器上的該資料表維持不變。"
      },
      "secret": "{kind}「{item}」 · {field} · 存有此伺服器已儲存的機密。",
      "secretLikely": "{kind}「{item}」 · {field} · 看起來像金鑰。",
      "noType": "{column} 沒有相符的類型。請以文字帶入，或將其排除。",
      "columnName": "{column} 的名稱無法放入應用程式檔案。請將其排除，或先重新命名。",
      "compositeKey": "{table} 由多個欄位共同作為鍵。請將它們以組合唯一的方式帶入，或排除該資料表。",
      "pageTable": "「{page}」顯示的資料表不在應用程式中。請排除該頁面，或包含它的資料表。",
      "emailEnglish": "「{email}」沒有美式英文文字，而應用程式的郵件需要它。請將其排除，或先撰寫一份。",
      "rowsPersonal": "{column} 屬於個人資訊或看起來像金鑰，而且每一列都必須有值。請包含它的值，或排除 {table} 的資料列。",
      "rowsCycle": "{table} 的資料列需要另一個資料表的資料列，而後者又反過來需要它們。請排除其中一個資料表的資料列。",
      "noPage": "應用程式至少需要一個頁面。請包含此資料庫的一個頁面。",
      "docsLink": "每一組的含義",
      "named": "{kind}「{item}」",
      "personalView": "「{view}」是某個人自己的檢視。請將其設為應用程式的共用檢視，或將其排除。",
      "ruleEmailEnglish": "「{rule}」寄出的郵件沒有美式英文文字，而應用程式的郵件需要它。請排除該規則，或先撰寫一份。",
      "ruleBuiltinEmail": "「{rule}」寄出的是內建郵件，內建郵件不會儲存在應用程式中。請排除該規則，或先修改它。",
      "ruleAppEmail": "「{rule}」寄出的是某個已安裝應用程式的郵件，它不會儲存在這個應用程式中。請排除該規則，或先修改它。",
      "ruleTellsPeople": "「{rule}」依姓名通知特定的人，而應用程式只通知角色。請將其排除，或先改為通知某個角色。",
      "ruleRoles": "「{rule}」只通知不在應用程式中的角色（內建角色，或已排除的角色）。請將其排除，或先改為通知其他角色。",
      "rowsHidden": "{column} 永遠不會隨之移轉（它是共用連結用來開啟對應資料列的代碼，或是你的角色無法讀取的欄位），而每一列都必須有值。請排除 {table} 的資料列。"
    },
    "planFailed": "無法檢查該檔案",
    "saveFailed": "無法儲存。未寫入任何內容。請重試。",
    "tryAgain": "重試",
    "quick": {
      "title": "將 {database} 另存為應用程式",
      "body": "{database} 中的所有內容都會包含在內，但不含資料列。此伺服器上的任何內容都不會改變。",
      "summary": "{tables, plural, other {# 個資料表}}、{pages, plural, other {# 個頁面}}、{roles, plural, other {# 個角色}}、{automations, plural, other {# 個自動化}}以及{more, plural, other {另外 # 項}}。",
      "hide": "隱藏",
      "show": "顯示",
      "viewsNote": "已儲存檢視屬於個人，因此在共用之前都不會包含在內。",
      "checking": "正在檢查檔案將包含的內容…",
      "ready": "可以儲存",
      "needs": "{count, plural, other {# 項需要選擇}}",
      "viewsNeed": "{count, plural, other {# 個已儲存檢視屬於個人}}",
      "more": "更多選項",
      "review": "檢視選擇"
    },
    "inventoryFailed": "無法讀取此資料庫以進行儲存",
    "saved": {
      "title": "從這裡儲存的",
      "emptyTitle": "尚未儲存任何內容",
      "empty": "「另存為應用程式」會把一個資料庫的儀表板變成檔案，讓你安裝到另一台伺服器上。",
      "when": "儲存於 {date}",
      "by": "由 {person} 儲存",
      "copy": "複製指紋",
      "again": "再次下載",
      "newer": "儲存新版本",
      "docsLink": "關於已儲存的版本",
      "notDownloadable": "你無法使用「再次下載」：其副本已不存在，或其中包含你無權存取的內容。"
    },
    "entry": {
      "button": "另存為應用程式",
      "which": "要儲存哪個資料庫？",
      "tables": "{count, plural, other {# 個資料表}}"
    },
    "kind": {
      "table": "資料表",
      "column": "欄位",
      "page": "頁面",
      "view": "已儲存檢視",
      "role": "角色",
      "automation": "自動化",
      "email": "郵件範本",
      "document": "文件",
      "report": "報表",
      "invoice": "發票版面",
      "schedule": "排程報表",
      "public": "公開存取",
      "payments": "付款設定",
      "rows": "資料列",
      "addOn": "附加元件",
      "optionList": "選項清單",
      "setting": "設定",
      "instance": "外觀與文字",
      "file": "檔案",
      "app": "應用程式"
    },
    "after": {
      "webhook": "「{rule}」的網址",
      "webhookHeader": "「{rule}」的標頭值",
      "addresses": "「{rule}」的固定位址",
      "systemGrant": "{role} 角色的主控台權限（它們永遠不會隨之移轉）",
      "paymentKey": "{item} 的付款金鑰",
      "documentRecipient": "「{document}」的收件人",
      "senders": "{count, plural, other {# 個郵件範本的寄件者位址}}",
      "schedules": "{count, plural, other {# 個排程報表的收件人}}",
      "instanceSender": "系統郵件「{email}」的寄件者",
      "addOnCredentials": "{addOn} 的金鑰和密碼",
      "addOnSetting": "{addOn} 的 {setting} 設定",
      "bankAccount": "轉帳付款的收款銀行帳戶（在此之前，轉帳付款維持關閉）",
      "contact": "「{item}」的聯絡地址和電話",
      "paymentLines": "「{item}」的付款資訊行（付款到哪裡）"
    },
    "info": {
      "wildcard": "{roles, plural, other {# 個角色可以使用所有資料表。}}{tables, plural, other {在應用程式中，它們只涵蓋這 # 個資料表。}}",
      "builtinRoles": "{count, plural, other {# 個內建角色不會隨之移轉。}}",
      "minVersion": "需要 Adminium {version} 或更新版本。",
      "viewNotCarried": "{table} 是資料庫的檢視，不是資料表：應用程式只建立資料表，因此已將其排除。",
      "tableNoColumns": "{table} 沒有任何可以放入應用程式檔案的欄位，因此已將其排除。",
      "keyFieldNotCarried": "{table} 用來命名資料列的欄位已被排除，因此目標伺服器會依自己的方式命名它們。",
      "existingCustomers": "{table} 允許現有客戶接收行銷郵件。安裝時絕不會開啟此項：由在那裡寄送行銷活動的人自行勾選決定。",
      "keyNotUnique": "{table} 將不帶鍵帶入，且其鍵欄位無法保持組合唯一。",
      "enumEmpty": "{column} 允許空白答案，而應用程式檔案的選項無法容納空值；它已從清單中移除。",
      "longText": "{column} 有長度上限，而應用程式檔案不保留該上限；它將以任意長度的文字移轉。",
      "timestampZone": "{column} 儲存的是不帶時區的時間；應用程式檔案會將其改為帶時區的時間。",
      "keyNumbered": "{column} 是資料庫不會自動遞增的數字鍵；安裝時會使其自動遞增。",
      "semanticNotCarried": "{column} 被標記為應用程式檔案無法表示的一種值類型；目標伺服器會重新推測它。",
      "uniqueTextWidth": "{column} 是唯一的且長度不限；應用程式檔案會為它設定長度上限，讓每種資料庫都能保持其唯一。",
      "columnFieldNotCarried": "{column} 的某項設定只保留在這裡：應用程式檔案無法按原樣容納它。",
      "linkRemoval": "{column} 已從 Adminium 推測的關聯中移除；目標伺服器會重新推測其關聯。",
      "linkTableLeftOut": "{column} 關聯到不在應用程式中的資料表，因此將以一般欄位帶入。",
      "linkNotToKey": "{column} 關聯到的欄位不是其資料表的唯一鍵；應用程式檔案只能關聯到鍵，因此將以一般欄位帶入。",
      "defaultNotCarried": "{column} 的預設值由資料庫計算得出；應用程式檔案無法帶入它，因此目標伺服器上的該欄位沒有預設值。",
      "columnRule": "{column} 的某條規則只保留在這裡：應用程式檔案無法按原樣帶入它。",
      "tableRule": "{table} 的某條規則或設定只保留在這裡：應用程式檔案無法按原樣帶入它。",
      "uniqueNotCarried": "{table} 以應用程式檔案無法容納的方式讓某些欄位保持組合唯一；目標伺服器將不帶此限制。",
      "indexNotCarried": "{table} 有一個應用程式檔案無法容納的索引；目標伺服器將不帶該索引。",
      "stateRole": "{table} 的某個狀態轉換只供不在應用程式中的角色使用；它會保留在應用程式中的角色，若一個都沒有則被排除。",
      "listNotCarried": "應用程式檔案無法按原樣容納此清單，因此已將其排除。",
      "appTableRenamed": "{table} 是某個已安裝應用程式的資料表，以另一個名稱儲存，因此安裝時找不到它。",
      "rowsTableLeftOut": "{table} 的資料列留在這裡：該資料表不在應用程式中。",
      "rowsPrivate": "{table} 是私有的：只有資料列所屬的人才能寫入，因此它一開始為空。",
      "rowsViewGone": "為 {table} 選擇的檢視已不存在：將依鍵的順序選取其資料列。",
      "rowsViewUnread": "為 {table} 選擇的檢視使用了儲存時無法讀取的篩選方式：將依鍵的順序選取其資料列。",
      "rowsFirst": "只有 {table} 的前面幾列會隨之移轉。請選擇一個已儲存檢視來挑選其他列。",
      "rowsPersonalEmpty": "{column} 含有個人資料或看起來像機密：它的值留在這裡，資料列中該欄位為空。勾選它即可帶入這些值。",
      "rowsPersonalLeftOut": "{column} 含有個人資料或看起來像機密：它的值留在這裡，由目標伺服器填入預設值。勾選它即可帶入這些值。",
      "rowsPeople": "{column} 存有或提及員工：人員永遠不會隨之移轉，因此資料列中該欄位為空。",
      "rowsFiles": "{table} 資料列中的部分檔案留在這裡（只有圖片會隨之移轉，且僅限範例列）；這些儲存格為空。",
      "rowsBytes": "{table} 資料列中的原始位元組無法放入應用程式檔案移轉；這些儲存格為空。",
      "rowsJson": "{table} 資料列中的部分 json 值含有以「@」開頭的鍵，應用程式檔案會把它們當作指令讀取；這些儲存格為空。",
      "rowsParentEmpty": "{table} 的部分資料列中 {column} 為空：它指向的資料列不會一起移轉。",
      "rowsParentLeftOut": "{table} 的部分資料列留在這裡：它們需要 {column}，而它指向的資料列不會一起移轉。",
      "rowsCycleEmpty": "{table} 的部分範例列中 {column} 為空：它們與它們指向的資料列互相指向，而範例列是一次寫入的。",
      "rowsCode": "{column} 是 Adminium 產生的代碼：無論勾選什麼，它的值都不會隨之移轉，目標伺服器會產生新的值。",
      "rowsLinkCode": "{column} 是共用連結用來開啟對應資料列的代碼：無論勾選什麼，它的值都不會隨之移轉。",
      "rowsUnreadable": "{column} 不對你的角色顯示：無論勾選什麼，它的值都不會隨之移轉。",
      "widgetTable": "某張卡片讀取的資料表不在應用程式中，因此已排除該卡片。",
      "columnTable": "某個欄位統計的是不在應用程式中的資料表的列，因此已排除該欄位。",
      "formField": "某個表單欄位從不在應用程式中的資料表選取資料列，因此已排除該欄位。",
      "pageLink": "某個連結開啟的頁面不在應用程式中，因此在那裡它將無處可去。",
      "instanceValue": "某個項目提到了只存在於此伺服器上的內容（某個人、某個角色或它自己的記錄），因此已將其排除。",
      "destination": "檔案會存到安裝該應用程式的伺服器的預設儲存空間中。",
      "tabTable": "某個關聯分頁顯示的資料表不在應用程式中，因此已排除該分頁。",
      "measureTable": "某個頁面合計彙總的資料表不在應用程式中，因此已排除該合計。",
      "viewsTooMany": "該頁面的檢視已達到應用程式檔案可容納的上限，因此已排除這個檢視。",
      "pageUnreadable": "該頁面沒有 Adminium 能讀取的文件，因此已將其排除。",
      "pageDisabled": "該頁面在這裡已關閉；在安裝該應用程式的地方它會開啟。",
      "limitTable": "某項限制提到了不在應用程式中的資料表，因此已排除該限制的這一部分。",
      "addOnTableAction": "附加元件資料表上的匯出和匯入權限不會帶入；需手動授予該角色。",
      "grantTable": "針對不在應用程式中的資料表的授權已排除。",
      "grantPage": "針對不在應用程式中的頁面的授權已排除。",
      "grantAddOn": "針對此資料庫沒有的附加元件設定的授權已排除。",
      "appScreens": "針對其他應用程式畫面的授權不會帶入。",
      "appScreensAll": "針對所有應用程式畫面的授權不會帶入。",
      "screensOnly": "該應用程式沒有自己的畫面，因此該角色會開啟儀表板。",
      "builtinEmail": "內建郵件不會儲存在應用程式中。",
      "emailMissing": "這封郵件沒有生效的文字，因此已將其排除。",
      "emailNotSent": "應用程式中沒有規則寄出這封郵件，且它不是行銷活動，因此已將其排除。",
      "emailNotOurs": "這封郵件屬於某個已安裝的應用程式，因此已將其排除。",
      "builtinEmailEdited": "已編輯的內建郵件會隨此伺服器的外觀與文字一起移轉，而不是放在這個應用程式中。",
      "emailFileMissing": "這封郵件附帶的某個檔案無法讀取，因此已將其排除。",
      "emailFileKind": "這封郵件附帶的某個檔案不是應用程式郵件允許附帶的類型，因此已將其排除。",
      "emailLanguageEmpty": "這封郵件的某種語言沒有主旨或已沒有可寄送的內容，因此已排除該語言。",
      "emailHtml": "應用程式的郵件不能包含 HTML 區塊，因此已排除該區塊。",
      "emailLibraryPicture": "來自檔案庫的圖片不會隨郵件內文移轉，因此已排除該區塊。",
      "emailRowsTable": "某個區塊列出的是不在應用程式中的資料表的資料列，因此已排除該區塊。",
      "emailBlockStyle": "部分區塊的外觀（內距、顏色和框線）不會儲存在應用程式中。",
      "emailDocument": "為每封郵件產生的文件不會帶入；只有檔案會帶入。",
      "ruleNoDatabase": "此規則未關聯任何資料庫，因此不會儲存在應用程式中。",
      "ruleUnfinished": "此規則尚未完成，因此已將其排除。",
      "rulesTooMany": "應用程式中的規則已達到檔案可容納的上限，因此已排除這條規則。",
      "ruleTable": "此規則讀取的資料表不在應用程式中，因此已將其排除。",
      "ruleRole": "此規則通知的某個角色不在應用程式中（內建角色，或已排除的角色），因此不會通知它。",
      "ruleEmailLeftOut": "此規則寄出的郵件已被你排除，因此此規則也被排除。",
      "ruleStep": "此規則包含應用程式無法帶入的步驟，因此已將其排除。",
      "ruleDocument": "此規則產生的文件不在應用程式中，因此已將其排除。",
      "documentTrigger": "觸發它產生的條件無法在檔案中表達：安裝後只能手動產生。",
      "documentOff": "它在這裡已關閉，因此不會儲存。",
      "cannotSay": "它無法按原樣在檔案中表達，因此不會儲存。",
      "ownLanguage": "這是在這裡建立的語言：只有當安裝該應用程式的伺服器也有這種語言時，它才會在那裡開啟。",
      "defaultLanguageOff": "所有人預設使用的語言在這裡已關閉，因此不會帶入首選語言。",
      "instanceLeft": "已儲存的應用程式無法按原樣帶入此項，因此不包含它。",
      "wordsCut": "修改過的文字超過了已儲存應用程式可帶入的數量：其餘部分不包含在內。",
      "instanceEmailHtml": "這封系統郵件包含 HTML 區塊，已儲存的應用程式無法帶入：因此不包含它。",
      "instanceEmailLook": "這封系統郵件的外觀（名稱、標誌和顏色）留在這裡：它會以安裝所在伺服器的外觀寄送。",
      "instanceEmailStyle": "這封系統郵件的區塊樣式留在這裡：它的區塊將以樸素樣式移轉。",
      "instanceEmailFiles": "這封系統郵件的附件維持安裝所在伺服器上的設定。",
      "secretSetting": "機密設定永遠不會隨之移轉：如有需要，請在安裝該應用程式的伺服器上重新設定。",
      "instanceNothing": "此伺服器的外觀、語言、文字、系統郵件和設定均未修改，因此都不會隨之移轉。",
      "instanceTicked": "此伺服器的外觀、語言、文字、系統郵件和設定會隨之移轉。只有當安裝者勾選時，它們才會覆寫安裝所在伺服器上的對應內容。",
      "logoLeft": "無法帶入標誌（它已不在檔案庫中、無法讀取，或不是 PNG、JPEG、WebP、GIF 或 SVG 圖片），因此不包含它。",
      "faviconLeft": "無法帶入瀏覽器分頁圖示（它已不在檔案庫中、無法讀取，或不是 PNG、JPEG、WebP、GIF 或 SVG 圖片），因此不包含它。",
      "appFromFile": "它是從檔案安裝的。它的資料表、頁面和規則隨它保留；請在建立它的地方重新儲存。",
      "appsTooMany": "該檔案列出的應用程式已達到上限：請先在目標伺服器上安裝這個應用程式。",
      "appRequired": "必須先在目標資料庫上安裝它，版本不低於這裡的版本。",
      "addOnNotHere": "儲存的內容提到了它，但這裡沒有安裝它，因此要求任意版本皆可。",
      "addOnsTooMany": "該檔案列出的附加元件已達到上限：請在目標伺服器上手動安裝這個附加元件。",
      "payableLeftOut": "它不會被儲存為可付款項目：它的資料表、其中某欄位或其設定無法移轉。",
      "paymentWayNarrowed": "它在這裡只對部分可付款資料表提供；安裝後會對所有可付款資料表提供，直到重新選擇。",
      "payPageContacts": "付款頁面的標誌和聯絡資訊不會儲存：安裝後需重新設定。",
      "paymentsLeftOut": "付款設定無法在檔案中表達，因此不會儲存。",
      "publicScopeByHand": "手寫的公開範圍無法在檔案中表達，因此不會儲存。",
      "publicKeyLeftOut": "此金鑰無法按原樣在檔案中表達，因此不會儲存。如有需要，請在安裝後重新建立一個。",
      "publicShared": "它也透過另一個金鑰提供，但這種方式不會儲存：安裝後它只透過一個金鑰提供。",
      "publicUnused": "沒有任何已儲存的金鑰提供它，因此不會儲存。",
      "publicNarrowed": "陌生人可以依哪些內容篩選、搜尋或排序不會儲存：安裝後他們在這裡能做的會更少。",
      "publicKeysNew": "安裝時會產生新的金鑰：呼叫它的應用程式需要使用新金鑰，允許的來源也需重新設定。",
      "pictureLeftOut": "從其他地方連結的圖片不會儲存：請在安裝後重新放入。",
      "customerLines": "其中的範例客戶和收貨資訊行不會儲存：它們可能提到真實的人。",
      "scheduleLeftOut": "它所報告的頁面不會儲存，因此它也不會儲存。"
    },
    "icon": {
      "coffee": "咖啡",
      "bean": "咖啡豆",
      "flame": "火焰",
      "package": "包裹",
      "store": "商店",
      "truck": "卡車",
      "leaf": "葉子",
      "sprout": "嫩芽",
      "shoppingBag": "購物袋",
      "receipt": "收據",
      "warehouse": "倉庫",
      "cupSoda": "杯子"
    },
    "problem": {
      "instanceId": "該檔案會在 {place} 處帶有本伺服器的 ID，因此無法產生。請排除包含它的內容，然後再次檢查。",
      "instanceIdNoPlace": "該檔案會帶有本伺服器的 ID，因此無法產生。請排除包含它的內容，然後再次檢查。",
      "manifest": "該檔案在 {place} 處無法通過每個應用程式檔案都須通過的檢查，因此無法產生。請排除其中指出的內容，然後再次檢查。",
      "manifestNoPlace": "該檔案無法通過每個應用程式檔案都須通過的檢查，因此無法產生。請排除其中指出的內容，然後再次檢查。",
      "plan": "安裝該檔案會在 {place} 處被拒絕，因此無法產生。請排除其中指出的內容，然後再次檢查。",
      "planNoPlace": "安裝該檔案會被拒絕，因此無法產生。請排除其中指出的內容，然後再次檢查。",
      "other": "該檔案依現況無法產生。請排除最後新增的內容，然後再次檢查。"
    },
    "error": {
      "snapshotMissing": "尚未讀取此資料庫。請先重新整理其結構，然後再儲存。",
      "keyElsewhere": "已有使用此鍵名的應用程式從另一個資料庫儲存。請為此應用程式換一個鍵名。",
      "versionSaved": "此版本之前已儲存過。請儲存一個較新的版本。",
      "versionOlder": "之前已儲存過更高的版本。請儲存一個比它更高的版本。",
      "instanceNotYours": "儲存外觀、語言、文字和系統郵件需要管理設定的權限。",
      "rowsNotYours": "儲存資料列需要能讀取並匯出整張表，個人欄位還需要能讀取這些欄位。請排除你無權儲存的內容。",
      "filesNotYours": "該應用程式帶有檔案庫中的檔案，儲存它們需要管理檔案的權限。",
      "tableNotYours": "您不能儲存您無法讀取的資料表，也不能儲存它的頁面或公開端點。請將其排除，然後再次儲存。",
      "viewNotYours": "您只能分享自己的檢視。請排除不屬於您的檢視，然後再次儲存。",
      "refused": "無法產生該檔案。請在「檢查」中解決阻止儲存的問題，然後再次儲存。",
      "needsAnswers": "「檢查」中仍有項目需要回答。請回答後再次儲存。",
      "downloadNotYours": "你不能再次下載此檔案：其中包含你無權存取的內容。"
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "選擇資料庫",
      "chooseWhere": "選擇 {app} 安裝到哪裡。",
      "counts": {
        "after": "{count, plural, other {安裝後 # 項待辦}}",
        "choices": "{count, plural, other {# 項選擇}}",
        "outside": "{count, plural, other {# 個外部位址}}",
        "screens": "{count, plural, other {# 個畫面}}",
        "tables": "{count, plural, other {# 張表}}"
      },
      "hideReview": "收合檢查",
      "installOn": "安裝到",
      "showReview": "展開檢查",
      "update": "此檔案較新。{app} 的每個副本都會更新：{databases}。"
    },
    "cancel": "取消",
    "choice": {
      "addTo": "加入 {name}",
      "create": "建立工作區 {name}",
      "createHint": "應用程式所在的資料庫會放入其中。",
      "existing": "加入現有工作區",
      "existingHint": "在下方選擇。",
      "existingLabel": "現有工作區",
      "first": "從現在起，所有人的選單都依工作區分組。不屬於任何工作區的資料庫顯示在「其他資料庫」下。",
      "none": "不加入工作區",
      "noneHint": "資料庫留在「其他資料庫」下。",
      "noneHintFirst": "資料庫在選單中維持原樣。",
      "noneYet": "{server} 上還沒有工作區",
      "title": "工作區"
    },
    "close": "關閉",
    "copied": "已複製",
    "copy": "複製",
    "done": {
      "chooseRest": "為其餘應用程式選擇資料庫",
      "inExisting": "它們在 {server} 上，位於工作區 {workspace}。",
      "inNew": "它們在 {server} 上，位於新工作區 {workspace}。",
      "installed": "已安裝",
      "notInstalled": "未安裝",
      "notFinished": "未完成",
      "on": "它們在 {server} 上。",
      "onDatabase": "在 {database} 上",
      "openWorkspace": "開啟工作區",
      "rest": "安裝其餘應用程式",
      "stoppedPartWay": "已安裝 {done}/{total}。{app} 中途停止。沒有移除任何內容，「安裝其餘應用程式」會從停止的地方繼續。",
      "title": "已安裝 {done}/{total} 個應用程式",
      "waiting": "尚未安裝",
      "what": "安裝結果",
      "workspace": "工作區",
      "workspaceGone": "它們在 {server} 上。工作區 {workspace} 已被刪除，因此其餘應用程式不在任何工作區中。"
    },
    "error": "發生問題",
    "install": {
      "apps": "{count, plural, other {# 個應用程式}}",
      "appsIntro": "每個應用程式安裝到各自的資料庫。某個應用程式被拒絕不會影響其他應用程式。",
      "appsTitle": "檔案中的應用程式",
      "back": "返回",
      "badge": "工作區檔案",
      "button": "{count, plural, other {安裝 # 個應用程式}}",
      "buttonBoth": "{installs, plural, other {安裝 # 個應用程式}}，{updates, plural, other {更新 # 個}}",
      "buttonUpdate": "{count, plural, other {更新 # 個應用程式}}",
      "checkIntro": "{workspace} 中的應用程式將安裝到 {server}。在你按下「安裝」之前不會有任何變動。",
      "checkTitle": "安裝前檢查",
      "failed": "安裝未執行",
      "footer": "第 {n} 步，共 {total} 步 · {file}",
      "noDatabases": {
        "body": "應用程式只能安裝到已連線的資料庫。請先連線一個資料庫，再回到此檔案。",
        "title": "這裡還沒有資料庫"
      },
      "progress": "安裝進度",
      "reading": "正在讀取工作區檔案…",
      "steps": {
        "bundle": "安裝包",
        "done": "完成",
        "review": "檢查"
      },
      "summary": {
        "refused": "{apps}{count, plural, other {被拒絕。}}其餘應用程式會安裝。",
        "refusedAll": "{apps}{count, plural, other {被拒絕。}}",
        "waiting": "{ready}{count, plural, other {現在安裝。}}為 {apps} 做出選擇後即可{others, plural, other {加入}}。",
        "waitingAll": "為 {apps} 選擇資料庫，並完成其檢查。"
      },
      "title": "安裝工作區檔案",
      "workspaceGone": {
        "title": "工作區已被刪除",
        "body": "工作區 {workspace} 在前幾個應用程式安裝後被刪除。其餘應用程式將不放入任何工作區。"
      }
    },
    "refusal": {
      "extra": "檔案中包含其應用程式清單未列出的內容。",
      "integrity": "其中一個應用程式不是儲存時的檔案：其指紋不相符。",
      "mismatch": "其中一個應用程式並非檔案所聲明的應用程式。",
      "missing": "檔案列出的某個應用程式不在檔案中。",
      "nested": "工作區檔案中巢狀的工作區檔案不會被安裝。",
      "title": "無法安裝此工作區檔案",
      "twoInstances": "其中有兩個應用程式帶有伺服器設定。工作區檔案最多只能讓一個應用程式帶上它們。",
      "app": "此應用程式依現況無法安裝到該資料庫。",
      "plan": "此應用程式依現況無法安裝到該資料庫。開啟它查看是什麼阻礙了安裝。"
    },
    "save": {
      "button": "儲存工作區",
      "include": "包含 {database}",
      "intro": "每個資料庫都會成為同一個檔案中的一個應用程式。此伺服器上不會有任何變動。",
      "key": "鍵",
      "lastSaved": "上次儲存 {version}",
      "moreChoices": "更多選項",
      "choicesTitle": "{database} 的更多選項",
      "name": "名稱",
      "needChoice": "{count, plural, other {# 項需要做出選擇}}",
      "noneIncluded": "至少勾選一個資料庫。",
      "ready": "沒有需要選擇的項目。",
      "save": "儲存",
      "settings": {
        "from": "來自 {database}",
        "help": "此伺服器的外觀、語言、用語和系統郵件最多隨一個應用程式一起帶走。",
        "label": "伺服器設定",
        "none": "無"
      },
      "subtitle": "工作區 · {count, plural, other {{n} 個資料庫}}",
      "title": "將 {workspace} 儲存為一個檔案",
      "tooBig": "此工作區檔案將超過 {size}。請拿掉一個資料庫或其範例列後重試。",
      "useMoreChoices": "在應用程式上使用「更多選項」來做出選擇。",
      "useChoices": "使用這些選項",
      "version": "版本",
      "leaks": "此工作區檔案會在工作區、資料庫或標籤名稱中帶有本伺服器的密鑰或 ID。請重新命名後再次儲存。"
    },
    "saved": {
      "copyApp": "複製 {file} 的指紋",
      "copyFile": "複製檔案的指紋",
      "done": "完成",
      "download": "下載",
      "fingerprint": "指紋",
      "inside": "包含的應用程式",
      "intro": "下載後可在另一台伺服器上安裝。",
      "keep": "請將指紋與檔案一起保存。新伺服器會要求提供指紋，以確認檔案就是你儲存的那一個。",
      "title": "{workspace} 已儲存為一個檔案"
    },
    "saves": {
      "again": "儲存新版本",
      "copy": "複製指紋",
      "download": "再次下載",
      "label": "此處儲存的工作區檔案",
      "saved": "儲存於 {date} · {size}"
    },
    "status": {
      "checking": "檢查中",
      "choice": "需要選擇",
      "installed": "已安裝 · {version}",
      "ready": "就緒",
      "refused": "已拒絕",
      "stopped": "已停止",
      "update": "更新 · {from} → {to}",
      "updated": "已更新"
    },
    "waiting": {
      "discard": "捨棄",
      "label": "等待中的工作區檔案",
      "review": "檢查並安裝",
      "staged": "{workspace} 已上傳，等待安裝。",
      "stopped": "{workspace}：已安裝 {done}/{total}。安裝中途停止。"
    },
    "docsLink": "工作區檔案如何運作",
    "saveRefusal": {
      "changed": "產生的工作區檔案與已儲存的不同。請重新儲存該工作區。",
      "tooLarge": "此工作區檔案將超過 128 MB。請拿掉一個資料庫或其範例列後重試。",
      "appTooLarge": "某個應用程式將超過 32 MB。請拿掉其範例列後重試。",
      "empty": "請至少選擇一個要儲存的資料庫。",
      "tooMany": "工作區檔案中的應用程式過多。請拿掉一個資料庫。",
      "notMember": "其中一些資料庫不在此工作區中。",
      "duplicate": "每個資料庫對應一個應用程式：每個資料庫只能列出一次。",
      "duplicateKey": "有兩個應用程式的鍵名相同。請為每個應用程式設定各自的鍵名。",
      "instanceFrom": "伺服器設定會隨其中一個已儲存的應用程式一起移轉。"
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "郵件範本",
      "nothing": "還沒有它自己的內容。",
      "onlyHere": "僅在 {database} 上。",
      "pages": "頁面",
      "pagesOnly": "只有頁面。這個應用程式沒有自己的畫面。",
      "roles": "角色",
      "scheduledReports": "排程報表",
      "title": "它新增了什麼"
    },
    "afterInstall": {
      "allSet": "全部完成",
      "allSetBody": "安裝後的每一步都已完成。",
      "count": "已完成 {done} / {total}",
      "doneBy": "由 {name} 完成 · {when}",
      "hidden": "已隱藏「安裝之後」",
      "hide": "隱藏",
      "item": {
        "address": "為 '{name}' 新增電子郵件地址",
        "bankAccount": "為 '{name}' 新增銀行帳戶",
        "delivery": "選擇 '{name}' 傳送到哪裡",
        "document": "選擇 '{name}' 傳送的文件",
        "other": "填寫 '{name}'",
        "paymentKey": "為 '{name}' 新增金鑰",
        "recipients": "{count, plural, other {選擇這 # 份排程報表的收件人}}",
        "sender": "{count, plural, other {為 # 個郵件範本設定寄件地址}}",
        "systemGrant": "授予 {name} 角色其主控台權限",
        "outbound": "檢查 '{name}' 向外傳送的內容，然後再啟用",
        "webhook": "為 '{name}' 新增網址",
        "webhookHeader": "填寫 '{name}' 的標頭值",
        "paymentsSwitch": "在「付款」中為此應用程式開啟付款"
      },
      "link": {
        "automation": "開啟規則",
        "documents": "開啟文件",
        "emailTemplates": "開啟郵件設定",
        "payments": "開啟付款",
        "reports": "開啟報表",
        "roles": "開啟角色",
        "settings": "開啟設定"
      },
      "needs": {
        "apps": "需要管理應用程式的人來完成",
        "automations": "需要管理自動化的人來完成",
        "payments": "需要管理付款的人來完成",
        "reports": "需要管理報表的人來完成",
        "roles": "需要管理角色的人來完成",
        "settings": "需要管理設定的人來完成"
      },
      "seenDone": "已完成",
      "title": "安裝之後"
    },
    "copies": {
      "on": "在 {database} 上",
      "screensFirstOnly": "這個應用程式的畫面只為它的第一次安裝開啟。它的頁面、資料表和規則在這裡可以使用。",
      "screensFirstOnlyOn": "這個應用程式的畫面只為它的第一次安裝（在 {database} 上）開啟。它的頁面、資料表和規則在這裡可以使用。",
      "uninstall": "從 {database} 解除安裝 {app}",
      "uninstallNote": "從 {database} 移除 {app}：移除它在那裡的頁面和規則。資料表及其中的列會保留。",
      "updateEvery": "更新每一份",
      "docsLink": "同一應用程式的各個副本如何更新"
    },
    "editable": {
      "action": "在這裡設為可編輯",
      "after": "用 Designer 開啟這台伺服器來修改畫面。",
      "body": "檔案包含這些畫面的原始碼。將它複製到這台伺服器的專案資料夾，即可在 Designer 中修改。",
      "confirm": "設為可編輯",
      "confirmBody": "它的原始碼會複製到 {folder}，以便 Designer 修改。從此應用程式來自該資料夾：它的新版檔案無法再上傳到這裡。",
      "confirmTitle": "要在這裡將 {app} 設為可編輯嗎？",
      "done": "{app} 已可在這裡編輯",
      "folderExists": "{folder} 在這裡已存在。請先重新命名或移除該資料夾。",
      "noProject": "編輯畫面需要專案資料夾。用 Designer 開啟這台伺服器即可建立一個。",
      "severalInstalls": "{app} 安裝在 {count, plural, other {# 個資料庫}}上。請先移除其他的。",
      "title": "編輯這些畫面"
    },
    "look": {
      "body": "於 {date} 從檔案套用：{parts}。",
      "changedSince": "之後已被修改，保持原樣",
      "confirmBody": "這些於 {date} 從檔案套用。復原會還原這台伺服器之前的內容。",
      "confirmSubtitle": "外觀和語言 · {app}",
      "confirmTitle": "還原之前的內容？",
      "part": {
        "colours": "顏色",
        "languages": "{count, plural, other {# 種語言}}",
        "logo": "標誌",
        "settings": "{count, plural, other {# 項設定}}",
        "systemEmails": "{count, plural, other {# 封系統郵件}}",
        "wordings": "{count, plural, other {# 處措辭}}"
      },
      "putBack": "還原",
      "row": {
        "colours": "顏色",
        "languages": "{count, plural, other {# 種語言 · {names}}}",
        "logo": "標誌",
        "settings": "{count, plural, other {# 項設定}}",
        "systemEmails": "{count, plural, other {# 封系統郵件}}",
        "wordings": "{count, plural, other {# 處措辭}}"
      },
      "title": "外觀和語言",
      "undo": "復原",
      "undone": "外觀和語言已還原為之前的樣子",
      "untouched": "頁面、規則和資料不受影響。"
    },
    "own": {
      "badge": "你自己的應用程式",
      "madeAtList": "製作於 {label} · {date}",
      "madeOn": "製作於 {date}"
    },
    "page": {
      "madeAt": "版本 {version} · 你自己的應用程式 · {date} 製作於 {label}",
      "madeOn": "版本 {version} · 你自己的應用程式 · 製作於 {date}",
      "ownVersion": "版本 {version} · 你自己的應用程式",
      "uninstallNote": "移除應用程式的頁面和規則。資料表及其中的列會保留。",
      "uninstallNoteBefore": "移除應用程式的頁面和規則。資料表及其中的列會保留——它們在應用程式之前就在這裡。",
      "uploadNewer": "上傳新版本",
      "versionOnly": "版本 {version}"
    },
    "data": {
      "before": "{count, plural, other {共 # 張資料表}}，其中 {before} 張在應用程式之前就已存在。"
    }
  },
  "publicWider": {
    "title": "向訪客顯示更多",
    "intro": "{count, plural, other {此版本會變更訪客已經在用的公開端點，他們將能看到或做更多：}}",
    "columns": "顯示 {columns}",
    "methods": "接受 {methods}",
    "rows": "放行更多的列",
    "more": "可觸及更多",
    "allow": "允許",
    "hold": "勾選「允許」讓訪客看到更多，或保留目前執行的版本。",
    "notYours": "只有可以管理 API 金鑰的人才能允許此操作。"
  },
  "exportEverything": {
    "title": "匯出全部",
    "subtitle": "一個檔案，包含您在此安裝中建立的一切。",
    "superAdminOnly": "只有超級管理員可以匯出全部。",
    "hub": {
      "heading": "匯出全部",
      "body": "一個檔案，包含您在此安裝中建立的一切，可留存，也可搬到另一台主機。",
      "cta": "開啟匯出"
    },
    "holds": {
      "title": "下載內容",
      "pages": "頁面",
      "tables": "資料表設定",
      "roles": "角色",
      "views": "檢視",
      "apps": "應用程式設定",
      "files": "已上傳的檔案"
    },
    "inFile": "包含",
    "leftOut": "不包含",
    "out": {
      "passwords": "使用者的密碼",
      "secrets": "機密資訊與金鑰",
      "rows": "資料庫中的資料列，除非您{link}",
      "rowsLink": "匯出資料庫"
    },
    "downloadEverything": "下載全部",
    "startFailed": "無法開始匯出。",
    "expired": "該檔案在下載前已過期。請重新下載全部。",
    "failed": "無法產生該檔案。",
    "preparing": "正在準備您的檔案… {percent}%",
    "progressLabel": "正在準備您的檔案",
    "ready": "已就緒 · {size}",
    "download": "下載",
    "copyLabel": "複製指令",
    "copied": "已複製",
    "copy": "複製",
    "move": {
      "title": "搬到另一台主機",
      "server": "在您自己的伺服器上",
      "desktop": "在桌面應用程式中",
      "desktopItem": "開啟專案",
      "desktopLine": "選擇{item}，然後選擇該檔案。"
    },
    "putOnline": {
      "title": "將其上線",
      "line": "讓此安裝在它自己的公開位址上執行。"
    },
    "desktop": {
      "title": "匯出此專案…",
      "line": "在這台電腦上，專案會產生自己的檔案：在設計器中開啟專案選單（左上角的專案名稱），然後選擇「匯出此專案…」。",
      "open": "開啟設計器"
    }
  },
  "ownCode": {
    "addOnsOff": "此伺服器的營運方已關閉上傳。請從目錄安裝外掛。",
    "appsOff": "此伺服器的營運方已關閉上傳。請從目錄安裝應用程式。"
  },
  "operatorHidden": {
    "title": "營運方已隱藏你的公開頁面。",
    "reason": "原因：{reason}",
    "reply": "如有誤，請回覆營運方的電子郵件。",
    "chip": "已隱藏"
  }
} as const;
