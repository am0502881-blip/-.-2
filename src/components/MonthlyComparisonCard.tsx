import React, { useMemo } from 'react';
import { ArrowDownRight, ArrowUpRight, Calendar, FileCheck2, Minus, TrendingUp } from 'lucide-react';
import type { AttendanceRecord, ExamAttempt } from '../types';

interface MonthlyComparisonCardProps {
  studentName?: string;
  attempts: ExamAttempt[];
  attendance: AttendanceRecord[];
  compact?: boolean;
}

function getMonthKeyOffset(monthsBack: number): string {
  const d = new Date();
  d.setDate(1);
  d.setMonth(d.getMonth() - monthsBack);
  const y = d.getFullYear();
  const m = String(d.getMonth() + 1).padStart(2, '0');
  return `${y}-${m}`;
}

function formatArabicMonthLabel(monthKey: string): string {
  const [y, m] = monthKey.split('-').map(Number);
  if (!y || !m) return monthKey;
  try {
    return new Date(y, m - 1, 1).toLocaleDateString('ar-EG', { month: 'long', year: 'numeric' });
  } catch {
    return monthKey;
  }
}

export const MonthlyComparisonCard: React.FC<MonthlyComparisonCardProps> = ({
  studentName,
  attempts,
  attendance,
  compact = false,
}) => {
  const currentMonth = useMemo(() => getMonthKeyOffset(0), []);
  const previousMonth = useMemo(() => getMonthKeyOffset(1), []);

  const stats = useMemo(() => {
    const calcForMonth = (monthKey: string) => {
      const mAttempts = attempts.filter((a) => {
        if (a.status === 'in_progress' || !a.maxScore) return false;
        const dt = (a.submittedAt || a.startedAt || '').slice(0, 7);
        return dt === monthKey;
      });
      const avgPct =
        mAttempts.length > 0
          ? Math.round(
              mAttempts.reduce(
                (acc, a) => acc + ((a.totalScore ?? a.objectiveScore ?? 0) / Math.max(1, a.maxScore || 1)) * 100,
                0
              ) / mAttempts.length
            )
          : null;

      const mAttendance = attendance.filter((r) => (r.date || '').slice(0, 7) === monthKey);
      const presentCnt = mAttendance.filter((r) => r.status === 'present' || r.status === 'late').length;
      const attPct = mAttendance.length > 0 ? Math.round((presentCnt / mAttendance.length) * 100) : null;

      return {
        examsCount: mAttempts.length,
        avgPct,
        sessionsCount: mAttendance.length,
        attPct,
      };
    };

    const cur = calcForMonth(currentMonth);
    const prev = calcForMonth(previousMonth);

    const examDelta = cur.avgPct !== null && prev.avgPct !== null ? cur.avgPct - prev.avgPct : null;
    const attDelta = cur.attPct !== null && prev.attPct !== null ? cur.attPct - prev.attPct : null;

    return { cur, prev, examDelta, attDelta };
  }, [attempts, attendance, currentMonth, previousMonth]);

  const renderDeltaBadge = (delta: number | null, suffix = '%') => {
    if (delta === null) {
      return <span className="text-[11px] text-slate-400">بيانات الشهر السابق غير مكتملة</span>;
    }
    if (delta > 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-emerald-600 dark:text-emerald-400 tabular-nums">
          <ArrowUpRight className="w-3.5 h-3.5" />
          <span>+{delta}{suffix} تحسّن عن الشهر السابق</span>
        </span>
      );
    }
    if (delta < 0) {
      return (
        <span className="inline-flex items-center gap-0.5 text-xs font-bold text-rose-600 dark:text-rose-400 tabular-nums">
          <ArrowDownRight className="w-3.5 h-3.5" />
          <span>{delta}{suffix} تراجع عن الشهر السابق</span>
        </span>
      );
    }
    return (
      <span className="inline-flex items-center gap-0.5 text-xs font-bold text-slate-500 tabular-nums">
        <Minus className="w-3.5 h-3.5" />
        <span>مستوى ثابت مقارنة بالشهر السابق</span>
      </span>
    );
  };

  return (
    <div className={`rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] ${compact ? 'p-4' : 'p-5'} space-y-4`}>
      <div className="flex flex-wrap items-center justify-between gap-2">
        <div>
          <h4 className="text-sm font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
            <TrendingUp className="w-4 h-4 text-[#C89B3C]" />
            <span>
              تقرير المقارنة الشهرية {studentName ? `— ${studentName}` : ''}
            </span>
          </h4>
          <p className="text-[11px] text-slate-500 mt-0.5">
            {formatArabicMonthLabel(currentMonth)} مقارنةً بـ {formatArabicMonthLabel(previousMonth)}
          </p>
        </div>
      </div>

      <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
        {/* Exam Average Comparison */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <FileCheck2 className="w-4 h-4 text-[#C89B3C]" />
              <span>متوسط درجات الامتحانات</span>
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              ({stats.cur.examsCount} امتحانات هذا الشهر)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="rounded-lg bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-800 p-2.5">
              <span className="block text-[10px] text-slate-400">الشهر الحالي</span>
              <strong className="text-lg font-display text-[#0A192F] dark:text-[#D4AF37]">
                {stats.cur.avgPct !== null ? `${stats.cur.avgPct}%` : '—'}
              </strong>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-800 p-2.5">
              <span className="block text-[10px] text-slate-400">الشهر السابق ({stats.prev.examsCount})</span>
              <strong className="text-lg font-display text-slate-600 dark:text-slate-300">
                {stats.prev.avgPct !== null ? `${stats.prev.avgPct}%` : '—'}
              </strong>
            </div>
          </div>

          <div>{renderDeltaBadge(stats.examDelta)}</div>
        </div>

        {/* Attendance Rate Comparison */}
        <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2">
          <div className="flex items-center justify-between">
            <span className="font-bold text-slate-700 dark:text-slate-200 flex items-center gap-1.5">
              <Calendar className="w-4 h-4 text-[#C89B3C]" />
              <span>نسبة الحضور والالتزام</span>
            </span>
            <span className="text-[11px] text-slate-400 tabular-nums">
              ({stats.cur.sessionsCount} حصص مسجلة)
            </span>
          </div>

          <div className="grid grid-cols-2 gap-2 tabular-nums">
            <div className="rounded-lg bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-800 p-2.5">
              <span className="block text-[10px] text-slate-400">الشهر الحالي</span>
              <strong className="text-lg font-display text-emerald-600 dark:text-emerald-400">
                {stats.cur.attPct !== null ? `${stats.cur.attPct}%` : '—'}
              </strong>
            </div>
            <div className="rounded-lg bg-white dark:bg-[#0A192F] border border-slate-200 dark:border-slate-800 p-2.5">
              <span className="block text-[10px] text-slate-400">الشهر السابق ({stats.prev.sessionsCount})</span>
              <strong className="text-lg font-display text-slate-600 dark:text-slate-300">
                {stats.prev.attPct !== null ? `${stats.prev.attPct}%` : '—'}
              </strong>
            </div>
          </div>

          <div>{renderDeltaBadge(stats.attDelta)}</div>
        </div>
      </div>
    </div>
  );
};
