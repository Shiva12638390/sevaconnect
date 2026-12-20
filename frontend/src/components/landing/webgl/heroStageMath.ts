import type * as THREE from "three";
import type { UnrealBloomPass } from "three/examples/jsm/postprocessing/UnrealBloomPass.js";

export type LandingStageSlotId = "hero" | "community-figure" | "photo-dissolve" | (string & {});

export interface StageFrameContext {
  nowMs: number;
  dt: number;
  width: number;
  height: number;
  dpr: number;
  isMobile: boolean;
  pointerNdcX: number;
  pointerNdcY: number;
  pointerActive: boolean;
  scrollY: number;
  scrollVelocityPx: number;
  storyProgress: number;
  bloomPass: UnrealBloomPass | null;
  reportHeroStretch: (scaleX: number) => void;
}

export interface WebGLStageSlot {
  id: LandingStageSlotId;
  sectionIds: readonly string[];
  usesBloom?: boolean;
  priority?: number;
  scene: THREE.Scene;
  camera: THREE.Camera;
  update: (ctx: StageFrameContext) => void;
  resize?: (width: number, height: number, dpr: number) => void;
  onVisibilityChange?: (visible: boolean) => void;
  dispose: () => void;
}

export type WebGLStageSlotFactory = (
  width: number,
  height: number,
  dpr: number
) => WebGLStageSlot;

export interface WebGLStageRegistry {
  registerSlot: (slot: WebGLStageSlot) => () => void;
  getVisibleSectionIds: () => string[];
  isSlotVisible: (id: LandingStageSlotId) => boolean;
}

export const STAGE_BG_HEX = 0x0b0f10;
export const HERO_TEXT_HEX = 0xf4f7f7;
export const BRAND_TEAL_HEX = 0x3fbfad;
export const BRAND_ORANGE_HEX = 0xf28c28;

export const HERO_CAMERA_FOV_DEG = 38;
export const HERO_CAMERA_Z = 11.2;
export const HERO_AMBIENT_DOT_COUNT = {
  desktop: 190,
  mobile: 70
} as const;

export const MAX_TILT_RAD = (8 * Math.PI) / 180;
export const TRAIL_POINT_COUNT = 14;
export const SMOKE_HOLD_MS = 700;
export const SMOKE_FADE_DURATION_MS = 650;

export const HERO_BLOOM_BASE = {
  threshold: 0.72,
  strength: 0.32,
  radius: 0.55
} as const;

export const HERO_BLOOM_MAX_BOOST = {
  thresholdDelta: -0.08,
  strengthDelta: 0.28,
  radiusDelta: 0.3
} as const;

export const MAX_HERO_STRETCH_X = 1.045;
export const MIN_HERO_STRETCH_Y = 0.985;
export const SCROLL_VELOCITY_FOR_MAX_STRETCH = 1200;

export const LANDING_STAGE_SECTION_IDS = [
  "hero",
  "who-we-are",
  "volunteers-section",
  "impact-showcase"
] as const;

export function clampStageDpr(devicePixelRatio: number, viewportWidth: number): number {
  const safeDpr = Number.isFinite(devicePixelRatio) && devicePixelRatio > 0 ? devicePixelRatio : 1;
  const maxDpr = viewportWidth < 768 ? 1.5 : 2;
  return Math.min(safeDpr, maxDpr);
}

export function isMobileStageViewport(viewportWidth: number): boolean {
  return viewportWidth < 768;
}

export function clampTiltRadians(radians: number): number {
  if (!Number.isFinite(radians)) return 0;
  return Math.max(-MAX_TILT_RAD, Math.min(MAX_TILT_RAD, radians));
}

export function computePointerTiltTargets(
  ndcX: number,
  ndcY: number,
  isMobile: boolean
): { rotX: number; rotY: number } {
  if (isMobile) {
    return { rotX: 0, rotY: 0 };
  }
  const safeX = Number.isFinite(ndcX) ? Math.max(-1, Math.min(1, ndcX)) : 0;
  const safeY = Number.isFinite(ndcY) ? Math.max(-1, Math.min(1, ndcY)) : 0;
  return {
    rotY: clampTiltRadians(safeX * MAX_TILT_RAD),
    rotX: clampTiltRadians(-safeY * MAX_TILT_RAD * 0.75)
  };
}

export interface WordmarkFitMetrics {
  baseScale: number;
  visibleWidth: number;
  visibleHeight: number;
  renderedWidth: number;
  renderedHeight: number;
}

/**
 * Computes responsive world scale so all 11 extruded letters of "SEVACONNECT"
 * stay completely unclipped across desktop (1280px), tablet (768px), and mobile (360px),
 * even under simultaneous +/-8 deg tilt and 1.35x scroll stretch.
 */
export function computeWordmarkFitMetrics(
  rawWidth: number,
  rawHeight: number,
  viewportWidth: number,
  viewportHeight: number,
  fovDeg: number = HERO_CAMERA_FOV_DEG,
  cameraZ: number = HERO_CAMERA_Z
): WordmarkFitMetrics {
  const safeW = Math.max(1, viewportWidth);
  const safeH = Math.max(1, viewportHeight);
  const aspect = safeW / safeH;
  const halfFovRad = (fovDeg * Math.PI) / 360;
  const visibleHeight = 2 * Math.tan(halfFovRad) * cameraZ;
  const visibleWidth = visibleHeight * aspect;

  // Leave margin for max 1.35x horizontal stretch + 8-deg perspective edge foreshortening
  const targetWidthFill = safeW < 768 ? 0.72 : 0.69;
  const widthScale = (visibleWidth * targetWidthFill) / Math.max(0.01, rawWidth);
  const maxHeightScale = (visibleHeight * 0.28) / Math.max(0.01, rawHeight);
  const baseScale = Math.max(0.05, Math.min(widthScale, maxHeightScale));

  return {
    baseScale,
    visibleWidth,
    visibleHeight,
    renderedWidth: rawWidth * baseScale,
    renderedHeight: rawHeight * baseScale
  };
}

export interface ScrollStretchState {
  smoothedNorm: number;
  scaleX: number;
  scaleY: number;
  bloomThreshold: number;
  bloomStrength: number;
  bloomRadius: number;
}

export function computeScrollStretchState(
  prevSmoothedNorm: number,
  rawVelocityPxPerSec: number,
  dt: number
): ScrollStretchState {
  const safeDt = Math.min(0.05, Math.max(0.001, Number.isFinite(dt) ? dt : 0.016));
  const safeSpeed = Number.isFinite(rawVelocityPxPerSec) ? Math.abs(rawVelocityPxPerSec) : 0;
  const targetNorm = Math.min(1, safeSpeed / SCROLL_VELOCITY_FOR_MAX_STRETCH);
  const alpha = 1 - Math.exp(-10.5 * safeDt);
  let smoothedNorm = prevSmoothedNorm + (targetNorm - prevSmoothedNorm) * alpha;

  if (targetNorm === 0 && smoothedNorm < 0.0015) {
    smoothedNorm = 0;
  }
  smoothedNorm = Math.max(0, Math.min(1, smoothedNorm));

  return {
    smoothedNorm,
    scaleX: 1 + smoothedNorm * (MAX_HERO_STRETCH_X - 1),
    scaleY: 1 - smoothedNorm * (1 - MIN_HERO_STRETCH_Y),
    bloomThreshold: HERO_BLOOM_BASE.threshold + smoothedNorm * HERO_BLOOM_MAX_BOOST.thresholdDelta,
    bloomStrength: HERO_BLOOM_BASE.strength + smoothedNorm * HERO_BLOOM_MAX_BOOST.strengthDelta,
    bloomRadius: HERO_BLOOM_BASE.radius + smoothedNorm * HERO_BLOOM_MAX_BOOST.radiusDelta
  };
}

export function computeSmokeFadeFactor(idleMs: number, hasMoved: boolean): number {
  if (!hasMoved) return 0;
  if (!Number.isFinite(idleMs) || idleMs <= SMOKE_HOLD_MS) return 1;
  const progress = Math.min(1, Math.max(0, (idleMs - SMOKE_HOLD_MS) / SMOKE_FADE_DURATION_MS));
  const smooth = progress * progress * (3 - 2 * progress);
  return 1 - smooth;
}
