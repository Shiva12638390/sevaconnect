import * as THREE from "three";
import {
  BRAND_ORANGE_HEX,
  BRAND_TEAL_HEX,
  HERO_AMBIENT_DOT_COUNT,
  HERO_BLOOM_BASE,
  HERO_CAMERA_FOV_DEG,
  HERO_CAMERA_Z,
  HERO_TEXT_HEX,
  STAGE_BG_HEX,
  TRAIL_POINT_COUNT,
  computeScrollStretchState,
  computeSmokeFadeFactor,
  isMobileStageViewport,
  type StageFrameContext,
  type WebGLStageSlot
} from "./heroStageMath";

const HERO_SMOKE_Z = -2.2;

interface TrailSample {
  x: number;
  y: number;
  speed: number;
}

const SMOKE_VERTEX_SHADER = /* glsl */ `
  varying vec2 vUv;

  void main() {
    vUv = uv;
    gl_Position = projectionMatrix * modelViewMatrix * vec4(position, 1.0);
  }
`;

const SMOKE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;

  uniform float uTime;
  uniform float uAspect;
  uniform float uOpacity;
  uniform vec3 uColor;
  uniform vec3 uAccent;
  uniform vec4 uTrail[${TRAIL_POINT_COUNT}];

  const mat2 NOISE_ROT = mat2(0.80, -0.60, 0.60, 0.80);

  float hash21(vec2 p) {
    p = fract(p * vec2(123.34, 456.21));
    p += dot(p, p + 45.32);
    return fract(p.x * p.y);
  }

  float valueNoise(vec2 p) {
    vec2 i = floor(p);
    vec2 f = fract(p);
    vec2 u = f * f * (3.0 - 2.0 * f);
    float a = hash21(i);
    float b = hash21(i + vec2(1.0, 0.0));
    float c = hash21(i + vec2(0.0, 1.0));
    float d = hash21(i + vec2(1.0, 1.0));
    return mix(mix(a, b, u.x), mix(c, d, u.x), u.y);
  }

  float fbm3(vec2 p) {
    float value = 0.0;
    float amp = 0.5;
    for (int i = 0; i < 3; i++) {
      value += amp * valueNoise(p);
      p = NOISE_ROT * p * 2.02 + vec2(1.7, 9.2);
      amp *= 0.5;
    }
    return value;
  }

  float sdSegmentSq(vec2 p, vec2 a, vec2 b) {
    vec2 pa = p - a;
    vec2 ba = b - a;
    float denom = max(dot(ba, ba), 0.00001);
    float h = clamp(dot(pa, ba) / denom, 0.0, 1.0);
    vec2 diff = pa - ba * h;
    return dot(diff, diff);
  }

  void main() {
    if (uOpacity < 0.01) {
      discard;
    }

    vec2 p = vec2((vUv.x - 0.5) * uAspect, vUv.y - 0.5);
    vec2 prevPt = vec2((uTrail[0].x - 0.5) * uAspect, uTrail[0].y - 0.5);
    vec2 headDiff = p - prevPt;
    float headDistSq = dot(headDiff, headDiff);

    float trailMask = 0.0;
    for (int i = 1; i < ${TRAIL_POINT_COUNT}; i++) {
      vec4 samplePt = uTrail[i];
      vec2 curPt = vec2((samplePt.x - 0.5) * uAspect, samplePt.y - 0.5);
      float weight = samplePt.z;
      float speed = samplePt.w;

      float distSq = sdSegmentSq(p, prevPt, curPt);
      float radius = mix(0.036, 0.115, weight) + speed * 0.032;
      trailMask += exp(-distSq / max(0.0002, radius * radius)) * weight;

      prevPt = curPt;
    }

    float headGlow = exp(-headDistSq / 0.018);
    float baseEnvelope = trailMask * 0.24 + headGlow * 0.36;

    if (baseEnvelope < 0.015) {
      discard;
    }

    float fbmBase = fbm3(p * 3.1 + vec2(uTime * 0.14, -uTime * 0.1));
    float detail = valueNoise(NOISE_ROT * (p * 6.8 - vec2(uTime * 0.2, uTime * 0.16)) + fbmBase * 1.25);
    float wispMask = smoothstep(0.18, 0.88, fbmBase * 0.65 + detail * 0.42);
    float density = clamp(baseEnvelope * (0.44 + 0.62 * wispMask), 0.0, 0.48) * uOpacity;

    vec2 edgeDist = min(vUv, 1.0 - vUv);
    density *= smoothstep(0.0, 0.08, min(edgeDist.x, edgeDist.y));

    vec3 mistColor = mix(uColor, uAccent, smoothstep(0.68, 0.96, wispMask) * 0.16);
    gl_FragColor = vec4(mistColor * density, density);
  }
`;

const DUST_VERTEX_SHADER = /* glsl */ `
  attribute float aSize;
  attribute float aSeed;
  attribute vec3 aColor;

  varying vec3 vColor;
  varying float vAlpha;

  uniform float uTime;
  uniform float uPixelRatio;
  uniform vec2 uParallax;

  void main() {
    vec3 pos = position;
    float t = uTime * 0.35 + aSeed * 6.28318;
    pos.x += sin(t * 0.85) * 0.14 + uParallax.x * (0.18 + aSeed * 0.36);
    pos.y += cos(t * 0.72) * 0.12 + uParallax.y * (0.14 + aSeed * 0.28);

    vec4 mvPos = modelViewMatrix * vec4(pos, 1.0);
    gl_Position = projectionMatrix * mvPos;
    gl_PointSize = aSize * uPixelRatio * (10.5 / max(2.5, -mvPos.z));
    vColor = aColor;
    vAlpha = 0.24 + 0.26 * sin(t * 1.25 + aSeed * 13.0);
  }
`;

const DUST_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec3 vColor;
  varying float vAlpha;

  void main() {
    vec2 uv = gl_PointCoord - vec2(0.5);
    float d = length(uv);
    if (d > 0.5) discard;
    float falloff = smoothstep(0.5, 0.06, d);
    gl_FragColor = vec4(vColor, falloff * vAlpha);
  }
`;

function seededHash(n: number): number {
  const s = Math.sin(n * 127.1 + 311.7) * 43758.5453123;
  return s - Math.floor(s);
}

/**
 * Refined Sencruzo-inspired Hero atmosphere on the single shared WebGL canvas:
 * - Delayed teal FBM cursor smoke trail (desktop only, zero post-processing cost).
 * - Sparse ambient luminous dust motes in brand teal/orange/soft-white with gentle parallax.
 * - Couples scroll velocity to subtle horizontal typography motion on the DOM variable-font wordmark.
 */
export function createHeroStageSlot(
  initialWidth: number,
  initialHeight: number,
  initialDpr = 1
): WebGLStageSlot {
  const scene = new THREE.Scene();
  scene.background = new THREE.Color(STAGE_BG_HEX);

  const camera = new THREE.PerspectiveCamera(
    HERO_CAMERA_FOV_DEG,
    Math.max(1, initialWidth) / Math.max(1, initialHeight),
    0.1,
    100
  );
  camera.position.set(0, 0, HERO_CAMERA_Z);

  // Subtle ambient dust motes matching SevaConnect palette (#F5F7F7, #3FBFAD, #F28C28)
  const initialIsMobile = isMobileStageViewport(initialWidth);
  const dotCount = initialIsMobile
    ? HERO_AMBIENT_DOT_COUNT.mobile
    : HERO_AMBIENT_DOT_COUNT.desktop;
  const positions = new Float32Array(dotCount * 3);
  const colors = new Float32Array(dotCount * 3);
  const sizes = new Float32Array(dotCount);
  const seeds = new Float32Array(dotCount);

  const palette = [
    new THREE.Color(BRAND_TEAL_HEX),
    new THREE.Color(HERO_TEXT_HEX),
    new THREE.Color(BRAND_ORANGE_HEX)
  ];

  for (let i = 0; i < dotCount; i++) {
    const r1 = seededHash(i * 3 + 1);
    const r2 = seededHash(i * 3 + 2);
    const r3 = seededHash(i * 3 + 3);
    const r4 = seededHash(i * 3 + 4);
    positions[i * 3] = (r1 - 0.5) * 18.0;
    positions[i * 3 + 1] = (r2 - 0.5) * 9.5;
    positions[i * 3 + 2] = -0.8 - r3 * 4.5;

    const cIdx = r4 < 0.52 ? 0 : r4 < 0.86 ? 1 : 2;
    const c = palette[cIdx];
    colors[i * 3] = c.r;
    colors[i * 3 + 1] = c.g;
    colors[i * 3 + 2] = c.b;

    sizes[i] = 1.6 + r3 * 2.4;
    seeds[i] = r4;
  }

  const dustGeometry = new THREE.BufferGeometry();
  dustGeometry.setAttribute("position", new THREE.BufferAttribute(positions, 3));
  dustGeometry.setAttribute("aColor", new THREE.BufferAttribute(colors, 3));
  dustGeometry.setAttribute("aSize", new THREE.BufferAttribute(sizes, 1));
  dustGeometry.setAttribute("aSeed", new THREE.BufferAttribute(seeds, 1));

  const dustUniforms = {
    uTime: { value: 0 },
    uPixelRatio: { value: initialDpr },
    uParallax: { value: new THREE.Vector2(0, 0) }
  };

  const dustMaterial = new THREE.ShaderMaterial({
    uniforms: dustUniforms,
    vertexShader: DUST_VERTEX_SHADER,
    fragmentShader: DUST_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    blending: THREE.AdditiveBlending
  });
  const dustPoints = new THREE.Points(dustGeometry, dustMaterial);
  scene.add(dustPoints);

  // Delayed teal cursor smoke trail plane at z = -2.2 behind the editorial wordmark
  const trailUniformPoints = Array.from(
    { length: TRAIL_POINT_COUNT },
    () => new THREE.Vector4(0.5, 0.5, 0, 0)
  );
  const smokeUniforms = {
    uTime: { value: 0 },
    uAspect: { value: Math.max(1, initialWidth) / Math.max(1, initialHeight) },
    uOpacity: { value: 0 },
    uColor: { value: new THREE.Color(BRAND_TEAL_HEX) },
    uAccent: { value: new THREE.Color(BRAND_ORANGE_HEX) },
    uTrail: { value: trailUniformPoints }
  };

  const smokeGeometry = new THREE.PlaneGeometry(1, 1);
  const smokeMaterial = new THREE.ShaderMaterial({
    uniforms: smokeUniforms,
    vertexShader: SMOKE_VERTEX_SHADER,
    fragmentShader: SMOKE_FRAGMENT_SHADER,
    transparent: true,
    depthWrite: false,
    depthTest: false,
    blending: THREE.AdditiveBlending
  });
  const smokePlane = new THREE.Mesh(smokeGeometry, smokeMaterial);
  smokePlane.position.set(0, 0, HERO_SMOKE_Z);
  scene.add(smokePlane);

  // 14-point smoothed pointer ring buffer state
  const ringBuffer: TrailSample[] = Array.from({ length: TRAIL_POINT_COUNT }, () => ({
    x: 0.5,
    y: 0.5,
    speed: 0
  }));
  let ringHead = 0;
  let sampleAccum = 0;
  let smoothedUvX = 0.5;
  let smoothedUvY = 0.5;
  let prevSmoothedUvX = 0.5;
  let prevSmoothedUvY = 0.5;
  let prevRawNdcX = 0;
  let prevRawNdcY = 0;
  let lastMoveMs = -10000;
  let hasPointerMoved = false;
  let currentFade = 0;
  let currentParallaxX = 0;
  let currentParallaxY = 0;

  let currentWidth = Math.max(1, initialWidth);
  let currentHeight = Math.max(1, initialHeight);
  let smoothedStretchNorm = 0;
  let elapsedSec = 0;
  let wordmarkEl: HTMLElement | null = null;

  const syncDomWordmarkMotion = (scaleX: number, scaleY: number, scrollY: number, isMobile: boolean) => {
    if (typeof document === "undefined") return;
    if (!wordmarkEl || !wordmarkEl.isConnected) {
      wordmarkEl = document.getElementById("hero-wordmark-text");
    }
    if (!wordmarkEl) return;
    const driftY = isMobile ? 0 : Math.min(20, Math.max(0, scrollY * 0.045));
    wordmarkEl.style.transform = `translate3d(0, ${(-driftY).toFixed(2)}px, 0) scale(${scaleX.toFixed(4)}, ${scaleY.toFixed(4)})`;
  };

  const resize = (width: number, height: number, dpr = initialDpr) => {
    currentWidth = Math.max(1, width);
    currentHeight = Math.max(1, height);
    const aspect = currentWidth / currentHeight;
    const isMobile = isMobileStageViewport(currentWidth);

    camera.aspect = aspect;
    camera.updateProjectionMatrix();

    const halfFovRad = (HERO_CAMERA_FOV_DEG * Math.PI) / 360;
    const smokePlaneHeight = 2 * Math.tan(halfFovRad) * (HERO_CAMERA_Z - HERO_SMOKE_Z);
    const smokePlaneWidth = smokePlaneHeight * aspect;
    smokePlane.scale.set(smokePlaneWidth, smokePlaneHeight, 1);
    smokePlane.visible = !isMobile;
    smokeUniforms.uAspect.value = aspect;
    dustUniforms.uPixelRatio.value = dpr;
  };

  resize(initialWidth, initialHeight, initialDpr);

  const update = (ctx: StageFrameContext) => {
    const dt = Math.min(0.05, Math.max(0.001, ctx.dt));
    elapsedSec += dt;

    if (ctx.width !== currentWidth || ctx.height !== currentHeight) {
      resize(ctx.width, ctx.height, ctx.dpr);
    }

    // Gentle parallax for ambient motes
    const targetPX = ctx.isMobile ? 0 : ctx.pointerNdcX;
    const targetPY = ctx.isMobile ? 0 : ctx.pointerNdcY;
    const pAlpha = 1 - Math.exp(-4.5 * dt);
    currentParallaxX += (targetPX - currentParallaxX) * pAlpha;
    currentParallaxY += (targetPY - currentParallaxY) * pAlpha;
    dustUniforms.uTime.value = elapsedSec;
    dustUniforms.uPixelRatio.value = ctx.dpr;
    dustUniforms.uParallax.value.set(currentParallaxX, currentParallaxY);

    // Subtle scroll-velocity motion synced to the variable-font wordmark
    const stretch = computeScrollStretchState(
      smoothedStretchNorm,
      ctx.scrollVelocityPx,
      dt
    );
    smoothedStretchNorm = stretch.smoothedNorm;
    ctx.reportHeroStretch(stretch.scaleX);
    syncDomWordmarkMotion(stretch.scaleX, stretch.scaleY, ctx.scrollY, ctx.isMobile);

    // Desktop-only delayed teal FBM cursor smoke trail
    smokePlane.visible = !ctx.isMobile;
    if (ctx.isMobile) {
      smokeUniforms.uOpacity.value = 0;
      return;
    }

    const targetUvX = Math.max(0, Math.min(1, ctx.pointerNdcX * 0.5 + 0.5));
    const targetUvY = Math.max(0, Math.min(1, ctx.pointerNdcY * 0.5 + 0.5));

    if (ctx.pointerActive) {
      if (!hasPointerMoved) {
        hasPointerMoved = true;
        smoothedUvX = targetUvX;
        smoothedUvY = targetUvY;
        prevSmoothedUvX = targetUvX;
        prevSmoothedUvY = targetUvY;
        prevRawNdcX = ctx.pointerNdcX;
        prevRawNdcY = ctx.pointerNdcY;
        lastMoveMs = ctx.nowMs;
        for (let i = 0; i < TRAIL_POINT_COUNT; i++) {
          ringBuffer[i] = { x: targetUvX, y: targetUvY, speed: 0 };
        }
      } else {
        const moveDist = Math.hypot(ctx.pointerNdcX - prevRawNdcX, ctx.pointerNdcY - prevRawNdcY);
        if (moveDist > 0.002) {
          lastMoveMs = ctx.nowMs;
          prevRawNdcX = ctx.pointerNdcX;
          prevRawNdcY = ctx.pointerNdcY;
        }
      }
    }

    const headAlpha = 1 - Math.exp(-18 * dt);
    smoothedUvX += (targetUvX - smoothedUvX) * headAlpha;
    smoothedUvY += (targetUvY - smoothedUvY) * headAlpha;

    sampleAccum += dt;
    if (sampleAccum >= 0.016) {
      sampleAccum = 0;
      const speed = Math.min(
        1,
        Math.hypot(smoothedUvX - prevSmoothedUvX, smoothedUvY - prevSmoothedUvY) * 24
      );
      prevSmoothedUvX = smoothedUvX;
      prevSmoothedUvY = smoothedUvY;
      ringHead = (ringHead + 1) % TRAIL_POINT_COUNT;
      ringBuffer[ringHead] = { x: smoothedUvX, y: smoothedUvY, speed };
    }

    for (let i = 0; i < TRAIL_POINT_COUNT; i++) {
      const idx = (ringHead - i + TRAIL_POINT_COUNT) % TRAIL_POINT_COUNT;
      const sample = ringBuffer[idx];
      const weight = 1 - i / (TRAIL_POINT_COUNT - 1);
      trailUniformPoints[i].set(
        i === 0 ? smoothedUvX : sample.x,
        i === 0 ? smoothedUvY : sample.y,
        weight,
        i === 0 ? ringBuffer[ringHead].speed : sample.speed
      );
    }

    const targetFade = computeSmokeFadeFactor(ctx.nowMs - lastMoveMs, hasPointerMoved);
    currentFade += (targetFade - currentFade) * (1 - Math.exp(-8.5 * dt));
    if (targetFade === 0 && currentFade < 0.002) {
      currentFade = 0;
    }

    smokeUniforms.uTime.value = elapsedSec;
    smokeUniforms.uOpacity.value = currentFade;
  };

  const onVisibilityChange = (visible: boolean) => {
    if (!visible && smoothedStretchNorm !== 0) {
      smoothedStretchNorm = 0;
      syncDomWordmarkMotion(1, 1, 0, isMobileStageViewport(currentWidth));
    }
  };

  const dispose = () => {
    scene.remove(dustPoints, smokePlane);
    dustGeometry.dispose();
    dustMaterial.dispose();
    smokeGeometry.dispose();
    smokeMaterial.dispose();
    syncDomWordmarkMotion(1, 1, 0, true);
  };

  return {
    id: "hero",
    sectionIds: ["hero"],
    usesBloom: false,
    priority: 10,
    scene,
    camera,
    update,
    resize,
    onVisibilityChange,
    dispose
  };
}

export { HERO_BLOOM_BASE };
