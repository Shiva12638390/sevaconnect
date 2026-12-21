import * as THREE from "three";
import {
  isMobileStageViewport,
  type StageFrameContext,
  type WebGLStageSlot
} from "./heroStageMath";
import {
  PHOTO_CAMERA_FOV_DEG,
  PHOTO_CAMERA_Z,
  PHOTO_DEFAULT_IMAGE_URL,
  clampDissolveProgress,
  computeTileSeedVectors,
  createProceduralPhotoPixels,
  getPhotoGridDimensions,
  rectToWorldPlane
} from "./photoDissolveMath";

export interface PhotoDissolveSlotOptions {
  /** Unique slot ID within SharedWebGLStage (defaults to "photo-dissolve") */
  id?: string;
  /** DOM section IDs that activate rendering of this slot */
  sectionIds?: readonly string[];
  /** DOM element ID whose bounding rect frames the photo plane */
  anchorElementId?: string;
  /** Source photo URL sampled via offscreen <canvas> */
  imageUrl?: string;
  /** Optional ordered sequence of photo URLs for multi-photo dissolve inside one section */
  imageUrls?: readonly string[];
  /** Render priority within SharedWebGLStage */
  priority?: number;
  /** Initial dissolve progress in [0, 1] */
  initialProgress?: number;
}

export interface PhotoDissolveSlot extends WebGLStageSlot {
  setProgress: (progress: number) => void;
  getProgress: () => number;
  setImageIndex: (index: number) => void;
}

const DEFAULT_SECTION_IDS = ["impact-showcase"] as const;
const DEFAULT_ANCHOR_ID = "impact-showcase";

const PHOTO_DISSOLVE_VERTEX_SHADER = /* glsl */ `
  attribute vec2 aHomePos;
  attribute vec3 aTileColor;
  attribute vec4 aScatter;
  attribute vec4 aRotSeed;

  uniform float uProgress;
  uniform float uTime;
  uniform vec2 uPlaneSize;
  uniform vec2 uGridSize;
  uniform vec2 uPointerTilt;
  uniform vec2 uPointerLocal;
  uniform float uPointerStrength;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vBlur;
  varying float vCornerRadius;
  varying float vOpacity;
  varying float vGlint;

  mat3 buildEulerXYZ(vec3 ang) {
    float cx = cos(ang.x);
    float sx = sin(ang.x);
    float cy = cos(ang.y);
    float sy = sin(ang.y);
    float cz = cos(ang.z);
    float sz = sin(ang.z);

    return mat3(
      cy * cz, cy * sz, -sy,
      sx * sy * cz - cx * sz, sx * sy * sz + cx * cz, sx * cy,
      cx * sy * cz + sx * sz, cx * sy * sz - sx * cz, cx * cy
    );
  }

  void main() {
    vUv = uv;
    vColor = aTileColor;

    float p = clamp(uProgress, 0.0, 1.0);
    float delay = aRotSeed.w;
    float localP = p <= 0.0001 ? 0.0 : smoothstep(delay, 1.0, p);
    float easeOut = 1.0 - pow(1.0 - localP, 2.2);

    // Base sharp photo tile footprint (slight overlap eliminates sub-pixel seam hairlines at 0%)
    vec2 tileSize = (uPlaneSize / uGridSize) * mix(1.045, 0.96, easeOut);
    float depthLayer = aScatter.w;
    float nearFactor = max(0.0, depthLayer);
    float scaleBoost = 1.0 + nearFactor * 0.65 * easeOut - max(0.0, -depthLayer) * 0.22 * easeOut;

    vec3 localVert = vec3(position.xy * tileSize * scaleBoost, 0.0);

    // Smooth 3D rotation around each tile's own center as it dissolves
    vec3 rotAngles = aRotSeed.xyz * easeOut;
    mat3 rotMat = buildEulerXYZ(rotAngles);
    localVert = rotMat * localVert;

    // Gentle curl-based swirling scatter trajectory + optical depth z-layer separation
    float swirlAmp = sin(localP * 3.14159265) * 0.28 * uPlaneSize.y * 0.14;
    vec2 swirlOffset = vec2(
      sin(aRotSeed.z * 1.7 + localP * 3.14159265 + uTime * 0.35),
      cos(aRotSeed.y * 1.5 + localP * 3.14159265 - uTime * 0.28)
    ) * swirlAmp;

    vec2 homeWorld = aHomePos * uPlaneSize;
    // Pointer/touch wind blows nearby tiles outward before settling smoothly back
    vec2 pDiff = homeWorld - uPointerLocal;
    float pDist = length(pDiff);
    float blowRadius = max(0.55, uPlaneSize.y * 0.24);
    float blowFactor = uPointerStrength * (1.0 - smoothstep(0.0, blowRadius, pDist));
    vec2 blowDir = pDist > 0.001 ? normalize(pDiff) : vec2(0.7, 0.7);
    vec2 blowOffset = blowDir * blowFactor * uPlaneSize.y * 0.26;

    vec3 worldPos = vec3(
      homeWorld.x + aScatter.x * easeOut * uPlaneSize.x * 0.34 + swirlOffset.x + blowOffset.x,
      homeWorld.y + aScatter.y * easeOut * uPlaneSize.y * 0.34 + swirlOffset.y + blowOffset.y,
      aScatter.z * easeOut * 3.15 + blowFactor * 0.9
    );

    // Subtle pointer tilt on the assembled/dissolving plane
    mat3 tiltMat = buildEulerXYZ(vec3(uPointerTilt.x, uPointerTilt.y, 0.0));
    vec3 finalPos = tiltMat * (worldPos + localVert);

    // Optical edge lighting catch as tiles tumble past the camera
    vec3 tileNormal = normalize(tiltMat * (rotMat * vec3(0.0, 0.0, 1.0)));
    vec3 lightDir = normalize(vec3(0.35, 0.55, 0.85));
    float spec = pow(max(0.0, abs(dot(tileNormal, lightDir))), 6.0);

    // Depth-of-field bokeh softness on near-camera and far-depth scattered tiles
    vBlur = clamp((nearFactor * 0.85 + max(0.0, -depthLayer - 0.35) * 0.55) * easeOut, 0.0, 1.0);
    vCornerRadius = easeOut * 0.24;
    vOpacity = 1.0 - smoothstep(0.76, 1.0, localP) * (nearFactor > 0.45 ? 0.58 : 0.24);
    vGlint = (1.0 - spec) * 0.22 * easeOut;

    gl_Position = projectionMatrix * modelViewMatrix * vec4(finalPos, 1.0);
  }
`;

const PHOTO_DISSOLVE_FRAGMENT_SHADER = /* glsl */ `
  precision highp float;

  varying vec2 vUv;
  varying vec3 vColor;
  varying float vBlur;
  varying float vCornerRadius;
  varying float vOpacity;
  varying float vGlint;

  float sdRoundedBox(vec2 p, vec2 b, float r) {
    vec2 q = abs(p) - b + r;
    return length(max(q, 0.0)) + min(max(q.x, q.y), 0.0) - r;
  }

  void main() {
    // At progress === 0 (sharp photo wall), vCornerRadius and vBlur are 0 -> crisp solid seamless tile
    float mask = 1.0;
    if (vCornerRadius > 0.001 || vBlur > 0.001) {
      vec2 centered = vUv - 0.5;
      float feather = 0.008 + vBlur * 0.26;
      float d = sdRoundedBox(centered, vec2(0.5 - feather * 0.42), vCornerRadius);
      mask = 1.0 - smoothstep(-feather, feather, d);
    }

    // Subtle warm/teal sheen on tilted flying tile facets
    vec3 col = vColor + mix(vec3(0.247, 0.749, 0.678), vec3(0.949, 0.549, 0.157), smoothstep(-0.2, 0.4, vUv.y - 0.5)) * vGlint;
    float alpha = mask * vOpacity;

    if (alpha < 0.006) discard;
    gl_FragColor = vec4(col, alpha);
  }
`;

function fillColorsFromRgba(target: Float32Array, rgba: Uint8Array | Uint8ClampedArray, count: number): void {
  const maxPixels = Math.min(count, Math.floor(rgba.length / 4));
  for (let i = 0; i < maxPixels; i++) {
    const src = i * 4;
    const dst = i * 3;
    target[dst] = rgba[src] / 255;
    target[dst + 1] = rgba[src + 1] / 255;
    target[dst + 2] = rgba[src + 2] / 255;
  }
}

/**
 * Builds the Phase 4 120x80 (desktop) / 60x40 (mobile) Photo-to-Tile Dissolve slot.
 * Renders a single GPU-instanced plane grid that forms a razor-sharp image at progress=0
 * and smoothly tumbles/scatters into depth-of-field bokeh tiles at progress=1,
 * reversing identically on scroll-up.
 */
export function createPhotoDissolveSlot(
  initialWidth: number,
  initialHeight: number,
  _initialDpr = 1,
  options: PhotoDissolveSlotOptions = {}
): PhotoDissolveSlot {
  const safeW = Math.max(1, initialWidth);
  const safeH = Math.max(1, initialHeight);
  const isMobile = isMobileStageViewport(safeW);
  const grid = getPhotoGridDimensions(isMobile);
  const anchorId = options.anchorElementId ?? DEFAULT_ANCHOR_ID;
  const _defaultImageUrl = options.imageUrl ?? PHOTO_DEFAULT_IMAGE_URL;
  void _defaultImageUrl;

  const scene = new THREE.Scene();
  const camera = new THREE.PerspectiveCamera(
    PHOTO_CAMERA_FOV_DEG,
    safeW / safeH,
    0.1,
    40
  );
  camera.position.set(0, 0, PHOTO_CAMERA_Z);

  const root = new THREE.Group();
  scene.add(root);

  const homePosData = new Float32Array(grid.count * 2);
  const colorData = new Float32Array(grid.count * 3);
  const scatterData = new Float32Array(grid.count * 4);
  const rotSeedData = new Float32Array(grid.count * 4);

  // Immediately populate procedural fallback colors so frame 1 is never blank
  const fallbackPixels = createProceduralPhotoPixels(grid.cols, grid.rows);
  fillColorsFromRgba(colorData, fallbackPixels, grid.count);

  let idx = 0;
  for (let row = 0; row < grid.rows; row++) {
    for (let col = 0; col < grid.cols; col++) {
      const i2 = idx * 2;
      const i4 = idx * 4;
      const homeX = (col + 0.5) / grid.cols - 0.5;
      const homeY = 0.5 - (row + 0.5) / grid.rows;
      const seed = computeTileSeedVectors(col, row, grid.cols, grid.rows);

      homePosData[i2] = homeX;
      homePosData[i2 + 1] = homeY;

      scatterData[i4] = seed.vx;
      scatterData[i4 + 1] = seed.vy;
      scatterData[i4 + 2] = seed.vz;
      scatterData[i4 + 3] = seed.depthLayer;

      rotSeedData[i4] = seed.rx;
      rotSeedData[i4 + 1] = seed.ry;
      rotSeedData[i4 + 2] = seed.rz;
      rotSeedData[i4 + 3] = seed.delay;
      idx++;
    }
  }

  const baseGeometry = new THREE.PlaneGeometry(1, 1);
  const colorAttr = new THREE.InstancedBufferAttribute(colorData, 3);
  baseGeometry.setAttribute("aHomePos", new THREE.InstancedBufferAttribute(homePosData, 2));
  baseGeometry.setAttribute("aTileColor", colorAttr);
  baseGeometry.setAttribute("aScatter", new THREE.InstancedBufferAttribute(scatterData, 4));
  baseGeometry.setAttribute("aRotSeed", new THREE.InstancedBufferAttribute(rotSeedData, 4));

  const uniforms = {
    uProgress: { value: clampDissolveProgress(options.initialProgress ?? 0) },
    uTime: { value: 0 },
    uPlaneSize: { value: new THREE.Vector2(5.2, 3.45) },
    uGridSize: { value: new THREE.Vector2(grid.cols, grid.rows) },
    uPointerTilt: { value: new THREE.Vector2(0, 0) },
    uPointerLocal: { value: new THREE.Vector2(99, 99) },
    uPointerStrength: { value: 0 }
  };

  const material = new THREE.ShaderMaterial({
    vertexShader: PHOTO_DISSOLVE_VERTEX_SHADER,
    fragmentShader: PHOTO_DISSOLVE_FRAGMENT_SHADER,
    uniforms,
    transparent: true,
    depthWrite: false,
    side: THREE.DoubleSide
  });

  const mesh = new THREE.InstancedMesh(baseGeometry, material, grid.count);
  mesh.frustumCulled = false;

  // Identity instance matrices (all per-tile motion runs entirely inside vertex shader)
  const identity = new THREE.Matrix4();
  for (let i = 0; i < grid.count; i++) {
    mesh.setMatrixAt(i, identity);
  }
  mesh.instanceMatrix.needsUpdate = true;
  root.add(mesh);

  let currentWidth = safeW;
  let currentHeight = safeH;
  let currentProgress = clampDissolveProgress(options.initialProgress ?? 0);
  let targetTiltX = 0;
  let targetTiltY = 0;
  let currentTiltX = 0;
  let currentTiltY = 0;
  let pointerStrength = 0;
  let elapsedSec = 0;
  let disposed = false;

  const imageUrls =
    options.imageUrls && options.imageUrls.length > 0
      ? options.imageUrls
      : [options.imageUrl ?? PHOTO_DEFAULT_IMAGE_URL];
  const sampledPalettes: Array<Float32Array | null> = imageUrls.map(() => null);
  const loadedImgs: Array<HTMLImageElement | null> = imageUrls.map(() => null);
  let activeImageIdx = 0;

  // Sample every photo URL once into cached Float32Array pixel buffers using aspect-preserving cover crop
  const sampleImageAt = (index: number, url: string) => {
    if (typeof Image === "undefined" || typeof document === "undefined" || !url) return;
    const loader = new Image();
    loadedImgs[index] = loader;
    if (/^https?:\/\//i.test(url)) {
      loader.crossOrigin = "anonymous";
    }
    loader.onload = () => {
      if (disposed) return;
      const offscreen = document.createElement("canvas");
      offscreen.width = grid.cols;
      offscreen.height = grid.rows;
      const ctx = offscreen.getContext("2d", { willReadFrequently: true });
      if (!ctx) return;

      ctx.imageSmoothingEnabled = true;
      ctx.imageSmoothingQuality = "high";

      const natW = Math.max(1, loader.naturalWidth || loader.width);
      const natH = Math.max(1, loader.naturalHeight || loader.height);
      const srcAspect = natW / natH;
      const dstAspect = grid.cols / grid.rows;
      let sx = 0;
      let sy = 0;
      let sw = natW;
      let sh = natH;
      if (srcAspect > dstAspect) {
        sw = natH * dstAspect;
        sx = (natW - sw) * 0.5;
      } else if (srcAspect < dstAspect) {
        sh = natW / dstAspect;
        sy = (natH - sh) * 0.5;
      }
      ctx.drawImage(loader, sx, sy, sw, sh, 0, 0, grid.cols, grid.rows);

      try {
        const pixels = ctx.getImageData(0, 0, grid.cols, grid.rows).data;
        const buf = new Float32Array(grid.count * 3);
        fillColorsFromRgba(buf, pixels, grid.count);
        sampledPalettes[index] = buf;
        if (activeImageIdx === index) {
          colorData.set(buf);
          colorAttr.needsUpdate = true;
        }
      } catch {
        // Keep procedural fallback cleanly if canvas is tainted
      }
    };
    loader.onerror = () => {
      // Keep procedural fallback silently if image is missing or unreachable
    };
    loader.src = url;
  };

  imageUrls.forEach((url, i) => sampleImageAt(i, url));

  const setImageIndex = (nextIdx: number) => {
    const clampedIdx = Math.max(0, Math.min(imageUrls.length - 1, Math.floor(nextIdx)));
    if (clampedIdx === activeImageIdx) return;
    activeImageIdx = clampedIdx;
    const cached = sampledPalettes[clampedIdx];
    if (cached) {
      colorData.set(cached);
      colorAttr.needsUpdate = true;
    }
  };

  const syncAnchorBounds = () => {
    if (typeof document === "undefined") return;
    const sectionEl = document.getElementById(anchorId);
    const anchorEl = sectionEl?.querySelector<HTMLElement>("[data-photo-dissolve-anchor]") ?? sectionEl;

    if (anchorEl) {
      const rect = anchorEl.getBoundingClientRect();
      if (rect.width > 12 && rect.height > 12) {
        const bounds = rectToWorldPlane(
          rect,
          currentWidth,
          currentHeight,
          PHOTO_CAMERA_Z,
          PHOTO_CAMERA_FOV_DEG
        );
        root.position.set(bounds.x, bounds.y, 0);
        // Preserve 3:2 photo aspect ratio cleanly inside anchor box
        const desiredAspect = 1.5;
        let fitW = bounds.width;
        let fitH = fitW / desiredAspect;
        if (fitH > bounds.height) {
          fitH = bounds.height;
          fitW = fitH * desiredAspect;
        }
        uniforms.uPlaneSize.value.set(Math.max(0.8, fitW), Math.max(0.55, fitH));
        return;
      }
    }

    const visibleHeight = 2 * Math.tan((PHOTO_CAMERA_FOV_DEG * Math.PI) / 360) * PHOTO_CAMERA_Z;
    const visibleWidth = visibleHeight * (currentWidth / currentHeight);
    const fallbackW = Math.min(visibleWidth * 0.72, visibleHeight * 0.62 * 1.5);
    root.position.set(0, 0, 0);
    uniforms.uPlaneSize.value.set(fallbackW, fallbackW / 1.5);
  };

  syncAnchorBounds();

  const setProgress = (progress: number) => {
    currentProgress = clampDissolveProgress(progress);
    uniforms.uProgress.value = currentProgress;
  };

  const getProgress = () => currentProgress;

  const resize = (width: number, height: number, _dpr: number) => {
    currentWidth = Math.max(1, width);
    currentHeight = Math.max(1, height);
    camera.aspect = currentWidth / currentHeight;
    camera.updateProjectionMatrix();
    syncAnchorBounds();
  };

  const update = (ctx: StageFrameContext) => {
    const dt = Math.min(0.05, Math.max(0.001, Number.isFinite(ctx.dt) ? ctx.dt : 0.016));
    elapsedSec += dt;

    syncAnchorBounds();

    const maxTiltRad = (3 * Math.PI) / 180;
    if (!ctx.isMobile && ctx.pointerActive) {
      targetTiltY = Math.max(-maxTiltRad, Math.min(maxTiltRad, ctx.pointerNdcX * maxTiltRad));
      targetTiltX = Math.max(-maxTiltRad, Math.min(maxTiltRad, -ctx.pointerNdcY * maxTiltRad));
    } else {
      targetTiltX = 0;
      targetTiltY = 0;
    }

    const lerp = 1 - Math.exp(-5.0 * dt);
    currentTiltX += (targetTiltX - currentTiltX) * lerp;
    currentTiltY += (targetTiltY - currentTiltY) * lerp;

    if (ctx.pointerActive) {
      const visH = 2 * Math.tan((PHOTO_CAMERA_FOV_DEG * Math.PI) / 360) * PHOTO_CAMERA_Z;
      const visW = visH * (currentWidth / currentHeight);
      const worldPX = ctx.pointerNdcX * (visW * 0.5) - root.position.x;
      const worldPY = ctx.pointerNdcY * (visH * 0.5) - root.position.y;
      uniforms.uPointerLocal.value.set(worldPX, worldPY);
      pointerStrength += (1 - pointerStrength) * Math.min(1, dt * 8);
    } else {
      pointerStrength *= Math.exp(-2.8 * dt);
    }

    uniforms.uProgress.value = currentProgress;
    uniforms.uTime.value = elapsedSec;
    uniforms.uPointerTilt.value.set(currentTiltX, currentTiltY);
    uniforms.uPointerStrength.value = pointerStrength;
  };

  const dispose = () => {
    disposed = true;
    for (let i = 0; i < loadedImgs.length; i++) {
      const loader = loadedImgs[i];
      if (loader) {
        loader.onload = null;
        loader.onerror = null;
        loadedImgs[i] = null;
      }
    }
    scene.remove(root);
    root.remove(mesh);
    baseGeometry.dispose();
    material.dispose();
  };

  return {
    id: options.id ?? "photo-dissolve",
    sectionIds: options.sectionIds ?? DEFAULT_SECTION_IDS,
    usesBloom: false,
    priority: options.priority ?? 4,
    scene,
    camera,
    update,
    resize,
    setProgress,
    getProgress,
    setImageIndex,
    dispose
  };
}
