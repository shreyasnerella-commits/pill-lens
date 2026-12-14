import { getApps, initializeApp } from 'firebase/app';
import { getMessaging, getToken, onMessage, isSupported } from 'firebase/messaging';
import { doc, setDoc, deleteDoc, serverTimestamp } from 'firebase/firestore';
import { db } from '@/lib/firebase';
import { SupportedLang } from '@/types/medication';

const DEVICE_TOKEN_KEY = 'pill_lens_fcm_token_v1';

const firebaseConfig = {
  apiKey: process.env.NEXT_PUBLIC_FIREBASE_API_KEY,
  authDomain: process.env.NEXT_PUBLIC_FIREBASE_AUTH_DOMAIN,
  projectId: process.env.NEXT_PUBLIC_FIREBASE_PROJECT_ID,
  storageBucket: process.env.NEXT_PUBLIC_FIREBASE_STORAGE_BUCKET,
  messagingSenderId: process.env.NEXT_PUBLIC_FIREBASE_MESSAGING_SENDER_ID,
  appId: process.env.NEXT_PUBLIC_FIREBASE_APP_ID,
};

export type PushPermissionState = 'granted' | 'denied' | 'default' | 'unsupported';

export function getPushPermissionState(): PushPermissionState {
  if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
    return 'unsupported';
  }
  return Notification.permission as PushPermissionState;
}

export async function registerDeviceForPush(params: {
  familyDocId: string;
  role: 'patient' | 'caregiver';
  language: SupportedLang;
}): Promise<{ ok: boolean; permission: PushPermissionState; token?: string; reason?: string }> {
  try {
    if (typeof window === 'undefined' || !('Notification' in window) || !('serviceWorker' in navigator)) {
      return { ok: false, permission: 'unsupported', reason: 'Notifications not supported on this browser.' };
    }

    const supported = await isSupported().catch(() => false);
    if (!supported) {
      return { ok: false, permission: 'unsupported', reason: 'Firebase Messaging unsupported.' };
    }

    const vapidKey = process.env.NEXT_PUBLIC_FIREBASE_VAPID_KEY;
    if (!vapidKey) {
      return { ok: false, permission: getPushPermissionState(), reason: 'Missing VAPID key.' };
    }

    const permission = await Notification.requestPermission();
    if (permission !== 'granted') {
      return { ok: false, permission: permission as PushPermissionState };
    }

    const registration = await navigator.serviceWorker.register('/firebase-messaging-sw.js');
    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const messaging = getMessaging(app);

    const token = await getToken(messaging, {
      vapidKey,
      serviceWorkerRegistration: registration,
    });

    if (!token) {
      return { ok: false, permission: 'granted', reason: 'Failed to obtain device token.' };
    }

    localStorage.setItem(DEVICE_TOKEN_KEY, token);

    await setDoc(
      doc(db, 'family_accounts', params.familyDocId, 'devices', token),
      {
        token,
        role: params.role,
        language: params.language,
        lastSeen: serverTimestamp(),
      },
      { merge: true }
    );

    return { ok: true, permission: 'granted', token };
  } catch (err: unknown) {
    return {
      ok: false,
      permission: getPushPermissionState(),
      reason: err instanceof Error ? err.message : 'Push setup failed',
    };
  }
}

export async function unregisterDeviceForPush(familyDocId?: string): Promise<void> {
  try {
    if (typeof window === 'undefined') return;
    const token = localStorage.getItem(DEVICE_TOKEN_KEY);
    localStorage.removeItem(DEVICE_TOKEN_KEY);
    if (token && familyDocId) {
      await deleteDoc(doc(db, 'family_accounts', familyDocId, 'devices', token));
    }
  } catch {
    // Fail safely on sign-out
  }
}

export async function subscribeForegroundPush(
  onBanner: (payload: { title: string; body: string }) => void
): Promise<() => void> {
  try {
    if (typeof window === 'undefined') return () => {};
    const supported = await isSupported().catch(() => false);
    if (!supported) return () => {};

    const app = getApps().length ? getApps()[0] : initializeApp(firebaseConfig);
    const messaging = getMessaging(app);
    return onMessage(messaging, (payload) => {
      const title = payload?.notification?.title || payload?.data?.title || 'PillLens';
      const body = payload?.notification?.body || payload?.data?.body || '';
      if (title || body) {
        onBanner({ title, body });
      }
    });
  } catch {
    return () => {};
  }
}