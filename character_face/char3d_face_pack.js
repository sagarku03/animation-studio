// ============================================================================
// TOI v9.0 Compatibility Facade — OLD 1,243-line Legacy Renderer REMOVED!
// All active & default 3D character faces route straight to `createToiFaceController`
// inside `./face_pack_v2.js` (zero old white-sclera/dot-eye rendering remains!).
// ============================================================================

import {
  createToiFaceController,
  drawFaceStateToCanvas,
  EXPRESSION_PRESETS,
  EXPRESSION_NAMES,
  resolveExpression,
} from './face_pack_v2.js';

export const FACE_EXPRESSIONS_3D = EXPRESSION_PRESETS;
export const FACE_EXPR_NAMES = EXPRESSION_NAMES;
export const resolveExprName = resolveExpression;

export function renderFaceCanvas3D(ctx, state, opts = {}) {
  return drawFaceStateToCanvas(ctx, state || EXPRESSION_PRESETS.neutral, opts, opts.tSec || 0);
}

export function createFaceAnimator3D(THREE, opts = {}) {
  return createToiFaceController(THREE, opts);
}
