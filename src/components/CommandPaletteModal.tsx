import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  Archive,
  ArrowLeft,
  ArrowRight,
  Award,
  Bell,
  BookMarked,
  BookOpen,
  Calendar,
  CalendarCheck,
  Check,
  ChevronDown,
  Clock,
  Command,
  Compass,
  Copy,
  FileSpreadsheet,
  FileText,
  GraduationCap,
  HelpCircle,
  Layers,
  MessageCircle,
  Mic,
  MicOff,
  Moon,
  Palette,
  PenTool,
  RefreshCw,
  Search,
  Sparkles,
  Sun,
  Trash2,
  UserPlus,
  Users,
  Video,
  Wallet,
  X,
  Zap,
} from 'lucide-react';
import type {
  Announcement,
  BookletInventoryItem,
  DiplomaCourse,
  DiplomaExam,
  DiplomaLesson,
  DiplomaSource,
  DiplomaTask,
  Exam,
  Group,
  JoinRequest,
  LibraryItem,
  MakeupRequest,
  Payment,
  PlatformExpense,
  QuestionBankItem,
  ScheduleSlot,
  SmartWhiteboard,
  Student,
  StudentQuestion,
  VideoLesson,
} from '../types';
import type { NavSection } from './DashboardView';
import { SIDEBAR_ITEMS } from './MainSidebar';
import { buildWhatsAppUrl, isValidWhatsAppPhone } from '../lib/whatsapp';
import type { ThemeMode } from './TopBarHeader';
import {
  buildHighlightSegments,
  clearRecentSearchQueries,
  formatSearchDateArabic,
  getMatchTypeBadgeLabel,
  loadLocalAutoNotebooksForSearch,
  loadLocalLessonPacksForSearch,
  loadRecentSearchQueries,
  saveRecentSearchQuery,
  scoreSearchFields,
  type SearchMatchType,
} from '../lib/universalSearchEngine';

export type SearchCategoryKey =
  | 'all'
  | 'best'
  | 'students'
  | 'groups'
  | 'exams'
  | 'library'
  | 'questions'
  | 'saved_packs'
  | 'media'
  | 'finance'
  | 'schedule_news'
  | 'requests'
  | 'booklets'
  | 'diploma'
  | 'pages'
  | 'actions'
  | 'recent';

interface PreviewDetail {
  title: string;
  subtitle: string;
  badge: string;
  copyText?: string;
  sections: Array<{
    heading: string;
    body?: string;
    bullets?: string[];
  }>;
  primaryActionLabel?: string;
  onPrimaryAction?: () => void;
}

interface CommandItem {
  id: string;
  group: Exclude<SearchCategoryKey, 'all' | 'best'>;
  title: string;
  subtitle: string;
  badge: string;
  score: number;
  matchType?: SearchMatchType;
  matchLabel?: string;
  snippet?: string;
  isArchived?: boolean;
  icon: React.ComponentType<{ className?: string }>;
  whatsappUrl?: string;
  onSelect: () => void;
  onPreview?: () => void;
}

interface RecentCmdEntry {
  id: string;
  title: string;
  subtitle: string;
  target: NavSection;
  subAction?: string;
}

const RECENT_CMD_KEY = 'mr_aboo_cmd_recent_v1';

function loadRecentEntries(): RecentCmdEntry[] {
  try {
    const raw = localStorage.getItem(RECENT_CMD_KEY);
    if (!raw) return [];
    const parsed = JSON.parse(raw) as RecentCmdEntry[];
    return Array.isArray(parsed) ? parsed.slice(0, 6) : [];
  } catch {
    return [];
  }
}

function saveRecentEntry(entry: RecentCmdEntry): RecentCmdEntry[] {
  const prev = loadRecentEntries().filter((e) => e.id !== entry.id);
  const next = [entry, ...prev].slice(0, 6);
  try {
    localStorage.setItem(RECENT_CMD_KEY, JSON.stringify(next));
  } catch {
    // ignore quota errors
  }
  return next;
}

const HighlightedText: React.FC<{
  text: string;
  query: string;
  active?: boolean;
}> = ({ text, query, active }) => {
  if (!query.trim()) return <>{text}</>;
  const segments = buildHighlightSegments(text, query);
  return (
    <>
      {segments.map((seg, i) =>
        seg.highlight ? (
          <mark
            key={i}
            className={`rounded px-0.5 font-extrabold ${
              active
                ? 'bg-[#D4AF37] text-[#0A192F]'
                : 'bg-[#D4AF37]/30 text-[#0A192F] dark:bg-[#D4AF37]/35 dark:text-[#FCE7A2]'
            }`}
          >
            {seg.text}
          </mark>
        ) : (
          <React.Fragment key={i}>{seg.text}</React.Fragment>
        )
      )}
    </>
  );
};

interface SpeechRecognitionInstance {
  lang: string;
  interimResults: boolean;
  maxAlternatives: number;
  start: () => void;
  stop: () => void;
  onresult: ((ev: { results: ArrayLike<ArrayLike<{ transcript: string }>> }) => void) | null;
  onerror: (() => void) | null;
  onend: (() => void) | null;
}

function getSpeechRecognitionCtor(): (new () => SpeechRecognitionInstance) | null {
  if (typeof window === 'undefined') return null;
  const w = window as unknown as {
    SpeechRecognition?: new () => SpeechRecognitionInstance;
    webkitSpeechRecognition?: new () => SpeechRecognitionInstance;
  };
  return w.SpeechRecognition || w.webkitSpeechRecognition || null;
}

const CATEGORY_META: Record<
  SearchCategoryKey,
  { label: string; icon: React.ComponentType<{ className?: string }> }
> = {
  all: { label: 'الكل', icon: Search },
  best: { label: 'الأفضل مطابقة', icon: Award },
  students: { label: 'الطلاب', icon: Users },
  groups: { label: 'المجموعات', icon: GraduationCap },
  exams: { label: 'الامتحانات', icon: FileSpreadsheet },
  library: { label: 'المكتبة والدروس', icon: BookOpen },
  questions: { label: 'بنك الأسئلة', icon: HelpCircle },
  saved_packs: { label: 'المذكرات المحفوظة', icon: BookMarked },
  media: { label: 'الفيديوهات والسبورة', icon: Video },
  finance: { label: 'المدفوعات والمصروفات', icon: Wallet },
  schedule_news: { label: 'الجدول والإعلانات', icon: Calendar },
  requests: { label: 'الطلبات والأسئلة', icon: UserPlus },
  booklets: { label: 'الملازم', icon: FileText },
  diploma: { label: 'الدبلومة التربوية', icon: Layers },
  pages: { label: 'الأقسام والصفحات', icon: Compass },
  actions: { label: 'الأوامر الفورية', icon: Zap },
  recent: { label: 'زرتها مؤخراً', icon: Clock },
};

const GROUP_DISPLAY_ORDER: Array<Exclude<SearchCategoryKey, 'all' | 'best'>> = [
  'recent',
  'actions',
  'students',
  'groups',
  'exams',
  'library',
  'questions',
  'saved_packs',
  'media',
  'finance',
  'schedule_news',
  'requests',
  'booklets',
  'diploma',
  'pages',
];

export interface CommandPaletteModalProps {
  open: boolean;
  onClose: () => void;
  onNavigate: (section: NavSection, subAction?: string) => void;
  isSectionPermitted: (section: NavSection) => boolean;
  students: Student[];
  groups: Group[];
  exams: Exam[];
  libraryItems: LibraryItem[];
  questionBank?: QuestionBankItem[];
  payments?: Payment[];
  expenses?: PlatformExpense[];
  schedule?: ScheduleSlot[];
  announcements?: Announcement[];
  joinRequests?: JoinRequest[];
  makeupRequests?: MakeupRequest[];
  studentQuestions?: StudentQuestion[];
  booklets?: BookletInventoryItem[];
  videoLessons?: VideoLesson[];
  whiteboards?: SmartWhiteboard[];
  diplomaCourses?: DiplomaCourse[];
  diplomaLessons?: DiplomaLesson[];
  diplomaSources?: DiplomaSource[];
  diplomaTasks?: DiplomaTask[];
  diplomaExams?: DiplomaExam[];
  initialQuery?: string;
  onSelectLibraryItem?: (item: LibraryItem) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
  onManualSync?: () => Promise<void>;
  isOnline: boolean;
  themeMode: ThemeMode;
  onChangeThemeMode: (mode: ThemeMode) => void;
  teacherName: string;
}

export const CommandPaletteModal: React.FC<CommandPaletteModalProps> = ({
  open,
  onClose,
  onNavigate,
  isSectionPermitted,
  students,
  groups,
  exams,
  libraryItems,
  questionBank = [],
  payments = [],
  expenses = [],
  schedule = [],
  announcements = [],
  joinRequests = [],
  makeupRequests = [],
  studentQuestions = [],
  booklets = [],
  videoLessons = [],
  whiteboards = [],
  diplomaCourses = [],
  diplomaLessons = [],
  diplomaSources = [],
  diplomaTasks = [],
  diplomaExams = [],
  initialQuery = '',
  onSelectLibraryItem,
  onOpenSmartAssistant,
  onManualSync,
  isOnline,
  themeMode,
  onChangeThemeMode,
  teacherName,
}) => {
  const [query, setQuery] = useState('');
  const [selectedCategory, setSelectedCategory] = useState<SearchCategoryKey>('all');
  const [includeArchived, setIncludeArchived] = useState(true);
  const [expandedGroups, setExpandedGroups] = useState<Record<string, boolean>>({});
  const [activeIndex, setActiveIndex] = useState(0);
  const [recentEntries, setRecentEntries] = useState<RecentCmdEntry[]>(() => loadRecentEntries());
  const [recentQueries, setRecentQueries] = useState<string[]>(() => loadRecentSearchQueries());
  const [previewDetail, setPreviewDetail] = useState<PreviewDetail | null>(null);
  const [copiedId, setCopiedId] = useState(false);
  const [listening, setListening] = useState(false);
  const [localVersion, setLocalVersion] = useState(0);

  const inputRef = useRef<HTMLInputElement>(null);
  const listRef = useRef<HTMLDivElement>(null);
  const recognitionRef = useRef<SpeechRecognitionInstance | null>(null);

  const speechSupported = useMemo(() => Boolean(getSpeechRecognitionCtor()), []);

  useEffect(() => {
    if (open) {
      setQuery(initialQuery || '');
      setSelectedCategory('all');
      setExpandedGroups({});
      setActiveIndex(0);
      setPreviewDetail(null);
      setCopiedId(false);
      setRecentEntries(loadRecentEntries());
      setRecentQueries(loadRecentSearchQueries());
      setLocalVersion((v) => v + 1);
      window.setTimeout(() => inputRef.current?.focus(), 30);
    } else if (recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
    }
  }, [open, initialQuery]);

  // Read offline saved localStorage notebooks and lesson packs whenever modal opens
  const localAutoNotebooks = useMemo(
    () => (open ? loadLocalAutoNotebooksForSearch() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, localVersion]
  );
  const localLessonPacks = useMemo(
    () => (open ? loadLocalLessonPacksForSearch() : []),
    // eslint-disable-next-line react-hooks/exhaustive-deps
    [open, localVersion]
  );

  const recordQueryIfNeeded = (qStr: string) => {
    if (qStr.trim().length >= 2) {
      setRecentQueries(saveRecentSearchQuery(qStr));
    }
  };

  const navigateAndRemember = (
    id: string,
    title: string,
    subtitle: string,
    target: NavSection,
    subAction?: string
  ) => {
    recordQueryIfNeeded(query);
    setRecentEntries(saveRecentEntry({ id, title, subtitle, target, subAction }));
    onNavigate(target, subAction);
    onClose();
  };

  const toggleVoiceSearch = () => {
    const Ctor = getSpeechRecognitionCtor();
    if (!Ctor) return;
    if (listening && recognitionRef.current) {
      try {
        recognitionRef.current.stop();
      } catch {
        // ignore
      }
      setListening(false);
      return;
    }
    try {
      const rec = new Ctor();
      rec.lang = 'ar-EG';
      rec.interimResults = false;
      rec.maxAlternatives = 1;
      rec.onresult = (ev) => {
        const transcript = ev.results?.[0]?.[0]?.transcript || '';
        if (transcript.trim()) {
          setQuery(transcript.trim());
          setSelectedCategory('all');
          setPreviewDetail(null);
        }
      };
      rec.onerror = () => setListening(false);
      rec.onend = () => setListening(false);
      recognitionRef.current = rec;
      setListening(true);
      rec.start();
    } catch {
      setListening(false);
    }
  };

  const studentNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const s of students) map.set(s.id, s.fullName);
    return map;
  }, [students]);

  const groupNameById = useMemo(() => {
    const map = new Map<string, string>();
    for (const g of groups) map.set(g.id, g.name);
    return map;
  }, [groups]);

  const searchComputation = useMemo(() => {
    const rawQ = query.trim();
    const list: CommandItem[] = [];
    let hiddenArchivedCount = 0;

    // Quick actions
    const quickActions: Array<{
      id: string;
      title: string;
      subtitle: string;
      keywords: string;
      icon: React.ComponentType<{ className?: string }>;
      allowed: boolean;
      onSelect: () => void;
    }> = [
      {
        id: 'act_attendance',
        title: 'تسجيل حضور اليوم والحصص',
        subtitle: 'فتح دفتر الحضور والغياب السريع',
        keywords: 'حضور غياب حصة اليوم تسجيل متابعة',
        icon: CalendarCheck,
        allowed: isSectionPermitted('schedule_attendance'),
        onSelect: () =>
          navigateAndRemember(
            'act_attendance',
            'تسجيل حضور اليوم',
            'الحضور والجدول',
            'schedule_attendance',
            'attendance'
          ),
      },
      {
        id: 'act_exam_factory',
        title: 'إنشاء امتحان جديد بالذكاء أو من البنك',
        subtitle: 'مصنع الامتحانات التفاعلية والورقية',
        keywords: 'امتحان اختبار سؤال مصنع توليد ورقة',
        icon: FileSpreadsheet,
        allowed: isSectionPermitted('exams'),
        onSelect: () =>
          navigateAndRemember('act_exam_factory', 'مصنع الامتحانات', 'إنشاء اختبار جديد', 'exams', 'factory'),
      },
      {
        id: 'act_production',
        title: 'مركز إنتاج المذكرات والملخصات (A4)',
        subtitle: 'تحويل المنهج إلى ملخصات وأوراق عمل وبنك مراجعة',
        keywords: 'مذكرة ملخص إنتاج محتوى مراجعة pdf طباعة 2027',
        icon: Layers,
        allowed: isSectionPermitted('production_center'),
        onSelect: () =>
          navigateAndRemember('act_production', 'مركز إنتاج المحتوى', 'المذكرات والملخصات', 'production_center'),
      },
      {
        id: 'act_poster',
        title: 'استوديو الإنفوجرافيك متعدد الصفحات',
        subtitle: 'تحويل أي ملف أو درس لبوسترات تعليمية متناسقة',
        keywords: 'بوستر إنفوجرافيك تصميم ملخص بصري صورة',
        icon: Palette,
        allowed: isSectionPermitted('poster_studio'),
        onSelect: () =>
          navigateAndRemember('act_poster', 'استوديو الإنفوجرافيك', 'تصميم البوسترات', 'poster_studio'),
      },
      {
        id: 'act_whiteboard',
        title: 'فتح السبورة الذكية والبث المباشر',
        subtitle: 'شرح تفاعلي مباشر لطلاب المجموعات',
        keywords: 'سبورة شرح بث مباشر رسم لايف',
        icon: PenTool,
        allowed: isSectionPermitted('smart_whiteboard'),
        onSelect: () =>
          navigateAndRemember('act_whiteboard', 'السبورة الذكية', 'الشرح والبث المباشر', 'smart_whiteboard'),
      },
      {
        id: 'act_payments',
        title: 'التحصيل المالي والاشتراكات والمصروفات',
        subtitle: 'مراجعة المتبقي واعتماد التحويلات الإلكترونية',
        keywords: 'مدفوعات فلوس اشتراك تحصيل مصروفات فودافون كاش انستاباي ايصال',
        icon: Wallet,
        allowed: isSectionPermitted('payments'),
        onSelect: () =>
          navigateAndRemember('act_payments', 'المدفوعات والمصروفات', 'التحصيل المالي', 'payments'),
      },
      {
        id: 'act_assistant',
        title: 'فتح المساعد التشغيلي الذكي والبحث في جوجل',
        subtitle: 'تنفيذ أوامر فورية والبحث في مناهج 2026 / 2027',
        keywords: 'مساعد ذكي ذكاء اصطناعي بحث جوجل انترنت أمر منهج 2026 2027',
        icon: Sparkles,
        allowed: Boolean(onOpenSmartAssistant),
        onSelect: () => {
          recordQueryIfNeeded(query);
          onClose();
          onOpenSmartAssistant?.(rawQ || undefined);
        },
      },
      {
        id: 'act_sync',
        title: 'مزامنة البيانات السحابية الآن',
        subtitle: isOnline ? 'رفع ومزامنة آخر التعديلات مع السحابة' : 'غير متصل حالياً — محفوظ محلياً',
        keywords: 'مزامنة حفظ سحابة تحديث اوفلاين',
        icon: RefreshCw,
        allowed: Boolean(onManualSync && isOnline),
        onSelect: () => {
          onClose();
          void onManualSync?.();
        },
      },
      {
        id: 'act_theme',
        title: themeMode === 'dark' ? 'التبديل إلى الوضع النهاري' : 'التبديل إلى الوضع الليلي',
        subtitle: 'تغيير فوري لمظهر المنصة',
        keywords: 'مظهر ثيم ليلي نهاري ألوان dark light',
        icon: themeMode === 'dark' ? Sun : Moon,
        allowed: true,
        onSelect: () => {
          onChangeThemeMode(themeMode === 'dark' ? 'light' : 'dark');
          onClose();
        },
      },
    ];

    if (!rawQ) {
      // Empty query view: Recent + Quick Actions + Saved local notebooks
      for (const rec of recentEntries) {
        if (!isSectionPermitted(rec.target)) continue;
        list.push({
          id: `rec_${rec.id}`,
          group: 'recent',
          title: rec.title,
          subtitle: rec.subtitle,
          badge: 'حديث',
          score: 500,
          icon: Clock,
          onSelect: () =>
            navigateAndRemember(rec.id, rec.title, rec.subtitle, rec.target, rec.subAction),
        });
      }
      for (const act of quickActions) {
        if (!act.allowed) continue;
        list.push({
          id: act.id,
          group: 'actions',
          title: act.title,
          subtitle: act.subtitle,
          badge: 'إجراء سريع',
          score: 400,
          icon: act.icon,
          onSelect: act.onSelect,
        });
      }
      for (const nb of localAutoNotebooks.slice(0, 3)) {
        list.push({
          id: `nb_empty_${nb.id}`,
          group: 'saved_packs',
          title: nb.title,
          subtitle: `مذكرة A4 محفوظة أوفلاين · ${nb.subject || nb.grade} · ${nb.pageCount} صفحات`,
          badge: 'محفوظة محلياً',
          score: 300,
          icon: BookMarked,
          onSelect: () =>
            setPreviewDetail({
              title: nb.title,
              subtitle: `${nb.subject} · ${nb.grade} · ${nb.pageCount} صفحات`,
              badge: 'مذكرة A4 محفوظة أوفلاين',
              copyText: nb.searchBody,
              sections: nb.pagesPreview.map((p) => ({
                heading: `صفحة ${p.pageNumber}: ${p.title}${p.questionsCount ? ` (${p.questionsCount} أسئلة)` : ''}`,
                bullets: p.bullets,
              })),
            }),
        });
      }
    } else {
      // 1. Quick Actions
      for (const act of quickActions) {
        if (!act.allowed) continue;
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'اسم الأمر', text: act.title, weight: 4 },
          { key: 'subtitle', label: 'وصف الأمر', text: act.subtitle, weight: 2 },
          { key: 'keywords', label: 'كلمات مفتاحية', text: act.keywords, weight: 2.5 },
        ]);
        if (m) {
          list.push({
            id: act.id,
            group: 'actions',
            title: act.title,
            subtitle: act.subtitle,
            badge: 'إجراء سريع',
            score: m.score + 20,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: act.icon,
            onSelect: act.onSelect,
          });
        }
      }

      // 2. Sidebar Pages & Subsections
      for (const item of SIDEBAR_ITEMS) {
        if (isSectionPermitted(item.targetSection)) {
          const m = scoreSearchFields(rawQ, [
            { key: 'label', label: 'اسم القسم', text: item.label, weight: 3.8 },
          ]);
          if (m) {
            list.push({
              id: `page_${item.id}`,
              group: 'pages',
              title: item.label,
              subtitle: 'قسم رئيسي في المنصة',
              badge: 'قسم رئيسي',
              score: m.score + 15,
              matchType: m.matchType,
              matchLabel: m.matchedLabel,
              icon: Compass,
              onSelect: () =>
                navigateAndRemember(
                  `page_${item.id}`,
                  item.label,
                  'قسم رئيسي',
                  item.targetSection,
                  item.defaultSubAction
                ),
            });
          }
        }
        for (const sub of item.subItems || []) {
          if (!isSectionPermitted(sub.targetSection)) continue;
          const m = scoreSearchFields(rawQ, [
            { key: 'label', label: 'اسم الصفحة', text: sub.label, weight: 3.6 },
            { key: 'parent', label: 'القسم الرئيسي', text: item.label, weight: 1.8 },
          ]);
          if (m) {
            list.push({
              id: `sub_${sub.id}`,
              group: 'pages',
              title: sub.label,
              subtitle: item.label,
              badge: 'صفحة فرعية',
              score: m.score,
              matchType: m.matchType,
              matchLabel: m.matchedLabel,
              icon: Compass,
              onSelect: () =>
                navigateAndRemember(
                  `sub_${sub.id}`,
                  sub.label,
                  item.label,
                  sub.targetSection,
                  sub.subAction
                ),
            });
          }
        }
      }

      // 3. Students (active + optional archived, NO hidden cap!)
      if (isSectionPermitted('students')) {
        for (const s of students) {
          const sGroupsText = (s.groupIds || [])
            .map((gid) => groupNameById.get(gid) || '')
            .filter(Boolean)
            .join(' ');
          const m = scoreSearchFields(rawQ, [
            { key: 'name', label: 'اسم الطالب', text: s.fullName, weight: 4.5 },
            { key: 'parentPhone', label: 'هاتف ولي الأمر', text: s.parentPhone, weight: 4, isPhone: true },
            { key: 'studentPhone', label: 'هاتف الطالب', text: s.studentPhone, weight: 4, isPhone: true },
            { key: 'studentCode', label: 'كود الطالب', text: s.studentCode, weight: 4.2, isCode: true },
            { key: 'parentCode', label: 'كود ولي الأمر', text: s.parentCode, weight: 4, isCode: true },
            { key: 'parentName', label: 'اسم ولي الأمر', text: s.parentName, weight: 2.8 },
            { key: 'grade', label: 'الصف الدراسي', text: `${s.stage} ${s.grade} ${s.system}`, weight: 2 },
            { key: 'groups', label: 'المجموعة', text: sGroupsText, weight: 2 },
            { key: 'subjects', label: 'المواد', text: (s.subjects || []).join(' '), weight: 1.8 },
            { key: 'affiliation', label: 'الجهة التعليمية', text: `${s.universityName || ''} ${s.facultyName || ''} ${s.azharCampus || ''}`, weight: 1.8 },
            { key: 'notes', label: 'ملاحظات الطالب', text: `${s.notes || ''} ${s.followUpPlan || ''}`, weight: 1.5, snippetEligible: true },
          ]);
          if (!m) continue;
          if (s.isArchived && !includeArchived) {
            hiddenArchivedCount += 1;
            continue;
          }
          const phone = s.parentPhone || s.studentPhone || '';
          const waUrl = isValidWhatsAppPhone(phone)
            ? buildWhatsAppUrl(
                phone,
                `السلام عليكم ولي أمر الطالب/ة ${s.fullName} — فريق ${teacherName}.`
              )
            : undefined;
          list.push({
            id: `stu_${s.id}`,
            group: 'students',
            title: s.fullName,
            subtitle: `${s.grade}${phone ? ` · ${phone}` : ''}${s.studentCode ? ` · كود: ${s.studentCode}` : ''}${s.isArchived ? ' · مؤرشف' : ''}`,
            badge: s.isArchived ? 'طالب مؤرشف' : 'طالب',
            score: s.isArchived ? Math.max(10, m.score - 60) : m.score + 40,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            isArchived: s.isArchived,
            icon: s.isArchived ? Archive : Users,
            whatsappUrl: waUrl || undefined,
            onSelect: () =>
              navigateAndRemember(`stu_${s.id}`, s.fullName, s.grade, 'students', 'profiles'),
            onPreview: () =>
              setPreviewDetail({
                title: s.fullName,
                subtitle: `${s.stage} · ${s.grade} · ${s.system}`,
                badge: s.isArchived ? 'طالب مؤرشف' : 'بطاقة طالب',
                copyText: `${s.fullName}\nالصف: ${s.grade}\nولي الأمر: ${s.parentName}\nهاتف ولي الأمر: ${s.parentPhone}\nكود الطالب: ${s.studentCode || '-'}\nملاحظات: ${s.notes || '-'}`,
                sections: [
                  {
                    heading: 'بيانات التواصل والأكواد',
                    bullets: [
                      `ولي الأمر: ${s.parentName || 'غير محدد'} (${s.parentPhone || 'بدون هاتف'})`,
                      s.studentPhone ? `هاتف الطالب: ${s.studentPhone}` : '',
                      s.studentCode ? `كود الطالب: ${s.studentCode}` : '',
                      s.parentCode ? `كود ولي الأمر: ${s.parentCode}` : '',
                      sGroupsText ? `المجموعات: ${sGroupsText}` : '',
                      s.monthlyFee ? `المصروفات الشهرية: ${s.monthlyFee} ج.م` : '',
                    ].filter(Boolean),
                  },
                  ...(s.notes || s.followUpPlan
                    ? [
                        {
                          heading: 'ملاحظات وخطة المتابعة',
                          body: [s.notes, s.followUpPlan].filter(Boolean).join('\n'),
                        },
                      ]
                    : []),
                ],
                primaryActionLabel: 'فتح قسم الطلاب',
                onPrimaryAction: () =>
                  navigateAndRemember(`stu_${s.id}`, s.fullName, s.grade, 'students', 'profiles'),
              }),
          });
        }

        // 4. Groups
        for (const g of groups) {
          const m = scoreSearchFields(rawQ, [
            { key: 'name', label: 'اسم المجموعة', text: g.name, weight: 4.2 },
            { key: 'subject', label: 'المادة', text: g.subject, weight: 2.8 },
            { key: 'grade', label: 'الصف', text: `${g.stage} ${g.grade} ${g.system}`, weight: 2.2 },
            { key: 'schedule', label: 'المواعيد', text: g.scheduleSummary, weight: 2 },
          ]);
          if (!m) continue;
          list.push({
            id: `grp_${g.id}`,
            group: 'groups',
            title: g.name,
            subtitle: `${g.subject} · ${g.grade}${g.scheduleSummary ? ` · ${g.scheduleSummary}` : ''} · ${g.status === 'active' ? 'نشطة' : 'متوقفة'}`,
            badge: 'مجموعة',
            score: m.score + 10,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: GraduationCap,
            onSelect: () =>
              navigateAndRemember(`grp_${g.id}`, g.name, `${g.subject} · ${g.grade}`, 'students', 'groups'),
          });
        }
      }

      // 5. Exams (incl. inside questions prompts!)
      if (isSectionPermitted('exams')) {
        for (const ex of exams) {
          const qPrompts = (ex.questions || []).map((q) => q.prompt).join(' · ');
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان الامتحان', text: ex.title, weight: 4.4 },
            { key: 'lesson', label: 'الوحدة والدرس', text: `${ex.unit || ''} ${ex.lesson || ''}`, weight: 3 },
            { key: 'subject', label: 'المادة والصف', text: `${ex.subject} ${ex.grade} ${ex.examCategory || ''}`, weight: 2.4 },
            { key: 'instructions', label: 'تعليمات الامتحان', text: ex.instructions, weight: 1.8, snippetEligible: true },
            { key: 'questions', label: 'داخل أسئلة الامتحان', text: qPrompts, weight: 1.5, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `ex_${ex.id}`,
            group: 'exams',
            title: ex.title,
            subtitle: `${ex.subject} · ${ex.grade} · ${ex.totalMarks} درجة · ${ex.published ? 'منشور' : 'مسودة'}`,
            badge: 'امتحان',
            score: m.score + 15,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: FileSpreadsheet,
            onSelect: () =>
              navigateAndRemember(`ex_${ex.id}`, ex.title, `${ex.subject} · ${ex.grade}`, 'exams', 'exams'),
          });
        }
      }

      // 6. Library items (deep search inside extractedText, description, unit, lesson, topic, fileName!)
      if (isSectionPermitted('library')) {
        for (const item of libraryItems) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان الدرس/الملف', text: item.title, weight: 4.4 },
            { key: 'lesson', label: 'الدرس', text: item.lesson, weight: 3.4 },
            { key: 'unit', label: 'الوحدة والموضوع', text: `${item.unit || ''} ${item.topic || ''} ${item.folder || ''}`, weight: 3 },
            { key: 'subject', label: 'المادة والصف', text: `${item.subject} ${item.grade} ${item.contentType}`, weight: 2.3 },
            { key: 'fileName', label: 'اسم الملف', text: item.fileName, weight: 2.2 },
            { key: 'description', label: 'الوصف', text: item.description, weight: 2, snippetEligible: true },
            { key: 'extractedText', label: 'داخل نص الملف', text: item.extractedText, weight: 1.6, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `lib_${item.id}`,
            group: 'library',
            title: item.title,
            subtitle: `${item.contentType} · ${item.subject} · ${item.lesson || item.grade}`,
            badge: 'مكتبة',
            score: m.score + 15,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: BookOpen,
            onSelect: () => {
              onSelectLibraryItem?.(item);
              navigateAndRemember(`lib_${item.id}`, item.title, `${item.subject} · ${item.grade}`, 'library');
            },
          });
        }
      }

      // 7. Question Bank
      if (isSectionPermitted('question_bank')) {
        for (const qb of questionBank) {
          const m = scoreSearchFields(rawQ, [
            { key: 'prompt', label: 'نص السؤال', text: qb.prompt, weight: 4 },
            { key: 'answer', label: 'الإجابة الصحيحة', text: qb.correctAnswer, weight: 3.2 },
            { key: 'options', label: 'داخل الاختيارات', text: (qb.options || []).join(' | '), weight: 2.4, snippetEligible: true },
            { key: 'explanation', label: 'داخل التفسير', text: qb.explanation, weight: 2.1, snippetEligible: true },
            { key: 'meta', label: 'الدرس والمادة', text: `${qb.subject} ${qb.grade} ${qb.unit || ''} ${qb.lesson || ''} ${qb.skill || ''} ${qb.sourceTitle || ''}`, weight: 2.3 },
          ]);
          if (!m) continue;
          list.push({
            id: `qb_${qb.id}`,
            group: 'questions',
            title: qb.prompt.length > 90 ? `${qb.prompt.slice(0, 90)}…` : qb.prompt,
            subtitle: `${qb.subject} · ${qb.grade} · ${qb.type} · ${qb.points} درجة`,
            badge: 'بنك الأسئلة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: HelpCircle,
            onSelect: () =>
              setPreviewDetail({
                title: qb.prompt,
                subtitle: `${qb.subject} · ${qb.grade} · ${qb.type} · ${qb.difficulty === 'easy' ? 'سهل' : qb.difficulty === 'hard' ? 'صعب' : 'متوسط'}`,
                badge: 'سؤال من بنك الأسئلة',
                copyText: `${qb.prompt}\n${(qb.options || []).map((o, idx) => `${idx + 1}) ${o}`).join('\n')}\nالإجابة: ${qb.correctAnswer}${qb.explanation ? `\nالتفسير: ${qb.explanation}` : ''}`,
                sections: [
                  ...(qb.options && qb.options.length > 0
                    ? [{ heading: 'الاختيارات', bullets: qb.options }]
                    : []),
                  { heading: 'الإجابة النموذجية', body: qb.correctAnswer || 'غير محددة' },
                  ...(qb.explanation ? [{ heading: 'الشرح والتفسير', body: qb.explanation }] : []),
                ],
                primaryActionLabel: 'فتح بنك الأسئلة',
                onPrimaryAction: () =>
                  navigateAndRemember(
                    `qb_${qb.id}`,
                    qb.prompt.slice(0, 48),
                    `${qb.subject} · ${qb.grade}`,
                    'question_bank'
                  ),
              }),
          });
        }
      }

      // 8. Offline-saved Auto A4 Notebooks & Lesson Packs (localStorage)
      for (const nb of localAutoNotebooks) {
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'عنوان المذكرة', text: nb.title, weight: 4.2 },
          { key: 'meta', label: 'المادة والصف', text: `${nb.subject} ${nb.stage} ${nb.grade}`, weight: 2.8 },
          { key: 'body', label: 'داخل صفحات المذكرة', text: nb.searchBody, weight: 1.7, snippetEligible: true },
        ]);
        if (!m) continue;
        list.push({
          id: `nb_${nb.id}`,
          group: 'saved_packs',
          title: nb.title,
          subtitle: `مذكرة A4 محفوظة أوفلاين · ${nb.subject || nb.grade} · ${nb.pageCount} صفحات${nb.createdAt ? ` · ${formatSearchDateArabic(nb.createdAt)}` : ''}`,
          badge: 'مذكرة A4',
          score: m.score + 10,
          matchType: m.matchType,
          matchLabel: m.matchedLabel,
          snippet: m.snippet,
          icon: BookMarked,
          onSelect: () =>
            setPreviewDetail({
              title: nb.title,
              subtitle: `${nb.subject} · ${nb.grade} · ${nb.pageCount} صفحات`,
              badge: 'مذكرة A4 محفوظة محلياً (أوفلاين)',
              copyText: nb.searchBody,
              sections: nb.pagesPreview.map((p) => ({
                heading: `صفحة ${p.pageNumber}: ${p.title}${p.questionsCount ? ` (${p.questionsCount} أسئلة)` : ''}`,
                bullets: p.bullets,
              })),
            }),
        });
      }

      for (const pack of localLessonPacks) {
        const m = scoreSearchFields(rawQ, [
          { key: 'title', label: 'عنوان الحزمة', text: pack.title, weight: 4 },
          { key: 'meta', label: 'المادة والصف', text: `${pack.subject} ${pack.stage} ${pack.grade}`, weight: 2.6 },
          { key: 'body', label: 'داخل البطاقات والأسئلة', text: pack.searchBody, weight: 1.6, snippetEligible: true },
        ]);
        if (!m) continue;
        list.push({
          id: `lpk_${pack.id}`,
          group: 'saved_packs',
          title: pack.title,
          subtitle: `حزمة درس محفوظة · ${pack.subject || pack.grade} · ${pack.examQuestionsCount} سؤال · ${pack.flashcardsCount} بطاقة`,
          badge: 'حزمة درس',
          score: m.score,
          matchType: m.matchType,
          matchLabel: m.matchedLabel,
          snippet: m.snippet,
          icon: Layers,
          onSelect: () =>
            setPreviewDetail({
              title: pack.title,
              subtitle: `${pack.subject} · ${pack.grade}`,
              badge: 'حزمة درس محفوظة محلياً (أوفلاين)',
              copyText: pack.searchBody,
              sections: [
                ...(pack.quickCards.length > 0
                  ? [{ heading: 'البطاقات السريعة', bullets: pack.quickCards }]
                  : []),
                ...(pack.questionsPreview.length > 0
                  ? [{ heading: 'عينة الأسئلة', bullets: pack.questionsPreview }]
                  : []),
              ],
            }),
        });
      }

      // 9. Video Lessons & Smart Whiteboards
      if (isSectionPermitted('video_studio')) {
        for (const v of videoLessons) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان الفيديو', text: v.title, weight: 4.1 },
            { key: 'lesson', label: 'الوحدة والدرس', text: `${v.unit || ''} ${v.lesson || ''}`, weight: 3 },
            { key: 'meta', label: 'المادة والصف', text: `${v.subject} ${v.grade}`, weight: 2.2 },
            { key: 'desc', label: 'وصف الفيديو', text: v.description, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `vid_${v.id}`,
            group: 'media',
            title: v.title,
            subtitle: `فيديو · ${v.subject} · ${v.grade}${v.durationMinutes ? ` · ${v.durationMinutes} د` : ''}`,
            badge: 'فيديو',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: Video,
            onSelect: () =>
              navigateAndRemember(`vid_${v.id}`, v.title, `فيديو · ${v.subject}`, 'video_studio'),
          });
        }
      }

      if (isSectionPermitted('smart_whiteboard')) {
        for (const wb of whiteboards) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان السبورة', text: wb.title, weight: 4 },
            { key: 'meta', label: 'المادة والصف', text: `${wb.subject} ${wb.grade || ''} ${wb.lectureSessionLabel || ''}`, weight: 2.3 },
            { key: 'desc', label: 'وصف السبورة', text: wb.description, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `wb_${wb.id}`,
            group: 'media',
            title: wb.title,
            subtitle: `سبورة ذكية · ${wb.subject}${wb.isLive ? ' · بث مباشر الآن' : ''}`,
            badge: wb.isLive ? 'بث مباشر' : 'سبورة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: PenTool,
            onSelect: () =>
              navigateAndRemember(`wb_${wb.id}`, wb.title, 'السبورة الذكية', 'smart_whiteboard'),
          });
        }
      }

      // 10. Payments & Expenses
      if (isSectionPermitted('payments')) {
        for (const p of payments) {
          const sName = p.studentName || studentNameById.get(p.studentId) || '';
          const m = scoreSearchFields(rawQ, [
            { key: 'receipt', label: 'رقم الإيصال', text: p.receiptCode, weight: 4.5, isCode: true },
            { key: 'student', label: 'اسم الطالب', text: sName, weight: 3.6 },
            { key: 'month', label: 'الشهر وطريقة الدفع', text: `${p.monthKey} ${p.method} ${p.status === 'paid' ? 'مدفوع' : p.status === 'partial' ? 'جزئي' : 'غير مدفوع'}`, weight: 2.4 },
            { key: 'amount', label: 'المبلغ', text: `${p.paidAmount} ${p.requiredAmount}`, weight: 2.2 },
            { key: 'notes', label: 'ملاحظات الدفع', text: p.notes, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `pay_${p.id}`,
            group: 'finance',
            title: `${sName || 'سداد اشتراك'} — ${p.monthKey}`,
            subtitle: `مدفوع ${p.paidAmount} / ${p.requiredAmount} ج.م · ${p.method}${p.receiptCode ? ` · إيصال: ${p.receiptCode}` : ''}`,
            badge: p.status === 'paid' ? 'مدفوع' : p.status === 'partial' ? 'جزئي' : 'غير مدفوع',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: Wallet,
            onSelect: () =>
              navigateAndRemember(`pay_${p.id}`, sName || p.monthKey, 'المدفوعات والمصروفات', 'payments'),
          });
        }

        for (const exp of expenses) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'بند المصروف', text: exp.title, weight: 4 },
            { key: 'cat', label: 'التصنيف', text: `${exp.category} ${exp.monthKey}`, weight: 2.4 },
            { key: 'notes', label: 'ملاحظات', text: exp.notes, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `exp_${exp.id}`,
            group: 'finance',
            title: exp.title,
            subtitle: `مصروف · ${exp.category} · ${exp.amount} ج.م · ${exp.date}`,
            badge: 'مصروف',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: Wallet,
            onSelect: () =>
              navigateAndRemember(`exp_${exp.id}`, exp.title, 'المصروفات', 'payments', 'expenses'),
          });
        }
      }

      // 11. Schedule & Announcements
      if (isSectionPermitted('schedule_attendance')) {
        for (const slot of schedule) {
          const m = scoreSearchFields(rawQ, [
            { key: 'group', label: 'اسم المجموعة', text: slot.groupName, weight: 3.6 },
            { key: 'day', label: 'اليوم والموعد', text: `${slot.dayOfWeek} ${slot.startTime} ${slot.endTime}`, weight: 3.2 },
            { key: 'meta', label: 'المادة والصف', text: `${slot.subject} ${slot.grade}`, weight: 2.3 },
            { key: 'notes', label: 'ملاحظات الحصة', text: slot.notes, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `sch_${slot.id}`,
            group: 'schedule_news',
            title: `${slot.groupName} — ${slot.dayOfWeek}`,
            subtitle: `${slot.startTime} - ${slot.endTime} · ${slot.subject} · ${slot.grade}`,
            badge: 'موعد حصة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: Calendar,
            onSelect: () =>
              navigateAndRemember(`sch_${slot.id}`, slot.groupName, `${slot.dayOfWeek} ${slot.startTime}`, 'schedule_attendance'),
          });
        }
      }

      if (isSectionPermitted('announcements')) {
        for (const ann of announcements) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان الإعلان', text: ann.title, weight: 4.1 },
            { key: 'body', label: 'داخل نص الإعلان', text: ann.body, weight: 2.2, snippetEligible: true },
            { key: 'category', label: 'التصنيف', text: ann.category, weight: 2 },
          ]);
          if (!m) continue;
          list.push({
            id: `ann_${ann.id}`,
            group: 'schedule_news',
            title: ann.title,
            subtitle: `إعلان · ${ann.category}${ann.pinned ? ' · مثبّت' : ''}`,
            badge: 'إعلان',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: Bell,
            onSelect: () =>
              setPreviewDetail({
                title: ann.title,
                subtitle: `${ann.category} · ${formatSearchDateArabic(ann.createdAt)}`,
                badge: ann.pinned ? 'إعلان مثبّت' : 'إعلان',
                copyText: `${ann.title}\n\n${ann.body}`,
                sections: [{ heading: 'نص الإعلان', body: ann.body }],
                primaryActionLabel: 'فتح الإعلانات',
                onPrimaryAction: () =>
                  navigateAndRemember(`ann_${ann.id}`, ann.title, 'الإعلانات', 'announcements'),
              }),
          });
        }
      }

      // 12. Join Requests, Makeup Requests, Student Questions
      if (isSectionPermitted('students')) {
        for (const jr of joinRequests) {
          const m = scoreSearchFields(rawQ, [
            { key: 'name', label: 'اسم المتقدم', text: jr.studentName, weight: 4.2 },
            { key: 'phone', label: 'رقم الهاتف', text: jr.parentPhone, weight: 3.8, isPhone: true },
            { key: 'sPhone', label: 'هاتف الطالب', text: jr.studentPhone, weight: 3.8, isPhone: true },
            { key: 'parent', label: 'ولي الأمر', text: jr.parentName, weight: 2.5 },
            { key: 'meta', label: 'الصف والمادة', text: `${jr.stage} ${jr.grade} ${jr.subject}`, weight: 2.2 },
            { key: 'notes', label: 'ملاحظات الطلب', text: jr.notes, weight: 1.7, snippetEligible: true },
          ]);
          if (!m) continue;
          const phone = jr.studentPhone || jr.parentPhone || '';
          const waUrl = isValidWhatsAppPhone(phone)
            ? buildWhatsAppUrl(phone, `أهلاً بك ${jr.studentName}، بخصوص طلب انضمامك لمنصة ${teacherName}.`)
            : undefined;
          list.push({
            id: `jr_${jr.id}`,
            group: 'requests',
            title: jr.studentName,
            subtitle: `طلب انضمام · ${jr.grade} · ${jr.status === 'pending' ? 'بانتظار المراجعة' : jr.status === 'approved' ? 'مقبول' : 'مرفوض'}`,
            badge: 'طلب انضمام',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: UserPlus,
            whatsappUrl: waUrl || undefined,
            onSelect: () =>
              navigateAndRemember(`jr_${jr.id}`, jr.studentName, 'طلبات الانضمام', 'students', 'join_requests'),
          });
        }
      }

      if (isSectionPermitted('schedule_attendance')) {
        for (const mr of makeupRequests) {
          const m = scoreSearchFields(rawQ, [
            { key: 'name', label: 'اسم الطالب', text: mr.studentName, weight: 3.8 },
            { key: 'meta', label: 'المادة والمجموعة', text: `${mr.subject} ${mr.targetGroupName} ${mr.missedDate}`, weight: 2.4 },
            { key: 'reason', label: 'سبب التعويض', text: mr.reason, weight: 1.9, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `mr_${mr.id}`,
            group: 'requests',
            title: `تعويض حصة: ${mr.studentName}`,
            subtitle: `${mr.subject} · ${mr.targetGroupName} · ${mr.missedDate}`,
            badge: 'طلب تعويض',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: CalendarCheck,
            onSelect: () =>
              navigateAndRemember(`mr_${mr.id}`, mr.studentName, 'طلبات التعويض', 'schedule_attendance', 'makeups'),
          });
        }
      }

      if (isSectionPermitted('question_bank')) {
        for (const sq of studentQuestions) {
          const m = scoreSearchFields(rawQ, [
            { key: 'q', label: 'نص سؤال الطالب', text: sq.questionText, weight: 3.9, snippetEligible: true },
            { key: 'name', label: 'اسم الطالب', text: sq.studentName, weight: 3.2 },
            { key: 'ans', label: 'إجابة المعلم', text: sq.teacherAnswer, weight: 2.2, snippetEligible: true },
            { key: 'meta', label: 'المادة والدرس', text: `${sq.subject} ${sq.grade} ${sq.lesson || ''}`, weight: 2 },
          ]);
          if (!m) continue;
          list.push({
            id: `sq_${sq.id}`,
            group: 'requests',
            title: sq.questionText.length > 85 ? `${sq.questionText.slice(0, 85)}…` : sq.questionText,
            subtitle: `سؤال من ${sq.studentName} · ${sq.subject} · ${sq.status === 'open' ? 'لم يُجب بعد' : 'تمت الإجابة'}`,
            badge: 'سؤال طالب',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: HelpCircle,
            onSelect: () =>
              navigateAndRemember(`sq_${sq.id}`, sq.studentName, 'استفسارات الطلاب', 'question_bank', 'inbox'),
          });
        }
      }

      // 13. Booklets inventory
      if (isSectionPermitted('payments') || isSectionPermitted('library')) {
        for (const bk of booklets) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'اسم الملزمة', text: bk.title, weight: 4.1 },
            { key: 'meta', label: 'المادة والصف', text: `${bk.subject} ${bk.grade}`, weight: 2.4 },
          ]);
          if (!m) continue;
          list.push({
            id: `bk_${bk.id}`,
            group: 'booklets',
            title: bk.title,
            subtitle: `${bk.subject} · ${bk.grade} · السعر: ${bk.unitPrice} ج.م · المخزون: ${bk.totalStock}`,
            badge: 'ملزمة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: FileText,
            onSelect: () =>
              navigateAndRemember(`bk_${bk.id}`, bk.title, 'مخزون الملازم', 'payments', 'booklets'),
          });
        }
      }

      // 14. Teacher Diploma records
      if (isSectionPermitted('teacher_diploma')) {
        for (const dc of diplomaCourses) {
          const m = scoreSearchFields(rawQ, [
            { key: 'name', label: 'مقرر الدبلومة', text: dc.name, weight: 4 },
            { key: 'desc', label: 'وصف المقرر', text: dc.description, weight: 2, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `dc_${dc.id}`,
            group: 'diploma',
            title: dc.name,
            subtitle: `مقرر دبلومة · ${dc.published ? 'منشور' : 'مسودة'}`,
            badge: 'مقرر دبلومة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: Layers,
            onSelect: () =>
              navigateAndRemember(`dc_${dc.id}`, dc.name, 'الدبلومة التربوية', 'teacher_diploma', 'courses'),
          });
        }

        for (const dl of diplomaLessons) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'درس الدبلومة', text: dl.title, weight: 3.9 },
            { key: 'exp', label: 'داخل شرح الدرس', text: `${dl.summary || ''} ${dl.explanation || ''}`, weight: 1.7, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `dl_${dl.id}`,
            group: 'diploma',
            title: dl.title,
            subtitle: 'درس في الدبلومة التربوية',
            badge: 'درس دبلومة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: BookOpen,
            onSelect: () =>
              navigateAndRemember(`dl_${dl.id}`, dl.title, 'الدبلومة التربوية', 'teacher_diploma', 'courses'),
          });
        }

        for (const ds of diplomaSources) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان المرجع', text: ds.title, weight: 4 },
            { key: 'meta', label: 'المقرر والكتاب', text: `${ds.courseName} ${ds.bookName} ${ds.lessonName || ''}`, weight: 2.6 },
            { key: 'body', label: 'داخل نص المرجع', text: `${ds.summary || ''} ${ds.extractedText || ''}`, weight: 1.5, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `ds_${ds.id}`,
            group: 'diploma',
            title: ds.title,
            subtitle: `مرجع دبلومة · ${ds.courseName} · ${ds.bookName}`,
            badge: 'مرجع دبلومة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            snippet: m.snippet,
            icon: FileText,
            onSelect: () =>
              navigateAndRemember(`ds_${ds.id}`, ds.title, ds.courseName, 'teacher_diploma', 'libraries'),
          });
        }

        for (const dt of diplomaTasks) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'عنوان التكليف', text: dt.title, weight: 4 },
            { key: 'meta', label: 'المقرر', text: dt.courseName, weight: 2.4 },
            { key: 'desc', label: 'تفاصيل التكليف', text: dt.description, weight: 1.8, snippetEligible: true },
          ]);
          if (!m) continue;
          list.push({
            id: `dt_${dt.id}`,
            group: 'diploma',
            title: dt.title,
            subtitle: `تكليف دبلومة · ${dt.courseName}${dt.dueDate ? ` · تسليم: ${dt.dueDate}` : ''}`,
            badge: 'تكليف',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: CalendarCheck,
            onSelect: () =>
              navigateAndRemember(`dt_${dt.id}`, dt.title, dt.courseName, 'teacher_diploma', 'tasks'),
          });
        }

        for (const de of diplomaExams) {
          const m = scoreSearchFields(rawQ, [
            { key: 'title', label: 'امتحان الدبلومة', text: de.title, weight: 4 },
            { key: 'meta', label: 'المقرر والكتاب', text: `${de.courseName} ${de.bookName || ''} ${de.lessonName || ''}`, weight: 2.5 },
          ]);
          if (!m) continue;
          list.push({
            id: `de_${de.id}`,
            group: 'diploma',
            title: de.title,
            subtitle: `امتحان دبلومة · ${de.courseName} · ${de.durationMinutes} د`,
            badge: 'امتحان دبلومة',
            score: m.score,
            matchType: m.matchType,
            matchLabel: m.matchedLabel,
            icon: FileSpreadsheet,
            onSelect: () =>
              navigateAndRemember(`de_${de.id}`, de.title, de.courseName, 'teacher_diploma', 'exams'),
          });
        }
      }
    }

    // Sort strictly by relevance score descending
    list.sort((a, b) => b.score - a.score);

    // Count per category
    const counts: Partial<Record<SearchCategoryKey, number>> = {
      all: list.length,
      best: Math.min(list.length, 6),
    };
    for (const item of list) {
      counts[item.group] = (counts[item.group] || 0) + 1;
    }

    return {
      allItems: list,
      bestMatches: rawQ ? list.slice(0, 6) : [],
      counts,
      hiddenArchivedCount,
    };
  }, [
    query,
    includeArchived,
    isSectionPermitted,
    recentEntries,
    students,
    groups,
    exams,
    libraryItems,
    questionBank,
    payments,
    expenses,
    schedule,
    announcements,
    joinRequests,
    makeupRequests,
    studentQuestions,
    booklets,
    videoLessons,
    whiteboards,
    diplomaCourses,
    diplomaLessons,
    diplomaSources,
    diplomaTasks,
    diplomaExams,
    localAutoNotebooks,
    localLessonPacks,
    groupNameById,
    studentNameById,
    isOnline,
    themeMode,
    teacherName,
    onOpenSmartAssistant,
    onManualSync,
    onChangeThemeMode,
    onSelectLibraryItem,
    onClose,
  ]);

  const { allItems, bestMatches, counts, hiddenArchivedCount } = searchComputation;
  const isSearching = query.trim().length > 0;

  // Build visible display sections + flat array for keyboard navigation
  const displaySections = useMemo(() => {
    const sections: Array<{
      key: string;
      label: string;
      items: CommandItem[];
      totalCount: number;
      canExpand: boolean;
      expandKey?: string;
    }> = [];

    if (!isSearching) {
      for (const grp of GROUP_DISPLAY_ORDER) {
        const grpItems = allItems.filter((it) => it.group === grp);
        if (grpItems.length === 0) continue;
        sections.push({
          key: grp,
          label: CATEGORY_META[grp].label,
          items: grpItems,
          totalCount: grpItems.length,
          canExpand: false,
        });
      }
      return sections;
    }

    if (selectedCategory === 'best') {
      if (bestMatches.length > 0) {
        sections.push({
          key: 'best',
          label: 'أفضل النتائج المطابقة',
          items: bestMatches,
          totalCount: bestMatches.length,
          canExpand: false,
        });
      }
      return sections;
    }

    if (selectedCategory !== 'all') {
      const filtered = allItems.filter((it) => it.group === selectedCategory);
      if (filtered.length > 0) {
        sections.push({
          key: selectedCategory,
          label: CATEGORY_META[selectedCategory].label,
          items: filtered,
          totalCount: filtered.length,
          canExpand: false,
        });
      }
      return sections;
    }

    // "all" while searching: Top Best Matches strip first, then full categorized groups (with expandable preview)
    const shownInBest = new Set<string>();
    if (bestMatches.length > 0) {
      bestMatches.slice(0, 5).forEach((m) => shownInBest.add(m.id));
      sections.push({
        key: 'best',
        label: 'الأفضل مطابقة لك',
        items: bestMatches.slice(0, 5),
        totalCount: bestMatches.length,
        canExpand: false,
      });
    }

    for (const grp of GROUP_DISPLAY_ORDER) {
      const grpItems = allItems.filter((it) => it.group === grp);
      if (grpItems.length === 0) continue;
      // Avoid repeating items already shown in top best strip if there are other items
      const remaining = grpItems.filter((it) => !shownInBest.has(it.id));
      if (remaining.length === 0) continue;
      const isExpanded = Boolean(expandedGroups[grp]);
      const PREVIEW_LIMIT = 5;
      const visibleItems = isExpanded ? remaining : remaining.slice(0, PREVIEW_LIMIT);
      sections.push({
        key: grp,
        label: CATEGORY_META[grp].label,
        items: visibleItems,
        totalCount: remaining.length,
        canExpand: remaining.length > PREVIEW_LIMIT,
        expandKey: grp,
      });
    }

    return sections;
  }, [allItems, bestMatches, isSearching, selectedCategory, expandedGroups]);

  const flatItems = useMemo(() => {
    const out: CommandItem[] = [];
    for (const sec of displaySections) {
      for (const it of sec.items) out.push(it);
    }
    return out;
  }, [displaySections]);

  useEffect(() => {
    setActiveIndex(0);
  }, [query, selectedCategory, includeArchived]);

  useEffect(() => {
    if (!open || !listRef.current || previewDetail) return;
    const el = listRef.current.querySelector(`[data-cmd-idx="${activeIndex}"]`);
    if (el && typeof el.scrollIntoView === 'function') {
      el.scrollIntoView({ block: 'nearest' });
    }
  }, [activeIndex, open, previewDetail]);

  if (!open) return null;

  const availableTabs: SearchCategoryKey[] = isSearching
    ? [
        'all',
        'best',
        ...GROUP_DISPLAY_ORDER.filter((g) => (counts[g] || 0) > 0),
      ]
    : [];

  const handleKeyDown = (e: React.KeyboardEvent<HTMLInputElement>) => {
    if (previewDetail) {
      if (e.key === 'Escape') {
        e.preventDefault();
        setPreviewDetail(null);
      }
      return;
    }
    if (e.key === 'ArrowDown') {
      e.preventDefault();
      if (flatItems.length > 0) setActiveIndex((prev) => (prev + 1) % flatItems.length);
    } else if (e.key === 'ArrowUp') {
      e.preventDefault();
      if (flatItems.length > 0) setActiveIndex((prev) => (prev - 1 + flatItems.length) % flatItems.length);
    } else if (e.key === 'Enter') {
      e.preventDefault();
      const target = flatItems[activeIndex];
      if (target) target.onSelect();
    } else if (e.key === 'Escape') {
      e.preventDefault();
      onClose();
    }
  };

  const handleCopyPreview = async (text: string) => {
    try {
      await navigator.clipboard.writeText(text);
      setCopiedId(true);
      window.setTimeout(() => setCopiedId(false), 1800);
    } catch {
      // ignore clipboard errors
    }
  };

  const totalIndexedRecords =
    students.length +
    groups.length +
    exams.length +
    libraryItems.length +
    questionBank.length +
    payments.length +
    expenses.length +
    schedule.length +
    announcements.length +
    joinRequests.length +
    makeupRequests.length +
    studentQuestions.length +
    booklets.length +
    videoLessons.length +
    whiteboards.length +
    diplomaCourses.length +
    diplomaLessons.length +
    diplomaSources.length +
    diplomaTasks.length +
    diplomaExams.length +
    localAutoNotebooks.length +
    localLessonPacks.length;

  let flatCounter = -1;

  return (
    <div
      dir="rtl"
      className="fixed inset-0 z-50 flex items-start justify-center pt-[6vh] sm:pt-[9vh] bg-slate-950/65 backdrop-blur-sm p-2.5 sm:p-4 no-print"
      onClick={onClose}
      role="dialog"
      aria-modal="true"
      aria-label="البحث الشامل ولوحة الأوامر السريعة"
    >
      <div
        className="w-full max-w-3xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-2xl overflow-hidden flex flex-col max-h-[86vh]"
        onClick={(e) => e.stopPropagation()}
      >
        {/* Top Search Input */}
        <div className="flex items-center gap-2 px-3.5 sm:px-4 py-3 border-b border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0A192F]">
          <Search className="w-4.5 h-4.5 text-[#C89B3C] shrink-0" />
          <input
            ref={inputRef}
            type="text"
            value={query}
            onChange={(e) => {
              setQuery(e.target.value);
              if (previewDetail) setPreviewDetail(null);
            }}
            onKeyDown={handleKeyDown}
            placeholder="ابحث عن أي شيء: اسم طالب، هاتف، كود، سؤال، درس، نص ملف، إيصال، مذكرة محفوظة..."
            className="flex-1 bg-transparent text-sm text-slate-900 dark:text-white placeholder:text-slate-400 focus:outline-none min-w-0"
          />
          {speechSupported && (
            <button
              type="button"
              onClick={toggleVoiceSearch}
              title={listening ? 'إيقاف البحث الصوتي' : 'البحث الصوتي بالعربية'}
              aria-label={listening ? 'إيقاف البحث الصوتي' : 'البحث الصوتي بالعربية'}
              className={`p-1.5 rounded-lg border transition-colors shrink-0 ${
                listening
                  ? 'border-red-500 bg-red-500 text-white animate-pulse'
                  : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-300 hover:border-[#C89B3C] hover:text-[#C89B3C]'
              }`}
            >
              {listening ? <MicOff className="w-4 h-4" /> : <Mic className="w-4 h-4" />}
            </button>
          )}
          {query && (
            <button
              type="button"
              onClick={() => {
                setQuery('');
                setPreviewDetail(null);
                inputRef.current?.focus();
              }}
              className="p-1.5 rounded-lg text-slate-400 hover:text-slate-700 dark:hover:text-slate-200 shrink-0"
              aria-label="مسح النص"
            >
              <X className="w-4 h-4" />
            </button>
          )}
          <button
            type="button"
            onClick={onClose}
            className="hidden sm:inline-flex items-center gap-1 rounded-md border border-slate-200 dark:border-slate-700 px-2 py-0.5 text-[10px] font-mono text-slate-500 dark:text-slate-400 hover:border-[#C89B3C] shrink-0"
          >
            Esc
          </button>
        </div>

        {/* Category Filter Chips + Archived Toggle (when searching) */}
        {isSearching && !previewDetail && (
          <div className="px-3.5 sm:px-4 py-2 border-b border-slate-200/80 dark:border-slate-800/80 bg-white dark:bg-[#0D1B30] space-y-2">
            <div className="flex items-center gap-1.5 overflow-x-auto pb-0.5">
              {availableTabs.map((tabKey) => {
                const meta = CATEGORY_META[tabKey];
                const Icon = meta.icon;
                const count = counts[tabKey] || 0;
                const active = selectedCategory === tabKey;
                return (
                  <button
                    key={tabKey}
                    type="button"
                    onClick={() => setSelectedCategory(tabKey)}
                    className={`inline-flex items-center gap-1.5 px-2.5 py-1.5 rounded-lg text-[11px] font-bold whitespace-nowrap shrink-0 transition-colors border tabular-nums ${
                      active
                        ? 'bg-[#0A192F] text-[#D4AF37] border-[#0A192F] dark:bg-[#C89B3C] dark:text-[#0A192F] dark:border-[#C89B3C]'
                        : 'bg-slate-50 dark:bg-slate-800/60 text-slate-600 dark:text-slate-300 border-slate-200 dark:border-slate-700 hover:border-[#C89B3C]'
                    }`}
                  >
                    <Icon className="w-3.5 h-3.5" />
                    <span>{meta.label}</span>
                    <span
                      className={`text-[10px] px-1 rounded ${
                        active
                          ? 'bg-white/15 dark:bg-[#0A192F]/15'
                          : 'bg-slate-200/80 dark:bg-slate-700 text-slate-700 dark:text-slate-200'
                      }`}
                    >
                      {count}
                    </span>
                  </button>
                );
              })}
            </div>

            <div className="flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
              <span className="tabular-nums">
                تم العثور على <strong className="text-slate-900 dark:text-white">{allItems.length}</strong> نتيجة
                {hiddenArchivedCount > 0 && ` (+${hiddenArchivedCount} طالب مؤرشف مخفي)`}
              </span>
              {isSectionPermitted('students') && (
                <button
                  type="button"
                  onClick={() => setIncludeArchived((v) => !v)}
                  className={`inline-flex items-center gap-1 px-2 py-0.5 rounded-md border text-[10px] font-bold transition-colors ${
                    includeArchived
                      ? 'border-[#C89B3C]/60 bg-[#C89B3C]/10 text-[#8A6518] dark:text-[#D4AF37]'
                      : 'border-slate-200 dark:border-slate-700 text-slate-500 dark:text-slate-400'
                  }`}
                >
                  <Archive className="w-3 h-3" />
                  <span>{includeArchived ? 'يشمل المؤرشفين' : 'تضمين المؤرشفين'}</span>
                </button>
              )}
            </div>
          </div>
        )}

        {/* Body: Either Inline Detail Preview OR Results List */}
        {previewDetail ? (
          <div className="flex-1 overflow-y-auto p-4 space-y-4">
            <div className="flex items-start justify-between gap-3">
              <div className="space-y-1 min-w-0">
                <button
                  type="button"
                  onClick={() => setPreviewDetail(null)}
                  className="inline-flex items-center gap-1 text-[11px] font-bold text-[#C89B3C] hover:underline mb-1"
                >
                  <ArrowRight className="w-3.5 h-3.5" />
                  <span>العودة إلى نتائج البحث</span>
                </button>
                <div className="flex flex-wrap items-center gap-2">
                  <span className="px-2 py-0.5 rounded bg-[#0A192F] text-[#D4AF37] dark:bg-[#C89B3C] dark:text-[#0A192F] text-[10px] font-bold">
                    {previewDetail.badge}
                  </span>
                </div>
                <h3 className="text-sm sm:text-base font-display font-bold text-slate-900 dark:text-white leading-relaxed">
                  {previewDetail.title}
                </h3>
                <p className="text-xs text-slate-500 dark:text-slate-400">{previewDetail.subtitle}</p>
              </div>
              {previewDetail.copyText && (
                <button
                  type="button"
                  onClick={() => void handleCopyPreview(previewDetail.copyText || '')}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-bold hover:border-[#C89B3C] shrink-0"
                >
                  {copiedId ? (
                    <>
                      <Check className="w-3.5 h-3.5 text-emerald-500" />
                      <span>تم النسخ</span>
                    </>
                  ) : (
                    <>
                      <Copy className="w-3.5 h-3.5 text-[#C89B3C]" />
                      <span>نسخ</span>
                    </>
                  )}
                </button>
              )}
            </div>

            <div className="space-y-3">
              {previewDetail.sections.map((sec, idx) => (
                <div
                  key={idx}
                  className="rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/70 dark:bg-[#0A192F]/70 p-3.5 space-y-2"
                >
                  <h4 className="text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                    {sec.heading}
                  </h4>
                  {sec.body && (
                    <p className="text-xs text-slate-700 dark:text-slate-200 leading-relaxed whitespace-pre-line">
                      {sec.body}
                    </p>
                  )}
                  {sec.bullets && sec.bullets.length > 0 && (
                    <ul className="space-y-1.5 text-xs text-slate-700 dark:text-slate-200">
                      {sec.bullets.map((b, bi) => (
                        <li key={bi} className="flex items-start gap-2">
                          <span className="mt-1.5 w-1.5 h-1.5 rounded-full bg-[#C89B3C] shrink-0" />
                          <span className="leading-relaxed">{b}</span>
                        </li>
                      ))}
                    </ul>
                  )}
                </div>
              ))}
            </div>

            {previewDetail.onPrimaryAction && previewDetail.primaryActionLabel && (
              <div className="flex justify-end pt-1">
                <button
                  type="button"
                  onClick={previewDetail.onPrimaryAction}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-4 py-2 text-xs font-bold hover:opacity-90"
                >
                  <span>{previewDetail.primaryActionLabel}</span>
                  <ArrowLeft className="w-3.5 h-3.5" />
                </button>
              </div>
            )}
          </div>
        ) : (
          <div ref={listRef} className="flex-1 overflow-y-auto p-2.5 sm:p-3 space-y-3">
            {/* Recent Queries Chips on empty input */}
            {!isSearching && recentQueries.length > 0 && (
              <div className="px-2 py-1 space-y-1.5">
                <div className="flex items-center justify-between">
                  <span className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                    عمليات بحثك الأخيرة
                  </span>
                  <button
                    type="button"
                    onClick={() => {
                      clearRecentSearchQueries();
                      setRecentQueries([]);
                    }}
                    className="inline-flex items-center gap-1 text-[10px] font-semibold text-slate-400 hover:text-red-500"
                  >
                    <Trash2 className="w-3 h-3" />
                    <span>مسح</span>
                  </button>
                </div>
                <div className="flex flex-wrap gap-1.5">
                  {recentQueries.map((rq) => (
                    <button
                      key={rq}
                      type="button"
                      onClick={() => setQuery(rq)}
                      className="inline-flex items-center gap-1 px-2.5 py-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-800/70 text-[11px] font-medium text-slate-700 dark:text-slate-200 hover:border-[#C89B3C] hover:text-[#C89B3C]"
                    >
                      <Clock className="w-3 h-3 text-[#C89B3C]" />
                      <span>{rq}</span>
                    </button>
                  ))}
                </div>
              </div>
            )}

            {displaySections.length === 0 ? (
              <div className="py-10 px-4 text-center space-y-3">
                <Command className="w-8 h-8 mx-auto text-slate-300 dark:text-slate-600" />
                <p className="text-sm font-bold text-slate-700 dark:text-slate-200">
                  لا توجد نتائج مطابقة داخل المنصة لـ «{query}»
                </p>
                <p className="text-xs text-slate-500 dark:text-slate-400 max-w-md mx-auto leading-relaxed">
                  بحثنا في الطلاب (حتى المؤرشفين)، الأكواد، الهواتف، المجموعات، الامتحانات، نصوص ملفات المكتبة، بنك الأسئلة، المدفوعات، الإعلانات، الجدول، والمذكرات المحفوظة أوفلاين.
                </p>
                {onOpenSmartAssistant && isSearching && (
                  <button
                    type="button"
                    onClick={() => {
                      recordQueryIfNeeded(query);
                      onClose();
                      onOpenSmartAssistant(`ابحث عن: ${query}`);
                    }}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] dark:bg-[#C89B3C] text-[#D4AF37] dark:text-[#0A192F] px-4 py-2.5 text-xs font-bold hover:opacity-95 shadow-sm"
                  >
                    <Sparkles className="w-4 h-4" />
                    <span>ابحث عن «{query}» بالمساعد الذكي وجوجل (2026/2027)</span>
                  </button>
                )}
              </div>
            ) : (
              displaySections.map((sec) => {
                const isBest = sec.key === 'best';
                const expanded = sec.expandKey ? Boolean(expandedGroups[sec.expandKey]) : false;
                return (
                  <div key={sec.key} className="space-y-1">
                    <div className="px-2.5 py-1 flex items-center justify-between gap-2">
                      <div className="flex items-center gap-1.5">
                        {isBest && <Award className="w-3.5 h-3.5 text-[#C89B3C]" />}
                        <p
                          className={`text-[11px] font-bold ${
                            isBest
                              ? 'text-[#8A6518] dark:text-[#D4AF37]'
                              : 'text-slate-500 dark:text-slate-400'
                          }`}
                        >
                          {sec.label}
                        </p>
                        {isSearching && (
                          <span className="text-[10px] font-mono text-slate-400 tabular-nums">
                            ({sec.totalCount})
                          </span>
                        )}
                      </div>
                      {sec.canExpand && sec.expandKey && (
                        <button
                          type="button"
                          onClick={() =>
                            setExpandedGroups((prev) => ({
                              ...prev,
                              [sec.expandKey!]: !prev[sec.expandKey!],
                            }))
                          }
                          className="inline-flex items-center gap-1 text-[10px] font-bold text-[#C89B3C] hover:underline"
                        >
                          <span>
                            {expanded
                              ? 'عرض أقل'
                              : `عرض الكل (${sec.totalCount})`}
                          </span>
                          <ChevronDown
                            className={`w-3 h-3 transition-transform ${expanded ? 'rotate-180' : ''}`}
                          />
                        </button>
                      )}
                    </div>

                    <div className="space-y-0.5">
                      {sec.items.map((it) => {
                        flatCounter += 1;
                        const currentIdx = flatCounter;
                        const isActive = currentIdx === activeIndex;
                        const Icon = it.icon;
                        const matchHint =
                          isSearching && it.matchType && it.matchLabel
                            ? getMatchTypeBadgeLabel(it.matchType, it.matchLabel)
                            : null;
                        return (
                          <div
                            key={`${sec.key}_${it.id}`}
                            data-cmd-idx={currentIdx}
                            onMouseEnter={() => setActiveIndex(currentIdx)}
                            className={`flex items-start sm:items-center justify-between gap-2 rounded-xl px-3 py-2.5 transition-colors border ${
                              isActive
                                ? 'bg-[#0A192F] text-white border-[#C89B3C]/60 dark:bg-[#C89B3C]/20 dark:text-white'
                                : isBest
                                ? 'bg-[#C89B3C]/[0.06] dark:bg-[#C89B3C]/[0.08] border-[#C89B3C]/25 hover:border-[#C89B3C]/60 text-slate-900 dark:text-slate-100'
                                : 'border-transparent hover:bg-slate-100 dark:hover:bg-slate-800/70 text-slate-800 dark:text-slate-100'
                            }`}
                          >
                            <button
                              type="button"
                              onClick={it.onSelect}
                              className="flex-1 flex items-start gap-3 text-right min-w-0"
                            >
                              <span
                                className={`w-8 h-8 rounded-lg flex items-center justify-center shrink-0 mt-0.5 ${
                                  isActive
                                    ? 'bg-[#C89B3C] text-[#0A192F]'
                                    : isBest
                                    ? 'bg-[#0A192F] text-[#D4AF37] dark:bg-[#C89B3C] dark:text-[#0A192F]'
                                    : 'bg-slate-100 dark:bg-slate-800 text-[#C89B3C]'
                                }`}
                              >
                                <Icon className="w-4 h-4" />
                              </span>
                              <div className="min-w-0 flex-1 space-y-0.5">
                                <div className="flex flex-wrap items-center gap-1.5">
                                  <p className="text-xs font-bold leading-snug break-words">
                                    <HighlightedText text={it.title} query={query} active={isActive} />
                                  </p>
                                  <span
                                    className={`text-[9px] font-bold px-1.5 py-0.5 rounded shrink-0 ${
                                      isActive
                                        ? 'bg-white/15 text-[#FCE7A2]'
                                        : 'bg-slate-200/70 dark:bg-slate-700/80 text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    {it.badge}
                                  </span>
                                  {matchHint && (
                                    <span
                                      className={`text-[9px] font-semibold px-1.5 py-0.5 rounded shrink-0 ${
                                        isActive
                                          ? 'bg-[#D4AF37]/25 text-[#FCE7A2]'
                                          : 'bg-amber-50 dark:bg-amber-950/40 text-amber-700 dark:text-amber-300'
                                      }`}
                                    >
                                      {matchHint}
                                    </span>
                                  )}
                                </div>
                                <p
                                  className={`text-[11px] truncate tabular-nums ${
                                    isActive ? 'text-slate-300' : 'text-slate-500 dark:text-slate-400'
                                  }`}
                                >
                                  <HighlightedText text={it.subtitle} query={query} active={isActive} />
                                </p>
                                {it.snippet && (
                                  <p
                                    className={`text-[11px] leading-relaxed line-clamp-2 pt-0.5 ${
                                      isActive ? 'text-slate-200' : 'text-slate-600 dark:text-slate-300'
                                    }`}
                                  >
                                    <HighlightedText text={it.snippet} query={query} active={isActive} />
                                  </p>
                                )}
                              </div>
                            </button>

                            <div className="flex items-center gap-1.5 shrink-0 pt-0.5 sm:pt-0">
                              {it.onPreview && (
                                <button
                                  type="button"
                                  onClick={(e) => {
                                    e.stopPropagation();
                                    it.onPreview?.();
                                  }}
                                  className={`rounded-lg px-2 py-1 text-[10px] font-bold border whitespace-nowrap ${
                                    isActive
                                      ? 'border-white/30 text-white hover:bg-white/10'
                                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]'
                                  }`}
                                  title="معاينة التفاصيل دون مغادرة البحث"
                                >
                                  معاينة
                                </button>
                              )}
                              {it.whatsappUrl && (
                                <a
                                  href={it.whatsappUrl}
                                  target="_blank"
                                  rel="noopener noreferrer"
                                  onClick={(e) => e.stopPropagation()}
                                  className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 hover:bg-emerald-700 text-white px-2 py-1 text-[10px] font-bold whitespace-nowrap"
                                  title="تواصل فوري عبر واتساب"
                                >
                                  <MessageCircle className="w-3 h-3" />
                                  <span className="hidden sm:inline">واتساب</span>
                                </a>
                              )}
                              <ArrowLeft
                                className={`w-3.5 h-3.5 ${
                                  isActive ? 'text-[#D4AF37]' : 'text-slate-400'
                                }`}
                              />
                            </div>
                          </div>
                        );
                      })}
                    </div>
                  </div>
                );
              })
            )}

            {/* Always-available Google / Smart Assistant handoff when typing */}
            {isSearching && onOpenSmartAssistant && displaySections.length > 0 && (
              <div className="pt-2 border-t border-slate-100 dark:border-slate-800/80">
                <button
                  type="button"
                  onClick={() => {
                    recordQueryIfNeeded(query);
                    onClose();
                    onOpenSmartAssistant(`ابحث عن: ${query}`);
                  }}
                  className="w-full flex items-center justify-between gap-2 rounded-xl border border-dashed border-[#C89B3C]/50 bg-[#C89B3C]/[0.05] hover:bg-[#C89B3C]/[0.12] px-3.5 py-2.5 text-right transition-colors"
                >
                  <span className="flex items-center gap-2 text-xs font-bold text-[#0A192F] dark:text-[#D4AF37]">
                    <Sparkles className="w-4 h-4 text-[#C89B3C] shrink-0" />
                    <span>ابحث أيضاً في جوجل والمناهج (2026/2027) عن «{query}»</span>
                  </span>
                  <ArrowLeft className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                </button>
              </div>
            )}
          </div>
        )}

        {/* Footer Hints & Offline Index Status */}
        <div className="px-4 py-2 border-t border-slate-200 dark:border-slate-800 bg-slate-50/90 dark:bg-[#0A192F] flex flex-wrap items-center justify-between gap-2 text-[11px] text-slate-500 dark:text-slate-400">
          <div className="flex items-center gap-3">
            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono text-[10px]">
                ↑↓
              </kbd>
              <span>للتنقل</span>
            </span>
            <span className="hidden sm:inline-flex items-center gap-1">
              <kbd className="px-1.5 py-0.5 rounded border border-slate-300 dark:border-slate-700 font-mono text-[10px]">
                Enter
              </kbd>
              <span>للفتح</span>
            </span>
            <span className="tabular-nums text-[10px]">
              مفهرس محلياً: <strong className="text-slate-700 dark:text-slate-200">{totalIndexedRecords}</strong> سجل (يعمل أوفلاين وأونلاين)
            </span>
          </div>
          <span className="font-mono tabular-nums text-[10px] text-[#C89B3C]">
            Ctrl + K من أي صفحة
          </span>
        </div>
      </div>
    </div>
  );
};
