// SPDX-License-Identifier: AGPL-3.0-only
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/studio.json — do not edit by hand.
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
      "bundled": "在此服务器上",
      "categories": "分类",
      "discard": "Discard",
      "download": "Download",
      "emptyBody": "This build shipped none, and the online catalogue is off.",
      "emptyOnlineBody": "在线目录已开启，但上次检查没有找到内容。试试检查更新。",
      "emptyTitle": "No add-ons available",
      "install": "Install",
      "missing": "缺失",
      "missingBody": "它的文件不在此服务器上，因此其中任何部分都不会加载。",
      "needsNewer": "需要 Adminium {version} 或更高版本",
      "noMatchBody": "没有插件符合该搜索和分类。",
      "noMatchTitle": "没有匹配项",
      "offline": "显示此服务器上已有的扩展。在线浏览已关闭，这里没有任何内容联系过互联网。",
      "online": "Includes add-ons from the online catalogue. Checking for newer versions is a separate action.",
      "refresh": "Check for newer",
      "search": "搜索插件",
      "title": "Available",
      "toggle": "Browse the online catalogue",
      "upgrade": "v{version} available",
      "upgradeAction": "更新",
      "getting": "正在获取…",
      "onlineList": "adminium.dev 提供的内容，以及此服务器上已有的内容。“安装”会获取扩展，并在添加任何内容之前先询问。",
      "offLine": "此服务器上已关闭 adminium.dev 的列表。显示它会向 adminium.dev 请求列表，对方会得知此服务器的地址、时间及其 Adminium 版本。安装扩展会说明是哪个扩展。",
      "showAvailable": "显示可用内容",
      "fetchingTitle": "正在获取列表",
      "fetchingBody": "正在向 adminium.dev 询问可用内容。请稍候。"
    },
    "card": {
      "needsApiKey": "需要 API 密钥",
      "needsOauth": "通过 OAuth 连接",
      "by": "由 {author} 提供",
      "comingSoon": "即将推出",
      "notYet": "暂不可用",
      "updated": "更新于 {date}"
    },
    "category": {
      "artwork": "美工",
      "data": "数据",
      "delivery": "配送",
      "email": "邮件",
      "marketing": "营销",
      "payments": "支付"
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
      "updateBody": "此版本会更改附加组件自己的表。你现有的内容不会被移除；在更新完成之前，附加组件不会执行任何操作。",
      "update": "更新",
      "updatePublicBody": "此版本会向公众开放该附加组件的更多内容。不勾选直接更新，则不会开放任何新内容。",
      "updateRolesBody": "此版本让应用的角色可以对该附加组件的表做更多操作。更新前请查看每个角色获得的权限。",
      "updateCopyTitle": "将 {database} 上的 {addOn} 更新到 {version}",
      "updateCopyOf": "第 {n} 个副本，共 {total} 个。每个副本运行同一个版本，因此会依次更新。",
      "updateWiderBody": "此版本通过访客已在使用的端点向他们显示更多内容。更新前请检查每个端点显示的内容。"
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
      "database": "使用哪个数据库？",
      "databaseHelp": "此附加组件有自己的表，并且全部放在同一个数据库中。之后无法移动。",
      "databasePick": "选择数据库"
    },
    "error": "Something went wrong",
    "incomplete": {
      "tables": "创建表时",
      "seeds": "添加表的初始行时",
      "writers": "添加页面、角色和规则时",
      "finish": "收尾时",
      "body": "安装在{stage}停止。没有撤销任何内容，也没有丢失任何内容：再次安装即可完成。",
      "update": "更新中途停止。没有撤销任何内容；在完成之前，附加组件不会执行任何操作：再次更新即可完成。"
    },
    "installed": {
      "connected": "Connected",
      "disconnect": "Disconnect",
      "egress": "May contact: {hosts}",
      "emptyBody": "Install an add-on above and it will appear here with its hosts and connection.",
      "emptyTitle": "Nothing installed yet",
      "missing": "缺失",
      "missingBody": "它的文件不在此服务器上，因此其中任何部分都不会加载。请重新安装，或将其移除。",
      "untrusted": "它的代码未加载：Adminium 不知道此软件包的制作者（它既不是此版本自带的，也不是来自目录的）。请从目录安装以使用它。",
      "notLoaded": "它的部分代码未加载。服务器日志中说明了原因。",
      "notConnected": "Not connected",
      "off": "off",
      "on": "on",
      "title": "Installed",
      "uninstall": "Uninstall",
      "setUpInPayments": "在“付款”中设置",
      "paymentsWho": "由拥有“设置付款”权限的人在“付款”中设置。",
      "sourcesWhere": "请在它自己的“来源”页面上设置它的来源。",
      "sourceEgress": "{source} 可以联系：{hosts}",
      "sourceWebsite": "{source}：Adminium 自己读取每家公司的网站"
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
      "database": "它的表将放在数据库“{name}”中。",
      "pages": "页面：{names}。",
      "roles": "角色：{names}。你会获得第一个角色，以便打开它的页面。",
      "lists": "选项列表：{names}。",
      "documents": "文档版式：{count}。",
      "seeds": "它的表会带有几行初始数据，你可以修改。",
      "makesTitle": "安装还会添加"
    },
    "settings": {
      "badJson": "这不是有效的 JSON，因此未保存。",
      "fillFailed": "无法加载此附加组件自己的设置控件。其中的任何内容都未运行。",
      "fillSaveFailed": "无法保存此更改。未做任何更改。",
      "notHere": "此附加组件未安装",
      "notHereBody": "此附加组件未在此安装，或其设置不归您管理。管理员可以安装它，或将其设置授予您的角色。",
      "pageNamed": "{name} 设置",
      "pageTitle": "附加组件设置",
      "save": "保存设置",
      "title": "设置"
    },
    "sideload": {
      "file": "Package file (.tgz)",
      "hint": "For a server with no internet. It is checked exactly as a download would be, so it needs the hash that came with it.",
      "sha": "Integrity (sha512-…)",
      "shaHint": "The sha512- fingerprint published with the release, shown beside its Download link on adminium.dev/marketplace. The upload is refused if the bytes do not match.",
      "submit": "Upload",
      "title": "Upload a package",
      "uploaded": {
        "title": "已上传 {name} {version}",
        "body": "请在上方列表中安装。"
      },
      "untrusted": "软件包已保存，可以安装，但 Adminium 不知道它的制作者：其中在保存记录时做出决定的部分不会运行。",
      "untrustedCode": "软件包已保存，可以安装，但 Adminium 不知道它的制作者：它在 Adminium 中运行的代码不会运行。请从目录安装以使用它。"
    },
    "subtitle": "Extra capabilities you can add to your apps — shipping, artwork, data. Each one says what it needs before you install it.",
    "title": "Add-ons",
    "uninstall": {
      "inUseTitle": "它仍在使用中",
      "inUsePosting": "“{table}”上的一条规则会把行交给它。",
      "inUsePrice": "“{table}”上的价格规则会向它询问价格。",
      "inUseFeature": "{app} 将它用于“{feature}”。请先为 {app} 关闭它。",
      "pages": "它的页面将被移除：{names}。",
      "pagesKept": "你编辑过的页面会保留为你自己的页面：{names}。",
      "roles": "它的角色将被移除：{names}。拥有其中角色的人会失去该角色（{count}）。",
      "tables": "它的表会保留，每一行都在：{names}。",
      "drop": "同时删除它的表及其中的所有内容。此操作无法撤销。",
      "type": "输入 {key} 以删除它的表"
    },
    "upgradeNote": "更新会保留附加组件已连接的应用以及它现有的连接。",
    "veto": {
      "body": "The setting is saved, but network features are off for this server and that wins. Downloaded add-ons still work, and you can still upload one yourself.",
      "title": "This deployment cannot browse online"
    },
    "public": {
      "title": "公开访问",
      "through": "您的客户可以通过它所连接的应用的公开密钥访问它：{refs}。",
      "link": "它会创建自己的链接密钥：持有链接的人只能打开那一条记录，并且只能读取。",
      "ownLink": "它会创建自己的链接密钥：持有某条记录专属链接的人可以打开这一条记录，并在它处于附加组件指定的状态时修改其中一部分。",
      "ownLinkRemove": "它会创建自己的链接密钥：持有某条记录专属链接的人可以打开这一条记录，并在它处于附加组件指定的状态时修改其中一部分或将其删除。",
      "allow": "允许公开访问",
      "allowHelp": "不勾选则不会向公众开放任何内容。您可以稍后再允许。",
      "cannot": "只有可以管理 API 密钥的人才能允许此操作。",
      "askTitle": "允许公开访问？",
      "askBody": "{name} 已为 {app} 启用，但目前没有任何内容向公众开放。允许后，以下内容将加入 {app} 的公开密钥：{refs}。",
      "askLater": "暂不",
      "askConfirm": "允许"
    },
    "forms": {
      "notVouched": "该软件包已保存，可以安装，但 Adminium 不知道它的制作者：其表单不会向访客开放。请从目录安装以使用这些表单。"
    },
    "copyFailed": "{database}，第 {n} 个副本（共 {total} 个）：{message}",
    "copiesDone": "{count, plural, other {它之前的 # 个副本已更新。}}点击“更新”继续。"
  },
  "capability": {
    "importNoLiveHealth": "没有实时数据库连接——此来源无法进行健康检查和架构漂移检测。",
    "importNoRowCounts": "架构文件不包含行数——表格列表显示 — 而不是编造的数字。",
    "mysqlApproxRows": "MySQL 的行数来自存储引擎估算（偏差可达 ±40%），以 ≈ 显示。",
    "mysqlFkEnum": "MySQL 的外键/枚举元数据较弱：MyISAM 表不声明外键，枚举是按列的 enum(…) 类型，CHECK 约束需要 MySQL 8.0.16+ / MariaDB 10.2+。",
    "rowsApproximate": "存储引擎估算——在 InnoDB 上偏差可达 ±40%。",
    "rowsNoEstimate": "引擎未报告此表的行数估算。",
    "rowsRunAnalyze": "尚无估算——请在数据库上运行 ANALYZE 以获取行数。",
    "rowsUnavailable": "架构文件没有实时数据库——在连接数据库之前行数未知。",
    "sqliteCheckEnums": "SQLite 没有原生枚举类型——枚举由 CHECK (col IN (…)) 约束合成。",
    "sqliteNoComments": "SQLite 不支持列注释——请在架构重映射编辑器中添加标签。"
  },
  "design": {
    "adopt": {
      "action": "添加到我的应用",
      "done": "新建 {created} 个页面，更新 {updated} 个，{unchanged} 个已是最新。",
      "everything": "此连接已显示所有表，因此无需再包含任何内容。",
      "forbidden": "你的角色可以修改架构，但不能生成页面。请让拥有连接管理权限的管理员把这些表添加到应用中。",
      "grants": "不会自动给任何角色授权——请在“设置 → 角色”中授予。",
      "offer": "新表在有页面之前不会起任何作用。要把 {tables} 添加到你的应用吗？",
      "skippedEdited": "因为你编辑过而保持原样：{pages}。"
    },
    "apply": "应用",
    "brokenEnumValues": "{columns} 的每个允许值都必须填写，并且互不相同。",
    "ceiling": {
      "authorise": "授权此次重写",
      "body": "{table} 有超过 {rows} 行——超出 Adminium 自行重写的规模。只有超级管理员可以授权，且重写期间该表将被锁定。",
      "hint": "请完全按照上方显示的名称输入表名。",
      "notYours": "{table} 有超过 {rows} 行。只有超级管理员能授权这么大的重写——请联系一位，或在维护窗口用你自己的工具执行。",
      "prompt": "再次输入 {table} 以授权重写"
    },
    "column": {
      "default": "初始值",
      "defaultValue": "值",
      "help": "这些设置是什么意思？",
      "length": "长度",
      "link": "关联到",
      "linkHelp": "将此关联到另一个表中的一行。",
      "linkTypeNote": "类型已与关联表的主键匹配。",
      "name": "名称",
      "namePlaceholder": "client_id",
      "noLink": "无",
      "onDelete": "当关联的行被删除时",
      "precision": "精度",
      "primaryKey": "主键",
      "remove": "移除 {name}",
      "required": "必填",
      "type": "类型",
      "unique": "唯一"
    },
    "confirm": {
      "body": "此更改会丢弃数据或移除对象。Adminium 无法撤销。",
      "cancel": "取消",
      "close": "关闭",
      "confirm": "应用更改",
      "prompt": "输入 {word} 以确认",
      "title": "应用破坏性更改"
    },
    "default": {
      "autoincrement": "在最后一行之后递增",
      "false": "否",
      "literal": "指定值",
      "none": "无",
      "now": "当前日期和时间",
      "true": "是",
      "uuid": "新的唯一 id"
    },
    "designer": "表设计器",
    "discard": "放弃更改",
    "discardTable": "放弃这个新表",
    "dropping": "已标记为删除",
    "empty": {
      "body": "创建一个表，或选择一个进行编辑。在你查看并应用这些语句之前，不会有任何内容写入你的数据库。",
      "title": "设计你的架构"
    },
    "error": {
      "atColumn": "第 {n} 列，{field}",
      "atTable": "表 {field}",
      "empty": "需要填写名称。",
      "identifier": "请使用小写字母、数字和下划线，并以字母开头。",
      "tooLong": "太长 — {dialect} 允许 {max} 个字符。",
      "unsafeDefault": "无法使用此默认表达式：它包含分号、注释、反斜杠、美元符号，或未闭合的引号或括号。请修改后重试。",
      "unsafeType": "无法使用此列类型：它包含的不只是类型，例如分号、注释、约束，或未闭合的引号或括号。请修改后重试。",
      "unsafeCheck": "无法使用此检查：它包含分号、注释、反斜杠、美元符号，或未闭合的引号或括号。请修改后重试。"
    },
    "existing": "现有表",
    "hazard": {
      "irreversible": "无法撤销",
      "locking": "会持有锁",
      "lossy": "会丢弃数据",
      "refused": "已拒绝",
      "rewrite": "会重写表",
      "safe": "安全"
    },
    "help": {
      "close": "关闭",
      "default": {
        "example": "以当前日期和时间开始的“创建时间”字段无需手动填写，也不会填错。",
        "term": "初始值",
        "what": "没有人填写时字段里的内容。值由数据库自己写入，因此在 Adminium 之外创建的行也会被填上。"
      },
      "keyGeneration": {
        "example": "只有 PostgreSQL 能生成唯一 id 并立即返回，所以在其他引擎上主键采用递增。",
        "term": "主键如何填充",
        "what": "每行的 id 从哪里来。在最后一行之后递增会得到 1、2、3，适合大多数表；唯一 id 则是又长又随机，更难猜，也更难念出来。"
      },
      "link": {
        "example": "一条预订关联到一位客户。Adminium 随后会在预订上显示该客户，也会在客户上显示其预订记录。",
        "term": "关联到另一个表",
        "what": "把这一行关联到另一个表中的一行，并让数据库确保这层关联始终有效——你无法指向一个并不存在的东西。"
      },
      "primaryKey": {
        "example": "没有主键，Adminium 可以列出这些行，但无法编辑或删除其中的某一行。",
        "term": "主键",
        "what": "用来标识每一行的字段——Adminium 靠它来区分不同的行。每张表都应该恰好有一个，而且它几乎总是系统为你创建的 \"id\" 字段。"
      },
      "required": {
        "example": "订单必须有客户，所以那个字段是必填的。配送备注可填可不填，所以不是必填。",
        "term": "必填",
        "what": "这个字段必须填写。只要它是空的，这一行就无法保存。"
      },
      "subtitle": "用大白话说明每一项设置的作用，以及它会给使用你应用的人带来什么变化。",
      "title": "这些字段的含义",
      "type": {
        "example": "电话号码通常是文字，而不是数字——数字会把开头的 0 丢掉。",
        "term": "类型",
        "what": "这个字段存放哪一类信息——文字、整数、金额、日期，或者是/否的答案。选对了类型，Adminium 才能显示日期选择器而不是文本框，也才能把一整列金额加起来。"
      },
      "unique": {
        "example": "两个客户不应该共用同一个邮箱地址——把它标记为唯一，他们就不可能共用了。",
        "term": "唯一",
        "what": "任何两行都不能存放相同的值。数据库会拒绝第二个。"
      },
      "values": {
        "example": "状态为新建、进行中或已完成。没人能打成“进行种”而意外多出第四种状态。",
        "term": "允许的值",
        "what": "这个字段接受的完整答案列表。其他内容数据库一律拒绝，Adminium 会把列表显示为按钮或菜单，而不是文本框。"
      }
    },
    "keepTable": "保留 {table}",
    "newTable": "新建表",
    "onDelete": {
      "cascade": "同时删除此行",
      "restrict": "阻止删除",
      "setNull": "将此字段留空"
    },
    "plan": "查看更改",
    "result": {
      "applied": "已应用。Adminium 已重新读取你的架构。",
      "failed": "未应用任何更改——你的数据库没有变化。{error}",
      "partial": "部分应用：{total} 个步骤中已执行 {done} 个。再次应用相同的更改即可完成。",
      "repaired": "重命名已同步到 {pages, plural, other {# 个页面}}、{grants, plural, other {# 项角色授权}}和 {overrides, plural, other {# 项架构覆盖}}。"
    },
    "review": {
      "noChanges": "尚无架构更改。",
      "pending": "查看你的更改，即可看到 Adminium 将执行的确切语句。",
      "steps": "计划的步骤",
      "superAdmin": "超级管理员",
      "unfinished": "此连接上先前的一次应用从未报告结果。它的架构可能停留在两种形态之间——在应用更多更改前请查看更改历史。"
    },
    "reviewPane": "审阅",
    "table": {
      "addColumn": "添加列",
      "columns": "列",
      "drop": "删除此表",
      "dropHelp": "该表及其中所有行都将被销毁。在执行任何操作前，您会看到具体会有什么受影响。",
      "keyCounted": "在最后一行之后递增",
      "keyGeneration": "主键如何填充",
      "keyGenerationHelp": "每次插入后，Adminium 通过这个主键读回新行。",
      "keyGenerationOne": "在 {dialect} 上，主键必须是递增整数：数据库生成的 id 在插入后无法读回。",
      "keyUnique": "新的唯一 id",
      "name": "表名",
      "nameHelp": "小写字母、数字和下划线。",
      "namePlaceholder": "reservations",
      "noKey": "此表没有主键，因此 Adminium 会将其视为只读——可以列出行，但无法编辑。",
      "renameHelp": "更改它会重命名你数据库中的表。"
    },
    "unnamed": "为每个表和列命名后才能查看更改。",
    "unrepresentableDefaults": "这些列保留由数据库生成的默认值，Adminium 无法在此编辑，将保持原样：{columns}",
    "valuelessEnum": "为 {columns} 至少设置一个允许的值，才能检查更改。",
    "values": {
      "add": "添加值",
      "addOnly": "这个列表是数据库中的一个类型，值一旦存在，Postgres 就无法删除或重命名。您仍然可以添加新值。",
      "down": "下移 {value}",
      "empty": "选择列至少需要一个值，才能检查此更改。",
      "label": "允许的值",
      "placeholder": "in_progress",
      "remove": "移除 {value}",
      "up": "上移 {value}",
      "value": "值 {n}"
    }
  },
  "diagram": {
    "ceiling": "正在显示关联最多的 {shown} 个表。另有 {omitted} 个被隐藏——搜索可将其调出。",
    "legend": {
      "declared": "外键",
      "inferred": "推断",
      "virtual": "在 Adminium 中添加"
    },
    "legendLabel": "图例",
    "node": {
      "foreignKey": "外键",
      "more": "还有 {count} 个",
      "primaryKey": "主键"
    },
    "outline": {
      "intro": "{tables} 个表与 {relations} 个关系，以列表呈现。",
      "more": " 以及另外 {count} 个",
      "referencedBy": "被引用于：{list}",
      "references": "引用：{list}"
    },
    "saveLayout": "保存布局",
    "search": "查找表或列",
    "showDiagram": "显示图表",
    "showList": "以列表显示"
  },
  "documents": {
    "cancel": "取消",
    "connectionLabel": "连接",
    "delete": "删除",
    "delivery": {
      "email": "发送给",
      "noEmail": "不发送——只留在记录上",
      "noEmailSlot": "这种单据没有地址字段，因此无法发送。",
      "noSmtp": "这套 Adminium 还没有设置邮件服务器，因此无法发送。请在 Studio → 设置 → 邮件中设置一个。",
      "stored": "始终留在记录上。"
    },
    "disabled": "已关闭",
    "edit": "编辑",
    "empty": "尚无映射。",
    "grants": {
      "refused": "这条映射会读取 {tables}，而你无权阅读。由它生成的单据对你会失败。",
      "title": "你无权阅读其中全部"
    },
    "intro": "一条映射说明哪张表的哪些列构成一种单据、由什么触发，以及去往何处。",
    "name": "为这条映射命名",
    "newFrom": "新建映射：",
    "noProvider": "尚无已安装的插件可以绘制单据。请先在“插件”中安装一个，可用的映射就会出现在这里。",
    "pickTable": "选择一张表…",
    "prefix": "编号前缀",
    "render": {
      "failedRow": "没有绘制出来：{reason}",
      "intro": "现在就从你选的一行数据绘制一份。不会发送到任何地方——它像其他单据一样留在记录上。",
      "noRows": "还没有可供绘制的数据行。",
      "open": "打开",
      "pending": "正在绘制…",
      "pick": "绘制这一行",
      "ready": "已绘制。",
      "saveFirst": "请先保存映射。单据是从已保存的映射绘制的，这样你能先于他人看到结果。",
      "search": "搜索数据行",
      "slow": "还没有单据出现。它可能仍在排队，也可能这套安装没有运行后台任务——不运行就不会绘制。",
      "slowTitle": "仍然没有"
    },
    "save": "保存映射",
    "slot": {
      "byDefault": "由 Adminium 填充",
      "lineColumnOf": "每条明细的 {column}",
      "lineColumns": "每一条明细的各列由什么填充",
      "looksLikeLines": "看起来像明细",
      "noChildren": "你的数据库中没有任何表指向这张表，因此没有明细可绘制。单据需要一张带外键指回本表的子表。",
      "noLines": "没有明细",
      "pii": "隐藏数据",
      "typed": "我填写的值",
      "typedHint": "在此填写，不从你的数据中读取——这条映射生成的每份单据都取同一个值。",
      "typedValue": "{slot} 的值",
      "unmapped": "不填充"
    },
    "step": {
      "delivery": "去往何处",
      "kind": "类型",
      "mapping": "各字段由什么填充",
      "mappingHelp": "每个字段读取一列，或者取用你在此填写的值。",
      "render": "在一行数据上试试",
      "table": "连接与表",
      "trigger": "由什么触发"
    },
    "tableLabel": "表",
    "title": "单据映射",
    "trigger": {
      "created": "新增一行时",
      "manual": "仅在有人请求时",
      "manualShort": "按请求",
      "note": "通过导入添加的行、或直接写入数据库的行不会触发任何绘制——只有经由 Adminium 的写入才会。",
      "noteTitle": "什么算作变更",
      "updated": "某行变更时",
      "whenColumn": "仅当此列变化时",
      "anyColumn": "任意列",
      "whenValue": "…并变为此值",
      "whenValuePlaceholder": "任意值",
      "whenHelp": "保留“任意列”时，每次编辑该行都会重新生成文档——如果文档通过邮件发送，还会再次发送。选择一个列和一个值（例如状态和已付款），即可只生成一次。"
    },
    "unbound": "仍需填写：{slots}",
    "deleteConfirm": {
      "title": "删除此映射？",
      "body": "触发它的规则也会一并删除，已据此生成的文档将失去回链。此操作无法撤销。",
      "prompt": "输入 {name} 以确认",
      "confirm": "删除映射"
    },
    "deleteFailed": "未删除该映射",
    "loadFailed": "无法加载映射"
  },
  "enrich": {
    "byo": {
      "cardDescription": "将一个自包含的提示复制到 Claude Code、ChatGPT 或任何工具——然后将 JSON 粘贴回来。无需密钥，不会自动将任何内容传出此机器。",
      "cardTitle": "复制提示到我自己的 AI 工具",
      "cardTitleRecommended": "把提示词复制到我自己的 AI 工具——推荐",
      "chunkTab": "提示 {index}",
      "chunkTabs": "提示分块",
      "chunkValid": "分块 {index} 已验证",
      "continueReview": "继续审阅",
      "copyErrors": "为你的 AI 工具复制错误",
      "copyErrorsDone": "错误已复制",
      "copyErrorsHint": "将其粘贴回你的 AI 工具以获取更正后的响应。",
      "copyPrompt": "复制提示",
      "copyPromptDone": "提示已复制",
      "download": "下载 .md",
      "droppedItems": "有 {count} 条建议在验证时被丢弃——审阅中显示其余内容。",
      "errorsTitle": "验证发现 {count} 个问题",
      "guidance": "在任意 AI 工具中运行——Claude Code、ChatGPT，皆可。将其返回的 JSON 粘贴到下方。",
      "mergedBody": "建议已准备好，可对照启发式基线进行审阅。",
      "mergedTitle": "全部 {count} 个分块已验证并合并",
      "mergedTitleSingle": "响应已验证",
      "pasteLabel": "粘贴 JSON 响应",
      "pastePlaceholder": "在此粘贴 JSON 响应…",
      "pendingBody": "在上方粘贴 JSON 响应并验证，以继续进行审阅。",
      "pendingBodyChunked": "每个分块都必须先验证，建议才会合并。请粘贴并验证上方的每个提示。",
      "pendingTitle": "验证每个提示以继续",
      "promptLabel": "丰富提示",
      "promptLabelN": "丰富提示 第 {index} 个，共 {total} 个",
      "requestFailed": "无法连接服务器进行验证——请重试。",
      "tokenChip": "≈ {tokens} 个 token",
      "valid": "响应已验证",
      "validate": "验证",
      "wholeDocument": "整个文档"
    },
    "copied": "已复制",
    "createFailed": "无法构建丰富提示——请重试。",
    "createFailedTitle": "无法启动",
    "direct": {
      "back": "返回选项",
      "building": "正在构建提示…",
      "cancel": "取消",
      "continueReview": "继续审阅",
      "done": "丰富完成——请审阅建议。",
      "errorTitle": "丰富失败",
      "failed": "提供商运行失败。请检查你的 AI 设置并重试。",
      "jobFailed": "丰富运行未完成。",
      "logLabel": "丰富日志",
      "retry": "重试",
      "startFailed": "无法启动运行——请重试。",
      "subtitle": "正在将你的架构发送至",
      "title": "正在使用 AI 丰富"
    },
    "fileBody": "架构文件来源尚无可丰富的快照。连接一个在线数据库以使用 AI 丰富，或继续——启发式基线仍会生成完整的应用。",
    "fileTitle": "AI 丰富需要一个在线数据库",
    "noTablesBody": "此数据库还没有任何表，因此 AI 没有可标注或分组的内容。请继续——表创建后，您可以随时在“设置 → AI”中运行 AI 增强。",
    "noTablesTitle": "没有可增强的表",
    "generatePrompt": "生成提示",
    "intentLabel": "你希望如何丰富？",
    "localeLocked": "（必填）",
    "localesLegend": "将标签翻译为",
    "noSections": "请至少选择一个要丰富的决策组。",
    "provider": {
      "configError": "无法加载提供商设置——请在“设置 → AI”中配置一个，然后返回此步骤。",
      "description": "立即使用已配置的提供商运行丰富。你将以差异形式审阅每条建议。",
      "networkDisabled": "此 Adminium 无出站网络访问，无法连接服务商 API。请改用复制粘贴往返方式——同样的提示词，同样的审阅。",
      "readyBody": "在上方选择“使用我的 AI 提供商”，立即对此连接运行丰富。",
      "readyTitle": "AI 提供商已配置",
      "setUpHere": "在此配置提供商",
      "setUpHide": "隐藏提供商配置",
      "settingsHint": "想直接运行吗？",
      "settingsLink": "在“设置 → AI”中配置提供商",
      "title": "使用我的 AI 提供商",
      "unconfigured": "尚未配置 AI 提供商——请在下方配置一个，或将提示复制到你自己的 AI 工具。"
    },
    "providerFallback": "你的 AI 提供商",
    "samplingHint": "在提示中为每个非 PII 列最多包含 20 个真实值。",
    "samplingPreviewBody": "每个非 PII 列最多 20 个最常见值，以及数值和日期列的最小/最大值。标记为 PII 的列永不采样。其余所有内容仅保留聚合值。复制前请审阅确切的提示（BYO）——未经你的操作不会发送任何内容。",
    "samplingPreviewTitle": "离开此机器的内容",
    "samplingTitle": "包含示例值",
    "section": {
      "enums": "枚举语义",
      "groups": "导航分组",
      "icons": "图标",
      "keys": "关键列",
      "labels": "标签与描述",
      "microcopy": "微文案",
      "pii": "PII 与脱敏",
      "relations": "关系",
      "templates": "页面模板",
      "widgets": "仪表板小组件"
    },
    "sectionsLegend": "应由 AI 决定哪些内容？",
    "skip": {
      "confirmBody": "生成的应用将使用启发式的标签、分组和仪表板。继续生成——你可随时在“设置 → AI”中运行 AI 丰富。",
      "confirmTitle": "继续使用启发式",
      "description": "从启发式基线生成。你之后可在“设置 → AI”中丰富——跳过绝不会受到惩罚。",
      "title": "跳过——仅使用启发式"
    },
    "startOver": "重新开始",
    "startProvider": "开始丰富",
    "subtitle": "可选择使用 LLM 优化生成的标签、分组、枚举和仪表板。启发式基线无需它即可工作——这仅添加供你在应用前审阅的建议。",
    "title": "使用 AI 丰富"
  },
  "generate": {
    "errorTitle": "生成失败",
    "failed": "生成失败——请重试，或先重新运行自省。",
    "fileBody": "你的架构解析顺利，上方预览是真实的。直接从架构文件生成可运行的应用（含占位行）尚不可用——请连接实时数据库立即生成。",
    "fileTitle": "架构文件已解析——生成需要实时数据库",
    "log": {
      "classifying": "正在对架构分类…",
      "composing": "正在组合模板…",
      "done": "已生成 {pages} 个页面，分布于 {groups} 个导航组",
      "writing": "正在写入页面…"
    },
    "logLabel": "生成日志",
    "openApp": "打开你的应用",
    "run": "生成仪表板",
    "subtitle": "每个已包含的表一个页面，外加按领域生成的仪表板——意图：",
    "successBody": "{pages} 个页面，分布于 {groups} 个导航组——由你的架构生成，可在 Studio 中编辑。",
    "successTitle": "你的仪表板已就绪",
    "title": "生成你的应用",
    "blankBody": "按照你的要求，没有生成任何内容。准备好后，即可基于此连接构建你的第一个页面。",
    "blankTitle": "你的连接已就绪",
    "createPage": "创建页面"
  },
  "hostedApps": {
    "browse": {
      "title": "可安装的应用",
      "subtitle": "随此构建附带的现成应用。安装会创建它所需的表并开始提供其界面——在你确认计划之前不会发生任何事。",
      "search": "搜索应用…",
      "clear": "清除搜索",
      "all": "全部",
      "by": "来自 {publisher}",
      "install": "安装",
      "installed": "已安装",
      "missing": "缺失",
      "noMatch": "没有匹配的应用",
      "noMatchBody": "换个关键词，或换个分类试试。",
      "emptyTitle": "没有可安装的应用",
      "emptyBody": "随此构建附带的应用会显示在这里。把 ADMINIUM_BUNDLED_APPS 指向一个应用包目录，或自行上传一个。",
      "unreadable": "无法读取该包的清单，因此无法安装——请在下方丢弃它。",
      "subtitleOnline": "随此构建附带的应用，以及在线目录中的应用。安装时会按需下载并创建所需的表——在你确认计划之前不会发生任何事。",
      "neverChecked": "在线目录已开启，但尚未检查。检查更新以列出其中的应用。",
      "refresh": "检查更新",
      "toggle": "浏览在线应用目录",
      "emptyOnlineBody": "在线目录已开启，但还没有列出任何内容。检查更新以获取目录。",
      "fromCatalog": "在线",
      "needsNewer": "需要 Adminium {version} 或更高版本",
      "comingSoon": "即将推出",
      "notYet": "暂不可用",
      "updated": "更新于 {date}",
      "needsAddOns": "需要 {names}",
      "fetching": "正在向 adminium.dev 询问可用内容。请稍候。",
      "offLine": "此服务器上已关闭 adminium.dev 的列表。显示它会向 adminium.dev 请求列表，对方会得知此服务器的地址、时间及其 Adminium 版本。安装应用会说明是哪个应用。",
      "showAvailable": "显示可用内容"
    },
    "domains": {
      "add": "附加域名",
      "docsLink": "如何设置域名",
      "hostLabel": "主机",
      "instanceLabel": "实例",
      "instanceOwn": "应用自身",
      "issuesTitle": "域名映射被拒绝",
      "none": "未附加任何域名。",
      "remove": "移除",
      "save": "保存域名",
      "savedBody": "映射会在几秒内生效。只有当其 DNS 和你的代理真正到达此实例时，主机才会响应。",
      "savedTitle": "已保存",
      "stepDns": "在你的 DNS 中把该主机指向这台服务器——记录类型和目标与你访问本控制台所用的地址相同。",
      "stepProxy": "在你的反向代理上为该主机添加独立的站点配置块，并原样透传 Host 请求头——然后重新加载代理。只改配置文件不会影响已在运行的进程。",
      "stepSignIn": "员工界面会要求你重新登录：会话 Cookie 只属于一个主机，因此映射的主机会先把你带到它自己的登录页。",
      "subtitle": "将域名的 DNS 指向你的代理，把 Host 标头透传给 Adminium，然后在此附加——该主机随后将提供此界面而非本仪表盘。证书保留在你的代理上。",
      "surfaceLabel": "界面",
      "title": "域名",
      "pages": "表单和页面",
      "homeLabel": "首页",
      "homeNone": "还没有已发布的表单或页面",
      "homeOff": "此页面已不再发布：访问 {host} 的人在那里什么也看不到。",
      "homeMissing": "请先发布一个表单或页面：此主机需要一个已发布的首页。",
      "invalidHome": "{host} 的首页必须是 /x/ 下某个已发布表单或页面的地址。"
    },
    "emptyBody": "将 ADMINIUM_SURFACES_DIR 指向存放已构建界面的目录——每个应用和端各一个文件夹，各含其 index.html——然后重启。之后它们将在 /apps/ 下提供，并显示在这里。",
    "emptyTitle": "当前没有提供任何应用界面",
    "error": "出了点问题",
    "install": {
      "steps": {
        "bundle": "安装包",
        "database": "数据库",
        "plan": "架构计划",
        "done": "完成"
      },
      "progress": "安装进度",
      "failed": "安装失败",
      "bundle": {
        "title": "上传应用安装包",
        "file": "安装包文件（.tgz）",
        "fileHint": "在你于架构计划这一步确认之前，不会创建任何内容。",
        "fileOnly": "应用文件（.tgz）。"
      },
      "database": {
        "title": "安装到哪个数据库？",
        "hint": "选择一个可写连接。表将创建在那里，应用之后也从那里读取。",
        "tables": "表：{count}",
        "readOnly": "只读",
        "writable": "可写",
        "noWritable": "没有可写连接",
        "allReadOnly": "这里的所有连接都使用只读角色，因此任何应用都无法创建自己的表。请先连接一个可以执行 DDL 的连接。",
        "version": "正在安装 {app} {version}。",
        "ownCopy": "每个数据库都可以有自己的一份 {app}。",
        "noneTitle": "还没有数据库",
        "none": "请先连接一个数据库。应用只装进此服务器已有的数据库。",
        "installed": "已安装 · {version}",
        "notTouched": "这一份有自己的设置、角色和邮件模板。{databases} 上的 {app} 不受影响。"
      },
      "plan": {
        "title": "检查架构计划",
        "hint": "这正是将在你的数据库中创建的内容。目前尚未写入任何数据。",
        "refused": "此应用无法安装到这里",
        "create": "创建",
        "reuse": "复用现有",
        "toggleDdl": "显示 DDL 预览",
        "ddl": "DDL 预览",
        "ddlNote": "仅供参考。服务器会为你的数据库引擎生成确切语句，包括外键。",
        "summary": "创建 {created} · 复用 {reused}",
        "ruleWarnings": "此应用的部分规则会显示你的表中隐藏的内容，因此不会应用",
        "pageWarnings": "此应用的部分页面将在没有表的情况下创建",
        "oneVersion": "{database} 已有 {app} {version}，而一个应用的每一份都运行同一版本。请先更新各份，再在这里安装这一份。"
      },
      "done": {
        "body": "{key} 已开始提供服务。请在下方选择其员工端的显示位置。",
        "titleApp": "{app} 已安装",
        "tablesCreated": "在 {connection} 中创建的数据表",
        "tablesKept": "按原样使用的数据表",
        "pages": "已生成的页面",
        "sampleNotAdded": "未添加",
        "sampleAdding": "正在添加…",
        "sampleAdded": "已添加",
        "sampleLater": "你可以稍后在应用页面中添加。",
        "titleOn": "{app} {version} 已安装到 {database}",
        "rulesOff": "向外发送数据的规则",
        "rulesOffValue": "{count} 条，已关闭",
        "toDo": "{count, plural, other {# 件待办}}",
        "openPage": "打开应用页面"
      },
      "cancel": "取消",
      "back": "上一步",
      "upload": "上传",
      "continue": "继续",
      "confirm": "安装",
      "finish": "管理应用",
      "staged": "已解包文件：{files}",
      "footerStep": "第 {n} 步，共 {total} 步",
      "chosen": {
        "title": "安装 {app}",
        "hint": "这个应用随你的构建附带，已经在磁盘上。在你确认架构计划之前不会创建任何内容。"
      },
      "downloaded": {
        "hint": "已从在线应用目录下载，并按其公布的指纹校验。在你确认架构计划之前不会创建任何内容。"
      },
      "uploaded": {
        "hint": "读取自你上传的安装包中的 manifest.json。在你确认架构计划之前不会创建任何内容。",
        "replace": "上传其他安装包"
      },
      "check": {
        "title": "检查数据表",
        "hint": "{app} 将在 {connection} 中创建这些表。按下“安装”之前不会有任何更改。",
        "hintUse": "{app} 将使用 {connection} 中的这些表，不会新建任何表。按下“安装”之前不会有任何更改。",
        "hintSome": "{app} 将在 {connection} 中创建其中一些表，并使用其余的表。按下“安装”之前不会有任何更改。",
        "summaryNew": "{count} 个新表",
        "summaryEarlier": "{count} 个来自之前的安装",
        "summaryShared": "{count} 个与其他应用共享",
        "summaryTaken": "{count, plural, other {# 个名称已被占用}}",
        "altPrefixInUse": "已使用前缀 {prefix} 检查。",
        "usualPrefix": "使用常规前缀",
        "badgeNew": "新建",
        "badgeEarlier": "之前安装留下的",
        "badgeShared": "与 {app} 共享",
        "badgeTaken": "名称已被占用",
        "columns": "{count, plural, other {# 列}}",
        "keep": "使用它并保留其数据",
        "sharedNote": "{app} 也在使用此表。两个应用会继续读写相同的行。",
        "earlierNote": "Adminium 在之前安装 {app} 时创建了此表。",
        "createPreview": "创建预览",
        "addsColumns": "{count, plural, other {添加 # 列：}}",
        "widens": "将 {column} 从 {from} 加宽为 {to}。",
        "setIdentity": "{column} 会自动为新行编号。",
        "enumValues": "{column} 还接受 {values}。",
        "addUnique": "{column} 不再允许出现重复的值。",
        "addUniqueWith": "对同一个 {with}，{column} 不再允许出现重复的值。",
        "addLink": "{column} 将关联到 {to}：只能指向已存在的行。",
        "noLoss": "不会删除任何列，也不会丢失任何数据。",
        "reuseNote": "应用会读写已有的行。",
        "renameTitle": "重命名现有表以腾出名称",
        "renameNote": "将为应用创建一个新的 {table}。",
        "renameField": "现有表的新名称",
        "renameFieldNote": "Adminium 会修复指向旧名称的自有页面和规则。",
        "prefixTitle": "为此应用使用不同的前缀",
        "prefixNote": "一次性应用于该应用的所有表。",
        "prefixField": "前缀",
        "prefixFieldNote": "{count, plural, other {将重新检查全部 # 个表。}}",
        "takenIntro": "{table} 已存在，且是手动创建的。请选择如何处理它。",
        "takenIntroShort": "如何处理 {table}",
        "pickFirst": "安装前请选择如何处理 {table}。",
        "checkFirst": "安装前请重新检查数据表。",
        "nothingYet": "按下“安装”之前不会有任何更改。",
        "again": "重新检查",
        "adoptedNote": "之前安装的 {app} 按原样使用了此表。",
        "share": {
          "useMenu": "使用 {app} 的菜单",
          "useTables": "使用 {app} 的表",
          "useMenuNote": "两个应用读写相同的菜品。",
          "useTablesNote": "两个应用读写相同的行。",
          "addsColumns": "{count, plural, other {向 {app} 的表添加 # 列：}}",
          "nothingChanges": "{app} 读取的内容不会改变。",
          "separateMenu": "保留单独的菜单",
          "separateTables": "保留单独的表",
          "separateNote": "{app} 会创建自己的 {count, plural, other {# 个表}}。",
          "introMenu": "{app} 在这里已有菜单。{self} 可以使用它，或保留自己的菜单。",
          "introTables": "{app} 在这里已有这些表。{self} 可以使用它们，或保留自己的表。",
          "labelMenu": "{app} 使用哪个菜单",
          "labelTables": "{app} 使用哪些表",
          "recommended": "推荐"
        },
        "summaryUsed": "{count, plural, other {# 个按原样使用}}",
        "badgeUsed": "按原样使用"
      },
      "running": {
        "title": "正在安装 {app}",
        "hint": "正在写入 {connection}。",
        "tables": "数据表",
        "pages": "页面"
      },
      "stopped": {
        "failed": "失败",
        "notStarted": "未开始",
        "atTables": "创建数据表失败，之后的步骤均未运行。",
        "atIntrospect": "数据表已创建。重新读取失败，之后的步骤均未运行。",
        "atPages": "数据表已创建。创建页面失败，之后的步骤均未运行。",
        "atFinish": "数据表和页面已创建。完成安装失败。",
        "title": "安装中途停止",
        "created": "已创建 {count} 个",
        "made": "已创建",
        "said": "数据库返回的信息",
        "saidAbout": "数据库关于 {table} 返回的信息",
        "resume": "没有删除任何内容。重试会从停止的位置继续。",
        "retry": "重试",
        "back": "返回架构计划"
      },
      "madeHere": "在此安装上制作。它并非来自 adminium.dev，也没有其他人检查过它。只有在你信任其来源时才安装它。",
      "quick": {
        "title": "安装 {app}",
        "into": "它将安装到你的数据库“{database}”。在你按下“安装”之前不会添加任何内容。",
        "manyDatabases": "此服务器有多个数据库，应用将安装到其中之一。“更多选项”会打开各个步骤供你选择。",
        "noDatabase": "此服务器尚未连接数据库。“更多选项”会打开各个步骤，在其中选择一个。",
        "reading": "正在读取它将添加的内容…",
        "more": "更多选项",
        "tables": "{count, plural, other {它会向 {database} 添加 # 个新表。显示它们}}",
        "getting": "正在获取 {app} 所需的 {addOn}…",
        "brings": "“安装”会先从 adminium.dev 下载 {app} 所需的 {addOn}。",
        "readFirst": "{addOn} 现已在此服务器上。请先阅读上方它会添加的内容，然后按“安装”。"
      },
      "privacyGrants": {
        "title": "某个角色可以删除个人数据",
        "body": "{roles} 可以在隐私页面查找、下载并删除此服务器保存的关于某人的全部数据。"
      },
      "footerStepVersion": "第 {n} 步，共 {total} 步 · {app} {version}",
      "refundGrants": {
        "title": "谁可以退还在线付款",
        "body": "这些角色可以退还客户为此应用的记录在线支付的款项。取消勾选不应拥有此权限的角色。"
      }
    },
    "installed": {
      "title": "已安装的应用",
      "install": "安装应用",
      "emptyTitle": "尚未安装任何应用",
      "emptyBody": "上传已构建的界面包即可安装。在这里安装的应用会立即提供服务——与指向目录的方式不同，无需重启。",
      "emptyHere": "此工作区的数据库上未安装任何应用",
      "uninstall": "卸载",
      "stagedTitle": "已上传但未安装",
      "stagedHint": "丢弃你决定不用的那个，或再次上传同一标识以替换它。",
      "discard": "丢弃",
      "installedAt": "安装于 {when}",
      "updatesAvailable": "{count, plural, other {# 个可用更新}}",
      "updateTo": "更新到 v{version}",
      "needsNewer": "v{version} 需要 Adminium {minimum} 或更高版本",
      "cannotUpdate": "v{version} 无法直接更新此版本。请先卸载它，再安装 v{version}。",
      "missing": "缺失",
      "missingBody": "它的文件不在此服务器上，因此无法提供服务。请重新安装相同版本，或将其卸载。",
      "update": "更新",
      "discardFailed": "未丢弃该上传",
      "renamed": "数据表已重命名为 {prefix}…",
      "oldNames": "此安装使用的是旧的表名。",
      "oldNamesWhy": "这些表创建于前缀功能之前。",
      "renameTo": "重命名为 {prefix}…",
      "madeHere": "在此安装上制作",
      "fromFolder": "来自文件夹 {folder}",
      "folderGone": "文件夹已不存在",
      "folderGoneBody": "apps/{key}/ 已不在此项目中。应用连同其数据表和页面保持安装，直到你将其卸载。",
      "notApplied": "未应用",
      "notAppliedBody": "apps/{key}/ 中的最新更改未应用，应用照原样运行。{message}",
      "removalsTitle": "apps/{key}/ 不再声明这些内容，而它们存有数据。没有删除任何内容。",
      "removalTable": "数据表 {table}，共 {rows, plural, other {# 行}}",
      "removalColumn": "列 {column}：{rows, plural, other {# 行}}存有值",
      "removalNarrow": "{column} 可容纳的内容比以前少：{rows, plural, other {# 行}}不符合，并保持原样",
      "removalKeep": "保留数据",
      "removalRemove": "删除它们",
      "removalConfirm": "是的，连同数据一起删除",
      "removalCancel": "取消"
    },
    "instances": {
      "add": "添加实例",
      "appLabel": "应用",
      "body": "让同一个应用服务于多个数据库。每个实例可通过 /apps/<app>/<segment>/<side>/ 访问，且只读取你指定的连接。",
      "empty": "没有额外实例。",
      "failed": "实例未保存",
      "readsLabel": "读取",
      "remove": "移除",
      "save": "保存实例",
      "slugLabel": "URL 片段",
      "title": "实例"
    },
    "job": {
      "refreshTitle": "正在检查在线应用目录",
      "downloadTitle": "正在下载 {app}",
      "body": "正在获取并校验。在你同意之前不会安装或更改任何内容。",
      "failed": "任务未完成。没有安装或更改任何内容。"
    },
    "names": {
      "label": "{app} 的名称",
      "save": "保存名称",
      "subtitle": "每个应用的名称——既用于它自己的界面，也用于本控制台的侧边栏。留空则使用应用构建时自带的名称。",
      "title": "应用名称"
    },
    "subtitle": "此实例所服务的应用界面——每个界面出现的位置，以及指向它们的域名。",
    "surfaces": {
      "boundKey": "提供密钥",
      "connectionLabel": "读取",
      "connectionUnset": "当前提供服务的连接",
      "customer": "客户",
      "mintLink": "在“公开 API”中创建",
      "noKey": "未绑定密钥——为其创建密钥之前，此界面无法读取数据。",
      "noNav": "内嵌位置不可用——请用当前工具链重新构建此界面，使其生成 surface.json。",
      "placementExternal": "外部（仅自有网址）",
      "placementInternal": "在侧边栏中（内嵌）",
      "placementLabel": "位置",
      "staff": "员工",
      "subtitle": "员工界面可以融入此仪表盘的侧边栏，也可以独立存在；客户界面是公开的，通过其绑定的密钥读取数据。",
      "title": "界面"
    },
    "title": "托管应用",
    "update": {
      "title": "将 {app} 更新到 v{version}",
      "subtitle": "此版本需要已安装版本没有的表。",
      "body": "这些表会创建在此应用已在使用的数据库中。已有的表不会被更改。",
      "cancel": "取消",
      "confirm": "更新",
      "close": "关闭",
      "done": "{app} 已更新到 v{version}",
      "missingColumns": "缺少：{tables}。",
      "accessSubtitle": "检查此版本允许应用的客户做什么。",
      "checkSubtitle": "检查此版本使用的数据表。",
      "pickFirst": "更新前请选择如何处理 {table}。",
      "checkFirst": "更新前请重新检查数据表。",
      "nothingYet": "按下“更新”之前不会有任何更改。",
      "rolesSubtitle": "检查此版本的角色可以对附加组件的表做什么。",
      "grantsSubtitle": "检查此版本的角色新获得了什么。",
      "grantsAdded": {
        "title": "此版本给了它的角色更多权限",
        "addOnSettings": "{roles} 可以更改 {addOn} 的设置，这些设置由它服务的所有应用共享。",
        "refund": "{roles} 可以退还客户为此应用的记录在线支付的款项。"
      },
      "stopped": {
        "pages": "更新到 {to} 时在写入页面期间停止。没有丢失任何内容；{from} 的页面仍在。",
        "other": "更新到 {to} 时中途停止。没有丢失任何内容，完成更新会从停止处继续。",
        "seeds": "更新到 {to} 时在添加初始行期间停止。没有丢失任何内容，完成更新会添加其余的行。",
        "instance": "更新到 {to} 时在应用外观和语言期间停止。没有丢失任何内容，完成更新会应用它们。"
      },
      "titleOn": "将 {database} 上的 {app} 更新到 v{version}",
      "copyOf": "第 {n} 份，共 {total} 份 · {from} → {to}",
      "reviewSubtitle": "查看此版本带来的内容。",
      "onlyThis": "此对话框中只更改 {database} 上的 {app}。它在那里的设置、角色和邮件模板会保留。",
      "finish": "完成更新",
      "instanceRestore": {
        "title": "服务器外观将恢复原样",
        "body": "{count, plural, other {此版本不再包含服务器的外观和语言。它设置的 # 个值将恢复原样：外观、文字和系统邮件。}}",
        "manager": "只有可以更改服务器设置的人才能运行此更新。",
        "locked": "只有可以更改服务器设置的人才能运行此更新：请让拥有该权限的人来操作。"
      },
      "everyCopy": {
        "title": "请先在每个数据库上更新该附加组件",
        "body": "{addOns, plural, other {{names} 也在另一个数据库上运行，而每个副本都运行同一个版本。请在“附加组件”页面更新每个副本，然后再更新此应用。}}",
        "link": "打开附加组件"
      },
      "addOnsSubtitle": "检查此版本需要的附加组件。",
      "widerSubtitle": "检查此版本向访客显示的内容。"
    },
    "veto": {
      "title": "此部署无法在线浏览",
      "body": "设置已保存，但此服务器关闭了网络功能，以此为准。已安装的应用仍可使用，你也仍可以自行上传应用。"
    },
    "columns": {
      "title": "将 {app} 更新到 v{version}",
      "subtitle": "此版本需要数据库中某些表尚未包含的列。",
      "body": "Adminium 可以为您添加这些列。执行任何操作前您都会看到确切的语句，不会删除任何内容，且只有在列创建后才会更新应用。",
      "alsoCreates": "此更新还会创建以下表：",
      "noDdl": "Adminium 无法在此添加这些列",
      "failed": "无法添加这些列",
      "valuesFailed": "列已添加，但无法记录其允许的值",
      "confirm": "添加列并更新"
    },
    "rename": {
      "title": "将数据表重命名为 {prefix}…",
      "subtitle": "{count, plural, other {{connection} 中的 # 个数据表}}",
      "close": "关闭",
      "body": "此安装早于前缀功能。重命名会为每个表加上应用的前缀，让 {app} 能识别自己的表。",
      "planFailed": "无法规划重命名",
      "refused": "这些表无法在此重命名",
      "failed": "数据表未被重命名",
      "repair": "Adminium 也会更新指向旧名称的自有页面和规则。",
      "cancel": "取消",
      "confirm": "重命名数据表"
    },
    "review": {
      "source": {
        "title": "来源",
        "badge": "你自己的应用",
        "madeOn": "制作于 {date} · Adminium {version}",
        "madeAt": "在 {label} 于 {date} 制作 · Adminium {version}",
        "publisher": "发布者：{publisher}",
        "warning": "它保存于另一台 Adminium 服务器，而非 adminium.dev。只有在你知道是谁保存的时才安装它。"
      },
      "fingerprint": {
        "label": "与保存时显示的指纹比对",
        "labelRelease": "与随版本发布的指纹比对",
        "check": "比对",
        "ok": "一致。这就是保存的那个文件。",
        "okRelease": "一致。这就是发布的那个文件。",
        "bad": "不一致。这不是保存的那个文件。",
        "badRelease": "不一致。这不是发布的那个文件。",
        "none": "未比对",
        "hold": "指纹不一致。请清空该栏，或粘贴保存时显示的指纹。"
      },
      "existing": {
        "title": "{count, plural, other {这里已有 # 个同名的表。}}",
        "use": "使用现有的表",
        "useNote": "按原样使用它们及其中的行。从不重命名。",
        "used": "{count, plural, other {# 个按原样使用 · 不做任何更改}}",
        "cannot": "{table} 无法按原样使用。",
        "cannotHelp": "请在这里重命名该表，或不带它重新保存应用。",
        "whyRename": "使用现有的表从不会为腾出位置而重命名表。",
        "whyRequired": "它要求填写应用从不填写的列，因此应用保存到其中的每一行都会被拒绝。",
        "whyRequiredColumns": "它要求填写 {columns}，而应用从不填写这些列，因此应用保存到其中的每一行都会被拒绝。",
        "whyNotOffered": "它不提供按原样使用。",
        "whyChanges": "使用它会更改这些列：{columns}。使用现有的表不会更改其中任何一个。"
      },
      "change": "更改",
      "pages": {
        "title": "{count, plural, other {# 个页面的名称在这里已被使用}}",
        "untouched": "— 这里的页面与 Adminium 生成时一致。",
        "changed": "— 已在这里修改。",
        "replace": "替换它",
        "rename": "重命名这里的页面",
        "skip": "跳过它",
        "replaced": "已由应用的页面替换。",
        "skipped": "已跳过。这里的页面保留。",
        "renamed": "这里的页面移到 {address}。",
        "renameField": "这里页面的新地址",
        "hold": "请选择如何处理 {pages}。"
      },
      "outside": {
        "title": "这些规则会向外发送数据",
        "bodyUpdate": "新规则到达时处于关闭且为空。已在这里的规则保留其地址。",
        "body": "它们到达时处于关闭且为空。管理自动化的人可以开启它们。",
        "webhook": "发送到网址 · 地址留空",
        "address": "发邮件到固定地址 · 地址留空",
        "outbound": "通过写入的内容或链接向外发送 · 请先检查",
        "off": "关闭"
      },
      "instance": {
        "title": "外观和语言",
        "tick": "同时应用外观和语言",
        "locked": "请让管理设置的人来应用这一部分。",
        "what": "包含内容",
        "languagesOn": "开启的语言：{languages}",
        "languagesOff": "关闭的语言：{languages}",
        "wording": "{count, plural, other {# 处修改过的文字}}",
        "emails": "修改过的系统邮件：{count}",
        "left": "此处未采用：",
        "caption": "密码、密钥和邮件服务器设置从不在文件中。你可以在应用页面撤销这一部分。",
        "hideChanges": "隐藏更改",
        "showChanges": "显示更改",
        "noLinks": "它没有链接，因此随这一部分一起应用。",
        "links": "此邮件中的链接指向：",
        "carries": "指向 {host} 的链接带有 {names}，在发送邮件时填入。",
        "subject": "主题：{from} → {to}",
        "blocks": "区块：新增 {added} · 删除 {removed} · 修改 {changed}",
        "preheader": "预览文字已修改",
        "footer": "页脚已修改"
      },
      "screens": {
        "title": "界面",
        "lead": "此应用有自己的界面。",
        "body": "它们以打开者的权限运行。只有在你信任保存它的人时才安装。"
      },
      "after": {
        "webhook": "规则 {item} 的网址",
        "address": "规则 {item} 发邮件给谁",
        "document": "规则 {item} 生成的文档",
        "delivery": "文档 {item} 发送到哪里",
        "paymentKey": "支付服务 {item} 的密钥",
        "bankAccount": "{item} 的银行账户",
        "recipients": "{count, plural, =1 {谁接收定时报表 {item}} other {谁接收这 # 份定时报表}}",
        "sender": "{count, plural, =1 {邮件 {item} 的发件地址} other {# 个邮件模板的发件地址}}",
        "systemGrant": "角色 {item} 的控制台权限",
        "outbound": "规则 {item} 向外发送的内容",
        "title": "安装之后",
        "note": "这些会一直留在应用页面，直到完成。",
        "paymentsSwitch": "付款：关闭。想让客户在此应用中付款时，请在“付款”中开启。"
      },
      "title": "安装前检查",
      "intro": "{app} 将装入 {database}。按下“安装”之前不会有任何更改。",
      "docsLink": "检查会核对哪些内容"
    },
    "refusal": {
      "back": "返回",
      "older": {
        "copy": "{database} 已有 {version}",
        "title": "较旧的文件",
        "body": "{copies}。此文件是较旧的 {version}。"
      },
      "lineage": {
        "title": "同一键名的另一个应用",
        "body": "此服务器在 {database} 上已有另一个 {key}。请用另一个键名保存这个。"
      },
      "newer": {
        "title": "需要更新版本的 Adminium",
        "body": "此文件需要 Adminium {needed} 或更新版本。此服务器运行的是 {running}。"
      },
      "savedHere": {
        "title": "从此数据库保存",
        "body": "此文件是从此服务器上的 {database} 保存的。装回那里会让每个自动化运行两次。请选择另一个数据库，或在测试服务器上试用。"
      },
      "everywhere": {
        "title": "每个数据库都已安装",
        "body": "{app} {version} 已安装在这里的每个数据库上。"
      },
      "docsLink": "文件为何被拒绝"
    },
    "route": {
      "update": {
        "button": "更新每一份（{databases}）",
        "rest": "更新其余的（{databases}）",
        "also": "也安装到另一个数据库",
        "title": "将 {app} 更新到 {version}",
        "body": "此文件比此服务器上的每一份都新。每一份都运行同一版本，因此每一份都会更新，并各自检查。",
        "updated": "已更新",
        "waiting": "尚未更新",
        "done": "每个数据库上的 {app} 都已是 {version}。"
      },
      "another": {
        "button": "安装到另一个数据库",
        "title": "将 {app} 安装到另一个数据库",
        "body": "{app} {version} 已安装在 {databases} 上。每个数据库都可以有自己的一份。"
      }
    }
  },
  "hub": {
    "action": {
      "delete": "删除",
      "pause": "暂停",
      "pausedHint": "此连接已暂停 — 恢复后才能访问数据库。",
      "regional": "区域设置",
      "reintrospect": "重新内省",
      "reintrospectFile": "架构文件来源没有在线数据库——请改为重新上传文件。",
      "remap": "重映射架构",
      "rename": "重命名",
      "resume": "恢复",
      "test": "测试",
      "saveAsApp": "另存为应用",
      "changeOwnDatabase": "在你的账户中更改"
    },
    "card": {
      "lastIntrospected": "上次内省",
      "latency": "延迟",
      "latencyMs": "{latency, number} 毫秒",
      "never": "从未",
      "pages": "页面",
      "paused": "Adminium 不会连接此数据库。恢复后，其页面会重新加载数据。",
      "pausedSince": "已于{when}暂停 — Adminium 不会连接此数据库。恢复后，其页面会重新加载数据。",
      "readOnly": "只读",
      "tables": "表",
      "timezone": "时区",
      "timezoneGuessed": "来自此服务器",
      "timezoneNone": "未设置——日期以 {zone} 显示，即此服务器的时区"
    },
    "connectNew": "新建连接",
    "delete": {
      "body": "此操作将删除“{name}”及其生成的页面。您的数据库本身不会被改动。",
      "cancel": "取消",
      "close": "关闭",
      "confirm": "删除连接",
      "failed": "无法删除连接，请重试。",
      "prompt": "输入 {name} 以确认",
      "success": "连接“{name}”已删除",
      "title": "删除连接",
      "forbidden": "您的角色不包含管理连接的权限，因此未删除此连接。",
      "liveKeys": {
        "body": "基于这些密钥构建的页面将无法继续工作。请先在“公共 API”页面撤销它们，然后再删除此连接。",
        "title": "仍有可发布密钥在使用此连接"
      }
    },
    "empty": {
      "body": "连接数据库后，Adminium 会根据其架构生成您的管理面板。",
      "cta": "连接数据库",
      "title": "还没有数据源"
    },
    "hostedApps": "托管应用",
    "introspect": {
      "failed": "内省失败，请重试。",
      "masksProposed": "{count, plural, other {建议对 # 列进行脱敏}}——请在重映射编辑器中查看。",
      "noChanges": "架构无变化——未创建新快照。",
      "updated": "已重新内省架构"
    },
    "pause": {
      "body": "Adminium 将不再打开到“{name}”的任何连接。在你恢复之前，{pages, plural, other {它的 # 个页面}}、计划报告和托管应用都会停止加载数据。",
      "confirm": "暂停连接",
      "keeps": "不会删除任何内容 — 连接、它的结构和{pages, plural, other {它的 # 个页面}}都会保留，一键即可恢复。",
      "pauseFailed": "无法暂停该连接。请重试。",
      "pausedToast": "已暂停连接“{name}”",
      "resumeFailed": "无法恢复该连接。请重试。",
      "resumedToast": "已恢复连接“{name}”",
      "title": "暂停此连接？"
    },
    "regional": {
      "currency": "货币",
      "currencyHelper": "用于格式化金额。可选——不设置仅影响格式。",
      "currencyPlaceholder": "ISO-4217 代码",
      "failed": "无法保存区域设置",
      "guessedBody": "Adminium 从其运行的机器上取得该时区，并非有人在此选择。保存即可确认，或选择该商家实际所在的时区。",
      "guessedTitle": "此时区来自服务器",
      "intro": "这些设置描述该数据库所属的业务，而非阅读者本人。由 Adminium 提供服务的应用会从这里读取。",
      "noMatch": "没有匹配的时区",
      "noMatchCurrency": "没有匹配的货币",
      "notSet": "未设置",
      "save": "保存",
      "saved": "区域设置已更新",
      "timezone": "时区",
      "timezoneHelper": "日期和时间以此时区显示。若未设置，由 Adminium 托管的应用将回退到 UTC，并在界面上说明。",
      "timezonePlaceholder": "地区/城市",
      "title": "区域设置"
    },
    "rename": {
      "failed": "无法重命名该连接",
      "helper": "该数据库在整个 Adminium 中的显示名称——卡片、其页面上方的侧边栏分组，以及每个提供它的选择器。数据库本身不会被重命名。",
      "label": "名称",
      "save": "重命名",
      "saved": "连接已重命名",
      "title": "重命名连接"
    },
    "stats": {
      "connections": "连接",
      "healthy": "正常",
      "pages": "已生成的页面",
      "tables": "已包含的表"
    },
    "status": {
      "connected": "已连接",
      "error": "错误",
      "paused": "已暂停",
      "testing": "测试中…",
      "unconfigured": "草稿"
    },
    "subtitle": "{total, plural, other {# 个连接中 {healthy, number} 个}}状态正常",
    "subtitlePaused": "{total, plural, other {# 个连接中 {healthy, number} 个}}状态正常 · {paused, number} 个已暂停",
    "test": {
      "failed": "连接测试失败",
      "ok": "连接正常 · {latency, number} 毫秒"
    },
    "title": "数据连接",
    "workspaces": {
      "title": "工作区",
      "subtitle": "服务同一家企业的数据库共用一个菜单。一个数据库可以属于多个工作区。",
      "new": {
        "title": "新建工作区",
        "name": "名称",
        "nameHint": "其图块显示名称的首字母。",
        "databases": "要放入的数据库",
        "tables": "{engine} · {count, plural, other {# 张表}}",
        "first": "从现在起，所有人的菜单都按工作区分组。不属于任何工作区的数据库显示在“其他数据库”下。",
        "create": "创建工作区"
      },
      "error": {
        "nameRequired": "请为工作区命名。",
        "nameLong": "名称不能超过 80 个字符。",
        "nameTaken": "已有工作区使用此名称。",
        "noDatabase": "请至少勾选一个数据库。",
        "saveFailed": "无法保存工作区，请重试。",
        "deleteFailed": "无法删除工作区，请重试。"
      },
      "created": "已创建工作区“{name}”",
      "deleted": "已删除工作区“{name}”",
      "rename": {
        "title": "重命名工作区",
        "save": "重命名"
      },
      "delete": {
        "title": "删除 {name}？",
        "body": "其数据库会保留，只是离开此工作区。",
        "last": "这是最后一个工作区：所有人的菜单将恢复为一个列表。",
        "confirm": "删除"
      },
      "connection": {
        "title": "{name} 的工作区",
        "newInline": "新建工作区…",
        "note": "它的页面和应用会显示在你勾选的每个工作区中。任何人的访问权限都不变。",
        "saved": "工作区已保存",
        "action": "工作区…"
      },
      "reorderFailed": "无法保存顺序，请重试。",
      "moved": "{name} 已移到第 {position} 位，共 {total} 位。",
      "move": "移动 {name}。拖动或使用方向键。",
      "otherLock": "始终排在最后，无法重命名或删除。",
      "sender": "发件人",
      "empty": {
        "title": "还没有工作区",
        "body": "在创建工作区之前，所有人的菜单会把所有数据库的页面列在一起。"
      },
      "youAreIn": "你当前所在的工作区",
      "tickNone": "不勾选任何项，即放入“其他数据库”。",
      "docsLink": "工作区如何运作"
    }
  },
  "intent": {
    "analytics": {
      "description": "仪表板、图表和只读网格。没有表单、没有写入——所有角色上限为查看者。",
      "title": "只读分析"
    },
    "crud": {
      "description": "每个表一个编辑页面，外加搜索和导入/导出——极简主页，没有仪表板。",
      "title": "CRUD 数据表"
    },
    "fullAdmin": {
      "description": "仪表板、CRUD 页面、搜索、导入与导出——你的架构支持的一切。",
      "title": "完整管理面板"
    },
    "subtitle": "意图决定生成哪些页面。之后可以更改——更改会提议重新生成，绝不会静默重写。",
    "support": {
      "description": "优先生成队列、工单和客户详情页面。默认关闭删除。（队列模板在 M7 提供——v1 页面集与完整管理面板相同。）",
      "title": "客服控制台"
    },
    "title": "你需要什么？",
    "trust": "我们只读取你的架构——设置期间绝不读取行数据。",
    "blank": {
      "description": "不生成任何内容。连接数据库后，逐个构建你想要的页面。",
      "title": "空白画布"
    }
  },
  "llmRuns": {
    "review": {
      "applied": {
        "body": "下方已接受的建议为只读。",
        "title": "此运行已应用"
      },
      "apply": {
        "confirm": "应用更改",
        "empty": "未选择任何要应用的内容。",
        "subtitle": "这些更改将在一个事务中写入，并可撤销。",
        "title": "应用 {n} 项建议"
      },
      "applyFailed": "没有任何更改被应用",
      "applyUnknown": "服务器没有说明原因。",
      "bulk": {
        "acceptAll": "接受所有 ≥ {pct}%",
        "clear": "清除选择",
        "thresholdAria": "“全部接受”的置信度阈值",
        "thresholdLabel": "置信度阈值"
      },
      "cat": {
        "copy": "微文案",
        "dashboard": "仪表盘",
        "enum": "枚举",
        "group": "导航分组",
        "key": "键列",
        "label": "标签",
        "pii": "个人信息",
        "relation": "关系",
        "template": "页面模板",
        "widget": "小组件"
      },
      "empty": {
        "body": "此运行未生成可审查的建议。",
        "title": "无建议"
      },
      "error": {
        "title": "无法加载此运行"
      },
      "footer": {
        "apply": "应用 {n} 项已接受的建议",
        "count": "已选择 {n} 项建议",
        "failed": "应用失败"
      },
      "group": {
        "dashboards": "仪表盘与小组件",
        "enums": "枚举语义",
        "icons": "图标",
        "keys": "键列",
        "labels": "标签与翻译",
        "microcopy": "微文案",
        "navigation": "导航与领域",
        "pii": "个人信息与脱敏",
        "relations": "关系",
        "templates": "页面模板"
      },
      "header": {
        "agree": "{n} 项一致",
        "byo": "自带",
        "conflict": "{n} 项冲突",
        "countsAria": "建议数量",
        "model": "模型",
        "new": "{n} 项新增",
        "pathByo": "复制粘贴",
        "pathDirect": "直接 API",
        "rejects": "{n} 项拒绝",
        "snapshot": "快照",
        "title": "审查 AI 建议"
      },
      "notReady": {
        "body": "运行必须先通过验证，才能审查其建议。请先生成或粘贴响应。",
        "title": "此运行尚无可审查的建议"
      },
      "row": {
        "acceptAria": "接受 {target} 的{noun}建议",
        "confidenceAria": "置信度 {pct}%",
        "hideTranslations": "隐藏翻译",
        "keptEdited": "已保留——由您编辑",
        "noAi": "无 AI 建议",
        "rejectsCallout": "AI 拒绝了某项启发式决策——接受前请确认。",
        "showTranslations": "显示翻译"
      },
      "section": {
        "acceptedCount": "已接受 {n} 项",
        "selectAllAria": "全选 {group}"
      },
      "status": {
        "agree": "一致",
        "conflict": "冲突",
        "heuristicOnly": "仅启发式",
        "locked": "已锁定",
        "new": "新增",
        "rejects": "拒绝启发式"
      },
      "toast": {
        "applied": "已应用 {n} 项建议",
        "appliedPartial": "已应用 {n} 项建议（部分已跳过）",
        "applyFailed": "无法应用建议",
        "undoFailed": "无法撤销此更改"
      },
      "value": {
        "absent": "无",
        "dash": "—",
        "description": "描述",
        "display": "显示",
        "enumCategory": "分类",
        "enumWorkflow": "工作流",
        "guidance": "空状态提示",
        "headline": "空状态标题",
        "key": "键",
        "label": "标签",
        "none": "无值",
        "notPii": "非个人信息",
        "rank": "排名 {n}",
        "span": "跨度 {n}",
        "subtitle": "页面副标题",
        "tableCount": "{n} 张表",
        "widgetCount": "{n} 个小组件"
      }
    }
  },
  "meta": {
    "checking": "正在检查 Adminium 存放自身数据表的位置…",
    "keep": {
      "description": "Adminium 目前存放自身数据表的位置。不会移动任何内容，也不会写入你的数据库。",
      "title": "保留在这台机器上的文件中"
    },
    "move": {
      "copying": "正在迁移 Adminium 的数据表…",
      "copyingBody": "正在将每张 adminium_ 表复制到新数据库。你的源数据不会被改动，只有在校验通过后才会切换。",
      "failed": "无法迁移 Adminium 的数据表——请重试。",
      "restarting": "正在重启…",
      "restartingBody": "复制已完成。Adminium 正在新数据库上重启——本页面将在几秒后自动继续。",
      "timeout": "Adminium 已迁移数据表，但尚未恢复。你的数据已安全存放在新数据库中——请稍后刷新本页面。",
      "title": "正在迁移 Adminium 的数据表"
    },
    "sameDb": {
      "description": "adminium_* 表将创建在你的源表旁边。这是最简单的设置——需要具有写入和 CREATE TABLE 权限的角色。",
      "disabledFile": "架构文件没有实时数据库——请为 Adminium 自己的表选择单独的数据库。",
      "disabledNoDdl": "该角色无法执行 DDL——Adminium 迁移需要 CREATE TABLE 权限。请为 Adminium 自己的表选择单独的数据库。",
      "disabledReadOnly": "你的角色是只读的——Adminium 绝不会写入此数据库。请为 Adminium 自己的表选择单独的数据库。",
      "title": "同一数据库"
    },
    "separate": {
      "description": "Adminium 将其表保存在另一个数据库中。你的源保持不变——只读源必须如此。",
      "dsn": "元数据库连接字符串",
      "errorTitle": "元数据存储不兼容",
      "helper": "需要写入和 DDL 权限——Adminium 会在那里运行自己的迁移。",
      "insufficient": "该角色无法承载元数据存储——Adminium 在那里需要写入和 CREATE TABLE 权限。",
      "ok": "兼容——写入 ✓ · DDL ✓",
      "test": "测试连接",
      "title": "单独的数据库"
    },
    "settled": {
      "body": "Adminium 的自身数据表保留在当前位置，此步骤不会移动它们。这里没有需要选择的内容。"
    },
    "subtitle": "页面、角色、审计日志和设置存放在以 adminium_ 为前缀的表中——绝不混入你的数据。",
    "testFailed": "连接失败。",
    "title": "Adminium 应把自己的表放在哪里？",
    "v1Note": {
      "body": "此服务器已将自有数据表保存在配置好的数据库中，本步骤不会迁移它们。它只校验你的选择是否与此连接兼容——服务器会独立执行同一规则（409 META_PLACEMENT_INVALID）。",
      "title": "关于此安装"
    },
    "willMove": {
      "body": "Adminium 目前使用内置的 SQLite 存储。点击“继续”会把该存储复制到你选择的数据库并在其上重启——账号、页面和设置都会一起迁移，你将保持登录状态。",
      "title": "此操作将迁移 Adminium 的数据表"
    }
  },
  "pages": {
    "action": {
      "delete": "删除页面",
      "duplicate": "创建副本",
      "edit": "编辑页面",
      "hide": "在侧边栏中隐藏",
      "show": "在侧边栏中显示"
    },
    "attachments": {
      "accept": "接受的文件类型",
      "acceptHint": "一个都不选，则接受此服务器允许的一切。在这里的选择只会缩小范围，绝不会扩大。",
      "column": {
        "adoptHint": "该表已有此列，因此不会新建——将直接使用它。",
        "bound": "文件存放在此表的 {column} 列中。",
        "boundHint": "之后关闭此项会解除此页面的绑定。该列及其中的文件保持不变。",
        "confirm": "执行",
        "create": "创建该列",
        "createHint": "Adminium 会向此表添加一个文本列。执行前你会看到确切的语句。",
        "createdHint": "该列已创建。保存此页面即可完成连接。",
        "failed": "操作未成功",
        "invalid": "列名必须以字母开头，且只能包含小写字母、数字和下划线。",
        "label": "存放文件的列",
        "required": "请为该列命名。",
        "tooLong": "该名称对于列来说太长了。",
        "use": "使用此列",
        "wrongType": "此表已有同名的列，且它无法存放文件引用。请换一个名称。"
      },
      "destination": "文件存放到哪里",
      "destinationDefault": "默认存储目标",
      "destinationHint": "除非此表的文件应当另存他处，否则保持默认即可。",
      "destinationIsDefault": "{name}（默认）",
      "destinationLocal": "此服务器的磁盘",
      "enable": "让每条记录保存一组文件",
      "enableHint": "文件在 Adminium 一侧关联，因此此表无需新增列——只读连接上可用，你不愿改动的表上也可用。",
      "enableHintColumn": "文件存放在此表的一个列中，因此会同时出现在“新建”和“编辑”对话框以及每条记录上。",
      "enableHintSidecar": "文件改为在 Adminium 一侧关联。它们出现在每条记录的页面上，而不是“新建”对话框中。",
      "maxBytes": "最大文件（MB）",
      "maxBytesHint": "留空则沿用服务器的限制。在这里填写的数字只能把它调低。",
      "maxCount": "每条记录最多文件数",
      "maxCountHint": "留空则一条记录需要多少就接受多少。",
      "sidecar": {
        "noPrivilege": "此连接的角色无法修改表，因此 Adminium 无法为它添加列。",
        "readOnlyIntent": "此连接设置为只读分析，因此 Adminium 无法为它添加列。",
        "readOnlyRole": "此连接使用只读角色登录，因此 Adminium 无法为它添加列。",
        "schemaFile": "此连接由架构文件创建，因此 Adminium 无法为它添加列。"
      },
      "type": {
        "office": "Office 文档",
        "text": "纯文本"
      },
      "pictureHint": "如需项目自己的图片，请在“列”中将某一列设为“图片”。"
    },
    "columns": {
      "addFromLinked": "来自关联表",
      "addFromTable": "来自 {table}",
      "addLinkedFrom": "链接到此表的表",
      "addLinkedFromHelp": "统计指向每条记录的行数，或将其中一个数字相加。",
      "addLinkedHelp": "显示链接列所指向表中的值。",
      "addNoMatches": "没有与“{query}”匹配的列。",
      "addOpen": "添加列",
      "addSearch": "搜索列…",
      "addTitle": "添加列",
      "addVia": "通过 {column}",
      "avatar": "首字母",
      "avatarToggle": "在 {name} 旁显示首字母",
      "countBadge": "计数",
      "dragHandle": "调整 {name} 的顺序",
      "empty": "还没有列——在下方添加。",
      "file": {
        "acceptHelp": "全部不勾选，则接受此服务器所接受的一切。在这里选择类型只会缩小范围——某一列永远无法接受服务器拒绝的类型。",
        "acceptLabel": "接受的类型",
        "badge": "文件",
        "destinationDefault": "默认存储目标",
        "destinationHelp": "通过此列上传的字节存放在哪里。",
        "destinationLabel": "存储目标",
        "inlineHelp": "只有图片会画在单元格里。无论此项如何设置，其他文件都只显示为带名称和大小的标签块。",
        "inlineLabel": "在表格中显示",
        "maxCountHelp": "留空则接受记录所需的任意数量。",
        "maxCountLabel": "每条记录最多文件数",
        "maxCountToggle": "{name} 最多可存放的文件数",
        "maxHelp": "留空则使用服务器的限制。列只能要求更小的值。",
        "maxLabel": "最大文件（MB）",
        "maxToggle": "{name} 接受的最大文件，单位 MB",
        "multipleHelp": "该列存储文件列表而不是单个文件。现有的单个值仍然有效——会被读作只有一项的列表。",
        "multipleLabel": "存放多个文件",
        "ref": {
          "id": "Adminium 的文件 ID",
          "key": "存储目标中的键",
          "url": "文件的链接"
        },
        "refHelp": "上传文件时写入此列的内容。已存的值仍然有效——这只影响下一次写入。",
        "refLabel": "存入的值",
        "refTooNarrow": "此列太短，装不下该值。请选择它能容纳的一种，或在数据库中加宽该列。",
        "refWidth": "{shape}——需要 {needs} 个字符，此列可容纳 {holds} 个",
        "switch": "文件",
        "switchToggle": "{name} 存放文件",
        "type": {
          "3mf": "3MF 3D 模型",
          "csv": "CSV",
          "gif": "GIF",
          "glb": "GLB 3D 模型",
          "heic": "HEIC",
          "jpeg": "JPEG",
          "json": "JSON",
          "markdown": "Markdown",
          "mp3": "MP3 音频",
          "mp4": "MP4 视频",
          "office": "Office 文档",
          "ogg": "Ogg",
          "pdf": "PDF",
          "png": "PNG",
          "stl": "STL 3D 模型",
          "svg": "SVG",
          "text": "纯文本",
          "wav": "WAV 音频",
          "webm": "WebM",
          "webp": "WebP",
          "woff2": "WOFF2 字体",
          "zip": "ZIP"
        },
        "acceptPictures": "仅限图片。取消勾选此列应拒绝的类型。"
      },
      "fold": {
        "avg": "平均值",
        "max": "最大值",
        "min": "最小值",
        "sum": "求和"
      },
      "foldAdd": "添加",
      "foldLabel": "聚合",
      "followColumn": "跟随 {name}",
      "header": "{name} 的列标题",
      "help": "拖动以重新排序列、重命名列标题，并选择哪些列显示在表格中。",
      "lookupBack": "返回",
      "lookupBadge": "关联",
      "lookupBroken": "该关联已无法解析",
      "lookupBrokenBody": "浏览期间架构发生了变化。请重新开始关联。",
      "lookupBrowse": "选择要从 {table} 显示的内容",
      "mask": "遮盖",
      "maskHelp": "遮盖会把数值藏在显示按钮之后，供有权查看的人点击展开。数据是否离开数据库，由连接设置决定，不在这里。",
      "maskToggle": "将 {name} 隐藏在显示按钮之后",
      "masked": "已遮盖",
      "none": {
        "body": "生成页面时会从数据表读取列。请将此页面绑定到数据表后重新生成。",
        "title": "此页面还没有列"
      },
      "pk": "主键",
      "remove": "移除 {name}",
      "schemaUnavailable": "无法列出数据库的列，因此这里无法重新添加列。",
      "shown": "显示",
      "toggle": "在表格中显示 {name}",
      "avatarPicture": {
        "name": "名称旁的图片",
        "it": "旁边的图片",
        "toggle": "在 {column} 旁显示该行的图片，或其首字母",
        "none": "还没有列存放图片，因此显示首字母。",
        "from": "图片来自"
      },
      "holds": {
        "label": "存放",
        "name": "{name} 存放的内容",
        "text": "文本",
        "picture": "图片",
        "file": "文件",
        "app": "此列由 {app} 应用设定：存放不超过 {size} 的{kind, select, picture {图片} other {文件}}。无法在此更改。",
        "appUnnamed": "此列由一个应用设定：存放不超过 {size} 的{kind, select, picture {图片} other {文件}}。无法在此更改。",
        "toText": "已存的值会保留在列中，表单会以文本显示它们。",
        "hint": "此列似乎存放图片链接。将其设为“图片”即可在此上传或选择图片。已有的链接会保留。"
      }
    },
    "create": {
      "failed": "无法创建页面",
      "submit": "创建页面",
      "subtitle": "选择此页面显示什么以及外观如何。预览会跟随你的选择。",
      "title": "新建页面"
    },
    "createButton": "新建页面",
    "delete": {
      "body": "此操作无法撤销。该页面上所有已保存的视图和个人布局将对所有人删除。",
      "bodyGenerated": "此页面由架构生成创建，下次重新生成时会再次出现。已保存的视图和个人布局将对所有人删除。",
      "confirm": "删除页面",
      "prompt": "输入 {slug} 以确认",
      "title": "确定删除此页面吗？",
      "failed": "未删除该页面"
    },
    "derived": {
      "add": "添加列",
      "atLeast": "至少为",
      "cancel": "取消",
      "emptyBody": "请先在“列”卡片中汇总一个关联表——这里的规则基于那些数字。",
      "emptyTitle": "尚无计算数字",
      "fieldBadge": "计算值",
      "foldBadge": "汇总",
      "help": "根据上面的汇总和本记录自身的列计算数字。它们在页面加载时计算，无法排序。",
      "label": "列标题",
      "minus": "减",
      "numberHelp": "数字为普通小数——500 或 12.50，不能写成 1,000 或 5e3。",
      "operandA": "数字",
      "operandB": "数字",
      "operator": "运算符",
      "otherwise": "否则",
      "percentOf": "来自本记录的百分比",
      "plus": "加",
      "preset": {
        "combine": "两个数字相加或相减",
        "percent": "某个数字的百分比",
        "rule": "带阈值的规则"
      },
      "previewHelp": "示例值，由页面所用的同一段代码计算。",
      "previewTitle": "预览",
      "remove": "移除 {name}",
      "thenShow": "则显示"
    },
    "duplicate": {
      "failed": "无法创建副本",
      "submit": "创建副本",
      "title": "创建页面副本"
    },
    "editor": {
      "appearance": "外观",
      "attachments": "每条记录的文件",
      "columns": "列",
      "contentInvalid": "无法读取此页面的配置",
      "contentInvalidBody": "配置由更新的版本写入，或已损坏。请重新生成或删除该页面。",
      "contentUnavailable": "无法加载页面内容",
      "contentUnavailableBody": "以上信息仍可保存。",
      "data": "数据",
      "derived": "派生数字",
      "details": "详细信息",
      "generated": {
        "body": "重新生成时会保留你的修改：页面会被标记为已编辑并原样保留。但删除只在下次生成前有效，届时页面会被重新创建。",
        "title": "此页面根据你的数据库架构生成"
      },
      "itemsPending": "请先保存上方的更改——页面内容将依据新的模板和数据表重建。",
      "missing": "此页面已不存在",
      "missingBody": "它可能已被删除，或被某次重新生成移除。",
      "notBindable": "此模板不绑定单个数据表",
      "notBindableBody": "它的内容由小组件逐个搭建。打开页面并点击“编辑”即可添加。",
      "openPage": "打开页面",
      "recompose": "此页面将被重建",
      "recomposeBody": "保存后将依据上方的模板和数据表用全新布局替换页面内容。此页面上的列调整和小组件改动将会丢失。",
      "save": "保存更改",
      "saveFailed": "无法保存更改",
      "schemaFailed": "无法列出数据表",
      "schemaFailedBody": "此连接可能尚未分析。请在“工作室 → 数据连接”中运行架构分析。",
      "title": "编辑页面"
    },
    "empty": {
      "body": "连接数据库即可自动生成页面，也可以手动创建一个。",
      "title": "暂无页面"
    },
    "field": {
      "connection": "数据源",
      "connectionNone": "无",
      "group": "侧边栏分组",
      "groupHint": "页面出现在侧边栏的哪个区块。",
      "icon": "图标",
      "iconHint": "显示在侧边栏中页面名称的旁边。",
      "iconPick": "选择页面图标",
      "newRowLabel": "添加按钮",
      "newRowLabelHint": "添加记录的按钮上显示的文字。留空则使用默认文字，默认文字已翻译。",
      "padding": "页面内边距",
      "slug": "页面地址",
      "slugHint": "仅限小写字母、数字和连字符。只需填写最后一段，其余部分会自动补全。",
      "slugTaken": "已有其他页面使用该地址。",
      "slugWarning": "修改地址会导致指向此页面的现有链接和书签失效。",
      "table": "数据表",
      "tableChoose": "选择数据表…",
      "tableCreateHint": "此页面读取的数据表。",
      "tableNeedsConnection": "请先选择数据源。",
      "tableNoConnection": "请先连接数据库，此页面由其中一个数据表构建。",
      "tableNone": "未绑定",
      "template": "模板",
      "templateHint": "决定页面可以承载哪些内容，之后可以更改。",
      "title": "标题",
      "titleHint": "显示在侧边栏和页面标题栏中。",
      "visible": "在侧边栏中显示",
      "visibleHint": "隐藏的页面仍可通过网址访问，只要对方有链接。",
      "width": "内容宽度",
      "widthHint": "在大屏幕上，页面内容列最多可以有多宽。",
      "groupApp": "在所属应用的专属分区中"
    },
    "filters": {
      "add": "添加筛选",
      "control": "{column} 的控件",
      "down": "下移 {column}",
      "empty": "此页面没有筛选。在下方添加一个。",
      "full": "一个页面最多显示 {max} 个筛选。",
      "name": "{column} 的名称",
      "remove": "移除 {column} 筛选",
      "reset": "回到建议的筛选",
      "subtitle": "工具栏可以对此表提出的问题。未改动时，它跟随表。",
      "title": "筛选",
      "up": "上移 {column}"
    },
    "fit": {
      "alternatives": {
        "title": "使用一个已经适用的表",
        "help": "不会向你的数据库写入任何内容——只是让该页面指向一个已具备所需内容的表。",
        "use": "使用此表"
      },
      "checkFailed": "Adminium 无法检查此表",
      "checkFailedBody": "你仍然可以创建该页面。如果此表不适用，创建时会告知你。",
      "columns": {
        "title": "为此表补上缺少的内容",
        "help": "Adminium 会向你的表中添加这些列。在执行之前你会看到确切的语句，而且不会删除任何内容。",
        "review": "查看更改",
        "confirm": "执行",
        "failed": "操作未成功",
        "partial": "此页面所需的其中一项无法为你添加，因此之后仍会不完整。",
        "cannot": "这一项 Adminium 无法为你添加",
        "cannotBody": "此页面需要指向另一个表的关联，需要在 Studio → 结构 中设置。",
        "halfDone": "列已添加，但 Adminium 无法记录它们的含义",
        "halfDoneBody": "无需重新执行——这些列已存在。请在 Studio → 结构 中设置它们的含义，或请管理员代为设置。"
      },
      "needs": "要构建此页面，该表还需要：",
      "noDdl": "Adminium 无法为你修改此表",
      "role": {
        "eventDate": "每行一个日期",
        "title": "一个用作每行标题的文本列",
        "status": "一个状态列，其取值表示工作流程阶段",
        "personFk": "指向人员表的关联",
        "shiftType": "一个说明每行属于哪种班次的列"
      },
      "slotOnly": "此表中没有内容可以填充“{slot}”区域。",
      "tag": {
        "title": "使用你已有的列",
        "help": "这只记录该列的含义。你的数据库不会被修改，并且可以在 Studio → 结构 中撤销。",
        "action": "使用此列",
        "failed": "无法标记该列"
      },
      "title": "此表暂时无法支撑该页面",
      "table": {
        "title": "为此页面新建一个表",
        "help": "Adminium 会创建一个包含此页面所需全部内容的表。执行任何操作前，您都会看到确切的语句，且不会改动您的其他表。",
        "open": "或为此页面新建一个表",
        "name": "表名",
        "nameTaken": "已存在同名的表。",
        "nameInvalid": "请使用小写字母、数字和下划线，并以字母开头。",
        "people": "将每一行分配给以下表中的人员",
        "peopleNew": "一个新的人员表",
        "peopleCreated": "还会创建“{table}”，一个记录行所分配人员的小表。",
        "noCompose": "使用此名称的表无法用于此页面。请换一个名称。",
        "confirm": "创建表",
        "noDdl": "Adminium 无法在此创建表",
        "halfDone": "表已创建，但 Adminium 无法记录其列的含义",
        "halfDoneBody": "无需再次运行——表已存在。请在 Studio → 架构 中设置其列的含义，或请管理员设置。",
        "notReread": "表已创建，但 Adminium 暂时无法重新读取它",
        "notRereadBody": "无需再次运行。请在 Studio → 数据连接 中刷新架构，然后在此选择新表。"
      },
      "related": {
        "title": "使用关联表的日期",
        "help": "不会向您的数据库写入任何内容。页面基于与此表关联的表构建，每个条目显示此表中的名称。",
        "reason": "日期来自“{date}”，每项以“{title}”为标题（通过“{via}”）",
        "chosen": "基于 {table} 构建，每个条目以 {from} 的“{title}”为标题",
        "undo": "返回 {table}"
      }
    },
    "form": {
      "addLines": "{label}（明细行）",
      "dialog": {
        "cta": "按钮",
        "ctaIcon": "按钮图标",
        "iconDefault": "默认",
        "subtitle": "副标题",
        "title": "对话框标题",
        "titleHelp": "留空则使用自动生成的文案。"
      },
      "field": {
        "availability": "已被占用的条件",
        "availabilityAny": "任何一行占用该时间",
        "availabilityHelp": "另一行占用了同一时间。选择一列可缩小到某个房间、某人或某台机器。不选则不显示任何占用。",
        "availabilityOff": "不检查",
        "control": "控件",
        "down": "将 {name} 下移",
        "drag": "重新排序 {name}",
        "help": "帮助文字",
        "initial": "初始值",
        "initialHelp": "新建记录时的初始内容。编辑时不会套用。",
        "initialLiteral": "固定值",
        "initialNone": "无",
        "initialNow": "当前日期和时间",
        "initialToday": "今天",
        "initialUser": "当前登录的人",
        "initialValue": "该值",
        "label": "标签",
        "placeholder": "占位文字",
        "recap": "摘要",
        "recapHelp": "一个摘要框。目前其文案在页面的 JSON 中编辑。",
        "remove": "移除 {name}",
        "required": "必须填写",
        "requiredHelp": "缺少该值时表单不会保存。数据库本身的要求在“架构”中设置。",
        "ruleChecks": "还有额外校验",
        "ruleDatabase": "由数据库填写",
        "ruleFilled": "由 Adminium 填写",
        "ruleList": "只接受列表 {key} 中的值",
        "ruleRequired": "数据库要求填写",
        "ruleValues": "只接受固定的一组值",
        "rules": "此列：{rules}。",
        "rulesLink": "在“架构”中修改",
        "settings": "{name} 的设置",
        "slotsEnd": "到",
        "slotsEvery": "每",
        "slotsHelp": "留空时间即为仅选择日期。",
        "slotsStart": "时间从",
        "span": "宽度",
        "spanHelp": "该字段占据此分节的几列。",
        "up": "将 {name} 上移"
      },
      "gallery": {
        "choice": {
          "body": "可选择的选项卡片、胶囊开关和滑块。",
          "title": "选项卡片"
        },
        "multi": {
          "body": "邮箱标签输入、角色选择、权限勾选列表。",
          "title": "多项录入"
        },
        "quick": {
          "body": "一个标题字段，附带同行的信息标签。无分节外框。",
          "title": "快速创建"
        },
        "repeater": {
          "body": "一个引用、可重复的明细行和实时合计。",
          "title": "重复行与合计"
        },
        "sectioned": {
          "body": "较长的记录拆分为带标题的分节，内容区可滚动。",
          "title": "分节"
        },
        "segmented": {
          "body": "分段式优先级、长描述、文件列表、负责人。",
          "title": "分段与文件"
        },
        "split": {
          "body": "两栏：第一节在左，其余在右。为日历而设。",
          "title": "分栏"
        },
        "upload": {
          "body": "媒体拖放区、金额输入、标签和发布开关。",
          "title": "上传与标签"
        },
        "wizard": {
          "body": "分步向导，带进度轨和“上一步 / 下一步”页脚。",
          "title": "向导"
        }
      },
      "missing": {
        "title": "不在此表单中。数据库要求的列会在对话框打开时自动补回。"
      },
      "preview": "预览",
      "previewEntity": "记录",
      "reset": "恢复为自动生成",
      "section": {
        "add": "添加分节",
        "columnCount": "{count} 列",
        "columns": "列数",
        "empty": "此处还没有字段——移一个进来，或在下方添加。",
        "label": "分节名称",
        "remove": "移除此分节",
        "unnamed": "未命名分节"
      },
      "subtitle": "“新建”和“编辑”对话框显示的内容。未作改动时，它跟随表结构。",
      "title": "创建表单"
    },
    "icon": {
      "noMatches": "没有图标符合该搜索。",
      "none": "选择图标",
      "search": "搜索图标"
    },
    "list": {
      "count": "{count, plural, other {# 个页面}}",
      "title": "页面"
    },
    "loadFailed": {
      "body": "管理页面需要“管理页面”权限。请联系管理员将该权限授予你的某个角色。",
      "title": "无法加载页面"
    },
    "origin": {
      "generated": "自动生成",
      "llm": "助手",
      "manifest": "插件",
      "project": "项目代码",
      "system": "系统",
      "user": "自定义"
    },
    "padding": {
      "custom": "自定义…",
      "default": "此模板的默认值",
      "none": "无",
      "standard": "标准 (28 × 24)",
      "x": "左右 (px)",
      "y": "上下 (px)"
    },
    "preview": {
      "note": "这是版式示意图，不是你的数据。保存后真实页面才会填充内容。",
      "untitled": "未命名页面"
    },
    "project": {
      "badge": {
        "changed": "已在服务器上更改",
        "conflict": "冲突",
        "outside": "不在项目中"
      },
      "changed": {
        "body": "请将这些更改拉取到项目中并部署，否则它们只保留在此服务器上：",
        "title": "{count, plural, other {此服务器上有 # 个页面已更改}}"
      },
      "conflicts": {
        "body": "在你做出选择之前，此服务器会保留自己的版本。",
        "title": "{count, plural, other {有 # 个页面在此处和项目中都已更改}}"
      },
      "fromCode": "此页面来自 {source}。请在那里修改。",
      "invalid": {
        "body": "请修复这些文件。在此之前，将继续使用最后一个有效版本。",
        "title": "{count, plural, other {有 # 个项目文件未被应用}}"
      },
      "keepServer": "保留服务器版本",
      "notConfigured": "其中一些属于项目未列出的数据库。将其添加到 adminium.config.ts，即可将其页面保留在项目中。",
      "outside": {
        "body": "它们只存在于此服务器上。将它们拉取到项目中即可保留：",
        "title": "{count, plural, other {有 # 个页面不在项目中}}"
      },
      "resolveFailed": "无法完成此更改。",
      "useProject": "使用项目版本"
    },
    "row": {
      "menu": "{title} 的操作"
    },
    "sidebar": {
      "discard": "放弃",
      "emptyGroup": "此分组中没有页面。",
      "help": "在分组内重新排序页面，或将页面移到其他分组。更改对所有人生效。",
      "moveDown": "将 {title} 下移",
      "moveTo": "将 {title} 移到其他分组",
      "moveUp": "将 {title} 上移",
      "save": "保存顺序",
      "saveFailed": "无法保存新顺序",
      "ungrouped": {
        "body": "这些页面可以通过网址访问，但不会出现在侧边栏中。请逐个打开并选择分组。",
        "title": "有些页面不属于任何侧边栏分组"
      },
      "apps": {
        "title": "在已安装应用的分区中",
        "body": "每个应用都把自己的页面放在侧边栏中的专属分区。"
      }
    },
    "status": {
      "hidden": "已隐藏",
      "live": "已上线"
    },
    "subtitle": "添加、编辑和整理应用的页面，以及它们在侧边栏中的顺序。",
    "tab": {
      "pages": "全部页面",
      "sidebar": "侧边栏顺序"
    },
    "title": "页面",
    "width": {
      "content": "内容（900px）",
      "dash": "仪表板（1320px）",
      "default": "此模板的默认值",
      "full": "全宽（不限制）",
      "narrow": "窄（720px）",
      "page": "页面（1080px）",
      "wide": "宽（1800px）"
    },
    "toggleFailed": "未更改该页面"
  },
  "project": {
    "actions": {
      "bulk": "一条或多条记录",
      "empty": "没有操作。actions/ 中的文件会为记录添加按钮。",
      "needs": "需要：{permission}",
      "single": "一条记录",
      "title": "操作"
    },
    "changes": {
      "empty": "所有页面和架构文件都与此服务器一致。",
      "open": "在“页面”中处理",
      "title": "在此服务器上已更改"
    },
    "code": {
      "disabled": "未加载：桌面应用从不运行项目代码",
      "label": "项目代码",
      "loaded": "已加载（{when}）",
      "none": "未加载任何内容"
    },
    "failures": {
      "empty": "服务器启动以来没有钩子失败。",
      "title": "钩子错误"
    },
    "files": {
      "count": "{count, plural, other {# 个文件}}",
      "pages": "页面文件",
      "schema": "架构文件",
      "title": "文件"
    },
    "folder": "文件夹",
    "hooks": {
      "empty": "没有钩子。hooks/ 中的文件会在记录变化时运行代码。",
      "onImport": "也用于 CSV 导入",
      "title": "钩子"
    },
    "loadFailed": "无法加载项目",
    "mode": {
      "dev": "开发：文件夹与 Studio 保持同步",
      "label": "运行方式",
      "server": "服务器：文件夹只随部署而改变"
    },
    "none": {
      "body": "项目是用 `npx @adminiumjs/adminium new` 创建的文件夹。服务器运行项目时，其页面、钩子和操作会显示在这里。",
      "title": "此服务器未运行任何项目"
    },
    "pages": {
      "empty": "没有页面。pages/ 中的 .tsx 文件会添加你自己的页面。",
      "hidden": "不在侧边栏中",
      "title": "页面"
    },
    "permission": {
      "create": "添加",
      "delete": "删除",
      "read": "查看",
      "update": "编辑"
    },
    "problems": {
      "body": "请修复这些文件。其余项目代码正在运行。",
      "title": "{count, plural, other {# 个文件未能加载}}"
    },
    "status": {
      "changed": "在此服务器上已更改",
      "conflict": "冲突",
      "invalid": "无效",
      "outside": "不在项目中",
      "pending": "尚未应用"
    },
    "subtitle": "此服务器运行的项目文件夹，以及它加载的代码。",
    "superAdminOnly": "只有超级管理员可以查看此服务器运行的项目。",
    "title": "项目",
    "version": "Adminium",
    "widgets": {
      "card": "仪表盘卡片",
      "cell": "表格单元格",
      "empty": "没有小组件。widgets/ 中的文件会添加表格单元格或仪表盘卡片。",
      "title": "小组件"
    }
  },
  "publicApi": {
    "cancel": "取消",
    "close": "关闭",
    "error": "出了点问题",
    "keys": {
      "appHint": "应用的客户界面随后会自行提供此密钥——轮换密钥无需重新构建。",
      "appLabel": "绑定到托管应用界面（可选）",
      "appNone": "未绑定",
      "create": "创建密钥",
      "emptyBody": "请先创建一个作用域，再为它创建密钥。",
      "emptyTitle": "尚无密钥",
      "formLabel": "创建一个密钥",
      "nameLabel": "名称",
      "reveal": "显示密钥",
      "revoke": "吊销",
      "rotate": "轮换",
      "scopeIsAuthBody": "密钥能触及的正是其作用域中列出的内容，除此之外别无其他。它不使用角色或表权限，也无法通过 API 的其余部分读取任何内容。",
      "scopeIsAuthTitle": "作用域是唯一的权限",
      "scopeLabel": "作用域",
      "scopePlaceholder": "选择一个作用域",
      "subtitle": "这些密钥会放进你页面的 JavaScript 里，因此任何人都能读到。这是预期之内的——密钥能做的，永远不会超出其作用域允许的范围。",
      "title": "密钥"
    },
    "notRegistered": {
      "body": "请将 ADMINIUM_PUBLIC_API_ORIGINS 设为允许调用它的确切来源，然后重启。在此之前，这些路由完全不会对外提供。",
      "title": "此服务器未启用"
    },
    "origins": {
      "label": "允许调用它的来源"
    },
    "scopes": {
      "connectionLabel": "连接 ID",
      "create": "创建作用域",
      "delete": "删除",
      "deleteConfirm": "删除作用域",
      "deletePrompt": "输入作用域名称以确认",
      "deleteTitle": "删除此作用域",
      "documentHint": "保存时会对照你的架构进行编译。调用方能触及的每一列都只在此处列出，别无他处。默认值可以是 '{'\"$generate\": \"uuid\"'}' 或 '{'\"$generate\": \"now\"'}'——服务器会在创建时填入这些值，因此访客无需自己指定 id 就能新增一行。",
      "documentLabel": "作用域文档",
      "emptyBody": "在下方创建一个。保存前会对照你的实时架构进行检查。",
      "emptyTitle": "尚无作用域",
      "formLabel": "创建一个作用域",
      "issuesTitle": "此作用域未能编译",
      "keyCount": "{count, plural, =0 {没有密钥} other {# 个密钥}}",
      "nameLabel": "名称",
      "subtitle": "作用域界定了一个密钥所能触及的全部范围——哪些表、具体哪些列，以及一个调用方只能收窄、绝不能移除的过滤条件。",
      "title": "作用域",
      "deleteBodyKeys": "仍有有效密钥的作用域无法删除，请先吊销它的密钥。已吊销或已过期的密钥会随作用域一起删除。",
      "liveKeys": {
        "body": "基于这些密钥构建的页面将无法继续工作。请先在密钥列表中吊销它们，然后再删除此作用域。",
        "title": "仍有可发布密钥在使用此作用域"
      }
    },
    "status": {
      "heading": "状态"
    },
    "subtitle": "让你自己的面向客户或员工的页面通过你定义的作用域读取这个数据库。",
    "title": "公开 API",
    "toggle": {
      "hint": "关闭后，所有公开请求会立即停止。不会删除任何内容——密钥、作用域和数据都会保留。",
      "label": "提供公开 API"
    }
  },
  "remap": {
    "badge": {
      "fk": "外键",
      "masked": "已脱敏",
      "pii": "PII",
      "pk": "主键",
      "unique": "唯一"
    },
    "column": {
      "currency": "货币",
      "currencyHelper": "应用于金额格式化的 ISO 4217 代码。",
      "enum": "枚举语义",
      "enumCategory": "分类",
      "enumHelper": "工作流枚举驱动状态徽章和看板列；色调将各值映射到语义色阶上。",
      "enumKind": "枚举种类",
      "enumLabelFor": "{value} 的标签",
      "enumToneAuto": "自动",
      "enumToneFor": "{value} 的色调",
      "enumWorkflow": "工作流",
      "labelHelper": "推断：{name}",
      "labelOverride": "显示标签",
      "logicalType": "逻辑类型",
      "logicalTypeHelper": "推断：{type}（来自 {dbType}）——由适配器映射；v1 中不可覆盖。",
      "nullable": "可为空",
      "pii": "默认脱敏",
      "piiHelper": "脱敏值以遮盖形式显示；取消脱敏需要 data.unmask_pii 权限，并会记录到审计日志。",
      "semantic": "语义类型",
      "semanticHelper": "分类器：{tag} · 置信度 {confidence}% · 来源：{source}",
      "semanticInferred": "推断：{tag}",
      "unclassified": "尚未分类。"
    },
    "diff": {
      "count": "{count} 项更改",
      "one": "1 项更改",
      "regenerate": "重新生成页面",
      "revertAll": "全部还原",
      "revertOne": "还原 {change}",
      "save": "保存覆盖",
      "saved": "覆盖已保存。"
    },
    "empty": {
      "description": "在架构树中选择一项，以重映射其标签、类型、关系或脱敏设置。",
      "title": "选择一个表或列"
    },
    "inspector": "检查器",
    "loadFailed": "无法加载此连接的架构。",
    "mode": {
      "design": "设计",
      "diagram": "关系图",
      "remap": "标签与关系"
    },
    "modeLabel": "编辑器模式",
    "noDesign": {
      "noPrivilege": "此连接的角色无法创建或修改表。请授予它架构权限，或改用具备权限的角色连接。",
      "readOnlyIntent": "此连接被设置为只读分析用途。请在“设置”中更改其用途，才能编辑其架构。",
      "readOnlyRole": "此连接使用只读角色登录，因此 Adminium 无法更改其架构。",
      "schemaFile": "此连接由架构文件创建，因此没有可更改的数据库。标签和关系仍然可用。"
    },
    "relations": {
      "accept": "接受",
      "accepted": "已接受",
      "add": "添加虚拟关系",
      "addButton": "添加关系",
      "cardinality": "基数",
      "confidence": "推断 · {pct}%",
      "declared": "已声明的外键",
      "fromColumn": "源列",
      "fromPlaceholder": "customer_id",
      "inferred": "推断的关系",
      "noColumns": "没有匹配的列",
      "noTables": "没有匹配的表",
      "noneDeclared": "没有已声明的外键涉及此表。",
      "noneInferred": "此表没有推断结果。",
      "overrideBadge": "覆盖",
      "overrides": "覆盖关系（已应用）",
      "suppress": "屏蔽",
      "suppressed": "已屏蔽",
      "toColumn": "目标列",
      "toTable": "目标表"
    },
    "rules": {
      "fill": "初始值",
      "fillDb": "由数据库填写（触发器）",
      "fillDefault": "交给数据库处理",
      "fillHelp": "没有人填写时，Adminium 会在这里放什么。",
      "fillImplicit": "Adminium 会自动填写。",
      "fillLiteral": "固定值",
      "fillNone": "不填——留空",
      "fillNow": "当前日期和时间",
      "fillText": "值",
      "fillUser": "当前登录的人",
      "fillUuid": "新的唯一 id",
      "format": "格式",
      "formatAny": "任意",
      "formatEmail": "电子邮件地址",
      "formatPhone": "电话号码",
      "formatUrl": "网址",
      "help": "只要写入数据行，这些规则都会生效——表单、导入、自动化和 API，而不只是这个应用。",
      "max": "最大值",
      "maxLength": "最长长度",
      "min": "最小值",
      "minLength": "最短长度",
      "onUpdate": "每次更改时重新填写",
      "optionsFromDatabase": "这一列的允许值由数据库决定，请在“设计”中修改。",
      "optionsHelp": "每行一个。留空表示接受任何值。",
      "required": "必须填写",
      "requiredAlready": "您的数据库已经要求这一列必填。",
      "requiredHelp": "表单会要求填写，缺少它的写入会被拒绝。",
      "title": "规则",
      "optionsAnything": "任意内容",
      "optionsInline": "这些值",
      "optionsList": "一个列表",
      "optionsListHelp": "列表本身在 Studio → 列表 中编辑。",
      "optionsListLabel": "列表",
      "optionsListUnavailable": "无法读取列表。",
      "optionsMissingList": "{key}（不在此服务器上）",
      "optionsPickList": "选择一个列表…",
      "optionsSource": "允许的值",
      "optionsSourceHelp": "列表在 Studio 中写一次，引用它的每一列都能使用。",
      "optionsValues": "这些值",
      "decided": {
        "title": "由 Adminium 决定",
        "help": "Adminium 在每次写入时填写此项，公开端点永远不能让访客设置它。",
        "copy": "从 {via} 指向的行的 {from} 复制",
        "copyAlways": "始终如此，无论写入者提供什么",
        "copyDefault": "除非写入者提供了值",
        "sequence": "按顺序的下一个编号，从 {start} 开始",
        "code": "类似 {example} 的随机代码",
        "remove": "移除此规则",
        "rollup": "{from} 中其各行 {sum} 的合计",
        "rollupTimes": "{from} 中其各行 {sum} × {times} 的合计",
        "stampCreate": "创建该行时设为{what}",
        "stampChange": "当 {column} 变为 {values} 时设为{what}",
        "stampNow": "当前时间",
        "stampUserName": "操作者的姓名",
        "stampUserId": "操作者的 ID",
        "stampByOrigin": "公开端为“{public}”，员工端为“{staff}”",
        "rollupWhere": "只统计 {column} 为 {value} 的行",
        "rollupBalance": "并保持 {balance} = {of} − {minus} − 此合计",
        "rollupCap": "会使余额低于零的写入将被拒绝。",
        "rollupCapUnless": "会使余额低于零的写入将被拒绝，除非该行的 {column} 已开启。",
        "rollupLatest": "{from} 中按 {by} 最新一行的 {of}",
        "rollupLatestRow": "并把该行的键存入 {row}",
        "stampToday": "当天日期",
        "stampClaim": "已登录者的 {column}",
        "stampAddDays": "{date} 加 {days} 天",
        "stampAddDaysColumn": "{date} 加上 {column} 给出的天数",
        "stampAddWorkingDays": "{from} 加上 {days} 个工作日",
        "stampHashOf": "该行的指纹",
        "stampFilled": "当 {column} 首次填写时设为{what}",
        "sequenceGapless": "按顺序的下一个编号，不跳号也不重复",
        "sequenceScope": "按每个 {scope} 分别计数",
        "formula": "每次写入时由 {columns} 算出",
        "format": "按 {from} 中的编号写成 {example}",
        "scale": "四舍五入到 {places} 位小数",
        "scaleCurrency": "四舍五入到其货币的小数位数",
        "stampByOriginOwn": "公开端为“{public}”，员工端为员工所选",
        "stampCopy": "{column} 的值",
        "normalizeEmail": "去除首尾空格并以小写保存",
        "normalizeTrim": "去除首尾空格后保存",
        "states": "只能按其规则允许的步骤变更",
        "statesLock": "当其为 {states} 时该行被锁定",
        "priced": "由 {table} 的价格规则写入：每次保存时计算，其他任何人都不能设置。"
      },
      "venueLocal": "在此写入的不带时区的时间即为场所的本地时间。",
      "fillFromCurrency": "连接的货币",
      "fillFromSetting": "一项设置：{setting}",
      "shape": {
        "setBy": "由 {addOn} 设定",
        "confirmTitle": "关闭由 {addOn} 设定的规则？",
        "numbers": "编号可能重复或跳号。",
        "totals": "合计将是手动输入的值。",
        "edits": "已发送的发票可以被修改。",
        "kept": "{addOn} 将不再填写此项。",
        "confirmHelp": "一旦更改，此规则就归你：应用或附加组件的任何更新都不会恢复它。",
        "keep": "保留",
        "switchOff": "关闭"
      },
      "bounds": {
        "notAfter": "不晚于今天",
        "notAfterColumn": "不晚于 {column}",
        "notAfterDays": "最多在 {column} 之后 {days} 天",
        "notBefore": "不早于 {column}",
        "notBeforeNow": "新建行时不早于当前时间"
      }
    },
    "saveFailed": "保存失败：{message}",
    "subtitle": "{tables} 张表 · 已应用 {applied} 项覆盖",
    "table": {
      "hierarchy": "层级",
      "icon": "图标",
      "iconPicker": "表图标",
      "include": "包含在生成的应用中",
      "includeHelper": "被排除的表不会生成页面，也不会出现在导航中。",
      "kind": "种类",
      "labelHelper": "推断：{name}",
      "labelOverride": "显示标签",
      "navGroup": "导航组",
      "navGroupHelper": "导航位置由生成器决定——table.navGroup 覆盖不在 v1 词汇表中。",
      "polymorphic": "多态列对",
      "role": "角色",
      "rows": "行数估算",
      "selfFk": "通过 {column} 自引用",
      "shape": "表形态（已分类）",
      "shapeHelper": "每次自省都会重新计算分类；覆盖叠加在其上，并在重新生成后保留。",
      "system": "系统",
      "unclassified": "未分类"
    },
    "tabs": {
      "details": "详情",
      "relations": "关系"
    },
    "title": "架构",
    "toast": {
      "regenerateFailed": "重新生成失败",
      "regenerated": "已创建 {created} · 已更新 {updated} · 未变化 {unchanged}",
      "regeneratedDetail": "你手动编辑过的页面会被保留——只有 generated_hash 未被改动的页面才会原地重新生成。",
      "saved": "架构覆盖已保存",
      "savedDetail": "下方已应用的架构反映了你的更改。"
    },
    "tree": {
      "collapse": "折叠表",
      "excluded": "已排除",
      "expand": "展开表",
      "label": "架构",
      "noMatches": "没有与搜索匹配的表。",
      "search": "搜索表和列",
      "searchPlaceholder": "搜索表…",
      "unsaved": "未保存的更改"
    },
    "unavailableBody": "此版本尚未包含重映射编辑器。等它上线后重新运行生成，即可重映射标签、类型和关系。",
    "unavailableTitle": "架构重映射编辑器不可用"
  },
  "review": {
    "unavailableBody": "此版本尚未包含增强审阅界面。它将随差异与应用流程一起推出。",
    "unavailableTitle": "审阅界面不可用"
  },
  "settings": {
    "globalDefaultsNav": "全局默认值",
    "title": "设置",
    "workspaceSection": "服务器"
  },
  "settingsAi": {
    "assistant": {
      "name": {
        "label": "助手名称",
        "hint": "显示在提问按钮和助手窗口中。"
      },
      "rowData": {
        "label": "允许 {name} 读取数据表行",
        "hint": "开启后，{name} 可以把你的角色有权读取的数据行发送给已配置的服务商 — 已脱敏、每次请求最多 50 行，并列在“已读取的来源”中。关闭后，它只依据文档和架构工作。"
      },
      "save": "保存",
      "saveFailed": "无法保存助手设置。请重试。",
      "saved": "助手设置已保存",
      "subtitle": "它在这里的名称，以及它可以读取的内容。",
      "title": "助手"
    },
    "byo": {
      "body": "Studio 可以根据你的架构生成一个自包含的提示词。在 Claude Code、ChatGPT 或任意工具中运行它，然后将返回的 JSON 粘贴回连接向导。验证、审阅和结果都与直连方式相同。",
      "guarantee1": "提示词仅包含你的架构和聚合统计——默认绝不包含行数据。",
      "guarantee2": "不嵌入任何凭据、实例 URL 或标识符。",
      "guarantee3": "BYO 运行不进行任何网络调用。",
      "guaranteeTitle": "无遥测保证",
      "heading": "没有密钥？使用你自己的 AI 工具",
      "headingRecommended": "使用你自己的 AI 工具——无需密钥",
      "promptVersion": "提示词 {version}",
      "recommended": "推荐",
      "schemaVersion": "架构 {version}",
      "subtitle": "复制粘贴往返——没有任何内容离开这台机器。"
    },
    "configure": {
      "heading": "配置 {provider}"
    },
    "field": {
      "baseUrl": "基础 URL",
      "baseUrlHelper": "提供 /chat/completions 的端点根地址。",
      "baseUrlOptional": "除非 Ollama 运行在其他主机上，否则保持不变。",
      "key": "API 密钥",
      "keyMask": "sk-…{last4}",
      "keyOptional": "可选——某些端点无需密钥。",
      "keyReplace": "替换密钥",
      "keyStored": "已加密存储。替换它以使用其他密钥。",
      "keyWriteOnly": "仅写入：保存后将不再显示。",
      "model": "模型",
      "modelFreeText": "输入你的端点所提供的确切模型 ID。",
      "modelLive": "已从提供方实时加载。",
      "modelLoading": "加载中…",
      "modelPlaceholder": "选择一个模型…",
      "modelStatic": "一份经过验证的列表；保存后输入自定义 ID 可刷新它。",
      "noKeyBody": "Ollama 在本地运行，因此没有任何内容离开这台机器。",
      "noKeyRemoteBody": "这是 Ollama 云端模型：Ollama 在自己的服务器上运行它，因此交给模型的内容会离开这台机器。",
      "noKeyTitle": "无需 API 密钥"
    },
    "history": {
      "byo": "BYO",
      "colChunks": "分块",
      "colDate": "日期",
      "colSource": "来源",
      "colStatus": "状态",
      "connection": "连接",
      "directPath": "直连",
      "empty": "暂无增强运行。在连接向导中增强架构后，历史将显示在这里。",
      "errorBody": "刷新页面以重试。",
      "errorTitle": "无法加载运行",
      "heading": "运行历史",
      "noConnections": "请先连接数据库——增强运行按连接记录。",
      "openReview": "打开 {date} 的运行审阅",
      "subtitle": "过往的增强运行。打开其中一个以审阅其建议。",
      "tableLabel": "增强运行"
    },
    "provider": {
      "active": "使用中",
      "anthropic": {
        "desc": "通过 Anthropic API 使用 Claude 模型。",
        "label": "Anthropic"
      },
      "heading": "AI 提供方",
      "networkDisabledBody": "此 Adminium 配置为无出站网络访问，无法连接服务商 API。请使用下方的复制粘贴往返方式——无需密钥，也无需联网。",
      "networkDisabledTitle": "此安装已关闭直连 AI 服务商",
      "ollama": {
        "desc": "通过你自己的 Ollama 运行的模型 — 无需密钥。",
        "label": "Ollama（本地）"
      },
      "openai": {
        "desc": "通过 OpenAI API 使用 GPT 模型。",
        "label": "OpenAI"
      },
      "openaiCompatible": {
        "desc": "任何使用 OpenAI 协议的端点——Groq、Together、vLLM、LM Studio。",
        "label": "兼容 OpenAI"
      },
      "requiresNetwork": "需要联网和 API 密钥",
      "subtitle": "选择 Adminium 如何访问模型来增强你的架构。密钥将加密存储且不再显示。"
    },
    "runStatus": {
      "applied": "已应用",
      "awaitingResponse": "等待响应",
      "discarded": "已丢弃",
      "draft": "草稿",
      "failed": "失败",
      "partiallyApplied": "部分应用",
      "running": "运行中",
      "validated": "已验证"
    },
    "save": "保存提供方",
    "saveFailed": "无法保存 AI 提供方。请重试。",
    "saved": "AI 提供方已保存",
    "subtitle": "连接一个模型，让 Adminium 建议标签、分组、关系等——在应用之前始终以差异形式审阅。",
    "test": "测试连接",
    "testError": "测试失败",
    "testErrorBody": "无法连接到提供方。请检查密钥和基础 URL。",
    "testHintDirty": "测试前请先保存更改。",
    "testOk": "已连接到 {model}，用时 {latency} 毫秒",
    "testUnknownModel": "提供方",
    "testing": "正在连接提供方…",
    "title": "AI 增强",
    "designer": {
      "title": "Adminium Designer",
      "lead": "让拥有权限的人描述一个应用，由模型把它写入此项目：数据表、页面、界面，以及每次经过同意后的服务器代码。每一轮都会记入审计日志。",
      "local": "Adminium Designer 正在这台电脑上运行（adminium design）。",
      "switch": "在此服务器上使用 Adminium Designer",
      "switchLine": "它构建的内容会像其他应用一样提供给你的员工：由模型编写的界面在他们的浏览器中运行，权限以其角色为准。",
      "notAllowed": "服务器的运维者尚未允许。需要在服务器环境中设置 ADMINIUM_DESIGNER=live。",
      "noProject": "Designer 把应用构建到项目文件夹中，而此服务器没有项目文件夹。",
      "diskNotKept": "已被关闭：重启后项目文件夹没有恢复，Designer 在这里构建的内容会丢失。请把文件夹放在会保留的磁盘上。",
      "noBundler": "项目中没有 esbuild，Designer 需要它来构建界面。请在项目中安装：npm install --save-dev esbuild",
      "notWritable": "无法写入项目文件夹。",
      "password": "输入你的密码以开启",
      "switchOn": "开启",
      "open": "打开 Designer",
      "failed": "无法更改此开关。"
    },
    "assistantTest": {
      "button": "用此模型测试 {name}",
      "running": "正在让模型使用 {name} 的一个工具…",
      "ok": "此模型可以运行 {name}。{rounds, plural, other {# 轮}}，{latency} 毫秒。",
      "format": "此模型能回答，但不是 {name} 需要的方式。请换一个模型。",
      "noTool": "此模型没有使用给它的工具就回答了。{name} 会靠猜，而不是读取你的数据。请换一个模型。",
      "wrongValue": "此模型用了工具，却报告了别的内容。请换一个模型。",
      "provider": "模型没有回答：{message}",
      "error": "测试无法运行。请重试。",
      "unreachable": "模型的地址没有任何响应。请确认它正在运行。（{message}）",
      "noModel": "模型不存在：提供方没有它。请选择其他模型。（{message}）"
    },
    "allowance": {
      "title": "每日额度",
      "subtitle": "每个人一天可以使用多少 {name}。",
      "field": "每人每天可用的令牌数",
      "hint": "0 表示不限。一天按 UTC 计算，所以对所有人在同一时刻重新开始：你当地时间 {time}。",
      "save": "保存",
      "saved": "额度已保存",
      "saveFailed": "无法保存额度。请重试。",
      "today": "今天",
      "person": "人员",
      "questions": "提问",
      "tokens": "令牌",
      "empty": "今天还没有人使用 {name}。",
      "atLimit": "已达上限",
      "roles": "可以使用 {name} 的角色",
      "rolesHint": "在每个角色的权限中设置。",
      "rolesNone": "只有超级管理员可以使用 {name}。"
    },
    "abilities": {
      "title": "{name} 可以做什么",
      "onlyRead": "{name} 只能读取。",
      "can": "{name} 可以{list}。",
      "cannot": "不能{list}。",
      "verb": {
        "read": "读取",
        "create": "创建",
        "change": "更改",
        "send": "发送",
        "delete": "删除"
      },
      "create": "创建",
      "createWhat": "添加一行，或保存新的模板、报表或规则。每一项都由您确认。",
      "change": "更改",
      "changeWhat": "编辑一行或已保存的文档。每一项都由您确认。",
      "send": "发送",
      "sendWhat": "将现有的电子邮件模板发送给此服务器上的人员。每一次都由您确认。",
      "delete": "删除",
      "deleteWhat": "移除一行或一个文档。每一项都由您确认。",
      "rows": "一次确认的行数",
      "rowsHint": "1 到 {max}",
      "staffAddresses": "在您应用的员工地址上",
      "staffAddressesWhat": "在应用自己的员工界面上显示 {name} 的按钮，仅对角色可以使用 {name} 的人显示。客户端永远不会有。",
      "save": "保存",
      "saveFailed": "无法保存。请重试。",
      "never": "{name} 绝不会更改权限、人员、连接、数据库结构或这些设置。"
    },
    "voice": {
      "title": "语音",
      "speak": "对 {name} 说话",
      "speakProvider": "一个人说的话会发送给您的 AI 提供商进行记录。不会保留任何内容。",
      "speakBrowser": "您的 AI 提供商不记录语音，因此在可行时由每个人自己的浏览器来记录。不会保留任何内容。",
      "minutes": "每人每天可口述的分钟数",
      "minutesHint": "0 表示不限",
      "save": "保存",
      "saveFailed": "无法保存。请重试。",
      "aloud": "{name} 朗读回复",
      "aloudWhat": "使用浏览器自带的语音。每个人自行开启。"
    },
    "pictures": {
      "saveFailed": "无法保存。请重试。",
      "perDay": "每人每天可生成的图片数",
      "perDayAll": "所有人每天合计可生成的图片数",
      "perTurn": "Designer 聊天每轮可生成的图片数",
      "title": "AI 生成的图片",
      "what": "Designer 生成的每张图片，都会向生成时所用密钥的账户计费。服务在 Designer 的图片对话框中选择。",
      "zero": "0 表示关闭图片生成",
      "save": "保存"
    }
  },
  "settingsHub": {
    "addOnsCard": {
      "body": "浏览、安装并连接插件——额外的区块、数据包和集成——或者自己上传一个。",
      "cta": "打开插件",
      "heading": "插件"
    },
    "aiCard": {
      "body": "配置 AI 提供方（或复制粘贴往返）来增强标签、分组和关系。",
      "cta": "打开 AI 设置",
      "heading": "AI 增强"
    },
    "apiCard": {
      "api": {
        "helper": "对外提供你的密钥所限定的端点。关闭后，所有密钥会立即失效；不会删除任何内容。",
        "label": "公开 API"
      },
      "docs": {
        "helper": "位于 /api-docs 的公开页面，向任何能访问此服务器的人列出你的有效密钥可调用的端点（包括员工级端点），以及它们的路径、方法和列名。页面不显示任何数据或密钥。",
        "label": "API 文档页面"
      },
      "failed": "开关未能切换，请重试。",
      "heading": "公开 API",
      "notRegistered": {
        "body": "请设置 ADMINIUM_PUBLIC_API_ORIGINS 并重启。在此之前，这些开关不会产生任何效果。",
        "title": "此服务器未启用"
      }
    },
    "danger": {
      "deleteCta": "删除连接",
      "deleteDesc": "删除该连接及其生成的页面。您的数据库不会被改动。此操作无法撤销。",
      "empty": "没有可删除的内容——还没有连接。",
      "heading": "危险区域",
      "subtitle": "不可逆的操作。"
    },
    "defaultsCard": {
      "body": "服务器级的主题、强调色、密度和语言设置位于全局默认值中。",
      "cta": "打开全局默认值",
      "heading": "外观与语言默认值"
    },
    "email": {
      "attachmentCap": {
        "error": "介于 {min, number} 到 {max, number} MB 之间。",
        "helper": "单封邮件可携带的附件总大小上限。",
        "label": "附件上限（MB）"
      },
      "from": {
        "error": "请输入电子邮件地址。",
        "helper": "可只填地址，或在地址前加显示名称。",
        "label": "发件人地址"
      },
      "heading": "电子邮件 (SMTP)",
      "host": {
        "error": "只能填写主机名或 IP 地址 — 不含协议、端口或凭据。",
        "label": "SMTP 主机"
      },
      "linkOrigin": {
        "error": "请输入类似 https://admin.example.com 的地址，不要包含路径。",
        "helper": "密码重置和邀请链接会打开此地址。如果留空，Adminium 会从下一位登录或保存更改的管理员处自动填写，但使用 localhost 时除外。",
        "label": "邮件链接中的地址",
        "operator": "此地址由服务器运营方设置。密码重置和邀请链接始终打开此地址。"
      },
      "pass": {
        "error": "该用户名需要密码。",
        "helper": "加密存储且不再显示。留空则保留当前密码。",
        "label": "密码"
      },
      "port": {
        "error": "介于 {min, number} 与 {max, number} 之间。",
        "label": "端口"
      },
      "remove": "移除邮件服务器",
      "review": {
        "password": "已替换",
        "removed": "已移除"
      },
      "secure": {
        "helper": "端口 465 请开启。关闭时以明文开始并通过 STARTTLS 升级，这正是端口 587 所期望的。",
        "label": "隐式 TLS"
      },
      "senders": {
        "add": "添加发件人",
        "address": "地址",
        "error": "请输入电子邮件地址。",
        "heading": "发件人",
        "helper": "邮件可使用的发件地址。SMTP 发件地址始终可用。",
        "implicit": "SMTP 发件地址",
        "name": "显示名称",
        "remove": "移除发件人",
        "review": "发件人"
      },
      "unconfigured": "尚未设置邮件服务器，因此 Adminium 无法发送密码重置、用户邀请或计划报告。",
      "user": {
        "helper": "若中继无需认证，请留空。",
        "label": "用户名"
      },
      "relay": {
        "title": "邮件通过运营方的邮件服务发送",
        "from": "发件地址",
        "fromLine": "{from}，回复将发送至 {replyTo}",
        "noRelay": "运营方尚未为此安装设置邮件服务，因此不会发送任何邮件。",
        "use": "今日用量",
        "useLine": "今日 {today, number} / {perDay, number} 封邮件 · 本小时 {hour, number} / {perHour, number} 封",
        "people": "今日已联系 {people, number} / {max, number} 人",
        "dayBar": "今日邮件",
        "hourBar": "本小时邮件",
        "limitDay": "已达到每日邮件上限。{count, plural, other {有 # 封邮件在等待，将于明天发出。}}",
        "limitDayOnly": "已达到每日邮件上限。",
        "limitHour": "已达到每小时邮件上限。{count, plural, other {有 # 封邮件在等待，将从 {time} 起发出。}}",
        "limitHourOnly": "已达到每小时邮件上限。",
        "limitPeople": "已达到今日 {max, number} 人的上限。发给新收件人的邮件将等到明天。",
        "limitBounces": "邮件发送已暂停至明天：今天有太多邮件被退回或被举报为垃圾邮件。",
        "waiting": "{count, plural, other {有 # 封邮件在等待，第一封将于 {time} 发出。}}",
        "open": "打开发件箱",
        "outboxTitle": "等待中的邮件",
        "outboxHelp": "在邮件上限允许时会自动发出。此处无法更改任何内容。",
        "to": "收件人",
        "subject": "主题",
        "queued": "加入队列",
        "goesOut": "发出时间",
        "empty": "没有等待中的邮件。",
        "failed": "无法加载等待中的邮件。",
        "close": "关闭",
        "operatorTitle": "目前邮件通过运营方的邮件服务发送",
        "operatorUseLine": "今日 {today, number} / {perDay, number} 封邮件",
        "operatorOwn": "密码重置、邀请和其他账户邮件不计入。在下方添加你自己的邮件服务器后，所有邮件都将通过它发送，且没有每日上限。"
      },
      "microsoft": {
        "title": "Microsoft 365 正在更改邮件的密码登录方式",
        "body": "此服务器使用密码登录 Microsoft 365 来发送邮件。Microsoft 计划在 2026 年 12 月底默认关闭这种方式，具体日期尚未公布。关闭后，Adminium 将无法发送邮件，包括密码重置邮件和收据。",
        "options": "您现在可以这样做：请 Microsoft 365 管理员暂时为此邮箱保持开启 SMTP AUTH，或在下方字段中改用其他邮件中继。Microsoft 表示将在 2027 年下半年公布最终移除日期。",
        "guide": "如何做好准备"
      }
    },
    "identity": {
      "appName": {
        "error": "请输入不超过 60 个字符的名称。",
        "helper": "显示在侧边栏、浏览器标题和邮件中。",
        "label": "应用名称"
      },
      "heading": "服务器标识",
      "logo": {
        "badType": "请选择 PNG、JPEG、WebP、GIF 或 SVG 图片。",
        "drop": "将图片拖放到此处",
        "helper": "支持 PNG、JPEG、WebP、GIF 或 SVG，最大 1 MB。将在所有位置替换内置标志。",
        "label": "标志",
        "remove": "移除",
        "removed": "标志已移除",
        "replace": "更换标志",
        "tooLarge": "该图片大于 1 MB。",
        "undo": "撤销",
        "upload": "上传标志",
        "uploaded": "标志已更新"
      },
      "showVersion": {
        "helper": "标志旁的版本号。关闭后将隐藏您运行的版本。",
        "label": "侧边栏中的版本"
      }
    },
    "pagesCard": {
      "body": "添加、编辑和删除页面，更改每个页面的内容，并重新排列侧边栏。",
      "cta": "管理页面",
      "heading": "页面"
    },
    "projectCard": {
      "body": "此服务器运行的项目文件夹：其钩子、操作和页面文件。",
      "cta": "打开项目",
      "heading": "项目"
    },
    "publicApiCard": {
      "body": "创建端点，以及允许调用它们的密钥。",
      "cta": "打开 API 密钥",
      "heading": "API 密钥"
    },
    "review": {
      "cancel": "取消",
      "change": "{before} → {after}",
      "close": "关闭",
      "confirm": "保存更改",
      "hidden": "隐藏",
      "off": "关",
      "on": "开",
      "shown": "显示",
      "subtitle": "保存前请确认您的更改。",
      "title": "保存服务器设置"
    },
    "save": "保存更改",
    "saveFailed": "无法保存服务器设置，请重试。",
    "saved": "服务器设置已更新",
    "security": {
      "allowSignup": {
        "desc": "任何人都可以创建账户——关闭后此服务器仅限邀请。",
        "label": "允许自助注册"
      },
      "heading": "安全",
      "passwordMin": {
        "error": "介于 {min, number} 到 {max, number} 个字符之间。",
        "label": "密码最小长度"
      },
      "require2fa": {
        "desc": "每位成员都必须启用双重验证才能登录。",
        "label": "强制双重验证",
        "note": "这是提示而非强制：未启用双重验证的成员会被引导去设置，之后也无法再关闭，但登录不会被阻止，API 密钥也不受影响。"
      },
      "sessionTtl": {
        "error": "介于 {min, number} 到 {max, number} 小时之间。",
        "label": "会话有效期（小时）"
      }
    },
    "storageCard": {
      "body": "选择上传的文件、导出文件和其他已存字节存放在哪里——本服务器、存储桶，或你自己的服务器。",
      "cta": "打开存储",
      "heading": "存储"
    },
    "subtitle": "此服务器的标识、安全与危险操作。",
    "superAdminOnly": "只有超级管理员才能更改服务器的标识和安全设置。",
    "superAdminOnlyTitle": "需要超级管理员",
    "title": "服务器设置",
    "translationsCard": {
      "body": "重写 Adminium 中的任何文案，决定用户可以选择哪些语言，并添加你自己的语言。",
      "cta": "打开翻译",
      "heading": "语言与翻译"
    },
    "listsCard": {
      "body": "一列所接受的答案——国家和地区、阶段、部门——命名一次，随处使用。",
      "cta": "打开列表",
      "heading": "列表"
    },
    "documentsCard": {
      "heading": "文档映射",
      "body": "指定发票、收据或对账单从哪个表生成、由什么触发，以及通过邮件发送给谁。",
      "cta": "打开文档映射"
    },
    "mapsCard": {
      "heading": "地图",
      "body": "是否显示地图、会询问哪些服务器，以及每台服务器会得知什么。",
      "cta": "打开地图设置"
    },
    "paymentsCard": {
      "heading": "付款",
      "body": "让客户支付应付款项：付款链接、付款页面、Stripe 和 PayPal，以及手动付款方式。",
      "cta": "打开付款"
    },
    "localDatabases": {
      "heading": "连接",
      "subtitle": "此安装读取和写入的数据库。",
      "label": "允许本服务器上的数据库",
      "help": "允许连接访问运行在本服务器上的数据库，例如 {example}。仅用于你在这里搭建的数据库。",
      "alwaysHere": "此服务器本来就能访问本机上的数据库，因此这个开关在这里不起作用。",
      "lockedHosts": "运营方只允许这些主机：",
      "lockedNone": "运营方不允许本服务器上的任何数据库。",
      "turnedOn": "由 {name} 于 {date} 开启",
      "password": "输入你的密码以开启",
      "switchOn": "开启",
      "wrongPassword": "这不是你的密码。",
      "lockedRefused": "服务器运营方已锁定此项。",
      "failed": "无法更改此开关，请重试。"
    }
  },
  "source": {
    "dsn": {
      "helper": "postgres://user:password@host:5432/database——mysql:// 和 sqlite: 也可用。",
      "incomplete": "请补全主机和数据库，例如 postgres://user@host:5432/db",
      "invalidScheme": "无法识别的协议——应为 postgres://、mysql://、mariadb:// 或 sqlite:",
      "label": "连接字符串",
      "quickFill": "快速填充："
    },
    "engine": {
      "label": "数据库引擎",
      "mysql": "MySQL / MariaDB",
      "postgres": "PostgreSQL",
      "sqlite": "SQLite"
    },
    "fields": {
      "database": "数据库",
      "host": "主机",
      "password": "密码",
      "port": "端口",
      "preview": "连接字符串预览：",
      "ssl": "SSL 模式",
      "user": "用户"
    },
    "file": {
      "columns": "列",
      "detectedAs": "检测到：{format}",
      "dropHint": "SQL DDL / pg_dump、Prisma、Drizzle、TypeORM、Sequelize、Rails schema.rb、Django 模型、Adminium JSON",
      "dropTitle": "将架构文件拖放到此处，或浏览选择",
      "errorTitle": "无法解析该文件",
      "moreWarnings": "另有 {count} 条警告——完整列表将在分析步骤中显示。",
      "parseFailed": "我们无法解析该文件。如果自动检测判断有误，请明确选择格式后重试。",
      "parsing": "正在读取上传的架构文件…",
      "pitch": "无需数据库连接——我们解析你的架构文件并构建相同的仪表板。",
      "requestFailed": "上传失败——请检查网络连接后重试。",
      "tables": "个表",
      "unsupported": "无法识别该格式——支持 SQL DDL、Prisma、Drizzle、TypeORM、Sequelize、Rails schema.rb、Django 模型和 Adminium JSON。请明确选择一种后重试。",
      "warnings": "警告"
    },
    "format": {
      "auto": "自动检测",
      "django": "Django models.py",
      "drizzle": "Drizzle ORM",
      "helper": "除非自动检测出错，否则保持自动检测即可。",
      "json": "Adminium JSON",
      "label": "架构格式",
      "prisma": "Prisma 架构",
      "rails": "Rails schema.rb",
      "sequelize": "Sequelize 模型",
      "sql": "SQL DDL / pg_dump",
      "typeorm": "TypeORM 实体"
    },
    "mode": {
      "dsn": "连接字符串",
      "fields": "逐项填写",
      "file": "架构文件"
    },
    "modeLabel": "来源输入方式",
    "name": "连接名称",
    "namePlaceholder": "生产环境 Postgres",
    "readOnlyRole": {
      "body": "设置期间 Adminium 只读取架构元数据——绝不读取你的数据行。建议使用仅具 SELECT 权限的专用用户；Adminium 自己的表存放在哪里，你可以在元数据存储步骤中决定。",
      "title": "使用只读角色"
    },
    "sqlite": {
      "file": "数据库文件路径",
      "helper": "SQLite 是文件而非服务器——请填写运行 Adminium 的机器上的绝对路径。"
    },
    "subtitle": "将 Adminium 指向一个数据库，我们会根据其架构生成管理仪表板。",
    "title": "连接你的数据库"
  },
  "storage": {
    "actionFailed": "操作未成功",
    "add": "添加存储目标",
    "availableOnDisk": "此磁盘上可用 {size}",
    "default": "默认",
    "defaultBlockedByDisabled": "已停用的存储目标不能作为默认。请先启用它。",
    "delete": {
      "blockedBody": "{name} 中仍有 {count, plural, other {# 个文件}}。请先把它们迁移到其他存储目标，然后再删除。",
      "blockedTitle": "此存储目标中仍有文件",
      "body": "Adminium 会忘记 {name} 及其凭据。其中存放的内容不会被改动——存储桶或服务器本身归你所有；若仍有文件记录在它名下，删除会被拒绝。",
      "confirm": "删除存储目标",
      "title": "删除此存储目标"
    },
    "deleteButton": "删除",
    "disable": "停用",
    "disabled": "已停用",
    "driver": {
      "local": "本机上的一个路径",
      "s3": "兼容 S3 的存储桶",
      "webdav": "WebDAV 服务器"
    },
    "edit": "编辑",
    "editor": {
      "createTitle": "添加存储目标",
      "editTitle": "编辑存储目标",
      "subtitle": "Adminium 代表你通过此存储目标读写；它是由你掌控的基础设施。"
    },
    "enable": "启用",
    "field": {
      "accessKeyId": "访问密钥 ID",
      "bucket": "存储桶",
      "driver": "种类",
      "driverLocked": "更改已存有文件的存储目标的种类，会让这些文件无法访问。",
      "endpoint": "端点",
      "endpointDerived": "使用 AWS 本身时请留空——端点由区域推导得出。",
      "name": "名称",
      "namePlaceholder": "上传存储桶",
      "password": "密码",
      "pathStyle": "路径式寻址",
      "pathStyleToggle": "把存储桶作为路径而非主机名来寻址",
      "prefix": "前缀",
      "prefixHelper": "存储目标内部的一个文件夹。同一个存储桶上仅此项不同的两个存储目标共用该桶，但不共用命名空间。",
      "preset": "服务商",
      "presetHelper": "自动填入端点、区域和寻址方式。服务商无从得知的账户信息会留空，由你自行填写。",
      "publicBaseUrl": "公开基础 URL",
      "publicBaseUrlHelper": "可选。这些对象在不经过 Adminium 时的可读地址——公开存储桶前面的 CDN。仅当某一列存放链接时才会用到。",
      "region": "区域",
      "root": "目录",
      "rootHelper": "此服务器可写入的绝对路径——挂载的卷或网络共享。不要填默认目录，它已经是列表中的第一项。",
      "secretAccessKey": "私有访问密钥",
      "secretKept": "已存储一个密钥。两个字段都留空则保留它；两个都填写则替换它。",
      "url": "集合 URL",
      "urlHelper": "Adminium 写入的集合，按你的服务器公布的地址填写。",
      "username": "用户名"
    },
    "fileCount": "{count, plural, other {# 个文件}}",
    "kind": {
      "archive": "归档的审计日志批次",
      "branding": "服务器标志",
      "export": "数据导出生成的文件",
      "import": "上传的 CSV 文件及其错误报告",
      "schema": "导入的架构文件",
      "upload": "随记录保存的文件"
    },
    "list": {
      "subtitle": "新文件会存入默认存储目标。已有文件会留在原处，直到你迁移它们。",
      "title": "存储目标"
    },
    "loadFailed": {
      "forbidden": "更改文件的存放位置需要“管理存储目标”权限。请联系管理员将该权限授予你的某个角色。",
      "title": "无法加载存储目标"
    },
    "localDisk": "此服务器的磁盘",
    "move": {
      "from": "从",
      "kinds": "限定为",
      "kindsHelp": "全都不勾选表示迁移所有种类。上传文件是大家附加的文件；其余都是 Adminium 自己生成的产物。",
      "open": "迁移文件…",
      "start": "开始迁移",
      "startedBody": "它以后台任务 {jobId} 运行，即使你离开此页面也会继续。下方的计数会随着文件到达而变化——刷新页面即可看到。",
      "startedTitle": "迁移已开始",
      "subtitle": "把一个存储目标中的每个文件复制到另一个存储目标，然后忘掉旧副本。整个过程中下载都不受影响。",
      "title": "迁移文件",
      "to": "到"
    },
    "preset": {
      "aws": "AWS S3",
      "b2": "Backblaze B2",
      "minio": "MinIO 或其他兼容 S3 的服务器",
      "r2": "Cloudflare R2",
      "spaces": "DigitalOcean Spaces",
      "tigris": "Tigris",
      "wasabi": "Wasabi"
    },
    "save": "保存存储目标",
    "secret": {
      "partialBody": "两个字段都填写以替换已存储的凭据，或都清空以保留它。只填其中一个就保存，会悄悄保留旧凭据。",
      "partialTitle": "只填一半算不上凭据"
    },
    "setDefault": "设为默认",
    "status": {
      "error": "无法访问",
      "ok": "可访问",
      "untested": "未测试"
    },
    "subtitle": "此实例存放上传的文件、导出文件以及其他已存字节的位置。",
    "test": {
      "button": "测试",
      "failed": "无法连通此存储目标",
      "ok": "已连通，用时 {ms} 毫秒",
      "unreachable": "无法执行测试"
    },
    "title": "存储",
    "usedBytes": "已用 {size}"
  },
  "tables": {
    "emptyBody": "此数据库还没有任何表。您仍然可以继续——创建表后，在此连接上使用“重新内省”即可将其导入。",
    "emptyFileBody": "此架构文件未定义任何表。请返回并上传其他文件，或直接继续。",
    "emptyFilter": "没有匹配筛选条件的表。",
    "emptyTitle": "未找到表",
    "highVolume": "高数据量",
    "highVolumeNote": "超过 100,000 行的表默认不勾选——运维类表很少适合放进仪表板。",
    "importNoCounts": "架构文件不包含行数——在连接实时数据库之前，该列显示 —。",
    "joinHidden": "{count} 个关联/系统表已预先隐藏——它们仍支撑多对多关系。",
    "listLabel": "可包含的表",
    "pii": "PII",
    "search": "筛选表…",
    "subtitle": "选择要包含的表。之后可随时更改。",
    "title": "选择数据表"
  },
  "test": {
    "errorTitle": "连接失败",
    "hint": {
      "auth": "身份验证失败——请检查 DSN 中的用户名和密码。",
      "hostUnreachable": "主机不可达——请检查主机名和端口，并确认数据库接受来自本机的连接（将我们的 IP 加入允许列表）。",
      "metaPlacement": "该数据源无法承载 Adminium 的元数据表——请改用单独的元数据库继续。",
      "permission": "该角色已连接，但缺少读取架构的权限——请为自省角色授予该架构的 USAGE 权限。",
      "timeout": "数据库未及时响应——请检查网络路径和负载后重试。",
      "tls": "TLS 协商失败——请尝试 sslmode=require，或上传服务器所需的 CA 证书。",
      "unknown": "连接失败——请核对 DSN 后重试。"
    },
    "log": {
      "connectFailed": "连接失败。",
      "connected": "已连接（{latency} 毫秒）· 只读自省",
      "connecting": "正在建立安全连接…",
      "detected": "检测到 {tables} 个表 · {columns} 列",
      "found": "共发现 {tables} 个表 · {columns} 列",
      "jobFailed": "自省失败。",
      "mapping": "正在映射列类型 → 输入组件",
      "moreWarnings": "另有 {count} 条解析器警告",
      "networkFailed": "请求失败——请检查网络连接后重试。",
      "parsingFile": "正在解析 {file}…",
      "piiDone": "PII 扫描完成——默认屏蔽 {count} 列",
      "piiDoneUnknown": "PII 扫描完成",
      "piiScan": "正在扫描 PII 列…",
      "readingFile": "正在读取上传的架构文件…",
      "readingSchema": "正在读取架构：public",
      "ready": "就绪",
      "relations": "正在检测关系…",
      "handoff": "已通过 Supabase 连接 · 只读取架构"
    },
    "logLabel": "自省日志",
    "retry": "重试",
    "subtitle": "正在自省表、列和关系。这需要几秒钟。",
    "title": "正在分析你的架构",
    "trust": "我们只读取你的架构和数据，不会做任何修改。"
  },
  "title": "Studio",
  "wizard": {
    "back": "返回",
    "bridgeAppliedBody": "由你的浏览器从 adminium.dev 直接交给本机——它从未被上传到任何服务器。请在下方核对后继续。",
    "bridgeAppliedTitle": "已收到连接字符串",
    "bridgeFailedBody": "它已被使用或已过期。请改为在下方粘贴你的连接字符串。",
    "bridgeFailedTitle": "无法使用这次交接",
    "continue": "继续",
    "persistFailed": "无法保存你的表选择——请重试。",
    "persistFailedTitle": "保存失败",
    "progress": "设置进度",
    "startOver": {
      "action": "重新开始",
      "body": "这里输入的所有内容都会被清除，向导将回到第一步。",
      "bodyCreated": "这里输入的所有内容都会被清除，向导将回到第一步。Adminium 已创建的连接不会被删除——它仍保留在“数据连接”中。",
      "confirm": "重新开始",
      "keep": "继续",
      "title": "重新开始此向导？"
    },
    "step": {
      "enrich": "丰富",
      "generate": "生成",
      "intent": "意图",
      "meta": "元数据存储",
      "source": "来源",
      "tables": "数据表",
      "test": "分析",
      "finish": "完成"
    },
    "title": "新建连接"
  },
  "lists": {
    "addValue": "添加值",
    "andMore": "另有 {count} 项",
    "builtin": "内置",
    "builtinCount": "{count} 个值",
    "builtinSubtitle": "Adminium 自带的列表。它在每台服务器上都相同，名称按各人自己的语言显示。",
    "cancel": "取消",
    "close": "关闭",
    "copiedFrom": "{key} 的副本",
    "copyTitle": "{name} 的副本",
    "create": "创建列表",
    "delete": "删除",
    "deleteBody": "列表会被删除。行中已保存的值保持原样——列表决定表单提供什么，而不是列里存着什么。",
    "deleteTitle": "删除 {name}？",
    "edit": "编辑",
    "editSubtitle": "使用该列表的列所接受的答案，按表单提供它们的顺序排列。",
    "editTitle": "编辑 {name}",
    "emptyBody": "列表就是一列所接受的一组答案。",
    "emptyTitle": "还没有列表",
    "errorUnknown": "操作未成功，请重试。",
    "inUseBody": "请先从 {columns} 中移除它。",
    "inUseNone": "请先从使用它的列中移除它。",
    "inUseTitle": "{name} 正被某一列使用",
    "issueBlank": "其中一个值为空。请填写或删除该行。",
    "issueDuplicate": "“{value}”在列表中出现了两次。",
    "issueEmpty": "列表至少需要一个值。",
    "issueName": "给列表起个名字。",
    "key": "键",
    "keyFixed": "规则以此名称引用该列表",
    "keyHelper": "规则和项目文件用来引用该列表的名称，之后无法更改。",
    "labelAt": "标签 {n}",
    "labelPlaceholder": "人们看到的文字",
    "makeCopy": "创建一个可编辑的副本",
    "moveDown": "将 {value} 下移",
    "moveUp": "将 {value} 上移",
    "name": "名称",
    "namePlaceholder": "部门",
    "new": "新建列表",
    "removeValue": "移除 {value}",
    "save": "保存更改",
    "storeLabel": "改为保存标签",
    "storeLabelHelp": "副本保存代码，例如 DE。“改为保存标签”保存它在这里的名称，例如“德国”——采用本服务器的语言，从现在起生效。",
    "subtitle": "一列所接受的答案：命名一次，随处使用。",
    "title": "列表",
    "valueAt": "值 {n}",
    "valueCount": "{count} 个值",
    "values": "值",
    "view": "查看"
  },
  "apiKeys": {
    "banner": {
      "bodyOnce": "请立即复制——之后将无法再次查看。适用范围：{summary}。",
      "bodyRevealable": "请立即复制——之后可在下方列表中再次显示。适用范围：{summary}。",
      "copied": "已复制",
      "copy": "复制",
      "titleNamed": "已创建 {name}"
    },
    "builder": {
      "auth": {
        "anon": "匿名",
        "authenticated": "已认证",
        "label": "认证要求",
        "service": "服务角色"
      },
      "cancel": "取消",
      "columns": {
        "all": "全部",
        "label": "公开的列",
        "none": "无"
      },
      "create": "创建端点",
      "delete": "删除端点",
      "deleteRefused": "{count, plural, other {仍有 # 个密钥在使用}}此端点：{names}。",
      "filters": {
        "add": "添加",
        "empty": "无过滤条件——来源中的每一行都可访问。",
        "label": "默认过滤条件",
        "remove": "移除过滤条件",
        "value": "值"
      },
      "footer": {
        "applyFirst": "请先应用或还原已编辑的定义。"
      },
      "methodUnsupported": "此来源无法支持 {method}：它没有主键。",
      "methods": "方法",
      "op": {
        "between": "介于",
        "eq": "等于",
        "gt": "大于",
        "gte": "至少",
        "ilike": "包含（不区分大小写）",
        "in": "在列表中",
        "is_null": "为空",
        "like": "包含",
        "lt": "小于",
        "lte": "至多",
        "neq": "不等于",
        "not_null": "不为空",
        "today": "是今天",
        "fromToday": "从今天起"
      },
      "paging": {
        "asc": "升序",
        "defaultLimit": "默认条数限制",
        "desc": "降序",
        "label": "分页与排序",
        "maxLimit": "最大条数限制",
        "orderBy": "排序依据"
      },
      "pane": {
        "apply": "应用到表单",
        "dirty": "已编辑——未应用",
        "format": "格式化",
        "label": "路由定义，JSON",
        "more": "{first}（另有 {n} 项）",
        "revert": "还原",
        "synced": "已与表单同步",
        "title": "路由定义"
      },
      "rate": {
        "hour": "小时",
        "label": "速率限制与响应",
        "minute": "分钟",
        "per": "每",
        "requests": "请求数",
        "second": "秒"
      },
      "refused": {
        "keys": "保存后将导致 {count, plural, other {# 个密钥}}失效：{names}。"
      },
      "route": "路由",
      "routePlaceholder": "customers",
      "routeRename": "调用方必须改用新路径。",
      "save": "保存更改",
      "shape": {
        "array": "纯数组",
        "label": "响应结构",
        "single": "单个对象",
        "wrapped": "包裹在 '{' data '}' 中"
      },
      "source": "来源表或视图",
      "subtitle": "以可视化方式配置——Adminium 会为你编写路由定义",
      "titleEdit": "编辑端点",
      "titleNew": "新建端点"
    },
    "connection": {
      "label": "连接"
    },
    "create": "创建密钥",
    "endpoints": {
      "col": {
        "auth": "认证",
        "methods": "方法",
        "rate": "速率限制",
        "route": "路由"
      },
      "custom": "自定义",
      "edit": "编辑端点",
      "explore": "浏览 API",
      "new": "新建端点",
      "subtitle": "根据你的架构生成。密钥的适用范围限定在这些端点内。",
      "title": "端点",
      "unavailable": "不可用"
    },
    "keys": {
      "col": {
        "access": "访问权限",
        "actions": "操作",
        "key": "密钥",
        "lastUsed": "上次使用",
        "name": "名称"
      },
      "count": "{n, plural, other {# 个密钥}}",
      "empty": "没有有效的密钥。创建一个即可开始。",
      "hide": "隐藏密钥",
      "kind": {
        "browser": "浏览器",
        "server": "服务器",
        "app": "手机应用"
      },
      "never": "从未",
      "reveal": "显示密钥",
      "revoke": "吊销",
      "revokeConfirm": {
        "body": "所有使用此密钥的地方都会立即失效。此操作无法撤消。",
        "confirm": "吊销密钥",
        "prompt": "输入“{name}”以确认",
        "title": "要吊销 {name} 吗？"
      },
      "revokeFailed": "无法吊销该密钥，它仍处于有效状态。",
      "title": "有效密钥",
      "untitled": "未命名密钥",
      "staffOnly": "仅限员工屏幕",
      "staffOnlyHint": "仅在拥有 {role} 角色的员工已登录的屏幕上响应。",
      "peak": "峰值 {reads}/{writes}",
      "peakHint": "在应用高峰期，此密钥每分钟最多读取 {reads} 次、写入 {writes} 次；每位访客获得其中的十二分之一。"
    },
    "method": {
      "BATCH": {
        "desc": "批量插入或 upsert，最多 500 行",
        "title": "批量"
      },
      "DELETE": {
        "desc": "按主键删除一行",
        "title": "删除"
      },
      "GET": {
        "desc": "列出多行并获取单条记录",
        "title": "读取"
      },
      "PATCH": {
        "desc": "按主键部分更新一行",
        "title": "更新"
      },
      "POST": {
        "desc": "插入新行",
        "title": "创建"
      },
      "PUT": {
        "desc": "按主键替换整行",
        "title": "替换"
      }
    },
    "note": {
      "notRegistered": "此服务器未启用公开 API。请设置 ADMINIUM_PUBLIC_API_ORIGINS 并重启——此后在这里创建的密钥即可使用。",
      "off": "公开 API 已关闭，因此目前所有密钥都无法使用。",
      "offLink": "打开服务器设置"
    },
    "quick": {
      "body": "在 Authorization 标头中携带密钥来认证请求。",
      "title": "快速开始"
    },
    "sheet": {
      "allMethods": "选择所有方法",
      "app": {
        "label": "应用",
        "none": "无"
      },
      "cancel": "取消",
      "clear": "清除",
      "close": "关闭",
      "count": "{permissions, plural, other {项权限}}，涉及 {endpoints, plural, other {# 个端点}}",
      "deselectAll": "全部取消选择",
      "edit": "编辑端点",
      "expires": {
        "d30": "30 天",
        "d90": "90 天",
        "label": "过期时间",
        "never": "永不过期"
      },
      "filter": "筛选端点",
      "focusMeta": "{source} · {rows} 行 · 条数限制 {limit}，排序 {order}",
      "focusMetaNoRows": "{source} · 条数限制 {limit}，排序 {order}",
      "footer": {
        "empty": "至少选择一个方法才能创建密钥。",
        "more": "另有 {n} 项",
        "refused": "暂时无法创建此密钥：{issue}",
        "summary": "此密钥将可以调用 {paths}"
      },
      "kind": {
        "browser": "浏览器",
        "label": "使用位置",
        "server": "服务器"
      },
      "layout": {
        "label": "布局",
        "list": "列表",
        "panes": "分栏"
      },
      "name": {
        "label": "密钥名称",
        "placeholder": "例如：订单同步 Worker"
      },
      "newEndpoint": "新建端点",
      "readOnly": "只读预设",
      "rowMeta": "{source} · {rows} 行",
      "rowMetaNoRows": "{source}",
      "selectAll": "全选",
      "selectAllShort": "全选",
      "submit": "创建密钥",
      "subtitle": "选择此密钥可以调用的端点和方法",
      "title": "创建 API 密钥",
      "toggleAll": "切换所有方法",
      "unsupported": "{count, plural, other {此路由未开放 {methods}。请编辑端点以启用。}}"
    },
    "stats": {
      "endpoints": "端点",
      "keys": "有效密钥",
      "requests": "请求数 · 24 小时"
    },
    "subtitle": "管理对服务器的程序化访问",
    "summary": "{endpoints, plural, other {# 个端点}} · {methods, plural, other {# 个方法}}",
    "title": "API 密钥与令牌"
  },
  "surfacePages": {
    "guest": {
      "title": "{app} 暂时无法使用。",
      "body": "请稍后再试。"
    },
    "staff": {
      "appOff": "{app} 目前已关闭。",
      "sideOff": "{app} 的员工界面已关闭。",
      "advice": "请让你的经理在 {app} → 设置 中开启。",
      "signOut": "退出登录",
      "noAccess": "此账户无法打开 {app}。",
      "noAccessAdvice": "请让你的主管为你分配可以打开 {app} 的角色。",
      "partsOff": "{app} 中目前没有为你开启的内容。",
      "partsOffAdvice": "你拥有的每个角色都属于 {app} 中已关闭的部分。请让你的主管开启该部分，或为你分配其他角色。"
    },
    "notFound": {
      "title": "找不到页面",
      "body": "此地址没有内容。请检查链接后重试。"
    },
    "moved": {
      "one": "{app} 已安装在 {database} 上。",
      "other": "{app} 已安装在其他数据库上。",
      "body": "此地址属于一个已被移除的副本。",
      "open": "在 {database} 上打开 {app}",
      "hidden": "{app} 已迁移。",
      "signIn": "此地址已迁移；登录后可查看迁移到了哪里。",
      "signInLink": "登录",
      "noCopy": "此地址已迁移到此账户无法打开的副本。",
      "guest": "此地址已迁移。"
    },
    "hidden": {
      "title": "此页面不可用。"
    }
  },
  "appSettings": {
    "notInstalled": "此应用未安装",
    "backToApps": "返回应用",
    "statusDisabled": "已停用",
    "statusUpdate": "有可用更新 · {version}",
    "statusActive": "正常运行",
    "version": "版本 {version} · 由 {publisher} 提供",
    "open": "打开应用",
    "upToDate": "已是最新",
    "update": "更新",
    "saveFailed": "更改未保存",
    "screens": "界面组",
    "sideStaff": "员工界面",
    "sideCustomer": "客户界面",
    "sideAppOff": "整个应用已关闭。",
    "staffOnHelp": "你的团队使用自己的账户在此登录。",
    "customerOnHelp": "客户使用这些页面。它们是公开的。",
    "staffOffHelp": "这些界面不再提供。没有删除任何内容。",
    "customerOffHelp": "客户会看到“暂不可用”。没有删除任何内容。",
    "sideSwitch": "{side}，开启或关闭",
    "on": "开启",
    "off": "关闭",
    "whereItLives": "所在位置",
    "ownAddress": "使用独立地址",
    "insideDashboard": "在仪表板内",
    "copyAddress": "复制地址",
    "copied": "已复制",
    "copy": "复制",
    "addDomain": "添加域名",
    "preview": "预览",
    "domainField": "域名",
    "addDomainSave": "添加",
    "data": "数据",
    "noTables": "此应用不使用任何数据表。",
    "rows": "{count, plural, other {# 行}}",
    "activity": {
      "staged": "由 {actor} 上传",
      "installed": "由 {actor} 安装",
      "updated": "由 {actor} 更新",
      "disabled": "由 {actor} 关闭",
      "enabled": "由 {actor} 开启",
      "settings": "由 {actor} 更改设置",
      "domains": "由 {actor} 更改域名",
      "instances": "由 {actor} 更改实例",
      "renamed": "由 {actor} 重命名数据表",
      "title": "动态",
      "none": "暂无。",
      "sampleAdded": "由 {actor} 添加示例数据",
      "sampleRemoved": "由 {actor} 删除示例数据",
      "addOn": "{actor} 设置了 {name}",
      "addOnUnnamed": "{actor} 设置了一个扩展",
      "installFailed": "{actor} 的安装未完成",
      "updateFailed": "{actor} 的更新未完成",
      "other": "由 {actor} 更改"
    },
    "danger": "危险操作",
    "disabledNote": "应用已关闭。启用后将完全恢复原样。",
    "disableNote": "在所有地方隐藏此应用并停止其端点。不会删除任何内容。",
    "enable": "启用",
    "disable": "停用",
    "uninstallNote": "删除应用的文件和页面。保留数据表和数据。",
    "uninstall": "卸载",
    "disableTitle": "停用 {app}？",
    "close": "关闭",
    "nothingDeleted": "不会删除任何内容。",
    "enableBrings": "启用后将完全恢复原样。",
    "cancel": "取消",
    "disableLine1": "其菜单区域对所有人隐藏。",
    "disableLine2": "其界面和自有端点停止响应。",
    "disableLine3": "数据表、记录和设置保持不变。",
    "crumb": "应用",
    "sampleLedger": "Adminium 的示例记录清单",
    "customerApiOff": "这些页面可以打开，但无法读取或保存任何内容：公共 API 已关闭。请在 Studio › API 密钥中开启。",
    "customerNoAccess": "这些页面可以打开，但无法读取或保存任何内容：安装应用时未启用其公共访问。请更新应用并允许它。",
    "phone": "手机应用",
    "phoneLine": "此应用带有面向顾客的手机应用。Adminium 不向任何人提供它：它在手机上运行，并用专属密钥访问访客可以访问的内容。关闭顾客界面也会让它停止。",
    "phoneBuild": "为应用商店构建的手机应用需要这台服务器提供两样东西：手机能够访问到的服务器地址，以及该应用的“手机应用”密钥。",
    "phoneKeys": "打开 API 密钥"
  },
  "uninstall": {
    "files": "应用的文件",
    "pages": "{count, plural, other {# 个页面}}",
    "keys": "{count, plural, other {其 # 个浏览器密钥}}",
    "settings": "其设置",
    "instance": "它应用的外观和语言，恢复为原样",
    "instanceLocked": "它更改了整个服务器的外观和语言。恢复它们需要更改服务器设置的权限：请让拥有该权限的人卸载此应用。",
    "hosts": "{count, plural, other {其 # 个域名}}",
    "tables": "{count, plural, other {# 个数据表及其全部记录}}",
    "editedPages": "你编辑过的页面会作为普通页面保留",
    "audit": "其在审计日志中的记录",
    "title": "卸载 {app}？",
    "close": "关闭",
    "planFailed": "无法读取将被移除的内容",
    "removed": "移除",
    "kept": "保留",
    "roleCascade": "移除此角色会将其从 {members, plural, other {# 人}} 身上撤下，并删除绑定到它的 {keys, plural, other {# 个 API 密钥}}。这些密钥会立即失效。",
    "dropTitle": "同时删除其数据表和数据",
    "dropBody": "{count, plural, other {删除它创建的 # 个数据表及其全部记录。}}此操作无法撤销。",
    "typeKey": "输入应用的键 {key} 以确认。",
    "failed": "应用未被卸载",
    "cancel": "取消",
    "confirmDrop": "卸载并删除数据",
    "confirm": "卸载",
    "rules": "{count, plural, other {它的 # 条列规则}}",
    "sharedTables": "{app} 也在使用 {count, plural, other {# 个表}}，永不删除：{tables}",
    "sharedSample": "它在共享表中的示例行会保留。请先移除示例数据以将其删除。"
  },
  "sampleData": {
    "title": "示例数据",
    "add": "添加示例数据",
    "installNote": "在应用的数据表中加入一些示例记录，方便你试用。可以一键删除。",
    "installAddOns": "随它一起安装的附加组件也会加入自己的示例数据（如果有）。已经安装的附加组件保持原样：可以在“附加组件”下添加它的示例数据。",
    "remove": "删除示例数据",
    "keptNotice": "{count, plural, other {保留了 # 条示例记录：你自己的记录在使用它们，或你修改过它们。}}",
    "notLoaded": "未加载",
    "loadedCount": "已加载 · {count, plural, other {# 条记录}}",
    "loaded": "已加载 · {count, plural, other {# 条记录}} · {date}",
    "addSubtitle": "添加到 {connection}",
    "close": "关闭",
    "addBodyNoConnection": "在应用的数据表中加入一些示例记录。不会改动其他任何内容。",
    "addBody": "在应用的数据表中加入一些示例记录。{connection} 中的其他内容不会改动。",
    "images": "图片，添加到文件",
    "total": "合计",
    "records": "{count, plural, other {# 条记录}}",
    "none": "此应用没有附带示例数据",
    "adding": "正在添加示例数据",
    "addFailed": "示例数据未添加",
    "addFailedBody": "示例数据未添加。没有写入任何内容。",
    "cancel": "取消",
    "removeSubtitle": "{count, plural, other {{date} 添加的 # 条记录}}",
    "removeBody": "Adminium 记录了它添加的每一条记录，因此只会删除这些记录。",
    "planFailed": "无法读取将要删除的内容",
    "removes": "将删除",
    "kept": "将保留",
    "usedBy": "{count, plural, other {被你自己的 # 条记录使用}}",
    "keepChanged": "保留我修改过的记录",
    "changedList": "{count, plural, other {你编辑过的 # 条示例记录：{names}。}}",
    "removeFailed": "示例数据未删除",
    "removeConfirm": "删除",
    "banner": "示例数据已加载",
    "bannerRemove": "删除",
    "addOnAddBody": "在该扩展自己的表中添加几条示例记录。不会改动其他任何内容。",
    "addOnNone": "此扩展不附带示例数据"
  },
  "appPublicAccess": {
    "title": "公开访问",
    "intro": "该应用的客户界面需要：",
    "availability": "读取 {table} 的空闲或已满时段",
    "claim": "按 {fields} 查找自己的 {table}",
    "claimByLink": "通过发送给他们的链接查找自己的 {table}",
    "create": "添加到 {table}",
    "update": "更改 {table}",
    "read": "读取 {table}",
    "later": "将在以后的版本中提供",
    "allow": "允许此公开访问",
    "helper": "以后可以在 API 密钥页面中缩小范围。",
    "cannotGrant": "只有可以管理 API 密钥的人才能允许它，因此该应用将在没有它的情况下安装。",
    "opensWithoutStaff": "让任何持有链接的人无需员工登录即可打开 {key} 密钥读取的内容",
    "warning": {
      "apiOff": "公开 API 已关闭，在开启之前这些都不会响应。",
      "originSelf": "允许的来源不包括 “self”，因此该应用在此服务器上的页面无法调用它。",
      "timeZone": "此数据库未设置时区，而公开 API 需要时区来处理日期和时间。",
      "noEmail": "尚未设置电子邮件，因此不会向客人发送确认。",
      "noEmailSignIn": "尚未设置电子邮件，因此无法向任何人发送登录链接。",
      "noPublicAddress": "此应用没有公开地址，因此无法发送登录链接。请将域名映射到其客户界面，或设置服务器的公开地址。",
      "currency": "此数据库未设置货币，因此应用的金额在仪表盘上以美元显示，在其邮件中不带货币。请在 Studio › 连接 › 区域设置中设置。"
    },
    "createConfirmed": "添加到 {table}，并收到确认邮件",
    "phoneKey": "为该应用的手机应用提供一个专属密钥，用于访客本来就可以访问的内容。它只能在手机应用中使用，不能在网页中使用。"
  },
  "addOnNeeded": {
    "appDisabled": "已关闭——仍然需要它",
    "appInstalling": "安装尚未完成——仍然需要它",
    "close": "关闭",
    "confirm": {
      "switchOff": "仍然关闭",
      "uninstall": "仍然卸载"
    },
    "lead": {
      "feature": "{app} 的 {features} 将关闭。",
      "switchOff": "无法为 {app} 关闭 {addOn}。{app} 需要它。",
      "uninstall": "无法卸载 {addOn}。{count, plural, other {{apps} 需要它。}}"
    },
    "note": {
      "feature": "{apps} 的其余部分无需它也能运行。",
      "switchOff": "要关闭它，请先卸载 {app}。",
      "uninstall": "要卸载它，请先卸载 {apps}。"
    },
    "openApp": "打开 {app}",
    "subtitle": "v{version}",
    "subtitleNamed": "{addOn} · v{version}",
    "title": {
      "switchOff": "为 {app} 关闭",
      "switchOffAsk": "为 {app} 关闭？",
      "uninstall": "卸载 {addOn}",
      "uninstallAsk": "卸载 {addOn}？"
    },
    "useFeature": "{app}（用于：{features}）",
    "useRequired": "{app}（必需）",
    "useSuggested": "{app}（建议）",
    "usedBy": "使用者",
    "usedByLine": "使用者：{apps}"
  },
  "appAddOns": {
    "alsoUsedBy": "{apps} 也在使用",
    "block": {
      "download": "请先下载 {addOn}：它在附加组件目录中，尚未在此服务器上。",
      "noVersion": "{app} 需要 {addOn} {version}，但这里没有这样的版本。",
      "problem": "无法随 {app} 安装 {addOn}。原因见其所在行。",
      "tooOld": "{app} 需要 {addOn} {version}。",
      "unavailable": "{app} 需要 {addOn}，但这里无法获得。",
      "untick": "这里无法将 {addOn} 与 {app} 一起使用。取消勾选即可在不带它的情况下安装 {app}。"
    },
    "card": {
      "connect": "连接",
      "connected": "已将 {addOn} 连接到 {app}",
      "consentConnect": "它将连接到 {app}。",
      "featureOff": "{features} 已关闭：在安装并连接 {addOn} 之前，其页面不会出现在侧边栏中。",
      "install": "安装",
      "installed": "已安装 {addOn} 并连接到 {app}",
      "metaAbsent": "未安装 · v{version} · {source}",
      "metaInstalled": "已安装 · v{version} · {source}",
      "metaOld": "已安装 · v{version}",
      "metaUnavailable": "未安装 · {source}",
      "notConnected": "未连接到 {app}",
      "openSettings": "打开其设置"
    },
    "done": {
      "installed": "{count, plural, other {同时安装了：{names}。设置位于 {addOns} 中。}}",
      "updated": "{count, plural, other {同时更新了：{names}。设置位于 {addOns} 中。}}"
    },
    "download": "下载",
    "downloading": "正在下载… {pct}%",
    "grant": "{roles} 将能够更改其设置，这些设置由它服务的所有应用共享。",
    "howTo": "如何添加附加组件",
    "intro": "{count, plural, other {{app} 可配合以下附加组件使用。}}",
    "meta": "v{version} · {source}",
    "needsFloor": "{app} 需要 {version} 或更高版本",
    "needsRange": "{app} 需要 {range}",
    "orLater": "{version} 或更高版本",
    "pill": {
      "feature": "用于：{features}",
      "required": "必需",
      "suggested": "建议"
    },
    "plan": {
      "creates": "{count, plural, other {将在 {connection} 中创建 {count} 张表：{tables}}}"
    },
    "running": {
      "attach": "正在连接 {addOn}",
      "connected": "已连接",
      "install": "正在安装 {addOn}",
      "update": "正在更新 {addOn}"
    },
    "shared": "附加组件是共享的。你安装的其他应用也可以使用它们。",
    "source": {
      "bundled": "随 Adminium 附带",
      "catalog": "来自附加组件目录",
      "none": "此 Adminium 未附带，附加组件目录中也没有可用的版本",
      "off": "此 Adminium 未附带，且附加组件目录已关闭",
      "upload": "已上传到此 Adminium"
    },
    "status": {
      "attached": "已连接到 {app}",
      "downloadFirst": "从附加组件目录下载后即会安装",
      "tooOld": "已安装 v{installed}——{need}",
      "unavailable": "{addOn} 在此 Adminium 上不可用",
      "willConnect": "已安装 · v{version} · 将连接到 {app}",
      "willInstall": "将被安装",
      "wontConnect": "已安装 · v{version} · 不会连接"
    },
    "stopped": {
      "atAddOns": "安装所需的附加组件失败，因此之后的步骤均未运行。"
    },
    "title": "附加组件",
    "uninstall": {
      "kept": "{addOn} 将保持安装。如果没有其他内容使用它，可在“附加组件”中卸载。",
      "link": "它与 {addOn} 的连接"
    },
    "updateToo": "一并更新",
    "roleTables": {
      "summary": "{count, plural, other {{app} 的角色可访问它的 # 张表。查看它们读取和更改的内容。}}",
      "unchecked": "{addOn} 尚未安装在此服务器上，因此这里显示的是 {app} 请求的内容。附加组件可能允许的更少。",
      "everyColumn": "所有列",
      "reads": "读取 {columns}",
      "readsAll": "读取所有列",
      "changes": "更改 {columns}",
      "changesAll": "更改所有列",
      "adds": "添加行，填写 {columns}",
      "addsAll": "添加行，可填写任意列",
      "notOffered": "未授予：{addOn} 不与任何应用共享此表。",
      "keptBack": "未授予：{addOn} 将此表留给自己使用。",
      "unknown": "未授予：{addOn} 没有这样的表或列。",
      "allowsLess": "未授予：{addOn} 允许的更少。",
      "notGiven": "已请求但未授予：{what}",
      "wider": "此版本新增：{what}",
      "updateTitle": "角色可获得更多附加组件表的权限",
      "updateBody": "此版本让这些角色可以对属于附加组件的表做更多操作。更新即表示允许。",
      "action": {
        "read": "读取",
        "create": "添加行",
        "update": "更改行",
        "readPii": "查看个人信息",
        "delete": "删除行"
      },
      "keyShown": "读取时也会显示每行的键。指向其他行的链接只有在列出时才会显示。",
      "othersTitle": "应用的角色可获得附加组件表的更多权限",
      "othersBody": "该附加组件的新版本让这些角色可以对它的表做更多操作。继续即表示允许。",
      "appRoles": "{app} 的角色",
      "seesPii": "可查看所读内容中的个人信息",
      "removes": "删除行"
    }
  },
  "featurePage": {
    "ask": "管理应用的人员可以安装它。",
    "body": "{count, plural, other {此页面只能配合此应用在这里尚未拥有的附加组件使用，因此不在侧边栏中。附加组件安装并连接到应用后，它就会回来。}}",
    "open": "打开应用的设置",
    "title": "{page} 需要附加组件"
  },
  "appParts": {
    "title": "组成部分",
    "help": "关闭这家企业用不到的部分。已关闭的部分没有页面、规则和角色；其记录会保留。",
    "onePage": "1 个页面",
    "pages": "{n} 个页面",
    "oneRule": "1 条规则已开启",
    "rules": "{n} 条规则已开启",
    "roles": "角色：{roles}",
    "leftOut": "尚未设置。在“附加组件”中连接 {addOns} 后即会加入。",
    "waiting": "在“附加组件”中连接 {addOns} 之前保持关闭。",
    "always": "始终开启",
    "needs": "需要附加组件",
    "switch": "{part}，开启或关闭",
    "on": "开",
    "off": "关",
    "dialogClose": "关闭",
    "cancel": "取消",
    "onDialog": {
      "title": "开启“{part}”？",
      "back": "其页面、规则和角色会立即恢复，无需更新或重启。",
      "noCatchUp": "关闭期间发生的事情不会补做：其规则当时没有运行，现在也不会为错过的内容运行。",
      "confirm": "开启"
    },
    "offDialog": {
      "title": "关闭“{part}”？",
      "stops": "其页面会从菜单中移除，规则停止，角色在重新开启前不授予任何权限。",
      "stays": "其记录会保留。其他部分中读取这些记录的角色仍可读取。",
      "open": "其中目前未完成的：",
      "openRows": "{table} 中有 {n} 条未完成",
      "oneRule": "1 条已开启的规则将停止",
      "rules": "{n} 条已开启的规则将停止",
      "oneStranded": "将有 1 人没有任何已开启的内容",
      "stranded": "将有 {n} 人没有任何已开启的内容",
      "nothingOpen": "其中目前没有未完成的内容。",
      "confirm": "关闭"
    },
    "installHelp": "选择开始使用 {app} 的哪些部分。之后可在应用设置中随时开启或关闭任何一个。",
    "installTick": "开始时启用“{part}”",
    "installAlways": "始终开启",
    "installWaiting": "正在等待附加组件 {addOns}。",
    "installCount": "{count, plural, other {共 # 个部分。}}",
    "installCountFixed": "{count, plural, other {共 # 个部分。}}{fixed}{always, plural, other {始终包含在内。}}",
    "groupAddOn": "附加组件",
    "groupTicked": "已在“附加组件”中勾选：下面的部分随之加入。",
    "groupWaiting": "未在“附加组件”中勾选：下面的部分在等待它。请在那里勾选，或稍后连接后再加入。",
    "groupConnected": "已连接：下面的部分与它配合使用。",
    "groupNotConnected": "未连接：下面的部分在等待它。在“附加组件”中连接后即会加入。",
    "installStranded": "{roles}{count, plural, other {在这些部分下没有可打开的内容。}}",
    "willMake": "将创建",
    "willMakeCounts": "{tables, plural, other {# 个表}}、{roles, plural, other {# 个角色}}、{rules, plural, other {# 条规则}}"
  },
  "installMaps": {
    "title": "地图",
    "tick": "显示地图（使用 OpenFreeMap）",
    "note": "每个人的浏览器会从地图服务器获取地图图片。服务器只知道正在查看哪个区域，不会得知你的任何记录。这是此处所有应用共用的一个开关。",
    "tickHost": "显示地图（使用 {host}）"
  },
  "settingsMaps": {
    "title": "地图",
    "subtitle": "是否显示地图，以及会询问哪些服务器。",
    "saveFailed": "无法保存。请再试一次。",
    "loadFailed": "无法读取这些设置。请重新加载页面。",
    "reload": {
      "title": "地图已开启。重新加载后即可看到。",
      "body": "地图关闭时已打开的页面不能访问地图服务器。请在这里以及其他打开的标签页中重新加载。",
      "cta": "重新加载本页"
    },
    "maps": {
      "heading": "显示地图",
      "sees": "地图由屏幕上那部分世界的图片绘成。每位员工的浏览器从地图服务器获取这些图片，服务器会得知此人的网络地址和所查看的区域。记录、姓名或你的图钉位置绝不会发送给它。",
      "server": "地图服务器：{host}。由运行本服务器的人通过 ADMINIUM_MAP_SERVER 设定，不能在这里更改。",
      "serverNone": "地图服务器：无。",
      "off": "地图关闭时，原本显示地图的位置会显示同样地点的列表，不会询问任何外部服务器。",
      "whyDesktop": "桌面应用无需联网即可使用，不显示外部地图。原本显示地图的位置会显示列表。",
      "whyEnvOff": "运行本服务器的人已为它关闭地图（ADMINIUM_MAP_SERVER=off），所以这个开关不起作用。"
    },
    "routes": {
      "heading": "沿道路的路线",
      "sees": "开启时，本服务器会向路线服务器询问一条路线各站点之间的走法，并按顺序把站点位置发给它。它会得知本服务器的地址，但绝不会得知员工的地址、姓名或记录。",
      "server": "路线服务器：{host}。由运行本服务器的人通过 ADMINIUM_ROUTING_SERVER 设定。",
      "serverNone": "路线服务器：无。",
      "off": "关闭时，距离是在本服务器上算出的直线距离，并标为“约”。不会向外部询问任何内容。",
      "whyEnvOff": "运行本服务器的人已关闭路线服务器（ADMINIUM_ROUTING_SERVER=off，或用 ADMINIUM_NETWORK_FEATURES=off 关闭所有对外请求），所以这个开关不起作用。"
    }
  },
  "payments": {
    "service": {
      "connectsStripe": "连接到 Stripe",
      "connectsPaypal": "连接到 PayPal",
      "connectsSquare": "连接到 Square",
      "notLoaded": "此附加组件未加载，因此无法检查它的密钥。",
      "notLoadedBody": "支付服务只会从 Adminium 能够担保的软件包加载：随此版本附带的软件包，或从目录下载的软件包。",
      "paypalOnce": "PayPal 只出现一次：通过此卡片，而不是在 Stripe 页面上。",
      "fixAddressFirst": "请先修正上方的地址：在此之前，在线付款保持关闭。",
      "readersOnly": "用于柜台的读卡器。在此保存其密钥，然后在“读卡器”中以测试或正式模式配对每台读卡器。"
    },
    "reach": {
      "badge": {
        "networkOff": "离线工作",
        "thisComputer": "仅限本机",
        "notSet": "未设置",
        "private": "专用网络",
        "https": "需要 https",
        "proxy": "代理设置",
        "reachable": "可访问"
      },
      "problem": {
        "networkOff": "此服务器设置为不联网工作，因此无法接受在线付款。",
        "thisComputer": "此服务器只在这台电脑上运行。客户无法访问它。",
        "notSet": "此服务器还没有公网地址。",
        "private": "只有您自己网络中的人才能访问此地址。",
        "https": "付款页面需要 https。请先让此服务器通过 HTTPS 提供服务。",
        "proxy": "此服务器位于一个隐藏客户地址的代理之后。请打开 ADMINIUM_TRUST_PROXY。"
      },
      "fix": {
        "networkOff": "在服务器上设置 ADMINIUM_NETWORK_FEATURES=on，重启后再检查一次。",
        "thisComputer": "请在拥有公网 https 地址的服务器上运行 Adminium，然后在那里设置付款。",
        "notSet": "添加人们打开此服务器所用的地址。它就是“发件人”卡片中的“邮件链接中的地址”。",
        "private": "为此服务器设置一个公网 https 地址，并在“发件人”中把它设为“邮件链接中的地址”。",
        "https": "HTTPS 可用后，在“发件人”中把地址改为 https 地址。",
        "proxy": "在服务器上设置 ADMINIUM_TRUST_PROXY=on，重启后再检查一次。"
      },
      "heading": "客户能访问此服务器吗？",
      "ok": "客户可以访问此服务器。",
      "address": "此服务器的公网地址：",
      "change": "更改",
      "current": "当前值",
      "notSetValue": "未设置",
      "still": "这里仍可使用：手动付款方式、记录付款、刷卡终端记录。",
      "setAddress": "设置地址",
      "checkAgain": "重新检查",
      "portTitle": "该地址带有端口",
      "portBody": "PayPal 只会把 Webhook 发送到 443 端口。请使用不带端口的地址。",
      "fixLabel": "解决办法："
    },
    "step": {
      "paypal": {
        "testKey": "沙盒应用",
        "testWebhook": "沙盒 Webhook",
        "liveKey": "正式应用"
      },
      "path": "选择如何创建您的 Stripe 密钥",
      "testKey": "测试密钥",
      "testWebhook": "测试 Webhook",
      "testPayment": "发送测试付款",
      "liveKey": "正式密钥",
      "liveWebhook": "正式 Webhook",
      "livePayment": "第一笔正式付款已到账"
    },
    "field": {
      "testKey": "测试密钥",
      "liveKey": "正式密钥",
      "signingSecret": "签名密钥",
      "clientId": "客户端 ID",
      "secret": "密钥",
      "webhookId": "Webhook ID",
      "testKeyPrompt": "粘贴以 rk_test_ 开头的密钥",
      "liveKeyPrompt": "粘贴以 rk_live_ 开头的密钥",
      "signingSecretPrompt": "粘贴 Stripe 中该端点页面上的签名密钥。它以 whsec_ 开头。",
      "webhookIdPrompt": "PayPal 会在该 Webhook 的页面上显示它。Adminium 需要它来确认消息确实来自 PayPal。",
      "savedWhen": "保存于 {when}",
      "replace": "替换",
      "save": "保存",
      "checkAndSave": "检查并保存",
      "cancel": "取消",
      "notSet": "未设置",
      "saving": "正在保存…",
      "checking": "正在与 {provider} 核对…"
    },
    "refused": {
      "secretKey": "这是一个密钥 (sk_)。Stripe 要求插件不要使用它。请改为创建一个受限密钥。",
      "publishableKey": "这是一个可公开密钥 (pk_)。请改为粘贴受限密钥 (rk_)。",
      "webhookSecretInKey": "这是一个 Webhook 密钥 (whsec_)。它应填在下方的 Webhook 卡片中。",
      "keyInSecret": "这是密钥，不是签名密钥。请粘贴端点页面上以 whsec_ 开头的签名密钥。",
      "liveInTest": "这是正式密钥。此字段用于测试密钥。",
      "testInLive": "这是测试密钥。此字段用于正式密钥。",
      "notRestricted": "这不是受限密钥。受限密钥以 rk_test_ 或 rk_live_ 开头。",
      "notSigningSecret": "这不是签名密钥。签名密钥以 whsec_ 开头。",
      "hasSpaces": "您粘贴的内容中有空格或换行。请只粘贴一个值。",
      "empty": "请先粘贴一个值。",
      "networkOff": "此服务器设置为不联网工作，因此无法连接任何支付服务。",
      "desktop": "桌面应用只能手动记录付款：客户无法访问这台电脑。"
    },
    "error": {
      "unknown": "操作未成功。请重试。"
    },
    "copied": "已复制",
    "copy": "复制",
    "check": {
      "missing": "{provider} 表示此密钥缺少：{list}。请在 {provider} 中编辑该密钥，然后重新粘贴。",
      "ok": "{provider} 已接受此密钥。检查于 {when}。",
      "failed": "{provider} 无法检查此密钥。",
      "again": "检查",
      "liveInTest": "这个密钥用于正式付款，而此字段用于测试密钥。",
      "testInLive": "这个密钥用于测试付款，而此字段用于正式密钥。"
    },
    "webhook": {
      "noAddress": "此服务器需要先有公网地址。",
      "copyAddress": "复制 Webhook 地址",
      "events": "在 {provider} 中勾选这些事件",
      "copyEvent": "复制 {event}",
      "snapshot": "选择 Snapshot 负载。",
      "stripeListen": "stripe listen 打印出的密钥是另一个。",
      "arrived": "第一个事件于 {when} 到达，已核验。",
      "noLiveEvent": "还没有正式事件到达。",
      "nothing": "还没有任何内容到达此地址。如果您已创建端点，请检查您的代理是否放行。",
      "last": "最近一次事件 {when}，已校验。",
      "badLive": "过去一小时内收到 {count, plural, other {# 个事件}}，但签名不匹配。这是端点页面上用于正式模式的密钥吗？",
      "badTest": "过去一小时内收到 {count, plural, other {# 个事件}}，但签名不匹配。这是端点页面上用于测试模式的密钥吗？",
      "caught": "Adminium 在 {when} 发现了一笔没有任何 webhook 通知过的付款。webhook 没有到达此服务器。",
      "slowed": "本月 Adminium 会减少检查 {provider} 的次数：它已用掉 {provider} 允许读取次数的一半。",
      "moved": "webhook 地址已更改。请在 {provider} 更新：",
      "headingTestStripe": "测试 Webhook（Stripe 称之为 Webhook 端点）",
      "headingLiveStripe": "正式 Webhook（Stripe 称之为 Webhook 端点）",
      "headingTest": "测试 Webhook",
      "headingLive": "正式 Webhook",
      "headingSandbox": "沙盒 Webhook",
      "addressTest": "测试 Webhook 地址",
      "addressLive": "正式 Webhook 地址",
      "addressSandbox": "沙盒 Webhook 地址"
    },
    "mode": {
      "test": "测试",
      "live": "正式"
    },
    "access": {
      "sessionsWrite": "发起付款，并结束不再需要的付款",
      "sessionsRead": "查看付款的结果",
      "intentsRead": "查看已收取的金额",
      "refundsWrite": "办理退款（在 Stripe 中，此权限也允许更改扣款）",
      "eventsRead": "找回 Webhook 丢失的付款",
      "disputesRead": "显示争议",
      "methodsRead": "查看您开启了哪些付款方式",
      "accountRead": "显示该密钥属于哪个 Stripe 账户",
      "webhooksRead": "检查您的正式 Webhook",
      "heading": "密钥需要的权限",
      "note": "两种方式都只给密钥这些权限。其余全部保持为“无”。",
      "access": "权限",
      "why": "用途",
      "where": "在 Stripe 中的位置",
      "optional": "（可选）"
    },
    "path": {
      "app": {
        "step1": "安装 Node.js 22 或更高版本",
        "step2": "安装 Stripe CLI",
        "title": "使用您自己的 Stripe App（Stripe 推荐的方式）",
        "desc": "您只需用 Stripe 命令行工具把一个小应用上传到您自己的 Stripe 账户一次。它会创建一个权限与下方完全一致的密钥。",
        "download": "下载应用模板",
        "note": "在测试账户上传一次，在正式账户再上传一次。",
        "create": "运行 {command}，它提出的问题随便回答即可",
        "copy": "把下载的模板中的 {file} 复制到 {folder} 文件夹，替换其中原有的文件",
        "upload": "先运行 {first}，再运行 {second}",
        "install": "在 Stripe 控制台中安装该应用，打开 View API keys，复制以 {prefix} 开头的密钥"
      },
      "hand": {
        "step1": "在 Stripe 控制台中打开“开发者 → API 密钥”",
        "step2": "选择“创建受限密钥”",
        "step3": "将其命名为 Adminium",
        "step4": "按下方列表设置权限。其余全部保持为“无”。",
        "step5": "创建密钥并复制",
        "title": "在 Stripe 控制台中手动创建（无需终端）",
        "desc": "自己创建一个带有下方权限的受限密钥。Stripe 更推荐使用应用，但这样也可以。"
      }
    },
    "alarm": {
      "refused": "{provider} 拒绝了该密钥。它可能已被吊销，或应用已被卸载。",
      "permission": "{provider} 拒绝了该密钥：它缺少一项权限。",
      "paused": "在保存可用的密钥之前，付款已暂停。",
      "account": "{provider} 账户于 {when} 由 {from} 变为 {to}，操作人：{by}。",
      "bank": "银行转账的银行信息于 {when} 被更改，操作人：{by}。",
      "address": "您的付款地址于 {when} 由 {from} 变为 {to}，操作人：{by}。请在 Stripe 和 PayPal 更新 webhook 地址。",
      "heading": "收款去向已更改",
      "emailed": "所有管理付款的人都已收到邮件。",
      "gotIt": "知道了"
    },
    "stop": {
      "label": "停止新付款",
      "desc": "不会再开始新的付款。Adminium 会保留密钥，以完成等待中的付款并办理退款。",
      "confirmTitle": "停止新付款？",
      "confirmBody": "在您再次关闭此项之前，客户无法通过 {service} 发起付款。已在进行的付款仍会完成，退款也照常可用。",
      "cancel": "继续接受付款",
      "confirm": "停止新付款",
      "badge": "新付款已停止"
    },
    "close": "关闭",
    "checklist": {
      "heading": "设置清单",
      "progress": "已完成 {done}/{total} · 您的进度会被保留",
      "done": "已完成"
    },
    "title": "付款",
    "subtitle": "为发票和其他记录收款。钱会直接进入您自己的 Stripe 或 PayPal 账户；Adminium 从不经手。",
    "tab": {
      "setup": "设置",
      "ways": "付款方式",
      "payables": "可付款的内容",
      "page": "付款页面",
      "activity": "动态",
      "apps": "应用",
      "readers": "读卡器"
    },
    "loadFailed": "无法加载付款",
    "forbidden": "查看付款需要“设置付款”或“查看付款活动”权限。",
    "viewOnly": "您可以查看付款的设置，但不能更改。",
    "noServices": "尚未安装任何支付服务。请在“附加组件”中安装 Card payments 或 Wallet payments，然后在此设置。",
    "ways": {
      "anyCountry": "任何国家",
      "anyCurrency": "任何货币",
      "between": "{min} 至 {max}",
      "fromMin": "从 {min} 起",
      "upToMax": "最多 {max}",
      "onlyForLine": "仅限 {list}",
      "previewTitle": "客户看到的内容",
      "previewHelp": "选择一位客户来检查您的规则。",
      "country": "国家",
      "currency": "货币",
      "amount": "金额",
      "amountInvalid": "请输入金额，例如 120.00。",
      "previewChecking": "正在检查…",
      "previewNone": "{country} 的客户为一张发票支付 {amount} 时看到：没有可用的付款方式。",
      "previewSees": "{country} 的客户为一张发票支付 {amount} 时看到：{list}。",
      "rulesKickerHand": "规则 · 线下",
      "rulesKicker": "规则",
      "countries": "国家",
      "countriesHelp": "两个字母的代码，例如 DE。留空表示任何国家。",
      "removeChip": "移除 {item}",
      "addCountry": "添加国家",
      "currencies": "货币",
      "currenciesHelp": "三个字母的代码，例如 EUR。留空表示任何货币。",
      "addCurrency": "添加货币",
      "smallest": "最小金额",
      "none": "无",
      "largest": "最大金额",
      "onlyFor": "仅限",
      "onlyForHelp": "全部不勾选，即对每条可付款的记录都提供。",
      "countrySource": "国家从哪里来",
      "countrySourceNoShop": "客户的国家列。对没有国家的客户，请在“付款页面”标签中设置店铺所在国家。",
      "countrySourceShop": "客户的国家列；为空时使用店铺所在国家（{country}）。",
      "cancel": "取消",
      "saveRules": "保存规则",
      "bankTitle": "银行转账",
      "bankKicker": "设置 · 线下",
      "bankEach": "每种货币都有自己的账户。",
      "removeAccount": "移除 {currency} 账户",
      "holder": "账户持有人",
      "iban": "IBAN",
      "accountNumber": "账号",
      "accountNumberHelp": "仅在没有 IBAN 时填写。",
      "bic": "BIC",
      "sortCode": "分行代码（英国）",
      "bank": "银行",
      "bankShown": "以 {currency} 付款的客户会在付款页面看到这些信息。",
      "addAccount": "添加账户",
      "note": "告诉客户的话",
      "noteHelp": "例如：请以发票号码作为付款附言。",
      "bankIncomplete": "每个账户都需要持有人，以及 IBAN 或账号。",
      "saveBank": "保存银行信息",
      "on": "开",
      "off": "关",
      "tagHand": "线下",
      "followsCards": "它跟随银行卡：无法在单笔付款中单独去掉。请在 Stripe 控制台中关闭它。",
      "noAccounts": "还没有银行账户：客户看不到可以付款的账户。",
      "accounts": "{list} 的账户",
      "editDetails": "编辑信息",
      "editRulesOf": "编辑 {way} 的规则",
      "editRules": "编辑规则",
      "moveUp": "上移 {way}",
      "moveDown": "下移 {way}",
      "remove": "移除 {way}",
      "from": "来自 {provider}",
      "providerNote": "这些已在您的 {provider} 控制台中开启。对每位客户，最终由 {provider} 决定。",
      "addFromProvider": "添加 {provider} 已开启的付款方式",
      "noneFromProvider": "还没有列出来自 {provider} 的付款方式。",
      "onlyShape": "基于发票格式的发票",
      "onlyDocument": "在“发票”页面创建的发票",
      "emptyTitle": "还没有付款方式。",
      "emptyBody": "在“设置”中连接 Stripe 或 PayPal，或添加一种线下付款方式。",
      "byHand": "线下",
      "byHandNote": "客户在 Adminium 之外付款的方式。款项到账后由员工记录。",
      "noManual": "还没有线下付款方式。",
      "addHand": "添加线下付款方式",
      "choose": "请选择…",
      "add": "添加"
    },
    "loading": "正在加载…",
    "payables": {
      "issue": {
        "table": "无法让此表可付款：它是私有的、未包含在架构中，或已不存在。",
        "noColumn": "列 {column} 已不在表中。请另选一列。",
        "notMoney": "{column} 中的金额 Adminium 无法精确计算。请选择整数列或小数列。",
        "unit": "请说明 {column} 存的是整额还是分。",
        "decimals": "{column} 的小数位数少于该货币所需。请另选一列。",
        "currency": "此连接未设置货币。请选择货币列或一种固定货币，或在连接的区域设置中设置货币。",
        "unique": "请选择每笔付款都唯一的那一列。",
        "methodValues": "请说明每种付款方式在 {column} 中如何书写。",
        "statusChoice": "{column} 没有值列表。请选择带有自身值列表的状态列。",
        "statusWritable": "Adminium 不能设置 {column}：它是键、链接、由 Adminium 计算，或属于个人信息。",
        "statusValue": "{column} 中没有这个值。请从列表中选择一个。",
        "personal": "{column} 属于个人信息，永远不会在付款页面上显示。",
        "methodValueUnknown": "{column} 中没有这个值。请为每种付款方式从列表中选择一个。"
      },
      "may": {
        "read": "您需要读取 {table} 的权限才能设置它。",
        "update": "您需要编辑 {table} 的权限才能设置它。",
        "rowLimit": "您只能看到 {table} 的部分行，因此无法让它的每一行都可付款。",
        "create": "您需要在付款表中添加行的权限才能设置它。",
        "columnLimit": "您只能读取或修改 {table} 的部分列，因此无法设置它。"
      },
      "method": {
        "card": "银行卡和钱包",
        "bank": "银行扣款和转账",
        "other": "任何其他在线方式"
      },
      "chooseColumn": "选择一列",
      "step1": "应付多少",
      "step2": "付款记在哪里",
      "step3": "付款页面显示什么",
      "setUpTable": "设置一张表",
      "chooseTableTitle": "选择一张表",
      "connection": "连接",
      "chooseConnection": "选择一个连接",
      "table": "表",
      "chooseTable": "选择一张表",
      "amount": "金额",
      "unitQuestion": "12000 是“一万二千”还是“120.00”？",
      "wholeAmounts": "整额",
      "wholeHelp": "12000 就是一万二千。",
      "cents": "分",
      "centsHelp": "12000 就是一百二十。",
      "currency": "货币",
      "currencyConnection": "连接的货币",
      "currencyColumn": "来自某一列",
      "currencyFixed": "始终为一种货币",
      "currencyColumnLabel": "货币列",
      "currencyCode": "货币代码",
      "label": "客户认得的编号",
      "kept": "由 Adminium 保存付款",
      "keptHelp": "Adminium 将每笔付款记在对应的行上。您的表保持不变。",
      "own": "此表有自己的付款表",
      "ownHelp": "每笔付款都会作为一行写入您选择的表。",
      "paymentsTable": "付款表",
      "link": "指向记录的列",
      "date": "日期",
      "wayToPay": "付款方式",
      "methodValues": "每种付款方式的写法",
      "note": "备注",
      "voided": "作废标记",
      "unique": "每笔付款唯一",
      "uniqueHelp": "Adminium 用它来确保一笔付款不会被写入两次。",
      "ownUnit": "付款表的计数单位",
      "balance": "{table} 的余额列",
      "balanceNeeded": "自己保存付款的表需要指明余额列，否则已付款的记录看起来仍然欠款。",
      "optional": "可选",
      "statusPaid": "全额付清时，将状态设为",
      "statusColumn": "状态列",
      "statusPaidValue": "全额付清时的值",
      "statusRefunded": "全额退款时，将状态设为",
      "statusNoValues": "请为此列设置值列表（在表的结构中），才能将其用作状态。",
      "leaveAsIs": "保持不变",
      "pageFields": "允许在付款页面显示的列",
      "personal": "个人信息：永不显示",
      "amountShown": "金额和货币始终显示。",
      "email": "客户邮箱（用于发送付款链接）",
      "country": "客户国家",
      "countryHelp": "供“付款方式”中的规则使用。",
      "preview": "预览",
      "previewOf": "来自 {table} 的三行",
      "previewSummary": "{count, plural, other {# 个问题}}",
      "previewWaiting": "选择金额以查看三行。",
      "previewIncomplete": "完成上方的选择即可查看三行。",
      "becomes": "付清后，{column} 变为 {value}",
      "back": "返回",
      "stepOf": "第 {step} 步，共 3 步",
      "next": "下一步",
      "turnOn": "开启付款",
      "needsSaving": "需要重新设置",
      "on": "可付款",
      "paused": "已暂停",
      "intoOwn": "写入其自己的付款表",
      "keptShort": "由 Adminium 保存付款",
      "pauseLabel": "{table} 的付款",
      "stop": "停止",
      "stopTitle": "停止 {table} 的付款？",
      "stopBody": "它的行将无法再付款，已经发出的付款链接也会失效。已完成的付款仍会保留记录。",
      "keep": "保持可付款",
      "title": "可付款的内容",
      "intro": "客户可以通过付款链接为这些表中的一行付款。",
      "setUp": "设置一张表",
      "done": "{table} 现在可以付款了。",
      "empty": "还没有可付款的表。请设置一张，或安装一个基于发票格式的应用。",
      "canBePaid": "可付款",
      "actions": "操作",
      "ready": "就绪",
      "builtOn": "基于发票格式",
      "needsUpdate": "基于发票格式。在线付款需要更新该应用；线下付款可以使用。",
      "previewHidden": "只有可以设置此表的人才能看到这些行。",
      "fromApp": "来自 {app} · 在“应用”中开启和关闭"
    },
    "page": {
      "logoType": "徽标必须是 PNG、JPEG 或 WebP 图片。",
      "saved": "付款页面已保存",
      "title": "客户看到的内容",
      "intro": "每个付款页面上的名称、徽标和联系方式。",
      "shopName": "店铺名称",
      "shopNameNeeded": "付款页面需要一个名称。",
      "logo": "徽标",
      "noLogo": "还没有徽标",
      "logoUploaded": "徽标已上传",
      "upload": "上传徽标",
      "removeLogo": "移除徽标",
      "logoHelp": "PNG、JPEG 或 WebP。正方形效果最好。",
      "email": "联系邮箱",
      "emailInvalid": "请输入地址，例如 hello@example.com。",
      "phone": "联系电话",
      "country": "店铺所在国家",
      "countryHelp": "两个字母的代码，例如 DE。不知道客户所在国家时，“付款方式”中的规则会使用它。",
      "countryInvalid": "请输入两个字母的代码，例如 DE。",
      "lines": "在付款页面上显示发票明细",
      "providerBranding": "在 Stripe 页面上，客户还会看到您在 Stripe 控制台中设置的名称和徽标。",
      "logoPending": "徽标已上传。保存后才会在付款页面上使用。",
      "where": "客户在哪里付款",
      "whereStaff": "（您的员工地址）",
      "whereCustomer": "（您的客户地址）",
      "whereNote": "付款链接始终使用您在此处选择的地址。",
      "whereNone": "请先设置此服务器的公网地址：付款链接需要一个客户能访问的地址。",
      "previewTitle": "预览 · 发票",
      "previewFrame": "付款页面预览",
      "openPreview": "打开完整预览",
      "previewNote": "仅限员工。它使用模拟支付服务，不会转移任何资金。",
      "previewFailed": "无法打开完整预览。请重试。"
    },
    "way": {
      "card": "银行卡",
      "sepa": "SEPA 直接借记",
      "bankTransfer": "银行转账",
      "cashOnDelivery": "货到付款",
      "other": "其他线下付款方式",
      "acssDebit": "预授权借记（加拿大）",
      "stripeTransfer": "银行转账（Stripe）",
      "krCard": "韩国银行卡",
      "crypto": "加密货币"
    },
    "test": {
      "title": "发送测试付款",
      "intro": "在新标签页中为一张 {amount} 的模拟发票打开付款页面。",
      "send": "发送测试付款",
      "waitingStripe": "正在等待付款页面上的付款。请使用 Stripe 测试卡 {card}。",
      "waitingPaypal": "正在等待付款页面上的付款。测试付款需要沙盒买家账户的登录信息：请在 PayPal 开发者网站上前往 Testing tools → Sandbox accounts。",
      "again": "再次打开付款页面",
      "took": "{service} 收取了 {amount}（测试）",
      "webhook": "Webhook 已到达",
      "noWebhook": "没有收到 Webhook：付款是通过查询找到的",
      "wouldRecord": "将会记录的内容：一笔 {amount} 的付款。",
      "wouldRecordWith": "将会记录的内容：一笔 {amount} 的付款，{paidWith}。",
      "nothingWritten": "没有向您的表写入任何内容。",
      "noWay": "只有在“付款方式”中开启了一种方式后，客户才会看到此服务。",
      "openWays": "打开“付款方式”"
    },
    "activity": {
      "state": {
        "started": "已开始",
        "paid": "已付款",
        "waiting": "等待银行确认",
        "failed": "未成功",
        "expired": "已过期",
        "refunded": "已退款",
        "refundFailed": "退款失败",
        "disputed": "有争议"
      },
      "service": {
        "demo": "演示服务"
      },
      "way": {
        "card": "银行卡",
        "sepa": "SEPA 直接借记"
      },
      "noRecord": "已不存在的记录",
      "flag": {
        "notRecorded": "已在 {service} 付款，但未记录：{record} · {amount}。",
        "moreThanDue": "已付款，但超过当前应付金额：{service} 就 {record} 扣取了 {taken}。",
        "otherCurrency": "已付款，但币种不同：{service} 扣取了 {taken}，发票金额为 {asked}。",
        "otherCurrencyRecord": "已付款，但币种不同：{service} 扣取了 {taken}，{record} 要求 {asked}。",
        "amountDiffers": "已付款，但金额不符：{service} 扣取了 {taken}，发票金额为 {asked}。",
        "amountDiffersRecord": "已付款，但金额不符：{service} 扣取了 {taken}，{record} 要求 {asked}。",
        "refundedThereNoRecord": "已在 {service} 控制台中退款：{amount}。已记录。",
        "refundedThere": "已在 {service} 控制台中退款：{record} 的 {amount}。已记录。",
        "refundNotWritten": "已退款 {amount}，但暂时无法写入 {record}。系统会自动重试。",
        "refundRecordGone": "已退款 {amount}，但所退的付款已不在 {record} 中。未写入任何内容。",
        "refundPastPaid": "{record} 的退款现已超过已付金额。记录显示已付金额为已退款，不会更多。",
        "refundOtherCurrency": "已在 {service} 退款 {amount}，币种与 {record} 的付款币种不同。未写入记录。",
        "voided": "发票作废后才付款：{record} · {amount}。",
        "voidedRecord": "记录删除或作废后才付款：{record} · {amount}。",
        "modeMismatch": "未采信：{service} 对 {record} · {amount} 的回应来自另一种模式（测试或正式）。未记录任何内容。",
        "paidTwice": "重复付款：{record} · {amount} 的一笔付款到达时，另一笔付款正在处理中。两笔都已记录。",
        "waitingLong": "已等待银行确认 {days} 天：{record} · {amount}。",
        "waitingLongWay": "已等待银行确认 {days} 天：{record} · {amount}（{way}）。",
        "statusRefused": "已付款并记录，但 {record} 未变为已付款状态：{reason} 请在其应用中更改，或退款。",
        "recordChanged": "一笔已记录的付款发生了变化：{record} · {amount} 的记录已与之前不同。",
        "disputed": "有争议：{record} · {amount}。请在 {service} 控制台中答复。",
        "disputeLost": "争议败诉：{record} 的 {amount} 已退回客户。已记为退款。",
        "refundOwed": "待退款：{record} · {amount} 已取消，但退款没有自动开始。请退还，或标记为已检查。"
      },
      "why": {
        "alreadyPaid": "该发票已全额付清。",
        "alreadyPaidRecord": "该记录已全额付清。",
        "notTaken": "{service} 未说明扣取的金额。",
        "notSent": "该发票尚未发送。",
        "refused": "其数据表未接受这笔付款。"
      },
      "story": {
        "refundThere": "已在 {service} 控制台中退款：{amount}",
        "refundDispute": "争议败诉 — {amount} 已退回给客户",
        "refundStarted": "已开始退款 {amount}",
        "refunded": "{service} 显示：已退款",
        "refundFailed": "{service} 显示：退款失败",
        "refundApplied": "记录的余额已随之更新",
        "startedFor": "以 {amount} 开始",
        "started": "已开始",
        "onPayPage": "等待客户在 {service} 页面上完成付款",
        "waiting": "{service} 显示：等待银行确认",
        "failed": "{service} 显示：未成功",
        "nothingTaken": "未扣取任何款项",
        "expired": "{service} 付款在完成前已过期",
        "left": "客户离开了 {service} 页面",
        "abandoned": "付款页面从未被打开",
        "paidAmount": "{service} 显示：已付 {amount}",
        "paid": "{service} 显示：已付款",
        "recorded": "已记录",
        "notRecorded": "未记录：需要查看",
        "disputed": "持卡人发起了争议",
        "disputeAnswer": "请在 {service} 控制台中答复",
        "disputeClosed": "争议已结束。结果请在 {service} 控制台中查看。",
        "disputeWon": "争议已胜诉。",
        "disputeLost": "争议败诉：款项已退回客户。",
        "refundDisputeWon": "争议胜诉 — {amount} 已退回",
        "refundAuto": "免费取消后已自动退款：{amount}",
        "refundInApp": "已从应用自己的退款发起 {amount} 的退款"
      },
      "checkedBy": "由 {name} 核查",
      "someone": "某人",
      "checkedByNote": "由 {name} 核查 · {note}",
      "checkedByYou": "由您核查",
      "checkedByYouNote": "由您核查 · {note}",
      "markChecked": "标记为已核查",
      "toast": {
        "checked": "已标记为已核查",
        "copied": "已复制",
        "copyFailed": "无法复制。请选中文字后复制。",
        "downloaded": "已下载 {file}",
        "exportFailed": "无法导出。请重试。",
        "refundRequested": "已申请退款 {amount}。",
        "refundFailed": "退款 {amount} 失败：{reason}"
      },
      "cancel": "取消",
      "noteRequired": "备注（必填）",
      "note": "备注",
      "noteHelp": "此备注会保留在该行上，所有能查看动态的人都能看到。",
      "notePlaceholder": "您核查了什么？",
      "noteNeeded": "请写下您核查了什么。",
      "needsLook": "需要查看",
      "nothingNeedsLook": "没有需要查看的内容。",
      "silentNever": "尚未收到来自 {service} 的 webhook。Adminium 通过向 {service} 查询找到了一笔付款。",
      "silent": "已有 {hours, plural, other {#}} 小时未收到来自 {service} 的 webhook。Adminium 通过向 {service} 查询找到了一笔付款。",
      "openSetup": "打开设置",
      "loadFailed": "无法加载付款",
      "tryAgain": "重试",
      "refundOf": "退款",
      "id": {
        "attempt": "尝试 ID",
        "checkout": "{service} 结账 ID",
        "payment": "{service} 付款 ID",
        "refund": "{service} 退款 ID"
      },
      "payment": "付款",
      "close": "关闭",
      "col": {
        "way": "付款方式",
        "service": "服务",
        "record": "记录",
        "when": "时间",
        "what": "内容",
        "amount": "金额",
        "state": "状态",
        "mode": "测试或正式"
      },
      "whatHappened": "经过",
      "ids": "ID",
      "copyId": "复制{label}",
      "all": "全部动态",
      "allSub": "付款尝试、付款和退款",
      "filter": {
        "state": "状态",
        "allStates": "全部状态",
        "service": "服务",
        "allServices": "全部服务",
        "way": "付款方式",
        "allWays": "全部方式",
        "mode": "测试 / 正式",
        "allModes": "测试和正式",
        "from": "从",
        "to": "至"
      },
      "export": "导出 CSV",
      "loading": "正在加载付款",
      "noMatch": "没有符合这些筛选条件的付款。",
      "clearFilters": "清除筛选",
      "emptyTitle": "暂无付款。",
      "emptyBody": "客户付款后，会显示在这里。",
      "older": "加载更早的付款",
      "viewOnly": "您可以查看付款。如需操作，请联系管理付款的人员。",
      "countLabel": "{count, plural, other {# 项需要查看}}",
      "refundAmount": "退款 {amount}",
      "refund": "退款"
    },
    "live": {
      "ready": "正式密钥可用",
      "readyBody": "开启正式付款后，客户将进行真实付款，所有测试链接随即失效。",
      "on": "正式模式已开启",
      "firstPayment": "首笔正式付款已于 {when} 到达",
      "unproven": "正式模式已开启，但 webhook 尚未确认。",
      "unprovenBody": "在首个正式事件到达前，Adminium 会更频繁地查询 {provider}。",
      "turnOff": "关闭正式付款",
      "turnOn": "开启正式付款",
      "confirmTitle": "开启真实付款？",
      "confirmBody": "客户将通过 {provider} 支付真实款项。所有测试链接将失效，仍打开的测试付款页面将被关闭。"
    },
    "disconnect": {
      "title": "断开 {provider}？",
      "waiting": "{count, plural, other {# 笔付款}}仍在等待银行",
      "refundable": "{count, plural, other {# 笔付款}}仍可退款",
      "choice": "要做什么",
      "stop": "停止新付款",
      "stopBody": "不再开始新付款。Adminium 会保留密钥，以完成等待中的付款并办理退款。",
      "remove": "删除密钥",
      "removeBody": "从此服务器删除 {provider} 的密钥。之后 Adminium 将无法完成付款或办理退款。",
      "removeWaiting": "{count, plural, other {# 笔付款}}仍在等待银行。仍要删除密钥吗？这些付款需要手动处理。",
      "settle": "是的，删除密钥并手动处理这 {count, plural, other {# 笔付款}}",
      "roll": "在此删除密钥不会在 {provider} 作废它。为安全起见，请在 {provider} 的控制台中更换密钥。",
      "cancel": "取消",
      "typeName": "输入 {provider} 以确认"
    },
    "menu": {
      "check": "再次检查密钥",
      "disconnect": "断开…"
    },
    "clock": {
      "title": "此服务器的时钟与 {provider} 的时钟相差 {seconds} 秒。",
      "body": "请自动设置服务器时间（NTP）。超过五分钟，来自 {provider} 的付款消息将被拒绝。"
    },
    "menuLabel": "{service} 的更多操作",
    "apps": {
      "title": "可以收款的应用",
      "sub": "每个可以请客户付款的已安装应用。在你开启之前，付款保持关闭。",
      "line": "客户付款项目：{tables}",
      "needsUpdate": "更新该应用以重新收款。",
      "connectFirst": "请先连接一个支付服务",
      "canTake": "可以收款",
      "on": "开",
      "off": "关",
      "confirmTitle": "为 {app} 开启付款？",
      "confirmBody": "{app} 将通过你连接的支付服务请客户在线付款。你可以随时关闭。",
      "cancel": "取消",
      "switchOn": "开启",
      "toastOn": "{app} 的付款已开启。",
      "toastOff": "{app} 的付款已关闭。",
      "empty": "还没有已安装的应用收款。",
      "viewOnly": "你可以查看付款。请让管理付款的人来操作。",
      "tryAsCustomer": "以客户身份试用 {app}"
    },
    "publicPaused": {
      "title": "来自你的应用的付款已暂停，直到 {time}",
      "body": "一小时内有来自许多地址的卡被拒绝，看起来有人在测试被盗的卡。在此期间，你的应用会提供其他付款方式；你发送的付款链接仍然可用。",
      "resume": "立即恢复"
    },
    "rehearsal": {
      "title": "测试 · 演练开启至 {time}",
      "body": "你在应用中创建的订单是示例数据，并用测试付款支付。它们的电子邮件会发给你。“移除示例数据”会把它们全部删除。",
      "stop": "停止演练"
    },
    "readers": {
      "pairTitle": "配对读卡器",
      "service": "服务",
      "mode": "模式",
      "test": "测试",
      "live": "正式",
      "name": "名称",
      "namePh": "前台",
      "location": "位置",
      "enterCode": "输入读卡器显示的代码",
      "showCode": "在读卡器上输入此代码，然后按“完成”：{code}",
      "waiting": "读卡器尚未接受代码。",
      "next": "下一步",
      "done": "完成",
      "lastSeen": "上次在线 {when}",
      "online": "在线",
      "offline": "离线",
      "unpair": "取消配对",
      "viewOnly": "配对读卡器需要“设置付款”权限。",
      "title": "读卡器",
      "sub": "柜台上的读卡器。每台收银机在自己的设置中选择读卡器。",
      "pair": "配对读卡器",
      "empty": "尚未配对读卡器。"
    }
  },
  "appDocuments": {
    "waiting": {
      "title": "{count, plural, other {# 个文档正在等待附加组件更新}}",
      "item": "{document}：{addOn} 目前还不能生成它。{addOn} 更新后即会生成。"
    }
  },
  "privacy": {
    "erasedPerson": "已删除的人员",
    "notice": {
      "httpsOnly": "请使用以 https 开头的地址，例如 https://www.example.com/privacy。",
      "loadFailed": "无法加载隐私设置。请重试。",
      "saved": "已保存",
      "saveFailed": "隐私声明未保存。请重试。",
      "unset": "请填写这两项：表单、聊天和 Cookie 横幅上线后，它们会显示在其中。",
      "heading": "隐私声明",
      "name": "企业名称",
      "namePlaceholder": "你公司的法定名称",
      "url": "隐私声明地址",
      "help": "显示在每个表单、聊天和 Cookie 横幅中。",
      "save": "保存",
      "dpo": "数据隐私联系人（可选）",
      "dpoPlaceholder": "privacy@your-company.com",
      "dpoHelp": "人们就其信息写信联系的人，例如您的数据隐私负责人。会写在告知被找到的人其信息来源的邮件中。",
      "dpoError": "请使用一个邮箱地址，例如 privacy@example.com。",
      "peopleFoundHeading": "您的隐私声明还必须写明",
      "peopleFoundSources": "{addOn} 保留人们的工作信息。请说明信息来自何处：",
      "peopleFoundWebsite": "公司自己的网站",
      "peopleFoundRecipients": "以及谁会收到所搜索的内容：{hosts}"
    },
    "person": {
      "locked": "此服务器无法读取其地址密钥（其密钥已更改），因此无法查找或删除任何人。请联系运行此服务器的人。",
      "staffAddress": "此地址属于这里的一名员工。只有管理整个服务器隐私的人才能查找或删除它。",
      "copyOf": "{label}（其副本）",
      "inApp": "{label} — {app}",
      "kind": {
        "consent": "同意记录",
        "stopList": "禁止发送邮件名单",
        "campaignMail": "活动邮件",
        "campaignFailures": "发送失败的活动邮件",
        "documents": "文档",
        "invoices": "发票",
        "payments": "付款",
        "paymentEvents": "支付服务的消息",
        "automationRuns": "规则运行",
        "notifications": "发给员工的通知",
        "files": "其行上的文件",
        "appRows": "应用中的行",
        "answers": "表单回答",
        "invitations": "调查邀请",
        "answerFiles": "随表单回答发送的文件",
        "reviews": "评价"
      },
      "onList": "是",
      "rows": "{count, plural, other {# 行}}",
      "entries": "{count, plural, other {# 条}}",
      "group": {
        "gave": "他们提供给你的",
        "agreed": "他们同意或要求的",
        "held": "企业保留的有关他们的内容"
      },
      "notAddress": "这不是电子邮件地址。请输入类似 name@company.com 的地址。",
      "findFailed": "搜索未完成。请重试。",
      "downloadQueued": "正在生成下载。准备好后会显示在“下载”下。",
      "downloadFailed": "无法请求下载。请重试。",
      "q": "电子邮件地址",
      "find": "查找",
      "done": "已删除。已记入审计日志。",
      "filesFailed": "{count, plural, other {有 # 个文件无法从存储中删除。再次删除即可重试。}}",
      "none": "此地址没有任何内容。",
      "noneSub": "请检查拼写，或尝试此人使用过的其他地址。",
      "audit": "打开审计日志",
      "nameAt": "{name} · {company}",
      "openLabel": "打开{what}",
      "open": "打开",
      "download": "全部下载",
      "downloadSub": "包含 JSON 和 CSV 文件的 .zip。",
      "erase": "删除…",
      "answers": "{count, plural, other {# 条回答}}",
      "invitations": "{count, plural, other {# 份邀请}}",
      "files": "{count, plural, other {# 个文件}}",
      "chats": "{count, plural, other {# 个对话}}",
      "chatMessages": "{count, plural, other {# 条消息}}",
      "reviews": "{count, plural, other {# 条评价}}"
    },
    "erase": {
      "goes": {
        "people": "{label} 中的 {count, plural, other {# 行}}",
        "copy": "{label} 中的 {count, plural, other {# 份副本}}",
        "outbox": "{label} 中的 {count, plural, other {# 封邮件}}",
        "consent": "{count, plural, other {# 条同意记录}}",
        "campaignMail": "{count, plural, other {# 封活动邮件}}",
        "files": "{count, plural, other {# 个文件}}",
        "answers": "{label} 中的 {count, plural, other {# 条表单回答}}",
        "invitations": "{label} 中的 {count, plural, other {# 份调查邀请}}，保留但不含地址",
        "answerFiles": "{label} 中随表单回答发送的 {count, plural, other {# 个文件}}",
        "chats": "{label} 中的 {count, plural, other {# 个聊天对话}}，连同其消息",
        "foundPeople": "{label} 中关于其被找到之处的 {count, plural, other {# 条记录}}，以及告知其本人的邮件",
        "reviews": "{label} 中的 {count, plural, other {# 条评价}}，保留但不含姓名"
      },
      "stays": {
        "forGood": "永久保留。",
        "days": "{count, plural, other {保留 # 天。}}",
        "doNotEmail": "其地址会以代码形式保留在禁止发送邮件名单中，确保永不再向其发送邮件。",
        "lawHealth": "{label} 中的 {count, plural, other {# 行}}，因为卫生法规要求保留。",
        "lawContract": "{label} 中的 {count, plural, other {# 行}}，因为合同要求保留。",
        "lawSafety": "{label} 中的 {count, plural, other {# 行}}，因为安全法规要求保留。",
        "lawTax": "{label} 中的 {count, plural, other {# 行}}，因为税法要求保留。",
        "documents": "{count, plural, other {# 份文档，保持发送时的样子。}}",
        "invoices": "{count, plural, other {# 张发票，因为税法要求保留。}}",
        "payments": "{count, plural, other {# 条付款记录。}}",
        "paymentEvents": "{count, plural, other {# 条来自支付服务的消息。}}",
        "automationRuns": "{count, plural, other {规则历史中的 # 次规则运行。}}",
        "notifications": "{count, plural, other {# 条发给员工的通知。}}",
        "campaignFailures": "{count, plural, other {# 次失败的活动发送，与活动的发送日志一起保留。}}",
        "exports": "员工从表格导出的数据可能包含其内容，直到每个导出到期。"
      },
      "mismatch": "地址不一致。请重新输入。",
      "failed": "删除未完成。再次删除即可完成：已完成的部分保持完成。",
      "title": "删除有关此人的所有内容？",
      "cancel": "取消",
      "previewFailed": "无法确定删除会产生什么结果。请关闭后重试。",
      "loading": "正在确定将删除的内容…",
      "goesLabel": "将删除",
      "nothingGoes": "应用的表格和邮件中没有任何内容：只有“将保留”下列出的内容。",
      "staysLabel": "将保留",
      "leftLabel": "保持原样",
      "leftSub": "这些列无法清空，因此其中的内容会保留：",
      "leftRows": "{count, plural, other {# 行}}",
      "confirm": "输入地址以确认",
      "eraseForGood": "永久删除"
    },
    "title": "隐私与公开页面",
    "tab": {
      "notice": "隐私声明",
      "person": "某个人的数据",
      "keeping": "保留期限"
    },
    "keeping": {
      "consentHistory": "同意记录",
      "untilErased": "保留至此人被删除",
      "consentWhy": "保留，因为它证明了此人同意或要求过什么",
      "doNotEmail": "禁止发送邮件名单",
      "forGood": "永久保留",
      "doNotEmailWhy": "此人被删除后以代码形式保留，确保永不再向其发送邮件",
      "loadFailed": "无法加载保留期限。请重试。",
      "heading": "保留期限",
      "sub": "到期后，每一项都会被删除。",
      "what": "内容",
      "keptFor": "保留时长",
      "answers": "表单回答 — {addOn}",
      "answersMonths": "{count, plural, other {保留 # 个月}}",
      "answersUntilRemoved": "保留到有人删除为止",
      "answersWhy": "在 {addOn} 的设置中设定。较早的回答每晚删除。",
      "chatConversations": "聊天对话 — {addOn}",
      "chatMonths": "{count, plural, other {保留 # 个月}}",
      "chatUntilRemoved": "保留到有人删除为止",
      "chatWhy": "在 {addOn} 的设置中设定。较早的对话连同消息每晚删除。",
      "views": "浏览次数",
      "viewsWhy": "您的落地页和表单每天的浏览次数。较早的日期每晚删除。",
      "visits": "访客看过的页面",
      "visitsWhy": "在“按访客”模式下，单个访客看过的页面。较早的访问每晚删除，并随此人全部删除。",
      "viewsMonths": "{count, plural, other {# 个月}}",
      "viewsKeptFor": "保留时长：{what}",
      "viewsSave": "保存",
      "viewsSaved": "已保存",
      "viewsSaveFailed": "保留时长未保存。请重试。",
      "foundPeople": "找到的人 — {addOn}",
      "foundPeopleYears": "{count, plural, other {保留 # 年}}",
      "foundPeopleWhy": "在 {addOn} 的设置中设定，自找到之时或其最后一次来信时起算。到期前仍未被告知信息来源的人，届时会被删除。"
    },
    "downloads": {
      "processing": "正在生成…",
      "ready": "就绪",
      "failed": "失败",
      "expired": "已过期",
      "heading": "下载",
      "sub": "只有你能下载这些文件。每个文件到期后都会被删除。",
      "asked": "请求于 {when}",
      "until": "有效至 {when}",
      "getLabel": "下载 {when} 请求的文件",
      "get": "下载"
    },
    "hub": {
      "heading": "隐私与公开页面",
      "body": "你的隐私声明、某个人的数据，以及各类内容保留多久。",
      "cta": "打开隐私"
    },
    "websites": {
      "tab": "您的网站",
      "listHeading": "可以显示您的表单和聊天的网站",
      "addedBy": "由 {name} 添加 · {date}",
      "addedOn": "添加于 {date}",
      "remove": "移除",
      "removeLabel": "移除 {url}",
      "removed": "已移除 {url}",
      "removeFailed": "未能移除 {url}。请重试。",
      "none": "暂无。只有当某个网站在此列表中时，表单才会显示在该网站上。",
      "addLabel": "添加网站",
      "addHelp": "每行一个网站，以 https:// 开头。",
      "add": "添加",
      "added": "已添加",
      "addFailed": "未能添加这些网站。请重试。",
      "line": {
        "onePerLine": "每行一个网站，不要用 *",
        "https": "请使用 https://",
        "address": "不是网站地址",
        "path": "只要地址，不要路径",
        "self": "这是本服务器自己的地址",
        "listed": "已在列表中",
        "ok": "可以添加"
      },
      "tooMany": "列表最多容纳 {max} 个网站。请先移除一个。",
      "note": "列表中的网站可以在框架中显示您的表单和聊天，但永远无法访问您的数据。",
      "embedHeading": "放到您的网站上",
      "copy": "复制",
      "copied": "已复制",
      "copyLabel": "复制加载代码行",
      "embedLine": "然后在您想要的位置添加表单或聊天。每个表单的“分享”标签页中都有它自己的代码行。",
      "loadFailed": "未能加载网站。请重试。",
      "reach": {
        "heading": "访客能访问您的公开页面吗？",
        "checked": "检查于 {when}",
        "ok": "访客可以访问 {origin}",
        "badge": {
          "reachable": "可访问",
          "proxy": "代理设置",
          "noAddress": "没有地址"
        },
        "proxy": "本服务器位于一个隐藏访客地址的代理之后，因此表单的限制无法生效。请设置 {setting}。",
        "ask": "请让运行此服务器的人进行设置并重启。",
        "noAddress": "本服务器没有公开的 https 地址。表单、聊天和退订链接都需要它。",
        "address": "本服务器的公开地址：",
        "notSet": "（未设置）",
        "setIt": "去设置",
        "checkAgain": "重新检查",
        "loadFailed": "无法检查访客能否访问此服务器。请重试。"
      }
    },
    "reach": {
      "proxyUnchecked": "如果访客通过代理或负载均衡器访问此服务器，在服务器被设置为信任它之前，他们会看到“不可用”。你的托管服务商的指南会说明如何设置。"
    },
    "counting": {
      "tab": "访客统计",
      "loadFailed": "无法加载访客统计。请重试。",
      "heading": "如何统计访客",
      "sub": "在您的落地页和表单上。聊天不计入统计。",
      "offTitle": "关闭",
      "offDesc": "不统计任何内容。",
      "countsTitle": "仅统计次数",
      "countsDesc": "每个页面和每个步骤被查看的次数。无 Cookie，无横幅。这些是浏览次数，不是人数；已知的机器人不计入。",
      "visitorTitle": "按访客",
      "visitorDesc": "记住某位访客看过您的哪些页面，如果对方发送表单，就将其与对方关联。先用横幅询问；对方同意之前不保存任何内容。",
      "default": "默认",
      "needsNotice": "请先设置您的隐私声明：横幅会链接到它。",
      "setNotice": "设置隐私声明",
      "since": "统计开始于 {date}。",
      "offNow": "统计已关闭。已统计的内容会保留到期满为止。",
      "keptCounts": "保留：浏览次数 {counts, plural, other {# 个月}}。",
      "keptVisitor": "保留：浏览次数 {counts, plural, other {# 个月}}；单个访客看过的页面 {visits, plural, other {# 个月}}；随此人一并删除。",
      "bannerHeading": "横幅",
      "bannerSub": "在保存任何关于访客的信息之前，显示在您的落地页和表单页上。",
      "languageButton": "语言：{name}",
      "languages": "语言版本",
      "editingNow": "正在编辑",
      "ownWords": "您的文字",
      "defaultWords": "默认文字",
      "fieldTitle": "标题",
      "fieldMessage": "消息",
      "fieldYes": "“是”按钮",
      "fieldNo": "“否”按钮",
      "equal": "两个按钮外观相同，因此说“否”和说“是”一样容易。",
      "preview": "预览",
      "previewLabel": "横幅预览",
      "previewTag": "表单页",
      "privacyNotice": "隐私声明",
      "save": "保存",
      "saved": "已保存",
      "saveFailed": "无法保存。请重试。",
      "cancel": "取消",
      "downTitle": "停止按访客统计？",
      "downBody": "{count, plural, other {这将立即删除 # 位访客的页面记录。}}",
      "downConfirm": "删除并保存",
      "downDone": "{count, plural, other {已保存。已删除 # 位访客的页面记录。}}"
    },
    "sources": {
      "visits": "其看过的页面",
      "visitsCount": "{count, plural, other {# 次页面访问}}",
      "visitsGoes": "{count, plural, other {# 次页面访问}}"
    }
  },
  "marketingMail": {
    "bounce": {
      "other": "其他服务",
      "signingKey": "签名密钥",
      "signingKeyPaste": "粘贴来自 {service} 的签名密钥",
      "signingKeySaved": "签名密钥已保存。",
      "verificationKey": "验证密钥",
      "verificationKeyPaste": "粘贴来自 {service} 的验证密钥",
      "verificationKeySaved": "验证密钥已保存。",
      "topicArn": "主题 ARN",
      "topicArnPaste": "粘贴来自 {service} 的主题 ARN",
      "topicArnSaved": "主题 ARN 已保存。",
      "setOn": "设置于 {date}",
      "failed": "未保存，请重试。",
      "invalid": "未保存。请检查粘贴的内容后重试。",
      "replace": "替换",
      "copyThese": "将这些复制到 {service}",
      "user": "用户名",
      "copyUser": "复制用户名",
      "password": "密码",
      "copyPassword": "复制密码",
      "shownOnce": "仅此次显示。“替换”会生成新的并使这些失效。",
      "save": "保存",
      "title": "退信与垃圾邮件举报",
      "body": "当邮件被退回或被标记为垃圾邮件时，您的邮件服务会通知 Adminium，该地址会被加入“禁止发送邮件”名单。",
      "service": "您的邮件服务",
      "otherNote": "发送时被拒收的邮件仍会被记录。其他退信请手动加入“禁止发送邮件”名单。",
      "paste": "将此地址粘贴到 {service}",
      "noOrigin": "请先设置邮件链接中的地址：您的邮件服务需要它来访问本服务器。",
      "setOrigin": "设置地址",
      "copyAddress": "复制地址",
      "nothingYet": "尚未收到任何通知",
      "lastNotice": "最近一次通知：{ago}"
    },
    "copied": "已复制到剪贴板。",
    "dne": {
      "why": {
        "link": "通过链接退订",
        "spam": "被标记为垃圾邮件",
        "bounce": "退信",
        "hand": "手动添加",
        "relayUnsubscribe": "通过邮件服务退订",
        "oldMark": "在开始记录之前退订",
        "leadFinder": "通过 Lead finder 提出异议",
        "erased": "应要求删除"
      },
      "addedBy": "由 {name} 添加",
      "leadFinder": "Lead finder",
      "add": "添加地址",
      "title": "禁止发送邮件名单",
      "loadFailed": "无法加载名单，请重试。",
      "empty": "名单中还没有任何人。",
      "search": "搜索地址",
      "whyLabel": "原因",
      "whyAny": "原因：全部",
      "count": "{count, plural, other {# 条}}",
      "col": {
        "address": "地址",
        "why": "原因",
        "when": "时间",
        "from": "来源",
        "actions": "操作"
      },
      "noMatch": "没有匹配的条目。",
      "erased": "已删除的人——保留以确保永不再向其发送邮件",
      "remove": "移除",
      "more": "显示更多",
      "added": "{added, plural, other {已添加 # 个地址}}",
      "notAddresses": "不是地址，已忽略：{list}",
      "already": "{count, plural, other {# 个已在名单中}}",
      "removed": "{address} 已从名单中移除。",
      "addFailed": "地址未添加，请重试。",
      "addresses": "地址",
      "onePerLine": "每行一个地址",
      "removeFailed": "地址未移除，请重试。",
      "removeTitle": "从名单中移除？",
      "removeBody": "只有对方再次同意后，才会重新收到营销邮件。"
    },
    "close": "关闭",
    "cancel": "取消",
    "dkim": {
      "makeFailed": "无法生成密钥，请重试。",
      "checking": "正在 DNS 中检查 {domain}…",
      "checkAgain": "再次检查",
      "label": "签名营销邮件（DKIM）",
      "unusable": "此密钥在本服务器上已失效。请生成新密钥并发布其记录。",
      "make": "生成密钥",
      "copy": "复制 DNS 记录",
      "found": "已在 DNS 中找到",
      "notFound": "尚未找到——DNS 可能需要一小时"
    },
    "postal": {
      "label": "邮寄地址",
      "sub": "营销邮件必填。",
      "error": "最多 300 个字符。"
    },
    "replyTo": {
      "label": "营销邮件的回复发送至",
      "error": "请输入一个邮箱地址，例如 hello@example.com。"
    },
    "dns": {
      "unchecked": "无法查询 DNS",
      "asking": "正在查询 DNS…"
    },
    "heading": "营销邮件",
    "freeMail": "无法发送营销邮件：请使用您自己的域名。",
    "dmarc": {
      "label": "DMARC",
      "found": "已找到：",
      "notFound": "未找到",
      "howTo": "如何添加 DMARC 记录"
    },
    "sheet": {
      "titlePlain": "邮件设置",
      "refused": "您无法更改此表的邮件设置。",
      "loadFailed": "无法加载这些设置，请重试。",
      "saved": "邮件设置已保存。",
      "saveFailed": "设置未保存，请重试。",
      "title": "{table} 的邮件设置",
      "subtitle": "{table} — {app}",
      "canEmail": "可通过营销活动发送邮件",
      "emailColumn": "邮箱列",
      "nameColumn": "姓名列",
      "existingHeading": "现有客户",
      "existing": "现有客户无需勾选即可收到营销邮件",
      "existingBody": "在英国、欧盟和加拿大（购买后两年内），如果您在获取地址时以及在每封邮件中都提供了拒绝的方式，就可以就类似内容给自己的客户发邮件。并非所有地方都适用：",
      "guide": "查看指南",
      "customer": "谁算作客户",
      "tick": "我们获取地址时我已提供了拒绝的方式",
      "save": "保存"
    }
  },
  "email": {
    "log": {
      "col": {
        "address": "地址",
        "detail": "详情",
        "person": "人员",
        "state": "状态",
        "time": "时间"
      },
      "csv": "下载 CSV",
      "detail": {
        "afterSending": "发送之后",
        "otherService": "您的邮件服务",
        "reportedBy": "由 {service} 报告",
        "willRetry": "{reason} — 将再次尝试"
      },
      "empty": "没有处于此状态的人。",
      "filter": {
        "all": "全部",
        "bounced": "退信",
        "failed": "失败",
        "sent": "已发送",
        "skipped": "已跳过",
        "spam": "被标记为垃圾邮件",
        "unsubscribed": "已退订",
        "waiting": "等待中",
        "notSent": "未发送"
      },
      "filterLabel": "按状态筛选",
      "loadFailed": "无法加载发送记录。请重试。",
      "more": "显示更多",
      "runOf": "发送于 {when}",
      "search": "搜索人员或地址",
      "state": {
        "bounced": "退信",
        "failed": "失败",
        "sent": "已发送",
        "skippedAddressChanged": "已跳过 — 地址已更改",
        "skippedErased": "已跳过 — 应要求删除",
        "skippedList": "已跳过 — 禁止发送邮件名单",
        "skippedMailOff": "已跳过 — 已关闭营销活动邮件",
        "skippedNotAgreed": "已跳过 — 未同意",
        "skippedNotMarked": "已跳过 — 未提供拒绝方式",
        "skippedOutOfReach": "已跳过 — 已不在可及范围内",
        "skippedNotTold": "已跳过 — 找到的联系人，尚未告知",
        "skippedReserved": "已跳过 — 测试地址",
        "skippedReview": "已跳过 — 等待审核",
        "skippedSample": "已跳过 — 示例行",
        "spam": "被标记为垃圾邮件",
        "unsubscribed": "已退订",
        "waiting": "等待中",
        "notSent": "未发送 — 发送已停止"
      },
      "summary": {
        "bounced": "退信",
        "failed": "失败",
        "sent": "已发送",
        "skipped": "已跳过",
        "spam": "被标记为垃圾邮件",
        "unsubscribed": "已退订",
        "waiting": "等待中",
        "notSent": "未发送"
      },
      "tab": "发送记录",
      "tabEdit": "编辑",
      "tabs": "营销活动",
      "whichSend": "哪一次发送"
    },
    "send": {
      "allRows": "{table} 全部",
      "anHour": "每小时",
      "atMost": "最多",
      "breakdown": {
        "awaitingReview": "在开始留存记录之前被勾选 — 等待审核",
        "consent": "可以接收{purpose}邮件",
        "doNotEmail": "在禁止发送邮件名单上 — 已跳过",
        "existing": "现有客户",
        "noAddress": "没有地址 — 已跳过",
        "notAgreed": "未同意 — 已跳过",
        "notMarked": "从未获得拒绝方式的客户 — 已跳过",
        "reserved": "测试地址 — 已跳过",
        "sample": "示例行 — 已跳过",
        "title": "明细"
      },
      "clicks": "统计链接点击",
      "clicksHint": "每个链接都先经过此服务器，以便发送记录显示谁点击了。除非您开启，否则保持关闭。",
      "count": "{count, plural, other {# 位收件人}} · 已跳过 {skipped} 位",
      "estimate": "约 {hours, plural, other {# 小时}}，共 {count, plural, other {# 人}}。",
      "existing": "也包括未勾选的现有客户",
      "existingByOther": "在法律允许的情况下。{name} 于 {date} 为 {table} 开启了此项。",
      "existingByYou": "在法律允许的情况下。您于 {date} 为 {table} 开启了此项。",
      "existingSub": "在法律允许的情况下。",
      "fast": "以您的邮件服务器允许的最快速度",
      "fix": {
        "addAddress": "添加地址",
        "changeSender": "更换发件人",
        "checkAgain": "再次检查",
        "howToAdd": "如何添加",
        "makeKey": "生成密钥",
        "setAddress": "设置地址"
      },
      "footer": {
        "business": "您的企业",
        "locked": "添加到每封营销邮件中。您无法移除它们。",
        "noPostal": "您的通信地址（尚未设置：营销邮件需要它才能发出）",
        "newsletter": "退订{business}的新闻通讯"
      },
      "marketingLine": "这是营销邮件。每一份都带有退订链接，并且总会跳过禁止发送邮件名单。",
      "only": "仅限这些",
      "perHour": "每小时邮件数",
      "purpose": {
        "newsletter": "新闻通讯",
        "surveys": "调查"
      },
      "refusal": {
        "dnsUnchecked": "无法查询 {domain} 的 DNS，因此无法检查其 DMARC 记录。请稍后重试。",
        "freeMail": "{address} 无法发送营销邮件。请使用您自己域名下的地址。",
        "noDmarc": "{domain} 还没有 DMARC 记录，因此营销邮件暂时无法发出。",
        "noPostalAddress": "请先为发件人添加您的通信地址。许多国家的法律要求每封营销邮件都包含它。",
        "noPublicAddress": "此服务器没有公开地址，因此退订链接将无法使用。",
        "notAligned": "{domain} 的 DNS 中还没有您的签名密钥（DKIM），因此营销邮件暂时无法发出。",
        "yourDomain": "您的域名",
        "yourSender": "您的发件人"
      },
      "refused": {
        "cannotRead": "您已无法读取 {table}，因此无法向其发送。",
        "cannotSend": "您已不能再发送营销活动。",
        "existingOff": "{table} 未开启现有客户。",
        "hidden": "您的角色看不到 {table} 中的地址，因此无法向其发送。",
        "masked": "您看到的 {table} 中的地址是遮盖的，因此无法向其发送。",
        "notPeople": "无法通过营销活动向 {table} 发送邮件。",
        "viewGone": "该视图已不存在。请选择其他视图。",
        "viewHiddenColumn": "该视图按您的角色看不到的列进行筛选。请选择其他视图。",
        "viewSearch": "该视图包含搜索，因此会发给比它显示的更多的人。请选择其他视图。"
      },
      "review": {
        "back": "返回发送营销活动",
        "card": "有 {count, plural, other {# 人}}表示同意，但他们是在开始留存记录之前被勾选的。发送前要确认他们吗？",
        "confirm": "确认",
        "confirmed": "已确认",
        "count": "已确认 {confirmed} · 已排除 {left} · 待决定 {open}",
        "done": "完成",
        "failed": "并非所有回答都已保存。请重试。",
        "forbidden": "您无法更改 {table}，因此无法替其中的人作答。",
        "leaveOut": "排除",
        "leftOut": "已排除",
        "listLabel": "待审核的人",
        "loadFailed": "无法加载列表。请重试。",
        "more": "共 {total} 人中的前 {shown} 人：回答完这些后，其余的人会接着出现。",
        "open": "审核这 {count} 人",
        "ticked": "在开始留存记录之前被勾选",
        "tickedBy": "由 {name} 勾选",
        "tickedByOn": "由 {name} 勾选 · {date}",
        "tickedOn": "勾选于 {date}",
        "title": "审核这 {count} 人",
        "undo": "撤销"
      },
      "run": {
        "frozen": "您现在所做的更改将用于下一次发送，而不是这一次。",
        "keep": "继续发送",
        "of": "{done} / {total}",
        "pause": "暂停发送",
        "pauseFailed": "无法暂停发送。请重试。",
        "paused": "已暂停",
        "resume": "继续发送",
        "resumeFailed": "无法继续发送。请重试。",
        "sending": "发送中",
        "stop": "停止发送",
        "stopBody": "{count, plural, other {# 人将收不到}}。已停止的发送无法重新开始。",
        "stopFailed": "无法停止发送。请重试。",
        "stopTitle": "永久停止？",
        "stopped": "已停止。{count, plural, other {# 人将收不到}}。",
        "stoppedOther": "上一次发送在完成前停止了：发送它的人可能已不能再向此表发送。",
        "stoppedRefused": "上一次发送已停止：{reason}"
      },
      "scheduledCapped": "{name} 将于 {day} {time} 发出，每小时最多 {rate} 封。",
      "settingsFor": "{table} 的邮件设置",
      "speed": "发送速度",
      "switchedOff": "已关闭",
      "switchedOffItem": "{table}：打开其邮件设置",
      "table": "表",
      "tableName": "{table} — {app}",
      "tablePeople": "表中的人",
      "why": "您写信的原因",
      "withRecord": "发送给有记录的 {count} 人",
      "dialog": {
        "cancelFailed": "无法取消",
        "cancelSchedule": "取消定时",
        "cancelled": "已取消定时",
        "chipScheduled": "已定时 · {when}",
        "count": "{total, plural, other {# 位收件人}}",
        "countFailed": "无法统计收件人",
        "counting": "正在统计收件人…",
        "done": "完成",
        "failed": "活动发送失败。",
        "note": "变量会按收件人填充 — {token} 会变成每个人的名字。",
        "now": "立即",
        "pastTime": "请选择一个未来的时间。",
        "rolesHint": "所有人，或仅限所选角色的成员。",
        "schedule": "定时",
        "scheduleAction": "定时发送活动",
        "scheduleAt": "发送时间",
        "scheduledBody": "{name} 将于 {when} 发出。",
        "scheduledTitle": "活动已定时！",
        "send": "发送活动",
        "sendTo": "发送至",
        "sending": "发送中…",
        "sentBody": "{name} 正在发往{count, plural, other {# 位收件人}}。",
        "sentTitle": "活动已发送！",
        "title": "发送活动",
        "unfilled": "没有内容可填充 {names}：每位收件人都会收到原样的文字。请在编辑器中为它设置备用文字，或将其删除。",
        "when": "时间",
        "workspaceUsers": "此服务器上的用户"
      }
    }
  },
  "workspaceSender": {
    "title": "{workspace} 的发件人",
    "subtitle": "与此工作区数据库中记录相关的邮件将以此发件人发送。",
    "close": "关闭",
    "loading": "正在加载",
    "accepted": {
      "title": "此服务器可用于发信的地址",
      "domains": "以下域名的任意地址：",
      "addresses": "或仅限："
    },
    "noMail": {
      "title": "此服务器尚无发件人",
      "body": "请先在设置中配置邮件。在此之前，工作区无法拥有自己的发件人。",
      "action": "打开邮件设置"
    },
    "name": {
      "label": "发件人名称",
      "helper": "邮件显示的发件方，例如 Kiln Street Pottery。"
    },
    "from": {
      "label": "发件地址",
      "helper": "须为上方所列位置中的地址。"
    },
    "replyTo": {
      "label": "回复地址",
      "helper": "回复发往的地址。留空则使用发件地址。"
    },
    "postal": {
      "label": "邮寄地址",
      "helper": "印在此工作区营销邮件的底部。留空则使用服务器的地址。"
    },
    "sharedList": "禁止发信名单属于整个服务器：在一家企业退订的人，将不会再收到此服务器上任何企业的营销邮件。",
    "refusal": {
      "notSendingDomain": "此服务器只能从 {accepted} 发信。请使用那里的地址。",
      "noMail": "此服务器尚无发件人。请先在设置中配置邮件。",
      "notAnAddress": "请输入一个邮件地址，例如 hello@example.com。"
    },
    "failed": "无法保存发件人。请重试。",
    "footer": {
      "own": "其邮件从 {from} 发出。",
      "server": "在保存发件地址之前，其邮件将以服务器的发件人发出。"
    },
    "clear": "使用服务器的发件人",
    "cancel": "取消",
    "save": "保存发件人",
    "docsLink": "邮件使用哪个发件人"
  },
  "saveApp": {
    "step": {
      "database": "数据库",
      "include": "包含内容",
      "about": "应用信息",
      "check": "检查",
      "download": "下载"
    },
    "progress": "另存为应用的进度",
    "loading": "正在读取数据库…",
    "footerStep": "第 {n} 步，共 {total} 步",
    "footerStepKey": "第 {n} 步，共 {total} 步 · {key}",
    "include": {
      "nothingChanges": "保存不会更改此服务器上的任何内容。",
      "title": "包含内容",
      "body": "取消勾选即可排除某项。只有你选择的地方才会包含数据行。",
      "searchLabel": "搜索包含内容",
      "search": "搜索数据表、页面、角色…",
      "nothing": "没有可包含的内容",
      "showMore": "再显示 {count} 项",
      "paymentsBody": "哪些数据表收款，以及如何收款。付款密钥绝不会放入文件。",
      "instanceBody": "外观、徽标、语言、改过的文字和编辑过的系统邮件。只有安装者勾选时，新服务器才会应用它们。",
      "pageMade": "保持 Adminium 生成的样子",
      "pageChanged": "已手动修改",
      "pagesNote": "{total, plural, other {# 个页面}}：{made} 个保持 Adminium 生成的样子，{changed} 个已手动修改。",
      "brought": "随之一并包含：{names}",
      "columns": "{count, plural, other {# 列}}",
      "rows": "{count, plural, other {# 行}}",
      "rowsAbout": "{count, plural, other {约 # 行}}",
      "rowsFor": "{table} 的数据行",
      "rowsNone": "无",
      "rowsStarting": "初始数据行",
      "rowsSample": "示例数据行",
      "leftOut": "已排除",
      "rowsNotYours": "你无法读取 {table}，因此不能包含它的数据行，但仍可包含它的结构。",
      "chooseWhich": "{rows} 行 — 选择其中 {cap} 行",
      "whichRows": "{table} 中的哪 {cap} 行",
      "pageOrder": "页面的排序",
      "byView": "已保存视图：{view}",
      "personal": "个人：",
      "included": "— 已包含",
      "leftOutDash": "— 已排除",
      "leaveThemOut": "排除它们",
      "includeThem": "包含它们",
      "secretLike": "{count, plural, other {看起来像密钥}}",
      "leaveItOut": "{count, plural, other {排除}}",
      "includeIt": "{count, plural, other {包含}}"
    },
    "done": "完成",
    "download": {
      "done": "已下载 {file}",
      "failed": "无法下载该文件",
      "button": "下载",
      "body": "{app} {version} 已保存为文件。下载后即可安装到另一台服务器上。",
      "fingerprint": "指纹",
      "copied": "指纹已复制",
      "copyFailed": "无法复制指纹",
      "copy": "复制",
      "keep": "请将指纹与文件一起保存。新服务器会要求输入指纹，以确认文件就是你保存的那个。"
    },
    "cancel": "取消",
    "back": "上一步",
    "save": "保存",
    "continue": "继续",
    "database": {
      "title": "数据库",
      "body": "一个应用对应一个数据库。",
      "none": "此服务器尚未连接任何数据库。",
      "tables": "表：{count}",
      "other": "其他数据库"
    },
    "about": {
      "title": "应用信息",
      "body": "应用在安装位置的名称和显示方式。",
      "name": "名称",
      "key": "标识",
      "keyFree": "没有其他应用使用 {key}",
      "version": "版本",
      "lastSaved": "上次保存：{last}，于 {date}。本次：{next}。",
      "description": "说明",
      "label": "制作于",
      "labelHint": "在安装应用的地方显示。请填写名称，而不是地址。",
      "labelPlaceholder": "此服务器的名称",
      "nameMissing": "请为应用命名。",
      "keyShape": "标识由 2 到 80 个小写字母、数字和 - 组成，并以字母开头。",
      "keyTaken": "该标识已被 adminium.dev 上的应用使用。请另选一个。",
      "keyElsewhere": "该标识是从另一个数据库保存的。请另选一个。",
      "versionShape": "版本由三个数字组成，例如 1.2.0。",
      "versionSaved": "{version} 已保存过。已保存的版本不能再次保存。",
      "versionOlder": "{version} 低于上次保存的 {last}。请使用更高的版本。",
      "labelAddress": "这看起来像地址。请填写名称，而不是地址。",
      "icon": "图标"
    },
    "group": {
      "tables": "数据表",
      "pages": "页面",
      "roles": "角色",
      "automations": "自动化",
      "emailTemplates": "邮件模板",
      "documents": "文档",
      "reports": "报告",
      "invoiceLayouts": "发票版式",
      "scheduledReports": "定时报告",
      "publicEndpoints": "公开访问",
      "views": "已保存视图",
      "payments": "付款设置",
      "instance": "此服务器的外观和文字"
    },
    "views": {
      "sharedOf": "已共享 {shared}/{total}",
      "isShared": "已在应用中共享",
      "notShared": "未共享 · 见“检查”",
      "shared": "{shared}/{total}"
    },
    "deps": {
      "title": "还有其他内容在使用 {name}",
      "body": "如果排除 {name}，这些内容将失去它们指向的对象。",
      "group": "{group}（{count}）",
      "links": "链接到它的数据表（{count}）",
      "leaveAll": "全部排除",
      "keepColumns": "保留列，去掉链接",
      "keep": "保留 {name}"
    },
    "check": {
      "noteProblems": "请先解决阻止保存的问题，然后再保存。",
      "noteSecret": "请清除或排除已保存的机密，然后再保存。",
      "noteChoices": "{count, plural, other {请先做出 # 项选择，然后再保存。}}",
      "body": "哪些内容会放入文件，哪些需要你先处理。",
      "blocks": "阻止保存",
      "choices": "需要选择",
      "after": "安装之后",
      "info": "供你参考",
      "checking": "正在重新检查文件…",
      "backToInclude": "返回“包含内容”",
      "afterNote": "密码、密钥和地址绝不会放入文件。新服务器会列出这些项，直到它们处理完毕。",
      "undo": "撤销",
      "views": "{count, plural, other {# 个已保存视图属于个人。请在应用中将视图设为共享，才能一并带走。}}",
      "answer": {
        "makeShared": "设为共享",
        "carry": "作为文本带入",
        "leaveOut": "排除",
        "clear": "清空此字段",
        "keep": "这不是密钥",
        "carryKey": "保持组合唯一"
      },
      "done": {
        "clear": "该字段在文件中将为空。此服务器上的任何内容都不会改变。",
        "leaveOutColumn": "该列已从文件中排除。此服务器上的数据表保持不变。",
        "leaveOut": "已从文件中排除。此服务器上的任何内容都不会改变。",
        "keep": "已标记为非密钥。将按原样包含。",
        "carry": "将作为文本包含。此服务器上的该列保持不变。",
        "makeShared": "将作为应用的共享视图包含。在这里保持不变。",
        "carryKey": "将以这些列组合唯一、且不设键的方式包含。此服务器上的该数据表保持不变。"
      },
      "secret": "{kind}“{item}” · {field} · 存有此服务器已保存的机密。",
      "secretLikely": "{kind}“{item}” · {field} · 看起来像密钥。",
      "noType": "{column} 没有匹配的类型。请将其作为文本带入，或将其排除。",
      "columnName": "{column} 的名称无法放入应用文件。请将其排除，或先重命名。",
      "compositeKey": "{table} 由多个列共同作为键。请将它们作为组合唯一带入，或排除该数据表。",
      "pageTable": "“{page}”显示的数据表不在应用中。请排除该页面，或包含它的数据表。",
      "emailEnglish": "“{email}”没有美式英语文本，而应用的邮件需要它。请将其排除，或先写一份。",
      "rowsPersonal": "{column} 属于个人信息或看起来像密钥，而且每一行都必须有值。请包含它的值，或排除 {table} 的数据行。",
      "rowsCycle": "{table} 的数据行需要另一个数据表的数据行，而后者又反过来需要它们。请排除其中一个数据表的数据行。",
      "noPage": "应用至少需要一个页面。请包含此数据库的一个页面。",
      "docsLink": "每一组的含义",
      "named": "{kind}“{item}”",
      "personalView": "“{view}”是某个人自己的视图。请将其设为应用的共享视图，或将其排除。",
      "ruleEmailEnglish": "“{rule}”发送的邮件没有美式英语文本，而应用的邮件需要它。请排除该规则，或先写一份。",
      "ruleBuiltinEmail": "“{rule}”发送的是内置邮件，内置邮件不会保存在应用中。请排除该规则，或先修改它。",
      "ruleAppEmail": "“{rule}”发送的是某个已安装应用的邮件，它不会保存在这个应用中。请排除该规则，或先修改它。",
      "ruleTellsPeople": "“{rule}”按姓名通知具体的人，而应用只通知角色。请将其排除，或先改为通知某个角色。",
      "ruleRoles": "“{rule}”只通知不在应用中的角色（内置角色，或已排除的角色）。请将其排除，或先改为通知其他角色。",
      "rowsHidden": "{column} 永远不会随之迁移（它是共享链接用来打开对应行的代码，或是你的角色无法读取的列），而每一行都必须有值。请排除 {table} 的数据行。"
    },
    "planFailed": "无法检查该文件",
    "saveFailed": "无法保存。未写入任何内容。请重试。",
    "tryAgain": "重试",
    "quick": {
      "title": "将 {database} 另存为应用",
      "body": "{database} 中的所有内容都会包含在内，但不含数据行。此服务器上的任何内容都不会改变。",
      "summary": "{tables, plural, other {# 个数据表}}、{pages, plural, other {# 个页面}}、{roles, plural, other {# 个角色}}、{automations, plural, other {# 个自动化}}以及{more, plural, other {另外 # 项}}。",
      "hide": "隐藏",
      "show": "显示",
      "viewsNote": "已保存视图属于个人，因此在共享之前都不会包含在内。",
      "checking": "正在检查文件将包含的内容…",
      "ready": "可以保存",
      "needs": "{count, plural, other {# 项需要选择}}",
      "viewsNeed": "{count, plural, other {# 个已保存视图属于个人}}",
      "more": "更多选项",
      "review": "查看选择"
    },
    "inventoryFailed": "无法读取此数据库以进行保存",
    "saved": {
      "title": "从这里保存的",
      "emptyTitle": "尚未保存任何内容",
      "empty": "“另存为应用”会把一个数据库的仪表盘变成一个文件，你可以将其安装到另一台服务器上。",
      "when": "保存于 {date}",
      "by": "由 {person} 保存",
      "copy": "复制指纹",
      "again": "再次下载",
      "newer": "保存新版本",
      "docsLink": "关于已保存的版本",
      "notDownloadable": "你无法使用“再次下载”：其副本已不存在，或其中包含你无权访问的内容。"
    },
    "entry": {
      "button": "另存为应用",
      "which": "要保存哪个数据库？",
      "tables": "{count, plural, other {# 个数据表}}"
    },
    "kind": {
      "table": "数据表",
      "column": "列",
      "page": "页面",
      "view": "已保存视图",
      "role": "角色",
      "automation": "自动化",
      "email": "邮件模板",
      "document": "文档",
      "report": "报告",
      "invoice": "发票版式",
      "schedule": "定时报告",
      "public": "公开访问",
      "payments": "付款设置",
      "rows": "数据行",
      "addOn": "附加组件",
      "optionList": "选项列表",
      "setting": "设置",
      "instance": "外观和文字",
      "file": "文件",
      "app": "应用"
    },
    "after": {
      "webhook": "“{rule}”的网址",
      "webhookHeader": "“{rule}”的请求头值",
      "addresses": "“{rule}”的固定地址",
      "systemGrant": "{role} 角色的控制台权限（它们永远不会随之迁移）",
      "paymentKey": "{item} 的付款密钥",
      "documentRecipient": "“{document}”的接收人",
      "senders": "{count, plural, other {# 个邮件模板的发件人地址}}",
      "schedules": "{count, plural, other {# 个定时报告的接收人}}",
      "instanceSender": "系统邮件“{email}”的发件人",
      "addOnCredentials": "{addOn} 的密钥和密码",
      "addOnSetting": "{addOn} 的 {setting} 设置",
      "bankAccount": "转账付款的收款银行账户（在此之前，转账付款保持关闭）",
      "contact": "“{item}”的联系地址和电话",
      "paymentLines": "“{item}”的付款信息行（付款到哪里）"
    },
    "info": {
      "wildcard": "{roles, plural, other {# 个角色可以使用所有数据表。}}{tables, plural, other {在应用中，它们只涵盖这 # 个数据表。}}",
      "builtinRoles": "{count, plural, other {# 个内置角色不会随之迁移。}}",
      "minVersion": "需要 Adminium {version} 或更高版本。",
      "viewNotCarried": "{table} 是数据库的视图，不是数据表：应用只创建数据表，因此已将其排除。",
      "tableNoColumns": "{table} 没有任何可以放入应用文件的列，因此已将其排除。",
      "keyFieldNotCarried": "{table} 用来命名数据行的列已被排除，因此目标服务器会按自己的方式命名它们。",
      "existingCustomers": "{table} 允许现有客户接收营销邮件。安装时绝不会开启此项：由在那里发送营销活动的人自己勾选决定。",
      "keyNotUnique": "{table} 将不带键带入，且其键列无法保持组合唯一。",
      "enumEmpty": "{column} 允许空答案，而应用文件的选项无法容纳空值；它已从列表中去掉。",
      "longText": "{column} 有长度上限，而应用文件不保留该上限；它将作为任意长度的文本迁移。",
      "timestampZone": "{column} 保存的是不带时区的时间；应用文件会将其改为带时区的时间。",
      "keyNumbered": "{column} 是数据库不会自动递增的数字键；安装时会使其自动递增。",
      "semanticNotCarried": "{column} 被标记为应用文件无法表示的一种值类型；目标服务器会重新推测它。",
      "uniqueTextWidth": "{column} 是唯一的且长度不限；应用文件会给它设置长度上限，使每种数据库都能保持其唯一。",
      "columnFieldNotCarried": "{column} 的某项设置只保留在这里：应用文件无法按原样容纳它。",
      "linkRemoval": "{column} 已从 Adminium 推测的关联中移除；目标服务器会重新推测其关联。",
      "linkTableLeftOut": "{column} 关联到不在应用中的数据表，因此将作为普通列带入。",
      "linkNotToKey": "{column} 关联到的列不是其数据表的唯一键；应用文件只能关联到键，因此将作为普通列带入。",
      "defaultNotCarried": "{column} 的默认值由数据库计算得出；应用文件无法带入它，因此目标服务器上的该列没有默认值。",
      "columnRule": "{column} 的某条规则只保留在这里：应用文件无法按原样带入它。",
      "tableRule": "{table} 的某条规则或设置只保留在这里：应用文件无法按原样带入它。",
      "uniqueNotCarried": "{table} 以应用文件无法容纳的方式让某些列保持组合唯一；目标服务器将不带此约束。",
      "indexNotCarried": "{table} 有一个应用文件无法容纳的索引；目标服务器将不带该索引。",
      "stateRole": "{table} 的某个状态转换只供不在应用中的角色使用；它会保留在应用中的角色，若一个都没有则被排除。",
      "listNotCarried": "应用文件无法按原样容纳此列表，因此已将其排除。",
      "appTableRenamed": "{table} 是某个已安装应用的数据表，以另一个名称保存，因此安装时找不到它。",
      "rowsTableLeftOut": "{table} 的数据行留在这里：该数据表不在应用中。",
      "rowsPrivate": "{table} 是私有的：只有数据行所属的人才能写入，因此它一开始为空。",
      "rowsViewGone": "为 {table} 选择的视图已不存在：将按键的顺序选取其数据行。",
      "rowsViewUnread": "为 {table} 选择的视图使用了保存时无法读取的筛选方式：将按键的顺序选取其数据行。",
      "rowsFirst": "只有 {table} 的前面几行会随之迁移。请选择一个已保存视图来挑选其他行。",
      "rowsPersonalEmpty": "{column} 含有个人数据或看起来像机密：它的值留在这里，数据行中该列为空。勾选它即可带入这些值。",
      "rowsPersonalLeftOut": "{column} 含有个人数据或看起来像机密：它的值留在这里，由目标服务器填入默认值。勾选它即可带入这些值。",
      "rowsPeople": "{column} 存有或提及员工：人员永远不会随之迁移，因此数据行中该列为空。",
      "rowsFiles": "{table} 数据行中的部分文件留在这里（只有图片会随之迁移，且仅限示例行）；这些单元格为空。",
      "rowsBytes": "{table} 数据行中的原始字节无法放入应用文件迁移；这些单元格为空。",
      "rowsJson": "{table} 数据行中的部分 json 值含有以“@”开头的键，应用文件会把它们当作指令读取；这些单元格为空。",
      "rowsParentEmpty": "{table} 的部分数据行中 {column} 为空：它指向的数据行不会一起迁移。",
      "rowsParentLeftOut": "{table} 的部分数据行留在这里：它们需要 {column}，而它指向的数据行不会一起迁移。",
      "rowsCycleEmpty": "{table} 的部分示例行中 {column} 为空：它们与它们指向的数据行互相指向，而示例行是一次性写入的。",
      "rowsCode": "{column} 是 Adminium 生成的代码：无论勾选什么，它的值都不会随之迁移，目标服务器会生成新的值。",
      "rowsLinkCode": "{column} 是共享链接用来打开对应行的代码：无论勾选什么，它的值都不会随之迁移。",
      "rowsUnreadable": "{column} 不对你的角色显示：无论勾选什么，它的值都不会随之迁移。",
      "widgetTable": "某张卡片读取的数据表不在应用中，因此已排除该卡片。",
      "columnTable": "某个列统计的是不在应用中的数据表的行，因此已排除该列。",
      "formField": "某个表单字段从不在应用中的数据表选取行，因此已排除该字段。",
      "pageLink": "某个链接打开的页面不在应用中，因此在那里它将无处可去。",
      "instanceValue": "某个条目提到了只存在于此服务器上的内容（某个人、某个角色或它自己的记录），因此已将其排除。",
      "destination": "文件会存到安装该应用的服务器的默认存储中。",
      "tabTable": "某个关联标签页显示的数据表不在应用中，因此已排除该标签页。",
      "measureTable": "某个页面合计汇总的数据表不在应用中，因此已排除该合计。",
      "viewsTooMany": "该页面的视图已达到应用文件可容纳的上限，因此已排除这个视图。",
      "pageUnreadable": "该页面没有 Adminium 能读取的文档，因此已将其排除。",
      "pageDisabled": "该页面在这里已关闭；在安装该应用的地方它会开启。",
      "limitTable": "某项限制提到了不在应用中的数据表，因此已排除该限制的这一部分。",
      "addOnTableAction": "附加组件数据表上的导出和导入权限不会带入；需手动授予该角色。",
      "grantTable": "针对不在应用中的数据表的授权已排除。",
      "grantPage": "针对不在应用中的页面的授权已排除。",
      "grantAddOn": "针对此数据库没有的附加组件设置的授权已排除。",
      "appScreens": "针对其他应用界面的授权不会带入。",
      "appScreensAll": "针对所有应用界面的授权不会带入。",
      "screensOnly": "该应用没有自己的界面，因此该角色会打开仪表板。",
      "builtinEmail": "内置邮件不会保存在应用中。",
      "emailMissing": "这封邮件没有生效的文本，因此已将其排除。",
      "emailNotSent": "应用中没有规则发送这封邮件，且它不是营销活动，因此已将其排除。",
      "emailNotOurs": "这封邮件属于某个已安装的应用，因此已将其排除。",
      "builtinEmailEdited": "已编辑的内置邮件会随此服务器的外观和文字一起迁移，而不是放在这个应用中。",
      "emailFileMissing": "这封邮件附带的某个文件无法读取，因此已将其排除。",
      "emailFileKind": "这封邮件附带的某个文件不是应用邮件允许附带的类型，因此已将其排除。",
      "emailLanguageEmpty": "这封邮件的某种语言没有主题或已没有可发送的内容，因此已排除该语言。",
      "emailHtml": "应用的邮件不能包含 HTML 块，因此已排除该块。",
      "emailLibraryPicture": "来自文件库的图片不会随邮件正文迁移，因此已排除该块。",
      "emailRowsTable": "某个块列出的是不在应用中的数据表的行，因此已排除该块。",
      "emailBlockStyle": "部分块的外观（内边距、颜色和边框）不会保存在应用中。",
      "emailDocument": "为每封邮件生成的文档不会带入；只有文件会带入。",
      "ruleNoDatabase": "此规则未关联任何数据库，因此不会保存在应用中。",
      "ruleUnfinished": "此规则尚未完成，因此已将其排除。",
      "rulesTooMany": "应用中的规则已达到文件可容纳的上限，因此已排除这条规则。",
      "ruleTable": "此规则读取的数据表不在应用中，因此已将其排除。",
      "ruleRole": "此规则通知的某个角色不在应用中（内置角色，或已排除的角色），因此不会通知它。",
      "ruleEmailLeftOut": "此规则发送的邮件已被你排除，因此此规则也被排除。",
      "ruleStep": "此规则包含应用无法带入的步骤，因此已将其排除。",
      "ruleDocument": "此规则生成的文档不在应用中，因此已将其排除。",
      "documentTrigger": "触发它生成的条件无法在文件中表达：安装后只能手动生成。",
      "documentOff": "它在这里已关闭，因此不会保存。",
      "cannotSay": "它无法按原样在文件中表达，因此不会保存。",
      "ownLanguage": "这是在这里创建的语言：只有当安装该应用的服务器也有这种语言时，它才会在那里开启。",
      "defaultLanguageOff": "所有人默认使用的语言在这里已关闭，因此不会带入首选语言。",
      "instanceLeft": "已保存的应用无法按原样带入此项，因此不包含它。",
      "wordsCut": "修改过的文字超过了已保存应用可带入的数量：其余部分不包含在内。",
      "instanceEmailHtml": "这封系统邮件包含 HTML 块，已保存的应用无法带入：因此不包含它。",
      "instanceEmailLook": "这封系统邮件的外观（名称、标志和颜色）留在这里：它会以安装所在服务器的外观发送。",
      "instanceEmailStyle": "这封系统邮件的块样式留在这里：它的块将以朴素样式迁移。",
      "instanceEmailFiles": "这封系统邮件的附件保持安装所在服务器上的设置。",
      "secretSetting": "机密设置永远不会随之迁移：如有需要，请在安装该应用的服务器上重新设置。",
      "instanceNothing": "此服务器的外观、语言、文字、系统邮件和设置均未修改，因此都不会随之迁移。",
      "instanceTicked": "此服务器的外观、语言、文字、系统邮件和设置会随之迁移。只有当安装者勾选时，它们才会覆盖安装所在服务器上的对应内容。",
      "logoLeft": "无法带入徽标（它已不在文件库中、无法读取，或不是 PNG、JPEG、WebP、GIF 或 SVG 图片），因此不包含它。",
      "faviconLeft": "无法带入浏览器标签页图标（它已不在文件库中、无法读取，或不是 PNG、JPEG、WebP、GIF 或 SVG 图片），因此不包含它。",
      "appFromFile": "它是从文件安装的。它的数据表、页面和规则随它保留；请在创建它的地方重新保存。",
      "appsTooMany": "该文件列出的应用已达到上限：请先在目标服务器上安装这个应用。",
      "appRequired": "必须先在目标数据库上安装它，版本不低于这里的版本。",
      "addOnNotHere": "保存的内容提到了它，但这里没有安装它，因此要求任意版本均可。",
      "addOnsTooMany": "该文件列出的附加组件已达到上限：请在目标服务器上手动安装这个附加组件。",
      "payableLeftOut": "它不会被保存为可付款项：它的数据表、其中某列或其设置无法迁移。",
      "paymentWayNarrowed": "它在这里只对部分可付款数据表提供；安装后会对所有可付款数据表提供，直到重新选择。",
      "payPageContacts": "付款页面的徽标和联系方式不会保存：安装后需重新设置。",
      "paymentsLeftOut": "付款设置无法在文件中表达，因此不会保存。",
      "publicScopeByHand": "手写的公开范围无法在文件中表达，因此不会保存。",
      "publicKeyLeftOut": "此密钥无法按原样在文件中表达，因此不会保存。如有需要，请在安装后重新创建一个。",
      "publicShared": "它也通过另一个密钥提供，但这种方式不会保存：安装后它只通过一个密钥提供。",
      "publicUnused": "没有任何已保存的密钥提供它，因此不会保存。",
      "publicNarrowed": "陌生人可以按哪些内容筛选、搜索或排序不会保存：安装后他们在这里能做的会更少。",
      "publicKeysNew": "安装时会生成新的密钥：调用它的应用需要使用新密钥，允许的来源也需重新设置。",
      "pictureLeftOut": "从其他地方链接的图片不会保存：请在安装后重新放入。",
      "customerLines": "其中的示例客户和收货信息行不会保存：它们可能提到真实的人。",
      "scheduleLeftOut": "它所报告的页面不会保存，因此它也不会保存。"
    },
    "icon": {
      "coffee": "咖啡",
      "bean": "咖啡豆",
      "flame": "火焰",
      "package": "包裹",
      "store": "商店",
      "truck": "卡车",
      "leaf": "叶子",
      "sprout": "嫩芽",
      "shoppingBag": "购物袋",
      "receipt": "收据",
      "warehouse": "仓库",
      "cupSoda": "杯子"
    },
    "problem": {
      "instanceId": "该文件会在 {place} 处带有本服务器的 ID，因此无法生成。请排除包含它的内容，然后再次检查。",
      "instanceIdNoPlace": "该文件会带有本服务器的 ID，因此无法生成。请排除包含它的内容，然后再次检查。",
      "manifest": "该文件在 {place} 处无法通过每个应用文件都须通过的检查，因此无法生成。请排除其中指出的内容，然后再次检查。",
      "manifestNoPlace": "该文件无法通过每个应用文件都须通过的检查，因此无法生成。请排除其中指出的内容，然后再次检查。",
      "plan": "安装该文件会在 {place} 处被拒绝，因此无法生成。请排除其中指出的内容，然后再次检查。",
      "planNoPlace": "安装该文件会被拒绝，因此无法生成。请排除其中指出的内容，然后再次检查。",
      "other": "该文件按现状无法生成。请排除最后添加的内容，然后再次检查。"
    },
    "error": {
      "snapshotMissing": "尚未读取此数据库。请先刷新其结构，然后再保存。",
      "keyElsewhere": "已有使用此键名的应用从另一个数据库保存。请为此应用换一个键名。",
      "versionSaved": "此版本之前已保存过。请保存一个更新的版本。",
      "versionOlder": "之前已保存过更高的版本。请保存一个比它更高的版本。",
      "instanceNotYours": "保存外观、语言、文字和系统邮件需要管理设置的权限。",
      "rowsNotYours": "保存数据行需要能读取并导出整张表，个人列还需要能读取这些列。请排除你无权保存的内容。",
      "filesNotYours": "该应用带有文件库中的文件，保存它们需要管理文件的权限。",
      "tableNotYours": "您不能保存您无法读取的表，也不能保存它的页面或公共端点。请将其排除，然后再次保存。",
      "viewNotYours": "您只能共享自己的视图。请排除不属于您的视图，然后再次保存。",
      "refused": "无法生成该文件。请在“检查”中解决阻止保存的问题，然后再次保存。",
      "needsAnswers": "“检查”中仍有项目需要回答。请回答后再次保存。",
      "downloadNotYours": "你不能再次下载此文件：其中包含你无权访问的内容。"
    }
  },
  "workspaceFiles": {
    "app": {
      "choose": "选择数据库",
      "chooseWhere": "选择 {app} 安装到哪里。",
      "counts": {
        "after": "{count, plural, other {安装后 # 项待办}}",
        "choices": "{count, plural, other {# 项选择}}",
        "outside": "{count, plural, other {# 个外部地址}}",
        "screens": "{count, plural, other {# 个界面}}",
        "tables": "{count, plural, other {# 张表}}"
      },
      "hideReview": "收起检查",
      "installOn": "安装到",
      "showReview": "展开检查",
      "update": "此文件较新。{app} 的每个副本都会更新：{databases}。"
    },
    "cancel": "取消",
    "choice": {
      "addTo": "加入 {name}",
      "create": "创建工作区 {name}",
      "createHint": "应用所在的数据库会放入其中。",
      "existing": "加入现有工作区",
      "existingHint": "在下方选择。",
      "existingLabel": "现有工作区",
      "first": "从现在起，所有人的菜单都按工作区分组。不属于任何工作区的数据库显示在“其他数据库”下。",
      "none": "不加入工作区",
      "noneHint": "数据库留在“其他数据库”下。",
      "noneHintFirst": "数据库在菜单中保持原样。",
      "noneYet": "{server} 上还没有工作区",
      "title": "工作区"
    },
    "close": "关闭",
    "copied": "已复制",
    "copy": "复制",
    "done": {
      "chooseRest": "为其余应用选择数据库",
      "inExisting": "它们在 {server} 上，位于工作区 {workspace}。",
      "inNew": "它们在 {server} 上，位于新工作区 {workspace}。",
      "installed": "已安装",
      "notInstalled": "未安装",
      "notFinished": "未完成",
      "on": "它们在 {server} 上。",
      "onDatabase": "在 {database} 上",
      "openWorkspace": "打开工作区",
      "rest": "安装其余应用",
      "stoppedPartWay": "已安装 {done}/{total}。{app} 中途停止。没有删除任何内容，“安装其余应用”会从停止的位置继续。",
      "title": "已安装 {done}/{total} 个应用",
      "waiting": "尚未安装",
      "what": "安装结果",
      "workspace": "工作区",
      "workspaceGone": "它们在 {server} 上。工作区 {workspace} 已被删除，因此其余应用不在任何工作区中。"
    },
    "error": "出了点问题",
    "install": {
      "apps": "{count, plural, other {# 个应用}}",
      "appsIntro": "每个应用安装到各自的数据库。某个应用被拒绝不会影响其他应用。",
      "appsTitle": "文件中的应用",
      "back": "返回",
      "badge": "工作区文件",
      "button": "{count, plural, other {安装 # 个应用}}",
      "buttonBoth": "{installs, plural, other {安装 # 个应用}}，{updates, plural, other {更新 # 个}}",
      "buttonUpdate": "{count, plural, other {更新 # 个应用}}",
      "checkIntro": "{workspace} 中的应用将安装到 {server}。在你点击“安装”之前不会有任何改动。",
      "checkTitle": "安装前检查",
      "failed": "安装未执行",
      "footer": "第 {n} 步，共 {total} 步 · {file}",
      "noDatabases": {
        "body": "应用只能安装到已连接的数据库。请先连接一个数据库，再回到此文件。",
        "title": "这里还没有数据库"
      },
      "progress": "安装进度",
      "reading": "正在读取工作区文件…",
      "steps": {
        "bundle": "安装包",
        "done": "完成",
        "review": "检查"
      },
      "summary": {
        "refused": "{apps}{count, plural, other {被拒绝。}}其余应用会安装。",
        "refusedAll": "{apps}{count, plural, other {被拒绝。}}",
        "waiting": "{ready}{count, plural, other {现在安装。}}为 {apps} 做出选择后即可{others, plural, other {加入}}。",
        "waitingAll": "为 {apps} 选择数据库，并完成其检查。"
      },
      "title": "安装工作区文件",
      "workspaceGone": {
        "title": "工作区已被删除",
        "body": "工作区 {workspace} 在前几个应用安装后被删除。其余应用将不放入任何工作区。"
      }
    },
    "refusal": {
      "extra": "文件中包含其应用列表未列出的内容。",
      "integrity": "其中一个应用不是保存时的文件：其指纹不匹配。",
      "mismatch": "其中一个应用并非文件所声明的应用。",
      "missing": "文件列出的某个应用不在文件中。",
      "nested": "工作区文件中嵌套的工作区文件不会被安装。",
      "title": "无法安装此工作区文件",
      "twoInstances": "其中有两个应用带有服务器设置。工作区文件最多只能让一个应用带上它们。",
      "app": "此应用按现状无法安装到该数据库。",
      "plan": "此应用按现状无法安装到该数据库。打开它查看是什么阻碍了安装。"
    },
    "save": {
      "button": "保存工作区",
      "include": "包含 {database}",
      "intro": "每个数据库都会成为同一个文件中的一个应用。此服务器上不会有任何改动。",
      "key": "键",
      "lastSaved": "上次保存 {version}",
      "moreChoices": "更多选项",
      "choicesTitle": "{database} 的更多选项",
      "name": "名称",
      "needChoice": "{count, plural, other {# 项需要做出选择}}",
      "noneIncluded": "至少勾选一个数据库。",
      "ready": "没有需要选择的项目。",
      "save": "保存",
      "settings": {
        "from": "来自 {database}",
        "help": "此服务器的外观、语言、措辞和系统邮件最多随一个应用一起带走。",
        "label": "服务器设置",
        "none": "无"
      },
      "subtitle": "工作区 · {count, plural, other {{n} 个数据库}}",
      "title": "将 {workspace} 保存为一个文件",
      "tooBig": "此工作区文件将超过 {size}。请去掉一个数据库或其示例行后重试。",
      "useMoreChoices": "在应用上使用“更多选项”来做出选择。",
      "useChoices": "使用这些选项",
      "version": "版本",
      "leaks": "此工作区文件会在工作区、数据库或标签名称中带有本服务器的密钥或 ID。请重命名后再次保存。"
    },
    "saved": {
      "copyApp": "复制 {file} 的指纹",
      "copyFile": "复制文件的指纹",
      "done": "完成",
      "download": "下载",
      "fingerprint": "指纹",
      "inside": "包含的应用",
      "intro": "下载后可在另一台服务器上安装。",
      "keep": "请将指纹与文件一起保存。新服务器会要求提供指纹，以确认文件就是你保存的那一个。",
      "title": "{workspace} 已保存为一个文件"
    },
    "saves": {
      "again": "保存新版本",
      "copy": "复制指纹",
      "download": "再次下载",
      "label": "此处保存的工作区文件",
      "saved": "保存于 {date} · {size}"
    },
    "status": {
      "checking": "检查中",
      "choice": "需要选择",
      "installed": "已安装 · {version}",
      "ready": "就绪",
      "refused": "已拒绝",
      "stopped": "已停止",
      "update": "更新 · {from} → {to}",
      "updated": "已更新"
    },
    "waiting": {
      "discard": "丢弃",
      "label": "等待中的工作区文件",
      "review": "检查并安装",
      "staged": "{workspace} 已上传，等待安装。",
      "stopped": "{workspace}：已安装 {done}/{total}。安装中途停止。"
    },
    "docsLink": "工作区文件如何运作",
    "saveRefusal": {
      "changed": "生成的工作区文件与已保存的不同。请重新保存该工作区。",
      "tooLarge": "此工作区文件将超过 128 MB。请去掉一个数据库或其示例行后重试。",
      "appTooLarge": "某个应用将超过 32 MB。请去掉其示例行后重试。",
      "empty": "请至少选择一个要保存的数据库。",
      "tooMany": "工作区文件中的应用过多。请去掉一个数据库。",
      "notMember": "其中一些数据库不在此工作区中。",
      "duplicate": "每个数据库对应一个应用：每个数据库只能列出一次。",
      "duplicateKey": "有两个应用的键名相同。请为每个应用设置各自的键名。",
      "instanceFrom": "服务器设置会随其中一个已保存的应用一起迁移。"
    }
  },
  "apps": {
    "added": {
      "emailTemplates": "邮件模板",
      "nothing": "还没有它自己的内容。",
      "onlyHere": "仅在 {database} 上。",
      "pages": "页面",
      "pagesOnly": "只有页面。这个应用没有自己的界面。",
      "roles": "角色",
      "scheduledReports": "定时报告",
      "title": "它添加了什么"
    },
    "afterInstall": {
      "allSet": "全部完成",
      "allSetBody": "安装后的每一步都已完成。",
      "count": "已完成 {done} / {total}",
      "doneBy": "由 {name} 完成 · {when}",
      "hidden": "已隐藏“安装之后”",
      "hide": "隐藏",
      "item": {
        "address": "为 '{name}' 添加邮箱地址",
        "bankAccount": "为 '{name}' 添加银行账户",
        "delivery": "选择 '{name}' 发送到哪里",
        "document": "选择 '{name}' 发送的文档",
        "other": "填写 '{name}'",
        "paymentKey": "为 '{name}' 添加密钥",
        "recipients": "{count, plural, other {选择这 # 份定时报告的接收人}}",
        "sender": "{count, plural, other {为 # 个邮件模板设置发件地址}}",
        "systemGrant": "授予 {name} 角色其控制台权限",
        "outbound": "检查 '{name}' 向外发送的内容，然后再启用",
        "webhook": "为 '{name}' 添加网址",
        "webhookHeader": "填写 '{name}' 的请求头值",
        "paymentsSwitch": "在“付款”中为此应用开启付款"
      },
      "link": {
        "automation": "打开规则",
        "documents": "打开文档",
        "emailTemplates": "打开邮件设置",
        "payments": "打开付款",
        "reports": "打开报告",
        "roles": "打开角色",
        "settings": "打开设置"
      },
      "needs": {
        "apps": "需要管理应用的人来完成",
        "automations": "需要管理自动化的人来完成",
        "payments": "需要管理付款的人来完成",
        "reports": "需要管理报告的人来完成",
        "roles": "需要管理角色的人来完成",
        "settings": "需要管理设置的人来完成"
      },
      "seenDone": "已完成",
      "title": "安装之后"
    },
    "copies": {
      "on": "在 {database} 上",
      "screensFirstOnly": "这个应用的界面只为它的第一次安装打开。它的页面、表和规则在这里可以使用。",
      "screensFirstOnlyOn": "这个应用的界面只为它的第一次安装（在 {database} 上）打开。它的页面、表和规则在这里可以使用。",
      "uninstall": "从 {database} 卸载 {app}",
      "uninstallNote": "从 {database} 移除 {app}：移除它在那里的页面和规则。表及其中的行会保留。",
      "updateEvery": "更新每一份",
      "docsLink": "同一应用的各个副本如何更新"
    },
    "editable": {
      "action": "在这里设为可编辑",
      "after": "用 Designer 打开这台服务器来修改界面。",
      "body": "文件包含这些界面的源代码。将它复制到这台服务器的项目文件夹，即可在 Designer 中修改。",
      "confirm": "设为可编辑",
      "confirmBody": "它的源代码会复制到 {folder}，以便 Designer 修改。从此应用来自该文件夹：它的新版文件无法再上传到这里。",
      "confirmTitle": "要在这里将 {app} 设为可编辑吗？",
      "done": "{app} 已可在这里编辑",
      "folderExists": "{folder} 在这里已存在。请先重命名或移除该文件夹。",
      "noProject": "编辑界面需要项目文件夹。用 Designer 打开这台服务器即可创建一个。",
      "severalInstalls": "{app} 安装在 {count, plural, other {# 个数据库}}上。请先移除其他的。",
      "title": "编辑这些界面"
    },
    "look": {
      "body": "于 {date} 从文件应用：{parts}。",
      "changedSince": "之后已被修改，保持原样",
      "confirmBody": "这些于 {date} 从文件应用。撤销会恢复这台服务器之前的内容。",
      "confirmSubtitle": "外观和语言 · {app}",
      "confirmTitle": "恢复之前的内容？",
      "part": {
        "colours": "颜色",
        "languages": "{count, plural, other {# 种语言}}",
        "logo": "标志",
        "settings": "{count, plural, other {# 项设置}}",
        "systemEmails": "{count, plural, other {# 封系统邮件}}",
        "wordings": "{count, plural, other {# 处措辞}}"
      },
      "putBack": "恢复",
      "row": {
        "colours": "颜色",
        "languages": "{count, plural, other {# 种语言 · {names}}}",
        "logo": "标志",
        "settings": "{count, plural, other {# 项设置}}",
        "systemEmails": "{count, plural, other {# 封系统邮件}}",
        "wordings": "{count, plural, other {# 处措辞}}"
      },
      "title": "外观和语言",
      "undo": "撤销",
      "undone": "外观和语言已恢复为之前的样子",
      "untouched": "页面、规则和数据不受影响。"
    },
    "own": {
      "badge": "你自己的应用",
      "madeAtList": "制作于 {label} · {date}",
      "madeOn": "制作于 {date}"
    },
    "page": {
      "madeAt": "版本 {version} · 你自己的应用 · {date} 制作于 {label}",
      "madeOn": "版本 {version} · 你自己的应用 · 制作于 {date}",
      "ownVersion": "版本 {version} · 你自己的应用",
      "uninstallNote": "移除应用的页面和规则。表及其中的行会保留。",
      "uninstallNoteBefore": "移除应用的页面和规则。表及其中的行会保留——它们在应用之前就在这里。",
      "uploadNewer": "上传新版本",
      "versionOnly": "版本 {version}"
    },
    "data": {
      "before": "{count, plural, other {共 # 张表}}，其中 {before} 张在应用之前就已存在。"
    }
  },
  "publicWider": {
    "title": "向访客显示更多",
    "intro": "{count, plural, other {此版本会更改访客已经在用的公开端点，他们将能看到或做更多：}}",
    "columns": "显示 {columns}",
    "methods": "接受 {methods}",
    "rows": "放行更多的行",
    "more": "可触及更多",
    "allow": "允许",
    "hold": "勾选“允许”让访客看到更多，或保留当前运行的版本。",
    "notYours": "只有可以管理 API 密钥的人才能允许此操作。"
  },
  "exportEverything": {
    "title": "导出全部",
    "subtitle": "一个文件，包含您在此安装中创建的一切。",
    "superAdminOnly": "只有超级管理员可以导出全部。",
    "hub": {
      "heading": "导出全部",
      "body": "一个文件，包含您在此安装中创建的一切，可留存，也可迁移到另一台主机。",
      "cta": "打开导出"
    },
    "holds": {
      "title": "下载内容",
      "pages": "页面",
      "tables": "表格设置",
      "roles": "角色",
      "views": "视图",
      "apps": "应用设置",
      "files": "已上传的文件"
    },
    "inFile": "包含",
    "leftOut": "不包含",
    "out": {
      "passwords": "用户的密码",
      "secrets": "机密信息和密钥",
      "rows": "数据库中的行，除非您{link}",
      "rowsLink": "导出数据库"
    },
    "downloadEverything": "下载全部",
    "startFailed": "无法开始导出。",
    "expired": "该文件在下载前已过期。请重新下载全部。",
    "failed": "无法生成该文件。",
    "preparing": "正在准备您的文件… {percent}%",
    "progressLabel": "正在准备您的文件",
    "ready": "已就绪 · {size}",
    "download": "下载",
    "copyLabel": "复制命令",
    "copied": "已复制",
    "copy": "复制",
    "move": {
      "title": "迁移到另一台主机",
      "server": "在您自己的服务器上",
      "desktop": "在桌面应用中",
      "desktopItem": "打开项目",
      "desktopLine": "选择{item}，然后选择该文件。"
    },
    "putOnline": {
      "title": "将其上线",
      "line": "让此安装在它自己的公开地址上运行。"
    },
    "desktop": {
      "title": "导出此项目…",
      "line": "在这台电脑上，项目会生成自己的文件：在设计器中打开项目菜单（左上角的项目名称），然后选择“导出此项目…”。",
      "open": "打开设计器"
    }
  },
  "ownCode": {
    "addOnsOff": "此服务器的运营方已关闭上传。请从目录安装插件。",
    "appsOff": "此服务器的运营方已关闭上传。请从目录安装应用。"
  },
  "operatorHidden": {
    "title": "运营方已隐藏你的公开页面。",
    "reason": "原因：{reason}",
    "reply": "如有误，请回复运营方的邮件。",
    "chip": "已隐藏"
  }
} as const;
