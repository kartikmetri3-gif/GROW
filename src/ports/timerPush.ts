function urlBase64ToUint8Array(base64String: string): Uint8Array<ArrayBuffer> {
  const padding = '='.repeat((4 - (base64String.length % 4)) % 4);
  const base64 = (base64String + padding).replace(/-/g, '+').replace(/_/g, '/');
  const rawData = window.atob(base64);
  const outputArray = new Uint8Array(new ArrayBuffer(rawData.length));
  for (let i = 0; i < rawData.length; i += 1) {
    outputArray[i] = rawData.charCodeAt(i);
  }
  return outputArray;
}

async function getReadyRegistration(): Promise<ServiceWorkerRegistration | null> {
  if (typeof navigator === 'undefined' || !('serviceWorker' in navigator)) {
    return null;
  }
  try {
    const existing = await navigator.serviceWorker.getRegistration();
    if (existing) return existing;
    return await Promise.race<ServiceWorkerRegistration | null>([
      navigator.serviceWorker.ready,
      new Promise<null>((resolve) => window.setTimeout(() => resolve(null), 1500)),
    ]);
  } catch {
    return null;
  }
}

export async function ensurePushSubscription(): Promise<PushSubscription | null> {
  if (
    typeof window === 'undefined' ||
    !('Notification' in window) ||
    Notification.permission !== 'granted'
  ) {
    return null;
  }
  const reg = await getReadyRegistration();
  if (!reg || !('pushManager' in reg)) return null;

  try {
    const keyRes = await fetch('/api/push/public-key');
    if (!keyRes.ok) return null;
    const { publicKey } = (await keyRes.json()) as { publicKey?: string };
    if (!publicKey) return null;

    const existing = await reg.pushManager.getSubscription();
    if (existing) {
      const existingKeyBuf = existing.options?.applicationServerKey;
      const targetKey = urlBase64ToUint8Array(publicKey);
      if (existingKeyBuf) {
        const currentBytes = new Uint8Array(existingKeyBuf);
        const matches =
          currentBytes.length === targetKey.length &&
          currentBytes.every((b, idx) => b === targetKey[idx]);
        if (matches) return existing;
        await existing.unsubscribe().catch(() => {});
      } else {
        return existing;
      }
    }

    return await reg.pushManager.subscribe({
      userVisibleOnly: true,
      applicationServerKey: urlBase64ToUint8Array(publicKey),
    });
  } catch {
    return null;
  }
}

export interface ScheduleTimerNotificationParams {
  jobId: string;
  fireAtMs: number;
  title: string;
  body: string;
  tag?: string;
  warningJobId?: string;
  warningAtMs?: number;
  warningTitle?: string;
  warningBody?: string;
}

export async function scheduleBackgroundTimerNotifications(
  params: ScheduleTimerNotificationParams
): Promise<boolean> {
  const reg = await getReadyRegistration();

  // 1. Schedule via Service Worker (TimestampTrigger if supported, or SW fallback)
  const swTarget = reg?.active || reg?.waiting || navigator.serviceWorker?.controller;
  if (swTarget) {
    try {
      swTarget.postMessage({
        type: 'SCHEDULE_TIMER',
        id: params.jobId,
        fireAtMs: params.fireAtMs,
        title: params.title,
        body: params.body,
        tag: params.tag || 'grow-timer-done',
      });
    } catch {
      // Ignore postMessage issues
    }
  }

  // 2. Schedule via Web Push from the server so locked-screen 30-90m timers still arrive
  const subscription = await ensurePushSubscription();
  if (!subscription) return false;

  try {
    const res = await fetch('/api/timer-push/schedule', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({
        jobId: params.jobId,
        subscription: subscription.toJSON(),
        fireAtMs: params.fireAtMs,
        title: params.title,
        body: params.body,
        tag: params.tag || 'grow-timer-done',
        warningJobId: params.warningJobId,
        warningAtMs: params.warningAtMs,
        warningTitle: params.warningTitle,
        warningBody: params.warningBody,
      }),
    });
    return res.ok;
  } catch {
    return false;
  }
}

export async function cancelBackgroundTimerNotifications(
  jobIds: string[],
  tag = 'grow-timer-done'
): Promise<void> {
  const cleanIds = jobIds.filter(Boolean);
  if (cleanIds.length === 0) return;

  const reg = await getReadyRegistration();
  const swTarget = reg?.active || reg?.waiting || navigator.serviceWorker?.controller;
  if (swTarget) {
    cleanIds.forEach((id) => {
      try {
        swTarget.postMessage({ type: 'CANCEL_TIMER', id, tag });
      } catch {
        // Ignore
      }
    });
  }

  try {
    await fetch('/api/timer-push/cancel', {
      method: 'POST',
      headers: { 'Content-Type': 'application/json' },
      body: JSON.stringify({ jobIds: cleanIds }),
    });
  } catch {
    // Ignore network failures during cancel
  }
}
