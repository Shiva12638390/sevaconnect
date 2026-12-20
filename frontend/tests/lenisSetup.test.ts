import assert from "node:assert/strict";
import fs from "node:fs";
import path from "node:path";
import test from "node:test";
import { fileURLToPath } from "node:url";
import Lenis, {
  LenisContext,
  ReactLenis,
  ReactTempus,
  Snap,
  Tempus,
  useLenis,
  useTempus
} from "../src/lib/lenis.ts";

const FRONTEND_ROOT = path.resolve(path.dirname(fileURLToPath(import.meta.url)), "..");

test("central Lenis module exports all Darkroom Engineering packages and React bindings", () => {
  const exported = {
    Lenis,
    LenisContext,
    ReactLenis,
    useLenis,
    Snap,
    Tempus,
    ReactTempus,
    useTempus
  };

  for (const [name, value] of Object.entries(exported)) {
    assert.ok(value, `${name} should be defined and exported`);
  }
});

test("index.css imports lenis/dist/lenis.css and SmoothScrollProvider configures Tempus + Lenis sync", () => {
  const indexCss = fs.readFileSync(path.join(FRONTEND_ROOT, "src", "index.css"), "utf8");
  assert.match(indexCss, /@import\s+"lenis\/dist\/lenis\.css"/);

  const smoothSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, "src", "components", "landing", "SmoothScrollProvider.tsx"),
    "utf8"
  );
  assert.match(smoothSrc, /autoRaf:\s*false/);
  assert.match(smoothSrc, /stopInertiaOnNavigate:\s*true/);
  assert.match(smoothSrc, /allowNestedScroll:\s*"smooth"/);
  assert.match(smoothSrc, /ScrollTrigger\.update/);
  assert.match(smoothSrc, /order:\s*-1/);
});

test("sign pages (LoginPage, RegisterPage, ResetPasswordPage) wire AuthLenisStage interactive Lenis chapters", () => {
  const stageSrc = fs.readFileSync(
    path.join(FRONTEND_ROOT, "src", "components", "auth", "AuthLenisStage.tsx"),
    "utf8"
  );
  assert.match(stageSrc, /useLenis/);
  assert.match(stageSrc, /lenis\.scrollTo/);

  for (const rel of [
    "src/pages/auth/LoginPage.tsx",
    "src/pages/auth/RegisterPage.tsx",
    "src/pages/auth/ResetPasswordPage.tsx"
  ]) {
    const content = fs.readFileSync(path.join(FRONTEND_ROOT, rel), "utf8");
    assert.ok(content.includes("AuthLenisStage"), `${rel} must use AuthLenisStage`);
  }
});
