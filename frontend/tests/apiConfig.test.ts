import assert from "node:assert/strict";
import test from "node:test";
import {
  resolveApiBase,
  resolveEventChatWsUrl,
  resolveHealthUrl
} from "../src/lib/apiConfig.ts";

test("normalizes VITE_API_URL whether /api suffix is present or omitted", () => {
  assert.equal(resolveApiBase(undefined), "/api");
  assert.equal(resolveApiBase("/api"), "/api");
  assert.equal(resolveApiBase("https://sevaconnect-api.onrender.com"), "https://sevaconnect-api.onrender.com/api");
  assert.equal(resolveApiBase("https://sevaconnect-api.onrender.com/"), "https://sevaconnect-api.onrender.com/api");
  assert.equal(resolveApiBase("https://sevaconnect-api.onrender.com/api/"), "https://sevaconnect-api.onrender.com/api");

  assert.equal(resolveHealthUrl(undefined), "/health");
  assert.equal(resolveHealthUrl("https://sevaconnect-api.onrender.com"), "https://sevaconnect-api.onrender.com/health");
  assert.equal(resolveHealthUrl("https://sevaconnect-api.onrender.com/api"), "https://sevaconnect-api.onrender.com/health");
});

test("builds secure wss:// chat URL from https:// VITE_API_URL", () => {
  const ws = resolveEventChatWsUrl(
    "ev123",
    "tok+1",
    "https://sevaconnect-api.onrender.com",
    { protocol: "https:", host: "sevaconnect.onrender.com" }
  );
  assert.equal(ws, "wss://sevaconnect-api.onrender.com/ws/events/ev123/chat?ticket=tok%2B1");

  const localProxyWs = resolveEventChatWsUrl(
    "ev123",
    "tok",
    "/api",
    { protocol: "http:", host: "example.test" }
  );
  assert.equal(localProxyWs, "ws://example.test/ws/events/ev123/chat?ticket=tok");
});
