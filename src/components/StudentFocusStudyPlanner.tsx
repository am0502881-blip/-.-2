import React, { useEffect, useMemo, useState } from 'react';
import { CheckCircle2, Circle, Flame, Pause, Play, RotateCcw, SkipForward, Sparkles, Timer } from 'lucide-react';
import { grantExcellencePoints } from '../services/platformService';
import {
  loadStudentActivityMarkersFromCloud,
  syncStudentActivityMarkerToCloud,
} from '../lib/cloudSyncHelpers';

interface DailyPlanState {
  checked: Record<string, string[]>; // dateISO -> list of task IDs
  claimedDates: string[];
}

interface StudentFocusStudyPlannerProps {
  studentId: string;
  studentName: string;
  groupId?: string;
  suggestedLessonTitle?: string;
  onNotify: (type: 'success' | 'error' | 'info', msg: string) => void;
  onRefresh?: () => Promise<void> | void;
}

const DAILY_TASKS = [
  { id: 'review_weak', label: 'مراجعة أضعف درس في رادار الامتحان (15 دقيقة)' },
  { id: 'quick_quiz', label: 'حل اختبار سريع أو مبارزة 1 ضد 1' },
  { id: 'homework', label: 'إنجاز الواجب المطلوب للحصة القادمة' },
  { id: 'recap_notes', label: 'قراءة ملخص الإنفوجرافيك أو الملاحظات الصوتية' },
];

const WORK_SECONDS = 25 * 60;
const BREAK_SECONDS = 5 * 60;

export const StudentFocusStudyPlanner: React.FC<StudentFocusStudyPlannerProps> = ({
  studentId,
  studentName,
  groupId = '',
  suggestedLessonTitle,
  onNotify,
  onRefresh,
}) => {
  const storageKey = `focus_plan_${studentId}`;
  const todayIso = new Date().toISOString().slice(0, 10);

  const [planState, setPlanState] = useState<DailyPlanState>(() => {
    try {
      const raw = localStorage.getItem(storageKey);
      if (raw) return JSON.parse(raw) as DailyPlanState;
    } catch {
      // ignore storage errors
    }
    return { checked: {}, claimedDates: [] };
  });

  // Pomodoro timer state
  const [phase, setPhase] = useState<'focus' | 'break'>('focus');
  const [secondsLeft, setSecondsLeft] = useState(WORK_SECONDS);
  const [running, setRunning] = useState(false);

  useEffect(() => {
    try {
      localStorage.setItem(storageKey, JSON.stringify(planState));
    } catch {
      // ignore storage errors
    }
  }, [storageKey, planState]);

  useEffect(() => {
    let active = true;
    void loadStudentActivityMarkersFromCloud(studentId).then((markers) => {
      if (!active || !markers.length) return;
      const focusDates = markers
        .filter((m) => m.startsWith('focus:'))
        .map((m) => m.slice(6))
        .filter(Boolean);
      if (focusDates.length === 0) return;
      setPlanState((prev) => {
        const nextChecked = { ...prev.checked };
        const nextClaimed = new Set(prev.claimedDates);
        focusDates.forEach((iso) => {
          if (!nextChecked[iso] || nextChecked[iso].length < DAILY_TASKS.length) {
            nextChecked[iso] = DAILY_TASKS.map((t) => t.id);
          }
          nextClaimed.add(iso);
        });
        return { checked: nextChecked, claimedDates: Array.from(nextClaimed) };
      });
    });
    return () => {
      active = false;
    };
  }, [studentId]);

  useEffect(() => {
    if (!running) return;
    const t = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          setRunning(false);
          if (phase === 'focus') {
            setPhase('break');
            onNotify('success', 'أحسنت! أتممت جلسة تركيز 25 دقيقة — خذ استراحة قصيرة 5 دقائق.');
            return BREAK_SECONDS;
          } else {
            setPhase('focus');
            onNotify('info', 'انتهت الاستراحة! جاهز لجلسة تركيز جديدة.');
            return WORK_SECONDS;
          }
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [running, phase, onNotify]);

  const checkedToday = planState.checked[todayIso] || [];
  const allDoneToday = DAILY_TASKS.every((t) => checkedToday.includes(t.id));

  const last7Days = useMemo(() => {
    const out: Array<{ iso: string; label: string; completed: boolean }> = [];
    for (let i = 6; i >= 0; i--) {
      const d = new Date();
      d.setDate(d.getDate() - i);
      const iso = d.toISOString().slice(0, 10);
      const list = planState.checked[iso] || [];
      out.push({
        iso,
        label: d.toLocaleDateString('ar-EG', { weekday: 'short' }),
        completed: list.length >= DAILY_TASKS.length,
      });
    }
    return out;
  }, [planState.checked]);

  const weeklyCompletedDays = last7Days.filter((d) => d.completed).length;

  const toggleTask = async (taskId: string) => {
    const current = planState.checked[todayIso] || [];
    const nextList = current.includes(taskId)
      ? current.filter((x) => x !== taskId)
      : [...current, taskId];
    const nextChecked = { ...planState.checked, [todayIso]: nextList };
    let nextClaimed = planState.claimedDates;

    const justCompletedAll = DAILY_TASKS.every((t) => nextList.includes(t.id));
    if (justCompletedAll && !planState.claimedDates.includes(todayIso)) {
      nextClaimed = [...planState.claimedDates, todayIso];
      setPlanState({ checked: nextChecked, claimedDates: nextClaimed });
      void syncStudentActivityMarkerToCloud(studentId, `focus:${todayIso}`);
      try {
        await grantExcellencePoints({
          studentId,
          studentName,
          groupId,
          points: 10,
          reason: 'custom',
          reasonLabel: `إتمام خطة المذاكرة اليومية (${todayIso})`,
          sourceId: `focus_daily_${studentId}_${todayIso}`,
        });
        onNotify('success', 'رائع! أنهيت خطة اليوم كاملة وكسبت +10 نقاط تميز!');
        if (onRefresh) await onRefresh();
      } catch {
        onNotify('success', 'رائع! أنهيت جميع مهام المذاكرة اليوم!');
      }
      return;
    }

    setPlanState({ checked: nextChecked, claimedDates: nextClaimed });
  };

  const mins = String(Math.floor(secondsLeft / 60)).padStart(2, '0');
  const secs = String(secondsLeft % 60).padStart(2, '0');
  const totalPhaseSecs = phase === 'focus' ? WORK_SECONDS : BREAK_SECONDS;
  const pct = Math.round(((totalPhaseSecs - secondsLeft) / totalPhaseSecs) * 100);

  return (
    <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6">
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-stretch">
        {/* Pomodoro Timer */}
        <div className="lg:col-span-5 rounded-xl border border-[#C89B3C]/40 bg-slate-50/70 dark:bg-slate-900/50 p-4 flex flex-col justify-between gap-4">
          <div className="flex items-center justify-between">
            <div className="flex items-center gap-2">
              <Timer className="w-5 h-5 text-[#C89B3C]" />
              <h3 className="text-sm font-black text-[#0A192F] dark:text-white">
                مؤقت التركيز (Pomodoro)
              </h3>
            </div>
            <span className="text-[11px] font-black text-amber-700 dark:text-amber-300">
              {phase === 'focus' ? 'جلسة تركيز 25 د' : 'استراحة 5 د'}
            </span>
          </div>

          <div className="text-center space-y-2 py-2">
            <div className="text-4xl font-black tracking-wider text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
              {mins}:{secs}
            </div>
            <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-700 overflow-hidden">
              <div
                className={`h-full transition-all duration-500 ${
                  phase === 'focus' ? 'bg-[#0A192F] dark:bg-[#D4AF37]' : 'bg-emerald-500'
                }`}
                style={{ width: `${pct}%` }}
              />
            </div>
          </div>

          <div className="flex items-center justify-center gap-2">
            <button
              type="button"
              onClick={() => setRunning((r) => !r)}
              className="px-4 py-2 rounded-xl bg-[#0A192F] text-[#D4AF37] font-black text-xs inline-flex items-center gap-1.5 whitespace-nowrap"
            >
              {running ? <Pause className="w-3.5 h-3.5" /> : <Play className="w-3.5 h-3.5" />}
              <span>{running ? 'إيقاف مؤقت' : 'ابدأ الآن'}</span>
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                setSecondsLeft(phase === 'focus' ? WORK_SECONDS : BREAK_SECONDS);
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="إعادة الضبط"
            >
              <RotateCcw className="w-4 h-4" />
            </button>
            <button
              type="button"
              onClick={() => {
                setRunning(false);
                const nextPhase = phase === 'focus' ? 'break' : 'focus';
                setPhase(nextPhase);
                setSecondsLeft(nextPhase === 'focus' ? WORK_SECONDS : BREAK_SECONDS);
              }}
              className="p-2 rounded-xl border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800"
              title="تبديل تركيز / استراحة"
            >
              <SkipForward className="w-4 h-4" />
            </button>
          </div>
        </div>

        {/* Daily Study Checklist + Weekly Streak */}
        <div className="lg:col-span-7 flex flex-col justify-between gap-4">
          <div className="space-y-3">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h3 className="text-sm font-black text-[#0A192F] dark:text-white flex items-center gap-2">
                  <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                  <span>خطة المذاكرة اليومية (+10 نقاط عند الإتمام)</span>
                </h3>
                {suggestedLessonTitle && (
                  <p className="text-[11px] font-bold text-slate-500 mt-0.5">
                    اقتراح اليوم: ركّز على درس «{suggestedLessonTitle}»
                  </p>
                )}
              </div>
              <span className="text-xs font-black text-emerald-700 dark:text-emerald-400 tabular-nums">
                {checkedToday.length} / {DAILY_TASKS.length} مهام
              </span>
            </div>

            <div className="space-y-2">
              {DAILY_TASKS.map((task) => {
                const done = checkedToday.includes(task.id);
                return (
                  <button
                    key={task.id}
                    type="button"
                    onClick={() => void toggleTask(task.id)}
                    className={`w-full text-right p-2.5 rounded-xl border transition flex items-center gap-2.5 text-xs font-bold ${
                      done
                        ? 'bg-emerald-50/70 dark:bg-emerald-950/25 border-emerald-300 dark:border-emerald-800 text-emerald-800 dark:text-emerald-300 line-through'
                        : 'bg-slate-50 dark:bg-slate-800/50 border-slate-200 dark:border-slate-700 text-[#0A192F] dark:text-white hover:border-[#C89B3C]'
                    }`}
                  >
                    {done ? (
                      <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />
                    ) : (
                      <Circle className="w-4 h-4 text-slate-400 shrink-0" />
                    )}
                    <span>{task.label}</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Weekly Adherence Streak (visible to parent) */}
          <div className="pt-3 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center justify-between gap-3">
            <div className="flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
              <Flame className="w-4 h-4 text-amber-500" />
              <span>التزام المذاكرة الأسبوعي لولي الأمر:</span>
              <strong className="text-[#0A192F] dark:text-[#D4AF37] tabular-nums">
                {weeklyCompletedDays} / 7 أيام
              </strong>
            </div>
            <div className="flex items-center gap-1.5">
              {last7Days.map((d) => (
                <div
                  key={d.iso}
                  title={`${d.label}: ${d.completed ? 'مكتمل' : 'غير مكتمل'}`}
                  className={`w-7 h-7 rounded-lg flex items-center justify-center text-[10px] font-black border ${
                    d.completed
                      ? 'bg-emerald-600 text-white border-emerald-700'
                      : 'bg-slate-100 dark:bg-slate-800 text-slate-400 border-slate-200 dark:border-slate-700'
                  }`}
                >
                  {d.label.slice(0, 1)}
                </div>
              ))}
            </div>
          </div>
          {allDoneToday && (
            <div className="text-[11px] font-black text-emerald-700 dark:text-emerald-300">
              أتممت خطة اليوم بالكامل! استمر بهذا الانضباط الرائع.
            </div>
          )}
        </div>
      </div>
    </div>
  );
};
