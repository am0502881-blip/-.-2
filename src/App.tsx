import React, { Suspense, lazy, useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { onAuthStateChanged, type User } from 'firebase/auth';
import { collection, doc, getDoc, getDocs, onSnapshot, orderBy, query, setDoc, where } from 'firebase/firestore';
import {
  ArrowRight,
  Eye,
  FileSpreadsheet,
  GraduationCap,
  LayoutDashboard,
  LogOut,
  MapPin,
  Moon,
  Search,
  ShieldAlert,
  ShieldCheck,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import {
  auth,
  db,
  handleFirestoreError,
  logoutAccount,
  OperationType,
  OWNER_EMAIL,
  resendVerificationEmail,
  testFirestoreConnection,
} from './lib/firebase';
import { useOnlineStatus } from './hooks/usePWAInstall';
import {
  DashboardPinLock,
  hasDashboardPin,
  isSessionPinUnlocked,
  setSessionPinUnlocked,
} from './components/DashboardPinLock';
import {
  checkCurrentSessionRevoked,
  DEFAULT_DIPLOMA_POINTS_CONFIG,
  DEFAULT_PLATFORM_SETTINGS,
  ensureDefaultGroupsAndSettings,
  fetchDepartmentDiplomaAttempts,
  fetchDiplomaActivityLogs,
  fetchDiplomaLessonPlans,
  fetchDiplomaPointsConfig,
  fetchDiplomaQnaQuestions,
  fetchDiplomaStudyProgress,
  fetchPersonalLibraryItems,
  fetchPublicPlatformSettings,
  fetchTaskSubmissionsForTask,
  flushPendingSyncQueue,
  loadSecurityAlertsAsOwner,
  registerCurrentDeviceSession,
  runAutoBackupIfDue,
  seedDefaultDiplomaDepartments,
  seedDefaultInteractiveActivitiesIfEmpty,
  seedDiplomaCurriculumIfNeeded,
  ensureDesignCatalogSeeded,
  syncAllGroupLeaderboards,
  verifyFirestoreInviteOnOpen,
  verifyServerAuthSession,
} from './services/platformService';
import type { PublishedPosterDeck } from './types/poster';
import { buildShowcaseDataset, type ShowcaseDataset } from './services/showcaseData';
import {
  loadIdbSnapshot,
  loadLastVisitedRoute,
  saveIdbSnapshot,
  saveLastVisitedRoute,
  setLastSyncTimestamp,
} from './lib/offlineSync';
import { isDiplomaAdminExpired } from './components/diploma/diplomaTypes';
const PublicDiplomaExamsPortal = lazy(() =>
  import('./components/diploma/PublicDiplomaExamsPortal').then((m) => ({
    default: m.PublicDiplomaExamsPortal,
  }))
);
import type {
  Announcement,
  AssistantTeacher,
  AttendanceRecord,
  AuditLog,
  BookletDistribution,
  BookletInventoryItem,
  DiplomaActivityLog,
  DiplomaAttempt,
  DiplomaBankQuestion,
  DiplomaCohort,
  DiplomaCompetition,
  DiplomaContentReport,
  DiplomaCourse,
  DiplomaCustomBlock,
  DiplomaDepartment,
  DiplomaExam,
  DiplomaInvite,
  DiplomaJoinRequest,
  DiplomaLesson,
  DiplomaLessonPlan,
  DiplomaMember,
  DiplomaMistake,
  DiplomaNotice,
  DiplomaNotification,
  DiplomaPersonalLibraryItem,
  DiplomaPointLog,
  DiplomaPointsConfig,
  DiplomaQnaQuestion,
  DiplomaRewardItem,
  DiplomaRewardRedemption,
  DiplomaSource,
  DiplomaStudyGroup,
  DiplomaStudyProgress,
  DiplomaTask,
  DiplomaTaskSubmission,
  DiplomaTrack,
  DiplomaUnit,
  Evaluation,
  Exam,
  ExamAttempt,
  ExamTemplate,
  Group,
  GroupLeaderboardEntry,
  HallBookingEntry,
  HallSeatCount,
  HomeworkSubmission,
  InviteVerificationResult,
  JoinRequest,
  LibraryItem,
  LiveQuizSessionSummary,
  MakeupRequest,
  Payment,
  PaymentTransferRequest,
  PlatformExpense,
  PlatformInvite,
  PlatformSettings,
  PointReward,
  PreviewInvite,
  QuestionBankItem,
  RemedialAssignment,
  RewardRedemption,
  RewardStoreItem,
  ScheduleSlot,
  SecurityAlertEntry,
  SmartWhiteboard,
  Student,
  StudentAchievementState,
  StudentQuestion,
  TeacherPermission,
  UserLink,
  UserRole,
  VideoLesson,
  VideoWatchProgress,
} from './types';
import {
  BrandEmblem,
  ConfirmModal,
  ToastContainer,
  type ToastMessage,
} from './components/TeacherBrand';
import { PWAInstallButton } from './components/PWAInstallButton';
import { LoginScreen } from './components/LoginScreen';
import { DashboardView, type NavSection } from './components/DashboardView';
import type { IncomingExamDraft } from './components/ExamBuilderView';
import { TopBarHeader, type ThemeMode } from './components/TopBarHeader';
import {
  DEFAULT_SIDEBAR_PREFS,
  getActiveSidebarLabel,
  MainSidebar,
  type SidebarBadgeCounts,
  type SidebarPreferences,
} from './components/MainSidebar';
import type { AssistantLocalStatePatch } from './services/assistantEngine';
import { getPendingSyncOps } from './lib/offlineSync';
import type { PosterLaunchPrefill } from './types/poster';
import type { CurriculumEntry, CurriculumSyncRun } from './types/curriculum';
import type {
  ClassificationPreference,
  CurriculumNotebook,
  GeneratedContentProduct,
  ProductionJob,
} from './types/productionCenter';
import {
  DEFAULT_DESIGN_CATALOG_TEMPLATES,
  type DesignCatalogTemplate,
} from './types/designCatalog';

function lazyWithRetry<T extends React.ComponentType<any>>(
  importer: () => Promise<{ default: T }>,
  moduleKey: string
): React.LazyExoticComponent<T> {
  return lazy(async () => {
    const delays = [0, 350, 900];
    let lastError: unknown;
    for (let i = 0; i < delays.length; i++) {
      if (delays[i] > 0) {
        await new Promise((r) => setTimeout(r, delays[i]));
      }
      try {
        const mod = await importer();
        if (typeof window !== 'undefined') {
          window.sessionStorage.removeItem(`lazy-reload-${moduleKey}`);
        }
        return mod;
      } catch (err) {
        lastError = err;
      }
    }
    if (typeof window !== 'undefined') {
      const storageKey = `lazy-reload-${moduleKey}`;
      const alreadyReloaded = window.sessionStorage.getItem(storageKey);
      if (!alreadyReloaded) {
        window.sessionStorage.setItem(storageKey, '1');
        window.location.reload();
        return new Promise<never>(() => {});
      }
    }
    throw lastError;
  });
}

const StudentsGroupsView = lazyWithRetry(
  () => import('./components/StudentsGroupsView').then((m) => ({ default: m.StudentsGroupsView })),
  'StudentsGroupsView'
);
const ScheduleAttendanceView = lazyWithRetry(
  () => import('./components/ScheduleAttendanceView').then((m) => ({ default: m.ScheduleAttendanceView })),
  'ScheduleAttendanceView'
);
const PaymentsView = lazyWithRetry(
  () => import('./components/PaymentsView').then((m) => ({ default: m.PaymentsView })),
  'PaymentsView'
);
const LibraryView = lazyWithRetry(
  () => import('./components/LibraryView').then((m) => ({ default: m.LibraryView })),
  'LibraryView'
);
const ExamBuilderView = lazyWithRetry(
  () => import('./components/ExamBuilderView').then((m) => ({ default: m.ExamBuilderView })),
  'ExamBuilderView'
);
const QuestionBankView = lazyWithRetry(
  () => import('./components/QuestionBankView').then((m) => ({ default: m.QuestionBankView })),
  'QuestionBankView'
);
const ResultsReportsView = lazyWithRetry(
  () => import('./components/ResultsReportsView').then((m) => ({ default: m.ResultsReportsView })),
  'ResultsReportsView'
);
const TeacherAIAssistantView = lazyWithRetry(
  () => import('./components/TeacherAIAssistantView').then((m) => ({ default: m.TeacherAIAssistantView })),
  'TeacherAIAssistantView'
);
const AnnouncementsView = lazyWithRetry(
  () => import('./components/AnnouncementsView').then((m) => ({ default: m.AnnouncementsView })),
  'AnnouncementsView'
);
const SettingsBackupView = lazyWithRetry(
  () => import('./components/SettingsBackupView').then((m) => ({ default: m.SettingsBackupView })),
  'SettingsBackupView'
);
const SmartDivisionsWorkspaceView = lazyWithRetry(
  () =>
    import('./components/SmartDivisionsWorkspaceView').then((m) => ({
      default: m.SmartDivisionsWorkspaceView,
    })),
  'SmartDivisionsWorkspaceView'
);
const SourceVaultView = lazyWithRetry(
  () => import('./components/SourceVaultView').then((m) => ({ default: m.SourceVaultView })),
  'SourceVaultView'
);
const TeacherDiplomaHubView = lazyWithRetry(
  () => import('./components/TeacherDiplomaHubView').then((m) => ({ default: m.TeacherDiplomaHubView })),
  'TeacherDiplomaHubView'
);
const StudentParentPortal = lazyWithRetry(
  () => import('./components/StudentParentPortal').then((m) => ({ default: m.StudentParentPortal })),
  'StudentParentPortal'
);
const SmartAssistantPanel = lazyWithRetry(
  () => import('./components/SmartAssistantPanel').then((m) => ({ default: m.SmartAssistantPanel })),
  'SmartAssistantPanel'
);
const VideoStudioView = lazyWithRetry(
  () => import('./components/VideoStudioView').then((m) => ({ default: m.VideoStudioView })),
  'VideoStudioView'
);
const SmartWhiteboardView = lazyWithRetry(
  () => import('./components/SmartWhiteboardView').then((m) => ({ default: m.SmartWhiteboardView })),
  'SmartWhiteboardView'
);
const PlatformUserGuideView = lazyWithRetry(
  () => import('./components/PlatformUserGuideView').then((m) => ({ default: m.PlatformUserGuideView })),
  'PlatformUserGuideView'
);
const OwnerCommandCenterView = lazyWithRetry(
  () => import('./components/OwnerCommandCenterView').then((m) => ({ default: m.OwnerCommandCenterView })),
  'OwnerCommandCenterView'
);
const GoogleCampusMapModal = lazyWithRetry(
  () => import('./components/GoogleCampusMapModal').then((m) => ({ default: m.GoogleCampusMapModal })),
  'GoogleCampusMapModal'
);
const PosterStudioView = lazyWithRetry(
  () => import('./components/PosterStudioView').then((m) => ({ default: m.PosterStudioView })),
  'PosterStudioView'
);
const CurriculumHubView = lazyWithRetry(
  () => import('./components/CurriculumHubView').then((m) => ({ default: m.CurriculumHubView })),
  'CurriculumHubView'
);
const DesignCatalogView = lazyWithRetry(
  () => import('./components/DesignCatalogView').then((m) => ({ default: m.DesignCatalogView })),
  'DesignCatalogView'
);
const ProductionCenterView = lazyWithRetry(
  () => import('./components/ProductionCenterView').then((m) => ({ default: m.ProductionCenterView })),
  'ProductionCenterView'
);

const VALID_SECTIONS: NavSection[] = [
  'dashboard',
  'students',
  'divisions',
  'schedule_attendance',
  'payments',
  'library',
  'poster_studio',
  'video_studio',
  'smart_whiteboard',
  'exams',
  'question_bank',
  'results',
  'ai_assistant',
  'announcements',
  'settings',
  'platform_guide',
  'teacher_diploma',
  'source_vault',
  'command_center',
  'curriculum_hub',
  'design_catalog',
  'production_center',
];

function parseHashRoute(): { section: NavSection; subAction?: string } {
  if (typeof window === 'undefined') return { section: 'dashboard' };
  const raw = window.location.hash.replace(/^#\/?/, '');
  if (!raw) return { section: 'dashboard' };
  const [pathPart, queryPart] = raw.split('?');
  const candidate = pathPart as NavSection;
  if (!VALID_SECTIONS.includes(candidate)) return { section: 'dashboard' };
  const params = new URLSearchParams(queryPart || '');
  const sub = params.get('sub') || undefined;
  return { section: candidate, subAction: sub };
}

function buildHashRoute(section: NavSection, subAction?: string): string {
  return subAction ? `#/${section}?sub=${encodeURIComponent(subAction)}` : `#/${section}`;
}

function sanitizeUidForSetting(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function mergeSidebarPrefs(raw: Partial<SidebarPreferences> | null | undefined): SidebarPreferences {
  if (!raw) return DEFAULT_SIDEBAR_PREFS;
  if (raw.layoutVersion !== 2) {
    return {
      ...DEFAULT_SIDEBAR_PREFS,
      collapsed: typeof raw.collapsed === 'boolean' ? raw.collapsed : DEFAULT_SIDEBAR_PREFS.collapsed,
      layoutVersion: 2,
    };
  }
  const mergedOrder = { ...DEFAULT_SIDEBAR_PREFS.itemOrder };
  if (raw.itemOrder) {
    (Object.keys(DEFAULT_SIDEBAR_PREFS.itemOrder) as Array<keyof SidebarPreferences['itemOrder']>).forEach(
      (grp) => {
        const savedList = raw.itemOrder?.[grp];
        if (Array.isArray(savedList)) {
          const defaultList = DEFAULT_SIDEBAR_PREFS.itemOrder[grp] || [];
          const missing = defaultList.filter((id) => !savedList.includes(id));
          mergedOrder[grp] = [...savedList, ...missing];
        }
      }
    );
  }
  return {
    layoutVersion: 2,
    collapsed: typeof raw.collapsed === 'boolean' ? raw.collapsed : DEFAULT_SIDEBAR_PREFS.collapsed,
    favorites: Array.isArray(raw.favorites) ? raw.favorites : DEFAULT_SIDEBAR_PREFS.favorites,
    openGroups: { ...DEFAULT_SIDEBAR_PREFS.openGroups, ...(raw.openGroups || {}) },
    expandedItems: Array.isArray(raw.expandedItems) ? raw.expandedItems : DEFAULT_SIDEBAR_PREFS.expandedItems,
    hiddenIds: Array.isArray(raw.hiddenIds) ? raw.hiddenIds : DEFAULT_SIDEBAR_PREFS.hiddenIds,
    itemOrder: mergedOrder,
  };
}

export default function App() {
  const [themeMode, setThemeMode] = useState<ThemeMode>(() => {
    const savedMode = localStorage.getItem('mr_aboo_theme_mode') as ThemeMode | null;
    if (savedMode === 'light' || savedMode === 'dark' || savedMode === 'system') return savedMode;
    const legacy = localStorage.getItem('mr_aboo_theme');
    return legacy === 'dark' ? 'dark' : 'light';
  });
  const [systemPrefersDark, setSystemPrefersDark] = useState<boolean>(() =>
    typeof window !== 'undefined' && window.matchMedia
      ? window.matchMedia('(prefers-color-scheme: dark)').matches
      : false
  );
  const darkMode = themeMode === 'dark' || (themeMode === 'system' && systemPrefersDark);
  const isOnline = useOnlineStatus();

  const [authReady, setAuthReady] = useState(false);
  const [firebaseUser, setFirebaseUser] = useState<User | null>(null);
  const [role, setRole] = useState<UserRole>('unlinked');
  const [userLink, setUserLink] = useState<UserLink | null>(null);
  const [assistantPermissions, setAssistantPermissions] = useState<TeacherPermission[] | null>(null);
  const [previewAssistantUid, setPreviewAssistantUid] = useState<string | null>(null);
  const [previewDiplomaMemberUid, setPreviewDiplomaMemberUid] = useState<string | null>(null);
  const [ownerSecurityAlerts, setOwnerSecurityAlerts] = useState<SecurityAlertEntry[]>([]);
  const restoredRouteUidRef = useRef<string | null>(null);
  const autoBackupCheckedRef = useRef(false);

  const initialHash = useMemo(() => parseHashRoute(), []);
  const [activeSection, setActiveSection] = useState<NavSection>(initialHash.section);
  const [sectionSubAction, setSectionSubAction] = useState<string | undefined>(initialHash.subAction);
  const [focusedDivisionId, setFocusedDivisionId] = useState<string | undefined>(undefined);
  const [subActionNonce, setSubActionNonce] = useState(0);
  const [navHistory, setNavHistory] = useState<
    Array<{ section: NavSection; subAction?: string; label: string }>
  >([]);
  const [mobileMenuOpen, setMobileMenuOpen] = useState(false);
  const [sidebarPrefs, setSidebarPrefs] = useState<SidebarPreferences>(() => {
    const legacyCollapsed = localStorage.getItem('mr_aboo_sidebar_collapsed') === 'true';
    return { ...DEFAULT_SIDEBAR_PREFS, collapsed: legacyCollapsed };
  });
  const [pendingSyncCount, setPendingSyncCount] = useState(() => getPendingSyncOps().length);
  const [hasUnsavedChanges, setHasUnsavedChanges] = useState(false);
  const [pendingNavigation, setPendingNavigation] = useState<{
    section: NavSection;
    subAction?: string;
    isBack?: boolean;
  } | null>(null);
  const mainRef = useRef<HTMLElement | null>(null);
  const sidebarSaveTimerRef = useRef<number | null>(null);
  const [reduceMotionLocal, setReduceMotionLocal] = useState<boolean | null>(() => {
    const saved = localStorage.getItem('mr_aboo_reduce_motion');
    return saved === null ? null : saved === 'true';
  });
  const [toasts, setToasts] = useState<ToastMessage[]>([]);
  const [gmpQuotaExceeded, setGmpQuotaExceeded] = useState(false);
  const [campusMapOpen, setCampusMapOpen] = useState(false);
  const [pinLocked, setPinLocked] = useState<boolean>(
    () => hasDashboardPin() && !isSessionPinUnlocked()
  );

  useEffect(() => {
    const handleQuotaExceeded = () => setGmpQuotaExceeded(true);
    window.addEventListener('gmp-quota-exceeded', handleQuotaExceeded);
    return () => window.removeEventListener('gmp-quota-exceeded', handleQuotaExceeded);
  }, []);

  // Teacher Platform State
  const [loadingData, setLoadingData] = useState(false);
  const [settings, setSettings] = useState<PlatformSettings>(DEFAULT_PLATFORM_SETTINGS);
  const [groups, setGroups] = useState<Group[]>([]);
  const [students, setStudents] = useState<Student[]>([]);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([]);
  const [attendance, setAttendance] = useState<AttendanceRecord[]>([]);
  const [evaluations, setEvaluations] = useState<Evaluation[]>([]);
  const [payments, setPayments] = useState<Payment[]>([]);
  const [expenses, setExpenses] = useState<PlatformExpense[]>([]);
  const [libraryItems, setLibraryItems] = useState<LibraryItem[]>([]);
  const [questionBank, setQuestionBank] = useState<QuestionBankItem[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [examTemplates, setExamTemplates] = useState<ExamTemplate[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [remedialAssignments, setRemedialAssignments] = useState<RemedialAssignment[]>([]);
  const [homeworkSubmissions, setHomeworkSubmissions] = useState<HomeworkSubmission[]>([]);
  const [joinRequests, setJoinRequests] = useState<JoinRequest[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [auditLogs, setAuditLogs] = useState<AuditLog[]>([]);
  const [assistants, setAssistants] = useState<AssistantTeacher[]>([]);
  const [achievementsList, setAchievementsList] = useState<StudentAchievementState[]>([]);
  const [pointRewards, setPointRewards] = useState<PointReward[]>([]);
  const [groupLeaderboard, setGroupLeaderboard] = useState<GroupLeaderboardEntry[]>([]);
  const [rewardStoreItems, setRewardStoreItems] = useState<RewardStoreItem[]>([]);
  const [rewardRedemptions, setRewardRedemptions] = useState<RewardRedemption[]>([]);
  const [makeupRequests, setMakeupRequests] = useState<MakeupRequest[]>([]);
  const [booklets, setBooklets] = useState<BookletInventoryItem[]>([]);
  const [bookletDistributions, setBookletDistributions] = useState<BookletDistribution[]>([]);
  const [studentQuestions, setStudentQuestions] = useState<StudentQuestion[]>([]);
  const [liveQuizSessions, setLiveQuizSessions] = useState<LiveQuizSessionSummary[]>([]);
  const [diplomaTracks, setDiplomaTracks] = useState<DiplomaTrack[]>([]);
  const [diplomaCohorts, setDiplomaCohorts] = useState<DiplomaCohort[]>([]);
  const [diplomaDepartments, setDiplomaDepartments] = useState<DiplomaDepartment[]>([]);
  const [diplomaCourses, setDiplomaCourses] = useState<DiplomaCourse[]>([]);
  const [diplomaUnits, setDiplomaUnits] = useState<DiplomaUnit[]>([]);
  const [diplomaLessons, setDiplomaLessons] = useState<DiplomaLesson[]>([]);
  const [diplomaQuestionBank, setDiplomaQuestionBank] = useState<DiplomaBankQuestion[]>([]);
  const [diplomaSources, setDiplomaSources] = useState<DiplomaSource[]>([]);
  const [diplomaExams, setDiplomaExams] = useState<DiplomaExam[]>([]);
  const [diplomaAttempts, setDiplomaAttempts] = useState<DiplomaAttempt[]>([]);
  const [diplomaMistakes, setDiplomaMistakes] = useState<DiplomaMistake[]>([]);
  const [diplomaMembers, setDiplomaMembers] = useState<DiplomaMember[]>([]);
  const [diplomaInvites, setDiplomaInvites] = useState<DiplomaInvite[]>([]);
  const [diplomaJoinRequests, setDiplomaJoinRequests] = useState<DiplomaJoinRequest[]>([]);
  const [diplomaPersonalLibrary, setDiplomaPersonalLibrary] = useState<DiplomaPersonalLibraryItem[]>([]);
  const [diplomaTasks, setDiplomaTasks] = useState<DiplomaTask[]>([]);
  const [diplomaTaskSubmissions, setDiplomaTaskSubmissions] = useState<DiplomaTaskSubmission[]>([]);
  const [diplomaNotices, setDiplomaNotices] = useState<DiplomaNotice[]>([]);
  const [diplomaDeptAttempts, setDiplomaDeptAttempts] = useState<DiplomaAttempt[]>([]);
  const [diplomaStudyProgress, setDiplomaStudyProgress] = useState<DiplomaStudyProgress | null>(null);
  const [diplomaQnaQuestions, setDiplomaQnaQuestions] = useState<DiplomaQnaQuestion[]>([]);
  const [diplomaLessonPlans, setDiplomaLessonPlans] = useState<DiplomaLessonPlan[]>([]);
  const [diplomaStudyGroups, setDiplomaStudyGroups] = useState<DiplomaStudyGroup[]>([]);
  const [diplomaContentReports, setDiplomaContentReports] = useState<DiplomaContentReport[]>([]);
  const [diplomaNotifications, setDiplomaNotifications] = useState<DiplomaNotification[]>([]);
  const [diplomaActivityLogs, setDiplomaActivityLogs] = useState<DiplomaActivityLog[]>([]);
  const [diplomaCompetitions, setDiplomaCompetitions] = useState<DiplomaCompetition[]>([]);
  const [diplomaPointLogs, setDiplomaPointLogs] = useState<DiplomaPointLog[]>([]);
  const [diplomaRewardItems, setDiplomaRewardItems] = useState<DiplomaRewardItem[]>([]);
  const [diplomaRewardRedemptions, setDiplomaRewardRedemptions] = useState<DiplomaRewardRedemption[]>([]);
  const [diplomaCustomBlocks, setDiplomaCustomBlocks] = useState<DiplomaCustomBlock[]>([]);
  const [diplomaPointsConfig, setDiplomaPointsConfig] = useState<DiplomaPointsConfig>(
    DEFAULT_DIPLOMA_POINTS_CONFIG
  );
  const [diplomaMemberProfile, setDiplomaMemberProfile] = useState<DiplomaMember | null>(null);
  const [videoLessons, setVideoLessons] = useState<VideoLesson[]>([]);
  const [videoProgress, setVideoProgress] = useState<VideoWatchProgress[]>([]);
  const [whiteboards, setWhiteboards] = useState<SmartWhiteboard[]>([]);
  const [hallBookings, setHallBookings] = useState<HallBookingEntry[]>([]);
  const [hallSeatCounts, setHallSeatCounts] = useState<HallSeatCount[]>([]);
  const [paymentTransferRequests, setPaymentTransferRequests] = useState<PaymentTransferRequest[]>([]);
  const [focusedWhiteboardId, setFocusedWhiteboardId] = useState<string | undefined>(undefined);
  const [preselectedLibraryItem, setPreselectedLibraryItem] = useState<LibraryItem | null>(null);
  const [preselectedLibraryItems, setPreselectedLibraryItems] = useState<LibraryItem[] | null>(null);
  const [incomingExamDraft, setIncomingExamDraft] = useState<IncomingExamDraft | null>(null);
  const [posterPrefill, setPosterPrefill] = useState<PosterLaunchPrefill | null>(null);
  const [curriculumEntries, setCurriculumEntries] = useState<CurriculumEntry[]>([]);
  const [curriculumSyncRuns, setCurriculumSyncRuns] = useState<CurriculumSyncRun[]>([]);
  const [curriculumNotebooks, setCurriculumNotebooks] = useState<CurriculumNotebook[]>([]);
  const [generatedProducts, setGeneratedProducts] = useState<GeneratedContentProduct[]>([]);
  const [productionJobs, setProductionJobs] = useState<ProductionJob[]>([]);
  const [classificationPreferences, setClassificationPreferences] = useState<ClassificationPreference[]>([]);
  const [productionCenterPrefill, setProductionCenterPrefill] = useState<{
    stage?: string;
    grade?: string;
    subject?: string;
    system?: string;
  } | null>(null);
  const [publishedPosterDecks, setPublishedPosterDecks] = useState<PublishedPosterDeck[]>([]);
  const [designCatalog, setDesignCatalog] = useState<DesignCatalogTemplate[]>(
    DEFAULT_DESIGN_CATALOG_TEMPLATES
  );
  const [smartAssistantOpen, setSmartAssistantOpen] = useState(false);
  const [smartAssistantInitialPrompt, setSmartAssistantInitialPrompt] = useState<string | null>(null);

  // Guest Showcase & Firestore Invite Verification (?invite=token or legacy ?preview=token)
  const [platformInvites, setPlatformInvites] = useState<PlatformInvite[]>([]);
  const [showcaseInvite, setShowcaseInvite] = useState<PreviewInvite | PlatformInvite | null>(null);
  const [showcaseDismissed, setShowcaseDismissed] = useState(false);
  const [inviteVerificationError, setInviteVerificationError] =
    useState<InviteVerificationResult | null>(null);
  const [verifiedInviteNotice, setVerifiedInviteNotice] = useState<PlatformInvite | null>(null);
  const [previewLoginInviteScreen, setPreviewLoginInviteScreen] = useState(false);
  const [showcaseLoading, setShowcaseLoading] = useState<boolean>(() => {
    if (typeof window === 'undefined') return false;
    const p = new URLSearchParams(window.location.search);
    return Boolean(p.get('invite') || p.get('preview'));
  });
  const showcaseDataset = useMemo<ShowcaseDataset | null>(
    () => (showcaseInvite ? buildShowcaseDataset(showcaseInvite) : null),
    [showcaseInvite]
  );
  const isShowcaseMode = Boolean(showcaseDataset) && !showcaseDismissed;

  // Teacher Phone Multi-Student Portal & Exam Runner State
  const [teacherRunnerStudentId, setTeacherRunnerStudentId] = useState<string | null>(null);
  const [teacherRunnerTab, setTeacherRunnerTab] = useState<
    'dashboard' | 'exams_training' | 'library_activities' | 'achievements'
  >('dashboard');
  const [teacherRunnerFocusExamId, setTeacherRunnerFocusExamId] = useState<string | null>(null);
  const [teacherRunnerGroupFilter, setTeacherRunnerGroupFilter] = useState<string>('');
  const [teacherRunnerSearch, setTeacherRunnerSearch] = useState<string>('');
  const [teacherRunnerReturnSection, setTeacherRunnerReturnSection] =
    useState<NavSection>('students');

  const notify = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    const id = `toast_${Date.now()}_${Math.random().toString(36).slice(2, 5)}`;
    setToasts((prev) => [...prev, { id, type, text }]);
    window.setTimeout(() => {
      setToasts((prev) => prev.filter((t) => t.id !== id));
    }, 5000);
  }, []);

  useEffect(() => {
    if (typeof window === 'undefined' || !window.matchMedia) return;
    const mq = window.matchMedia('(prefers-color-scheme: dark)');
    const onChange = (e: MediaQueryListEvent) => setSystemPrefersDark(e.matches);
    mq.addEventListener('change', onChange);
    return () => mq.removeEventListener('change', onChange);
  }, []);

  useEffect(() => {
    localStorage.setItem('mr_aboo_theme_mode', themeMode);
  }, [themeMode]);

  useEffect(() => {
    localStorage.setItem('mr_aboo_sidebar_collapsed', sidebarPrefs.collapsed ? 'true' : 'false');
  }, [sidebarPrefs.collapsed]);

  useEffect(() => {
    const updatePending = () => setPendingSyncCount(getPendingSyncOps().length);
    window.addEventListener('mr-aboo-sync-changed', updatePending);
    return () => window.removeEventListener('mr-aboo-sync-changed', updatePending);
  }, []);

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) {
      root.classList.add('dark');
      localStorage.setItem('mr_aboo_theme', 'dark');
    } else {
      root.classList.remove('dark');
      localStorage.setItem('mr_aboo_theme', 'light');
    }
  }, [darkMode]);

  const effectiveReduceMotion = reduceMotionLocal ?? Boolean(settings.reduceMotion);

  useEffect(() => {
    document.documentElement.setAttribute(
      'data-reduce-motion',
      effectiveReduceMotion ? 'true' : 'false'
    );
  }, [effectiveReduceMotion]);

  useEffect(() => {
    testFirestoreConnection();
  }, []);

  useEffect(() => {
    if (isOnline && role === 'teacher') {
      flushPendingSyncQueue().then((res) => {
        if (res.processed > 0) {
          notify('success', `تمت مزامنة ${res.processed} عمليات معلقة مع السحابة.`);
          void loadTeacherData(assistantPermissions);
        }
      });
    }
  }, [isOnline, role]);

  const isActualOwner =
    !assistantPermissions &&
    !isShowcaseMode &&
    Boolean(
      firebaseUser?.emailVerified &&
        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
    );

  // Register device session & enforce remote sign-out if session revoked
  useEffect(() => {
    if (!firebaseUser || role === 'unlinked' || isShowcaseMode) return;
    const roleLabel = isActualOwner
      ? 'المالك الرئيسي'
      : role === 'teacher'
      ? 'مساعد إداري'
      : role === 'diploma_member'
      ? 'عضو / أدمن الكليات'
      : role === 'parent'
      ? 'ولي أمر'
      : 'طالب';

    let active = true;
    void registerCurrentDeviceSession({
      uid: firebaseUser.uid,
      email: firebaseUser.email || undefined,
      displayName: firebaseUser.displayName || undefined,
      roleLabel,
    }).then((res) => {
      if (active && res.revoked) {
        notify('error', 'تم إنهاء جلسة هذا الجهاز عن بُعد بواسطة المالك الرئيسي.');
        void logoutAccount();
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser, role, isShowcaseMode, isActualOwner, notify]);

  useEffect(() => {
    if (!firebaseUser || role === 'unlinked' || isShowcaseMode) return;
    let active = true;
    void checkCurrentSessionRevoked(settings).then((revoked) => {
      if (active && revoked) {
        notify('error', 'تم تسجيل الخروج من هذا الجهاز بواسطة المالك.');
        void logoutAccount();
      }
    });
    return () => {
      active = false;
    };
  }, [firebaseUser, role, isShowcaseMode, settings.sessionRevokedBefore, notify, settings]);

  // Trigger silent 24h auto-backup + load Owner security alerts
  useEffect(() => {
    if (!isActualOwner || !isOnline || !firebaseUser) return;
    void loadSecurityAlertsAsOwner()
      .then((alerts) => setOwnerSecurityAlerts(alerts))
      .catch(() => {});
    if (!autoBackupCheckedRef.current && settings.teacherName) {
      autoBackupCheckedRef.current = true;
      void runAutoBackupIfDue(settings, isOnline);
    }
  }, [isActualOwner, isOnline, firebaseUser, settings]);

  // Real-time delivery of incoming graduate & school registration requests with instant toast notifications
  useEffect(() => {
    if (!isOnline || isShowcaseMode || !firebaseUser?.emailVerified) return;

    const activeMemberProfile =
      diplomaMemberProfile && !isDiplomaAdminExpired(diplomaMemberProfile)
        ? diplomaMemberProfile
        : null;
    const canListenDiplomaReqs =
      isActualOwner ||
      (role === 'teacher' && Boolean(assistantPermissions?.includes('teacher_diploma'))) ||
      Boolean(
        activeMemberProfile &&
          activeMemberProfile.active !== false &&
          activeMemberProfile.role !== 'member' &&
          (activeMemberProfile.adminAccessMode === 'full_diploma_director' ||
            !Array.isArray(activeMemberProfile.adminPermissions) ||
            activeMemberProfile.adminPermissions.includes('students_manage'))
      );

    const canListenCenterReqs =
      role === 'teacher' && (!assistantPermissions || assistantPermissions.includes('students'));

    const unsubs: Array<() => void> = [];

    if (canListenDiplomaReqs) {
      let dipInitialized = false;
      const unsubDip = onSnapshot(
        collection(db, 'diplomaJoinRequests'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as DiplomaJoinRequest)
            .sort((a, b) => (b.updatedAt || b.createdAt).localeCompare(a.updatedAt || a.createdAt));
          setDiplomaJoinRequests(list);
          if (dipInitialized) {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const req = change.doc.data() as DiplomaJoinRequest;
                if (req.status === 'new') {
                  notify(
                    'info',
                    `وصل طلب تسجيل جديد في الدبلوم التربوي: ${req.fullName} (${req.whatsappPhone || req.phone})`
                  );
                }
              }
            });
          } else {
            dipInitialized = true;
          }
        },
        () => {
          // Ignore transient listener disconnect; manual refresh remains available
        }
      );
      unsubs.push(unsubDip);
    }

    if (canListenCenterReqs) {
      let jrInitialized = false;
      const unsubJr = onSnapshot(
        collection(db, 'joinRequests'),
        (snap) => {
          const list = snap.docs
            .map((d) => d.data() as JoinRequest)
            .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
          setJoinRequests(list);
          void saveIdbSnapshot('joinRequests', list as unknown as Record<string, unknown>[]).catch(
            () => {}
          );
          if (jrInitialized) {
            snap.docChanges().forEach((change) => {
              if (change.type === 'added') {
                const jr = change.doc.data() as JoinRequest;
                if (jr.status === 'pending') {
                  notify(
                    'info',
                    `وصل طلب انضمام طالب جديد: ${jr.studentName} (${jr.grade})`
                  );
                }
              }
            });
          } else {
            jrInitialized = true;
          }
        },
        () => {
          // Ignore transient listener disconnect
        }
      );
      unsubs.push(unsubJr);
    }

    return () => {
      unsubs.forEach((fn) => fn());
    };
  }, [
    isOnline,
    isShowcaseMode,
    firebaseUser,
    isActualOwner,
    role,
    assistantPermissions,
    diplomaMemberProfile,
    notify,
  ]);

  const resolveUserRole = useCallback(
    async (user: User) => {
      const roleCacheKey = `mr_aboo_cached_role_${user.uid}`;
      const saveRoleCache = (
        nextRole: UserRole,
        nextPerms: TeacherPermission[] | null,
        nextLink: UserLink | null,
        nextDiplomaMember: DiplomaMember | null = null
      ) => {
        try {
          localStorage.setItem(
            roleCacheKey,
            JSON.stringify({
              role: nextRole,
              assistantPermissions: nextPerms,
              userLink: nextLink,
              diplomaMember: nextDiplomaMember,
              savedAt: Date.now(),
            })
          );
        } catch {
          // ignore storage quota errors
        }
      };

      const email = (user.email || '').toLowerCase();
      if (!user.emailVerified) {
        try {
          localStorage.removeItem(roleCacheKey);
        } catch {
          // ignore storage access issues
        }
        setAssistantPermissions(null);
        setDiplomaMemberProfile(null);
        setUserLink(null);
        setRole('unlinked');
        return;
      }

      const serverCheckPromise = navigator.onLine
        ? verifyServerAuthSession()
        : Promise.resolve(null);

      if (email === OWNER_EMAIL) {
        const serverCheck = await serverCheckPromise;
        if (serverCheck && !serverCheck.ok && !serverCheck.networkError) {
          try {
            localStorage.removeItem(roleCacheKey);
          } catch {
            // ignore
          }
          setAssistantPermissions(null);
          setDiplomaMemberProfile(null);
          setUserLink(null);
          setRole('unlinked');
          return;
        }
        setAssistantPermissions(null);
        setDiplomaMemberProfile(null);
        setUserLink(null);
        setRole('teacher');
        saveRoleCache('teacher', null, null, null);
        return;
      }

      let hadNetworkIssue = !navigator.onLine;

      if (navigator.onLine) {
        try {
          const teacherSnap = await getDoc(doc(db, 'teachers', user.uid));
          if (teacherSnap.exists() && (teacherSnap.data() as AssistantTeacher).active) {
            const serverCheck = await serverCheckPromise;
            if (
              serverCheck &&
              ((!serverCheck.ok && !serverCheck.networkError) ||
                (serverCheck.ok &&
                  (!serverCheck.session.active ||
                    !serverCheck.session.emailVerified ||
                    serverCheck.session.role === 'unlinked')))
            ) {
              try {
                localStorage.removeItem(roleCacheKey);
              } catch {
                // ignore
              }
              setAssistantPermissions(null);
              setDiplomaMemberProfile(null);
              setUserLink(null);
              setRole('unlinked');
              return;
            }
            const data = teacherSnap.data() as AssistantTeacher;
            const firestorePerms: TeacherPermission[] = Array.isArray(data.permissions)
              ? (data.permissions as TeacherPermission[])
              : [];
            const perms: TeacherPermission[] =
              serverCheck?.ok && serverCheck.session.role === 'teacher'
                ? serverCheck.session.teacherPermissions
                : firestorePerms;
            let linkedDipProfile: DiplomaMember | null = null;
            if (perms.includes('teacher_diploma') || data.allowDiplomaAccess) {
              try {
                const dipDoc = await getDoc(doc(db, 'diplomaMembers', user.uid));
                if (dipDoc.exists() && (dipDoc.data() as DiplomaMember).active) {
                  const rawDip = dipDoc.data() as DiplomaMember;
                  linkedDipProfile = isDiplomaAdminExpired(rawDip)
                    ? { ...rawDip, role: 'member', adminAccessMode: undefined, adminPermissions: [] }
                    : rawDip;
                }
              } catch {
                // ignore if no separate diploma member doc yet
              }
            }
            setAssistantPermissions(perms);
            setDiplomaMemberProfile(linkedDipProfile);
            setUserLink(null);
            setRole('teacher');
            saveRoleCache('teacher', perms, null, linkedDipProfile);
            return;
          }
        } catch (err) {
          const code = (err as { code?: string } | null)?.code;
          if (code === 'unavailable') hadNetworkIssue = true;
        }

        try {
          const dipSnap = await getDoc(doc(db, 'diplomaMembers', user.uid));
          if (dipSnap.exists() && (dipSnap.data() as DiplomaMember).active) {
            const serverCheck = await serverCheckPromise;
            if (
              serverCheck &&
              ((!serverCheck.ok && !serverCheck.networkError) ||
                (serverCheck.ok &&
                  (!serverCheck.session.active ||
                    !serverCheck.session.emailVerified ||
                    serverCheck.session.role === 'unlinked')))
            ) {
              try {
                localStorage.removeItem(roleCacheKey);
              } catch {
                // ignore
              }
              setAssistantPermissions(null);
              setDiplomaMemberProfile(null);
              setUserLink(null);
              setRole('unlinked');
              return;
            }
            const rawMember = dipSnap.data() as DiplomaMember;
            const expired = isDiplomaAdminExpired(rawMember);
            const memberData: DiplomaMember = expired
              ? {
                  ...rawMember,
                  role: 'member',
                  adminAccessMode: undefined,
                  adminPermissions: [],
                }
              : rawMember;
            setAssistantPermissions(null);
            setUserLink(null);
            setDiplomaMemberProfile(memberData);
            setRole('diploma_member');
            saveRoleCache('diploma_member', null, null, memberData);
            if (expired) {
              notify('info', 'انتهت المدة المؤقتة لصلاحيات الأدمن وعاد الحساب لوضع الطالب.');
            }
            return;
          }
        } catch (err) {
          const code = (err as { code?: string } | null)?.code;
          if (code === 'unavailable') hadNetworkIssue = true;
        }

        try {
          const linkSnap = await getDoc(doc(db, 'userLinks', user.uid));
          if (linkSnap.exists()) {
            const serverCheck = await serverCheckPromise;
            if (
              serverCheck &&
              ((!serverCheck.ok && !serverCheck.networkError) ||
                (serverCheck.ok &&
                  (!serverCheck.session.active ||
                    !serverCheck.session.emailVerified ||
                    (serverCheck.session.role !== 'student' &&
                      serverCheck.session.role !== 'parent'))))
            ) {
              try {
                localStorage.removeItem(roleCacheKey);
              } catch {
                // ignore
              }
              setAssistantPermissions(null);
              setDiplomaMemberProfile(null);
              setUserLink(null);
              setRole('unlinked');
              return;
            }
            const link = linkSnap.data() as UserLink;
            setAssistantPermissions(null);
            setDiplomaMemberProfile(null);
            setUserLink(link);
            setRole(link.role);
            saveRoleCache(link.role, null, link, null);
            return;
          }
        } catch (err) {
          const code = (err as { code?: string } | null)?.code;
          if (code === 'unavailable') hadNetworkIssue = true;
        }
      }

      if (hadNetworkIssue && user.emailVerified) {
        try {
          const rawCache = localStorage.getItem(roleCacheKey);
          if (rawCache) {
            const cached = JSON.parse(rawCache) as {
              role?: UserRole;
              assistantPermissions?: TeacherPermission[] | null;
              userLink?: UserLink | null;
              diplomaMember?: DiplomaMember | null;
            };
            if (cached.role && cached.role !== 'unlinked') {
              const isCachedOwner = email === OWNER_EMAIL;
              const safePerms =
                cached.role === 'teacher' && !isCachedOwner
                  ? Array.isArray(cached.assistantPermissions)
                    ? cached.assistantPermissions
                    : []
                  : cached.assistantPermissions ?? null;
              setAssistantPermissions(safePerms);
              setUserLink(cached.userLink ?? null);
              setDiplomaMemberProfile(cached.diplomaMember ?? null);
              setRole(cached.role);
              notify('info', 'تم تفعيل وضع العمل المحلي — تم استرجاع جلسة المستخدم المحفوظة.');
              return;
            }
          }
        } catch {
          // ignore cache parse errors
        }
        notify('info', 'تعذر الوصول إلى السحابة مؤقتاً — يتم العمل بالوضع المحلي حتى عودة الاتصال.');
      }
      try {
        localStorage.removeItem(roleCacheKey);
      } catch {
        // ignore
      }
      setAssistantPermissions(null);
      setDiplomaMemberProfile(null);
      setUserLink(null);
      setRole('unlinked');
    },
    [notify]
  );

  const hydrateFromLocalIdb = useCallback(
    async (
      canLoadStudents: boolean,
      can: (perm: TeacherPermission) => boolean,
      isOwnerAccount: boolean
    ): Promise<boolean> => {
      const canAccessDiploma = isOwnerAccount || can('teacher_diploma');
      const [
        cachedSettings,
        cachedGroups,
        cachedStudents,
        cachedSchedule,
        cachedAttendance,
        cachedEvaluations,
        cachedPayments,
        cachedExpenses,
        cachedLibrary,
        cachedBank,
        cachedExams,
        cachedTemplates,
        cachedAttempts,
        cachedRemedial,
        cachedHomeworks,
        cachedJoins,
        cachedAnnouncements,
        cachedAuditLogs,
        cachedTeachers,
        cachedAchievements,
        cachedPointRewards,
        cachedLeaderboard,
        cachedStore,
        cachedRedemptions,
        cachedMakeups,
        cachedBooklets,
        cachedBookletDists,
        cachedQuestions,
        cachedLiveQuizzes,
        cachedDipDepts,
        cachedDipSources,
        cachedDipExams,
        cachedDipAttempts,
        cachedDipMistakes,
        cachedDipMembers,
        cachedDipInvites,
        cachedDipTasks,
        cachedDipNotices,
        cachedPlatformInvites,
        cachedVideoLessons,
        cachedVideoProgress,
        cachedWhiteboards,
        cachedTransferRequests,
        cachedCurriculumEntries,
        cachedCurriculumSyncRuns,
        cachedCurriculumNotebooks,
        cachedGeneratedProducts,
        cachedProductionJobs,
        cachedClassificationPrefs,
        cachedDesignCatalog,
        cachedPublishedPosters,
        cachedHallBookings,
        cachedHallSeatCounts,
      ] = await Promise.all([
        loadIdbSnapshot<PlatformSettings>('settings'),
        loadIdbSnapshot<Group[]>('groups'),
        canLoadStudents ? loadIdbSnapshot<Student[]>('students') : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<ScheduleSlot[]>('scheduleSlots') : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<AttendanceRecord[]>('attendanceRecords') : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<Evaluation[]>('evaluations') : Promise.resolve(null),
        can('payments') ? loadIdbSnapshot<Payment[]>('payments') : Promise.resolve(null),
        can('payments') ? loadIdbSnapshot<PlatformExpense[]>('expenses') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<LibraryItem[]>('libraryItems') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<QuestionBankItem[]>('questionBank') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<Exam[]>('exams') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<ExamTemplate[]>('examTemplates') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<ExamAttempt[]>('examAttempts') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<RemedialAssignment[]>('remedialAssignments') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<HomeworkSubmission[]>('homeworkSubmissions') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<JoinRequest[]>('joinRequests') : Promise.resolve(null),
        can('announcements') || can('attendance') ? loadIdbSnapshot<Announcement[]>('announcements') : Promise.resolve(null),
        can('settings') ? loadIdbSnapshot<AuditLog[]>('auditLogs') : Promise.resolve(null),
        isOwnerAccount ? loadIdbSnapshot<AssistantTeacher[]>('teachers') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<StudentAchievementState[]>('studentAchievements') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<PointReward[]>('pointRewards') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<GroupLeaderboardEntry[]>('groupLeaderboard') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<RewardStoreItem[]>('rewardStoreItems') : Promise.resolve(null),
        can('students') ? loadIdbSnapshot<RewardRedemption[]>('rewardRedemptions') : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<MakeupRequest[]>('makeupRequests') : Promise.resolve(null),
        can('payments') ? loadIdbSnapshot<BookletInventoryItem[]>('booklets') : Promise.resolve(null),
        can('payments') ? loadIdbSnapshot<BookletDistribution[]>('bookletDistributions') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<StudentQuestion[]>('studentQuestions') : Promise.resolve(null),
        can('exams') ? loadIdbSnapshot<LiveQuizSessionSummary[]>('liveQuizSessions') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaDepartment[]>('diplomaDepartments') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaSource[]>('diplomaSources') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaExam[]>('diplomaExams') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaAttempt[]>('diplomaAttempts') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaMistake[]>('diplomaMistakes') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaMember[]>('diplomaMembers') : Promise.resolve(null),
        isOwnerAccount ? loadIdbSnapshot<DiplomaInvite[]>('diplomaInvites') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaTask[]>('diplomaTasks') : Promise.resolve(null),
        canAccessDiploma ? loadIdbSnapshot<DiplomaNotice[]>('diplomaNotices') : Promise.resolve(null),
        isOwnerAccount ? loadIdbSnapshot<PlatformInvite[]>('platformInvites') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<VideoLesson[]>('videoLessons') : Promise.resolve(null),
        can('exams') || can('students') ? loadIdbSnapshot<VideoWatchProgress[]>('videoProgress') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<SmartWhiteboard[]>('smartWhiteboards') : Promise.resolve(null),
        can('payments') ? loadIdbSnapshot<PaymentTransferRequest[]>('paymentTransferRequests') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<CurriculumEntry[]>('curriculumEntries') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<CurriculumSyncRun[]>('curriculumSyncRuns') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<CurriculumNotebook[]>('curriculumNotebooks') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<GeneratedContentProduct[]>('generatedProducts') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<ProductionJob[]>('productionJobs') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<ClassificationPreference[]>('classificationPreferences') : Promise.resolve(null),
        can('library') || can('exams') ? loadIdbSnapshot<DesignCatalogTemplate[]>('designCatalog') : Promise.resolve(null),
        can('library') || can('exams') || canAccessDiploma
          ? loadIdbSnapshot<PublishedPosterDeck[]>('publishedPosters')
          : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<HallBookingEntry[]>('hallBookings') : Promise.resolve(null),
        can('attendance') ? loadIdbSnapshot<HallSeatCount[]>('hallSeatCounts') : Promise.resolve(null),
      ]);

      if (!cachedSettings && !cachedGroups && !cachedStudents) {
        return false;
      }
      if (cachedSettings) setSettings(cachedSettings.data);
      if (cachedGroups) setGroups(cachedGroups.data);
      if (cachedStudents) setStudents(cachedStudents.data);
      if (cachedSchedule) setSchedule(cachedSchedule.data);
      if (cachedAttendance) setAttendance(cachedAttendance.data);
      if (cachedEvaluations) setEvaluations(cachedEvaluations.data);
      if (cachedPayments) setPayments(cachedPayments.data);
      if (cachedExpenses) setExpenses(cachedExpenses.data);
      if (cachedLibrary) setLibraryItems(cachedLibrary.data);
      if (cachedBank) setQuestionBank(cachedBank.data);
      if (cachedExams) setExams(cachedExams.data);
      if (cachedTemplates) setExamTemplates(cachedTemplates.data);
      if (cachedAttempts) setAttempts(cachedAttempts.data);
      if (cachedRemedial) setRemedialAssignments(cachedRemedial.data);
      if (cachedHomeworks) setHomeworkSubmissions(cachedHomeworks.data);
      if (cachedJoins) setJoinRequests(cachedJoins.data);
      if (cachedAnnouncements) setAnnouncements(cachedAnnouncements.data);
      if (cachedAuditLogs) setAuditLogs(cachedAuditLogs.data);
      if (cachedTeachers) setAssistants(cachedTeachers.data);
      if (cachedAchievements) setAchievementsList(cachedAchievements.data);
      if (cachedPointRewards) setPointRewards(cachedPointRewards.data);
      if (cachedLeaderboard) setGroupLeaderboard(cachedLeaderboard.data);
      if (cachedStore) setRewardStoreItems(cachedStore.data);
      if (cachedRedemptions) setRewardRedemptions(cachedRedemptions.data);
      if (cachedMakeups) setMakeupRequests(cachedMakeups.data);
      if (cachedBooklets) setBooklets(cachedBooklets.data);
      if (cachedBookletDists) setBookletDistributions(cachedBookletDists.data);
      if (cachedQuestions) setStudentQuestions(cachedQuestions.data);
      if (cachedLiveQuizzes) setLiveQuizSessions(cachedLiveQuizzes.data);
      if (cachedDipDepts) setDiplomaDepartments(cachedDipDepts.data);
      if (cachedDipSources) setDiplomaSources(cachedDipSources.data);
      if (cachedDipExams) setDiplomaExams(cachedDipExams.data);
      if (cachedDipAttempts) setDiplomaAttempts(cachedDipAttempts.data);
      if (cachedDipMistakes) setDiplomaMistakes(cachedDipMistakes.data);
      if (cachedDipMembers) setDiplomaMembers(cachedDipMembers.data);
      if (cachedDipInvites) setDiplomaInvites(cachedDipInvites.data);
      if (cachedDipTasks) setDiplomaTasks(cachedDipTasks.data);
      if (cachedDipNotices) setDiplomaNotices(cachedDipNotices.data);
      if (cachedPlatformInvites) setPlatformInvites(cachedPlatformInvites.data);
      if (cachedVideoLessons) setVideoLessons(cachedVideoLessons.data);
      if (cachedVideoProgress) setVideoProgress(cachedVideoProgress.data);
      if (cachedWhiteboards) setWhiteboards(cachedWhiteboards.data);
      if (cachedTransferRequests) setPaymentTransferRequests(cachedTransferRequests.data);
      if (cachedCurriculumEntries) setCurriculumEntries(cachedCurriculumEntries.data);
      if (cachedCurriculumSyncRuns) setCurriculumSyncRuns(cachedCurriculumSyncRuns.data);
      if (cachedCurriculumNotebooks) setCurriculumNotebooks(cachedCurriculumNotebooks.data);
      if (cachedGeneratedProducts) setGeneratedProducts(cachedGeneratedProducts.data);
      if (cachedProductionJobs) setProductionJobs(cachedProductionJobs.data);
      if (cachedClassificationPrefs) setClassificationPreferences(cachedClassificationPrefs.data);
      if (cachedDesignCatalog) setDesignCatalog(cachedDesignCatalog.data);
      if (cachedPublishedPosters) setPublishedPosterDecks(cachedPublishedPosters.data);
      if (cachedHallBookings) setHallBookings(cachedHallBookings.data);
      if (cachedHallSeatCounts) setHallSeatCounts(cachedHallSeatCounts.data);
      return true;
    },
    []
  );

  const loadTeacherData = useCallback(
    async (permsOverride?: TeacherPermission[] | null) => {
      const activePerms = permsOverride !== undefined ? permsOverride : assistantPermissions;
      const can = (perm: TeacherPermission) => !activePerms || activePerms.includes(perm);
      const canLoadStudents =
        !activePerms ||
        can('students') ||
        can('attendance') ||
        can('payments') ||
        can('exams') ||
        can('announcements');

      const isVerifiedOwner =
        !activePerms &&
        (auth.currentUser?.email || '').toLowerCase() === OWNER_EMAIL &&
        Boolean(auth.currentUser?.emailVerified);
      const canAccessDiploma = isVerifiedOwner || can('teacher_diploma');
      const currentUid = auth.currentUser?.uid || '';

      setHasUnsavedChanges(false);
      setLoadingData(true);
      try {
        if (!navigator.onLine) {
          const restored = await hydrateFromLocalIdb(canLoadStudents, can, isVerifiedOwner);
          if (restored) {
            return;
          }
        }

        let isFullDiplomaDirectorInTeacherShell = false;
        if (canAccessDiploma && !isVerifiedOwner && currentUid) {
          let profileForCheck = diplomaMemberProfile;
          if (!profileForCheck) {
            try {
              const mSnap = await getDoc(doc(db, 'diplomaMembers', currentUid));
              if (mSnap.exists()) profileForCheck = mSnap.data() as DiplomaMember;
            } catch {
              // ignore
            }
          }
          isFullDiplomaDirectorInTeacherShell = Boolean(
            profileForCheck &&
              profileForCheck.role !== 'member' &&
              profileForCheck.adminAccessMode === 'full_diploma_director' &&
              profileForCheck.active !== false
          );
        }
        const canManageAllDiploma = isVerifiedOwner || isFullDiplomaDirectorInTeacherShell;

        const init = await ensureDefaultGroupsAndSettings();
        setSettings(init.settings);
        setGroups(init.groups);
        void seedDefaultInteractiveActivitiesIfEmpty();

        const emptySnap = { docs: [] as Array<{ data: () => unknown }> };
        const listCol = async (colName: string, q?: ReturnType<typeof query>) => {
          try {
            return await getDocs(q || collection(db, colName));
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, colName);
            return emptySnap;
          }
        };

        const [
          stuSnap,
          schSnap,
          attSnap,
          evalSnap,
          paySnap,
          expSnap,
          libSnap,
          qbSnap,
          exSnap,
          tplSnap,
          attemptSnap,
          remSnap,
          hwSnap,
          jrSnap,
          annSnap,
          logSnap,
          asstSnap,
          achSnap,
          rewSnap,
          lbSnap,
          storeSnap,
          rdmSnap,
          mkpSnap,
          bkSnap,
          bkdSnap,
          sqSnap,
          lqSnap,
          dipDeptSnap,
          dipSrcSnap,
          dipExmSnap,
          dipAttSnap,
          dipMisSnap,
          dipMemSnap,
          dipInvSnap,
          dipTaskSnap,
          dipNoticeSnap,
          platInvSnap,
          vidSnap,
          vpSnap,
          wbSnap,
          ptrSnap,
          curSnap,
          curRunSnap,
          nbSnap,
          prodSnap,
          jobSnap,
          prefSnap,
          catSnap,
          pubPosterSnap,
          hallBkSnap,
          hallSeatSnap,
        ] = await Promise.all([
          canLoadStudents ? listCol('students') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('scheduleSlots') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('attendanceRecords') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('evaluations') : Promise.resolve(emptySnap),
          can('payments') ? listCol('payments') : Promise.resolve(emptySnap),
          can('payments') ? listCol('expenses') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('libraryItems') : Promise.resolve(emptySnap),
          can('exams') ? listCol('questionBank') : Promise.resolve(emptySnap),
          can('exams') ? listCol('exams') : Promise.resolve(emptySnap),
          can('exams') ? listCol('examTemplates') : Promise.resolve(emptySnap),
          can('exams') ? listCol('examAttempts') : Promise.resolve(emptySnap),
          can('exams') ? listCol('remedialAssignments') : Promise.resolve(emptySnap),
          can('exams') ? listCol('homeworkSubmissions') : Promise.resolve(emptySnap),
          can('students') ? listCol('joinRequests') : Promise.resolve(emptySnap),
          can('announcements') || can('attendance')
            ? listCol('announcements')
            : Promise.resolve(emptySnap),
          can('settings')
            ? listCol('auditLogs', query(collection(db, 'auditLogs'), orderBy('createdAt', 'desc')))
            : Promise.resolve(emptySnap),
          isVerifiedOwner ? listCol('teachers') : Promise.resolve(emptySnap),
          can('students') ? listCol('studentAchievements') : Promise.resolve(emptySnap),
          can('students') ? listCol('pointRewards') : Promise.resolve(emptySnap),
          can('students') ? listCol('groupLeaderboard') : Promise.resolve(emptySnap),
          can('students') ? listCol('rewardStoreItems') : Promise.resolve(emptySnap),
          can('students') ? listCol('rewardRedemptions') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('makeupRequests') : Promise.resolve(emptySnap),
          can('payments') ? listCol('booklets') : Promise.resolve(emptySnap),
          can('payments') ? listCol('bookletDistributions') : Promise.resolve(emptySnap),
          can('exams') ? listCol('studentQuestions') : Promise.resolve(emptySnap),
          can('exams') ? listCol('liveQuizSessions') : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaDepartments') : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaSources') : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaExams') : Promise.resolve(emptySnap),
          canAccessDiploma
            ? canManageAllDiploma
              ? listCol('diplomaAttempts')
              : listCol('diplomaAttempts', query(collection(db, 'diplomaAttempts'), where('ownerUid', '==', currentUid)))
            : Promise.resolve(emptySnap),
          canAccessDiploma
            ? canManageAllDiploma
              ? listCol('diplomaMistakes')
              : listCol('diplomaMistakes', query(collection(db, 'diplomaMistakes'), where('ownerUid', '==', currentUid)))
            : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaMembers') : Promise.resolve(emptySnap),
          canManageAllDiploma ? listCol('diplomaInvites') : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaTasks') : Promise.resolve(emptySnap),
          canAccessDiploma ? listCol('diplomaNotices') : Promise.resolve(emptySnap),
          isVerifiedOwner
            ? listCol('platformInvites', query(collection(db, 'platformInvites'), orderBy('createdAt', 'desc')))
            : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('videoLessons') : Promise.resolve(emptySnap),
          can('exams') || can('students') ? listCol('videoProgress') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('smartWhiteboards') : Promise.resolve(emptySnap),
          can('payments') ? listCol('paymentTransferRequests') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('curriculumEntries') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('curriculumSyncRuns') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('curriculumNotebooks') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('generatedProducts') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('productionJobs') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('classificationPreferences') : Promise.resolve(emptySnap),
          can('library') || can('exams') ? listCol('designCatalog') : Promise.resolve(emptySnap),
          can('library') || can('exams') || canAccessDiploma ? listCol('publishedPosters') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('hallBookings') : Promise.resolve(emptySnap),
          can('attendance') ? listCol('hallSeatCounts') : Promise.resolve(emptySnap),
        ]);

        const stuList = stuSnap.docs.map((d) => d.data() as Student);
        const schList = schSnap.docs.map((d) => d.data() as ScheduleSlot);
        const attList = attSnap.docs.map((d) => d.data() as AttendanceRecord);
        const evalList = evalSnap.docs.map((d) => d.data() as Evaluation);
        const payList = paySnap.docs.map((d) => d.data() as Payment);
        const expList = expSnap.docs.map((d) => d.data() as PlatformExpense);
        const libList = libSnap.docs.map((d) => d.data() as LibraryItem);
        const qbList = qbSnap.docs.map((d) => d.data() as QuestionBankItem);
        const exList = exSnap.docs.map((d) => d.data() as Exam);
        const tplList = tplSnap.docs.map((d) => d.data() as ExamTemplate);
        const attmpList = attemptSnap.docs.map((d) => d.data() as ExamAttempt);
        const remList = remSnap.docs.map((d) => d.data() as RemedialAssignment);
        const hwList = hwSnap.docs.map((d) => d.data() as HomeworkSubmission);
        const jrList = jrSnap.docs.map((d) => d.data() as JoinRequest);
        const annList = annSnap.docs.map((d) => d.data() as Announcement);
        const logList = logSnap.docs.slice(0, 50).map((d) => d.data() as AuditLog);
        const asstList = asstSnap.docs.map((d) => d.data() as AssistantTeacher);
        const achData = achSnap.docs.map((d) => d.data() as StudentAchievementState);
        const rewData = rewSnap.docs.map((d) => d.data() as PointReward);
        const lbData = lbSnap.docs.map((d) => d.data() as GroupLeaderboardEntry);
        const storeList = storeSnap.docs.map((d) => d.data() as RewardStoreItem);
        const rdmList = rdmSnap.docs
          .map((d) => d.data() as RewardRedemption)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const mkpList = mkpSnap.docs
          .map((d) => d.data() as MakeupRequest)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const bkList = bkSnap.docs.map((d) => d.data() as BookletInventoryItem);
        const bkdList = bkdSnap.docs.map((d) => d.data() as BookletDistribution);
        const sqList = sqSnap.docs
          .map((d) => d.data() as StudentQuestion)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const lqList = lqSnap.docs
          .map((d) => d.data() as LiveQuizSessionSummary)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const ownerUid = auth.currentUser?.uid || '';
        let dipDeptList = dipDeptSnap.docs
          .map((d) => d.data() as DiplomaDepartment)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        if (isVerifiedOwner && dipDeptList.length === 0) {
          try {
            dipDeptList = await seedDefaultDiplomaDepartments([]);
          } catch {
            // fallback safely if offline
          }
        }
        const dipSrcList = dipSrcSnap.docs
          .map((d) => d.data() as DiplomaSource)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipExmList = dipExmSnap.docs
          .map((d) => d.data() as DiplomaExam)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const allDipAttList = dipAttSnap.docs
          .map((d) => d.data() as DiplomaAttempt)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipAttList = allDipAttList.filter((item) => !item.ownerUid || item.ownerUid === ownerUid);
        const dipMisList = dipMisSnap.docs
          .map((d) => d.data() as DiplomaMistake)
          .filter((item) => !item.ownerUid || item.ownerUid === ownerUid)
          .sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
        const dipMemList = dipMemSnap.docs
          .map((d) => d.data() as DiplomaMember)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipInvList = dipInvSnap.docs
          .map((d) => d.data() as DiplomaInvite)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipTaskList = dipTaskSnap.docs
          .map((d) => d.data() as DiplomaTask)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipNoticeList = dipNoticeSnap.docs
          .map((d) => d.data() as DiplomaNotice)
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
        let dipSubList: DiplomaTaskSubmission[] = [];
        let dipProgress: DiplomaStudyProgress | null = null;
        let dipQna: DiplomaQnaQuestion[] = [];
        let dipLessonPlans: DiplomaLessonPlan[] = [];
        let dipActivityLogs: DiplomaActivityLog[] = [];
        let dipTrackList: DiplomaTrack[] = [];
        let dipCohortList: DiplomaCohort[] = [];
        let dipCourseList: DiplomaCourse[] = [];
        let dipUnitList: DiplomaUnit[] = [];
        let dipLessonList: DiplomaLesson[] = [];
        let dipQBankList: DiplomaBankQuestion[] = [];
        let dipJoinReqList: DiplomaJoinRequest[] = [];
        let dipPersonalLibList: DiplomaPersonalLibraryItem[] = [];
        let dipStudyGroupList: DiplomaStudyGroup[] = [];
        let dipReportList: DiplomaContentReport[] = [];
        let dipNotifList: DiplomaNotification[] = [];
        let dipCompList: DiplomaCompetition[] = [];
        let dipPtLogList: DiplomaPointLog[] = [];
        let dipRwdItemList: DiplomaRewardItem[] = [];
        let dipRwdRedeemList: DiplomaRewardRedemption[] = [];
        let dipBlockList: DiplomaCustomBlock[] = [];
        let dipPointsCfg: DiplomaPointsConfig = DEFAULT_DIPLOMA_POINTS_CONFIG;
        if (canAccessDiploma) {
          if (isVerifiedOwner) {
            void seedDiplomaCurriculumIfNeeded().catch(() => {});
          }
          const [
            subArrays,
            loadedProgress,
            loadedQna,
            loadedPlans,
            loadedLogs,
            trkSnap,
            cohSnap,
            crsSnap,
            untSnap,
            lsnSnap,
            qbDipSnap,
            djrSnap,
            plibList,
            dsgSnap,
            drepSnap,
            dntfSnap,
            dcmpSnap,
            dptlSnap,
            drwdSnap,
            dredSnap,
            dblkSnap,
            loadedPointsCfg,
          ] = await Promise.all([
            dipTaskList.length > 0 && canManageAllDiploma
              ? Promise.all(
                  dipTaskList.slice(0, 30).map((t) => fetchTaskSubmissionsForTask(t.id).catch(() => []))
                ).catch(() => [])
              : Promise.resolve([]),
            ownerUid ? fetchDiplomaStudyProgress(ownerUid).catch(() => null) : Promise.resolve(null),
            fetchDiplomaQnaQuestions().catch(() => []),
            ownerUid
              ? fetchDiplomaLessonPlans(ownerUid, undefined, canManageAllDiploma).catch(() => [])
              : Promise.resolve([]),
            canManageAllDiploma ? fetchDiplomaActivityLogs().catch(() => []) : Promise.resolve([]),
            listCol('diplomaTracks'),
            listCol('diplomaCohorts'),
            listCol('diplomaCourses'),
            listCol('diplomaUnits'),
            listCol('diplomaLessons'),
            listCol('diplomaQuestionBank'),
            canManageAllDiploma ? listCol('diplomaJoinRequests') : Promise.resolve(emptySnap),
            ownerUid ? fetchPersonalLibraryItems(ownerUid).catch(() => []) : Promise.resolve([]),
            listCol('diplomaStudyGroups'),
            canManageAllDiploma ? listCol('diplomaContentReports') : Promise.resolve(emptySnap),
            listCol('diplomaNotifications'),
            listCol('diplomaCompetitions'),
            canManageAllDiploma
              ? listCol('diplomaPointLogs')
              : listCol('diplomaPointLogs', query(collection(db, 'diplomaPointLogs'), where('targetUid', '==', currentUid))),
            listCol('diplomaRewardItems'),
            canManageAllDiploma
              ? listCol('diplomaRewardRedemptions')
              : listCol('diplomaRewardRedemptions', query(collection(db, 'diplomaRewardRedemptions'), where('uid', '==', currentUid))),
            listCol('diplomaCustomBlocks'),
            fetchDiplomaPointsConfig(),
          ]);
          dipSubList = subArrays.flat();
          dipProgress = loadedProgress;
          dipQna = loadedQna;
          dipLessonPlans = loadedPlans;
          dipActivityLogs = loadedLogs;
          dipTrackList = trkSnap.docs
            .map((d) => d.data() as DiplomaTrack)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          dipCohortList = cohSnap.docs
            .map((d) => d.data() as DiplomaCohort)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          dipCourseList = crsSnap.docs
            .map((d) => d.data() as DiplomaCourse)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          dipUnitList = untSnap.docs
            .map((d) => d.data() as DiplomaUnit)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          dipLessonList = lsnSnap.docs
            .map((d) => d.data() as DiplomaLesson)
            .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
          dipQBankList = qbDipSnap.docs
            .map((d) => d.data() as DiplomaBankQuestion)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipJoinReqList = djrSnap.docs
            .map((d) => d.data() as DiplomaJoinRequest)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          dipPersonalLibList = plibList;
          dipStudyGroupList = dsgSnap.docs
            .map((d) => d.data() as DiplomaStudyGroup)
            .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
          dipReportList = drepSnap.docs
            .map((d) => d.data() as DiplomaContentReport)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipNotifList = dntfSnap.docs
            .map((d) => d.data() as DiplomaNotification)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipCompList = dcmpSnap.docs
            .map((d) => d.data() as DiplomaCompetition)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipPtLogList = dptlSnap.docs
            .map((d) => d.data() as DiplomaPointLog)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipRwdItemList = drwdSnap.docs
            .map((d) => d.data() as DiplomaRewardItem)
            .sort((a, b) => a.pointsCost - b.pointsCost);
          dipRwdRedeemList = dredSnap.docs
            .map((d) => d.data() as DiplomaRewardRedemption)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
          dipBlockList = dblkSnap.docs
            .map((d) => d.data() as DiplomaCustomBlock)
            .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt));
          dipPointsCfg = loadedPointsCfg;
        }
        const platInvList = platInvSnap.docs
          .map((d) => d.data() as PlatformInvite)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const vidList = vidSnap.docs
          .map((d) => d.data() as VideoLesson)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const vpList = vpSnap.docs.map((d) => d.data() as VideoWatchProgress);
        const wbList = wbSnap.docs
          .map((d) => d.data() as SmartWhiteboard)
          .sort((a, b) => Number(b.isLive) - Number(a.isLive) || b.updatedAt.localeCompare(a.updatedAt));
        const ptrList = ptrSnap.docs
          .map((d) => d.data() as PaymentTransferRequest)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const curList = curSnap.docs
          .map((d) => d.data() as CurriculumEntry)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const curRunList = curRunSnap.docs
          .map((d) => d.data() as CurriculumSyncRun)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const nbList = nbSnap.docs
          .map((d) => d.data() as CurriculumNotebook)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        const prodList = prodSnap.docs
          .map((d) => d.data() as GeneratedContentProduct)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        const jobList = jobSnap.docs
          .map((d) => d.data() as ProductionJob)
          .sort((a, b) => (b.updatedAt || '').localeCompare(a.updatedAt || ''));
        const prefList = prefSnap.docs
          .map((d) => d.data() as ClassificationPreference)
          .sort((a, b) => (b.usageCount || 0) - (a.usageCount || 0));
        const rawCatalogList = catSnap.docs.map((d) => d.data() as DesignCatalogTemplate);
        const pubPosterList = pubPosterSnap.docs
          .map((d) => d.data() as PublishedPosterDeck)
          .sort((a, b) => (b.updatedAt || b.createdAt || '').localeCompare(a.updatedAt || a.createdAt || ''));
        const hallBkList = hallBkSnap.docs
          .map((d) => d.data() as HallBookingEntry)
          .sort((a, b) => (b.createdAt || '').localeCompare(a.createdAt || ''));
        const hallSeatList = hallSeatSnap.docs.map((d) => d.data() as HallSeatCount);
        const mergedCatalog =
          can('library') || can('exams')
            ? await ensureDesignCatalogSeeded(rawCatalogList).catch(() => DEFAULT_DESIGN_CATALOG_TEMPLATES)
            : DEFAULT_DESIGN_CATALOG_TEMPLATES;

        const finalCurList = curList;
        const finalLibList = libList;

        setStudents(stuList);
        setSchedule(schList);
        setAttendance(attList);
        setEvaluations(evalList);
        setPayments(payList);
        setExpenses(expList);
        setLibraryItems(finalLibList);
        setQuestionBank(qbList);
        setExams(exList);
        setExamTemplates(tplList);
        setAttempts(attmpList);
        setRemedialAssignments(remList);
        setHomeworkSubmissions(hwList);
        setJoinRequests(jrList);
        setAnnouncements(annList);
        setAuditLogs(logList);
        setAssistants(asstList);
        setAchievementsList(achData);
        setPointRewards(rewData);
        setRewardStoreItems(storeList);
        setRewardRedemptions(rdmList);
        setMakeupRequests(mkpList);
        setBooklets(bkList);
        setBookletDistributions(bkdList);
        setStudentQuestions(sqList);
        setLiveQuizSessions(lqList);
        setPlatformInvites(platInvList);
        setVideoLessons(vidList);
        setVideoProgress(vpList);
        setWhiteboards(wbList);
        setPaymentTransferRequests(ptrList);
        setCurriculumEntries(finalCurList);
        setCurriculumSyncRuns(curRunList);
        setCurriculumNotebooks(nbList);
        setGeneratedProducts(prodList);
        setProductionJobs(jobList);
        setClassificationPreferences(prefList);
        setPublishedPosterDecks(pubPosterList);
        setHallBookings(hallBkList);
        setHallSeatCounts(hallSeatList);
        setDesignCatalog(mergedCatalog);
        if (canAccessDiploma) {
          setDiplomaTracks(dipTrackList);
          setDiplomaCohorts(dipCohortList);
          setDiplomaDepartments(dipDeptList);
          setDiplomaCourses(dipCourseList);
          setDiplomaUnits(dipUnitList);
          setDiplomaLessons(dipLessonList);
          setDiplomaQuestionBank(dipQBankList);
          setDiplomaSources(dipSrcList);
          setDiplomaExams(dipExmList);
          setDiplomaAttempts(dipAttList);
          setDiplomaDeptAttempts(allDipAttList);
          setDiplomaMistakes(dipMisList);
          setDiplomaMembers(dipMemList);
          setDiplomaInvites(dipInvList);
          setDiplomaJoinRequests(dipJoinReqList);
          setDiplomaPersonalLibrary(dipPersonalLibList);
          setDiplomaTasks(dipTaskList);
          setDiplomaTaskSubmissions(dipSubList);
          setDiplomaNotices(dipNoticeList);
          setDiplomaStudyProgress(dipProgress);
          setDiplomaQnaQuestions(dipQna);
          setDiplomaLessonPlans(dipLessonPlans);
          setDiplomaStudyGroups(dipStudyGroupList);
          setDiplomaContentReports(dipReportList);
          setDiplomaNotifications(dipNotifList);
          setDiplomaActivityLogs(dipActivityLogs);
          setDiplomaCompetitions(dipCompList);
          setDiplomaPointLogs(dipPtLogList);
          setDiplomaRewardItems(dipRwdItemList);
          setDiplomaRewardRedemptions(dipRwdRedeemList);
          setDiplomaCustomBlocks(dipBlockList);
          setDiplomaPointsConfig(dipPointsCfg);
        } else {
          setDiplomaTracks([]);
          setDiplomaCohorts([]);
          setDiplomaDepartments([]);
          setDiplomaCourses([]);
          setDiplomaUnits([]);
          setDiplomaLessons([]);
          setDiplomaQuestionBank([]);
          setDiplomaSources([]);
          setDiplomaExams([]);
          setDiplomaAttempts([]);
          setDiplomaDeptAttempts([]);
          setDiplomaMistakes([]);
          setDiplomaMembers([]);
          setDiplomaInvites([]);
          setDiplomaJoinRequests([]);
          setDiplomaPersonalLibrary([]);
          setDiplomaTasks([]);
          setDiplomaTaskSubmissions([]);
          setDiplomaNotices([]);
          setDiplomaStudyProgress(null);
          setDiplomaQnaQuestions([]);
          setDiplomaLessonPlans([]);
          setDiplomaStudyGroups([]);
          setDiplomaContentReports([]);
          setDiplomaNotifications([]);
          setDiplomaActivityLogs([]);
          setDiplomaCompetitions([]);
          setDiplomaPointLogs([]);
          setDiplomaRewardItems([]);
          setDiplomaRewardRedemptions([]);
          setDiplomaCustomBlocks([]);
          setDiplomaPointsConfig(DEFAULT_DIPLOMA_POINTS_CONFIG);
        }

        let finalLb = lbData;
        if (can('students') && lbData.length === 0 && init.groups.some((g) => g.status === 'active')) {
          finalLb = await syncAllGroupLeaderboards({
            groups: init.groups,
            students: stuList,
            achievementsList: achData,
            pointRewards: rewData,
          });
        }
        setGroupLeaderboard(finalLb);

        void Promise.all([
          saveIdbSnapshot('settings', init.settings),
          saveIdbSnapshot('groups', init.groups),
          canLoadStudents ? saveIdbSnapshot('students', stuList) : Promise.resolve(),
          can('attendance') ? saveIdbSnapshot('scheduleSlots', schList) : Promise.resolve(),
          can('attendance') ? saveIdbSnapshot('attendanceRecords', attList) : Promise.resolve(),
          can('attendance') ? saveIdbSnapshot('evaluations', evalList) : Promise.resolve(),
          can('payments') ? saveIdbSnapshot('payments', payList) : Promise.resolve(),
          can('payments') ? saveIdbSnapshot('expenses', expList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('libraryItems', finalLibList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('questionBank', qbList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('exams', exList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('examTemplates', tplList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('examAttempts', attmpList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('remedialAssignments', remList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('homeworkSubmissions', hwList) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('joinRequests', jrList) : Promise.resolve(),
          can('announcements') || can('attendance') ? saveIdbSnapshot('announcements', annList) : Promise.resolve(),
          can('settings') ? saveIdbSnapshot('auditLogs', logList) : Promise.resolve(),
          can('settings') ? saveIdbSnapshot('teachers', asstList) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('studentAchievements', achData) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('pointRewards', rewData) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('groupLeaderboard', finalLb) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('rewardStoreItems', storeList) : Promise.resolve(),
          can('students') ? saveIdbSnapshot('rewardRedemptions', rdmList) : Promise.resolve(),
          can('attendance') ? saveIdbSnapshot('makeupRequests', mkpList) : Promise.resolve(),
          can('payments') ? saveIdbSnapshot('booklets', bkList) : Promise.resolve(),
          can('payments') ? saveIdbSnapshot('bookletDistributions', bkdList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('studentQuestions', sqList) : Promise.resolve(),
          can('exams') ? saveIdbSnapshot('liveQuizSessions', lqList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaDepartments', dipDeptList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaSources', dipSrcList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaExams', dipExmList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaAttempts', dipAttList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaMistakes', dipMisList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaMembers', dipMemList) : Promise.resolve(),
          isVerifiedOwner ? saveIdbSnapshot('diplomaInvites', dipInvList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaTasks', dipTaskList) : Promise.resolve(),
          canAccessDiploma ? saveIdbSnapshot('diplomaNotices', dipNoticeList) : Promise.resolve(),
          can('settings') ? saveIdbSnapshot('platformInvites', platInvList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('videoLessons', vidList) : Promise.resolve(),
          can('exams') || can('students') ? saveIdbSnapshot('videoProgress', vpList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('smartWhiteboards', wbList) : Promise.resolve(),
          can('payments') ? saveIdbSnapshot('paymentTransferRequests', ptrList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('curriculumEntries', finalCurList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('curriculumSyncRuns', curRunList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('curriculumNotebooks', nbList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('generatedProducts', prodList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('productionJobs', jobList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('classificationPreferences', prefList) : Promise.resolve(),
          can('library') || can('exams') ? saveIdbSnapshot('designCatalog', mergedCatalog) : Promise.resolve(),
          can('library') || can('exams') || canAccessDiploma
            ? saveIdbSnapshot('publishedPosters', pubPosterList as unknown as Record<string, unknown>[])
            : Promise.resolve(),
          can('attendance')
            ? saveIdbSnapshot('hallBookings', hallBkList as unknown as Record<string, unknown>[])
            : Promise.resolve(),
          can('attendance')
            ? saveIdbSnapshot('hallSeatCounts', hallSeatList as unknown as Record<string, unknown>[])
            : Promise.resolve(),
        ]);
        setLastSyncTimestamp();
      } catch (err) {
        console.error('Load teacher data error:', err);
        const restored = await hydrateFromLocalIdb(canLoadStudents, can, isVerifiedOwner);
        if (restored) {
          notify('info', 'تعذر الوصول إلى السحابة — تم تحميل آخر نسخة محفوظة محلياً (IndexedDB).');
        } else {
          notify('error', 'حدث خطأ أثناء تحميل بيانات المنصة.');
        }
      } finally {
        setLoadingData(false);
      }
    },
    [notify, assistantPermissions, hydrateFromLocalIdb]
  );

  // Isolated loader strictly for Educational Diploma study partners / dept admins (zero center data queried)
  const loadDiplomaMemberData = useCallback(
    async (uid: string, memberProfileOverride?: DiplomaMember | null) => {
      setLoadingData(true);
      try {
        const activeProfile = memberProfileOverride ?? diplomaMemberProfile;
        const isAnyAdminRole = Boolean(
          activeProfile?.role && activeProfile.role !== 'member'
        );
        const isFullDirector = Boolean(
          isAnyAdminRole &&
          activeProfile?.adminAccessMode === 'full_diploma_director' &&
          activeProfile?.active !== false
        );
        const memberDeptId = isFullDirector ? '' : (activeProfile?.departmentId || '').trim();

        if (!navigator.onLine) {
          const [cDept, cSrc, cExm, cMem, cInv, cAtt, cMis, cTsk, cNtc] = await Promise.all([
            loadIdbSnapshot<DiplomaDepartment[]>('diplomaDepartments'),
            loadIdbSnapshot<DiplomaSource[]>('diplomaSources'),
            loadIdbSnapshot<DiplomaExam[]>('diplomaExams'),
            loadIdbSnapshot<DiplomaMember[]>('diplomaMembers'),
            isFullDirector ? loadIdbSnapshot<DiplomaInvite[]>('diplomaInvites') : Promise.resolve(null),
            loadIdbSnapshot<DiplomaAttempt[]>('diplomaAttempts'),
            loadIdbSnapshot<DiplomaMistake[]>('diplomaMistakes'),
            loadIdbSnapshot<DiplomaTask[]>('diplomaTasks'),
            loadIdbSnapshot<DiplomaNotice[]>('diplomaNotices'),
          ]);
          if (cDept) setDiplomaDepartments(cDept.data);
          if (cSrc) {
            setDiplomaSources(
              memberDeptId ? cSrc.data.filter((s) => s.departmentId === memberDeptId) : cSrc.data
            );
          }
          if (cExm) {
            setDiplomaExams(
              memberDeptId ? cExm.data.filter((e) => e.departmentId === memberDeptId) : cExm.data
            );
          }
          if (cMem) {
            setDiplomaMembers(
              memberDeptId ? cMem.data.filter((m) => m.departmentId === memberDeptId) : cMem.data
            );
          }
          if (cInv && isFullDirector) {
            setDiplomaInvites(cInv.data);
          }
          if (cAtt) setDiplomaAttempts(cAtt.data.filter((a) => a.ownerUid === uid));
          if (cMis) setDiplomaMistakes(cMis.data.filter((m) => m.ownerUid === uid));
          if (cTsk) {
            setDiplomaTasks(
              memberDeptId ? cTsk.data.filter((t) => t.departmentId === memberDeptId) : cTsk.data
            );
          }
          if (cNtc) {
            setDiplomaNotices(
              memberDeptId ? cNtc.data.filter((n) => n.departmentId === memberDeptId) : cNtc.data
            );
          }
          return;
        }

        const emptySnap = { docs: [] as Array<{ data: () => unknown }> };
        const listDip = async (colName: string, q?: ReturnType<typeof query>) => {
          try {
            return await getDocs(q || collection(db, colName));
          } catch (error) {
            handleFirestoreError(error, OperationType.LIST, colName);
            return emptySnap;
          }
        };

        const deptScopeQuery = (colName: string) =>
          memberDeptId && activeProfile?.role !== 'track_admin'
            ? query(collection(db, colName), where('departmentId', '==', memberDeptId))
            : undefined;

        const [
          trkSnap,
          cohSnap,
          deptSnap,
          crsSnap,
          untSnap,
          lsnSnap,
          qBankSnap,
          srcSnap,
          exmSnap,
          memSnap,
          invSnap,
          attSnap,
          misSnap,
          tskSnap,
          ntcSnap,
          dsgSnap,
          dntfSnap,
          djrSnap,
          drepSnap,
          loadedSettings,
          loadedProgress,
          loadedQna,
          loadedPlans,
          loadedDeptAttempts,
          loadedLogs,
          loadedPersonalLib,
          dcmpSnap,
          dptlSnap,
          drwdSnap,
          dredSnap,
          dblkSnap,
          loadedPointsCfg,
          dipVidSnap,
          dipVpSnap,
          dipWbSnap,
        ] = await Promise.all([
          listDip('diplomaTracks'),
          listDip('diplomaCohorts'),
          listDip('diplomaDepartments'),
          listDip('diplomaCourses'),
          listDip('diplomaUnits'),
          listDip('diplomaLessons'),
          listDip('diplomaQuestionBank'),
          listDip('diplomaSources'),
          listDip('diplomaExams'),
          listDip('diplomaMembers', deptScopeQuery('diplomaMembers')),
          isFullDirector ? listDip('diplomaInvites') : Promise.resolve(emptySnap),
          listDip('diplomaAttempts', query(collection(db, 'diplomaAttempts'), where('ownerUid', '==', uid))),
          listDip('diplomaMistakes', query(collection(db, 'diplomaMistakes'), where('ownerUid', '==', uid))),
          listDip('diplomaTasks'),
          listDip('diplomaNotices'),
          listDip('diplomaStudyGroups'),
          listDip('diplomaNotifications'),
          isAnyAdminRole ? listDip('diplomaJoinRequests') : Promise.resolve(emptySnap),
          isAnyAdminRole ? listDip('diplomaContentReports') : Promise.resolve(emptySnap),
          fetchPublicPlatformSettings(),
          fetchDiplomaStudyProgress(uid).catch(() => null),
          fetchDiplomaQnaQuestions(memberDeptId || undefined).catch(() => []),
          fetchDiplomaLessonPlans(uid, memberDeptId || undefined, isFullDirector).catch(() => []),
          isFullDirector || (isAnyAdminRole && memberDeptId)
            ? fetchDepartmentDiplomaAttempts(isFullDirector ? undefined : memberDeptId).catch(() => [])
            : Promise.resolve([]),
          isFullDirector || (isAnyAdminRole && memberDeptId)
            ? fetchDiplomaActivityLogs(isFullDirector ? undefined : memberDeptId).catch(() => [])
            : Promise.resolve([]),
          fetchPersonalLibraryItems(uid).catch(() => []),
          listDip('diplomaCompetitions'),
          listDip(
            'diplomaPointLogs',
            isAnyAdminRole ? undefined : query(collection(db, 'diplomaPointLogs'), where('targetUid', '==', uid))
          ),
          listDip('diplomaRewardItems'),
          listDip(
            'diplomaRewardRedemptions',
            isAnyAdminRole ? undefined : query(collection(db, 'diplomaRewardRedemptions'), where('uid', '==', uid))
          ),
          listDip('diplomaCustomBlocks'),
          fetchDiplomaPointsConfig(),
          listDip('videoLessons'),
          listDip('videoProgress', query(collection(db, 'videoProgress'), where('uid', '==', uid))),
          listDip('smartWhiteboards'),
        ]);

        const dipTrackList = trkSnap.docs
          .map((d) => d.data() as DiplomaTrack)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipCohortList = cohSnap.docs
          .map((d) => d.data() as DiplomaCohort)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipDeptList = deptSnap.docs
          .map((d) => d.data() as DiplomaDepartment)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipCourseList = crsSnap.docs
          .map((d) => d.data() as DiplomaCourse)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipUnitList = untSnap.docs
          .map((d) => d.data() as DiplomaUnit)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipLessonList = lsnSnap.docs
          .map((d) => d.data() as DiplomaLesson)
          .sort((a, b) => (a.sortOrder ?? 0) - (b.sortOrder ?? 0));
        const dipQBankList = qBankSnap.docs
          .map((d) => d.data() as DiplomaBankQuestion)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipSrcList = srcSnap.docs
          .map((d) => d.data() as DiplomaSource)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipExmList = exmSnap.docs
          .map((d) => d.data() as DiplomaExam)
          .filter((e) => !e.isPrivate || e.createdByUid === uid)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipMemList = memSnap.docs
          .map((d) => d.data() as DiplomaMember)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipInvList = invSnap.docs
          .map((d) => d.data() as DiplomaInvite)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipAttList = attSnap.docs
          .map((d) => d.data() as DiplomaAttempt)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipMisList = misSnap.docs
          .map((d) => d.data() as DiplomaMistake)
          .sort((a, b) => b.lastWrongAt.localeCompare(a.lastWrongAt));
        const dipTaskList = tskSnap.docs
          .map((d) => d.data() as DiplomaTask)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipNoticeList = ntcSnap.docs
          .map((d) => d.data() as DiplomaNotice)
          .sort((a, b) => Number(b.pinned) - Number(a.pinned) || b.createdAt.localeCompare(a.createdAt));
        const dipStudyGroupList = dsgSnap.docs
          .map((d) => d.data() as DiplomaStudyGroup)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const dipNotifList = dntfSnap.docs
          .map((d) => d.data() as DiplomaNotification)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        const dipJoinReqList = djrSnap.docs
          .map((d) => d.data() as DiplomaJoinRequest)
          .sort((a, b) => b.updatedAt.localeCompare(a.updatedAt));
        const dipReportList = drepSnap.docs
          .map((d) => d.data() as DiplomaContentReport)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));

        let dipSubList: DiplomaTaskSubmission[] = [];
        if (dipTaskList.length > 0) {
          try {
            if (isAnyAdminRole) {
              const subArrays = await Promise.all(
                dipTaskList.slice(0, 30).map((t) => fetchTaskSubmissionsForTask(t.id).catch(() => []))
              );
              dipSubList = subArrays.flat();
            } else {
              const ownDocs = await Promise.all(
                dipTaskList.slice(0, 30).map(async (t) => {
                  try {
                    const snap = await getDoc(doc(db, 'diplomaTasks', t.id, 'submissions', uid));
                    return snap.exists() ? (snap.data() as DiplomaTaskSubmission) : null;
                  } catch {
                    return null;
                  }
                })
              );
              dipSubList = ownDocs.filter((x): x is DiplomaTaskSubmission => Boolean(x));
            }
          } catch {
            dipSubList = [];
          }
        }

        setSettings(loadedSettings);
        setDiplomaTracks(dipTrackList);
        setDiplomaCohorts(dipCohortList);
        setDiplomaDepartments(dipDeptList);
        setDiplomaCourses(dipCourseList);
        setDiplomaUnits(dipUnitList);
        setDiplomaLessons(dipLessonList);
        setDiplomaQuestionBank(dipQBankList);
        setDiplomaSources(dipSrcList);
        setDiplomaExams(dipExmList);
        setDiplomaMembers(dipMemList);
        if (isFullDirector) {
          setDiplomaInvites(dipInvList);
        } else {
          setDiplomaInvites([]);
        }
        setDiplomaAttempts(dipAttList);
        setDiplomaDeptAttempts(loadedDeptAttempts);
        setDiplomaMistakes(dipMisList);
        setDiplomaTasks(dipTaskList);
        setDiplomaTaskSubmissions(dipSubList);
        setDiplomaNotices(dipNoticeList);
        setDiplomaStudyGroups(dipStudyGroupList);
        setDiplomaNotifications(dipNotifList);
        setDiplomaJoinRequests(dipJoinReqList);
        setDiplomaContentReports(dipReportList);
        setDiplomaPersonalLibrary(loadedPersonalLib);
        setDiplomaStudyProgress(loadedProgress);
        setDiplomaQnaQuestions(loadedQna);
        setDiplomaLessonPlans(loadedPlans);
        setDiplomaActivityLogs(loadedLogs);
        setDiplomaCompetitions(
          dcmpSnap.docs
            .map((d) => d.data() as DiplomaCompetition)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setDiplomaPointLogs(
          dptlSnap.docs
            .map((d) => d.data() as DiplomaPointLog)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setDiplomaRewardItems(
          drwdSnap.docs
            .map((d) => d.data() as DiplomaRewardItem)
            .sort((a, b) => a.pointsCost - b.pointsCost)
        );
        setDiplomaRewardRedemptions(
          dredSnap.docs
            .map((d) => d.data() as DiplomaRewardRedemption)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setDiplomaCustomBlocks(
          dblkSnap.docs
            .map((d) => d.data() as DiplomaCustomBlock)
            .sort((a, b) => Number(Boolean(b.pinned)) - Number(Boolean(a.pinned)) || b.createdAt.localeCompare(a.createdAt))
        );
        setDiplomaPointsConfig(loadedPointsCfg);
        setVideoLessons(
          dipVidSnap.docs
            .map((d) => d.data() as VideoLesson)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
        setVideoProgress(dipVpSnap.docs.map((d) => d.data() as VideoWatchProgress));
        setWhiteboards(
          dipWbSnap.docs
            .map((d) => d.data() as SmartWhiteboard)
            .sort((a, b) => Number(b.isLive) - Number(a.isLive) || b.updatedAt.localeCompare(a.updatedAt))
        );

        void Promise.all([
          saveIdbSnapshot('diplomaDepartments', dipDeptList),
          saveIdbSnapshot('diplomaSources', dipSrcList),
          saveIdbSnapshot('diplomaExams', dipExmList),
          saveIdbSnapshot('diplomaMembers', dipMemList),
          ...(isFullDirector ? [saveIdbSnapshot('diplomaInvites', dipInvList)] : []),
          saveIdbSnapshot('diplomaAttempts', dipAttList),
          saveIdbSnapshot('diplomaMistakes', dipMisList),
          saveIdbSnapshot('diplomaTasks', dipTaskList),
          saveIdbSnapshot('diplomaNotices', dipNoticeList),
        ]);
      } catch (err) {
        console.error('Load diploma member data error:', err);
        notify('error', 'حدث خطأ أثناء تحميل بيانات ركن الدبلومة التربوية.');
      } finally {
        setLoadingData(false);
      }
    },
    [notify, diplomaMemberProfile]
  );

  const verifyAndApplyInviteToken = useCallback(
    async (inviteToken: string) => {
      setShowcaseLoading(true);
      setInviteVerificationError(null);
      try {
        const res = await verifyFirestoreInviteOnOpen(inviteToken);
        if (!res.valid) {
          setInviteVerificationError(res);
          notify('error', res.message);
          return;
        }

        const targetInvite = res.invite || res.legacyPreview;
        if (!targetInvite) return;

        if (res.invite) {
          setVerifiedInviteNotice(res.invite);
        }

        // Route directly based on verified Firestore inviteType
        if (res.invite?.inviteType === 'student_register') {
          setShowcaseDismissed(true);
          setShowcaseInvite(null);
          setPreviewLoginInviteScreen(true);
          notify(
            'success',
            'تم التحقق من رابط الدعوة عبر Firestore — توجيه مباشر إلى صفحة تسجيل الطالب.'
          );
          return;
        }

        if (res.invite?.inviteType === 'diploma_join') {
          if (res.invite.diplomaInviteCode) {
            try {
              sessionStorage.setItem('mr_aboo_pending_diploma_code', res.invite.diplomaInviteCode);
            } catch {
              // ignore storage errors
            }
          }
          setShowcaseDismissed(true);
          setShowcaseInvite(null);
          setPreviewLoginInviteScreen(true);
          notify(
            'success',
            'تم التحقق من دعوة الدبلومة التربوية — سجل الدخول بحساب Google للانضمام مباشرة.'
          );
          return;
        }

        // Default / 'showcase' / legacy preview: launch full interactive platform directly
        const ds = buildShowcaseDataset(targetInvite);
        setShowcaseDismissed(false);
        setShowcaseInvite(targetInvite);
        setSettings(ds.settings);
        setGroups(ds.groups);
        setStudents(ds.students);
        setSchedule(ds.schedule);
        setAttendance(ds.attendance);
        setEvaluations(ds.evaluations);
        setPayments(ds.payments);
        setExpenses(ds.expenses);
        setLibraryItems(ds.libraryItems);
        setQuestionBank(ds.questionBank);
        setExams(ds.exams);
        setAttempts(ds.attempts);
        setRemedialAssignments(ds.remedialAssignments);
        setHomeworkSubmissions(ds.homeworkSubmissions);
        setJoinRequests(ds.joinRequests);
        setAnnouncements(ds.announcements);
        setAuditLogs(ds.auditLogs);
        setAchievementsList(ds.achievementsList);
        setPointRewards(ds.pointRewards);
        setGroupLeaderboard(ds.groupLeaderboard);
        setRewardStoreItems(ds.rewardStoreItems);
        setRewardRedemptions(ds.rewardRedemptions);
        setMakeupRequests(ds.makeupRequests);
        setBooklets(ds.booklets);
        setBookletDistributions(ds.bookletDistributions);
        setStudentQuestions(ds.studentQuestions);
        setLiveQuizSessions(ds.liveQuizSessions);
        setVideoLessons(ds.videoLessons);
        setVideoProgress(ds.videoProgress);
        setWhiteboards(ds.whiteboards);
        setPaymentTransferRequests(ds.paymentTransferRequests);
        notify(
          'info',
          'تم التحقق من رابط الدعوة وفتح جولة الاطلاع على المنصة مباشرة (بيانات الطلاب الحقيقية محمية).'
        );
      } catch {
        const offlineRes: InviteVerificationResult = {
          valid: false,
          status: 'offline_error',
          message: 'تعذر التحقق من رابط الدعوة عبر Firestore. يرجى التأكد من الاتصال والمحاولة مجدداً.',
        };
        setInviteVerificationError(offlineRes);
        notify('error', offlineRes.message);
      } finally {
        setShowcaseLoading(false);
      }
    },
    [notify]
  );

  useEffect(() => {
    const params =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const inviteToken = params?.get('invite') || params?.get('preview');
    if (inviteToken) {
      void verifyAndApplyInviteToken(inviteToken);
      return;
    }

    void fetchPublicPlatformSettings().then((loaded) => {
      setSettings(loaded);
    });
  }, [verifyAndApplyInviteToken]);

  useEffect(() => {
    const unsub = onAuthStateChanged(auth, async (user) => {
      setFirebaseUser(user);
      if (user) {
        await resolveUserRole(user);
      } else {
        setRole('unlinked');
        setUserLink(null);
        setAssistantPermissions(null);
        setDiplomaTracks([]);
        setDiplomaCohorts([]);
        setDiplomaDepartments([]);
        setDiplomaCourses([]);
        setDiplomaUnits([]);
        setDiplomaLessons([]);
        setDiplomaQuestionBank([]);
        setDiplomaSources([]);
        setDiplomaExams([]);
        setDiplomaAttempts([]);
        setDiplomaMistakes([]);
        setDiplomaMemberProfile(null);
        setDiplomaMembers([]);
        setDiplomaInvites([]);
        setDiplomaJoinRequests([]);
        setDiplomaPersonalLibrary([]);
        setDiplomaTasks([]);
        setDiplomaTaskSubmissions([]);
        setDiplomaNotices([]);
        setDiplomaDeptAttempts([]);
        setDiplomaStudyProgress(null);
        setDiplomaQnaQuestions([]);
        setDiplomaLessonPlans([]);
        setDiplomaStudyGroups([]);
        setDiplomaContentReports([]);
        setDiplomaNotifications([]);
        setDiplomaActivityLogs([]);
        setDiplomaCompetitions([]);
        setDiplomaPointLogs([]);
        setDiplomaRewardItems([]);
        setDiplomaRewardRedemptions([]);
        setDiplomaCustomBlocks([]);
        setDiplomaPointsConfig(DEFAULT_DIPLOMA_POINTS_CONFIG);
        setSidebarPrefs(DEFAULT_SIDEBAR_PREFS);
        setNavHistory([]);
        setHasUnsavedChanges(false);
      }
      setAuthReady(true);
    });
    return () => unsub();
  }, [resolveUserRole]);

  // Load per-user sidebar preferences on sign-in
  useEffect(() => {
    if (!firebaseUser || role !== 'teacher') return;
    const localKey = `mr_aboo_sidebar_prefs_${firebaseUser.uid}`;
    try {
      const localRaw = localStorage.getItem(localKey);
      if (localRaw) {
        setSidebarPrefs(mergeSidebarPrefs(JSON.parse(localRaw) as Partial<SidebarPreferences>));
      } else {
        setSidebarPrefs(DEFAULT_SIDEBAR_PREFS);
      }
    } catch {
      setSidebarPrefs(DEFAULT_SIDEBAR_PREFS);
    }

    const safeId = `sidebar_prefs_${sanitizeUidForSetting(firebaseUser.uid)}`;
    void getDoc(doc(db, 'settings', safeId))
      .then((snap) => {
        if (snap.exists()) {
          const merged = mergeSidebarPrefs(snap.data() as Partial<SidebarPreferences>);
          setSidebarPrefs(merged);
          localStorage.setItem(localKey, JSON.stringify(merged));
        }
      })
      .catch(() => {
        // Offline or not yet created
      });
  }, [firebaseUser, role]);

  const updateSidebarPrefs = useCallback(
    (updater: (prev: SidebarPreferences) => SidebarPreferences) => {
      setSidebarPrefs((prev) => {
        const next = updater(prev);
        if (firebaseUser) {
          const localKey = `mr_aboo_sidebar_prefs_${firebaseUser.uid}`;
          try {
            localStorage.setItem(localKey, JSON.stringify(next));
          } catch {
            // ignore storage errors
          }
          if (sidebarSaveTimerRef.current) {
            window.clearTimeout(sidebarSaveTimerRef.current);
          }
          const uid = firebaseUser.uid;
          sidebarSaveTimerRef.current = window.setTimeout(() => {
            const safeId = `sidebar_prefs_${sanitizeUidForSetting(uid)}`;
            void setDoc(
              doc(db, 'settings', safeId),
              { ...next, updatedAt: new Date().toISOString() },
              { merge: true }
            ).catch(() => {
              // ignore offline writes; localStorage remains source
            });
          }, 500);
        }
        return next;
      });
    },
    [firebaseUser]
  );

  const resetSidebarPrefs = useCallback(() => {
    updateSidebarPrefs(() => DEFAULT_SIDEBAR_PREFS);
    notify('info', 'تمت استعادة الإعدادات الافتراضية للقائمة الجانبية.');
  }, [updateSidebarPrefs, notify]);

  useEffect(() => {
    const searchParams =
      typeof window !== 'undefined' ? new URLSearchParams(window.location.search) : null;
    const hasActiveUrlInvite =
      Boolean(searchParams?.get('preview') || searchParams?.get('invite')) &&
      !showcaseDismissed;
    if (
      isShowcaseMode ||
      showcaseLoading ||
      hasActiveUrlInvite ||
      previewLoginInviteScreen ||
      Boolean(inviteVerificationError)
    ) {
      return;
    }
    if (firebaseUser && role === 'teacher') {
      void loadTeacherData(assistantPermissions);
    } else if (firebaseUser && role === 'diploma_member' && diplomaMemberProfile) {
      void loadDiplomaMemberData(firebaseUser.uid, diplomaMemberProfile);
    }
  }, [
    firebaseUser,
    role,
    assistantPermissions,
    diplomaMemberProfile,
    isShowcaseMode,
    showcaseLoading,
    showcaseDismissed,
    previewLoginInviteScreen,
    inviteVerificationError,
    loadTeacherData,
    loadDiplomaMemberData,
  ]);

  // Track unsaved form edits inside <main> and guard before navigation or page close
  useEffect(() => {
    const mainEl = mainRef.current;
    if (!mainEl) return;

    const handleMarkDirty = (e: Event) => {
      const target = e.target as HTMLElement | null;
      if (!target) return;
      if (target.closest('[data-ignore-dirty="true"]')) return;
      const inForm = Boolean(target.closest('form'));
      const isTextarea = target.tagName === 'TEXTAREA';
      const isMarked = target.getAttribute('data-dirty-track') === 'true';
      if (inForm || isTextarea || isMarked) {
        setHasUnsavedChanges(true);
      }
    };

    const handleFormSubmit = () => {
      setHasUnsavedChanges(false);
    };

    mainEl.addEventListener('input', handleMarkDirty, true);
    mainEl.addEventListener('change', handleMarkDirty, true);
    mainEl.addEventListener('submit', handleFormSubmit, true);
    return () => {
      mainEl.removeEventListener('input', handleMarkDirty, true);
      mainEl.removeEventListener('change', handleMarkDirty, true);
      mainEl.removeEventListener('submit', handleFormSubmit, true);
    };
  }, [activeSection, role, authReady]);

  useEffect(() => {
    const handleBeforeUnload = (e: BeforeUnloadEvent) => {
      if (hasUnsavedChanges) {
        e.preventDefault();
        e.returnValue = '';
      }
    };
    window.addEventListener('beforeunload', handleBeforeUnload);
    return () => window.removeEventListener('beforeunload', handleBeforeUnload);
  }, [hasUnsavedChanges]);

  // Client-side Hash Routing (#/section?sub=...)
  useEffect(() => {
    if (role !== 'teacher' && !isShowcaseMode) return;
    const desiredHash = buildHashRoute(activeSection, sectionSubAction);
    if (window.location.hash !== desiredHash) {
      window.history.replaceState(null, '', desiredHash);
    }
  }, [activeSection, sectionSubAction, role, isShowcaseMode]);

  useEffect(() => {
    const handleHashChange = () => {
      const parsed = parseHashRoute();
      if (parsed.section === activeSection && parsed.subAction === sectionSubAction) return;
      if (hasUnsavedChanges) {
        setPendingNavigation({ section: parsed.section, subAction: parsed.subAction });
        return;
      }
      setActiveSection(parsed.section);
      setSectionSubAction(parsed.subAction);
      setSubActionNonce((n) => n + 1);
      setMobileMenuOpen(false);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
    };
    window.addEventListener('hashchange', handleHashChange);
    return () => window.removeEventListener('hashchange', handleHashChange);
  }, [activeSection, sectionSubAction, hasUnsavedChanges]);

  const executeNavigation = useCallback(
    (section: NavSection, subAction?: string, isBack = false) => {
      const currentLabel = getActiveSidebarLabel(activeSection, sectionSubAction);
      if (!isBack && (section !== activeSection || subAction !== sectionSubAction)) {
        setNavHistory((prev) => [
          ...prev.slice(-9),
          { section: activeSection, subAction: sectionSubAction, label: currentLabel },
        ]);
      } else if (isBack) {
        setNavHistory((prev) => prev.slice(0, -1));
      }
      setTeacherRunnerStudentId(null);
      setTeacherRunnerFocusExamId(null);
      setHasUnsavedChanges(false);
      setSectionSubAction(subAction);
      setActiveSection(section);
      setSubActionNonce((n) => n + 1);
      setMobileMenuOpen(false);
      if (firebaseUser && role === 'teacher' && !isShowcaseMode) {
        saveLastVisitedRoute(firebaseUser.uid, section, subAction);
      }
      const nextHash = buildHashRoute(section, subAction);
      if (window.location.hash !== nextHash) {
        window.history.pushState(null, '', nextHash);
      }
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
    },
    [activeSection, sectionSubAction, firebaseUser, role, isShowcaseMode]
  );

  const handleOpenStudentRunner = useCallback(
    (
      student: Student,
      tab: 'dashboard' | 'exams_training' | 'library_activities' | 'achievements' = 'dashboard',
      focusExamId: string | null = null,
      returnSection: NavSection = 'students'
    ) => {
      setTeacherRunnerStudentId(student.id);
      setTeacherRunnerTab(tab);
      setTeacherRunnerFocusExamId(focusExamId);
      setTeacherRunnerReturnSection(returnSection);
      window.scrollTo({ top: 0, left: 0, behavior: 'auto' });
      document.documentElement.scrollTop = 0;
    },
    []
  );

  const handleOpenExamForStudentsRunner = useCallback(
    (examId: string) => {
      const targetExam = exams.find((ex) => ex.id === examId);
      const activePool = students.filter((s) => !s.isArchived);
      let candidate = activePool[0];
      if (targetExam && activePool.length > 0) {
        candidate =
          activePool.find((s) => {
            if (targetExam.targetStudentIds && targetExam.targetStudentIds.length > 0) {
              return targetExam.targetStudentIds.includes(s.id);
            }
            if (targetExam.targetGroupIds && targetExam.targetGroupIds.length > 0) {
              return targetExam.targetGroupIds.some((gid) => s.groupIds.includes(gid));
            }
            return s.grade === targetExam.grade;
          }) || activePool[0];
      }
      if (!candidate) {
        notify('info', 'أضف طالباً واحداً على الأقل لفتح صفحة الامتحان له من جهازك.');
        return;
      }
      handleOpenStudentRunner(candidate, 'exams_training', examId, 'exams');
    },
    [exams, students, notify, handleOpenStudentRunner]
  );

  const navigateTo = useCallback(
    (section: NavSection, subAction?: string) => {
      if (hasUnsavedChanges && (section !== activeSection || subAction !== sectionSubAction)) {
        setPendingNavigation({ section, subAction, isBack: false });
        return;
      }
      executeNavigation(section, subAction, false);
    },
    [hasUnsavedChanges, activeSection, sectionSubAction, executeNavigation]
  );

  const previousPage = navHistory.length > 0 ? navHistory[navHistory.length - 1] : null;

  const handleGoBack = useCallback(() => {
    if (!previousPage) return;
    if (hasUnsavedChanges) {
      setPendingNavigation({
        section: previousPage.section,
        subAction: previousPage.subAction,
        isBack: true,
      });
      return;
    }
    executeNavigation(previousPage.section, previousPage.subAction, true);
  }, [previousPage, hasUnsavedChanges, executeNavigation]);

  const previewAssistant = useMemo(
    () =>
      isActualOwner && previewAssistantUid
        ? assistants.find((a) => a.uid === previewAssistantUid) || null
        : null,
    [isActualOwner, previewAssistantUid, assistants]
  );

  const effectiveAssistantPermissions = previewAssistant
    ? previewAssistant.permissions
    : assistantPermissions;

  const isSectionPermitted = useCallback(
    (sectionId: NavSection): boolean => {
      if (sectionId === 'platform_guide') return true;
      const isRealOwner =
        !effectiveAssistantPermissions &&
        !isShowcaseMode &&
        Boolean(
          firebaseUser?.emailVerified &&
            (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
        );
      if (sectionId === 'source_vault' || sectionId === 'command_center') {
        return isRealOwner;
      }
      if (sectionId === 'teacher_diploma') {
        return isRealOwner || Boolean(effectiveAssistantPermissions?.includes('teacher_diploma'));
      }
      if (!effectiveAssistantPermissions) return true;
      if (sectionId === 'dashboard') return true;
      const permMap: Record<NavSection, TeacherPermission> = {
        dashboard: 'students',
        students: 'students',
        divisions: 'students',
        schedule_attendance: 'attendance',
        payments: 'payments',
        announcements: 'announcements',
        exams: 'exams',
        question_bank: 'exams',
        results: 'exams',
        ai_assistant: 'exams',
        library: 'library',
        poster_studio: 'library',
        video_studio: 'library',
        smart_whiteboard: 'library',
        settings: 'settings',
        platform_guide: 'students',
        teacher_diploma: 'teacher_diploma',
        source_vault: 'settings',
        command_center: 'settings',
        curriculum_hub: 'library',
        design_catalog: 'library',
        production_center: 'library',
      };
      return effectiveAssistantPermissions.includes(permMap[sectionId]);
    },
    [effectiveAssistantPermissions, isShowcaseMode, firebaseUser]
  );

  // Restore last visited page once per sign-in when URL hash wasn't explicitly specified
  useEffect(() => {
    if (!firebaseUser || role !== 'teacher' || isShowcaseMode) return;
    if (restoredRouteUidRef.current === firebaseUser.uid) return;
    restoredRouteUidRef.current = firebaseUser.uid;
    const rawHash = typeof window !== 'undefined' ? window.location.hash.replace(/^#\/?/, '') : '';
    if (rawHash) return;
    const saved = loadLastVisitedRoute(firebaseUser.uid);
    if (saved && VALID_SECTIONS.includes(saved.section as NavSection)) {
      const targetSec = saved.section as NavSection;
      if (isSectionPermitted(targetSec)) {
        setActiveSection(targetSec);
        setSectionSubAction(saved.subAction);
      }
    }
  }, [firebaseUser, role, isShowcaseMode, isSectionPermitted]);

  const handleOpenSmartAssistant = useCallback((initialPrompt?: string) => {
    if (initialPrompt && initialPrompt.trim()) {
      setSmartAssistantInitialPrompt(initialPrompt.trim());
    }
    setSmartAssistantOpen(true);
  }, []);

  const handlePatchLocalState = useCallback((patch: AssistantLocalStatePatch) => {
    if (patch.students) {
      setStudents(patch.students);
      void saveIdbSnapshot('students', patch.students);
    }
    if (patch.groups) {
      setGroups(patch.groups);
      void saveIdbSnapshot('groups', patch.groups);
    }
    if (patch.attendance) {
      setAttendance(patch.attendance);
      void saveIdbSnapshot('attendanceRecords', patch.attendance);
    }
    if (patch.evaluations) {
      setEvaluations(patch.evaluations);
      void saveIdbSnapshot('evaluations', patch.evaluations);
    }
    if (patch.payments) {
      setPayments(patch.payments);
      void saveIdbSnapshot('payments', patch.payments);
    }
    if (patch.exams) {
      setExams(patch.exams);
      void saveIdbSnapshot('exams', patch.exams);
    }
    if (patch.libraryItems) {
      setLibraryItems(patch.libraryItems);
      void saveIdbSnapshot('libraryItems', patch.libraryItems);
    }
    if (patch.questionBank) {
      setQuestionBank(patch.questionBank);
      void saveIdbSnapshot('questionBank', patch.questionBank);
    }
    if (patch.settings) {
      setSettings(patch.settings);
      void saveIdbSnapshot('settings', patch.settings);
    }
    if (patch.joinRequests) {
      setJoinRequests(patch.joinRequests);
      void saveIdbSnapshot('joinRequests', patch.joinRequests);
    }
    if (patch.announcements) {
      setAnnouncements(patch.announcements);
      void saveIdbSnapshot('announcements', patch.announcements);
    }
    if (patch.schedule) {
      setSchedule(patch.schedule);
      void saveIdbSnapshot('scheduleSlots', patch.schedule);
    }
  }, []);

  const handlePatchDiplomaState = useCallback(
    (patch: {
      diplomaTracks?: DiplomaTrack[];
      diplomaCohorts?: DiplomaCohort[];
      diplomaDepartments?: DiplomaDepartment[];
      diplomaCourses?: DiplomaCourse[];
      diplomaUnits?: DiplomaUnit[];
      diplomaLessons?: DiplomaLesson[];
      diplomaQuestionBank?: DiplomaBankQuestion[];
      diplomaSources?: DiplomaSource[];
      diplomaExams?: DiplomaExam[];
      diplomaAttempts?: DiplomaAttempt[];
      diplomaDeptAttempts?: DiplomaAttempt[];
      diplomaMistakes?: DiplomaMistake[];
      diplomaMembers?: DiplomaMember[];
      diplomaInvites?: DiplomaInvite[];
      diplomaJoinRequests?: DiplomaJoinRequest[];
      diplomaPersonalLibrary?: DiplomaPersonalLibraryItem[];
      diplomaTasks?: DiplomaTask[];
      diplomaTaskSubmissions?: DiplomaTaskSubmission[];
      diplomaNotices?: DiplomaNotice[];
      diplomaStudyProgress?: DiplomaStudyProgress | null;
      diplomaQnaQuestions?: DiplomaQnaQuestion[];
      diplomaLessonPlans?: DiplomaLessonPlan[];
      diplomaStudyGroups?: DiplomaStudyGroup[];
      diplomaContentReports?: DiplomaContentReport[];
      diplomaNotifications?: DiplomaNotification[];
      diplomaActivityLogs?: DiplomaActivityLog[];
      diplomaCompetitions?: DiplomaCompetition[];
      diplomaPointLogs?: DiplomaPointLog[];
      diplomaRewardItems?: DiplomaRewardItem[];
      diplomaRewardRedemptions?: DiplomaRewardRedemption[];
      diplomaCustomBlocks?: DiplomaCustomBlock[];
      diplomaPointsConfig?: DiplomaPointsConfig;
      videoLessons?: VideoLesson[];
      videoProgress?: VideoWatchProgress[];
      whiteboards?: SmartWhiteboard[];
      platformSettings?: PlatformSettings;
    }) => {
      if (patch.diplomaTracks) setDiplomaTracks(patch.diplomaTracks);
      if (patch.diplomaCohorts) setDiplomaCohorts(patch.diplomaCohorts);
      if (patch.diplomaDepartments) {
        setDiplomaDepartments(patch.diplomaDepartments);
        void saveIdbSnapshot('diplomaDepartments', patch.diplomaDepartments);
      }
      if (patch.diplomaCourses) setDiplomaCourses(patch.diplomaCourses);
      if (patch.diplomaUnits) setDiplomaUnits(patch.diplomaUnits);
      if (patch.diplomaLessons) setDiplomaLessons(patch.diplomaLessons);
      if (patch.diplomaQuestionBank) setDiplomaQuestionBank(patch.diplomaQuestionBank);
      if (patch.diplomaSources) {
        setDiplomaSources(patch.diplomaSources);
        void saveIdbSnapshot('diplomaSources', patch.diplomaSources);
      }
      if (patch.diplomaExams) {
        setDiplomaExams(patch.diplomaExams);
        void saveIdbSnapshot('diplomaExams', patch.diplomaExams);
      }
      if (patch.diplomaAttempts) {
        setDiplomaAttempts(patch.diplomaAttempts);
        void saveIdbSnapshot('diplomaAttempts', patch.diplomaAttempts);
      }
      if (patch.diplomaDeptAttempts) {
        setDiplomaDeptAttempts(patch.diplomaDeptAttempts);
      }
      if (patch.diplomaMistakes) {
        setDiplomaMistakes(patch.diplomaMistakes);
        void saveIdbSnapshot('diplomaMistakes', patch.diplomaMistakes);
      }
      if (patch.diplomaMembers) {
        setDiplomaMembers(patch.diplomaMembers);
        void saveIdbSnapshot('diplomaMembers', patch.diplomaMembers);
      }
      if (patch.diplomaInvites) {
        setDiplomaInvites(patch.diplomaInvites);
        void saveIdbSnapshot('diplomaInvites', patch.diplomaInvites);
      }
      if (patch.diplomaJoinRequests) setDiplomaJoinRequests(patch.diplomaJoinRequests);
      if (patch.diplomaPersonalLibrary) setDiplomaPersonalLibrary(patch.diplomaPersonalLibrary);
      if (patch.diplomaTasks) {
        setDiplomaTasks(patch.diplomaTasks);
        void saveIdbSnapshot('diplomaTasks', patch.diplomaTasks);
      }
      if (patch.diplomaTaskSubmissions) {
        setDiplomaTaskSubmissions(patch.diplomaTaskSubmissions);
      }
      if (patch.diplomaNotices) {
        setDiplomaNotices(patch.diplomaNotices);
        void saveIdbSnapshot('diplomaNotices', patch.diplomaNotices);
      }
      if (patch.diplomaStudyProgress !== undefined) {
        setDiplomaStudyProgress(patch.diplomaStudyProgress);
      }
      if (patch.diplomaQnaQuestions) setDiplomaQnaQuestions(patch.diplomaQnaQuestions);
      if (patch.diplomaLessonPlans) setDiplomaLessonPlans(patch.diplomaLessonPlans);
      if (patch.diplomaStudyGroups) setDiplomaStudyGroups(patch.diplomaStudyGroups);
      if (patch.diplomaContentReports) setDiplomaContentReports(patch.diplomaContentReports);
      if (patch.diplomaNotifications) setDiplomaNotifications(patch.diplomaNotifications);
      if (patch.diplomaActivityLogs) setDiplomaActivityLogs(patch.diplomaActivityLogs);
      if (patch.diplomaCompetitions) setDiplomaCompetitions(patch.diplomaCompetitions);
      if (patch.diplomaPointLogs) setDiplomaPointLogs(patch.diplomaPointLogs);
      if (patch.diplomaRewardItems) setDiplomaRewardItems(patch.diplomaRewardItems);
      if (patch.diplomaRewardRedemptions) setDiplomaRewardRedemptions(patch.diplomaRewardRedemptions);
      if (patch.diplomaCustomBlocks) setDiplomaCustomBlocks(patch.diplomaCustomBlocks);
      if (patch.diplomaPointsConfig) setDiplomaPointsConfig(patch.diplomaPointsConfig);
      if (patch.videoLessons) setVideoLessons(patch.videoLessons);
      if (patch.videoProgress) setVideoProgress(patch.videoProgress);
      if (patch.whiteboards) setWhiteboards(patch.whiteboards);
      if (patch.platformSettings) setSettings(patch.platformSettings);
    },
    []
  );

  const shellRefresh = useCallback(async () => {
    if (isShowcaseMode) return;
    if (role === 'diploma_member' && firebaseUser) {
      await loadDiplomaMemberData(firebaseUser.uid, diplomaMemberProfile);
      return;
    }
    await loadTeacherData(assistantPermissions);
  }, [isShowcaseMode, role, firebaseUser, diplomaMemberProfile, loadDiplomaMemberData, loadTeacherData, assistantPermissions]);

  useEffect(() => {
    const onShortcut = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key === '/') {
        e.preventDefault();
        setSmartAssistantOpen((prev) => !prev);
      }
    };
    window.addEventListener('keydown', onShortcut);
    return () => window.removeEventListener('keydown', onShortcut);
  }, []);

  const handleLaunchPreview = useCallback(
    (inv: PreviewInvite | PlatformInvite) => {
      setInviteVerificationError(null);
      const isPlat = 'inviteId' in inv;
      if (isPlat && inv.inviteType !== 'showcase') {
        setVerifiedInviteNotice(inv);
        setShowcaseDismissed(true);
        setShowcaseInvite(null);
        setPreviewLoginInviteScreen(true);
        if (inv.inviteType === 'diploma_join' && inv.diplomaInviteCode) {
          try {
            sessionStorage.setItem('mr_aboo_pending_diploma_code', inv.diplomaInviteCode);
          } catch {
            // ignore
          }
        }
        const u = new URL(window.location.href);
        u.searchParams.delete('preview');
        u.searchParams.set('invite', inv.inviteId);
        window.history.replaceState({}, '', u.pathname + u.search);
        notify('info', 'تم فتح معاينة وجهة رابط الدعوة تماماً كما يراها الزائر.');
        return;
      }

      const ds = buildShowcaseDataset(inv);
      setPreviewLoginInviteScreen(false);
      setShowcaseDismissed(false);
      setShowcaseInvite(inv);
      if (isPlat) setVerifiedInviteNotice(inv);
      setTeacherRunnerStudentId(null);
      setSettings(ds.settings);
      setGroups(ds.groups);
      setStudents(ds.students);
      setSchedule(ds.schedule);
      setAttendance(ds.attendance);
      setEvaluations(ds.evaluations);
      setPayments(ds.payments);
      setExpenses(ds.expenses);
      setLibraryItems(ds.libraryItems);
      setQuestionBank(ds.questionBank);
      setExams(ds.exams);
      setAttempts(ds.attempts);
      setRemedialAssignments(ds.remedialAssignments);
      setHomeworkSubmissions(ds.homeworkSubmissions);
      setJoinRequests(ds.joinRequests);
      setAnnouncements(ds.announcements);
      setAuditLogs(ds.auditLogs);
      setAchievementsList(ds.achievementsList);
      setPointRewards(ds.pointRewards);
      setGroupLeaderboard(ds.groupLeaderboard);
      setRewardStoreItems(ds.rewardStoreItems);
      setRewardRedemptions(ds.rewardRedemptions);
      setMakeupRequests(ds.makeupRequests);
      setBooklets(ds.booklets);
      setBookletDistributions(ds.bookletDistributions);
      setStudentQuestions(ds.studentQuestions);
      setLiveQuizSessions(ds.liveQuizSessions);
      setVideoLessons(ds.videoLessons);
      setVideoProgress(ds.videoProgress);
      setWhiteboards(ds.whiteboards);
      setPaymentTransferRequests(ds.paymentTransferRequests);
      setActiveSection('dashboard');
      setSectionSubAction(undefined);
      const u = new URL(window.location.href);
      if (isPlat) {
        u.searchParams.delete('preview');
        u.searchParams.set('invite', inv.inviteId);
      } else {
        u.searchParams.delete('invite');
        u.searchParams.set('preview', inv.token);
      }
      window.history.replaceState({}, '', u.pathname + u.search + '#/dashboard');
      notify('success', 'تم فتح معاينة رابط الدعوة تماماً كما يراها الزائر — جميع بيانات طلابك الحقيقية مخفية.');
    },
    [notify]
  );

  const isPublicDiplomaExamsPortalMode =
    typeof window !== 'undefined' &&
    (() => {
      const p = new URLSearchParams(window.location.search);
      const val = p.get('diploma-exams') || p.get('diploma_exams');
      return val === '1' || val === 'true' || p.get('mode') === 'diploma-exams';
    })();

  if (isPublicDiplomaExamsPortalMode) {
    return (
      <Suspense
        fallback={
          <div
            dir="rtl"
            className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#071120] text-sm font-bold text-[#0A192F] dark:text-[#D4AF37]"
          >
            جاري فتح بوابة امتحانات التربوي...
          </div>
        }
      >
        <PublicDiplomaExamsPortal />
      </Suspense>
    );
  }

  if (!authReady || showcaseLoading) {
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#071120]">
        <div className="text-center space-y-3">
          <BrandEmblem size="lg" />
          <p className="text-sm font-semibold text-slate-600 dark:text-slate-300">
            {showcaseLoading
              ? 'جاري التحقق من صلاحية رابط الدعوة عبر Firestore وتوجيهك للمنصة...'
              : 'جاري تهيئة منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜...'}
          </p>
        </div>
      </div>
    );
  }

  if (inviteVerificationError && !isShowcaseMode) {
    const activeUrlToken =
      typeof window !== 'undefined'
        ? new URLSearchParams(window.location.search).get('invite') ||
          new URLSearchParams(window.location.search).get('preview')
        : null;
    const clearInviteAndProceed = () => {
      setInviteVerificationError(null);
      setVerifiedInviteNotice(null);
      if (typeof window !== 'undefined') {
        const u = new URL(window.location.href);
        u.searchParams.delete('invite');
        u.searchParams.delete('preview');
        window.history.replaceState({}, '', u.pathname + u.search + u.hash);
      }
    };
    return (
      <div className="min-h-screen flex items-center justify-center bg-slate-50 dark:bg-[#071120] p-4">
        <div className="w-full max-w-md rounded-2xl border-2 border-amber-400/70 bg-white dark:bg-[#0D1B30] p-6 text-center space-y-4 shadow-xl">
          <BrandEmblem size="md" />
          <div className="space-y-1.5">
            <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
              تعذر فتح رابط الدعوة
            </h2>
            <p className="text-xs font-semibold text-red-600 dark:text-red-400 leading-relaxed">
              {inviteVerificationError.message}
            </p>
          </div>
          <div className="flex flex-col sm:flex-row gap-2 pt-2">
            {activeUrlToken && (
              <button
                type="button"
                onClick={() => void verifyAndApplyInviteToken(activeUrlToken)}
                className="flex-1 rounded-xl border border-[#C89B3C] text-[#0A192F] dark:text-[#D4AF37] py-2.5 px-4 text-xs font-bold"
              >
                إعادة التحقق
              </button>
            )}
            <button
              type="button"
              onClick={clearInviteAndProceed}
              className="flex-1 rounded-xl bg-[#0A192F] text-white py-2.5 px-4 text-xs font-bold"
            >
              الانتقال للصفحة الرئيسية للمنصة
            </button>
          </div>
        </div>
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </div>
    );
  }

  const gmpQuotaBanner = gmpQuotaExceeded ? (
    <div
      dir="ltr"
      className="bg-amber-50 border-b border-amber-200 text-amber-900 px-4 py-2.5 text-xs md:text-sm text-center sticky top-0 z-50 shadow-sm no-print"
    >
      <span>
        Google Maps Platform quota reached. If you are the app owner, visit{' '}
        <a
          href="https://developers.google.com/maps/ai/ai-studio?utm_campaign=gmp_mcp_codeassist_v1_aistudio#quota_exceeded_errors"
          target="_blank"
          rel="noopener noreferrer"
          className="underline font-semibold text-amber-950 hover:text-amber-800"
        >
          maps developer site
        </a>{' '}
        for instructions to update your account.
      </span>
    </div>
  ) : null;

  const globalWorkspaceModals = (
    <Suspense fallback={null}>
      {campusMapOpen && (
        <GoogleCampusMapModal
          open={campusMapOpen}
          onClose={() => setCampusMapOpen(false)}
          notify={notify}
        />
      )}
    </Suspense>
  );

  if (
    previewLoginInviteScreen ||
    (!isShowcaseMode && (!firebaseUser || role === 'unlinked'))
  ) {
    return (
      <>
        {gmpQuotaBanner}
        {previewLoginInviteScreen && firebaseUser && (
          <div className="sticky top-0 z-50 bg-[#0A192F] text-white border-b border-[#C89B3C] px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
            <span className="font-bold text-[#D4AF37]">
              معاينة وجهة رابط الدعوة كما تظهر للزائر الآن
            </span>
            <button
              type="button"
              onClick={() => {
                setPreviewLoginInviteScreen(false);
                const u = new URL(window.location.href);
                u.searchParams.delete('invite');
                u.searchParams.delete('preview');
                window.history.replaceState({}, '', u.pathname + u.search + u.hash);
              }}
              className="rounded-lg bg-[#C89B3C] text-[#0A192F] px-3 py-1 font-bold"
            >
              العودة لحسابي
            </button>
          </div>
        )}
        <LoginScreen
          mode={firebaseUser && !previewLoginInviteScreen ? 'needs_link' : 'signed_out'}
          userEmail={previewLoginInviteScreen ? '' : firebaseUser?.email || ''}
          userUid={previewLoginInviteScreen ? undefined : firebaseUser?.uid}
          userDisplayName={previewLoginInviteScreen ? '' : firebaseUser?.displayName || ''}
          emailUnverified={Boolean(
            !previewLoginInviteScreen && firebaseUser && !firebaseUser.emailVerified
          )}
          onResendVerification={async () => {
            try {
              await resendVerificationEmail();
              notify('success', 'تمت إعادة إرسال رابط التأكيد إلى بريدك الإلكتروني.');
            } catch (err) {
              notify(
                'error',
                err instanceof Error ? err.message : 'تعذر إعادة إرسال رابط التفعيل.'
              );
            }
          }}
          onReloadVerification={async () => {
            if (!firebaseUser) return;
            await firebaseUser.reload();
            const refreshed = auth.currentUser;
            if (refreshed?.emailVerified) {
              setFirebaseUser(refreshed);
              await resolveUserRole(refreshed);
              notify('success', 'تم تأكيد البريد الإلكتروني بنجاح!');
            } else {
              notify(
                'info',
                'لم يتم الضغط على رابط التأكيد في بريدك الإلكتروني بعد. افتح الرسالة في بريدك أو استخدم Google.'
              );
            }
          }}
          darkMode={darkMode}
          onToggleDark={() => setThemeMode(darkMode ? 'light' : 'dark')}
          onLinkedSuccess={() => firebaseUser && resolveUserRole(firebaseUser)}
          platformSettings={settings}
          teacherBio={settings.teacherBio}
          heroTagline={settings.heroTagline}
          stages={settings.stages}
          subjects={settings.subjects}
          verifiedInvite={verifiedInviteNotice}
          onOpenMap={() => setCampusMapOpen(true)}
          notify={notify}
        />
        {globalWorkspaceModals}
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </>
    );
  }

  // Student or Parent Portal Shell
  if (
    !isShowcaseMode &&
    firebaseUser &&
    firebaseUser.emailVerified &&
    (role === 'student' || role === 'parent') &&
    userLink
  ) {
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-[#071120] text-slate-900 dark:text-slate-100">
        {gmpQuotaBanner}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0A192F]/95 backdrop-blur-md no-print">
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <BrandEmblem size="sm" />
              <div className="min-w-0">
                <span className="block font-display font-bold text-sm sm:text-base text-[#0A192F] dark:text-[#D4AF37] truncate">
                  𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
                </span>
                <span className="inline-flex items-center gap-1 text-[10px] font-semibold text-emerald-700 dark:text-emerald-300">
                  <ShieldCheck className="w-3 h-3 shrink-0" />
                  <span>{role === 'parent' ? 'بوابة ولي الأمر · متابعة موثّقة' : 'بوابة الطالب · جلسة محمية'}</span>
                </span>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCampusMapOpen(true)}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0A192F] dark:text-[#D4AF37] hover:border-[#C89B3C]"
                aria-label="خريطة الكليات"
                title="خريطة الكليات والفروع (Google Maps)"
              >
                <MapPin className="w-4 h-4" />
              </button>
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setThemeMode(darkMode ? 'light' : 'dark')}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                aria-label="تبديل المظهر"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => logoutAccount()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:text-red-600"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 py-5 sm:py-6 overflow-x-clip">
          <Suspense
            fallback={
              <div className="p-12 text-center text-sm text-slate-500">
                جاري تحميل بوابة الطالب...
              </div>
            }
          >
            <StudentParentPortal
              userUid={firebaseUser.uid}
              userLink={userLink}
              notify={notify}
              onRefreshLink={() => resolveUserRole(firebaseUser)}
            />
          </Suspense>
        </main>

        {globalWorkspaceModals}
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </div>
    );
  }

  // Isolated Educational Diploma Partner / Admin Shell (Zero Center Data Access)
  if (!isShowcaseMode && firebaseUser && firebaseUser.emailVerified && role === 'diploma_member') {
    const partnerName =
      diplomaMemberProfile?.displayName ||
      firebaseUser.displayName ||
      firebaseUser.email?.split('@')[0] ||
      'زميل الدبلومة';
    const rawMemberRole = diplomaMemberProfile?.role || 'member';
    const isExpiredShellAdmin = isDiplomaAdminExpired(diplomaMemberProfile);
    const memberRole = isExpiredShellAdmin ? 'member' : rawMemberRole;
    const isFullDirectorShell = Boolean(
      memberRole !== 'member' &&
        diplomaMemberProfile?.adminAccessMode === 'full_diploma_director' &&
        diplomaMemberProfile?.active !== false &&
        !isExpiredShellAdmin
    );
    const assignedDeptLabel = isFullDirectorShell ? '' : diplomaMemberProfile?.departmentName || '';
    return (
      <div className="min-h-screen w-full max-w-full overflow-x-clip flex flex-col bg-slate-50 dark:bg-[#071120] text-slate-900 dark:text-slate-100">
        {gmpQuotaBanner}
        <header className="sticky top-0 z-30 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0A192F]/95 backdrop-blur-md no-print">
          <div className="max-w-7xl w-full mx-auto px-3 sm:px-6 h-14 flex items-center justify-between gap-2 sm:gap-4">
            <div className="flex items-center gap-3 min-w-0">
              <BrandEmblem size="sm" />
              <div className="min-w-0">
                <div className="flex items-center gap-1.5">
                  <GraduationCap className="w-4 h-4 text-[#C89B3C] shrink-0" />
                  <span className="font-display font-bold text-sm sm:text-base text-[#0A192F] dark:text-[#D4AF37] truncate">
                    {assignedDeptLabel ? `التربوي — ${assignedDeptLabel}` : 'الدبلومة التربوية – المجتمع التعليمي والإداري'}
                  </span>
                </div>
                <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate">
                  مرحباً {partnerName} ·{' '}
                  {isFullDirectorShell
                    ? 'مدير الدبلومة التربوية (صلاحيات كاملة داخل التربوي فقط)'
                    : memberRole !== 'member'
                    ? 'مسؤول إداري بصلاحيات محددة'
                    : 'طالب وعضو الدبلومة'}
                </p>
              </div>
            </div>
            <div className="flex items-center gap-2 shrink-0">
              <button
                type="button"
                onClick={() => setCampusMapOpen(true)}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 text-[#0A192F] dark:text-[#D4AF37] hover:border-[#C89B3C]"
                aria-label="خريطة الكليات"
                title="خريطة الكليات والفروع (Google Maps)"
              >
                <MapPin className="w-4 h-4" />
              </button>
              <PWAInstallButton compact />
              <button
                type="button"
                onClick={() => setThemeMode(darkMode ? 'light' : 'dark')}
                className="p-2 rounded-lg border border-slate-200 dark:border-slate-700"
                aria-label="تبديل المظهر"
              >
                {darkMode ? <Sun className="w-4 h-4" /> : <Moon className="w-4 h-4" />}
              </button>
              <button
                type="button"
                onClick={() => logoutAccount()}
                className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:text-red-600"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>خروج</span>
              </button>
            </div>
          </div>
        </header>

        <main className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-6 py-5 sm:py-6 overflow-x-clip">
          {loadingData && diplomaSources.length === 0 && diplomaCourses.length === 0 && diplomaTasks.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              جاري تحميل مساحة الدبلومة التربوية...
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="p-12 text-center text-sm text-slate-500">
                  جاري تحميل مساحة الدبلومة التربوية...
                </div>
              }
            >
              <TeacherDiplomaHubView
                tracks={diplomaTracks}
                cohorts={diplomaCohorts}
                departments={diplomaDepartments}
                courses={diplomaCourses}
                units={diplomaUnits}
                lessons={diplomaLessons}
                questionBank={diplomaQuestionBank}
                sources={diplomaSources}
                exams={diplomaExams}
                attempts={diplomaAttempts}
                departmentAttempts={diplomaDeptAttempts}
                mistakes={diplomaMistakes}
                members={diplomaMembers}
                invites={diplomaInvites}
                joinRequests={diplomaJoinRequests}
                personalLibrary={diplomaPersonalLibrary}
                tasks={diplomaTasks}
                taskSubmissions={diplomaTaskSubmissions}
                notices={diplomaNotices}
                studyProgress={diplomaStudyProgress}
                qnaQuestions={diplomaQnaQuestions}
                lessonPlans={diplomaLessonPlans}
                studyGroups={diplomaStudyGroups}
                contentReports={diplomaContentReports}
                notifications={diplomaNotifications}
                activityLogs={diplomaActivityLogs}
                competitions={diplomaCompetitions}
                pointLogs={diplomaPointLogs}
                rewardItems={diplomaRewardItems}
                rewardRedemptions={diplomaRewardRedemptions}
                customBlocks={diplomaCustomBlocks}
                pointsConfig={diplomaPointsConfig}
                platformSettings={settings}
                videoLessons={videoLessons}
                videoProgress={videoProgress}
                whiteboards={whiteboards}
                isOwner={false}
                memberRole={memberRole}
                memberProfile={diplomaMemberProfile}
                adminPermissions={diplomaMemberProfile?.adminPermissions}
                assignedTrackIds={diplomaMemberProfile?.assignedTrackIds}
                assignedDepartmentIds={diplomaMemberProfile?.assignedDepartmentIds}
                assignedCourseIds={diplomaMemberProfile?.assignedCourseIds}
                assignedDepartmentId={diplomaMemberProfile?.departmentId}
                assignedDepartmentName={diplomaMemberProfile?.departmentName}
                currentUserUid={firebaseUser.uid}
                currentUserName={partnerName}
                onPatchLocalState={handlePatchDiplomaState}
                onRefresh={shellRefresh}
                notify={notify}
              />
            </Suspense>
          )}
        </main>

        {globalWorkspaceModals}
        <ToastContainer
          toasts={toasts}
          onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
        />
      </div>
    );
  }

  // Full Teacher Console Shell (5 Groups & 18 Sections + Granular Assistant Permissions)
  const activeSectionLabel = getActiveSidebarLabel(activeSection, sectionSubAction);

  const sidebarBadges: SidebarBadgeCounts = {
    joinRequestsPending: isSectionPermitted('students')
      ? joinRequests.filter((j) => j.status === 'pending').length
      : 0,
    makeupPending: isSectionPermitted('schedule_attendance')
      ? makeupRequests.filter((m) => m.status === 'pending').length
      : 0,
    homeworkPending: isSectionPermitted('results')
      ? homeworkSubmissions.filter((h) => h.status === 'submitted').length
      : 0,
    studentQuestionsOpen: isSectionPermitted('question_bank')
      ? studentQuestions.filter((sq) => sq.status === 'open').length
      : 0,
    attemptsPending: isSectionPermitted('results')
      ? attempts.filter((a) => a.status === 'submitted').length
      : 0,
    redemptionsPending: isSectionPermitted('students')
      ? rewardRedemptions.filter((r) => r.status === 'pending').length
      : 0,
    absenceAlerts: isSectionPermitted('announcements')
      ? announcements.filter((a) => a.autoEventKey?.startsWith('abs2_')).length
      : 0,
    pendingSyncOps: isSectionPermitted('settings') ? pendingSyncCount : 0,
    diplomaMistakesActive: isSectionPermitted('teacher_diploma')
      ? diplomaMistakes.filter((m) => m.status === 'active_reminder').length
      : 0,
    transferRequestsPending: isSectionPermitted('payments')
      ? paymentTransferRequests.filter((t) => t.status === 'pending').length
      : 0,
  };

  const handleExitShowcaseMode = () => {
    setShowcaseDismissed(true);
    setShowcaseInvite(null);
    setVerifiedInviteNotice(null);
    setPreviewLoginInviteScreen(false);
    setTeacherRunnerStudentId(null);
    const u = new URL(window.location.href);
    u.searchParams.delete('preview');
    u.searchParams.delete('invite');
    window.history.replaceState({}, '', u.pathname + u.search + u.hash);
    if (firebaseUser && role === 'teacher') {
      void loadTeacherData(assistantPermissions);
    } else if (firebaseUser && role === 'diploma_member') {
      void loadDiplomaMemberData(firebaseUser.uid);
    }
  };

  const activeRunnerStudents = students.filter((s) => !s.isArchived);
  const runnerStudent = teacherRunnerStudentId
    ? activeRunnerStudents.find((s) => s.id === teacherRunnerStudentId) ||
      activeRunnerStudents[0] ||
      null
    : null;
  const filteredRunnerStudents = activeRunnerStudents.filter((s) => {
    if (teacherRunnerGroupFilter && !s.groupIds.includes(teacherRunnerGroupFilter)) return false;
    if (teacherRunnerSearch.trim()) {
      const q = teacherRunnerSearch.trim().toLowerCase();
      if (!s.fullName.toLowerCase().includes(q) && !(s.studentCode || '').toLowerCase().includes(q)) {
        return false;
      }
    }
    return true;
  });

  const handleManualSync = async () => {
    if (isShowcaseMode) {
      notify('info', 'وضع الاطلاع التجريبي — جميع بيانات العرض جاهزة على جهازك.');
      return;
    }
    const res = await flushPendingSyncQueue();
    if (res.processed > 0) {
      notify('success', `تمت مزامنة ${res.processed} عمليات بنجاح.`);
      await loadTeacherData(assistantPermissions);
    } else if (res.failed > 0) {
      notify('error', `تعذر مزامنة ${res.failed} عملية — تحقق من الاتصال.`);
    } else {
      await loadTeacherData(assistantPermissions);
      notify('info', 'جميع البيانات متزامنة ومحدثة بالفعل.');
    }
  };

  const shellUserName = isShowcaseMode
    ? 'زائر — جولة الاطلاع'
    : firebaseUser?.displayName || 'الأستاذ أحمد أبو';

  const handleUpdatePlatformInvites = (nextInvites: PlatformInvite[]) => {
    setPlatformInvites(nextInvites);
    void saveIdbSnapshot('platformInvites', nextInvites);
  };

  if (!isShowcaseMode && (!firebaseUser?.emailVerified || role !== 'teacher')) {
    return null;
  }

  return (
    <div className="min-h-screen w-full max-w-full overflow-x-clip flex bg-slate-50 dark:bg-[#071120] text-slate-900 dark:text-slate-100">
      {/* 02 - Main Collapsible & Customizable Sidebar */}
      <MainSidebar
        activeSection={activeSection}
        sectionSubAction={sectionSubAction}
        prefs={sidebarPrefs}
        onUpdatePrefs={updateSidebarPrefs}
        onResetPrefs={resetSidebarPrefs}
        isSectionPermitted={isSectionPermitted}
        onNavigate={navigateTo}
        previousPage={previousPage}
        onGoBack={handleGoBack}
        badges={sidebarBadges}
        teacherName={settings.teacherName}
        userDisplayName={shellUserName}
        phone={settings.phones[0] || ''}
        mobileMenuOpen={mobileMenuOpen}
        onCloseMobileMenu={() => setMobileMenuOpen(false)}
        onLogout={() => (isShowcaseMode ? handleExitShowcaseMode() : logoutAccount())}
      />

      {/* Main Content Area */}
      <div
        className={`flex-1 flex flex-col min-w-0 max-w-full overflow-x-clip pb-20 lg:pb-6 transition-all duration-200 ${
          sidebarPrefs.collapsed ? 'lg:pr-[76px]' : 'lg:pr-72'
        }`}
      >
        {gmpQuotaBanner}
        {/* 01 - Unified Top Bar */}
        <TopBarHeader
          activeSectionLabel={activeSectionLabel}
          activeSection={activeSection}
          sidebarCollapsed={sidebarPrefs.collapsed}
          onToggleSidebarCollapse={() =>
            updateSidebarPrefs((p) => ({ ...p, collapsed: !p.collapsed }))
          }
          onOpenMobileMenu={() => setMobileMenuOpen(true)}
          onNavigate={navigateTo}
          isSectionPermitted={isSectionPermitted}
          previousPage={previousPage}
          onGoBack={handleGoBack}
          settings={settings}
          userDisplayName={shellUserName}
          isAssistant={Boolean(effectiveAssistantPermissions)}
          isOnline={isOnline}
          onManualSync={handleManualSync}
          onLogout={() => (isShowcaseMode ? handleExitShowcaseMode() : logoutAccount())}
          themeMode={themeMode}
          onChangeThemeMode={(m) => setThemeMode(m)}
          reduceMotion={effectiveReduceMotion}
          onToggleReduceMotion={() => {
            const next = !effectiveReduceMotion;
            setReduceMotionLocal(next);
            localStorage.setItem('mr_aboo_reduce_motion', next ? 'true' : 'false');
          }}
          students={students}
          groups={groups}
          exams={exams}
          libraryItems={libraryItems}
          attempts={attempts}
          homeworkSubmissions={homeworkSubmissions}
          joinRequests={joinRequests}
          announcements={announcements}
          makeupRequests={makeupRequests}
          studentQuestions={studentQuestions}
          rewardRedemptions={rewardRedemptions}
          paymentTransferRequests={paymentTransferRequests}
          whiteboards={whiteboards}
          questionBank={questionBank}
          payments={payments}
          expenses={expenses}
          schedule={schedule}
          booklets={booklets}
          videoLessons={videoLessons}
          diplomaCourses={diplomaCourses}
          diplomaLessons={diplomaLessons}
          diplomaExams={diplomaExams}
          diplomaJoinRequests={diplomaJoinRequests}
          diplomaSources={diplomaSources}
          diplomaTasks={diplomaTasks}
          diplomaTaskSubmissions={diplomaTaskSubmissions}
          securityAlerts={isActualOwner ? ownerSecurityAlerts : []}
          onSelectLibraryItem={(item) => setPreselectedLibraryItem(item)}
          onOpenSmartAssistant={(prompt) => handleOpenSmartAssistant(prompt)}
          onOpenMap={() => setCampusMapOpen(true)}
        />

        <main ref={mainRef} className="flex-1 max-w-7xl w-full min-w-0 mx-auto px-3 sm:px-8 py-4 sm:py-6 overflow-x-clip space-y-4">
          {previewAssistant && (
            <div className="rounded-2xl border-2 border-[#C89B3C] bg-[#0A192F] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print shadow-sm">
              <div className="flex items-center gap-2.5 text-xs">
                <Eye className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <div>
                  <p className="font-bold text-[#D4AF37]">
                    وضع المعاينة الشاملة لمساعد السنتر: {previewAssistant.displayName}
                  </p>
                  <p className="text-slate-300 text-[11px]">
                    تشاهد الآن المنصة والأقسام المصرّح بها فقط لهذا المساعد (عدد الصلاحيات: {(previewAssistant.permissions || []).length}).
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => {
                  setPreviewAssistantUid(null);
                  executeNavigation('command_center');
                }}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-1.5 text-xs font-bold shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>إنهاء المعاينة والعودة لمركز القيادة</span>
              </button>
            </div>
          )}

          {isShowcaseMode && (
            <div className="rounded-2xl border border-[#C89B3C] bg-[#0A192F] text-white px-4 py-3 flex flex-wrap items-center justify-between gap-3 no-print shadow-sm">
              <div className="flex items-center gap-2.5 text-xs">
                <Eye className="w-4 h-4 text-[#D4AF37] shrink-0" />
                <div>
                  <p className="font-bold text-[#D4AF37]">
                    وضع الاطلاع والتجربة (نسخة العرض الكاملة)
                  </p>
                  <p className="text-slate-300 text-[11px]">
                    يمكنك تصفح جميع الصفحات والأدوات وتجربة حساب الطالب والامتحان بحرية — جميع أسماء وبيانات الطلاب الحقيقيين مخفية تماماً.
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={handleExitShowcaseMode}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-1.5 text-xs font-bold shrink-0"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>{firebaseUser ? 'إنهاء المعاينة والعودة لحسابي' : 'العودة لشاشة الدخول'}</span>
              </button>
            </div>
          )}

          {runnerStudent ? (
            <div className="space-y-4">
              {/* Quick Multi-Student Switcher Bar for Teacher Phone */}
              <div className="rounded-2xl border border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm no-print">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <p className="text-[11px] font-bold text-[#C89B3C]">
                      تشغيل صفحات الطلاب والامتحانات من هاتفك — تنقل فوري بلمسة واحدة
                    </p>
                    <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                      الطالب المفتوح الآن: {runnerStudent.fullName}{' '}
                      <span className="text-xs font-normal text-slate-500">
                        ({runnerStudent.grade})
                      </span>
                    </h3>
                  </div>
                  <div className="flex flex-wrap items-center gap-1.5 text-xs">
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherRunnerStudentId(null);
                        setTeacherRunnerFocusExamId(null);
                        executeNavigation('students');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
                    >
                      <ArrowRight className="w-3.5 h-3.5" />
                      <span>صفحة الطلاب</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherRunnerStudentId(null);
                        setTeacherRunnerFocusExamId(null);
                        executeNavigation('exams', 'exams');
                      }}
                      className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold"
                    >
                      <FileSpreadsheet className="w-3.5 h-3.5" />
                      <span>صفحة الامتحانات</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setTeacherRunnerStudentId(null);
                        setTeacherRunnerFocusExamId(null);
                        if (teacherRunnerReturnSection !== activeSection) {
                          executeNavigation(teacherRunnerReturnSection);
                        }
                      }}
                      className="inline-flex items-center gap-1 rounded-xl bg-slate-100 dark:bg-slate-800 px-2.5 py-1.5 font-semibold text-red-600"
                    >
                      <X className="w-3.5 h-3.5" />
                      <span>إغلاق</span>
                    </button>
                  </div>
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                  <div className="relative">
                    <Search className="w-3.5 h-3.5 text-slate-400 absolute right-3 top-2.5" />
                    <input
                      type="text"
                      value={teacherRunnerSearch}
                      onChange={(e) => setTeacherRunnerSearch(e.target.value)}
                      placeholder="بحث سريع عن طالب للتبديل إليه..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-3 py-1.5 text-xs"
                    />
                  </div>
                  <select
                    value={teacherRunnerGroupFilter}
                    onChange={(e) => setTeacherRunnerGroupFilter(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-xs"
                  >
                    <option value="">كل المجموعات ({activeRunnerStudents.length} طالب)</option>
                    {groups.map((g) => (
                      <option key={g.id} value={g.id}>
                        {g.name}
                      </option>
                    ))}
                  </select>
                </div>

                <div className="flex items-center gap-1.5 overflow-x-auto pb-1">
                  {filteredRunnerStudents.map((st) => {
                    const isCurrent = st.id === runnerStudent.id;
                    return (
                      <button
                        key={st.id}
                        type="button"
                        onClick={() => setTeacherRunnerStudentId(st.id)}
                        className={`px-3 py-1.5 rounded-xl text-xs font-bold whitespace-nowrap border transition-colors shrink-0 ${
                          isCurrent
                            ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F]'
                            : 'border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 text-slate-700 dark:text-slate-300 hover:border-[#C89B3C]'
                        }`}
                      >
                        {st.fullName}
                      </button>
                    );
                  })}
                </div>
              </div>

              <Suspense
                fallback={
                  <div className="p-12 text-center text-sm text-slate-500">
                    جاري فتح بوابة الطالب...
                  </div>
                }
              >
                <StudentParentPortal
                  isTeacherRunner
                  userUid={firebaseUser?.uid || 'showcase_guest'}
                  userLink={{
                    uid: firebaseUser?.uid || 'showcase_guest',
                    role: 'student',
                    studentId: runnerStudent.id,
                    studentIds: [runnerStudent.id],
                    parentPhone: runnerStudent.parentPhone,
                    inviteHash: 'teacher_runner',
                    createdAt: '',
                  }}
                  initialTab={teacherRunnerTab}
                  focusExamId={teacherRunnerFocusExamId}
                  teacherFallbackStudent={runnerStudent}
                  demoShowcaseData={isShowcaseMode ? showcaseDataset : null}
                  onExitTeacherRunner={() => {
                    setTeacherRunnerStudentId(null);
                    setTeacherRunnerFocusExamId(null);
                  }}
                  notify={notify}
                  onRefreshLink={shellRefresh}
                />
              </Suspense>
            </div>
          ) : !isSectionPermitted(activeSection) ? (
            <div
              data-testid="access-denied-guard"
              className="rounded-2xl border border-red-200 dark:border-red-900/50 bg-white dark:bg-[#0D1B30] p-10 text-center space-y-4 max-w-xl mx-auto my-8"
            >
              <ShieldAlert className="w-12 h-12 text-red-600 mx-auto" />
              <h2 className="text-lg font-display font-bold text-slate-900 dark:text-white">
                غير مصرح لك بالوصول إلى هذا القسم
              </h2>
              <p className="text-xs text-slate-500 dark:text-slate-400 leading-relaxed">
                لا تتوفر صلاحية الوصول إلى هذه الصفحة ضمن حساب المساعد الإداري الخاص بك. يرجى العودة إلى لوحة التحكم أو مراجعة المعلم الرئيسي لتعديل الصلاحيات.
              </p>
              <button
                type="button"
                onClick={() => executeNavigation('dashboard')}
                className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-5 py-2.5 text-sm font-semibold"
              >
                <span>العودة إلى لوحة التحكم</span>
              </button>
            </div>
          ) : loadingData && students.length === 0 && groups.length === 0 ? (
            <div className="p-12 text-center text-sm text-slate-500">
              جاري مزامنة بيانات المنصة...
            </div>
          ) : (
            <Suspense
              fallback={
                <div className="p-12 text-center text-sm text-slate-500">
                  جاري تحميل القسم...
                </div>
              }
            >
              <div key={activeSection} className="w-full min-w-0 max-w-full">
                {pinLocked && !isShowcaseMode && hasDashboardPin() && (
                  <DashboardPinLock
                    teacherName={settings?.teacherName || shellUserName}
                    onUnlock={() => setPinLocked(false)}
                  />
                )}
                {activeSection === 'dashboard' && (
                  <DashboardView
                    students={students}
                    groups={groups}
                    attendance={attendance}
                    evaluations={evaluations}
                    payments={payments}
                    expenses={expenses}
                    schedule={schedule}
                    exams={exams}
                    attempts={attempts}
                    remedialAssignments={remedialAssignments}
                    announcements={announcements}
                    auditLogs={auditLogs}
                    homeworkSubmissions={homeworkSubmissions}
                    joinRequests={joinRequests}
                    groupLeaderboard={groupLeaderboard}
                    achievementsList={achievementsList}
                    pointRewards={pointRewards}
                    libraryItems={libraryItems}
                    questionBank={questionBank}
                    makeupRequests={makeupRequests}
                    studentQuestions={studentQuestions}
                    liveQuizSessions={liveQuizSessions}
                    settings={settings}
                    userDisplayName={shellUserName}
                    userUid={firebaseUser?.uid || 'showcase_guest'}
                    isOnline={isOnline}
                    isOwner={
                      !assistantPermissions &&
                      !isShowcaseMode &&
                      Boolean(
                        firebaseUser?.emailVerified &&
                          (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                      )
                    }
                    readOnlyDemo={isShowcaseMode}
                    onManualSync={handleManualSync}
                    onRefresh={shellRefresh}
                    onPatchLocalState={handlePatchLocalState}
                    notify={notify}
                    isSectionPermitted={isSectionPermitted}
                    onNavigate={navigateTo}
                    onOpenSmartAssistant={handleOpenSmartAssistant}
                    onLaunchPreview={handleLaunchPreview}
                    platformInvites={platformInvites}
                    onUpdatePlatformInvites={handleUpdatePlatformInvites}
                    diplomaActiveMistakesCount={
                      isSectionPermitted('teacher_diploma')
                        ? diplomaMistakes.filter((m) => m.status === 'active_reminder').length
                        : 0
                    }
                  />
                )}
                {activeSection === 'students' && isSectionPermitted('students') && (
                  <StudentsGroupsView
                    students={students}
                    groups={groups}
                    attendance={attendance}
                    evaluations={evaluations}
                    payments={payments}
                    attempts={attempts}
                    joinRequests={joinRequests}
                    achievementsList={achievementsList}
                    pointRewards={pointRewards}
                    groupLeaderboard={groupLeaderboard}
                    rewardStoreItems={rewardStoreItems}
                    rewardRedemptions={rewardRedemptions}
                    subjects={settings.subjects}
                    settings={settings}
                    diplomaTracks={diplomaTracks}
                    diplomaCohorts={diplomaCohorts}
                    diplomaDepartments={diplomaDepartments}
                    diplomaMembers={diplomaMembers}
                    assistants={assistants}
                    videoLessons={videoLessons}
                    videoProgress={videoProgress}
                    homeworkSubmissions={homeworkSubmissions}
                    isOwner={
                      !assistantPermissions &&
                      !isShowcaseMode &&
                      Boolean(
                        firebaseUser?.emailVerified &&
                          (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                      )
                    }
                    initialAddStudent={sectionSubAction === 'add'}
                  initialTab={
                    sectionSubAction === 'excellence'
                      ? 'excellence'
                      : sectionSubAction === 'groups' || sectionSubAction === 'add_group'
                      ? 'groups'
                      : sectionSubAction === 'join_requests'
                      ? 'join_requests'
                      : undefined
                  }
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  readOnlyDemo={isShowcaseMode}
                  onOpenStudentRunner={(stu, tab) =>
                    handleOpenStudentRunner(stu, tab || 'dashboard', null, 'students')
                  }
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'schedule_attendance' && isSectionPermitted('schedule_attendance') && (
                <ScheduleAttendanceView
                  students={students}
                  groups={groups}
                  schedule={schedule}
                  attendance={attendance}
                  evaluations={evaluations}
                  announcements={announcements}
                  makeupRequests={makeupRequests}
                  exams={exams}
                  attempts={attempts}
                  payments={payments}
                  libraryItems={libraryItems}
                  whiteboards={whiteboards}
                  publishedPosterDecks={publishedPosterDecks}
                  questionBank={questionBank}
                  settings={settings}
                  hallBookings={hallBookings}
                  hallSeatCounts={hallSeatCounts}
                  onNavigateToSection={(section, sub) => executeNavigation(section, sub)}
                  initialSubTab={
                    sectionSubAction === 'attendance' ||
                    sectionSubAction === 'makeups' ||
                    sectionSubAction === 'attendance_reports'
                      ? 'attendance'
                      : sectionSubAction === 'halls'
                      ? 'halls'
                      : sectionSubAction === 'evaluations'
                      ? 'evaluations'
                      : 'schedule'
                  }
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'payments' && isSectionPermitted('payments') && (
                <PaymentsView
                  students={students}
                  payments={payments}
                  expenses={expenses}
                  booklets={booklets}
                  bookletDistributions={bookletDistributions}
                  groups={groups}
                  paymentTransferRequests={paymentTransferRequests}
                  settings={settings}
                  currentUserUid={firebaseUser?.uid || ''}
                  currentUserName={shellUserName}
                  readOnlyDemo={isShowcaseMode}
                  initialOpenModal={sectionSubAction === 'add'}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'library' && isSectionPermitted('library') && (
                <LibraryView
                  items={libraryItems}
                  groups={groups}
                  subjects={settings.subjects}
                  customFolders={settings.customLibraryFolders}
                  settings={settings}
                  curriculumEntries={curriculumEntries}
                  curriculumNotebooks={curriculumNotebooks}
                  generatedProducts={generatedProducts}
                  classificationPreferences={classificationPreferences}
                  questionBank={questionBank}
                  exams={exams}
                  designCatalog={designCatalog}
                  publishedPosterDecks={publishedPosterDecks}
                  diplomaSources={diplomaSources}
                  diplomaDepartments={diplomaDepartments}
                  diplomaCourses={diplomaCourses}
                  isOwner={isActualOwner}
                  initialAddOpen={sectionSubAction === 'upload'}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  onPatchLibraryAndCurriculum={(patch) => {
                    if (patch.libraryItems) setLibraryItems(patch.libraryItems);
                    if (patch.curriculumEntries) setCurriculumEntries(patch.curriculumEntries);
                    if (patch.settings) setSettings(patch.settings);
                  }}
                  onNavigateToSection={(sec, sub) => navigateTo(sec, sub)}
                  onOpenProductionCenter={(prefill) => {
                    setProductionCenterPrefill(prefill || null);
                    navigateTo('production_center');
                  }}
                  onOpenPosterDeckInStudio={(deck) => {
                    setPosterPrefill({
                      title: deck.title,
                      rawText: '',
                      mode: 'auto',
                      subject: deck.subject,
                      grade: deck.grade,
                      stage: deck.stage,
                      system: deck.system,
                      blueprint: deck.blueprint,
                      publishedDeckId: deck.id,
                      ...(deck.academicYear ? { academicYear: deck.academicYear } : {}),
                      ...(deck.curriculumId ? { curriculumId: deck.curriculumId } : {}),
                      ...(deck.curriculumVersionId ? { curriculumVersionId: deck.curriculumVersionId } : {}),
                      ...(deck.curriculumSourceIds ? { curriculumSourceIds: deck.curriculumSourceIds } : {}),
                      ...(deck.designTemplateId ? { designTemplateId: deck.designTemplateId } : {}),
                    });
                    navigateTo('poster_studio');
                  }}
                  onCreateExamFromItem={(item) => {
                    setPreselectedLibraryItems(null);
                    setPreselectedLibraryItem(item);
                    navigateTo('exams', 'factory');
                  }}
                  onCreateExamFromItems={(itemsList) => {
                    setPreselectedLibraryItem(null);
                    setPreselectedLibraryItems(itemsList);
                    navigateTo('exams', 'factory');
                  }}
                  onOpenItemInPosterStudio={(item) => {
                    setPosterPrefill({
                      title: item.title,
                      rawText: item.extractedText || '',
                      mode:
                        item.contentType === 'مراجعة'
                          ? 'final_revision'
                          : item.contentType === 'ملخص'
                          ? 'infographic_split'
                          : 'auto',
                      subject: item.subject,
                      grade: item.grade,
                      stage: item.stage,
                      system: item.system,
                      ...(item.academicYear ? { academicYear: item.academicYear } : {}),
                      ...(item.curriculumId ? { curriculumId: item.curriculumId } : {}),
                      ...(item.curriculumVersionId ? { curriculumVersionId: item.curriculumVersionId } : {}),
                      ...(item.curriculumSourceIds ? { curriculumSourceIds: item.curriculumSourceIds } : {}),
                      ...(item.designTemplateId ? { designTemplateId: item.designTemplateId } : {}),
                    });
                    navigateTo('poster_studio');
                  }}
                  onOpenPosterPrefillInStudio={(prefill) => {
                    setPosterPrefill(prefill);
                    navigateTo('poster_studio');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'curriculum_hub' && isSectionPermitted('curriculum_hub') && (
                <CurriculumHubView
                  curriculumEntries={curriculumEntries}
                  syncRuns={curriculumSyncRuns}
                  designCatalog={designCatalog}
                  curriculumNotebooks={curriculumNotebooks}
                  libraryItems={libraryItems}
                  settings={settings}
                  isOwner={
                    !assistantPermissions &&
                    !isShowcaseMode &&
                    Boolean(
                      firebaseUser?.emailVerified &&
                        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                    )
                  }
                  readOnlyDemo={isShowcaseMode}
                  onRefresh={shellRefresh}
                  onPatchLocalState={(patch) => {
                    if (patch.curriculumEntries) setCurriculumEntries(patch.curriculumEntries);
                    if (patch.syncRuns) setCurriculumSyncRuns(patch.syncRuns);
                    if (patch.settings) setSettings(patch.settings);
                  }}
                  onLaunchPoster={(prefill) => {
                    setPosterPrefill(prefill);
                    navigateTo('poster_studio');
                  }}
                  onOpenProductionCenter={() => navigateTo('production_center')}
                  onCreateExamFromCurriculum={(entry) => {
                    const syntheticItem: LibraryItem = {
                      id: `cur_item_${entry.id}`,
                      title: `${entry.unit} — ${entry.lesson}`,
                      stage: entry.stage,
                      grade: entry.grade,
                      system: entry.educationSystem,
                      subject: entry.subject,
                      unit: entry.unit,
                      lesson: entry.lesson,
                      contentType: 'شرح',
                      extractedText: `${entry.summary}\n\n${entry.extractedText}`,
                      academicYear: entry.academicYear,
                      curriculumId: entry.id,
                      curriculumVersionId: entry.activeVersionNumber,
                      curriculumSourceIds: (entry.sources || []).map((s) => s.id),
                      createdAt: entry.createdAt,
                    };
                    setPreselectedLibraryItems(null);
                    setPreselectedLibraryItem(syntheticItem);
                    navigateTo('exams', 'factory');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'production_center' && isSectionPermitted('production_center') && (
                <ProductionCenterView
                  settings={settings}
                  curriculumEntries={curriculumEntries}
                  libraryItems={libraryItems}
                  designCatalog={designCatalog}
                  curriculumNotebooks={curriculumNotebooks}
                  generatedProducts={generatedProducts}
                  productionJobs={productionJobs}
                  initialPrefill={productionCenterPrefill}
                  onClearPrefill={() => setProductionCenterPrefill(null)}
                  readOnlyDemo={isShowcaseMode}
                  onPatchLocalState={(patch) => {
                    if (patch.settings) {
                      setSettings(patch.settings);
                      void saveIdbSnapshot('settings', patch.settings);
                    }
                    if (patch.curriculumNotebooks) {
                      setCurriculumNotebooks(patch.curriculumNotebooks);
                      void saveIdbSnapshot(
                        'curriculumNotebooks',
                        patch.curriculumNotebooks as unknown as Record<string, unknown>[]
                      );
                    }
                    if (patch.generatedProducts) {
                      setGeneratedProducts(patch.generatedProducts);
                      void saveIdbSnapshot(
                        'generatedProducts',
                        patch.generatedProducts as unknown as Record<string, unknown>[]
                      );
                    }
                    if (patch.productionJobs) {
                      setProductionJobs(patch.productionJobs);
                      void saveIdbSnapshot(
                        'productionJobs',
                        patch.productionJobs as unknown as Record<string, unknown>[]
                      );
                    }
                  }}
                  onRefresh={shellRefresh}
                  onLaunchPoster={(prefill) => {
                    setPosterPrefill(prefill);
                    navigateTo('poster_studio');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'design_catalog' && isSectionPermitted('design_catalog') && (
                <DesignCatalogView
                  templates={designCatalog}
                  isOwner={
                    !assistantPermissions &&
                    !isShowcaseMode &&
                    Boolean(
                      firebaseUser?.emailVerified &&
                        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                    )
                  }
                  readOnlyDemo={isShowcaseMode}
                  onUpdateCatalog={(nextCat) => {
                    setDesignCatalog(nextCat);
                    void saveIdbSnapshot('designCatalog', nextCat as unknown as Record<string, unknown>[]);
                  }}
                  onRefresh={shellRefresh}
                  onLaunchPosterWithTemplate={(prefill) => {
                    setPosterPrefill(prefill);
                    navigateTo('poster_studio');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'poster_studio' && isSectionPermitted('poster_studio') && (
                <PosterStudioView
                  libraryItems={libraryItems}
                  exams={exams}
                  curriculumEntries={curriculumEntries}
                  designCatalog={designCatalog}
                  diplomaSources={diplomaSources}
                  diplomaExams={diplomaExams}
                  diplomaDepartments={diplomaDepartments}
                  diplomaCourses={diplomaCourses}
                  settings={settings}
                  prefill={posterPrefill}
                  onClearPrefill={() => setPosterPrefill(null)}
                  onRefresh={shellRefresh}
                  notify={notify}
                  initialStudioTab={sectionSubAction === 'archive' ? 'archive' : 'studio'}
                />
              )}
              {activeSection === 'exams' && isSectionPermitted('exams') && (
                <ExamBuilderView
                  libraryItems={libraryItems}
                  questionBank={questionBank}
                  exams={exams}
                  examTemplates={examTemplates}
                  groups={groups}
                  students={students}
                  settings={settings}
                  curriculumEntries={curriculumEntries}
                  designCatalog={designCatalog}
                  videoLessons={videoLessons}
                  whiteboards={whiteboards}
                  preselectedLibraryItem={preselectedLibraryItem}
                  preselectedLibraryItems={preselectedLibraryItems}
                  onClearPreselectedLibrary={() => {
                    setPreselectedLibraryItem(null);
                    setPreselectedLibraryItems(null);
                  }}
                  incomingDraft={incomingExamDraft}
                  onClearIncomingDraft={() => setIncomingExamDraft(null)}
                  initialTab={
                    sectionSubAction === 'paper_solver'
                      ? 'paper_solver'
                      : sectionSubAction === 'studio'
                      ? 'studio'
                      : sectionSubAction === 'exams' ||
                        sectionSubAction === 'published' ||
                        sectionSubAction === 'answer_keys'
                      ? 'exams'
                      : 'factory'
                  }
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  readOnlyDemo={isShowcaseMode}
                  onOpenExamForStudentsRunner={handleOpenExamForStudentsRunner}
                  onOpenExamInPosterStudio={(ex) => {
                    const formatted = ex.questions
                      .map((q, idx) => {
                        const opts = (q.options || [])
                          .map((o, oIdx) => `   ${['أ', 'ب', 'ج', 'د'][oIdx] || oIdx + 1}) ${o}`)
                          .join('\n');
                        const ans = q.correctAnswer ? `\n   الإجابة: ${q.correctAnswer}` : '';
                        return `${idx + 1}. ${q.prompt}${opts ? `\n${opts}` : ''}${ans}`;
                      })
                      .join('\n\n');
                    setPosterPrefill({
                      title: ex.title,
                      rawText: formatted,
                      mode: 'exam_sheet',
                      subject: ex.subject,
                      grade: ex.grade,
                      stage: ex.stage,
                      system: ex.system,
                      ...(ex.academicYear ? { academicYear: ex.academicYear } : {}),
                      ...(ex.curriculumId ? { curriculumId: ex.curriculumId } : {}),
                      ...(ex.curriculumVersionId ? { curriculumVersionId: ex.curriculumVersionId } : {}),
                      ...(ex.curriculumSourceIds ? { curriculumSourceIds: ex.curriculumSourceIds } : {}),
                      ...(ex.designTemplateId ? { designTemplateId: ex.designTemplateId } : {}),
                    });
                    navigateTo('poster_studio');
                  }}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'question_bank' && isSectionPermitted('question_bank') && (
                <QuestionBankView
                  questionBank={questionBank}
                  studentQuestions={studentQuestions}
                  curriculumEntries={curriculumEntries}
                  subjects={settings.subjects}
                  settings={settings}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  onSendQuestionsToExamFactory={(questions, suggestedTitle) => {
                    const matched = questionBank.find((qb) => qb.id === questions[0]?.id);
                    setIncomingExamDraft({
                      title: suggestedTitle || 'امتحان مختار من بنك الأسئلة',
                      subject: matched?.subject || 'اللغة العربية',
                      grade: matched?.grade || 'الصف الأول الإعدادي',
                      questions,
                    });
                    navigateTo('exams', 'factory');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'results' && isSectionPermitted('results') && (
                <ResultsReportsView
                  students={students}
                  groups={groups}
                  exams={exams}
                  attempts={attempts}
                  attendance={attendance}
                  payments={payments}
                  settings={settings}
                  questionBank={questionBank}
                  remedialAssignments={remedialAssignments}
                  libraryItems={libraryItems}
                  curriculumEntries={curriculumEntries}
                  homeworkSubmissions={homeworkSubmissions}
                  pointRewards={pointRewards}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'ai_assistant' && isSectionPermitted('ai_assistant') && (
                <TeacherAIAssistantView
                  libraryItems={libraryItems}
                  questionBank={questionBank}
                  exams={exams}
                  attempts={attempts}
                  students={students}
                  groups={groups}
                  achievementsList={achievementsList}
                  pointRewards={pointRewards}
                  liveQuizSessions={liveQuizSessions}
                  settings={settings}
                  curriculumEntries={curriculumEntries}
                  designCatalog={designCatalog}
                  diplomaDepartments={diplomaDepartments}
                  diplomaCourses={diplomaCourses}
                  initialTab={sectionSubAction === 'file_pipeline' ? 'file_pipeline' : undefined}
                  onOpenDraftInExamFactory={(draft) => {
                    setIncomingExamDraft(draft);
                    navigateTo('exams', 'factory');
                  }}
                  onCreateExamFromLibraryItems={(itemsList) => {
                    setPreselectedLibraryItem(null);
                    setPreselectedLibraryItems(itemsList);
                    navigateTo('exams', 'factory');
                  }}
                  onOpenPosterInStudio={(prefill) => {
                    setPosterPrefill(prefill);
                    navigateTo('poster_studio');
                  }}
                  onRefresh={shellRefresh}
                  notify={notify}
                  onOpenSmartAssistant={handleOpenSmartAssistant}
                />
              )}
              {activeSection === 'announcements' && isSectionPermitted('announcements') && (
                <AnnouncementsView
                  announcements={announcements}
                  groups={groups}
                  students={students}
                  attendance={attendance}
                  schedule={schedule}
                  payments={payments}
                  exams={exams}
                  attempts={attempts}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'divisions' && isSectionPermitted('divisions') && (
                <SmartDivisionsWorkspaceView
                  settings={settings}
                  students={students}
                  groups={groups}
                  libraryItems={libraryItems}
                  curriculumEntries={curriculumEntries}
                  publishedPosterDecks={publishedPosterDecks}
                  exams={exams}
                  attempts={attempts}
                  questionBank={questionBank}
                  attendance={attendance}
                  schedule={schedule}
                  payments={payments}
                  announcements={announcements}
                  homeworkSubmissions={homeworkSubmissions}
                  achievementsList={achievementsList}
                  groupLeaderboard={groupLeaderboard}
                  videoLessons={videoLessons}
                  whiteboards={whiteboards}
                  isOwner={
                    !assistantPermissions &&
                    !isShowcaseMode &&
                    Boolean(
                      firebaseUser?.emailVerified &&
                        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                    )
                  }
                  initialDivisionId={focusedDivisionId}
                  onNavigate={navigateTo}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'video_studio' && isSectionPermitted('video_studio') && (
                <VideoStudioView
                  videoLessons={videoLessons}
                  videoProgress={videoProgress}
                  whiteboards={whiteboards}
                  libraryItems={libraryItems}
                  exams={exams}
                  groups={groups}
                  students={students}
                  settings={settings}
                  userUid={firebaseUser?.uid || 'showcase_guest'}
                  readOnlyDemo={isShowcaseMode}
                  onRefresh={shellRefresh}
                  onOpenWhiteboard={(wbId) => {
                    setFocusedWhiteboardId(wbId);
                    navigateTo('smart_whiteboard');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'smart_whiteboard' && isSectionPermitted('smart_whiteboard') && (
                <SmartWhiteboardView
                  whiteboards={whiteboards}
                  settings={settings}
                  userUid={firebaseUser?.uid || 'showcase_guest'}
                  userName={shellUserName}
                  initialBoardId={focusedWhiteboardId}
                  readOnlyDemo={isShowcaseMode}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
              )}
              {activeSection === 'settings' && isSectionPermitted('settings') && (
                <SettingsBackupView
                  settings={settings}
                  assistants={assistants}
                  auditLogs={auditLogs}
                  diplomaDepartments={diplomaDepartments}
                  isOnline={isOnline}
                  isOwner={
                    !assistantPermissions &&
                    !isShowcaseMode &&
                    Boolean(
                      firebaseUser?.emailVerified &&
                        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                    )
                  }
                  readOnlyDemo={isShowcaseMode}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  onPatchLocalState={handlePatchLocalState}
                  onRefresh={shellRefresh}
                  onLaunchPreview={handleLaunchPreview}
                  platformInvites={platformInvites}
                  onUpdatePlatformInvites={handleUpdatePlatformInvites}
                  onOpenDivisionWorkspace={(divId) => {
                    setFocusedDivisionId(divId);
                    navigateTo('divisions');
                  }}
                  onOpenSourceVault={
                    isSectionPermitted('source_vault')
                      ? () => navigateTo('source_vault')
                      : undefined
                  }
                  onOpenProductionCenter={
                    isSectionPermitted('production_center')
                      ? () => navigateTo('production_center')
                      : undefined
                  }
                  onLockDashboard={() => {
                    setSessionPinUnlocked(false);
                    setPinLocked(true);
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'platform_guide' && (
                <PlatformUserGuideView
                  mode="center"
                  isOwner={
                    !assistantPermissions &&
                    !isShowcaseMode &&
                    Boolean(
                      firebaseUser?.emailVerified &&
                        (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                    )
                  }
                  userName={shellUserName}
                  isSectionPermitted={(s) => isSectionPermitted(s)}
                  onNavigateCenter={navigateTo}
                />
              )}
              {activeSection === 'command_center' && isSectionPermitted('command_center') && (
                <OwnerCommandCenterView
                  settings={settings}
                  students={students}
                  groups={groups}
                  payments={payments}
                  expenses={expenses}
                  attendance={attendance}
                  exams={exams}
                  attempts={attempts}
                  auditLogs={auditLogs}
                  assistants={assistants}
                  libraryItems={libraryItems}
                  announcements={announcements}
                  curriculumEntries={curriculumEntries}
                  curriculumNotebooks={curriculumNotebooks}
                  generatedProducts={generatedProducts}
                  diplomaDepartments={diplomaDepartments}
                  diplomaMembers={diplomaMembers}
                  diplomaSources={diplomaSources}
                  diplomaExams={diplomaExams}
                  diplomaAttempts={diplomaAttempts}
                  diplomaTasks={diplomaTasks}
                  diplomaJoinRequests={diplomaJoinRequests}
                  isOnline={isOnline}
                  onRefresh={shellRefresh}
                  onManualSync={handleManualSync}
                  onNavigate={navigateTo}
                  onPreviewCenterAssistant={(uid: string) => {
                    setPreviewAssistantUid(uid);
                    executeNavigation('dashboard');
                  }}
                  onPreviewDiplomaMember={(uid: string) => {
                    setPreviewDiplomaMemberUid(uid);
                    executeNavigation('teacher_diploma');
                  }}
                  notify={notify}
                />
              )}
              {activeSection === 'source_vault' && isSectionPermitted('source_vault') && (
                <SourceVaultView
                  onOpenDataBackup={() => navigateTo('settings', 'backup')}
                  notify={notify}
                />
              )}
              {activeSection === 'teacher_diploma' && isSectionPermitted('teacher_diploma') && (() => {
                const effectiveCenterOwner =
                  !effectiveAssistantPermissions &&
                  !isShowcaseMode &&
                  Boolean(
                    firebaseUser?.emailVerified &&
                      (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
                  );
                const matchedDipProfile =
                  diplomaMemberProfile ||
                  diplomaMembers.find((m) => m.uid === firebaseUser?.uid) ||
                  null;
                return (
                <TeacherDiplomaHubView
                  tracks={diplomaTracks}
                  cohorts={diplomaCohorts}
                  departments={diplomaDepartments}
                  courses={diplomaCourses}
                  units={diplomaUnits}
                  lessons={diplomaLessons}
                  questionBank={diplomaQuestionBank}
                  sources={diplomaSources}
                  exams={diplomaExams}
                  attempts={diplomaAttempts}
                  departmentAttempts={diplomaDeptAttempts}
                  mistakes={diplomaMistakes}
                  members={diplomaMembers}
                  invites={diplomaInvites}
                  joinRequests={diplomaJoinRequests}
                  personalLibrary={diplomaPersonalLibrary}
                  tasks={diplomaTasks}
                  taskSubmissions={diplomaTaskSubmissions}
                  notices={diplomaNotices}
                  studyProgress={diplomaStudyProgress}
                  qnaQuestions={diplomaQnaQuestions}
                  lessonPlans={diplomaLessonPlans}
                  studyGroups={diplomaStudyGroups}
                  contentReports={diplomaContentReports}
                  notifications={diplomaNotifications}
                  activityLogs={diplomaActivityLogs}
                  competitions={diplomaCompetitions}
                  pointLogs={diplomaPointLogs}
                  rewardItems={diplomaRewardItems}
                  rewardRedemptions={diplomaRewardRedemptions}
                  customBlocks={diplomaCustomBlocks}
                  pointsConfig={diplomaPointsConfig}
                  platformSettings={settings}
                  videoLessons={videoLessons}
                  videoProgress={videoProgress}
                  whiteboards={whiteboards}
                  isOwner={effectiveCenterOwner}
                  memberRole={effectiveCenterOwner ? 'owner' : (matchedDipProfile?.role || 'member')}
                  memberProfile={effectiveCenterOwner ? null : matchedDipProfile}
                  adminPermissions={effectiveCenterOwner ? undefined : (matchedDipProfile?.adminPermissions || [])}
                  assignedTrackIds={effectiveCenterOwner ? undefined : matchedDipProfile?.assignedTrackIds}
                  assignedDepartmentIds={effectiveCenterOwner ? undefined : matchedDipProfile?.assignedDepartmentIds}
                  assignedCourseIds={effectiveCenterOwner ? undefined : matchedDipProfile?.assignedCourseIds}
                  assignedDepartmentId={effectiveCenterOwner ? undefined : matchedDipProfile?.departmentId}
                  assignedDepartmentName={effectiveCenterOwner ? undefined : matchedDipProfile?.departmentName}
                  currentUserUid={firebaseUser?.uid || ''}
                  currentUserName={shellUserName}
                  subAction={sectionSubAction}
                  subActionNonce={subActionNonce}
                  readOnlyDemo={isShowcaseMode}
                  initialPreviewMemberId={previewDiplomaMemberUid || undefined}
                  onClearInitialPreview={() => setPreviewDiplomaMemberUid(null)}
                  onPatchLocalState={handlePatchDiplomaState}
                  onRefresh={shellRefresh}
                  notify={notify}
                />
                );
              })()}
              </div>
            </Suspense>
          )}
        </main>
      </div>

      {/* Mobile Bottom Thumb Navigation (Permission-Filtered) */}
      <nav className="lg:hidden fixed bottom-0 left-0 right-0 z-30 h-14 bg-white/95 dark:bg-[#0A192F]/95 backdrop-blur-md border-t border-slate-200 dark:border-slate-800 flex items-center justify-around no-print">
        {[
          { id: 'dashboard' as NavSection, label: 'القيادة', icon: LayoutDashboard },
          { id: 'students' as NavSection, label: 'الطلاب', icon: Users },
          { id: 'exams' as NavSection, label: 'الامتحانات', icon: FileSpreadsheet },
          { id: 'ai_assistant' as NavSection, label: 'المساعد', icon: Sparkles },
        ]
          .filter((item) => isSectionPermitted(item.id))
          .map((item) => {
            const Icon = item.icon;
            const active = activeSection === item.id;
            return (
              <button
                key={item.id}
                type="button"
                onClick={() => navigateTo(item.id)}
                className={`flex-1 flex flex-col items-center justify-center h-full gap-0.5 text-[10px] font-semibold ${
                  active ? 'text-[#C89B3C]' : 'text-slate-500 dark:text-slate-300'
                }`}
              >
                <Icon className="w-4 h-4" />
                <span>{item.label}</span>
              </button>
            );
          })}
      </nav>

      <ConfirmModal
        open={Boolean(pendingNavigation)}
        title="تغييرات غير محفوظة"
        message="يبدو أن لديك بيانات أو تعديلات قيد الكتابة لم يتم حفظها بعد. هل تريد المغادرة وتجاهل التغييرات؟"
        confirmLabel="نعم، غادر وتجاهل التغييرات"
        danger
        onCancel={() => {
          setPendingNavigation(null);
          const currentHash = buildHashRoute(activeSection, sectionSubAction);
          if (window.location.hash !== currentHash) {
            window.history.replaceState(null, '', currentHash);
          }
        }}
        onConfirm={() => {
          if (!pendingNavigation) return;
          const target = pendingNavigation;
          setPendingNavigation(null);
          executeNavigation(target.section, target.subAction, target.isBack);
        }}
      />

      <Suspense fallback={null}>
        <SmartAssistantPanel
          open={smartAssistantOpen}
          onOpenChange={setSmartAssistantOpen}
          initialPrompt={smartAssistantInitialPrompt}
          onConsumeInitialPrompt={() => setSmartAssistantInitialPrompt(null)}
          platformContext={{
            settings,
            groups,
            students,
            schedule,
            attendance,
            evaluations,
            payments,
            expenses,
            libraryItems,
            questionBank,
            exams,
            attempts,
            homeworkSubmissions,
            joinRequests,
            announcements,
            auditLogs,
            makeupRequests,
            studentQuestions,
            activeSection,
            activeSectionLabel,
            sectionSubAction,
            isOwner:
              !assistantPermissions &&
              !isShowcaseMode &&
              Boolean(
                firebaseUser?.emailVerified &&
                  (firebaseUser.email || '').toLowerCase() === OWNER_EMAIL
              ),
            isSectionPermitted: (section) => isSectionPermitted(section as NavSection),
          }}
          onPatchLocalState={handlePatchLocalState}
          onNavigate={navigateTo}
          onOpenExamDraftInFactory={(draft) => {
            setIncomingExamDraft(draft);
            navigateTo('exams', 'factory');
          }}
          onRefreshAll={shellRefresh}
          notify={notify}
        />
      </Suspense>

      {globalWorkspaceModals}
      <ToastContainer
        toasts={toasts}
        onDismiss={(id) => setToasts((p) => p.filter((t) => t.id !== id))}
      />
    </div>
  );
}
