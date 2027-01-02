import React, { useEffect, useMemo, useState } from 'react';
import {
  Award,
  BarChart3,
  BookOpen,
  CalendarCheck,
  CheckCircle2,
  ClipboardList,
  Copy,
  CopyPlus,
  CreditCard,
  FileSpreadsheet,
  GraduationCap,
  Image as ImageIcon,
  Layers,
  Megaphone,
  MessageCircle,
  PenTool,
  Plus,
  Settings,
  Sparkles,
  Trophy,
  Users,
  Video,
} from 'lucide-react';
import {
  isFeatureEnabledForSection,
  PLATFORM_FEATURE_CATALOG,
  type Announcement,
  type AttendanceRecord,
  type Exam,
  type ExamAttempt,
  type Group,
  type GroupLeaderboardEntry,
  type HomeworkSubmission,
  type LibraryItem,
  type Payment,
  type PlatformDivision,
  type PlatformFeatureKey,
  type PlatformSettings,
  type QuestionBankItem,
  type ScheduleSlot,
  type SmartWhiteboard,
  type Student,
  type StudentAchievementState,
  type VideoLesson,
} from '../types';
import type { CurriculumEntry } from '../types/curriculum';
import type { PublishedPosterDeck } from '../types/poster';
import type { NavSection } from './DashboardView';
import {
  cloneExamToTarget,
  cloneLibraryItemToTarget,
  promoteStudentsGradeBatch,
} from '../services/platformService';
import { copyTextSafely, getShareableAppOrigin } from '../lib/clipboard';
import { buildWhatsAppUrl, isValidWhatsAppPhone } from '../lib/whatsapp';

interface SmartDivisionsWorkspaceViewProps {
  settings: PlatformSettings;
  students: Student[];
  groups: Group[];
  libraryItems: LibraryItem[];
  curriculumEntries?: CurriculumEntry[];
  publishedPosterDecks?: PublishedPosterDeck[];
  exams: Exam[];
  attempts: ExamAttempt[];
  questionBank: QuestionBankItem[];
  attendance: AttendanceRecord[];
  schedule: ScheduleSlot[];
  payments: Payment[];
  announcements: Announcement[];
  homeworkSubmissions: HomeworkSubmission[];
  achievementsList: StudentAchievementState[];
  groupLeaderboard: GroupLeaderboardEntry[];
  videoLessons?: VideoLesson[];
  whiteboards?: SmartWhiteboard[];
  isOwner?: boolean;
  initialDivisionId?: string;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

type DivSubTab =
  | 'overview'
  | 'students'
  | 'library'
  | 'videos'
  | 'whiteboard'
  | 'exams'
  | 'tasks'
  | 'attendance'
  | 'payments'
  | 'competitions'
  | 'announcements'
  | 'reports';

export const SmartDivisionsWorkspaceView: React.FC<SmartDivisionsWorkspaceViewProps> = ({
  settings,
  students,
  groups,
  libraryItems,
  curriculumEntries = [],
  publishedPosterDecks = [],
  exams,
  attempts,
  questionBank,
  attendance,
  schedule,
  payments,
  announcements,
  homeworkSubmissions,
  achievementsList,
  groupLeaderboard,
  videoLessons = [],
  whiteboards = [],
  isOwner = false,
  initialDivisionId,
  onNavigate,
  onRefresh,
  notify,
}) => {
  const divisions = useMemo<PlatformDivision[]>(() => {
    const custom = (settings.customDivisions || []).filter((d) => d.active !== false && !d.archived);
    if (custom.length > 0) return custom;
    return (settings.stages || []).map((st, idx) => ({
      id: `stage_virtual_${idx}`,
      name: `قسم ${st}`,
      description: `مساحة عمل متكاملة تشمل طلاب ومحتوى وامتحانات ${st} مع تحكم كامل في الميزات من الإعدادات.`,
      templateMode: 'center',
      stageFilter: st,
      color: idx === 0 ? '#0F766E' : idx === 1 ? '#1D4ED8' : '#0A192F',
      icon: '🏫',
      joinCode: `STG0${idx + 1}`,
      active: true,
      archived: false,
      createdAt: settings.updatedAt,
      updatedAt: settings.updatedAt,
    }));
  }, [settings]);

  const [selectedDivId, setSelectedDivId] = useState<string>(
    initialDivisionId || divisions[0]?.id || ''
  );
  const [subTab, setSubTab] = useState<DivSubTab>('overview');
  const [cloneSourceLibId, setCloneSourceLibId] = useState('');
  const [cloneSourceExamId, setCloneSourceExamId] = useState('');
  const [busy, setBusy] = useState(false);

  // Batch Promote / Archive state
  const [promoteTargetStage, setPromoteTargetStage] = useState(settings.stages?.[0] || 'المرحلة الإعدادية');
  const [promoteTargetGrade, setPromoteTargetGrade] = useState('');

  useEffect(() => {
    if (initialDivisionId && divisions.some((d) => d.id === initialDivisionId)) {
      setSelectedDivId(initialDivisionId);
    } else if (!divisions.some((d) => d.id === selectedDivId) && divisions[0]) {
      setSelectedDivId(divisions[0].id);
    }
  }, [initialDivisionId, divisions, selectedDivId]);

  const activeDiv = useMemo(
    () => divisions.find((d) => d.id === selectedDivId) || divisions[0] || null,
    [divisions, selectedDivId]
  );

  const checkFeature = (feat: PlatformFeatureKey): boolean => {
    if (!activeDiv) return true;
    const isVirtualStage = activeDiv.id.startsWith('stage_virtual_');
    if (!isVirtualStage && !isFeatureEnabledForSection(settings, `div:${activeDiv.id}`, feat)) {
      return false;
    }
    if (
      activeDiv.stageFilter &&
      !isFeatureEnabledForSection(settings, `stage:${activeDiv.stageFilter}`, feat)
    ) {
      return false;
    }
    return true;
  };

  const matchStudent = (s: Student): boolean => {
    if (s.isArchived || !activeDiv) return false;
    if (activeDiv.stageFilter && s.stage !== activeDiv.stageFilter) return false;
    if (activeDiv.gradeFilter && s.grade !== activeDiv.gradeFilter) return false;
    if (activeDiv.subjectFilter && !s.subjects.includes(activeDiv.subjectFilter)) return false;
    return true;
  };

  const divStudents = useMemo(() => students.filter(matchStudent), [students, activeDiv]);
  const divStudentIds = useMemo(() => new Set(divStudents.map((s) => s.id)), [divStudents]);

  const divGroups = useMemo(
    () =>
      groups.filter((g) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && g.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && g.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && g.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [groups, activeDiv]
  );

  const divLibrary = useMemo(
    () =>
      libraryItems.filter((item) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && item.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && item.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && item.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [libraryItems, activeDiv]
  );

  const divCurriculum = useMemo(
    () =>
      curriculumEntries.filter((entry) => {
        if (!activeDiv || !entry.approvedForOutputs) return false;
        if (activeDiv.stageFilter && entry.stage && entry.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && entry.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && entry.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [curriculumEntries, activeDiv]
  );

  const divPosters = useMemo(
    () =>
      publishedPosterDecks.filter((deck) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && deck.stage && deck.stage !== 'الكل' && deck.stage !== activeDiv.stageFilter) {
          return false;
        }
        if (activeDiv.gradeFilter && deck.grade && deck.grade !== 'الكل' && deck.grade !== activeDiv.gradeFilter) {
          return false;
        }
        if (activeDiv.subjectFilter && deck.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [publishedPosterDecks, activeDiv]
  );

  const divExams = useMemo(
    () =>
      exams.filter((ex) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && ex.stage && ex.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && ex.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && ex.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [exams, activeDiv]
  );

  const divExamIds = useMemo(() => new Set(divExams.map((e) => e.id)), [divExams]);
  const divAttempts = useMemo(
    () =>
      attempts.filter(
        (a) =>
          (divStudentIds.has(a.studentId) || divExamIds.has(a.examId)) &&
          a.status !== 'in_progress'
      ),
    [attempts, divStudentIds, divExamIds]
  );

  const divHomework = useMemo(
    () => homeworkSubmissions.filter((h) => divStudentIds.has(h.studentId)),
    [homeworkSubmissions, divStudentIds]
  );

  const divAttendance = useMemo(
    () => attendance.filter((a) => divStudentIds.has(a.studentId)),
    [attendance, divStudentIds]
  );

  const divPayments = useMemo(
    () => payments.filter((p) => divStudentIds.has(p.studentId)),
    [payments, divStudentIds]
  );

  const divSchedule = useMemo(
    () => schedule.filter((sc) => divGroups.some((g) => g.id === sc.groupId)),
    [schedule, divGroups]
  );

  const divAnnouncements = useMemo(
    () =>
      announcements.filter(
        (ann) =>
          ann.targetType === 'all' ||
          (ann.targetType === 'grade' && divStudents.some((s) => s.grade === ann.targetValue)) ||
          (ann.targetType === 'group' && divGroups.some((g) => g.id === ann.targetValue))
      ),
    [announcements, divStudents, divGroups]
  );

  const divTopStudents = useMemo(() => {
    const ptsMap = new Map<string, number>();
    for (const a of achievementsList) ptsMap.set(a.studentId, a.points || 0);
    return divStudents
      .map((s) => ({ student: s, points: ptsMap.get(s.id) || 0 }))
      .sort((a, b) => b.points - a.points)
      .slice(0, 10);
  }, [divStudents, achievementsList]);

  const divVideos = useMemo(
    () =>
      videoLessons.filter((v) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && v.stage && v.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && v.grade && v.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && v.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [videoLessons, activeDiv]
  );

  const divWhiteboards = useMemo(
    () =>
      whiteboards.filter((wb) => {
        if (!activeDiv) return false;
        if (activeDiv.stageFilter && wb.stage && wb.stage !== activeDiv.stageFilter) return false;
        if (activeDiv.gradeFilter && wb.grade && wb.grade !== activeDiv.gradeFilter) return false;
        if (activeDiv.subjectFilter && wb.subject !== activeDiv.subjectFilter) return false;
        return true;
      }),
    [whiteboards, activeDiv]
  );

  const tabDefinitions: Array<{
    id: DivSubTab;
    label: string;
    feature?: PlatformFeatureKey;
    icon: React.ComponentType<{ className?: string }>;
  }> = [
    { id: 'overview', label: 'نظرة عامة والقسم', icon: Layers },
    { id: 'students', label: `الطلاب والمجموعات (${divStudents.length})`, icon: Users },
    {
      id: 'library',
      label: `المكتبة والمناهج (${divLibrary.length + divCurriculum.length + divPosters.length})`,
      feature: 'library',
      icon: BookOpen,
    },
    { id: 'videos', label: `الحصص المسجلة (${divVideos.length})`, feature: 'video_lessons', icon: Video },
    { id: 'whiteboard', label: `السبورة الذكية (${divWhiteboards.length})`, feature: 'whiteboard', icon: PenTool },
    { id: 'exams', label: `الامتحانات (${divExams.length})`, feature: 'exams', icon: FileSpreadsheet },
    { id: 'tasks', label: `التكليفات والواجبات (${divHomework.length})`, feature: 'tasks', icon: ClipboardList },
    { id: 'attendance', label: 'الحضور والجدول', feature: 'attendance', icon: CalendarCheck },
    { id: 'payments', label: 'المدفوعات', feature: 'payments', icon: CreditCard },
    { id: 'competitions', label: 'المسابقات والأوائل', feature: 'competitions', icon: Trophy },
    { id: 'announcements', label: 'الإعلانات والواتساب', feature: 'announcements', icon: Megaphone },
    { id: 'reports', label: 'التقارير', feature: 'reports', icon: BarChart3 },
  ];

  const visibleTabs = tabDefinitions.filter((t) => !t.feature || checkFeature(t.feature));

  useEffect(() => {
    if (!visibleTabs.some((t) => t.id === subTab)) {
      setSubTab('overview');
    }
  }, [activeDiv?.id, settings.sectionDisabledFeatures]);

  const handleCloneLib = async () => {
    if (!activeDiv || !cloneSourceLibId) return;
    const src = libraryItems.find((i) => i.id === cloneSourceLibId);
    if (!src) return;
    setBusy(true);
    try {
      await cloneLibraryItemToTarget({
        source: src,
        targetStage: activeDiv.stageFilter || src.stage,
        targetGrade: activeDiv.gradeFilter || src.grade,
        targetSubject: activeDiv.subjectFilter || src.subject,
      });
      setCloneSourceLibId('');
      notify('success', `تم نسخ "${src.title}" إلى قسم "${activeDiv.name}" بنجاح!`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handleCloneExam = async () => {
    if (!activeDiv || !cloneSourceExamId) return;
    const src = exams.find((e) => e.id === cloneSourceExamId);
    if (!src) return;
    setBusy(true);
    try {
      await cloneExamToTarget({
        source: src,
        targetStage: activeDiv.stageFilter || src.stage || 'المرحلة الإعدادية',
        targetGrade: activeDiv.gradeFilter || src.grade,
        targetSubject: activeDiv.subjectFilter || src.subject,
        targetGroupIds: divGroups.map((g) => g.id),
      });
      setCloneSourceExamId('');
      notify('success', `تم نسخ الامتحان "${src.title}" إلى قسم "${activeDiv.name}" كمسودة جاهزة!`);
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  const handlePromoteOrArchive = async (archiveInstead: boolean) => {
    if (divStudents.length === 0) return;
    setBusy(true);
    try {
      const targetGradeClean = promoteTargetGrade.trim() || divStudents[0].grade;
      const count = await promoteStudentsGradeBatch({
        students: divStudents,
        targetStage: promoteTargetStage,
        targetGrade: targetGradeClean,
        archiveInstead,
        groups,
      });
      notify(
        'success',
        archiveInstead
          ? `تمت أرشفة ${count} طالب مع الحفاظ الكامل على سجلاتهم التاريخية.`
          : `تم ترحيل ${count} طالب إلى ${targetGradeClean} بنجاح.`
      );
      await onRefresh();
    } finally {
      setBusy(false);
    }
  };

  if (!activeDiv) return null;

  const avgScorePct = (() => {
    const graded = divAttempts.filter((a) => (a.maxScore || 0) > 0);
    if (graded.length === 0) return 0;
    const sum = graded.reduce((acc, a) => acc + ((a.totalScore || 0) / (a.maxScore || 1)) * 100, 0);
    return Math.round(sum / graded.length);
  })();

  const attendancePct = (() => {
    if (divAttendance.length === 0) return 0;
    const present = divAttendance.filter((a) => a.status === 'present' || a.status === 'late').length;
    return Math.round((present / divAttendance.length) * 100);
  })();

  const totalCollected = divPayments.reduce((acc, p) => acc + (p.paidAmount || 0), 0);
  const joinUrl = `${getShareableAppOrigin()}/?register=1${
    activeDiv.id.startsWith('stage_virtual_')
      ? `&stage=${encodeURIComponent(activeDiv.stageFilter || '')}`
      : `&division=${encodeURIComponent(activeDiv.id)}`
  }`;

  const disabledCount = PLATFORM_FEATURE_CATALOG.filter((f) => !checkFeature(f.key)).length;

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Header & Division Selector */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <h1 className="text-lg font-display font-bold flex items-center gap-2">
              <Sparkles className="w-5 h-5 text-[#D4AF37]" />
              <span>الأقسام التعليمية الذكية (توريث كامل لمميزات المنصة)</span>
            </h1>
            <p className="text-xs text-slate-300 mt-0.5">
              أي قسم منشأ في المنصة يعمل كمنظومة مكتملة الأركان، ويُدار تشغيل وإلغاء مميزاته من الإعدادات بره.
            </p>
          </div>
          {isOwner && (
            <button
              type="button"
              onClick={() => onNavigate('settings', 'divisions_matrix')}
              className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold"
            >
              <Settings className="w-4 h-4" />
              <span>إدارة الأقسام والميزات من الإعدادات</span>
            </button>
          )}
        </div>

        <div className="flex items-center gap-2 overflow-x-auto pb-1">
          {divisions.map((d) => {
            const active = d.id === activeDiv.id;
            return (
              <button
                key={d.id}
                type="button"
                onClick={() => setSelectedDivId(d.id)}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2 text-xs font-bold whitespace-nowrap shrink-0 border transition-colors ${
                  active
                    ? 'bg-white text-[#0A192F] border-[#C89B3C]'
                    : 'bg-white/5 text-slate-200 border-white/10 hover:bg-white/10'
                }`}
              >
                <span>{d.icon}</span>
                <span>{d.name}</span>
              </button>
            );
          })}
        </div>

        {/* Sub-Tabs Filtered by Feature Matrix */}
        <div className="flex items-center gap-1.5 overflow-x-auto pt-1 border-t border-white/10">
          {visibleTabs.map((t) => {
            const Icon = t.icon;
            const active = subTab === t.id;
            return (
              <button
                key={t.id}
                type="button"
                onClick={() => setSubTab(t.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold whitespace-nowrap shrink-0 transition-colors ${
                  active ? 'bg-[#C89B3C] text-[#0A192F]' : 'text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{t.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Overview Tab */}
      {subTab === 'overview' && (
        <div className="space-y-4">
          <div className="grid grid-cols-2 md:grid-cols-4 gap-3">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
              <p className="text-xs text-slate-500">طلاب القسم</p>
              <p className="text-2xl font-bold tabular-nums mt-1">{divStudents.length}</p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
              <p className="text-xs text-slate-500">المكتبة والامتحانات</p>
              <p className="text-2xl font-bold tabular-nums mt-1">
                {divLibrary.length} / {divExams.length}
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
              <p className="text-xs text-slate-500">متوسط الدرجات والحضور</p>
              <p className="text-2xl font-bold tabular-nums mt-1">
                {avgScorePct}% · {attendancePct}%
              </p>
            </div>
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
              <p className="text-xs text-slate-500">المميزات المفعّلة للقسم</p>
              <p className="text-2xl font-bold tabular-nums text-emerald-600 mt-1">
                {PLATFORM_FEATURE_CATALOG.length - disabledCount} / {PLATFORM_FEATURE_CATALOG.length}
              </p>
            </div>
          </div>

          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h2 className="text-base font-bold text-slate-900 dark:text-white">
                  {activeDiv.icon} {activeDiv.name}
                </h2>
                <p className="text-slate-500 mt-0.5">
                  {activeDiv.description || 'قسم تعليمي شامل يرث جميع إمكانيات المنصة تلقائياً.'}
                </p>
              </div>
              <span className="rounded-lg bg-slate-100 dark:bg-slate-800 px-3 py-1 font-mono font-bold">
                كود القسم: {activeDiv.joinCode}
              </span>
            </div>

            <div className="flex flex-wrap items-center gap-2 pt-2">
              <button
                type="button"
                onClick={async () => {
                  const ok = await copyTextSafely(joinUrl);
                  notify(ok ? 'success' : 'info', ok ? 'تم نسخ رابط تسجيل القسم.' : joinUrl);
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 font-bold"
              >
                <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>نسخ رابط تسجيل طلاب القسم</span>
              </button>
              {checkFeature('poster_studio') && (
                <button
                  type="button"
                  onClick={() => onNavigate('poster_studio')}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 font-bold"
                >
                  <ImageIcon className="w-3.5 h-3.5" />
                  <span>فتح استوديو البوسترات المصوّرة لهذا القسم</span>
                </button>
              )}
              <a
                href={`https://wa.me/?text=${encodeURIComponent(
                  `مرحباً بكم في ${activeDiv.name} — منصة ${settings.teacherName}:\nيمكنكم التسجيل مباشرة عبر الرابط:\n${joinUrl}`
                )}`}
                target="_blank"
                rel="noopener noreferrer"
                className="inline-flex items-center gap-1.5 rounded-xl border border-emerald-400 text-emerald-700 dark:text-emerald-300 px-4 py-2 font-bold"
              >
                <MessageCircle className="w-3.5 h-3.5" />
                <span>مشاركة رابط القسم واتساب</span>
              </a>
            </div>
          </div>
        </div>
      )}

      {/* Students & Grade Promotion Tab */}
      {subTab === 'students' && (
        <div className="space-y-4">
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
            <div className="flex flex-wrap items-center justify-between gap-2">
              <h3 className="text-sm font-bold flex items-center gap-2">
                <GraduationCap className="w-4 h-4 text-[#C89B3C]" />
                <span>ترحيل العام الدراسي / أرشفة طلاب القسم ({divStudents.length} طالب)</span>
              </h3>
              <button
                type="button"
                onClick={() => onNavigate('students', 'add')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إضافة طالب جديد</span>
              </button>
            </div>
            {isOwner && divStudents.length > 0 && (
              <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
                <select
                  value={promoteTargetStage}
                  onChange={(e) => setPromoteTargetStage(e.target.value)}
                  className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                >
                  {(settings.stages || []).map((st) => (
                    <option key={st} value={st}>
                      {st}
                    </option>
                  ))}
                </select>
                <input
                  type="text"
                  value={promoteTargetGrade}
                  onChange={(e) => setPromoteTargetGrade(e.target.value)}
                  placeholder="الصف الجديد عند الترحيل (مثال: الصف الثاني الإعدادي)"
                  className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5"
                />
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePromoteOrArchive(false)}
                  className="rounded-lg bg-emerald-700 text-white px-3 py-1.5 font-bold"
                >
                  ترحيل للصف التالي
                </button>
                <button
                  type="button"
                  disabled={busy}
                  onClick={() => void handlePromoteOrArchive(true)}
                  className="rounded-lg border border-amber-400 text-amber-700 dark:text-amber-300 px-3 py-1.5 font-bold"
                >
                  أرشفة الدفعة
                </button>
              </div>
            )}

            <div className="divide-y divide-slate-100 dark:divide-slate-800">
              {divStudents.map((stu) => (
                <div key={stu.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="font-bold text-slate-900 dark:text-white">{stu.fullName}</p>
                    <p className="text-[11px] text-slate-500">
                      {stu.grade} · {stu.system} · {stu.subjects.join('، ')}
                    </p>
                  </div>
                  <div className="flex items-center gap-2">
                    {isValidWhatsAppPhone(stu.parentPhone) && (
                      <a
                        href={buildWhatsAppUrl(
                          stu.parentPhone,
                          `مرحباً ولي أمر الطالب/ة ${stu.fullName} — متابعة من ${activeDiv.name}:`
                        )}
                        target="_blank"
                        rel="noopener noreferrer"
                        className="inline-flex items-center gap-1 rounded-lg border border-emerald-400 text-emerald-700 px-2.5 py-1 font-semibold"
                      >
                        <MessageCircle className="w-3 h-3" />
                        <span>واتساب ولي الأمر</span>
                      </a>
                    )}
                  </div>
                </div>
              ))}
              {divStudents.length === 0 && (
                <p className="py-4 text-center text-slate-400">لا يوجد طلاب مطابقون لفلاتر هذا القسم حالياً.</p>
              )}
            </div>
          </div>
        </div>
      )}

      {/* Library & Cross-Section Cloning Tab */}
      {subTab === 'library' && checkFeature('library') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">مكتبة القسم ونسخ المصادر من الأقسام الأخرى</h3>
            <button
              type="button"
              onClick={() => onNavigate('library', 'upload')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>إضافة مصدر للمكتبة</span>
            </button>
          </div>

          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
            <CopyPlus className="w-4 h-4 text-[#C89B3C]" />
            <span className="font-bold">نسخ ملف/مذكرة من قسم آخر إلى هنا:</span>
            <select
              value={cloneSourceLibId}
              onChange={(e) => setCloneSourceLibId(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
            >
              <option value="">اختر مصدراً لنسخه...</option>
              {libraryItems.map((it) => (
                <option key={it.id} value={it.id}>
                  {it.title} ({it.grade} - {it.subject})
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy || !cloneSourceLibId}
              onClick={() => void handleCloneLib()}
              className="rounded-lg bg-[#C89B3C] text-[#0A192F] px-3.5 py-1.5 font-bold disabled:opacity-50"
            >
              نسخ للقسم
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {divLibrary.map((it) => (
              <div key={it.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                <p className="font-bold text-slate-900 dark:text-white">{it.title}</p>
                <p className="text-[11px] text-slate-500">
                  {it.grade} · {it.subject} {it.lesson ? `· ${it.lesson}` : ''}
                </p>
              </div>
            ))}
            {divLibrary.length === 0 && divCurriculum.length === 0 && divPosters.length === 0 && (
              <p className="text-slate-400 col-span-2 py-4 text-center">لا توجد مصادر مضافة لهذا القسم بعد.</p>
            )}
          </div>

          {divCurriculum.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">
                  دروس مركز المناهج المعتمدة لهذا القسم ({divCurriculum.length})
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigate('curriculum_hub')}
                  className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                >
                  فتح في مركز المناهج ←
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {divCurriculum.map((ce) => (
                  <div key={ce.id} className="rounded-xl border border-emerald-200 dark:border-emerald-900/50 bg-emerald-50/40 dark:bg-emerald-950/20 p-3 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">{ce.lesson}</p>
                    <p className="text-[11px] text-slate-500">{ce.educationSystem} · {ce.grade} · {ce.subject}</p>
                  </div>
                ))}
              </div>
            </div>
          )}

          {divPosters.length > 0 && (
            <div className="pt-3 border-t border-slate-200 dark:border-slate-800 space-y-2.5">
              <div className="flex items-center justify-between">
                <h4 className="font-bold text-slate-800 dark:text-slate-200">
                  البوسترات والملخصات المصورة للقسم ({divPosters.length})
                </h4>
                <button
                  type="button"
                  onClick={() => onNavigate('poster_studio')}
                  className="text-[11px] font-bold text-[#C89B3C] hover:underline"
                >
                  فتح استوديو البوسترات ←
                </button>
              </div>
              <div className="grid grid-cols-1 md:grid-cols-2 gap-2.5">
                {divPosters.map((dk) => (
                  <div key={dk.id} className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/30 dark:bg-amber-950/15 p-3 space-y-1">
                    <p className="font-bold text-slate-900 dark:text-white">{dk.title}</p>
                    <p className="text-[11px] text-slate-500">{dk.grade} · {dk.subject} · {dk.pageCount} صفحات</p>
                  </div>
                ))}
              </div>
            </div>
          )}
        </div>
      )}

      {/* Video Lessons Tab */}
      {subTab === 'videos' && checkFeature('video_lessons') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <Video className="w-4 h-4 text-[#C89B3C]" />
              <span>الحصص المسجلة والمحمية للقسم ({divVideos.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('video_studio')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>فتح استوديو الفيديو</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {divVideos.map((v) => (
              <div key={v.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{v.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {v.grade} · {v.subject} {v.lesson ? `· ${v.lesson}` : ''}
                  </p>
                </div>
                <span className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${v.published ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'}`}>
                  {v.published ? 'منشور' : 'مسودة'}
                </span>
              </div>
            ))}
            {divVideos.length === 0 && (
              <p className="text-slate-400 col-span-2 py-4 text-center">لا توجد حصص فيديو مخصصة لهذا القسم بعد.</p>
            )}
          </div>
        </div>
      )}

      {/* Smart Whiteboard Tab */}
      {subTab === 'whiteboard' && checkFeature('whiteboard') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold flex items-center gap-2">
              <PenTool className="w-4 h-4 text-[#C89B3C]" />
              <span>لوحات السبورة الذكية للقسم ({divWhiteboards.length})</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('smart_whiteboard')}
              className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
              <span>فتح السبورة الذكية التفاعلية</span>
            </button>
          </div>
          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {divWhiteboards.map((wb) => (
              <div key={wb.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{wb.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {wb.grade} · {wb.subject} · {wb.pages.length} شريحة
                  </p>
                </div>
                {wb.isLive ? (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-rose-100 text-rose-700 animate-pulse">
                    بث مباشر
                  </span>
                ) : (
                  <span className="px-2 py-0.5 rounded-md text-[10px] font-bold bg-slate-100 text-slate-600">
                    {wb.sharedWithStudents ? 'متاح للطلاب' : 'مسودة'}
                  </span>
                )}
              </div>
            ))}
            {divWhiteboards.length === 0 && (
              <p className="text-slate-400 col-span-2 py-4 text-center">لا توجد سبورات ذكية محفوظة لهذا القسم بعد.</p>
            )}
          </div>
        </div>
      )}

      {/* Exams & Cross-Section Exam Cloning Tab */}
      {subTab === 'exams' && checkFeature('exams') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-2">
            <h3 className="text-sm font-bold">
              امتحانات القسم ({divExams.length}) · أسئلة البنك المطابقة ({questionBank.filter((q) => !activeDiv.gradeFilter || q.grade === activeDiv.gradeFilter).length})
            </h3>
            <div className="flex flex-wrap items-center gap-2">
              <button
                type="button"
                onClick={() => onNavigate('exams', 'paper_solver')}
                className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 text-amber-900 dark:text-[#D4AF37] px-3 py-1.5 font-bold"
              >
                <Sparkles className="w-3.5 h-3.5" />
                <span>حل ورقة من المذكرة</span>
              </button>
              <button
                type="button"
                onClick={() => onNavigate('exams', 'factory')}
                className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
              >
                <Plus className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>إنشاء امتحان جديد</span>
              </button>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 p-3 rounded-xl bg-slate-50 dark:bg-slate-900/50 border border-slate-200 dark:border-slate-800">
            <CopyPlus className="w-4 h-4 text-[#C89B3C]" />
            <span className="font-bold">نسخ امتحان كامل من قسم آخر إلى هنا:</span>
            <select
              value={cloneSourceExamId}
              onChange={(e) => setCloneSourceExamId(e.target.value)}
              className="flex-1 min-w-[200px] rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
            >
              <option value="">اختر امتحاناً لنسخه...</option>
              {exams.map((ex) => (
                <option key={ex.id} value={ex.id}>
                  {ex.title} ({ex.grade} · {ex.questions.length} سؤال)
                </option>
              ))}
            </select>
            <button
              type="button"
              disabled={busy || !cloneSourceExamId}
              onClick={() => void handleCloneExam()}
              className="rounded-lg bg-[#C89B3C] text-[#0A192F] px-3.5 py-1.5 font-bold disabled:opacity-50"
            >
              نسخ الامتحان
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
            {divExams.map((ex) => (
              <div key={ex.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 flex items-center justify-between gap-2">
                <div>
                  <p className="font-bold text-slate-900 dark:text-white">{ex.title}</p>
                  <p className="text-[11px] text-slate-500">
                    {ex.grade} · {ex.subject} · {ex.questions.length} سؤال · {ex.durationMinutes} د
                  </p>
                </div>
                <span
                  className={`px-2 py-0.5 rounded-md text-[10px] font-bold ${
                    ex.published ? 'bg-emerald-50 text-emerald-700' : 'bg-slate-100 text-slate-600'
                  }`}
                >
                  {ex.published ? 'منشور' : 'مسودة'}
                </span>
              </div>
            ))}
          </div>
        </div>
      )}

      {/* Tasks Tab */}
      {subTab === 'tasks' && checkFeature('tasks') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">واجبات وتسليمات طلاب القسم ({divHomework.length})</h3>
            <button
              type="button"
              onClick={() => onNavigate('results', 'homework')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              فتح مركز التصحيح الكامل
            </button>
          </div>
          {divHomework.slice(0, 12).map((h) => (
            <div key={h.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex items-center justify-between">
              <div>
                <p className="font-bold">{h.title} — {h.studentName}</p>
                <p className="text-[11px] text-slate-500">{h.subject} · {h.grade}</p>
              </div>
              <span className="font-bold text-[#C89B3C]">
                {h.status === 'reviewed' ? `تمت المراجعة (${h.score ?? '-'})` : 'بانتظار التصحيح'}
              </span>
            </div>
          ))}
          {divHomework.length === 0 && <p className="text-center text-slate-400 py-4">لا توجد واجبات مصورة مسجلة لهذا القسم بعد.</p>}
        </div>
      )}

      {/* Attendance Tab */}
      {subTab === 'attendance' && checkFeature('attendance') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">جدول وحضور القسم (نسبة الحضور: {attendancePct}%)</h3>
            <button
              type="button"
              onClick={() => onNavigate('schedule_attendance', 'attendance')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              تسجيل الحضور والغياب
            </button>
          </div>
          <p className="text-slate-500">الحصص المجدولة لمجموعات القسم: <strong>{divSchedule.length}</strong> حصة · إجمالي سجلات الحضور: <strong>{divAttendance.length}</strong>.</p>
        </div>
      )}

      {/* Payments Tab */}
      {subTab === 'payments' && checkFeature('payments') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">المتحصلات المالية للقسم ({totalCollected.toLocaleString('ar-EG')} ج.م)</h3>
            <button
              type="button"
              onClick={() => onNavigate('payments', 'payments')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              إدارة المدفوعات والمذكرات
            </button>
          </div>
          <p className="text-slate-500">عدد إيصالات السداد المسجلة لطلاب القسم: <strong>{divPayments.length}</strong>.</p>
        </div>
      )}

      {/* Competitions & Honor Roll Tab */}
      {subTab === 'competitions' && checkFeature('competitions') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold flex items-center gap-1.5">
              <Award className="w-4 h-4 text-[#C89B3C]" />
              <span>لوحة أوائل القسم حسب النقاط</span>
            </h3>
            <button
              type="button"
              onClick={() => onNavigate('students', 'excellence')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              منح نقاط ومكافآت
            </button>
          </div>
          <div className="divide-y divide-slate-100 dark:divide-slate-800">
            {divTopStudents.map((row, idx) => (
              <div key={row.student.id} className="py-2 flex items-center justify-between">
                <span className="font-bold">
                  #{idx + 1} · {row.student.fullName} ({row.student.grade})
                </span>
                <span className="font-bold text-[#C89B3C] tabular-nums">{row.points} نقطة</span>
              </div>
            ))}
          </div>
          {groupLeaderboard.length > 0 && (
            <p className="text-[11px] text-slate-500 pt-2">
              المجموعات النشطة بالقسم: {divGroups.length} مجموعة.
            </p>
          )}
        </div>
      )}

      {/* Announcements & WhatsApp Tab */}
      {subTab === 'announcements' && checkFeature('announcements') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">إعلانات ورسائل القسم ({divAnnouncements.length})</h3>
            <button
              type="button"
              onClick={() => onNavigate('announcements', 'announcements')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              نشر إعلان أو إرسال واتساب
            </button>
          </div>
          {divAnnouncements.slice(0, 8).map((a) => (
            <div key={a.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3">
              <p className="font-bold">{a.title}</p>
              <p className="text-slate-500 mt-0.5">{a.body}</p>
            </div>
          ))}
        </div>
      )}

      {/* Reports Tab */}
      {subTab === 'reports' && checkFeature('reports') && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 text-xs">
          <div className="flex items-center justify-between">
            <h3 className="text-sm font-bold">التقرير التنفيذي لقسم: {activeDiv.name}</h3>
            <button
              type="button"
              onClick={() => onNavigate('results', 'reports')}
              className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold"
            >
              التحليلات والتقارير الشاملة
            </button>
          </div>
          <div className="grid grid-cols-2 sm:grid-cols-4 gap-3">
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
              <p className="text-slate-500">الطلاب</p>
              <p className="text-lg font-bold tabular-nums">{divStudents.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
              <p className="text-slate-500">محاولات الامتحانات</p>
              <p className="text-lg font-bold tabular-nums">{divAttempts.length}</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
              <p className="text-slate-500">متوسط الدرجات</p>
              <p className="text-lg font-bold tabular-nums">{avgScorePct}%</p>
            </div>
            <div className="p-3 rounded-xl bg-slate-50 dark:bg-slate-900">
              <p className="text-slate-500">نسبة الحضور</p>
              <p className="text-lg font-bold tabular-nums">{attendancePct}%</p>
            </div>
          </div>
          <p className="text-emerald-700 dark:text-emerald-300 flex items-center gap-1.5 pt-1">
            <CheckCircle2 className="w-4 h-4" />
            <span>جميع بيانات وتقارير هذا القسم متصلة لحظياً بقاعدة البيانات ويمكن تصديرها من شاشة التقارير.</span>
          </p>
        </div>
      )}
    </div>
  );
};
