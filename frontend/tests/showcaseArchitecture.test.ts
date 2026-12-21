import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { buildHeroShapeTargets } from "../src/components/landing/heroParticleShapes.ts";
import {
  HERO_BLOOM_BASE,
  MAX_HERO_STRETCH_X,
  MAX_TILT_RAD,
  SMOKE_FADE_DURATION_MS,
  SMOKE_HOLD_MS,
  clampStageDpr,
  clampTiltRadians,
  computePointerTiltTargets,
  computeScrollStretchState,
  computeSmokeFadeFactor,
  computeWordmarkFitMetrics
} from "../src/components/landing/webgl/heroStageMath.ts";

const rootDir = path.resolve(import.meta.dirname, "..");

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(rootDir, "src", rel), "utf8");
}

test("buildHeroShapeTargets generates finite, globe-free brand/pin/volunteers/impact targets using brand palette indices only", () => {
  const count = 400;
  const targets = buildHeroShapeTargets(count, false);

  for (const key of ["brand", "pin", "volunteers", "impact"] as const) {
    assert.ok(targets[key], `Missing shape target: ${key}`);
    assert.equal(targets[key].coords.length, count * 2);
    assert.equal(targets[key].colors.length, count);

    for (let i = 0; i < count * 2; i++) {
      assert.ok(Number.isFinite(targets[key].coords[i]), `Non-finite coord in ${key}[${i}]`);
    }
    for (let i = 0; i < count; i++) {
      assert.ok(targets[key].colors[i] <= 2, `Unexpected palette index in ${key}[${i}]`);
    }
  }
});

test("LandingPage unifies #0B0F10 theme with #3FBFAD teal, #F28C28 orange, lazy SharedWebGLStage, zero ParticleHero, and dock clearance", () => {
  const landing = readSrc("pages/public/LandingPage.tsx");
  for (const marker of [
    "SharedWebGLStage",
    "CommunityFigureSlotRegistrar",
    "PhotoDissolveSlotRegistrar",
    "PeachFlutedCtaBand",
    "WebGLStageProvider",
    "TextPressureHeading",
    "hero-wordmark-text",
    "hero-wordmark-window",
    "who-we-are",
    "impact-showcase",
    "data-photo-dissolve-anchor",
    "data-dissolve-progress",
    "People first.",
    "Verified impact.",
    "Apply to Volunteer",
    "Explore Nearby Events",
    "Member Sign In",
    "Scroll to Explore",
    "sm:pb-36",
    "CustomCursor",
    "MagneticButton",
    "FloatingDock",
    "RevealText",
    "TiltCard",
    "Counter",
    "VoicesCarousel",
    "#0B0F10",
    "#3FBFAD",
    "#F28C28"
  ]) {
    assert.ok(landing.includes(marker), `LandingPage missing expected integration: ${marker}`);
  }

  assert.equal(landing.includes("ParticleHero"), false, "LandingPage must replace ParticleHero with SharedWebGLStage");
  assert.equal(landing.includes("Explore drives"), false, "First section must not duplicate Explore drives action");
  assert.equal(landing.includes("Scroll to begin"), false, "First section must not duplicate scroll cue");
  assert.equal(landing.includes("Explore nearby drives ↓"), false, "Wordmark lower rail must not repeat Explore CTA");
  assert.match(landing, /lazy\(\(\)\s*=>\s*import\([^)]*SharedWebGLStage["']\)\)/);

  const heroCanvasSrc = readSrc("components/landing/HeroCursorCanvas.tsx");
  assert.equal(/\b(driftX|driftY|returnSpeed|returnFactor|lastInteractAt)\b/.test(heroCanvasSrc), false, "HeroCursorCanvas must stay still at rest with no ambient drift or return-to-origin");

  for (const banned of ["violet", "purple", "fuchsia", "#a855f7", "#8b5cf6", "globe"]) {
    assert.equal(landing.toLowerCase().includes(banned), false, `LandingPage must not include banned visual token: ${banned}`);
  }
});

test("User-facing sign & landing JSX contains zero technical/developer naming", () => {
  const files = [
    "pages/public/LandingPage.tsx",
    "pages/auth/LoginPage.tsx",
    "pages/auth/RegisterPage.tsx",
    "pages/auth/ResetPasswordPage.tsx",
    "components/auth/AuthLenisStage.tsx",
    "components/landing/FloatingDock.tsx",
    "components/landing/CustomCursor.tsx",
    "components/landing/VoicesCarousel.tsx",
    "components/landing/webgl/SharedWebGLStage.tsx"
  ];

  const bannedUiCopy = /\b(Lenis Interactive|GSAP|ScrollTrigger|Three\.js|Telemetry|webgl|SplitText)\b/;
  const bannedDomAttrCopy = /\b(aria-label|title|placeholder)\s*=\s*"[^"]*\b(Lenis|GSAP|Three\.js|particles?|canvas|interactive)\b[^"]*"/i;
  for (const rel of files) {
    const content = readSrc(rel);
    const filteredLines = content
      .split(/\r?\n/)
      .filter(
        (line) =>
          !/^\s*import\s/.test(line) &&
          !/\bimport\s*\(/.test(line) &&
          !/^\s*\/\//.test(line) &&
          !/\bdata-[a-z-]+\s*=|\bsetAttribute\(\s*"data-/.test(line) &&
          !/ScrollTrigger\.(create|update)|gsap\.|useGSAP|MotionPath|DrawSVG|CustomEase/.test(line)
      )
      .join("\n");
    assert.equal(
      bannedUiCopy.test(filteredLines),
      false,
      `Detected exposed developer wording in ${rel}`
    );
    assert.equal(
      bannedDomAttrCopy.test(content),
      false,
      `Detected exposed technical attribute copy in ${rel}`
    );
  }
});

test("SharedWebGLStage & HeroStageScene enforce DPR clamp, visibility pause, local font parse, +/-8 deg tilt, smoke trail, and desktop-only bloom", () => {
  const stageSrc = readSrc("components/landing/webgl/SharedWebGLStage.tsx");
  const heroSrc = readSrc("components/landing/webgl/HeroStageScene.ts");

  assert.match(stageSrc, /fixed inset-0 z-\[2\]/);
  assert.match(stageSrc, /pointer-events-none/);
  assert.match(stageSrc, /usePrefersReducedMotion/);
  assert.match(stageSrc, /document\.hidden/);
  assert.match(stageSrc, /EffectComposer/);
  assert.match(stageSrc, /RenderPass/);
  assert.match(stageSrc, /UnrealBloomPass/);
  assert.match(stageSrc, /OutputPass/);
  assert.match(stageSrc, /renderer\.render/);
  assert.match(stageSrc, /data-hero-stretch/);
  assert.match(stageSrc, /data-shared-canvas="true"/);
  assert.match(stageSrc, /data-particle-count/);
  assert.match(stageSrc, /data-tile-count/);
  assert.match(stageSrc, /#F4F6F6/);
  assert.match(stageSrc, /pickPrimarySlot/);
  assert.match(stageSrc, /Math\.floor\(width \/ 2\)/);
  assert.match(stageSrc, /useRegisterWebGLStageSlot/);
  assert.match(stageSrc, /dispose/);

  const registrarSrc = readSrc("components/landing/webgl/CommunityFigureSlotRegistrar.tsx");
  assert.match(registrarSrc, /createCommunityFigureSlot/);
  assert.match(registrarSrc, /useRegisterWebGLStageSlot/);
  assert.match(registrarSrc, /"who-we-are"/);

  const dissolveRegistrarSrc = readSrc("components/landing/webgl/PhotoDissolveSlotRegistrar.tsx");
  assert.match(dissolveRegistrarSrc, /createPhotoDissolveSlot/);
  assert.match(dissolveRegistrarSrc, /useRegisterWebGLStageSlot/);
  assert.match(dissolveRegistrarSrc, /"impact-showcase"/);
  assert.match(dissolveRegistrarSrc, /data-dissolve-progress/);

  assert.equal(heroSrc.includes("TextGeometry"), false, "HeroStageScene must not use chunky block TextGeometry extrusion");
  assert.equal(heroSrc.includes("helvetiker_bold"), false, "HeroStageScene must not bundle helvetiker_bold font JSON");
  assert.match(heroSrc, /HERO_AMBIENT_DOT_COUNT/);
  assert.match(heroSrc, /fbm3/);
  assert.match(heroSrc, /uOpacity\s*<\s*0\.01/);
  assert.match(heroSrc, /HERO_SMOKE_Z|z\s*=\s*-2\.2/);
  assert.match(heroSrc, /usesBloom:\s*false/);
  assert.match(heroSrc, /syncDomWordmarkMotion/);

  const appShellSrc = readSrc("components/layout/AppShell.tsx");
  assert.match(appShellSrc, /hidden items-center gap-6 lg:flex/);
  assert.match(appShellSrc, /sm:hidden">Apply</);
  const revealSrc = readSrc("components/landing/RevealText.tsx");
  assert.match(revealSrc, /-bottom-1\.5/);
  assert.match(revealSrc, /pb-1/);
});

test("heroStageMath clamps DPR, +/-8 deg pointer tilt, 1280/768/360 wordmark fit, scroll stretch recovery, and smoke hold fadeout", () => {
  assert.equal(clampStageDpr(3, 1280), 2);
  assert.equal(clampStageDpr(1.5, 1280), 1.5);
  assert.equal(clampStageDpr(3, 360), 1.5);
  assert.equal(clampStageDpr(1, 360), 1);

  assert.ok(Math.abs(clampTiltRadians(1.2) - MAX_TILT_RAD) < 1e-9);
  assert.ok(Math.abs(clampTiltRadians(-1.2) + MAX_TILT_RAD) < 1e-9);
  assert.deepEqual(computePointerTiltTargets(1, -1, true), { rotX: 0, rotY: 0 });

  const deskTilt = computePointerTiltTargets(1, -1, false);
  assert.ok(Math.abs(deskTilt.rotY) <= MAX_TILT_RAD + 1e-9);
  assert.ok(Math.abs(deskTilt.rotX) <= MAX_TILT_RAD + 1e-9);

  // Measure against exact SEVACONNECT TextGeometry box dimensions (10.568 x 1.119)
  for (const [w, h] of [
    [1280, 800],
    [768, 1024],
    [360, 800]
  ]) {
    const metrics = computeWordmarkFitMetrics(10.568, 1.119, w, h);
    assert.ok(
      metrics.renderedWidth * MAX_HERO_STRETCH_X < metrics.visibleWidth,
      `Wordmark at ${w}x${h} clipped at peak ${MAX_HERO_STRETCH_X}x stretch`
    );
  }

  let stretch = computeScrollStretchState(0, 2400, 0.05);
  assert.ok(stretch.scaleX > 1.005 && stretch.scaleX <= MAX_HERO_STRETCH_X);
  assert.ok(stretch.scaleY < 1.0);
  assert.ok(stretch.bloomStrength > HERO_BLOOM_BASE.strength);
  assert.ok(stretch.bloomRadius > HERO_BLOOM_BASE.radius);

  for (let i = 0; i < 120; i++) {
    stretch = computeScrollStretchState(stretch.smoothedNorm, 0, 0.03);
  }
  assert.equal(stretch.scaleX, 1);
  assert.equal(stretch.scaleY, 1);
  assert.equal(stretch.bloomStrength, HERO_BLOOM_BASE.strength);
  assert.equal(stretch.bloomRadius, HERO_BLOOM_BASE.radius);

  assert.equal(computeSmokeFadeFactor(0, false), 0);
  assert.equal(computeSmokeFadeFactor(SMOKE_HOLD_MS - 10, true), 1);
  const midFade = computeSmokeFadeFactor(SMOKE_HOLD_MS + SMOKE_FADE_DURATION_MS * 0.5, true);
  assert.ok(midFade > 0.2 && midFade < 0.8);
  assert.equal(computeSmokeFadeFactor(SMOKE_HOLD_MS + SMOKE_FADE_DURATION_MS + 10, true), 0);
});
