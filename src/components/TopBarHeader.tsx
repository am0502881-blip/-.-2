import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Bell,
  BookOpen,
  Calendar,
  Check,
  CheckCircle2,
  ChevronDown,
  Cloud,
  CloudOff,
  Compass,
  FileSpreadsheet,
  GraduationCap,
  LogOut,
  MapPin,
  Menu,
  MessageCircle,
  Monitor,
  Moon,
  PanelRightClose,
  PanelRightOpen,
  RefreshCw,
  Search,
  Settings,
  Sparkles,
  Sun,
  Users,
  X,
} from 'lucide-react';
import { buildWhatsAppUrl } from '../lib/whatsapp';
import type {
  Announcement,
  BookletInventoryItem,
  DiplomaCourse,
  DiplomaExam,
  DiplomaJoinRequest,
  DiplomaLesson,
  DiplomaSource,
  DiplomaTask,
  DiplomaTaskSubmission,
  Exam,
  ExamAttempt,
  Group,
  HomeworkSubmission,
  JoinRequest,
  LibraryItem,
  MakeupRequest,
  Payment,
  PaymentTransferRequest,
  PlatformExpense,
  PlatformSettings,
  QuestionBankItem,
  RewardRedemption,
  ScheduleSlot,
  SecurityAlertEntry,
  SmartWhiteboard,
  Student,
  StudentQuestion,
  VideoLesson,
} from '../types';
import { getLastSyncTimestamp, getPendingSyncOps, type PendingSyncOp } from '../lib/offlineSync';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
} from '../lib/pushNotifications';
import {
  buildHighlightSegments,
  getMatchTypeBadgeLabel,
  scoreSearchFields,
  type SearchMatchType,
} from '../lib/universalSearchEngine';
import { BrandEmblem, TeacherAvatar } from './TeacherBrand';
import { PWAInstallButton } from './PWAInstallButton';
import type { NavSection } from './DashboardView';
import { SIDEBAR_ITEMS } from './MainSidebar';
import { CommandPaletteModal } from './CommandPaletteModal';

export type ThemeMode = 'light' | 'dark' | 'system';

interface TopBarHeaderProps {
  activeSectionLabel: string;
  activeSection: NavSection;
  sidebarCollapsed: boolean;
  onToggleSidebarCollapse: () => void;
  onOpenMobileMenu: () => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
  isSectionPermitted?: (section: NavSection) => boolean;
  previousPage?: { section: NavSection; subAction?: string; label: string } | null;
  onGoBack?: () => void;
  settings: PlatformSettings;
  userDisplayName: string;
  isAssistant: boolean;
  isOnline: boolean;
  onManualSync: () => Promise<void>;
  onLogout: () => void;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  reduceMotion: boolean;
  onToggleReduceMotion: () => void;
  // Data for Global Categorized Search & Notifications
  students: Student[];
  groups: Group[];
  exams: Exam[];
  libraryItems: LibraryItem[];
  attempts: ExamAttempt[];
  homeworkSubmissions: HomeworkSubmission[];
  joinRequests: JoinRequest[];
  announcements: Announcement[];
  makeupRequests: MakeupRequest[];
  studentQuestions: StudentQuestion[];
  rewardRedemptions: RewardRedemption[];
  paymentTransferRequests?: PaymentTransferRequest[];
  whiteboards?: SmartWhiteboard[];
  questionBank?: QuestionBankItem[];
  payments?: Payment[];
  expenses?: PlatformExpense[];
  schedule?: ScheduleSlot[];
  booklets?: BookletInventoryItem[];
  videoLessons?: VideoLesson[];
  diplomaCourses?: DiplomaCourse[];
  diplomaLessons?: DiplomaLesson[];
  diplomaExams?: DiplomaExam[];
  diplomaJoinRequests?: DiplomaJoinRequest[];
  diplomaSources?: DiplomaSource[];
  diplomaTasks?: DiplomaTask[];
  diplomaTaskSubmissions?: DiplomaTaskSubmission[];
  securityAlerts?: SecurityAlertEntry[];
  onSelectLibraryItem?: (item: LibraryItem) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
  onOpenMap?: () => void;
}

interface SearchResultEntry {
  id: string;
  category:
    | 'pages'
    | 'students'
    | 'groups'
    | 'exams'
    | 'library'
    | 'questions'
    | 'finance'
    | 'schedule'
    | 'announcements';
  title: string;
  meta: string;
  score: number;
  matchType: SearchMatchType;
  matchLabel: string;
  target: NavSection;
  subAction?: string;
  libraryItem?: LibraryItem;
}

interface NotificationItem {
  id: string;
  title: string;
  detail: string;
  count: number;
  target: NavSection;
  subAction?: string;
  urgent?: boolean;
  whatsappHref?: string | null;
}

export const TopBarHeader: React.FC<TopBarHeaderProps> = ({
  activeSectionLabel,
  activeSection,
  sidebarCollapsed,
  onToggleSidebarCollapse,
  onOpenMobileMenu,
  onNavigate,
  isSectionPermitted = () => true,
  previousPage,
  onGoBack,
  settings,
  userDisplayName,
  isAssistant,
  isOnline,
  onManualSync,
  onLogout,
  themeMode,
  onChangeThemeMode,
  reduceMotion,
  onToggleReduceMotion,
  students,
  groups,
  exams,
  libraryItems,
  attempts,
  homeworkSubmissions,
  joinRequests,
  announcements,
  makeupRequests,
  studentQuestions,
  rewardRedemptions,
  paymentTransferRequests = [],
  whiteboards = [],
  questionBank = [],
  payments = [],
  expenses = [],
  schedule = [],
  booklets = [],
  videoLessons = [],
  diplomaCourses = [],
  diplomaLessons = [],
  diplomaExams = [],
  diplomaJoinRequests = [],
  diplomaSources = [],
  diplomaTasks = [],
  diplomaTaskSubmissions = [],
  securityAlerts = [],
  onSelectLibraryItem,
  onOpenSmartAssistant,
  onOpenMap,
}) => {
  const [searchQuery, setSearchQuery] = useState('');
  const [searchFocused, setSearchFocused] = useState(false);
  const [mobileSearchOpen, setMobileSearchOpen] = useState(false);
  const [commandPaletteOpen, setCommandPaletteOpen] = useState(false);
  const [paletteSeedQuery, setPaletteSeedQuery] = useState('');
  const [notifOpen, setNotifOpen] = useState(false);
  const [syncOpen, setSyncOpen] = useState(false);
  const [themeMenuOpen, setThemeMenuOpen] = useState(false);
  const [profileMenuOpen, setProfileMenuOpen] = useState(false);
  const [syncingNow, setSyncingNow] = useState(false);
  const [now, setNow] = useState(() => new Date());
  const [pushPerm, setPushPerm] = useState(() => getBrowserNotificationPermission());

  const [pendingOps, setPendingOps] = useState<PendingSyncOp[]>(() => getPendingSyncOps());
  const [lastSyncAt, setLastSyncAt] = useState<string | null>(() => getLastSyncTimestamp());
  const [ackIds, setAckIds] = useState<string[]>(() => {
    try {
      const raw = localStorage.getItem('mr_aboo_ack_notifs');
      return raw ? (JSON.parse(raw) as string[]) : [];
    } catch {
      return [];
    }
  });

  const desktopSearchInputRef = useRef<HTMLInputElement>(null);
  const mobileSearchInputRef = useRef<HTMLInputElement>(null);
  const topBarRef = useRef<HTMLElement>(null);

  // Live clock tick (every 30 seconds)
  useEffect(() => {
    const timer = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(timer);
  }, []);

  // Listen for offline sync changes
  useEffect(() => {
    const updateSync = () => {
      setPendingOps(getPendingSyncOps());
      setLastSyncAt(getLastSyncTimestamp());
    };
    window.addEventListener('mr-aboo-sync-changed', updateSync);
    return () => window.removeEventListener('mr-aboo-sync-changed', updateSync);
  }, []);

  // Keyboard shortcut Ctrl+K / Cmd+K for Spotlight Command Palette, Escape to close popovers
  useEffect(() => {
    const handleKeyDown = (e: KeyboardEvent) => {
      if ((e.ctrlKey || e.metaKey) && e.key.toLowerCase() === 'k') {
        e.preventDefault();
        closeAllMenus();
        setSearchFocused(false);
        setMobileSearchOpen(false);
        setPaletteSeedQuery('');
        setCommandPaletteOpen((prev) => !prev);
      } else if (e.key === 'Escape') {
        setCommandPaletteOpen(false);
        setSearchFocused(false);
        setMobileSearchOpen(false);
        setNotifOpen(false);
        setSyncOpen(false);
        setThemeMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    window.addEventListener('keydown', handleKeyDown);
    return () => window.removeEventListener('keydown', handleKeyDown);
  }, []);

  // Close dropdowns on outside click
  useEffect(() => {
    const handleClickOutside = (e: MouseEvent) => {
      if (topBarRef.current && !topBarRef.current.contains(e.target as Node)) {
        setSearchFocused(false);
        setNotifOpen(false);
        setSyncOpen(false);
        setThemeMenuOpen(false);
        setProfileMenuOpen(false);
      }
    };
    document.addEventListener('mousedown', handleClickOutside);
    return () => document.removeEventListener('mousedown', handleClickOutside);
  }, []);

  const closeAllMenus = () => {
    setNotifOpen(false);
    setSyncOpen(false);
    setThemeMenuOpen(false);
    setProfileMenuOpen(false);
  };

  // Smart Ranked Global Search for TopBar Quick Dropdown (uses universalSearchEngine)
  const searchSummary = useMemo(() => {
    const rawQ = searchQuery.trim();
    if (!rawQ) return { allHits: [] as SearchResultEntry[], totalCount: 0 };

    const hits: SearchResultEntry[] = [];

    for (const item of SIDEBAR_ITEMS) {
      if (isSectionPermitted(item.targetSection)) {
        const m = scoreSearchFields(rawQ, [{ key: 'label', label: 'قسم', text: item.label, weight: 3.6 }]);
        if (m) {
          hits.push({
            id: `page_${item.id}`,
            category: 'pages',
            title: item.label,
            meta: 'قسم رئيسي',
            score: m.score + 10,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: item.targetSection,
            subAction: item.defaultSubAction,
          });
        }
      }
      for (const sub of item.subItems || []) {
        if (!isSectionPermitted(sub.targetSection)) continue;
        const m = scoreSearchFields(rawQ, [
          { key: 'label', label: 'صفحة فرعية', text: sub.label, weight: 3.5 },
          { key: 'parent', label: 'قسم رئيسي', text: item.label, weight: 1.6 },
        ]);
        if (m) {
          hits.push({
            id: `sub_${sub.id}`,
            category: 'pages',
            title: sub.label,
            meta: item.label,
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: sub.targetSection,
            subAction: sub.subAction,
          });
        }
      }
    }

    if (isSectionPermitted('students')) {
      for (const s of students) {
        const m = scoreSearchFields(rawQ, [
          { key: 'name', label: 'الاسم', text: s.fullName, weight: 4.5 },
          { key: 'phone', label: 'هاتف ولي الأمر', text: s.parentPhone, weight: 4, isPhone: true },
          { key: 'sPhone', label: 'هاتف الطالب', text: s.studentPhone, weight: 4, isPhone: true },
          { key: 'code', label: 'الكود', text: `${s.studentCode || ''} ${s.parentCode || ''}`, weight: 4, isCode: true },
          { key: 'grade', label: 'الصف', text: `${s.stage} ${s.grade}`, weight: 1.8 },
          { key: 'notes', label: 'ملاحظات', text: s.notes, weight: 1.4 },
        ]);
        if (m) {
          hits.push({
            id: s.id,
            category: 'students',
            title: s.fullName,
            meta: `${s.grade}${s.parentPhone ? ` · ${s.parentPhone}` : ''}${s.isArchived ? ' · مؤرشف' : ''}`,
            score: s.isArchived ? Math.max(10, m.score - 60) : m.score + 40,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'students',
            subAction: 'profiles',
          });
        }
      }

      for (const g of groups) {
        const m = scoreSearchFields(rawQ, [
          { key: 'name', label: 'اسم المجموعة', text: g.name, weight: 4.2 },
          { key: 'meta', label: 'المادة والصف', text: `${g.subject} ${g.grade}`, weight: 2.3 },
        ]);
        if (m) {
          hits.push({
            id: g.id,
            category: 'groups',
            title: g.name,
            meta: `${g.subject} · ${g.grade}`,
            score: m.score + 10,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'students',
            subAction: 'groups',
          });
        }
      }
    }

    if (isSectionPermitted('exams')) {
      for (const ex of exams) {
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'الامتحان', text: ex.title, weight: 4.3 },
          { key: 'meta', label: 'المادة والصف', text: `${ex.subject} ${ex.grade} ${ex.lesson || ''}`, weight: 2.2 },
          { key: 'qs', label: 'داخل الأسئلة', text: (ex.questions || []).map((q) => q.prompt).join(' '), weight: 1.4 },
        ]);
        if (m) {
          hits.push({
            id: ex.id,
            category: 'exams',
            title: ex.title,
            meta: `${ex.subject} · ${ex.totalMarks} درجة · ${ex.published ? 'منشور' : 'مسودة'}`,
            score: m.score + 15,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'exams',
            subAction: 'exams',
          });
        }
      }
    }

    if (isSectionPermitted('library')) {
      for (const item of libraryItems) {
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'العنوان', text: item.title, weight: 4.3 },
          { key: 'meta', label: 'الدرس/الوحدة', text: `${item.lesson || ''} ${item.unit || ''} ${item.subject} ${item.grade}`, weight: 2.5 },
          { key: 'body', label: 'داخل النص', text: item.extractedText, weight: 1.5 },
        ]);
        if (m) {
          hits.push({
            id: item.id,
            category: 'library',
            title: item.title,
            meta: `${item.contentType} · ${item.subject} · ${item.lesson || item.grade}`,
            score: m.score + 15,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'library',
            libraryItem: item,
          });
        }
      }
    }

    if (isSectionPermitted('question_bank')) {
      for (const qb of questionBank) {
        const m = scoreSearchFields(rawQ, [
          { key: 'prompt', label: 'السؤال', text: qb.prompt, weight: 3.9 },
          { key: 'ans', label: 'الإجابة', text: qb.correctAnswer, weight: 2.8 },
          { key: 'meta', label: 'المادة والدرس', text: `${qb.subject} ${qb.grade} ${qb.lesson || ''}`, weight: 2 },
        ]);
        if (m) {
          hits.push({
            id: qb.id,
            category: 'questions',
            title: qb.prompt.length > 72 ? `${qb.prompt.slice(0, 72)}…` : qb.prompt,
            meta: `بنك الأسئلة · ${qb.subject}`,
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'question_bank',
          });
        }
      }
    }

    if (isSectionPermitted('payments')) {
      for (const p of payments) {
        const m = scoreSearchFields(rawQ, [
          { key: 'receipt', label: 'رقم الإيصال', text: p.receiptCode, weight: 4.3, isCode: true },
          { key: 'student', label: 'الطالب', text: p.studentName, weight: 3.2 },
          { key: 'month', label: 'الشهر', text: `${p.monthKey} ${p.method}`, weight: 2 },
        ]);
        if (m) {
          hits.push({
            id: p.id,
            category: 'finance',
            title: `${p.studentName || 'سداد'} — ${p.monthKey}`,
            meta: `${p.paidAmount} / ${p.requiredAmount} ج.م`,
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'payments',
          });
        }
      }
    }

    if (isSectionPermitted('schedule_attendance')) {
      for (const slot of schedule) {
        const m = scoreSearchFields(rawQ, [
          { key: 'group', label: 'المجموعة', text: slot.groupName, weight: 3.5 },
          { key: 'day', label: 'الموعد', text: `${slot.dayOfWeek} ${slot.startTime}`, weight: 3 },
        ]);
        if (m) {
          hits.push({
            id: slot.id,
            category: 'schedule',
            title: `${slot.groupName} — ${slot.dayOfWeek}`,
            meta: `${slot.startTime} - ${slot.endTime}`,
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'schedule_attendance',
          });
        }
      }
    }

    if (isSectionPermitted('announcements')) {
      for (const ann of announcements) {
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'الإعلان', text: ann.title, weight: 3.8 },
          { key: 'body', label: 'نص الإعلان', text: ann.body, weight: 1.9 },
        ]);
        if (m) {
          hits.push({
            id: ann.id,
            category: 'announcements',
            title: ann.title,
            meta: `إعلان · ${ann.category}`,
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            target: 'announcements',
          });
        }
      }
    }

    hits.sort((a, b) => b.score - a.score);
    return {
      allHits: hits.slice(0, 8),
      totalCount: hits.length,
    };
  }, [
    searchQuery,
    students,
    groups,
    exams,
    libraryItems,
    questionBank,
    payments,
    schedule,
    announcements,
    isSectionPermitted,
  ]);

  const totalSearchHits = searchSummary.totalCount;

  const handleSelectSearchResult = (entry: SearchResultEntry) => {
    if (entry.libraryItem && onSelectLibraryItem) {
      onSelectLibraryItem(entry.libraryItem);
    }
    onNavigate(entry.target, entry.subAction);
    setSearchQuery('');
    setSearchFocused(false);
    setMobileSearchOpen(false);
  };

  // Notifications aggregated from real records
  const notificationItems = useMemo<NotificationItem[]>(() => {
    const items: NotificationItem[] = [];
    const unreviewedAttempts = attempts.filter((a) => a.status === 'submitted').length;
    if (unreviewedAttempts > 0) {
      items.push({
        id: `attempts_${unreviewedAttempts}`,
        title: `امتحانات بانتظار المراجعة (${unreviewedAttempts})`,
        detail: 'اضغط للانتقال إلى التصحيح واعتماد الدرجات',
        count: unreviewedAttempts,
        target: 'results',
        subAction: 'grading',
      });
    }
    const pendingHomework = homeworkSubmissions.filter((h) => h.status === 'submitted').length;
    if (pendingHomework > 0) {
      items.push({
        id: `hw_${pendingHomework}`,
        title: `واجبات مصورة جديدة (${pendingHomework})`,
        detail: 'مراجعة وتصحيح واجبات الطلاب المرسلة',
        count: pendingHomework,
        target: 'results',
        subAction: 'homework',
      });
    }
    const pendingJoinsList = joinRequests.filter((j) => j.status === 'pending');
    if (pendingJoinsList.length > 0) {
      const latestStu = pendingJoinsList[0];
      const latestNames = pendingJoinsList
        .slice(0, 2)
        .map((j) => j.studentName)
        .filter(Boolean)
        .join('، ');
      const stuPhone = latestStu?.studentPhone || latestStu?.parentPhone;
      items.push({
        id: `joins_${pendingJoinsList.length}`,
        title: `طلبات انضمام جديدة (${pendingJoinsList.length})`,
        detail: `${latestNames || 'طالب جديد'} — اضغط للقبول وإصدار كود التفعيل`,
        count: pendingJoinsList.length,
        target: 'students',
        subAction: 'join_requests',
        urgent: true,
        whatsappHref: stuPhone
          ? buildWhatsAppUrl(
              stuPhone,
              `أهلاً بك ${latestStu?.studentName || ''}، تم استلام طلب تسجيلك في منصة ${settings.teacherName} التعليمية.`
            )
          : null,
      });
    }
    const pendingMakeups = makeupRequests.filter((m) => m.status === 'pending').length;
    if (pendingMakeups > 0) {
      items.push({
        id: `makeups_${pendingMakeups}`,
        title: `طلبات تعويض حصة (${pendingMakeups})`,
        detail: 'مراجعة مواعيد التعويض المقترحة للطلاب',
        count: pendingMakeups,
        target: 'schedule_attendance',
        subAction: 'makeups',
      });
    }
    const openQuestions = studentQuestions.filter((sq) => sq.status === 'open').length;
    if (openQuestions > 0) {
      items.push({
        id: `sq_${openQuestions}`,
        title: `أسئلة طلابية بدون إجابة (${openQuestions})`,
        detail: 'الرد على استفسارات الطلاب وإضافتها للبنك',
        count: openQuestions,
        target: 'question_bank',
        subAction: 'inbox',
      });
    }
    const pendingRedemptions = rewardRedemptions.filter((r) => r.status === 'pending').length;
    if (pendingRedemptions > 0) {
      items.push({
        id: `rdm_${pendingRedemptions}`,
        title: `طلبات استبدال مكافآت (${pendingRedemptions})`,
        detail: 'اعتماد مكافآت نقاط التميز للطلاب',
        count: pendingRedemptions,
        target: 'students',
        subAction: 'excellence',
      });
    }
    const absenceAlerts = announcements.filter((a) => a.autoEventKey?.startsWith('abs2_')).length;
    if (absenceAlerts > 0) {
      items.push({
        id: `abs_${absenceAlerts}`,
        title: `تنبيهات غياب متكرر (${absenceAlerts})`,
        detail: 'إشعارات متابعة أولياء الأمور لحصتين متتاليتين',
        count: absenceAlerts,
        target: 'announcements',
        subAction: 'announcements',
        urgent: true,
      });
    }
    const pendingTransfers = paymentTransferRequests.filter((t) => t.status === 'pending').length;
    if (pendingTransfers > 0) {
      items.push({
        id: `transfers_${pendingTransfers}`,
        title: `طلبات تحويل فودافون كاش / إنستاباي (${pendingTransfers})`,
        detail: 'مراجعة إيصال التحويل وإصدار الإيصال الإلكتروني للطالب',
        count: pendingTransfers,
        target: 'payments',
        subAction: 'transfers',
        urgent: true,
      });
    }
    const liveBoards = whiteboards.filter((wb) => wb.isLive).length;
    if (liveBoards > 0) {
      items.push({
        id: `live_wb_${liveBoards}`,
        title: `السبورة الذكية في وضع البث المباشر (${liveBoards})`,
        detail: 'البث متاح للطلاب حالياً — اضغط للانتقال للسبورة',
        count: liveBoards,
        target: 'smart_whiteboard',
      });
    }
    const pendingDipJoins = diplomaJoinRequests.filter(
      (r) => r.status === 'new' || r.status === 'under_review'
    );
    if (pendingDipJoins.length > 0) {
      const firstPhone = pendingDipJoins[0]?.whatsappPhone || pendingDipJoins.find((r) => r.phone)?.phone;
      const latestDipNames = pendingDipJoins
        .slice(0, 2)
        .map((r) => r.fullName)
        .filter(Boolean)
        .join('، ');
      items.push({
        id: `dip_joins_${pendingDipJoins.length}`,
        title: `طلبات تسجيل الخريجين بالدبلومة (${pendingDipJoins.length})`,
        detail: `${latestDipNames || 'متقدم جديد'} — بانتظار الاعتماد والمتابعة`,
        count: pendingDipJoins.length,
        target: 'teacher_diploma',
        subAction: 'director_admin',
        urgent: true,
        whatsappHref: firstPhone
          ? buildWhatsAppUrl(
              firstPhone,
              `أهلاً بك ${pendingDipJoins[0]?.fullName || ''}، تم استلام طلب التحاقك بالدبلوم التربوي في منصة ${settings.teacherName}.`
            )
          : null,
      });
    }
    const pendingDipSources = diplomaSources.filter((s) => s.approvalStatus === 'pending_review').length;
    if (pendingDipSources > 0) {
      items.push({
        id: `dip_src_${pendingDipSources}`,
        title: `ملفات ومراجع بانتظار اعتماد الأدمن (${pendingDipSources})`,
        detail: 'مراجعة الملفات المرفوعة وتحديد صلاحيتها للنشر والامتحانات',
        count: pendingDipSources,
        target: 'teacher_diploma',
        subAction: 'libraries',
      });
    }
    const pendingDipSubs = diplomaTaskSubmissions.filter(
      (s) => s.status === 'submitted' || s.status === 'late'
    ).length;
    if (pendingDipSubs > 0) {
      items.push({
        id: `dip_subs_${pendingDipSubs}`,
        title: `تسليمات تكليفات بانتظار التأكيد (${pendingDipSubs})`,
        detail: 'اضغط لمراجعة تسليمات الطلاب وتأكيد الاستلام',
        count: pendingDipSubs,
        target: 'teacher_diploma',
        subAction: 'tasks',
      });
    }
    const nowMs = Date.now();
    const upcomingDipTasks = diplomaTasks.filter((t) => {
      if (!t.dueDate || t.publishStatus === 'archived') return false;
      const dueMs = new Date(t.dueDate).getTime();
      return Number.isFinite(dueMs) && dueMs >= nowMs && dueMs - nowMs <= 48 * 60 * 60 * 1000;
    }).length;
    if (upcomingDipTasks > 0) {
      items.push({
        id: `dip_due_${upcomingDipTasks}`,
        title: `تكليفات يقترب موعد تسليمها (${upcomingDipTasks})`,
        detail: 'موعد التسليم خلال أقل من 48 ساعة',
        count: upcomingDipTasks,
        target: 'teacher_diploma',
        subAction: 'tasks',
        urgent: true,
      });
    }
    const unreadSecAlerts = securityAlerts.filter((a) => !a.acknowledged).length;
    if (unreadSecAlerts > 0) {
      items.push({
        id: `sec_alerts_${unreadSecAlerts}`,
        title: `تنبيهات أمنية للمالك (${unreadSecAlerts})`,
        detail: 'رصد تغييرات حساسة في الصلاحيات أو المحذوفات أو الجلسات',
        count: unreadSecAlerts,
        target: 'command_center',
        urgent: true,
      });
    }
    if (pendingOps.length > 0) {
      items.push({
        id: `sync_${pendingOps.length}`,
        title: `عمليات تنتظر المزامنة السحابية (${pendingOps.length})`,
        detail: isOnline ? 'الاتصال متاح — اضغط للمزامنة الآن' : 'تم حفظ التعديلات محلياً لحين عودة الإنترنت',
        count: pendingOps.length,
        target: 'settings',
        subAction: 'backup',
        urgent: !isOnline,
      });
    }
    return items.filter((item) => isSectionPermitted(item.target));
  }, [
    attempts,
    homeworkSubmissions,
    joinRequests,
    makeupRequests,
    studentQuestions,
    rewardRedemptions,
    announcements,
    paymentTransferRequests,
    whiteboards,
    diplomaJoinRequests,
    diplomaSources,
    diplomaTasks,
    diplomaTaskSubmissions,
    securityAlerts,
    settings.teacherName,
    pendingOps.length,
    isOnline,
    isSectionPermitted,
  ]);

  const unreadNotifications = notificationItems.filter((n) => !ackIds.includes(n.id));
  const unreadBadgeCount = unreadNotifications.reduce((sum, n) => sum + n.count, 0);

  const acknowledgeNotification = (id: string) => {
    setAckIds((prev) => {
      const next = prev.includes(id) ? prev : [...prev, id];
      localStorage.setItem('mr_aboo_ack_notifs', JSON.stringify(next));
      return next;
    });
  };

  const acknowledgeAll = () => {
    const allIds = notificationItems.map((n) => n.id);
    setAckIds(allIds);
    localStorage.setItem('mr_aboo_ack_notifs', JSON.stringify(allIds));
  };

  const handleSyncTrigger = async () => {
    if (!isOnline || syncingNow) return;
    setSyncingNow(true);
    try {
      await onManualSync();
    } finally {
      setSyncingNow(false);
    }
  };

  const formattedDateShort = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        weekday: 'short',
        day: 'numeric',
        month: 'short',
      }).format(now);
    } catch {
      return now.toLocaleDateString('ar-EG');
    }
  }, [now]);

  const formattedTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(now);
    } catch {
      return now.toTimeString().slice(0, 5);
    }
  }, [now]);

  const formattedLastSync = useMemo(() => {
    if (!lastSyncAt) return 'لم تُسجل مزامنة بعد';
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
        day: 'numeric',
        month: 'short',
      }).format(new Date(lastSyncAt));
    } catch {
      return lastSyncAt;
    }
  }, [lastSyncAt]);

  const openFullPaletteWithQuery = (seed = '') => {
    closeAllMenus();
    setSearchFocused(false);
    setMobileSearchOpen(false);
    setPaletteSeedQuery(seed);
    setCommandPaletteOpen(true);
  };

  const renderSearchDropdown = () => {
    if (!searchQuery.trim()) return null;
    const catLabels: Record<SearchResultEntry['category'], string> = {
      pages: 'قسم',
      students: 'طالب',
      groups: 'مجموعة',
      exams: 'امتحان',
      library: 'مكتبة',
      questions: 'سؤال',
      finance: 'دفع',
      schedule: 'حصة',
      announcements: 'إعلان',
    };
    return (
      <div className="absolute top-full right-0 left-0 mt-1.5 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl p-2 z-50 max-h-[70vh] overflow-y-auto">
        {searchSummary.allHits.length === 0 ? (
          <div className="py-5 px-3 text-center space-y-2.5">
            <p className="text-xs text-slate-500 dark:text-slate-400">
              لا توجد نتائج سريعة لـ «{searchQuery}»
            </p>
            <button
              type="button"
              onClick={() => openFullPaletteWithQuery(searchQuery)}
              className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-[#D4AF37] dark:text-[#0A192F] px-3 py-1.5 text-[11px] font-bold"
            >
              <Search className="w-3.5 h-3.5" />
              <span>ابحث بعمق في المذكرات والدبلومة وكل السجلات</span>
            </button>
          </div>
        ) : (
          <div className="space-y-1.5">
            <div className="px-2.5 py-1 flex items-center justify-between text-[11px] font-bold text-slate-500 dark:text-slate-400">
              <span className="text-[#8A6518] dark:text-[#D4AF37]">الأفضل مطابقة</span>
              <span className="font-mono text-[10px] tabular-nums">{totalSearchHits} نتيجة</span>
            </div>
            <div className="space-y-0.5">
              {searchSummary.allHits.map((item) => {
                const segs = buildHighlightSegments(item.title, searchQuery);
                const hint = getMatchTypeBadgeLabel(item.matchType, item.matchLabel);
                return (
                  <button
                    key={`${item.category}_${item.id}`}
                    type="button"
                    onClick={() => handleSelectSearchResult(item)}
                    className="w-full text-right px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800/80 transition-colors flex items-center justify-between gap-2"
                  >
                    <div className="min-w-0 flex-1 space-y-0.5">
                      <p className="text-xs font-semibold text-slate-900 dark:text-white truncate">
                        {segs.map((s, idx) =>
                          s.highlight ? (
                            <mark
                              key={idx}
                              className="rounded px-0.5 bg-[#D4AF37]/30 text-[#0A192F] dark:text-[#FCE7A2] font-bold"
                            >
                              {s.text}
                            </mark>
                          ) : (
                            <React.Fragment key={idx}>{s.text}</React.Fragment>
                          )
                        )}
                      </p>
                      <p className="text-[10px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                        {catLabels[item.category]} · {item.meta}
                      </p>
                    </div>
                    <span className="text-[9px] font-bold px-1.5 py-0.5 rounded bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300 shrink-0 max-w-[38%] truncate">
                      {hint}
                    </span>
                  </button>
                );
              })}
            </div>
            <button
              type="button"
              onClick={() => openFullPaletteWithQuery(searchQuery)}
              className="w-full mt-1 rounded-lg border border-[#C89B3C]/40 bg-[#C89B3C]/10 hover:bg-[#C89B3C]/20 text-[#0A192F] dark:text-[#D4AF37] py-2 px-3 text-[11px] font-bold flex items-center justify-center gap-1.5 transition-colors"
            >
              <Search className="w-3.5 h-3.5" />
              <span className="tabular-nums">
                فتح البحث الشامل وعرض كل الاختيارات ({totalSearchHits})
              </span>
            </button>
          </div>
        )}
      </div>
    );
  };

  return (
    <header
      ref={topBarRef}
      className="sticky top-0 z-30 w-full max-w-full h-14 border-b border-slate-200 dark:border-slate-800 bg-white/95 dark:bg-[#0A192F]/95 backdrop-blur-md px-3 sm:px-6 flex items-center justify-between gap-2 sm:gap-3 no-print"
    >
      {/* Right Zone: Sidebar Toggle + Adaptive Brand / Active Section Title */}
      <div className="flex items-center gap-2.5 min-w-0 shrink-0">
        {/* Mobile drawer button */}
        <button
          type="button"
          onClick={onOpenMobileMenu}
          className="lg:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
          aria-label="فتح القائمة الجانبية"
        >
          <Menu className="w-4 h-4" />
        </button>

        {/* Desktop sidebar collapse/expand button */}
        <button
          type="button"
          onClick={onToggleSidebarCollapse}
          className="hidden lg:flex p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-600 dark:text-slate-300 items-center justify-center"
          title={sidebarCollapsed ? 'إظهار القائمة الجانبية' : 'تصغير القائمة الجانبية'}
          aria-label={sidebarCollapsed ? 'إظهار القائمة الجانبية' : 'تصغير القائمة الجانبية'}
        >
          {sidebarCollapsed ? (
            <PanelRightOpen className="w-4 h-4" />
          ) : (
            <PanelRightClose className="w-4 h-4" />
          )}
        </button>

        {/* Brand emblem shown on mobile or when desktop sidebar is collapsed */}
        <button
          type="button"
          onClick={() => onNavigate('dashboard')}
          className={`items-center gap-2 min-w-0 ${sidebarCollapsed ? 'flex' : 'flex lg:hidden'}`}
        >
          <BrandEmblem size="sm" />
          <span className="font-display font-bold text-xs sm:text-sm text-[#0A192F] dark:text-[#D4AF37] truncate max-w-[130px] sm:max-w-none">
            {settings.teacherName}
          </span>
        </button>

        {/* Clean breadcrumb / section title on desktop */}
        <div className="hidden lg:flex items-center gap-2 min-w-0">
          {previousPage && onGoBack && (
            <button
              type="button"
              onClick={onGoBack}
              data-testid="topbar-back-btn"
              title={`العودة إلى ${previousPage.label}`}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] px-2 py-1 text-[11px] font-semibold text-slate-600 dark:text-slate-300 hover:text-[#C89B3C] transition-colors whitespace-nowrap"
            >
              <ArrowRight className="w-3 h-3" />
              <span>رجوع</span>
            </button>
          )}
          {!sidebarCollapsed && (
            <>
              {activeSection !== 'dashboard' && (
                <>
                  <button
                    type="button"
                    onClick={() => onNavigate('dashboard')}
                    className="text-xs font-medium text-slate-500 dark:text-slate-400 hover:text-[#C89B3C] whitespace-nowrap"
                  >
                    الرئيسية
                  </button>
                  <span className="text-slate-300 dark:text-slate-700">/</span>
                </>
              )}
              <button
                type="button"
                onClick={() => onNavigate(activeSection)}
                className="font-display font-bold text-sm text-slate-900 dark:text-white truncate hover:text-[#C89B3C] whitespace-nowrap"
              >
                {activeSectionLabel}
              </button>
            </>
          )}
          {sidebarCollapsed && activeSection !== 'dashboard' && (
            <>
              <span className="text-slate-300 dark:text-slate-700">/</span>
              <span className="text-xs font-semibold text-slate-700 dark:text-slate-200 truncate whitespace-nowrap">
                {activeSectionLabel}
              </span>
            </>
          )}
        </div>
      </div>

      {/* Center Zone: Global Categorized Search & Command Palette Trigger (Desktop) */}
      <div className="hidden md:block flex-1 max-w-md relative">
        <div className="relative flex items-center">
          <Search className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
          <input
            ref={desktopSearchInputRef}
            type="text"
            value={searchQuery}
            onFocus={() => {
              closeAllMenus();
              setSearchFocused(true);
            }}
            onChange={(e) => {
              setSearchQuery(e.target.value);
              setSearchFocused(true);
            }}
            onKeyDown={(e) => {
              if (e.key === 'Enter' && searchQuery.trim()) {
                e.preventDefault();
                openFullPaletteWithQuery(searchQuery);
              }
            }}
            placeholder="بحث شامل: طالب، هاتف، كود، سؤال، درس، إيصال..."
            className="w-full h-9 pr-9 pl-20 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1B30] text-xs text-slate-900 dark:text-slate-100 placeholder:text-slate-400 focus:outline-none focus:border-[#C89B3C] transition-colors"
          />
          {searchQuery ? (
            <button
              type="button"
              onClick={() => setSearchQuery('')}
              className="absolute left-14 p-1 text-slate-400 hover:text-slate-600 dark:hover:text-slate-200"
              aria-label="مسح البحث"
            >
              <X className="w-3.5 h-3.5" />
            </button>
          ) : null}
          <button
            type="button"
            onClick={() => openFullPaletteWithQuery(searchQuery)}
            title="فتح البحث الشامل ولوحة الأوامر السريعة (Ctrl+K)"
            className="absolute left-1.5 px-1.5 py-0.5 rounded border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0A192F] text-[10px] font-mono text-slate-500 dark:text-slate-300 hover:border-[#C89B3C] hover:text-[#C89B3C]"
          >
            Ctrl+K
          </button>
        </div>
        {searchFocused && renderSearchDropdown()}
      </div>

      {/* Left Zone: Date/Time + Sync Status + Notifications + Theme + Settings + Profile */}
      <div className="flex items-center gap-1.5 sm:gap-2 shrink-0">
        {/* Mobile Search & Command Palette Toggle */}
        <button
          type="button"
          onClick={() => {
            closeAllMenus();
            setCommandPaletteOpen(true);
          }}
          className="md:hidden p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[40px] min-h-[40px] flex items-center justify-center"
          aria-label="لوحة الأوامر والبحث الشامل"
        >
          <Search className="w-4 h-4" />
        </button>

        {/* Smart Platform Operational Assistant Button */}
        {onOpenSmartAssistant && (
          <button
            type="button"
            onClick={() => {
              closeAllMenus();
              onOpenSmartAssistant();
            }}
            data-testid="topbar-smart-assistant-btn"
            title="العقل التشغيلي للمنصة (Ctrl+/)"
            className="inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border border-[#C89B3C]/60 bg-[#0A192F] text-white hover:bg-[#102A43] text-xs font-bold transition-colors whitespace-nowrap min-w-[40px] min-h-[40px] sm:min-h-[36px] justify-center"
          >
            <Sparkles className="w-4 h-4 text-[#D4AF37] shrink-0" />
            <span className="hidden xl:inline">المساعد الذكي</span>
          </button>
        )}

        {/* Compact Date & Time (Desktop XL+) */}
        <div
          className="hidden xl:flex items-center gap-1.5 px-2.5 py-1.5 text-xs text-slate-600 dark:text-slate-300 tabular-nums whitespace-nowrap"
          title="التاريخ والوقت الحالي"
        >
          <Calendar className="w-3.5 h-3.5 text-[#C89B3C]" />
          <span>{formattedDateShort}</span>
          <span className="text-slate-300 dark:text-slate-700">·</span>
          <span className="font-mono font-medium">{formattedTime}</span>
        </div>

        {/* Internet & Sync Indicator + Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !syncOpen;
              closeAllMenus();
              setSyncOpen(next);
            }}
            className={`inline-flex items-center gap-1.5 h-9 px-2.5 rounded-lg border text-xs font-semibold transition-colors whitespace-nowrap ${
              !isOnline || pendingOps.length > 0
                ? 'border-amber-300 dark:border-amber-700 bg-amber-50 dark:bg-amber-950/40 text-amber-800 dark:text-amber-300'
                : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
            }`}
            aria-label="حالة الاتصال والمزامنة"
          >
            {isOnline ? (
              <Cloud
                className={`w-4 h-4 ${
                  pendingOps.length > 0 ? 'text-amber-600 dark:text-amber-400' : 'text-emerald-600 dark:text-emerald-400'
                }`}
              />
            ) : (
              <CloudOff className="w-4 h-4 text-amber-600 dark:text-amber-400" />
            )}
            <span className="hidden sm:inline tabular-nums">
              {!isOnline
                ? pendingOps.length > 0
                  ? `عمل محلي (${pendingOps.length})`
                  : 'عمل محلي'
                : pendingOps.length > 0
                ? `بانتظار المزامنة (${pendingOps.length})`
                : 'متزامن'}
            </span>
          </button>

          {syncOpen && (
            <div className="absolute left-0 mt-2 w-72 sm:w-80 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl p-4 space-y-3 z-50 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-display font-bold text-slate-900 dark:text-white">
                  حالة الاتصال والمزامنة
                </span>
                <span
                  className={`font-semibold ${
                    isOnline ? 'text-emerald-600 dark:text-emerald-400' : 'text-amber-600 dark:text-amber-400'
                  }`}
                >
                  {isOnline ? 'متصل بالسحابة' : 'غير متصل (وضع محلي)'}
                </span>
              </div>

              {!isOnline && (
                <p className="text-amber-700 dark:text-amber-300 leading-relaxed">
                  العمل مستمر محلياً بأمان عبر IndexedDB ولن تُفقد أي تعديلات؛ سيتم الرفع تلقائياً فور عودة الإنترنت.
                </p>
              )}

              <div className="space-y-1 text-slate-600 dark:text-slate-300 tabular-nums">
                <div className="flex items-center justify-between">
                  <span>آخر مزامنة سحابية:</span>
                  <span className="font-medium text-slate-900 dark:text-white">{formattedLastSync}</span>
                </div>
                <div className="flex items-center justify-between">
                  <span>عمليات بانتظار الرفع:</span>
                  <span className="font-bold text-slate-900 dark:text-white">{pendingOps.length}</span>
                </div>
              </div>

              {pendingOps.length > 0 && (
                <div className="max-h-32 overflow-y-auto divide-y divide-slate-100 dark:divide-slate-800 border-t border-slate-100 dark:border-slate-800 pt-2">
                  {pendingOps.slice(0, 5).map((op) => (
                    <p key={op.id} className="py-1 text-[11px] text-slate-600 dark:text-slate-300 truncate">
                      · {op.label}
                    </p>
                  ))}
                </div>
              )}

              <div className="flex items-center gap-2 pt-1">
                <button
                  type="button"
                  disabled={!isOnline || syncingNow}
                  onClick={handleSyncTrigger}
                  className="flex-1 inline-flex items-center justify-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-2 font-bold disabled:opacity-50"
                >
                  <RefreshCw className={`w-3.5 h-3.5 ${syncingNow ? 'animate-spin' : ''}`} />
                  <span>{syncingNow ? 'جاري المزامنة...' : 'مزامنة الآن'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setSyncOpen(false);
                    onNavigate('settings', 'backup');
                  }}
                  className="rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-2 font-semibold hover:bg-slate-50 dark:hover:bg-slate-800"
                >
                  التفاصيل
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Notifications Bell + Interactive Popover */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !notifOpen;
              closeAllMenus();
              setNotifOpen(next);
            }}
            className="relative p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
            aria-label="الإشعارات والتنبيهات"
          >
            <Bell className="w-4 h-4" />
            {unreadBadgeCount > 0 && (
              <span className="absolute -top-1 -left-1 min-w-[18px] h-[18px] px-1 rounded-full bg-red-600 text-white text-[10px] font-bold flex items-center justify-center tabular-nums">
                {unreadBadgeCount}
              </span>
            )}
          </button>

          {notifOpen && (
            <div className="absolute left-0 mt-2 w-80 sm:w-96 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl p-4 space-y-3 z-50 text-xs">
              <div className="flex items-center justify-between pb-2 border-b border-slate-100 dark:border-slate-800">
                <span className="font-display font-bold text-slate-900 dark:text-white tabular-nums">
                  مركز التنبيهات ({unreadBadgeCount})
                </span>
                <div className="flex items-center gap-2">
                  {pushPerm !== 'unsupported' && pushPerm !== 'granted' && (
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await requestBrowserNotificationPermission();
                        setPushPerm(res);
                      }}
                      className="rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-2 py-0.5 text-[10px] font-bold"
                    >
                      تفعيل إشعارات الجهاز
                    </button>
                  )}
                  {unreadBadgeCount > 0 && (
                    <button
                      type="button"
                      onClick={acknowledgeAll}
                      className="text-[11px] font-semibold text-[#C89B3C] hover:underline"
                    >
                      تعليم الكل كمقروء
                    </button>
                  )}
                  <button
                    type="button"
                    onClick={() => setNotifOpen(false)}
                    className="text-slate-400 hover:text-slate-600"
                    aria-label="إغلاق"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>

              {notificationItems.length === 0 ? (
                <div className="py-6 text-center text-slate-400 space-y-1">
                  <CheckCircle2 className="w-6 h-6 mx-auto text-emerald-500/70" />
                  <p>لا توجد مهام أو تنبيهات عاجلة حالياً.</p>
                </div>
              ) : (
                <div className="max-h-72 overflow-y-auto space-y-1.5">
                  {notificationItems.map((item) => {
                    const isRead = ackIds.includes(item.id);
                    return (
                      <div
                        key={item.id}
                        className={`rounded-lg border p-2.5 transition-colors space-y-1.5 ${
                          item.urgent
                            ? 'border-red-200 dark:border-red-900/50 bg-red-50/40 dark:bg-red-950/20 hover:border-red-400'
                            : isRead
                            ? 'border-slate-200 dark:border-slate-800 opacity-75 hover:opacity-100'
                            : 'border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]'
                        }`}
                      >
                        <button
                          type="button"
                          onClick={() => {
                            acknowledgeNotification(item.id);
                            setNotifOpen(false);
                            onNavigate(item.target, item.subAction);
                          }}
                          className="w-full text-right"
                        >
                          <div className="flex items-center justify-between gap-2">
                            <p className={`font-bold ${item.urgent ? 'text-red-700 dark:text-red-300' : 'text-slate-900 dark:text-white'}`}>
                              {item.title}
                            </p>
                            {!isRead && (
                              <span className="text-[10px] font-bold text-[#C89B3C] shrink-0">جديد</span>
                            )}
                          </div>
                          <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">{item.detail}</p>
                        </button>
                        {item.whatsappHref && (
                          <a
                            href={item.whatsappHref}
                            target="_blank"
                            rel="noopener noreferrer"
                            className="inline-flex items-center gap-1 rounded-md bg-emerald-600/10 text-emerald-700 dark:text-emerald-300 px-2 py-0.5 text-[10px] font-bold hover:bg-emerald-600/20"
                          >
                            <MessageCircle className="w-3 h-3" />
                            <span>متابعة عبر واتساب</span>
                          </a>
                        )}
                      </div>
                    );
                  })}
                </div>
              )}
            </div>
          )}
        </div>

        {onOpenMap && (
          <button
            type="button"
            onClick={() => {
              closeAllMenus();
              onOpenMap();
            }}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center text-[#0A192F] dark:text-[#D4AF37]"
            aria-label="خريطة الكليات والفروع"
            title="خريطة الكليات والفروع (Google Maps)"
          >
            <MapPin className="w-4 h-4" />
          </button>
        )}

        <PWAInstallButton compact />

        {/* Quick Appearance Menu (Light / Dark / System / Reduce Motion) */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !themeMenuOpen;
              closeAllMenus();
              setThemeMenuOpen(next);
            }}
            className="p-2 rounded-lg border border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800 min-w-[38px] min-h-[38px] flex items-center justify-center"
            aria-label="تغيير المظهر"
            title="قائمة المظهر السريعة"
          >
            {themeMode === 'dark' ? (
              <Moon className="w-4 h-4 text-[#D4AF37]" />
            ) : themeMode === 'light' ? (
              <Sun className="w-4 h-4 text-amber-500" />
            ) : (
              <Monitor className="w-4 h-4" />
            )}
          </button>

          {themeMenuOpen && (
            <div className="absolute left-0 mt-2 w-52 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl p-2 space-y-1 z-50 text-xs">
              <p className="px-2.5 py-1 text-[11px] font-bold text-slate-500 dark:text-slate-400">
                مظهر المنصة
              </p>
              {(
                [
                  { id: 'light', label: 'الوضع النهاري', icon: Sun },
                  { id: 'dark', label: 'الوضع الليلي', icon: Moon },
                  { id: 'system', label: 'تلقائي حسب الجهاز', icon: Monitor },
                ] as const
              ).map((opt) => (
                <button
                  key={opt.id}
                  type="button"
                  onClick={() => {
                    onChangeThemeMode(opt.id);
                    setThemeMenuOpen(false);
                  }}
                  className={`w-full flex items-center justify-between px-2.5 py-2 rounded-lg transition-colors ${
                    themeMode === opt.id
                      ? 'bg-[#C89B3C]/15 text-[#0A192F] dark:text-[#D4AF37] font-bold'
                      : 'hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200'
                  }`}
                >
                  <span className="flex items-center gap-2">
                    <opt.icon className="w-3.5 h-3.5" />
                    <span>{opt.label}</span>
                  </span>
                  {themeMode === opt.id && <Check className="w-3.5 h-3.5" />}
                </button>
              ))}
              <div className="pt-1 mt-1 border-t border-slate-100 dark:border-slate-800">
                <button
                  type="button"
                  onClick={onToggleReduceMotion}
                  className="w-full flex items-center justify-between px-2.5 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
                >
                  <span>تقليل الحركات</span>
                  <span className="text-[11px] font-bold text-[#C89B3C]">
                    {reduceMotion ? 'مفعّل' : 'إيقاف'}
                  </span>
                </button>
              </div>
            </div>
          )}
        </div>

        {/* Settings Quick Button */}
        <button
          type="button"
          onClick={() => {
            closeAllMenus();
            onNavigate('settings');
          }}
          className={`hidden sm:flex p-2 rounded-lg border transition-colors min-w-[38px] min-h-[38px] items-center justify-center ${
            activeSection === 'settings'
              ? 'border-[#C89B3C] bg-[#C89B3C]/10 text-[#C89B3C]'
              : 'border-slate-200 dark:border-slate-700 hover:bg-slate-100 dark:hover:bg-slate-800'
          }`}
          aria-label="الإعدادات"
          title="إعدادات المنصة والنسخ"
        >
          <Settings className="w-4 h-4" />
        </button>

        {/* Profile Avatar + Menu */}
        <div className="relative">
          <button
            type="button"
            onClick={() => {
              const next = !profileMenuOpen;
              closeAllMenus();
              setProfileMenuOpen(next);
            }}
            className="flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 hover:border-[#C89B3C] p-1 pr-1.5 transition-colors"
            aria-label="الحساب الشخصي"
          >
            <TeacherAvatar size="sm" />
            <ChevronDown className="w-3.5 h-3.5 text-slate-400 hidden sm:block" />
          </button>

          {profileMenuOpen && (
            <div className="absolute left-0 mt-2 w-60 rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl p-2 space-y-1 z-50 text-xs">
              <div className="px-3 py-2 border-b border-slate-100 dark:border-slate-800">
                <p className="font-display font-bold text-slate-900 dark:text-white truncate">
                  {userDisplayName}
                </p>
                <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                  {isAssistant ? 'حساب مساعد إداري' : 'حساب المعلم الرئيسي'} · {settings.phones[0]}
                </p>
              </div>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onNavigate('settings');
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-slate-100 dark:hover:bg-slate-800 text-slate-700 dark:text-slate-200"
              >
                <Settings className="w-3.5 h-3.5 text-[#C89B3C]" />
                <span>الملف الشخصي والإعدادات</span>
              </button>
              <button
                type="button"
                onClick={() => {
                  setProfileMenuOpen(false);
                  onLogout();
                }}
                className="w-full flex items-center gap-2 px-3 py-2 rounded-lg hover:bg-red-50 dark:hover:bg-red-950/30 text-red-600 dark:text-red-400 font-semibold"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span>تسجيل الخروج</span>
              </button>
            </div>
          )}
        </div>
      </div>

      {/* Mobile Search Overlay */}
      {mobileSearchOpen && (
        <div className="md:hidden absolute inset-x-0 top-14 bg-white dark:bg-[#0A192F] border-b border-slate-200 dark:border-slate-800 p-3 shadow-lg z-40">
          <div className="relative flex items-center">
            <Search className="w-4 h-4 text-slate-400 absolute right-3 pointer-events-none" />
            <input
              ref={mobileSearchInputRef}
              type="text"
              value={searchQuery}
              onChange={(e) => setSearchQuery(e.target.value)}
              onKeyDown={(e) => {
                if (e.key === 'Enter' && searchQuery.trim()) {
                  e.preventDefault();
                  openFullPaletteWithQuery(searchQuery);
                }
              }}
              placeholder="بحث شامل: طالب، هاتف، كود، سؤال، درس، إيصال..."
              className="w-full h-10 pr-9 pl-9 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-[#0D1B30] text-xs text-slate-900 dark:text-slate-100 focus:outline-none focus:border-[#C89B3C]"
            />
            <button
              type="button"
              onClick={() => {
                setMobileSearchOpen(false);
                setSearchQuery('');
              }}
              className="absolute left-2 p-1.5 text-slate-400"
              aria-label="إغلاق البحث"
            >
              <X className="w-4 h-4" />
            </button>
          </div>
          {searchQuery.trim() && (
            <div className="relative mt-1">{renderSearchDropdown()}</div>
          )}
        </div>
      )}

      <CommandPaletteModal
        open={commandPaletteOpen}
        onClose={() => setCommandPaletteOpen(false)}
        onNavigate={onNavigate}
        isSectionPermitted={isSectionPermitted}
        students={students}
        groups={groups}
        exams={exams}
        libraryItems={libraryItems}
        questionBank={questionBank}
        payments={payments}
        expenses={expenses}
        schedule={schedule}
        announcements={announcements}
        joinRequests={joinRequests}
        makeupRequests={makeupRequests}
        studentQuestions={studentQuestions}
        booklets={booklets}
        videoLessons={videoLessons}
        whiteboards={whiteboards}
        diplomaCourses={diplomaCourses}
        diplomaLessons={diplomaLessons}
        diplomaSources={diplomaSources}
        diplomaTasks={diplomaTasks}
        diplomaExams={diplomaExams}
        initialQuery={paletteSeedQuery}
        onSelectLibraryItem={onSelectLibraryItem}
        onOpenSmartAssistant={onOpenSmartAssistant}
        onManualSync={onManualSync}
        isOnline={isOnline}
        themeMode={themeMode}
        onChangeThemeMode={onChangeThemeMode}
        teacherName={settings.teacherName}
      />
    </header>
  );
};
