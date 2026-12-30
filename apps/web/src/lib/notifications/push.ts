import {
  getPushPublicKey,
  subscribePush,
  unsubscribePush,
} from "../api/client";
import { auth } from "../auth/auth.svelte";
import { STORAGE_KEYS } from "../constants/storage-keys";
import { isNativeApp } from "../native/app-shell";
import {
  disableNativePush,
  enableNativePush,
  forgetNativePushHere,
  isNativePushAllowed,
  isNativePushAvailable,
  isNativePushEnabledHere,
} from "../native/push";
import { readStorage, removeStorage, writeStorage } from "../ui/local-storage";

/**
 * Web Push needs a service worker and the Push API, which the Android app's
 * WebView lacks: there, push goes through the app itself (FCM), when its
 * build includes it.
 */
export const isPushSupported = (): boolean => {
  if (typeof window === "undefined") return false;
  if (isNativeApp()) return isNativePushAvailable();
  return (
    "serviceWorker" in navigator &&
    "PushManager" in window &&
    "Notification" in window
  );
};

// VAPID keys are base64url; PushManager wants a Uint8Array over a real
// ArrayBuffer (not the ArrayBufferLike that Uint8Array.from infers).
function urlBase64ToUint8Array(base64: string): Uint8Array<ArrayBuffer> {
  const padding = "=".repeat((4 - (base64.length % 4)) % 4);
  const raw = atob((base64 + padding).replace(/-/g, "+").replace(/_/g, "/"));
  const buffer = new Uint8Array(raw.length);
  for (let i = 0; i < raw.length; i++) buffer[i] = raw.charCodeAt(i);
  return buffer;
}

/**
 * Requests notification permission, subscribes this device to Web Push (or
 * the app to FCM) and registers it with the API. Returns false if
 * unsupported, denied, or the server has that kind of push disabled.
 */
export async function enablePush(): Promise<boolean> {
  const enabled = await subscribeHere();
  if (enabled && auth.user) writeStorage(STORAGE_KEYS.pushOwner, auth.user.id);
  return enabled;
}

async function subscribeHere(): Promise<boolean> {
  if (!isPushSupported()) return false;

  if (isNativeApp()) {
    const { nativeEnabled } = await getPushPublicKey();
    return nativeEnabled && enableNativePush();
  }

  const { publicKey } = await getPushPublicKey();
  if (!publicKey) return false;

  const permission = await Notification.requestPermission();
  if (permission !== "granted") return false;

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.subscribe({
    userVisibleOnly: true,
    applicationServerKey: urlBase64ToUint8Array(publicKey),
  });

  const json = subscription.toJSON();
  await subscribePush({
    endpoint: subscription.endpoint,
    keys: {
      p256dh: json.keys?.p256dh ?? "",
      auth: json.keys?.auth ?? "",
    },
  });
  return true;
}

/** Whether this device is currently subscribed to push. */
export async function isPushEnabledHere(): Promise<boolean> {
  if (!isPushSupported()) return false;
  if (isNativeApp()) return isNativePushEnabledHere();
  if (Notification.permission !== "granted") return false;

  const registration = await navigator.serviceWorker.ready;
  return (await registration.pushManager.getSubscription()) !== null;
}

/**
 * Once `userId` is signed in: turns push back on where they had it, after a
 * session that died (see forgetPushHere) or a subscription the browser
 * dropped. Never for another account, and never by asking for permission.
 */
export async function restorePushHere(userId: string): Promise<void> {
  if (!isPushSupported()) return;
  const owner = readStorage(STORAGE_KEYS.pushOwner);

  if (owner && owner !== userId) {
    removeStorage(STORAGE_KEYS.pushOwner);
    return;
  }

  if (await isPushEnabledHere()) {
    // Push turned on before the owner was kept.
    if (!owner) writeStorage(STORAGE_KEYS.pushOwner, userId);
    return;
  }

  const allowed = isNativeApp()
    ? await isNativePushAllowed()
    : Notification.permission === "granted";
  if (owner && allowed) await enablePush();
}

/**
 * Unsubscribes this device without telling the API, once the session is
 * gone: its row is dropped the first time a push to the ended endpoint fails.
 */
export async function forgetPushHere(): Promise<void> {
  if (!isPushSupported()) return;
  if (isNativeApp()) return forgetNativePushHere();
  if (Notification.permission !== "granted") return;
  const registration = await navigator.serviceWorker.ready;
  await (await registration.pushManager.getSubscription())?.unsubscribe();
}

/** Unsubscribes this device locally and on the API. */
export async function disablePush(): Promise<void> {
  if (!isPushSupported()) return;
  removeStorage(STORAGE_KEYS.pushOwner);
  if (isNativeApp()) return disableNativePush();
  // No subscription exists without the permission, and `ready` can wait
  // for ever on a browser whose service worker never registered.
  if (Notification.permission !== "granted") return;

  const registration = await navigator.serviceWorker.ready;
  const subscription = await registration.pushManager.getSubscription();
  if (!subscription) return;

  await unsubscribePush(subscription.endpoint).catch(() => undefined);
  await subscription.unsubscribe();
}
