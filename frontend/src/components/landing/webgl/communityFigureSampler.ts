/**
 * Pure procedural sampler for the SevaConnect Phase 3 GPU Particle Community Figure:
 * three linked volunteer figures holding hands beneath a central glowing heart arch.
 *
 * Zero external image assets or copied geometry. Provides both:
 * - Browser offscreen <canvas> weighted sampler (`sampleCommunityFigureFromCanvas`)
 * - Deterministic pure-math fallback (`sampleCommunityFigurePure`) for Node tests & SSR
 */

export const COMMUNITY_DESKTOP_PARTICLE_COUNT = 38_000;
export const COMMUNITY_MOBILE_PARTICLE_COUNT = 8_000;
export const COMMUNITY_TRAIL_COUNT = 6;
export const MAX_COMMUNITY_TILT_RAD = (6 * Math.PI) / 180;

// Brand palette RGB tuples in [0, 1] — strictly crisp white (#F5F7F7), teal (#3FBFAD), orange (#F28C28)
export const COMMUNITY_PALETTE = {
  white: [0xf5 / 255, 0xf7 / 255, 0xf7 / 255] as const,
  teal: [0x3f / 255, 0xbf / 255, 0xad / 255] as const,
  orange: [0xf2 / 255, 0x8c / 255, 0x28 / 255] as const
} as const;

export interface CommunityFigureAttributes {
  positions: Float32Array;
  colors: Float32Array;
  sizes: Float32Array;
  seeds: Float32Array;
  count: number;
}

export interface CommunityFigureSampleOptions {
  isMobile?: boolean;
  count?: number;
  seed?: number;
}

// World-space bounding frame used identically by canvas & pure-math samplers
const WORLD_X_HALF = 2.45;
const WORLD_Y_MIN = -1.95;
const WORLD_Y_MAX = 2.42;
const CANVAS_W = 512;
const CANVAS_H = 460;

// Shared sculptural layout constants (in normalized world units)
const HEART_CENTER_X = 0;
const HEART_CENTER_Y = 1.38;
const HEART_SCALE = 0.56;

const ARCH_CENTER_Y = 0.58;
const ARCH_RX = 1.94;
const ARCH_RY = 1.56;

const CLASP_LEFT = { x: -0.62, y: -0.06 };
const CLASP_RIGHT = { x: 0.62, y: -0.06 };

interface FigureSpec {
  cx: number;
  headY: number;
  headR: number;
  shoulderY: number;
  shoulderHW: number;
  hipY: number;
  hipHW: number;
  footY: number;
  footSpread: number;
  legBaseR: number;
  depthScale: number;
  leftHand: { x: number; y: number };
  leftElbow: { x: number; y: number };
  rightHand: { x: number; y: number };
  rightElbow: { x: number; y: number };
}

const FIGURES: readonly FigureSpec[] = [
  // Center hero volunteer (slightly taller, bridging both sides)
  {
    cx: 0,
    headY: 0.46,
    headR: 0.215,
    shoulderY: 0.14,
    shoulderHW: 0.30,
    hipY: -0.45,
    hipHW: 0.21,
    footY: -1.60,
    footSpread: 0.175,
    legBaseR: 0.095,
    depthScale: 1.0,
    leftElbow: { x: -0.44, y: -0.03 },
    leftHand: CLASP_LEFT,
    rightElbow: { x: 0.44, y: -0.03 },
    rightHand: CLASP_RIGHT
  },
  // Left volunteer (inner hand clasped, outer arm raised to embrace the arch)
  {
    cx: -1.08,
    headY: 0.29,
    headR: 0.185,
    shoulderY: 0.01,
    shoulderHW: 0.245,
    hipY: -0.52,
    hipHW: 0.175,
    footY: -1.52,
    footSpread: 0.15,
    legBaseR: 0.082,
    depthScale: 0.86,
    leftElbow: { x: -1.55, y: 0.20 },
    leftHand: { x: -1.80, y: 0.62 },
    rightElbow: { x: -0.78, y: -0.08 },
    rightHand: CLASP_LEFT
  },
  // Right volunteer (mirror with gentle organic variation)
  {
    cx: 1.08,
    headY: 0.30,
    headR: 0.185,
    shoulderY: 0.02,
    shoulderHW: 0.245,
    hipY: -0.51,
    hipHW: 0.175,
    footY: -1.52,
    footSpread: 0.15,
    legBaseR: 0.082,
    depthScale: 0.86,
    leftElbow: { x: 0.78, y: -0.07 },
    leftHand: CLASP_RIGHT,
    rightElbow: { x: 1.55, y: 0.22 },
    rightHand: { x: 1.80, y: 0.64 }
  }
];

export function getCommunityParticleCount(isMobile: boolean): number {
  return isMobile ? COMMUNITY_MOBILE_PARTICLE_COUNT : COMMUNITY_DESKTOP_PARTICLE_COUNT;
}

/** Deterministic fast PRNG (Mulberry32) */
function createRng(seed: number): () => number {
  let state = seed >>> 0;
  return () => {
    state = (state + 0x6d2b79f5) >>> 0;
    let t = Math.imul(state ^ (state >>> 15), 1 | state);
    t = (t + Math.imul(t ^ (t >>> 7), 61 | t)) ^ t;
    return ((t ^ (t >>> 14)) >>> 0) / 4294967296;
  };
}

function clamp01(value: number): number {
  if (value <= 0) return 0;
  if (value >= 1) return 1;
  return value;
}

function lerp(a: number, b: number, t: number): number {
  return a + (b - a) * t;
}

function writeColor(
  colors: Float32Array,
  idx: number,
  a: readonly [number, number, number],
  b: readonly [number, number, number],
  t: number,
  brightness = 1
): void {
  const k = clamp01(t);
  const base = idx * 3;
  colors[base] = clamp01(lerp(a[0], b[0], k) * brightness);
  colors[base + 1] = clamp01(lerp(a[1], b[1], k) * brightness);
  colors[base + 2] = clamp01(lerp(a[2], b[2], k) * brightness);
}

/** Classic parametric heart curve normalized around origin, pointing down at bottom */
function heartPoint(t: number, radial = 1): { x: number; y: number } {
  const st = Math.sin(t);
  const x = (16 * st * st * st) / 16;
  const y =
    (13 * Math.cos(t) -
      5 * Math.cos(2 * t) -
      2 * Math.cos(3 * t) -
      Math.cos(4 * t) +
      2.5) /
    16;
  return {
    x: HEART_CENTER_X + x * HEART_SCALE * radial,
    y: HEART_CENTER_Y + y * HEART_SCALE * radial
  };
}

/** Quadratic Bezier evaluation */
function quadBezier(
  ax: number,
  ay: number,
  bx: number,
  by: number,
  cx: number,
  cy: number,
  t: number
): { x: number; y: number } {
  const inv = 1 - t;
  return {
    x: inv * inv * ax + 2 * inv * t * bx + t * t * cx,
    y: inv * inv * ay + 2 * inv * t * by + t * t * cy
  };
}

/** Convert world XY -> offscreen canvas pixel XY */
function worldToCanvas(wx: number, wy: number): { x: number; y: number } {
  const u = (wx + WORLD_X_HALF) / (WORLD_X_HALF * 2);
  const v = (WORLD_Y_MAX - wy) / (WORLD_Y_MAX - WORLD_Y_MIN);
  return { x: u * CANVAS_W, y: v * CANVAS_H };
}

/** Convert offscreen canvas pixel XY -> world XY */
function canvasToWorld(px: number, py: number): { x: number; y: number } {
  const u = px / CANVAS_W;
  const v = py / CANVAS_H;
  return {
    x: -WORLD_X_HALF + u * (WORLD_X_HALF * 2),
    y: WORLD_Y_MAX - v * (WORLD_Y_MAX - WORLD_Y_MIN)
  };
}

function worldScaleToCanvas(len: number): number {
  return (len / (WORLD_X_HALF * 2)) * CANVAS_W;
}

/**
 * Pure non-DOM community figure generator (deterministic, runs in Node unit tests and SSR).
 * Returns exact Float32Array attributes for `count` particles.
 */
export function sampleCommunityFigurePure(
  count: number,
  seed = 20261220
): CommunityFigureAttributes {
  const safeCount = Math.max(1, Math.floor(count));
  const positions = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const sizes = new Float32Array(safeCount);
  const seeds = new Float32Array(safeCount);
  const rng = createRng(seed);

  const heartCount = Math.round(safeCount * 0.19);
  const archCount = Math.round(safeCount * 0.16);
  const claspCount = Math.round(safeCount * 0.06);
  const baseArcCount = Math.round(safeCount * 0.05);
  const auraCount = Math.round(safeCount * 0.04);
  const figureTotal = Math.max(
    1,
    safeCount - heartCount - archCount - claspCount - baseArcCount - auraCount
  );

  // Distribute figure particles: center figure gets slightly higher sculptural density
  const figureCounts = [
    Math.round(figureTotal * 0.39),
    Math.round(figureTotal * 0.305),
    0
  ];
  figureCounts[2] = Math.max(0, figureTotal - figureCounts[0] - figureCounts[1]);

  let cursor = 0;

  const pushParticle = (
    x: number,
    y: number,
    z: number,
    size: number,
    colorA: readonly [number, number, number],
    colorB: readonly [number, number, number],
    blendT: number,
    brightness = 1
  ) => {
    if (cursor >= safeCount) return;
    const i3 = cursor * 3;
    positions[i3] = x;
    positions[i3 + 1] = y;
    positions[i3 + 2] = z;
    writeColor(colors, cursor, colorA, colorB, blendT, brightness);
    sizes[cursor] = size;
    seeds[cursor] = rng();
    cursor++;
  };

  // 1. Central glowing 3D pillowy heart above the volunteers
  for (let i = 0; i < heartCount; i++) {
    const t = rng() * Math.PI * 2;
    const isRim = rng() < 0.42;
    const radial = isRim ? 0.90 + rng() * 0.12 : Math.pow(rng(), 0.42) * 0.94;
    const pt = heartPoint(t, radial);
    const thickness = Math.sqrt(Math.max(0, 1 - radial * radial * 0.92));
    const zSign = rng() < 0.5 ? -1 : 1;
    const z = (isRim ? (rng() - 0.5) * 0.14 : zSign * thickness * (0.14 + rng() * 0.14)) - 0.04;

    // Warm orange rim fading smoothly to luminous crisp white inner glow
    const whiteMix = isRim ? rng() * 0.28 : clamp01(0.32 + (1 - radial) * 0.65);
    const size = isRim ? 1.25 + rng() * 1.15 : 0.95 + rng() * 1.1;
    pushParticle(
      pt.x + (rng() - 0.5) * 0.018,
      pt.y + (rng() - 0.5) * 0.018,
      z,
      size,
      COMMUNITY_PALETTE.orange,
      COMMUNITY_PALETTE.white,
      whiteMix,
      isRim ? 1.05 : 0.96
    );
  }

  // 2. Sweeping protective heart arch & secondary halo ring
  for (let i = 0; i < archCount; i++) {
    const layer = rng();
    const angle = lerp(0.02 * Math.PI, 0.98 * Math.PI, rng());
    const radiusJitter = layer < 0.6 ? (rng() - 0.5) * 0.08 : (rng() - 0.5) * 0.22;
    const scaleLayer = layer < 0.6 ? 1.0 : layer < 0.85 ? 0.905 : 1.085;
    const x = Math.cos(angle) * (ARCH_RX * scaleLayer + radiusJitter);
    const y = ARCH_CENTER_Y + Math.sin(angle) * (ARCH_RY * scaleLayer + radiusJitter * 0.8);
    // Arch curves gently behind the figures for unmistakable 3D parallax
    const z = -0.22 - Math.sin(angle) * 0.14 + (rng() - 0.5) * 0.16;

    // Subtle warm crown glow near top apex around the heart; cool teal/white across sweeping sides
    const apexProx = Math.pow(Math.max(0, Math.sin(angle)), 3.2);
    const useWarm = apexProx > 0.68 && rng() < 0.46;
    const size = layer < 0.6 ? 0.95 + rng() * 1.05 : 0.78 + rng() * 0.85;
    if (useWarm) {
      pushParticle(
        x,
        y,
        z,
        size,
        COMMUNITY_PALETTE.orange,
        COMMUNITY_PALETTE.white,
        0.25 + rng() * 0.55,
        0.95
      );
    } else {
      pushParticle(
        x,
        y,
        z,
        size,
        COMMUNITY_PALETTE.teal,
        COMMUNITY_PALETTE.white,
        0.18 + apexProx * 0.45 + rng() * 0.22,
        layer < 0.6 ? 0.96 : 0.82
      );
    }
  }

  // 3. Three linked volunteer figures (heads, necks, sculpted torsos, arms, grounded legs)
  for (let fIdx = 0; fIdx < FIGURES.length; fIdx++) {
    const f = FIGURES[fIdx];
    const fCount = figureCounts[fIdx];
    const headBudget = Math.round(fCount * 0.18);
    const neckBudget = Math.round(fCount * 0.03);
    const torsoBudget = Math.round(fCount * 0.34);
    const armBudget = Math.round(fCount * 0.21);
    const legBudget = Math.max(1, fCount - headBudget - neckBudget - torsoBudget - armBudget);

    // 3a. Volumetric 3D head
    for (let i = 0; i < headBudget; i++) {
      const u = rng() * 2 - 1;
      const phi = rng() * Math.PI * 2;
      const isShell = rng() < 0.55;
      const radFactor = isShell ? 0.82 + rng() * 0.18 : Math.cbrt(rng()) * 0.92;
      const sinTheta = Math.sqrt(Math.max(0, 1 - u * u));
      const lx = Math.cos(phi) * sinTheta * f.headR * radFactor;
      const ly = u * f.headR * 1.06 * radFactor;
      const lz = Math.sin(phi) * sinTheta * f.headR * 0.85 * f.depthScale * radFactor;
      const rim = clamp01(Math.hypot(lx, ly) / Math.max(0.01, f.headR));
      // Luminous crisp white core with delicate teal outer contour
      pushParticle(
        f.cx + lx,
        f.headY + ly,
        lz + 0.02,
        isShell ? 0.98 + rng() * 0.9 : 0.85 + rng() * 0.8,
        COMMUNITY_PALETTE.white,
        COMMUNITY_PALETTE.teal,
        rim * 0.65,
        0.96
      );
    }

    // 3b. Neck cylinder
    for (let i = 0; i < neckBudget; i++) {
      const t = rng();
      const angle = rng() * Math.PI * 2;
      const r = f.headR * 0.26 * (0.35 + 0.65 * Math.sqrt(rng()));
      const x = f.cx + Math.cos(angle) * r;
      const y = lerp(f.headY - f.headR * 0.92, f.shoulderY, t);
      const z = Math.sin(angle) * r * 0.72 * f.depthScale;
      pushParticle(
        x,
        y,
        z,
        0.85 + rng() * 0.75,
        COMMUNITY_PALETTE.white,
        COMMUNITY_PALETTE.teal,
        0.25 + rng() * 0.35,
        0.92
      );
    }

    // 3c. Sculpted upper torso / tunic silhouette
    for (let i = 0; i < torsoBudget; i++) {
      const v = rng(); // 0 = shoulders, 1 = hips
      const y = lerp(f.shoulderY, f.hipY, v);
      // Graceful athletic/tapered curve widest near upper chest, slightly cinched at waist
      const waistPinch = Math.sin(v * Math.PI) * -0.032;
      const halfW = lerp(f.shoulderHW, f.hipHW, Math.pow(v, 0.85)) + waistPinch;
      const isEdge = rng() < 0.32;
      const xNorm = isEdge ? (rng() < 0.5 ? -1 : 1) * (0.82 + rng() * 0.18) : (rng() * 2 - 1);
      const angleZ = rng() * Math.PI * 2;
      const radialXY = isEdge ? 1 : Math.sqrt(rng());
      const x = f.cx + (isEdge ? xNorm * halfW : Math.cos(angleZ) * halfW * radialXY);
      const depthRadius = halfW * 0.56 * f.depthScale;
      const z = isEdge
        ? (rng() - 0.5) * depthRadius * 0.85
        : Math.sin(angleZ) * depthRadius * radialXY;

      // Height gradient: crisp white near chest/shoulders fading gently toward teal lower waist
      const heightTeal = clamp01(v * 0.72 + Math.abs(xNorm) * 0.28);
      const warmChestGlow = fIdx === 0 && v < 0.36 && Math.abs(xNorm) < 0.45 && rng() < 0.16;
      if (warmChestGlow) {
        pushParticle(
          x,
          y,
          z + 0.04,
          1.05 + rng() * 0.9,
          COMMUNITY_PALETTE.white,
          COMMUNITY_PALETTE.orange,
          0.35 + rng() * 0.45,
          1.0
        );
      } else {
        pushParticle(
          x,
          y,
          z,
          isEdge ? 1.0 + rng() * 0.95 : 0.85 + rng() * 0.85,
          COMMUNITY_PALETTE.white,
          COMMUNITY_PALETTE.teal,
          heightTeal * 0.78,
          isEdge ? 1.0 : 0.91
        );
      }
    }

    // 3d. Two curved arms (inner linked arms + outer raised sweeping arms)
    for (let i = 0; i < armBudget; i++) {
      const isLeft = i % 2 === 0;
      const t = rng();
      const shoulderX = f.cx + (isLeft ? -f.shoulderHW * 0.92 : f.shoulderHW * 0.92);
      const shoulderY = f.shoulderY - 0.03;
      const elbow = isLeft ? f.leftElbow : f.rightElbow;
      const hand = isLeft ? f.leftHand : f.rightHand;
      const spine = quadBezier(shoulderX, shoulderY, elbow.x, elbow.y, hand.x, hand.y, t);
      const armR = lerp(0.088, 0.048, t) * (fIdx === 0 ? 1.05 : 0.96);
      const ang = rng() * Math.PI * 2;
      const rad = armR * (0.35 + 0.65 * Math.sqrt(rng()));
      const isOuterRaised =
        (fIdx === 1 && isLeft) || (fIdx === 2 && !isLeft);

      const x = spine.x + Math.cos(ang) * rad;
      const y = spine.y + Math.sin(ang) * rad * 0.82;
      const z = Math.sin(ang) * rad * 0.85 * f.depthScale + (isOuterRaised ? -0.05 : 0.04);

      if (isOuterRaised) {
        pushParticle(
          x,
          y,
          z,
          0.95 + rng() * 0.9,
          COMMUNITY_PALETTE.teal,
          COMMUNITY_PALETTE.white,
          clamp01(0.28 + (1 - t) * 0.45),
          0.94
        );
      } else {
        // Inner linked arms brighten subtly toward warm white/orange right at the clasped hand
        const claspGlow = t > 0.72 && rng() < 0.42;
        if (claspGlow) {
          pushParticle(
            x,
            y,
            z + 0.05,
            1.0 + rng() * 0.95,
            COMMUNITY_PALETTE.white,
            COMMUNITY_PALETTE.orange,
            (t - 0.65) * 2.1,
            1.02
          );
        } else {
          pushParticle(
            x,
            y,
            z,
            0.92 + rng() * 0.85,
            COMMUNITY_PALETTE.white,
            COMMUNITY_PALETTE.teal,
            clamp01(0.22 + (1 - Math.abs(t - 0.5)) * 0.35),
            0.94
          );
        }
      }
    }

    // 3e. Two unmistakable grounded legs tapering toward stance
    for (let i = 0; i < legBudget; i++) {
      const isLeft = i % 2 === 0;
      const t = rng(); // 0 = hip, 1 = foot
      const hipX = f.cx + (isLeft ? -f.hipHW * 0.48 : f.hipHW * 0.48);
      const footX = f.cx + (isLeft ? -f.footSpread : f.footSpread);
      const xCenter = lerp(hipX, footX, t);
      const y = lerp(f.hipY + 0.03, f.footY, t);
      const legR = lerp(f.legBaseR * 1.15, f.legBaseR * 0.62, Math.pow(t, 0.82));
      const ang = rng() * Math.PI * 2;
      const rad = legR * (rng() < 0.35 ? 0.88 + rng() * 0.14 : Math.sqrt(rng()));
      const x = xCenter + Math.cos(ang) * rad;
      const z = Math.sin(ang) * rad * 0.78 * f.depthScale;

      // Grounded legs transition cleanly from luminous white-teal at thigh to deeper teal near feet
      pushParticle(
        x,
        y,
        z,
        0.88 + rng() * 0.82,
        COMMUNITY_PALETTE.white,
        COMMUNITY_PALETTE.teal,
        clamp01(0.32 + t * 0.65),
        lerp(0.95, 0.72, t)
      );
    }
  }

  // 4. Glowing clasped-hand connection nodes (subtle foreground warm spark)
  for (let i = 0; i < claspCount; i++) {
    const node = i % 2 === 0 ? CLASP_LEFT : CLASP_RIGHT;
    const ang = rng() * Math.PI * 2;
    const rad = Math.pow(rng(), 0.7) * 0.18;
    const x = node.x + Math.cos(ang) * rad;
    const y = node.y + Math.sin(ang) * rad * 0.9;
    const z = 0.09 + (rng() - 0.5) * 0.14;
    pushParticle(
      x,
      y,
      z,
      1.15 + rng() * 1.25,
      COMMUNITY_PALETTE.orange,
      COMMUNITY_PALETTE.white,
      clamp01(1 - rad / 0.18) * 0.82,
      1.04
    );
  }

  // 5. Delicate grounded horizontal wave arc beneath the three figures
  for (let i = 0; i < baseArcCount; i++) {
    const t = rng() * 2 - 1;
    const x = t * 1.62 + (rng() - 0.5) * 0.08;
    const y = -1.62 - (1 - t * t) * 0.11 + (rng() - 0.5) * 0.06;
    const z = (rng() - 0.5) * 0.28;
    pushParticle(
      x,
      y,
      z,
      0.8 + rng() * 0.85,
      COMMUNITY_PALETTE.teal,
      COMMUNITY_PALETTE.white,
      (1 - Math.abs(t)) * 0.45,
      0.75 * (1 - Math.abs(t) * 0.45)
    );
  }

  // 6. Soft atmospheric rim aura fading into #0B0F10
  for (let i = 0; i < auraCount; i++) {
    const ang = rng() * Math.PI * 2;
    const rx = 1.9 + rng() * 0.52;
    const ry = 1.75 + rng() * 0.45;
    const x = Math.cos(ang) * rx;
    const y = 0.22 + Math.sin(ang) * ry;
    const z = -0.35 + (rng() - 0.5) * 0.55;
    const isWarm = Math.sin(ang) > 0.55 && rng() < 0.35;
    pushParticle(
      x,
      y,
      z,
      0.68 + rng() * 0.65,
      isWarm ? COMMUNITY_PALETTE.orange : COMMUNITY_PALETTE.teal,
      COMMUNITY_PALETTE.white,
      0.18 + rng() * 0.25,
      0.58
    );
  }

  // Fill any rounding remainder deterministically inside the heart glow
  while (cursor < safeCount) {
    const pt = heartPoint(rng() * Math.PI * 2, 0.3 + rng() * 0.65);
    pushParticle(
      pt.x,
      pt.y,
      (rng() - 0.5) * 0.14,
      1.0 + rng() * 0.8,
      COMMUNITY_PALETTE.orange,
      COMMUNITY_PALETTE.white,
      0.5,
      0.98
    );
  }

  return { positions, colors, sizes, seeds, count: safeCount };
}

/**
 * Draws the original SevaConnect three-volunteer heart-arch silhouette onto an offscreen canvas
 * using RGB channel weights:
 * - R: warm heart / clasped-hands glow weight
 * - G: core linked volunteer figures density weight
 * - B: outer raised arms / protective halo arch weight
 */
function paintSilhouetteMask(ctx: CanvasRenderingContext2D): void {
  ctx.clearRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.fillStyle = "rgb(0, 0, 0)";
  ctx.fillRect(0, 0, CANVAS_W, CANVAS_H);
  ctx.globalCompositeOperation = "lighter";
  ctx.lineCap = "round";
  ctx.lineJoin = "round";

  // Helper to stroke quadratic curve in world units
  const strokeCurve = (
    ax: number,
    ay: number,
    bx: number,
    by: number,
    cx: number,
    cy: number,
    worldWidth: number,
    color: string
  ) => {
    const p0 = worldToCanvas(ax, ay);
    const p1 = worldToCanvas(bx, by);
    const p2 = worldToCanvas(cx, cy);
    ctx.strokeStyle = color;
    ctx.lineWidth = Math.max(1, worldScaleToCanvas(worldWidth));
    ctx.beginPath();
    ctx.moveTo(p0.x, p0.y);
    ctx.quadraticCurveTo(p1.x, p1.y, p2.x, p2.y);
    ctx.stroke();
  };

  // A. Protective sweeping halo arch (Blue channel = outer halo)
  const archCenter = worldToCanvas(0, ARCH_CENTER_Y);
  const archRxPx = worldScaleToCanvas(ARCH_RX);
  const archRyPx = (ARCH_RY / (WORLD_Y_MAX - WORLD_Y_MIN)) * CANVAS_H;

  ctx.save();
  ctx.translate(archCenter.x, archCenter.y);
  ctx.scale(1, archRyPx / Math.max(1, archRxPx));
  // Primary outer arch
  ctx.strokeStyle = "rgba(30, 85, 225, 0.72)";
  ctx.lineWidth = Math.max(2, worldScaleToCanvas(0.11));
  ctx.beginPath();
  ctx.arc(0, 0, archRxPx, Math.PI * 1.03, Math.PI * 1.97, false);
  ctx.stroke();
  // Inner secondary contour arch
  ctx.strokeStyle = "rgba(18, 60, 175, 0.42)";
  ctx.lineWidth = Math.max(1.5, worldScaleToCanvas(0.055));
  ctx.beginPath();
  ctx.arc(0, 0, archRxPx * 0.905, Math.PI * 1.08, Math.PI * 1.92, false);
  ctx.stroke();
  ctx.restore();

  // Subtle grounded pedestal wave under feet (Blue channel)
  strokeCurve(-1.58, -1.60, 0, -1.78, 1.58, -1.60, 0.085, "rgba(0, 65, 165, 0.48)");

  // B. Central glowing Heart above figures (Red channel = heart warmth)
  ctx.beginPath();
  const steps = 96;
  for (let i = 0; i <= steps; i++) {
    const t = (i / steps) * Math.PI * 2;
    const w = heartPoint(t, 1);
    const p = worldToCanvas(w.x, w.y);
    if (i === 0) ctx.moveTo(p.x, p.y);
    else ctx.lineTo(p.x, p.y);
  }
  ctx.closePath();
  const heartCenter = worldToCanvas(HEART_CENTER_X, HEART_CENTER_Y);
  const heartGrad = ctx.createRadialGradient(
    heartCenter.x,
    heartCenter.y - worldScaleToCanvas(0.05),
    worldScaleToCanvas(0.05),
    heartCenter.x,
    heartCenter.y,
    worldScaleToCanvas(0.68)
  );
  heartGrad.addColorStop(0, "rgba(255, 165, 28, 0.96)");
  heartGrad.addColorStop(0.55, "rgba(245, 88, 12, 0.78)");
  heartGrad.addColorStop(1, "rgba(210, 42, 0, 0.25)");
  ctx.fillStyle = heartGrad;
  ctx.fill();
  ctx.strokeStyle = "rgba(255, 110, 20, 0.92)";
  ctx.lineWidth = Math.max(2, worldScaleToCanvas(0.075));
  ctx.stroke();

  // C. Three linked volunteer figures (Green channel = core figure density)
  for (let fIdx = 0; fIdx < FIGURES.length; fIdx++) {
    const f = FIGURES[fIdx];
    const headP = worldToCanvas(f.cx, f.headY);
    const headRx = worldScaleToCanvas(f.headR);
    const headRy = headRx * 1.07;

    // Head sphere gradient
    const headGrad = ctx.createRadialGradient(
      headP.x,
      headP.y - headRy * 0.15,
      headRx * 0.12,
      headP.x,
      headP.y,
      headRy * 1.05
    );
    headGrad.addColorStop(0, "rgba(0, 255, 120, 0.98)");
    headGrad.addColorStop(0.75, "rgba(0, 225, 145, 0.85)");
    headGrad.addColorStop(1, "rgba(0, 120, 160, 0.3)");
    ctx.fillStyle = headGrad;
    ctx.beginPath();
    ctx.ellipse(headP.x, headP.y, headRx, headRy, 0, 0, Math.PI * 2);
    ctx.fill();

    // Neck
    strokeCurve(
      f.cx,
      f.headY - f.headR * 0.88,
      f.cx,
      (f.headY - f.headR + f.shoulderY) * 0.5,
      f.cx,
      f.shoulderY + 0.02,
      f.headR * 0.46,
      "rgba(0, 210, 120, 0.82)"
    );

    // Sculpted upper torso polygon
    const shL = worldToCanvas(f.cx - f.shoulderHW, f.shoulderY);
    const shR = worldToCanvas(f.cx + f.shoulderHW, f.shoulderY);
    const waL = worldToCanvas(f.cx - f.hipHW * 0.88, lerp(f.shoulderY, f.hipY, 0.58));
    const waR = worldToCanvas(f.cx + f.hipHW * 0.88, lerp(f.shoulderY, f.hipY, 0.58));
    const hiL = worldToCanvas(f.cx - f.hipHW, f.hipY);
    const hiR = worldToCanvas(f.cx + f.hipHW, f.hipY);
    const torsoGrad = ctx.createLinearGradient(shL.x, shL.y, hiL.x, hiL.y);
    torsoGrad.addColorStop(0, fIdx === 0 ? "rgba(65, 255, 115, 0.98)" : "rgba(25, 240, 125, 0.92)");
    torsoGrad.addColorStop(1, "rgba(0, 195, 160, 0.82)");
    ctx.fillStyle = torsoGrad;
    ctx.beginPath();
    ctx.moveTo(shL.x, shL.y);
    ctx.quadraticCurveTo(waL.x, waL.y, hiL.x, hiL.y);
    ctx.lineTo(hiR.x, hiR.y);
    ctx.quadraticCurveTo(waR.x, waR.y, shR.x, shR.y);
    ctx.closePath();
    ctx.fill();

    // Two distinct standing legs
    strokeCurve(
      f.cx - f.hipHW * 0.48,
      f.hipY + 0.04,
      f.cx - lerp(f.hipHW * 0.48, f.footSpread, 0.52),
      lerp(f.hipY, f.footY, 0.52),
      f.cx - f.footSpread,
      f.footY,
      f.legBaseR * 1.9,
      "rgba(0, 195, 165, 0.82)"
    );
    strokeCurve(
      f.cx + f.hipHW * 0.48,
      f.hipY + 0.04,
      f.cx + lerp(f.hipHW * 0.48, f.footSpread, 0.52),
      lerp(f.hipY, f.footY, 0.52),
      f.cx + f.footSpread,
      f.footY,
      f.legBaseR * 1.9,
      "rgba(0, 195, 165, 0.82)"
    );

    // Inner & outer arms
    const isLeftOuter = fIdx === 1;
    const isRightOuter = fIdx === 2;
    strokeCurve(
      f.cx - f.shoulderHW * 0.92,
      f.shoulderY - 0.03,
      f.leftElbow.x,
      f.leftElbow.y,
      f.leftHand.x,
      f.leftHand.y,
      0.135,
      isLeftOuter ? "rgba(0, 175, 225, 0.88)" : "rgba(45, 230, 145, 0.88)"
    );
    strokeCurve(
      f.cx + f.shoulderHW * 0.92,
      f.shoulderY - 0.03,
      f.rightElbow.x,
      f.rightElbow.y,
      f.rightHand.x,
      f.rightHand.y,
      0.135,
      isRightOuter ? "rgba(0, 175, 225, 0.88)" : "rgba(45, 230, 145, 0.88)"
    );
  }

  // D. Warm clasped-hand energy nodes painted cleanly on top so they shine orange/white
  ctx.globalCompositeOperation = "source-over";
  for (const clasp of [CLASP_LEFT, CLASP_RIGHT]) {
    const p = worldToCanvas(clasp.x, clasp.y);
    const r = worldScaleToCanvas(0.24);
    const grad = ctx.createRadialGradient(p.x, p.y, 1, p.x, p.y, r);
    grad.addColorStop(0, "rgba(255, 138, 20, 0.98)");
    grad.addColorStop(0.55, "rgba(240, 88, 12, 0.68)");
    grad.addColorStop(1, "rgba(180, 40, 0, 0)");
    ctx.fillStyle = grad;
    ctx.beginPath();
    ctx.arc(p.x, p.y, r, 0, Math.PI * 2);
    ctx.fill();
  }
}

/**
 * Browser offscreen `<canvas>` weighted sampler for crisp organic volumetric particle density.
 * Falls back transparently to `sampleCommunityFigurePure(count, seed)` in non-DOM environments.
 */
export function sampleCommunityFigureFromCanvas(
  count: number,
  seed = 20261220
): CommunityFigureAttributes {
  const safeCount = Math.max(1, Math.floor(count));
  if (typeof document === "undefined") {
    return sampleCommunityFigurePure(safeCount, seed);
  }

  const canvas = document.createElement("canvas");
  canvas.width = CANVAS_W;
  canvas.height = CANVAS_H;
  const ctx = canvas.getContext("2d", { willReadFrequently: true });
  if (!ctx) {
    return sampleCommunityFigurePure(safeCount, seed);
  }

  paintSilhouetteMask(ctx);
  const { data } = ctx.getImageData(0, 0, CANVAS_W, CANVAS_H);

  // Collect weighted candidate pixels
  const xs: number[] = [];
  const ys: number[] = [];
  const rs: number[] = [];
  const gs: number[] = [];
  const bs: number[] = [];
  const cdf: number[] = [];
  let totalWeight = 0;

  for (let y = 0; y < CANVAS_H; y++) {
    const rowOff = y * CANVAS_W * 4;
    for (let x = 0; x < CANVAS_W; x++) {
      const idx = rowOff + x * 4;
      const r = data[idx] / 255;
      const g = data[idx + 1] / 255;
      const b = data[idx + 2] / 255;
      const weight = r * 1.18 + g * 1.12 + b * 0.96;
      if (weight < 0.08) continue;

      totalWeight += weight;
      xs.push(x);
      ys.push(y);
      rs.push(r);
      gs.push(g);
      bs.push(b);
      cdf.push(totalWeight);
    }
  }

  if (totalWeight <= 0 || cdf.length === 0) {
    return sampleCommunityFigurePure(safeCount, seed);
  }

  const positions = new Float32Array(safeCount * 3);
  const colors = new Float32Array(safeCount * 3);
  const sizes = new Float32Array(safeCount);
  const seeds = new Float32Array(safeCount);
  const rng = createRng(seed);

  // Reserve a small budget for razor-sharp parametric rim/heart/aura sparks
  const rimAccentCount = Math.round(safeCount * 0.14);
  const canvasSampleCount = Math.max(0, safeCount - rimAccentCount);
  const lastIdx = cdf.length - 1;

  for (let i = 0; i < canvasSampleCount; i++) {
    const target = rng() * totalWeight;
    // Binary search cumulative density
    let lo = 0;
    let hi = lastIdx;
    while (lo < hi) {
      const mid = (lo + hi) >>> 1;
      if (cdf[mid] < target) lo = mid + 1;
      else hi = mid;
    }

    const px = xs[lo] + (rng() - 0.5) * 1.15;
    const py = ys[lo] + (rng() - 0.5) * 1.15;
    const wPos = canvasToWorld(px, py);
    const rW = rs[lo];
    const gW = gs[lo];
    const bW = bs[lo];

    const sum = Math.max(0.001, rW + gW + bW);
    const heartFrac = rW / sum;
    const figFrac = gW / sum;
    const haloFrac = bW / sum;

    // Sculptural 3D volumetric depth (center thicker, halo curved gently behind)
    const lum = clamp01(Math.max(rW, gW, bW));
    const depthAmp = heartFrac > 0.45 ? 0.28 : haloFrac > 0.48 ? 0.18 : 0.34;
    const zCurve = (rng() * 2 - 1) * depthAmp * (0.35 + lum * 0.65);
    const archDepthBias = haloFrac > 0.45 ? -0.22 : figFrac > 0.5 ? 0.03 : -0.02;

    const i3 = i * 3;
    positions[i3] = wPos.x;
    positions[i3 + 1] = wPos.y;
    positions[i3 + 2] = zCurve + archDepthBias;

    // Strictly map RGB weights to crisp white (#F5F7F7), teal (#3FBFAD), and orange (#F28C28)
    const heightNorm = clamp01((wPos.y - WORLD_Y_MIN) / (WORLD_Y_MAX - WORLD_Y_MIN));
    if (heartFrac > 0.44) {
      // Glowing orange heart / warm hand clasps with luminous white core
      const whiteMix = clamp01(0.18 + lum * 0.58 * (rng() < 0.6 ? 1 : 0.45));
      writeColor(colors, i, COMMUNITY_PALETTE.orange, COMMUNITY_PALETTE.white, whiteMix, 1.02);
      sizes[i] = 1.0 + rng() * 1.15;
    } else if (haloFrac > 0.46) {
      // Sweeping protective arch & outer arms in teal fading toward crisp white apex
      const apexWhite = clamp01(0.12 + heightNorm * 0.48 + rng() * 0.16);
      writeColor(colors, i, COMMUNITY_PALETTE.teal, COMMUNITY_PALETTE.white, apexWhite, 0.94);
      sizes[i] = 0.85 + rng() * 0.95;
    } else {
      // Core three volunteer figures: luminous white chest/heads blending to teal contours/legs
      const whiteMix = clamp01(0.28 + heightNorm * 0.62 - (1 - lum) * 0.25);
      writeColor(
        colors,
        i,
        COMMUNITY_PALETTE.teal,
        COMMUNITY_PALETTE.white,
        whiteMix,
        0.84 + lum * 0.18
      );
      sizes[i] = 0.88 + rng() * 0.96;
    }

    seeds[i] = rng();
  }

  // Crisp parametric rim highlight accents around heart, sweeping arch, and soft ambient halo
  let cursor = canvasSampleCount;
  const heartRimBudget = Math.round(rimAccentCount * 0.46);
  const archRimBudget = Math.round(rimAccentCount * 0.34);

  for (let i = 0; i < heartRimBudget && cursor < safeCount; i++) {
    const pt = heartPoint(rng() * Math.PI * 2, 0.95 + rng() * 0.08);
    const i3 = cursor * 3;
    positions[i3] = pt.x + (rng() - 0.5) * 0.015;
    positions[i3 + 1] = pt.y + (rng() - 0.5) * 0.015;
    positions[i3 + 2] = (rng() - 0.5) * 0.14;
    writeColor(
      colors,
      cursor,
      COMMUNITY_PALETTE.orange,
      COMMUNITY_PALETTE.white,
      rng() * 0.45,
      1.06
    );
    sizes[cursor] = 1.2 + rng() * 1.1;
    seeds[cursor] = rng();
    cursor++;
  }

  for (let i = 0; i < archRimBudget && cursor < safeCount; i++) {
    const angle = lerp(0.03 * Math.PI, 0.97 * Math.PI, rng());
    const i3 = cursor * 3;
    positions[i3] = Math.cos(angle) * (ARCH_RX + (rng() - 0.5) * 0.05);
    positions[i3 + 1] = ARCH_CENTER_Y + Math.sin(angle) * (ARCH_RY + (rng() - 0.5) * 0.04);
    positions[i3 + 2] = -0.22 - Math.sin(angle) * 0.14 + (rng() - 0.5) * 0.08;
    const apex = Math.pow(Math.max(0, Math.sin(angle)), 3);
    writeColor(
      colors,
      cursor,
      COMMUNITY_PALETTE.teal,
      COMMUNITY_PALETTE.white,
      0.22 + apex * 0.45,
      0.98
    );
    sizes[cursor] = 0.92 + rng() * 0.95;
    seeds[cursor] = rng();
    cursor++;
  }

  while (cursor < safeCount) {
    const ang = rng() * Math.PI * 2;
    const i3 = cursor * 3;
    positions[i3] = Math.cos(ang) * (1.92 + rng() * 0.5);
    positions[i3 + 1] = 0.22 + Math.sin(ang) * (1.72 + rng() * 0.42);
    positions[i3 + 2] = -0.32 + (rng() - 0.5) * 0.55;
    const warm = Math.sin(ang) > 0.55 && rng() < 0.3;
    writeColor(
      colors,
      cursor,
      warm ? COMMUNITY_PALETTE.orange : COMMUNITY_PALETTE.teal,
      COMMUNITY_PALETTE.white,
      0.16 + rng() * 0.25,
      0.6
    );
    sizes[cursor] = 0.65 + rng() * 0.65;
    seeds[cursor] = rng();
    cursor++;
  }

  return { positions, colors, sizes, seeds, count: safeCount };
}

/** Convenience entry point selecting desktop/mobile density and canvas vs pure-math fallback */
export function sampleCommunityFigure(
  options: CommunityFigureSampleOptions = {}
): CommunityFigureAttributes {
  const count = options.count ?? getCommunityParticleCount(Boolean(options.isMobile));
  return sampleCommunityFigureFromCanvas(count, options.seed ?? 20261220);
}

/** Pure tilt clamp capped at +/-6 degrees for subtle parallax feel */
export function computeCommunityTiltTargets(
  ndcX: number,
  ndcY: number,
  isMobile: boolean
): { rotX: number; rotY: number } {
  if (isMobile) return { rotX: 0, rotY: 0 };
  const safeX = Number.isFinite(ndcX) ? Math.max(-1, Math.min(1, ndcX)) : 0;
  const safeY = Number.isFinite(ndcY) ? Math.max(-1, Math.min(1, ndcY)) : 0;
  return {
    rotY: Math.max(-MAX_COMMUNITY_TILT_RAD, Math.min(MAX_COMMUNITY_TILT_RAD, safeX * MAX_COMMUNITY_TILT_RAD)),
    rotX: Math.max(-MAX_COMMUNITY_TILT_RAD, Math.min(MAX_COMMUNITY_TILT_RAD, -safeY * MAX_COMMUNITY_TILT_RAD * 0.7))
  };
}
