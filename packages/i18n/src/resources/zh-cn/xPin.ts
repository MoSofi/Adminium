// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/xPin.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "line": {
    "off": "没有连接。",
    "kept": "打卡会保存在这里。",
    "count": "已保存 {n} 条",
    "sending": "正在发送 {n} 条",
    "wait": "请稍候。",
    "stuck": "此平板电脑目前无法正常工作。请告知您的主管。",
    "left": "有些打卡尚未提交成功，稍后会自动提交。"
  },
  "time": {
    "label": "会自动关闭。触摸屏幕可重新计时。"
  },
  "pad": {
    "label": "数字键",
    "next": "下一步",
    "delete": "删除"
  },
  "pin": {
    "notYou": "不是您？",
    "digit": "第 {i} 位，共 {n} 位",
    "four": "您的四位数字",
    "six": "您的六位数字",
    "start": "我有初始码"
  },
  "names": {
    "around": "当前时段",
    "everybody": "所有人",
    "in": "在岗",
    "until": "至 {time}",
    "letters": "字母",
    "number": "请输入您的员工编号"
  },
  "none": {
    "body": "请向您的主管索取初始码。",
    "have": "我有初始码"
  },
  "noted": {
    "title": "已记录 {time}。",
    "body": "您的主管会核对。",
    "later": "恢复连接后会进行核对。",
    "soon": "稍后会进行核对。",
    "stuck": "打卡会保存在此平板电脑上，直到恢复正常。请告知您的主管。",
    "left": "打卡会保存在此平板电脑上，稍后自动提交。请告知您的主管。",
    "again": "重新输入我的 PIN 码"
  },
  "acts": {
    "close": "返回名单",
    "ask": "您想做什么？",
    "morning": "早上好，{name}。",
    "hello": "您好，{name}。",
    "evening": "晚上好，{name}。",
    "else": "其他操作",
    "newCode": "您的初始码已重新生成：{day}",
    "newCodeBy": "{who} 为您生成了新的初始码：{day}",
    "yes": "是",
    "no": "否"
  },
  "code": {
    "title": "请输入您的初始码",
    "body": "六位数字，由您的主管提供。",
    "old": "此初始码已超过 24 小时。请向您的主管索取新的。",
    "later": "此处目前无法操作。",
    "wait": "请一分钟后再试。",
    "off": "没有连接。",
    "offBody": "使用初始码需要连接。恢复后请重试。"
  },
  "choose": {
    "four": "请选择四位数字",
    "six": "请选择六位数字",
    "body": "只有您知道。",
    "easy": "{digits} 很容易猜到。请换一个。",
    "differ": "两次输入不一致。请重新开始。",
    "again": "请再输入一次",
    "done": "您的 PIN 码已设置。",
    "doneBody": "下次：先点您的名字，再输入这些数字。",
    "doneNumber": "下次：先输入您的编号，再输入这些数字。"
  },
  "gone": {
    "off": "此平板电脑目前已停用。",
    "title": "此平板电脑未连接。",
    "body": "请询问您的主管。",
    "retry": "会自动重试。"
  },
  "connect": {
    "title": "连接此平板电脑",
    "body": "请输入主管屏幕上的六位数字。",
    "old": "这六位数字已过期，有效期为 10 分钟。请索取新的。",
    "wrong": "这六位数字不正确。请重新输入。",
    "wait": "尝试次数过多。请等待十分钟。",
    "done": "已连接：{place}",
    "doneBody": "此地点的所有人现在都可以在这里打卡。"
  }
} as const;
