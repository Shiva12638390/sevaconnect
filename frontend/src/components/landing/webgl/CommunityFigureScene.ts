import * as THREE from "three";
import {
  isMobileStageViewport,
  type StageFrameContext,
  type WebGLStageSlot
} from "./heroStageMath";
import {
  COMMUNITY_TRAIL_COUNT,
  computeCommunityTiltTargets,
  getCommunityParticleCount,
  sampleCommunityFigure
} from "./communityFigureSampler";

export interface CommunityFigureSlotOptions {
  /** DOM section IDs that activate rendering of this slot */
  sectionIds?: readonly string[];
  /** Override particle count (defaults to 38,000 desktop / 8,000 mobile) */
  particleCount?: number;
  /** Render priority within SharedWebGLStage */
  priority?: number;
  /** Deterministic sampler seed */
  seed?: number;
  /** Center the silhouette horizontally on desktop (used on LoginPage backdrop) */
  centered?: boolean;
  /** Shift the silhouette upward on mobile (<768px) so it shines above the LoginPage card */
  liftOnMobile?: boolean;
}

const COMMUNITY_CAMERA_FOV_DEG = 36;
const COMMUNITY_CAMERA_Z = 7.9;
const DEFAULT_SECTION_IDS = ["who-we-are", "volunteers-section"] as const;
const INACTIVE_POS = 999.0;

const COMMUNITY_VERTEX_SHADER = /* glsl */ `
  attribute vec3 aColor;
  attribute float aSize;
  attribute float aSeed;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform float uPointScale;
  uniform float uHoleRadius;
  uniform float uMouseActive;
  uniform vec2 uMouse;
  uniform vec4 uTrail[${COMMUNITY_TRAIL_COUNT}];

  varying vec3 vColor;
  varying float vRimBoost;
  varying float vAlpha;

  const float PI = 3.14159265359;

  void evaluateCursorHole(
    vec2 center,
    float radius,
    float strength,
    float swirlDir,
    vec3 basePos,
    out vec2 outShiftXY,
    out float outShiftZ,
    out float outRim
  ) {
    outShiftXY = vec2(0.0);
    outShiftZ = 0.0;
    outRim = 0.0;
    if (strength <= 0.002) return;

    vec2 delta = basePos.xy - center;
    float dist = length(delta);
    float outerRadius = radius * 2.15;
    if (dist >= outerRadius) return;

    float safeAngle = aSeed * 6.28318530718;
    vec2 dir = dist > 0.0005 ? delta / dist : vec2(cos(safeAngle), sin(safeAngle));
    vec2 tangent = vec2(-dir.y, dir.x) * swirlDir;

    // Raised-cosine envelope smoothly opens a dark circular void and clusters a crisp rim
    float norm = clamp(dist / outerRadius, 0.0, 1.0);
    float raisedCos = 0.5 * (1.0 + cos(PI * norm));

    float voidPush = max(0.0, radius - dist);
    float rimBulge = outerRadius * 0.20 * raisedCos * smoothstep(0.0, radius * 0.55, dist);
    float radialShift = (voidPush + rimBulge) * strength;

    float swirlBell = sin(PI * norm);
    float swirlShift = radius * 0.34 * swirlBell * raisedCos * (0.65 + 0.55 * aSeed) * strength;

    outShiftXY = dir * radialShift + tangent * swirlShift;
    outShiftZ = raisedCos * 0.26 * strength * (0.4 + 0.6 * sin(safeAngle));
    outRim = raisedCos * strength;
  }

  void main() {
    vec3 pos = position;

    // Subtle organic breathing & vertical float so the silhouette feels alive
    float breath = 1.0 + sin(uTime * 0.95) * 0.016;
    pos.xy *= breath;
    pos.y += sin(uTime * 0.72) * 0.032;

    // Delicate per-particle shimmer drift (cohesive, never noisy)
    float phase = aSeed * 6.28318530718;
    pos.x += sin(uTime * 1.15 + phase + pos.y * 1.8) * 0.014;
    pos.y += cos(uTime * 0.92 + phase * 1.3 + pos.x * 1.5) * 0.012;
    pos.z += sin(uTime * 0.8 + phase * 1.7) * 0.022;

    // Combine active cursor hole + 6 lagged wake nodes using dominant-union weighting
    // so stationary overlap keeps one crisp void while motion carves a flowing wake.
    vec2 weightedXY = vec2(0.0);
    float weightSum = 0.0;
    float maxShiftLen = 0.0;
    float bestZ = 0.0;
    float rimAccum = 0.0;

    vec2 hXY;
    float hZ;
    float hRim;

    // Active pointer hole repulsion with raised-cosine falloff & tangential swirl
    evaluateCursorHole(uMouse, uHoleRadius, uMouseActive, 1.0, pos, hXY, hZ, hRim);
    if (hRim > 0.001) {
      float w = hRim * hRim + 0.0001;
      weightedXY += hXY * w;
      weightSum += w;
      maxShiftLen = max(maxShiftLen, length(hXY));
      bestZ = hZ;
      rimAccum = hRim;
    }

    // Lagged smoothed wake ring trail (particles organically flow back behind cursor)
    for (int i = 0; i < ${COMMUNITY_TRAIL_COUNT}; i++) {
      vec4 tSample = uTrail[i];
      float lagDir = mod(float(i), 2.0) < 0.5 ? -0.75 : 0.75;
      evaluateCursorHole(
        tSample.xy,
        uHoleRadius * tSample.w,
        tSample.z * 0.88,
        lagDir,
        pos,
        hXY,
        hZ,
        hRim
      );
      if (hRim > 0.001) {
        float w = hRim * hRim;
        weightedXY += hXY * w;
        weightSum += w;
        float len = length(hXY);
        if (len > maxShiftLen) {
          maxShiftLen = len;
          bestZ = hZ;
        }
        rimAccum = max(rimAccum, hRim * 0.88);
      }
    }

    if (weightSum > 0.0001 && maxShiftLen > 0.0001) {
      vec2 blended = weightedXY / weightSum;
      float bLen = length(blended);
      vec2 finalShift = bLen > 0.0001 ? blended * (maxShiftLen / bLen) : vec2(0.0);
      pos.xy += finalShift;
      pos.z += bestZ;
    }

    vec4 mvPosition = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPosition;

    float distFactor = 7.9 / max(2.0, -mvPosition.z);
    float twinkle = 0.88 + 0.12 * sin(uTime * 2.1 + phase * 3.0);

    gl_PointSize = clamp(
      aSize * uPointScale * uPixelRatio * distFactor * (1.0 + rimAccum * 0.42),
      1.0,
      26.0
    );

    vColor = aColor;
    vRimBoost = rimAccum;
    vAlpha = twinkle;
  }
`;

const COMMUNITY_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  uniform float uOpacity;
  uniform float uBaseAlpha;

  varying vec3 vColor;
  varying float vRimBoost;
  varying float vAlpha;

  void main() {
    vec2 centered = gl_PointCoord - 0.5;
    float r2 = dot(centered, centered);
    if (r2 > 0.25) discard;

    // Crisp luminous circular additive dot sprite with soft feathered halo
    float core = exp(-r2 * 19.0);
    float halo = pow(max(0.0, 1.0 - r2 * 4.0), 2.2);
    float sprite = clamp(core * 0.78 + halo * 0.40, 0.0, 1.0);

    // Slight white-hot dot center and lifted rim luminance around the dark cursor void
    vec3 col = mix(vColor, vec3(0.96, 0.98, 0.98), core * 0.26 + vRimBoost * 0.22);
    float alpha = sprite * (uBaseAlpha + vRimBoost * 0.28) * vAlpha * uOpacity;

    if (alpha < 0.004) discard;
    gl_FragColor = vec4(col * (1.0 + vRimBoost * 0.32), alpha);
  }
`;

function computeCommunityFraming(
  width: number,
  height: number
): { xOffset: number; yOffset: number; scale: number; pointScale: number; holeRadius: number; baseAlpha: number } {
  const safeW = Math.max(1, width);
  const safeH = Math.max(1, height);
  const aspect = safeW / safeH;
  const halfFovRad = (COMMUNITY_CAMERA_FOV_DEG * Math.PI) / 360;
  const visibleHeight = 2 * Math.tan(halfFovRad) * COMMUNITY_CAMERA_Z;
  const visibleWidth = visibleHeight * aspect;

  if (safeW < 768) {
    // Mobile: centered cleanly with generous dock clearance, rich density for 8,000 points
    const fitH = (visibleHeight * 0.68) / 4.25;
    const fitW = (visibleWidth * 0.88) / 4.65;
    const scale = Math.max(0.45, Math.min(fitH, fitW));
    return {
      xOffset: 0,
      yOffset: 0.16,
      scale,
      pointScale: 2.35,
      holeRadius: 0.84,
      baseAlpha: 0.50
    };
  }

  if (safeW < 1024) {
    // Tablet: gently right-of-center so copy stays readable
    const fitH = (visibleHeight * 0.72) / 4.25;
    const fitW = (visibleWidth * 0.78) / 4.65;
    const scale = Math.max(0.6, Math.min(fitH, fitW));
    return {
      xOffset: Math.min(0.75, visibleWidth * 0.09),
      yOffset: 0.02,
      scale,
      pointScale: 1.78,
      holeRadius: 0.76,
      baseAlpha: 0.36
    };
  }

  // Desktop: sculpted right/center framing behind overlapping "Who we are" headline
  const fitH = (visibleHeight * 0.80) / 4.25;
  const fitW = (visibleWidth * 0.62) / 4.65;
  const scale = Math.max(0.75, Math.min(fitH, fitW));
  return {
    xOffset: Math.min(1.85, visibleWidth * 0.18),
    yOffset: -0.02,
    scale,
    pointScale: 1.70,
    holeRadius: 0.72,
    baseAlpha: 0.34
  };
}

/**
 * Builds the Phase 3 GPU Particle Community Figure WebGLStageSlot:
 * - Three linked volunteer figures holding hands beneath a central glowing heart arch.
 * - Custom additive GLSL dot sprites with cursor hole repulsion & 6-tap lagged wake ring.
 * - Desktop: 38,000 particles. Mobile (<768px): 8,000 particles, touch-drag cursor, zero bloom.
 */
export function createCommunityFigureSlot(
  initialWidth: number,
  initialHeight: number,
  initialDpr = 1,
  options: CommunityFigureSlotOptions = {}
): WebGLStageSlot {
  const safeW = Math.max(1, initialWidth);
  const safeH = Math.max(1, initialHeight);
  const initMobile = isMobileStageViewport(safeW);
  const particleCount = options.particleCount ?? getCommunityParticleCount(initMobile);

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    COMMUNITY_CAMERA_FOV_DEG,
    safeW / safeH,
    0.1,
    40
  );
  camera.position.set(0, 0, COMMUNITY_CAMERA_Z);

  const figureRoot = new THREE.Group();
  scene.add(figureRoot);

  const sampled = sampleCommunityFigure({
    isMobile: initMobile,
    count: particleCount,
    seed: options.seed ?? 20261220
  });

  const geometry = new THREE.BufferGeometry();
  geometry.setAttribute("position", new THREE.BufferAttribute(sampled.positions, 3));
  geometry.setAttribute("aColor", new THREE.BufferAttribute(sampled.colors, 3));
  geometry.setAttribute("aSize", new THREE.BufferAttribute(sampled.sizes, 1));
  geometry.setAttribute("aSeed", new THREE.BufferAttribute(sampled.seeds, 1));
  geometry.computeBoundingSphere();

  const trailUniformValues: THREE.Vector4[] = Array.from(
    { length: COMMUNITY_TRAIL_COUNT },
    () => new THREE.Vector4(INACTIVE_POS, INACTIVE_POS, 0, 1)
  );

  const framing = computeCommunityFraming(safeW, safeH);
  const initY = options.liftOnMobile && initMobile ? 1.18 : framing.yOffset;
  const initScale = options.liftOnMobile && initMobile ? framing.scale * 0.72 : options.centered ? framing.scale * 1.06 : framing.scale;
  figureRoot.position.set(options.centered ? 0 : framing.xOffset, initY, 0);
  figureRoot.scale.setScalar(initScale);

  const uniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: initialDpr },
    uPointScale: { value: framing.pointScale },
    uHoleRadius: { value: framing.holeRadius },
    uMouseActive: { value: 0 },
    uMouse: { value: new THREE.Vector2(INACTIVE_POS, INACTIVE_POS) },
    uTrail: { value: trailUniformValues },
    uOpacity: { value: 1 },
    uBaseAlpha: { value: framing.baseAlpha }
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: COMMUNITY_VERTEX_SHADER,
    fragmentShader: COMMUNITY_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending,
    vertexColors: false
  });

  const points = new THREE.Points(geometry, material);
  points.frustumCulled = false;
  figureRoot.add(points);

  // Reusable math scratch objects (zero per-frame allocations)
  const raycaster = new THREE.Raycaster();
  const ndcVec = new THREE.Vector2();
  const planeNormal = new THREE.Vector3(0, 0, 1);
  const figurePlane = new THREE.Plane(new THREE.Vector3(0, 0, 1), 0);
  const hitWorld = new THREE.Vector3();
  const hitLocal = new THREE.Vector3();

  // Internal pointer / touch / wake smoothing state
  let currentWidth = safeW;
  let currentHeight = safeH;
  let elapsedSec = 0;
  let isVisible = true;
  let currentRotX = 0;
  let currentRotY = 0;
  let currentOpacity = 1;
  let mouseActiveSmoothed = 0;
  let hasProjectedPointer = false;
  const smoothedMouse = new THREE.Vector2(INACTIVE_POS, INACTIVE_POS);
  const trailState = Array.from({ length: COMMUNITY_TRAIL_COUNT }, () => ({
    x: INACTIVE_POS,
    y: INACTIVE_POS,
    strength: 0
  }));

  // Mobile touch-drag acts as cursor (SharedWebGLStage ignores pointerType === "touch")
  const touchState = {
    active: false,
    ndcX: 0,
    ndcY: 0,
    lastMoveMs: -1e9
  };

  const updateTouchFromEvent = (e: TouchEvent) => {
    const touch = e.touches[0];
    if (!touch) return;
    touchState.ndcX = (touch.clientX / Math.max(1, currentWidth)) * 2 - 1;
    touchState.ndcY = -((touch.clientY / Math.max(1, currentHeight)) * 2 - 1);
    touchState.active = true;
    touchState.lastMoveMs = performance.now();
  };

  const onTouchStart = (e: TouchEvent) => {
    if (!isVisible) return;
    updateTouchFromEvent(e);
  };

  const onTouchMove = (e: TouchEvent) => {
    if (!isVisible) return;
    updateTouchFromEvent(e);
  };

  const onTouchEnd = () => {
    touchState.active = false;
  };

  const hasWindow = typeof window !== "undefined";
  if (hasWindow) {
    window.addEventListener("touchstart", onTouchStart, { passive: true });
    window.addEventListener("touchmove", onTouchMove, { passive: true });
    window.addEventListener("touchend", onTouchEnd, { passive: true });
    window.addEventListener("touchcancel", onTouchEnd, { passive: true });
  }

  const projectPointerToLocalXY = (ndcX: number, ndcY: number): boolean => {
    ndcVec.set(ndcX, ndcY);
    figureRoot.updateMatrixWorld(true);
    planeNormal.set(0, 0, 1).applyQuaternion(figureRoot.quaternion).normalize();
    figurePlane.setFromNormalAndCoplanarPoint(planeNormal, figureRoot.position);
    raycaster.setFromCamera(ndcVec, camera);
    const hit = raycaster.ray.intersectPlane(figurePlane, hitWorld);
    if (!hit) return false;
    hitLocal.copy(hitWorld);
    figureRoot.worldToLocal(hitLocal);
    return Number.isFinite(hitLocal.x) && Number.isFinite(hitLocal.y);
  };

  const clearHoleState = () => {
    hasProjectedPointer = false;
    mouseActiveSmoothed = 0;
    smoothedMouse.set(INACTIVE_POS, INACTIVE_POS);
    uniforms.uMouse.value.set(INACTIVE_POS, INACTIVE_POS);
    uniforms.uMouseActive.value = 0;
    for (let i = 0; i < COMMUNITY_TRAIL_COUNT; i++) {
      trailState[i].x = INACTIVE_POS;
      trailState[i].y = INACTIVE_POS;
      trailState[i].strength = 0;
      trailUniformValues[i].set(INACTIVE_POS, INACTIVE_POS, 0, 1);
    }
  };

  const resize = (width: number, height: number, dpr: number) => {
    currentWidth = Math.max(1, width);
    currentHeight = Math.max(1, height);
    camera.aspect = currentWidth / currentHeight;
    camera.updateProjectionMatrix();

    const next = computeCommunityFraming(currentWidth, currentHeight);
    const mob = isMobileStageViewport(currentWidth);
    const nextY = options.liftOnMobile && mob ? 1.18 : next.yOffset;
    const nextScale = options.liftOnMobile && mob ? next.scale * 0.72 : options.centered ? next.scale * 1.06 : next.scale;
    figureRoot.position.set(options.centered ? 0 : next.xOffset, nextY, 0);
    figureRoot.scale.setScalar(nextScale);

    uniforms.uPixelRatio.value = dpr;
    uniforms.uPointScale.value = next.pointScale;
    uniforms.uHoleRadius.value = next.holeRadius;
    uniforms.uBaseAlpha.value = next.baseAlpha;
  };

  const update = (ctx: StageFrameContext) => {
    const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(ctx.dt) ? ctx.dt : 0.016));
    elapsedSec += dt;

    // Gentle fade-in when slot becomes visible
    currentOpacity += (1 - currentOpacity) * (1 - Math.exp(-7.5 * dt));
    if (currentOpacity > 0.996) currentOpacity = 1;

    // Resolve active pointer source (mouse on desktop, touch-drag on mobile)
    const useTouch = touchState.active && ctx.nowMs - touchState.lastMoveMs < 1400;
    const pointerActive = useTouch || ctx.pointerActive;
    const ndcX = useTouch ? touchState.ndcX : ctx.pointerNdcX;
    const ndcY = useTouch ? touchState.ndcY : ctx.pointerNdcY;

    // Subtle pointer parallax tilt capped at +/-6 degrees
    const tiltTarget = computeCommunityTiltTargets(ndcX, ndcY, ctx.isMobile);
    const tiltLerp = 1 - Math.exp(-4.8 * dt);
    currentRotX += ((pointerActive ? tiltTarget.rotX : 0) - currentRotX) * tiltLerp;
    currentRotY += ((pointerActive ? tiltTarget.rotY : 0) - currentRotY) * tiltLerp;
    figureRoot.rotation.set(currentRotX, currentRotY, 0);

    // Project active cursor or touch onto the figure's local XY plane
    let targetActive = 0;
    if (pointerActive && projectPointerToLocalXY(ndcX, ndcY)) {
      targetActive = 1;
      if (!hasProjectedPointer) {
        smoothedMouse.set(hitLocal.x, hitLocal.y);
        for (let i = 0; i < COMMUNITY_TRAIL_COUNT; i++) {
          trailState[i].x = hitLocal.x;
          trailState[i].y = hitLocal.y;
          trailState[i].strength = 0;
        }
        hasProjectedPointer = true;
      } else {
        const pointerLerp = 1 - Math.exp(-18.0 * dt);
        smoothedMouse.x += (hitLocal.x - smoothedMouse.x) * pointerLerp;
        smoothedMouse.y += (hitLocal.y - smoothedMouse.y) * pointerLerp;
      }
    }

    const activeLerp = 1 - Math.exp(-(targetActive > mouseActiveSmoothed ? 11.5 : 4.2) * dt);
    mouseActiveSmoothed += (targetActive - mouseActiveSmoothed) * activeLerp;
    if (targetActive === 0 && mouseActiveSmoothed < 0.004) {
      mouseActiveSmoothed = 0;
      hasProjectedPointer = false;
    }

    // Update 6-stage damped wake ring trail
    for (let i = 0; i < COMMUNITY_TRAIL_COUNT; i++) {
      const node = trailState[i];
      const leadX = i === 0 ? smoothedMouse.x : trailState[i - 1].x;
      const leadY = i === 0 ? smoothedMouse.y : trailState[i - 1].y;
      const leadStrength = i === 0 ? mouseActiveSmoothed : trailState[i - 1].strength;

      const lagRate = Math.max(4.5, 13.5 - i * 1.45);
      const trailLerp = 1 - Math.exp(-lagRate * dt);
      node.x += (leadX - node.x) * trailLerp;
      node.y += (leadY - node.y) * trailLerp;

      const falloff = 1 - (i + 1) / (COMMUNITY_TRAIL_COUNT + 2.2);
      const targetStr = leadStrength * falloff;
      node.strength += (targetStr - node.strength) * trailLerp;
      if (targetStr < 0.004 && node.strength < 0.004) {
        node.strength = 0;
      }

      const radiusScale = Math.max(0.46, 0.92 - i * 0.075);
      trailUniformValues[i].set(node.x, node.y, node.strength, radiusScale);
    }

    uniforms.uTime.value = elapsedSec;
    uniforms.uMouse.value.copy(smoothedMouse);
    uniforms.uMouseActive.value = mouseActiveSmoothed;
    uniforms.uOpacity.value = currentOpacity;
    uniforms.uPixelRatio.value = ctx.dpr;
  };

  const onVisibilityChange = (visible: boolean) => {
    isVisible = visible;
    touchState.active = false;
    if (!visible) {
      clearHoleState();
      currentOpacity = 0.25;
    }
  };

  const dispose = () => {
    if (hasWindow) {
      window.removeEventListener("touchstart", onTouchStart);
      window.removeEventListener("touchmove", onTouchMove);
      window.removeEventListener("touchend", onTouchEnd);
      window.removeEventListener("touchcancel", onTouchEnd);
    }
    scene.remove(figureRoot);
    figureRoot.remove(points);
    geometry.dispose();
    material.dispose();
  };

  return {
    id: "community-figure",
    sectionIds: options.sectionIds ?? DEFAULT_SECTION_IDS,
    usesBloom: false,
    priority: options.priority ?? 5,
    scene,
    camera,
    update,
    resize,
    onVisibilityChange,
    dispose
  };
}
