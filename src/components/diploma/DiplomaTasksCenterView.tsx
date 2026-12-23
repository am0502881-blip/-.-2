import React, { useMemo, useState } from 'react';
import {
  BookOpen,
  CheckCircle2,
  ClipboardCheck,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  History,
  Pencil,
  Plus,
  RotateCcw,
  Send,
  Trash2,
  Upload,
  X,
} from 'lucide-react';
import type {
  ContentRevisionEntry,
  DiplomaSource,
  DiplomaTask,
  DiplomaTaskScopeMode,
  DiplomaTaskSubmission,
  DiplomaTaskSubmissionStatus,
  DiplomaTaskType,
} from '../../types';
import {
  approveDiplomaTaskSubmission,
  confirmDiplomaTaskReceipt,
  deleteDiplomaTaskById,
  extractDiplomaSourceTextFromFile,
  logDiplomaActivity,
  makeId,
  requestDiplomaTaskRevision,
  saveDiplomaTask,
  saveDiplomaTaskSubmission,
} from '../../services/platformService';
import {
  canAccessCourse,
  canAccessScopedTask,
  hasDiplomaPerm,
  TASK_STATUS_META,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaTasksCenterViewProps {
  ctx: DiplomaSharedContext;
}

const TASK_TYPE_LABELS: Record<DiplomaTaskType, string> = {
  sheet: 'شيت تدريبي',
  assignment: 'تكليف وواجب',
  project: 'مشروع / تحضير درس',
  reading: 'قراءة وبحث',
};

export const DiplomaTasksCenterView: React.FC<DiplomaTasksCenterViewProps> = ({ ctx }) => {
  const [statusFilter, setStatusFilter] = useState<'all' | DiplomaTaskSubmissionStatus>('all');
  const [taskTypeFilter, setTaskTypeFilter] = useState<'all' | DiplomaTaskType>('all');
  const [subjectFilter, setSubjectFilter] = useState<string>('all');
  const [selectedTaskId, setSelectedTaskId] = useState<string | null>(null);

  // Task Builder & Editor Modal
  const [taskModalOpen, setTaskModalOpen] = useState(false);
  const [editingTask, setEditingTask] = useState<DiplomaTask | null>(null);
  const [tTitle, setTTitle] = useState('');
  const [tDesc, setTDesc] = useState('');
  const [tType, setTType] = useState<DiplomaTaskType>('sheet');
  const [tScopeMode, setTScopeMode] = useState<DiplomaTaskScopeMode>('specialization');
  const [tCourseId, setTCourseId] = useState('');
  const [tDeptId, setTDeptId] = useState('');
  const [tMultiDeptIds, setTMultiDeptIds] = useState<string[]>([]);
  const [tDueDate, setTDueDate] = useState('');
  const [tMaxScore, setTMaxScore] = useState(20);
  const [tWorkMode, setTWorkMode] = useState<'individual' | 'group'>('individual');
  const [tAttachmentUrl, setTAttachmentUrl] = useState('');
  const [tAttachmentDataUrl, setTAttachmentDataUrl] = useState<string | undefined>(undefined);
  const [tAttachmentFileName, setTAttachmentFileName] = useState<string | undefined>(undefined);
  const [tAttachmentFileMime, setTAttachmentFileMime] = useState<string | undefined>(undefined);
  const [tLibrarySectionFilter, setTLibrarySectionFilter] = useState<string>('all');
  const [tLinkedSourceIds, setTLinkedSourceIds] = useState<string[]>([]);

  // In-app PDF Preview Modal
  const [previewPdf, setPreviewPdf] = useState<{ title: string; url: string; fileName: string } | null>(null);

  // Student Submission State
  const [subNote, setSubNote] = useState('');
  const [subLink, setSubLink] = useState('');
  const [subFileDataUrl, setSubFileDataUrl] = useState<string | undefined>(undefined);
  const [subFileName, setSubFileName] = useState<string | undefined>(undefined);

  // Admin Review Modals
  const [revModalSub, setRevModalSub] = useState<DiplomaTaskSubmission | null>(null);
  const [revNotes, setRevNotes] = useState('');
  const [approveModalSub, setApproveModalSub] = useState<DiplomaTaskSubmission | null>(null);
  const [approveScore, setApproveScore] = useState<number>(20);
  const [approveFeedback, setApproveFeedback] = useState('');

  const [saving, setSaving] = useState(false);
  const [historyModalTask, setHistoryModalTask] = useState<DiplomaTask | null>(null);
  const [restoringRevision, setRestoringRevision] = useState(false);

  const canManageTasks = ctx.isOwner || hasDiplomaPerm(ctx, 'tasks');
  const accessibleCourses = useMemo(
    () => ctx.courses.filter((c) => canAccessCourse(ctx, c) && !c.archived),
    [ctx]
  );

  const baseVisibleTasks = useMemo(() => {
    return ctx.tasks.filter((t) => canAccessScopedTask(ctx, t));
  }, [ctx]);

  const visibleTasks = useMemo(() => {
    return baseVisibleTasks
      .filter((t) => (taskTypeFilter === 'all' ? true : t.taskType === taskTypeFilter))
      .filter((t) => {
        if (subjectFilter === 'all') return true;
        const matched = accessibleCourses.find((c) => c.id === subjectFilter);
        return (
          t.courseId === subjectFilter ||
          t.courseName === subjectFilter ||
          (matched ? t.courseName === matched.name : false)
        );
      });
  }, [baseVisibleTasks, taskTypeFilter, subjectFilter, accessibleCourses]);

  const activeTask = useMemo(
    () => visibleTasks.find((t) => t.id === selectedTaskId) || visibleTasks[0] || null,
    [visibleTasks, selectedTaskId]
  );

  const activeTaskLinkedSources = useMemo(() => {
    if (!activeTask?.linkedSourceIds?.length) return [] as DiplomaSource[];
    return activeTask.linkedSourceIds
      .map((sid) => ctx.sources.find((s) => s.id === sid))
      .filter((s): s is DiplomaSource => Boolean(s));
  }, [activeTask, ctx.sources]);

  const modalCourseLibrarySources = useMemo(() => {
    const course = accessibleCourses.find((c) => c.id === tCourseId);
    return ctx.sources.filter((s) => {
      if ((s.approvalStatus || 'approved') === 'rejected') return false;
      if (course) {
        return s.courseId === course.id || s.courseName === course.name;
      }
      return true;
    });
  }, [ctx.sources, accessibleCourses, tCourseId]);

  const modalCourseLibrarySections = useMemo(() => {
    const course = accessibleCourses.find((c) => c.id === tCourseId);
    const set = new Set<string>(course?.librarySections || []);
    modalCourseLibrarySources.forEach((s) => {
      if (s.folderSection?.trim()) set.add(s.folderSection.trim());
    });
    return Array.from(set);
  }, [accessibleCourses, tCourseId, modalCourseLibrarySources]);

  const modalFilteredLibrarySources = useMemo(() => {
    if (tLibrarySectionFilter === 'all') return modalCourseLibrarySources;
    return modalCourseLibrarySources.filter(
      (s) => (s.folderSection?.trim() || '') === tLibrarySectionFilter
    );
  }, [modalCourseLibrarySources, tLibrarySectionFilter]);

  const activeTaskSubmissions = useMemo(() => {
    if (!activeTask) return [];
    return ctx.taskSubmissions
      .filter((s) => s.taskId === activeTask.id)
      .filter((s) => (statusFilter === 'all' ? true : s.status === statusFilter));
  }, [ctx.taskSubmissions, activeTask, statusFilter]);

  const mySubmissionForActiveTask = useMemo(() => {
    if (!activeTask) return null;
    return (
      ctx.taskSubmissions.find(
        (s) => s.taskId === activeTask.id && s.uid === ctx.currentUserUid
      ) || null
    );
  }, [ctx.taskSubmissions, activeTask, ctx.currentUserUid]);

  const resetTaskModal = () => {
    setEditingTask(null);
    setTTitle('');
    setTDesc('');
    setTType(taskTypeFilter !== 'all' ? taskTypeFilter : 'sheet');
    setTScopeMode('specialization');
    setTCourseId(subjectFilter !== 'all' ? subjectFilter : '');
    setTDeptId(ctx.memberProfile?.departmentId || '');
    setTMultiDeptIds([]);
    setTDueDate('');
    setTMaxScore(20);
    setTWorkMode('individual');
    setTAttachmentUrl('');
    setTAttachmentDataUrl(undefined);
    setTAttachmentFileName(undefined);
    setTAttachmentFileMime(undefined);
    setTLinkedSourceIds([]);
    setTLibrarySectionFilter('all');
  };

  const openEditTaskModal = (t: DiplomaTask) => {
    setEditingTask(t);
    setTTitle(t.title);
    setTDesc(t.description || '');
    setTType(t.taskType);
    setTScopeMode(t.scopeMode || 'specialization');
    const matchedCourse =
      accessibleCourses.find((c) => c.id === t.courseId) ||
      accessibleCourses.find((c) => c.name === t.courseName);
    setTCourseId(matchedCourse?.id || '');
    setTDeptId(t.departmentId || '');
    setTMultiDeptIds(t.targetDepartmentIds || []);
    setTDueDate(t.dueDate || '');
    setTMaxScore(t.maxScore || 20);
    setTWorkMode(t.workMode || 'individual');
    setTAttachmentUrl(t.attachmentUrl || '');
    setTAttachmentDataUrl(t.attachmentDataUrl);
    setTAttachmentFileName(t.attachmentFileName);
    setTAttachmentFileMime(t.attachmentFileMime);
    setTLinkedSourceIds(t.linkedSourceIds || []);
    setTLibrarySectionFilter('all');
    setTaskModalOpen(true);
  };

  const handleUploadTaskPdf = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      ctx.notify('error', 'الحد الأقصى لحجم الملف هو 50 ميجابايت.');
      return;
    }

    const mime = file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : undefined);
    setTAttachmentFileName(file.name);
    setTAttachmentFileMime(mime);

    if (file.size <= 450000) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setTAttachmentDataUrl(reader.result);
          ctx.notify('success', `تم إرفاق "${file.name}" جاهزاً للنشر.`);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    setTAttachmentDataUrl(undefined);
    try {
      const extracted = await extractDiplomaSourceTextFromFile(file);
      if (extracted.extractedText) {
        setTDesc((prev) =>
          prev.trim()
            ? `${prev.trim()}\n\n=== محتوى ملف: ${file.name} ===\n${extracted.extractedText}`
            : extracted.extractedText
        );
        ctx.notify(
          'success',
          `تم استخراج نص "${file.name}" وإضافته لوصف التكليف تلقائياً (ولحفظ النسخة الأصلية الكبيرة يمكنك لصق رابط Google Drive).`
        );
      } else {
        ctx.notify(
          'info',
          extracted.warning || 'الملف يتجاوز 450 كيلوبايت — يمكنك إضافة رابط Google Drive في الخانة المجاورة.'
        );
      }
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error
          ? err.message
          : 'تعذر استخراج نص الملف — أضف رابط Google Drive في الخانة المجاورة.'
      );
    }
  };

  const handleSaveTask = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!tTitle.trim()) return;
    setSaving(true);
    try {
      const course = accessibleCourses.find((c) => c.id === tCourseId);
      const dept = ctx.departments.find((d) => d.id === tDeptId);
      const linkedSources = ctx.sources.filter((s) => tLinkedSourceIds.includes(s.id));
      const now = new Date().toISOString();
      const baseExisting = editingTask;
      const saved = await saveDiplomaTask({
        ...(baseExisting || {}),
        id: baseExisting ? baseExisting.id : makeId('dtsk'),
        departmentId:
          tScopeMode === 'shared'
            ? 'shared_diploma'
            : dept?.id || ctx.memberProfile?.departmentId || baseExisting?.departmentId || 'dept_general',
        departmentName:
          tScopeMode === 'shared'
            ? 'المقررات المشتركة'
            : dept?.name || ctx.memberProfile?.departmentName || baseExisting?.departmentName,
        scopeMode: tScopeMode,
        targetDepartmentIds: tScopeMode === 'multi_dept' ? tMultiDeptIds : undefined,
        courseId: course?.id,
        courseName: course?.name || baseExisting?.courseName || 'عام',
        title: tTitle.trim(),
        description: tDesc.trim() || undefined,
        taskType: tType,
        dueDate: tDueDate || undefined,
        maxScore: tMaxScore,
        allowLate: baseExisting?.allowLate ?? true,
        allowResubmit: baseExisting?.allowResubmit ?? true,
        workMode: tWorkMode,
        submissionMode: baseExisting?.submissionMode || 'any',
        publishStatus: baseExisting?.publishStatus || 'published',
        attachmentUrl: tAttachmentUrl.trim() || undefined,
        attachmentDataUrl: tAttachmentDataUrl,
        attachmentFileName: tAttachmentFileName,
        attachmentFileMime: tAttachmentFileMime,
        linkedSourceIds: linkedSources.length > 0 ? linkedSources.map((s) => s.id) : undefined,
        linkedSourceTitles: linkedSources.length > 0 ? linkedSources.map((s) => s.title) : undefined,
        createdByUid: baseExisting?.createdByUid || ctx.currentUserUid,
        createdByName: baseExisting?.createdByName || ctx.currentUserName,
        createdAt: baseExisting?.createdAt || now,
        updatedAt: now,
      });
      const existed = ctx.tasks.some((x) => x.id === saved.id);
      ctx.onPatchLocalState({
        diplomaTasks: existed
          ? ctx.tasks.map((x) => (x.id === saved.id ? saved : x))
          : [saved, ...ctx.tasks],
      });
      setSelectedTaskId(saved.id);
      setTaskModalOpen(false);
      resetTaskModal();
      ctx.notify(
        'success',
        existed ? `تم حفظ التعديلات على "${saved.title}" بنجاح.` : `تم نشر "${saved.title}" بنجاح.`
      );
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ التكليف.');
    } finally {
      setSaving(false);
    }
  };

  const handleUploadSubmissionFile = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      ctx.notify('error', 'الحد الأقصى لحجم الملف هو 50 ميجابايت.');
      return;
    }

    setSubFileName(file.name);
    if (file.size <= 450000) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSubFileDataUrl(reader.result);
          ctx.notify('success', `تم إرفاق ملف الحل "${file.name}".`);
        }
      };
      reader.readAsDataURL(file);
      return;
    }

    setSubFileDataUrl(undefined);
    try {
      const extracted = await extractDiplomaSourceTextFromFile(file);
      if (extracted.extractedText) {
        setSubNote((prev) =>
          prev.trim()
            ? `${prev.trim()}\n\n=== نص مرفق: ${file.name} ===\n${extracted.extractedText}`
            : extracted.extractedText
        );
        ctx.notify(
          'success',
          `تم استخراج نص "${file.name}" وإدراجه في إجابة التكليف تلقائياً (أضف رابط Drive إذا أردت إرسال النسخة الأصلية).`
        );
      } else {
        ctx.notify(
          'info',
          extracted.warning || 'الملف يتجاوز 450 كيلوبايت — يمكنك إرفاق رابط Drive للملف الكبير.'
        );
      }
    } catch (err) {
      ctx.notify(
        'error',
        err instanceof Error ? err.message : 'تعذر قراءة الملف المرفق.'
      );
    }
  };

  const handleStudentSubmitTask = async (mode: 'in_progress' | 'submit') => {
    if (!activeTask) return;
    const isPastDue =
      activeTask.dueDate && new Date(activeTask.dueDate).getTime() < Date.now();
    // CRITICAL INVARIANT: Student submit sets 'submitted' or 'late' ONLY — NEVER 'received' automatically!
    const nextStatus: DiplomaTaskSubmissionStatus =
      mode === 'in_progress' ? 'in_progress' : isPastDue ? 'late' : 'submitted';

    setSaving(true);
    try {
      const saved = await saveDiplomaTaskSubmission({
        uid: ctx.currentUserUid,
        taskId: activeTask.id,
        departmentId: activeTask.departmentId,
        displayName: ctx.currentUserName,
        status: nextStatus,
        note: subNote.trim() || undefined,
        link: subLink.trim() || undefined,
        attachmentDataUrl: subFileDataUrl,
        attachmentFileName: subFileName,
        resubmittedCount:
          (mySubmissionForActiveTask?.resubmittedCount || 0) +
          (mySubmissionForActiveTask?.status === 'needs_revision' ? 1 : 0),
        submittedAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      const exists = ctx.taskSubmissions.some(
        (s) => s.taskId === saved.taskId && s.uid === saved.uid
      );
      ctx.onPatchLocalState({
        diplomaTaskSubmissions: exists
          ? ctx.taskSubmissions.map((s) =>
              s.taskId === saved.taskId && s.uid === saved.uid ? saved : s
            )
          : [saved, ...ctx.taskSubmissions],
      });
      ctx.notify(
        'success',
        mode === 'in_progress'
          ? 'تم حفظ المسودة بحالة "قيد التنفيذ".'
          : 'تم تسليم التكليف بنجاح — في انتظار تأكيد الاستلام الصريح من المسؤول.'
      );
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ التسليم.');
    } finally {
      setSaving(false);
    }
  };

  const handleConfirmReceipt = async (sub: DiplomaTaskSubmission) => {
    const updated = await confirmDiplomaTaskReceipt({
      submission: sub,
      adminUid: ctx.currentUserUid,
      adminName: ctx.currentUserName,
    });
    ctx.onPatchLocalState({
      diplomaTaskSubmissions: ctx.taskSubmissions.map((s) =>
        s.taskId === updated.taskId && s.uid === updated.uid ? updated : s
      ),
    });
    void logDiplomaActivity({
      departmentId: sub.departmentId,
      actorUid: ctx.currentUserUid,
      actorName: ctx.currentUserName,
      actorRole: ctx.memberRole,
      action: 'تأكيد استلام تكليف',
      targetType: 'task_submission',
      targetId: `${sub.taskId}_${sub.uid}`,
      targetTitle: `${sub.displayName}`,
      afterSummary: 'تم تأكيد الاستلام صراحةً',
    });
    ctx.notify('success', `تم تأكيد استلام تسليم الطالب "${sub.displayName}".`);
  };

  const handleRequestRevisionSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!revModalSub || !revNotes.trim()) return;
    const updated = await requestDiplomaTaskRevision({
      submission: revModalSub,
      adminUid: ctx.currentUserUid,
      adminName: ctx.currentUserName,
      revisionNotes: revNotes.trim(),
    });
    ctx.onPatchLocalState({
      diplomaTaskSubmissions: ctx.taskSubmissions.map((s) =>
        s.taskId === updated.taskId && s.uid === updated.uid ? updated : s
      ),
    });
    setRevModalSub(null);
    setRevNotes('');
    ctx.notify('info', `تم إرسال ملاحظة التعديل للطالب "${updated.displayName}".`);
  };

  const handleApproveSubSubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!approveModalSub) return;
    const updated = await approveDiplomaTaskSubmission({
      submission: approveModalSub,
      adminUid: ctx.currentUserUid,
      adminName: ctx.currentUserName,
      score: approveScore,
      maxScore: activeTask?.maxScore,
      adminFeedback: approveFeedback.trim() || undefined,
    });
    ctx.onPatchLocalState({
      diplomaTaskSubmissions: ctx.taskSubmissions.map((s) =>
        s.taskId === updated.taskId && s.uid === updated.uid ? updated : s
      ),
    });
    setApproveModalSub(null);
    setApproveFeedback('');
    ctx.notify('success', `تم اعتماد وإتمام التكليف للطالب "${updated.displayName}".`);
  };

  return (
    <div className="space-y-5">
      {/* Header */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div>
          <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
            الشيتات والتكليفات التربوية (مقسمة حسب المادة والنوع)
          </h2>
          <p className="text-xs text-slate-500">
            كل مادة منفصلة بشيتاتها وتكليفاتها، مع إمكانية إرفاق الملازم والملفات مباشرة من المكتبة التعليمية.
          </p>
        </div>
        {canManageTasks && (
          <button
            type="button"
            onClick={() => {
              resetTaskModal();
              setTaskModalOpen(true);
            }}
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <Plus className="w-4 h-4 text-[#D4AF37]" />
            <span>نشر شيت / تكليف جديد</span>
          </button>
        )}
      </div>

      {/* Category & Subject Separation Filters */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
        <div className="flex flex-wrap items-center gap-1.5">
          {[
            { id: 'all' as const, label: `الكل (${baseVisibleTasks.length})` },
            {
              id: 'sheet' as const,
              label: `الشيتات التدريبية (${baseVisibleTasks.filter((x) => x.taskType === 'sheet').length})`,
            },
            {
              id: 'assignment' as const,
              label: `التكليفات والواجبات (${baseVisibleTasks.filter((x) => x.taskType === 'assignment').length})`,
            },
            {
              id: 'project' as const,
              label: `المشاريع والتحضير (${baseVisibleTasks.filter((x) => x.taskType === 'project').length})`,
            },
            {
              id: 'reading' as const,
              label: `القراءات والبحوث (${baseVisibleTasks.filter((x) => x.taskType === 'reading').length})`,
            },
          ].map((tab) => (
            <button
              key={tab.id}
              type="button"
              onClick={() => setTaskTypeFilter(tab.id)}
              className={`rounded-lg px-3 py-1.5 text-xs font-bold whitespace-nowrap transition-colors ${
                taskTypeFilter === tab.id
                  ? 'bg-[#0A192F] text-[#D4AF37]'
                  : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              {tab.label}
            </button>
          ))}
        </div>

        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          <button
            type="button"
            onClick={() => setSubjectFilter('all')}
            className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
              subjectFilter === 'all'
                ? 'bg-[#C89B3C] text-[#0A192F]'
                : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300'
            }`}
          >
            <span>كل المواد ({baseVisibleTasks.length})</span>
          </button>
          {accessibleCourses.map((c) => {
            const count = baseVisibleTasks.filter(
              (t) => t.courseId === c.id || t.courseName === c.name
            ).length;
            const active = subjectFilter === c.id;
            return (
              <button
                key={c.id}
                type="button"
                onClick={() => setSubjectFilter(c.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-1.5 text-xs font-bold whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-slate-100 dark:bg-slate-900 text-slate-600 dark:text-slate-300 hover:bg-slate-200 dark:hover:bg-slate-800'
                }`}
              >
                <span>{c.icon || '📘'}</span>
                <span>{c.name} ({count})</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Main Split */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-5 items-start">
        {/* Tasks List */}
        <div className="lg:col-span-4 space-y-2.5">
          {visibleTasks.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-500">
              لا توجد شيتات أو تكليفات مطابقة لهذه المادة حالياً.
            </div>
          ) : (
            visibleTasks.map((t) => {
              const mySub = ctx.taskSubmissions.find(
                (s) => s.taskId === t.id && s.uid === ctx.currentUserUid
              );
              const statusKey: DiplomaTaskSubmissionStatus = mySub?.status || 'not_started';
              const meta = TASK_STATUS_META[statusKey];
              const isSelected = activeTask?.id === t.id;
              return (
                <div
                  key={t.id}
                  onClick={() => setSelectedTaskId(t.id)}
                  className={`cursor-pointer rounded-2xl border p-4 space-y-2 transition-colors ${
                    isSelected
                      ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15'
                      : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]'
                  }`}
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        {TASK_TYPE_LABELS[t.taskType] || 'تكليف'} · {t.courseName} ·{' '}
                        {t.scopeMode === 'shared' ? 'مشترك' : t.scopeMode === 'multi_dept' ? 'تخصصات محددة' : t.departmentName || 'التخصص'}
                      </p>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {t.title}
                      </h4>
                    </div>
                    {canManageTasks && (
                      <div className="flex items-center gap-1 shrink-0">
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            openEditTaskModal(t);
                          }}
                          className="p-1 rounded-lg text-slate-500 hover:text-[#0A192F] dark:hover:text-[#D4AF37]"
                          title="تعديل الشيت أو استبدال ملف الـ PDF"
                        >
                          <Pencil className="w-3.5 h-3.5" />
                        </button>
                        <button
                          type="button"
                          onClick={(e) => {
                            e.stopPropagation();
                            void deleteDiplomaTaskById(t.id);
                            ctx.onPatchLocalState({
                              diplomaTasks: ctx.tasks.filter((x) => x.id !== t.id),
                            });
                          }}
                          className="p-1 rounded-lg text-rose-600 hover:bg-rose-50"
                          title="حذف"
                        >
                          <Trash2 className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>

                  <div className="flex items-center justify-between gap-2 text-[11px]">
                    <span className={`px-2 py-0.5 rounded-md font-bold ${meta.colorClass}`}>
                      {meta.label}
                    </span>
                    {t.dueDate && (
                      <span className="font-mono text-slate-500 tabular-nums">
                        {t.dueDate}
                      </span>
                    )}
                  </div>
                </div>
              );
            })
          )}
        </div>

        {/* Active Task Workspace */}
        <div className="lg:col-span-8 space-y-5">
          {activeTask && (
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-4">
              <div className="border-b border-slate-100 dark:border-slate-800 pb-4 flex flex-wrap items-start justify-between gap-2">
                <div>
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    {activeTask.courseName} · الدرجة العظمى: {activeTask.maxScore || 20} · النمط:{' '}
                    {activeTask.workMode === 'group' ? 'جماعي' : 'فردي'}
                  </p>
                  <h3 className="text-lg font-display font-bold text-slate-900 dark:text-white flex flex-wrap items-center gap-2">
                    <span>{activeTask.title}</span>
                    {((activeTask.versionNumber || 1) > 1 || (activeTask.revisionHistory?.length || 0) > 0) && (
                      <button
                        type="button"
                        onClick={() => setHistoryModalTask(activeTask)}
                        className="inline-flex items-center gap-1 rounded-lg bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-mono font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-200 dark:hover:bg-slate-700"
                        title="عرض تاريخ إصدارات التكليف"
                      >
                        <History className="w-3 h-3 text-[#C89B3C]" />
                        <span>v{activeTask.versionNumber || 1}</span>
                      </button>
                    )}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  {activeTask.dueDate && (
                    <div className="flex items-center gap-1.5 text-xs font-mono font-bold text-slate-600 dark:text-slate-300 tabular-nums">
                      <Clock className="w-4 h-4 text-[#C89B3C]" />
                      <span>آخر موعد: {activeTask.dueDate}</span>
                    </div>
                  )}
                  {canManageTasks && (
                    <button
                      type="button"
                      onClick={() => openEditTaskModal(activeTask)}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-bold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                    >
                      <Pencil className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>تعديل</span>
                    </button>
                  )}
                </div>
              </div>

              {activeTask.description && (
                <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                  {activeTask.description}
                </p>
              )}

              {/* Direct Uploaded PDF / Attachment on the Sheet/Task */}
              {(activeTask.attachmentDataUrl || activeTask.attachmentUrl) && (
                <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50/50 dark:bg-sky-950/20 p-3.5 flex flex-wrap items-center justify-between gap-2">
                  <div className="flex items-center gap-2 min-w-0">
                    <FileText className="w-4 h-4 text-[#C89B3C] shrink-0" />
                    <div className="min-w-0">
                      <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                        {activeTask.attachmentFileName || 'ملف الشيت / التكليف المرفق (PDF)'}
                      </p>
                      <p className="text-[10px] text-slate-500">ملف مرفق مباشرة بالشيت</p>
                    </div>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                    {activeTask.attachmentDataUrl &&
                      (activeTask.attachmentFileMime?.toLowerCase().includes('pdf') ||
                        activeTask.attachmentDataUrl.startsWith('data:application/pdf') ||
                        activeTask.attachmentFileName?.toLowerCase().endsWith('.pdf')) && (
                        <button
                          type="button"
                          onClick={() =>
                            setPreviewPdf({
                              title: activeTask.title,
                              url: activeTask.attachmentDataUrl!,
                              fileName:
                                activeTask.attachmentFileName || `${activeTask.title}.pdf`,
                            })
                          }
                          className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                        >
                          <Eye className="w-3 h-3" />
                          <span>معاينة PDF</span>
                        </button>
                      )}
                    {activeTask.attachmentDataUrl && (
                      <a
                        href={activeTask.attachmentDataUrl}
                        download={
                          activeTask.attachmentFileName ||
                          (activeTask.attachmentFileMime?.includes('pdf')
                            ? `${activeTask.title}.pdf`
                            : activeTask.title)
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[11px] font-bold"
                      >
                        <Download className="w-3 h-3 text-[#D4AF37]" />
                        <span>تنزيل</span>
                      </a>
                    )}
                    {activeTask.attachmentUrl && (
                      <a
                        href={activeTask.attachmentUrl}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-[11px] font-bold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>فتح الرابط</span>
                      </a>
                    )}
                  </div>
                </div>
              )}

              {/* Linked Library Files Pulled From Subject Library */}
              {(activeTaskLinkedSources.length > 0 || (activeTask.linkedSourceTitles && activeTask.linkedSourceTitles.length > 0)) && (
                <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-amber-950/15 p-3.5 space-y-2.5">
                  <div className="flex items-center justify-between gap-2">
                    <p className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                      <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                      <span>ملفات المكتبة المرفقة بهذا {TASK_TYPE_LABELS[activeTask.taskType] || 'التكليف'}</span>
                    </p>
                    <button
                      type="button"
                      onClick={() => ctx.navigateHubSection('libraries')}
                      className="text-[11px] font-bold text-sky-700 dark:text-sky-300 hover:underline"
                    >
                      فتح المكتبة ←
                    </button>
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-2 gap-2">
                    {activeTaskLinkedSources.length > 0
                      ? activeTaskLinkedSources.map((src) => (
                          <div
                            key={src.id}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-2.5 flex items-center justify-between gap-2 text-xs"
                          >
                            <div className="min-w-0">
                              <p className="font-bold text-slate-900 dark:text-white truncate">
                                {src.title}
                              </p>
                              <p className="text-[10px] text-slate-500 truncate">
                                {src.courseName}{src.folderSection ? ` · ${src.folderSection}` : ''}
                              </p>
                            </div>
                            <div className="flex items-center gap-1 shrink-0">
                              {src.fileDataUrl && (
                                <a
                                  href={src.fileDataUrl}
                                  download={src.title}
                                  className="inline-flex items-center gap-1 rounded-md bg-[#0A192F] text-white px-2 py-1 text-[10px] font-bold"
                                >
                                  <Download className="w-3 h-3 text-[#D4AF37]" />
                                  <span>تنزيل</span>
                                </a>
                              )}
                              {src.resourceLink && (
                                <a
                                  href={src.resourceLink}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-md border border-slate-300 dark:border-slate-700 px-2 py-1 text-[10px] font-bold"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>فتح</span>
                                </a>
                              )}
                            </div>
                          </div>
                        ))
                      : (activeTask.linkedSourceTitles || []).map((title, idx) => (
                          <div
                            key={idx}
                            className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-2.5 flex items-center gap-2 text-xs font-bold"
                          >
                            <FileText className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                            <span className="truncate">{title}</span>
                          </div>
                        ))}
                  </div>
                </div>
              )}

              {/* Student Submission Box */}
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-4 space-y-3">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <h4 className="text-xs font-bold text-slate-900 dark:text-white">
                    حالة تسليمك لهذا التكليف
                  </h4>
                  {(() => {
                    const st: DiplomaTaskSubmissionStatus =
                      mySubmissionForActiveTask?.status || 'not_started';
                    return (
                      <span
                        className={`px-2.5 py-1 rounded-lg text-[11px] font-bold ${TASK_STATUS_META[st].colorClass}`}
                      >
                        {TASK_STATUS_META[st].label}
                      </span>
                    );
                  })()}
                </div>

                {mySubmissionForActiveTask?.receivedAt && (
                  <p className="text-[11px] font-semibold text-indigo-700 dark:text-indigo-300">
                    تم تأكيد الاستلام بواسطة {mySubmissionForActiveTask.receivedByName} في{' '}
                    <span className="font-mono tabular-nums">
                      {mySubmissionForActiveTask.receivedAt.slice(0, 16).replace('T', ' ')}
                    </span>
                  </p>
                )}

                {mySubmissionForActiveTask?.revisionNotes && (
                  <div className="rounded-lg border border-orange-300 bg-orange-50/70 dark:bg-orange-950/30 p-2.5 text-xs text-orange-800 dark:text-orange-200">
                    <p className="font-bold">ملاحظة طلب التعديل:</p>
                    <p>{mySubmissionForActiveTask.revisionNotes}</p>
                  </div>
                )}

                {mySubmissionForActiveTask?.status === 'approved_completed' && (
                  <div className="rounded-lg border border-emerald-300 bg-emerald-50/70 dark:bg-emerald-950/30 p-2.5 text-xs text-emerald-800 dark:text-emerald-200">
                    <p className="font-bold tabular-nums">
                      تم الاعتماد والإكمال · الدرجة: {mySubmissionForActiveTask.score ?? '—'} /{' '}
                      {mySubmissionForActiveTask.maxScore || activeTask.maxScore || 20}
                    </p>
                    {mySubmissionForActiveTask.adminFeedback && (
                      <p className="mt-1">{mySubmissionForActiveTask.adminFeedback}</p>
                    )}
                  </div>
                )}

                <textarea
                  rows={2}
                  value={subNote}
                  onChange={(e) => setSubNote(e.target.value)}
                  placeholder="ملاحظاتك أو ملخص الإجابة..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />

                <div className="flex flex-wrap items-center gap-2">
                  <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold">
                    <Upload className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>{subFileName || 'إرفاق ملف الحل'}</span>
                    <input
                      type="file"
                      accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,image/*"
                      onChange={handleUploadSubmissionFile}
                      className="hidden"
                    />
                  </label>
                  <input
                    type="url"
                    dir="ltr"
                    value={subLink}
                    onChange={(e) => setSubLink(e.target.value)}
                    placeholder="أو رابط الملف على Drive (اختياري)"
                    className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                  />
                </div>

                <div className="flex flex-wrap items-center gap-2 pt-1">
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleStudentSubmitTask('in_progress')}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-bold"
                  >
                    حفظ كمسودة (قيد التنفيذ)
                  </button>
                  <button
                    type="button"
                    disabled={saving}
                    onClick={() => void handleStudentSubmitTask('submit')}
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                  >
                    <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>
                      {mySubmissionForActiveTask?.status === 'needs_revision'
                        ? 'إعادة إرسال التكليف بعد التعديل'
                        : 'إرسال وتسليم التكليف'}
                    </span>
                  </button>
                </div>
              </div>

              {/* Admin / Director Review & Explicit Receipt Queue */}
              {canManageTasks && (
                <div className="pt-4 border-t border-slate-200 dark:border-slate-800 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h4 className="text-sm font-bold text-slate-900 dark:text-white">
                      سجل تسليمات الطلاب وتأكيد الاستلام ({activeTaskSubmissions.length})
                    </h4>
                    <select
                      value={statusFilter}
                      onChange={(e) =>
                        setStatusFilter(e.target.value as 'all' | DiplomaTaskSubmissionStatus)
                      }
                      className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs font-semibold"
                    >
                      <option value="all">كل الحالات</option>
                      <option value="submitted">تم التسليم (بانتظار التأكيد)</option>
                      <option value="received">تم الاستلام</option>
                      <option value="needs_revision">يحتاج تعديل</option>
                      <option value="approved_completed">معتمد ومكتمل</option>
                      <option value="late">متأخر</option>
                    </select>
                  </div>

                  {activeTaskSubmissions.length === 0 ? (
                    <p className="text-xs text-slate-500 py-4 text-center">
                      لا توجد تسليمات مطابقة لهذا الفلتر بعد.
                    </p>
                  ) : (
                    <div className="space-y-2.5">
                      {activeTaskSubmissions.map((sub) => {
                        const meta = TASK_STATUS_META[sub.status] || TASK_STATUS_META.submitted;
                        return (
                          <div
                            key={`${sub.taskId}_${sub.uid}`}
                            className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2"
                          >
                            <div className="flex flex-wrap items-center justify-between gap-2">
                              <div>
                                <p className="text-xs font-bold text-slate-900 dark:text-white">
                                  {sub.displayName}
                                </p>
                                <p className="text-[10px] font-mono text-slate-500 tabular-nums">
                                  {sub.submittedAt.slice(0, 16).replace('T', ' ')}
                                </p>
                              </div>
                              <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${meta.colorClass}`}>
                                {meta.label}
                              </span>
                            </div>

                            {sub.note && (
                              <p className="text-xs text-slate-600 dark:text-slate-300">{sub.note}</p>
                            )}

                            <div className="flex flex-wrap items-center gap-2 pt-1">
                              {sub.attachmentDataUrl &&
                                (sub.attachmentDataUrl.startsWith('data:application/pdf') ||
                                  sub.attachmentFileName?.toLowerCase().endsWith('.pdf')) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPdf({
                                        title: `تسليم ${sub.displayName}`,
                                        url: sub.attachmentDataUrl!,
                                        fileName: sub.attachmentFileName || 'submission.pdf',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] px-2.5 py-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>معاينة PDF</span>
                                  </button>
                                )}
                              {sub.attachmentDataUrl && (
                                <a
                                  href={sub.attachmentDataUrl}
                                  download={sub.attachmentFileName || 'submission'}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                                >
                                  <Download className="w-3 h-3" />
                                  <span>تنزيل المرفق</span>
                                </a>
                              )}
                              {sub.link && (
                                <a
                                  href={sub.link}
                                  target="_blank"
                                  rel="noreferrer"
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300"
                                >
                                  <ExternalLink className="w-3 h-3" />
                                  <span>فتح الرابط</span>
                                </a>
                              )}

                              {/* EXPLICIT ADMIN RECEIPT CONFIRMATION */}
                              {(sub.status === 'submitted' || sub.status === 'late') && (
                                <button
                                  type="button"
                                  onClick={() => void handleConfirmReceipt(sub)}
                                  className="inline-flex items-center gap-1 rounded-lg bg-indigo-600 hover:bg-indigo-700 text-white px-3 py-1 text-[11px] font-bold"
                                >
                                  <ClipboardCheck className="w-3 h-3" />
                                  <span>تأكيد استلام التسليم</span>
                                </button>
                              )}

                              <button
                                type="button"
                                onClick={() => {
                                  setRevModalSub(sub);
                                  setRevNotes(sub.revisionNotes || '');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg border border-orange-300 text-orange-700 dark:text-orange-300 px-2.5 py-1 text-[11px] font-bold"
                              >
                                <RotateCcw className="w-3 h-3" />
                                <span>طلب تعديل</span>
                              </button>

                              <button
                                type="button"
                                onClick={() => {
                                  setApproveModalSub(sub);
                                  setApproveScore(activeTask.maxScore || 20);
                                  setApproveFeedback('');
                                }}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-3 py-1 text-[11px] font-bold"
                              >
                                <CheckCircle2 className="w-3 h-3" />
                                <span>اعتماد وإكمال</span>
                              </button>
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  )}
                </div>
              )}
            </div>
          )}
        </div>
      </div>

      {/* Create / Edit Task Modal */}
      {taskModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveTask}
            className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                {editingTask
                  ? `تعديل الشيت / التكليف: ${editingTask.title}`
                  : 'إنشاء ونشر شيت / تكليف جديد'}
              </h3>
              <button
                type="button"
                onClick={() => {
                  setTaskModalOpen(false);
                  resetTaskModal();
                }}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="grid grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">نطاق التكليف</label>
                <select
                  value={tScopeMode}
                  onChange={(e) => setTScopeMode(e.target.value as DiplomaTaskScopeMode)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="shared">مشترك (لجميع المسارات)</option>
                  <option value="specialization">خاص بتخصص محدد</option>
                  <option value="multi_dept">خاص بعدة تخصصات مختارة</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">المادة الدراسية</label>
                <select
                  value={tCourseId}
                  onChange={(e) => {
                    setTCourseId(e.target.value);
                    setTLibrarySectionFilter('all');
                    setTLinkedSourceIds([]);
                  }}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">عام</option>
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            {tScopeMode === 'specialization' && (
              <div>
                <label className="block text-xs font-semibold mb-1">التخصص المستهدف</label>
                <select
                  value={tDeptId}
                  onChange={(e) => setTDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {ctx.departments.filter((d) => !d.isShared).map((d) => (
                    <option key={d.id} value={d.id}>
                      {d.name}
                    </option>
                  ))}
                </select>
              </div>
            )}

            {tScopeMode === 'multi_dept' && (
              <div className="space-y-1">
                <label className="block text-xs font-semibold">اختر التخصصات المستهدفة</label>
                <div className="flex flex-wrap gap-2">
                  {ctx.departments.filter((d) => !d.isShared).map((d) => (
                    <label key={d.id} className="inline-flex items-center gap-1.5 text-xs">
                      <input
                        type="checkbox"
                        checked={tMultiDeptIds.includes(d.id)}
                        onChange={(e) =>
                          setTMultiDeptIds((prev) =>
                            e.target.checked ? [...prev, d.id] : prev.filter((id) => id !== d.id)
                          )
                        }
                      />
                      <span>{d.name}</span>
                    </label>
                  ))}
                </div>
              </div>
            )}

            <div>
              <label className="block text-xs font-semibold mb-1">عنوان الشيت / التكليف</label>
              <input
                required
                value={tTitle}
                onChange={(e) => setTTitle(e.target.value)}
                placeholder="مثال: شيت الفصل الثاني — نظريات التعلم"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">التعليمات والتفاصيل</label>
              <textarea
                rows={3}
                value={tDesc}
                onChange={(e) => setTDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">النوع</label>
                <select
                  value={tType}
                  onChange={(e) => setTType(e.target.value as DiplomaTaskType)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="sheet">شيت تدريبي</option>
                  <option value="assignment">تكليف وواجب</option>
                  <option value="project">مشروع / تحضير درس</option>
                  <option value="reading">قراءة وبحث</option>
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">الدرجة العظمى</label>
                <input
                  type="number"
                  min={1}
                  value={tMaxScore}
                  onChange={(e) => setTMaxScore(Number(e.target.value) || 20)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">النمط</label>
                <select
                  value={tWorkMode}
                  onChange={(e) => setTWorkMode(e.target.value as 'individual' | 'group')}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="individual">فردي</option>
                  <option value="group">جماعي</option>
                </select>
              </div>
            </div>

            {/* Pull / Attach Files From Subject Library */}
            <div className="rounded-xl border border-[#C89B3C]/50 bg-amber-50/40 dark:bg-slate-900/60 p-3.5 space-y-2.5">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <p className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-1.5">
                  <BookOpen className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>سحب وإرفاق ملفات من مكتبة المادة ({tLinkedSourceIds.length} محدد)</span>
                </p>
                {modalCourseLibrarySections.length > 0 && (
                  <select
                    value={tLibrarySectionFilter}
                    onChange={(e) => setTLibrarySectionFilter(e.target.value)}
                    className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[11px]"
                  >
                    <option value="all">كل أقسام المادة</option>
                    {modalCourseLibrarySections.map((sec) => (
                      <option key={sec} value={sec}>
                        قسم: {sec}
                      </option>
                    ))}
                  </select>
                )}
              </div>

              {modalFilteredLibrarySources.length === 0 ? (
                <p className="text-[11px] text-slate-500">
                  لا توجد ملفات في المكتبة لهذه المادة/القسم حالياً.
                </p>
              ) : (
                <div className="max-h-32 overflow-y-auto space-y-1.5 rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5">
                  {modalFilteredLibrarySources.map((src) => (
                    <label
                      key={src.id}
                      className="flex items-center justify-between gap-2 text-xs cursor-pointer"
                    >
                      <span className="flex items-center gap-2 min-w-0">
                        <input
                          type="checkbox"
                          checked={tLinkedSourceIds.includes(src.id)}
                          onChange={(e) =>
                            setTLinkedSourceIds((prev) =>
                              e.target.checked
                                ? [...prev, src.id]
                                : prev.filter((id) => id !== src.id)
                            )
                          }
                        />
                        <span className="truncate font-semibold">{src.title}</span>
                      </span>
                      <span className="text-[10px] text-slate-500 shrink-0">
                        {src.folderSection || src.courseName}
                      </span>
                    </label>
                  ))}
                </div>
              )}
            </div>

            {/* Direct PDF / File Upload on Sheet/Task */}
            <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 space-y-2.5">
              <p className="text-xs font-bold text-slate-900 dark:text-white">
                رفع ملف PDF مباشر للشيت / التكليف (اختياري)
              </p>
              <div className="flex flex-wrap items-center gap-2">
                <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold">
                  <Upload className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>
                    {tAttachmentDataUrl
                      ? `مرفق: ${tAttachmentFileName || 'ملف PDF'}`
                      : 'رفع ملف PDF / Word (حتى 50 ميجابايت)'}
                  </span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,image/*"
                    onChange={handleUploadTaskPdf}
                    className="hidden"
                  />
                </label>
                {tAttachmentDataUrl && (
                  <button
                    type="button"
                    onClick={() => {
                      setTAttachmentDataUrl(undefined);
                      setTAttachmentFileName(undefined);
                      setTAttachmentFileMime(undefined);
                    }}
                    className="text-[11px] font-bold text-rose-600 hover:underline"
                  >
                    إزالة الملف
                  </button>
                )}
                <input
                  type="url"
                  dir="ltr"
                  value={tAttachmentUrl}
                  onChange={(e) => setTAttachmentUrl(e.target.value)}
                  placeholder="أو رابط Drive للملفات الكبيرة"
                  className="flex-1 min-w-[180px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">آخر موعد للتسليم</label>
              <input
                type="date"
                value={tDueDate}
                onChange={(e) => setTDueDate(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => {
                  setTaskModalOpen(false);
                  resetTaskModal();
                }}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {saving
                  ? 'جاري الحفظ...'
                  : editingTask
                  ? 'حفظ تعديلات الشيت / التكليف'
                  : 'نشر الشيت / التكليف'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Revision Modal */}
      {revModalSub && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleRequestRevisionSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              طلب تعديل لتسليم: {revModalSub.displayName}
            </h3>
            <textarea
              required
              rows={3}
              value={revNotes}
              onChange={(e) => setRevNotes(e.target.value)}
              placeholder="اكتب التعديلات المطلوبة بوضوح ليتمكن الطالب من إعادة الإرسال..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevModalSub(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-orange-600 text-white text-xs font-semibold"
              >
                إرسال طلب التعديل
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Approve Modal */}
      {approveModalSub && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleApproveSubSubmit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              اعتماد وإتمام التكليف: {approveModalSub.displayName}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">
                الدرجة المستحقة (من {activeTask?.maxScore || 20})
              </label>
              <input
                type="number"
                min={0}
                max={activeTask?.maxScore || 100}
                value={approveScore}
                onChange={(e) => setApproveScore(Number(e.target.value) || 0)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">تغذية راجعة للطالب</label>
              <textarea
                rows={2}
                value={approveFeedback}
                onChange={(e) => setApproveFeedback(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setApproveModalSub(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-emerald-600 text-white text-xs font-semibold"
              >
                اعتماد وإتمام
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Task Revision History Modal */}
      {historyModalTask && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#C89B3C]" />
                  <span>سجل إصدارات التكليف: {historyModalTask.title}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  الإصدار الحالي: v{historyModalTask.versionNumber || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalTask(null)}
                className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
            <div className="overflow-y-auto space-y-2.5 pr-1 flex-1">
              {(historyModalTask.revisionHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  لا توجد إصدارات سابقة مسجلة لهذا التكليف بعد.
                </p>
              ) : (
                [...(historyModalTask.revisionHistory || [])]
                  .reverse()
                  .map((rev: ContentRevisionEntry, idx) => (
                    <div
                      key={`${rev.versionNumber}_${idx}`}
                      className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 space-y-1.5 text-xs"
                    >
                      <div className="flex items-center justify-between gap-2">
                        <span className="font-bold text-[#9A721C] dark:text-[#D4AF37] font-mono">
                          v{rev.versionNumber} · {rev.editorName}
                        </span>
                        <span className="text-[11px] font-mono text-slate-500 tabular-nums">
                          {rev.editedAt.slice(0, 16).replace('T', ' ')}
                        </span>
                      </div>
                      <p className="text-slate-700 dark:text-slate-200">{rev.summary}</p>
                      {canManageTasks && rev.snapshotJson && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={restoringRevision}
                            onClick={async () => {
                              setRestoringRevision(true);
                              try {
                                const parsed = JSON.parse(rev.snapshotJson) as Partial<DiplomaTask>;
                                const saved = await saveDiplomaTask({
                                  ...historyModalTask,
                                  title: parsed.title || historyModalTask.title,
                                  description:
                                    typeof parsed.description === 'string'
                                      ? parsed.description
                                      : historyModalTask.description,
                                  taskType: parsed.taskType || historyModalTask.taskType,
                                  courseName: parsed.courseName || historyModalTask.courseName,
                                  dueDate: parsed.dueDate ?? historyModalTask.dueDate,
                                  maxScore:
                                    typeof parsed.maxScore === 'number'
                                      ? parsed.maxScore
                                      : historyModalTask.maxScore,
                                  publishStatus:
                                    parsed.publishStatus || historyModalTask.publishStatus,
                                });
                                ctx.onPatchLocalState({
                                  diplomaTasks: ctx.tasks.map((x) =>
                                    x.id === saved.id ? saved : x
                                  ),
                                });
                                setHistoryModalTask(saved);
                                ctx.notify('success', `تمت استعادة الإصدار v${rev.versionNumber} بنجاح.`);
                              } catch (err) {
                                ctx.notify(
                                  'error',
                                  err instanceof Error ? err.message : 'تعذر استعادة الإصدار.'
                                );
                              } finally {
                                setRestoringRevision(false);
                              }
                            }}
                            className="inline-flex items-center gap-1 rounded-lg border border-sky-400 text-sky-700 dark:text-sky-300 px-2.5 py-1 text-[11px] font-bold hover:bg-sky-50 dark:hover:bg-sky-950/30"
                          >
                            <RotateCcw className="w-3 h-3" />
                            <span>استعادة هذا الإصدار</span>
                          </button>
                        </div>
                      )}
                    </div>
                  ))
              )}
            </div>
          </div>
        </div>
      )}
      {/* In-App PDF Preview Modal */}
      {previewPdf && (
        <div
          className="fixed inset-0 z-50 bg-slate-950/75 backdrop-blur-sm flex items-center justify-center p-4"
          onClick={() => setPreviewPdf(null)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-4xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-3 shadow-2xl"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                معاينة PDF: {previewPdf.title}
              </h3>
              <div className="flex items-center gap-2 shrink-0">
                <a
                  href={previewPdf.url}
                  download={previewPdf.fileName}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold"
                >
                  <Download className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>تنزيل PDF</span>
                </a>
                <button
                  type="button"
                  onClick={() => setPreviewPdf(null)}
                  className="p-1.5 rounded-lg border border-slate-300 dark:border-slate-700 text-slate-600 dark:text-slate-300"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <iframe
              src={previewPdf.url}
              title={previewPdf.title}
              className="w-full h-[72vh] rounded-xl border border-slate-200 dark:border-slate-700 bg-white"
            />
          </div>
        </div>
      )}
    </div>
  );
};
