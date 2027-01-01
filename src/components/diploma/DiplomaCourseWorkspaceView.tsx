import React, { useMemo, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  BookmarkPlus,
  BookOpen,
  CheckCircle2,
  ClipboardList,
  Copy,
  Edit3,
  ExternalLink,
  FileSpreadsheet,
  FileText,
  FolderInput,
  GripVertical,
  Layers,
  Paperclip,
  Plus,
  Search,
  ShieldCheck,
  Trash2,
  Video,
} from 'lucide-react';
import type {
  DiplomaContentApprovalStatus,
  DiplomaCourse,
  DiplomaLesson,
  DiplomaLessonAttachment,
  DiplomaUnit,
} from '../../types';
import {
  deleteDiplomaLessonById,
  deleteDiplomaUnitById,
  duplicateDiplomaLesson,
  duplicateDiplomaUnit,
  extractDiplomaSourceTextFromFile,
  logDiplomaActivity,
  makeId,
  moveDiplomaLessonToUnit,
  reorderDiplomaLessonsBatch,
  reorderDiplomaUnitsBatch,
  saveDiplomaLesson,
  saveDiplomaStudyProgress,
  saveDiplomaUnit,
  savePersonalLibraryItem,
  transitionDiplomaApprovalStatus,
} from '../../services/platformService';
import {
  APPROVAL_STATUS_LABELS,
  canAccessCourse,
  hasDiplomaPerm,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaCourseWorkspaceViewProps {
  ctx: DiplomaSharedContext;
  selectedCourseId: string | null;
  onSelectCourse: (courseId: string) => void;
}

export const DiplomaCourseWorkspaceView: React.FC<DiplomaCourseWorkspaceViewProps> = ({
  ctx,
  selectedCourseId,
  onSelectCourse,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [selectedUnitId, setSelectedUnitId] = useState<string | null>(null);
  const [selectedLessonId, setSelectedLessonId] = useState<string | null>(null);
  const [dragUnitId, setDragUnitId] = useState<string | null>(null);
  const [dragLessonId, setDragLessonId] = useState<string | null>(null);

  // Unit Modal
  const [unitModalOpen, setUnitModalOpen] = useState(false);
  const [editingUnit, setEditingUnit] = useState<DiplomaUnit | null>(null);
  const [unitTitle, setUnitTitle] = useState('');
  const [unitDesc, setUnitDesc] = useState('');
  const [unitApproval, setUnitApproval] = useState<DiplomaContentApprovalStatus>('approved');

  // Lesson Modal
  const [lessonModalOpen, setLessonModalOpen] = useState(false);
  const [editingLesson, setEditingLesson] = useState<DiplomaLesson | null>(null);
  const [lessonUnitId, setLessonUnitId] = useState('');
  const [lessonTitle, setLessonTitle] = useState('');
  const [lessonExplanation, setLessonExplanation] = useState('');
  const [lessonSummary, setLessonSummary] = useState('');
  const [lessonActivities, setLessonActivities] = useState('');
  const [lessonExercises, setLessonExercises] = useState('');
  const [lessonVideoLinks, setLessonVideoLinks] = useState('');
  const [lessonAttachments, setLessonAttachments] = useState<DiplomaLessonAttachment[]>([]);
  const [lessonLinkedTaskIds, setLessonLinkedTaskIds] = useState<string[]>([]);
  const [lessonLinkedExamIds, setLessonLinkedExamIds] = useState<string[]>([]);
  const [lessonApproval, setLessonApproval] = useState<DiplomaContentApprovalStatus>('approved');

  // Move Lesson Modal
  const [movingLesson, setMovingLesson] = useState<DiplomaLesson | null>(null);
  const [moveTargetUnitId, setMoveTargetUnitId] = useState('');

  const [saving, setSaving] = useState(false);

  const availableCourses = useMemo(
    () =>
      ctx.courses
        .filter((c) => canAccessCourse(ctx, c) && !c.archived)
        .sort((a, b) => a.sortOrder - b.sortOrder),
    [ctx]
  );

  const activeCourse: DiplomaCourse | null = useMemo(
    () =>
      availableCourses.find((c) => c.id === selectedCourseId) || availableCourses[0] || null,
    [availableCourses, selectedCourseId]
  );

  const canManageCourseContent = useMemo(() => {
    if (!activeCourse) return false;
    if (ctx.isOwner) return true;
    if (activeCourse.adminUid && activeCourse.adminUid === ctx.currentUserUid) return true;
    if (ctx.assignedCourseIds.includes(activeCourse.id)) return true;
    return hasDiplomaPerm(ctx, 'sources');
  }, [ctx, activeCourse]);

  const canApproveContent = ctx.isOwner || hasDiplomaPerm(ctx, 'content_approval');

  const courseUnits = useMemo(() => {
    if (!activeCourse) return [];
    const q = searchQuery.trim().toLowerCase();
    return ctx.units
      .filter((u) => u.courseId === activeCourse.id)
      .filter((u) => {
        if (canManageCourseContent || canApproveContent) return true;
        return u.approvalStatus === 'approved' || u.createdByUid === ctx.currentUserUid;
      })
      .filter((u) => {
        if (!q) return true;
        if (u.title.toLowerCase().includes(q) || (u.description || '').toLowerCase().includes(q)) {
          return true;
        }
        return ctx.lessons.some(
          (l) =>
            l.unitId === u.id &&
            (l.title.toLowerCase().includes(q) ||
              l.explanation.toLowerCase().includes(q) ||
              (l.summary || '').toLowerCase().includes(q))
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [ctx.units, ctx.lessons, activeCourse, searchQuery, canManageCourseContent, canApproveContent, ctx.currentUserUid]);

  const activeUnit = useMemo(
    () => courseUnits.find((u) => u.id === selectedUnitId) || courseUnits[0] || null,
    [courseUnits, selectedUnitId]
  );

  const unitLessons = useMemo(() => {
    if (!activeUnit) return [];
    const q = searchQuery.trim().toLowerCase();
    return ctx.lessons
      .filter((l) => l.unitId === activeUnit.id)
      .filter((l) => {
        if (canManageCourseContent || canApproveContent) return true;
        return l.approvalStatus === 'approved' || l.createdByUid === ctx.currentUserUid;
      })
      .filter((l) => {
        if (!q) return true;
        return (
          l.title.toLowerCase().includes(q) ||
          l.explanation.toLowerCase().includes(q) ||
          (l.summary || '').toLowerCase().includes(q)
        );
      })
      .sort((a, b) => a.sortOrder - b.sortOrder);
  }, [ctx.lessons, activeUnit, searchQuery, canManageCourseContent, canApproveContent, ctx.currentUserUid]);

  const activeLesson = useMemo(
    () => unitLessons.find((l) => l.id === selectedLessonId) || unitLessons[0] || null,
    [unitLessons, selectedLessonId]
  );

  const courseTasks = useMemo(
    () =>
      activeCourse
        ? ctx.tasks.filter(
            (t) =>
              t.courseId === activeCourse.id ||
              t.courseName === activeCourse.name ||
              (activeCourse.departmentIds.length > 0 &&
                activeCourse.departmentIds.includes(t.departmentId))
          )
        : [],
    [ctx.tasks, activeCourse]
  );

  const courseExams = useMemo(
    () =>
      activeCourse
        ? ctx.exams.filter(
            (ex) =>
              !ex.isPrivate &&
              (ex.courseId === activeCourse.id || ex.courseName === activeCourse.name)
          )
        : [],
    [ctx.exams, activeCourse]
  );

  const completedLessonIds = ctx.studyProgress?.completedSourceIds || [];
  const isLessonCompleted = activeLesson ? completedLessonIds.includes(activeLesson.id) : false;

  const parentTrackNames = useMemo(() => {
    if (!activeCourse) return 'مسارات الدبلومة';
    const names = ctx.tracks
      .filter((t) => activeCourse.trackIds.includes(t.id))
      .map((t) => t.name);
    return names.length > 0 ? names.join(' · ') : 'كل المسارات';
  }, [activeCourse, ctx.tracks]);

  const parentDeptNames = useMemo(() => {
    if (!activeCourse) return '';
    if (activeCourse.isShared) return 'المقررات التربوية المشتركة';
    const names = ctx.departments
      .filter((d) => activeCourse.departmentIds.includes(d.id))
      .map((d) => d.name);
    return names.length > 0 ? names.join(' · ') : 'التخصص';
  }, [activeCourse, ctx.departments]);

  const openNewUnitModal = () => {
    if (!activeCourse) return;
    setEditingUnit(null);
    setUnitTitle('');
    setUnitDesc('');
    setUnitApproval(ctx.isOwner || canApproveContent ? 'approved' : 'pending_review');
    setUnitModalOpen(true);
  };

  const openEditUnitModal = (u: DiplomaUnit) => {
    setEditingUnit(u);
    setUnitTitle(u.title);
    setUnitDesc(u.description || '');
    setUnitApproval(u.approvalStatus || 'approved');
    setUnitModalOpen(true);
  };

  const handleSaveUnit = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !unitTitle.trim()) return;
    setSaving(true);
    try {
      const saved = await saveDiplomaUnit({
        id: editingUnit?.id || makeId('dunt'),
        courseId: activeCourse.id,
        title: unitTitle.trim(),
        description: unitDesc.trim() || undefined,
        sortOrder: editingUnit?.sortOrder ?? courseUnits.length + 1,
        approvalStatus: unitApproval,
        createdByUid: editingUnit?.createdByUid || ctx.currentUserUid,
        createdByName: editingUnit?.createdByName || ctx.currentUserName,
        createdAt: editingUnit?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      const next = editingUnit
        ? ctx.units.map((u) => (u.id === saved.id ? saved : u))
        : [...ctx.units, saved];
      ctx.onPatchLocalState({ diplomaUnits: next });
      void logDiplomaActivity({
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: editingUnit ? 'تعديل وحدة دراسية' : 'إنشاء وحدة دراسية',
        targetType: 'unit',
        targetId: saved.id,
        targetTitle: saved.title,
        beforeSummary: editingUnit?.title,
        afterSummary: `${saved.title} (${APPROVAL_STATUS_LABELS[saved.approvalStatus]})`,
      });
      setSelectedUnitId(saved.id);
      setUnitModalOpen(false);
      ctx.notify('success', `تم حفظ الوحدة "${saved.title}".`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ الوحدة.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderUnits = async (ordered: DiplomaUnit[]) => {
    const withNewOrders = ordered.map((u, i) => ({ ...u, sortOrder: i + 1 }));
    const idSet = new Set(withNewOrders.map((u) => u.id));
    const merged = ctx.units.map((u) => withNewOrders.find((x) => x.id === u.id) || u);
    ctx.onPatchLocalState({ diplomaUnits: merged });
    await reorderDiplomaUnitsBatch(withNewOrders.filter((u) => idSet.has(u.id)));
  };

  const handleMoveUnitStep = async (unitId: string, dir: -1 | 1) => {
    const idx = courseUnits.findIndex((u) => u.id === unitId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= courseUnits.length) return;
    const copy = [...courseUnits];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    await handleReorderUnits(copy);
  };

  const handleDropUnit = async (targetUnitId: string) => {
    if (!dragUnitId || dragUnitId === targetUnitId) {
      setDragUnitId(null);
      return;
    }
    const fromIdx = courseUnits.findIndex((u) => u.id === dragUnitId);
    const toIdx = courseUnits.findIndex((u) => u.id === targetUnitId);
    setDragUnitId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...courseUnits];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await handleReorderUnits(copy);
  };

  const handleDuplicateUnit = async (u: DiplomaUnit) => {
    const relatedLessons = ctx.lessons
      .filter((l) => l.unitId === u.id)
      .sort((a, b) => a.sortOrder - b.sortOrder);
    const res = await duplicateDiplomaUnit(u, relatedLessons, courseUnits.length + 1);
    ctx.onPatchLocalState({
      diplomaUnits: [...ctx.units, res.unit],
      diplomaLessons: [...ctx.lessons, ...res.lessons],
    });
    setSelectedUnitId(res.unit.id);
    ctx.notify('success', `تم تكرار الوحدة "${u.title}" بجميع دروسها (${res.lessons.length}).`);
  };

  const handleDeleteUnit = async (u: DiplomaUnit) => {
    await deleteDiplomaUnitById(u.id, u.title);
    ctx.onPatchLocalState({
      diplomaUnits: ctx.units.filter((x) => x.id !== u.id),
      diplomaLessons: ctx.lessons.filter((l) => l.unitId !== u.id),
    });
    ctx.notify('info', `تم حذف الوحدة "${u.title}".`);
  };

  const openNewLessonModal = (targetUnit?: DiplomaUnit) => {
    const u = targetUnit || activeUnit;
    if (!activeCourse || !u) return;
    setEditingLesson(null);
    setLessonUnitId(u.id);
    setLessonTitle('');
    setLessonExplanation('');
    setLessonSummary('');
    setLessonActivities('');
    setLessonExercises('');
    setLessonVideoLinks('');
    setLessonAttachments([]);
    setLessonLinkedTaskIds([]);
    setLessonLinkedExamIds([]);
    setLessonApproval(ctx.isOwner || canApproveContent ? 'approved' : 'pending_review');
    setLessonModalOpen(true);
  };

  const openEditLessonModal = (l: DiplomaLesson) => {
    setEditingLesson(l);
    setLessonUnitId(l.unitId);
    setLessonTitle(l.title);
    setLessonExplanation(l.explanation || '');
    setLessonSummary(l.summary || '');
    setLessonActivities(l.activitiesText || '');
    setLessonExercises(l.exercisesText || '');
    setLessonVideoLinks((l.videoLinks || []).join('\n'));
    setLessonAttachments(l.attachments || []);
    setLessonLinkedTaskIds(l.linkedTaskIds || []);
    setLessonLinkedExamIds(l.linkedExamIds || []);
    setLessonApproval(l.approvalStatus || 'approved');
    setLessonModalOpen(true);
  };

  const handleUploadLessonAttachment = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    e.target.value = '';
    if (!file) return;
    if (file.size > 50 * 1024 * 1024) {
      ctx.notify('error', 'الحد الأقصى لحجم الملف هو 50 ميجابايت.');
      return;
    }

    const lower = file.name.toLowerCase();
    const kind: DiplomaLessonAttachment['kind'] = lower.endsWith('.pdf')
      ? 'pdf'
      : lower.endsWith('.doc') || lower.endsWith('.docx')
      ? 'word'
      : lower.endsWith('.ppt') || lower.endsWith('.pptx')
      ? 'presentation'
      : file.type.startsWith('image/')
      ? 'image'
      : 'link';

    if (file.size <= 450000) {
      const reader = new FileReader();
      reader.onload = () => {
        const dataUrl = typeof reader.result === 'string' ? reader.result : '';
        setLessonAttachments((prev) => [
          ...prev,
          {
            id: makeId('dattch'),
            title: file.name,
            kind,
            fileDataUrl: dataUrl,
            fileName: file.name,
            fileMime: file.type || (kind === 'pdf' ? 'application/pdf' : undefined),
          },
        ]);
        ctx.notify('success', `تم إرفاق "${file.name}" بالدرس بنجاح.`);
      };
      reader.readAsDataURL(file);
    }

    if (file.size > 450000 || kind === 'pdf' || kind === 'word' || kind === 'presentation') {
      try {
        const extracted = await extractDiplomaSourceTextFromFile(file);
        if (extracted.extractedText) {
          setLessonExplanation((prev) =>
            prev.trim()
              ? `${prev.trim()}\n\n=== محتوى مرفق: ${file.name} ===\n${extracted.extractedText}`
              : extracted.extractedText
          );
          if (file.size > 450000) {
            setLessonAttachments((prev) => [
              ...prev,
              {
                id: makeId('dattch'),
                title: `${file.name} (تم استخراج النص)`,
                kind,
                fileName: file.name,
                fileMime: file.type || (kind === 'pdf' ? 'application/pdf' : undefined),
              },
            ]);
          }
          ctx.notify(
            'success',
            `تم استخراج نص "${file.name}" وإضافته لمحتوى الدرس تلقائياً${
              file.size > 450000 ? ' (للملفات الكبيرة >450KB يمكنك أيضاً إضافة رابط Drive إذا رغبت)' : ''
            }.`
          );
        } else if (file.size > 450000) {
          ctx.notify('info', extracted.warning || 'تعذر استخراج نص الملف — أضف رابط Google Drive في الخانة أعلاه.');
        }
      } catch (err) {
        if (file.size > 450000) {
          ctx.notify(
            'error',
            err instanceof Error
              ? err.message
              : 'الملف يتجاوز 450 كيلوبايت وتعذر استخراج نصه تلقائياً — يمكنك إضافة رابط Drive.'
          );
        }
      }
    }
  };

  const handleSaveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!activeCourse || !lessonUnitId || !lessonTitle.trim()) return;
    setSaving(true);
    try {
      const vids = lessonVideoLinks
        .split('\n')
        .map((v) => v.trim())
        .filter(Boolean);
      const saved = await saveDiplomaLesson({
        id: editingLesson?.id || makeId('dlsn'),
        courseId: activeCourse.id,
        unitId: lessonUnitId,
        title: lessonTitle.trim(),
        sortOrder: editingLesson?.sortOrder ?? unitLessons.length + 1,
        approvalStatus: lessonApproval,
        explanation: lessonExplanation,
        summary: lessonSummary.trim() || undefined,
        activitiesText: lessonActivities.trim() || undefined,
        exercisesText: lessonExercises.trim() || undefined,
        videoLinks: vids,
        attachments: lessonAttachments,
        linkedTaskIds: lessonLinkedTaskIds,
        linkedExamIds: lessonLinkedExamIds,
        createdByUid: editingLesson?.createdByUid || ctx.currentUserUid,
        createdByName: editingLesson?.createdByName || ctx.currentUserName,
        createdAt: editingLesson?.createdAt || new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      const next = editingLesson
        ? ctx.lessons.map((l) => (l.id === saved.id ? saved : l))
        : [...ctx.lessons, saved];
      ctx.onPatchLocalState({ diplomaLessons: next });
      void logDiplomaActivity({
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: editingLesson ? 'تعديل درس تعليمي' : 'إنشاء درس تعليمي',
        targetType: 'lesson',
        targetId: saved.id,
        targetTitle: saved.title,
        afterSummary: `${activeCourse.name} · ${APPROVAL_STATUS_LABELS[saved.approvalStatus]}`,
      });
      setSelectedUnitId(saved.unitId);
      setSelectedLessonId(saved.id);
      setLessonModalOpen(false);
      ctx.notify('success', `تم حفظ الدرس "${saved.title}".`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ الدرس.');
    } finally {
      setSaving(false);
    }
  };

  const handleReorderLessons = async (ordered: DiplomaLesson[]) => {
    const withNewOrders = ordered.map((l, i) => ({ ...l, sortOrder: i + 1 }));
    const merged = ctx.lessons.map((l) => withNewOrders.find((x) => x.id === l.id) || l);
    ctx.onPatchLocalState({ diplomaLessons: merged });
    await reorderDiplomaLessonsBatch(withNewOrders);
  };

  const handleMoveLessonStep = async (lessonId: string, dir: -1 | 1) => {
    const idx = unitLessons.findIndex((l) => l.id === lessonId);
    const targetIdx = idx + dir;
    if (idx < 0 || targetIdx < 0 || targetIdx >= unitLessons.length) return;
    const copy = [...unitLessons];
    const [item] = copy.splice(idx, 1);
    copy.splice(targetIdx, 0, item);
    await handleReorderLessons(copy);
  };

  const handleDropLesson = async (targetLessonId: string) => {
    if (!dragLessonId || dragLessonId === targetLessonId) {
      setDragLessonId(null);
      return;
    }
    const fromIdx = unitLessons.findIndex((l) => l.id === dragLessonId);
    const toIdx = unitLessons.findIndex((l) => l.id === targetLessonId);
    setDragLessonId(null);
    if (fromIdx < 0 || toIdx < 0) return;
    const copy = [...unitLessons];
    const [moved] = copy.splice(fromIdx, 1);
    copy.splice(toIdx, 0, moved);
    await handleReorderLessons(copy);
  };

  const handleDuplicateLesson = async (l: DiplomaLesson) => {
    const cloned = await duplicateDiplomaLesson(l, unitLessons.length + 1);
    ctx.onPatchLocalState({ diplomaLessons: [...ctx.lessons, cloned] });
    setSelectedLessonId(cloned.id);
    ctx.notify('success', `تم تكرار الدرس "${l.title}".`);
  };

  const handleConfirmMoveLesson = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!movingLesson || !moveTargetUnitId) return;
    const nextOrder =
      ctx.lessons.filter((l) => l.unitId === moveTargetUnitId).length + 1;
    const updated = await moveDiplomaLessonToUnit(movingLesson, moveTargetUnitId, nextOrder);
    ctx.onPatchLocalState({
      diplomaLessons: ctx.lessons.map((l) => (l.id === updated.id ? updated : l)),
    });
    setSelectedUnitId(moveTargetUnitId);
    setSelectedLessonId(updated.id);
    setMovingLesson(null);
    ctx.notify('success', `تم نقل الدرس إلى الوحدة الجديدة بنجاح.`);
  };

  const handleDeleteLesson = async (l: DiplomaLesson) => {
    await deleteDiplomaLessonById(l.id, l.title);
    ctx.onPatchLocalState({ diplomaLessons: ctx.lessons.filter((x) => x.id !== l.id) });
    ctx.notify('info', `تم حذف الدرس "${l.title}".`);
  };

  const handleApprovalChange = async (
    collectionName: 'diplomaUnits' | 'diplomaLessons',
    docId: string,
    status: DiplomaContentApprovalStatus,
    title: string
  ) => {
    await transitionDiplomaApprovalStatus({
      collectionName,
      docId,
      approvalStatus: status,
      approverUid: ctx.currentUserUid,
      approverName: ctx.currentUserName,
    });
    if (collectionName === 'diplomaUnits') {
      ctx.onPatchLocalState({
        diplomaUnits: ctx.units.map((u) =>
          u.id === docId ? { ...u, approvalStatus: status } : u
        ),
      });
    } else {
      ctx.onPatchLocalState({
        diplomaLessons: ctx.lessons.map((l) =>
          l.id === docId ? { ...l, approvalStatus: status } : l
        ),
      });
    }
    void logDiplomaActivity({
      actorUid: ctx.currentUserUid,
      actorName: ctx.currentUserName,
      actorRole: ctx.memberRole,
      action: `تحديث حالة الاعتماد (${APPROVAL_STATUS_LABELS[status]})`,
      targetType: collectionName === 'diplomaUnits' ? 'unit' : 'lesson',
      targetId: docId,
      targetTitle: title,
    });
    ctx.notify('success', `تم تحديث حالة "${title}" إلى "${APPROVAL_STATUS_LABELS[status]}".`);
  };

  const handleBookmarkLesson = async (l: DiplomaLesson) => {
    const saved = await savePersonalLibraryItem({
      id: makeId('dplib'),
      ownerUid: ctx.currentUserUid,
      itemType: 'file_bookmark',
      title: `${activeCourse?.name || ''} — ${l.title}`,
      courseId: activeCourse?.id,
      courseName: activeCourse?.name,
      lessonId: l.id,
      noteText: l.summary || l.explanation.slice(0, 350),
      isFavorite: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    ctx.onPatchLocalState({ diplomaPersonalLibrary: [saved, ...ctx.personalLibrary] });
    ctx.notify('success', 'تم حفظ الدرس في مكتبتك الشخصية.');
  };

  const handleToggleLessonCompleted = async (l: DiplomaLesson) => {
    const current = ctx.studyProgress || {
      uid: ctx.currentUserUid,
      completedSourceIds: [],
      needsReviewSourceIds: [],
      sourceBookmarks: {},
      studyPlanItems: [],
      updatedAt: new Date().toISOString(),
    };
    const exists = current.completedSourceIds.includes(l.id);
    const nextIds = exists
      ? current.completedSourceIds.filter((id) => id !== l.id)
      : [...current.completedSourceIds, l.id];
    const saved = await saveDiplomaStudyProgress({ ...current, completedSourceIds: nextIds });
    ctx.onPatchLocalState({ diplomaStudyProgress: saved });
    ctx.notify(
      'success',
      exists ? 'تم إلغاء علامة الإتمام للدرس.' : 'تم تسجيل إتمام دراسة الدرس بنجاح!'
    );
  };

  if (availableCourses.length === 0) {
    return (
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center space-y-3">
        <BookOpen className="w-10 h-10 text-slate-400 mx-auto" />
        <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
          لا توجد مقررات متاحة في نطاقك حالياً
        </p>
        <button
          type="button"
          onClick={() => ctx.navigateHubSection('shared_courses')}
          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
        >
          <ArrowRight className="w-4 h-4 text-[#D4AF37]" />
          <span>العودة إلى المقررات</span>
        </button>
      </div>
    );
  }

  return (
    <div className="space-y-5">
      {/* Breadcrumb + Course Selector Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-1 min-w-0">
            <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] truncate">
              {parentTrackNames} · {parentDeptNames} · {activeCourse?.name}
              {activeUnit ? ` · ${activeUnit.title}` : ''}
              {activeLesson ? ` · ${activeLesson.title}` : ''}
            </p>
            <div className="flex flex-wrap items-center gap-2">
              <span className="text-xl">{activeCourse?.icon || '📘'}</span>
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                {activeCourse?.name}
              </h2>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <select
              value={activeCourse?.id || ''}
              onChange={(e) => {
                onSelectCourse(e.target.value);
                setSelectedUnitId(null);
                setSelectedLessonId(null);
              }}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-bold"
            >
              {availableCourses.map((c) => (
                <option key={c.id} value={c.id}>
                  {c.name}
                </option>
              ))}
            </select>
            {canManageCourseContent && (
              <button
                type="button"
                onClick={openNewUnitModal}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إضافة وحدة</span>
              </button>
            )}
          </div>
        </div>

        {/* Search inside units and lessons */}
        <div className="relative">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder="بحث سريع داخل وحدات ودروس هذا المقرر..."
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
          />
        </div>
      </div>

      {/* Ready Exams Quick Strip for this Course */}
      {activeCourse && courseExams.length > 0 && (
        <div className="rounded-2xl border border-[#C89B3C]/50 bg-[#0A192F] text-white px-4 py-3.5 flex flex-wrap items-center justify-between gap-3">
          <div className="space-y-0.5 min-w-0">
            <p className="text-xs sm:text-sm font-bold text-[#D4AF37] tabular-nums">
              امتحانات جاهزة للحل في «{activeCourse.name}»: {courseExams.length} امتحاناً
            </p>
            <p className="text-[11px] text-slate-300 tabular-nums">
              إجمالي الأسئلة في هذه الامتحانات:{' '}
              {courseExams.reduce((sum, ex) => sum + (ex.questions?.length || 0), 0)} سؤالاً
            </p>
          </div>
          <button
            type="button"
            onClick={() =>
              ctx.launchScopedExam({
                courseId: activeCourse.id,
                courseName: activeCourse.name,
              })
            }
            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] hover:opacity-95 px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
          >
            <span>فتح وحل امتحانات المقرر الآن</span>
          </button>
        </div>
      )}

      {/* 3-Column Curriculum Studio */}
      <div className="grid grid-cols-1 lg:grid-cols-12 gap-4 items-start">
        {/* Column 1: Units List */}
        <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
          <div className="flex items-center justify-between gap-2">
            <h3 className="text-sm font-bold text-slate-900 dark:text-white flex items-center gap-1.5">
              <Layers className="w-4 h-4 text-[#C89B3C]" />
              <span>الوحدات الدراسية ({courseUnits.length})</span>
            </h3>
            {canManageCourseContent && (
              <button
                type="button"
                onClick={openNewUnitModal}
                className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
              >
                + وحدة
              </button>
            )}
          </div>

          {courseUnits.length === 0 ? (
            <p className="text-xs text-slate-500 py-4 text-center">
              لا توجد وحدات مضافة لهذا المقرر بعد.
            </p>
          ) : (
            <div className="space-y-2">
              {courseUnits.map((u, idx) => {
                const isActive = activeUnit?.id === u.id;
                const lessonsCount = ctx.lessons.filter((l) => l.unitId === u.id).length;
                return (
                  <div
                    key={u.id}
                    draggable={canManageCourseContent}
                    onDragStart={() => setDragUnitId(u.id)}
                    onDragOver={(e) => e.preventDefault()}
                    onDrop={() => void handleDropUnit(u.id)}
                    className={`rounded-xl border p-3 transition-colors space-y-2 ${
                      isActive
                        ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15'
                        : 'border-slate-200 dark:border-slate-800 hover:border-[#C89B3C]/60'
                    }`}
                  >
                    <button
                      type="button"
                      onClick={() => {
                        setSelectedUnitId(u.id);
                        setSelectedLessonId(null);
                      }}
                      className="w-full text-right flex items-start justify-between gap-2"
                    >
                      <div className="flex items-start gap-2 min-w-0">
                        {canManageCourseContent && (
                          <GripVertical className="w-3.5 h-3.5 text-slate-400 mt-0.5 shrink-0 cursor-grab" />
                        )}
                        <div className="min-w-0">
                          <p className="text-xs font-bold text-slate-900 dark:text-white truncate">
                            {idx + 1}. {u.title}
                          </p>
                          <p className="text-[10px] text-slate-500 mt-0.5 tabular-nums">
                            {lessonsCount} درس · {APPROVAL_STATUS_LABELS[u.approvalStatus]}
                          </p>
                        </div>
                      </div>
                    </button>

                    {(canManageCourseContent || canApproveContent) && (
                      <div className="flex flex-wrap items-center gap-1 pt-1 border-t border-slate-100 dark:border-slate-800/70">
                        {canManageCourseContent && (
                          <>
                            <button
                              type="button"
                              onClick={() => openNewLessonModal(u)}
                              className="px-2 py-1 rounded-lg bg-[#0A192F] text-white text-[10px] font-bold"
                            >
                              + درس
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMoveUnitStep(u.id, -1)}
                              disabled={idx === 0}
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                              title="تحريك لأعلى"
                            >
                              <ArrowUp className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleMoveUnitStep(u.id, 1)}
                              disabled={idx === courseUnits.length - 1}
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                              title="تحريك لأسفل"
                            >
                              <ArrowDown className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => openEditUnitModal(u)}
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700"
                              title="تعديل"
                            >
                              <Edit3 className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDuplicateUnit(u)}
                              className="p-1 rounded-lg border border-slate-200 dark:border-slate-700"
                              title="تكرار الوحدة"
                            >
                              <Copy className="w-3 h-3" />
                            </button>
                            <button
                              type="button"
                              onClick={() => void handleDeleteUnit(u)}
                              className="p-1 rounded-lg border border-rose-200 text-rose-600"
                              title="حذف"
                            >
                              <Trash2 className="w-3 h-3" />
                            </button>
                          </>
                        )}
                        {canApproveContent && u.approvalStatus !== 'approved' && (
                          <button
                            type="button"
                            onClick={() =>
                              void handleApprovalChange('diplomaUnits', u.id, 'approved', u.title)
                            }
                            className="px-2 py-1 rounded-lg bg-emerald-600 text-white text-[10px] font-bold"
                          >
                            اعتماد
                          </button>
                        )}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}

          {/* Lessons inside active unit */}
          {activeUnit && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between gap-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  دروس الوحدة ({unitLessons.length})
                </h4>
                {canManageCourseContent && (
                  <button
                    type="button"
                    onClick={() => openNewLessonModal(activeUnit)}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[10px] font-bold"
                  >
                    <Plus className="w-3 h-3 text-[#D4AF37]" />
                    <span>درس جديد</span>
                  </button>
                )}
              </div>

              {unitLessons.length === 0 ? (
                <p className="text-[11px] text-slate-500 py-3 text-center">
                  لا توجد دروس داخل هذه الوحدة بعد.
                </p>
              ) : (
                <div className="space-y-1.5">
                  {unitLessons.map((l, idx) => {
                    const isActive = activeLesson?.id === l.id;
                    const done = completedLessonIds.includes(l.id);
                    return (
                      <div
                        key={l.id}
                        draggable={canManageCourseContent}
                        onDragStart={() => setDragLessonId(l.id)}
                        onDragOver={(e) => e.preventDefault()}
                        onDrop={() => void handleDropLesson(l.id)}
                        className={`rounded-xl border p-2.5 space-y-1.5 ${
                          isActive
                            ? 'border-[#0A192F] dark:border-[#D4AF37] bg-slate-50 dark:bg-slate-900'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => setSelectedLessonId(l.id)}
                          className="w-full text-right flex items-center justify-between gap-2"
                        >
                          <div className="flex items-center gap-1.5 min-w-0">
                            {done && <CheckCircle2 className="w-3.5 h-3.5 text-emerald-600 shrink-0" />}
                            <span className="text-xs font-bold text-slate-900 dark:text-white truncate">
                              {idx + 1}. {l.title}
                            </span>
                          </div>
                          <span className="text-[10px] text-slate-500 shrink-0">
                            {APPROVAL_STATUS_LABELS[l.approvalStatus]}
                          </span>
                        </button>

                        {(canManageCourseContent || canApproveContent) && (
                          <div className="flex flex-wrap items-center gap-1">
                            {canManageCourseContent && (
                              <>
                                <button
                                  type="button"
                                  onClick={() => void handleMoveLessonStep(l.id, -1)}
                                  disabled={idx === 0}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                                >
                                  <ArrowUp className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleMoveLessonStep(l.id, 1)}
                                  disabled={idx === unitLessons.length - 1}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700 disabled:opacity-40"
                                >
                                  <ArrowDown className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => openEditLessonModal(l)}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700"
                                  title="تعديل الدرس"
                                >
                                  <Edit3 className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDuplicateLesson(l)}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700"
                                  title="تكرار الدرس"
                                >
                                  <Copy className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => {
                                    setMovingLesson(l);
                                    setMoveTargetUnitId(
                                      courseUnits.find((u) => u.id !== l.unitId)?.id || l.unitId
                                    );
                                  }}
                                  className="p-1 rounded border border-slate-200 dark:border-slate-700"
                                  title="نقل لوحدة أخرى"
                                >
                                  <FolderInput className="w-3 h-3" />
                                </button>
                                <button
                                  type="button"
                                  onClick={() => void handleDeleteLesson(l)}
                                  className="p-1 rounded border border-rose-200 text-rose-600"
                                  title="حذف"
                                >
                                  <Trash2 className="w-3 h-3" />
                                </button>
                              </>
                            )}
                            {canApproveContent && l.approvalStatus !== 'approved' && (
                              <button
                                type="button"
                                onClick={() =>
                                  void handleApprovalChange(
                                    'diplomaLessons',
                                    l.id,
                                    'approved',
                                    l.title
                                  )
                                }
                                className="px-2 py-0.5 rounded bg-emerald-600 text-white text-[10px] font-bold"
                              >
                                اعتماد
                              </button>
                            )}
                          </div>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Column 2 & 3: Active Lesson Studio / Viewer */}
        <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-6 space-y-5">
          {!activeLesson ? (
            <div className="py-16 text-center space-y-3">
              <FileText className="w-10 h-10 text-slate-400 mx-auto" />
              <p className="text-sm font-bold text-slate-800 dark:text-slate-100">
                اختر درساً من القائمة أو أضف درساً جديداً لعرض محتواه الكامل
              </p>
              {canManageCourseContent && activeUnit && (
                <button
                  type="button"
                  onClick={() => openNewLessonModal(activeUnit)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  <Plus className="w-4 h-4 text-[#D4AF37]" />
                  <span>إضافة أول درس في الوحدة</span>
                </button>
              )}
            </div>
          ) : (
            <>
              <div className="flex flex-wrap items-start justify-between gap-3 border-b border-slate-100 dark:border-slate-800 pb-4">
                <div>
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    {activeUnit?.title} · حالة الاعتماد: {APPROVAL_STATUS_LABELS[activeLesson.approvalStatus]}
                  </p>
                  <h3 className="text-xl font-display font-bold text-slate-900 dark:text-white mt-0.5">
                    {activeLesson.title}
                  </h3>
                </div>
                <div className="flex flex-wrap items-center gap-2">
                  <button
                    type="button"
                    onClick={() => void handleToggleLessonCompleted(activeLesson)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-bold border whitespace-nowrap shrink-0 ${
                      isLessonCompleted
                        ? 'bg-emerald-600 text-white border-emerald-600'
                        : 'border-slate-300 dark:border-slate-700 text-slate-700 dark:text-slate-200'
                    }`}
                  >
                    <CheckCircle2 className="w-3.5 h-3.5" />
                    <span>{isLessonCompleted ? 'تمت دراسة الدرس' : 'تحديد كمكتمل'}</span>
                  </button>
                  <button
                    type="button"
                    onClick={() => void handleBookmarkLesson(activeLesson)}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 px-3 py-2 text-xs font-bold text-[#9A721C] dark:text-[#D4AF37] whitespace-nowrap shrink-0"
                  >
                    <BookmarkPlus className="w-3.5 h-3.5" />
                    <span>حفظ في مكتبتي الشخصية</span>
                  </button>
                  {canManageCourseContent && (
                    <button
                      type="button"
                      onClick={() => openEditLessonModal(activeLesson)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      <Edit3 className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>تعديل المحتوى</span>
                    </button>
                  )}
                </div>
              </div>

              {/* Explanation */}
              <div className="space-y-2">
                <h4 className="text-xs font-bold text-slate-800 dark:text-slate-200">
                  الشرح التربوي الكامل للدرس
                </h4>
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-slate-900/50 p-4 text-sm text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                  {activeLesson.explanation || 'لم يُكتب نص الشرح بعد.'}
                </div>
              </div>

              {activeLesson.summary && (
                <div className="space-y-2">
                  <h4 className="text-xs font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    الملخص المركز ونقاط الامتحان
                  </h4>
                  <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 p-4 text-xs text-slate-800 dark:text-slate-200 whitespace-pre-wrap leading-relaxed">
                    {activeLesson.summary}
                  </div>
                </div>
              )}

              {(activeLesson.activitiesText || activeLesson.exercisesText) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeLesson.activitiesText && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                        الأنشطة والتطبيقات التربوية
                      </h5>
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {activeLesson.activitiesText}
                      </p>
                    </div>
                  )}
                  {activeLesson.exercisesText && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1.5">
                      <h5 className="text-xs font-bold text-slate-900 dark:text-white">
                        التدريبات التقويمية للدرس
                      </h5>
                      <p className="text-xs text-slate-700 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                        {activeLesson.exercisesText}
                      </p>
                    </div>
                  )}
                </div>
              )}

              {/* Video Links & Attachments */}
              {((activeLesson.videoLinks && activeLesson.videoLinks.length > 0) ||
                (activeLesson.attachments && activeLesson.attachments.length > 0)) && (
                <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                  {activeLesson.videoLinks && activeLesson.videoLinks.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h5 className="text-xs font-bold flex items-center gap-1.5">
                        <Video className="w-4 h-4 text-[#C89B3C]" />
                        <span>روابط الفيديو والشرح المرئي</span>
                      </h5>
                      <div className="space-y-1.5">
                        {activeLesson.videoLinks.map((lnk, idx) => (
                          <a
                            key={idx}
                            href={lnk}
                            target="_blank"
                            rel="noreferrer"
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs text-sky-700 dark:text-sky-300 hover:underline truncate"
                          >
                            <span className="truncate font-mono" dir="ltr">
                              {lnk}
                            </span>
                            <ExternalLink className="w-3.5 h-3.5 shrink-0" />
                          </a>
                        ))}
                      </div>
                    </div>
                  )}

                  {activeLesson.attachments && activeLesson.attachments.length > 0 && (
                    <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2">
                      <h5 className="text-xs font-bold flex items-center gap-1.5">
                        <Paperclip className="w-4 h-4 text-[#C89B3C]" />
                        <span>مرفقات الدرس (PDF / Word / عروض)</span>
                      </h5>
                      <div className="space-y-1.5">
                        {activeLesson.attachments.map((att) => (
                          <div
                            key={att.id}
                            className="flex items-center justify-between gap-2 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 text-xs"
                          >
                            <span className="font-semibold truncate">{att.title}</span>
                            {att.fileDataUrl ? (
                              <a
                                href={att.fileDataUrl}
                                download={att.fileName || att.title}
                                className="text-[#9A721C] dark:text-[#D4AF37] font-bold shrink-0"
                              >
                                تنزيل
                              </a>
                            ) : att.url ? (
                              <a
                                href={att.url}
                                target="_blank"
                                rel="noreferrer"
                                className="text-sky-700 dark:text-sky-300 font-bold shrink-0"
                              >
                                فتح
                              </a>
                            ) : null}
                          </div>
                        ))}
                      </div>
                    </div>
                  )}
                </div>
              )}

              {/* Linked Tasks & Exams */}
              <div className="grid grid-cols-1 md:grid-cols-2 gap-4 pt-2 border-t border-slate-100 dark:border-slate-800">
                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold flex items-center gap-1.5">
                      <ClipboardList className="w-4 h-4 text-[#C89B3C]" />
                      <span>التكليفات المرتبطة بالدرس</span>
                    </h5>
                    <button
                      type="button"
                      onClick={() => ctx.navigateHubSection('tasks')}
                      className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                    >
                      مركز التكليفات
                    </button>
                  </div>
                  {courseTasks.filter(
                    (t) =>
                      t.lessonId === activeLesson.id ||
                      (activeLesson.linkedTaskIds || []).includes(t.id)
                  ).length === 0 ? (
                    <p className="text-[11px] text-slate-500">لا توجد تكليفات مربوطة مباشرة بهذا الدرس.</p>
                  ) : (
                    courseTasks
                      .filter(
                        (t) =>
                          t.lessonId === activeLesson.id ||
                          (activeLesson.linkedTaskIds || []).includes(t.id)
                      )
                      .map((t) => (
                        <div
                          key={t.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between"
                        >
                          <span className="font-semibold">{t.title}</span>
                          {t.dueDate && (
                            <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                              {t.dueDate}
                            </span>
                          )}
                        </div>
                      ))
                  )}
                </div>

                <div className="space-y-2">
                  <div className="flex items-center justify-between">
                    <h5 className="text-xs font-bold flex items-center gap-1.5">
                      <FileSpreadsheet className="w-4 h-4 text-[#C89B3C]" />
                      <span>الامتحانات المرتبطة بالدرس</span>
                    </h5>
                    <button
                      type="button"
                      onClick={() => ctx.navigateHubSection('exams')}
                      className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37] hover:underline"
                    >
                      مركز الامتحانات
                    </button>
                  </div>
                  {courseExams.filter(
                    (ex) =>
                      ex.lessonId === activeLesson.id ||
                      (activeLesson.linkedExamIds || []).includes(ex.id)
                  ).length === 0 ? (
                    <p className="text-[11px] text-slate-500">لا توجد امتحانات مربوطة مباشرة بهذا الدرس.</p>
                  ) : (
                    courseExams
                      .filter(
                        (ex) =>
                          ex.lessonId === activeLesson.id ||
                          (activeLesson.linkedExamIds || []).includes(ex.id)
                      )
                      .map((ex) => (
                        <div
                          key={ex.id}
                          className="rounded-lg border border-slate-200 dark:border-slate-800 px-3 py-2 text-xs flex items-center justify-between"
                        >
                          <span className="font-semibold">{ex.title}</span>
                          <span className="text-[10px] font-mono text-slate-500 tabular-nums">
                            {ex.questions.length} سؤال
                          </span>
                        </div>
                      ))
                  )}
                </div>
              </div>
            </>
          )}
        </div>
      </div>

      {/* Unit Modal */}
      {unitModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveUnit}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingUnit ? 'تعديل الوحدة الدراسية' : 'إنشاء وحدة دراسية جديدة'}
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">عنوان الوحدة</label>
              <input
                required
                value={unitTitle}
                onChange={(e) => setUnitTitle(e.target.value)}
                placeholder="مثال: الوحدة الأولى — الأسس الفلسفية للتربية"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">وصف مختصر</label>
              <textarea
                rows={2}
                value={unitDesc}
                onChange={(e) => setUnitDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">حالة النشر والاعتماد</label>
              <select
                value={unitApproval}
                onChange={(e) => setUnitApproval(e.target.value as DiplomaContentApprovalStatus)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              >
                <option value="draft">مسودة</option>
                <option value="pending_review">بانتظار المراجعة</option>
                {(ctx.isOwner || canApproveContent) && (
                  <option value="approved">معتمد ومنشور</option>
                )}
                <option value="archived">مؤرشف</option>
              </select>
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setUnitModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ الوحدة
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Lesson Studio Modal */}
      {lessonModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveLesson}
            className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {editingLesson ? 'تعديل محتوى الدرس' : 'إضافة درس جديد'}
            </h3>
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الوحدة التابع لها</label>
                <select
                  value={lessonUnitId}
                  onChange={(e) => setLessonUnitId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  {courseUnits.map((u) => (
                    <option key={u.id} value={u.id}>
                      {u.title}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">حالة الاعتماد</label>
                <select
                  value={lessonApproval}
                  onChange={(e) => setLessonApproval(e.target.value as DiplomaContentApprovalStatus)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="draft">مسودة</option>
                  <option value="pending_review">بانتظار المراجعة</option>
                  {(ctx.isOwner || canApproveContent) && (
                    <option value="approved">معتمد ومنشور</option>
                  )}
                  <option value="archived">مؤرشف</option>
                </select>
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">عنوان الدرس</label>
              <input
                required
                value={lessonTitle}
                onChange={(e) => setLessonTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">الشرح التفصيلي</label>
              <textarea
                rows={4}
                value={lessonExplanation}
                onChange={(e) => setLessonExplanation(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">الملخص وأهم النقاط</label>
              <textarea
                rows={2}
                value={lessonSummary}
                onChange={(e) => setLessonSummary(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الأنشطة التعليمية</label>
                <textarea
                  rows={2}
                  value={lessonActivities}
                  onChange={(e) => setLessonActivities(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">التدريبات</label>
                <textarea
                  rows={2}
                  value={lessonExercises}
                  onChange={(e) => setLessonExercises(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
            </div>

            <div>
              <label className="block text-xs font-semibold mb-1">روابط الفيديو (رابط في كل سطر)</label>
              <textarea
                rows={2}
                dir="ltr"
                value={lessonVideoLinks}
                onChange={(e) => setLessonVideoLinks(e.target.value)}
                placeholder="https://..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div className="space-y-2">
              <div className="flex items-center justify-between">
                <label className="text-xs font-semibold">مرفقات الدرس (PDF / Word / صور / عروض)</label>
                <label className="cursor-pointer inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold">
                  <Paperclip className="w-3 h-3" />
                  <span>إرفاق ملف</span>
                  <input
                    type="file"
                    accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,image/*"
                    onChange={handleUploadLessonAttachment}
                    className="hidden"
                  />
                </label>
              </div>
              {lessonAttachments.map((att) => (
                <div
                  key={att.id}
                  className="flex items-center justify-between text-xs border border-slate-200 dark:border-slate-700 rounded-lg px-2.5 py-1.5"
                >
                  <span className="truncate">{att.title}</span>
                  <button
                    type="button"
                    onClick={() =>
                      setLessonAttachments((prev) => prev.filter((x) => x.id !== att.id))
                    }
                    className="text-rose-600 font-bold"
                  >
                    حذف
                  </button>
                </div>
              ))}
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setLessonModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ الدرس
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Move Lesson Modal */}
      {movingLesson && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleConfirmMoveLesson}
            className="w-full max-w-sm rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              نقل الدرس إلى وحدة أخرى
            </h3>
            <p className="text-xs text-slate-500">{movingLesson.title}</p>
            <select
              value={moveTargetUnitId}
              onChange={(e) => setMoveTargetUnitId(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              {courseUnits.map((u) => (
                <option key={u.id} value={u.id}>
                  {u.title}
                </option>
              ))}
            </select>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setMovingLesson(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                نقل الدرس
              </button>
            </div>
          </form>
        </div>
      )}
    </div>
  );
};
