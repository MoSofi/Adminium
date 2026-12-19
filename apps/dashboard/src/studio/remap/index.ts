// SPDX-License-Identifier: MIT
/**
 * Studio schema remap editor. Route contract: the Studio router renders
 * `<RemapEditor connectionId={...} />` at `/studio/:connectionId/remap`.
 */
export { RemapEditor, type RemapEditorProps } from './RemapEditor.js';
export {
  baselineFromRows,
  bufferChanges,
  buildPutDocument,
  overrideKey,
  type OverrideDto,
  type OverridesPutDocument,
  type RemapOverride,
} from './overrides.js';
export { useRemapBuffer, type RemapBuffer } from './useRemapBuffer.js';
