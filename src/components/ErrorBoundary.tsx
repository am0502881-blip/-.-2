import React from 'react';
import { AlertTriangle, Home, RefreshCw } from 'lucide-react';
import { formatUserError } from '../lib/clipboard';

interface ErrorBoundaryState {
  hasError: boolean;
  errorMessage: string;
}

export class ErrorBoundary extends React.Component<
  { children: React.ReactNode },
  ErrorBoundaryState
> {
  constructor(props: { children: React.ReactNode }) {
    super(props);
    this.state = { hasError: false, errorMessage: '' };
  }

  static getDerivedStateFromError(error: unknown): ErrorBoundaryState {
    const cleanMsg = formatUserError(error, 'حدث خطأ غير متوقع أثناء عرض الواجهة.');
    return {
      hasError: true,
      errorMessage: cleanMsg,
    };
  }

  override componentDidCatch(error: unknown) {
    console.error('Platform UI ErrorBoundary caught error:', error);
    const msg = error instanceof Error ? error.message : String(error || '');
    const isDynamicChunkError =
      msg.includes('Failed to fetch dynamically imported module') ||
      msg.includes('Loading chunk') ||
      msg.includes('Importing a module script failed') ||
      msg.includes('error loading dynamically imported module') ||
      msg.includes("Cannot read properties of null (reading 'useState')") ||
      msg.includes("Cannot read properties of null (reading 'useEffect')") ||
      msg.includes("Cannot read properties of null (reading 'useContext')") ||
      msg.includes('Invalid hook call');
    if (isDynamicChunkError && typeof window !== 'undefined') {
      const key = 'platform-eb-chunk-reload-at';
      const last = Number(window.sessionStorage.getItem(key) || '0');
      const now = Date.now();
      if (!last || now - last > 10000) {
        window.sessionStorage.setItem(key, String(now));
        window.location.reload();
      }
    }
  }

  private handleReload = () => {
    window.location.reload();
  };

  private handleGoHome = () => {
    try {
      const url = new URL(window.location.href);
      url.searchParams.delete('invite');
      url.searchParams.delete('preview');
      window.location.href = `${url.origin}${url.pathname}`;
    } catch {
      window.location.href = '/';
    }
  };

  override render() {
    if (this.state.hasError) {
      return (
        <div
          dir="rtl"
          className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#071120] p-4 text-slate-900 dark:text-slate-100"
        >
          <div className="w-full max-w-md rounded-2xl border-2 border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 shadow-2xl text-center space-y-4">
            <div className="w-12 h-12 rounded-2xl bg-amber-100 dark:bg-amber-950/50 text-amber-700 dark:text-amber-300 flex items-center justify-center mx-auto">
              <AlertTriangle className="w-6 h-6" />
            </div>
            <div className="space-y-1.5">
              <h2 className="text-lg font-display font-bold">
                تعذر عرض هذه الصفحة مؤقتاً
              </h2>
              <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                حدث خطأ تقني مفاجئ أثناء تحميل الصفحة. يمكنك إعادة التحميل الآن ولن تتأثر بياناتك المحفوظة.
              </p>
              {this.state.errorMessage && (
                <p className="mt-2 rounded-lg bg-slate-100 dark:bg-slate-900 px-3 py-2 text-[11px] font-medium text-red-600 dark:text-red-400 break-words">
                  {this.state.errorMessage.slice(0, 220)}
                </p>
              )}
            </div>
            <div className="flex flex-col sm:flex-row gap-2 pt-2">
              <button
                type="button"
                onClick={this.handleReload}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold"
              >
                <RefreshCw className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إعادة تحميل المنصة</span>
              </button>
              <button
                type="button"
                onClick={this.handleGoHome}
                className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] px-4 py-2.5 text-xs font-bold"
              >
                <Home className="w-3.5 h-3.5" />
                <span>الصفحة الرئيسية</span>
              </button>
            </div>
          </div>
        </div>
      );
    }

    return this.props.children;
  }
}
