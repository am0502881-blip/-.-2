import React, { useEffect, useState } from 'react';
import {
  CheckCircle2,
  Layers,
  Loader2,
  Send,
  Sparkles,
  X,
} from 'lucide-react';
import { getAuthHeader } from '../lib/firebase';
import { formatUserError, safeParseJsonResponse } from '../lib/clipboard';
import {
  DEFAULT_PAPER_DESIGN,
  type DiplomaExam,
  type DiplomaMcqQuestion,
  type Exam,
  type QuestionBankItem,
  type QuestionItem,
} from '../types';
import {
  makeId,
  saveDiplomaExam,
  saveExamWithSealedAnswerKey,
} from '../services/platformService';

interface GeneratedLevelItem {
  key: 'beginner' | 'intermediate' | 'advanced';
  label: string;
  badge: string;
  difficultySummary: string;
  durationMinutes: number;
  totalMarks: number;
  questions: Array<{
    prompt: string;
    type: string;
    options?: string[];
    correctAnswer: string;
    explanation?: string;
    points?: number;
    difficulty?: 'easy' | 'medium' | 'hard';
    skill?: string;
    unit?: string;
    lesson?: string;
  }>;
}

interface ThreeLevelExamGeneratorModalProps {
  open: boolean;
  onClose: () => void;
  titlePrefix: string;
  stage: string;
  grade: string;
  system: string;
  subject: string;
  unit?: string;
  lesson?: string;
  sourceText: string;
  targetGroupIds?: string[];
  departmentId?: string;
  courseId?: string;
  questionCountPerLevel?: number;
  onPublished?: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const ThreeLevelExamGeneratorModal: React.FC<ThreeLevelExamGeneratorModalProps> = ({
  open,
  onClose,
  titlePrefix,
  stage,
  grade,
  system,
  subject,
  unit = '',
  lesson = '',
  sourceText,
  targetGroupIds = [],
  departmentId,
  courseId,
  questionCountPerLevel = 6,
  onPublished,
  notify,
}) => {
  const [loading, setLoading] = useState(false);
  const [publishing, setPublishing] = useState(false);
  const [levels, setLevels] = useState<GeneratedLevelItem[]>([]);
  const [activeKey, setActiveKey] = useState<'beginner' | 'intermediate' | 'advanced'>('beginner');
  const [selectedKeys, setSelectedKeys] = useState<Record<string, boolean>>({
    beginner: true,
    intermediate: true,
    advanced: true,
  });
  const [errorMsg, setErrorMsg] = useState('');

  const isDiploma = stage === 'الدبلومة التربوية (التربوي)';

  const handleGenerate = async () => {
    if (!sourceText.trim() || sourceText.trim().length < 25) {
      setErrorMsg('يرجى إدخال نص أو ملخص كافٍ (25 حرفاً على الأقل) لتوليد الامتحانات المتدرجة.');
      return;
    }
    setLoading(true);
    setErrorMsg('');
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/generate-three-level-exams', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          stage,
          grade,
          system,
          subject,
          unit,
          lesson,
          sourceText,
          questionCountPerLevel,
          questionTypes: ['اختر الإجابة الصحيحة', 'صح وخطأ', 'بم تفسر؟'],
          totalMarksPerLevel: questionCountPerLevel * 2,
        }),
      });
      const data = await safeParseJsonResponse<{ levels?: GeneratedLevelItem[]; error?: string }>(resp);
      if (!resp.ok || !data.levels || data.levels.length === 0) {
        setErrorMsg(formatUserError(data.error, 'تعذر توليد المستويات الثلاثة.'));
        return;
      }
      setLevels(data.levels);
      setActiveKey(data.levels[0].key);
    } catch {
      setErrorMsg('تعذر الاتصال بالخادم لتوليد المستويات الثلاثة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    if (open) {
      setLevels([]);
      setErrorMsg('');
      setSelectedKeys({ beginner: true, intermediate: true, advanced: true });
      void handleGenerate();
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, [open]);

  const handlePublishSelected = async () => {
    const chosen = levels.filter((lvl) => selectedKeys[lvl.key]);
    if (chosen.length === 0) {
      notify('error', 'حدد مستوى واحداً على الأقل للحفظ والنشر.');
      return;
    }
    setPublishing(true);
    try {
      const now = new Date().toISOString();
      for (const lvl of chosen) {
        const cleanTitle = `${titlePrefix || lesson || subject} — ${lvl.label}`.slice(0, 180);

        if (isDiploma) {
          const dipQuestions: DiplomaMcqQuestion[] = lvl.questions.map((q, idx) => {
            const opts =
              q.options && q.options.length >= 2
                ? q.options
                : q.type === 'صح وخطأ'
                ? ['صح', 'خطأ']
                : [q.correctAnswer, 'غير ذلك', 'جميع ما سبق', 'لا ينطبق'];
            const cIdx = Math.max(0, opts.indexOf(q.correctAnswer));
            const isEssay = !q.options?.length && q.type !== 'صح وخطأ' && q.type !== 'اختر الإجابة الصحيحة';
            return {
              id: makeId(`dq_${idx}`),
              prompt: q.prompt,
              options: isEssay ? [] : opts,
              correctIndex: cIdx,
              correctAnswer: q.correctAnswer,
              explanation: q.explanation || '',
              focusTip: lvl.badge,
              courseName: subject,
              lessonName: lesson || lvl.label,
              questionType: isEssay ? 'essay' : q.type === 'صح وخطأ' ? 'true_false' : 'mcq',
              marks: Number(q.points) || 2,
            };
          });
          const examDoc: DiplomaExam = {
            id: makeId('dip_exm'),
            title: cleanTitle,
            departmentId: departmentId || 'dept_general',
            courseId,
            courseName: subject || 'التربوي',
            lessonName: lesson || lvl.label,
            durationMinutes: lvl.durationMinutes,
            questions: dipQuestions,
            includesMistakesCount: 0,
            mode: 'standard',
            examOrigin: 'official',
            examKind: 'official',
            totalMarks: lvl.totalMarks,
            passingScorePct: lvl.key === 'beginner' ? 50 : lvl.key === 'intermediate' ? 60 : 70,
            answerRevealPolicy: 'immediate',
            publishedToDept: true,
            createdAt: now,
            updatedAt: now,
          };
          await saveDiplomaExam(examDoc);
        } else {
          const examQuestions: QuestionItem[] = lvl.questions.map((q, idx) => ({
            id: makeId(`eq_${idx}`),
            type: q.type as QuestionBankItem['type'],
            prompt: q.prompt,
            options: q.options || (q.type === 'صح وخطأ' ? ['صح', 'خطأ'] : []),
            correctAnswer: q.correctAnswer || '',
            explanation: q.explanation || '',
            points: Number(q.points) || 2,
            difficulty: q.difficulty || (lvl.key === 'beginner' ? 'easy' : lvl.key === 'advanced' ? 'hard' : 'medium'),
            skill: q.skill || 'الفهم والاستيعاب',
            unit: q.unit || unit,
            lesson: q.lesson || lesson,
          }));
          const totalPts = examQuestions.reduce((acc, q) => acc + (Number(q.points) || 2), 0);
          const examObj: Exam = {
            id: makeId('exm'),
            title: cleanTitle,
            examCategory:
              lvl.key === 'beginner'
                ? 'تأسيس وتقييم سريع'
                : lvl.key === 'advanced'
                ? 'امتحان متفوقين'
                : 'امتحان شامل',
            examPurpose: 'exam',
            stage,
            grade,
            system,
            subject,
            unit,
            lesson,
            totalMarks: Number(totalPts.toFixed(1)),
            durationMinutes: lvl.durationMinutes,
            questionCount: examQuestions.length,
            questions: examQuestions,
            targetGroupIds,
            maxAttempts: 2,
            showResultsAfterSubmit: true,
            showAnswersToStudents: true,
            shuffleQuestions: true,
            antiCheat: false,
            published: true,
            instructions: `${lvl.label} (${lvl.difficultySummary}) — أجب عن جميع الأسئلة.`,
            paperDesign: DEFAULT_PAPER_DESIGN,
            createdAt: now,
          };
          await saveExamWithSealedAnswerKey(
            examObj,
            examQuestions.map((q) => ({
              id: q.id,
              type: q.type,
              correctAnswer: q.correctAnswer || '',
              explanation: q.explanation,
              points: q.points,
              skill: q.skill,
              lesson: q.lesson,
              unit: q.unit,
              prompt: q.prompt,
              difficulty: q.difficulty,
            }))
          );
        }
      }

      notify(
        'success',
        `تم نشر ${chosen.length} امتحانات متدرجة بنجاح في ${isDiploma ? 'امتحانات الدبلومة التربوية' : `بوابة ${grade}`}!`
      );
      if (onPublished) await onPublished();
      onClose();
    } catch {
      notify('error', 'حدث خطأ أثناء حفظ ونشر الامتحانات المتدرجة.');
    } finally {
      setPublishing(false);
    }
  };

  if (!open) return null;

  const activeLevel = levels.find((l) => l.key === activeKey) || levels[0];

  return (
    <div
      className="fixed inset-0 z-[65] bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
      onClick={() => !publishing && onClose()}
    >
      <div
        dir="rtl"
        onClick={(e) => e.stopPropagation()}
        className="w-full max-w-3xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden max-h-[88vh] flex flex-col"
      >
        <div className="bg-[#0A192F] text-white px-5 py-3.5 flex items-center justify-between gap-3">
          <div className="min-w-0">
            <h4 className="font-display font-bold text-sm sm:text-base text-[#FDE68A] flex items-center gap-2">
              <Layers className="w-4 h-4 text-[#D4AF37]" />
              <span>توليد 3 مستويات امتحانات تلقائياً من نفس النص</span>
            </h4>
            <p className="text-[11px] text-slate-300 truncate">
              {stage} · {grade} · {subject}
            </p>
          </div>
          <button
            type="button"
            disabled={publishing}
            onClick={onClose}
            className="p-1.5 rounded-lg border border-white/20 hover:bg-white/10"
          >
            <X className="w-4 h-4" />
          </button>
        </div>

        <div className="p-5 overflow-y-auto space-y-4 text-xs flex-1">
          {loading ? (
            <div className="py-12 text-center space-y-3">
              <Loader2 className="w-8 h-8 animate-spin text-[#C89B3C] mx-auto" />
              <p className="font-display font-bold text-sm text-slate-700 dark:text-slate-200">
                جاري بناء 3 مستويات معايرة (تأسيسي مبسط + متوسط + متفوقين وتريكات)...
              </p>
              <p className="text-slate-400">يستغرق عادةً بضع ثوانٍ لإنشاء الأسئلة بالإجابات والشروحات</p>
            </div>
          ) : errorMsg ? (
            <div className="rounded-xl border border-rose-300 bg-rose-50 dark:bg-rose-950/30 p-4 text-center space-y-3">
              <p className="font-bold text-rose-700 dark:text-rose-300">{errorMsg}</p>
              <button
                type="button"
                onClick={() => void handleGenerate()}
                className="rounded-xl bg-[#0A192F] text-white px-4 py-2 font-bold"
              >
                إعادة المحاولة
              </button>
            </div>
          ) : levels.length > 0 ? (
            <>
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                {levels.map((lvl) => {
                  const active = activeLevel?.key === lvl.key;
                  const checked = Boolean(selectedKeys[lvl.key]);
                  return (
                    <div
                      key={lvl.key}
                      onClick={() => setActiveKey(lvl.key)}
                      className={`rounded-xl border p-3 cursor-pointer transition-all space-y-1.5 ${
                        active
                          ? 'border-[#C89B3C] bg-amber-50/60 dark:bg-amber-950/20'
                          : 'border-slate-200 dark:border-slate-800 hover:border-slate-300'
                      }`}
                    >
                      <div className="flex items-center justify-between gap-2">
                        <label
                          className="inline-flex items-center gap-1.5 font-bold cursor-pointer"
                          onClick={(e) => e.stopPropagation()}
                        >
                          <input
                            type="checkbox"
                            checked={checked}
                            onChange={() =>
                              setSelectedKeys((prev) => ({ ...prev, [lvl.key]: !prev[lvl.key] }))
                            }
                          />
                          <span>نشر</span>
                        </label>
                        <span className="text-[10px] font-bold px-2 py-0.5 rounded bg-[#0A192F] text-[#FDE68A]">
                          {lvl.questions.length} أسئلة
                        </span>
                      </div>
                      <p className="font-display font-bold text-slate-900 dark:text-white leading-snug">
                        {lvl.label}
                      </p>
                      <p className="text-[11px] text-slate-500">{lvl.difficultySummary}</p>
                    </div>
                  );
                })}
              </div>

              {activeLevel && (
                <div className="space-y-2.5">
                  <div className="flex items-center justify-between">
                    <h5 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                      معاينة أسئلة: {activeLevel.label}
                    </h5>
                    <span className="text-[11px] text-slate-500 tabular-nums">
                      الزمن: {activeLevel.durationMinutes} دقيقة · الدرجة: {activeLevel.totalMarks}
                    </span>
                  </div>
                  <div className="space-y-2.5 max-h-72 overflow-y-auto pr-0.5">
                    {activeLevel.questions.map((q, idx) => (
                      <div
                        key={idx}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span className="text-[10px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                            {q.type} · {q.skill || 'الفهم والاستيعاب'}
                          </span>
                          <span className="text-[10px] text-slate-400 tabular-nums">
                            {q.points || 2} درجة
                          </span>
                        </div>
                        <p className="font-bold text-slate-900 dark:text-white">
                          {idx + 1}. {q.prompt}
                        </p>
                        {q.options && q.options.length > 0 && (
                          <p className="text-[11px] text-slate-500">
                            الاختيارات: {q.options.join(' | ')}
                          </p>
                        )}
                        <p className="text-[11px] font-bold text-emerald-700 dark:text-emerald-400">
                          الإجابة: {q.correctAnswer}
                        </p>
                      </div>
                    ))}
                  </div>
                </div>
              )}
            </>
          ) : null}
        </div>

        <div className="px-5 py-3.5 border-t border-slate-200 dark:border-slate-800 flex flex-wrap items-center justify-between gap-2">
          <button
            type="button"
            disabled={loading || publishing}
            onClick={() => void handleGenerate()}
            className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-bold disabled:opacity-40"
          >
            <Sparkles className="w-3.5 h-3.5 text-[#C89B3C]" />
            <span>إعادة توليد الأسئلة</span>
          </button>

          <button
            type="button"
            disabled={loading || publishing || levels.length === 0}
            onClick={() => void handlePublishSelected()}
            className="inline-flex items-center gap-1.5 rounded-xl bg-emerald-600 text-white px-5 py-2 text-xs font-extrabold hover:bg-emerald-700 disabled:opacity-50"
          >
            {publishing ? (
              <Loader2 className="w-4 h-4 animate-spin" />
            ) : (
              <Send className="w-4 h-4" />
            )}
            <span>
              {publishing
                ? 'جاري النشر...'
                : `اعتماد ونشر المستويات (${Object.values(selectedKeys).filter(Boolean).length}) فوراً`}
            </span>
          </button>
        </div>
      </div>
    </div>
  );
};
