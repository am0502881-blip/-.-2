import React, { useEffect, useMemo, useState } from 'react';
import {
  ArrowRight,
  BookmarkPlus,
  CheckCircle2,
  Clock,
  Download,
  ExternalLink,
  Eye,
  FileText,
  Flag,
  Folder,
  FolderLock,
  FolderPlus,
  Heart,
  History,
  Image as ImageIcon,
  Library,
  Lock,
  Pencil,
  Plus,
  RotateCcw,
  Search,
  ShieldCheck,
  Sparkles,
  Trash2,
  Upload,
  X,
  XCircle,
} from 'lucide-react';
import type {
  ContentRevisionEntry,
  DiplomaContentApprovalStatus,
  DiplomaCourse,
  DiplomaDocCategory,
  DiplomaPersonalLibraryItem,
  DiplomaSource,
} from '../../types';
import {
  deleteDiplomaSourceById,
  deletePersonalLibraryItemById,
  exportDiplomaStudyDocx,
  extractDiplomaSourceTextFromDataUrl,
  extractDiplomaSourceTextFromFile,
  fetchDiplomaFocusPoints,
  fetchPublishedPosterDecks,
  logDiplomaActivity,
  makeId,
  reviewDiplomaStudentSource,
  saveDiplomaCourse,
  saveDiplomaSource,
  savePersonalLibraryItem,
  sendScopedDiplomaNotification,
  submitDiplomaContentReport,
} from '../../services/platformService';
import { PublishedPostersGallery } from '../poster/PublishedPostersGallery';
import type { PublishedPosterDeck } from '../../types/poster';
import {
  APPROVAL_STATUS_LABELS,
  canAccessCourse,
  canAccessDepartment,
  doesDiplomaSourceMatchCourse,
  hasDiplomaPerm,
  isSourceExamEligible,
  type DiplomaSharedContext,
} from './diplomaTypes';

interface DiplomaLibrariesViewProps {
  ctx: DiplomaSharedContext;
}

const DOC_CATEGORY_LABELS: Record<DiplomaDocCategory, string> = {
  pdf_memo: 'ملزمة PDF / شيت',
  revision: 'مراجعة نهائية',
  lecture_notes: 'محاضرة مكتوبة',
  book: 'كتاب المقرر',
  summary: 'ملخص مركز',
  presentation: 'عرض تقديمي',
  drill: 'تدريبات وأسئلة',
  past_paper: 'امتحان سابق',
  question_bank_file: 'ملف بنك أسئلة',
};

const SUBJECT_ACCENT_COLORS = [
  { id: '#C89B3C', label: 'ذهبي أكاديمي' },
  { id: '#0EA5E9', label: 'أزرق سماوي' },
  { id: '#10B981', label: 'زمردي' },
  { id: '#8B5CF6', label: 'بنفسجي' },
  { id: '#F43F5E', label: 'وردي' },
  { id: '#F97316', label: 'برتقالي' },
];

const MAX_INLINE_FILE_BYTES = 450000;

function getDownloadFileName(s: Pick<DiplomaSource, 'title' | 'fileName' | 'fileMime'>): string {
  if (s.fileName?.trim()) return s.fileName.trim();
  const base = (s.title || 'ملف_تربوي').trim();
  if (s.fileMime?.includes('pdf') && !base.toLowerCase().endsWith('.pdf')) {
    return `${base}.pdf`;
  }
  return base;
}

function isPdfSource(s: Pick<DiplomaSource, 'fileDataUrl' | 'fileMime' | 'fileName'>): boolean {
  if (!s.fileDataUrl) return false;
  return Boolean(
    s.fileMime?.toLowerCase().includes('pdf') ||
      s.fileDataUrl.startsWith('data:application/pdf') ||
      s.fileName?.toLowerCase().endsWith('.pdf')
  );
}

export const DiplomaLibrariesView: React.FC<DiplomaLibrariesViewProps> = ({ ctx }) => {
  const [activeTab, setActiveTab] = useState<'course_library' | 'personal_library'>(
    'course_library'
  );
  const [searchQuery, setSearchQuery] = useState('');
  const [filterDeptId, setFilterDeptId] = useState<string>('all');
  const [filterCourseId] = useState<string>('all');
  const [filterCategory, setFilterCategory] = useState<string>('all');
  const [filterApproval] = useState<string>('all');

  // 2-Step Library Navigation: Step 1 (Subject cards) -> Step 2 (Selected Subject & its Sections)
  const [selectedSubjectKey, setSelectedSubjectKey] = useState<string | null>(null);
  const [selectedSectionName, setSelectedSectionName] = useState<string>('all');

  // Step 1: Add & Edit Subject Modals
  const [addSubjectOpen, setAddSubjectOpen] = useState(false);
  const [newSubjectName, setNewSubjectName] = useState('');
  const [newSubjectDesc, setNewSubjectDesc] = useState('');
  const [newSubjectIcon, setNewSubjectIcon] = useState('📘');
  const [newSubjectAccent, setNewSubjectAccent] = useState('#C89B3C');
  const [newSubjectDeptId, setNewSubjectDeptId] = useState('');

  const [editSubjectTarget, setEditSubjectTarget] = useState<LibrarySubjectEntry | null>(null);
  const [editSubjName, setEditSubjName] = useState('');
  const [editSubjDesc, setEditSubjDesc] = useState('');
  const [editSubjIcon, setEditSubjIcon] = useState('📘');
  const [editSubjAccent, setEditSubjAccent] = useState('#C89B3C');
  const [editSubjDeptId, setEditSubjDeptId] = useState('');

  // Step 2: Add & Rename Section Inside Subject
  const [newSectionInput, setNewSectionInput] = useState('');
  const [savingSection, setSavingSection] = useState(false);
  const [renamingSection, setRenamingSection] = useState<string | null>(null);
  const [renameSectionValue, setRenameSectionValue] = useState('');

  // Add Source Modal
  const [addSourceOpen, setAddSourceOpen] = useState(false);
  const [srcTitle, setSrcTitle] = useState('');
  const [srcCourseId, setSrcCourseId] = useState('');
  const [srcDeptId, setSrcDeptId] = useState('');
  const [srcFolderSection, setSrcFolderSection] = useState('');
  const [srcCategory, setSrcCategory] = useState<DiplomaDocCategory>('pdf_memo');
  const [srcText, setSrcText] = useState('');
  const [srcLink, setSrcLink] = useState('');
  const [srcFileDataUrl, setSrcFileDataUrl] = useState<string | undefined>(undefined);
  const [srcFileName, setSrcFileName] = useState<string | undefined>(undefined);
  const [srcFileMime, setSrcFileMime] = useState<string | undefined>(undefined);
  const [srcApproval, setSrcApproval] = useState<DiplomaContentApprovalStatus>('approved');
  const [srcApprovedForExams, setSrcApprovedForExams] = useState<boolean>(true);

  // Full Edit / Move / Replace File Modal
  const [editSourceTarget, setEditSourceTarget] = useState<DiplomaSource | null>(null);
  const [editSrcTitle, setEditSrcTitle] = useState('');
  const [editSrcCourseId, setEditSrcCourseId] = useState('');
  const [editSrcDeptId, setEditSrcDeptId] = useState('');
  const [editSrcFolderSection, setEditSrcFolderSection] = useState('');
  const [editSrcCategory, setEditSrcCategory] = useState<DiplomaDocCategory>('pdf_memo');
  const [editSrcText, setEditSrcText] = useState('');
  const [editSrcLink, setEditSrcLink] = useState('');
  const [editSrcFileDataUrl, setEditSrcFileDataUrl] = useState<string | undefined>(undefined);
  const [editSrcFileName, setEditSrcFileName] = useState<string | undefined>(undefined);
  const [editSrcFileMime, setEditSrcFileMime] = useState<string | undefined>(undefined);
  const [editSrcApproval, setEditSrcApproval] = useState<DiplomaContentApprovalStatus>('approved');
  const [editSrcApprovedForExams, setEditSrcApprovedForExams] = useState<boolean>(true);
  const [extractingEditFile, setExtractingEditFile] = useState(false);

  // In-App PDF Preview Modal
  const [previewPdf, setPreviewPdf] = useState<{ title: string; url: string; fileName: string } | null>(null);

  const [showOnlyMyUploads, setShowOnlyMyUploads] = useState<boolean>(false);
  const [rejectModalSource, setRejectModalSource] = useState<DiplomaSource | null>(null);
  const [rejectReasonInput, setRejectReasonInput] = useState<string>('');
  const [revisionModalSource, setRevisionModalSource] = useState<DiplomaSource | null>(null);
  const [revisionNoteInput, setRevisionNoteInput] = useState<string>('');
  const [resubmitModalSource, setResubmitModalSource] = useState<DiplomaSource | null>(null);
  const [resubmitTitle, setResubmitTitle] = useState<string>('');
  const [resubmitText, setResubmitText] = useState<string>('');
  const [resubmitLink, setResubmitLink] = useState<string>('');
  const [reviewBusyId, setReviewBusyId] = useState<string | null>(null);
  const [extractingId, setExtractingId] = useState<string | null>(null);
  const [expandedSourceId, setExpandedSourceId] = useState<string | null>(null);
  const [historyModalSource, setHistoryModalSource] = useState<DiplomaSource | null>(null);
  const [restoringRevision, setRestoringRevision] = useState(false);

  // Personal Library Modal
  const [personalModalOpen, setPersonalModalOpen] = useState(false);
  const [personalTitle, setPersonalTitle] = useState('');
  const [personalCourseName, setPersonalCourseName] = useState('');
  const [personalNote, setPersonalNote] = useState('');
  const [personalUrl, setPersonalUrl] = useState('');

  // Report Content Modal
  const [reportTarget, setReportTarget] = useState<DiplomaSource | null>(null);
  const [reportReason, setReportReason] = useState('خطأ علمي أو نقص في الصفحات');
  const [reportDetails, setReportDetails] = useState('');

  const [extractingFile, setExtractingFile] = useState(false);
  const [extractingTextId, setExtractingTextId] = useState<string | null>(null);
  const [saving, setSaving] = useState(false);
  const [publishedPosters, setPublishedPosters] = useState<PublishedPosterDeck[]>([]);

  const canManageSources = ctx.isOwner || hasDiplomaPerm(ctx, 'sources');
  const canApproveContent = ctx.isOwner || hasDiplomaPerm(ctx, 'content_approval');

  const canManageExams = ctx.isOwner || hasDiplomaPerm(ctx, 'exams');

  useEffect(() => {
    let active = true;
    void fetchPublishedPosterDecks('diploma')
      .then((list) => {
        if (!active) return;
        setPublishedPosters(
          list.filter(
            (p) =>
              p.sharedWithDiploma &&
              (!p.departmentId || canAccessDepartment(ctx, p.departmentId))
          )
        );
      })
      .catch(() => {});
    return () => {
      active = false;
    };
  }, [ctx.sources.length, ctx.currentUserUid]);

  const accessibleCourses = useMemo(
    () => ctx.courses.filter((c) => canAccessCourse(ctx, c) && !c.archived),
    [ctx]
  );

  const pendingReviewQueue = useMemo(() => {
    if (!canManageSources && !canApproveContent) return [];
    return ctx.sources.filter(
      (s) =>
        (s.approvalStatus || 'approved') === 'pending_review' &&
        (!s.departmentId || canAccessDepartment(ctx, s.departmentId))
    );
  }, [ctx, canManageSources, canApproveContent]);

  const myUploadsCount = useMemo(
    () => ctx.sources.filter((s) => s.createdByUid === ctx.currentUserUid).length,
    [ctx.sources, ctx.currentUserUid]
  );

  const baseAccessibleSources = useMemo(() => {
    return ctx.sources
      .filter((s) => {
        if (s.departmentId && !canAccessDepartment(ctx, s.departmentId)) return false;
        if (showOnlyMyUploads && s.createdByUid !== ctx.currentUserUid) return false;
        const status = s.approvalStatus || 'approved';
        if (!canManageSources && !canApproveContent && status !== 'approved' && s.createdByUid !== ctx.currentUserUid) {
          return false;
        }
        return true;
      })
      .filter((s) =>
        filterDeptId === 'all'
          ? true
          : filterDeptId === 'shared'
          ? !s.departmentId || s.departmentId === 'dept_general'
          : s.departmentId === filterDeptId
      )
      .filter((s) => (filterCourseId === 'all' ? true : s.courseId === filterCourseId || s.courseName === filterCourseId))
      .filter((s) => (filterCategory === 'all' ? true : s.docCategory === filterCategory))
      .filter((s) => (filterApproval === 'all' ? true : (s.approvalStatus || 'approved') === filterApproval));
  }, [ctx, filterDeptId, filterCourseId, filterCategory, filterApproval, canManageSources, canApproveContent, showOnlyMyUploads]);

  const visibleSources = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    if (!q) return baseAccessibleSources;
    return baseAccessibleSources.filter(
      (s) =>
        s.title.toLowerCase().includes(q) ||
        s.courseName.toLowerCase().includes(q) ||
        (s.folderSection || '').toLowerCase().includes(q) ||
        (s.bookName || '').toLowerCase().includes(q) ||
        (s.extractedText || '').toLowerCase().includes(q)
    );
  }, [baseAccessibleSources, searchQuery]);

  interface LibrarySubjectEntry {
    key: string;
    course?: DiplomaCourse;
    courseId: string;
    courseName: string;
    icon: string;
    description?: string;
    isShared: boolean;
    departmentLabel: string;
    customSections: string[];
    allSections: string[];
    items: DiplomaSource[];
  }

  const librarySubjects = useMemo<LibrarySubjectEntry[]>(() => {
    const map = new Map<string, LibrarySubjectEntry>();

    // First register every accessible course (even if it has 0 files yet)
    for (const c of accessibleCourses) {
      if (filterDeptId === 'shared' && !c.isShared) continue;
      if (
        filterDeptId !== 'all' &&
        filterDeptId !== 'shared' &&
        !c.isShared &&
        c.departmentIds.length > 0 &&
        !c.departmentIds.includes(filterDeptId)
      ) {
        continue;
      }
      const deptNames = c.isShared
        ? 'مشتركة لجميع التخصصات'
        : c.departmentIds
            .map((did) => ctx.departments.find((d) => d.id === did)?.name)
            .filter(Boolean)
            .join(' · ') || 'مادة تخصصية';
      const customSecs = Array.isArray(c.librarySections) ? c.librarySections : [];
      map.set(c.id, {
        key: c.id,
        course: c,
        courseId: c.id,
        courseName: c.name,
        icon: c.icon || '📘',
        description: c.description,
        isShared: c.isShared,
        departmentLabel: deptNames,
        customSections: customSecs,
        allSections: [...customSecs],
        items: [],
      });
    }

    // Attach accessible sources to matching course or fallback group
    for (const s of visibleSources) {
      let targetKey =
        (s.courseId && map.has(s.courseId) ? s.courseId : undefined) ||
        Array.from(map.values()).find((e) =>
          doesDiplomaSourceMatchCourse(s, e.course || { id: e.courseId, name: e.courseName })
        )?.key;

      if (!targetKey) {
        const fallbackName = (s.courseName || 'مادة عامة').trim();
        targetKey = `orphan_${fallbackName}`;
        if (!map.has(targetKey)) {
          map.set(targetKey, {
            key: targetKey,
            courseId: s.courseId || '',
            courseName: fallbackName,
            icon: '📁',
            isShared: !s.departmentId || s.departmentId === 'dept_general',
            departmentLabel: s.departmentName || 'مراجع إضافية',
            customSections: [],
            allSections: [],
            items: [],
          });
        }
      }

      const entry = map.get(targetKey)!;
      entry.items.push(s);
      const secName = s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo'];
      if (secName && !entry.allSections.includes(secName)) {
        entry.allSections.push(secName);
      }
    }

    const q = searchQuery.trim().toLowerCase();
    return Array.from(map.values())
      .filter((entry) => {
        if (!q) return true;
        return (
          entry.courseName.toLowerCase().includes(q) ||
          (entry.description || '').toLowerCase().includes(q) ||
          entry.allSections.some((sec) => sec.toLowerCase().includes(q)) ||
          entry.items.length > 0
        );
      })
      .sort((a, b) => {
        const oa = a.course?.sortOrder ?? 900;
        const ob = b.course?.sortOrder ?? 900;
        if (oa !== ob) return oa - ob;
        return b.items.length - a.items.length;
      });
  }, [accessibleCourses, visibleSources, filterDeptId, ctx.departments, searchQuery]);

  const activeSubject = useMemo(
    () => (selectedSubjectKey ? librarySubjects.find((s) => s.key === selectedSubjectKey) || null : null),
    [librarySubjects, selectedSubjectKey]
  );

  const activeSubjectFilesBySection = useMemo(() => {
    if (!activeSubject) return [] as Array<{ sectionName: string; items: DiplomaSource[]; isCustom: boolean }>;
    const secNames = activeSubject.allSections.length > 0 ? activeSubject.allSections : [];
    const grouped = secNames.map((secName) => ({
      sectionName: secName,
      isCustom: activeSubject.customSections.includes(secName),
      items: activeSubject.items.filter(
        (s) => (s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo']) === secName
      ),
    }));
    const uncategorized = activeSubject.items.filter(
      (s) => !secNames.includes(s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo'])
    );
    if (uncategorized.length > 0) {
      grouped.push({ sectionName: 'ملفات عامة بالمادة', isCustom: false, items: uncategorized });
    }
    if (selectedSectionName !== 'all') {
      return grouped.filter((g) => g.sectionName === selectedSectionName);
    }
    return grouped;
  }, [activeSubject, selectedSectionName]);

  const myPersonalItems = useMemo(() => {
    const q = searchQuery.trim().toLowerCase();
    return ctx.personalLibrary
      .filter((item) => item.ownerUid === ctx.currentUserUid)
      .filter((item) => {
        if (!q) return true;
        return (
          item.title.toLowerCase().includes(q) ||
          (item.noteText || '').toLowerCase().includes(q) ||
          (item.courseName || '').toLowerCase().includes(q)
        );
      });
  }, [ctx.personalLibrary, ctx.currentUserUid, searchQuery]);

  const handleFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    if (!srcTitle.trim()) {
      setSrcTitle(file.name.replace(/\.[^.]+$/, ''));
    }
    setSrcFileName(file.name);
    setSrcFileMime(file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : undefined));
    if (file.size <= MAX_INLINE_FILE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setSrcFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      setSrcFileDataUrl(undefined);
      ctx.notify(
        'info',
        'الملف أكبر من 450 كيلوبايت — تم الاحتفاظ بالنص المستخرج، ويمكنك لصق رابط Google Drive لملف الـ PDF الكامل.'
      );
    }

    setExtractingFile(true);
    try {
      const res = await extractDiplomaSourceTextFromFile(file);
      if (res.extractedText) {
        setSrcText(res.extractedText);
        ctx.notify(
          'success',
          'تم استخراج نص الملف تلقائياً ليصبح جاهزاً لبناء الامتحانات ونقاط المراجعة.'
        );
      } else if (res.warning) {
        ctx.notify('info', res.warning);
      }
    } catch (err) {
      ctx.notify(
        'info',
        err instanceof Error
          ? `${err.message} (يمكنك لصق النص يدوياً أو حفظ الملف).`
          : 'تعذر استخراج النص تلقائياً.'
      );
    } finally {
      setExtractingFile(false);
      e.target.value = '';
    }
  };

  const handleEditSourceFileUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    setEditSrcFileName(file.name);
    setEditSrcFileMime(file.type || (file.name.toLowerCase().endsWith('.pdf') ? 'application/pdf' : undefined));
    if (file.size <= MAX_INLINE_FILE_BYTES) {
      const reader = new FileReader();
      reader.onload = () => {
        if (typeof reader.result === 'string') {
          setEditSrcFileDataUrl(reader.result);
        }
      };
      reader.readAsDataURL(file);
    } else {
      ctx.notify(
        'info',
        'الملف يتجاوز 450 كيلوبايت للرفع المباشر — يمكنك استخراج النص أو استخدام رابط Drive خارجي.'
      );
    }
    setExtractingEditFile(true);
    try {
      const res = await extractDiplomaSourceTextFromFile(file);
      if (res.extractedText) {
        setEditSrcText(res.extractedText);
        ctx.notify('success', 'تم تحديث النص المستخرج من الملف الجديد بنجاح.');
      }
    } catch {
      // Allow keeping manual text
    } finally {
      setExtractingEditFile(false);
      e.target.value = '';
    }
  };

  const handleExtractRawFileText = async (s: DiplomaSource) => {
    if (!s.fileDataUrl) return;
    setExtractingTextId(s.id);
    try {
      const text = await extractDiplomaSourceTextFromDataUrl(
        s.fileDataUrl,
        s.fileName || s.title,
        s.fileMime
      );
      if (!text) {
        ctx.notify('info', 'لم يتم العثور على نص قابل للاستخراج داخل هذا الملف.');
        return;
      }
      const updated: DiplomaSource = {
        ...s,
        extractedText: text,
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaSource(updated);
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      ctx.notify('success', `تم استخراج نص "${s.title}" وأصبح متاحاً لبناء الامتحانات منه.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر استخراج نص الملف.');
    } finally {
      setExtractingTextId(null);
    }
  };

  const handleReviewStudentSource = async (
    s: DiplomaSource,
    action: 'approve_read_only' | 'approve_for_exams' | 'toggle_exam_eligibility' | 'request_revision' | 'reject',
    rejectionReason?: string
  ) => {
    setReviewBusyId(s.id);
    try {
      const updated = await reviewDiplomaStudentSource({
        source: s,
        action,
        rejectionReason,
        reviewerUid: ctx.currentUserUid,
        reviewerName: ctx.currentUserName,
      });
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      void logDiplomaActivity({
        departmentId: updated.departmentId,
        departmentName: updated.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action:
          action === 'approve_for_exams'
            ? 'اعتماد ملف للقراءة والامتحانات'
            : action === 'approve_read_only'
            ? 'اعتماد ملف للقراءة فقط'
            : action === 'toggle_exam_eligibility'
            ? 'تبديل صلاحية الملف للامتحانات'
            : action === 'request_revision'
            ? 'طلب تعديل ملف طالب'
            : 'رفض ملف طالب',
        targetType: 'source',
        targetId: updated.id,
        targetTitle: updated.title,
      });
      if (updated.createdByUid && updated.createdByUid !== ctx.currentUserUid) {
        const notifTitle =
          action === 'approve_for_exams'
            ? `تم اعتماد ملفك "${updated.title}" للقراءة والامتحانات`
            : action === 'approve_read_only'
            ? `تم اعتماد ملفك "${updated.title}" للقراءة داخل المسار`
            : action === 'toggle_exam_eligibility'
            ? updated.approvedForExams
              ? `تم تفعيل ملفك "${updated.title}" لدخول الامتحانات`
              : `تم تعديل ملفك "${updated.title}" للقراءة فقط`
            : action === 'request_revision'
            ? `مطلوب تعديل ملفك "${updated.title}"`
            : `تعذر اعتماد ملفك "${updated.title}"`;
        const notifBody =
          action === 'request_revision'
            ? updated.revisionRequestedNote || 'يرجى مراجعة ملاحظات الأدمن وإعادة الإرسال.'
            : action === 'reject'
            ? updated.rejectionReason || 'يرجى مراجعة سبب الرفض وتصحيح الملف.'
            : `بواسطة ${ctx.currentUserName} — ${updated.courseName}`;
        void sendScopedDiplomaNotification({
          recipientUid: updated.createdByUid,
          departmentId: updated.departmentId,
          courseId: updated.courseId,
          kind: 'content_approval',
          title: notifTitle,
          body: notifBody,
          linkTab: 'libraries',
          linkEntityId: updated.id,
        })
          .then((n) =>
            ctx.onPatchLocalState({ diplomaNotifications: [n, ...ctx.notifications] })
          )
          .catch(() => {});
      }
      if (action === 'approve_read_only') {
        ctx.notify('success', `تم اعتماد "${updated.title}" للقراءة داخل المسار فقط (غير مفعّل للامتحانات).`);
      } else if (action === 'approve_for_exams') {
        ctx.notify('success', `تم اعتماد "${updated.title}" للقراءة وتأكيد صلاحيته لبناء الامتحانات!`);
      } else if (action === 'toggle_exam_eligibility') {
        ctx.notify(
          'success',
          updated.approvedForExams
            ? `تم تفعيل "${updated.title}" لدخول الامتحانات وبنك الأسئلة.`
            : `تم إيقاف استخدام "${updated.title}" في الامتحانات (للقراءة فقط).`
        );
      } else if (action === 'request_revision') {
        ctx.notify('info', `تم إرجاع "${updated.title}" لصاحبه مع طلب التعديل.`);
      } else {
        ctx.notify('info', `تم رفض الملف "${updated.title}" وإرسال ملاحظة السبب لصاحبه.`);
      }
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر تنفيذ إجراء المراجعة.');
    } finally {
      setReviewBusyId(null);
    }
  };

  const openResubmitModal = (s: DiplomaSource) => {
    setResubmitModalSource(s);
    setResubmitTitle(s.title || '');
    setResubmitText(s.extractedText || '');
    setResubmitLink(s.resourceLink || '');
  };

  const handleStudentResubmitSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!resubmitModalSource || !resubmitTitle.trim()) return;
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const updated: DiplomaSource = {
        ...resubmitModalSource,
        title: resubmitTitle.trim(),
        bookName: resubmitTitle.trim(),
        extractedText: resubmitText,
        resourceLink: resubmitLink.trim() || undefined,
        approvalStatus: 'pending_review',
        approvedForExams: false,
        revisionRequestedNote: undefined,
        rejectionReason: undefined,
        updatedAt: now,
      };
      await saveDiplomaSource(updated);
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      void sendScopedDiplomaNotification({
        departmentId: updated.departmentId,
        courseId: updated.courseId,
        kind: 'content_approval',
        title: `ملف معدّل بانتظار المراجعة: ${updated.title}`,
        body: `قام ${ctx.currentUserName} بتعديل وإعادة إرسال الملف في ${updated.courseName}.`,
        linkTab: 'libraries',
        linkEntityId: updated.id,
      })
        .then((n) =>
          ctx.onPatchLocalState({ diplomaNotifications: [n, ...ctx.notifications] })
        )
        .catch(() => {});
      setResubmitModalSource(null);
      ctx.notify('success', `تم تحديث وإعادة إرسال "${updated.title}" لمراجعة الأدمن.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إعادة إرسال الملف للمراجعة.');
    } finally {
      setSaving(false);
    }
  };

  // Step 1: Create new Subject directly in Library
  const handleCreateLibrarySubject = async (e: React.FormEvent) => {
    e.preventDefault();
    const trimmed = newSubjectName.trim();
    if (trimmed.length < 2) {
      ctx.notify('error', 'أدخل اسم المادة بشكل واضح (حرفان على الأقل).');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isShared = !newSubjectDeptId;
      const newCourse: DiplomaCourse = {
        id: makeId('dcrs'),
        name: trimmed,
        description: newSubjectDesc.trim() || undefined,
        icon: newSubjectIcon || '📘',
        accentColor: newSubjectAccent || '#C89B3C',
        courseType: isShared ? 'shared_core' : 'specialization_core',
        isShared,
        trackIds: ctx.tracks.map((t) => t.id),
        departmentIds: newSubjectDeptId ? [newSubjectDeptId] : [],
        cohortIds: [],
        sortOrder: ctx.courses.length + 1,
        published: true,
        archived: false,
        librarySections: ['ملازم الشرح', 'الشيتات والتدريبات', 'المراجعات النهائية'],
        createdByUid: ctx.currentUserUid,
        createdAt: now,
        updatedAt: now,
      };
      await saveDiplomaCourse(newCourse);
      ctx.onPatchLocalState({ diplomaCourses: [...ctx.courses, newCourse] });
      setAddSubjectOpen(false);
      setNewSubjectName('');
      setNewSubjectDesc('');
      setNewSubjectDeptId('');
      setSelectedSubjectKey(newCourse.id);
      setSelectedSectionName('all');
      ctx.notify('success', `تمت إضافة مادة "${newCourse.name}" إلى المكتبة — يمكنك الآن تقسيمها وإضافة الملفات.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إضافة المادة.');
    } finally {
      setSaving(false);
    }
  };

  const openEditSubjectModal = (subj: LibrarySubjectEntry) => {
    setEditSubjectTarget(subj);
    setEditSubjName(subj.courseName);
    setEditSubjDesc(subj.course?.description || subj.description || '');
    setEditSubjIcon(subj.course?.icon || subj.icon || '📘');
    setEditSubjAccent(subj.course?.accentColor || '#C89B3C');
    setEditSubjDeptId(subj.course?.isShared ? '' : subj.course?.departmentIds?.[0] || '');
  };

  const handleSaveEditSubject = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSubjectTarget) return;
    const trimmed = editSubjName.trim();
    if (trimmed.length < 2) {
      ctx.notify('error', 'أدخل اسم المادة بشكل واضح (حرفان على الأقل).');
      return;
    }
    setSaving(true);
    try {
      const now = new Date().toISOString();
      const isShared = !editSubjDeptId;
      const oldName = editSubjectTarget.courseName;
      const baseCourse: DiplomaCourse = editSubjectTarget.course
        ? editSubjectTarget.course
        : {
            id: editSubjectTarget.courseId || makeId('dcrs'),
            name: oldName,
            icon: editSubjectTarget.icon || '📘',
            courseType: isShared ? 'shared_core' : 'specialization_core',
            isShared,
            trackIds: ctx.tracks.map((t) => t.id),
            departmentIds: editSubjDeptId ? [editSubjDeptId] : [],
            cohortIds: [],
            sortOrder: ctx.courses.length + 1,
            published: true,
            archived: false,
            librarySections: editSubjectTarget.allSections,
            createdByUid: ctx.currentUserUid,
            createdAt: now,
            updatedAt: now,
          };
      const updatedCourse: DiplomaCourse = {
        ...baseCourse,
        name: trimmed,
        description: editSubjDesc.trim() || undefined,
        icon: editSubjIcon || '📘',
        accentColor: editSubjAccent || '#C89B3C',
        isShared,
        courseType: isShared ? 'shared_core' : 'specialization_core',
        departmentIds: editSubjDeptId ? [editSubjDeptId] : [],
        updatedAt: now,
      };
      await saveDiplomaCourse(updatedCourse);

      let nextSources = ctx.sources;
      if (oldName !== trimmed) {
        const affected = ctx.sources.filter(
          (s) =>
            doesDiplomaSourceMatchCourse(s, { id: updatedCourse.id, name: oldName }) ||
            doesDiplomaSourceMatchCourse(s, updatedCourse)
        );
        const savedMap = new Map<string, DiplomaSource>();
        for (const s of affected) {
          const updatedSrc: DiplomaSource = {
            ...s,
            courseId: updatedCourse.id,
            courseName: trimmed,
            updatedAt: now,
          };
          await saveDiplomaSource(updatedSrc);
          savedMap.set(updatedSrc.id, updatedSrc);
        }
        nextSources = ctx.sources.map((x) => savedMap.get(x.id) || x);
      }

      const existsInCourses = ctx.courses.some((c) => c.id === updatedCourse.id);
      ctx.onPatchLocalState({
        diplomaCourses: existsInCourses
          ? ctx.courses.map((c) => (c.id === updatedCourse.id ? updatedCourse : c))
          : [...ctx.courses, updatedCourse],
        diplomaSources: nextSources,
      });
      if (selectedSubjectKey === editSubjectTarget.key) {
        setSelectedSubjectKey(updatedCourse.id);
      }
      setEditSubjectTarget(null);
      ctx.notify('success', `تم حفظ تعديلات مادة "${updatedCourse.name}" وتنسيقها بنجاح.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر تعديل المادة.');
    } finally {
      setSaving(false);
    }
  };

  // Step 2: Add or Remove Custom Section inside active Subject
  const handleAddSectionToSubject = async (sectionTitleRaw?: string) => {
    if (!activeSubject) return;
    const sectionTitle = (sectionTitleRaw ?? newSectionInput).trim();
    if (!sectionTitle) return;
    if (activeSubject.allSections.includes(sectionTitle)) {
      setSelectedSectionName(sectionTitle);
      setNewSectionInput('');
      ctx.notify('info', `القسم "${sectionTitle}" موجود بالفعل داخل المادة.`);
      return;
    }
    setSavingSection(true);
    try {
      const now = new Date().toISOString();
      const baseCourse: DiplomaCourse = activeSubject.course
        ? activeSubject.course
        : {
            id: activeSubject.courseId || makeId('dcrs'),
            name: activeSubject.courseName,
            icon: activeSubject.icon || '📘',
            courseType: activeSubject.isShared ? 'shared_core' : 'specialization_core',
            isShared: activeSubject.isShared,
            trackIds: ctx.tracks.map((t) => t.id),
            departmentIds: [],
            cohortIds: [],
            sortOrder: ctx.courses.length + 1,
            published: true,
            archived: false,
            createdByUid: ctx.currentUserUid,
            createdAt: now,
            updatedAt: now,
          };
      const updatedCourse: DiplomaCourse = {
        ...baseCourse,
        librarySections: Array.from(new Set([...(baseCourse.librarySections || []), sectionTitle])),
        updatedAt: now,
      };
      await saveDiplomaCourse(updatedCourse);
      const existsInState = ctx.courses.some((c) => c.id === updatedCourse.id);
      ctx.onPatchLocalState({
        diplomaCourses: existsInState
          ? ctx.courses.map((c) => (c.id === updatedCourse.id ? updatedCourse : c))
          : [...ctx.courses, updatedCourse],
      });
      setSelectedSubjectKey(updatedCourse.id);
      setSelectedSectionName(sectionTitle);
      if (!sectionTitleRaw) setNewSectionInput('');
      ctx.notify('success', `تمت إضافة قسم "${sectionTitle}" داخل مادة ${updatedCourse.name}.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إضافة القسم داخل المادة.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleRemoveCustomSection = async (sectionTitle: string) => {
    if (!activeSubject?.course) return;
    const hasFiles = activeSubject.items.some(
      (s) => (s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo']) === sectionTitle
    );
    if (hasFiles) {
      ctx.notify('error', 'انقل أو احذف الملفات داخل هذا القسم أولاً قبل حذفه.');
      return;
    }
    const updatedCourse: DiplomaCourse = {
      ...activeSubject.course,
      librarySections: (activeSubject.course.librarySections || []).filter((sec) => sec !== sectionTitle),
      updatedAt: new Date().toISOString(),
    };
    await saveDiplomaCourse(updatedCourse);
    ctx.onPatchLocalState({
      diplomaCourses: ctx.courses.map((c) => (c.id === updatedCourse.id ? updatedCourse : c)),
    });
    if (selectedSectionName === sectionTitle) setSelectedSectionName('all');
    ctx.notify('info', `تم حذف القسم الفارغ "${sectionTitle}".`);
  };

  const handleRenameSection = async (oldName: string) => {
    if (!activeSubject) return;
    const nextName = renameSectionValue.trim();
    if (!nextName || nextName === oldName) {
      setRenamingSection(null);
      return;
    }
    setSavingSection(true);
    try {
      const now = new Date().toISOString();
      const baseCourse: DiplomaCourse = activeSubject.course
        ? activeSubject.course
        : {
            id: activeSubject.courseId || makeId('dcrs'),
            name: activeSubject.courseName,
            icon: activeSubject.icon || '📘',
            courseType: activeSubject.isShared ? 'shared_core' : 'specialization_core',
            isShared: activeSubject.isShared,
            trackIds: ctx.tracks.map((t) => t.id),
            departmentIds: [],
            cohortIds: [],
            sortOrder: ctx.courses.length + 1,
            published: true,
            archived: false,
            librarySections: activeSubject.allSections,
            createdByUid: ctx.currentUserUid,
            createdAt: now,
            updatedAt: now,
          };
      const existingSecs = baseCourse.librarySections || activeSubject.allSections;
      const updatedSecs = Array.from(
        new Set(
          existingSecs.map((sec) => (sec === oldName ? nextName : sec)).concat(
            existingSecs.includes(oldName) ? [] : [nextName]
          )
        )
      );
      const updatedCourse: DiplomaCourse = {
        ...baseCourse,
        librarySections: updatedSecs,
        updatedAt: now,
      };
      await saveDiplomaCourse(updatedCourse);

      const affectedSources = activeSubject.items.filter(
        (s) => (s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo']) === oldName
      );
      const updatedMap = new Map<string, DiplomaSource>();
      for (const s of affectedSources) {
        const savedSrc: DiplomaSource = {
          ...s,
          courseId: updatedCourse.id,
          courseName: updatedCourse.name,
          folderSection: nextName,
          updatedAt: now,
        };
        await saveDiplomaSource(savedSrc);
        updatedMap.set(savedSrc.id, savedSrc);
      }

      const existsCourse = ctx.courses.some((c) => c.id === updatedCourse.id);
      ctx.onPatchLocalState({
        diplomaCourses: existsCourse
          ? ctx.courses.map((c) => (c.id === updatedCourse.id ? updatedCourse : c))
          : [...ctx.courses, updatedCourse],
        diplomaSources: ctx.sources.map((x) => updatedMap.get(x.id) || x),
      });
      if (selectedSubjectKey !== updatedCourse.id) setSelectedSubjectKey(updatedCourse.id);
      if (selectedSectionName === oldName) setSelectedSectionName(nextName);
      setRenamingSection(null);
      ctx.notify('success', `تم تغيير اسم القسم إلى "${nextName}" ونقل ${affectedSources.length} ملفات بداخله.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر إعادة تسمية القسم.');
    } finally {
      setSavingSection(false);
    }
  };

  const handleMoveSourceToSection = async (s: DiplomaSource, nextSection: string) => {
    try {
      const updated: DiplomaSource = {
        ...s,
        folderSection: nextSection.trim() || undefined,
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaSource(updated);
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      ctx.notify('success', `تم نقل "${s.title}" إلى قسم "${nextSection || 'عام'}".`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر نقل الملف.');
    }
  };

  const openEditSourceModal = (s: DiplomaSource) => {
    setEditSourceTarget(s);
    setEditSrcTitle(s.title);
    const matchedCourse =
      accessibleCourses.find((c) => c.id === s.courseId) ||
      accessibleCourses.find((c) => doesDiplomaSourceMatchCourse(s, c));
    setEditSrcCourseId(matchedCourse?.id || '');
    setEditSrcDeptId(s.departmentId || '');
    setEditSrcFolderSection(s.folderSection || '');
    setEditSrcCategory(s.docCategory || 'pdf_memo');
    setEditSrcText(s.extractedText || '');
    setEditSrcLink(s.resourceLink || '');
    setEditSrcFileDataUrl(s.fileDataUrl);
    setEditSrcFileName(s.fileName);
    setEditSrcFileMime(s.fileMime);
    setEditSrcApproval(s.approvalStatus || 'approved');
    setEditSrcApprovedForExams(Boolean(s.approvedForExams));
  };

  const handleSaveEditedSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!editSourceTarget || !editSrcTitle.trim()) return;
    setSaving(true);
    try {
      const course = accessibleCourses.find((c) => c.id === editSrcCourseId);
      const dept = ctx.departments.find((d) => d.id === editSrcDeptId);
      const isReviewer = canApproveContent || canManageSources || ctx.isOwner;
      const nextStatus: DiplomaContentApprovalStatus = isReviewer
        ? editSrcApproval
        : editSourceTarget.approvalStatus || 'pending_review';
      const nextExamOk = isReviewer
        ? nextStatus === 'approved' && editSrcApprovedForExams
        : Boolean(editSourceTarget.approvedForExams);
      const updated: DiplomaSource = {
        ...editSourceTarget,
        title: editSrcTitle.trim(),
        bookName: editSrcTitle.trim(),
        courseId: course?.id,
        courseName: course?.name || editSourceTarget.courseName || 'أصول التربية',
        departmentId: dept?.id || undefined,
        departmentName: dept?.name || undefined,
        trackId: course?.trackIds?.[0] || dept?.trackId || editSourceTarget.trackId,
        folderSection: editSrcFolderSection.trim() || undefined,
        docCategory: editSrcCategory,
        resourceLink: editSrcLink.trim() || undefined,
        fileDataUrl: editSrcFileDataUrl,
        fileName: editSrcFileName,
        fileMime: editSrcFileMime,
        extractedText: editSrcText,
        approvalStatus: nextStatus,
        approvedForExams: nextExamOk,
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaSource(updated);
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      void logDiplomaActivity({
        departmentId: updated.departmentId,
        departmentName: updated.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: 'تعديل وإعادة تصنيف ملف مكتبة',
        targetType: 'source',
        targetId: updated.id,
        targetTitle: updated.title,
      });
      setEditSourceTarget(null);
      ctx.notify('success', `تم حفظ التعديلات على "${updated.title}" بنجاح.`);
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ تعديلات الملف.');
    } finally {
      setSaving(false);
    }
  };

  const handleSaveSource = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!srcTitle.trim()) return;
    setSaving(true);
    try {
      const course = accessibleCourses.find((c) => c.id === srcCourseId);
      const dept = ctx.departments.find((d) => d.id === srcDeptId);
      const now = new Date().toISOString();
      const isReviewer = canApproveContent || canManageSources || ctx.isOwner;
      const resolvedStatus: DiplomaContentApprovalStatus = isReviewer ? srcApproval : 'pending_review';
      const resolvedExamOk = isReviewer ? resolvedStatus === 'approved' && srcApprovedForExams : false;
      const newSource: DiplomaSource = {
        id: makeId('dsrc'),
        title: srcTitle.trim(),
        courseId: course?.id,
        courseName: course?.name || activeSubject?.courseName || 'عام',
        departmentId: dept?.id || ctx.memberProfile?.departmentId,
        departmentName: dept?.name || ctx.memberProfile?.departmentName,
        trackId: course?.trackIds?.[0] || dept?.trackId,
        bookName: srcTitle.trim(),
        folderSection: srcFolderSection.trim() || undefined,
        docCategory: srcCategory,
        resourceLink: srcLink.trim() || undefined,
        fileDataUrl: srcFileDataUrl,
        fileName: srcFileName,
        fileMime: srcFileMime,
        extractedText: srcText,
        focusPoints: [],
        preDiplomaEssentials: [],
        comparisons: [],
        citations: [],
        approvalStatus: resolvedStatus,
        approvedForExams: resolvedExamOk,
        ...(resolvedStatus === 'approved'
          ? { approvedByUid: ctx.currentUserUid, approvedByName: ctx.currentUserName }
          : {}),
        ...(resolvedExamOk
          ? { examApprovedByUid: ctx.currentUserUid, examApprovedByName: ctx.currentUserName }
          : {}),
        createdByUid: ctx.currentUserUid,
        createdByName: ctx.currentUserName,
        createdAt: now,
        updatedAt: now,
      };
      await saveDiplomaSource(newSource);
      ctx.onPatchLocalState({ diplomaSources: [newSource, ...ctx.sources] });
      void logDiplomaActivity({
        departmentId: newSource.departmentId,
        departmentName: newSource.departmentName,
        actorUid: ctx.currentUserUid,
        actorName: ctx.currentUserName,
        actorRole: ctx.memberRole,
        action: isReviewer ? 'إضافة مصدر للمكتبة' : 'رفع ملف طالب للمراجعة',
        targetType: 'source',
        targetId: newSource.id,
        targetTitle: newSource.title,
      });
      if (!isReviewer) {
        void sendScopedDiplomaNotification({
          departmentId: newSource.departmentId,
          courseId: newSource.courseId,
          kind: 'content_approval',
          title: `ملف طالب جديد للمراجعة: ${newSource.title}`,
          body: `رفع ${ctx.currentUserName} ملفاً في ${newSource.courseName} وبانتظار اعتماد الأدمن.`,
          linkTab: 'libraries',
          linkEntityId: newSource.id,
        })
          .then((n) =>
            ctx.onPatchLocalState({ diplomaNotifications: [n, ...ctx.notifications] })
          )
          .catch(() => {});
      }
      setAddSourceOpen(false);
      setSrcTitle('');
      setSrcFolderSection('');
      setSrcText('');
      setSrcLink('');
      setSrcFileDataUrl(undefined);
      setSrcFileName(undefined);
      setSrcFileMime(undefined);
      setSrcApprovedForExams(isReviewer);
      ctx.notify(
        'success',
        isReviewer
          ? `تم حفظ المصدر "${newSource.title}" داخل مجلد مادته وقسمه بنجاح.`
          : `تم رفع ملفك "${newSource.title}" بنجاح، وهو الآن بانتظار مراجعة الأدمن ثم تأكيد صلاحيته للامتحانات.`
      );
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر حفظ المصدر.');
    } finally {
      setSaving(false);
    }
  };

  const handleExtractFocus = async (s: DiplomaSource) => {
    if (!s.extractedText || s.extractedText.trim().length < 40) {
      ctx.notify('error', 'يجب أن يحتوي المصدر على نص مكتوب للاستخراج الآلي.');
      return;
    }
    setExtractingId(s.id);
    try {
      const res = await fetchDiplomaFocusPoints({
        mode: 'lesson_focus',
        departmentName: s.departmentName,
        courseName: s.courseName,
        bookName: s.bookName,
        lessonName: s.title,
        sourceText: s.extractedText,
      });
      const updated: DiplomaSource = {
        ...s,
        focusPoints: res.focusPoints || [],
        preDiplomaEssentials: res.preDiplomaEssentials || [],
        comparisons: res.comparisons || [],
        updatedAt: new Date().toISOString(),
      };
      await saveDiplomaSource(updated);
      ctx.onPatchLocalState({
        diplomaSources: ctx.sources.map((x) => (x.id === updated.id ? updated : x)),
      });
      setExpandedSourceId(updated.id);
      ctx.notify('success', 'تم استخراج النقاط المحورية وأساسيات المقرر بنجاح.');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر استخراج النقاط.');
    } finally {
      setExtractingId(null);
    }
  };

  const handleExportDocx = async (s: DiplomaSource) => {
    try {
      await exportDiplomaStudyDocx({
        kind: 'source',
        title: s.title,
        departmentName: s.departmentName,
        courseName: s.courseName,
        bookName: s.bookName,
        focusPoints: s.focusPoints,
        preDiplomaEssentials: s.preDiplomaEssentials,
        comparisons: s.comparisons,
      });
      ctx.notify('success', 'تم تنزيل ملف Word للمراجعة.');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر تصدير ملف Word.');
    }
  };

  const handleBookmarkToPersonal = async (s: DiplomaSource) => {
    const saved = await savePersonalLibraryItem({
      id: makeId('dplib'),
      ownerUid: ctx.currentUserUid,
      itemType: 'file_bookmark',
      title: s.title,
      courseId: s.courseId,
      courseName: s.courseName,
      sourceId: s.id,
      noteText:
        s.focusPoints.length > 0
          ? s.focusPoints.map((fp) => `${fp.title}: ${fp.detail}`).join('\n')
          : s.extractedText.slice(0, 350),
      resourceUrl: s.resourceLink,
      isFavorite: true,
      createdAt: new Date().toISOString(),
      updatedAt: new Date().toISOString(),
    });
    ctx.onPatchLocalState({ diplomaPersonalLibrary: [saved, ...ctx.personalLibrary] });
    ctx.notify('success', `تمت إضافة "${s.title}" إلى مكتبتك الشخصية.`);
  };

  const handleSavePersonalNote = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!personalTitle.trim()) return;
    setSaving(true);
    try {
      const saved = await savePersonalLibraryItem({
        id: makeId('dplib'),
        ownerUid: ctx.currentUserUid,
        itemType: personalUrl.trim() ? 'file_bookmark' : 'note',
        title: personalTitle.trim(),
        courseName: personalCourseName.trim() || undefined,
        noteText: personalNote.trim() || undefined,
        resourceUrl: personalUrl.trim() || undefined,
        isFavorite: false,
        createdAt: new Date().toISOString(),
        updatedAt: new Date().toISOString(),
      });
      ctx.onPatchLocalState({ diplomaPersonalLibrary: [saved, ...ctx.personalLibrary] });
      setPersonalModalOpen(false);
      setPersonalTitle('');
      setPersonalNote('');
      setPersonalUrl('');
      ctx.notify('success', 'تم حفظ العنصر في مكتبتك الشخصية.');
    } catch (err) {
      ctx.notify('error', err instanceof Error ? err.message : 'تعذر الحفظ في المكتبة الشخصية.');
    } finally {
      setSaving(false);
    }
  };

  const handleToggleFavoritePersonal = async (item: DiplomaPersonalLibraryItem) => {
    const updated = await savePersonalLibraryItem({ ...item, isFavorite: !item.isFavorite });
    ctx.onPatchLocalState({
      diplomaPersonalLibrary: ctx.personalLibrary.map((x) => (x.id === updated.id ? updated : x)),
    });
  };

  const handleDeletePersonal = async (item: DiplomaPersonalLibraryItem) => {
    await deletePersonalLibraryItemById(item.id);
    ctx.onPatchLocalState({
      diplomaPersonalLibrary: ctx.personalLibrary.filter((x) => x.id !== item.id),
    });
    ctx.notify('info', 'تم حذف العنصر من مكتبتك الشخصية.');
  };

  const handleSubmitReport = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!reportTarget) return;
    const saved = await submitDiplomaContentReport({
      reporterUid: ctx.currentUserUid,
      reporterName: ctx.currentUserName,
      targetType: 'source',
      targetId: reportTarget.id,
      departmentId: reportTarget.departmentId,
      courseId: reportTarget.courseId,
      reason: reportReason,
      details: `[${reportTarget.title}] ${reportDetails.trim()}`.trim(),
    });
    ctx.onPatchLocalState({ diplomaContentReports: [saved, ...ctx.contentReports] });
    setReportTarget(null);
    setReportDetails('');
    ctx.notify('success', 'تم إرسال البلاغ للمراجعة بنجاح.');
  };

  return (
    <div className="space-y-5">
      {/* Top Bar: Clean 2-Tab Switcher & Primary Context Actions */}
      <div className="flex flex-wrap items-center justify-between gap-3">
        <div className="inline-flex rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-1 gap-1">
          <button
            type="button"
            onClick={() => setActiveTab('course_library')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'course_library'
                ? 'bg-[#0A192F] text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <Library className="w-4 h-4" />
            <span>مكتبة المواد والأقسام ({librarySubjects.length})</span>
          </button>
          <button
            type="button"
            onClick={() => setActiveTab('personal_library')}
            className={`inline-flex items-center gap-1.5 rounded-lg px-4 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
              activeTab === 'personal_library'
                ? 'bg-[#0A192F] text-[#D4AF37]'
                : 'text-slate-600 dark:text-slate-300'
            }`}
          >
            <FolderLock className="w-4 h-4" />
            <span>مكتبتي الشخصية ({myPersonalItems.length})</span>
          </button>
        </div>

        <div className="flex flex-wrap items-center gap-2">
          {activeTab === 'course_library' && myUploadsCount > 0 && (
            <button
              type="button"
              onClick={() => setShowOnlyMyUploads((v) => !v)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                showOnlyMyUploads
                  ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-[#9A721C] dark:text-[#D4AF37]'
                  : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
              }`}
            >
              <Clock className="w-3.5 h-3.5" />
              <span>ملفاتي المرفوعة ({myUploadsCount})</span>
            </button>
          )}
          {activeTab === 'course_library' && canManageSources && !activeSubject && (
            <button
              type="button"
              onClick={() => {
                setNewSubjectDeptId(filterDeptId !== 'all' && filterDeptId !== 'shared' ? filterDeptId : '');
                setAddSubjectOpen(true);
              }}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إضافة مادة جديدة للمكتبة</span>
            </button>
          )}
          {activeTab === 'course_library' && (
            <button
              type="button"
              onClick={() => {
                setSrcDeptId(ctx.memberProfile?.departmentId || '');
                setSrcCourseId(activeSubject?.courseId || '');
                setSrcFolderSection(
                  activeSubject && selectedSectionName !== 'all' ? selectedSectionName : ''
                );
                setSrcApprovedForExams(canApproveContent || canManageSources || ctx.isOwner);
                setAddSourceOpen(true);
              }}
              className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 ${
                activeSubject || !canManageSources
                  ? 'bg-[#0A192F] text-white'
                  : 'border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37]'
              }`}
            >
              <Upload className="w-4 h-4 text-[#D4AF37]" />
              <span>
                {canManageSources
                  ? activeSubject
                    ? `رفع ملف في ${activeSubject.courseName}`
                    : 'رفع ملف / مصدر'
                  : 'رفع ملف أو ملخص للمسار'}
              </span>
            </button>
          )}
          {activeTab === 'personal_library' && (
            <button
              type="button"
              onClick={() => setPersonalModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0"
            >
              <Plus className="w-4 h-4 text-[#D4AF37]" />
              <span>إضافة مذكرة أو رابط شخصي</span>
            </button>
          )}
        </div>
      </div>

      {/* Search & Filters Bar */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3">
        <div className="relative sm:col-span-2">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 top-2.5" />
          <input
            type="text"
            value={searchQuery}
            onChange={(e) => setSearchQuery(e.target.value)}
            placeholder={
              activeSubject
                ? `ابحث داخل ملفات مادة ${activeSubject.courseName}...`
                : 'ابحث باسم المادة أو اسم الملف أو القسم...'
            }
            className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 pr-9 pl-3 py-2 text-xs"
          />
        </div>
        {activeTab === 'course_library' && (
          <>
            <select
              value={filterDeptId}
              onChange={(e) => {
                setFilterDeptId(e.target.value);
                setSelectedSubjectKey(null);
              }}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="all">كل التخصصات والمشترك</option>
              <option value="shared">المواد المشتركة فقط</option>
              {ctx.departments
                .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                .map((d) => (
                  <option key={d.id} value={d.id}>
                    {d.name}
                  </option>
                ))}
            </select>
            <select
              value={filterCategory}
              onChange={(e) => setFilterCategory(e.target.value)}
              className="rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-semibold"
            >
              <option value="all">كل أنواع الملفات</option>
              {(Object.entries(DOC_CATEGORY_LABELS) as Array<[DiplomaDocCategory, string]>).map(([val, lbl]) => (
                <option key={val} value={val}>
                  {lbl}
                </option>
              ))}
            </select>
          </>
        )}
      </div>

      {/* 2-Stage Admin Review Queue for Student Uploaded Files */}
      {activeTab === 'course_library' && !activeSubject && (canApproveContent || canManageSources) && pendingReviewQueue.length > 0 && (
        <div className="rounded-2xl border border-[#C89B3C] bg-amber-50/60 dark:bg-amber-950/20 p-5 space-y-3">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <div>
              <h3 className="text-sm font-bold text-[#0A192F] dark:text-[#D4AF37] flex items-center gap-2">
                <ShieldCheck className="w-4 h-4 text-[#C89B3C]" />
                <span>طابور مراجعة ملفات الطلاب بانتظار الاعتماد ({pendingReviewQueue.length})</span>
              </h3>
              <p className="text-[11px] text-slate-600 dark:text-slate-300 mt-0.5">
                راجع الملف المرفوع ثم اختر «اعتماد للقراءة في المسار فقط» أو «اعتماد للقراءة + الامتحانات» أو «رفض مع سبب».
              </p>
            </div>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {pendingReviewQueue.map((ps) => {
              const busy = reviewBusyId === ps.id;
              return (
                <div
                  key={`pq_${ps.id}`}
                  className="rounded-xl border border-amber-300/70 dark:border-amber-700/60 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-amber-700 dark:text-amber-300">
                        {ps.courseName} · {ps.departmentName || 'مسار عام'} · بواسطة: {ps.createdByName || 'طالب'}
                      </p>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">{ps.title}</h4>
                    </div>
                    <span className="rounded-md bg-amber-100 dark:bg-amber-900/40 text-amber-800 dark:text-amber-200 px-2 py-0.5 text-[10px] font-bold shrink-0">
                      قيد المراجعة
                    </span>
                  </div>
                  {ps.extractedText && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 bg-slate-50 dark:bg-slate-900/60 rounded-lg p-2">
                      {ps.extractedText}
                    </p>
                  )}
                  <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                    {ps.fileDataUrl && isPdfSource(ps) && (
                      <button
                        type="button"
                        onClick={() =>
                          setPreviewPdf({
                            title: ps.title,
                            url: ps.fileDataUrl!,
                            fileName: getDownloadFileName(ps),
                          })
                        }
                        className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 font-bold"
                      >
                        <Eye className="w-3 h-3 text-[#D4AF37]" />
                        <span>معاينة PDF</span>
                      </button>
                    )}
                    {ps.fileDataUrl && (
                      <a
                        href={ps.fileDataUrl}
                        download={getDownloadFileName(ps)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-bold"
                      >
                        <Download className="w-3 h-3" />
                        <span>تنزيل الملف</span>
                      </a>
                    )}
                    {ps.resourceLink && (
                      <a
                        href={ps.resourceLink}
                        target="_blank"
                        rel="noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 font-bold"
                      >
                        <ExternalLink className="w-3 h-3" />
                        <span>فتح الرابط</span>
                      </a>
                    )}
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-100 dark:border-slate-800">
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReviewStudentSource(ps, 'approve_read_only')}
                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400 bg-sky-50 dark:bg-sky-950/30 text-sky-800 dark:text-sky-200 px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <CheckCircle2 className="w-3.5 h-3.5" />
                      <span>اعتماد قراءة فقط</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => void handleReviewStudentSource(ps, 'approve_for_exams')}
                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <ShieldCheck className="w-3.5 h-3.5" />
                      <span>اعتماد + امتحانات</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRevisionModalSource(ps);
                        setRevisionNoteInput('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-amber-400 bg-amber-50 dark:bg-amber-950/30 text-amber-800 dark:text-amber-200 px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <RotateCcw className="w-3.5 h-3.5" />
                      <span>طلب تعديل</span>
                    </button>
                    <button
                      type="button"
                      disabled={busy}
                      onClick={() => {
                        setRejectModalSource(ps);
                        setRejectReasonInput('');
                      }}
                      className="inline-flex items-center gap-1 rounded-lg border border-rose-300 text-rose-600 px-2.5 py-1.5 text-[11px] font-bold disabled:opacity-50"
                    >
                      <XCircle className="w-3.5 h-3.5" />
                      <span>رفض</span>
                    </button>
                  </div>
                </div>
              );
            })}
          </div>
        </div>
      )}

      {/* Published Illustrated Posters for Diploma */}
      {activeTab === 'course_library' && !activeSubject && (
        <PublishedPostersGallery
          posters={publishedPosters}
          title="البوسترات والملخصات المصوّرة المنشورة للدبلومة التربوية"
          subtitle="بوسترات المراجعة النهائية وملخصات المقررات التربوية مع بطاقات الحفظ والملخص الصوتي وتحدي 5 دقائق وتصدير PDF"
          canManage={canManageSources || ctx.isOwner}
          userKey={ctx.currentUserUid || 'diploma_user'}
          watermarkText={`الدبلومة التربوية · ${ctx.currentUserName || 'MR. Ahmed Aboo'}`}
          emptyText="لا توجد بوسترات مصوّرة منشورة للدبلومة التربوية حالياً."
          onDeleted={(posterId) =>
            setPublishedPosters((prev) => prev.filter((p) => p.id !== posterId))
          }
          onPosterQuizFinished={({ poster, scorePct }) => {
            ctx.notify(
              'success',
              `أنهيت تحدي بوستر "${poster.title}" بنسبة ${scorePct}%! أحسنت.`
            );
          }}
          notify={ctx.notify}
        />
      )}

      {/* STEP 1: Subject Cards Grid (Each Subject Isolated & Clean) */}
      {activeTab === 'course_library' && !activeSubject && (
        <div className="space-y-4">
          <div className="flex flex-wrap items-center justify-between gap-2 px-1">
            <div>
              <h2 className="text-base font-display font-bold text-slate-900 dark:text-white">
                الخطوة 1: مواد المكتبة التربوية ({librarySubjects.length} مادة)
              </h2>
              <p className="text-xs text-slate-500">
                أضف اسم المادة أولاً، ثم اضغط على المادة لفتح مساحتها الخاصة وتقسيمها إلى أقسام ومجلدات منفصلة.
              </p>
            </div>
          </div>

          {librarySubjects.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <p className="text-xs text-slate-500">
                لا توجد مواد مطابقة للبحث في المكتبة حالياً.
              </p>
              {canManageSources && (
                <button
                  type="button"
                  onClick={() => setAddSubjectOpen(true)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                >
                  <Plus className="w-4 h-4 text-[#D4AF37]" />
                  <span>إضافة أول مادة للمكتبة</span>
                </button>
              )}
            </div>
          ) : (
            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-4">
              {librarySubjects.map((subj) => {
                const examReadyCount = subj.items.filter(isSourceExamEligible).length;
                const accent = subj.course?.accentColor || '#C89B3C';
                return (
                  <div
                    key={subj.key}
                    style={{ borderTopColor: accent, borderTopWidth: 4 }}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4 hover:border-[#C89B3C]/70 transition-colors"
                  >
                    <div className="space-y-2">
                      <div className="flex items-start justify-between gap-2">
                        <div className="flex items-center gap-2.5 min-w-0">
                          <span className="w-10 h-10 rounded-xl bg-slate-100 dark:bg-slate-900 flex items-center justify-center text-lg shrink-0">
                            {subj.icon}
                          </span>
                          <div className="min-w-0">
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                              {subj.courseName}
                            </h3>
                            <p className="text-[11px] font-semibold text-[#9A721C] dark:text-[#D4AF37] truncate">
                              {subj.departmentLabel}
                            </p>
                          </div>
                        </div>
                        {canManageSources && (
                          <button
                            type="button"
                            onClick={() => openEditSubjectModal(subj)}
                            className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0A192F] dark:hover:text-[#D4AF37] shrink-0"
                            title="تعديل اسم المادة وشكلها"
                          >
                            <Pencil className="w-3.5 h-3.5" />
                          </button>
                        )}
                      </div>

                      {subj.description && (
                        <p className="text-xs text-slate-500 dark:text-slate-400 line-clamp-2 leading-relaxed">
                          {subj.description}
                        </p>
                      )}

                      <p className="text-[11px] font-semibold text-slate-500 tabular-nums pt-1">
                        {subj.allSections.length} أقسام داخلية · {subj.items.length} ملفات ومذكرات
                        {examReadyCount > 0 ? ` · ${examReadyCount} للامتحانات` : ''}
                      </p>
                    </div>

                    <div className="flex flex-wrap items-center gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                      <button
                        type="button"
                        onClick={() => {
                          setSelectedSubjectKey(subj.key);
                          setSelectedSectionName('all');
                        }}
                        className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap"
                      >
                        <Folder className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>فتح المادة والأقسام</span>
                      </button>
                      {examReadyCount > 0 && canManageExams && (
                        <button
                          type="button"
                          onClick={() =>
                            ctx.launchScopedExam({
                              courseId: subj.courseId || undefined,
                              courseName: subj.courseName,
                              sourceIds: subj.items.filter(isSourceExamEligible).map((x) => x.id),
                              openOfficialBuilder: true,
                            })
                          }
                          className="rounded-xl border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37] px-3 py-2 text-[11px] font-bold whitespace-nowrap shrink-0"
                          title="سحب ملفات المادة لبناء امتحان رسمي"
                        >
                          امتحان رسمي
                        </button>
                      )}
                    </div>
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {/* STEP 2: Dedicated Isolated Workspace Inside Selected Subject + Custom Section Splitting */}
      {activeTab === 'course_library' && activeSubject && (
        <div className="space-y-5">
          {/* Subject Header & Breadcrumb */}
          <div
            style={{
              borderTopColor: activeSubject.course?.accentColor || '#C89B3C',
              borderTopWidth: 4,
            }}
            className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div className="flex items-center gap-3 min-w-0">
                <button
                  type="button"
                  onClick={() => {
                    setSelectedSubjectKey(null);
                    setSelectedSectionName('all');
                    setRenamingSection(null);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold text-slate-700 dark:text-slate-200 hover:bg-slate-50 dark:hover:bg-slate-800 shrink-0"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>كل المواد</span>
                </button>
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    الخطوة 2: تقسيم المادة وإدارة ملفاتها · {activeSubject.departmentLabel}
                  </p>
                  <div className="flex items-center gap-2">
                    <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white truncate flex items-center gap-2">
                      <span>{activeSubject.icon}</span>
                      <span className="truncate">{activeSubject.courseName}</span>
                    </h2>
                    {canManageSources && (
                      <button
                        type="button"
                        onClick={() => openEditSubjectModal(activeSubject)}
                        className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] font-bold text-slate-600 dark:text-slate-300 hover:border-[#C89B3C] shrink-0"
                      >
                        <Pencil className="w-3 h-3" />
                        <span>تعديل المادة</span>
                      </button>
                    )}
                  </div>
                </div>
              </div>

              <div className="flex flex-wrap items-center gap-2">
                {activeSubject.items.some(
                  (x) =>
                    isSourceExamEligible(x) ||
                    (x.createdByUid === ctx.currentUserUid && (x.approvalStatus || 'approved') !== 'rejected')
                ) && (
                  <>
                    <button
                      type="button"
                      onClick={() =>
                        ctx.launchScopedExam({
                          courseId: activeSubject.courseId || undefined,
                          courseName: activeSubject.courseName,
                          folderSection: selectedSectionName !== 'all' ? selectedSectionName : undefined,
                          sourceIds: activeSubject.items
                            .filter((x) => {
                              const usable =
                                isSourceExamEligible(x) ||
                                (x.createdByUid === ctx.currentUserUid &&
                                  (x.approvalStatus || 'approved') !== 'rejected');
                              return selectedSectionName === 'all'
                                ? usable
                                : usable &&
                                    (x.folderSection?.trim() ||
                                      DOC_CATEGORY_LABELS[x.docCategory || 'pdf_memo']) ===
                                      selectedSectionName;
                            })
                            .map((x) => x.id),
                          openSelfExam: true,
                        })
                      }
                      className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] text-[#9A721C] dark:text-[#D4AF37] px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
                    >
                      <Sparkles className="w-3.5 h-3.5" />
                      <span>امتحان ذاتي من المادة</span>
                    </button>
                    {canManageExams && (
                      <button
                        type="button"
                        onClick={() =>
                          ctx.launchScopedExam({
                            courseId: activeSubject.courseId || undefined,
                            courseName: activeSubject.courseName,
                            folderSection: selectedSectionName !== 'all' ? selectedSectionName : undefined,
                            sourceIds: activeSubject.items
                              .filter(isSourceExamEligible)
                              .map((x) => x.id),
                            openOfficialBuilder: true,
                          })
                        }
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0"
                      >
                        <ShieldCheck className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>بناء امتحان رسمي من هذه المادة</span>
                      </button>
                    )}
                  </>
                )}
              </div>
            </div>

            {/* Step 2 Tool: Create & Divide Sub-Sections Inside This Subject */}
            {canManageSources && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2.5">
                <div className="flex flex-wrap items-center gap-2">
                  <div className="flex items-center gap-1.5 text-xs font-bold text-slate-800 dark:text-slate-100 shrink-0">
                    <FolderPlus className="w-4 h-4 text-[#C89B3C]" />
                    <span>تقسيم المادة لأقسام:</span>
                  </div>
                  <input
                    type="text"
                    value={newSectionInput}
                    onChange={(e) => setNewSectionInput(e.target.value)}
                    onKeyDown={(e) => {
                      if (e.key === 'Enter') {
                        e.preventDefault();
                        void handleAddSectionToSubject();
                      }
                    }}
                    placeholder="اكتب اسم قسم جديد داخل المادة (مثال: ملازم الفصل الأول / شيتات / مراجعة)..."
                    className="flex-1 min-w-[210px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                  />
                  <button
                    type="button"
                    disabled={savingSection || !newSectionInput.trim()}
                    onClick={() => void handleAddSectionToSubject()}
                    className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3.5 py-1.5 text-xs font-bold disabled:opacity-50 whitespace-nowrap shrink-0"
                  >
                    <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>إضافة القسم</span>
                  </button>
                </div>
                <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                  <span className="text-slate-500 font-semibold">أقسام جاهزة سريعة:</span>
                  {['ملازم الشرح', 'الشيتات والتدريبات', 'المراجعات النهائية', 'امتحانات سابقة', 'الكتاب المقرر']
                    .filter((preset) => !activeSubject.allSections.includes(preset))
                    .map((preset) => (
                      <button
                        key={preset}
                        type="button"
                        disabled={savingSection}
                        onClick={() => void handleAddSectionToSubject(preset)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 font-semibold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                      >
                        + {preset}
                      </button>
                    ))}
                </div>
              </div>
            )}

            {/* Section Tabs Inside Active Subject */}
            <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
              <button
                type="button"
                onClick={() => setSelectedSectionName('all')}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  selectedSectionName === 'all'
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300'
                }`}
              >
                <span>كل أقسام المادة ({activeSubject.items.length})</span>
              </button>
              {activeSubject.allSections.map((secName) => {
                const count = activeSubject.items.filter(
                  (s) => (s.folderSection?.trim() || DOC_CATEGORY_LABELS[s.docCategory || 'pdf_memo']) === secName
                ).length;
                const active = selectedSectionName === secName;
                return (
                  <button
                    key={secName}
                    type="button"
                    onClick={() => setSelectedSectionName(secName)}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                      active
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'border border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]'
                    }`}
                  >
                    <Folder className="w-3.5 h-3.5" />
                    <span>{secName} ({count})</span>
                  </button>
                );
              })}
            </div>
          </div>

          {/* Section Content Blocks */}
          {activeSubjectFilesBySection.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center space-y-3">
              <p className="text-xs text-slate-500">
                هذه المادة جاهزة ولم يُضف إليها أقسام أو ملفات بعد. ابدأ بإضافة قسم من الشريط أعلاه أو رفع أول ملف للمادة.
              </p>
              <button
                type="button"
                onClick={() => {
                  setSrcCourseId(activeSubject.courseId || '');
                  setSrcFolderSection(selectedSectionName !== 'all' ? selectedSectionName : '');
                  setAddSourceOpen(true);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
              >
                <Upload className="w-4 h-4 text-[#D4AF37]" />
                <span>رفع أول ملف في {activeSubject.courseName}</span>
              </button>
            </div>
          ) : (
            <div className="space-y-4">
              {activeSubjectFilesBySection.map((secGrp) => {
                const secExamIds = secGrp.items.filter(isSourceExamEligible).map((x) => x.id);
                return (
                  <div
                    key={secGrp.sectionName}
                    className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4"
                  >
                    <div className="flex flex-wrap items-center justify-between gap-2 pb-3 border-b border-slate-100 dark:border-slate-800">
                      <div className="flex flex-wrap items-center gap-2">
                        <Folder className="w-4 h-4 text-[#C89B3C]" />
                        {renamingSection === secGrp.sectionName ? (
                          <div className="flex items-center gap-1.5">
                            <input
                              type="text"
                              value={renameSectionValue}
                              onChange={(e) => setRenameSectionValue(e.target.value)}
                              className="rounded-lg border border-[#C89B3C] bg-white dark:bg-slate-900 px-2.5 py-1 text-xs font-bold"
                            />
                            <button
                              type="button"
                              disabled={savingSection}
                              onClick={() => void handleRenameSection(secGrp.sectionName)}
                              className="rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[11px] font-bold"
                            >
                              حفظ
                            </button>
                            <button
                              type="button"
                              onClick={() => setRenamingSection(null)}
                              className="rounded-lg border border-slate-300 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold"
                            >
                              إلغاء
                            </button>
                          </div>
                        ) : (
                          <>
                            <h3 className="text-sm font-bold text-slate-900 dark:text-white">
                              قسم: {secGrp.sectionName}
                            </h3>
                            {canManageSources && (
                              <button
                                type="button"
                                onClick={() => {
                                  setRenamingSection(secGrp.sectionName);
                                  setRenameSectionValue(secGrp.sectionName);
                                }}
                                className="p-1 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-[#0A192F] dark:hover:text-[#D4AF37]"
                                title="تعديل اسم القسم"
                              >
                                <Pencil className="w-3 h-3" />
                              </button>
                            )}
                          </>
                        )}
                        <span className="text-[11px] font-semibold text-slate-500 tabular-nums">
                          · {secGrp.items.length} ملفات
                        </span>
                      </div>
                      <div className="flex flex-wrap items-center gap-2">
                        {secExamIds.length > 0 && canManageExams && (
                          <button
                            type="button"
                            onClick={() =>
                              ctx.launchScopedExam({
                                courseId: activeSubject.courseId || undefined,
                                courseName: activeSubject.courseName,
                                folderSection: secGrp.sectionName,
                                sourceIds: secExamIds,
                                openOfficialBuilder: true,
                              })
                            }
                            className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                          >
                            <Sparkles className="w-3 h-3" />
                            <span>بناء امتحان من هذا القسم ({secExamIds.length})</span>
                          </button>
                        )}
                        <button
                          type="button"
                          onClick={() => {
                            setSrcCourseId(activeSubject.courseId || '');
                            setSrcFolderSection(secGrp.sectionName);
                            setSrcApprovedForExams(canApproveContent || ctx.isOwner);
                            setAddSourceOpen(true);
                          }}
                          className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[11px] font-bold"
                        >
                          <Plus className="w-3 h-3 text-[#D4AF37]" />
                          <span>إضافة ملف لهذا القسم</span>
                        </button>
                        {canManageSources && secGrp.isCustom && secGrp.items.length === 0 && (
                          <button
                            type="button"
                            onClick={() => void handleRemoveCustomSection(secGrp.sectionName)}
                            className="p-1.5 rounded-lg border border-rose-200 text-rose-600"
                            title="حذف القسم الفارغ"
                          >
                            <Trash2 className="w-3 h-3" />
                          </button>
                        )}
                      </div>
                    </div>

                    {secGrp.items.length === 0 ? (
                      <div className="rounded-xl border border-dashed border-slate-200 dark:border-slate-700 p-6 text-center text-xs text-slate-500">
                        هذا القسم فارغ حالياً — اضغط «إضافة ملف لهذا القسم» لرفع ملازم أو شيتات أو مراجعات بداخله.
                      </div>
                    ) : (
                      <div className="grid grid-cols-1 md:grid-cols-2 gap-3.5">
                        {secGrp.items.map((s) => {
                          const status = s.approvalStatus || 'approved';
                          const examEligible = isSourceExamEligible(s);
                          const isExpanded = expandedSourceId === s.id;
                          return (
                            <div
                              key={s.id}
                              className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40 p-4 space-y-2.5"
                            >
                              <div className="flex items-start justify-between gap-2">
                                <div className="min-w-0">
                                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                                    {DOC_CATEGORY_LABELS[s.docCategory || 'book']} · {APPROVAL_STATUS_LABELS[status]}
                                    {status === 'approved'
                                      ? examEligible
                                        ? ' · متاح للامتحانات'
                                        : ' · للقراءة فقط'
                                      : ''}
                                  </p>
                                  <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate mt-0.5 flex items-center gap-2">
                                    <span className="truncate">{s.title}</span>
                                    {((s.versionNumber || 1) > 1 || (s.revisionHistory?.length || 0) > 0) && (
                                      <button
                                        type="button"
                                        onClick={() => setHistoryModalSource(s)}
                                        className="inline-flex items-center gap-1 rounded px-1.5 py-0.5 bg-slate-200/70 dark:bg-slate-800 text-[10px] font-mono text-slate-700 dark:text-slate-200 shrink-0"
                                      >
                                        <History className="w-2.5 h-2.5" />
                                        <span>v{s.versionNumber || 1}</span>
                                      </button>
                                    )}
                                  </h4>
                                  {status === 'needs_revision' && (
                                    <div className="mt-1.5 rounded-lg border border-amber-300 dark:border-amber-700 bg-amber-50/70 dark:bg-amber-950/30 p-2 text-[11px] text-amber-900 dark:text-amber-200">
                                      <strong>ملاحظة التعديل:</strong>{' '}
                                      {s.revisionRequestedNote || 'يرجى مراجعة الملف وإعادة الإرسال.'}
                                    </div>
                                  )}
                                  {status === 'rejected' && s.rejectionReason && (
                                    <p className="text-[11px] text-rose-600 dark:text-rose-400 mt-1">
                                      سبب الرفض: {s.rejectionReason}
                                    </p>
                                  )}
                                </div>

                                <div className="flex items-center gap-1 shrink-0">
                                  {(examEligible || (s.createdByUid === ctx.currentUserUid && status !== 'rejected')) ? (
                                    <button
                                      type="button"
                                      onClick={() =>
                                        ctx.launchScopedExam({
                                          departmentId: s.departmentId,
                                          courseId: s.courseId,
                                          courseName: s.courseName,
                                          sourceIds: [s.id],
                                          folderSection: s.folderSection,
                                          openSelfExam: true,
                                        })
                                      }
                                      className="rounded-lg border border-[#C89B3C]/60 px-2 py-1 text-[10px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                                    >
                                      اختبار
                                    </button>
                                  ) : (
                                    <span className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[10px] text-slate-400">
                                      <Lock className="w-3 h-3" />
                                      <span>قراءة</span>
                                    </span>
                                  )}
                                  <button
                                    type="button"
                                    onClick={() => void handleBookmarkToPersonal(s)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-[#9A721C] dark:text-[#D4AF37]"
                                    title="حفظ في مكتبتي الشخصية"
                                  >
                                    <BookmarkPlus className="w-3.5 h-3.5" />
                                  </button>
                                  <button
                                    type="button"
                                    onClick={() => setReportTarget(s)}
                                    className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-slate-500 hover:text-rose-600"
                                    title="إبلاغ عن محتوى"
                                  >
                                    <Flag className="w-3.5 h-3.5" />
                                  </button>
                                </div>
                              </div>

                              {s.extractedText && (
                                <p className="text-xs text-slate-600 dark:text-slate-300 line-clamp-2 leading-relaxed">
                                  {s.extractedText}
                                </p>
                              )}

                              {isExpanded && s.focusPoints.length > 0 && (
                                <div className="rounded-lg border border-slate-200 dark:border-slate-800 bg-white dark:bg-slate-900/70 p-2.5 space-y-1">
                                  <p className="text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37]">
                                    النقاط المحورية المستخرجة:
                                  </p>
                                  <ul className="space-y-1 text-xs text-slate-700 dark:text-slate-300 list-disc pr-4">
                                    {s.focusPoints.map((fp, i) => (
                                      <li key={fp.id || i}>
                                        <span className="font-bold">{fp.title}:</span> {fp.detail}
                                      </li>
                                    ))}
                                  </ul>
                                </div>
                              )}

                              <div className="flex flex-wrap items-center gap-1.5 pt-2 border-t border-slate-200/70 dark:border-slate-800">
                                {s.fileDataUrl && isPdfSource(s) && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      setPreviewPdf({
                                        title: s.title,
                                        url: s.fileDataUrl!,
                                        fileName: getDownloadFileName(s),
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/30 text-[#9A721C] dark:text-[#D4AF37] px-2.5 py-1 text-[11px] font-bold"
                                  >
                                    <Eye className="w-3 h-3" />
                                    <span>معاينة PDF</span>
                                  </button>
                                )}
                                {s.fileDataUrl && (
                                  <a
                                    href={s.fileDataUrl}
                                    download={getDownloadFileName(s)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-2.5 py-1 text-[11px] font-bold"
                                  >
                                    <Download className="w-3 h-3 text-[#D4AF37]" />
                                    <span>تنزيل</span>
                                  </a>
                                )}
                                {s.resourceLink && (
                                  <a
                                    href={s.resourceLink}
                                    target="_blank"
                                    rel="noreferrer"
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                                  >
                                    <ExternalLink className="w-3 h-3" />
                                    <span>رابط</span>
                                  </a>
                                )}
                                {(canManageSources || canApproveContent || ctx.isOwner || s.createdByUid === ctx.currentUserUid) && (
                                  <button
                                    type="button"
                                    onClick={() => openEditSourceModal(s)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold text-slate-700 dark:text-slate-200 hover:border-[#C89B3C]"
                                    title="تعديل بيانات الملف أو نقله لمادة/قسم آخر أو استبدال الـ PDF"
                                  >
                                    <Pencil className="w-3 h-3 text-[#C89B3C]" />
                                    <span>تعديل / نقل</span>
                                  </button>
                                )}
                                {ctx.openInPosterStudio && (canManageSources || canManageExams || ctx.isOwner) && (s.extractedText || '').trim().length >= 10 && (
                                  <button
                                    type="button"
                                    onClick={() =>
                                      ctx.openInPosterStudio?.({
                                        title: s.title,
                                        rawText: s.extractedText || '',
                                        mode:
                                          s.docCategory === 'revision'
                                            ? 'final_revision'
                                            : s.docCategory === 'summary'
                                            ? 'infographic_split'
                                            : 'auto',
                                        subject: s.courseName,
                                        grade: s.departmentName || 'الدبلومة التربوية',
                                        stage: 'الدبلومة التربوية',
                                        departmentId: s.departmentId,
                                        courseId: s.courseId,
                                        audience: 'diploma',
                                      })
                                    }
                                    className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/70 bg-amber-50/40 dark:bg-amber-950/20 px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37]"
                                  >
                                    <ImageIcon className="w-3 h-3 text-[#C89B3C]" />
                                    <span>تحويل لبوستر مصوّر</span>
                                  </button>
                                )}
                                {s.fileDataUrl &&
                                  (!s.extractedText?.trim() || /^--\s*\d+\s+of\s+\d+\s*--/m.test(s.extractedText)) &&
                                  (canManageSources || canApproveContent || ctx.isOwner || s.createdByUid === ctx.currentUserUid) && (
                                  <button
                                    type="button"
                                    disabled={extractingTextId === s.id}
                                    onClick={() => void handleExtractRawFileText(s)}
                                    className="inline-flex items-center gap-1 rounded-lg border border-sky-400 px-2.5 py-1 text-[11px] font-bold text-sky-700 dark:text-sky-300"
                                  >
                                    <FileText className="w-3 h-3" />
                                    <span>{extractingTextId === s.id ? 'قراءة...' : 'قراءة النص'}</span>
                                  </button>
                                )}
                                <button
                                  type="button"
                                  disabled={extractingId === s.id}
                                  onClick={() => void handleExtractFocus(s)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1 text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]"
                                >
                                  <Sparkles className="w-3 h-3" />
                                  <span>{extractingId === s.id ? 'استخراج...' : 'نقاط المراجعة'}</span>
                                </button>
                                {s.focusPoints.length > 0 && (
                                  <button
                                    type="button"
                                    onClick={() => setExpandedSourceId(isExpanded ? null : s.id)}
                                    className="text-[11px] font-bold text-sky-700 dark:text-sky-300"
                                  >
                                    {isExpanded ? 'إخفاء' : `(${s.focusPoints.length})`}
                                  </button>
                                )}
                                <button
                                  type="button"
                                  onClick={() => void handleExportDocx(s)}
                                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 px-2 py-1 text-[11px] font-semibold"
                                >
                                  <FileText className="w-3 h-3" />
                                  <span>Word</span>
                                </button>
                                {canManageSources && activeSubject.allSections.length > 1 && (
                                  <select
                                    value={s.folderSection?.trim() || secGrp.sectionName}
                                    onChange={(e) => void handleMoveSourceToSection(s, e.target.value)}
                                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2 py-1 text-[10px] font-semibold"
                                    title="نقل الملف لقسم آخر داخل المادة"
                                  >
                                    {activeSubject.allSections.map((secOpt) => (
                                      <option key={secOpt} value={secOpt}>
                                        قسم: {secOpt}
                                      </option>
                                    ))}
                                  </select>
                                )}
                                {(canApproveContent || canManageSources) && status === 'approved' && (
                                  <button
                                    type="button"
                                    disabled={reviewBusyId === s.id}
                                    onClick={() => void handleReviewStudentSource(s, 'toggle_exam_eligibility')}
                                    className={`inline-flex items-center gap-1 rounded-lg border px-2 py-1 text-[11px] font-bold ${
                                      examEligible
                                        ? 'border-amber-300 text-amber-700 dark:text-amber-300'
                                        : 'border-emerald-400 text-emerald-700 dark:text-emerald-300'
                                    }`}
                                  >
                                    <ShieldCheck className="w-3 h-3" />
                                    <span>{examEligible ? 'إلغاء الامتحانات' : 'تفعيل للامتحانات'}</span>
                                  </button>
                                )}
                                {(canApproveContent || canManageSources) && status !== 'approved' && (
                                  <>
                                    <button
                                      type="button"
                                      disabled={reviewBusyId === s.id}
                                      onClick={() => void handleReviewStudentSource(s, 'approve_read_only')}
                                      className="inline-flex items-center gap-1 rounded-lg border border-sky-400 text-sky-700 dark:text-sky-300 px-2 py-1 text-[11px] font-bold"
                                    >
                                      <span>اعتماد قراءة</span>
                                    </button>
                                    <button
                                      type="button"
                                      disabled={reviewBusyId === s.id}
                                      onClick={() => void handleReviewStudentSource(s, 'approve_for_exams')}
                                      className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2 py-1 text-[11px] font-bold"
                                    >
                                      <CheckCircle2 className="w-3 h-3" />
                                      <span>اعتماد + امتحانات</span>
                                    </button>
                                  </>
                                )}
                                {s.createdByUid === ctx.currentUserUid && (status === 'needs_revision' || status === 'rejected') && (
                                  <button
                                    type="button"
                                    onClick={() => openResubmitModal(s)}
                                    className="inline-flex items-center gap-1 rounded-lg bg-amber-600 hover:bg-amber-700 text-white px-2.5 py-1 text-[11px] font-bold"
                                  >
                                    <Upload className="w-3 h-3" />
                                    <span>تعديل وإعادة إرسال</span>
                                  </button>
                                )}
                                {canManageSources && (
                                  <button
                                    type="button"
                                    onClick={async () => {
                                      await deleteDiplomaSourceById(s.id, s.title);
                                      ctx.onPatchLocalState({
                                        diplomaSources: ctx.sources.filter((x) => x.id !== s.id),
                                      });
                                      ctx.notify('info', `تم حذف المصدر "${s.title}".`);
                                    }}
                                    className="p-1 rounded-lg border border-rose-200 text-rose-600"
                                    title="حذف"
                                  >
                                    <Trash2 className="w-3 h-3" />
                                  </button>
                                )}
                              </div>
                            </div>
                          );
                        })}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          )}
        </div>
      )}

      {activeTab === 'personal_library' && (
        <div className="space-y-4">
          <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/50 p-3.5 text-xs text-slate-600 dark:text-slate-300">
            هذه المساحة معزولة وخاصة بحسابك الشخصي فقط — لا يطلع عليها أي طالب أو إداري آخر.
          </div>
          {myPersonalItems.length === 0 ? (
            <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-xs text-slate-500">
              مكتبتك الشخصية فارغة حالياً — احفظ أي درس أو مصدر أو أضف ملاحظاتك الخاصة.
            </div>
          ) : (
            <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
              {myPersonalItems.map((item) => (
                <div
                  key={item.id}
                  className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5"
                >
                  <div className="flex items-start justify-between gap-2">
                    <div className="min-w-0">
                      <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                        {item.courseName || 'مكتبتي الشخصية'} ·{' '}
                        <span className="font-mono tabular-nums">
                          {item.updatedAt.slice(0, 10)}
                        </span>
                      </p>
                      <h4 className="text-sm font-bold text-slate-900 dark:text-white truncate">
                        {item.title}
                      </h4>
                    </div>
                    <div className="flex items-center gap-1 shrink-0">
                      <button
                        type="button"
                        onClick={() => void handleToggleFavoritePersonal(item)}
                        className={`p-1.5 rounded-lg border ${
                          item.isFavorite
                            ? 'border-rose-300 text-rose-600 bg-rose-50 dark:bg-rose-950/30'
                            : 'border-slate-200 dark:border-slate-700 text-slate-400'
                        }`}
                      >
                        <Heart className="w-3.5 h-3.5" />
                      </button>
                      <button
                        type="button"
                        onClick={() => void handleDeletePersonal(item)}
                        className="p-1.5 rounded-lg border border-slate-200 dark:border-slate-700 text-rose-600"
                      >
                        <Trash2 className="w-3.5 h-3.5" />
                      </button>
                    </div>
                  </div>
                  {item.noteText && (
                    <p className="text-xs text-slate-600 dark:text-slate-300 whitespace-pre-wrap leading-relaxed">
                      {item.noteText}
                    </p>
                  )}
                  {item.resourceUrl && (
                    <a
                      href={item.resourceUrl}
                      target="_blank"
                      rel="noreferrer"
                      className="inline-flex items-center gap-1 text-xs font-bold text-sky-700 dark:text-sky-300 hover:underline"
                    >
                      <ExternalLink className="w-3.5 h-3.5" />
                      <span>فتح الرابط المحفوظ</span>
                    </a>
                  )}
                </div>
              ))}
            </div>
          )}
        </div>
      )}

      {/* Add Subject Modal (Step 1) */}
      {addSubjectOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleCreateLibrarySubject}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <div>
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                إضافة مادة جديدة للمكتبة التعليمية
              </h3>
              <p className="text-xs text-slate-500 mt-0.5">
                أضف اسم المادة أولاً، وبعدها ستدخل مباشرة لتقسيمها إلى أقسام ورفع ملفاتها.
              </p>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم المادة</label>
              <input
                required
                value={newSubjectName}
                onChange={(e) => setNewSubjectName(e.target.value)}
                placeholder="مثال: علم النفس التربوي / المناهج وطرق التدريس"
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">أيقونة المادة</label>
                <select
                  value={newSubjectIcon}
                  onChange={(e) => setNewSubjectIcon(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="📘">📘 كتاب</option>
                  <option value="🧠">🧠 علم نفس</option>
                  <option value="📚">📚 مناهج</option>
                  <option value="🎯">🎯 طرق تدريس</option>
                  <option value="💻">💻 تكنولوجيا</option>
                  <option value="📏">📏 قياس وتقويم</option>
                  <option value="🏛️">🏛️ أصول تربية</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">التخصص المرتبط</label>
                <select
                  value={newSubjectDeptId}
                  onChange={(e) => setNewSubjectDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">مادة مشتركة لجميع التخصصات</option>
                  {ctx.departments
                    .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">لون تمييز بطاقة المادة</label>
              <div className="flex flex-wrap items-center gap-2">
                {SUBJECT_ACCENT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setNewSubjectAccent(c.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      newSubjectAccent === c.id
                        ? 'border-[#0A192F] bg-slate-100 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.id }} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">وصف مختصر للمادة (اختياري)</label>
              <input
                value={newSubjectDesc}
                onChange={(e) => setNewSubjectDesc(e.target.value)}
                placeholder="ملخص سريع لمحتوى المادة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddSubjectOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {saving ? 'جاري الإضافة...' : 'حفظ المادة والدخول لتقسيمها'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Add Source Modal */}
      {addSourceOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveSource}
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              {canManageSources ? 'إضافة ملف / مصدر للمكتبة التعليمية' : 'رفع ملف أو ملخص لمراجعة الأدمن'}
            </h3>
            {!(canApproveContent || canManageSources || ctx.isOwner) && (
              <div className="rounded-xl border border-[#C89B3C]/60 bg-amber-50/70 dark:bg-amber-950/25 p-3 text-[11px] text-amber-900 dark:text-amber-200 leading-relaxed">
                <strong>آلية المراجعة والاعتماد:</strong> أي ملف ترفعه يدخل أولاً إلى «طابور مراجعة الأدمن». يراجعه الأدمن أولاً ثم إما يعتمده للقراءة داخل مسارك فقط أو يؤكد صلاحيته لدخول الامتحانات وبنك الأسئلة.
              </div>
            )}
            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">المقرر المرتبط</label>
                <select
                  value={srcCourseId}
                  onChange={(e) => setSrcCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">عام / أصول التربية</option>
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">النوع</label>
                <select
                  value={srcCategory}
                  onChange={(e) => setSrcCategory(e.target.value as DiplomaDocCategory)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {(Object.entries(DOC_CATEGORY_LABELS) as Array<[DiplomaDocCategory, string]>).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">التخصص (اختياري)</label>
                <select
                  value={srcDeptId}
                  onChange={(e) => setSrcDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">مشترك / حسب المسار</option>
                  {ctx.departments
                    .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
              {ctx.isOwner || canApproveContent || canManageSources ? (
                <div>
                  <label className="block text-xs font-semibold mb-1">حالة الاعتماد</label>
                  <select
                    value={srcApproval}
                    onChange={(e) => setSrcApproval(e.target.value as DiplomaContentApprovalStatus)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="draft">مسودة</option>
                    <option value="pending_review">بانتظار المراجعة</option>
                    <option value="approved">معتمد ومنشور</option>
                  </select>
                </div>
              ) : (
                <div>
                  <label className="block text-xs font-semibold mb-1">حالة الرفع</label>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-bold text-amber-700 dark:text-amber-300">
                    بانتظار مراجعة الأدمن
                  </div>
                </div>
              )}
            </div>

            {(ctx.isOwner || canApproveContent || canManageSources) && srcApproval === 'approved' && (
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={srcApprovedForExams}
                  onChange={(e) => setSrcApprovedForExams(e.target.checked)}
                />
                <span>التأكيد على صلاحية الملف للامتحانات وبنك الأسئلة (أو يُعرض للقراءة فقط عند الإلغاء)</span>
              </label>
            )}

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان المصدر / الكتاب / الملف</label>
                <input
                  required
                  value={srcTitle}
                  onChange={(e) => setSrcTitle(e.target.value)}
                  placeholder="مثال: مذكرة الفصل الثاني — نظريات التعلم"
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">القسم داخل المادة</label>
                <input
                  list="diploma-subject-sections-list"
                  value={srcFolderSection}
                  onChange={(e) => setSrcFolderSection(e.target.value)}
                  placeholder="اختر قسماً أو اكتب اسماً جديداً..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
                <datalist id="diploma-subject-sections-list">
                  {(
                    accessibleCourses.find((c) => c.id === srcCourseId)?.librarySections ||
                    activeSubject?.allSections ||
                    ['ملازم الشرح', 'الشيتات والتدريبات', 'المراجعات النهائية', 'امتحانات سابقة', 'الكتاب المقرر']
                  ).map((sec) => (
                    <option key={sec} value={sec} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold">
                <Upload className="w-4 h-4 text-[#C89B3C]" />
                <span>
                  {extractingFile
                    ? 'جاري استخراج النص من الملف...'
                    : srcFileDataUrl
                    ? `تم إرفاق: ${srcFileName || 'ملف PDF'}`
                    : 'رفع ملف PDF / Word / صورة (حتى 50 ميجابايت)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,.rtf,.json,.html,.htm,image/*"
                  onChange={handleFileUpload}
                  className="hidden"
                />
              </label>
              {srcFileDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setSrcFileDataUrl(undefined);
                    setSrcFileName(undefined);
                    setSrcFileMime(undefined);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  إزالة الملف
                </button>
              )}
              <input
                type="url"
                dir="ltr"
                value={srcLink}
                onChange={(e) => setSrcLink(e.target.value)}
                placeholder="أو رابط Drive خارجي للملفات الكبيرة (اختياري)"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold">نص المذكرة / الملخص (لاستخراج الأسئلة والبحث)</label>
                <span className={`text-[10px] font-bold ${srcText.trim().length > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {extractingFile
                    ? 'جاري القراءة...'
                    : srcText.trim().length > 0
                    ? `تم استخراج ${srcText.trim().length.toLocaleString('ar-EG')} حرف`
                    : 'لا يوجد نص مستخرج بعد'}
                </span>
              </div>
              <textarea
                rows={4}
                value={srcText}
                onChange={(e) => setSrcText(e.target.value)}
                placeholder="يُملأ تلقائياً عند رفع ملف PDF / Word / PowerPoint / نص أو صورة، أو يمكنك لصق النص أو بنك الأسئلة هنا مباشرة..."
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setAddSourceOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving || extractingFile}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold disabled:opacity-50"
              >
                {extractingFile
                  ? 'جاري قراءة الملف...'
                  : saving
                  ? 'جاري الحفظ...'
                  : canManageSources
                  ? 'حفظ المصدر'
                  : 'رفع للمراجعة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Request Revision Modal */}
      {revisionModalSource && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const target = revisionModalSource;
              const note = revisionNoteInput.trim();
              setRevisionModalSource(null);
              setRevisionNoteInput('');
              await handleReviewStudentSource(target, 'request_revision', note);
            }}
            className="w-full max-w-md rounded-2xl border border-amber-300 dark:border-amber-700 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              طلب تعديل الملف: {revisionModalSource.title}
            </h3>
            <p className="text-xs text-slate-500">
              اكتب التعديل المطلوب ليظهر لصاحب الملف في صفحته ويتمكن من تعديله وإعادة إرساله للمراجعة.
            </p>
            <textarea
              required
              rows={3}
              value={revisionNoteInput}
              onChange={(e) => setRevisionNoteInput(e.target.value)}
              placeholder="مثال: يرجى استكمال باقي الصفحات أو توضيح عنوان الوحدة..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRevisionModalSource(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-amber-600 hover:bg-amber-700 text-white text-xs font-semibold"
              >
                إرسال طلب التعديل
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Student Edit & Resubmit Modal */}
      {resubmitModalSource && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleStudentResubmitSource}
            className="w-full max-w-lg rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              تعديل وإعادة إرسال للمراجعة
            </h3>
            {resubmitModalSource.revisionRequestedNote && (
              <div className="rounded-xl border border-amber-300 bg-amber-50 dark:bg-amber-950/30 p-3 text-xs text-amber-900 dark:text-amber-200">
                <strong>الملاحظة المطلوبة:</strong> {resubmitModalSource.revisionRequestedNote}
              </div>
            )}
            <div>
              <label className="block text-xs font-semibold mb-1">العنوان</label>
              <input
                required
                value={resubmitTitle}
                onChange={(e) => setResubmitTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">رابط خارجي (اختياري)</label>
              <input
                type="url"
                dir="ltr"
                value={resubmitLink}
                onChange={(e) => setResubmitLink(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">النص أو الملخص</label>
              <textarea
                rows={4}
                value={resubmitText}
                onChange={(e) => setResubmitText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setResubmitModalSource(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {saving ? 'جاري الإرسال...' : 'إعادة الإرسال للمراجعة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Reject Student Source Modal */}
      {rejectModalSource && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={async (e) => {
              e.preventDefault();
              const target = rejectModalSource;
              setRejectModalSource(null);
              await handleReviewStudentSource(target, 'reject', rejectReasonInput);
              setRejectReasonInput('');
            }}
            className="w-full max-w-md rounded-2xl border border-rose-300 dark:border-rose-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              رفض الملف: {rejectModalSource.title}
            </h3>
            <p className="text-xs text-slate-500">
              اكتب سبباً واضحاً ليظهر للطالب ويتمكن من تصحيحه وإعادة الرفع.
            </p>
            <textarea
              required
              rows={3}
              value={rejectReasonInput}
              onChange={(e) => setRejectReasonInput(e.target.value)}
              placeholder="مثال: النص ناقص أو يخص مقرراً آخر..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setRejectModalSource(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                تأكيد الرفض
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Personal Library Modal */}
      {personalModalOpen && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSavePersonalNote}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              إضافة عنصر في مكتبتي الشخصية
            </h3>
            <div>
              <label className="block text-xs font-semibold mb-1">العنوان</label>
              <input
                required
                value={personalTitle}
                onChange={(e) => setPersonalTitle(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">المقرر (اختياري)</label>
              <input
                value={personalCourseName}
                onChange={(e) => setPersonalCourseName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">ملاحظاتك الشخصية</label>
              <textarea
                rows={4}
                value={personalNote}
                onChange={(e) => setPersonalNote(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">رابط خارجي (اختياري)</label>
              <input
                type="url"
                dir="ltr"
                value={personalUrl}
                onChange={(e) => setPersonalUrl(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setPersonalModalOpen(false)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                حفظ في مكتبتي
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Report Modal */}
      {reportTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSubmitReport}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <h3 className="text-base font-bold text-slate-900 dark:text-white">
              الإبلاغ عن محتوى: {reportTarget.title}
            </h3>
            <select
              value={reportReason}
              onChange={(e) => setReportReason(e.target.value)}
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            >
              <option value="خطأ علمي أو نقص في الصفحات">خطأ علمي أو نقص في الصفحات</option>
              <option value="رابط لا يعمل أو ملف تالف">رابط لا يعمل أو ملف تالف</option>
              <option value="مصنف في مقرر أو قسم خاطئ">مصنف في مقرر أو قسم خاطئ</option>
              <option value="محتوى غير مناسب">محتوى غير مناسب</option>
            </select>
            <textarea
              rows={3}
              value={reportDetails}
              onChange={(e) => setReportDetails(e.target.value)}
              placeholder="اكتب توضيحاً مختصراً للمسؤولين..."
              className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
            />
            <div className="flex justify-end gap-2">
              <button
                type="button"
                onClick={() => setReportTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="px-5 py-2 rounded-xl bg-rose-600 text-white text-xs font-semibold"
              >
                إرسال البلاغ
              </button>
            </div>
          </form>
        </div>
      )}
      {/* Revision History Modal */}
      {historyModalSource && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <div className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 max-h-[85vh] flex flex-col">
            <div className="flex items-start justify-between gap-2">
              <div>
                <h3 className="text-base font-bold text-slate-900 dark:text-white flex items-center gap-2">
                  <History className="w-4 h-4 text-[#C89B3C]" />
                  <span>سجل إصدارات المرجع: {historyModalSource.title}</span>
                </h3>
                <p className="text-xs text-slate-500 mt-0.5 font-mono">
                  الإصدار الحالي: v{historyModalSource.versionNumber || 1}
                </p>
              </div>
              <button
                type="button"
                onClick={() => setHistoryModalSource(null)}
                className="px-3 py-1 rounded-lg border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
            <div className="overflow-y-auto space-y-2.5 pr-1 flex-1">
              {(historyModalSource.revisionHistory || []).length === 0 ? (
                <p className="text-xs text-slate-500 py-6 text-center">
                  لا توجد إصدارات سابقة مسجلة بعد.
                </p>
              ) : (
                [...(historyModalSource.revisionHistory || [])]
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
                      {(canManageSources || canApproveContent || ctx.isOwner) && rev.snapshotJson && (
                        <div className="pt-1">
                          <button
                            type="button"
                            disabled={restoringRevision}
                            onClick={async () => {
                              setRestoringRevision(true);
                              try {
                                const parsed = JSON.parse(rev.snapshotJson) as Partial<DiplomaSource>;
                                const restoredPayload: DiplomaSource = {
                                  ...historyModalSource,
                                  title: parsed.title || historyModalSource.title,
                                  bookName: parsed.bookName || historyModalSource.bookName,
                                  courseName: parsed.courseName || historyModalSource.courseName,
                                  docCategory: parsed.docCategory || historyModalSource.docCategory,
                                  extractedText:
                                    typeof parsed.extractedText === 'string'
                                      ? parsed.extractedText
                                      : historyModalSource.extractedText,
                                  focusPoints: Array.isArray(parsed.focusPoints)
                                    ? parsed.focusPoints
                                    : historyModalSource.focusPoints,
                                  approvalStatus:
                                    parsed.approvalStatus || historyModalSource.approvalStatus,
                                  approvedForExams:
                                    typeof parsed.approvedForExams === 'boolean'
                                      ? parsed.approvedForExams
                                      : historyModalSource.approvedForExams,
                                };
                                await saveDiplomaSource(restoredPayload);
                                const nextVersionNum =
                                  Math.max(
                                    1,
                                    Number(historyModalSource.versionNumber) ||
                                      (historyModalSource.revisionHistory?.length || 0)
                                  ) + (historyModalSource.createdAt ? 1 : 0);
                                const updatedLocal: DiplomaSource = {
                                  ...restoredPayload,
                                  versionNumber: nextVersionNum,
                                  updatedAt: new Date().toISOString(),
                                };
                                ctx.onPatchLocalState({
                                  diplomaSources: ctx.sources.map((x) =>
                                    x.id === updatedLocal.id ? updatedLocal : x
                                  ),
                                });
                                setHistoryModalSource(updatedLocal);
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
      {/* Edit Subject Modal (Rename, Restyle, Department Scope) */}
      {editSubjectTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4">
          <form
            onSubmit={handleSaveEditSubject}
            className="w-full max-w-md rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تعديل المادة وتنسيقها
              </h3>
              <button
                type="button"
                onClick={() => setEditSubjectTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">اسم المادة</label>
              <input
                required
                value={editSubjName}
                onChange={(e) => setEditSubjName(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
              />
            </div>
            <div className="grid grid-cols-3 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">الأيقونة</label>
                <select
                  value={editSubjIcon}
                  onChange={(e) => setEditSubjIcon(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                >
                  <option value="📘">📘 كتاب</option>
                  <option value="🧠">🧠 علم نفس</option>
                  <option value="📚">📚 مناهج</option>
                  <option value="🎯">🎯 طرق تدريس</option>
                  <option value="💻">💻 تكنولوجيا</option>
                  <option value="📏">📏 قياس وتقويم</option>
                  <option value="🏛️">🏛️ أصول تربية</option>
                  <option value="📁">📁 مجلد عام</option>
                </select>
              </div>
              <div className="col-span-2">
                <label className="block text-xs font-semibold mb-1">التخصص المرتبط</label>
                <select
                  value={editSubjDeptId}
                  onChange={(e) => setEditSubjDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">مادة مشتركة لجميع التخصصات</option>
                  {ctx.departments
                    .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">لون تمييز البطاقة والهيدر</label>
              <div className="flex flex-wrap items-center gap-2">
                {SUBJECT_ACCENT_COLORS.map((c) => (
                  <button
                    key={c.id}
                    type="button"
                    onClick={() => setEditSubjAccent(c.id)}
                    className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1 text-[11px] font-bold ${
                      editSubjAccent === c.id
                        ? 'border-[#0A192F] bg-slate-100 dark:bg-slate-800'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    <span className="w-3 h-3 rounded-full" style={{ backgroundColor: c.id }} />
                    <span>{c.label}</span>
                  </button>
                ))}
              </div>
            </div>
            <div>
              <label className="block text-xs font-semibold mb-1">وصف المادة</label>
              <input
                value={editSubjDesc}
                onChange={(e) => setEditSubjDesc(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>
            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditSubjectTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold"
              >
                {saving ? 'جاري الحفظ...' : 'حفظ تعديلات المادة'}
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Full Edit / Move / Replace PDF Source Modal */}
      {editSourceTarget && (
        <div className="fixed inset-0 z-50 bg-slate-950/60 backdrop-blur-sm flex items-center justify-center p-4 overflow-y-auto">
          <form
            onSubmit={handleSaveEditedSource}
            className="w-full max-w-xl rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-6 space-y-4 my-6 max-h-[92vh] overflow-y-auto"
          >
            <div className="flex items-center justify-between gap-2">
              <h3 className="text-base font-bold text-slate-900 dark:text-white">
                تعديل وإعادة تقسيم الملف: {editSourceTarget.title}
              </h3>
              <button
                type="button"
                onClick={() => setEditSourceTarget(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-white"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">نقل / ربط بالمادة</label>
                <select
                  value={editSrcCourseId}
                  onChange={(e) => setEditSrcCourseId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">عام / حسب المادة الحالية</option>
                  {accessibleCourses.map((c) => (
                    <option key={c.id} value={c.id}>
                      {c.name}
                    </option>
                  ))}
                </select>
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">القسم داخل المادة</label>
                <input
                  list="diploma-edit-sections-list"
                  value={editSrcFolderSection}
                  onChange={(e) => setEditSrcFolderSection(e.target.value)}
                  placeholder="اختر قسماً أو اكتب اسماً جديداً..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                />
                <datalist id="diploma-edit-sections-list">
                  {(
                    accessibleCourses.find((c) => c.id === editSrcCourseId)?.librarySections ||
                    activeSubject?.allSections ||
                    ['ملازم الشرح', 'الشيتات والتدريبات', 'المراجعات النهائية', 'امتحانات سابقة', 'الكتاب المقرر']
                  ).map((sec) => (
                    <option key={sec} value={sec} />
                  ))}
                </datalist>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">عنوان الملف</label>
                <input
                  required
                  value={editSrcTitle}
                  onChange={(e) => setEditSrcTitle(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-sm"
                />
              </div>
              <div>
                <label className="block text-xs font-semibold mb-1">التصنيف</label>
                <select
                  value={editSrcCategory}
                  onChange={(e) => setEditSrcCategory(e.target.value as DiplomaDocCategory)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  {(Object.entries(DOC_CATEGORY_LABELS) as Array<[DiplomaDocCategory, string]>).map(([val, lbl]) => (
                    <option key={val} value={val}>
                      {lbl}
                    </option>
                  ))}
                </select>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 gap-3">
              <div>
                <label className="block text-xs font-semibold mb-1">التخصص</label>
                <select
                  value={editSrcDeptId}
                  onChange={(e) => setEditSrcDeptId(e.target.value)}
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                >
                  <option value="">مشترك / جميع التخصصات</option>
                  {ctx.departments
                    .filter((d) => !d.isShared && canAccessDepartment(ctx, d.id))
                    .map((d) => (
                      <option key={d.id} value={d.id}>
                        {d.name}
                      </option>
                    ))}
                </select>
              </div>
              {(canApproveContent || canManageSources || ctx.isOwner) && (
                <div>
                  <label className="block text-xs font-semibold mb-1">حالة الاعتماد</label>
                  <select
                    value={editSrcApproval}
                    onChange={(e) => setEditSrcApproval(e.target.value as DiplomaContentApprovalStatus)}
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  >
                    <option value="draft">مسودة</option>
                    <option value="pending_review">بانتظار المراجعة</option>
                    <option value="needs_revision">يحتاج تعديل</option>
                    <option value="approved">معتمد ومنشور</option>
                    <option value="rejected">مرفوض</option>
                  </select>
                </div>
              )}
            </div>

            {(canApproveContent || canManageSources || ctx.isOwner) && editSrcApproval === 'approved' && (
              <label className="flex items-center gap-2 rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50 dark:bg-slate-900/50 p-3 text-xs font-semibold cursor-pointer">
                <input
                  type="checkbox"
                  checked={editSrcApprovedForExams}
                  onChange={(e) => setEditSrcApprovedForExams(e.target.checked)}
                />
                <span>متاح لبناء الامتحانات وبنك الأسئلة</span>
              </label>
            )}

            <div className="flex flex-wrap items-center gap-3">
              <label className="cursor-pointer inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold">
                <Upload className="w-4 h-4 text-[#C89B3C]" />
                <span>
                  {extractingEditFile
                    ? 'جاري استخراج النص...'
                    : editSrcFileDataUrl
                    ? `استبدال الملف (${editSrcFileName || 'مرفق حالي'})`
                    : 'رفع / استبدال PDF / Word (حتى 50 ميجابايت)'}
                </span>
                <input
                  type="file"
                  accept="application/pdf,.pdf,.docx,.pptx,.txt,.md,.csv,.rtf,.json,.html,.htm,image/*"
                  onChange={handleEditSourceFileUpload}
                  className="hidden"
                />
              </label>
              {editSrcFileDataUrl && (
                <button
                  type="button"
                  onClick={() => {
                    setEditSrcFileDataUrl(undefined);
                    setEditSrcFileName(undefined);
                    setEditSrcFileMime(undefined);
                  }}
                  className="text-[11px] font-bold text-rose-600 hover:underline"
                >
                  حذف الملف المرفق
                </button>
              )}
              <input
                type="url"
                dir="ltr"
                value={editSrcLink}
                onChange={(e) => setEditSrcLink(e.target.value)}
                placeholder="رابط Drive خارجي (اختياري)"
                className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs font-mono"
              />
            </div>

            <div>
              <div className="flex items-center justify-between gap-2 mb-1">
                <label className="block text-xs font-semibold">نص المذكرة / الملخص</label>
                <span className={`text-[10px] font-bold ${editSrcText.trim().length > 0 ? 'text-emerald-600 dark:text-emerald-400' : 'text-slate-400'}`}>
                  {extractingEditFile
                    ? 'جاري القراءة...'
                    : editSrcText.trim().length > 0
                    ? `النص الحالي: ${editSrcText.trim().length.toLocaleString('ar-EG')} حرف`
                    : 'لا يوجد نص مستخرج'}
                </span>
              </div>
              <textarea
                rows={4}
                value={editSrcText}
                onChange={(e) => setEditSrcText(e.target.value)}
                className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
              />
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setEditSourceTarget(null)}
                className="px-4 py-2 rounded-xl border border-slate-300 dark:border-slate-700 text-xs font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                disabled={saving || extractingEditFile}
                className="px-5 py-2 rounded-xl bg-[#0A192F] text-white text-xs font-semibold disabled:opacity-50"
              >
                {extractingEditFile ? 'جاري قراءة الملف...' : saving ? 'جاري الحفظ...' : 'حفظ التعديلات'}
              </button>
            </div>
          </form>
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
                معاينة ملف PDF: {previewPdf.title}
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
