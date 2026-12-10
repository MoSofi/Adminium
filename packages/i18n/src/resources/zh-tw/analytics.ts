// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/analytics.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "visitors": {
    "about": "約",
    "breakdown": {
      "appScreens": {
        "sub": "你的應用程式客戶端的畫面",
        "title": "應用程式畫面"
      },
      "browser": {
        "sub": "依瀏覽器統計的瀏覽次數",
        "title": "瀏覽器"
      },
      "clicks": {
        "sub": "你統計的按鈕和連結，依你為每個取的名稱",
        "title": "點擊"
      },
      "country": {
        "sub": "瀏覽次數 · 依位址判斷，從不儲存",
        "title": "國家/地區"
      },
      "device": {
        "sub": "依裝置類型統計的瀏覽次數",
        "title": "裝置"
      },
      "joiner": "、",
      "language": {
        "sub": "依瀏覽器語言統計的瀏覽次數",
        "title": "語言"
      },
      "none": "此期間尚未統計到任何內容。",
      "os": {
        "sub": "依作業系統統計的瀏覽次數",
        "title": "系統"
      },
      "outlinks": {
        "sub": "統計連結的點擊次數，依其指向的網站",
        "title": "指向其他網站的連結"
      },
      "referrer": {
        "sub": "依來源頁面統計的瀏覽次數",
        "title": "完整來源位址"
      },
      "scroll": {
        "sub": "依頁面捲動深度統計的瀏覽次數",
        "title": "捲動深度"
      },
      "time": {
        "sub": "依頁面開啟時間統計的瀏覽次數",
        "title": "頁面停留時間"
      },
      "width": {
        "sub": "依螢幕寬度統計的瀏覽次數",
        "title": "螢幕寬度"
      }
    },
    "campaigns": {
      "apart": "每個標籤分開統計：活動從不與來源對應。",
      "none": "此期間沒有位址帶有 utm_ 標籤。",
      "sub": "來自位址中的 utm_ 標籤",
      "tag": "標籤",
      "title": "行銷活動",
      "value": "值"
    },
    "card": {
      "downloadCsv": "下載 CSV",
      "more": "{name}：更多"
    },
    "col": {
      "day": "日期",
      "views": "瀏覽次數"
    },
    "counted": {
      "joiner": "、",
      "line": "統計內容：{list}。",
      "none": "沒有統計任何內容。",
      "seeInTracking": "在「追蹤」中查看",
      "see": "查看統計內容",
      "hide": "隱藏統計內容"
    },
    "delta": {
      "new": "新"
    },
    "desktop": {
      "body": "Adminium Desktop 只在這台電腦上執行，外部無人能造訪，因此不會統計任何內容。把你的應用程式放到伺服器上即可統計訪客。你的看板和數據照常可用。",
      "link": "如何移到伺服器",
      "title": "這台電腦不提供公開頁面"
    },
    "device": {
      "desktop": "電腦",
      "mobile": "手機",
      "other": "其他",
      "tablet": "平板"
    },
    "empty": "此期間尚未統計到任何內容。第一次造訪後一分鐘內會顯示在這裡。",
    "estimate": {
      "body": "每天的不同訪客在不記住任何人的情況下統計，因此每天的數字約有 3% 的誤差。較長的期間會把各天相加：在兩天都來過的人會算兩次。",
      "button": "為什麼是估計值",
      "title": "估計值"
    },
    "failed": {
      "body": "讀取統計資料時發生問題。請稍後再試。",
      "retry": "重試",
      "title": "無法讀取造訪資料"
    },
    "few": "少量",
    "fewFoot": "「少量」表示少於 3 次瀏覽：小數字從不精確顯示。",
    "fewTitle": "少於 3",
    "forms": {
      "none": "此期間沒有開啟任何表單。",
      "sub": "開啟 / 送出",
      "title": "表單"
    },
    "funnels": {
      "body": "從到達頁面到送出表單或下單的各個步驟，請在 Pages 附加元件中查看。",
      "link": "Pages 附加元件中的漏斗 →",
      "linkRtl": "Pages 附加元件中的漏斗 ←",
      "title": "漏斗"
    },
    "legend": {
      "opened": "開啟",
      "sent": "送出",
      "views": "瀏覽次數",
      "visitors": "訪客（約）"
    },
    "loading": "正在讀取造訪資料…",
    "measure": {
      "appScreens": "應用程式畫面",
      "campaign": "行銷活動",
      "clicks": "點擊",
      "country": "國家/地區",
      "customer": "已登入的客戶",
      "device": "裝置",
      "language": "語言",
      "measure": "螢幕、時間和捲動",
      "perVisitor": "回訪訪客",
      "referrer": "完整來源位址",
      "source": "來源",
      "views": "瀏覽次數",
      "visitors": "訪客"
    },
    "noReach": {
      "body": "這台伺服器沒有訪客可以開啟的公開位址，因此不會統計任何內容。一旦有了公開位址，造訪會在一分鐘內顯示在這裡。",
      "check": "訪客能造訪你的公開頁面嗎？",
      "title": "訪客暫時無法造訪這台伺服器"
    },
    "off": {
      "ask": "統計已關閉。請讓負責隱私的人開啟它。",
      "body": "不會統計開啟你公開頁面的人的任何資訊。開啟統計後即可在這裡看到造訪。",
      "title": "統計已關閉",
      "turnOn": "在「追蹤」中開啟"
    },
    "overTime": {
      "aria": "每日瀏覽次數和訪客，{from} 至 {to}：{views} 次瀏覽，約 {visitors} 位訪客。",
      "showTable": "以表格顯示",
      "sub": "每日 · 虛線為估計值",
      "title": "瀏覽次數和訪客趨勢"
    },
    "pages": {
      "none": "此期間沒有開啟任何頁面。",
      "sub": "到達頁面和網站頁面 · 瀏覽次數",
      "title": "熱門頁面"
    },
    "products": {
      "aria": "每日瀏覽次數，{from} 至 {to}",
      "none": "此期間沒有人瀏覽。",
      "perDay": "每日瀏覽次數",
      "sub": "你的應用程式客戶端上的瀏覽次數",
      "title": "熱門：{label}",
      "titleMany": "瀏覽最多的項目"
    },
    "scroll": {
      "all": "捲動到底",
      "between": "{from}–{to}%"
    },
    "section": {
      "breakdowns": "細分",
      "from": "他們從哪裡來",
      "look": "他們看了什麼"
    },
    "since": {
      "body": "{day} 之前未統計 · 無比較：統計從 {day} 開始。",
      "chip": "自 {day} 起",
      "lead": "自 {day} 起。"
    },
    "sourceKind": {
      "email": "電子郵件",
      "search": "搜尋",
      "social": "社群"
    },
    "sources": {
      "foot": "來源是依網路估計的：有多個伺服器程序時，少數造訪會被算作直接造訪。",
      "none": "此期間沒有統計到來源。",
      "sub": "依來源網站統計的瀏覽次數",
      "title": "來源"
    },
    "tile": {
      "counted": "{label}：瀏覽次數",
      "countedHow": "當某個應用程式統計其項目（例如商品）被瀏覽的次數時，會顯示在這裡：應用程式會在其應用程式檔案中把它們標記為需統計。",
      "countedMany": "你的應用程式中的瀏覽次數",
      "countedNone": "商品瀏覽次數",
      "formsSent": "已送出表單",
      "views": "瀏覽次數",
      "visitors": "訪客",
      "vsPrior": "前一期間為 {value}",
      "vsPriorAbout": "前一期間約為 {value}",
      "vsYear": "去年同期為 {value}",
      "vsYearAbout": "去年同期約為 {value}"
    },
    "time": {
      "m1to3": "1 到 3 分鐘",
      "m3to10": "3 到 10 分鐘",
      "over10m": "超過 10 分鐘",
      "s10to30": "10 到 30 秒",
      "s30to1m": "30 秒到 1 分鐘",
      "under10s": "少於 10 秒"
    },
    "value": {
      "direct": "直接造訪",
      "none": "未提供",
      "other": "（其他）",
      "unknown": "未知"
    },
    "where": {
      "everywhere": "所有公開位置",
      "label": "位置",
      "landing": "到達頁面",
      "site": "你的網站 · {site}",
      "siteUnnamed": "你的網站",
      "unknownCountry": "私人或未知位址"
    },
    "width": {
      "between": "{from}–{to} px",
      "over": "{px} px 以上",
      "under": "小於 {px} px"
    }
  }
} as const;
