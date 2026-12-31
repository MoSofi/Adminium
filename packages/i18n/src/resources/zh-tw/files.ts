// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/files.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "toast": {
    "restored": "已還原 {name}",
    "restoreFailed": "無法還原此檔案",
    "trashed": "已將 {name} 移至垃圾桶",
    "trashFailed": "無法將此檔案移至垃圾桶"
  },
  "title": "檔案",
  "subtitle": "此伺服器上的所有檔案：記錄上的檔案和檔案庫中的檔案，以及每個檔案的存放位置。",
  "search": "依檔案名稱搜尋",
  "trash": {
    "notice": {
      "title": "垃圾桶會自動清空",
      "body": "回收桶中的檔案在本伺服器的保留期結束後會被徹底刪除，位元組資料也一併清除。請在此之前還原仍需要的檔案。"
    }
  },
  "listFailed": {
    "title": "無法載入這些檔案"
  },
  "empty": {
    "filtered": {
      "title": "這裡沒有內容",
      "body": "清除搜尋，或從側邊的檔案捷徑挑選另一項。"
    },
    "title": "尚無檔案",
    "body": "當有人為記錄新增檔案或填寫檔案欄位時，檔案會出現在這裡。",
    "library": "這裡還沒有上傳任何檔案。"
  },
  "loadMore": "載入更多檔案",
  "usage": {
    "label": "已使用的儲存空間",
    "used": "已使用 {size}",
    "count": "{count, plural, other {# 個檔案}}",
    "diskLabel": "已用空間",
    "ofDisk": "此磁碟已用 {used}，共 {size}"
  },
  "rail": {
    "label": "檔案捷徑",
    "byTable": "依資料表",
    "byDestination": "依目的地",
    "byConnection": "依連線"
  },
  "preset": {
    "all": "全部檔案",
    "unattached": "尚未使用",
    "trash": "垃圾桶",
    "recent": "最近",
    "unattachedHelp": "沒有被任何記錄使用的上傳檔案。{hours} 小時後會移到垃圾桶。",
    "library": "在此上傳"
  },
  "column": {
    "name": "檔案",
    "size": "大小",
    "attachedTo": "所屬記錄",
    "destination": "目的地",
    "added": "加入時間",
    "actions": "操作"
  },
  "row": {
    "unattached": "尚未使用",
    "localDestination": "本伺服器的磁碟",
    "noRecord": "不在任何記錄上",
    "uploadedHere": "在此上傳"
  },
  "action": {
    "restore": "還原",
    "download": "下載",
    "deleteNamed": "刪除 {name}",
    "delete": "刪除"
  },
  "drawer": {
    "none": "無",
    "subtitle": "{size} · {type}",
    "destination": "目的地",
    "attachedTo": "所屬記錄",
    "uploadedBy": "上傳者",
    "added": "加入時間",
    "attachedAt": "開始使用於",
    "trashedAt": "移至垃圾桶時間",
    "id": "檔案 ID",
    "checksum": "總和檢查碼",
    "previewTitle": "{name} 的預覽",
    "previewNone": "此類檔案無法預覽。",
    "previewTrashed": "垃圾桶中的檔案無法預覽。",
    "previewFailed": "無法在此顯示這個檔案。請下載後開啟。",
    "previewTruncated": "僅顯示前 {size}。"
  },
  "view": {
    "label": "檔案的顯示方式",
    "grid": "格狀",
    "list": "清單"
  },
  "upload": {
    "open": "上傳",
    "title": "上傳檔案",
    "subtitle": "為此伺服器新增檔案。",
    "connection": "它們屬於哪個連線",
    "drop": "將檔案拖曳至此",
    "browse": "瀏覽你的電腦",
    "sending": "正在上傳",
    "cancelOne": "取消 {name}",
    "removeOne": "移除 {name}",
    "complete": "上傳完成",
    "completeBody": "這些檔案現在已在檔案庫中。在記錄的欄位中點「選擇現有圖片…」即可新增。記錄會得到一份自己的副本。",
    "send": "{count, plural, other {上傳 # 個檔案}}",
    "done": "完成",
    "failed": "失敗",
    "cancelled": "已取消"
  },
  "publicUploads": {
    "notice": {
      "quota": {
        "title": "您的表單收到的檔案正在被拒絕",
        "body": "訪客隨表單傳送、正在等待送出回覆的檔案已占滿為其預留的空間（{gb} GB）。檔案送出或過期後空間會自動釋放，您也可以在設定中提高上限。"
      },
      "quotaColumns": {
        "title": "客戶上傳的檔案正在被拒絕",
        "body": "客戶為您的應用程式上傳、正在等待下單的檔案已占滿為其預留的空間（{gb} GB）。客戶下單或檔案過期後空間會自動釋放，您也可以在設定中提高上限。"
      },
      "cap": {
        "title": "一位訪客傳送的檔案過多",
        "body": "一個網路位址在一天內傳送了 {n} 個檔案，已達上限。在明天之前，它傳送的檔案都會被拒絕。"
      },
      "bytes": {
        "title": "一位訪客傳送的資料過多",
        "body": "一個網路位址在一天內傳送了 {mb} MB 的檔案，已達上限。在明天之前，它傳送的檔案都會被拒絕。"
      }
    }
  },
  "originals": {
    "notice": {
      "title": "{number} 的文件未產生",
      "failed": "文件無法產生，因此沒有人收到。請開啟該記錄查看原因，然後重新產生。",
      "held": "{reason} 文件尚未發出。解決後請重新產生。",
      "missing": "缺少一份原始文件"
    },
    "taken": {
      "other": "另一筆記錄的文件已使用編號 {number}。",
      "deleted": "編號 {number} 屬於 {date} 的一份文件，其記錄已被刪除。已開立的編號不會再次使用。"
    },
    "mail": "文件仍在準備中，稍後即可透過連結查看。",
    "waiting": "文件正在準備中，請稍後再試。",
    "first": {
      "says": "本單據所針對的單據 {number} 尚未產生。請先處理那一份。"
    },
    "elsewhere": {
      "title": "{number} 是開給其他人或其他地址的",
      "body": "其記錄現在寫的是另一個人或另一個地址，或者其連結對應另一個地址或沒有對應地址，因此索取該文件的人沒有得到。如果是同一個人，請開啟該文件並自行傳送給對方。如果不是，請把記錄改回當初開立的對象，或將其作廢並重新開立。",
      "says": "文件 {number} 當初開立的對象與其記錄現在所寫的不是同一人。請先把記錄改回當初的對象。"
    },
    "notIssued": "尚未開立。請先更正以下問題："
  }
} as const;
