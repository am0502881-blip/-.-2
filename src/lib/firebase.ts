import { initializeApp } from 'firebase/app';
import {
  createUserWithEmailAndPassword,
  getAuth,
  GoogleAuthProvider,
  sendEmailVerification,
  sendPasswordResetEmail,
  signInWithEmailAndPassword,
  signInWithPopup,
  signOut,
  updateProfile,
} from 'firebase/auth';
import {
  enableNetwork,
  getFirestore,
  initializeFirestore,
  memoryLocalCache,
  persistentLocalCache,
  persistentMultipleTabManager,
  doc,
  getDocFromServer,
  type Firestore,
} from 'firebase/firestore';
import firebaseConfig from '../../firebase-applet-config.json';

export const OWNER_EMAIL = 'am0502881@gmail.com';

const app = initializeApp(firebaseConfig);
const firestoreDatabaseId =
  (firebaseConfig as { firestoreDatabaseId?: string }).firestoreDatabaseId ||
  (firebaseConfig.projectId === 'tough-indexer-97cdj'
    ? 'ai-studio-remixremix-3d1e7412-0923-4c55-b734-1c671eb2983a'
    : '(default)');

function createFirestoreClient(): Firestore {
  const transportSettings =
    typeof window !== 'undefined'
      ? {
          experimentalAutoDetectLongPolling: true,
          ignoreUndefinedProperties: true,
        }
      : {
          ignoreUndefinedProperties: true,
        };
  try {
    return initializeFirestore(
      app,
      {
        ...(typeof window !== 'undefined' && 'indexedDB' in window
          ? {
              localCache: persistentLocalCache({
                tabManager: persistentMultipleTabManager(),
              }),
            }
          : {
              localCache: memoryLocalCache(),
            }),
        ...transportSettings,
      },
      firestoreDatabaseId
    );
  } catch {
    try {
      return initializeFirestore(
        app,
        {
          localCache: memoryLocalCache(),
          ...transportSettings,
        },
        firestoreDatabaseId
      );
    } catch {
      return getFirestore(app, firestoreDatabaseId);
    }
  }
}

export const db = createFirestoreClient();

if (typeof window !== 'undefined') {
  window.addEventListener('online', () => {
    void enableNetwork(db).catch(() => {
      // ignore transient reconnect attempt
    });
  });
}

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

let inFlightGoogleLogin: ReturnType<typeof signInWithPopup> | null = null;

export async function loginWithGoogle() {
  if (inFlightGoogleLogin) {
    return inFlightGoogleLogin;
  }
  const req = signInWithPopup(auth, googleProvider).finally(() => {
    if (inFlightGoogleLogin === req) {
      inFlightGoogleLogin = null;
    }
  });
  inFlightGoogleLogin = req;
  return req;
}

export async function loginWithEmailPassword(email: string, password: string) {
  return signInWithEmailAndPassword(auth, email.trim(), password);
}

export async function registerWithEmailPassword(
  email: string,
  password: string,
  displayName?: string
) {
  const cred = await createUserWithEmailAndPassword(auth, email.trim(), password);
  const cleanName = displayName?.trim();
  if (cleanName) {
    try {
      await updateProfile(cred.user, { displayName: cleanName });
    } catch {
      // ignore profile update non-fatal error
    }
  }
  try {
    await sendEmailVerification(cred.user);
  } catch {
    // non-fatal; user can click resend in verification banner
  }
  return cred;
}

export async function resendVerificationEmail() {
  if (!auth.currentUser) {
    throw new Error('لا يوجد حساب مسجل حالياً.');
  }
  await sendEmailVerification(auth.currentUser);
}

export async function resetPasswordByEmail(email: string) {
  await sendPasswordResetEmail(auth, email.trim());
}

export function getFirebaseAuthErrorCode(err: unknown): string {
  const rawCode = (err as { code?: string } | null)?.code;
  if (typeof rawCode === 'string' && rawCode) return rawCode;
  if (err instanceof Error) {
    const match = err.message.match(/\bauth\/[a-z0-9-]+\b/i);
    if (match) return match[0].toLowerCase();
  }
  return '';
}

export function formatFirebaseAuthError(
  err: unknown,
  context: 'google' | 'email' = 'email'
): string {
  const code = getFirebaseAuthErrorCode(err);
  const hostname =
    typeof window !== 'undefined' && window.location?.hostname ? window.location.hostname : '';

  if (code === 'auth/unauthorized-domain') {
    return hostname
      ? `النطاق الحالي (${hostname}) غير مضاف في النطاقات المصرح بها داخل Firebase Console (Authentication -> Settings -> Authorized domains). أضف هذا النطاق لتفعيل التسجيل بحساب Google.`
      : 'هذا النطاق غير مصرح به في Firebase Console (Authentication -> Settings -> Authorized domains).';
  }
  if (code === 'auth/popup-blocked') {
    return 'حظر المتصفح نافذة تسجيل الدخول المنبثقة الخاصة بـ Google. يرجى السماح بالنوافذ المنبثقة (Pop-ups) لهذا الموقع أو فتح المنصة في نافذة متصفح مستقلة أو استخدام الدخول بالبريد الإلكتروني.';
  }
  if (code === 'auth/popup-closed-by-user') {
    return 'تم إغلاق نافذة Google قبل إتمام الدخول. اضغط على الزر وأكمل اختيار حسابك دون إغلاق النافذة.';
  }
  if (code === 'auth/cancelled-popup-request') {
    return 'تم إلغاء الطلب السابق لفتح نافذة Google بسبب نقرة مكررة. اضغط مرة واحدة فقط وانتظر فتح النافذة.';
  }
  if (code === 'auth/operation-not-supported-in-this-environment' || code === 'auth/web-storage-unsupported') {
    return 'المتصفح الحالي أو وضع التصفح الخفي يمنع تخزين الجلسة أو النوافذ المنبثقة لـ Google. جرّب فتح المنصة في نافذة Chrome عادية أو السماح بملفات تعريف الارتباط.';
  }
  if (code === 'auth/account-exists-with-different-credential') {
    return 'هذا البريد الإلكتروني مسجل مسبقاً بطريقة دخول أخرى (مثل البريد وكلمة المرور). استخدم الدخول بالبريد الإلكتروني وكلمة المرور.';
  }
  if (code === 'auth/network-request-failed') {
    return 'تعذر الاتصال بخدمة المصادقة. تأكد من استقرار الإنترنت أو عدم حجب خدمات Google في المتصفح.';
  }
  if (code === 'auth/user-disabled') {
    return 'تم تعطيل هذا الحساب من إعدادات المصادقة.';
  }
  if (code === 'auth/operation-not-allowed') {
    if (context === 'google') {
      return 'تسجيل الدخول بحساب Google غير مفعّل في Firebase Console (Authentication -> Sign-in method -> Google).';
    }
    return 'تسجيل الدخول بالبريد وكلمة المرور غير مفعّل بعد في Firebase Console (Authentication -> Sign-in method -> Email/Password). يمكنك الدخول فوراً الآن بحساب Google.';
  }
  if (code === 'auth/invalid-credential' || code === 'auth/wrong-password' || code === 'auth/user-not-found') {
    return 'البريد الإلكتروني أو كلمة المرور غير صحيحة.';
  }
  if (code === 'auth/email-already-in-use') {
    return 'هذا البريد الإلكتروني مسجل بالفعل — يمكنك الضغط على "تسجيل الدخول" بكلمة المرور.';
  }
  if (code === 'auth/weak-password') {
    return 'كلمة المرور ضعيفة جداً (يجب أن لا تقل عن 6 أحرف أو أرقام).';
  }
  if (code === 'auth/invalid-email') {
    return 'صيغة البريد الإلكتروني غير صحيحة.';
  }
  if (code === 'auth/too-many-requests') {
    return 'محاولات متكررة كثيرة خلال وقت قصير. يرجى الانتظار قليلاً ثم المحاولة مرة أخرى.';
  }
  if (code === 'auth/internal-error') {
    return 'حدث خطأ داخلي مؤقت أثناء الاتصال بـ Google. تأكد من السماح بالنوافذ المنبثقة وإضافة النطاق في Firebase ثم أعد المحاولة.';
  }
  return err instanceof Error ? err.message : 'تعذر إتمام عملية تسجيل الدخول.';
}

export async function logoutAccount() {
  if (typeof window !== 'undefined') {
    try {
      window.sessionStorage?.removeItem('mr_aboo_post_login_tab');
    } catch {
      // ignore
    }
    if (window.localStorage) {
      try {
        const keysToRemove: string[] = [];
        for (let i = 0; i < window.localStorage.length; i += 1) {
          const key = window.localStorage.key(i);
          if (key && key.startsWith('mr_aboo_cached_role_')) {
            keysToRemove.push(key);
          }
        }
        keysToRemove.forEach((k) => window.localStorage.removeItem(k));
      } catch {
        // ignore storage access issues
      }
    }
  }
  return signOut(auth);
}

let inFlightConnectionTest: Promise<boolean> | null = null;

export async function testFirestoreConnection(): Promise<boolean> {
  if (typeof navigator !== 'undefined' && !navigator.onLine) {
    return false;
  }
  if (inFlightConnectionTest) {
    return inFlightConnectionTest;
  }
  inFlightConnectionTest = (async () => {
    try {
      await getDocFromServer(doc(db, 'settings', 'platform'));
      return true;
    } catch (error) {
      const code = (error as { code?: string } | null)?.code;
      const msg = error instanceof Error ? error.message.toLowerCase() : '';
      if (
        code === 'unavailable' ||
        msg.includes('the client is offline') ||
        msg.includes('could not reach cloud firestore')
      ) {
        console.warn('Firestore offline mode active — using local IndexedDB cache.');
        return false;
      }
      // permission-denied when signed out still proves backend connectivity is healthy
      return true;
    } finally {
      inFlightConnectionTest = null;
    }
  })();
  return inFlightConnectionTest;
}

export const OperationType = {
  CREATE: 'create',
  UPDATE: 'update',
  DELETE: 'delete',
  LIST: 'list',
  GET: 'get',
  WRITE: 'write',
} as const;

export type OperationTypeValue = (typeof OperationType)[keyof typeof OperationType];

export interface FirestoreErrorInfo {
  error: string;
  operationType: OperationTypeValue;
  path: string | null;
  authInfo: {
    userId?: string | null;
    email?: string | null;
    emailVerified?: boolean | null;
    isAnonymous?: boolean | null;
    tenantId?: string | null;
    providerInfo?: {
      providerId?: string | null;
      email?: string | null;
    }[];
  };
}

export function handleFirestoreError(
  error: unknown,
  operationType: OperationTypeValue,
  path: string | null
): never {
  const errInfo: FirestoreErrorInfo = {
    error: error instanceof Error ? error.message : String(error),
    authInfo: {
      userId: auth.currentUser?.uid,
      email: auth.currentUser?.email,
      emailVerified: auth.currentUser?.emailVerified,
      isAnonymous: auth.currentUser?.isAnonymous,
      tenantId: auth.currentUser?.tenantId,
      providerInfo:
        auth.currentUser?.providerData?.map((provider) => ({
          providerId: provider.providerId,
          email: provider.email,
        })) || [],
    },
    operationType,
    path,
  };
  console.error('Firestore Error:', JSON.stringify(errInfo));
  throw new Error(JSON.stringify(errInfo));
}

export async function computeInviteHash(phone: string, code: string): Promise<string> {
  const normalizedPhone = phone.replace(/\s+/g, '').trim();
  const normalizedCode = code.trim().toUpperCase();
  const input = new TextEncoder().encode(`${normalizedPhone}:${normalizedCode}`);
  const hashBuffer = await crypto.subtle.digest('SHA-256', input);
  const hashArray = Array.from(new Uint8Array(hashBuffer));
  return hashArray.map((b) => b.toString(16).padStart(2, '0')).join('');
}

export async function getAuthHeader(): Promise<Record<string, string>> {
  const user = auth.currentUser;
  if (!user) return {};
  const token = await user.getIdToken();
  return { Authorization: `Bearer ${token}` };
}
