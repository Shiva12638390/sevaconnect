/**
 * Pure deterministic math for the Phase 4 120x80 Photo-to-Tile Dissolve effect.
 * Zero DOM or Three.js dependencies so unit tests and SSR execute directly in Node.
 */

export const PHOTO_GRID_COLS = 120;
export const PHOTO_GRID_ROWS = 80;
export const PHOTO_MOBILE_GRID_COLS = 60;
export const PHOTO_MOBILE_GRID_ROWS = 40;

export const PHOTO_DEFAULT_IMAGE_URL = "/images/ngo-field-impact.jpg";
export const PHOTO_CAMERA_FOV_DEG = 36;
export const PHOTO_CAMERA_Z = 8.4;

export interface PhotoGridDimensions {
  cols: number;
  rows: number;
  count: number;
}

export interface TileSeedVectors {
  vx: number;
  vy: number;
  vz: number;
  depthLayer: number;
  rx: number;
  ry: number;
  rz: number;
  delay: number;
}

export interface TileDissolveState {
  homeX: number;
  homeY: number;
  x: number;
  y: number;
  z: number;
  rotX: number;
  rotY: number;
  rotZ: number;
  scale: number;
  blur: number;
  opacity: number;
  localProgress: number;
  depthLayer: number;
}

export interface ViewportRect {
  left: number;
  top: number;
  width: number;
  height: number;
}

export interface WorldPlaneBounds {
  x: number;
  y: number;
  width: number;
  height: number;
}

export function getPhotoGridDimensions(isMobile: boolean): PhotoGridDimensions {
  const cols = isMobile ? PHOTO_MOBILE_GRID_COLS : PHOTO_GRID_COLS;
  const rows = isMobile ? PHOTO_MOBILE_GRID_ROWS : PHOTO_GRID_ROWS;
  return { cols, rows, count: cols * rows };
}

export function clampDissolveProgress(progress: number): number {
  if (!Number.isFinite(progress)) return 0;
  if (progress <= 0) return 0;
  if (progress >= 1) return 1;
  return progress;
}

function hash01(a: number, b: number, salt: number): number {
  let h = Math.imul(a + 1, 374761393) ^ Math.imul(b + 1, 668265263) ^ Math.imul(salt + 1, 2246822519);
  h = Math.imul(h ^ (h >>> 13), 1274126177);
  return ((h ^ (h >>> 16)) >>> 0) / 4294967296;
}

function smoothstep(edge0: number, edge1: number, x: number): number {
  if (edge1 <= edge0) return x >= edge1 ? 1 : 0;
  const t = Math.max(0, Math.min(1, (x - edge0) / (edge1 - edge0)));
  return t * t * (3 - 2 * t);
}

/**
 * Deterministic seeded scatter velocity, curl twist, rotation angles,
 * depth z-layer bias, and edge-first stagger delay for tile (col, row).
 */
export function computeTileSeedVectors(
  col: number,
  row: number,
  cols: number = PHOTO_GRID_COLS,
  rows: number = PHOTO_GRID_ROWS
): TileSeedVectors {
  const u = (col + 0.5) / Math.max(1, cols) - 0.5;
  const v = 0.5 - (row + 0.5) / Math.max(1, rows);
  const distNorm = Math.min(1, Math.hypot(u * 2, v * 2) / 1.41421356);

  const n1 = hash01(col, row, 1);
  const n2 = hash01(col, row, 2);
  const n3 = hash01(col, row, 3);
  const n4 = hash01(col, row, 4);
  const n5 = hash01(col, row, 5);
  const n6 = hash01(col, row, 6);

  // Subtle divergence-free curl swirl around the image center
  const curlAngle = Math.atan2(v, u) + (n1 - 0.5) * 0.85;
  const radialPush = 0.35 + distNorm * 0.85 + n2 * 0.45;
  const tangentX = -Math.sin(curlAngle);
  const tangentY = Math.cos(curlAngle);

  const vx = Math.cos(curlAngle) * radialPush * 0.68 + tangentX * (0.42 + n3 * 0.35);
  const vy = Math.sin(curlAngle) * radialPush * 0.56 + tangentY * (0.38 + n4 * 0.32) + (n2 - 0.42) * 0.38;

  // Depth layer in [-1, 1]: positive values fly closer to camera with bokeh magnification
  const depthLayer = n3 * 2 - 1;
  const vz = depthLayer * (0.55 + Math.abs(depthLayer) * 0.65) + (n5 - 0.5) * 0.28;

  // Outer perimeter tiles release gently before the interior focal region
  const delay = Math.max(0, Math.min(0.36, (1 - distNorm) * 0.22 + n6 * 0.14));

  return {
    vx,
    vy,
    vz,
    depthLayer,
    rx: (n4 * 2 - 1) * Math.PI * 1.65,
    ry: (n5 * 2 - 1) * Math.PI * 1.95,
    rz: (n6 * 2 - 1) * Math.PI * 1.35,
    delay
  };
}

/**
 * Pure reversible per-tile dissolve transform for progress in [0, 1].
 * Guaranteed exact flat sharp grid at progress === 0 and full 3D swirling scatter at progress === 1.
 */
export function computeTileDissolveState(
  col: number,
  row: number,
  progress: number,
  cols: number = PHOTO_GRID_COLS,
  rows: number = PHOTO_GRID_ROWS
): TileDissolveState {
  const homeX = (col + 0.5) / Math.max(1, cols) - 0.5;
  const homeY = 0.5 - (row + 0.5) / Math.max(1, rows);
  const p = clampDissolveProgress(progress);
  const seed = computeTileSeedVectors(col, row, cols, rows);

  if (p === 0) {
    return {
      homeX,
      homeY,
      x: homeX,
      y: homeY,
      z: 0,
      rotX: 0,
      rotY: 0,
      rotZ: 0,
      scale: 1,
      blur: 0,
      opacity: 1,
      localProgress: 0,
      depthLayer: seed.depthLayer
    };
  }

  const localP = smoothstep(seed.delay, 1.0, p);
  const easeOut = 1 - Math.pow(1 - localP, 2.2);
  const swirl = Math.sin(localP * Math.PI) * 0.16;
  const swirlX = Math.sin(seed.rz * 1.7 + localP * 3.14159) * swirl;
  const swirlY = Math.cos(seed.ry * 1.5 + localP * 3.14159) * swirl;

  const x = homeX + seed.vx * easeOut * 1.45 + swirlX;
  const y = homeY + seed.vy * easeOut * 1.18 + swirlY;
  const z = seed.vz * easeOut * 3.2;

  const rotX = seed.rx * easeOut;
  const rotY = seed.ry * easeOut;
  const rotZ = seed.rz * easeOut;

  // Near-camera tiles gently magnify and soften into optical bokeh depth-of-field
  const nearFactor = Math.max(0, seed.depthLayer);
  const depthBlur = (nearFactor * 0.85 + Math.max(0, -seed.depthLayer - 0.35) * 0.55) * easeOut;
  const scale = 1 + nearFactor * 0.65 * easeOut - Math.max(0, -seed.depthLayer) * 0.22 * easeOut;
  const opacity = 1 - smoothstep(0.76, 1.0, localP) * (nearFactor > 0.45 ? 0.58 : 0.24);

  return {
    homeX,
    homeY,
    x,
    y,
    z,
    rotX,
    rotY,
    rotZ,
    scale: Math.max(0.25, scale),
    blur: Math.max(0, Math.min(1, depthBlur)),
    opacity: Math.max(0, Math.min(1, opacity)),
    localProgress: localP,
    depthLayer: seed.depthLayer
  };
}

/**
 * Converts a DOM element's client bounding rect into centered world coordinates
 * matching a PerspectiveCamera sitting at (0, 0, cameraZ) looking toward z = 0.
 */
export function rectToWorldPlane(
  rect: ViewportRect,
  viewportWidth: number,
  viewportHeight: number,
  cameraZ: number = PHOTO_CAMERA_Z,
  fovDeg: number = PHOTO_CAMERA_FOV_DEG
): WorldPlaneBounds {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const aspect = safeW / safeH;
  const visibleHeight = 2 * Math.tan((fovDeg * Math.PI) / 360) * cameraZ;
  const visibleWidth = visibleHeight * aspect;

  const centerX = rect.left + rect.width * 0.5;
  const centerY = rect.top + rect.height * 0.5;
  const ndcX = (centerX / safeW) * 2 - 1;
  const ndcY = -((centerY / safeH) * 2 - 1);

  return {
    x: ndcX * (visibleWidth * 0.5),
    y: ndcY * (visibleHeight * 0.5),
    width: (Math.max(1, rect.width) / safeW) * visibleWidth,
    height: (Math.max(1, rect.height) / safeH) * visibleHeight
  };
}

/**
 * Procedural fallback field-impact photograph RGBA buffer in strictly SevaConnect tones
 * (#0B0F10 twilight depth, #3FBFAD canopy/teal light, #F28C28 warm lantern/sunset horizon,
 * #F5F7F7 highlights — zero purple) so the dissolve tile wall is vivid before external
 * `/images/ngo-field-impact.jpg` loads.
 */
export function createProceduralPhotoPixels(cols: number, rows: number): Uint8Array {
  const safeCols = Math.max(1, Math.floor(cols));
  const safeRows = Math.max(1, Math.floor(rows));
  const data = new Uint8Array(safeCols * safeRows * 4);

  for (let r = 0; r < safeRows; r++) {
    const v = (r + 0.5) / safeRows; // 0 top -> 1 bottom
    for (let c = 0; c < safeCols; c++) {
      const u = (c + 0.5) / safeCols;

      // Golden sunset glow sweeping across lower horizon + crisp teal canopy sky
      const sunDx = u - 0.68;
      const sunDy = v - 0.44;
      const sunGlow = Math.exp(-(sunDx * sunDx * 7.5 + sunDy * sunDy * 11.5));
      const ribbon =
        0.5 +
        0.5 *
          Math.sin(u * 5.2 - v * 3.1 + Math.sin(u * 2.4 + v * 2.8) * 0.7);
      const canopyGlow = Math.exp(-Math.pow((v - 0.24) * 3.2, 2)) * (0.4 + 0.6 * ribbon);

      // Subtle architectural hill & silhouettes of gathered community volunteers
      const horizonY = 0.66 + Math.sin(u * 4.5 + 0.6) * 0.045;
      const isGround = v > horizonY;
      const fig1 = Math.exp(-Math.pow((u - 0.32) * 14, 2) - Math.pow((v - 0.57) * 6.5, 2));
      const fig2 = Math.exp(-Math.pow((u - 0.44) * 12, 2) - Math.pow((v - 0.55) * 5.8, 2));
      const fig3 = Math.exp(-Math.pow((u - 0.56) * 14, 2) - Math.pow((v - 0.58) * 6.6, 2));
      const silhouette = Math.min(1, (fig1 + fig2 + fig3) * 0.9);

      // Base dark teal-slate twilight (#0B0F10 -> #173437)
      let red = 12 + (1 - v) * 20;
      let green = 18 + (1 - v) * 48 + canopyGlow * 86;
      let blue = 20 + (1 - v) * 44 + canopyGlow * 74;

      // Warm amber sunset horizon & sun core (#F28C28 -> #F5F7F7)
      red += sunGlow * 235 + (isGround ? 14 : 0);
      green += sunGlow * 138 + (isGround ? 26 : 0);
      blue += sunGlow * 42 + (isGround ? 22 : 0);

      // Rim-lit volunteer gathering silhouettes
      if (isGround) {
        const groundFade = Math.min(1, (v - horizonY) * 3.8);
        red = red * (1 - groundFade * 0.52) + 18 * groundFade * 0.52;
        green = green * (1 - groundFade * 0.45) + 52 * groundFade * 0.45;
        blue = blue * (1 - groundFade * 0.46) + 48 * groundFade * 0.46;
      }

      const rim = silhouette * (1 - silhouette * 0.55) * 1.4;
      red = red * (1 - silhouette * 0.58) + rim * 242;
      green = green * (1 - silhouette * 0.58) + rim * 195;
      blue = blue * (1 - silhouette * 0.58) + rim * 128;

      const idx = (r * safeCols + c) * 4;
      data[idx] = Math.max(0, Math.min(255, Math.round(red)));
      data[idx + 1] = Math.max(0, Math.min(255, Math.round(green)));
      data[idx + 2] = Math.max(0, Math.min(255, Math.round(blue)));
      data[idx + 3] = 255;
    }
  }

  return data;
}
