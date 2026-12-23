import React, { useMemo, useState } from 'react';
import { Award, ChevronLeft, Eye, Presentation, Sparkles, X } from 'lucide-react';
import type { ExamAttempt, QuestionBankItem, Student } from '../types';

interface ClassOpeningModalProps {
  open: boolean;
  onClose: () => void;
  defaultLessonTitle?: string;
  questionBank: QuestionBankItem[];
  attempts: ExamAttempt[];
  students: Student[];
  teacherName?: string;
}

export const ClassOpeningModal: React.FC<ClassOpeningModalProps> = ({
  open,
  onClose,
  defaultLessonTitle = 'درس اليوم — مرحباً بكم في الحصة!',
  questionBank,
  attempts,
  students,
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
}) => {
  const [lessonTitle, setLessonTitle] = useState(defaultLessonTitle);
  const [qIdx, setQIdx] = useState(0);
  const [showAns, setShowAns] = useState(false);

  const warmups = useMemo(
    () =>
      questionBank
        .filter((q) => Boolean(q.prompt))
        .slice(0, 20),
    [questionBank]
  );

  const topLeaders = useMemo(() => {
    const stuMap = new Map(students.map((s) => [s.id, s.fullName]));
    const latestGraded = attempts
      .filter((a) => a.maxScore && a.maxScore > 0)
      .sort((a, b) => (b.submittedAt || b.startedAt).localeCompare(a.submittedAt || a.startedAt))
      .slice(0, 40);
    const bestByStudent = new Map<string, { name: string; pct: number }>();
    latestGraded.forEach((a) => {
      const pct = Math.round(((a.totalScore ?? 0) / (a.maxScore || 1)) * 100);
      const prev = bestByStudent.get(a.studentId);
      if (!prev || pct > prev.pct) {
        bestByStudent.set(a.studentId, { name: a.studentName || stuMap.get(a.studentId) || 'طالب متميز', pct });
      }
    });
    return Array.from(bestByStudent.values())
      .sort((a, b) => b.pct - a.pct)
      .slice(0, 3);
  }, [attempts, students]);

  if (!open) return null;

  const q = warmups[qIdx % Math.max(1, warmups.length)] || null;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 bg-gradient-to-br from-[#061224] via-[#0A192F] to-[#122645] text-white flex flex-col justify-between p-6 sm:p-10 overflow-y-auto"
    >
      {/* Top Bar */}
      <div className="flex flex-wrap items-center justify-between gap-4">
        <div className="flex items-center gap-3">
          <div className="w-11 h-11 rounded-2xl bg-[#D4AF37]/20 border border-[#D4AF37]/40 text-[#FDE68A] flex items-center justify-center">
            <Presentation className="w-6 h-6" />
          </div>
          <div>
            <div className="text-xs font-bold text-[#FDE68A] tracking-wide">{teacherName}</div>
            <div className="text-[11px] text-slate-300 tabular-nums">
              {new Date().toLocaleDateString('ar-EG', { weekday: 'long', year: 'numeric', month: 'long', day: 'numeric' })}
            </div>
          </div>
        </div>
        <button
          type="button"
          onClick={onClose}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/10 hover:bg-white/20 px-4 py-2 text-xs font-bold"
        >
          <X className="w-4 h-4" />
          <span>إغلاق شاشة العرض</span>
        </button>
      </div>

      {/* Center Stage */}
      <div className="max-w-5xl w-full mx-auto my-8 space-y-8 text-center">
        <div className="space-y-2">
          <span className="text-xs font-black text-[#D4AF37] inline-flex items-center gap-1.5">
            <Sparkles className="w-4 h-4" /> افتتاحية الحصة
          </span>
          <input
            type="text"
            value={lessonTitle}
            onChange={(e) => setLessonTitle(e.target.value)}
            className="w-full bg-transparent text-center text-3xl sm:text-5xl font-black text-white outline-none border-b border-transparent focus:border-[#D4AF37]/50 pb-2"
          />
        </div>

        {/* Warm-up Question */}
        {q && (
          <div className="rounded-3xl border border-[#D4AF37]/40 bg-white/10 backdrop-blur p-6 sm:p-8 space-y-4 text-right">
            <div className="flex flex-wrap items-center justify-between gap-2 text-xs font-black text-[#FDE68A]">
              <span>سؤال تسخين لبداية الحصة</span>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={() => setShowAns((v) => !v)}
                  className="inline-flex items-center gap-1 rounded-xl bg-[#D4AF37] text-[#0A192F] px-3 py-1.5 text-xs font-black"
                >
                  <Eye className="w-3.5 h-3.5" />
                  <span>{showAns ? 'إخفاء الإجابة' : 'كشف الإجابة'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setQIdx((i) => i + 1);
                    setShowAns(false);
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-white/25 px-3 py-1.5 text-xs font-bold"
                >
                  <span>سؤال آخر</span>
                  <ChevronLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            </div>
            <p className="text-xl sm:text-2xl font-black text-white leading-relaxed">{q.prompt}</p>
            {Array.isArray(q.options) && q.options.length > 0 && (
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-1">
                {q.options.map((opt, idx) => (
                  <div
                    key={idx}
                    className={`rounded-2xl border px-4 py-3 text-base font-bold ${
                      showAns && opt === q.correctAnswer
                        ? 'bg-emerald-600/80 border-emerald-400 text-white'
                        : 'bg-white/5 border-white/15 text-slate-100'
                    }`}
                  >
                    {opt}
                  </div>
                ))}
              </div>
            )}
            {showAns && q.correctAnswer && (
              <p className="text-base font-black text-emerald-300 pt-1">
                الإجابة الصحيحة: {q.correctAnswer}
              </p>
            )}
          </div>
        )}

        {/* Top 3 Leaders */}
        {topLeaders.length > 0 && (
          <div className="space-y-3">
            <h4 className="text-sm font-black text-[#FDE68A] inline-flex items-center gap-1.5">
              <Award className="w-4 h-4" /> أوائل آخر تقييم
            </h4>
            <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
              {topLeaders.map((l, idx) => (
                <div
                  key={idx}
                  className="rounded-2xl border border-[#D4AF37]/40 bg-white/5 p-4 text-center space-y-1"
                >
                  <div className="text-xs font-black text-[#D4AF37]">المركز #{idx + 1}</div>
                  <div className="text-lg font-black text-white truncate">{l.name}</div>
                  <div className="text-base font-black text-emerald-300 tabular-nums">{l.pct}%</div>
                </div>
              ))}
            </div>
          </div>
        )}
      </div>

      <div className="text-center text-xs text-slate-400">
        استعدوا لحصة مميزة — بالتوفيق للجميع!
      </div>
    </div>
  );
};
