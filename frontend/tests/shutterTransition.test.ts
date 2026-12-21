import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";

const rootDir = path.resolve(import.meta.dirname, "..");

function readSrc(rel: string): string {
  return fs.readFileSync(path.join(rootDir, "src", rel), "utf8");
}

test("ShutterTransition implements 8 dark columns (#0B0F10), teal hairlines, expo ease, and <1s / <0.7s timings", () => {
  const src = readSrc("components/motion/ShutterTransition.tsx");

  assert.match(src, /SHUTTER_BAR_COUNT\s*=\s*8/);
  assert.match(src, /SHUTTER_EXPO_EASE\s*=\s*"cubic-bezier\(0\.85,\s*0,\s*0\.15,\s*1\)"/);
  assert.match(src, /bg-\[#0B1416\]|bg-\[#0B0F10\]/);
  assert.match(src, /border-\[#3FBFAD\]\/45/);
  assert.match(src, /grid-cols-8/);
  assert.match(src, /pointer-events-none/);
  assert.match(src, /usePrefersReducedMotion/);
  assert.match(src, /variant\s*===\s*"band"/);
  assert.match(src, /mode\s*===\s*"reveal"/);
  assert.match(src, /mode\s*===\s*"cycle"/);
  assert.match(src, /z-\[115\]/);
  assert.match(src, /z-\[120\]/);
  assert.match(src, /threshold:\s*0\.05/);

  const cycleStagger = Number(src.match(/SHUTTER_CYCLE_STAGGER_MS\s*=\s*(\d+)/)?.[1]);
  const cycleDuration = Number(src.match(/SHUTTER_CYCLE_BAR_DURATION_MS\s*=\s*(\d+)/)?.[1]);
  const revealStagger = Number(src.match(/SHUTTER_REVEAL_STAGGER_MS\s*=\s*(\d+)/)?.[1]);
  const revealDuration = Number(src.match(/SHUTTER_REVEAL_BAR_DURATION_MS\s*=\s*(\d+)/)?.[1]);

  assert.ok(Number.isFinite(cycleStagger) && Number.isFinite(cycleDuration));
  assert.ok(Number.isFinite(revealStagger) && Number.isFinite(revealDuration));

  const cycleCoverMs = cycleDuration + 7 * cycleStagger;
  const totalCycleMs = cycleCoverMs * 2 + 32;
  assert.ok(totalCycleMs >= 700 && totalCycleMs < 1000, `Cycle timing ${totalCycleMs}ms must be < 1000ms`);

  const totalRevealMs = revealDuration + 7 * revealStagger;
  assert.ok(totalRevealMs < 700, `Landing reveal timing ${totalRevealMs}ms must be < 700ms`);

  const bannedUiCopy = /\b(Lenis Interactive|GSAP|ScrollTrigger|Three\.js|Telemetry|webgl|SplitText)\b/;
  assert.equal(bannedUiCopy.test(src), false, "ShutterTransition must not expose developer wording");
});

test("RouteTransitionOverlay, App, AppShell, and LandingPage wire deferred shutter swap and entry/band shutters", () => {
  const overlay = readSrc("components/motion/RouteTransitionOverlay.tsx");
  const app = readSrc("App.tsx");
  const shell = readSrc("components/layout/AppShell.tsx");
  const landing = readSrc("pages/public/LandingPage.tsx");

  assert.ok(overlay.includes("ShutterTransition"));
  assert.ok(overlay.includes("RouteTransitionProvider"));
  assert.ok(overlay.includes("useDisplayLocation"));
  assert.ok(overlay.includes("notifyCovered"));

  assert.ok(app.includes("RouteTransitionProvider"));
  assert.ok(app.includes("RouteTransitionOverlay"));
  assert.ok(app.includes("useDisplayLocation"));
  assert.ok(app.includes("preloadPublicRoute"));
  assert.ok(app.includes("isPublicRoutePath"));
  assert.ok(app.includes("isWorkspaceRoutePath"));

  assert.ok(shell.includes("useDisplayLocation"), "AppShell must synchronize header layout with displayLocation");

  assert.ok(landing.includes("ShutterTransition"));
  assert.ok(landing.includes('mode="reveal"'));
  assert.ok(landing.includes('variant="band"'));
  assert.ok(landing.includes("useRouteTransition"));
});
