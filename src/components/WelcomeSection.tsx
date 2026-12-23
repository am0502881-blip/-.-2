import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import { doc, getDoc, setDoc } from 'firebase/firestore';
import {
  ArrowLeft,
  Bell,
  Calendar,
  ChevronDown,
  ChevronUp,
  ClipboardCheck,
  Database,
  Eye,
  EyeOff,
  FilePlus2,
  FileSpreadsheet,
  NotebookPen,
  RefreshCw,
  RotateCcw,
  SlidersHorizontal,
  Sparkles,
  UserPlus,
  X,
} from 'lucide-react';
import type {
  Announcement,
  AttendanceRecord,
  AuditLog,
  Exam,
  ExamAttempt,
  Group,
  HomeworkSubmission,
  JoinRequest,
  LibraryItem,
  MakeupRequest,
  Payment,
  QuestionBankItem,
  ScheduleSlot,
  Student,
  StudentQuestion,
} from '../types';
import { auth, db } from '../lib/firebase';
import { getPendingSyncOps } from '../lib/offlineSync';
import type { NavSection } from './DashboardView';

export type WelcomeSize = 'compact' | 'standard' | 'spacious';
export type WelcomeLayoutStyle = 'split' | 'balanced' | 'minimal';

export interface WelcomePreferences {
  showAssistant: boolean;
  assistantCollapsed: boolean;
  showSummaryCards: boolean;
  showMotivation: boolean;
  showQuickAccess: boolean;
  showHijriDate: boolean;
  size: WelcomeSize;
  layoutStyle: WelcomeLayoutStyle;
}

export const DEFAULT_WELCOME_PREFS: WelcomePreferences = {
  showAssistant: true,
  assistantCollapsed: false,
  showSummaryCards: true,
  showMotivation: true,
  showQuickAccess: true,
  showHijriDate: true,
  size: 'standard',
  layoutStyle: 'split',
};

const MOTIVATIONAL_MESSAGES: string[] = [
  'كل متابعة دقيقة لطالب اليوم تصنع فارقاً ملموساً في مستواه وثقته غداً.',
  'التنظيم الجيد للحصص والواجبات يمنحك مساحة أكبر للإبداع داخل الفصل.',
  'تقديم التغذية الراجعة السريعة يحوّل الأخطاء إلى فرص تعلم واضحة ومباشرة.',
  'الاستمرارية الهادئة في قياس الأداء هي أقصر طريق للوصول إلى نتائج مستقرة.',
  'معلم واحد منظم يختصر على طلابه ساعات طويلة من التشتت والحيرة.',
  'الاهتمام بتفاصيل التحضير والأسئلة المتدرجة يرفع جودة الفهم لدى جميع المستويات.',
  'متابعة الطالب المتغيب باكراً تحافظ على التزام المجموعة بأكملها.',
  'توثيق الشروحات والمذكرات اليوم يبني مرجعاً تعليمياً متكاملاً يخدم دفعات قادمة.',
  'وضوح الأهداف في بداية كل حصة يجعل وقت الدرس أكثر تركيزاً وإثماراً.',
  'تشجيع المبادرة والأسئلة داخل الصف يفتح آفاقاً جديدة للفهم العميق.',
  'تحليل نتائج كل اختبار يضع يدك مباشرة على النقاط التي تحتاج إعادة شرح.',
  'التواصل الواضح مع ولي الأمر يخلق شراكة حقيقية تدعم التزام الطالب.',
  'العناية بتنوع الأسئلة بين السهل والمتدرج تعزز ثقة الطالب وتحفزه للتفوق.',
  'جدولة المراجعة الدورية تثبت المعلومات قبل تراكم المنهج.',
  'جودة التعليم تبدأ من وضوح الخطة ومتابعة التنفيذ خطوة بخطوة.',
];

function sanitizeUidForSetting(uid: string): string {
  return uid.replace(/[^a-zA-Z0-9_-]/g, '_');
}

function mergeWelcomePrefs(raw: Partial<WelcomePreferences> | null | undefined): WelcomePreferences {
  if (!raw) return DEFAULT_WELCOME_PREFS;
  return {
    showAssistant: typeof raw.showAssistant === 'boolean' ? raw.showAssistant : DEFAULT_WELCOME_PREFS.showAssistant,
    assistantCollapsed:
      typeof raw.assistantCollapsed === 'boolean' ? raw.assistantCollapsed : DEFAULT_WELCOME_PREFS.assistantCollapsed,
    showSummaryCards:
      typeof raw.showSummaryCards === 'boolean' ? raw.showSummaryCards : DEFAULT_WELCOME_PREFS.showSummaryCards,
    showMotivation: typeof raw.showMotivation === 'boolean' ? raw.showMotivation : DEFAULT_WELCOME_PREFS.showMotivation,
    showQuickAccess:
      typeof raw.showQuickAccess === 'boolean' ? raw.showQuickAccess : DEFAULT_WELCOME_PREFS.showQuickAccess,
    showHijriDate: typeof raw.showHijriDate === 'boolean' ? raw.showHijriDate : DEFAULT_WELCOME_PREFS.showHijriDate,
    size: raw.size === 'compact' || raw.size === 'standard' || raw.size === 'spacious' ? raw.size : 'standard',
    layoutStyle:
      raw.layoutStyle === 'split' || raw.layoutStyle === 'balanced' || raw.layoutStyle === 'minimal'
        ? raw.layoutStyle
        : 'split',
  };
}

function parseMinutes(hhmm: string): number {
  const [h, m] = hhmm.split(':').map(Number);
  if (Number.isNaN(h) || Number.isNaN(m)) return -1;
  return h * 60 + m;
}

function formatArabicCount(count: number, singular: string, dual: string, plural: string): string {
  if (count === 1) return singular;
  if (count === 2) return dual;
  if (count >= 3 && count <= 10) return `${count.toLocaleString('ar-EG')} ${plural}`;
  return `${count.toLocaleString('ar-EG')} ${singular}`;
}

function getHijriDateFormatted(date: Date): string | null {
  const locales = ['ar-SA-u-ca-islamic-umalqura', 'ar-SA-u-ca-islamic', 'ar-EG-u-ca-islamic'];
  for (const loc of locales) {
    try {
      const formatted = new Intl.DateTimeFormat(loc, {
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(date);
      if (formatted && !formatted.includes('Invalid')) {
        return formatted;
      }
    } catch {
      // try next locale
    }
  }
  return null;
}

function getDayOfYear(date: Date): number {
  const start = new Date(date.getFullYear(), 0, 0);
  const diff = date.getTime() - start.getTime();
  return Math.floor(diff / (1000 * 60 * 60 * 24));
}

export interface WelcomeSectionProps {
  teacherName?: string;
  userDisplayName?: string;
  userUid?: string;
  students: Student[];
  groups: Group[];
  schedule: ScheduleSlot[];
  attendance: AttendanceRecord[];
  exams: Exam[];
  attempts: ExamAttempt[];
  homeworkSubmissions: HomeworkSubmission[];
  joinRequests: JoinRequest[];
  makeupRequests: MakeupRequest[];
  studentQuestions: StudentQuestion[];
  announcements: Announcement[];
  auditLogs: AuditLog[];
  libraryItems: LibraryItem[];
  questionBank: QuestionBankItem[];
  payments: Payment[];
  isOnline: boolean;
  aiConfigured: boolean;
  onRefresh?: () => Promise<void>;
  isSectionPermitted?: (section: NavSection) => boolean;
  onNavigate: (section: NavSection, subAction?: string) => void;
  onOpenSmartAssistant?: (initialPrompt?: string) => void;
}

interface AssistantInsightRow {
  id: string;
  label: string;
  valueText: string;
  detailText: string;
  severity: 'normal' | 'attention' | 'urgent';
  target: NavSection;
  subAction?: string;
}

export const WelcomeSection: React.FC<WelcomeSectionProps> = ({
  teacherName = '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
  userDisplayName,
  userUid,
  students,
  schedule,
  attendance,
  exams,
  attempts,
  homeworkSubmissions,
  joinRequests,
  makeupRequests,
  studentQuestions,
  announcements,
  auditLogs,
  libraryItems,
  isOnline,
  aiConfigured,
  onRefresh,
  isSectionPermitted = () => true,
  onNavigate,
  onOpenSmartAssistant,
}) => {
  const [quickAssistantCommand, setQuickAssistantCommand] = useState('');
  const [now, setNow] = useState(() => new Date());
  const [customizingOpen, setCustomizingOpen] = useState(false);
  const [refreshing, setRefreshing] = useState(false);
  const [lastRefreshedAt, setLastRefreshedAt] = useState<Date>(() => new Date());
  const [aiModeStatus, setAiModeStatus] = useState<{
    source: 'local' | 'server_ai';
    summaryText?: string;
    loading?: boolean;
    error?: string;
  }>({ source: 'local' });

  const localPrefsKey = `mr_aboo_welcome_prefs_${userUid || 'default'}`;

  const [prefs, setPrefs] = useState<WelcomePreferences>(() => {
    try {
      const raw = localStorage.getItem(localPrefsKey);
      return raw ? mergeWelcomePrefs(JSON.parse(raw) as Partial<WelcomePreferences>) : DEFAULT_WELCOME_PREFS;
    } catch {
      return DEFAULT_WELCOME_PREFS;
    }
  });

  const [quoteIdx, setQuoteIdx] = useState<number>(() => getDayOfYear(new Date()) % MOTIVATIONAL_MESSAGES.length);
  const prefsSaveTimerRef = useRef<number | null>(null);

  // Tick every 30s so time-of-day greeting & date stay accurate without reloads
  useEffect(() => {
    const t = window.setInterval(() => setNow(new Date()), 30000);
    return () => window.clearInterval(t);
  }, []);

  // Load per-user preferences from localStorage + Firestore on uid change
  useEffect(() => {
    try {
      const raw = localStorage.getItem(localPrefsKey);
      setPrefs(raw ? mergeWelcomePrefs(JSON.parse(raw) as Partial<WelcomePreferences>) : DEFAULT_WELCOME_PREFS);
    } catch {
      setPrefs(DEFAULT_WELCOME_PREFS);
    }

    if (!userUid) return;
    const safeId = `welcome_prefs_${sanitizeUidForSetting(userUid)}`;
    void getDoc(doc(db, 'settings', safeId))
      .then((snap) => {
        if (snap.exists()) {
          const merged = mergeWelcomePrefs(snap.data() as Partial<WelcomePreferences>);
          setPrefs(merged);
          try {
            localStorage.setItem(localPrefsKey, JSON.stringify(merged));
          } catch {
            // ignore storage errors
          }
        }
      })
      .catch(() => {
        // Offline or not yet saved; localStorage remains active
      });
  }, [userUid, localPrefsKey]);

  const updatePrefs = useCallback(
    (updater: (prev: WelcomePreferences) => WelcomePreferences) => {
      setPrefs((prev) => {
        const next = updater(prev);
        try {
          localStorage.setItem(localPrefsKey, JSON.stringify(next));
        } catch {
          // ignore storage quota errors
        }
        if (userUid) {
          if (prefsSaveTimerRef.current) {
            window.clearTimeout(prefsSaveTimerRef.current);
          }
          const uid = userUid;
          prefsSaveTimerRef.current = window.setTimeout(() => {
            const safeId = `welcome_prefs_${sanitizeUidForSetting(uid)}`;
            void setDoc(
              doc(db, 'settings', safeId),
              { ...next, updatedAt: new Date().toISOString() },
              { merge: true }
            ).catch(() => {
              // ignore offline write failures; localStorage preserves choices
            });
          }, 450);
        }
        return next;
      });
    },
    [localPrefsKey, userUid]
  );

  const resetPrefs = useCallback(() => {
    updatePrefs(() => DEFAULT_WELCOME_PREFS);
  }, [updatePrefs]);

  // Real time-of-day greeting & formatted dates
  const timeContext = useMemo(() => {
    const hour = now.getHours();
    let greeting = 'صباح الخير';
    if (hour >= 5 && hour < 12) {
      greeting = 'صباح الخير';
    } else if (hour >= 12 && hour < 17) {
      greeting = 'طاب يومك بكل خير';
    } else if (hour >= 17 && hour < 21) {
      greeting = 'مساء الخير';
    } else {
      greeting = 'طابت ليلتك بكل خير';
    }

    let gregorianDate = now.toISOString().slice(0, 10);
    try {
      gregorianDate = new Intl.DateTimeFormat('ar-EG', {
        weekday: 'long',
        day: 'numeric',
        month: 'long',
        year: 'numeric',
      }).format(now);
    } catch {
      // keep ISO fallback
    }

    const hijriDate = getHijriDateFormatted(now);
    return { greeting, gregorianDate, hijriDate };
  }, [now]);

  // Real platform metrics computed strictly from live collections
  const metrics = useMemo(() => {
    const activeStudents = students.filter((s) => !s.isArchived);
    const todayIso = now.toISOString().slice(0, 10);
    const nowMinutes = now.getHours() * 60 + now.getMinutes();

    const dayMap: Record<number, string> = {
      6: 'السبت',
      0: 'الأحد',
      1: 'الإثنين',
      2: 'الثلاثاء',
      3: 'الأربعاء',
      4: 'الخميس',
      5: 'الجمعة',
    };
    const todayArabicDay = dayMap[now.getDay()] || 'السبت';

    const todaySlots = schedule
      .filter((s) => s.dayOfWeek === todayArabicDay)
      .sort((a, b) => a.startTime.localeCompare(b.startTime));

    const todayGroupIds = new Set(todaySlots.map((s) => s.groupId));
    const expectedTodayStudents =
      todayGroupIds.size === 0
        ? 0
        : activeStudents.filter((s) => s.groupIds.some((gid) => todayGroupIds.has(gid))).length;

    const todayAttendance = attendance.filter((a) => a.date === todayIso);

    // Recent students (enrolled/created in the last 7 days) + pending join requests
    const sevenDaysAgoMs = now.getTime() - 7 * 24 * 60 * 60 * 1000;
    const recentJoinedStudents = activeStudents.filter((s) => {
      const ts = Date.parse(s.createdAt || s.enrolledAt || '');
      return !Number.isNaN(ts) && ts >= sevenDaysAgoMs;
    });
    const pendingJoins = joinRequests.filter((j) => j.status === 'pending');

    // Homeworks needing follow-up
    const pendingHomeworkPhotos = homeworkSubmissions.filter((h) => h.status === 'submitted');
    const ungradedHomeworkRecords = attendance.filter(
      (a) =>
        a.homework &&
        (a.homework.includes('غير') || a.homework.includes('ناقص') || a.homework === 'لم يحل')
    );
    const pendingHomeworksTotal = pendingHomeworkPhotos.length + ungradedHomeworkRecords.length;

    // Attempts awaiting teacher grading/review
    const pendingGradingAttempts = attempts.filter((a) => a.status === 'submitted');

    // Exams needing publication or result approval
    const draftExams = exams.filter((ex) => !ex.published);
    const examIdsWithUnreviewed = new Set(pendingGradingAttempts.map((a) => a.examId));
    const examsNeedingApprovalCount =
      examIdsWithUnreviewed.size > 0 ? examIdsWithUnreviewed.size : draftExams.length;

    // Schedule conflicts
    let conflictCount = 0;
    for (let i = 0; i < schedule.length; i++) {
      for (let j = i + 1; j < schedule.length; j++) {
        const a = schedule[i];
        const b = schedule[j];
        if (a.dayOfWeek !== b.dayOfWeek) continue;
        const aStart = parseMinutes(a.startTime);
        const aEnd = parseMinutes(a.endTime);
        const bStart = parseMinutes(b.startTime);
        const bEnd = parseMinutes(b.endTime);
        if (aStart >= 0 && aEnd >= 0 && bStart >= 0 && bEnd >= 0 && aStart < bEnd && bStart < aEnd) {
          conflictCount++;
        }
      }
    }

    const absenceAlerts = announcements.filter((a) => a.autoEventKey?.startsWith('abs2_')).length;
    const pendingMakeups = makeupRequests.filter((m) => m.status === 'pending').length;
    const openQuestions = studentQuestions.filter((sq) => sq.status === 'open').length;
    const importantAlertsTotal = conflictCount + absenceAlerts + pendingMakeups + openQuestions;

    // Overdue tasks: passed today's slots without recorded attendance + submissions older than 24h + pending sync ops
    const overdueTodaySlots = todaySlots.filter((slot) => {
      const slotEnd = parseMinutes(slot.endTime);
      const hasAtt = todayAttendance.some((a) => a.groupId === slot.groupId);
      return slotEnd >= 0 && nowMinutes > slotEnd && !hasAtt;
    }).length;
    const oneDayAgoMs = now.getTime() - 24 * 60 * 60 * 1000;
    const overdueSubmissions = pendingGradingAttempts.filter((a) => {
      const ts = Date.parse(a.submittedAt || a.startedAt || '');
      return !Number.isNaN(ts) && ts < oneDayAgoMs;
    }).length;
    const pendingSyncCount = getPendingSyncOps().length;
    const overdueTasksTotal = overdueTodaySlots + overdueSubmissions + pendingSyncCount;

    // Latest important activity across auditLogs or newest real record
    let latestActivityText = 'لم تُسجل أنشطة بعد';
    let latestActivityTarget: NavSection = 'dashboard';
    let latestActivitySub: string | undefined;

    if (auditLogs.length > 0) {
      latestActivityText = auditLogs[0].summary;
      latestActivityTarget = 'settings';
      latestActivitySub = 'audit';
    } else {
      const candidates: Array<{ text: string; dateIso: string; target: NavSection; sub?: string }> = [];
      exams.slice(0, 5).forEach((ex) => {
        if (ex.createdAt) {
          candidates.push({
            text: `إنشاء امتحان «${ex.title}»`,
            dateIso: ex.createdAt,
            target: 'exams',
            sub: 'exams',
          });
        }
      });
      libraryItems.slice(0, 5).forEach((lib) => {
        if (lib.createdAt) {
          candidates.push({
            text: `إضافة محتوى «${lib.title}» للمكتبة`,
            dateIso: lib.createdAt,
            target: 'library',
            sub: 'sources',
          });
        }
      });
      activeStudents.slice(0, 5).forEach((st) => {
        if (st.createdAt) {
          candidates.push({
            text: `تسجيل الطالب «${st.fullName}»`,
            dateIso: st.createdAt,
            target: 'students',
            sub: 'all',
          });
        }
      });
      announcements.slice(0, 3).forEach((an) => {
        if (an.createdAt) {
          candidates.push({
            text: `نشر إعلان «${an.title}»`,
            dateIso: an.createdAt,
            target: 'announcements',
            sub: 'announcements',
          });
        }
      });
      candidates.sort((a, b) => b.dateIso.localeCompare(a.dateIso));
      if (candidates.length > 0) {
        latestActivityText = candidates[0].text;
        latestActivityTarget = candidates[0].target;
        latestActivitySub = candidates[0].sub;
      }
    }

    return {
      totalActiveStudents: activeStudents.length,
      todayArabicDay,
      todaySlots,
      expectedTodayStudents,
      recentJoinedCount: recentJoinedStudents.length,
      pendingJoinsCount: pendingJoins.length,
      newStudentsDisplayCount: pendingJoins.length > 0 ? pendingJoins.length : recentJoinedStudents.length,
      pendingHomeworksTotal,
      pendingGradingCount: pendingGradingAttempts.length,
      examsNeedingApprovalCount,
      draftExamsCount: draftExams.length,
      importantAlertsTotal,
      overdueTasksTotal,
      conflictCount,
      pendingMakeups,
      openQuestions,
      absenceAlerts,
      pendingSyncCount,
      latestActivityText,
      latestActivityTarget,
      latestActivitySub,
    };
  }, [
    students,
    schedule,
    attendance,
    exams,
    attempts,
    homeworkSubmissions,
    joinRequests,
    makeupRequests,
    studentQuestions,
    announcements,
    auditLogs,
    libraryItems,
    now,
  ]);

  // Deterministic, truthful Arabic narrative constructed strictly from live metrics
  const localNarrativeSummary = useMemo(() => {
    const parts: string[] = [];

    if (metrics.todaySlots.length > 0) {
      parts.push(
        `لديك اليوم ${formatArabicCount(metrics.todaySlots.length, 'حصة واحدة', 'حصتان', 'حصص')} وفق جدولك (${metrics.expectedTodayStudents.toLocaleString('ar-EG')} طالب متوقع)`
      );
    }
    if (metrics.pendingJoinsCount > 0) {
      parts.push(
        `${formatArabicCount(metrics.pendingJoinsCount, 'طلب انضمام جديد', 'طلبا انضمام جديدان', 'طلبات انضمام جديدة')} بانتظار المراجعة`
      );
    } else if (metrics.recentJoinedCount > 0) {
      parts.push(
        `انضم ${formatArabicCount(metrics.recentJoinedCount, 'طالب جديد', 'طالبان جديدان', 'طلاب جدد')} خلال الأسبوع الحالي`
      );
    }
    if (metrics.pendingHomeworksTotal > 0) {
      parts.push(
        `${formatArabicCount(metrics.pendingHomeworksTotal, 'واجب يحتاج متابعة', 'واجبان يحتاجان متابعة', 'واجبات تحتاج إلى متابعة')}`
      );
    }
    if (metrics.pendingGradingCount > 0) {
      parts.push(
        `${formatArabicCount(metrics.pendingGradingCount, 'ورقة بانتظار التصحيح', 'ورقتان بانتظار التصحيح', 'أوراق بانتظار التصحيح')}`
      );
    }
    if (metrics.examsNeedingApprovalCount > 0) {
      parts.push(
        `${formatArabicCount(metrics.examsNeedingApprovalCount, 'امتحان يحتاج اعتماداً', 'امتحانان يحتاجان اعتماداً', 'امتحانات تحتاج إلى اعتماد')}`
      );
    }
    if (metrics.importantAlertsTotal > 0) {
      parts.push(
        `${formatArabicCount(metrics.importantAlertsTotal, 'تنبيه مهم', 'تنبيهان مهمان', 'تنبيهات مهمة')}`
      );
    }

    if (parts.length === 0) {
      if (metrics.totalActiveStudents === 0 && exams.length === 0 && schedule.length === 0) {
        return `${timeContext.greeting} أستاذ ${teacherName}. لم تتم إضافة بيانات جدول أو طلاب بعد؛ يمكنك البدء بإضافة طالب أو حصة أو إنشاء امتحانك الأول من الاختصارات السريعة.`;
      }
      return `${timeContext.greeting} أستاذ ${teacherName}. لا توجد مهام معلقة أو أعمال تصحيح متأخرة حالياً، وجميع سجلات المنصة محدثة.`;
    }

    const joined = parts.join('، ');
    const tail =
      metrics.overdueTasksTotal > 0
        ? ` كما توجد ${formatArabicCount(metrics.overdueTasksTotal, 'مهمة متأخرة', 'مهمتان متأخرتان', 'مهام متأخرة')} يُفضل إنجازها أولاً.`
        : '.';
    return `${timeContext.greeting} أستاذ ${teacherName}. لديك الآن: ${joined}${tail}`;
  }, [metrics, timeContext.greeting, teacherName, exams.length, schedule.length]);

  // Smart Assistant detailed rows (only real live data, each with working navigation link)
  const assistantRows = useMemo<AssistantInsightRow[]>(() => {
    const rows: AssistantInsightRow[] = [
      {
        id: 'slots_today',
        label: 'حصص اليوم المجدولة',
        valueText:
          metrics.todaySlots.length > 0
            ? `${metrics.todaySlots.length.toLocaleString('ar-EG')} (${metrics.todaySlots[0].startTime})`
            : '0',
        detailText:
          metrics.todaySlots.length > 0
            ? `${metrics.expectedTodayStudents.toLocaleString('ar-EG')} طالب متوقع اليوم`
            : `لا توجد حصص مجدولة ليوم ${metrics.todayArabicDay}`,
        severity: metrics.todaySlots.length > 0 ? 'attention' : 'normal',
        target: 'schedule_attendance',
        subAction: 'schedule',
      },
      {
        id: 'new_students',
        label: 'الطلاب الجدد وطلبات الانضمام',
        valueText: (metrics.pendingJoinsCount + metrics.recentJoinedCount).toLocaleString('ar-EG'),
        detailText:
          metrics.pendingJoinsCount > 0
            ? `${metrics.pendingJoinsCount} طلب معلق · ${metrics.recentJoinedCount} طالب مضاف حديثاً`
            : metrics.recentJoinedCount > 0
            ? `${metrics.recentJoinedCount} طالب مضاف خلال 7 أيام`
            : 'لا توجد إضافات أو طلبات جديدة حالياً',
        severity: metrics.pendingJoinsCount > 0 ? 'attention' : 'normal',
        target: 'students',
        subAction: metrics.pendingJoinsCount > 0 ? 'join_requests' : 'all',
      },
      {
        id: 'homework_followup',
        label: 'الواجبات المطلوب متابعتها',
        valueText: metrics.pendingHomeworksTotal.toLocaleString('ar-EG'),
        detailText:
          metrics.pendingHomeworksTotal > 0
            ? 'واجبات مصورة أو سجلات واجب بحاجة لمراجعة'
            : 'لا توجد واجبات معلقة حالياً',
        severity: metrics.pendingHomeworksTotal > 0 ? 'attention' : 'normal',
        target: 'results',
        subAction: 'homework',
      },
      {
        id: 'grading_queue',
        label: 'أعمال التصحيح والمراجعة',
        valueText: metrics.pendingGradingCount.toLocaleString('ar-EG'),
        detailText:
          metrics.pendingGradingCount > 0
            ? 'محاولات امتحان بانتظار تصحيح المعلم'
            : 'لا توجد أوراق تنتظر التصحيح',
        severity: metrics.pendingGradingCount > 0 ? 'urgent' : 'normal',
        target: 'results',
        subAction: 'grading',
      },
      {
        id: 'exams_approval',
        label: 'الامتحانات التي تحتاج اعتماداً',
        valueText: metrics.examsNeedingApprovalCount.toLocaleString('ar-EG'),
        detailText:
          metrics.draftExamsCount > 0
            ? `${metrics.draftExamsCount} مسودة امتحان غير منشورة`
            : metrics.examsNeedingApprovalCount > 0
            ? 'امتحانات بانتظار اعتماد الدرجات النهائية'
            : 'جميع الامتحانات معتمدة ومحدثة',
        severity: metrics.examsNeedingApprovalCount > 0 ? 'attention' : 'normal',
        target: 'exams',
        subAction: 'exams',
      },
      {
        id: 'important_alerts',
        label: 'التنبيهات المهمة',
        valueText: metrics.importantAlertsTotal.toLocaleString('ar-EG'),
        detailText:
          metrics.importantAlertsTotal > 0
            ? `${metrics.conflictCount} تعارض · ${metrics.absenceAlerts} غياب · ${metrics.openQuestions} استفسار`
            : 'لا توجد تنبيهات حرجة حالياً',
        severity: metrics.conflictCount > 0 || metrics.absenceAlerts > 0 ? 'urgent' : metrics.importantAlertsTotal > 0 ? 'attention' : 'normal',
        target: metrics.conflictCount > 0 ? 'schedule_attendance' : metrics.openQuestions > 0 ? 'question_bank' : 'announcements',
        subAction: metrics.conflictCount > 0 ? 'schedule' : metrics.openQuestions > 0 ? 'inbox' : 'announcements',
      },
      {
        id: 'overdue_tasks',
        label: 'المهام المتأخرة',
        valueText: metrics.overdueTasksTotal.toLocaleString('ar-EG'),
        detailText:
          metrics.overdueTasksTotal > 0
            ? 'حصص لم يُرصد حضورها أو تسليمات متأخرة أو مزامنة معلقة'
            : 'لا توجد مهام متأخرة حالياً',
        severity: metrics.overdueTasksTotal > 0 ? 'urgent' : 'normal',
        target: metrics.pendingSyncCount > 0 ? 'settings' : 'schedule_attendance',
        subAction: metrics.pendingSyncCount > 0 ? 'backup' : 'attendance',
      },
      {
        id: 'latest_activity',
        label: 'آخر نشاط مهم بالمنصة',
        valueText: 'السجل',
        detailText: metrics.latestActivityText,
        severity: 'normal',
        target: metrics.latestActivityTarget,
        subAction: metrics.latestActivitySub,
      },
    ];
    return rows.filter((r) => isSectionPermitted(r.target));
  }, [metrics, isSectionPermitted]);

  const handleRefreshSummary = async (useServerAi = false) => {
    if (refreshing) return;
    setRefreshing(true);
    setAiModeStatus((prev) => ({
      ...prev,
      loading: useServerAi,
      error: undefined,
    }));

    try {
      if (onRefresh) {
        await onRefresh();
      }
      setLastRefreshedAt(new Date());

      if (useServerAi) {
        if (!isOnline) {
          setAiModeStatus({
            source: 'local',
            error: 'أنت غير متصل بالإنترنت حالياً؛ تم تحديث الملخص من البيانات المحلية بنجاح.',
          });
          return;
        }
        const token = await auth.currentUser?.getIdToken();
        if (!token) {
          setAiModeStatus({
            source: 'local',
            error: 'يتطلب التحسين عبر الخادم جلسة مستخدم موثقة؛ تم استخدام الملخص المحلي.',
          });
          return;
        }
        const resp = await fetch('/api/ai/welcome-summary', {
          method: 'POST',
          headers: {
            'Content-Type': 'application/json',
            Authorization: `Bearer ${token}`,
          },
          body: JSON.stringify({
            greeting: timeContext.greeting,
            teacherName,
            stats: {
              todaySlots: metrics.todaySlots.length,
              expectedStudents: metrics.expectedTodayStudents,
              newStudents: metrics.recentJoinedCount,
              pendingJoins: metrics.pendingJoinsCount,
              pendingHomeworks: metrics.pendingHomeworksTotal,
              pendingGrading: metrics.pendingGradingCount,
              examsAwaitingApproval: metrics.examsNeedingApprovalCount,
              importantAlerts: metrics.importantAlertsTotal,
              overdueTasks: metrics.overdueTasksTotal,
              totalActiveStudents: metrics.totalActiveStudents,
            },
            latestActivity: metrics.latestActivityText,
          }),
        });
        const data = (await resp.json().catch(() => ({}))) as { summary?: string; error?: string };
        if (!resp.ok || !data.summary) {
          setAiModeStatus({
            source: 'local',
            error:
              data.error && !data.error.startsWith('{')
                ? data.error
                : 'تعذر الاتصال بخدمة الصياغة الذكية على الخادم؛ تم عرض الملخص المحلي.',
          });
          return;
        }
        setAiModeStatus({
          source: 'server_ai',
          summaryText: data.summary,
        });
      } else {
        setAiModeStatus({ source: 'local' });
      }
    } catch {
      setAiModeStatus({
        source: 'local',
        error: useServerAi ? 'تعذر الوصول إلى الخادم؛ تم التحديث من البيانات المحلية.' : undefined,
      });
    } finally {
      setRefreshing(false);
    }
  };

  // Summary Snapshot Cards (5 cards)
  const summaryCards = useMemo(
    () =>
      [
        {
          id: 'card_today_slots',
          label: 'حصص اليوم',
          value: metrics.todaySlots.length,
          sub:
            metrics.todaySlots.length > 0
              ? `${metrics.expectedTodayStudents} طالب متوقع`
              : `لا توجد حصص يوم ${metrics.todayArabicDay}`,
          icon: Calendar,
          target: 'schedule_attendance' as NavSection,
          subAction: 'schedule',
        },
        {
          id: 'card_new_students',
          label: 'الطلاب الجدد',
          value: metrics.newStudentsDisplayCount,
          sub:
            metrics.pendingJoinsCount > 0
              ? `${metrics.pendingJoinsCount} طلب انضمام معلق`
              : metrics.recentJoinedCount > 0
              ? 'مسجلون خلال 7 أيام'
              : 'لا توجد طلبات جديدة',
          icon: UserPlus,
          target: 'students' as NavSection,
          subAction: metrics.pendingJoinsCount > 0 ? 'join_requests' : 'all',
        },
        {
          id: 'card_homeworks',
          label: 'الواجبات المطلوبة',
          value: metrics.pendingHomeworksTotal,
          sub: metrics.pendingHomeworksTotal > 0 ? 'تحتاج مراجعة وتصحيح' : 'كل الواجبات مراجعة',
          icon: ClipboardCheck,
          target: 'results' as NavSection,
          subAction: 'homework',
        },
        {
          id: 'card_grading',
          label: 'أعمال التصحيح',
          value: metrics.pendingGradingCount,
          sub: metrics.pendingGradingCount > 0 ? 'تسليمات بانتظار المراجعة' : 'لا توجد أوراق معلقة',
          icon: FileSpreadsheet,
          target: 'results' as NavSection,
          subAction: 'grading',
        },
        {
          id: 'card_alerts',
          label: 'التنبيهات',
          value: metrics.importantAlertsTotal,
          sub:
            metrics.importantAlertsTotal > 0
              ? 'تنبيهات جدول أو طلاب'
              : 'لا توجد تنبيهات عاجلة',
          icon: Bell,
          target: (metrics.conflictCount > 0 ? 'schedule_attendance' : 'announcements') as NavSection,
          subAction: metrics.conflictCount > 0 ? 'schedule' : 'announcements',
        },
      ].filter((c) => isSectionPermitted(c.target)),
    [metrics, isSectionPermitted]
  );

  // Quick Access Hub (all 7 required actions wired cleanly to real platform sections/modals)
  const quickAccessLinks = useMemo(
    () =>
      [
        {
          id: 'qa_add_student',
          label: 'إضافة طالب جديد',
          icon: UserPlus,
          target: 'students' as NavSection,
          subAction: 'add',
          primary: true,
        },
        {
          id: 'qa_attendance',
          label: 'تسجيل الحضور',
          icon: ClipboardCheck,
          target: 'schedule_attendance' as NavSection,
          subAction: 'attendance',
        },
        {
          id: 'qa_create_exam',
          label: 'إنشاء امتحان',
          icon: FileSpreadsheet,
          target: 'exams' as NavSection,
          subAction: 'factory',
        },
        {
          id: 'qa_add_library',
          label: 'إضافة محتوى للمكتبة',
          icon: FilePlus2,
          target: 'library' as NavSection,
          subAction: 'add',
        },
        {
          id: 'qa_create_note',
          label: 'إنشاء مذكرة أو ملخص',
          icon: NotebookPen,
          target: 'library' as NavSection,
          subAction: 'create_summary',
        },
        {
          id: 'qa_question_bank',
          label: 'فتح بنك الأسئلة',
          icon: Database,
          target: 'question_bank' as NavSection,
          subAction: 'bank',
        },
        {
          id: 'qa_ai_assistant',
          label: 'مساعد الذكاء الاصطناعي',
          icon: Sparkles,
          target: 'ai_assistant' as NavSection,
        },
      ].filter((item) => isSectionPermitted(item.target)),
    [isSectionPermitted]
  );

  const cycleMotivationalQuote = () => {
    setQuoteIdx((prev) => (prev + 1) % MOTIVATIONAL_MESSAGES.length);
  };

  const containerPadding =
    prefs.size === 'compact'
      ? 'p-4 sm:p-5 space-y-4'
      : prefs.size === 'spacious'
      ? 'p-6 sm:p-8 space-y-6'
      : 'p-5 sm:p-6 space-y-5';

  const displayedSummaryText =
    aiModeStatus.source === 'server_ai' && aiModeStatus.summaryText
      ? aiModeStatus.summaryText
      : localNarrativeSummary;

  const formattedRefreshTime = useMemo(() => {
    try {
      return new Intl.DateTimeFormat('ar-EG', {
        hour: '2-digit',
        minute: '2-digit',
      }).format(lastRefreshedAt);
    } catch {
      return lastRefreshedAt.toTimeString().slice(0, 5);
    }
  }, [lastRefreshedAt]);

  return (
    <div
      data-testid="welcome-section"
      className="welcome-reveal relative overflow-hidden rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30]"
    >
      {/* Subtle architectural geometric SVG background (zero heavy particles, motion-safe) */}
      <div className="pointer-events-none absolute inset-0 overflow-hidden" aria-hidden="true">
        <div className="absolute -top-24 -left-24 h-64 w-64 rounded-full bg-[#C89B3C]/[0.08] dark:bg-[#D4AF37]/[0.08] blur-2xl" />
        <div className="absolute -bottom-24 right-1/4 h-56 w-56 rounded-full bg-[#0A192F]/[0.04] dark:bg-[#C89B3C]/[0.05] blur-2xl" />
        <svg
          className="absolute left-0 top-0 h-full w-64 text-[#C89B3C]/[0.08] dark:text-[#D4AF37]/[0.09]"
          viewBox="0 0 260 260"
          fill="none"
        >
          <circle cx="130" cy="130" r="110" stroke="currentColor" strokeWidth="1" />
          <circle cx="130" cy="130" r="76" stroke="currentColor" strokeWidth="0.75" strokeDasharray="4 6" />
          <polygon points="130,32 215,130 130,228 45,130" stroke="currentColor" strokeWidth="0.75" />
        </svg>
      </div>

      <div className={`relative z-10 ${containerPadding}`}>
        {/* Top Row: Dates + Greeting + Customization Button */}
        <div
          className={`flex flex-col ${
            prefs.layoutStyle === 'split' && prefs.showAssistant ? 'xl:grid xl:grid-cols-12 xl:gap-6 xl:items-stretch' : 'gap-5'
          }`}
        >
          {/* Main Greeting & Motivational Block */}
          <div
            className={`flex flex-col justify-between gap-4 ${
              prefs.layoutStyle === 'split' && prefs.showAssistant ? 'xl:col-span-6' : ''
            }`}
          >
            <div className="space-y-2.5">
              {/* Unboxed Clean Date & Teacher Metadata Line */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex flex-wrap items-center gap-2 text-xs text-slate-600 dark:text-slate-300 tabular-nums">
                  <Calendar className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                  <span data-testid="welcome-gregorian-date" className="font-semibold">
                    {timeContext.gregorianDate}
                  </span>
                  {prefs.showHijriDate && timeContext.hijriDate && (
                    <>
                      <span aria-hidden="true" className="text-slate-300 dark:text-slate-600">
                        ·
                      </span>
                      <span data-testid="welcome-hijri-date" className="text-slate-500 dark:text-slate-400">
                        {timeContext.hijriDate} هـ
                      </span>
                    </>
                  )}
                </div>

                <button
                  type="button"
                  onClick={() => setCustomizingOpen((o) => !o)}
                  data-testid="welcome-customize-toggle"
                  className={`inline-flex items-center gap-1.5 rounded-lg border px-2.5 py-1.5 text-[11px] font-semibold transition-colors whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-[34px] ${
                    customizingOpen
                      ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                      : 'border-slate-200 dark:border-slate-700 text-slate-600 dark:text-slate-300 hover:border-[#C89B3C]'
                  }`}
                >
                  <SlidersHorizontal className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>تخصيص الترحيب</span>
                </button>
              </div>

              {/* Greeting Headline */}
              <div className="space-y-1">
                <h2
                  data-testid="welcome-greeting-heading"
                  className={`font-display font-bold text-[#0A192F] dark:text-white leading-snug text-balance ${
                    prefs.size === 'compact'
                      ? 'text-lg sm:text-xl'
                      : prefs.size === 'spacious'
                      ? 'text-2xl sm:text-3xl'
                      : 'text-xl sm:text-2xl'
                  }`}
                >
                  {timeContext.greeting}،{' '}
                  <span className="text-[#C89B3C] dark:text-[#D4AF37]">𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
                </h2>
                {userDisplayName && userDisplayName !== 'الأستاذ أحمد أبو' && userDisplayName !== teacherName && (
                  <p className="text-xs text-slate-500 dark:text-slate-400">
                    مرحباً {userDisplayName} · المنصة التعليمية والإدارية الذكية
                  </p>
                )}
              </div>

              {/* Daily Rotating Educational Motivation */}
              {prefs.showMotivation && (
                <div
                  data-testid="welcome-motivation-box"
                  className="flex items-start justify-between gap-3 rounded-xl border border-slate-200/80 dark:border-slate-800 bg-slate-50/80 dark:bg-[#0A192F]/70 px-3.5 py-2.5"
                >
                  <p className="text-xs sm:text-sm text-slate-700 dark:text-slate-200 leading-relaxed">
                    {MOTIVATIONAL_MESSAGES[quoteIdx]}
                  </p>
                  <button
                    type="button"
                    onClick={cycleMotivationalQuote}
                    data-testid="welcome-next-quote-btn"
                    title="تغيير العبارة التحفيزية"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-600 dark:text-slate-300 shrink-0 whitespace-nowrap min-h-[40px] sm:min-h-[32px]"
                  >
                    <RefreshCw className="w-3 h-3 text-[#C89B3C]" />
                    <span>عبارة أخرى</span>
                  </button>
                </div>
              )}
            </div>

            {/* Quick Access Shortcuts Bar */}
            {prefs.showQuickAccess && prefs.layoutStyle !== 'minimal' && quickAccessLinks.length > 0 && (
              <div className="space-y-2 pt-1" data-testid="welcome-quick-access">
                <p className="text-[11px] font-bold text-slate-500 dark:text-slate-400">
                  مركز الوصول السريع
                </p>
                <div className="flex flex-wrap gap-2">
                  {quickAccessLinks.map((sc) => {
                    const Icon = sc.icon;
                    return (
                      <button
                        key={sc.id}
                        type="button"
                        onClick={() => onNavigate(sc.target, sc.subAction)}
                        data-testid={`welcome-qa-${sc.id}`}
                        className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-semibold transition-all duration-150 whitespace-nowrap shrink-0 min-h-[40px] sm:min-h-[36px] ${
                          sc.primary
                            ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] font-bold hover:opacity-95'
                            : 'border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0A192F]/80 text-slate-700 dark:text-slate-200 hover:border-[#C89B3C] hover:text-[#0A192F] dark:hover:text-[#D4AF37]'
                        }`}
                      >
                        <Icon className={`w-3.5 h-3.5 shrink-0 ${sc.primary ? '' : 'text-[#C89B3C]'}`} />
                        <span>{sc.label}</span>
                      </button>
                    );
                  })}
                </div>
              </div>
            )}
          </div>

          {/* Smart Welcome Assistant Card */}
          {prefs.showAssistant && (
            <div
              data-testid="smart-welcome-assistant"
              className={`rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/75 dark:bg-[#0A192F]/80 p-4 flex flex-col justify-between gap-3 ${
                prefs.layoutStyle === 'split' ? 'xl:col-span-6' : ''
              }`}
            >
              {/* Assistant Header */}
              <div className="flex flex-wrap items-center justify-between gap-2">
                <div className="flex items-center gap-2 min-w-0">
                  <div className="w-8 h-8 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C]/15 border border-[#C89B3C]/40 flex items-center justify-center shrink-0">
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                  </div>
                  <div className="min-w-0">
                    <h3 className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white truncate">
                      مساعد الترحيب الذكي
                    </h3>
                    <p className="text-[11px] text-slate-500 dark:text-slate-400 tabular-nums truncate">
                      {aiModeStatus.source === 'server_ai'
                        ? `صياغة ذكية متصلة عبر الخادم · تحديث ${formattedRefreshTime}`
                        : `ملخص محلي معتمد على بيانات المنصة · تحديث ${formattedRefreshTime}`}
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-1.5 shrink-0">
                  <button
                    type="button"
                    onClick={() => void handleRefreshSummary(false)}
                    disabled={refreshing}
                    data-testid="welcome-refresh-btn"
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 disabled:opacity-50 whitespace-nowrap min-h-[40px] sm:min-h-[34px]"
                  >
                    <RefreshCw className={`w-3 h-3 text-[#C89B3C] ${refreshing && !aiModeStatus.loading ? 'animate-spin' : ''}`} />
                    <span>تحديث الملخص</span>
                  </button>

                  {isOnline && aiConfigured && (
                    <button
                      type="button"
                      onClick={() => void handleRefreshSummary(true)}
                      disabled={refreshing}
                      data-testid="welcome-ai-refine-btn"
                      title="صياغة الملخص عبر واجهة الذكاء الاصطناعي على الخادم"
                      className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-2.5 py-1.5 text-[11px] font-bold hover:opacity-95 disabled:opacity-50 whitespace-nowrap min-h-[40px] sm:min-h-[34px]"
                    >
                      <Sparkles className="w-3 h-3" />
                      <span>{aiModeStatus.loading ? 'جاري الصياغة...' : 'صياغة ذكية'}</span>
                    </button>
                  )}

                  <button
                    type="button"
                    onClick={() =>
                      updatePrefs((p) => ({ ...p, assistantCollapsed: !p.assistantCollapsed }))
                    }
                    data-testid="welcome-assistant-collapse-btn"
                    aria-label={prefs.assistantCollapsed ? 'إظهار المساعد' : 'طي المساعد'}
                    title={prefs.assistantCollapsed ? 'إظهار تفاصيل المساعد' : 'طي المساعد مؤقتاً'}
                    className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-2.5 py-1.5 text-[11px] text-slate-500 dark:text-slate-300 hover:text-[#C89B3C] whitespace-nowrap min-h-[40px] sm:min-h-[34px]"
                  >
                    {prefs.assistantCollapsed ? (
                      <>
                        <ChevronDown className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">إظهار</span>
                      </>
                    ) : (
                      <>
                        <ChevronUp className="w-3.5 h-3.5" />
                        <span className="hidden sm:inline">طي</span>
                      </>
                    )}
                  </button>
                </div>
              </div>

              {/* Assistant Narrative + Actionable Real Items */}
              {!prefs.assistantCollapsed && (
                <div className="space-y-3">
                  <p
                    data-testid="welcome-assistant-narrative"
                    className="text-xs sm:text-sm text-slate-800 dark:text-slate-100 leading-relaxed"
                  >
                    {displayedSummaryText}
                  </p>

                  {aiModeStatus.error && (
                    <p className="text-[11px] text-amber-700 dark:text-amber-300 leading-relaxed">
                      {aiModeStatus.error}
                    </p>
                  )}

                  {prefs.layoutStyle !== 'minimal' && (
                    <div className="divide-y divide-slate-200/70 dark:divide-slate-800 border-t border-slate-200/70 dark:border-slate-800 pt-2">
                      {assistantRows.map((row) => (
                        <div
                          key={row.id}
                          className="py-1.5 flex items-center justify-between gap-2 text-xs"
                        >
                          <div className="min-w-0 flex items-center gap-2">
                            <span
                              className={`font-mono font-bold tabular-nums shrink-0 ${
                                row.severity === 'urgent'
                                  ? 'text-red-600 dark:text-red-400'
                                  : row.severity === 'attention'
                                  ? 'text-[#C89B3C] dark:text-[#D4AF37]'
                                  : 'text-slate-500 dark:text-slate-400'
                              }`}
                            >
                              {row.valueText}
                            </span>
                            <div className="min-w-0">
                              <span className="font-semibold text-slate-800 dark:text-slate-100">
                                {row.label}
                              </span>
                              <span className="hidden sm:inline text-slate-400 mx-1.5">·</span>
                              <span className="block sm:inline text-[11px] text-slate-500 dark:text-slate-400 truncate">
                                {row.detailText}
                              </span>
                            </div>
                          </div>

                          <button
                            type="button"
                            onClick={() => onNavigate(row.target, row.subAction)}
                            data-testid={`welcome-task-details-${row.id}`}
                            className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] hover:border-[#C89B3C] px-2.5 py-1.5 text-[11px] font-semibold text-slate-700 dark:text-slate-200 shrink-0 whitespace-nowrap min-h-[38px] sm:min-h-[30px]"
                          >
                            <span>عرض التفاصيل</span>
                            <ArrowLeft className="w-3 h-3 text-[#C89B3C]" />
                          </button>
                        </div>
                      ))}
                    </div>
                  )}

                  {onOpenSmartAssistant && (
                    <form
                      onSubmit={(e) => {
                        e.preventDefault();
                        const cmd = quickAssistantCommand.trim();
                        setQuickAssistantCommand('');
                        onOpenSmartAssistant(cmd || undefined);
                      }}
                      className="flex flex-wrap items-center gap-2 pt-2 border-t border-slate-200/70 dark:border-slate-800"
                    >
                      <input
                        type="text"
                        value={quickAssistantCommand}
                        onChange={(e) => setQuickAssistantCommand(e.target.value)}
                        placeholder="اسأل المساعد الذكي أو اكتب أمراً (تحليل طلاب، جدول اليوم، شرح درس، رصد حضور...)"
                        className="flex-1 min-w-[180px] rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3 py-2 text-xs min-h-[38px]"
                      />
                      <button
                        type="submit"
                        data-testid="welcome-open-smart-assistant-btn"
                        className="inline-flex items-center gap-1.5 rounded-lg bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F] px-3 py-2 text-xs font-bold whitespace-nowrap shrink-0 min-h-[38px]"
                      >
                        <Sparkles className="w-3.5 h-3.5" />
                        <span>{quickAssistantCommand.trim() ? 'إرسال للمساعد الذكي' : 'المساعد الذكي الشامل'}</span>
                      </button>
                    </form>
                  )}
                </div>
              )}
            </div>
          )}
        </div>

        {/* Minimal Style Fallback for Quick Access */}
        {prefs.showQuickAccess && prefs.layoutStyle === 'minimal' && quickAccessLinks.length > 0 && (
          <div className="flex flex-wrap gap-2 pt-2 border-t border-slate-100 dark:border-slate-800">
            {quickAccessLinks.map((sc) => {
              const Icon = sc.icon;
              return (
                <button
                  key={sc.id}
                  type="button"
                  onClick={() => onNavigate(sc.target, sc.subAction)}
                  className="inline-flex items-center gap-1.5 rounded-lg border border-slate-200 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold hover:border-[#C89B3C] whitespace-nowrap"
                >
                  <Icon className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>{sc.label}</span>
                </button>
              );
            })}
          </div>
        )}

        {/* Welcome Customization Panel */}
        {customizingOpen && (
          <div
            data-testid="welcome-customize-panel"
            className="rounded-xl border border-[#C89B3C]/50 bg-slate-50/90 dark:bg-[#0A192F]/90 p-4 space-y-4"
          >
            <div className="flex flex-wrap items-center justify-between gap-2">
              <div>
                <h4 className="text-xs sm:text-sm font-display font-bold text-slate-900 dark:text-white">
                  إعدادات تخصيص منطقة الترحيب
                </h4>
                <p className="text-[11px] text-slate-500 dark:text-slate-400">
                  تُحفظ تفضيلاتك تلقائياً وتبقى فعالة بعد إعادة تحميل المنصة
                </p>
              </div>
              <div className="flex items-center gap-2">
                <button
                  type="button"
                  onClick={resetPrefs}
                  data-testid="welcome-reset-prefs-btn"
                  className="inline-flex items-center gap-1 rounded-lg border border-slate-200 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-2.5 py-1.5 text-[11px] font-semibold hover:border-[#C89B3C]"
                >
                  <RotateCcw className="w-3 h-3" />
                  <span>استعادة الافتراضي</span>
                </button>
                <button
                  type="button"
                  onClick={() => setCustomizingOpen(false)}
                  className="p-1.5 rounded-lg text-slate-400 hover:text-slate-600 dark:hover:text-white"
                  aria-label="إغلاق التخصيص"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>

            {/* Toggle Components */}
            <div className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-2">
              {(
                [
                  { key: 'showAssistant', label: 'مساعد الترحيب الذكي' },
                  { key: 'showSummaryCards', label: 'بطاقات ملخص اليوم' },
                  { key: 'showMotivation', label: 'الرسالة التحفيزية' },
                  { key: 'showQuickAccess', label: 'الوصول السريع' },
                  { key: 'showHijriDate', label: 'التاريخ الهجري' },
                ] as const
              ).map((opt) => {
                const active = prefs[opt.key];
                return (
                  <button
                    key={opt.key}
                    type="button"
                    onClick={() => updatePrefs((p) => ({ ...p, [opt.key]: !p[opt.key] }))}
                    data-testid={`welcome-toggle-${opt.key}`}
                    className={`flex items-center justify-between gap-2 rounded-lg border px-3 py-2 text-xs font-semibold transition-colors ${
                      active
                        ? 'border-[#C89B3C] bg-white dark:bg-[#0D1B30] text-slate-900 dark:text-white'
                        : 'border-slate-200 dark:border-slate-800 text-slate-500 opacity-75'
                    }`}
                  >
                    <span className="truncate">{opt.label}</span>
                    {active ? (
                      <Eye className="w-3.5 h-3.5 text-[#C89B3C] shrink-0" />
                    ) : (
                      <EyeOff className="w-3.5 h-3.5 shrink-0" />
                    )}
                  </button>
                );
              })}
            </div>

            {/* Size & Layout Selectors */}
            <div className="flex flex-wrap items-center gap-4 text-xs pt-1 border-t border-slate-200/70 dark:border-slate-800">
              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300">حجم المنطقة:</span>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'compact', label: 'مضغوط' },
                      { id: 'standard', label: 'متوازن' },
                      { id: 'spacious', label: 'موسع' },
                    ] as const
                  ).map((sz) => (
                    <button
                      key={sz.id}
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, size: sz.id }))}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        prefs.size === sz.id
                          ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {sz.label}
                    </button>
                  ))}
                </div>
              </div>

              <div className="flex items-center gap-2">
                <span className="font-semibold text-slate-600 dark:text-slate-300">نمط العرض:</span>
                <div className="flex items-center gap-1 p-1 rounded-lg bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800">
                  {(
                    [
                      { id: 'split', label: 'مقسم' },
                      { id: 'balanced', label: 'متراص' },
                      { id: 'minimal', label: 'بسيط' },
                    ] as const
                  ).map((st) => (
                    <button
                      key={st.id}
                      type="button"
                      onClick={() => updatePrefs((p) => ({ ...p, layoutStyle: st.id }))}
                      className={`px-2.5 py-1 rounded-md text-[11px] font-semibold transition-colors ${
                        prefs.layoutStyle === st.id
                          ? 'bg-[#0A192F] dark:bg-[#C89B3C] text-white dark:text-[#0A192F]'
                          : 'text-slate-600 dark:text-slate-300'
                      }`}
                    >
                      {st.label}
                    </button>
                  ))}
                </div>
              </div>
            </div>
          </div>
        )}

        {/* Today's 5 Snapshot Summary Cards */}
        {prefs.showSummaryCards && summaryCards.length > 0 && (
          <div
            data-testid="welcome-summary-cards"
            className="grid grid-cols-2 sm:grid-cols-3 lg:grid-cols-5 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800"
          >
            {summaryCards.map((card) => {
              const Icon = card.icon;
              return (
                <button
                  key={card.id}
                  type="button"
                  onClick={() => onNavigate(card.target, card.subAction)}
                  data-testid={card.id}
                  className="text-right rounded-xl border border-slate-200 dark:border-slate-800 bg-slate-50/60 dark:bg-[#0A192F]/70 hover:border-[#C89B3C] px-3.5 py-3 transition-all duration-150 group min-h-[44px]"
                >
                  <div className="flex items-center justify-between gap-2 text-xs text-slate-600 dark:text-slate-300">
                    <span className="font-semibold truncate">{card.label}</span>
                    <Icon className="w-4 h-4 text-[#C89B3C] shrink-0 group-hover:scale-110 transition-transform" />
                  </div>
                  <p className="mt-1.5 text-xl sm:text-2xl font-display font-bold tabular-nums text-[#0A192F] dark:text-white">
                    {card.value.toLocaleString('ar-EG')}
                  </p>
                  <p className="mt-0.5 text-[11px] text-slate-500 dark:text-slate-400 truncate tabular-nums">
                    {card.sub}
                  </p>
                </button>
              );
            })}
          </div>
        )}
      </div>
    </div>
  );
};
