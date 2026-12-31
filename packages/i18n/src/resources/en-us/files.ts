// SPDX-License-Identifier: MIT
/**
 * GENERATED MIRROR of ../../../locales/en-US/files.json — do not edit by hand.
 * The JSON file is the canonical hand-authored bundle;
 * this TS mirror exists so the runtime can bundle a namespace (en-US's eager
 * ones) or chunk-split it (every other locale, and en-US's deferred `studio`)
 * without JSON import attributes (browser + NodeNext safe).
 * Parity is enforced by src/resources/parity.test.ts. Regenerate with
 * scripts/gen-resources.mjs.
 */
export default {
  "toast": {
    "restored": "{name} was restored",
    "restoreFailed": "Could not restore this file",
    "trashed": "{name} was moved to the trash",
    "trashFailed": "Could not move this file to the trash"
  },
  "title": "Files",
  "subtitle": "Every file on this server: the ones on records, and the library. And where each one is kept.",
  "search": "Search by file name",
  "trash": {
    "notice": {
      "title": "The trash empties itself",
      "body": "A trashed file is removed, bytes and all, once this server's retention window has passed. Restore anything you still need before then."
    }
  },
  "listFailed": {
    "title": "Could not load these files"
  },
  "empty": {
    "filtered": {
      "title": "Nothing here",
      "body": "Clear the search, or pick another shortcut from the rail."
    },
    "title": "No files yet",
    "body": "Files land here when someone adds one to a record or fills a file field.",
    "library": "Nothing uploaded here yet."
  },
  "loadMore": "Load more files",
  "usage": {
    "label": "Storage in use",
    "used": "{size} used",
    "count": "{count, plural, one {# file} other {# files}}",
    "diskLabel": "Disk in use",
    "ofDisk": "{used} of {size} on this disk"
  },
  "rail": {
    "label": "File shortcuts",
    "byTable": "By table",
    "byDestination": "By destination",
    "byConnection": "By connection"
  },
  "preset": {
    "all": "All files",
    "unattached": "Not used yet",
    "trash": "Trash",
    "recent": "Recent",
    "unattachedHelp": "Uploads no record took. They go to the trash after {hours} hours.",
    "library": "Uploaded here"
  },
  "column": {
    "name": "File",
    "size": "Size",
    "attachedTo": "On record",
    "destination": "Destination",
    "added": "Added",
    "actions": "Actions"
  },
  "row": {
    "unattached": "Not used yet",
    "localDestination": "This server's disk",
    "noRecord": "Not on a record",
    "uploadedHere": "Uploaded here"
  },
  "action": {
    "restore": "Restore",
    "download": "Download",
    "deleteNamed": "Delete {name}",
    "delete": "Delete"
  },
  "drawer": {
    "none": "None",
    "subtitle": "{size} · {type}",
    "destination": "Destination",
    "attachedTo": "On record",
    "uploadedBy": "Uploaded by",
    "added": "Added",
    "attachedAt": "In use since",
    "trashedAt": "Moved to trash",
    "id": "File id",
    "checksum": "Checksum",
    "previewTitle": "Preview of {name}",
    "previewNone": "There is no preview for this kind of file.",
    "previewTrashed": "A file in the trash cannot be previewed.",
    "previewFailed": "This file could not be shown here. Download it to open it.",
    "previewTruncated": "Showing the first {size}."
  },
  "view": {
    "label": "How files are shown",
    "grid": "Grid",
    "list": "List"
  },
  "upload": {
    "open": "Upload",
    "title": "Upload files",
    "subtitle": "Add files to this server.",
    "connection": "Which connection these belong to",
    "drop": "Drag files here",
    "browse": "Browse your computer",
    "sending": "Uploading",
    "cancelOne": "Cancel {name}",
    "removeOne": "Remove {name}",
    "complete": "Upload complete",
    "completeBody": "These files are in the library now. Add one to a record with Choose existing… in its field. The record gets its own copy.",
    "send": "{count, plural, one {Upload # file} other {Upload # files}}",
    "done": "Done",
    "failed": "Failed",
    "cancelled": "Cancelled"
  },
  "publicUploads": {
    "notice": {
      "quota": {
        "title": "Files from your forms are being refused",
        "body": "The files strangers sent with your forms, waiting for their answers, fill the space set for them ({gb} GB). It frees itself as they are sent or expire, or raise the limit in Settings."
      },
      "quotaColumns": {
        "title": "Customers' files are being refused",
        "body": "The files customers uploaded for your apps, waiting for their orders, fill the space set for them ({gb} GB). It frees itself as they order or the files expire, or raise the limit in Settings."
      },
      "cap": {
        "title": "One visitor sent too many files",
        "body": "A network address sent {n} files in a day, the most allowed. Its next files are refused until tomorrow."
      },
      "bytes": {
        "title": "One visitor sent too much",
        "body": "A network address sent {mb} MB of files in a day, the most allowed. Its next files are refused until tomorrow."
      }
    }
  },
  "originals": {
    "notice": {
      "title": "The document for {number} was not made",
      "failed": "It could not be drawn, so nobody has received it. Open its record to see the reason, then make it again.",
      "held": "{reason} It has not been handed out. Once that is put right, make it again.",
      "missing": "An original document is missing"
    },
    "taken": {
      "other": "Another record’s document has the number {number} already.",
      "deleted": "The number {number} belongs to a document of {date} whose record was deleted. A number that was issued is never given again."
    },
    "mail": "The document is still being prepared. It will be behind the link shortly.",
    "waiting": "The document is being prepared. Try again in a moment.",
    "first": {
      "says": "The document {number}, which this one is written on, has not been made yet. Put that one right first."
    },
    "elsewhere": {
      "title": "{number} was issued to somebody else, or to another address",
      "body": "Its record names somebody else or another address now, or its link belongs to another address or to none, so whoever asked for the document got none. If it is the same person, open the document and send it to them yourself. If not, give the record back to the person it was issued to, or cancel it and issue a new one.",
      "says": "The document {number} was issued to somebody else than its record names now. Give the record back to them first."
    },
    "notIssued": "Not issued yet, and no number was used."
  }
} as const;
