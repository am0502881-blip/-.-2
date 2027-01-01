import React, { useEffect, useMemo, useState } from 'react';
import {
  BookOpen,
  ClipboardList,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  HelpCircle,
  Home,
  Image as ImageIcon,
  Layers,
  Library,
  MessageCircle,
  PenTool,
  Radio,
  ShieldCheck,
  Trophy,
  Users,
  Video,
  X,
} from 'lucide-react';
import {
  DEFAULT_DIPLOMA_COHORT,
  DEFAULT_DIPLOMA_DEPARTMENTS,
  DEFAULT_DIPLOMA_TRACKS,
  DEFAULT_SHARED_DIPLOMA_COURSES,
  isDiplomaFeatureEnabled,
  type DiplomaActivityLog,
  type DiplomaAdminPermission,
  type DiplomaAttempt,
  type DiplomaBankQuestion,
  type DiplomaCohort,
  type DiplomaCompetition,
  type DiplomaContentReport,
  type DiplomaCourse,
  type DiplomaCustomBlock,
  type DiplomaDepartment,
  type DiplomaExam,
  type DiplomaInvite,
  type DiplomaJoinRequest,
  type DiplomaLesson,
  type DiplomaLessonPlan,
  type DiplomaMember,
  type DiplomaMemberRole,
  type DiplomaMistake,
  type DiplomaNotice,
  type DiplomaNotification,
  type DiplomaPersonalLibraryItem,
  type DiplomaPointLog,
  type DiplomaPointsConfig,
  type DiplomaQnaQuestion,
  type DiplomaRewardItem,
  type DiplomaRewardRedemption,
  type DiplomaSource,
  type DiplomaStudyGroup,
  type DiplomaStudyProgress,
  type DiplomaTask,
  type DiplomaTaskSubmission,
  type DiplomaTrack,
  type DiplomaUnit,
  type PlatformFeatureKey,
  type PlatformSettings,
  type SmartWhiteboard,
  type VideoLesson,
  type VideoWatchProgress,
} from '../types';
import { canAccessDepartment, hasDiplomaPerm, isDiplomaAdminExpired, isDiplomaAdminUser, type DiplomaHubSection, type DiplomaPatchPayload, type DiplomaPreselectedExamScope, type DiplomaSharedContext } from './diploma/diplomaTypes';
import { DiplomaHomeDashboard } from './diploma/DiplomaHomeDashboard';
import { DiplomaTracksAndDeptsView } from './diploma/DiplomaTracksAndDeptsView';
import { DiplomaSharedCoursesView } from './diploma/DiplomaSharedCoursesView';
import { DiplomaCourseWorkspaceView } from './diploma/DiplomaCourseWorkspaceView';
import { DiplomaLibrariesView } from './diploma/DiplomaLibrariesView';
import { DiplomaExamsEngineView } from './diploma/DiplomaExamsEngineView';
import { DiplomaTasksCenterView } from './diploma/DiplomaTasksCenterView';
import { DiplomaCommunityView } from './diploma/DiplomaCommunityView';
import { DiplomaCompetitionsView } from './diploma/DiplomaCompetitionsView';
import { DiplomaDirectorAdminView } from './diploma/DiplomaDirectorAdminView';
import { ProtectedVideoPlayer, VideoStudioView } from './VideoStudioView';
import { LiveWhiteboardViewer, SmartWhiteboardView } from './SmartWhiteboardView';
import { PlatformUserGuideView } from './PlatformUserGuideView';
import { PosterStudioView } from './PosterStudioView';
import type { PosterLaunchPrefill } from '../types/poster';
import { DEFAULT_PLATFORM_SETTINGS } from '../services/platformService';
import {
  buildLearningTechDiplomaBundle,
  LEARNING_TECH_APPS_QUESTIONS,
  LEARNING_TECH_COURSE_ID,
  LEARNING_TECH_COURSE_NAME,
  LEARNING_TECH_EXAM_COUNT,
} from '../data/learningTechAppsQuestions';

interface TeacherDiplomaHubViewProps {
  tracks?: DiplomaTrack[];
  cohorts?: DiplomaCohort[];
  departments?: DiplomaDepartment[];
  courses?: DiplomaCourse[];
  units?: DiplomaUnit[];
  lessons?: DiplomaLesson[];
  questionBank?: DiplomaBankQuestion[];
  sources: DiplomaSource[];
  exams: DiplomaExam[];
  attempts: DiplomaAttempt[];
  departmentAttempts?: DiplomaAttempt[];
  mistakes: DiplomaMistake[];
  members?: DiplomaMember[];
  invites?: DiplomaInvite[];
  joinRequests?: DiplomaJoinRequest[];
  personalLibrary?: DiplomaPersonalLibraryItem[];
  tasks?: DiplomaTask[];
  taskSubmissions?: DiplomaTaskSubmission[];
  notices?: DiplomaNotice[];
  studyProgress?: DiplomaStudyProgress | null;
  qnaQuestions?: DiplomaQnaQuestion[];
  lessonPlans?: DiplomaLessonPlan[];
  studyGroups?: DiplomaStudyGroup[];
  contentReports?: DiplomaContentReport[];
  notifications?: DiplomaNotification[];
  activityLogs?: DiplomaActivityLog[];
  competitions?: DiplomaCompetition[];
  pointLogs?: DiplomaPointLog[];
  rewardItems?: DiplomaRewardItem[];
  rewardRedemptions?: DiplomaRewardRedemption[];
  customBlocks?: DiplomaCustomBlock[];
  pointsConfig?: DiplomaPointsConfig | null;
  platformSettings?: PlatformSettings | null;
  videoLessons?: VideoLesson[];
  videoProgress?: VideoWatchProgress[];
  whiteboards?: SmartWhiteboard[];
  isOwner?: boolean;
  memberRole?: 'owner' | DiplomaMemberRole;
  adminPermissions?: DiplomaAdminPermission[];
  memberProfile?: DiplomaMember | null;
  assignedTrackIds?: string[];
  assignedDepartmentIds?: string[];
  assignedCourseIds?: string[];
  assignedDepartmentId?: string;
  assignedDepartmentName?: string;
  currentUserUid?: string;
  currentUserName?: string;
  subAction?: string;
  subActionNonce?: number;
  readOnlyDemo?: boolean;
  initialPreviewMemberId?: string;
  onClearInitialPreview?: () => void;
  onPatchLocalState: (patch: DiplomaPatchPayload) => void;
  onRefresh: () => Promise<void>;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
}

export const TeacherDiplomaHubView: React.FC<TeacherDiplomaHubViewProps> = ({
  tracks,
  cohorts,
  departments,
  courses,
  units = [],
  lessons = [],
  questionBank = [],
  sources,
  exams,
  attempts,
  departmentAttempts = [],
  mistakes,
  members = [],
  invites = [],
  joinRequests = [],
  personalLibrary = [],
  tasks = [],
  taskSubmissions = [],
  notices = [],
  studyProgress = null,
  qnaQuestions = [],
  lessonPlans = [],
  studyGroups = [],
  contentReports = [],
  notifications = [],
  activityLogs = [],
  competitions = [],
  pointLogs = [],
  rewardItems = [],
  rewardRedemptions = [],
  customBlocks = [],
  pointsConfig = null,
  platformSettings = null,
  videoLessons = [],
  videoProgress = [],
  whiteboards = [],
  isOwner = false,
  memberRole = 'member',
  adminPermissions = [],
  memberProfile = null,
  assignedTrackIds,
  assignedDepartmentIds,
  assignedCourseIds,
  assignedDepartmentId,
  assignedDepartmentName,
  currentUserUid = '',
  currentUserName = 'عضو الدبلومة',
  subAction,
  subActionNonce,
  readOnlyDemo = false,
  initialPreviewMemberId,
  onClearInitialPreview,
  onPatchLocalState,
  onRefresh,
  notify,
}) => {
  const [section, setSection] = useState<DiplomaHubSection>('home');
  const [selectedCourseId, setSelectedCourseId] = useState<string | null>(null);
  const [preselectedExamScope, setPreselectedExamScope] =
    useState<DiplomaPreselectedExamScope | null>(null);
  const [mediaSubMode, setMediaSubMode] = useState<'videos' | 'whiteboard'>('videos');
  const [activeWatchVideo, setActiveWatchVideo] = useState<VideoLesson | null>(null);
  const [activeViewBoard, setActiveViewBoard] = useState<SmartWhiteboard | null>(null);
  const [posterPrefill, setPosterPrefill] = useState<PosterLaunchPrefill | null>(null);
  const [previewAdminMemberId, setPreviewAdminMemberId] = useState<string>(
    () => initialPreviewMemberId || ''
  );

  useEffect(() => {
    if (isOwner && initialPreviewMemberId) {
      setPreviewAdminMemberId(initialPreviewMemberId);
      onClearInitialPreview?.();
    }
  }, [initialPreviewMemberId, isOwner, onClearInitialPreview]);

  useEffect(() => {
    if (!subAction) return;
    if (subAction === 'mistakes') {
      setPreselectedExamScope({
        openSelfExam: true,
        openMistakesTab: true,
        nonce: Date.now(),
      });
      setSection('exams');
      return;
    }
    const mapped: Record<string, DiplomaHubSection> = {
      home: 'home',
      overview: 'home',
      tracks_depts: 'tracks_depts',
      shared_courses: 'shared_courses',
      course_workspace: 'course_workspace',
      libraries: 'libraries',
      sources: 'libraries',
      videos_whiteboard: 'videos_whiteboard',
      poster_studio: 'poster_studio',
      exams: 'exams',
      bubble_exam: 'exams',
      tasks: 'tasks',
      community: 'community',
      competitions: 'competitions',
      director_admin: 'director_admin',
      guide: 'guide',
    };
    const next = mapped[subAction];
    if (next) {
      setSection(next);
    }
  }, [subAction, subActionNonce]);

  const effectiveTracks = useMemo<DiplomaTrack[]>(
    () =>
      tracks && tracks.length > 0
        ? tracks
        : DEFAULT_DIPLOMA_TRACKS.map((t) => ({
            ...t,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [tracks]
  );
  const effectiveCohorts = useMemo<DiplomaCohort[]>(
    () =>
      cohorts && cohorts.length > 0
        ? cohorts
        : [
            {
              ...DEFAULT_DIPLOMA_COHORT,
              createdAt: '2026-01-01T00:00:00.000Z',
              updatedAt: '2026-01-01T00:00:00.000Z',
            },
          ],
    [cohorts]
  );
  const effectiveDepartments = useMemo<DiplomaDepartment[]>(
    () =>
      departments && departments.length > 0
        ? departments
        : DEFAULT_DIPLOMA_DEPARTMENTS.map((d) => ({
            ...d,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [departments]
  );
  const rawCoursesList = courses || [];
  const baseEffectiveCourses = useMemo<DiplomaCourse[]>(
    () =>
      courses && courses.length > 0
        ? courses
        : DEFAULT_SHARED_DIPLOMA_COURSES.map((c) => ({
            ...c,
            createdAt: '2026-01-01T00:00:00.000Z',
            updatedAt: '2026-01-01T00:00:00.000Z',
          })),
    [courses]
  );

  // Track real cloud persistence (Firestore props only — never inflated by bundled fallback)
  const ltaPersistedStatus = useMemo(() => {
    const courseSaved = rawCoursesList.some((c) => c.id === LEARNING_TECH_COURSE_ID);
    const examsCount = exams.filter((e) => e.id.startsWith('dexm_lta_v2_')).length;
    const questionsCount = questionBank.filter((q) => q.id.startsWith('dbkq_lta_')).length;
    return {
      courseSaved,
      examsCount,
      questionsCount,
      totalExams: LEARNING_TECH_EXAM_COUNT,
      totalQuestions: LEARNING_TECH_APPS_QUESTIONS.length,
    };
  }, [rawCoursesList, exams, questionBank]);

  // Built-in fallback bundle so تطبيقات تكنولوجيا التعلم (801Q · 26 exams) is always visible & solvable
  const ltaPreviewBundle = useMemo(() => {
    const allDeptIds = effectiveDepartments
      .filter((d) => !d.isShared && !d.archived)
      .map((d) => d.id);
    return buildLearningTechDiplomaBundle({
      createdByUid: currentUserUid || 'system',
      createdByName: currentUserName || 'بنك المنصة الجاهز',
      isOwner: true,
      allDepartmentIds: allDeptIds,
      publishOfficially: true,
    });
  }, [effectiveDepartments, currentUserUid, currentUserName]);

  const effectiveCourses = useMemo<DiplomaCourse[]>(() => {
    if (baseEffectiveCourses.some((c) => c.id === LEARNING_TECH_COURSE_ID)) {
      return baseEffectiveCourses;
    }
    return [...baseEffectiveCourses, ltaPreviewBundle.course];
  }, [baseEffectiveCourses, ltaPreviewBundle.course]);

  const effectiveQuestionBank = useMemo<DiplomaBankQuestion[]>(() => {
    const existingIds = new Set(questionBank.map((q) => q.id));
    const missing = ltaPreviewBundle.bankQuestions.filter((q) => !existingIds.has(q.id));
    return missing.length > 0 ? [...questionBank, ...missing] : questionBank;
  }, [questionBank, ltaPreviewBundle.bankQuestions]);

  const effectiveExams = useMemo<DiplomaExam[]>(() => {
    const existingIds = new Set(exams.map((e) => e.id));
    const missing = ltaPreviewBundle.exams.filter((e) => !existingIds.has(e.id));
    return missing.length > 0 ? [...exams, ...missing] : exams;
  }, [exams, ltaPreviewBundle.exams]);

  const previewAdminMember = useMemo(
    () =>
      isOwner && previewAdminMemberId
        ? members.find((m) => m.uid === previewAdminMemberId) || null
        : null,
    [isOwner, previewAdminMemberId, members]
  );

  const effectiveIsOwner = isOwner && !previewAdminMember;
  const effectiveProfile = previewAdminMember || memberProfile;
  const effectiveProfileExpired = Boolean(
    effectiveProfile && effectiveProfile.role !== 'member' && isDiplomaAdminExpired(effectiveProfile)
  );
  const effectiveIsFullDirector = Boolean(
    effectiveProfile &&
      effectiveProfile.role !== 'member' &&
      effectiveProfile.adminAccessMode === 'full_diploma_director' &&
      effectiveProfile.active !== false &&
      !effectiveProfileExpired
  );
  const hasFullDiplomaControl = effectiveIsOwner || effectiveIsFullDirector;
  const effectiveMemberRole: 'owner' | DiplomaMemberRole = effectiveIsOwner
    ? 'owner'
    : effectiveProfileExpired
    ? 'member'
    : previewAdminMember
    ? previewAdminMember.role
    : memberRole;
  const effectiveAdminPerms: DiplomaAdminPermission[] =
    hasFullDiplomaControl || effectiveProfileExpired
      ? []
      : previewAdminMember
      ? previewAdminMember.adminPermissions || []
      : effectiveProfile?.adminPermissions || adminPermissions;

  const mergedAssignedTracks = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [
          ...(previewAdminMember.assignedTrackIds || []),
          ...(previewAdminMember.trackId ? [previewAdminMember.trackId] : []),
        ]
      : [
          ...(assignedTrackIds || []),
          ...(effectiveProfile?.assignedTrackIds || []),
          ...(effectiveProfile?.trackId ? [effectiveProfile.trackId] : []),
        ];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedTrackIds, effectiveProfile]);

  const mergedAssignedDepts = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [
          ...(previewAdminMember.assignedDepartmentIds || []),
          ...(previewAdminMember.departmentId ? [previewAdminMember.departmentId] : []),
        ]
      : [
          ...(assignedDepartmentIds || []),
          ...(effectiveProfile?.assignedDepartmentIds || []),
          ...(assignedDepartmentId ? [assignedDepartmentId] : []),
          ...(effectiveProfile?.departmentId ? [effectiveProfile.departmentId] : []),
        ];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedDepartmentIds, assignedDepartmentId, effectiveProfile]);

  const mergedAssignedCourses = useMemo(() => {
    if (hasFullDiplomaControl) return [];
    const arr = previewAdminMember
      ? [...(previewAdminMember.assignedCourseIds || [])]
      : [...(assignedCourseIds || []), ...(effectiveProfile?.assignedCourseIds || [])];
    return Array.from(new Set(arr.filter(Boolean)));
  }, [hasFullDiplomaControl, previewAdminMember, assignedCourseIds, effectiveProfile]);

  const openCourseWorkspace = (courseId: string) => {
    setSelectedCourseId(courseId);
    setSection('course_workspace');
  };

  const launchScopedExam = (scope: Omit<DiplomaPreselectedExamScope, 'nonce'>) => {
    setPreselectedExamScope({ ...scope, nonce: Date.now() });
    setSection('exams');
  };

  const openInPosterStudio = (prefill: PosterLaunchPrefill) => {
    setPosterPrefill(prefill);
    setSection('poster_studio');
  };

  const ctx: DiplomaSharedContext = {
    tracks: effectiveTracks,
    cohorts: effectiveCohorts,
    departments: effectiveDepartments,
    courses: effectiveCourses,
    units,
    lessons,
    questionBank: effectiveQuestionBank,
    sources,
    exams: effectiveExams,
    attempts,
    departmentAttempts,
    mistakes,
    members,
    invites,
    joinRequests,
    personalLibrary,
    tasks,
    taskSubmissions,
    notices,
    studyProgress,
    qnaQuestions,
    lessonPlans,
    studyGroups,
    contentReports,
    notifications,
    activityLogs,
    competitions,
    pointLogs,
    rewardItems,
    rewardRedemptions,
    customBlocks,
    pointsConfig,
    platformSettings,
    videoLessons,
    videoProgress,
    whiteboards,
    preselectedExamScope,
    isOwner: hasFullDiplomaControl,
    isRealOwner: effectiveIsOwner,
    isFullDiplomaDirector: effectiveIsFullDirector,
    memberRole: effectiveMemberRole,
    adminPermissions: effectiveAdminPerms,
    currentUserUid,
    currentUserName: previewAdminMember ? previewAdminMember.displayName : currentUserName,
    memberProfile: effectiveProfile,
    assignedTrackIds: mergedAssignedTracks,
    assignedDepartmentIds: mergedAssignedDepts,
    assignedCourseIds: mergedAssignedCourses,
    readOnlyDemo,
    onPatchLocalState,
    onRefresh,
    notify,
    ltaPersistedStatus,
    rawDiplomaCourses: rawCoursesList,
    rawDiplomaQuestionBank: questionBank,
    rawDiplomaExams: exams,
    onOpenLearningTechExams: () => {
      setPreselectedExamScope({
        courseId: LEARNING_TECH_COURSE_ID,
        courseName: LEARNING_TECH_COURSE_NAME,
        nonce: Date.now(),
      });
      setSection('exams');
    },
    openCourseWorkspace,
    navigateHubSection: setSection,
    launchScopedExam,
    openInPosterStudio,
  };

  const activeDeptId = hasFullDiplomaControl
    ? undefined
    : previewAdminMember
    ? previewAdminMember.departmentId || previewAdminMember.assignedDepartmentIds?.[0]
    : assignedDepartmentId || effectiveProfile?.departmentId;
  const activeDeptLabel = hasFullDiplomaControl
    ? undefined
    : previewAdminMember
    ? previewAdminMember.departmentName
    : assignedDepartmentName || effectiveProfile?.departmentName;
  const isDiplomaTabEnabled = (feature?: PlatformFeatureKey): boolean =>
    feature ? isDiplomaFeatureEnabled(platformSettings, activeDeptId, feature) : true;

  const isSectionRolePermitted = (id: DiplomaHubSection): boolean => {
    if (hasFullDiplomaControl) return true;
    if (id === 'home' || id === 'guide') return true;
    // Students keep learning access across non-admin sections
    if (!isDiplomaAdminUser(ctx)) {
      return id !== 'director_admin';
    }
    // Scoped Admins ONLY see tabs corresponding to their explicitly granted permissions
    switch (id) {
      case 'tracks_depts':
        return (
          hasDiplomaPerm(ctx, 'curriculum_manage') ||
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'dept_reports') ||
          ctx.memberRole === 'track_admin' ||
          ctx.memberRole === 'dept_admin'
        );
      case 'shared_courses':
      case 'course_workspace':
        return (
          hasDiplomaPerm(ctx, 'curriculum_manage') ||
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'tasks') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'practicum') ||
          hasDiplomaPerm(ctx, 'qna')
        );
      case 'libraries':
        return hasDiplomaPerm(ctx, 'sources') || hasDiplomaPerm(ctx, 'content_approval');
      case 'videos_whiteboard':
        return (
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'practicum')
        );
      case 'poster_studio':
        return (
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'videos_whiteboard')
        );
      case 'exams':
        return hasDiplomaPerm(ctx, 'exams');
      case 'tasks':
        return hasDiplomaPerm(ctx, 'tasks');
      case 'competitions':
        return (
          hasDiplomaPerm(ctx, 'competitions_manage') ||
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'exams') ||
          hasDiplomaPerm(ctx, 'dept_reports')
        );
      case 'community':
        return (
          hasDiplomaPerm(ctx, 'notices') ||
          hasDiplomaPerm(ctx, 'qna') ||
          hasDiplomaPerm(ctx, 'practicum') ||
          hasDiplomaPerm(ctx, 'content_approval') ||
          hasDiplomaPerm(ctx, 'students_manage')
        );
      case 'admins_students':
        return hasDiplomaPerm(ctx, 'admins_manage') || hasDiplomaPerm(ctx, 'students_manage');
      case 'director_admin':
        return (
          hasDiplomaPerm(ctx, 'students_manage') ||
          hasDiplomaPerm(ctx, 'dept_reports') ||
          hasDiplomaPerm(ctx, 'admins_manage')
        );
      default:
        return false;
    }
  };

  const showAdminsStudentsTab = isSectionRolePermitted('admins_students');
  const showDirectorTab = isSectionRolePermitted('director_admin');

  const rawNavItems: Array<{
    id: DiplomaHubSection;
    label: string;
    icon: React.ComponentType<{ className?: string }>;
    feature?: PlatformFeatureKey;
  }> = [
    { id: 'home', label: 'الرئيسية', icon: Home },
    { id: 'libraries', label: 'المكتبة: المواد والأقسام', icon: Library, feature: 'library' },
    { id: 'exams', label: 'الامتحانات', icon: FileSpreadsheet, feature: 'exams' },
    { id: 'tasks', label: 'الشيتات والتكليفات', icon: ClipboardList, feature: 'tasks' },
    ...(showAdminsStudentsTab
      ? [{ id: 'admins_students' as DiplomaHubSection, label: 'الطلاب والأدمن', icon: Users }]
      : []),
    { id: 'shared_courses', label: 'المقررات والدروس', icon: BookOpen },
    { id: 'course_workspace', label: 'استوديو المقرر', icon: GraduationCap },
    { id: 'videos_whiteboard', label: 'الفيديو والسبورة', icon: Video, feature: 'video_lessons' },
    { id: 'poster_studio', label: 'استوديو البوسترات', icon: ImageIcon, feature: 'poster_studio' },
    { id: 'tracks_depts', label: 'المسارات والتخصصات', icon: Layers },
    { id: 'competitions', label: 'المسابقات والأوائل', icon: Trophy, feature: 'competitions' },
    { id: 'community', label: 'المجتمع والعملية', icon: MessageCircle, feature: 'community' },
    ...(showDirectorTab
      ? [{ id: 'director_admin' as DiplomaHubSection, label: 'الإدارة والتقارير', icon: ShieldCheck }]
      : []),
    { id: 'guide', label: 'الدليل', icon: HelpCircle },
  ];

  const navItems = rawNavItems.filter((item) => {
    if (!isSectionRolePermitted(item.id)) return false;
    if (item.id === 'videos_whiteboard') {
      return isDiplomaTabEnabled('video_lessons') || isDiplomaTabEnabled('whiteboard');
    }
    return isDiplomaTabEnabled(item.feature);
  });

  useEffect(() => {
    if (!navItems.some((item) => item.id === section)) {
      setSection('home');
    }
  }, [section, platformSettings, activeDeptId, hasFullDiplomaControl, effectiveMemberRole, effectiveAdminPerms.join(',')]);

  return (
    <div dir="rtl" className="space-y-5">
      {/* Top Academic Header & Navigation */}
      <div className="rounded-2xl border border-[#C89B3C]/40 bg-[#0A192F] text-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <div className="w-10 h-10 rounded-xl bg-white/10 border border-[#C89B3C]/50 flex items-center justify-center shrink-0">
              <GraduationCap className="w-5 h-5 text-[#D4AF37]" />
            </div>
            <div className="min-w-0">
              <h1 className="text-base sm:text-lg font-display font-bold truncate text-white">
                الدبلومة التربوية – المجتمع التعليمي والإداري
              </h1>
              <p className="text-[11px] text-slate-300 truncate">
                {effectiveIsFullDirector
                  ? `مدير الدبلومة التربوية (صلاحيات كاملة داخل التربوي فقط) · ${ctx.currentUserName}`
                  : activeDeptLabel
                  ? `${activeDeptLabel} · ${ctx.currentUserName}`
                  : effectiveIsOwner
                  ? 'لوحة الإدارة العليا للمسارات والتخصصات والمقررات والطلاب'
                  : `مرحباً ${ctx.currentUserName}`}
              </p>
            </div>
          </div>

          <div className="flex flex-wrap items-center gap-2 shrink-0">
            {isOwner && members.some((m) => m.role !== 'member') && (
              <div className="inline-flex items-center gap-1.5 rounded-xl border border-white/20 bg-white/5 px-2.5 py-1 text-[11px]">
                <Eye className="w-3.5 h-3.5 text-[#D4AF37]" />
                <select
                  value={previewAdminMemberId}
                  onChange={(e) => setPreviewAdminMemberId(e.target.value)}
                  className="bg-transparent text-white font-bold focus:outline-none"
                  title="معاينة المنصة كما يراها أي أدمن"
                >
                  <option value="" className="text-slate-900">
                    معاينة كأدمن (اختياري)
                  </option>
                  {members
                    .filter((m) => m.role !== 'member')
                    .map((adm) => (
                      <option key={adm.uid} value={adm.uid} className="text-slate-900">
                        {adm.displayName} (
                        {adm.adminAccessMode === 'full_diploma_director'
                          ? 'مدير دبلوم كامل'
                          : adm.departmentName || adm.trackName || adm.role}
                        )
                      </option>
                    ))}
                </select>
              </div>
            )}
            <button
              type="button"
              onClick={() => void onRefresh()}
              className="rounded-xl border border-white/20 bg-white/5 hover:bg-white/10 px-3.5 py-1.5 text-xs font-bold text-[#D4AF37] whitespace-nowrap shrink-0"
            >
              تحديث البيانات
            </button>
          </div>
        </div>

        {/* Navigation Strip */}
        <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
          {navItems.map((item) => {
            const Icon = item.icon;
            const active = section === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => setSection(item.id)}
                className={`inline-flex items-center gap-1.5 rounded-xl px-3.5 py-2 text-xs font-bold transition-colors whitespace-nowrap shrink-0 ${
                  active
                    ? 'bg-[#C89B3C] text-[#0A192F]'
                    : 'bg-white/5 text-slate-200 hover:bg-white/10'
                }`}
              >
                <Icon className="w-3.5 h-3.5" />
                <span>{item.label}</span>
              </button>
            );
          })}
        </div>
      </div>

      {/* Owner Live Admin Scope Preview Banner */}
      {previewAdminMember && (
        <div className="rounded-2xl border border-amber-400 bg-amber-50 dark:bg-amber-950/30 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
          <div className="flex items-center gap-2 text-amber-900 dark:text-amber-200">
            <Eye className="w-4 h-4 text-amber-600 shrink-0" />
            <span>
              <strong>وضع معاينة الأدمن المقيّد:</strong> تشاهد الآن ما يظهر فقط لـ{' '}
              <strong>{previewAdminMember.displayName}</strong> ({previewAdminMember.departmentName || previewAdminMember.trackName || 'نطاق مقيّد'}) — دون إظهار أي أقسام غير مصرحة له.
            </span>
          </div>
          <button
            type="button"
            onClick={() => setPreviewAdminMemberId('')}
            className="inline-flex items-center gap-1 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 font-bold shrink-0"
          >
            <X className="w-3.5 h-3.5 text-[#D4AF37]" />
            <span>إنهاء المعاينة والعودة للمالك</span>
          </button>
        </div>
      )}

      {/* Active Hub Section */}
      {section === 'home' && <DiplomaHomeDashboard ctx={ctx} />}
      {section === 'tracks_depts' && <DiplomaTracksAndDeptsView ctx={ctx} />}
      {section === 'shared_courses' && <DiplomaSharedCoursesView ctx={ctx} />}
      {section === 'course_workspace' && (
        <DiplomaCourseWorkspaceView
          ctx={ctx}
          selectedCourseId={selectedCourseId}
          onSelectCourse={setSelectedCourseId}
        />
      )}
      {section === 'libraries' && <DiplomaLibrariesView ctx={ctx} />}
      {section === 'videos_whiteboard' && (() => {
        const canEditMedia =
          hasFullDiplomaControl ||
          hasDiplomaPerm(ctx, 'videos_whiteboard') ||
          hasDiplomaPerm(ctx, 'sources') ||
          hasDiplomaPerm(ctx, 'exams');
        const effectiveSettings = platformSettings || DEFAULT_PLATFORM_SETTINGS;
        const scopedVideos = videoLessons.filter(
          (v) =>
            (!v.departmentId || canAccessDepartment(ctx, v.departmentId)) &&
            (canEditMedia || v.published)
        );
        const scopedBoards = whiteboards.filter(
          (b) =>
            (!b.departmentId || canAccessDepartment(ctx, b.departmentId)) &&
            (canEditMedia || b.sharedWithStudents)
        );
        return (
          <div className="space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-2 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3">
              <div className="flex items-center gap-2">
                {isDiplomaTabEnabled('video_lessons') && (
                  <button
                    type="button"
                    onClick={() => setMediaSubMode('videos')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      mediaSubMode === 'videos'
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <Video className="w-4 h-4" />
                    <span>الحصص المسجلة ({scopedVideos.length})</span>
                  </button>
                )}
                {isDiplomaTabEnabled('whiteboard') && (
                  <button
                    type="button"
                    onClick={() => setMediaSubMode('whiteboard')}
                    className={`inline-flex items-center gap-1.5 rounded-xl px-4 py-2 text-xs font-bold transition-colors ${
                      mediaSubMode === 'whiteboard'
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'text-slate-600 dark:text-slate-300 hover:bg-slate-100 dark:hover:bg-slate-800'
                    }`}
                  >
                    <PenTool className="w-4 h-4" />
                    <span>السبورة الذكية والبث المباشر ({scopedBoards.length})</span>
                  </button>
                )}
              </div>
              {activeDeptId && (
                <span className="text-[11px] font-bold text-[#C89B3C]">
                  نطاق القسم: {assignedDepartmentName || activeDeptId}
                </span>
              )}
            </div>

            {mediaSubMode === 'videos' && isDiplomaTabEnabled('video_lessons') && (
              canEditMedia ? (
                <VideoStudioView
                  videoLessons={scopedVideos}
                  videoProgress={videoProgress}
                  whiteboards={scopedBoards}
                  libraryItems={[]}
                  exams={[]}
                  groups={[]}
                  students={[]}
                  settings={effectiveSettings}
                  userUid={currentUserUid}
                  readOnlyDemo={readOnlyDemo}
                  lockedDepartmentId={activeDeptId}
                  onRefresh={onRefresh}
                  onOpenWhiteboard={(wbId) => {
                    const target = scopedBoards.find((w) => w.id === wbId) || null;
                    setActiveViewBoard(target);
                    setMediaSubMode('whiteboard');
                  }}
                  notify={notify}
                />
              ) : (
                <div className="space-y-4">
                  {activeWatchVideo && (
                    <ProtectedVideoPlayer
                      lesson={activeWatchVideo}
                      studentId={currentUserUid}
                      studentUid={currentUserUid}
                      viewerName={currentUserName}
                      viewerCode={memberProfile?.departmentName || 'دبلومة تربوية'}
                      existingProgress={
                        videoProgress.find(
                          (p) => p.videoId === activeWatchVideo.id && p.uid === currentUserUid
                        ) || null
                      }
                      linkedWhiteboard={
                        scopedBoards.find((b) => b.id === activeWatchVideo.whiteboardId) || null
                      }
                      readOnlyDemo={readOnlyDemo}
                      onProgressUpdated={(nextProg) => {
                        onPatchLocalState({
                          videoProgress: [
                            nextProg,
                            ...videoProgress.filter((p) => p.id !== nextProg.id),
                          ],
                        });
                      }}
                      onOpenWhiteboard={(wbId) => {
                        const found = scopedBoards.find((b) => b.id === wbId) || null;
                        if (found) {
                          setActiveViewBoard(found);
                          setMediaSubMode('whiteboard');
                        }
                      }}
                      onClose={() => setActiveWatchVideo(null)}
                    />
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {scopedVideos.map((v) => {
                      const prog = videoProgress.find(
                        (p) => p.videoId === v.id && (p.uid === currentUserUid || p.studentId === currentUserUid)
                      );
                      return (
                        <div key={v.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5 text-xs">
                          <div className="flex items-center justify-between text-[11px] text-slate-500">
                            <span className="font-bold text-[#C89B3C]">{v.subject}</span>
                            <span>{v.durationMinutes || 15} د</span>
                          </div>
                          <h4 className="font-bold text-sm text-slate-900 dark:text-white">{v.title}</h4>
                          {v.description && <p className="text-slate-500 line-clamp-2">{v.description}</p>}
                          <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className="h-full bg-emerald-500"
                              style={{ width: `${prog?.percentWatched || 0}%` }}
                            />
                          </div>
                          <div className="flex items-center justify-between pt-1">
                            <span className="text-[11px] font-bold tabular-nums text-slate-500">
                              مشاهدة: {prog?.percentWatched || 0}%
                            </span>
                            <button
                              type="button"
                              onClick={() => setActiveWatchVideo(v)}
                              className="rounded-xl bg-[#0A192F] text-[#D4AF37] px-3.5 py-1.5 font-bold"
                            >
                              تشغيل الحصة
                            </button>
                          </div>
                        </div>
                      );
                    })}
                    {scopedVideos.length === 0 && (
                      <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                        لا توجد حصص فيديو منشورة لهذا القسم حالياً.
                      </div>
                    )}
                  </div>
                </div>
              )
            )}

            {mediaSubMode === 'whiteboard' && isDiplomaTabEnabled('whiteboard') && (
              canEditMedia ? (
                <SmartWhiteboardView
                  whiteboards={scopedBoards}
                  settings={effectiveSettings}
                  userUid={currentUserUid}
                  userName={currentUserName}
                  initialBoardId={activeViewBoard?.id || null}
                  lockedDepartmentId={activeDeptId}
                  readOnlyDemo={readOnlyDemo}
                  onRefresh={onRefresh}
                  notify={notify}
                />
              ) : (
                <div className="space-y-4">
                  {activeViewBoard && (
                    <LiveWhiteboardViewer
                      boardId={activeViewBoard.id}
                      initialBoard={activeViewBoard}
                      onClose={() => setActiveViewBoard(null)}
                    />
                  )}
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {scopedBoards.map((wb) => (
                      <div key={wb.id} className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5 text-xs">
                        <div className="flex items-center justify-between">
                          <span className="font-bold text-[#C89B3C]">{wb.subject}</span>
                          {wb.isLive && (
                            <span className="inline-flex items-center gap-1 rounded bg-rose-600 text-white px-2 py-0.5 text-[10px] font-bold">
                              <Radio className="w-3 h-3" />
                              <span>بث مباشر</span>
                            </span>
                          )}
                        </div>
                        <h4 className="font-bold text-sm text-slate-900 dark:text-white">{wb.title}</h4>
                        <p className="text-[11px] text-slate-500">
                          {wb.pages.length} شريحة · المعلم: {wb.createdByName || 'الأستاذ'}
                        </p>
                        <button
                          type="button"
                          onClick={() => setActiveViewBoard(wb)}
                          className="w-full rounded-xl bg-[#0A192F] text-[#D4AF37] py-2 font-bold"
                        >
                          {wb.isLive ? 'انضمام للبث المباشر للسبورة' : 'عرض شرائح السبورة'}
                        </button>
                      </div>
                    ))}
                    {scopedBoards.length === 0 && (
                      <div className="md:col-span-3 rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-8 text-center text-xs text-slate-400">
                        لا توجد سبورات ذكية منشورة لهذا القسم حالياً.
                      </div>
                    )}
                  </div>
                </div>
              )
            )}
          </div>
        );
      })()}
      {section === 'poster_studio' && (
        <PosterStudioView
          libraryItems={[]}
          exams={[]}
          diplomaSources={ctx.sources}
          diplomaExams={ctx.exams}
          diplomaDepartments={effectiveDepartments}
          diplomaCourses={effectiveCourses}
          lockedDepartmentId={activeDeptId}
          defaultAudience="diploma"
          settings={platformSettings || DEFAULT_PLATFORM_SETTINGS}
          prefill={posterPrefill}
          onClearPrefill={() => setPosterPrefill(null)}
          onRefresh={onRefresh}
          notify={notify}
        />
      )}
      {section === 'exams' && <DiplomaExamsEngineView ctx={ctx} />}
      {section === 'tasks' && <DiplomaTasksCenterView ctx={ctx} />}
      {section === 'competitions' && <DiplomaCompetitionsView ctx={ctx} />}
      {section === 'community' && <DiplomaCommunityView ctx={ctx} />}
      {section === 'admins_students' && showAdminsStudentsTab && (
        <DiplomaDirectorAdminView
          ctx={ctx}
          initialSubTab="rbac_admins"
          onPreviewAdmin={(uid) => {
            setPreviewAdminMemberId(uid);
            setSection('home');
          }}
        />
      )}
      {section === 'director_admin' && showDirectorTab && (
        <DiplomaDirectorAdminView
          ctx={ctx}
          initialSubTab="join_requests"
          onPreviewAdmin={(uid) => {
            setPreviewAdminMemberId(uid);
            setSection('home');
          }}
        />
      )}
      {section === 'guide' && (
        <PlatformUserGuideView
          mode="diploma"
          isOwner={hasFullDiplomaControl}
          userName={ctx.currentUserName}
          memberRole={ctx.memberRole}
          diplomaPermissions={ctx.adminPermissions}
          assignedTrackNames={effectiveTracks
            .filter((t) => mergedAssignedTracks.includes(t.id))
            .map((t) => t.name)}
          assignedDepartmentNames={effectiveDepartments
            .filter((d) => mergedAssignedDepts.includes(d.id))
            .map((d) => d.name)}
          onNavigateDiploma={(targetSec) => setSection(targetSec)}
        />
      )}
    </div>
  );
};
