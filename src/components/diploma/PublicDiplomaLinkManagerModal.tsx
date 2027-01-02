import React, { useCallback, useEffect, useMemo, useState } from 'react';
import {
  Check,
  Copy,
  Download,
  ExternalLink,
  Link2,
  RefreshCw,
  Trash2,
  Trophy,
  UploadCloud,
  Users,
  X,
} from 'lucide-react';
import { copyTextSafely, getShareableAppOrigin, safeParseJsonResponse } from '../../lib/clipboard';
import { getAuthHeader } from '../../lib/firebase';
import type { DiplomaSharedContext } from './diplomaTypes';

interface PublicDiplomaLinkManagerModalProps {
  open: boolean;
  onClose: () => void;
  ctx: DiplomaSharedContext;
}

interface AdminStudentRow {
  rank: number | null;
  fullName: string;
  phone: string;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  uniqueExamsSolved: number;
  totalAttemptsCount: number;
  totalPoints: number;
  averagePct: number;
  levelLabel: string;
  createdAt: string;
  lastAttemptAt: string | null;
}

interface AdminAttemptRow {
  id: string;
  studentName: string;
  trackName: string;
  departmentName: string;
  examTitle: string;
  courseName: string;
  correctCount: number;
  totalQuestions: number;
  scorePct: number;
  levelLabel: string;
  submittedAt: string;
}

interface AdminCustomExamRow {
  id: string;
  title: string;
  courseName: string;
  questionCount: number;
  durationMinutes: number;
  updatedAt: string;
}

interface AdminOverviewResponse {
  ok?: boolean;
  error?: string;
  stats?: {
    totalRegisteredStudents: number;
    totalActiveParticipants: number;
    totalAttempts: number;
    builtInExamsCount: number;
    syncedCustomExamsCount: number;
  };
  students?: AdminStudentRow[];
  recentAttempts?: AdminAttemptRow[];
  syncedCustomExams?: AdminCustomExamRow[];
}

function escapeCsvCell(val: unknown): string {
  const s = String(val ?? '');
  // Neutralize formula injection in spreadsheet software
  const safe = /^[=+\-@\t\r]/.test(s) ? `'${s}` : s;
  return `"${safe.replace(/"/g, '""')}"`;
}

function downloadStudentsCsv(students: AdminStudentRow[]) {
  const headers = [
    'الترتيب',
    'الاسم',
    'رقم الهاتف',
    'المسار',
    'التخصص',
    'عدد الامتحانات المحلولة',
    'إجمالي المحاولات',
    'النقاط',
    'متوسط النسبة %',
    'المستوى',
    'آخر نشاط',
  ];
  const rows = students.map((s) =>
    [
      s.rank ?? '-',
      s.fullName,
      s.phone,
      s.trackName,
      s.departmentName,
      s.uniqueExamsSolved,
      s.totalAttemptsCount,
      s.totalPoints,
      s.averagePct,
      s.levelLabel,
      s.lastAttemptAt ? s.lastAttemptAt.slice(0, 16).replace('T', ' ') : '-',
    ]
      .map(escapeCsvCell)
      .join(',')
  );
  const csv = `\uFEFF${[headers.map(escapeCsvCell).join(','), ...rows].join('\r\n')}`;
  const blob = new Blob([csv], { type: 'text/csv;charset=utf-8;' });
  const url = URL.createObjectURL(blob);
  const a = document.createElement('a');
  a.href = url;
  a.download = `نتائج_بوابة_امتحانات_التربوي_${new Date().toISOString().slice(0, 10)}.csv`;
  document.body.appendChild(a);
  a.click();
  document.body.removeChild(a);
  URL.revokeObjectURL(url);
}

export const PublicDiplomaLinkManagerModal: React.FC<PublicDiplomaLinkManagerModalProps> = ({
  open,
  onClose,
  ctx,
}) => {
  const [tab, setTab] = useState<'link' | 'students' | 'attempts'>('link');
  const [loading, setLoading] = useState(false);
  const [syncing, setSyncing] = useState(false);
  const [copiedKey, setCopiedKey] = useState<string | null>(null);
  const [selectedExamForLink, setSelectedExamForLink] = useState<string>('');
  const [overview, setOverview] = useState<AdminOverviewResponse | null>(null);
  const [statusError, setStatusError] = useState<string | null>(null);
  const [statusSuccess, setStatusSuccess] = useState<string | null>(null);

  const shareOrigin = useMemo(() => getShareableAppOrigin(), []);
  const mainPublicUrl = `${shareOrigin}/?diploma-exams=1`;
  const deepPublicUrl = selectedExamForLink
    ? `${shareOrigin}/?diploma-exams=1&exam=${encodeURIComponent(selectedExamForLink)}`
    : mainPublicUrl;

  const customPublishableExams = useMemo(() => {
    const source = ctx.rawDiplomaExams && ctx.rawDiplomaExams.length > 0 ? ctx.rawDiplomaExams : ctx.exams;
    return source.filter(
      (ex) =>
        !ex.isPrivate &&
        ex.examOrigin !== 'student_self' &&
        Array.isArray(ex.questions) &&
        ex.questions.length > 0
    );
  }, [ctx.rawDiplomaExams, ctx.exams]);

  const loadOverview = useCallback(async () => {
    setLoading(true);
    setStatusError(null);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/public-diploma/admin/overview', { headers });
      const data = await safeParseJsonResponse<AdminOverviewResponse>(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر تحميل كشف طلاب بوابة التربوي.');
      }
      setOverview(data);
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر تحميل البيانات.');
    } finally {
      setLoading(false);
    }
  }, []);

  useEffect(() => {
    if (open) {
      setStatusSuccess(null);
      setStatusError(null);
      void loadOverview();
    }
  }, [open, loadOverview]);

  if (!open) return null;

  const handleCopy = async (text: string, key: string) => {
    const ok = await copyTextSafely(text);
    if (ok) {
      setCopiedKey(key);
      ctx.notify('success', 'تم نسخ رابط امتحانات التربوي بنجاح');
      window.setTimeout(() => setCopiedKey((prev) => (prev === key ? null : prev)), 2500);
    } else {
      ctx.notify('error', 'تعذر النسخ التلقائي — حدّد الرابط وانسخه يدوياً');
    }
  };

  const handleSyncCustomExams = async () => {
    setSyncing(true);
    setStatusError(null);
    setStatusSuccess(null);
    try {
      const headers = {
        'Content-Type': 'application/json',
        ...(await getAuthHeader()),
      };
      const resp = await fetch('/api/public-diploma/admin/sync-exams', {
        method: 'POST',
        headers,
        body: JSON.stringify({ exams: customPublishableExams }),
      });
      const data = await safeParseJsonResponse<{
        ok?: boolean;
        error?: string;
        syncedCount?: number;
        skippedBuiltIn?: number;
      }>(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر مزامنة الامتحانات للرابط العام.');
      }
      setStatusSuccess(
        `تمت المزامنة بنجاح: نُشر ${data.syncedCount ?? 0} امتحان مخصص على الرابط العام (مع استمرار جميع الامتحانات الرسمية المدمجة).`
      );
      await loadOverview();
    } catch (err) {
      setStatusError(err instanceof Error ? err.message : 'تعذر المزامنة.');
    } finally {
      setSyncing(false);
    }
  };

  const handleDeleteSyncedExam = async (examId: string) => {
    try {
      const headers = await getAuthHeader();
      const resp = await fetch(`/api/public-diploma/admin/exams/${encodeURIComponent(examId)}`, {
        method: 'DELETE',
        headers,
      });
      const data = await safeParseJsonResponse<{ ok?: boolean; error?: string }>(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر حذف الامتحان من الرابط العام.');
      }
      ctx.notify('success', 'تمت إزالة الامتحان من الرابط العام.');
      await loadOverview();
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر الإزالة.');
    }
  };

  const students = overview?.students || [];
  const attempts = overview?.recentAttempts || [];
  const syncedExams = overview?.syncedCustomExams || [];

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-black/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5"
    >
      <div className="w-full max-w-4xl max-h-[92vh] rounded-3xl bg-white dark:bg-[#0D1B30] border border-[#C89B3C]/50 shadow-2xl flex flex-col overflow-hidden">
        {/* Header */}
        <div className="bg-[#0A192F] text-white px-5 py-4 flex items-center justify-between gap-3 border-b border-[#C89B3C]/40">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/20 border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
              <Link2 className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h2 className="text-sm sm:text-base font-extrabold text-[#F5DC8B] truncate">
                الرابط العام لامتحانات التربوي فقط وكشف الدفعة
              </h2>
              <p className="text-[11px] text-slate-300 truncate">
                يدخل الطالب برقم هاتفه فيُحفظ سجله ومستوياته وترتيبه تلقائياً ولا يرى أي قسم آخر بالمنصة
              </p>
            </div>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="rounded-xl p-2 hover:bg-white/10 text-slate-200"
            title="إغلاق"
          >
            <X className="w-5 h-5" />
          </button>
        </div>

        {/* Tabs */}
        <div className="px-5 pt-4 pb-2 border-b border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <div className="flex flex-wrap gap-2">
            <button
              type="button"
              onClick={() => setTab('link')}
              className={`rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                tab === 'link'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              الرابط ومزامنة الامتحانات
            </button>
            <button
              type="button"
              onClick={() => setTab('students')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                tab === 'students'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Users className="w-3.5 h-3.5" />
              <span>الطلاب والأرقام والترتيب ({students.length})</span>
            </button>
            <button
              type="button"
              onClick={() => setTab('attempts')}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-extrabold ${
                tab === 'attempts'
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Trophy className="w-3.5 h-3.5" />
              <span>أحدث المحاولات ({attempts.length})</span>
            </button>
          </div>

          <button
            type="button"
            disabled={loading}
            onClick={() => void loadOverview()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:bg-slate-50 dark:hover:bg-slate-800"
          >
            <RefreshCw className={`w-3.5 h-3.5 ${loading ? 'animate-spin' : ''}`} />
            <span>تحديث</span>
          </button>
        </div>

        {/* Body */}
        <div className="flex-1 overflow-y-auto p-5 space-y-4">
          {statusError && (
            <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-4 py-3 text-xs font-bold text-rose-700 dark:text-rose-200">
              {statusError}
            </div>
          )}
          {statusSuccess && (
            <div className="rounded-xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/40 px-4 py-3 text-xs font-bold text-emerald-800 dark:text-emerald-200">
              {statusSuccess}
            </div>
          )}

          {overview?.stats && (
            <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                <p className="text-lg font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                  {overview.stats.totalRegisteredStudents}
                </p>
                <p className="text-[11px] font-semibold text-slate-500">طالب مسجّل</p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                <p className="text-lg font-extrabold text-emerald-700 dark:text-emerald-400">
                  {overview.stats.totalAttempts}
                </p>
                <p className="text-[11px] font-semibold text-slate-500">إجمالي المحاولات</p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                <p className="text-lg font-extrabold text-sky-700 dark:text-sky-400">
                  {overview.stats.builtInExamsCount}
                </p>
                <p className="text-[11px] font-semibold text-slate-500">امتحان رسمي مدمج</p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3">
                <p className="text-lg font-extrabold text-[#9A721C] dark:text-[#D4AF37]">
                  {overview.stats.syncedCustomExamsCount}
                </p>
                <p className="text-[11px] font-semibold text-slate-500">امتحان مخصص منشور</p>
              </div>
            </div>
          )}

          {tab === 'link' && (
            <div className="space-y-4">
              {/* Main Shareable URL */}
              <div className="rounded-2xl border border-[#C89B3C]/50 bg-amber-50/50 dark:bg-amber-950/20 p-4 space-y-3">
                <div className="space-y-1">
                  <p className="text-xs font-extrabold text-[#8A661B] dark:text-[#D4AF37]">
                    الرابط العام لجميع امتحانات التربوي (مخصّص للمشاركة مع الطلاب)
                  </p>
                  <p className="text-[11px] text-slate-600 dark:text-slate-300">
                    أي طالب يفتح هذا الرابط يرى فقط امتحانات التربوي ولوحة الشرف وسجل درجاته الشخصي.
                  </p>
                </div>
                <div className="flex flex-col sm:flex-row gap-2">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={mainPublicUrl}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2.5 text-xs font-mono"
                  />
                  <button
                    type="button"
                    onClick={() => void handleCopy(mainPublicUrl, 'main')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-[#F5DC8B] px-4 py-2.5 text-xs font-extrabold shrink-0"
                  >
                    {copiedKey === 'main' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>{copiedKey === 'main' ? 'تم النسخ' : 'نسخ الرابط'}</span>
                  </button>
                  <a
                    href="/?diploma-exams=1"
                    target="_blank"
                    rel="noopener noreferrer"
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#8A661B] dark:text-[#F5DC8B] px-4 py-2.5 text-xs font-bold shrink-0"
                  >
                    <ExternalLink className="w-4 h-4" />
                    <span>معاينة</span>
                  </a>
                </div>
              </div>

              {/* Optional Direct Exam Deep Link */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-4 space-y-3">
                <p className="text-xs font-extrabold">أو انسخ رابطاً مباشراً لامتحان محدد بعينه:</p>
                <div className="flex flex-col sm:flex-row gap-2">
                  <select
                    value={selectedExamForLink}
                    onChange={(e) => setSelectedExamForLink(e.target.value)}
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2.5 text-xs font-bold"
                  >
                    <option value="">كل الامتحانات (الرابط الرئيسي)</option>
                    {customPublishableExams.map((ex) => (
                      <option key={ex.id} value={ex.id}>
                        {ex.courseName} — {ex.title}
                      </option>
                    ))}
                  </select>
                  <button
                    type="button"
                    onClick={() => void handleCopy(deepPublicUrl, 'deep')}
                    className="inline-flex items-center justify-center gap-1.5 rounded-xl border border-[#C89B3C] bg-white dark:bg-slate-900 px-4 py-2.5 text-xs font-extrabold shrink-0"
                  >
                    {copiedKey === 'deep' ? <Check className="w-4 h-4" /> : <Copy className="w-4 h-4" />}
                    <span>نسخ الرابط المحدد</span>
                  </button>
                </div>
              </div>

              {/* Sync Custom Exams Button */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 p-4 space-y-3">
                <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                  <div className="space-y-1">
                    <p className="text-xs sm:text-sm font-extrabold">
                      مزامنة ونشر امتحاناتك المخصصة للرابط العام
                    </p>
                    <p className="text-[11px] text-slate-600 dark:text-slate-300">
                      المذكرات الرسمية الثلاثة متاحة تلقائياً دائماً. اضغط هذا الزر لنشر أي امتحانات جديدة أنشأتها من لوحتك ليحلها الطلاب عبر الرابط.
                    </p>
                  </div>
                  <button
                    type="button"
                    disabled={syncing}
                    onClick={() => void handleSyncCustomExams()}
                    className="inline-flex items-center justify-center gap-2 rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-4 py-2.5 text-xs font-extrabold shrink-0 disabled:opacity-60"
                  >
                    <UploadCloud className={`w-4 h-4 ${syncing ? 'animate-pulse' : ''}`} />
                    <span>{syncing ? 'جاري النشر...' : 'مزامنة ونشر الآن'}</span>
                  </button>
                </div>

                {syncedExams.length > 0 && (
                  <div className="space-y-2 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                      الامتحانات المخصصة المنشورة حالياً على الرابط ({syncedExams.length}):
                    </p>
                    <div className="space-y-1.5 max-h-48 overflow-y-auto">
                      {syncedExams.map((ex) => (
                        <div
                          key={ex.id}
                          className="flex items-center justify-between gap-2 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs"
                        >
                          <div className="min-w-0">
                            <p className="font-bold truncate">{ex.title}</p>
                            <p className="text-[11px] text-slate-500">
                              {ex.courseName} · {ex.questionCount} سؤال · {ex.durationMinutes} د
                            </p>
                          </div>
                          <button
                            type="button"
                            onClick={() => void handleDeleteSyncedExam(ex.id)}
                            className="rounded-lg p-1.5 text-rose-600 hover:bg-rose-50 dark:hover:bg-rose-950/40 shrink-0"
                            title="إزالة من الرابط العام"
                          >
                            <Trash2 className="w-4 h-4" />
                          </button>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {tab === 'students' && (
            <div className="space-y-3">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  كشف خاص بك فقط كمعلم — يحتوي على أرقام الهواتف الكاملة والترتيب والمستويات.
                </p>
                <button
                  type="button"
                  disabled={students.length === 0}
                  onClick={() => downloadStudentsCsv(students)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-[#F5DC8B] px-3.5 py-2 text-xs font-bold disabled:opacity-50"
                >
                  <Download className="w-4 h-4" />
                  <span>تصدير Excel (CSV)</span>
                </button>
              </div>
              {students.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  لا يوجد طلاب مسجّلون عبر الرابط العام بعد. انسخ الرابط وشاركه مع دفعتك!
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs text-right border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/70">
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 px-2.5 font-bold text-center">الترتيب</th>
                        <th className="py-2.5 px-2.5 font-bold">الاسم</th>
                        <th className="py-2.5 px-2.5 font-bold">الهاتف</th>
                        <th className="py-2.5 px-2.5 font-bold">المسار / التخصص</th>
                        <th className="py-2.5 px-2.5 font-bold text-center">الامتحانات</th>
                        <th className="py-2.5 px-2.5 font-bold text-center">المتوسط</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {students.map((s) => (
                        <tr key={s.phone} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                          <td className="py-2.5 px-2.5 text-center font-extrabold text-[#9A721C] dark:text-[#D4AF37]">
                            {s.rank ? `#${s.rank}` : '—'}
                          </td>
                          <td className="py-2.5 px-2.5 font-bold whitespace-nowrap">{s.fullName}</td>
                          <td dir="ltr" className="py-2.5 px-2.5 font-mono text-right whitespace-nowrap">
                            {s.phone}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                            {s.departmentName} · {s.trackName.split('—')[0].trim()}
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-bold">
                            {s.uniqueExamsSolved} ({s.totalAttemptsCount} محاولة)
                          </td>
                          <td className="py-2.5 px-2.5 text-center font-extrabold whitespace-nowrap">
                            {s.uniqueExamsSolved > 0 ? `${s.averagePct}% · ${s.levelLabel}` : 'لم يبدأ'}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}

          {tab === 'attempts' && (
            <div className="space-y-3">
              {attempts.length === 0 ? (
                <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
                  لا توجد محاولات مسلّمة بعد.
                </div>
              ) : (
                <div className="overflow-x-auto rounded-2xl border border-slate-200 dark:border-slate-800">
                  <table className="w-full text-xs text-right border-collapse">
                    <thead className="bg-slate-50 dark:bg-slate-900/70">
                      <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300">
                        <th className="py-2.5 px-2.5 font-bold">الطالب</th>
                        <th className="py-2.5 px-2.5 font-bold">الامتحان</th>
                        <th className="py-2.5 px-2.5 font-bold text-center">الدرجة</th>
                        <th className="py-2.5 px-2.5 font-bold">الوقت</th>
                      </tr>
                    </thead>
                    <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                      {attempts.map((a) => (
                        <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                          <td className="py-2.5 px-2.5 font-bold whitespace-nowrap">
                            {a.studentName}{' '}
                            <span className="text-[10px] font-normal text-slate-500">
                              ({a.departmentName})
                            </span>
                          </td>
                          <td className="py-2.5 px-2.5 min-w-[200px]">{a.examTitle}</td>
                          <td className="py-2.5 px-2.5 text-center font-extrabold whitespace-nowrap">
                            {a.scorePct}% ({a.correctCount}/{a.totalQuestions}) · {a.levelLabel}
                          </td>
                          <td className="py-2.5 px-2.5 text-slate-500 whitespace-nowrap">
                            {a.submittedAt.slice(0, 16).replace('T', ' ')}
                          </td>
                        </tr>
                      ))}
                    </tbody>
                  </table>
                </div>
              )}
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
