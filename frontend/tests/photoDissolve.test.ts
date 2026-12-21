import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  PHOTO_CAMERA_FOV_DEG,
  PHOTO_CAMERA_Z,
  PHOTO_DEFAULT_IMAGE_URL,
  PHOTO_GRID_COLS,
  PHOTO_GRID_ROWS,
  PHOTO_MOBILE_GRID_COLS,
  PHOTO_MOBILE_GRID_ROWS,
  clampDissolveProgress,
  computeTileDissolveState,
  createProceduralPhotoPixels,
  getPhotoGridDimensions,
  rectToWorldPlane
} from "../src/components/landing/webgl/photoDissolveMath.ts";

const rootDir = path.resolve(import.meta.dirname, "..");

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(rootDir, "src", rel), "utf8");
}

test("photo dissolve grid counts match 140x90 desktop (12,600) and 90x60 mobile (5,400)", () => {
  assert.equal(PHOTO_GRID_COLS, 140);
  assert.equal(PHOTO_GRID_ROWS, 90);
  assert.equal(PHOTO_MOBILE_GRID_COLS, 90);
  assert.equal(PHOTO_MOBILE_GRID_ROWS, 60);

  const desk = getPhotoGridDimensions(false);
  assert.deepEqual(desk, { cols: 140, rows: 90, count: 12_600 });

  const mob = getPhotoGridDimensions(true);
  assert.deepEqual(mob, { cols: 90, rows: 60, count: 5_400 });

  assert.equal(clampDissolveProgress(-0.5), 0);
  assert.equal(clampDissolveProgress(1.8), 1);
  assert.equal(clampDissolveProgress(Number.NaN), 0);
});

test("computeTileDissolveState is flat and exact at progress=0, scatters finitely at 0.5 & 1.0, and reverses identically", () => {
  const samples: Array<[number, number]> = [
    [0, 0],
    [15, 22],
    [60, 40],
    [95, 18],
    [119, 79]
  ];

  let scatteredMotionCount = 0;
  let bokehBlurCount = 0;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (const [col, row] of samples) {
    const atZero = computeTileDissolveState(col, row, 0);
    assert.equal(atZero.x, atZero.homeX);
    assert.equal(atZero.y, atZero.homeY);
    assert.equal(atZero.z, 0);
    assert.equal(atZero.rotX, 0);
    assert.equal(atZero.rotY, 0);
    assert.equal(atZero.rotZ, 0);
    assert.equal(atZero.scale, 1);
    assert.equal(atZero.blur, 0);
    assert.equal(atZero.opacity, 1);

    for (const p of [0.5, 1.0]) {
      const state = computeTileDissolveState(col, row, p);
      for (const val of [
        state.x,
        state.y,
        state.z,
        state.rotX,
        state.rotY,
        state.rotZ,
        state.scale,
        state.blur,
        state.opacity
      ]) {
        assert.ok(Number.isFinite(val), `Non-finite state at (${col},${row}) p=${p}`);
      }
      assert.ok(state.scale > 0 && state.blur >= 0 && state.blur <= 1);
      assert.ok(state.opacity >= 0 && state.opacity <= 1);
      if (p === 1.0) {
        const dist = Math.hypot(state.x - state.homeX, state.y - state.homeY, state.z);
        if (dist > 0.2) scatteredMotionCount++;
        if (state.blur > 0.05) bokehBlurCount++;
        minZ = Math.min(minZ, state.z);
        maxZ = Math.max(maxZ, state.z);
      }
    }

    // Exact reversibility (0 -> 1 -> 0)
    const afterFull = computeTileDissolveState(col, row, 1.0);
    assert.notEqual(afterFull.rotX, 0);
    const returnedZero = computeTileDissolveState(col, row, 0);
    assert.deepEqual(returnedZero, atZero);
  }

  assert.equal(scatteredMotionCount, samples.length);
  assert.ok(bokehBlurCount >= 2, `Expected depth-of-field bokeh tiles, got ${bokehBlurCount}`);
  assert.ok(maxZ - minZ > 1.2, `Expected meaningful z-layer depth separation, got ${(maxZ - minZ).toFixed(3)}`);
});

test("createProceduralPhotoPixels & rectToWorldPlane produce valid brand-safe outputs", () => {
  const rgba = createProceduralPhotoPixels(24, 16);
  assert.equal(rgba.length, 24 * 16 * 4);
  for (let i = 0; i < rgba.length; i += 4) {
    const r = rgba[i];
    const g = rgba[i + 1];
    const b = rgba[i + 2];
    const a = rgba[i + 3];
    assert.equal(a, 255);
    assert.equal(r > g + 18 && b > g + 18, false, `Purple pixel detected: (${r},${g},${b})`);
  }

  const bounds = rectToWorldPlane(
    { left: 320, top: 200, width: 640, height: 400 },
    1280,
    800,
    PHOTO_CAMERA_Z,
    PHOTO_CAMERA_FOV_DEG
  );
  assert.ok(Math.abs(bounds.x) < 1e-6);
  assert.ok(Math.abs(bounds.y) < 1e-6);
  assert.ok(bounds.width > 0 && bounds.height > 0);
});

test("PhotoDissolveScene enforces InstancedMesh, PlaneGeometry(1,1), ShaderMaterial, /images/ngo-field-impact.jpg, anchor bounds, setProgress, and dispose", () => {
  assert.equal(PHOTO_DEFAULT_IMAGE_URL, "/images/ngo-field-impact.jpg");
  assert.ok(
    fs.existsSync(path.join(rootDir, "public", "images", "ngo-field-impact.jpg")),
    "Expected public/images/ngo-field-impact.jpg to exist"
  );
  const src = readSrc("components/landing/webgl/PhotoDissolveScene.ts");
  assert.match(src, /new THREE\.InstancedMesh/);
  assert.match(src, /new THREE\.PlaneGeometry\(1,\s*1\)/);
  assert.match(src, /new THREE\.ShaderMaterial/);
  assert.match(src, /PHOTO_DEFAULT_IMAGE_URL|\/images\/ngo-field-impact\.jpg/);
  assert.match(src, /getBoundingClientRect\(\)/);
  assert.match(src, /usesBloom:\s*false/);
  assert.match(src, /setProgress/);
  assert.match(src, /baseGeometry\.dispose\(\)/);
  assert.match(src, /material\.dispose\(\)/);
  assert.equal(/purple|violet|fuchsia/i.test(src), false);
});

test("PeachFlutedCtaBand uses 6 fluted ribs, #0B0F10/#3FBFAD/#F28C28, italic Newsreader serif, MagneticButton, zero canvas/purple/tech copy", () => {
  const src = readSrc("components/landing/PeachFlutedCtaBand.tsx");
  assert.match(src, /grid-cols-6/);
  assert.match(src, /backdrop-blur-md/);
  assert.match(src, /border-r border-white\/10/);
  assert.match(src, /#0B0F10/);
  assert.match(src, /#3FBFAD/);
  assert.match(src, /#F28C28/);
  assert.match(src, /font-serif.*italic/);
  assert.match(src, /MagneticButton/);
  assert.match(src, /usePrefersReducedMotion/);
  assert.match(src, /prefers-reduced-motion:\s*reduce/);
  assert.match(src, /Apply to Volunteer/);
  assert.match(src, /Explore Nearby Events/);
  assert.equal(/<canvas/i.test(src), false, "PeachFlutedCtaBand must not create an extra <canvas>");
  assert.equal(/purple|violet|fuchsia|globe/i.test(src), false);

  const bannedUiCopy = /\b(Lenis|GSAP|ScrollTrigger|Three\.js|WebGL|CSS|GPU|canvas|fluted|backdrop)\b/i;
  const jsxTextLines = src
    .split(/\r?\n/)
    .filter(
      (line) =>
        !/^\s*(import|export|const|interface|\/\/|\*|\/\*|\{\/\*)/.test(line) &&
        !/className=/.test(line) &&
        !/seva-fluted-orb/.test(line) &&
        !/\bFLUTED_RIB_INDEXES\b/.test(line) &&
        !/\bPeachFlutedCtaBand\b/.test(line) &&
        !/backdrop-blur/.test(line) &&
        !/sevaFlutedDrift/.test(line)
    );
  const badLine = jsxTextLines.find((line) => bannedUiCopy.test(line));
  assert.equal(badLine, undefined, `User-facing copy must not contain technical jargon: ${badLine ?? ""}`);

  const bannedAttrCopy = /\b(aria-label|title|placeholder)\s*=\s*"[^"]*\b(Lenis|GSAP|Three\.js|WebGL|CSS|GPU|canvas|fluted|backdrop)\b[^"]*"/i;
  assert.equal(bannedAttrCopy.test(src), false, "DOM accessibility attributes must not contain technical jargon");
});
