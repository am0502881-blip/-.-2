import React, { useMemo, useState } from 'react';
import {
  AlertCircle,
  BellRing,
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Copy,
  FileText,
  Loader2,
  Printer,
  Sparkles,
} from 'lucide-react';
import { copyTextSafely, formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import { getAuthHeader } from '../lib/firebase';

export interface SmartStudyProgressAndReportCardProps {
  mode: 'student' | 'parent' | 'diploma';
  learnerName: string;
  stageOrTrackLabel: string;
  studentId?: string;
  postersCount: number;
  studiedPostersCount: number;
  pendingPosters: Array<{ id: string; title: string; subject: string }>;
  pendingExams: Array<{ id: string; title: string; subject: string }>;
  completedExamsCount: number;
  examAveragePct: number;
  attendanceSummaryText?: string;
  weakTopics?: string[];
  strongTopics?: string[];
  onJumpToPosters?: () => void;
  onJumpToExams?: () => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const SmartStudyProgressAndReportCard: React.FC<
  SmartStudyProgressAndReportCardProps
> = ({
  mode,
  learnerName,
  stageOrTrackLabel,
  studentId,
  postersCount,
  studiedPostersCount,
  pendingPosters,
  pendingExams,
  completedExamsCount,
  examAveragePct,
  attendanceSummaryText,
  weakTopics = [],
  strongTopics = [],
  onJumpToPosters,
  onJumpToExams,
  notify,
}) => {
  const [aiPolishedReport, setAiPolishedReport] = useState<string>('');
  const [polishing, setPolishing] = useState(false);

  const totalChecklistUnits =
    postersCount + completedExamsCount + pendingExams.length;
  const doneChecklistUnits = studiedPostersCount + completedExamsCount;
  const completionPct =
    totalChecklistUnits > 0
      ? Math.min(100, Math.round((doneChecklistUnits / totalChecklistUnits) * 100))
      : 0;

  const deterministicWeeklyReport = useMemo(() => {
    const today = new Date().toISOString().slice(0, 10);
    const titleHeader =
      mode === 'diploma'
        ? `تقرير المتابعة الأسبوعي (الدبلومة التربوية) — ${today}`
        : `تقرير المتابعة الأسبوعي لولي الأمر — منصة الأستاذ MR. Ahmed Aboo (${today})`;
    const strengthsLine =
      strongTopics.length > 0
        ? strongTopics.slice(0, 3).join('، ')
        : examAveragePct >= 75
        ? 'انتظام جيد وتفوق في الامتحانات المكتملة'
        : 'التزام مستمر بالمذاكرة';
    const focusLine =
      weakTopics.length > 0
        ? weakTopics.slice(0, 3).join('، ')
        : pendingExams.length > 0
        ? `استكمال الامتحانات المتبقية (${pendingExams.length})`
        : pendingPosters.length > 0
        ? `مراجعة البوسترات الجديدة (${pendingPosters.length})`
        : 'الاستعداد للتقييم الأسبوعي القادم';

    return [
      titleHeader,
      `• الاسم: ${learnerName} (${stageOrTrackLabel})`,
      `• متوسط الدرجات في الامتحانات: ${examAveragePct}% (أُنجز ${completedExamsCount} امتحان)`,
      `• البوسترات والملخصات المصوّرة: تمت مذاكرة ${studiedPostersCount} من ${postersCount}`,
      attendanceSummaryText ? `• الانتظام والحضور: ${attendanceSummaryText}` : null,
      `• نقاط القوة: ${strengthsLine}`,
      `• أولويات الأسبوع القادم: ${focusLine}`,
    ]
      .filter(Boolean)
      .join('\n');
  }, [
    mode,
    learnerName,
    stageOrTrackLabel,
    examAveragePct,
    completedExamsCount,
    studiedPostersCount,
    postersCount,
    attendanceSummaryText,
    strongTopics,
    weakTopics,
    pendingExams.length,
    pendingPosters.length,
  ]);

  const handlePolishWithAi = async () => {
    setPolishing(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/student-report-draft', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          studentId,
          studentName: learnerName,
          grade: stageOrTrackLabel,
          attendanceStats:
            attendanceSummaryText ||
            `تمت مذاكرة ${studiedPostersCount}/${postersCount} بوستر و ${completedExamsCount} امتحان`,
          examSummary: `متوسط الدرجات ${examAveragePct}% · عدد الامتحانات المنجزة ${completedExamsCount}`,
          notes:
            weakTopics.length > 0
              ? `موضوعات تحتاج مراجعة إضافية: ${weakTopics.slice(0, 4).join('، ')}`
              : 'الأداء مستقر ومتصاعد',
          audienceLabel:
            mode === 'diploma'
              ? 'متدرب الدبلومة التربوية'
              : 'ولي أمر الطالب',
        }),
      });
      const data = await safeParseJsonResponse<{ report?: string; error?: string }>(resp);
      if (!resp.ok || !data.report) {
        notify?.('error', formatUserError(data.error, 'تعذر صياغة التقرير الأسبوعي الآن.'));
        return;
      }
      setAiPolishedReport(data.report);
      notify?.('success', 'تم تجهيز التقرير الأسبوعي بالذكاء الاصطناعي!');
    } catch {
      notify?.('error', 'تعذر الاتصال بالخادم لصياغة التقرير.');
    } finally {
      setPolishing(false);
    }
  };

  const activeReportText = aiPolishedReport || deterministicWeeklyReport;

  return (
    <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 no-print">
      {/* Left: Daily Progress Tracker & Alerts ("المتبقي لك اليوم") */}
      <div className="lg:col-span-6 rounded-2xl border border-[#C89B3C]/45 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-2">
          <div>
            <h3 className="text-sm sm:text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
              <BellRing className="w-4 h-4 text-[#C89B3C]" />
              <span>مساعد متابعة التقدم والتنبيهات اليومية</span>
            </h3>
            <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
              إنجاز البوسترات والامتحانات المقررة + تنبيهات المتبقي لك اليوم
            </p>
          </div>
          <span className="text-xs font-extrabold text-[#0A192F] dark:text-[#FDE68A] tabular-nums">
            إنجازك: {completionPct}%
          </span>
        </div>

        <div className="h-2.5 w-full rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
          <div
            className="h-full bg-gradient-to-l from-emerald-500 to-[#C89B3C] transition-all duration-300"
            style={{ width: `${completionPct}%` }}
          />
        </div>

        <div className="grid grid-cols-2 gap-2.5 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3">
            <span className="text-slate-500 block">البوسترات المصوّرة</span>
            <strong className="text-base font-display tabular-nums text-slate-900 dark:text-white">
              {studiedPostersCount} / {postersCount}
            </strong>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3">
            <span className="text-slate-500 block">الامتحانات المتبقية</span>
            <strong className="text-base font-display tabular-nums text-amber-600">
              {pendingExams.length}
            </strong>
          </div>
        </div>

        {/* Actionable Pending Alerts */}
        <div className="space-y-2 text-xs">
          <p className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
            <ClipboardCheck className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>المتبقي لك اليوم:</span>
          </p>

          {pendingExams.length === 0 && pendingPosters.length === 0 ? (
            <div className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/50 dark:bg-emerald-950/20 p-3 flex items-center gap-2 text-emerald-700 dark:text-emerald-300 font-bold">
              <CheckCircle2 className="w-4 h-4 shrink-0" />
              <span>أحسنت! أتممت كل البوسترات والامتحانات المطلوبة حتى الآن.</span>
            </div>
          ) : (
            <div className="space-y-2">
              {pendingExams.slice(0, 2).map((ex) => (
                <div
                  key={ex.id}
                  className="rounded-xl border border-amber-300/80 dark:border-amber-800 bg-amber-50/40 dark:bg-amber-950/20 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <AlertCircle className="w-3.5 h-3.5 text-amber-600 shrink-0" />
                    <span className="truncate font-semibold">
                      امتحان متاح: {ex.title} ({ex.subject})
                    </span>
                  </span>
                  {onJumpToExams && (
                    <button
                      type="button"
                      onClick={onJumpToExams}
                      className="rounded-lg bg-[#0A192F] text-[#FDE68A] px-2.5 py-1 text-[11px] font-bold shrink-0"
                    >
                      ابدأ الآن
                    </button>
                  )}
                </div>
              ))}
              {pendingPosters.slice(0, 2).map((p) => (
                <div
                  key={p.id}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/40 px-3 py-2 flex items-center justify-between gap-2"
                >
                  <span className="flex items-center gap-2 min-w-0">
                    <BookOpen className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                    <span className="truncate font-semibold">
                      بوستر لم تراجعه بعد: {p.title}
                    </span>
                  </span>
                  {onJumpToPosters && (
                    <button
                      type="button"
                      onClick={onJumpToPosters}
                      className="rounded-lg border border-[#C89B3C] text-[#0A192F] dark:text-[#FDE68A] px-2.5 py-1 text-[11px] font-bold shrink-0"
                    >
                      مراجعة الآن
                    </button>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      </div>

      {/* Right: Weekly Follow-Up Report (Parent / Student / Diploma) */}
      <div className="lg:col-span-6 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-3">
        <div className="space-y-2.5">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm sm:text-base font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                <FileText className="w-4 h-4 text-[#C89B3C]" />
                <span>
                  {mode === 'parent'
                    ? 'التقرير الأسبوعي الجاهز لولي الأمر'
                    : mode === 'diploma'
                    ? 'ملخص الإنجاز الأسبوعي للدبلومة التربوية'
                    : 'بطاقة ملخصك الأسبوعي الجاهزة للمشاركة'}
                </span>
              </h3>
              <p className="text-[11px] text-slate-500 dark:text-slate-400">
                تقرير منسّق بالدرجات والحضور وخطة الأسبوع القادم جاهز للنسخ أو الطباعة
              </p>
            </div>

            <button
              type="button"
              disabled={polishing}
              onClick={() => void handlePolishWithAi()}
              className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-[#FDE68A] border border-[#C89B3C]/60 px-3 py-1.5 text-[11px] font-bold disabled:opacity-50"
            >
              {polishing ? (
                <Loader2 className="w-3.5 h-3.5 animate-spin" />
              ) : (
                <Sparkles className="w-3.5 h-3.5" />
              )}
              <span>{polishing ? 'جاري التجهيز...' : 'توليد تقرير بالذكاء الاصطناعي'}</span>
            </button>
          </div>

          <pre className="whitespace-pre-wrap font-sans text-xs leading-relaxed rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 text-slate-800 dark:text-slate-200 max-h-52 overflow-y-auto">
            {activeReportText}
          </pre>
        </div>

        <div className="flex flex-wrap items-center justify-end gap-2 text-xs">
          <button
            type="button"
            onClick={async () => {
              const ok = await copyTextSafely(activeReportText);
              notify?.(
                ok ? 'success' : 'error',
                ok ? 'تم نسخ التقرير الأسبوعي بنجاح!' : 'تعذر نسخ النص.'
              );
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 font-extrabold"
          >
            <Copy className="w-3.5 h-3.5" />
            <span>نسخ التقرير للمشاركة</span>
          </button>
          <button
            type="button"
            onClick={() => window.print()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-bold"
          >
            <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>طباعة</span>
          </button>
        </div>
      </div>
    </div>
  );
};
