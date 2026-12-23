/**
 * Safe cross-browser clipboard copy (handles mobile Brave, Safari iOS, iframes, and expired async user gestures).
 */
export function getShareableAppOrigin(): string {
  if (typeof window === 'undefined') return '';
  const origin = window.location.origin;
  // In AI Studio Build, ais-dev-* is developer-only; ais-pre-* is the public Shared App URL for visitors/students
  return origin.replace(/^(https:\/\/)ais-dev-/, '$1ais-pre-');
}

export async function copyTextSafely(text: string): Promise<boolean> {
  if (!text) return false;

  if (typeof navigator !== 'undefined' && navigator.clipboard?.writeText) {
    try {
      await navigator.clipboard.writeText(text);
      return true;
    } catch {
      // Fall through to legacy textarea selection copy
    }
  }

  if (typeof document === 'undefined' || !document.body) {
    return false;
  }

  try {
    const textarea = document.createElement('textarea');
    textarea.value = text;
    textarea.setAttribute('readonly', '');
    textarea.style.position = 'fixed';
    textarea.style.top = '-9999px';
    textarea.style.left = '-9999px';
    textarea.style.opacity = '0';
    document.body.appendChild(textarea);

    const selection = document.getSelection();
    const savedRange = selection && selection.rangeCount > 0 ? selection.getRangeAt(0) : null;

    textarea.focus();
    textarea.select();
    textarea.setSelectionRange(0, text.length);

    const ok = document.execCommand('copy');
    document.body.removeChild(textarea);

    if (savedRange && selection) {
      selection.removeAllRanges();
      selection.addRange(savedRange);
    }

    return Boolean(ok);
  } catch {
    return false;
  }
}

/**
 * Converts raw Firebase/JSON error messages into clear Arabic messages for the UI.
 */
export function formatUserError(err: unknown, fallback: string): string {
  if (!err) return fallback;

  const rawMsg = err instanceof Error ? err.message : typeof err === 'string' ? err : '';
  const code = (err as { code?: string } | null)?.code || '';

  let extractedError = rawMsg;
  if (rawMsg.startsWith('{') && rawMsg.includes('"error"')) {
    try {
      const parsed = JSON.parse(rawMsg) as { error?: string; operationType?: string; path?: string };
      if (parsed.error) extractedError = parsed.error;
    } catch {
      // ignore JSON parse issues
    }
  }

  const lower = `${code} ${extractedError}`.toLowerCase();

  if (lower.includes('429') || lower.includes('resource_exhausted') || lower.includes('quota')) {
    return 'تم استهلاك الحد المجاني المتاح حالياً لطلبات الذكاء الاصطناعي. يرجى المحاولة بعد قليل.';
  }
  if (lower.includes('permission') || lower.includes('insufficient')) {
    return 'تعذر الحفظ بسبب صلاحيات الوصول: تأكد من تسجيل الدخول بحساب المعلم المعتمد وتفعيل البريد الإلكتروني.';
  }
  if (lower.includes('unauthenticated')) {
    return 'انتهت جلسة تسجيل الدخول. يُرجى إعادة تسجيل الدخول والمحاولة مرة أخرى.';
  }
  if (lower.includes('unavailable') || lower.includes('network') || lower.includes('offline')) {
    return 'تعذر الاتصال بالسحابة حالياً. تحقق من اتصال الإنترنت وحاول مجدداً.';
  }
  if (lower.includes('not-found') || lower.includes('not found')) {
    return 'لم يتم العثور على السجل المطلوب في قاعدة البيانات.';
  }

  if (extractedError && extractedError.length < 180 && !extractedError.startsWith('{')) {
    return extractedError;
  }

  return fallback;
}

export async function safeParseJsonResponse<T = Record<string, unknown>>(resp: Response): Promise<T> {
  const raw = await resp.text();
  try {
    return JSON.parse(raw) as T;
  } catch {
    return {
      error: !resp.ok ? `تعذر قراءة استجابة الخادم (HTTP ${resp.status}).` : undefined,
    } as unknown as T;
  }
}
