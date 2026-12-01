import React, { useEffect, useMemo, useRef, useState } from 'react';
import {
  AlertTriangle,
  Award,
  Bell,
  Bookmark,
  BookOpen,
  Calendar,
  Camera,
  Check,
  CheckCircle2,
  Clock,
  Compass,
  CreditCard,
  Eye,
  FileCheck2,
  Flame,
  Gauge,
  HelpCircle,
  KeyRound,
  Lock,
  Megaphone,
  MessageSquare,
  Pause,
  PenTool,
  Play,
  Printer,
  Radio,
  RotateCcw,
  Search,
  Send,
  Sparkles,
  Target,
  Timer,
  TrendingUp,
  Trophy,
  Upload,
  UserCheck,
  Video,
  Volume2,
  X,
} from 'lucide-react';
import {
  collection,
  doc,
  getDoc,
  getDocs,
  query,
  serverTimestamp,
  setDoc,
  updateDoc,
  where,
  writeBatch,
} from 'firebase/firestore';
import { computeInviteHash, db, getAuthHeader } from '../lib/firebase';
import { clearLocalDraft, loadLocalDraft, saveLocalDraft } from '../lib/offlineSync';
import {
  getBrowserNotificationPermission,
  requestBrowserNotificationPermission,
  sendPlatformBrowserNotification,
} from '../lib/pushNotifications';
import {
  isFeatureEnabledForSection,
  SUBJECTS,
  type AdaptivePracticeSession,
  type Announcement,
  type Exam,
  type ExamAttempt,
  type Group,
  type GroupLeaderboardEntry,
  type HomeworkSubmission,
  type InteractiveActivity,
  type LibraryItem,
  type MakeupRequest,
  type PaymentTransferRequest,
  type PlatformFeatureKey,
  type PlatformSettings,
  type QuestionBreakdownItem,
  type QuestionItem,
  type RemedialAssignment,
  type RewardRedemption,
  type RewardStoreItem,
  type ScheduleSlot,
  type SmartRevisionPlanResult,
  type SmartWhiteboard,
  type Student,
  type StudentAchievementState,
  type StudentCertificate,
  type StudentPortalSnapshot,
  type StudentQuestion,
  type UserLink,
  type VideoLesson,
  type VideoWatchProgress,
} from '../types';
import {
  awardStudentProgress,
  completeRemedialAssignment,
  compressImageFileToDataUrl,
  enrollStudentInSubjectSelfService,
  evaluateLessonUnlockStatus,
  fetchPaymentTransferRequestsForStudent,
  fetchVideoProgressForStudent,
  findMatchingGroup,
  getOrInitStudentAchievements,
  makeId,
  normalizeArabicCompare,
  saveAdaptivePracticeSession,
  saveHomeworkSubmission,
  saveMakeupRequest,
  saveStudentQuestion,
  saveVerifiedCertificate,
  submitPaymentTransferRequest,
  subscribeLiveWhiteboards,
} from '../services/platformService';
import { copyTextSafely, formatUserError, getShareableAppOrigin } from '../lib/clipboard';
import { InteractiveActivitiesHub } from './InteractiveActivitiesHub';
import { TeacherAvatar } from './TeacherBrand';
import { ExcellenceLeaderboardPanel } from './ExcellenceLeaderboardPanel';
import { LiveQuizArena } from './LiveQuizArena';
import { QrCodeSvg } from './QrCodeSvg';
import { ProtectedVideoPlayer } from './VideoStudioView';
import { LiveWhiteboardViewer } from './SmartWhiteboardView';
import type { ShowcaseDataset } from '../services/showcaseData';

type StudentTab =
  | 'dashboard'
  | 'exams_training'
  | 'library_activities'
  | 'videos_whiteboard'
  | 'achievements';

interface StudentParentPortalProps {
  userUid: string;
  userLink: UserLink;
  isTeacherRunner?: boolean;
  initialTab?: StudentTab;
  focusExamId?: string | null;
  teacherFallbackStudent?: Student | null;
  demoShowcaseData?: ShowcaseDataset | null;
  onExitTeacherRunner?: () => void;
  notify: (type: 'success' | 'error' | 'info', text: string) => void;
  onRefreshLink: () => Promise<void>;
}

interface PracticeQuestion extends QuestionItem {
  correctAnswer: string;
  explanation: string;
}

export const StudentParentPortal: React.FC<StudentParentPortalProps> = ({
  userUid,
  userLink,
  isTeacherRunner = false,
  initialTab,
  focusExamId,
  teacherFallbackStudent,
  demoShowcaseData,
  notify,
  onRefreshLink,
}) => {
  const childIds =
    userLink.studentIds && userLink.studentIds.length > 0
      ? userLink.studentIds
      : [userLink.studentId];

  const [selectedStudentId, setSelectedStudentId] = useState(childIds[0]);
  const [studentTab, setStudentTab] = useState<StudentTab>(
    focusExamId ? 'exams_training' : initialTab || 'dashboard'
  );
  const [portal, setPortal] = useState<StudentPortalSnapshot | null>(null);
  const [groups, setGroups] = useState<Group[]>([]);
  const [schedule, setSchedule] = useState<ScheduleSlot[]>([]);
  const [announcements, setAnnouncements] = useState<Announcement[]>([]);
  const [exams, setExams] = useState<Exam[]>([]);
  const [attempts, setAttempts] = useState<ExamAttempt[]>([]);
  const [remedialList, setRemedialList] = useState<RemedialAssignment[]>([]);
  const [practiceHistory, setPracticeHistory] = useState<AdaptivePracticeSession[]>([]);
  const [achievements, setAchievements] = useState<StudentAchievementState | null>(null);
  const [sharedLibrary, setSharedLibrary] = useState<LibraryItem[]>([]);
  const [activities, setActivities] = useState<InteractiveActivity[]>([]);
  const [homeworkList, setHomeworkList] = useState<HomeworkSubmission[]>([]);
  const [groupLeaderboard, setGroupLeaderboard] = useState<GroupLeaderboardEntry[]>([]);
  const [rewardStoreItems, setRewardStoreItems] = useState<RewardStoreItem[]>([]);
  const [rewardRedemptions, setRewardRedemptions] = useState<RewardRedemption[]>([]);
  const [makeupRequests, setMakeupRequests] = useState<MakeupRequest[]>([]);
  const [studentQuestions, setStudentQuestions] = useState<StudentQuestion[]>([]);
  const [hideRankingFromStudents, setHideRankingFromStudents] = useState(false);
  const [platformSubjects, setPlatformSubjects] = useState<string[]>([...SUBJECTS]);
  const [portalPlatformSettings, setPortalPlatformSettings] = useState<PlatformSettings | null>(null);
  const [enrollingSubject, setEnrollingSubject] = useState<string | null>(null);
  const [loading, setLoading] = useState(true);

  // Active Formal Exam Runner
  const [activeExam, setActiveExam] = useState<Exam | null>(null);
  const [activeAttempt, setActiveAttempt] = useState<ExamAttempt | null>(null);
  const [activeQuestions, setActiveQuestions] = useState<QuestionItem[]>([]);
  const [examAnswers, setExamAnswers] = useState<Record<string, string>>({});
  const [secondsLeft, setSecondsLeft] = useState<number>(0);
  const [tabSwitchCount, setTabSwitchCount] = useState<number>(0);
  const lastTabSwitchRef = useRef<number>(0);
  const examAnswersRef = useRef<Record<string, string>>({});
  const tabSwitchCountRef = useRef<number>(0);
  const activeQuestionsRef = useRef<QuestionItem[]>([]);
  const timerArmedRef = useRef<boolean>(false);
  const [submitting, setSubmitting] = useState(false);

  // Review Attempt Modal & AI Mistake Explainer
  const [reviewAttempt, setReviewAttempt] = useState<ExamAttempt | null>(null);
  const [explainLoadingKey, setExplainLoadingKey] = useState<string | null>(null);
  const [explainResults, setExplainResults] = useState<Record<string, string>>({});

  // Handwritten Homework Photo Submission State
  const [hwTitle, setHwTitle] = useState('');
  const [hwSubject, setHwSubject] = useState('');
  const [hwNotes, setHwNotes] = useState('');
  const [hwTextAnswer, setHwTextAnswer] = useState('');
  const [hwImageDataUrl, setHwImageDataUrl] = useState('');
  const [submittingHw, setSubmittingHw] = useState(false);

  // Makeup Session Request State
  const [makeupMissedDate, setMakeupMissedDate] = useState(() => new Date().toISOString().slice(0, 10));
  const [makeupGroupId, setMakeupGroupId] = useState('');
  const [makeupReason, setMakeupReason] = useState('');
  const [submittingMakeup, setSubmittingMakeup] = useState(false);

  // Ask the Teacher Q&A State
  const [askSubject, setAskSubject] = useState('');
  const [askLesson, setAskLesson] = useState('');
  const [askText, setAskText] = useState('');
  const [askImageDataUrl, setAskImageDataUrl] = useState('');
  const [submittingAsk, setSubmittingAsk] = useState(false);

  // Smart Cross-Exam Revision Plan State
  const [revisionSubject, setRevisionSubject] = useState('');
  const [revisionCount, setRevisionCount] = useState(6);
  const [loadingRevisionPlan, setLoadingRevisionPlan] = useState(false);
  const [revisionPlan, setRevisionPlan] = useState<SmartRevisionPlanResult | null>(null);
  const [revisionAnswers, setRevisionAnswers] = useState<Record<number, string>>({});
  const [revisionSubmittedScore, setRevisionSubmittedScore] = useState<number | null>(null);

  // Active Remedial Assignment Runner
  const [activeRemedial, setActiveRemedial] = useState<RemedialAssignment | null>(null);
  const [remedialAnswers, setRemedialAnswers] = useState<Record<string, string>>({});
  const [remedialSubmittedScore, setRemedialSubmittedScore] = useState<number | null>(null);

  // Adaptive Smart Training Runner
  const [adaptiveMode, setAdaptiveMode] = useState<'daily' | 'weakness' | 'lesson'>('daily');
  const [adaptiveSubject, setAdaptiveSubject] = useState('');
  const [adaptiveLesson, setAdaptiveLesson] = useState('');
  const [loadingAdaptive, setLoadingAdaptive] = useState(false);
  const [adaptiveQuestions, setAdaptiveQuestions] = useState<PracticeQuestion[]>([]);
  const [adaptiveIdx, setAdaptiveIdx] = useState(0);
  const [adaptiveSelected, setAdaptiveSelected] = useState('');
  const [adaptiveRevealed, setAdaptiveRevealed] = useState(false);
  const [adaptiveCorrectCount, setAdaptiveCorrectCount] = useState(0);
  const [adaptiveStreak, setAdaptiveStreak] = useState(0);
  const [adaptiveLevel, setAdaptiveLevel] = useState<'easy' | 'medium' | 'hard'>('easy');
  const [adaptiveDone, setAdaptiveDone] = useState<number | null>(null);

  // Library Search, Reader & TTS
  const [libSearch, setLibSearch] = useState('');
  const [libSubjectFilter, setLibSubjectFilter] = useState('');
  const [libSavedOnly, setLibSavedOnly] = useState(false);
  const [readingItem, setReadingItem] = useState<LibraryItem | null>(null);
  const [isSpeakingLibrary, setIsSpeakingLibrary] = useState(false);
  const [speechRate, setSpeechRate] = useState<0.95 | 1.25>(0.95);
  const [showAllActivities, setShowAllActivities] = useState(false);

  // Smart Pomodoro Study Timer
  const [pomodoroMode, setPomodoroMode] = useState<'focus' | 'break'>('focus');
  const [pomodoroSeconds, setPomodoroSeconds] = useState(25 * 60);
  const [pomodoroRunning, setPomodoroRunning] = useState(false);
  const [pomodoroLesson, setPomodoroLesson] = useState('');

  // Printable Certificate
  const [printCert, setPrintCert] = useState<StudentCertificate | null>(null);

  // Parent Link Another Child
  const [linkPhone, setLinkPhone] = useState('');
  const [linkCode, setLinkCode] = useState('');

  // Video Lessons, Smart Whiteboards & Electronic Payment Transfers
  const [videoLessons, setVideoLessons] = useState<VideoLesson[]>([]);
  const [videoProgress, setVideoProgress] = useState<VideoWatchProgress[]>([]);
  const [whiteboards, setWhiteboards] = useState<SmartWhiteboard[]>([]);
  const [activeVideoLesson, setActiveVideoLesson] = useState<VideoLesson | null>(null);
  const [activeWhiteboard, setActiveWhiteboard] = useState<SmartWhiteboard | null>(null);
  const [paymentTransferRequests, setPaymentTransferRequests] = useState<PaymentTransferRequest[]>([]);
  const [transferMethod, setTransferMethod] = useState<'vodafone_cash' | 'instapay' | 'fawry' | 'bank'>('vodafone_cash');
  const [transferAmount, setTransferAmount] = useState<string>('');
  const [transferMonth, setTransferMonth] = useState<string>(() => new Date().toISOString().slice(0, 7));
  const [transferSender, setTransferSender] = useState<string>('');
  const [transferRef, setTransferRef] = useState<string>('');
  const [transferNotes, setTransferNotes] = useState<string>('');
  const [transferReceiptImg, setTransferReceiptImg] = useState<string>('');
  const [submittingTransfer, setSubmittingTransfer] = useState(false);
  const [printTransferReceipt, setPrintTransferReceipt] = useState<PaymentTransferRequest | null>(null);
  const [previewTransferReceiptImg, setPreviewTransferReceiptImg] = useState<string | null>(null);
  const [notifPermission, setNotifPermission] = useState(() => getBrowserNotificationPermission());
  const seenLiveBoardsRef = useRef<Set<string>>(new Set());
  const paymentSectionRef = useRef<HTMLDivElement | null>(null);

  const loadPortalData = async () => {
    if (demoShowcaseData) {
      setLoading(true);
      const fallbackStu =
        demoShowcaseData.students.find((s) => s.id === selectedStudentId) ||
        teacherFallbackStudent ||
        demoShowcaseData.students[0];
      const baseSnap: StudentPortalSnapshot =
        fallbackStu && fallbackStu.id !== demoShowcaseData.demoPortalSnapshot.studentId
          ? {
              ...demoShowcaseData.demoPortalSnapshot,
              studentId: fallbackStu.id,
              fullName: fallbackStu.fullName,
              stage: fallbackStu.stage || 'المرحلة الإعدادية',
              grade: fallbackStu.grade,
              system: fallbackStu.system,
              subjects: fallbackStu.subjects,
              groupIds: fallbackStu.groupIds,
              monthlyFee: fallbackStu.monthlyFee || 250,
            }
          : demoShowcaseData.demoPortalSnapshot;
      setPortal(baseSnap);
      setGroups(demoShowcaseData.groups);
      setSchedule(demoShowcaseData.schedule);
      setAnnouncements(demoShowcaseData.announcements);
      setExams(
        demoShowcaseData.exams.filter((ex) => {
          if (ex.targetGroupIds && ex.targetGroupIds.length > 0) {
            return ex.targetGroupIds.some((gid) => baseSnap.groupIds.includes(gid));
          }
          return ex.grade === baseSnap.grade;
        })
      );
      setAttempts(
        demoShowcaseData.attempts.filter((a) => a.studentId === baseSnap.studentId)
      );
      setRemedialList(demoShowcaseData.remedialAssignments);
      setPracticeHistory([]);
      setSharedLibrary(demoShowcaseData.libraryItems);
      setActivities(demoShowcaseData.activities);
      setHomeworkList([]);
      setAchievements(
        demoShowcaseData.achievementsList.find((a) => a.studentId === baseSnap.studentId) ||
          demoShowcaseData.achievementsList[0] ||
          null
      );
      setGroupLeaderboard(demoShowcaseData.groupLeaderboard);
      setPortalPlatformSettings(demoShowcaseData.settings);
      setHideRankingFromStudents(Boolean(demoShowcaseData.settings.hideRankingFromStudents));
      if (demoShowcaseData.settings.subjects && demoShowcaseData.settings.subjects.length > 0) {
        setPlatformSubjects(demoShowcaseData.settings.subjects);
      }
      setRewardStoreItems(demoShowcaseData.rewardStoreItems);
      setRewardRedemptions([]);
      setMakeupRequests([]);
      setStudentQuestions([]);
      setVideoLessons(
        demoShowcaseData.videoLessons.filter((v) => {
          if (v.groupIds && v.groupIds.length > 0) {
            return v.groupIds.some((gid: string) => baseSnap.groupIds.includes(gid));
          }
          return !v.grade || v.grade === baseSnap.grade || baseSnap.subjects.includes(v.subject);
        })
      );
      setVideoProgress(demoShowcaseData.videoProgress.filter((p) => p.studentId === baseSnap.studentId));
      setWhiteboards(demoShowcaseData.whiteboards);
      setPaymentTransferRequests(
        demoShowcaseData.paymentTransferRequests.filter((t) => t.studentId === baseSnap.studentId)
      );
      if (!transferAmount && baseSnap.monthlyFee) {
        setTransferAmount(String(baseSnap.monthlyFee));
      }
      setLoading(false);
      return;
    }

    setLoading(true);
    try {
      const useUidFilter = userLink.role === 'student' && !isTeacherRunner;
      const [
        portalSnap,
        grpSnap,
        schSnap,
        annSnap,
        exSnap,
        attSnap,
        remSnap,
        pracSnap,
        libSnap,
        actSnap,
        hwSnap,
        achState,
        lbSnap,
        settingsSnap,
        storeSnap,
        rdmSnap,
        mkpSnap,
        sqSnap,
        vidSnap,
        loadedVideoProg,
        loadedTransfers,
      ] = await Promise.all([
        getDoc(doc(db, 'studentPortals', selectedStudentId)),
        getDocs(collection(db, 'groups')),
        getDocs(collection(db, 'scheduleSlots')),
        getDocs(collection(db, 'announcements')),
        getDocs(query(collection(db, 'exams'), where('published', '==', true))),
        useUidFilter
          ? getDocs(query(collection(db, 'examAttempts'), where('studentUid', '==', userUid)))
          : isTeacherRunner
          ? getDocs(query(collection(db, 'examAttempts'), where('studentId', '==', selectedStudentId)))
          : Promise.resolve(null),
        getDocs(query(collection(db, 'remedialAssignments'), where('studentId', '==', selectedStudentId))),
        useUidFilter
          ? getDocs(query(collection(db, 'practiceSessions'), where('studentUid', '==', userUid)))
          : getDocs(query(collection(db, 'practiceSessions'), where('studentId', '==', selectedStudentId))),
        getDocs(query(collection(db, 'libraryItems'), where('sharedWithStudents', '==', true))),
        getDocs(query(collection(db, 'interactiveActivities'), where('published', '==', true))),
        useUidFilter
          ? getDocs(query(collection(db, 'homeworkSubmissions'), where('studentUid', '==', userUid)))
          : getDocs(query(collection(db, 'homeworkSubmissions'), where('studentId', '==', selectedStudentId))),
        getOrInitStudentAchievements(selectedStudentId),
        getDocs(collection(db, 'groupLeaderboard')).catch(() => null),
        getDoc(doc(db, 'settings', 'platform')).catch(() => null),
        getDocs(collection(db, 'rewardStoreItems')).catch(() => null),
        (useUidFilter
          ? getDocs(query(collection(db, 'rewardRedemptions'), where('studentUid', '==', userUid)))
          : getDocs(query(collection(db, 'rewardRedemptions'), where('studentId', '==', selectedStudentId)))
        ).catch(() => null),
        (useUidFilter
          ? getDocs(query(collection(db, 'makeupRequests'), where('studentUid', '==', userUid)))
          : getDocs(query(collection(db, 'makeupRequests'), where('studentId', '==', selectedStudentId)))
        ).catch(() => null),
        (useUidFilter
          ? getDocs(query(collection(db, 'studentQuestions'), where('studentUid', '==', userUid)))
          : getDocs(query(collection(db, 'studentQuestions'), where('studentId', '==', selectedStudentId)))
        ).catch(() => null),
        getDocs(query(collection(db, 'videoLessons'), where('published', '==', true))).catch(() => null),
        fetchVideoProgressForStudent(selectedStudentId).catch(() => []),
        fetchPaymentTransferRequestsForStudent(selectedStudentId).catch(() => []),
      ]);

      const portalData: StudentPortalSnapshot | null = portalSnap.exists()
        ? (portalSnap.data() as StudentPortalSnapshot)
        : teacherFallbackStudent
        ? {
            studentId: teacherFallbackStudent.id,
            fullName: teacherFallbackStudent.fullName,
            stage: teacherFallbackStudent.stage || 'المرحلة الإعدادية',
            grade: teacherFallbackStudent.grade,
            system: teacherFallbackStudent.system,
            subjects: teacherFallbackStudent.subjects,
            groupIds: teacherFallbackStudent.groupIds,
            monthlyFee: teacherFallbackStudent.monthlyFee || 0,
            totalPaid: 0,
            attendanceSummary: [],
            evaluationsSummary: [],
            paymentsSummary: [],
            examResultsSummary: [],
            lessonMastery: [],
            skillMastery: [],
            followUpPlan: teacherFallbackStudent.followUpPlan || '',
            updatedAt: new Date().toISOString(),
          }
        : null;
      setPortal(portalData);
      const loadedGroups = grpSnap.docs.map((d) => d.data() as Group);
      if (portalData) {
        if (!adaptiveSubject) setAdaptiveSubject(portalData.subjects[0] || 'اللغة العربية');
        if (!hwSubject) setHwSubject(portalData.subjects[0] || 'اللغة العربية');
        if (!askSubject) setAskSubject(portalData.subjects[0] || 'اللغة العربية');
        if (!revisionSubject) setRevisionSubject(portalData.subjects[0] || 'اللغة العربية');
        if (!makeupGroupId) {
          const candidateGroup = loadedGroups.find(
            (g) => g.status === 'active' && !portalData.groupIds.includes(g.id) && g.grade === portalData.grade
          ) || loadedGroups.find((g) => g.status === 'active');
          if (candidateGroup) setMakeupGroupId(candidateGroup.id);
        }
        if (!pomodoroLesson && portalData.lessonMastery && portalData.lessonMastery.length > 0) {
          setPomodoroLesson(portalData.lessonMastery[0].name);
        }
      }
      setGroups(loadedGroups);
      setSchedule(schSnap.docs.map((d) => d.data() as ScheduleSlot));

      const allAnn = annSnap.docs.map((d) => d.data() as Announcement);
      setAnnouncements(
        allAnn.filter((a) => {
          if (a.targetType === 'all') return true;
          if (a.targetType === 'parents' && userLink.role === 'parent') return true;
          if (a.targetType === 'student' && a.targetValue === selectedStudentId) return true;
          if (a.targetType === 'grade' && portalData && a.targetValue === portalData.grade) return true;
          if (a.targetType === 'group' && portalData?.groupIds.includes(a.targetValue || ''))
            return true;
          return false;
        })
      );

      const allPublished = exSnap.docs.map((d) => d.data() as Exam);
      setExams(
        allPublished.filter((ex) => {
          if (!portalData) return false;
          if (ex.targetStudentIds && ex.targetStudentIds.length > 0) {
            return ex.targetStudentIds.includes(selectedStudentId);
          }
          if (ex.targetGroupIds && ex.targetGroupIds.length > 0) {
            return ex.targetGroupIds.some((gid) => portalData.groupIds.includes(gid));
          }
          return ex.grade === portalData.grade;
        })
      );

      if (attSnap) {
        setAttempts(attSnap.docs.map((d) => d.data() as ExamAttempt));
      }

      setRemedialList(
        remSnap.docs
          .map((d) => d.data() as RemedialAssignment)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      setPracticeHistory(
        pracSnap.docs
          .map((d) => d.data() as AdaptivePracticeSession)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );

      const allSharedLib = libSnap.docs.map((d) => d.data() as LibraryItem);
      setSharedLibrary(
        allSharedLib.filter((item) => {
          if (!portalData) return false;
          if (item.targetGroupIds && item.targetGroupIds.length > 0) {
            return item.targetGroupIds.some((gid) => portalData.groupIds.includes(gid));
          }
          return item.grade === portalData.grade || portalData.subjects.includes(item.subject);
        })
      );

      setActivities(actSnap.docs.map((d) => d.data() as InteractiveActivity));
      setHomeworkList(
        hwSnap.docs
          .map((d) => d.data() as HomeworkSubmission)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
      );
      setAchievements(achState);
      if (lbSnap) {
        setGroupLeaderboard(lbSnap.docs.map((d) => d.data() as GroupLeaderboardEntry));
      }
      if (settingsSnap && settingsSnap.exists()) {
        const sData = settingsSnap.data() as PlatformSettings;
        setPortalPlatformSettings(sData);
        setHideRankingFromStudents(Boolean(sData.hideRankingFromStudents));
        if (Array.isArray(sData.subjects) && sData.subjects.length > 0) {
          setPlatformSubjects(sData.subjects);
        }
      }
      if (storeSnap) {
        setRewardStoreItems(
          storeSnap.docs
            .map((d) => d.data() as RewardStoreItem)
            .filter((it) => it.active)
        );
      }
      if (rdmSnap) {
        setRewardRedemptions(
          rdmSnap.docs
            .map((d) => d.data() as RewardRedemption)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }
      if (mkpSnap) {
        setMakeupRequests(
          mkpSnap.docs
            .map((d) => d.data() as MakeupRequest)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }
      if (sqSnap) {
        setStudentQuestions(
          sqSnap.docs
            .map((d) => d.data() as StudentQuestion)
            .sort((a, b) => b.createdAt.localeCompare(a.createdAt))
        );
      }
      if (vidSnap) {
        const allVids = vidSnap.docs
          .map((d) => d.data() as VideoLesson)
          .sort((a, b) => b.createdAt.localeCompare(a.createdAt));
        setVideoLessons(
          allVids.filter((v) => {
            if (!portalData || v.departmentId) return false;
            if (v.groupIds && v.groupIds.length > 0) {
              return v.groupIds.some((gid: string) => portalData.groupIds.includes(gid));
            }
            return v.grade === portalData.grade || portalData.subjects.includes(v.subject);
          })
        );
      }
      setVideoProgress(loadedVideoProg);
      setPaymentTransferRequests(loadedTransfers);
      if (portalData && !transferAmount && portalData.monthlyFee) {
        setTransferAmount(String(portalData.monthlyFee));
      }
    } catch (err) {
      console.error('Portal load error:', err);
      notify('error', 'تعذر تحميل بيانات البوابة.');
    } finally {
      setLoading(false);
    }
  };

  useEffect(() => {
    const targetId = userLink.studentIds?.[0] || userLink.studentId;
    if (targetId && targetId !== selectedStudentId) {
      setActiveExam(null);
      setActiveAttempt(null);
      setActiveQuestions([]);
      setExamAnswers({});
      setReviewAttempt(null);
      setActiveRemedial(null);
      setRemedialAnswers({});
      setRemedialSubmittedScore(null);
      setAdaptiveQuestions([]);
      setAdaptiveDone(null);
      setRevisionPlan(null);
      setRevisionSubmittedScore(null);
      setSelectedStudentId(targetId);
    }
  }, [userLink.studentId, userLink.studentIds]);

  useEffect(() => {
    if (focusExamId) {
      setStudentTab('exams_training');
    } else if (initialTab) {
      setStudentTab(initialTab);
    }
  }, [initialTab, focusExamId]);

  useEffect(() => {
    void loadPortalData();
  }, [selectedStudentId, demoShowcaseData]);

  // Real-time subscription to shared/live smart whiteboards + browser push alerts
  useEffect(() => {
    if (demoShowcaseData || !portal) return;
    const unsub = subscribeLiveWhiteboards((allBoards) => {
      const relevant = allBoards.filter((b) => {
        if (b.departmentId) return false;
        if (b.groupIds && b.groupIds.length > 0) {
          return b.groupIds.some((gid: string) => portal.groupIds.includes(gid));
        }
        return !b.grade || b.grade === portal.grade || portal.subjects.includes(b.subject);
      });
      setWhiteboards(relevant);
      if (portalPlatformSettings?.notificationsEnabled !== false) {
        for (const wb of relevant) {
          if (wb.isLive && !seenLiveBoardsRef.current.has(wb.id)) {
            seenLiveBoardsRef.current.add(wb.id);
            void sendPlatformBrowserNotification({
              title: 'بث مباشر الآن على السبورة الذكية',
              body: `${wb.title} — ${wb.subject}`,
              tag: `live_wb_${wb.id}`,
            });
          }
        }
      }
    });
    return () => unsub();
  }, [demoShowcaseData, portal?.studentId, portalPlatformSettings?.notificationsEnabled]);

  useEffect(() => {
    if (!portal || !portalPlatformSettings) return;
    const isAllowed = (feat: PlatformFeatureKey): boolean => {
      if (!isFeatureEnabledForSection(portalPlatformSettings, `stage:${portal.stage}`, feat)) {
        return false;
      }
      const matchingDivs = (portalPlatformSettings.customDivisions || []).filter(
        (d) =>
          d.active !== false &&
          !d.archived &&
          (!d.stageFilter || d.stageFilter === portal.stage) &&
          (!d.gradeFilter || d.gradeFilter === portal.grade) &&
          (!d.subjectFilter || portal.subjects.includes(d.subjectFilter))
      );
      return matchingDivs.every((d) =>
        isFeatureEnabledForSection(portalPlatformSettings, `div:${d.id}`, feat)
      );
    };
    if (studentTab === 'exams_training' && !isAllowed('exams')) setStudentTab('dashboard');
    if (studentTab === 'library_activities' && !isAllowed('library')) setStudentTab('dashboard');
    if (
      studentTab === 'videos_whiteboard' &&
      !isAllowed('video_lessons') &&
      !isAllowed('whiteboard')
    ) {
      setStudentTab('dashboard');
    }
    if (studentTab === 'achievements' && !isAllowed('rewards') && !isAllowed('competitions')) {
      setStudentTab('dashboard');
    }
  }, [portal, portalPlatformSettings, studentTab]);

  useEffect(() => {
    examAnswersRef.current = examAnswers;
  }, [examAnswers]);

  useEffect(() => {
    tabSwitchCountRef.current = tabSwitchCount;
  }, [tabSwitchCount]);

  useEffect(() => {
    activeQuestionsRef.current = activeQuestions;
  }, [activeQuestions]);

  // Countdown Timer (1s tick)
  useEffect(() => {
    if (!activeExam || !activeAttempt) {
      timerArmedRef.current = false;
      return;
    }
    const timer = window.setInterval(() => {
      setSecondsLeft((prev) => {
        if (prev <= 1) {
          window.clearInterval(timer);
          return 0;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(timer);
  }, [activeExam?.id, activeAttempt?.id]);

  // Auto-Submit Exam Immediately When Countdown Hits Zero
  useEffect(() => {
    if (!activeExam || !activeAttempt || submitting) return;
    if (secondsLeft > 0) {
      timerArmedRef.current = true;
      return;
    }
    if (secondsLeft === 0 && timerArmedRef.current) {
      timerArmedRef.current = false;
      void handleSubmitExam(true);
    }
  }, [secondsLeft, activeExam?.id, activeAttempt?.id, submitting]);

  // Anti-Cheat Tab Switch / Window Blur Monitor
  useEffect(() => {
    if (!activeExam || !activeExam.antiCheat) return;
    const recordSwitch = () => {
      const now = Date.now();
      if (now - lastTabSwitchRef.current < 1500) return;
      lastTabSwitchRef.current = now;
      setTabSwitchCount((c) => c + 1);
      notify('error', 'تنبيه وضع المراقبة: يُرجى عدم مغادرة صفحة الامتحان أثناء الحل.');
    };
    const onVisChange = () => {
      if (document.hidden) recordSwitch();
    };
    document.addEventListener('visibilitychange', onVisChange);
    window.addEventListener('blur', recordSwitch);
    return () => {
      document.removeEventListener('visibilitychange', onVisChange);
      window.removeEventListener('blur', recordSwitch);
    };
  }, [activeExam?.id, activeExam?.antiCheat]);

  // Pomodoro Timer Countdown
  useEffect(() => {
    if (!pomodoroRunning) return;
    const t = window.setInterval(() => {
      setPomodoroSeconds((prev) => {
        if (prev <= 1) {
          setPomodoroRunning(false);
          const nextMode = pomodoroMode === 'focus' ? 'break' : 'focus';
          setPomodoroMode(nextMode);
          notify(
            'success',
            pomodoroMode === 'focus'
              ? 'أتممت جلسة مذاكرة 25 دقيقة! خذ استراحة 5 دقائق الآن.'
              : 'انتهت الاستراحة، هيا نبدأ جلسة مذاكرة جديدة!'
          );
          return nextMode === 'focus' ? 25 * 60 : 5 * 60;
        }
        return prev - 1;
      });
    }, 1000);
    return () => window.clearInterval(t);
  }, [pomodoroRunning, pomodoroMode]);

  // Stop speechSynthesis on unmount
  useEffect(() => {
    return () => {
      if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
        window.speechSynthesis.cancel();
      }
    };
  }, []);

  const prepareExamQuestionsOrder = (exam: Exam): QuestionItem[] => {
    const list = [...exam.questions];
    if (exam.shuffleQuestions) {
      for (let i = list.length - 1; i > 0; i--) {
        const j = Math.floor(Math.random() * (i + 1));
        [list[i], list[j]] = [list[j], list[i]];
      }
    }
    return list;
  };

  const handleStartExam = async (exam: Exam) => {
    if (!portal) return;
    const now = Date.now();
    if (exam.startAt && now < new Date(exam.startAt).getTime()) {
      notify('error', 'لم يحن موعد بداية هذا الامتحان بعد.');
      return;
    }
    if (exam.endAt && now > new Date(exam.endAt).getTime()) {
      notify('error', 'انتهت المهلة المحددة لأداء هذا الامتحان.');
      return;
    }

    const prevAttempts = attempts.filter((a) => a.examId === exam.id);
    const maxAtt = exam.maxAttempts || 1;
    const inProgress = prevAttempts.find((a) => a.status === 'in_progress');

    const safeDurationMins = Math.max(1, Number(exam.durationMinutes) || 30);

    if (inProgress) {
      const rawStarted = inProgress.serverStartedMs as unknown;
      const startedMs =
        typeof rawStarted === 'number'
          ? rawStarted
          : rawStarted && typeof (rawStarted as { toMillis?: () => number }).toMillis === 'function'
          ? (rawStarted as { toMillis: () => number }).toMillis()
          : new Date(inProgress.startedAt).getTime();
      const elapsedSec = Math.max(0, Math.floor((now - (Number.isFinite(startedMs) ? startedMs : now)) / 1000));
      const remaining = Math.max(10, safeDurationMins * 60 - elapsedSec);
      setActiveExam(exam);
      setActiveQuestions(prepareExamQuestionsOrder(exam));
      setActiveAttempt(inProgress);
      setExamAnswers(loadLocalDraft(`exam_${inProgress.id}`) || inProgress.answers || {});
      setTabSwitchCount(inProgress.tabSwitchCount || 0);
      setSecondsLeft(remaining);
      timerArmedRef.current = remaining > 0;
      return;
    }

    if (prevAttempts.length >= maxAtt) {
      notify('error', `لقد استنفدت الحد الأقصى للمحاولات (${maxAtt}) لهذا الامتحان.`);
      return;
    }

    const attemptNumber = prevAttempts.length + 1;
    const attemptId = `${exam.id}_${selectedStudentId}_${attemptNumber}`;
    const newAttempt: ExamAttempt = {
      id: attemptId,
      examId: exam.id,
      examTitle: exam.title,
      studentId: selectedStudentId,
      studentName: portal.fullName,
      studentUid: userUid,
      attemptNumber,
      status: 'in_progress',
      answers: {},
      maxScore: exam.totalMarks,
      startedAt: new Date(now).toISOString(),
      serverStartedMs: now,
    };

    if (demoShowcaseData) {
      setActiveExam(exam);
      setActiveQuestions(prepareExamQuestionsOrder(exam));
      setActiveAttempt(newAttempt);
      setExamAnswers({});
      setTabSwitchCount(0);
      setSecondsLeft(safeDurationMins * 60);
      timerArmedRef.current = true;
      return;
    }

    try {
      await setDoc(doc(db, 'examAttempts', attemptId), {
        ...newAttempt,
        serverStartedMs: serverTimestamp(),
      });
      setActiveExam(exam);
      setActiveQuestions(prepareExamQuestionsOrder(exam));
      setActiveAttempt({ ...newAttempt, serverStartedMs: now });
      setExamAnswers({});
      setTabSwitchCount(0);
      setSecondsLeft(safeDurationMins * 60);
      timerArmedRef.current = true;
    } catch {
      notify('error', 'تعذر بدء الامتحان. تأكد من صلاحية المحاولات.');
    }
  };

  const handleAnswerChange = (qId: string, value: string) => {
    const next = { ...examAnswers, [qId]: value };
    setExamAnswers(next);
    if (activeAttempt && !demoShowcaseData) {
      saveLocalDraft(`exam_${activeAttempt.id}`, next);
    }
  };

  const handleSubmitExam = async (autoSubmitted = false) => {
    if (!activeExam || !activeAttempt || submitting) return;
    const latestAnswers = examAnswersRef.current;
    const latestTabSwitchCount = tabSwitchCountRef.current;
    if (demoShowcaseData) {
      const answerMap = demoShowcaseData.demoExamCorrectAnswers[activeExam.id] || {};
      let objectiveScore = 0;
      const breakdown: QuestionBreakdownItem[] = activeExam.questions.map((q) => {
        const correct = answerMap[q.id] || '';
        const stuAns = latestAnswers[q.id] || '';
        const isCorrect = Boolean(
          stuAns && correct && normalizeArabicCompare(stuAns) === normalizeArabicCompare(correct)
        );
        const earned = isCorrect ? q.points : 0;
        objectiveScore += earned;
        return {
          questionId: q.id,
          prompt: q.prompt,
          type: q.type,
          skill: q.skill,
          lesson: q.lesson,
          difficulty: q.difficulty,
          isObjective: true,
          isCorrect,
          earnedPoints: earned,
          maxPoints: q.points,
          studentAnswer: stuAns,
          correctAnswer: correct,
        };
      });
      const completedAttempt: ExamAttempt = {
        ...activeAttempt,
        status: 'graded',
        answers: latestAnswers,
        objectiveScore,
        totalScore: objectiveScore,
        questionBreakdown: breakdown,
        submittedAt: new Date().toISOString(),
        ...(activeExam.antiCheat ? { tabSwitchCount: latestTabSwitchCount } : {}),
      };
      setAttempts((prev) => [completedAttempt, ...prev]);
      notify(
        'success',
        autoSubmitted
          ? `انتهى الوقت! الدرجة ${objectiveScore} من ${activeExam.totalMarks} (عرض تجريبي).`
          : `تجربة عرض: الدرجة ${objectiveScore} من ${activeExam.totalMarks} (لم يتم الحفظ في قاعدة البيانات الحقيقية).`
      );
      setActiveExam(null);
      setActiveAttempt(null);
      setActiveQuestions([]);
      setTabSwitchCount(0);
      return;
    }

    setSubmitting(true);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/exams/grade-submission', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          examId: activeExam.id,
          attemptId: activeAttempt.id,
          studentId: selectedStudentId,
          sealedKey: activeExam.sealedKey || '',
          answers: latestAnswers,
          serverStartedMs: activeAttempt.serverStartedMs || Date.now(),
          durationMinutes: activeExam.durationMinutes,
          endAt: activeExam.endAt,
          showAnswersToStudents: Boolean(activeExam.showAnswersToStudents),
        }),
      });
      const result = (await resp.json()) as {
        objectiveScore: number;
        hasEssayQuestions: boolean;
        submittedAt: string;
        gradingReceipt: string;
        breakdown?: QuestionBreakdownItem[];
        error?: string;
      };

      if (!resp.ok) {
        notify('error', result.error || 'تعذر تسليم الامتحان.');
        setSubmitting(false);
        return;
      }

      await updateDoc(doc(db, 'examAttempts', activeAttempt.id), {
        answers: latestAnswers,
        status: 'submitted',
        submittedAt: result.submittedAt,
        objectiveScore: result.objectiveScore,
        totalScore: result.objectiveScore,
        gradingReceipt: result.gradingReceipt,
        ...(activeExam.antiCheat ? { tabSwitchCount: latestTabSwitchCount } : {}),
        ...(result.breakdown ? { questionBreakdown: result.breakdown } : {}),
      });

      await awardStudentProgress(selectedStudentId, {
        pointsDelta: 15,
        completedSessionIncrement: 1,
      });

      clearLocalDraft(`exam_${activeAttempt.id}`);
      notify(
        'success',
        autoSubmitted
          ? 'انتهى الوقت وتم تسليم إجاباتك تلقائياً!'
          : activeExam.showResultsAfterSubmit
          ? `تم التسليم! الدرجة الموضوعية: ${result.objectiveScore} من ${activeExam.totalMarks}`
          : 'تم تسليم الامتحان بنجاح وسيتم إعلان النتيجة بعد المراجعة.'
      );
      setActiveExam(null);
      setActiveAttempt(null);
      setActiveQuestions([]);
      setTabSwitchCount(0);
      await loadPortalData();
    } catch {
      notify('error', 'فشل الاتصال بالخادم لتسليم الامتحان.');
    } finally {
      setSubmitting(false);
    }
  };

  const handleExplainMistake = async (qb: QuestionBreakdownItem, key: string) => {
    if (!qb.prompt) return;
    setExplainLoadingKey(key);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/student-explain-mistake', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          prompt: qb.prompt,
          studentAnswer: qb.studentAnswer || '',
          correctAnswer: qb.correctAnswer || '',
          explanation: qb.explanation || '',
          subject: portal?.subjects[0] || '',
          grade: portal?.grade || '',
        }),
      });
      const data = (await resp.json()) as { explanationText?: string; error?: string };
      if (!resp.ok || !data.explanationText) {
        notify('error', data.error || 'تعذر الحصول على الشرح الآن.');
        return;
      }
      setExplainResults((prev) => ({ ...prev, [key]: data.explanationText! }));
    } catch {
      notify('error', 'تعذر الاتصال بمساعد جوجل.');
    } finally {
      setExplainLoadingKey(null);
    }
  };

  const handleToggleLibrarySpeech = (text: string, overrideRate?: 0.95 | 1.25) => {
    if (typeof window === 'undefined' || !('speechSynthesis' in window)) {
      notify('info', 'المتصفح الحالي لا يدعم القراءة الصوتية.');
      return;
    }
    if (isSpeakingLibrary && !overrideRate) {
      window.speechSynthesis.cancel();
      setIsSpeakingLibrary(false);
      return;
    }
    window.speechSynthesis.cancel();
    const utterance = new SpeechSynthesisUtterance(text.slice(0, 3500));
    utterance.lang = 'ar-EG';
    utterance.rate = overrideRate ?? speechRate;
    const arVoice = window.speechSynthesis.getVoices().find((v) => v.lang.startsWith('ar'));
    if (arVoice) utterance.voice = arVoice;
    utterance.onend = () => setIsSpeakingLibrary(false);
    utterance.onerror = () => setIsSpeakingLibrary(false);
    setIsSpeakingLibrary(true);
    window.speechSynthesis.speak(utterance);
  };

  const handleHomeworkPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1200;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setHwImageDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitHomework = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal || !hwTitle.trim()) return;
    if (demoShowcaseData) {
      notify('info', 'وضع الاطلاع التجريبي — لا يمكن رفع ملفات أو حفظ بيانات جديدة.');
      return;
    }
    if (!hwImageDataUrl && !hwTextAnswer.trim()) {
      notify('error', 'يرجى تصوير/رفع ورقة الواجب أو كتابة الإجابة النصية.');
      return;
    }
    setSubmittingHw(true);
    try {
      await saveHomeworkSubmission({
        id: makeId('hw'),
        studentId: selectedStudentId,
        studentName: portal.fullName,
        studentUid: userUid,
        grade: portal.grade,
        subject: hwSubject || portal.subjects[0] || 'اللغة العربية',
        title: hwTitle.trim(),
        notes: hwNotes.trim(),
        imageDataUrl: hwImageDataUrl || '',
        textAnswer: hwTextAnswer.trim(),
        status: 'submitted',
        createdAt: new Date().toISOString(),
      });
      setHwTitle('');
      setHwNotes('');
      setHwTextAnswer('');
      setHwImageDataUrl('');
      notify('success', 'تم إرسال واجبك بنجاح للأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 للمراجعة.');
      await loadPortalData();
    } catch {
      notify('error', 'تعذر رفع الواجب. تأكد من الاتصال بالإنترنت.');
    } finally {
      setSubmittingHw(false);
    }
  };

  const handleSubmitMakeupRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal || !makeupGroupId || !makeupMissedDate) return;
    if (demoShowcaseData) {
      notify('info', 'وضع الاطلاع التجريبي — عرض فقط دون حفظ.');
      return;
    }
    const targetGrp = groups.find((g) => g.id === makeupGroupId);
    if (!targetGrp) {
      notify('error', 'يرجى اختيار المجموعة البديلة.');
      return;
    }
    const targetSlots = schedule
      .filter((s) => s.groupId === targetGrp.id)
      .map((s) => `${s.dayOfWeek} (${s.startTime})`)
      .join(' · ');

    setSubmittingMakeup(true);
    try {
      const payload: MakeupRequest = {
        id: makeId('mkp'),
        studentId: selectedStudentId,
        studentName: portal.fullName,
        studentUid: userUid,
        grade: portal.grade,
        subject: targetGrp.subject || portal.subjects[0] || 'اللغة العربية',
        missedDate: makeupMissedDate,
        targetGroupId: targetGrp.id,
        targetGroupName: targetGrp.name,
        targetSlotSummary: targetSlots || targetGrp.scheduleSummary || '',
        reason: makeupReason.trim(),
        status: 'pending',
        createdAt: new Date().toISOString(),
      };
      await saveMakeupRequest(payload);
      setMakeupReason('');
      notify('success', 'تم إرسال طلب الحصة التعويضية للأستاذ بنجاح!');
      await loadPortalData();
    } catch {
      notify('error', 'تعذر إرسال طلب الحصة التعويضية.');
    } finally {
      setSubmittingMakeup(false);
    }
  };

  const handleAskPhotoChange = (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    const reader = new FileReader();
    reader.onload = () => {
      const img = new Image();
      img.onload = () => {
        const maxWidth = 1000;
        const scale = img.width > maxWidth ? maxWidth / img.width : 1;
        const canvas = document.createElement('canvas');
        canvas.width = Math.round(img.width * scale);
        canvas.height = Math.round(img.height * scale);
        const ctx = canvas.getContext('2d');
        if (!ctx) return;
        ctx.drawImage(img, 0, 0, canvas.width, canvas.height);
        setAskImageDataUrl(canvas.toDataURL('image/jpeg', 0.72));
      };
      img.src = String(reader.result || '');
    };
    reader.readAsDataURL(file);
  };

  const handleSubmitStudentQuestion = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    if (demoShowcaseData) {
      notify('info', 'وضع الاطلاع التجريبي — عرض فقط دون إرسال رسائل.');
      return;
    }
    const cleanText = askText.trim();
    if (cleanText.length < 3) {
      notify('error', 'يرجى كتابة سؤالك بوضوح (3 أحرف على الأقل).');
      return;
    }
    setSubmittingAsk(true);
    try {
      const payload: StudentQuestion = {
        id: makeId('sq'),
        studentId: selectedStudentId,
        studentName: portal.fullName,
        studentUid: userUid,
        grade: portal.grade,
        subject: askSubject || portal.subjects[0] || 'اللغة العربية',
        lesson: askLesson.trim(),
        questionText: cleanText,
        imageDataUrl: askImageDataUrl || '',
        status: 'open',
        createdAt: new Date().toISOString(),
      };
      await saveStudentQuestion(payload);
      setAskText('');
      setAskLesson('');
      setAskImageDataUrl('');
      notify('success', 'تم إرسال استفسارك للأستاذ أحمد أبو، سيصلك الرد هنا فور الإجابة.');
      await loadPortalData();
    } catch {
      notify('error', 'تعذر إرسال السؤال. تأكد من الاتصال بالإنترنت.');
    } finally {
      setSubmittingAsk(false);
    }
  };

  const collectedWrongQuestions = useMemo(() => {
    const items: Array<{
      examTitle?: string;
      prompt: string;
      studentAnswer?: string;
      correctAnswer?: string;
      lesson?: string;
      skill?: string;
      type?: string;
    }> = [];
    for (const att of attempts) {
      if (!att.questionBreakdown) continue;
      for (const qb of att.questionBreakdown) {
        if (qb.isCorrect === false && qb.prompt) {
          items.push({
            examTitle: att.examTitle || 'امتحان سابق',
            prompt: qb.prompt,
            studentAnswer: qb.studentAnswer || '',
            correctAnswer: qb.correctAnswer || '',
            lesson: qb.lesson || '',
            skill: qb.skill || '',
            type: qb.type || 'mcq',
          });
        }
      }
    }
    return items;
  }, [attempts]);

  const handleGenerateSmartRevisionPlan = async () => {
    if (!portal) return;
    const weakTopics = (portal.lessonMastery || []).filter((l) => l.pct < 75);
    const seedWrong =
      collectedWrongQuestions.length > 0
        ? collectedWrongQuestions
        : weakTopics.map((w) => ({
            examTitle: 'تشخيص إتقان الدروس',
            prompt: `تدريب ومراجعة مكثفة على درس: ${w.name} (نسبة الإتقان الحالية ${w.pct}%)`,
            lesson: w.name,
            skill: 'الفهم والتطبيق',
            type: 'mcq',
          }));

    if (seedWrong.length === 0) {
      notify('info', 'سجل أخطاءك فارغ حالياً — سيظهر فور أداء الامتحانات الإلكترونية الأولى.');
      return;
    }

    setLoadingRevisionPlan(true);
    setRevisionPlan(null);
    setRevisionAnswers({});
    setRevisionSubmittedScore(null);
    try {
      const headers = await getAuthHeader();
      const resp = await fetch('/api/ai/smart-revision-plan', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          studentName: portal.fullName,
          subject: revisionSubject || portal.subjects[0] || 'اللغة العربية',
          grade: portal.grade,
          wrongQuestions: seedWrong,
          questionCount: revisionCount,
        }),
      });
      const data = (await resp.json()) as SmartRevisionPlanResult & { error?: string };
      if (!resp.ok || !data.revisionSteps) {
        notify('error', data.error || 'تعذر إنشاء خطة المراجعة الذكية.');
        return;
      }
      setRevisionPlan(data);
      notify('success', 'تم بناء خطة المراجعة الذكية والاختبار التجميعي المخصص لك!');
    } catch {
      notify('error', 'تعذر الاتصال بمساعد جوجل لإنشاء خطة المراجعة.');
    } finally {
      setLoadingRevisionPlan(false);
    }
  };

  const handleSubmitRevisionQuiz = async () => {
    if (!revisionPlan || !revisionPlan.questions.length) return;
    let correct = 0;
    revisionPlan.questions.forEach((q, idx) => {
      const ans = revisionAnswers[idx] || '';
      if (ans && normalizeArabicCompare(ans) === normalizeArabicCompare(q.correctAnswer)) {
        correct += 1;
      }
    });
    const pct = Math.round((correct / revisionPlan.questions.length) * 100);
    setRevisionSubmittedScore(pct);
    try {
      const updated = await awardStudentProgress(selectedStudentId, {
        pointsDelta: pct >= 80 ? 20 : 10,
        completedSessionIncrement: 1,
      });
      setAchievements(updated);
      notify('success', `نتيجتك في الاختبار التجميعي العلاجي: ${pct}% (+${pct >= 80 ? 20 : 10} نقطة)!`);
    } catch {
      notify('info', `نتيجتك في الاختبار التجميعي العلاجي: ${pct}%`);
    }
  };

  // Remedial Submission Handler
  const handleSubmitRemedial = async () => {
    if (!activeRemedial) return;
    let correct = 0;
    for (const q of activeRemedial.questions) {
      const ans = remedialAnswers[q.id] || '';
      if (ans && normalizeArabicCompare(ans) === normalizeArabicCompare(q.correctAnswer)) {
        correct += 1;
      }
    }
    const pct = Math.round((correct / Math.max(1, activeRemedial.questions.length)) * 100);
    try {
      await completeRemedialAssignment(activeRemedial, remedialAnswers, pct);
      setRemedialSubmittedScore(pct);
      notify('success', `أحسنت! نتيجتك في التدريب العلاجي: ${pct}%`);
      await loadPortalData();
    } catch {
      notify('error', 'تعذر حفظ نتيجة التدريب العلاجي.');
    }
  };

  // Start Adaptive Smart Training
  const handleStartAdaptiveDrill = async () => {
    if (!portal) return;
    setLoadingAdaptive(true);
    setAdaptiveDone(null);
    setAdaptiveQuestions([]);
    setAdaptiveIdx(0);
    setAdaptiveSelected('');
    setAdaptiveRevealed(false);
    setAdaptiveCorrectCount(0);
    setAdaptiveStreak(0);
    setAdaptiveLevel('easy');

    try {
      const weakLessons = (portal.lessonMastery || []).filter((l) => l.pct < 75).map((l) => l.name);
      const weakSkills = (portal.skillMastery || []).filter((s) => s.pct < 75).map((s) => s.name);
      const excludePrompts = practiceHistory.flatMap((p) => p.answeredQuestionIds || []).slice(-20);

      const lessonTarget =
        adaptiveMode === 'weakness'
          ? weakLessons.join('، ') || 'أهم نقاط المراجعة'
          : adaptiveMode === 'lesson'
          ? adaptiveLesson.trim() || 'مراجعة عامة'
          : 'تدريب يومي متنوع';

      const headers = await getAuthHeader();
      const resp = await fetch('/api/student/adaptive-drill', {
        method: 'POST',
        headers: { 'Content-Type': 'application/json', ...headers },
        body: JSON.stringify({
          grade: portal.grade,
          system: portal.system,
          subject: adaptiveSubject || portal.subjects[0] || 'اللغة العربية',
          lesson: lessonTarget,
          targetSkills: adaptiveMode === 'weakness' ? weakSkills : undefined,
          difficulty: 'medium',
          count: 5,
          excludePrompts,
        }),
      });
      const data = (await resp.json()) as { questions?: PracticeQuestion[]; error?: string };
      if (!resp.ok || !data.questions || data.questions.length === 0) {
        notify('error', data.error || 'تعذر تجهيز التدريب الذكي حالياً.');
        return;
      }
      setAdaptiveQuestions(data.questions);
    } catch {
      notify('error', 'تعذر الاتصال بالخادم لتوليد التدريب الذكي.');
    } finally {
      setLoadingAdaptive(false);
    }
  };

  const handleCheckAdaptiveAnswer = () => {
    if (!adaptiveSelected || adaptiveRevealed) return;
    const currentQ = adaptiveQuestions[adaptiveIdx];
    const isCorrect =
      normalizeArabicCompare(adaptiveSelected) === normalizeArabicCompare(currentQ.correctAnswer);

    setAdaptiveRevealed(true);
    if (isCorrect) {
      setAdaptiveCorrectCount((c) => c + 1);
      setAdaptiveStreak((s) => {
        const nextStreak = s + 1;
        if (nextStreak >= 2) {
          setAdaptiveLevel((lvl) => (lvl === 'easy' ? 'medium' : 'hard'));
        }
        return nextStreak;
      });
    } else {
      setAdaptiveStreak(0);
      setAdaptiveLevel((lvl) => (lvl === 'hard' ? 'medium' : 'easy'));
    }
  };

  const handleNextAdaptiveQuestion = async () => {
    if (adaptiveIdx + 1 < adaptiveQuestions.length) {
      setAdaptiveIdx((i) => i + 1);
      setAdaptiveSelected('');
      setAdaptiveRevealed(false);
      return;
    }

    if (!portal) return;
    const total = adaptiveQuestions.length;
    const pct = Math.round((adaptiveCorrectCount / Math.max(1, total)) * 100);
    const points = pct >= 80 ? 25 : pct >= 50 ? 15 : 10;

    try {
      await saveAdaptivePracticeSession({
        id: makeId('prac'),
        studentId: selectedStudentId,
        studentUid: userUid,
        subject: adaptiveSubject || portal.subjects[0] || 'اللغة العربية',
        grade: portal.grade,
        lesson: adaptiveLesson.trim() || (adaptiveMode === 'weakness' ? 'نقاط الضعف' : 'تدريب يومي'),
        difficultyReached: adaptiveLevel,
        totalQuestions: total,
        correctCount: adaptiveCorrectCount,
        scorePct: pct,
        answeredQuestionIds: adaptiveQuestions.map((q) => q.prompt.slice(0, 60)),
        pointsEarned: points,
        mode:
          adaptiveMode === 'daily'
            ? 'daily_quick'
            : adaptiveMode === 'weakness'
            ? 'adaptive'
            : 'curriculum',
        createdAt: new Date().toISOString(),
      });
      setAdaptiveDone(pct);
      notify('success', `أنهيت التدريب الذكي بنسبة ${pct}% وحصلت على +${points} نقطة!`);
      await loadPortalData();
    } catch {
      setAdaptiveDone(pct);
    }
  };

  const handleToggleLibraryBookmark = async (itemId: string) => {
    if (demoShowcaseData) {
      notify('info', 'وضع الاطلاع التجريبي — التعديل متاح فقط في الحسابات الفعلية.');
      return;
    }
    try {
      const updated = await awardStudentProgress(selectedStudentId, {
        toggleSavedLibraryId: itemId,
      });
      setAchievements(updated);
    } catch {
      notify('error', 'تعذر تحديث المفضلة.');
    }
  };

  const handleCompleteInteractiveActivity = async (act: InteractiveActivity, scorePct: number) => {
    if (demoShowcaseData) {
      notify('success', `تجربة نشاط "${act.title}" بنسبة ${scorePct}% في وضع الاطلاع!`);
      return;
    }
    try {
      const updated = await awardStudentProgress(selectedStudentId, {
        pointsDelta: scorePct >= 75 ? 20 : 10,
        completedActivityId: act.id,
        completedSessionIncrement: 1,
      });
      setAchievements(updated);
      notify('success', `تم تسجيل إتمام نشاط "${act.title}" بنسبة ${scorePct}%!`);
    } catch {
      notify('error', 'تعذر حفظ نتيجة النشاط.');
    }
  };

  const handleLinkAdditionalChild = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!linkPhone.trim() || !linkCode.trim()) return;
    try {
      const inviteHash = await computeInviteHash(linkPhone, linkCode);
      const invRef = doc(db, 'portalInvites', inviteHash);
      const invSnap = await getDoc(invRef);
      if (!invSnap.exists() || invSnap.data().used) {
        notify('error', 'كود الربط غير صالح أو مستخدم مسبقاً.');
        return;
      }
      const inv = invSnap.data() as { studentId: string };
      const batch = writeBatch(db);
      batch.update(invRef, { used: true, claimedByUid: userUid });
      batch.update(doc(db, 'userLinks', userUid), {
        studentIds: Array.from(new Set([...childIds, inv.studentId])),
        inviteHash,
      });
      await batch.commit();
      setLinkPhone('');
      setLinkCode('');
      notify('success', 'تم ربط ابن إضافي بحساب ولي الأمر.');
      await onRefreshLink();
    } catch {
      notify('error', 'تعذر ربط الحساب.');
    }
  };

  const handleTransferReceiptUpload = async (e: React.ChangeEvent<HTMLInputElement>) => {
    const file = e.target.files?.[0];
    if (!file) return;
    try {
      const dataUrl = await compressImageFileToDataUrl(file, 1100, 1100, 0.72);
      setTransferReceiptImg(dataUrl);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر معالجة صورة الإيصال.'));
    }
  };

  const handleSubmitTransferRequest = async (e: React.FormEvent) => {
    e.preventDefault();
    if (!portal) return;
    if (demoShowcaseData) {
      notify('info', 'وضع الاطلاع التجريبي — لا يمكن إرسال طلبات تحويل حقيقية.');
      return;
    }
    const amt = Number(transferAmount);
    if (!Number.isFinite(amt) || amt <= 0) {
      notify('error', 'يرجى إدخال مبلغ التحويل الصحيح.');
      return;
    }
    if (!transferSender.trim() && !transferRef.trim() && !transferReceiptImg) {
      notify('error', 'يرجى إرفاق صورة الإيصال أو إدخال رقم المحفظة المحوّل منها / رقم العملية.');
      return;
    }
    setSubmittingTransfer(true);
    try {
      const monthClean = transferMonth.replace('-', '');
      const receiptCode = `REC-${monthClean}-${Math.floor(100 + Math.random() * 899)}`;
      const now = new Date().toISOString();
      const payload: PaymentTransferRequest = {
        id: makeId('ptr'),
        studentId: selectedStudentId,
        studentName: portal.fullName,
        studentUid: userUid,
        monthKey: transferMonth,
        amount: amt,
        method: transferMethod,
        senderPhoneLast4: transferSender.trim().slice(0, 20) || undefined,
        transactionRef: transferRef.trim() || undefined,
        receiptImageDataUrl: transferReceiptImg || undefined,
        notes: transferNotes.trim() || undefined,
        receiptCode,
        status: 'pending',
        createdAt: now,
        updatedAt: now,
      };
      await submitPaymentTransferRequest(payload);
      setPaymentTransferRequests((prev) => [payload, ...prev]);
      setTransferRef('');
      setTransferNotes('');
      setTransferReceiptImg('');
      notify('success', `تم إرسال إيصال التحويل (${receiptCode}) بنجاح للمراجعة والاعتماد.`);
    } catch (err) {
      notify('error', formatUserError(err, 'تعذر إرسال طلب التحويل المالي.'));
    } finally {
      setSubmittingTransfer(false);
    }
  };

  const availableSubjectsForEnrollment = useMemo(() => {
    const combined = new Set<string>([
      ...platformSubjects,
      ...SUBJECTS,
      ...groups.filter((g) => g.status === 'active').map((g) => g.subject),
      ...(portal?.subjects || []),
    ]);
    return Array.from(combined).filter(Boolean);
  }, [platformSubjects, groups, portal?.subjects]);

  const handleSelfEnrollSubject = async (subj: string, mode: 'add' | 'toggle' = 'add') => {
    if (!portal) return;
    const isAlready = portal.subjects.some(
      (s) => normalizeArabicCompare(s) === normalizeArabicCompare(subj)
    );
    if (mode === 'add' && isAlready) return;

    const matchedGroup =
      findMatchingGroup(groups, portal.grade, portal.system, subj) ||
      groups.find(
        (g) => g.status === 'active' && normalizeArabicCompare(g.subject) === normalizeArabicCompare(subj)
      );

    if (demoShowcaseData) {
      const nextSubjects =
        mode === 'toggle' && isAlready
          ? portal.subjects.length > 1
            ? portal.subjects.filter((s) => normalizeArabicCompare(s) !== normalizeArabicCompare(subj))
            : portal.subjects
          : Array.from(new Set([...portal.subjects, subj]));
      const nextGroupIds =
        mode === 'toggle' && isAlready && matchedGroup && portal.groupIds.length > 1
          ? portal.groupIds.filter((gid) => gid !== matchedGroup.id)
          : matchedGroup
          ? Array.from(new Set([...portal.groupIds, matchedGroup.id]))
          : portal.groupIds;
      setPortal({ ...portal, subjects: nextSubjects, groupIds: nextGroupIds });
      notify(
        'success',
        mode === 'toggle' && isAlready
          ? `وضع عرض: تم إلغاء الاشتراك في "${subj}".`
          : `وضع عرض: تم انضمامك تلقائياً لمادة "${subj}"${matchedGroup ? ` (${matchedGroup.name})` : ''}.`
      );
      return;
    }

    setEnrollingSubject(subj);
    try {
      const res = await enrollStudentInSubjectSelfService({
        studentId: selectedStudentId,
        currentPortal: portal,
        groups,
        subject: subj,
        mode,
      });
      setPortal(res.portal);
      notify(
        'success',
        mode === 'toggle' && isAlready
          ? `تم تحديث موادك وإزالة "${subj}" بنجاح.`
          : `تم تسجيلك تلقائياً في مادة "${subj}"${res.matchedGroup ? ` داخل مجموعة (${res.matchedGroup.name})` : ''}!`
      );
      await loadPortalData();
    } catch (err) {
      const msg = err instanceof Error ? err.message : 'تعذر تحديث الاشتراك في المادة.';
      notify('error', msg);
    } finally {
      setEnrollingSubject(null);
    }
  };

  const overallExamPct = useMemo(() => {
    const list = portal?.examResultsSummary || [];
    if (list.length === 0) return 0;
    const sum = list.reduce((acc, r) => acc + (r.maxScore ? (r.totalScore / r.maxScore) * 100 : 0), 0);
    return Math.round(sum / list.length);
  }, [portal?.examResultsSummary]);

  const filteredSharedLibrary = useMemo(() => {
    const q = libSearch.trim().toLowerCase();
    const savedSet = new Set(achievements?.savedLibraryIds || []);
    return sharedLibrary.filter((item) => {
      if (libSavedOnly && !savedSet.has(item.id)) return false;
      if (libSubjectFilter && item.subject !== libSubjectFilter) return false;
      if (q) {
        const hay = `${item.title} ${item.lesson || ''} ${item.unit || ''} ${item.extractedText}`.toLowerCase();
        if (!hay.includes(q)) return false;
      }
      return true;
    });
  }, [sharedLibrary, libSearch, libSubjectFilter, libSavedOnly, achievements?.savedLibraryIds]);

  const visibleActivities = useMemo(() => {
    if (showAllActivities || !portal) return activities;
    const matched = activities.filter(
      (a) => a.grade === portal.grade || portal.subjects.includes(a.subject)
    );
    return matched.length > 0 ? matched : activities;
  }, [activities, showAllActivities, portal]);

  if (loading) {
    return (
      <div className="p-12 text-center text-sm text-slate-500">جاري تحميل بيانات البوابة...</div>
    );
  }

  // Active Formal Exam Runner View
  if (activeExam && activeAttempt) {
    const safeSeconds = Math.max(0, Number.isFinite(secondsLeft) ? secondsLeft : 0);
    const totalExamSeconds = Math.max(60, (Number(activeExam.durationMinutes) || 30) * 60);
    const hrs = Math.floor(safeSeconds / 3600);
    const mins = Math.floor((safeSeconds % 3600) / 60);
    const secs = safeSeconds % 60;
    const formattedClock =
      hrs > 0
        ? `${String(hrs).padStart(2, '0')}:${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`
        : `${String(mins).padStart(2, '0')}:${String(secs).padStart(2, '0')}`;
    const renderQuestions = activeQuestions.length > 0 ? activeQuestions : activeExam.questions;
    const answeredCount = renderQuestions.filter(
      (q) => (examAnswers[q.id] || '').trim().length > 0
    ).length;
    const remainingQuestionsCount = Math.max(0, renderQuestions.length - answeredCount);
    const timePct = Math.min(100, Math.max(0, Math.round((safeSeconds / totalExamSeconds) * 100)));
    const isCritical = safeSeconds <= 60;
    const isWarning = !isCritical && timePct <= 25;
    const secPerRemainingQ =
      remainingQuestionsCount > 0 ? Math.floor(safeSeconds / remainingQuestionsCount) : safeSeconds;
    const paceLabel =
      remainingQuestionsCount === 0
        ? 'تمت الإجابة على كل الأسئلة — راجع وسلم'
        : secPerRemainingQ >= 60
        ? `معدل متاح: ~${Math.floor(secPerRemainingQ / 60)} د ${secPerRemainingQ % 60} ث لكل سؤال`
        : `معدل متاح: ~${secPerRemainingQ} ثانية لكل سؤال متبقي`;

    return (
      <div className="max-w-3xl mx-auto space-y-6 pt-24 sm:pt-24 pb-12">
        {/* Always-Pinned TOP Screen Exam Countdown Timer Bar */}
        <div
          dir="rtl"
          className={`fixed top-0 inset-x-0 z-50 border-b-2 shadow-2xl backdrop-blur-md transition-colors ${
            isCritical
              ? 'border-red-500 bg-red-950/95 text-white'
              : isWarning
              ? 'border-amber-400 bg-[#0A192F]/95 text-white'
              : 'border-[#C89B3C] bg-[#0A192F]/95 text-white'
          }`}
        >
          <div className="max-w-5xl mx-auto px-3 sm:px-6 py-2.5 flex flex-wrap items-center justify-between gap-2 sm:gap-4">
            <div className="min-w-0 flex-1">
              <div className="flex items-center gap-2">
                <h2 className="font-display font-bold text-sm sm:text-base truncate">
                  {activeExam.title}
                </h2>
                <span className="hidden sm:inline text-[11px] text-[#D4AF37] font-semibold shrink-0">
                  · {activeExam.subject}
                </span>
              </div>
              <p className="text-[11px] text-slate-300 truncate tabular-nums">
                تم حل <strong className="text-white">{answeredCount}</strong>/{renderQuestions.length} سؤال · {paceLabel}
              </p>
            </div>

            <div className="flex items-center gap-2.5 shrink-0">
              <div
                className={`flex items-center gap-2 rounded-xl border px-3 py-1.5 font-mono tabular-nums ${
                  isCritical
                    ? 'border-red-400 bg-red-600/40 text-red-100 animate-pulse'
                    : isWarning
                    ? 'border-amber-400 bg-amber-500/20 text-amber-200'
                    : 'border-[#C89B3C]/60 bg-white/10 text-white'
                }`}
              >
                <Timer className="w-4 h-4 text-[#D4AF37]" />
                <span className="text-lg sm:text-xl font-bold leading-none">
                  {formattedClock}
                </span>
                {isCritical && (
                  <span className="text-[10px] font-sans font-bold bg-red-500 text-white px-1.5 py-0.5 rounded">
                    ينتهي!
                  </span>
                )}
              </div>

              <button
                type="button"
                disabled={submitting}
                onClick={() => void handleSubmitExam(false)}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] hover:bg-[#d6aa4a] text-[#0A192F] px-3 py-2 text-xs font-bold whitespace-nowrap disabled:opacity-50"
              >
                <Send className="w-3.5 h-3.5" />
                <span className="hidden sm:inline">{submitting ? 'جاري التسليم...' : 'تسليم الإجابات'}</span>
                <span className="sm:hidden">تسليم</span>
              </button>
            </div>
          </div>

          {/* Slim Time Remaining Progress Bar */}
          <div className="h-1 w-full bg-white/15 overflow-hidden">
            <div
              className={`h-full transition-all duration-500 ${
                isCritical ? 'bg-red-500' : isWarning ? 'bg-amber-400' : 'bg-[#D4AF37]'
              }`}
              style={{ width: `${timePct}%` }}
            />
          </div>
        </div>

        {activeExam.antiCheat && (
          <div
            className={`rounded-xl border p-3 text-xs flex items-center justify-between gap-2 ${
              tabSwitchCount > 0
                ? 'border-red-400 bg-red-50 text-red-800 dark:bg-red-950/30 dark:text-red-300'
                : 'border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] text-slate-600 dark:text-slate-300'
            }`}
          >
            <span className="flex items-center gap-1.5 font-semibold">
              <AlertTriangle className="w-4 h-4 text-[#C89B3C]" />
              <span>وضع المراقبة الذكي مفعّل — يرجى البقاء داخل صفحة الامتحان حتى التسليم</span>
            </span>
            <span className="font-bold tabular-nums">مرات مغادرة الصفحة: {tabSwitchCount}</span>
          </div>
        )}

        {activeExam.instructions && (
          <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/10 p-4 text-xs">
            <strong>تعليمات:</strong> {activeExam.instructions}
          </div>
        )}

        <div className="space-y-4">
          {renderQuestions.map((q, idx) => (
            <div
              key={q.id}
              className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
            >
              <p className="font-bold text-sm">
                س{idx + 1} ({q.points} درجة): {q.prompt}
              </p>
              {q.options && q.options.length > 0 ? (
                <div className="space-y-2">
                  {q.options.map((opt, oIdx) => (
                    <label
                      key={oIdx}
                      className={`flex items-center gap-3 p-3 rounded-xl border cursor-pointer text-sm ${
                        examAnswers[q.id] === opt
                          ? 'border-[#C89B3C] bg-amber-50/50 dark:bg-amber-950/20 font-semibold'
                          : 'border-slate-200 dark:border-slate-800'
                      }`}
                    >
                      <input
                        type="radio"
                        name={q.id}
                        checked={examAnswers[q.id] === opt}
                        onChange={() => handleAnswerChange(q.id, opt)}
                      />
                      <span>{opt}</span>
                    </label>
                  ))}
                </div>
              ) : (
                <textarea
                  rows={3}
                  value={examAnswers[q.id] || ''}
                  onChange={(e) => handleAnswerChange(q.id, e.target.value)}
                  placeholder="اكتب إجابتك هنا..."
                  className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3 text-sm"
                />
              )}
            </div>
          ))}
        </div>

        <button
          type="button"
          disabled={submitting}
          onClick={() => handleSubmitExam(false)}
          className="w-full flex items-center justify-center gap-2 rounded-xl bg-[#0A192F] text-white py-3.5 text-sm font-bold"
        >
          <Send className="w-4 h-4 text-[#D4AF37]" />
          <span>{submitting ? 'جاري التسليم والتصحيح...' : 'تسليم الإجابات نهائياً'}</span>
        </button>
      </div>
    );
  }

  // Active Remedial Assignment Runner
  if (activeRemedial) {
    return (
      <div className="max-w-3xl mx-auto space-y-5">
        <div className="rounded-2xl bg-[#0A192F] text-white p-5 flex items-center justify-between gap-3">
          <div>
            <p className="text-xs text-[#D4AF37]">تدريب علاجي موجه</p>
            <h2 className="text-lg font-display font-bold">{activeRemedial.title}</h2>
            <p className="text-xs text-slate-300 mt-0.5">
              يستهدف: {activeRemedial.weakLessons.join(' · ')}
            </p>
          </div>
          <button
            type="button"
            onClick={() => {
              setActiveRemedial(null);
              setRemedialSubmittedScore(null);
            }}
            className="px-3 py-1.5 rounded-lg bg-white/10 text-xs font-semibold"
          >
            عودة
          </button>
        </div>

        {remedialSubmittedScore !== null && (
          <div className="rounded-2xl border border-emerald-300 bg-emerald-50 dark:bg-emerald-950/30 p-5 text-center space-y-1">
            <p className="text-lg font-display font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
              أحسنت! نتيجتك بعد التدريب العلاجي: {remedialSubmittedScore}%
            </p>
            <p className="text-xs text-slate-600 dark:text-slate-300 tabular-nums">
              مقارنة بدرجتك السابقة ({activeRemedial.preScorePct}%) — تحسن بمقدار{' '}
              <strong>
                {remedialSubmittedScore - activeRemedial.preScorePct >= 0
                  ? `+${remedialSubmittedScore - activeRemedial.preScorePct}%`
                  : `${remedialSubmittedScore - activeRemedial.preScorePct}%`}
              </strong>
            </p>
          </div>
        )}

        <div className="space-y-4">
          {activeRemedial.questions.map((q, idx) => {
            const stuAns = remedialAnswers[q.id] || '';
            const isCorrect =
              remedialSubmittedScore !== null &&
              normalizeArabicCompare(stuAns) === normalizeArabicCompare(q.correctAnswer);
            return (
              <div
                key={q.id}
                className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3"
              >
                <p className="text-sm font-bold">
                  س{idx + 1}: {q.prompt}
                </p>
                {q.options && q.options.length > 0 ? (
                  <div className="space-y-2">
                    {q.options.map((opt, i) => (
                      <label
                        key={i}
                        className={`flex items-center gap-2.5 p-2.5 rounded-xl border text-xs cursor-pointer ${
                          stuAns === opt ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20' : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <input
                          type="radio"
                          disabled={remedialSubmittedScore !== null}
                          name={`rem_${q.id}`}
                          checked={stuAns === opt}
                          onChange={() => setRemedialAnswers((prev) => ({ ...prev, [q.id]: opt }))}
                        />
                        <span>{opt}</span>
                      </label>
                    ))}
                  </div>
                ) : (
                  <input
                    type="text"
                    disabled={remedialSubmittedScore !== null}
                    value={stuAns}
                    onChange={(e) => setRemedialAnswers((prev) => ({ ...prev, [q.id]: e.target.value }))}
                    placeholder="اكتب إجابتك..."
                    className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                  />
                )}
                {remedialSubmittedScore !== null && (
                  <div className={`p-3 rounded-xl text-xs ${isCorrect ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/20 dark:text-emerald-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-950/20 dark:text-amber-300'}`}>
                    <p className="font-bold">الإجابة الصحيحة: {q.correctAnswer}</p>
                    {q.explanation && <p className="mt-1">{q.explanation}</p>}
                  </div>
                )}
              </div>
            );
          })}
        </div>

        {remedialSubmittedScore === null && (
          <button
            type="button"
            onClick={handleSubmitRemedial}
            className="w-full rounded-xl bg-[#0A192F] text-white py-3 text-sm font-bold"
          >
            اعتماد إجابات التدريب العلاجي
          </button>
        )}
      </div>
    );
  }

  const studentGroups = groups.filter((g) => portal?.groupIds.includes(g.id));
  const studentSchedule = schedule.filter((s) => portal?.groupIds.includes(s.groupId));
  const remainingBalance = Math.max(0, (portal?.monthlyFee || 0) - (portal?.totalPaid || 0));
  const pendingExamsCount = exams.filter((ex) => {
    const done = attempts.filter((a) => a.examId === ex.id && a.status !== 'in_progress').length;
    return done < (ex.maxAttempts || 1);
  }).length;
  const pendingRemedialCount = remedialList.filter((r) => r.status === 'assigned').length;

  return (
    <div className="space-y-6">
      {/* Parent Multi-Child Switcher */}
      {userLink.role === 'parent' && (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 flex flex-wrap items-center justify-between gap-4 no-print">
          <div className="flex items-center gap-2">
            <UserCheck className="w-5 h-5 text-[#C89B3C]" />
            <span className="text-sm font-bold">بوابة ولي الأمر — متابعة الأبناء:</span>
            <select
              value={selectedStudentId}
              onChange={(e) => setSelectedStudentId(e.target.value)}
              className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-1.5 text-sm font-semibold"
            >
              {childIds.map((id, i) => (
                <option key={id} value={id}>
                  {id === portal?.studentId ? portal.fullName : `ابن ${i + 1} (${id})`}
                </option>
              ))}
            </select>
          </div>

          <div className="flex flex-wrap items-center gap-2">
            <button
              type="button"
              onClick={() => window.print()}
              className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
            >
              <Printer className="w-3.5 h-3.5" />
              <span>طباعة التقرير</span>
            </button>
            <form onSubmit={handleLinkAdditionalChild} className="flex items-center gap-2 text-xs">
              <input
                type="tel"
                dir="ltr"
                placeholder="هاتف ولي الأمر"
                value={linkPhone}
                onChange={(e) => setLinkPhone(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 w-28 font-mono"
              />
              <input
                type="text"
                dir="ltr"
                placeholder="كود PAR-..."
                value={linkCode}
                onChange={(e) => setLinkCode(e.target.value)}
                className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5 w-28 font-mono"
              />
              <button
                type="submit"
                className="inline-flex items-center gap-1 rounded-lg bg-[#0A192F] text-white px-3 py-1.5 font-semibold"
              >
                <KeyRound className="w-3.5 h-3.5 text-[#D4AF37]" />
                <span>ربط ابن</span>
              </button>
            </form>
          </div>
        </div>
      )}

      {!portal ? (
        <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-10 text-center text-sm text-slate-500">
          لم يتم مزامنة ملف الطالب بعد. يرجى مراجعة الأستاذ أحمد أبو.
        </div>
      ) : (
        <>
          {/* Student Overview Card */}
          <div className="rounded-2xl bg-[#0A192F] text-white p-6 flex flex-wrap items-center justify-between gap-4">
            <div className="flex items-center gap-4">
              <TeacherAvatar size="md" />
              <div>
                <span className="text-xs text-[#D4AF37]">
                  {userLink.role === 'parent' ? 'بيانات الطالب المتابع · إشراف 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜' : 'بوابتك التعليمية الذكية · بإشراف 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜'}
                </span>
                <h2 className="text-2xl font-display font-bold mt-1">{portal.fullName}</h2>
                <p className="text-xs text-slate-300 mt-1">
                  {portal.grade} · {portal.system} · المواد: {portal.subjects.join(' / ')}
                </p>
              </div>
            </div>
            <div className="flex flex-wrap items-center gap-4 text-xs">
              <div className="rounded-xl bg-white/10 px-4 py-2.5 text-center">
                <span className="text-slate-300 block">متوسط مستواك</span>
                <strong className="text-lg font-display text-[#D4AF37] tabular-nums">{overallExamPct}%</strong>
              </div>
              {achievements && (
                <div className="rounded-xl bg-white/10 px-4 py-2.5 text-center">
                  <span className="text-slate-300 block">نقاط التميز</span>
                  <strong className="text-lg font-display text-[#D4AF37] tabular-nums">{achievements.points}</strong>
                </div>
              )}
              <div className="text-slate-300 space-y-1">
                <p>المجموعات المسجل بها:</p>
                {studentGroups.map((g) => (
                  <p key={g.id} className="font-semibold text-white">• {g.name}</p>
                ))}
              </div>
            </div>
          </div>

          {/* Live Smart Whiteboard Alert + Browser Notification Bar */}
          {(() => {
            const liveBoards = whiteboards.filter((b) => b.isLive);
            return (
              <div className="space-y-3 no-print">
                {liveBoards.length > 0 && (
                  <div className="rounded-2xl border-2 border-red-400 bg-gradient-to-r from-red-950/90 to-[#0A192F] text-white px-5 py-3.5 flex flex-wrap items-center justify-between gap-3 shadow-lg">
                    <div className="flex items-center gap-3">
                      <span className="inline-flex items-center gap-1.5 rounded-lg bg-red-600 px-2.5 py-1 text-[11px] font-bold animate-pulse">
                        <Radio className="w-3.5 h-3.5" />
                        <span>بث مباشر الآن</span>
                      </span>
                      <div>
                        <p className="text-sm font-display font-bold text-[#D4AF37]">
                          {liveBoards[0].title}
                        </p>
                        <p className="text-[11px] text-slate-300">
                          الأستاذ يشرح الآن على السبورة الذكية ({liveBoards[0].subject} · {liveBoards[0].grade || portal.grade})
                        </p>
                      </div>
                    </div>
                    <button
                      type="button"
                      onClick={() => {
                        setActiveWhiteboard(liveBoards[0]);
                        setStudentTab('videos_whiteboard');
                      }}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-4 py-2 text-xs font-bold"
                    >
                      <PenTool className="w-3.5 h-3.5" />
                      <span>دخول السبورة المباشرة فوراً</span>
                    </button>
                  </div>
                )}

                {portalPlatformSettings?.notificationsEnabled !== false && notifPermission !== 'granted' && notifPermission !== 'unsupported' && (
                  <div className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/60 dark:bg-amber-950/15 px-4 py-2.5 flex flex-wrap items-center justify-between gap-2 text-xs">
                    <span className="flex items-center gap-2 font-semibold text-slate-700 dark:text-slate-200">
                      <Bell className="w-4 h-4 text-[#C89B3C]" />
                      <span>فعّل إشعارات المتصفح ليصلك تنبيه فوري عند بدء بث السبورة الذكية أو نشر امتحان جديد.</span>
                    </span>
                    <button
                      type="button"
                      onClick={async () => {
                        const res = await requestBrowserNotificationPermission();
                        setNotifPermission(res);
                        if (res === 'granted') {
                          notify('success', 'تم تفعيل الإشعارات الفورية بنجاح!');
                        } else {
                          notify('info', 'لم يتم تفعيل الإشعارات — يمكنك تفعيلها من إعدادات المتصفح.');
                        }
                      }}
                      className="rounded-lg bg-[#0A192F] text-white px-3 py-1.5 text-[11px] font-bold"
                    >
                      تفعيل التنبيهات
                    </button>
                  </div>
                )}
              </div>
            );
          })()}

          {/* Student Workspace Tabs (Filtered by Outer Section Feature Matrix) */}
          {userLink.role === 'student' && (() => {
            const isPortalFeatureAllowed = (feat: PlatformFeatureKey): boolean => {
              if (!portalPlatformSettings) return true;
              if (!isFeatureEnabledForSection(portalPlatformSettings, `stage:${portal.stage}`, feat)) {
                return false;
              }
              const matchingDivs = (portalPlatformSettings.customDivisions || []).filter(
                (d) =>
                  d.active !== false &&
                  !d.archived &&
                  (!d.stageFilter || d.stageFilter === portal.stage) &&
                  (!d.gradeFilter || d.gradeFilter === portal.grade) &&
                  (!d.subjectFilter || portal.subjects.includes(d.subjectFilter))
              );
              return matchingDivs.every((d) =>
                isFeatureEnabledForSection(portalPlatformSettings, `div:${d.id}`, feat)
              );
            };
            const tabItems = [
              { id: 'dashboard' as StudentTab, label: 'لوحتي وتقدمي', allowed: true },
              {
                id: 'videos_whiteboard' as StudentTab,
                label: `الحصص والسبورة الذكية (${videoLessons.length + whiteboards.length})`,
                allowed: isPortalFeatureAllowed('video_lessons') || isPortalFeatureAllowed('whiteboard'),
              },
              {
                id: 'exams_training' as StudentTab,
                label: `الامتحانات والتدريب (${pendingExamsCount + pendingRemedialCount})`,
                allowed: isPortalFeatureAllowed('exams'),
              },
              {
                id: 'library_activities' as StudentTab,
                label: 'مكتبتي والأنشطة التفاعلية',
                allowed: isPortalFeatureAllowed('library'),
              },
              {
                id: 'achievements' as StudentTab,
                label: 'إنجازاتي وشهاداتي',
                allowed: isPortalFeatureAllowed('rewards') || isPortalFeatureAllowed('competitions'),
              },
            ].filter((item) => item.allowed);

            return (
              <div className="flex flex-wrap items-center gap-1 p-1 rounded-xl bg-slate-200/70 dark:bg-slate-800/80 w-fit no-print">
                {tabItems.map((t) => (
                  <button
                    key={t.id}
                    type="button"
                    onClick={() => setStudentTab(t.id)}
                    className={`px-3.5 py-2 rounded-lg text-xs font-bold whitespace-nowrap transition-colors ${
                      studentTab === t.id
                        ? 'bg-white dark:bg-[#0A192F] text-slate-900 dark:text-[#D4AF37] shadow-sm'
                        : 'text-slate-600 dark:text-slate-300'
                    }`}
                  >
                    {t.label}
                  </button>
                ))}
              </div>
            );
          })()}

          {/* TAB 1: DASHBOARD & PROGRESS REPORT (Also rendered for Parents as full read-only dashboard) */}
          {(userLink.role === 'parent' || studentTab === 'dashboard') && (
            <div className="space-y-6">
              {/* Printable Monthly Digest Card (Visible in Print, Compact Trigger for Student) */}
              {userLink.role === 'student' && (
                <div className="flex justify-end no-print">
                  <button
                    type="button"
                    onClick={() => window.print()}
                    className="inline-flex items-center gap-1.5 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0D1B30] px-3.5 py-2 text-xs font-bold"
                  >
                    <Printer className="w-3.5 h-3.5 text-[#C89B3C]" />
                    <span>طباعة بطاقة التقرير الشهري لولي الأمر</span>
                  </button>
                </div>
              )}

              <div className="hidden print:block rounded-2xl border-2 border-[#0A192F] p-6 space-y-3 text-xs text-slate-900 bg-white">
                <div className="flex items-center justify-between border-b border-slate-300 pb-3">
                  <div>
                    <h2 className="text-lg font-display font-bold">بطاقة المتابعة الشهرية — 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</h2>
                    <p>الطالب/ة: <strong>{portal.fullName}</strong> · {portal.grade} ({portal.system})</p>
                  </div>
                  <p className="font-mono">{new Date().toISOString().slice(0, 10)}</p>
                </div>
                <div className="grid grid-cols-4 gap-3 text-center">
                  <div className="border border-slate-300 p-2 rounded">
                    <span className="block text-slate-500">متوسط الامتحانات</span>
                    <strong className="text-base">{overallExamPct}%</strong>
                  </div>
                  <div className="border border-slate-300 p-2 rounded">
                    <span className="block text-slate-500">سجل الحضور</span>
                    <strong className="text-base">
                      {portal.attendanceSummary.filter((a) => a.status === 'present' || a.status === 'late').length} / {portal.attendanceSummary.length}
                    </strong>
                  </div>
                  <div className="border border-slate-300 p-2 rounded">
                    <span className="block text-slate-500">المدفوع</span>
                    <strong className="text-base">{portal.totalPaid} ج.م</strong>
                  </div>
                  <div className="border border-slate-300 p-2 rounded">
                    <span className="block text-slate-500">المتبقي</span>
                    <strong className="text-base">{remainingBalance} ج.م</strong>
                  </div>
                </div>
                {portal.followUpPlan && (
                  <p className="pt-2 border-t border-slate-200">
                    <strong>خطة الأستاذ للمتابعة:</strong> {portal.followUpPlan}
                  </p>
                )}
              </div>

              {/* Student KPI Cards */}
              {userLink.role === 'student' && (
                <div className="grid grid-cols-2 sm:grid-cols-4 gap-3 text-xs">
                  <button
                    type="button"
                    onClick={() => setStudentTab('exams_training')}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 text-right hover:border-[#C89B3C]"
                  >
                    <span className="text-slate-500">امتحانات متاحة</span>
                    <p className="text-xl font-display font-bold tabular-nums mt-1">{pendingExamsCount}</p>
                  </button>
                  <button
                    type="button"
                    onClick={() => setStudentTab('exams_training')}
                    className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 text-right hover:border-[#C89B3C]"
                  >
                    <span className="text-slate-500">تدريبات علاجية مطلوبة</span>
                    <p className="text-xl font-display font-bold tabular-nums mt-1 text-amber-600">{pendingRemedialCount}</p>
                  </button>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
                    <span className="text-slate-500">هدف الأسبوع</span>
                    <p className="text-xl font-display font-bold tabular-nums mt-1 text-emerald-600">
                      {achievements?.weeklyCompletedSessions || 0} / {achievements?.weeklyGoalSessions || 5}
                    </p>
                  </div>
                  <div className="rounded-xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4">
                    <span className="text-slate-500">أيام المثابرة</span>
                    <p className="text-xl font-display font-bold tabular-nums mt-1 text-[#C89B3C]">
                      {achievements?.streakDays || 0}
                    </p>
                  </div>
                </div>
              )}

              {/* Student Self-Service Subject & Standalone Group Auto-Enrollment */}
              {userLink.role === 'student' && (
                <div className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-5 space-y-3 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-display font-bold flex items-center gap-2 text-slate-900 dark:text-white">
                        <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                        <span>موادي الدراسية والمجموعات التلقائية (انضمام فوري بضغطة واحدة)</span>
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400 mt-0.5">
                        اضغط على أي مادة ترغب في دراستها مع الأستاذ ليتم ضمك تلقائياً إلى مجموعتها المخصصة وفتح امتحاناتها ومكتبتها فوراً
                      </p>
                    </div>
                    <span className="text-[11px] font-bold text-[#C89B3C] tabular-nums">
                      المواد المشترك بها: {portal.subjects.length}
                    </span>
                  </div>

                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-4 gap-3 text-xs">
                    {availableSubjectsForEnrollment.map((subj) => {
                      const isEnrolled = portal.subjects.some(
                        (s) => normalizeArabicCompare(s) === normalizeArabicCompare(subj)
                      );
                      const matchedGroup =
                        findMatchingGroup(groups, portal.grade, portal.system, subj) ||
                        groups.find(
                          (g) =>
                            g.status === 'active' &&
                            normalizeArabicCompare(g.subject) === normalizeArabicCompare(subj)
                        );
                      const groupTimes = matchedGroup
                        ? schedule
                            .filter((sl) => sl.groupId === matchedGroup.id)
                            .map((sl) => `${sl.dayOfWeek} ${sl.startTime}`)
                            .join(' · ')
                        : '';
                      const isBusy = enrollingSubject === subj;

                      return (
                        <div
                          key={subj}
                          className={`rounded-xl border p-3.5 flex flex-col justify-between gap-2.5 transition-colors ${
                            isEnrolled
                              ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/15'
                              : 'border-slate-200 dark:border-slate-800 bg-slate-50/50 dark:bg-slate-900/40'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex items-center justify-between gap-2">
                              <span className="font-display font-bold text-sm text-slate-900 dark:text-white">
                                {subj}
                              </span>
                              {isEnrolled ? (
                                <span className="inline-flex items-center gap-1 text-[10px] font-bold text-emerald-700 dark:text-emerald-400">
                                  <CheckCircle2 className="w-3.5 h-3.5" />
                                  <span>مشترك</span>
                                </span>
                              ) : (
                                <span className="text-[10px] font-semibold text-slate-400">
                                  متاح تلقائياً
                                </span>
                              )}
                            </div>
                            <p className="text-[11px] text-slate-600 dark:text-slate-300 leading-snug">
                              {matchedGroup
                                ? matchedGroup.name
                                : `مجموعة ${subj} المخصصة`}
                            </p>
                            {groupTimes && (
                              <p className="text-[10px] text-[#C89B3C] font-mono">
                                الموعد: {groupTimes}
                              </p>
                            )}
                          </div>

                          <button
                            type="button"
                            disabled={isBusy}
                            onClick={() => handleSelfEnrollSubject(subj, isEnrolled ? 'toggle' : 'add')}
                            className={`w-full rounded-lg py-2 px-3 text-xs font-bold transition-colors disabled:opacity-60 ${
                              isEnrolled
                                ? 'border border-slate-300 dark:border-slate-700 bg-white dark:bg-[#0A192F] text-slate-700 dark:text-slate-200 hover:bg-slate-100'
                                : 'bg-[#0A192F] hover:bg-[#102A43] text-[#D4AF37]'
                            }`}
                          >
                            {isBusy
                              ? 'جاري التنفيذ...'
                              : isEnrolled
                              ? 'مضاف لمجموعاتك ✓'
                              : 'أخذ المادة والانضمام تلقائياً'}
                          </button>
                        </div>
                      );
                    })}
                  </div>
                </div>
              )}

              {/* Smart Pomodoro Study Timer (Student) */}
              {userLink.role === 'student' && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex flex-wrap items-center justify-between gap-4 no-print">
                  <div className="space-y-1">
                    <h3 className="text-sm font-display font-bold flex items-center gap-2">
                      <Timer className="w-4 h-4 text-[#C89B3C]" />
                      <span>مؤقت المذاكرة الذكي (بومودورو)</span>
                    </h3>
                    <p className="text-xs text-slate-500">
                      {pomodoroMode === 'focus' ? 'جلسة تركيز 25 دقيقة' : 'استراحة قصيرة 5 دقائق'}
                    </p>
                    <div className="flex items-center gap-2 pt-1 text-xs">
                      <span className="text-slate-400">الدرس المستهدف:</span>
                      <input
                        type="text"
                        value={pomodoroLesson}
                        onChange={(e) => setPomodoroLesson(e.target.value)}
                        placeholder="اكتب اسم الدرس للمراجعة..."
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1 text-xs"
                      />
                    </div>
                  </div>
                  <div className="flex items-center gap-3">
                    <span className="text-2xl font-mono font-bold tabular-nums text-[#0A192F] dark:text-[#D4AF37]">
                      {String(Math.floor(pomodoroSeconds / 60)).padStart(2, '0')}:
                      {String(pomodoroSeconds % 60).padStart(2, '0')}
                    </span>
                    <button
                      type="button"
                      onClick={() => setPomodoroRunning((r) => !r)}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
                    >
                      {pomodoroRunning ? <Pause className="w-3.5 h-3.5 text-[#D4AF37]" /> : <Play className="w-3.5 h-3.5 text-[#D4AF37]" />}
                      <span>{pomodoroRunning ? 'إيقاف مؤقت' : 'ابدأ التركيز'}</span>
                    </button>
                    <button
                      type="button"
                      onClick={() => {
                        setPomodoroRunning(false);
                        setPomodoroMode('focus');
                        setPomodoroSeconds(25 * 60);
                      }}
                      className="p-2 rounded-xl border border-slate-300 dark:border-slate-700"
                      title="إعادة ضبط"
                    >
                      <RotateCcw className="w-4 h-4" />
                    </button>
                  </div>
                </div>
              )}

              {/* Fair Group Competition Summary Card (Dashboard) */}
              {(!hideRankingFromStudents && groupLeaderboard.length > 0) && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-3 no-print">
                  <div className="flex flex-wrap items-center justify-between gap-2">
                    <div>
                      <h3 className="text-sm font-display font-bold flex items-center gap-2">
                        <Trophy className="w-4 h-4 text-[#C89B3C]" />
                        <span>المنافسة الشريفة بين المجموعات (نقاط التميز)</span>
                      </h3>
                      <p className="text-[11px] text-slate-500 dark:text-slate-400">
                        تُحتسب بمتوسط النقاط لكل طالب عبر الحضور المبكر والدرجات الكاملة
                      </p>
                    </div>
                    {userLink.role === 'student' && (
                      <button
                        type="button"
                        onClick={() => setStudentTab('achievements')}
                        className="text-xs font-bold text-[#C89B3C] hover:underline"
                      >
                        عرض الترتيب الكامل ومكافآتي ←
                      </button>
                    )}
                  </div>
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    {[...groupLeaderboard]
                      .sort((a, b) => b.averagePoints - a.averagePoints || b.totalPoints - a.totalPoints)
                      .slice(0, 3)
                      .map((entry, idx) => {
                        const isMine = portal.groupIds.includes(entry.groupId);
                        return (
                          <div
                            key={entry.groupId}
                            className={`rounded-xl border p-3 flex items-center justify-between gap-2 ${
                              idx === 0
                                ? 'border-[#C89B3C] bg-[#0A192F] text-white'
                                : isMine
                                ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20'
                                : 'border-slate-200 dark:border-slate-800'
                            }`}
                          >
                            <div className="min-w-0">
                              <span
                                className={`text-[10px] font-bold ${
                                  idx === 0 ? 'text-[#D4AF37]' : 'text-[#C89B3C]'
                                }`}
                              >
                                المركز #{idx + 1} {isMine ? '· مجموعتك' : ''}
                              </span>
                              <p className="font-bold truncate mt-0.5">{entry.groupName}</p>
                            </div>
                            <strong
                              className={`text-base font-display tabular-nums shrink-0 ${
                                idx === 0 ? 'text-[#D4AF37]' : 'text-slate-900 dark:text-white'
                              }`}
                            >
                              {entry.averagePoints} نقطة/طالب
                            </strong>
                          </div>
                        );
                      })}
                  </div>
                </div>
              )}

              {/* Parent Role: Student's Recent Teacher Rewards */}
              {userLink.role === 'parent' && achievements && (achievements.recentRewards || []).length > 0 && (
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-2.5 text-xs">
                  <h3 className="text-sm font-display font-bold flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#C89B3C]" />
                    <span>مكافآت نقاط التميز المكتسبة مؤخراً ({achievements.points} نقطة إجمالي)</span>
                  </h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800">
                    {(achievements.recentRewards || []).slice(0, 5).map((rw) => (
                      <div key={rw.id} className="py-2 flex items-center justify-between gap-2">
                        <span>{rw.reasonLabel}</span>
                        <span className="font-bold text-emerald-700 dark:text-emerald-400 tabular-nums">
                          +{rw.points} نقطة
                        </span>
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Teacher Note & Follow-up Plan */}
              {(portal.teacherFeedback || portal.followUpPlan) && (
                <div className="rounded-2xl border border-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/15 p-5 space-y-2 text-xs">
                  <h3 className="text-sm font-display font-bold text-amber-900 dark:text-amber-300 flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#C89B3C]" />
                    <span>توصيات الأستاذ وخطة المتابعة الدراسية</span>
                  </h3>
                  {portal.teacherFeedback && (
                    <p className="text-slate-700 dark:text-slate-200">
                      <strong>ملاحظة الأستاذ:</strong> {portal.teacherFeedback}
                    </p>
                  )}
                  {portal.followUpPlan && (
                    <p className="whitespace-pre-wrap text-slate-700 dark:text-slate-200 leading-relaxed">
                      {portal.followUpPlan}
                    </p>
                  )}
                </div>
              )}

              {/* Lesson & Skill Mastery Report */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <TrendingUp className="w-4 h-4 text-[#C89B3C]" />
                    <span>الدروس المتقنة مقابل دروس تحتاج مراجعة</span>
                  </h3>
                  {(portal.lessonMastery || []).length === 0 ? (
                    <p className="text-xs text-slate-400">ستظهر تحليلات إتقان الدروس تلقائياً بعد أداء الامتحانات.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {portal.lessonMastery?.map((m) => (
                        <div key={m.name} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="font-semibold">{m.name}</span>
                            <span className={`font-bold tabular-nums ${m.pct < 65 ? 'text-red-500' : 'text-emerald-600'}`}>
                              {m.pct}% ({m.pct >= 75 ? 'متقن' : 'يحتاج مراجعة'})
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${m.pct < 65 ? 'bg-red-500' : 'bg-emerald-600'}`}
                              style={{ width: `${m.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-3">
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Award className="w-4 h-4 text-[#C89B3C]" />
                    <span>تحليل المهارات المعرفية</span>
                  </h3>
                  {(portal.skillMastery || []).length === 0 ? (
                    <p className="text-xs text-slate-400">ستظهر نسب إتقان المهارات هنا فور اعتماد الامتحانات.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {portal.skillMastery?.map((sk) => (
                        <div key={sk.name} className="space-y-1">
                          <div className="flex justify-between">
                            <span className="font-semibold">{sk.name}</span>
                            <span className={`font-bold tabular-nums ${sk.pct < 65 ? 'text-amber-600' : 'text-blue-600'}`}>
                              {sk.pct}%
                            </span>
                          </div>
                          <div className="h-2 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                            <div
                              className={`h-full rounded-full ${sk.pct < 65 ? 'bg-amber-500' : 'bg-blue-600'}`}
                              style={{ width: `${sk.pct}%` }}
                            />
                          </div>
                        </div>
                      ))}
                    </div>
                  )}
                </div>
              </div>

              {/* Schedule, Announcements, Attendance, Results & Parent Financial View */}
              <div className="grid grid-cols-1 lg:grid-cols-2 gap-6">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
                  <h3 className="text-base font-display font-bold mb-3 flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#C89B3C]" />
                    <span>جدول الحصص الأسبوعي</span>
                  </h3>
                  {studentSchedule.length === 0 ? (
                    <p className="text-xs text-slate-400">لا توجد حصص مجدولة بعد.</p>
                  ) : (
                    <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                      {studentSchedule.map((s) => (
                        <div key={s.id} className="py-2.5 flex items-center justify-between">
                          <span className="font-semibold">{s.dayOfWeek} — {s.groupName}</span>
                          <span className="font-mono text-[#C89B3C] flex items-center gap-1">
                            <Clock className="w-3.5 h-3.5" />
                            {s.startTime} - {s.endTime}
                          </span>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
                  <h3 className="text-base font-display font-bold mb-3 flex items-center gap-2">
                    <Megaphone className="w-4 h-4 text-[#C89B3C]" />
                    <span>الإعلانات والتنبيهات</span>
                  </h3>
                  {announcements.length === 0 ? (
                    <p className="text-xs text-slate-400">لا توجد إعلانات حالية.</p>
                  ) : (
                    <div className="space-y-2.5 text-xs">
                      {announcements.map((a) => (
                        <div key={a.id} className="rounded-xl border border-slate-100 dark:border-slate-800 p-3">
                          <p className="font-bold">{a.pinned ? '📌 ' : ''}{a.title}</p>
                          <p className="text-slate-600 dark:text-slate-300 mt-1">{a.body}</p>
                        </div>
                      ))}
                    </div>
                  )}
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6">
                  <h3 className="text-base font-display font-bold mb-3">سجل الحضور والواجبات والتقييم</h3>
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs max-h-56 overflow-y-auto">
                    {portal.attendanceSummary.map((a) => (
                      <div key={a.id} className="py-2.5 flex items-center justify-between">
                        <div>
                          <p className="font-semibold">{a.lessonTitle || 'حصة'}</p>
                          <p className="text-slate-400">{a.date} · واجب: {a.homework} · تسميع: {a.recitation}</p>
                        </div>
                        <span className="font-bold">
                          {a.status === 'present' ? 'حاضر' : a.status === 'absent' ? 'غائب' : a.status === 'late' ? 'متأخر' : 'مستأذن'}
                        </span>
                      </div>
                    ))}
                    {portal.attendanceSummary.length === 0 && (
                      <p className="text-slate-400">لا توجد سجلات حضور مسجلة بعد.</p>
                    )}
                  </div>
                </div>

                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                  <div>
                    <h3 className="text-base font-display font-bold mb-2 flex items-center gap-2">
                      <Award className="w-4 h-4 text-[#C89B3C]" />
                      <span>نتائج الامتحانات</span>
                    </h3>
                    {(portal.examResultsSummary || []).length === 0 ? (
                      <p className="text-xs text-slate-400">لا توجد نتائج معتمدة بعد.</p>
                    ) : (
                      <div className="space-y-2 text-xs">
                        {portal.examResultsSummary?.map((r, i) => (
                          <div key={i} className="border-b border-slate-100 dark:border-slate-800 pb-1.5">
                            <div className="flex justify-between tabular-nums">
                              <span className="font-semibold">{r.examTitle}</span>
                              <span className="font-bold text-emerald-700 dark:text-emerald-400">
                                {r.totalScore} / {r.maxScore}
                              </span>
                            </div>
                            {r.teacherFeedback && (
                              <p className="text-[11px] text-slate-400 mt-0.5">{r.teacherFeedback}</p>
                            )}
                          </div>
                        ))}
                      </div>
                    )}
                  </div>

                  {userLink.role === 'parent' && (
                    <div className="pt-3 border-t border-slate-100 dark:border-slate-800">
                      <h4 className="text-sm font-bold flex items-center gap-2 mb-2">
                        <CreditCard className="w-4 h-4 text-[#C89B3C]" />
                        <span>الوضع المالي والرسوم (للاطلاع فقط)</span>
                      </h4>
                      <p className="text-xs tabular-nums">
                        المستحق الشهري: <strong>{portal.monthlyFee} ج.م</strong> · المدفوع:{' '}
                        <strong className="text-emerald-600">{portal.totalPaid} ج.م</strong> · المتبقي:{' '}
                        <strong className="text-amber-600">{remainingBalance} ج.م</strong>
                      </p>
                    </div>
                  )}
                </div>
              </div>

              {/* Makeup Session Request Card (Student submits, Parent monitors) */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4 no-print">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Calendar className="w-4 h-4 text-[#C89B3C]" />
                    <span>طلبات الحصص التعويضية عند الغياب</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    في حال تعذر حضورك حصتك الأصلية، يمكنك طلب حضورها مع مجموعة بديلة موازية بعد موافقة الأستاذ
                  </p>
                </div>

                {userLink.role === 'student' && (
                  <form onSubmit={handleSubmitMakeupRequest} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                    <div>
                      <label className="block text-slate-500 mb-1">تاريخ الغياب / الحصة الفائتة</label>
                      <input
                        type="date"
                        required
                        value={makeupMissedDate}
                        onChange={(e) => setMakeupMissedDate(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                      />
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">المجموعة البديلة المقترحة</label>
                      <select
                        required
                        value={makeupGroupId}
                        onChange={(e) => setMakeupGroupId(e.target.value)}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                      >
                        <option value="">اختر مجموعة...</option>
                        {groups
                          .filter((g) => g.status === 'active')
                          .map((g) => (
                            <option key={g.id} value={g.id}>
                              {g.name} ({g.grade})
                            </option>
                          ))}
                      </select>
                    </div>
                    <div>
                      <label className="block text-slate-500 mb-1">سبب الغياب (اختياري)</label>
                      <input
                        type="text"
                        value={makeupReason}
                        onChange={(e) => setMakeupReason(e.target.value)}
                        placeholder="ظرف عائلي / مرضي..."
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                      />
                    </div>
                    <div className="md:col-span-3 flex justify-end">
                      <button
                        type="submit"
                        disabled={submittingMakeup || !makeupGroupId}
                        className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
                      >
                        <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                        <span>{submittingMakeup ? 'جاري الإرسال...' : 'إرسال طلب الحصة التعويضية'}</span>
                      </button>
                    </div>
                  </form>
                )}

                {makeupRequests.length > 0 ? (
                  <div className="divide-y divide-slate-100 dark:divide-slate-800 text-xs">
                    {makeupRequests.map((mk) => (
                      <div key={mk.id} className="py-2.5 flex flex-wrap items-center justify-between gap-2">
                        <div>
                          <p className="font-bold">
                            حصة تعويضية مع {mk.targetGroupName} · <span className="font-mono text-slate-500">{mk.missedDate}</span>
                          </p>
                          {(mk.targetSlotSummary || mk.reason) && (
                            <p className="text-[11px] text-slate-400">
                              {mk.targetSlotSummary ? `الموعد: ${mk.targetSlotSummary}` : ''}
                              {mk.reason ? ` · السبب: ${mk.reason}` : ''}
                            </p>
                          )}
                        </div>
                        <span
                          className={`font-bold ${
                            mk.status === 'approved' || mk.status === 'attended'
                              ? 'text-emerald-600'
                              : mk.status === 'rejected'
                              ? 'text-red-500'
                              : 'text-amber-600'
                          }`}
                        >
                          {mk.status === 'attended'
                            ? 'تم الحضور ✓'
                            : mk.status === 'approved'
                            ? 'موافق عليه'
                            : mk.status === 'rejected'
                            ? 'معتذر عنه'
                            : 'قيد المراجعة'}
                        </span>
                      </div>
                    ))}
                  </div>
                ) : (
                  <p className="text-xs text-slate-400">لا توجد طلبات حصص تعويضية مسجلة حالياً.</p>
                )}
              </div>

              {/* Electronic Payment & Transfer Verification Card (Vodafone Cash / InstaPay / Fawry) */}
              <div
                ref={paymentSectionRef}
                className="rounded-2xl border border-[#C89B3C]/40 bg-white dark:bg-[#0D1B30] p-6 space-y-5 no-print"
              >
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-display font-bold flex items-center gap-2">
                      <CreditCard className="w-4 h-4 text-[#C89B3C]" />
                      <span>الدفع الإلكتروني ورفع إيصالات التحويل (فودافون كاش / إنستاباي)</span>
                    </h3>
                    <p className="text-xs text-slate-500 dark:text-slate-400 mt-0.5">
                      حوّل الاشتراك الشهري وارفع صورة الإيصال أو رقم العملية ليراجعه الأستاذ ويُصدر لك إيصال دفع إلكتروني معتمد
                    </p>
                  </div>
                  <div className="rounded-xl bg-amber-50 dark:bg-amber-950/20 border border-[#C89B3C]/40 px-3.5 py-2 text-xs tabular-nums">
                    المتبقي الحالي: <strong className="text-amber-700 dark:text-amber-400">{remainingBalance} ج.م</strong>
                  </div>
                </div>

                {/* Teacher Payment Accounts Strip */}
                {(portalPlatformSettings?.vodafoneCashNumber ||
                  portalPlatformSettings?.instaPayHandle ||
                  portalPlatformSettings?.fawryCode) && (
                  <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                    {portalPlatformSettings?.vodafoneCashNumber && (
                      <div className="rounded-xl border border-red-200 dark:border-red-900/40 bg-red-50/40 dark:bg-red-950/15 p-3 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-red-700 dark:text-red-400 block">فودافون كاش</span>
                          <span className="font-mono font-bold text-sm" dir="ltr">
                            {portalPlatformSettings.vodafoneCashNumber}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafely(portalPlatformSettings.vodafoneCashNumber || '');
                            notify('success', 'تم نسخ رقم فودافون كاش');
                          }}
                          className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                        >
                          نسخ
                        </button>
                      </div>
                    )}
                    {portalPlatformSettings?.instaPayHandle && (
                      <div className="rounded-xl border border-indigo-200 dark:border-indigo-900/40 bg-indigo-50/40 dark:bg-indigo-950/15 p-3 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-indigo-700 dark:text-indigo-400 block">إنستاباي InstaPay</span>
                          <span className="font-mono font-bold text-sm" dir="ltr">
                            {portalPlatformSettings.instaPayHandle}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafely(portalPlatformSettings.instaPayHandle || '');
                            notify('success', 'تم نسخ عنوان إنستاباي');
                          }}
                          className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                        >
                          نسخ
                        </button>
                      </div>
                    )}
                    {portalPlatformSettings?.fawryCode && (
                      <div className="rounded-xl border border-amber-200 dark:border-amber-900/40 bg-amber-50/40 dark:bg-amber-950/15 p-3 flex items-center justify-between gap-2">
                        <div>
                          <span className="text-[11px] font-bold text-amber-700 dark:text-amber-400 block">فوري / تحويل بنكي</span>
                          <span className="font-mono font-bold text-sm" dir="ltr">
                            {portalPlatformSettings.fawryCode}
                          </span>
                        </div>
                        <button
                          type="button"
                          onClick={async () => {
                            await copyTextSafely(portalPlatformSettings.fawryCode || '');
                            notify('success', 'تم نسخ كود التحويل');
                          }}
                          className="rounded-lg bg-white dark:bg-slate-900 border border-slate-200 dark:border-slate-700 px-2.5 py-1 text-[11px] font-bold"
                        >
                          نسخ
                        </button>
                      </div>
                    )}
                  </div>
                )}

                <form onSubmit={handleSubmitTransferRequest} className="grid grid-cols-1 md:grid-cols-3 gap-3 text-xs">
                  <div>
                    <label className="block text-slate-500 mb-1">وسيلة التحويل</label>
                      <select
                        value={transferMethod}
                        onChange={(e) => setTransferMethod(e.target.value as 'vodafone_cash' | 'instapay' | 'fawry' | 'bank')}
                        className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                      >
                        <option value="vodafone_cash">فودافون كاش (Vodafone Cash)</option>
                        <option value="instapay">إنستاباي (InstaPay)</option>
                        <option value="fawry">فوري (Fawry)</option>
                        <option value="bank">تحويل بنكي (حساب بنكي / IBAN)</option>
                      </select>
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">الشهر الدراسي</label>
                    <input
                      type="month"
                      required
                      value={transferMonth}
                      onChange={(e) => setTransferMonth(e.target.value)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">المبلغ المحوّل (ج.م)</label>
                    <input
                      type="number"
                      min={1}
                      required
                      value={transferAmount}
                      onChange={(e) => setTransferAmount(e.target.value)}
                      placeholder={String(portal.monthlyFee || 250)}
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">الرقم أو الحساب المحوّل منه</label>
                    <input
                      type="text"
                      value={transferSender}
                      onChange={(e) => setTransferSender(e.target.value)}
                      placeholder="010xxxxxxxx أو user@instapay"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">رقم العملية المرجعي (اختياري)</label>
                    <input
                      type="text"
                      value={transferRef}
                      onChange={(e) => setTransferRef(e.target.value)}
                      placeholder="رقم المرجع من رسالة التحويل"
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 font-mono"
                    />
                  </div>
                  <div>
                    <label className="block text-slate-500 mb-1">ملاحظات (اختياري)</label>
                    <input
                      type="text"
                      value={transferNotes}
                      onChange={(e) => setTransferNotes(e.target.value)}
                      placeholder="اشتراك شهر أو مذكرة..."
                      className="w-full rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                    />
                  </div>
                  <div className="md:col-span-3 flex flex-wrap items-center justify-between gap-3 pt-1">
                    <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold">
                      <Upload className="w-4 h-4 text-[#C89B3C]" />
                      <span>{transferReceiptImg ? 'تم إرفاق صورة الإيصال ✓ (تغيير)' : 'رفع صورة إثبات التحويل (سكرين شوت)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleTransferReceiptUpload}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submittingTransfer}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2.5 text-xs font-bold disabled:opacity-50"
                    >
                      <FileCheck2 className="w-4 h-4 text-[#D4AF37]" />
                      <span>{submittingTransfer ? 'جاري الإرسال...' : 'إرسال الإيصال للمراجعة'}</span>
                    </button>
                  </div>
                </form>

                {transferReceiptImg && (
                  <div className="flex items-center gap-3">
                    <img
                      src={transferReceiptImg}
                      alt="معاينة الإيصال"
                      className="h-24 rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
                    />
                    <button
                      type="button"
                      onClick={() => setTransferReceiptImg('')}
                      className="text-xs text-red-600 font-bold"
                    >
                      إزالة الصورة
                    </button>
                  </div>
                )}

                {paymentTransferRequests.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                    <p className="font-bold">سجل التحويلات المرسلة ({paymentTransferRequests.length})</p>
                    <div className="divide-y divide-slate-100 dark:divide-slate-800">
                      {paymentTransferRequests.map((tr) => (
                        <div key={tr.id} className="py-3 flex flex-wrap items-center justify-between gap-3">
                          <div className="space-y-0.5">
                            <p className="font-bold">
                              {tr.amount} ج.م · شهر {tr.monthKey} ·{' '}
                              <span className="font-mono text-[#C89B3C]">{tr.receiptCode}</span>
                            </p>
                            <p className="text-[11px] text-slate-400">
                              {tr.method === 'vodafone_cash'
                                ? 'فودافون كاش'
                                : tr.method === 'instapay'
                                ? 'إنستاباي'
                                : tr.method === 'bank'
                                ? 'تحويل بنكي'
                                : 'فوري'}
                              {tr.senderPhoneLast4 ? ` · من: ${tr.senderPhoneLast4}` : ''}
                              {tr.transactionRef ? ` · مرجع: ${tr.transactionRef}` : ''}
                            </p>
                            {tr.status === 'rejected' && tr.rejectionReason && (
                              <p className="text-[11px] text-red-500 font-semibold">
                                سبب الرفض: {tr.rejectionReason}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2">
                            {tr.receiptImageDataUrl && (
                              <button
                                type="button"
                                onClick={() => setPreviewTransferReceiptImg(tr.receiptImageDataUrl!)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-2.5 py-1 text-[11px] font-semibold"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>صورة الإيصال</span>
                              </button>
                            )}
                            {tr.status === 'approved' && (
                              <button
                                type="button"
                                onClick={() => setPrintTransferReceipt(tr)}
                                className="inline-flex items-center gap-1 rounded-lg bg-emerald-600 text-white px-2.5 py-1 text-[11px] font-bold"
                              >
                                <Printer className="w-3.5 h-3.5" />
                                <span>إيصال معتمد</span>
                              </button>
                            )}
                            <span
                              className={`font-bold px-2.5 py-1 rounded-lg ${
                                tr.status === 'approved'
                                  ? 'bg-emerald-50 text-emerald-700 dark:bg-emerald-950/30 dark:text-emerald-300'
                                  : tr.status === 'rejected'
                                  ? 'bg-red-50 text-red-600 dark:bg-red-950/30 dark:text-red-300'
                                  : 'bg-amber-50 text-amber-700 dark:bg-amber-950/30 dark:text-amber-300'
                              }`}
                            >
                              {tr.status === 'approved'
                                ? 'معتمد ✓'
                                : tr.status === 'rejected'
                                ? 'مرفوض'
                                : 'قيد المراجعة'}
                            </span>
                          </div>
                        </div>
                      ))}
                    </div>
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 2: EXAMS, REMEDIAL DRILLS & ADAPTIVE SMART TRAINING */}
          {userLink.role === 'student' && studentTab === 'exams_training' && (
            <div className="space-y-6">
              {/* Formal Exams */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <h3 className="text-base font-display font-bold flex items-center gap-2">
                  <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                  <span>الامتحانات الإلكترونية المتاحة لك ({exams.length})</span>
                </h3>
                {exams.length === 0 ? (
                  <p className="text-xs text-slate-400">لا توجد امتحانات منشورة لك حالياً.</p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {exams.map((ex) => {
                      const myAtts = attempts.filter((a) => a.examId === ex.id);
                      const lastDone = myAtts.find((a) => a.status !== 'in_progress');
                      const canStart = myAtts.filter((a) => a.status !== 'in_progress').length < (ex.maxAttempts || 1);
                      const isFocused = Boolean(focusExamId && focusExamId === ex.id);
                      const unlockStatus = isTeacherRunner
                        ? { locked: false, reasons: [] }
                        : evaluateLessonUnlockStatus({
                            rule: ex.unlockRule,
                            requirePaidSubscription: false,
                            videoProgressList: videoProgress,
                            examAttempts: attempts,
                            paymentsSummary: portal.paymentsSummary,
                            monthlyFee: portal.monthlyFee,
                            totalPaid: portal.totalPaid,
                          });
                      return (
                        <div
                          key={ex.id}
                          className={`rounded-xl border p-4 flex flex-col sm:flex-row sm:items-center justify-between gap-3 ${
                            unlockStatus.locked
                              ? 'border-amber-300 bg-amber-50/30 dark:bg-amber-950/10'
                              : isFocused
                              ? 'border-[#C89B3C] ring-2 ring-[#C89B3C]/40 bg-amber-50/40 dark:bg-amber-950/20'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="space-y-1">
                            <div className="flex flex-wrap items-center gap-1.5">
                              {unlockStatus.locked && <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                              <h4 className="font-bold text-sm">{ex.title}</h4>
                              {isFocused && (
                                <span className="text-[10px] font-bold text-[#0A192F] bg-[#D4AF37] px-2 py-0.5 rounded-md">
                                  المختار للتشغيل
                                </span>
                              )}
                            </div>
                            <p className="text-xs text-slate-500 tabular-nums">
                              {ex.subject} · {ex.durationMinutes} دقيقة · {ex.totalMarks} درجة
                            </p>
                            {unlockStatus.locked && (
                              <div className="text-[11px] text-amber-700 dark:text-amber-300 space-y-1 pt-1">
                                {unlockStatus.reasons.map((r, rIdx) => (
                                  <p key={rIdx} className="font-semibold">• {r.label}</p>
                                ))}
                              </div>
                            )}
                            {lastDone && ex.showResultsAfterSubmit && (
                              <p className="text-xs font-bold text-emerald-700 dark:text-emerald-400 mt-1 tabular-nums">
                                نتيجتك: {lastDone.totalScore ?? lastDone.objectiveScore ?? 0} / {ex.totalMarks}
                              </p>
                            )}
                          </div>
                          <div className="flex flex-wrap items-center gap-2 shrink-0">
                            {lastDone && ex.showAnswersToStudents && (
                              <button
                                type="button"
                                onClick={() => setReviewAttempt(lastDone)}
                                className="inline-flex items-center gap-1 rounded-lg border border-slate-300 dark:border-slate-700 px-3 py-1.5 text-xs font-semibold"
                              >
                                <Eye className="w-3.5 h-3.5" />
                                <span>مراجعة الإجابات</span>
                              </button>
                            )}
                            {unlockStatus.locked ? (
                              <button
                                type="button"
                                onClick={() => {
                                  const firstReason = unlockStatus.reasons[0];
                                  if (firstReason?.actionType === 'video') {
                                    const reqVid = videoLessons.find((v) => v.id === firstReason.targetId);
                                    if (reqVid) setActiveVideoLesson(reqVid);
                                    setStudentTab('videos_whiteboard');
                                  } else if (firstReason?.actionType === 'payment') {
                                    setStudentTab('dashboard');
                                    window.setTimeout(() => {
                                      paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                                    }, 150);
                                  } else {
                                    notify('info', firstReason?.label || 'أكمل الشرط المطلوب أولاً.');
                                  }
                                }}
                                className="inline-flex items-center gap-1.5 rounded-xl border border-amber-500 text-amber-700 dark:text-amber-300 px-3.5 py-2 text-xs font-bold"
                              >
                                <Lock className="w-3.5 h-3.5" />
                                <span>مغلق — أكمل الشرط</span>
                              </button>
                            ) : canStart ? (
                              <button
                                type="button"
                                onClick={() => handleStartExam(ex)}
                                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-semibold"
                              >
                                <Play className="w-3.5 h-3.5 text-[#D4AF37]" />
                                <span>ابدأ الامتحان</span>
                              </button>
                            ) : (
                              <span className="text-xs font-semibold text-emerald-600 flex items-center gap-1">
                                <CheckCircle2 className="w-4 h-4" />
                                <span>تم التسليم</span>
                              </span>
                            )}
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Live Quiz Arena (Student Join via PIN) */}
              {!demoShowcaseData && (
                <LiveQuizArena
                  key={selectedStudentId}
                  mode="student"
                  student={{
                    id: selectedStudentId,
                    fullName: portal.fullName,
                    parentName: '',
                    parentPhone: userLink.parentPhone || '',
                    stage: portal.stage,
                    grade: portal.grade,
                    system: portal.system,
                    subjects: portal.subjects,
                    groupIds: portal.groupIds,
                    enrolledAt: '',
                    isArchived: false,
                    createdAt: '',
                  } as Student}
                  onNotify={(msg, type) => notify(type || 'info', msg)}
                  onRefresh={loadPortalData}
                />
              )}

              {/* Remedial Assignments (Closed-Loop) */}
              {remedialList.length > 0 && (
                <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Target className="w-4 h-4 text-[#C89B3C]" />
                    <span>التدريبات العلاجية الموجهة لك ({remedialList.length})</span>
                  </h3>
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {remedialList.map((rem) => (
                      <div key={rem.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex items-center justify-between gap-3">
                        <div>
                          <h4 className="font-bold text-sm">{rem.title}</h4>
                          <p className="text-xs text-slate-500 mt-0.5">
                            {rem.weakLessons.join(' · ')} · {rem.questions.length} أسئلة
                          </p>
                          {rem.status === 'completed' && typeof rem.postScorePct === 'number' && (
                            <p className="text-xs font-bold text-emerald-600 mt-1 tabular-nums">
                              نتيجة العلاج: {rem.postScorePct}% (كان {rem.preScorePct}%)
                            </p>
                          )}
                        </div>
                        {rem.status === 'assigned' ? (
                          <button
                            type="button"
                            onClick={() => {
                              setActiveRemedial(rem);
                              setRemedialAnswers({});
                              setRemedialSubmittedScore(null);
                            }}
                            className="inline-flex items-center gap-1.5 rounded-xl bg-[#C89B3C] text-[#0A192F] px-3.5 py-2 text-xs font-bold shrink-0"
                          >
                            <Play className="w-3.5 h-3.5" />
                            <span>حل التدريب</span>
                          </button>
                        ) : (
                          <span className="text-xs font-bold text-emerald-600">مكتمل ✓</span>
                        )}
                      </div>
                    ))}
                  </div>
                </div>
              )}

              {/* Adaptive Smart Training Hub */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Sparkles className="w-4 h-4 text-[#C89B3C]" />
                    <span>مركز التدريب الذكي التكيفي</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    يتدرج معك تلقائياً حسب مستواك ويتجنب الأسئلة التي تدربت عليها مسبقاً مع شرح فوري بعد كل سؤال
                  </p>
                </div>

                {adaptiveQuestions.length === 0 ? (
                  <div className="space-y-4">
                    <div className="grid grid-cols-1 sm:grid-cols-3 gap-3 text-xs">
                      {[
                        { id: 'daily' as const, title: 'تدريب يومي سريع', desc: '5 أسئلة متنوعة لتنشيط مستواك' },
                        { id: 'weakness' as const, title: 'علاج نقاط الضعف', desc: 'يركز على أقل الدروس إتقاناً لديك' },
                        { id: 'lesson' as const, title: 'تدريب حسب الدرس', desc: 'تحدد اسم الدرس وتتدرب عليه' },
                      ].map((m) => (
                        <button
                          key={m.id}
                          type="button"
                          onClick={() => setAdaptiveMode(m.id)}
                          className={`rounded-xl border p-3.5 text-right transition-colors ${
                            adaptiveMode === m.id
                              ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <p className="font-bold text-sm">{m.title}</p>
                          <p className="text-slate-500 mt-1">{m.desc}</p>
                        </button>
                      ))}
                    </div>

                    <div className="flex flex-wrap items-center gap-3">
                      <select
                        value={adaptiveSubject}
                        onChange={(e) => setAdaptiveSubject(e.target.value)}
                        className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                      >
                        {portal.subjects.map((sub) => (
                          <option key={sub} value={sub}>{sub}</option>
                        ))}
                      </select>
                      {adaptiveMode === 'lesson' && (
                        <input
                          type="text"
                          value={adaptiveLesson}
                          onChange={(e) => setAdaptiveLesson(e.target.value)}
                          placeholder="اكتب اسم الدرس المطلوب..."
                          className="flex-1 min-w-[200px] rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2 text-xs"
                        />
                      )}
                      <button
                        type="button"
                        disabled={loadingAdaptive}
                        onClick={handleStartAdaptiveDrill}
                        className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-60"
                      >
                        <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                        <span>{loadingAdaptive ? 'جاري تجهيز التدريب...' : 'ابدأ التدريب الذكي'}</span>
                      </button>
                    </div>
                  </div>
                ) : adaptiveDone !== null ? (
                  <div className="rounded-xl border border-emerald-300 bg-emerald-50/60 dark:bg-emerald-950/20 p-6 text-center space-y-3">
                    <p className="text-xl font-display font-bold text-emerald-700 dark:text-emerald-300 tabular-nums">
                      أتممت التدريب الذكي بنسبة {adaptiveDone}%
                    </p>
                    <p className="text-xs text-slate-600 dark:text-slate-300">
                      أعلى مستوى صعوبة وصلت إليه:{' '}
                      {adaptiveLevel === 'hard' ? 'صعب' : adaptiveLevel === 'medium' ? 'متوسط' : 'سهل'} · تتابع صحيح: {adaptiveStreak}
                    </p>
                    <button
                      type="button"
                      onClick={() => {
                        setAdaptiveQuestions([]);
                        setAdaptiveDone(null);
                      }}
                      className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold"
                    >
                      بدء جلسة تدريب جديدة
                    </button>
                  </div>
                ) : (
                  (() => {
                    const q = adaptiveQuestions[adaptiveIdx];
                    const isRight =
                      adaptiveRevealed &&
                      normalizeArabicCompare(adaptiveSelected) === normalizeArabicCompare(q.correctAnswer);
                    return (
                      <div className="rounded-xl border border-slate-200 dark:border-slate-800 p-5 space-y-4">
                        <div className="flex flex-wrap items-center justify-between gap-2 text-xs text-slate-500">
                          <span className="font-bold tabular-nums">
                            سؤال {adaptiveIdx + 1} من {adaptiveQuestions.length}
                          </span>
                          <span>
                            المستوى المتكيف: {adaptiveLevel === 'hard' ? 'صعب' : adaptiveLevel === 'medium' ? 'متوسط' : 'سهل'} · تتابع الإجابات: {adaptiveStreak}
                          </span>
                        </div>
                        <p className="text-sm font-bold">{q.prompt}</p>
                        <div className="space-y-2">
                          {(q.options || ['صواب', 'خطأ']).map((opt, idx) => (
                            <label
                              key={idx}
                              className={`flex items-center gap-2.5 p-3 rounded-xl border text-xs cursor-pointer ${
                                adaptiveSelected === opt
                                  ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20 font-semibold'
                                  : 'border-slate-200 dark:border-slate-800'
                              }`}
                            >
                              <input
                                type="radio"
                                disabled={adaptiveRevealed}
                                name="adaptive_q"
                                checked={adaptiveSelected === opt}
                                onChange={() => setAdaptiveSelected(opt)}
                              />
                              <span>{opt}</span>
                            </label>
                          ))}
                        </div>

                        {adaptiveRevealed && (
                          <div className={`p-3.5 rounded-xl text-xs space-y-1 ${isRight ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/25 dark:text-emerald-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-300'}`}>
                            <p className="font-bold">
                              {isRight ? 'إجابة صحيحة! أحسنت' : `الإجابة الصحيحة: ${q.correctAnswer}`}
                            </p>
                            {q.explanation && <p>{q.explanation}</p>}
                          </div>
                        )}

                        <div className="flex justify-end gap-2">
                          {!adaptiveRevealed ? (
                            <button
                              type="button"
                              disabled={!adaptiveSelected}
                              onClick={handleCheckAdaptiveAnswer}
                              className="rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold disabled:opacity-50"
                            >
                              تحقق من الإجابة
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={handleNextAdaptiveQuestion}
                              className="rounded-xl bg-[#C89B3C] text-[#0A192F] px-5 py-2 text-xs font-bold"
                            >
                              {adaptiveIdx + 1 < adaptiveQuestions.length ? 'السؤال التالي' : 'إنهاء التدريب واحتساب النقاط'}
                            </button>
                          )}
                        </div>
                      </div>
                    );
                  })()
                )}
              </div>

              {/* Smart Cross-Exam Revision Plan & Cumulative Test */}
              <div className="rounded-2xl border border-[#C89B3C]/50 bg-white dark:bg-[#0D1B30] p-6 space-y-5">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-display font-bold flex items-center gap-2">
                      <Target className="w-4 h-4 text-[#C89B3C]" />
                      <span>خطة المراجعة الذكية للأخطاء السابقة</span>
                    </h3>
                    <p className="text-xs text-slate-400 mt-0.5">
                      يجمع مساعد جوجل كافة أخطائك عبر الامتحانات السابقة ({collectedWrongQuestions.length} خطأ مسجلاً) ويصمم خطة علاجية واختباراً تجميعياً مخصصاً لتقوية نقاط الضعف
                    </p>
                  </div>
                </div>

                <div className="flex flex-wrap items-center gap-3 text-xs">
                  <select
                    value={revisionSubject}
                    onChange={(e) => setRevisionSubject(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    {portal.subjects.map((sub) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                  <select
                    value={revisionCount}
                    onChange={(e) => setRevisionCount(Number(e.target.value))}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    <option value={6}>6 أسئلة تجميعية</option>
                    <option value={10}>10 أسئلة تجميعية</option>
                    <option value={12}>12 سؤالاً تجميعياً</option>
                  </select>
                  <button
                    type="button"
                    disabled={loadingRevisionPlan}
                    onClick={handleGenerateSmartRevisionPlan}
                    className="inline-flex items-center gap-2 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold disabled:opacity-60"
                  >
                    <Sparkles className="w-4 h-4 text-[#D4AF37]" />
                    <span>{loadingRevisionPlan ? 'جاري بناء خطة المراجعة والاختبار...' : 'أنشئ خطتي واختباري التجميعي'}</span>
                  </button>
                </div>

                {revisionPlan && (
                  <div className="space-y-4 pt-3 border-t border-slate-200 dark:border-slate-800">
                    <div className="rounded-xl bg-amber-50/50 dark:bg-amber-950/20 border border-[#C89B3C]/40 p-4 space-y-2 text-xs">
                      <p className="font-bold text-sm text-[#0A192F] dark:text-[#D4AF37]">{revisionPlan.examTitle}</p>
                      <p className="leading-relaxed">{revisionPlan.diagnosis}</p>
                      <p className="font-semibold text-emerald-700 dark:text-emerald-300">
                        نصيحة الإتقان: {revisionPlan.masteryAdvice}
                      </p>
                    </div>

                    <div className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                      {revisionPlan.revisionSteps.map((step) => (
                        <div key={step.stepNumber} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1">
                          <p className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                            الخطوة {step.stepNumber}: {step.focusTopic}
                          </p>
                          <p className="text-slate-600 dark:text-slate-300 leading-relaxed">{step.explanation}</p>
                          <p className="text-[11px] text-emerald-700 dark:text-emerald-400 font-semibold">
                            تدريب عملي: {step.practiceTip}
                          </p>
                        </div>
                      ))}
                    </div>

                    <div className="space-y-3 pt-2">
                      <div className="flex items-center justify-between">
                        <h4 className="font-display font-bold text-sm">
                          الاختبار التجميعي المخصص ({revisionPlan.questions.length} أسئلة)
                        </h4>
                        {revisionSubmittedScore !== null && (
                          <span className="font-bold text-sm text-emerald-600 tabular-nums">
                            النتيجة: {revisionSubmittedScore}%
                          </span>
                        )}
                      </div>
                      {revisionPlan.questions.map((q, qIdx) => {
                        const ans = revisionAnswers[qIdx] || '';
                        const isRight =
                          revisionSubmittedScore !== null &&
                          normalizeArabicCompare(ans) === normalizeArabicCompare(q.correctAnswer);
                        return (
                          <div key={qIdx} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 space-y-2 text-xs">
                            <p className="font-bold text-sm">
                              س{qIdx + 1}: {q.prompt}
                            </p>
                            {q.options && q.options.length > 0 ? (
                              <div className="space-y-1.5">
                                {q.options.map((opt, oIdx) => (
                                  <label
                                    key={oIdx}
                                    className={`flex items-center gap-2 p-2.5 rounded-lg border cursor-pointer ${
                                      ans === opt
                                        ? 'border-[#C89B3C] bg-amber-50/40 dark:bg-amber-950/20 font-semibold'
                                        : 'border-slate-200 dark:border-slate-800'
                                    }`}
                                  >
                                    <input
                                      type="radio"
                                      disabled={revisionSubmittedScore !== null}
                                      name={`rev_q_${qIdx}`}
                                      checked={ans === opt}
                                      onChange={() => setRevisionAnswers((prev) => ({ ...prev, [qIdx]: opt }))}
                                    />
                                    <span>{opt}</span>
                                  </label>
                                ))}
                              </div>
                            ) : (
                              <input
                                type="text"
                                disabled={revisionSubmittedScore !== null}
                                value={ans}
                                onChange={(e) => setRevisionAnswers((prev) => ({ ...prev, [qIdx]: e.target.value }))}
                                placeholder="اكتب إجابتك..."
                                className="w-full rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                              />
                            )}
                            {revisionSubmittedScore !== null && (
                              <div className={`p-2.5 rounded-lg ${isRight ? 'bg-emerald-50 text-emerald-800 dark:bg-emerald-950/25 dark:text-emerald-300' : 'bg-amber-50 text-amber-900 dark:bg-amber-950/25 dark:text-amber-300'}`}>
                                <p className="font-bold">الصواب: {q.correctAnswer}</p>
                                {q.explanation && <p className="mt-0.5">{q.explanation}</p>}
                              </div>
                            )}
                          </div>
                        );
                      })}
                      {revisionSubmittedScore === null && (
                        <button
                          type="button"
                          onClick={handleSubmitRevisionQuiz}
                          className="w-full rounded-xl bg-[#C89B3C] text-[#0A192F] py-3 text-xs font-bold"
                        >
                          تصحيح الاختبار التجميعي واحتساب النقاط
                        </button>
                      )}
                    </div>
                  </div>
                )}
              </div>

              {/* Handwritten Homework Photo Submission & Feedback */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Camera className="w-4 h-4 text-[#C89B3C]" />
                    <span>تسليم الواجبات المصورة والمكتوبة بخط اليد</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    صوّر ورقة واجبك وارفعها للأستاذ ليتم مراجعتها وتصحيحها ورصد الدرجة ونقاط التميز
                  </p>
                </div>

                <form onSubmit={handleSubmitHomework} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <input
                    type="text"
                    required
                    value={hwTitle}
                    onChange={(e) => setHwTitle(e.target.value)}
                    placeholder="عنوان الواجب (مثال: واجب النحو - درس النعت)"
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                  <select
                    value={hwSubject}
                    onChange={(e) => setHwSubject(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    {portal.subjects.map((s) => (
                      <option key={s} value={s}>{s}</option>
                    ))}
                  </select>
                  <textarea
                    rows={2}
                    value={hwTextAnswer}
                    onChange={(e) => setHwTextAnswer(e.target.value)}
                    placeholder="إجابة نصية أو ملاحظات إضافية (اختياري)"
                    className="md:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-2.5"
                  />
                  <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                    <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold">
                      <Camera className="w-4 h-4 text-[#C89B3C]" />
                      <span>{hwImageDataUrl ? 'تم إرفاق صورة الواجب ✓ (تغيير)' : 'تصوير أو رفع ورقة الواجب'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        capture="environment"
                        onChange={handleHomeworkPhotoChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submittingHw}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{submittingHw ? 'جاري الإرسال...' : 'إرسال الواجب للأستاذ'}</span>
                    </button>
                  </div>
                </form>

                {hwImageDataUrl && (
                  <img
                    src={hwImageDataUrl}
                    alt="معاينة الواجب"
                    className="max-h-48 rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
                  />
                )}

                {homeworkList.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2 text-xs">
                    <p className="font-bold">واجباتك المرسلة ({homeworkList.length})</p>
                    {homeworkList.map((hw) => (
                      <div
                        key={hw.id}
                        className="rounded-xl border border-slate-200 dark:border-slate-800 p-3 flex flex-wrap items-center justify-between gap-2"
                      >
                        <div>
                          <p className="font-bold">{hw.title} · <span className="text-slate-400">{hw.subject}</span></p>
                          <p className="text-slate-500 font-mono text-[11px]">{hw.createdAt.slice(0, 10)}</p>
                          {hw.teacherFeedback && (
                            <p className="text-emerald-700 dark:text-emerald-400 mt-1">{hw.teacherFeedback}</p>
                          )}
                        </div>
                        <span className="font-bold tabular-nums">
                          {hw.status === 'reviewed'
                            ? `${hw.score ?? 0} / ${hw.maxScore ?? 10}`
                            : 'بانتظار مراجعة الأستاذ'}
                        </span>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 3: MY EDUCATIONAL LIBRARY & INTERACTIVE ACTIVITIES */}
          {userLink.role === 'student' && studentTab === 'library_activities' && (
            <div className="space-y-6">
              {/* Student Educational Library */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-3">
                  <div>
                    <h3 className="text-base font-display font-bold flex items-center gap-2">
                      <BookOpen className="w-4 h-4 text-[#C89B3C]" />
                      <span>مكتبتي التعليمية ({filteredSharedLibrary.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400">الملخصات والمذكرات التي أتاحها لك الأستاذ أحمد أبو</p>
                  </div>
                  <div className="flex flex-wrap items-center gap-2 text-xs">
                    <div className="relative">
                      <Search className="w-3.5 h-3.5 text-slate-400 absolute right-2.5 top-2.5" />
                      <input
                        type="text"
                        value={libSearch}
                        onChange={(e) => setLibSearch(e.target.value)}
                        placeholder="بحث في المكتبة..."
                        className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 pr-8 pl-2.5 py-1.5"
                      />
                    </div>
                    <select
                      value={libSubjectFilter}
                      onChange={(e) => setLibSubjectFilter(e.target.value)}
                      className="rounded-lg border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-2.5 py-1.5"
                    >
                      <option value="">كل المواد</option>
                      {portal.subjects.map((sub) => (
                        <option key={sub} value={sub}>{sub}</option>
                      ))}
                    </select>
                    <label className="inline-flex items-center gap-1.5 cursor-pointer font-semibold">
                      <input
                        type="checkbox"
                        checked={libSavedOnly}
                        onChange={(e) => setLibSavedOnly(e.target.checked)}
                      />
                      <span>المحفوظة فقط</span>
                    </label>
                  </div>
                </div>

                {filteredSharedLibrary.length === 0 ? (
                  <p className="text-xs text-slate-400 text-center py-6">
                    لا توجد مصادر متاحة من الأستاذ لهذه الفئة حالياً.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {filteredSharedLibrary.map((item) => {
                      const isSaved = (achievements?.savedLibraryIds || []).includes(item.id);
                      return (
                        <div key={item.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-4 flex flex-col justify-between gap-3">
                          <div>
                            <div className="flex items-center justify-between text-[11px] text-slate-400">
                              <span>{item.subject}</span>
                              <span>{item.contentType}</span>
                            </div>
                            <h4 className="font-bold text-sm mt-1">{item.title}</h4>
                            {(item.unit || item.lesson) && (
                              <p className="text-[11px] text-slate-500 mt-0.5">
                                {item.unit} {item.lesson ? `— ${item.lesson}` : ''}
                              </p>
                            )}
                            <p className="text-xs text-slate-500 mt-2 line-clamp-3">{item.extractedText}</p>
                          </div>
                          <div className="flex items-center justify-between pt-2 border-t border-slate-100 dark:border-slate-800 text-xs">
                            <button
                              type="button"
                              onClick={() => setReadingItem(item)}
                              className="inline-flex items-center gap-1 font-bold text-[#0A192F] dark:text-[#D4AF37]"
                            >
                              <Eye className="w-3.5 h-3.5" />
                              <span>قراءة كاملة</span>
                            </button>
                            <button
                              type="button"
                              onClick={() => handleToggleLibraryBookmark(item.id)}
                              className={`inline-flex items-center gap-1 ${isSaved ? 'text-[#C89B3C] font-bold' : 'text-slate-400'}`}
                            >
                              <Bookmark className="w-3.5 h-3.5" />
                              <span>{isSaved ? 'محفوظ' : 'حفظ'}</span>
                            </button>
                          </div>
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>

              {/* Interactive Curriculum Activities Hub */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-display font-bold flex items-center gap-2">
                      <Compass className="w-4 h-4 text-[#C89B3C]" />
                      <span>الأنشطة التفاعلية والخرائط والتسلسل الزمني</span>
                    </h3>
                    <p className="text-xs text-slate-400">أنشطة مرتبطة بالمنهج لاكتساب النقاط والشارات</p>
                  </div>
                  <label className="inline-flex items-center gap-1.5 text-xs font-semibold cursor-pointer">
                    <input
                      type="checkbox"
                      checked={showAllActivities}
                      onChange={(e) => setShowAllActivities(e.target.checked)}
                    />
                    <span>عرض أنشطة جميع الصفوف</span>
                  </label>
                </div>

                <InteractiveActivitiesHub
                  activities={visibleActivities}
                  completedActivityIds={achievements?.completedActivityIds || []}
                  onCompleteActivity={handleCompleteInteractiveActivity}
                  notify={notify}
                />
              </div>

              {/* Ask the Teacher Q&A Inbox */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <MessageSquare className="w-4 h-4 text-[#C89B3C]" />
                    <span>اسأل الأستاذ — استفسارات المنهج المباشرة</span>
                  </h3>
                  <p className="text-xs text-slate-400 mt-0.5">
                    أرسل أي سؤال يقف أمامك في المذاكرة (مع إمكانية إرفاق صورة) ليصلك رد الأستاذ أحمد أبو مباشرة
                  </p>
                </div>

                <form onSubmit={handleSubmitStudentQuestion} className="grid grid-cols-1 md:grid-cols-2 gap-3 text-xs">
                  <select
                    value={askSubject}
                    onChange={(e) => setAskSubject(e.target.value)}
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  >
                    {portal.subjects.map((sub) => (
                      <option key={sub} value={sub}>{sub}</option>
                    ))}
                  </select>
                  <input
                    type="text"
                    value={askLesson}
                    onChange={(e) => setAskLesson(e.target.value)}
                    placeholder="اسم الدرس أو الوحدة (اختياري)"
                    className="rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 px-3 py-2"
                  />
                  <textarea
                    rows={3}
                    required
                    value={askText}
                    onChange={(e) => setAskText(e.target.value)}
                    placeholder="اكتب سؤالك بالتفصيل للأستاذ..."
                    className="md:col-span-2 rounded-xl border border-slate-300 dark:border-slate-700 bg-white dark:bg-slate-900 p-3"
                  />
                  <div className="md:col-span-2 flex flex-wrap items-center justify-between gap-3">
                    <label className="cursor-pointer inline-flex items-center gap-2 rounded-xl border border-slate-300 dark:border-slate-700 px-4 py-2 font-semibold">
                      <Camera className="w-4 h-4 text-[#C89B3C]" />
                      <span>{askImageDataUrl ? 'تم إرفاق صورة السؤال ✓ (تغيير)' : 'إرفاق صورة للسؤال (اختياري)'}</span>
                      <input
                        type="file"
                        accept="image/*"
                        onChange={handleAskPhotoChange}
                        className="hidden"
                      />
                    </label>
                    <button
                      type="submit"
                      disabled={submittingAsk}
                      className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 font-bold disabled:opacity-50"
                    >
                      <Send className="w-3.5 h-3.5 text-[#D4AF37]" />
                      <span>{submittingAsk ? 'جاري الإرسال...' : 'إرسال السؤال للأستاذ'}</span>
                    </button>
                  </div>
                </form>

                {askImageDataUrl && (
                  <img
                    src={askImageDataUrl}
                    alt="معاينة صورة السؤال"
                    className="max-h-40 rounded-xl border border-slate-200 dark:border-slate-800 object-contain"
                  />
                )}

                {studentQuestions.length > 0 && (
                  <div className="pt-3 border-t border-slate-100 dark:border-slate-800 space-y-2.5 text-xs">
                    <p className="font-bold">أسئلتك المرسلة ({studentQuestions.length})</p>
                    {studentQuestions.map((sq) => (
                      <div key={sq.id} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-2">
                        <div className="flex flex-wrap items-center justify-between gap-2">
                          <span className="font-bold text-[#0A192F] dark:text-[#D4AF37]">
                            {sq.subject} {sq.lesson ? `· ${sq.lesson}` : ''}
                          </span>
                          <span className={`font-bold ${sq.status === 'answered' ? 'text-emerald-600' : 'text-amber-600'}`}>
                            {sq.status === 'answered' ? 'تمت الإجابة ✓' : 'بانتظار رد الأستاذ'}
                          </span>
                        </div>
                        <p className="text-slate-700 dark:text-slate-200">{sq.questionText}</p>
                        {sq.teacherAnswer && (
                          <div className="rounded-lg bg-emerald-50/70 dark:bg-emerald-950/20 border border-emerald-200 dark:border-emerald-900/40 p-2.5 text-emerald-900 dark:text-emerald-200">
                            <strong className="block mb-0.5">رد الأستاذ أحمد أبو:</strong>
                            <p className="whitespace-pre-wrap">{sq.teacherAnswer}</p>
                          </div>
                        )}
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB: VIDEO LESSONS STUDIO & LIVE SMART WHITEBOARD */}
          {userLink.role === 'student' && studentTab === 'videos_whiteboard' && (
            <div className="space-y-6">
              {activeWhiteboard && (
                <div className="rounded-2xl border-2 border-[#C89B3C] bg-white dark:bg-[#0D1B30] p-4 shadow-lg">
                  <LiveWhiteboardViewer
                    boardId={activeWhiteboard.id}
                    initialBoard={activeWhiteboard}
                    onClose={() => setActiveWhiteboard(null)}
                  />
                </div>
              )}

              {activeVideoLesson && (
                <ProtectedVideoPlayer
                  lesson={activeVideoLesson}
                  studentId={selectedStudentId}
                  studentUid={userUid}
                  viewerName={portal.fullName}
                  viewerCode={selectedStudentId.slice(-6)}
                  viewerPhone={userLink.parentPhone}
                  existingProgress={videoProgress.find((p) => p.videoId === activeVideoLesson.id)}
                  linkedWhiteboard={
                    whiteboards.find((w) => w.id === activeVideoLesson.whiteboardId) || null
                  }
                  linkedLibraryItems={sharedLibrary.filter((it) =>
                    (activeVideoLesson.attachmentLibraryIds || []).includes(it.id)
                  )}
                  linkedExams={exams.filter(
                    (ex) =>
                      ex.linkedVideoId === activeVideoLesson.id ||
                      ex.unlockRule?.requireVideoId === activeVideoLesson.id
                  )}
                  readOnlyDemo={Boolean(demoShowcaseData)}
                  onProgressUpdated={(prog) =>
                    setVideoProgress((prev) => [prog, ...prev.filter((p) => p.id !== prog.id)])
                  }
                  onOpenWhiteboard={(wbId) => {
                    const found = whiteboards.find((w) => w.id === wbId);
                    if (found) setActiveWhiteboard(found);
                  }}
                  onOpenExam={(exId) => {
                    const found = exams.find((ex) => ex.id === exId);
                    setStudentTab('exams_training');
                    if (found) void handleStartExam(found);
                  }}
                  onOpenLibraryItem={(item) => setReadingItem(item)}
                  onClose={() => setActiveVideoLesson(null)}
                />
              )}

              {/* Shared & Live Smart Whiteboards */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div className="flex flex-wrap items-center justify-between gap-2">
                  <div>
                    <h3 className="text-base font-display font-bold flex items-center gap-2">
                      <PenTool className="w-4 h-4 text-[#C89B3C]" />
                      <span>السبورة الذكية والشرح المباشر ({whiteboards.length})</span>
                    </h3>
                    <p className="text-xs text-slate-400">
                      تابع كتابة الأستاذ ورسوماته لحظياً أثناء الحصة أو راجع السبورات المحفوظة لاحقاً
                    </p>
                  </div>
                </div>

                {whiteboards.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    لا توجد سبورات تفاعلية منشورة لصفك حالياً.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {whiteboards.map((wb) => (
                      <div
                        key={wb.id}
                        className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                          wb.isLive
                            ? 'border-red-400 bg-red-50/30 dark:bg-red-950/15'
                            : 'border-slate-200 dark:border-slate-800'
                        }`}
                      >
                        <div className="space-y-1">
                          <div className="flex items-center justify-between gap-2 text-[11px]">
                            <span className="font-bold text-[#C89B3C]">{wb.subject}</span>
                            {wb.isLive ? (
                              <span className="inline-flex items-center gap-1 rounded bg-red-600 text-white px-2 py-0.5 font-bold animate-pulse">
                                <Radio className="w-3 h-3" />
                                <span>مباشر الآن</span>
                              </span>
                            ) : (
                              <span className="text-slate-400 font-mono">
                                {wb.pages.length} صفحات
                              </span>
                            )}
                          </div>
                          <h4 className="font-bold text-sm">{wb.title}</h4>
                          {wb.description && <p className="text-[11px] text-slate-500">{wb.description}</p>}
                        </div>
                        <button
                          type="button"
                          onClick={() => setActiveWhiteboard(wb)}
                          className="w-full rounded-xl bg-[#0A192F] text-white py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                        >
                          <PenTool className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>{wb.isLive ? 'انضم للبث المباشر للسبورة' : 'فتح ومراجعة السبورة'}</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Protected Video Lessons */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <div>
                  <h3 className="text-base font-display font-bold flex items-center gap-2">
                    <Video className="w-4 h-4 text-[#C89B3C]" />
                    <span>مكتبة الحصص المصورة المحمية ({videoLessons.length})</span>
                  </h3>
                  <p className="text-xs text-slate-400">
                    شاهد الحصص المسجلة بالعلامة المائية وسجّل تقدمك تلقائياً لفتح الاختبارات والمستويات التالية
                  </p>
                </div>

                {videoLessons.length === 0 ? (
                  <p className="text-xs text-slate-400 py-4 text-center">
                    لا توجد حصص فيديو منشورة لموادك حالياً.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 lg:grid-cols-3 gap-4">
                    {videoLessons.map((vid) => {
                      const prog = videoProgress.find((p) => p.videoId === vid.id);
                      const pct = prog ? Math.round(prog.percentWatched) : 0;
                      const unlockStatus = isTeacherRunner
                        ? { locked: false, reasons: [] }
                        : evaluateLessonUnlockStatus({
                            rule: vid.unlockRule,
                            requirePaidSubscription: vid.requirePaidSubscription,
                            videoProgressList: videoProgress,
                            examAttempts: attempts,
                            paymentsSummary: portal.paymentsSummary,
                            monthlyFee: portal.monthlyFee,
                            totalPaid: portal.totalPaid,
                          });
                      return (
                        <div
                          key={vid.id}
                          className={`rounded-xl border p-4 flex flex-col justify-between gap-3 ${
                            unlockStatus.locked
                              ? 'border-amber-300 bg-amber-50/30 dark:bg-amber-950/10'
                              : 'border-slate-200 dark:border-slate-800'
                          }`}
                        >
                          <div className="space-y-1.5">
                            <div className="flex items-center justify-between text-[11px]">
                              <span className="font-bold text-[#C89B3C]">{vid.subject}</span>
                              <span className="text-slate-400 font-mono">{vid.durationMinutes} د</span>
                            </div>
                            <h4 className="font-bold text-sm flex items-center gap-1.5">
                              {unlockStatus.locked && <Lock className="w-3.5 h-3.5 text-amber-600 shrink-0" />}
                              <span>{vid.title}</span>
                            </h4>
                            {vid.unit && <p className="text-[11px] text-slate-500">{vid.unit}{vid.lesson ? ` — ${vid.lesson}` : ''}</p>}
                            {vid.description && (
                              <p className="text-xs text-slate-500 line-clamp-2">{vid.description}</p>
                            )}

                            {!unlockStatus.locked && (
                              <div className="space-y-1 pt-1">
                                <div className="flex justify-between text-[11px]">
                                  <span className="text-slate-400">نسبة المشاهدة</span>
                                  <span className="font-bold text-emerald-600 tabular-nums">
                                    {pct}% {prog?.completed ? '· مكتملة ✓' : ''}
                                  </span>
                                </div>
                                <div className="h-1.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                                  <div className="h-full bg-emerald-600 rounded-full" style={{ width: `${pct}%` }} />
                                </div>
                              </div>
                            )}

                            {unlockStatus.locked && (
                              <div className="rounded-lg bg-amber-100/70 dark:bg-amber-950/40 p-2 text-[11px] text-amber-800 dark:text-amber-200 space-y-1">
                                {unlockStatus.reasons.map((r, idx) => (
                                  <p key={idx} className="font-semibold">• {r.label}</p>
                                ))}
                              </div>
                            )}
                          </div>

                          {unlockStatus.locked ? (
                            <button
                              type="button"
                              onClick={() => {
                                const first = unlockStatus.reasons[0];
                                if (first?.actionType === 'payment') {
                                  setStudentTab('dashboard');
                                  window.setTimeout(() => {
                                    paymentSectionRef.current?.scrollIntoView({ behavior: 'smooth' });
                                  }, 150);
                                } else if (first?.actionType === 'exam') {
                                  setStudentTab('exams_training');
                                } else if (first?.actionType === 'video' && first.targetId) {
                                  const reqV = videoLessons.find((x) => x.id === first.targetId);
                                  if (reqV) setActiveVideoLesson(reqV);
                                }
                              }}
                              className="w-full rounded-xl border border-amber-500 text-amber-700 dark:text-amber-300 py-2 text-xs font-bold"
                            >
                              مغلق — انتقل لإكمال الشرط
                            </button>
                          ) : (
                            <button
                              type="button"
                              onClick={() => setActiveVideoLesson(vid)}
                              className="w-full rounded-xl bg-[#0A192F] text-white py-2 text-xs font-bold flex items-center justify-center gap-1.5"
                            >
                              <Play className="w-3.5 h-3.5 text-[#D4AF37]" />
                              <span>{pct > 0 ? 'متابعة المشاهدة بالمشغل المحمي' : 'بدء مشاهدة الحصة'}</span>
                            </button>
                          )}
                        </div>
                      );
                    })}
                  </div>
                )}
              </div>
            </div>
          )}

          {/* TAB 4: MOTIVATION, BADGES & CERTIFICATES (ZERO PEER LEADERBOARD!) */}
          {userLink.role === 'student' && studentTab === 'achievements' && achievements && (
            <div className="space-y-6">
              <div className="grid grid-cols-1 sm:grid-cols-3 gap-4">
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-[#0A192F] text-[#D4AF37] flex items-center justify-center">
                    <Award className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">رصيد نقاط التميز</p>
                    <p className="text-2xl font-display font-bold tabular-nums">{achievements.points} نقطة</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 flex items-center gap-4">
                  <div className="w-12 h-12 rounded-2xl bg-amber-500/15 text-[#C89B3C] flex items-center justify-center">
                    <Flame className="w-6 h-6" />
                  </div>
                  <div>
                    <p className="text-xs text-slate-500">سلسلة الاستمرار</p>
                    <p className="text-2xl font-display font-bold tabular-nums">{achievements.streakDays} جلسات</p>
                  </div>
                </div>
                <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-5 space-y-2">
                  <div className="flex justify-between text-xs font-bold">
                    <span>الهدف الأسبوعي</span>
                    <span className="tabular-nums">
                      {achievements.weeklyCompletedSessions} / {achievements.weeklyGoalSessions}
                    </span>
                  </div>
                  <div className="h-2.5 rounded-full bg-slate-100 dark:bg-slate-800 overflow-hidden">
                    <div
                      className="h-full bg-emerald-600 rounded-full"
                      style={{
                        width: `${Math.min(
                          100,
                          Math.round(
                            (achievements.weeklyCompletedSessions / Math.max(1, achievements.weeklyGoalSessions)) * 100
                          )
                        )}%`,
                      }}
                    />
                  </div>
                </div>
              </div>

              {/* Fair Group Competition Leaderboard & Personal Excellence Rewards */}
              <ExcellenceLeaderboardPanel
                mode="student"
                groups={groups}
                groupLeaderboard={groupLeaderboard}
                rewardStoreItems={rewardStoreItems}
                rewardRedemptions={rewardRedemptions}
                studentId={selectedStudentId}
                studentName={portal.fullName}
                studentUid={userUid}
                studentPoints={achievements.points}
                studentGroupIds={portal.groupIds}
                studentRecentRewards={achievements.recentRewards || []}
                hideRankingFromStudents={hideRankingFromStudents}
                onRefresh={loadPortalData}
                notify={notify}
              />

              {/* Badges */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <h3 className="text-base font-display font-bold">الشارات المكتسبة ({achievements.earnedBadges.length})</h3>
                {achievements.earnedBadges.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    أكمل تدريباً ذكياً أو نشاطاً تفاعلياً أو تدريبًا علاجياً للحصول على شارتك الأولى!
                  </p>
                ) : (
                  <div className="grid grid-cols-1 sm:grid-cols-2 lg:grid-cols-3 gap-3">
                    {achievements.earnedBadges.map((b) => (
                      <div key={b.id} className="rounded-xl border border-[#C89B3C]/40 bg-amber-50/30 dark:bg-amber-950/10 p-4 space-y-1">
                        <p className="font-bold text-sm text-[#0A192F] dark:text-[#D4AF37]">🏅 {b.title}</p>
                        <p className="text-xs text-slate-600 dark:text-slate-300">{b.description}</p>
                        <p className="text-[11px] text-slate-400 font-mono">{b.earnedAt.slice(0, 10)}</p>
                      </div>
                    ))}
                  </div>
                )}
              </div>

              {/* Appreciation Certificates */}
              <div className="rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 space-y-4">
                <h3 className="text-base font-display font-bold">شهادات التقدير ({achievements.certificates.length})</h3>
                {achievements.certificates.length === 0 ? (
                  <p className="text-xs text-slate-400">
                    اجمع 100 نقطة من التدريبات والأنشطة لتُفتح لك شهادة التقدير الرسمية القابلة للطباعة.
                  </p>
                ) : (
                  <div className="grid grid-cols-1 md:grid-cols-2 gap-4">
                    {achievements.certificates.map((cert) => (
                      <div key={cert.id} className="rounded-xl border border-[#C89B3C] p-5 flex items-center justify-between gap-3">
                        <div>
                          <p className="font-display font-bold text-sm">{cert.title}</p>
                          <p className="text-xs text-slate-500 mt-1">{cert.reason}</p>
                          <p className="text-[11px] text-slate-400 mt-1 font-mono">{cert.issuedAt.slice(0, 10)}</p>
                        </div>
                        <button
                          type="button"
                          onClick={() => setPrintCert(cert)}
                          className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3.5 py-2 text-xs font-bold shrink-0"
                        >
                          <Printer className="w-3.5 h-3.5 text-[#D4AF37]" />
                          <span>عرض وطباعة</span>
                        </button>
                      </div>
                    ))}
                  </div>
                )}
              </div>
            </div>
          )}
        </>
      )}

      {/* Review Exam Answers Modal (only if showAnswersToStudents == true) */}
      {reviewAttempt && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800">
              <h3 className="text-base font-display font-bold">مراجعة إجابات: {reviewAttempt.examTitle}</h3>
              <button type="button" onClick={() => setReviewAttempt(null)} className="p-2 rounded-lg">
                <X className="w-4 h-4" />
              </button>
            </div>
            <div className="mt-4 overflow-y-auto space-y-3 text-xs">
              {(reviewAttempt.questionBreakdown || []).map((qb, i) => {
                const expKey = `${reviewAttempt.id}_${qb.questionId}_${i}`;
                const aiExplain = explainResults[expKey];
                return (
                  <div key={i} className="rounded-xl border border-slate-200 dark:border-slate-800 p-3.5 space-y-1.5">
                    <p className="font-bold">س{i + 1}: {qb.prompt}</p>
                    <p>إجابتك: <strong>{qb.studentAnswer || '(لم تجب)'}</strong></p>
                    {qb.correctAnswer && (
                      <p className="text-emerald-700 dark:text-emerald-400 font-bold">
                        الإجابة النموذجية: {qb.correctAnswer}
                      </p>
                    )}
                    {qb.explanation && <p className="text-slate-500">{qb.explanation}</p>}

                    <div className="pt-1">
                      <button
                        type="button"
                        disabled={explainLoadingKey === expKey}
                        onClick={() => void handleExplainMistake(qb, expKey)}
                        className="inline-flex items-center gap-1.5 rounded-lg border border-[#C89B3C]/60 px-2.5 py-1 text-[11px] font-bold text-[#0A192F] dark:text-[#D4AF37]"
                      >
                        <HelpCircle className="w-3.5 h-3.5 text-[#C89B3C]" />
                        <span>
                          {explainLoadingKey === expKey
                            ? 'جاري تبسيط الشرح...'
                            : 'افهم غلطتك من مساعد جوجل'}
                        </span>
                      </button>
                    </div>

                    {aiExplain && (
                      <div className="rounded-lg bg-amber-50/70 dark:bg-amber-950/20 border border-[#C89B3C]/40 p-2.5 text-slate-800 dark:text-slate-200 leading-relaxed whitespace-pre-wrap">
                        {aiExplain}
                      </div>
                    )}
                  </div>
                );
              })}
            </div>
          </div>
        </div>
      )}

      {/* Library Full Reader Modal */}
      {readingItem && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/60 backdrop-blur-sm p-4">
          <div className="w-full max-w-2xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-6 shadow-xl max-h-[85vh] flex flex-col">
            <div className="flex items-center justify-between pb-3 border-b border-slate-200 dark:border-slate-800 gap-2">
              <div className="min-w-0">
                <h3 className="text-base font-display font-bold truncate">{readingItem.title}</h3>
                <p className="text-xs text-slate-400">
                  {readingItem.subject} · {readingItem.grade} {readingItem.lesson ? `· ${readingItem.lesson}` : ''}
                </p>
              </div>
              <div className="flex items-center gap-2 shrink-0">
                <button
                  type="button"
                  onClick={() => {
                    const nextRate = speechRate === 0.95 ? 1.25 : 0.95;
                    setSpeechRate(nextRate);
                    if (isSpeakingLibrary && readingItem) {
                      handleToggleLibrarySpeech(readingItem.extractedText || readingItem.title, nextRate);
                    }
                  }}
                  className="inline-flex items-center gap-1 rounded-xl border border-slate-300 dark:border-slate-700 px-2.5 py-1.5 text-xs font-bold tabular-nums"
                  title="سرعة القراءة الصوتية"
                >
                  <Gauge className="w-3.5 h-3.5 text-[#C89B3C]" />
                  <span>{speechRate === 1.25 ? '1.25x' : '1x'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => handleToggleLibrarySpeech(readingItem.extractedText || readingItem.title)}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-3 py-1.5 text-xs font-bold"
                >
                  <Volume2 className="w-3.5 h-3.5 text-[#D4AF37]" />
                  <span>{isSpeakingLibrary ? 'إيقاف القراءة' : 'استماع للشرح صوتياً'}</span>
                </button>
                <button
                  type="button"
                  onClick={() => {
                    if (typeof window !== 'undefined' && 'speechSynthesis' in window) {
                      window.speechSynthesis.cancel();
                    }
                    setIsSpeakingLibrary(false);
                    setReadingItem(null);
                  }}
                  className="p-2 rounded-lg"
                >
                  <X className="w-4 h-4" />
                </button>
              </div>
            </div>
            <div className="mt-4 overflow-y-auto whitespace-pre-wrap text-sm leading-relaxed">
              {readingItem.extractedText}
            </div>
          </div>
        </div>
      )}

      {/* Certificate Printable Modal */}
      {printCert && portal && (() => {
        const certCode = `CERT_${printCert.id.replace(/[^a-zA-Z0-9_-]/g, '_').slice(0, 80)}`;
        return (
          <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
            <div className="w-full max-w-2xl rounded-2xl border-4 border-[#C89B3C] bg-white text-[#0A192F] p-8 shadow-2xl text-center space-y-5">
              <p className="text-xs font-bold tracking-wider text-[#8A661B]">منصة الأستاذ 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜 التعليمية</p>
              <h2 className="text-3xl font-display font-bold">شهادة شكر وتقدير</h2>
              <p className="text-sm">تُمنح هذه الشهادة بكل فخر واعتزاز للطالب / الطالبة</p>
              <p className="text-2xl font-display font-bold text-[#C89B3C]">{portal.fullName}</p>
              <p className="text-sm">{printCert.reason}</p>
              <p className="text-xs text-slate-500">تاريخ الإصدار: {printCert.issuedAt.slice(0, 10)}</p>
              <div className="pt-4 border-t border-slate-200 flex flex-wrap items-center justify-between gap-4 text-xs font-bold">
                <div className="flex items-center gap-2.5">
                  <TeacherAvatar size="sm" variant="sketch" />
                  <span>توقيع المعلم: 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</span>
                </div>
                <div className="flex flex-col items-center gap-1">
                  <QrCodeSvg
                    value={`${getShareableAppOrigin()}/?verify_cert=${encodeURIComponent(certCode)}`}
                    size={70}
                  />
                  <span className="font-mono text-[9px] text-slate-500" dir="ltr">
                    {certCode}
                  </span>
                </div>
                <span>{portal.grade}</span>
              </div>
              <div className="flex justify-center gap-3 pt-2 no-print">
                <button
                  type="button"
                  onClick={() => {
                    if (isTeacherRunner) {
                      void saveVerifiedCertificate({
                        certCode,
                        studentName: portal.fullName,
                        category: 'center',
                        title: printCert.reason,
                        departmentOrGrade: portal.grade,
                        scoreSummary: `شهادة تقدير معتمدة — ${portal.stage}`,
                        issuedDate: printCert.issuedAt.slice(0, 10),
                        issuedBy: '𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜',
                        createdAt: new Date().toISOString(),
                      }).catch(() => {});
                    }
                    window.print();
                  }}
                  className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-5 py-2 text-xs font-bold"
                >
                  <Printer className="w-4 h-4 text-[#D4AF37]" />
                  <span>طباعة الشهادة</span>
                </button>
                <button
                  type="button"
                  onClick={() => setPrintCert(null)}
                  className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
                >
                  إغلاق
                </button>
              </div>
            </div>
          </div>
        );
      })()}

      {/* Payment Transfer Receipt Screenshot Zoom Modal */}
      {previewTransferReceiptImg && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/75 backdrop-blur-sm p-4">
          <div className="w-full max-w-xl rounded-2xl border border-slate-200 dark:border-slate-800 bg-white dark:bg-[#0D1B30] p-4 space-y-3">
            <div className="flex items-center justify-between">
              <h4 className="text-sm font-display font-bold">صورة إثبات التحويل المرفقة</h4>
              <button
                type="button"
                onClick={() => setPreviewTransferReceiptImg(null)}
                className="p-1.5 rounded-lg"
              >
                <X className="w-4 h-4" />
              </button>
            </div>
            <img
              src={previewTransferReceiptImg}
              alt="إيصال التحويل"
              className="w-full max-h-[70vh] object-contain rounded-xl border border-slate-200 dark:border-slate-800"
            />
          </div>
        </div>
      )}

      {/* Official Approved Transfer Printable Receipt Modal */}
      {printTransferReceipt && portal && (
        <div className="fixed inset-0 z-50 flex items-center justify-center bg-slate-950/70 backdrop-blur-sm p-4">
          <div className="w-full max-w-lg rounded-2xl border-4 border-[#C89B3C] bg-white text-[#0A192F] p-6 shadow-2xl space-y-4">
            <div className="flex items-center justify-between border-b border-slate-200 pb-3">
              <div>
                <p className="text-[11px] font-bold text-[#8A661B]">إيصال سداد إلكتروني معتمد</p>
                <h3 className="text-lg font-display font-bold">منصة 𝓜𝓡. 𝒜𝒽𝓂𝑒𝒹 𝒜𝒷𝑜𝑜</h3>
              </div>
              <Check className="w-7 h-7 text-emerald-600" />
            </div>
            <div className="grid grid-cols-2 gap-3 text-xs">
              <div>
                <span className="text-slate-500 block">اسم الطالب</span>
                <strong>{portal.fullName}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">كود الإيصال المرجعي</span>
                <strong className="font-mono">{printTransferReceipt.receiptCode}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">المبلغ المعتمد</span>
                <strong className="text-emerald-700">{printTransferReceipt.amount} ج.م</strong>
              </div>
              <div>
                <span className="text-slate-500 block">شهر الاشتراك</span>
                <strong className="font-mono">{printTransferReceipt.monthKey}</strong>
              </div>
              <div>
                <span className="text-slate-500 block">الوسيلة</span>
                <strong>
                  {printTransferReceipt.method === 'vodafone_cash'
                    ? 'فودافون كاش'
                    : printTransferReceipt.method === 'instapay'
                    ? 'إنستاباي'
                    : printTransferReceipt.method === 'bank'
                    ? 'تحويل بنكي'
                    : 'فوري'}
                </strong>
              </div>
              <div>
                <span className="text-slate-500 block">تاريخ الاعتماد</span>
                <strong className="font-mono">{printTransferReceipt.updatedAt.slice(0, 10)}</strong>
              </div>
            </div>
            <div className="flex items-center justify-between pt-3 border-t border-slate-200">
              <QrCodeSvg value={printTransferReceipt.receiptCode} size={64} />
              <div className="text-left text-[11px] text-slate-600">
                <p>اعتماد: {printTransferReceipt.reviewedByName || 'الأستاذ أحمد أبو'}</p>
                <p>سند مالي موثق إلكترونياً</p>
              </div>
            </div>
            <div className="flex justify-end gap-2 pt-2 no-print">
              <button
                type="button"
                onClick={() => window.print()}
                className="inline-flex items-center gap-1.5 rounded-xl bg-[#0A192F] text-white px-4 py-2 text-xs font-bold"
              >
                <Printer className="w-4 h-4 text-[#D4AF37]" />
                <span>طباعة الإيصال</span>
              </button>
              <button
                type="button"
                onClick={() => setPrintTransferReceipt(null)}
                className="rounded-xl border border-slate-300 px-4 py-2 text-xs font-semibold"
              >
                إغلاق
              </button>
            </div>
          </div>
        </div>
      )}
    </div>
  );
};
