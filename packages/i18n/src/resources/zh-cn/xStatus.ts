// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/xStatus.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "steps": "进度",
  "allSteps": "全部步骤",
  "state": {
    "done": "已完成",
    "now": "当前",
    "next": "尚未开始",
    "stopped": "到此结束"
  },
  "yes": "是",
  "no": "否",
  "more": "还有更多内容未在此显示。",
  "zone": "时间为商家当地时间（{zone}）。",
  "private": "任何拥有此链接的人都可以查看此页面。",
  "dead": {
    "title": "此链接已失效",
    "body": "它可能已到期，或已被新的链接取代。请向发送链接的商家索取新链接。"
  },
  "busy": {
    "title": "暂时无法显示此页面",
    "body": "您的链接仍然有效。请等待一分钟，然后重试。"
  }
} as const;
