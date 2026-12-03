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
      ? { experimentalForceLongPolling: true }
      : {};
  try {
    return initializeFirestore(
      app,
      {
        localCache: persistentLocalCache({
          tabManager: persistentMultipleTabManager(),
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

export const auth = getAuth(app);
export const googleProvider = new GoogleAuthProvider();
googleProvider.setCustomParameters({ prompt: 'select_account' });

export async function loginWithGoogle() {
  return signInWithPopup(auth, googleProvider);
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

export function formatFirebaseAuthError(err: unknown): string {
  const code = (err as { code?: string } | null)?.code || '';
  if (code === 'auth/operation-not-allowed') {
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
  if (code === 'auth/popup-closed-by-user') {
    return 'تم إغلاق نافذة Google قبل إتمام الدخول.';
  }
  return err instanceof Error ? err.message : 'تعذر إتمام عملية تسجيل الدخول.';
}

export async function logoutAccount() {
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
