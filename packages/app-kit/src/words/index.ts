// SPDX-License-Identifier: MIT
/**
 * The words helpers an app's tests and commands share: the `translations/`
 * folder (read, write, re-file, `drift`), the review ledger, the check that the
 * server takes the folder, and the deferred-translation ledger. Node only.
 *
 * The `en()` marker is here too, for tests; a screen imports it from
 * `words/en`, which has no Node import.
 */
export { en, type Translated, type Untranslated } from './en.js';
export {
  DIR,
  ENGLISH,
  FORMAT,
  LANGUAGES,
  PARTS,
  SCREEN_PARTS,
  emptyWords,
  folderFiles,
  jsonText,
  languagesOf,
  mergeWords,
  readFolder,
  withoutAddOnPrefix,
  writeFiles,
  writeFolder,
  type ByTag,
  type Files,
  type Folder,
  type FolderIndex,
  type IndexLists,
  type Part,
  type Plural,
  type ScreenPart,
  type WordMap,
  type Words,
} from './folder.js';
export { keyStarts, partsFromSource, partsOf, sideOf, sourceFiles, type PartsOf, type ScanOptions, type Side, type Sides, type SourceText } from './parts.js';
export { PLURAL_ORDER, inLanguageForms, inLanguagesForms, pipeForms } from './pipe.js';
export {
  STATUS_DIR,
  acrossLanguages,
  copyFiles,
  fingerprint,
  pinned,
  read as readStatus,
  statusFiles,
  withCopy,
  type Pins,
  type StatusConfig,
  type SurfacesLedger,
} from './status.js';
export {
  FOLDER_WORDS,
  drift,
  partsByArea,
  plan,
  screenWords,
  withoutKeys,
  withoutKitLines,
  write,
  type AreaParts,
  type ManifestLayout,
  type ManifestRead,
  type ManifestReader,
  type Plan,
  type ScreenLayout,
  type ScreenRead,
  type ScreenReader,
  type ScreenWords,
  type WordsConfig,
} from './convert.js';
export {
  ENGINE_FOLDER_READER,
  checkTranslationsFolder,
  diskReader,
  engineFolderReaderPath,
  engineRoot,
  loadFolderReader,
  said,
  strayFiles,
  type FolderCheck,
  type FolderProblem,
  type FolderReader,
  type PackageFileReader,
  type ReadFolderResult,
} from './check.js';
export { DEFAULT_OUT as UNTRANSLATED_OUT, DEFAULT_ROOT as UNTRANSLATED_ROOT, ledger as untranslatedLedger, maskNonCode, scan as scanUntranslated, serialize, type UntranslatedLedger } from './untranslated.js';
