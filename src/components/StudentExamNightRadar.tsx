import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Play, Radar, RotateCcw, Sparkles, Target, XCircle } from 'lucide-react';
import { grantExcellencePoints } from '../services/platformService';
import {
  loadStudentActivityMarkersFromCloud,
  syncStudentActivityMarkerToCloud,
} from '../lib/cloudSyncHelpers';
import type { Exam, ExamAttempt, RemedialAssignment } from '../types';

interface WeakLessonItem {
  id: string;
  title: string;
  subject: string;
  scorePct: number;
  questions: Array<{
    id: string;
    prompt: string;
    options: string[];
    correctAnswer: string;
    explanation?: string;
  }>;
}

interface StudentExamNightRadarProps {
  studentId: string;
  studentName: string;
  groupId?: string;
  exams: Exam[];
  attempts: ExamAttempt[];
  remedialList?: RemedialAssignment[];
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onRefresh?: () => Promise<void> | void;
}

export const StudentExamNightRadar: React.FC<StudentExamNightRadarProps> = ({
  studentId,
  studentName,
  groupId = '',
  exams,
  attempts,
  remedialList = [],
  onNotify,
  onRefresh,
}) => {
  const storageKey = `exam_radar_${studentId}`;
  const [masteredIds, setMasteredIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });
  const [bonusClaimed, setBonusClaimed] = useState(false);

  // Active inline practice drill state
  const [activeLessonId, setActiveLessonId] = useState<string | null>(null);
  const [drillIdx, setDrillIdx] = useState(0);
  const [drillPicked, setDrillPicked] = useState<string | null>(null);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(masteredIds));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, masteredIds]);

  useEffect(() => {
    let active = true;
    void loadStudentActivityMarkersFromCloud(studentId).then((markers) => {
      if (!active || !markers.length) return;
      const radarIds = markers
        .filter((m) => m.startsWith('radar:'))
        .map((m) => m.slice(6))
        .filter(Boolean);
      if (radarIds.length === 0) return;
      setMasteredIds((prev) => Array.from(new Set([...prev, ...radarIds])));
    });
    return () => {
      active = false;
    };
  }, [studentId]);

  const weakLessons = useMemo<WeakLessonItem[]>(() => {
    const items: WeakLessonItem[] = [];
    const examById = new Map(exams.map((e) => [e.id, e]));

    // 1. From Remedial Assignments (carry full options + correctAnswer + explanation)
    remedialList.forEach((rem) => {
      const qs = (rem.questions || [])
        .filter((q) => Array.isArray(q.options) && q.options.length >= 2 && Boolean(q.correctAnswer))
        .slice(0, 5)
        .map((q) => ({
          id: q.id,
          prompt: q.prompt,
          options: q.options || [],
          correctAnswer: String(q.correctAnswer || ''),
          explanation: q.explanation || '',
        }));
      if (qs.length === 0) return;
      items.push({
        id: `rem_${rem.id}`,
        title: rem.title,
        subject: rem.subject || 'عام',
        scorePct: Math.round(rem.preScorePct || 50),
        questions: qs,
      });
    });

    // 2. From Graded Exam Attempts (questionBreakdown matched against Exam options)
    attempts.forEach((att) => {
      const ex = examById.get(att.examId);
      const total = att.totalScore ?? 0;
      const max = att.maxScore ?? 0;
      const pct = max > 0 ? Math.round((total / max) * 100) : 0;
      if (pct >= 85 || !att.questionBreakdown || att.questionBreakdown.length === 0) return;

      const optionsByQid = new Map<string, string[]>();
      if (ex) {
        (ex.questions || []).forEach((q) => {
          if (Array.isArray(q.options) && q.options.length >= 2) {
            optionsByQid.set(q.id, q.options);
          }
        });
      }

      const drillQs = att.questionBreakdown
        .filter((b) => b.isObjective && Boolean(b.correctAnswer) && optionsByQid.has(b.questionId))
        .sort((a, b) => Number(a.isCorrect) - Number(b.isCorrect))
        .slice(0, 5)
        .map((b) => ({
          id: b.questionId,
          prompt: b.prompt || 'سؤال مراجعة',
          options: optionsByQid.get(b.questionId) || [],
          correctAnswer: String(b.correctAnswer || ''),
          explanation: b.explanation || '',
        }));

      if (drillQs.length === 0) return;
      items.push({
        id: `att_${att.examId}`,
        title: ex?.lesson || att.examTitle || ex?.title || 'درس يحتاج مراجعة',
        subject: ex?.subject || 'عام',
        scorePct: pct,
        questions: drillQs,
      });
    });

    // Deduplicate by id, lowest score first
    const seen = new Set<string>();
    return items
      .sort((a, b) => a.scorePct - b.scorePct)
      .filter((it) => {
        if (seen.has(it.id)) return false;
        seen.add(it.id);
        return true;
      })
      .slice(0, 5);
  }, [exams, attempts, remedialList]);

  const masteredCount = weakLessons.filter((l) => masteredIds.includes(l.id)).length;
  const readinessPct =
    weakLessons.length === 0
      ? 100
      : Math.round((masteredCount / weakLessons.length) * 100);

  const activeLesson = weakLessons.find((l) => l.id === activeLessonId) || null;
  const activeQ = activeLesson?.questions[drillIdx] || null;

  const markLessonMastered = async (lessonId: string) => {
    const next = masteredIds.includes(lessonId) ? masteredIds : [...masteredIds, lessonId];
    setMasteredIds(next);
    setActiveLessonId(null);
    void syncStudentActivityMarkerToCloud(studentId, `radar:${lessonId}`);
    const nextCount = weakLessons.filter((l) => next.includes(l.id)).length;
    if (weakLessons.length > 0 && nextCount === weakLessons.length && !bonusClaimed) {
      setBonusClaimed(true);
      try {
        await grantExcellencePoints({
          studentId,
          studentName,
          groupId,
          points: 10,
          reason: 'custom',
          reasonLabel: 'إتمام خطة رادار ليلة الامتحان بنسبة 100%',
          sourceId: `exam_radar_100_${studentId}_${new Date().toISOString().slice(0, 10)}`,
        });
        onNotify('success', 'ممتاز! أتممت استعدادك لليلة الامتحان وحصلت على +10 نقاط تميز!');
        if (onRefresh) await onRefresh();
      } catch {
        onNotify('success', 'أحسنت! أصبحت جاهزاً للامتحان بنسبة 100%!');
      }
    } else {
      onNotify('success', 'رائع! تم رفع مؤشر استعدادك للامتحان.');
    }
  };

  if (weakLessons.length === 0) return null;

  return (
    <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4 no-print">
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-start gap-3">
          <div className="w-10 h-10 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0">
            <Radar className="w-5 h-5" />
          </div>
          <div>
            <h3 className="text-base font-display font-bold text-[#0A192F] dark:text-white">
              رادار ليلة الامتحان الشخصي
            </h3>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              يحدد لك الدروس التي تحتاج مراجعة سريعة ويرفع مؤشر استعدادك تلقائياً بعد التدريب
            </p>
          </div>
        </div>
        <div className="text-left">
          <span className="text-2xl font-black text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
            {readinessPct}%
          </span>
          <span className="block text-[11px] font-bold text-slate-500 tabular-nums">
            جاهزية الامتحان ({masteredCount}/{weakLessons.length})
          </span>
        </div>
      </div>

      {/* Progress Bar */}
      <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
        <div
          className="h-full bg-gradient-to-l from-[#D4AF37] to-emerald-500 transition-all duration-500"
          style={{ width: `${readinessPct}%` }}
        />
      </div>

      {activeLesson && activeQ ? (
        <div className="rounded-xl border border-[#C89B3C]/40 bg-slate-50 dark:bg-slate-900/60 p-4 space-y-3">
          <div className="flex items-center justify-between text-xs font-bold text-slate-500">
            <span>تدريب سريع: {activeLesson.title}</span>
            <span className="tabular-nums">
              سؤال {drillIdx + 1} من {activeLesson.questions.length}
            </span>
          </div>
          <p className="text-sm font-black text-[#0A192F] dark:text-white leading-relaxed">{activeQ.prompt}</p>
          <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
            {activeQ.options.map((opt, i) => {
              const isPicked = drillPicked === opt;
              const isRight = drillPicked !== null && opt.trim() === activeQ.correctAnswer.trim();
              const isWrong = drillPicked !== null && isPicked && !isRight;
              return (
                <button
                  key={i}
                  type="button"
                  disabled={drillPicked !== null}
                  onClick={() => setDrillPicked(opt)}
                  className={`p-3 rounded-xl border text-xs font-bold text-right flex items-center justify-between gap-2 ${
                    drillPicked === null
                      ? 'bg-white dark:bg-slate-900 border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]'
                      : isRight
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : isWrong
                      ? 'bg-rose-600 text-white border-rose-700'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  <span>{opt}</span>
                  {isRight && <CheckCircle2 className="w-4 h-4 shrink-0" />}
                  {isWrong && <XCircle className="w-4 h-4 shrink-0" />}
                </button>
              );
            })}
          </div>
          <div className="flex flex-wrap items-center justify-between gap-2 pt-1">
            <button
              type="button"
              onClick={() => setActiveLessonId(null)}
              className="text-xs font-bold text-slate-500 hover:text-slate-700"
            >
              إلغاء التدريب
            </button>
            {drillPicked !== null && (
              <div className="flex items-center gap-3">
                <span className="text-xs font-bold text-slate-600 dark:text-slate-300">
                  {drillPicked.trim() === activeQ.correctAnswer.trim()
                    ? 'إجابة صحيحة!'
                    : `الصحيح: ${activeQ.correctAnswer}`}
                </span>
                <button
                  type="button"
                  onClick={() => {
                    if (drillIdx + 1 >= activeLesson.questions.length) {
                      void markLessonMastered(activeLesson.id);
                    } else {
                      setDrillIdx((x) => x + 1);
                      setDrillPicked(null);
                    }
                  }}
                  className="px-4 py-1.5 rounded-xl bg-[#0A192F] text-[#D4AF37] text-xs font-black whitespace-nowrap"
                >
                  {drillIdx + 1 >= activeLesson.questions.length ? 'اعتماد إتقان الدرس' : 'التالي'}
                </button>
              </div>
            )}
          </div>
        </div>
      ) : (
        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-3">
          {weakLessons.map((item) => {
            const done = masteredIds.includes(item.id);
            return (
              <div
                key={item.id}
                className={`rounded-xl border p-3.5 flex flex-col justify-between gap-3 ${
                  done
                    ? 'border-emerald-200 dark:border-emerald-800/60 bg-emerald-50/40 dark:bg-emerald-950/20'
                    : 'border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50'
                }`}
              >
                <div>
                  <div className="flex items-center justify-between gap-2">
                    <span className="text-xs font-black text-[#0A192F] dark:text-white truncate">
                      {item.title}
                    </span>
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Target className="w-4 h-4 text-amber-600 shrink-0" />
                    )}
                  </div>
                  <p className="text-[11px] font-bold text-slate-500 mt-1 tabular-nums">
                    {item.subject} · {item.questions.length} أسئلة تدريب · آخر درجة {item.scorePct}%
                  </p>
                </div>
                <button
                  type="button"
                  onClick={() => {
                    setActiveLessonId(item.id);
                    setDrillIdx(0);
                    setDrillPicked(null);
                  }}
                  className={`w-full py-2 rounded-xl text-xs font-black inline-flex items-center justify-center gap-1.5 whitespace-nowrap ${
                    done
                      ? 'border border-emerald-300 dark:border-emerald-700 text-emerald-700 dark:text-emerald-300'
                      : 'bg-[#0A192F] text-[#D4AF37]'
                  }`}
                >
                  {done ? <RotateCcw className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
                  <span>{done ? 'مراجعة إضافية' : 'تدرّب الآن'}</span>
                </button>
              </div>
            );
          })}
        </div>
      )}

      {readinessPct === 100 && weakLessons.length > 0 && (
        <div className="flex items-center gap-2 text-xs font-black text-emerald-700 dark:text-emerald-300">
          <Sparkles className="w-4 h-4 shrink-0" />
          <span>أنت مستعد بنسبة 100%! استمر في المراجعة الهادئة قبل الامتحان.</span>
        </div>
      )}
    </div>
  );
};
