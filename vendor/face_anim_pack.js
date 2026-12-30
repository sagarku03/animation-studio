// Animation Studio — Shared Reusable 2D Facial Expression & Viseme Animation Pack (v3.0)
// Pure zero-dependency ES module (Track-1 decoupled: works across ANY 2D character/creature rig).
// Implements minimal FACS Action Units (14 emotions) + Preston Blair / Rhubarb 6+1 viseme set (X, A-F).

export const FACS_EMOTIONS = {
  neutral:  { eyeOpen: 0.85, pupilScale: 1.00, browY:  0.00, browTilt:  0.00, mouth: 'smile_soft', blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  proud:    { eyeOpen: 0.00, pupilScale: 1.00, browY:  0.16, browTilt:  0.06, mouth: 'smile_bold', blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: true  },
  happy:    { eyeOpen: 0.95, pupilScale: 1.08, browY:  0.14, browTilt:  0.06, mouth: 'smile_big',  blush: 0.40, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: true,  calmArc: false },
  laugh:    { eyeOpen: 0.25, pupilScale: 1.00, browY:  0.22, browTilt:  0.08, mouth: 'laugh_open', blush: 0.55, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: true,  calmArc: false },
  angry:    { eyeOpen: 0.72, pupilScale: 0.88, browY: -0.22, browTilt: -0.72, mouth: 'frown_firm', blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  furious:  { eyeOpen: 0.95, pupilScale: 0.72, browY: -0.32, browTilt: -0.92, mouth: 'shout',      blush: 0.22, tear: 0.0, sweat: 0.0, anger: 1.0, happyArc: false, calmArc: false },
  sad:      { eyeOpen: 0.62, pupilScale: 1.06, browY:  0.16, browTilt:  0.60, mouth: 'frown_soft', blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  cry:      { eyeOpen: 0.35, pupilScale: 1.12, browY:  0.24, browTilt:  0.74, mouth: 'wail',       blush: 0.35, tear: 1.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  shock:    { eyeOpen: 1.25, pupilScale: 0.68, browY:  0.48, browTilt:  0.00, mouth: 'open_o',     blush: 0.00, tear: 0.0, sweat: 0.4, anger: 0.0, happyArc: false, calmArc: false },
  scared:   { eyeOpen: 1.15, pupilScale: 0.62, browY:  0.34, browTilt:  0.52, mouth: 'wavy_tense', blush: 0.00, tear: 0.0, sweat: 0.85,anger: 0.0, happyArc: false, calmArc: false },
  smug:     { eyeOpen: 0.48, pupilScale: 0.95, browY:  0.08, browTilt: -0.30, mouth: 'smirk',      blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  worried:  { eyeOpen: 0.80, pupilScale: 0.96, browY:  0.20, browTilt:  0.56, mouth: 'flat_tilt',  blush: 0.00, tear: 0.0, sweat: 0.65,anger: 0.0, happyArc: false, calmArc: false },
  thinking: { eyeOpen: 0.72, pupilScale: 0.96, browY:  0.16, browTilt: -0.22, mouth: 'small_flat', blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  sleepy:   { eyeOpen: 0.20, pupilScale: 0.92, browY: -0.10, browTilt:  0.10, mouth: 'yawn_soft',  blush: 0.00, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: false, calmArc: false },
  loving:   { eyeOpen: 0.82, pupilScale: 1.20, browY:  0.18, browTilt:  0.18, mouth: 'smile_big',  blush: 0.70, tear: 0.0, sweat: 0.0, anger: 0.0, happyArc: true,  calmArc: false },
};

// Preston Blair / Rhubarb minimal mouth visemes (w, h normalized relative to mouth scale)
export const VISEMES = {
  X: { label: 'rest',      open: 0.00, w: 0.46, h: 0.06, teeth: false, round: false },
  A: { label: 'M/B/P',     open: 0.04, w: 0.42, h: 0.08, teeth: false, round: false },
  B: { label: 'K/S/T/EE',  open: 0.28, w: 0.56, h: 0.24, teeth: true,  round: false },
  C: { label: 'EH/AE',     open: 0.48, w: 0.52, h: 0.38, teeth: true,  round: false },
  D: { label: 'AA wide',   open: 0.82, w: 0.50, h: 0.62, teeth: true,  round: false },
  E: { label: 'OH/AO',     open: 0.64, w: 0.34, h: 0.54, teeth: false, round: true  },
  F: { label: 'OO/W/U',    open: 0.36, w: 0.24, h: 0.30, teeth: false, round: true  },
};

/**
 * Irregular deterministic auto-blink (0 = open, 1 = closed) so sibling characters never blink in lockstep.
 */
export function computeAutoBlink(tSec, seed = 1, period = 3.4) {
  const offset = ((Math.abs(Math.sin(seed * 12.9898)) * 43758.5453) % 1) * period;
  const phase = (tSec + offset) % period;
  if (phase > period - 0.14) return 1;
  return 0;
}

/**
 * Sample a viseme track emitted by studio_align_voice_pauses() -> returns 'X'|'A'|'B'|'C'|'D'|'E'|'F'.
 */
export function sampleVisemeTrack(track, tSec) {
  if (!Array.isArray(track) || !track.length) return 'X';
  for (let i = 0; i < track.length; i++) {
    const cue = track[i];
    if (tSec >= cue.t_start && tSec <= cue.t_end) {
      return VISEMES[cue.viseme] ? cue.viseme : 'X';
    }
  }
  return 'X';
}

/**
 * Draws eyes, brows, micro-overlays & emotion/viseme mouth centered at (0, 0) in local head coordinates.
 * Reusable across all human body presets, hairstyles, and turnaround angles.
 */
export function drawFacePack2D(ctx, cfg = {}) {
  const {
    expr = 'neutral',
    viseme = null,     // null | 'X'|'A'|'B'|'C'|'D'|'E'|'F' (overrides emotion mouth when speaking)
    blink = 0,
    gazeX = 0,
    gazeY = 0,
    eyeSpread = 48,
    eyeY = 0,
    mouthY = 58,
    scale = 1.0,
    isSide = false,
    faceShiftX = 0,
    ink = '#250e47',
    mouthInner = '#5a1e38',
    tongueColor = '#df6f7d',
    strokeBoost = 1.0,
  } = cfg;

  const em = FACS_EMOTIONS[expr] || FACS_EMOTIONS.neutral;
  ctx.save();
  ctx.scale(scale, scale);
  ctx.lineCap = 'round';
  ctx.lineJoin = 'round';

  const eyeCoords = isSide
    ? [faceShiftX + 22]
    : [-eyeSpread + faceShiftX, eyeSpread + faceShiftX * 0.65];

  // Blush cheeks
  if (em.blush > 0.05) {
    ctx.fillStyle = `rgba(235, 118, 134, ${em.blush * 0.42})`;
    for (const ex of eyeCoords) {
      ctx.beginPath();
      ctx.ellipse(ex + (isSide ? 10 : (ex < 0 ? -12 : 12)), eyeY + 34, 20, 10, 0, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Eyes & eyebrows
  for (let idx = 0; idx < eyeCoords.length; idx++) {
    const ex = eyeCoords[idx];
    const sideSign = isSide ? 1 : (idx === 0 ? -1 : 1);
    // Negative browTilt (angry/furious) slopes INNER corner DOWN (\ /); positive (sad/worried) slopes INNER corner UP (/ \)
    const bt = em.browTilt * 16 * sideSign;
    const by = eyeY - 38 - em.browY * 22;

    ctx.strokeStyle = ink;
    ctx.lineWidth = 8.8 * strokeBoost;
    ctx.beginPath();
    ctx.moveTo(ex - 25, by - bt);
    ctx.quadraticCurveTo(ex, by - 9 - Math.abs(em.browY) * 8, ex + 25, by + bt);
    ctx.stroke();

    if (blink > 0.5) {
      ctx.lineWidth = 9.2 * strokeBoost;
      ctx.beginPath();
      ctx.moveTo(ex - 24, eyeY + 4);
      ctx.quadraticCurveTo(ex, eyeY + 15, ex + 24, eyeY + 4);
      ctx.stroke();
    } else if (em.calmArc) {
      // Bold plush-toon serene closed eyes (content downward smile curve!)
      ctx.lineWidth = 10.6 * strokeBoost;
      ctx.beginPath();
      ctx.moveTo(ex - 28, eyeY - 2);
      ctx.quadraticCurveTo(ex, eyeY + 15, ex + 28, eyeY - 2);
      ctx.stroke();
    } else if (em.happyArc) {
      ctx.lineWidth = 9.2 * strokeBoost;
      ctx.beginPath();
      ctx.arc(ex, eyeY + 12, 18, Math.PI * 1.12, Math.PI * 1.88);
      ctx.stroke();
    } else {
      const rx = isSide ? 12 : 15;
      const ry = Math.max(4, 17 * em.eyeOpen);
      // Crisp sclera on wide/shock eyes
      if (em.eyeOpen > 1.0) {
        ctx.fillStyle = '#ffffff';
        ctx.beginPath();
        ctx.ellipse(ex, eyeY + 2, rx * 1.25, ry * 1.15, 0, 0, Math.PI * 2);
        ctx.fill();
        ctx.lineWidth = 4.5;
        ctx.strokeStyle = ink;
        ctx.stroke();
      }
      ctx.fillStyle = '#201630';
      ctx.beginPath();
      ctx.ellipse(ex + gazeX * 6, eyeY + 2 + gazeY * 5, rx * em.pupilScale, ry * em.pupilScale, 0, 0, Math.PI * 2);
      ctx.fill();
      // Catchlight sparkle
      ctx.fillStyle = '#ffffff';
      ctx.beginPath();
      ctx.arc(ex - 4 + gazeX * 6, eyeY - 4 + gazeY * 5, Math.max(2.5, 4.5 * em.pupilScale), 0, Math.PI * 2);
      ctx.fill();
    }

    // Tears for crying mood
    if (em.tear > 0.1) {
      ctx.fillStyle = '#6ec8f2';
      ctx.beginPath();
      ctx.ellipse(ex + sideSign * 6, eyeY + 24, 5, 11, sideSign * -0.15, 0, Math.PI * 2);
      ctx.fill();
    }
  }

  // Sweat drop / anger vein overlays
  if (em.sweat > 0.15 && !isSide) {
    ctx.fillStyle = '#7ad4ff';
    ctx.strokeStyle = ink;
    ctx.lineWidth = 3.5;
    ctx.beginPath();
    ctx.ellipse(eyeSpread + 42, eyeY - 30, 8, 13, 0.18, 0, Math.PI * 2);
    ctx.fill();
    ctx.stroke();
  }
  if (em.anger > 0.3 && !isSide) {
    ctx.strokeStyle = '#d94545';
    ctx.lineWidth = 4.5;
    const ax = eyeSpread + 34, ay = eyeY - 56;
    ctx.beginPath();
    ctx.moveTo(ax - 9, ay - 3); ctx.quadraticCurveTo(ax, ay, ax - 3, ay - 9);
    ctx.moveTo(ax + 9, ay - 3); ctx.quadraticCurveTo(ax, ay, ax + 3, ay - 9);
    ctx.moveTo(ax - 9, ay + 3); ctx.quadraticCurveTo(ax, ay, ax - 3, ay + 9);
    ctx.moveTo(ax + 9, ay + 3); ctx.quadraticCurveTo(ax, ay, ax + 3, ay + 9);
    ctx.stroke();
  }

  // Mouth (viseme track takes priority during speech!)
  const mx = isSide ? faceShiftX + 34 : faceShiftX * 0.72;
  ctx.strokeStyle = ink;
  ctx.lineWidth = 7.0;

  if (viseme && VISEMES[viseme] && viseme !== 'X') {
    const v = VISEMES[viseme];
    const mw = (isSide ? 0.72 : 1.0) * v.w * 46;
    const mh = v.h * 34;
    if (v.open < 0.08) {
      ctx.beginPath();
      ctx.moveTo(mx - mw, mouthY);
      ctx.lineTo(mx + mw, mouthY);
      ctx.stroke();
    } else {
      const mouthPath = () => {
        ctx.beginPath();
        if (v.round) {
          ctx.ellipse(mx, mouthY + 2, mw, mh, 0, 0, Math.PI * 2);
        } else {
          ctx.roundRect(mx - mw, mouthY - mh * 0.65, mw * 2, mh * 1.45, Math.min(mw, mh * 0.9));
        }
      };
      ctx.fillStyle = mouthInner;
      mouthPath();
      ctx.fill();
      ctx.save();
      mouthPath();
      ctx.clip();
      if (v.teeth) {
        ctx.fillStyle = '#fcfcfd';
        ctx.fillRect(mx - mw * 0.85, mouthY - mh * 0.65, mw * 1.70, Math.min(9, mh * 0.38));
      }
      ctx.fillStyle = tongueColor;
      ctx.beginPath();
      ctx.ellipse(mx, mouthY + mh * 0.46, mw * 0.62, Math.max(3, mh * 0.34), 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      // Stroke the OUTER mouth silhouette cleanly (not the tongue!)
      ctx.strokeStyle = ink;
      mouthPath();
      ctx.stroke();
    }
  } else {
    const m = em.mouth;
    if (m === 'smile_big' || m === 'laugh_open') {
      const smilePath = () => {
        ctx.beginPath();
        ctx.arc(mx, mouthY - 4, m === 'laugh_open' ? 28 : 22, 0.08, Math.PI - 0.08);
        ctx.closePath();
      };
      ctx.fillStyle = mouthInner;
      smilePath();
      ctx.fill();
      ctx.save();
      smilePath();
      ctx.clip();
      ctx.fillStyle = tongueColor;
      ctx.beginPath();
      ctx.ellipse(mx, mouthY + (m === 'laugh_open' ? 14 : 9), 13, 7, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.restore();
      ctx.strokeStyle = ink;
      smilePath();
      ctx.stroke();
    } else if (m === 'open_o' || m === 'wail' || m === 'shout' || m === 'yawn_soft') {
      const rw = m === 'open_o' ? 14 : 21;
      const rh = m === 'shout' ? 20 : 17;
      ctx.fillStyle = mouthInner;
      ctx.beginPath();
      ctx.ellipse(mx, mouthY + 4, rw, rh, 0, 0, Math.PI * 2);
      ctx.fill();
      ctx.stroke();
    } else if (m === 'frown_firm' || m === 'frown_soft') {
      ctx.beginPath();
      ctx.moveTo(mx - 20, mouthY + 10);
      ctx.quadraticCurveTo(mx, mouthY - (m === 'frown_firm' ? 12 : 6), mx + 20, mouthY + 10);
      ctx.stroke();
    } else if (m === 'smirk') {
      ctx.beginPath();
      ctx.moveTo(mx - 14, mouthY + 4);
      ctx.quadraticCurveTo(mx + 6, mouthY + 6, mx + 22, mouthY - 7);
      ctx.stroke();
    } else if (m === 'wavy_tense') {
      ctx.beginPath();
      ctx.moveTo(mx - 22, mouthY + 4);
      ctx.quadraticCurveTo(mx - 11, mouthY - 6, mx, mouthY + 4);
      ctx.quadraticCurveTo(mx + 11, mouthY + 12, mx + 22, mouthY + 2);
      ctx.stroke();
    } else if (m === 'flat_tilt' || m === 'small_flat') {
      const half = m === 'small_flat' ? 12 : 18;
      ctx.beginPath();
      ctx.moveTo(mx - half, mouthY + 2);
      ctx.lineTo(mx + half, mouthY + (m === 'flat_tilt' ? -4 : 2));
      ctx.stroke();
    } else if (m === 'smile_bold') {
      ctx.lineWidth = 11.2 * strokeBoost;
      ctx.beginPath();
      ctx.moveTo(mx - 26, mouthY - 6);
      ctx.quadraticCurveTo(mx, mouthY + 18, mx + 26, mouthY - 6);
      ctx.stroke();
    } else {
      ctx.lineWidth = 8.6 * strokeBoost;
      ctx.beginPath();
      ctx.moveTo(mx - 20, mouthY);
      ctx.quadraticCurveTo(mx, mouthY + 14, mx + 20, mouthY);
      ctx.stroke();
    }
  }
  ctx.restore();
}
