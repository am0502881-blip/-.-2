import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ClipboardList,
  Compass,
  GraduationCap,
  Lightbulb,
  Loader2,
  Printer,
  Send,
  Sparkles,
  Trash2,
} from 'lucide-react';
import type {
  DiplomaLessonPlan,
  DiplomaSource,
  DiplomaStudyProgress,
  DiplomaTask,
  DiplomaTaskSubmission,
} from '../../types';
import {
  awardDiplomaPoints,
  deleteDiplomaLessonPlan,
  generateDiplomaLessonPrepWithAi,
  generateDiplomaStudyPlanWithAi,
  logDiplomaActivity,
  lookupDiplomaTheoristWithAi,
  makeId,
  saveDiplomaLessonPlan,
  saveDiplomaStudyProgress,
  saveDiplomaTaskSubmission,
  type DiplomaTheoristCard,
} from '../../services/platformService';
import { formatUserError } from '../../lib/clipboard';

interface DiplomaPracticumAndPlanPanelProps {
  departmentId?: string;
  departmentName?: string;
  courseOptions: string[];
  sources: DiplomaSource[];
  tasks: DiplomaTask[];
  taskSubmissions: DiplomaTaskSubmission[];
  lessonPlans: DiplomaLessonPlan[];
  studyProgress: DiplomaStudyProgress | null;
  currentUserUid: string;
  currentUserName: string;
  effectiveRole: 'owner' | 'dept_admin' | 'member';
  canManagePracticum?: boolean;
  readOnlyDemo?: boolean;
  onPatchLocalState: (patch: {
    diplomaLessonPlans?: DiplomaLessonPlan[];
    diplomaStudyProgress?: DiplomaStudyProgress | null;
    diplomaTaskSubmissions?: DiplomaTaskSubmission[];
  }) => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

const FAMOUS_THEORISTS = [
  'بنجامين بلوم',
  'جان بياجيه',
  'ليف فيجوتسكي',
  'بورهوس سكنر',
  'إدوارد ثورنديك',
  'جيروم برونر',
  'روبرت جانييه',
  'ديفيد كولب',
];

export const DiplomaPracticumAndPlanPanel: React.FC<DiplomaPracticumAndPlanPanelProps> = ({
  departmentId,
  departmentName,
  courseOptions,
  sources,
  tasks,
  taskSubmissions,
  lessonPlans,
  studyProgress,
  currentUserUid,
  currentUserName,
  effectiveRole,
  readOnlyDemo = false,
  onPatchLocalState,
  notify,
}) => {
  const [subMode, setSubMode] = useState<'practicum' | 'theorists' | 'study_plan'>('practicum');

  // Practicum Lesson Prep state
  const [prepSubject, setPrepSubject] = useState(departmentName || 'التخصص التربوي');
  const [prepGrade, setPrepGrade] = useState('الأول الإعدادي');
  const [prepTitle, setPrepTitle] = useState('');
  const [prepDuration, setPrepDuration] = useState(45);
  const [generatingPrep, setGeneratingPrep] = useState(false);
  const [expandedPlanId, setExpandedPlanId] = useState<string | null>(null);
  const [submitTargetTaskId, setSubmitTargetTaskId] = useState<string>('');
  const [submittingPlanId, setSubmittingPlanId] = useState<string | null>(null);

  // Theorists encyclopedia state
  const [theoristQuery, setTheoristQuery] = useState('');
  const [loadingTheorist, setLoadingTheorist] = useState(false);
  const [theoristCard, setTheoristCard] = useState<DiplomaTheoristCard | null>(null);

  // Personalized Study Plan state
  const [examDateTarget, setExamDateTarget] = useState(
    studyProgress?.examDateTarget || ''
  );
  const [dailyMinutesTarget, setDailyMinutesTarget] = useState<number>(
    studyProgress?.dailyMinutesTarget || 60
  );
  const [generatingPlan, setGeneratingPlan] = useState(false);

  const visiblePlans = useMemo(() => {
    if (!departmentId || departmentId === 'all') return lessonPlans;
    return lessonPlans.filter(
      (p) => !p.departmentId || p.departmentId === departmentId
    );
  }, [lessonPlans, departmentId]);

  const completedIds = studyProgress?.completedSourceIds || [];
  const needsReviewIds = studyProgress?.needsReviewSourceIds || [];
  const planItems = studyProgress?.studyPlanItems || [];

  const handleGenerateLessonPrep = async (e: React.FormEvent) => {
    e.preventDefault();
    if (readOnlyDemo || !currentUserUid) return;
    if (!prepTitle.trim()) {
      notify('error', 'اكتب عنوان الدرس المراد تحضيره أولاً.');
      return;
    }
    setGeneratingPrep(true);
    try {
      const draft = await generateDiplomaLessonPrepWithAi({
        subject: prepSubject.trim() || 'مادة التخصص',
        gradeLevel: prepGrade.trim() || 'المرحلة الإعدادية',
        lessonTitle: prepTitle.trim(),
        durationMinutes: Math.max(15, Number(prepDuration) || 45),
        departmentName,
      });
      const now = new Date().toISOString();
      const newPlan: DiplomaLessonPlan = {
        id: makeId('dlpln'),
        ownerUid: currentUserUid,
        ownerName: currentUserName,
        departmentId: departmentId && departmentId !== 'all' ? departmentId : undefined,
        departmentName,
        courseName: courseOptions[0] || 'التربية العملية',
        subject: prepSubject.trim(),
        gradeLevel: prepGrade.trim(),
        lessonTitle: prepTitle.trim(),
        durationMinutes: Math.max(15, Number(prepDuration) || 45),
        cognitiveObjectives: draft.cognitiveObjectives || [],
        skillObjectives: draft.skillObjectives || [],
        affectiveObjectives: draft.affectiveObjectives || [],
        warmUp: draft.warmUp || '',
        teachingStrategies: draft.teachingStrategies || [],
        teachingAids: draft.teachingAids || [],
        mainContentSteps: draft.mainContentSteps || '',
        evaluationQuestions: draft.evaluationQuestions || '',
        homework: draft.homework || '',
        sharedWithDept: true,
        createdAt: now,
        updatedAt: now,
      };
      const saved = await saveDiplomaLessonPlan(newPlan);
      onPatchLocalState({ diplomaLessonPlans: [saved, ...lessonPlans] });
      setExpandedPlanId(saved.id);
      setPrepTitle('');
      void awardDiplomaPoints(currentUserUid, 10);
      void logDiplomaActivity({
        departmentId: saved.departmentId,
        departmentName: saved.departmentName,
        actorUid: currentUserUid,
        actorName: currentUserName,
        actorRole: effectiveRole,
        action: 'إعداد دفتر تحضير تربية عملية',
        targetType: 'lesson_plan',
        targetTitle: saved.lessonTitle,
      });
      notify('success', `تم إنشاء وحفظ دفتر تحضير "${saved.lessonTitle}" (+10 نقاط).`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إنشاء دفتر التحضير.'));
    } finally {
      setGeneratingPrep(false);
    }
  };

  const handleSubmitLessonPlanAsTask = async (plan: DiplomaLessonPlan) => {
    if (readOnlyDemo || !currentUserUid) return;
    const chosenTask = tasks.find((t) => t.id === submitTargetTaskId) || tasks[0];
    if (!chosenTask) {
      notify('info', 'لا يوجد تكليف مفتوح حالياً في هذا القسم لإرسال التحضير إليه.');
      return;
    }
    setSubmittingPlanId(plan.id);
    try {
      const summaryNote = [
        `دفتر تحضير درس: ${plan.lessonTitle} (${plan.subject} — ${plan.gradeLevel})`,
        `الأهداف المعرفية: ${plan.cognitiveObjectives.join(' | ')}`,
        `الاستراتيجيات: ${plan.teachingStrategies.join('، ')}`,
        `التقويم: ${plan.evaluationQuestions}`,
      ].join('\n');
      const savedSub = await saveDiplomaTaskSubmission({
        uid: currentUserUid,
        taskId: chosenTask.id,
        departmentId: chosenTask.departmentId,
        displayName: currentUserName,
        status: 'submitted',
        note: summaryNote,
        submittedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      const rest = taskSubmissions.filter(
        (s) => !(s.taskId === chosenTask.id && s.uid === currentUserUid)
      );
      onPatchLocalState({ diplomaTaskSubmissions: [savedSub, ...rest] });
      notify('success', `تم تسليم دفتر التحضير في تكليف "${chosenTask.title}".`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تسليم دفتر التحضير كتكليف.'));
    } finally {
      setSubmittingPlanId(null);
    }
  };

  const handleLookupTheorist = async (overrideName?: string) => {
    const queryText = (overrideName ?? theoristQuery).trim();
    if (!queryText) {
      notify('error', 'اكتب اسم العالم التربوي أو النظرية أو التصنيف أولاً.');
      return;
    }
    if (overrideName) setTheoristQuery(overrideName);
    setLoadingTheorist(true);
    try {
      const card = await lookupDiplomaTheoristWithAi({
        queryText,
        departmentName,
      });
      setTheoristCard(card);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر جلب بطاقة العالم التربوي.'));
    } finally {
      setLoadingTheorist(false);
    }
  };

  const handleGenerateStudyPlan = async () => {
    if (readOnlyDemo || !currentUserUid) return;
    setGeneratingPlan(true);
    try {
      const unfinishedSources = sources
        .filter((s) => !completedIds.includes(s.id))
        .map((s) => `${s.title} (${s.courseName})`);
      const items = await generateDiplomaStudyPlanWithAi({
        departmentName,
        courses: courseOptions,
        unfinishedSources:
          unfinishedSources.length > 0
            ? unfinishedSources
            : sources.map((s) => `${s.title} (${s.courseName})`),
        weakCourses: needsReviewIds.length > 0 ? ['مقررات تحتاج مراجعة إضافية'] : [],
        examDateTarget: examDateTarget.trim() || 'بعد أسبوعين',
        dailyMinutesTarget: Math.max(15, Number(dailyMinutesTarget) || 60),
      });
      const nextProgress: DiplomaStudyProgress = {
        uid: currentUserUid,
        departmentId: departmentId && departmentId !== 'all' ? departmentId : studyProgress?.departmentId,
        completedSourceIds: completedIds,
        needsReviewSourceIds: needsReviewIds,
        sourceBookmarks: studyProgress?.sourceBookmarks || {},
        examDateTarget: examDateTarget.trim() || undefined,
        dailyMinutesTarget: Math.max(15, Number(dailyMinutesTarget) || 60),
        studyPlanItems: items,
        updatedAt: new Date().toISOString(),
      };
      const saved = await saveDiplomaStudyProgress(nextProgress);
      onPatchLocalState({ diplomaStudyProgress: saved });
      notify('success', `تم توليد جدول مذاكرة منظم (${items.length} مهام) وحفظه لحسابك.`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر توليد جدول المذاكرة.'));
    } finally {
      setGeneratingPlan(false);
    }
  };

  const handleTogglePlanItem = async (itemId: string) => {
    if (readOnlyDemo || !currentUserUid || !studyProgress) return;
    const nextItems = (studyProgress.studyPlanItems || []).map((it) =>
      it.id === itemId ? { ...it, done: !it.done } : it
    );
    const updated: DiplomaStudyProgress = {
      ...studyProgress,
      studyPlanItems: nextItems,
      updatedAt: new Date().toISOString(),
    };
    onPatchLocalState({ diplomaStudyProgress: updated });
    try {
      await saveDiplomaStudyProgress(updated);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر تحديث تقدم الخطة.'));
    }
  };

  const handlePrintLessonPlan = (plan: DiplomaLessonPlan) => {
    const winHtml = `
      <html dir="rtl" lang="ar"><head><title>${plan.lessonTitle}</title>
      <style>body{font-family:sans-serif;padding:24px;color:#0f172a;line-height:1.7}h1{font-size:20px;border-bottom:2px solid #0A192F;padding-bottom:8px}h3{font-size:14px;margin-top:14px;color:#9A721C}ul{margin:4px 0 8px 0;padding-right:20px}p{margin:4px 0}</style>
      </head><body>
      <h1>دفتر تحضير درس — التربية العملية</h1>
      <p><strong>الدرس:</strong> ${plan.lessonTitle} | <strong>المادة:</strong> ${plan.subject} | <strong>الصف:</strong> ${plan.gradeLevel} | <strong>الزمن:</strong> ${plan.durationMinutes} د</p>
      <h3>الأهداف المعرفية:</h3><ul>${plan.cognitiveObjectives.map((o) => `<li>${o}</li>`).join('')}</ul>
      <h3>الأهداف المهارية:</h3><ul>${plan.skillObjectives.map((o) => `<li>${o}</li>`).join('')}</ul>
      <h3>الأهداف الوجدانية:</h3><ul>${plan.affectiveObjectives.map((o) => `<li>${o}</li>`).join('')}</ul>
      <h3>التمهيد:</h3><p>${plan.warmUp}</p>
      <h3>استراتيجيات التدريس:</h3><p>${plan.teachingStrategies.join('، ')}</p>
      <h3>الوسائل التعليمية:</h3><p>${plan.teachingAids.join('، ')}</p>
      <h3>خطوات العرض:</h3><p>${plan.mainContentSteps}</p>
      <h3>التقويم:</h3><p>${plan.evaluationQuestions}</p>
      <h3>الواجب:</h3><p>${plan.homework}</p>
      </body></html>
    `;
    const blob = new Blob([winHtml], { type: 'text/html;charset=utf-8' });
    const url = URL.createObjectURL(blob);
    const a = document.createElement('a');
    a.href = url;
    a.download = `تحضير-${plan.lessonTitle.replace(/[\\/:*?"<>|]+/g, '-')}.html`;
    a.click();
    window.setTimeout(() => URL.revokeObjectURL(url), 1000);
    notify('success', 'تم تنزيل بطاقة تحضير الدرس جاهزة للطباعة (HTML/A4).');
  };

  return (
    <div className="space-y-5">
      {/* Sub-navigation inside Practicum & Study Plan */}
      <div className="flex flex-wrap items-center gap-2">
        {[
          { id: 'practicum' as const, label: 'التربية العملية وتحضير الدروس (بلوم)', icon: ClipboardList },
          { id: 'theorists' as const, label: 'موسوعة العلماء والنظريات التربوية', icon: GraduationCap },
          { id: 'study_plan' as const, label: 'خطة المذاكرة وتقدم المنهج', icon: Compass },
        ].map((item) => {
          const Icon = item.icon;
          const active = subMode === item.id;
          return (
            <button
              key={item.id}
              type="button"
              onClick={() => setSubMode(item.id)}
              className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold border transition-colors ${
                active
                  ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                  : 'bg-white dark:bg-[#0D1B30] border-slate-200 dark:border-slate-700 text-slate-700 dark:text-slate-300'
              }`}
            >
              <Icon className="w-3.5 h-3.5" />
              <span>{item.label}</span>
            </button>
          );
        })}
      </div>

      {/* 1) PRACTICUM LESSON PREP */}
      {subMode === 'practicum' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#C89B3C]" />
              <span>استوديو تحضير درس التربية العملية (الأهداف السلوكية)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              توليد دفتر تحضير احترافي متكامل وفق تصنيف بلوم (أهداف معرفية + مهارية + وجدانية + استراتيجيات + تقويم).
            </p>

            <form onSubmit={(e) => void handleGenerateLessonPrep(e)} className="space-y-3 text-xs">
              <div className="grid grid-cols-1 sm:grid-cols-2 gap-2.5">
                <div>
                  <label className="block font-semibold mb-1">مادة التخصص *</label>
                  <input
                    type="text"
                    required
                    value={prepSubject}
                    onChange={(e) => setPrepSubject(e.target.value)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">الصف الدراسي *</label>
                  <input
                    type="text"
                    required
                    value={prepGrade}
                    onChange={(e) => setPrepGrade(e.target.value)}
                    placeholder="الأول الإعدادي"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
              </div>

              <div className="grid grid-cols-1 sm:grid-cols-3 gap-2.5">
                <div className="sm:col-span-2">
                  <label className="block font-semibold mb-1">عنوان الدرس المراد تحضيره *</label>
                  <input
                    type="text"
                    required
                    value={prepTitle}
                    onChange={(e) => setPrepTitle(e.target.value)}
                    placeholder="مثال: كان وأخواتها / المعادلات الخطية / الجهاز الهضمي"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                  />
                </div>
                <div>
                  <label className="block font-semibold mb-1">زمن الحصة (دقيقة)</label>
                  <input
                    type="number"
                    min={15}
                    max={120}
                    value={prepDuration}
                    onChange={(e) => setPrepDuration(Number(e.target.value))}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                  />
                </div>
              </div>

              <button
                type="submit"
                disabled={generatingPrep}
                className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2.5 text-sm font-bold disabled:opacity-50"
              >
                {generatingPrep ? (
                  <Loader2 className="w-4 h-4 animate-spin" />
                ) : (
                  <Sparkles className="w-4 h-4" />
                )}
                <span>{generatingPrep ? 'جاري بناء التحضير...' : 'توليد وحفظ دفتر التحضير الآن'}</span>
              </button>
            </form>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
              دفاتر التحضير المحفوظة ({visiblePlans.length})
            </h3>
            {visiblePlans.length === 0 ? (
              <p className="text-xs text-slate-500 py-6 text-center">
                لم يتم إعداد دفاتر تحضير بعد. اكتب عنوان الدرس على اليمين ليتم بناؤه وحفظه خلال ثوانٍ.
              </p>
            ) : (
              <div className="space-y-3">
                {visiblePlans.map((plan) => {
                  const expanded = expandedPlanId === plan.id;
                  return (
                    <div
                      key={plan.id}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2.5"
                    >
                      <div className="flex flex-wrap items-start justify-between gap-2">
                        <div>
                          <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                            {plan.subject} · {plan.gradeLevel} · {plan.durationMinutes} دقيقة
                            {plan.ownerName ? ` · إعداد: ${plan.ownerName}` : ''}
                          </p>
                          <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                            {plan.lessonTitle}
                          </h4>
                        </div>
                        <div className="flex flex-wrap items-center gap-1.5 text-xs">
                          <button
                            type="button"
                            onClick={() => setExpandedPlanId(expanded ? null : plan.id)}
                            className="rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-bold"
                          >
                            {expanded ? 'إخفاء التفاصيل' : 'عرض التحضير'}
                          </button>
                          <button
                            type="button"
                            onClick={() => handlePrintLessonPlan(plan)}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-semibold"
                          >
                            <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
                            <span>تنزيل للطباعة</span>
                          </button>
                          {(plan.ownerUid === currentUserUid || effectiveRole !== 'member') && (
                            <button
                              type="button"
                              onClick={() =>
                                void deleteDiplomaLessonPlan(plan.id).then(() =>
                                  onPatchLocalState({
                                    diplomaLessonPlans: lessonPlans.filter((p) => p.id !== plan.id),
                                  })
                                )
                              }
                              className="p-1 text-slate-400 hover:text-red-600"
                              title="حذف"
                            >
                              <Trash2 className="w-3.5 h-3.5" />
                            </button>
                          )}
                        </div>
                      </div>

                      {expanded && (
                        <div className="pt-2 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs leading-relaxed">
                          <div className="grid grid-cols-1 md:grid-cols-3 gap-2">
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-2.5">
                              <p className="font-bold text-[#9A721C] dark:text-[#D4AF37] mb-1">الأهداف المعرفية:</p>
                              <ul className="list-disc pr-4 space-y-0.5">
                                {plan.cognitiveObjectives.map((o, i) => (
                                  <li key={i}>{o}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-2.5">
                              <p className="font-bold text-[#9A721C] dark:text-[#D4AF37] mb-1">الأهداف المهارية:</p>
                              <ul className="list-disc pr-4 space-y-0.5">
                                {plan.skillObjectives.map((o, i) => (
                                  <li key={i}>{o}</li>
                                ))}
                              </ul>
                            </div>
                            <div className="rounded-lg bg-slate-50 dark:bg-slate-900/60 p-2.5">
                              <p className="font-bold text-[#9A721C] dark:text-[#D4AF37] mb-1">الأهداف الوجدانية:</p>
                              <ul className="list-disc pr-4 space-y-0.5">
                                {plan.affectiveObjectives.map((o, i) => (
                                  <li key={i}>{o}</li>
                                ))}
                              </ul>
                            </div>
                          </div>

                          <p><strong>التمهيد:</strong> {plan.warmUp}</p>
                          <p><strong>استراتيجيات التدريس:</strong> {plan.teachingStrategies.join('، ')}</p>
                          <p><strong>الوسائل التعليمية:</strong> {plan.teachingAids.join('، ')}</p>
                          <p className="whitespace-pre-wrap"><strong>إجراءات السير في الدرس:</strong> {plan.mainContentSteps}</p>
                          <p><strong>التقويم الختامي:</strong> {plan.evaluationQuestions}</p>
                          <p><strong>الواجب المنزلي:</strong> {plan.homework}</p>

                          {tasks.length > 0 && (
                            <div className="pt-2 border-t border-slate-100 dark:border-slate-800 flex flex-wrap items-center gap-2">
                              <select
                                value={submitTargetTaskId || tasks[0]?.id || ''}
                                onChange={(e) => setSubmitTargetTaskId(e.target.value)}
                                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-xs"
                              >
                                {tasks.map((t) => (
                                  <option key={t.id} value={t.id}>
                                    تكليف: {t.title}
                                  </option>
                                ))}
                              </select>
                              <button
                                type="button"
                                disabled={submittingPlanId === plan.id}
                                onClick={() => void handleSubmitLessonPlanAsTask(plan)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-700 text-white px-3 py-1.5 text-xs font-bold"
                              >
                                <Send className="w-3 h-3" />
                                <span>تسليم التحضير كتكليف</span>
                              </button>
                            </div>
                          )}
                        </div>
                      )}
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        </div>
      )}

      {/* 2) EDUCATIONAL THEORISTS ENCYCLOPEDIA */}
      {subMode === 'theorists' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
          <div className="space-y-1">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Lightbulb className="w-5 h-5 text-[#C89B3C]" />
              <span>موسوعة العلماء والنظريات التربوية (مقارنات سريعة للامتحان)</span>
            </h2>
            <p className="text-xs text-slate-500 dark:text-slate-400">
              ابحث عن أي عالم أو نظرية (بياجيه، فيجوتسكي، بلوم، سكنر...) للحصول على ملخصه الدقيق، تطبيقاته، وفخاخه في البابل شيت.
            </p>
          </div>

          <div className="flex flex-wrap gap-2">
            {FAMOUS_THEORISTS.map((name) => (
              <button
                key={name}
                type="button"
                disabled={loadingTheorist}
                onClick={() => void handleLookupTheorist(name)}
                className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1.5 text-xs font-semibold hover:border-[#C89B3C]"
              >
                {name}
              </button>
            ))}
          </div>

          <div className="flex flex-wrap gap-2">
            <input
              type="text"
              value={theoristQuery}
              onChange={(e) => setTheoristQuery(e.target.value)}
              placeholder="اكتب اسم عالم تربوي أو نظرية (مثال: نظرية الجشطلت / أوزوبل)..."
              className="flex-1 min-w-[220px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3.5 py-2 text-sm"
            />
            <button
              type="button"
              disabled={loadingTheorist}
              onClick={() => void handleLookupTheorist()}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold disabled:opacity-50"
            >
              {loadingTheorist ? <Loader2 className="w-4 h-4 animate-spin" /> : <Sparkles className="w-4 h-4 text-[#D4AF37]" />}
              <span>عرض البطاقة العلمية</span>
            </button>
          </div>

          {theoristCard && (
            <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/30 dark:bg-amber-950/10 p-4 space-y-3 text-xs sm:text-sm">
              <div>
                <p className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
                  {theoristCard.category} · {theoristCard.theoryName}
                </p>
                <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                  {theoristCard.theoristName}
                </h3>
              </div>
              <div className="rounded-lg bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3">
                <p className="font-bold text-slate-900 dark:text-white mb-1">المبادئ والقوانين الأساسية:</p>
                <ul className="list-disc pr-4 space-y-1 text-xs text-slate-700 dark:text-slate-200">
                  {theoristCard.corePrinciples.map((p, i) => (
                    <li key={i}>{p}</li>
                  ))}
                </ul>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                <div className="rounded-lg bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3">
                  <p className="font-bold text-slate-900 dark:text-white mb-1">التطبيقات التربوية في الصف:</p>
                  <ul className="list-disc pr-4 space-y-1 text-xs text-slate-600 dark:text-slate-300">
                    {theoristCard.classroomApplications.map((a, i) => (
                      <li key={i}>{a}</li>
                    ))}
                  </ul>
                </div>
                <div className="rounded-lg bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 p-3 space-y-2">
                  <p className="font-bold text-slate-900 dark:text-white">مفاتيح الكلمات في الأسئلة:</p>
                  <p className="text-xs text-[#9A721C] dark:text-[#D4AF37] font-semibold">
                    {theoristCard.keyTerms.join(' · ')}
                  </p>
                  <div className="text-xs text-red-700 dark:text-red-300 space-y-1">
                    <strong>فخاخ امتحانية شائعة:</strong>
                    <ul className="list-disc pr-4 space-y-0.5">
                      {theoristCard.examTraps.map((trap, i) => (
                        <li key={i}>{trap}</li>
                      ))}
                    </ul>
                  </div>
                </div>
              </div>
            </div>
          )}
        </div>
      )}

      {/* 3) STUDY PLAN & SOURCE COMPLETION */}
      {subMode === 'study_plan' && (
        <div className="grid grid-cols-1 lg:grid-cols-12 gap-6 items-start">
          <div className="lg:col-span-5 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
            <h2 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <Calendar className="w-5 h-5 text-[#C89B3C]" />
              <span>مولّد جدول المذاكرة الشخصي ومتابعة الإنجاز</span>
            </h2>

            <div className="rounded-xl bg-slate-50 dark:bg-slate-900/60 p-3 space-y-1.5 text-xs">
              <div className="flex justify-between font-bold">
                <span>نسبة إنجاز مذكرات القسم</span>
                <span className="tabular-nums">
                  {sources.filter((s) => completedIds.includes(s.id)).length} / {sources.length}
                </span>
              </div>
              <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                <div
                  className="h-full bg-emerald-600 transition-all"
                  style={{
                    width: `${
                      sources.length > 0
                        ? Math.round(
                            (sources.filter((s) => completedIds.includes(s.id)).length / sources.length) *
                              100
                          )
                        : 0
                    }%`,
                  }}
                />
              </div>
              <p className="text-slate-500">
                بحاجة لمراجعة إضافية: {sources.filter((s) => needsReviewIds.includes(s.id)).length} مصدر
              </p>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 text-xs">
              <div>
                <label className="block font-semibold mb-1">موعد الامتحان المستهدف (اختياري)</label>
                <input
                  type="date"
                  value={examDateTarget}
                  onChange={(e) => setExamDateTarget(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
              <div>
                <label className="block font-semibold mb-1">الوقت المتاح يومياً (دقيقة)</label>
                <input
                  type="number"
                  min={15}
                  max={480}
                  value={dailyMinutesTarget}
                  onChange={(e) => setDailyMinutesTarget(Number(e.target.value))}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm tabular-nums"
                />
              </div>
            </div>

            <button
              type="button"
              disabled={generatingPlan}
              onClick={() => void handleGenerateStudyPlan()}
              className="w-full inline-flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2.5 text-sm font-bold disabled:opacity-50"
            >
              {generatingPlan ? (
                <Loader2 className="w-4 h-4 animate-spin" />
              ) : (
                <Sparkles className="w-4 h-4" />
              )}
              <span>{generatingPlan ? 'جاري تنظيم الخطة...' : 'توليد جدول مذاكرة ذكي (7 أيام)'}</span>
            </button>
          </div>

          <div className="lg:col-span-7 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
            <h3 className="text-base font-display font-bold text-slate-900 dark:text-white flex items-center gap-2">
              <BookOpen className="w-4 h-4 text-[#C89B3C]" />
              <span>خطة المذاكرة الأسبوعية ({planItems.filter((i) => i.done).length}/{planItems.length})</span>
            </h3>
            {planItems.length === 0 ? (
              <p className="text-xs text-slate-500 py-8 text-center">
                اضغط "توليد جدول مذاكرة ذكي" لبناء خطة يومية متدرجة بناءً على مقررات ومذكرات قسمك.
              </p>
            ) : (
              <div className="space-y-2">
                {planItems.map((it) => (
                  <button
                    key={it.id}
                    type="button"
                    onClick={() => void handleTogglePlanItem(it.id)}
                    className={`w-full text-right rounded-xl border p-3 flex items-center justify-between gap-3 transition-colors ${
                      it.done
                        ? 'border-emerald-300 dark:border-emerald-900 bg-emerald-50/50 dark:bg-emerald-950/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]'
                    }`}
                  >
                    <div className="flex items-start gap-2.5 min-w-0">
                      <span
                        className={`w-5 h-5 rounded-md border flex items-center justify-center shrink-0 mt-0.5 ${
                          it.done
                            ? 'bg-emerald-600 border-emerald-600 text-white'
                            : 'border-slate-400'
                        }`}
                      >
                        {it.done && <Check className="w-3.5 h-3.5" />}
                      </span>
                      <div className="min-w-0">
                        <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                          {it.dayLabel} · {it.courseName} · {it.minutes} دقيقة
                        </p>
                        <p
                          className={`text-xs sm:text-sm font-semibold ${
                            it.done ? 'line-through text-slate-400' : 'text-slate-900 dark:text-white'
                          }`}
                        >
                          {it.topic}
                        </p>
                      </div>
                    </div>
                    {it.done && <CheckCircle2 className="w-4 h-4 text-emerald-600 shrink-0" />}
                  </button>
                ))}
              </div>
            )}
          </div>
        </div>
      )}
    </div>
  );
};
