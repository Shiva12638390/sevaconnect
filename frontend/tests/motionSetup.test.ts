import assert from "node:assert/strict";
import test from "node:test";
import * as motionReact from "motion/react";

test("motion package and motion/react exports are available", () => {
  assert.ok(motionReact.motion, "motion component proxy should be exported");
  assert.ok(motionReact.AnimatePresence, "AnimatePresence should be exported");
  assert.ok(motionReact.MotionConfig, "MotionConfig should be exported");
  assert.ok(motionReact.useReducedMotion, "useReducedMotion should be exported");
});
