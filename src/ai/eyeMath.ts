/** Pure eyelid maths, separate from the camera so it can be tested. */
const clamp = (x: number) => Math.min(1, Math.max(0, x));
const at = (sorted: number[], q: number) => sorted[Math.min(sorted.length - 1, Math.floor(q * sorted.length))]!;

export interface LidCalibrator {
  /** Feed one raw blink score (0 open .. 1 shut). Returns lid openness 0 closed .. 1 open. */
  push(blink: number, seconds: number): number;
}

/** Learns one eye's open and shut levels: from the first `learn` seconds, then keeps widening as it sees more. */
export function createLidCalibrator(learn = 2): LidCalibrator {
  let open = 0.12, shut = 0.6, start = -1, done = false;
  const seen: number[] = [];
  return {
    push(blink, seconds) {
      if (start < 0) start = seconds;
      if (!done) {
        seen.push(blink);
        if (seconds - start >= learn && seen.length >= 8) {
          const s = [...seen].sort((a, b) => a - b);
          // Eyes are open for most of any two seconds; a blink, if there was one, shows the shut level.
          open = Math.min(0.45, at(s, 0.4));
          const top = at(s, 0.97);
          shut = top > open + 0.3 ? top : Math.max(0.5, open + 0.35);
          done = true;
        }
      } else {
        if (blink > shut) shut += (blink - shut) * 0.2;
        if (blink < open) open += (blink - open) * 0.05;
      }
      // Small dead zones, so resting eyes read as fully open and a real wink as fully shut.
      const shutness = (blink - open) / Math.max(0.2, shut - open);
      return 1 - clamp((shutness - 0.15) / 0.65);
    },
  };
}

/** Winking drags the other lid down a little. Remove part of the stronger eye's pull from the weaker one. */
export function unlink(left: number, right: number): [number, number] {
  const pull = 0.35 * Math.abs(left - right);
  return left > right ? [left, Math.max(0, right - pull)] : [Math.max(0, left - pull), right];
}

/**
 * Head roll in radians from the face matrix. Positive = head tilts toward the player's LEFT shoulder,
 * the same sign as three.js camera.rotation.z. The eye line (image pixels, unmirrored) settles the sign,
 * so the matrix layout does not matter.
 */
export function rollFrom(matrix: ArrayLike<number> | null, eyeDx: number, eyeDy: number): number {
  const line = Math.atan2(eyeDy, eyeDx);
  if (!matrix || matrix.length < 16) return line;
  const m = Math.abs(Math.atan2(matrix[1]!, matrix[0]!));
  return Number.isFinite(m) && m < Math.PI / 2 ? m * (Math.sign(line) || 1) : line;
}
