import React, { useState } from 'react';
import { ArrowLeft, CheckCircle2, ClipboardCheck, CloudUpload } from 'lucide-react';
import {
  ACTION_RESEARCH_CURR_COURSE_ID,
  ACTION_RESEARCH_CURR_COURSE_NAME,
  ACTION_RESEARCH_CURR_EXAM_COUNT,
  ACTION_RESEARCH_CURR_QUESTIONS,
  buildActionResearchCurrDiplomaBundle,
} from '../../data/actionResearchCurrQuestions';
import {
  saveDiplomaBankQuestion,
  saveDiplomaCourse,
  saveDiplomaExam,
} from '../../services/platformService';
import type { DiplomaBankQuestion } from '../../types';
import { hasDiplomaPerm, type DiplomaSharedContext } from './diplomaTypes';

interface ActionResearchCurrBundleBannerProps {
  ctx: DiplomaSharedContext;
  compact?: boolean;
  onPublished?: () => void;
  showOpenExamsButton?: boolean;
}

export const ActionResearchCurrBundleBanner: React.FC<ActionResearchCurrBundleBannerProps> = ({
  ctx,
  compact = false,
  onPublished,
  showOpenExamsButton = true,
}) => {
  const [importing, setImporting] = useState(false);
  const [statusText, setStatusText] = useState('');

  const canPublish = ctx.isOwner || hasDiplomaPerm(ctx, 'exams');
  const persisted = ctx.arcPersistedStatus;
  const persistedCourse = persisted
    ? persisted.courseSaved
    : ctx.courses.some((c) => c.id === ACTION_RESEARCH_CURR_COURSE_ID);
  const persistedExamsCount = persisted
    ? persisted.examsCount
    : ctx.exams.filter((e) => e.id.startsWith('dexm_arc_v1_')).length;
  const persistedQsCount = persisted
    ? persisted.questionsCount
    : ctx.questionBank.filter((q) => q.id.startsWith('dbkq_arc_')).length;

  const fullySavedInCloud =
    persistedCourse &&
    persistedExamsCount >= ACTION_RESEARCH_CURR_EXAM_COUNT &&
    persistedQsCount >= ACTION_RESEARCH_CURR_QUESTIONS.length;

  const handlePublishToCloud = async () => {
    if (importing || !canPublish) return;
    setImporting(true);
    setStatusText(`جاري تجهيز مقرر ${ACTION_RESEARCH_CURR_COURSE_NAME} (الغلاف + ص 2–13)...`);
    try {
      const allDeptIds = ctx.departments
        .filter((d) => !d.isShared && !d.archived)
        .map((d) => d.id);

      const rawCourses = ctx.rawDiplomaCourses || ctx.courses;
      const rawBank = ctx.rawDiplomaQuestionBank || ctx.questionBank;
      const rawExams = ctx.rawDiplomaExams || ctx.exams;

      const existingCourse = rawCourses.find((c) => c.id === ACTION_RESEARCH_CURR_COURSE_ID);
      const existingQCreatedAt = new Map(
        rawBank.filter((q) => q.id.startsWith('dbkq_arc_')).map((q) => [q.id, q.createdAt])
      );
      const existingExamCreatedAt = new Map(
        rawExams.filter((e) => e.id.startsWith('dexm_arc_v1_')).map((e) => [e.id, e.createdAt])
      );

      const bundle = buildActionResearchCurrDiplomaBundle({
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
      for (let i = 0; i < bundle.bankQuestions.length; i += 25) {
        const slice = bundle.bankQuestions.slice(i, i + 25).map((qObj) => {
          const prevCreatedAt = existingQCreatedAt.get(qObj.id);
          return prevCreatedAt ? { ...qObj, createdAt: prevCreatedAt } : qObj;
        });
        setStatusText(
          `جاري حفظ بنك الأسئلة لباقي الطلاب: ${Math.min(
            i + slice.length,
            bundle.bankQuestions.length
          )} / ${bundle.bankQuestions.length}`
        );
        const res = await Promise.all(slice.map((qObj) => saveDiplomaBankQuestion(qObj)));
        savedQs.push(...res);
      }

      const examsToSave = bundle.exams.map((exObj) => {
        const prevCreatedAt = existingExamCreatedAt.get(exObj.id);
        return prevCreatedAt ? { ...exObj, createdAt: prevCreatedAt } : exObj;
      });

      setStatusText(`جاري نشر الامتحانات في قاعدة البيانات (${examsToSave.length})...`);
      await Promise.all(examsToSave.map((exObj) => saveDiplomaExam(exObj)));

      const nextCourses = [
        courseToSave,
        ...rawCourses.filter((c) => c.id !== ACTION_RESEARCH_CURR_COURSE_ID),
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
        `تم الحفظ والنشر في السحابة: ${savedQs.length} سؤال موضوعي داخل ${examsToSave.length} امتحانات لمقرر ${ACTION_RESEARCH_CURR_COURSE_NAME}!`
      );
      onPublished?.();
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error
          ? err.message
          : `تعذر حفظ حزمة أسئلة ${ACTION_RESEARCH_CURR_COURSE_NAME}.`
      );
      setStatusText('');
    } finally {
      setImporting(false);
    }
  };

  const handleOpenExams = () => {
    if (ctx.onOpenActionResearchCurrExams) {
      ctx.onOpenActionResearchCurrExams();
    } else {
      ctx.launchScopedExam({
        courseId: ACTION_RESEARCH_CURR_COURSE_ID,
        courseName: ACTION_RESEARCH_CURR_COURSE_NAME,
      });
    }
  };

  const handleOpenInfographic = () => {
    if (ctx.onOpenBookletCourse) {
      ctx.onOpenBookletCourse(ACTION_RESEARCH_CURR_COURSE_ID);
    } else {
      ctx.navigateHubSection('booklet_infographic');
    }
  };

  return (
    <div
      className={`rounded-2xl border no-print ${
        fullySavedInCloud
          ? 'border-emerald-500/40 bg-[#0F2442] text-white'
          : 'border-[#C89B3C]/60 bg-[#0F2442] text-white'
      } ${compact ? 'px-4 py-3' : 'px-4 py-3.5 sm:px-5 sm:py-4'} flex flex-wrap items-center justify-between gap-3`}
    >
      <div className="space-y-1 min-w-0 flex-1">
        <p className="text-xs sm:text-sm font-bold text-[#D4AF37] flex items-center gap-1.5 flex-wrap">
          {fullySavedInCloud ? (
            <CheckCircle2 className="w-4 h-4 text-emerald-400 shrink-0" />
          ) : (
            <ClipboardCheck className="w-4 h-4 text-[#D4AF37] shrink-0" />
          )}
          <span>
            {ACTION_RESEARCH_CURR_COURSE_NAME} (مسار 2 / 431) —{' '}
            {ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال موضوعي + 5 مقالي ·{' '}
            {ACTION_RESEARCH_CURR_EXAM_COUNT} امتحانات
          </span>
        </p>
        <p className="text-[11px] text-slate-300 leading-relaxed tabular-nums">
          {importing ? (
            <span className="text-[#D4AF37] font-semibold">{statusText}</span>
          ) : fullySavedInCloud ? (
            'محفوظ ومنشور بالكامل لكل طلاب التربوي — 73 صواب وخطأ + 20 اختيار من متعدد + 5 أسئلة مقالية نموذجية.'
          ) : (
            `متاح الآن للحل الفوري (${persistedExamsCount}/${ACTION_RESEARCH_CURR_EXAM_COUNT} امتحانات · ${persistedQsCount}/${ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال محفوظ في السحابة لباقي الطلاب).`
          )}
        </p>
      </div>

      <div className="flex flex-wrap items-center gap-2 shrink-0">
        <button
          type="button"
          onClick={handleOpenInfographic}
          className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 bg-white/5 hover:bg-white/10 text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors"
        >
          <span>المذكرة والإنفوجرافيك (13 صورة)</span>
        </button>
        {showOpenExamsButton && (
          <button
            type="button"
            onClick={handleOpenExams}
            className="inline-flex items-center gap-1.5 rounded-xl border border-[#D4AF37]/60 bg-white/5 hover:bg-white/10 text-[#D4AF37] px-3.5 py-2 text-xs font-bold whitespace-nowrap transition-colors"
          >
            <span>حل الـ {ACTION_RESEARCH_CURR_QUESTIONS.length} سؤال</span>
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
                : 'حفظ ونشر المقرر لكل الطلاب'}
            </span>
          </button>
        )}
      </div>
    </div>
  );
};
