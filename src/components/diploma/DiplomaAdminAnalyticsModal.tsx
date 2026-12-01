import React, { useMemo } from 'react';
import { Award, BarChart3, Clock, Printer, Users, X } from 'lucide-react';
import type { DiplomaAttempt, DiplomaExam } from '../../types';

interface DiplomaAdminAnalyticsModalProps {
  exam: DiplomaExam | null;
  attempts: DiplomaAttempt[];
  onClose: () => void;
  onPrintCertificate: (attempt: DiplomaAttempt) => void;
}

export const DiplomaAdminAnalyticsModal: React.FC<DiplomaAdminAnalyticsModalProps> = ({
  exam,
  attempts,
  onClose,
  onPrintCertificate,
}) => {
  const examAttempts = useMemo(() => {
    if (!exam) return [];
    return attempts
      .filter((a) => a.examId === exam.id)
      .sort((a, b) => b.scorePct - a.scorePct || a.durationUsedSeconds - b.durationUsedSeconds);
  }, [exam, attempts]);

  const stats = useMemo(() => {
    if (examAttempts.length === 0) {
      return { avgPct: 0, maxPct: 0, avgSecPerQ: 0 };
    }
    const avgPct = Math.round(
      examAttempts.reduce((s, a) => s + (a.scorePct || 0), 0) / examAttempts.length
    );
    const maxPct = Math.max(...examAttempts.map((a) => a.scorePct || 0));
    const avgSecPerQ = Math.round(
      examAttempts.reduce(
        (s, a) =>
          s +
          (a.averageSecondsPerQuestion ??
            (a.totalQuestions > 0 ? a.durationUsedSeconds / a.totalQuestions : 0)),
        0
      ) / examAttempts.length
    );
    return { avgPct, maxPct, avgSecPerQ };
  }, [examAttempts]);

  const hardestQuestions = useMemo(() => {
    const map = new Map<
      string,
      { prompt: string; wrong: number; total: number; correctAnswer: string }
    >();
    for (const att of examAttempts) {
      for (const item of att.breakdown || []) {
        const key = item.questionId || item.prompt;
        const cur = map.get(key) || {
          prompt: item.prompt,
          wrong: 0,
          total: 0,
          correctAnswer: item.correctAnswer,
        };
        cur.total += 1;
        if (!item.isCorrect) cur.wrong += 1;
        map.set(key, cur);
      }
    }
    return Array.from(map.values())
      .map((q) => ({
        ...q,
        wrongPct: q.total > 0 ? Math.round((q.wrong / q.total) * 100) : 0,
      }))
      .filter((q) => q.wrong > 0)
      .sort((a, b) => b.wrongPct - a.wrongPct)
      .slice(0, 8);
  }, [examAttempts]);

  if (!exam) return null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-slate-950/65 backdrop-blur-sm flex items-center justify-center p-3 sm:p-5 overflow-y-auto"
    >
      <div className="w-full max-w-4xl rounded-2xl border border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-5 shadow-2xl max-h-[90vh] overflow-y-auto">
        <div className="flex items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
          <div>
            <p className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
              تحليل نتائج وإحصائيات القسم · {exam.departmentName || 'التربوي'}
            </p>
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              {exam.title}
            </h2>
          </div>
          <button
            type="button"
            onClick={onClose}
            className="p-1.5 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-slate-900 dark:hover:text-white"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        {/* Summary KPIs */}
        <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <Users className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>عدد المشاركين</span>
            </p>
            <p className="text-xl font-bold tabular-nums mt-1">{examAttempts.length}</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <BarChart3 className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>متوسط الدرجة</span>
            </p>
            <p className="text-xl font-bold tabular-nums mt-1 text-emerald-700 dark:text-emerald-400">
              {stats.avgPct}%
            </p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <Award className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>أعلى نتيجة</span>
            </p>
            <p className="text-xl font-bold tabular-nums mt-1">{stats.maxPct}%</p>
          </div>
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
            <p className="text-slate-500 flex items-center gap-1">
              <Clock className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>متوسط الزمن / سؤال</span>
            </p>
            <p className="text-xl font-bold tabular-nums mt-1">{stats.avgSecPerQ} ث</p>
          </div>
        </div>

        {/* Most Missed Questions */}
        {hardestQuestions.length > 0 && (
          <div className="space-y-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
              أكثر الأسئلة التي أخطأ فيها الطلاب (تحتاج إعادة شرح)
            </h3>
            <div className="space-y-2">
              {hardestQuestions.map((hq, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/15 p-3 text-xs space-y-1"
                >
                  <div className="flex items-center justify-between gap-2">
                    <p className="font-bold text-slate-900 dark:text-white">{hq.prompt}</p>
                    <span className="font-mono font-bold text-red-700 dark:text-red-300 shrink-0 tabular-nums">
                      خطأ {hq.wrongPct}% ({hq.wrong}/{hq.total})
                    </span>
                  </div>
                  <p className="text-emerald-700 dark:text-emerald-400">
                    الصواب: {hq.correctAnswer}
                  </p>
                </div>
              ))}
            </div>
          </div>
        )}

        {/* Students Attempts Table */}
        <div className="space-y-2">
          <h3 className="text-sm font-bold text-slate-900 dark:text-white">
            ترتيب ونتائج طلاب القسم ({examAttempts.length})
          </h3>
          {examAttempts.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              لم يقم أي طالب بحل هذا الامتحان حتى الآن.
            </p>
          ) : (
            <div className="overflow-x-auto rounded-xl border border-slate-200 dark:border-slate-800">
              <table className="w-full text-right text-xs">
                <thead className="bg-slate-50 dark:bg-slate-900/60 border-b border-slate-200 dark:border-slate-800">
                  <tr>
                    <th className="py-2.5 px-3">الطالب</th>
                    <th className="py-2.5 px-3">الدرجة</th>
                    <th className="py-2.5 px-3">النسبة</th>
                    <th className="py-2.5 px-3">سرعة الحل</th>
                    <th className="py-2.5 px-3">التركيز والنقاط</th>
                    <th className="py-2.5 px-3 text-left">إجراء</th>
                  </tr>
                </thead>
                <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                  {examAttempts.map((att) => (
                    <tr key={att.id}>
                      <td className="py-2.5 px-3 font-bold text-slate-900 dark:text-white">
                        {att.ownerName || 'طالب القسم'}
                      </td>
                      <td className="py-2.5 px-3 tabular-nums">
                        {att.correctCount} / {att.totalQuestions}
                      </td>
                      <td className="py-2.5 px-3 font-bold tabular-nums text-emerald-700 dark:text-emerald-400">
                        {att.scorePct}%
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-slate-500">
                        {Math.round(
                          att.averageSecondsPerQuestion ??
                            (att.totalQuestions > 0 ? att.durationUsedSeconds / att.totalQuestions : 0)
                        )}{' '}
                        ث / سؤال
                      </td>
                      <td className="py-2.5 px-3 tabular-nums text-[11px]">
                        <span
                          className={
                            (att.tabSwitchCount || 0) > 0
                              ? 'font-bold text-amber-700 dark:text-amber-300'
                              : 'text-slate-500'
                          }
                        >
                          خروج نافذة: {att.tabSwitchCount || 0}
                        </span>
                        {att.speedBonusPoints ? (
                          <span className="block font-bold text-[#9A721C] dark:text-[#D4AF37]">
                            +{att.speedBonusPoints} مكافأة دقة وسرعة
                          </span>
                        ) : null}
                      </td>
                      <td className="py-2.5 px-3 text-left">
                        {att.scorePct >= 60 && (
                          <button
                            type="button"
                            onClick={() => onPrintCertificate(att)}
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37] px-2.5 py-1 font-bold"
                          >
                            <Printer className="w-3 h-3" />
                            <span>شهادة تقدير</span>
                          </button>
                        )}
                      </td>
                    </tr>
                  ))}
                </tbody>
              </table>
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
