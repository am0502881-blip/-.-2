import React, { useMemo } from 'react';
import { AlertTriangle, Copy, Printer, X } from 'lucide-react';
import type { Exam, ExamAttempt } from '../types';

interface ExamCommonMistakesModalProps {
  open: boolean;
  onClose: () => void;
  exam: Exam | null;
  attempts: ExamAttempt[];
  notify?: (type: 'success' | 'error' | 'info', msg: string) => void;
}

export const ExamCommonMistakesModal: React.FC<ExamCommonMistakesModalProps> = ({
  open,
  onClose,
  exam,
  attempts,
  notify,
}) => {
  const traps = useMemo(() => {
    if (!exam) return [];
    const examAttempts = attempts.filter((a) => a.examId === exam.id && Array.isArray(a.questionBreakdown));
    const stats = new Map<
      string,
      { prompt: string; correctAnswer: string; explanation: string; wrong: number; total: number }
    >();

    examAttempts.forEach((att) => {
      (att.questionBreakdown || []).forEach((b) => {
        const key = b.questionId;
        const prev = stats.get(key) || {
          prompt: b.prompt || 'سؤال من الامتحان',
          correctAnswer: b.correctAnswer || '',
          explanation: b.explanation || '',
          wrong: 0,
          total: 0,
        };
        prev.total += 1;
        if (b.isCorrect === false || b.earnedPoints < b.maxPoints) {
          prev.wrong += 1;
        }
        stats.set(key, prev);
      });
    });

    return Array.from(stats.values())
      .filter((s) => s.total > 0 && s.wrong > 0)
      .map((s) => ({ ...s, errorRate: Math.round((s.wrong / s.total) * 100) }))
      .sort((a, b) => b.errorRate - a.errorRate || b.wrong - a.wrong)
      .slice(0, 5);
  }, [exam, attempts]);

  if (!open || !exam) return null;

  const buildTextSummary = () => {
    const lines = [
      `أهم التريكات والأخطاء الشائعة — ${exam.title}`,
      ...traps.map(
        (t, idx) =>
          `${idx + 1}) ${t.prompt} (نسبة الخطأ: ${t.errorRate}%)\n   الإجابة الصحيحة: ${t.correctAnswer || '—'}${t.explanation ? `\n   توضيح: ${t.explanation}` : ''}`
      ),
    ];
    return lines.join('\n\n');
  };

  return (
    <div
      className="fixed inset-0 z-50 bg-slate-950/80 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto"
      onClick={onClose}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden my-6"
      >
        <div className="bg-[#0A192F] text-white px-5 py-4 flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-2.5">
            <AlertTriangle className="w-5 h-5 text-[#D4AF37]" />
            <div>
              <h3 className="text-base font-display font-bold text-[#FDE68A]">
                كشف التريكات والأخطاء الشائعة — {exam.title}
              </h3>
              <p className="text-[11px] text-slate-300">
                أكثر الأسئلة التي أخطأ فيها الطلاب لعرضها في أول 5 دقائق من الحصة القادمة
              </p>
            </div>
          </div>
          <div className="flex items-center gap-2 no-print">
            {traps.length > 0 && (
              <>
                <button
                  type="button"
                  onClick={async () => {
                    try {
                      await navigator.clipboard.writeText(buildTextSummary());
                      notify?.('success', 'تم نسخ ملخص التريكات — جاهز للصق في واتساب!');
                    } catch {
                      notify?.('info', 'تعذر النسخ التلقائي.');
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl bg-emerald-600 text-white px-3 py-1.5 text-xs font-bold whitespace-nowrap"
                >
                  <Copy className="w-3.5 h-3.5" />
                  <span>نسخ للواتساب</span>
                </button>
                <button
                  type="button"
                  onClick={() => window.print()}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-xs font-black whitespace-nowrap"
                >
                  <Printer className="w-3.5 h-3.5" />
                  <span>طباعة</span>
                </button>
              </>
            )}
            <button
              type="button"
              onClick={onClose}
              className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
        </div>

        <div className="p-5 sm:p-6 space-y-3 max-h-[75vh] overflow-y-auto">
          {traps.length === 0 ? (
            <div className="p-8 text-center rounded-xl border border-dashed border-slate-200 dark:border-slate-800 text-xs font-bold text-slate-500">
              لا توجد أخطاء شائعة مسجلة لهذا الامتحان بعد — أو أن جميع الطلاب أجابوا بدقة!
            </div>
          ) : (
            traps.map((t, idx) => (
              <div
                key={idx}
                className="rounded-xl border border-amber-200 dark:border-amber-900/50 bg-amber-50/40 dark:bg-amber-950/15 p-4 space-y-2"
              >
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <span className="text-xs font-black text-[#0A192F] dark:text-[#FDE68A] tabular-nums">
                    تريكة #{idx + 1}
                  </span>
                  <span className="text-xs font-black text-rose-600 dark:text-rose-400 tabular-nums">
                    نسبة الخطأ: {t.errorRate}% ({t.wrong} من {t.total} طالب)
                  </span>
                </div>
                <p className="text-sm font-bold text-[#0A192F] dark:text-white leading-relaxed">{t.prompt}</p>
                {t.correctAnswer && (
                  <p className="text-xs font-bold text-emerald-700 dark:text-emerald-300">
                    الإجابة النموذجية: {t.correctAnswer}
                  </p>
                )}
                {t.explanation && (
                  <p className="text-xs text-slate-600 dark:text-slate-300">{t.explanation}</p>
                )}
              </div>
            ))
          )}
        </div>
      </div>
    </div>
  );
};
