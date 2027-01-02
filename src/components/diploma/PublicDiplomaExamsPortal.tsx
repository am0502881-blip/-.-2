import React, { useCallback, useEffect, useMemo, useRef, useState } from 'react';
import {
  ArrowRight,
  Award,
  BookOpen,
  CheckCircle2,
  ChevronLeft,
  Clock,
  Crown,
  Filter,
  FolderOpen,
  History,
  LogOut,
  Medal,
  Moon,
  Play,
  RefreshCw,
  Search,
  ShieldCheck,
  Sparkles,
  Sun,
  TrendingUp,
  Trophy,
  UserCheck,
  Users,
  XCircle,
} from 'lucide-react';
import { safeParseJsonResponse } from '../../lib/clipboard';

const SAVED_PHONE_STORAGE_KEY = 'mr_aboo_public_diploma_phone_v1';

interface TrackOption {
  id: string;
  name: string;
  shortName: string;
}

interface DeptOption {
  id: string;
  name: string;
}

interface CourseSummary {
  id: string;
  name: string;
  examCount: number;
  isBuiltIn: boolean;
  sortOrder: number;
}

interface ExamSummary {
  id: string;
  title: string;
  courseId: string;
  courseName: string;
  questionCount: number;
  durationMinutes: number;
  passingScorePct: number;
  questionStyle: string;
  isBuiltIn: boolean;
  isPastPaper: boolean;
  examYear?: string;
  examTerm?: string;
  shuffleQuestions: boolean;
  shuffleOptions: boolean;
  instructions?: string;
  sortOrder: number;
}

interface LeaderboardEntry {
  rank: number;
  displayName: string;
  trackId: string;
  trackName: string;
  departmentId: string;
  departmentName: string;
  uniqueExamsSolved: number;
  totalAttemptsCount: number;
  totalPoints: number;
  averagePct: number;
  levelLabel: string;
  isMe: boolean;
}

interface BestExamSummary {
  examId: string;
  examTitle: string;
  courseId: string;
  courseName: string;
  bestScorePct: number;
  bestCorrectCount: number;
  totalQuestions: number;
  bestLevelLabel: string;
  attemptsCount: number;
  lastAttemptAt: string;
  lastScorePct: number;
}

interface AttemptSummary {
  id: string;
  examId: string;
  examTitle: string;
  courseId: string;
  courseName: string;
  correctCount: number;
  wrongCount: number;
  totalQuestions: number;
  scorePct: number;
  levelLabel: string;
  durationUsedSeconds: number;
  submittedAt: string;
}

interface StudentDashboardData {
  profile: {
    fullName: string;
    maskedPhone: string;
    trackId: string;
    trackName: string;
    departmentId: string;
    departmentName: string;
    uniqueExamsSolved: number;
    totalAttemptsCount: number;
    totalPoints: number;
    averagePct: number;
    levelLabel: string;
    createdAt: string;
    lastAttemptAt: string | null;
  };
  rankings: {
    overallRank: number | null;
    totalOverallParticipants: number;
    trackRank: number | null;
    totalTrackParticipants: number;
    cohortRank: number | null;
    totalCohortParticipants: number;
    topOverallLeader: LeaderboardEntry | null;
    topCohortLeader: LeaderboardEntry | null;
  };
  bestExams: BestExamSummary[];
  attempts: AttemptSummary[];
  leaderboardPreview: LeaderboardEntry[];
}

interface CatalogStats {
  totalExams: number;
  totalQuestions: number;
  totalStudents: number;
  totalAttempts: number;
  topLeader: LeaderboardEntry | null;
}

interface PublicQuestion {
  id: string;
  prompt: string;
  options: string[];
  questionType: string;
  marks: number;
  courseName?: string;
  lessonName?: string;
}

interface GradedBreakdownItem {
  questionId: string;
  prompt: string;
  questionType: string;
  options: string[];
  chosenIndex: number | null;
  chosenAnswer: string;
  correctIndex: number;
  correctAnswer: string;
  isCorrect: boolean;
  explanation: string;
  focusTip: string;
}

interface GradedResult {
  attempt: {
    id: string;
    examId: string;
    examTitle: string;
    courseName: string;
    correctCount: number;
    wrongCount: number;
    totalQuestions: number;
    scorePct: number;
    passingScorePct: number;
    passed: boolean;
    levelLabel: string;
    durationUsedSeconds: number;
    submittedAt: string;
    isRetake: boolean;
    previousBestScorePct: number | null;
    previousBestLevelLabel: string | null;
    improvedByPct: number | null;
  };
  breakdown: GradedBreakdownItem[];
  dashboard: StudentDashboardData;
}

function formatArabicDate(iso: string | null | undefined): string {
  if (!iso) return '—';
  const d = new Date(iso);
  if (Number.isNaN(d.getTime())) return '—';
  try {
    return d.toLocaleDateString('ar-EG', {
      year: 'numeric',
      month: 'short',
      day: 'numeric',
      hour: '2-digit',
      minute: '2-digit',
    });
  } catch {
    return iso.slice(0, 16).replace('T', ' ');
  }
}

function formatDurationMMSS(totalSeconds: number): string {
  const safe = Math.max(0, Math.floor(totalSeconds));
  const hrs = Math.floor(safe / 3600);
  const mins = Math.floor((safe % 3600) / 60);
  const secs = safe % 60;
  const pad = (n: number) => String(n).padStart(2, '0');
  if (hrs > 0) return `${pad(hrs)}:${pad(mins)}:${pad(secs)}`;
  return `${pad(mins)}:${pad(secs)}`;
}

function getLevelBadgeClass(level: string): string {
  if (level === 'ممتاز') {
    return 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-700/60';
  }
  if (level === 'جيد جداً') {
    return 'bg-sky-100 text-sky-800 border-sky-300 dark:bg-sky-950/60 dark:text-sky-300 dark:border-sky-700/60';
  }
  if (level === 'جيد') {
    return 'bg-amber-100 text-amber-800 border-amber-300 dark:bg-amber-950/60 dark:text-amber-300 dark:border-amber-700/60';
  }
  if (level === 'مقبول') {
    return 'bg-orange-100 text-orange-800 border-orange-300 dark:bg-orange-950/60 dark:text-orange-300 dark:border-orange-700/60';
  }
  return 'bg-rose-100 text-rose-800 border-rose-300 dark:bg-rose-950/60 dark:text-rose-300 dark:border-rose-700/60';
}

function getRankArabicWord(rank: number | null): string {
  if (!rank || rank < 1) return 'لم يُرتَّب بعد';
  if (rank === 1) return 'الأول';
  if (rank === 2) return 'الثاني';
  if (rank === 3) return 'الثالث';
  if (rank === 4) return 'الرابع';
  if (rank === 5) return 'الخامس';
  if (rank === 6) return 'السادس';
  if (rank === 7) return 'السابع';
  if (rank === 8) return 'الثامن';
  if (rank === 9) return 'التاسع';
  if (rank === 10) return 'العاشر';
  return `الـ ${rank}`;
}

export const PublicDiplomaExamsPortal: React.FC = () => {
  const [darkMode, setDarkMode] = useState<boolean>(() => {
    if (typeof document !== 'undefined') {
      return document.documentElement.classList.contains('dark');
    }
    return false;
  });

  useEffect(() => {
    const root = document.documentElement;
    if (darkMode) root.classList.add('dark');
    else root.classList.remove('dark');
  }, [darkMode]);

  const initialDeepExamId = useMemo(() => {
    if (typeof window === 'undefined') return '';
    return new URLSearchParams(window.location.search).get('exam')?.trim() || '';
  }, []);

  // Catalog state
  const [loadingCatalog, setLoadingCatalog] = useState(true);
  const [catalogError, setCatalogError] = useState<string | null>(null);
  const [tracks, setTracks] = useState<TrackOption[]>([]);
  const [departments, setDepartments] = useState<DeptOption[]>([]);
  const [courses, setCourses] = useState<CourseSummary[]>([]);
  const [exams, setExams] = useState<ExamSummary[]>([]);
  const [stats, setStats] = useState<CatalogStats | null>(null);

  // Entry / Auth-by-phone state
  const [activePhone, setActivePhone] = useState<string>('');
  const [phoneInput, setPhoneInput] = useState<string>('');
  const [nameInput, setNameInput] = useState<string>('');
  const [trackIdInput, setTrackIdInput] = useState<string>('track_primary');
  const [deptIdInput, setDeptIdInput] = useState<string>('arabic');
  const [entryBusy, setEntryBusy] = useState(false);
  const [entryError, setEntryError] = useState<string | null>(null);
  const [entryNotice, setEntryNotice] = useState<string | null>(null);
  const [returningBanner, setReturningBanner] = useState<string | null>(null);
  const [dashboard, setDashboard] = useState<StudentDashboardData | null>(null);

  // Hub state
  const [activeTab, setActiveTab] = useState<'exams' | 'history' | 'leaderboard'>('exams');
  const [selectedCourseId, setSelectedCourseId] = useState<string>('all');
  const [examSearch, setExamSearch] = useState<string>('');
  const [toastMsg, setToastMsg] = useState<{ type: 'success' | 'error' | 'info'; text: string } | null>(null);

  // Leaderboard state
  const [boardScope, setBoardScope] = useState<'all' | 'cohort' | 'custom'>('all');
  const [boardTrackFilter, setBoardTrackFilter] = useState<string>('all');
  const [boardDeptFilter, setBoardDeptFilter] = useState<string>('all');
  const [boardLoading, setBoardLoading] = useState(false);
  const [boardData, setBoardData] = useState<{
    totalParticipants: number;
    myRank: number | null;
    topLeader: LeaderboardEntry | null;
    leaderboard: LeaderboardEntry[];
  } | null>(null);

  // Exam runner state
  const [activeExam, setActiveExam] = useState<ExamSummary | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<PublicQuestion[]>([]);
  const [loadingExam, setLoadingExam] = useState(false);
  const [currentQIdx, setCurrentQIdx] = useState(0);
  const [choiceAnswers, setChoiceAnswers] = useState<Record<string, number>>({});
  const [textAnswers, setTextAnswers] = useState<Record<string, string>>({});
  const [remainingSeconds, setRemainingSeconds] = useState<number>(0);
  const [elapsedSeconds, setElapsedSeconds] = useState<number>(0);
  const [confirmSubmitOpen, setConfirmSubmitOpen] = useState(false);
  const [submittingExam, setSubmittingExam] = useState(false);
  const [gradedResult, setGradedResult] = useState<GradedResult | null>(null);
  const [reviewFilter, setReviewFilter] = useState<'all' | 'wrong'>('all');
  const [deepLinkHandled, setDeepLinkHandled] = useState(false);
  const timerRef = useRef<number | null>(null);
  const autoSubmittedRef = useRef(false);

  const showToast = useCallback((type: 'success' | 'error' | 'info', text: string) => {
    setToastMsg({ type, text });
    window.setTimeout(() => {
      setToastMsg((prev) => (prev?.text === text ? null : prev));
    }, 4500);
  }, []);

  const loadCatalog = useCallback(async () => {
    setLoadingCatalog(true);
    setCatalogError(null);
    try {
      const resp = await fetch('/api/public-diploma/catalog');
      const data = await safeParseJsonResponse<{
        ok?: boolean;
        error?: string;
        tracks?: TrackOption[];
        departments?: DeptOption[];
        courses?: CourseSummary[];
        exams?: ExamSummary[];
        stats?: CatalogStats;
      }>(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر تحميل الامتحانات حالياً.');
      }
      setTracks(data.tracks || []);
      setDepartments(data.departments || []);
      setCourses(data.courses || []);
      setExams(data.exams || []);
      setStats(data.stats || null);
    } catch (err) {
      setCatalogError(err instanceof Error ? err.message : 'تعذر الاتصال بالخادم.');
    } finally {
      setLoadingCatalog(false);
    }
  }, []);

  const loadLeaderboard = useCallback(
    async (opts?: { scope?: 'all' | 'cohort' | 'custom'; trackId?: string; departmentId?: string; phone?: string }) => {
      setBoardLoading(true);
      try {
        const useScope = opts?.scope ?? boardScope;
        let t = 'all';
        let d = 'all';
        if (useScope === 'cohort' && dashboard) {
          t = dashboard.profile.trackId;
          d = dashboard.profile.departmentId;
        } else if (useScope === 'custom') {
          t = opts?.trackId ?? boardTrackFilter;
          d = opts?.departmentId ?? boardDeptFilter;
        }
        const qs = new URLSearchParams();
        if (t && t !== 'all') qs.set('trackId', t);
        if (d && d !== 'all') qs.set('departmentId', d);
        const p = opts?.phone ?? activePhone;
        if (p) qs.set('phone', p);

        const resp = await fetch(`/api/public-diploma/leaderboard?${qs.toString()}`);
        const data = await safeParseJsonResponse<{
          ok?: boolean;
          totalParticipants?: number;
          myRank?: number | null;
          topLeader?: LeaderboardEntry | null;
          leaderboard?: LeaderboardEntry[];
        }>(resp);
        if (resp.ok && data.ok) {
          setBoardData({
            totalParticipants: data.totalParticipants || 0,
            myRank: data.myRank ?? null,
            topLeader: data.topLeader || null,
            leaderboard: data.leaderboard || [],
          });
        }
      } catch {
        // non-blocking
      } finally {
        setBoardLoading(false);
      }
    },
    [activePhone, boardDeptFilter, boardScope, boardTrackFilter, dashboard]
  );

  const performProfileLookup = useCallback(
    async (rawPhone: string, autoEnter: boolean) => {
      const cleanPhone = rawPhone.trim();
      if (!cleanPhone) {
        setEntryError('يرجى إدخال رقم الهاتف أولاً.');
        return;
      }
      setEntryBusy(true);
      setEntryError(null);
      setEntryNotice(null);
      try {
        const resp = await fetch('/api/public-diploma/profile', {
          method: 'POST',
          headers: { 'Content-Type': 'application/json' },
          body: JSON.stringify({ phone: cleanPhone, mode: 'lookup' }),
        });
        const data = await safeParseJsonResponse<
          StudentDashboardData & {
            ok?: boolean;
            found?: boolean;
            message?: string;
            error?: string;
          }
        >(resp);
        if (!resp.ok || !data.ok) {
          throw new Error(data.error || 'تعذر التحقق من رقم الهاتف.');
        }
        if (!data.found) {
          setEntryNotice(data.message || 'رقم جديد — اكتب اسمك واختر مسارك وتخصصك للدخول.');
          return;
        }
        if (autoEnter) {
          setActivePhone(cleanPhone);
          setDashboard({
            profile: data.profile,
            rankings: data.rankings,
            bestExams: data.bestExams || [],
            attempts: data.attempts || [],
            leaderboardPreview: data.leaderboardPreview || [],
          });
          setNameInput(data.profile.fullName);
          setTrackIdInput(data.profile.trackId);
          setDeptIdInput(data.profile.departmentId);
          try {
            localStorage.setItem(SAVED_PHONE_STORAGE_KEY, cleanPhone);
          } catch {
            // ignore storage errors
          }
          const rankPart = data.rankings.overallRank
            ? `وترتيبك ${getRankArabicWord(data.rankings.overallRank)} من ${data.rankings.totalOverallParticipants} طالب`
            : 'ابدأ أول امتحان لظهور ترتيبك';
          setReturningBanner(
            `أهلاً بعودتك يا ${data.profile.fullName}! حليت قبل كده ${data.profile.uniqueExamsSolved} امتحان بمتوسط ${data.profile.averagePct}% (${data.profile.levelLabel}) ${rankPart}.`
          );
          showToast('success', `تم استرجاع سجلك بالكامل يا ${data.profile.fullName}`);
        }
      } catch (err) {
        if (!autoEnter) return;
        setEntryError(err instanceof Error ? err.message : 'تعذر التحقق من الرقم.');
      } finally {
        setEntryBusy(false);
      }
    },
    [showToast]
  );

  useEffect(() => {
    void loadCatalog();
  }, [loadCatalog]);

  // Restore saved convenience phone pointer on reload
  useEffect(() => {
    try {
      const saved = localStorage.getItem(SAVED_PHONE_STORAGE_KEY);
      if (saved && saved.trim().length >= 10) {
        setPhoneInput(saved);
        void performProfileLookup(saved, true);
      }
    } catch {
      // ignore
    }
    // eslint-disable-next-line react-hooks/exhaustive-deps
  }, []);

  useEffect(() => {
    if (activeTab === 'leaderboard' || dashboard) {
      void loadLeaderboard();
    }
  }, [activeTab, boardScope, boardTrackFilter, boardDeptFilter, dashboard, loadLeaderboard]);

  const handleEntrySubmit = async (e: React.FormEvent) => {
    e.preventDefault();
    setEntryError(null);
    setEntryNotice(null);

    const cleanPhone = phoneInput.trim();
    const cleanName = nameInput.trim();
    if (!cleanPhone) {
      setEntryError('يرجى إدخال رقم الهاتف.');
      return;
    }
    if (cleanName.length < 2) {
      setEntryError('يرجى إدخال الاسم بالكامل.');
      return;
    }

    setEntryBusy(true);
    try {
      const selectedTrack = tracks.find((t) => t.id === trackIdInput);
      const selectedDept = departments.find((d) => d.id === deptIdInput);
      const resp = await fetch('/api/public-diploma/profile', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: cleanPhone,
          fullName: cleanName,
          trackId: trackIdInput,
          trackName: selectedTrack?.name,
          departmentId: deptIdInput,
          departmentName: selectedDept?.name,
          mode: 'upsert',
        }),
      });
      const data = await safeParseJsonResponse<
        StudentDashboardData & {
          ok?: boolean;
          isReturning?: boolean;
          error?: string;
        }
      >(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر تسجيل البيانات.');
      }

      setActivePhone(cleanPhone);
      setDashboard({
        profile: data.profile,
        rankings: data.rankings,
        bestExams: data.bestExams || [],
        attempts: data.attempts || [],
        leaderboardPreview: data.leaderboardPreview || [],
      });
      try {
        localStorage.setItem(SAVED_PHONE_STORAGE_KEY, cleanPhone);
      } catch {
        // ignore
      }

      if (data.isReturning && data.profile.uniqueExamsSolved > 0) {
        const rankPart = data.rankings.overallRank
          ? `وترتيبك ${getRankArabicWord(data.rankings.overallRank)} من ${data.rankings.totalOverallParticipants} طالب`
          : '';
        setReturningBanner(
          `أهلاً بعودتك يا ${data.profile.fullName}! تم تحميل سجلك المحفوظ: ${data.profile.uniqueExamsSolved} امتحان · متوسط ${data.profile.averagePct}% (${data.profile.levelLabel}) ${rankPart}`
        );
      } else {
        setReturningBanner(null);
      }
      showToast('success', data.isReturning ? 'تم استرجاع بياناتك ودرجاتك بنجاح' : 'تم تسجيلك بنجاح — اختر امتحانك وابدأ الآن');
      void loadCatalog();
    } catch (err) {
      setEntryError(err instanceof Error ? err.message : 'تعذر تسجيل الدخول.');
    } finally {
      setEntryBusy(false);
    }
  };

  const handleSwitchAccount = () => {
    setDashboard(null);
    setActivePhone('');
    setReturningBanner(null);
    setActiveExam(null);
    setGradedResult(null);
    setEntryNotice(null);
    setEntryError(null);
    try {
      localStorage.removeItem(SAVED_PHONE_STORAGE_KEY);
    } catch {
      // ignore
    }
  };

  const startExam = useCallback(
    async (exam: ExamSummary) => {
      setLoadingExam(true);
      setGradedResult(null);
      setReviewFilter('all');
      setConfirmSubmitOpen(false);
      autoSubmittedRef.current = false;
      try {
        const resp = await fetch(`/api/public-diploma/exams/${encodeURIComponent(exam.id)}`);
        const data = await safeParseJsonResponse<{
          ok?: boolean;
          error?: string;
          exam?: ExamSummary;
          questions?: PublicQuestion[];
        }>(resp);
        if (!resp.ok || !data.ok || !data.exam || !Array.isArray(data.questions)) {
          throw new Error(data.error || 'تعذر فتح الامتحان حالياً.');
        }
        setActiveExam(data.exam);
        setActiveQuestions(data.questions);
        setCurrentQIdx(0);
        setChoiceAnswers({});
        setTextAnswers({});
        setRemainingSeconds(Math.max(300, (data.exam.durationMinutes || 30) * 60));
        setElapsedSeconds(0);
        window.scrollTo({ top: 0, behavior: 'smooth' });
      } catch (err) {
        showToast('error', err instanceof Error ? err.message : 'تعذر فتح الامتحان.');
      } finally {
        setLoadingExam(false);
      }
    },
    [showToast]
  );

  // Deep link ?exam=<id> once student is signed in and catalog is ready
  useEffect(() => {
    if (!initialDeepExamId || deepLinkHandled || !dashboard || exams.length === 0) return;
    const found = exams.find((ex) => ex.id === initialDeepExamId);
    if (found) {
      setDeepLinkHandled(true);
      void startExam(found);
    }
  }, [initialDeepExamId, deepLinkHandled, dashboard, exams, startExam]);

  const submitExamToServer = useCallback(async () => {
    if (!activeExam || !activePhone || submittingExam) return;
    setConfirmSubmitOpen(false);
    setSubmittingExam(true);
    if (timerRef.current) {
      window.clearInterval(timerRef.current);
      timerRef.current = null;
    }

    try {
      const answersPayload = activeQuestions.map((q) => {
        if (q.options.length > 0) {
          return {
            questionId: q.id,
            chosenIndex: Object.prototype.hasOwnProperty.call(choiceAnswers, q.id)
              ? choiceAnswers[q.id]
              : null,
          };
        }
        return {
          questionId: q.id,
          textAnswer: textAnswers[q.id] || '',
        };
      });

      const resp = await fetch('/api/public-diploma/submit-attempt', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json' },
        body: JSON.stringify({
          phone: activePhone,
          fullName: dashboard?.profile.fullName,
          trackId: dashboard?.profile.trackId,
          trackName: dashboard?.profile.trackName,
          departmentId: dashboard?.profile.departmentId,
          departmentName: dashboard?.profile.departmentName,
          examId: activeExam.id,
          answers: answersPayload,
          durationUsedSeconds: elapsedSeconds,
        }),
      });
      const data = await safeParseJsonResponse<GradedResult & { ok?: boolean; error?: string }>(resp);
      if (!resp.ok || !data.ok) {
        throw new Error(data.error || 'تعذر تصحيح الامتحان حالياً.');
      }

      setGradedResult(data);
      setDashboard(data.dashboard);
      showToast('success', `تم تصحيح الامتحان! نتيجتك: ${data.attempt.scorePct}% (${data.attempt.levelLabel})`);
      void loadCatalog();
      void loadLeaderboard();
      window.scrollTo({ top: 0, behavior: 'smooth' });
    } catch (err) {
      showToast('error', err instanceof Error ? err.message : 'تعذر إرسال الإجابات.');
    } finally {
      setSubmittingExam(false);
    }
  }, [
    activeExam,
    activePhone,
    activeQuestions,
    choiceAnswers,
    dashboard,
    elapsedSeconds,
    loadCatalog,
    loadLeaderboard,
    showToast,
    submittingExam,
    textAnswers,
  ]);

  // Countdown timer while exam is active
  useEffect(() => {
    if (!activeExam || gradedResult) return;
    timerRef.current = window.setInterval(() => {
      setElapsedSeconds((s) => s + 1);
      setRemainingSeconds((prev) => {
        if (prev <= 1) {
          if (!autoSubmittedRef.current) {
            autoSubmittedRef.current = true;
            void submitExamToServer();
          }
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => {
      if (timerRef.current) {
        window.clearInterval(timerRef.current);
        timerRef.current = null;
      }
    };
  }, [activeExam, gradedResult, submitExamToServer]);

  const bestExamMap = useMemo(() => {
    const map = new Map<string, BestExamSummary>();
    for (const item of dashboard?.bestExams || []) {
      map.set(item.examId, item);
    }
    return map;
  }, [dashboard]);

  const filteredExams = useMemo(() => {
    const q = examSearch.trim().toLowerCase();
    return exams.filter((ex) => {
      if (selectedCourseId !== 'all' && ex.courseId !== selectedCourseId) return false;
      if (q && !ex.title.toLowerCase().includes(q) && !ex.courseName.toLowerCase().includes(q)) {
        return false;
      }
      return true;
    });
  }, [exams, selectedCourseId, examSearch]);

  const answeredCount = useMemo(() => {
    let count = 0;
    for (const q of activeQuestions) {
      if (q.options.length > 0) {
        if (Object.prototype.hasOwnProperty.call(choiceAnswers, q.id)) count += 1;
      } else if ((textAnswers[q.id] || '').trim().length > 0) {
        count += 1;
      }
    }
    return count;
  }, [activeQuestions, choiceAnswers, textAnswers]);

  const courseMasteryList = useMemo(() => {
    if (!dashboard) return [];
    const byCourse = new Map<string, { courseName: string; totalScore: number; count: number; totalExams: number }>();
    for (const c of courses) {
      byCourse.set(c.id, { courseName: c.name, totalScore: 0, count: 0, totalExams: c.examCount });
    }
    for (const b of dashboard.bestExams) {
      const entry = byCourse.get(b.courseId) || {
        courseName: b.courseName,
        totalScore: 0,
        count: 0,
        totalExams: 1,
      };
      entry.totalScore += b.bestScorePct;
      entry.count += 1;
      byCourse.set(b.courseId, entry);
    }
    return Array.from(byCourse.entries()).map(([courseId, val]) => ({
      courseId,
      courseName: val.courseName,
      solvedExams: val.count,
      totalExams: val.totalExams,
      avgPct: val.count > 0 ? Math.round(val.totalScore / val.count) : 0,
    }));
  }, [courses, dashboard]);

  const currentQuestion = activeQuestions[currentQIdx] || null;

  const filteredBreakdown = useMemo(() => {
    if (!gradedResult) return [];
    if (reviewFilter === 'wrong') {
      return gradedResult.breakdown.filter((b) => !b.isCorrect);
    }
    return gradedResult.breakdown;
  }, [gradedResult, reviewFilter]);

  const renderTopLeaderBanner = () => {
    const leader = boardData?.topLeader || stats?.topLeader;
    const totalStudents = boardData?.totalParticipants ?? stats?.totalStudents ?? 0;
    if (!leader) return null;
    return (
      <div className="rounded-2xl border border-[#C89B3C]/50 bg-gradient-to-l from-[#0A192F] via-[#102646] to-[#0A192F] text-white px-4 py-3 shadow-lg flex flex-wrap items-center justify-between gap-3">
        <div className="flex items-center gap-3 min-w-0">
          <div className="w-10 h-10 rounded-xl bg-[#C89B3C]/20 border border-[#D4AF37]/60 flex items-center justify-center shrink-0">
            <Crown className="w-5 h-5 text-[#D4AF37]" />
          </div>
          <div className="min-w-0">
            <p className="text-[11px] font-bold text-[#D4AF37]">الأول على الدفعة حالياً</p>
            <p className="text-sm font-bold truncate">
              {leader.displayName}{' '}
              <span className="text-xs font-medium text-slate-300">
                · {leader.departmentName}
              </span>
            </p>
          </div>
        </div>
        <div className="flex flex-wrap items-center gap-2 text-xs">
          <span className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 font-bold text-[#F5DC8B]">
            حل {leader.uniqueExamsSolved} امتحان
          </span>
          <span className="rounded-lg bg-emerald-500/20 border border-emerald-400/40 px-2.5 py-1 font-bold text-emerald-200">
            متوسط {leader.averagePct}%
          </span>
          <span className="rounded-lg bg-white/10 border border-white/15 px-2.5 py-1 font-semibold text-slate-200">
            المشاركين: {totalStudents} طالب
          </span>
        </div>
      </div>
    );
  };

  return (
    <div dir="rtl" className="min-h-screen bg-slate-50 dark:bg-[#071120] text-slate-900 dark:text-slate-100 font-sans">
      {/* Isolated Royal Navy & Gold Header */}
      <header className="sticky top-0 z-40 border-b border-[#C89B3C]/30 bg-[#0A192F]/95 backdrop-blur text-white">
        <div className="max-w-6xl mx-auto px-4 py-3 flex items-center justify-between gap-3">
          <div className="flex items-center gap-3 min-w-0">
            <img
              src="/icon.svg"
              alt="شعار الأستاذ أحمد"
              className="w-10 h-10 rounded-xl border border-[#C89B3C]/60 bg-[#0D1B30] object-contain p-1 shrink-0"
            />
            <div className="min-w-0">
              <p className="text-sm sm:text-base font-bold text-[#D4AF37] truncate">
                𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
              </p>
              <p className="text-[11px] sm:text-xs text-slate-300 truncate">
                بوابة امتحانات التربوي فقط · الدبلومة العامة
              </p>
            </div>
          </div>

          <div className="flex items-center gap-2 shrink-0">
            {dashboard && !activeExam && (
              <div className="hidden sm:flex items-center gap-2 rounded-xl bg-white/10 border border-white/15 px-3 py-1.5 text-xs">
                <UserCheck className="w-4 h-4 text-[#D4AF37]" />
                <span className="font-bold max-w-[160px] truncate">{dashboard.profile.fullName}</span>
                {dashboard.rankings.overallRank && (
                  <span className="rounded-md bg-[#C89B3C] text-[#0A192F] px-1.5 py-0.5 font-extrabold text-[11px]">
                    الترتيب #{dashboard.rankings.overallRank}
                  </span>
                )}
              </div>
            )}
            <button
              type="button"
              onClick={() => setDarkMode((d) => !d)}
              className="rounded-xl border border-white/20 bg-white/5 hover:bg-white/15 p-2 text-slate-200 transition-colors"
              title="تبديل المظهر الفاتح والداكن"
            >
              {darkMode ? <Sun className="w-4 h-4 text-[#D4AF37]" /> : <Moon className="w-4 h-4" />}
            </button>
            {dashboard && !activeExam && (
              <button
                type="button"
                onClick={handleSwitchAccount}
                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-400/40 bg-amber-500/10 hover:bg-amber-500/20 px-3 py-2 text-xs font-bold text-[#F5DC8B] transition-colors"
              >
                <LogOut className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">طالب آخر</span>
              </button>
            )}
          </div>
        </div>
      </header>

      {/* Toast Notification */}
      {toastMsg && (
        <div className="fixed bottom-5 left-1/2 -translate-x-1/2 z-50 px-4 w-full max-w-md pointer-events-none">
          <div
            className={`rounded-xl px-4 py-3 text-xs sm:text-sm font-bold shadow-2xl border text-center ${
              toastMsg.type === 'success'
                ? 'bg-emerald-950/95 text-emerald-100 border-emerald-500/50'
                : toastMsg.type === 'error'
                ? 'bg-rose-950/95 text-rose-100 border-rose-500/50'
                : 'bg-[#0A192F]/95 text-[#F5DC8B] border-[#C89B3C]/60'
            }`}
          >
            {toastMsg.text}
          </div>
        </div>
      )}

      <main className="max-w-6xl mx-auto px-4 py-6 space-y-6">
        {/* Global Catalog Error */}
        {catalogError && (
          <div className="rounded-2xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 p-4 text-sm text-rose-800 dark:text-rose-200 flex items-center justify-between gap-3">
            <span>{catalogError}</span>
            <button
              type="button"
              onClick={() => void loadCatalog()}
              className="rounded-lg bg-rose-700 text-white px-3 py-1.5 text-xs font-bold shrink-0"
            >
              إعادة المحاولة
            </button>
          </div>
        )}

        {/* ================= SCREEN 1: ENTRY / RETURNING STUDENT CHECK ================= */}
        {!dashboard && !activeExam && (
          <div className="max-w-2xl mx-auto space-y-5">
            {renderTopLeaderBanner()}

            <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] shadow-xl overflow-hidden">
              <div className="bg-gradient-to-l from-[#0A192F] to-[#132C4E] p-6 text-white space-y-2 border-b border-[#C89B3C]/40">
                <div className="inline-flex items-center gap-1.5 rounded-lg bg-[#C89B3C]/20 border border-[#D4AF37]/50 px-3 py-1 text-[11px] font-bold text-[#F5DC8B]">
                  <ShieldCheck className="w-3.5 h-3.5" />
                  <span>مخصصة لامتحانات التربوي فقط · حفظ تلقائي للدرجات والترتيب</span>
                </div>
                <h1 className="text-xl sm:text-2xl font-extrabold leading-snug">
                  سجّل بياناتك أو استرجع درجاتك وترتيبك على الدفعة
                </h1>
                <p className="text-xs sm:text-sm text-slate-300 leading-relaxed">
                  اكتب نفس رقم هاتفك في أي زيارة قادمة لتجد جميع امتحاناتك السابقة، مستواك، وترتيبك بين زملائك محفوظة فوراً.
                </p>
              </div>

              <form onSubmit={handleEntrySubmit} className="p-6 space-y-4">
                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    رقم الهاتف (يُستخدم لحفظ واسترجاع درجاتك وترتيبك — لا يظهر للطلاب الآخرين)
                  </label>
                  <div className="flex flex-col sm:flex-row gap-2">
                    <input
                      type="tel"
                      dir="ltr"
                      value={phoneInput}
                      onChange={(e) => setPhoneInput(e.target.value)}
                      placeholder="01012345678"
                      className="flex-1 rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-sm font-mono text-right focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    />
                    <button
                      type="button"
                      disabled={entryBusy}
                      onClick={() => void performProfileLookup(phoneInput, true)}
                      className="rounded-xl border border-[#C89B3C] bg-amber-50 dark:bg-amber-950/30 hover:bg-amber-100 dark:hover:bg-amber-950/50 text-[#8A661B] dark:text-[#F5DC8B] px-4 py-3 text-xs font-extrabold whitespace-nowrap transition-colors"
                    >
                      استرجاع سجلي السابق
                    </button>
                  </div>
                </div>

                {entryNotice && (
                  <div className="rounded-xl border border-sky-200 dark:border-sky-800 bg-sky-50 dark:bg-sky-950/40 px-3.5 py-2.5 text-xs font-semibold text-sky-800 dark:text-sky-200">
                    {entryNotice}
                  </div>
                )}

                <div className="space-y-1.5">
                  <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                    الاسم بالكامل (يظهر في لوحة الشرف عند تفوقك)
                  </label>
                  <input
                    type="text"
                    value={nameInput}
                    onChange={(e) => setNameInput(e.target.value)}
                    placeholder="مثال: محمد أحمد علي"
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-4 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                  />
                </div>

                <div className="grid grid-cols-1 sm:grid-cols-2 gap-3.5">
                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      المسار الدراسي
                    </label>
                    <select
                      value={trackIdInput}
                      onChange={(e) => setTrackIdInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    >
                      {(tracks.length > 0
                        ? tracks
                        : [
                            { id: 'track_first', name: 'المسار الأول — عام / تأسيس', shortName: 'الأول' },
                            { id: 'track_primary', name: 'المسار الثاني — المرحلة الابتدائية', shortName: 'الثاني' },
                            { id: 'track_prep_sec', name: 'المسار الثالث — المرحلة الإعدادية والثانوية', shortName: 'الثالث' },
                          ]
                      ).map((t) => (
                        <option key={t.id} value={t.id}>
                          {t.name}
                        </option>
                      ))}
                    </select>
                  </div>

                  <div className="space-y-1.5">
                    <label className="block text-xs font-bold text-slate-700 dark:text-slate-200">
                      التخصص / الشعبة
                    </label>
                    <select
                      value={deptIdInput}
                      onChange={(e) => setDeptIdInput(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/70 px-3.5 py-3 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                    >
                      {(departments.length > 0
                        ? departments
                        : [
                            { id: 'arabic', name: 'لغة عربية' },
                            { id: 'social', name: 'دراسات اجتماعية' },
                            { id: 'science', name: 'علوم' },
                            { id: 'math', name: 'رياضيات' },
                            { id: 'english', name: 'لغة إنجليزية' },
                            { id: 'general', name: 'تربوي عام / تخصص آخر' },
                          ]
                      ).map((d) => (
                        <option key={d.id} value={d.id}>
                          {d.name}
                        </option>
                      ))}
                    </select>
                  </div>
                </div>

                {entryError && (
                  <div className="rounded-xl border border-rose-300 dark:border-rose-800 bg-rose-50 dark:bg-rose-950/40 px-3.5 py-2.5 text-xs font-bold text-rose-700 dark:text-rose-200">
                    {entryError}
                  </div>
                )}

                <button
                  type="submit"
                  disabled={entryBusy}
                  className="w-full rounded-2xl bg-[#0A192F] hover:bg-[#102A43] text-[#F5DC8B] font-extrabold py-3.5 text-sm shadow-lg transition-colors flex items-center justify-center gap-2 disabled:opacity-60"
                >
                  {entryBusy ? (
                    <>
                      <RefreshCw className="w-4 h-4 animate-spin" />
                      <span>جاري الدخول وتحميل سجلك...</span>
                    </>
                  ) : (
                    <>
                      <Play className="w-4 h-4" />
                      <span>دخول إلى امتحانات التربوي</span>
                    </>
                  )}
                </button>

                {stats && (
                  <div className="grid grid-cols-3 gap-2 pt-3 border-t border-slate-100 dark:border-slate-800 text-center">
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 py-2.5 px-2">
                      <p className="text-base font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                        {stats.totalExams}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">امتحان متاح</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 py-2.5 px-2">
                      <p className="text-base font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                        {stats.totalQuestions.toLocaleString('ar-EG')}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">سؤال تربوي</p>
                    </div>
                    <div className="rounded-xl bg-slate-50 dark:bg-slate-900/50 py-2.5 px-2">
                      <p className="text-base font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                        {stats.totalStudents}
                      </p>
                      <p className="text-[11px] font-semibold text-slate-500">طالب مشارك</p>
                    </div>
                  </div>
                )}
              </form>
            </div>
          </div>
        )}

        {/* ================= SCREEN 2: ACTIVE EXAM RUNNER ================= */}
        {activeExam && !gradedResult && (
          <div className="space-y-4">
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3 shadow-sm">
              <div className="flex flex-wrap items-center justify-between gap-3">
                <div className="min-w-0">
                  <p className="text-[11px] font-bold text-[#9A721C] dark:text-[#D4AF37]">
                    {activeExam.courseName}
                  </p>
                  <h2 className="text-sm sm:text-base font-extrabold text-slate-900 dark:text-white leading-snug">
                    {activeExam.title}
                  </h2>
                </div>
                <div className="flex items-center gap-2 shrink-0">
                  <div
                    className={`inline-flex items-center gap-1.5 rounded-xl px-3 py-2 text-xs font-extrabold font-mono border ${
                      remainingSeconds <= 120
                        ? 'bg-rose-50 text-rose-700 border-rose-300 dark:bg-rose-950/60 dark:text-rose-200'
                        : 'bg-slate-50 text-slate-800 border-slate-200 dark:bg-slate-900 dark:text-[#F5DC8B] dark:border-slate-700'
                    }`}
                  >
                    <Clock className="w-4 h-4" />
                    <span>{formatDurationMMSS(remainingSeconds)}</span>
                  </div>
                  <button
                    type="button"
                    onClick={() => setActiveExam(null)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-3 py-2 text-xs font-bold hover:bg-slate-100 dark:hover:bg-slate-800"
                  >
                    خروج
                  </button>
                </div>
              </div>

              <div className="space-y-1">
                <div className="flex items-center justify-between text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  <span>
                    سؤال {currentQIdx + 1} من {activeQuestions.length}
                  </span>
                  <span>
                    تم حل {answeredCount} من {activeQuestions.length} (
                    {activeQuestions.length > 0
                      ? Math.round((answeredCount / activeQuestions.length) * 100)
                      : 0}
                    %)
                  </span>
                </div>
                <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                  <div
                    className="h-full bg-gradient-to-l from-[#D4AF37] to-[#0A192F] dark:to-[#C89B3C] transition-all duration-300"
                    style={{
                      width: `${
                        activeQuestions.length > 0
                          ? (answeredCount / activeQuestions.length) * 100
                          : 0
                      }%`,
                    }}
                  />
                </div>
              </div>
            </div>

            {currentQuestion && (
              <div className="rounded-3xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 sm:p-7 shadow-md space-y-5">
                <div className="flex items-start gap-3">
                  <span className="inline-flex items-center justify-center min-w-[38px] h-9 px-2 rounded-xl bg-[#0A192F] text-[#D4AF37] text-sm font-extrabold shrink-0">
                    {currentQIdx + 1}
                  </span>
                  <div className="space-y-1.5 flex-1">
                    <span className="inline-block rounded-md bg-slate-100 dark:bg-slate-800 px-2 py-0.5 text-[11px] font-bold text-slate-600 dark:text-slate-300">
                      {currentQuestion.options.length === 2
                        ? 'صح أو خطأ'
                        : currentQuestion.options.length > 2
                        ? 'اختيار من متعدد'
                        : currentQuestion.questionType === 'fill_blank'
                        ? 'أكمل الفراغ'
                        : 'إجابة قصيرة / مقالي'}
                    </span>
                    <p className="text-base sm:text-lg font-bold leading-relaxed text-slate-900 dark:text-white">
                      {currentQuestion.prompt}
                    </p>
                  </div>
                </div>

                {currentQuestion.options.length > 0 ? (
                  <div className={`grid gap-3 ${currentQuestion.options.length === 2 ? 'grid-cols-1 sm:grid-cols-2' : 'grid-cols-1'}`}>
                    {currentQuestion.options.map((opt, optIdx) => {
                      const selected = choiceAnswers[currentQuestion.id] === optIdx;
                      return (
                        <button
                          key={optIdx}
                          type="button"
                          onClick={() =>
                            setChoiceAnswers((prev) => ({ ...prev, [currentQuestion.id]: optIdx }))
                          }
                          className={`text-right rounded-2xl border-2 px-4 py-3.5 text-sm sm:text-base font-bold transition-all flex items-center gap-3 ${
                            selected
                              ? 'border-[#C89B3C] bg-amber-50 dark:bg-amber-950/35 text-[#0A192F] dark:text-[#F5DC8B] shadow-sm'
                              : 'border-slate-200 dark:border-slate-700 bg-slate-50/70 dark:bg-slate-900/50 hover:border-[#C89B3C]/60'
                          }`}
                        >
                          <span
                            className={`w-7 h-7 rounded-full flex items-center justify-center text-xs font-extrabold border shrink-0 ${
                              selected
                                ? 'bg-[#0A192F] text-[#D4AF37] border-[#C89B3C]'
                                : 'bg-white dark:bg-slate-800 border-slate-300 dark:border-slate-600 text-slate-600 dark:text-slate-300'
                            }`}
                          >
                            {['أ', 'ب', 'ج', 'د', 'هـ'][optIdx] || optIdx + 1}
                          </span>
                          <span className="leading-snug">{opt}</span>
                        </button>
                      );
                    })}
                  </div>
                ) : (
                  <div className="space-y-2">
                    <label className="block text-xs font-bold text-slate-600 dark:text-slate-300">
                      اكتب إجابتك هنا:
                    </label>
                    <textarea
                      rows={3}
                      value={textAnswers[currentQuestion.id] || ''}
                      onChange={(e) =>
                        setTextAnswers((prev) => ({ ...prev, [currentQuestion.id]: e.target.value }))
                      }
                      placeholder="اكتب إجابتك بإيجاز ودقة..."
                      className="w-full rounded-2xl border-2 border-slate-200 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 px-4 py-3 text-sm focus:outline-none focus:border-[#C89B3C]"
                    />
                  </div>
                )}

                <div className="flex flex-wrap items-center justify-between gap-2 pt-3 border-t border-slate-100 dark:border-slate-800">
                  <button
                    type="button"
                    disabled={currentQIdx === 0}
                    onClick={() => setCurrentQIdx((i) => Math.max(0, i - 1))}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold disabled:opacity-40"
                  >
                    السؤال السابق
                  </button>

                  <div className="flex items-center gap-2">
                    {currentQIdx < activeQuestions.length - 1 ? (
                      <button
                        type="button"
                        onClick={() => setCurrentQIdx((i) => Math.min(activeQuestions.length - 1, i + 1))}
                        className="rounded-xl bg-[#0A192F] text-[#F5DC8B] px-5 py-2.5 text-xs font-extrabold"
                      >
                        السؤال التالي
                      </button>
                    ) : null}
                    <button
                      type="button"
                      disabled={submittingExam}
                      onClick={() => setConfirmSubmitOpen(true)}
                      className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-extrabold shadow-sm"
                    >
                      إنهاء وتسليم الامتحان
                    </button>
                  </div>
                </div>
              </div>
            )}

            {/* Question Navigator Window (fast even for 1000+ Q exams) */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-2.5">
              <div className="flex items-center justify-between text-xs font-bold">
                <span>التنقل السريع بين الأسئلة</span>
                <span className="text-slate-500">الأخضر = تم حله · الذهبي = الحالي</span>
              </div>
              <div className="flex flex-wrap gap-1.5 max-h-40 overflow-y-auto py-1">
                {activeQuestions.map((q, idx) => {
                  const isSolved =
                    q.options.length > 0
                      ? Object.prototype.hasOwnProperty.call(choiceAnswers, q.id)
                      : (textAnswers[q.id] || '').trim().length > 0;
                  const isCurr = idx === currentQIdx;
                  return (
                    <button
                      key={q.id}
                      type="button"
                      onClick={() => setCurrentQIdx(idx)}
                      className={`min-w-[34px] h-8 px-1.5 rounded-lg text-[11px] font-bold border transition-colors ${
                        isCurr
                          ? 'bg-[#C89B3C] text-[#0A192F] border-[#C89B3C]'
                          : isSolved
                          ? 'bg-emerald-100 text-emerald-800 border-emerald-300 dark:bg-emerald-950/60 dark:text-emerald-300 dark:border-emerald-800'
                          : 'bg-slate-50 text-slate-600 border-slate-200 dark:bg-slate-900 dark:text-slate-300 dark:border-slate-700'
                      }`}
                    >
                      {idx + 1}
                    </button>
                  );
                })}
              </div>
            </div>

            {/* Confirm Submit Modal */}
            {confirmSubmitOpen && (
              <div className="fixed inset-0 z-50 bg-black/60 backdrop-blur-sm flex items-center justify-center p-4">
                <div className="w-full max-w-md rounded-3xl bg-white dark:bg-[#0D1B30] border border-[#C89B3C]/50 p-6 space-y-4 shadow-2xl">
                  <h3 className="text-lg font-extrabold text-slate-900 dark:text-white">
                    تأكيد تسليم الامتحان
                  </h3>
                  <p className="text-sm text-slate-600 dark:text-slate-300 leading-relaxed">
                    لقد قمت بالإجابة على <span className="font-extrabold text-emerald-700 dark:text-emerald-400">{answeredCount}</span> من أصل{' '}
                    <span className="font-extrabold">{activeQuestions.length}</span> سؤالاً.
                    {answeredCount < activeQuestions.length && (
                      <span className="block mt-1 text-rose-600 dark:text-rose-400 font-bold">
                        متبقٍ {activeQuestions.length - answeredCount} سؤال دون إجابة.
                      </span>
                    )}
                  </p>
                  <div className="flex justify-end gap-2 pt-2">
                    <button
                      type="button"
                      onClick={() => setConfirmSubmitOpen(false)}
                      className="rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2.5 text-xs font-bold"
                    >
                      العودة للمراجعة
                    </button>
                    <button
                      type="button"
                      disabled={submittingExam}
                      onClick={() => void submitExamToServer()}
                      className="rounded-xl bg-emerald-700 hover:bg-emerald-800 text-white px-5 py-2.5 text-xs font-extrabold"
                    >
                      {submittingExam ? 'جاري التصحيح...' : 'تأكيد وحساب النتيجة'}
                    </button>
                  </div>
                </div>
              </div>
            )}
          </div>
        )}

        {/* ================= SCREEN 3: SERVER-GRADED RESULT & REVIEW ================= */}
        {gradedResult && (
          <div className="space-y-5">
            <div className="rounded-3xl border border-[#C89B3C]/50 bg-gradient-to-l from-[#0A192F] via-[#102646] to-[#0A192F] text-white p-6 sm:p-8 shadow-xl space-y-5">
              <div className="flex flex-col sm:flex-row sm:items-center justify-between gap-4">
                <div className="space-y-1.5">
                  <p className="text-xs font-bold text-[#D4AF37]">نتيجة مصححة تلقائياً ومحفوظة في سجلك</p>
                  <h2 className="text-xl sm:text-2xl font-extrabold leading-snug">
                    {gradedResult.attempt.examTitle}
                  </h2>
                  <p className="text-xs text-slate-300">
                    {gradedResult.attempt.passed ? 'مبارك اجتيازك للامتحان بنجاح!' : 'حاول مرة أخرى لمراجعة الأخطاء ورفع مستواك.'}
                  </p>
                </div>
                <div className="rounded-2xl bg-white/10 border border-[#D4AF37]/60 px-6 py-4 text-center shrink-0">
                  <p className="text-3xl sm:text-4xl font-extrabold text-[#F5DC8B]">
                    {gradedResult.attempt.scorePct}%
                  </p>
                  <p className="text-xs font-bold text-slate-200 mt-1">
                    {gradedResult.attempt.levelLabel}
                  </p>
                </div>
              </div>

              {gradedResult.attempt.isRetake && gradedResult.attempt.previousBestScorePct !== null && (
                <div className="rounded-2xl bg-white/10 border border-white/15 px-4 py-3 text-xs sm:text-sm font-bold flex items-center gap-2.5">
                  <TrendingUp className="w-5 h-5 text-[#D4AF37] shrink-0" />
                  <span>
                    أفضل درجة سابقة لك في هذا الامتحان كانت {gradedResult.attempt.previousBestScorePct}% (
                    {gradedResult.attempt.previousBestLevelLabel}).{' '}
                    {gradedResult.attempt.improvedByPct !== null && gradedResult.attempt.improvedByPct > 0
                      ? `ممتاز! تحسنت بمقدار +${gradedResult.attempt.improvedByPct}%!`
                      : gradedResult.attempt.improvedByPct === 0
                      ? 'حافظت على نفس أعلى درجة لك!'
                      : 'تظل أعلى درجة مسجلة لك محفوظة في ترتيبك على الدفعة.'}
                  </span>
                </div>
              )}

              <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-center">
                <div className="rounded-xl bg-white/10 p-3">
                  <p className="text-lg font-extrabold text-emerald-300">{gradedResult.attempt.correctCount}</p>
                  <p className="text-[11px] text-slate-300">إجابة صحيحة</p>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <p className="text-lg font-extrabold text-rose-300">{gradedResult.attempt.wrongCount}</p>
                  <p className="text-[11px] text-slate-300">إجابة خاطئة</p>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <p className="text-lg font-extrabold text-[#F5DC8B]">
                    {gradedResult.dashboard.rankings.overallRank
                      ? `${getRankArabicWord(gradedResult.dashboard.rankings.overallRank)}`
                      : '—'}
                  </p>
                  <p className="text-[11px] text-slate-300">
                    من {gradedResult.dashboard.rankings.totalOverallParticipants} طالب
                  </p>
                </div>
                <div className="rounded-xl bg-white/10 p-3">
                  <p className="text-lg font-extrabold text-sky-300">
                    {formatDurationMMSS(gradedResult.attempt.durationUsedSeconds)}
                  </p>
                  <p className="text-[11px] text-slate-300">الزمن المستغرق</p>
                </div>
              </div>

              <div className="flex flex-wrap gap-2 pt-1">
                <button
                  type="button"
                  onClick={() => {
                    const ex = exams.find((x) => x.id === gradedResult.attempt.examId);
                    if (ex) void startExam(ex);
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2.5 text-xs font-extrabold"
                >
                  <RefreshCw className="w-4 h-4" />
                  <span>إعادة الامتحان</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGradedResult(null);
                    setActiveExam(null);
                    setActiveTab('leaderboard');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-white/15 hover:bg-white/25 text-white px-4 py-2.5 text-xs font-bold"
                >
                  <Trophy className="w-4 h-4 text-[#D4AF37]" />
                  <span>عرض ترتيبي على الدفعة</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    setGradedResult(null);
                    setActiveExam(null);
                    setActiveTab('exams');
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl border border-white/25 text-white px-4 py-2.5 text-xs font-bold"
                >
                  <ArrowRight className="w-4 h-4" />
                  <span>العودة لقائمة الامتحانات</span>
                </button>
              </div>
            </div>

            {/* Detailed Question Breakdown */}
            <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
              <div className="flex flex-wrap items-center justify-between gap-2">
                <h3 className="text-base font-extrabold">مراجعة الإجابات التفصيلية</h3>
                <div className="flex items-center gap-1.5">
                  <button
                    type="button"
                    onClick={() => setReviewFilter('all')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      reviewFilter === 'all'
                        ? 'bg-[#0A192F] text-[#D4AF37]'
                        : 'border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    الكل ({gradedResult.breakdown.length})
                  </button>
                  <button
                    type="button"
                    onClick={() => setReviewFilter('wrong')}
                    className={`rounded-lg px-3 py-1.5 text-xs font-bold ${
                      reviewFilter === 'wrong'
                        ? 'bg-rose-700 text-white'
                        : 'border border-slate-200 dark:border-slate-700'
                    }`}
                  >
                    الخاطئة فقط ({gradedResult.attempt.wrongCount})
                  </button>
                </div>
              </div>

              <div className="space-y-3 max-h-[650px] overflow-y-auto pl-1">
                {filteredBreakdown.map((item, idx) => (
                  <div
                    key={item.questionId}
                    className={`rounded-2xl border p-4 space-y-2 ${
                      item.isCorrect
                        ? 'border-emerald-200 bg-emerald-50/50 dark:border-emerald-900/60 dark:bg-emerald-950/20'
                        : 'border-rose-200 bg-rose-50/50 dark:border-rose-900/60 dark:bg-rose-950/20'
                    }`}
                  >
                    <div className="flex items-start justify-between gap-2">
                      <p className="text-sm font-bold leading-relaxed">
                        {idx + 1}. {item.prompt}
                      </p>
                      {item.isCorrect ? (
                        <CheckCircle2 className="w-5 h-5 text-emerald-600 shrink-0" />
                      ) : (
                        <XCircle className="w-5 h-5 text-rose-600 shrink-0" />
                      )}
                    </div>
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-2 text-xs">
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-3 py-2 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-slate-500">إجابتك: </span>
                        <span className={`font-bold ${item.isCorrect ? 'text-emerald-700 dark:text-emerald-400' : 'text-rose-700 dark:text-rose-400'}`}>
                          {item.chosenAnswer}
                        </span>
                      </div>
                      <div className="rounded-lg bg-white/80 dark:bg-slate-900/60 px-3 py-2 border border-slate-200/70 dark:border-slate-700/70">
                        <span className="text-slate-500">الإجابة الصحيحة: </span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400">
                          {item.correctAnswer}
                        </span>
                      </div>
                    </div>
                    {item.explanation && (
                      <p className="text-xs text-slate-600 dark:text-slate-300 leading-relaxed">
                        {item.explanation}
                      </p>
                    )}
                  </div>
                ))}
              </div>
            </div>
          </div>
        )}

        {/* ================= SCREEN 4: SIGNED-IN EXAMS-ONLY HUB ================= */}
        {dashboard && !activeExam && !gradedResult && (
          <div className="space-y-5">
            {renderTopLeaderBanner()}

            {returningBanner && (
              <div className="rounded-2xl border border-emerald-300 dark:border-emerald-800 bg-emerald-50 dark:bg-emerald-950/35 px-4 py-3 text-xs sm:text-sm font-bold text-emerald-900 dark:text-emerald-200 flex items-center gap-2.5">
                <Sparkles className="w-5 h-5 text-emerald-600 shrink-0" />
                <span>{returningBanner}</span>
              </div>
            )}

            {/* Personal KPI Strip */}
            <div className="grid grid-cols-2 lg:grid-cols-4 gap-3">
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
                <p className="text-[11px] font-bold text-slate-500">ترتيبي على الدفعة</p>
                <p className="text-xl font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                  {dashboard.rankings.overallRank
                    ? getRankArabicWord(dashboard.rankings.overallRank)
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-500">
                  من إجمالي {dashboard.rankings.totalOverallParticipants} طالب
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
                <p className="text-[11px] font-bold text-slate-500">ترتيبي على مساري وتخصصي</p>
                <p className="text-xl font-extrabold text-[#0A192F] dark:text-[#D4AF37]">
                  {dashboard.rankings.cohortRank
                    ? getRankArabicWord(dashboard.rankings.cohortRank)
                    : '—'}
                </p>
                <p className="text-[11px] text-slate-500 truncate">
                  من {dashboard.rankings.totalCohortParticipants} ({dashboard.profile.departmentName})
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
                <p className="text-[11px] font-bold text-slate-500">الامتحانات المحلولة</p>
                <p className="text-xl font-extrabold text-emerald-700 dark:text-emerald-400">
                  {dashboard.profile.uniqueExamsSolved}
                </p>
                <p className="text-[11px] text-slate-500">
                  إجمالي المحاولات: {dashboard.profile.totalAttemptsCount}
                </p>
              </div>
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-1">
                <p className="text-[11px] font-bold text-slate-500">مستواي العام</p>
                <p className="text-xl font-extrabold text-sky-700 dark:text-sky-400">
                  {dashboard.profile.uniqueExamsSolved > 0 ? `${dashboard.profile.averagePct}%` : '—'}
                </p>
                <p className="text-[11px] font-bold text-slate-600 dark:text-slate-300">
                  {dashboard.profile.levelLabel}
                </p>
              </div>
            </div>

            {/* 3 Clean Portal Tabs */}
            <div className="flex flex-wrap items-center gap-2 border-b border-slate-200 dark:border-slate-800 pb-3">
              <button
                type="button"
                onClick={() => setActiveTab('exams')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors ${
                  activeTab === 'exams'
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <BookOpen className="w-4 h-4" />
                <span>الامتحانات المتاحة ({exams.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('history')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors ${
                  activeTab === 'history'
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <History className="w-4 h-4" />
                <span>سجلي ومستوياتي ({dashboard.attempts.length})</span>
              </button>
              <button
                type="button"
                onClick={() => setActiveTab('leaderboard')}
                className={`inline-flex items-center gap-2 rounded-xl px-4 py-2.5 text-xs sm:text-sm font-extrabold transition-colors ${
                  activeTab === 'leaderboard'
                    ? 'bg-[#0A192F] text-[#D4AF37]'
                    : 'bg-white dark:bg-[#0D1B30] border border-slate-200 dark:border-slate-800 text-slate-700 dark:text-slate-200'
                }`}
              >
                <Trophy className="w-4 h-4" />
                <span>ترتيب الدفعة ولوحة الشرف</span>
              </button>
            </div>

            {/* TAB 1: EXAMS LIST — Course Folders Drill-Down */}
            {activeTab === 'exams' && (() => {
              const hasSearch = examSearch.trim().length > 0;
              const showingFolders = selectedCourseId === 'all' && !hasSearch;
              const activeCourse = courses.find((c) => c.id === selectedCourseId) || null;
              const activeCourseQuestionCount = filteredExams.reduce(
                (sum, ex) => sum + (ex.questionCount || 0),
                0
              );

              return (
                <div className="space-y-4">
                  {/* Search Box */}
                  <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
                    <div className="relative">
                      <Search className="w-4 h-4 text-slate-400 absolute right-3.5 top-1/2 -translate-y-1/2 pointer-events-none" />
                      <input
                        type="search"
                        value={examSearch}
                        onChange={(e) => setExamSearch(e.target.value)}
                        placeholder="ابحث باسم الامتحان أو المادة للوصول السريع..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900/60 pr-10 pl-4 py-2.5 text-sm focus:outline-none focus:ring-2 focus:ring-[#C89B3C]"
                      />
                    </div>
                  </div>

                  {loadingCatalog ? (
                    <div className="text-center py-12 text-sm font-bold text-slate-500">
                      جاري تحميل أقسام المواد والامتحانات...
                    </div>
                  ) : showingFolders ? (
                    <div className="space-y-3">
                      <div className="flex flex-wrap items-center justify-between gap-2 px-1">
                        <div>
                          <h2 className="text-base font-extrabold text-slate-900 dark:text-white flex items-center gap-2">
                            <FolderOpen className="w-5 h-5 text-[#C89B3C]" />
                            <span>أقسام المواد ({courses.length} مواد)</span>
                          </h2>
                          <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                            اضغط على أي مادة للدخول إلى جميع الامتحانات الخاصة بها فقط.
                          </p>
                        </div>
                        <span className="text-xs font-bold text-[#8A661B] dark:text-[#D4AF37]">
                          إجمالي الامتحانات: {exams.length} امتحان
                        </span>
                      </div>

                      {courses.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
                          لا توجد مواد متاحة حالياً.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                          {courses.map((c) => {
                            const courseExams = exams.filter((ex) => ex.courseId === c.id);
                            const totalQuestions = courseExams.reduce(
                              (sum, ex) => sum + (ex.questionCount || 0),
                              0
                            );
                            const mastery = courseMasteryList.find((m) => m.courseId === c.id);
                            const solvedExams = mastery?.solvedExams ?? 0;
                            const avgPct = mastery?.avgPct ?? 0;
                            const progressPct =
                              courseExams.length > 0
                                ? Math.round((solvedExams / courseExams.length) * 100)
                                : 0;

                            return (
                              <button
                                key={c.id}
                                type="button"
                                onClick={() => setSelectedCourseId(c.id)}
                                className="group text-right rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4 hover:border-[#C89B3C] hover:shadow-md transition-all cursor-pointer"
                              >
                                <div className="space-y-3 w-full">
                                  <div className="flex items-start justify-between gap-3">
                                    <div className="w-11 h-11 rounded-xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center shrink-0 group-hover:bg-[#C89B3C] group-hover:text-[#0A192F] transition-colors">
                                      <FolderOpen className="w-5 h-5" />
                                    </div>
                                    <span className="rounded-lg bg-amber-50 dark:bg-amber-950/35 border border-[#C89B3C]/40 px-2.5 py-1 text-[11px] font-extrabold text-[#8A661B] dark:text-[#F5DC8B] whitespace-nowrap">
                                      {courseExams.length} امتحان
                                    </span>
                                  </div>

                                  <div className="space-y-1">
                                    <h3 className="text-sm sm:text-base font-extrabold leading-snug text-slate-900 dark:text-white group-hover:text-[#8A661B] dark:group-hover:text-[#D4AF37] transition-colors">
                                      {c.name}
                                    </h3>
                                    <p className="text-xs font-semibold text-slate-500 dark:text-slate-400">
                                      {totalQuestions.toLocaleString('ar-EG')} سؤال تدريبي متاح
                                    </p>
                                  </div>

                                  <div className="space-y-1.5 pt-1">
                                    <div className="flex items-center justify-between text-[11px] font-bold">
                                      <span className="text-slate-500 dark:text-slate-400">
                                        {solvedExams > 0
                                          ? `أتممت ${solvedExams} من ${courseExams.length}`
                                          : 'لم تبدأ بعد'}
                                      </span>
                                      {solvedExams > 0 && (
                                        <span className="text-emerald-700 dark:text-emerald-400">
                                          متوسطك {avgPct}%
                                        </span>
                                      )}
                                    </div>
                                    <div className="w-full h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                      <div
                                        className="h-full bg-gradient-to-l from-[#D4AF37] to-[#0A192F] dark:to-[#C89B3C] transition-all"
                                        style={{ width: `${progressPct}%` }}
                                      />
                                    </div>
                                  </div>
                                </div>

                                <div className="w-full pt-3 border-t border-slate-100 dark:border-slate-800 flex items-center justify-between text-xs font-extrabold text-[#0A192F] dark:text-[#F5DC8B]">
                                  <span>دخول لامتحانات المادة</span>
                                  <ChevronLeft className="w-4 h-4 text-[#C89B3C] group-hover:-translate-x-1 transition-transform" />
                                </div>
                              </button>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  ) : (
                    <div className="space-y-4">
                      {/* Inside Selected Course Header + Back Button */}
                      <div className="rounded-2xl border border-[#C89B3C]/50 bg-[#0A192F] text-white p-4 sm:p-5 flex flex-wrap items-center justify-between gap-3">
                        <div className="space-y-1 min-w-0">
                          <div className="flex flex-wrap items-center gap-2 text-[11px] font-bold text-[#F5DC8B]">
                            <span>{activeCourse ? 'امتحانات المادة' : 'نتائج البحث'}</span>
                            <span>·</span>
                            <span>{filteredExams.length} امتحان</span>
                            {activeCourseQuestionCount > 0 && (
                              <>
                                <span>·</span>
                                <span>{activeCourseQuestionCount.toLocaleString('ar-EG')} سؤال</span>
                              </>
                            )}
                          </div>
                          <h2 className="text-base sm:text-lg font-extrabold leading-snug">
                            {activeCourse
                              ? activeCourse.name
                              : `نتائج البحث عن: «${examSearch.trim()}»`}
                          </h2>
                        </div>
                        <button
                          type="button"
                          onClick={() => {
                            setSelectedCourseId('all');
                            if (hasSearch) setExamSearch('');
                          }}
                          className="inline-flex items-center gap-2 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-extrabold hover:bg-[#D4AF37] transition-colors shrink-0"
                        >
                          <ArrowRight className="w-4 h-4" />
                          <span>العودة إلى قائمة المواد</span>
                        </button>
                      </div>

                      {filteredExams.length === 0 ? (
                        <div className="rounded-2xl border border-dashed border-slate-300 dark:border-slate-700 p-10 text-center text-sm text-slate-500">
                          لا توجد امتحانات مطابقة للبحث حالياً.
                        </div>
                      ) : (
                        <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                          {filteredExams.map((ex) => {
                            const prev = bestExamMap.get(ex.id);
                            return (
                              <div
                                key={ex.id}
                                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-col justify-between gap-4 hover:border-[#C89B3C]/60 transition-colors shadow-sm"
                              >
                                <div className="space-y-2.5">
                                  <div className="flex items-start justify-between gap-2">
                                    <span className="inline-block rounded-lg bg-slate-100 dark:bg-slate-800 px-2.5 py-1 text-[11px] font-bold text-[#8A661B] dark:text-[#D4AF37]">
                                      {ex.courseName}
                                    </span>
                                    {prev && (
                                      <span
                                        className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-extrabold ${getLevelBadgeClass(
                                          prev.bestLevelLabel
                                        )}`}
                                      >
                                        أعلى درجة: {prev.bestScorePct}% ({prev.bestLevelLabel})
                                      </span>
                                    )}
                                  </div>
                                  <h3 className="text-sm sm:text-base font-extrabold leading-snug text-slate-900 dark:text-white">
                                    {ex.title}
                                  </h3>
                                  <div className="flex flex-wrap items-center gap-3 text-xs font-semibold text-slate-500 dark:text-slate-400">
                                    <span>{ex.questionCount} سؤال</span>
                                    <span>·</span>
                                    <span>{ex.durationMinutes} دقيقة</span>
                                    {prev && (
                                      <>
                                        <span>·</span>
                                        <span className="text-emerald-700 dark:text-emerald-400 font-bold">
                                          حللته {prev.attemptsCount} مرة
                                        </span>
                                      </>
                                    )}
                                  </div>
                                </div>

                                <button
                                  type="button"
                                  disabled={loadingExam}
                                  onClick={() => void startExam(ex)}
                                  className={`w-full rounded-xl py-2.5 px-4 text-xs font-extrabold flex items-center justify-center gap-2 transition-colors ${
                                    prev
                                      ? 'border border-[#C89B3C] bg-amber-50/70 dark:bg-amber-950/25 text-[#8A661B] dark:text-[#F5DC8B] hover:bg-amber-100 dark:hover:bg-amber-950/50'
                                      : 'bg-[#0A192F] text-[#F5DC8B] hover:bg-[#102A43]'
                                  }`}
                                >
                                  {prev ? (
                                    <RefreshCw className="w-4 h-4" />
                                  ) : (
                                    <Play className="w-4 h-4" />
                                  )}
                                  <span>
                                    {prev ? 'إعادة الامتحان وتحسين الدرجة' : 'ابدأ الامتحان الآن'}
                                  </span>
                                </button>
                              </div>
                            );
                          })}
                        </div>
                      )}
                    </div>
                  )}
                </div>
              );
            })()}

            {/* TAB 2: MY HISTORY & LEVELS */}
            {activeTab === 'history' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-4">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold flex items-center gap-2">
                      <Award className="w-5 h-5 text-[#C89B3C]" />
                      <span>مستواي في كل مادة</span>
                    </h3>
                    <span className="text-xs font-semibold text-slate-500">
                      {dashboard.profile.trackName} · {dashboard.profile.departmentName}
                    </span>
                  </div>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-3">
                    {courseMasteryList.map((cm) => (
                      <button
                        key={cm.courseId}
                        type="button"
                        onClick={() => {
                          setSelectedCourseId(cm.courseId);
                          setActiveTab('exams');
                        }}
                        className="text-right rounded-xl border border-slate-200 dark:border-slate-700 bg-slate-50/60 dark:bg-slate-900/40 p-3.5 space-y-2 hover:border-[#C89B3C] transition-colors cursor-pointer"
                      >
                        <div className="flex items-center justify-between gap-2 text-xs font-bold">
                          <span className="truncate">{cm.courseName}</span>
                          <span className="text-[#8A661B] dark:text-[#D4AF37] shrink-0">
                            {cm.solvedExams > 0 ? `${cm.avgPct}%` : 'لم يبدأ'}
                          </span>
                        </div>
                        <div className="w-full h-2 rounded-full bg-slate-200 dark:bg-slate-800 overflow-hidden">
                          <div
                            className="h-full bg-gradient-to-l from-[#D4AF37] to-[#0A192F] dark:to-[#C89B3C]"
                            style={{ width: `${cm.avgPct}%` }}
                          />
                        </div>
                        <p className="text-[11px] text-slate-500 flex items-center justify-between">
                          <span>
                            حليت {cm.solvedExams} من {cm.totalExams} امتحان متاح
                          </span>
                          <span className="font-bold text-[#8A661B] dark:text-[#D4AF37]">
                            دخول ←
                          </span>
                        </p>
                      </button>
                    ))}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
                  <h3 className="text-base font-extrabold">سجل جميع المحاولات السابقة</h3>
                  {dashboard.attempts.length === 0 ? (
                    <div className="text-center py-8 text-sm text-slate-500">
                      لم تقم بحل أي امتحان حتى الآن. ابدأ من تبويب «الامتحانات المتاحة».
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-right border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                            <th className="py-2.5 px-2 font-bold">الامتحان</th>
                            <th className="py-2.5 px-2 font-bold">المادة</th>
                            <th className="py-2.5 px-2 font-bold text-center">الدرجة</th>
                            <th className="py-2.5 px-2 font-bold text-center">المستوى</th>
                            <th className="py-2.5 px-2 font-bold">التاريخ</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {dashboard.attempts.map((a) => (
                            <tr key={a.id} className="hover:bg-slate-50 dark:hover:bg-slate-900/40">
                              <td className="py-3 px-2 font-bold text-slate-900 dark:text-white min-w-[200px]">
                                {a.examTitle}
                              </td>
                              <td className="py-3 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {a.courseName}
                              </td>
                              <td className="py-3 px-2 text-center font-extrabold whitespace-nowrap">
                                {a.scorePct}% ({a.correctCount}/{a.totalQuestions})
                              </td>
                              <td className="py-3 px-2 text-center whitespace-nowrap">
                                <span
                                  className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-bold ${getLevelBadgeClass(
                                    a.levelLabel
                                  )}`}
                                >
                                  {a.levelLabel}
                                </span>
                              </td>
                              <td className="py-3 px-2 text-slate-500 whitespace-nowrap">
                                {formatArabicDate(a.submittedAt)}
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}

            {/* TAB 3: COHORT LEADERBOARD */}
            {activeTab === 'leaderboard' && (
              <div className="space-y-5">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div className="flex flex-wrap items-center gap-2">
                      <button
                        type="button"
                        onClick={() => setBoardScope('all')}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                          boardScope === 'all'
                            ? 'bg-[#0A192F] text-[#D4AF37]'
                            : 'border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        الدفعة كلها
                      </button>
                      <button
                        type="button"
                        onClick={() => setBoardScope('cohort')}
                        className={`rounded-xl px-3.5 py-2 text-xs font-bold ${
                          boardScope === 'cohort'
                            ? 'bg-[#0A192F] text-[#D4AF37]'
                            : 'border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        مساري وتخصصي فقط
                      </button>
                      <button
                        type="button"
                        onClick={() => setBoardScope('custom')}
                        className={`inline-flex items-center gap-1 rounded-xl px-3.5 py-2 text-xs font-bold ${
                          boardScope === 'custom'
                            ? 'bg-[#0A192F] text-[#D4AF37]'
                            : 'border border-slate-200 dark:border-slate-700'
                        }`}
                      >
                        <Filter className="w-3.5 h-3.5" />
                        <span>تصفية مخصصة</span>
                      </button>
                    </div>
                    <span className="inline-flex items-center gap-1.5 text-xs font-bold text-slate-600 dark:text-slate-300">
                      <Users className="w-4 h-4 text-[#C89B3C]" />
                      <span>
                        إجمالي المشاركين: {boardData?.totalParticipants ?? 0} طالب
                      </span>
                    </span>
                  </div>

                  {boardScope === 'custom' && (
                    <div className="grid grid-cols-1 sm:grid-cols-2 gap-3 pt-2 border-t border-slate-100 dark:border-slate-800">
                      <select
                        value={boardTrackFilter}
                        onChange={(e) => setBoardTrackFilter(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                      >
                        <option value="all">كل المسارات</option>
                        {tracks.map((t) => (
                          <option key={t.id} value={t.id}>
                            {t.name}
                          </option>
                        ))}
                      </select>
                      <select
                        value={boardDeptFilter}
                        onChange={(e) => setBoardDeptFilter(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-slate-50 dark:bg-slate-900 px-3 py-2 text-xs font-bold"
                      >
                        <option value="all">كل التخصصات</option>
                        {departments.map((d) => (
                          <option key={d.id} value={d.id}>
                            {d.name}
                          </option>
                        ))}
                      </select>
                    </div>
                  )}
                </div>

                {/* Top 3 Podium */}
                {boardData && boardData.leaderboard.length > 0 && (
                  <div className="grid grid-cols-1 md:grid-cols-3 gap-4">
                    {boardData.leaderboard.slice(0, 3).map((entry) => {
                      const medalColor =
                        entry.rank === 1
                          ? 'from-amber-100 to-yellow-50 border-[#C89B3C] dark:from-amber-950/50 dark:to-[#0D1B30]'
                          : entry.rank === 2
                          ? 'from-slate-100 to-white border-slate-400 dark:from-slate-800/70 dark:to-[#0D1B30]'
                          : 'from-orange-100/70 to-white border-orange-400/70 dark:from-orange-950/35 dark:to-[#0D1B30]';
                      return (
                        <div
                          key={`${entry.rank}-${entry.displayName}`}
                          className={`rounded-2xl border-2 bg-gradient-to-b ${medalColor} p-5 text-center space-y-2 shadow-sm`}
                        >
                          <div className="flex justify-center">
                            {entry.rank === 1 ? (
                              <Crown className="w-7 h-7 text-[#C89B3C]" />
                            ) : (
                              <Medal className="w-6 h-6 text-slate-500 dark:text-slate-300" />
                            )}
                          </div>
                          <p className="text-xs font-extrabold text-[#8A661B] dark:text-[#D4AF37]">
                            المركز {getRankArabicWord(entry.rank)} {entry.isMe ? '(أنت)' : ''}
                          </p>
                          <p className="text-base font-extrabold text-slate-900 dark:text-white truncate">
                            {entry.displayName}
                          </p>
                          <p className="text-[11px] font-semibold text-slate-500">
                            {entry.departmentName}
                          </p>
                          <div className="flex justify-center gap-2 pt-1 text-xs font-bold">
                            <span className="rounded-lg bg-white/80 dark:bg-slate-900/70 border border-slate-200 dark:border-slate-700 px-2 py-1">
                              {entry.uniqueExamsSolved} امتحان
                            </span>
                            <span className="rounded-lg bg-emerald-100 text-emerald-800 dark:bg-emerald-950/60 dark:text-emerald-300 px-2 py-1">
                              {entry.averagePct}%
                            </span>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}

                {/* Full Ranked Table (ZERO phone numbers) */}
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3">
                  <div className="flex items-center justify-between gap-2">
                    <h3 className="text-base font-extrabold">جدول الترتيب الكامل</h3>
                    <span className="text-[11px] font-semibold text-slate-500">
                      أرقام الهواتف محمية ولا تظهر لأي طالب
                    </span>
                  </div>
                  {boardLoading ? (
                    <div className="text-center py-8 text-sm text-slate-500">
                      جاري تحديث الترتيب...
                    </div>
                  ) : !boardData || boardData.leaderboard.length === 0 ? (
                    <div className="text-center py-8 text-sm text-slate-500">
                      لا يوجد متنافسون في هذا النطاق بعد — كن أول من يحل امتحاناً ويتصدر!
                    </div>
                  ) : (
                    <div className="overflow-x-auto">
                      <table className="w-full text-xs text-right border-collapse">
                        <thead>
                          <tr className="border-b border-slate-200 dark:border-slate-700 text-slate-500">
                            <th className="py-2.5 px-2 font-bold text-center">الترتيب</th>
                            <th className="py-2.5 px-2 font-bold">اسم الطالب</th>
                            <th className="py-2.5 px-2 font-bold">التخصص / المسار</th>
                            <th className="py-2.5 px-2 font-bold text-center">عدد الامتحانات</th>
                            <th className="py-2.5 px-2 font-bold text-center">النقاط</th>
                            <th className="py-2.5 px-2 font-bold text-center">المتوسط</th>
                          </tr>
                        </thead>
                        <tbody className="divide-y divide-slate-100 dark:divide-slate-800">
                          {boardData.leaderboard.map((row) => (
                            <tr
                              key={`${row.rank}-${row.displayName}-${row.totalPoints}`}
                              className={
                                row.isMe
                                  ? 'bg-amber-50 dark:bg-amber-950/30 font-extrabold'
                                  : 'hover:bg-slate-50 dark:hover:bg-slate-900/40'
                              }
                            >
                              <td className="py-3 px-2 text-center font-extrabold text-[#8A661B] dark:text-[#D4AF37]">
                                #{row.rank}
                              </td>
                              <td className="py-3 px-2 text-slate-900 dark:text-white font-bold whitespace-nowrap">
                                {row.displayName}{' '}
                                {row.isMe && (
                                  <span className="mr-1 rounded-md bg-[#C89B3C] text-[#0A192F] px-1.5 py-0.5 text-[10px] font-extrabold">
                                    أنت هنا
                                  </span>
                                )}
                              </td>
                              <td className="py-3 px-2 text-slate-600 dark:text-slate-300 whitespace-nowrap">
                                {row.departmentName}
                              </td>
                              <td className="py-3 px-2 text-center font-bold">{row.uniqueExamsSolved}</td>
                              <td className="py-3 px-2 text-center font-bold text-sky-700 dark:text-sky-300">
                                {row.totalPoints}
                              </td>
                              <td className="py-3 px-2 text-center whitespace-nowrap">
                                <span
                                  className={`inline-block rounded-lg border px-2 py-0.5 text-[11px] font-bold ${getLevelBadgeClass(
                                    row.levelLabel
                                  )}`}
                                >
                                  {row.averagePct}% · {row.levelLabel}
                                </span>
                              </td>
                            </tr>
                          ))}
                        </tbody>
                      </table>
                    </div>
                  )}
                </div>
              </div>
            )}
          </div>
        )}
      </main>

      <footer className="max-w-6xl mx-auto px-4 py-6 text-center text-xs text-slate-500 dark:text-slate-400">
        بوابة امتحانات التربوي فقط — إشراف الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜
      </footer>
    </div>
  );
};
