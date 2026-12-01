import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowDown,
  ArrowRight,
  ArrowUp,
  Award,
  BarChart3,
  BookOpen,
  Calendar,
  CalendarCheck,
  ChevronDown,
  ChevronLeft,
  ClipboardCheck,
  CreditCard,
  Database,
  DatabaseBackup,
  Eye,
  EyeOff,
  FileCode2,
  FileSpreadsheet,
  GraduationCap,
  GripVertical,
  HelpCircle,
  Layers,
  LayoutDashboard,
  LogOut,
  Megaphone,
  PenTool,
  Pin,
  PinOff,
  RotateCcw,
  Settings,
  ShieldCheck,
  Sliders,
  Sparkles,
  Users,
  UsersRound,
  Video,
  X,
} from 'lucide-react';
import type { NavSection } from './DashboardView';
import { BrandEmblem, TeacherAvatar } from './TeacherBrand';

export type SidebarGroupId = 'main' | 'education' | 'content' | 'communication' | 'admin';

export interface SidebarSubItem {
  id: string;
  label: string;
  targetSection: NavSection;
  subAction: string;
  badgeKey?: keyof SidebarBadgeCounts;
}

export interface SidebarItemDef {
  id: string;
  label: string;
  groupId: SidebarGroupId;
  targetSection: NavSection;
  defaultSubAction?: string;
  icon: React.ComponentType<{ className?: string }>;
  badgeKey?: keyof SidebarBadgeCounts;
  lockedVisible?: boolean;
  subItems?: SidebarSubItem[];
}

export interface SidebarGroupDef {
  id: SidebarGroupId;
  label: string;
}

export interface SidebarBadgeCounts {
  joinRequestsPending: number;
  makeupPending: number;
  homeworkPending: number;
  studentQuestionsOpen: number;
  attemptsPending: number;
  redemptionsPending: number;
  absenceAlerts: number;
  pendingSyncOps: number;
  diplomaMistakesActive: number;
  transferRequestsPending?: number;
}

export interface SidebarPreferences {
  collapsed: boolean;
  favorites: string[];
  openGroups: Record<SidebarGroupId, boolean>;
  expandedItems: string[];
  hiddenIds: string[];
  itemOrder: Record<SidebarGroupId, string[]>;
}

export const SIDEBAR_GROUPS: SidebarGroupDef[] = [
  { id: 'main', label: 'أولًا: الرئيسية' },
  { id: 'education', label: 'ثانيًا: إدارة العملية التعليمية' },
  { id: 'content', label: 'ثالثًا: المحتوى والامتحانات' },
  { id: 'communication', label: 'رابعًا: التواصل والتحفيز' },
  { id: 'admin', label: 'خامسًا: الإدارة والنظام' },
];

export const SIDEBAR_ITEMS: SidebarItemDef[] = [
  // أولًا: الرئيسية
  {
    id: 'dashboard',
    label: 'لوحة التحكم',
    groupId: 'main',
    targetSection: 'dashboard',
    icon: LayoutDashboard,
    lockedVisible: true,
  },
  {
    id: 'teacher_diploma',
    label: 'الدبلومة التربوية (خاص)',
    groupId: 'main',
    targetSection: 'teacher_diploma',
    defaultSubAction: 'overview',
    icon: GraduationCap,
    badgeKey: 'diplomaMistakesActive',
    subItems: [
      { id: 'dip_overview', label: 'التأهيل والملخص الشخصي', targetSection: 'teacher_diploma', subAction: 'overview' },
      { id: 'dip_sources', label: 'كتبي وأهم نقط التركيز', targetSection: 'teacher_diploma', subAction: 'sources' },
      { id: 'dip_bubble', label: 'امتحانات البابل شيت (تايمر)', targetSection: 'teacher_diploma', subAction: 'bubble_exam' },
      {
        id: 'dip_mistakes',
        label: 'أخطائي والتذكير المستمر',
        targetSection: 'teacher_diploma',
        subAction: 'mistakes',
        badgeKey: 'diplomaMistakesActive',
      },
    ],
  },
  // ثانيًا: إدارة العملية التعليمية
  {
    id: 'students',
    label: 'الطلاب',
    groupId: 'education',
    targetSection: 'students',
    defaultSubAction: 'all',
    icon: Users,
    badgeKey: 'joinRequestsPending',
    subItems: [
      { id: 'students_all', label: 'جميع الطلاب', targetSection: 'students', subAction: 'all' },
      { id: 'students_add', label: 'إضافة طالب جديد', targetSection: 'students', subAction: 'add' },
      { id: 'students_profiles', label: 'ملفات الطلاب', targetSection: 'students', subAction: 'profiles' },
      { id: 'students_search', label: 'البحث والتصفية', targetSection: 'students', subAction: 'search' },
      {
        id: 'students_new',
        label: 'الطلاب الجدد',
        targetSection: 'students',
        subAction: 'join_requests',
        badgeKey: 'joinRequestsPending',
      },
      { id: 'students_reports', label: 'تقارير الطلاب', targetSection: 'students', subAction: 'student_reports' },
    ],
  },
  {
    id: 'divisions',
    label: 'الأقسام التعليمية الذكية',
    groupId: 'education',
    targetSection: 'divisions',
    icon: Layers,
  },
  {
    id: 'groups_classes',
    label: 'المجموعات والفصول',
    groupId: 'education',
    targetSection: 'students',
    defaultSubAction: 'groups',
    icon: UsersRound,
    subItems: [
      { id: 'groups_all', label: 'جميع المجموعات', targetSection: 'students', subAction: 'groups' },
      { id: 'groups_add', label: 'إنشاء مجموعة جديدة', targetSection: 'students', subAction: 'add_group' },
      { id: 'groups_top', label: 'صدارة المجموعات', targetSection: 'students', subAction: 'excellence' },
    ],
  },
  {
    id: 'attendance_mgmt',
    label: 'الحضور والغياب',
    groupId: 'education',
    targetSection: 'schedule_attendance',
    defaultSubAction: 'attendance',
    icon: ClipboardCheck,
    badgeKey: 'makeupPending',
    subItems: [
      { id: 'att_today', label: 'تسجيل حضور اليوم', targetSection: 'schedule_attendance', subAction: 'attendance' },
      { id: 'att_eval', label: 'التقييمات والمتابعة', targetSection: 'schedule_attendance', subAction: 'evaluations' },
      {
        id: 'att_makeups',
        label: 'طلبات التعويض',
        targetSection: 'schedule_attendance',
        subAction: 'makeups',
        badgeKey: 'makeupPending',
      },
      { id: 'att_reports', label: 'تقارير الحضور', targetSection: 'schedule_attendance', subAction: 'attendance_reports' },
    ],
  },
  {
    id: 'schedule_mgmt',
    label: 'الجدول والحصص',
    groupId: 'education',
    targetSection: 'schedule_attendance',
    defaultSubAction: 'schedule',
    icon: Calendar,
    subItems: [
      { id: 'sch_weekly', label: 'الجدول الأسبوعي', targetSection: 'schedule_attendance', subAction: 'schedule' },
      { id: 'sch_add', label: 'إضافة حصة جديدة', targetSection: 'schedule_attendance', subAction: 'add_slot' },
    ],
  },
  {
    id: 'homework_recitation',
    label: 'الواجبات والتسميع',
    groupId: 'education',
    targetSection: 'results',
    defaultSubAction: 'homework',
    icon: CalendarCheck,
    badgeKey: 'homeworkPending',
    subItems: [
      {
        id: 'hw_photos',
        label: 'الواجبات المصورة والتصحيح',
        targetSection: 'results',
        subAction: 'homework',
        badgeKey: 'homeworkPending',
      },
      {
        id: 'hw_recitation',
        label: 'متابعة التسميع والواجب بالحصص',
        targetSection: 'schedule_attendance',
        subAction: 'attendance',
      },
    ],
  },
  // ثالثًا: المحتوى والامتحانات
  {
    id: 'library',
    label: 'المكتبة التعليمية',
    groupId: 'content',
    targetSection: 'library',
    defaultSubAction: 'sources',
    icon: BookOpen,
    subItems: [
      { id: 'lib_sources', label: 'مكتبة المصادر والمحتوى', targetSection: 'library', subAction: 'sources' },
      { id: 'lib_created', label: 'مكتبة الإنتاج والإنشاء', targetSection: 'library', subAction: 'created' },
      { id: 'lib_add_text', label: 'إضافة نص جديد', targetSection: 'library', subAction: 'add' },
      { id: 'lib_upload', label: 'رفع ملفات PDF وWord', targetSection: 'library', subAction: 'upload' },
      { id: 'lib_summaries', label: 'الملخصات والمذكرات', targetSection: 'library', subAction: 'summaries' },
      { id: 'lib_saved_exams', label: 'الامتحانات المحفوظة', targetSection: 'exams', subAction: 'exams' },
      { id: 'lib_trash', label: 'سلة المحذوفات والاستعادة', targetSection: 'library', subAction: 'trash' },
    ],
  },
  {
    id: 'video_studio',
    label: 'استوديو حصص الفيديو',
    groupId: 'content',
    targetSection: 'video_studio',
    icon: Video,
  },
  {
    id: 'smart_whiteboard',
    label: 'السبورة الذكية والبث المباشر',
    groupId: 'content',
    targetSection: 'smart_whiteboard',
    icon: PenTool,
  },
  {
    id: 'exams',
    label: 'إنشاء الامتحانات',
    groupId: 'content',
    targetSection: 'exams',
    defaultSubAction: 'factory',
    icon: FileSpreadsheet,
    subItems: [
      { id: 'ex_factory', label: 'إنشاء امتحان جديد', targetSection: 'exams', subAction: 'factory' },
      { id: 'ex_studio', label: 'استوديو تصميم الورقة', targetSection: 'exams', subAction: 'studio' },
      { id: 'ex_saved', label: 'الامتحانات المحفوظة', targetSection: 'exams', subAction: 'exams' },
      { id: 'ex_published', label: 'الامتحانات المنشورة', targetSection: 'exams', subAction: 'published' },
      { id: 'ex_keys', label: 'نماذج الإجابة', targetSection: 'exams', subAction: 'answer_keys' },
    ],
  },
  {
    id: 'question_bank',
    label: 'بنك الأسئلة',
    groupId: 'content',
    targetSection: 'question_bank',
    defaultSubAction: 'bank',
    icon: Database,
    badgeKey: 'studentQuestionsOpen',
    subItems: [
      { id: 'qb_all', label: 'جميع الأسئلة المصنفة', targetSection: 'question_bank', subAction: 'bank' },
      {
        id: 'qb_inbox',
        label: 'أسئلة الطلاب الواردة',
        targetSection: 'question_bank',
        subAction: 'inbox',
        badgeKey: 'studentQuestionsOpen',
      },
      { id: 'qb_review', label: 'أسئلة تحتاج مراجعة', targetSection: 'question_bank', subAction: 'needs_review' },
    ],
  },
  {
    id: 'electronic_grading',
    label: 'التصحيح الإلكتروني',
    groupId: 'content',
    targetSection: 'results',
    defaultSubAction: 'grading',
    icon: ClipboardCheck,
    badgeKey: 'attemptsPending',
    subItems: [
      {
        id: 'gr_pending',
        label: 'أوراق بانتظار التصحيح',
        targetSection: 'results',
        subAction: 'grading',
        badgeKey: 'attemptsPending',
      },
      { id: 'gr_camera', label: 'تصحيح ورقة بالكاميرا', targetSection: 'results', subAction: 'camera_grader' },
      { id: 'gr_attempts', label: 'إدارة المحاولات', targetSection: 'results', subAction: 'attempts' },
    ],
  },
  {
    id: 'results_analytics',
    label: 'النتائج والتحليل',
    groupId: 'content',
    targetSection: 'results',
    defaultSubAction: 'analytics',
    icon: BarChart3,
    subItems: [
      { id: 'res_analytics', label: 'نتائج الامتحانات', targetSection: 'results', subAction: 'analytics' },
      { id: 'res_remedial', label: 'الخطط العلاجية التلقائية', targetSection: 'results', subAction: 'remedial' },
    ],
  },
  // رابعًا: التواصل والتحفيز
  {
    id: 'achievements',
    label: 'التحفيز والإنجازات',
    groupId: 'communication',
    targetSection: 'students',
    defaultSubAction: 'excellence',
    icon: Award,
    badgeKey: 'redemptionsPending',
    subItems: [
      {
        id: 'ach_excellence',
        label: 'لوحة التميز والمكافآت',
        targetSection: 'students',
        subAction: 'excellence',
        badgeKey: 'redemptionsPending',
      },
    ],
  },
  {
    id: 'messages_notifs',
    label: 'الرسائل والإشعارات',
    groupId: 'communication',
    targetSection: 'announcements',
    defaultSubAction: 'announcements',
    icon: Megaphone,
    badgeKey: 'absenceAlerts',
    subItems: [
      {
        id: 'msg_ann',
        label: 'الإعلانات والتنبيهات',
        targetSection: 'announcements',
        subAction: 'announcements',
        badgeKey: 'absenceAlerts',
      },
      { id: 'msg_wa', label: 'طابور رسائل واتساب', targetSection: 'announcements', subAction: 'whatsapp_queue' },
    ],
  },
  {
    id: 'payments',
    label: 'المدفوعات',
    groupId: 'communication',
    targetSection: 'payments',
    defaultSubAction: 'payments',
    icon: CreditCard,
    badgeKey: 'transferRequestsPending',
    subItems: [
      { id: 'pay_log', label: 'سجل المدفوعات', targetSection: 'payments', subAction: 'payments' },
      {
        id: 'pay_transfers',
        label: 'مراجعة تحويلات فودافون وإنستاباي',
        targetSection: 'payments',
        subAction: 'transfers',
        badgeKey: 'transferRequestsPending',
      },
      { id: 'pay_def', label: 'المتأخرات المالية', targetSection: 'payments', subAction: 'defaulters' },
      { id: 'pay_exp', label: 'المصروفات', targetSection: 'payments', subAction: 'expenses' },
      { id: 'pay_bk', label: 'توزيع المذكرات', targetSection: 'payments', subAction: 'booklets' },
      { id: 'pay_add', label: 'تسجيل دفعة جديدة', targetSection: 'payments', subAction: 'add' },
    ],
  },
  // خامسًا: الإدارة والنظام
  {
    id: 'reports_hub',
    label: 'التقارير',
    groupId: 'admin',
    targetSection: 'results',
    defaultSubAction: 'reports',
    icon: BarChart3,
    subItems: [
      { id: 'rep_all', label: 'التحليلات والتقارير الشاملة', targetSection: 'results', subAction: 'reports' },
      { id: 'rep_audit', label: 'سجل المراجعة والتدقيق', targetSection: 'settings', subAction: 'audit' },
    ],
  },
  {
    id: 'ai_assistant',
    label: 'مساعد الذكاء الاصطناعي',
    groupId: 'admin',
    targetSection: 'ai_assistant',
    icon: Sparkles,
  },
  {
    id: 'backup_sync',
    label: 'النسخ الاحتياطي والمزامنة',
    groupId: 'admin',
    targetSection: 'settings',
    defaultSubAction: 'backup',
    icon: DatabaseBackup,
    badgeKey: 'pendingSyncOps',
    subItems: [
      {
        id: 'bak_main',
        label: 'النسخ الاحتياطي والمزامنة',
        targetSection: 'settings',
        subAction: 'backup',
        badgeKey: 'pendingSyncOps',
      },
      { id: 'bak_audit', label: 'سجل المراجعة والتدقيق', targetSection: 'settings', subAction: 'audit' },
    ],
  },
  {
    id: 'settings',
    label: 'الإعدادات',
    groupId: 'admin',
    targetSection: 'settings',
    defaultSubAction: 'general',
    icon: Settings,
    lockedVisible: true,
    subItems: [
      { id: 'set_general', label: 'إعدادات المنصة والهوية', targetSection: 'settings', subAction: 'general' },
      { id: 'set_assistants', label: 'المساعدون والصلاحيات', targetSection: 'settings', subAction: 'assistants' },
    ],
  },
  {
    id: 'platform_guide',
    label: 'دليل وشرح المنصة',
    groupId: 'admin',
    targetSection: 'platform_guide',
    icon: HelpCircle,
    lockedVisible: true,
  },
  {
    id: 'command_center',
    label: 'مركز القيادة والأمان (للمالك)',
    groupId: 'admin',
    targetSection: 'command_center',
    icon: ShieldCheck,
  },
  {
    id: 'source_vault',
    label: 'أكواد المنصة (ZIP)',
    groupId: 'admin',
    targetSection: 'source_vault',
    icon: FileCode2,
  },
];

export const DEFAULT_SIDEBAR_PREFS: SidebarPreferences = {
  collapsed: false,
  favorites: ['dashboard', 'students', 'exams', 'electronic_grading'],
  openGroups: {
    main: true,
    education: true,
    content: true,
    communication: true,
    admin: true,
  },
  expandedItems: [],
  hiddenIds: [],
  itemOrder: {
    main: ['dashboard', 'teacher_diploma'],
    education: ['students', 'divisions', 'groups_classes', 'attendance_mgmt', 'schedule_mgmt', 'homework_recitation'],
    content: [
      'library',
      'video_studio',
      'smart_whiteboard',
      'exams',
      'question_bank',
      'electronic_grading',
      'results_analytics',
    ],
    communication: ['achievements', 'messages_notifs', 'payments'],
    admin: ['command_center', 'reports_hub', 'ai_assistant', 'backup_sync', 'platform_guide', 'source_vault', 'settings'],
  },
};

export function resolveActiveSidebarId(section: NavSection, subAction?: string): string {
  if (section === 'dashboard') return 'dashboard';
  if (section === 'divisions') return 'divisions';
  if (section === 'students') {
    if (subAction === 'groups' || subAction === 'add_group') return 'groups_classes';
    if (subAction === 'excellence') return 'achievements';
    return 'students';
  }
  if (section === 'schedule_attendance') {
    if (subAction === 'schedule' || subAction === 'add_slot') return 'schedule_mgmt';
    return 'attendance_mgmt';
  }
  if (section === 'results') {
    if (subAction === 'homework') return 'homework_recitation';
    if (subAction === 'grading' || subAction === 'camera_grader' || subAction === 'attempts') {
      return 'electronic_grading';
    }
    if (subAction === 'reports') return 'reports_hub';
    return 'results_analytics';
  }
  if (section === 'library') return 'library';
  if (section === 'video_studio') return 'video_studio';
  if (section === 'smart_whiteboard') return 'smart_whiteboard';
  if (section === 'exams') return 'exams';
  if (section === 'question_bank') return 'question_bank';
  if (section === 'announcements') return 'messages_notifs';
  if (section === 'payments') return 'payments';
  if (section === 'ai_assistant') return 'ai_assistant';
  if (section === 'teacher_diploma') return 'teacher_diploma';
  if (section === 'platform_guide') return 'platform_guide';
  if (section === 'source_vault') return 'source_vault';
  if (section === 'command_center') return 'command_center';
  if (section === 'settings') {
    if (subAction === 'backup') return 'backup_sync';
    if (subAction === 'audit') return 'reports_hub';
    return 'settings';
  }
  return section;
}

export function getActiveSidebarLabel(section: NavSection, subAction?: string): string {
  const activeId = resolveActiveSidebarId(section, subAction);
  const item = SIDEBAR_ITEMS.find((i) => i.id === activeId);
  if (!item) return 'مركز القيادة';
  if (subAction && item.subItems) {
    const matchedSub = item.subItems.find(
      (s) => s.targetSection === section && s.subAction === subAction
    );
    if (matchedSub) return `${item.label} — ${matchedSub.label}`;
  }
  return item.label;
}

interface MainSidebarProps {
  activeSection: NavSection;
  sectionSubAction?: string;
  prefs: SidebarPreferences;
  onUpdatePrefs: (updater: (prev: SidebarPreferences) => SidebarPreferences) => void;
  onResetPrefs: () => void;
  isSectionPermitted: (section: NavSection) => boolean;
  onNavigate: (section: NavSection, subAction?: string) => void;
  previousPage: { section: NavSection; subAction?: string; label: string } | null;
  onGoBack: () => void;
  badges: SidebarBadgeCounts;
  teacherName: string;
  userDisplayName: string;
  phone: string;
  mobileMenuOpen: boolean;
  onCloseMobileMenu: () => void;
  onLogout: () => void;
}

export const MainSidebar: React.FC<MainSidebarProps> = ({
  activeSection,
  sectionSubAction,
  prefs,
  onUpdatePrefs,
  onResetPrefs,
  isSectionPermitted,
  onNavigate,
  previousPage,
  onGoBack,
  badges,
  teacherName,
  userDisplayName,
  phone,
  mobileMenuOpen,
  onCloseMobileMenu,
  onLogout,
}) => {
  const [customizeMode, setCustomizeMode] = useState(false);
  const [flyoutState, setFlyoutState] = useState<{ id: string; top: number } | null>(null);
  const [dragItemId, setDragItemId] = useState<string | null>(null);
  const flyoutTimerRef = useRef<number | null>(null);
  const desktopAsideRef = useRef<HTMLElement | null>(null);

  useEffect(() => {
    const onKeyDown = (e: KeyboardEvent) => {
      if (e.key === 'Escape') {
        setFlyoutState(null);
        if (mobileMenuOpen) onCloseMobileMenu();
      }
    };
    const onMouseDown = (e: MouseEvent) => {
      if (
        flyoutState &&
        desktopAsideRef.current &&
        !desktopAsideRef.current.contains(e.target as Node)
      ) {
        setFlyoutState(null);
      }
    };
    window.addEventListener('keydown', onKeyDown);
    document.addEventListener('mousedown', onMouseDown);
    return () => {
      window.removeEventListener('keydown', onKeyDown);
      document.removeEventListener('mousedown', onMouseDown);
    };
  }, [flyoutState, mobileMenuOpen, onCloseMobileMenu]);

  const openFlyout = (id: string, top: number) => {
    if (flyoutTimerRef.current) {
      window.clearTimeout(flyoutTimerRef.current);
      flyoutTimerRef.current = null;
    }
    setFlyoutState({ id, top });
  };

  const scheduleCloseFlyout = (id?: string) => {
    if (flyoutTimerRef.current) {
      window.clearTimeout(flyoutTimerRef.current);
    }
    flyoutTimerRef.current = window.setTimeout(() => {
      setFlyoutState((prev) => (!id || prev?.id === id ? null : prev));
    }, 150);
  };

  const activeItemId = useMemo(
    () => resolveActiveSidebarId(activeSection, sectionSubAction),
    [activeSection, sectionSubAction]
  );

  // Build permission-filtered item catalog & order
  const permittedItemMap = useMemo(() => {
    const map = new Map<string, SidebarItemDef & { allowedSubItems: SidebarSubItem[] }>();
    for (const item of SIDEBAR_ITEMS) {
      const subAllowed = (item.subItems || []).filter((sub) =>
        isSectionPermitted(sub.targetSection)
      );
      const mainPermitted = isSectionPermitted(item.targetSection) || subAllowed.length > 0;
      if (!mainPermitted) continue;
      map.set(item.id, { ...item, allowedSubItems: subAllowed });
    }
    return map;
  }, [isSectionPermitted]);

  const orderedItemsByGroup = useMemo(() => {
    const out: Record<SidebarGroupId, Array<SidebarItemDef & { allowedSubItems: SidebarSubItem[] }>> = {
      main: [],
      education: [],
      content: [],
      communication: [],
      admin: [],
    };
    for (const grp of SIDEBAR_GROUPS) {
      const defaultIds = SIDEBAR_ITEMS.filter((i) => i.groupId === grp.id).map((i) => i.id);
      const savedOrder = prefs.itemOrder[grp.id] || defaultIds;
      const mergedIds = [
        ...savedOrder.filter((id) => defaultIds.includes(id)),
        ...defaultIds.filter((id) => !savedOrder.includes(id)),
      ];
      for (const id of mergedIds) {
        const entry = permittedItemMap.get(id);
        if (!entry) continue;
        if (!customizeMode && prefs.hiddenIds.includes(id) && !entry.lockedVisible) continue;
        out[grp.id].push(entry);
      }
    }
    return out;
  }, [permittedItemMap, prefs.itemOrder, prefs.hiddenIds, customizeMode]);

  const favoriteItems = useMemo(() => {
    return prefs.favorites
      .map((id) => permittedItemMap.get(id))
      .filter((x): x is SidebarItemDef & { allowedSubItems: SidebarSubItem[] } => Boolean(x))
      .filter((x) => customizeMode || !prefs.hiddenIds.includes(x.id) || x.lockedVisible);
  }, [prefs.favorites, permittedItemMap, prefs.hiddenIds, customizeMode]);

  const toggleGroup = (groupId: SidebarGroupId) => {
    onUpdatePrefs((prev) => ({
      ...prev,
      openGroups: { ...prev.openGroups, [groupId]: !prev.openGroups[groupId] },
    }));
  };

  const toggleItemExpand = (itemId: string) => {
    onUpdatePrefs((prev) => {
      const isExpanded = prev.expandedItems.includes(itemId);
      return {
        ...prev,
        expandedItems: isExpanded
          ? prev.expandedItems.filter((id) => id !== itemId)
          : [...prev.expandedItems, itemId],
      };
    });
  };

  const toggleFavorite = (itemId: string) => {
    onUpdatePrefs((prev) => {
      const exists = prev.favorites.includes(itemId);
      return {
        ...prev,
        favorites: exists
          ? prev.favorites.filter((id) => id !== itemId)
          : [...prev.favorites, itemId],
      };
    });
  };

  const toggleHidden = (itemId: string) => {
    onUpdatePrefs((prev) => {
      const isHidden = prev.hiddenIds.includes(itemId);
      return {
        ...prev,
        hiddenIds: isHidden
          ? prev.hiddenIds.filter((id) => id !== itemId)
          : [...prev.hiddenIds, itemId],
      };
    });
  };

  const moveItemInGroup = (groupId: SidebarGroupId, itemId: string, dir: -1 | 1) => {
    onUpdatePrefs((prev) => {
      const defaultIds = SIDEBAR_ITEMS.filter((i) => i.groupId === groupId).map((i) => i.id);
      const current = [
        ...(prev.itemOrder[groupId] || defaultIds).filter((id) => defaultIds.includes(id)),
        ...defaultIds.filter((id) => !(prev.itemOrder[groupId] || defaultIds).includes(id)),
      ];
      const idx = current.indexOf(itemId);
      const targetIdx = idx + dir;
      if (idx === -1 || targetIdx < 0 || targetIdx >= current.length) return prev;
      const next = [...current];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return {
        ...prev,
        itemOrder: { ...prev.itemOrder, [groupId]: next },
      };
    });
  };

  const reorderItemByDrop = (groupId: SidebarGroupId, sourceId: string, targetId: string) => {
    if (sourceId === targetId) return;
    onUpdatePrefs((prev) => {
      const defaultIds = SIDEBAR_ITEMS.filter((i) => i.groupId === groupId).map((i) => i.id);
      const current = [
        ...(prev.itemOrder[groupId] || defaultIds).filter((id) => defaultIds.includes(id)),
        ...defaultIds.filter((id) => !(prev.itemOrder[groupId] || defaultIds).includes(id)),
      ];
      const fromIdx = current.indexOf(sourceId);
      const toIdx = current.indexOf(targetId);
      if (fromIdx === -1 || toIdx === -1) return prev;
      const next = [...current];
      const [moved] = next.splice(fromIdx, 1);
      next.splice(toIdx, 0, moved);
      return {
        ...prev,
        itemOrder: { ...prev.itemOrder, [groupId]: next },
      };
    });
  };

  const moveFavorite = (itemId: string, dir: -1 | 1) => {
    onUpdatePrefs((prev) => {
      const idx = prev.favorites.indexOf(itemId);
      const targetIdx = idx + dir;
      if (idx === -1 || targetIdx < 0 || targetIdx >= prev.favorites.length) return prev;
      const next = [...prev.favorites];
      [next[idx], next[targetIdx]] = [next[targetIdx], next[idx]];
      return { ...prev, favorites: next };
    });
  };

  const getBadgeCount = (key?: keyof SidebarBadgeCounts) => {
    if (!key) return 0;
    return badges[key] || 0;
  };

  const handleItemMainClick = (
    item: SidebarItemDef & { allowedSubItems: SidebarSubItem[] },
    collapsed: boolean,
    anchorEl?: HTMLElement | null
  ) => {
    if (collapsed) {
      if (item.allowedSubItems.length > 0) {
        const top = anchorEl ? anchorEl.getBoundingClientRect().top : 80;
        setFlyoutState((prev) => (prev?.id === item.id ? null : { id: item.id, top }));
        return;
      }
      setFlyoutState(null);
      onNavigate(item.targetSection, item.defaultSubAction);
      return;
    }

    // Expanded click: navigate AND auto-expand sub-menu if it has sub-items
    const primaryTarget = isSectionPermitted(item.targetSection)
      ? item.targetSection
      : item.allowedSubItems[0]?.targetSection || item.targetSection;
    const primarySubAction = isSectionPermitted(item.targetSection)
      ? item.defaultSubAction
      : item.allowedSubItems[0]?.subAction;

    onNavigate(primaryTarget, primarySubAction);
    if (item.allowedSubItems.length > 0 && !prefs.expandedItems.includes(item.id)) {
      onUpdatePrefs((prev) => ({
        ...prev,
        expandedItems: [...prev.expandedItems, item.id],
      }));
    }
  };

  const handleSubItemClick = (sub: SidebarSubItem) => {
    setFlyoutState(null);
    onNavigate(sub.targetSection, sub.subAction);
  };

  const renderNavBody = (isMobile: boolean, collapsed: boolean) => {
    const touchHeight = isMobile ? 'min-h-[44px]' : 'min-h-[40px]';

    return (
      <div className="space-y-4">
        {/* Back to Last Page Shortcut */}
        {previousPage && !collapsed && (
          <button
            type="button"
            onClick={() => onGoBack()}
            data-testid="sidebar-back-btn"
            className="w-full flex items-center justify-between gap-2 px-3 py-2 rounded-xl border border-white/10 bg-white/5 hover:bg-white/10 text-xs font-semibold text-slate-200 transition-colors"
          >
            <span className="flex items-center gap-2 truncate">
              <ArrowRight className="w-3.5 h-3.5 text-[#D4AF37] shrink-0" />
              <span className="truncate">العودة: {previousPage.label}</span>
            </span>
          </button>
        )}

        {/* Favorites / Pinned Pages Section */}
        {favoriteItems.length > 0 && (
          <div className="space-y-1.5 pb-2 border-b border-white/10" data-testid="sidebar-favorites">
            {!collapsed && (
              <div className="px-3 flex items-center justify-between text-[11px] font-bold text-[#D4AF37]">
                <span className="flex items-center gap-1.5">
                  <Pin className="w-3 h-3" />
                  <span>المفضلة</span>
                </span>
                <span className="text-[10px] text-slate-400 tabular-nums">{favoriteItems.length}</span>
              </div>
            )}
            <div className="space-y-0.5">
              {favoriteItems.map((item, idx) => {
                const Icon = item.icon;
                const active = activeItemId === item.id;
                const badgeCount = getBadgeCount(item.badgeKey);
                return (
                  <div key={`fav_${item.id}`} className="flex items-center gap-1">
                    <button
                      type="button"
                      onClick={() => {
                        const tSec = isSectionPermitted(item.targetSection)
                          ? item.targetSection
                          : item.allowedSubItems[0]?.targetSection || item.targetSection;
                        const tSub = isSectionPermitted(item.targetSection)
                          ? item.defaultSubAction
                          : item.allowedSubItems[0]?.subAction;
                        setFlyoutState(null);
                        onNavigate(tSec, tSub);
                      }}
                      title={collapsed ? `المفضلة: ${item.label}` : undefined}
                      className={`flex-1 flex items-center ${
                        collapsed ? 'justify-center px-2' : 'justify-between px-3 text-right'
                      } py-2 rounded-xl text-xs font-semibold transition-colors ${touchHeight} ${
                        active
                          ? 'bg-[#C89B3C] text-[#0A192F] font-bold'
                          : 'text-slate-200 hover:bg-white/10'
                      }`}
                    >
                      <span className="flex items-center gap-2.5 min-w-0">
                        <Icon className="w-4 h-4 shrink-0" />
                        {!collapsed && <span className="truncate">{item.label}</span>}
                      </span>
                      {!collapsed && badgeCount > 0 && (
                        <span
                          className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                            active ? 'bg-[#0A192F]/15 text-[#0A192F]' : 'bg-[#C89B3C]/20 text-[#D4AF37]'
                          }`}
                        >
                          {badgeCount}
                        </span>
                      )}
                    </button>
                    {customizeMode && !collapsed && (
                      <div className="flex items-center gap-0.5 shrink-0">
                        <button
                          type="button"
                          disabled={idx === 0}
                          onClick={() => moveFavorite(item.id, -1)}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                          aria-label="أعلى"
                        >
                          <ArrowUp className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          disabled={idx === favoriteItems.length - 1}
                          onClick={() => moveFavorite(item.id, 1)}
                          className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                          aria-label="أسفل"
                        >
                          <ArrowDown className="w-3 h-3" />
                        </button>
                        <button
                          type="button"
                          onClick={() => toggleFavorite(item.id)}
                          className="p-1 text-[#D4AF37] hover:text-red-300"
                          title="إزالة من المفضلة"
                        >
                          <PinOff className="w-3.5 h-3.5" />
                        </button>
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        )}

        {/* 5 Main Sidebar Groups */}
        {SIDEBAR_GROUPS.map((grp, grpIdx) => {
          const items = orderedItemsByGroup[grp.id];
          if (items.length === 0) return null;
          const isGroupOpen = collapsed ? true : prefs.openGroups[grp.id] !== false;

          return (
            <div
              key={grp.id}
              className={grpIdx > 0 ? 'pt-2 border-t border-white/10' : ''}
              data-testid={`sidebar-group-${grp.id}`}
            >
              {!collapsed && (
                <button
                  type="button"
                  onClick={() => toggleGroup(grp.id)}
                  className="w-full flex items-center justify-between px-3 pb-1.5 text-[11px] font-bold tracking-wide text-[#D4AF37]/90 hover:text-[#D4AF37]"
                >
                  <span className="truncate">{grp.label}</span>
                  {isGroupOpen ? (
                    <ChevronDown className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  ) : (
                    <ChevronLeft className="w-3.5 h-3.5 opacity-80 shrink-0" />
                  )}
                </button>
              )}

              {isGroupOpen && (
                <div className="space-y-1">
                  {items.map((item, idx) => {
                    const Icon = item.icon;
                    const active = activeItemId === item.id;
                    const isHidden = prefs.hiddenIds.includes(item.id);
                    const isFav = prefs.favorites.includes(item.id);
                    const hasSub = item.allowedSubItems.length > 0;
                    const isExpanded = !collapsed && hasSub && prefs.expandedItems.includes(item.id);
                    const badgeCount = getBadgeCount(item.badgeKey);

                    return (
                      <div
                        key={item.id}
                        className={`relative ${isHidden ? 'opacity-45' : ''}`}
                        draggable={customizeMode && !collapsed}
                        onDragStart={() => setDragItemId(item.id)}
                        onDragOver={(e) => {
                          if (customizeMode && dragItemId) e.preventDefault();
                        }}
                        onDrop={() => {
                          if (customizeMode && dragItemId) {
                            reorderItemByDrop(grp.id, dragItemId, item.id);
                            setDragItemId(null);
                          }
                        }}
                        onMouseEnter={(e) => {
                          if (collapsed && !isMobile) {
                            if (hasSub) {
                              const rect = e.currentTarget.getBoundingClientRect();
                              openFlyout(item.id, rect.top);
                            } else {
                              setFlyoutState(null);
                            }
                          }
                        }}
                        onMouseLeave={() => {
                          if (collapsed && !isMobile && flyoutState?.id === item.id) {
                            scheduleCloseFlyout(item.id);
                          }
                        }}
                      >
                        <div className="flex items-center gap-1">
                          {customizeMode && !collapsed && (
                            <span
                              className="p-1 text-slate-400 cursor-grab shrink-0"
                              title="اسحب لإعادة الترتيب"
                            >
                              <GripVertical className="w-3.5 h-3.5" />
                            </span>
                          )}

                          <button
                            type="button"
                            onClick={(e) => handleItemMainClick(item, collapsed, e.currentTarget)}
                            title={collapsed ? item.label : undefined}
                            data-testid={`sidebar-item-${item.id}`}
                            className={`flex-1 flex items-center ${
                              collapsed ? 'justify-center px-2 relative' : 'justify-between px-3 text-right'
                            } py-2 rounded-xl text-sm font-medium transition-all duration-150 ${touchHeight} ${
                              active
                                ? 'bg-[#C89B3C] text-[#0A192F] font-bold shadow-sm'
                                : 'text-slate-200 hover:bg-white/10'
                            }`}
                          >
                            <span className="flex items-center gap-2.5 min-w-0">
                              <Icon className="w-4 h-4 shrink-0" />
                              {!collapsed && <span className="truncate">{item.label}</span>}
                            </span>

                            {collapsed && badgeCount > 0 && (
                              <span className="absolute top-1 left-1 min-w-[16px] h-[16px] px-1 rounded-md bg-red-600 text-white text-[9px] font-bold flex items-center justify-center tabular-nums">
                                {badgeCount}
                              </span>
                            )}

                            {!collapsed && (
                              <span className="flex items-center gap-1.5 shrink-0">
                                {badgeCount > 0 && (
                                  <span
                                    className={`text-[11px] font-bold tabular-nums px-1.5 py-0.5 rounded-md ${
                                      active
                                        ? 'bg-[#0A192F]/15 text-[#0A192F]'
                                        : 'bg-[#C89B3C]/20 text-[#D4AF37]'
                                    }`}
                                  >
                                    {badgeCount}
                                  </span>
                                )}
                              </span>
                            )}
                          </button>

                          {/* Expand/Collapse Submenu Toggle */}
                          {!collapsed && hasSub && !customizeMode && (
                            <button
                              type="button"
                              onClick={() => toggleItemExpand(item.id)}
                              aria-label={`فتح القائمة الفرعية لـ ${item.label}`}
                              data-testid={`sidebar-expand-${item.id}`}
                              className="p-2 rounded-lg text-slate-300 hover:bg-white/10 hover:text-white shrink-0"
                            >
                              {isExpanded ? (
                                <ChevronDown className="w-3.5 h-3.5" />
                              ) : (
                                <ChevronLeft className="w-3.5 h-3.5" />
                              )}
                            </button>
                          )}

                          {/* Pin Favorite Quick Icon (when expanded & not in customize or in customize) */}
                          {!collapsed && customizeMode && (
                            <div className="flex items-center gap-0.5 shrink-0">
                              <button
                                type="button"
                                onClick={() => toggleFavorite(item.id)}
                                className={`p-1.5 rounded-lg ${
                                  isFav ? 'text-[#D4AF37]' : 'text-slate-400 hover:text-white'
                                }`}
                                title={isFav ? 'إزالة من المفضلة' : 'تثبيت في المفضلة'}
                              >
                                <Pin className="w-3.5 h-3.5" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === 0}
                                onClick={() => moveItemInGroup(grp.id, item.id, -1)}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                                aria-label="تحريك لأعلى"
                              >
                                <ArrowUp className="w-3 h-3" />
                              </button>
                              <button
                                type="button"
                                disabled={idx === items.length - 1}
                                onClick={() => moveItemInGroup(grp.id, item.id, 1)}
                                className="p-1 text-slate-400 hover:text-white disabled:opacity-30"
                                aria-label="تحريك لأسفل"
                              >
                                <ArrowDown className="w-3 h-3" />
                              </button>
                              {!item.lockedVisible && (
                                <button
                                  type="button"
                                  onClick={() => toggleHidden(item.id)}
                                  className="p-1 text-slate-400 hover:text-white"
                                  title={isHidden ? 'إظهار في القائمة' : 'إخفاء من القائمة'}
                                >
                                  {isHidden ? <EyeOff className="w-3.5 h-3.5" /> : <Eye className="w-3.5 h-3.5" />}
                                </button>
                              )}
                            </div>
                          )}
                        </div>

                        {/* Expanded Sub-menu List */}
                        {isExpanded && !customizeMode && (
                          <div className="mt-1 mr-5 pr-3 border-r border-white/15 space-y-0.5">
                            {item.allowedSubItems.map((sub) => {
                              const subActive =
                                activeSection === sub.targetSection &&
                                (sectionSubAction === sub.subAction ||
                                  (!sectionSubAction && item.defaultSubAction === sub.subAction));
                              const subBadge = getBadgeCount(sub.badgeKey);
                              return (
                                <button
                                  key={sub.id}
                                  type="button"
                                  onClick={() => handleSubItemClick(sub)}
                                  data-testid={`sidebar-sub-${sub.id}`}
                                  className={`w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-right transition-colors ${
                                    isMobile ? 'min-h-[40px]' : 'min-h-[34px]'
                                  } ${
                                    subActive
                                      ? 'bg-white/15 text-[#D4AF37] font-bold'
                                      : 'text-slate-300 hover:bg-white/10 hover:text-white'
                                  }`}
                                >
                                  <span className="truncate">{sub.label}</span>
                                  {subBadge > 0 && (
                                    <span className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded bg-red-600/90 text-white shrink-0">
                                      {subBadge}
                                    </span>
                                  )}
                                </button>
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
          );
        })}

        {/* Sidebar Customization Controls */}
        {!collapsed && (
          <div className="pt-2 border-t border-white/10 space-y-1.5">
            <button
              type="button"
              onClick={() => setCustomizeMode((m) => !m)}
              data-testid="sidebar-customize-toggle"
              className={`w-full flex items-center justify-between px-3 py-2 rounded-xl text-xs font-semibold transition-colors ${
                customizeMode
                  ? 'bg-[#C89B3C]/20 text-[#D4AF37] border border-[#C89B3C]/40'
                  : 'text-slate-300 hover:bg-white/10'
              }`}
            >
              <span className="flex items-center gap-2">
                <Sliders className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>{customizeMode ? 'إنهاء تخصيص القائمة' : 'تخصيص القائمة والمفضلة'}</span>
              </span>
            </button>

            {customizeMode && (
              <button
                type="button"
                onClick={onResetPrefs}
                className="w-full flex items-center justify-center gap-1.5 px-3 py-1.5 rounded-lg border border-white/10 text-[11px] text-slate-300 hover:text-white hover:bg-white/5"
              >
                <RotateCcw className="w-3 h-3" />
                <span>استعادة الترتيب الافتراضي</span>
              </button>
            )}
          </div>
        )}
      </div>
    );
  };

  return (
    <>
      {/* Desktop Expandable / Collapsible Sidebar */}
      <aside
        ref={desktopAsideRef}
        data-testid="desktop-sidebar"
        className={`hidden lg:flex lg:flex-col lg:fixed lg:inset-y-0 lg:right-0 bg-[#0A192F] text-white border-l border-slate-800 no-print z-30 transition-all duration-200 ${
          prefs.collapsed ? 'lg:w-[76px]' : 'lg:w-72'
        }`}
      >
        <div
          className={`border-b border-white/10 flex items-center ${
            prefs.collapsed ? 'justify-center p-3.5' : 'justify-between gap-3 px-4 py-4'
          }`}
        >
          <div className="flex items-center gap-3 min-w-0">
            <BrandEmblem size={prefs.collapsed ? 'sm' : 'md'} />
            {!prefs.collapsed && (
              <div className="min-w-0">
                <p className="font-display font-bold text-sm text-[#D4AF37] truncate">
                  {teacherName}
                </p>
                <p className="text-[11px] text-slate-300 truncate">القائمة الرئيسية</p>
              </div>
            )}
          </div>
        </div>

        <nav className="flex-1 p-3 overflow-y-auto">
          {renderNavBody(false, prefs.collapsed)}
        </nav>

        {/* Fixed Flyout Popover for Collapsed Desktop Rail */}
        {prefs.collapsed && flyoutState && (() => {
          const flyItem = permittedItemMap.get(flyoutState.id);
          if (!flyItem) return null;
          const isFav = prefs.favorites.includes(flyItem.id);
          const safeTop = Math.max(
            60,
            Math.min(
              typeof window !== 'undefined' ? window.innerHeight - 280 : 400,
              flyoutState.top
            )
          );
          return (
            <div
              data-testid="sidebar-collapsed-flyout"
              style={{ top: `${safeTop}px`, right: '76px' }}
              onMouseEnter={() => openFlyout(flyoutState.id, flyoutState.top)}
              onMouseLeave={() => scheduleCloseFlyout(flyoutState.id)}
              className="fixed w-64 rounded-xl border border-slate-700 bg-[#0D1B30] shadow-2xl p-2.5 z-50 text-right space-y-1"
            >
              <div className="flex items-center justify-between px-2.5 py-1.5 border-b border-white/10">
                <button
                  type="button"
                  onClick={() => {
                    setFlyoutState(null);
                    onNavigate(flyItem.targetSection, flyItem.defaultSubAction);
                  }}
                  className="text-xs font-bold text-[#D4AF37] hover:underline"
                >
                  {flyItem.label}
                </button>
                <div className="flex items-center gap-1">
                  <button
                    type="button"
                    onClick={() => toggleFavorite(flyItem.id)}
                    className={`p-1 rounded ${
                      isFav ? 'text-[#D4AF37]' : 'text-slate-400 hover:text-white'
                    }`}
                    title={isFav ? 'إزالة من المفضلة' : 'تثبيت في المفضلة'}
                  >
                    <Pin className="w-3.5 h-3.5" />
                  </button>
                  <button
                    type="button"
                    onClick={() => setFlyoutState(null)}
                    className="p-1 text-slate-400 hover:text-white"
                    aria-label="إغلاق"
                  >
                    <X className="w-3.5 h-3.5" />
                  </button>
                </div>
              </div>
              <div className="space-y-0.5 max-h-60 overflow-y-auto">
                {flyItem.allowedSubItems.map((sub) => {
                  const subBadge = getBadgeCount(sub.badgeKey);
                  return (
                    <button
                      key={sub.id}
                      type="button"
                      onClick={() => handleSubItemClick(sub)}
                      className="w-full flex items-center justify-between gap-2 px-2.5 py-2 rounded-lg text-xs text-slate-200 hover:bg-white/10 hover:text-[#D4AF37] transition-colors"
                    >
                      <span className="truncate">{sub.label}</span>
                      {subBadge > 0 && (
                        <span className="text-[10px] font-bold tabular-nums px-1.5 py-0.5 rounded bg-[#C89B3C]/20 text-[#D4AF37]">
                          {subBadge}
                        </span>
                      )}
                    </button>
                  );
                })}
              </div>
            </div>
          );
        })()}

        <div
          className={`border-t border-white/10 flex items-center ${
            prefs.collapsed ? 'justify-center p-3' : 'gap-3 p-4'
          }`}
        >
          {!prefs.collapsed && (
            <>
              <TeacherAvatar size="sm" />
              <div className="min-w-0 flex-1">
                <p className="text-xs font-semibold truncate">{userDisplayName}</p>
                <p className="text-[11px] text-slate-400 truncate font-mono" dir="ltr">
                  {phone}
                </p>
              </div>
            </>
          )}
          <button
            type="button"
            onClick={onLogout}
            className="p-2 rounded-lg text-slate-300 hover:bg-white/10 hover:text-red-400"
            title="تسجيل الخروج"
            aria-label="تسجيل الخروج"
          >
            <LogOut className="w-4 h-4" />
          </button>
        </div>
      </aside>

      {/* Mobile & Tablet Slide-In Drawer */}
      {mobileMenuOpen && (
        <div className="fixed inset-0 z-50 lg:hidden flex no-print" data-testid="mobile-sidebar-drawer">
          <div
            className="fixed inset-0 bg-slate-950/60 backdrop-blur-sm"
            onClick={onCloseMobileMenu}
          />
          <div className="relative w-80 max-w-[88vw] bg-[#0A192F] text-white h-full flex flex-col z-10 p-4 shadow-2xl">
            <div className="flex items-center justify-between pb-3 border-b border-white/10">
              <div className="flex items-center gap-2.5 min-w-0">
                <BrandEmblem size="sm" />
                <span className="font-display font-bold text-sm text-[#D4AF37] truncate">
                  {teacherName}
                </span>
              </div>
              <button
                type="button"
                onClick={onCloseMobileMenu}
                className="p-2 rounded-lg text-slate-300 hover:bg-white/10 min-w-[44px] min-h-[44px] flex items-center justify-center"
                aria-label="إغلاق القائمة"
              >
                <X className="w-5 h-5" />
              </button>
            </div>
            <nav className="flex-1 py-4 overflow-y-auto">{renderNavBody(true, false)}</nav>
            <button
              type="button"
              onClick={onLogout}
              className="mt-auto flex items-center gap-2 px-3.5 py-3 rounded-xl text-sm text-red-300 hover:bg-white/10 min-h-[44px]"
            >
              <LogOut className="w-4 h-4" />
              <span>تسجيل الخروج</span>
            </button>
          </div>
        </div>
      )}
    </>
  );
};
