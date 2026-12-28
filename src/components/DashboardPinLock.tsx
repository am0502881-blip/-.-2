import React, { useState } from 'react';
import { CheckCircle2, Delete, KeyRound, Lock, ShieldCheck, Unlock } from 'lucide-react';

const PIN_STORAGE_KEY = 'mr_aboo_dashboard_pin_v1';
const PIN_SESSION_KEY = 'mr_aboo_pin_unlocked_v1';

interface StoredPinRecord {
  salt: string;
  hash: string;
}

async function sha256Hex(text: string): Promise<string> {
  const bytes = new TextEncoder().encode(text);
  const digest = await crypto.subtle.digest('SHA-256', bytes);
  return Array.from(new Uint8Array(digest))
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
}

function readStoredPin(): StoredPinRecord | null {
  try {
    const raw = localStorage.getItem(PIN_STORAGE_KEY);
    if (!raw) return null;
    const parsed = JSON.parse(raw) as StoredPinRecord;
    if (parsed && typeof parsed.salt === 'string' && typeof parsed.hash === 'string') {
      return parsed;
    }
    return null;
  } catch {
    return null;
  }
}

export function hasDashboardPin(): boolean {
  return Boolean(readStoredPin());
}

export function isSessionPinUnlocked(): boolean {
  try {
    return sessionStorage.getItem(PIN_SESSION_KEY) === '1';
  } catch {
    return false;
  }
}

export function setSessionPinUnlocked(unlocked: boolean): void {
  try {
    if (unlocked) sessionStorage.setItem(PIN_SESSION_KEY, '1');
    else sessionStorage.removeItem(PIN_SESSION_KEY);
  } catch {
    // ignore storage errors
  }
}

export async function saveDashboardPin(pin: string): Promise<void> {
  const clean = pin.replace(/\D/g, '');
  if (clean.length < 4 || clean.length > 6) {
    throw new Error('يجب أن يتكون الرقم السري من 4 إلى 6 أرقام.');
  }
  const saltArr = new Uint8Array(12);
  crypto.getRandomValues(saltArr);
  const salt = Array.from(saltArr)
    .map((b) => b.toString(16).padStart(2, '0'))
    .join('');
  const hash = await sha256Hex(`${salt}:${clean}`);
  localStorage.setItem(PIN_STORAGE_KEY, JSON.stringify({ salt, hash }));
  setSessionPinUnlocked(true);
}

export async function verifyDashboardPin(pin: string): Promise<boolean> {
  const stored = readStoredPin();
  if (!stored) return true;
  const clean = pin.replace(/\D/g, '');
  const hash = await sha256Hex(`${stored.salt}:${clean}`);
  return hash === stored.hash;
}

export function clearDashboardPin(): void {
  try {
    localStorage.removeItem(PIN_STORAGE_KEY);
    sessionStorage.removeItem(PIN_SESSION_KEY);
  } catch {
    // ignore
  }
}

interface DashboardPinLockProps {
  onUnlock: () => void;
  teacherName?: string;
}

export const DashboardPinLock: React.FC<DashboardPinLockProps> = ({
  onUnlock,
  teacherName = 'MR. Ahmed Aboo',
}) => {
  const [pin, setPin] = useState('');
  const [error, setError] = useState('');
  const [checking, setChecking] = useState(false);

  const handleDigit = (d: string) => {
    if (pin.length >= 6) return;
    setError('');
    setPin((prev) => prev + d);
  };

  const handleBackspace = () => {
    setError('');
    setPin((prev) => prev.slice(0, -1));
  };

  const handleSubmit = async (e?: React.FormEvent) => {
    if (e) e.preventDefault();
    if (pin.length < 4) {
      setError('أدخل 4 أرقام على الأقل.');
      return;
    }
    setChecking(true);
    try {
      const ok = await verifyDashboardPin(pin);
      if (ok) {
        setSessionPinUnlocked(true);
        onUnlock();
      } else {
        setError('الرقم السري غير صحيح. حاول مرة أخرى.');
        setPin('');
      }
    } finally {
      setChecking(false);
    }
  };

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-[100] bg-[#0A192F] flex items-center justify-center p-4"
    >
      <form
        onSubmit={(e) => void handleSubmit(e)}
        className="w-full max-w-sm rounded-3xl border border-[#C89B3C]/60 bg-[#0D1B30] p-6 shadow-2xl text-white text-center space-y-5"
      >
        <div className="w-14 h-14 rounded-2xl bg-[#D4AF37]/15 border border-[#D4AF37]/50 flex items-center justify-center mx-auto">
          <Lock className="w-7 h-7 text-[#D4AF37]" />
        </div>
        <div className="space-y-1">
          <h2 className="text-lg font-display font-black text-[#FDE68A]">
            قفل لوحة التحكم الشخصية
          </h2>
          <p className="text-xs text-slate-300">
            أدخل الرقم السري (PIN) للمتابعة إلى منصة {teacherName}
          </p>
        </div>

        <input
          type="password"
          inputMode="numeric"
          autoFocus
          maxLength={6}
          value={pin}
          onChange={(e) => {
            setError('');
            setPin(e.target.value.replace(/\D/g, '').slice(0, 6));
          }}
          placeholder="••••"
          className="w-full rounded-xl bg-white/10 border border-white/20 text-center text-2xl tracking-[0.6em] py-3 font-black text-[#FDE68A] outline-none focus:border-[#D4AF37]"
        />

        {error && (
          <p className="text-xs font-bold text-rose-400">{error}</p>
        )}

        <div className="grid grid-cols-3 gap-2.5 text-lg font-black">
          {['1', '2', '3', '4', '5', '6', '7', '8', '9'].map((d) => (
            <button
              key={d}
              type="button"
              onClick={() => handleDigit(d)}
              className="rounded-xl bg-white/10 hover:bg-white/20 py-3 transition tabular-nums"
            >
              {d}
            </button>
          ))}
          <button
            type="button"
            onClick={handleBackspace}
            className="rounded-xl bg-white/5 hover:bg-white/15 py-3 flex items-center justify-center text-slate-300"
            aria-label="مسح رقم"
          >
            <Delete className="w-5 h-5" />
          </button>
          <button
            type="button"
            onClick={() => handleDigit('0')}
            className="rounded-xl bg-white/10 hover:bg-white/20 py-3 transition tabular-nums"
          >
            0
          </button>
          <button
            type="submit"
            disabled={checking || pin.length < 4}
            className="rounded-xl bg-[#D4AF37] text-[#0A192F] py-3 flex items-center justify-center hover:brightness-105 disabled:opacity-40"
            aria-label="فتح القفل"
          >
            <Unlock className="w-5 h-5" />
          </button>
        </div>
      </form>
    </div>
  );
};

interface DashboardPinSettingsCardProps {
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
  onLockNow?: () => void;
}

export const DashboardPinSettingsCard: React.FC<DashboardPinSettingsCardProps> = ({
  notify,
  onLockNow,
}) => {
  const [pinEnabled, setPinEnabled] = useState<boolean>(() => hasDashboardPin());
  const [newPin, setNewPin] = useState('');
  const [confirmPin, setConfirmPin] = useState('');
  const [busy, setBusy] = useState(false);

  const handleSave = async () => {
    const clean = newPin.replace(/\D/g, '');
    if (clean.length < 4 || clean.length > 6) {
      notify?.('info', 'أدخل رقماً سرياً مكوّناً من 4 إلى 6 أرقام.');
      return;
    }
    if (clean !== confirmPin.replace(/\D/g, '')) {
      notify?.('error', 'الرقم السري غير متطابق في الخانتين.');
      return;
    }
    setBusy(true);
    try {
      await saveDashboardPin(clean);
      setPinEnabled(true);
      setNewPin('');
      setConfirmPin('');
      notify?.('success', 'تم تفعيل وحفظ الرقم السري (PIN) بنجاح بصيغة مشفّرة!');
    } catch (err) {
      notify?.('error', err instanceof Error ? err.message : 'تعذر حفظ الرقم السري.');
    } finally {
      setBusy(false);
    }
  };

  const handleDisable = () => {
    clearDashboardPin();
    setPinEnabled(false);
    notify?.('info', 'تم إيقاف قفل الرقم السري للوحة التحكم.');
  };

  return (
    <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-3 text-xs">
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div className="flex items-center gap-2">
          <div className="w-9 h-9 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
            <KeyRound className="w-4 h-4" />
          </div>
          <div>
            <h4 className="font-display font-black text-sm text-[#0A192F] dark:text-[#FDE68A]">
              الحماية والخصوصية — قفل لوحة التحكم برقم سري (PIN)
            </h4>
            <p className="text-[11px] text-slate-500">
              يُحفظ الرقم السري مشفّراً محلياً على جهازك فقط (SHA-256) لحماية لوحة التحكم
            </p>
          </div>
        </div>
        {pinEnabled && (
          <span className="inline-flex items-center gap-1 rounded-full bg-emerald-100 text-emerald-800 dark:bg-emerald-950/40 dark:text-emerald-300 px-3 py-1 font-bold text-[11px]">
            <CheckCircle2 className="w-3.5 h-3.5" />
            <span>مفعّل</span>
          </span>
        )}
      </div>

      <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={newPin}
          onChange={(e) => setNewPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder={pinEnabled ? 'رقم سري جديد (4–6 أرقام)' : 'اختر رقماً سرياً (4–6 أرقام)'}
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
        />
        <input
          type="password"
          inputMode="numeric"
          maxLength={6}
          value={confirmPin}
          onChange={(e) => setConfirmPin(e.target.value.replace(/\D/g, '').slice(0, 6))}
          placeholder="تأكيد الرقم السري"
          className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-bold"
        />
      </div>

      <div className="flex flex-wrap items-center gap-2">
        <button
          type="button"
          disabled={busy || newPin.length < 4}
          onClick={() => void handleSave()}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#FDE68A] px-4 py-2 font-black disabled:opacity-50"
        >
          <ShieldCheck className="w-3.5 h-3.5" />
          <span>{pinEnabled ? 'تحديث الرقم السري' : 'تفعيل قفل PIN'}</span>
        </button>
        {pinEnabled && (
          <>
            {onLockNow && (
              <button
                type="button"
                onClick={onLockNow}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3.5 py-2 font-black"
              >
                <Lock className="w-3.5 h-3.5" />
                <span>قفل الآن</span>
              </button>
            )}
            <button
              type="button"
              onClick={handleDisable}
              className="rounded-xl border border-rose-300 text-rose-600 dark:border-rose-800 dark:text-rose-400 px-3.5 py-2 font-bold hover:bg-rose-50 dark:hover:bg-rose-950/30"
            >
              إلغاء القفل
            </button>
          </>
        )}
      </div>

      <p className="text-[11px] text-slate-500 border-t border-slate-200 dark:border-slate-800 pt-2">
        لحماية مفتاح الذكاء الاصطناعي الخاص بك من الظهور أو السرقة في المتصفح، يتم استدعاء جميع خدمات البحث وتوليد الشرح والصور من الخادم الآمن فقط دون حفظ أي مفتاح سري داخل المتصفح.
      </p>
    </div>
  );
};
