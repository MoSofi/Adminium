// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/common.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "common": {
    "dismiss": "关闭",
    "notifications": "通知",
    "retry": "重试",
    "undo": "撤销",
    "close": "关闭",
    "cancel": "取消",
    "back": "返回",
    "loading": "加载中",
    "clearSearch": "清除搜索",
    "clear": "清除",
    "save": "保存",
    "supabasePoolerUser": "在 Supabase 的连接池中，用户名是角色、一个点和你的项目 ref，例如 adminium_rw.abcdefghijklmnop；密码是该角色的密码。"
  },
  "auth": {
    "headline": "把任何数据库变成仪表盘。",
    "description": "连接 PostgreSQL，Adminium 就会生成一个可换主题、懂权限的管理后台——无需写代码。",
    "trust": "开源 · 自托管 · 数据始终归你所有",
    "signIn": {
      "title": "欢迎回来",
      "subtitle": "登录你的 Adminium 服务器。",
      "passwordSetTitle": "密码已保存",
      "passwordSetSubtitle": "请使用你的邮箱和刚刚设置的密码登录。",
      "email": "邮箱",
      "emailInvalid": "请输入有效的邮箱地址。",
      "password": "密码",
      "passwordRequired": "请输入密码。",
      "showPassword": "显示密码",
      "hidePassword": "隐藏密码",
      "remember": "保持登录状态",
      "forgot": "忘记了？",
      "submit": "登录",
      "invalid": "邮箱或密码不正确。",
      "rateLimited": "尝试次数过多——请一分钟后再试。",
      "failed": "登录失败。请检查网络连接后重试。",
      "identifier": "邮箱或登录名",
      "identifierInvalid": "请输入您的邮箱或登录名。",
      "invalidIdentifier": "登录名或邮箱与密码不匹配。",
      "passwordSetSubtitleName": "请使用您的邮箱或登录名以及刚设置的密码登录。",
      "haveCode": "有代码？",
      "idle": "由于一段时间未使用，您已被退出登录。屏幕上没有留下任何内容。",
      "kept": "您已退出登录，但此设备上仍有从未发送的保存内容。关闭此网站的所有其他标签页即可将其删除。"
    },
    "forgot": {
      "title": "重置密码",
      "email": "邮箱",
      "emailInvalid": "请输入有效的邮箱地址。",
      "submit": "发送重置链接",
      "sentTitle": "请查收邮件",
      "resend": "再发一次",
      "back": "返回登录",
      "done": "返回登录",
      "rateLimited": "请求过多——请稍后再试。",
      "failed": "出错了。请重试。",
      "smtpUnconfigured": "此 Adminium 未配置邮件服务器，无法发送重置链接。请让管理员为你重置密码。",
      "subtitle": "输入你的邮箱地址，我们会给你发送重置链接。",
      "sentBody": "我们已将重置链接发送至 {email}，链接将在 15 分钟后失效。",
      "resendHint": "没有收到？",
      "subtitleName": "请输入您的邮箱或登录名。",
      "nameSentTitle": "接下来",
      "nameSentBody": "如果该账户有邮箱地址，重置链接正在发送。如果您使用登录名且没有邮箱，请向工作单位索取新的登录链接。"
    },
    "reset": {
      "title": "设置密码",
      "subtitle": "至少 {min} 个字符。",
      "password": "密码",
      "confirm": "确认密码",
      "showPassword": "显示密码",
      "hidePassword": "隐藏密码",
      "strength": "密码强度",
      "weak": "弱",
      "fair": "一般",
      "good": "良好",
      "strong": "强",
      "tooShort": "请至少使用 {min} 个字符。",
      "submit": "保存密码",
      "failed": "未能保存，请重试。",
      "mismatch": "两次输入的密码不一致。"
    },
    "otp": {
      "title": "双重验证",
      "subtitle": "请输入验证器应用中的 6 位数字验证码。",
      "code": "一次性验证码",
      "recoveryCode": "恢复代码",
      "useRecovery": "设备丢失？使用恢复代码",
      "useAuthenticator": "改用验证器应用",
      "submit": "验证",
      "invalid": "验证码不正确。请重试。",
      "failed": "验证失败。请检查网络连接后重试。"
    },
    "staff": {
      "subtitle": "{app} · 员工登录",
      "shared": "共用平板？每个人都用自己的账户登录。",
      "remember": "在这台平板上保持登录",
      "invalid": "无法登录。请检查邮箱和密码后重试。",
      "rateLimited": "尝试次数过多。请一分钟后重试。",
      "offline": "无法连接 {app}。请检查网络。",
      "opening": "正在打开 {app}…",
      "openingApp": "正在打开应用…",
      "signedInAs": "已登录为 {name}",
      "codeInvalid": "该验证码无效。请尝试应用中最新的验证码。"
    }
  },
  "slipCode": {
    "title": "输入您的代码",
    "subtitle": "代码在工作单位给您的纸条上。",
    "label": "代码",
    "invalid": "请输入纸条上的代码。",
    "submit": "继续",
    "back": "返回登录",
    "failedTitle": "此代码无效",
    "failedBody": "请与纸条核对。如果仍然无效，请向工作单位索取新的代码。"
  },
  "confirmPerson": {
    "title": "这是您的员工记录吗？",
    "checking": "正在确认登录身份…",
    "signedOutBody": "请使用您自己的账户登录后回答。在此之前不会有任何更改。",
    "signIn": "登录",
    "signedInBody": "您当前以 {name} 的身份登录。选择“是”后，您工作单位的一条员工记录将关联到此账户。请仅在工作单位要求时这样做。",
    "confirm": "是的，这是我",
    "otherAccount": "使用其他账户",
    "doneTitle": "已完成关联",
    "doneBody": "您的员工记录现已归属此账户。",
    "deadTitle": "此链接无效",
    "deadBody": "链接可能已过期、已被使用、已被新链接取代，或属于其他账户。请向工作单位索取新链接，或使用其他账户登录。",
    "failed": "操作未成功，请重试。",
    "retry": "重试",
    "continue": "继续"
  },
  "nav": {
    "home": "首页",
    "primary": "主要",
    "account": "账户",
    "signOut": "退出登录",
    "empty": "连接数据库后，页面会显示在这里。",
    "connection": {
      "shared": "共享",
      "unnamed": "连接"
    },
    "imports": "导入数据",
    "exports": "数据导出",
    "emailTemplates": "邮件模板",
    "invoices": "发票",
    "reportBuilder": "报告构建器",
    "automations": "自动化",
    "translations": "翻译",
    "workflowLogs": "工作流日志",
    "notificationSettings": "通知设置",
    "scheduledReports": "定时报告",
    "group": {
      "workspace": "页面",
      "library": "资源库",
      "planning": "规划",
      "people": "人员",
      "account": "账户"
    },
    "back": "返回",
    "team": "人员",
    "roles": "角色与权限",
    "audit": "审计日志",
    "security": "密码与会话",
    "files": "文件",
    "addOnSettings": "{name} 设置",
    "emptyWithheld": "尚未有页面共享给您的角色。请向管理员申请访问权限。",
    "emptyConnected": "从已连接的数据库创建页面后，页面会显示在这里。",
    "app": {
      "openStaff": "打开员工界面",
      "openStaffInstance": "打开员工界面 · {instance}"
    },
    "drawerTitle": "导航",
    "emptyPartsOff": "目前没有为你开启的内容。请联系管理员。",
    "teams": "团队",
    "otherDatabases": "其他数据库",
    "recordKeeping": "记录保管",
    "texts": "短信",
    "legalTexts": "法律文本",
    "analytics": "分析",
    "mailboxes": "邮箱"
  },
  "apps": {
    "frame": {
      "noFrames": "此应用需要支持框架的浏览器。"
    }
  },
  "topbar": {
    "search": "搜索…",
    "notifications": "通知",
    "notificationsUnread": "通知，{count} 条未读",
    "notificationsLoading": "正在加载通知",
    "notificationsError": "无法加载通知。",
    "notificationsEmpty": "没有新通知。",
    "theme": "切换浅色 / 深色",
    "userMenu": "账户菜单",
    "profile": "个人资料",
    "preferences": "偏好设置",
    "studio": "管理后台",
    "dataConnections": "数据连接",
    "workspaceSettings": "服务器设置",
    "help": "帮助中心",
    "askForHelp": "寻求帮助",
    "changelog": "新功能",
    "signOut": "退出登录",
    "toggleSidebar": "切换侧边栏",
    "payments": "付款",
    "putOnline": "将其上线…",
    "shipping": "发货"
  },
  "palette": {
    "dialog": "命令面板",
    "placeholder": "输入命令或搜索…",
    "navigate": "导航",
    "actions": "操作",
    "askAi": "询问 AI",
    "shortcuts": "键盘快捷键",
    "signOut": "退出登录",
    "themeDark": "深色模式",
    "themeLight": "浅色模式",
    "footerNavigate": "导航",
    "footerOpen": "选择",
    "footerClose": "关闭",
    "recent": "最近使用",
    "searching": "正在搜索记录…",
    "records": "记录",
    "empty": "未找到与“{query}”匹配的结果",
    "apps": "应用"
  },
  "shortcuts": {
    "title": "键盘快捷键",
    "subtitle": "在 Adminium 中更高效地工作",
    "close": "关闭",
    "dismiss": "关闭或取消",
    "palette": "打开命令面板",
    "panel": "显示快捷键面板",
    "search": "聚焦搜索框",
    "sidebar": "切换侧边栏",
    "studio": "转到管理后台",
    "theme": "切换浅色 / 深色",
    "then": "然后",
    "footerPre": "随时按",
    "footerPost": "即可打开此面板。"
  },
  "states": {
    "checked": "8 秒前检查过",
    "diagnostics": "诊断",
    "reference": {
      "label": "参考编号",
      "copy": "复制参考编号",
      "copied": "已复制",
      "hint": "报告问题时请附上它——服务器日志中记录了相同的 ID。"
    },
    "notFound": {
      "title": "页面未找到",
      "body": "我们找不到该页面。它可能已被移动，或者链接已失效。",
      "primary": "回到仪表盘",
      "secondary": "联系支持团队"
    },
    "forbidden": {
      "title": "你没有访问权限",
      "body": "此页面已受限。请让管理员为你开通访问权限。",
      "primary": "申请访问权限",
      "secondary": "返回"
    },
    "error": {
      "title": "出了点问题",
      "body": "Adminium 处理此请求时发生意外错误。详细信息记录在服务器日志中。",
      "primary": "重试"
    },
    "dbUnreachable": {
      "title": "无法连接数据库",
      "body": "我们无法连接到 prod-db。连接恢复后，你的仪表盘会继续工作。",
      "primary": "重试连接",
      "secondary": "编辑连接",
      "diag": {
        "status": "连接超时 (10s)",
        "hint": "将 52.9.14.2 加入允许列表后重试"
      }
    },
    "maintenance": {
      "title": "计划内维护",
      "body": "Adminium 正在维护中，稍后即可恢复。感谢你的耐心等待。",
      "primary": "查看状态"
    },
    "rateLimited": {
      "title": "已达到速率限制",
      "body": "短时间内请求过多。请等待几分钟后重试。",
      "primary": "重试",
      "secondary": "返回"
    },
    "offline": {
      "title": "你已离线",
      "body": "请检查你的网络连接。恢复联网后，Adminium 会自动重新连接。",
      "primary": "立即重试",
      "banner": "你已离线——正在尝试重新连接…"
    },
    "expiredLink": {
      "title": "此链接已过期",
      "body": "免密登录链接会在 10 分钟后过期。请重新获取一个链接以继续。",
      "primary": "发送新链接",
      "secondary": "返回登录"
    },
    "expiredSession": {
      "title": "你的会话已过期",
      "body": "出于安全考虑，你因长时间未操作已退出登录。请重新登录，从上次中断处继续。",
      "primary": "重新登录"
    },
    "emptyNoSources": {
      "title": "还没有数据源",
      "body": "连接一个数据库，Adminium 会为你生成第一个管理仪表盘。",
      "primary": "连接数据库",
      "secondary": "导入示例数据"
    },
    "emptyNoPages": {
      "title": "还没有页面",
      "body": "已连接数据库，但尚未从中创建任何页面。请在管理后台中创建，或安装一个应用。"
    },
    "emptyWithheld": {
      "title": "尚无与您共享的页面",
      "body": "尚未有页面共享给您的角色。请向管理员申请访问权限。"
    },
    "readOnly": {
      "title": "只读模式",
      "body": "你对此服务器拥有 Viewer 权限。你可以浏览仪表盘，但编辑和危险操作已被禁用。",
      "primary": "申请编辑权限",
      "secondary": "知道了"
    },
    "suspended": {
      "title": "此服务器已被暂停",
      "body": "管理员已暂停此服务器。你的数据仍完整保留——请联系服务器所有者以恢复访问权限。",
      "primary": "联系所有者",
      "secondary": "返回"
    },
    "connectionPaused": {
      "title": "此连接已暂停",
      "body": "管理员暂停了此页面所用的数据库，因此当前不会加载数据。没有任何内容被删除 — 在管理后台 → 数据连接中恢复该连接后即可恢复正常。",
      "secondary": "返回"
    },
    "appDisabled": {
      "title": "此应用已关闭",
      "body": "管理员关闭了此应用。没有删除任何内容——在管理后台 → 应用 中开启即可。",
      "secondary": "返回"
    },
    "screensOff": {
      "title": "这些界面已关闭",
      "body": "此应用的员工界面已关闭。没有删除任何内容——在管理后台 → 应用 中开启即可。",
      "secondary": "返回"
    },
    "appExternal": {
      "title": "此应用在单独的地址打开",
      "body": "它在自己的地址打开，而不是在仪表板内。",
      "primary": "打开"
    },
    "partOff": {
      "title": "应用的这一部分已关闭",
      "body": "管理员关闭了应用的这一部分。没有删除任何内容——请在“管理后台 → 应用”的“组成部分”中重新开启。",
      "secondary": "返回"
    },
    "partsOff": {
      "title": "目前没有为你开启的内容",
      "body": "你拥有的每个角色都属于某个应用中当前已关闭的部分。没有删除任何内容。请让管理员开启该部分，或为你分配其他角色。"
    },
    "outdated": {
      "title": "此页面已过期",
      "body": "Adminium 可能在此页面打开期间更新过，页面的一部分已不存在。请重新加载页面以继续。",
      "primary": "重新加载"
    }
  },
  "notFound": {
    "title": "页面不见了",
    "body": "你要找的页面不存在或已被移动。请检查网址，或返回你的仪表盘。",
    "errorLine": "错误 404",
    "searchPlaceholder": "搜索页面…",
    "matches": "匹配的页面",
    "popular": "常用页面",
    "goBack": "返回",
    "backToDashboard": "回到仪表盘",
    "noMatches": "没有与“{query}”匹配的页面"
  },
  "page": {
    "emptyLayout": {
      "title": "此页面暂无内容可显示",
      "board": "将其绑定到带有状态列的数据表，其中的行便会成为按列分组的卡片。",
      "calendar": "将其绑定到带有日期列的数据表，其中的行便会成为月视图网格上的事件。",
      "scheduler": "将其绑定到带有日期列和排班人员的数据表，其中的行便会成为时间轴上的班次。",
      "action": "打开页面设置",
      "askAdmin": "请联系管理员完成设置。"
    },
    "invalid": {
      "title": "此页面的配置无效",
      "body": "存储的页面文档未通过校验，无法渲染。"
    },
    "renderError": {
      "title": "此页面渲染失败"
    },
    "tooNew": {
      "title": "此页面需要更新版本的 Adminium",
      "body": "此页面保存时使用的配置版本是 {version}，而当前版本最高只支持到版本 {latest}。请升级 Adminium 后再打开。"
    },
    "unknownTemplate": {
      "title": "未知的页面模板",
      "body": "此页面使用了当前版本无法识别的模板。它可能来自更新版本的 Adminium，或来自尚未安装的扩展。"
    },
    "linkFilters": {
      "pending": "正在应用链接的筛选",
      "failedTitle": "无法应用此链接的筛选",
      "failedBody": "不显示列表，以免被误认为已筛选的列表。",
      "showAll": "显示完整列表",
      "group": "来自链接的筛选"
    },
    "settingsLoading": "正在加载设置"
  },
  "mutation": {
    "created": "记录已创建",
    "updated": "记录已更新",
    "deleted": "记录已删除"
  },
  "undo": {
    "done": "更改已撤销",
    "failed": "无法撤销此更改"
  },
  "projectAction": {
    "done": "{label}：已完成",
    "failed": "{label} 未能完成",
    "menu": "操作",
    "run": "运行",
    "selected": "{count, plural, other {# 条记录}}"
  },
  "prefs": {
    "theme": {
      "label": "主题",
      "light": "浅色",
      "dark": "深色",
      "system": "跟随系统"
    },
    "accent": {
      "label": "强调色",
      "indigo": "靛蓝",
      "blue": "蓝色",
      "teal": "青色",
      "violet": "紫色",
      "rose": "玫红",
      "red": "红色",
      "orange": "橙色",
      "black": "黑色"
    },
    "density": {
      "label": "密度",
      "comfortable": "舒适",
      "compact": "紧凑"
    },
    "locale": {
      "label": "语言",
      "directionNote": "文字方向：从右到左（由语言自动设定）",
      "communityDraft": "此翻译为社区草稿，尚未经过母语者审校。"
    }
  },
  "account": {
    "title": "账户",
    "subtitle": "当前会话的身份信息。显示偏好和通知设置请在各自的专属页面中管理。",
    "preferencesLink": "偏好设置",
    "notificationsLink": "通知设置",
    "name": "姓名",
    "email": "邮箱",
    "roles": "角色",
    "twoFactor": "双重验证",
    "on": "已启用",
    "off": "未启用",
    "nameRequired": "请输入你的姓名。",
    "confirmPassword": "当前密码",
    "confirmPasswordHelper": "在更改登录地址前，请确认是你本人。",
    "save": "保存更改",
    "saveFailed": "无法保存你的个人资料",
    "saved": "个人资料已更新",
    "accessTitle": "访问权限",
    "accessSubtitle": "此账户可以做什么，以及它如何证明身份。",
    "rolesHelper": "角色由管理员授予，无法在自己的账户中更改。",
    "manageTwoFactor": "管理",
    "setUpTwoFactor": "设置",
    "securityLink": "密码与会话",
    "preferences": {
      "title": "偏好设置",
      "subtitle": "Adminium 在你这里的外观与语言——在这台设备和你登录的每台设备上生效。",
      "workspaceDefault": "服务器默认",
      "personal": "个人",
      "usingDefault": "正在使用服务器默认值（{value}）",
      "reset": "恢复为服务器默认值",
      "resetFailed": "无法重置此偏好。请重试。",
      "appliesInstantly": "更改会立即生效，并保存到你的个人资料。"
    },
    "emailHelperLink": "用于登录。更改时需要输入密码，并打开发送到新地址的链接。",
    "savedProfileBody": "你的新资料已在此服务器上生效。",
    "emailPendingTitle": "请查收新地址的邮件",
    "emailPendingBody": "我们已向 {email} 发送链接。在打开链接之前，请继续使用 {current} 登录。",
    "confirmEmail": {
      "action": "确认地址",
      "back": "返回你的账户",
      "body": "这会把邮件中的地址设为此账户的登录地址。",
      "doneBody": "今后请使用新地址登录。",
      "doneTitle": "地址已更改",
      "failedBody": "链接可能已过期、已被新链接取代，或属于其他账户。你可以在账户页面重新申请。",
      "failedTitle": "此链接无法使用",
      "takenBody": "该地址现已属于其他账户。请在账户页面选择其他地址。",
      "title": "确认你的新地址"
    }
  },
  "settings": {
    "defaults": {
      "title": "全局默认值",
      "subtitle": "适用于整个服务器的外观与语言默认值。",
      "explainer": "这些默认值适用于所有未自行覆盖的用户。任何人都可以在「个人资料 → 偏好设置」中设置自己的偏好——对该用户而言，个人偏好始终优先。",
      "appearanceHeading": "外观默认值",
      "languageHeading": "语言与区域默认值",
      "adoption": "共 {total, plural, other {# 位用户}}，其中 {following, number} 位遵循此默认值。",
      "weekStartNote": "每周起始日与数字格式跟随所选语言。",
      "save": "保存默认值",
      "saved": "服务器默认值已更新",
      "saveFailed": "无法保存服务器默认值。请重试。",
      "liveNote": "保存后更改会实时推送——遵循默认值的在线用户无需刷新即可看到。",
      "workspaceView": {
        "label": "菜单中的工作区"
      }
    },
    "notifications": {
      "subtitle": "选择通知内容与方式",
      "matrixLabel": "通知我",
      "rowHeader": "事件",
      "saving": "保存中…",
      "saved": "已保存",
      "unavailable": "暂不可用",
      "loading": "正在加载偏好设置",
      "errorTitle": "无法加载这些设置",
      "emptyTitle": "暂无可配置项",
      "emptyBody": "随着功能上线，通知事件将显示在这里。",
      "saveFailed": "无法保存此更改。"
    },
    "translations": {
      "locales": {
        "heading": "可用语言",
        "help": "关闭某种语言后，它会从所有语言选择器中消失。已经在使用它的人会继续使用，直到自己改选其他语言。"
      },
      "locale": {
        "builtin": "内置",
        "custom": "自定义",
        "overrides": "{count, plural, =0 {暂无自定义文案} other {# 条自定义文案}}",
        "enable": "开启",
        "disable": "关闭",
        "delete": "删除",
        "deleted": "语言已移除",
        "deletedDetail": "{users, plural, other {# 位用户}}已改回服务器默认语言；已删除 {strings, plural, other {# 条翻译}}。",
        "deleteFailed": "无法移除该语言",
        "add": "添加语言",
        "added": "语言已添加",
        "create": "确认添加",
        "id": "语言代码",
        "intlTag": "格式规则参照",
        "native": "该语言中的名称",
        "english": "英文名称",
        "dir": "文字方向",
        "ltr": "从左到右",
        "rtl": "从右到左",
        "font": "文字系统",
        "latin": "拉丁文",
        "arabic": "阿拉伯文",
        "cjk": "中文 / 日文 / 韩文",
        "intlHelp": "格式规则决定数字、日期和复数的表现方式。请选择最接近且已有这些规则的语言——它不必与你的语言代码一致。"
      },
      "legal": {
        "lockedIn": "{language}中已锁定。",
        "lockedWhy": "这些是法律套件的文本，已针对其 8 种语言逐一核对。无法在此更改；法律套件的新版本会更改它们，应用从套件中读取。",
        "write": "编写…",
        "writeTitle": "用{language}编写锁定文本",
        "wording": "法律措辞",
        "why": "这是法律的措辞。法律套件以 8 种语言提供经核对的版本；{language}不在其中，因此由你编写一次，并声明你对此负责。",
        "english": "英文",
        "model": "可参照的范本",
        "checked": "已核对",
        "whyLocked": "为何锁定",
        "whyLockedText": "企业必须告知客户的内容，措辞已依法核对。",
        "never": "“用 AI 填写”从不编写锁定文本，“导出给 Adminium”也从不提供它们。",
        "type": "输入这句话以确认",
        "copy": "复制这句话",
        "matches": "已匹配。保存已开启。",
        "notYet": "尚未匹配。匹配之前保存保持关闭。",
        "audit": "将连同你的姓名、时间、这句话和文本保存在审计日志中。",
        "cancel": "取消",
        "save": "保存锁定文本",
        "saved": "锁定文本已保存"
      }
    }
  },
  "onboarding": {
    "title": "开始使用",
    "subtitle": "几个步骤，让你的服务器准备就绪。",
    "loading": "正在加载设置清单…",
    "welcome": "欢迎使用 Adminium，{name} 👋",
    "progressBody": "你已完成 {total} 个设置步骤中的 {done} 个。完成其余步骤即可解锁全部功能。",
    "completeBody": "全部就绪 — 你的服务器已完全配置。",
    "ringLabel": "已完成 {total} 个步骤中的 {done} 个",
    "done": "完成",
    "skip": "暂时跳过",
    "goToWorkspace": "前往仪表盘",
    "help": {
      "title": "需要帮助？",
      "body": "我们随时帮助你快速完成设置。"
    },
    "steps": {
      "connectDatabase": {
        "title": "连接数据库",
        "desc": "将 Adminium 指向你的 Postgres、MySQL 或 SQLite — 只读角色也可以。",
        "time": "5 分钟",
        "action": "连接"
      },
      "chooseTables": {
        "title": "选择你的表",
        "desc": "选择哪些表成为页面 — 个人信息默认已脱敏。",
        "time": "2 分钟",
        "action": "选择"
      },
      "inviteTeammates": {
        "title": "邀请团队成员",
        "desc": "邀请团队一起探索和协作。",
        "time": "2 分钟",
        "action": "邀请"
      },
      "workspaceDefaults": {
        "title": "设置服务器默认值",
        "desc": "为所有人设置主题、强调色、密度和语言。",
        "time": "1 分钟",
        "action": "设置"
      }
    },
    "entry": {
      "wayBack": "开始使用 · {done}/{total}",
      "dismiss": "隐藏设置清单",
      "continue": "继续设置",
      "banner": "完成服务器设置 — 已完成 {total} 个步骤中的 {done} 个。"
    },
    "timeZone": {
      "question": "你的服务器时钟使用 {zone}。你的客户看的是哪个时区的时间？",
      "desc": "电子邮件和提醒中的时间以此时区书写。",
      "label": "时区",
      "noMatch": "没有匹配的时区",
      "save": "保存",
      "failed": "无法保存时区。请重试。",
      "choose": "选择"
    },
    "desktopSetup": {
      "title": "欢迎使用 Adminium",
      "subtitle": "只需四个简短步骤，Adminium 就能从你的数据库生成一个管理应用。所有内容都保留在这台电脑上。",
      "progress": "设置进度",
      "back": "上一步",
      "continue": "继续",
      "createAccount": "创建账户并继续",
      "step": {
        "location": "欢迎",
        "database": "你的第一个数据库",
        "account": "你的账户",
        "generate": "生成"
      },
      "dataDir": {
        "heading": "Adminium 应该把你的数据保存在哪里？",
        "description": "你的数据库、设置和备份都存放在这个文件夹中。所有内容都保留在这台电脑上——不会上传到任何地方。",
        "label": "数据文件夹",
        "loading": "正在读取当前位置…",
        "pending": "继续时 Adminium 会重启，以便切换到这个文件夹。",
        "change": "更改…",
        "revert": "撤销",
        "dialogTitle": "选择 Adminium 保存数据的位置",
        "cloudSyncTitle": "该文件夹会同步到云端",
        "cloudSyncWarning": "Adminium 将数据存储在 SQLite 文件中。{provider} 会在后台复制“{folder}”中的文件进行同步，这可能损坏正在打开的数据库——并在毫无提示的情况下丢失数据。请选择 {provider} 之外的文件夹。",
        "chooseAnother": "选择其他文件夹",
        "useAnyway": "仍然使用——我接受风险",
        "unusableTitle": "Adminium 无法使用该文件夹",
        "failed": "Adminium 无法使用该文件夹。"
      },
      "source": {
        "heading": "Adminium 应该基于什么来构建？",
        "description": "Adminium 会读取数据库的结构并据此生成管理应用。你之后可以添加更多数据库。",
        "groupLabel": "数据库来源",
        "local": {
          "title": "创建新的本地数据库",
          "description": "从零开始，或使用你已有的结构文件。数据库会创建在你的数据文件夹中。",
          "name": "数据库名称",
          "namePlaceholder": "运营",
          "nameUnusable": "请至少使用一个字母或数字——文件名由此生成。",
          "fileHelper": "将创建 {file}",
          "schemaLabel": "起始方式",
          "blank": "空白",
          "fromFile": "结构文件",
          "schemaFile": "结构文件",
          "schemaFileHelper": ".sql、pg_dump、Prisma、Drizzle、TypeORM、Sequelize、schema.rb、Django 或 Adminium JSON。Adminium 会将其转换为 SQLite。",
          "placeholder": "自动生成占位数据",
          "placeholderHelper": "你导入的结构没有数据行。为每个表填充逼真的示例数据，让仪表板和图表立刻能够呈现。"
        },
        "openSqlite": {
          "title": "打开现有的 SQLite 文件",
          "description": "让 Adminium 指向这台电脑上的 .sqlite 文件。文件会在原位打开——不会复制或移动。",
          "browse": "选择一个 .sqlite 文件…",
          "change": "选择其他文件…",
          "networkTitle": "该文件位于网络共享上",
          "networkBody": "SQLite 的锁机制在网络文件共享上并不可靠，写入过程中断开连接可能损坏数据库。复制到这台电脑本地磁盘上更安全。"
        },
        "remote": {
          "title": "连接到服务器数据库",
          "description": "PostgreSQL 或 MySQL。需要一个可访问的网络数据库；Adminium 自身的数据表仍然保留在这台电脑上。",
          "networkNote": "需要一个可访问的网络数据库",
          "metaNote": "无论如何，Adminium 自身的数据表——你的页面、设置和登录信息——都保留在这台电脑的数据文件夹中。",
          "engine": "引擎",
          "name": "连接名称",
          "namePlaceholder": "生产环境",
          "dsn": "连接字符串",
          "dsnHelper": "Adminium 会在连接时测试它。如果你只需要仪表板，请使用只读角色。"
        },
        "demo": {
          "title": "体验演示数据库",
          "description": "一个现成的团队运营数据库，让你在指向自己的数据之前先看看 Adminium 会构建出什么。你可以随时删除它。",
          "unavailable": "此版本不包含演示数据，因此没有可加载的内容。请选择上面的某个选项。"
        }
      },
      "account": {
        "heading": "创建你的账户",
        "description": "这是这份 Adminium 的管理员账户。密码用于保护你的备份以及你在网络上共享的对象——每次启动时不会向你索取密码。",
        "name": "你的姓名",
        "email": "邮箱",
        "password": "密码",
        "passwordHelper": "至少 {min} 个字符。",
        "confirm": "确认密码",
        "strength": "密码强度",
        "strengthLevels": {
          "weak": "弱",
          "fair": "一般",
          "good": "良好",
          "strong": "强"
        },
        "singleUser": "在这台电脑上跳过登录",
        "singleUserHelper": "在这里打开时，Adminium 会自动为你登录。如果其他人也使用这台机器，请关闭此项。你之后可以在 设置 → 桌面 中更改。",
        "locale": "语言",
        "theme": "外观",
        "alreadyExists": "这份 Adminium 已经有一个账户。请改用该账户登录。",
        "failed": "Adminium 无法创建该账户。"
      },
      "generate": {
        "checking": "正在检查连接…",
        "creating": "正在设置你的数据库…",
        "introspecting": "正在读取你的结构——表、列和关系…",
        "working": "处理中…",
        "offlineNote": "这一切都在这台电脑上完成。",
        "failedTitle": "Adminium 无法设置该数据库",
        "refusedTitle": "Adminium 无法连接到该数据库",
        "failedBody": "出了点问题。请重试。",
        "retry": "重试",
        "changeConnection": "修改连接",
        "connectRefused": "数据库拒绝了连接。",
        "readFailed": "Adminium 无法读取该数据库的表。"
      }
    },
    "connectProvider": {
      "or": "或",
      "supabase": {
        "title": "连接 Supabase",
        "body": "登录 Supabase 并选择一个项目。",
        "action": "连接 Supabase",
        "again": "重新连接 Supabase",
        "expired": "Supabase 连接已过期。",
        "failed": "无法连接 Supabase。",
        "connecting": "正在连接你的 Supabase 项目…",
        "picked": "已选择。账户创建后，你将登录 Supabase。"
      },
      "existing": {
        "title": "使用现有项目",
        "change": "更改",
        "label": "输入项目 {project} 的数据库密码",
        "labelNoName": "输入此项目的数据库密码",
        "help": "运营方永远看不到它：它直接发送到此安装。",
        "connect": "连接",
        "back": "返回",
        "failed": "此密码未能连接。请检查后重试。"
      }
    }
  },
  "views": {
    "baseView": "全部记录",
    "menuLabel": "已保存视图",
    "saveAs": "将当前保存为视图…",
    "updateActive": "更新“{name}”",
    "rename": "重命名…",
    "setDefault": "设为默认",
    "delete": "删除…",
    "saveTitle": "保存视图",
    "save": "保存视图",
    "renameTitle": "重命名视图",
    "saveName": "保存名称",
    "nameLabel": "视图名称",
    "namePlaceholder": "例如：本月活跃",
    "nameRequired": "请输入此视图的名称。",
    "saveFailed": "无法保存视图。",
    "deleteTitle": "删除视图",
    "deleteBody": "这将移除已保存的视图。你的数据不受影响。",
    "deletePrompt": "输入视图名称以确认",
    "deleteConfirm": "删除视图",
    "savedToast": "视图“{name}”已保存。",
    "updatedToast": "视图“{name}”已更新。",
    "defaultToast": "“{name}”现在是默认视图。",
    "deletedToast": "视图“{name}”已删除。"
  },
  "builder": {
    "view": "查看",
    "edit": "编辑",
    "done": "完成",
    "addWidget": "添加小组件",
    "saveLayout": "保存布局",
    "saving": "正在保存…",
    "savedShort": "已保存",
    "options": "仪表盘选项",
    "resetLayout": "重置布局",
    "resetTitle": "重置为共享布局？",
    "resetBody": "这将移除你的个人更改并恢复所有人看到的仪表盘。你的数据不受影响。",
    "resetConfirm": "重置布局",
    "resetDone": "布局已重置为共享默认值。",
    "sharedNote": "你正在编辑所有人都能看到的共享仪表盘。",
    "personalNote": "你正在编辑个人布局——只有你能看到这些更改。",
    "sampleNote": "编辑时，卡片显示的是示例数字。完成编辑后会恢复为你的数据。",
    "savedShared": "仪表盘已为所有有权限的人保存。",
    "empty": "此仪表盘尚无任何小组件。",
    "emptyAction": "添加小组件",
    "palette": {
      "title": "添加小组件",
      "count": "{count} 个小组件",
      "searchLabel": "搜索小组件",
      "searchPlaceholder": "搜索小组件…",
      "clear": "清除搜索",
      "noResults": "没有小组件匹配“{query}”。",
      "add": "添加 {name}",
      "added": "已添加 {name}。"
    },
    "inspector": {
      "title": "配置小组件",
      "empty": "此小组件没有可配置的选项。",
      "locked": "已锁定",
      "lockedHint": "此字段由数据源设置，无法在此处编辑。",
      "selectPlaceholder": "选择…",
      "increment": "增加",
      "decrement": "减少",
      "done": "完成"
    },
    "item": {
      "configure": "配置 {name}",
      "duplicate": "复制 {name}",
      "remove": "移除 {name}",
      "removed": "已移除 {name}。",
      "duplicated": "已复制 {name}。",
      "unboundHint": "此小组件在这里和线上页面上显示的都是示例数据。打开“配置”将其连接到数据表。",
      "unbound": "示例数据"
    },
    "families": {
      "kpi": "关键指标",
      "charts": "图表",
      "tables": "表格",
      "feeds": "动态",
      "calendar": "日历",
      "boards": "看板",
      "geo": "地图",
      "media": "媒体",
      "communication": "沟通",
      "forms": "表单",
      "chrome": "导航",
      "system": "系统",
      "domain": "领域"
    },
    "versions": "版本",
    "versionsEmpty": "还没有保存的版本",
    "saveAsVersion": "保存为版本",
    "saveVersionTitle": "保存版本",
    "saveVersionBody": "为当前文档创建快照。可随时从“版本”中恢复。",
    "versionName": "版本名称",
    "versionNamePlaceholder": "例如：Q3 费率调整前",
    "discard": "放弃更改",
    "discardTitle": "放弃你的更改？",
    "discardBody": "仪表盘将恢复到你打开编辑器时的样子。你的数据不受影响。",
    "discardConfirm": "放弃更改",
    "keepEditing": "继续编辑",
    "discarded": "更改已放弃。",
    "binding": {
      "addFilter": "添加筛选条件",
      "brokenBody": "它已不再符合此版本能够识别的查询，因此该小组件会在线上页面上显示错误。",
      "brokenTitle": "此小组件的查询已损坏",
      "bucketColumn": "日期列",
      "bucketRequired": "请选择承载日期的列。",
      "bucketUnit": "时间分组方式",
      "columnNone": "无",
      "columnPlaceholder": "选择列…",
      "connect": "连接数据",
      "edit": "编辑查询",
      "event": {
        "category": "类别列（可选）",
        "date": "开始日期列",
        "end": "结束日期列（可选）",
        "title": "标题列"
      },
      "filterColumnRequired": "请选择一列。",
      "filterColumn": "列",
      "filterListHelper": "多个值之间用逗号分隔。",
      "filterOp": "条件",
      "filterValue": "值",
      "fn": {
        "avg": "平均值",
        "countDistinct": "去重值计数",
        "count": "行数计数",
        "max": "最大值",
        "median": "中位数",
        "min": "最小值",
        "sum": "求和"
      },
      "groupByColumns": "列",
      "groupByRequired": "此视图需要一个拆分列。",
      "groupByRows": "行",
      "groupBy": "分组依据",
      "incompleteBody": "请填写高亮的字段——写了一半的查询会在线上仪表盘中失败。",
      "incompleteTitle": "此查询尚未完成",
      "limit": "最多获取的行数",
      "loadingSchema": "正在加载数据表…",
      "lossyBody": "其中的部分内容——额外的度量、排序或页面筛选联动——不会在此显示，保存后将被丢弃。",
      "lossyTitle": "此查询比本编辑器支持的更高级",
      "measureColumnRequired": "此计算需要指定一列。",
      "measureColumn": "目标列",
      "measureFn": "计算方式",
      "noConnectionBody": "只有属于某个连接的页面，其小组件才能绑定数据。",
      "noConnectionTitle": "此页面没有数据库连接",
      "noDateColumns": "此数据表没有日期或时间戳列。",
      "noFilters": "没有筛选条件——表中的每一行都会被计入。",
      "noSnapshotBody": "表和列来自该连接上次内省的结果。请在管理后台中运行内省，然后重新打开此编辑器。",
      "noSnapshotTitle": "此连接没有架构快照",
      "op": {
        "between": "介于",
        "ilike": "包含（不区分大小写）",
        "in": "属于其中之一",
        "isNull": "为空",
        "like": "包含",
        "notNull": "不为空"
      },
      "orderAsc": "最早/最小在前",
      "orderBy": "排序依据",
      "orderDesc": "最新/最大在前",
      "orderDir": "排序方向",
      "orderNone": "数据库默认顺序",
      "pickTableFirst": "请先选择数据表，才能选择其中的列。",
      "removeFilter": "移除筛选条件",
      "remove": "移除数据源",
      "save": "使用此查询",
      "sectionBreakdown": "拆分维度",
      "sectionColumns": "列",
      "sectionFilters": "筛选条件",
      "sectionMeasure": "度量",
      "sectionRows": "行",
      "sectionSource": "来源",
      "sectionTime": "时间轴",
      "sectionWindow": "时间范围",
      "selectColumns": "要显示的列",
      "selectRequired": "请至少选择一列进行显示。",
      "shape": {
        "calendarEvents": "带日期的事件",
        "categorical": "每个类别一个值",
        "distribution": "单列的分布情况",
        "matrix": "行列交叉的网格",
        "metricDelta": "一个数字，并与上一时间段对比",
        "multiTimeseries": "每个类别一条随时间变化的折线",
        "recordList": "一组行的列表",
        "record": "单行",
        "singleMetric": "单个数字",
        "stream": "最近行的实时动态",
        "timeseries": "随时间变化的值",
        "tree": "每个类别一个值，分两个层级",
        "geoPoints": "每个地点或地区一个值",
        "flows": "从一个类别流向另一个类别的量",
        "ohlc": "每个时间段的开盘、最高、最低和收盘价",
        "booleanMap": "每个键一个开/关标记"
      },
      "shapeHelper": "更改此项会改变可用的查询设置项。",
      "shapeLabel": "此小组件展示的内容",
      "summaryColumns": "{count, plural, other {# 列}}",
      "summaryFilters": "{count, plural, other {# 个筛选条件}}",
      "tableEmpty": "没有匹配的数据表。",
      "tablePlaceholder": "搜索数据表…",
      "tableRequired": "请选择要查询的数据表。",
      "table": "数据表或视图",
      "title": "数据源",
      "unbindableBody": "它展示的数据形态查询引擎尚未支持构建，因此它只会渲染自带的示例内容。",
      "unbindableTitle": "此小组件尚不能查询数据",
      "unboundBody": "它在这里和线上页面上显示的都是示例数字。请将它连接到数据表以显示真实数据。",
      "unboundTitle": "未连接到你的数据",
      "unit": {
        "day": "按天",
        "hour": "按小时",
        "month": "按月",
        "quarter": "按季度",
        "week": "按周",
        "year": "按年"
      },
      "valueColumnRequired": "请选择要度量的列。",
      "valueColumn": "值列",
      "windowColumn": "日期列",
      "windowLast": "最近",
      "windowNone": "全部时间",
      "windowRequired": "与上一时间段对比需要一个日期列。",
      "windowUnit": {
        "day": "天",
        "hour": "小时",
        "month": "个月",
        "quarter": "个季度",
        "week": "周",
        "year": "年"
      },
      "windowUnitLabel": "单位",
      "role": {
        "flagKey": "键列",
        "flagValue": "开/关列"
      },
      "roleColumnsRequired": "请填写每个必填列，并且在已填写的列之前不能留空，因为这些列是按顺序读取的。",
      "readKind": "读取内容",
      "kind": {
        "query": "数据表的行",
        "cohort": "谁会回来（同期群）",
        "funnel": "行能走多远（漏斗）"
      },
      "lossyPeriodBody": "其固定时间段不在此显示，保存后将被丢弃。",
      "sectionCohort": "谁会回来",
      "cohort": {
        "first": "首个日期",
        "firstHelper": "每一行归入该日期所在周或月的组。",
        "firstRequired": "选择每一行开始的日期。",
        "returns": "回来所在的数据表",
        "returnsHelper": "一个含有指向这些行的列的数据表。",
        "noReturns": "没有数据表指向此表。",
        "returnsRequired": "选择行回来所在的数据表。",
        "returnsPlaceholder": "选择数据表…",
        "link": "关联列",
        "linkRequired": "选择指向此数据表的列。",
        "returnsDate": "回来的日期",
        "returnsDateRequired": "选择行回来的日期。",
        "unit": "分组方式",
        "periods": "显示的周期数",
        "periodsHelper": "2 到 12 个，含当前周期。",
        "value": "每个单元格显示",
        "percent": "占该组的比例",
        "count": "回来的数量"
      },
      "sectionFunnel": "行能走多远",
      "funnel": {
        "by": "步骤",
        "byStages": "选项列的阶段",
        "byDates": "日期列，按顺序",
        "stageColumn": "选项列",
        "noChoices": "此数据表没有选项列。",
        "stageColumnRequired": "选择一个选项列。",
        "steps": "步骤，按顺序",
        "stepsHelper": "处于较后步骤的行也计入之前的每一步。",
        "stepsRequired": "选择 2 到 12 个步骤。",
        "dates": "当某行的该日期及之前所有日期都已填写时，即视为到达该步骤。",
        "step": "第 {n} 步",
        "removeStep": "移除第 {n} 步",
        "addStep": "添加步骤",
        "datesRequired": "选择 2 到 6 个不同的日期列，且不留空步骤。",
        "follows": "仅限看板时间段内的行",
        "on": "时间段读取依据",
        "onFirst": "第一步的日期",
        "onRequired": "选择读取时间段所依据的日期。"
      }
    }
  },
  "setup": {
    "title": "设置 Adminium",
    "subtitle": "创建第一位管理员。此操作只进行一次。",
    "progress": "设置进度",
    "steps": {
      "account": "管理员账户",
      "consent": "隐私"
    },
    "account": {
      "name": "你的姓名",
      "email": "邮箱",
      "emailInvalid": "请输入有效的邮箱地址。",
      "password": "密码",
      "passwordHelper": "至少 {min} 个字符。",
      "passwordTooShort": "请至少使用 {min} 个字符。",
      "confirm": "确认密码",
      "passwordMismatch": "两次输入的密码不一致。",
      "continue": "继续",
      "strength": "密码强度",
      "strengthLevels": {
        "weak": "弱",
        "fair": "一般",
        "good": "良好",
        "strong": "强"
      }
    },
    "consent": {
      "telemetry": {
        "title": "共享匿名使用数据",
        "description": "帮助我们了解应优先支持哪些数据库引擎。默认关闭，除非你主动开启。"
      },
      "updates": {
        "title": "检查新版本",
        "description": "当有新版本（包括安全修复）可用时显示提示。这会向 GitHub 查询最新发行版，因而会向 GitHub 暴露本实例的 IP 地址和版本。除此之外不会发送任何内容。"
      },
      "sentTitle": "发送的内容仅限于：",
      "sent": {
        "instanceId": "一个随机实例 ID（在本地生成的 UUID；不由你的姓名、主机或数据库推导而来）",
        "version": "本实例运行的 Adminium 版本",
        "engines": "已连接的数据库引擎类型（例如 “postgres”）——仅类型"
      },
      "neverTitle": "绝不发送：",
      "never": {
        "schema": "你的表结构——不含任何表名、列名或枚举名",
        "rows": "你的数据——从不发送任何一行",
        "connections": "连接字符串、主机名或凭据",
        "people": "用户的邮箱、姓名或 ID",
        "llm": "AI 提示词或运行内容"
      },
      "reversible": "两项默认均为关闭，之后你可以随时在“设置”中更改。",
      "back": "返回",
      "finish": "创建管理员账户"
    },
    "error": {
      "alreadyCompleted": "本实例已完成设置。请使用现有的管理员账户登录。",
      "rejected": "服务器拒绝了这些信息。请检查邮箱和密码后重试。",
      "failed": "设置失败。请检查网络连接后重试。"
    }
  },
  "about": {
    "title": "关于 Adminium",
    "subtitle": "版本、许可证，以及本实例源代码的位置。",
    "version": "版本",
    "license": "许可证",
    "metaStore": "元数据存储",
    "node": "Node.js",
    "engine": {
      "postgres": "PostgreSQL",
      "mysql": "MySQL / MariaDB",
      "sqlite": "SQLite"
    },
    "licenseCard": {
      "title": "自由与开源",
      "body": "Adminium 基于 MIT 许可证开源。你可以自由地使用、研究、修改和分享它，也可以出售它或为他人托管；只需在代码中保留版权和许可声明。"
    },
    "viewLicense": "阅读许可证",
    "viewSource": "获取源代码",
    "updates": {
      "title": "更新",
      "description": "本实例是否检查新版本。"
    },
    "update": {
      "disabled": "更新检查已关闭，因此本实例从不联系 GitHub。可在“设置”中开启以获知新版本。",
      "current": "你正在使用最新版本。",
      "available": "Adminium {version} 已发布",
      "availableBody": "你当前运行的是 {version}。",
      "viewRelease": "查看发行说明"
    },
    "desktop": {
      "unknown": "未知",
      "appVersion": "应用版本",
      "serverVersion": "服务器版本",
      "migration": "元数据库迁移",
      "electron": "Electron",
      "chromium": "Chromium",
      "runtimeNode": "Node 运行时",
      "system": {
        "title": "系统"
      },
      "dataDir": "数据目录",
      "reveal": "在文件夹中显示",
      "secret": {
        "title": "密钥存储",
        "safe": "由操作系统加密",
        "plainWarning": "此电脑没有可用的系统钥匙串，因此你的 Adminium 密钥以未加密方式存储在磁盘上。任何能读取本机文件的人都能读取它。请设置登录钥匙串（或 Linux 密钥服务）并重启 Adminium 以保护它。"
      },
      "updates": {
        "title": "更新",
        "mode": {
          "notify": "有新版本时通知我",
          "manual": "仅在我检查时",
          "disabled": "关闭（离线）"
        },
        "disabledBody": "自动更新已关闭（离线）。请手动安装新版本。",
        "check": "检查更新",
        "checking": "正在检查…",
        "lastChecked": "上次检查 {when}",
        "available": "版本 {version} 可用",
        "none": "你已是最新版本。",
        "unavailable": "此安装已关闭更新。",
        "error": "无法检查更新。",
        "download": "下载更新",
        "downloading": "正在下载… {percent}%",
        "downloaded": "版本 {version} 已可安装",
        "restart": "重启以安装",
        "downloadError": "下载未完成。你可以重试。",
        "toast": {
          "available": "有新版本的 Adminium 可用",
          "view": "查看",
          "downloading": "正在后台下载更新",
          "downloaded": "更新已可安装",
          "downloadedBody": "重启 Adminium 以完成更新。",
          "restart": "立即重启",
          "failed": "无法下载更新"
        }
      },
      "legal": {
        "title": "许可证",
        "agpl": "Adminium Desktop 基于 MIT 许可证开源。",
        "viewLicense": "查看许可证",
        "licenseTitle": "MIT 许可证",
        "licenseUnavailable": "此构建中没有随附的许可证文件。",
        "viewNotices": "第三方许可证",
        "noticesTitle": "第三方声明",
        "noticesUnavailable": "第三方声明在应用打包时生成，此构建中不可用。",
        "source": "源代码",
        "close": "关闭"
      },
      "telemetry": {
        "title": "匿名使用数据",
        "label": "共享匿名使用数据",
        "description": "帮助我们决定优先支持哪些数据库引擎。除非你开启，否则默认关闭；绝不会发送架构、数据或个人信息。",
        "saveFailed": "无法保存该设置。请重试。"
      },
      "diagnostics": {
        "title": "诊断",
        "description": "有助于你报告问题的详细信息。不包含任何架构或数据。",
        "copy": "复制诊断信息",
        "copied": "已复制",
        "showLogs": "显示日志",
        "dataSize": "数据大小：{size}"
      }
    },
    "putOnline": {
      "title": "将其上线",
      "body": "让此安装在它自己的公开地址上运行。",
      "cta": "将其上线…"
    },
    "countryCredit": {
      "before": "访客所在国家：",
      "after": "（{licence}），数据来自 {month}。"
    }
  },
  "changelog": {
    "title": "更新日志",
    "subtitle": "产品更新与版本发布。",
    "allReleases": "全部版本",
    "tag": {
      "new": "新增",
      "improved": "改进",
      "fixed": "修复",
      "security": "安全"
    },
    "filter": {
      "all": "全部",
      "label": "按类型筛选变更"
    },
    "empty": {
      "title": "该筛选下暂无内容",
      "body": "还没有版本包含此类变更。",
      "clear": "显示全部变更"
    }
  },
  "kb": {
    "title": "知识库",
    "subtitle": "{count, plural, other {# 篇指南}} · 完整文档见 docs.adminium.dev",
    "openDocs": "打开文档",
    "browse": "按主题浏览",
    "hero": {
      "title": "需要什么帮助？",
      "subtitle": "搜索指南、API 文档与故障排查。",
      "placeholder": "搜索知识库…",
      "label": "搜索知识库",
      "clear": "清除搜索"
    },
    "category": {
      "start": "入门",
      "connect": "连接数据",
      "api": "API 与开发",
      "security": "安全与访问",
      "selfhost": "自托管",
      "trouble": "故障排查",
      "count": "{count, plural, other {# 篇文章}}",
      "selected": "筛选中"
    },
    "list": {
      "all": "全部指南",
      "clear": "清除筛选"
    },
    "empty": {
      "title": "没有匹配的指南",
      "body": "换个关键词，或前往 docs.adminium.dev 搜索完整文档。",
      "openDocs": "打开文档"
    },
    "article": {
      "apiKeys": {
        "title": "使用 API 密钥鉴权",
        "excerpt": "创建与吊销密钥，以及密钥为何只向你展示一次。"
      },
      "audit": {
        "title": "阅读审计日志",
        "excerpt": "谁在何时、从何处更改了什么。"
      },
      "backup": {
        "title": "备份与迁移实例",
        "excerpt": "export-zip 打包服务器配置；导入后可在别处重放同一套设置。"
      },
      "columnRules": {
        "title": "列规则",
        "excerpt": "什么填充列、列接受什么、限制是什么——每次写入都生效，而不只是某一个表单。"
      },
      "connectDb": {
        "title": "连接你的第一个数据库",
        "excerpt": "将 Adminium 指向 PostgreSQL、MySQL 或 SQLite，生成后台管理应用。"
      },
      "connectionFails": {
        "title": "数据库连接失败",
        "excerpt": "查看诊断卡片：主机、端口、TLS，以及数据库需放行的 IP。"
      },
      "createDialog": {
        "title": "“新建”与“编辑”对话框",
        "excerpt": "每个字段从何而来，以及如何自行设计而不用生成的表单。"
      },
      "docker": {
        "title": "使用 Docker 自托管",
        "excerpt": "官方镜像、docker-compose，以及独立元数据库的运行方式。"
      },
      "firstAdmin": {
        "title": "创建第一位超级管理员",
        "excerpt": "首次运行向导会询问什么，以及它为何只能运行一次。"
      },
      "install": {
        "title": "安装 Adminium",
        "excerpt": "用一条命令创建项目，或通过 docker run 或源码检出运行 Adminium。"
      },
      "lineItems": {
        "title": "明细行与预订",
        "excerpt": "带实时合计的子行表格、了解已有预订的日历，以及每个标签一条记录。"
      },
      "manifest": {
        "title": "页面清单",
        "excerpt": "页面如何以配置描述，以及如何手工编辑。"
      },
      "missingTables": {
        "title": "内省后缺少表",
        "excerpt": "模式可见性、被排除的表，以及重新运行生成。"
      },
      "readOnly": {
        "title": "使用只读角色",
        "excerpt": "内省仅读取模式元数据。请只授予 Adminium 必需的最小权限。"
      },
      "rest": {
        "title": "REST API 参考",
        "excerpt": "生成应用暴露的每个端点，含请求与响应结构。"
      },
      "publicApi": {
        "title": "为你的页面配置端点和密钥",
        "excerpt": "让页面或其他服务器调用你选定的表，密钥的权限限定在所选端点和方法内。"
      },
      "apiDocsPage": {
        "title": "API 文档页面",
        "excerpt": "发布 /api-docs，让调用你的 API 的人可以浏览接口并试发请求。"
      },
      "roles": {
        "title": "角色与权限",
        "excerpt": "分配查看者、编辑者与管理员，并用权限矩阵自建角色。"
      },
      "schemaFile": {
        "title": "从模式文件生成",
        "excerpt": "上传 Prisma schema、Django models.py、Rails schema.rb 或 .sql 转储 —— 无需数据库连接。"
      },
      "secrets": {
        "title": "Adminium 如何保存你的机密",
        "excerpt": "连接凭据使用 ADMINIUM_SECRET 加密存储，API 密钥则以哈希保存。"
      },
      "tableFilters": {
        "title": "筛选表格",
        "excerpt": "六种筛选、页面自动获得的两个筛选，以及它们如何随保存的视图一起保留。"
      },
      "telemetry": {
        "title": "遥测与更新检查",
        "excerpt": "两者均为选择性开启，默认关闭。开启后会发送哪些内容。"
      },
      "saveAsApp": {
        "title": "将数据库另存为应用",
        "excerpt": "把你在一个数据库上搭建的内容变成应用文件，包括检查、指纹和你保存过的每个版本。"
      },
      "installOwnApp": {
        "title": "安装别人保存的应用",
        "excerpt": "安装应用文件前的检查、它如何更新，以及每一种拒绝情况的通俗说明。"
      },
      "appsPerDatabase": {
        "title": "一个应用用于多个数据库",
        "excerpt": "为每个数据库各安装一次同一个应用：每一份各自保留什么，以及所有副本共用一个版本。"
      },
      "workspaces": {
        "title": "工作区",
        "excerpt": "把服务器的数据库分组为工作区，每家企业一个，并选择菜单如何显示它们。"
      },
      "workspaceSenders": {
        "title": "每个工作区一个发件人",
        "excerpt": "为每个工作区设置自己的发件人名称、发件地址和邮寄地址，并选择模板以谁的身份发送。"
      },
      "workspaceFiles": {
        "title": "工作区文件",
        "excerpt": "把工作区的所有数据库保存为一个文件，安装到另一台服务器上，并完成中途停止的安装。"
      }
    }
  },
  "desktop": {
    "settings": {
      "explainer": "这些设置仅适用于这台电脑上的 Adminium 应用，保存在本机，不会保存到服务器的设置中。",
      "title": "桌面设置"
    },
    "security": {
      "heading": "登录"
    },
    "requireLogin": {
      "label": "在此设备上要求登录",
      "description": "Adminium 通常会在这台电脑上自动登录。开启后，每次启动都会要求输入密码——如果其他人也能使用这台电脑，建议开启。该设置将在下次打开 Adminium 时生效。",
      "savedOn": "下次启动时需要登录",
      "savedOff": "Adminium 将在这台电脑上跳过登录",
      "saveFailed": "无法保存该设置，请重试。"
    },
    "chip": {
      "local": "本地",
      "lanShare": "本地 · 已在局域网共享",
      "remoteDb": "本地 + 远程数据库",
      "remoteDbOffline": "远程数据库离线",
      "remoteDbOfflineDetail": "无法连接 {names}。这些连接的页面会显示重新连接状态。"
    },
    "lan": {
      "heading": "在局域网中共享",
      "label": "允许此网络中的其他设备使用 Adminium",
      "description": "同一网络中的其他电脑、平板和手机可以在浏览器中打开 Adminium，并用各自的账户登录。Adminium 必须在这台电脑上保持打开，他们才能访问。",
      "savedOn": "正在局域网中共享",
      "savedOff": "已停止共享 — Adminium 恢复为仅限这台电脑",
      "saveFailed": "无法更改网络共享",
      "noUsers": "目前只有你拥有账户，因此还没有其他人能登录。共享仍然可用 — 只是需要先邀请其他人才能使用。",
      "usersUnknown": "Adminium 无法检查这台电脑上还有谁拥有账户。共享仍然有效，任何拥有账户的人都可以登录——只有这项检查失败了。",
      "acknowledge": "我知道了 — 我接下来会邀请其他人",
      "port": "端口",
      "portHelper": "默认 {port}",
      "portInvalid": "请输入 1024 到 65535 之间的数字。",
      "applyPort": "更改端口",
      "portInUse": "端口 {port} 已被其他程序占用。",
      "portInUseHint": "未做任何更改 — 共享仍处于关闭状态。",
      "portInUseNoSuggestion": "未做任何更改。请尝试其他端口。",
      "tryPort": "尝试 {port}",
      "urlsHeading": "在其他设备上打开",
      "noUrls": "这台电脑当前未连接到网络，因此没有可共享的地址。连接 Wi-Fi 或插入网线后，此列表会自动填充。",
      "copyUrl": "复制",
      "sessions": "{count, plural, =0 {没有来自此网络的设备登录} other {已有 # 台设备从此网络登录}}",
      "sessionsUnknown": "正在检查已连接的设备…",
      "pending": "正在开始共享…",
      "mismatch": "Adminium 在此网络中仍可访问",
      "mismatchBody": "共享已关闭，但服务器尚未释放网络。请重启 Adminium 以关闭它。",
      "transportTitle": "局域网中的流量未加密。",
      "transportBody": "仅在你信任的网络中共享。如需远程访问，请使用置于 HTTPS 之后的 Adminium 自托管版本。",
      "firewall": "首次共享时，操作系统会询问是否允许传入连接 — 请选择\"允许\"，否则其他设备将无法访问 Adminium。",
      "manageTeam": "管理用户与角色"
    },
    "stop": {
      "turn": "Designer 正在进行一轮操作。",
      "start": "正在向此项目添加应用。",
      "save": "正在保存你的更改。",
      "restore": "正在恢复较早的版本。",
      "style": "正在更改样式。",
      "other": "此项目正在更改中。",
      "quitDetail": "如果现在退出，它会停在当前位置。已写入的内容会保留。",
      "closeDetail": "如果现在关闭项目，它会停在当前位置。已写入的内容会保留。",
      "quitAnyway": "仍然退出",
      "closeAnyway": "仍然关闭",
      "keepWorking": "继续工作",
      "shareDetail": "如果现在共享，它会停在当前位置。已写入的内容会保留。",
      "shareAnyway": "停止并共享"
    },
    "shared": {
      "banner": "此项目正在你的网络上共享。共享期间 Designer 处于关闭状态。",
      "details": "共享详情"
    }
  },
  "capabilities": {
    "heading": "应用权限",
    "description": "您安装的应用可以请求使用本计算机的硬件。您需逐一批准，并可随时撤销访问权限。",
    "grantedTo": "已允许 {app}",
    "status": {
      "available": "可用",
      "stub": "尚不可用",
      "unavailable": "不可用"
    },
    "allow": {
      "action": "允许…"
    },
    "revoke": {
      "action": "撤销",
      "saved": "已撤销访问权限",
      "failed": "无法撤销访问权限，请重试。"
    },
    "grant": {
      "saved": "已允许访问",
      "failed": "无法允许访问，请重试。"
    },
    "catalog": {
      "printerEscpos": {
        "name": "小票打印机 (ESC/POS)",
        "scope": "在小票打印机上打印并打开连接的钱箱"
      }
    },
    "consent": {
      "title": "允许 {app}？",
      "subtitle": "{app} 请求使用本计算机的硬件。",
      "willAllow": "这将允许 {app}：",
      "revokeNote": "您可以随时在“设置 → 桌面”中撤销。仅允许您信任的应用。",
      "deny": "暂不",
      "approve": "允许"
    }
  },
  "board": {
    "addCard": "添加卡片",
    "compose": {
      "placeholder": "卡片标题…",
      "add": "添加",
      "cancel": "取消"
    },
    "empty": {
      "title": "没有看板列",
      "body": "添加状态字段以将卡片分组到列中。",
      "noRowsTitle": "还没有卡片",
      "noRowsBody": "表中一有行，卡片就会显示在这里。"
    }
  },
  "calendar": {
    "dateRange": "日期范围",
    "compose": {
      "placeholder": "事件标题…",
      "add": "添加",
      "cancel": "取消",
      "open": "添加事件",
      "choose": "此事件的对象",
      "choosePlaceholder": "请选择…"
    },
    "agenda": {
      "empty": "暂无安排"
    }
  },
  "scheduler": {
    "prevWeek": "上一周",
    "nextWeek": "下一周",
    "week": "周",
    "month": "月",
    "resource": "资源",
    "coverage": "覆盖",
    "addShift": "添加班次",
    "shiftCount": "{n} 个班次"
  },
  "planning": {
    "drawer": {
      "close": "关闭",
      "loading": "正在加载记录",
      "error": "无法加载此记录。"
    }
  },
  "chat": {
    "messageSent": "消息已发送",
    "sendFailed": "消息发送失败。"
  },
  "templates": {
    "crud": {
      "title": "记录",
      "description": "可搜索的数据表格，支持新增、编辑和删除。"
    },
    "dashboard": {
      "title": "仪表盘",
      "description": "由你自行排布的图表与指标网格。"
    },
    "board": {
      "title": "看板",
      "description": "按状态分列的卡片，可在列之间拖动。"
    },
    "calendar": {
      "title": "日历",
      "description": "按日期排布在月视图或周视图网格中的记录。"
    },
    "scheduler": {
      "title": "排班",
      "description": "谁在做什么——以每人一行的时间轴呈现。"
    },
    "logViewer": {
      "title": "日志",
      "description": "密集且可筛选的事件行，附详细追踪。"
    },
    "files": {
      "title": "文件",
      "description": "以可浏览的资料库形式展示文件与文件夹。"
    },
    "chat": {
      "title": "聊天",
      "description": "带消息历史的会话线程。"
    },
    "builder": {
      "title": "构建器",
      "description": "用于制作文档与模板的拖放画布。"
    },
    "wizard": {
      "title": "向导",
      "description": "引导式的分步流程，逐步完成任务。"
    },
    "settings": {
      "title": "设置",
      "description": "以表单显示一条记录的设置。"
    },
    "directory": {
      "title": "通讯录",
      "searchPlaceholder": "搜索人员…",
      "allFilter": "全部",
      "clearFilters": "清除筛选",
      "detailTitle": "人员",
      "emptyTitle": "还没有人员",
      "emptyBody": "表中有数据后，人员将显示在这里。",
      "noMatchesTitle": "没有匹配的人员",
      "noMatchesBody": "试试其他搜索词或移除筛选。",
      "errorTitle": "无法加载此通讯录",
      "loading": "正在加载人员",
      "memberCount": "{count} 人",
      "description": "以卡片展示人员，并附组织架构图。"
    },
    "masterDetail": {
      "title": "列表与详情",
      "allFilter": "全部",
      "clearFilters": "清除筛选",
      "emptyTitle": "这里还没有内容",
      "emptyBody": "表中有数据后，记录将显示在这里。",
      "noMatchesTitle": "没有匹配的记录",
      "noMatchesBody": "试试移除筛选。",
      "errorTitle": "无法加载此列表",
      "loading": "正在加载记录",
      "selectPrompt": "选择一条记录",
      "description": "左侧是列表，选中的记录显示在旁边。"
    },
    "queueInbox": {
      "title": "队列",
      "approve": "批准",
      "reject": "拒绝",
      "allSegment": "全部",
      "approvedToast": "已批准 {count} 项。",
      "rejectedToast": "已拒绝 {count} 项。",
      "undoneToast": "已撤销该决定。",
      "failedToast": "操作失败。",
      "bulkFailed": "所选行中有 {failed}/{total} 行未能更新。",
      "undoFailedToast": "无法撤销该决定。",
      "rejectTitle": "拒绝请求",
      "rejectCount": "已选 · {count}",
      "rejectNote": "请求者将收到通知及您的备注。",
      "rejectPlaceholder": "为请求者添加备注…",
      "rejectConfirm": "拒绝",
      "emptyTitle": "队列为空",
      "emptyBody": "新请求到达后将显示在这里。",
      "caughtUpTitle": "全部处理完毕",
      "caughtUpBody": "此标签页当前没有请求。",
      "errorTitle": "无法加载此队列",
      "loading": "正在加载队列",
      "selectPrompt": "选择一个请求",
      "daysUnit": "{count} 天",
      "description": "带有通过与拒绝操作的工作队列。"
    }
  },
  "reports": {
    "title": "定时报告",
    "subtitle": "页面的定期数据快照，以应用内通知送达。",
    "new": "新建报告",
    "loadFailed": "无法加载定时报告。",
    "saveFailed": "无法保存此报告。",
    "nextRun": "下次运行",
    "emptyTitle": "还没有定时报告",
    "emptyBody": "创建一个，即可定期获取任意表页面的数据快照。",
    "createTitle": "新建定时报告",
    "editTitle": "编辑定时报告",
    "nameLabel": "名称",
    "namePlaceholder": "例如：每周营收",
    "pageLabel": "页面",
    "pagePlaceholder": "选择页面…",
    "frequencyLabel": "频率",
    "frequency": {
      "daily": "每天",
      "weekly": "每周",
      "monthly": "每月"
    },
    "dayOfWeekLabel": "星期",
    "dayOfMonthLabel": "每月日期",
    "timeLabel": "时间",
    "timezoneLabel": "时区",
    "formatLabel": "送达方式",
    "formatHint": "数据快照（PDF/PNG 渲染将在后续版本推出）——每次运行都会生成 CSV 快照和应用内通知。",
    "recipientsLabel": "收件人",
    "recipientsHint": "与报告一起保存。邮件送达将在后续版本推出——目前运行结果以应用内通知提醒您。",
    "deliveryBadge": "CSV 快照",
    "delete": "删除",
    "create": "创建",
    "cadence": {
      "daily": "每天 {time}（{zone}）",
      "weekly": "每周 · {day} {time}（{zone}）",
      "monthly": "每月 · {day} 日 {time}（{zone}）"
    }
  },
  "notifications": {
    "channel": {
      "inApp": "应用内",
      "email": "邮件",
      "push": "推送"
    },
    "event": {
      "reportReady": "定时报告已就绪",
      "reportFailed": "定时报告失败",
      "backupCompleted": "备份完成",
      "ruleNotice": "规则发出的通知",
      "mention": "有人提到了我",
      "formsAnswer": "表单有新回答",
      "formsLimit": "表单已达到上限",
      "chatBudget": "聊天的自动回答今天已停止",
      "chatWaiting": "网站聊天正在等待人工",
      "chatPaused": "新的网站聊天已暂停",
      "translationsFilled": "一次 AI 填写已结束",
      "mailMailbox": "某个邮箱已停止接收邮件",
      "mailSending": "邮件已停止通过登录发出",
      "deskReplyUndelivered": "有回复未送达客户",
      "deskMailHeld": "服务台有一封被暂扣的邮件",
      "deskAssigned": "有工单分配给您",
      "deskAtRisk": "工单的目标有风险",
      "deskWeek": "您团队在客服中心的一周",
      "pinTablet": "共用平板电脑上多次输入了错误的 PIN 码",
      "pinNewCode": "有人为您生成了共用平板电脑的新初始码"
    }
  },
  "theme": {
    "toLight": "浅色模式",
    "toDark": "深色模式"
  },
  "audit": {
    "action": {
      "view": "查看"
    },
    "actor": {
      "apiKey": "API 密钥",
      "automation": "自动化",
      "system": "系统",
      "user": "用户"
    },
    "category": {
      "auth": "登录与账户",
      "automation": "自动化",
      "connection": "连接",
      "data": "记录",
      "export": "导入与导出",
      "llm": "AI 辅助",
      "rbac": "角色与权限",
      "schema": "架构",
      "settings": "设置",
      "system": "系统",
      "addOn": "附加组件",
      "app": "应用",
      "payments": "付款",
      "leads": "查找公司"
    },
    "column": {
      "action": "操作",
      "actor": "操作者",
      "category": "类别",
      "details": "详情",
      "when": "时间"
    },
    "drawer": {
      "actorId": "操作者 ID",
      "actorKind": "操作者类型",
      "after": "变更后",
      "before": "变更前",
      "category": "类别",
      "changes": "更改",
      "connection": "连接",
      "field": "字段",
      "ip": "IP 地址",
      "noChanges": "此操作未记录变更前后的快照。",
      "none": "无",
      "requestId": "请求 ID",
      "resource": "资源",
      "subtitle": "{actor} · {when}",
      "truncated": "已在 16 KB 处截断",
      "userAgent": "用户代理",
      "subtitleVia": "{actor}，通过 {name} · {when}"
    },
    "empty": {
      "body": "对数据、架构、设置和权限的更改，会在发生时记录到这里。",
      "filtered": {
        "body": "请扩大日期范围，或清除类别筛选。",
        "title": "没有符合这些筛选条件的记录"
      },
      "title": "还没有记录任何日志"
    },
    "filterActor": "操作者 ID",
    "filterCategoryAny": "任意类别",
    "filterCategory": "按类别筛选",
    "filterFrom": "起始",
    "filterTo": "截止",
    "listFailed": {
      "title": "无法加载审计日志"
    },
    "loadMore": "加载更早的记录",
    "subtitle": "此服务器上的每一项更改、由谁做出，以及改动了什么。",
    "title": "审计日志",
    "via": "通过 {name}"
  },
  "security": {
    "password": {
      "changedBody": "下次登录时请使用新密码。其他设备仍保持登录——如果希望它们退出，请结束这些会话。",
      "changed": "密码已更改",
      "confirm": "确认新密码",
      "current": "当前密码",
      "failed": "无法更改你的密码",
      "helper": "至少 {min} 个字符。",
      "mismatch": "两次输入的密码不一致。",
      "new": "新密码",
      "submit": "更改密码",
      "title": "密码"
    },
    "sessions": {
      "expires": "{at} 过期",
      "failedBody": "这个列表是唯一能显示你的账户在哪些地方登录的地方，因此列表为空时应当视为情况未知，而不是没有任何登录。",
      "failed": "无法读取你的会话",
      "ip": "IP {ip}",
      "loading": "正在查找其他已登录的设备…",
      "noIp": "未记录 IP",
      "revokeBody": "该会话会立即结束，正在使用它的人必须重新登录。",
      "revokeFailed": "无法让该设备退出登录",
      "revokeTitle": "让此设备退出登录",
      "revoke": "退出登录",
      "seenUnknown": "最后活动：未知",
      "seen": "最后活动于 {since}",
      "thisDevice": "此设备",
      "title": "已登录的设备",
      "unknownDevice": "无法识别的设备"
    },
    "subtitle": "你的密码、你的双重验证，以及你已登录的每一处。",
    "title": "安全",
    "twoFactor": {
      "activateFailed": "该验证码未被接受",
      "activate": "开启双重验证",
      "body": "验证器应用会生成一个 6 位数字验证码，Adminium 会在你输入密码之后要求提供它。",
      "code": "验证器应用中的验证码",
      "copyKey": "复制设置密钥",
      "copyLink": "复制设置链接",
      "disableBody": "你的账户将恢复为仅使用密码，你的恢复代码也会失效。",
      "disableConfirm": "关闭",
      "disableFailed": "无法关闭双重验证",
      "disablePassword": "你的密码",
      "disableTitle": "关闭双重验证",
      "disable": "关闭双重验证",
      "enrollFailed": "无法开始设置",
      "enroll": "设置双重验证",
      "hide": "隐藏设置密钥",
      "off": "未启用",
      "on": "已启用",
      "recovery": {
        "body": "如果你丢失了验证器，每个恢复代码可以让你登录一次。它们只在此刻显示这一次。",
        "copy": "复制恢复代码",
        "title": "保存你的恢复代码"
      },
      "reveal": "显示设置密钥",
      "secretHelper": "无法扫描？把设置链接粘贴到你的验证器应用中，或者手动输入密钥。",
      "qr": "用验证器应用扫描的二维码",
      "scan": "用手机上的验证器应用扫描此码，然后输入它显示的代码。此码仅在此时显示。",
      "secret": "设置密钥",
      "title": "双重验证"
    },
    "figma": {
      "title": "Figma",
      "none": "未连接。请在设计器的“附加”菜单中选择“从 Figma…”来连接 Figma。",
      "connectedAs": "已作为 {handle} 连接到 Figma",
      "kept": "仅为你加密保存在此服务器上。只有你自己的导入会使用它。",
      "environment": "正在使用此项目环境中设置的 Figma 令牌。",
      "changeToken": "更换令牌",
      "disconnect": "断开连接",
      "newToken": "新令牌",
      "saveToken": "保存令牌",
      "cancel": "取消",
      "close": "关闭",
      "refused": "Figma 未接受此令牌。请检查后重新粘贴。",
      "off": "此服务器已关闭 Figma：网络功能已关闭。",
      "unreachable": "Figma 没有响应。请稍后重试。",
      "disconnectTitle": "断开 Figma 连接？",
      "disconnectBody": "已在设计器中的导入内容会保留。"
    }
  },
  "team": {
    "action": {
      "reactivate": "恢复",
      "remove": "删除",
      "resend": "新链接",
      "roles": "角色",
      "suspend": "暂停",
      "handOn": "移交其行"
    },
    "column": {
      "actions": "操作",
      "lastSeen": "最后活动",
      "person": "人员",
      "roles": "角色",
      "status": "状态",
      "teams": "团队"
    },
    "counts": "活跃 {active} · 已邀请 {invited} · 已暂停 {suspended}",
    "empty": {
      "body": "邀请一位同事，让他拥有自己的登录账户和角色。",
      "filtered": {
        "body": "清除筛选条件即可查看完整名单。",
        "title": "没有符合这些筛选条件的人"
      },
      "title": "目前只有你拥有账户"
    },
    "filterRoleAny": "任意角色",
    "filterRole": "按角色筛选",
    "filterStatusAny": "任意状态",
    "filterStatus": "按状态筛选",
    "invite": {
      "copied": "已复制",
      "copyLink": "复制链接",
      "created": {
        "body": "请你自己把这个链接发送给 {email}。它只显示这一次——Adminium 只保存它的哈希值，所以一旦丢失，你就必须删除这条邀请并重新签发一条新的。",
        "title": "邀请已创建",
        "bodyEmailed": "Adminium 已通过电子邮件将此链接发送给 {email}。链接也显示在这里，以防邮件未送达；它只显示一次——Adminium 只保存其哈希值。"
      },
      "emailIt": "通过邮件发送邀请",
      "expiresRelative": "该链接将于 {at}（{relative}）过期。",
      "expires": "该链接将于 {at} 过期。",
      "noEmail": {
        "smtp": "此实例未配置 SMTP 服务器，因此没有任何可用于发送邮件的途径。请通过你已经信任的渠道分享该链接。",
        "title": "Adminium 没有通过邮件发送这个链接",
        "unknown": "Adminium 无法确认此实例是否能够发送邮件。请通过你已经信任的渠道分享该链接。"
      },
      "emailed": {
        "title": "Adminium 已通过电子邮件发送此链接",
        "body": "邀请正在发送给 {email}。如果几分钟后仍未收到，请通过您信任的渠道分享上面的链接。"
      }
    },
    "inviteButton": "邀请同事",
    "inviteDialog": {
      "description": "Adminium 会创建账户，并给你一个一次性的激活链接，由你转交给对方。",
      "emailPlaceholder": "name@example.com",
      "email": "邮箱",
      "failed": "无法创建邀请",
      "namePlaceholder": "例如：李明",
      "name": "姓名",
      "rolesHelper": "请选择能让他完成本职工作的最小权限角色。之后可以随时更改。",
      "roles": "角色",
      "submit": "创建邀请",
      "title": "邀请同事"
    },
    "listFailed": {
      "title": "无法加载成员名单"
    },
    "loadMore": "加载更多",
    "neverSignedIn": "从未登录",
    "noRoles": "没有角色",
    "remove": {
      "body": "此操作会抹除 {name} 的账户、他们的偏好设置和登录会话，并从他们更改过的设置记录中清空其姓名。改为暂停则会保留所有这些内容，只是不再允许他们登录。此操作无法撤销。",
      "confirm": "永久删除",
      "prompt": "输入“{email}”以确认",
      "title": "永久删除账户",
      "failed": "未删除该账户",
      "rows": {
        "needed": "请先选择由谁接手这些行。",
        "line": "{table}：{count}",
        "to": "移交给",
        "choose": "选择人员…",
        "kept": "私有表中的行保持原样：其他人都不能读取。",
        "unreadable": "无法检查 {names}。那里的行可能仍提到此人。"
      }
    },
    "roles": {
      "unavailable": "你的账户无法查看角色，因此这里无法分配任何角色。",
      "above": "拥有你没有的权限的角色，无法在此授予或移除。",
      "refused": "你只能授予其权限你自己都拥有的角色，也不能移除权限比你多的角色。",
      "accountRefused": "此人拥有你无法触及的权限或数据行，因此你无法更改其邮箱或向其发送新的登录链接。",
      "reachRefused": "这会让你能访问你的角色未授予的行。",
      "signInLocked": "此人拥有你无法触及的权限或数据行，因此只有能触及这些内容的人才能发送新链接。"
    },
    "rolesDialog": {
      "description": "用户会获得其所持有的全部角色的权限并集。",
      "failed": "无法更改角色",
      "title": "{name} 的角色",
      "invitedNote": "为此人分配其他角色会使其当前邀请失效：之后请向其发送新链接。"
    },
    "rolesLocked": "更改角色需要“管理角色”权限。",
    "search": "搜索姓名或邮箱",
    "sampleNote": "{count} 位示例人员来自某个应用的示例数据。他们无法登录，移除示例数据时会一并移除。",
    "status": {
      "active": "活跃",
      "invited": "已邀请",
      "sample": "示例人员",
      "suspended": "已暂停"
    },
    "subtitle": "所有可以登录的人，以及他们的角色和团队。",
    "title": "人员",
    "twoFactorOn": "已开启双重验证",
    "twoFactorShort": "2FA",
    "actionFailed": "未能完成此更改",
    "teams": {
      "title": "团队",
      "failed": "团队未更改",
      "over": "{name} 带领的人数超过 {max}。只能访问前 {max} 人的行。",
      "empty": "还没有团队",
      "deleteTitle": "删除“{name}”？",
      "deleteBody": "其负责人将不再能访问成员的行。任何人的账号和行都不会受到影响。",
      "delete": "删除团队",
      "memberCount": "{count, plural, other {# 人}}",
      "noMembers": "这个团队里还没有人。",
      "leads": "负责人",
      "removeLabel": "将 {name} 从 {team} 移除",
      "addMember": "选择人员…",
      "sample": "{name}（示例）",
      "add": "添加",
      "pageSubtitle": "一组组人员，每组都有负责人。",
      "notice": "当角色设为“其团队的”时，团队决定一个人能打开谁的记录。",
      "rolesLink": "角色与访问",
      "newTeam": "新建团队",
      "summary": "{teams, plural, other {# 个团队}} · {people, plural, other {# 人}}属于至少一个团队",
      "loadFailed": "无法读取团队。",
      "caption": "团队、各自的负责人及成员",
      "colTeam": "团队",
      "colLead": "负责人",
      "colMembers": "成员",
      "noLead": "无负责人",
      "onlyLead": "仅负责人",
      "inAll": "{names} · 共 {count, plural, other {# 人}}",
      "emptyBody": "在有团队之前，设为“其团队的”的角色与“自己的”能打开的行相同。",
      "untitled": "未命名团队",
      "sheetEyebrow": "团队",
      "nameLabel": "名称",
      "namePlaceholder": "例如：北区",
      "people": "人员",
      "peopleHint": "勾选负责人。负责人的“其团队的”涵盖这里的每个人。",
      "addLabel": "添加人员",
      "save": "保存团队",
      "needName": "请先为团队命名。"
    },
    "teamLeads": "{team}（负责人）",
    "handOver": {
      "title": "将其 {count, plural, other {# 行}}移交给…",
      "remove": "这些归 {name} 所有。永久删除后它们将无人负责：请选择由谁接手。",
      "suspend": "这些归 {name} 所有。暂停后它们仍归 {name}，直到有人接手。",
      "later": "{name} 已被暂停，这些仍归其所有。请选择由谁接手。",
      "keep": "暂不移交",
      "laterTitle": "移交 {name} 的行",
      "unknown": "无法读取哪些行指向 {name}。",
      "none": "没有行指向 {name}。",
      "failed": "行未移交",
      "confirm": "移交"
    },
    "suspend": {
      "title": "暂停 {name}？",
      "body": "{name} 将无法再登录，并会在所有地方退出登录。其账号、角色和历史都会保留，你可以重新启用。",
      "failed": "账号未暂停",
      "confirmHand": "移交并暂停"
    },
    "apiKeys": {
      "revokedOnSuspend": "{name} 创建的所有 API 密钥现在都会被吊销。重新启用 {name} 不会恢复这些密钥。",
      "revokedOnRemove": "{name} 创建的所有 API 密钥都会被吊销。"
    },
    "statusLinks": {
      "end": "终止 {name} 复制的 {count, plural, other {# 个状态页面链接}}",
      "why": "{name} 仍可能打开这些链接。已发送消息中的链接也会失效；下一条消息会生成新链接。",
      "confirm": "终止链接",
      "endAny": "终止 {name} 复制的所有状态页面链接"
    }
  },
  "invoices": {
    "copySuffix": "{name}（副本）",
    "untitled": {
      "invoice": "未命名发票",
      "template": "未命名模板"
    }
  },
  "reportBuilder": {
    "copySuffix": "{name}（副本）",
    "untitled": {
      "report": "未命名报告",
      "template": "未命名模板"
    }
  },
  "shell": {
    "assistant": {
      "open": "询问 {name}",
      "working": "{name} 正在处理",
      "unread": "1 条未读回答",
      "proposal": "有一项更改等待你确认"
    }
  },
  "quietHours": {
    "title": "免打扰时段",
    "leadOn": "在这些时段内，通知仍会显示在铃铛中，但不发出声音。只有其邮件会等待，在时段结束时发送。规则标为紧急的内容会立即发送。",
    "leadOff": "已关闭。通知及其邮件会即时送达。",
    "on": "开",
    "off": "关",
    "zone": "你的时区",
    "zoneDefault": "企业的时区（{zone}）",
    "days": "日期和时间",
    "fromShort": "从",
    "toShort": "至",
    "from": "免打扰开始，{day}",
    "to": "免打扰结束，{day}",
    "endsOn": "{day}结束",
    "copy": "每天使用{day}的时间",
    "example": "{day} {from} 到达的邮件会在{endDay} {to} 发送，除非其类型已在下方勾选。",
    "always": "仍立即通知我以下内容…",
    "alwaysNote": "摘要有自己的日期和时间，见下方。",
    "summariesTitle": "摘要",
    "summariesLead": "规则发给你的、包含你自己的行的邮件，例如每周摘要。每份都是邮件：在你的免打扰时段，它会像其他邮件一样等待。",
    "summariesOff": "已关闭。没有规则会给你发送摘要。你的日期和时间会保留，等你重新开启时使用。",
    "digestDay": "日期",
    "digestWhenRun": "各摘要生成的当天",
    "digestTime": "时间"
  },
  "consent": {
    "panel": {
      "title": "电子邮件同意",
      "replied": "已回复",
      "repliedHint": "对方回复了一封营销邮件。这会停止发给对方的邮件序列。",
      "record": "记录同意…",
      "saidNo": "已拒绝",
      "loadFailed": "无法加载电子邮件同意。",
      "retry": "重试",
      "loading": "正在加载电子邮件同意…",
      "banner": "自 {date} 起在禁止发送邮件名单上（{why}）。营销邮件会跳过对方；报价单、收据等服务邮件仍会送达。",
      "erased": "此人已被删除。其地址保留在禁止发送邮件名单上，因此不会再收到任何邮件。不保留关于此人的其他任何信息。",
      "noAddress": "此记录还没有电子邮件地址。",
      "history": "同意记录",
      "historyNote": "最新的在前。按发生时保存；条目无法编辑。",
      "historyEmpty": "尚无记录。"
    },
    "purpose": {
      "newsletter": "新闻通讯",
      "surveys": "调查"
    },
    "state": {
      "yes": "可发送邮件",
      "notAsked": "未询问",
      "unsubscribed": "已退订",
      "no": "已拒绝"
    },
    "why": {
      "link": "已退订",
      "spam": "被标记为垃圾邮件",
      "bounce": "邮件被退回",
      "hand": "手动添加",
      "relayUnsubscribe": "通过邮件服务退订",
      "oldMark": "在开始记录之前退订",
      "leadFinder": "通过 Lead finder 提出异议",
      "erased": "应要求删除"
    },
    "how": {
      "inPerson": "当面",
      "phone": "电话",
      "email": "电子邮件",
      "paper": "纸质"
    },
    "line": {
      "form": "在表单“{form}”中同意",
      "formVersion": "在表单“{form}”中同意（措辞 {version}）",
      "confirmed": "已通过电子邮件确认",
      "confirmedOn": "已于 {date} 通过电子邮件确认",
      "recorded": {
        "inPerson": "当面同意，由 {name} 记录",
        "phone": "通过电话同意，由 {name} 记录",
        "email": "通过电子邮件同意，由 {name} 记录",
        "paper": "在纸上同意，由 {name} 记录"
      },
      "ticked": "由 {name} 勾选",
      "unticked": "由 {name} 取消勾选",
      "reviewYes": "由 {name} 确认",
      "reviewYesExtra": "（在开始记录之前勾选）",
      "reviewNo": "{name} 在发送审核时排除",
      "import": "从文件导入",
      "importNo": "从文件导入为拒绝",
      "ownPageYes": "在自己的页面上同意",
      "ownPageNo": "在自己的页面上拒绝",
      "forget": "要求删除其资料",
      "ruleYes": "由自动化设为是",
      "ruleNo": "由自动化设为否",
      "apiYes": "通过 API 设为是",
      "apiNo": "通过 API 设为否",
      "systemYes": "设为是",
      "systemNo": "设为否",
      "unsubscribed": {
        "newsletter": "通过邮件链接退订了新闻通讯",
        "surveys": "通过邮件链接退订了调查"
      },
      "unsubscribedAll": "通过邮件链接退订了所有营销邮件",
      "oneClick": "通过邮件应用的退订按钮退订",
      "mailService": "被邮件服务停止",
      "replied": "已回复 — 邮件序列已停止",
      "by": "由 {name}",
      "from": "来自 {ip}",
      "note": "“{note}”"
    },
    "toast": {
      "recorded": "已记录同意：{purpose}。",
      "replied": "已标记为回复。发给对方的邮件序列会停止。",
      "saidNo": "对方现已在禁止发送邮件名单上。",
      "already": "对方已在禁止发送邮件名单上。",
      "failed": "未保存。请重试。",
      "erased": "此人已被删除：不再记录关于此人的任何信息。"
    },
    "confirm": {
      "repliedTitle": "标记为已回复？",
      "repliedConfirm": "标记为已回复",
      "saidNoTitle": "加入禁止发送邮件名单？",
      "saidNoBody": "从现在起营销邮件会跳过对方；报价单、收据等服务邮件仍会送达。只有 Super Admin 能将其移出名单。",
      "saidNoConfirm": "加入名单",
      "cancel": "取消"
    },
    "dialog": {
      "title": "记录同意",
      "purpose": "目的",
      "how": "对方如何同意？",
      "note": "备注",
      "stamp": "您的姓名和今天的日期会一并保存。",
      "cancel": "取消",
      "save": "记录同意",
      "close": "关闭"
    }
  },
  "shownIn": {
    "label": "显示于",
    "all": "所有工作区",
    "chosen": "仅这些工作区",
    "none": "无工作区",
    "noneHint": "未在任何工作区列出。勾选一个即可在那里列出。已在使用它的内容仍会发送它。",
    "unseen": "{count, plural, other {还显示在 # 个你看不到的工作区中。}}",
    "unseenChip": "{count, plural, other {另外 # 个工作区}}",
    "filter": {
      "label": "工作区",
      "other": "其他数据库"
    },
    "hidden": {
      "here": "未在 {workspace} 中列出。使用它的内容仍会发送它。",
      "other": "未在此处列出。使用它的内容仍会发送它。"
    },
    "kind": {
      "emailTemplate": "邮件模板",
      "report": "报告布局",
      "invoice": "发票布局"
    },
    "deletePlan": {
      "lead": "{count, plural, other {有 # 项仅在此处列出。删除后，它们将不在任何工作区中列出：}}",
      "after": "它们会保留，使用它们的内容仍会发送它们。你之后可以为它们选择新的工作区。"
    },
    "saveFailed": "无法更改它的列出位置",
    "docsLink": "“显示于”如何运作"
  },
  "appCopies": {
    "retired": {
      "body": "它已不在这个地址。请打开你要找的那一份：",
      "open": "在 {database} 上打开",
      "title": "{app} 安装在 {databases} 上"
    }
  },
  "appFiles": {
    "download": {
      "action": "下载",
      "again": "再次下载",
      "appLabel": "下载 {name}",
      "body": "文件包含界面及其源代码，另一台服务器可以继续编辑。构建设置和脚本不包含在内。",
      "buildFailed": "界面构建失败，因此无法打包。{message}",
      "cancel": "取消",
      "catalog": "这个应用来自目录。它的界面在这里永远不会被重新打包。",
      "checkFailed": "应用没有通过检查，因此无法打包。",
      "close": "完成",
      "closeLabel": "关闭",
      "copied": "已复制",
      "copy": "复制",
      "downloading": "正在下载 {file}",
      "fingerprint": "指纹",
      "fingerprintHint": "安装它的人可以用它核对文件。",
      "hitId": "{file}，第 {line} 行：此服务器的 ID",
      "hitSecret": "{file}，第 {line} 行：此服务器保存的机密",
      "leaks": "该文件会包含必须留在此服务器上的内容，因此未生成。请从这些文件中移除它，然后重新下载。",
      "noVersions": "还没有构建任何内容，因此没有可下载的。",
      "notInstalled": "这个应用还没有从其文件夹安装，因此没有起始版本。",
      "notYet": "按下“下载”时生成",
      "packing": "正在检查、构建并打包…",
      "title": "下载 {app}",
      "tooLarge": "文件将有 {size}，而上传最多 32 MB。通常是界面或示例行中的大图片造成的。",
      "version": "版本",
      "versionBelow": "不能低于应用当前的版本 {version}。",
      "versionShape": "版本是三个数字，例如 1.2.0。"
    }
  },
  "workspaces": {
    "filter": {
      "label": "工作区",
      "all": "所有工作区"
    },
    "column": "工作区",
    "alsoIn": "也在 {workspace} 中",
    "section": {
      "addOn": "扩展"
    },
    "serverNav": "服务器",
    "card": {
      "server": "服务器",
      "notInOne": "不在工作区中",
      "workspace": "工作区"
    },
    "menu": {
      "title": "{server} 上的工作区",
      "manage": "管理工作区"
    },
    "databases": "{count, plural, other {# 个数据库}}",
    "view": {
      "label": "显示工作区",
      "one": "逐个显示",
      "all": "全部在一个菜单中",
      "caption": "适用于此服务器上的所有人。",
      "docsLink": "两种显示方式有何不同"
    },
    "switched": "已切换到 {name}"
  },
  "operatorLock": {
    "chip": "由运营方设置",
    "lockedOff": "运营方已为此安装关闭此项。"
  },
  "operatorSwitches": {
    "sqlite": "此安装不打开 SQLite 文件：运营方只允许数据库服务器。",
    "unlistedHost": "此安装只连接运营方允许的数据库主机。",
    "otherLogin": "在此数据库主机上，只有运营方分配给此安装的登录名和数据库可用。",
    "metaFixed": "运营方决定此安装在哪里保存自身数据。",
    "storage": "运营方将此安装的文件保存在自己的磁盘上，因此无法添加或测试其他存储位置。",
    "webhooks": "运营方已为此安装关闭 Webhook 步骤。",
    "aiProvider": "运营方在此安装上只允许使用你自己的 Anthropic、OpenAI 或 Google 密钥。",
    "aiAddress": "运营方不允许在此安装上使用你自己的 AI 地址。",
    "payments": "运营方已为此安装关闭支付服务。",
    "smsProviders": "运营方已为此安装关闭短信。",
    "askOperator": "只有运营此安装的人才能更改此项。",
    "dataOverCap": "此数据库已超过试用版的大小上限，因此为只读。请删除一些行以继续。",
    "storageOverCap": "此安装的文件已超过试用版的上限，无法再存储任何内容。请删除一些文件以继续。",
    "extraSources": "试用版最多连接 3 个数据库。请移除一个后再连接其他数据库。",
    "sizeCapNotice": "此数据库已超过试用版 {limit} MB 的上限，因此为只读。请删除一些行以继续。",
    "sizeCapUsage": "{used} / {limit} MB",
    "sizeCapLimit": "上限 {limit} MB",
    "sizeCapReadOnly": "只读：数据库已超过试用版的上限",
    "packageUploads": "运营方在此安装中只从目录安装附加组件和应用，因此上传已关闭。",
    "serverCodeUploads": "此安装只接受不含服务器代码的上传包。此包含有会在服务器上运行的部分。",
    "uploadLimit": "此安装每天接受 {limit} 次包上传，今天的次数已用完。请稍后再试。",
    "packageUnderReview": "运营方正在检查此包。检查通过后即可安装；通常只需几分钟。",
    "packageRefused": "运营方的检查拒绝了此包：{reason}",
    "designerUploads": "运营方已为此安装关闭向 Designer 上传。",
    "designerCode": "运营方已为此安装关闭自定义代码：Designer 只能根据设置构建。",
    "ownBuilds": "运营方已为此安装关闭自定义构建。",
    "designerNetwork": "运营方已为此安装关闭图片搜索和 Figma。",
    "userMail": "此试用已结束，因此此安装不再发送电子邮件。",
    "testBudget": "此安装在过去一分钟内测试了 {limit} 个数据库连接。请等待 {seconds, plural, other {# 秒}}后重试。",
    "payPages": "运营方已为此安装关闭付款页面。",
    "paymentWebhooks": "运营方不允许支付服务调用此安装。",
    "mappedDomains": "只有运营方列出的域名才能指向此安装。",
    "marketingCampaigns": "运营方已为此安装关闭营销活动。",
    "liftMailHold": "在此安装上，今天的退信和垃圾邮件举报会保留在“勿发邮件”列表中，直到明天。",
    "customerScreens": "此安装自带的 AI 只构建仪表板。面向客户的界面需要你自己的 AI 密钥。",
    "reasonOperatorAiOnly": "在此安装上，AI 通过运营方的连接运行，除非你添加自己的 Anthropic、OpenAI 或 Google 密钥。",
    "reasonOperatorAiScope": "此安装自带的 AI 只构建仪表板。",
    "reasonNotAllowed": "运营方不允许在此安装上这样做。"
  },
  "demo": {
    "accounts": {
      "title": "这是演示",
      "lead": "选择一个账户随便看看。您会得到自己的副本：可以随意修改，其他人看不到，并会在一天内删除。",
      "signInAs": "以{label}身份登录"
    },
    "locked": {
      "title": "此演示的设置已锁定",
      "body": "每个试用此演示的人都从相同的设置开始，因此这里无法更改设置。记录可以更改：随意添加、编辑和删除。在您自己的 Adminium 中，这些全部开放。",
      "primary": "返回应用"
    },
    "refused": {
      "full": "此演示目前已满。请几分钟后再试。",
      "limit": "从此网络启动的演示过多。请一小时后再试。",
      "notReady": "此演示正在更新。请几分钟后再试。",
      "size": "您的演示副本已满，无法再保存任何内容。",
      "setup": "这是演示，因此无法更改其设置。记录可以更改。",
      "off": "此功能在演示中已关闭。"
    }
  },
  "trial": {
    "noBackups": "试用没有备份。请导出你想保留的任何内容。",
    "daysLeft": "{count, plural, other {还剩 # 天}}",
    "exportEverything": "导出全部",
    "upgrade": "升级",
    "ended": "此试用已结束。",
    "readOnly": "只读：此试用已结束",
    "readOnlyChip": "只读",
    "upgradeLine": "保留此安装：一切保持原样。",
    "ownDatabase": "正在使用你位于 {host} 的数据库",
    "ownDatabaseNoHost": "正在使用你自己的数据库",
    "ownDatabaseDown": "无法连接你位于 {host} 的数据库：{reason}",
    "ownDatabaseDownNoHost": "无法连接你的数据库：{reason}",
    "ownDatabaseChange": "更改",
    "ownDatabaseReason": {
      "auth": "用户名或密码被拒绝",
      "unreachable": "没有响应",
      "dns": "找不到它的地址",
      "tls": "安全连接失败",
      "refusedByUs": "此服务器不连接该地址",
      "locked": "登录被拒绝的次数过多，因此最多等待一小时",
      "ipv6Only": "只能通过 IPv6 访问",
      "noDatabase": "数据库不存在",
      "noPermission": "此登录无权读取",
      "empty": "没有任何表"
    }
  },
  "analytics": {
    "title": "分析",
    "subtitle": "来自数据表和访客的数字，集中在一处。",
    "tab": {
      "overview": "概览",
      "boards": "看板",
      "visitors": "访客"
    },
    "period": {
      "menu": "时间段",
      "today": "今天",
      "days7": "7 天",
      "days30": "30 天",
      "month": "本月",
      "lastMonth": "上个月",
      "custom": "自定义…",
      "customShort": "自定义",
      "zoneNote": "“本月”按商家所在时区（{zone}）计算。",
      "applies": "适用于 {m} 个数字中的 {n} 个"
    },
    "compare": {
      "label": "对比：",
      "menu": "对比",
      "prior": "上一时段",
      "year": "去年同期",
      "note": "对比时段没有数据的数字显示为无变化，而不是 +100%。"
    },
    "custom": {
      "title": "自定义时间段",
      "from": "从",
      "to": "到",
      "note": "最多 {n} 天。",
      "apply": "应用",
      "order": "开始日期须早于结束日期。",
      "future": "请选择今天及以前的日期。",
      "long": "最多选择 {n} 天。"
    },
    "reach": {
      "title": "访客暂时无法访问此服务器",
      "body": "此服务器没有访客可以打开的公开地址，因此不会统计任何数据。一旦有了公开地址，访问会在一分钟内显示在这里。",
      "check": "访客能访问你的公开页面吗？",
      "desktopTitle": "这台电脑不提供公开页面",
      "desktopBody": "Adminium Desktop 只在这台电脑上运行，外部无人能访问，因此不会统计任何数据。把应用放到服务器上即可统计访客。你的看板和数字照常可用。",
      "desktopLink": "如何迁移到服务器"
    },
    "overview": {
      "connection": "连接",
      "automatic": "根据数据表自动生成的看板",
      "savedNote": "已保存为看板",
      "firstEdit": "首次编辑会将其保存为看板",
      "edit": "编辑看板",
      "saveFailed": "无法保存看板。请重试。",
      "visitorsTitle": "访客",
      "visitorsWhere": "你的网站和商店",
      "vsPrior": "对比上一时段",
      "vsYear": "对比去年同期",
      "allVisitors": "全部访客",
      "allTime": "全部时间（固定）",
      "fixedMonths": "最近 {n} 个月（固定）",
      "fixedDays": "最近 {n} 天（固定）",
      "fixedOwn": "自有时段（固定）",
      "dayOne": {
        "title": "今天开始计数。",
        "body": "有人打开你的网站和商店时，访问会显示在这里。",
        "link": "你的公开页面"
      },
      "reachable": "访客可以访问此服务器",
      "off": {
        "title": "计数已关闭。",
        "ask": "请让负责隐私的人开启它。",
        "none": "此服务器不统计任何访客数据。",
        "turnOn": "在“跟踪”中开启"
      },
      "held": "部分数字已隐藏，因为你只能读取部分行。",
      "nothing": {
        "title": "暂无可显示的数字",
        "body": "连接了包含你可读取数据表的数据库后，其数字会显示在这里。"
      },
      "none": {
        "title": "这里暂无可统计的内容",
        "body": "此数据库没有含日期的数据表可用来生成数字。你创建的看板会显示在“看板”标签页中。"
      }
    },
    "boards": {
      "figure": "1 个数字",
      "figures": "{n} 个数字",
      "fromApp": "来自 {app} 应用",
      "savedFromOverview": "于 {date} 从概览保存",
      "edited": "{when}编辑",
      "editedBy": "{name}于{when}编辑",
      "more": "{name}：更多",
      "open": "打开",
      "edit": "在构建器中编辑",
      "toPages": "移到“页面”",
      "toAnalytics": "移到“分析”",
      "history": "历史记录",
      "inAnalytics": "分析",
      "inPages": "页面",
      "madeHere": "在此创建",
      "fromApps": "来自应用",
      "all": "全部",
      "show": "显示",
      "new": "新建看板",
      "newNote": "它会在构建器中打开，并保存在“分析”中。",
      "name": "名称",
      "newFailed": "无法创建看板。请重试。",
      "make": "创建看板",
      "none": "暂无看板",
      "noneBody": "看板是由你挑选的数字组成的页面。可在构建器中创建，或编辑概览，它会保存为你的第一个看板。",
      "countOne": "你可打开 1 个看板",
      "count": "你可打开 {n} 个看板",
      "note": "看板是一个仪表板页面。它只在侧边栏的一个位置显示：“分析”或“页面”。",
      "moveFailed": "无法移动看板。请重试。"
    },
    "board": {
      "gone": "此看板不存在",
      "goneBody": "它已被移除，或你无权打开。",
      "back": "全部看板",
      "breadcrumb": "面包屑导航",
      "edit": "编辑",
      "menu": "看板菜单",
      "asPage": "作为页面打开",
      "share": "分享…",
      "duplicate": "复制",
      "copyName": "{name}（副本）",
      "shareButton": "分享"
    },
    "history": {
      "title": "历史记录 · 最近 10 个版本",
      "made": "创建了看板",
      "period": "更改了时间段",
      "added": "添加了“{title}”",
      "removed": "移除了“{title}”",
      "movedOne": "移动了“{title}”",
      "moved": "移动了 {n} 个数字",
      "changedOne": "更改了“{title}”",
      "changed": "更改了看板",
      "someone": "已不在此处的人",
      "milo": "Milo，应 {name} 的要求",
      "none": "暂无版本。看板的每次更改都会保存在这里，最多最近 10 次。",
      "restore": "恢复",
      "restored": "已恢复",
      "refused": "无法恢复：看板此后已更改。",
      "note": "打开版本即可查看；“恢复”会将其作为新版本放回。",
      "now": "当前",
      "preview": "此版本：{list}",
      "restoredVersion": "恢复了较早的版本"
    },
    "alert": {
      "title": "提醒我",
      "onOverview": "{figure} · 在概览中",
      "onBoard": "{figure} · 在 {board}",
      "when": "在以下情况告诉我：",
      "is": "为",
      "direction": "方向",
      "above": "高于",
      "below": "低于",
      "change": "变化幅度达 %",
      "line": "界线",
      "checked": "检查频率：每",
      "often": "频率",
      "every15": "15 分钟",
      "everyHour": "小时",
      "everyDay": "天",
      "by": "通知方式",
      "notice": "Adminium 内通知",
      "email": "发送邮件到 {email}",
      "ruleAbove": "每次越过界线时触发一次，然后等待数字回到 {line} 以下。每天最多 10 次提醒。",
      "ruleBelow": "每次越过界线时触发一次，然后等待数字回到 {line} 以上。每天最多 10 次提醒。",
      "ruleChange": "每当数字相对上一期间变化 {line}% 或更多时触发一次，然后等待其回到该范围内。每天最多 10 次提醒。",
      "failed": "无法保存提醒。请重试。",
      "savedIn": "以你的名义保存：分析 › 你的提醒",
      "save": "保存提醒"
    },
    "email": {
      "title": "每周通过邮件发送",
      "from": "{board} · 来自分享",
      "every": "每",
      "at": "时间",
      "period": "邮件中的期间",
      "sevenDays": "之前 7 天",
      "thirtyDays": "之前 30 天",
      "monthBefore": "上个月",
      "recipients": "收件人 · 仅限有账户的员工",
      "add": "添加人员",
      "addPlaceholder": "添加人员…",
      "matches": "找到的人员",
      "remove": "移除 {name}",
      "all": "可看到全部 {count} 个数字",
      "some": "{name} 将看到 {count} 个数字中的 {shown} 个 — {left} 个需要 {name} 无法读取的表",
      "none": "{name} 无法读取这 {count} 个数字中的任何一个：不发送",
      "noBoard": "{name} 无法打开此看板",
      "gone": "{name} 没有有效账户：不发送",
      "shareWith": "与 {name} 共享看板",
      "preview": "预览",
      "previewAs": "以 {name} 的身份预览",
      "mayNot": "只有管理定时报告的人才能启动看板邮件。",
      "note": "每个人收到其自身权限允许的数字，每次发送时都会重新计算。失去权限的人会被跳过，并会在运行日志中告知你。",
      "theirFigures": "发送时，将按其自身权限读取他们的数字。",
      "leftOut": "为你省略：{list}。它们需要你无法读取的表。",
      "openBoard": "打开看板",
      "failed": "无法启动邮件。请重试。",
      "listed": "在定时报告中显示为“看板 · {board}”。",
      "reportName": "看板 · {board}",
      "start": "开始发送"
    },
    "addTo": {
      "title": "添加到看板",
      "which": "哪个看板",
      "new": "新看板",
      "none": "没有你可以更改的看板，你也不能新建看板。",
      "add": "添加到看板",
      "done": "已添加到看板底部。",
      "open": "打开看板",
      "close": "完成",
      "failed": "无法添加该数字。请重试。"
    },
    "alerts": {
      "title": "你的提醒",
      "subtitle": "以你的名义保存。每条提醒都按你的权限读取它的数字。",
      "above": "高于 {line}",
      "below": "低于 {line}",
      "change": "变化幅度达 {line}%",
      "every15": "每 15 分钟检查一次",
      "everyHour": "每小时检查一次",
      "everyDay": "每天 09:00 检查",
      "byBoth": "Adminium 内通知和电子邮件",
      "byEmail": "电子邮件",
      "byNotice": "Adminium 内通知",
      "pausedLostRead": "已暂停：你已无法读取这个数字",
      "pausedFailures": "已暂停：连续 3 次无法读取",
      "paused": "已暂停",
      "loadFailed": "无法加载你的提醒。请重试。",
      "none": "还没有提醒。要设置提醒，请在数字的 ⋯ 菜单中选择“提醒我”。",
      "never": "尚未提醒过你",
      "lastFired": "上次提醒：{when}",
      "deleteLabel": "删除提醒“{figure}”",
      "delete": "删除",
      "deleteFailed": "无法删除提醒。请重试。"
    }
  },
  "statusLink": {
    "title": "状态页面",
    "intro": "任何拥有私密链接的人无需账户即可查看进度。",
    "copy": "复制链接",
    "renew": "新链接…",
    "end": "终止链接…",
    "copied": "已复制。链接最迟在 {date} 前有效。",
    "byHand": "请复制此链接。它最迟在 {date} 前有效。",
    "link": "私密链接",
    "ended": "链接已终止。再次复制或发送下一条消息时会生成新链接。",
    "copiedBy": "复制者：{people}",
    "somebodyGone": "已移除的账户",
    "failed": "操作未成功",
    "renewTitle": "生成新链接？",
    "renewBody": "旧链接立即失效，已发送消息中的链接也一样。新链接会为您复制。",
    "renewConfirm": "生成新链接",
    "endTitle": "终止此链接？",
    "endBody": "它立即失效，已发送消息中的链接也一样。",
    "endConfirm": "终止链接",
    "copiedOnly": "已复制。",
    "byHandOnly": "请复制此链接。",
    "moved": "之前发出的链接已失效，因为此记录现在属于其他人。复制链接时会生成新链接。"
  },
  "signOutKept": {
    "title": "退出登录并丢失未发送的内容？",
    "body": "有 {count, plural, other {# 条保存}}是在没有信号时产生的，从未发送或已被拒绝。退出登录会将其连同照片从此设备上删除。如需保留，请保持登录并打开产生它们的页面。",
    "stay": "保持登录",
    "confirm": "退出登录并删除"
  }
} as const;
