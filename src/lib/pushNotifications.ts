// Browser Notification & PWA Service Worker Alert Utilities

export type BrowserNotificationPermission = 'default' | 'granted' | 'denied' | 'unsupported';

export function getBrowserNotificationPermission(): BrowserNotificationPermission {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  return Notification.permission as BrowserNotificationPermission;
}

export async function requestBrowserNotificationPermission(): Promise<BrowserNotificationPermission> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return 'unsupported';
  }
  if (Notification.permission === 'granted') {
    return 'granted';
  }
  try {
    const res = await Notification.requestPermission();
    return res as BrowserNotificationPermission;
  } catch {
    return 'denied';
  }
}

export async function sendPlatformBrowserNotification(params: {
  title: string;
  body: string;
  tag?: string;
  urlHash?: string;
}): Promise<boolean> {
  if (typeof window === 'undefined' || !('Notification' in window)) {
    return false;
  }
  if (Notification.permission !== 'granted') {
    return false;
  }

  const icon = '/pwa-192x192.png';
  const badge = '/pwa-192x192.png';
  try {
    if ('serviceWorker' in navigator) {
      const reg = await navigator.serviceWorker.getRegistration();
      if (reg && typeof reg.showNotification === 'function') {
        await reg.showNotification(params.title, {
          body: params.body,
          icon,
          badge,
          tag: params.tag,
          dir: 'rtl',
          lang: 'ar',
          data: { url: params.urlHash || '/' },
        });
        return true;
      }
    }
    const n = new Notification(params.title, {
      body: params.body,
      icon,
      tag: params.tag,
      dir: 'rtl',
      lang: 'ar',
    });
    n.onclick = () => {
      window.focus();
      if (params.urlHash) {
        window.location.hash = params.urlHash;
      }
      n.close();
    };
    return true;
  } catch {
    return false;
  }
}
