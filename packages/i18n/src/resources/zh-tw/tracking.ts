// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/tracking.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "asking": {
    "add": "新增規則",
    "addCountry": "新增國家",
    "addGroup": "新增一組：",
    "asSet": "詢問方式：依「統計內容」中的設定。",
    "asSetOption": "依「統計內容」中的設定",
    "asSetShort": "依「統計內容」中的設定",
    "asSetSo": "詢問方式：依「統計內容」中的設定，即 {list}。",
    "askingFor": "此區域中 {measure} 的詢問方式",
    "countries": "{count, plural, other {# 個國家}}",
    "countriesHelp": "一個國家出現在兩條規則中時，第一條規則生效。國家名稱使用你使用 Adminium 的語言。",
    "countriesLabel": "國家",
    "done": "完成",
    "down": "下移 {name}",
    "edit": "編輯",
    "editRule": "編輯 {name}",
    "editing": "編輯中",
    "else": "其他所有人",
    "elseSub": "其他所有國家。一律排在最後；無法刪除。",
    "empty": "還沒有區域規則：每位訪客都依「統計內容」中的設定詢問；在歐盟、歐洲經濟區、英國和瑞士，詢問絕不會少於指標的初始設定。",
    "euName": "歐盟和歐洲經濟區",
    "floorHelp": "在歐盟、歐洲經濟區、英國和瑞士，以及國家未知時，指標的詢問絕不會少於其初始設定。",
    "groupCh": "瑞士",
    "groupEu": "歐盟/歐洲經濟區",
    "groupUk": "英國",
    "groupUs": "美國",
    "heading": "區域規則",
    "inRegion": "此區域的詢問方式",
    "less": "詢問少於歐盟",
    "lessEu": "詢問少於歐盟 · 你的企業在歐盟",
    "more": "以及另外 {count} 個",
    "name": "名稱",
    "nameTaken": "已有另一條規則使用此名稱。",
    "none": "直接統計",
    "notice": "告知他們並允許拒絕",
    "ownList": "詢問方式，自己的設定：{list}。",
    "ownShort": "自己的設定，依指標",
    "remove": "刪除 {name}",
    "removeCountry": "移除 {country}",
    "strictDefault": "歐盟、歐洲經濟區、英國和瑞士",
    "strictNote": "小指令碼和記住訪客在這裡一律先徵求同意。",
    "sub": "依此順序檢查：第一條符合訪客所在國家的規則生效。區域是根據地址推測的；VPN 可能會誤導它。",
    "tooMany": "一條規則最多包含 {max} 個國家。",
    "unknown": "{region}。這包括私人地址、不在國家表中的地址，以及本伺服器不信任的代理。",
    "unknownLead": "未知國家依你最嚴格的區域處理：",
    "up": "上移 {name}",
    "usual": "新增常用規則：歐盟和歐洲經濟區、英國、瑞士",
    "yes": "先徵求同意"
  },
  "check": {
    "asked": "{who}會被詢問：{groups}。",
    "askedFirst": "先徵求同意",
    "askedNothing": "{who}不會被詢問任何內容。",
    "at": "在 {place}。",
    "counted": "不詢問直接統計",
    "else": "其他所有人。",
    "failed": "無法計算。請再試一次。",
    "from": "訪客來自",
    "heading": "檢查訪客",
    "leftOut": "無：已排除",
    "place": "位置",
    "rule": "規則 {at}，{name}。",
    "sub": "來自某個國家的訪客在每個位置會被詢問什麼。",
    "told": "告知後：{list}",
    "unknownOption": "未知國家",
    "unknownRule": "依 {region} 處理。",
    "unknownWho": "國家未知的訪客",
    "who": "來自 {country} 的訪客",
    "working": "正在計算…",
    "you": "你本人目前的造訪：{country}。",
    "youUnknown": "你本人目前的造訪：國家未知，因此依 {region} 處理。"
  },
  "common": {
    "cancel": "取消",
    "save": "儲存"
  },
  "group": {
    "customer": {
      "name": "關聯到客戶",
      "what": "已登入客戶看過的內容，記在其記錄中。"
    },
    "devices": {
      "name": "裝置和語言",
      "what": "從每個瀏覽器本來就會傳送的資訊中讀取。"
    },
    "from": {
      "name": "訪客從哪裡來",
      "what": "把他們帶來的網站或連結。"
    },
    "remember": {
      "name": "記住訪客",
      "what": "一個 Cookie 跨多次造訪儲存同一位訪客的頁面。"
    },
    "script": {
      "name": "需要一個小指令碼",
      "what": "一個小指令碼在訪客的瀏覽器中讀取螢幕和捲動。"
    },
    "visits": {
      "name": "造訪",
      "what": "頁面被瀏覽的次數，以及大約多少人。"
    }
  },
  "keeping": {
    "days": "{count, plural, other {# 天}}",
    "detail": "分項明細",
    "detailNote": "按天、按頁面。之後彙總為月，按上方各指標的保留期限儲存。",
    "forever": "永久保留",
    "keptFor": "保留時長",
    "months": "{count, plural, other {# 個月}}",
    "note": "備註",
    "noteCustomer": "在客戶記錄中；隨客戶一併刪除。",
    "noteDetail": "90 天內按天，之後按月。",
    "notePerson": "刪除該人員時也一併刪除。",
    "offCount": "{count, plural, other {# 個指標已關閉。開啟後其保留期限生效。}}",
    "showOff": "顯示",
    "sub": "設定統計資料保留多久的唯一位置。到期後即刪除。「保留期限」指向這裡。",
    "totals": "月度合計",
    "totalsNote": "每月的瀏覽量、訪客天數、來源和活動。每月瀏覽少於 5 次的名稱會歸入「（其他）」，因此其中不包含任何個人。",
    "what": "內容"
  },
  "leave": {
    "add": "新增",
    "addMine": "新增我目前的地址",
    "addParam": "新增查詢參數",
    "addRange": "新增地址範圍",
    "already": "已在清單中。",
    "count": "{n} / {max}",
    "gpc": "遵守 Global Privacy Control 和 Do Not Track",
    "gpcHelp": "傳送其中任一訊號的瀏覽器，除一般頁面瀏覽外一律視為「不同意」，除非訪客在你的橫幅上同意。關閉此項會減少詢問，因此需要你先輸入一句話。",
    "paramError": "查詢參數名稱：字母、數字和 _ . - [ ]，最多 64 個字元。",
    "params": "查詢參數",
    "paramsHelp": "地址中帶有其中任一參數的瀏覽不統計，例如 ?preview 或 ?internal=1。最多 {max} 個。",
    "places": "位置",
    "placesHelp": "在這裡完全不統計。",
    "rangeError": "不是地址範圍。請寫成 198.51.100.0/24 的形式：IPv4 範圍以 /0 到 /32 結尾。",
    "ranges": "地址範圍",
    "rangesHelp": "你店面或辦公室的 Wi-Fi。最多 {max} 個。",
    "removeItem": "移除 {item}",
    "staff": "已登入的員工",
    "staffHelp": "排除在此瀏覽器中登入 Adminium 的任何人。僅在公開頁面與本伺服器使用同一地址時有效；使用自己地址的網站看不到登入狀態，所以也請在上方新增你的 Wi-Fi。",
    "sub": "來自這些來源的造訪絕不統計，也不保留任何相關內容，即使片刻。"
  },
  "loadFailed": "無法載入統計內容。請重試。",
  "measure": {
    "appScreens": {
      "name": "應用程式畫面",
      "what": "你的應用程式客戶端的畫面，按名稱記錄。"
    },
    "campaign": {
      "name": "活動標籤",
      "what": "你分享的連結上的 utm_ 標籤。"
    },
    "clicks": {
      "name": "點擊和外部連結",
      "what": "你標記為「統計點擊」的按鈕，以及指向其他網站的連結。"
    },
    "country": {
      "name": "國家/地區",
      "what": "根據訪客的地址得出，隨後丟棄該地址。未知的國家/地區按你最嚴格的區域計。"
    },
    "customer": {
      "name": "已登入客戶看過的內容",
      "what": "在客戶記錄中顯示為「最近檢視」。"
    },
    "device": {
      "name": "裝置、瀏覽器和系統",
      "what": "手機、平板或電腦；瀏覽器和系統的名稱。"
    },
    "language": {
      "name": "語言",
      "what": "瀏覽器的首選語言。"
    },
    "measure": {
      "name": "螢幕、時長和捲動",
      "what": "螢幕宽度、在頁面上的時長以及向下閱讀的程度，按區間記錄。"
    },
    "perVisitor": {
      "name": "按訪客，跨多次造訪",
      "what": "一位訪客看過的頁面，若其提交表單則與其關聯。同意後設定 Cookie。"
    },
    "referrer": {
      "name": "完整來源地址",
      "what": "連結頁面的地址，取其前两部分。網頁郵件和搜尋只保留網站名稱。"
    },
    "source": {
      "name": "來源網站",
      "what": "連結到這里的網站，以名稱記錄：Google、Instagram、一份電子報。"
    },
    "views": {
      "name": "頁面瀏覽量",
      "what": "每天每個被瀏覽的頁面。已知的機器人不計入。"
    },
    "visitors": {
      "name": "不同訪客（約數）",
      "what": "根據地址和瀏覽器每天估算，午夜即遺忘。從不儲存。"
    }
  },
  "needsNotice": "請先設定隱私聲明：訪客必須能夠讀到統計了什麼。",
  "notice": {
    "changed": "段落在此期間已變更。請重新複製。",
    "changedOn": "統計內容於 {date} 變更。",
    "copied": "已複製。該段落已標記為最新。",
    "copy": "複製段落",
    "copyFailed": "段落未複製。請再試一次。",
    "copyInto": "將新段落複製到你的隱私權聲明中。",
    "copyIntoAt": "將新段落複製到你的隱私權聲明中，地址：",
    "copyNote": "複製後段落即標記為最新。",
    "copyShort": "複製",
    "download": "下載為文字",
    "heading": "建議的隱私權聲明段落",
    "held": "段落的措辭仍在審核中。審核完成後會顯示在這裡。",
    "language": "語言",
    "lastCopied": "上次複製於 {date}。",
    "lastCopiedBy": "上次由 {name} 於 {date} 複製。",
    "neverCopied": "尚未複製。",
    "notAdvice": "僅作起點，並非法律建議。發布前請先閱讀。",
    "notReady": "請先填寫你的企業名稱和隱私權聲明地址：段落需要說明由誰統計。",
    "stale": "你的隱私權聲明段落已過時。",
    "sub": "根據你的開關、位置和區域產生。"
  },
  "openNotice": "開啟隱私聲明",
  "part": {
    "asking": "詢問與區域",
    "keeping": "保留",
    "leave": "排除",
    "notice": "隱私權聲明段落",
    "places": "位置",
    "presets": "預設",
    "what": "統計內容"
  },
  "partsLabel": "Tracking",
  "place": {
    "app": "{name}：客戶端",
    "forms": "表單",
    "pages": "到達網頁",
    "site": "你的網站 {name}"
  },
  "places": {
    "allBack": "全部還原為伺服器設定",
    "askingFor": "{place} 中 {measure} 的詢問方式",
    "close": "關閉",
    "fromServer": "來自伺服器",
    "give": "給它自己的設定",
    "giveOne": "給一個指標設定自己的值",
    "itsOwn": "自己的",
    "kindApp": "應用程式的客戶端",
    "kindForms": "表單和問卷",
    "kindPages": "在 Adminium 中製作的頁面",
    "kindSite": "在 Adminium 中製作的網站",
    "leftOut": "已在「排除」中排除：這裡不統計任何內容。",
    "onWith": "開啟 · {asking}",
    "open": "開啟",
    "own": "{count, plural, other {自己的設定 · # 處不同}}",
    "pick": "要設定自己的值的指標",
    "pickOne": "選擇一個指標…",
    "same": "與伺服器相同",
    "sameAsServer": "與伺服器相同",
    "sub": "訪客抵達的地方。每個位置都依循伺服器設定，除非你給它自己的設定。之後新增的網站或應用程式依循伺服器設定。",
    "switchFor": "{place} 的 {measure}"
  },
  "preset": {
    "counts": {
      "name": "統計",
      "on": "頁面瀏覽量、不同訪客（約數）、來源網站、活動標籤、國家/地區、裝置、瀏覽器和系統、語言。",
      "sees": "沒有橫幅，沒有 Cookie。頁尾有一個用於拒絕的連結。"
    },
    "countsAsBefore": {
      "name": "統計（同以前）",
      "on": "頁面瀏覽量，按頁面和天。",
      "sees": "沒有橫幅，沒有 Cookie。"
    },
    "custom": {
      "name": "自訂",
      "on": "你在「統計內容」中設定的任何內容。",
      "sees": "取決於你的設定。"
    },
    "everything": {
      "name": "全部",
      "on": "所有指標：上述統計、完整來源地址、小指令碼、點擊、應用程式畫面、按訪客，以及已登入客戶看過的內容。",
      "sees": "帶三個選項的橫幅。僅在同意後設定 Cookie。"
    },
    "off": {
      "name": "關閉",
      "on": "無。",
      "sees": "沒有橫幅，沒有 Cookie。"
    },
    "perVisitor": {
      "name": "按訪客",
      "on": "頁面瀏覽量，以及訪客同意後其跨多次造訪看過的頁面。",
      "sees": "橫幅先徵求同意。僅在同意後設定 Cookie。"
    }
  },
  "presets": {
    "asksLess": "{name}（在歐盟以外徵求較少）",
    "back": "返回{preset}",
    "customOn": "{preset}，另加 {count, plural, other {# 個指標}}。",
    "customUnused": "未使用。變更任一開關，此卡片會列出不同之處。",
    "everythingCaution": "需要先設定隱私聲明。指令碼、記住訪客和客戶相關內容會先徵求同意。",
    "freshStart": "新伺服器從這裡開始",
    "heading": "預設",
    "kept": "沿用更新前的設定",
    "oldName": "即 0.3.95 中的「僅統計次數」",
    "plusLead": "{preset}，另加：",
    "saveNote": "儲存之前不會有任何更改。",
    "sees": "訪客看到",
    "sub": "預設會設定「統計內容」中的每個開關。變更任一開關，預設就會變為「自訂」，並列出不同之處。",
    "turnsOn": "開啟"
  },
  "saveFailed": "統計內容未儲存。請重試。",
  "saved": "已儲存",
  "sentence": {
    "after": "之後",
    "audit": "將連同你的姓名、時間以及變更前後的內容記錄到稽核記錄中。",
    "confirm": "確認",
    "copy": "複製句子",
    "everywhere": "在歐盟、歐洲經濟區、英國和瑞士以外的所有地方",
    "floor": "歐盟、歐洲經濟區、英國和瑞士的訪客仍先徵求同意，國家/地區未知的訪客也一樣。",
    "gpc": "Global Privacy Control 和 Do Not Track",
    "matches": "已匹配。可以確認。",
    "measure": "指標",
    "next": "下一步",
    "notYet": "尚未匹配。匹配之前無法確認。",
    "now": "現在",
    "placeLabel": "位置",
    "region": "適用於區域 {name}",
    "regionLabel": "區域",
    "server": "整個伺服器",
    "step": "{at}/{all}",
    "subGpc": "排除 › Global Privacy Control 和 Do Not Track",
    "titleGpc": "不再把 Global Privacy Control 和 Do Not Track 視為拒絕？",
    "titleNone": "不先徵求同意就統計{measure}？",
    "titleNotice": "告知訪客（可拒絕）後統計{measure}？",
    "type": "輸入此句以確認"
  },
  "strip": {
    "asksFirst": "{count} 個先徵求同意",
    "counting": "統計：{preset}",
    "kept": "最長保留 {count, plural, other {# 個月}}",
    "label": "目前統計內容",
    "measures": "{count, plural, other {# 個指標}}",
    "places": "有自己設定的位置：{count}",
    "placesNone": "有自己設定的位置：無",
    "regions": "區域規則：{count}",
    "regionsNone": "區域規則：無",
    "stale": "隱私聲明段落已過期"
  },
  "update": {
    "before": "此伺服器仍然只統計以前統計的內容。",
    "choose": "選擇要開啟的內容",
    "dismiss": "關閉此卡片",
    "help": "這六項只做統計：沒有 Cookie，也沒有橫幅。你的隱私聲明必須列出它們；Tracking 會為你寫好段落。同樣是新的、且已關閉的：完整來源地址、小指令碼的指標、點擊、應用程式畫面，以及已登入客戶看過的內容。",
    "notNow": "暫不",
    "title": "有新的指標可用 — 在你開啟之前保持關閉"
  },
  "what": {
    "alwaysAsks": "總是先徵求同意",
    "askingFor": "{measure}的徵求方式",
    "colAsking": "徵求方式",
    "colKeeping": "保留",
    "colMeasure": "指標",
    "colSince": "開始於",
    "credit": "國家/地區表：DB-IP Lite，CC BY 4.0，",
    "detail90": "明細 90 天",
    "floorCustomer": "已知客戶在任何地方都總是先徵求同意",
    "floorStrict": "歐盟、歐洲經濟區、英國和瑞士的訪客仍先徵求同意",
    "groupCount": "已開啟 {on}/{all}",
    "heading": "統計內容",
    "keepingFor": "{measure}的保留期限",
    "lowered": "徵求方式低於初始設定",
    "loweredBy": "由 {name} 於 {date} 降低",
    "noTable": "未讀取國家/地區表：所有國家/地區均未知，因此每位訪客都按你最嚴格的區域計。",
    "off": "關閉",
    "on": "開啟",
    "onAtPlaces": "{count, plural, other {在 # 個位置開啟}}",
    "readOnlyAsk": "如需變更，請聯絡負責隱私的人員。",
    "readOnlyLead": "你可以檢視統計內容。",
    "saveNote": "降低徵求方式需要你先輸入一句話。",
    "scriptHint": "為此加載一個小指令碼（約 3 KB）",
    "since": "自 {date}",
    "sinceNow": "現在",
    "sub": "按對訪客的意義分組。每個指標都有自己的開關、徵求方式和保留期限。",
    "tableMonth": "國家/地區表版本 {month}",
    "tableOld": "國家/地區表已超過一年。更新 Adminium 以取得較新的版本。"
  }
} as const;
