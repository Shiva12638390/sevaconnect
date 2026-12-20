import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import {
  COMMUNITY_DESKTOP_PARTICLE_COUNT,
  COMMUNITY_MOBILE_PARTICLE_COUNT,
  COMMUNITY_TRAIL_COUNT,
  MAX_COMMUNITY_TILT_RAD,
  computeCommunityTiltTargets,
  getCommunityParticleCount,
  sampleCommunityFigurePure
} from "../src/components/landing/webgl/communityFigureSampler.ts";

const rootDir = path.resolve(import.meta.dirname, "..");

function readWebglSrc(filename: string): string {
  return fs.readFileSync(path.join(rootDir, "src", "components", "landing", "webgl", filename), "utf8");
}

test("community figure particle counts match desktop (36k-45k) and mobile (8k) targets", () => {
  assert.ok(
    COMMUNITY_DESKTOP_PARTICLE_COUNT >= 36_000 && COMMUNITY_DESKTOP_PARTICLE_COUNT <= 45_000,
    `Expected desktop particle count in 36k-45k range, got ${COMMUNITY_DESKTOP_PARTICLE_COUNT}`
  );
  assert.equal(COMMUNITY_MOBILE_PARTICLE_COUNT, 8_000);
  assert.equal(getCommunityParticleCount(false), COMMUNITY_DESKTOP_PARTICLE_COUNT);
  assert.equal(getCommunityParticleCount(true), COMMUNITY_MOBILE_PARTICLE_COUNT);
  assert.equal(COMMUNITY_TRAIL_COUNT, 6);
});

test("sampleCommunityFigurePure produces exact typed buffers with finite volumetric bounds and deterministic output", () => {
  const mobile = sampleCommunityFigurePure(COMMUNITY_MOBILE_PARTICLE_COUNT, 42);
  assert.equal(mobile.count, COMMUNITY_MOBILE_PARTICLE_COUNT);
  assert.equal(mobile.positions.length, COMMUNITY_MOBILE_PARTICLE_COUNT * 3);
  assert.equal(mobile.colors.length, COMMUNITY_MOBILE_PARTICLE_COUNT * 3);
  assert.equal(mobile.sizes.length, COMMUNITY_MOBILE_PARTICLE_COUNT);
  assert.equal(mobile.seeds.length, COMMUNITY_MOBILE_PARTICLE_COUNT);

  let minX = Infinity;
  let maxX = -Infinity;
  let minY = Infinity;
  let maxY = -Infinity;
  let minZ = Infinity;
  let maxZ = -Infinity;

  for (let i = 0; i < mobile.count; i++) {
    const i3 = i * 3;
    const x = mobile.positions[i3];
    const y = mobile.positions[i3 + 1];
    const z = mobile.positions[i3 + 2];

    assert.ok(Number.isFinite(x) && Number.isFinite(y) && Number.isFinite(z), `Non-finite position at ${i}`);
    assert.ok(Math.abs(x) <= 3.0, `x out of bounds at ${i}: ${x}`);
    assert.ok(Math.abs(y) <= 2.6, `y out of bounds at ${i}: ${y}`);
    assert.ok(Math.abs(z) <= 1.1, `z out of bounds at ${i}: ${z}`);

    minX = Math.min(minX, x);
    maxX = Math.max(maxX, x);
    minY = Math.min(minY, y);
    maxY = Math.max(maxY, y);
    minZ = Math.min(minZ, z);
    maxZ = Math.max(maxZ, z);

    const size = mobile.sizes[i];
    const seed = mobile.seeds[i];
    assert.ok(Number.isFinite(size) && size >= 0.5 && size <= 3.5, `Unexpected particle size at ${i}: ${size}`);
    assert.ok(Number.isFinite(seed) && seed >= 0 && seed <= 1, `Unexpected seed at ${i}: ${seed}`);
  }

  // Silhouette must span meaningfully across all 3 axes (organic volumetric depth)
  assert.ok(maxX - minX > 3.2, `Expected wide linked-figure span, got ${(maxX - minX).toFixed(3)}`);
  assert.ok(maxY - minY > 3.2, `Expected full heart-arch height, got ${(maxY - minY).toFixed(3)}`);
  assert.ok(maxZ - minZ > 0.55, `Expected 3D volumetric z depth, got ${(maxZ - minZ).toFixed(3)}`);

  // Deterministic reproducibility
  const repeat = sampleCommunityFigurePure(256, 12345);
  const repeatCheck = sampleCommunityFigurePure(256, 12345);
  assert.deepEqual(repeat.positions, repeatCheck.positions);
  assert.deepEqual(repeat.colors, repeatCheck.colors);
  assert.deepEqual(repeat.sizes, repeatCheck.sizes);
  assert.deepEqual(repeat.seeds, repeatCheck.seeds);
});

test("sampleCommunityFigurePure uses strictly white/teal/orange palette with zero purple hues across desktop count", () => {
  const desktop = sampleCommunityFigurePure(COMMUNITY_DESKTOP_PARTICLE_COUNT, 777);
  assert.equal(desktop.count, COMMUNITY_DESKTOP_PARTICLE_COUNT);
  assert.equal(desktop.positions.length, COMMUNITY_DESKTOP_PARTICLE_COUNT * 3);

  let whiteCount = 0;
  let tealCount = 0;
  let orangeCount = 0;

  for (let i = 0; i < desktop.count; i++) {
    const i3 = i * 3;
    const r = desktop.colors[i3];
    const g = desktop.colors[i3 + 1];
    const b = desktop.colors[i3 + 2];

    assert.ok(r >= 0 && r <= 1 && g >= 0 && g <= 1 && b >= 0 && b <= 1, `Color out of [0,1] at ${i}`);
    // Reject purple/violet/magenta hues where both red and blue clearly exceed green
    assert.equal(r > g + 0.04 && b > g + 0.04, false, `Purple/magenta pixel detected at ${i}: (${r}, ${g}, ${b})`);
    assert.equal(b > g + 0.06, false, `Blue/violet-dominant pixel detected at ${i}: (${r}, ${g}, ${b})`);

    const maxC = Math.max(r, g, b);
    const minC = Math.min(r, g, b);
    if (maxC - minC < 0.14 && maxC > 0.72) whiteCount++;
    else if (g > r + 0.08 && b > r + 0.05) tealCount++;
    else if (r > g + 0.08 && g > b + 0.05) orangeCount++;
  }

  assert.ok(whiteCount > 1000, `Expected strong crisp white presence, got ${whiteCount}`);
  assert.ok(tealCount > 1000, `Expected strong teal #3FBFAD presence, got ${tealCount}`);
  assert.ok(orangeCount > 1000, `Expected strong orange #F28C28 heart/clasp presence, got ${orangeCount}`);
});

test("computeCommunityTiltTargets caps pointer tilt at +/-6 deg and disables tilt on mobile", () => {
  assert.ok(Math.abs(MAX_COMMUNITY_TILT_RAD - (6 * Math.PI) / 180) < 1e-9);
  assert.deepEqual(computeCommunityTiltTargets(1, -1, true), { rotX: 0, rotY: 0 });

  const desk = computeCommunityTiltTargets(2.5, -2.5, false);
  assert.ok(Math.abs(desk.rotY) <= MAX_COMMUNITY_TILT_RAD + 1e-9);
  assert.ok(Math.abs(desk.rotX) <= MAX_COMMUNITY_TILT_RAD + 1e-9);
  assert.ok(desk.rotY > 0 && desk.rotX > 0);
});

test("CommunityFigureScene enforces AdditiveBlending, depthWrite false, cursor hole + trail[6], touch support, no bloom, and clean disposal", () => {
  const src = readWebglSrc("CommunityFigureScene.ts");
  assert.match(src, /THREE\.Points/);
  assert.match(src, /THREE\.ShaderMaterial/);
  assert.match(src, /THREE\.AdditiveBlending/);
  assert.match(src, /depthWrite:\s*false/);
  assert.match(src, /usesBloom:\s*false/);
  assert.match(src, /uMouse/);
  assert.match(src, /uTrail/);
  assert.match(src, /raisedCos|cos\(PI\s*\*/);
  assert.match(src, /touchmove/);
  assert.match(src, /geometry\.dispose\(\)/);
  assert.match(src, /material\.dispose\(\)/);
  assert.equal(/purple|violet|fuchsia/i.test(src), false, "CommunityFigureScene must not reference banned hues");
});
