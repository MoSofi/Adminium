// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/zh-CN/files.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "toast": {
    "restored": "{name} 已恢复",
    "restoreFailed": "无法恢复此文件",
    "trashed": "{name} 已移至回收站",
    "trashFailed": "无法将此文件移至回收站"
  },
  "title": "文件",
  "subtitle": "此服务器上的所有文件：记录上的文件和文件库中的文件，以及每个文件的存放位置。",
  "search": "按文件名搜索",
  "trash": {
    "notice": {
      "title": "回收站会自动清空",
      "body": "回收站中的文件在本服务器的保留期结束后会被彻底删除，字节数据也一并清除。请在此之前恢复仍需要的文件。"
    }
  },
  "listFailed": {
    "title": "无法加载这些文件"
  },
  "empty": {
    "filtered": {
      "title": "这里没有内容",
      "body": "清除搜索条件，或从侧栏中选择其他快捷入口。"
    },
    "title": "还没有文件",
    "body": "当有人为记录添加文件或填写文件字段时，文件会出现在这里。",
    "library": "这里还没有上传任何文件。"
  },
  "loadMore": "加载更多文件",
  "usage": {
    "label": "已用存储",
    "used": "已用 {size}",
    "count": "{count, plural, other {# 个文件}}",
    "diskLabel": "已用空间",
    "ofDisk": "此磁盘已用 {used}，共 {size}"
  },
  "rail": {
    "label": "文件快捷入口",
    "byTable": "按数据表",
    "byDestination": "按存储目标",
    "byConnection": "按连接"
  },
  "preset": {
    "all": "全部文件",
    "unattached": "尚未使用",
    "trash": "回收站",
    "recent": "最近",
    "unattachedHelp": "没有被任何记录使用的上传文件。{hours} 小时后会移到回收站。",
    "library": "在此上传"
  },
  "column": {
    "name": "文件",
    "size": "大小",
    "attachedTo": "所属记录",
    "destination": "存储目标",
    "added": "添加时间",
    "actions": "操作"
  },
  "row": {
    "unattached": "尚未使用",
    "localDestination": "本服务器的磁盘",
    "noRecord": "不在任何记录上",
    "uploadedHere": "在此上传"
  },
  "action": {
    "restore": "恢复",
    "download": "下载",
    "deleteNamed": "删除 {name}",
    "delete": "删除"
  },
  "drawer": {
    "none": "无",
    "subtitle": "{size} · {type}",
    "destination": "存储目标",
    "attachedTo": "所属记录",
    "uploadedBy": "上传者",
    "added": "添加时间",
    "attachedAt": "开始使用于",
    "trashedAt": "移入回收站时间",
    "id": "文件 ID",
    "checksum": "校验和",
    "previewTitle": "{name} 的预览",
    "previewNone": "此类文件无法预览。",
    "previewTrashed": "回收站中的文件无法预览。",
    "previewFailed": "无法在此显示该文件。请下载后打开。",
    "previewTruncated": "仅显示前 {size}。"
  },
  "view": {
    "label": "文件的显示方式",
    "grid": "网格",
    "list": "列表"
  },
  "upload": {
    "open": "上传",
    "title": "上传文件",
    "subtitle": "向此服务器添加文件。",
    "connection": "它们属于哪个连接",
    "drop": "将文件拖到此处",
    "browse": "浏览你的电脑",
    "sending": "正在上传",
    "cancelOne": "取消 {name}",
    "removeOne": "移除 {name}",
    "complete": "上传完成",
    "completeBody": "这些文件现在已在文件库中。在记录的字段中点“选择已有图片…”即可添加。记录会得到一份自己的副本。",
    "send": "{count, plural, other {上传 # 个文件}}",
    "done": "完成",
    "failed": "失败",
    "cancelled": "已取消"
  },
  "publicUploads": {
    "notice": {
      "quota": {
        "title": "您的表单收到的文件正在被拒绝",
        "body": "访客随表单发送、正在等待提交回复的文件已占满为其预留的空间（{gb} GB）。文件被提交或过期后空间会自动释放，您也可以在设置中提高上限。"
      },
      "quotaColumns": {
        "title": "客户上传的文件正在被拒绝",
        "body": "客户为您的应用上传、正在等待下单的文件已占满为其预留的空间（{gb} GB）。客户下单或文件过期后空间会自动释放，您也可以在设置中提高上限。"
      },
      "cap": {
        "title": "一位访客发送的文件过多",
        "body": "一个网络地址在一天内发送了 {n} 个文件，已达上限。在明天之前，它发送的文件都会被拒绝。"
      },
      "bytes": {
        "title": "一位访客发送的数据过多",
        "body": "一个网络地址在一天内发送了 {mb} MB 的文件，已达上限。在明天之前，它发送的文件都会被拒绝。"
      }
    }
  },
  "originals": {
    "notice": {
      "title": "{number} 的文档未生成",
      "failed": "文档无法生成，因此没有人收到它。请打开该记录查看原因，然后重新生成。",
      "held": "{reason} 文档尚未发出。解决后请重新生成。",
      "missing": "缺少一份原始文档"
    },
    "taken": {
      "other": "另一条记录的文档已使用编号 {number}。",
      "deleted": "编号 {number} 属于 {date} 的一份文档，其记录已被删除。已开出的编号不会再次使用。"
    },
    "mail": "文档仍在准备中，稍后即可通过链接查看。",
    "waiting": "文档正在准备中，请稍后再试。",
    "first": {
      "says": "本单据所针对的单据 {number} 尚未生成。请先处理那一份。"
    },
    "elsewhere": {
      "title": "{number} 是开给其他人或其他地址的",
      "body": "其记录现在写的是另一个人或另一个地址，或者其链接对应另一个地址或没有对应地址，因此索取该文档的人没有得到。如果是同一个人，请打开该文档并自行发送给对方。如果不是，请把记录改回当初开具的对象，或将其作废并重新开具。",
      "says": "文档 {number} 当初开具的对象与其记录现在所写的不是同一人。请先把记录改回当初的对象。"
    },
    "notIssued": "尚未开具。请先更正以下问题："
  }
} as const;
