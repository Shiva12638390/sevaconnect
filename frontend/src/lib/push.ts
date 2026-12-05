import { apiFetch } from "../api/client";

function urlBase64ToUint8Array(base64String: string): Uint8Array {
  const padding = "=".repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, "+").replace(/_/g, "/");
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(rawData.length);
  for (let i = 0; i < rawData.length; ++i) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

export async function subscribeToNearbyPush(): Promise<{ mode: "webpush" | "fallback"; ok: boolean; message: string }> {
  if (!("Notification" in window)) {
    return { mode: "fallback", ok: false, message: "Browser does not support notifications." };
  }

  const permission = await Notification.requestPermission();
  if (permission !== "granted") {
    return { mode: "fallback", ok: false, message: "Notification permission was not granted." };
  }

  const vapidPublicKey = import.meta.env.VITE_VAPID_PUBLIC_KEY;
  if ("serviceWorker" in navigator && "PushManager" in window && vapidPublicKey) {
    try {
      const reg = await navigator.serviceWorker.ready;
      let sub = await reg.pushManager.getSubscription();
      if (!sub) {
        const keyBytes = urlBase64ToUint8Array(vapidPublicKey);
        sub = await reg.pushManager.subscribe({
          userVisibleOnly: true,
          applicationServerKey: keyBytes.buffer as ArrayBuffer
        });
      }
      const subJson = sub.toJSON();
      if (subJson.endpoint && subJson.keys?.p256dh && subJson.keys?.auth) {
        await apiFetch("/notifications/push-subscribe", {
          method: "POST",
          body: JSON.stringify({
            endpoint: subJson.endpoint,
            keys: { p256dh: subJson.keys.p256dh, auth: subJson.keys.auth }
          })
        });
        localStorage.setItem("sevaconnect_push_subscribed", "true");
        return { mode: "webpush", ok: true, message: "Web Push alerts enabled." };
      }
    } catch {
      // Fall through to local/dev subscription registration
    }
  }

  // Dev fallback registration when VAPID public key isn't configured in .env
  const devEndpoint = `https://local-dev-push.sevaconnect.org/${crypto.randomUUID()}`;
  await apiFetch("/notifications/push-subscribe", {
    method: "POST",
    body: JSON.stringify({
      endpoint: devEndpoint,
      keys: { p256dh: "dev-p256dh-placeholder-key", auth: "dev-auth-key" }
    })
  });
  localStorage.setItem("sevaconnect_push_subscribed", "true");
  return { mode: "fallback", ok: true, message: "Nearby event alert subscription registered (Dev Outbox mode)." };
}
