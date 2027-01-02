import { useQuery, useQueryClient, QueryClient } from '@tanstack/react-query';
import { initializeApp } from 'firebase/app';
import { connectAuthEmulator, getAuth, onIdTokenChanged, type User } from 'firebase/auth';
import { connectFirestoreEmulator, getFirestore } from 'firebase/firestore';
import {
  initializeAppCheck,
  getToken as appCheckToken,
  ReCaptchaEnterpriseProvider,
  type AppCheck,
} from 'firebase/app-check';
import { useSyncExternalStore } from 'react';
import type { ArtistPermission, Profile, Settings, StaffPermission } from '@same-set/core';

const v = import.meta.env;
export const EMULATED = v.VITE_USE_EMULATORS === 'true';
const fb = initializeApp(
  EMULATED
    ? { apiKey: 'demo', projectId: 'demo-same-set', authDomain: 'localhost' }
    : {
        apiKey: v.VITE_FIREBASE_API_KEY,
        authDomain: v.VITE_FIREBASE_AUTH_DOMAIN,
        projectId: v.VITE_FIREBASE_PROJECT_ID,
        appId: v.VITE_FIREBASE_APP_ID,
        messagingSenderId: v.VITE_FIREBASE_MESSAGING_SENDER_ID,
      },
);
export const firebase = fb;
export const auth = getAuth(fb);
export const db = getFirestore(fb);
if (EMULATED) {
  connectAuthEmulator(auth, 'http://127.0.0.1:9099', { disableWarnings: true });
  connectFirestoreEmulator(db, '127.0.0.1', 8180);
}
let check: AppCheck | undefined;
if (!EMULATED && v.VITE_RECAPTCHA_ENTERPRISE_KEY)
  check = initializeAppCheck(fb, {
    provider: new ReCaptchaEnterpriseProvider(v.VITE_RECAPTCHA_ENTERPRISE_KEY),
    isTokenAutoRefreshEnabled: true,
  });

/** Native shells have no Hosting rewrite, so they call the deployed origin directly. */
export const ORIGIN: string = v.VITE_PUBLIC_ORIGIN || location.origin;
/** True inside the phone and desktop apps, where the page is not served from our own address. */
export const SHELL = !!v.VITE_API_ORIGIN;
export const IOS_APP = SHELL && /iPhone|iPad|Macintosh.*Mobile/.test(navigator.userAgent);
const BASE = (v.VITE_API_ORIGIN || '') + '/api';

export class ApiError extends Error {
  constructor(
    public status: number,
    message: string,
    public code: string,
  ) {
    super(message);
  }
}
async function send(path: string, init: RequestInit = {}) {
  const h = new Headers(init.headers);
  // A reload restores the session a moment later. Asking before then would look signed out.
  await auth.authStateReady();
  const t = await auth.currentUser?.getIdToken();
  if (t) h.set('Authorization', `Bearer ${t}`);
  if (check) h.set('X-Firebase-AppCheck', (await appCheckToken(check)).token);
  if (init.body && !h.has('Content-Type')) h.set('Content-Type', 'application/json');
  let r: Response;
  try {
    // A dead connection must become a message, not an endless wait. Uploads get longer.
    r = await fetch(BASE + path, {
      ...init,
      headers: h,
      signal: AbortSignal.timeout(
        /^\/(media|files)/.test(path) ? 180_000 : /tutor|formative/.test(path) ? 90_000 : 30_000,
      ),
    });
  } catch (e) {
    if ((e as Error).name === 'TimeoutError') throw new ApiError(0, 'That took too long. Try again.', 'timeout');
    throw new ApiError(0, 'You appear to be offline. Check your connection and try again.', 'offline');
  }
  if (!r.ok) {
    const j = await r.json().catch(() => null);
    throw new ApiError(r.status, j?.error ?? 'The server could not be reached. Try again shortly.', j?.code ?? 'error');
  }
  return r;
}
export const get = async <T = any>(path: string): Promise<T> => (await send(path)).json();
const body =
  (method: string) =>
  async <T = any>(path: string, data: unknown = {}): Promise<T> =>
    (await send(path, { method, body: JSON.stringify(data) })).json();
export const post = body('POST'),
  put = body('PUT'),
  patch = body('PATCH'),
  del = body('DELETE');
export async function download(path: string, name: string) {
  save(await (await send(path)).blob(), name);
}
export function save(b: Blob, name: string) {
  const a = document.createElement('a');
  a.href = URL.createObjectURL(b);
  a.download = name;
  a.click();
  setTimeout(() => URL.revokeObjectURL(a.href), 5000);
}
export const media = async (id: string) => URL.createObjectURL(await (await send(`/media/${id}`)).blob());

export const fileBlob = async (id: string, keep = false) => (await send(`/files/${id}${keep ? '?save=1' : ''}`)).blob();
export async function uploadFile(
  b: Blob,
  purpose: 'submission' | 'sound',
  rights: string,
  name = '',
): Promise<{ id: string; kind: string }> {
  if (b.size > 25 * 1024 * 1024)
    throw new ApiError(413, 'The file is over 25 MB. Export a shorter or compressed copy.', 'too_large');
  const q = new URLSearchParams({ purpose, rights, name: name.slice(0, 120) });
  const type = /^(audio|video)\//.test(b.type) ? b.type.split(';')[0]! : 'application/octet-stream';
  return (await send(`/files?${q}`, { method: 'POST', body: b, headers: { 'Content-Type': type } })).json();
}

export const queries = new QueryClient({
  defaultOptions: {
    queries: {
      staleTime: 15_000,
      retry: (n, e) => n < 2 && !(e instanceof ApiError && e.status >= 400 && e.status < 500),
    },
  },
});
export const useGet = <T = any>(path: string | null, o: { refetchInterval?: number } = {}) =>
  useQuery<T, ApiError>({ queryKey: [path], queryFn: () => get<T>(path!), enabled: path !== null, ...o });
export const useRefresh = () => {
  const q = useQueryClient();
  return (...starts: string[]) =>
    q.invalidateQueries({
      predicate: (x) => !starts.length || starts.some((s) => String(x.queryKey[0]).startsWith(s)),
    });
};

let state: { ready: boolean; user: User | null; n: number } = { ready: false, user: null, n: 0 };
const subs = new Set<() => void>();
onIdTokenChanged(auth, (user) => {
  const swap = state.ready && user?.uid !== state.user?.uid;
  state = { ready: true, user, n: state.n + 1 };
  // Another account must never see this one's data. Resetting, unlike clearing, also reloads what is on screen.
  if (swap) {
    queries.removeQueries({ type: 'inactive' });
    void queries.resetQueries();
  }
  subs.forEach((f) => f());
});
export const useAuth = () =>
  useSyncExternalStore(
    (f) => {
      subs.add(f);
      return () => subs.delete(f);
    },
    () => state,
  );
export interface Me {
  uid: string;
  email: string;
  emailVerified: boolean;
  profile: Profile;
  settings: Settings;
  staffRoles: string[];
  permissions: StaffPermission[];
  artists: {
    id: string;
    name: string;
    slug: string;
    verified: boolean;
    owner: boolean;
    permissions: ArtistPermission[];
  }[];
}
export const useMe = () => {
  const { user } = useAuth();
  return useGet<Me>(user ? '/me' : null);
};

export const fmtDate = (
  d: string,
  o: Intl.DateTimeFormatOptions = { day: 'numeric', month: 'long', year: 'numeric' },
) => new Intl.DateTimeFormat(undefined, d.length === 10 ? { ...o, timeZone: 'UTC' } : o).format(new Date(d));
export const fmtTime = (d: string) =>
  fmtDate(d, { day: 'numeric', month: 'short', hour: '2-digit', minute: '2-digit' });
export const today = () => new Date().toLocaleDateString('en-CA');
export const words = (x: string) => {
  const t = x.replace(/_/g, ' ');
  return t.charAt(0).toUpperCase() + t.slice(1);
};
export async function shareLink(title: string, url: string): Promise<'shared' | 'copied'> {
  if (navigator.share) {
    try {
      await navigator.share({ title, url });
      return 'shared';
    } catch (e) {
      if ((e as Error).name === 'AbortError') return 'shared';
    }
  }
  await navigator.clipboard.writeText(url);
  return 'copied';
}

/** Photos are redrawn in the browser before upload, so location data never leaves the device. */
export async function upload(file: File, purpose: string, x: object = {}): Promise<string> {
  const img = await createImageBitmap(file).catch(() => {
    throw new ApiError(400, 'That file is not a photo this browser can read. Use JPEG, PNG or WebP.', 'bad_image');
  });
  const k = Math.min(1, 2000 / Math.max(img.width, img.height)),
    c = document.createElement('canvas');
  c.width = Math.round(img.width * k);
  c.height = Math.round(img.height * k);
  c.getContext('2d')!.drawImage(img, 0, 0, c.width, c.height);
  return (
    await post('/media', { data: c.toDataURL('image/jpeg', 0.88).split(',')[1], purpose, rights: 'own_work', ...x })
  ).id;
}
export async function enablePush(): Promise<string> {
  const key = v.VITE_FIREBASE_VAPID_KEY;
  const { getMessaging, getToken, isSupported } = await import('firebase/messaging');
  if (!key || !(await isSupported()))
    throw new Error('Push notifications are not available here. You will still see them inside the app.');
  if ((await Notification.requestPermission()) !== 'granted')
    throw new Error('Notifications are blocked for this site in your browser settings.');
  await post('/me/push-token', {
    token: await getToken(getMessaging(fb), {
      vapidKey: key,
      serviceWorkerRegistration: await navigator.serviceWorker.ready,
    }),
  });
  return 'Push notifications are on for this device.';
}
