// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-TW/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "沒有連線。",
    "kept": "打卡會保存在這裡。",
    "count": "已保存 {n} 筆",
    "sending": "正在傳送 {n} 筆",
    "wait": "請稍候。",
    "stuck": "此平板電腦目前無法正常運作。請告知您的主管。",
    "left": "有些打卡尚未送出，稍後會自動送出。"
  },
  "time": {
    "label": "會自動關閉。觸碰螢幕可重新計時。"
  },
  "pad": {
    "label": "數字鍵",
    "next": "下一步",
    "delete": "刪除"
  },
  "pin": {
    "notYou": "不是您？",
    "digit": "第 {i} 位，共 {n} 位",
    "four": "您的四位數字",
    "six": "您的六位數字",
    "start": "我有初始碼"
  },
  "names": {
    "around": "目前時段",
    "everybody": "所有人",
    "in": "在崗",
    "until": "至 {time}",
    "letters": "字母",
    "number": "請輸入您的員工編號"
  },
  "none": {
    "body": "請向您的主管索取初始碼。",
    "have": "我有初始碼"
  },
  "noted": {
    "title": "已記錄 {time}。",
    "body": "您的主管會核對。",
    "later": "恢復連線後會進行核對。",
    "soon": "稍後會進行核對。",
    "stuck": "打卡會保存在此平板電腦上，直到恢復正常。請告知您的主管。",
    "left": "打卡會保存在此平板電腦上，稍後自動送出。請告知您的主管。",
    "again": "重新輸入我的 PIN 碼"
  },
  "acts": {
    "close": "返回名單",
    "ask": "您想做什麼？",
    "morning": "早安，{name}。",
    "hello": "您好，{name}。",
    "evening": "晚安，{name}。",
    "else": "其他操作",
    "newCode": "您的初始碼已重新產生：{day}",
    "newCodeBy": "{who} 為您產生了新的初始碼：{day}",
    "yes": "是",
    "no": "否"
  },
  "code": {
    "title": "請輸入您的初始碼",
    "body": "六位數字，由您的主管提供。",
    "old": "此初始碼已超過 24 小時。請向您的主管索取新的。",
    "later": "此處目前無法操作。",
    "wait": "請一分鐘後再試一次。",
    "off": "沒有連線。",
    "offBody": "使用初始碼需要連線。恢復後請再試一次。"
  },
  "choose": {
    "four": "請選擇四位數字",
    "six": "請選擇六位數字",
    "body": "只有您知道。",
    "easy": "{digits} 很容易猜到。請換一個。",
    "differ": "兩次輸入不一致。請重新開始。",
    "again": "請再輸入一次",
    "done": "您的 PIN 碼已設定。",
    "doneBody": "下次：先點您的名字，再輸入這些數字。",
    "doneNumber": "下次：先輸入您的編號，再輸入這些數字。"
  },
  "gone": {
    "off": "此平板電腦目前已停用。",
    "title": "此平板電腦未連接。",
    "body": "請詢問您的主管。",
    "retry": "會自動重試。"
  },
  "connect": {
    "title": "連接此平板電腦",
    "body": "請輸入主管螢幕上的六位數字。",
    "old": "這六位數字已過期，有效期為 10 分鐘。請索取新的。",
    "wrong": "這六位數字不正確。請重新輸入。",
    "wait": "嘗試次數過多。請等待十分鐘。",
    "done": "已連接：{place}",
    "doneBody": "此地點的所有人現在都可以在這裡打卡。"
  }
} as const;
