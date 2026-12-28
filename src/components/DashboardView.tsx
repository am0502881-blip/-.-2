import React, { useEffect, useMemo, useState } from 'react';
import {
  AlertTriangle,
  ArrowDown,
  ArrowUp,
  BarChart3,
  Bell,
  BookOpen,
  Calendar,
  CheckCircle2,
  ClipboardCheck,
  Cloud,
  CloudOff,
  Copy,
  CreditCard,
  Database,
  ExternalLink,
  Eye,
  EyeOff,
  FilePlus2,
  FileSpreadsheet,
  FolderOpen,
  GitBranch,
  GraduationCap,
  GripVertical,
  HardDrive,
  HelpCircle,
  LayoutGrid,
  Link2,
  Megaphone,
  MessageCircle,
  PenTool,
  PhoneCall,
  Pin,
  Play,
  Plus,
  RefreshCw,
  RotateCcw,
  Save,
  Search,
  Send,
  Settings,
  SlidersHorizontal,
  Sparkles,
  TrendingUp,
  Trophy,
  Users,
  Wand2,
  X,
} from 'lucide-react';
import type {
  Announcement,
  AssistantActionLogEntry,
  AssistantFavoriteCommand,
  AssistantGeneratedArtifact,
  AttendanceRecord,
  AuditLog,
  DashboardAlertState,
  DashboardChartMode,
  DashboardCustomShortcut,
  DashboardDensity,
  DashboardDisplayMode,
  DashboardLayoutPreset,
  DashboardPriority,
  DashboardShortcutCategory,
  DashboardTask,
  Evaluation,
  Exam,
  ExamAttempt,
  Group,
  GroupLeaderboardEntry,
  HomeworkSubmission,
  JoinRequest,
  LibraryItem,
  LiveQuizSessionSummary,
  MakeupRequest,
  Payment,
  PlatformExpense,
  PlatformInvite,
  PlatformSettings,
  PointReward,
  PreviewInvite,
  QuestionBankItem,
  RemedialAssignment,
  ScheduleSlot,
  Student,
  StudentAchievementState,
  StudentQuestion,
} from '../types';
import { DAYS_OF_WEEK, SUBJECTS } from '../types';
import {
  deleteDashboardTask,
  getLastSyncTimestamp,
  getLastVerifiedSaveInfo,
  getPendingSyncOps,
  listIdbSnapshotInfo,
  loadAssistantActionLogs,
  loadAssistantArtifacts,
  loadAssistantFavorites,
  loadDashboardTasks,
  saveDashboardTask,
  type PendingSyncOp,
} from '../lib/offlineSync';
import {
  createOrRotatePreviewInvite,
  DEFAULT_PLATFORM_SETTINGS,
  makeId,
  saveSettings,
} from '../services/platformService';
import { copyTextSafely, formatUserError, getShareableAppOrigin } from '../lib/clipboard';
import type {
  AssistantLocalStatePatch,
  AssistantPlatformContext,
} from '../services/assistantEngine';
import { WelcomeSection } from './WelcomeSection';
import { CustomBandsManager } from './CustomBandsManager';
import { InviteManagerPanel } from './InviteManagerPanel';
import { LiveSessionModal } from './dashboard/LiveSessionModal';
import { DashboardAnalyticsPanel } from './dashboard/DashboardAnalyticsPanel';
import { SocialPostStudioModal } from './SocialPostStudioModal';
import { VisualMindMapModal } from './VisualMindMapModal';
import { CallsNeededTodayModal } from './CallsNeededTodayModal';
import { OneClickLessonHubModal } from './OneClickLessonHubModal';
import { AutoNotebookProducerModal } from './AutoNotebookProducerModal';
import {
  SmartCalendarRegion,
  StudentFollowupRegion,
  WorkspaceFilesReportsAchievementsRegion,
} from './dashboard/DashboardStudentFollowupAndTools';
import {
  DashboardNotificationModal,
  InteractiveHelpModal,
  SystemHealthModal,
} from './dashboard/DashboardSystemAndHelpModals';
import {
  AlertsAndTasksRegion,
  QuickCreateRegion,
  type ComputedAlertItem,
} from './dashboard/QuickCreateAndTasksRegions';
import { SmartEarlyWarningRadar } from './dashboard/SmartEarlyWarningRadar';

export type NavSection =
  | 'dashboard'
  | 'divisions'
  | 'students'
  | 'schedule_attendance'
  | 'payments'
  | 'library'
  | 'poster_studio'
  | 'video_studio'
  | 'smart_whiteboard'
  | 'exams'
  | 'question_bank'
  | 'results'
  | 'ai_assistant'
  | 'announcements'
  | 'settings'
  | 'platform_guide'
  | 'teacher_diploma'
  | 'source_vault'
  | 'command_center'
  | 'curriculum_hub'
  | 'design_catalog'
  | 'production_center';

export type DashboardRegionId =
  | 'welcome'
  | 'kpis'
  | 'today'
  | 'student_followup'
  | 'quick_create'
  | 'ai_hub'
  | 'alerts_tasks'
  | 'recent_work'
  | 'analytics'
  | 'smart_calendar'
  | 'favorites'
  | 'workspace_reports_achievements'
  | 'system_health';

interface RegionMeta {
  id: DashboardRegionId;
  index: string;
  title: string;
}

const DEFAULT_REGION_ORDER: DashboardRegionId[] = [
  'welcome',
  'kpis',
  'today',
  'student_followup',
  'quick_create',
  'ai_hub',
  'alerts_tasks',
  'recent_work',
  'analytics',
  'smart_calendar',
  'favorites',
  'workspace_reports_achievements',
  'system_health',
];

const REGION_META: Record<DashboardRegionId, RegionMeta> = {
  welcome: { id: 'welcome', index: '03', title: 'منطقة الترحيب' },
  kpis: { id: 'kpis', index: '04', title: 'بطاقات الإحصائيات العامة' },
  today: { id: 'today', index: '05', title: 'ملخص اليوم والحصص المباشرة' },
  student_followup: { id: 'student_followup', index: '06', title: 'متابعة الطلاب السريعة' },
  quick_create: { id: 'quick_create', index: '07', title: 'مركز الإنشاء السريع' },
  ai_hub: { id: 'ai_hub', index: '08', title: 'مركز الذكاء الاصطناعي والأوامر' },
  alerts_tasks: { id: 'alerts_tasks', index: '09', title: 'التنبيهات والمهام' },
  recent_work: { id: 'recent_work', index: '10', title: 'آخر الأعمال والنشاطات' },
  analytics: { id: 'analytics', index: '11', title: 'لوحة التحليلات الديناميكية' },
  smart_calendar: { id: 'smart_calendar', index: '12', title: 'التقويم الذكي' },
  favorites: { id: 'favorites', index: '13', title: 'الاختصارات المفضلة والمقترحات' },
  workspace_reports_achievements: {
    id: 'workspace_reports_achievements',
    index: '14',
    title: 'مساحة العمل والملفات والتقارير والإنجازات',
  },
  system_health: { id: 'system_health', index: '15', title: 'حالة النظام والحفظ والمزامنة' },
};

const COMPACT_ALLOWED: Set<DashboardRegionId> = new Set([
  'welcome',
  'kpis',
  'today',
  'quick_create',
  'alerts_tasks',
  'favorites',
  'system_health',
]);

const FOCUS_ALLOWED: Set<DashboardRegionId> = new Set([
  'welcome',
  'today',
  'quick_create',
  'alerts_tasks',
]);

const ICON_MAP: Record<string, React.ComponentType<{ className?: string }>> = {
  users: Users,
  attendance: ClipboardCheck,
  payments: CreditCard,
  exams: FileSpreadsheet,
  studio: PenTool,
  qbank: Database,
  results: BarChart3,
  library: BookOpen,
  ai: Sparkles,
  trophy: Trophy,
  announcements: Megaphone,
  settings: Settings,
  calendar: Calendar,
  file: FilePlus2,
};

const DEFAULT_CUSTOM_SHORTCUTS: DashboardCustomShortcut[] = [
  {
    id: 'sc_attendance',
    label: 'تسجيل الحضور',
    desc: 'رصد حضور اليوم والواجبات',
    category: 'session',
    kind: 'section',
    targetSection: 'schedule_attendance',
    subAction: 'attendance',
    iconKey: 'attendance',
    colorHex: '#059669',
    order: 0,
  },
  {
    id: 'sc_exam_factory',
    label: 'مصنع الامتحانات',
    desc: 'توليد ونشر امتحان جديد',
    category: 'content',
    kind: 'section',
    targetSection: 'exams',
    subAction: 'factory',
    iconKey: 'exams',
    colorHex: '#C89B3C',
    order: 1,
  },
  {
    id: 'sc_students',
    label: 'الطلاب والمجموعات',
    desc: 'إدارة ملفات الطلاب والمجموعات',
    category: 'students',
    kind: 'section',
    targetSection: 'students',
    iconKey: 'users',
    colorHex: '#0A192F',
    order: 2,
  },
  {
    id: 'sc_payments',
    label: 'المدفوعات والمصروفات',
    desc: 'تحصيل الاشتراكات والمتبقي',
    category: 'reports',
    kind: 'section',
    targetSection: 'payments',
    iconKey: 'payments',
    colorHex: '#2563EB',
    order: 3,
  },
  {
    id: 'sc_library',
    label: 'المكتبة التعليمية',
    desc: 'الشروحات والمذكرات والملخصات',
    category: 'content',
    kind: 'section',
    targetSection: 'library',
    iconKey: 'library',
    colorHex: '#7C3AED',
    order: 4,
  },
  {
    id: 'sc_results',
    label: 'محلل النتائج والعلاجية',
    desc: 'تصحيح الاختبارات والخطط العلاجية',
    category: 'reports',
    kind: 'section',
    targetSection: 'results',
    iconKey: 'results',
    colorHex: '#D97706',
    order: 5,
  },
];

const BUILTIN_PRESETS: DashboardLayoutPreset[] = [
  {
    id: 'preset_daily',
    name: 'الإدارة اليومية المتكاملة',
    displayMode: 'full',
    density: 'standard',
    regionOrder: DEFAULT_REGION_ORDER,
    hiddenRegions: [],
    analyticsChartMode: 'auto',
    animationsEnabled: true,
  },
  {
    id: 'preset_session',
    name: 'التركيز على إدارة الحصص',
    displayMode: 'focus',
    density: 'compact',
    regionOrder: ['welcome', 'today', 'student_followup', 'alerts_tasks', 'quick_create', ...DEFAULT_REGION_ORDER.filter((x) => !['welcome', 'today', 'student_followup', 'alerts_tasks', 'quick_create'].includes(x))],
    hiddenRegions: [],
    analyticsChartMode: 'bar',
    animationsEnabled: true,
  },
  {
    id: 'preset_reports',
    name: 'تحليل النتائج والتقارير',
    displayMode: 'full',
    density: 'standard',
    regionOrder: ['welcome', 'kpis', 'analytics', 'workspace_reports_achievements', 'student_followup', ...DEFAULT_REGION_ORDER.filter((x) => !['welcome', 'kpis', 'analytics', 'workspace_reports_achievements', 'student_followup'].includes(x))],
    hiddenRegions: [],
    analyticsChartMode: 'comparison',
    animationsEnabled: true,
  },
];

const LAYOUT_ORDER_KEY = 'mr_aboo_dash_order_v1';
const LAYOUT_HIDDEN_KEY = 'mr_aboo_dash_hidden_v1';
const CUSTOM_SHORTCUTS_KEY = 'mr_aboo_dash_custom_shortcuts_v1';
const DISPLAY_MODE_KEY = 'mr_aboo_dash_display_mode_v1';
const DENSITY_KEY = 'mr_aboo_dash_density_v1';
const ANIMATIONS_KEY = 'mr_aboo_dash_animations_v1';
const CHART_MODE_KEY = 'mr_aboo_dash_chart_mode_v1';
const SAVED_PRESETS_KEY = 'mr_aboo_dash_presets_v1';
const ALERT_STATES_KEY = 'mr_aboo_alert_states_v1';
const SECTION_USAGE_KEY = 'mr_aboo_section_usage_v1';

interface DashboardViewProps {
  students: Student[];
  groups: Group[];
  attendance: AttendanceRecord[];
  evaluations?: Evaluation[];
  payments: Payment[];
  expenses?: PlatformExpense[];
  schedule: ScheduleSlot[];
  exams: Exam[];
  attempts: ExamAttempt[];
  remedialAssignments: RemedialAssignment[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  homeworkSubmissions?: HomeworkSubmission[];
  joinRequests?: JoinRequest[];
  groupLeaderboard?: GroupLeaderboardEntry[];
  achievementsList?: StudentAchievementState[];
  pointRewards?: PointReward[];
  libraryItems?: LibraryItem[];
  questionBank?: QuestionBankItem[];
  makeupRequests?: MakeupRequest[];
  studentQuestions?: StudentQuestion[];
  liveQuizSessions?: LiveQuizSessionSummary[];
  settings?: PlatformSettings;
  userDisplayName?: string;
  userUid?: string;
  isOnline?: boolean;
  isOwner?: boolean;
  readOnlyDemo?: boolean;
  onManualSync?: () => Promise<void>;
  onRefresh?: () => Promise<void>;
  onPatchLocalState?: (patch: AssistantLocalStatePatch) => void;
  notify?: (type: 'success' | 'error' | 'info', text: string) => void;
  isSectionPermitted?: (section: NavSection) => boolean;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
  onLaunchPreview?: (invite: PreviewInvite | PlatformInvite) => void;
  platformInvites?: PlatformInvite[];
  onUpdatePlatformInvites?: (invites: PlatformInvite[]) => void;
  diplomaActiveMistakesCount?: number;
}

type KpiDetailKey = 'students' | 'groups' | 'schedule' | 'exams' | 'library' | 'results';

function parseMinutes(hhmm: string): number {
  const [h, m] = (hhmm || '').split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

export const DashboardView: React.FC<DashboardViewProps> = ({
  students,
  groups,
  attendance,
  evaluations = [],
  payments,
  expenses = [],
  schedule,
  exams,
  attempts,
  remedialAssignments,
  announcements,
  auditLogs,
  homeworkSubmissions = [],
  joinRequests = [],
  groupLeaderboard = [],
  achievementsList = [],
  pointRewards = [],
  libraryItems = [],
  questionBank = [],
  makeupRequests = [],
  studentQuestions = [],
  liveQuizSessions = [],
  settings,
  userDisplayName = 'الأستاذ أحمد أبو',
  userUid,
  isOnline = true,
  isOwner = false,
  readOnlyDemo = false,
  onManualSync,
  onRefresh,
  onPatchLocalState,
  notify,
  isSectionPermitted = () => true,
  onNavigate,
  onOpenSmartAssistant,
  onLaunchPreview,
  platformInvites,
  onUpdatePlatformInvites,
  diplomaActiveMistakesCount = 0,
}) => {
  // Region ordering & visibility persisted locally
  const [regionOrder, setRegionOrder] = useState<DashboardRegionId[]>(() => {
    try {
      const raw = localStorage.getItem(LAYOUT_ORDER_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DashboardRegionId[];
        const valid = parsed.filter((id) => id in REGION_META);
        const missing = DEFAULT_REGION_ORDER.filter((id) => !valid.includes(id));
        return [...valid, ...missing];
      }
    } catch {
      // ignore
    }
    return DEFAULT_REGION_ORDER;
  });

  const [hiddenRegions, setHiddenRegions] = useState<DashboardRegionId[]>(() => {
    try {
      const raw = localStorage.getItem(LAYOUT_HIDDEN_KEY);
      return raw ? (JSON.parse(raw) as DashboardRegionId[]) : [];
    } catch {
      return [];
    }
  });

  const [displayMode, setDisplayMode] = useState<DashboardDisplayMode>(() => {
    const raw = localStorage.getItem(DISPLAY_MODE_KEY);
    return raw === 'compact' || raw === 'focus' || raw === 'full' ? raw : 'full';
  });

  const [density, setDensity] = useState<DashboardDensity>(() => {
    const raw = localStorage.getItem(DENSITY_KEY);
    return raw === 'compact' || raw === 'spacious' || raw === 'standard' ? raw : 'standard';
  });

  const [animationsEnabled, setAnimationsEnabled] = useState<boolean>(() => {
    const raw = localStorage.getItem(ANIMATIONS_KEY);
    return raw === 'false' ? false : !settings?.reduceMotion;
  });

  const [analyticsChartMode, setAnalyticsChartMode] = useState<DashboardChartMode>(() => {
    const raw = localStorage.getItem(CHART_MODE_KEY) as DashboardChartMode | null;
    return raw || 'auto';
  });

  const [savedPresets, setSavedPresets] = useState<DashboardLayoutPreset[]>(() => {
    try {
      const raw = localStorage.getItem(SAVED_PRESETS_KEY);
      return raw ? (JSON.parse(raw) as DashboardLayoutPreset[]) : [];
    } catch {
      return [];
    }
  });
  const [newPresetName, setNewPresetName] = useState('');
  const [socialStudioOpen, setSocialStudioOpen] = useState(false);
  const [mindMapOpen, setMindMapOpen] = useState(false);
  const [callsTodayOpen, setCallsTodayOpen] = useState(false);
  const [lessonHubOpen, setLessonHubOpen] = useState(false);
  const [autoProducerOpen, setAutoProducerOpen] = useState(false);
  const [backupReminderDismissed, setBackupReminderDismissed] = useState(false);
  const daysSinceLastBackup = useMemo(() => {
    try {
      const raw = localStorage.getItem('mr_aboo_last_backup_at');
      if (!raw) return null;
      const diffMs = Date.now() - new Date(raw).getTime();
      return Number.isFinite(diffMs) ? Math.floor(diffMs / (1000 * 60 * 60 * 24)) : null;
    } catch {
      return null;
    }
  }, []);
  const needsBackupReminder =
    !backupReminderDismissed &&
    !readOnlyDemo &&
    isSectionPermitted('settings') &&
    (daysSinceLastBackup === null || daysSinceLastBackup >= 7);

  // Custom shortcuts & usage tracking (§11)
  const [customShortcuts, setCustomShortcuts] = useState<DashboardCustomShortcut[]>(() => {
    try {
      const raw = localStorage.getItem(CUSTOM_SHORTCUTS_KEY);
      if (raw) {
        const parsed = JSON.parse(raw) as DashboardCustomShortcut[];
        if (Array.isArray(parsed) && parsed.length > 0) return parsed;
      }
    } catch {
      // ignore
    }
    return DEFAULT_CUSTOM_SHORTCUTS;
  });
  const [shortcutModalOpen, setShortcutModalOpen] = useState(false);
  const [editingShortcutId, setEditingShortcutId] = useState<string | null>(null);
  const [scLabel, setScLabel] = useState('');
  const [scDesc, setScDesc] = useState('');
  const [scCategory, setScCategory] = useState<DashboardShortcutCategory>('session');
  const [scKind, setScKind] = useState<'section' | 'assistant_command'>('section');
  const [scTargetSection, setScTargetSection] = useState<NavSection>('students');
  const [scCommand, setScCommand] = useState('');
  const [scIconKey, setScIconKey] = useState('attendance');
  const [scColorHex, setScColorHex] = useState('#C89B3C');

  const [sectionUsageCounts, setSectionUsageCounts] = useState<Record<string, number>>(() => {
    try {
      const raw = localStorage.getItem(SECTION_USAGE_KEY);
      return raw ? (JSON.parse(raw) as Record<string, number>) : {};
    } catch {
      return {};
    }
  });

  // Alert states & Tasks (§9)
  const [alertStates, setAlertStates] = useState<Record<string, DashboardAlertState>>(() => {
    try {
      const raw = localStorage.getItem(ALERT_STATES_KEY);
      return raw ? (JSON.parse(raw) as Record<string, DashboardAlertState>) : {};
    } catch {
      return {};
    }
  });
  const [tasks, setTasks] = useState<DashboardTask[]>([]);

  // Assistant telemetry & artifacts (§7 & §8)
  const [assistantArtifacts, setAssistantArtifacts] = useState<AssistantGeneratedArtifact[]>([]);
  const [assistantLogs, setAssistantLogs] = useState<AssistantActionLogEntry[]>([]);
  const [assistantFavorites, setAssistantFavorites] = useState<AssistantFavoriteCommand[]>([]);
  const [quickAiInput, setQuickAiInput] = useState('');

  // Search & Modals
  const [homeSearchQuery, setHomeSearchQuery] = useState('');
  const [liveSessionTarget, setLiveSessionTarget] = useState<{
    open: boolean;
    slot: ScheduleSlot | null;
    group: Group | null;
  }>({ open: false, slot: null, group: null });
  const [systemHealthModalOpen, setSystemHealthModalOpen] = useState(false);
  const [notificationModalOpen, setNotificationModalOpen] = useState(false);
  const [helpModalOpen, setHelpModalOpen] = useState(false);
  const [inviteModalOpen, setInviteModalOpen] = useState(false);
  const [inviteBusy, setInviteBusy] = useState(false);
  const [quickPreviewUrl, setQuickPreviewUrl] = useState('');
  const [quickPreviewInvite, setQuickPreviewInvite] = useState<PreviewInvite | null>(null);
  const [customizingLayout, setCustomizingLayout] = useState(false);
  const [draggedRegion, setDraggedRegion] = useState<DashboardRegionId | null>(null);
  const [dragOverRegion, setDragOverRegion] = useState<DashboardRegionId | null>(null);
  const [activeKpiModal, setActiveKpiModal] = useState<KpiDetailKey | null>(null);

  const activePreviewUrl =
    quickPreviewUrl ||
    (settings?.previewInviteToken
      ? `${getShareableAppOrigin()}/?preview=${encodeURIComponent(settings.previewInviteToken)}`
      : '');

  const handleQuickPreviewInvite = async (rotate = false, launchNow = false) => {
    if (readOnlyDemo) {
      notify?.('info', 'وضع الاطلاع التجريبي — توليد الروابط متاح في حساب الأستاذ الرسمي.');
      return;
    }
    setInviteBusy(true);
    try {
      const result = await createOrRotatePreviewInvite(
        settings || DEFAULT_PLATFORM_SETTINGS,
        rotate
      );
      setQuickPreviewUrl(result.url);
      setQuickPreviewInvite(result.invite);
      onPatchLocalState?.({ settings: result.settings });
      if (launchNow && onLaunchPreview) {
        setInviteModalOpen(false);
        onLaunchPreview(result.invite);
        return;
      }
      const copied = await copyTextSafely(result.url);
      notify?.(
        'success',
        copied
          ? 'تم توليد ونسخ رابط الدعوة للاطلاع والتجربة بنجاح!'
          : 'تم توليد رابط الدعوة وحفظه — يمكنك نسخه من الخانة الظاهرة.'
      );
    } catch (err) {
      notify?.('error', formatUserError(err, 'تعذر توليد رابط الدعوة.'));
    } finally {
      setInviteBusy(false);
    }
  };

  // Recent Activity filters (§8)
  const [recentTab, setRecentTab] = useState<'all' | 'exams' | 'library' | 'students' | 'assistant' | 'issues'>('all');
  const [recentSearch, setRecentSearch] = useState('');

  // System & Storage real telemetry
  const [pendingOps, setPendingOps] = useState<PendingSyncOp[]>(() => getPendingSyncOps());
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncTimestamp());
  const [verifiedSaveInfo, setVerifiedSaveInfo] = useState(() => getLastVerifiedSaveInfo());
  const [idbSnapshotsCount, setIdbSnapshotsCount] = useState<number>(0);
  const [storageInfo, setStorageInfo] = useState<{ usageMb: number; quotaMb: number } | null>(null);
  const [aiHealth, setAiHealth] = useState<{ checked: boolean; serverOk: boolean; aiConfigured: boolean }>({
    checked: false,
    serverOk: false,
    aiConfigured: false,
  });
  const [syncingNow, setSyncingNow] = useState(false);
  const [now, setNow] = useState(() => new Date());

  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 60000);
    return () => window.clearInterval(t);
  }, []);

  useEffect(() => {
    localStorage.setItem(LAYOUT_ORDER_KEY, JSON.stringify(regionOrder));
  }, [regionOrder]);
  useEffect(() => {
    localStorage.setItem(LAYOUT_HIDDEN_KEY, JSON.stringify(hiddenRegions));
  }, [hiddenRegions]);
  useEffect(() => {
    localStorage.setItem(DISPLAY_MODE_KEY, displayMode);
  }, [displayMode]);
  useEffect(() => {
    localStorage.setItem(DENSITY_KEY, density);
  }, [density]);
  useEffect(() => {
    localStorage.setItem(ANIMATIONS_KEY, animationsEnabled ? 'true' : 'false');
  }, [animationsEnabled]);
  useEffect(() => {
    localStorage.setItem(CHART_MODE_KEY, analyticsChartMode);
  }, [analyticsChartMode]);
  useEffect(() => {
    localStorage.setItem(SAVED_PRESETS_KEY, JSON.stringify(savedPresets));
  }, [savedPresets]);
  useEffect(() => {
    localStorage.setItem(CUSTOM_SHORTCUTS_KEY, JSON.stringify(customShortcuts));
  }, [customShortcuts]);
  useEffect(() => {
    localStorage.setItem(ALERT_STATES_KEY, JSON.stringify(alertStates));
  }, [alertStates]);
  useEffect(() => {
    localStorage.setItem(SECTION_USAGE_KEY, JSON.stringify(sectionUsageCounts));
  }, [sectionUsageCounts]);

  useEffect(() => {
    const refreshLocalStores = () => {
      setPendingOps(getPendingSyncOps());
      setLastSyncAt(getLastSyncTimestamp());
      setVerifiedSaveInfo(getLastVerifiedSaveInfo());
      void listIdbSnapshotInfo().then((rows) => setIdbSnapshotsCount(rows.length));
      void loadDashboardTasks().then(setTasks);
      void loadAssistantArtifacts().then(setAssistantArtifacts);
      void loadAssistantActionLogs().then(setAssistantLogs);
      void loadAssistantFavorites().then(setAssistantFavorites);
    };
    refreshLocalStores();
    window.addEventListener('mr-aboo-sync-changed', refreshLocalStores);

    if (typeof navigator !== 'undefined' && navigator.storage?.estimate) {
      navigator.storage
        .estimate()
        .then((est) => {
          const usageMb = Math.round(((est.usage || 0) / (1024 * 1024)) * 10) / 10;
          const quotaMb = Math.round(((est.quota || 0) / (1024 * 1024)) * 10) / 10;
          setStorageInfo({ usageMb, quotaMb });
        })
        .catch(() => setStorageInfo(null));
    }

    if (isOnline) {
      fetch('/api/health')
        .then((r) => (r.ok ? r.json() : null))
        .then((data: { ok?: boolean; aiConfigured?: boolean } | null) => {
          setAiHealth({
            checked: true,
            serverOk: Boolean(data?.ok),
            aiConfigured: Boolean(data?.aiConfigured),
          });
        })
        .catch(() => setAiHealth({ checked: true, serverOk: false, aiConfigured: false }));
    } else {
      setAiHealth({ checked: true, serverOk: false, aiConfigured: false });
    }

    return () => window.removeEventListener('mr-aboo-sync-changed', refreshLocalStores);
  }, [isOnline]);

  // Usage-tracked navigation wrapper (§11 non-intrusive suggestions)
  const trackedNavigate = (section: NavSection, subAction?: string) => {
    setSectionUsageCounts((prev) => ({
      ...prev,
      [section]: (prev[section] || 0) + 1,
    }));
    onNavigate(section, subAction);
  };

  // Assistant Platform Context
  const assistantContext: AssistantPlatformContext = useMemo(
    () => ({
      settings: settings || {
        teacherName: userDisplayName,
        phones: [],
        stages: [],
        systems: [],
        subjects: SUBJECTS,
        defaultMonthlyFee: 200,
        defaultExamDuration: 30,
        hideRankingFromStudents: false,
        aiStrictSourceDefault: true,
        updatedAt: new Date().toISOString(),
      },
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
      isSectionPermitted: (sec: string) => isSectionPermitted(sec as NavSection),
    }),
    [
      settings,
      userDisplayName,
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
      isSectionPermitted,
    ]
  );

  // Core derived stats (strictly real values, 0 when empty)
  const activeStudents = useMemo(() => students.filter((s) => !s.isArchived), [students]);
  const activeGroups = useMemo(() => groups.filter((g) => g.status === 'active'), [groups]);
  const todayIso = now.toISOString().slice(0, 10);
  const nowMinutes = now.getHours() * 60 + now.getMinutes();

  const todayAttendance = useMemo(
    () => attendance.filter((a) => a.date === todayIso),
    [attendance, todayIso]
  );
  const presentToday = todayAttendance.filter((a) => a.status === 'present').length;
  const absentToday = todayAttendance.filter((a) => a.status === 'absent').length;
  const lateToday = todayAttendance.filter((a) => a.status === 'late').length;

  const dayMap: Record<number, string> = {
    6: 'السبت',
    0: 'الأحد',
    1: 'الإثنين',
    2: 'الثلاثاء',
    3: 'الأربعاء',
    4: 'الخميس',
    5: 'الجمعة',
  };
  const todayArabicDay = dayMap[now.getDay()] || DAYS_OF_WEEK[0];

  const todaySlots = useMemo(
    () =>
      schedule
        .filter((s) => s.dayOfWeek === todayArabicDay)
        .sort((a, b) => a.startTime.localeCompare(b.startTime)),
    [schedule, todayArabicDay]
  );

  const expectedTodayStudentsCount = useMemo(() => {
    const todayGroupIds = new Set(todaySlots.map((s) => s.groupId));
    if (todayGroupIds.size === 0) return 0;
    return activeStudents.filter((s) => s.groupIds.some((gid) => todayGroupIds.has(gid))).length;
  }, [todaySlots, activeStudents]);

  const completedAttempts = useMemo(
    () => attempts.filter((a) => a.status !== 'in_progress'),
    [attempts]
  );
  const examsNeedingReview = useMemo(
    () => attempts.filter((a) => a.status === 'submitted'),
    [attempts]
  );
  const pendingHomeworkPhotos = useMemo(
    () => homeworkSubmissions.filter((h) => h.status === 'submitted'),
    [homeworkSubmissions]
  );
  const nextExam = useMemo(() => {
    const withDate = exams
      .filter((e) => Boolean(e.startAt))
      .sort((a, b) => String(a.startAt || '').localeCompare(String(b.startAt || '')));
    const upcoming = withDate.find((e) => String(e.startAt || '') >= todayIso);
    return upcoming || withDate[withDate.length - 1] || exams[0] || null;
  }, [exams, todayIso]);
  const ungradedHomeworkRecords = useMemo(
    () =>
      attendance.filter(
        (a) => a.homework && (a.homework.includes('غير') || a.homework.includes('ناقص') || a.homework === 'لم يحل')
      ),
    [attendance]
  );
  const pendingRecitationCount = useMemo(
    () =>
      todayAttendance.filter(
        (a) => a.recitation && (a.recitation.includes('لم') || a.recitation.includes('يحتاج'))
      ).length,
    [todayAttendance]
  );
  const pendingJoinRequests = useMemo(
    () => joinRequests.filter((j) => j.status === 'pending'),
    [joinRequests]
  );
  const pendingMakeups = useMemo(
    () => makeupRequests.filter((m) => m.status === 'pending'),
    [makeupRequests]
  );
  const openStudentQuestions = useMemo(
    () => studentQuestions.filter((sq) => sq.status === 'open'),
    [studentQuestions]
  );
  const totalRemainingPayments = useMemo(
    () => payments.reduce((acc, p) => acc + (Number(p.remainingAmount) || 0), 0),
    [payments]
  );

  const currentMonthKey = todayIso.slice(0, 7);
  const monthlyCollectionPulse = useMemo(() => {
    const monthPayments = payments.filter((p) => p.monthKey === currentMonthKey);
    const collected = monthPayments.reduce((acc, p) => acc + (Number(p.paidAmount) || 0), 0);
    const expectedFromStudents = activeStudents.reduce((acc, s) => acc + (Number(s.monthlyFee) || 0), 0);
    const pct =
      expectedFromStudents > 0
        ? Math.min(100, Math.round((collected / expectedFromStudents) * 100))
        : 0;
    return { collected, expectedFromStudents, pct };
  }, [payments, activeStudents, currentMonthKey]);

  const todayAttendanceProgressPct = useMemo(() => {
    if (expectedTodayStudentsCount <= 0) return 0;
    return Math.min(100, Math.round((todayAttendance.length / expectedTodayStudentsCount) * 100));
  }, [todayAttendance.length, expectedTodayStudentsCount]);

  // Schedule Conflicts Detection
  const scheduleConflicts = useMemo(() => {
    const conflicts: Array<{ day: string; slotA: ScheduleSlot; slotB: ScheduleSlot }> = [];
    for (let i = 0; i < schedule.length; i++) {
      for (let j = i + 1; j < schedule.length; j++) {
        const a = schedule[i];
        const b = schedule[j];
        if (a.dayOfWeek !== b.dayOfWeek) continue;
        const aStart = parseMinutes(a.startTime);
        const aEnd = parseMinutes(a.endTime);
        const bStart = parseMinutes(b.startTime);
        const bEnd = parseMinutes(b.endTime);
        if (aStart < 0 || aEnd < 0 || bStart < 0 || bEnd < 0) continue;
        if (aStart < bEnd && bStart < aEnd) {
          conflicts.push({ day: a.dayOfWeek, slotA: a, slotB: b });
        }
      }
    }
    return conflicts;
  }, [schedule]);

  const libraryItemsNeedingReview = useMemo(
    () => libraryItems.filter((item) => !item.unit || !item.lesson || !item.extractedText?.trim()),
    [libraryItems]
  );

  const averageExamPct = useMemo(() => {
    const valid = completedAttempts.filter((a) => (a.maxScore || 0) > 0);
    if (valid.length === 0) return 0;
    const sumPct = valid.reduce((acc, a) => {
      const score = a.totalScore ?? a.objectiveScore ?? 0;
      return acc + Math.round((score / (a.maxScore || 1)) * 100);
    }, 0);
    return Math.round(sumPct / valid.length);
  }, [completedAttempts]);

  const gradeCounts = useMemo(
    () =>
      activeStudents.reduce<Record<string, number>>((acc, s) => {
        acc[s.grade] = (acc[s.grade] || 0) + 1;
        return acc;
      }, {}),
    [activeStudents]
  );

  // §9 Deduplicated Computed Alerts (merged by dedupKey)
  const deduplicatedAlerts: ComputedAlertItem[] = useMemo(() => {
    const list: ComputedAlertItem[] = [];

    if (pendingOps.length > 0) {
      list.push({
        dedupKey: 'al_pending_sync',
        priority: isOnline ? 'important' : 'urgent',
        category: 'المزامنة',
        title: `تعديلات محلية بانتظار المزامنة (${pendingOps.length})`,
        detail: `${pendingOps.length} تغييرات محفوظة محلياً وتنتظر المزامنة السحابية.`,
        count: pendingOps.length,
        actionLabel: 'فحص المزامنة',
        targetSection: 'settings',
      });
    }

    if (scheduleConflicts.length > 0) {
      const first = scheduleConflicts[0];
      list.push({
        dedupKey: 'al_schedule_conflicts',
        priority: 'urgent',
        category: 'تعارض جدول',
        title: `تعارض في أوقات الحصص (${scheduleConflicts.length})`,
        detail: `تعارض يوم ${first.day}: "${first.slotA.groupName}" مع "${first.slotB.groupName}".`,
        count: scheduleConflicts.length,
        actionLabel: 'تعديل الجدول',
        targetSection: 'schedule_attendance',
      });
    }

    const failedLogs = assistantLogs.filter((l) => l.status === 'failed');
    if (failedLogs.length > 0) {
      list.push({
        dedupKey: 'al_failed_assistant',
        priority: 'urgent',
        category: 'عمليات المساعد',
        title: `عمليات غير مكتملة أو فشلت (${failedLogs.length})`,
        detail: failedLogs[0].title,
        count: failedLogs.length,
        actionLabel: 'مراجعة السجل',
        targetSection: 'ai_assistant',
      });
    }

    if (examsNeedingReview.length > 0) {
      list.push({
        dedupKey: 'al_exams_review',
        priority: 'important',
        category: 'التصحيح',
        title: `${examsNeedingReview.length} تسليم امتحان بانتظار الاعتماد`,
        detail: 'محاولات سُلّمت وتحتاج مراجعة المعلم.',
        count: examsNeedingReview.length,
        actionLabel: 'مراجعة وتصحيح',
        targetSection: 'results',
      });
    }

    if (pendingHomeworkPhotos.length > 0) {
      list.push({
        dedupKey: 'al_hw_review',
        priority: 'important',
        category: 'الواجبات',
        title: `${pendingHomeworkPhotos.length} واجبات مصورة بانتظار المراجعة`,
        detail: 'واجبات مرفوعة من الطلاب لم تُعتمد درجاتها بعد.',
        count: pendingHomeworkPhotos.length,
        actionLabel: 'مراجعة الواجبات',
        targetSection: 'results',
      });
    }

    if (todaySlots.length > 0 && todayAttendance.length === 0) {
      list.push({
        dedupKey: 'al_today_sessions',
        priority: 'important',
        category: 'حصص اليوم',
        title: `${todaySlots.length} حصص اليوم لم يُرصد حضورها بعد`,
        detail: `استخدم «ابدأ الحصة» في ملخص اليوم لمتابعة ${todayArabicDay}.`,
        count: todaySlots.length,
        actionLabel: 'فتح الحضور',
        targetSection: 'schedule_attendance',
        subAction: 'attendance',
      });
    }

    if (pendingJoinRequests.length > 0) {
      list.push({
        dedupKey: 'al_join_requests',
        priority: 'normal',
        category: 'طلبات انضمام',
        title: `${pendingJoinRequests.length} طلب انضمام جديد`,
        detail: 'طلاب سجلوا عبر البوابة وينتظرون قبول الانضمام للمجموعات.',
        count: pendingJoinRequests.length,
        actionLabel: 'إدارة الطلبات',
        targetSection: 'students',
      });
    }

    if (pendingMakeups.length > 0) {
      list.push({
        dedupKey: 'al_makeups',
        priority: 'normal',
        category: 'تعويض حصة',
        title: `${pendingMakeups.length} طلب تعويض حصة`,
        detail: 'طلبات تعويض معلقة لم تُعتمد بعد.',
        count: pendingMakeups.length,
        actionLabel: 'عرض الطلبات',
        targetSection: 'schedule_attendance',
      });
    }

    if (openStudentQuestions.length > 0) {
      list.push({
        dedupKey: 'al_student_questions',
        priority: 'normal',
        category: 'أسئلة الطلاب',
        title: `${openStudentQuestions.length} سؤال طلابي مفتوح`,
        detail: 'أسئلة أرسلها الطلاب وتنتظر رد المعلم.',
        count: openStudentQuestions.length,
        actionLabel: 'الرد الآن',
        targetSection: 'question_bank',
      });
    }

    if (libraryItemsNeedingReview.length > 0) {
      list.push({
        dedupKey: 'al_library_review',
        priority: 'normal',
        category: 'مراجعة المحتوى',
        title: `${libraryItemsNeedingReview.length} ملف بالمكتبة ينقصه تصنيف الوحدة/النص`,
        detail: 'استكمال البيانات يساعد في إنشاء الامتحانات بدقة.',
        count: libraryItemsNeedingReview.length,
        actionLabel: 'مراجعة المكتبة',
        targetSection: 'library',
      });
    }

    if (totalRemainingPayments > 0) {
      list.push({
        dedupKey: 'al_remaining_payments',
        priority: 'normal',
        category: 'متابعة مالية',
        title: `متبقي مستحقات اشتراكات (${totalRemainingPayments.toLocaleString('ar-EG')} ج.م)`,
        detail: 'أرصدة متبقية مسجلة في فواتير الطلاب.',
        count: 1,
        actionLabel: 'المدفوعات',
        targetSection: 'payments',
      });
    }

    return list;
  }, [
    pendingOps.length,
    isOnline,
    scheduleConflicts,
    assistantLogs,
    examsNeedingReview.length,
    pendingHomeworkPhotos.length,
    todaySlots.length,
    todayAttendance.length,
    todayArabicDay,
    pendingJoinRequests.length,
    pendingMakeups.length,
    openStudentQuestions.length,
    libraryItemsNeedingReview.length,
    totalRemainingPayments,
  ]);

  // §8 Unified Recent Activity & Failures Stream
  const recentWorks = useMemo(() => {
    const items: Array<{
      id: string;
      kind: 'exams' | 'library' | 'students' | 'assistant' | 'issues';
      kindLabel: string;
      title: string;
      meta: string;
      statusBadge?: string;
      dateIso: string;
      target: NavSection;
      subAction?: string;
    }> = [];

    exams.forEach((ex) => {
      items.push({
        id: `ex_${ex.id}`,
        kind: 'exams',
        kindLabel: ex.published ? 'امتحان منشور' : 'مسودة امتحان',
        title: ex.title,
        meta: `${ex.subject} · ${ex.grade} · ${ex.totalMarks} درجة`,
        dateIso: ex.createdAt,
        target: 'exams',
        subAction: ex.published ? 'exams' : 'factory',
      });
    });

    libraryItems.forEach((lib) => {
      items.push({
        id: `lib_${lib.id}`,
        kind: 'library',
        kindLabel: lib.contentType || 'محتوى',
        title: lib.title,
        meta: `${lib.subject} · ${lib.lesson || lib.grade}`,
        dateIso: lib.createdAt,
        target: 'library',
      });
    });

    activeStudents.forEach((stu) => {
      items.push({
        id: `stu_${stu.id}`,
        kind: 'students',
        kindLabel: 'طالب',
        title: stu.fullName,
        meta: `${stu.grade} · ${stu.system}`,
        dateIso: stu.createdAt,
        target: 'students',
      });
    });

    assistantArtifacts.forEach((art) => {
      items.push({
        id: `art_${art.id}`,
        kind: 'assistant',
        kindLabel: art.kind === 'report' ? 'تقرير' : art.kind === 'exam' ? 'مسودة امتحان' : 'محتوى مساعد',
        title: art.title,
        meta: `${art.subject || 'عام'} · ${art.grade || 'كل الصفوف'} · ${art.status === 'draft' ? 'مسودة' : 'محفوظ'}`,
        dateIso: art.createdAt,
        target: art.kind === 'exam' ? 'exams' : art.kind === 'report' ? 'results' : 'library',
      });
    });

    assistantLogs.forEach((log) => {
      const isIssue = log.status === 'failed';
      items.push({
        id: `alog_${log.id}`,
        kind: isIssue ? 'issues' : 'assistant',
        kindLabel: isIssue ? 'عملية متعثرة' : log.status === 'undone' ? 'تراجع' : 'تنفيذ مساعد',
        title: log.title,
        meta: isIssue ? log.failureReason || log.summary : log.summary,
        dateIso: log.createdAt,
        target: 'ai_assistant',
      });
    });

    if (pendingOps.length > 0) {
      pendingOps.slice(0, 5).forEach((op) => {
        items.push({
          id: `pop_${op.id}`,
          kind: 'issues',
          kindLabel: 'معلق للمزامنة',
          title: op.label,
          meta: `المجموعة: ${op.collection} · بانتظار الاتصال`,
          dateIso: op.createdAt,
          target: 'settings',
        });
      });
    }

    const q = recentSearch.trim().toLowerCase();
    return items
      .filter((x) => recentTab === 'all' || x.kind === recentTab)
      .filter(
        (x) =>
          !q ||
          x.title.toLowerCase().includes(q) ||
          x.meta.toLowerCase().includes(q) ||
          x.kindLabel.toLowerCase().includes(q)
      )
      .sort((a, b) => (b.dateIso || '').localeCompare(a.dateIso || ''))
      .slice(0, 8);
  }, [exams, libraryItems, activeStudents, assistantArtifacts, assistantLogs, pendingOps, recentTab, recentSearch]);

  // §14 Unified Home Search across Students, Groups, Exams, Library, Reports
  const homeSearchResults = useMemo(() => {
    const q = homeSearchQuery.trim().toLowerCase();
    if (!q) return null;
    return {
      students: activeStudents
        .filter((s) => s.fullName.toLowerCase().includes(q) || s.grade.toLowerCase().includes(q) || (s.studentPhone || '').includes(q))
        .slice(0, 4),
      groups: groups.filter((g) => g.name.toLowerCase().includes(q) || g.subject.toLowerCase().includes(q)).slice(0, 3),
      exams: exams.filter((e) => e.title.toLowerCase().includes(q) || e.subject.toLowerCase().includes(q)).slice(0, 3),
      library: libraryItems
        .filter((l) => l.title.toLowerCase().includes(q) || (l.unit || '').toLowerCase().includes(q))
        .slice(0, 3),
    };
  }, [homeSearchQuery, activeStudents, groups, exams, libraryItems]);

  // §11 Non-intrusive usage-based suggested tools (excluding already pinned targets)
  const suggestedShortcuts = useMemo(() => {
    const pinnedTargets = new Set(customShortcuts.map((s) => s.targetSection).filter(Boolean));
    const catalog: Array<{ target: NavSection; label: string; desc: string; iconKey: string; colorHex: string; category: DashboardShortcutCategory }> = [
      { target: 'teacher_diploma', label: 'ركن الدبلومة التربوية', desc: 'أهم نقط الكتب والبابل شيت وبنك الأخطاء', iconKey: 'exams', colorHex: '#C89B3C', category: 'content' },
      { target: 'question_bank', label: 'بنك الأسئلة المتطور', desc: 'الأكثر تفاعلاً لتصنيف الأسئلة', iconKey: 'qbank', colorHex: '#4F46E5', category: 'content' },
      { target: 'ai_assistant', label: 'المساعد التشغيلي الذكي', desc: 'تنفيذ سريع للأوامر اليومية', iconKey: 'ai', colorHex: '#C89B3C', category: 'assistant' },
      { target: 'announcements', label: 'الإعلانات والتواصل', desc: 'إشعارات الطلاب وأولياء الأمور', iconKey: 'announcements', colorHex: '#0284C7', category: 'students' },
      { target: 'settings', label: 'الإعدادات والنسخ', desc: 'صحة المنصة والنسخ الاحتياطي', iconKey: 'settings', colorHex: '#475569', category: 'reports' },
      { target: 'source_vault', label: 'أكواد المنصة والتصدير (ZIP)', desc: 'استعراض وتنزيل الكود المصدري الكامل', iconKey: 'settings', colorHex: '#0A192F', category: 'reports' },
    ];
    return catalog
      .filter((c) => isSectionPermitted(c.target) && !pinnedTargets.has(c.target))
      .sort((a, b) => (sectionUsageCounts[b.target] || 0) - (sectionUsageCounts[a.target] || 0))
      .slice(0, 3);
  }, [customShortcuts, sectionUsageCounts, isSectionPermitted]);

  // Task CRUD callbacks
  const handleSaveTask = async (task: DashboardTask) => {
    await saveDashboardTask(task);
    const updated = await loadDashboardTasks();
    setTasks(updated);
  };

  const handleDeleteTask = async (taskId: string) => {
    await deleteDashboardTask(taskId);
    const updated = await loadDashboardTasks();
    setTasks(updated);
  };

  const handleUpdateAlertState = (dedupKey: string, next: Partial<DashboardAlertState>) => {
    setAlertStates((prev) => ({
      ...prev,
      [dedupKey]: { ...(prev[dedupKey] || {}), ...next, dedupKey },
    }));
  };

  // Layout Drag-and-drop & Preset handlers
  const handleDropOnRegion = (targetId: DashboardRegionId) => {
    if (!draggedRegion || draggedRegion === targetId) {
      setDraggedRegion(null);
      setDragOverRegion(null);
      return;
    }
    setRegionOrder((prev) => {
      const next = [...prev];
      const fromIdx = next.indexOf(draggedRegion);
      const toIdx = next.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      next.splice(fromIdx, 1);
      next.splice(toIdx, 0, draggedRegion);
      return next;
    });
    setDraggedRegion(null);
    setDragOverRegion(null);
  };

  const moveRegion = (id: DashboardRegionId, dir: -1 | 1) => {
    setRegionOrder((prev) => {
      const idx = prev.indexOf(id);
      if (idx === -1) return prev;
      const newIdx = idx + dir;
      if (newIdx < 0 || newIdx >= prev.length) return prev;
      const next = [...prev];
      const [item] = next.splice(idx, 1);
      next.splice(newIdx, 0, item);
      return next;
    });
  };

  const toggleRegionVisibility = (id: DashboardRegionId) => {
    setHiddenRegions((prev) => (prev.includes(id) ? prev.filter((r) => r !== id) : [...prev, id]));
  };

  const applyPreset = (preset: DashboardLayoutPreset) => {
    const valid = preset.regionOrder.filter((id): id is DashboardRegionId => id in REGION_META);
    const missing = DEFAULT_REGION_ORDER.filter((id) => !valid.includes(id));
    setRegionOrder([...valid, ...missing]);
    setHiddenRegions(preset.hiddenRegions.filter((id): id is DashboardRegionId => id in REGION_META));
    setDisplayMode(preset.displayMode);
    setDensity(preset.density);
    setAnalyticsChartMode(preset.analyticsChartMode);
    setAnimationsEnabled(preset.animationsEnabled);
    notify?.('success', `تم تطبيق قالب «${preset.name}».`);
  };

  const handleSaveCurrentAsPreset = () => {
    if (!newPresetName.trim()) return;
    const preset: DashboardLayoutPreset = {
      id: makeId('preset'),
      name: newPresetName.trim(),
      displayMode,
      density,
      regionOrder,
      hiddenRegions,
      analyticsChartMode,
      animationsEnabled,
    };
    setSavedPresets((p) => [preset, ...p]);
    setNewPresetName('');
    notify?.('success', `تم حفظ التخطيط كقالب «${preset.name}».`);
  };

  const resetDashboardLayout = () => {
    setRegionOrder(DEFAULT_REGION_ORDER);
    setHiddenRegions([]);
    setDisplayMode('full');
    setDensity('standard');
    setAnalyticsChartMode('auto');
  };

  // Shortcut Modal handlers
  const openShortcutCreator = (existing?: DashboardCustomShortcut) => {
    if (existing) {
      setEditingShortcutId(existing.id);
      setScLabel(existing.label);
      setScDesc(existing.desc);
      setScCategory(existing.category);
      setScKind(existing.kind);
      setScTargetSection((existing.targetSection as NavSection) || 'students');
      setScCommand(existing.assistantCommand || '');
      setScIconKey(existing.iconKey);
      setScColorHex(existing.colorHex);
    } else {
      setEditingShortcutId(null);
      setScLabel('');
      setScDesc('');
      setScCategory('session');
      setScKind('section');
      setScTargetSection('students');
      setScCommand('');
      setScIconKey('attendance');
      setScColorHex('#C89B3C');
    }
    setShortcutModalOpen(true);
  };

  const handleSaveShortcut = (e: React.FormEvent) => {
    e.preventDefault();
    if (!scLabel.trim()) return;
    const nextItem: DashboardCustomShortcut = {
      id: editingShortcutId || makeId('sc'),
      label: scLabel.trim(),
      desc: scDesc.trim() || (scKind === 'assistant_command' ? 'أمر مباشر للمساعد' : 'انتقال سريع'),
      category: scCategory,
      kind: scKind,
      targetSection: scKind === 'section' ? scTargetSection : undefined,
      assistantCommand: scKind === 'assistant_command' ? scCommand.trim() : undefined,
      iconKey: scIconKey,
      colorHex: scColorHex,
      order: editingShortcutId
        ? customShortcuts.find((s) => s.id === editingShortcutId)?.order ?? customShortcuts.length
        : customShortcuts.length,
    };
    setCustomShortcuts((prev) =>
      editingShortcutId
        ? prev.map((s) => (s.id === editingShortcutId ? nextItem : s))
        : [...prev, nextItem]
    );
    setShortcutModalOpen(false);
  };

  const handleSyncTrigger = async () => {
    if (!isOnline || !onManualSync || syncingNow) return;
    setSyncingNow(true);
    try {
      await onManualSync();
    } finally {
      setSyncingNow(false);
    }
  };

  const formattedLastSync = useMemo(() => {
    if (!lastSyncAt) return 'لم تُسجل مزامنة بعد';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        day: 'numeric',
        month: 'short',
        hour: '2-digit',
        minute: '2-digit',
      }).format(new Date(lastSyncAt));
    } catch {
      return lastSyncAt;
    }
  }, [lastSyncAt]);

  const densitySpacingClass =
    density === 'compact' ? 'space-y-4' : density === 'spacious' ? 'space-y-8' : 'space-y-6';

  const renderRegionWrapper = (id: DashboardRegionId, content: React.ReactNode) => {
    const meta = REGION_META[id];
    const isBeingDraggedOver = dragOverRegion === id && draggedRegion !== id;
    return (
      <section
        key={id}
        draggable={customizingLayout}
        onDragStart={() => setDraggedRegion(id)}
        onDragOver={(e) => {
          if (!customizingLayout) return;
          e.preventDefault();
          setDragOverRegion(id);
        }}
        onDragLeave={() => {
          if (dragOverRegion === id) setDragOverRegion(null);
        }}
        onDrop={() => handleDropOnRegion(id)}
        onDragEnd={() => {
          setDraggedRegion(null);
          setDragOverRegion(null);
        }}
        className={`${animationsEnabled ? 'transition-all duration-200' : ''} ${
          customizingLayout
            ? `rounded-2xl p-1 ${
                isBeingDraggedOver
                  ? 'ring-2 ring-[#C89B3C] bg-[#C89B3C]/5'
                  : 'ring-1 ring-dashed ring-slate-300 dark:ring-slate-700'
              }`
            : ''
        }`}
      >
        {customizingLayout && (
          <div className="flex items-center justify-between px-3 py-1.5 mb-1.5 rounded-xl bg-slate-100 dark:bg-slate-800/80 text-xs">
            <div className="flex items-center gap-2 font-display font-bold text-slate-700 dark:text-slate-200">
              <GripVertical className="w-4 h-4 text-[#C89B3C] cursor-grab" />
              <span className="tabular-nums text-[#C89B3C]">{meta.index}.</span>
              <span>{meta.title}</span>
            </div>
            <div className="flex items-center gap-1">
              <button
                type="button"
                onClick={() => moveRegion(id, -1)}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700"
                title="تحريك لأعلى"
                aria-label="تحريك لأعلى"
              >
                <ArrowUp className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => moveRegion(id, 1)}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700"
                title="تحريك لأسفل"
                aria-label="تحريك لأسفل"
              >
                <ArrowDown className="w-3.5 h-3.5" />
              </button>
              <button
                type="button"
                onClick={() => toggleRegionVisibility(id)}
                className="p-1.5 rounded-lg hover:bg-white dark:hover:bg-slate-700 text-slate-500"
                title="إخفاء القسم"
                aria-label="إخفاء القسم"
              >
                <EyeOff className="w-3.5 h-3.5" />
              </button>
            </div>
          </div>
        )}
        {content}
      </section>
    );
  };

  const renderRegionContent = (id: DashboardRegionId): React.ReactNode => {
    switch (id) {
      case 'welcome':
        return (
          <WelcomeSection
            teacherName={settings?.teacherName || '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'}
            userDisplayName={userDisplayName}
            userUid={userUid}
            students={students}
            groups={groups}
            schedule={schedule}
            attendance={attendance}
            exams={exams}
            attempts={attempts}
            homeworkSubmissions={homeworkSubmissions}
            joinRequests={joinRequests}
            makeupRequests={makeupRequests}
            studentQuestions={studentQuestions}
            announcements={announcements}
            auditLogs={auditLogs}
            libraryItems={libraryItems}
            questionBank={questionBank}
            payments={payments}
            isOnline={isOnline}
            aiConfigured={aiHealth.aiConfigured}
            onRefresh={onRefresh}
            isSectionPermitted={isSectionPermitted}
            onNavigate={trackedNavigate}
            onOpenSmartAssistant={onOpenSmartAssistant}
          />
        );

      case 'kpis':
        return (
          <div className="grid grid-cols-2 md:grid-cols-3 xl:grid-cols-6 gap-4">
            {[
              ...(isSectionPermitted('students') || isSectionPermitted('schedule_attendance')
                ? [
                    {
                      key: 'students' as KpiDetailKey,
                      label: 'إجمالي الطلاب',
                      value: activeStudents.length,
                      sub:
                        students.length > activeStudents.length
                          ? `${students.length - activeStudents.length} مؤرشف`
                          : 'طلاب نشطون',
                      icon: Users,
                    },
                    {
                      key: 'groups' as KpiDetailKey,
                      label: 'المجموعات',
                      value: activeGroups.length,
                      sub: `من أصل ${groups.length} مسجلة`,
                      icon: LayoutGrid,
                    },
                  ]
                : []),
              ...(isSectionPermitted('schedule_attendance')
                ? [
                    {
                      key: 'schedule' as KpiDetailKey,
                      label: 'الحصص الأسبوعية',
                      value: schedule.length,
                      sub: `${todaySlots.length} حصص اليوم`,
                      icon: Calendar,
                    },
                  ]
                : []),
              ...(isSectionPermitted('exams')
                ? [
                    {
                      key: 'exams' as KpiDetailKey,
                      label: 'الامتحانات',
                      value: exams.length,
                      sub: `${exams.filter((e) => e.published).length} منشور حالياً`,
                      icon: FileSpreadsheet,
                    },
                  ]
                : []),
              ...(isSectionPermitted('library') || isSectionPermitted('exams')
                ? [
                    {
                      key: 'library' as KpiDetailKey,
                      label: 'المحتويات المحفوظة',
                      value: libraryItems.length + questionBank.length,
                      sub: `${libraryItems.length} ملف · ${questionBank.length} سؤال`,
                      icon: BookOpen,
                    },
                  ]
                : []),
              ...(isSectionPermitted('results')
                ? [
                    {
                      key: 'results' as KpiDetailKey,
                      label: 'النتائج والتسليمات',
                      value: completedAttempts.length,
                      sub:
                        completedAttempts.length > 0
                          ? `متوسط عام ${averageExamPct}%`
                          : 'لم تُسجل نتائج بعد',
                      icon: BarChart3,
                    },
                  ]
                : []),
            ].map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.key}
                  type="button"
                  onClick={() => setActiveKpiModal(card.key)}
                  className="text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 sm:p-5 hover:border-[#C89B3C] transition-colors group"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-500 dark:text-slate-400">
                    <span className="truncate">{card.label}</span>
                    <Icon className="w-4 h-4 text-[#C89B3C] shrink-0" />
                  </div>
                  <p className="mt-2.5 text-2xl sm:text-3xl font-display font-bold tabular-nums text-slate-900 dark:text-white">
                    {card.value.toLocaleString('ar-EG')}
                  </p>
                  <p className="mt-1 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {card.sub}
                  </p>
                </button>
              );
            })}
          </div>
        );

      // §4 Today's Summary & Live Sessions ("ابدأ الحصة")
      case 'today':
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  ملخص اليوم والحصص المباشرة ({todayArabicDay})
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  متابعة حية لحصص اليوم وإدارة رصد الحضور والتسميع والواجب الفوري
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {activeGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setLiveSessionTarget({
                        open: true,
                        slot: todaySlots[0] || null,
                        group: todaySlots[0]
                          ? groups.find((g) => g.id === todaySlots[0].groupId) || activeGroups[0]
                          : activeGroups[0],
                      })
                    }
                    className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] text-[#0A192F] px-3.5 py-2 text-xs font-bold min-h-[38px]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>بدء حصة سريعة</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => trackedNavigate('schedule_attendance', 'attendance')}
                  className="text-xs font-semibold text-[#C89B3C] hover:underline whitespace-nowrap px-2 py-2"
                >
                  سجل الحضور الكامل
                </button>
              </div>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-5 gap-3">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">حصص اليوم</p>
                <p className="mt-1 text-2xl font-display font-bold tabular-nums">{todaySlots.length}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">المتوقع حضورهم</p>
                <p className="mt-1 text-2xl font-display font-bold tabular-nums">{expectedTodayStudentsCount}</p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">الحاضرون / الغياب</p>
                <p className="mt-1 text-xl font-display font-bold tabular-nums">
                  <span className="text-emerald-600 dark:text-emerald-400">{presentToday}</span>
                  <span className="mx-1 text-slate-400">/</span>
                  <span className="text-red-600 dark:text-red-400">{absentToday}</span>
                </p>
                {lateToday > 0 && (
                  <p className="text-[11px] text-amber-600 dark:text-amber-400 tabular-nums">متأخر: {lateToday}</p>
                )}
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">الواجبات المطلوب مراجعتها</p>
                <p className="mt-1 text-2xl font-display font-bold tabular-nums">
                  {pendingHomeworkPhotos.length + ungradedHomeworkRecords.length}
                </p>
              </div>
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5">
                <p className="text-xs text-slate-500 dark:text-slate-400">امتحانات وتسميع</p>
                <p className="mt-1 text-2xl font-display font-bold tabular-nums">
                  {examsNeedingReview.length + pendingRecitationCount}
                </p>
              </div>
            </div>

            {/* Executive Progress Strip: Today Attendance Completion + Monthly Financial Collection */}
            <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2">
                <div className="flex items-center justify-between gap-2">
                  <span className="font-bold text-slate-800 dark:text-slate-100">
                    اكتمال رصد حضور اليوم
                  </span>
                  <span className="font-mono font-bold tabular-nums text-[#C89B3C]">
                    {todayAttendance.length} / {expectedTodayStudentsCount} ({todayAttendanceProgressPct}%)
                  </span>
                </div>
                <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-emerald-600 dark:bg-emerald-500 transition-all duration-300"
                    style={{ width: `${todayAttendanceProgressPct}%` }}
                  />
                </div>
              </div>

              {isSectionPermitted('payments') && (
                <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2">
                  <div className="flex items-center justify-between gap-2">
                    <span className="font-bold text-slate-800 dark:text-slate-100">
                      التحصيل الشهري ({currentMonthKey})
                    </span>
                    <div className="flex items-center gap-2">
                      <span className="font-mono font-bold tabular-nums text-[#C89B3C]">
                        {monthlyCollectionPulse.collected.toLocaleString('ar-EG')} /{' '}
                        {monthlyCollectionPulse.expectedFromStudents.toLocaleString('ar-EG')} ج.م (
                        {monthlyCollectionPulse.pct}%)
                      </span>
                      <button
                        type="button"
                        onClick={() => trackedNavigate('payments')}
                        className="text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37] hover:underline whitespace-nowrap"
                      >
                        التحصيل ←
                      </button>
                    </div>
                  </div>
                  <div className="h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-[#C89B3C] transition-all duration-300"
                      style={{ width: `${monthlyCollectionPulse.pct}%` }}
                    />
                  </div>
                </div>
              )}
            </div>

            {todaySlots.length === 0 ? (
              <div className="py-4 text-center text-xs text-slate-500 dark:text-slate-400 border-t border-slate-100 dark:border-slate-800 space-y-2">
                <p>لا توجد حصص مجدولة ليوم {todayArabicDay} في الجدول الأسبوعي.</p>
                {activeGroups.length > 0 && (
                  <button
                    type="button"
                    onClick={() =>
                      setLiveSessionTarget({ open: true, slot: null, group: activeGroups[0] })
                    }
                    className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C] px-3 py-1.5 font-bold text-[#C89B3C]"
                  >
                    <Play className="w-3.5 h-3.5" />
                    <span>إدارة حصة مخصصة لإحدى المجموعات</span>
                  </button>
                )}
              </div>
            ) : (
              <div className="divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                {todaySlots.map((slot) => {
                  const slotGroupStudents = activeStudents.filter((s) => s.groupIds.includes(slot.groupId));
                  const slotTodayRecords = todayAttendance.filter((a) => a.groupId === slot.groupId);
                  const slotPresent = slotTodayRecords.filter((a) => a.status === 'present' || a.status === 'late').length;
                  const sMin = parseMinutes(slot.startTime);
                  const eMin = parseMinutes(slot.endTime);

                  let statusText = 'قادمة';
                  let statusTone = 'text-[#C89B3C]';
                  if (sMin >= 0 && eMin >= 0) {
                    if (nowMinutes >= sMin && nowMinutes <= eMin) {
                      statusText = 'جارية الآن';
                      statusTone = 'text-emerald-600 dark:text-emerald-400';
                    } else if (nowMinutes > eMin) {
                      if (slotTodayRecords.length > 0) {
                        statusText = 'انتهت · مكتملة';
                        statusTone = 'text-emerald-600 dark:text-emerald-400';
                      } else {
                        statusText = 'انتهت · لم تُستكمل بياناتها';
                        statusTone = 'text-amber-600 dark:text-amber-400';
                      }
                    }
                  }

                  const slotGroup = groups.find((g) => g.id === slot.groupId) || null;

                  return (
                    <div key={slot.id} className="py-3 flex flex-col sm:flex-row sm:items-center justify-between gap-3">
                      <div className="min-w-0 space-y-0.5">
                        <div className="flex items-center gap-2 text-xs">
                          <span className={`font-bold ${statusTone}`}>{statusText}</span>
                          <span className="text-slate-400">·</span>
                          <span className="font-bold text-slate-900 dark:text-white truncate">
                            {slot.groupName}
                          </span>
                        </div>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums">
                          {slot.subject} · {slot.grade} · {slotGroupStudents.length} طالب
                          {slotTodayRecords.length > 0
                            ? ` · رُصد ${slotTodayRecords.length} (${slotPresent} حضور)`
                            : ' · لم يُرصد الحضور بعد'}
                        </p>
                      </div>
                      <div className="flex items-center gap-2 shrink-0">
                        <span className="text-xs font-mono tabular-nums text-slate-700 dark:text-slate-200">
                          {slot.startTime} - {slot.endTime}
                        </span>
                        <button
                          type="button"
                          onClick={() =>
                            setLiveSessionTarget({ open: true, slot, group: slotGroup })
                          }
                          className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-2 text-xs font-bold whitespace-nowrap min-h-[38px]"
                        >
                          <Play className="w-3.5 h-3.5" />
                          <span>ابدأ الحصة</span>
                        </button>
                      </div>
                    </div>
                  );
                })}
              </div>
            )}
          </div>
        );

      // §5 Student Follow-up Region
      case 'student_followup':
        return (
          <StudentFollowupRegion
            students={students}
            groups={groups}
            attendance={attendance}
            evaluations={evaluations}
            attempts={attempts}
            homeworkSubmissions={homeworkSubmissions}
            onNavigate={trackedNavigate}
          />
        );

      // §6 Quick Create Center
      case 'quick_create':
        return (
          <QuickCreateRegion
            libraryItems={libraryItems}
            questionBank={questionBank}
            exams={exams}
            onNavigate={trackedNavigate}
            onRunQuickReport={() => trackedNavigate('results')}
            notify={notify}
          />
        );

      // §7 Smart Platform Assistant Hub (Direct Arabic Command Input + Shortcuts + Status)
      case 'ai_hub':
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <div className="flex flex-col lg:flex-row lg:items-center justify-between gap-4">
              <div className="space-y-1">
                <div className="flex items-center gap-2 text-xs font-bold text-[#C89B3C]">
                  <Sparkles className="w-4 h-4" />
                  <span>مركز المساعد التشغيلي والذكاء التعليمي</span>
                  <span className="text-slate-400">·</span>
                  <span className="text-emerald-600 dark:text-emerald-400">
                    يعمل محلياً دون إنترنت
                  </span>
                </div>
                <h3 className="text-base sm:text-lg font-display font-bold text-slate-900 dark:text-white">
                  نفّذ أوامرك التعليمية والإدارية مباشرة بالعربية
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 tabular-nums">
                  المكتبة: {libraryItems.length} ملف · بنك الأسئلة: {questionBank.length} سؤال · المراجعات المطلوبة: {examsNeedingReview.length + pendingHomeworkPhotos.length}
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => (onOpenSmartAssistant ? onOpenSmartAssistant() : trackedNavigate('ai_assistant'))}
                  className="rounded-xl bg-[#C89B3C] hover:bg-[#b88b2e] text-[#0A192F] px-4 py-2.5 text-xs font-bold min-h-[40px]"
                >
                  فتح المساعد الكامل
                </button>
                <button
                  type="button"
                  onClick={() => trackedNavigate('ai_assistant')}
                  className="rounded-xl border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3.5 py-2.5 text-xs font-semibold min-h-[40px]"
                >
                  استوديو المعلم
                </button>
              </div>
            </div>

            <form
              onSubmit={(e) => {
                e.preventDefault();
                if (!quickAiInput.trim()) return;
                const cmd = quickAiInput.trim();
                setQuickAiInput('');
                if (onOpenSmartAssistant) onOpenSmartAssistant(cmd);
                else trackedNavigate('ai_assistant');
              }}
              className="flex items-center gap-2"
            >
              <input
                type="text"
                value={quickAiInput}
                onChange={(e) => setQuickAiInput(e.target.value)}
                placeholder="اكتب أمراً للمساعد الآن (مثال: سجل حضور محمد علي وأحمد حسن، أو اعمل تقرير الغياب)..."
                className="flex-1 rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-4 py-2.5 text-xs text-slate-900 dark:text-white outline-none focus:border-[#C89B3C] min-h-[42px]"
              />
              <button
                type="submit"
                disabled={!quickAiInput.trim()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2.5 text-xs font-bold disabled:opacity-40 min-h-[42px]"
              >
                <Send className="w-3.5 h-3.5" />
                <span>تنفيذ</span>
              </button>
            </form>

            {assistantFavorites.length > 0 && (
              <div className="flex flex-wrap items-center gap-1.5 text-[11px]">
                <span className="font-bold text-slate-500">أوامر متكررة:</span>
                {assistantFavorites.slice(0, 5).map((fav) => (
                  <button
                    key={fav.id}
                    type="button"
                    onClick={() =>
                      onOpenSmartAssistant ? onOpenSmartAssistant(fav.command) : trackedNavigate('ai_assistant')
                    }
                    className="rounded-lg border border-slate-200 dark:border-slate-700 px-2.5 py-1 hover:border-[#C89B3C] text-slate-700 dark:text-slate-200"
                  >
                    {fav.label}
                  </button>
                ))}
              </div>
            )}
          </div>
        );

      // §9 Deduplicated Alerts & Persistent Tasks
      case 'alerts_tasks':
        return (
          <AlertsAndTasksRegion
            alerts={deduplicatedAlerts}
            alertStates={alertStates}
            onUpdateAlertState={handleUpdateAlertState}
            onResetAlertStates={() => setAlertStates({})}
            tasks={tasks}
            onSaveTask={handleSaveTask}
            onDeleteTask={handleDeleteTask}
            onNavigate={trackedNavigate}
            onOpenSmartAssistant={onOpenSmartAssistant}
          />
        );

      // §8 Recent Activity & Action Stream
      case 'recent_work':
        return (
          <div className="grid grid-cols-1 lg:grid-cols-12 gap-6">
            <div className="lg:col-span-8 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  آخر الأعمال والنشاطات والعمليات
                </h3>
                <div className="flex flex-wrap items-center gap-2">
                  <input
                    type="text"
                    value={recentSearch}
                    onChange={(e) => setRecentSearch(e.target.value)}
                    placeholder="بحث في السجل..."
                    className="rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-2.5 py-1 text-xs text-slate-900 dark:text-white outline-none focus:border-[#C89B3C]"
                  />
                  <div className="flex items-center gap-1 p-1 rounded-lg bg-slate-100 dark:bg-slate-800/80 text-[11px]">
                    {(
                      [
                        { id: 'all', label: 'الكل' },
                        { id: 'exams', label: 'الامتحانات' },
                        { id: 'library', label: 'المكتبة' },
                        { id: 'students', label: 'الطلاب' },
                        { id: 'assistant', label: 'المساعد' },
                        { id: 'issues', label: 'معلقة/فاشلة' },
                      ] as const
                    ).map((tab) => (
                      <button
                        key={tab.id}
                        type="button"
                        onClick={() => setRecentTab(tab.id)}
                        className={`px-2 py-1 rounded-md font-semibold transition-colors ${
                          recentTab === tab.id
                            ? 'bg-white dark:bg-[#0D1B30] text-slate-900 dark:text-white shadow-sm'
                            : 'text-slate-500 dark:text-slate-400'
                        }`}
                      >
                        {tab.label}
                      </button>
                    ))}
                  </div>
                </div>
              </div>

              {recentWorks.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400 space-y-2">
                  <FolderOpen className="w-7 h-7 mx-auto opacity-40" />
                  <p>لا توجد أعمال أو سجلات مطابقة في هذا التصنيف.</p>
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800">
                  {recentWorks.map((item) => (
                    <div key={item.id} className="py-3 flex items-center justify-between gap-3">
                      <div className="min-w-0">
                        <p className="text-xs sm:text-sm font-bold text-slate-900 dark:text-white truncate">
                          {item.title}
                        </p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                          <span className={item.kind === 'issues' ? 'text-red-600 dark:text-red-400 font-bold' : ''}>
                            {item.kindLabel}
                          </span>{' '}
                          · {item.meta}
                          {item.dateIso ? ` · ${item.dateIso.slice(0, 10)}` : ''}
                        </p>
                      </div>
                      <button
                        type="button"
                        onClick={() => trackedNavigate(item.target, item.subAction)}
                        className="rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-[11px] font-semibold whitespace-nowrap shrink-0"
                      >
                        فتح ومتابعة
                      </button>
                    </div>
                  ))}
                </div>
              )}
            </div>

            <div className="lg:col-span-4 rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
              <div className="flex items-center justify-between">
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  أحدث سجلات التدقيق والإعلانات
                </h3>
                <button
                  type="button"
                  onClick={() => trackedNavigate('announcements')}
                  className="text-xs font-semibold text-[#C89B3C] hover:underline"
                >
                  الإعلانات
                </button>
              </div>
              {auditLogs.length === 0 && announcements.length === 0 ? (
                <div className="py-10 text-center text-xs text-slate-500 dark:text-slate-400">
                  لا توجد أنشطة مسجلة حتى الآن.
                </div>
              ) : (
                <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                  {auditLogs.slice(0, 6).map((log) => (
                    <div key={log.id} className="py-2.5 flex items-start justify-between gap-2">
                      <span className="text-slate-700 dark:text-slate-200 leading-relaxed">
                        {log.summary}
                      </span>
                      <span className="text-[10px] text-slate-400 tabular-nums shrink-0">
                        {log.createdAt ? log.createdAt.slice(5, 10) : ''}
                      </span>
                    </div>
                  ))}
                  {auditLogs.length === 0 &&
                    announcements.slice(0, 4).map((a) => (
                      <div key={a.id} className="py-2.5">
                        <p className="font-semibold text-slate-800 dark:text-slate-100 truncate">
                          {a.title}
                        </p>
                        <p className="text-[11px] text-slate-500">{a.category}</p>
                      </div>
                    ))}
                </div>
              )}
            </div>
          </div>
        );

      // §10 Dynamic Analytics Panel
      case 'analytics':
        return (
          <DashboardAnalyticsPanel
            students={students}
            groups={groups}
            attendance={attendance}
            payments={payments}
            expenses={expenses}
            exams={exams}
            attempts={attempts}
            libraryItems={libraryItems}
            questionBank={questionBank}
            auditLogs={auditLogs}
            initialChartMode={analyticsChartMode}
            onChangeChartMode={(m) => setAnalyticsChartMode(m)}
            onNavigate={trackedNavigate}
          />
        );

      // §16 Smart Calendar
      case 'smart_calendar':
        return (
          <SmartCalendarRegion
            schedule={schedule}
            exams={exams}
            remedialAssignments={remedialAssignments}
            tasks={tasks}
            onNavigate={trackedNavigate}
          />
        );

      // §11 Customizable Shortcuts & Usage-based Suggestions
      case 'favorites': {
        const sortedShortcuts = [...customShortcuts].sort((a, b) => a.order - b.order);
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  الاختصارات المخصصة والوصول السريع
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  أضف اختصارات لصفحات المنصة أو أوامر مباشرة للمساعد مع تخصيص الأيقونة واللون
                </p>
              </div>
              <button
                type="button"
                onClick={() => openShortcutCreator()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3.5 py-2 text-xs font-bold min-h-[38px]"
              >
                <Plus className="w-3.5 h-3.5" />
                <span>إضافة اختصار مخصص</span>
              </button>
            </div>

            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-6 gap-3">
              {sortedShortcuts
                .filter(
                  (s) =>
                    !s.hidden &&
                    (s.kind === 'assistant_command'
                      ? isSectionPermitted('ai_assistant')
                      : !s.targetSection || isSectionPermitted(s.targetSection as NavSection))
                )
                .map((sc) => {
                  const Icon = ICON_MAP[sc.iconKey] || Pin;
                  return (
                    <div
                      key={sc.id}
                      className="group relative rounded-xl border border-slate-200 dark:border-slate-800 hover:border-[#C89B3C] p-3.5 transition-colors flex flex-col justify-between gap-2"
                    >
                      <button
                        type="button"
                        onClick={() => {
                          if (sc.kind === 'assistant_command' && sc.assistantCommand) {
                            if (onOpenSmartAssistant) onOpenSmartAssistant(sc.assistantCommand);
                            else trackedNavigate('ai_assistant');
                          } else if (sc.targetSection) {
                            trackedNavigate(sc.targetSection as NavSection, sc.subAction);
                          }
                        }}
                        className="text-right space-y-1.5 w-full"
                      >
                        <div className="flex items-center justify-between gap-2">
                          <span
                            className="w-7 h-7 rounded-lg flex items-center justify-center text-white shrink-0"
                            style={{ backgroundColor: sc.colorHex || '#C89B3C' }}
                          >
                            <Icon className="w-4 h-4" />
                          </span>
                          <span className="text-[10px] text-slate-400">
                            {sc.category === 'session'
                              ? 'الحصة'
                              : sc.category === 'content'
                              ? 'المحتوى'
                              : sc.category === 'students'
                              ? 'الطلاب'
                              : sc.category === 'reports'
                              ? 'التقارير'
                              : 'المساعد'}
                          </span>
                        </div>
                        <p className="text-xs font-bold text-slate-900 dark:text-white truncate">{sc.label}</p>
                        <p className="text-[11px] text-slate-500 dark:text-slate-400 truncate">{sc.desc}</p>
                      </button>
                      <div className="flex items-center justify-end gap-1 pt-1 border-t border-slate-100 dark:border-slate-800 text-[10px]">
                        <button
                          type="button"
                          onClick={() => openShortcutCreator(sc)}
                          className="text-slate-400 hover:text-[#C89B3C] px-1"
                        >
                          تعديل
                        </button>
                        <button
                          type="button"
                          onClick={() =>
                            setCustomShortcuts((p) => p.filter((item) => item.id !== sc.id))
                          }
                          className="text-slate-400 hover:text-red-500 px-1"
                        >
                          حذف
                        </button>
                      </div>
                    </div>
                  );
                })}
            </div>

            {suggestedShortcuts.length > 0 && (
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 flex flex-wrap items-center justify-between gap-3 text-xs">
                <span className="font-bold text-slate-600 dark:text-slate-300 flex items-center gap-1.5">
                  <TrendingUp className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>مقترحات غير ملزمة بناءً على استخدامك:</span>
                </span>
                <div className="flex flex-wrap items-center gap-2">
                  {suggestedShortcuts.map((sug) => (
                    <div
                      key={sug.target}
                      className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-2.5 py-1"
                    >
                      <button
                        type="button"
                        onClick={() => trackedNavigate(sug.target)}
                        className="font-semibold text-slate-800 dark:text-slate-100 hover:text-[#C89B3C]"
                      >
                        {sug.label}
                      </button>
                      <button
                        type="button"
                        onClick={() =>
                          setCustomShortcuts((prev) => [
                            ...prev,
                            {
                              id: makeId('sc'),
                              label: sug.label,
                              desc: sug.desc,
                              category: sug.category,
                              kind: 'section',
                              targetSection: sug.target,
                              iconKey: sug.iconKey,
                              colorHex: sug.colorHex,
                              order: prev.length,
                            },
                          ])
                        }
                        className="text-[10px] font-bold text-[#C89B3C] hover:underline"
                      >
                        تثبيت
                      </button>
                    </div>
                  ))}
                </div>
              </div>
            )}
          </div>
        );
      }

      // §15, §17, §18, §23 Personal Workspace + Recent Files + Quick 9 Reports + Achievements
      case 'workspace_reports_achievements':
        return (
          <WorkspaceFilesReportsAchievementsRegion
            assistantContext={assistantContext}
            exams={exams}
            libraryItems={libraryItems}
            questionBank={questionBank}
            groupLeaderboard={groupLeaderboard}
            achievementsList={achievementsList}
            pointRewards={pointRewards}
            remedialAssignments={remedialAssignments}
            liveQuizSessions={liveQuizSessions}
            teacherName={settings?.teacherName || userDisplayName}
            animationsEnabled={animationsEnabled}
            onNavigate={trackedNavigate}
          />
        );

      // §12 & §20 System Health, Storage, Verified Save & Backup Center
      case 'system_health':
        return (
          <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
            <div className="flex flex-wrap items-center justify-between gap-3">
              <div>
                <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                  حالة النظام والحفظ المحلي والمزامنة
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                  متابعة حقيقية لتأكيدات IndexedDB، التخزين المحلي، تشخيص التعارضات، والنسخ الاحتياطي
                </p>
              </div>
              <div className="flex flex-wrap items-center gap-2">
                {isOnline && onManualSync && (
                  <button
                    type="button"
                    onClick={handleSyncTrigger}
                    disabled={syncingNow}
                    className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 text-xs font-semibold disabled:opacity-50"
                  >
                    <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                    <span>مزامنة الآن</span>
                  </button>
                )}
                <button
                  type="button"
                  onClick={() => setSystemHealthModalOpen(true)}
                  className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3.5 py-1.5 text-xs font-bold"
                >
                  مركز الفحص والنسخ الاحتياطي
                </button>
              </div>
            </div>

            <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-4 text-xs">
              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>مساحة التخزين المحلية</span>
                  <HardDrive className="w-4 h-4 text-[#C89B3C]" />
                </div>
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                  {storageInfo
                    ? `${storageInfo.usageMb} م.ب مستخدمة`
                    : `${idbSnapshotsCount} لقطات محلية`}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {storageInfo ? `السعة المتاحة: ${storageInfo.quotaMb.toLocaleString('ar-EG')} م.ب` : 'IndexedDB نشط'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>تأكيد الحفظ المحلي والمزامنة</span>
                  <Database className="w-4 h-4 text-[#C89B3C]" />
                </div>
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white tabular-nums">
                  {verifiedSaveInfo
                    ? `محفوظ (${new Date(verifiedSaveInfo.savedAt).toLocaleTimeString('ar-EG', { hour: '2-digit', minute: '2-digit' })})`
                    : formattedLastSync}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {verifiedSaveInfo ? verifiedSaveInfo.label : `${idbSnapshotsCount} مخازن مهيأة`}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>الاتصال والمزامنة</span>
                  {isOnline ? (
                    <Cloud className="w-4 h-4 text-emerald-600" />
                  ) : (
                    <CloudOff className="w-4 h-4 text-amber-600" />
                  )}
                </div>
                <p
                  className={`font-display font-bold text-sm ${
                    isOnline ? 'text-emerald-700 dark:text-emerald-400' : 'text-amber-700 dark:text-amber-400'
                  }`}
                >
                  {isOnline ? 'متصل بالسحابة' : 'وضع العمل المحلي (Offline)'}
                </p>
                <p className="text-[11px] text-slate-500 tabular-nums">
                  {pendingOps.length > 0
                    ? `${pendingOps.length} عملية بانتظار المزامنة`
                    : 'جميع التعديلات متزامنة'}
                </p>
              </div>

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-1">
                <div className="flex items-center justify-between text-slate-500 dark:text-slate-400">
                  <span>المساعد المحلي والذكاء</span>
                  <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                </div>
                <p className="font-display font-bold text-sm text-slate-900 dark:text-white">
                  المحرك المحلي نشط (بدون نت)
                </p>
                <p className="text-[11px] text-slate-500">
                  {!isOnline
                    ? 'سحابة الذكاء: أوفلاين'
                    : aiHealth.aiConfigured
                    ? 'سحابة الذكاء: متاحة'
                    : 'سحابة الذكاء: غير مُعدة'}
                </p>
              </div>
            </div>
          </div>
        );

      default:
        return null;
    }
  };

  const visibleOrderedRegions = useMemo(
    () =>
      regionOrder.filter((id) => {
        if (hiddenRegions.includes(id)) return false;
        if (displayMode === 'focus') return FOCUS_ALLOWED.has(id);
        if (displayMode === 'compact') return COMPACT_ALLOWED.has(id);
        return true;
      }),
    [regionOrder, hiddenRegions, displayMode]
  );

  return (
    <div className={densitySpacingClass}>
      {/* Luxury Executive "Daily Pulse" Banner */}
      <div className="rounded-2xl border border-[#C89B3C]/45 bg-[#0A192F] text-white p-4 sm:p-5 space-y-4">
        <div className="flex flex-wrap items-center justify-between gap-3">
          <div>
            <p className="text-[11px] font-bold text-[#FDE68A]/90">
              نبض اليوم — {todayArabicDay} ({todayIso})
            </p>
            <h2 className="text-base sm:text-lg font-display font-black text-white mt-0.5">
              ملخص سريع لأهم قرارات وإنجازات اليوم
            </h2>
          </div>
          <div className="grid grid-cols-2 sm:flex sm:flex-wrap items-center gap-2 text-[11px] sm:text-xs w-full sm:w-auto">
            <button
              type="button"
              onClick={() => setAutoProducerOpen(true)}
              className="col-span-2 sm:col-span-1 inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#D4AF37] text-[#0A192F] px-2.5 sm:px-3.5 py-2.5 sm:py-2 font-black hover:brightness-105 whitespace-nowrap shadow-sm min-w-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">إنتاج مذكرة A4 آلية (2027)</span>
            </button>
            <button
              type="button"
              onClick={() => setLessonHubOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-emerald-600 text-white px-2.5 sm:px-3.5 py-2.5 sm:py-2 font-black hover:bg-emerald-700 whitespace-nowrap shadow-sm min-w-0"
            >
              <Wand2 className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">لصق درس (الكل بضغطة)</span>
            </button>
            <button
              type="button"
              onClick={() => setSocialStudioOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-2.5 sm:px-3 py-2.5 sm:py-2 font-black hover:bg-[#D4AF37] whitespace-nowrap min-w-0"
            >
              <Sparkles className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">استوديو السوشيال ميديا</span>
            </button>
            <button
              type="button"
              onClick={() => setMindMapOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-white/10 text-[#FDE68A] border border-[#D4AF37]/40 px-2.5 sm:px-3 py-2.5 sm:py-2 font-bold hover:bg-white/15 whitespace-nowrap min-w-0"
            >
              <GitBranch className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">مقارنات وخرائط ذهنية</span>
            </button>
            <button
              type="button"
              onClick={() => setCallsTodayOpen(true)}
              className="inline-flex items-center justify-center gap-1.5 rounded-xl bg-rose-600/90 text-white px-2.5 sm:px-3 py-2.5 sm:py-2 font-bold hover:bg-rose-600 whitespace-nowrap min-w-0"
            >
              <PhoneCall className="w-3.5 h-3.5 shrink-0" />
              <span className="truncate">يحتاجون مكالمة اليوم</span>
            </button>
          </div>
        </div>

        <div className="grid grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5">
            <span className="text-[11px] text-slate-300 block">حصص اليوم</span>
            <strong className="text-lg font-black text-[#FDE68A] tabular-nums">{todaySlots.length}</strong>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5">
            <span className="text-[11px] text-slate-300 block">غياب اليوم</span>
            <strong className="text-lg font-black text-rose-300 tabular-nums">{absentToday}</strong>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5">
            <span className="text-[11px] text-slate-300 block">واجبات بانتظار التصحيح</span>
            <strong className="text-lg font-black text-amber-300 tabular-nums">{pendingHomeworkPhotos.length}</strong>
          </div>
          <div className="rounded-xl bg-white/5 border border-white/10 px-3.5 py-2.5 min-w-0">
            <span className="text-[11px] text-slate-300 block">أقرب امتحان</span>
            <strong className="text-sm font-black text-emerald-300 truncate block">
              {nextExam ? nextExam.title : 'لا يوجد امتحان قريب'}
            </strong>
          </div>
        </div>
      </div>

      {/* Calm Weekly Backup Reminder */}
      {needsBackupReminder && (
        <div className="flex flex-wrap items-center justify-between gap-2.5 rounded-xl border border-amber-300/70 dark:border-amber-500/35 bg-amber-50/90 dark:bg-amber-950/30 px-3.5 py-2.5 text-xs">
          <div className="flex items-center gap-2 min-w-0 text-amber-950 dark:text-amber-100">
            <HardDrive className="w-4 h-4 text-amber-600 dark:text-amber-400 shrink-0" />
            <span className="font-bold">
              {daysSinceLastBackup === null
                ? 'تذكير أسبوعي: لم يتم تنزيل نسخة احتياطية من جهازك بعد.'
                : `تذكير أسبوعي: مرّ ${daysSinceLastBackup} يومًا منذ آخر نسخة احتياطية.`}
            </span>
          </div>
          <div className="flex items-center gap-2 shrink-0">
            <button
              type="button"
              onClick={() => trackedNavigate('settings', 'backup')}
              className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-black hover:opacity-90 whitespace-nowrap"
            >
              تنزيل نسخة احتياطية الآن
            </button>
            <button
              type="button"
              onClick={() => setBackupReminderDismissed(true)}
              aria-label="إخفاء التذكير"
              title="إخفاء التذكير لهذه الجلسة"
              className="p-1 rounded-lg text-amber-800/70 dark:text-amber-200/70 hover:bg-amber-200/50 dark:hover:bg-amber-900/40"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          </div>
        </div>
      )}

      {/* Top Home Command Bar (§13, §14, §19, §21, §22, §24) */}
      <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-3.5 sm:p-4 space-y-3">
        <div className="flex flex-wrap items-center justify-between gap-3">
          {/* Unified Home Search (§14) */}
          <div className="relative flex-1 min-w-[220px] max-w-md">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 top-1/2 -translate-y-1/2" />
            <input
              type="text"
              value={homeSearchQuery}
              onChange={(e) => setHomeSearchQuery(e.target.value)}
              placeholder="بحث شامل بالرئيسية: طالب، مجموعة، امتحان، مذكرة..."
              className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pr-9 pl-8 py-2 text-xs text-slate-900 dark:text-white outline-none focus:border-[#C89B3C] min-h-[38px]"
            />
            {homeSearchQuery && (
              <button
                type="button"
                onClick={() => setHomeSearchQuery('')}
                className="absolute left-2.5 top-1/2 -translate-y-1/2 text-slate-400 hover:text-slate-600"
                aria-label="مسح البحث"
              >
                <X className="w-3.5 h-3.5" />
              </button>
            )}
          </div>

          {/* Display Modes (§22) & Action Tools */}
          <div className="flex flex-wrap items-center gap-2 text-xs">
            <div className="flex items-center gap-1 p-1 rounded-xl bg-slate-100 dark:bg-slate-800/80">
              {(
                [
                  { id: 'full', label: 'كامل' },
                  { id: 'compact', label: 'مختصر' },
                  { id: 'focus', label: 'التركيز' },
                ] as const
              ).map((m) => (
                <button
                  key={m.id}
                  type="button"
                  onClick={() => setDisplayMode(m.id)}
                  className={`px-2.5 py-1 rounded-lg font-bold transition-colors ${
                    displayMode === m.id
                      ? 'bg-white dark:bg-[#0D1B30] text-slate-900 dark:text-white shadow-sm'
                      : 'text-slate-500 dark:text-slate-400'
                  }`}
                >
                  {m.label}
                </button>
              ))}
            </div>

            <button
              type="button"
              onClick={() => setSystemHealthModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] min-h-[38px]"
              title="حالة الحفظ المحلي والمزامنة والتشخيص"
            >
              <CheckCircle2
                className={`w-3.5 h-3.5 ${
                  verifiedSaveInfo ? 'text-emerald-600 dark:text-emerald-400' : 'text-[#C89B3C]'
                }`}
              />
              <span className="hidden sm:inline">
                {verifiedSaveInfo ? 'محفوظ محلياً (IndexedDB)' : 'صحة النظام'}
              </span>
            </button>

            <button
              type="button"
              onClick={() => setNotificationModalOpen(true)}
              className="relative inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] min-h-[38px]"
            >
              <Bell className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>الإشعارات</span>
              {deduplicatedAlerts.length > 0 && (
                <span className="tabular-nums font-bold text-red-600 dark:text-red-400">
                  ({deduplicatedAlerts.length})
                </span>
              )}
            </button>

            {isOwner && !readOnlyDemo && (
              <button
                type="button"
                onClick={() => setInviteModalOpen(true)}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/20 text-amber-900 dark:text-[#D4AF37] px-3 py-1.5 font-bold hover:bg-amber-100/80 min-h-[38px]"
                title="توليد ونسخ وتجربة رابط الدعوة للمنصة"
              >
                <Link2 className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>رابط الدعوة</span>
              </button>
            )}

            {isSectionPermitted('teacher_diploma') && (
              <button
                type="button"
                onClick={() => trackedNavigate('teacher_diploma')}
                className="inline-flex items-center gap-1.5 rounded-xl border border-[#C89B3C]/60 bg-[#0A192F] text-[#D4AF37] px-3 py-1.5 font-bold hover:opacity-95 min-h-[38px]"
                title="مساحتك الخاصة للدبلومة التربوية والبابل شيت"
              >
                <GraduationCap className="w-3.5 h-3.5" />
                <span>ركني التربوي</span>
                {diplomaActiveMistakesCount > 0 && (
                  <span className="rounded-md bg-amber-500 text-[#0A192F] px-1.5 py-0.5 text-[10px] tabular-nums">
                    {diplomaActiveMistakesCount}
                  </span>
                )}
              </button>
            )}

            <button
              type="button"
              onClick={() => setHelpModalOpen(true)}
              className="inline-flex items-center gap-1.5 rounded-xl border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C] min-h-[38px]"
              title="الدليل التفاعلي"
            >
              <HelpCircle className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span className="hidden md:inline">مساعدة</span>
            </button>

            <button
              type="button"
              onClick={() => setCustomizingLayout((c) => !c)}
              className={`inline-flex items-center gap-1.5 rounded-xl border px-3 py-1.5 font-bold transition-colors min-h-[38px] ${
                customizingLayout
                  ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                  : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]'
              }`}
            >
              <SlidersHorizontal className="w-3.5 h-3.5 text-[#C89B3C]" />
              <span>{customizingLayout ? 'إنهاء التخصيص' : 'تخصيص الواجهة'}</span>
            </button>
          </div>
        </div>

        {/* Categorized Unified Home Search Results (§14) */}
        {homeSearchResults && (
          <div className="rounded-xl border border-[#C89B3C]/40 bg-slate-50 dark:bg-slate-900/60 p-3 grid grid-cols-1 md:grid-cols-4 gap-3 text-xs">
            <div>
              <p className="font-bold text-[#C89B3C] mb-1">الطلاب ({homeSearchResults.students.length})</p>
              {homeSearchResults.students.length === 0 ? (
                <p className="text-slate-400">لا يوجد</p>
              ) : (
                homeSearchResults.students.map((s) => (
                  <button
                    key={s.id}
                    type="button"
                    onClick={() => {
                      setHomeSearchQuery('');
                      trackedNavigate('students');
                    }}
                    className="block w-full text-right py-1 hover:text-[#C89B3C] truncate"
                  >
                    {s.fullName} · {s.grade}
                  </button>
                ))
              )}
            </div>
            <div>
              <p className="font-bold text-[#C89B3C] mb-1">المجموعات ({homeSearchResults.groups.length})</p>
              {homeSearchResults.groups.length === 0 ? (
                <p className="text-slate-400">لا يوجد</p>
              ) : (
                homeSearchResults.groups.map((g) => (
                  <button
                    key={g.id}
                    type="button"
                    onClick={() => {
                      setHomeSearchQuery('');
                      trackedNavigate('students');
                    }}
                    className="block w-full text-right py-1 hover:text-[#C89B3C] truncate"
                  >
                    {g.name} · {g.subject}
                  </button>
                ))
              )}
            </div>
            <div>
              <p className="font-bold text-[#C89B3C] mb-1">الامتحانات ({homeSearchResults.exams.length})</p>
              {homeSearchResults.exams.length === 0 ? (
                <p className="text-slate-400">لا يوجد</p>
              ) : (
                homeSearchResults.exams.map((ex) => (
                  <button
                    key={ex.id}
                    type="button"
                    onClick={() => {
                      setHomeSearchQuery('');
                      trackedNavigate('exams', 'exams');
                    }}
                    className="block w-full text-right py-1 hover:text-[#C89B3C] truncate"
                  >
                    {ex.title}
                  </button>
                ))
              )}
            </div>
            <div>
              <p className="font-bold text-[#C89B3C] mb-1">المكتبة ({homeSearchResults.library.length})</p>
              {homeSearchResults.library.length === 0 ? (
                <p className="text-slate-400">لا يوجد</p>
              ) : (
                homeSearchResults.library.map((l) => (
                  <button
                    key={l.id}
                    type="button"
                    onClick={() => {
                      setHomeSearchQuery('');
                      trackedNavigate('library');
                    }}
                    className="block w-full text-right py-1 hover:text-[#C89B3C] truncate"
                  >
                    {l.title}
                  </button>
                ))
              )}
            </div>
          </div>
        )}
      </div>

      {/* Layout Customizer & Named Presets Drawer (§19) */}
      {customizingLayout && (
        <div className="rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] p-5 space-y-5 text-xs">
          <div className="flex flex-wrap items-center justify-between gap-3">
            <div>
              <h3 className="text-sm font-display font-bold text-slate-900 dark:text-white">
                تخصيص الصفحة الرئيسية وحفظ القوالب
              </h3>
              <p className="text-slate-500 dark:text-slate-400">
                اسحب أي قسم أو استخدم الأسهم لإعادة الترتيب، وتحكم بالكثافة والحركة والقوالب
              </p>
            </div>
            <button
              type="button"
              onClick={resetDashboardLayout}
              className="inline-flex items-center gap-1.5 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 font-semibold hover:border-[#C89B3C]"
            >
              <RotateCcw className="w-3.5 h-3.5" />
              <span>استعادة الافتراضي</span>
            </button>
          </div>

          <div className="grid grid-cols-1 md:grid-cols-3 gap-4 border-t border-slate-100 dark:border-slate-800 pt-4">
            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-200 block">كثافة العرض</span>
              <div className="flex gap-1.5">
                {(
                  [
                    { id: 'compact', label: 'مكثف' },
                    { id: 'standard', label: 'قياسي' },
                    { id: 'spacious', label: 'واسع' },
                  ] as const
                ).map((d) => (
                  <button
                    key={d.id}
                    type="button"
                    onClick={() => setDensity(d.id)}
                    className={`flex-1 rounded-lg border px-2.5 py-1.5 font-semibold ${
                      density === d.id
                        ? 'border-[#C89B3C] bg-[#C89B3C]/10 text-[#C89B3C]'
                        : 'border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    {d.label}
                  </button>
                ))}
              </div>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-200 block">الحركة والتأثيرات</span>
              <button
                type="button"
                onClick={() => setAnimationsEnabled((a) => !a)}
                className="w-full rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 font-semibold text-right flex items-center justify-between"
              >
                <span>{animationsEnabled ? 'الحركة الانتقالية مفعّلة' : 'الحركة مخففة'}</span>
                <span className="text-[#C89B3C]">{animationsEnabled ? 'تشغيل' : 'إيقاف'}</span>
              </button>
            </div>

            <div className="space-y-1.5">
              <span className="font-bold text-slate-700 dark:text-slate-200 block">حفظ التخطيط كقالب مسمى</span>
              <div className="flex gap-1.5">
                <input
                  type="text"
                  value={newPresetName}
                  onChange={(e) => setNewPresetName(e.target.value)}
                  placeholder="اسم القالب الجديد..."
                  className="flex-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 text-slate-900 dark:text-white"
                />
                <button
                  type="button"
                  onClick={handleSaveCurrentAsPreset}
                  className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-1.5 font-bold inline-flex items-center gap-1"
                >
                  <Save className="w-3.5 h-3.5" />
                  <span>حفظ</span>
                </button>
              </div>
            </div>
          </div>

          <div className="space-y-1.5">
            <span className="font-bold text-slate-700 dark:text-slate-200 block">قوالب جاهزة ومحفوظة</span>
            <div className="flex flex-wrap gap-2">
              {[...BUILTIN_PRESETS, ...savedPresets].map((preset) => (
                <button
                  key={preset.id}
                  type="button"
                  onClick={() => applyPreset(preset)}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-3 py-1.5 font-semibold"
                >
                  {preset.name}
                </button>
              ))}
            </div>
          </div>

          <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-4 gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {regionOrder.map((id) => {
              const meta = REGION_META[id];
              const isHidden = hiddenRegions.includes(id);
              return (
                <button
                  key={id}
                  type="button"
                  onClick={() => toggleRegionVisibility(id)}
                  className={`flex items-center justify-between gap-2 rounded-xl border px-3 py-2 text-right transition-colors ${
                    isHidden
                      ? 'border-slate-200 dark:border-slate-800 opacity-60'
                      : 'border-[#C89B3C]/60 bg-[#C89B3C]/5 font-semibold text-slate-900 dark:text-white'
                  }`}
                >
                  <span className="truncate">
                    {meta.index}. {meta.title}
                  </span>
                  {isHidden ? (
                    <EyeOff className="w-3.5 h-3.5 shrink-0 text-slate-400" />
                  ) : (
                    <Eye className="w-3.5 h-3.5 shrink-0 text-[#C89B3C]" />
                  )}
                </button>
              );
            })}
          </div>
        </div>
      )}

      {/* Ordered Visible Regions */}
      {visibleOrderedRegions.map((id) => renderRegionWrapper(id, renderRegionContent(id)))}

      {/* Smart Early-Warning Radar & Executive Cross-Division Comparison */}
      {settings && isSectionPermitted('students') && (
        <SmartEarlyWarningRadar
          students={students}
          attempts={attempts}
          attendance={attendance}
          payments={payments}
          settings={settings}
          isOwner={isOwner}
          onNavigate={trackedNavigate}
        />
      )}

      {/* Dynamic Custom Bands Added via Assistant or Settings */}
      {settings && (settings.customBands?.length || 0) > 0 && (
        <CustomBandsManager
          compact
          settings={settings}
          onSaveSettings={async (nextSettings) => {
            await saveSettings(nextSettings);
            onPatchLocalState?.({ settings: nextSettings });
            if (onRefresh) await onRefresh();
          }}
          notify={(t, msg) => notify?.(t, msg)}
          onOpenSmartAssistant={onOpenSmartAssistant}
        />
      )}

      {/* Interactive KPI Detail Modal */}
      {activeKpiModal && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setActiveKpiModal(null)}
        >
          <div
            className="w-full max-w-lg rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl space-y-4"
            onClick={(e) => e.stopPropagation()}
          >
            <div className="flex items-center justify-between pb-3 border-b border-slate-100 dark:border-slate-800">
              <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                {activeKpiModal === 'students' && 'تفاصيل الطلاب النشطين'}
                {activeKpiModal === 'groups' && 'تفاصيل المجموعات'}
                {activeKpiModal === 'schedule' && 'تفاصيل الجدول الأسبوعي'}
                {activeKpiModal === 'exams' && 'تفاصيل الامتحانات'}
                {activeKpiModal === 'library' && 'تفاصيل المكتبة وبنك الأسئلة'}
                {activeKpiModal === 'results' && 'تفاصيل النتائج والتسليمات'}
              </h3>
              <button
                type="button"
                onClick={() => setActiveKpiModal(null)}
                className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600"
                aria-label="إغلاق"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="text-xs space-y-2.5 max-h-72 overflow-y-auto">
              {activeKpiModal === 'students' && (
                <>
                  {Object.keys(gradeCounts).length === 0 ? (
                    <p className="text-slate-500">لا يوجد طلاب مسجلون بعد.</p>
                  ) : (
                    Object.entries(gradeCounts).map(([grade, count]) => (
                      <div key={grade} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-semibold">{grade}</span>
                        <span className="tabular-nums font-bold">{count} طالب</span>
                      </div>
                    ))
                  )}
                </>
              )}

              {activeKpiModal === 'groups' &&
                (groups.length === 0 ? (
                  <p className="text-slate-500">لا توجد مجموعات مسجلة.</p>
                ) : (
                  groups.slice(0, 10).map((g) => (
                    <div key={g.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-semibold truncate">{g.name}</span>
                      <span className="tabular-nums text-slate-500 shrink-0">
                        {activeStudents.filter((s) => s.groupIds.includes(g.id)).length} طالب
                      </span>
                    </div>
                  ))
                ))}

              {activeKpiModal === 'schedule' &&
                (schedule.length === 0 ? (
                  <p className="text-slate-500">لم تُضف حصص في الجدول الأسبوعي بعد.</p>
                ) : (
                  DAYS_OF_WEEK.map((day) => {
                    const count = schedule.filter((s) => s.dayOfWeek === day).length;
                    return (
                      <div key={day} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                        <span className="font-semibold">{day}</span>
                        <span className="tabular-nums">{count} حصة</span>
                      </div>
                    );
                  })
                ))}

              {activeKpiModal === 'exams' &&
                (exams.length === 0 ? (
                  <p className="text-slate-500">لا توجد امتحانات منشأة بعد.</p>
                ) : (
                  exams.slice(0, 8).map((ex) => (
                    <div key={ex.id} className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                      <span className="font-semibold truncate">{ex.title}</span>
                      <span className="tabular-nums text-slate-500 shrink-0">
                        {ex.published ? 'منشور' : 'مسودة'} · {ex.totalMarks} درجة
                      </span>
                    </div>
                  ))
                ))}

              {activeKpiModal === 'library' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>ملفات ومذكرات المكتبة</span>
                    <span className="font-bold tabular-nums">{libraryItems.length}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>أسئلة بنك الأسئلة</span>
                    <span className="font-bold tabular-nums">{questionBank.length}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span>ملفات تحتاج استكمال تصنيف</span>
                    <span className="font-bold tabular-nums">{libraryItemsNeedingReview.length}</span>
                  </div>
                </div>
              )}

              {activeKpiModal === 'results' && (
                <div className="space-y-2">
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>إجمالي المحاولات المسلمة</span>
                    <span className="font-bold tabular-nums">{completedAttempts.length}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5 border-b border-slate-100 dark:border-slate-800">
                    <span>بانتظار مراجعة المعلم</span>
                    <span className="font-bold tabular-nums text-amber-600">{examsNeedingReview.length}</span>
                  </div>
                  <div className="flex items-center justify-between py-1.5">
                    <span>المتوسط العام للدرجات</span>
                    <span className="font-bold tabular-nums">{averageExamPct}%</span>
                  </div>
                </div>
              )}
            </div>

            <div className="flex items-center justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setActiveKpiModal(null)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 text-xs font-semibold"
              >
                إغلاق
              </button>
              <button
                type="button"
                onClick={() => {
                  const targetMap: Record<KpiDetailKey, NavSection> = {
                    students: 'students',
                    groups: 'students',
                    schedule: 'schedule_attendance',
                    exams: 'exams',
                    library: 'library',
                    results: 'results',
                  };
                  const target = targetMap[activeKpiModal];
                  setActiveKpiModal(null);
                  trackedNavigate(target);
                }}
                className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold"
              >
                الانتقال للقسم الكامل
              </button>
            </div>
          </div>
        </div>
      )}

      {/* Custom Shortcut Creator / Editor Modal (§11) */}
      {shortcutModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4 no-print"
          onClick={() => setShortcutModalOpen(false)}
        >
          <form
            onSubmit={handleSaveShortcut}
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-md rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-2xl space-y-4 text-xs"
          >
            <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
              <h4 className="font-display font-bold text-sm text-slate-900 dark:text-white">
                {editingShortcutId ? 'تعديل الاختصار المخصص' : 'إضافة اختصار مخصص جديد'}
              </h4>
              <button type="button" onClick={() => setShortcutModalOpen(false)} className="text-slate-400">
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="space-y-3">
              <div>
                <label className="font-bold block mb-1">اسم الاختصار</label>
                <input
                  type="text"
                  required
                  value={scLabel}
                  onChange={(e) => setScLabel(e.target.value)}
                  placeholder="مثال: رصد غياب أولى إعدادي"
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <div>
                <label className="font-bold block mb-1">وصف مختصر</label>
                <input
                  type="text"
                  value={scDesc}
                  onChange={(e) => setScDesc(e.target.value)}
                  placeholder="ملاحظة قصيرة..."
                  className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                />
              </div>

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">النوع</label>
                  <select
                    value={scKind}
                    onChange={(e) => setScKind(e.target.value as 'section' | 'assistant_command')}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="section">فتح صفحة بالمنصة</option>
                    <option value="assistant_command">تشغيل أمر بالمساعد</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">الفئة</label>
                  <select
                    value={scCategory}
                    onChange={(e) => setScCategory(e.target.value as DashboardShortcutCategory)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="session">الحصة</option>
                    <option value="content">المحتوى</option>
                    <option value="students">الطلاب</option>
                    <option value="reports">التقارير</option>
                    <option value="assistant">المساعد</option>
                  </select>
                </div>
              </div>

              {scKind === 'section' ? (
                <div>
                  <label className="font-bold block mb-1">الصفحة المستهدفة</label>
                  <select
                    value={scTargetSection}
                    onChange={(e) => setScTargetSection(e.target.value as NavSection)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    {isSectionPermitted('students') && (
                      <option value="students">الطلاب والمجموعات</option>
                    )}
                    {isSectionPermitted('divisions') && (
                      <option value="divisions">الأقسام التعليمية الذكية</option>
                    )}
                    {isSectionPermitted('schedule_attendance') && (
                      <option value="schedule_attendance">الجدول والحضور</option>
                    )}
                    {isSectionPermitted('payments') && (
                      <option value="payments">المدفوعات والمصروفات</option>
                    )}
                    {isSectionPermitted('exams') && (
                      <option value="exams">مصنع الامتحانات والاستوديو</option>
                    )}
                    {isSectionPermitted('question_bank') && (
                      <option value="question_bank">بنك الأسئلة</option>
                    )}
                    {isSectionPermitted('results') && (
                      <option value="results">محلل النتائج</option>
                    )}
                    {isSectionPermitted('library') && (
                      <option value="library">المكتبة التعليمية</option>
                    )}
                    {isSectionPermitted('ai_assistant') && (
                      <option value="ai_assistant">مساعد المعلم الذكي</option>
                    )}
                    {isSectionPermitted('announcements') && (
                      <option value="announcements">الإعلانات</option>
                    )}
                    {isSectionPermitted('settings') && (
                      <option value="settings">الإعدادات والنسخ</option>
                    )}
                    {isSectionPermitted('teacher_diploma') && (
                      <option value="teacher_diploma">ركن الدبلومة التربوية (خاص)</option>
                    )}
                    {isSectionPermitted('source_vault') && (
                      <option value="source_vault">أكواد المنصة والتصدير (ZIP)</option>
                    )}
                  </select>
                </div>
              ) : (
                <div>
                  <label className="font-bold block mb-1">الأمر العربي للمساعد</label>
                  <input
                    type="text"
                    required
                    value={scCommand}
                    onChange={(e) => setScCommand(e.target.value)}
                    placeholder="مثال: هاتلي تقرير الغياب الأسبوعي"
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  />
                </div>
              )}

              <div className="grid grid-cols-2 gap-2">
                <div>
                  <label className="font-bold block mb-1">الأيقونة</label>
                  <select
                    value={scIconKey}
                    onChange={(e) => setScIconKey(e.target.value)}
                    className="w-full rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-slate-900 dark:text-white"
                  >
                    <option value="attendance">حضور</option>
                    <option value="exams">امتحان</option>
                    <option value="users">طلاب</option>
                    <option value="payments">مدفوعات</option>
                    <option value="library">مكتبة</option>
                    <option value="results">نتائج</option>
                    <option value="ai">مساعد ذكي</option>
                    <option value="calendar">تقويم</option>
                  </select>
                </div>
                <div>
                  <label className="font-bold block mb-1">لون الاختصار</label>
                  <input
                    type="color"
                    value={scColorHex}
                    onChange={(e) => setScColorHex(e.target.value)}
                    className="w-full h-9 rounded-xl border border-slate-200 dark:border-slate-700 bg-white dark:bg-slate-900 px-1 py-1"
                  />
                </div>
              </div>
            </div>

            <div className="flex justify-end gap-2 pt-2">
              <button
                type="button"
                onClick={() => setShortcutModalOpen(false)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 px-3.5 py-2 font-semibold"
              >
                إلغاء
              </button>
              <button
                type="submit"
                className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 font-bold"
              >
                حفظ الاختصار
              </button>
            </div>
          </form>
        </div>
      )}

      {/* Live Session Manager Modal (§4) */}
      <LiveSessionModal
        open={liveSessionTarget.open}
        onClose={() => setLiveSessionTarget({ open: false, slot: null, group: null })}
        slot={liveSessionTarget.slot}
        group={liveSessionTarget.group}
        students={students}
        schedule={schedule}
        existingAttendance={attendance}
        existingEvaluations={evaluations}
        announcements={announcements}
        onPatchLocalState={onPatchLocalState}
        onRefresh={onRefresh}
        onNavigate={trackedNavigate}
        notify={notify}
      />

      {/* System Health, IDB Verification, Diagnostics & Safe Backup Modal (§12 & §20) */}
      <SystemHealthModal
        open={systemHealthModalOpen}
        onClose={() => setSystemHealthModalOpen(false)}
        isOnline={isOnline}
        aiHealth={aiHealth}
        settings={settings}
        assistantContext={assistantContext}
        onManualSync={onManualSync}
        onRefresh={onRefresh}
        onNavigate={trackedNavigate}
        notify={notify}
      />

      {/* Comprehensive Notification Center Modal (§13) */}
      <DashboardNotificationModal
        open={notificationModalOpen}
        onClose={() => setNotificationModalOpen(false)}
        liveAlerts={deduplicatedAlerts}
        onConvertAlertToTask={(al) => {
          void handleSaveTask({
            id: makeId('task'),
            title: al.title,
            description: al.detail,
            priority: al.priority,
            sourceAlertKey: al.dedupKey,
            targetSection: al.targetSection,
            subAction: al.subAction,
            status: 'open',
            createdAt: new Date().toISOString(),
          });
          notify?.('success', `تم تحويل الإشعار «${al.title}» إلى مهمة.`);
        }}
        onNavigate={trackedNavigate}
      />

      {/* Interactive Arabic Help Modal (§21) */}
      <InteractiveHelpModal
        open={helpModalOpen}
        onClose={() => setHelpModalOpen(false)}
        onNavigate={trackedNavigate}
      />

      {/* Quick Share & Invite Modal (Firestore Verified Invites + QR + Quick Registration) */}
      {isOwner && inviteModalOpen && (
        <div
          className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-3 sm:p-4"
          onClick={() => setInviteModalOpen(false)}
        >
          <div
            onClick={(e) => e.stopPropagation()}
            className="w-full max-w-3xl max-h-[92vh] flex flex-col rounded-2xl border border-[#C89B3C]/60 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden"
          >
            <div className="flex items-center justify-between gap-2 px-5 sm:px-6 py-4 border-b border-slate-200 dark:border-slate-800 shrink-0">
              <div className="flex items-center gap-2">
                <Link2 className="w-5 h-5 text-[#C89B3C]" />
                <div>
                  <h3 className="text-base font-display font-bold text-slate-900 dark:text-white">
                    إدارة روابط الدعوة الفريدة الموثّقة (Firestore)
                  </h3>
                  <p className="text-[11px] text-slate-500 dark:text-slate-400">
                    توليد روابط فريدة لكل غرض مع رمز QR والتحكم بالصلاحية وعدد مرات الفتح
                  </p>
                </div>
              </div>
              <button
                type="button"
                onClick={() => setInviteModalOpen(false)}
                className="p-1.5 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800"
                aria-label="إغلاق نافذة روابط الدعوة"
              >
                <X className="w-4 h-4" />
              </button>
            </div>

            <div className="flex-1 overflow-y-auto p-5 sm:p-6 space-y-5">
              <InviteManagerPanel
                compact
                settings={settings || DEFAULT_PLATFORM_SETTINGS}
                invites={platformInvites}
                readOnlyDemo={readOnlyDemo}
                onInvitesChanged={onUpdatePlatformInvites}
                onLaunchInvitePreview={(inv) => {
                  setInviteModalOpen(false);
                  onLaunchPreview?.(inv);
                }}
                notify={notify || (() => {})}
              />

              <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-slate-900/40 p-3.5 space-y-2 text-xs">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <p className="font-bold text-slate-900 dark:text-white">
                    رابط التسجيل السريع المباشر للطلاب الجدد (اختصار عام)
                  </p>
                  <button
                    type="button"
                    disabled={inviteBusy}
                    onClick={() => {
                      if (quickPreviewInvite && onLaunchPreview) {
                        setInviteModalOpen(false);
                        onLaunchPreview(quickPreviewInvite);
                        return;
                      }
                      void handleQuickPreviewInvite(false, true);
                    }}
                    className="inline-flex items-center gap-1 rounded-lg border border-[#C89B3C] px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37]"
                  >
                    <ExternalLink className="w-3 h-3" />
                    <span>تجربة المعاينة السريعة</span>
                  </button>
                </div>
                <div className="flex items-center gap-2">
                  <input
                    type="text"
                    readOnly
                    dir="ltr"
                    value={`${getShareableAppOrigin()}/?register=1`}
                    onClick={(e) => e.currentTarget.select()}
                    className="flex-1 min-w-0 rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 font-mono text-[11px]"
                  />
                  <button
                    type="button"
                    onClick={async () => {
                      const url = `${getShareableAppOrigin()}/?register=1`;
                      const copied = await copyTextSafely(url);
                      notify?.(
                        copied ? 'success' : 'info',
                        copied ? 'تم نسخ رابط تسجيل الطلاب الجدد.' : 'اضغط على الرابط لتحديده ونسخه يدوياً.'
                      );
                    }}
                    className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-bold shrink-0"
                  >
                    <Copy className="w-3.5 h-3.5 text-[#D4AF37]" />
                    <span>نسخ التسجيل السريع</span>
                  </button>
                </div>
              </div>
            </div>
          </div>
        </div>
      )}

      <SocialPostStudioModal
        open={socialStudioOpen}
        onClose={() => setSocialStudioOpen(false)}
        teacherName={settings?.teacherName}
        phone={settings?.phones?.[0] || ''}
        students={students}
        attempts={attempts}
        groups={groups}
        schedule={schedule}
        notify={notify}
      />

      <VisualMindMapModal
        open={mindMapOpen}
        onClose={() => setMindMapOpen(false)}
        libraryItems={libraryItems}
        teacherName={settings?.teacherName}
        notify={notify}
      />

      <CallsNeededTodayModal
        open={callsTodayOpen}
        onClose={() => setCallsTodayOpen(false)}
        students={students}
        attendance={attendance}
        attempts={attempts}
        teacherName={settings?.teacherName}
        notify={notify}
      />

      <OneClickLessonHubModal
        open={lessonHubOpen}
        onClose={() => setLessonHubOpen(false)}
        settings={settings}
        onOpenInfographics={() => trackedNavigate('poster_studio', 'archive')}
        onOpenExams={() => trackedNavigate('exams', 'factory')}
        onRefresh={onRefresh}
        notify={notify}
      />

      <AutoNotebookProducerModal
        open={autoProducerOpen}
        onClose={() => setAutoProducerOpen(false)}
        settings={settings}
        notify={notify}
      />
    </div>
  );
};
