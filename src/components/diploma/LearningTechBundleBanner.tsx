import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, CloudUpload, Sparkles } from 'lucide-react';
import {
  buildLearningTechDiplomaBundle,
  LEARNING_TECH_APPS_QUESTIONS,
  LEARNING_TECH_COURSE_ID,
  LEARNING_TECH_EXAM_COUNT,
  LEARNING_TECH_MCQ_COUNT,
  LEARNING_TECH_TF_COUNT,
} from '../../data/learningTechAppsQuestions';
import {
  saveDiplomaBankQuestion,
  saveDiplomaCourse,
  saveDiplomaExam,
} from '../../services/platformService';
import type { DiplomaBankQuestion } from '../../types';
import { hasDiplomaPerm, type DiplomaSharedContext } from './diplomaTypes';

interface LearningTechBundleBannerProps {
  ctx: DiplomaSharedContext;
  compact?: boolean;
  onPublished?: () => void;
  showOpenExamsButton?: boolean;
}

export const LearningTechBundleBanner: React.FC<LearningTechBundleBannerProps> = ({
  ctx,
  compact = false,
  onPublished,
  showOpenExamsButton = true,
}) => {
  const [importing, setImporting] = useState(false);
  const [statusText, setStatusText] = useState('');

  const canPublish = ctx.isOwner || hasDiplomaPerm(ctx, 'exams');
  const persisted = ctx.ltaPersistedStatus;
  const persistedCourse = persisted ? persisted.courseSaved : ctx.courses.some((c) => c.id === LEARNING_TECH_COURSE_ID);
  const persistedExamsCount = persisted
    ? persisted.examsCount
    : ctx.exams.filter((e) => e.id.startsWith('dexm_lta_v2_')).length;
  const persistedQsCount = persisted
    ? persisted.questionsCount
    : ctx.questionBank.filter((q) => q.id.startsWith('dbkq_lta_')).length;

  const fullySavedInCloud =
    persistedCourse &&
    persistedExamsCount >= LEARNING_TECH_EXAM_COUNT &&
    persistedQsCount >= LEARNING_TECH_APPS_QUESTIONS.length;

  const handlePublishToCloud = async () => {
    if (importing || !canPublish) return;
    setImporting(true);
    setStatusText('جاري تجهيز مقرر تطبيقات تكنولوجيا التعلم بالكامل (ص 1–52)...');
    try {
      const allDeptIds = ctx.departments
        .filter((d) => !d.isShared && !d.archived)
        .map((d) => d.id);

      const rawCourses = ctx.rawDiplomaCourses || ctx.courses;
      const rawBank = ctx.rawDiplomaQuestionBank || ctx.questionBank;
      const rawExams = ctx.rawDiplomaExams || ctx.exams;

      const existingCourse = rawCourses.find((c) => c.id === LEARNING_TECH_COURSE_ID);
      const existingQCreatedAt = new Map(
        rawBank.filter((q) => q.id.startsWith('dbkq_lta_')).map((q) => [q.id, q.createdAt])
      );
      const existingExamCreatedAt = new Map(
        rawExams.filter((e) => e.id.startsWith('dexm_lta_v2_')).map((e) => [e.id, e.createdAt])
      );

      const bundle = buildLearningTechDiplomaBundle({
        createdByUid: ctx.currentUserUid,
        createdByName: ctx.currentUserName,
        isOwner: ctx.isOwner,
        departmentId: ctx.isOwner ? undefined : ctx.memberProfile?.departmentId,
        departmentName: ctx.isOwner ? undefined : ctx.memberProfile?.departmentName,
        allDepartmentIds: allDeptIds,
        trackId: ctx.isOwner ? undefined : ctx.tracks?.[0]?.id,
        publishOfficially: true,
      });

      const courseToSave = existingCourse
        ? { ...bundle.course, createdAt: existingCourse.createdAt }
        : bundle.course;
      await saveDiplomaCourse(courseToSave);

      const savedQs: DiplomaBankQuestion[] = [];
      for (let i = 0; i < bundle.bankQuestions.length; i += 15) {
        const slice = bundle.bankQuestions.slice(i, i + 15).map((qObj) => {
          const prevCreatedAt = existingQCreatedAt.get(qObj.id);
          return prevCreatedAt ? { ...qObj, createdAt: prevCreatedAt } : qObj;
        });
        setStatusText(
          `جاري حفظ بنك الأسئلة لباقي الطلاب: ${Math.min(i + slice.length, bundle.bankQuestions.length)} / ${bundle.bankQuestions.length}`
        );
        const res = await Promise.all(slice.map((qObj) => saveDiplomaBankQuestion(qObj)));
        savedQs.push(...res);
      }

      const examsToSave = bundle.exams.map((exObj) => {
        const prevCreatedAt = existingExamCreatedAt.get(exObj.id);
        return prevCreatedAt ? { ...exObj, createdAt: prevCreatedAt } : exObj;
      });

      for (let i = 0; i < examsToSave.length; i += 3) {
        const exSlice = examsToSave.slice(i, i + 3);
        setStatusText(
          `جاري نشر الامتحانات في قاعدة البيانات: ${Math.min(i + exSlice.length, examsToSave.length)} / ${examsToSave.length}`
        );
        await Promise.all(exSlice.map((exObj) => saveDiplomaExam(exObj)));
      }

      const nextCourses = [
        courseToSave,
        ...rawCourses.filter((c) => c.id !== LEARNING_TECH_COURSE_ID),
      ];
      const savedQIds = new Set(savedQs.map((x) => x.id));
      const nextBank = [...savedQs, ...rawBank.filter((x) => !savedQIds.has(x.id))];
      const savedExamIds = new Set(examsToSave.map((x) => x.id));
      const nextExams = [...examsToSave, ...rawExams.filter((x) => !savedExamIds.has(x.id))];

      ctx.onPatchLocalState({
        diplomaCourses: nextCourses,
        diplomaQuestionBank: nextBank,
        diplomaExams: nextExams,
      });

      setStatusText('');
      ctx.notify(
        'success',
        `تم الحفظ والنشر الفعلي في قاعدة البيانات: ${savedQs.length} سؤالاً فريداً (${LEARNING_TECH_TF_COUNT} صح وخطأ + ${LEARNING_TECH_MCQ_COUNT} اختر) داخل ${examsToSave.length} امتحاناً جاهزاً للحل لك ولكل طلاب التربوي!`
      );
      onPublished?.();
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error ? err.message : 'تعذر حفظ حزمة أسئلة تطبيقات تكنولوجيا التعلم.'
      );
      setStatusText('');
    } finally {
      setImporting(false);
    }
  };

  const handleOpenExams = () => {
    if (ctx.onOpenLearningTechExams) {
      ctx.onOpenLearningTechExams();
    } else {
      ctx.launchScopedExam({
        courseId: LEARNING_TECH_COURSE_ID,
        courseName: 'تطبيقات تكنولوجيا التعلم',
      });
    }
  };

  return (
    <div
      className={`rounded-2xl border no-print ${
        fullySavedInCloud
          ? 'border-emerald-500/40 bg-[#0A192F] text-white'
          : 'border-[#C89B3C]/70 bg-[#0A192F] text-white'
      } ${compact ? 'px-4 py-3' : 'px-4 py-3.5 sm:px-5 sm:py-4'} flex flex-wrap items-center justify-between gap-3`}
    >
      <div className="space-y-1 min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-bold text-[#D4AF37] flex items-center gap-1.5 flex-wrap">
          {fullySavedInCloud ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
          )}
          <span>
            تطبيقات تكنولوجيا التعلم — {LEARNING_TECH_APPS_QUESTIONS.length} سؤالاً فريداً ·{' '}
            {LEARNING_TECH_EXAM_COUNT} امتحاناً (منها امتحان المنهج الكامل المرتب)
          </span>
        </p>
        <p className="text-[11px] text-slate-300 leading-relaxed tabular-nums">
          {importing ? (
            <span className="text-[#D4AF37] font-semibold">{statusText}</span>
          ) : fullySavedInCloud ? (
            `محفوظ ومنشور بالكامل لكل طلاب التربوي (صح/خطأ + اختر + أكمل + بم تفسر + ما النتائج — ص 1–52 بدون تكرار).`
          ) : (
            `متاح الآن للمعاينة والحل الفوري هنا (${persistedExamsCount}/${LEARNING_TECH_EXAM_COUNT} امتحان · ${persistedQsCount}/${LEARNING_TECH_APPS_QUESTIONS.length} سؤال محفوظ في السحابة لباقي الطلاب).`
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={() => ctx.navigateHubSection('booklet_infographic')}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors"
        >
          <span>لوحات الإنفوجرافيك بخط اليد</span>
        </button>
        {showOpenExamsButton && (
          <button
            type="button"
            onClick={handleOpenExams}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-white/5 hover:bg-white/10 text-[#D4AF37] px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors"
          >
            <span>حل الـ {LEARNING_TECH_EXAM_COUNT} امتحاناً</span>
            <ArrowLeft className="w-3.5 h-3.5" />
          </button>
        )}
        {canPublish && (
          <button
            type="button"
            disabled={importing}
            onClick={() => void handlePublishToCloud()}
            className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap transition-colors disabled:opacity-60 ${
              fullySavedInCloud
                ? 'border border-emerald-400/50 text-emerald-300 hover:bg-emerald-500/10'
                : 'bg-[#C89B3C] text-[#0A192F] hover:opacity-95'
            }`}
          >
            <CloudUpload className="w-3.5 h-3.5" />
            <span>
              {importing
                ? 'جاري الحفظ والنشر...'
                : fullySavedInCloud
                ? 'إعادة مزامنة الكل'
                : 'حفظ ونشر لكل طلاب التربوي الآن'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
